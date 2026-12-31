package models

import (
	"encoding/json"
	"time"
)

// ============================================================
// Mòdul Administració i Finances (Veri*factu Ready)
// ============================================================

type FinConfiguracioEmpresa struct {
	ID                     int       `json:"id"`
	RaoSocial              string    `json:"rao_social"`
	NomComercial           string    `json:"nom_comercial"`
	NifCif                 string    `json:"nif_cif"`
	Adreca                 string    `json:"adreca"`
	CP                     string    `json:"cp"`
	Poblacio               string    `json:"poblacio"`
	Provincia              string    `json:"provincia"`
	Pais                   string    `json:"pais"`
	EmailAdministracio     string    `json:"email_administracio"`
	Telefon                string    `json:"telefon"`
	IbanPrincipal          string    `json:"iban_principal"`
	LogoURL                string    `json:"logo_url"`
	PeuLegal               string    `json:"peu_legal"`
	IvaDefecte             float64   `json:"iva_defecte"`
	IrpfDefecteVendes      float64   `json:"irpf_defecte_vendes"`
	IrpfDefecteCompres     float64   `json:"irpf_defecte_compres"`
	SaldoInicial           float64   `json:"saldo_inicial"`
	DataTallSaldo          string    `json:"data_tall_saldo"` // YYYY-MM-DD
	DiaLimitPagament       int       `json:"dia_limit_pagament"`
	AvisosImpagamentActius bool      `json:"avisos_impagament_actius"`
	UpdatedAt              time.Time `json:"updated_at"`
}

type FinImpost struct {
	ID            string    `json:"id"`
	Nom           string    `json:"nom"`
	Tipus         string    `json:"tipus"` // 'iva' | 'irpf'
	Percentatge   float64   `json:"percentatge"`
	CausaExempcio string    `json:"causa_exempcio"`
	PerDefecte    bool      `json:"per_defecte"`
	Actiu         bool      `json:"actiu"`
	CreatedAt     time.Time `json:"created_at"`
}

type UpsertFinImpostRequest struct {
	Nom           string  `json:"nom" binding:"required"`
	Tipus         string  `json:"tipus" binding:"required,oneof=iva irpf"`
	Percentatge   float64 `json:"percentatge"`
	CausaExempcio string  `json:"causa_exempcio"`
	PerDefecte    bool    `json:"per_defecte"`
	Actiu         bool    `json:"actiu"`
}

type FinSerie struct {
	ID            string    `json:"id"`
	Codi          string    `json:"codi"`
	Descripcio    string    `json:"descripcio"`
	Tipus         string    `json:"tipus"` // 'ordinaria' | 'rectificativa'
	AnyFiscal     int       `json:"any_fiscal"`
	Prefix        string    `json:"prefix"`
	UltimNumero   int       `json:"ultim_numero"`
	Activa        bool      `json:"activa"`
	SerieOrigenID *string   `json:"serie_origen_id,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
}

type FinSeriesRolloverResult struct {
	TargetYear             int        `json:"target_year"`
	SourceYear             int        `json:"source_year"`
	SeriesCreades          []FinSerie `json:"series_creades"`
	SeriesExistents        int        `json:"series_existents"`
	UnitatsActualitzades   int        `json:"unitats_actualitzades"`
	SeriesAnteriorsObertes int        `json:"series_anteriors_obertes"`
}

type UpsertFinSerieRequest struct {
	Codi       string `json:"codi" binding:"required"`
	Descripcio string `json:"descripcio"`
	Tipus      string `json:"tipus" binding:"required,oneof=ordinaria rectificativa"`
	AnyFiscal  int    `json:"any_fiscal" binding:"required"`
	Prefix     string `json:"prefix" binding:"required"`
	Activa     bool   `json:"activa"`
}

type FinUnitatNegoci struct {
	ID             string    `json:"id"`
	Codi           string    `json:"codi"`
	Nom            string    `json:"nom"`
	Descripcio     string    `json:"descripcio"`
	SerieDefecteID *string   `json:"serie_defecte_id"`
	SerieCodi      *string   `json:"serie_codi,omitempty"`
	Comissionable  bool      `json:"comissionable"`
	Activa         bool      `json:"activa"`
	Ordre          int       `json:"ordre"`
	CreatedAt      time.Time `json:"created_at"`
}

type UpsertFinUnitatNegociRequest struct {
	Codi           string  `json:"codi" binding:"required"`
	Nom            string  `json:"nom" binding:"required"`
	Descripcio     string  `json:"descripcio"`
	SerieDefecteID *string `json:"serie_defecte_id"`
	Comissionable  bool    `json:"comissionable"`
	Activa         bool    `json:"activa"`
	Ordre          int     `json:"ordre"`
}

type FinClient struct {
	ID            string    `json:"id"`
	UsuariID      *string   `json:"usuari_id"`
	UsuariNom     *string   `json:"usuari_nom,omitempty"`
	NomFiscal     string    `json:"nom_fiscal"`
	TipusIDFiscal string    `json:"tipus_id_fiscal"` // NIF, NIE, CIF, Passaport, Altre
	NifCif        string    `json:"nif_cif"`
	Adreca        string    `json:"adreca"`
	CP            string    `json:"cp"`
	Poblacio      string    `json:"poblacio"`
	Provincia     string    `json:"provincia"`
	Pais          string    `json:"pais"`
	Email         string    `json:"email"`
	Telefon       string    `json:"telefon"`
	Notes         string    `json:"notes"`
	Actiu         bool      `json:"actiu"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type UpsertFinClientRequest struct {
	UsuariID      *string `json:"usuari_id"`
	NomFiscal     string  `json:"nom_fiscal" binding:"required"`
	TipusIDFiscal string  `json:"tipus_id_fiscal"`
	NifCif        string  `json:"nif_cif"`
	Adreca        string  `json:"adreca"`
	CP            string  `json:"cp"`
	Poblacio      string  `json:"poblacio"`
	Provincia     string  `json:"provincia"`
	Pais          string  `json:"pais"`
	Email         string  `json:"email"`
	Telefon       string  `json:"telefon"`
	Notes         string  `json:"notes"`
	Actiu         bool    `json:"actiu"`
}

type FinProveidor struct {
	ID                    string    `json:"id"`
	NomFiscal             string    `json:"nom_fiscal"`
	NifCif                string    `json:"nif_cif"`
	Adreca                string    `json:"adreca"`
	CP                    string    `json:"cp"`
	Poblacio              string    `json:"poblacio"`
	Provincia             string    `json:"provincia"`
	Pais                  string    `json:"pais"`
	Iban                  string    `json:"iban"`
	Email                 string    `json:"email"`
	Telefon               string    `json:"telefon"`
	IvaDefecte            float64   `json:"iva_defecte"`
	IrpfDefecte           float64   `json:"irpf_defecte"`
	UnitatNegociDefecteID *string   `json:"unitat_negoci_defecte_id"`
	EntrenadorDefecteID   *string   `json:"entrenador_defecte_id"`
	UnitatNegociNom       *string   `json:"unitat_negoci_nom,omitempty"`
	EntrenadorNom         *string   `json:"entrenador_nom,omitempty"`
	Notes                 string    `json:"notes"`
	Actiu                 bool      `json:"actiu"`
	CreatedAt             time.Time `json:"created_at"`
	UpdatedAt             time.Time `json:"updated_at"`
}

type UpsertFinProveidorRequest struct {
	NomFiscal             string  `json:"nom_fiscal" binding:"required"`
	NifCif                string  `json:"nif_cif"`
	Adreca                string  `json:"adreca"`
	CP                    string  `json:"cp"`
	Poblacio              string  `json:"poblacio"`
	Provincia             string  `json:"provincia"`
	Pais                  string  `json:"pais"`
	Iban                  string  `json:"iban"`
	Email                 string  `json:"email"`
	Telefon               string  `json:"telefon"`
	IvaDefecte            float64 `json:"iva_defecte"`
	IrpfDefecte           float64 `json:"irpf_defecte"`
	UnitatNegociDefecteID *string `json:"unitat_negoci_defecte_id"`
	EntrenadorDefecteID   *string `json:"entrenador_defecte_id"`
	Notes                 string  `json:"notes"`
	Actiu                 bool    `json:"actiu"`
}

type FinArticle struct {
	ID                string    `json:"id"`
	Codi              string    `json:"codi"`
	Nom               string    `json:"nom"`
	Descripcio        string    `json:"descripcio"`
	Tipus             string    `json:"tipus"`     // venda | compra | ambdos
	Categoria         string    `json:"categoria"` // entrenament_recurrent, training_camp, puntual, etc.
	EsRecurrent       bool      `json:"es_recurrent"`
	PeriodicitatMesos *int      `json:"periodicitat_mesos,omitempty"` // 1, 3, 6, 12
	UnitatNegociID    string    `json:"unitat_negoci_id"`
	UnitatNegociNom   string    `json:"unitat_negoci_nom,omitempty"`
	PreuBase          float64   `json:"preu_base"`
	PreuFinal         float64   `json:"preu_final"`
	IvaPercentatge    float64   `json:"iva_percentatge"`
	IrpfPercentatge   float64   `json:"irpf_percentatge"`
	CausaExempcio     string    `json:"causa_exempcio"`
	Comissionable     bool      `json:"comissionable"`
	Actiu             bool      `json:"actiu"`
	CreatedAt         time.Time `json:"created_at"`
	UpdatedAt         time.Time `json:"updated_at"`
}

type UpsertFinArticleRequest struct {
	Codi              string  `json:"codi"`
	Nom               string  `json:"nom" binding:"required"`
	Descripcio        string  `json:"descripcio"`
	Tipus             string  `json:"tipus"`
	Categoria         string  `json:"categoria"`
	EsRecurrent       bool    `json:"es_recurrent"`
	PeriodicitatMesos *int    `json:"periodicitat_mesos"`
	UnitatNegociID    string  `json:"unitat_negoci_id" binding:"required"`
	PreuBase          float64 `json:"preu_base"`
	PreuFinal         float64 `json:"preu_final"`
	IvaPercentatge    float64 `json:"iva_percentatge"`
	IrpfPercentatge   float64 `json:"irpf_percentatge"`
	CausaExempcio     string  `json:"causa_exempcio"`
	Comissionable     bool    `json:"comissionable"`
	Actiu             bool    `json:"actiu"`
}

type FinSubscripcio struct {
	ID                    string    `json:"id"`
	ClientID              string    `json:"client_id"`
	ClientNom             string    `json:"client_nom,omitempty"`
	ArticleID             string    `json:"article_id"`
	ArticleNom            string    `json:"article_nom,omitempty"`
	UnitatNegociID        string    `json:"unitat_negoci_id"`
	UnitatNegociNom       string    `json:"unitat_negoci_nom,omitempty"`
	EntrenadorID          *string   `json:"entrenador_id"`
	EntrenadorNom         *string   `json:"entrenador_nom,omitempty"`
	PeriodicitatMesos     int       `json:"periodicitat_mesos"` // 1, 3, 6, 12
	ConceptePersonalitzat string    `json:"concepte_personalitzat"`
	BaseImposable         float64   `json:"base_imposable"`
	IvaPercentatge        float64   `json:"iva_percentatge"`
	IrpfPercentatge       float64   `json:"irpf_percentatge"`
	DiesVenciment         int       `json:"dies_venciment"`
	DataInici             string    `json:"data_inici"`
	ProperaDataFacturacio string    `json:"propera_data_facturacio"`
	DataFi                *string   `json:"data_fi"`
	Activa                bool      `json:"activa"`
	CreatedAt             time.Time `json:"created_at"`
}

type UpsertFinSubscripcioRequest struct {
	ClientID              string  `json:"client_id" binding:"required"`
	ArticleID             string  `json:"article_id"`
	UnitatNegociID        string  `json:"unitat_negoci_id"`
	EntrenadorID          *string `json:"entrenador_id"`
	PeriodicitatMesos     int     `json:"periodicitat_mesos" binding:"required,oneof=1 3 6 12"`
	ConceptePersonalitzat string  `json:"concepte_personalitzat"`
	BaseImposable         float64 `json:"base_imposable"`
	IvaPercentatge        float64 `json:"iva_percentatge"`
	IrpfPercentatge       float64 `json:"irpf_percentatge"`
	DiesVenciment         int     `json:"dies_venciment"`
	DataInici             string  `json:"data_inici" binding:"required"`
	ProperaDataFacturacio string  `json:"propera_data_facturacio" binding:"required"`
	DataFi                *string `json:"data_fi"`
	Activa                bool    `json:"activa"`
}

type FinPlaCampFita struct {
	ID              string  `json:"id"`
	PlaCampID       string  `json:"pla_camp_id"`
	Ordre           int     `json:"ordre"`
	ConcepteFita    string  `json:"concepte_fita"`
	DataPrevista    string  `json:"data_prevista"`
	BaseImposable   float64 `json:"base_imposable"`
	IvaPercentatge  float64 `json:"iva_percentatge"`
	IrpfPercentatge float64 `json:"irpf_percentatge"`
	FacturaID       *string `json:"factura_id"`
	FacturaNumero   *string `json:"factura_numero,omitempty"`
	FacturaEstat    *string `json:"factura_estat,omitempty"`
}

type FinPlaCamp struct {
	ID               string           `json:"id"`
	ClientID         string           `json:"client_id"`
	ClientNom        string           `json:"client_nom,omitempty"`
	ArticleID        *string          `json:"article_id"`
	ArticleNom       *string          `json:"article_nom,omitempty"`
	UnitatNegociID   string           `json:"unitat_negoci_id"`
	UnitatNegociNom  string           `json:"unitat_negoci_nom,omitempty"`
	EntrenadorID     *string          `json:"entrenador_id"`
	EntrenadorNom    *string          `json:"entrenador_nom,omitempty"`
	TitolCamp        string           `json:"titol_camp"`
	PeriodeCampInici string           `json:"periode_camp_inici"`
	PeriodeCampFi    string           `json:"periode_camp_fi"`
	TotalBasePactada float64          `json:"total_base_pactada"`
	IvaPercentatge   float64          `json:"iva_percentatge"`
	IrpfPercentatge  float64          `json:"irpf_percentatge"`
	Estat            string           `json:"estat"` // actiu, completat, cancelat
	Notes            string           `json:"notes"`
	Fites            []FinPlaCampFita `json:"fites"`
	CreatedAt        time.Time        `json:"created_at"`
}

type CreateFinPlaCampFitaInput struct {
	Ordre           int     `json:"ordre"`
	ConcepteFita    string  `json:"concepte_fita" binding:"required"`
	DataPrevista    string  `json:"data_prevista" binding:"required"`
	BaseImposable   float64 `json:"base_imposable"`
	IvaPercentatge  float64 `json:"iva_percentatge"`
	IrpfPercentatge float64 `json:"irpf_percentatge"`
}

type CreateFinPlaCampRequest struct {
	ClientID         string                      `json:"client_id" binding:"required"`
	ArticleID        *string                     `json:"article_id"`
	UnitatNegociID   string                      `json:"unitat_negoci_id" binding:"required"`
	EntrenadorID     *string                     `json:"entrenador_id"`
	TitolCamp        string                      `json:"titol_camp" binding:"required"`
	PeriodeCampInici string                      `json:"periode_camp_inici" binding:"required"`
	PeriodeCampFi    string                      `json:"periode_camp_fi" binding:"required"`
	TotalBasePactada float64                     `json:"total_base_pactada"`
	IvaPercentatge   float64                     `json:"iva_percentatge"`
	IrpfPercentatge  float64                     `json:"irpf_percentatge"`
	Notes            string                      `json:"notes"`
	Fites            []CreateFinPlaCampFitaInput `json:"fites" binding:"required,min=1"`
}

type FinFacturaVenda struct {
	ID                 string          `json:"id"`
	SerieID            *string         `json:"serie_id"`
	SerieCodi          *string         `json:"serie_codi,omitempty"`
	NumeroSeq          *int            `json:"numero_seq"`
	NumeroComplet      *string         `json:"numero_complet"`
	TipusFactura       string          `json:"tipus_factura"`  // F1 | R1
	EstatDocument      string          `json:"estat_document"` // esborrany | emesa
	ClientID           string          `json:"client_id"`
	ClientNom          string          `json:"client_nom,omitempty"`
	ClientNif          string          `json:"client_nif,omitempty"`
	SubscripcioID      *string         `json:"subscripcio_id"`
	FitaCampID         *string         `json:"fita_camp_id"`
	FacturaOrigenID    *string         `json:"factura_origen_id"`
	FacturaOrigenNum   *string         `json:"factura_origen_num,omitempty"`
	MotiuRectificacio  string          `json:"motiu_rectificacio"`
	EmissorSnapshot    json.RawMessage `json:"emissor_snapshot,omitempty"`
	ClientSnapshot     json.RawMessage `json:"client_snapshot,omitempty"`
	UnitatNegociID     string          `json:"unitat_negoci_id"`
	UnitatNegociNom    string          `json:"unitat_negoci_nom,omitempty"`
	EntrenadorID       *string         `json:"entrenador_id"`
	EntrenadorNom      *string         `json:"entrenador_nom,omitempty"`
	ArticleID          *string         `json:"article_id"`
	ArticleNom         *string         `json:"article_nom,omitempty"`
	Concepte           string          `json:"concepte"`
	DescripcioDetall   string          `json:"descripcio_detall"`
	BaseImposable      float64         `json:"base_imposable"`
	IvaPercentatge     float64         `json:"iva_percentatge"`
	CausaExempcio      string          `json:"causa_exempcio"`
	IvaImport          float64         `json:"iva_import"`
	IrpfPercentatge    float64         `json:"irpf_percentatge"`
	IrpfImport         float64         `json:"irpf_import"`
	TotalFactura       float64         `json:"total_factura"`
	ImportCobrat       float64         `json:"import_cobrat"`
	ImportPendent      float64         `json:"import_pendent"`
	DataEmissio        string          `json:"data_emissio"`
	DataVenciment      string          `json:"data_venciment"`
	PeriodeInici       string          `json:"periode_inici"`
	PeriodeFi          string          `json:"periode_fi"`
	EstatCobrament     string          `json:"estat_cobrament"` // pendent, parcial, pagada, impagada, compensada
	DataConciliacio    *string         `json:"data_conciliacio"`
	DataImpagament     *string         `json:"data_impagament"`
	MotiuImpagament    string          `json:"motiu_impagament"`
	NotesTresoreria    string          `json:"notes_tresoreria"`
	Liquidada          bool            `json:"liquidada"`
	LiquidacioID       *string         `json:"liquidacio_id,omitempty"`
	LiquidadaAt        *time.Time      `json:"liquidada_at,omitempty"`
	EmesaAt            *time.Time      `json:"emesa_at"`
	VerifactuEstat     string          `json:"verifactu_estat"`
	VerifactuHash      string          `json:"verifactu_hash"`
	VerifactuQRData    string          `json:"verifactu_qr_data"`
	TrainingCampID     *string         `json:"training_camp_id,omitempty"`
	TrainingCampTitol  string          `json:"training_camp_titol,omitempty"`
	CreatedAt          time.Time       `json:"created_at"`
}

type UpsertFinFacturaVendaRequest struct {
	SerieID          *string  `json:"serie_id"`
	ClientID         string   `json:"client_id" binding:"required"`
	UnitatNegociID   string   `json:"unitat_negoci_id" binding:"required"`
	EntrenadorID     *string  `json:"entrenador_id"`
	ArticleID        *string  `json:"article_id"`
	Concepte         string   `json:"concepte" binding:"required"`
	DescripcioDetall string   `json:"descripcio_detall"`
	BaseImposable    float64  `json:"base_imposable"`
	TotalPvp         *float64 `json:"total_pvp,omitempty"`
	IvaPercentatge   float64  `json:"iva_percentatge"`
	CausaExempcio    string   `json:"causa_exempcio"`
	IrpfPercentatge  float64  `json:"irpf_percentatge"`
	DataEmissio      string   `json:"data_emissio" binding:"required"`
	DataVenciment    string   `json:"data_venciment" binding:"required"`
	PeriodeInici     string   `json:"periode_inici" binding:"required"`
	PeriodeFi        string   `json:"periode_fi" binding:"required"`
	NotesTresoreria  string   `json:"notes_tresoreria"`
	EmetreDirecte    bool     `json:"emetre_directe"`
	TrainingCampID   *string  `json:"training_camp_id,omitempty"`
	AtletaQuotaID    *string  `json:"atleta_quota_id,omitempty"`
}

type FinFacturaCobrament struct {
	ID             string    `json:"id"`
	FacturaID      string    `json:"factura_id"`
	DataCobrament  string    `json:"data_cobrament"`
	Import         float64   `json:"import"`
	MetodePagament string    `json:"metode_pagament"`
	Notes          string    `json:"notes"`
	CreatedBy      *string   `json:"created_by,omitempty"`
	CreatedAt      time.Time `json:"created_at"`
}

type CreateFinFacturaCobramentRequest struct {
	DataCobrament  string  `json:"data_cobrament" binding:"required"`
	Import         float64 `json:"import" binding:"required,gt=0"`
	MetodePagament string  `json:"metode_pagament"`
	Notes          string  `json:"notes"`
}

type EmetreFacturaRequest struct {
	SerieID       *string `json:"serie_id"`
	DataEmissio   string  `json:"data_emissio"`
	DataVenciment string  `json:"data_venciment"`
}

type ConciliarDocumentRequest struct {
	DataConciliacio string `json:"data_conciliacio" binding:"required"` // YYYY-MM-DD
	Notes           string `json:"notes"`
}

type MarcarImpagatRequest struct {
	DataImpagament  string `json:"data_impagament"`
	MotiuImpagament string `json:"motiu_impagament"`
}

type CrearAbonamentRequest struct {
	SerieRectificativaID *string  `json:"serie_rectificativa_id"`
	MotiuRectificacio    string   `json:"motiu_rectificacio" binding:"required"`
	BaseAbonarPositiva   *float64 `json:"base_abonar_positiva"` // nil o <=0 => abonament total
	TotalAbonarPositiu   *float64 `json:"total_abonar_positiu,omitempty"`
	DataEmissio          string   `json:"data_emissio"`
	EmetreDirecte        bool     `json:"emetre_directe"`
}

type FinCompra struct {
	ID                  string    `json:"id"`
	ProveidorID         string    `json:"proveidor_id"`
	ProveidorNom        string    `json:"proveidor_nom,omitempty"`
	ProveidorNif        string    `json:"proveidor_nif,omitempty"`
	NumFacturaProveidor string    `json:"num_factura_proveidor"`
	UnitatNegociID      *string   `json:"unitat_negoci_id"`
	UnitatNegociNom     string    `json:"unitat_negoci_nom,omitempty"`
	EntrenadorID        *string   `json:"entrenador_id"`
	EntrenadorNom       *string   `json:"entrenador_nom,omitempty"`
	ArticleID           *string   `json:"article_id"`
	ArticleNom          *string   `json:"article_nom,omitempty"`
	Concepte            string    `json:"concepte"`
	BaseImposable       float64   `json:"base_imposable"`
	IvaPercentatge      float64   `json:"iva_percentatge"`
	IvaImport           float64   `json:"iva_import"`
	IrpfPercentatge     float64   `json:"irpf_percentatge"`
	IrpfImport          float64   `json:"irpf_import"`
	TotalPagar          float64   `json:"total_pagar"`
	DataEmissio         string    `json:"data_emissio"`
	DataVenciment       string    `json:"data_venciment"`
	PeriodeInici        string    `json:"periode_inici"`
	PeriodeFi           string    `json:"periode_fi"`
	EstatPagament       string    `json:"estat_pagament"` // pendent, pagada, impagada
	DataConciliacio     *string   `json:"data_conciliacio"`
	FitxerAdjuntPath    string    `json:"fitxer_adjunt_path"`
	Notes               string    `json:"notes"`
	TrainingCampID      *string   `json:"training_camp_id,omitempty"`
	TrainingCampTitol   string    `json:"training_camp_titol,omitempty"`
	CreatedAt           time.Time `json:"created_at"`
}

type UpsertFinCompraRequest struct {
	ProveidorID         string   `json:"proveidor_id" binding:"required"`
	NumFacturaProveidor string   `json:"num_factura_proveidor" binding:"required"`
	UnitatNegociID      *string  `json:"unitat_negoci_id"`
	EntrenadorID        *string  `json:"entrenador_id"`
	ArticleID           *string  `json:"article_id"`
	Concepte            string   `json:"concepte" binding:"required"`
	BaseImposable       float64  `json:"base_imposable"`
	PreuAmbIva          *float64 `json:"preu_amb_iva,omitempty"`
	IvaPercentatge      float64  `json:"iva_percentatge"`
	IrpfPercentatge     float64  `json:"irpf_percentatge"`
	DataEmissio         string   `json:"data_emissio" binding:"required"`
	DataVenciment       string   `json:"data_venciment" binding:"required"`
	PeriodeInici        string   `json:"periode_inici" binding:"required"`
	PeriodeFi           string   `json:"periode_fi" binding:"required"`
	EstatPagament       string   `json:"estat_pagament"`
	DataConciliacio     *string  `json:"data_conciliacio"`
	FitxerAdjuntPath    string   `json:"fitxer_adjunt_path"`
	Notes               string   `json:"notes"`
	TrainingCampID      *string  `json:"training_camp_id,omitempty"`
}

type FinDespesa struct {
	ID               string    `json:"id"`
	Categoria        string    `json:"categoria"` // nomina, seguretat_social, banc, impostos, dietes, altres, autonoms, etc.
	BeneficiariNom   string    `json:"beneficiari_nom"`
	Concepte         string    `json:"concepte"`
	UnitatNegociID   *string   `json:"unitat_negoci_id"`
	UnitatNegociNom  string    `json:"unitat_negoci_nom,omitempty"`
	EntrenadorID     *string   `json:"entrenador_id"`
	EntrenadorNom    *string   `json:"entrenador_nom,omitempty"`
	ImportTotal      float64   `json:"import_total"`
	EsRecurrent      bool      `json:"es_recurrent"`
	DiaMesGeneracio  int       `json:"dia_mes_generacio"`
	DataDevengo      string    `json:"data_devengo"`
	DataVenciment    string    `json:"data_venciment"`
	PeriodeInici     string    `json:"periode_inici"`
	PeriodeFi        string    `json:"periode_fi"`
	EstatPagament    string    `json:"estat_pagament"` // pendent, pagada
	DataConciliacio  *string   `json:"data_conciliacio"`
	FitxerAdjuntPath  string    `json:"fitxer_adjunt_path"`
	Notes             string    `json:"notes"`
	TrainingCampID    *string   `json:"training_camp_id,omitempty"`
	TrainingCampTitol string    `json:"training_camp_titol,omitempty"`
	CreatedAt         time.Time `json:"created_at"`
}

type UpsertFinDespesaRequest struct {
	Categoria        string  `json:"categoria" binding:"required"`
	BeneficiariNom   string  `json:"beneficiari_nom" binding:"required"`
	Concepte         string  `json:"concepte" binding:"required"`
	UnitatNegociID   *string `json:"unitat_negoci_id"`
	EntrenadorID     *string `json:"entrenador_id"`
	ImportTotal      float64 `json:"import_total"`
	EsRecurrent      bool    `json:"es_recurrent"`
	DiaMesGeneracio  int     `json:"dia_mes_generacio"`
	DataDevengo      string  `json:"data_devengo" binding:"required"`
	DataVenciment    string  `json:"data_venciment" binding:"required"`
	PeriodeInici     string  `json:"periode_inici" binding:"required"`
	PeriodeFi        string  `json:"periode_fi" binding:"required"`
	EstatPagament    string  `json:"estat_pagament"`
	DataConciliacio  *string `json:"data_conciliacio"`
	FitxerAdjuntPath string  `json:"fitxer_adjunt_path"`
	Notes            string  `json:"notes"`
	TrainingCampID   *string `json:"training_camp_id,omitempty"`
}

type FinRecurrentSortida struct {
	ID                string    `json:"id"`
	TipusDesti        string    `json:"tipus_desti"` // compra | despesa
	ProveidorID       *string   `json:"proveidor_id"`
	ProveidorNom      *string   `json:"proveidor_nom,omitempty"`
	CategoriaDespesa  string    `json:"categoria_despesa"`
	BeneficiariNom    string    `json:"beneficiari_nom"`
	Concepte          string    `json:"concepte"`
	UnitatNegociID    string    `json:"unitat_negoci_id"`
	UnitatNegociNom   string    `json:"unitat_negoci_nom,omitempty"`
	EntrenadorID      *string   `json:"entrenador_id"`
	EntrenadorNom     *string   `json:"entrenador_nom,omitempty"`
	PeriodicitatMesos int       `json:"periodicitat_mesos"`
	BaseOImport       float64   `json:"base_o_import"`
	IvaPercentatge    float64   `json:"iva_percentatge"`
	IrpfPercentatge   float64   `json:"irpf_percentatge"`
	DiesVenciment     int       `json:"dies_venciment"`
	ProperaData       string    `json:"propera_data"`
	DataFi            *string   `json:"data_fi"`
	Actiu             bool      `json:"actiu"`
	CreatedAt         time.Time `json:"created_at"`
}

type UpsertFinRecurrentSortidaRequest struct {
	TipusDesti        string  `json:"tipus_desti" binding:"required,oneof=compra despesa"`
	ProveidorID       *string `json:"proveidor_id"`
	CategoriaDespesa  string  `json:"categoria_despesa"`
	BeneficiariNom    string  `json:"beneficiari_nom"`
	Concepte          string  `json:"concepte" binding:"required"`
	UnitatNegociID    string  `json:"unitat_negoci_id" binding:"required"`
	EntrenadorID      *string `json:"entrenador_id"`
	PeriodicitatMesos int     `json:"periodicitat_mesos" binding:"required,oneof=1 3 6 12"`
	BaseOImport       float64 `json:"base_o_import"`
	IvaPercentatge    float64 `json:"iva_percentatge"`
	IrpfPercentatge   float64 `json:"irpf_percentatge"`
	DiesVenciment     int     `json:"dies_venciment"`
	ProperaData       string  `json:"propera_data" binding:"required"`
	DataFi            *string `json:"data_fi"`
	Actiu             bool    `json:"actiu"`
}

// ============================================================
// Informes Analítics (Vendes - Compres - Despeses) i Caixa
// ============================================================

type FinAnalyticalRow struct {
	GroupID        string  `json:"group_id"`
	GroupNom       string  `json:"group_nom"`
	SubGroupID     string  `json:"sub_group_id,omitempty"`
	SubGroupNom    string  `json:"sub_group_nom,omitempty"`
	VendesBase     float64 `json:"vendes_base"`
	CompresBase    float64 `json:"compres_base"`
	DespesesImport float64 `json:"despeses_import"`
	ResultatNet    float64 `json:"resultat_net"`
	MargePct       float64 `json:"marge_pct"`
}

type FinInformeResultatsResponse struct {
	DataInici        string             `json:"data_inici"`
	DataFi           string             `json:"data_fi"`
	Mode             string             `json:"mode"` // "emissio" | "prorratejat"
	TotalVendes      float64            `json:"total_vendes"`
	TotalCompres     float64            `json:"total_compres"`
	TotalDespeses    float64            `json:"total_despeses"`
	ResultatGlobal   float64            `json:"resultat_global"`
	MargeGlobalPct   float64            `json:"marge_global_pct"`
	IvaRepercutit    float64            `json:"iva_repercutit"`
	IvaSuportat      float64            `json:"iva_suportat"`
	IrpfRetingutComp float64            `json:"irpf_retingut_compres"`
	IrpfSuportatVend float64            `json:"irpf_suportat_vendes"`
	PerUnitatNegoci  []FinAnalyticalRow `json:"per_unitat_negoci"`
	PerEntrenador    []FinAnalyticalRow `json:"per_entrenador"`
	MatriuCreuada    []FinAnalyticalRow `json:"matriu_creuada"`
}

type FinCashflowItem struct {
	Data         string  `json:"data"`
	Tipus        string  `json:"tipus"`  // "entrada" | "sortida"
	Origen       string  `json:"origen"` // "factura_venda", "fita_camp", "subscripcio_proj", "compra", "despesa", "recurrent_proj", "liquidacio_iva_irpf"
	Concepte     string  `json:"concepte"`
	Tercer       string  `json:"tercer"`
	UnitatNegoci string  `json:"unitat_negoci"`
	ImportLiquid float64 `json:"import_liquid"`
	Endarrerit   bool    `json:"endarrerit"`
	ReferenciaID string  `json:"referencia_id,omitempty"`
}

type FinCashflowMonthBucket struct {
	Mes           string  `json:"mes"` // YYYY-MM
	SaldoInicial  float64 `json:"saldo_inicial"`
	Entrades      float64 `json:"entrades"`
	Sortides      float64 `json:"sortides"`
	FluxNet       float64 `json:"flux_net"`
	SaldoFinal    float64 `json:"saldo_final"`
}

type FinCashflowForecastResponse struct {
	DataTallSaldo          string                   `json:"data_tall_saldo"`
	SaldoInicialTall       float64                  `json:"saldo_inicial_tall"`
	CobramentsConciliats   float64                  `json:"cobraments_conciliats"`
	PagamentsConciliats    float64                  `json:"pagaments_conciliats"`
	SaldoActualConciliat   float64                  `json:"saldo_actual_conciliat"`
	HoritzoDies            int                      `json:"horitzo_dies"`
	InclouEndarrerits      bool                     `json:"inclou_endarrerits"`
	EndarreritsCobrar      float64                  `json:"endarrerits_cobrar"`
	EndarreritsPagar       float64                  `json:"endarrerits_pagar"`
	TotalImpagatsExclosos  float64                  `json:"total_impagats_exclosos"`
	SaldoFinalProjectat    float64                  `json:"saldo_final_projectat"`
	SaldoMinimProjectat    float64                  `json:"saldo_minim_projectat"`
	DataSaldoMinim         string                   `json:"data_saldo_minim"`
	EvolucioMensual        []FinCashflowMonthBucket `json:"evolucio_mensual"`
	MovimentsProjectats    []FinCashflowItem        `json:"moviments_projectats"`
}

// Model per a les quotes múltiples d'un atleta (1-a-N)
type AtletaQuotaItem struct {
	ID                string     `json:"id"`
	ArticleID         string     `json:"article_id"`
	ArticleNom        string     `json:"article_nom"`
	PreuBase          float64    `json:"preu_base"`
	IvaPercentatge    float64    `json:"iva_percentatge"`
	TotalPvp          float64    `json:"total_pvp"`
	PeriodicitatMesos *int       `json:"periodicitat_mesos,omitempty"`
	CentreCostID      *string    `json:"centre_cost_id,omitempty"`
	CentreCostNom     *string    `json:"centre_cost_nom,omitempty"`
	EntrenadorID      *string    `json:"entrenador_id,omitempty"`
	EntrenadorNom     *string    `json:"entrenador_nom,omitempty"`
	Pausat            bool       `json:"pausat"`
	PausatPer         *string    `json:"pausat_per,omitempty"`
	PausatData        *time.Time `json:"pausat_data,omitempty"`
	Ordre             int        `json:"ordre"`
}

type UpsertAtletaQuotaInput struct {
	ID           *string `json:"id,omitempty"`
	ArticleID    string  `json:"article_id"`
	EntrenadorID *string `json:"entrenador_id,omitempty"`
	Pausat       bool    `json:"pausat"`
}

// Model per a la configuració econòmica de l'atleta (Fase 1 + UNEs 1-a-N + Quotes 1-a-N)
type AtletaEconomicaRequest struct {
	ArticleQuotaID   *string                   `json:"article_quota_id"`
	Quotes           *[]UpsertAtletaQuotaInput `json:"quotes,omitempty"`
	FormaPagament    string                    `json:"forma_pagament"` // sepa_domiciliacio, transferencia, targeta, efectiu
	Iban             string                    `json:"iban"`
	PausatFacturacio bool                      `json:"pausat_facturacio"`
	PausatPer        *string                   `json:"-"`
	NomFiscal        *string                   `json:"nom_fiscal,omitempty"`
	TipusIDFiscal    *string                   `json:"tipus_id_fiscal,omitempty"`
	NifCif           *string                   `json:"nif_cif,omitempty"`
	Adreca           *string                   `json:"adreca,omitempty"`
	Poblacio         *string                   `json:"poblacio,omitempty"`
	Provincia        *string                   `json:"provincia,omitempty"`
	Pais             *string                   `json:"pais,omitempty"`
	Cp               *string                   `json:"cp,omitempty"`
	Telefon          *string                   `json:"telefon,omitempty"`
	UnitatNegociIDs  []string                  `json:"unitat_negoci_ids,omitempty"`
}

type AtletaEconomicaResponse struct {
	UsuariID                 string            `json:"usuari_id"`
	Nom                      string            `json:"nom"`
	Cognoms                  string            `json:"cognoms"`
	Email                    string            `json:"email"`
	NomFiscal                string            `json:"nom_fiscal"`
	TipusIDFiscal            string            `json:"tipus_id_fiscal"`
	NifCif                   string            `json:"nif_cif"`
	Adreca                   string            `json:"adreca"`
	Poblacio                 string            `json:"poblacio"`
	Provincia                string            `json:"provincia"`
	Pais                     string            `json:"pais"`
	Cp                       string            `json:"cp"`
	Telefon                  string            `json:"telefon"`
	UnitatNegociIDs          []string          `json:"unitat_negoci_ids"`
	UnitatNegociNoms         []string          `json:"unitat_negoci_noms"`
	DisponiblesUnitatsNegoci []FinUnitatNegoci `json:"disponibles_unitats_negoci,omitempty"`
	EntrenadorPrincipalID    *string           `json:"entrenador_principal_id,omitempty"`
	EntrenadorPrincipalNom   *string           `json:"entrenador_principal_nom,omitempty"`
	Quotes                   []AtletaQuotaItem `json:"quotes"`
	ArticleQuotaID           *string           `json:"article_quota_id"`
	ArticleQuotaNom          *string           `json:"article_quota_nom,omitempty"`
	ArticlePreuBase          *float64          `json:"article_preu_base,omitempty"`
	ArticleIvaPct            *float64          `json:"article_iva_pct,omitempty"`
	ArticleTotalPvp          *float64          `json:"article_total_pvp,omitempty"`
	PeriodicitatMesos        *int              `json:"periodicitat_mesos,omitempty"`
	CentreCostID             *string           `json:"centre_cost_id,omitempty"`
	CentreCostNom            *string           `json:"centre_cost_nom,omitempty"`
	FormaPagament            string            `json:"forma_pagament"`
	Iban                     string            `json:"iban"`
	PausatFacturacio         bool              `json:"pausat_facturacio"`
	PausatFacturacioPer      *string           `json:"pausat_facturacio_per,omitempty"`
	PausatData               *time.Time        `json:"pausat_facturacio_data,omitempty"`
}

// Graella de Facturació Periòdica del Mes (Fase 1)
type GraellaMesItem struct {
	ID             string  `json:"id"` // atleta_quota_id per quota o fita_id per venciment pactat
	TipusOrigen    string  `json:"tipus_origen"` // "quota_recurrent" o "venciment_pactat"
	UsuariID       *string `json:"usuari_id,omitempty"`
	AtletaQuotaID  *string `json:"atleta_quota_id,omitempty"`
	ArticleNom     *string `json:"article_nom,omitempty"`
	ClientID       string  `json:"client_id"`
	ClientNom      string  `json:"client_nom"`
	ClientNif      string  `json:"client_nif"`
	Concepte       string  `json:"concepte"`
	FormaPagament  string  `json:"forma_pagament"`
	Iban           string  `json:"iban"`
	CentreCostID   *string `json:"centre_cost_id,omitempty"`
	CentreCostNom  *string `json:"centre_cost_nom,omitempty"`
	EntrenadorID   *string `json:"entrenador_id,omitempty"`
	EntrenadorNom  *string `json:"entrenador_nom,omitempty"`
	ArticleID      *string `json:"article_id,omitempty"`
	BaseImposable  float64 `json:"base_imposable"`
	IvaPercentatge float64 `json:"iva_percentatge"`
	IvaImport      float64 `json:"iva_import"`
	TotalPvp       float64 `json:"total_pvp"`
	Pausat         bool    `json:"pausat"`
	DataVenciment  string  `json:"data_venciment"`
	FitaID         *string `json:"fita_id,omitempty"`
	JaEmesa        bool    `json:"ja_emesa"`
	FacturaID      *string `json:"factura_id,omitempty"`
	FacturaNumero  *string `json:"factura_numero,omitempty"`
}

type GraellaMesResponse struct {
	Mes       string           `json:"mes"` // YYYY-MM
	Items     []GraellaMesItem `json:"items"`
	TotalPvp  float64          `json:"total_pvp"`
	TotalBase float64          `json:"total_base"`
	TotalIva  float64          `json:"total_iva"`
	Count     int              `json:"count"`
	Pendents  int              `json:"pendents"`
	Emeses    int              `json:"emeses"`
}

type EmetreGraellaItemRequest struct {
	ID             string   `json:"id"`
	TipusOrigen    string   `json:"tipus_origen"` // "quota_recurrent" o "venciment_pactat"
	ClientID       string   `json:"client_id"`
	Concepte       string   `json:"concepte"`
	BaseImposable  float64  `json:"base_imposable"`
	TotalPvp       *float64 `json:"total_pvp,omitempty"`
	IvaPercentatge float64  `json:"iva_percentatge"`
	FitaID         *string  `json:"fita_id,omitempty"`
	CentreCostID   *string  `json:"centre_cost_id,omitempty"`
	EntrenadorID   *string  `json:"entrenador_id,omitempty"`
	ArticleID      *string  `json:"article_id,omitempty"`
	AtletaQuotaID  *string  `json:"atleta_quota_id,omitempty"`
}

type EmetreGraellaRequest struct {
	Mes     string                     `json:"mes" binding:"required"` // YYYY-MM
	SerieID *string                    `json:"serie_id"`
	Items   []EmetreGraellaItemRequest `json:"items" binding:"required,min=1"`
}

type EmetreGraellaResponse struct {
	FacturesCreades int      `json:"factures_creades"`
	TotalFacturat   float64  `json:"total_facturat"`
	FacturaIDs      []string `json:"factura_ids"`
}

// Cashflow amb Finestra Dinàmica (-X a +Y mesos)
type CashflowMonthColumn struct {
	MonthKey      string  `json:"month_key"` // YYYY-MM
	Label         string  `json:"label"`     // Ex: "Abr 26"
	Tipus         string  `json:"tipus"`     // "past", "current", "future"
	SaldoInicial  float64 `json:"saldo_inicial"`
	QuotesAtletes float64 `json:"quotes_atletes"`
	VendesFites   float64 `json:"vendes_fites"`
	Compres       float64 `json:"compres"`
	Despeses      float64 `json:"despeses"`
	Net           float64 `json:"net"`
	SaldoFinal    float64 `json:"saldo_final"`
}

type DynamicCashflowForecast struct {
	PastMonths   int                   `json:"past_months"`
	FutureMonths int                   `json:"future_months"`
	SaldoActual  float64               `json:"saldo_actual"`
	Columns      []CashflowMonthColumn `json:"columns"`
}

// ============================================================
// Comissions entre Entrenadors i Liquidació Mensual
// ============================================================

type FinEntrenadorComissio struct {
	ID                       string    `json:"id"`
	EntrenadorOrigenID       string    `json:"entrenador_origen_id"`
	EntrenadorOrigenNom      string    `json:"entrenador_origen_nom,omitempty"`
	TipusBeneficiari         string    `json:"tipus_beneficiari"` // "entrenador" | "estructura"
	EntrenadorBeneficiariID  *string   `json:"entrenador_beneficiari_id"`
	EntrenadorBeneficiariNom string    `json:"entrenador_beneficiari_nom,omitempty"`
	Percentatge              float64   `json:"percentatge"`
	BaseCalcul               string    `json:"base_calcul"` // "ambdues" | "total" | "base"
	Ambit                    string    `json:"ambit"`       // "tot_comissionable" | "unitat_negoci" | "article"
	UnitatNegociID           *string   `json:"unitat_negoci_id"`
	UnitatNegociNom          *string   `json:"unitat_negoci_nom,omitempty"`
	ArticleID                *string   `json:"article_id"`
	ArticleNom               *string   `json:"article_nom,omitempty"`
	MesInici                 string    `json:"mes_inici"`
	MesFi                    *string   `json:"mes_fi"`
	Actiu                    bool      `json:"actiu"`
	Notes                    string    `json:"notes"`
	CreatedAt                time.Time `json:"created_at"`
}

type UpsertFinEntrenadorComissioRequest struct {
	EntrenadorOrigenID      string  `json:"entrenador_origen_id" binding:"required"`
	TipusBeneficiari        string  `json:"tipus_beneficiari"`
	EntrenadorBeneficiariID *string `json:"entrenador_beneficiari_id"`
	Percentatge             float64 `json:"percentatge" binding:"required,gt=0,lte=100"`
	BaseCalcul              string  `json:"base_calcul"`
	Ambit                   string  `json:"ambit"`
	UnitatNegociID          *string `json:"unitat_negoci_id"`
	ArticleID               *string `json:"article_id"`
	MesInici                string  `json:"mes_inici" binding:"required"`
	MesFi                   *string `json:"mes_fi"`
	Actiu                   bool    `json:"actiu"`
	Notes                   string  `json:"notes"`
}

type FinLiquidacioArticleGroup struct {
	Key            string  `json:"key"`
	ArticleNom     string  `json:"article_nom"`
	Tipus          string  `json:"tipus"` // "venda" | "compra" | "despesa" | "projecte"
	Comissionable  bool    `json:"comissionable"`
	NumMoviments   int     `json:"num_moviments"`
	Venut          float64 `json:"venut"`
	Cobrat         float64 `json:"cobrat"`
	Pendent        float64 `json:"pendent"`
	Impagat        float64 `json:"impagat"`
	Comprat        float64 `json:"comprat"`
	NetSobreVenut  float64 `json:"net_sobre_venut"`
	NetSobreCobrat float64 `json:"net_sobre_cobrat"`
}

type FinLiquidacioComissioDetall struct {
	ReglaID            string  `json:"regla_id"`
	Direccio           string  `json:"direccio"` // "cedida" | "rebuda"
	ContrapartNom      string  `json:"contrapart_nom"`
	AmbitDescripcio    string  `json:"ambit_descripcio"`
	BaseCalculRegla    string  `json:"base_calcul_regla"`
	Percentatge        float64 `json:"percentatge"`
	VolumVenutTotal    float64 `json:"volum_venut_total"`
	VolumVenutBase     float64 `json:"volum_venut_base"`
	VolumCobratTotal   float64 `json:"volum_cobrat_total"`
	VolumCobratBase    float64 `json:"volum_cobrat_base"`
	ImportSobreTotal   float64 `json:"import_sobre_total"`
	ImportSobreBase    float64 `json:"import_sobre_base"`
	ImportPrevistVenut float64 `json:"import_previst_venut"`
	ImportAplicat      float64 `json:"import_aplicat"`
}

type FinLiquidacioTancada struct {
	ID                    string          `json:"id"`
	Mes                   string          `json:"mes"`
	EntrenadorID          string          `json:"entrenador_id"`
	EntrenadorNom         string          `json:"entrenador_nom"`
	ModeCalcul            string          `json:"mode_calcul"`
	NumFacturesLiquidades int             `json:"num_factures_liquidades"`
	Venut                 float64         `json:"venut"`
	Cobrat                float64         `json:"cobrat"`
	Pendent               float64         `json:"pendent"`
	Impagat               float64         `json:"impagat"`
	Comprat               float64         `json:"comprat"`
	NetSobreCobrat        float64         `json:"net_sobre_cobrat"`
	ComissioCedida        float64         `json:"comissio_cedida"`
	ComissioRebuda        float64         `json:"comissio_rebuda"`
	LiquidacioFinal       float64         `json:"liquidacio_final"`
	SnapshotJSON          json.RawMessage `json:"snapshot_json,omitempty"`
	DataLiquidacio        string          `json:"data_liquidacio"`
	Notes                 string          `json:"notes"`
	CreatedAt             time.Time       `json:"created_at"`
}

type TancarLiquidacioEntrenadorRequest struct {
	Mes            string `json:"mes" binding:"required"`
	EntrenadorID   string `json:"entrenador_id" binding:"required"` // UUID o "all"
	ModeCalcul     string `json:"mode_calcul"`
	DataLiquidacio string `json:"data_liquidacio"`
	Notes          string `json:"notes"`
}

type FinLiquidacioEntrenadorRow struct {
	EntrenadorID           string                        `json:"entrenador_id"`
	EntrenadorNom          string                        `json:"entrenador_nom"`
	NumFacturesVenda       int                           `json:"num_factures_venda"`
	NumFacturesLiquidades  int                           `json:"num_factures_liquidades"`
	NumEsborranys          int                           `json:"num_esborranys"`
	ImportEsborranys       float64                       `json:"import_esborranys"`
	NumCompresDespeses     int                           `json:"num_compres_despeses"`
	Venut                  float64                       `json:"venut"`
	Cobrat                 float64                       `json:"cobrat"`
	Pendent                float64                       `json:"pendent"`
	Impagat                float64                       `json:"impagat"`
	NoCobratTotal          float64                       `json:"no_cobrat_total"`
	CompresFactures        float64                       `json:"compres_factures"`
	DespesesOperatives     float64                       `json:"despeses_operatives"`
	Comprat                float64                       `json:"comprat"`
	NetSobreVenut          float64                       `json:"net_sobre_venut"`
	NetSobreCobrat         float64                       `json:"net_sobre_cobrat"`
	ComissioCedida         float64                       `json:"comissio_cedida"`
	ComissioRebuda         float64                       `json:"comissio_rebuda"`
	ComissioCedidaPrevista float64                       `json:"comissio_cedida_prevista"`
	ComissioRebudaPrevista float64                       `json:"comissio_rebuda_prevista"`
	LiquidacioFinal        float64                       `json:"liquidacio_final"`
	Liquidada              bool                          `json:"liquidada"`
	LiquidacioID           *string                       `json:"liquidacio_id,omitempty"`
	DataLiquidacio         *string                       `json:"data_liquidacio,omitempty"`
	ImportLiquidatTancat   *float64                      `json:"import_liquidat_tancat,omitempty"`
	NotesLiquidacio        string                        `json:"notes_liquidacio,omitempty"`
	PerArticle             []FinLiquidacioArticleGroup   `json:"per_article"`
	DetallComissions       []FinLiquidacioComissioDetall `json:"detall_comissions"`
}

type FinLiquidacioEntrenadorsResponse struct {
	Mes                      string                       `json:"mes"`
	ModeCalcul               string                       `json:"mode_calcul"` // "total" | "base"
	NumReglesActives         int                          `json:"num_regles_actives"`
	NumEsborranysMes         int                          `json:"num_esborranys_mes"`
	TotalVenut               float64                      `json:"total_venut"`
	TotalCobrat              float64                      `json:"total_cobrat"`
	TotalPendent             float64                      `json:"total_pendent"`
	TotalImpagat             float64                      `json:"total_impagat"`
	TotalNoCobrat            float64                      `json:"total_no_cobrat"`
	TotalComprat             float64                      `json:"total_comprat"`
	TotalComissions          float64                      `json:"total_comissions"`
	TotalComissionsPrevistes float64                      `json:"total_comissions_previstes"`
	LiquidacioSobreVenut     float64                      `json:"liquidacio_sobre_venut"`
	LiquidacioSobreCobrat    float64                      `json:"liquidacio_sobre_cobrat"`
	LiquidacioFinalGlobal    float64                      `json:"liquidacio_final_global"`
	Files                    []FinLiquidacioEntrenadorRow `json:"files"`
	LiquidacionsTancades     []FinLiquidacioTancada       `json:"liquidacions_tancades"`
}

// ============================================================
// Avisos Automàtics de Cobrament (Dia Límit & Dia Límit + 1)
// ============================================================

type CoachUnconciliatedInvoice struct {
	FacturaID     string  `json:"factura_id"`
	NumeroFactura string  `json:"numero_factura"`
	AtletaNom     string  `json:"atleta_nom"`
	Concepte      string  `json:"concepte"`
	DataVenciment string  `json:"data_venciment"`
	TotalFactura  float64 `json:"total_factura"`
	ImportPendent float64 `json:"import_pendent"`
}

type CoachBillingNoticeGroup struct {
	EntrenadorID    string                      `json:"entrenador_id"`
	EntrenadorNom   string                      `json:"entrenador_nom"`
	EntrenadorEmail string                      `json:"entrenador_email"`
	Idioma          string                      `json:"idioma"`
	Items           []CoachUnconciliatedInvoice `json:"items"`
}

type AthletePoliteNoticeItem struct {
	FacturaID     string  `json:"factura_id"`
	NumeroFactura string  `json:"numero_factura"`
	UsuariID      *string `json:"usuari_id"`
	AtletaNom     string  `json:"atleta_nom"`
	AtletaEmail   string  `json:"atleta_email"`
	Idioma        string  `json:"idioma"`
	Concepte      string  `json:"concepte"`
	DataVenciment string  `json:"data_venciment"`
	TotalFactura  float64 `json:"total_factura"`
	ImportPendent float64 `json:"import_pendent"`
}

// ============================================================
// Conciliació Bancària Semi-Automàtica (BBVA CSV + Àlies)
// ============================================================

type FinConciliacioAlies struct {
	ID               string    `json:"id"`
	PatroNormalitzat string    `json:"patro_normalitzat"`
	LabelOriginal    string    `json:"label_original"`
	TipusDesti       string    `json:"tipus_desti"` // "client" | "proveidor" | "despesa"
	ClientID         *string   `json:"client_id,omitempty"`
	ClientNom        *string   `json:"client_nom,omitempty"`
	ClientIDs        []string  `json:"client_ids,omitempty"`
	ClientNoms       []string  `json:"client_noms,omitempty"`
	ProveidorID      *string   `json:"proveidor_id,omitempty"`
	ProveidorNom     *string   `json:"proveidor_nom,omitempty"`
	BeneficiariNom   string    `json:"beneficiari_nom"`
	CategoriaDespesa string    `json:"categoria_despesa"`
	ArticleID        *string   `json:"article_id,omitempty"`
	ArticleNom       *string   `json:"article_nom,omitempty"`
	UnitatNegociID   *string   `json:"unitat_negoci_id,omitempty"`
	UnitatNegociNom  *string   `json:"unitat_negoci_nom,omitempty"`
	EntrenadorID     *string   `json:"entrenador_id,omitempty"`
	EntrenadorNom    *string   `json:"entrenador_nom,omitempty"`
	CreatedAt        time.Time `json:"created_at"`
}

type FinCandidatConciliacio struct {
	Tipus          string   `json:"tipus"`        // "factura_venda" | "factures_multiples" | "client_sense_factura" | "compra" | "despesa" | "plantilla_proveidor" | "plantilla_despesa" | "abonament_venda" | "plantilla_abonament" | "abonament_compra"
	DocumentID     string   `json:"document_id"`  // factura_id, compra_id, despesa_id o ""
	DocumentIDs    []string `json:"document_ids,omitempty"`
	NumeroDocument string   `json:"numero_document,omitempty"`
	TercerID       string   `json:"tercer_id,omitempty"` // client_id o proveidor_id
	TercerNom      string   `json:"tercer_nom"`
	Concepte       string   `json:"concepte"`
	DataDocument   string   `json:"data_document,omitempty"`
	ImportTotal    float64  `json:"import_total"`
	ImportPendent  float64  `json:"import_pendent"`
	EsParcial      bool     `json:"es_parcial"`
	Score          int      `json:"score"`
	MotiuMatch     string   `json:"motiu_match"`
	Categoria      string   `json:"categoria,omitempty"`
	ArticleID      *string  `json:"article_id,omitempty"`
	UnitatNegociID *string  `json:"unitat_negoci_id,omitempty"`
	EntrenadorID   *string  `json:"entrenador_id,omitempty"`
}

type FinMovimentBancari struct {
	ID                string                   `json:"id"`
	Remesa            string                   `json:"remesa"`
	DataProces        string                   `json:"data_proces"`
	DataValor         string                   `json:"data_valor"`
	Codi              string                   `json:"codi"`
	Concepte          string                   `json:"concepte"`
	Observacions      string                   `json:"observacions"`
	Oficina           string                   `json:"oficina"`
	Import            float64                  `json:"import"`
	OrdreImportacio   int                      `json:"ordre_importacio"`
	Estat             string                   `json:"estat"` // "pendent" | "conciliat" | "ignorat"
	TipusConciliacio  string                   `json:"tipus_conciliacio"`
	ResumConciliacio  string                   `json:"resum_conciliacio"`
	DetallConciliacio json.RawMessage          `json:"detall_conciliacio,omitempty"`
	ConciliatAt       *time.Time               `json:"conciliat_at,omitempty"`
	Semafor           string                   `json:"semafor"` // "verd" | "ambar" | "gris" | "conciliat" | "ignorat"
	MillorScore       int                      `json:"millor_score"`
	Candidats         []FinCandidatConciliacio `json:"candidats"`
	CreatedAt         time.Time                `json:"created_at"`
}

type FinConciliacioListResponse struct {
	TotalMoviments int                  `json:"total_moviments"`
	Pendents       int                  `json:"pendents"`
	Verds          int                  `json:"verds"`
	Ambars         int                  `json:"ambars"`
	Grisos         int                  `json:"grisos"`
	Conciliats     int                  `json:"conciliats"`
	Ignorats       int                  `json:"ignorats"`
	Moviments      []FinMovimentBancari `json:"moviments"`
}

type FinImportCSVResponse struct {
	FilesLlegides   int `json:"files_llegides"`
	NousInserits    int `json:"nous_inserits"`
	DuplicatsOmesos int `json:"duplicats_omesos"`
}

type ConciliarImputacioFactura struct {
	FacturaID string  `json:"factura_id"`
	Import    float64 `json:"import"`
}

type ConciliarMovimentBancariRequest struct {
	// Mode:
	// Entrades (>0): "factures_venda" | "crear_venda" | "abonament_compra" | "crear_abonament_compra"
	// Sortides (<0): "compra" | "despesa" | "crear_compra" | "crear_despesa" | "abonament_venda" | "crear_abonament"
	Mode string `json:"mode" binding:"required"`

	// 1. Vincular a factures de venda existents (1 o N)
	FacturaIDs  []string                    `json:"factura_ids"`
	Imputacions []ConciliarImputacioFactura `json:"imputacions"`

	// 1b. Vincular o crear abonament (R1) de venda
	AbonamentID       string `json:"abonament_id"`
	FacturaOrigenID   string `json:"factura_origen_id"`
	MotiuRectificacio string `json:"motiu_rectificacio"`

	// 2. Crear venda al vol (+ opció crear nou atleta/usuari/client amb email obligatori)
	ClientID               string   `json:"client_id"`
	CrearNouAtleta         bool     `json:"crear_nou_atleta"`
	NouAtletaNom           string   `json:"nou_atleta_nom"`
	NouAtletaCognoms       string   `json:"nou_atleta_cognoms"`
	NouAtletaEmail         string   `json:"nou_atleta_email"`
	NouAtletaNif           string   `json:"nou_atleta_nif"`
	EnviarEmailBenvinguda  bool     `json:"enviar_email_benvinguda"`
	ArticleID              *string  `json:"article_id"`
	UnitatNegociID         *string  `json:"unitat_negoci_id"`
	EntrenadorID           *string  `json:"entrenador_id"`
	Concepte               string   `json:"concepte"`
	ModalitatImportVenda   string   `json:"modalitat_import_venda"` // "import_moviment" | "pvp_article_parcial"
	TotalPvpFactura        *float64 `json:"total_pvp_factura,omitempty"`
	SerieID                *string  `json:"serie_id,omitempty"`

	// 3. Vincular o crear Compra / Proveïdor
	CompraID            string   `json:"compra_id"`
	ProveidorID         string   `json:"proveidor_id"`
	CrearNouProveidor   bool     `json:"crear_nou_proveidor"`
	NouProveidorNom     string   `json:"nou_proveidor_nom"`
	NouProveidorNif     string   `json:"nou_proveidor_nif"`
	NumFacturaProveidor string   `json:"num_factura_proveidor"`
	IvaPercentatge      *float64 `json:"iva_percentatge,omitempty"`
	IrpfPercentatge     *float64 `json:"irpf_percentatge,omitempty"`

	// 4. Vincular o crear Despesa Operativa
	DespesaID        string `json:"despesa_id"`
	CategoriaDespesa string `json:"categoria_despesa"`
	BeneficiariNom   string `json:"beneficiari_nom"`

	// 5. Memòria d'Àlies
	GuardarAlies bool   `json:"guardar_alies"`
	PatroAlies   string `json:"patro_alies"`
	Notes        string `json:"notes"`
}

type ConciliarVerdsBatchRequest struct {
	MovimentIDs []string `json:"moviment_ids"`
}

type ConciliarVerdsBatchResponse struct {
	Conciliats int      `json:"conciliats"`
	Omesos     int      `json:"omesos"`
	Errors     []string `json:"errors,omitempty"`
}

// ============================================================
// Quadratura Ad-hoc Admin: Formulari DATOS FACTURACION -> Atletes & UNEs
// ============================================================

type AdminFormSimpleOption struct {
	ID             string `json:"id"`
	Titol          string `json:"titol"`
	ResponsesCount int    `json:"responses_count"`
}

type AdminAthleteCandidateOption struct {
	UsuariID        string   `json:"usuari_id"`
	AtletaID        string   `json:"atleta_id"`
	NomComplet      string   `json:"nom_complet"`
	Email           string   `json:"email"`
	Actiu           bool     `json:"actiu"`
	NifActual       string   `json:"nif_actual"`
	UnitatNegociIDs []string `json:"unitat_negoci_ids"`
}

type AdminBillingSyncRow struct {
	ResponseID         string     `json:"response_id"`
	CreatedAt          time.Time  `json:"created_at"`
	SincronitzatAt     *time.Time `json:"sincronitzat_at,omitempty"`
	EsDuplicatAntic    bool       `json:"es_duplicat_antic"`
	NomCandidat        string     `json:"nom_candidat"`
	EmailCandidat      string     `json:"email_candidat"`
	TelefonCandidat    string     `json:"telefon_candidat"`
	Semafor            string     `json:"semafor"` // "verd" | "ambar" | "gris" | "sincronitzat"
	MotiuMatch         string     `json:"motiu_match"`
	MatchedUsuariID    *string    `json:"matched_usuari_id,omitempty"`
	MatchedNom         string     `json:"matched_nom,omitempty"`
	MatchedEmail       string     `json:"matched_email,omitempty"`
	NifActualAtleta    string     `json:"nif_actual_atleta,omitempty"`
	NomFiscal          string     `json:"nom_fiscal"`
	TipusIDFiscal      string     `json:"tipus_id_fiscal"`
	NifCif             string     `json:"nif_cif"`
	Adreca             string     `json:"adreca"`
	CP                 string     `json:"cp"`
	Poblacio           string     `json:"poblacio"`
	Provincia          string     `json:"provincia"`
	Pais               string     `json:"pais"`
	ActivitatRaw       string     `json:"activitat_raw"`
	SuggestedUNEIDs    []string   `json:"suggested_une_ids"`
}

type AdminBillingSyncPreviewResponse struct {
	SelectedFormID   string                        `json:"selected_form_id"`
	SelectedFormNom  string                        `json:"selected_form_nom"`
	Forms            []AdminFormSimpleOption       `json:"forms"`
	UnitatsNegoci    []FinUnitatNegoci             `json:"unitats_negoci"`
	Atletes          []AdminAthleteCandidateOption `json:"atletes"`
	ActivitatsUniques []string                     `json:"activitats_uniques"`
	DefaultMapUNE    map[string][]string           `json:"default_map_une"`
	TotalRespostes   int                           `json:"total_respostes"`
	Verds            int                           `json:"verds"`
	Ambars           int                           `json:"ambars"`
	Grisos           int                           `json:"grisos"`
	JaSincronitzats  int                           `json:"ja_sincronitzats"`
	Files            []AdminBillingSyncRow         `json:"files"`
}

type AdminBillingSyncApplyItem struct {
	ResponseID      string   `json:"response_id" binding:"required"`
	UsuariID        string   `json:"usuari_id" binding:"required"`
	NomFiscal       string   `json:"nom_fiscal"`
	TipusIDFiscal   string   `json:"tipus_id_fiscal"`
	NifCif          string   `json:"nif_cif"`
	Adreca          string   `json:"adreca"`
	CP              string   `json:"cp"`
	Poblacio        string   `json:"poblacio"`
	Provincia       string   `json:"provincia"`
	Pais            string   `json:"pais"`
	Telefon         string   `json:"telefon"`
	UnitatNegociIDs []string `json:"unitat_negoci_ids"`
}

type AdminBillingSyncApplyRequest struct {
	Items []AdminBillingSyncApplyItem `json:"items" binding:"required,min=1"`
}

type AdminBillingSyncApplyResponse struct {
	Aplicats int      `json:"aplicats"`
	Errors   []string `json:"errors,omitempty"`
}

