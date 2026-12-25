package handlers

import (
	"fmt"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
)

type ClubCarpoolHandler struct {
	Store    store.ClubStore
	Notifier *MissatgesHandler
}

func NewClubCarpoolHandler(s store.ClubStore) *ClubCarpoolHandler {
	return &ClubCarpoolHandler{Store: s}
}

func (h *ClubCarpoolHandler) ListEvents(c *gin.Context) {
	usuariID := c.GetString("user_id")
	tipus := c.Query("tipus")
	items, err := h.Store.ListClubCarpoolEvents(c.Request.Context(), usuariID, tipus)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error llistant esdeveniments de vehicle compartit"})
		return
	}
	c.JSON(http.StatusOK, items)
}

func (h *ClubCarpoolHandler) GetEventDetail(c *gin.Context) {
	usuariID := c.GetString("user_id")
	detail, err := h.Store.GetClubCarpoolEventDetail(c.Request.Context(), c.Param("tipus"), c.Param("eventId"), usuariID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, detail)
}

func (h *ClubCarpoolHandler) UpsertMyCarpool(c *gin.Context) {
	usuariID := c.GetString("user_id")
	tipus := c.Param("tipus")
	eventID := c.Param("eventId")
	var req models.UpsertClubCarpoolRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "dades de transport no vàlides"})
		return
	}
	detail, err := h.Store.UpsertClubCarpoolEntry(c.Request.Context(), tipus, eventID, usuariID, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if h.Notifier != nil && detail.MeuEstat != nil && detail.MeuEstat.TransportTipus == "passatger" && detail.MeuEstat.EstatSolicitud == "pendent" {
		h.Notifier.NotifyCarpoolPendingRequest(c.Request.Context(), tipus, eventID, usuariID)
	}
	c.JSON(http.StatusOK, detail)
}

func (h *ClubCarpoolHandler) DeleteMyCarpool(c *gin.Context) {
	usuariID := c.GetString("user_id")
	if err := h.Store.DeleteClubCarpoolEntry(c.Request.Context(), c.Param("tipus"), c.Param("eventId"), usuariID); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

func (h *ClubCarpoolHandler) AssignManual(c *gin.Context) {
	var req models.AssignClubCarpoolRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "petició no vàlida"})
		return
	}
	if err := h.Store.AssignClubCarpoolManual(
		c.Request.Context(),
		c.Param("tipus"),
		c.Param("eventId"),
		c.Param("entryId"),
		req.CotxeEntryID,
	); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

func (h *ClubCarpoolHandler) RespondCarpoolRequest(c *gin.Context) {
	actorUserID := c.GetString("user_id")
	rol := c.GetString("rol")
	if rol == "" {
		rol = c.GetString("user_rol")
	}
	isCoachOrAdmin := rol == "entrenador" || rol == "admin"

	tipus := c.Param("tipus")
	eventID := c.Param("eventId")
	entryID := c.Param("entryId")

	var req models.RespondCarpoolRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cal indicar acceptar o rebutjar"})
		return
	}

	meta, err := h.Store.RespondCarpoolRequest(c.Request.Context(), tipus, eventID, entryID, actorUserID, isCoachOrAdmin, req.Accio)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if h.Notifier != nil && meta.PassengerUserID != "" && meta.PassengerUserID != actorUserID {
		var cos string
		if req.Accio == "acceptar" {
			cos = fmt.Sprintf("✅ Plaça acceptada a «%s»! Ja tens lloc confirmat al cotxe.", meta.EventTitol)
		} else {
			cos = fmt.Sprintf("❌ Sol·licitud rebutjada a «%s». El cotxe no et pot encabir; queda pendent perquè puguis triar un altre cotxe.", meta.EventTitol)
		}
		if extra := strings.TrimSpace(req.Missatge); extra != "" {
			cos += "\n\nNota del conductor: " + extra
		}
		evID := meta.EventID
		entID := meta.EntryID
		newEstat := "acceptat"
		if req.Accio == "rebutjar" {
			newEstat = "rebutjat"
		}
		_, _ = h.Notifier.SendAndNotifyMessage(
			c.Request.Context(),
			actorUserID,
			meta.PassengerUserID,
			cos,
			"carpool_resposta",
			meta.EventTipus,
			&evID,
			&entID,
			newEstat,
		)
	}

	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}
