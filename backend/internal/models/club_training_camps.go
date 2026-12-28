package models

import "time"

type ClubTrainingCampNivell struct {
	ID               string  `json:"id"`
	TrainingCampID   string  `json:"training_camp_id"`
	Nom              string  `json:"nom"`
	Descripcio       string  `json:"descripcio"`
	ColorHex         string  `json:"color_hex"`
	DistanciaKm      float64 `json:"distancia_km"`
	DesnivellPositiu int     `json:"desnivell_positiu"`
	GpxR2Key         string  `json:"gpx_r2_key"`
	GpxURL           string  `json:"gpx_url"`
	EnllacExtern     string  `json:"enllac_extern"`
	Ordre            int     `json:"ordre"`
	TotalInscrits    int     `json:"total_inscrits"`
}

type ClubTrainingCampEntrenador struct {
	ID             string  `json:"id"`
	TrainingCampID string  `json:"training_camp_id"`
	EntrenadorID   string  `json:"entrenador_id"`
	EntrenadorNom  string  `json:"entrenador_nom"`
	Percentatge    float64 `json:"percentatge"`
}

type ClubTrainingCamp struct {
	ID                 string                       `json:"id"`
	Titol              string                       `json:"titol"`
	Descripcio         string                       `json:"descripcio"`
	Esport             string                       `json:"esport"`
	DataInici          string                       `json:"data_inici"` // YYYY-MM-DD
	DataFi             string                       `json:"data_fi"`    // YYYY-MM-DD
	Ubicacio           string                       `json:"ubicacio"`
	GoogleMapsURL      string                       `json:"google_maps_url"`
	LimitPlaces        *int                         `json:"limit_places"`
	Estat              string                       `json:"estat"`
	PublicToken        string                       `json:"public_token"`
	PortadaR2Key       string                       `json:"portada_r2_key"`
	PortadaURL         string                       `json:"portada_url"`
	ArticleID          *string                      `json:"article_id"`
	ArticleNom         string                       `json:"article_nom,omitempty"`
	UnitatNegociID     *string                      `json:"unitat_negoci_id"`
	UnitatNegociNom    string                       `json:"unitat_negoci_nom,omitempty"`
	PreuBase           float64                      `json:"preu_base"`
	PreuFinal          float64                      `json:"preu_final"`
	IvaPercentatge     float64                      `json:"iva_percentatge"`
	FormID             *string                      `json:"form_id"`
	CreatPer           *string                      `json:"creat_per,omitempty"`
	Nivells            []ClubTrainingCampNivell     `json:"nivells"`
	Entrenadors        []ClubTrainingCampEntrenador `json:"entrenadors"`
	TotalInscrits      int                          `json:"total_inscrits"`
	InscritsInterns    int                          `json:"inscrits_interns"`
	InscritsExterns    int                          `json:"inscrits_externs"`
	TotalFotos         int                          `json:"total_fotos"`
	PlacesCotxeLliures int                          `json:"places_cotxe_lliures"`
	PendentsCotxeCount int                          `json:"pendents_cotxe_count"`
	MeuInscrit         bool                         `json:"meu_inscrit"`
	CreatedAt          time.Time                    `json:"created_at"`
	UpdatedAt          time.Time                    `json:"updated_at"`
}

type ClubTrainingCampParticipantPublic struct {
	NomCurt   string  `json:"nom_curt"`
	Tipus     string  `json:"tipus"`
	NivellID  *string `json:"nivell_id"`
	NivellNom string  `json:"nivell_nom"`
	Poblacio  string  `json:"poblacio"`
}

type ClubTrainingCampInscripcio struct {
	ID             string            `json:"id"`
	TrainingCampID string            `json:"training_camp_id"`
	Tipus          string            `json:"tipus"`
	UsuariID       *string           `json:"usuari_id,omitempty"`
	ExternID       *string           `json:"extern_id,omitempty"`
	Nom            string            `json:"nom"`
	Cognoms        string            `json:"cognoms"`
	Email          string            `json:"email"`
	Telefon        string            `json:"telefon"`
	Poblacio       string            `json:"poblacio"`
	NivellID       *string           `json:"nivell_id"`
	NivellNom      string            `json:"nivell_nom"`
	FormResponseID *string           `json:"form_response_id,omitempty"`
	FacturaVendaID *string           `json:"factura_venda_id,omitempty"`
	ManageToken    string            `json:"manage_token,omitempty"`
	Estat          string            `json:"estat"`
	Respostes      map[string]string `json:"respostes,omitempty"`
	CreatedAt      time.Time         `json:"created_at"`
	UpdatedAt      time.Time         `json:"updated_at"`
}

type ClubTrainingCampFoto struct {
	ID               string    `json:"id"`
	TrainingCampID   string    `json:"training_camp_id"`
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

type ClubTrainingCampDetailResponse struct {
	Camp           ClubTrainingCamp                    `json:"camp"`
	Participants   []ClubTrainingCampParticipantPublic `json:"participants"`
	FormQuestions  []FormQuestion                      `json:"form_questions"`
	MevaInscripcio *ClubTrainingCampInscripcio         `json:"meva_inscripcio,omitempty"`
	Fotos          []ClubTrainingCampFoto              `json:"fotos"`
}

// ============================================================
// Requests Training Camps
// ============================================================

type UpsertClubCampNivellInput struct {
	ID               string  `json:"id"`
	Nom              string  `json:"nom" binding:"required"`
	Descripcio       string  `json:"descripcio"`
	ColorHex         string  `json:"color_hex"`
	DistanciaKm      float64 `json:"distancia_km"`
	DesnivellPositiu int     `json:"desnivell_positiu"`
	GpxR2Key         string  `json:"gpx_r2_key"`
	GpxURL           string  `json:"gpx_url"`
	EnllacExtern     string  `json:"enllac_extern"`
	Ordre            int     `json:"ordre"`
}

type UpsertClubCampEntrenadorInput struct {
	EntrenadorID string  `json:"entrenador_id" binding:"required"`
	Percentatge  float64 `json:"percentatge" binding:"required"`
}

type UpsertClubTrainingCampRequest struct {
	Titol          string                          `json:"titol" binding:"required"`
	Descripcio     string                          `json:"descripcio"`
	Esport         string                          `json:"esport"`
	DataInici      string                          `json:"data_inici" binding:"required"`
	DataFi         string                          `json:"data_fi" binding:"required"`
	Ubicacio       string                          `json:"ubicacio"`
	GoogleMapsURL  string                          `json:"google_maps_url"`
	LimitPlaces    *int                            `json:"limit_places"`
	Estat          string                          `json:"estat" binding:"required"`
	PortadaR2Key   string                          `json:"portada_r2_key"`
	PortadaURL     string                          `json:"portada_url"`
	ArticleID      *string                         `json:"article_id"`
	UnitatNegociID *string                         `json:"unitat_negoci_id"`
	PreuBase       float64                         `json:"preu_base"`
	PreuFinal      float64                         `json:"preu_final"`
	IvaPercentatge *float64                        `json:"iva_percentatge"`
	Nivells        []UpsertClubCampNivellInput     `json:"nivells"`
	Entrenadors    []UpsertClubCampEntrenadorInput `json:"entrenadors"`
}

type InscriureCampInternRequest struct {
	NivellID  *string           `json:"nivell_id"`
	Poblacio  string            `json:"poblacio"`
	Respostes map[string]string `json:"respostes"`
}

type InscriureCampExternRequest struct {
	Nom           string            `json:"nom" binding:"required"`
	Cognoms       string            `json:"cognoms"`
	Email         string            `json:"email" binding:"required"`
	Telefon       string            `json:"telefon" binding:"required"`
	Poblacio      string            `json:"poblacio" binding:"required"`
	AcceptaEmails bool              `json:"accepta_emails"`
	NivellID      *string           `json:"nivell_id"`
	Respostes     map[string]string `json:"respostes"`
	ManageToken   string            `json:"manage_token"`
}

type CancelCampExternRequest struct {
	ManageToken string `json:"manage_token" binding:"required"`
}

type FacturarCampInscripcioRequest struct {
	EmetreDirecte bool     `json:"emetre_directe"`
	BaseImposable *float64 `json:"base_imposable"`
	ImportTotal   *float64 `json:"import_total"`
}

type CreateCampCompraRequest struct {
	ProveidorID         string   `json:"proveidor_id" binding:"required"`
	NumFacturaProveidor string   `json:"num_factura_proveidor" binding:"required"`
	Concepte            string   `json:"concepte" binding:"required"`
	BaseImposable       float64  `json:"base_imposable"`
	ImportAmbIva        *float64 `json:"import_amb_iva"`
	IvaPercentatge      float64  `json:"iva_percentatge"`
	IrpfPercentatge     float64 `json:"irpf_percentatge"`
	DataEmissio         string  `json:"data_emissio" binding:"required"`
	DataVenciment       string  `json:"data_venciment"`
	EstatPagament       string  `json:"estat_pagament"`
	Notes               string  `json:"notes"`
}

// ============================================================
// Estudi Econòmic i Liquidació Entrenadors per Camp
// ============================================================

type ClubCampAnswerItem struct {
	QuestionID string `json:"question_id"`
	Pregunta   string `json:"pregunta"`
	Valor      string `json:"valor"`
}

type ClubCampInscripcioEstudi struct {
	InscripcioID   string               `json:"inscripcio_id"`
	Tipus          string               `json:"tipus"`
	UsuariID       *string              `json:"usuari_id,omitempty"`
	NomComplet     string               `json:"nom_complet"`
	Email          string               `json:"email"`
	Telefon        string               `json:"telefon"`
	Poblacio       string               `json:"poblacio"`
	NivellNom      string               `json:"nivell_nom"`
	FormResponseID *string              `json:"form_response_id,omitempty"`
	Respostes      []ClubCampAnswerItem `json:"respostes"`
	FacturaID      *string              `json:"factura_id,omitempty"`
	NumeroFactura  string               `json:"numero_factura,omitempty"`
	EstatDocument  string               `json:"estat_document,omitempty"`
	EstatCobrament string               `json:"estat_cobrament,omitempty"`
	ImportBase     float64              `json:"import_base"`
	ImportTotal    float64              `json:"import_total"`
	ImportCobrat   float64              `json:"import_cobrat"`
	CreatedAt      time.Time            `json:"created_at"`
}

type ClubCampFacturaVendaItem struct {
	ID             string  `json:"id"`
	NumeroComplet  string  `json:"numero_complet"`
	ClientNom      string  `json:"client_nom"`
	Concepte       string  `json:"concepte"`
	BaseImposable  float64 `json:"base_imposable"`
	TotalFactura   float64 `json:"total_factura"`
	ImportCobrat   float64 `json:"import_cobrat"`
	EstatDocument  string  `json:"estat_document"`
	EstatCobrament string  `json:"estat_cobrament"`
	DataEmissio    string  `json:"data_emissio"`
}

type ClubCampFacturaCompraItem struct {
	ID                  string  `json:"id"`
	NumFacturaProveidor string  `json:"num_factura_proveidor"`
	ProveidorNom        string  `json:"proveidor_nom"`
	Concepte            string  `json:"concepte"`
	BaseImposable       float64 `json:"base_imposable"`
	TotalPagar          float64 `json:"total_pagar"`
	EstatPagament       string  `json:"estat_pagament"`
	DataEmissio         string  `json:"data_emissio"`
}

type ClubCampCoachSettlementRow struct {
	EntrenadorID     string  `json:"entrenador_id"`
	EntrenadorNom    string  `json:"entrenador_nom"`
	Percentatge      float64 `json:"percentatge"`
	VendesBase       float64 `json:"vendes_base"`
	CobratBase       float64 `json:"cobrat_base"`
	CompresBase      float64 `json:"compres_base"`
	LiquidacioVenut  float64 `json:"liquidacio_venut"`
	LiquidacioCobrat float64 `json:"liquidacio_cobrat"`
}

type ClubCampResumEconomic struct {
	TotalInscrits           int     `json:"total_inscrits"`
	InscritsInterns         int     `json:"inscrits_interns"`
	InscritsExterns         int     `json:"inscrits_externs"`
	InscritsFacturats       int     `json:"inscrits_facturats"`
	InscritsPagats          int     `json:"inscrits_pagats"`
	TotalVendesBase         float64 `json:"total_vendes_base"`
	TotalVendesTotal        float64 `json:"total_vendes_total"`
	TotalCobratTotal        float64 `json:"total_cobrat_total"`
	TotalCobratBase         float64 `json:"total_cobrat_base"`
	TotalPendentCobrarTotal float64 `json:"total_pendent_cobrar_total"`
	TotalCompresBase        float64 `json:"total_compres_base"`
	TotalCompresTotal       float64 `json:"total_compres_total"`
	BeneficiNetBase         float64 `json:"benefici_net_base"`
	BeneficiNetCobratBase   float64 `json:"benefici_net_cobrat_base"`
}

type ClubTrainingCampEstudiResponse struct {
	Camp        ClubTrainingCamp             `json:"camp"`
	Resum       ClubCampResumEconomic        `json:"resum"`
	Inscrits    []ClubCampInscripcioEstudi   `json:"inscrits"`
	Factures    []ClubCampFacturaVendaItem   `json:"factures"`
	Compres     []ClubCampFacturaCompraItem  `json:"compres"`
	Entrenadors []ClubCampCoachSettlementRow `json:"entrenadors"`
}
