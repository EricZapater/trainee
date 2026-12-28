package jobs

import (
	"context"
	"fmt"
	"log"
	"time"

	"trainee-backend/internal/store"
)



// GenerateUpcomingWeeks calculates the next Monday (+1 week) in Europe/Madrid and creates the week
func GenerateUpcomingWeeks(s store.Store) error {
	_, err := GenerateUpcomingWeeksWithSummary(s)
	return err
}

func GenerateUpcomingWeeksWithSummary(s store.Store) (string, error) {
	ctx := context.Background()

	loc, errLoc := time.LoadLocation("Europe/Madrid")
	now := time.Now()
	if errLoc == nil {
		now = now.In(loc)
	}

	// Calculem els dies fins al proper dilluns (+1 setmana real)
	daysUntilMonday := (int(time.Monday) - int(now.Weekday()) + 7) % 7
	if daysUntilMonday == 0 {
		daysUntilMonday = 7
	}

	targetDate := now.AddDate(0, 0, daysUntilMonday)
	weekStart := targetDate.Format("2006-01-02")

	log.Printf("[CRON] Target week_start calculat: %s (now=%s)", weekStart, now.Format(time.RFC3339))

	// Obtenim tots els entrenadors per crear-los la setmana
	entrenadors, err := s.ListEntrenadors(ctx)
	if err != nil {
		errStr := err.Error()
		s.AddSystemLog(ctx, "cron_week_generator", "ERROR", "Error llistant entrenadors al generador de setmanes", &errStr)
		return "", err
	}

	count := 0
	for _, e := range entrenadors {
		err := s.EnsureManagedWeekExists(ctx, e.ID, weekStart, "oberta")
		if err != nil {
			log.Printf("[CRON] Error assegurant setmana per a l'entrenador %s: %v", e.ID, err)
			continue
		}
		count++
	}

	resum := fmt.Sprintf("S'han generat les setmanes obertes per a %d entrenadors (data: %s).", count, weekStart)
	log.Printf("[CRON] %s", resum)
	s.AddSystemLog(ctx, "cron_week_generator", "INFO", resum, nil)

	return resum, nil
}
