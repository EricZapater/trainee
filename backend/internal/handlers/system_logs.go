package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/store"
)

type SystemLogsHandler struct {
	Store store.SystemStore
}

func NewSystemLogsHandler(s store.SystemStore) *SystemLogsHandler {
	return &SystemLogsHandler{Store: s}
}

func (h *SystemLogsHandler) GetSystemLogs(c *gin.Context) {
	limitStr := c.DefaultQuery("limit", "100")
	offsetStr := c.DefaultQuery("offset", "0")

	limit, err := strconv.Atoi(limitStr)
	if err != nil || limit <= 0 {
		limit = 100
	}
	if limit > 200 {
		limit = 200
	}
	offset, err := strconv.Atoi(offsetStr)
	if err != nil || offset < 0 {
		offset = 0
	}

	logs, err := h.Store.GetSystemLogs(c.Request.Context(), limit, offset)
	if err != nil {
		respondInternalError(c, "error obtenint els logs del sistema", err)
		return
	}

	c.JSON(http.StatusOK, logs)
}
