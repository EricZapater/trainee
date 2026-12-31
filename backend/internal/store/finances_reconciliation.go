package store

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"
	"trainee-backend/internal/models"
)

type CreatedAthleteCredentials struct {
	Email        string
	Nom          string
	PlainPass    string
	EntrenadorID string
}

// ============================================================
// Utilitats de Normalització i Matching Difús (SEPA-tolerant)
// ============================================================

var diacriticReplacer = strings.NewReplacer(
	"à", "a", "á", "a", "â", "a", "ä", "a", "ã", "a", "å", "a",
	"è", "e", "é", "e", "ê", "e", "ë", "e",
	"ì", "i", "í", "i", "î", "i", "ï", "i",
	"ò", "o", "ó", "o", "ô", "o", "ö", "o", "õ", "o",
	"ù", "u", "ú", "u", "û", "u", "ü", "u",
	"ñ", "n", "ç", "c", "ý", "y", "ÿ", "y",
	"l·l", "ll", "·", " ",
)

func normalizeBankText(s string) string {
	lower := strings.ToLower(strings.TrimSpace(s))
	if lower == "" {
		return ""
	}
	lower = diacriticReplacer.Replace(lower)
	var b strings.Builder
	b.Grow(len(lower))
	lastSpace := true
	for _, r := range lower {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			lastSpace = false
		} else if unicode.IsLetter(r) || unicode.IsNumber(r) {
			b.WriteRune(r)
			lastSpace = false
		} else {
			if !lastSpace {
				b.WriteByte(' ')
				lastSpace = true
			}
		}
	}
	res := strings.TrimSpace(b.String())
	// Normalitzar variants habituals de BBVA Observaciones
	res = strings.ReplaceAll(res, "on line", "online")
	return res
}

// isSingleCharMissingSEPA detecta casos on SEPA ha substituït un accent o 'ñ' per espai i al ajuntar queda 1 lletra menys:
// ex. "ortuno" vs "ortuo", "perez" vs "prez"
func isSingleCharMissingSEPA(obsJoined, targetWord string) bool {
	if len(targetWord) < 4 {
		return false
	}
	if obsJoined == targetWord {
		return true
	}
	// Exactament 1 caràcter eliminat respecte targetWord
	if len(obsJoined)+1 == len(targetWord) {
		i, j, skips := 0, 0, 0
		for i < len(obsJoined) && j < len(targetWord) {
			if obsJoined[i] == targetWord[j] {
				i++
				j++
			} else {
				skips++
				if skips > 1 {
					return false
				}
				j++
			}
		}
		return true
	}
	return false
}

// scoreNameInObservacions retorna una puntuació 0..100 de coincidència del nom complet d'un client/proveïdor dins Observaciones.
func scoreNameInObservacions(obsNorm string, targetName string) int {
	nameNorm := normalizeBankText(targetName)
	if obsNorm == "" || nameNorm == "" {
		return 0
	}
	if obsNorm == nameNorm {
		return 100
	}
	if len(nameNorm) >= 6 && strings.Contains(obsNorm, nameNorm) {
		return 100
	}

	rawNameTokens := strings.Fields(nameNorm)
	nameTokens := make([]string, 0, len(rawNameTokens))
	stopwords := map[string]bool{
		"de": true, "del": true, "la": true, "les": true, "el": true, "els": true, "i": true, "y": true,
		"sl": true, "sa": true, "slu": true, "scp": true,
	}
	for _, t := range rawNameTokens {
		if len(t) >= 3 && !stopwords[t] {
			nameTokens = append(nameTokens, t)
		}
	}
	if len(nameTokens) == 0 {
		return 0
	}

	obsTokens := strings.Fields(obsNorm)
	// Construir candidats de tokens simples + parelles adjacents unides (ex. "ortu"+"o"->"ortuo", "p"+"rez"->"prez")
	obsCandidates := make([]string, 0, len(obsTokens)*2)
	obsCandidates = append(obsCandidates, obsTokens...)
	for i := 0; i+1 < len(obsTokens); i++ {
		if len(obsTokens[i]) <= 5 || len(obsTokens[i+1]) <= 4 {
			obsCandidates = append(obsCandidates, obsTokens[i]+obsTokens[i+1])
		}
	}

	matchedCredits := 0.0
	exactMatchedCount := 0
	for _, nt := range nameTokens {
		bestForToken := 0.0
		for _, oc := range obsCandidates {
			if oc == nt {
				bestForToken = 1.0
				break
			}
			if isSingleCharMissingSEPA(oc, nt) {
				if bestForToken < 0.92 {
					bestForToken = 0.92
				}
			}
		}
		if bestForToken >= 0.99 {
			exactMatchedCount++
		}
		matchedCredits += bestForToken
	}

	if len(nameTokens) >= 2 {
		ratio := matchedCredits / float64(len(nameTokens))
		if matchedCredits >= 1.84 {
			return int(math.Min(100, math.Round(88+ratio*12)))
		}
		if exactMatchedCount >= 1 && len(nameTokens) <= 3 {
			// Només coincideix 1 token significatiu (p.ex. només el cognom o només el nom rar)
			for _, nt := range nameTokens {
				for _, oc := range obsTokens {
					if oc == nt && len(nt) >= 6 {
						return 58
					}
				}
			}
		}
		return 0
	}

	// Nom d'un sol token (ex. marca o empresa "Takenos", "Gitraining")
	single := nameTokens[0]
	for _, oc := range obsCandidates {
		if oc == single && len(single) >= 4 {
			return 90
		}
	}
	return 0
}

var conceptStopwords = map[string]bool{
	"quota": true, "mensual": true, "trimestral": true, "anual": true, "semestral": true,
	"entrenament": true, "entrenaments": true, "factura": true, " pagament": true, "pagament": true,
	"pago": true, "reserva": true, "fita": true, "primer": true, "segon": true, "tercer": true,
	"camp": true, "training": true, "tc": true, "servei": true, "serveis": true,
	"gener": true, "febrer": true, "marc": true, "abril": true, "maig": true, "juny": true,
	"juliol": true, "agost": true, "setembre": true, "octubre": true, "novembre": true, "desembre": true,
	"2024": true, "2025": true, "2026": true, "2027": true, "del": true, "per": true, "amb": true,
}

func scoreConceptKeywords(obsNorm string, docConcept string, articleNom string) (int, []string) {
	if obsNorm == "" {
		return 0, nil
	}
	obsTokenSet := map[string]bool{}
	for _, t := range strings.Fields(obsNorm) {
		obsTokenSet[t] = true
	}

	combined := normalizeBankText(docConcept + " " + articleNom)
	hits := []string{}
	seen := map[string]bool{}
	for _, t := range strings.Fields(combined) {
		if seen[t] {
			continue
		}
		seen[t] = true
		// Permetem acrònims clau com "eo", "eof" o paraules >= 4 lletres que no siguin stopwords
		isSpecialShort := t == "eo" || t == "eof" || t == "btt"
		if (!isSpecialShort && len(t) < 4) || conceptStopwords[t] {
			continue
		}
		if obsTokenSet[t] || (len(t) >= 5 && strings.Contains(obsNorm, t)) {
			hits = append(hits, strings.ToUpper(t))
		}
	}

	// Detectar referència Training Camp explícita ("tc" o "camp") quan el document també és un camp
	if (obsTokenSet["tc"] || obsTokenSet["camp"]) && (strings.Contains(combined, "camp") || strings.Contains(combined, "tc ")) {
		if len(hits) == 0 {
			return 8, []string{"TC/CAMP"}
		}
		return 24, hits
	}

	if len(hits) == 0 {
		return 0, nil
	}
	if len(hits) >= 2 {
		return 25, hits
	}
	return 20, hits
}

func decodeCSVBytesToUTF8(raw []byte) string {
	clean := bytes.TrimPrefix(raw, []byte("\xef\xbb\xbf"))
	if utf8.Valid(clean) {
		return string(clean)
	}
	// Fallback ISO-8859-1 / Windows-1252 -> UTF-8
	runes := make([]rune, len(clean))
	for i, b := range clean {
		runes[i] = rune(b)
	}
	return string(runes)
}

func parseBBVADate(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", fmt.Errorf("data buida")
	}
	for _, layout := range []string{"02/01/2006", "2/1/2006", "2006-01-02", "02-01-2006"} {
		if t, err := time.Parse(layout, s); err == nil {
			return t.Format("2006-01-02"), nil
		}
	}
	return "", fmt.Errorf("format de data no reconegut: %s", s)
}

func parseBBVAAmount(raw string) (float64, error) {
	s := strings.TrimSpace(raw)
	s = strings.ReplaceAll(s, "€", "")
	s = strings.ReplaceAll(s, " ", "")
	if s == "" {
		return 0, fmt.Errorf("import buit")
	}
	// Si conté tant punt com coma (ex: -3.711,96), el punt és separador de milers i la coma decimal
	if strings.Contains(s, ".") && strings.Contains(s, ",") {
		if strings.LastIndex(s, ",") > strings.LastIndex(s, ".") {
			s = strings.ReplaceAll(s, ".", "")
			s = strings.ReplaceAll(s, ",", ".")
		} else {
			s = strings.ReplaceAll(s, ",", "")
		}
	} else if strings.Contains(s, ",") {
		s = strings.ReplaceAll(s, ",", ".")
	}
	v, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return 0, fmt.Errorf("import invàlid (%s): %w", raw, err)
	}
	return roundCurrency(v), nil
}

// ============================================================
// 1. Importació CSV BBVA amb Deduplicació per Remesa
// ============================================================

func (s *PostgresStore) ImportarFinMovimentsBancarisCSV(ctx context.Context, csvBytes []byte) (*models.FinImportCSVResponse, error) {
	content := decodeCSVBytesToUTF8(csvBytes)
	lines := strings.Split(strings.ReplaceAll(content, "\r\n", "\n"), "\n")

	headerIdx := -1
	comma := ','
	for i, line := range lines {
		norm := normalizeBankText(line)
		if strings.Contains(norm, "fecha") && strings.Contains(norm, "importe") {
			headerIdx = i
			if strings.Count(line, ";") > strings.Count(line, ",") {
				comma = ';'
			}
			break
		}
	}
	if headerIdx == -1 {
		return nil, fmt.Errorf("no s'ha trobat la capçalera del CSV de BBVA (s'esperaven columnes 'Fecha Proceso', 'Importe', 'Observaciones', 'Remesa')")
	}

	joinedBody := strings.Join(lines[headerIdx:], "\n")
	reader := csv.NewReader(strings.NewReader(joinedBody))
	reader.Comma = comma
	reader.FieldsPerRecord = -1
	reader.LazyQuotes = true

	headers, err := reader.Read()
	if err != nil {
		return nil, fmt.Errorf("error llegint capçalera del CSV: %w", err)
	}

	colIdx := map[string]int{}
	for idx, h := range headers {
		hn := normalizeBankText(h)
		switch {
		case strings.Contains(hn, "fecha proceso") || hn == "fecha":
			colIdx["data_proces"] = idx
		case strings.Contains(hn, "fecha valor") || strings.Contains(hn, "valor"):
			colIdx["data_valor"] = idx
		case strings.Contains(hn, "codigo") || strings.Contains(hn, "cdigo"):
			colIdx["codi"] = idx
		case strings.Contains(hn, "concepto"):
			colIdx["concepte"] = idx
		case strings.Contains(hn, "observaciones") || strings.Contains(hn, "mas datos"):
			colIdx["observacions"] = idx
		case strings.Contains(hn, "oficina"):
			colIdx["oficina"] = idx
		case strings.Contains(hn, "importe"):
			colIdx["import"] = idx
		case strings.Contains(hn, "remesa"):
			colIdx["remesa"] = idx
		}
	}

	if _, ok := colIdx["data_proces"]; !ok {
		return nil, fmt.Errorf("falta la columna 'Fecha Proceso' al CSV")
	}
	if _, ok := colIdx["import"]; !ok {
		return nil, fmt.Errorf("falta la columna 'Importe' al CSV")
	}

	getField := func(rec []string, key string) string {
		idx, ok := colIdx[key]
		if !ok || idx < 0 || idx >= len(rec) {
			return ""
		}
		return strings.TrimSpace(rec[idx])
	}

	resp := &models.FinImportCSVResponse{}
	seenSyntheticKeys := make(map[string]int)
	rowOrder := 0
	for {
		rec, errR := reader.Read()
		if errR == io.EOF {
			break
		}
		if errR != nil {
			continue
		}
		rawDate := getField(rec, "data_proces")
		rawImport := getField(rec, "import")
		if rawDate == "" && rawImport == "" {
			continue
		}
		rowOrder++
		resp.FilesLlegides++

		dataProces, errD := parseBBVADate(rawDate)
		if errD != nil {
			return nil, fmt.Errorf("línia %d: %w", rowOrder+1, errD)
		}
		dataValor := dataProces
		if rv := getField(rec, "data_valor"); rv != "" {
			if dv, errV := parseBBVADate(rv); errV == nil {
				dataValor = dv
			}
		}

		imp, errI := parseBBVAAmount(rawImport)
		if errI != nil {
			return nil, fmt.Errorf("línia %d: %w", rowOrder+1, errI)
		}

		codi := getField(rec, "codi")
		concepte := getField(rec, "concepte")
		observacions := getField(rec, "observacions")
		oficina := getField(rec, "oficina")
		remesa := getField(rec, "remesa")
		if remesa == "" {
			baseKey := fmt.Sprintf("%s|%s|%.2f|%s|%s", dataProces, dataValor, imp, concepte, observacions)
			seenSyntheticKeys[baseKey]++
			occ := seenSyntheticKeys[baseKey]
			hashInput := fmt.Sprintf("%s|%d", baseKey, occ)
			sum := sha256.Sum256([]byte(hashInput))
			remesa = "SYNTH-" + hex.EncodeToString(sum[:10])
		}

		tag, errExec := s.pool.Exec(ctx, `
			INSERT INTO fin_moviments_bancaris (
				remesa, data_proces, data_valor, codi, concepte, observacions, oficina, import, ordre_importacio
			) VALUES ($1, $2::date, $3::date, $4, $5, $6, $7, $8, $9)
			ON CONFLICT (remesa) DO NOTHING
		`, remesa, dataProces, dataValor, codi, concepte, observacions, oficina, imp, rowOrder)
		if errExec != nil {
			return nil, fmt.Errorf("error desant moviment línia %d: %w", rowOrder+1, errExec)
		}
		if tag.RowsAffected() > 0 {
			resp.NousInserits++
		} else {
			resp.DuplicatsOmesos++
		}
	}

	return resp, nil
}

// ============================================================
// 2. Motor de Puntuació i Llistat de Moviments Bancaris
// ============================================================

type clientMatchRef struct {
	ClientID      string
	NomFiscal     string
	UsuariNom     string
	EntrenadorID  *string
}

func (s *PostgresStore) ListFinMovimentsBancaris(ctx context.Context, estatFilter, tipusImport string) (*models.FinConciliacioListResponse, error) {
	// 1. Carregar tots els moviments ordenats com a l'extracte BBVA
	rows, err := s.pool.Query(ctx, `
		SELECT id, remesa, TO_CHAR(data_proces, 'YYYY-MM-DD'), TO_CHAR(data_valor, 'YYYY-MM-DD'),
		       codi, concepte, observacions, oficina, import::float8,
		       ordre_importacio, estat, tipus_conciliacio, resum_conciliacio,
		       detall_conciliacio, conciliat_at, created_at
		FROM fin_moviments_bancaris
		ORDER BY data_proces DESC, ordre_importacio ASC, created_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	allMovs := []models.FinMovimentBancari{}
	for rows.Next() {
		var m models.FinMovimentBancari
		if err := rows.Scan(
			&m.ID, &m.Remesa, &m.DataProces, &m.DataValor,
			&m.Codi, &m.Concepte, &m.Observacions, &m.Oficina, &m.Import,
			&m.OrdreImportacio, &m.Estat, &m.TipusConciliacio, &m.ResumConciliacio,
			&m.DetallConciliacio, &m.ConciliatAt, &m.CreatedAt,
		); err != nil {
			return nil, err
		}
		m.Candidats = []models.FinCandidatConciliacio{}
		allMovs = append(allMovs, m)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	out := &models.FinConciliacioListResponse{
		TotalMoviments: len(allMovs),
		Moviments:      []models.FinMovimentBancari{},
	}
	if len(allMovs) == 0 {
		return out, nil
	}

	// 2. Carregar dades vives per puntuar els moviments pendents: Àlies, Clients+Entrenador, Factures pendents, Proveïdors, Compres i Despeses pendents
	aliesList, _ := s.ListFinConciliacioAlies(ctx)

	clientRefs := []clientMatchRef{}
	clientByID := map[string]clientMatchRef{}
	rowsC, errC := s.pool.Query(ctx, `
		SELECT fc.id, fc.nom_fiscal,
		       COALESCE(TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')), ''),
		       atl.entrenador_id::text
		FROM fin_clients fc
		LEFT JOIN usuaris u ON u.id = fc.usuari_id
		LEFT JOIN atletes atl ON atl.usuari_id = fc.usuari_id
		WHERE fc.actiu = TRUE
	`)
	if errC == nil {
		for rowsC.Next() {
			var cr clientMatchRef
			if err := rowsC.Scan(&cr.ClientID, &cr.NomFiscal, &cr.UsuariNom, &cr.EntrenadorID); err == nil {
				clientRefs = append(clientRefs, cr)
				clientByID[cr.ClientID] = cr
			}
		}
		if err := rowsC.Err(); err != nil {
			rowsC.Close()
			return nil, err
		}
		rowsC.Close()
	}

	// Factures de venda emeses: separar F1 pendents, R1 pendents (abonaments) i F1 emeses (per crear abonament al vol)
	allFactures, _ := s.ListFinFacturesVenda(ctx, "emesa", "", "", "")
	pendingFactures := []models.FinFacturaVenda{}
	pendingAbonaments := []models.FinFacturaVenda{}
	facturesByClient := map[string][]models.FinFacturaVenda{}
	emittedF1ByClient := map[string][]models.FinFacturaVenda{}
	for _, fv := range allFactures {
		if fv.TipusFactura == "R1" {
			if fv.EstatCobrament == "pendent" && fv.TotalFactura < -0.009 {
				pendingAbonaments = append(pendingAbonaments, fv)
			}
			continue
		}
		if fv.TotalFactura > 0.009 {
			emittedF1ByClient[fv.ClientID] = append(emittedF1ByClient[fv.ClientID], fv)
		}
		if (fv.EstatCobrament == "pendent" || fv.EstatCobrament == "parcial" || fv.EstatCobrament == "impagada") && fv.ImportPendent > 0.009 {
			pendingFactures = append(pendingFactures, fv)
			facturesByClient[fv.ClientID] = append(facturesByClient[fv.ClientID], fv)
		}
	}
	// Ordenar factures de cada client per data d'emissió ascendent (més antigues primer per repartiment 1-a-N)
	for cid := range facturesByClient {
		sort.Slice(facturesByClient[cid], func(i, j int) bool {
			return facturesByClient[cid][i].DataEmissio < facturesByClient[cid][j].DataEmissio
		})
	}

	proveidors, _ := s.ListFinProveidors(ctx)
	provByID := map[string]models.FinProveidor{}
	for _, p := range proveidors {
		provByID[p.ID] = p
	}
	allPendingCompres, _ := s.ListFinCompres(ctx, "pendent", "", "")
	pendingCompres := []models.FinCompra{}
	pendingNegativeCompres := []models.FinCompra{}
	for _, cp := range allPendingCompres {
		if cp.TotalPagar < -0.009 {
			pendingNegativeCompres = append(pendingNegativeCompres, cp)
		} else {
			pendingCompres = append(pendingCompres, cp)
		}
	}
	pendingDespeses, _ := s.ListFinDespeses(ctx, "pendent", "", "")

	// 3. Avaluar cada moviment
	for i := range allMovs {
		m := &allMovs[i]
		if m.Estat == "conciliat" {
			m.Semafor = "conciliat"
			out.Conciliats++
			continue
		}
		if m.Estat == "ignorat" {
			m.Semafor = "ignorat"
			out.Ignorats++
			continue
		}
		out.Pendents++

		obsRaw := strings.TrimSpace(m.Observacions)
		if obsRaw == "" {
			obsRaw = m.Concepte
		}
		obsNorm := normalizeBankText(obsRaw)

		// Comprovar àlies apresos per separat (client, proveïdor i despesa) per suportar abonaments en ambdues direccions
		var matchedClientAlias, matchedProvAlias, matchedDespesaAlias *models.FinConciliacioAlies
		for idxA := range aliesList {
			al := &aliesList[idxA]
			if al.PatroNormalitzat == "" {
				continue
			}
			if obsNorm == al.PatroNormalitzat || (len(al.PatroNormalitzat) >= 4 && strings.Contains(obsNorm, al.PatroNormalitzat)) {
				switch al.TipusDesti {
				case "client":
					if matchedClientAlias == nil {
						matchedClientAlias = al
					}
				case "proveidor":
					if matchedProvAlias == nil {
						matchedProvAlias = al
					}
				case "despesa":
					if matchedDespesaAlias == nil {
						matchedDespesaAlias = al
					}
				}
			}
		}

		cands := []models.FinCandidatConciliacio{}

		if m.Import > 0 {
			// --- ENTRADA (> 0): Factures de Venda, Clients/Atletes i Abonaments de Proveïdor ---
			clientScores := map[string]int{}
			clientReasons := map[string]string{}
			for _, cr := range clientRefs {
				sc := scoreNameInObservacions(obsNorm, cr.NomFiscal)
				if cr.UsuariNom != "" && cr.UsuariNom != cr.NomFiscal {
					if sc2 := scoreNameInObservacions(obsNorm, cr.UsuariNom); sc2 > sc {
						sc = sc2
					}
				}
				if sc > 0 {
					clientScores[cr.ClientID] = sc
					clientReasons[cr.ClientID] = "Nom d'atleta/client detectat"
				}
			}
			if matchedClientAlias != nil {
				aliasClientIDs := matchedClientAlias.ClientIDs
				if len(aliasClientIDs) == 0 && matchedClientAlias.ClientID != nil && *matchedClientAlias.ClientID != "" {
					aliasClientIDs = []string{*matchedClientAlias.ClientID}
				}
				for _, acid := range aliasClientIDs {
					if acid == "" {
						continue
					}
					clientScores[acid] = 100
					clientReasons[acid] = fmt.Sprintf("Àlies après («%s»)", matchedClientAlias.LabelOriginal)
				}
			}

			// Avaluar cada factura pendent
			for _, fv := range pendingFactures {
				cScore := clientScores[fv.ClientID]
				reasons := []string{}
				totalPts := 0

				if cScore >= 85 {
					totalPts += 55
					reasons = append(reasons, clientReasons[fv.ClientID])
				} else if cScore >= 55 {
					totalPts += 32
					reasons = append(reasons, "Coincidència parcial de nom")
				}

				// Coincidència d'import
				esParcial := false
				diff := math.Abs(m.Import - fv.ImportPendent)
				if diff <= 0.02 {
					totalPts += 35
					reasons = append(reasons, "Import pendent exacte")
				} else if m.Import < fv.ImportPendent-0.02 {
					esParcial = true
					if cScore >= 85 {
						totalPts += 18
						reasons = append(reasons, fmt.Sprintf("Cobrament parcial sobre %.2f €", fv.ImportPendent))
					}
				}

				// Coincidència de paraules clau del concepte / article (Zegama, Chamonix, Kenia, EO, Online...)
				artNom := ""
				if fv.ArticleNom != nil {
					artNom = *fv.ArticleNom
				}
				kwPts, kwHits := scoreConceptKeywords(obsNorm, fv.Concepte, artNom)
				if kwPts > 0 {
					totalPts += kwPts
					reasons = append(reasons, "Concepte: "+strings.Join(kwHits, ", "))
				}

				// Proximitat de dates (fins a 45 dies)
				if tMov, err1 := time.Parse("2006-01-02", m.DataValor); err1 == nil {
					if tFac, err2 := time.Parse("2006-01-02", fv.DataEmissio); err2 == nil {
						days := math.Abs(tMov.Sub(tFac).Hours() / 24.0)
						if days <= 45 {
							totalPts += 5
						}
					}
				}

				if totalPts >= 35 {
					if totalPts > 100 {
						totalPts = 100
					}
					numDoc := fv.ID[:8]
					if fv.NumeroComplet != nil && *fv.NumeroComplet != "" {
						numDoc = *fv.NumeroComplet
					}
					unID := fv.UnitatNegociID
					cands = append(cands, models.FinCandidatConciliacio{
						Tipus:          "factura_venda",
						DocumentID:     fv.ID,
						DocumentIDs:    []string{fv.ID},
						NumeroDocument: numDoc,
						TercerID:       fv.ClientID,
						TercerNom:      fv.ClientNom,
						Concepte:       fv.Concepte,
						DataDocument:   fv.DataEmissio,
						ImportTotal:    fv.TotalFactura,
						ImportPendent:  fv.ImportPendent,
						EsParcial:      esParcial,
						Score:          totalPts,
						MotiuMatch:     strings.Join(reasons, " · "),
						ArticleID:      fv.ArticleID,
						UnitatNegociID: &unID,
						EntrenadorID:   fv.EntrenadorID,
					})
				}
			}

			// Avaluar combinació 1-a-N per a un mateix client (qualsevol subconjunt exacte de factures pendents)
			for cid, cScore := range clientScores {
				if cScore < 85 {
					continue
				}
				fvs := facturesByClient[cid]
				if len(fvs) >= 2 {
					if subset := findMatchingInvoiceSubset(fvs, m.Import, 16); len(subset) >= 2 {
						docIDs := make([]string, 0, len(subset))
						nums := make([]string, 0, len(subset))
						accSum := 0.0
						for _, fv := range subset {
							docIDs = append(docIDs, fv.ID)
							nums = append(nums, fvDisplayNum(&fv))
							accSum = roundCurrency(accSum + fv.ImportPendent)
						}
						cands = append(cands, models.FinCandidatConciliacio{
							Tipus:          "factures_multiples",
							DocumentID:     docIDs[0],
							DocumentIDs:    docIDs,
							NumeroDocument: fmt.Sprintf("%d factures", len(docIDs)),
							TercerID:       cid,
							TercerNom:      subset[0].ClientNom,
							Concepte:       "Liquidació agrupada: " + strings.Join(nums, " + "),
							DataDocument:   subset[0].DataEmissio,
							ImportTotal:    accSum,
							ImportPendent:  accSum,
							EsParcial:      false,
							Score:          96,
							MotiuMatch:     fmt.Sprintf("%s · Suma exacta de %d factures pendents", clientReasons[cid], len(docIDs)),
						})
					}
				} else if len(fvs) == 0 && (matchedClientAlias == nil || len(matchedClientAlias.ClientIDs) <= 1) {
					// El client existeix (o té àlies individual), però no té cap factura emesa pendent! Ho oferim com a candidat Àmbar per crear la factura amb 1 clic
					cr := clientByID[cid]
					var sugArt, sugUN, sugCoach *string
					if matchedClientAlias != nil && matchedClientAlias.ClientID != nil && *matchedClientAlias.ClientID == cid {
						sugArt = matchedClientAlias.ArticleID
						sugUN = matchedClientAlias.UnitatNegociID
						sugCoach = matchedClientAlias.EntrenadorID
					}
					if sugCoach == nil {
						sugCoach = cr.EntrenadorID
					}
					cands = append(cands, models.FinCandidatConciliacio{
						Tipus:          "client_sense_factura",
						TercerID:       cid,
						TercerNom:      cr.NomFiscal,
						Concepte:       "Atleta identificat sense factura pendent — Crear factura al vol",
						ImportTotal:    m.Import,
						ImportPendent:  m.Import,
						Score:          70,
						MotiuMatch:     clientReasons[cid] + " · Cap factura pendent actualment",
						ArticleID:      sugArt,
						UnitatNegociID: sugUN,
						EntrenadorID:   sugCoach,
					})
				}
			}

			// Avaluar combinació 1-a-N multi-atleta mitjançant àlies après (ex. marit i muller, pare i fill)
			if matchedClientAlias != nil && len(matchedClientAlias.ClientIDs) >= 2 {
				groupFVs := []models.FinFacturaVenda{}
				for _, acid := range matchedClientAlias.ClientIDs {
					groupFVs = append(groupFVs, facturesByClient[acid]...)
				}
				sort.Slice(groupFVs, func(a, b int) bool {
					return groupFVs[a].DataEmissio < groupFVs[b].DataEmissio
				})
				if len(groupFVs) >= 2 {
					if subset := findMatchingInvoiceSubset(groupFVs, m.Import, 16); len(subset) >= 2 {
						docIDs := make([]string, 0, len(subset))
						nums := make([]string, 0, len(subset))
						seenNames := map[string]bool{}
						names := []string{}
						accSum := 0.0
						for _, fv := range subset {
							docIDs = append(docIDs, fv.ID)
							nums = append(nums, fvDisplayNum(&fv))
							accSum = roundCurrency(accSum + fv.ImportPendent)
							if !seenNames[fv.ClientNom] {
								seenNames[fv.ClientNom] = true
								names = append(names, fv.ClientNom)
							}
						}
						if len(names) >= 2 {
							cands = append(cands, models.FinCandidatConciliacio{
								Tipus:          "factures_multiples",
								DocumentID:     docIDs[0],
								DocumentIDs:    docIDs,
								NumeroDocument: fmt.Sprintf("%d factures", len(docIDs)),
								TercerID:       subset[0].ClientID,
								TercerNom:      strings.Join(names, " + "),
								Concepte:       "Liquidació agrupada: " + strings.Join(nums, " + "),
								DataDocument:   subset[0].DataEmissio,
								ImportTotal:    accSum,
								ImportPendent:  accSum,
								EsParcial:      false,
								Score:          98,
								MotiuMatch:     fmt.Sprintf("Àlies multi-atleta («%s») · Suma exacta de %d factures", matchedClientAlias.LabelOriginal, len(docIDs)),
							})
						}
					}
				}
			}

			// Avaluar combinació multi-atleta sense àlies quan 2..4 clients coincideixen clarament al moviment
			if matchedClientAlias == nil || len(matchedClientAlias.ClientIDs) < 2 {
				highClients := []string{}
				for cid, cScore := range clientScores {
					if cScore >= 85 && len(facturesByClient[cid]) > 0 {
						highClients = append(highClients, cid)
					}
				}
				if len(highClients) >= 2 && len(highClients) <= 4 {
					sort.Strings(highClients)
					groupFVs := []models.FinFacturaVenda{}
					for _, hcid := range highClients {
						groupFVs = append(groupFVs, facturesByClient[hcid]...)
					}
					sort.Slice(groupFVs, func(a, b int) bool {
						return groupFVs[a].DataEmissio < groupFVs[b].DataEmissio
					})
					if subset := findMatchingInvoiceSubset(groupFVs, m.Import, 16); len(subset) >= 2 {
						seenClientIDs := map[string]bool{}
						seenNames := map[string]bool{}
						names := []string{}
						docIDs := make([]string, 0, len(subset))
						nums := make([]string, 0, len(subset))
						accSum := 0.0
						for _, fv := range subset {
							seenClientIDs[fv.ClientID] = true
							docIDs = append(docIDs, fv.ID)
							nums = append(nums, fvDisplayNum(&fv))
							accSum = roundCurrency(accSum + fv.ImportPendent)
							if !seenNames[fv.ClientNom] {
								seenNames[fv.ClientNom] = true
								names = append(names, fv.ClientNom)
							}
						}
						if len(seenClientIDs) >= 2 {
							cands = append(cands, models.FinCandidatConciliacio{
								Tipus:          "factures_multiples",
								DocumentID:     docIDs[0],
								DocumentIDs:    docIDs,
								NumeroDocument: fmt.Sprintf("%d factures", len(docIDs)),
								TercerID:       subset[0].ClientID,
								TercerNom:      strings.Join(names, " + "),
								Concepte:       "Liquidació agrupada: " + strings.Join(nums, " + "),
								DataDocument:   subset[0].DataEmissio,
								ImportTotal:    accSum,
								ImportPendent:  accSum,
								EsParcial:      false,
								Score:          95,
								MotiuMatch:     fmt.Sprintf("Coincidència multi-atleta · Suma exacta de %d factures", len(docIDs)),
							})
						}
					}
				}
			}

			// Abonaments / devolucions de proveïdors (compres negatives pendents)
			for _, cp := range pendingNegativeCompres {
				totalPts := 0
				reasons := []string{}
				pScore := scoreNameInObservacions(obsNorm, cp.ProveidorNom)
				if matchedProvAlias != nil && matchedProvAlias.ProveidorID != nil && *matchedProvAlias.ProveidorID == cp.ProveidorID {
					pScore = 100
					reasons = append(reasons, fmt.Sprintf("Àlies après («%s»)", matchedProvAlias.LabelOriginal))
				} else if pScore >= 85 {
					reasons = append(reasons, "Proveïdor detectat")
				}
				if pScore >= 85 {
					totalPts += 55
				} else if pScore >= 55 {
					totalPts += 30
					reasons = append(reasons, "Coincidència parcial proveïdor")
				}
				if math.Abs(m.Import-math.Abs(cp.TotalPagar)) <= 0.05 {
					totalPts += 38
					reasons = append(reasons, "Import d'abonament exacte")
				}
				numNorm := normalizeBankText(cp.NumFacturaProveidor)
				if len(numNorm) >= 4 && strings.Contains(obsNorm, numNorm) {
					totalPts += 35
					reasons = append(reasons, "Núm. abonament detectat")
				}
				if totalPts >= 35 {
					if totalPts > 100 {
						totalPts = 100
					}
					cands = append(cands, models.FinCandidatConciliacio{
						Tipus:          "abonament_compra",
						DocumentID:     cp.ID,
						DocumentIDs:    []string{cp.ID},
						NumeroDocument: cp.NumFacturaProveidor,
						TercerID:       cp.ProveidorID,
						TercerNom:      cp.ProveidorNom,
						Concepte:       "Abonament proveïdor: " + cp.Concepte,
						DataDocument:   cp.DataEmissio,
						ImportTotal:    cp.TotalPagar,
						ImportPendent:  cp.TotalPagar,
						Score:          totalPts,
						MotiuMatch:     strings.Join(reasons, " · "),
						ArticleID:      cp.ArticleID,
						UnitatNegociID: cp.UnitatNegociID,
						EntrenadorID:   cp.EntrenadorID,
					})
				}
			}
		} else if m.Import < 0 {
			// --- SORTIDA (< 0): Compres, Despeses Operatives i Abonaments (R1) de Venda ---
			absImp := roundCurrency(math.Abs(m.Import))

			// 1. Factures de compra pendents
			for _, cp := range pendingCompres {
				totalPts := 0
				reasons := []string{}
				pScore := scoreNameInObservacions(obsNorm, cp.ProveidorNom)
				if matchedProvAlias != nil && matchedProvAlias.ProveidorID != nil && *matchedProvAlias.ProveidorID == cp.ProveidorID {
					pScore = 100
					reasons = append(reasons, fmt.Sprintf("Àlies après («%s»)", matchedProvAlias.LabelOriginal))
				} else if pScore >= 85 {
					reasons = append(reasons, "Proveïdor detectat")
				}
				if pScore >= 85 {
					totalPts += 55
				} else if pScore >= 55 {
					totalPts += 30
					reasons = append(reasons, "Coincidència parcial proveïdor")
				}

				if math.Abs(absImp-cp.TotalPagar) <= 0.05 {
					totalPts += 38
					reasons = append(reasons, "Import de compra exacte")
				}

				numNorm := normalizeBankText(cp.NumFacturaProveidor)
				if len(numNorm) >= 4 && strings.Contains(obsNorm, numNorm) {
					totalPts += 35
					reasons = append(reasons, "Núm. factura/expedient detectat")
				} else {
					artNom := ""
					if cp.ArticleNom != nil {
						artNom = *cp.ArticleNom
					}
					if kwPts, kwHits := scoreConceptKeywords(obsNorm, cp.Concepte, artNom); kwPts > 0 {
						totalPts += kwPts
						reasons = append(reasons, "Concepte: "+strings.Join(kwHits, ", "))
					}
				}

				if totalPts >= 35 {
					if totalPts > 100 {
						totalPts = 100
					}
					cands = append(cands, models.FinCandidatConciliacio{
						Tipus:          "compra",
						DocumentID:     cp.ID,
						DocumentIDs:    []string{cp.ID},
						NumeroDocument: cp.NumFacturaProveidor,
						TercerID:       cp.ProveidorID,
						TercerNom:      cp.ProveidorNom,
						Concepte:       cp.Concepte,
						DataDocument:   cp.DataEmissio,
						ImportTotal:    cp.TotalPagar,
						ImportPendent:  cp.TotalPagar,
						Score:          totalPts,
						MotiuMatch:     strings.Join(reasons, " · "),
						ArticleID:      cp.ArticleID,
						UnitatNegociID: cp.UnitatNegociID,
						EntrenadorID:   cp.EntrenadorID,
					})
				}
			}

			// 2. Despeses operatives pendents
			for _, dp := range pendingDespeses {
				totalPts := 0
				reasons := []string{}
				bScore := scoreNameInObservacions(obsNorm, dp.BeneficiariNom)
				if matchedDespesaAlias != nil && normalizeBankText(matchedDespesaAlias.BeneficiariNom) == normalizeBankText(dp.BeneficiariNom) {
					bScore = 100
					reasons = append(reasons, fmt.Sprintf("Àlies après («%s»)", matchedDespesaAlias.LabelOriginal))
				} else if bScore >= 85 {
					reasons = append(reasons, "Beneficiari detectat")
				}
				if bScore >= 85 {
					totalPts += 55
				}
				if math.Abs(absImp-dp.ImportTotal) <= 0.05 {
					totalPts += 38
					reasons = append(reasons, "Import exacte")
				}
				if kwPts, kwHits := scoreConceptKeywords(obsNorm, dp.Concepte, ""); kwPts > 0 {
					totalPts += kwPts
					reasons = append(reasons, "Concepte: "+strings.Join(kwHits, ", "))
				}

				if totalPts >= 35 {
					if totalPts > 100 {
						totalPts = 100
					}
					cands = append(cands, models.FinCandidatConciliacio{
						Tipus:          "despesa",
						DocumentID:     dp.ID,
						DocumentIDs:    []string{dp.ID},
						NumeroDocument: strings.ToUpper(dp.Categoria),
						TercerNom:      dp.BeneficiariNom,
						Concepte:       dp.Concepte,
						DataDocument:   dp.DataDevengo,
						ImportTotal:    dp.ImportTotal,
						ImportPendent:  dp.ImportTotal,
						Score:          totalPts,
						MotiuMatch:     strings.Join(reasons, " · "),
						Categoria:      dp.Categoria,
						UnitatNegociID: dp.UnitatNegociID,
						EntrenadorID:   dp.EntrenadorID,
					})
				}
			}

			// 3. Abonaments (R1) pendents de devolució a atletes/clients
			outClientScores := map[string]int{}
			outClientReasons := map[string]string{}
			for _, cr := range clientRefs {
				sc := scoreNameInObservacions(obsNorm, cr.NomFiscal)
				if cr.UsuariNom != "" && cr.UsuariNom != cr.NomFiscal {
					if sc2 := scoreNameInObservacions(obsNorm, cr.UsuariNom); sc2 > sc {
						sc = sc2
					}
				}
				if sc > 0 {
					outClientScores[cr.ClientID] = sc
					outClientReasons[cr.ClientID] = "Nom d'atleta/client detectat"
				}
			}
			if matchedClientAlias != nil {
				aliasClientIDs := matchedClientAlias.ClientIDs
				if len(aliasClientIDs) == 0 && matchedClientAlias.ClientID != nil && *matchedClientAlias.ClientID != "" {
					aliasClientIDs = []string{*matchedClientAlias.ClientID}
				}
				for _, acid := range aliasClientIDs {
					if acid == "" {
						continue
					}
					outClientScores[acid] = 100
					outClientReasons[acid] = fmt.Sprintf("Àlies après («%s»)", matchedClientAlias.LabelOriginal)
				}
			}

			matchedAnyPendingR1 := false
			for _, r1 := range pendingAbonaments {
				cScore := outClientScores[r1.ClientID]
				reasons := []string{}
				totalPts := 0

				if cScore >= 85 {
					totalPts += 55
					reasons = append(reasons, outClientReasons[r1.ClientID])
				} else if cScore >= 55 {
					totalPts += 32
					reasons = append(reasons, "Coincidència parcial de nom")
				}

				if math.Abs(absImp-math.Abs(r1.TotalFactura)) <= 0.05 {
					totalPts += 38
					reasons = append(reasons, "Import d'abonament exacte")
				}

				artNom := ""
				if r1.ArticleNom != nil {
					artNom = *r1.ArticleNom
				}
				if kwPts, kwHits := scoreConceptKeywords(obsNorm, r1.Concepte, artNom); kwPts > 0 {
					totalPts += kwPts
					reasons = append(reasons, "Concepte: "+strings.Join(kwHits, ", "))
				}

				if tMov, err1 := time.Parse("2006-01-02", m.DataValor); err1 == nil {
					if tFac, err2 := time.Parse("2006-01-02", r1.DataEmissio); err2 == nil {
						if math.Abs(tMov.Sub(tFac).Hours()/24.0) <= 45 {
							totalPts += 5
						}
					}
				}

				if totalPts >= 35 {
					if totalPts > 100 {
						totalPts = 100
					}
					matchedAnyPendingR1 = true
					unID := r1.UnitatNegociID
					cands = append(cands, models.FinCandidatConciliacio{
						Tipus:          "abonament_venda",
						DocumentID:     r1.ID,
						DocumentIDs:    []string{r1.ID},
						NumeroDocument: fvDisplayNum(&r1),
						TercerID:       r1.ClientID,
						TercerNom:      r1.ClientNom,
						Concepte:       r1.Concepte,
						DataDocument:   r1.DataEmissio,
						ImportTotal:    r1.TotalFactura,
						ImportPendent:  r1.ImportPendent,
						Score:          totalPts,
						MotiuMatch:     strings.Join(reasons, " · "),
						ArticleID:      r1.ArticleID,
						UnitatNegociID: &unID,
						EntrenadorID:   r1.EntrenadorID,
					})
				}
			}

			// 4. Si un atleta coincideix clarament però no té R1 pendent, suggerir crear abonament R1 des de la seva factura F1
			if !matchedAnyPendingR1 {
				for cid, cScore := range outClientScores {
					if cScore < 85 {
						continue
					}
					f1List := emittedF1ByClient[cid]
					var bestF1 *models.FinFacturaVenda
					for idxF := range f1List {
						f1 := &f1List[idxF]
						if f1.TotalFactura < absImp-0.02 {
							continue
						}
						if bestF1 == nil {
							bestF1 = f1
							continue
						}
						if math.Abs(f1.TotalFactura-absImp) <= 0.02 && math.Abs(bestF1.TotalFactura-absImp) > 0.02 {
							bestF1 = f1
						}
					}
					if bestF1 != nil {
						unID := bestF1.UnitatNegociID
						cands = append(cands, models.FinCandidatConciliacio{
							Tipus:          "plantilla_abonament",
							DocumentID:     bestF1.ID,
							DocumentIDs:    []string{bestF1.ID},
							NumeroDocument: fvDisplayNum(bestF1),
							TercerID:       bestF1.ClientID,
							TercerNom:      bestF1.ClientNom,
							Concepte:       "Atleta identificat sense abonament R1 pendent — Crear abonament al vol",
							DataDocument:   bestF1.DataEmissio,
							ImportTotal:    bestF1.TotalFactura,
							ImportPendent:  absImp,
							Score:          74,
							MotiuMatch:     outClientReasons[cid] + " · Factura origen disponible (" + fvDisplayNum(bestF1) + ")",
							ArticleID:      bestF1.ArticleID,
							UnitatNegociID: &unID,
							EntrenadorID:   bestF1.EntrenadorID,
						})
					}
				}
			}

			// 5. Si no hi ha compra/despesa/abonament pendent però un Àlies de proveïdor o despesa coincideix, preomplim plantilla de creació ràpida
			if len(cands) == 0 {
				if matchedProvAlias != nil && matchedProvAlias.ProveidorID != nil {
					if pr, ok := provByID[*matchedProvAlias.ProveidorID]; ok {
						cands = append(cands, models.FinCandidatConciliacio{
							Tipus:          "plantilla_proveidor",
							TercerID:       pr.ID,
							TercerNom:      pr.NomFiscal,
							Concepte:       "Proveïdor reconegut per àlies — Crear compra pagada al vol",
							ImportTotal:    absImp,
							ImportPendent:  absImp,
							Score:          75,
							MotiuMatch:     fmt.Sprintf("Àlies après («%s»)", matchedProvAlias.LabelOriginal),
							UnitatNegociID: matchedProvAlias.UnitatNegociID,
							EntrenadorID:   matchedProvAlias.EntrenadorID,
						})
					}
				} else if matchedDespesaAlias != nil {
					cands = append(cands, models.FinCandidatConciliacio{
						Tipus:          "plantilla_despesa",
						TercerNom:      matchedDespesaAlias.BeneficiariNom,
						Concepte:       "Despesa reconeguda per àlies — Registrar despesa pagada",
						ImportTotal:    absImp,
						ImportPendent:  absImp,
						Score:          75,
						MotiuMatch:     fmt.Sprintf("Àlies après («%s»)", matchedDespesaAlias.LabelOriginal),
						Categoria:      matchedDespesaAlias.CategoriaDespesa,
						UnitatNegociID: matchedDespesaAlias.UnitatNegociID,
						EntrenadorID:   matchedDespesaAlias.EntrenadorID,
					})
				}
			}
		}

		// Ordenar candidats per Score descendent
		sort.Slice(cands, func(a, b int) bool {
			if cands[a].Score != cands[b].Score {
				return cands[a].Score > cands[b].Score
			}
			return cands[a].DataDocument < cands[b].DataDocument
		})
		if len(cands) > 6 {
			cands = cands[:6]
		}
		m.Candidats = cands

		// Assignar Semàfor de Confiança
		if len(cands) > 0 {
			m.MillorScore = cands[0].Score
			top := cands[0]
			isDirectActionable := top.Tipus == "factura_venda" || top.Tipus == "factures_multiples" || top.Tipus == "compra" || top.Tipus == "despesa" || top.Tipus == "abonament_venda" || top.Tipus == "abonament_compra"
			uniqueClearWinner := len(cands) == 1 || (top.Score-cands[1].Score >= 12)
			if isDirectActionable && top.Score >= 85 && uniqueClearWinner {
				m.Semafor = "verd"
				out.Verds++
			} else if top.Score >= 40 {
				m.Semafor = "ambar"
				out.Ambars++
			} else {
				m.Semafor = "gris"
				out.Grisos++
			}
		} else {
			m.Semafor = "gris"
			out.Grisos++
		}
	}

	// 4. Aplicar filtres de visualització (mantenint els KPIs globals dalt)
	for _, m := range allMovs {
		if estatFilter != "" && estatFilter != "tots" {
			switch estatFilter {
			case "pendent":
				if m.Estat != "pendent" {
					continue
				}
			case "verd", "ambar", "gris":
				if m.Estat != "pendent" || m.Semafor != estatFilter {
					continue
				}
			case "conciliat", "ignorat":
				if m.Estat != estatFilter {
					continue
				}
			}
		}
		if tipusImport == "entrades" && m.Import <= 0 {
			continue
		}
		if tipusImport == "sortides" && m.Import >= 0 {
			continue
		}
		out.Moviments = append(out.Moviments, m)
	}

	return out, nil
}

// ============================================================
// 3. Execució de la Conciliació (1-a-1, 1-a-N, Crear al Vol i Àlies)
// ============================================================

func generateInitialRandomPassword() string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	return base64.URLEncoding.EncodeToString(b)[:12]
}

// findMatchingInvoiceSubset cerca el subconjunt més petit (2..min(len,6)) de factures pendents
// la suma de les quals coincideix amb targetAmount dins d'una tolerància de ±0,03 €.
func findMatchingInvoiceSubset(invoices []models.FinFacturaVenda, targetAmount float64, maxInvoices int) []models.FinFacturaVenda {
	if len(invoices) < 2 || targetAmount <= 0 {
		return nil
	}
	if maxInvoices <= 0 {
		maxInvoices = 16
	}
	cands := invoices
	if len(cands) > maxInvoices {
		cands = cands[:maxInvoices]
	}
	n := len(cands)
	targetCents := int64(math.Round(targetAmount * 100.0))
	cents := make([]int64, n)
	for i, inv := range cands {
		cents[i] = int64(math.Round(inv.ImportPendent * 100.0))
	}

	maxK := n
	if maxK > 6 {
		maxK = 6
	}

	var chosen []int
	var search func(start, remainingK int, acc int64) bool
	search = func(start, remainingK int, acc int64) bool {
		if remainingK == 0 {
			diff := acc - targetCents
			if diff < 0 {
				diff = -diff
			}
			return diff <= 3
		}
		if acc > targetCents+3 {
			return false
		}
		if start+remainingK > n {
			return false
		}
		for i := start; i <= n-remainingK; i++ {
			chosen = append(chosen, i)
			if search(i+1, remainingK-1, acc+cents[i]) {
				return true
			}
			chosen = chosen[:len(chosen)-1]
		}
		return false
	}

	for k := 2; k <= maxK; k++ {
		chosen = chosen[:0]
		if search(0, k, 0) {
			out := make([]models.FinFacturaVenda, len(chosen))
			for i, idx := range chosen {
				out[i] = cands[idx]
			}
			return out
		}
	}
	return nil
}

func dedupeNonEmptyStrings(in []string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(in))
	for _, s := range in {
		trimmed := strings.TrimSpace(s)
		if trimmed == "" || seen[trimmed] {
			continue
		}
		seen[trimmed] = true
		out = append(out, trimmed)
	}
	return out
}

func (s *PostgresStore) upsertConciliacioAlies(ctx context.Context, rawPattern string, tipusDesti string, clientIDs []string, proveidorID *string, beneficiariNom, categoria string, articleID, unitatID, entrenadorID *string) error {
	label := strings.TrimSpace(rawPattern)
	patroNorm := normalizeBankText(label)
	if len(patroNorm) < 3 {
		return nil
	}
	cleanClients := dedupeNonEmptyStrings(clientIDs)
	var firstClientID *string
	if len(cleanClients) > 0 {
		first := cleanClients[0]
		firstClientID = &first
	}

	var aliesID string
	err := s.pool.QueryRow(ctx, `
		INSERT INTO fin_conciliacio_alies (
			patro_normalitzat, label_original, tipus_desti,
			client_id, proveidor_id, beneficiari_nom, categoria_despesa,
			article_id, unitat_negoci_id, entrenador_id, updated_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
		ON CONFLICT (patro_normalitzat) DO UPDATE SET
			label_original = EXCLUDED.label_original,
			tipus_desti = EXCLUDED.tipus_desti,
			client_id = EXCLUDED.client_id,
			proveidor_id = EXCLUDED.proveidor_id,
			beneficiari_nom = EXCLUDED.beneficiari_nom,
			categoria_despesa = EXCLUDED.categoria_despesa,
			article_id = COALESCE(EXCLUDED.article_id, fin_conciliacio_alies.article_id),
			unitat_negoci_id = COALESCE(EXCLUDED.unitat_negoci_id, fin_conciliacio_alies.unitat_negoci_id),
			entrenador_id = COALESCE(EXCLUDED.entrenador_id, fin_conciliacio_alies.entrenador_id),
			updated_at = now()
		RETURNING id::text
	`, patroNorm, label, tipusDesti,
		nullableUUID(firstClientID), nullableUUID(proveidorID), beneficiariNom, categoria,
		nullableUUID(articleID), nullableUUID(unitatID), nullableUUID(entrenadorID),
	).Scan(&aliesID)
	if err != nil {
		return err
	}

	_, _ = s.pool.Exec(ctx, `DELETE FROM fin_conciliacio_alies_clients WHERE alies_id = $1`, aliesID)
	if tipusDesti == "client" && len(cleanClients) > 0 {
		for idx, cid := range cleanClients {
			_, _ = s.pool.Exec(ctx, `
				INSERT INTO fin_conciliacio_alies_clients (alies_id, client_id, ordre)
				VALUES ($1, $2, $3)
				ON CONFLICT DO NOTHING
			`, aliesID, cid, idx)
		}
	}
	return nil
}

func (s *PostgresStore) getMovimentBancariByID(ctx context.Context, id string) (*models.FinMovimentBancari, error) {
	var m models.FinMovimentBancari
	err := s.pool.QueryRow(ctx, `
		SELECT id, remesa, TO_CHAR(data_proces, 'YYYY-MM-DD'), TO_CHAR(data_valor, 'YYYY-MM-DD'),
		       codi, concepte, observacions, oficina, import::float8,
		       ordre_importacio, estat, tipus_conciliacio, resum_conciliacio,
		       detall_conciliacio, conciliat_at, created_at
		FROM fin_moviments_bancaris
		WHERE id = $1
	`, id).Scan(
		&m.ID, &m.Remesa, &m.DataProces, &m.DataValor,
		&m.Codi, &m.Concepte, &m.Observacions, &m.Oficina, &m.Import,
		&m.OrdreImportacio, &m.Estat, &m.TipusConciliacio, &m.ResumConciliacio,
		&m.DetallConciliacio, &m.ConciliatAt, &m.CreatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("moviment bancari no trobat: %w", err)
	}
	m.Semafor = m.Estat
	return &m, nil
}

func (s *PostgresStore) ConciliarFinMovimentBancari(ctx context.Context, movimentID string, req models.ConciliarMovimentBancariRequest, userID *string) (*models.FinMovimentBancari, *CreatedAthleteCredentials, error) {
	var (
		outMov   *models.FinMovimentBancari
		outCreds *CreatedAthleteCredentials
	)
	err := s.withAdvisoryLock(ctx, "conciliar_mov:"+movimentID, func(lockCtx context.Context) error {
		var errInner error
		outMov, outCreds, errInner = s.conciliarFinMovimentBancariLocked(lockCtx, movimentID, req, userID)
		return errInner
	})
	return outMov, outCreds, err
}

func (s *PostgresStore) conciliarFinMovimentBancariLocked(ctx context.Context, movimentID string, req models.ConciliarMovimentBancariRequest, userID *string) (*models.FinMovimentBancari, *CreatedAthleteCredentials, error) {
	mov, err := s.getMovimentBancariByID(ctx, movimentID)
	if err != nil {
		return nil, nil, err
	}
	if mov.Estat == "conciliat" {
		return nil, nil, fmt.Errorf("aquest moviment bancari ja està conciliat (desfés-lo primer si vols canviar-ne la destinació)")
	}

	var creds *CreatedAthleteCredentials
	notesBase := strings.TrimSpace(req.Notes)
	if notesBase == "" {
		obs := strings.TrimSpace(mov.Observacions)
		if obs == "" {
			obs = mov.Concepte
		}
		notesBase = fmt.Sprintf("BBVA (%s): %s", mov.DataValor, obs)
	}

	patroAlies := strings.TrimSpace(req.PatroAlies)
	if patroAlies == "" {
		patroAlies = strings.TrimSpace(mov.Observacions)
	}

	var tipusConc, resumConc string
	detallMap := map[string]any{}

	switch req.Mode {
	case "factures_venda":
		if mov.Import <= 0 {
			return nil, nil, fmt.Errorf("només es poden conciliar factures de venda amb moviments bancaris positius")
		}
		// Construir llista d'imputacions (explícita o repartida seqüencialment entre FacturaIDs)
		type allocItem struct {
			fv     *models.FinFacturaVenda
			amount float64
		}
		allocs := []allocItem{}

		if len(req.Imputacions) > 0 {
			sumImp := 0.0
			for _, imp := range req.Imputacions {
				if imp.Import <= 0 {
					continue
				}
				fv, errF := s.GetFinFacturaVendaByID(ctx, imp.FacturaID)
				if errF != nil {
					return nil, nil, fmt.Errorf("factura no trobada (%s): %w", imp.FacturaID, errF)
				}
				if fv.EstatDocument != "emesa" {
					return nil, nil, fmt.Errorf("la factura seleccionada encara és un esborrany; emet-la abans de conciliar")
				}
				amt := roundCurrency(imp.Import)
				if amt > fv.ImportPendent+0.03 {
					return nil, nil, fmt.Errorf("l'import assignat (%.2f €) supera el saldo pendent de la factura %s (%.2f €)", amt, fvDisplayNum(fv), fv.ImportPendent)
				}
				if amt > fv.ImportPendent {
					amt = fv.ImportPendent
				}
				sumImp = roundCurrency(sumImp + amt)
				allocs = append(allocs, allocItem{fv: fv, amount: amt})
			}
			if math.Abs(sumImp-mov.Import) > 0.05 {
				return nil, nil, fmt.Errorf("la suma d'imputacions (%.2f €) no quadra amb l'import del moviment bancari (%.2f €)", sumImp, mov.Import)
			}
		} else {
			if len(req.FacturaIDs) == 0 {
				return nil, nil, fmt.Errorf("cal seleccionar almenys una factura de venda per conciliar")
			}
			remaining := roundCurrency(mov.Import)
			totalAvailable := 0.0
			for _, fid := range req.FacturaIDs {
				fv, errF := s.GetFinFacturaVendaByID(ctx, fid)
				if errF != nil {
					return nil, nil, fmt.Errorf("factura no trobada: %w", errF)
				}
				if fv.EstatDocument != "emesa" {
					return nil, nil, fmt.Errorf("la factura %s és un esborrany; només es poden conciliar factures emeses", fvDisplayNum(fv))
				}
				if fv.ImportPendent <= 0.009 {
					continue
				}
				totalAvailable = roundCurrency(totalAvailable + fv.ImportPendent)
				if remaining <= 0.009 {
					break
				}
				take := remaining
				if take > fv.ImportPendent {
					take = fv.ImportPendent
				}
				take = roundCurrency(take)
				allocs = append(allocs, allocItem{fv: fv, amount: take})
				remaining = roundCurrency(remaining - take)
			}
			if len(allocs) == 0 {
				return nil, nil, fmt.Errorf("les factures seleccionades ja no tenen saldo pendent de cobrament")
			}
			if remaining > 0.05 {
				return nil, nil, fmt.Errorf("l'import rebut (%.2f €) supera el saldo pendent total de les factures seleccionades (%.2f €). Selecciona més factures pendents o crea una factura nova", mov.Import, totalAvailable)
			}
		}

		cobramentIDs := []string{}
		facturaIDs := []string{}
		labels := []string{}
		aliasClientIDs := []string{}
		var firstArtID, firstUnitID, firstCoachID *string

		for _, al := range allocs {
			if al.fv.EstatCobrament == "impagada" {
				_, _ = s.pool.Exec(ctx, `UPDATE fin_factures_venda SET estat_cobrament = 'parcial', data_impagament = NULL WHERE id = $1`, al.fv.ID)
			}
			var cobID string
			errIns := s.pool.QueryRow(ctx, `
				INSERT INTO fin_factures_cobraments (factura_id, data_cobrament, import, metode_pagament, notes, created_by, moviment_bancari_id)
				VALUES ($1, $2::date, $3, 'transferencia', $4, $5, $6)
				RETURNING id
			`, al.fv.ID, mov.DataValor, al.amount, notesBase, nullableUUID(userID), mov.ID).Scan(&cobID)
			if errIns != nil {
				return nil, nil, fmt.Errorf("error registrant cobrament a la factura %s: %w", fvDisplayNum(al.fv), errIns)
			}
			updatedFV, errRec := s.recalcFacturaCobrament(ctx, al.fv.ID)
			if errRec != nil {
				return nil, nil, errRec
			}
			cobramentIDs = append(cobramentIDs, cobID)
			facturaIDs = append(facturaIDs, al.fv.ID)
			aliasClientIDs = append(aliasClientIDs, al.fv.ClientID)
			estatTag := "Pagada"
			if updatedFV.EstatCobrament == "parcial" {
				estatTag = fmt.Sprintf("Parcial %.2f€", al.amount)
			}
			labels = append(labels, fmt.Sprintf("%s (%s · %s)", fvDisplayNum(updatedFV), updatedFV.ClientNom, estatTag))

			if firstArtID == nil {
				firstArtID = al.fv.ArticleID
				u := al.fv.UnitatNegociID
				firstUnitID = &u
				firstCoachID = al.fv.EntrenadorID
			}
		}

		if len(allocs) == 1 {
			tipusConc = "factura_venda"
		} else {
			tipusConc = "factures_multiples"
		}
		resumConc = strings.Join(labels, " + ")
		detallMap["factura_ids"] = facturaIDs
		detallMap["cobrament_ids"] = cobramentIDs

		if req.GuardarAlies && len(aliasClientIDs) > 0 {
			_ = s.upsertConciliacioAlies(ctx, patroAlies, "client", aliasClientIDs, nil, "", "", firstArtID, firstUnitID, firstCoachID)
		}

	case "abonament_venda":
		if mov.Import >= 0 {
			return nil, nil, fmt.Errorf("només es poden conciliar abonaments de venda (R1) amb moviments negatius")
		}
		abID := strings.TrimSpace(req.AbonamentID)
		if abID == "" && len(req.FacturaIDs) > 0 {
			abID = strings.TrimSpace(req.FacturaIDs[0])
		}
		if abID == "" {
			return nil, nil, fmt.Errorf("cal seleccionar un abonament (R1) pendent per conciliar")
		}
		r1, errR1 := s.GetFinFacturaVendaByID(ctx, abID)
		if errR1 != nil {
			return nil, nil, fmt.Errorf("abonament no trobat: %w", errR1)
		}
		if r1.TipusFactura != "R1" {
			return nil, nil, fmt.Errorf("el document seleccionat no és un abonament rectificatiu (R1)")
		}
		if r1.EstatDocument != "emesa" {
			return nil, nil, fmt.Errorf("l'abonament seleccionat encara és un esborrany; emet-lo abans de conciliar")
		}
		if r1.EstatCobrament != "pendent" {
			return nil, nil, fmt.Errorf("aquest abonament ja no està pendent de devolució (%s)", r1.EstatCobrament)
		}
		absImp := roundCurrency(math.Abs(mov.Import))
		if math.Abs(absImp-math.Abs(r1.TotalFactura)) > 0.05 {
			return nil, nil, fmt.Errorf("l'import del moviment bancari (%.2f €) no quadra amb el total de l'abonament (%.2f €)", absImp, math.Abs(r1.TotalFactura))
		}
		if _, errUpd := s.pool.Exec(ctx, `
			UPDATE fin_factures_venda
			SET estat_cobrament = 'pagada',
			    data_conciliacio = $1::date,
			    import_cobrat = total_factura,
			    import_pendent = 0,
			    notes_tresoreria = CASE WHEN notes_tresoreria = '' THEN $2 ELSE notes_tresoreria || E'\n' || $2 END,
			    updated_at = now()
			WHERE id = $3
		`, mov.DataValor, notesBase, r1.ID); errUpd != nil {
			return nil, nil, fmt.Errorf("error conciliant l'abonament %s: %w", fvDisplayNum(r1), errUpd)
		}
		tipusConc = "abonament_venda"
		resumConc = fmt.Sprintf("Abonament %s (%s)", fvDisplayNum(r1), r1.ClientNom)
		detallMap["abonament_id"] = r1.ID

		if req.GuardarAlies {
			unID := r1.UnitatNegociID
			_ = s.upsertConciliacioAlies(ctx, patroAlies, "client", []string{r1.ClientID}, nil, "", "", r1.ArticleID, &unID, r1.EntrenadorID)
		}

	case "crear_abonament":
		if mov.Import >= 0 {
			return nil, nil, fmt.Errorf("només es poden crear abonaments de venda (R1) des de sortides negatives")
		}
		origID := strings.TrimSpace(req.FacturaOrigenID)
		if origID == "" {
			return nil, nil, fmt.Errorf("cal seleccionar la factura original (F1) a abonar")
		}
		orig, errOrig := s.GetFinFacturaVendaByID(ctx, origID)
		if errOrig != nil {
			return nil, nil, fmt.Errorf("factura original no trobada: %w", errOrig)
		}
		if orig.EstatDocument != "emesa" || orig.TipusFactura != "F1" {
			return nil, nil, fmt.Errorf("només es pot crear un abonament sobre una factura ordinària (F1) emesa")
		}
		absImp := roundCurrency(math.Abs(mov.Import))
		if absImp > orig.TotalFactura+0.02 {
			return nil, nil, fmt.Errorf("l'import retornat al banc (%.2f €) supera el total de la factura %s (%.2f €)", absImp, fvDisplayNum(orig), orig.TotalFactura)
		}
		motiu := strings.TrimSpace(req.MotiuRectificacio)
		if motiu == "" {
			obs := strings.TrimSpace(mov.Observacions)
			if obs == "" {
				obs = mov.Concepte
			}
			motiu = fmt.Sprintf("Devolució bancària BBVA (%s): %s", mov.DataValor, obs)
		}

		r1, errCreate := s.CrearAbonamentFacturaVenda(ctx, orig.ID, models.CrearAbonamentRequest{
			SerieRectificativaID: req.SerieID,
			MotiuRectificacio:    motiu,
			TotalAbonarPositiu:   &absImp,
			DataEmissio:          mov.DataValor,
			EmetreDirecte:        true,
		})
		if errCreate != nil {
			return nil, nil, fmt.Errorf("error creant i emetent l'abonament rectificatiu: %w", errCreate)
		}
		if _, errUpd := s.pool.Exec(ctx, `
			UPDATE fin_factures_venda
			SET estat_cobrament = 'pagada',
			    data_conciliacio = $1::date,
			    import_cobrat = total_factura,
			    import_pendent = 0,
			    notes_tresoreria = $2,
			    updated_at = now()
			WHERE id = $3
		`, mov.DataValor, notesBase, r1.ID); errUpd != nil {
			return nil, nil, fmt.Errorf("error marcant l'abonament com a conciliat: %w", errUpd)
		}

		tipusConc = "crear_abonament"
		resumConc = fmt.Sprintf("Nou Abonament %s (%s · s/ %s)", fvDisplayNum(r1), r1.ClientNom, fvDisplayNum(orig))
		detallMap["abonament_id"] = r1.ID
		detallMap["factura_origen_id"] = orig.ID
		detallMap["creada_al_vol"] = true

		if req.GuardarAlies {
			unID := orig.UnitatNegociID
			_ = s.upsertConciliacioAlies(ctx, patroAlies, "client", []string{orig.ClientID}, nil, "", "", orig.ArticleID, &unID, orig.EntrenadorID)
		}

	case "crear_venda":
		if mov.Import <= 0 {
			return nil, nil, fmt.Errorf("només es poden crear factures de venda des d'entrades positives")
		}
		if req.ArticleID == nil || strings.TrimSpace(*req.ArticleID) == "" {
			return nil, nil, fmt.Errorf("cal seleccionar un Article per emetre la nova factura de venda")
		}

		// 1. Obtenir o crear de cop l'Atleta + Usuari + Client Fiscal (amb email obligatori!)
		clientID := strings.TrimSpace(req.ClientID)
		coachID := nullableUUID(req.EntrenadorID)

		if req.CrearNouAtleta {
			email := strings.ToLower(strings.TrimSpace(req.NouAtletaEmail))
			if email == "" || !strings.Contains(email, "@") {
				return nil, nil, fmt.Errorf("l'email és obligatori i ha de ser vàlid per donar d'alta el nou atleta i client")
			}
			rawNom := strings.TrimSpace(req.NouAtletaNom)
			rawCognoms := strings.TrimSpace(req.NouAtletaCognoms)
			if rawNom == "" {
				return nil, nil, fmt.Errorf("el nom de l'atleta és obligatori")
			}
			if coachID == nil || *coachID == "" {
				return nil, nil, fmt.Errorf("cal seleccionar l'entrenador assignat per donar d'alta el nou atleta")
			}
			// Si han escrit el nom complet en un sol camp i cognoms buit, separem nom i cognoms netament
			nom := rawNom
			cognoms := rawCognoms
			if cognoms == "" {
				parts := strings.Fields(rawNom)
				if len(parts) > 1 {
					nom = parts[0]
					cognoms = strings.Join(parts[1:], " ")
				}
			}
			nomFiscalComplet := strings.TrimSpace(nom + " " + cognoms)

			// Verificar que l'email no estigui duplicat a usuaris
			if existingUser, errU := s.GetUsuariByEmail(ctx, email); errU == nil && existingUser != nil {
				return nil, nil, fmt.Errorf("l'email '%s' ja està registrat al sistema (%s %s); desmarca 'Nou atleta' i selecciona'l al desplegable", email, existingUser.Nom, existingUser.Cognoms)
			}

			plainPass := generateInitialRandomPassword()
			hashedPass, errH := bcrypt.GenerateFromPassword([]byte(plainPass), bcrypt.DefaultCost)
			if errH != nil {
				return nil, nil, fmt.Errorf("error generant credencials d'atleta: %w", errH)
			}

			newUser, errCU := s.CreateUsuari(ctx, nom, cognoms, email, string(hashedPass), "atleta", "ca")
			if errCU != nil {
				return nil, nil, fmt.Errorf("error creant l'usuari de l'atleta: %w", errCU)
			}
			if _, errCA := s.CreateAtleta(ctx, newUser.ID, *coachID); errCA != nil {
				return nil, nil, fmt.Errorf("error creant la fitxa esportiva de l'atleta: %w", errCA)
			}

			finClient, errFC := s.UpsertFinClientByUsuariID(ctx, newUser.ID, models.UpsertFinClientRequest{
				UsuariID:      &newUser.ID,
				NomFiscal:     nomFiscalComplet,
				TipusIDFiscal: "NIF",
				NifCif:        strings.TrimSpace(req.NouAtletaNif),
				Email:         email,
				Actiu:         true,
			})
			if errFC != nil {
				return nil, nil, fmt.Errorf("error creant la fitxa de client fiscal: %w", errFC)
			}
			clientID = finClient.ID
			creds = &CreatedAthleteCredentials{
				Email:        email,
				Nom:          nomFiscalComplet,
				PlainPass:    plainPass,
				EntrenadorID: *coachID,
			}
			detallMap["atleta_usuari_creat_id"] = newUser.ID
		}

		if clientID == "" {
			return nil, nil, fmt.Errorf("cal seleccionar un client/atleta o marcar l'alta d'un nou atleta")
		}

		// Si l'entrenador no ve especificat, heretem l'entrenador de l'atleta associat al client
		if coachID == nil {
			var foundCoach string
			if errCoach := s.pool.QueryRow(ctx, `
				SELECT atl.entrenador_id::text
				FROM fin_clients fc
				JOIN atletes atl ON atl.usuari_id = fc.usuari_id
				WHERE fc.id = $1
			`, clientID).Scan(&foundCoach); errCoach == nil && foundCoach != "" {
				coachID = &foundCoach
			}
		}

		// 2. Carregar dades de l'Article seleccionat
		var artNom, artUnitID, artExempcio string
		var artPvp, artIva, artIrpf float64
		errArt := s.pool.QueryRow(ctx, `
			SELECT nom, unitat_negoci_id::text, preu_final::float8, iva_percentatge::float8, irpf_percentatge::float8, causa_exempcio
			FROM fin_articles WHERE id = $1
		`, *req.ArticleID).Scan(&artNom, &artUnitID, &artPvp, &artIva, &artIrpf, &artExempcio)
		if errArt != nil {
			return nil, nil, fmt.Errorf("article seleccionat no trobat: %w", errArt)
		}

		unitID := artUnitID
		if req.UnitatNegociID != nil && *req.UnitatNegociID != "" {
			unitID = *req.UnitatNegociID
		}
		concepte := strings.TrimSpace(req.Concepte)
		if concepte == "" {
			concepte = artNom
		}

		totalFacturaPvp := mov.Import
		if req.ModalitatImportVenda == "pvp_article_parcial" {
			if req.TotalPvpFactura != nil && *req.TotalPvpFactura > 0 {
				totalFacturaPvp = roundCurrency(*req.TotalPvpFactura)
			} else if artPvp > 0 {
				totalFacturaPvp = roundCurrency(artPvp)
			}
			if totalFacturaPvp < mov.Import-0.01 {
				return nil, nil, fmt.Errorf("el total de la factura (%.2f €) no pot ser inferior a l'import ja cobrat al banc (%.2f €)", totalFacturaPvp, mov.Import)
			}
		}

		createdFV, errFV := s.CreateFinFacturaVenda(ctx, models.UpsertFinFacturaVendaRequest{
			SerieID:         req.SerieID,
			ClientID:        clientID,
			UnitatNegociID:  unitID,
			EntrenadorID:    coachID,
			ArticleID:       req.ArticleID,
			Concepte:        concepte,
			TotalPvp:        &totalFacturaPvp,
			IvaPercentatge:  artIva,
			CausaExempcio:   artExempcio,
			IrpfPercentatge: artIrpf,
			DataEmissio:     mov.DataValor,
			DataVenciment:   mov.DataValor,
			PeriodeInici:    mov.DataValor,
			PeriodeFi:       mov.DataValor,
			NotesTresoreria: notesBase,
			EmetreDirecte:   true,
		})
		if errFV != nil {
			return nil, nil, fmt.Errorf("error creant i emetent la factura de venda: %w", errFV)
		}

		var cobID string
		errCob := s.pool.QueryRow(ctx, `
			INSERT INTO fin_factures_cobraments (factura_id, data_cobrament, import, metode_pagament, notes, created_by, moviment_bancari_id)
			VALUES ($1, $2::date, $3, 'transferencia', $4, $5, $6)
			RETURNING id
		`, createdFV.ID, mov.DataValor, mov.Import, notesBase, nullableUUID(userID), mov.ID).Scan(&cobID)
		if errCob != nil {
			return nil, nil, fmt.Errorf("error registrant el cobrament de la factura creada: %w", errCob)
		}
		updatedFV, errRec := s.recalcFacturaCobrament(ctx, createdFV.ID)
		if errRec != nil {
			return nil, nil, errRec
		}

		tipusConc = "crear_venda"
		estatTag := "Pagada 100%"
		if updatedFV.EstatCobrament == "parcial" {
			estatTag = fmt.Sprintf("Parcial %.2f€ / %.2f€", mov.Import, updatedFV.TotalFactura)
		}
		resumConc = fmt.Sprintf("Nova %s (%s · %s)", fvDisplayNum(updatedFV), updatedFV.ClientNom, estatTag)
		detallMap["factura_ids"] = []string{createdFV.ID}
		detallMap["cobrament_ids"] = []string{cobID}
		detallMap["creada_al_vol"] = true

		if req.GuardarAlies {
			_ = s.upsertConciliacioAlies(ctx, patroAlies, "client", []string{clientID}, nil, "", "", req.ArticleID, &unitID, coachID)
		}

	case "abonament_compra":
		if mov.Import <= 0 {
			return nil, nil, fmt.Errorf("només es poden conciliar abonaments de proveïdor amb entrades positives")
		}
		if strings.TrimSpace(req.CompraID) == "" {
			return nil, nil, fmt.Errorf("cal seleccionar un abonament de proveïdor per conciliar")
		}
		var provID, provNom, numFac string
		var totalPagar float64
		var unitID, coachID *string
		errQ := s.pool.QueryRow(ctx, `
			SELECT c.proveidor_id::text, p.nom_fiscal, c.num_factura_proveidor, c.total_pagar::float8, c.unitat_negoci_id::text, c.entrenador_id::text
			FROM fin_compres c
			JOIN fin_proveidors p ON p.id = c.proveidor_id
			WHERE c.id = $1
		`, req.CompraID).Scan(&provID, &provNom, &numFac, &totalPagar, &unitID, &coachID)
		if errQ != nil {
			return nil, nil, fmt.Errorf("abonament de proveïdor no trobat: %w", errQ)
		}
		if totalPagar >= 0 {
			return nil, nil, fmt.Errorf("el document seleccionat no és un abonament negatiu de proveïdor")
		}
		if errC := s.ConciliarFinCompra(ctx, req.CompraID, models.ConciliarDocumentRequest{
			DataConciliacio: mov.DataValor,
			Notes:           notesBase,
		}); errC != nil {
			return nil, nil, errC
		}
		tipusConc = "abonament_compra"
		resumConc = fmt.Sprintf("Abonament Proveïdor %s (%s)", numFac, provNom)
		detallMap["compra_id"] = req.CompraID

		if req.GuardarAlies {
			_ = s.upsertConciliacioAlies(ctx, patroAlies, "proveidor", nil, &provID, "", "", nil, unitID, coachID)
		}

	case "crear_abonament_compra":
		if mov.Import <= 0 {
			return nil, nil, fmt.Errorf("només es poden crear abonaments de proveïdor des d'entrades positives")
		}
		negImp := -roundCurrency(mov.Import)
		provID := strings.TrimSpace(req.ProveidorID)
		ivaPct := 21.0
		if req.IvaPercentatge != nil {
			ivaPct = *req.IvaPercentatge
		}
		irpfPct := 0.0
		if req.IrpfPercentatge != nil {
			irpfPct = *req.IrpfPercentatge
		}
		if req.CrearNouProveidor {
			nomProv := strings.TrimSpace(req.NouProveidorNom)
			if nomProv == "" {
				return nil, nil, fmt.Errorf("cal indicar el nom fiscal del nou proveïdor")
			}
			createdProv, errP := s.CreateFinProveidor(ctx, models.UpsertFinProveidorRequest{
				NomFiscal:             nomProv,
				NifCif:                strings.TrimSpace(req.NouProveidorNif),
				Pais:                  "ES",
				IvaDefecte:            ivaPct,
				IrpfDefecte:           irpfPct,
				UnitatNegociDefecteID: req.UnitatNegociID,
				EntrenadorDefecteID:   req.EntrenadorID,
				Actiu:                 true,
			})
			if errP != nil {
				return nil, nil, fmt.Errorf("error creant el proveïdor: %w", errP)
			}
			provID = createdProv.ID
			detallMap["proveidor_creat_id"] = provID
		}
		if provID == "" {
			return nil, nil, fmt.Errorf("cal seleccionar un proveïdor o crear-ne un de nou")
		}
		numFac := strings.TrimSpace(req.NumFacturaProveidor)
		if numFac == "" {
			numFac = "AB-BBVA-" + strings.ReplaceAll(mov.DataValor, "-", "")
		}
		concepte := strings.TrimSpace(req.Concepte)
		if concepte == "" {
			concepte = strings.TrimSpace(mov.Observacions)
			if concepte == "" {
				concepte = "Abonament de proveïdor conciliat BBVA"
			}
		}
		dataConc := mov.DataValor
		createdCompra, errCC := s.CreateFinCompra(ctx, models.UpsertFinCompraRequest{
			ProveidorID:         provID,
			NumFacturaProveidor: numFac,
			UnitatNegociID:      req.UnitatNegociID,
			EntrenadorID:        req.EntrenadorID,
			ArticleID:           req.ArticleID,
			Concepte:            concepte,
			PreuAmbIva:          &negImp,
			IvaPercentatge:      ivaPct,
			IrpfPercentatge:     irpfPct,
			DataEmissio:         mov.DataValor,
			DataVenciment:       mov.DataValor,
			PeriodeInici:        mov.DataValor,
			PeriodeFi:           mov.DataValor,
			EstatPagament:       "pagada",
			DataConciliacio:     &dataConc,
			Notes:               notesBase,
		})
		if errCC != nil {
			return nil, nil, fmt.Errorf("error creant l'abonament de proveïdor: %w", errCC)
		}
		tipusConc = "crear_abonament_compra"
		resumConc = fmt.Sprintf("Nou Abonament Proveïdor %s (%s)", createdCompra.NumFacturaProveidor, createdCompra.ProveidorNom)
		detallMap["compra_id"] = createdCompra.ID
		detallMap["creada_al_vol"] = true

		if req.GuardarAlies {
			_ = s.upsertConciliacioAlies(ctx, patroAlies, "proveidor", nil, &provID, "", "", req.ArticleID, req.UnitatNegociID, req.EntrenadorID)
		}

	case "compra":
		if mov.Import >= 0 {
			return nil, nil, fmt.Errorf("només es poden conciliar compres amb sortides negatives")
		}
		if strings.TrimSpace(req.CompraID) == "" {
			return nil, nil, fmt.Errorf("cal seleccionar una factura de compra per conciliar")
		}
		var provID, provNom, numFac string
		var unitID, coachID *string
		errQ := s.pool.QueryRow(ctx, `
			SELECT c.proveidor_id::text, p.nom_fiscal, c.num_factura_proveidor, c.unitat_negoci_id::text, c.entrenador_id::text
			FROM fin_compres c
			JOIN fin_proveidors p ON p.id = c.proveidor_id
			WHERE c.id = $1
		`, req.CompraID).Scan(&provID, &provNom, &numFac, &unitID, &coachID)
		if errQ != nil {
			return nil, nil, fmt.Errorf("factura de compra no trobada: %w", errQ)
		}
		if errC := s.ConciliarFinCompra(ctx, req.CompraID, models.ConciliarDocumentRequest{
			DataConciliacio: mov.DataValor,
			Notes:           notesBase,
		}); errC != nil {
			return nil, nil, errC
		}
		tipusConc = "compra"
		resumConc = fmt.Sprintf("Compra %s (%s)", numFac, provNom)
		detallMap["compra_id"] = req.CompraID

		if req.GuardarAlies {
			_ = s.upsertConciliacioAlies(ctx, patroAlies, "proveidor", nil, &provID, "", "", nil, unitID, coachID)
		}

	case "crear_compra":
		if mov.Import >= 0 {
			return nil, nil, fmt.Errorf("només es poden crear compres des de sortides negatives")
		}
		absImp := roundCurrency(math.Abs(mov.Import))
		provID := strings.TrimSpace(req.ProveidorID)
		ivaPct := 21.0
		if req.IvaPercentatge != nil {
			ivaPct = *req.IvaPercentatge
		}
		irpfPct := 0.0
		if req.IrpfPercentatge != nil {
			irpfPct = *req.IrpfPercentatge
		}

		if req.CrearNouProveidor {
			nomProv := strings.TrimSpace(req.NouProveidorNom)
			if nomProv == "" {
				return nil, nil, fmt.Errorf("cal indicar el nom fiscal del nou proveïdor")
			}
			createdProv, errP := s.CreateFinProveidor(ctx, models.UpsertFinProveidorRequest{
				NomFiscal:             nomProv,
				NifCif:                strings.TrimSpace(req.NouProveidorNif),
				Pais:                  "ES",
				IvaDefecte:            ivaPct,
				IrpfDefecte:           irpfPct,
				UnitatNegociDefecteID: req.UnitatNegociID,
				EntrenadorDefecteID:   req.EntrenadorID,
				Actiu:                 true,
			})
			if errP != nil {
				return nil, nil, fmt.Errorf("error creant el proveïdor: %w", errP)
			}
			provID = createdProv.ID
			detallMap["proveidor_creat_id"] = provID
		}
		if provID == "" {
			return nil, nil, fmt.Errorf("cal seleccionar un proveïdor o crear-ne un de nou")
		}

		numFac := strings.TrimSpace(req.NumFacturaProveidor)
		if numFac == "" {
			numFac = "BBVA-" + strings.ReplaceAll(mov.DataValor, "-", "")
		}
		concepte := strings.TrimSpace(req.Concepte)
		if concepte == "" {
			concepte = strings.TrimSpace(mov.Observacions)
			if concepte == "" {
				concepte = "Factura de compra conciliada BBVA"
			}
		}

		dataConc := mov.DataValor
		createdCompra, errCC := s.CreateFinCompra(ctx, models.UpsertFinCompraRequest{
			ProveidorID:         provID,
			NumFacturaProveidor: numFac,
			UnitatNegociID:      req.UnitatNegociID,
			EntrenadorID:        req.EntrenadorID,
			ArticleID:           req.ArticleID,
			Concepte:            concepte,
			PreuAmbIva:          &absImp,
			IvaPercentatge:      ivaPct,
			IrpfPercentatge:     irpfPct,
			DataEmissio:         mov.DataValor,
			DataVenciment:       mov.DataValor,
			PeriodeInici:        mov.DataValor,
			PeriodeFi:           mov.DataValor,
			EstatPagament:       "pagada",
			DataConciliacio:     &dataConc,
			Notes:               notesBase,
		})
		if errCC != nil {
			return nil, nil, fmt.Errorf("error creant la factura de compra: %w", errCC)
		}

		tipusConc = "crear_compra"
		resumConc = fmt.Sprintf("Nova Compra %s (%s)", createdCompra.NumFacturaProveidor, createdCompra.ProveidorNom)
		detallMap["compra_id"] = createdCompra.ID
		detallMap["creada_al_vol"] = true

		if req.GuardarAlies {
			_ = s.upsertConciliacioAlies(ctx, patroAlies, "proveidor", nil, &provID, "", "", req.ArticleID, req.UnitatNegociID, req.EntrenadorID)
		}

	case "despesa":
		if mov.Import >= 0 {
			return nil, nil, fmt.Errorf("només es poden conciliar despeses amb sortides negatives")
		}
		if strings.TrimSpace(req.DespesaID) == "" {
			return nil, nil, fmt.Errorf("cal seleccionar una despesa operativa per conciliar")
		}
		var benNom, cat string
		var unitID, coachID *string
		errD := s.pool.QueryRow(ctx, `
			SELECT beneficiari_nom, categoria, unitat_negoci_id::text, entrenador_id::text
			FROM fin_despeses WHERE id = $1
		`, req.DespesaID).Scan(&benNom, &cat, &unitID, &coachID)
		if errD != nil {
			return nil, nil, fmt.Errorf("despesa no trobada: %w", errD)
		}
		if errCD := s.ConciliarFinDespesa(ctx, req.DespesaID, models.ConciliarDocumentRequest{
			DataConciliacio: mov.DataValor,
			Notes:           notesBase,
		}); errCD != nil {
			return nil, nil, errCD
		}

		tipusConc = "despesa"
		resumConc = fmt.Sprintf("Despesa %s (%s)", strings.ToUpper(cat), benNom)
		detallMap["despesa_id"] = req.DespesaID

		if req.GuardarAlies {
			_ = s.upsertConciliacioAlies(ctx, patroAlies, "despesa", nil, nil, benNom, cat, nil, unitID, coachID)
		}

	case "crear_despesa":
		if mov.Import >= 0 {
			return nil, nil, fmt.Errorf("només es poden crear despeses des de sortides negatives")
		}
		absImp := roundCurrency(math.Abs(mov.Import))
		cat := strings.TrimSpace(req.CategoriaDespesa)
		if cat == "" {
			cat = "altres"
		}
		ben := strings.TrimSpace(req.BeneficiariNom)
		if ben == "" {
			ben = strings.TrimSpace(mov.Observacions)
			if ben == "" {
				ben = "BBVA / Operativa"
			}
		}
		concepte := strings.TrimSpace(req.Concepte)
		if concepte == "" {
			concepte = strings.TrimSpace(mov.Observacions)
			if concepte == "" {
				concepte = "Despesa operativa conciliada BBVA"
			}
		}
		dataConc := mov.DataValor
		createdDesp, errCD := s.CreateFinDespesa(ctx, models.UpsertFinDespesaRequest{
			Categoria:       cat,
			BeneficiariNom:  ben,
			Concepte:        concepte,
			UnitatNegociID:  req.UnitatNegociID,
			EntrenadorID:    req.EntrenadorID,
			ImportTotal:     absImp,
			DataDevengo:     mov.DataValor,
			DataVenciment:   mov.DataValor,
			PeriodeInici:    mov.DataValor,
			PeriodeFi:       mov.DataValor,
			EstatPagament:   "pagada",
			DataConciliacio: &dataConc,
			Notes:           notesBase,
		})
		if errCD != nil {
			return nil, nil, fmt.Errorf("error creant la despesa operativa: %w", errCD)
		}

		tipusConc = "crear_despesa"
		resumConc = fmt.Sprintf("Nova Despesa %s (%s)", strings.ToUpper(createdDesp.Categoria), createdDesp.BeneficiariNom)
		detallMap["despesa_id"] = createdDesp.ID
		detallMap["creada_al_vol"] = true

		if req.GuardarAlies {
			_ = s.upsertConciliacioAlies(ctx, patroAlies, "despesa", nil, nil, ben, cat, nil, req.UnitatNegociID, req.EntrenadorID)
		}

	default:
		return nil, nil, fmt.Errorf("mode de conciliació no suportat: %s", req.Mode)
	}

	detallJSON, _ := json.Marshal(detallMap)
	_, errUpd := s.pool.Exec(ctx, `
		UPDATE fin_moviments_bancaris
		SET estat = 'conciliat',
		    tipus_conciliacio = $1,
		    resum_conciliacio = $2,
		    detall_conciliacio = $3::jsonb,
		    conciliat_at = now(),
		    conciliat_per = $4,
		    updated_at = now()
		WHERE id = $5
	`, tipusConc, resumConc, string(detallJSON), nullableUUID(userID), mov.ID)
	if errUpd != nil {
		return nil, nil, errUpd
	}

	updatedMov, errGet := s.getMovimentBancariByID(ctx, mov.ID)
	return updatedMov, creds, errGet
}

func fvDisplayNum(fv *models.FinFacturaVenda) string {
	if fv.NumeroComplet != nil && *fv.NumeroComplet != "" {
		return *fv.NumeroComplet
	}
	if len(fv.ID) >= 8 {
		return fv.ID[:8]
	}
	return fv.ID
}

// ============================================================
// 4. Acció Massiva (Conciliar Verds), Ignorar, Desfer i Àlies
// ============================================================

func (s *PostgresStore) ConciliarFinMovimentsVerdsBatch(ctx context.Context, req models.ConciliarVerdsBatchRequest, userID *string) (*models.ConciliarVerdsBatchResponse, error) {
	live, err := s.ListFinMovimentsBancaris(ctx, "verd", "")
	if err != nil {
		return nil, err
	}

	allowedSet := map[string]bool{}
	if len(req.MovimentIDs) > 0 {
		for _, id := range req.MovimentIDs {
			allowedSet[id] = true
		}
	}

	// Ordenar cronològicament per DataValor ascendent per liquidar de més antic a més nou
	targets := []models.FinMovimentBancari{}
	for _, m := range live.Moviments {
		if len(allowedSet) > 0 && !allowedSet[m.ID] {
			continue
		}
		targets = append(targets, m)
	}
	sort.Slice(targets, func(i, j int) bool {
		if targets[i].DataValor != targets[j].DataValor {
			return targets[i].DataValor < targets[j].DataValor
		}
		return targets[i].OrdreImportacio > targets[j].OrdreImportacio
	})

	resp := &models.ConciliarVerdsBatchResponse{}
	usedDocFull := map[string]bool{}

	for _, t := range targets {
		if len(t.Candidats) == 0 {
			resp.Omesos++
			continue
		}
		top := t.Candidats[0]
		var cReq models.ConciliarMovimentBancariRequest
		switch top.Tipus {
		case "factura_venda", "factures_multiples":
			conflict := false
			for _, did := range top.DocumentIDs {
				if usedDocFull[did] {
					conflict = true
					break
				}
			}
			if conflict {
				resp.Omesos++
				continue
			}
			cReq = models.ConciliarMovimentBancariRequest{
				Mode:       "factures_venda",
				FacturaIDs: top.DocumentIDs,
			}
			if !top.EsParcial {
				for _, did := range top.DocumentIDs {
					usedDocFull[did] = true
				}
			}
		case "abonament_venda":
			if usedDocFull[top.DocumentID] {
				resp.Omesos++
				continue
			}
			cReq = models.ConciliarMovimentBancariRequest{
				Mode:        "abonament_venda",
				AbonamentID: top.DocumentID,
			}
			usedDocFull[top.DocumentID] = true
		case "abonament_compra":
			if usedDocFull[top.DocumentID] {
				resp.Omesos++
				continue
			}
			cReq = models.ConciliarMovimentBancariRequest{
				Mode:     "abonament_compra",
				CompraID: top.DocumentID,
			}
			usedDocFull[top.DocumentID] = true
		case "compra":
			if usedDocFull[top.DocumentID] {
				resp.Omesos++
				continue
			}
			cReq = models.ConciliarMovimentBancariRequest{
				Mode:     "compra",
				CompraID: top.DocumentID,
			}
			usedDocFull[top.DocumentID] = true
		case "despesa":
			if usedDocFull[top.DocumentID] {
				resp.Omesos++
				continue
			}
			cReq = models.ConciliarMovimentBancariRequest{
				Mode:      "despesa",
				DespesaID: top.DocumentID,
			}
			usedDocFull[top.DocumentID] = true
		default:
			resp.Omesos++
			continue
		}

		if _, _, errC := s.ConciliarFinMovimentBancari(ctx, t.ID, cReq, userID); errC != nil {
			resp.Omesos++
			resp.Errors = append(resp.Errors, fmt.Sprintf("%s (%.2f €): %s", t.DataValor, t.Import, errC.Error()))
		} else {
			resp.Conciliats++
		}
	}

	return resp, nil
}

func (s *PostgresStore) ToggleIgnorarFinMovimentBancari(ctx context.Context, movimentID string, ignorar bool) (*models.FinMovimentBancari, error) {
	mov, err := s.getMovimentBancariByID(ctx, movimentID)
	if err != nil {
		return nil, err
	}
	if mov.Estat == "conciliat" {
		return nil, fmt.Errorf("no es pot ignorar un moviment ja conciliat; desfés la conciliació primer")
	}
	nouEstat := "pendent"
	if ignorar {
		nouEstat = "ignorat"
	}
	_, err = s.pool.Exec(ctx, `
		UPDATE fin_moviments_bancaris SET estat = $1, updated_at = now() WHERE id = $2
	`, nouEstat, movimentID)
	if err != nil {
		return nil, err
	}
	return s.getMovimentBancariByID(ctx, movimentID)
}

func (s *PostgresStore) DesferConciliacioFinMovimentBancari(ctx context.Context, movimentID string) (*models.FinMovimentBancari, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var estat string
	var detallRaw []byte
	if err := tx.QueryRow(ctx, `
		SELECT estat, COALESCE(detall_conciliacio, '{}'::jsonb)
		FROM fin_moviments_bancaris
		WHERE id = $1
		FOR UPDATE
	`, movimentID).Scan(&estat, &detallRaw); err != nil {
		return nil, fmt.Errorf("moviment bancari no trobat: %w", err)
	}
	if estat != "conciliat" {
		return nil, fmt.Errorf("aquest moviment no està conciliat")
	}

	var detall struct {
		FacturaIDs   []string `json:"factura_ids"`
		CobramentIDs []string `json:"cobrament_ids"`
		AbonamentID  string   `json:"abonament_id"`
		CompraID     string   `json:"compra_id"`
		DespesaID    string   `json:"despesa_id"`
	}
	_ = json.Unmarshal(detallRaw, &detall)

	// 1. Revertir cobraments de factures de venda vinculats a aquest moviment bancari
	affectedFactures := map[string]bool{}
	for _, fid := range detall.FacturaIDs {
		if fid != "" {
			affectedFactures[fid] = true
		}
	}
	rowsF, errRF := tx.Query(ctx, `SELECT DISTINCT factura_id::text FROM fin_factures_cobraments WHERE moviment_bancari_id = $1`, movimentID)
	if errRF != nil {
		return nil, errRF
	}
	for rowsF.Next() {
		var fid string
		if err := rowsF.Scan(&fid); err != nil {
			rowsF.Close()
			return nil, err
		}
		affectedFactures[fid] = true
	}
	if err := rowsF.Err(); err != nil {
		rowsF.Close()
		return nil, err
	}
	rowsF.Close()

	if _, err := tx.Exec(ctx, `DELETE FROM fin_factures_cobraments WHERE moviment_bancari_id = $1`, movimentID); err != nil {
		return nil, err
	}
	for _, cid := range detall.CobramentIDs {
		if cid != "" {
			if _, err := tx.Exec(ctx, `DELETE FROM fin_factures_cobraments WHERE id = $1`, cid); err != nil {
				return nil, err
			}
		}
	}
	for fid := range affectedFactures {
		if _, err := tx.Exec(ctx, `UPDATE fin_factures_venda SET estat_cobrament = 'pendent' WHERE id = $1 AND estat_cobrament = 'pagada'`, fid); err != nil {
			return nil, err
		}
		if err := s.recalcFacturaCobramentTx(ctx, tx, fid); err != nil {
			return nil, err
		}
	}

	// 1b. Revertir abonament (R1) conciliat (sense esborrar mai el document legal emès)
	if detall.AbonamentID != "" {
		if _, err := tx.Exec(ctx, `
			UPDATE fin_factures_venda
			SET estat_cobrament = 'pendent',
			    data_conciliacio = NULL,
			    import_cobrat = 0,
			    import_pendent = total_factura,
			    updated_at = now()
			WHERE id = $1 AND tipus_factura = 'R1'
		`, detall.AbonamentID); err != nil {
			return nil, err
		}
	}

	// 2. Revertir estat de compra o despesa si s'escau
	if detall.CompraID != "" {
		if _, err := tx.Exec(ctx, `
			UPDATE fin_compres SET estat_pagament = 'pendent', data_conciliacio = NULL, updated_at = now() WHERE id = $1
		`, detall.CompraID); err != nil {
			return nil, err
		}
	}
	if detall.DespesaID != "" {
		if _, err := tx.Exec(ctx, `
			UPDATE fin_despeses SET estat_pagament = 'pendent', data_conciliacio = NULL, updated_at = now() WHERE id = $1
		`, detall.DespesaID); err != nil {
			return nil, err
		}
	}

	// 3. Deixar el moviment novament en estat pendent
	if _, err := tx.Exec(ctx, `
		UPDATE fin_moviments_bancaris
		SET estat = 'pendent',
		    tipus_conciliacio = '',
		    resum_conciliacio = '',
		    detall_conciliacio = '{}'::jsonb,
		    conciliat_at = NULL,
		    conciliat_per = NULL,
		    updated_at = now()
		WHERE id = $1
	`, movimentID); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.getMovimentBancariByID(ctx, movimentID)
}

func (s *PostgresStore) ListFinConciliacioAlies(ctx context.Context) ([]models.FinConciliacioAlies, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT a.id, a.patro_normalitzat, a.label_original, a.tipus_desti,
		       a.client_id, fc.nom_fiscal,
		       a.proveidor_id, fp.nom_fiscal,
		       a.beneficiari_nom, a.categoria_despesa,
		       a.article_id, ar.nom,
		       a.unitat_negoci_id, un.nom,
		       a.entrenador_id, en.nom,
		       a.created_at
		FROM fin_conciliacio_alies a
		LEFT JOIN fin_clients fc ON fc.id = a.client_id
		LEFT JOIN fin_proveidors fp ON fp.id = a.proveidor_id
		LEFT JOIN fin_articles ar ON ar.id = a.article_id
		LEFT JOIN fin_unitats_negoci un ON un.id = a.unitat_negoci_id
		LEFT JOIN entrenadors en ON en.id = a.entrenador_id
		ORDER BY a.created_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.FinConciliacioAlies{}
	byID := map[string]*models.FinConciliacioAlies{}
	for rows.Next() {
		var al models.FinConciliacioAlies
		if err := rows.Scan(
			&al.ID, &al.PatroNormalitzat, &al.LabelOriginal, &al.TipusDesti,
			&al.ClientID, &al.ClientNom,
			&al.ProveidorID, &al.ProveidorNom,
			&al.BeneficiariNom, &al.CategoriaDespesa,
			&al.ArticleID, &al.ArticleNom,
			&al.UnitatNegociID, &al.UnitatNegociNom,
			&al.EntrenadorID, &al.EntrenadorNom,
			&al.CreatedAt,
		); err != nil {
			return nil, err
		}
		al.ClientIDs = []string{}
		al.ClientNoms = []string{}
		list = append(list, al)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for i := range list {
		byID[list[i].ID] = &list[i]
	}

	rowsAC, errAC := s.pool.Query(ctx, `
		SELECT ac.alies_id::text, ac.client_id::text, fc.nom_fiscal
		FROM fin_conciliacio_alies_clients ac
		JOIN fin_clients fc ON fc.id = ac.client_id
		ORDER BY ac.ordre ASC, fc.nom_fiscal ASC
	`)
	if errAC == nil {
		for rowsAC.Next() {
			var aid, cid, cnom string
			if err := rowsAC.Scan(&aid, &cid, &cnom); err == nil {
				if al, ok := byID[aid]; ok {
					al.ClientIDs = append(al.ClientIDs, cid)
					al.ClientNoms = append(al.ClientNoms, cnom)
				}
			}
		}
		rowsAC.Close()
	}

	for i := range list {
		if len(list[i].ClientIDs) == 0 && list[i].ClientID != nil && *list[i].ClientID != "" {
			list[i].ClientIDs = []string{*list[i].ClientID}
			if list[i].ClientNom != nil {
				list[i].ClientNoms = []string{*list[i].ClientNom}
			}
		}
	}
	return list, nil
}

func (s *PostgresStore) DeleteFinConciliacioAlies(ctx context.Context, id string) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM fin_conciliacio_alies WHERE id = $1`, id)
	return err
}
