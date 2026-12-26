package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
)

type auditLogEntry struct {
	accio    string
	nivell   string
	missatge string
	detalls  *string
}

type fakeModulesHandlerStore struct {
	cfg     models.ModulesConfig
	getErr  error
	saveErr error
	logs    []auditLogEntry
}

func (f *fakeModulesHandlerStore) GetModulesConfig(context.Context) (models.ModulesConfig, error) {
	if f.getErr != nil {
		return nil, f.getErr
	}
	return f.cfg, nil
}

func (f *fakeModulesHandlerStore) UpdateModuleConfig(_ context.Context, key string, enabled bool, allowedRoles []string) (*models.ModuleConfig, error) {
	if f.saveErr != nil {
		return nil, f.saveErr
	}
	if !models.IsKnownModuleKey(key) {
		return nil, store.ErrUnknownModule
	}
	norm, err := models.NormalizeModuleRoles(allowedRoles)
	if err != nil {
		return nil, err
	}
	updated := models.ModuleConfig{
		Enabled:      enabled,
		AllowedRoles: norm,
	}
	if f.cfg == nil {
		f.cfg = models.DefaultModulesConfig()
	}
	f.cfg[key] = updated
	return &updated, nil
}

func (f *fakeModulesHandlerStore) AddSystemLog(_ context.Context, accio, nivell, missatge string, detalls *string) error {
	f.logs = append(f.logs, auditLogEntry{
		accio:    accio,
		nivell:   nivell,
		missatge: missatge,
		detalls:  detalls,
	})
	return nil
}

func setupModulesTestRouter(s store.ModuleConfigStore) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(func(c *gin.Context) {
		if rol := c.GetHeader("X-Test-Rol"); rol != "" {
			c.Set("rol", rol)
		}
		if uid := c.GetHeader("X-Test-User-ID"); uid != "" {
			c.Set("user_id", uid)
		}
		c.Next()
	})
	h := NewModulesHandler(s)
	r.GET("/api/modules", h.GetActiveModules)
	r.GET("/api/admin/modules", h.ListAdminModules)
	r.PUT("/api/admin/modules/:key", h.UpdateAdminModule)
	return r
}

func TestGetActiveAndListAdminModules(t *testing.T) {
	s := &fakeModulesHandlerStore{
		cfg: models.ModulesConfig{
			models.ModuleKeyAcademia: {
				Enabled:      true,
				AllowedRoles: []string{"entrenador", "admin"},
			},
		},
	}
	r := setupModulesTestRouter(s)

	// Reduced DTO for authenticated users must NOT expose allowed_roles
	t.Run("GET /api/modules returns reduced DTO for athlete", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/api/modules", nil)
		req.Header.Set("X-Test-Rol", "atleta")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("status got %d want 200", w.Code)
		}
		if strings.Contains(w.Body.String(), "allowed_roles") {
			t.Fatalf("reduced DTO must not expose allowed_roles: %s", w.Body.String())
		}
		var got models.ActiveModulesResponse
		if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
			t.Fatalf("invalid json: %v", err)
		}
		mod, ok := got[models.ModuleKeyAcademia]
		if !ok || !mod.Enabled || mod.Accessible {
			t.Fatalf("unexpected athlete active state: %#v", got)
		}
	})

	t.Run("GET /api/modules returns accessible=true for allowed role", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/api/modules", nil)
		req.Header.Set("X-Test-Rol", "entrenador")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("status got %d want 200", w.Code)
		}
		var got models.ActiveModulesResponse
		if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
			t.Fatalf("invalid json: %v", err)
		}
		if !got[models.ModuleKeyAcademia].Accessible {
			t.Fatalf("expected entrenador to have accessible=true: %#v", got)
		}
	})

	t.Run("GET /api/admin/modules returns full config with allowed_roles", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/api/admin/modules", nil)
		req.Header.Set("X-Test-Rol", "admin")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("status got %d want 200", w.Code)
		}
		var got models.ModulesConfig
		if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
			t.Fatalf("invalid json: %v", err)
		}
		mod, ok := got[models.ModuleKeyAcademia]
		if !ok || !mod.Enabled || len(mod.AllowedRoles) != 2 {
			t.Fatalf("unexpected admin academia config: %#v", got)
		}
	})

	s.getErr = errors.New("db unavailable")
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/modules", nil)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500 on store error, got %d", w.Code)
	}
}

func TestUpdateAdminModule(t *testing.T) {
	s := &fakeModulesHandlerStore{cfg: models.DefaultModulesConfig()}
	r := setupModulesTestRouter(s)

	t.Run("unknown key returns 404", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPut, "/api/admin/modules/desconegut", bytes.NewBufferString(`{"enabled":false,"allowed_roles":[]}`))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)
		if w.Code != http.StatusNotFound {
			t.Fatalf("status got %d want 404", w.Code)
		}
	})

	t.Run("invalid JSON returns 400", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPut, "/api/admin/modules/academia", bytes.NewBufferString(`{bad json`))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("status got %d want 400", w.Code)
		}
	})

	t.Run("missing enabled field returns 400", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPut, "/api/admin/modules/academia", bytes.NewBufferString(`{"allowed_roles":["admin"]}`))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("status got %d want 400", w.Code)
		}
	})

	t.Run("invalid role returns 400", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPut, "/api/admin/modules/academia", bytes.NewBufferString(`{"enabled":true,"allowed_roles":["atleta","root"]}`))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("status got %d want 400", w.Code)
		}
	})

	t.Run("valid update returns 200 with canonical roles and writes audit log", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPut, "/api/admin/modules/academia", bytes.NewBufferString(`{"enabled":false,"allowed_roles":["admin","entrenador","admin"]}`))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-User-ID", "admin-123")
		r.ServeHTTP(w, req)
		if w.Code != http.StatusOK {
			t.Fatalf("status got %d want 200 (body: %s)", w.Code, w.Body.String())
		}
		var got models.ModuleConfig
		if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
			t.Fatalf("invalid json: %v", err)
		}
		if got.Enabled {
			t.Fatal("expected enabled=false")
		}
		if len(got.AllowedRoles) != 2 || got.AllowedRoles[0] != "entrenador" || got.AllowedRoles[1] != "admin" {
			t.Fatalf("unexpected normalized roles: %#v", got.AllowedRoles)
		}
		if len(s.logs) != 1 || s.logs[0].accio != "module_config_updated" || s.logs[0].nivell != "INFO" {
			t.Fatalf("expected module_config_updated audit log, got %#v", s.logs)
		}
		if s.logs[0].detalls == nil || !strings.Contains(*s.logs[0].detalls, `"user_id":"admin-123"`) {
			t.Fatalf("expected audit log details to contain user_id, got %#v", s.logs[0].detalls)
		}
	})
}
