package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-migrate/migrate/v4"
	_ "github.com/golang-migrate/migrate/v4/database/pgx/v5"
	"github.com/golang-migrate/migrate/v4/source/iofs"

	"trainee-backend/config"
	"trainee-backend/internal/auth"
	"trainee-backend/internal/brevo"
	"trainee-backend/internal/handlers"
	"trainee-backend/internal/jobs"
	"trainee-backend/internal/mailer"
	"trainee-backend/internal/middleware"
	"trainee-backend/internal/models"
	"trainee-backend/internal/observability"
	"trainee-backend/internal/store"
	"trainee-backend/internal/uploader"
	"trainee-backend/internal/webpush"
	"trainee-backend/migrations"
)

func buildMigrateURL(dbURL string) string {
	lower := strings.ToLower(dbURL)
	migrateURL := dbURL
	switch {
	case strings.HasPrefix(lower, "postgresql://"):
		migrateURL = "pgx5://" + dbURL[len("postgresql://"):]
	case strings.HasPrefix(lower, "postgres://"):
		migrateURL = "pgx5://" + dbURL[len("postgres://"):]
	}
	if strings.Contains(migrateURL, "?") {
		migrateURL += "&x-migrations-table=schema_migrations"
	} else {
		migrateURL += "?x-migrations-table=schema_migrations"
	}
	return migrateURL
}

func runMigrations(dbURL string) error {
	migrateURL := buildMigrateURL(dbURL)

	source, err := iofs.New(migrations.FS, ".")
	if err != nil {
		return fmt.Errorf("error creant la font de migracions: %w", err)
	}

	m, err := migrate.NewWithSourceInstance("iofs", source, migrateURL)
	if err != nil {
		return fmt.Errorf("error inicialitzant les migracions: %w", err)
	}
	defer func() {
		_, _ = m.Close()
	}()

	version, dirty, errVer := m.Version()
	if errVer == nil && dirty {
		return fmt.Errorf("base de dades en estat dirty a la versió %d; revisa i corregeix schema_migrations manualment abans d'arrencar", version)
	}

	if err := m.Up(); err != nil && err != migrate.ErrNoChange {
		return fmt.Errorf("error executant les migracions: %w", err)
	}

	return nil
}

func main() {
	cfg := config.Load()
	logger := observability.InitLogger(cfg.Env, cfg.LogFormat, cfg.LogLevel)
	metricsReg := observability.NewRegistry("trainee-backend", cfg.Env)

	if err := cfg.Validate(); err != nil {
		slog.Error("invalid_config", slog.Any("error", err))
		os.Exit(1)
	}

	slog.Info("running_migrations")
	if err := runMigrations(cfg.DBURL); err != nil {
		slog.Error("migration_failed", slog.Any("error", err))
		os.Exit(1)
	}
	slog.Info("migrations_completed")

	ctx := context.Background()
	s, err := store.NewPostgresStore(ctx, cfg.DBURL)
	if err != nil {
		slog.Error("database_connect_failed", slog.Any("error", err))
		os.Exit(1)
	}
	defer s.Close()
	metricsReg.SetDBPoolProvider(func() observability.DBPoolSnapshot {
		st := s.PoolStats()
		if st == nil {
			return observability.DBPoolSnapshot{}
		}
		return observability.DBPoolSnapshot{
			AcquiredConns:        st.AcquiredConns(),
			IdleConns:            st.IdleConns(),
			TotalConns:           st.TotalConns(),
			MaxConns:             st.MaxConns(),
			AcquireCount:         st.AcquireCount(),
			EmptyAcquireCount:    st.EmptyAcquireCount(),
			CanceledAcquireCount: st.CanceledAcquireCount(),
		}
	})

	if cfg.BrevoAPIKey != "" {
		b := brevo.NewService(cfg.BrevoAPIKey)
		s.SetBrevo(b)
	}

	if cfg.DisableMail {
		slog.Info("mailing_disabled_for_env")
	}

	// Inicialitzar JobManager (substitueix cron antic)
	mailService := mailer.NewMailer(cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUser, cfg.SMTPPass)
	jm := jobs.NewJobManager(s, mailService, cfg.JWTSecret)
	if cfg.DisableJobs {
		slog.Info("cron_jobs_disabled_for_env")
	} else {
		if err := jm.Start(); err != nil {
			slog.Warn("job_manager_start_failed", slog.Any("error", err))
		}
	}

	fileUploader, err := uploader.NewUploader()
	if err != nil {
		slog.Error("uploader_init_failed", slog.Any("error", err))
		os.Exit(1)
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

	var pushService *webpush.Service
	if cfg.DisableWebPush {
		slog.Info("webpush_disabled_for_env")
	} else {
		var errPush error
		pushService, errPush = webpush.NewService(ctx, s, cfg.VAPIDPublicKey, cfg.VAPIDPrivateKey, cfg.VAPIDSubject)
		if errPush != nil {
			slog.Warn("webpush_init_failed", slog.Any("error", errPush))
		}
	}
	jm.SetPushService(pushService)
	if !cfg.DisableJobs {
		go jm.EnsureCurrentYearSeriesOnStartup()
	}
	bgPool := jobs.NewWorkerPool(8, 256)
	metricsReg.SetWorkerPoolProvider(func() observability.WorkerPoolSnapshot {
		st := bgPool.Stats()
		return observability.WorkerPoolSnapshot{
			Queued:    st.Queued,
			Capacity:  st.Capacity,
			Submitted: st.Submitted,
			Fallbacks: st.Fallbacks,
			Panics:    st.Panics,
		}
	})
	missatgesHandler := handlers.NewMissatgesHandler(s, mailService, pushService, cfg.FrontendURL)
	missatgesHandler.SetWorkerPool(bgPool)
	clubSortidesHandler.SetWorkerPool(bgPool)
	financesHandler.SetWorkerPool(bgPool)
	h.SetWorkerPool(bgPool)
	clubSortidesHandler.Notifier = missatgesHandler
	clubCarpoolHandler.Notifier = missatgesHandler
	academiaHandler.Notifier = missatgesHandler
	financesHandler.Notifier = missatgesHandler
	h.Notifier = missatgesHandler
	statisticsHandler := handlers.NewStatisticsHandler(s)
	modulesHandler := handlers.NewModulesHandler(s)

	if cfg.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(middleware.RequestID())
	r.Use(metricsReg.GinMiddleware(logger))
	r.Use(middleware.SecurityHeaders())
	r.Use(middleware.CORS())

	// Serveix fitxers locals de pujada protegint directoris sensibles (finances/) i evitant llistat de directoris
	serveUpload := func(c *gin.Context) {
		rel := strings.TrimPrefix(c.Param("filepath"), "/")
		if rel == "" || strings.Contains(rel, "..") || strings.Contains(rel, "\\") {
			c.Status(http.StatusNotFound)
			return
		}
		cleanPath := filepath.Clean(filepath.Join("uploads", filepath.FromSlash(rel)))
		uploadsRoot := "uploads" + string(filepath.Separator)
		if !strings.HasPrefix(cleanPath, uploadsRoot) {
			c.Status(http.StatusForbidden)
			return
		}
		if strings.HasPrefix(rel, "finances/") {
			rawToken := auth.ExtractRequestToken(c)
			if rawToken == "" {
				c.JSON(http.StatusUnauthorized, gin.H{"error": "autenticació requerida per accedir a documents financers"})
				return
			}
			claims, err := auth.ValidateToken(rawToken, cfg.JWTSecret)
			if err != nil || claims.Rol == "magic_link" {
				c.JSON(http.StatusUnauthorized, gin.H{"error": "token invàlid o expirat"})
				return
			}
			sub, _ := claims.GetSubject()
			if claims.IssuedAt != nil && auth.IsTokenRevoked(sub, claims.IssuedAt.Time) {
				c.JSON(http.StatusUnauthorized, gin.H{"error": "sessió revocada"})
				return
			}
			if claims.Rol != "admin" {
				u, errU := s.GetUsuariByID(c.Request.Context(), sub)
				if errU != nil || u == nil || !u.Actiu || !u.EsAdministracio {
					c.JSON(http.StatusForbidden, gin.H{"error": "accés restringit a administració"})
					return
				}
			}
		}
		info, err := os.Stat(cleanPath)
		if err != nil || info.IsDir() {
			c.Status(http.StatusNotFound)
			return
		}
		c.Header("X-Content-Type-Options", "nosniff")
		c.File(cleanPath)
	}
	r.GET("/api/uploads/*filepath", serveUpload)
	r.HEAD("/api/uploads/*filepath", serveUpload)

	api := r.Group("/api")

	// Endpoint de health check (actiu a tots els entorns, inclòs PRO)
	healthHandler := func(c *gin.Context) {
		if err := s.Ping(c.Request.Context()); err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{
				"status":         "degraded",
				"database":       "disconnected",
				"uptime_seconds": metricsReg.UptimeSeconds(),
			})
			return
		}
		c.JSON(http.StatusOK, gin.H{
			"status":         "ok",
			"database":       "connected",
			"uptime_seconds": metricsReg.UptimeSeconds(),
		})
	}
	r.GET("/health", healthHandler)
	api.GET("/health", healthHandler)

	// Endpoint de mètriques (Prometheus 0.0.4 per defecte o JSON amb ?format=json / Accept: application/json)
	metricsHandler := metricsReg.Handler(cfg.MetricsToken)
	r.GET("/metrics", metricsHandler)
	api.GET("/metrics", metricsHandler)

	authLimiter := middleware.RateLimit(20, time.Minute)
	recoverLimiter := middleware.RateLimit(3, 15*time.Minute)
	resetLimiter := middleware.RateLimit(10, 15*time.Minute)
	api.POST("/auth/register", authLimiter, h.Register)
	api.POST("/auth/login", authLimiter, h.Login)
	api.POST("/auth/logout", h.Logout)
	api.POST("/auth/magic-login", authLimiter, h.MagicLogin)
	api.POST("/auth/recover-password", recoverLimiter, h.RecoverPassword)
	api.POST("/auth/reset-password", resetLimiter, h.ResetPasswordWithToken)
	api.POST("/admin/restore-session", authLimiter, adminHandler.RestoreAdminSession)
	api.GET("/entrenadors", h.ListEntrenadors)

	// Rutes que requereixen JWT però NO consentiment
	jwtOnly := api.Group("")
	jwtOnly.Use(middleware.JWTAuth(cfg.JWTSecret, s))
	{
		jwtOnly.GET("/auth/me", h.GetAuthMe)
		jwtOnly.GET("/usuaris/me", h.GetAuthMe)
		jwtOnly.POST("/auth/change-password", h.ChangePassword)
		jwtOnly.POST("/legal/consent", h.RecordLegalConsent)
	}

	authenticated := api.Group("")
	authenticated.Use(middleware.JWTAuth(cfg.JWTSecret, s), middleware.RequireConsent(s, "v1.0"))
	{
		authenticated.PATCH("/usuaris/me/idioma", h.UpdateIdioma)
		authenticated.PATCH("/usuaris/me/notificacions-tauler", h.UpdateNotificacionsTauler)
		authenticated.PUT("/usuaris/me", h.UpdateProfile)
		authenticated.GET("/modules", modulesHandler.GetActiveModules)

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
		// Bústia de Feedback i Suggeriments (lectura i creació per a tots els usuaris autenticats)
		authenticated.GET("/feedback", h.GetFeedbackTickets)
		authenticated.POST("/feedback", h.CreateFeedbackTicket)
	}


	adminAndEntrenador := authenticated.Group("")
	adminAndEntrenador.Use(middleware.RequireRole("entrenador"))
	{
		adminAndEntrenador.PATCH("/feedback/:id", h.UpdateFeedbackTicket)
	}

	entrenadorRoutes := api.Group("/entrenador")
	entrenadorRoutes.Use(middleware.JWTAuth(cfg.JWTSecret, s), middleware.RequireConsent(s, "v1.0"), middleware.RequireRole("entrenador"))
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
	adminRoutes.Use(middleware.JWTAuth(cfg.JWTSecret, s), middleware.RequireConsent(s, "v1.0"), middleware.RequireRole("admin"))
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
		adminRoutes.GET("/modules", modulesHandler.ListAdminModules)
		adminRoutes.PUT("/modules/:key", modulesHandler.UpdateAdminModule)
	}

	// Mòdul d'Estadístiques (Protegit: Admin o usuari amb es_estadistiques=true)
	statisticsRoutes := api.Group("/estadistiques")
	statisticsRoutes.Use(middleware.JWTAuth(cfg.JWTSecret, s), middleware.RequireConsent(s, "v1.0"), middleware.RequireStatistics(s))
	{
		statisticsRoutes.GET("/dashboard", statisticsHandler.GetDashboard)
	}

	// Mòdul d'Administració i Finances (Protegit: Admin o Entrenador amb es_administracio=true)
	financesRoutes := api.Group("/finances")
	financesRoutes.Use(middleware.JWTAuth(cfg.JWTSecret, s), middleware.RequireConsent(s, "v1.0"), middleware.RequireAdministracio(s))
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
		financesRoutes.POST("/series/obrir-exercici", financesHandler.RolloverSeriesAny)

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
	academiaRoutes := authenticated.Group("/academia")
	academiaRoutes.Use(middleware.RequireModuleAccess(s, models.ModuleKeyAcademia))
	{
		academiaRoutes.GET("/categories", academiaHandler.ListCategories)
		academiaRoutes.GET("/llicons", academiaHandler.ListLlicons)
		academiaRoutes.GET("/llicons/:id", academiaHandler.GetLlico)
		academiaRoutes.POST("/llicons/:id/videos/:videoId/progres", academiaHandler.RecordVideoProgres)
		academiaRoutes.POST("/llicons/:id/completar", academiaHandler.MarkLlicoCompletada)
		academiaRoutes.PUT("/llicons/:id/checklist", academiaHandler.UpdateChecklistProgress)
	}

	academiaEditorRoutes := api.Group("/academia/gestio")
	academiaEditorRoutes.Use(
		middleware.JWTAuth(cfg.JWTSecret, s),
		middleware.RequireConsent(s, "v1.0"),
		middleware.RequireModuleAccess(s, models.ModuleKeyAcademia),
		middleware.RequireEditorAcademia(s),
	)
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
		publicRoutes.POST("/forms/:id/submit", middleware.OptionalJWTAuth(cfg.JWTSecret, s), h.SubmitFormResponse)

		// Magic Links públics d'Acadèmia (amb porta Nom + Email quan no hi ha sessió iniciada)
		publicRoutes.GET("/academia/:token", middleware.RequireModuleEnabled(s, models.ModuleKeyAcademia), middleware.OptionalJWTAuth(cfg.JWTSecret, s), academiaHandler.PublicGetMagicLlico)
		publicRoutes.POST("/academia/:token/desbloquejar", middleware.RequireModuleEnabled(s, models.ModuleKeyAcademia), academiaHandler.PublicUnlockMagicLlico)
		publicRoutes.POST("/academia/:token/videos/:videoId/progres", middleware.RequireModuleEnabled(s, models.ModuleKeyAcademia), middleware.OptionalJWTAuth(cfg.JWTSecret, s), academiaHandler.PublicRecordVideoProgres)

		// Enllaços públics de Sortides del Club (Inscripció externs, 2 tracks GPX i Àlbum Hoffman)
		publicRoutes.GET("/club/sortides/:token", middleware.OptionalJWTAuth(cfg.JWTSecret, s), clubSortidesHandler.PublicGetSortida)
		publicRoutes.GET("/club/sortides/:token/modalitats/:modalitatId/gpx", clubSortidesHandler.PublicGetModalitatGPX)
		publicRoutes.POST("/club/sortides/:token/inscriure", clubSortidesHandler.PublicInscriureExtern)
		publicRoutes.POST("/club/sortides/:token/cancelar", clubSortidesHandler.PublicCancelarExtern)
		publicRoutes.POST("/club/sortides/:token/fotos/presign", clubSortidesHandler.PublicPresignFoto)
		publicRoutes.POST("/club/sortides/:token/fotos/upload", clubSortidesHandler.PublicUploadFotoDirect)
		publicRoutes.POST("/club/sortides/:token/fotos", clubSortidesHandler.PublicAddFoto)
		publicRoutes.DELETE("/club/sortides/:token/fotos/:fotoId", clubSortidesHandler.PublicDeleteFoto)

		// Enllaços públics de Training Camps
		publicRoutes.GET("/club/camps/:token", middleware.OptionalJWTAuth(cfg.JWTSecret, s), clubCampsHandler.PublicGetCamp)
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
	clubGestioRoutes.Use(middleware.JWTAuth(cfg.JWTSecret, s), middleware.RequireConsent(s, "v1.0"), middleware.RequireRole("entrenador"))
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
	srv := &http.Server{
		Addr:              addr,
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	sigCtx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	go func() {
		slog.Info("server_starting",
			slog.String("addr", addr),
			slog.String("log_format", cfg.LogFormat),
			slog.String("log_level", cfg.LogLevel),
			slog.Bool("metrics_token_configured", strings.TrimSpace(cfg.MetricsToken) != ""),
		)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("server_listen_failed", slog.Any("error", err))
			os.Exit(1)
		}
	}()

	<-sigCtx.Done()
	slog.Info("shutdown_signal_received")

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		slog.Warn("http_shutdown_warning", slog.Any("error", err))
	}
	jm.Stop()
	if err := bgPool.Shutdown(shutdownCtx); err != nil {
		slog.Warn("worker_pool_shutdown_warning", slog.Any("error", err))
	}
	slog.Info("server_stopped")
}
