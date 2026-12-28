package store

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"trainee-backend/internal/models"
)

type campDefaultQuestionSpec struct {
	Pregunta   string
	Tipus      string
	Opcions    *string
	Obligatori bool
}

func trainingCampDefaultQuestions() []campDefaultQuestionSpec {
	vegOpts := "VEGETARIANA,VEGANA,NO"
	siOpts := "SI"
	siNoOpts := "SI,NO"
	return []campDefaultQuestionSpec{
		{
			Pregunta:   "A QUIEN LLAMAMOS EN CASO DE EMERGENCIA? Nombre y apellido + telefono",
			Tipus:      "textarea",
			Opcions:    nil,
			Obligatori: true,
		},
		{
			Pregunta:   "ERES ALERGICO/A A ALGUN MEDICAMENTO?",
			Tipus:      "textarea",
			Opcions:    nil,
			Obligatori: true,
		},
		{
			Pregunta:   "ERES ALÉRGICO/A O TIENES INTOLERANCIA A ALGÚN ALIMENTO??",
			Tipus:      "textarea",
			Opcions:    nil,
			Obligatori: true,
		},
		{
			Pregunta:   "NECESITAS ALIMENTACIÓN VEGETARIANA O VEGANA?",
			Tipus:      "select",
			Opcions:    &vegOpts,
			Obligatori: true,
		},
		{
			Pregunta:   "1- He leído y acepto condiciones de participación",
			Tipus:      "select",
			Opcions:    &siOpts,
			Obligatori: true,
		},
		{
			Pregunta:   "2- He leído y acepto el tratamiento de datos personales",
			Tipus:      "select",
			Opcions:    &siOpts,
			Obligatori: true,
		},
		{
			Pregunta:   "3- He leído y acepto derechos de imagen",
			Tipus:      "select",
			Opcions:    &siOpts,
			Obligatori: true,
		},
		{
			Pregunta:   "3.1- Consiento el uso de mi imagen para fines promocionales o publicitarios",
			Tipus:      "select",
			Opcions:    &siNoOpts,
			Obligatori: true,
		},
		{
			Pregunta:   "4- He leído y acepto el descargo de responsabilidad y aptitud física",
			Tipus:      "select",
			Opcions:    &siOpts,
			Obligatori: true,
		},
		{
			Pregunta:   "5- He leído y acepto las condiciones de inscripción, pago y cancelación",
			Tipus:      "select",
			Opcions:    &siOpts,
			Obligatori: true,
		},
	}
}

func (s *PostgresStore) loadNivellsByCampID(ctx context.Context, campID string) ([]models.ClubTrainingCampNivell, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT n.id, n.training_camp_id, n.nom, n.descripcio, n.color_hex, n.distancia_km::float8,
		       n.desnivell_positiu, n.gpx_r2_key, n.gpx_url, n.enllac_extern, n.ordre,
		       (SELECT COUNT(*) FROM club_training_camp_inscripcions i
		        WHERE i.nivell_id = n.id AND i.estat = 'confirmat') AS total_inscrits
		FROM club_training_camp_nivells n
		WHERE n.training_camp_id = $1
		ORDER BY n.ordre ASC, n.created_at ASC
	`, campID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.ClubTrainingCampNivell{}
	for rows.Next() {
		var n models.ClubTrainingCampNivell
		if err := rows.Scan(
			&n.ID, &n.TrainingCampID, &n.Nom, &n.Descripcio, &n.ColorHex, &n.DistanciaKm,
			&n.DesnivellPositiu, &n.GpxR2Key, &n.GpxURL, &n.EnllacExtern, &n.Ordre, &n.TotalInscrits,
		); err != nil {
			return nil, err
		}
		list = append(list, n)
	}
	return list, rows.Err()
}

func (s *PostgresStore) loadEntrenadorsByCampID(ctx context.Context, campID string) ([]models.ClubTrainingCampEntrenador, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT ce.id, ce.training_camp_id, ce.entrenador_id::text, en.nom, ce.percentatge::float8
		FROM club_training_camp_entrenadors ce
		JOIN entrenadors en ON en.id = ce.entrenador_id
		WHERE ce.training_camp_id = $1
		ORDER BY ce.percentatge DESC, en.nom ASC
	`, campID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.ClubTrainingCampEntrenador{}
	for rows.Next() {
		var e models.ClubTrainingCampEntrenador
		if err := rows.Scan(&e.ID, &e.TrainingCampID, &e.EntrenadorID, &e.EntrenadorNom, &e.Percentatge); err != nil {
			return nil, err
		}
		list = append(list, e)
	}
	return list, rows.Err()
}

func (s *PostgresStore) loadNivellsByCampIDs(ctx context.Context, campIDs []string) (map[string][]models.ClubTrainingCampNivell, error) {
	result := make(map[string][]models.ClubTrainingCampNivell, len(campIDs))
	if len(campIDs) == 0 {
		return result, nil
	}
	rows, err := s.pool.Query(ctx, `
		SELECT n.id, n.training_camp_id, n.nom, n.descripcio, n.color_hex, n.distancia_km::float8,
		       n.desnivell_positiu, n.gpx_r2_key, n.gpx_url, n.enllac_extern, n.ordre,
		       (SELECT COUNT(*) FROM club_training_camp_inscripcions i
		        WHERE i.nivell_id = n.id AND i.estat = 'confirmat') AS total_inscrits
		FROM club_training_camp_nivells n
		WHERE n.training_camp_id = ANY($1::uuid[])
		ORDER BY n.ordre ASC, n.created_at ASC
	`, campIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var n models.ClubTrainingCampNivell
		if err := rows.Scan(
			&n.ID, &n.TrainingCampID, &n.Nom, &n.Descripcio, &n.ColorHex, &n.DistanciaKm,
			&n.DesnivellPositiu, &n.GpxR2Key, &n.GpxURL, &n.EnllacExtern, &n.Ordre, &n.TotalInscrits,
		); err != nil {
			return nil, err
		}
		result[n.TrainingCampID] = append(result[n.TrainingCampID], n)
	}
	return result, rows.Err()
}

func (s *PostgresStore) loadEntrenadorsByCampIDs(ctx context.Context, campIDs []string) (map[string][]models.ClubTrainingCampEntrenador, error) {
	result := make(map[string][]models.ClubTrainingCampEntrenador, len(campIDs))
	if len(campIDs) == 0 {
		return result, nil
	}
	rows, err := s.pool.Query(ctx, `
		SELECT ce.id, ce.training_camp_id, ce.entrenador_id::text, en.nom, ce.percentatge::float8
		FROM club_training_camp_entrenadors ce
		JOIN entrenadors en ON en.id = ce.entrenador_id
		WHERE ce.training_camp_id = ANY($1::uuid[])
		ORDER BY ce.percentatge DESC, en.nom ASC
	`, campIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var e models.ClubTrainingCampEntrenador
		if err := rows.Scan(&e.ID, &e.TrainingCampID, &e.EntrenadorID, &e.EntrenadorNom, &e.Percentatge); err != nil {
			return nil, err
		}
		result[e.TrainingCampID] = append(result[e.TrainingCampID], e)
	}
	return result, rows.Err()
}

func (s *PostgresStore) ListClubTrainingCamps(ctx context.Context, includeDrafts bool, viewerUserID *string) ([]models.ClubTrainingCamp, error) {
	whereClause := ""
	if !includeDrafts {
		whereClause = "WHERE c.estat <> 'esborrany'"
	}
	var viewerArg interface{}
	if viewerUserID != nil && *viewerUserID != "" {
		viewerArg = *viewerUserID
	}

	rows, err := s.pool.Query(ctx, fmt.Sprintf(`
		SELECT c.id, c.titol, c.descripcio, c.esport,
		       TO_CHAR(c.data_inici, 'YYYY-MM-DD'), TO_CHAR(c.data_fi, 'YYYY-MM-DD'),
		       c.ubicacio, c.google_maps_url, c.limit_places, c.estat,
		       c.public_token, c.portada_r2_key, c.portada_url,
		       c.article_id::text, COALESCE(ar.nom, ''),
		       c.unitat_negoci_id::text, COALESCE(un.nom, ''),
		       c.preu_base::float8,
		       CASE WHEN COALESCE(c.preu_final, 0) <> 0 THEN c.preu_final::float8 ELSE ROUND((c.preu_base * (1.0 + COALESCE(c.iva_percentatge, 21.00) / 100.0))::numeric, 2)::float8 END,
		       COALESCE(c.iva_percentatge, 21.00)::float8,
		       c.form_id::text, c.creat_per::text,
		       c.created_at, c.updated_at,
		       (SELECT COUNT(*) FROM club_training_camp_inscripcions i WHERE i.training_camp_id = c.id AND i.estat = 'confirmat') AS total_inscrits,
		       (SELECT COUNT(*) FROM club_training_camp_inscripcions i WHERE i.training_camp_id = c.id AND i.estat = 'confirmat' AND i.tipus = 'intern') AS inscrits_interns,
		       (SELECT COUNT(*) FROM club_training_camp_inscripcions i WHERE i.training_camp_id = c.id AND i.estat = 'confirmat' AND i.tipus = 'extern') AS inscrits_externs,
		       (SELECT COUNT(*) FROM club_training_camp_fotos f WHERE f.training_camp_id = c.id) AS total_fotos,
		       COALESCE((
		           SELECT SUM(GREATEST(0, ce.cotxe_places_totals - (
		               SELECT COUNT(*) FROM club_carpool_entries p
		               WHERE p.cotxe_entry_id = ce.id AND p.transport_tipus = 'passatger' AND p.estat_solicitud = 'acceptat'
		           )))
		           FROM club_carpool_entries ce
		           WHERE ce.event_tipus = 'training_camp' AND ce.event_id = c.id AND ce.transport_tipus = 'ofereix_cotxe'
		       ), 0) AS places_cotxe_lliures,
		       (SELECT COUNT(*) FROM club_carpool_entries ce
		        WHERE ce.event_tipus = 'training_camp' AND ce.event_id = c.id AND ce.transport_tipus = 'pendent_cotxe') AS pendents_cotxe_count,
		       CASE WHEN $1::uuid IS NULL THEN FALSE ELSE EXISTS(
		           SELECT 1 FROM club_training_camp_inscripcions i
		           WHERE i.training_camp_id = c.id AND i.usuari_id = $1::uuid AND i.estat = 'confirmat'
		       ) END AS meu_inscrit
		FROM club_training_camps c
		LEFT JOIN fin_articles ar ON ar.id = c.article_id
		LEFT JOIN fin_unitats_negoci un ON un.id = c.unitat_negoci_id
		%s
		ORDER BY c.data_inici DESC, c.created_at DESC
	`, whereClause), viewerArg)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.ClubTrainingCamp{}
	for rows.Next() {
		var it models.ClubTrainingCamp
		if err := rows.Scan(
			&it.ID, &it.Titol, &it.Descripcio, &it.Esport,
			&it.DataInici, &it.DataFi,
			&it.Ubicacio, &it.GoogleMapsURL, &it.LimitPlaces, &it.Estat,
			&it.PublicToken, &it.PortadaR2Key, &it.PortadaURL,
			&it.ArticleID, &it.ArticleNom, &it.UnitatNegociID, &it.UnitatNegociNom,
			&it.PreuBase, &it.PreuFinal, &it.IvaPercentatge, &it.FormID, &it.CreatPer,
			&it.CreatedAt, &it.UpdatedAt,
			&it.TotalInscrits, &it.InscritsInterns, &it.InscritsExterns,
			&it.TotalFotos, &it.PlacesCotxeLliures, &it.PendentsCotxeCount,
			&it.MeuInscrit,
		); err != nil {
			return nil, err
		}
		list = append(list, it)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	campIDs := make([]string, len(list))
	for i := range list {
		campIDs[i] = list[i].ID
	}
	nivsByCamp, errN := s.loadNivellsByCampIDs(ctx, campIDs)
	coachesByCamp, errE := s.loadEntrenadorsByCampIDs(ctx, campIDs)
	for i := range list {
		if errN == nil {
			if nivs := nivsByCamp[list[i].ID]; nivs != nil {
				list[i].Nivells = nivs
			} else {
				list[i].Nivells = []models.ClubTrainingCampNivell{}
			}
		} else {
			list[i].Nivells = []models.ClubTrainingCampNivell{}
		}
		if errE == nil {
			if coaches := coachesByCamp[list[i].ID]; coaches != nil {
				list[i].Entrenadors = coaches
			} else {
				list[i].Entrenadors = []models.ClubTrainingCampEntrenador{}
			}
		} else {
			list[i].Entrenadors = []models.ClubTrainingCampEntrenador{}
		}
	}
	return list, nil
}

func (s *PostgresStore) getClubTrainingCampHeader(ctx context.Context, whereSQL string, arg interface{}, viewerUserID *string) (*models.ClubTrainingCamp, error) {
	var viewerArg interface{}
	if viewerUserID != nil && *viewerUserID != "" {
		viewerArg = *viewerUserID
	}
	var it models.ClubTrainingCamp
	err := s.pool.QueryRow(ctx, fmt.Sprintf(`
		SELECT c.id, c.titol, c.descripcio, c.esport,
		       TO_CHAR(c.data_inici, 'YYYY-MM-DD'), TO_CHAR(c.data_fi, 'YYYY-MM-DD'),
		       c.ubicacio, c.google_maps_url, c.limit_places, c.estat,
		       c.public_token, c.portada_r2_key, c.portada_url,
		       c.article_id::text, COALESCE(ar.nom, ''),
		       c.unitat_negoci_id::text, COALESCE(un.nom, ''),
		       c.preu_base::float8,
		       CASE WHEN COALESCE(c.preu_final, 0) <> 0 THEN c.preu_final::float8 ELSE ROUND((c.preu_base * (1.0 + COALESCE(c.iva_percentatge, 21.00) / 100.0))::numeric, 2)::float8 END,
		       COALESCE(c.iva_percentatge, 21.00)::float8,
		       c.form_id::text, c.creat_per::text,
		       c.created_at, c.updated_at,
		       (SELECT COUNT(*) FROM club_training_camp_inscripcions i WHERE i.training_camp_id = c.id AND i.estat = 'confirmat') AS total_inscrits,
		       (SELECT COUNT(*) FROM club_training_camp_inscripcions i WHERE i.training_camp_id = c.id AND i.estat = 'confirmat' AND i.tipus = 'intern') AS inscrits_interns,
		       (SELECT COUNT(*) FROM club_training_camp_inscripcions i WHERE i.training_camp_id = c.id AND i.estat = 'confirmat' AND i.tipus = 'extern') AS inscrits_externs,
		       (SELECT COUNT(*) FROM club_training_camp_fotos f WHERE f.training_camp_id = c.id) AS total_fotos,
		       COALESCE((
		           SELECT SUM(GREATEST(0, ce.cotxe_places_totals - (
		               SELECT COUNT(*) FROM club_carpool_entries p
		               WHERE p.cotxe_entry_id = ce.id AND p.transport_tipus = 'passatger' AND p.estat_solicitud = 'acceptat'
		           )))
		           FROM club_carpool_entries ce
		           WHERE ce.event_tipus = 'training_camp' AND ce.event_id = c.id AND ce.transport_tipus = 'ofereix_cotxe'
		       ), 0) AS places_cotxe_lliures,
		       (SELECT COUNT(*) FROM club_carpool_entries ce
		        WHERE ce.event_tipus = 'training_camp' AND ce.event_id = c.id AND ce.transport_tipus = 'pendent_cotxe') AS pendents_cotxe_count,
		       CASE WHEN $2::uuid IS NULL THEN FALSE ELSE EXISTS(
		           SELECT 1 FROM club_training_camp_inscripcions i
		           WHERE i.training_camp_id = c.id AND i.usuari_id = $2::uuid AND i.estat = 'confirmat'
		       ) END AS meu_inscrit
		FROM club_training_camps c
		LEFT JOIN fin_articles ar ON ar.id = c.article_id
		LEFT JOIN fin_unitats_negoci un ON un.id = c.unitat_negoci_id
		WHERE %s
	`, whereSQL), arg, viewerArg).Scan(
		&it.ID, &it.Titol, &it.Descripcio, &it.Esport,
		&it.DataInici, &it.DataFi,
		&it.Ubicacio, &it.GoogleMapsURL, &it.LimitPlaces, &it.Estat,
		&it.PublicToken, &it.PortadaR2Key, &it.PortadaURL,
		&it.ArticleID, &it.ArticleNom, &it.UnitatNegociID, &it.UnitatNegociNom,
		&it.PreuBase, &it.PreuFinal, &it.IvaPercentatge, &it.FormID, &it.CreatPer,
		&it.CreatedAt, &it.UpdatedAt,
		&it.TotalInscrits, &it.InscritsInterns, &it.InscritsExterns,
		&it.TotalFotos, &it.PlacesCotxeLliures, &it.PendentsCotxeCount,
		&it.MeuInscrit,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("training camp no trobat")
		}
		return nil, err
	}

	nivs, _ := s.loadNivellsByCampID(ctx, it.ID)
	if nivs == nil {
		nivs = []models.ClubTrainingCampNivell{}
	}
	it.Nivells = nivs

	coaches, _ := s.loadEntrenadorsByCampID(ctx, it.ID)
	if coaches == nil {
		coaches = []models.ClubTrainingCampEntrenador{}
	}
	it.Entrenadors = coaches
	return &it, nil
}

func (s *PostgresStore) buildClubTrainingCampDetail(ctx context.Context, whereSQL, arg string, viewerUserID *string, viewerEmail, manageToken string, isCoach bool) (*models.ClubTrainingCampDetailResponse, error) {
	camp, err := s.getClubTrainingCampHeader(ctx, whereSQL, arg, viewerUserID)
	if err != nil {
		return nil, err
	}

	resp := &models.ClubTrainingCampDetailResponse{
		Camp:          *camp,
		Participants:  []models.ClubTrainingCampParticipantPublic{},
		FormQuestions: []models.FormQuestion{},
		Fotos:         []models.ClubTrainingCampFoto{},
	}

	// Participants resumits
	partRows, err := s.pool.Query(ctx, `
		SELECT i.nom, i.cognoms, i.tipus, i.nivell_id::text, COALESCE(n.nom, ''), i.poblacio
		FROM club_training_camp_inscripcions i
		LEFT JOIN club_training_camp_nivells n ON n.id = i.nivell_id
		WHERE i.training_camp_id = $1 AND i.estat = 'confirmat'
		ORDER BY i.created_at ASC
	`, camp.ID)
	if err == nil {
		for partRows.Next() {
			var nom, cognoms, tipus, nivNom, pob string
			var nivID *string
			if partRows.Scan(&nom, &cognoms, &tipus, &nivID, &nivNom, &pob) == nil {
				resp.Participants = append(resp.Participants, models.ClubTrainingCampParticipantPublic{
					NomCurt:   formatNomCurt(nom, cognoms),
					Tipus:     tipus,
					NivellID:  nivID,
					NivellNom: nivNom,
					Poblacio:  pob,
				})
			}
		}
		if err := partRows.Err(); err != nil {
			partRows.Close()
			return nil, err
		}
		partRows.Close()
	}

	// Preguntes del formulari vinculat
	if camp.FormID != nil && *camp.FormID != "" {
		if qs, errQ := s.getFormQuestions(ctx, *camp.FormID); errQ == nil && qs != nil {
			resp.FormQuestions = qs
		}
	}

	// Pròpia inscripció (per sessió o manage_token)
	var meva models.ClubTrainingCampInscripcio
	var foundMeva bool
	if viewerUserID != nil && *viewerUserID != "" {
		errM := s.pool.QueryRow(ctx, `
			SELECT i.id, i.training_camp_id, i.tipus, i.usuari_id::text, i.extern_id::text,
			       i.nom, i.cognoms, i.email, i.telefon, i.poblacio,
			       i.nivell_id::text, COALESCE(n.nom, ''), i.form_response_id::text,
			       i.factura_venda_id::text, i.manage_token, i.estat, i.created_at, i.updated_at
			FROM club_training_camp_inscripcions i
			LEFT JOIN club_training_camp_nivells n ON n.id = i.nivell_id
			WHERE i.training_camp_id = $1 AND i.usuari_id = $2::uuid AND i.estat = 'confirmat'
			LIMIT 1
		`, camp.ID, *viewerUserID).Scan(
			&meva.ID, &meva.TrainingCampID, &meva.Tipus, &meva.UsuariID, &meva.ExternID,
			&meva.Nom, &meva.Cognoms, &meva.Email, &meva.Telefon, &meva.Poblacio,
			&meva.NivellID, &meva.NivellNom, &meva.FormResponseID,
			&meva.FacturaVendaID, &meva.ManageToken, &meva.Estat, &meva.CreatedAt, &meva.UpdatedAt,
		)
		if errM == nil {
			foundMeva = true
		}
	} else if strings.TrimSpace(manageToken) != "" {
		errM := s.pool.QueryRow(ctx, `
			SELECT i.id, i.training_camp_id, i.tipus, i.usuari_id::text, i.extern_id::text,
			       i.nom, i.cognoms, i.email, i.telefon, i.poblacio,
			       i.nivell_id::text, COALESCE(n.nom, ''), i.form_response_id::text,
			       i.factura_venda_id::text, i.manage_token, i.estat, i.created_at, i.updated_at
			FROM club_training_camp_inscripcions i
			LEFT JOIN club_training_camp_nivells n ON n.id = i.nivell_id
			WHERE i.training_camp_id = $1 AND i.manage_token = $2 AND i.estat = 'confirmat'
			LIMIT 1
		`, camp.ID, strings.TrimSpace(manageToken)).Scan(
			&meva.ID, &meva.TrainingCampID, &meva.Tipus, &meva.UsuariID, &meva.ExternID,
			&meva.Nom, &meva.Cognoms, &meva.Email, &meva.Telefon, &meva.Poblacio,
			&meva.NivellID, &meva.NivellNom, &meva.FormResponseID,
			&meva.FacturaVendaID, &meva.ManageToken, &meva.Estat, &meva.CreatedAt, &meva.UpdatedAt,
		)
		if errM == nil {
			foundMeva = true
		}
	}

	if foundMeva {
		if meva.FormResponseID != nil && *meva.FormResponseID != "" {
			respostesMap := map[string]string{}
			aRows, errA := s.pool.Query(ctx, `
				SELECT question_id::text, COALESCE(valor, '')
				FROM form_answers WHERE response_id = $1::uuid
			`, *meva.FormResponseID)
			if errA == nil {
				for aRows.Next() {
					var qid, val string
					if aRows.Scan(&qid, &val) == nil {
						respostesMap[qid] = val
					}
				}
				if err := aRows.Err(); err != nil {
					aRows.Close()
					return nil, err
				}
				aRows.Close()
			}
			meva.Respostes = respostesMap
		}
		resp.MevaInscripcio = &meva
	}

	fotos, errF := s.ListClubCampFotos(ctx, camp.ID, viewerUserID, viewerEmail, isCoach)
	if errF == nil && fotos != nil {
		resp.Fotos = fotos
	}
	return resp, nil
}

func (s *PostgresStore) GetClubTrainingCampDetailByID(ctx context.Context, id string, viewerUserID *string, viewerEmail, manageToken string, isCoach bool) (*models.ClubTrainingCampDetailResponse, error) {
	return s.buildClubTrainingCampDetail(ctx, "c.id = $1", id, viewerUserID, viewerEmail, manageToken, isCoach)
}

func (s *PostgresStore) GetClubTrainingCampDetailByPublicToken(ctx context.Context, token string, viewerUserID *string, viewerEmail, manageToken string, isCoach bool) (*models.ClubTrainingCampDetailResponse, error) {
	return s.buildClubTrainingCampDetail(ctx, "c.public_token = $1", token, viewerUserID, viewerEmail, manageToken, isCoach)
}

func (s *PostgresStore) syncCampNivellsTx(ctx context.Context, tx pgx.Tx, campID string, inputs []models.UpsertClubCampNivellInput) ([]string, error) {
	oldRows, err := tx.Query(ctx, `SELECT id, gpx_r2_key FROM club_training_camp_nivells WHERE training_camp_id = $1`, campID)
	if err != nil {
		return nil, err
	}
	oldMap := map[string]string{}
	for oldRows.Next() {
		var oid, gpxKey string
		if err := oldRows.Scan(&oid, &gpxKey); err != nil {
			oldRows.Close()
			return nil, err
		}
		oldMap[oid] = gpxKey
	}
	if err := oldRows.Err(); err != nil {
		oldRows.Close()
		return nil, err
	}
	oldRows.Close()

	var removedKeys []string
	keptIDs := map[string]bool{}
	for idx, m := range inputs {
		nom := strings.TrimSpace(m.Nom)
		if nom == "" {
			continue
		}
		ordre := m.Ordre
		if ordre <= 0 {
			ordre = idx + 1
		}
		color := strings.TrimSpace(m.ColorHex)
		if color == "" {
			color = defaultTeamCompColors[idx%len(defaultTeamCompColors)]
		}

		if m.ID != "" {
			if oldKey, ok := oldMap[m.ID]; ok {
				if oldKey != "" && oldKey != m.GpxR2Key {
					removedKeys = append(removedKeys, oldKey)
				}
				_, err = tx.Exec(ctx, `
					UPDATE club_training_camp_nivells
					SET nom = $1, descripcio = $2, color_hex = $3, distancia_km = $4,
					    desnivell_positiu = $5, gpx_r2_key = $6, gpx_url = $7, enllac_extern = $8, ordre = $9
					WHERE id = $10 AND training_camp_id = $11
				`, nom, strings.TrimSpace(m.Descripcio), color, m.DistanciaKm,
					m.DesnivellPositiu, strings.TrimSpace(m.GpxR2Key), strings.TrimSpace(m.GpxURL), strings.TrimSpace(m.EnllacExtern), ordre,
					m.ID, campID)
				if err != nil {
					return nil, err
				}
				keptIDs[m.ID] = true
				continue
			}
		}

		_, err = tx.Exec(ctx, `
			INSERT INTO club_training_camp_nivells
				(training_camp_id, nom, descripcio, color_hex, distancia_km, desnivell_positiu, gpx_r2_key, gpx_url, enllac_extern, ordre)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		`, campID, nom, strings.TrimSpace(m.Descripcio), color, m.DistanciaKm,
			m.DesnivellPositiu, strings.TrimSpace(m.GpxR2Key), strings.TrimSpace(m.GpxURL), strings.TrimSpace(m.EnllacExtern), ordre)
		if err != nil {
			return nil, err
		}
	}

	for oid, oldKey := range oldMap {
		if !keptIDs[oid] {
			if oldKey != "" {
				removedKeys = append(removedKeys, oldKey)
			}
			if _, err := tx.Exec(ctx, `DELETE FROM club_training_camp_nivells WHERE id = $1`, oid); err != nil {
				return nil, err
			}
		}
	}
	return removedKeys, nil
}

func validateAndReplaceCampEntrenadorsTx(ctx context.Context, tx pgx.Tx, campID string, coaches []models.UpsertClubCampEntrenadorInput) error {
	var totalPct float64
	seen := map[string]bool{}
	for _, e := range coaches {
		if e.EntrenadorID == "" {
			continue
		}
		if seen[e.EntrenadorID] {
			return fmt.Errorf("hi ha un entrenador repetit al repartiment")
		}
		seen[e.EntrenadorID] = true
		if e.Percentatge <= 0 || e.Percentatge > 100 {
			return fmt.Errorf("el percentatge de cada entrenador ha d'estar entre 0.01%% i 100%%")
		}
		totalPct += e.Percentatge
	}
	if totalPct > 100.01 {
		return fmt.Errorf("la suma de percentatges dels entrenadors (%.1f%%) no pot superar el 100%%", totalPct)
	}

	if _, err := tx.Exec(ctx, `DELETE FROM club_training_camp_entrenadors WHERE training_camp_id = $1`, campID); err != nil {
		return err
	}
	for _, e := range coaches {
		if e.EntrenadorID == "" {
			continue
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO club_training_camp_entrenadors (training_camp_id, entrenador_id, percentatge)
			VALUES ($1, $2::uuid, $3)
		`, campID, e.EntrenadorID, e.Percentatge); err != nil {
			return err
		}
	}
	return nil
}

func (s *PostgresStore) createTrainingCampFormTx(ctx context.Context, tx pgx.Tx, campTitol string) (string, error) {
	baseTitle := fmt.Sprintf("Inscripció Camp · %s", strings.TrimSpace(campTitol))
	title := baseTitle
	for i := 2; i < 50; i++ {
		var exists bool
		_ = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM forms WHERE LOWER(titol) = LOWER($1))`, title).Scan(&exists)
		if !exists {
			break
		}
		title = fmt.Sprintf("%s (%d)", baseTitle, i)
	}

	var formID string
	err := tx.QueryRow(ctx, `
		INSERT INTO forms (titol, descripcio, imatges, tags, actiu, notificar_entrenadors)
		VALUES ($1, $2, '{}'::text[], ARRAY['training-camp'], TRUE, TRUE)
		RETURNING id::text
	`, title, "Formulari mèdic, d'al·lèrgies i consentiments legals generat automàticament per al Training Camp "+campTitol).Scan(&formID)
	if err != nil {
		return "", err
	}

	for idx, q := range trainingCampDefaultQuestions() {
		if _, err := tx.Exec(ctx, `
			INSERT INTO form_questions (form_id, pregunta, tipus, opcions, obligatori, ordre, imatges)
			VALUES ($1::uuid, $2, $3, $4, $5, $6, '{}'::text[])
		`, formID, q.Pregunta, q.Tipus, q.Opcions, q.Obligatori, idx+1); err != nil {
			return "", err
		}
	}
	return formID, nil
}

func (s *PostgresStore) resolveDefaultCampUnitatID(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}) string {
	var unID string
	if err := q.QueryRow(ctx, `SELECT id::text FROM fin_unitats_negoci WHERE codi = 'CAMP' LIMIT 1`).Scan(&unID); err == nil && unID != "" {
		return unID
	}
	if err := q.QueryRow(ctx, `SELECT id::text FROM fin_unitats_negoci WHERE activa = TRUE ORDER BY ordre ASC LIMIT 1`).Scan(&unID); err == nil && unID != "" {
		return unID
	}
	if err := q.QueryRow(ctx, `SELECT id::text FROM fin_unitats_negoci ORDER BY created_at ASC LIMIT 1`).Scan(&unID); err == nil && unID != "" {
		return unID
	}
	return ""
}

func (s *PostgresStore) resolveCampFinanceDefaults(ctx context.Context, req *models.UpsertClubTrainingCampRequest) {
	ivaPct := 21.0
	if req.IvaPercentatge != nil && *req.IvaPercentatge >= 0 {
		ivaPct = roundCurrency(*req.IvaPercentatge)
	}
	if req.ArticleID != nil && strings.TrimSpace(*req.ArticleID) != "" {
		var artUN string
		var artPreuBase, artPreuFinal, artIva float64
		if err := s.pool.QueryRow(ctx, `
			SELECT unitat_negoci_id::text, preu_base::float8,
			       CASE WHEN preu_final <> 0 THEN preu_final::float8 ELSE ROUND((preu_base * (1.0 + iva_percentatge / 100.0))::numeric, 2)::float8 END,
			       iva_percentatge::float8
			FROM fin_articles WHERE id = $1::uuid
		`, strings.TrimSpace(*req.ArticleID)).Scan(&artUN, &artPreuBase, &artPreuFinal, &artIva); err == nil {
			if req.UnitatNegociID == nil || strings.TrimSpace(*req.UnitatNegociID) == "" {
				req.UnitatNegociID = &artUN
			}
			if req.IvaPercentatge == nil {
				ivaPct = roundCurrency(artIva)
			}
			if req.PreuFinal <= 0 && req.PreuBase <= 0 && artPreuFinal > 0 {
				req.PreuFinal = artPreuFinal
				req.PreuBase = artPreuBase
			}
		}
	}
	if req.PreuFinal > 0 || req.PreuBase == 0 {
		pvp := roundCurrency(req.PreuFinal)
		if pvp < 0 {
			pvp = 0
		}
		req.PreuFinal = pvp
		req.PreuBase = roundCurrency(pvp / (1.0 + ivaPct/100.0))
	} else {
		if req.PreuBase < 0 {
			req.PreuBase = 0
		}
		req.PreuBase = roundCurrency(req.PreuBase)
		req.PreuFinal = roundCurrency(req.PreuBase * (1.0 + ivaPct/100.0))
	}
	req.IvaPercentatge = &ivaPct

	if req.UnitatNegociID == nil || strings.TrimSpace(*req.UnitatNegociID) == "" {
		if unID := s.resolveDefaultCampUnitatID(ctx, s.pool); unID != "" {
			req.UnitatNegociID = &unID
		}
	}
}

func (s *PostgresStore) createTrainingCampArticleQ(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, titol string, unitatNegociID *string, preuFinal float64, ivaPct float64) (string, error) {
	unitatID := ""
	if unitatNegociID != nil {
		unitatID = strings.TrimSpace(*unitatNegociID)
	}
	if unitatID == "" {
		unitatID = s.resolveDefaultCampUnitatID(ctx, q)
	}
	if unitatID == "" {
		return "", fmt.Errorf("no hi ha cap unitat de negoci configurada a Finances per crear l'article del camp")
	}

	cleanTitle := strings.TrimSpace(titol)
	nom := "Training Camp"
	descripcio := "Inscripció a Training Camp del Club"
	if cleanTitle != "" {
		nom = "Training Camp · " + cleanTitle
		descripcio = "Inscripció al Training Camp: " + cleanTitle
	}
	codi := strings.ToUpper(generateClubToken("CAMP-", 3))

	if preuFinal < 0 {
		preuFinal = 0
	}
	if ivaPct < 0 {
		ivaPct = 21.0
	}
	iva := roundCurrency(ivaPct)
	pvp := roundCurrency(preuFinal)
	base := roundCurrency(pvp / (1.0 + iva/100.0))

	var articleID string
	err := q.QueryRow(ctx, `
		INSERT INTO fin_articles (
			codi, nom, descripcio, tipus, categoria, es_recurrent, periodicitat_mesos,
			unitat_negoci_id, preu_base, preu_final, iva_percentatge, irpf_percentatge,
			causa_exempcio, comissionable, actiu
		) VALUES (
			$1, $2, $3, 'venda', 'training_camp', FALSE, NULL,
			$4::uuid, $5, $6, $7, 0.00,
			'', TRUE, TRUE
		)
		RETURNING id::text
	`, codi, nom, descripcio, unitatID, base, pvp, iva).Scan(&articleID)
	if err != nil {
		return "", err
	}
	return articleID, nil
}

func normalizeCampEstat(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "obert":
		return "oberta"
	case "tancat", "ple":
		return "tancada"
	case "realitzat":
		return "realitzada"
	default:
		return strings.ToLower(strings.TrimSpace(raw))
	}
}

func (s *PostgresStore) CreateClubTrainingCamp(ctx context.Context, req models.UpsertClubTrainingCampRequest, creatPer *string) (*models.ClubTrainingCamp, error) {
	req.Estat = normalizeCampEstat(req.Estat)
	if !isValidSortidaEstat(req.Estat) {
		return nil, fmt.Errorf("estat del training camp no vàlid")
	}
	esport := strings.TrimSpace(req.Esport)
	if esport == "" {
		esport = "Trail Running"
	}
	s.resolveCampFinanceDefaults(ctx, &req)
	token := generateClubToken("tc_", 9)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	formID, err := s.createTrainingCampFormTx(ctx, tx, req.Titol)
	if err != nil {
		return nil, fmt.Errorf("error creant formulari automàtic del camp: %w", err)
	}

	if req.ArticleID == nil || strings.TrimSpace(*req.ArticleID) == "" {
		artID, err := s.createTrainingCampArticleQ(ctx, tx, req.Titol, req.UnitatNegociID, req.PreuFinal, *req.IvaPercentatge)
		if err != nil {
			return nil, fmt.Errorf("error creant article automàtic del camp: %w", err)
		}
		req.ArticleID = &artID
	}

	var campID string
	err = tx.QueryRow(ctx, `
		INSERT INTO club_training_camps (
			titol, descripcio, esport, data_inici, data_fi, ubicacio, google_maps_url,
			limit_places, estat, public_token, portada_r2_key, portada_url,
			article_id, unitat_negoci_id, preu_base, preu_final, iva_percentatge, form_id, creat_per
		) VALUES (
			$1, $2, $3, $4::date, $5::date, $6, $7,
			$8, $9, $10, $11, $12,
			$13, $14, $15, $16, $17, $18::uuid, $19
		)
		RETURNING id
	`, strings.TrimSpace(req.Titol), req.Descripcio, esport, req.DataInici, req.DataFi,
		strings.TrimSpace(req.Ubicacio), strings.TrimSpace(req.GoogleMapsURL),
		req.LimitPlaces, req.Estat, token, strings.TrimSpace(req.PortadaR2Key), strings.TrimSpace(req.PortadaURL),
		nullableUUID(req.ArticleID), nullableUUID(req.UnitatNegociID), req.PreuBase, req.PreuFinal, *req.IvaPercentatge, formID, nullableUUID(creatPer),
	).Scan(&campID)
	if err != nil {
		return nil, err
	}

	if _, err := s.syncCampNivellsTx(ctx, tx, campID, req.Nivells); err != nil {
		return nil, err
	}
	if err := validateAndReplaceCampEntrenadorsTx(ctx, tx, campID, req.Entrenadors); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.getClubTrainingCampHeader(ctx, "c.id = $1", campID, creatPer)
}

func (s *PostgresStore) UpdateClubTrainingCamp(ctx context.Context, id string, req models.UpsertClubTrainingCampRequest) (*models.ClubTrainingCamp, []string, error) {
	req.Estat = normalizeCampEstat(req.Estat)
	if !isValidSortidaEstat(req.Estat) {
		return nil, nil, fmt.Errorf("estat del training camp no vàlid")
	}
	esport := strings.TrimSpace(req.Esport)
	if esport == "" {
		esport = "Trail Running"
	}
	s.resolveCampFinanceDefaults(ctx, &req)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx)

	var oldPortadaKey string
	if err := tx.QueryRow(ctx, `SELECT portada_r2_key FROM club_training_camps WHERE id = $1`, id).Scan(&oldPortadaKey); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil, fmt.Errorf("training camp no trobat")
		}
		return nil, nil, err
	}

	var obsoleteKeys []string
	if oldPortadaKey != "" && oldPortadaKey != strings.TrimSpace(req.PortadaR2Key) {
		obsoleteKeys = append(obsoleteKeys, oldPortadaKey)
	}

	if req.ArticleID == nil || strings.TrimSpace(*req.ArticleID) == "" {
		artID, err := s.createTrainingCampArticleQ(ctx, tx, req.Titol, req.UnitatNegociID, req.PreuFinal, *req.IvaPercentatge)
		if err != nil {
			return nil, nil, fmt.Errorf("error creant article automàtic del camp: %w", err)
		}
		req.ArticleID = &artID
	}

	_, err = tx.Exec(ctx, `
		UPDATE club_training_camps
		SET titol = $1, descripcio = $2, esport = $3, data_inici = $4::date, data_fi = $5::date,
		    ubicacio = $6, google_maps_url = $7, limit_places = $8, estat = $9,
		    portada_r2_key = $10, portada_url = $11,
		    article_id = $12, unitat_negoci_id = $13, preu_base = $14, preu_final = $15, iva_percentatge = $16, updated_at = NOW()
		WHERE id = $17
	`, strings.TrimSpace(req.Titol), req.Descripcio, esport, req.DataInici, req.DataFi,
		strings.TrimSpace(req.Ubicacio), strings.TrimSpace(req.GoogleMapsURL), req.LimitPlaces, req.Estat,
		strings.TrimSpace(req.PortadaR2Key), strings.TrimSpace(req.PortadaURL),
		nullableUUID(req.ArticleID), nullableUUID(req.UnitatNegociID), req.PreuBase, req.PreuFinal, *req.IvaPercentatge, id)
	if err != nil {
		return nil, nil, err
	}

	removedNivells, err := s.syncCampNivellsTx(ctx, tx, id, req.Nivells)
	if err != nil {
		return nil, nil, err
	}
	obsoleteKeys = append(obsoleteKeys, removedNivells...)

	if err := validateAndReplaceCampEntrenadorsTx(ctx, tx, id, req.Entrenadors); err != nil {
		return nil, nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	header, err := s.getClubTrainingCampHeader(ctx, "c.id = $1", id, nil)
	return header, obsoleteKeys, err
}

func (s *PostgresStore) DeleteClubTrainingCamp(ctx context.Context, id string) ([]string, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	keys := []string{}
	var portadaKey string
	if err := tx.QueryRow(ctx, `SELECT portada_r2_key FROM club_training_camps WHERE id = $1`, id).Scan(&portadaKey); err == nil && portadaKey != "" {
		keys = append(keys, portadaKey)
	}

	mRows, _ := tx.Query(ctx, `SELECT gpx_r2_key FROM club_training_camp_nivells WHERE training_camp_id = $1 AND gpx_r2_key <> ''`, id)
	for mRows.Next() {
		var k string
		if mRows.Scan(&k) == nil && k != "" {
			keys = append(keys, k)
		}
	}
	if err := mRows.Err(); err != nil {
		mRows.Close()
		return nil, err
	}
	mRows.Close()

	fRows, _ := tx.Query(ctx, `SELECT r2_key FROM club_training_camp_fotos WHERE training_camp_id = $1 AND r2_key <> ''`, id)
	for fRows.Next() {
		var k string
		if fRows.Scan(&k) == nil && k != "" {
			keys = append(keys, k)
		}
	}
	if err := fRows.Err(); err != nil {
		fRows.Close()
		return nil, err
	}
	fRows.Close()

	_, _ = tx.Exec(ctx, `DELETE FROM club_carpool_entries WHERE event_tipus = 'training_camp' AND event_id = $1`, id)
	if _, err := tx.Exec(ctx, `DELETE FROM club_training_camps WHERE id = $1`, id); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return keys, nil
}

func (s *PostgresStore) GetClubCampNivellGPXLocation(ctx context.Context, campID, publicToken, nivellID string) (r2Key, gpxURL, filename string, err error) {
	var where, arg string
	if campID != "" {
		where = "c.id = $1"
		arg = campID
	} else {
		where = "c.public_token = $1"
		arg = publicToken
	}
	var nom string
	err = s.pool.QueryRow(ctx, fmt.Sprintf(`
		SELECT n.gpx_r2_key, n.gpx_url, n.nom
		FROM club_training_camp_nivells n
		JOIN club_training_camps c ON c.id = n.training_camp_id
		WHERE %s AND n.id = $2
	`, where), arg, nivellID).Scan(&r2Key, &gpxURL, &nom)
	if err != nil {
		return "", "", "", fmt.Errorf("track GPX no trobat")
	}
	clean := strings.ReplaceAll(strings.ToLower(strings.TrimSpace(nom)), " ", "-")
	if clean == "" {
		clean = "track"
	}
	return r2Key, gpxURL, clean + ".gpx", nil
}

func (s *PostgresStore) saveCampFormAnswersTx(
	ctx context.Context,
	tx pgx.Tx,
	formID *string,
	existingRespID *string,
	nomComplet, email, telefon string,
	respostes map[string]string,
) (*string, error) {
	if formID == nil || *formID == "" {
		return existingRespID, nil
	}

	// Validar preguntes obligatòries del camp
	qRows, err := tx.Query(ctx, `
		SELECT id::text, pregunta, obligatori
		FROM form_questions
		WHERE form_id = $1::uuid
		ORDER BY ordre ASC
	`, *formID)
	if err != nil {
		return nil, err
	}
	type qReq struct {
		id         string
		pregunta   string
		obligatori bool
	}
	var qs []qReq
	for qRows.Next() {
		var q qReq
		if qRows.Scan(&q.id, &q.pregunta, &q.obligatori) == nil {
			qs = append(qs, q)
		}
	}
	if err := qRows.Err(); err != nil {
		qRows.Close()
		return nil, err
	}
	qRows.Close()

	for _, q := range qs {
		val := ""
		if respostes != nil {
			val = strings.TrimSpace(respostes[q.id])
		}
		if q.obligatori && val == "" {
			return nil, fmt.Errorf("cal respondre la pregunta obligatòria: %s", q.pregunta)
		}
	}

	var respID string
	if existingRespID != nil && *existingRespID != "" {
		respID = *existingRespID
		_, _ = tx.Exec(ctx, `
			UPDATE form_responses SET nom_candidat = $1, email_candidat = $2, telefon_candidat = $3
			WHERE id = $4::uuid
		`, nomComplet, email, telefon, respID)
		_, _ = tx.Exec(ctx, `DELETE FROM form_answers WHERE response_id = $1::uuid`, respID)
	} else {
		if err := tx.QueryRow(ctx, `
			INSERT INTO form_responses (form_id, nom_candidat, email_candidat, telefon_candidat, estat)
			VALUES ($1::uuid, $2, $3, $4, 'rebut')
			RETURNING id::text
		`, *formID, nomComplet, email, telefon).Scan(&respID); err != nil {
			return nil, err
		}
	}

	for _, q := range qs {
		val := ""
		if respostes != nil {
			val = strings.TrimSpace(respostes[q.id])
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO form_answers (response_id, question_id, valor)
			VALUES ($1::uuid, $2::uuid, $3)
		`, respID, q.id, val); err != nil {
			return nil, err
		}
	}
	return &respID, nil
}

func (s *PostgresStore) upsertCampInscripcioTx(
	ctx context.Context,
	tx pgx.Tx,
	campID, tipus string,
	usuariID, externID *string,
	nom, cognoms, email, emailNorm, telefon, poblacio string,
	nivellID *string,
	respostes map[string]string,
	existingID string,
	existingFormRespID *string,
) (*models.ClubTrainingCampInscripcio, error) {
	var campEstat string
	var limitPlaces *int
	var formID *string
	if err := tx.QueryRow(ctx, `
		SELECT estat, limit_places, form_id::text FROM club_training_camps WHERE id = $1
	`, campID).Scan(&campEstat, &limitPlaces, &formID); err != nil {
		return nil, fmt.Errorf("training camp no trobat")
	}
	if campEstat != "oberta" {
		return nil, fmt.Errorf("les inscripcions per a aquest training camp no estan obertes")
	}
	if existingID == "" && limitPlaces != nil && *limitPlaces > 0 {
		var curCount int
		_ = tx.QueryRow(ctx, `SELECT COUNT(*) FROM club_training_camp_inscripcions WHERE training_camp_id = $1 AND estat = 'confirmat'`, campID).Scan(&curCount)
		if curCount >= *limitPlaces {
			return nil, fmt.Errorf("s'ha assolit el límit màxim de places per a aquest training camp (%d)", *limitPlaces)
		}
	}

	if nivellID != nil && *nivellID != "" {
		var ok bool
		_ = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM club_training_camp_nivells WHERE id = $1 AND training_camp_id = $2)`, *nivellID, campID).Scan(&ok)
		if !ok {
			return nil, fmt.Errorf("el nivell seleccionat no pertany a aquest training camp")
		}
	} else {
		var defNiv string
		if errN := tx.QueryRow(ctx, `SELECT id FROM club_training_camp_nivells WHERE training_camp_id = $1 ORDER BY ordre ASC LIMIT 1`, campID).Scan(&defNiv); errN == nil && defNiv != "" {
			nivellID = &defNiv
		}
	}

	formRespID, err := s.saveCampFormAnswersTx(
		ctx, tx, formID, existingFormRespID,
		strings.TrimSpace(nom+" "+cognoms), email, telefon, respostes,
	)
	if err != nil {
		return nil, err
	}

	var inscripcioID, manageToken string
	if existingID != "" {
		err = tx.QueryRow(ctx, `
			UPDATE club_training_camp_inscripcions
			SET extern_id = COALESCE($1, extern_id),
			    nom = $2, cognoms = $3, email = $4, email_normalitzat = $5,
			    telefon = $6, poblacio = $7, nivell_id = $8, form_response_id = $9,
			    estat = 'confirmat', updated_at = NOW()
			WHERE id = $10
			RETURNING id, manage_token
		`, nullableUUID(externID), nom, cognoms, email, emailNorm, telefon, poblacio,
			nullableUUID(nivellID), nullableUUID(formRespID), existingID,
		).Scan(&inscripcioID, &manageToken)
		if err != nil {
			return nil, err
		}
	} else {
		manageToken = generateClubToken("tcm_", 12)
		err = tx.QueryRow(ctx, `
			INSERT INTO club_training_camp_inscripcions
				(training_camp_id, tipus, usuari_id, extern_id, nom, cognoms, email, email_normalitzat,
				 telefon, poblacio, nivell_id, form_response_id, manage_token)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
			RETURNING id
		`, campID, tipus, nullableUUID(usuariID), nullableUUID(externID),
			nom, cognoms, email, emailNorm, telefon, poblacio, nullableUUID(nivellID), nullableUUID(formRespID), manageToken,
		).Scan(&inscripcioID)
		if err != nil {
			return nil, err
		}
	}

	var out models.ClubTrainingCampInscripcio
	err = tx.QueryRow(ctx, `
		SELECT i.id, i.training_camp_id, i.tipus, i.usuari_id::text, i.extern_id::text,
		       i.nom, i.cognoms, i.email, i.telefon, i.poblacio,
		       i.nivell_id::text, COALESCE(n.nom, ''), i.form_response_id::text,
		       i.factura_venda_id::text, i.manage_token, i.estat, i.created_at, i.updated_at
		FROM club_training_camp_inscripcions i
		LEFT JOIN club_training_camp_nivells n ON n.id = i.nivell_id
		WHERE i.id = $1
	`, inscripcioID).Scan(
		&out.ID, &out.TrainingCampID, &out.Tipus, &out.UsuariID, &out.ExternID,
		&out.Nom, &out.Cognoms, &out.Email, &out.Telefon, &out.Poblacio,
		&out.NivellID, &out.NivellNom, &out.FormResponseID,
		&out.FacturaVendaID, &out.ManageToken, &out.Estat, &out.CreatedAt, &out.UpdatedAt,
	)
	out.Respostes = respostes
	return &out, err
}

func (s *PostgresStore) UpsertClubCampInscripcioInterna(ctx context.Context, campID, usuariID string, req models.InscriureCampInternRequest) (*models.ClubTrainingCampInscripcio, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var nom, cognoms, email, telefon, poblacio string
	if err := tx.QueryRow(ctx, `
		SELECT COALESCE(u.nom, ''), COALESCE(u.cognoms, ''), COALESCE(u.email, ''),
		       COALESCE(fc.telefon, ''), COALESCE(NULLIF(TRIM($2), ''), fc.poblacio, '')
		FROM usuaris u
		LEFT JOIN fin_clients fc ON fc.usuari_id = u.id
		WHERE u.id = $1
	`, usuariID, req.Poblacio).Scan(&nom, &cognoms, &email, &telefon, &poblacio); err != nil {
		return nil, fmt.Errorf("usuari no trobat")
	}

	var existingID string
	var existingRespID *string
	_ = tx.QueryRow(ctx, `
		SELECT id, form_response_id::text FROM club_training_camp_inscripcions
		WHERE training_camp_id = $1 AND usuari_id = $2::uuid AND estat = 'confirmat'
		LIMIT 1
	`, campID, usuariID).Scan(&existingID, &existingRespID)

	out, err := s.upsertCampInscripcioTx(
		ctx, tx, campID, "intern", &usuariID, nil,
		nom, cognoms, email, strings.ToLower(strings.TrimSpace(email)), telefon, poblacio,
		req.NivellID, req.Respostes, existingID, existingRespID,
	)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

func (s *PostgresStore) UpsertClubCampInscripcioExternaByToken(ctx context.Context, publicToken string, req models.InscriureCampExternRequest) (*models.ClubTrainingCampInscripcio, *models.ClubTrainingCamp, error) {
	nom := strings.TrimSpace(req.Nom)
	cognoms := strings.TrimSpace(req.Cognoms)
	email := strings.TrimSpace(req.Email)
	emailNorm := strings.ToLower(email)
	telefon := strings.TrimSpace(req.Telefon)
	poblacio := strings.TrimSpace(req.Poblacio)
	if nom == "" || emailNorm == "" || telefon == "" || poblacio == "" {
		return nil, nil, fmt.Errorf("nom, email, telèfon i població són obligatoris")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx)

	var campID string
	if err := tx.QueryRow(ctx, `SELECT id FROM club_training_camps WHERE public_token = $1`, publicToken).Scan(&campID); err != nil {
		return nil, nil, fmt.Errorf("training camp no trobat")
	}

	var externID string
	errExt := tx.QueryRow(ctx, `
		INSERT INTO club_contactes_externs (nom, cognoms, email, email_normalitzat, telefon, poblacio, accepta_emails, data_consentiment_emails)
		VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $7 THEN NOW() ELSE NULL END)
		ON CONFLICT (email_normalitzat) DO UPDATE SET
			nom = EXCLUDED.nom,
			cognoms = CASE WHEN EXCLUDED.cognoms <> '' THEN EXCLUDED.cognoms ELSE club_contactes_externs.cognoms END,
			telefon = EXCLUDED.telefon,
			poblacio = EXCLUDED.poblacio,
			accepta_emails = EXCLUDED.accepta_emails,
			data_consentiment_emails = CASE
				WHEN EXCLUDED.accepta_emails AND club_contactes_externs.data_consentiment_emails IS NULL THEN NOW()
				WHEN NOT EXCLUDED.accepta_emails THEN NULL
				ELSE club_contactes_externs.data_consentiment_emails
			END,
			updated_at = NOW()
		RETURNING id
	`, nom, cognoms, email, emailNorm, telefon, poblacio, req.AcceptaEmails).Scan(&externID)
	if errExt != nil {
		return nil, nil, errExt
	}

	var existingID string
	var existingRespID *string
	if strings.TrimSpace(req.ManageToken) != "" {
		_ = tx.QueryRow(ctx, `
			SELECT id, form_response_id::text FROM club_training_camp_inscripcions
			WHERE training_camp_id = $1 AND manage_token = $2 AND estat = 'confirmat'
			LIMIT 1
		`, campID, strings.TrimSpace(req.ManageToken)).Scan(&existingID, &existingRespID)
	}
	if existingID == "" {
		var dupID string
		if errDup := tx.QueryRow(ctx, `
			SELECT id FROM club_training_camp_inscripcions
			WHERE training_camp_id = $1 AND email_normalitzat = $2 AND estat = 'confirmat'
			LIMIT 1
		`, campID, emailNorm).Scan(&dupID); errDup == nil && dupID != "" {
			return nil, nil, fmt.Errorf("ja existeix una inscripció confirmada amb aquest correu; utilitza l'enllaç de gestió del correu de confirmació per modificar-la")
		}
	}

	var linkedUserID *string
	_ = tx.QueryRow(ctx, `SELECT id::text FROM usuaris WHERE LOWER(email) = $1 LIMIT 1`, emailNorm).Scan(&linkedUserID)
	tipus := "extern"
	if linkedUserID != nil && *linkedUserID != "" {
		tipus = "intern"
	}

	out, err := s.upsertCampInscripcioTx(
		ctx, tx, campID, tipus, linkedUserID, &externID,
		nom, cognoms, email, emailNorm, telefon, poblacio,
		req.NivellID, req.Respostes, existingID, existingRespID,
	)
	if err != nil {
		return nil, nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	campHeader, _ := s.getClubTrainingCampHeader(ctx, "c.id = $1", campID, nil)
	return out, campHeader, nil
}

func (s *PostgresStore) CancelClubCampInscripcio(ctx context.Context, campID string, usuariID *string, publicToken, manageToken string) error {
	if usuariID != nil && *usuariID != "" {
		_, err := s.pool.Exec(ctx, `
			UPDATE club_training_camp_inscripcions
			SET estat = 'cancel_lat', updated_at = NOW()
			WHERE training_camp_id = $1 AND usuari_id = $2::uuid AND estat = 'confirmat'
		`, campID, *usuariID)
		return err
	}
	_, err := s.pool.Exec(ctx, `
		UPDATE club_training_camp_inscripcions i
		SET estat = 'cancel_lat', updated_at = NOW()
		FROM club_training_camps c
		WHERE i.training_camp_id = c.id
		  AND c.public_token = $1
		  AND i.manage_token = $2
		  AND i.estat = 'confirmat'
	`, publicToken, strings.TrimSpace(manageToken))
	return err
}

func (s *PostgresStore) ListClubCampFotos(ctx context.Context, campID string, viewerUserID *string, viewerEmail string, isCoach bool) ([]models.ClubTrainingCampFoto, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, training_camp_id, r2_key, url, peu_foto, amplada, alcada, mida_bytes,
		       pujat_per_usuari_id::text, pujat_per_nom, pujat_per_email, ordre, created_at
		FROM club_training_camp_fotos
		WHERE training_camp_id = $1
		ORDER BY created_at DESC, ordre ASC
	`, campID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	cleanViewerEmail := strings.ToLower(strings.TrimSpace(viewerEmail))
	list := []models.ClubTrainingCampFoto{}
	for rows.Next() {
		var f models.ClubTrainingCampFoto
		var uploaderEmail string
		if err := rows.Scan(
			&f.ID, &f.TrainingCampID, &f.R2Key, &f.URL, &f.PeuFoto, &f.Amplada, &f.Alcada, &f.MidaBytes,
			&f.PujatPerUsuariID, &f.PujatPerNom, &uploaderEmail, &f.Ordre, &f.CreatedAt,
		); err != nil {
			return nil, err
		}
		if isCoach {
			f.PotEsborrar = true
		} else if viewerUserID != nil && *viewerUserID != "" && f.PujatPerUsuariID != nil && *f.PujatPerUsuariID == *viewerUserID {
			f.PotEsborrar = true
		} else if cleanViewerEmail != "" && strings.ToLower(uploaderEmail) == cleanViewerEmail {
			f.PotEsborrar = true
		}
		list = append(list, f)
	}
	return list, rows.Err()
}

func (s *PostgresStore) AddClubCampFoto(ctx context.Context, campID string, usuariID *string, uploaderNom, uploaderEmail string, req models.CreateClubFotoRequest) (*models.ClubTrainingCampFoto, error) {
	var f models.ClubTrainingCampFoto
	var upEmail string
	err := s.pool.QueryRow(ctx, `
		INSERT INTO club_training_camp_fotos
			(training_camp_id, r2_key, url, peu_foto, amplada, alcada, mida_bytes, pujat_per_usuari_id, pujat_per_nom, pujat_per_email)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		RETURNING id, training_camp_id, r2_key, url, peu_foto, amplada, alcada, mida_bytes,
		          pujat_per_usuari_id::text, pujat_per_nom, pujat_per_email, ordre, created_at
	`, campID, strings.TrimSpace(req.R2Key), strings.TrimSpace(req.URL), strings.TrimSpace(req.PeuFoto),
		req.Amplada, req.Alcada, req.MidaBytes, nullableUUID(usuariID), strings.TrimSpace(uploaderNom), strings.ToLower(strings.TrimSpace(uploaderEmail)),
	).Scan(
		&f.ID, &f.TrainingCampID, &f.R2Key, &f.URL, &f.PeuFoto, &f.Amplada, &f.Alcada, &f.MidaBytes,
		&f.PujatPerUsuariID, &f.PujatPerNom, &upEmail, &f.Ordre, &f.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	f.PotEsborrar = true
	return &f, nil
}

func (s *PostgresStore) DeleteClubCampFoto(ctx context.Context, campID, fotoID string, usuariID *string, viewerEmail string, isCoach bool) (r2Key, url string, err error) {
	var ownerID *string
	var ownerEmail string
	err = s.pool.QueryRow(ctx, `
		SELECT r2_key, url, pujat_per_usuari_id::text, pujat_per_email
		FROM club_training_camp_fotos
		WHERE id = $1 AND training_camp_id = $2
	`, fotoID, campID).Scan(&r2Key, &url, &ownerID, &ownerEmail)
	if err != nil {
		return "", "", fmt.Errorf("foto no trobada")
	}

	canDelete := isCoach
	if !canDelete && usuariID != nil && *usuariID != "" && ownerID != nil && *ownerID == *usuariID {
		canDelete = true
	}
	if !canDelete && viewerEmail != "" && strings.EqualFold(viewerEmail, ownerEmail) {
		canDelete = true
	}
	if !canDelete {
		return "", "", fmt.Errorf("no tens permís per esborrar aquesta foto")
	}
	if _, err := s.pool.Exec(ctx, `DELETE FROM club_training_camp_fotos WHERE id = $1`, fotoID); err != nil {
		return "", "", err
	}
	return r2Key, url, nil
}

func (s *PostgresStore) DeleteClubCampFotosBatch(ctx context.Context, campID string, fotoIDs []string, deleteAll bool) ([]string, error) {
	keys := []string{}
	if deleteAll {
		rows, err := s.pool.Query(ctx, `
			DELETE FROM club_training_camp_fotos
			WHERE training_camp_id = $1::uuid
			RETURNING COALESCE(NULLIF(r2_key, ''), url)
		`, campID)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		for rows.Next() {
			var k string
			if rows.Scan(&k) == nil && k != "" {
				keys = append(keys, k)
			}
		}
		return keys, rows.Err()
	}
	if len(fotoIDs) == 0 {
		return keys, nil
	}
	rows, err := s.pool.Query(ctx, `
		DELETE FROM club_training_camp_fotos
		WHERE training_camp_id = $1::uuid AND id = ANY($2::uuid[])
		RETURNING COALESCE(NULLIF(r2_key, ''), url)
	`, campID, fotoIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var k string
		if rows.Scan(&k) == nil && k != "" {
			keys = append(keys, k)
		}
	}
	return keys, rows.Err()
}

// ============================================================
// Estudi Econòmic, Facturació d'Inscrits, Compres i Repartiment %
// ============================================================

func (s *PostgresStore) GetClubTrainingCampEstudi(ctx context.Context, campID string) (*models.ClubTrainingCampEstudiResponse, error) {
	camp, err := s.getClubTrainingCampHeader(ctx, "c.id = $1", campID, nil)
	if err != nil {
		return nil, err
	}

	out := &models.ClubTrainingCampEstudiResponse{
		Camp:        *camp,
		Inscrits:    []models.ClubCampInscripcioEstudi{},
		Factures:    []models.ClubCampFacturaVendaItem{},
		Compres:     []models.ClubCampFacturaCompraItem{},
		Entrenadors: []models.ClubCampCoachSettlementRow{},
	}

	// 1. Inscrits confirmats amb dades de factura
	rowsI, err := s.pool.Query(ctx, `
		SELECT i.id::text, i.tipus, i.usuari_id::text,
		       TRIM(i.nom || ' ' || COALESCE(i.cognoms, '')) AS nom_complet,
		       i.email, i.telefon, i.poblacio, COALESCE(n.nom, ''),
		       i.form_response_id::text, i.factura_venda_id::text,
		       COALESCE(fv.numero_complet, ''), COALESCE(fv.estat_document, ''), COALESCE(fv.estat_cobrament, ''),
		       COALESCE(fv.base_imposable, 0)::float8, COALESCE(fv.total_factura, 0)::float8,
		       COALESCE(CASE WHEN fv.estat_cobrament = 'pagada' THEN fv.total_factura ELSE fv.import_cobrat END, 0)::float8,
		       i.created_at
		FROM club_training_camp_inscripcions i
		LEFT JOIN club_training_camp_nivells n ON n.id = i.nivell_id
		LEFT JOIN fin_factures_venda fv ON fv.id = i.factura_venda_id
		WHERE i.training_camp_id = $1::uuid AND i.estat = 'confirmat'
		ORDER BY i.created_at ASC
	`, campID)
	if err != nil {
		return nil, err
	}
	respIDs := []string{}
	for rowsI.Next() {
		var r models.ClubCampInscripcioEstudi
		if err := rowsI.Scan(
			&r.InscripcioID, &r.Tipus, &r.UsuariID, &r.NomComplet,
			&r.Email, &r.Telefon, &r.Poblacio, &r.NivellNom,
			&r.FormResponseID, &r.FacturaID, &r.NumeroFactura,
			&r.EstatDocument, &r.EstatCobrament,
			&r.ImportBase, &r.ImportTotal, &r.ImportCobrat, &r.CreatedAt,
		); err != nil {
			rowsI.Close()
			return nil, err
		}
		r.Respostes = []models.ClubCampAnswerItem{}
		if r.FormResponseID != nil && *r.FormResponseID != "" {
			respIDs = append(respIDs, *r.FormResponseID)
		}
		out.Resum.TotalInscrits++
		if r.Tipus == "intern" {
			out.Resum.InscritsInterns++
		} else {
			out.Resum.InscritsExterns++
		}
		if r.FacturaID != nil {
			out.Resum.InscritsFacturats++
		}
		if r.EstatCobrament == "pagada" {
			out.Resum.InscritsPagats++
		}
		out.Inscrits = append(out.Inscrits, r)
	}
	if err := rowsI.Err(); err != nil {
		rowsI.Close()
		return nil, err
	}
	rowsI.Close()

	// Carregar respostes mèdiques/legals per tots els inscrits amb form_response_id
	if len(respIDs) > 0 {
		ansMap := map[string][]models.ClubCampAnswerItem{}
		aRows, errA := s.pool.Query(ctx, `
			SELECT fa.response_id::text, fa.question_id::text, fq.pregunta, COALESCE(fa.valor, '')
			FROM form_answers fa
			JOIN form_questions fq ON fq.id = fa.question_id
			WHERE fa.response_id = ANY($1::uuid[])
			ORDER BY fq.ordre ASC
		`, respIDs)
		if errA == nil {
			for aRows.Next() {
				var rID string
				var ans models.ClubCampAnswerItem
				if aRows.Scan(&rID, &ans.QuestionID, &ans.Pregunta, &ans.Valor) == nil {
					ansMap[rID] = append(ansMap[rID], ans)
				}
			}
			if err := aRows.Err(); err != nil {
				aRows.Close()
				return nil, err
			}
			aRows.Close()
		}
		for idx := range out.Inscrits {
			if out.Inscrits[idx].FormResponseID != nil {
				if ansList, ok := ansMap[*out.Inscrits[idx].FormResponseID]; ok {
					out.Inscrits[idx].Respostes = ansList
				}
			}
		}
	}

	// 2. Totes les factures de venda vinculades al camp (o al seu article si encara no tenia camp explícit)
	rowsV, err := s.pool.Query(ctx, `
		SELECT fv.id::text, COALESCE(fv.numero_complet, '(Esborrany)'), COALESCE(fc.nom_fiscal, ''),
		       fv.concepte, fv.base_imposable::float8, fv.total_factura::float8,
		       CASE WHEN fv.estat_cobrament = 'pagada' THEN fv.total_factura::float8 ELSE fv.import_cobrat::float8 END,
		       fv.estat_document, fv.estat_cobrament, TO_CHAR(fv.data_emissio, 'YYYY-MM-DD')
		FROM fin_factures_venda fv
		LEFT JOIN fin_clients fc ON fc.id = fv.client_id
		WHERE fv.training_camp_id = $1::uuid
		   OR (fv.training_camp_id IS NULL AND $2::uuid IS NOT NULL AND fv.article_id = $2::uuid)
		ORDER BY fv.data_emissio DESC, fv.created_at DESC
	`, campID, nullableUUID(camp.ArticleID))
	if err != nil {
		return nil, err
	}
	for rowsV.Next() {
		var f models.ClubCampFacturaVendaItem
		if err := rowsV.Scan(
			&f.ID, &f.NumeroComplet, &f.ClientNom, &f.Concepte,
			&f.BaseImposable, &f.TotalFactura, &f.ImportCobrat,
			&f.EstatDocument, &f.EstatCobrament, &f.DataEmissio,
		); err != nil {
			rowsV.Close()
			return nil, err
		}
		out.Factures = append(out.Factures, f)
		if f.EstatCobrament != "compensada" {
			out.Resum.TotalVendesBase += f.BaseImposable
			out.Resum.TotalVendesTotal += f.TotalFactura
			out.Resum.TotalCobratTotal += f.ImportCobrat
			if f.TotalFactura > 0 {
				out.Resum.TotalCobratBase += f.BaseImposable * (f.ImportCobrat / f.TotalFactura)
			}
		}
	}
	if err := rowsV.Err(); err != nil {
		rowsV.Close()
		return nil, err
	}
	rowsV.Close()

	// 3. Totes les factures de compra vinculades al camp (o al seu article)
	rowsC, err := s.pool.Query(ctx, `
		SELECT c.id::text, c.num_factura_proveidor, COALESCE(pr.nom_fiscal, ''),
		       c.concepte, c.base_imposable::float8, c.total_pagar::float8,
		       c.estat_pagament, TO_CHAR(c.data_emissio, 'YYYY-MM-DD')
		FROM fin_compres c
		LEFT JOIN fin_proveidors pr ON pr.id = c.proveidor_id
		WHERE c.training_camp_id = $1::uuid
		   OR (c.training_camp_id IS NULL AND $2::uuid IS NOT NULL AND c.article_id = $2::uuid)
		ORDER BY c.data_emissio DESC, c.created_at DESC
	`, campID, nullableUUID(camp.ArticleID))
	if err != nil {
		return nil, err
	}
	for rowsC.Next() {
		var cp models.ClubCampFacturaCompraItem
		if err := rowsC.Scan(
			&cp.ID, &cp.NumFacturaProveidor, &cp.ProveidorNom,
			&cp.Concepte, &cp.BaseImposable, &cp.TotalPagar,
			&cp.EstatPagament, &cp.DataEmissio,
		); err != nil {
			rowsC.Close()
			return nil, err
		}
		out.Compres = append(out.Compres, cp)
		out.Resum.TotalCompresBase += cp.BaseImposable
		out.Resum.TotalCompresTotal += cp.TotalPagar
	}
	if err := rowsC.Err(); err != nil {
		rowsC.Close()
		return nil, err
	}
	rowsC.Close()

	// 3B. Despeses operatives vinculades directament al Training Camp
	rowsD, errD := s.pool.Query(ctx, `
		SELECT d.id::text, COALESCE(NULLIF(d.beneficiari_nom, ''), d.categoria),
		       d.concepte, d.import_total::float8, d.estat_pagament, TO_CHAR(d.data_devengo, 'YYYY-MM-DD')
		FROM fin_despeses d
		WHERE d.training_camp_id = $1::uuid
		ORDER BY d.data_devengo DESC, d.created_at DESC
	`, campID)
	if errD == nil {
		for rowsD.Next() {
			var cp models.ClubCampFacturaCompraItem
			var imp float64
			if err := rowsD.Scan(&cp.ID, &cp.ProveidorNom, &cp.Concepte, &imp, &cp.EstatPagament, &cp.DataEmissio); err == nil {
				cp.NumFacturaProveidor = "DESPESA"
				cp.BaseImposable = imp
				cp.TotalPagar = imp
				out.Compres = append(out.Compres, cp)
				out.Resum.TotalCompresBase += imp
				out.Resum.TotalCompresTotal += imp
			}
		}
		if err := rowsD.Err(); err != nil {
			rowsD.Close()
			return nil, err
		}
		rowsD.Close()
	}

	out.Resum.TotalVendesBase = roundCurrency(out.Resum.TotalVendesBase)
	out.Resum.TotalVendesTotal = roundCurrency(out.Resum.TotalVendesTotal)
	out.Resum.TotalCobratTotal = roundCurrency(out.Resum.TotalCobratTotal)
	out.Resum.TotalCobratBase = roundCurrency(out.Resum.TotalCobratBase)
	out.Resum.TotalPendentCobrarTotal = roundCurrency(out.Resum.TotalVendesTotal - out.Resum.TotalCobratTotal)
	out.Resum.TotalCompresBase = roundCurrency(out.Resum.TotalCompresBase)
	out.Resum.TotalCompresTotal = roundCurrency(out.Resum.TotalCompresTotal)
	out.Resum.BeneficiNetBase = roundCurrency(out.Resum.TotalVendesBase - out.Resum.TotalCompresBase)
	out.Resum.BeneficiNetCobratBase = roundCurrency(out.Resum.TotalCobratBase - out.Resum.TotalCompresBase)

	// 4. Liquidació proporcional per entrenador segons % assignat
	for _, ce := range camp.Entrenadors {
		ratio := ce.Percentatge / 100.0
		vBase := roundCurrency(out.Resum.TotalVendesBase * ratio)
		cBase := roundCurrency(out.Resum.TotalCobratBase * ratio)
		cpBase := roundCurrency(out.Resum.TotalCompresBase * ratio)
		out.Entrenadors = append(out.Entrenadors, models.ClubCampCoachSettlementRow{
			EntrenadorID:     ce.EntrenadorID,
			EntrenadorNom:    ce.EntrenadorNom,
			Percentatge:      ce.Percentatge,
			VendesBase:       vBase,
			CobratBase:       cBase,
			CompresBase:      cpBase,
			LiquidacioVenut:  roundCurrency(vBase - cpBase),
			LiquidacioCobrat: roundCurrency(cBase - cpBase),
		})
	}

	return out, nil
}

func (s *PostgresStore) FacturarClubCampInscripcio(ctx context.Context, campID, inscripcioID string, req models.FacturarCampInscripcioRequest) (*models.FinFacturaVenda, error) {
	var out *models.FinFacturaVenda
	err := s.withAdvisoryLock(ctx, "facturar_camp_insc:"+inscripcioID, func(lockCtx context.Context) error {
		var errInner error
		out, errInner = s.facturarClubCampInscripcioLocked(lockCtx, campID, inscripcioID, req)
		return errInner
	})
	return out, err
}

func (s *PostgresStore) facturarClubCampInscripcioLocked(ctx context.Context, campID, inscripcioID string, req models.FacturarCampInscripcioRequest) (*models.FinFacturaVenda, error) {
	camp, err := s.getClubTrainingCampHeader(ctx, "c.id = $1", campID, nil)
	if err != nil {
		return nil, err
	}

	var tipus, nom, cognoms, email, telefon, poblacio string
	var usuariID, existingFacturaID *string
	err = s.pool.QueryRow(ctx, `
		SELECT tipus, usuari_id::text, nom, cognoms, email, telefon, poblacio, factura_venda_id::text
		FROM club_training_camp_inscripcions
		WHERE id = $1::uuid AND training_camp_id = $2::uuid AND estat = 'confirmat'
	`, inscripcioID, campID).Scan(&tipus, &usuariID, &nom, &cognoms, &email, &telefon, &poblacio, &existingFacturaID)
	if err != nil {
		return nil, fmt.Errorf("inscripció no trobada")
	}
	if existingFacturaID != nil && *existingFacturaID != "" {
		return nil, fmt.Errorf("aquesta inscripció ja té una factura generada")
	}

	// Resoldre o crear fin_clients
	var clientID string
	if usuariID != nil && *usuariID != "" {
		_ = s.pool.QueryRow(ctx, `SELECT id::text FROM fin_clients WHERE usuari_id = $1::uuid LIMIT 1`, *usuariID).Scan(&clientID)
	}
	if clientID == "" && strings.TrimSpace(email) != "" {
		_ = s.pool.QueryRow(ctx, `SELECT id::text FROM fin_clients WHERE LOWER(email) = LOWER($1) LIMIT 1`, strings.TrimSpace(email)).Scan(&clientID)
	}
	if clientID == "" {
		nomFiscal := strings.TrimSpace(nom + " " + cognoms)
		if nomFiscal == "" {
			nomFiscal = email
		}
		if errC := s.pool.QueryRow(ctx, `
			INSERT INTO fin_clients (usuari_id, nom_fiscal, poblacio, pais, email, telefon, actiu)
			VALUES ($1, $2, $3, 'ES', $4, $5, TRUE)
			RETURNING id::text
		`, nullableUUID(usuariID), nomFiscal, poblacio, strings.TrimSpace(email), telefon).Scan(&clientID); errC != nil {
			return nil, fmt.Errorf("error creant fitxa de client per a facturació: %w", errC)
		}
	}

	// Resoldre unitat de negoci (CAMP) i article vinculat (obligatori a fin_factures_venda)
	unitatID := ""
	if camp.UnitatNegociID != nil && *camp.UnitatNegociID != "" {
		unitatID = *camp.UnitatNegociID
	} else {
		_ = s.pool.QueryRow(ctx, `SELECT id::text FROM fin_unitats_negoci WHERE codi = 'CAMP' LIMIT 1`).Scan(&unitatID)
	}
	if unitatID == "" {
		_ = s.pool.QueryRow(ctx, `SELECT id::text FROM fin_unitats_negoci WHERE activa = TRUE ORDER BY ordre ASC LIMIT 1`).Scan(&unitatID)
	}

	articleID := ""
	var ivaPct float64 = camp.IvaPercentatge
	if ivaPct <= 0 {
		ivaPct = 21.0
	}
	var causaExemp string
	var irpfPct float64
	if camp.ArticleID != nil && strings.TrimSpace(*camp.ArticleID) != "" {
		articleID = strings.TrimSpace(*camp.ArticleID)
	} else {
		createdArtID, errArt := s.createTrainingCampArticleQ(ctx, s.pool, camp.Titol, &unitatID, camp.PreuFinal, ivaPct)
		if errArt != nil {
			return nil, fmt.Errorf("error creant article del training camp: %w", errArt)
		}
		articleID = createdArtID
		_, _ = s.pool.Exec(ctx, `UPDATE club_training_camps SET article_id = $1::uuid, updated_at = NOW() WHERE id = $2::uuid`, articleID, campID)
	}

	var artPreuBase, artPreuFinal float64
	if articleID != "" {
		var aPreu, aPvp, aIva, aIrpf float64
		var aExemp string
		if errA := s.pool.QueryRow(ctx, `
			SELECT preu_base::float8,
			       CASE WHEN preu_final <> 0 THEN preu_final::float8 ELSE ROUND((preu_base * (1.0 + iva_percentatge / 100.0))::numeric, 2)::float8 END,
			       iva_percentatge::float8, irpf_percentatge::float8, causa_exempcio
			FROM fin_articles WHERE id = $1::uuid
		`, articleID).Scan(&aPreu, &aPvp, &aIva, &aIrpf, &aExemp); errA == nil {
			artPreuBase = aPreu
			artPreuFinal = aPvp
			ivaPct = aIva
			irpfPct = aIrpf
			causaExemp = aExemp
		}
	}

	var baseImp float64
	var totalPvpPtr *float64
	if req.ImportTotal != nil && *req.ImportTotal >= 0 {
		pvp := roundCurrency(*req.ImportTotal)
		totalPvpPtr = &pvp
		baseImp = roundCurrency(pvp / (1.0 + ivaPct/100.0))
	} else if req.BaseImposable != nil && *req.BaseImposable >= 0 {
		baseImp = roundCurrency(*req.BaseImposable)
	} else if camp.PreuFinal > 0 {
		pvp := roundCurrency(camp.PreuFinal)
		totalPvpPtr = &pvp
		baseImp = roundCurrency(pvp / (1.0 + ivaPct/100.0))
	} else if camp.PreuBase > 0 {
		baseImp = roundCurrency(camp.PreuBase)
	} else if artPreuFinal > 0 {
		pvp := roundCurrency(artPreuFinal)
		totalPvpPtr = &pvp
		baseImp = roundCurrency(pvp / (1.0 + ivaPct/100.0))
	} else {
		baseImp = roundCurrency(artPreuBase)
	}

	var firstCoachID *string
	if len(camp.Entrenadors) > 0 {
		cid := camp.Entrenadors[0].EntrenadorID
		firstCoachID = &cid
	}

	today := time.Now().Format("2006-01-02")
	artPtr := &articleID
	campPtr := &campID

	fac, err := s.CreateFinFacturaVenda(ctx, models.UpsertFinFacturaVendaRequest{
		ClientID:        clientID,
		UnitatNegociID:  unitatID,
		EntrenadorID:    firstCoachID,
		ArticleID:       artPtr,
		Concepte:        fmt.Sprintf("Training Camp · %s (%s)", camp.Titol, strings.TrimSpace(nom+" "+cognoms)),
		BaseImposable:   baseImp,
		TotalPvp:        totalPvpPtr,
		IvaPercentatge:  ivaPct,
		CausaExempcio:   causaExemp,
		IrpfPercentatge: irpfPct,
		DataEmissio:     today,
		DataVenciment:   today,
		PeriodeInici:    camp.DataInici,
		PeriodeFi:       camp.DataFi,
		EmetreDirecte:   req.EmetreDirecte,
		TrainingCampID:  campPtr,
	})
	if err != nil {
		return nil, err
	}

	if _, err := s.pool.Exec(ctx, `
		UPDATE club_training_camp_inscripcions
		SET factura_venda_id = $1::uuid, updated_at = NOW()
		WHERE id = $2::uuid
	`, fac.ID, inscripcioID); err != nil {
		return nil, err
	}
	return fac, nil
}

func (s *PostgresStore) CreateClubCampCompra(ctx context.Context, campID string, req models.CreateCampCompraRequest) (*models.FinCompra, error) {
	camp, err := s.getClubTrainingCampHeader(ctx, "c.id = $1", campID, nil)
	if err != nil {
		return nil, err
	}
	dataVenc := req.DataVenciment
	if dataVenc == "" {
		dataVenc = req.DataEmissio
	}
	unitatID := camp.UnitatNegociID
	if unitatID == nil || *unitatID == "" {
		var u string
		if s.pool.QueryRow(ctx, `SELECT id::text FROM fin_unitats_negoci WHERE codi = 'CAMP' LIMIT 1`).Scan(&u) == nil && u != "" {
			unitatID = &u
		}
	}
	var firstCoachID *string
	if len(camp.Entrenadors) > 0 {
		cid := camp.Entrenadors[0].EntrenadorID
		firstCoachID = &cid
	}
	baseImp := req.BaseImposable
	if req.ImportAmbIva != nil && *req.ImportAmbIva > 0 {
		baseImp = roundCurrency(*req.ImportAmbIva / (1.0 + req.IvaPercentatge/100.0))
	}
	campPtr := &campID
	return s.CreateFinCompra(ctx, models.UpsertFinCompraRequest{
		ProveidorID:         req.ProveidorID,
		NumFacturaProveidor: req.NumFacturaProveidor,
		UnitatNegociID:      unitatID,
		EntrenadorID:        firstCoachID,
		ArticleID:           camp.ArticleID,
		Concepte:            req.Concepte,
		BaseImposable:       baseImp,
		IvaPercentatge:      req.IvaPercentatge,
		IrpfPercentatge:     req.IrpfPercentatge,
		DataEmissio:         req.DataEmissio,
		DataVenciment:       dataVenc,
		PeriodeInici:        camp.DataInici,
		PeriodeFi:           camp.DataFi,
		EstatPagament:       req.EstatPagament,
		Notes:               req.Notes,
		TrainingCampID:      campPtr,
	})
}

func (s *PostgresStore) UnlinkClubCampCompra(ctx context.Context, campID, compraID string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE fin_compres SET training_camp_id = NULL, updated_at = NOW()
		WHERE id = $1::uuid AND training_camp_id = $2::uuid
	`, compraID, campID)
	return err
}
