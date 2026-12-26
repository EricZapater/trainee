package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
)

type moduleAuditLogger interface {
	AddSystemLog(ctx context.Context, accio, nivell, missatge string, detalls *string) error
}

// ModulesHandler exposa la configuració activa de mòduls i la seva gestió des d'Admin.
type ModulesHandler struct {
	Store store.ModuleConfigStore
}

func NewModulesHandler(s store.ModuleConfigStore) *ModulesHandler {
	return &ModulesHandler{Store: s}
}

// GetActiveModules retorna el DTO reduït (enabled + accessible) per a usuaris autenticats segons el seu rol.
func (h *ModulesHandler) GetActiveModules(c *gin.Context) {
	cfg, err := h.Store.GetModulesConfig(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error carregant configuració de mòduls", err)
		return
	}
	c.JSON(http.StatusOK, models.BuildActiveModulesResponse(cfg, c.GetString("rol")))
}

// ListAdminModules retorna la configuració completa dels mòduls per al panell Admin.
func (h *ModulesHandler) ListAdminModules(c *gin.Context) {
	cfg, err := h.Store.GetModulesConfig(c.Request.Context())
	if err != nil {
		respondInternalError(c, "error carregant configuració de mòduls", err)
		return
	}
	c.JSON(http.StatusOK, cfg)
}

// UpdateAdminModule actualitza l'estat d'activació i els rols permesos d'un mòdul registrat i n'audita el canvi.
func (h *ModulesHandler) UpdateAdminModule(c *gin.Context) {
	key := c.Param("key")

	var req models.UpdateModuleConfigRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "dades del mòdul invàlides"})
		return
	}
	if req.Enabled == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cal indicar si el mòdul està activat (enabled)"})
		return
	}

	updated, err := h.Store.UpdateModuleConfig(c.Request.Context(), key, *req.Enabled, req.AllowedRoles)
	if err != nil {
		if errors.Is(err, store.ErrUnknownModule) {
			c.JSON(http.StatusNotFound, gin.H{"error": "mòdul desconegut"})
			return
		}
		if errors.Is(err, models.ErrInvalidModuleRole) {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		respondInternalError(c, "error desant configuració del mòdul", err)
		return
	}

	userID := c.GetString("user_id")
	slog.Info(
		"module_config_updated",
		slog.String("user_id", userID),
		slog.String("module_key", key),
		slog.Bool("enabled", updated.Enabled),
		slog.Any("allowed_roles", updated.AllowedRoles),
	)

	if audit, ok := h.Store.(moduleAuditLogger); ok {
		detailsBytes, _ := json.Marshal(gin.H{
			"user_id":       userID,
			"module_key":    key,
			"enabled":       updated.Enabled,
			"allowed_roles": updated.AllowedRoles,
		})
		details := string(detailsBytes)
		msg := fmt.Sprintf("Mòdul '%s' actualitzat per %s (enabled=%t, roles=%v)", key, userID, updated.Enabled, updated.AllowedRoles)
		if errLog := audit.AddSystemLog(c.Request.Context(), "module_config_updated", "INFO", msg, &details); errLog != nil {
			slog.Warn("module_audit_log_failed", slog.String("module_key", key), slog.Any("error", errLog))
		}
	}

	c.JSON(http.StatusOK, updated)
}
