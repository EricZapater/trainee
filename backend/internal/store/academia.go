package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"

	"github.com/jackc/pgx/v5"
	"trainee-backend/internal/models"
)

func generateAcademiaMagicToken() string {
	b := make([]byte, 9)
	_, _ = rand.Read(b)
	return "ml_" + hex.EncodeToString(b)
}

func sanitizeAcademiaChecklist(items []models.AcademiaChecklistItem) []models.AcademiaChecklistItem {
	out := []models.AcademiaChecklistItem{}
	seen := map[string]bool{}
	for idx, it := range items {
		txt := strings.TrimSpace(it.Text)
		if txt == "" {
			continue
		}
		id := strings.TrimSpace(it.ID)
		if id == "" || seen[id] {
			tok := generateAcademiaMagicToken()
			suffix := tok
			if len(tok) > 9 {
				suffix = tok[3:9]
			}
			id = fmt.Sprintf("chk_%d_%s", idx+1, suffix)
		}
		seen[id] = true
		out = append(out, models.AcademiaChecklistItem{
			ID:   id,
			Text: txt,
		})
	}
	return out
}

func filterChecklistCompleted(completats []string, items []models.AcademiaChecklistItem) []string {
	if len(completats) == 0 || len(items) == 0 {
		return []string{}
	}
	valid := make(map[string]bool, len(items))
	for _, it := range items {
		valid[it.ID] = true
	}
	out := []string{}
	seen := map[string]bool{}
	for _, id := range completats {
		clean := strings.TrimSpace(id)
		if clean != "" && valid[clean] && !seen[clean] {
			seen[clean] = true
			out = append(out, clean)
		}
	}
	return out
}

func isChecklistComplete(items []models.AcademiaChecklistItem, done []string) bool {
	if len(items) == 0 {
		return true
	}
	return len(filterChecklistCompleted(done, items)) >= len(items)
}

// ============================================================
// 1. Categories Normalitzades (Creables al vol sense duplicats)
// ============================================================

func (s *PostgresStore) ListAcademiaCategories(ctx context.Context) ([]models.AcademiaCategoria, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT c.id, c.nom_normalitzat, c.nom, c.ordre,
		       (SELECT COUNT(*) FROM academia_llicons l WHERE l.categoria_id = c.id) AS num_llicons,
		       c.created_at
		FROM academia_categories c
		ORDER BY c.ordre ASC, c.nom ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.AcademiaCategoria{}
	for rows.Next() {
		var c models.AcademiaCategoria
		if err := rows.Scan(&c.ID, &c.NomNormalitzat, &c.Nom, &c.Ordre, &c.NumLlicons, &c.CreatedAt); err != nil {
			return nil, err
		}
		list = append(list, c)
	}
	return list, rows.Err()
}

func (s *PostgresStore) UpsertAcademiaCategoriaOnTheFly(ctx context.Context, rawNom string, ordre int) (*models.AcademiaCategoria, error) {
	display := strings.TrimSpace(rawNom)
	norm := normalizeBankText(display)
	if norm == "" {
		return nil, fmt.Errorf("el nom de la categoria no pot estar buit")
	}
	if ordre <= 0 {
		_ = s.pool.QueryRow(ctx, `SELECT COALESCE(MAX(ordre), 0) + 1 FROM academia_categories`).Scan(&ordre)
	}

	var cat models.AcademiaCategoria
	err := s.pool.QueryRow(ctx, `
		INSERT INTO academia_categories (nom_normalitzat, nom, ordre)
		VALUES ($1, $2, $3)
		ON CONFLICT (nom_normalitzat) DO UPDATE SET
			nom = academia_categories.nom
		RETURNING id, nom_normalitzat, nom, ordre, created_at
	`, norm, display, ordre).Scan(&cat.ID, &cat.NomNormalitzat, &cat.Nom, &cat.Ordre, &cat.CreatedAt)
	if err != nil {
		return nil, err
	}
	_ = s.pool.QueryRow(ctx, `SELECT COUNT(*) FROM academia_llicons WHERE categoria_id = $1`, cat.ID).Scan(&cat.NumLlicons)
	return &cat, nil
}

func (s *PostgresStore) DeleteAcademiaCategoria(ctx context.Context, id string) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM academia_categories WHERE id = $1`, id)
	return err
}

// ============================================================
// 2. Lliçons i Vídeos d'Acadèmia
// ============================================================

func (s *PostgresStore) ListAcademiaLlicons(ctx context.Context, includeDrafts bool, viewerUserID *string) ([]models.AcademiaLlico, error) {
	whereClause := "WHERE l.publicada = TRUE"
	if includeDrafts {
		whereClause = "WHERE 1=1"
	}

	query := fmt.Sprintf(`
		SELECT l.id, l.titol, l.descripcio, l.categoria_id, COALESCE(c.nom, ''),
		       COALESCE(l.tags, '{}'::text[]), l.ordre, l.publicada, l.es_publica, l.magic_token,
		       l.portada_r2_key, l.portada_url, l.imatges, l.documents, COALESCE(l.checklist, '[]'::jsonb),
		       l.form_id, f.titol, l.autor_id,
		       CASE WHEN u.id IS NOT NULL THEN TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')) ELSE NULL END,
		       (SELECT COUNT(*) FROM academia_videos v WHERE v.llico_id = l.id) AS videos_count,
		       (SELECT COUNT(*) FROM academia_visites_llico vl WHERE vl.llico_id = l.id AND vl.usuari_id IS NOT NULL) AS visites_int,
		       (SELECT COUNT(*) FROM academia_visites_llico vl WHERE vl.llico_id = l.id AND vl.usuari_id IS NULL) AS visites_ext,
		       l.created_at, l.updated_at
		FROM academia_llicons l
		LEFT JOIN academia_categories c ON c.id = l.categoria_id
		LEFT JOIN forms f ON f.id = l.form_id
		LEFT JOIN usuaris u ON u.id = l.autor_id
		%s
		ORDER BY COALESCE(c.ordre, 999999) ASC, COALESCE(c.nom, 'zzzz') ASC, l.ordre ASC, l.created_at ASC
	`, whereClause)

	rows, err := s.pool.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.AcademiaLlico{}
	for rows.Next() {
		var it models.AcademiaLlico
		var rawImgs, rawDocs, rawChecklist []byte
		if err := rows.Scan(
			&it.ID, &it.Titol, &it.Descripcio, &it.CategoriaID, &it.CategoriaNom,
			&it.Tags, &it.Ordre, &it.Publicada, &it.EsPublica, &it.MagicToken,
			&it.PortadaR2Key, &it.PortadaURL, &rawImgs, &rawDocs, &rawChecklist,
			&it.FormID, &it.FormTitol, &it.AutorID, &it.AutorNom,
			&it.VideosCount, &it.TotalVisitesInternes, &it.TotalVisitesExternes,
			&it.CreatedAt, &it.UpdatedAt,
		); err != nil {
			return nil, err
		}
		if it.Tags == nil {
			it.Tags = []string{}
		}
		it.Imatges = []models.AcademiaImatgeItem{}
		it.Documents = []models.AcademiaDocumentItem{}
		it.Checklist = []models.AcademiaChecklistItem{}
		it.MeuChecklistCompletats = []string{}
		_ = json.Unmarshal(rawImgs, &it.Imatges)
		_ = json.Unmarshal(rawDocs, &it.Documents)
		_ = json.Unmarshal(rawChecklist, &it.Checklist)
		it.Videos = []models.AcademiaVideo{}
		list = append(list, it)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	// Si tenim usuari loguejat, carreguem si ja ha obert cada lliçó, si l'ha marcada com a completada, el checklist i el seu % mitjà dels vídeos
	if viewerUserID != nil && *viewerUserID != "" && len(list) > 0 {
		seenSet := map[string]bool{}
		completedLessonSet := map[string]bool{}
		checklistByLesson := map[string][]string{}
		rSeen, errS := s.pool.Query(ctx, `SELECT llico_id::text, COALESCE(completada, FALSE), COALESCE(checklist_completats, '{}'::text[]) FROM academia_visites_llico WHERE usuari_id = $1`, *viewerUserID)
		if errS == nil {
			for rSeen.Next() {
				var lid string
				var comp bool
				var chkDone []string
				if err := rSeen.Scan(&lid, &comp, &chkDone); err == nil {
					seenSet[lid] = true
					if comp {
						completedLessonSet[lid] = true
					}
					checklistByLesson[lid] = chkDone
				}
			}
			if err := rSeen.Err(); err != nil {
				rSeen.Close()
				return nil, err
			}
			rSeen.Close()
		}

		sumPctByLesson := map[string]int{}
		compVideosByLesson := map[string]int{}
		rPct, errP := s.pool.Query(ctx, `
			SELECT llico_id::text, COALESCE(SUM(percentatge), 0)::int, COUNT(*) FILTER (WHERE completat = TRUE)::int
			FROM academia_progres_videos
			WHERE usuari_id = $1
			GROUP BY llico_id
		`, *viewerUserID)
		if errP == nil {
			for rPct.Next() {
				var lid string
				var sPct, cVids int
				if err := rPct.Scan(&lid, &sPct, &cVids); err == nil {
					sumPctByLesson[lid] = sPct
					compVideosByLesson[lid] = cVids
				}
			}
			if err := rPct.Err(); err != nil {
				rPct.Close()
				return nil, err
			}
			rPct.Close()
		}

		for i := range list {
			lid := list[i].ID
			list[i].MeuVista = seenSet[lid]
			list[i].MeuChecklistCompletats = filterChecklistCompleted(checklistByLesson[lid], list[i].Checklist)
			chkComplete := isChecklistComplete(list[i].Checklist, list[i].MeuChecklistCompletats)
			if list[i].VideosCount > 0 {
				avg := int(math.Round(float64(sumPctByLesson[lid]) / float64(list[i].VideosCount)))
				if chkComplete && completedLessonSet[lid] && avg < 100 {
					avg = 100
				} else if avg > 100 {
					avg = 100
				}
				list[i].MeuPercentatge = avg
				list[i].MeuCompletada = chkComplete && (completedLessonSet[lid] || compVideosByLesson[lid] >= list[i].VideosCount)
			} else {
				list[i].MeuCompletada = chkComplete && completedLessonSet[lid]
				if list[i].MeuCompletada {
					list[i].MeuPercentatge = 100
				} else if len(list[i].Checklist) > 0 {
					list[i].MeuPercentatge = int(math.Round(float64(len(list[i].MeuChecklistCompletats)) * 100.0 / float64(len(list[i].Checklist))))
				}
			}
		}
	}

	return list, nil
}

func (s *PostgresStore) getLlicoVideosWithProgress(ctx context.Context, llicoID string, viewerUserID *string, visitorEmail string) ([]models.AcademiaVideo, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, llico_id, titol, r2_key, fallback_url, content_type, mida_bytes, durada_segons, ordre, created_at
		FROM academia_videos
		WHERE llico_id = $1
		ORDER BY ordre ASC, created_at ASC
	`, llicoID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	vids := []models.AcademiaVideo{}
	for rows.Next() {
		var v models.AcademiaVideo
		if err := rows.Scan(
			&v.ID, &v.LlicoID, &v.Titol, &v.R2Key, &v.FallbackURL,
			&v.ContentType, &v.MidaBytes, &v.DuradaSegons, &v.Ordre, &v.CreatedAt,
		); err != nil {
			return nil, err
		}
		vids = append(vids, v)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(vids) == 0 {
		return vids, nil
	}

	progByVideo := map[string]struct {
		ultim int
		pct   int
		comp  bool
	}{}

	if viewerUserID != nil && *viewerUserID != "" {
		rp, errP := s.pool.Query(ctx, `
			SELECT video_id::text, ultim_segon, percentatge, completat
			FROM academia_progres_videos
			WHERE llico_id = $1 AND usuari_id = $2
		`, llicoID, *viewerUserID)
		if errP == nil {
			for rp.Next() {
				var vid string
				var us, pct int
				var comp bool
				if err := rp.Scan(&vid, &us, &pct, &comp); err == nil {
					progByVideo[vid] = struct {
						ultim int
						pct   int
						comp  bool
					}{us, pct, comp}
				}
			}
			if err := rp.Err(); err != nil {
				rp.Close()
				return nil, err
			}
			rp.Close()
		}
	} else if cleanEmail := strings.ToLower(strings.TrimSpace(visitorEmail)); cleanEmail != "" {
		rp, errP := s.pool.Query(ctx, `
			SELECT video_id::text, ultim_segon, percentatge, completat
			FROM academia_progres_videos
			WHERE llico_id = $1 AND usuari_id IS NULL AND LOWER(visitant_email) = $2
		`, llicoID, cleanEmail)
		if errP == nil {
			for rp.Next() {
				var vid string
				var us, pct int
				var comp bool
				if err := rp.Scan(&vid, &us, &pct, &comp); err == nil {
					progByVideo[vid] = struct {
						ultim int
						pct   int
						comp  bool
					}{us, pct, comp}
				}
			}
			if err := rp.Err(); err != nil {
				rp.Close()
				return nil, err
			}
			rp.Close()
		}
	}

	for i := range vids {
		if pr, ok := progByVideo[vids[i].ID]; ok {
			vids[i].MeuUltimSegon = pr.ultim
			vids[i].MeuPercentatge = pr.pct
			vids[i].MeuCompletat = pr.comp
		}
	}
	return vids, nil
}

func (s *PostgresStore) GetAcademiaLlicoByID(ctx context.Context, id string, viewerUserID *string, visitorEmail string) (*models.AcademiaLlico, error) {
	var it models.AcademiaLlico
	var rawImgs, rawDocs, rawChecklist []byte
	err := s.pool.QueryRow(ctx, `
		SELECT l.id, l.titol, l.descripcio, l.categoria_id, COALESCE(c.nom, ''),
		       COALESCE(l.tags, '{}'::text[]), l.ordre, l.publicada, l.es_publica, l.magic_token,
		       l.portada_r2_key, l.portada_url, l.imatges, l.documents, COALESCE(l.checklist, '[]'::jsonb),
		       l.form_id, f.titol, l.autor_id,
		       CASE WHEN u.id IS NOT NULL THEN TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')) ELSE NULL END,
		       (SELECT COUNT(*) FROM academia_visites_llico vl WHERE vl.llico_id = l.id AND vl.usuari_id IS NOT NULL),
		       (SELECT COUNT(*) FROM academia_visites_llico vl WHERE vl.llico_id = l.id AND vl.usuari_id IS NULL),
		       l.created_at, l.updated_at
		FROM academia_llicons l
		LEFT JOIN academia_categories c ON c.id = l.categoria_id
		LEFT JOIN forms f ON f.id = l.form_id
		LEFT JOIN usuaris u ON u.id = l.autor_id
		WHERE l.id = $1
	`, id).Scan(
		&it.ID, &it.Titol, &it.Descripcio, &it.CategoriaID, &it.CategoriaNom,
		&it.Tags, &it.Ordre, &it.Publicada, &it.EsPublica, &it.MagicToken,
		&it.PortadaR2Key, &it.PortadaURL, &rawImgs, &rawDocs, &rawChecklist,
		&it.FormID, &it.FormTitol, &it.AutorID, &it.AutorNom,
		&it.TotalVisitesInternes, &it.TotalVisitesExternes,
		&it.CreatedAt, &it.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("lliçó no trobada")
		}
		return nil, err
	}
	if it.Tags == nil {
		it.Tags = []string{}
	}
	it.Imatges = []models.AcademiaImatgeItem{}
	it.Documents = []models.AcademiaDocumentItem{}
	it.Checklist = []models.AcademiaChecklistItem{}
	it.MeuChecklistCompletats = []string{}
	_ = json.Unmarshal(rawImgs, &it.Imatges)
	_ = json.Unmarshal(rawDocs, &it.Documents)
	_ = json.Unmarshal(rawChecklist, &it.Checklist)

	vids, errV := s.getLlicoVideosWithProgress(ctx, it.ID, viewerUserID, visitorEmail)
	if errV != nil {
		return nil, errV
	}
	it.Videos = vids
	it.VideosCount = len(vids)

	visitCompletada := false
	if viewerUserID != nil && *viewerUserID != "" {
		var comp bool
		var chkDone []string
		errVis := s.pool.QueryRow(ctx, `
			SELECT COALESCE(completada, FALSE), COALESCE(checklist_completats, '{}'::text[])
			FROM academia_visites_llico
			WHERE llico_id = $1 AND usuari_id = $2
			LIMIT 1
		`, it.ID, *viewerUserID).Scan(&comp, &chkDone)
		if errVis == nil {
			it.MeuVista = true
			visitCompletada = comp
			it.MeuChecklistCompletats = filterChecklistCompleted(chkDone, it.Checklist)
		}
	}

	chkComplete := isChecklistComplete(it.Checklist, it.MeuChecklistCompletats)
	if len(vids) > 0 {
		sum := 0
		allVidsDone := true
		for _, v := range vids {
			sum += v.MeuPercentatge
			if !v.MeuCompletat {
				allVidsDone = false
			}
		}
		it.MeuPercentatge = int(math.Round(float64(sum) / float64(len(vids))))
		it.MeuCompletada = chkComplete && (visitCompletada || allVidsDone)
		if chkComplete && visitCompletada && it.MeuPercentatge < 100 {
			it.MeuPercentatge = 100
		}
	} else {
		it.MeuCompletada = chkComplete && visitCompletada
		if it.MeuCompletada {
			it.MeuPercentatge = 100
		} else if len(it.Checklist) > 0 {
			it.MeuPercentatge = int(math.Round(float64(len(it.MeuChecklistCompletats)) * 100.0 / float64(len(it.Checklist))))
		}
	}
	return &it, nil
}

func (s *PostgresStore) GetAcademiaLlicoByMagicToken(ctx context.Context, magicToken string, viewerUserID *string, visitorEmail string) (*models.AcademiaLlico, error) {
	var id string
	var publicada, esPublica bool
	err := s.pool.QueryRow(ctx, `
		SELECT id, publicada, es_publica
		FROM academia_llicons
		WHERE magic_token = $1
	`, strings.TrimSpace(magicToken)).Scan(&id, &publicada, &esPublica)
	if err != nil {
		return nil, fmt.Errorf("enllaç màgic no vàlid o caducat")
	}
	if !publicada || !esPublica {
		return nil, fmt.Errorf("aquesta lliçó no és pública actualment")
	}
	return s.GetAcademiaLlicoByID(ctx, id, viewerUserID, visitorEmail)
}

func (s *PostgresStore) syncLlicoVideosTx(ctx context.Context, tx pgx.Tx, llicoID string, videos []models.UpsertAcademiaVideoInput) error {
	keepIDs := []string{}
	for idx, v := range videos {
		r2k := strings.TrimSpace(v.R2Key)
		fbURL := strings.TrimSpace(v.FallbackURL)
		if r2k == "" && fbURL == "" {
			continue
		}
		titol := strings.TrimSpace(v.Titol)
		if titol == "" {
			titol = fmt.Sprintf("Vídeo %d", idx+1)
		}
		ct := strings.TrimSpace(v.ContentType)
		if ct == "" {
			ct = "video/mp4"
		}
		ord := v.Ordre
		if ord <= 0 {
			ord = idx + 1
		}

		vidID := strings.TrimSpace(v.ID)
		if vidID != "" {
			var existingID string
			errCheck := tx.QueryRow(ctx, `SELECT id FROM academia_videos WHERE id = $1 AND llico_id = $2`, vidID, llicoID).Scan(&existingID)
			if errCheck == nil && existingID != "" {
				_, errU := tx.Exec(ctx, `
					UPDATE academia_videos
					SET titol = $1, r2_key = $2, fallback_url = $3, content_type = $4,
					    mida_bytes = $5, durada_segons = $6, ordre = $7
					WHERE id = $8
				`, titol, r2k, fbURL, ct, v.MidaBytes, v.DuradaSegons, ord, vidID)
				if errU != nil {
					return errU
				}
				keepIDs = append(keepIDs, vidID)
				continue
			}
		}

		var createdVID string
		errIns := tx.QueryRow(ctx, `
			INSERT INTO academia_videos (llico_id, titol, r2_key, fallback_url, content_type, mida_bytes, durada_segons, ordre)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
			RETURNING id
		`, llicoID, titol, r2k, fbURL, ct, v.MidaBytes, v.DuradaSegons, ord).Scan(&createdVID)
		if errIns != nil {
			return errIns
		}
		keepIDs = append(keepIDs, createdVID)
	}

	if len(keepIDs) == 0 {
		_, err := tx.Exec(ctx, `DELETE FROM academia_videos WHERE llico_id = $1`, llicoID)
		return err
	}
	_, err := tx.Exec(ctx, `DELETE FROM academia_videos WHERE llico_id = $1 AND NOT (id = ANY($2::uuid[]))`, llicoID, keepIDs)
	return err
}

func (s *PostgresStore) CreateAcademiaLlico(ctx context.Context, req models.UpsertAcademiaLlicoRequest, autorID *string) (*models.AcademiaLlico, error) {
	catID := nullableUUID(req.CategoriaID)
	if strings.TrimSpace(req.NovaCategoriaNom) != "" {
		cat, errC := s.UpsertAcademiaCategoriaOnTheFly(ctx, req.NovaCategoriaNom, 0)
		if errC != nil {
			return nil, errC
		}
		catID = &cat.ID
	}

	tags := sanitizeFormTags(req.Tags)
	imgs := req.Imatges
	if imgs == nil {
		imgs = []models.AcademiaImatgeItem{}
	}
	docs := req.Documents
	if docs == nil {
		docs = []models.AcademiaDocumentItem{}
	}
	checklist := sanitizeAcademiaChecklist(req.Checklist)
	imgsJSON, _ := json.Marshal(imgs)
	docsJSON, _ := json.Marshal(docs)
	checklistJSON, _ := json.Marshal(checklist)

	ordre := req.Ordre
	if ordre <= 0 {
		_ = s.pool.QueryRow(ctx, `SELECT COALESCE(MAX(ordre), 0) + 1 FROM academia_llicons WHERE categoria_id IS NOT DISTINCT FROM $1`, catID).Scan(&ordre)
	}
	token := generateAcademiaMagicToken()

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var newID string
	err = tx.QueryRow(ctx, `
		INSERT INTO academia_llicons (
			titol, descripcio, categoria_id, tags, ordre, publicada, es_publica, magic_token,
			portada_r2_key, portada_url, imatges, documents, checklist, form_id, autor_id
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13::jsonb,$14,$15)
		RETURNING id
	`,
		strings.TrimSpace(req.Titol), req.Descripcio, catID, tags, ordre, req.Publicada, req.EsPublica, token,
		strings.TrimSpace(req.PortadaR2Key), strings.TrimSpace(req.PortadaURL), string(imgsJSON), string(docsJSON), string(checklistJSON),
		nullableUUID(req.FormID), nullableUUID(autorID),
	).Scan(&newID)
	if err != nil {
		return nil, err
	}

	if err := s.syncLlicoVideosTx(ctx, tx, newID, req.Videos); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.GetAcademiaLlicoByID(ctx, newID, autorID, "")
}

func (s *PostgresStore) UpdateAcademiaLlico(ctx context.Context, id string, req models.UpsertAcademiaLlicoRequest) (*models.AcademiaLlico, error) {
	catID := nullableUUID(req.CategoriaID)
	if strings.TrimSpace(req.NovaCategoriaNom) != "" {
		cat, errC := s.UpsertAcademiaCategoriaOnTheFly(ctx, req.NovaCategoriaNom, 0)
		if errC != nil {
			return nil, errC
		}
		catID = &cat.ID
	}

	tags := sanitizeFormTags(req.Tags)
	imgs := req.Imatges
	if imgs == nil {
		imgs = []models.AcademiaImatgeItem{}
	}
	docs := req.Documents
	if docs == nil {
		docs = []models.AcademiaDocumentItem{}
	}
	checklist := sanitizeAcademiaChecklist(req.Checklist)
	imgsJSON, _ := json.Marshal(imgs)
	docsJSON, _ := json.Marshal(docs)
	checklistJSON, _ := json.Marshal(checklist)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	tag, err := tx.Exec(ctx, `
		UPDATE academia_llicons
		SET titol = $1, descripcio = $2, categoria_id = $3, tags = $4, ordre = $5,
		    publicada = $6, es_publica = $7, portada_r2_key = $8, portada_url = $9,
		    imatges = $10::jsonb, documents = $11::jsonb, checklist = $12::jsonb, form_id = $13, updated_at = now()
		WHERE id = $14
	`,
		strings.TrimSpace(req.Titol), req.Descripcio, catID, tags, req.Ordre,
		req.Publicada, req.EsPublica, strings.TrimSpace(req.PortadaR2Key), strings.TrimSpace(req.PortadaURL),
		string(imgsJSON), string(docsJSON), string(checklistJSON), nullableUUID(req.FormID), id,
	)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, fmt.Errorf("lliçó no trobada")
	}

	if err := s.syncLlicoVideosTx(ctx, tx, id, req.Videos); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.GetAcademiaLlicoByID(ctx, id, nil, "")
}

func (s *PostgresStore) DeleteAcademiaLlico(ctx context.Context, id string) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM academia_llicons WHERE id = $1`, id)
	return err
}

func (s *PostgresStore) RegenerarAcademiaMagicToken(ctx context.Context, llicoID string) (string, error) {
	newTok := generateAcademiaMagicToken()
	tag, err := s.pool.Exec(ctx, `
		UPDATE academia_llicons SET magic_token = $1, updated_at = now() WHERE id = $2
	`, newTok, llicoID)
	if err != nil {
		return "", err
	}
	if tag.RowsAffected() == 0 {
		return "", fmt.Errorf("lliçó no trobada")
	}
	return newTok, nil
}

// ============================================================
// 3. Tracking de Visites de Lliçó i Progrés per Vídeo
// ============================================================

func (s *PostgresStore) RecordAcademiaLlicoVisita(ctx context.Context, llicoID string, usuariID *string, visitantNom, visitantEmail, origen string) error {
	if origen != "magic_link" {
		origen = "intern"
	}

	if usuariID != nil && *usuariID != "" {
		_, err := s.pool.Exec(ctx, `
			INSERT INTO academia_visites_llico (llico_id, usuari_id, origen, num_obertures, primera_visita_at, ultima_visita_at)
			VALUES ($1, $2, $3, 1, now(), now())
			ON CONFLICT (llico_id, usuari_id) WHERE usuari_id IS NOT NULL
			DO UPDATE SET
				num_obertures = academia_visites_llico.num_obertures + 1,
				ultima_visita_at = now()
		`, llicoID, *usuariID, origen)
		return err
	}

	cleanEmail := strings.ToLower(strings.TrimSpace(visitantEmail))
	cleanNom := strings.TrimSpace(visitantNom)
	if cleanEmail == "" {
		return nil
	}

	var existingID string
	errSel := s.pool.QueryRow(ctx, `
		SELECT id FROM academia_visites_llico
		WHERE llico_id = $1 AND usuari_id IS NULL AND LOWER(visitant_email) = $2
		LIMIT 1
	`, llicoID, cleanEmail).Scan(&existingID)
	if errSel == nil && existingID != "" {
		_, err := s.pool.Exec(ctx, `
			UPDATE academia_visites_llico
			SET visitant_nom = CASE WHEN $1 <> '' THEN $1 ELSE visitant_nom END,
			    num_obertures = num_obertures + 1,
			    ultima_visita_at = now()
			WHERE id = $2
		`, cleanNom, existingID)
		return err
	}

	_, err := s.pool.Exec(ctx, `
		INSERT INTO academia_visites_llico (llico_id, usuari_id, visitant_nom, visitant_email, origen, num_obertures, primera_visita_at, ultima_visita_at)
		VALUES ($1, NULL, $2, $3, 'magic_link', 1, now(), now())
	`, llicoID, cleanNom, cleanEmail)
	return err
}

func (s *PostgresStore) RecordAcademiaVideoProgres(ctx context.Context, llicoID, videoID string, usuariID *string, req models.AcademiaVideoProgressRequest) error {
	var dbDurada int
	errV := s.pool.QueryRow(ctx, `SELECT durada_segons FROM academia_videos WHERE id = $1 AND llico_id = $2`, videoID, llicoID).Scan(&dbDurada)
	if errV != nil {
		return fmt.Errorf("vídeo no trobat a la lliçó")
	}

	dur := req.DuradaSegons
	if dur <= 0 {
		dur = dbDurada
	} else if dbDurada <= 0 && dur > 0 {
		_, _ = s.pool.Exec(ctx, `UPDATE academia_videos SET durada_segons = $1 WHERE id = $2`, dur, videoID)
	}

	sec := req.UltimSegon
	if sec < 0 {
		sec = 0
	}
	pct := 0
	if dur > 0 {
		pct = int(math.Round(float64(sec) * 100.0 / float64(dur)))
		if pct > 100 {
			pct = 100
		}
	}
	isComp := pct >= 85
	resumeSec := sec
	if pct >= 98 {
		resumeSec = 0
	}

	if usuariID != nil && *usuariID != "" {
		_, err := s.pool.Exec(ctx, `
			INSERT INTO academia_progres_videos (
				video_id, llico_id, usuari_id, ultim_segon, max_segons_vistos, percentatge, completat, updated_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7, now())
			ON CONFLICT (video_id, usuari_id) WHERE usuari_id IS NOT NULL
			DO UPDATE SET
				ultim_segon = $4,
				max_segons_vistos = GREATEST(academia_progres_videos.max_segons_vistos, $5),
				percentatge = GREATEST(academia_progres_videos.percentatge, $6),
				completat = (academia_progres_videos.completat OR $7),
				updated_at = now()
		`, videoID, llicoID, *usuariID, resumeSec, sec, pct, isComp)
		return err
	}

	cleanEmail := strings.ToLower(strings.TrimSpace(req.VisitantEmail))
	cleanNom := strings.TrimSpace(req.VisitantNom)
	if cleanEmail == "" {
		return nil
	}

	var existingID string
	errSel := s.pool.QueryRow(ctx, `
		SELECT id FROM academia_progres_videos
		WHERE video_id = $1 AND usuari_id IS NULL AND LOWER(visitant_email) = $2
		LIMIT 1
	`, videoID, cleanEmail).Scan(&existingID)
	if errSel == nil && existingID != "" {
		_, err := s.pool.Exec(ctx, `
			UPDATE academia_progres_videos
			SET visitant_nom = CASE WHEN $1 <> '' THEN $1 ELSE visitant_nom END,
			    ultim_segon = $2,
			    max_segons_vistos = GREATEST(max_segons_vistos, $3),
			    percentatge = GREATEST(percentatge, $4),
			    completat = (completat OR $5),
			    updated_at = now()
			WHERE id = $6
		`, cleanNom, resumeSec, sec, pct, isComp, existingID)
		return err
	}

	_, err := s.pool.Exec(ctx, `
		INSERT INTO academia_progres_videos (
			video_id, llico_id, usuari_id, visitant_nom, visitant_email, ultim_segon, max_segons_vistos, percentatge, completat, updated_at
		) VALUES ($1, $2, NULL, $3, $4, $5, $6, $7, $8, now())
	`, videoID, llicoID, cleanNom, cleanEmail, resumeSec, sec, pct, isComp)
	return err
}

// ============================================================
// 4. Backoffice d'Analítica de Visualitzacions
// ============================================================

func (s *PostgresStore) GetAcademiaLlicoAnalitica(ctx context.Context, llicoID string) (*models.AcademiaLlicoAnaliticaResponse, error) {
	llico, err := s.GetAcademiaLlicoByID(ctx, llicoID, nil, "")
	if err != nil {
		return nil, err
	}

	// Carregar progrés de tots els vídeos d'aquesta lliçó
	progByUser := map[string]map[string]models.AcademiaVideoStatCell{}
	progByEmail := map[string]map[string]models.AcademiaVideoStatCell{}

	rowsP, errP := s.pool.Query(ctx, `
		SELECT video_id::text, usuari_id::text, LOWER(visitant_email), percentatge, completat, max_segons_vistos
		FROM academia_progres_videos
		WHERE llico_id = $1
	`, llicoID)
	if errP == nil {
		for rowsP.Next() {
			var vid, email string
			var uid *string
			var pct, maxS int
			var comp bool
			if err := rowsP.Scan(&vid, &uid, &email, &pct, &comp, &maxS); err == nil {
				cell := models.AcademiaVideoStatCell{Percentatge: pct, Completat: comp, MaxSegons: maxS}
				if uid != nil && *uid != "" {
					if progByUser[*uid] == nil {
						progByUser[*uid] = map[string]models.AcademiaVideoStatCell{}
					}
					progByUser[*uid][vid] = cell
				} else if email != "" {
					if progByEmail[email] == nil {
						progByEmail[email] = map[string]models.AcademiaVideoStatCell{}
					}
					progByEmail[email][vid] = cell
				}
			}
		}
		if err := rowsP.Err(); err != nil {
			rowsP.Close()
			return nil, err
		}
		rowsP.Close()
	}

	// 1. Visites internes (usuaris registrats)
	vistosInterns := []models.AcademiaViewerAnalyticsRow{}
	seenUserSet := map[string]bool{}
	completedTraineesCount := 0

	rowsVI, errVI := s.pool.Query(ctx, `
		SELECT vl.usuari_id::text, TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')), u.email, u.rol,
		       vl.origen, vl.num_obertures, COALESCE(vl.completada, FALSE), COALESCE(vl.checklist_completats, '{}'::text[]),
		       vl.primera_visita_at, vl.ultima_visita_at
		FROM academia_visites_llico vl
		JOIN usuaris u ON u.id = vl.usuari_id
		WHERE vl.llico_id = $1 AND vl.usuari_id IS NOT NULL
		ORDER BY vl.ultima_visita_at DESC
	`, llicoID)
	if errVI == nil {
		for rowsVI.Next() {
			var uid string
			var r models.AcademiaViewerAnalyticsRow
			var visitCompletada bool
			var chkDone []string
			if err := rowsVI.Scan(&uid, &r.Nom, &r.Email, &r.Rol, &r.Origen, &r.NumObertures, &visitCompletada, &chkDone, &r.PrimeraVisitaAt, &r.UltimaVisitaAt); err == nil {
				uCopy := uid
				r.UsuariID = &uCopy
				r.ChecklistCompletats = filterChecklistCompleted(chkDone, llico.Checklist)
				chkComplete := isChecklistComplete(llico.Checklist, r.ChecklistCompletats)
				r.ProgresPerVideo = progByUser[uid]
				if r.ProgresPerVideo == nil {
					r.ProgresPerVideo = map[string]models.AcademiaVideoStatCell{}
				}
				if len(llico.Videos) > 0 {
					sum := 0
					allDone := true
					for _, v := range llico.Videos {
						c := r.ProgresPerVideo[v.ID]
						sum += c.Percentatge
						if !c.Completat {
							allDone = false
						}
					}
					if visitCompletada && chkComplete {
						allDone = true
						r.MitjanaPct = 100
					} else {
						r.MitjanaPct = int(math.Round(float64(sum) / float64(len(llico.Videos))))
					}
					if allDone && chkComplete && r.Rol == "atleta" {
						completedTraineesCount++
					}
				} else {
					if visitCompletada && chkComplete {
						r.MitjanaPct = 100
						if r.Rol == "atleta" {
							completedTraineesCount++
						}
					} else if len(llico.Checklist) > 0 {
						r.MitjanaPct = int(math.Round(float64(len(r.ChecklistCompletats)) * 100.0 / float64(len(llico.Checklist))))
					} else {
						r.MitjanaPct = 0
					}
				}
				seenUserSet[uid] = true
				vistosInterns = append(vistosInterns, r)
			}
		}
		if err := rowsVI.Err(); err != nil {
			rowsVI.Close()
			return nil, err
		}
		rowsVI.Close()
	}

	// 2. Trainees actius pendents (atletes actius que encara no han obert la lliçó)
	pendents := []models.AcademiaPendingTraineeRow{}
	totalActiveAthletes := 0
	seenActiveAthletes := 0
	rowsAtl, errAtl := s.pool.Query(ctx, `
		SELECT u.id::text, TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')), u.email, COALESCE(en.nom, 'Sense entrenador')
		FROM usuaris u
		JOIN atletes a ON a.usuari_id = u.id
		LEFT JOIN entrenadors en ON en.id = a.entrenador_id
		WHERE u.actiu = TRUE AND u.rol = 'atleta'
		ORDER BY u.nom ASC, u.cognoms ASC
	`)
	if errAtl == nil {
		for rowsAtl.Next() {
			var p models.AcademiaPendingTraineeRow
			if err := rowsAtl.Scan(&p.UsuariID, &p.Nom, &p.Email, &p.EntrenadorNom); err == nil {
				totalActiveAthletes++
				if seenUserSet[p.UsuariID] {
					seenActiveAthletes++
				} else {
					pendents = append(pendents, p)
				}
			}
		}
		if err := rowsAtl.Err(); err != nil {
			rowsAtl.Close()
			return nil, err
		}
		rowsAtl.Close()
	}

	// 3. Visitants externs via Magic Link
	visitantsExterns := []models.AcademiaViewerAnalyticsRow{}
	rowsVE, errVE := s.pool.Query(ctx, `
		SELECT visitant_nom, visitant_email, origen, num_obertures, primera_visita_at, ultima_visita_at
		FROM academia_visites_llico
		WHERE llico_id = $1 AND usuari_id IS NULL
		ORDER BY ultima_visita_at DESC
	`, llicoID)
	if errVE == nil {
		for rowsVE.Next() {
			var r models.AcademiaViewerAnalyticsRow
			if err := rowsVE.Scan(&r.Nom, &r.Email, &r.Origen, &r.NumObertures, &r.PrimeraVisitaAt, &r.UltimaVisitaAt); err == nil {
				emLow := strings.ToLower(strings.TrimSpace(r.Email))
				r.ProgresPerVideo = progByEmail[emLow]
				if r.ProgresPerVideo == nil {
					r.ProgresPerVideo = map[string]models.AcademiaVideoStatCell{}
				}
				if len(llico.Videos) > 0 {
					sum := 0
					for _, v := range llico.Videos {
						sum += r.ProgresPerVideo[v.ID].Percentatge
					}
					r.MitjanaPct = int(math.Round(float64(sum) / float64(len(llico.Videos))))
				} else {
					r.MitjanaPct = 100
				}
				visitantsExterns = append(visitantsExterns, r)
			}
		}
		if err := rowsVE.Err(); err != nil {
			rowsVE.Close()
			return nil, err
		}
		rowsVE.Close()
	}

	return &models.AcademiaLlicoAnaliticaResponse{
		LlicoID:             llico.ID,
		Titol:               llico.Titol,
		TotalTraineesActius: totalActiveAthletes,
		TraineesVistos:      seenActiveAthletes,
		TraineesCompletats:  completedTraineesCount,
		TraineesPendents:    len(pendents),
		VisitantsMagicLink:  len(visitantsExterns),
		Videos:              llico.Videos,
		Checklist:           llico.Checklist,
		VistosInterns:       vistosInterns,
		PendentsInterns:     pendents,
		VisitantsExterns:    visitantsExterns,
	}, nil
}

func (s *PostgresStore) MarkAcademiaLlicoCompletada(ctx context.Context, llicoID, usuariID string, completada bool) error {
	var rawChecklist []byte
	if err := s.pool.QueryRow(ctx, `SELECT COALESCE(checklist, '[]'::jsonb) FROM academia_llicons WHERE id = $1`, llicoID).Scan(&rawChecklist); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return fmt.Errorf("lliçó no trobada")
		}
		return err
	}

	items := []models.AcademiaChecklistItem{}
	_ = json.Unmarshal(rawChecklist, &items)
	if completada && len(items) > 0 {
		var chkDone []string
		_ = s.pool.QueryRow(ctx, `
			SELECT COALESCE(checklist_completats, '{}'::text[])
			FROM academia_visites_llico
			WHERE llico_id = $1 AND usuari_id = $2
			LIMIT 1
		`, llicoID, usuariID).Scan(&chkDone)
		filtered := filterChecklistCompleted(chkDone, items)
		if len(filtered) < len(items) {
			return fmt.Errorf("cal marcar tots els punts del checklist abans de completar aquesta lliçó (%d/%d completats)", len(filtered), len(items))
		}
	}

	_, err := s.pool.Exec(ctx, `
		INSERT INTO academia_visites_llico (llico_id, usuari_id, origen, num_obertures, completada, completada_at, primera_visita_at, ultima_visita_at)
		VALUES ($1, $2, 'intern', 1, $3, CASE WHEN $3 THEN now() ELSE NULL END, now(), now())
		ON CONFLICT (llico_id, usuari_id) WHERE usuari_id IS NOT NULL
		DO UPDATE SET
			completada = $3,
			completada_at = CASE WHEN $3 THEN now() ELSE NULL END,
			entrenador_notificat_at = CASE WHEN $3 THEN academia_visites_llico.entrenador_notificat_at ELSE NULL END,
			ultima_visita_at = now()
	`, llicoID, usuariID, completada)
	if err != nil {
		return err
	}

	if completada {
		_, _ = s.pool.Exec(ctx, `
			INSERT INTO academia_progres_videos (
				video_id, llico_id, usuari_id, ultim_segon, max_segons_vistos, percentatge, completat, updated_at
			)
			SELECT v.id, v.llico_id, $2, v.durada_segons, v.durada_segons, 100, TRUE, now()
			FROM academia_videos v
			WHERE v.llico_id = $1
			ON CONFLICT (video_id, usuari_id) WHERE usuari_id IS NOT NULL
			DO UPDATE SET
				max_segons_vistos = GREATEST(academia_progres_videos.max_segons_vistos, EXCLUDED.max_segons_vistos),
				percentatge = 100,
				completat = TRUE,
				updated_at = now()
		`, llicoID, usuariID)
	} else {
		_, _ = s.pool.Exec(ctx, `
			UPDATE academia_progres_videos
			SET completat = FALSE, updated_at = now()
			WHERE llico_id = $1 AND usuari_id = $2
		`, llicoID, usuariID)
	}
	return nil
}

func (s *PostgresStore) UpdateAcademiaChecklistProgress(ctx context.Context, llicoID, usuariID string, completats []string) ([]string, error) {
	var rawChecklist []byte
	if err := s.pool.QueryRow(ctx, `SELECT COALESCE(checklist, '[]'::jsonb) FROM academia_llicons WHERE id = $1`, llicoID).Scan(&rawChecklist); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("lliçó no trobada")
		}
		return nil, err
	}

	items := []models.AcademiaChecklistItem{}
	_ = json.Unmarshal(rawChecklist, &items)
	filtered := filterChecklistCompleted(completats, items)
	incomplete := len(items) > 0 && len(filtered) < len(items)

	_, err := s.pool.Exec(ctx, `
		INSERT INTO academia_visites_llico (llico_id, usuari_id, origen, num_obertures, checklist_completats, primera_visita_at, ultima_visita_at)
		VALUES ($1, $2, 'intern', 1, $3, now(), now())
		ON CONFLICT (llico_id, usuari_id) WHERE usuari_id IS NOT NULL
		DO UPDATE SET
			checklist_completats = $3,
			completada = CASE WHEN $4 THEN FALSE ELSE academia_visites_llico.completada END,
			completada_at = CASE WHEN $4 THEN NULL ELSE academia_visites_llico.completada_at END,
			entrenador_notificat_at = CASE WHEN $4 THEN NULL ELSE academia_visites_llico.entrenador_notificat_at END,
			ultima_visita_at = now()
	`, llicoID, usuariID, filtered, incomplete)
	if err != nil {
		return nil, err
	}
	return filtered, nil
}

func (s *PostgresStore) CheckAcademiaLlicoAllVideosDone(ctx context.Context, llicoID, usuariID string) (bool, error) {
	var totalVideos, doneVideos int
	var rawChecklist []byte
	var chkDone []string
	if err := s.pool.QueryRow(ctx, `
		SELECT
			(SELECT COUNT(*) FROM academia_videos WHERE llico_id = $1),
			(SELECT COUNT(*) FROM academia_progres_videos WHERE llico_id = $1 AND usuari_id = $2 AND completat = TRUE),
			COALESCE((SELECT checklist FROM academia_llicons WHERE id = $1), '[]'::jsonb),
			COALESCE((SELECT checklist_completats FROM academia_visites_llico WHERE llico_id = $1 AND usuari_id = $2 LIMIT 1), '{}'::text[])
	`, llicoID, usuariID).Scan(&totalVideos, &doneVideos, &rawChecklist, &chkDone); err != nil {
		return false, err
	}
	if totalVideos <= 0 || doneVideos < totalVideos {
		return false, nil
	}
	items := []models.AcademiaChecklistItem{}
	_ = json.Unmarshal(rawChecklist, &items)
	return isChecklistComplete(items, chkDone), nil
}

func (s *PostgresStore) ClaimAcademiaCoachNotification(ctx context.Context, llicoID, usuariID string) (bool, error) {
	if _, err := s.pool.Exec(ctx, `
		INSERT INTO academia_visites_llico (llico_id, usuari_id, origen, num_obertures, primera_visita_at, ultima_visita_at)
		VALUES ($1, $2, 'intern', 1, now(), now())
		ON CONFLICT (llico_id, usuari_id) WHERE usuari_id IS NOT NULL
		DO NOTHING
	`, llicoID, usuariID); err != nil {
		return false, err
	}

	tag, err := s.pool.Exec(ctx, `
		UPDATE academia_visites_llico
		SET entrenador_notificat_at = now()
		WHERE llico_id = $1 AND usuari_id = $2 AND entrenador_notificat_at IS NULL
	`, llicoID, usuariID)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (s *PostgresStore) ResetAcademiaCoachNotification(ctx context.Context, llicoID, usuariID string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE academia_visites_llico
		SET entrenador_notificat_at = NULL
		WHERE llico_id = $1 AND usuari_id = $2
	`, llicoID, usuariID)
	return err
}
