package store

import (
	"context"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"time"

	"trainee-backend/internal/models"
)

var (
	reNIF = regexp.MustCompile(`^[0-9]{8}[A-Z]$`)
	reNIE = regexp.MustCompile(`^[XYZ][0-9]{7}[A-Z]$`)
	reCIF = regexp.MustCompile(`^[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J]$`)
)

func cleanSingleLine(s string) string {
	replaced := strings.NewReplacer("\r\n", ", ", "\n", ", ", "\r", ", ", "\t", " ").Replace(s)
	parts := strings.Fields(replaced)
	res := strings.Join(parts, " ")
	res = strings.Trim(res, " ,;-")
	return res
}

func normalizeDocIDAndType(raw string) (docClean string, tipus string) {
	cleaned := strings.ToUpper(strings.TrimSpace(raw))
	cleaned = strings.NewReplacer(" ", "", "-", "", ".", "", "/", "").Replace(cleaned)
	if cleaned == "" {
		return "", "NIF"
	}
	switch {
	case reNIF.MatchString(cleaned):
		return cleaned, "NIF"
	case reNIE.MatchString(cleaned):
		return cleaned, "NIE"
	case reCIF.MatchString(cleaned):
		return cleaned, "CIF"
	default:
		if len(cleaned) >= 5 {
			return cleaned, "Passaport"
		}
		return cleaned, "Altre"
	}
}

func normalizeCountryCode(raw string) string {
	s := cleanSingleLine(raw)
	if s == "" {
		return "ES"
	}
	norm := normalizeBankText(s)
	switch norm {
	case "espana", "espanya", "spain", "es", "reino de espana", "estat espanyol":
		return "ES"
	case "andorra", "ad", "principat d andorra":
		return "AD"
	case "franca", "francia", "france", "fr":
		return "FR"
	case "portugal", "pt":
		return "PT"
	case "italia", "italy", "it":
		return "IT"
	case "alemania", "alemanya", "germany", "de":
		return "DE"
	case "reino unido", "regne unit", "uk", "gb", "united kingdom":
		return "GB"
	case "argentina", "ar":
		return "AR"
	case "mexico", "mexic", "mx":
		return "MX"
	case "chile", "xile", "cl":
		return "CL"
	case "colombia", "co":
		return "CO"
	default:
		if len(s) == 2 {
			return strings.ToUpper(s)
		}
		return s
	}
}

func classifyBillingQuestionRole(pregunta string) string {
	q := normalizeBankText(pregunta)
	switch {
	case strings.Contains(q, "nombre") || strings.Contains(q, "apellidos") || strings.Contains(q, "nom fiscal") || strings.Contains(q, "rao social"):
		return "nom_fiscal"
	case strings.Contains(q, "documento") || strings.Contains(q, "dni") || strings.Contains(q, "nif") || strings.Contains(q, "nie") || strings.Contains(q, "pasaporte") || strings.Contains(q, "tax"):
		return "nif_cif"
	case strings.Contains(q, "domicilio") || strings.Contains(q, "direccion") || strings.Contains(q, "adreca"):
		return "adreca"
	case strings.Contains(q, "codigo postal") || strings.Contains(q, "codi postal") || q == "cp":
		return "cp"
	case strings.Contains(q, "poblacion") || strings.Contains(q, "poblacio") || strings.Contains(q, "ciudad") || strings.Contains(q, "municipio") || strings.Contains(q, "municipi"):
		return "poblacio"
	case strings.Contains(q, "provincia"):
		return "provincia"
	case strings.Contains(q, "pais"):
		return "pais"
	case strings.Contains(q, "actividad") || strings.Contains(q, "activitat") || strings.Contains(q, "modalidad"):
		return "activitat"
	default:
		return ""
	}
}

func suggestUNEsForActivity(actRaw string, unes []models.FinUnitatNegoci) []string {
	norm := normalizeBankText(actRaw)
	if norm == "" {
		return []string{}
	}
	matched := []string{}
	seen := map[string]bool{}
	add := func(id string) {
		if id != "" && !seen[id] {
			seen[id] = true
			matched = append(matched, id)
		}
	}

	if strings.Contains(norm, "gitraining") || strings.Contains(norm, "gi training") {
		for _, u := range unes {
			unNorm := normalizeBankText(u.Nom + " " + u.Codi)
			if strings.Contains(unNorm, "gitraining") || u.Codi == "GIT" {
				add(u.ID)
			}
		}
	}
	if strings.Contains(norm, "online") || strings.Contains(norm, "entrenamiento") || strings.Contains(norm, "entrenament") {
		for _, u := range unes {
			unNorm := normalizeBankText(u.Nom)
			if strings.ToUpper(u.Codi) == "ENT" || (strings.Contains(unNorm, "entrenament") && !strings.Contains(unNorm, "gitraining")) {
				add(u.ID)
				break
			}
		}
	}
	// Fallback genèric si el nom d'alguna UNE apareix literalment a la resposta
	if len(matched) == 0 {
		for _, u := range unes {
			unNorm := normalizeBankText(u.Nom)
			if len(unNorm) >= 4 && strings.Contains(norm, unNorm) {
				add(u.ID)
			}
		}
	}
	return matched
}

func (s *PostgresStore) GetAdminBillingSyncPreview(ctx context.Context, formID string) (*models.AdminBillingSyncPreviewResponse, error) {
	// 1. Llistar tots els formularis per permetre selecció (i autodetectar DATOS FACTURACION si formID és buit)
	rowsF, err := s.pool.Query(ctx, `
		SELECT f.id::text, f.titol,
		       (SELECT COUNT(*) FROM form_responses fr WHERE fr.form_id = f.id) AS cnt
		FROM forms f
		ORDER BY f.created_at DESC
	`)
	if err != nil {
		return nil, err
	}
	formsOpts := []models.AdminFormSimpleOption{}
	selectedID := strings.TrimSpace(formID)
	selectedTitle := ""
	for rowsF.Next() {
		var fo models.AdminFormSimpleOption
		if err := rowsF.Scan(&fo.ID, &fo.Titol, &fo.ResponsesCount); err == nil {
			formsOpts = append(formsOpts, fo)
			if selectedID == "" {
				normT := normalizeBankText(fo.Titol)
				if strings.Contains(normT, "facturacio") {
					selectedID = fo.ID
					selectedTitle = fo.Titol
				}
			} else if fo.ID == selectedID {
				selectedTitle = fo.Titol
			}
		}
	}
	if err := rowsF.Err(); err != nil {
		rowsF.Close()
		return nil, err
	}
	rowsF.Close()

	if selectedID == "" && len(formsOpts) > 0 {
		selectedID = formsOpts[0].ID
		selectedTitle = formsOpts[0].Titol
	}

	// 2. Unitats de negoci actives
	allUNEs, _ := s.ListFinUnitatsNegoci(ctx)
	activeUNEs := []models.FinUnitatNegoci{}
	for _, u := range allUNEs {
		if u.Activa {
			activeUNEs = append(activeUNEs, u)
		}
	}

	// 3. Carregar tots els atletes/usuaris amb les seves UNEs actuals i NIF actual
	uneByUser := map[string][]string{}
	rowsAUN, errAUN := s.pool.Query(ctx, `SELECT usuari_id::text, unitat_negoci_id::text FROM atleta_unitats_negoci`)
	if errAUN == nil {
		for rowsAUN.Next() {
			var uid, unid string
			if err := rowsAUN.Scan(&uid, &unid); err == nil {
				uneByUser[uid] = append(uneByUser[uid], unid)
			}
		}
		if err := rowsAUN.Err(); err != nil {
			rowsAUN.Close()
			return nil, err
		}
		rowsAUN.Close()
	}

	rowsAtl, errAtl := s.pool.Query(ctx, `
		SELECT u.id::text, COALESCE(a.id::text, ''), TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')),
		       u.email, u.actiu, COALESCE(fc.nif_cif, ''), COALESCE(fc.email, ''), COALESCE(fc.nom_fiscal, '')
		FROM usuaris u
		LEFT JOIN atletes a ON a.usuari_id = u.id
		LEFT JOIN fin_clients fc ON fc.usuari_id = u.id
		WHERE a.id IS NOT NULL OR u.rol = 'atleta'
		ORDER BY u.actiu DESC, u.nom ASC, u.cognoms ASC
	`)
	if errAtl != nil {
		return nil, errAtl
	}

	type athleteLookup struct {
		opt         models.AdminAthleteCandidateOption
		fcEmail     string
		fcNomFiscal string
	}
	athletes := []athleteLookup{}
	athleteOpts := []models.AdminAthleteCandidateOption{}
	byAtletaID := map[string]*athleteLookup{}
	byEmail := map[string]*athleteLookup{}

	for rowsAtl.Next() {
		var al athleteLookup
		if err := rowsAtl.Scan(
			&al.opt.UsuariID, &al.opt.AtletaID, &al.opt.NomComplet,
			&al.opt.Email, &al.opt.Actiu, &al.opt.NifActual, &al.fcEmail, &al.fcNomFiscal,
		); err == nil {
			al.opt.UnitatNegociIDs = uneByUser[al.opt.UsuariID]
			if al.opt.UnitatNegociIDs == nil {
				al.opt.UnitatNegociIDs = []string{}
			}
			athletes = append(athletes, al)
			athleteOpts = append(athleteOpts, al.opt)
		}
	}
	if err := rowsAtl.Err(); err != nil {
		rowsAtl.Close()
		return nil, err
	}
	rowsAtl.Close()

	for i := range athletes {
		ptr := &athletes[i]
		if ptr.opt.AtletaID != "" {
			byAtletaID[ptr.opt.AtletaID] = ptr
		}
		if em := strings.ToLower(strings.TrimSpace(ptr.opt.Email)); em != "" {
			byEmail[em] = ptr
		}
		if fem := strings.ToLower(strings.TrimSpace(ptr.fcEmail)); fem != "" {
			if _, exists := byEmail[fem]; !exists {
				byEmail[fem] = ptr
			}
		}
	}

	out := &models.AdminBillingSyncPreviewResponse{
		SelectedFormID:    selectedID,
		SelectedFormNom:   selectedTitle,
		Forms:             formsOpts,
		UnitatsNegoci:     activeUNEs,
		Atletes:           athleteOpts,
		ActivitatsUniques: []string{},
		DefaultMapUNE:     map[string][]string{},
		Files:             []models.AdminBillingSyncRow{},
	}
	if selectedID == "" {
		return out, nil
	}

	// 4. Carregar preguntes del formulari seleccionat i classificar-les semànticament
	qRoleByID := map[string]string{}
	uniqActivities := map[string]bool{}
	rowsQ, errQ := s.pool.Query(ctx, `
		SELECT id::text, pregunta, opcions
		FROM form_questions
		WHERE form_id = $1
		ORDER BY ordre ASC
	`, selectedID)
	if errQ == nil {
		for rowsQ.Next() {
			var qid, preg string
			var opcions *string
			if err := rowsQ.Scan(&qid, &preg, &opcions); err == nil {
				role := classifyBillingQuestionRole(preg)
				if role != "" {
					qRoleByID[qid] = role
				}
				if role == "activitat" && opcions != nil && *opcions != "" {
					for _, opt := range strings.Split(*opcions, ",") {
						clean := strings.TrimSpace(opt)
						if clean != "" {
							uniqActivities[clean] = true
						}
					}
				}
			}
		}
		if err := rowsQ.Err(); err != nil {
			rowsQ.Close()
			return nil, err
		}
		rowsQ.Close()
	}

	// 5. Carregar respostes del formulari seleccionat (incloent sincronitzat_fitxa_at)
	rowsR, errR := s.pool.Query(ctx, `
		SELECT id::text, nom_candidat, email_candidat, COALESCE(telefon_candidat, ''),
		       atleta_id::text, sincronitzat_fitxa_at, created_at
		FROM form_responses
		WHERE form_id = $1
		ORDER BY created_at DESC
	`, selectedID)
	if errR != nil {
		return nil, errR
	}
	type rawResp struct {
		id        string
		nom       string
		email     string
		telefon   string
		atletaID  *string
		syncAt    *time.Time
		createdAt time.Time
	}
	resps := []rawResp{}
	for rowsR.Next() {
		var rr rawResp
		if err := rowsR.Scan(&rr.id, &rr.nom, &rr.email, &rr.telefon, &rr.atletaID, &rr.syncAt, &rr.createdAt); err == nil {
			resps = append(resps, rr)
		}
	}
	if err := rowsR.Err(); err != nil {
		rowsR.Close()
		return nil, err
	}
	rowsR.Close()

	// Carregar totes les form_answers d'aquest formulari d'un sol cop
	answersByResp := map[string]map[string]string{}
	rowsAns, errAns := s.pool.Query(ctx, `
		SELECT fa.response_id::text, fa.question_id::text, COALESCE(fa.valor, '')
		FROM form_answers fa
		JOIN form_responses fr ON fr.id = fa.response_id
		WHERE fr.form_id = $1
	`, selectedID)
	if errAns == nil {
		for rowsAns.Next() {
			var rid, qid, val string
			if err := rowsAns.Scan(&rid, &qid, &val); err == nil {
				if answersByResp[rid] == nil {
					answersByResp[rid] = map[string]string{}
				}
				answersByResp[rid][qid] = val
			}
		}
		if err := rowsAns.Err(); err != nil {
			rowsAns.Close()
			return nil, err
		}
		rowsAns.Close()
	}

	seenUserOrEmail := map[string]bool{}
	for _, rr := range resps {
		ansMap := answersByResp[rr.id]
		row := models.AdminBillingSyncRow{
			ResponseID:      rr.id,
			CreatedAt:       rr.createdAt,
			SincronitzatAt:  rr.syncAt,
			NomCandidat:     strings.TrimSpace(rr.nom),
			EmailCandidat:   strings.TrimSpace(rr.email),
			TelefonCandidat: strings.TrimSpace(rr.telefon),
			TipusIDFiscal:   "NIF",
			Pais:            "ES",
			SuggestedUNEIDs: []string{},
		}

		for qid, val := range ansMap {
			role := qRoleByID[qid]
			switch role {
			case "nom_fiscal":
				row.NomFiscal = cleanSingleLine(val)
			case "nif_cif":
				docClean, docType := normalizeDocIDAndType(val)
				row.NifCif = docClean
				row.TipusIDFiscal = docType
			case "adreca":
				row.Adreca = cleanSingleLine(val)
			case "cp":
				row.CP = cleanSingleLine(val)
			case "poblacio":
				row.Poblacio = cleanSingleLine(val)
			case "provincia":
				row.Provincia = cleanSingleLine(val)
			case "pais":
				row.Pais = normalizeCountryCode(val)
			case "activitat":
				actClean := cleanSingleLine(val)
				row.ActivitatRaw = actClean
				if actClean != "" {
					uniqActivities[actClean] = true
				}
			}
		}
		if row.NomFiscal == "" {
			row.NomFiscal = cleanSingleLine(rr.nom)
		}

		// Matching amb atleta existent
		var matched *athleteLookup
		matchReason := ""
		matchTier := "gris"

		if rr.atletaID != nil && *rr.atletaID != "" {
			if m, ok := byAtletaID[*rr.atletaID]; ok {
				matched = m
				matchTier = "verd"
				matchReason = "Vinculat directament per sessió d'atleta"
			}
		}
		if matched == nil {
			emLow := strings.ToLower(strings.TrimSpace(rr.email))
			if m, ok := byEmail[emLow]; ok {
				matched = m
				matchTier = "verd"
				matchReason = "Coincidència exacta d'email"
			}
		}
		if matched == nil {
			// Match difús per nom complet (entre NomFiscal / NomCandidat i el nom d'usuari/atleta)
			bestScore := 0
			var bestCandidate *athleteLookup
			candNorm1 := normalizeBankText(row.NomFiscal)
			candNorm2 := normalizeBankText(row.NomCandidat)
			for i := range athletes {
				al := &athletes[i]
				sc := scoreNameInObservacions(candNorm1, al.opt.NomComplet)
				if sc2 := scoreNameInObservacions(normalizeBankText(al.opt.NomComplet), row.NomFiscal); sc2 > sc {
					sc = sc2
				}
				if candNorm2 != "" && candNorm2 != candNorm1 {
					if sc3 := scoreNameInObservacions(candNorm2, al.opt.NomComplet); sc3 > sc {
						sc = sc3
					}
				}
				if sc > bestScore {
					bestScore = sc
					bestCandidate = al
				}
			}
			if bestScore >= 85 && bestCandidate != nil {
				matched = bestCandidate
				matchTier = "ambar"
				matchReason = fmt.Sprintf("Coincidència per nom (%d%%) · Email app: %s", bestScore, bestCandidate.opt.Email)
			}
		}

		if matched != nil {
			uid := matched.opt.UsuariID
			row.MatchedUsuariID = &uid
			row.MatchedNom = matched.opt.NomComplet
			row.MatchedEmail = matched.opt.Email
			row.NifActualAtleta = matched.opt.NifActual
		} else {
			row.MotiuMatch = "Cap atleta trobat automàticament — selecciona'l al desplegable"
		}
		if matchReason != "" {
			row.MotiuMatch = matchReason
		}

		// Detectar respostes duplicades de la mateixa persona (la primera que veiem és la més recent perquè iterem created_at DESC)
		dedupKey := strings.ToLower(strings.TrimSpace(rr.email))
		if row.MatchedUsuariID != nil && *row.MatchedUsuariID != "" {
			dedupKey = "uid:" + *row.MatchedUsuariID
		}
		if dedupKey != "" {
			if seenUserOrEmail[dedupKey] {
				row.EsDuplicatAntic = true
			} else {
				seenUserOrEmail[dedupKey] = true
			}
		}

		// Unir UNEs actuals de l'atleta + UNEs suggerides per l'activitat del formulari
		uneSet := map[string]bool{}
		uneList := []string{}
		if matched != nil {
			for _, u := range matched.opt.UnitatNegociIDs {
				if !uneSet[u] {
					uneSet[u] = true
					uneList = append(uneList, u)
				}
			}
		}
		for _, u := range suggestUNEsForActivity(row.ActivitatRaw, activeUNEs) {
			if !uneSet[u] {
				uneSet[u] = true
				uneList = append(uneList, u)
			}
		}
		row.SuggestedUNEIDs = uneList

		out.TotalRespostes++
		if rr.syncAt != nil {
			row.Semafor = "sincronitzat"
			out.JaSincronitzats++
		} else {
			row.Semafor = matchTier
			switch matchTier {
			case "verd":
				out.Verds++
			case "ambar":
				out.Ambars++
			default:
				out.Grisos++
			}
		}

		out.Files = append(out.Files, row)
	}

	for act := range uniqActivities {
		out.ActivitatsUniques = append(out.ActivitatsUniques, act)
		out.DefaultMapUNE[act] = suggestUNEsForActivity(act, activeUNEs)
	}
	sort.Strings(out.ActivitatsUniques)

	return out, nil
}

func (s *PostgresStore) ApplyAdminBillingSync(ctx context.Context, req models.AdminBillingSyncApplyRequest) (*models.AdminBillingSyncApplyResponse, error) {
	resp := &models.AdminBillingSyncApplyResponse{}

	for _, it := range req.Items {
		uid := strings.TrimSpace(it.UsuariID)
		rid := strings.TrimSpace(it.ResponseID)
		if uid == "" || rid == "" {
			continue
		}

		tx, err := s.pool.Begin(ctx)
		if err != nil {
			resp.Errors = append(resp.Errors, fmt.Sprintf("resposta %s: %v", rid[:8], err))
			continue
		}

		var userEmail, userNom, userCognoms string
		var atletaID *string
		errU := tx.QueryRow(ctx, `
			SELECT u.email, u.nom, COALESCE(u.cognoms, ''), a.id::text
			FROM usuaris u
			LEFT JOIN atletes a ON a.usuari_id = u.id
			WHERE u.id = $1
		`, uid).Scan(&userEmail, &userNom, &userCognoms, &atletaID)
		if errU != nil {
			_ = tx.Rollback(ctx)
			resp.Errors = append(resp.Errors, fmt.Sprintf("usuari %s no trobat", uid[:8]))
			continue
		}

		nomFiscal := strings.TrimSpace(it.NomFiscal)
		if nomFiscal == "" {
			nomFiscal = strings.TrimSpace(userNom + " " + userCognoms)
		}
		docClean, autoType := normalizeDocIDAndType(it.NifCif)
		tipusID := strings.TrimSpace(it.TipusIDFiscal)
		if tipusID != "NIF" && tipusID != "NIE" && tipusID != "CIF" && tipusID != "Passaport" && tipusID != "Altre" {
			tipusID = autoType
		}
		pais := normalizeCountryCode(it.Pais)
		adreca := strings.TrimSpace(it.Adreca)
		cp := strings.TrimSpace(it.CP)
		poblacio := strings.TrimSpace(it.Poblacio)
		provincia := strings.TrimSpace(it.Provincia)
		telefon := strings.TrimSpace(it.Telefon)

		// 1. Crear o sobreescriure fitxa a fin_clients vinculada a usuari_id
		var existingClientID string
		errFC := tx.QueryRow(ctx, `SELECT id::text FROM fin_clients WHERE usuari_id = $1 LIMIT 1`, uid).Scan(&existingClientID)
		if errFC == nil && existingClientID != "" {
			_, errUpd := tx.Exec(ctx, `
				UPDATE fin_clients
				SET nom_fiscal = $1,
				    tipus_id_fiscal = $2,
				    nif_cif = $3,
				    adreca = $4,
				    cp = $5,
				    poblacio = $6,
				    provincia = $7,
				    pais = $8,
				    telefon = CASE WHEN $9 <> '' THEN $9 ELSE telefon END,
				    email = CASE WHEN email = '' THEN $10 ELSE email END,
				    actiu = TRUE,
				    updated_at = now()
				WHERE id = $11
			`, nomFiscal, tipusID, docClean, adreca, cp, poblacio, provincia, pais, telefon, userEmail, existingClientID)
			if errUpd != nil {
				_ = tx.Rollback(ctx)
				resp.Errors = append(resp.Errors, fmt.Sprintf("%s: error actualitzant fin_clients: %v", nomFiscal, errUpd))
				continue
			}
		} else {
			_, errIns := tx.Exec(ctx, `
				INSERT INTO fin_clients (
					usuari_id, nom_fiscal, tipus_id_fiscal, nif_cif, adreca, cp, poblacio, provincia, pais, email, telefon, actiu
				) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, TRUE)
			`, uid, nomFiscal, tipusID, docClean, adreca, cp, poblacio, provincia, pais, userEmail, telefon)
			if errIns != nil {
				_ = tx.Rollback(ctx)
				resp.Errors = append(resp.Errors, fmt.Sprintf("%s: error creant fin_clients: %v", nomFiscal, errIns))
				continue
			}
		}

		// 2. Actualitzar les 1..N Unitats de Negoci de l'atleta (atleta_unitats_negoci)
		if _, errDel := tx.Exec(ctx, `DELETE FROM atleta_unitats_negoci WHERE usuari_id = $1`, uid); errDel != nil {
			_ = tx.Rollback(ctx)
			resp.Errors = append(resp.Errors, fmt.Sprintf("%s: error netejant unitats de negoci: %v", nomFiscal, errDel))
			continue
		}
		uneFailed := false
		for _, rawUNE := range it.UnitatNegociIDs {
			uneID := strings.TrimSpace(rawUNE)
			if uneID == "" {
				continue
			}
			if _, errUNE := tx.Exec(ctx, `
				INSERT INTO atleta_unitats_negoci (usuari_id, unitat_negoci_id)
				VALUES ($1, $2)
				ON CONFLICT DO NOTHING
			`, uid, uneID); errUNE != nil {
				_ = tx.Rollback(ctx)
				resp.Errors = append(resp.Errors, fmt.Sprintf("%s: error assignant unitat de negoci: %v", nomFiscal, errUNE))
				uneFailed = true
				break
			}
		}
		if uneFailed {
			continue
		}

		// 3. Marcar resposta com a vinculada i sincronitzada
		_, errFR := tx.Exec(ctx, `
			UPDATE form_responses
			SET atleta_id = COALESCE($1, atleta_id),
			    estat = 'acceptat',
			    sincronitzat_fitxa_at = now()
			WHERE id = $2
		`, nullableUUID(atletaID), rid)
		if errFR != nil {
			_ = tx.Rollback(ctx)
			resp.Errors = append(resp.Errors, fmt.Sprintf("%s: error marcant form_response: %v", nomFiscal, errFR))
			continue
		}

		if errC := tx.Commit(ctx); errC != nil {
			resp.Errors = append(resp.Errors, fmt.Sprintf("%s: error commit: %v", nomFiscal, errC))
			continue
		}
		resp.Aplicats++
	}

	return resp, nil
}
