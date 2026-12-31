package store

import (
	"context"
	"time"

	"trainee-backend/internal/models"
)

// Store agrega totes les interfícies de domini per mantenir compatibilitat total amb handlers i tests.
type Store interface {
	AuthStore
	CalendarStore
	CoachingStore
	FormsStore
	CommunityStore
	SystemStore
	FinancesStore
	AcademiaStore
	ClubStore
	MessagingStore
}

// AuthStore agrupa usuaris, consentiment legal, entrenadors i atletes.
type AuthStore interface {
	// Usuaris
	CreateUsuari(ctx context.Context, nom, cognoms, email, passwordHash, rol, idioma string) (*models.Usuari, error)
	GetUsuariByEmail(ctx context.Context, email string) (*models.Usuari, error)
	GetUsuariByID(ctx context.Context, id string) (*models.Usuari, error)
	GetUsuariAuthState(ctx context.Context, id string) (actiu bool, tokenVersion int, err error)
	ListAllUsuaris(ctx context.Context) ([]models.Usuari, error)
	UpdateUsuariPassword(ctx context.Context, id, passwordHash string) error
	CreatePasswordResetToken(ctx context.Context, usuariID, tokenHash string, expiresAt time.Time) error
	ConsumePasswordResetToken(ctx context.Context, tokenHash string) (string, error)
	UpdateUsuariIdioma(ctx context.Context, id, idioma string) error
	UpdateUsuariNotificacionsTauler(ctx context.Context, id string, notificacionsTauler bool) error
	UpdateUsuariProfile(ctx context.Context, id, nom, cognoms, email string, notificacionsTauler *bool) error
	ToggleUserStatus(ctx context.Context, usuariID string, actiu bool, changedBy *string, motiu, observacions string) error
	UpdateUsuariAdministracio(ctx context.Context, usuariID string, esAdministracio bool) error
	UpdateUsuariEditorAcademia(ctx context.Context, usuariID string, esEditor bool) error
	UpdateUsuariEstadistiques(ctx context.Context, usuariID string, esEstadistiques bool) error
	SetUsuariMustChangePassword(ctx context.Context, usuariID string, mustChange bool) error
	ClaimOnboardingMilestoneNotification(ctx context.Context, usuariID, milestone string) (bool, error)
	ResetOnboardingMilestoneNotification(ctx context.Context, usuariID, milestone string) error
	UpdateUsuariCompromisWellness(ctx context.Context, usuariID string, enabled bool) error
	GetUserStatusHistory(ctx context.Context, usuariID string) ([]models.UserStatusHistory, error)
	ForceBrevoSync(ctx context.Context, id string) error

	// Legal
	RecordLegalConsent(ctx context.Context, userID, version, ip string) error
	HasLegalConsent(ctx context.Context, userID, version string) (bool, error)

	// Entrenadors
	ListEntrenadors(ctx context.Context) ([]models.Entrenador, error)
	GetEntrenadorByUsuariID(ctx context.Context, usuariID string) (*models.Entrenador, error)
	GetUsuariByEntrenadorID(ctx context.Context, entrenadorID string) (*models.Usuari, error)
	ClaimEntrenador(ctx context.Context, entrenadorID, usuariID string) error

	// Atletes
	CreateAtleta(ctx context.Context, usuariID, entrenadorID string) (*models.Atleta, error)
	GetAtletaByUsuariID(ctx context.Context, usuariID string) (*models.Atleta, error)
	GetUsuariByAtletaID(ctx context.Context, atletaID string) (*models.Usuari, error)
	ListAtletesByEntrenadorID(ctx context.Context, entrenadorID string) ([]models.Atleta, error)
	ListAllAtletes(ctx context.Context) ([]models.Atleta, error)
	ListAllActiveAtletes(ctx context.Context) ([]models.Atleta, error)
	ToggleAtletaCompromisWellness(ctx context.Context, atletaID string, enabled bool) error
	ReassignAtleta(ctx context.Context, atletaID, nouEntrenadorID string) error
	UpdateAtletaDetails(ctx context.Context, usuariID, nom, cognoms string) error
}

// CalendarStore agrupa plantilles, activitats, setmanes, respostes, absències i recordatoris.
type CalendarStore interface {
	// Week Templates
	ListWeekTemplatesByAtleta(ctx context.Context, atletaID string) ([]models.WeekTemplate, error)
	CreateWeekTemplate(ctx context.Context, atletaID, nom string, slots []models.TemplateSlotRequest) (*models.WeekTemplate, error)
	DeleteWeekTemplate(ctx context.Context, id, atletaID string) error

	// Activitats
	ListActivitats(ctx context.Context, onlyActive bool) ([]models.Activitat, error)
	CreateActivitat(ctx context.Context, nom, icona, color string) (*models.Activitat, error)
	UpdateActivitat(ctx context.Context, id string, req models.UpdateActivitatRequest) (*models.Activitat, error)
	ReorderActivitats(ctx context.Context, items []models.ReorderItem) error
	SoftDeleteActivitat(ctx context.Context, id string) error

	// ManagedWeeks
	ListManagedWeeksByEntrenador(ctx context.Context, entrenadorID string) ([]models.ManagedWeekWithCount, error)
	ListOpenWeeksByEntrenador(ctx context.Context, entrenadorID string) ([]models.ManagedWeek, error)
	CreateManagedWeek(ctx context.Context, entrenadorID, weekStart, estat string) (*models.ManagedWeek, error)
	UpdateManagedWeekEstat(ctx context.Context, id, estat string) (*models.ManagedWeek, error)
	GetManagedWeekByEntrenadorAndDate(ctx context.Context, entrenadorID, weekStart string) (*models.ManagedWeek, error)
	EnsureManagedWeekExists(ctx context.Context, entrenadorID, weekStart, estat string) error

	// Submissions
	UpsertSubmission(ctx context.Context, atletaID string, req models.SubmissionRequest) (*models.SubmissionResponse, error)
	GetSubmissionByAtletaAndWeek(ctx context.Context, atletaID, weekStart string) (*models.MySubmissionResponse, error)
	GetSubmissionsByEntrenadorAndWeek(ctx context.Context, entrenadorID, weekStart string) (*models.EntrenadorSubmissionsResponse, error)
	ToggleSubmissionGestionat(ctx context.Context, submissionID string, entrenadorID string, gestionat bool) (*models.ToggleSubmissionGestionatResult, error)
	GetInformeAtleta(ctx context.Context, atletaID string, start, end string) (*models.InformeResponse, error)

	// Absències
	ToggleAtletaAbsent(ctx context.Context, atletaID, entrenadorID, weekStart string, absent bool) error
	IsAtletaAbsent(ctx context.Context, atletaID, weekStart string) (bool, error)

	// Reminders
	IncrementAutoReminder(ctx context.Context, atletaID string, weekStart string) error
	IncrementManualReminder(ctx context.Context, atletaID string, weekStart string) error
}

// CoachingStore agrupa competicions, tests, nutrició, wellness i curses d'equip.
type CoachingStore interface {
	// Competicions
	CreateCompeticio(ctx context.Context, atletaID, entrenadorID string, req models.CreateCompeticioRequest) (*models.Competicio, error)
	GetCompeticioByID(ctx context.Context, id string) (*models.Competicio, error)
	ListCompeticionsByAtleta(ctx context.Context, atletaID string) ([]models.Competicio, error)
	ListPendingCompeticionsByEntrenador(ctx context.Context, entrenadorID string) ([]models.Competicio, error)
	ListHistoricCompeticionsByEntrenador(ctx context.Context, entrenadorID string) ([]models.Competicio, error)
	ListAllCompeticionsByAtletaAndEntrenador(ctx context.Context, atletaID, entrenadorID string) ([]models.Competicio, error)
	TraspassarCompeticio(ctx context.Context, entrenadorID, competicioID string) error
	UpdateCompeticioTipus(ctx context.Context, id, tipus string) error
	UpdateCompeticio(ctx context.Context, competicioID string, req models.UpdateCompeticioRequest) (*models.Competicio, error)

	// Tests
	CreateTest(ctx context.Context, entrenadorID string, req models.CreateTestRequest) (*models.Test, error)
	GetTestByID(ctx context.Context, id string) (*models.Test, error)
	ListPendingTestsByEntrenador(ctx context.Context, entrenadorID string) ([]models.Test, error)
	ListRecordatorisByEntrenador(ctx context.Context, entrenadorID string) ([]models.Test, error)
	ListAllTestsByAtletaAndEntrenador(ctx context.Context, atletaID, entrenadorID string) ([]models.Test, error)
	TraspassarTest(ctx context.Context, entrenadorID, testID string) error
	UpdateEstatRecordatori(ctx context.Context, entrenadorID, testID, estat string) error

	// Nutrició
	CreateNutricioPlan(ctx context.Context, entrenadorID string, req models.CreateNutricioPlanRequest) (*models.NutricioPlanWithDetails, error)
	CreateNutricioRevision(ctx context.Context, planID string, req models.CreateNutricioRevisionRequest) (*models.NutricioRevision, error)
	AddNutricioFeedback(ctx context.Context, revisionID, atletaID string, req models.CreateNutricioFeedbackRequest) (*models.NutricioFeedback, error)
	GetNutricioPlanDetails(ctx context.Context, planID string) (*models.NutricioPlanWithDetails, error)
	GetNutricioPlanByRevisionID(ctx context.Context, revisionID string) (*models.NutricioPlanWithDetails, error)
	ListNutricioPlansByAtleta(ctx context.Context, atletaID string) ([]models.NutricioPlanWithDetails, error)
	ListNutricioPlansByEntrenador(ctx context.Context, entrenadorID string) ([]models.NutricioPlanWithDetails, error)
	ListAllNutricioPlans(ctx context.Context) ([]models.NutricioPlanWithDetails, error)
	UpdateNutricioPlanEstat(ctx context.Context, planID, estat string) error
	DeleteNutricioPlan(ctx context.Context, planID string) error

	// Wellness
	SubmitWellness(ctx context.Context, atletaID string, req models.SubmitWellnessRequest) error
	GetWellnessByAtletaAndWeek(ctx context.Context, atletaID, weekStart string) (*models.WellnessData, error)
	GetEntrenadorWellnessOverview(ctx context.Context, entrenadorID, weekStart string) (*models.EntrenadorWellnessOverviewResponse, error)

	// Team Competitions
	ListTeamCompetitions(ctx context.Context, currentUserID string) ([]models.TeamCompetition, error)
	CreateTeamCompetition(ctx context.Context, usuariID string, req models.CreateTeamCompetitionRequest) (*models.TeamCompetition, error)
	UpdateTeamCompetition(ctx context.Context, compID, usuariID string, isCoachOrAdmin bool, req models.CreateTeamCompetitionRequest) (*models.TeamCompetition, []string, error)
	GetTeamCompetitionModalitatGPXLocation(ctx context.Context, compID, modalitatID string) (r2Key string, gpxURL string, filename string, err error)
	DeleteTeamCompetition(ctx context.Context, teamCompetitionID, usuariID string, isCoachOrAdmin bool) ([]string, error)
	JoinTeamCompetition(ctx context.Context, teamCompetitionID, usuariID string, req models.JoinTeamCompetitionRequest) error
	LeaveTeamCompetition(ctx context.Context, teamCompetitionID, usuariID string) error
}

// FormsStore agrupa formularis dinàmics i respostes d'onboarding.
type FormsStore interface {
	ListForms(ctx context.Context) ([]models.FormWithQuestions, error)
	CreateForm(ctx context.Context, req models.CreateFormRequest) (*models.Form, error)
	GetFormDetails(ctx context.Context, id string) (*models.FormWithQuestions, error)
	GetPublicForm(ctx context.Context, id string) (*models.FormWithQuestions, error)
	UpdateForm(ctx context.Context, id string, req models.UpdateFormRequest) error
	UpdateFormTags(ctx context.Context, id string, rawTags []string) ([]string, error)
	DeleteForm(ctx context.Context, id string) error
	CloneForm(ctx context.Context, id string) (string, error)

	AddFormQuestion(ctx context.Context, formID string, req models.CreateFormQuestionRequest) (*models.FormQuestion, error)
	UpdateFormQuestion(ctx context.Context, formID, questionID string, req models.CreateFormQuestionRequest) error
	DeleteFormQuestion(ctx context.Context, formID, questionID string) error
	ReorderFormQuestions(ctx context.Context, formID string, req []models.ReorderFormQuestionRequest) error

	GetFormResponses(ctx context.Context, formID string) ([]models.FormResponseWithAnswers, error)
	GetFormResponseByID(ctx context.Context, responseID string) (*models.FormResponse, error)
	LinkFormResponseToCreatedAtleta(ctx context.Context, responseID, atletaID, entrenadorID string) error
	EnsureFinClientForNewAtleta(ctx context.Context, usuariID, nomFiscal, email, telefon string) error
	UpdateResponseStatus(ctx context.Context, responseID string, estat string) error
	UpdateFormResponseDetails(ctx context.Context, responseID string, req models.UpdateFormResponseRequest) error
	UpdateFormAnswer(ctx context.Context, answerID string, req models.UpdateFormAnswerRequest) error
	SubmitFormResponse(ctx context.Context, formID string, req models.SubmitFormResponseRequest, userID string) error
	AssignFormResponseEntrenador(ctx context.Context, responseID string, entrenadorID *string) error
}

// ModuleConfigStore agrupa la lectura i actualització de visibilitat/accés dels mòduls de l'aplicació.
type ModuleConfigStore interface {
	GetModulesConfig(ctx context.Context) (models.ModulesConfig, error)
	UpdateModuleConfig(ctx context.Context, key string, enabled bool, allowedRoles []string) (*models.ModuleConfig, error)
}

// SystemStore agrupa estadístiques, logs i configuració del sistema.
type SystemStore interface {
	ModuleConfigStore

	// Statistics
	GetStatisticsDashboard(ctx context.Context, months int) (*models.StatisticsDashboardResponse, error)

	// System Logs
	AddSystemLog(ctx context.Context, accio, nivell, missatge string, detalls *string) error
	GetSystemLogs(ctx context.Context, limit, offset int) ([]models.SystemLog, error)

	// System Settings
	GetSystemSetting(ctx context.Context, key string) ([]byte, error)
	UpdateSystemSetting(ctx context.Context, key string, value []byte) error
}

// CommunityStore agrupa anuncis, feedback tickets i catàleg/comandes de material.
type CommunityStore interface {
	// Anuncis
	ListAnuncis(ctx context.Context) ([]models.Anunci, error)
	CreateAnunci(ctx context.Context, autorID string, req models.CreateAnunciRequest, estat string) (*models.Anunci, error)
	UpdateAnunciStatus(ctx context.Context, id string, actiu bool) error
	UpdateAnunciEstat(ctx context.Context, id string, estat string) error
	GetAnunciByID(ctx context.Context, id string) (*models.Anunci, error)
	GetUniqueAnunciTags(ctx context.Context) ([]string, error)

	// Feedback Tickets
	ListFeedbackTickets(ctx context.Context) ([]models.FeedbackTicket, error)
	GetFeedbackTicketByID(ctx context.Context, id string) (*models.FeedbackTicket, error)
	CreateFeedbackTicket(ctx context.Context, informadorID string, req models.CreateFeedbackRequest, imatgePath *string, imatges []string) (*models.FeedbackTicket, error)
	UpdateFeedbackTicket(ctx context.Context, id string, estat string, resposta *string, respostaImatges []string) error

	// Material Catàleg i Comandes
	GetMaterialProductes(ctx context.Context, onlyActive bool) ([]models.MaterialProducte, error)
	GetMaterialProducteByID(ctx context.Context, id string) (*models.MaterialProducte, error)
	CreateMaterialProducte(ctx context.Context, req models.CreateMaterialProducteRequest) (*models.MaterialProducte, error)
	UpdateMaterialProducte(ctx context.Context, id string, req models.UpdateMaterialProducteRequest) (*models.MaterialProducte, error)
	DeleteMaterialProducte(ctx context.Context, id string) error
	GetMaterialSettings(ctx context.Context) (*models.MaterialComandesSettings, error)
	UpdateMaterialSettings(ctx context.Context, enabled bool) error
	CreateMaterialComandes(ctx context.Context, atletaID string, items []models.CreateMaterialComandaItem) ([]models.MaterialComanda, error)
	GetMaterialComandes(ctx context.Context, atletaID string, startDate string, endDate string, estat string) ([]models.MaterialComandaWithDetails, error)
	GetMaterialComandaByID(ctx context.Context, id string) (*models.MaterialComandaWithDetails, error)
	UpdateMaterialComanda(ctx context.Context, id string, req models.UpdateMaterialComandaRequest) (*models.MaterialComanda, error)
	DeleteMaterialComanda(ctx context.Context, id string) error
	BulkUpdateMaterialComandesState(ctx context.Context, comandaIDs []string, nouEstat string) error
}

// FinancesStore agrupa l'ERP d'administració, facturació, liquidacions, tresoreria i conciliació bancària.
type FinancesStore interface {
	GetFinConfiguracioEmpresa(ctx context.Context) (*models.FinConfiguracioEmpresa, error)
	UpdateFinConfiguracioEmpresa(ctx context.Context, req models.FinConfiguracioEmpresa) (*models.FinConfiguracioEmpresa, error)
	ListFinImpostos(ctx context.Context) ([]models.FinImpost, error)
	CreateFinImpost(ctx context.Context, req models.UpsertFinImpostRequest) (*models.FinImpost, error)
	UpdateFinImpost(ctx context.Context, id string, req models.UpsertFinImpostRequest) (*models.FinImpost, error)
	DeleteFinImpost(ctx context.Context, id string) error

	ListFinSeries(ctx context.Context) ([]models.FinSerie, error)
	CreateFinSerie(ctx context.Context, req models.UpsertFinSerieRequest) (*models.FinSerie, error)
	UpdateFinSerie(ctx context.Context, id string, req models.UpsertFinSerieRequest) (*models.FinSerie, error)
	RolloverFinSeriesForYear(ctx context.Context, targetYear int) (*models.FinSeriesRolloverResult, error)
	ListAdminFinanceUserIDs(ctx context.Context) ([]string, error)

	ListFinUnitatsNegoci(ctx context.Context) ([]models.FinUnitatNegoci, error)
	CreateFinUnitatNegoci(ctx context.Context, req models.UpsertFinUnitatNegociRequest) (*models.FinUnitatNegoci, error)
	UpdateFinUnitatNegoci(ctx context.Context, id string, req models.UpsertFinUnitatNegociRequest) (*models.FinUnitatNegoci, error)

	ListFinClients(ctx context.Context) ([]models.FinClient, error)
	GetFinClientByUsuariID(ctx context.Context, usuariID string) (*models.FinClient, error)
	UpsertFinClientByUsuariID(ctx context.Context, usuariID string, req models.UpsertFinClientRequest) (*models.FinClient, error)
	CreateFinClient(ctx context.Context, req models.UpsertFinClientRequest) (*models.FinClient, error)
	UpdateFinClient(ctx context.Context, id string, req models.UpsertFinClientRequest) (*models.FinClient, error)
	SyncAtletesToFinClients(ctx context.Context) (int64, error)

	ListFinProveidors(ctx context.Context) ([]models.FinProveidor, error)
	CreateFinProveidor(ctx context.Context, req models.UpsertFinProveidorRequest) (*models.FinProveidor, error)
	UpdateFinProveidor(ctx context.Context, id string, req models.UpsertFinProveidorRequest) (*models.FinProveidor, error)

	ListFinArticles(ctx context.Context) ([]models.FinArticle, error)
	CreateFinArticle(ctx context.Context, req models.UpsertFinArticleRequest) (*models.FinArticle, error)
	UpdateFinArticle(ctx context.Context, id string, req models.UpsertFinArticleRequest) (*models.FinArticle, error)

	ListFinSubscripcions(ctx context.Context) ([]models.FinSubscripcio, error)
	CreateFinSubscripcio(ctx context.Context, req models.UpsertFinSubscripcioRequest) (*models.FinSubscripcio, error)
	UpdateFinSubscripcio(ctx context.Context, id string, req models.UpsertFinSubscripcioRequest) (*models.FinSubscripcio, error)
	GenerateDraftsFromSubscripcions(ctx context.Context, cutoffDate string) (int, error)

	ListFinPlansCamp(ctx context.Context) ([]models.FinPlaCamp, error)
	CreateFinPlaCamp(ctx context.Context, req models.CreateFinPlaCampRequest) (*models.FinPlaCamp, error)
	GenerateDraftFromCampFita(ctx context.Context, fitaID string) (*models.FinFacturaVenda, error)

	GetFinFacturaVendaByID(ctx context.Context, id string) (*models.FinFacturaVenda, error)
	ListFinFacturesVenda(ctx context.Context, estatDoc, estatCob, unitatID, entrenadorID string) ([]models.FinFacturaVenda, error)
	ListFinFacturesByUsuari(ctx context.Context, usuariID string) ([]models.FinFacturaVenda, error)
	CreateFinFacturaVenda(ctx context.Context, req models.UpsertFinFacturaVendaRequest) (*models.FinFacturaVenda, error)
	UpdateFinFacturaVenda(ctx context.Context, id string, req models.UpsertFinFacturaVendaRequest) (*models.FinFacturaVenda, error)
	DeleteFinFacturaVenda(ctx context.Context, id string) error
	EmetreFinFacturaVenda(ctx context.Context, id string, req models.EmetreFacturaRequest) (*models.FinFacturaVenda, error)
	ConciliarFinFacturaVenda(ctx context.Context, id string, req models.ConciliarDocumentRequest) (*models.FinFacturaVenda, error)
	MarcarImpagadaFinFacturaVenda(ctx context.Context, id string, req models.MarcarImpagatRequest) (*models.FinFacturaVenda, error)
	CrearAbonamentFacturaVenda(ctx context.Context, origenID string, req models.CrearAbonamentRequest) (*models.FinFacturaVenda, error)
	UpdateFacturaVendaEntrenador(ctx context.Context, id string, entrenadorID *string) (*models.FinFacturaVenda, error)
	ToggleFacturaVendaLiquidada(ctx context.Context, id string, liquidada bool) (*models.FinFacturaVenda, error)

	ListFinCompres(ctx context.Context, estatPag, unitatID, entrenadorID string) ([]models.FinCompra, error)
	CreateFinCompra(ctx context.Context, req models.UpsertFinCompraRequest) (*models.FinCompra, error)
	UpdateFinCompra(ctx context.Context, id string, req models.UpsertFinCompraRequest) (*models.FinCompra, error)
	DeleteFinCompra(ctx context.Context, id string) error
	ConciliarFinCompra(ctx context.Context, id string, req models.ConciliarDocumentRequest) error

	ListFinDespeses(ctx context.Context, estatPag, unitatID, entrenadorID string) ([]models.FinDespesa, error)
	CreateFinDespesa(ctx context.Context, req models.UpsertFinDespesaRequest) (*models.FinDespesa, error)
	UpdateFinDespesa(ctx context.Context, id string, req models.UpsertFinDespesaRequest) (*models.FinDespesa, error)
	DeleteFinDespesa(ctx context.Context, id string) error
	ConciliarFinDespesa(ctx context.Context, id string, req models.ConciliarDocumentRequest) error

	ListFinRecurrentsSortida(ctx context.Context) ([]models.FinRecurrentSortida, error)
	CreateFinRecurrentSortida(ctx context.Context, req models.UpsertFinRecurrentSortidaRequest) (*models.FinRecurrentSortida, error)
	DeleteFinRecurrentSortida(ctx context.Context, id string) error

	GetFinInformeResultats(ctx context.Context, dataInici, dataFi, mode string) (*models.FinInformeResultatsResponse, error)
	GetFinCashflowForecast(ctx context.Context, horitzoDies int, inclouEndarrerits bool) (*models.FinCashflowForecastResponse, error)

	// Atleta Economica & Quota
	GetAtletaEconomica(ctx context.Context, usuariID string) (*models.AtletaEconomicaResponse, error)
	UpdateAtletaEconomica(ctx context.Context, usuariID string, req models.AtletaEconomicaRequest) (*models.AtletaEconomicaResponse, error)
	UpdateAtletaPausaFacturacio(ctx context.Context, usuariID string, pausat bool, coachID string) error

	// Graella Facturació Periòdica del Mes
	GetGraellaMes(ctx context.Context, mes string) (*models.GraellaMesResponse, error)
	EmetreGraella(ctx context.Context, req models.EmetreGraellaRequest) (*models.EmetreGraellaResponse, error)

	// Despeses recurrents mensuals
	GenerarDespesesRecurrentsMes(ctx context.Context, anyMes string) (int, error)

	// Cashflow Dinàmic
	GetDynamicCashflowForecast(ctx context.Context, pastMonths, futureMonths int) (*models.DynamicCashflowForecast, error)

	// Cobraments parcials de factures
	ListFinFacturaCobraments(ctx context.Context, facturaID string) ([]models.FinFacturaCobrament, error)
	CreateFinFacturaCobrament(ctx context.Context, facturaID string, req models.CreateFinFacturaCobramentRequest, createdBy *string) (*models.FinFacturaVenda, error)
	DeleteFinFacturaCobrament(ctx context.Context, facturaID, cobramentID string) (*models.FinFacturaVenda, error)

	// Comissions entre entrenadors i Liquidació per Entrenador
	ListFinEntrenadorComissions(ctx context.Context) ([]models.FinEntrenadorComissio, error)
	CreateFinEntrenadorComissio(ctx context.Context, req models.UpsertFinEntrenadorComissioRequest) (*models.FinEntrenadorComissio, error)
	UpdateFinEntrenadorComissio(ctx context.Context, id string, req models.UpsertFinEntrenadorComissioRequest) (*models.FinEntrenadorComissio, error)
	DeleteFinEntrenadorComissio(ctx context.Context, id string) error
	GetFinLiquidacioEntrenadors(ctx context.Context, mes, modeCalcul string) (*models.FinLiquidacioEntrenadorsResponse, error)
	ListFinLiquidacionsTancades(ctx context.Context, mes string) ([]models.FinLiquidacioTancada, error)
	TancarFinLiquidacioEntrenador(ctx context.Context, req models.TancarLiquidacioEntrenadorRequest, createdBy *string) ([]models.FinLiquidacioTancada, error)
	ReobrirFinLiquidacioEntrenador(ctx context.Context, id string) error

	// Avisos automàtics de cobrament (Dia Límit i Dia Límit + 1)
	GetPendingCoachBillingNotices(ctx context.Context, cutoffDate, anyMes string) ([]models.CoachBillingNoticeGroup, error)
	GetPendingAthletePoliteNotices(ctx context.Context, cutoffDate, anyMes string) ([]models.AthletePoliteNoticeItem, error)
	LogBillingNoticeSent(ctx context.Context, tipus, anyMes string, destinatariID *string, destinatariEmail string, facturaID *string) error

	// Conciliació Bancària Semi-Automàtica BBVA
	ImportarFinMovimentsBancarisCSV(ctx context.Context, csvBytes []byte) (*models.FinImportCSVResponse, error)
	ListFinMovimentsBancaris(ctx context.Context, estatFilter, tipusImport string) (*models.FinConciliacioListResponse, error)
	ConciliarFinMovimentBancari(ctx context.Context, movimentID string, req models.ConciliarMovimentBancariRequest, userID *string) (*models.FinMovimentBancari, *CreatedAthleteCredentials, error)
	ConciliarFinMovimentsVerdsBatch(ctx context.Context, req models.ConciliarVerdsBatchRequest, userID *string) (*models.ConciliarVerdsBatchResponse, error)
	ToggleIgnorarFinMovimentBancari(ctx context.Context, movimentID string, ignorar bool) (*models.FinMovimentBancari, error)
	DesferConciliacioFinMovimentBancari(ctx context.Context, movimentID string) (*models.FinMovimentBancari, error)
	ListFinConciliacioAlies(ctx context.Context) ([]models.FinConciliacioAlies, error)
	DeleteFinConciliacioAlies(ctx context.Context, id string) error

	// Quadratura Ad-hoc Admin DATOS FACTURACION -> Atletes & UNEs
	GetAdminBillingSyncPreview(ctx context.Context, formID string) (*models.AdminBillingSyncPreviewResponse, error)
	ApplyAdminBillingSync(ctx context.Context, req models.AdminBillingSyncApplyRequest) (*models.AdminBillingSyncApplyResponse, error)
}

// AcademiaStore agrupa el mòdul d'Acadèmia TrainEE.
type AcademiaStore interface {
	ListAcademiaCategories(ctx context.Context) ([]models.AcademiaCategoria, error)
	UpsertAcademiaCategoriaOnTheFly(ctx context.Context, rawNom string, ordre int) (*models.AcademiaCategoria, error)
	DeleteAcademiaCategoria(ctx context.Context, id string) error
	ListAcademiaLlicons(ctx context.Context, includeDrafts bool, viewerUserID *string) ([]models.AcademiaLlico, error)
	GetAcademiaLlicoByID(ctx context.Context, id string, viewerUserID *string, visitorEmail string) (*models.AcademiaLlico, error)
	GetAcademiaLlicoByMagicToken(ctx context.Context, magicToken string, viewerUserID *string, visitorEmail string) (*models.AcademiaLlico, error)
	CreateAcademiaLlico(ctx context.Context, req models.UpsertAcademiaLlicoRequest, autorID *string) (*models.AcademiaLlico, error)
	UpdateAcademiaLlico(ctx context.Context, id string, req models.UpsertAcademiaLlicoRequest) (*models.AcademiaLlico, error)
	DeleteAcademiaLlico(ctx context.Context, id string) error
	RegenerarAcademiaMagicToken(ctx context.Context, llicoID string) (string, error)
	RecordAcademiaLlicoVisita(ctx context.Context, llicoID string, usuariID *string, visitantNom, visitantEmail, origen string) error
	RecordAcademiaVideoProgres(ctx context.Context, llicoID, videoID string, usuariID *string, req models.AcademiaVideoProgressRequest) error
	MarkAcademiaLlicoCompletada(ctx context.Context, llicoID, usuariID string, completada bool) error
	UpdateAcademiaChecklistProgress(ctx context.Context, llicoID, usuariID string, completats []string) ([]string, error)
	CheckAcademiaLlicoAllVideosDone(ctx context.Context, llicoID, usuariID string) (bool, error)
	ClaimAcademiaCoachNotification(ctx context.Context, llicoID, usuariID string) (bool, error)
	ResetAcademiaCoachNotification(ctx context.Context, llicoID, usuariID string) error
	GetAcademiaLlicoAnalitica(ctx context.Context, llicoID string) (*models.AcademiaLlicoAnaliticaResponse, error)
}

// ClubStore agrupa sortides mensuals, carpool unificat i training camps.
type ClubStore interface {
	// Mòdul Club · Sortides Mensuals
	ListClubSortides(ctx context.Context, includeDrafts bool, viewerUserID *string) ([]models.ClubSortida, error)
	GetClubSortidaDetailByID(ctx context.Context, id string, viewerUserID *string, viewerEmail string, manageToken string, isCoach bool) (*models.ClubSortidaDetailResponse, error)
	GetClubSortidaDetailByPublicToken(ctx context.Context, token string, viewerUserID *string, viewerEmail string, manageToken string, isCoach bool) (*models.ClubSortidaDetailResponse, error)
	CreateClubSortida(ctx context.Context, req models.UpsertClubSortidaRequest, creatPer *string) (*models.ClubSortida, error)
	UpdateClubSortida(ctx context.Context, id string, req models.UpsertClubSortidaRequest) (*models.ClubSortida, []string, error)
	DeleteClubSortida(ctx context.Context, id string) ([]string, error)
	GetClubModalitatGPXLocation(ctx context.Context, sortidaID, publicToken, modalitatID string) (r2Key string, gpxURL string, filename string, err error)
	UpsertClubInscripcioInterna(ctx context.Context, sortidaID, usuariID string, req models.InscriureInternRequest) (*models.ClubSortidaInscripcio, error)
	UpsertClubInscripcioExternaByToken(ctx context.Context, publicToken string, req models.InscriureExternRequest) (*models.ClubSortidaInscripcio, *models.ClubSortida, error)
	CancelClubInscripcio(ctx context.Context, sortidaID string, usuariID *string, publicToken string, manageToken string) error
	GetClubSortidaCoordinacio(ctx context.Context, sortidaID string) (*models.ClubSortidaCoordinacioResponse, error)
	AssignarCotxeManual(ctx context.Context, inscripcioID string, cotxeInscripcioID *string) error
	ListClubSortidaFotos(ctx context.Context, sortidaID string, viewerUserID *string, viewerEmail string, isCoach bool) ([]models.ClubSortidaFoto, error)
	VerifyClubExternUploadAuth(ctx context.Context, publicToken, email, manageToken string) (sortidaID string, uploaderNom string, uploaderEmail string, err error)
	AddClubSortidaFoto(ctx context.Context, sortidaID string, usuariID *string, uploaderNom, uploaderEmail string, req models.CreateClubFotoRequest) (*models.ClubSortidaFoto, error)
	DeleteClubSortidaFoto(ctx context.Context, sortidaID, fotoID string, usuariID *string, viewerEmail string, isCoach bool) (r2Key string, url string, err error)
	DeleteClubSortidaFotosBatch(ctx context.Context, sortidaID string, fotoIDs []string, deleteAll bool) ([]string, error)
	ListClubExterns(ctx context.Context, onlyOptIn bool, captatFilter *bool, query string) ([]models.ClubContacteExtern, error)
	UpdateClubExtern(ctx context.Context, id string, req models.UpdateClubExternRequest) (*models.ClubContacteExtern, error)

	// Mòdul Unificat Club · Compartir Cotxe
	ListClubCarpoolEvents(ctx context.Context, usuariID, filterTipus string) ([]models.ClubCarpoolEventItem, error)
	GetClubCarpoolEventDetail(ctx context.Context, tipus, eventID, usuariID string) (*models.ClubCarpoolEventDetail, error)
	UpsertClubCarpoolEntry(ctx context.Context, tipus, eventID, usuariID string, req models.UpsertClubCarpoolRequest) (*models.ClubCarpoolEventDetail, error)
	DeleteClubCarpoolEntry(ctx context.Context, tipus, eventID, usuariID string) error
	AssignClubCarpoolManual(ctx context.Context, tipus, eventID, entryID string, driverEntryID *string) error
	GetCarpoolRequestMeta(ctx context.Context, tipus, eventID, usuariID string) (*models.CarpoolRequestNotificationMeta, error)
	RespondCarpoolRequest(ctx context.Context, tipus, eventID, entryID, actorUserID string, isCoachOrAdmin bool, accio string) (*models.CarpoolRequestNotificationMeta, error)

	// Mòdul Club · Training Camps
	ListClubTrainingCamps(ctx context.Context, includeDrafts bool, viewerUserID *string) ([]models.ClubTrainingCamp, error)
	GetClubTrainingCampDetailByID(ctx context.Context, id string, viewerUserID *string, viewerEmail string, manageToken string, isCoach bool) (*models.ClubTrainingCampDetailResponse, error)
	GetClubTrainingCampDetailByPublicToken(ctx context.Context, token string, viewerUserID *string, viewerEmail string, manageToken string, isCoach bool) (*models.ClubTrainingCampDetailResponse, error)
	CreateClubTrainingCamp(ctx context.Context, req models.UpsertClubTrainingCampRequest, creatPer *string) (*models.ClubTrainingCamp, error)
	UpdateClubTrainingCamp(ctx context.Context, id string, req models.UpsertClubTrainingCampRequest) (*models.ClubTrainingCamp, []string, error)
	DeleteClubTrainingCamp(ctx context.Context, id string) ([]string, error)
	GetClubCampNivellGPXLocation(ctx context.Context, campID, publicToken, nivellID string) (r2Key string, gpxURL string, filename string, err error)
	UpsertClubCampInscripcioInterna(ctx context.Context, campID, usuariID string, req models.InscriureCampInternRequest) (*models.ClubTrainingCampInscripcio, error)
	UpsertClubCampInscripcioExternaByToken(ctx context.Context, publicToken string, req models.InscriureCampExternRequest) (*models.ClubTrainingCampInscripcio, *models.ClubTrainingCamp, error)
	CancelClubCampInscripcio(ctx context.Context, campID string, usuariID *string, publicToken string, manageToken string) error
	ListClubCampFotos(ctx context.Context, campID string, viewerUserID *string, viewerEmail string, isCoach bool) ([]models.ClubTrainingCampFoto, error)
	AddClubCampFoto(ctx context.Context, campID string, usuariID *string, uploaderNom, uploaderEmail string, req models.CreateClubFotoRequest) (*models.ClubTrainingCampFoto, error)
	DeleteClubCampFoto(ctx context.Context, campID, fotoID string, usuariID *string, viewerEmail string, isCoach bool) (r2Key string, url string, err error)
	DeleteClubCampFotosBatch(ctx context.Context, campID string, fotoIDs []string, deleteAll bool) ([]string, error)
	GetClubTrainingCampEstudi(ctx context.Context, campID string) (*models.ClubTrainingCampEstudiResponse, error)
	FacturarClubCampInscripcio(ctx context.Context, campID, inscripcioID string, req models.FacturarCampInscripcioRequest) (*models.FinFacturaVenda, error)
	CreateClubCampCompra(ctx context.Context, campID string, req models.CreateCampCompraRequest) (*models.FinCompra, error)
	UnlinkClubCampCompra(ctx context.Context, campID, compraID string) error
}

// MessagingStore agrupa missatgeria interna i subscripcions Web Push.
type MessagingStore interface {
	SearchMessagingUsers(ctx context.Context, currentUserID, query string) ([]models.MissatgeUserSummary, error)
	GetUserNotificationContact(ctx context.Context, usuariID string) (*models.MissatgeUserSummary, error)
	GetOrCreateConversa(ctx context.Context, user1ID, user2ID string) (*models.MissatgeConversa, error)
	ListConversesByUser(ctx context.Context, usuariID string) ([]models.MissatgeConversa, error)
	GetConversaMessages(ctx context.Context, conversaID, usuariID string) (*models.MissatgeConversa, []models.MissatgeItem, error)
	CountUnreadMessages(ctx context.Context, usuariID string) (int, error)
	HasPendingCarpoolSolicitudMessage(ctx context.Context, refEntryID, receptorID string) (bool, error)
	CreateMissatge(ctx context.Context, emissorID, receptorID, cos, tipus, refEventTipus string, refEventID, refEntryID *string, refEstat string) (*models.MissatgeItem, error)
	UpdateMissatgesRefEstat(ctx context.Context, refEntryID, newEstat string) error
	UpsertPushSubscription(ctx context.Context, usuariID string, req models.UpsertPushSubscriptionRequest) error
	DeletePushSubscription(ctx context.Context, usuariID, endpoint string) error
	DeletePushSubscriptionByEndpoint(ctx context.Context, endpoint string) error
	ListPushSubscriptionsByUser(ctx context.Context, usuariID string) ([]models.PushSubscription, error)
}
