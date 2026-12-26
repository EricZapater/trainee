package store

import (
	"testing"
	"time"

	"trainee-backend/internal/models"
)

func TestCloneModulesConfigDeepCopy(t *testing.T) {
	orig := models.ModulesConfig{
		models.ModuleKeyAcademia: {
			Enabled:      true,
			AllowedRoles: []string{"atleta", "admin"},
		},
	}

	cloned := cloneModulesConfig(orig)
	cloned[models.ModuleKeyAcademia] = models.ModuleConfig{
		Enabled:      false,
		AllowedRoles: append(cloned[models.ModuleKeyAcademia].AllowedRoles[:0], "entrenador"),
	}
	cloned["extra"] = models.ModuleConfig{Enabled: true}

	if !orig[models.ModuleKeyAcademia].Enabled {
		t.Fatal("mutating clone changed original enabled flag")
	}
	if orig[models.ModuleKeyAcademia].AllowedRoles[0] != "atleta" {
		t.Fatalf("mutating clone changed original slice: %#v", orig[models.ModuleKeyAcademia].AllowedRoles)
	}
	if _, ok := orig["extra"]; ok {
		t.Fatal("mutating clone added key to original map")
	}
}

func TestModulesCacheGenerationGuard(t *testing.T) {
	s := &PostgresStore{}
	now := time.Now()

	staleCfg := models.ModulesConfig{
		models.ModuleKeyAcademia: {Enabled: true, AllowedRoles: []string{"atleta", "entrenador", "admin"}},
	}
	freshCfg := models.ModulesConfig{
		models.ModuleKeyAcademia: {Enabled: false, AllowedRoles: []string{"admin"}},
	}

	// Capture generation before simulated in-flight DB read
	s.modulesCacheMu.RLock()
	genBefore := s.modulesCacheGen
	s.modulesCacheMu.RUnlock()

	// Concurrent update invalidates cache and advances generation
	s.invalidateModulesCache()

	// Stale read tries to populate cache with old generation — must be ignored
	if s.setModulesCacheIfGen(genBefore, staleCfg, now) {
		t.Fatal("expected stale cache write to be rejected after invalidation")
	}
	if s.modulesCache != nil {
		t.Fatal("expected cache to remain nil after stale write rejection")
	}

	// Fresh read with current generation succeeds
	s.modulesCacheMu.RLock()
	genCurrent := s.modulesCacheGen
	s.modulesCacheMu.RUnlock()

	if !s.setModulesCacheIfGen(genCurrent, freshCfg, now) {
		t.Fatal("expected fresh cache write to succeed with current generation")
	}
	if s.modulesCache == nil || s.modulesCache[models.ModuleKeyAcademia].Enabled {
		t.Fatalf("unexpected cached config: %#v", s.modulesCache)
	}
}

func TestMergeModulesConfigAndActiveDTO(t *testing.T) {
	t.Run("partial config falls back to defaults", func(t *testing.T) {
		merged := models.MergeModulesConfig(models.ModulesConfig{})
		mod, ok := merged[models.ModuleKeyAcademia]
		if !ok || !mod.Enabled || len(mod.AllowedRoles) != 3 {
			t.Fatalf("expected default academia config, got %#v", merged)
		}
	})

	t.Run("corrupt roles are safely filtered and sorted", func(t *testing.T) {
		merged := models.MergeModulesConfig(models.ModulesConfig{
			models.ModuleKeyAcademia: {
				Enabled:      true,
				AllowedRoles: []string{"admin", "root", " atleta ", "admin", "invalid"},
			},
			"unknown_module": {Enabled: true},
		})
		if _, ok := merged["unknown_module"]; ok {
			t.Fatal("expected unknown module to be excluded")
		}
		got := merged[models.ModuleKeyAcademia].AllowedRoles
		if len(got) != 2 || got[0] != "atleta" || got[1] != "admin" {
			t.Fatalf("unexpected filtered roles: %#v", got)
		}

		coachDTO := models.BuildActiveModulesResponse(merged, "entrenador")
		if !coachDTO[models.ModuleKeyAcademia].Enabled || coachDTO[models.ModuleKeyAcademia].Accessible {
			t.Fatalf("unexpected coach DTO: %#v", coachDTO)
		}
		athleteDTO := models.BuildActiveModulesResponse(merged, "atleta")
		if !athleteDTO[models.ModuleKeyAcademia].Enabled || !athleteDTO[models.ModuleKeyAcademia].Accessible {
			t.Fatalf("unexpected athlete DTO: %#v", athleteDTO)
		}
	})
}
