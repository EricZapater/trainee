package middleware

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/auth"
)

// AuthStateReader consulta l'estat persistent d'activació i versió de token de l'usuari.
type AuthStateReader interface {
	GetUsuariAuthState(ctx context.Context, id string) (actiu bool, tokenVersion int, err error)
}

func checkPersistentAuthState(ctx context.Context, reader AuthStateReader, userID string, claims *auth.Claims) bool {
	if reader == nil {
		return true
	}
	actiu, dbVersion, ok := auth.GetCachedAuthState(userID)
	if !ok {
		var err error
		actiu, dbVersion, err = reader.GetUsuariAuthState(ctx, userID)
		if err != nil {
			return false
		}
		if dbVersion <= 0 {
			dbVersion = 1
		}
		auth.SetCachedAuthState(userID, actiu, dbVersion)
	}
	if !actiu {
		return false
	}
	claimVersion := claims.TokenVersion
	if claimVersion <= 0 {
		claimVersion = 1
	}
	return claimVersion == dbVersion
}

func JWTAuth(secret string, readers ...AuthStateReader) gin.HandlerFunc {
	var reader AuthStateReader
	if len(readers) > 0 {
		reader = readers[0]
	}
	return func(c *gin.Context) {
		rawToken := auth.ExtractRequestToken(c)
		if rawToken == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "token d'autenticació requerit"})
			c.Abort()
			return
		}

		claims, err := auth.ValidateToken(rawToken, secret)
		if err != nil {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "token invàlid o expirat"})
			c.Abort()
			return
		}

		if claims.Rol == "magic_link" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "aquest token només és vàlid per a l'inici de sessió directe"})
			c.Abort()
			return
		}

		sub, _ := claims.GetSubject()
		if claims.IssuedAt != nil && auth.IsTokenRevoked(sub, claims.IssuedAt.Time) {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "la sessió ha estat revocada; torna a iniciar sessió"})
			c.Abort()
			return
		}
		if !checkPersistentAuthState(c.Request.Context(), reader, sub, claims) {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "la sessió ha estat revocada; torna a iniciar sessió"})
			c.Abort()
			return
		}
		c.Set("user_id", sub)
		c.Set("rol", claims.Rol)
		c.Set("user_rol", claims.Rol)
		c.Set("nom", claims.Nom)
		c.Next()
	}
}

func OptionalJWTAuth(secret string, readers ...AuthStateReader) gin.HandlerFunc {
	var reader AuthStateReader
	if len(readers) > 0 {
		reader = readers[0]
	}
	return func(c *gin.Context) {
		rawToken := auth.ExtractRequestToken(c)
		if rawToken != "" {
			claims, err := auth.ValidateToken(rawToken, secret)
			if err == nil && claims.Rol != "magic_link" {
				sub, _ := claims.GetSubject()
				if claims.IssuedAt != nil && auth.IsTokenRevoked(sub, claims.IssuedAt.Time) {
					c.Next()
					return
				}
				if !checkPersistentAuthState(c.Request.Context(), reader, sub, claims) {
					c.Next()
					return
				}
				c.Set("user_id", sub)
				c.Set("rol", claims.Rol)
				c.Set("user_rol", claims.Rol)
				c.Set("nom", claims.Nom)
			}
		}
		c.Next()
	}
}
