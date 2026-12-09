package models

import "time"

type ClubSortidaModalitat struct {
	ID                string  `json:"id"`
	SortidaID         string  `json:"sortida_id"`
	Nom               string  `json:"nom"`
	Etiqueta          string  `json:"etiqueta"`
	ColorHex          string  `json:"color_hex"`
	DistanciaKm       float64 `json:"distancia_km"`
	DesnivellPositiu  int     `json:"desnivell_positiu"`
	Nivell            string  `json:"nivell"`
	GpxR2Key          string  `json:"gpx_r2_key"`
	GpxURL            string  `json:"gpx_url"`
	EnllacExtern      string  `json:"enllac_extern"`
	Ordre             int     `json:"ordre"`
	TotalInscrits     int     `json:"total_inscrits"`
}

type ClubSortida struct {
	ID                  string                 `json:"id"`
	Titol               string                 `json:"titol"`
	Descripcio          string                 `json:"descripcio"`
	Esport              string                 `json:"esport"`
	DataHora            time.Time              `json:"data_hora"`
	PuntTrobada         string                 `json:"punt_trobada"`
	GoogleMapsURL       string                 `json:"google_maps_url"`
	LimitPlaces         *int                   `json:"limit_places"`
	Estat               string                 `json:"estat"`
	PublicToken         string                 `json:"public_token"`
	PortadaR2Key        string                 `json:"portada_r2_key"`
	PortadaURL          string                 `json:"portada_url"`
	CreatPer            *string                `json:"creat_per,omitempty"`
	Modalitats          []ClubSortidaModalitat `json:"modalitats"`
	TotalInscrits       int                    `json:"total_inscrits"`
	InscritsInterns     int                    `json:"inscrits_interns"`
	InscritsExterns     int                    `json:"inscrits_externs"`
	TotalFotos          int                    `json:"total_fotos"`
	PlacesCotxeLliures  int                    `json:"places_cotxe_lliures"`
	PendentsCotxeCount  int                    `json:"pendents_cotxe_count"`
	MeuInscrit          bool                   `json:"meu_inscrit"`
	CreatedAt           time.Time              `json:"created_at"`
	UpdatedAt           time.Time              `json:"updated_at"`
}

type ClubCarPublicSummary struct {
	InscripcioID      string `json:"inscripcio_id"`
	NomCurt           string `json:"nom_curt"`
	Tipus             string `json:"tipus"`
	CotxeOrigen       string `json:"cotxe_origen"`
	CotxeHora         string `json:"cotxe_hora"`
	CotxePlacesTotals int    `json:"cotxe_places_totals"`
	PlacesOcupades    int    `json:"places_ocupades"`
	PlacesLliures     int    `json:"places_lliures"`
	CotxeNotes        string `json:"cotxe_notes"`
}

type ClubParticipantPublicSummary struct {
	NomCurt        string  `json:"nom_curt"`
	Tipus          string  `json:"tipus"`
	ModalitatID    *string `json:"modalitat_id"`
	ModalitatNom   string  `json:"modalitat_nom"`
	TransportTipus string  `json:"transport_tipus"`
	Poblacio       string  `json:"poblacio"`
	CotxeOrigen    string  `json:"cotxe_origen"`
	CotxeNotes     string  `json:"cotxe_notes"`
}

type ClubSortidaInscripcio struct {
	ID                string    `json:"id"`
	SortidaID         string    `json:"sortida_id"`
	Tipus             string    `json:"tipus"`
	UsuariID          *string   `json:"usuari_id,omitempty"`
	ExternID          *string   `json:"extern_id,omitempty"`
	Nom               string    `json:"nom"`
	Cognoms           string    `json:"cognoms"`
	Email             string    `json:"email"`
	Telefon           string    `json:"telefon"`
	Poblacio          string    `json:"poblacio"`
	ModalitatID       *string   `json:"modalitat_id"`
	ModalitatNom      string    `json:"modalitat_nom"`
	TransportTipus    string    `json:"transport_tipus"`
	CotxeOrigen       string    `json:"cotxe_origen"`
	CotxeHora         string    `json:"cotxe_hora"`
	CotxePlacesTotals int       `json:"cotxe_places_totals"`
	CotxeNotes        string    `json:"cotxe_notes"`
	CotxeInscripcioID *string   `json:"cotxe_inscripcio_id"`
	ManageToken       string    `json:"manage_token,omitempty"`
	EstatSolicitud    string    `json:"estat_solicitud,omitempty"`
	AlertaSenseCotxe  bool      `json:"alerta_sense_cotxe"`
	Estat             string    `json:"estat"`
	CreatedAt         time.Time `json:"created_at"`
	UpdatedAt         time.Time `json:"updated_at"`
}

type ClubSortidaFoto struct {
	ID               string    `json:"id"`
	SortidaID        string    `json:"sortida_id"`
	R2Key            string    `json:"r2_key"`
	URL              string    `json:"url"`
	PeuFoto          string    `json:"peu_foto"`
	Amplada          int       `json:"amplada"`
	Alcada           int       `json:"alcada"`
	MidaBytes        int64     `json:"mida_bytes"`
	PujatPerUsuariID *string   `json:"pujat_per_usuari_id,omitempty"`
	PujatPerNom      string    `json:"pujat_per_nom"`
	PotEsborrar      bool      `json:"pot_esborrar"`
	Ordre            int       `json:"ordre"`
	CreatedAt        time.Time `json:"created_at"`
}

type ClubSortidaDetailResponse struct {
	Sortida        ClubSortida                    `json:"sortida"`
	Cotxes         []ClubCarPublicSummary         `json:"cotxes"`
	Participants   []ClubParticipantPublicSummary `json:"participants"`
	MevaInscripcio *ClubSortidaInscripcio         `json:"meva_inscripcio,omitempty"`
	Fotos          []ClubSortidaFoto              `json:"fotos"`
}

type ClubCarCoordGroup struct {
	Conductor  ClubSortidaInscripcio   `json:"conductor"`
	Passatgers []ClubSortidaInscripcio `json:"passatgers"`
	Lliures    int                     `json:"lliures"`
}

type ClubSortidaCoordinacioResponse struct {
	Sortida       ClubSortida             `json:"sortida"`
	Cotxes        []ClubCarCoordGroup     `json:"cotxes"`
	PendentsCotxe []ClubSortidaInscripcio `json:"pendents_cotxe"`
	Propis        []ClubSortidaInscripcio `json:"propis"`
	Inscrits      []ClubSortidaInscripcio `json:"inscrits"`
}

type ClubContacteExtern struct {
	ID                     string     `json:"id"`
	Nom                    string     `json:"nom"`
	Cognoms                string     `json:"cognoms"`
	Email                  string     `json:"email"`
	Telefon                string     `json:"telefon"`
	Poblacio               string     `json:"poblacio"`
	AcceptaEmails          bool       `json:"accepta_emails"`
	DataConsentimentEmails *time.Time `json:"data_consentiment_emails,omitempty"`
	CaptatPerLaSecta       bool       `json:"captat_per_la_secta"`
	CaptatAt               *time.Time `json:"captat_at,omitempty"`
	AtletaID               *string    `json:"atleta_id,omitempty"`
	Notes                  string     `json:"notes"`
	NumSortides            int        `json:"num_sortides"`
	UltimaSortidaAt        *time.Time `json:"ultima_sortida_at,omitempty"`
	CreatedAt              time.Time  `json:"created_at"`
	UpdatedAt              time.Time  `json:"updated_at"`
}

// ============================================================
// Requests
// ============================================================

type UpsertClubModalitatInput struct {
	ID               string  `json:"id"`
	Nom              string  `json:"nom" binding:"required"`
	Etiqueta         string  `json:"etiqueta"`
	ColorHex         string  `json:"color_hex"`
	DistanciaKm      float64 `json:"distancia_km"`
	DesnivellPositiu int     `json:"desnivell_positiu"`
	Nivell           string  `json:"nivell"`
	GpxR2Key         string  `json:"gpx_r2_key"`
	GpxURL           string  `json:"gpx_url"`
	EnllacExtern     string  `json:"enllac_extern"`
	Ordre            int     `json:"ordre"`
}

type UpsertClubSortidaRequest struct {
	Titol         string                     `json:"titol" binding:"required"`
	Descripcio    string                     `json:"descripcio"`
	Esport        string                     `json:"esport"`
	DataHora      time.Time                  `json:"data_hora" binding:"required"`
	PuntTrobada   string                     `json:"punt_trobada"`
	GoogleMapsURL string                     `json:"google_maps_url"`
	LimitPlaces   *int                       `json:"limit_places"`
	Estat         string                     `json:"estat" binding:"required"`
	PortadaR2Key  string                     `json:"portada_r2_key"`
	PortadaURL    string                     `json:"portada_url"`
	Modalitats    []UpsertClubModalitatInput `json:"modalitats"`
}

type InscriureInternRequest struct {
	ModalitatID       *string `json:"modalitat_id"`
	TransportTipus    string  `json:"transport_tipus" binding:"required"`
	CotxeOrigen       string  `json:"cotxe_origen"`
	CotxeHora         string  `json:"cotxe_hora"`
	CotxePlacesTotals int     `json:"cotxe_places_totals"`
	CotxeNotes        string  `json:"cotxe_notes"`
	CotxeInscripcioID *string `json:"cotxe_inscripcio_id"`
	Poblacio          string  `json:"poblacio"`
}

type InscriureExternRequest struct {
	Nom               string  `json:"nom" binding:"required"`
	Cognoms           string  `json:"cognoms"`
	Email             string  `json:"email" binding:"required"`
	Telefon           string  `json:"telefon" binding:"required"`
	Poblacio          string  `json:"poblacio" binding:"required"`
	AcceptaEmails     bool    `json:"accepta_emails"`
	ModalitatID       *string `json:"modalitat_id"`
	TransportTipus    string  `json:"transport_tipus" binding:"required"`
	CotxeOrigen       string  `json:"cotxe_origen"`
	CotxeHora         string  `json:"cotxe_hora"`
	CotxePlacesTotals int     `json:"cotxe_places_totals"`
	CotxeNotes        string  `json:"cotxe_notes"`
	CotxeInscripcioID *string `json:"cotxe_inscripcio_id"`
	ManageToken       string  `json:"manage_token"`
}

type CancelExternRequest struct {
	ManageToken string `json:"manage_token" binding:"required"`
}

type AssignarCotxeRequest struct {
	CotxeInscripcioID *string `json:"cotxe_inscripcio_id"`
}

type PresignClubAssetRequest struct {
	Filename    string `json:"filename" binding:"required"`
	ContentType string `json:"content_type"`
	Folder      string `json:"folder"`
	Email       string `json:"email"`
	ManageToken string `json:"manage_token"`
}

type CreateClubFotoRequest struct {
	R2Key       string `json:"r2_key"`
	URL         string `json:"url" binding:"required"`
	PeuFoto     string `json:"peu_foto"`
	Amplada     int    `json:"amplada"`
	Alcada      int    `json:"alcada"`
	MidaBytes   int64  `json:"mida_bytes"`
	Email       string `json:"email"`
	ManageToken string `json:"manage_token"`
}

type UpdateClubExternRequest struct {
	CaptatPerLaSecta *bool   `json:"captat_per_la_secta"`
	AcceptaEmails    *bool   `json:"accepta_emails"`
	AtletaID         *string `json:"atleta_id"`
	Notes            *string `json:"notes"`
}
