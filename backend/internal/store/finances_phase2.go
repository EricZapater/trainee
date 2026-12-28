package store

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"sort"
	"time"

	"trainee-backend/internal/models"
)

func (s *PostgresStore) UpdateFacturaVendaEntrenador(ctx context.Context, id string, entrenadorID *string) (*models.FinFacturaVenda, error) {
	var liquidada bool
	err := s.pool.QueryRow(ctx, `SELECT COALESCE(liquidada, FALSE) FROM fin_factures_venda WHERE id = $1`, id).Scan(&liquidada)
	if err != nil {
		return nil, err
	}
	if liquidada {
		return nil, fmt.Errorf("no es pot canviar l'entrenador d'una factura que ja està marcada com a liquidada")
	}
	_, err = s.pool.Exec(ctx, `
		UPDATE fin_factures_venda
		SET entrenador_id = $1, updated_at = now()
		WHERE id = $2
	`, nullableUUID(entrenadorID), id)
	if err != nil {
		return nil, err
	}
	return s.GetFinFacturaVendaByID(ctx, id)
}

func (s *PostgresStore) ToggleFacturaVendaLiquidada(ctx context.Context, id string, liquidada bool) (*models.FinFacturaVenda, error) {
	_, err := s.pool.Exec(ctx, `
		UPDATE fin_factures_venda
		SET liquidada = $1,
		    liquidada_at = CASE WHEN $1 THEN now() ELSE NULL END,
		    liquidacio_id = CASE WHEN $1 THEN liquidacio_id ELSE NULL END,
		    updated_at = now()
		WHERE id = $2
	`, liquidada, id)
	if err != nil {
		return nil, err
	}
	return s.GetFinFacturaVendaByID(ctx, id)
}

// ============================================================
// 1. Cobraments Parcials i Saldos de Factura de Venda
// ============================================================

func (s *PostgresStore) ListFinFacturaCobraments(ctx context.Context, facturaID string) ([]models.FinFacturaCobrament, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, factura_id, TO_CHAR(data_cobrament, 'YYYY-MM-DD'), import::float8,
		       metode_pagament, notes, created_by, created_at
		FROM fin_factures_cobraments
		WHERE factura_id = $1
		ORDER BY data_cobrament ASC, created_at ASC
	`, facturaID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.FinFacturaCobrament{}
	for rows.Next() {
		var c models.FinFacturaCobrament
		if err := rows.Scan(&c.ID, &c.FacturaID, &c.DataCobrament, &c.Import, &c.MetodePagament, &c.Notes, &c.CreatedBy, &c.CreatedAt); err != nil {
			return nil, err
		}
		list = append(list, c)
	}
	return list, rows.Err()
}

// allocateAmountsByPercent reparteix un import en cèntims exactes aplicant el mètode de resta major
// quan els percentatges sumen 100%, evitant desquadraments de ±0,01 €.
func allocateAmountsByPercent(total float64, pcts []float64) []float64 {
	n := len(pcts)
	out := make([]float64, n)
	if n == 0 {
		return out
	}
	totalCents := int64(math.Round(total * 100.0))
	pctSum := 0.0
	for _, p := range pcts {
		pctSum += p
	}
	if math.Abs(pctSum-100.0) > 0.01 {
		for i, p := range pcts {
			out[i] = roundCurrency(total * p / 100.0)
		}
		return out
	}

	type rem struct {
		idx  int
		frac float64
	}
	floors := make([]int64, n)
	rems := make([]rem, n)
	var sumFloors int64
	for i, p := range pcts {
		exact := float64(totalCents) * p / 100.0
		fl := math.Floor(exact)
		floors[i] = int64(fl)
		sumFloors += floors[i]
		rems[i] = rem{idx: i, frac: exact - fl}
	}
	diff := totalCents - sumFloors
	sort.Slice(rems, func(i, j int) bool {
		if math.Abs(rems[i].frac-rems[j].frac) > 1e-9 {
			return rems[i].frac > rems[j].frac
		}
		return rems[i].idx < rems[j].idx
	})
	for k := int64(0); k < diff && int(k) < n; k++ {
		floors[rems[k].idx]++
	}
	for i := 0; i < n; i++ {
		out[i] = float64(floors[i]) / 100.0
	}
	return out
}

func (s *PostgresStore) recalcFacturaCobramentTx(ctx context.Context, q dbtx, facturaID string) error {
	var estatDoc, currEstatCob string
	var totalFactura float64
	err := q.QueryRow(ctx, `
		SELECT estat_document, estat_cobrament, total_factura::float8
		FROM fin_factures_venda
		WHERE id = $1
	`, facturaID).Scan(&estatDoc, &currEstatCob, &totalFactura)
	if err != nil {
		return err
	}

	var sumCobrat float64
	var lastData *string
	if err := q.QueryRow(ctx, `
		SELECT COALESCE(SUM(import), 0)::float8,
		       MAX(TO_CHAR(data_cobrament, 'YYYY-MM-DD'))
		FROM fin_factures_cobraments
		WHERE factura_id = $1
	`, facturaID).Scan(&sumCobrat, &lastData); err != nil {
		return err
	}

	sumCobrat = roundCurrency(sumCobrat)

	if currEstatCob == "compensada" {
		_, err = q.Exec(ctx, `
			UPDATE fin_factures_venda
			SET import_cobrat = $1, import_pendent = 0, updated_at = now()
			WHERE id = $2
		`, sumCobrat, facturaID)
		return err
	}

	if totalFactura <= 0 {
		pendent := totalFactura
		if currEstatCob == "pagada" {
			pendent = 0
		}
		_, err = q.Exec(ctx, `
			UPDATE fin_factures_venda
			SET import_cobrat = CASE WHEN estat_cobrament = 'pagada' THEN total_factura ELSE 0 END,
			    import_pendent = $1, updated_at = now()
			WHERE id = $2
		`, roundCurrency(pendent), facturaID)
		return err
	}

	pendent := roundCurrency(math.Max(0, totalFactura-sumCobrat))
	nextEstat := currEstatCob
	var nextDataConc *string

	if pendent <= 0.009 {
		pendent = 0
		sumCobrat = roundCurrency(totalFactura)
		nextEstat = "pagada"
		nextDataConc = lastData
	} else if sumCobrat > 0 {
		if currEstatCob != "impagada" {
			nextEstat = "parcial"
		}
		nextDataConc = nil
	} else {
		if currEstatCob != "impagada" {
			nextEstat = "pendent"
		}
		nextDataConc = nil
	}

	_, err = q.Exec(ctx, `
		UPDATE fin_factures_venda
		SET import_cobrat = $1,
		    import_pendent = $2,
		    estat_cobrament = $3,
		    data_conciliacio = $4::date,
		    updated_at = now()
		WHERE id = $5
	`, sumCobrat, pendent, nextEstat, nextDataConc, facturaID)
	return err
}

func (s *PostgresStore) recalcFacturaCobrament(ctx context.Context, facturaID string) (*models.FinFacturaVenda, error) {
	if err := s.recalcFacturaCobramentTx(ctx, s.pool, facturaID); err != nil {
		return nil, err
	}
	return s.GetFinFacturaVendaByID(ctx, facturaID)
}

func (s *PostgresStore) CreateFinFacturaCobrament(ctx context.Context, facturaID string, req models.CreateFinFacturaCobramentRequest, createdBy *string) (*models.FinFacturaVenda, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var estatDoc, estatCob string
	var totalFactura, importPendent float64
	if err := tx.QueryRow(ctx, `
		SELECT estat_document, estat_cobrament, total_factura::float8, import_pendent::float8
		FROM fin_factures_venda
		WHERE id = $1
		FOR UPDATE
	`, facturaID).Scan(&estatDoc, &estatCob, &totalFactura, &importPendent); err != nil {
		return nil, fmt.Errorf("factura no trobada: %w", err)
	}
	if estatDoc != "emesa" {
		return nil, fmt.Errorf("només es poden registrar cobraments sobre factures emeses")
	}
	if totalFactura <= 0 {
		return nil, fmt.Errorf("no es poden afegir cobraments parcials sobre abonaments negatius")
	}

	imp := roundCurrency(req.Import)
	if imp <= 0 {
		return nil, fmt.Errorf("l'import del cobrament ha de ser superior a 0")
	}
	if imp > importPendent+0.02 {
		return nil, fmt.Errorf("l'import del cobrament (%.2f €) supera el saldo pendent de la factura (%.2f €)", imp, importPendent)
	}
	if imp > importPendent {
		imp = importPendent
	}

	metode := req.MetodePagament
	if metode == "" {
		metode = "transferencia"
	}

	// Si estava marcada com a impagada i ara rep un pagament, reactivem el cicle de cobrament
	if estatCob == "impagada" {
		if _, err := tx.Exec(ctx, `UPDATE fin_factures_venda SET estat_cobrament = 'parcial', data_impagament = NULL WHERE id = $1`, facturaID); err != nil {
			return nil, err
		}
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO fin_factures_cobraments (factura_id, data_cobrament, import, metode_pagament, notes, created_by)
		VALUES ($1, $2::date, $3, $4, $5, $6)
	`, facturaID, req.DataCobrament, imp, metode, req.Notes, nullableUUID(createdBy))
	if err != nil {
		return nil, err
	}

	if err := s.recalcFacturaCobramentTx(ctx, tx, facturaID); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.GetFinFacturaVendaByID(ctx, facturaID)
}

func (s *PostgresStore) DeleteFinFacturaCobrament(ctx context.Context, facturaID, cobramentID string) (*models.FinFacturaVenda, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var lockedID string
	if err := tx.QueryRow(ctx, `SELECT id FROM fin_factures_venda WHERE id = $1 FOR UPDATE`, facturaID).Scan(&lockedID); err != nil {
		return nil, fmt.Errorf("factura no trobada: %w", err)
	}

	tag, err := tx.Exec(ctx, `DELETE FROM fin_factures_cobraments WHERE id = $1 AND factura_id = $2`, cobramentID, facturaID)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, fmt.Errorf("registre de cobrament no trobat")
	}
	// Si estava pagada, forcem pas a pendent/parcial al recalcular
	if _, err := tx.Exec(ctx, `UPDATE fin_factures_venda SET estat_cobrament = 'pendent' WHERE id = $1 AND estat_cobrament = 'pagada'`, facturaID); err != nil {
		return nil, err
	}
	if err := s.recalcFacturaCobramentTx(ctx, tx, facturaID); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.GetFinFacturaVendaByID(ctx, facturaID)
}

// ============================================================
// 2. Regles de Comissió entre Entrenadors & Liquidació Mensual
// ============================================================

func normalizeComissioReq(req *models.UpsertFinEntrenadorComissioRequest) error {
	if req.TipusBeneficiari != "estructura" {
		req.TipusBeneficiari = "entrenador"
	}
	if req.TipusBeneficiari == "entrenador" {
		if req.EntrenadorBeneficiariID == nil || *req.EntrenadorBeneficiariID == "" {
			return fmt.Errorf("cal seleccionar l'entrenador beneficiari de la comissió")
		}
		if *req.EntrenadorBeneficiariID == req.EntrenadorOrigenID {
			return fmt.Errorf("un entrenador no pot ser comissionista de si mateix")
		}
	} else {
		req.EntrenadorBeneficiariID = nil
	}

	if req.BaseCalcul != "total" && req.BaseCalcul != "base" {
		req.BaseCalcul = "ambdues"
	}
	if req.Ambit != "unitat_negoci" && req.Ambit != "article" {
		req.Ambit = "tot_comissionable"
	}
	if req.Ambit == "tot_comissionable" {
		req.UnitatNegociID = nil
		req.ArticleID = nil
	} else if req.Ambit == "unitat_negoci" {
		req.ArticleID = nil
		if req.UnitatNegociID == nil || *req.UnitatNegociID == "" {
			return fmt.Errorf("cal seleccionar la Unitat de Negoci per a aquest àmbit")
		}
	} else if req.Ambit == "article" {
		req.UnitatNegociID = nil
		if req.ArticleID == nil || *req.ArticleID == "" {
			return fmt.Errorf("cal seleccionar l'Article per a aquest àmbit")
		}
	}
	if req.MesFi != nil && *req.MesFi == "" {
		req.MesFi = nil
	}
	if req.MesFi != nil && *req.MesFi < req.MesInici {
		return fmt.Errorf("el mes de fi de vigència no pot ser anterior al mes d'inici")
	}
	return nil
}

func (s *PostgresStore) ListFinEntrenadorComissions(ctx context.Context) ([]models.FinEntrenadorComissio, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT ec.id, ec.entrenador_origen_id, eo.nom,
		       ec.tipus_beneficiari, ec.entrenador_beneficiari_id, COALESCE(eb.nom, 'Estructura / Empresa'),
		       ec.percentatge::float8, ec.base_calcul, ec.ambit,
		       ec.unitat_negoci_id, un.nom, ec.article_id, ar.nom,
		       ec.mes_inici, ec.mes_fi, ec.actiu, ec.notes, ec.created_at
		FROM fin_entrenador_comissions ec
		JOIN entrenadors eo ON eo.id = ec.entrenador_origen_id
		LEFT JOIN entrenadors eb ON eb.id = ec.entrenador_beneficiari_id
		LEFT JOIN fin_unitats_negoci un ON un.id = ec.unitat_negoci_id
		LEFT JOIN fin_articles ar ON ar.id = ec.article_id
		ORDER BY eo.nom ASC, ec.actiu DESC, ec.mes_inici DESC, ec.created_at ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.FinEntrenadorComissio{}
	for rows.Next() {
		var it models.FinEntrenadorComissio
		if err := rows.Scan(
			&it.ID, &it.EntrenadorOrigenID, &it.EntrenadorOrigenNom,
			&it.TipusBeneficiari, &it.EntrenadorBeneficiariID, &it.EntrenadorBeneficiariNom,
			&it.Percentatge, &it.BaseCalcul, &it.Ambit,
			&it.UnitatNegociID, &it.UnitatNegociNom, &it.ArticleID, &it.ArticleNom,
			&it.MesInici, &it.MesFi, &it.Actiu, &it.Notes, &it.CreatedAt,
		); err != nil {
			return nil, err
		}
		list = append(list, it)
	}
	return list, rows.Err()
}

func (s *PostgresStore) CreateFinEntrenadorComissio(ctx context.Context, req models.UpsertFinEntrenadorComissioRequest) (*models.FinEntrenadorComissio, error) {
	if err := normalizeComissioReq(&req); err != nil {
		return nil, err
	}
	var id string
	err := s.pool.QueryRow(ctx, `
		INSERT INTO fin_entrenador_comissions (
			entrenador_origen_id, tipus_beneficiari, entrenador_beneficiari_id,
			percentatge, base_calcul, ambit, unitat_negoci_id, article_id,
			mes_inici, mes_fi, actiu, notes
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
		RETURNING id
	`,
		req.EntrenadorOrigenID, req.TipusBeneficiari, nullableUUID(req.EntrenadorBeneficiariID),
		roundCurrency(req.Percentatge), req.BaseCalcul, req.Ambit,
		nullableUUID(req.UnitatNegociID), nullableUUID(req.ArticleID),
		req.MesInici, req.MesFi, req.Actiu, req.Notes,
	).Scan(&id)
	if err != nil {
		return nil, err
	}
	list, err := s.ListFinEntrenadorComissions(ctx)
	if err != nil {
		return nil, err
	}
	for _, it := range list {
		if it.ID == id {
			return &it, nil
		}
	}
	return nil, nil
}

func (s *PostgresStore) UpdateFinEntrenadorComissio(ctx context.Context, id string, req models.UpsertFinEntrenadorComissioRequest) (*models.FinEntrenadorComissio, error) {
	if err := normalizeComissioReq(&req); err != nil {
		return nil, err
	}
	_, err := s.pool.Exec(ctx, `
		UPDATE fin_entrenador_comissions
		SET entrenador_origen_id = $1, tipus_beneficiari = $2, entrenador_beneficiari_id = $3,
		    percentatge = $4, base_calcul = $5, ambit = $6, unitat_negoci_id = $7, article_id = $8,
		    mes_inici = $9, mes_fi = $10, actiu = $11, notes = $12, updated_at = now()
		WHERE id = $13
	`,
		req.EntrenadorOrigenID, req.TipusBeneficiari, nullableUUID(req.EntrenadorBeneficiariID),
		roundCurrency(req.Percentatge), req.BaseCalcul, req.Ambit,
		nullableUUID(req.UnitatNegociID), nullableUUID(req.ArticleID),
		req.MesInici, req.MesFi, req.Actiu, req.Notes, id,
	)
	if err != nil {
		return nil, err
	}
	list, _ := s.ListFinEntrenadorComissions(ctx)
	for _, it := range list {
		if it.ID == id {
			return &it, nil
		}
	}
	return nil, nil
}

func (s *PostgresStore) DeleteFinEntrenadorComissio(ctx context.Context, id string) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM fin_entrenador_comissions WHERE id = $1`, id)
	return err
}

func (s *PostgresStore) GetFinLiquidacioEntrenadors(ctx context.Context, mes, modeCalcul string) (*models.FinLiquidacioEntrenadorsResponse, error) {
	if modeCalcul != "base" {
		modeCalcul = "total"
	}
	monthStart, monthEnd, err := monthRangeBounds(mes)
	if err != nil {
		return nil, err
	}

	entrenadors, err := s.ListEntrenadors(ctx)
	if err != nil {
		return nil, err
	}

	allRules, err := s.ListFinEntrenadorComissions(ctx)
	if err != nil {
		return nil, err
	}
	activeRules := []models.FinEntrenadorComissio{}
	for _, r := range allRules {
		if !r.Actiu || r.MesInici > mes {
			continue
		}
		if r.MesFi != nil && *r.MesFi != "" && *r.MesFi < mes {
			continue
		}
		activeRules = append(activeRules, r)
	}

	type coachAcc struct {
		row      *models.FinLiquidacioEntrenadorRow
		artMap   map[string]*models.FinLiquidacioArticleGroup
		artOrder []string
	}

	byCoach := map[string]*coachAcc{}
	orderedIDs := []string{}
	for _, e := range entrenadors {
		byCoach[e.ID] = &coachAcc{
			row: &models.FinLiquidacioEntrenadorRow{
				EntrenadorID:     e.ID,
				EntrenadorNom:    e.Nom,
				PerArticle:       []models.FinLiquidacioArticleGroup{},
				DetallComissions: []models.FinLiquidacioComissioDetall{},
			},
			artMap:   map[string]*models.FinLiquidacioArticleGroup{},
			artOrder: []string{},
		}
		orderedIDs = append(orderedIDs, e.ID)
	}
	byCoach["__none__"] = &coachAcc{
		row: &models.FinLiquidacioEntrenadorRow{
			EntrenadorID:     "__none__",
			EntrenadorNom:    "Sense Entrenador / Estructura",
			PerArticle:       []models.FinLiquidacioArticleGroup{},
			DetallComissions: []models.FinLiquidacioComissioDetall{},
		},
		artMap:   map[string]*models.FinLiquidacioArticleGroup{},
		artOrder: []string{},
	}

	getAcc := func(cID *string, cNom *string) *coachAcc {
		key := "__none__"
		if cID != nil && *cID != "" {
			key = *cID
		}
		if acc, ok := byCoach[key]; ok {
			return acc
		}
		nom := "Entrenador"
		if cNom != nil && *cNom != "" {
			nom = *cNom
		}
		acc := &coachAcc{
			row: &models.FinLiquidacioEntrenadorRow{
				EntrenadorID:     key,
				EntrenadorNom:    nom,
				PerArticle:       []models.FinLiquidacioArticleGroup{},
				DetallComissions: []models.FinLiquidacioComissioDetall{},
			},
			artMap:   map[string]*models.FinLiquidacioArticleGroup{},
			artOrder: []string{},
		}
		byCoach[key] = acc
		orderedIDs = append(orderedIDs, key)
		return acc
	}

	getArt := func(acc *coachAcc, key, nom, tipus string, comissionable bool) *models.FinLiquidacioArticleGroup {
		if g, ok := acc.artMap[key]; ok {
			return g
		}
		g := &models.FinLiquidacioArticleGroup{
			Key:           key,
			ArticleNom:    nom,
			Tipus:         tipus,
			Comissionable: comissionable,
		}
		acc.artMap[key] = g
		acc.artOrder = append(acc.artOrder, key)
		return g
	}

	// 0B. Carregar projectes Training Camp i els seus repartiments % per entrenador
	type campSplitEntry struct {
		entrenadorID  string
		entrenadorNom string
		campTitol     string
		percentatge   float64
	}
	campTitles := map[string]string{}
	if rowsCT, errCT := s.pool.Query(ctx, `SELECT id::text, titol FROM club_training_camps`); errCT == nil {
		for rowsCT.Next() {
			var cid, ctitle string
			if rowsCT.Scan(&cid, &ctitle) == nil {
				campTitles[cid] = ctitle
			}
		}
		if err := rowsCT.Err(); err != nil {
			rowsCT.Close()
			return nil, err
		}
		rowsCT.Close()
	}

	campSplits := map[string][]campSplitEntry{}
	if rowsCS, errCS := s.pool.Query(ctx, `
		SELECT ce.training_camp_id::text, ce.entrenador_id::text, en.nom, tc.titol, ce.percentatge::float8
		FROM club_training_camp_entrenadors ce
		JOIN entrenadors en ON en.id = ce.entrenador_id
		JOIN club_training_camps tc ON tc.id = ce.training_camp_id
		ORDER BY ce.percentatge DESC
	`); errCS == nil {
		for rowsCS.Next() {
			var campID string
			var ent campSplitEntry
			if rowsCS.Scan(&campID, &ent.entrenadorID, &ent.entrenadorNom, &ent.campTitol, &ent.percentatge) == nil {
				campSplits[campID] = append(campSplits[campID], ent)
			}
		}
		if err := rowsCS.Err(); err != nil {
			rowsCS.Close()
			return nil, err
		}
		rowsCS.Close()
	}

	getCampTitle := func(campID string) string {
		if t := campTitles[campID]; t != "" {
			return t
		}
		if splits := campSplits[campID]; len(splits) > 0 && splits[0].campTitol != "" {
			return splits[0].campTitol
		}
		return "Training Camp"
	}

	// Accumulator per regla de comissió (sobre import cobrat i previsió sobre venut!)
	type ruleVolumeAcc struct {
		venutTotal  float64
		venutBase   float64
		cobratTotal float64
		cobratBase  float64
	}
	ruleVolumes := map[string]*ruleVolumeAcc{}
	for _, r := range activeRules {
		ruleVolumes[r.ID] = &ruleVolumeAcc{}
	}

	// 1. Vendes emeses del mes seleccionat (amb fallback d'entrenador i suport per factures endarrerides cobrades aquest mes)
	rowsV, err := s.pool.Query(ctx, `
		SELECT fv.unitat_negoci_id::text, COALESCE(un.comissionable, FALSE),
		       fv.article_id::text, COALESCE(NULLIF(ar.nom, ''), 'Altres vendes sense article'),
		       CASE
		           WHEN fv.article_id IS NOT NULL THEN (COALESCE(ar.comissionable, FALSE) OR COALESCE(un.comissionable, FALSE))
		           ELSE COALESCE(un.comissionable, FALSE)
		       END,
		       fv.estat_cobrament,
		       COALESCE(fv.liquidada, FALSE),
		       fv.base_imposable::float8, fv.total_factura::float8, fv.import_cobrat::float8, fv.import_pendent::float8,
		       en.id::text, en.nom, COALESCE(fv.training_camp_id, tc_art.id)::text
		FROM fin_factures_venda fv
		JOIN fin_unitats_negoci un ON un.id = fv.unitat_negoci_id
		LEFT JOIN fin_articles ar ON ar.id = fv.article_id
		LEFT JOIN fin_clients fc ON fc.id = fv.client_id
		LEFT JOIN atletes atl ON atl.usuari_id = fc.usuari_id
		LEFT JOIN entrenadors en ON (
			en.id = COALESCE(fv.entrenador_id, atl.entrenador_id)
			OR en.usuari_id = COALESCE(fv.entrenador_id, atl.entrenador_id)
		)
		LEFT JOIN LATERAL (
			SELECT id FROM club_training_camps
			WHERE article_id = fv.article_id
			ORDER BY created_at DESC LIMIT 1
		) tc_art ON fv.training_camp_id IS NULL AND fv.article_id IS NOT NULL
		WHERE fv.estat_document = 'emesa'
		  AND (
			  EXISTS (SELECT 1 FROM fin_liquidacions_entrenador fl WHERE fl.id = fv.liquidacio_id AND fl.mes = $1)
			  OR (
				  fv.liquidacio_id IS NULL
				  AND (
					  (fv.data_emissio >= $2::date AND fv.data_emissio < $3::date)
					  OR (
						  COALESCE(fv.liquidada, FALSE) = FALSE
						  AND fv.estat_cobrament = 'pagada'
						  AND fv.data_conciliacio IS NOT NULL
						  AND fv.data_conciliacio >= $2::date AND fv.data_conciliacio < $3::date
						  AND fv.data_emissio < $2::date
						  AND (
							  (
								  en.id IS NOT NULL
								  AND EXISTS (
									  SELECT 1 FROM fin_liquidacions_entrenador fl_prev
									  WHERE fl_prev.entrenador_id = en.id
									    AND fl_prev.mes = TO_CHAR(fv.data_emissio, 'YYYY-MM')
								  )
							  )
							  OR (
								  COALESCE(fv.training_camp_id, tc_art.id) IS NOT NULL
								  AND EXISTS (
									  SELECT 1 FROM club_training_camp_entrenadors ce
									  JOIN fin_liquidacions_entrenador fl_prev ON fl_prev.entrenador_id = ce.entrenador_id
									  WHERE ce.training_camp_id = COALESCE(fv.training_camp_id, tc_art.id)
									    AND fl_prev.mes = TO_CHAR(fv.data_emissio, 'YYYY-MM')
								  )
							  )
						  )
					  )
				  )
			  )
		  )
		ORDER BY ar.nom ASC NULLS LAST
	`, mes, monthStart, monthEnd)
	if err != nil {
		return nil, err
	}
	defer rowsV.Close()

	for rowsV.Next() {
		var unID, artNom, estatCob string
		var unComiss, isComiss, isLiq bool
		var artID, cID, cNom, campID *string
		var baseF, totalF, cobratTotal, pendentTotal float64
		if err := rowsV.Scan(&unID, &unComiss, &artID, &artNom, &isComiss, &estatCob, &isLiq, &baseF, &totalF, &cobratTotal, &pendentTotal, &cID, &cNom, &campID); err != nil {
			return nil, err
		}

		// Garantir consistència d'imports cobrats i pendents en mode Total i en mode Base Imposable
		ratioCobrat := 0.0
		if estatCob == "pagada" {
			cobratTotal = totalF
			pendentTotal = 0
			ratioCobrat = 1.0
		} else if estatCob == "compensada" || totalF == 0 {
			cobratTotal = 0
			pendentTotal = 0
			ratioCobrat = 0.0
		} else if totalF > 0 {
			ratioCobrat = math.Max(0, math.Min(1, cobratTotal/totalF))
		}
		cobratBase := roundCurrency(baseF * ratioCobrat)
		pendentBase := 0.0
		if estatCob != "pagada" && estatCob != "compensada" {
			pendentBase = roundCurrency(baseF - cobratBase)
		}

		venutVal := totalF
		cobratVal := cobratTotal
		pendentVal := pendentTotal
		if modeCalcul == "base" {
			venutVal = baseF
			cobratVal = cobratBase
			pendentVal = pendentBase
		}

		artKey := "__venda_sense_art__"
		if artID != nil && *artID != "" {
			artKey = *artID
		}

		if campID != nil && *campID != "" {
			cid := *campID
			campTitle := getCampTitle(cid)
			splits := campSplits[cid]
			if len(splits) > 0 {
				var sumPct float64
				for _, sp := range splits {
					sumPct += sp.percentatge
					ratio := sp.percentatge / 100.0
					vShare := roundCurrency(venutVal * ratio)
					cShare := roundCurrency(cobratVal * ratio)
					pShare := roundCurrency(pendentVal * ratio)
					sCID := sp.entrenadorID
					sCNom := sp.entrenadorNom
					acc := getAcc(&sCID, &sCNom)
					acc.row.NumFacturesVenda++
					if isLiq {
						acc.row.NumFacturesLiquidades++
					}
					acc.row.Venut += vShare
					acc.row.Cobrat += cShare
					label := fmt.Sprintf("Projecte: %s (%.0f%%)", campTitle, sp.percentatge)
					g := getArt(acc, "projecte:"+cid, label, "projecte", false)
					g.NumMoviments++
					g.Venut += vShare
					g.Cobrat += cShare
					if estatCob == "impagada" {
						acc.row.Impagat += pShare
						g.Impagat += pShare
					} else if estatCob != "compensada" && estatCob != "pagada" {
						acc.row.Pendent += pShare
						g.Pendent += pShare
					}
				}
				if remPct := 100.0 - sumPct; remPct > 0.01 {
					ratio := remPct / 100.0
					vShare := roundCurrency(venutVal * ratio)
					cShare := roundCurrency(cobratVal * ratio)
					pShare := roundCurrency(pendentVal * ratio)
					acc := getAcc(nil, nil)
					acc.row.NumFacturesVenda++
					if isLiq {
						acc.row.NumFacturesLiquidades++
					}
					acc.row.Venut += vShare
					acc.row.Cobrat += cShare
					label := fmt.Sprintf("Projecte: %s (Club %.0f%%)", campTitle, remPct)
					g := getArt(acc, "projecte:"+cid, label, "projecte", false)
					g.NumMoviments++
					g.Venut += vShare
					g.Cobrat += cShare
					if estatCob == "impagada" {
						acc.row.Impagat += pShare
						g.Impagat += pShare
					} else if estatCob != "compensada" && estatCob != "pagada" {
						acc.row.Pendent += pShare
						g.Pendent += pShare
					}
				}
			} else {
				acc := getAcc(nil, nil)
				acc.row.NumFacturesVenda++
				if isLiq {
					acc.row.NumFacturesLiquidades++
				}
				acc.row.Venut += venutVal
				acc.row.Cobrat += cobratVal
				label := fmt.Sprintf("Projecte: %s (Sense entrenadors)", campTitle)
				g := getArt(acc, "projecte:"+cid, label, "projecte", false)
				g.NumMoviments++
				g.Venut += venutVal
				g.Cobrat += cobratVal
				if estatCob == "impagada" {
					acc.row.Impagat += pendentVal
					g.Impagat += pendentVal
				} else if estatCob != "compensada" && estatCob != "pagada" {
					acc.row.Pendent += pendentVal
					g.Pendent += pendentVal
				}
			}
			continue
		}

		acc := getAcc(cID, cNom)
		acc.row.NumFacturesVenda++
		if isLiq {
			acc.row.NumFacturesLiquidades++
		}
		acc.row.Venut += venutVal
		acc.row.Cobrat += cobratVal

		g := getArt(acc, "venda:"+artKey, artNom, "venda", isComiss)
		g.NumMoviments++
		g.Venut += venutVal
		g.Cobrat += cobratVal

		if estatCob == "impagada" {
			acc.row.Impagat += pendentVal
			g.Impagat += pendentVal
		} else if estatCob != "compensada" && estatCob != "pagada" {
			acc.row.Pendent += pendentVal
			g.Pendent += pendentVal
		}

		// Acumular tant el volum venut comissionable (previst) com el cobrat real per a cada regla activa
		if cID != nil && *cID != "" {
			for _, rule := range activeRules {
				if rule.EntrenadorOrigenID != *cID {
					continue
				}
				matches := false
				switch rule.Ambit {
				case "tot_comissionable":
					matches = isComiss
				case "unitat_negoci":
					matches = rule.UnitatNegociID != nil && *rule.UnitatNegociID == unID
				case "article":
					matches = rule.ArticleID != nil && artID != nil && *rule.ArticleID == *artID
				}
				if matches {
					rv := ruleVolumes[rule.ID]
					rv.venutTotal += totalF
					rv.venutBase += baseF
					rv.cobratTotal += cobratTotal
					rv.cobratBase += cobratBase
				}
			}
		}
	}
	if err := rowsV.Err(); err != nil {
		return nil, err
	}

	// 2. Factures de Compra del mes, agrupades per article (o per Projecte Training Camp)
	rowsC, err := s.pool.Query(ctx, `
		SELECT COALESCE(c.article_id::text, '__compra_general__'),
		       COALESCE(NULLIF(ar.nom, ''), 'Factures de Compra (General)'),
		       c.base_imposable::float8, c.total_pagar::float8, c.entrenador_id, en.nom,
		       COALESCE(c.training_camp_id, tc_art.id)::text
		FROM fin_compres c
		LEFT JOIN fin_articles ar ON ar.id = c.article_id
		LEFT JOIN entrenadors en ON en.id = c.entrenador_id
		LEFT JOIN LATERAL (
			SELECT id FROM club_training_camps
			WHERE article_id = c.article_id
			ORDER BY created_at DESC LIMIT 1
		) tc_art ON c.training_camp_id IS NULL AND c.article_id IS NOT NULL
		WHERE c.data_emissio >= $1::date AND c.data_emissio < $2::date
		ORDER BY ar.nom ASC NULLS LAST
	`, monthStart, monthEnd)
	if err != nil {
		return nil, err
	}
	defer rowsC.Close()

	for rowsC.Next() {
		var artKey, artNom string
		var baseC, totalP float64
		var cID, cNom, campID *string
		if err := rowsC.Scan(&artKey, &artNom, &baseC, &totalP, &cID, &cNom, &campID); err != nil {
			return nil, err
		}
		compraVal := totalP
		if modeCalcul == "base" {
			compraVal = baseC
		}
		if campID != nil && *campID != "" {
			cid := *campID
			campTitle := getCampTitle(cid)
			splits := campSplits[cid]
			if len(splits) > 0 {
				var sumPct float64
				for _, sp := range splits {
					sumPct += sp.percentatge
					share := roundCurrency(compraVal * (sp.percentatge / 100.0))
					sCID := sp.entrenadorID
					sCNom := sp.entrenadorNom
					acc := getAcc(&sCID, &sCNom)
					acc.row.NumCompresDespeses++
					acc.row.CompresFactures += share
					label := fmt.Sprintf("Projecte: %s (%.0f%%)", campTitle, sp.percentatge)
					g := getArt(acc, "projecte:"+cid, label, "projecte", false)
					g.NumMoviments++
					g.Comprat += share
				}
				if remPct := 100.0 - sumPct; remPct > 0.01 {
					share := roundCurrency(compraVal * (remPct / 100.0))
					acc := getAcc(nil, nil)
					acc.row.NumCompresDespeses++
					acc.row.CompresFactures += share
					label := fmt.Sprintf("Projecte: %s (Club %.0f%%)", campTitle, remPct)
					g := getArt(acc, "projecte:"+cid, label, "projecte", false)
					g.NumMoviments++
					g.Comprat += share
				}
			} else {
				acc := getAcc(nil, nil)
				acc.row.NumCompresDespeses++
				acc.row.CompresFactures += compraVal
				label := fmt.Sprintf("Projecte: %s (Sense entrenadors)", campTitle)
				g := getArt(acc, "projecte:"+cid, label, "projecte", false)
				g.NumMoviments++
				g.Comprat += compraVal
			}
			continue
		}
		acc := getAcc(cID, cNom)
		acc.row.NumCompresDespeses++
		acc.row.CompresFactures += compraVal

		g := getArt(acc, "compra:"+artKey, artNom, "compra", false)
		g.NumMoviments++
		g.Comprat += compraVal
	}
	if err := rowsC.Err(); err != nil {
		return nil, err
	}

	// 3. Despeses Operatives del mes (no porten IVA deduïble -> mateix import), agrupades per categoria (o Projecte Training Camp)
	rowsD, err := s.pool.Query(ctx, `
		SELECT d.categoria, d.import_total::float8, d.entrenador_id, en.nom, d.training_camp_id::text
		FROM fin_despeses d
		LEFT JOIN entrenadors en ON en.id = d.entrenador_id
		WHERE d.data_devengo >= $1::date AND d.data_devengo < $2::date
		ORDER BY d.categoria ASC
	`, monthStart, monthEnd)
	if err != nil {
		return nil, err
	}
	defer rowsD.Close()

	catLabels := map[string]string{
		"nomina":           "Despesa: Nòmina",
		"seguretat_social": "Despesa: Seguretat Social / Autònom",
		"banc":             "Despesa: Comissió Bancària",
		"impostos":         "Despesa: Impostos / Taxes",
		"dietes":           "Despesa: Dietes / Desplaçaments",
		"altres":           "Despesa: Altres despeses",
	}

	for rowsD.Next() {
		var cat string
		var impTotal float64
		var cID, cNom, campID *string
		if err := rowsD.Scan(&cat, &impTotal, &cID, &cNom, &campID); err != nil {
			return nil, err
		}
		if campID != nil && *campID != "" {
			cid := *campID
			campTitle := getCampTitle(cid)
			splits := campSplits[cid]
			if len(splits) > 0 {
				var sumPct float64
				for _, sp := range splits {
					sumPct += sp.percentatge
					share := roundCurrency(impTotal * (sp.percentatge / 100.0))
					sCID := sp.entrenadorID
					sCNom := sp.entrenadorNom
					acc := getAcc(&sCID, &sCNom)
					acc.row.NumCompresDespeses++
					acc.row.DespesesOperatives += share
					label := fmt.Sprintf("Projecte: %s (%.0f%%)", campTitle, sp.percentatge)
					g := getArt(acc, "projecte:"+cid, label, "projecte", false)
					g.NumMoviments++
					g.Comprat += share
				}
				if remPct := 100.0 - sumPct; remPct > 0.01 {
					share := roundCurrency(impTotal * (remPct / 100.0))
					acc := getAcc(nil, nil)
					acc.row.NumCompresDespeses++
					acc.row.DespesesOperatives += share
					label := fmt.Sprintf("Projecte: %s (Club %.0f%%)", campTitle, remPct)
					g := getArt(acc, "projecte:"+cid, label, "projecte", false)
					g.NumMoviments++
					g.Comprat += share
				}
			} else {
				acc := getAcc(nil, nil)
				acc.row.NumCompresDespeses++
				acc.row.DespesesOperatives += impTotal
				label := fmt.Sprintf("Projecte: %s (Sense entrenadors)", campTitle)
				g := getArt(acc, "projecte:"+cid, label, "projecte", false)
				g.NumMoviments++
				g.Comprat += impTotal
			}
			continue
		}
		acc := getAcc(cID, cNom)
		acc.row.NumCompresDespeses++
		acc.row.DespesesOperatives += impTotal

		label := catLabels[cat]
		if label == "" {
			label = "Despesa: " + cat
		}
		g := getArt(acc, "despesa:"+cat, label, "despesa", false)
		g.NumMoviments++
		g.Comprat += impTotal
	}
	if err := rowsD.Err(); err != nil {
		return nil, err
	}

	// 4. Aplicar el repartiment de Comissions entre Entrenadors sobre l'import COBRAT (mostrant també el previst sobre venut)
	totalComissionsMogudes := 0.0
	totalComissionsPrevistes := 0.0
	for _, rule := range activeRules {
		rv := ruleVolumes[rule.ID]
		if rv == nil {
			rv = &ruleVolumeAcc{}
		}
		volVenutTotal := roundCurrency(rv.venutTotal)
		volVenutBase := roundCurrency(rv.venutBase)
		volTotal := roundCurrency(rv.cobratTotal)
		volBase := roundCurrency(rv.cobratBase)

		impTotal := roundCurrency(volTotal * rule.Percentatge / 100.0)
		impBase := roundCurrency(volBase * rule.Percentatge / 100.0)
		prevTotal := roundCurrency(volVenutTotal * rule.Percentatge / 100.0)
		prevBase := roundCurrency(volVenutBase * rule.Percentatge / 100.0)

		impAplicat := impTotal
		impPrevist := prevTotal
		switch rule.BaseCalcul {
		case "base":
			impAplicat = impBase
			impPrevist = prevBase
		case "total":
			impAplicat = impTotal
			impPrevist = prevTotal
		default: // "ambdues" -> segueix el modeCalcul actiu de la liquidació
			if modeCalcul == "base" {
				impAplicat = impBase
				impPrevist = prevBase
			} else {
				impAplicat = impTotal
				impPrevist = prevTotal
			}
		}

		ambitDesc := "Tot el comissionable"
		if rule.Ambit == "unitat_negoci" && rule.UnitatNegociNom != nil {
			ambitDesc = "UNE: " + *rule.UnitatNegociNom
		} else if rule.Ambit == "article" && rule.ArticleNom != nil {
			ambitDesc = "Article: " + *rule.ArticleNom
		}

		origID := rule.EntrenadorOrigenID
		origNom := rule.EntrenadorOrigenNom
		origAcc := getAcc(&origID, &origNom)

		var benefAcc *coachAcc
		benefNom := rule.EntrenadorBeneficiariNom
		if rule.TipusBeneficiari == "entrenador" && rule.EntrenadorBeneficiariID != nil && *rule.EntrenadorBeneficiariID != "" {
			benefAcc = getAcc(rule.EntrenadorBeneficiariID, &benefNom)
		} else {
			benefNom = "Estructura / Empresa"
			benefAcc = getAcc(nil, nil)
		}

		origAcc.row.ComissioCedida += impAplicat
		origAcc.row.ComissioCedidaPrevista += impPrevist
		origAcc.row.DetallComissions = append(origAcc.row.DetallComissions, models.FinLiquidacioComissioDetall{
			ReglaID:            rule.ID,
			Direccio:           "cedida",
			ContrapartNom:      benefNom,
			AmbitDescripcio:    ambitDesc,
			BaseCalculRegla:    rule.BaseCalcul,
			Percentatge:        rule.Percentatge,
			VolumVenutTotal:    volVenutTotal,
			VolumVenutBase:     volVenutBase,
			VolumCobratTotal:   volTotal,
			VolumCobratBase:    volBase,
			ImportSobreTotal:   impTotal,
			ImportSobreBase:    impBase,
			ImportPrevistVenut: impPrevist,
			ImportAplicat:      impAplicat,
		})

		benefAcc.row.ComissioRebuda += impAplicat
		benefAcc.row.ComissioRebudaPrevista += impPrevist
		benefAcc.row.DetallComissions = append(benefAcc.row.DetallComissions, models.FinLiquidacioComissioDetall{
			ReglaID:            rule.ID,
			Direccio:           "rebuda",
			ContrapartNom:      origNom,
			AmbitDescripcio:    ambitDesc,
			BaseCalculRegla:    rule.BaseCalcul,
			Percentatge:        rule.Percentatge,
			VolumVenutTotal:    volVenutTotal,
			VolumVenutBase:     volVenutBase,
			VolumCobratTotal:   volTotal,
			VolumCobratBase:    volBase,
			ImportSobreTotal:   impTotal,
			ImportSobreBase:    impBase,
			ImportPrevistVenut: impPrevist,
			ImportAplicat:      impAplicat,
		})

		totalComissionsMogudes += impAplicat
		totalComissionsPrevistes += impPrevist
	}

	resp := &models.FinLiquidacioEntrenadorsResponse{
		Mes:                  mes,
		ModeCalcul:           modeCalcul,
		NumReglesActives:     len(activeRules),
		Files:                []models.FinLiquidacioEntrenadorRow{},
		LiquidacionsTancades: []models.FinLiquidacioTancada{},
	}

	// 4B. Esborranys pendents d'emetre d'aquest mes (per avisar si alguna factura d'algun entrenador encara no s'ha emès)
	rowsDraft, errDraft := s.pool.Query(ctx, `
		SELECT fv.base_imposable::float8, fv.total_factura::float8, en.id::text, en.nom,
		       COALESCE(fv.training_camp_id, tc_art.id)::text
		FROM fin_factures_venda fv
		LEFT JOIN fin_clients fc ON fc.id = fv.client_id
		LEFT JOIN atletes atl ON atl.usuari_id = fc.usuari_id
		LEFT JOIN entrenadors en ON (
			en.id = COALESCE(fv.entrenador_id, atl.entrenador_id)
			OR en.usuari_id = COALESCE(fv.entrenador_id, atl.entrenador_id)
		)
		LEFT JOIN LATERAL (
			SELECT id FROM club_training_camps
			WHERE article_id = fv.article_id
			ORDER BY created_at DESC LIMIT 1
		) tc_art ON fv.training_camp_id IS NULL AND fv.article_id IS NOT NULL
		WHERE fv.estat_document = 'esborrany'
		  AND fv.data_emissio >= $1::date AND fv.data_emissio < $2::date
	`, monthStart, monthEnd)
	if errDraft == nil {
		defer rowsDraft.Close()
		for rowsDraft.Next() {
			var bD, tD float64
			var cID, cNom, campID *string
			if err := rowsDraft.Scan(&bD, &tD, &cID, &cNom, &campID); err == nil {
				draftVal := tD
				if modeCalcul == "base" {
					draftVal = bD
				}
				resp.NumEsborranysMes++
				if campID != nil && *campID != "" {
					splits := campSplits[*campID]
					if len(splits) > 0 {
						var sumPct float64
						for _, sp := range splits {
							sumPct += sp.percentatge
							sCID := sp.entrenadorID
							sCNom := sp.entrenadorNom
							acc := getAcc(&sCID, &sCNom)
							acc.row.NumEsborranys++
							acc.row.ImportEsborranys += roundCurrency(draftVal * (sp.percentatge / 100.0))
						}
						if remPct := 100.0 - sumPct; remPct > 0.01 {
							acc := getAcc(nil, nil)
							acc.row.NumEsborranys++
							acc.row.ImportEsborranys += roundCurrency(draftVal * (remPct / 100.0))
						}
					} else {
						acc := getAcc(nil, nil)
						acc.row.NumEsborranys++
						acc.row.ImportEsborranys += draftVal
					}
					continue
				}
				acc := getAcc(cID, cNom)
				acc.row.NumEsborranys++
				acc.row.ImportEsborranys += draftVal
			}
		}
		if err := rowsDraft.Err(); err != nil {
			return nil, err
		}
	}

	// 4C. Carregar liquidacions ja tancades d'aquest mes i històric recent
	allClosed, errCl := s.ListFinLiquidacionsTancades(ctx, "")
	closedByCoach := map[string]models.FinLiquidacioTancada{}
	if errCl == nil {
		resp.LiquidacionsTancades = allClosed
		for _, lt := range allClosed {
			if lt.Mes == mes {
				closedByCoach[lt.EntrenadorID] = lt
			}
		}
	}

	sort.SliceStable(orderedIDs, func(i, j int) bool {
		return byCoach[orderedIDs[i]].row.EntrenadorNom < byCoach[orderedIDs[j]].row.EntrenadorNom
	})

	allKeys := append(orderedIDs, "__none__")
	for _, key := range allKeys {
		acc := byCoach[key]
		r := acc.row
		if key == "__none__" && r.NumFacturesVenda == 0 && r.NumCompresDespeses == 0 && r.NumEsborranys == 0 && len(r.DetallComissions) == 0 {
			continue
		}
		for _, aKey := range acc.artOrder {
			g := acc.artMap[aKey]
			g.Venut = roundCurrency(g.Venut)
			g.Cobrat = roundCurrency(g.Cobrat)
			g.Pendent = roundCurrency(g.Pendent)
			g.Impagat = roundCurrency(g.Impagat)
			g.Comprat = roundCurrency(g.Comprat)
			g.NetSobreVenut = roundCurrency(g.Venut - g.Comprat)
			g.NetSobreCobrat = roundCurrency(g.Cobrat - g.Comprat)
			r.PerArticle = append(r.PerArticle, *g)
		}

		r.ImportEsborranys = roundCurrency(r.ImportEsborranys)
		r.Venut = roundCurrency(r.Venut)
		r.Cobrat = roundCurrency(r.Cobrat)
		r.Pendent = roundCurrency(r.Pendent)
		r.Impagat = roundCurrency(r.Impagat)
		r.NoCobratTotal = roundCurrency(r.Pendent + r.Impagat)
		r.CompresFactures = roundCurrency(r.CompresFactures)
		r.DespesesOperatives = roundCurrency(r.DespesesOperatives)
		r.Comprat = roundCurrency(r.CompresFactures + r.DespesesOperatives)
		r.NetSobreVenut = roundCurrency(r.Venut - r.Comprat)
		r.NetSobreCobrat = roundCurrency(r.Cobrat - r.Comprat)
		r.ComissioCedida = roundCurrency(r.ComissioCedida)
		r.ComissioRebuda = roundCurrency(r.ComissioRebuda)
		r.ComissioCedidaPrevista = roundCurrency(r.ComissioCedidaPrevista)
		r.ComissioRebudaPrevista = roundCurrency(r.ComissioRebudaPrevista)
		r.LiquidacioFinal = roundCurrency(r.NetSobreCobrat - r.ComissioCedida + r.ComissioRebuda)

		// Si la liquidació d'aquest entrenador ja estava tancada/feta per a aquest mes, vincular estat i snapshot congelat
		if lt, isClosed := closedByCoach[r.EntrenadorID]; isClosed {
			if lt.ModeCalcul == modeCalcul && len(lt.SnapshotJSON) > 2 {
				var frozen models.FinLiquidacioEntrenadorRow
				if errU := json.Unmarshal(lt.SnapshotJSON, &frozen); errU == nil && frozen.EntrenadorID != "" {
					frozen.NumEsborranys = r.NumEsborranys
					frozen.ImportEsborranys = r.ImportEsborranys
					r = &frozen
				}
			}
			liqID := lt.ID
			dLiq := lt.DataLiquidacio
			impTancat := lt.LiquidacioFinal
			r.Liquidada = true
			r.LiquidacioID = &liqID
			r.DataLiquidacio = &dLiq
			r.ImportLiquidatTancat = &impTancat
			r.NotesLiquidacio = lt.Notes
			if lt.NumFacturesLiquidades > r.NumFacturesLiquidades {
				r.NumFacturesLiquidades = lt.NumFacturesLiquidades
			}
		}

		resp.TotalVenut += r.Venut
		resp.TotalCobrat += r.Cobrat
		resp.TotalPendent += r.Pendent
		resp.TotalImpagat += r.Impagat
		resp.TotalComprat += r.Comprat
		resp.LiquidacioFinalGlobal += r.LiquidacioFinal

		resp.Files = append(resp.Files, *r)
	}

	resp.TotalVenut = roundCurrency(resp.TotalVenut)
	resp.TotalCobrat = roundCurrency(resp.TotalCobrat)
	resp.TotalPendent = roundCurrency(resp.TotalPendent)
	resp.TotalImpagat = roundCurrency(resp.TotalImpagat)
	resp.TotalNoCobrat = roundCurrency(resp.TotalPendent + resp.TotalImpagat)
	resp.TotalComprat = roundCurrency(resp.TotalComprat)
	resp.TotalComissions = roundCurrency(totalComissionsMogudes)
	resp.TotalComissionsPrevistes = roundCurrency(totalComissionsPrevistes)
	resp.LiquidacioSobreVenut = roundCurrency(resp.TotalVenut - resp.TotalComprat)
	resp.LiquidacioSobreCobrat = roundCurrency(resp.TotalCobrat - resp.TotalComprat)
	resp.LiquidacioFinalGlobal = roundCurrency(resp.LiquidacioFinalGlobal)

	return resp, nil
}

func (s *PostgresStore) ListFinLiquidacionsTancades(ctx context.Context, mes string) ([]models.FinLiquidacioTancada, error) {
	query := `
		SELECT fl.id, fl.mes, fl.entrenador_id, en.nom, fl.mode_calcul,
		       fl.num_factures_liquidades,
		       fl.venut::float8, fl.cobrat::float8, fl.pendent::float8, fl.impagat::float8,
		       fl.comprat::float8, fl.net_sobre_cobrat::float8,
		       fl.comissio_cedida::float8, fl.comissio_rebuda::float8, fl.liquidacio_final::float8,
		       COALESCE(fl.snapshot_json, '{}'::jsonb),
		       TO_CHAR(fl.data_liquidacio, 'YYYY-MM-DD'), fl.notes, fl.created_at
		FROM fin_liquidacions_entrenador fl
		JOIN entrenadors en ON en.id = fl.entrenador_id
	`
	args := []any{}
	if mes != "" {
		query += ` WHERE fl.mes = $1`
		args = append(args, mes)
	}
	query += ` ORDER BY fl.mes DESC, fl.data_liquidacio DESC, en.nom ASC LIMIT 100`

	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.FinLiquidacioTancada{}
	for rows.Next() {
		var it models.FinLiquidacioTancada
		var snapBytes []byte
		if err := rows.Scan(
			&it.ID, &it.Mes, &it.EntrenadorID, &it.EntrenadorNom, &it.ModeCalcul,
			&it.NumFacturesLiquidades,
			&it.Venut, &it.Cobrat, &it.Pendent, &it.Impagat,
			&it.Comprat, &it.NetSobreCobrat,
			&it.ComissioCedida, &it.ComissioRebuda, &it.LiquidacioFinal,
			&snapBytes,
			&it.DataLiquidacio, &it.Notes, &it.CreatedAt,
		); err != nil {
			return nil, err
		}
		if len(snapBytes) > 0 {
			it.SnapshotJSON = json.RawMessage(snapBytes)
		}
		list = append(list, it)
	}
	return list, rows.Err()
}

func (s *PostgresStore) TancarFinLiquidacioEntrenador(ctx context.Context, req models.TancarLiquidacioEntrenadorRequest, createdBy *string) ([]models.FinLiquidacioTancada, error) {
	modeCalcul := req.ModeCalcul
	if modeCalcul != "base" {
		modeCalcul = "total"
	}
	dataLiq := req.DataLiquidacio
	if dataLiq == "" {
		dataLiq = time.Now().Format("2006-01-02")
	}
	monthStart, monthEnd, err := monthRangeBounds(req.Mes)
	if err != nil {
		return nil, err
	}

	report, err := s.GetFinLiquidacioEntrenadors(ctx, req.Mes, modeCalcul)
	if err != nil {
		return nil, err
	}

	targets := []models.FinLiquidacioEntrenadorRow{}
	for _, r := range report.Files {
		if r.EntrenadorID == "__none__" || r.EntrenadorID == "__estructura__" {
			continue
		}
		if req.EntrenadorID == "all" {
			if !r.Liquidada {
				targets = append(targets, r)
			}
		} else if r.EntrenadorID == req.EntrenadorID {
			if r.Liquidada {
				return nil, fmt.Errorf("la liquidació d'aquest entrenador pel mes %s ja està marcada com a feta", req.Mes)
			}
			targets = append(targets, r)
		}
	}

	if len(targets) == 0 {
		return nil, fmt.Errorf("no hi ha cap liquidació pendent de tancar per a la selecció indicada")
	}

	for _, r := range targets {
		if err := s.tancarLiquidacioSingleCoach(ctx, r, req.Mes, monthStart, monthEnd, modeCalcul, dataLiq, req.Notes, createdBy); err != nil {
			return nil, err
		}
	}

	return s.ListFinLiquidacionsTancades(ctx, req.Mes)
}

func (s *PostgresStore) tancarLiquidacioSingleCoach(
	ctx context.Context,
	r models.FinLiquidacioEntrenadorRow,
	mes, monthStart, monthEnd, modeCalcul, dataLiq, notes string,
	createdBy *string,
) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	snapBytes, _ := json.Marshal(r)
	var liqID string
	err = tx.QueryRow(ctx, `
		INSERT INTO fin_liquidacions_entrenador (
			mes, entrenador_id, mode_calcul, num_factures_liquidades,
			venut, cobrat, pendent, impagat, comprat, net_sobre_cobrat,
			comissio_cedida, comissio_rebuda, liquidacio_final,
			snapshot_json, data_liquidacio, notes, created_by
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15::date,$16,$17)
		RETURNING id
	`,
		mes, r.EntrenadorID, modeCalcul, r.NumFacturesLiquidades,
		r.Venut, r.Cobrat, r.Pendent, r.Impagat, r.Comprat, r.NetSobreCobrat,
		r.ComissioCedida, r.ComissioRebuda, r.LiquidacioFinal,
		string(snapBytes), dataLiq, notes, nullableUUID(createdBy),
	).Scan(&liqID)
	if err != nil {
		return err
	}

	// Marcar com a liquidada = TRUE totes les factures emeses i cobrades d'aquest entrenador incloses en aquest mes (excloent projectes Training Camp)
	tagV, err := tx.Exec(ctx, `
		UPDATE fin_factures_venda
		SET liquidada = TRUE,
		    liquidacio_id = $1,
		    liquidada_at = now(),
		    entrenador_id = $2::uuid,
		    updated_at = now()
		WHERE id IN (
			SELECT fv2.id
			FROM fin_factures_venda fv2
			LEFT JOIN fin_clients fc ON fc.id = fv2.client_id
			LEFT JOIN atletes atl ON atl.usuari_id = fc.usuari_id
			LEFT JOIN entrenadors en ON (
				en.id = COALESCE(fv2.entrenador_id, atl.entrenador_id)
				OR en.usuari_id = COALESCE(fv2.entrenador_id, atl.entrenador_id)
			)
			WHERE COALESCE(fv2.liquidada, FALSE) = FALSE
			  AND fv2.training_camp_id IS NULL
			  AND fv2.estat_document = 'emesa'
			  AND fv2.estat_cobrament = 'pagada'
			  AND en.id = $2::uuid
			  AND (
				  (fv2.data_emissio >= $3::date AND fv2.data_emissio < $4::date)
				  OR (fv2.data_conciliacio IS NOT NULL AND fv2.data_conciliacio >= $3::date AND fv2.data_conciliacio < $4::date AND fv2.data_emissio < $3::date)
			  )
		)
	`, liqID, r.EntrenadorID, monthStart, monthEnd)
	if err != nil {
		return err
	}

	numMarked := int(tagV.RowsAffected())

	// Per a factures de Training Camps: marcar liquidada = TRUE (sense sobreescriure entrenador_id) només quan TOTS els entrenadors del camp hagin tancat aquest mes
	tagCampV, errCampV := tx.Exec(ctx, `
		UPDATE fin_factures_venda
		SET liquidada = TRUE,
		    liquidacio_id = $1,
		    liquidada_at = now(),
		    updated_at = now()
		WHERE id IN (
			SELECT fv2.id
			FROM fin_factures_venda fv2
			WHERE COALESCE(fv2.liquidada, FALSE) = FALSE
			  AND fv2.training_camp_id IS NOT NULL
			  AND fv2.estat_document = 'emesa'
			  AND fv2.estat_cobrament = 'pagada'
			  AND (
				  (fv2.data_emissio >= $4::date AND fv2.data_emissio < $5::date)
				  OR (fv2.data_conciliacio IS NOT NULL AND fv2.data_conciliacio >= $4::date AND fv2.data_conciliacio < $5::date AND fv2.data_emissio < $4::date)
			  )
			  AND EXISTS (
				  SELECT 1 FROM club_training_camp_entrenadors ce_me
				  WHERE ce_me.training_camp_id = fv2.training_camp_id
				    AND ce_me.entrenador_id = $3::uuid
			  )
			  AND NOT EXISTS (
				  SELECT 1 FROM club_training_camp_entrenadors ce
				  WHERE ce.training_camp_id = fv2.training_camp_id
				    AND NOT EXISTS (
					    SELECT 1 FROM fin_liquidacions_entrenador fl
					    WHERE fl.entrenador_id = ce.entrenador_id
					      AND fl.mes = $2
				    )
			  )
		)
	`, liqID, mes, r.EntrenadorID, monthStart, monthEnd)
	if errCampV != nil {
		return errCampV
	}
	numMarked += int(tagCampV.RowsAffected())

	r.NumFacturesLiquidades += numMarked
	r.Liquidada = true
	r.LiquidacioID = &liqID
	r.DataLiquidacio = &dataLiq
	r.NotesLiquidacio = notes
	updatedSnap, errSnap := json.Marshal(r)
	if errSnap != nil {
		return errSnap
	}

	if _, err := tx.Exec(ctx, `
		UPDATE fin_liquidacions_entrenador
		SET num_factures_liquidades = $1, snapshot_json = $2::jsonb
		WHERE id = $3
	`, r.NumFacturesLiquidades, string(updatedSnap), liqID); err != nil {
		return err
	}

	if _, err := tx.Exec(ctx, `
		UPDATE fin_compres
		SET liquidada = TRUE, liquidacio_id = $1, updated_at = now()
		WHERE COALESCE(liquidada, FALSE) = FALSE
		  AND training_camp_id IS NULL
		  AND entrenador_id = $2::uuid
		  AND data_emissio >= $3::date AND data_emissio < $4::date
	`, liqID, r.EntrenadorID, monthStart, monthEnd); err != nil {
		return err
	}

	if _, err := tx.Exec(ctx, `
		UPDATE fin_compres c
		SET liquidada = TRUE, liquidacio_id = $1, updated_at = now()
		WHERE COALESCE(c.liquidada, FALSE) = FALSE
		  AND c.training_camp_id IS NOT NULL
		  AND c.data_emissio >= $4::date AND c.data_emissio < $5::date
		  AND EXISTS (
			  SELECT 1 FROM club_training_camp_entrenadors ce_me
			  WHERE ce_me.training_camp_id = c.training_camp_id
			    AND ce_me.entrenador_id = $3::uuid
		  )
		  AND NOT EXISTS (
			  SELECT 1 FROM club_training_camp_entrenadors ce
			  WHERE ce.training_camp_id = c.training_camp_id
			    AND NOT EXISTS (
				    SELECT 1 FROM fin_liquidacions_entrenador fl
				    WHERE fl.entrenador_id = ce.entrenador_id
				      AND fl.mes = $2
			    )
		  )
	`, liqID, mes, r.EntrenadorID, monthStart, monthEnd); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (s *PostgresStore) ReobrirFinLiquidacioEntrenador(ctx context.Context, id string) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}

	_, err = tx.Exec(ctx, `
		UPDATE fin_factures_venda
		SET liquidada = FALSE, liquidacio_id = NULL, liquidada_at = NULL, updated_at = now()
		WHERE liquidacio_id = $1
	`, id)
	if err != nil {
		_ = tx.Rollback(ctx)
		return err
	}

	if _, err = tx.Exec(ctx, `
		UPDATE fin_compres
		SET liquidada = FALSE, liquidacio_id = NULL, updated_at = now()
		WHERE liquidacio_id = $1
	`, id); err != nil {
		_ = tx.Rollback(ctx)
		return err
	}

	tag, err := tx.Exec(ctx, `DELETE FROM fin_liquidacions_entrenador WHERE id = $1`, id)
	if err != nil {
		_ = tx.Rollback(ctx)
		return err
	}
	if tag.RowsAffected() == 0 {
		_ = tx.Rollback(ctx)
		return fmt.Errorf("registre de liquidació no trobat")
	}

	return tx.Commit(ctx)
}

// ============================================================
// 3. Avisos Automàtics de Cobrament (Dia Límit & Dia Límit + 1)
// ============================================================

func (s *PostgresStore) GetPendingCoachBillingNotices(ctx context.Context, cutoffDate, anyMes string) ([]models.CoachBillingNoticeGroup, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT en.id, en.nom, u_coach.email, COALESCE(u_coach.idioma, 'CAT'),
		       fv.id, COALESCE(fv.numero_complet, 'FACTURA'), cl.nom_fiscal, fv.concepte,
		       TO_CHAR(fv.data_venciment, 'YYYY-MM-DD'), fv.total_factura::float8, fv.import_pendent::float8
		FROM fin_factures_venda fv
		JOIN fin_clients cl ON cl.id = fv.client_id
		JOIN entrenadors en ON en.id = fv.entrenador_id
		JOIN usuaris u_coach ON u_coach.id = en.usuari_id
		WHERE fv.estat_document = 'emesa'
		  AND fv.total_factura > 0
		  AND fv.import_pendent > 0
		  AND fv.estat_cobrament IN ('pendent', 'parcial')
		  AND fv.data_venciment <= $1::date
		  AND u_coach.email <> ''
		  AND NOT EXISTS (
			  SELECT 1 FROM fin_avisos_cobrament_log l
			  WHERE l.tipus = 'entrenador_dia_limit'
			    AND l.any_mes = $2
			    AND l.destinatari_email = u_coach.email
		  )
		ORDER BY en.nom ASC, cl.nom_fiscal ASC
	`, cutoffDate, anyMes)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	groupMap := map[string]*models.CoachBillingNoticeGroup{}
	order := []string{}
	for rows.Next() {
		var cID, cNom, cEmail, idioma string
		var inv models.CoachUnconciliatedInvoice
		if err := rows.Scan(
			&cID, &cNom, &cEmail, &idioma,
			&inv.FacturaID, &inv.NumeroFactura, &inv.AtletaNom, &inv.Concepte,
			&inv.DataVenciment, &inv.TotalFactura, &inv.ImportPendent,
		); err != nil {
			return nil, err
		}
		g, exists := groupMap[cID]
		if !exists {
			g = &models.CoachBillingNoticeGroup{
				EntrenadorID:    cID,
				EntrenadorNom:   cNom,
				EntrenadorEmail: cEmail,
				Idioma:          idioma,
				Items:           []models.CoachUnconciliatedInvoice{},
			}
			groupMap[cID] = g
			order = append(order, cID)
		}
		g.Items = append(g.Items, inv)
	}

	res := []models.CoachBillingNoticeGroup{}
	for _, k := range order {
		res = append(res, *groupMap[k])
	}
	return res, rows.Err()
}

func (s *PostgresStore) GetPendingAthletePoliteNotices(ctx context.Context, cutoffDate, anyMes string) ([]models.AthletePoliteNoticeItem, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT fv.id, COALESCE(fv.numero_complet, 'FACTURA'), cl.usuari_id,
		       COALESCE(NULLIF(TRIM(u_atl.nom), ''), cl.nom_fiscal),
		       COALESCE(NULLIF(TRIM(u_atl.email), ''), cl.email),
		       COALESCE(u_atl.idioma, 'CAT'),
		       fv.concepte, TO_CHAR(fv.data_venciment, 'YYYY-MM-DD'),
		       fv.total_factura::float8, fv.import_pendent::float8
		FROM fin_factures_venda fv
		JOIN fin_clients cl ON cl.id = fv.client_id
		LEFT JOIN usuaris u_atl ON u_atl.id = cl.usuari_id
		WHERE fv.estat_document = 'emesa'
		  AND fv.total_factura > 0
		  AND fv.import_pendent > 0
		  AND fv.estat_cobrament IN ('pendent', 'parcial')
		  AND fv.data_venciment <= $1::date
		  AND COALESCE(NULLIF(TRIM(u_atl.email), ''), cl.email) <> ''
		  AND NOT EXISTS (
			  SELECT 1 FROM fin_avisos_cobrament_log l
			  WHERE l.tipus = 'atleta_dia_limit_mes_1'
			    AND l.any_mes = $2
			    AND l.factura_id = fv.id
		  )
		ORDER BY cl.nom_fiscal ASC
	`, cutoffDate, anyMes)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.AthletePoliteNoticeItem{}
	for rows.Next() {
		var it models.AthletePoliteNoticeItem
		if err := rows.Scan(
			&it.FacturaID, &it.NumeroFactura, &it.UsuariID,
			&it.AtletaNom, &it.AtletaEmail, &it.Idioma,
			&it.Concepte, &it.DataVenciment, &it.TotalFactura, &it.ImportPendent,
		); err != nil {
			return nil, err
		}
		list = append(list, it)
	}
	return list, rows.Err()
}

func (s *PostgresStore) LogBillingNoticeSent(ctx context.Context, tipus, anyMes string, destinatariID *string, destinatariEmail string, facturaID *string) error {
	_, err := s.pool.Exec(ctx, `
		INSERT INTO fin_avisos_cobrament_log (tipus, any_mes, destinatari_id, destinatari_email, factura_id)
		VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT DO NOTHING
	`, tipus, anyMes, nullableUUID(destinatariID), destinatariEmail, nullableUUID(facturaID))
	return err
}
