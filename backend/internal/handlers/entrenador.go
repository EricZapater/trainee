package handlers

import (
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/auth"
	"trainee-backend/internal/models"
)


func (h *Handler) GetEntrenadorSubmissions(c *gin.Context) {
	weekStart := c.Query("week")
	if weekStart == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "paràmetre 'week' requerit (format YYYY-MM-DD)"})
		return
	}

	userID := c.GetString("user_id")
	entrenador, err := h.Store.GetEntrenadorByUsuariID(c.Request.Context(), userID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "perfil d'entrenador no trobat"})
		return
	}

	resp, err := h.Store.GetSubmissionsByEntrenadorAndWeek(c.Request.Context(), entrenador.ID, weekStart)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error obtenint les respostes dels atletes"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

func (h *Handler) GetInformeAtleta(ctx *gin.Context) {
	atletaID := ctx.Param("id")
	if atletaID == "" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "ID de l'atleta no especificat"})
		return
	}

	start := ctx.Query("start_date")
	end := ctx.Query("end_date")
	if start == "" || end == "" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "start_date i end_date són obligatoris"})
		return
	}

	// Verify the coach owns the athlete
	usuariID := ctx.GetString("user_id")
	entrenador, err := h.Store.GetEntrenadorByUsuariID(ctx.Request.Context(), usuariID)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error identificant l'entrenador"})
		return
	}

	// Make sure this athlete belongs to this coach
	atletes, err := h.Store.ListAtletesByEntrenadorID(ctx.Request.Context(), entrenador.ID)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error validant permisos"})
		return
	}
	
	valid := false
	for _, a := range atletes {
		if a.ID == atletaID {
			valid = true
			break
		}
	}
	if !valid {
		ctx.JSON(http.StatusForbidden, gin.H{"error": "No tens permís per veure aquest atleta"})
		return
	}

	informe, err := h.Store.GetInformeAtleta(ctx.Request.Context(), atletaID, start, end)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error generant l'informe"})
		return
	}

	ctx.JSON(http.StatusOK, informe)
}

func (h *Handler) resolveAccessibleAtletes(ctx *gin.Context) ([]models.Atleta, error) {
	if ctx.GetString("rol") == "admin" {
		return h.Store.ListAllAtletes(ctx.Request.Context())
	}
	usuariID := ctx.GetString("user_id")
	entrenador, err := h.Store.GetEntrenadorByUsuariID(ctx.Request.Context(), usuariID)
	if err != nil {
		return nil, err
	}
	return h.Store.ListAtletesByEntrenadorID(ctx.Request.Context(), entrenador.ID)
}

func (h *Handler) ListAtletes(ctx *gin.Context) {
	atletes, err := h.resolveAccessibleAtletes(ctx)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error llistant atletes"})
		return
	}

	ctx.JSON(http.StatusOK, atletes)
}

func (h *Handler) ToggleAtletaStatus(ctx *gin.Context) {
	usuariID := ctx.GetString("user_id")
	atletaID := ctx.Param("id")
	atletes, err := h.resolveAccessibleAtletes(ctx)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error validant permisos"})
		return
	}

	var targetAtleta *models.Atleta
	for _, a := range atletes {
		if a.ID == atletaID {
			targetAtleta = &a
			break
		}
	}
	if targetAtleta == nil {
		ctx.JSON(http.StatusForbidden, gin.H{"error": "No tens permís per modificar aquest atleta"})
		return
	}

	var req models.ToggleUserStatusRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	motiu := strings.TrimSpace(req.Motiu)
	observacions := strings.TrimSpace(req.Observacions)
	if !req.Actiu {
		if motiu == "" {
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "cal indicar un motiu de baixa per desactivar l'atleta"})
			return
		}
		if strings.EqualFold(motiu, "Altres") && observacions == "" {
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "si selecciones 'Altres', cal especificar el detall a les observacions"})
			return
		}
	} else {
		motiu = ""
	}

	err = h.Store.ToggleUserStatus(ctx.Request.Context(), targetAtleta.UsuariID, req.Actiu, &usuariID, motiu, observacions)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error canviant l'estat de l'atleta"})
		return
	}
	if !req.Actiu {
		auth.RevokeUserTokensBefore(targetAtleta.UsuariID, time.Now())
	}

	ctx.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *Handler) GetAtletaStatusHistory(ctx *gin.Context) {
	atletaID := ctx.Param("id")
	atletes, err := h.resolveAccessibleAtletes(ctx)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error validant permisos"})
		return
	}

	var targetAtleta *models.Atleta
	for _, a := range atletes {
		if a.ID == atletaID {
			targetAtleta = &a
			break
		}
	}
	if targetAtleta == nil {
		ctx.JSON(http.StatusForbidden, gin.H{"error": "No tens permís per veure aquest atleta"})
		return
	}

	history, err := h.Store.GetUserStatusHistory(ctx.Request.Context(), targetAtleta.UsuariID)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error obtenint l'historial"})
		return
	}
	if history == nil {
		history = []models.UserStatusHistory{}
	}

	ctx.JSON(http.StatusOK, history)
}

func (h *Handler) ReasignarAtleta(ctx *gin.Context) {
	atletaID := ctx.Param("id")
	atletes, err := h.resolveAccessibleAtletes(ctx)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error validant permisos"})
		return
	}

	valid := false
	for _, a := range atletes {
		if a.ID == atletaID {
			valid = true
			break
		}
	}
	if !valid {
		ctx.JSON(http.StatusForbidden, gin.H{"error": "No tens permís per reasignar aquest atleta"})
		return
	}

	var req models.ReassignAtletaRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	err = h.Store.ReassignAtleta(ctx.Request.Context(), atletaID, req.NewEntrenadorID)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error reassignant l'atleta"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *Handler) ToggleSubmissionGestionat(ctx *gin.Context) {
	submissionID := ctx.Param("id")
	if submissionID == "" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "ID de submission no especificat"})
		return
	}

	var req models.ToggleSubmissionGestionatRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	usuariID := ctx.GetString("user_id")
	entrenador, err := h.Store.GetEntrenadorByUsuariID(ctx.Request.Context(), usuariID)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error identificant l'entrenador"})
		return
	}

	res, err := h.Store.ToggleSubmissionGestionat(ctx.Request.Context(), submissionID, entrenador.ID, req.Gestionat)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error canviant l'estat gestionat"})
		return
	}

	// Send email if it was marked as planned
	if req.Gestionat && res != nil {
		h.runAsync("entrenador.week_planned_notify", func() {
			if err := h.Mailer.SendWeekPlannedNotification(res.Email, res.Nom, res.WeekStart, res.Idioma); err != nil {
				log.Printf("Error sending week planned notification to %s: %v", res.Email, err)
			}
		})
	}

	ctx.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *Handler) UpdateAtletaDetails(ctx *gin.Context) {
	atletaID := ctx.Param("id")
	atletes, err := h.resolveAccessibleAtletes(ctx)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error validant permisos"})
		return
	}

	var targetAtleta *models.Atleta
	for _, a := range atletes {
		if a.ID == atletaID {
			targetAtleta = &a
			break
		}
	}
	if targetAtleta == nil {
		ctx.JSON(http.StatusForbidden, gin.H{"error": "No tens permís per modificar aquest atleta"})
		return
	}

	var req models.UpdateAtletaDetailsRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	err = h.Store.UpdateAtletaDetails(ctx.Request.Context(), targetAtleta.UsuariID, req.Nom, req.Cognoms)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error actualitzant les dades de l'atleta"})
		return
	}

	// Trigger Brevo synchronization with the new details
	h.Store.ForceBrevoSync(ctx.Request.Context(), targetAtleta.UsuariID)

	ctx.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *Handler) ToggleAtletaCompromisWellness(ctx *gin.Context) {
	atletaID := ctx.Param("id")
	atletes, err := h.resolveAccessibleAtletes(ctx)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error validant permisos"})
		return
	}

	var allowed bool
	for _, a := range atletes {
		if a.ID == atletaID {
			allowed = true
			break
		}
	}
	if !allowed {
		ctx.JSON(http.StatusForbidden, gin.H{"error": "No tens permís per modificar aquest atleta"})
		return
	}

	var req models.ToggleCompromisWellnessRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.Store.ToggleAtletaCompromisWellness(ctx.Request.Context(), atletaID, req.CompromisWellness); err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error actualitzant el compromís wellness"})
		return
	}
	ctx.JSON(http.StatusOK, gin.H{"compromis_wellness": req.CompromisWellness})
}

func (h *Handler) SendManualReminder(ctx *gin.Context) {
	usuariID := ctx.GetString("user_id")
	entrenador, err := h.Store.GetEntrenadorByUsuariID(ctx.Request.Context(), usuariID)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error identificant l'entrenador"})
		return
	}

	atletaID := ctx.Param("id")
	weekStart := ctx.Query("week")
	if weekStart == "" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Paràmetre 'week' requerit (format YYYY-MM-DD)"})
		return
	}

	// Verify athlete belongs to this coach
	atletes, err := h.Store.ListAtletesByEntrenadorID(ctx.Request.Context(), entrenador.ID)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error validant permisos"})
		return
	}

	var targetAtleta *models.Atleta
	for _, a := range atletes {
		if a.ID == atletaID {
			targetAtleta = &a
			break
		}
	}
	if targetAtleta == nil {
		ctx.JSON(http.StatusForbidden, gin.H{"error": "No tens permís per enviar recordatoris a aquest atleta"})
		return
	}

	if targetAtleta.Email == "" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "L'atleta no té cap adreça de correu electrònic configurada"})
		return
	}

	// Generate magic link token
	magicToken, err := auth.GenerateMagicLinkToken(targetAtleta.UsuariID, h.JWTSecret)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error generant el token de recordatori"})
		return
	}

	// Send reminder email
	err = h.Mailer.SendReminder(targetAtleta.Email, targetAtleta.Nom, magicToken, weekStart, targetAtleta.Idioma)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Error enviant el correu electrònic de recordatori"})
		return
	}

	// Increment manual reminder count
	err = h.Store.IncrementManualReminder(ctx.Request.Context(), atletaID, weekStart)
	if err != nil {
		log.Printf("Error incrementant recordatori manual per atleta %s: %v", atletaID, err)
	}

	ctx.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *Handler) ToggleAtletaAbsent(c *gin.Context) {
	atletaID := c.Param("id")
	var req models.ToggleAtletaAbsentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := c.GetString("user_id")
	rol := c.GetString("rol")
	entrenador, err := h.Store.GetEntrenadorByUsuariID(c.Request.Context(), userID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "perfil d'entrenador no trobat"})
		return
	}
	if rol != "admin" {
		atletes, errA := h.Store.ListAtletesByEntrenadorID(c.Request.Context(), entrenador.ID)
		if errA != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "error validant permisos sobre l'atleta"})
			return
		}
		owned := false
		for _, a := range atletes {
			if a.ID == atletaID {
				owned = true
				break
			}
		}
		if !owned {
			c.JSON(http.StatusForbidden, gin.H{"error": "no tens permís per modificar aquest atleta"})
			return
		}
	}

	err = h.Store.ToggleAtletaAbsent(c.Request.Context(), atletaID, entrenador.ID, req.WeekStart, req.Absent)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error actualitzant l'absència"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"absent": req.Absent})
}
