package handlers

import (
	"fmt"
	"net/http"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/models"
	"trainee-backend/internal/uploader"
)

func (h *Handler) ListTeamCompetitions(c *gin.Context) {
	usuariID := c.GetString("user_id")
	competitions, err := h.Store.ListTeamCompetitions(c.Request.Context(), usuariID)
	if err != nil {
		respondInternalError(c, "error carregant curses d'equip", err)
		return
	}

	c.JSON(http.StatusOK, competitions)
}

func (h *Handler) CreateTeamCompetition(c *gin.Context) {
	usuariID := c.GetString("user_id")

	var req models.CreateTeamCompetitionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if req.Nom == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "el nom de la cursa és obligatori"})
		return
	}
	if req.DataInici == "" && req.Data == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "la data de la cursa és obligatòria"})
		return
	}

	for _, m := range req.Modalitats {
		if !uploader.ValidateStorageKeyPrefix(m.GpxR2Key, m.GpxURL, "team-races/", "gpx/") {
			c.JSON(http.StatusBadRequest, gin.H{"error": "clau o URL de GPX no vàlida"})
			return
		}
	}

	comp, err := h.Store.CreateTeamCompetition(c.Request.Context(), usuariID, req)
	if err != nil {
		respondInternalError(c, "error creant cursa d'equip", err)
		return
	}

	c.JSON(http.StatusCreated, comp)
}

func (h *Handler) UpdateTeamCompetition(c *gin.Context) {
	usuariID := c.GetString("user_id")
	compID := c.Param("id")
	rol := c.GetString("rol")
	if rol == "" {
		rol = c.GetString("user_rol")
	}
	isCoachOrAdmin := rol == "entrenador" || rol == "admin"

	var req models.CreateTeamCompetitionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if req.Nom == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "el nom de la cursa és obligatori"})
		return
	}
	if req.DataInici == "" && req.Data == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "la data de la cursa és obligatòria"})
		return
	}

	for _, m := range req.Modalitats {
		if !uploader.ValidateStorageKeyPrefix(m.GpxR2Key, m.GpxURL, "team-races/", "gpx/") {
			c.JSON(http.StatusBadRequest, gin.H{"error": "clau o URL de GPX no vàlida"})
			return
		}
	}

	comp, removedKeys, err := h.Store.UpdateTeamCompetition(c.Request.Context(), compID, usuariID, isCoachOrAdmin, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if h.Uploader != nil {
		for _, k := range removedKeys {
			if uploader.ValidateStorageKeyPrefix(k, "", "team-races/", "gpx/") {
				_ = h.Uploader.DeleteR2Object(c.Request.Context(), k, "")
			}
		}
	}

	c.JSON(http.StatusOK, comp)
}

func (h *Handler) DeleteTeamCompetition(c *gin.Context) {
	usuariID := c.GetString("user_id")
	compID := c.Param("id")
	rol := c.GetString("rol")
	if rol == "" {
		rol = c.GetString("user_rol")
	}
	isCoachOrAdmin := rol == "entrenador" || rol == "admin"

	keys, err := h.Store.DeleteTeamCompetition(c.Request.Context(), compID, usuariID, isCoachOrAdmin)
	if err != nil {
		respondInternalError(c, "error eliminant cursa d'equip", err)
		return
	}
	if h.Uploader != nil {
		for _, k := range keys {
			if uploader.ValidateStorageKeyPrefix(k, "", "team-races/", "gpx/") {
				_ = h.Uploader.DeleteR2Object(c.Request.Context(), k, "")
			}
		}
	}

	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

func (h *Handler) JoinTeamCompetition(c *gin.Context) {
	usuariID := c.GetString("user_id")
	compID := c.Param("id")

	var req models.JoinTeamCompetitionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.Store.JoinTeamCompetition(c.Request.Context(), compID, usuariID, req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if h.Notifier != nil && req.TransportTipus == "passatger" {
		h.Notifier.NotifyCarpoolPendingRequest(c.Request.Context(), "cursa", compID, usuariID)
	}

	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

func (h *Handler) LeaveTeamCompetition(c *gin.Context) {
	usuariID := c.GetString("user_id")
	compID := c.Param("id")

	if err := h.Store.LeaveTeamCompetition(c.Request.Context(), compID, usuariID); err != nil {
		respondInternalError(c, "error cancel·lant inscripció", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

func (h *Handler) UploadTeamCompetitionGPX(c *gin.Context) {
	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "fitxer requerit"})
		return
	}

	ext := strings.ToLower(filepath.Ext(file.Filename))
	if ext != ".gpx" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "només s'accepten fitxers .gpx"})
		return
	}

	r2Key, finalURL, err := h.Uploader.UploadAssetR2(c.Request.Context(), file, "team-races/gpx")
	if err != nil {
		respondUploadError(c, "error pujant fitxer gpx", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"url":      finalURL,
		"r2_key":   r2Key,
		"filename": file.Filename,
	})
}

func (h *Handler) GetTeamCompetitionModalitatGPX(c *gin.Context) {
	r2Key, gpxURL, filename, err := h.Store.GetTeamCompetitionModalitatGPXLocation(
		c.Request.Context(),
		c.Param("id"),
		c.Param("modalitatId"),
	)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	if h.Uploader != nil && (r2Key != "" || strings.HasPrefix(gpxURL, "/api/uploads/")) && uploader.ValidateStorageKeyPrefix(r2Key, gpxURL, "team-races/", "gpx/") {
		data, _, errRead := h.Uploader.GetR2ObjectBytes(c.Request.Context(), r2Key, gpxURL)
		if errRead == nil && len(data) > 0 {
			c.Header("Content-Disposition", fmt.Sprintf("inline; filename=%q", filename))
			c.Data(http.StatusOK, "application/gpx+xml; charset=utf-8", data)
			return
		}
	}

	if body, ok := fetchAllowedGPX(gpxURL, h.Uploader); ok {
		c.Header("Content-Disposition", fmt.Sprintf("inline; filename=%q", filename))
		c.Data(http.StatusOK, "application/gpx+xml; charset=utf-8", body)
		return
	}
	c.JSON(http.StatusNotFound, gin.H{"error": "fitxer GPX no disponible"})
}
