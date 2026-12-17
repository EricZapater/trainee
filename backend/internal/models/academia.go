package models

import "time"

// ============================================================
// Mòdul Acadèmia TrainEE
// ============================================================

type AcademiaCategoria struct {
	ID             string    `json:"id"`
	NomNormalitzat string    `json:"nom_normalitzat"`
	Nom            string    `json:"nom"`
	Ordre          int       `json:"ordre"`
	NumLlicons     int       `json:"num_llicons"`
	CreatedAt      time.Time `json:"created_at"`
}

type CreateAcademiaCategoriaRequest struct {
	Nom   string `json:"nom" binding:"required"`
	Ordre int    `json:"ordre"`
}

type AcademiaImatgeItem struct {
	ID    string `json:"id"`
	Titol string `json:"titol"`
	R2Key string `json:"r2_key"`
	URL   string `json:"url"`
}

type AcademiaDocumentItem struct {
	ID        string `json:"id"`
	Nom       string `json:"nom"`
	MidaBytes int64  `json:"mida_bytes"`
	R2Key     string `json:"r2_key"`
	URL       string `json:"url"`
}

type AcademiaChecklistItem struct {
	ID   string `json:"id"`
	Text string `json:"text"`
}

type UpdateAcademiaChecklistRequest struct {
	Completats []string `json:"completats"`
}

type AcademiaVideo struct {
	ID              string    `json:"id"`
	LlicoID         string    `json:"llico_id"`
	Titol           string    `json:"titol"`
	R2Key           string    `json:"r2_key"`
	FallbackURL     string    `json:"fallback_url,omitempty"`
	StreamURL       string    `json:"stream_url,omitempty"`
	ContentType     string    `json:"content_type"`
	MidaBytes       int64     `json:"mida_bytes"`
	DuradaSegons    int       `json:"durada_segons"`
	Ordre           int       `json:"ordre"`
	MeuUltimSegon   int       `json:"meu_ultim_segon"`
	MeuPercentatge  int       `json:"meu_percentatge"`
	MeuCompletat    bool      `json:"meu_completat"`
	CreatedAt       time.Time `json:"created_at"`
}

type UpsertAcademiaVideoInput struct {
	ID           string `json:"id,omitempty"`
	Titol        string `json:"titol"`
	R2Key        string `json:"r2_key"`
	FallbackURL  string `json:"fallback_url"`
	ContentType  string `json:"content_type"`
	MidaBytes    int64  `json:"mida_bytes"`
	DuradaSegons int    `json:"durada_segons"`
	Ordre        int    `json:"ordre"`
}

type AcademiaLlico struct {
	ID                   string                 `json:"id"`
	Titol                string                 `json:"titol"`
	Descripcio           string                 `json:"descripcio"`
	CategoriaID          *string                `json:"categoria_id"`
	CategoriaNom         string                 `json:"categoria_nom"`
	Tags                 []string               `json:"tags"`
	Ordre                int                    `json:"ordre"`
	Publicada            bool                   `json:"publicada"`
	EsPublica            bool                   `json:"es_publica"`
	MagicToken           string                 `json:"magic_token,omitempty"`
	PortadaR2Key         string                 `json:"portada_r2_key"`
	PortadaURL           string                 `json:"portada_url"`
	Imatges              []AcademiaImatgeItem    `json:"imatges"`
	Documents            []AcademiaDocumentItem  `json:"documents"`
	Checklist            []AcademiaChecklistItem `json:"checklist"`
	FormID               *string                 `json:"form_id"`
	FormTitol            *string                 `json:"form_titol,omitempty"`
	AutorID              *string                 `json:"autor_id"`
	AutorNom             *string                 `json:"autor_nom,omitempty"`
	Videos               []AcademiaVideo         `json:"videos"`
	VideosCount          int                     `json:"videos_count"`
	MeuVista             bool                    `json:"meu_vista"`
	MeuCompletada        bool                    `json:"meu_completada"`
	MeuChecklistCompletats []string              `json:"meu_checklist_completats"`
	MeuPercentatge       int                    `json:"meu_percentatge"`
	TotalVisitesInternes int                    `json:"total_visites_internes"`
	TotalVisitesExternes int                    `json:"total_visites_externes"`
	CreatedAt            time.Time              `json:"created_at"`
	UpdatedAt            time.Time              `json:"updated_at"`
}

type UpsertAcademiaLlicoRequest struct {
	Titol            string                     `json:"titol" binding:"required"`
	Descripcio       string                     `json:"descripcio"`
	CategoriaID      *string                    `json:"categoria_id"`
	NovaCategoriaNom string                     `json:"nova_categoria_nom"`
	Tags             []string                   `json:"tags"`
	Ordre            int                        `json:"ordre"`
	Publicada        bool                       `json:"publicada"`
	EsPublica        bool                       `json:"es_publica"`
	PortadaR2Key     string                     `json:"portada_r2_key"`
	PortadaURL       string                     `json:"portada_url"`
	Imatges          []AcademiaImatgeItem       `json:"imatges"`
	Documents        []AcademiaDocumentItem     `json:"documents"`
	Checklist        []AcademiaChecklistItem    `json:"checklist"`
	FormID           *string                    `json:"form_id"`
	Videos           []UpsertAcademiaVideoInput `json:"videos"`
}

type AcademiaPublicMagicResponse struct {
	RequereixRegistre bool           `json:"requereix_registre"`
	LlicoID           string         `json:"llico_id"`
	Titol             string         `json:"titol"`
	CategoriaNom      string         `json:"categoria_nom"`
	Tags              []string       `json:"tags"`
	PortadaURL        string         `json:"portada_url"`
	LlicoDesbloquejada *AcademiaLlico `json:"llico_desbloquejada,omitempty"`
}

type AcademiaUnlockPublicRequest struct {
	Nom   string `json:"nom" binding:"required"`
	Email string `json:"email" binding:"required"`
}

type AcademiaVideoProgressRequest struct {
	UltimSegon    int    `json:"ultim_segon"`
	DuradaSegons  int    `json:"durada_segons"`
	VisitantNom   string `json:"visitant_nom"`
	VisitantEmail string `json:"visitant_email"`
}

type MarkAcademiaLlicoCompletadaRequest struct {
	Completada *bool `json:"completada"`
}

type AcademiaVideoStatCell struct {
	Percentatge int  `json:"percentatge"`
	Completat   bool `json:"completat"`
	MaxSegons   int  `json:"max_segons"`
}

type AcademiaViewerAnalyticsRow struct {
	UsuariID        *string                          `json:"usuari_id,omitempty"`
	Nom             string                           `json:"nom"`
	Email           string                           `json:"email"`
	Rol             string                           `json:"rol,omitempty"`
	Origen          string                           `json:"origen"`
	NumObertures    int                              `json:"num_obertures"`
	PrimeraVisitaAt time.Time                        `json:"primera_visita_at"`
	UltimaVisitaAt  time.Time                        `json:"ultima_visita_at"`
	ProgresPerVideo     map[string]AcademiaVideoStatCell `json:"progres_per_video"`
	ChecklistCompletats []string                         `json:"checklist_completats"`
	MitjanaPct          int                              `json:"mitjana_pct"`
}

type AcademiaPendingTraineeRow struct {
	UsuariID      string `json:"usuari_id"`
	Nom           string `json:"nom"`
	Email         string `json:"email"`
	EntrenadorNom string `json:"entrenador_nom"`
}

type AcademiaLlicoAnaliticaResponse struct {
	LlicoID             string                       `json:"llico_id"`
	Titol               string                       `json:"titol"`
	TotalTraineesActius int                          `json:"total_trainees_actius"`
	TraineesVistos      int                          `json:"trainees_vistos"`
	TraineesCompletats  int                          `json:"trainees_completats"`
	TraineesPendents    int                          `json:"trainees_pendents"`
	VisitantsMagicLink  int                          `json:"visitants_magic_link"`
	Videos              []AcademiaVideo              `json:"videos"`
	Checklist           []AcademiaChecklistItem      `json:"checklist"`
	VistosInterns       []AcademiaViewerAnalyticsRow `json:"vistos_interns"`
	PendentsInterns      []AcademiaPendingTraineeRow  `json:"pendents_interns"`
	VisitantsExterns     []AcademiaViewerAnalyticsRow `json:"visitants_externs"`
}
