package handlers

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/store"
)

type StatisticsHandler struct {
	Store store.SystemStore
}

func NewStatisticsHandler(s store.SystemStore) *StatisticsHandler {
	return &StatisticsHandler{Store: s}
}

func (h *StatisticsHandler) GetDashboard(c *gin.Context) {
	rawMonths := strings.ToLower(strings.TrimSpace(c.DefaultQuery("months", "12")))
	months := 12
	if rawMonths == "all" || rawMonths == "0" || rawMonths == "tot" {
		months = 0
	} else if parsed, err := strconv.Atoi(rawMonths); err == nil && parsed > 0 {
		if parsed > 60 {
			parsed = 60
		}
		months = parsed
	}

	data, err := h.Store.GetStatisticsDashboard(c.Request.Context(), months)
	if err != nil {
		respondInternalError(c, "error calculant estadístiques", err)
		return
	}
	c.JSON(http.StatusOK, data)
}
