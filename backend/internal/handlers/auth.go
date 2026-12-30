package handlers

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"trainee-backend/internal/auth"
	"trainee-backend/internal/mailer"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
	"trainee-backend/internal/uploader"
)

type Handler struct {
	Store       store.Store
	Mailer      mailer.Mailer
	JWTSecret   string
	Uploader    *uploader.Uploader
	FrontendURL string
	Notifier    *MissatgesHandler
	WorkerPool  AsyncRunner
}

func NewHandler(s store.Store, m mailer.Mailer, jwtSecret string, u *uploader.Uploader, frontendURL string) *Handler {
	return &Handler{Store: s, Mailer: m, JWTSecret: jwtSecret, Uploader: u, FrontendURL: frontendURL}
}

func (h *Handler) SetWorkerPool(p AsyncRunner) {
	h.WorkerPool = p
}

func (h *Handler) runAsync(name string, fn func()) {
	submitAsync(h.WorkerPool, name, fn)
}

func (h *Handler) Register(c *gin.Context) {
	var req models.RegisterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if req.Rol != "atleta" {
		c.JSON(http.StatusForbidden, gin.H{"error": "el registre públic d'entrenadors està desactivat; contacta amb un administrador"})
		return
	}
	if req.EntrenadorID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "entrenador_id és obligatori per a atletes"})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), 12)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error processant la contrasenya"})
		return
	}

	user, err := h.Store.CreateUsuari(c.Request.Context(), req.Nom, req.Cognoms, req.Email, string(hash), "atleta", req.Idioma)
	if err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": "l'email ja està registrat"})
		return
	}

	_, err = h.Store.CreateAtleta(c.Request.Context(), user.ID, req.EntrenadorID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "error creant el perfil d'atleta"})
		return
	}

	// Enviar notificació a l'entrenador de manera asíncrona
	entrenadorID, atletaNom := req.EntrenadorID, user.Nom
	h.runAsync("auth.new_athlete_notify", func() {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		entrenadorUsuari, err := h.Store.GetUsuariByEntrenadorID(ctx, entrenadorID)
		if err == nil && entrenadorUsuari != nil {
			_ = h.Mailer.SendNewAthleteNotification(entrenadorUsuari.Email, entrenadorUsuari.Nom, atletaNom, entrenadorUsuari.Idioma)
		}
	})

	token, err := auth.GenerateToken(*user, h.JWTSecret)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error generant el token"})
		return
	}

	auth.SetSessionCookie(c, auth.SessionCookieName, token, 86400)
	auth.ClearSessionCookie(c, auth.AdminSessionCookieName)
	c.JSON(http.StatusCreated, models.AuthResponse{Token: token, Usuari: *user})
}

func (h *Handler) Login(c *gin.Context) {
	var req models.LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	user, err := h.Store.GetUsuariByEmail(c.Request.Context(), req.Email)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "credencials incorrectes"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "credencials incorrectes"})
		return
	}

	if !user.Actiu {
		c.JSON(http.StatusForbidden, gin.H{"error": "el teu compte ha estat desactivat"})
		return
	}

	token, err := auth.GenerateToken(*user, h.JWTSecret)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error generant el token"})
		return
	}

	auth.SetSessionCookie(c, auth.SessionCookieName, token, 86400)
	auth.ClearSessionCookie(c, auth.AdminSessionCookieName)
	c.JSON(http.StatusOK, models.AuthResponse{Token: token, Usuari: *user})
}

func (h *Handler) Logout(c *gin.Context) {
	auth.ClearSessionCookie(c, auth.SessionCookieName)
	auth.ClearSessionCookie(c, auth.AdminSessionCookieName)
	c.JSON(http.StatusOK, gin.H{"message": "sessió tancada"})
}

func (h *Handler) GetAuthMe(c *gin.Context) {
	userID := c.GetString("user_id")
	user, err := h.Store.GetUsuariByID(c.Request.Context(), userID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "usuari no trobat"})
		return
	}
	c.JSON(http.StatusOK, user)
}

func (h *Handler) MagicLogin(c *gin.Context) {
	var req struct {
		Token string `json:"token" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "token requerit"})
		return
	}

	claims, err := auth.ValidateToken(req.Token, h.JWTSecret)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "enllaç caducat o invàlid"})
		return
	}

	if claims.Rol != "magic_link" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "token invàlid per a l'inici de sessió directe"})
		return
	}

	user, err := h.Store.GetUsuariByID(c.Request.Context(), claims.Subject)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "usuari no trobat"})
		return
	}

	if !user.Actiu {
		c.JSON(http.StatusForbidden, gin.H{"error": "el teu compte ha estat desactivat"})
		return
	}

	// Generate standard full-access token
	standardToken, err := auth.GenerateToken(*user, h.JWTSecret)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error generant el token definitiu"})
		return
	}

	auth.SetSessionCookie(c, auth.SessionCookieName, standardToken, 86400)
	auth.ClearSessionCookie(c, auth.AdminSessionCookieName)
	c.JSON(http.StatusOK, models.AuthResponse{Token: standardToken, Usuari: *user})
}


func (h *Handler) ChangePassword(c *gin.Context) {
	userID := c.GetString("user_id")

	var req models.ChangePasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	user, err := h.Store.GetUsuariByID(c.Request.Context(), userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "no s'ha trobat l'usuari"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.OldPassword)); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "la contrasenya actual és incorrecta"})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), 12)
	if err != nil {
		respondInternalError(c, "error processant la nova contrasenya", err)
		return
	}

	wasTemp := user.MustChangePassword
	if err := h.Store.UpdateUsuariPassword(c.Request.Context(), userID, string(hash)); err != nil {
		respondInternalError(c, "no s'ha pogut canviar la contrasenya", err)
		return
	}

	// Invalidem la cache d'estat d'autenticació i els tokens previs sense invalidar el nou token emès en aquest segon
	auth.RevokeUserTokensBefore(userID, time.Now().Add(-time.Second))

	updatedUser := *user
	updatedUser.MustChangePassword = false
	if updatedUser.TokenVersion <= 0 {
		updatedUser.TokenVersion = 1
	}
	updatedUser.TokenVersion++
	if refreshed, errR := h.Store.GetUsuariByID(c.Request.Context(), userID); errR == nil && refreshed != nil && refreshed.TokenVersion > user.TokenVersion {
		updatedUser = *refreshed
	}

	if newToken, errT := auth.GenerateToken(updatedUser, h.JWTSecret); errT == nil {
		auth.SetSessionCookie(c, auth.SessionCookieName, newToken, 86400)
	}

	if wasTemp && h.Notifier != nil {
		h.Notifier.NotifyOnboardingMilestone(c.Request.Context(), userID, "activated")
	}

	c.JSON(http.StatusOK, gin.H{"message": "contrasenya actualitzada correctament"})
}

func (h *Handler) UpdateIdioma(c *gin.Context) {
	userID := c.GetString("user_id")

	var req models.UpdateIdiomaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.Store.UpdateUsuariIdioma(c.Request.Context(), userID, req.Idioma); err != nil {
		respondInternalError(c, "no s'ha pogut actualitzar l'idioma", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "idioma actualitzat correctament"})
}

func (h *Handler) UpdateNotificacionsTauler(c *gin.Context) {
	userID := c.GetString("user_id")

	var req models.UpdateNotificacionsTaulerRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.Store.UpdateUsuariNotificacionsTauler(c.Request.Context(), userID, req.NotificacionsTauler); err != nil {
		respondInternalError(c, "no s'han pogut actualitzar les preferències de notificació", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "preferències de notificació actualitzades correctament"})
}

func (h *Handler) UpdateProfile(c *gin.Context) {
	userID := c.GetString("user_id")

	var req models.UpdateProfileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Verify if email is already taken by another user
	if existingUser, err := h.Store.GetUsuariByEmail(c.Request.Context(), req.Email); err == nil && existingUser.ID != userID {
		c.JSON(http.StatusConflict, gin.H{"error": "l'email ja està en ús"})
		return
	}

	if err := h.Store.UpdateUsuariProfile(c.Request.Context(), userID, req.Nom, req.Cognoms, req.Email, req.NotificacionsTauler); err != nil {
		respondInternalError(c, "error actualitzant el perfil", err)
		return
	}
	if h.Notifier != nil {
		h.Notifier.NotifyOnboardingMilestone(c.Request.Context(), userID, "profile_completed")
	}

	c.JSON(http.StatusOK, gin.H{"message": "perfil actualitzat correctament"})
}

func (h *Handler) RecoverPassword(c *gin.Context) {
	var req models.RecoverPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	user, err := h.Store.GetUsuariByEmail(c.Request.Context(), req.Email)
	if err != nil {
		// "si l'email no coincideix amb cap no es fa res"
		// To avoid email enumeration/leakage, return success
		c.JSON(http.StatusOK, gin.H{"message": "S'ha enviat un correu de restabliment si l'adreça és registrada."})
		return
	}

	if !user.Actiu {
		c.JSON(http.StatusOK, gin.H{"message": "S'ha enviat un correu de restabliment si l'adreça és registrada."})
		return
	}

	rawBytes := make([]byte, 32)
	if _, err := rand.Read(rawBytes); err != nil {
		respondInternalError(c, "error generant l'enllaç de recuperació", err)
		return
	}
	rawToken := base64.RawURLEncoding.EncodeToString(rawBytes)
	sum := sha256.Sum256([]byte(rawToken))
	tokenHash := hex.EncodeToString(sum[:])

	if err := h.Store.CreatePasswordResetToken(c.Request.Context(), user.ID, tokenHash, time.Now().Add(30*time.Minute)); err != nil {
		respondInternalError(c, "error preparant el restabliment de contrasenya", err)
		return
	}

	baseURL := strings.TrimSuffix(strings.TrimSpace(h.FrontendURL), "/")
	if baseURL == "" {
		baseURL = "https://trainee.entrenadortrail.es"
	}
	resetURL := baseURL + "/reset-password?token=" + rawToken

	toEmail, toNom, link, idioma := user.Email, user.Nom, resetURL, user.Idioma
	h.runAsync("auth.password_reset_mail", func() {
		_ = h.Mailer.SendPasswordResetLinkEmail(toEmail, toNom, link, idioma)
	})

	c.JSON(http.StatusOK, gin.H{"message": "S'ha enviat un correu de restabliment si l'adreça és registrada."})
}

func (h *Handler) ResetPasswordWithToken(c *gin.Context) {
	var req struct {
		Token       string `json:"token" binding:"required"`
		NewPassword string `json:"new_password" binding:"required,min=6"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cal un token vàlid i una nova contrasenya (mínim 6 caràcters)"})
		return
	}

	sum := sha256.Sum256([]byte(strings.TrimSpace(req.Token)))
	tokenHash := hex.EncodeToString(sum[:])

	userID, err := h.Store.ConsumePasswordResetToken(c.Request.Context(), tokenHash)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "enllaç de recuperació invàlid, caducat o ja utilitzat"})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), 12)
	if err != nil {
		respondInternalError(c, "error processant la nova contrasenya", err)
		return
	}
	if err := h.Store.UpdateUsuariPassword(c.Request.Context(), userID, string(hash)); err != nil {
		respondInternalError(c, "error actualitzant la contrasenya", err)
		return
	}
	auth.RevokeUserTokensBefore(userID, time.Now())

	c.JSON(http.StatusOK, gin.H{"message": "contrasenya actualitzada correctament"})
}

