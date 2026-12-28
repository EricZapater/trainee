package auth

import (
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

const (
	SessionCookieName      = "trainee_session"
	AdminSessionCookieName = "trainee_admin_session"
)

// IsSecureRequest detecta HTTPS tant en connexió directa com darrere de Traefik/Nginx.
func IsSecureRequest(c *gin.Context) bool {
	if c.Request != nil && c.Request.TLS != nil {
		return true
	}
	return strings.EqualFold(strings.TrimSpace(c.GetHeader("X-Forwarded-Proto")), "https")
}

// SetSessionCookie escriu una cookie HttpOnly + SameSite=Lax (Secure quan la petició és HTTPS).
func SetSessionCookie(c *gin.Context, name, value string, maxAge int) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     name,
		Value:    value,
		Path:     "/",
		MaxAge:   maxAge,
		HttpOnly: true,
		Secure:   IsSecureRequest(c),
		SameSite: http.SameSiteLaxMode,
	})
}

// ClearSessionCookie invalida una cookie de sessió HttpOnly.
func ClearSessionCookie(c *gin.Context, name string) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     name,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		Expires:  time.Unix(0, 0),
		HttpOnly: true,
		Secure:   IsSecureRequest(c),
		SameSite: http.SameSiteLaxMode,
	})
}

// ExtractRequestToken obté el JWT de Authorization: Bearer <token> o, si no hi és, de la cookie HttpOnly.
func ExtractRequestToken(c *gin.Context) string {
	header := c.GetHeader("Authorization")
	if header != "" {
		parts := strings.SplitN(header, " ", 2)
		if len(parts) == 2 && strings.EqualFold(parts[0], "Bearer") && strings.TrimSpace(parts[1]) != "" {
			return strings.TrimSpace(parts[1])
		}
	}
	if cookieTok, err := c.Cookie(SessionCookieName); err == nil && strings.TrimSpace(cookieTok) != "" {
		return strings.TrimSpace(cookieTok)
	}
	return ""
}
