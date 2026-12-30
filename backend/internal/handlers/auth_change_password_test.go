package handlers

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"trainee-backend/internal/auth"
	"trainee-backend/internal/middleware"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
)

type mockChangePasswordStore struct {
	store.Store
	user       models.Usuari
	hasConsent bool
}

func (m *mockChangePasswordStore) GetUsuariByID(_ context.Context, id string) (*models.Usuari, error) {
	if id != m.user.ID {
		return nil, http.ErrNoCookie
	}
	u := m.user
	return &u, nil
}

func (m *mockChangePasswordStore) GetUsuariAuthState(_ context.Context, id string) (bool, int, error) {
	if id != m.user.ID {
		return false, 0, http.ErrNoCookie
	}
	return m.user.Actiu, m.user.TokenVersion, nil
}

func (m *mockChangePasswordStore) UpdateUsuariPassword(_ context.Context, id, passwordHash string) error {
	if id != m.user.ID {
		return http.ErrNoCookie
	}
	m.user.PasswordHash = passwordHash
	m.user.MustChangePassword = false
	if m.user.TokenVersion <= 0 {
		m.user.TokenVersion = 1
	}
	m.user.TokenVersion++
	return nil
}

func (m *mockChangePasswordStore) HasLegalConsent(_ context.Context, _ string, _ string) (bool, error) {
	return m.hasConsent, nil
}

func TestChangePasswordBeforeConsentAndReissuesSessionCookie(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const secret = "test-secret-key-with-more-than-32-chars"
	auth.ResetRevocationsForTest()
	defer auth.ResetRevocationsForTest()

	oldHash, err := bcrypt.GenerateFromPassword([]byte("TempPass123!"), bcrypt.MinCost)
	if err != nil {
		t.Fatalf("hash password: %v", err)
	}

	ms := &mockChangePasswordStore{
		user: models.Usuari{
			ID:                 "u-onboard-1",
			Nom:                "Joan",
			Email:              "joan@example.com",
			PasswordHash:       string(oldHash),
			Rol:                "atleta",
			Actiu:              true,
			MustChangePassword: true,
			TokenVersion:       1,
		},
		hasConsent: false,
	}
	h := NewHandler(ms, nil, secret, nil, "https://trainee.example.com")

	r := gin.New()
	api := r.Group("/api")

	jwtOnly := api.Group("")
	jwtOnly.Use(middleware.JWTAuth(secret, ms))
	jwtOnly.GET("/auth/me", h.GetAuthMe)
	jwtOnly.POST("/auth/change-password", h.ChangePassword)

	authenticated := api.Group("")
	authenticated.Use(middleware.JWTAuth(secret, ms), middleware.RequireConsent(ms, "v1.0"))
	authenticated.GET("/protected", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"ok": true})
	})

	oldToken, err := auth.GenerateToken(ms.user, secret)
	if err != nil {
		t.Fatalf("generate token: %v", err)
	}
	oldCookie := &http.Cookie{Name: auth.SessionCookieName, Value: oldToken}

	// 1. Authenticated app endpoint still enforces CONSENT_REQUIRED (428)
	reqProtected := httptest.NewRequest(http.MethodGet, "/api/protected", nil)
	reqProtected.AddCookie(oldCookie)
	wProtected := httptest.NewRecorder()
	r.ServeHTTP(wProtected, reqProtected)
	if wProtected.Code != http.StatusPreconditionRequired {
		t.Fatalf("expected 428 CONSENT_REQUIRED on /api/protected, got %d (%s)", wProtected.Code, wProtected.Body.String())
	}

	// 2. GET /api/auth/me works before consent
	reqMeBefore := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	reqMeBefore.AddCookie(oldCookie)
	wMeBefore := httptest.NewRecorder()
	r.ServeHTTP(wMeBefore, reqMeBefore)
	if wMeBefore.Code != http.StatusOK {
		t.Fatalf("expected 200 on /api/auth/me before consent, got %d (%s)", wMeBefore.Code, wMeBefore.Body.String())
	}

	// 3. POST /api/auth/change-password succeeds before consent and sets a fresh session cookie
	body := `{"old_password":"TempPass123!","new_password":"NewStrongPassword!"}`
	reqChange := httptest.NewRequest(http.MethodPost, "/api/auth/change-password", strings.NewReader(body))
	reqChange.Header.Set("Content-Type", "application/json")
	reqChange.AddCookie(oldCookie)
	wChange := httptest.NewRecorder()
	r.ServeHTTP(wChange, reqChange)
	if wChange.Code != http.StatusOK {
		t.Fatalf("expected 200 on /api/auth/change-password before consent, got %d (%s)", wChange.Code, wChange.Body.String())
	}

	var newCookie *http.Cookie
	for _, ck := range wChange.Result().Cookies() {
		if ck.Name == auth.SessionCookieName {
			newCookie = ck
			break
		}
	}
	if newCookie == nil || newCookie.Value == "" {
		t.Fatalf("expected fresh %s cookie after password change", auth.SessionCookieName)
	}
	if newCookie.Value == oldToken {
		t.Fatalf("expected new session cookie value to differ from old token")
	}

	// 4. Old cookie (tv=1) is rejected with 401
	reqOldAfter := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	reqOldAfter.AddCookie(oldCookie)
	wOldAfter := httptest.NewRecorder()
	r.ServeHTTP(wOldAfter, reqOldAfter)
	if wOldAfter.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for old revoked cookie after password change, got %d (%s)", wOldAfter.Code, wOldAfter.Body.String())
	}

	// 5. New cookie (tv=2) immediately succeeds on /api/auth/me with must_change_password=false
	reqNewAfter := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	reqNewAfter.AddCookie(newCookie)
	wNewAfter := httptest.NewRecorder()
	r.ServeHTTP(wNewAfter, reqNewAfter)
	if wNewAfter.Code != http.StatusOK {
		t.Fatalf("expected 200 for refreshed cookie on /api/auth/me, got %d (%s)", wNewAfter.Code, wNewAfter.Body.String())
	}
	if !strings.Contains(wNewAfter.Body.String(), `"must_change_password":false`) {
		t.Fatalf("expected must_change_password=false in /api/auth/me response, got %s", wNewAfter.Body.String())
	}
}
