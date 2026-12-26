package middleware

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/models"
)

type fakeModuleStore struct {
	cfg models.ModulesConfig
	err error
}

func (f *fakeModuleStore) GetModulesConfig(context.Context) (models.ModulesConfig, error) {
	if f.err != nil {
		return nil, f.err
	}
	return f.cfg, nil
}

func (f *fakeModuleStore) UpdateModuleConfig(context.Context, string, bool, []string) (*models.ModuleConfig, error) {
	return nil, errors.New("not implemented")
}

func TestNormalizeModuleRoles(t *testing.T) {
	t.Run("deduplicates and sorts canonically", func(t *testing.T) {
		got, err := models.NormalizeModuleRoles([]string{"admin", "atleta", " admin ", "entrenador", "atleta"})
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		want := []string{"atleta", "entrenador", "admin"}
		if len(got) != len(want) {
			t.Fatalf("len mismatch: got %v want %v", got, want)
		}
		for i := range want {
			if got[i] != want[i] {
				t.Fatalf("index %d: got %q want %q", i, got[i], want[i])
			}
		}
	})

	t.Run("returns non-nil empty slice when empty", func(t *testing.T) {
		got, err := models.NormalizeModuleRoles(nil)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if got == nil || len(got) != 0 {
			t.Fatalf("expected non-nil empty slice, got %#v", got)
		}
	})

	t.Run("rejects unknown role", func(t *testing.T) {
		if _, err := models.NormalizeModuleRoles([]string{"atleta", "superadmin"}); err == nil {
			t.Fatal("expected error for unknown role")
		}
	})
}

func TestModuleHelpers(t *testing.T) {
	cfg := models.ModulesConfig{
		models.ModuleKeyAcademia: {
			Enabled:      false,
			AllowedRoles: []string{"atleta", "entrenador", "admin"},
		},
	}
	if models.IsModuleEnabled(cfg, models.ModuleKeyAcademia) {
		t.Fatal("expected disabled module to return false")
	}
	if models.CanRoleAccessModule(cfg, models.ModuleKeyAcademia, "admin") {
		t.Fatal("expected disabled module to block even admin")
	}

	cfg[models.ModuleKeyAcademia] = models.ModuleConfig{
		Enabled:      true,
		AllowedRoles: []string{"entrenador"},
	}
	if !models.IsModuleEnabled(cfg, models.ModuleKeyAcademia) {
		t.Fatal("expected enabled module to return true")
	}
	if !models.CanRoleAccessModule(cfg, models.ModuleKeyAcademia, "entrenador") {
		t.Fatal("expected entrenador to have access")
	}
	if models.CanRoleAccessModule(cfg, models.ModuleKeyAcademia, "atleta") {
		t.Fatal("expected atleta to be blocked")
	}
	if models.CanRoleAccessModule(cfg, models.ModuleKeyAcademia, "admin") {
		t.Fatal("expected admin to be blocked when not in allowed_roles")
	}
	if models.CanRoleAccessModule(cfg, "unknown", "admin") {
		t.Fatal("expected unknown module to be blocked")
	}
}

func TestRequireModuleAccess(t *testing.T) {
	gin.SetMode(gin.TestMode)

	cases := []struct {
		name     string
		store    *fakeModuleStore
		role     string
		wantCode int
	}{
		{
			name:     "store error fails closed with 503",
			store:    &fakeModuleStore{err: errors.New("db down")},
			role:     "admin",
			wantCode: http.StatusServiceUnavailable,
		},
		{
			name: "disabled module blocks admin with 403",
			store: &fakeModuleStore{cfg: models.ModulesConfig{
				models.ModuleKeyAcademia: {Enabled: false, AllowedRoles: []string{"atleta", "entrenador", "admin"}},
			}},
			role:     "admin",
			wantCode: http.StatusForbidden,
		},
		{
			name: "disallowed role gets 403",
			store: &fakeModuleStore{cfg: models.ModulesConfig{
				models.ModuleKeyAcademia: {Enabled: true, AllowedRoles: []string{"entrenador"}},
			}},
			role:     "atleta",
			wantCode: http.StatusForbidden,
		},
		{
			name: "allowed role passes with 200",
			store: &fakeModuleStore{cfg: models.ModulesConfig{
				models.ModuleKeyAcademia: {Enabled: true, AllowedRoles: []string{"entrenador", "admin"}},
			}},
			role:     "entrenador",
			wantCode: http.StatusOK,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := gin.New()
			r.Use(func(c *gin.Context) {
				if tc.role != "" {
					c.Set("rol", tc.role)
				}
				c.Next()
			})
			r.GET("/academia/llicons", RequireModuleAccess(tc.store, models.ModuleKeyAcademia), func(c *gin.Context) {
				c.Status(http.StatusOK)
			})

			w := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodGet, "/academia/llicons", nil)
			r.ServeHTTP(w, req)

			if w.Code != tc.wantCode {
				t.Fatalf("status got %d want %d (body: %s)", w.Code, tc.wantCode, w.Body.String())
			}
		})
	}
}

func TestRequireModuleEnabled(t *testing.T) {
	gin.SetMode(gin.TestMode)

	cases := []struct {
		name     string
		store    *fakeModuleStore
		wantCode int
	}{
		{
			name:     "store error fails closed with 503",
			store:    &fakeModuleStore{err: errors.New("db down")},
			wantCode: http.StatusServiceUnavailable,
		},
		{
			name: "disabled module returns 403",
			store: &fakeModuleStore{cfg: models.ModulesConfig{
				models.ModuleKeyAcademia: {Enabled: false, AllowedRoles: []string{"atleta", "entrenador", "admin"}},
			}},
			wantCode: http.StatusForbidden,
		},
		{
			name: "enabled module returns 200 even if no roles selected",
			store: &fakeModuleStore{cfg: models.ModulesConfig{
				models.ModuleKeyAcademia: {Enabled: true, AllowedRoles: []string{}},
			}},
			wantCode: http.StatusOK,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := gin.New()
			r.GET("/public/academia/:token", RequireModuleEnabled(tc.store, models.ModuleKeyAcademia), func(c *gin.Context) {
				c.Status(http.StatusOK)
			})

			w := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodGet, "/public/academia/tok123", nil)
			r.ServeHTTP(w, req)

			if w.Code != tc.wantCode {
				t.Fatalf("status got %d want %d (body: %s)", w.Code, tc.wantCode, w.Body.String())
			}
		})
	}
}
