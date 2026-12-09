package models

import "time"

type MissatgeUserSummary struct {
	ID      string `json:"id"`
	Nom     string `json:"nom"`
	Cognoms string `json:"cognoms"`
	Rol     string `json:"rol"`
	Email   string `json:"email,omitempty"`
	Idioma  string `json:"idioma,omitempty"`
}

type MissatgeConversa struct {
	ID                 string    `json:"id"`
	AltreUsuariID      string    `json:"altre_usuari_id"`
	AltreUsuariNom     string    `json:"altre_usuari_nom"`
	AltreUsuariRol     string    `json:"altre_usuari_rol"`
	UltimMissatgeCos   string    `json:"ultim_missatge_cos"`
	UltimMissatgeTipus string    `json:"ultim_missatge_tipus"`
	UltimMissatgeAt    time.Time `json:"ultim_missatge_at"`
	NoLlegits          int       `json:"no_llegits"`
}

type MissatgeItem struct {
	ID            string     `json:"id"`
	ConversaID    string     `json:"conversa_id"`
	EmissorID     string     `json:"emissor_id"`
	EmissorNom    string     `json:"emissor_nom"`
	ReceptorID    string     `json:"receptor_id"`
	Cos           string     `json:"cos"`
	Tipus         string     `json:"tipus"` // 'normal', 'carpool_solicitud', 'carpool_resposta'
	RefEventTipus string     `json:"ref_event_tipus,omitempty"`
	RefEventID    *string    `json:"ref_event_id,omitempty"`
	RefEntryID    *string    `json:"ref_entry_id,omitempty"`
	RefEstat      string     `json:"ref_estat,omitempty"`
	LlegitAt      *time.Time `json:"llegit_at,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
}

type CreateConversaRequest struct {
	ReceptorID string `json:"receptor_id" binding:"required"`
}

type SendMissatgeRequest struct {
	Cos string `json:"cos" binding:"required"`
}

type PushSubscription struct {
	ID         string    `json:"id"`
	UsuariID   string    `json:"usuari_id"`
	Endpoint   string    `json:"endpoint"`
	P256dh     string    `json:"p256dh"`
	AuthSecret string    `json:"auth_secret"`
	UserAgent  string    `json:"user_agent"`
	CreatedAt  time.Time `json:"created_at"`
}

type PushSubscriptionKeysInput struct {
	P256dh string `json:"p256dh" binding:"required"`
	Auth   string `json:"auth" binding:"required"`
}

type UpsertPushSubscriptionRequest struct {
	Endpoint  string                    `json:"endpoint" binding:"required"`
	Keys      PushSubscriptionKeysInput `json:"keys" binding:"required"`
	UserAgent string                    `json:"user_agent"`
}

type DeletePushSubscriptionRequest struct {
	Endpoint string `json:"endpoint" binding:"required"`
}

type RespondCarpoolRequest struct {
	Accio    string `json:"accio" binding:"required"` // 'acceptar' | 'rebutjar'
	Missatge string `json:"missatge"`
}

type CarpoolRequestNotificationMeta struct {
	DriverUserID     string
	PassengerUserID  string
	PassengerNom     string
	EventTipus       string
	EventID          string
	EventTitol       string
	EntryID          string
	Origen           string
	Notes            string
	IsPendingRequest bool
}
