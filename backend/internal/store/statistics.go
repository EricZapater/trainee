package store

import (
	"context"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"

	"trainee-backend/internal/models"
)

type statusEvent struct {
	Accio     string
	CreatedAt time.Time
}

func computeActiveDuration(createdAt time.Time, currentlyActive bool, events []statusEvent, now time.Time) time.Duration {
	if now.Before(createdAt) {
		return 0
	}

	// Copy and sort chronologically
	evs := make([]statusEvent, 0, len(events))
	for _, ev := range events {
		if !ev.CreatedAt.Before(createdAt) && !ev.CreatedAt.After(now) {
			evs = append(evs, ev)
		}
	}
	sort.Slice(evs, func(i, j int) bool {
		return evs[i].CreatedAt.Before(evs[j].CreatedAt)
	})

	if len(evs) == 0 {
		if currentlyActive {
			return now.Sub(createdAt)
		}
		return 0
	}

	// Infer initial state at createdAt from the first recorded transition:
	// if first event is "deactivate", user started active; if "activate", user started inactive.
	active := evs[0].Accio == "deactivate"
	cursor := createdAt
	var total time.Duration

	for _, ev := range evs {
		if ev.CreatedAt.Before(cursor) {
			continue
		}
		if active {
			total += ev.CreatedAt.Sub(cursor)
		}
		cursor = ev.CreatedAt
		if ev.Accio == "activate" {
			active = true
		} else if ev.Accio == "deactivate" {
			active = false
		}
	}

	if active && now.After(cursor) {
		total += now.Sub(cursor)
	}
	return total
}

func wasActiveDuringMonth(createdAt time.Time, currentlyActive bool, events []statusEvent, monthStart, monthEnd time.Time) bool {
	if createdAt.After(monthEnd) {
		return false
	}

	evs := make([]statusEvent, 0, len(events))
	for _, ev := range events {
		if !ev.CreatedAt.Before(createdAt) {
			evs = append(evs, ev)
		}
	}
	sort.Slice(evs, func(i, j int) bool {
		return evs[i].CreatedAt.Before(evs[j].CreatedAt)
	})

	if len(evs) == 0 {
		return currentlyActive
	}

	active := evs[0].Accio == "deactivate"
	start := createdAt
	if start.Before(monthStart) {
		// Advance state to monthStart
		for _, ev := range evs {
			if ev.CreatedAt.After(monthStart) {
				break
			}
			if ev.Accio == "activate" {
				active = true
			} else if ev.Accio == "deactivate" {
				active = false
			}
		}
		start = monthStart
	}

	if active {
		return true
	}

	for _, ev := range evs {
		if ev.CreatedAt.Before(start) {
			continue
		}
		if ev.CreatedAt.After(monthEnd) {
			break
		}
		if ev.Accio == "activate" {
			return true
		}
	}
	return false
}

func parseAcquisitionAnswers(raw string) (channels []string, altresDetails []string) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return []string{}, nil
	}

	parts := strings.Split(trimmed, ",")
	seen := map[string]bool{}
	for _, p := range parts {
		clean := strings.TrimSpace(p)
		if clean == "" {
			continue
		}
		low := strings.ToLower(clean)
		if strings.HasPrefix(low, "altres:") {
			detail := strings.TrimSpace(clean[len("altres:"):])
			if !seen["Altres"] {
				seen["Altres"] = true
				channels = append(channels, "Altres")
			}
			if detail != "" {
				altresDetails = append(altresDetails, detail)
			}
		} else if low == "altres" || low == "__altres__" || low == "otros" || low == "other" {
			if !seen["Altres"] {
				seen["Altres"] = true
				channels = append(channels, "Altres")
			}
		} else {
			if !seen[clean] {
				seen[clean] = true
				channels = append(channels, clean)
			}
		}
	}
	return channels, altresDetails
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func round1(v float64) float64 {
	return math.Round(v*10) / 10
}

func (s *PostgresStore) GetStatisticsDashboard(ctx context.Context, months int) (*models.StatisticsDashboardResponse, error) {
	now := time.Now().UTC()
	currentMonthStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)

	res := &models.StatisticsDashboardResponse{
		Months:      months,
		GeneratedAt: now,
		OnboardingSales: models.StatsOnboardingSales{
			Forms:    []models.StatsOnboardingFormRef{},
			ByStatus: []models.StatsLabelCount{},
		},
		Acquisition: models.StatsAcquisition{
			MatchedQuestions: []string{},
			ByChannel:        []models.StatsChannelSlice{},
			MonthlyEvolution: []models.StatsMonthlyResponsePoint{},
		},
		AthleteTenure: models.StatsAthleteTenure{
			Distribution: []models.StatsLabelCount{},
		},
		DeactivationReasons: models.StatsDeactivationReasons{
			ByReason: []models.StatsLabelCount{},
			Recent:   []models.StatsRecentDeactivation{},
		},
		MRR: models.StatsMRR{
			CurrentMonth: currentMonthStart.Format("2006-01"),
			Monthly:      []models.StatsMonthlyMRRPoint{},
		},
	}

	// ============================================================
	// 1. Onboarding Forms & Sales Ratio + Acquisition Channel
	// ============================================================
	onboardingFormIDs := []string{}
	rowsF, errF := s.pool.Query(ctx, `
		SELECT f.id::text, f.titol,
		       (SELECT COUNT(*) FROM form_responses fr WHERE fr.form_id = f.id)::int AS resp_count
		FROM forms f
		WHERE EXISTS (
			SELECT 1 FROM unnest(COALESCE(f.tags, '{}'::text[])) t
			WHERE LOWER(TRIM(t)) = 'onboarding'
		)
		ORDER BY f.created_at DESC
	`)
	if errF != nil {
		return nil, fmt.Errorf("error consultant formularis d'onboarding: %w", errF)
	}
	for rowsF.Next() {
		var ref models.StatsOnboardingFormRef
		if err := rowsF.Scan(&ref.ID, &ref.Titol, &ref.ResponsesCount); err != nil {
			rowsF.Close()
			return nil, fmt.Errorf("error llegint formulari d'onboarding: %w", err)
		}
		onboardingFormIDs = append(onboardingFormIDs, ref.ID)
		res.OnboardingSales.Forms = append(res.OnboardingSales.Forms, ref)
	}
	if err := rowsF.Err(); err != nil {
		rowsF.Close()
		return nil, fmt.Errorf("error iterant formularis d'onboarding: %w", err)
	}
	rowsF.Close()

	respStatusByID := map[string]string{}
	respMonthByID := map[string]string{}
	statusCounts := map[string]int{
		"pendent":   0,
		"contactat": 0,
		"acceptat":  0,
		"descartat": 0,
	}
	earliestMonth := currentMonthStart.AddDate(0, -11, 0)
	if months > 0 {
		earliestMonth = currentMonthStart.AddDate(0, -(months - 1), 0)
	}

	monthlyRespMap := map[string]*models.StatsMonthlyResponsePoint{}
	ensureMonthlyResp := func(ym string) *models.StatsMonthlyResponsePoint {
		if p, ok := monthlyRespMap[ym]; ok {
			return p
		}
		p := &models.StatsMonthlyResponsePoint{
			Month:     ym,
			Total:     0,
			ByChannel: map[string]int{},
			ByStatus:  map[string]int{},
		}
		monthlyRespMap[ym] = p
		return p
	}

	if len(onboardingFormIDs) > 0 {
		rowsR, errR := s.pool.Query(ctx, `
			SELECT id::text, COALESCE(NULLIF(TRIM(estat), ''), 'pendent'), created_at
			FROM form_responses
			WHERE form_id = ANY($1::uuid[])
			ORDER BY created_at ASC
		`, onboardingFormIDs)
		if errR != nil {
			return nil, fmt.Errorf("error consultant respostes d'onboarding: %w", errR)
		}
		for rowsR.Next() {
			var rid, estat string
			var createdAt time.Time
			if err := rowsR.Scan(&rid, &estat, &createdAt); err != nil {
				rowsR.Close()
				return nil, fmt.Errorf("error llegint resposta d'onboarding: %w", err)
			}
			ym := createdAt.UTC().Format("2006-01")
			mStart := time.Date(createdAt.UTC().Year(), createdAt.UTC().Month(), 1, 0, 0, 0, 0, time.UTC)
			if months <= 0 && mStart.Before(earliestMonth) {
				earliestMonth = mStart
			}
			if months > 0 && mStart.Before(earliestMonth) {
				// Still include in total onboarding ratio for overall funnel accuracy
			} else {
				pt := ensureMonthlyResp(ym)
				pt.Total++
				pt.ByStatus[estat]++
			}
			respStatusByID[rid] = estat
			respMonthByID[rid] = ym
			statusCounts[estat]++
			res.OnboardingSales.TotalResponses++
		}
		if err := rowsR.Err(); err != nil {
			rowsR.Close()
			return nil, fmt.Errorf("error iterant respostes d'onboarding: %w", err)
		}
		rowsR.Close()

		total := res.OnboardingSales.TotalResponses
		orderStatuses := []string{"acceptat", "contactat", "pendent", "descartat"}
		for _, st := range orderStatuses {
			cnt := statusCounts[st]
			pct := 0.0
			if total > 0 {
				pct = round1(float64(cnt) * 100 / float64(total))
			}
			res.OnboardingSales.ByStatus = append(res.OnboardingSales.ByStatus, models.StatsLabelCount{
				Label: st,
				Count: cnt,
				Pct:   pct,
			})
		}
		if total > 0 {
			res.OnboardingSales.AcceptatPct = round1(float64(statusCounts["acceptat"]) * 100 / float64(total))
		}
		closed := statusCounts["acceptat"] + statusCounts["descartat"]
		if closed > 0 {
			res.OnboardingSales.ClosedConversionPct = round1(float64(statusCounts["acceptat"]) * 100 / float64(closed))
		}

		// Find acquisition questions ("per on ens has conegut")
		acqQuestionIDs := []string{}
		seenQText := map[string]bool{}
		rowsQ, errQ := s.pool.Query(ctx, `
			SELECT id::text, pregunta
			FROM form_questions
			WHERE form_id = ANY($1::uuid[])
			  AND (
				LOWER(pregunta) LIKE '%conegut%'
				OR LOWER(pregunta) LIKE '%conocido%'
				OR LOWER(pregunta) LIKE '%conoci%'
				OR LOWER(pregunta) LIKE '%com ens%'
				OR LOWER(pregunta) LIKE '%como nos%'
				OR LOWER(pregunta) LIKE '%how did you%'
			  )
		`, onboardingFormIDs)
		if errQ != nil {
			return nil, fmt.Errorf("error consultant preguntes d'adquisició: %w", errQ)
		}
		for rowsQ.Next() {
			var qid, pText string
			if err := rowsQ.Scan(&qid, &pText); err != nil {
				rowsQ.Close()
				return nil, fmt.Errorf("error llegint pregunta d'adquisició: %w", err)
			}
			acqQuestionIDs = append(acqQuestionIDs, qid)
			if !seenQText[pText] {
				seenQText[pText] = true
				res.Acquisition.MatchedQuestions = append(res.Acquisition.MatchedQuestions, pText)
			}
		}
		if err := rowsQ.Err(); err != nil {
			rowsQ.Close()
			return nil, fmt.Errorf("error iterant preguntes d'adquisició: %w", err)
		}
		rowsQ.Close()

		if len(acqQuestionIDs) > 0 {
			channelCounts := map[string]int{}
			altresDetailCounts := map[string]int{}
			totalChannelMentions := 0

			rowsA, errA := s.pool.Query(ctx, `
				SELECT fa.response_id::text, COALESCE(fa.valor, ''), fr.created_at
				FROM form_answers fa
				JOIN form_responses fr ON fr.id = fa.response_id
				WHERE fa.question_id = ANY($1::uuid[])
			`, acqQuestionIDs)
			if errA != nil {
				return nil, fmt.Errorf("error consultant respostes d'adquisició: %w", errA)
			}
			for rowsA.Next() {
				var rid, val string
				var createdAt time.Time
				if err := rowsA.Scan(&rid, &val, &createdAt); err != nil {
					rowsA.Close()
					return nil, fmt.Errorf("error llegint resposta d'adquisició: %w", err)
				}
				channels, details := parseAcquisitionAnswers(val)
				mStart := time.Date(createdAt.UTC().Year(), createdAt.UTC().Month(), 1, 0, 0, 0, 0, time.UTC)
				ym := mStart.Format("2006-01")
				for _, ch := range channels {
					channelCounts[ch]++
					totalChannelMentions++
					if months <= 0 || !mStart.Before(earliestMonth) {
						pt := ensureMonthlyResp(ym)
						pt.ByChannel[ch]++
					}
				}
				for _, d := range details {
					altresDetailCounts[d]++
				}
			}
			if err := rowsA.Err(); err != nil {
				rowsA.Close()
				return nil, fmt.Errorf("error iterant respostes d'adquisició: %w", err)
			}
			rowsA.Close()

			altresList := []models.StatsLabelCount{}
			for k, v := range altresDetailCounts {
				altresList = append(altresList, models.StatsLabelCount{Label: k, Count: v})
			}
			sort.Slice(altresList, func(i, j int) bool {
				if altresList[i].Count != altresList[j].Count {
					return altresList[i].Count > altresList[j].Count
				}
				return altresList[i].Label < altresList[j].Label
			})

			for ch, cnt := range channelCounts {
				pct := 0.0
				if totalChannelMentions > 0 {
					pct = round1(float64(cnt) * 100 / float64(totalChannelMentions))
				}
				sl := models.StatsChannelSlice{
					Channel: ch,
					Count:   cnt,
					Pct:     pct,
				}
				if ch == "Altres" && len(altresList) > 0 {
					sl.AltresDetails = altresList
				}
				res.Acquisition.ByChannel = append(res.Acquisition.ByChannel, sl)
			}
			sort.Slice(res.Acquisition.ByChannel, func(i, j int) bool {
				if res.Acquisition.ByChannel[i].Count != res.Acquisition.ByChannel[j].Count {
					return res.Acquisition.ByChannel[i].Count > res.Acquisition.ByChannel[j].Count
				}
				return res.Acquisition.ByChannel[i].Channel < res.Acquisition.ByChannel[j].Channel
			})
		}
	}

	// Build contiguous monthly series for responses evolution
	for m := earliestMonth; !m.After(currentMonthStart); m = m.AddDate(0, 1, 0) {
		ym := m.Format("2006-01")
		res.Acquisition.MonthlyEvolution = append(res.Acquisition.MonthlyEvolution, *ensureMonthlyResp(ym))
	}

	// ============================================================
	// 2. Active Athlete Tenure & Historical Active Counts per Month
	// ============================================================
	type athleteRecord struct {
		UsuariID  string
		Actiu     bool
		CreatedAt time.Time
	}
	athletes := []athleteRecord{}
	rowsAt, errAt := s.pool.Query(ctx, `
		SELECT u.id::text, u.actiu, LEAST(u.created_at, a.created_at)
		FROM atletes a
		JOIN usuaris u ON u.id = a.usuari_id
		WHERE u.rol = 'atleta'
	`)
	if errAt != nil {
		return nil, fmt.Errorf("error consultant atletes: %w", errAt)
	}
	for rowsAt.Next() {
		var ar athleteRecord
		if err := rowsAt.Scan(&ar.UsuariID, &ar.Actiu, &ar.CreatedAt); err != nil {
			rowsAt.Close()
			return nil, fmt.Errorf("error llegint atleta: %w", err)
		}
		athletes = append(athletes, ar)
	}
	if err := rowsAt.Err(); err != nil {
		rowsAt.Close()
		return nil, fmt.Errorf("error iterant atletes: %w", err)
	}
	rowsAt.Close()

	eventsByUser := map[string][]statusEvent{}
	rowsEv, errEv := s.pool.Query(ctx, `
		SELECT usuari_id::text, accio, created_at
		FROM user_status_history
		ORDER BY created_at ASC
	`)
	if errEv != nil {
		return nil, fmt.Errorf("error consultant historial d'estats: %w", errEv)
	}
	for rowsEv.Next() {
		var uid, accio string
		var ts time.Time
		if err := rowsEv.Scan(&uid, &accio, &ts); err != nil {
			rowsEv.Close()
			return nil, fmt.Errorf("error llegint historial d'estats: %w", err)
		}
		eventsByUser[uid] = append(eventsByUser[uid], statusEvent{Accio: accio, CreatedAt: ts})
	}
	if err := rowsEv.Err(); err != nil {
		rowsEv.Close()
		return nil, fmt.Errorf("error iterant historial d'estats: %w", err)
	}
	rowsEv.Close()

	var sumDaysAll, sumDaysActive, sumDaysInactive float64
	buckets := []struct {
		Label string
		Count int
	}{
		{"< 3 mesos", 0},
		{"3 - 6 mesos", 0},
		{"6 - 12 mesos", 0},
		{"12 - 24 mesos", 0},
		{"> 24 mesos", 0},
	}

	for _, ar := range athletes {
		dur := computeActiveDuration(ar.CreatedAt, ar.Actiu, eventsByUser[ar.UsuariID], now)
		days := dur.Hours() / 24.0
		if days < 0 {
			days = 0
		}
		sumDaysAll += days
		res.AthleteTenure.TotalAthletes++
		if ar.Actiu {
			res.AthleteTenure.ActiveAthletes++
			sumDaysActive += days
		} else {
			res.AthleteTenure.InactiveAthletes++
			sumDaysInactive += days
		}
		mVal := days / 30.4375
		switch {
		case mVal < 3:
			buckets[0].Count++
		case mVal < 6:
			buckets[1].Count++
		case mVal < 12:
			buckets[2].Count++
		case mVal < 24:
			buckets[3].Count++
		default:
			buckets[4].Count++
		}
	}

	if res.AthleteTenure.TotalAthletes > 0 {
		res.AthleteTenure.AvgActiveDaysAll = round1(sumDaysAll / float64(res.AthleteTenure.TotalAthletes))
		res.AthleteTenure.AvgActiveMonthsAll = round1(res.AthleteTenure.AvgActiveDaysAll / 30.4375)
	}
	if res.AthleteTenure.ActiveAthletes > 0 {
		res.AthleteTenure.AvgActiveDaysActive = round1(sumDaysActive / float64(res.AthleteTenure.ActiveAthletes))
		res.AthleteTenure.AvgActiveMonthsActive = round1(res.AthleteTenure.AvgActiveDaysActive / 30.4375)
	}
	if res.AthleteTenure.InactiveAthletes > 0 {
		res.AthleteTenure.AvgActiveDaysInactive = round1(sumDaysInactive / float64(res.AthleteTenure.InactiveAthletes))
		res.AthleteTenure.AvgActiveMonthsInactive = round1(res.AthleteTenure.AvgActiveDaysInactive / 30.4375)
	}
	for _, b := range buckets {
		pct := 0.0
		if res.AthleteTenure.TotalAthletes > 0 {
			pct = round1(float64(b.Count) * 100 / float64(res.AthleteTenure.TotalAthletes))
		}
		res.AthleteTenure.Distribution = append(res.AthleteTenure.Distribution, models.StatsLabelCount{
			Label: b.Label,
			Count: b.Count,
			Pct:   pct,
		})
	}

	// ============================================================
	// 3. Deactivation Reasons
	// ============================================================
	reasonCounts := map[string]int{}
	rowsD, errD := s.pool.Query(ctx, `
		SELECT h.usuari_id::text, TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')), u.email,
		       COALESCE(NULLIF(TRIM(h.motiu), ''), 'Sense motiu registrat'),
		       COALESCE(h.observacions, ''),
		       h.created_at
		FROM user_status_history h
		JOIN usuaris u ON u.id = h.usuari_id
		WHERE h.accio = 'deactivate'
		ORDER BY h.created_at DESC
	`)
	if errD != nil {
		return nil, fmt.Errorf("error consultant motius de baixa: %w", errD)
	}
	for rowsD.Next() {
		var rec models.StatsRecentDeactivation
		if err := rowsD.Scan(&rec.UsuariID, &rec.Nom, &rec.Email, &rec.Motiu, &rec.Observacions, &rec.CreatedAt); err != nil {
			rowsD.Close()
			return nil, fmt.Errorf("error llegint motiu de baixa: %w", err)
		}
		res.DeactivationReasons.TotalDeactivations++
		reasonCounts[rec.Motiu]++
		if len(res.DeactivationReasons.Recent) < 25 {
			res.DeactivationReasons.Recent = append(res.DeactivationReasons.Recent, rec)
		}
	}
	if err := rowsD.Err(); err != nil {
		rowsD.Close()
		return nil, fmt.Errorf("error iterant motius de baixa: %w", err)
	}
	rowsD.Close()
	for label, cnt := range reasonCounts {
		pct := 0.0
		if res.DeactivationReasons.TotalDeactivations > 0 {
			pct = round1(float64(cnt) * 100 / float64(res.DeactivationReasons.TotalDeactivations))
		}
		res.DeactivationReasons.ByReason = append(res.DeactivationReasons.ByReason, models.StatsLabelCount{
			Label: label,
			Count: cnt,
			Pct:   pct,
		})
	}
	sort.Slice(res.DeactivationReasons.ByReason, func(i, j int) bool {
		if res.DeactivationReasons.ByReason[i].Count != res.DeactivationReasons.ByReason[j].Count {
			return res.DeactivationReasons.ByReason[i].Count > res.DeactivationReasons.ByReason[j].Count
		}
		return res.DeactivationReasons.ByReason[i].Label < res.DeactivationReasons.ByReason[j].Label
	})

	// ============================================================
	// 4. MRR (Quota + Vendes, Amb IVA & Sense IVA)
	// ============================================================
	res.MRR.ActiveAthletesNow = res.AthleteTenure.ActiveAthletes

	var contractedAmbIva, contractedSenseIva float64
	if err := s.pool.QueryRow(ctx, `
		SELECT
			COALESCE(SUM(
				(CASE WHEN a.preu_final IS NOT NULL AND a.preu_final <> 0 THEN a.preu_final::float8
				      ELSE ROUND((a.preu_base * (1 + a.iva_percentatge / 100.0))::numeric, 2)::float8 END)
				/ GREATEST(COALESCE(a.periodicitat_mesos, 1), 1)
			), 0)::float8,
			COALESCE(SUM(
				a.preu_base::float8 / GREATEST(COALESCE(a.periodicitat_mesos, 1), 1)
			), 0)::float8
		FROM usuaris u
		JOIN atletes at ON at.usuari_id = u.id
		JOIN atleta_quotes aq ON aq.usuari_id = u.id
		JOIN fin_articles a ON a.id = aq.article_id
		WHERE u.rol = 'atleta'
		  AND u.actiu = TRUE
		  AND aq.pausat = FALSE
	`).Scan(&contractedAmbIva, &contractedSenseIva); err != nil {
		return nil, fmt.Errorf("error consultant MRR contractat: %w", err)
	}
	res.MRR.ContractedQuotaAmbIva = round2(contractedAmbIva)
	res.MRR.ContractedQuotaSenseIva = round2(contractedSenseIva)
	if res.MRR.ActiveAthletesNow > 0 {
		res.MRR.AvgContractedPerAthleteAmbIva = round2(contractedAmbIva / float64(res.MRR.ActiveAthletesNow))
		res.MRR.AvgContractedPerAthleteSenseIva = round2(contractedSenseIva / float64(res.MRR.ActiveAthletesNow))
	}

	type mrrAccum struct {
		QuotaAmbIva    float64
		QuotaSenseIva  float64
		VendesAmbIva   float64
		VendesSenseIva float64
	}
	mrrByMonth := map[string]*mrrAccum{}
	earliestMRRMonth := currentMonthStart.AddDate(0, -11, 0)
	if months > 0 {
		earliestMRRMonth = currentMonthStart.AddDate(0, -(months - 1), 0)
	}

	rowsM, errM := s.pool.Query(ctx, `
		SELECT TO_CHAR(fv.data_emissio, 'YYYY-MM') AS ym,
		       (fv.subscripcio_id IS NOT NULL OR COALESCE(a.es_recurrent, FALSE) OR COALESCE(a.periodicitat_mesos, 0) > 0) AS is_quota,
		       COALESCE(SUM(fv.total_factura), 0)::float8,
		       COALESCE(SUM(fv.base_imposable), 0)::float8
		FROM fin_factures_venda fv
		LEFT JOIN fin_articles a ON a.id = fv.article_id
		WHERE fv.estat_document = 'emesa'
		  AND fv.data_emissio IS NOT NULL
		GROUP BY ym, is_quota
		ORDER BY ym ASC
	`)
	if errM != nil {
		return nil, fmt.Errorf("error consultant facturació MRR: %w", errM)
	}
	for rowsM.Next() {
		var ym string
		var isQuota bool
		var totAmbIva, totSenseIva float64
		if err := rowsM.Scan(&ym, &isQuota, &totAmbIva, &totSenseIva); err != nil {
			rowsM.Close()
			return nil, fmt.Errorf("error llegint fila MRR: %w", err)
		}
		if parsed, errP := time.Parse("2006-01", ym); errP == nil {
			if months <= 0 && parsed.Before(earliestMRRMonth) {
				earliestMRRMonth = parsed
			}
			if months > 0 && parsed.Before(earliestMRRMonth) {
				continue
			}
		}
		acc, ok := mrrByMonth[ym]
		if !ok {
			acc = &mrrAccum{}
			mrrByMonth[ym] = acc
		}
		if isQuota {
			acc.QuotaAmbIva += totAmbIva
			acc.QuotaSenseIva += totSenseIva
		} else {
			acc.VendesAmbIva += totAmbIva
			acc.VendesSenseIva += totSenseIva
		}
	}
	if err := rowsM.Err(); err != nil {
		rowsM.Close()
		return nil, fmt.Errorf("error iterant facturació MRR: %w", err)
	}
	rowsM.Close()

	for m := earliestMRRMonth; !m.After(currentMonthStart); m = m.AddDate(0, 1, 0) {
		ym := m.Format("2006-01")
		monthEnd := m.AddDate(0, 1, 0).Add(-time.Nanosecond)
		activeCount := 0
		for _, ar := range athletes {
			if wasActiveDuringMonth(ar.CreatedAt, ar.Actiu, eventsByUser[ar.UsuariID], m, monthEnd) {
				activeCount++
			}
		}
		acc := mrrByMonth[ym]
		if acc == nil {
			acc = &mrrAccum{}
		}
		totAmb := round2(acc.QuotaAmbIva + acc.VendesAmbIva)
		totSense := round2(acc.QuotaSenseIva + acc.VendesSenseIva)
		avgAmb, avgSense := 0.0, 0.0
		if activeCount > 0 {
			avgAmb = round2(totAmb / float64(activeCount))
			avgSense = round2(totSense / float64(activeCount))
		}
		res.MRR.Monthly = append(res.MRR.Monthly, models.StatsMonthlyMRRPoint{
			Month:                 ym,
			QuotaAmbIva:           round2(acc.QuotaAmbIva),
			QuotaSenseIva:         round2(acc.QuotaSenseIva),
			VendesAmbIva:          round2(acc.VendesAmbIva),
			VendesSenseIva:        round2(acc.VendesSenseIva),
			TotalAmbIva:           totAmb,
			TotalSenseIva:         totSense,
			ActiveAthletes:        activeCount,
			AvgPerAthleteAmbIva:   avgAmb,
			AvgPerAthleteSenseIva: avgSense,
		})
	}

	if n := len(res.MRR.Monthly); n > 0 {
		last := res.MRR.Monthly[n-1]
		res.MRR.LatestMonthTotalAmbIva = last.TotalAmbIva
		res.MRR.LatestMonthTotalSenseIva = last.TotalSenseIva
		res.MRR.LatestMonthAvgPerAthleteAmbIva = last.AvgPerAthleteAmbIva
		res.MRR.LatestMonthAvgPerAthleteSenseIva = last.AvgPerAthleteSenseIva

		startIdx := n - 3
		if startIdx < 0 {
			startIdx = 0
		}
		var sumAvgAmb, sumAvgSense float64
		count3 := 0
		for i := startIdx; i < n; i++ {
			sumAvgAmb += res.MRR.Monthly[i].AvgPerAthleteAmbIva
			sumAvgSense += res.MRR.Monthly[i].AvgPerAthleteSenseIva
			count3++
		}
		if count3 > 0 {
			res.MRR.AvgLast3MonthsPerAthleteAmbIva = round2(sumAvgAmb / float64(count3))
			res.MRR.AvgLast3MonthsPerAthleteSenseIva = round2(sumAvgSense / float64(count3))
		}
	}

	return res, nil
}
