package models

import "time"

type ClubCarpoolEventItem struct {
	Tipus          string    `json:"tipus"` // 'sortida', 'cursa', 'training_camp'
	EventID        string    `json:"event_id"`
	Titol          string    `json:"titol"`
	DataHora       time.Time `json:"data_hora"`
	Ubicacio       string    `json:"ubicacio"`
	Esport         string    `json:"esport"`
	CotxesCount    int       `json:"cotxes_count"`
	PlacesLliures  int       `json:"places_lliures"`
	PendentsCount  int       `json:"pendents_count"`
	MeuTransport   string    `json:"meu_transport"`
	MeuCotxeOrigen string    `json:"meu_cotxe_origen"`
	EsticInscrit   bool      `json:"estic_inscrit"`
}

type ClubCarpoolPassengerItem struct {
	EntryID        string `json:"entry_id"`
	UsuariID       string `json:"usuari_id,omitempty"`
	Nom            string `json:"nom"`
	Tipus          string `json:"tipus"` // 'intern', 'extern'
	EstatSolicitud string `json:"estat_solicitud"`
}

type ClubCarpoolCarItem struct {
	EntryID           string                     `json:"entry_id"`
	UsuariID          string                     `json:"usuari_id,omitempty"`
	Nom               string                     `json:"nom"`
	Tipus             string                     `json:"tipus"` // 'intern', 'extern'
	CotxeOrigen       string                     `json:"cotxe_origen"`
	CotxeHora         string                     `json:"cotxe_hora"`
	CotxePlacesTotals int                        `json:"cotxe_places_totals"`
	PlacesOcupades    int                        `json:"places_ocupades"`
	PlacesLliures     int                        `json:"places_lliures"`
	CotxeNotes         string                     `json:"cotxe_notes"`
	Passatgers         []ClubCarpoolPassengerItem `json:"passatgers"`
	SolicitudsPendents int                        `json:"solicituds_pendents"`
}

type ClubCarpoolPendingItem struct {
	EntryID          string `json:"entry_id"`
	UsuariID         string `json:"usuari_id,omitempty"`
	Nom              string `json:"nom"`
	Tipus            string `json:"tipus"` // 'intern', 'extern'
	CotxeOrigen      string `json:"cotxe_origen"`
	CotxeNotes       string `json:"cotxe_notes"`
	AlertaSenseCotxe bool   `json:"alerta_sense_cotxe"`
}

type ClubCarpoolMyStatus struct {
	EntryID           string  `json:"entry_id"`
	TransportTipus    string  `json:"transport_tipus"`
	CotxeOrigen       string  `json:"cotxe_origen"`
	CotxeHora         string  `json:"cotxe_hora"`
	CotxePlacesTotals int     `json:"cotxe_places_totals"`
	CotxeNotes        string  `json:"cotxe_notes"`
	CotxeEntryID      *string `json:"cotxe_entry_id"`
	ConductorNom      string  `json:"conductor_nom,omitempty"`
	EstatSolicitud    string  `json:"estat_solicitud,omitempty"`
	AlertaSenseCotxe  bool    `json:"alerta_sense_cotxe"`
}

type ClubCarpoolEventDetail struct {
	Event    ClubCarpoolEventItem     `json:"event"`
	Cotxes   []ClubCarpoolCarItem     `json:"cotxes"`
	Pendents []ClubCarpoolPendingItem `json:"pendents"`
	MeuEstat *ClubCarpoolMyStatus     `json:"meu_estat,omitempty"`
}

type UpsertClubCarpoolRequest struct {
	TransportTipus    string  `json:"transport_tipus" binding:"required"`
	CotxeOrigen       string  `json:"cotxe_origen"`
	CotxeHora         string  `json:"cotxe_hora"`
	CotxePlacesTotals int     `json:"cotxe_places_totals"`
	CotxeNotes        string  `json:"cotxe_notes"`
	CotxeEntryID      *string `json:"cotxe_entry_id"`
}

type AssignClubCarpoolRequest struct {
	CotxeEntryID *string `json:"cotxe_entry_id"`
}
