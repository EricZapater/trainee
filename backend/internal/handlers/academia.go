package handlers

import (
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
	"trainee-backend/internal/uploader"
)

type AcademiaHandler struct {
	Store    store.Store
	Uploader *uploader.Uploader
	Notifier *MissatgesHandler
}

func NewAcademiaHandler(s store.Store, u *uploader.Uploader) *AcademiaHandler {
	return &AcademiaHandler{Store: s, Uploader: u}
}

func (h *AcademiaHandler) isUserAcademiaEditor(c *gin.Context) bool {
	rol := c.GetString("rol")
	if rol == "admin" {
		return true
	}
	if rol == "entrenador" {
		uid := c.GetString("user_id")
		if uid != "" {
			if u, err := h.Store.GetUsuariByID(c.Request.Context(), uid); err == nil && u != nil {
				return u.EsEditorAcademia
			}
		}
	}
	return false
}

func (h *AcademiaHandler) populateSignedStreamURLs(c *gin.Context, llico *models.AcademiaLlico) {
	if llico == nil {
		return
	}
	if llico.PortadaURL == "" && llico.PortadaR2Key != "" && h.Uploader != nil {
		if pub := h.Uploader.PublicURLForKey(llico.PortadaR2Key); pub != "" {
			llico.PortadaURL = pub
		}
	}
	for i := range llico.Videos {
		v := &llico.Videos[i]
		if v.R2Key != "" && h.Uploader != nil && h.Uploader.UseR2() {
			if signed, err := h.Uploader.GeneratePresignedGetURL(c.Request.Context(), v.R2Key, 3*time.Hour); err == nil && signed != "" {
				v.StreamURL = signed
				continue
			}
		}
		v.StreamURL = v.FallbackURL
	}
}

// ============================================================
// 1. Lectura Interna (Trainees i Entrenadors)
// ============================================================

func (h *AcademiaHandler) ListCategories(c *gin.Context) {
	cats, err := h.Store.ListAcademiaCategories(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, cats)
}

func (h *AcademiaHandler) ListLlicons(c *gin.Context) {
	uid := c.GetString("user_id")
	var uidPtr *string
	if uid != "" {
		uidPtr = &uid
	}

	includeDrafts := false
	if c.Query("incloure_esborranys") == "true" && h.isUserAcademiaEditor(c) {
		includeDrafts = true
	}

	list, err := h.Store.ListAcademiaLlicons(c.Request.Context(), includeDrafts, uidPtr)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	isEditor := h.isUserAcademiaEditor(c)
	for i := range list {
		if list[i].PortadaURL == "" && list[i].PortadaR2Key != "" && h.Uploader != nil {
			list[i].PortadaURL = h.Uploader.PublicURLForKey(list[i].PortadaR2Key)
		}
		// Per als no-editors, només mostrem el magic_token si la lliçó és pública
		if !isEditor && !list[i].EsPublica {
			list[i].MagicToken = ""
		}
	}

	c.JSON(http.StatusOK, list)
}

func (h *AcademiaHandler) GetLlico(c *gin.Context) {
	id := c.Param("id")
	uid := c.GetString("user_id")
	var uidPtr *string
	if uid != "" {
		uidPtr = &uid
	}

	llico, err := h.Store.GetAcademiaLlicoByID(c.Request.Context(), id, uidPtr, "")
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	isEditor := h.isUserAcademiaEditor(c)
	if !llico.Publicada && !isEditor {
		c.JSON(http.StatusForbidden, gin.H{"error": "aquesta lliçó és un esborrany i encara no està publicada"})
		return
	}

	// Registrar obertura si no és una simple càrrega d'edició del backoffice
	if c.Query("no_track") != "true" && uidPtr != nil {
		_ = h.Store.RecordAcademiaLlicoVisita(c.Request.Context(), llico.ID, uidPtr, "", "", "intern")
		llico.MeuVista = true
	}

	h.populateSignedStreamURLs(c, llico)
	if !isEditor && !llico.EsPublica {
		llico.MagicToken = ""
	}
	c.JSON(http.StatusOK, llico)
}

func (h *AcademiaHandler) RecordVideoProgres(c *gin.Context) {
	llicoID := c.Param("id")
	videoID := c.Param("videoId")
	uid := c.GetString("user_id")
	if uid == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "usuari no autenticat"})
		return
	}

	var req models.AcademiaVideoProgressRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.Store.RecordAcademiaVideoProgres(c.Request.Context(), llicoID, videoID, &uid, req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if h.Notifier != nil {
		if allDone, errDone := h.Store.CheckAcademiaLlicoAllVideosDone(c.Request.Context(), llicoID, uid); errDone == nil && allDone {
			h.Notifier.NotifyAcademiaLessonCompleted(c.Request.Context(), llicoID, uid)
		}
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

func (h *AcademiaHandler) MarkLlicoCompletada(c *gin.Context) {
	llicoID := c.Param("id")
	uid := c.GetString("user_id")
	if uid == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "usuari no autenticat"})
		return
	}

	var req models.MarkAcademiaLlicoCompletadaRequest
	_ = c.ShouldBindJSON(&req)
	completada := true
	if req.Completada != nil {
		completada = *req.Completada
	}

	if err := h.Store.MarkAcademiaLlicoCompletada(c.Request.Context(), llicoID, uid, completada); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if completada && h.Notifier != nil {
		h.Notifier.NotifyAcademiaLessonCompleted(c.Request.Context(), llicoID, uid)
	}
	c.JSON(http.StatusOK, gin.H{"completada": completada})
}

func (h *AcademiaHandler) UpdateChecklistProgress(c *gin.Context) {
	llicoID := c.Param("id")
	uid := c.GetString("user_id")
	if uid == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "usuari no autenticat"})
		return
	}

	var req models.UpdateAcademiaChecklistRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	saved, err := h.Store.UpdateAcademiaChecklistProgress(c.Request.Context(), llicoID, uid, req.Completats)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if h.Notifier != nil {
		if allDone, errDone := h.Store.CheckAcademiaLlicoAllVideosDone(c.Request.Context(), llicoID, uid); errDone == nil && allDone {
			h.Notifier.NotifyAcademiaLessonCompleted(c.Request.Context(), llicoID, uid)
		}
	}
	c.JSON(http.StatusOK, gin.H{"checklist_completats": saved})
}

// ============================================================
// 2. Backoffice d'Edició, Pujada R2 i Analítica
// ============================================================

func (h *AcademiaHandler) CreateCategoria(c *gin.Context) {
	var req models.CreateAcademiaCategoriaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	cat, err := h.Store.UpsertAcademiaCategoriaOnTheFly(c.Request.Context(), req.Nom, req.Ordre)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, cat)
}

func (h *AcademiaHandler) DeleteCategoria(c *gin.Context) {
	id := c.Param("id")
	if err := h.Store.DeleteAcademiaCategoria(c.Request.Context(), id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "categoria eliminada"})
}

func (h *AcademiaHandler) PresignVideoUpload(c *gin.Context) {
	var req struct {
		Filename    string `json:"filename" binding:"required"`
		ContentType string `json:"content_type"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	ct := strings.TrimSpace(req.ContentType)
	if ct == "" {
		ct = "video/mp4"
	}

	if h.Uploader == nil || !h.Uploader.UseR2() {
		c.JSON(http.StatusOK, gin.H{
			"use_r2":        false,
			"fallback_mode": true,
		})
		return
	}

	uploadURL, r2Key, _, err := h.Uploader.GeneratePresignedPutURL(c.Request.Context(), "academia/videos", req.Filename, ct, 45*time.Minute)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"use_r2":       true,
		"upload_url":   uploadURL,
		"r2_key":       r2Key,
		"content_type": ct,
	})
}

func (h *AcademiaHandler) UploadAsset(c *gin.Context) {
	fileHeader, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cal adjuntar el fitxer al camp 'file'"})
		return
	}
	folder := c.DefaultPostForm("folder", "academia/assets")
	if !strings.HasPrefix(folder, "academia") {
		folder = "academia/assets"
	}

	r2Key, finalURL, err := h.Uploader.UploadAssetR2(c.Request.Context(), fileHeader, folder)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error pujant el fitxer: " + err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"r2_key":     r2Key,
		"url":        finalURL,
		"filename":   fileHeader.Filename,
		"mida_bytes": fileHeader.Size,
	})
}

func (h *AcademiaHandler) CreateLlico(c *gin.Context) {
	var req models.UpsertAcademiaLlicoRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	uid := c.GetString("user_id")
	var uidPtr *string
	if uid != "" {
		uidPtr = &uid
	}

	llico, err := h.Store.CreateAcademiaLlico(c.Request.Context(), req, uidPtr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.populateSignedStreamURLs(c, llico)
	c.JSON(http.StatusCreated, llico)
}

func (h *AcademiaHandler) UpdateLlico(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertAcademiaLlicoRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	llico, err := h.Store.UpdateAcademiaLlico(c.Request.Context(), id, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.populateSignedStreamURLs(c, llico)
	c.JSON(http.StatusOK, llico)
}

func (h *AcademiaHandler) DeleteLlico(c *gin.Context) {
	id := c.Param("id")
	if err := h.Store.DeleteAcademiaLlico(c.Request.Context(), id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "lliçó eliminada"})
}

func (h *AcademiaHandler) RegenerarMagicToken(c *gin.Context) {
	id := c.Param("id")
	newTok, err := h.Store.RegenerarAcademiaMagicToken(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"magic_token": newTok})
}

func (h *AcademiaHandler) GetAnaliticaLlico(c *gin.Context) {
	id := c.Param("id")
	res, err := h.Store.GetAcademiaLlicoAnalitica(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

// ============================================================
// 3. Vista Pública amb Magic Link + Porta Nom i Email
// ============================================================

func (h *AcademiaHandler) PublicGetMagicLlico(c *gin.Context) {
	token := c.Param("token")
	uid := c.GetString("user_id")
	var uidPtr *string
	if uid != "" {
		uidPtr = &uid
	}
	visEmail := strings.TrimSpace(c.Query("visitant_email"))
	visNom := strings.TrimSpace(c.Query("visitant_nom"))

	llico, err := h.Store.GetAcademiaLlicoByMagicToken(c.Request.Context(), token, uidPtr, visEmail)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	portada := llico.PortadaURL
	if portada == "" && llico.PortadaR2Key != "" && h.Uploader != nil {
		portada = h.Uploader.PublicURLForKey(llico.PortadaR2Key)
	}

	// Si qui obre l'enllaç ja té sessió iniciada a TrainEE, o ja s'ha identificat amb Nom + Email vàlid: desbloqueja i registra
	if uidPtr != nil || (visEmail != "" && strings.Contains(visEmail, "@") && visNom != "") {
		_ = h.Store.RecordAcademiaLlicoVisita(c.Request.Context(), llico.ID, uidPtr, visNom, visEmail, "magic_link")
		h.populateSignedStreamURLs(c, llico)
		c.JSON(http.StatusOK, models.AcademiaPublicMagicResponse{
			RequereixRegistre: false,
			LlicoID:           llico.ID,
			Titol:             llico.Titol,
			CategoriaNom:      llico.CategoriaNom,
			Tags:              llico.Tags,
			PortadaURL:        portada,
			LlicoDesbloquejada: llico,
		})
		return
	}

	// Altrament: retornem únicament la previsualització de la porta (sense exposar URLs de vídeo R2!)
	c.JSON(http.StatusOK, models.AcademiaPublicMagicResponse{
		RequereixRegistre: true,
		LlicoID:           llico.ID,
		Titol:             llico.Titol,
		CategoriaNom:      llico.CategoriaNom,
		Tags:              llico.Tags,
		PortadaURL:        portada,
	})
}

func (h *AcademiaHandler) PublicUnlockMagicLlico(c *gin.Context) {
	token := c.Param("token")
	var req models.AcademiaUnlockPublicRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cal indicar el teu nom i un correu electrònic vàlid"})
		return
	}
	nom := strings.TrimSpace(req.Nom)
	email := strings.ToLower(strings.TrimSpace(req.Email))
	if nom == "" || email == "" || !strings.Contains(email, "@") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cal indicar el teu nom i un correu electrònic vàlid"})
		return
	}

	llico, err := h.Store.GetAcademiaLlicoByMagicToken(c.Request.Context(), token, nil, email)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	_ = h.Store.RecordAcademiaLlicoVisita(c.Request.Context(), llico.ID, nil, nom, email, "magic_link")
	h.populateSignedStreamURLs(c, llico)

	c.JSON(http.StatusOK, models.AcademiaPublicMagicResponse{
		RequereixRegistre:  false,
		LlicoID:            llico.ID,
		Titol:              llico.Titol,
		CategoriaNom:       llico.CategoriaNom,
		Tags:               llico.Tags,
		PortadaURL:         llico.PortadaURL,
		LlicoDesbloquejada: llico,
	})
}

func (h *AcademiaHandler) PublicRecordVideoProgres(c *gin.Context) {
	token := c.Param("token")
	videoID := c.Param("videoId")

	var req models.AcademiaVideoProgressRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	uid := c.GetString("user_id")
	var uidPtr *string
	if uid != "" {
		uidPtr = &uid
	}

	llico, err := h.Store.GetAcademiaLlicoByMagicToken(c.Request.Context(), token, uidPtr, req.VisitantEmail)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	if err := h.Store.RecordAcademiaVideoProgres(c.Request.Context(), llico.ID, videoID, uidPtr, req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if uidPtr != nil && *uidPtr != "" && h.Notifier != nil {
		if allDone, errDone := h.Store.CheckAcademiaLlicoAllVideosDone(c.Request.Context(), llico.ID, *uidPtr); errDone == nil && allDone {
			h.Notifier.NotifyAcademiaLessonCompleted(c.Request.Context(), llico.ID, *uidPtr)
		}
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}
