package store

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
	"trainee-backend/internal/models"
)

// BuildRolledOverSeriesFields deriva el codi, prefix i descripció d'una sèrie clonada per a targetYear.
func BuildRolledOverSeriesFields(prev models.FinSerie, targetYear int) (codi, prefix, descripcio string) {
	src4 := strconv.Itoa(prev.AnyFiscal)
	dst4 := strconv.Itoa(targetYear)
	src2 := fmt.Sprintf("%02d", prev.AnyFiscal%100)
	dst2 := fmt.Sprintf("%02d", targetYear%100)

	codi = strings.TrimSpace(prev.Codi)
	if strings.Contains(codi, src4) {
		codi = strings.ReplaceAll(codi, src4, dst4)
	} else if strings.HasSuffix(codi, src2) && len(codi) > len(src2) {
		codi = strings.TrimSuffix(codi, src2) + dst2
	} else {
		codi = fmt.Sprintf("%s-%s", codi, dst4)
	}

	prefix = strings.TrimSpace(prev.Prefix)
	if strings.Contains(prefix, src4) {
		prefix = strings.ReplaceAll(prefix, src4, dst4)
	} else if strings.HasSuffix(prefix, src2+"-") && len(prefix) > len(src2)+1 {
		prefix = strings.TrimSuffix(prefix, src2+"-") + dst2 + "-"
	} else if strings.HasSuffix(prefix, src2) && len(prefix) > len(src2) {
		prefix = strings.TrimSuffix(prefix, src2) + dst2
	} else if strings.HasSuffix(prefix, "-") || strings.HasSuffix(prefix, "/") {
		sep := prefix[len(prefix)-1:]
		prefix = fmt.Sprintf("%s%s%s", strings.TrimSuffix(prefix, sep), dst4, sep)
	} else {
		prefix = fmt.Sprintf("%s%s-", prefix, dst4)
	}

	descripcio = strings.TrimSpace(prev.Descripcio)
	if descripcio == "" {
		descripcio = fmt.Sprintf("Sèrie %s %s", prev.Tipus, dst4)
	} else if strings.Contains(descripcio, src4) {
		descripcio = strings.ReplaceAll(descripcio, src4, dst4)
	} else {
		descripcio = fmt.Sprintf("%s (%s)", descripcio, dst4)
	}

	return codi, prefix, descripcio
}

// RolloverFinSeriesForYear clona de forma idempotent totes les sèries actives de l'últim any fiscal anterior
// cap a targetYear i actualitza serie_defecte_id de les unitats de negoci. NO tanca les sèries anteriors.
func (s *PostgresStore) RolloverFinSeriesForYear(ctx context.Context, targetYear int) (*models.FinSeriesRolloverResult, error) {
	var out *models.FinSeriesRolloverResult
	err := s.withAdvisoryLock(ctx, fmt.Sprintf("fin_series_rollover:%d", targetYear), func(lockCtx context.Context) error {
		res, errInner := s.rolloverFinSeriesForYearLocked(lockCtx, targetYear)
		out = res
		return errInner
	})
	return out, err
}

func (s *PostgresStore) rolloverFinSeriesForYearLocked(ctx context.Context, targetYear int) (*models.FinSeriesRolloverResult, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	res := &models.FinSeriesRolloverResult{
		TargetYear:    targetYear,
		SeriesCreades: []models.FinSerie{},
	}

	var sourceYear int
	var hasPrevYear bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS(SELECT 1 FROM fin_series WHERE activa = TRUE AND any_fiscal = $1)
	`, targetYear-1).Scan(&hasPrevYear); err != nil {
		return nil, err
	}
	if hasPrevYear {
		sourceYear = targetYear - 1
	} else {
		var maxYear *int
		if err := tx.QueryRow(ctx, `
			SELECT MAX(any_fiscal) FROM fin_series WHERE activa = TRUE AND any_fiscal < $1
		`, targetYear).Scan(&maxYear); err != nil {
			return nil, err
		}
		if maxYear == nil {
			return res, tx.Commit(ctx)
		}
		sourceYear = *maxYear
	}
	res.SourceYear = sourceYear

	rows, err := tx.Query(ctx, `
		SELECT id, codi, descripcio, tipus, any_fiscal, prefix, ultim_numero, activa, serie_origen_id::text, created_at
		FROM fin_series
		WHERE activa = TRUE AND any_fiscal = $1
		ORDER BY tipus ASC, codi ASC
	`, sourceYear)
	if err != nil {
		return nil, err
	}
	var srcSeries []models.FinSerie
	for rows.Next() {
		var sr models.FinSerie
		if err := rows.Scan(&sr.ID, &sr.Codi, &sr.Descripcio, &sr.Tipus, &sr.AnyFiscal, &sr.Prefix, &sr.UltimNumero, &sr.Activa, &sr.SerieOrigenID, &sr.CreatedAt); err != nil {
			rows.Close()
			return nil, err
		}
		srcSeries = append(srcSeries, sr)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	res.SeriesAnteriorsObertes = len(srcSeries)
	oldToNew := map[string]string{}

	for _, src := range srcSeries {
		codi, prefix, descripcio := BuildRolledOverSeriesFields(src, targetYear)

		var existingID string
		errEx := tx.QueryRow(ctx, `
			SELECT id::text FROM fin_series
			WHERE (serie_origen_id = $1 AND any_fiscal = $2) OR codi = $3
			LIMIT 1
		`, src.ID, targetYear, codi).Scan(&existingID)
		if errEx == nil && existingID != "" {
			oldToNew[src.ID] = existingID
			res.SeriesExistents++
			continue
		}
		if errEx != nil && !errors.Is(errEx, pgx.ErrNoRows) {
			return nil, errEx
		}

		var created models.FinSerie
		if err := tx.QueryRow(ctx, `
			INSERT INTO fin_series (codi, descripcio, tipus, any_fiscal, prefix, ultim_numero, activa, serie_origen_id)
			VALUES ($1, $2, $3, $4, $5, 0, TRUE, $6)
			RETURNING id, codi, descripcio, tipus, any_fiscal, prefix, ultim_numero, activa, serie_origen_id::text, created_at
		`, codi, descripcio, src.Tipus, targetYear, prefix, src.ID).Scan(
			&created.ID, &created.Codi, &created.Descripcio, &created.Tipus, &created.AnyFiscal,
			&created.Prefix, &created.UltimNumero, &created.Activa, &created.SerieOrigenID, &created.CreatedAt,
		); err != nil {
			return nil, err
		}
		oldToNew[src.ID] = created.ID
		res.SeriesCreades = append(res.SeriesCreades, created)
	}

	for oldID, newID := range oldToNew {
		tag, err := tx.Exec(ctx, `
			UPDATE fin_unitats_negoci
			SET serie_defecte_id = $1
			WHERE serie_defecte_id = $2
		`, newID, oldID)
		if err != nil {
			return nil, err
		}
		res.UnitatsActualitzades += int(tag.RowsAffected())
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return res, nil
}

// ListAdminFinanceUserIDs retorna els IDs d'usuaris actius amb accés d'administració (admins i entrenadors amb es_administracio=TRUE).
func (s *PostgresStore) ListAdminFinanceUserIDs(ctx context.Context) ([]string, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id::text
		FROM usuaris
		WHERE actiu = TRUE
		  AND (rol = 'admin' OR (rol = 'entrenador' AND es_administracio = TRUE))
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	ids := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}
