package handlers

import (
	"context"
	"encoding/csv"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/jobs"
	"trainee-backend/internal/mailer"
	"trainee-backend/internal/models"
	"trainee-backend/internal/pdf"
	"trainee-backend/internal/store"
	"trainee-backend/internal/uploader"
)

type FinancesHandler struct {
	Store      store.Store
	Uploader   *uploader.Uploader
	Mail       mailer.Mailer
	Notifier   *MissatgesHandler
	WorkerPool AsyncRunner
}

func NewFinancesHandler(s store.Store, u *uploader.Uploader, m mailer.Mailer) *FinancesHandler {
	return &FinancesHandler{Store: s, Uploader: u, Mail: m}
}

func (h *FinancesHandler) SetWorkerPool(p AsyncRunner) {
	h.WorkerPool = p
}

func (h *FinancesHandler) runAsync(name string, fn func()) {
	submitAsync(h.WorkerPool, name, fn)
}

// ============================================================
// 1. Configuració d'Empresa i Impostos Globals
// ============================================================

func (h *FinancesHandler) GetConfiguracioEmpresa(c *gin.Context) {
	cfg, err := h.Store.GetFinConfiguracioEmpresa(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error obtenint configuració d'empresa", err)
		return
	}
	c.JSON(http.StatusOK, cfg)
}

func (h *FinancesHandler) UpdateConfiguracioEmpresa(c *gin.Context) {
	var req models.FinConfiguracioEmpresa
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	cfg, err := h.Store.UpdateFinConfiguracioEmpresa(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error actualitzant configuració d'empresa", err)
		return
	}
	c.JSON(http.StatusOK, cfg)
}

func (h *FinancesHandler) ListImpostos(c *gin.Context) {
	list, err := h.Store.ListFinImpostos(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreateImpost(c *gin.Context) {
	var req models.UpsertFinImpostRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	it, err := h.Store.CreateFinImpost(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusCreated, it)
}

func (h *FinancesHandler) UpdateImpost(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertFinImpostRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	it, err := h.Store.UpdateFinImpost(c.Request.Context(), id, req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, it)
}

func (h *FinancesHandler) DeleteImpost(c *gin.Context) {
	id := c.Param("id")
	if err := h.Store.DeleteFinImpost(c.Request.Context(), id); err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "impost eliminat"})
}

// ============================================================
// 2. Sèries i Unitats de Negoci
// ============================================================

func (h *FinancesHandler) ListSeries(c *gin.Context) {
	list, err := h.Store.ListFinSeries(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreateSerie(c *gin.Context) {
	var req models.UpsertFinSerieRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	sr, err := h.Store.CreateFinSerie(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusCreated, sr)
}

func (h *FinancesHandler) UpdateSerie(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertFinSerieRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	sr, err := h.Store.UpdateFinSerie(c.Request.Context(), id, req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, sr)
}

func (h *FinancesHandler) RolloverSeriesAny(c *gin.Context) {
	var req struct {
		AnyFiscal int `json:"any_fiscal"`
	}
	_ = c.ShouldBindJSON(&req)
	targetYear := req.AnyFiscal
	if targetYear == 0 {
		targetYear = time.Now().Year()
	}
	if targetYear < 2020 || targetYear > 2100 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "any fiscal invàlid (rang permès 2020-2100)"})
		return
	}

	var push jobs.PushNotifier
	if h.Notifier != nil && h.Notifier.Push != nil {
		push = h.Notifier.Push
	}

	res, err := jobs.RunAnnualSeriesRollover(c.Request.Context(), h.Store, push, targetYear, false)
	if err != nil {
		respondInternalError(c, "error obrint el nou exercici fiscal", err)
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) ListUnitatsNegoci(c *gin.Context) {
	list, err := h.Store.ListFinUnitatsNegoci(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreateUnitatNegoci(c *gin.Context) {
	var req models.UpsertFinUnitatNegociRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	un, err := h.Store.CreateFinUnitatNegoci(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusCreated, un)
}

func (h *FinancesHandler) UpdateUnitatNegoci(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertFinUnitatNegociRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	un, err := h.Store.UpdateFinUnitatNegoci(c.Request.Context(), id, req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, un)
}

// ============================================================
// 3. Clients, Proveïdors i Articles
// ============================================================

func (h *FinancesHandler) ListClients(c *gin.Context) {
	list, err := h.Store.ListFinClients(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreateClient(c *gin.Context) {
	var req models.UpsertFinClientRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	cl, err := h.Store.CreateFinClient(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusCreated, cl)
}

func (h *FinancesHandler) UpdateClient(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertFinClientRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	cl, err := h.Store.UpdateFinClient(c.Request.Context(), id, req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, cl)
}

func (h *FinancesHandler) SyncAtletesToClients(c *gin.Context) {
	count, err := h.Store.SyncAtletesToFinClients(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"imported_count": count})
}

func (h *FinancesHandler) ListProveidors(c *gin.Context) {
	list, err := h.Store.ListFinProveidors(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreateProveidor(c *gin.Context) {
	var req models.UpsertFinProveidorRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	pr, err := h.Store.CreateFinProveidor(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusCreated, pr)
}

func (h *FinancesHandler) UpdateProveidor(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertFinProveidorRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	pr, err := h.Store.UpdateFinProveidor(c.Request.Context(), id, req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, pr)
}

func (h *FinancesHandler) ListArticles(c *gin.Context) {
	list, err := h.Store.ListFinArticles(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreateArticle(c *gin.Context) {
	var req models.UpsertFinArticleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	ar, err := h.Store.CreateFinArticle(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusCreated, ar)
}

func (h *FinancesHandler) UpdateArticle(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertFinArticleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	ar, err := h.Store.UpdateFinArticle(c.Request.Context(), id, req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, ar)
}

// ============================================================
// 4. Subscripcions i Plans Training Camp
// ============================================================

func (h *FinancesHandler) ListSubscripcions(c *gin.Context) {
	list, err := h.Store.ListFinSubscripcions(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreateSubscripcio(c *gin.Context) {
	var req models.UpsertFinSubscripcioRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Dades de subscripció invàlides: " + err.Error()})
		return
	}
	if req.ProperaDataFacturacio == "" {
		req.ProperaDataFacturacio = req.DataInici
	}
	if req.ArticleID == "" {
		articles, err := h.Store.ListFinArticles(c.Request.Context())
		if err == nil && len(articles) > 0 {
			req.ArticleID = articles[0].ID
			if req.UnitatNegociID == "" {
				req.UnitatNegociID = articles[0].UnitatNegociID
			}
			if req.BaseImposable == 0 {
				req.BaseImposable = articles[0].PreuBase
			}
			if req.IvaPercentatge == 0 {
				req.IvaPercentatge = articles[0].IvaPercentatge
			}
		} else {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Cal crear com a mínim un Article a Configuració abans de crear una subscripció"})
			return
		}
	}
	if req.UnitatNegociID == "" {
		units, err := h.Store.ListFinUnitatsNegoci(c.Request.Context())
		if err == nil && len(units) > 0 {
			req.UnitatNegociID = units[0].ID
		} else {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Cal tenir com a mínim una Unitat de Negoci configurada"})
			return
		}
	}

	sb, err := h.Store.CreateFinSubscripcio(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusCreated, sb)
}

func (h *FinancesHandler) UpdateSubscripcio(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertFinSubscripcioRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Dades de subscripció invàlides: " + err.Error()})
		return
	}
	sb, err := h.Store.UpdateFinSubscripcio(c.Request.Context(), id, req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, sb)
}

func (h *FinancesHandler) BatchGenerateSubscripcions(c *gin.Context) {
	var req struct {
		CutoffDate string `json:"cutoff_date" binding:"required"` // YYYY-MM-DD
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	count, err := h.Store.GenerateDraftsFromSubscripcions(c.Request.Context(), req.CutoffDate)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"drafts_created": count})
}

func (h *FinancesHandler) ListPlansCamp(c *gin.Context) {
	list, err := h.Store.ListFinPlansCamp(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreatePlaCamp(c *gin.Context) {
	var req models.CreateFinPlaCampRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	pc, err := h.Store.CreateFinPlaCamp(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusCreated, pc)
}

func (h *FinancesHandler) FacturarCampFita(c *gin.Context) {
	fitaID := c.Param("fita_id")
	fv, err := h.Store.GenerateDraftFromCampFita(c.Request.Context(), fitaID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, fv)
}

// ============================================================
// 5. Factures de Venda, Abonaments i Conciliació
// ============================================================

func (h *FinancesHandler) ListFacturesVenda(c *gin.Context) {
	estatDoc := c.Query("estat_document")
	estatCob := c.Query("estat_cobrament")
	unitatID := c.Query("unitat_negoci_id")
	entrenadorID := c.Query("entrenador_id")

	list, err := h.Store.ListFinFacturesVenda(c.Request.Context(), estatDoc, estatCob, unitatID, entrenadorID)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) GetFacturaVenda(c *gin.Context) {
	id := c.Param("id")
	fv, err := h.Store.GetFinFacturaVendaByID(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "factura no trobada"})
		return
	}
	c.JSON(http.StatusOK, fv)
}

func (h *FinancesHandler) CreateFacturaVenda(c *gin.Context) {
	var req models.UpsertFinFacturaVendaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	fv, err := h.Store.CreateFinFacturaVenda(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusCreated, fv)
}

func (h *FinancesHandler) UpdateFacturaVenda(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertFinFacturaVendaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	fv, err := h.Store.UpdateFinFacturaVenda(c.Request.Context(), id, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, fv)
}

func (h *FinancesHandler) DeleteFacturaVenda(c *gin.Context) {
	id := c.Param("id")
	if err := h.Store.DeleteFinFacturaVenda(c.Request.Context(), id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "esborrany eliminat"})
}

func (h *FinancesHandler) EmetreFacturaVenda(c *gin.Context) {
	id := c.Param("id")
	var req models.EmetreFacturaRequest
	_ = c.ShouldBindJSON(&req)
	fv, err := h.Store.EmetreFinFacturaVenda(c.Request.Context(), id, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, fv)
}

func (h *FinancesHandler) ConciliarFacturaVenda(c *gin.Context) {
	id := c.Param("id")
	var req models.ConciliarDocumentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	fv, err := h.Store.ConciliarFinFacturaVenda(c.Request.Context(), id, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, fv)
}

func (h *FinancesHandler) MarcarImpagadaFacturaVenda(c *gin.Context) {
	id := c.Param("id")
	var req models.MarcarImpagatRequest
	_ = c.ShouldBindJSON(&req)
	fv, err := h.Store.MarcarImpagadaFinFacturaVenda(c.Request.Context(), id, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, fv)
}

func (h *FinancesHandler) CrearAbonamentFacturaVenda(c *gin.Context) {
	id := c.Param("id")
	var req models.CrearAbonamentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	rect, err := h.Store.CrearAbonamentFacturaVenda(c.Request.Context(), id, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, rect)
}

// DownloadFacturaPDF retorna el PDF/HTML per a impressió de la factura
func (h *FinancesHandler) DownloadFacturaPDF(c *gin.Context) {
	id := c.Param("id")
	fv, err := h.Store.GetFinFacturaVendaByID(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "factura no trobada"})
		return
	}

	// Comprovació de seguretat (allow-list): només admin/entrenador o el propietari de la factura
	userRol := c.GetString("rol")
	userID := c.GetString("user_id")
	if userRol != "admin" && userRol != "entrenador" {
		// Validar si el client pertany a aquest usuari
		clients, _ := h.Store.ListFinClients(c.Request.Context())
		pertany := false
		for _, cl := range clients {
			if cl.ID == fv.ClientID && cl.UsuariID != nil && *cl.UsuariID == userID {
				pertany = true
				break
			}
		}
		if !pertany {
			c.JSON(http.StatusForbidden, gin.H{"error": "no tens accés a aquesta factura"})
			return
		}
	}

	cfg, _ := h.Store.GetFinConfiguracioEmpresa(c.Request.Context())
	if cfg == nil {
		cfg = &models.FinConfiguracioEmpresa{}
	}

	htmlBytes, err := pdf.GenerateInvoiceHTML(fv, cfg)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error generant el document de factura"})
		return
	}

	shortID := id
	if len(shortID) > 8 {
		shortID = shortID[:8]
	}
	filename := "Factura_" + shortID + ".html"
	if fv.NumeroComplet != nil && *fv.NumeroComplet != "" {
		filename = "Factura_" + *fv.NumeroComplet + ".html"
	}
	filename = sanitizeHeaderFilename(filename)

	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "text/html; charset=utf-8", htmlBytes)
}

func sanitizeHeaderFilename(name string) string {
	r := strings.NewReplacer("\r", "", "\n", "", "\"", "", ";", "", "/", "_", "\\", "_")
	cleaned := strings.TrimSpace(r.Replace(name))
	if cleaned == "" {
		return "document.html"
	}
	return cleaned
}

// ============================================================
// 6. Portal de l'Usuari: "Les meves Factures i Dades Fiscals"
// ============================================================

func (h *FinancesHandler) GetMyFacturacio(c *gin.Context) {
	userID := c.GetString("user_id")
	client, err := h.Store.GetFinClientByUsuariID(c.Request.Context(), userID)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	if client == nil {
		user, err := h.Store.GetUsuariByID(c.Request.Context(), userID)
		nom := ""
		email := ""
		if err == nil && user != nil {
			nom = user.Nom
			if user.Cognoms != "" {
				nom += " " + user.Cognoms
			}
			email = user.Email
		}
		c.JSON(http.StatusOK, models.FinClient{
			NomFiscal:     nom,
			TipusIDFiscal: "NIF",
			NifCif:        "",
			Email:         email,
			Pais:          "Espanya",
			Actiu:         true,
		})
		return
	}
	c.JSON(http.StatusOK, client)
}

func (h *FinancesHandler) UpdateMyFacturacio(c *gin.Context) {
	userID := c.GetString("user_id")
	var req models.UpsertFinClientRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	client, err := h.Store.UpsertFinClientByUsuariID(c.Request.Context(), userID, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if h.Notifier != nil {
		h.Notifier.NotifyOnboardingMilestone(c.Request.Context(), userID, "profile_completed")
	}
	c.JSON(http.StatusOK, client)
}

func (h *FinancesHandler) ListFacturesMe(c *gin.Context) {
	userID := c.GetString("user_id")
	list, err := h.Store.ListFinFacturesByUsuari(c.Request.Context(), userID)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

// ============================================================
// 7. Compres, Despeses i Fitxers Adjunts
// ============================================================

func (h *FinancesHandler) ListCompres(c *gin.Context) {
	estatPag := c.Query("estat_pagament")
	unitatID := c.Query("unitat_negoci_id")
	entrenadorID := c.Query("entrenador_id")

	list, err := h.Store.ListFinCompres(c.Request.Context(), estatPag, unitatID, entrenadorID)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreateCompra(c *gin.Context) {
	var req models.UpsertFinCompraRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	cp, err := h.Store.CreateFinCompra(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusCreated, cp)
}

func (h *FinancesHandler) UpdateCompra(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertFinCompraRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	cp, err := h.Store.UpdateFinCompra(c.Request.Context(), id, req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, cp)
}

func (h *FinancesHandler) DeleteCompra(c *gin.Context) {
	id := c.Param("id")
	if err := h.Store.DeleteFinCompra(c.Request.Context(), id); err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "compra eliminada"})
}

func (h *FinancesHandler) ConciliarCompra(c *gin.Context) {
	id := c.Param("id")
	var req models.ConciliarDocumentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.Store.ConciliarFinCompra(c.Request.Context(), id, req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "compra conciliada"})
}

func (h *FinancesHandler) UploadDocument(c *gin.Context) {
	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "fitxer requerit"})
		return
	}

	url, err := h.Uploader.UploadFile(c.Request.Context(), file, "finances")
	if err != nil {
		respondUploadError(c, "error pujant fitxer", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"url": url})
}

func (h *FinancesHandler) ListDespeses(c *gin.Context) {
	estatPag := c.Query("estat_pagament")
	unitatID := c.Query("unitat_negoci_id")
	entrenadorID := c.Query("entrenador_id")

	list, err := h.Store.ListFinDespeses(c.Request.Context(), estatPag, unitatID, entrenadorID)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreateDespesa(c *gin.Context) {
	var req models.UpsertFinDespesaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	dp, err := h.Store.CreateFinDespesa(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusCreated, dp)
}

func (h *FinancesHandler) UpdateDespesa(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertFinDespesaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	dp, err := h.Store.UpdateFinDespesa(c.Request.Context(), id, req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, dp)
}

func (h *FinancesHandler) DeleteDespesa(c *gin.Context) {
	id := c.Param("id")
	if err := h.Store.DeleteFinDespesa(c.Request.Context(), id); err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "despesa eliminada"})
}

func (h *FinancesHandler) ConciliarDespesa(c *gin.Context) {
	id := c.Param("id")
	var req models.ConciliarDocumentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.Store.ConciliarFinDespesa(c.Request.Context(), id, req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "despesa conciliada"})
}

func (h *FinancesHandler) ListRecurrentsSortida(c *gin.Context) {
	list, err := h.Store.ListFinRecurrentsSortida(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreateRecurrentSortida(c *gin.Context) {
	var req models.UpsertFinRecurrentSortidaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	rc, err := h.Store.CreateFinRecurrentSortida(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusCreated, rc)
}

func (h *FinancesHandler) DeleteRecurrentSortida(c *gin.Context) {
	id := c.Param("id")
	if err := h.Store.DeleteFinRecurrentSortida(c.Request.Context(), id); err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "recurrent eliminat"})
}

// ============================================================
// 8. Informes de Resultats i Previsió de Caixa
// ============================================================

func (h *FinancesHandler) GetInformeResultats(c *gin.Context) {
	dataInici := c.Query("data_inici")
	dataFi := c.Query("data_fi")
	mode := c.Query("mode")

	if dataInici == "" {
		dataInici = time.Date(time.Now().Year(), 1, 1, 0, 0, 0, 0, time.UTC).Format("2006-01-02")
	}
	if dataFi == "" {
		dataFi = time.Now().Format("2006-01-02")
	}

	report, err := h.Store.GetFinInformeResultats(c.Request.Context(), dataInici, dataFi, mode)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, report)
}

func (h *FinancesHandler) ExportInformeCSV(c *gin.Context) {
	dataInici := c.Query("data_inici")
	dataFi := c.Query("data_fi")
	mode := c.Query("mode")

	if dataInici == "" {
		dataInici = time.Date(time.Now().Year(), 1, 1, 0, 0, 0, 0, time.UTC).Format("2006-01-02")
	}
	if dataFi == "" {
		dataFi = time.Now().Format("2006-01-02")
	}

	report, err := h.Store.GetFinInformeResultats(c.Request.Context(), dataInici, dataFi, mode)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}

	c.Header("Content-Type", "text/csv; charset=utf-8")
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=informe_resultats_%s_%s_%s.csv", mode, dataInici, dataFi))

	writer := csv.NewWriter(c.Writer)
	_ = writer.Write([]string{"Unitat de Negoci", "Entrenador / Estructura", "Vendes Base (€)", "Compres Base (€)", "Despeses Import (€)", "Resultat Net (€)", "Marge (%)"})

	for _, row := range report.MatriuCreuada {
		_ = writer.Write([]string{
			row.GroupNom,
			row.SubGroupNom,
			fmt.Sprintf("%.2f", row.VendesBase),
			fmt.Sprintf("%.2f", row.CompresBase),
			fmt.Sprintf("%.2f", row.DespesesImport),
			fmt.Sprintf("%.2f", row.ResultatNet),
			fmt.Sprintf("%.1f%%", row.MargePct),
		})
	}

	_ = writer.Write([]string{
		"TOTAL GLOBAL",
		"-",
		fmt.Sprintf("%.2f", report.TotalVendes),
		fmt.Sprintf("%.2f", report.TotalCompres),
		fmt.Sprintf("%.2f", report.TotalDespeses),
		fmt.Sprintf("%.2f", report.ResultatGlobal),
		fmt.Sprintf("%.1f%%", report.MargeGlobalPct),
	})

	writer.Flush()
}

func (h *FinancesHandler) GetCashflowForecast(c *gin.Context) {
	horitzo := 90
	if hStr := c.Query("horitzo_dies"); hStr != "" {
		if val, err := strconv.Atoi(hStr); err == nil && val > 0 {
			horitzo = val
		}
	}
	inclouEndarrerits := c.Query("inclou_endarrerits") == "true"

	fc, err := h.Store.GetFinCashflowForecast(c.Request.Context(), horitzo, inclouEndarrerits)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, fc)
}

func (h *FinancesHandler) canManageAthleteBilling(c *gin.Context, targetUsuariID string) bool {
	rol := c.GetString("rol")
	if rol == "admin" {
		return true
	}
	if rol != "entrenador" {
		return false
	}
	callerID := c.GetString("user_id")
	if u, err := h.Store.GetUsuariByID(c.Request.Context(), callerID); err == nil && u != nil && u.Actiu && u.EsAdministracio {
		return true
	}
	coach, errC := h.Store.GetEntrenadorByUsuariID(c.Request.Context(), callerID)
	if errC != nil || coach == nil {
		return false
	}
	targetAtleta, errA := h.Store.GetAtletaByUsuariID(c.Request.Context(), targetUsuariID)
	if errA != nil || targetAtleta == nil {
		return false
	}
	return targetAtleta.EntrenadorID == coach.ID
}

func (h *FinancesHandler) GetAtletaEconomica(c *gin.Context) {
	usuariID := c.Param("id")
	if !h.canManageAthleteBilling(c, usuariID) {
		c.JSON(http.StatusForbidden, gin.H{"error": "no tens permís per consultar la fitxa econòmica d'aquest atleta"})
		return
	}
	res, err := h.Store.GetAtletaEconomica(c.Request.Context(), usuariID)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) UpdateAtletaEconomica(c *gin.Context) {
	usuariID := c.Param("id")
	if !h.canManageAthleteBilling(c, usuariID) {
		c.JSON(http.StatusForbidden, gin.H{"error": "no tens permís per editar la fitxa econòmica d'aquest atleta"})
		return
	}
	var req models.AtletaEconomicaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if callerID := c.GetString("user_id"); callerID != "" {
		req.PausatPer = &callerID
	}
	res, err := h.Store.UpdateAtletaEconomica(c.Request.Context(), usuariID, req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) UpdateAtletaPausaFacturacio(c *gin.Context) {
	usuariID := c.Param("id")
	if !h.canManageAthleteBilling(c, usuariID) {
		c.JSON(http.StatusForbidden, gin.H{"error": "no tens permís per modificar la pausa de facturació d'aquest atleta"})
		return
	}
	coachIDStr := c.GetString("user_id")

	var req struct {
		Pausat bool `json:"pausat"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.Store.UpdateAtletaPausaFacturacio(c.Request.Context(), usuariID, req.Pausat, coachIDStr); err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "estat de pausa actualitzat", "pausat": req.Pausat})
}

func (h *FinancesHandler) GetGraellaMes(c *gin.Context) {
	mes := c.Query("mes")
	res, err := h.Store.GetGraellaMes(c.Request.Context(), mes)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) EmetreGraella(c *gin.Context) {
	var req models.EmetreGraellaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	res, err := h.Store.EmetreGraella(c.Request.Context(), req)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) GenerarDespesesRecurrentsMes(c *gin.Context) {
	var req struct {
		Mes string `json:"mes"`
	}
	_ = c.ShouldBindJSON(&req)
	count, err := h.Store.GenerarDespesesRecurrentsMes(c.Request.Context(), req.Mes)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"despeses_creades": count})
}

func (h *FinancesHandler) GetDynamicCashflow(c *gin.Context) {
	past := 3
	future := 6
	if pStr := c.Query("past"); pStr != "" {
		if val, err := strconv.Atoi(pStr); err == nil && val >= 0 {
			past = val
		}
	}
	if fStr := c.Query("future"); fStr != "" {
		if val, err := strconv.Atoi(fStr); err == nil && val >= 0 {
			future = val
		}
	}

	res, err := h.Store.GetDynamicCashflowForecast(c.Request.Context(), past, future)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

// ============================================================
// 9. Cobraments Parcials, Liquidació Entrenadors i Avisos
// ============================================================

func (h *FinancesHandler) ListFacturaCobraments(c *gin.Context) {
	id := c.Param("id")
	list, err := h.Store.ListFinFacturaCobraments(c.Request.Context(), id)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreateFacturaCobrament(c *gin.Context) {
	id := c.Param("id")
	var req models.CreateFinFacturaCobramentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	userID := c.GetString("user_id")
	var createdBy *string
	if userID != "" {
		createdBy = &userID
	}
	fv, err := h.Store.CreateFinFacturaCobrament(c.Request.Context(), id, req, createdBy)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, fv)
}

func (h *FinancesHandler) DeleteFacturaCobrament(c *gin.Context) {
	id := c.Param("id")
	cobramentID := c.Param("cobrament_id")
	fv, err := h.Store.DeleteFinFacturaCobrament(c.Request.Context(), id, cobramentID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, fv)
}

func (h *FinancesHandler) ListEntrenadorComissions(c *gin.Context) {
	list, err := h.Store.ListFinEntrenadorComissions(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) CreateEntrenadorComissio(c *gin.Context) {
	var req models.UpsertFinEntrenadorComissioRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	res, err := h.Store.CreateFinEntrenadorComissio(c.Request.Context(), req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, res)
}

func (h *FinancesHandler) UpdateEntrenadorComissio(c *gin.Context) {
	id := c.Param("id")
	var req models.UpsertFinEntrenadorComissioRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	res, err := h.Store.UpdateFinEntrenadorComissio(c.Request.Context(), id, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) DeleteEntrenadorComissio(c *gin.Context) {
	id := c.Param("id")
	if err := h.Store.DeleteFinEntrenadorComissio(c.Request.Context(), id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "regla de comissió eliminada"})
}

func (h *FinancesHandler) GetLiquidacioEntrenadors(c *gin.Context) {
	mes := c.Query("mes")
	if mes == "" {
		mes = time.Now().Format("2006-01")
	}
	modeCalcul := c.Query("mode_calcul")
	res, err := h.Store.GetFinLiquidacioEntrenadors(c.Request.Context(), mes, modeCalcul)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) ListLiquidacionsTancades(c *gin.Context) {
	mes := c.Query("mes")
	res, err := h.Store.ListFinLiquidacionsTancades(c.Request.Context(), mes)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) TancarLiquidacioEntrenador(c *gin.Context) {
	var req models.TancarLiquidacioEntrenadorRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	var createdBy *string
	if uID := c.GetString("user_id"); uID != "" {
		createdBy = &uID
	}
	res, err := h.Store.TancarFinLiquidacioEntrenador(c.Request.Context(), req, createdBy)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) ReobrirLiquidacioEntrenador(c *gin.Context) {
	id := c.Param("id")
	if err := h.Store.ReobrirFinLiquidacioEntrenador(c.Request.Context(), id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "liquidació reoberta i factures desmarcades com a liquidades"})
}

func (h *FinancesHandler) UpdateFacturaVendaEntrenador(c *gin.Context) {
	id := c.Param("id")
	var req struct {
		EntrenadorID *string `json:"entrenador_id"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	res, err := h.Store.UpdateFacturaVendaEntrenador(c.Request.Context(), id, req.EntrenadorID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) ToggleFacturaVendaLiquidada(c *gin.Context) {
	id := c.Param("id")
	var req struct {
		Liquidada bool `json:"liquidada"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	res, err := h.Store.ToggleFacturaVendaLiquidada(c.Request.Context(), id, req.Liquidada)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) ExportLiquidacioEntrenadorsCSV(c *gin.Context) {
	mes := c.Query("mes")
	if mes == "" {
		mes = time.Now().Format("2006-01")
	}
	modeCalcul := c.Query("mode_calcul")
	if modeCalcul != "base" {
		modeCalcul = "total"
	}
	res, err := h.Store.GetFinLiquidacioEntrenadors(c.Request.Context(), mes, modeCalcul)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}

	c.Header("Content-Type", "text/csv; charset=utf-8")
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=liquidacio_entrenadors_%s_%s.csv", mes, modeCalcul))

	labelIva := "Total IVA incl."
	if modeCalcul == "base" {
		labelIva = "Base sense IVA"
	}

	writer := csv.NewWriter(c.Writer)
	_ = writer.Write([]string{
		"Entrenador",
		"Núm. Factures Venda",
		fmt.Sprintf("Venut (%s) (€)", labelIva),
		fmt.Sprintf("Cobrat (%s) (€)", labelIva),
		"Pendent En Curs (€)",
		"Impagat (€)",
		"Compres + Despeses (€)",
		"Net Operatiu s/ Cobrat (€)",
		"Comissió Cedida (-) (€)",
		"Comissió Rebuda (+) (€)",
		"Liquidació Final Neta (€)",
	})

	for _, r := range res.Files {
		_ = writer.Write([]string{
			r.EntrenadorNom,
			strconv.Itoa(r.NumFacturesVenda),
			fmt.Sprintf("%.2f", r.Venut),
			fmt.Sprintf("%.2f", r.Cobrat),
			fmt.Sprintf("%.2f", r.Pendent),
			fmt.Sprintf("%.2f", r.Impagat),
			fmt.Sprintf("%.2f", r.Comprat),
			fmt.Sprintf("%.2f", r.NetSobreCobrat),
			fmt.Sprintf("%.2f", -r.ComissioCedida),
			fmt.Sprintf("%.2f", r.ComissioRebuda),
			fmt.Sprintf("%.2f", r.LiquidacioFinal),
		})
	}

	_ = writer.Write([]string{
		"TOTAL GLOBAL (" + mes + " · " + labelIva + ")",
		"-",
		fmt.Sprintf("%.2f", res.TotalVenut),
		fmt.Sprintf("%.2f", res.TotalCobrat),
		fmt.Sprintf("%.2f", res.TotalPendent),
		fmt.Sprintf("%.2f", res.TotalImpagat),
		fmt.Sprintf("%.2f", res.TotalComprat),
		fmt.Sprintf("%.2f", res.LiquidacioSobreCobrat),
		"0.00",
		"0.00",
		fmt.Sprintf("%.2f", res.LiquidacioFinalGlobal),
	})

	writer.Flush()
}

func (h *FinancesHandler) ExecutarAvisosCobrament(c *gin.Context) {
	var req struct {
		Mode string `json:"mode" binding:"required,oneof=entrenadors atletes"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	sent, err := jobs.ExecuteBillingReminderAction(c.Request.Context(), h.Store, h.Mail, req.Mode, time.Now())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"enviats": sent, "mode": req.Mode})
}

func (h *FinancesHandler) PreviewAvisosCobrament(c *gin.Context) {
	mode := c.Query("mode")
	if mode != "atletes" {
		mode = "entrenadors"
	}
	idioma := c.Query("idioma")
	if idioma != "ESP" && idioma != "ENG" {
		idioma = "CAT"
	}

	ctx := c.Request.Context()
	cfg, _ := h.Store.GetFinConfiguracioEmpresa(ctx)
	if cfg == nil {
		cfg = &models.FinConfiguracioEmpresa{NomComercial: "TrainEE", DiaLimitPagament: 5}
	}
	nomComercial := cfg.NomComercial
	if nomComercial == "" {
		nomComercial = cfg.RaoSocial
	}
	now := time.Now()
	anyMes := now.Format("2006-01")
	cutoff := "2099-12-31" // Per mostrar factures pendents reals encara que no sigui avui el dia límit

	type PreviewMailItem struct {
		DestinatariNom   string `json:"destinatari_nom"`
		DestinatariEmail string `json:"destinatari_email"`
		Idioma           string `json:"idioma"`
		Subject          string `json:"subject"`
		HTML             string `json:"html"`
	}

	if mode == "entrenadors" {
		groups, _ := h.Store.GetPendingCoachBillingNotices(ctx, cutoff, "__preview_no_log__")
		if len(groups) > 0 {
			previews := []PreviewMailItem{}
			for _, g := range groups {
				subj, htmlBody, err := mailer.RenderCoachUnconciliatedEmail(g.EntrenadorNom, anyMes, g.Items, g.Idioma)
				if err == nil {
					previews = append(previews, PreviewMailItem{
						DestinatariNom:   g.EntrenadorNom,
						DestinatariEmail: g.EntrenadorEmail,
						Idioma:           g.Idioma,
						Subject:          subj,
						HTML:             htmlBody,
					})
				}
			}
			c.JSON(http.StatusOK, gin.H{
				"mode":       mode,
				"es_exemple": false,
				"previews":   previews,
			})
			return
		}

		// Exemple realista si no hi ha cap factura pendent
		sampleItems := []models.CoachUnconciliatedInvoice{
			{
				NumeroFactura: "F2026-0104",
				AtletaNom:     "Marc Vila Puig",
				Concepte:      "Quota Entrenament Mensual - " + anyMes,
				DataVenciment: fmt.Sprintf("%s-%02d", anyMes, cfg.DiaLimitPagament),
				TotalFactura:  75.00,
				ImportPendent: 75.00,
			},
			{
				NumeroFactura: "F2026-0112",
				AtletaNom:     "Laia Serra Costa",
				Concepte:      "Training Camp Pirineus (Pagament Parcial)",
				DataVenciment: fmt.Sprintf("%s-%02d", anyMes, cfg.DiaLimitPagament),
				TotalFactura:  450.00,
				ImportPendent: 225.00,
			},
		}
		subj, htmlBody, _ := mailer.RenderCoachUnconciliatedEmail("Entrenador d'Exemple", anyMes, sampleItems, idioma)
		c.JSON(http.StatusOK, gin.H{
			"mode":       mode,
			"es_exemple": true,
			"previews": []PreviewMailItem{
				{
					DestinatariNom:   "Entrenador d'Exemple",
					DestinatariEmail: "entrenador@exemple.cat",
					Idioma:           idioma,
					Subject:          subj,
					HTML:             htmlBody,
				},
			},
		})
		return
	}

	// Mode: atletes
	items, _ := h.Store.GetPendingAthletePoliteNotices(ctx, cutoff, "__preview_no_log__")
	if len(items) > 0 {
		previews := []PreviewMailItem{}
		for _, it := range items {
			lang := it.Idioma
			if c.Query("idioma") != "" {
				lang = idioma
			}
			subj, htmlBody, err := mailer.RenderPolitePaymentReminderEmail(
				it.AtletaNom, it.NumeroFactura, it.Concepte,
				it.TotalFactura, it.ImportPendent, it.DataVenciment,
				cfg.IbanPrincipal, nomComercial, lang,
			)
			if err == nil {
				previews = append(previews, PreviewMailItem{
					DestinatariNom:   it.AtletaNom,
					DestinatariEmail: it.AtletaEmail,
					Idioma:           lang,
					Subject:          subj,
					HTML:             htmlBody,
				})
			}
		}
		c.JSON(http.StatusOK, gin.H{
			"mode":       mode,
			"es_exemple": false,
			"previews":   previews,
		})
		return
	}

	ibanSample := cfg.IbanPrincipal
	if ibanSample == "" {
		ibanSample = "ES00 0000 0000 0000 0000 0000"
	}
	subj, htmlBody, _ := mailer.RenderPolitePaymentReminderEmail(
		"Marc Vila", "F2026-0104", "Quota Entrenament Trail - "+anyMes,
		75.00, 75.00, fmt.Sprintf("%s-%02d", anyMes, cfg.DiaLimitPagament),
		ibanSample, nomComercial, idioma,
	)
	c.JSON(http.StatusOK, gin.H{
		"mode":       mode,
		"es_exemple": true,
		"previews": []PreviewMailItem{
			{
				DestinatariNom:   "Marc Vila (Exemple)",
				DestinatariEmail: "atleta@exemple.cat",
				Idioma:           idioma,
				Subject:          subj,
				HTML:             htmlBody,
			},
		},
	})
}

// ============================================================
// Conciliació Bancària Semi-Automàtica (BBVA CSV + Àlies)
// ============================================================

func (h *FinancesHandler) ImportarMovimentsBancarisCSV(c *gin.Context) {
	fileHeader, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cal adjuntar el fitxer CSV de BBVA al camp 'file'"})
		return
	}
	f, err := fileHeader.Open()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "no s'ha pogut obrir el fitxer adjunt"})
		return
	}
	defer f.Close()

	raw, err := io.ReadAll(io.LimitReader(f, 10*1024*1024)) // màxim 10 MB
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "error llegint el contingut del fitxer CSV"})
		return
	}

	res, err := h.Store.ImportarFinMovimentsBancarisCSV(c.Request.Context(), raw)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) ListMovimentsBancaris(c *gin.Context) {
	estat := c.Query("estat")
	tipus := c.Query("tipus")
	res, err := h.Store.ListFinMovimentsBancaris(c.Request.Context(), estat, tipus)
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) ConciliarMovimentBancari(c *gin.Context) {
	id := c.Param("id")
	var req models.ConciliarMovimentBancariRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var uidPtr *string
	if uid := c.GetString("user_id"); uid != "" {
		uidPtr = &uid
	}

	mov, creds, err := h.Store.ConciliarFinMovimentBancari(c.Request.Context(), id, req, uidPtr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if creds != nil && h.Mail != nil {
		cr, sendCreds := *creds, req.EnviarEmailBenvinguda
		h.runAsync("finances.new_athlete_notify", func() {
			if sendCreds {
				_ = h.Mail.SendPasswordResetNotification(cr.Email, cr.Nom, cr.PlainPass, "ca")
			}
			if cr.EntrenadorID != "" {
				if coachUser, errCU := h.Store.GetUsuariByEntrenadorID(context.Background(), cr.EntrenadorID); errCU == nil && coachUser != nil {
					_ = h.Mail.SendNewAthleteNotification(coachUser.Email, coachUser.Nom, cr.Nom, coachUser.Idioma)
				}
			}
		})
	}

	c.JSON(http.StatusOK, mov)
}

func (h *FinancesHandler) ConciliarMovimentsVerdsBatch(c *gin.Context) {
	var req models.ConciliarVerdsBatchRequest
	_ = c.ShouldBindJSON(&req)

	var uidPtr *string
	if uid := c.GetString("user_id"); uid != "" {
		uidPtr = &uid
	}

	res, err := h.Store.ConciliarFinMovimentsVerdsBatch(c.Request.Context(), req, uidPtr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *FinancesHandler) ToggleIgnorarMovimentBancari(c *gin.Context) {
	id := c.Param("id")
	var req struct {
		Ignorar bool `json:"ignorar"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	mov, err := h.Store.ToggleIgnorarFinMovimentBancari(c.Request.Context(), id, req.Ignorar)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, mov)
}

func (h *FinancesHandler) DesferConciliacioMovimentBancari(c *gin.Context) {
	id := c.Param("id")
	mov, err := h.Store.DesferConciliacioFinMovimentBancari(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, mov)
}

func (h *FinancesHandler) ListConciliacioAlies(c *gin.Context) {
	list, err := h.Store.ListFinConciliacioAlies(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, list)
}

func (h *FinancesHandler) DeleteConciliacioAlies(c *gin.Context) {
	id := c.Param("id")
	if err := h.Store.DeleteFinConciliacioAlies(c.Request.Context(), id); err != nil {
		respondInternalError(c, "error intern processant la sol·licitud de finances", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "àlies eliminat"})
}
