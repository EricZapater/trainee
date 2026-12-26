package models

import (
	"errors"
	"fmt"
	"strings"
)

const (
	FeatureModulesSettingKey = "feature_modules"
	ModuleKeyAcademia        = "academia"
)

// ErrInvalidModuleRole s'emet quan un rol proporcionat no pertany a ValidModuleRoles.
var ErrInvalidModuleRole = errors.New("rol invàlid")

// RegisteredModuleKeys llista les claus de mòduls gestionables des de l'Admin.
var RegisteredModuleKeys = []string{
	ModuleKeyAcademia,
}

// ValidModuleRoles defineix l'ordre canònic dels perfils suportats per al control d'accés de mòduls.
var ValidModuleRoles = []string{
	"atleta",
	"entrenador",
	"admin",
}

// ModuleConfig defineix l'estat d'activació i els rols autoritzats d'un mòdul.
type ModuleConfig struct {
	Enabled      bool     `json:"enabled"`
	AllowedRoles []string `json:"allowed_roles"`
}

// ModulesConfig mapa cada clau de mòdul registrada a la seva configuració.
type ModulesConfig map[string]ModuleConfig

// ActiveModuleState és el DTO reduït per a usuaris autenticats no-admin (principi de mínim privilegi).
type ActiveModuleState struct {
	Enabled    bool `json:"enabled"`
	Accessible bool `json:"accessible"`
}

// ActiveModulesResponse mapa cada clau de mòdul registrada al seu estat efectiu per a l'usuari actual.
type ActiveModulesResponse map[string]ActiveModuleState

// UpdateModuleConfigRequest és el payload per actualitzar un mòdul des del panell Admin.
type UpdateModuleConfigRequest struct {
	Enabled      *bool    `json:"enabled"`
	AllowedRoles []string `json:"allowed_roles"`
}

// DefaultModulesConfig retorna una còpia nova amb els valors per defecte de tots els mòduls registrats.
func DefaultModulesConfig() ModulesConfig {
	return ModulesConfig{
		ModuleKeyAcademia: {
			Enabled:      true,
			AllowedRoles: []string{"atleta", "entrenador", "admin"},
		},
	}
}

// IsKnownModuleKey indica si la clau correspon a un mòdul registrat al sistema.
func IsKnownModuleKey(key string) bool {
	for _, k := range RegisteredModuleKeys {
		if k == key {
			return true
		}
	}
	return false
}

// NormalizeModuleRoles valida, deduplica i ordena canònicament els rols especificats.
// Sempre retorna un slice no-nil (buit si no hi ha rols seleccionats).
func NormalizeModuleRoles(roles []string) ([]string, error) {
	return normalizeModuleRoles(roles, true)
}

func normalizeModuleRoles(roles []string, strict bool) ([]string, error) {
	seen := make(map[string]bool, len(roles))
	for _, raw := range roles {
		r := strings.TrimSpace(raw)
		if !isValidModuleRole(r) {
			if strict {
				return nil, fmt.Errorf("%w: %q", ErrInvalidModuleRole, raw)
			}
			continue
		}
		seen[r] = true
	}

	out := make([]string, 0, len(seen))
	for _, canonical := range ValidModuleRoles {
		if seen[canonical] {
			out = append(out, canonical)
		}
	}
	return out, nil
}

func isValidModuleRole(role string) bool {
	for _, r := range ValidModuleRoles {
		if r == role {
			return true
		}
	}
	return false
}

// MergeModulesConfig combina una configuració parcial amb els valors per defecte,
// garantint claus registrades presents i slices AllowedRoles no-nil.
func MergeModulesConfig(raw ModulesConfig) ModulesConfig {
	merged := DefaultModulesConfig()
	for _, key := range RegisteredModuleKeys {
		if cfg, ok := raw[key]; ok {
			normalized, _ := normalizeModuleRoles(cfg.AllowedRoles, false)
			merged[key] = ModuleConfig{
				Enabled:      cfg.Enabled,
				AllowedRoles: normalized,
			}
		}
	}
	return merged
}

// IsModuleEnabled indica si un mòdul està globalment actiu.
func IsModuleEnabled(cfg ModulesConfig, key string) bool {
	mod, ok := cfg[key]
	if !ok {
		return false
	}
	return mod.Enabled
}

// CanRoleAccessModule indica si un mòdul està actiu i accessible per al rol indicat.
// Si un mòdul està desactivat, retorna false fins i tot per a 'admin'.
func CanRoleAccessModule(cfg ModulesConfig, key, rol string) bool {
	mod, ok := cfg[key]
	if !ok || !mod.Enabled {
		return false
	}
	for _, allowed := range mod.AllowedRoles {
		if allowed == rol {
			return true
		}
	}
	return false
}

// BuildActiveModulesResponse construeix el DTO reduït per al rol indicat sense exposar allowed_roles.
func BuildActiveModulesResponse(cfg ModulesConfig, rol string) ActiveModulesResponse {
	out := make(ActiveModulesResponse, len(RegisteredModuleKeys))
	for _, key := range RegisteredModuleKeys {
		out[key] = ActiveModuleState{
			Enabled:    IsModuleEnabled(cfg, key),
			Accessible: CanRoleAccessModule(cfg, key, rol),
		}
	}
	return out
}
