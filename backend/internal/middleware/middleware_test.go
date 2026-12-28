package middleware

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/auth"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
)

type mockUserStore struct {
	store.Store
	users map[string]*models.Usuari
}

func (m *mockUserStore) GetUsuariByID(_ context.Context, id string) (*models.Usuari, error) {
	u, ok := m.users[id]
	if !ok {
		return nil, errors.New("not found")
	}
	return u, nil
}

func TestJWTAuthRejectsMagicLinkAndMalformedHeaders(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const secret = "test-secret-key-with-more-than-32-chars"

	accessTok, _ := auth.GenerateToken(models.Usuari{ID: "u-1", Rol: "atleta", Nom: "Arnau"}, secret)
	magicTok, _ := auth.GenerateMagicLinkToken("u-1", secret)

	r := gin.New()
	r.GET("/protected", JWTAuth(secret), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"user_id": c.GetString("user_id"), "rol": c.GetString("rol")})
	})

	cases := []struct {
		name   string
		header string
		want   int
	}{
		{"missing", "", http.StatusUnauthorized},
		{"malformed", "Token abc", http.StatusUnauthorized},
		{"magic_link", "Bearer " + magicTok, http.StatusUnauthorized},
		{"valid_access", "Bearer " + accessTok, http.StatusOK},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/protected", nil)
			if tc.header != "" {
				req.Header.Set("Authorization", tc.header)
			}
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != tc.want {
				t.Fatalf("got status %d, want %d (body: %s)", w.Code, tc.want, w.Body.String())
			}
		})
	}
}

func TestOptionalJWTAuthIgnoresMagicLink(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const secret = "test-secret-key-with-more-than-32-chars"
	magicTok, _ := auth.GenerateMagicLinkToken("u-1", secret)

	r := gin.New()
	r.GET("/opt", OptionalJWTAuth(secret), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"user_id": c.GetString("user_id"), "rol": c.GetString("rol")})
	})

	req := httptest.NewRequest(http.MethodGet, "/opt", nil)
	req.Header.Set("Authorization", "Bearer "+magicTok)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("got status %d, want 200", w.Code)
	}
	if strings.Contains(w.Body.String(), "u-1") || strings.Contains(w.Body.String(), "magic_link") {
		t.Fatalf("magic_link claims should not be populated: %s", w.Body.String())
	}
}

func TestRequireAdministracio(t *testing.T) {
	gin.SetMode(gin.TestMode)
	ms := &mockUserStore{
		users: map[string]*models.Usuari{
			"coach-ok":       {ID: "coach-ok", Rol: "entrenador", Actiu: true, EsAdministracio: true},
			"coach-no-perm":  {ID: "coach-no-perm", Rol: "entrenador", Actiu: true, EsAdministracio: false},
			"coach-inactive": {ID: "coach-inactive", Rol: "entrenador", Actiu: false, EsAdministracio: true},
		},
	}

	cases := []struct {
		name string
		rol  string
		uid  string
		want int
	}{
		{"admin", "admin", "admin-1", http.StatusOK},
		{"coach_authorized_active", "entrenador", "coach-ok", http.StatusOK},
		{"coach_without_flag", "entrenador", "coach-no-perm", http.StatusForbidden},
		{"coach_inactive", "entrenador", "coach-inactive", http.StatusForbidden},
		{"atleta", "atleta", "ath-1", http.StatusForbidden},
		{"unknown_role", "magic_link", "u-1", http.StatusForbidden},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := gin.New()
			r.GET("/finances", func(c *gin.Context) {
				c.Set("rol", tc.rol)
				c.Set("user_id", tc.uid)
				c.Next()
			}, RequireAdministracio(ms), func(c *gin.Context) {
				c.Status(http.StatusOK)
			})
			req := httptest.NewRequest(http.MethodGet, "/finances", nil)
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != tc.want {
				t.Fatalf("got status %d, want %d", w.Code, tc.want)
			}
		})
	}
}

func TestCORSIncludesPUTAndSecurityHeaders(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(SecurityHeaders(), CORS())
	r.GET("/ping", func(c *gin.Context) { c.Status(http.StatusOK) })

	req := httptest.NewRequest(http.MethodOptions, "/ping", nil)
	req.Header.Set("Origin", "http://localhost:5173")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	methods := w.Header().Get("Access-Control-Allow-Methods")
	if !strings.Contains(methods, "PUT") {
		t.Fatalf("CORS methods missing PUT: %q", methods)
	}
	if w.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("missing X-Content-Type-Options header")
	}
	if w.Header().Get("X-Frame-Options") != "SAMEORIGIN" {
		t.Fatalf("missing X-Frame-Options header")
	}
}

func TestRateLimit(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/limited", RateLimit(2, time.Minute), func(c *gin.Context) {
		c.Status(http.StatusOK)
	})

	for i := 1; i <= 3; i++ {
		req := httptest.NewRequest(http.MethodGet, "/limited", nil)
		req.RemoteAddr = "198.51.100.10:1234"
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if i <= 2 && w.Code != http.StatusOK {
			t.Fatalf("request %d: got %d, want 200", i, w.Code)
		}
		if i == 3 && w.Code != http.StatusTooManyRequests {
			t.Fatalf("request %d: got %d, want 429", i, w.Code)
		}
	}
}

func TestJWTAuthRejectsRevokedToken(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const secret = "test-secret-key-with-more-than-32-chars"
	auth.ResetRevocationsForTest()
	defer auth.ResetRevocationsForTest()

	tok, _ := auth.GenerateToken(models.Usuari{ID: "u-rev", Rol: "atleta", Nom: "Rev"}, secret)
	auth.RevokeUserTokensBefore("u-rev", time.Now().Add(time.Second))

	r := gin.New()
	r.GET("/protected", JWTAuth(secret), func(c *gin.Context) { c.Status(http.StatusOK) })

	req := httptest.NewRequest(http.MethodGet, "/protected", nil)
	req.Header.Set("Authorization", "Bearer "+tok)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for revoked token, got %d", w.Code)
	}
}

func TestRequestIDMiddleware(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(RequestID())
	r.GET("/rid", func(c *gin.Context) {
		c.String(http.StatusOK, c.GetString("request_id"))
	})

	req := httptest.NewRequest(http.MethodGet, "/rid", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK || w.Header().Get("X-Request-Id") == "" || w.Body.String() == "" {
		t.Fatalf("expected non-empty X-Request-Id header and context value")
	}
}

func TestJWTAuthSupportsHttpOnlyCookie(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const secret = "test-secret-key-with-more-than-32-chars"
	auth.ResetRevocationsForTest()
	defer auth.ResetRevocationsForTest()

	accessTok, _ := auth.GenerateToken(models.Usuari{ID: "u-cookie", Rol: "atleta", Nom: "Cookie"}, secret)
	magicTok, _ := auth.GenerateMagicLinkToken("u-cookie", secret)

	r := gin.New()
	r.GET("/cookie-auth", JWTAuth(secret), func(c *gin.Context) {
		c.String(http.StatusOK, c.GetString("user_id"))
	})

	req := httptest.NewRequest(http.MethodGet, "/cookie-auth", nil)
	req.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: accessTok})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK || w.Body.String() != "u-cookie" {
		t.Fatalf("expected 200 with u-cookie, got %d (%q)", w.Code, w.Body.String())
	}

	reqMagic := httptest.NewRequest(http.MethodGet, "/cookie-auth", nil)
	reqMagic.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: magicTok})
	wMagic := httptest.NewRecorder()
	r.ServeHTTP(wMagic, reqMagic)
	if wMagic.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for magic_link cookie, got %d", wMagic.Code)
	}
}

type fakeAuthStateReader struct {
	actiu   bool
	version int
	err     error
	calls   int
}

func (f *fakeAuthStateReader) GetUsuariAuthState(_ context.Context, _ string) (bool, int, error) {
	f.calls++
	return f.actiu, f.version, f.err
}

func TestJWTAuthTokenVersionAndCacheInvalidation(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const secret = "test-secret-key-with-more-than-32-chars"
	auth.ResetRevocationsForTest()
	defer auth.ResetRevocationsForTest()

	reader := &fakeAuthStateReader{actiu: true, version: 1}
	r := gin.New()
	r.GET("/tv", JWTAuth(secret, reader), func(c *gin.Context) { c.Status(http.StatusOK) })

	// Legacy token (TokenVersion == 0 -> treated as 1) passes when dbVersion == 1
	legacyTok, _ := auth.GenerateToken(models.Usuari{ID: "u-tv", Rol: "atleta", Nom: "TV", TokenVersion: 0}, secret)
	req1 := httptest.NewRequest(http.MethodGet, "/tv", nil)
	req1.Header.Set("Authorization", "Bearer "+legacyTok)
	w1 := httptest.NewRecorder()
	r.ServeHTTP(w1, req1)
	if w1.Code != http.StatusOK {
		t.Fatalf("expected 200 for matching token_version=1, got %d", w1.Code)
	}

	// Second request hits cache
	req2 := httptest.NewRequest(http.MethodGet, "/tv", nil)
	req2.Header.Set("Authorization", "Bearer "+legacyTok)
	w2 := httptest.NewRecorder()
	r.ServeHTTP(w2, req2)
	if w2.Code != http.StatusOK || reader.calls != 1 {
		t.Fatalf("expected cached 200 with 1 DB call, got code=%d calls=%d", w2.Code, reader.calls)
	}

	// Bump DB version and invalidate cache via RevokeUserTokensBefore
	reader.version = 2
	auth.RevokeUserTokensBefore("u-tv", time.Now().Add(-10*time.Second))
	req3 := httptest.NewRequest(http.MethodGet, "/tv", nil)
	req3.Header.Set("Authorization", "Bearer "+legacyTok)
	w3 := httptest.NewRecorder()
	r.ServeHTTP(w3, req3)
	if w3.Code != http.StatusUnauthorized || reader.calls != 2 {
		t.Fatalf("expected 401 after version bump & cache invalidation, got code=%d calls=%d", w3.Code, reader.calls)
	}

	// Inactive user rejected even with matching version
	tokV2, _ := auth.GenerateToken(models.Usuari{ID: "u-inactive", Rol: "atleta", Nom: "In", TokenVersion: 2}, secret)
	reader.actiu = false
	req4 := httptest.NewRequest(http.MethodGet, "/tv", nil)
	req4.Header.Set("Authorization", "Bearer "+tokV2)
	w4 := httptest.NewRecorder()
	r.ServeHTTP(w4, req4)
	if w4.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for inactive user, got %d", w4.Code)
	}
}
