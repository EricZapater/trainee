package handlers

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/mailer"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
	"trainee-backend/internal/webpush"
)

type MissatgesHandler struct {
	Store       store.Store
	Mailer      mailer.Mailer
	Push        *webpush.Service
	FrontendURL string
}

func NewMissatgesHandler(s store.Store, m mailer.Mailer, p *webpush.Service, frontendURL string) *MissatgesHandler {
	return &MissatgesHandler{
		Store:       s,
		Mailer:      m,
		Push:        p,
		FrontendURL: strings.TrimSuffix(strings.TrimSpace(frontendURL), "/"),
	}
}

func truncateRunes(s string, max int) string {
	s = strings.TrimSpace(s)
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	runes := []rune(s)
	return string(runes[:max]) + "..."
}

func (h *MissatgesHandler) SendAndNotifyMessage(
	ctx context.Context,
	emissorID, receptorID, cos, tipus, refEventTipus string,
	refEventID, refEntryID *string,
	refEstat string,
) (*models.MissatgeItem, error) {
	msg, err := h.Store.CreateMissatge(ctx, emissorID, receptorID, cos, tipus, refEventTipus, refEventID, refEntryID, refEstat)
	if err != nil {
		return nil, err
	}

	preview := truncateRunes(msg.Cos, 240)
	relURL := fmt.Sprintf("/missatges?conversa=%s", msg.ConversaID)
	actionURL := relURL
	if h.FrontendURL != "" {
		actionURL = h.FrontendURL + relURL
	}

	go func() {
		bgCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()

		sender, errS := h.Store.GetUserNotificationContact(bgCtx, emissorID)
		recip, errR := h.Store.GetUserNotificationContact(bgCtx, receptorID)
		fromName := "Un company de TrainEE"
		if errS == nil && sender != nil {
			fromName = strings.TrimSpace(sender.Nom + " " + sender.Cognoms)
		}

		if errR == nil && recip != nil && h.Mailer != nil && recip.Email != "" {
			toName := strings.TrimSpace(recip.Nom + " " + recip.Cognoms)
			if errMail := h.Mailer.SendInternalMessageNotification(
				recip.Email,
				toName,
				fromName,
				preview,
				actionURL,
				recip.Idioma,
			); errMail != nil {
				log.Printf("[MISSATGES] Error enviant correu d'avís a %s: %v", recip.Email, errMail)
			}
		}

		if h.Push != nil {
			pushTitle := fmt.Sprintf("Nou missatge de %s", fromName)
			if tipus == "carpool_solicitud" {
				pushTitle = fmt.Sprintf("Sol·licitud de cotxe · %s", fromName)
			} else if tipus == "carpool_resposta" {
				pushTitle = fmt.Sprintf("Resposta de cotxe · %s", fromName)
			} else if refEventTipus == "academia_llico" {
				pushTitle = fmt.Sprintf("🎓 Lliçó completada · %s", fromName)
			}
			h.Push.NotifyUser(receptorID, webpush.PushPayload{
				Title: pushTitle,
				Body:  preview,
				URL:   relURL,
				Tag:   "msg-" + msg.ConversaID,
			})
		}
	}()

	return msg, nil
}

func (h *MissatgesHandler) NotifyCarpoolPendingRequest(ctx context.Context, tipus, eventID, passengerUserID string) {
	if h == nil || h.Store == nil || passengerUserID == "" {
		return
	}
	meta, err := h.Store.GetCarpoolRequestMeta(ctx, tipus, eventID, passengerUserID)
	if err != nil || meta == nil || !meta.IsPendingRequest {
		return
	}
	if meta.DriverUserID == "" || meta.DriverUserID == passengerUserID {
		return
	}

	alreadyNotified, _ := h.Store.HasPendingCarpoolSolicitudMessage(ctx, meta.EntryID, meta.DriverUserID)
	if alreadyNotified {
		return
	}

	eventLabel := "Sortida del Club"
	if tipus == "cursa" {
		eventLabel = "Cursa d'Equip"
	} else if tipus == "training_camp" {
		eventLabel = "Training Camp"
	}

	var cos string
	if strings.TrimSpace(meta.Origen) != "" {
		cos = fmt.Sprintf("🚗 Sol·licitud de plaça per a %s (%s)\n%s demana anar al teu cotxe des de %s.", eventLabel, meta.EventTitol, meta.PassengerNom, meta.Origen)
	} else {
		cos = fmt.Sprintf("🚗 Sol·licitud de plaça per a %s (%s)\n%s demana anar al teu cotxe.", eventLabel, meta.EventTitol, meta.PassengerNom)
	}

	evID := meta.EventID
	entID := meta.EntryID
	_, _ = h.SendAndNotifyMessage(
		ctx,
		passengerUserID,
		meta.DriverUserID,
		cos,
		"carpool_solicitud",
		meta.EventTipus,
		&evID,
		&entID,
		"pendent",
	)
}

func (h *MissatgesHandler) NotifyAcademiaLessonCompleted(ctx context.Context, llicoID, athleteUserID string) {
	if h == nil || h.Store == nil || llicoID == "" || athleteUserID == "" {
		return
	}

	go func(lessonID, uid string) {
		bgCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()

		usr, errU := h.Store.GetUsuariByID(bgCtx, uid)
		if errU != nil || usr == nil || !usr.Actiu || usr.Rol != "atleta" {
			return
		}

		atleta, errA := h.Store.GetAtletaByUsuariID(bgCtx, uid)
		if errA != nil || atleta == nil || atleta.EntrenadorID == "" {
			return
		}

		coach, errC := h.Store.GetUsuariByEntrenadorID(bgCtx, atleta.EntrenadorID)
		if errC != nil || coach == nil || !coach.Actiu || coach.ID == uid {
			return
		}

		claimed, errClaim := h.Store.ClaimAcademiaCoachNotification(bgCtx, lessonID, uid)
		if errClaim != nil || !claimed {
			return
		}

		llico, errL := h.Store.GetAcademiaLlicoByID(bgCtx, lessonID, &uid, "")
		if errL != nil || llico == nil {
			return
		}

		athleteName := strings.TrimSpace(usr.Nom + " " + usr.Cognoms)
		if athleteName == "" {
			athleteName = "Un atleta"
		}

		catSuffix := ""
		if strings.TrimSpace(llico.CategoriaNom) != "" {
			catSuffix = fmt.Sprintf(" (%s)", strings.TrimSpace(llico.CategoriaNom))
		}
		cos := fmt.Sprintf("🎓 Lliçó completada a l'Acadèmia\n%s ha completat la lliçó «%s»%s.", athleteName, llico.Titol, catSuffix)
		if len(llico.Checklist) > 0 {
			cos += fmt.Sprintf("\nChecklist: %d/%d punts marcats.", len(llico.MeuChecklistCompletats), len(llico.Checklist))
		}

		evID := lessonID
		if _, err := h.SendAndNotifyMessage(
			bgCtx,
			uid,
			coach.ID,
			cos,
			"normal",
			"academia_llico",
			&evID,
			nil,
			"",
		); err != nil {
			log.Printf("[ACADEMIA NOTIFY] Error enviant notificació a l'entrenador %s per lliçó %s: %v", coach.ID, lessonID, err)
		}
	}(llicoID, athleteUserID)
}

func (h *MissatgesHandler) SearchUsers(c *gin.Context) {
	uid := c.GetString("user_id")
	q := c.Query("q")
	users, err := h.Store.SearchMessagingUsers(c.Request.Context(), uid, q)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error cercant usuaris"})
		return
	}
	c.JSON(http.StatusOK, users)
}

func (h *MissatgesHandler) ListConverses(c *gin.Context) {
	uid := c.GetString("user_id")
	convs, err := h.Store.ListConversesByUser(c.Request.Context(), uid)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error carregant converses"})
		return
	}
	c.JSON(http.StatusOK, convs)
}

func (h *MissatgesHandler) GetUnreadCount(c *gin.Context) {
	uid := c.GetString("user_id")
	count, err := h.Store.CountUnreadMessages(c.Request.Context(), uid)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error comptant missatges no llegits"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"unread_count": count})
}

func (h *MissatgesHandler) CreateOrGetConversa(c *gin.Context) {
	uid := c.GetString("user_id")
	var req models.CreateConversaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "receptor_id obligatori"})
		return
	}
	conv, err := h.Store.GetOrCreateConversa(c.Request.Context(), uid, req.ReceptorID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, conv)
}

func (h *MissatgesHandler) GetConversaMessages(c *gin.Context) {
	uid := c.GetString("user_id")
	conv, msgs, err := h.Store.GetConversaMessages(c.Request.Context(), c.Param("id"), uid)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"conversa":  conv,
		"missatges": msgs,
	})
}

func (h *MissatgesHandler) SendMessage(c *gin.Context) {
	uid := c.GetString("user_id")
	conversaID := c.Param("id")

	var req models.SendMissatgeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "el missatge no pot estar buit"})
		return
	}

	conv, _, err := h.Store.GetConversaMessages(c.Request.Context(), conversaID, uid)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	msg, err := h.SendAndNotifyMessage(c.Request.Context(), uid, conv.AltreUsuariID, req.Cos, "normal", "", nil, nil, "")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, msg)
}

func (h *MissatgesHandler) GetVAPIDPublicKey(c *gin.Context) {
	if h.Push == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "servei push no configurat"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"public_key": h.Push.PublicKey()})
}

func (h *MissatgesHandler) ListPushSubscriptions(c *gin.Context) {
	uid := c.GetString("user_id")
	subs, err := h.Store.ListPushSubscriptionsByUser(c.Request.Context(), uid)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error consultant subscripcions"})
		return
	}
	c.JSON(http.StatusOK, subs)
}

func (h *MissatgesHandler) UpsertPushSubscription(c *gin.Context) {
	uid := c.GetString("user_id")
	var req models.UpsertPushSubscriptionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "subscripció push no vàlida"})
		return
	}
	if req.UserAgent == "" {
		req.UserAgent = c.GetHeader("User-Agent")
	}
	if err := h.Store.UpsertPushSubscription(c.Request.Context(), uid, req); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error desant subscripció push"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

func (h *MissatgesHandler) DeletePushSubscription(c *gin.Context) {
	uid := c.GetString("user_id")
	var req models.DeletePushSubscriptionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "endpoint requerit"})
		return
	}
	if err := h.Store.DeletePushSubscription(c.Request.Context(), uid, req.Endpoint); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error eliminant subscripció push"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

func (h *MissatgesHandler) SendTestPush(c *gin.Context) {
	uid := c.GetString("user_id")
	if h.Push == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "servei push no configurat"})
		return
	}
	sent, failed, err := h.Push.SendTestToUser(c.Request.Context(), uid)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "sent": sent, "failed": failed})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok", "sent": sent, "failed": failed})
}
