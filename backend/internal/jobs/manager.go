package jobs

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strings"
	"sync"
	"time"

	"github.com/robfig/cron/v3"
	"trainee-backend/internal/mailer"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
)

type advisoryLocker interface {
	TryAdvisoryLockWork(ctx context.Context, lockKey string, fn func(ctx context.Context) error) (bool, error)
}

func (jm *JobManager) runWithCronLock(lockKey string, fn func() error) (bool, error) {
	if locker, ok := jm.store.(advisoryLocker); ok {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
		defer cancel()
		return locker.TryAdvisoryLockWork(ctx, lockKey, func(_ context.Context) error {
			return fn()
		})
	}
	return true, fn()
}

type JobManager struct {
	mu        sync.Mutex
	started   bool
	c         *cron.Cron
	store     store.Store
	mail      mailer.Mailer
	jwtSecret string

	weekEntryID           cron.EntryID
	reminderEntryID       cron.EntryID
	billingEntryID        cron.EntryID
	seriesRolloverEntryID cron.EntryID
	pushService           PushNotifier
}

func (jm *JobManager) SetPushService(p PushNotifier) {
	jm.mu.Lock()
	defer jm.mu.Unlock()
	jm.pushService = p
}

func (jm *JobManager) EnsureCurrentYearSeriesOnStartup() {
	jm.mu.Lock()
	push := jm.pushService
	jm.mu.Unlock()
	targetYear := time.Now().Year()
	ran, err := jm.runWithCronLock("cron_series_rollover", func() error {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
		defer cancel()
		_, errRun := RunAnnualSeriesRollover(ctx, jm.store, push, targetYear, false)
		return errRun
	})
	if !ran {
		log.Println("[CRON-SERIES] Una altra instància ja està comprovant les sèries anuals; ometent.")
		return
	}
	if err != nil {
		log.Printf("[CRON-SERIES] Error comprovant sèries anuals a l'arrencada (%d): %v", targetYear, err)
	}
}

func NewJobManager(s store.Store, mail mailer.Mailer, jwtSecret string) *JobManager {
	loc, err := time.LoadLocation("Europe/Madrid")
	if err != nil {
		log.Printf("[JobManager] Avís carregant Europe/Madrid, usant time.Local: %v", err)
		loc = time.Local
	}
	return &JobManager{
		c: cron.New(
			cron.WithLocation(loc),
			cron.WithChain(
				cron.Recover(cron.DefaultLogger),
				cron.SkipIfStillRunning(cron.DefaultLogger),
			),
		),
		store:     s,
		mail:      mail,
		jwtSecret: jwtSecret,
	}
}

func (jm *JobManager) RunWeekGeneratorNow() (string, error) {
	return GenerateUpcomingWeeksWithSummary(jm.store)
}

func (jm *JobManager) Start() error {
	jm.mu.Lock()
	if jm.started {
		jm.mu.Unlock()
		return nil
	}
	jm.c.Start()
	jm.started = true
	jm.mu.Unlock()

	if err := jm.ReloadWeekGenerator(); err != nil {
		log.Printf("[JobManager] Error carregant WeekGenerator: %v", err)
	}

	if err := jm.ReloadReminderCron(); err != nil {
		log.Printf("[JobManager] Error carregant ReminderCron: %v", err)
	}

	// Programar revisió diària d'avisos de cobrament a les 09:00h
	jm.mu.Lock()
	billingID, err := jm.c.AddFunc("0 9 * * *", func() {
		log.Println("[CRON-BILLING] Verificant dia límit de pagament...")
		ran, err := jm.runWithCronLock("cron_billing_reminders", func() error {
			return RunDailyBillingReminders(jm.store, jm.mail)
		})
		if !ran {
			log.Println("[CRON-BILLING] Una altra instància ja està executant la tasca; ometent.")
			return
		}
		if err != nil {
			log.Printf("[CRON-BILLING] Error executant avisos de cobrament: %v", err)
		}
	})
	if err != nil {
		log.Printf("[JobManager] Error programant BillingRemindersCron: %v", err)
	} else {
		jm.billingEntryID = billingID
		log.Println("[JobManager] BillingRemindersCron programat diàriament a les 09:00h.")
	}

	// Programar obertura automàtica de sèries de facturació l'1 de gener a les 00:05h
	rolloverID, err := jm.c.AddFunc("5 0 1 1 *", func() {
		targetYear := time.Now().Year()
		log.Printf("[CRON-SERIES] Obrint exercici fiscal %d...", targetYear)
		jm.mu.Lock()
		push := jm.pushService
		jm.mu.Unlock()
		ran, err := jm.runWithCronLock("cron_series_rollover", func() error {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
			defer cancel()
			_, errRun := RunAnnualSeriesRollover(ctx, jm.store, push, targetYear, false)
			return errRun
		})
		if !ran {
			log.Println("[CRON-SERIES] Una altra instància ja està executant la tasca; ometent.")
			return
		}
		if err != nil {
			errStr := err.Error()
			_ = jm.store.AddSystemLog(context.Background(), "cron_series_rollover", "ERROR", fmt.Sprintf("Error obrint exercici fiscal %d", targetYear), &errStr)
			log.Printf("[CRON-SERIES] Error obrint exercici fiscal %d: %v", targetYear, err)
		}
	})
	if err != nil {
		log.Printf("[JobManager] Error programant SeriesRolloverCron: %v", err)
	} else {
		jm.seriesRolloverEntryID = rolloverID
		log.Println("[JobManager] SeriesRolloverCron programat l'1 de gener a les 00:05h.")
	}
	jm.mu.Unlock()

	return nil
}

func (jm *JobManager) Stop() {
	jm.mu.Lock()
	if !jm.started {
		jm.mu.Unlock()
		return
	}
	jm.started = false
	ctx := jm.c.Stop()
	jm.mu.Unlock()
	<-ctx.Done()
}

// ReloadWeekGenerator llegeix la configuració i reprograma el cron
func (jm *JobManager) ReloadWeekGenerator() error {
	jm.mu.Lock()
	defer jm.mu.Unlock()

	if !jm.started {
		return nil
	}

	// 1. Eliminar la tasca existent si n'hi ha
	if jm.weekEntryID != 0 {
		jm.c.Remove(jm.weekEntryID)
		jm.weekEntryID = 0
	}

	// 2. Llegir configuració
	ctx := context.Background()
	val, err := jm.store.GetSystemSetting(ctx, "cron_week_generator")
	if err != nil {
		return fmt.Errorf("error llegint cron_week_generator: %w", err)
	}

	var cfg models.CronConfig
	if val != nil {
		if err := json.Unmarshal(val, &cfg); err != nil {
			return fmt.Errorf("error unmarshaling cron_week_generator: %w", err)
		}
	} else {
		// Default
		cfg = models.CronConfig{Time: "00:00", Days: []int{1}, Enabled: true}
	}

	if !cfg.Enabled {
		log.Println("[JobManager] WeekGenerator està deshabilitat.")
		return nil
	}

	cronExpr := buildCronExpression(cfg)
	log.Printf("[JobManager] Programant WeekGenerator amb expressió: %s", cronExpr)

	id, err := jm.c.AddFunc(cronExpr, func() {
		log.Println("[CRON] Executant generador de setmanes...")
		ran, err := jm.runWithCronLock("cron_week_generator", func() error {
			return GenerateUpcomingWeeks(jm.store)
		})
		if !ran {
			log.Println("[CRON] WeekGenerator ja en execució en una altra instància; ometent.")
			return
		}
		if err != nil {
			errStr := err.Error()
			_ = jm.store.AddSystemLog(context.Background(), "cron_week_generator", "ERROR", "Error generant setmanes", &errStr)
			log.Printf("[CRON] Error generant setmanes: %v", err)
		} else {
			log.Println("[CRON] Generació de setmanes completada.")
		}
	})

	if err != nil {
		return fmt.Errorf("error afegint cron func per WeekGenerator: %w", err)
	}
	jm.weekEntryID = id

	return nil
}

// ReloadReminderCron llegeix la configuració i reprograma el cron
func (jm *JobManager) ReloadReminderCron() error {
	jm.mu.Lock()
	defer jm.mu.Unlock()

	if !jm.started {
		return nil
	}

	if jm.reminderEntryID != 0 {
		jm.c.Remove(jm.reminderEntryID)
		jm.reminderEntryID = 0
	}

	ctx := context.Background()
	val, err := jm.store.GetSystemSetting(ctx, "cron_reminder_generator")
	if err != nil {
		return fmt.Errorf("error llegint cron_reminder_generator: %w", err)
	}

	var cfg models.CronConfig
	if val != nil {
		if err := json.Unmarshal(val, &cfg); err != nil {
			return fmt.Errorf("error unmarshaling cron_reminder_generator: %w", err)
		}
	} else {
		// Default
		cfg = models.CronConfig{Time: "06:00", Days: []int{3, 4, 5}, Enabled: true}
	}

	if !cfg.Enabled {
		log.Println("[JobManager] ReminderCron està deshabilitat.")
		return nil
	}

	cronExpr := buildCronExpression(cfg)
	log.Printf("[JobManager] Programant ReminderCron amb expressió: %s", cronExpr)

	id, err := jm.c.AddFunc(cronExpr, func() {
		log.Println("[CRON] Executant enviament de recordatoris de planificació setmanal...")
		ran, err := jm.runWithCronLock("cron_reminder_generator", func() error {
			_ = jm.store.AddSystemLog(context.Background(), "cron_reminder", "INFO", "Iniciant enviament de recordatoris", nil)
			return GenerateReminders(jm.store, jm.mail, jm.jwtSecret)
		})
		if !ran {
			log.Println("[CRON] ReminderCron ja en execució en una altra instància; ometent.")
			return
		}
		if err != nil {
			errStr := err.Error()
			_ = jm.store.AddSystemLog(context.Background(), "cron_reminder", "ERROR", "Error enviant recordatoris", &errStr)
			log.Printf("[CRON] Error enviant recordatoris: %v", err)
		} else {
			log.Println("[CRON] Enviament de recordatoris completat.")
		}
	})

	if err != nil {
		return fmt.Errorf("error afegint cron func per ReminderCron: %w", err)
	}
	jm.reminderEntryID = id

	return nil
}

// buildCronExpression transforma models.CronConfig a string tipus "0 6 * * 3,4,5"
func buildCronExpression(cfg models.CronConfig) string {
	parts := strings.Split(cfg.Time, ":")
	hour := "0"
	minute := "0"
	if len(parts) == 2 {
		hour = parts[0]
		// Retallem zeros a l'esquerra si no es 0
		if strings.HasPrefix(hour, "0") && len(hour) > 1 {
			hour = hour[1:]
		}
		minute = parts[1]
		if strings.HasPrefix(minute, "0") && len(minute) > 1 {
			minute = minute[1:]
		}
	}

	daysStr := "*"
	if len(cfg.Days) > 0 {
		var dStr []string
		for _, d := range cfg.Days {
			dStr = append(dStr, fmt.Sprintf("%d", d))
		}
		daysStr = strings.Join(dStr, ",")
	}

	return fmt.Sprintf("%s %s * * %s", minute, hour, daysStr)
}
