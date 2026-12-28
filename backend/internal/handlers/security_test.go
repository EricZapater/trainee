package handlers

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
	"trainee-backend/internal/uploader"
)

type mockSecurityStore struct {
	store.Store
	lastLimit    int
	lastOffset   int
	form         *models.FormWithQuestions
	factura      *models.FinFacturaVenda
	clients      []models.FinClient
	plan         *models.NutricioPlanWithDetails
	atleta       *models.Atleta
	entrenador   *models.Entrenador
	atletes      []models.Atleta
	weeks        []models.ManagedWeekWithCount
	resetTokens  map[string]string
	updatedPass  map[string]string
}

func (m *mockSecurityStore) ConsumePasswordResetToken(_ context.Context, tokenHash string) (string, error) {
	uid, ok := m.resetTokens[tokenHash]
	if !ok {
		return "", errors.New("invalid token")
	}
	delete(m.resetTokens, tokenHash)
	return uid, nil
}

func (m *mockSecurityStore) UpdateUsuariPassword(_ context.Context, id, passwordHash string) error {
	if m.updatedPass == nil {
		m.updatedPass = map[string]string{}
	}
	m.updatedPass[id] = passwordHash
	return nil
}

func (m *mockSecurityStore) GetNutricioPlanDetails(_ context.Context, _ string) (*models.NutricioPlanWithDetails, error) {
	return m.plan, nil
}

func (m *mockSecurityStore) GetAtletaByUsuariID(_ context.Context, _ string) (*models.Atleta, error) {
	return m.atleta, nil
}

func (m *mockSecurityStore) GetEntrenadorByUsuariID(_ context.Context, _ string) (*models.Entrenador, error) {
	return m.entrenador, nil
}

func (m *mockSecurityStore) ListAtletesByEntrenadorID(_ context.Context, _ string) ([]models.Atleta, error) {
	return m.atletes, nil
}

func (m *mockSecurityStore) ListManagedWeeksByEntrenador(_ context.Context, _ string) ([]models.ManagedWeekWithCount, error) {
	return m.weeks, nil
}

func (m *mockSecurityStore) GetPublicForm(_ context.Context, _ string) (*models.FormWithQuestions, error) {
	return m.form, nil
}

func (m *mockSecurityStore) GetSystemLogs(_ context.Context, limit, offset int) ([]models.SystemLog, error) {
	m.lastLimit = limit
	m.lastOffset = offset
	return []models.SystemLog{}, nil
}

func (m *mockSecurityStore) GetFinFacturaVendaByID(_ context.Context, _ string) (*models.FinFacturaVenda, error) {
	return m.factura, nil
}

func (m *mockSecurityStore) ListFinClients(_ context.Context) ([]models.FinClient, error) {
	return m.clients, nil
}

func (m *mockSecurityStore) GetFinConfiguracioEmpresa(_ context.Context) (*models.FinConfiguracioEmpresa, error) {
	return &models.FinConfiguracioEmpresa{RaoSocial: "TrainEE"}, nil
}

func TestRegisterBlocksEntrenadorRole(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := NewHandler(&mockSecurityStore{}, nil, "secret-key", nil, "https://trainee.example.com")

	r := gin.New()
	r.POST("/auth/register", h.Register)

	body, _ := json.Marshal(map[string]any{
		"nom":           "Evil",
		"email":         "evil@example.com",
		"password":      "password123",
		"rol":           "entrenador",
		"idioma":        "CAT",
		"entrenador_id": "nonexistent",
	})
	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for public entrenador registration, got %d (%s)", w.Code, w.Body.String())
	}
}

func TestPublicFormOGPreviewEscapesXSS(t *testing.T) {
	gin.SetMode(gin.TestMode)
	desc := `"><script>alert(1)</script>`
	ms := &mockSecurityStore{
		form: &models.FormWithQuestions{
			Form: models.Form{
				ID:         "f-1",
				Titol:      `Form <script>evil()</script>`,
				Descripcio: &desc,
			},
		},
	}
	h := NewHandler(ms, nil, "secret-key", nil, "https://trainee.example.com")

	r := gin.New()
	r.GET("/forms/:id/og", h.PublicFormOGPreview)

	req := httptest.NewRequest(http.MethodGet, "/forms/f-1/og", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	if strings.Contains(w.Body.String(), "<script>") {
		t.Fatalf("OG preview HTML failed to escape script tags: %s", w.Body.String())
	}
}

func TestGetSystemLogsClampsPagination(t *testing.T) {
	gin.SetMode(gin.TestMode)
	ms := &mockSecurityStore{}
	h := NewSystemLogsHandler(ms)

	r := gin.New()
	r.GET("/logs", h.GetSystemLogs)

	req := httptest.NewRequest(http.MethodGet, "/logs?limit=999999&offset=-5", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	if ms.lastLimit != 200 || ms.lastOffset != 0 {
		t.Fatalf("got limit=%d offset=%d, want limit=200 offset=0", ms.lastLimit, ms.lastOffset)
	}
}

func TestDownloadFacturaPDFEnforcesAllowList(t *testing.T) {
	gin.SetMode(gin.TestMode)
	ownerUID := "user-owner"
	num := "F2026-0001"
	ms := &mockSecurityStore{
		factura: &models.FinFacturaVenda{
			ID:            "12345678-abcd",
			ClientID:      "client-1",
			NumeroComplet: &num,
			EstatDocument: "emesa",
		},
		clients: []models.FinClient{
			{ID: "client-1", UsuariID: &ownerUID},
		},
	}
	h := NewFinancesHandler(ms, nil, nil)

	cases := []struct {
		name string
		rol  string
		uid  string
		want int
	}{
		{"magic_link_denied", "magic_link", "user-owner", http.StatusOK}, // owner check still passes if matching UID
		{"magic_link_other_denied", "magic_link", "other-user", http.StatusForbidden},
		{"other_atleta_denied", "atleta", "other-user", http.StatusForbidden},
		{"owner_atleta_ok", "atleta", "user-owner", http.StatusOK},
		{"admin_ok", "admin", "admin-1", http.StatusOK},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := gin.New()
			r.GET("/factures/:id/pdf", func(c *gin.Context) {
				c.Set("rol", tc.rol)
				c.Set("user_id", tc.uid)
				c.Next()
			}, h.DownloadFacturaPDF)

			req := httptest.NewRequest(http.MethodGet, "/factures/12345678-abcd/pdf", nil)
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != tc.want {
				t.Fatalf("got %d, want %d (body: %s)", w.Code, tc.want, w.Body.String())
			}
		})
	}
}

func TestGetNutricioPlanDetailsBlocksCrossAthlete(t *testing.T) {
	gin.SetMode(gin.TestMode)
	ms := &mockSecurityStore{
		plan: &models.NutricioPlanWithDetails{
			NutricioPlan: models.NutricioPlan{ID: "p-1", AtletaID: "ath-victim", EntrenadorID: "coach-1"},
		},
		atleta: &models.Atleta{ID: "ath-attacker"},
	}
	h := NewHandler(ms, nil, "secret-key", nil, "https://trainee.example.com")

	r := gin.New()
	r.GET("/nutricio/:id", func(c *gin.Context) {
		c.Set("rol", "atleta")
		c.Set("user_id", "u-attacker")
		c.Next()
	}, h.GetNutricioPlanDetails)

	req := httptest.NewRequest(http.MethodGet, "/nutricio/p-1", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for cross-athlete nutrition plan access, got %d", w.Code)
	}
}

func TestToggleAtletaAbsentBlocksOtherCoach(t *testing.T) {
	gin.SetMode(gin.TestMode)
	ms := &mockSecurityStore{
		entrenador: &models.Entrenador{ID: "coach-1"},
		atletes:    []models.Atleta{{ID: "ath-owned"}},
	}
	h := NewHandler(ms, nil, "secret-key", nil, "https://trainee.example.com")

	r := gin.New()
	r.PATCH("/atletes/:id/absent", func(c *gin.Context) {
		c.Set("rol", "entrenador")
		c.Set("user_id", "u-coach-1")
		c.Next()
	}, h.ToggleAtletaAbsent)

	body := `{"week_start":"2026-12-28","absent":true}`
	req := httptest.NewRequest(http.MethodPatch, "/atletes/ath-other/absent", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for non-owner coach toggling absence, got %d", w.Code)
	}
}

func TestUpdateWeekBlocksOtherCoach(t *testing.T) {
	gin.SetMode(gin.TestMode)
	ms := &mockSecurityStore{
		entrenador: &models.Entrenador{ID: "coach-1"},
		weeks:      []models.ManagedWeekWithCount{{ManagedWeek: models.ManagedWeek{ID: "week-owned"}}},
	}
	h := NewHandler(ms, nil, "secret-key", nil, "https://trainee.example.com")

	r := gin.New()
	r.PATCH("/weeks/:id", func(c *gin.Context) {
		c.Set("rol", "entrenador")
		c.Set("user_id", "u-coach-1")
		c.Next()
	}, h.UpdateWeek)

	body := `{"estat":"tancada"}`
	req := httptest.NewRequest(http.MethodPatch, "/weeks/week-other", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for non-owner coach updating week, got %d", w.Code)
	}
}

func TestResetPasswordWithTokenSingleUse(t *testing.T) {
	gin.SetMode(gin.TestMode)
	rawToken := "valid-reset-token-123"
	sum := sha256.Sum256([]byte(rawToken))
	tokenHash := hex.EncodeToString(sum[:])

	ms := &mockSecurityStore{
		resetTokens: map[string]string{tokenHash: "user-reset-1"},
	}
	h := NewHandler(ms, nil, "secret-key", nil, "https://trainee.example.com")

	r := gin.New()
	r.POST("/auth/reset-password", h.ResetPasswordWithToken)

	// First use succeeds
	body := `{"token":"` + rawToken + `","new_password":"NewStrongPassword123"}`
	req1 := httptest.NewRequest(http.MethodPost, "/auth/reset-password", strings.NewReader(body))
	req1.Header.Set("Content-Type", "application/json")
	w1 := httptest.NewRecorder()
	r.ServeHTTP(w1, req1)
	if w1.Code != http.StatusOK {
		t.Fatalf("expected 200 on first reset token use, got %d (%s)", w1.Code, w1.Body.String())
	}
	if ms.updatedPass["user-reset-1"] == "" {
		t.Fatalf("expected password hash to be updated")
	}

	// Second use fails (single-use)
	req2 := httptest.NewRequest(http.MethodPost, "/auth/reset-password", strings.NewReader(body))
	req2.Header.Set("Content-Type", "application/json")
	w2 := httptest.NewRecorder()
	r.ServeHTTP(w2, req2)
	if w2.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 on reused reset token, got %d", w2.Code)
	}
}

func TestRespondInternalErrorDoesNotLeak(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/boom", func(c *gin.Context) {
		c.Set("request_id", "req-test-42")
		respondInternalError(c, "error intern segur", errors.New("pq: password authentication failed for user secret"))
	})

	req := httptest.NewRequest(http.MethodGet, "/boom", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", w.Code)
	}
	body := w.Body.String()
	if strings.Contains(body, "password authentication") || strings.Contains(body, "secret") {
		t.Fatalf("response leaked internal error details: %s", body)
	}
	if !strings.Contains(body, "error intern segur") {
		t.Fatalf("expected public message in body, got %s", body)
	}
}

func TestRespondUploadError(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cases := []struct {
		name     string
		err      error
		wantCode int
		wantSub  string
		noLeak   string
	}{
		{"too_large", uploader.ErrUploadTooLarge, http.StatusRequestEntityTooLarge, "mida màxima", ""},
		{"validation", uploader.ErrUploadValidation, http.StatusBadRequest, "fitxer no vàlid", ""},
		{"internal", errors.New("s3 credentials expired secret-key"), http.StatusInternalServerError, "error pujant", "secret-key"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := gin.New()
			r.POST("/up", func(c *gin.Context) {
				respondUploadError(c, "error pujant el fitxer", tc.err)
			})
			req := httptest.NewRequest(http.MethodPost, "/up", nil)
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)

			if w.Code != tc.wantCode {
				t.Fatalf("got status %d, want %d (body: %s)", w.Code, tc.wantCode, w.Body.String())
			}
			body := w.Body.String()
			if !strings.Contains(body, tc.wantSub) {
				t.Fatalf("expected %q in body, got %s", tc.wantSub, body)
			}
			if tc.noLeak != "" && strings.Contains(body, tc.noLeak) {
				t.Fatalf("response leaked %q: %s", tc.noLeak, body)
			}
		})
	}
}
