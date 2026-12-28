package middleware

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
)

func loadEnabledModuleConfig(c *gin.Context, s store.ModuleConfigStore, moduleKey string) (models.ModulesConfig, bool) {
	cfg, err := s.GetModulesConfig(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "no s'ha pogut verificar la configuració del mòdul"})
		c.Abort()
		return nil, false
	}
	if !models.IsModuleEnabled(cfg, moduleKey) {
		c.JSON(http.StatusForbidden, gin.H{"error": "aquest mòdul està desactivat temporalment"})
		c.Abort()
		return nil, false
	}
	return cfg, true
}

// RequireModuleAccess comprova que el mòdul estigui actiu i que el rol de l'usuari autenticat hi tingui accés.
// Aplica política fail-closed: si falla la lectura de configuració retorna 503; si està desactivat bloqueja fins i tot 'admin'.
func RequireModuleAccess(s store.ModuleConfigStore, moduleKey string) gin.HandlerFunc {
	return func(c *gin.Context) {
		cfg, ok := loadEnabledModuleConfig(c, s, moduleKey)
		if !ok {
			return
		}
		rol := c.GetString("rol")
		if !models.CanRoleAccessModule(cfg, moduleKey, rol) {
			c.JSON(http.StatusForbidden, gin.H{"error": "no tens permisos per accedir a aquest mòdul"})
			c.Abort()
			return
		}
		c.Next()
	}
}

// RequireModuleEnabled comprova únicament que el mòdul estigui actiu globalment (per a rutes públiques com magic links).
// Aplica política fail-closed: 503 si falla la càrrega de configuració i 403 si el mòdul està desactivat.
func RequireModuleEnabled(s store.ModuleConfigStore, moduleKey string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if _, ok := loadEnabledModuleConfig(c, s, moduleKey); !ok {
			return
		}
		c.Next()
	}
}
