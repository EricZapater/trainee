package middleware

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/store"
)

func RequireRole(role string) gin.HandlerFunc {
	return func(c *gin.Context) {
		userRole, exists := c.Get("rol")
		if !exists {
			c.JSON(http.StatusForbidden, gin.H{"error": "no tens permisos per accedir a aquest recurs"})
			c.Abort()
			return
		}

		uRoleStr := userRole.(string)
		if uRoleStr == "admin" {
			c.Next()
			return
		}

		if uRoleStr != role {
			c.JSON(http.StatusForbidden, gin.H{"error": "no tens permisos per accedir a aquest recurs"})
			c.Abort()
			return
		}
		c.Next()
	}
}

// RequireAdministracio permet l'accés a 'admin' o a entrenadors actius amb es_administracio = true.
func RequireAdministracio(s store.Store) gin.HandlerFunc {
	return func(c *gin.Context) {
		userRole, exists := c.Get("rol")
		if !exists {
			c.JSON(http.StatusForbidden, gin.H{"error": "no tens permisos d'administració financera"})
			c.Abort()
			return
		}

		uRoleStr, _ := userRole.(string)
		if uRoleStr == "admin" {
			c.Next()
			return
		}

		if uRoleStr == "entrenador" {
			uid := c.GetString("user_id")
			if uid != "" {
				if u, err := s.GetUsuariByID(c.Request.Context(), uid); err == nil && u != nil && u.Actiu && u.EsAdministracio {
					c.Next()
					return
				}
			}
		}

		c.JSON(http.StatusForbidden, gin.H{"error": "accés restringit a administració"})
		c.Abort()
	}
}

// RequireEditorAcademia permet l'accés a 'admin' o a entrenadors amb es_editor_academia = true.
func RequireEditorAcademia(s store.Store) gin.HandlerFunc {
	return func(c *gin.Context) {
		userRole, exists := c.Get("rol")
		if !exists {
			c.JSON(http.StatusForbidden, gin.H{"error": "no tens permisos per editar l'Acadèmia"})
			c.Abort()
			return
		}
		uRoleStr, _ := userRole.(string)
		if uRoleStr == "admin" {
			c.Next()
			return
		}
		if uRoleStr == "entrenador" {
			uid := c.GetString("user_id")
			if uid != "" {
				if u, err := s.GetUsuariByID(c.Request.Context(), uid); err == nil && u != nil && u.Actiu && u.EsEditorAcademia {
					c.Next()
					return
				}
			}
		}
		c.JSON(http.StatusForbidden, gin.H{"error": "accés d'edició restringit a administradors i editors de l'Acadèmia"})
		c.Abort()
	}
}

// RequireStatistics permet l'accés a 'admin' o a usuaris actius amb es_estadistiques = true.
func RequireStatistics(s store.Store) gin.HandlerFunc {
	return func(c *gin.Context) {
		userRole, exists := c.Get("rol")
		if !exists {
			c.JSON(http.StatusForbidden, gin.H{"error": "no tens permisos per accedir a Estadístiques"})
			c.Abort()
			return
		}
		uRoleStr, _ := userRole.(string)
		if uRoleStr == "admin" {
			c.Next()
			return
		}
		uid := c.GetString("user_id")
		if uid != "" {
			if u, err := s.GetUsuariByID(c.Request.Context(), uid); err == nil && u != nil && u.Actiu && u.EsEstadistiques {
				c.Next()
				return
			}
		}
		c.JSON(http.StatusForbidden, gin.H{"error": "accés restringit a administradors i usuaris amb permís d'Estadístiques"})
		c.Abort()
	}
}
