package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
)

type ClubCarpoolHandler struct {
	Store store.Store
}

func NewClubCarpoolHandler(s store.Store) *ClubCarpoolHandler {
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
	var req models.UpsertClubCarpoolRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "dades de transport no vàlides"})
		return
	}
	detail, err := h.Store.UpsertClubCarpoolEntry(c.Request.Context(), c.Param("tipus"), c.Param("eventId"), usuariID, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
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
