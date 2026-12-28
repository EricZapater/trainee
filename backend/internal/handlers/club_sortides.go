package handlers

import (
	"bytes"
	"context"
	"encoding/csv"
	"fmt"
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

type ClubSortidesHandler struct {
	Store       store.Store
	Uploader    *uploader.Uploader
	Mailer      mailer.Mailer
	FrontendURL string
	Notifier    *MissatgesHandler
	WorkerPool  AsyncRunner
}

func NewClubSortidesHandler(s store.Store, u *uploader.Uploader, m mailer.Mailer, frontendURL string) *ClubSortidesHandler {
	return &ClubSortidesHandler{
		Store:       s,
		Uploader:    u,
		Mailer:      m,
		FrontendURL: strings.TrimSuffix(strings.TrimSpace(frontendURL), "/"),
	}
}

func (h *ClubSortidesHandler) SetWorkerPool(p AsyncRunner) {
	h.WorkerPool = p
}

func (h *ClubSortidesHandler) runAsync(name string, fn func()) {
	submitAsync(h.WorkerPool, name, fn)
}

func isClubCoachOrAdmin(c *gin.Context) bool {
	rol := c.GetString("rol")
	return rol == "admin" || rol == "entrenador"
}

func (h *ClubSortidesHandler) resolveBaseURL(c *gin.Context) string {
	if h.FrontendURL != "" {
		return h.FrontendURL
	}
	scheme := "https"
	if proto := c.GetHeader("X-Forwarded-Proto"); proto != "" {
		scheme = proto
	} else if c.Request.TLS == nil && strings.Contains(c.Request.Host, "localhost") {
		scheme = "http"
	}
	return fmt.Sprintf("%s://%s", scheme, c.Request.Host)
}

func formatTransportSummary(in *models.ClubSortidaInscripcio) string {
	switch in.TransportTipus {
	case "ofereix_cotxe":
		return fmt.Sprintf("Ofereixes el teu cotxe des de %s (%d places lliures)", in.CotxeOrigen, in.CotxePlacesTotals)
	case "passatger":
		return "Plaça reservada en cotxe compartit"
	case "pendent_cotxe":
		return "Pendent d'assignar plaça de cotxe"
	default:
		return "Vens pel teu compte"
	}
}

func (h *ClubSortidesHandler) deleteR2KeysAsync(keys []string) {
	if h.Uploader == nil || len(keys) == 0 {
		return
	}
	toDelete := append([]string(nil), keys...)
	h.runAsync("club_sortides.delete_r2", func() {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		for _, k := range toDelete {
			if strings.TrimSpace(k) == "" {
				continue
			}
			_ = h.Uploader.DeleteR2Object(ctx, k, "")
		}
	})
}

// ============================================================
// 1. Endpoints Autenticats Interns (/api/club/...)
// ============================================================

func (h *ClubSortidesHandler) ListSortides(c *gin.Context) {
	uid := c.GetString("user_id")
	var uidPtr *string
	if uid != "" {
		uidPtr = &uid
	}
	list, err := h.Store.ListClubSortides(c.Request.Context(), isClubCoachOrAdmin(c), uidPtr)
	if err != nil {
		respondInternalError(c, "error carregant sortides", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *ClubSortidesHandler) GetSortida(c *gin.Context) {
	id := c.Param("id")
	uid := c.GetString("user_id")
	var uidPtr *string
	if uid != "" {
		uidPtr = &uid
	}
	res, err := h.Store.GetClubSortidaDetailByID(c.Request.Context(), id, uidPtr, "", c.Query("m"), isClubCoachOrAdmin(c))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *ClubSortidesHandler) serveGPXData(c *gin.Context, sortidaID, publicToken, modalitatID string) {
	r2Key, gpxURL, filename, err := h.Store.GetClubModalitatGPXLocation(c.Request.Context(), sortidaID, publicToken, modalitatID)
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

	// Fallback HTTP fetch només si apunta al host públic configurat a R2 (evita SSRF)
	if body, ok := fetchAllowedGPX(gpxURL, h.Uploader); ok {
		c.Header("Content-Disposition", fmt.Sprintf("inline; filename=%q", filename))
		c.Data(http.StatusOK, "application/gpx+xml; charset=utf-8", body)
		return
	}
	c.JSON(http.StatusNotFound, gin.H{"error": "fitxer GPX no disponible"})
}

func (h *ClubSortidesHandler) GetModalitatGPX(c *gin.Context) {
	h.serveGPXData(c, c.Param("id"), "", c.Param("modalitatId"))
}

func (h *ClubSortidesHandler) InscriureIntern(c *gin.Context) {
	sortidaID := c.Param("id")
	uid := c.GetString("user_id")
	if uid == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "cal iniciar sessió"})
		return
	}
	var req models.InscriureInternRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	res, err := h.Store.UpsertClubInscripcioInterna(c.Request.Context(), sortidaID, uid, req)
	if err != nil {
		if strings.Contains(err.Error(), "acaba d'omplir") {
			c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if h.Notifier != nil && res.TransportTipus == "passatger" && res.EstatSolicitud == "pendent" {
		h.Notifier.NotifyCarpoolPendingRequest(c.Request.Context(), "sortida", sortidaID, uid)
	}
	c.JSON(http.StatusOK, res)
}

func (h *ClubSortidesHandler) CancelarInscripcioInterna(c *gin.Context) {
	sortidaID := c.Param("id")
	uid := c.GetString("user_id")
	if err := h.Store.CancelClubInscripcio(c.Request.Context(), sortidaID, &uid, "", ""); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "cancel·lada"})
}

// Fotos Àlbum Hoffman (Intern)
func (h *ClubSortidesHandler) PresignFotoIntern(c *gin.Context) {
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
	folder := fmt.Sprintf("club/sortides/%s/album", c.Param("id"))
	uploadURL, r2Key, pubURL, err := h.Uploader.GeneratePresignedPutURL(c.Request.Context(), folder, req.Filename, ct, 20*time.Minute)
	if err != nil {
		respondInternalError(c, "error generant URL de pujada", err)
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

func (h *ClubSortidesHandler) UploadFotoDirectIntern(c *gin.Context) {
	sortidaID := c.Param("id")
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
	folder := fmt.Sprintf("club/sortides/%s/album", sortidaID)
	r2Key, finalURL, err := h.Uploader.UploadAssetR2(c.Request.Context(), fileHeader, folder)
	if err != nil {
		respondUploadError(c, "error pujant la fotografia", err)
		return
	}

	amplada, _ := strconv.Atoi(c.PostForm("amplada"))
	alcada, _ := strconv.Atoi(c.PostForm("alcada"))
	peu := c.PostForm("peu_foto")

	foto, err := h.Store.AddClubSortidaFoto(c.Request.Context(), sortidaID, &uid, formatNomCurt(u.Nom, u.Cognoms), u.Email, models.CreateClubFotoRequest{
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

func (h *ClubSortidesHandler) AddFotoIntern(c *gin.Context) {
	sortidaID := c.Param("id")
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
	if !uploader.ValidateStorageKeyPrefix(req.R2Key, req.URL, "club/sortides/"+sortidaID+"/", "club/sortides/") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "clau o URL de fitxer no vàlida"})
		return
	}
	foto, err := h.Store.AddClubSortidaFoto(c.Request.Context(), sortidaID, &uid, formatNomCurt(u.Nom, u.Cognoms), u.Email, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, foto)
}

func (h *ClubSortidesHandler) DeleteFotoIntern(c *gin.Context) {
	sortidaID := c.Param("id")
	fotoID := c.Param("fotoId")
	uid := c.GetString("user_id")
	r2Key, url, err := h.Store.DeleteClubSortidaFoto(c.Request.Context(), sortidaID, fotoID, &uid, "", isClubCoachOrAdmin(c))
	if err != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
		return
	}
	if h.Uploader != nil && uploader.ValidateStorageKeyPrefix(r2Key, url, "club/sortides/") {
		_ = h.Uploader.DeleteR2Object(c.Request.Context(), r2Key, url)
	}
	c.JSON(http.StatusOK, gin.H{"status": "eliminada"})
}

func formatNomCurt(nom, cognoms string) string {
	n := strings.TrimSpace(nom)
	c := strings.TrimSpace(cognoms)
	if n == "" && c == "" {
		return "Trainee"
	}
	if c == "" {
		return n
	}
	r := []rune(c)
	return fmt.Sprintf("%s %s.", n, strings.ToUpper(string(r[0])))
}

// ============================================================
// 2. Backoffice Entrenadors & Admin (/api/club/gestio/...)
// ============================================================

func (h *ClubSortidesHandler) CreateSortida(c *gin.Context) {
	var req models.UpsertClubSortidaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	uid := c.GetString("user_id")
	var uidPtr *string
	if uid != "" {
		uidPtr = &uid
	}
	res, err := h.Store.CreateClubSortida(c.Request.Context(), req, uidPtr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, res)
}

func (h *ClubSortidesHandler) UpdateSortida(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertClubSortidaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	res, obsoleteKeys, err := h.Store.UpdateClubSortida(c.Request.Context(), id, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.deleteR2KeysAsync(obsoleteKeys)
	c.JSON(http.StatusOK, res)
}

func (h *ClubSortidesHandler) DeleteSortida(c *gin.Context) {
	id := c.Param("id")
	keysToDelete, err := h.Store.DeleteClubSortida(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.deleteR2KeysAsync(keysToDelete)
	c.JSON(http.StatusOK, gin.H{"status": "eliminada"})
}

func (h *ClubSortidesHandler) UploadGestioAssetR2(c *gin.Context) {
	fileHeader, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cal adjuntar el fitxer al camp 'file'"})
		return
	}
	folder := uploader.SanitizeSubfolder(c.DefaultPostForm("folder", "club/assets"), "club", "club/assets")
	r2Key, finalURL, err := h.Uploader.UploadAssetR2(c.Request.Context(), fileHeader, folder)
	if err != nil {
		respondUploadError(c, "error pujant el fitxer", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"r2_key":     r2Key,
		"url":        finalURL,
		"filename":   fileHeader.Filename,
		"mida_bytes": fileHeader.Size,
	})
}

func (h *ClubSortidesHandler) GetCoordinacio(c *gin.Context) {
	res, err := h.Store.GetClubSortidaCoordinacio(c.Request.Context(), c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *ClubSortidesHandler) AssignarCotxeManual(c *gin.Context) {
	inscripcioID := c.Param("inscripcioId")
	var req models.AssignarCotxeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.Store.AssignarCotxeManual(c.Request.Context(), inscripcioID, req.CotxeInscripcioID); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "assignat"})
}

func (h *ClubSortidesHandler) ListExterns(c *gin.Context) {
	onlyOptIn := c.Query("only_optin") == "true"
	var captatPtr *bool
	if v := c.Query("captat"); v == "true" {
		b := true
		captatPtr = &b
	} else if v == "false" {
		b := false
		captatPtr = &b
	}
	list, err := h.Store.ListClubExterns(c.Request.Context(), onlyOptIn, captatPtr, c.Query("q"))
	if err != nil {
		respondInternalError(c, "error carregant contactes externs", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *ClubSortidesHandler) UpdateExtern(c *gin.Context) {
	var req models.UpdateClubExternRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	res, err := h.Store.UpdateClubExtern(c.Request.Context(), c.Param("externId"), req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *ClubSortidesHandler) ExportExternsCSV(c *gin.Context) {
	onlyOptIn := c.Query("only_optin") == "true"
	var captatPtr *bool
	if v := c.Query("captat"); v == "true" {
		b := true
		captatPtr = &b
	} else if v == "false" {
		b := false
		captatPtr = &b
	}
	list, err := h.Store.ListClubExterns(c.Request.Context(), onlyOptIn, captatPtr, c.Query("q"))
	if err != nil {
		respondInternalError(c, "error exportant contactes externs", err)
		return
	}

	var buf bytes.Buffer
	// BOM UTF-8 perquè Excel obri accents directament sense trencar caràcters
	buf.Write([]byte{0xEF, 0xBB, 0xBF})
	w := csv.NewWriter(&buf)
	w.Comma = ';'
	_ = w.Write([]string{"Nom", "Cognoms", "Email", "Telèfon", "Població", "Accepta Correus (RGPD)", "Inscrit al Club", "Sortides", "Notes"})
	for _, x := range list {
		opt := "No"
		if x.AcceptaEmails {
			opt = "Sí"
		}
		capStr := "No"
		if x.CaptatPerLaSecta {
			capStr = "Sí"
		}
		_ = w.Write([]string{
			x.Nom, x.Cognoms, x.Email, x.Telefon, x.Poblacio,
			opt, capStr, strconv.Itoa(x.NumSortides), x.Notes,
		})
	}
	w.Flush()

	c.Header("Content-Disposition", "attachment; filename=\"club_externs.csv\"")
	c.Data(http.StatusOK, "text/csv; charset=utf-8", buf.Bytes())
}

func (h *ClubSortidesHandler) DeleteFotosBatch(c *gin.Context) {
	sortidaID := c.Param("id")
	var req struct {
		FotoIDs   []string `json:"foto_ids"`
		DeleteAll bool     `json:"delete_all"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	keys, err := h.Store.DeleteClubSortidaFotosBatch(c.Request.Context(), sortidaID, req.FotoIDs, req.DeleteAll)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.deleteR2KeysAsync(keys)
	c.JSON(http.StatusOK, gin.H{"status": "eliminades", "count": len(keys)})
}

// ============================================================
// 3. Endpoints Públics Sense Login (/api/public/club/...)
// ============================================================

func (h *ClubSortidesHandler) PublicGetSortida(c *gin.Context) {
	token := c.Param("token")
	uid := c.GetString("user_id")
	var uidPtr *string
	if uid != "" {
		uidPtr = &uid
	}
	res, err := h.Store.GetClubSortidaDetailByPublicToken(c.Request.Context(), token, uidPtr, c.Query("email"), c.Query("m"), isClubCoachOrAdmin(c))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *ClubSortidesHandler) PublicGetModalitatGPX(c *gin.Context) {
	h.serveGPXData(c, "", c.Param("token"), c.Param("modalitatId"))
}

func (h *ClubSortidesHandler) PublicInscriureExtern(c *gin.Context) {
	token := c.Param("token")
	var req models.InscriureExternRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	inscripcio, sortida, err := h.Store.UpsertClubInscripcioExternaByToken(c.Request.Context(), token, req)
	if err != nil {
		if strings.Contains(err.Error(), "acaba d'omplir") {
			c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Enviar correu automàtic de confirmació amb el manage_token en segon pla
	if h.Mailer != nil && sortida != nil {
		baseURL := h.resolveBaseURL(c)
		manageURL := fmt.Sprintf("%s/club/s/%s?m=%s", baseURL, sortida.PublicToken, inscripcio.ManageToken)
		loc, _ := time.LoadLocation("Europe/Madrid")
		dt := sortida.DataHora
		if loc != nil {
			dt = dt.In(loc)
		}
		dataLabel := dt.Format("02/01/2006 · 15:04h")
		transportSummary := formatTransportSummary(inscripcio)
		toName := strings.TrimSpace(inscripcio.Nom)
		if toName == "" {
			toName = "Company/a"
		}
		email, nom, sTitol, dLabel, pTrobada, gMaps, modNom, tResum, mURL := inscripcio.Email, toName, sortida.Titol, dataLabel, sortida.PuntTrobada, sortida.GoogleMapsURL, inscripcio.ModalitatNom, transportSummary, manageURL
		h.runAsync("club_sortides.confirm_mail", func() {
			_ = h.Mailer.SendClubSortidaConfirmation(email, nom, sTitol, dLabel, pTrobada, gMaps, modNom, tResum, mURL)
		})
	}

	c.JSON(http.StatusOK, inscripcio)
}

func (h *ClubSortidesHandler) PublicCancelarExtern(c *gin.Context) {
	token := c.Param("token")
	var req models.CancelExternRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.Store.CancelClubInscripcio(c.Request.Context(), "", nil, token, req.ManageToken); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "cancel·lada"})
}

func (h *ClubSortidesHandler) PublicPresignFoto(c *gin.Context) {
	token := c.Param("token")
	var req models.PresignClubAssetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	sortidaID, _, _, errAuth := h.Store.VerifyClubExternUploadAuth(c.Request.Context(), token, req.Email, req.ManageToken)
	if errAuth != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": errAuth.Error()})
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
	folder := fmt.Sprintf("club/sortides/%s/album", sortidaID)
	uploadURL, r2Key, pubURL, err := h.Uploader.GeneratePresignedPutURL(c.Request.Context(), folder, req.Filename, ct, 20*time.Minute)
	if err != nil {
		respondInternalError(c, "error generant URL de pujada", err)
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

func (h *ClubSortidesHandler) PublicUploadFotoDirect(c *gin.Context) {
	token := c.Param("token")
	email := c.PostForm("email")
	manageToken := c.PostForm("manage_token")

	sortidaID, upNom, upEmail, errAuth := h.Store.VerifyClubExternUploadAuth(c.Request.Context(), token, email, manageToken)
	if errAuth != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": errAuth.Error()})
		return
	}

	fileHeader, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cal adjuntar la fotografia"})
		return
	}
	folder := fmt.Sprintf("club/sortides/%s/album", sortidaID)
	r2Key, finalURL, err := h.Uploader.UploadAssetR2(c.Request.Context(), fileHeader, folder)
	if err != nil {
		respondUploadError(c, "error pujant la fotografia", err)
		return
	}

	amplada, _ := strconv.Atoi(c.PostForm("amplada"))
	alcada, _ := strconv.Atoi(c.PostForm("alcada"))
	peu := c.PostForm("peu_foto")

	foto, err := h.Store.AddClubSortidaFoto(c.Request.Context(), sortidaID, nil, upNom, upEmail, models.CreateClubFotoRequest{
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

func (h *ClubSortidesHandler) PublicAddFoto(c *gin.Context) {
	token := c.Param("token")
	var req models.CreateClubFotoRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	sortidaID, upNom, upEmail, errAuth := h.Store.VerifyClubExternUploadAuth(c.Request.Context(), token, req.Email, req.ManageToken)
	if errAuth != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": errAuth.Error()})
		return
	}
	if !uploader.ValidateStorageKeyPrefix(req.R2Key, req.URL, "club/sortides/"+sortidaID+"/", "club/sortides/") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "clau o URL de fitxer no vàlida"})
		return
	}
	foto, err := h.Store.AddClubSortidaFoto(c.Request.Context(), sortidaID, nil, upNom, upEmail, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, foto)
}

func (h *ClubSortidesHandler) PublicDeleteFoto(c *gin.Context) {
	token := c.Param("token")
	fotoID := c.Param("fotoId")
	manageToken := strings.TrimSpace(c.Query("m"))
	if manageToken == "" {
		c.JSON(http.StatusForbidden, gin.H{"error": "cal un enllaç de gestió vàlid per eliminar fotografies"})
		return
	}

	sortidaID, _, verifiedEmail, errAuth := h.Store.VerifyClubExternUploadAuth(c.Request.Context(), token, "", manageToken)
	if errAuth != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": errAuth.Error()})
		return
	}
	r2Key, url, err := h.Store.DeleteClubSortidaFoto(c.Request.Context(), sortidaID, fotoID, nil, verifiedEmail, false)
	if err != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
		return
	}
	if h.Uploader != nil && uploader.ValidateStorageKeyPrefix(r2Key, url, "club/sortides/") {
		_ = h.Uploader.DeleteR2Object(c.Request.Context(), r2Key, url)
	}
	c.JSON(http.StatusOK, gin.H{"status": "eliminada"})
}
