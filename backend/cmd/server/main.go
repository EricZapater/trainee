package main

import (
	"context"
	"fmt"
	"log"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/golang-migrate/migrate/v4"
	_ "github.com/golang-migrate/migrate/v4/database/postgres"
	"github.com/golang-migrate/migrate/v4/source/iofs"

	"trainee-backend/config"
	"trainee-backend/internal/brevo"
	"trainee-backend/internal/handlers"
	"trainee-backend/internal/jobs"
	"trainee-backend/internal/mailer"
	"trainee-backend/internal/middleware"
	"trainee-backend/internal/store"
	"trainee-backend/internal/uploader"
	"trainee-backend/internal/webpush"
	"trainee-backend/migrations"
)

func runMigrations(dbURL string) error {
	migrateURL := dbURL
	if strings.Contains(migrateURL, "?") {
		migrateURL += "&x-migrations-table=schema_migrations"
	} else {
		migrateURL += "?x-migrations-table=schema_migrations"
	}

	source, err := iofs.New(migrations.FS, ".")
	if err != nil {
		return fmt.Errorf("error creant la font de migracions: %w", err)
	}

	m, err := migrate.NewWithSourceInstance("iofs", source, migrateURL)
	if err != nil {
		return fmt.Errorf("error inicialitzant les migracions: %w", err)
	}

	version, dirty, errVer := m.Version()
	if errVer == nil && dirty {
		log.Printf("Avís: Base de dades en estat dirty a la versió %d. Intentant forçar a la versió %d...", version, version-1)
		if errForce := m.Force(int(version - 1)); errForce != nil {
			log.Printf("No s'ha pogut forçar la versió automàticament: %v", errForce)
		}
	}

	if err := m.Up(); err != nil && err != migrate.ErrNoChange {
		if strings.Contains(err.Error(), "Dirty database") {
			v, d, _ := m.Version()
			if d && v > 0 {
				log.Printf("Re-intentant recuperar base de dades dirty versió %d...", v)
				if errForce := m.Force(int(v - 1)); errForce == nil {
					return m.Up()
				}
			}
		}
		return fmt.Errorf("error executant les migracions: %w", err)
	}

	return nil
}

func main() {
	cfg := config.Load()

	log.Println("Executant migracions...")
	if err := runMigrations(cfg.DBURL); err != nil {
		log.Fatalf("Error en les migracions: %v", err)
	}
	log.Println("Migracions completades correctament.")

	ctx := context.Background()
	s, err := store.NewPostgresStore(ctx, cfg.DBURL)
	if err != nil {
		log.Fatalf("Error connectant a la base de dades: %v", err)
	}
	defer s.Close()

	if cfg.BrevoAPIKey != "" {
		b := brevo.NewService(cfg.BrevoAPIKey)
		s.SetBrevo(b)
	}

	if cfg.DisableMail {
		log.Println("🔒 [SEGURETAT] Mailing DESACTIVAT per entorn PRE/DISABLE_MAIL. Cap email serà enviat a usuaris reals.")
	}

	// Inicialitzar JobManager (substitueix cron antic)
	mailService := mailer.NewMailer(cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUser, cfg.SMTPPass)
	jm := jobs.NewJobManager(s, mailService, cfg.JWTSecret)
	if err := jm.Start(); err != nil {
		log.Printf("Avís: No s'ha pogut iniciar el JobManager: %v", err)
	} else {
		defer jm.Stop()
	}

	fileUploader, err := uploader.NewUploader()
	if err != nil {
		log.Fatalf("Error inicialitzant l'uploader: %v", err)
	}

	h := handlers.NewHandler(s, mailService, cfg.JWTSecret, fileUploader, cfg.FrontendURL)
	systemLogsHandler := handlers.NewSystemLogsHandler(s)
	settingsHandler := handlers.NewSettingsHandler(s, jm)
	adminHandler := handlers.NewAdminHandler(s, mailService, cfg.JWTSecret, fileUploader)
	financesHandler := handlers.NewFinancesHandler(s, fileUploader, mailService)
	academiaHandler := handlers.NewAcademiaHandler(s, fileUploader)
	clubSortidesHandler := handlers.NewClubSortidesHandler(s, fileUploader, mailService, cfg.FrontendURL)
	clubCarpoolHandler := handlers.NewClubCarpoolHandler(s)
	clubCampsHandler := handlers.NewClubTrainingCampsHandler(s, fileUploader, mailService, cfg.FrontendURL)

	pushService, err := webpush.NewService(ctx, s, cfg.VAPIDPublicKey, cfg.VAPIDPrivateKey, cfg.VAPIDSubject)
	if err != nil {
		log.Printf("⚠️ Avís: No s'ha pogut inicialitzar el servei Web Push: %v", err)
	}
	missatgesHandler := handlers.NewMissatgesHandler(s, mailService, pushService, cfg.FrontendURL)
	clubSortidesHandler.Notifier = missatgesHandler
	clubCarpoolHandler.Notifier = missatgesHandler
	academiaHandler.Notifier = missatgesHandler
	financesHandler.Notifier = missatgesHandler
	h.Notifier = missatgesHandler
	statisticsHandler := handlers.NewStatisticsHandler(s)

	if cfg.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	r := gin.Default()
	r.Use(middleware.CORS())

	// Serveix fitxers estàtics de pujada
	r.Static("/api/uploads", "./uploads")

	api := r.Group("/api")

	// Endpoint de health check (actiu només a PRE / no producció)
	if cfg.Env != "production" {
		healthHandler := func(c *gin.Context) {
			dbStatus := "connected"
			httpStatus := 200
			if err := s.Ping(c.Request.Context()); err != nil {
				dbStatus = "disconnected: " + err.Error()
				httpStatus = 503
			}
			c.JSON(httpStatus, gin.H{
				"status":   "ok",
				"env":      cfg.Env,
				"database": dbStatus,
			})
		}
		r.GET("/health", healthHandler)
		api.GET("/health", healthHandler)
	}

	api.POST("/auth/register", h.Register)
	api.POST("/auth/login", h.Login)
	api.POST("/auth/magic-login", h.MagicLogin)
	api.POST("/auth/recover-password", h.RecoverPassword)
	api.GET("/entrenadors", h.ListEntrenadors)

	// Rutes que requereixen JWT però NO consentiment
	jwtOnly := api.Group("")
	jwtOnly.Use(middleware.JWTAuth(cfg.JWTSecret))
	{
		jwtOnly.POST("/legal/consent", h.RecordLegalConsent)
	}

	authenticated := api.Group("")
	authenticated.Use(middleware.JWTAuth(cfg.JWTSecret), middleware.RequireConsent(s, "v1.0"))
	{
		authenticated.GET("/auth/me", h.GetAuthMe)
		authenticated.GET("/usuaris/me", h.GetAuthMe)
		authenticated.POST("/auth/change-password", h.ChangePassword)
		authenticated.PATCH("/usuaris/me/idioma", h.UpdateIdioma)
		authenticated.PATCH("/usuaris/me/notificacions-tauler", h.UpdateNotificacionsTauler)
		authenticated.PUT("/usuaris/me", h.UpdateProfile)

		// Anuncis (accessible by all roles)
		authenticated.GET("/anuncis", h.ListAnuncis)
		authenticated.POST("/anuncis", h.CreateAnunci)
		authenticated.PATCH("/anuncis/:id/status", h.UpdateAnunciStatus)
		authenticated.PATCH("/anuncis/:id/estat", h.UpdateAnunciEstat)
		authenticated.GET("/anuncis/tags", h.GetAnunciTags)
		authenticated.POST("/anuncis/upload", h.UploadAnunciImage)

		atletesAuth := authenticated.Group("/atletes")
		atletesAuth.Use(middleware.RequireRole("atleta"))
		atletesAuth.GET("/me", h.GetMe)
		atletesAuth.GET("/me/informe", h.GetInformeMe)
		atletesAuth.GET("/competicions", h.ListAtletaCompeticions)
		atletesAuth.POST("/competicions", h.CreateCompeticio)
		atletesAuth.PATCH("/competicions/:id", h.UpdateCompeticio)
		atletesAuth.GET("/templates", h.ListWeekTemplates)
		atletesAuth.POST("/templates", h.CreateWeekTemplate)
		atletesAuth.DELETE("/templates/:id", h.DeleteWeekTemplate)
		authenticated.GET("/activitats", h.ListActivitats)
		authenticated.GET("/weeks", h.ListOpenWeeks)

		authenticated.POST("/submissions", h.CreateSubmission)
		authenticated.GET("/submissions/me", h.GetMySubmission)
		authenticated.POST("/submissions/wellness", h.SubmitWellness)
		authenticated.GET("/submissions/wellness/me", h.GetMyWellness)

		// Curses d'Equip / Team Race Hub (Autenticats)
		authenticated.GET("/competicions/equip", h.ListTeamCompetitions)
		authenticated.POST("/competicions/equip", h.CreateTeamCompetition)
		authenticated.PUT("/competicions/equip/:id", h.UpdateTeamCompetition)
		authenticated.DELETE("/competicions/equip/:id", h.DeleteTeamCompetition)
		authenticated.POST("/competicions/equip/:id/join", h.JoinTeamCompetition)
		authenticated.DELETE("/competicions/equip/:id/leave", h.LeaveTeamCompetition)
		authenticated.POST("/competicions/equip/upload-gpx", h.UploadTeamCompetitionGPX)
		authenticated.GET("/competicions/equip/:id/modalitats/:modalitatId/gpx", h.GetTeamCompetitionModalitatGPX)

		// Material Catàleg i Comandes (Autenticats)
		authenticated.GET("/material/productes", h.ListMaterialProductes)
		authenticated.GET("/material/settings", h.GetMaterialSettings)
		authenticated.GET("/material/comandes", h.ListMaterialComandes)
		authenticated.POST("/material/comandes", h.CreateMaterialComandes)
		authenticated.PUT("/material/comandes/:id", h.UpdateMaterialComanda)
		authenticated.DELETE("/material/comandes/:id", h.DeleteMaterialComanda)

		// Preparació Nutricional (Autenticats)
		authenticated.GET("/nutricio/plans", h.ListNutricioPlans)
		authenticated.GET("/nutricio/plans/:id", h.GetNutricioPlanDetails)
		authenticated.POST("/nutricio/plans", h.CreateNutricioPlan)
		authenticated.POST("/nutricio/plans/:id/revisions", h.CreateNutricioRevision)
		authenticated.POST("/nutricio/revisions/:revisionId/feedbacks", h.AddNutricioFeedback)
		authenticated.PATCH("/nutricio/plans/:id/estat", h.UpdateNutricioPlanEstat)
		authenticated.PUT("/nutricio/plans/:id/estat", h.UpdateNutricioPlanEstat)
		authenticated.DELETE("/nutricio/plans/:id", h.DeleteNutricioPlan)
	}


	adminAndEntrenador := authenticated.Group("")
	adminAndEntrenador.Use(middleware.RequireRole("entrenador"))
	{
		adminAndEntrenador.GET("/feedback", h.GetFeedbackTickets)
		adminAndEntrenador.PATCH("/feedback/:id", h.UpdateFeedbackTicket)
		adminAndEntrenador.POST("/feedback", h.CreateFeedbackTicket)
	}

	entrenadorRoutes := api.Group("/entrenador")
	entrenadorRoutes.Use(middleware.JWTAuth(cfg.JWTSecret), middleware.RequireConsent(s, "v1.0"), middleware.RequireRole("entrenador"))
	{
		entrenadorRoutes.GET("/submissions", h.GetEntrenadorSubmissions)
		entrenadorRoutes.GET("/wellness/overview", h.GetEntrenadorWellnessOverview)
		entrenadorRoutes.PATCH("/submissions/:id/gestionat", h.ToggleSubmissionGestionat)
		entrenadorRoutes.GET("/atletes", h.ListAtletes)
		entrenadorRoutes.GET("/atletes/:id/informe", h.GetInformeAtleta)
		entrenadorRoutes.GET("/weeks", h.ListEntrenadorWeeks)
		entrenadorRoutes.POST("/weeks", h.CreateWeek)
		entrenadorRoutes.PATCH("/weeks/:id", h.UpdateWeek)
		entrenadorRoutes.GET("/competicions", h.ListEntrenadorCompeticions)
		entrenadorRoutes.GET("/competicions/historic", h.ListEntrenadorHistoricCompeticions)
		entrenadorRoutes.PATCH("/competicions/:id/tipus", h.UpdateCompeticioTipus)
		entrenadorRoutes.POST("/competicions/:id/traspassar", h.TraspassarCompeticio)
		entrenadorRoutes.GET("/atletes/:id/competicions", h.GetAtletaCompeticionsTimeline)

		entrenadorRoutes.PATCH("/atletes/:id", h.UpdateAtletaDetails)
		entrenadorRoutes.PATCH("/atletes/:id/status", h.ToggleAtletaStatus)
		entrenadorRoutes.PATCH("/atletes/:id/compromis-wellness", h.ToggleAtletaCompromisWellness)
		entrenadorRoutes.GET("/atletes/:id/history", h.GetAtletaStatusHistory)
		entrenadorRoutes.PATCH("/atletes/:id/reasignar", h.ReasignarAtleta)
		entrenadorRoutes.POST("/atletes/:id/remind", h.SendManualReminder)
		entrenadorRoutes.PATCH("/atletes/:id/absent", h.ToggleAtletaAbsent)
		entrenadorRoutes.GET("/atletes/:id/tests", h.GetAtletaTestsTimeline)
		entrenadorRoutes.GET("/atletes/:id/economica", financesHandler.GetAtletaEconomica)
		entrenadorRoutes.PUT("/atletes/:id/economica", financesHandler.UpdateAtletaEconomica)
		entrenadorRoutes.PATCH("/atletes/:id/pausa-facturacio", financesHandler.UpdateAtletaPausaFacturacio)
		
		entrenadorRoutes.POST("/tests", h.CreateTest)
		entrenadorRoutes.GET("/tests/pendents", h.ListPendingTestsByEntrenador)
		entrenadorRoutes.GET("/tests/recordatoris", h.ListRecordatoris)
		entrenadorRoutes.POST("/tests/:id/traspassar", h.TraspassarTest)
		entrenadorRoutes.PATCH("/tests/:id/recordatori", h.UpdateEstatRecordatori)

		entrenadorRoutes.GET("/activitats", h.ListAllActivitats)
		entrenadorRoutes.POST("/activitats", h.CreateActivitat)
		entrenadorRoutes.PATCH("/activitats/reorder", h.ReorderActivitats)
		entrenadorRoutes.PATCH("/activitats/:id", h.UpdateActivitat)
		entrenadorRoutes.DELETE("/activitats/:id", h.DeleteActivitat)

		entrenadorRoutes.GET("/forms", h.ListForms)
		entrenadorRoutes.POST("/forms", h.CreateForm)
		entrenadorRoutes.POST("/forms/upload", h.UploadFormImage)
		entrenadorRoutes.GET("/forms/:id", h.GetFormDetails)
		entrenadorRoutes.PUT("/forms/:id", h.UpdateForm)
		entrenadorRoutes.PATCH("/forms/:id/tags", h.UpdateFormTags)
		entrenadorRoutes.DELETE("/forms/:id", h.DeleteForm)
		entrenadorRoutes.POST("/forms/:id/clone", h.CloneForm)
		
		entrenadorRoutes.POST("/forms/:id/questions", h.AddFormQuestion)
		entrenadorRoutes.PUT("/forms/:id/questions/:questionId", h.UpdateFormQuestion)
		entrenadorRoutes.DELETE("/forms/:id/questions/:questionId", h.DeleteFormQuestion)
		entrenadorRoutes.PUT("/forms/:id/questions/reorder", h.ReorderFormQuestions)

		entrenadorRoutes.GET("/forms/:id/responses", h.GetFormResponses)
		entrenadorRoutes.PUT("/responses/:responseId/status", h.UpdateResponseStatus)
		entrenadorRoutes.PUT("/responses/:responseId", h.UpdateFormResponseDetails)
		entrenadorRoutes.PUT("/responses/:responseId/assign", h.AssignFormResponseEntrenador)
		entrenadorRoutes.POST("/responses/:responseId/create-user", h.CreateUserFromFormResponse)
		entrenadorRoutes.PUT("/answers/:answerId", h.UpdateFormAnswer)

		// Settings
		entrenadorRoutes.GET("/settings/cron", settingsHandler.GetCronSettings)
		entrenadorRoutes.PUT("/settings/cron", settingsHandler.UpdateCronSettings)
		entrenadorRoutes.POST("/settings/cron/run-weeks", settingsHandler.RunWeekGeneratorNow)

		// Material Catàleg i Comandes (Entrenador)
		entrenadorRoutes.POST("/material/productes", h.CreateMaterialProducte)
		entrenadorRoutes.PUT("/material/productes/:id", h.UpdateMaterialProducte)
		entrenadorRoutes.DELETE("/material/productes/:id", h.DeleteMaterialProducte)
		entrenadorRoutes.POST("/material/upload-image", h.UploadMaterialImage)
		entrenadorRoutes.PUT("/material/settings", h.UpdateMaterialSettings)
		entrenadorRoutes.PUT("/material/comandes/bulk-status", h.BulkUpdateComandesState)
		entrenadorRoutes.GET("/material/comandes/export", h.ExportMaterialComandesCSV)
	}


	adminRoutes := api.Group("/admin")
	adminRoutes.Use(middleware.JWTAuth(cfg.JWTSecret), middleware.RequireConsent(s, "v1.0"), middleware.RequireRole("admin"))
	{
		adminRoutes.GET("/system-logs", systemLogsHandler.GetSystemLogs)
		adminRoutes.GET("/usuaris", adminHandler.GetUsuaris)
		adminRoutes.PATCH("/usuaris/:id/administracio", adminHandler.ToggleUsuariAdministracio)
		adminRoutes.PATCH("/usuaris/:id/editor-academia", adminHandler.ToggleUsuariEditorAcademia)
		adminRoutes.PATCH("/usuaris/:id/estadistiques", adminHandler.ToggleUsuariEstadistiques)
		adminRoutes.PATCH("/usuaris/:id/compromis-wellness", adminHandler.ToggleUsuariCompromisWellness)
		adminRoutes.POST("/impersonate/:id", adminHandler.Impersonate)
		adminRoutes.POST("/usuaris/:id/reset-password", adminHandler.ResetPassword)
		adminRoutes.POST("/usuaris/:id/brevo-sync", adminHandler.ForceBrevoSync)
		adminRoutes.GET("/forms/facturacio-sync", adminHandler.GetBillingFormSyncPreview)
		adminRoutes.POST("/forms/facturacio-sync/aplicar", adminHandler.ApplyBillingFormSync)
		adminRoutes.GET("/r2-storage", adminHandler.GetR2StorageStats)
		adminRoutes.DELETE("/r2-storage/object", adminHandler.DeleteR2StorageObject)
	}

	// Mòdul d'Estadístiques (Protegit: Admin o usuari amb es_estadistiques=true)
	statisticsRoutes := api.Group("/estadistiques")
	statisticsRoutes.Use(middleware.JWTAuth(cfg.JWTSecret), middleware.RequireConsent(s, "v1.0"), middleware.RequireStatistics(s))
	{
		statisticsRoutes.GET("/dashboard", statisticsHandler.GetDashboard)
	}

	// Mòdul d'Administració i Finances (Protegit: Admin o Entrenador amb es_administracio=true)
	financesRoutes := api.Group("/finances")
	financesRoutes.Use(middleware.JWTAuth(cfg.JWTSecret), middleware.RequireConsent(s, "v1.0"), middleware.RequireAdministracio(s))
	{
		// Configuració i Mestres
		financesRoutes.GET("/configuracio", financesHandler.GetConfiguracioEmpresa)
		financesRoutes.PUT("/configuracio", financesHandler.UpdateConfiguracioEmpresa)
		financesRoutes.GET("/impostos", financesHandler.ListImpostos)
		financesRoutes.POST("/impostos", financesHandler.CreateImpost)
		financesRoutes.PUT("/impostos/:id", financesHandler.UpdateImpost)
		financesRoutes.DELETE("/impostos/:id", financesHandler.DeleteImpost)

		financesRoutes.GET("/series", financesHandler.ListSeries)
		financesRoutes.POST("/series", financesHandler.CreateSerie)
		financesRoutes.PUT("/series/:id", financesHandler.UpdateSerie)

		financesRoutes.GET("/unitats-negoci", financesHandler.ListUnitatsNegoci)
		financesRoutes.POST("/unitats-negoci", financesHandler.CreateUnitatNegoci)
		financesRoutes.PUT("/unitats-negoci/:id", financesHandler.UpdateUnitatNegoci)

		financesRoutes.GET("/clients", financesHandler.ListClients)
		financesRoutes.POST("/clients", financesHandler.CreateClient)
		financesRoutes.PUT("/clients/:id", financesHandler.UpdateClient)
		financesRoutes.POST("/clients/sync-atletes", financesHandler.SyncAtletesToClients)

		financesRoutes.GET("/proveidors", financesHandler.ListProveidors)
		financesRoutes.POST("/proveidors", financesHandler.CreateProveidor)
		financesRoutes.PUT("/proveidors/:id", financesHandler.UpdateProveidor)

		financesRoutes.GET("/articles", financesHandler.ListArticles)
		financesRoutes.POST("/articles", financesHandler.CreateArticle)
		financesRoutes.PUT("/articles/:id", financesHandler.UpdateArticle)

		// Operativa Vendes, Subscripcions i Camps
		financesRoutes.GET("/subscripcions", financesHandler.ListSubscripcions)
		financesRoutes.POST("/subscripcions", financesHandler.CreateSubscripcio)
		financesRoutes.PUT("/subscripcions/:id", financesHandler.UpdateSubscripcio)
		financesRoutes.POST("/subscripcions/generar-remesa", financesHandler.BatchGenerateSubscripcions)

		financesRoutes.GET("/plans-camp", financesHandler.ListPlansCamp)
		financesRoutes.POST("/plans-camp", financesHandler.CreatePlaCamp)
		financesRoutes.POST("/plans-camp/fites/:fita_id/facturar", financesHandler.FacturarCampFita)

		financesRoutes.GET("/factures", financesHandler.ListFacturesVenda)
		financesRoutes.GET("/factures/:id", financesHandler.GetFacturaVenda)
		financesRoutes.POST("/factures", financesHandler.CreateFacturaVenda)
		financesRoutes.PUT("/factures/:id", financesHandler.UpdateFacturaVenda)
		financesRoutes.DELETE("/factures/:id", financesHandler.DeleteFacturaVenda)
		financesRoutes.POST("/factures/:id/emetre", financesHandler.EmetreFacturaVenda)
		financesRoutes.POST("/factures/:id/conciliar", financesHandler.ConciliarFacturaVenda)
		financesRoutes.POST("/factures/:id/marcar-impagada", financesHandler.MarcarImpagadaFacturaVenda)
		financesRoutes.POST("/factures/:id/abonament", financesHandler.CrearAbonamentFacturaVenda)
		financesRoutes.PATCH("/factures/:id/entrenador", financesHandler.UpdateFacturaVendaEntrenador)
		financesRoutes.PATCH("/factures/:id/liquidada", financesHandler.ToggleFacturaVendaLiquidada)
		financesRoutes.GET("/factures/:id/cobraments", financesHandler.ListFacturaCobraments)
		financesRoutes.POST("/factures/:id/cobraments", financesHandler.CreateFacturaCobrament)
		financesRoutes.DELETE("/factures/:id/cobraments/:cobrament_id", financesHandler.DeleteFacturaCobrament)

		// Compres i Despeses
		financesRoutes.GET("/compres", financesHandler.ListCompres)
		financesRoutes.POST("/compres", financesHandler.CreateCompra)
		financesRoutes.PUT("/compres/:id", financesHandler.UpdateCompra)
		financesRoutes.DELETE("/compres/:id", financesHandler.DeleteCompra)
		financesRoutes.POST("/compres/:id/conciliar", financesHandler.ConciliarCompra)
		financesRoutes.POST("/upload", financesHandler.UploadDocument)

		financesRoutes.GET("/despeses", financesHandler.ListDespeses)
		financesRoutes.POST("/despeses", financesHandler.CreateDespesa)
		financesRoutes.PUT("/despeses/:id", financesHandler.UpdateDespesa)
		financesRoutes.DELETE("/despeses/:id", financesHandler.DeleteDespesa)
		financesRoutes.POST("/despeses/:id/conciliar", financesHandler.ConciliarDespesa)

		financesRoutes.GET("/recurrents-sortida", financesHandler.ListRecurrentsSortida)
		financesRoutes.POST("/recurrents-sortida", financesHandler.CreateRecurrentSortida)
		financesRoutes.DELETE("/recurrents-sortida/:id", financesHandler.DeleteRecurrentSortida)

		// Informes Analítics i Tresoreria
		financesRoutes.GET("/informes/resultats", financesHandler.GetInformeResultats)
		financesRoutes.GET("/informes/resultats/csv", financesHandler.ExportInformeCSV)
		financesRoutes.GET("/tresoreria/cashflow", financesHandler.GetCashflowForecast)
		financesRoutes.GET("/tresoreria/dynamic-cashflow", financesHandler.GetDynamicCashflow)
		financesRoutes.GET("/comissions-entrenadors", financesHandler.ListEntrenadorComissions)
		financesRoutes.POST("/comissions-entrenadors", financesHandler.CreateEntrenadorComissio)
		financesRoutes.PUT("/comissions-entrenadors/:id", financesHandler.UpdateEntrenadorComissio)
		financesRoutes.DELETE("/comissions-entrenadors/:id", financesHandler.DeleteEntrenadorComissio)

		financesRoutes.GET("/liquidacio-entrenadors", financesHandler.GetLiquidacioEntrenadors)
		financesRoutes.GET("/liquidacio-entrenadors/tancades", financesHandler.ListLiquidacionsTancades)
		financesRoutes.POST("/liquidacio-entrenadors/tancar", financesHandler.TancarLiquidacioEntrenador)
		financesRoutes.DELETE("/liquidacio-entrenadors/:id", financesHandler.ReobrirLiquidacioEntrenador)
		financesRoutes.GET("/liquidacio-entrenadors/csv", financesHandler.ExportLiquidacioEntrenadorsCSV)
		financesRoutes.GET("/avisos-cobrament/preview", financesHandler.PreviewAvisosCobrament)
		financesRoutes.POST("/avisos-cobrament/executar", financesHandler.ExecutarAvisosCobrament)

		// Gestió Econòmica d'Atletes & Graella Periòdica
		financesRoutes.GET("/atletes/:id/economica", financesHandler.GetAtletaEconomica)
		financesRoutes.PUT("/atletes/:id/economica", financesHandler.UpdateAtletaEconomica)
		financesRoutes.PATCH("/atletes/:id/pausa-facturacio", financesHandler.UpdateAtletaPausaFacturacio)
		financesRoutes.GET("/graella-mes", financesHandler.GetGraellaMes)
		financesRoutes.POST("/graella-mes/emetre", financesHandler.EmetreGraella)
		financesRoutes.POST("/despeses/generar-recurrents", financesHandler.GenerarDespesesRecurrentsMes)

		// Conciliació Bancària Semi-Automàtica BBVA
		financesRoutes.POST("/conciliacio-bancaria/importar-csv", financesHandler.ImportarMovimentsBancarisCSV)
		financesRoutes.GET("/conciliacio-bancaria/moviments", financesHandler.ListMovimentsBancaris)
		financesRoutes.POST("/conciliacio-bancaria/moviments/:id/conciliar", financesHandler.ConciliarMovimentBancari)
		financesRoutes.POST("/conciliacio-bancaria/conciliar-verds", financesHandler.ConciliarMovimentsVerdsBatch)
		financesRoutes.PATCH("/conciliacio-bancaria/moviments/:id/ignorar", financesHandler.ToggleIgnorarMovimentBancari)
		financesRoutes.POST("/conciliacio-bancaria/moviments/:id/desfer", financesHandler.DesferConciliacioMovimentBancari)
		financesRoutes.GET("/conciliacio-bancaria/alies", financesHandler.ListConciliacioAlies)
		financesRoutes.DELETE("/conciliacio-bancaria/alies/:id", financesHandler.DeleteConciliacioAlies)
	}

	// Factures per a l'Atleta i descàrrega PDF
	authenticated.GET("/atletes/factures", financesHandler.ListFacturesMe)
	authenticated.GET("/perfil/factures", financesHandler.ListFacturesMe)
	authenticated.GET("/perfil/facturacio", financesHandler.GetMyFacturacio)
	authenticated.PUT("/perfil/facturacio", financesHandler.UpdateMyFacturacio)
	authenticated.GET("/finances/factures/:id/pdf", financesHandler.DownloadFacturaPDF)

	// Mòdul Acadèmia TrainEE (Lectura per a usuaris autenticats + Backoffice per a editors/admin)
	authenticated.GET("/academia/categories", academiaHandler.ListCategories)
	authenticated.GET("/academia/llicons", academiaHandler.ListLlicons)
	authenticated.GET("/academia/llicons/:id", academiaHandler.GetLlico)
	authenticated.POST("/academia/llicons/:id/videos/:videoId/progres", academiaHandler.RecordVideoProgres)
	authenticated.POST("/academia/llicons/:id/completar", academiaHandler.MarkLlicoCompletada)
	authenticated.PUT("/academia/llicons/:id/checklist", academiaHandler.UpdateChecklistProgress)

	academiaEditorRoutes := api.Group("/academia/gestio")
	academiaEditorRoutes.Use(middleware.JWTAuth(cfg.JWTSecret), middleware.RequireConsent(s, "v1.0"), middleware.RequireEditorAcademia(s))
	{
		academiaEditorRoutes.POST("/categories", academiaHandler.CreateCategoria)
		academiaEditorRoutes.DELETE("/categories/:id", academiaHandler.DeleteCategoria)
		academiaEditorRoutes.POST("/presign-video", academiaHandler.PresignVideoUpload)
		academiaEditorRoutes.POST("/upload-asset", academiaHandler.UploadAsset)
		academiaEditorRoutes.POST("/llicons", academiaHandler.CreateLlico)
		academiaEditorRoutes.PUT("/llicons/:id", academiaHandler.UpdateLlico)
		academiaEditorRoutes.DELETE("/llicons/:id", academiaHandler.DeleteLlico)
		academiaEditorRoutes.POST("/llicons/:id/regenerar-magic-token", academiaHandler.RegenerarMagicToken)
		academiaEditorRoutes.GET("/llicons/:id/analitica", academiaHandler.GetAnaliticaLlico)
	}

	publicRoutes := api.Group("/public")
	{
		publicRoutes.GET("/forms/:id", h.PublicGetForm)
		publicRoutes.GET("/forms/:id/preview", h.PublicFormOGPreview)
		publicRoutes.POST("/forms/:id/submit", middleware.OptionalJWTAuth(cfg.JWTSecret), h.SubmitFormResponse)

		// Magic Links públics d'Acadèmia (amb porta Nom + Email quan no hi ha sessió iniciada)
		publicRoutes.GET("/academia/:token", middleware.OptionalJWTAuth(cfg.JWTSecret), academiaHandler.PublicGetMagicLlico)
		publicRoutes.POST("/academia/:token/desbloquejar", academiaHandler.PublicUnlockMagicLlico)
		publicRoutes.POST("/academia/:token/videos/:videoId/progres", middleware.OptionalJWTAuth(cfg.JWTSecret), academiaHandler.PublicRecordVideoProgres)

		// Enllaços públics de Sortides del Club (Inscripció externs, 2 tracks GPX i Àlbum Hoffman)
		publicRoutes.GET("/club/sortides/:token", middleware.OptionalJWTAuth(cfg.JWTSecret), clubSortidesHandler.PublicGetSortida)
		publicRoutes.GET("/club/sortides/:token/modalitats/:modalitatId/gpx", clubSortidesHandler.PublicGetModalitatGPX)
		publicRoutes.POST("/club/sortides/:token/inscriure", clubSortidesHandler.PublicInscriureExtern)
		publicRoutes.POST("/club/sortides/:token/cancelar", clubSortidesHandler.PublicCancelarExtern)
		publicRoutes.POST("/club/sortides/:token/fotos/presign", clubSortidesHandler.PublicPresignFoto)
		publicRoutes.POST("/club/sortides/:token/fotos/upload", clubSortidesHandler.PublicUploadFotoDirect)
		publicRoutes.POST("/club/sortides/:token/fotos", clubSortidesHandler.PublicAddFoto)
		publicRoutes.DELETE("/club/sortides/:token/fotos/:fotoId", clubSortidesHandler.PublicDeleteFoto)

		// Enllaços públics de Training Camps
		publicRoutes.GET("/club/camps/:token", middleware.OptionalJWTAuth(cfg.JWTSecret), clubCampsHandler.PublicGetCamp)
		publicRoutes.GET("/club/camps/:token/nivells/:nivellId/gpx", clubCampsHandler.PublicGetNivellGPX)
		publicRoutes.POST("/club/camps/:token/inscriure", clubCampsHandler.PublicInscriureExtern)
		publicRoutes.POST("/club/camps/:token/cancelar", clubCampsHandler.PublicCancelarExtern)
	}

	// Mòdul Club · Sortides Mensuals (Trainees autenticats + Backoffice Entrenadors/Admin)
	authenticated.GET("/club/sortides", clubSortidesHandler.ListSortides)
	authenticated.GET("/club/sortides/:id", clubSortidesHandler.GetSortida)
	authenticated.GET("/club/sortides/:id/modalitats/:modalitatId/gpx", clubSortidesHandler.GetModalitatGPX)
	authenticated.POST("/club/sortides/:id/inscriure", clubSortidesHandler.InscriureIntern)
	authenticated.DELETE("/club/sortides/:id/inscriure", clubSortidesHandler.CancelarInscripcioInterna)
	authenticated.POST("/club/sortides/:id/fotos/presign", clubSortidesHandler.PresignFotoIntern)
	authenticated.POST("/club/sortides/:id/fotos/upload", clubSortidesHandler.UploadFotoDirectIntern)
	authenticated.POST("/club/sortides/:id/fotos", clubSortidesHandler.AddFotoIntern)
	authenticated.DELETE("/club/sortides/:id/fotos/:fotoId", clubSortidesHandler.DeleteFotoIntern)

	// Mòdul Club · Training Camps
	authenticated.GET("/club/camps", clubCampsHandler.ListCamps)
	authenticated.GET("/club/camps/:id", clubCampsHandler.GetCamp)
	authenticated.GET("/club/camps/:id/nivells/:nivellId/gpx", clubCampsHandler.GetNivellGPX)
	authenticated.POST("/club/camps/:id/inscriure", clubCampsHandler.InscriureIntern)
	authenticated.DELETE("/club/camps/:id/inscriure", clubCampsHandler.CancelarInscripcioInterna)
	authenticated.POST("/club/camps/:id/fotos/presign", clubCampsHandler.PresignFotoIntern)
	authenticated.POST("/club/camps/:id/fotos/upload", clubCampsHandler.UploadFotoDirectIntern)
	authenticated.POST("/club/camps/:id/fotos", clubCampsHandler.AddFotoIntern)
	authenticated.DELETE("/club/camps/:id/fotos/:fotoId", clubCampsHandler.DeleteFotoIntern)

	// Mòdul Unificat Club · Compartir Cotxe
	authenticated.GET("/club/carpool/events", clubCarpoolHandler.ListEvents)
	authenticated.GET("/club/carpool/:tipus/:eventId", clubCarpoolHandler.GetEventDetail)
	authenticated.PUT("/club/carpool/:tipus/:eventId/me", clubCarpoolHandler.UpsertMyCarpool)
	authenticated.DELETE("/club/carpool/:tipus/:eventId/me", clubCarpoolHandler.DeleteMyCarpool)
	authenticated.POST("/club/carpool/:tipus/:eventId/solicituds/:entryId/respondre", clubCarpoolHandler.RespondCarpoolRequest)

	// Missatgeria Interna i Notificacions Push (Autenticats)
	authenticated.GET("/missatges/usuaris", missatgesHandler.SearchUsers)
	authenticated.GET("/missatges/converses", missatgesHandler.ListConverses)
	authenticated.GET("/missatges/unread-count", missatgesHandler.GetUnreadCount)
	authenticated.POST("/missatges/converses", missatgesHandler.CreateOrGetConversa)
	authenticated.GET("/missatges/converses/:id", missatgesHandler.GetConversaMessages)
	authenticated.POST("/missatges/converses/:id/missatges", missatgesHandler.SendMessage)
	authenticated.GET("/push/vapid-public-key", missatgesHandler.GetVAPIDPublicKey)
	authenticated.GET("/push/subscriptions", missatgesHandler.ListPushSubscriptions)
	authenticated.POST("/push/subscriptions", missatgesHandler.UpsertPushSubscription)
	authenticated.DELETE("/push/subscriptions", missatgesHandler.DeletePushSubscription)
	authenticated.POST("/push/test", missatgesHandler.SendTestPush)

	clubGestioRoutes := api.Group("/club/gestio")
	clubGestioRoutes.Use(middleware.JWTAuth(cfg.JWTSecret), middleware.RequireConsent(s, "v1.0"), middleware.RequireRole("entrenador"))
	{
		clubGestioRoutes.POST("/sortides", clubSortidesHandler.CreateSortida)
		clubGestioRoutes.PUT("/sortides/:id", clubSortidesHandler.UpdateSortida)
		clubGestioRoutes.DELETE("/sortides/:id", clubSortidesHandler.DeleteSortida)
		clubGestioRoutes.DELETE("/sortides/:id/fotos", clubSortidesHandler.DeleteFotosBatch)
		clubGestioRoutes.POST("/upload-r2", clubSortidesHandler.UploadGestioAssetR2)
		clubGestioRoutes.GET("/sortides/:id/coordinacio", clubSortidesHandler.GetCoordinacio)
		clubGestioRoutes.PATCH("/inscripcions/:inscripcioId/assignar-cotxe", clubSortidesHandler.AssignarCotxeManual)
		clubGestioRoutes.PATCH("/carpool/:tipus/:eventId/assignar/:entryId", clubCarpoolHandler.AssignManual)
		clubGestioRoutes.GET("/externs", clubSortidesHandler.ListExterns)
		clubGestioRoutes.PATCH("/externs/:externId", clubSortidesHandler.UpdateExtern)
		clubGestioRoutes.GET("/externs/export-csv", clubSortidesHandler.ExportExternsCSV)
		clubGestioRoutes.POST("/camps", clubCampsHandler.CreateCamp)
		clubGestioRoutes.PUT("/camps/:id", clubCampsHandler.UpdateCamp)
		clubGestioRoutes.DELETE("/camps/:id", clubCampsHandler.DeleteCamp)
		clubGestioRoutes.DELETE("/camps/:id/fotos", clubCampsHandler.DeleteFotosBatch)
		clubGestioRoutes.GET("/camps/:id/estudi", clubCampsHandler.GetEstudi)
		clubGestioRoutes.POST("/camps/:id/inscripcions/:inscripcioId/facturar", clubCampsHandler.FacturarInscripcio)
		clubGestioRoutes.POST("/camps/:id/compres", clubCampsHandler.CreateCompra)
		clubGestioRoutes.DELETE("/camps/:id/compres/:compraId", clubCampsHandler.UnlinkCompra)
	}

	authenticated.GET("/competicions/:id", h.GetCompeticio)
	authenticated.GET("/tests/:id", h.GetTest)

	addr := ":" + cfg.Port
	log.Printf("Servidor iniciat a %s (env: %s)", addr, cfg.Env)
	if err := r.Run(addr); err != nil {
		log.Fatalf("Error iniciant el servidor: %v", err)
	}
}
