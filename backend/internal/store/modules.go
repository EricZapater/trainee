package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"trainee-backend/internal/models"
)

const modulesCacheTTL = 15 * time.Second

// ErrUnknownModule s'emet quan s'intenta modificar una clau de mòdul no registrada.
var ErrUnknownModule = errors.New("mòdul desconegut")

func cloneModulesConfig(cfg models.ModulesConfig) models.ModulesConfig {
	out := make(models.ModulesConfig, len(cfg))
	for k, v := range cfg {
		roles := make([]string, len(v.AllowedRoles))
		copy(roles, v.AllowedRoles)
		out[k] = models.ModuleConfig{
			Enabled:      v.Enabled,
			AllowedRoles: roles,
		}
	}
	return out
}

func (s *PostgresStore) setModulesCacheIfGen(gen uint64, cfg models.ModulesConfig, now time.Time) bool {
	s.modulesCacheMu.Lock()
	defer s.modulesCacheMu.Unlock()
	if s.modulesCacheGen != gen {
		return false
	}
	s.modulesCache = cloneModulesConfig(cfg)
	s.modulesCacheExp = now.Add(modulesCacheTTL)
	return true
}

func (s *PostgresStore) invalidateModulesCache() {
	s.modulesCacheMu.Lock()
	s.modulesCacheGen++
	s.modulesCache = nil
	s.modulesCacheExp = time.Time{}
	s.modulesCacheMu.Unlock()
}

func (s *PostgresStore) loadModulesConfigFromDB(ctx context.Context) (models.ModulesConfig, error) {
	raw, err := s.GetSystemSetting(ctx, models.FeatureModulesSettingKey)
	if err != nil {
		return nil, fmt.Errorf("error llegint configuració de mòduls: %w", err)
	}
	if len(raw) == 0 {
		return models.DefaultModulesConfig(), nil
	}
	var parsed models.ModulesConfig
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return nil, fmt.Errorf("error descodificant configuració de mòduls: %w", err)
	}
	return models.MergeModulesConfig(parsed), nil
}

// GetModulesConfig retorna la configuració de mòduls amb caché en memòria de curta durada (15s).
func (s *PostgresStore) GetModulesConfig(ctx context.Context) (models.ModulesConfig, error) {
	now := time.Now()
	s.modulesCacheMu.RLock()
	gen := s.modulesCacheGen
	if s.modulesCache != nil && now.Before(s.modulesCacheExp) {
		cached := cloneModulesConfig(s.modulesCache)
		s.modulesCacheMu.RUnlock()
		return cached, nil
	}
	s.modulesCacheMu.RUnlock()

	merged, err := s.loadModulesConfigFromDB(ctx)
	if err != nil {
		return nil, err
	}

	s.setModulesCacheIfGen(gen, merged, time.Now())

	return merged, nil
}

// UpdateModuleConfig actualitza de manera segura la configuració d'un mòdul registrat i invalida la caché.
func (s *PostgresStore) UpdateModuleConfig(ctx context.Context, key string, enabled bool, allowedRoles []string) (*models.ModuleConfig, error) {
	if !models.IsKnownModuleKey(key) {
		return nil, ErrUnknownModule
	}
	normalizedRoles, err := models.NormalizeModuleRoles(allowedRoles)
	if err != nil {
		return nil, err
	}

	updated := models.ModuleConfig{
		Enabled:      enabled,
		AllowedRoles: normalizedRoles,
	}

	err = s.withAdvisoryLock(ctx, "feature_modules_update", func(lockCtx context.Context) error {
		current, errLoad := s.loadModulesConfigFromDB(lockCtx)
		if errLoad != nil {
			return errLoad
		}
		current[key] = updated
		payload, errMarshal := json.Marshal(current)
		if errMarshal != nil {
			return fmt.Errorf("error codificant configuració de mòduls: %w", errMarshal)
		}
		if errSave := s.UpdateSystemSetting(lockCtx, models.FeatureModulesSettingKey, payload); errSave != nil {
			return fmt.Errorf("error desant configuració de mòduls: %w", errSave)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	s.invalidateModulesCache()

	return &updated, nil
}
