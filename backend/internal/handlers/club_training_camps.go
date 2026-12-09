package handlers

import (
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/mailer"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
	"trainee-backend/internal/uploader"
)

type ClubTrainingCampsHandler struct {
	Store       store.Store
	Uploader    *uploader.Uploader
	Mailer      mailer.Mailer
	FrontendURL string
}

func NewClubTrainingCampsHandler(s store.Store, u *uploader.Uploader, m mailer.Mailer, frontendURL string) *ClubTrainingCampsHandler {
	return &ClubTrainingCampsHandler{
		Store:       s,
		Uploader:    u,
		Mailer:      m,
		FrontendURL: strings.TrimSuffix(strings.TrimSpace(frontendURL), "/"),
	}
}

func (h *ClubTrainingCampsHandler) ListCamps(c *gin.Context) {
	rol := c.GetString("rol")
	uid := c.GetString("user_id")
	var viewerID *string
	if uid != "" {
		viewerID = &uid
	}
	includeDrafts := rol == "entrenador" || rol == "admin"
	list, err := h.Store.ListClubTrainingCamps(c.Request.Context(), includeDrafts, viewerID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error llistant training camps"})
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *ClubTrainingCampsHandler) GetCamp(c *gin.Context) {
	uid := c.GetString("user_id")
	email := c.GetString("email")
	rol := c.GetString("rol")
	isCoach := rol == "entrenador" || rol == "admin"
	var viewerID *string
	if uid != "" {
		viewerID = &uid
	}
	detail, err := h.Store.GetClubTrainingCampDetailByID(c.Request.Context(), c.Param("id"), viewerID, email, c.Query("manage_token"), isCoach)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, detail)
}

func (h *ClubTrainingCampsHandler) PublicGetCamp(c *gin.Context) {
	uid := c.GetString("user_id")
	email := c.GetString("email")
	rol := c.GetString("rol")
	isCoach := rol == "entrenador" || rol == "admin"
	var viewerID *string
	if uid != "" {
		viewerID = &uid
	}
	detail, err := h.Store.GetClubTrainingCampDetailByPublicToken(c.Request.Context(), c.Param("token"), viewerID, email, c.Query("manage_token"), isCoach)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, detail)
}

func (h *ClubTrainingCampsHandler) serveCampGPXData(c *gin.Context, campID, publicToken, nivellID string) {
	r2Key, gpxURL, filename, err := h.Store.GetClubCampNivellGPXLocation(c.Request.Context(), campID, publicToken, nivellID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	if h.Uploader != nil && (r2Key != "" || strings.HasPrefix(gpxURL, "/api/uploads/")) {
		data, _, errRead := h.Uploader.GetR2ObjectBytes(c.Request.Context(), r2Key, gpxURL)
		if errRead == nil && len(data) > 0 {
			c.Header("Content-Disposition", fmt.Sprintf("inline; filename=%q", filename))
			c.Data(http.StatusOK, "application/gpx+xml; charset=utf-8", data)
			return
		}
	}
	if strings.HasPrefix(gpxURL, "http://") || strings.HasPrefix(gpxURL, "https://") {
		resp, errHTTP := http.Get(gpxURL)
		if errHTTP == nil {
			defer resp.Body.Close()
			if resp.StatusCode >= 200 && resp.StatusCode < 300 {
				body, errB := io.ReadAll(io.LimitReader(resp.Body, 25*1024*1024))
				if errB == nil {
					c.Header("Content-Disposition", fmt.Sprintf("inline; filename=%q", filename))
					c.Data(http.StatusOK, "application/gpx+xml; charset=utf-8", body)
					return
				}
			}
		}
	}
	c.JSON(http.StatusNotFound, gin.H{"error": "fitxer GPX no disponible"})
}

func (h *ClubTrainingCampsHandler) GetNivellGPX(c *gin.Context) {
	h.serveCampGPXData(c, c.Param("id"), "", c.Param("nivellId"))
}

func (h *ClubTrainingCampsHandler) PublicGetNivellGPX(c *gin.Context) {
	h.serveCampGPXData(c, "", c.Param("token"), c.Param("nivellId"))
}

func (h *ClubTrainingCampsHandler) InscriureIntern(c *gin.Context) {
	uid := c.GetString("user_id")
	if uid == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "cal iniciar sessió"})
		return
	}
	var req models.InscriureCampInternRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	res, err := h.Store.UpsertClubCampInscripcioInterna(c.Request.Context(), c.Param("id"), uid, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *ClubTrainingCampsHandler) CancelarInscripcioInterna(c *gin.Context) {
	uid := c.GetString("user_id")
	if err := h.Store.CancelClubCampInscripcio(c.Request.Context(), c.Param("id"), &uid, "", ""); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "cancel·lada"})
}

func (h *ClubTrainingCampsHandler) PublicInscriureExtern(c *gin.Context) {
	var req models.InscriureCampExternRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	res, camp, err := h.Store.UpsertClubCampInscripcioExternaByToken(c.Request.Context(), c.Param("token"), req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if h.Mailer != nil && res.Email != "" && camp != nil {
		baseURL := h.FrontendURL
		if baseURL == "" {
			baseURL = "https://pre.trainee.ericzapater.cat"
		}
		manageURL := fmt.Sprintf("%s/club/c/%s?manage_token=%s", baseURL, camp.PublicToken, res.ManageToken)
		dataLabel := fmt.Sprintf("%s → %s", camp.DataInici, camp.DataFi)
		nivNom := res.NivellNom
		if nivNom == "" {
			nivNom = "Inscripció general"
		}
		_ = h.Mailer.SendClubSortidaConfirmation(
			res.Email,
			strings.TrimSpace(res.Nom+" "+res.Cognoms),
			camp.Titol,
			dataLabel,
			camp.Ubicacio,
			camp.GoogleMapsURL,
			nivNom,
			"Training Camp (formulari mèdic i condicions enregistrat)",
			manageURL,
		)
	}

	c.JSON(http.StatusOK, res)
}

func (h *ClubTrainingCampsHandler) PublicCancelarExtern(c *gin.Context) {
	var req models.CancelCampExternRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "manage_token requerit"})
		return
	}
	if err := h.Store.CancelClubCampInscripcio(c.Request.Context(), "", nil, c.Param("token"), req.ManageToken); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "cancel·lada"})
}

func (h *ClubTrainingCampsHandler) PresignFotoIntern(c *gin.Context) {
	var req models.PresignClubAssetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if h.Uploader == nil || !h.Uploader.UseR2() {
		c.JSON(http.StatusOK, gin.H{"use_r2": false})
		return
	}
	ct := strings.TrimSpace(req.ContentType)
	if ct == "" {
		ct = "image/jpeg"
	}
	folder := fmt.Sprintf("club/camps/%s/album", c.Param("id"))
	uploadURL, r2Key, pubURL, err := h.Uploader.GeneratePresignedPutURL(c.Request.Context(), folder, req.Filename, ct, 20*time.Minute)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"use_r2":       true,
		"upload_url":   uploadURL,
		"r2_key":       r2Key,
		"public_url":   pubURL,
		"content_type": ct,
	})
}

func (h *ClubTrainingCampsHandler) UploadFotoDirectIntern(c *gin.Context) {
	campID := c.Param("id")
	uid := c.GetString("user_id")
	u, errU := h.Store.GetUsuariByID(c.Request.Context(), uid)
	if errU != nil || u == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "usuari no trobat"})
		return
	}
	fileHeader, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cal adjuntar la fotografia"})
		return
	}
	folder := fmt.Sprintf("club/camps/%s/album", campID)
	r2Key, finalURL, err := h.Uploader.UploadAssetR2(c.Request.Context(), fileHeader, folder)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	amplada, _ := strconv.Atoi(c.PostForm("amplada"))
	alcada, _ := strconv.Atoi(c.PostForm("alcada"))
	peu := c.PostForm("peu_foto")
	foto, err := h.Store.AddClubCampFoto(c.Request.Context(), campID, &uid, formatNomCurt(u.Nom, u.Cognoms), u.Email, models.CreateClubFotoRequest{
		R2Key:     r2Key,
		URL:       finalURL,
		PeuFoto:   peu,
		Amplada:   amplada,
		Alcada:    alcada,
		MidaBytes: fileHeader.Size,
	})
	if err != nil {
		_ = h.Uploader.DeleteR2Object(c.Request.Context(), r2Key, finalURL)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, foto)
}

func (h *ClubTrainingCampsHandler) AddFotoIntern(c *gin.Context) {
	campID := c.Param("id")
	uid := c.GetString("user_id")
	u, errU := h.Store.GetUsuariByID(c.Request.Context(), uid)
	if errU != nil || u == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "usuari no trobat"})
		return
	}
	var req models.CreateClubFotoRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	foto, err := h.Store.AddClubCampFoto(c.Request.Context(), campID, &uid, formatNomCurt(u.Nom, u.Cognoms), u.Email, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, foto)
}

func (h *ClubTrainingCampsHandler) DeleteFotoIntern(c *gin.Context) {
	uid := c.GetString("user_id")
	email := c.GetString("email")
	rol := c.GetString("rol")
	isCoach := rol == "entrenador" || rol == "admin"
	r2Key, url, err := h.Store.DeleteClubCampFoto(c.Request.Context(), c.Param("id"), c.Param("fotoId"), &uid, email, isCoach)
	if err != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
		return
	}
	if h.Uploader != nil {
		_ = h.Uploader.DeleteR2Object(c.Request.Context(), r2Key, url)
	}
	c.JSON(http.StatusOK, gin.H{"status": "eliminada"})
}

func (h *ClubTrainingCampsHandler) CreateCamp(c *gin.Context) {
	uid := c.GetString("user_id")
	var creatPer *string
	if uid != "" {
		creatPer = &uid
	}
	var req models.UpsertClubTrainingCampRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	created, err := h.Store.CreateClubTrainingCamp(c.Request.Context(), req, creatPer)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, created)
}

func (h *ClubTrainingCampsHandler) UpdateCamp(c *gin.Context) {
	var req models.UpsertClubTrainingCampRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	updated, obsoleteKeys, err := h.Store.UpdateClubTrainingCamp(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if h.Uploader != nil {
		for _, k := range obsoleteKeys {
			_ = h.Uploader.DeleteR2Object(c.Request.Context(), k, "")
		}
	}
	c.JSON(http.StatusOK, updated)
}

func (h *ClubTrainingCampsHandler) DeleteCamp(c *gin.Context) {
	keys, err := h.Store.DeleteClubTrainingCamp(c.Request.Context(), c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if h.Uploader != nil {
		for _, k := range keys {
			_ = h.Uploader.DeleteR2Object(c.Request.Context(), k, "")
		}
	}
	c.JSON(http.StatusOK, gin.H{"status": "eliminat"})
}

func (h *ClubTrainingCampsHandler) DeleteFotosBatch(c *gin.Context) {
	var req struct {
		FotoIDs   []string `json:"foto_ids"`
		DeleteAll bool     `json:"delete_all"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	keys, err := h.Store.DeleteClubCampFotosBatch(c.Request.Context(), c.Param("id"), req.FotoIDs, req.DeleteAll)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if h.Uploader != nil {
		for _, k := range keys {
			if strings.HasPrefix(k, "http://") || strings.HasPrefix(k, "https://") || strings.HasPrefix(k, "/api/uploads/") {
				_ = h.Uploader.DeleteR2Object(c.Request.Context(), "", k)
			} else {
				_ = h.Uploader.DeleteR2Object(c.Request.Context(), k, "")
			}
		}
	}
	c.JSON(http.StatusOK, gin.H{"deleted": len(keys)})
}

func (h *ClubTrainingCampsHandler) GetEstudi(c *gin.Context) {
	res, err := h.Store.GetClubTrainingCampEstudi(c.Request.Context(), c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *ClubTrainingCampsHandler) FacturarInscripcio(c *gin.Context) {
	var req models.FacturarCampInscripcioRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	fac, err := h.Store.FacturarClubCampInscripcio(c.Request.Context(), c.Param("id"), c.Param("inscripcioId"), req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, fac)
}

func (h *ClubTrainingCampsHandler) CreateCompra(c *gin.Context) {
	var req models.CreateCampCompraRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	cp, err := h.Store.CreateClubCampCompra(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, cp)
}

func (h *ClubTrainingCampsHandler) UnlinkCompra(c *gin.Context) {
	if err := h.Store.UnlinkClubCampCompra(c.Request.Context(), c.Param("id"), c.Param("compraId")); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}
