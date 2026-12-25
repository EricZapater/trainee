package handlers

import (
	"errors"
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/uploader"
)

// respondInternalError registra l'error intern complet amb request_id i retorna una resposta 500 segura sense filtrar detalls interns.
func respondInternalError(c *gin.Context, publicMsg string, err error) {
	reqID := c.GetString("request_id")
	if reqID == "" {
		reqID = "-"
	}
	log.Printf("[req=%s] %s: %v", reqID, publicMsg, err)
	c.JSON(http.StatusInternalServerError, gin.H{"error": publicMsg})
}

// respondUploadError tradueix errors de validació/mida de fitxers a HTTP 400/413 i delega la resta a respondInternalError.
func respondUploadError(c *gin.Context, publicMsg string, err error) {
	if errors.Is(err, uploader.ErrUploadTooLarge) {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": err.Error()})
		return
	}
	if errors.Is(err, uploader.ErrUploadValidation) {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	respondInternalError(c, publicMsg, err)
}
