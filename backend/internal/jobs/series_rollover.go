package jobs

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
	"trainee-backend/internal/webpush"
)

type PushNotifier interface {
	NotifyUser(usuariID string, payload webpush.PushPayload)
}

// RunAnnualSeriesRollover clona de forma idempotent les sèries actives de l'any anterior cap a targetYear,
// actualitza les sèries per defecte de les unitats de negoci i envia una notificació Push als administradors
// i entrenadors amb permís d'administració recordant que cal tancar manualment les sèries de l'any anterior.
func RunAnnualSeriesRollover(ctx context.Context, s store.Store, push PushNotifier, targetYear int, forceNotify bool) (*models.FinSeriesRolloverResult, error) {
	if targetYear <= 0 {
		targetYear = time.Now().Year()
	}

	res, err := s.RolloverFinSeriesForYear(ctx, targetYear)
	if err != nil {
		return nil, err
	}

	if res == nil || res.SeriesAnteriorsObertes == 0 {
		return res, nil
	}

	shouldNotify := len(res.SeriesCreades) > 0 || res.UnitatsActualitzades > 0 || forceNotify
	if !shouldNotify {
		return res, nil
	}

	pushKey := fmt.Sprintf("fin_series_rollover_push_%d", targetYear)
	if !forceNotify {
		if existing, errGet := s.GetSystemSetting(ctx, pushKey); errGet == nil && len(existing) > 0 {
			return res, nil
		}
	}

	userIDs, errUsers := s.ListAdminFinanceUserIDs(ctx)
	if errUsers != nil {
		log.Printf("[CRON-SERIES] Error obtenint usuaris d'administració per enviar push: %v", errUsers)
	} else if push != nil && len(userIDs) > 0 {
		payload := webpush.PushPayload{
			Title: fmt.Sprintf("📅 Sèries de facturació %d creades", targetYear),
			Body: fmt.Sprintf(
				"S'han creat %d sèries noves per al %d i s'han actualitzat les sèries per defecte. Recorda tancar manualment les %d sèries actives del %d quan acabis l'exercici anterior.",
				len(res.SeriesCreades), targetYear, res.SeriesAnteriorsObertes, res.SourceYear,
			),
			URL: "/finances?tab=config",
			Tag: fmt.Sprintf("fin-series-rollover-%d", targetYear),
		}
		for _, uid := range userIDs {
			push.NotifyUser(uid, payload)
		}
	}

	stamp, _ := json.Marshal(map[string]any{
		"notified_at":              time.Now().Format(time.RFC3339),
		"target_year":              targetYear,
		"source_year":              res.SourceYear,
		"series_creades":           len(res.SeriesCreades),
		"unitats_actualitzades":    res.UnitatsActualitzades,
		"series_anteriors_obertes": res.SeriesAnteriorsObertes,
		"recipients":               len(userIDs),
	})
	_ = s.UpdateSystemSetting(ctx, pushKey, stamp)

	detail := string(stamp)
	_ = s.AddSystemLog(ctx, "cron_series_rollover", "INFO", fmt.Sprintf("Obert exercici fiscal %d (%d sèries noves)", targetYear, len(res.SeriesCreades)), &detail)

	return res, nil
}
