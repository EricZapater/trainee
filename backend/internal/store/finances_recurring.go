package store

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"trainee-backend/internal/models"
)

// ============================================================
// 1. GESTIÓ ECONÒMICA DE L'ATLETA & PAUSA
// ============================================================

func (s *PostgresStore) resolveUsuariID(ctx context.Context, athleteOrUserID string) (string, error) {
	var realUserID string
	err := s.pool.QueryRow(ctx, `
		SELECT id FROM usuaris WHERE id = $1
		UNION
		SELECT usuari_id FROM atletes WHERE id = $1
		LIMIT 1
	`, athleteOrUserID).Scan(&realUserID)
	if err != nil {
		return "", fmt.Errorf("usuari o atleta no trobat: %w", err)
	}
	return realUserID, nil
}

func (s *PostgresStore) GetAtletaEconomica(ctx context.Context, athleteOrUserID string) (*models.AtletaEconomicaResponse, error) {
	usuariID, err := s.resolveUsuariID(ctx, athleteOrUserID)
	if err != nil {
		return nil, err
	}

	// Assegurar primer que existeix a fin_clients
	_, _ = s.pool.Exec(ctx, `
		INSERT INTO fin_clients (usuari_id, nom_fiscal, email, actiu)
		SELECT u.id, TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')), u.email, u.actiu
		FROM usuaris u
		WHERE u.id = $1
		  AND NOT EXISTS (SELECT 1 FROM fin_clients fc WHERE fc.usuari_id = u.id)
	`, usuariID)

	var res models.AtletaEconomicaResponse
	var unID, unNom, artNom *string
	var preuBase, ivaPct, totalPvp *float64
	var periodicitat *int
	var coachID *string
	var pausatData *time.Time

	err = s.pool.QueryRow(ctx, `
		SELECT u.id, u.nom, COALESCE(u.cognoms, ''), u.email,
		       COALESCE(fc.nom_fiscal, ''), COALESCE(fc.tipus_id_fiscal, 'NIF'), COALESCE(fc.nif_cif, ''),
		       COALESCE(fc.adreca, ''), COALESCE(fc.poblacio, ''), COALESCE(fc.provincia, ''), COALESCE(fc.pais, 'ES'),
		       COALESCE(fc.cp, ''), COALESCE(fc.telefon, ''),
		       atl.entrenador_id::text, ent.nom,
		       u.article_quota_id, a.nom, a.preu_base::float8, a.iva_percentatge::float8,
		       CASE WHEN a.preu_final IS NOT NULL AND a.preu_final <> 0 THEN a.preu_final::float8
		            ELSE ROUND((a.preu_base * (1 + a.iva_percentatge / 100.0))::numeric, 2)::float8 END,
		       a.periodicitat_mesos,
		       a.unitat_negoci_id, un.nom,
		       COALESCE(u.forma_pagament, 'sepa_domiciliacio'), COALESCE(u.iban, ''),
		       u.pausat_facturacio, u.pausat_facturacio_per, u.pausat_facturacio_data
		FROM usuaris u
		LEFT JOIN fin_clients fc ON fc.usuari_id = u.id
		LEFT JOIN atletes atl ON atl.usuari_id = u.id
		LEFT JOIN entrenadors ent ON ent.id = atl.entrenador_id
		LEFT JOIN fin_articles a ON a.id = u.article_quota_id
		LEFT JOIN fin_unitats_negoci un ON un.id = a.unitat_negoci_id
		WHERE u.id = $1
	`, usuariID).Scan(
		&res.UsuariID, &res.Nom, &res.Cognoms, &res.Email,
		&res.NomFiscal, &res.TipusIDFiscal, &res.NifCif,
		&res.Adreca, &res.Poblacio, &res.Provincia, &res.Pais,
		&res.Cp, &res.Telefon,
		&res.EntrenadorPrincipalID, &res.EntrenadorPrincipalNom,
		&res.ArticleQuotaID, &artNom, &preuBase, &ivaPct, &totalPvp, &periodicitat,
		&unID, &unNom,
		&res.FormaPagament, &res.Iban,
		&res.PausatFacturacio, &coachID, &pausatData,
	)
	if err != nil {
		return nil, err
	}

	res.Quotes = []models.AtletaQuotaItem{}
	rowsQ, errQ := s.pool.Query(ctx, `
		SELECT aq.id::text, aq.article_id::text, a.nom,
		       a.preu_base::float8, a.iva_percentatge::float8,
		       CASE WHEN a.preu_final IS NOT NULL AND a.preu_final <> 0 THEN a.preu_final::float8
		            ELSE ROUND((a.preu_base * (1 + a.iva_percentatge / 100.0))::numeric, 2)::float8 END,
		       a.periodicitat_mesos,
		       a.unitat_negoci_id::text, un.nom,
		       aq.entrenador_id::text, ent.nom,
		       aq.pausat, aq.pausat_per::text, aq.pausat_data,
		       aq.ordre
		FROM atleta_quotes aq
		JOIN fin_articles a ON a.id = aq.article_id
		LEFT JOIN fin_unitats_negoci un ON un.id = a.unitat_negoci_id
		LEFT JOIN entrenadors ent ON ent.id = aq.entrenador_id
		WHERE aq.usuari_id = $1
		ORDER BY aq.ordre ASC, aq.created_at ASC
	`, usuariID)
	if errQ == nil {
		for rowsQ.Next() {
			var qi models.AtletaQuotaItem
			if err := rowsQ.Scan(
				&qi.ID, &qi.ArticleID, &qi.ArticleNom,
				&qi.PreuBase, &qi.IvaPercentatge, &qi.TotalPvp,
				&qi.PeriodicitatMesos,
				&qi.CentreCostID, &qi.CentreCostNom,
				&qi.EntrenadorID, &qi.EntrenadorNom,
				&qi.Pausat, &qi.PausatPer, &qi.PausatData,
				&qi.Ordre,
			); err == nil {
				qi.TotalPvp = roundCurrency(qi.TotalPvp)
				res.Quotes = append(res.Quotes, qi)
			}
		}
		if err := rowsQ.Err(); err != nil {
			rowsQ.Close()
			return nil, err
		}
		rowsQ.Close()
	}

	res.UnitatNegociIDs = []string{}
	res.UnitatNegociNoms = []string{}
	rowsU, errU := s.pool.Query(ctx, `
		SELECT aun.unitat_negoci_id::text, un.nom
		FROM atleta_unitats_negoci aun
		JOIN fin_unitats_negoci un ON un.id = aun.unitat_negoci_id
		WHERE aun.usuari_id = $1
		ORDER BY un.ordre ASC, un.nom ASC
	`, usuariID)
	if errU == nil {
		for rowsU.Next() {
			var uid, unom string
			if err := rowsU.Scan(&uid, &unom); err == nil {
				res.UnitatNegociIDs = append(res.UnitatNegociIDs, uid)
				res.UnitatNegociNoms = append(res.UnitatNegociNoms, unom)
			}
		}
		if err := rowsU.Err(); err != nil {
			rowsU.Close()
			return nil, err
		}
		rowsU.Close()
	}

	allUNEs, errAllU := s.ListFinUnitatsNegoci(ctx)
	if errAllU == nil {
		activeUNEs := []models.FinUnitatNegoci{}
		for _, u := range allUNEs {
			if u.Activa {
				activeUNEs = append(activeUNEs, u)
			}
		}
		res.DisponiblesUnitatsNegoci = activeUNEs
	}

	if len(res.Quotes) > 0 {
		first := res.Quotes[0]
		firstArtID := first.ArticleID
		firstArtNom := first.ArticleNom
		firstPreuBase := first.PreuBase
		firstIva := first.IvaPercentatge
		firstPvp := first.TotalPvp
		res.ArticleQuotaID = &firstArtID
		res.ArticleQuotaNom = &firstArtNom
		res.ArticlePreuBase = &firstPreuBase
		res.ArticleIvaPct = &firstIva
		res.ArticleTotalPvp = &firstPvp
		res.PeriodicitatMesos = first.PeriodicitatMesos
		res.CentreCostID = first.CentreCostID
		res.CentreCostNom = first.CentreCostNom
	} else {
		res.ArticleQuotaNom = artNom
		res.ArticlePreuBase = preuBase
		res.ArticleIvaPct = ivaPct
		res.ArticleTotalPvp = totalPvp
		res.PeriodicitatMesos = periodicitat
		res.CentreCostID = unID
		res.CentreCostNom = unNom
	}
	res.PausatFacturacioPer = coachID
	res.PausatData = pausatData

	return &res, nil
}

func (s *PostgresStore) UpdateAtletaEconomica(ctx context.Context, athleteOrUserID string, req models.AtletaEconomicaRequest) (*models.AtletaEconomicaResponse, error) {
	usuariID, err := s.resolveUsuariID(ctx, athleteOrUserID)
	if err != nil {
		return nil, err
	}

	forma := req.FormaPagament
	if forma == "" {
		forma = "sepa_domiciliacio"
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var legacyArtID *uuid.UUID
	legacyPaused := req.PausatFacturacio

	if req.Quotes != nil {
		validQuotes := make([]models.UpsertAtletaQuotaInput, 0, len(*req.Quotes))
		for _, q := range *req.Quotes {
			if strings.TrimSpace(q.ArticleID) == "" {
				continue
			}
			q.ArticleID = strings.TrimSpace(q.ArticleID)
			validQuotes = append(validQuotes, q)
		}

		// Llegir quotes existents per detectar canvis d'estat de pausa
		existing := map[string]bool{}
		rowsEx, errEx := tx.Query(ctx, `SELECT id::text, pausat FROM atleta_quotes WHERE usuari_id = $1`, usuariID)
		if errEx != nil {
			return nil, errEx
		}
		for rowsEx.Next() {
			var qid string
			var qp bool
			if err := rowsEx.Scan(&qid, &qp); err != nil {
				rowsEx.Close()
				return nil, err
			}
			existing[qid] = qp
		}
		if err := rowsEx.Err(); err != nil {
			rowsEx.Close()
			return nil, err
		}
		rowsEx.Close()

		keepIDs := make([]string, 0, len(validQuotes))
		for _, q := range validQuotes {
			if q.ID != nil && *q.ID != "" {
				if _, ok := existing[*q.ID]; ok {
					keepIDs = append(keepIDs, *q.ID)
				}
			}
		}

		if len(keepIDs) == 0 {
			if _, err := tx.Exec(ctx, `DELETE FROM atleta_quotes WHERE usuari_id = $1`, usuariID); err != nil {
				return nil, err
			}
		} else {
			if _, err := tx.Exec(ctx, `DELETE FROM atleta_quotes WHERE usuari_id = $1 AND NOT (id = ANY($2::uuid[]))`, usuariID, keepIDs); err != nil {
				return nil, err
			}
		}

		allPaused := len(validQuotes) > 0
		for idx, q := range validQuotes {
			if !q.Pausat {
				allPaused = false
			}
			var qid string
			if q.ID != nil {
				qid = strings.TrimSpace(*q.ID)
			}
			if _, ok := existing[qid]; ok && qid != "" {
				if _, err := tx.Exec(ctx, `
					UPDATE atleta_quotes
					SET article_id = $1,
					    entrenador_id = $2,
					    pausat = $3,
					    pausat_per = CASE WHEN pausat <> $3 THEN $4::uuid ELSE pausat_per END,
					    pausat_data = CASE WHEN pausat <> $3 THEN now() ELSE pausat_data END,
					    ordre = $5,
					    updated_at = now()
					WHERE id = $6 AND usuari_id = $7
				`, q.ArticleID, nullableUUID(q.EntrenadorID), q.Pausat, nullableUUID(req.PausatPer), idx, qid, usuariID); err != nil {
					return nil, err
				}
			} else {
				if _, err := tx.Exec(ctx, `
					INSERT INTO atleta_quotes (usuari_id, article_id, entrenador_id, pausat, pausat_per, pausat_data, ordre)
					VALUES ($1, $2, $3, $4, CASE WHEN $4 THEN $5::uuid ELSE NULL END, CASE WHEN $4 THEN now() ELSE NULL END, $6)
				`, usuariID, q.ArticleID, nullableUUID(q.EntrenadorID), q.Pausat, nullableUUID(req.PausatPer), idx); err != nil {
					return nil, err
				}
			}
		}

		if len(validQuotes) > 0 {
			if parsed, errP := uuid.Parse(validQuotes[0].ArticleID); errP == nil {
				legacyArtID = &parsed
			}
			legacyPaused = allPaused
		} else {
			legacyArtID = nil
		}
	} else {
		if req.ArticleQuotaID != nil && *req.ArticleQuotaID != "" {
			parsed, err := uuid.Parse(*req.ArticleQuotaID)
			if err == nil {
				legacyArtID = &parsed
			}
		}
		// Mirall cap a atleta_quotes per compatibilitat amb clients antics
		if legacyArtID != nil {
			var firstID string
			errF := tx.QueryRow(ctx, `
				SELECT id::text FROM atleta_quotes WHERE usuari_id = $1 ORDER BY ordre ASC, created_at ASC LIMIT 1
			`, usuariID).Scan(&firstID)
			if errF == nil && firstID != "" {
				if _, err := tx.Exec(ctx, `
					UPDATE atleta_quotes
					SET article_id = $1,
					    pausat = $2,
					    pausat_per = CASE WHEN pausat <> $2 THEN $3::uuid ELSE pausat_per END,
					    pausat_data = CASE WHEN pausat <> $2 THEN now() ELSE pausat_data END,
					    updated_at = now()
					WHERE id = $4
				`, *legacyArtID, legacyPaused, nullableUUID(req.PausatPer), firstID); err != nil {
					return nil, err
				}
			} else {
				if _, err := tx.Exec(ctx, `
					INSERT INTO atleta_quotes (usuari_id, article_id, entrenador_id, pausat, pausat_per, pausat_data, ordre)
					VALUES ($1, $2, NULL, $3, CASE WHEN $3 THEN $4::uuid ELSE NULL END, CASE WHEN $3 THEN now() ELSE NULL END, 0)
				`, usuariID, *legacyArtID, legacyPaused, nullableUUID(req.PausatPer)); err != nil {
					return nil, err
				}
			}
		} else {
			if _, err := tx.Exec(ctx, `DELETE FROM atleta_quotes WHERE usuari_id = $1`, usuariID); err != nil {
				return nil, err
			}
		}
	}

	_, err = tx.Exec(ctx, `
		UPDATE usuaris
		SET article_quota_id = $1,
		    forma_pagament = $2,
		    iban = $3,
		    pausat_facturacio = $4
		WHERE id = $5
	`, legacyArtID, forma, strings.TrimSpace(req.Iban), legacyPaused, usuariID)
	if err != nil {
		return nil, err
	}

	// Assegurar primer que existeix a fin_clients
	_, _ = tx.Exec(ctx, `
		INSERT INTO fin_clients (usuari_id, nom_fiscal, email, actiu)
		SELECT id, TRIM(nom || ' ' || COALESCE(cognoms, '')), email, TRUE
		FROM usuaris
		WHERE id = $1
		  AND NOT EXISTS (SELECT 1 FROM fin_clients fc WHERE fc.usuari_id = $1)
	`, usuariID)

	// Sincronitzar camps fiscals a fin_clients (iban viu a usuaris, NO a fin_clients!)
	setClauses := []string{"updated_at = now()"}
	args := []interface{}{usuariID}
	argIdx := 2

	if req.NomFiscal != nil && strings.TrimSpace(*req.NomFiscal) != "" {
		setClauses = append(setClauses, fmt.Sprintf("nom_fiscal = $%d", argIdx))
		args = append(args, strings.TrimSpace(*req.NomFiscal))
		argIdx++
	}
	if req.TipusIDFiscal != nil && strings.TrimSpace(*req.TipusIDFiscal) != "" {
		setClauses = append(setClauses, fmt.Sprintf("tipus_id_fiscal = $%d", argIdx))
		args = append(args, strings.TrimSpace(*req.TipusIDFiscal))
		argIdx++
	}
	if req.NifCif != nil {
		setClauses = append(setClauses, fmt.Sprintf("nif_cif = $%d", argIdx))
		args = append(args, strings.TrimSpace(*req.NifCif))
		argIdx++
	}
	if req.Adreca != nil {
		setClauses = append(setClauses, fmt.Sprintf("adreca = $%d", argIdx))
		args = append(args, strings.TrimSpace(*req.Adreca))
		argIdx++
	}
	if req.Poblacio != nil {
		setClauses = append(setClauses, fmt.Sprintf("poblacio = $%d", argIdx))
		args = append(args, strings.TrimSpace(*req.Poblacio))
		argIdx++
	}
	if req.Provincia != nil {
		setClauses = append(setClauses, fmt.Sprintf("provincia = $%d", argIdx))
		args = append(args, strings.TrimSpace(*req.Provincia))
		argIdx++
	}
	if req.Pais != nil && strings.TrimSpace(*req.Pais) != "" {
		setClauses = append(setClauses, fmt.Sprintf("pais = $%d", argIdx))
		args = append(args, strings.TrimSpace(*req.Pais))
		argIdx++
	}
	if req.Cp != nil {
		setClauses = append(setClauses, fmt.Sprintf("cp = $%d", argIdx))
		args = append(args, strings.TrimSpace(*req.Cp))
		argIdx++
	}
	if req.Telefon != nil {
		setClauses = append(setClauses, fmt.Sprintf("telefon = $%d", argIdx))
		args = append(args, strings.TrimSpace(*req.Telefon))
		argIdx++
	}

	if len(setClauses) > 1 {
		query := fmt.Sprintf("UPDATE fin_clients SET %s WHERE usuari_id = $1", strings.Join(setClauses, ", "))
		_, _ = tx.Exec(ctx, query, args...)
	}

	if req.UnitatNegociIDs != nil {
		_, _ = tx.Exec(ctx, `DELETE FROM atleta_unitats_negoci WHERE usuari_id = $1`, usuariID)
		for _, rawUID := range req.UnitatNegociIDs {
			uid := strings.TrimSpace(rawUID)
			if uid == "" {
				continue
			}
			_, _ = tx.Exec(ctx, `
				INSERT INTO atleta_unitats_negoci (usuari_id, unitat_negoci_id)
				VALUES ($1, $2)
				ON CONFLICT DO NOTHING
			`, usuariID, uid)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return s.GetAtletaEconomica(ctx, usuariID)
}

func (s *PostgresStore) UpdateAtletaPausaFacturacio(ctx context.Context, athleteOrUserID string, pausat bool, coachID string) error {
	usuariID, err := s.resolveUsuariID(ctx, athleteOrUserID)
	if err != nil {
		return err
	}

	var coachUUID *string
	if coachID != "" {
		coachUUID = &coachID
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `
		UPDATE usuaris
		SET pausat_facturacio = $1,
		    pausat_facturacio_per = $2,
		    pausat_facturacio_data = now()
		WHERE id = $3
	`, pausat, nullableUUID(coachUUID), usuariID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		UPDATE atleta_quotes
		SET pausat = $1,
		    pausat_per = $2,
		    pausat_data = now(),
		    updated_at = now()
		WHERE usuari_id = $3
	`, pausat, nullableUUID(coachUUID), usuariID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// ============================================================
// 2. GRAELLA DE FACTURACIÓ PERIÒDICA DEL MES
// ============================================================

func (s *PostgresStore) GetGraellaMes(ctx context.Context, mes string) (*models.GraellaMesResponse, error) {
	if mes == "" {
		mes = time.Now().Format("2006-01")
	}
	monthStart, monthEnd, err := monthRangeBounds(mes)
	if err != nil {
		return nil, err
	}

	// Obtenir dia límit configurat a l'empresa
	diaLimit := 5
	_ = s.pool.QueryRow(ctx, `SELECT COALESCE(dia_limit_pagament, 5) FROM fin_configuracio_empresa WHERE id = 1`).Scan(&diaLimit)
	if diaLimit < 1 || diaLimit > 27 {
		diaLimit = 5
	}
	vencimentMes := fmt.Sprintf("%s-%02d", mes, diaLimit)

	items := []models.GraellaMesItem{}
	var totalPvp, totalBase, totalIva float64

	// 1. Quotes d'Atletes Actius (1-a-N des de atleta_quotes)
	rowsA, errA := s.pool.Query(ctx, `
		SELECT aq.id::text, u.id::text, fc.id::text, fc.nom_fiscal, COALESCE(fc.nif_cif, ''),
		       a.id::text, a.nom, a.unitat_negoci_id::text, un.nom,
		       CASE WHEN a.preu_final <> 0 THEN a.preu_final::float8 ELSE ROUND((a.preu_base * (1.0 + a.iva_percentatge / 100.0))::numeric, 2)::float8 END,
		       a.iva_percentatge::float8,
		       u.forma_pagament, COALESCE(u.iban, ''),
		       aq.pausat,
		       COALESCE(aq.entrenador_id, atl.entrenador_id)::text, ent.nom,
		       ja_emesa.id::text, ja_emesa.numero_complet
		FROM atleta_quotes aq
		JOIN usuaris u ON u.id = aq.usuari_id
		JOIN fin_clients fc ON fc.usuari_id = u.id
		JOIN fin_articles a ON a.id = aq.article_id
		LEFT JOIN fin_unitats_negoci un ON un.id = a.unitat_negoci_id
		LEFT JOIN atletes atl ON atl.usuari_id = u.id
		LEFT JOIN entrenadors ent ON ent.id = COALESCE(aq.entrenador_id, atl.entrenador_id)
		LEFT JOIN LATERAL (
			SELECT fv.id, fv.numero_complet
			FROM fin_factures_venda fv
			WHERE fv.client_id = fc.id
			  AND fv.estat_document = 'emesa'
			  AND fv.tipus_factura = 'F1'
			  AND fv.training_camp_id IS NULL
			  AND (fv.atleta_quota_id = aq.id OR (fv.atleta_quota_id IS NULL AND fv.article_id = aq.article_id))
			  AND (
				  (fv.periode_inici >= $1::date AND fv.periode_inici < $2::date)
				  OR (fv.data_emissio >= $1::date AND fv.data_emissio < $2::date)
			  )
			ORDER BY fv.created_at DESC
			LIMIT 1
		) ja_emesa ON TRUE
		WHERE u.rol = 'atleta' AND u.actiu = TRUE
		ORDER BY u.nom ASC, u.cognoms ASC, aq.ordre ASC, a.nom ASC
	`, monthStart, monthEnd)
	if errA == nil {
		defer rowsA.Close()
		for rowsA.Next() {
			var aqID, uID, cID, cNom, cNif, aID, aNom, forma, iban string
			var unID, unNom, coachID, coachNom, jaID, jaNum *string
			var pvp, ivaPct float64
			var pausat bool

			if err := rowsA.Scan(&aqID, &uID, &cID, &cNom, &cNif, &aID, &aNom, &unID, &unNom, &pvp, &ivaPct, &forma, &iban, &pausat, &coachID, &coachNom, &jaID, &jaNum); err == nil {
				pvp = roundCurrency(pvp)
				base := roundCurrency(pvp / (1.0 + ivaPct/100.0))
				ivaImp := roundCurrency(pvp - base)
				concepte := fmt.Sprintf("%s - %s", aNom, formatMonthCatalan(mes))
				jaEmesa := jaID != nil && *jaID != ""

				item := models.GraellaMesItem{
					ID:             aqID,
					TipusOrigen:    "quota_recurrent",
					UsuariID:       &uID,
					AtletaQuotaID:  &aqID,
					ArticleNom:     &aNom,
					ClientID:       cID,
					ClientNom:      cNom,
					ClientNif:      cNif,
					Concepte:       concepte,
					FormaPagament:  forma,
					Iban:           iban,
					CentreCostID:   unID,
					CentreCostNom:  unNom,
					EntrenadorID:   coachID,
					EntrenadorNom:  coachNom,
					ArticleID:      &aID,
					BaseImposable:  base,
					IvaPercentatge: ivaPct,
					IvaImport:      ivaImp,
					TotalPvp:       pvp,
					Pausat:         pausat,
					DataVenciment:  vencimentMes,
					JaEmesa:        jaEmesa,
					FacturaID:      jaID,
					FacturaNumero:  jaNum,
				}
				items = append(items, item)

				if !pausat && !jaEmesa {
					totalPvp += pvp
					totalBase += base
					totalIva += ivaImp
				}
			}
		}
		if err := rowsA.Err(); err != nil {
			return nil, err
		}
	}

	// 2. Fites de Vendes a Terminis (Opció B / Plans Camp) pendents d'emetre aquest mes
	rowsF, errF := s.pool.Query(ctx, `
		SELECT f.id, pc.client_id, c.nom_fiscal, COALESCE(c.nif_cif, ''),
		       f.concepte_fita, pc.unitat_negoci_id, un.nom, pc.article_id,
		       f.base_imposable::float8, f.iva_percentatge::float8,
		       TO_CHAR(f.data_prevista, 'YYYY-MM-DD'),
		       atl.entrenador_id, ent.nom
		FROM fin_plans_camp_fites f
		JOIN fin_plans_camp pc ON pc.id = f.pla_camp_id
		JOIN fin_clients c ON c.id = pc.client_id
		LEFT JOIN fin_unitats_negoci un ON un.id = pc.unitat_negoci_id
		LEFT JOIN atletes atl ON atl.usuari_id = c.usuari_id
		LEFT JOIN entrenadors ent ON ent.id = atl.entrenador_id
		WHERE f.factura_id IS NULL
		  AND f.data_prevista >= $1::date AND f.data_prevista < $2::date
		ORDER BY f.data_prevista ASC
	`, monthStart, monthEnd)
	if errF == nil {
		defer rowsF.Close()
		for rowsF.Next() {
			var fID, cID, cNom, cNif, fConcepte, dataPrev string
			var unID, unNom, aID, coachID, coachNom *string
			var base, ivaPct float64

			if err := rowsF.Scan(&fID, &cID, &cNom, &cNif, &fConcepte, &unID, &unNom, &aID, &base, &ivaPct, &dataPrev, &coachID, &coachNom); err == nil {
				ivaImp := roundCurrency(base * ivaPct / 100.0)
				pvp := roundCurrency(base + ivaImp)

				item := models.GraellaMesItem{
					ID:             fID,
					TipusOrigen:    "venciment_pactat",
					FitaID:         &fID,
					ClientID:       cID,
					ClientNom:      cNom,
					ClientNif:      cNif,
					Concepte:       fConcepte,
					FormaPagament:  "sepa_domiciliacio",
					CentreCostID:   unID,
					CentreCostNom:  unNom,
					EntrenadorID:   coachID,
					EntrenadorNom:  coachNom,
					ArticleID:      aID,
					BaseImposable:  base,
					IvaPercentatge: ivaPct,
					IvaImport:      ivaImp,
					TotalPvp:       pvp,
					Pausat:         false,
					DataVenciment:  dataPrev,
					JaEmesa:        false,
				}
				items = append(items, item)
				totalPvp += pvp
				totalBase += base
				totalIva += ivaImp
			}
		}
		if err := rowsF.Err(); err != nil {
			return nil, err
		}
	}

	var pendents, emeses int
	for _, it := range items {
		if it.JaEmesa {
			emeses++
		} else if !it.Pausat {
			pendents++
		}
	}

	return &models.GraellaMesResponse{
		Mes:       mes,
		Items:     items,
		TotalPvp:  roundCurrency(totalPvp),
		TotalBase: roundCurrency(totalBase),
		TotalIva:  roundCurrency(totalIva),
		Count:     len(items),
		Pendents:  pendents,
		Emeses:    emeses,
	}, nil
}

func (s *PostgresStore) EmetreGraella(ctx context.Context, req models.EmetreGraellaRequest) (*models.EmetreGraellaResponse, error) {
	if len(req.Items) == 0 {
		return nil, fmt.Errorf("cap element seleccionat per a facturar")
	}
	var out *models.EmetreGraellaResponse
	err := s.withAdvisoryLock(ctx, "emetre_graella:"+req.Mes, func(lockCtx context.Context) error {
		var errInner error
		out, errInner = s.emetreGraellaLocked(lockCtx, req)
		return errInner
	})
	return out, err
}

func (s *PostgresStore) emetreGraellaLocked(ctx context.Context, req models.EmetreGraellaRequest) (*models.EmetreGraellaResponse, error) {
	monthStart, monthEnd, err := monthRangeBounds(req.Mes)
	if err != nil {
		return nil, err
	}

	diaLimit := 5
	_ = s.pool.QueryRow(ctx, `SELECT COALESCE(dia_limit_pagament, 5) FROM fin_configuracio_empresa WHERE id = 1`).Scan(&diaLimit)
	if diaLimit < 1 || diaLimit > 27 {
		diaLimit = 5
	}
	dataEmissio := fmt.Sprintf("%s-01", req.Mes)
	periodeInici := dataEmissio
	periodeFi := lastDayOfMonth(req.Mes)
	dataVenciment := fmt.Sprintf("%s-%02d", req.Mes, diaLimit)

	facturesCreades := 0
	totalFacturat := 0.0
	facturaIDs := []string{}

	for _, it := range req.Items {
		if it.TipusOrigen == "venciment_pactat" && it.FitaID != nil && *it.FitaID != "" {
			// Generar esborrany des de fita i emetre
			fv, err := s.GenerateDraftFromCampFita(ctx, *it.FitaID)
			if err == nil && fv != nil {
				emesa, errE := s.EmetreFinFacturaVenda(ctx, fv.ID, models.EmetreFacturaRequest{
					SerieID:       req.SerieID,
					DataEmissio:   dataEmissio,
					DataVenciment: dataVenciment,
				})
				if errE == nil && emesa != nil {
					facturesCreades++
					totalFacturat += emesa.TotalFactura
					facturaIDs = append(facturaIDs, emesa.ID)
				}
			}
			continue
		}

		// Quota recurrent
		// Comprovar si ja s'havia emès la factura (F1) per a aquesta quota aquest mes
		var alreadyEmitted bool
		_ = s.pool.QueryRow(ctx, `
			SELECT EXISTS(
				SELECT 1 FROM fin_factures_venda
				WHERE client_id = $1
				  AND estat_document = 'emesa'
				  AND tipus_factura = 'F1'
				  AND training_camp_id IS NULL
				  AND (
					  ($4::uuid IS NOT NULL AND (atleta_quota_id = $4::uuid OR (atleta_quota_id IS NULL AND ($5::uuid IS NULL OR article_id = $5::uuid))))
					  OR ($4::uuid IS NULL AND ($5::uuid IS NULL OR article_id IS NULL OR article_id = $5::uuid))
				  )
				  AND (
					  (periode_inici >= $2::date AND periode_inici < $3::date)
					  OR (data_emissio >= $2::date AND data_emissio < $3::date)
				  )
			)
		`, it.ClientID, monthStart, monthEnd, nullableUUID(it.AtletaQuotaID), nullableUUID(it.ArticleID)).Scan(&alreadyEmitted)
		if alreadyEmitted {
			continue
		}

		// Obtenir unitat de negoci del centre de cost o per defecte
		var unitatID string
		if it.CentreCostID != nil && *it.CentreCostID != "" {
			unitatID = *it.CentreCostID
		} else {
			_ = s.pool.QueryRow(ctx, `SELECT id FROM fin_unitats_negoci ORDER BY created_at ASC LIMIT 1`).Scan(&unitatID)
		}

		upsertReq := models.UpsertFinFacturaVendaRequest{
			SerieID:         req.SerieID,
			ClientID:        it.ClientID,
			UnitatNegociID:  unitatID,
			EntrenadorID:    it.EntrenadorID,
			ArticleID:       it.ArticleID,
			AtletaQuotaID:   it.AtletaQuotaID,
			Concepte:        it.Concepte,
			BaseImposable:   it.BaseImposable,
			TotalPvp:        it.TotalPvp,
			IvaPercentatge:  it.IvaPercentatge,
			DataEmissio:     dataEmissio,
			DataVenciment:   dataVenciment,
			PeriodeInici:    periodeInici,
			PeriodeFi:       periodeFi,
			EmetreDirecte:   true,
			NotesTresoreria: fmt.Sprintf("Generada automàticament des de la Graella de Facturació del mes %s", req.Mes),
		}

		fv, err := s.CreateFinFacturaVenda(ctx, upsertReq)
		if err == nil && fv != nil {
			facturesCreades++
			totalFacturat += fv.TotalFactura
			facturaIDs = append(facturaIDs, fv.ID)
		}
	}

	return &models.EmetreGraellaResponse{
		FacturesCreades: facturesCreades,
		TotalFacturat:   roundCurrency(totalFacturat),
		FacturaIDs:      facturaIDs,
	}, nil
}

// ============================================================
// 3. GENERACIÓ DE DESPESES RECURRENTS DEL DIA 1
// ============================================================

func (s *PostgresStore) GenerarDespesesRecurrentsMes(ctx context.Context, anyMes string) (int, error) {
	if anyMes == "" {
		anyMes = time.Now().Format("2006-01")
	}
	monthStart, monthEnd, err := monthRangeBounds(anyMes)
	if err != nil {
		return 0, err
	}

	// Obtenir despeses marcades com a recurrents
	rows, err := s.pool.Query(ctx, `
		SELECT categoria, beneficiari_nom, concepte, unitat_negoci_id, entrenador_id,
		       import_total::float8, dia_mes_generacio
		FROM fin_despeses
		WHERE es_recurrent = TRUE
	`)
	if err != nil {
		return 0, err
	}
	defer rows.Close()

	type RecDespesa struct {
		Categoria   string
		Beneficiari string
		Concepte    string
		UnitatID    *string
		Entrenador  *string
		Import      float64
		DiaGen      int
	}

	plantilles := []RecDespesa{}
	for rows.Next() {
		var rd RecDespesa
		if err := rows.Scan(&rd.Categoria, &rd.Beneficiari, &rd.Concepte, &rd.UnitatID, &rd.Entrenador, &rd.Import, &rd.DiaGen); err == nil {
			plantilles = append(plantilles, rd)
		}
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}

	creades := 0
	dataDevengo := fmt.Sprintf("%s-01", anyMes)
	periodeFi := lastDayOfMonth(anyMes)

	for _, p := range plantilles {
		concepteMes := fmt.Sprintf("%s (%s)", p.Concepte, formatMonthCatalan(anyMes))
		// Comprovar si ja s'havia generat aquest mes
		var exists bool
		_ = s.pool.QueryRow(ctx, `
			SELECT EXISTS(
				SELECT 1 FROM fin_despeses
				WHERE beneficiari_nom = $1
				  AND data_devengo >= $2::date AND data_devengo < $3::date
			)
		`, p.Beneficiari, monthStart, monthEnd).Scan(&exists)

		if !exists {
			diaVenc := p.DiaGen
			if diaVenc <= 0 || diaVenc > 28 {
				diaVenc = 1
			}
			dataVenc := fmt.Sprintf("%s-%02d", anyMes, diaVenc)

			_, errI := s.CreateFinDespesa(ctx, models.UpsertFinDespesaRequest{
				Categoria:        p.Categoria,
				BeneficiariNom:   p.Beneficiari,
				Concepte:         concepteMes,
				UnitatNegociID:   p.UnitatID,
				EntrenadorID:     p.Entrenador,
				ImportTotal:      p.Import,
				EsRecurrent:      false, // La instància creada no és plantilla
				DiaMesGeneracio:  p.DiaGen,
				DataDevengo:      dataDevengo,
				DataVenciment:    dataVenc,
				PeriodeInici:     dataDevengo,
				PeriodeFi:        periodeFi,
				EstatPagament:    "pendent",
			})
			if errI == nil {
				creades++
			}
		}
	}

	return creades, nil
}

// ============================================================
// 4. CASHFLOW DINÀMIC (-X MESOS FINS A +Y MESOS)
// ============================================================

func (s *PostgresStore) GetDynamicCashflowForecast(ctx context.Context, pastMonths, futureMonths int) (*models.DynamicCashflowForecast, error) {
	if pastMonths < 0 {
		pastMonths = 0
	}
	if futureMonths < 0 {
		futureMonths = 0
	}
	if pastMonths+futureMonths > 12 {
		return nil, fmt.Errorf("la finestra de tresoreria (passat + futur) no pot superar els 12 mesos")
	}

	now := time.Now()
	columns, pastStart, currentStart, futureEnd := buildCashflowColumns(now, pastMonths, futureMonths)

	// Obtenir saldo actual a partir de la data de tall configurada
	var saldoInicialTall float64
	var dataTallSaldo string
	_ = s.pool.QueryRow(ctx, `SELECT COALESCE(saldo_inicial, 0)::float8, COALESCE(TO_CHAR(data_tall_saldo, 'YYYY-MM-DD'), '') FROM fin_configuracio_empresa WHERE id = 1`).Scan(&saldoInicialTall, &dataTallSaldo)

	var cobramentsConciliats, pagamentsConciliats float64
	if dataTallSaldo != "" {
		_ = s.pool.QueryRow(ctx, `
			SELECT COALESCE(SUM(import_cobrat), 0)::float8
			FROM fin_factures_venda
			WHERE estat_document = 'emesa'
			  AND COALESCE(data_conciliacio, data_emissio) >= $1::date
		`, dataTallSaldo).Scan(&cobramentsConciliats)
		_ = s.pool.QueryRow(ctx, `
			SELECT COALESCE((
				(SELECT COALESCE(SUM(total_pagar), 0)::float8 FROM fin_compres WHERE estat_pagament = 'pagada' AND COALESCE(data_conciliacio, data_emissio) >= $1::date) +
				(SELECT COALESCE(SUM(import_total), 0)::float8 FROM fin_despeses WHERE estat_pagament = 'pagada' AND COALESCE(data_conciliacio, data_devengo) >= $1::date)
			), 0)
		`, dataTallSaldo).Scan(&pagamentsConciliats)
	} else {
		_ = s.pool.QueryRow(ctx, `SELECT COALESCE(SUM(import_cobrat), 0)::float8 FROM fin_factures_venda WHERE estat_document = 'emesa'`).Scan(&cobramentsConciliats)
		_ = s.pool.QueryRow(ctx, `
			SELECT COALESCE((
				(SELECT COALESCE(SUM(total_pagar), 0)::float8 FROM fin_compres WHERE estat_pagament = 'pagada') +
				(SELECT COALESCE(SUM(import_total), 0)::float8 FROM fin_despeses WHERE estat_pagament = 'pagada')
			), 0)
		`).Scan(&pagamentsConciliats)
	}

	saldoActual := roundCurrency(saldoInicialTall + cobramentsConciliats - pagamentsConciliats)

	// Calculem la suma mensual aproximada de quotes (1-a-N)
	var totalQuotesRecurrents float64
	_ = s.pool.QueryRow(ctx, `
		SELECT COALESCE(SUM(CASE WHEN a.preu_final <> 0 THEN a.preu_final ELSE a.preu_base * (1 + a.iva_percentatge / 100.0) END), 0)::float8
		FROM atleta_quotes aq
		JOIN usuaris u ON u.id = aq.usuari_id
		JOIN fin_articles a ON a.id = aq.article_id
		WHERE u.rol = 'atleta' AND u.actiu = TRUE AND aq.pausat = FALSE
	`).Scan(&totalQuotesRecurrents)

	var totalDespesesRecurrents float64
	_ = s.pool.QueryRow(ctx, `
		SELECT COALESCE(SUM(import_total), 0)::float8 FROM fin_despeses WHERE es_recurrent = TRUE
	`).Scan(&totalDespesesRecurrents)

	// Consultes agrupades en bloc per evitar N+1 per mes
	var pastVendes, pastCompres, pastDespeses map[string]float64
	if pastMonths > 0 {
		var err error
		pastVendes, err = s.queryMonthlySums(ctx, `
			SELECT TO_CHAR(data_emissio, 'YYYY-MM') AS ym, COALESCE(SUM(import_cobrat), 0)::float8
			FROM fin_factures_venda
			WHERE estat_document = 'emesa' AND data_emissio >= $1::date AND data_emissio < $2::date
			GROUP BY ym
		`, pastStart, currentStart)
		if err != nil {
			return nil, err
		}
		pastCompres, err = s.queryMonthlySums(ctx, `
			SELECT TO_CHAR(data_emissio, 'YYYY-MM') AS ym, COALESCE(SUM(total_pagar), 0)::float8
			FROM fin_compres
			WHERE estat_pagament = 'pagada' AND data_emissio >= $1::date AND data_emissio < $2::date
			GROUP BY ym
		`, pastStart, currentStart)
		if err != nil {
			return nil, err
		}
		pastDespeses, err = s.queryMonthlySums(ctx, `
			SELECT TO_CHAR(data_devengo, 'YYYY-MM') AS ym, COALESCE(SUM(import_total), 0)::float8
			FROM fin_despeses
			WHERE estat_pagament = 'pagada' AND data_devengo >= $1::date AND data_devengo < $2::date
			GROUP BY ym
		`, pastStart, currentStart)
		if err != nil {
			return nil, err
		}
	}

	futureFites, err := s.queryMonthlySums(ctx, `
		SELECT TO_CHAR(f.data_prevista, 'YYYY-MM') AS ym, COALESCE(SUM(f.base_imposable * (1 + f.iva_percentatge / 100.0)), 0)::float8
		FROM fin_plans_camp_fites f
		WHERE f.data_prevista >= $1::date AND f.data_prevista < $2::date
		GROUP BY ym
	`, currentStart, futureEnd)
	if err != nil {
		return nil, err
	}
	futureCompres, err := s.queryMonthlySums(ctx, `
		SELECT TO_CHAR(data_venciment, 'YYYY-MM') AS ym, COALESCE(SUM(total_pagar), 0)::float8
		FROM fin_compres
		WHERE estat_pagament = 'pendent' AND data_venciment >= $1::date AND data_venciment < $2::date
		GROUP BY ym
	`, currentStart, futureEnd)
	if err != nil {
		return nil, err
	}

	populateCashflowColumns(columns, saldoActual, totalQuotesRecurrents, totalDespesesRecurrents, pastVendes, pastCompres, pastDespeses, futureFites, futureCompres)

	return &models.DynamicCashflowForecast{
		PastMonths:   pastMonths,
		FutureMonths: futureMonths,
		SaldoActual:  saldoActual,
		Columns:      columns,
	}, nil
}

// Helpers
func monthRangeBounds(ym string) (string, string, error) {
	t, err := time.Parse("2006-01", strings.TrimSpace(ym))
	if err != nil {
		return "", "", fmt.Errorf("mes invàlid (format esperat YYYY-MM): %w", err)
	}
	return t.Format("2006-01-02"), t.AddDate(0, 1, 0).Format("2006-01-02"), nil
}

func buildCashflowColumns(now time.Time, pastMonths, futureMonths int) (cols []models.CashflowMonthColumn, pastStart, currentStart, futureEnd string) {
	firstOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())
	cols = make([]models.CashflowMonthColumn, 0, pastMonths+1+futureMonths)

	for i := pastMonths; i >= 1; i-- {
		t := firstOfMonth.AddDate(0, -i, 0)
		cols = append(cols, models.CashflowMonthColumn{
			MonthKey: t.Format("2006-01"),
			Label:    formatMonthShort(t),
			Tipus:    "past",
		})
	}
	cols = append(cols, models.CashflowMonthColumn{
		MonthKey: firstOfMonth.Format("2006-01"),
		Label:    formatMonthShort(firstOfMonth) + " (Actual)",
		Tipus:    "current",
	})
	for i := 1; i <= futureMonths; i++ {
		t := firstOfMonth.AddDate(0, i, 0)
		cols = append(cols, models.CashflowMonthColumn{
			MonthKey: t.Format("2006-01"),
			Label:    formatMonthShort(t),
			Tipus:    "future",
		})
	}

	pastStart = firstOfMonth.AddDate(0, -pastMonths, 0).Format("2006-01-02")
	currentStart = firstOfMonth.Format("2006-01-02")
	futureEnd = firstOfMonth.AddDate(0, futureMonths+1, 0).Format("2006-01-02")
	return cols, pastStart, currentStart, futureEnd
}

func populateCashflowColumns(
	columns []models.CashflowMonthColumn,
	saldoActual, totalQuotesRecurrents, totalDespesesRecurrents float64,
	pastVendes, pastCompres, pastDespeses, futureFites, futureCompres map[string]float64,
) {
	runningBalance := saldoActual
	for idx := range columns {
		col := &columns[idx]
		mKey := col.MonthKey
		col.SaldoInicial = runningBalance

		if col.Tipus == "past" {
			col.QuotesAtletes = pastVendes[mKey]
			col.Compres = pastCompres[mKey]
			col.Despeses = pastDespeses[mKey]
		} else {
			col.QuotesAtletes = roundCurrency(totalQuotesRecurrents)
			col.VendesFites = futureFites[mKey]
			col.Compres = futureCompres[mKey]
			col.Despeses = roundCurrency(totalDespesesRecurrents)
		}

		col.Net = roundCurrency((col.QuotesAtletes + col.VendesFites) - (col.Compres + col.Despeses))
		col.SaldoFinal = roundCurrency(col.SaldoInicial + col.Net)
		runningBalance = col.SaldoFinal
	}
}

func (s *PostgresStore) queryMonthlySums(ctx context.Context, query string, startDate, endDate string) (map[string]float64, error) {
	rows, err := s.pool.Query(ctx, query, startDate, endDate)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	sums := map[string]float64{}
	for rows.Next() {
		var ym string
		var total float64
		if err := rows.Scan(&ym, &total); err != nil {
			return nil, err
		}
		sums[ym] = total
	}
	return sums, rows.Err()
}
func formatMonthCatalan(ym string) string {
	parts := strings.Split(ym, "-")
	if len(parts) != 2 {
		return ym
	}
	mesos := map[string]string{
		"01": "Gener", "02": "Febrer", "03": "Març", "04": "Abril",
		"05": "Maig", "06": "Juny", "07": "Juliol", "08": "Agost",
		"09": "Setembre", "10": "Octubre", "11": "Novembre", "12": "Desembre",
	}
	return fmt.Sprintf("%s %s", mesos[parts[1]], parts[0])
}

func formatMonthShort(t time.Time) string {
	mesosShort := []string{"Gen", "Feb", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Des"}
	return fmt.Sprintf("%s %02d", mesosShort[t.Month()-1], t.Year()%100)
}

func lastDayOfMonth(ym string) string {
	t, err := time.Parse("2006-01", ym)
	if err != nil {
		return ym + "-28"
	}
	nextMonth := t.AddDate(0, 1, 0)
	lastDay := nextMonth.AddDate(0, 0, -1)
	return lastDay.Format("2006-01-02")
}
