package handlers

import (
	"crypto/rand"
	"encoding/base64"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"trainee-backend/internal/auth"
	"trainee-backend/internal/mailer"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
	"trainee-backend/internal/uploader"
)

type AdminHandler struct {
	Store     store.Store
	Mailer    mailer.Mailer
	JWTSecret string
	Uploader  *uploader.Uploader
}

func NewAdminHandler(s store.Store, m mailer.Mailer, jwtSecret string, u *uploader.Uploader) *AdminHandler {
	return &AdminHandler{Store: s, Mailer: m, JWTSecret: jwtSecret, Uploader: u}
}

// GetUsuaris returns all users in the system for admin view
func (h *AdminHandler) GetUsuaris(c *gin.Context) {
	ctx := c.Request.Context()
	usuaris, err := h.Store.ListAllUsuaris(ctx)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "no s'han pogut obtenir els usuaris"})
		return
	}

	c.JSON(http.StatusOK, usuaris)
}

// Impersonate generates a token for the requested user ID
func (h *AdminHandler) Impersonate(c *gin.Context) {
	targetID := c.Param("id")

	ctx := c.Request.Context()
	targetUser, err := h.Store.GetUsuariByID(ctx, targetID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "usuari no trobat"})
		return
	}

	// Generate a token just as if they logged in
	token, err := auth.GenerateToken(*targetUser, h.JWTSecret)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error generant el token"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"token": token,
		"user": gin.H{
			"id":                 targetUser.ID,
			"nom":                targetUser.Nom,
			"cognoms":            targetUser.Cognoms,
			"email":              targetUser.Email,
			"rol":                targetUser.Rol,
			"es_administracio":     targetUser.EsAdministracio,
			"es_editor_academia":   targetUser.EsEditorAcademia,
			"es_estadistiques":     targetUser.EsEstadistiques,
			"must_change_password": targetUser.MustChangePassword,
			"actiu":                targetUser.Actiu,
			"idioma":             targetUser.Idioma,
		},
	})
}

func (h *AdminHandler) ToggleUsuariAdministracio(c *gin.Context) {
	targetID := c.Param("id")
	var req models.ToggleUsuariAdministracioRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.Store.UpdateUsuariAdministracio(c.Request.Context(), targetID, req.EsAdministracio); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "permís d'administració actualitzat", "es_administracio": req.EsAdministracio})
}

func (h *AdminHandler) ToggleUsuariEditorAcademia(c *gin.Context) {
	targetID := c.Param("id")
	var req models.ToggleUsuariEditorAcademiaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.Store.UpdateUsuariEditorAcademia(c.Request.Context(), targetID, req.EsEditorAcademia); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "permís d'editor d'Acadèmia actualitzat", "es_editor_academia": req.EsEditorAcademia})
}

func (h *AdminHandler) ToggleUsuariEstadistiques(c *gin.Context) {
	targetID := c.Param("id")
	var req models.ToggleUsuariEstadistiquesRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.Store.UpdateUsuariEstadistiques(c.Request.Context(), targetID, req.EsEstadistiques); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "permís d'Estadístiques actualitzat", "es_estadistiques": req.EsEstadistiques})
}

func (h *AdminHandler) ToggleUsuariCompromisWellness(c *gin.Context) {
	targetID := c.Param("id")
	var req models.ToggleCompromisWellnessRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.Store.UpdateUsuariCompromisWellness(c.Request.Context(), targetID, req.CompromisWellness); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "compromís wellness actualitzat", "compromis_wellness": req.CompromisWellness})
}

func generateRandomPassword(length int) (string, error) {
	b := make([]byte, length)
	_, err := rand.Read(b)
	if err != nil {
		return "", err
	}
	return base64.URLEncoding.EncodeToString(b)[:length], nil
}

// ResetPassword generates a new password, saves it, and sends it by email
func (h *AdminHandler) ResetPassword(c *gin.Context) {
	targetID := c.Param("id")
	ctx := c.Request.Context()

	targetUser, err := h.Store.GetUsuariByID(ctx, targetID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "usuari no trobat"})
		return
	}

	newPassword, err := generateRandomPassword(12)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error generant la nova contrasenya"})
		return
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error xifrant la contrasenya"})
		return
	}

	if err := h.Store.UpdateUsuariPassword(ctx, targetID, string(hashedPassword)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error actualitzant la contrasenya"})
		return
	}

	if err := h.Mailer.SendPasswordResetNotification(targetUser.Email, targetUser.Nom, newPassword, targetUser.Idioma); err != nil {
		c.JSON(http.StatusOK, gin.H{"message": "contrasenya restablerta, però ha fallat l'enviament del correu", "email_error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "contrasenya restablerta i correu enviat"})
}

func (h *AdminHandler) ForceBrevoSync(c *gin.Context) {
	targetID := c.Param("id")
	ctx := c.Request.Context()

	if err := h.Store.ForceBrevoSync(ctx, targetID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error iniciant sincronització"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Sincronització en procés"})
}

func (h *AdminHandler) GetBillingFormSyncPreview(c *gin.Context) {
	formID := c.Query("form_id")
	res, err := h.Store.GetAdminBillingSyncPreview(c.Request.Context(), formID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *AdminHandler) ApplyBillingFormSync(c *gin.Context) {
	var req models.AdminBillingSyncApplyRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	res, err := h.Store.ApplyAdminBillingSync(c.Request.Context(), req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *AdminHandler) GetR2StorageStats(c *gin.Context) {
	if h.Uploader == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "uploader no disponible"})
		return
	}
	forceRefresh := c.Query("refresh") == "true"
	stats, err := h.Uploader.GetR2StorageStats(c.Request.Context(), forceRefresh)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, stats)
}

func (h *AdminHandler) DeleteR2StorageObject(c *gin.Context) {
	if h.Uploader == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "uploader no disponible"})
		return
	}
	var req struct {
		Key string `json:"key" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	clean := strings.TrimSpace(req.Key)
	if clean == "" || strings.Contains(clean, "..") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "clau de fitxer no vàlida"})
		return
	}
	fallback := ""
	if !h.Uploader.UseR2() {
		fallback = "/api/uploads/" + strings.TrimPrefix(clean, "/")
	}
	if err := h.Uploader.DeleteR2Object(c.Request.Context(), clean, fallback); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "eliminat"})
}
