package store

import (
	"context"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"trainee-backend/internal/models"
)

var defaultTeamCompColors = []string{"#ea580c", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899"}

func (s *PostgresStore) ListTeamCompetitions(ctx context.Context, currentUserID string) ([]models.TeamCompetition, error) {
	var rol string
	_ = s.pool.QueryRow(ctx, `SELECT rol FROM usuaris WHERE id = $1`, currentUserID).Scan(&rol)
	isCoachOrAdmin := rol == "entrenador" || rol == "admin"

	query := `
		SELECT tc.id, tc.nom, TO_CHAR(tc.data_inici, 'YYYY-MM-DD'),
		       CASE WHEN tc.data_fi IS NOT NULL THEN TO_CHAR(tc.data_fi, 'YYYY-MM-DD') ELSE NULL END,
		       tc.localitzacio, tc.modalitat, tc.distancia_km, tc.desnivell_positiu,
		       tc.web_oficial, tc.fitxer_gpx, tc.notes_equip, tc.creat_per::text,
		       tc.created_at, tc.updated_at
		FROM team_competitions tc
		ORDER BY tc.data_inici ASC
	`
	rows, err := s.pool.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []models.TeamCompetition{}
	idxByID := map[string]int{}
	for rows.Next() {
		var c models.TeamCompetition
		var dist *float64
		if err := rows.Scan(
			&c.ID, &c.Nom, &c.DataInici, &c.DataFi,
			&c.Localitzacio, &c.Modalitat, &dist, &c.DesnivellPositiu,
			&c.WebOficial, &c.FitxerGpx, &c.NotesEquip, &c.CreatPer,
			&c.CreatedAt, &c.UpdatedAt,
		); err != nil {
			return nil, err
		}
		c.DistanciaKm = dist
		c.Data = c.DataInici
		c.Poblacio = c.Localitzacio
		c.Kms = c.DistanciaKm
		c.Desnivell = c.DesnivellPositiu
		c.EnllacOficial = c.WebOficial
		c.GpxURL = c.FitxerGpx
		c.Modalitats = []models.TeamCompetitionModalitat{}
		c.Participants = []models.TeamCompetitionParticipant{}
		c.Atletes = []models.TeamCompetitionParticipant{}
		idxByID[c.ID] = len(result)
		result = append(result, c)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	// Fetch N modalities per race with participant counts
	mRows, err := s.pool.Query(ctx, `
		SELECT m.id, m.team_competition_id::text, m.nom, m.color_hex, m.distancia_km,
		       m.desnivell_positiu, m.gpx_r2_key, m.gpx_url, m.enllac_extern, m.ordre,
		       (SELECT COUNT(*) FROM team_competition_participants p WHERE p.modalitat_id = m.id) AS total_inscrits
		FROM team_competition_modalitats m
		ORDER BY m.ordre ASC, m.created_at ASC
	`)
	if err != nil {
		return nil, err
	}
	for mRows.Next() {
		var m models.TeamCompetitionModalitat
		if err := mRows.Scan(
			&m.ID, &m.TeamCompetitionID, &m.Nom, &m.ColorHex, &m.DistanciaKm,
			&m.DesnivellPositiu, &m.GpxR2Key, &m.GpxURL, &m.EnllacExtern, &m.Ordre, &m.TotalInscrits,
		); err != nil {
			mRows.Close()
			return nil, err
		}
		if idx, ok := idxByID[m.TeamCompetitionID]; ok {
			result[idx].Modalitats = append(result[idx].Modalitats, m)
		}
	}
	if err := mRows.Err(); err != nil {
		mRows.Close()
		return nil, err
	}
	mRows.Close()

	// Carpool summary per competition from unified club_carpool_entries
	cRows, err := s.pool.Query(ctx, `
		SELECT c.event_id::text,
		       COUNT(*) FILTER (WHERE c.transport_tipus = 'ofereix_cotxe') AS cotxes_count,
		       COALESCE(SUM(GREATEST(0, c.cotxe_places_totals - (
		           SELECT COUNT(*) FROM club_carpool_entries p
		           WHERE p.cotxe_entry_id = c.id AND p.transport_tipus = 'passatger' AND p.estat_solicitud = 'acceptat'
		       ))) FILTER (WHERE c.transport_tipus = 'ofereix_cotxe'), 0) AS places_lliures,
		       COUNT(*) FILTER (WHERE c.transport_tipus = 'pendent_cotxe') AS pendents_count
		FROM club_carpool_entries c
		WHERE c.event_tipus = 'cursa'
		GROUP BY c.event_id
	`)
	if err == nil {
		for cRows.Next() {
			var compID string
			var cotxes, lliures, pendents int
			if cRows.Scan(&compID, &cotxes, &lliures, &pendents) == nil {
				if idx, ok := idxByID[compID]; ok {
					result[idx].CarpoolCotxesCount = cotxes
					result[idx].CarpoolPlacesLliures = lliures
					result[idx].CarpoolPendentsCount = pendents
					result[idx].TotalPlacesCotxe = lliures
				}
			}
		}
		if err := cRows.Err(); err != nil {
			cRows.Close()
			return nil, err
		}
		cRows.Close()
	}

	// Fetch all participants joined with modality & unified carpool entry
	pQuery := `
		SELECT p.id, p.team_competition_id::text, p.usuari_id::text, u.nom, COALESCE(u.cognoms, ''),
		       p.estat, p.objectiu, p.modalitat_id::text,
		       COALESCE(tm.nom, ''), COALESCE(tm.color_hex, ''),
		       p.disposa_cotxe, p.places_lliures,
		       p.privacitat, p.comentari, p.kms, p.ciutat_origen,
		       COALESCE(ce.transport_tipus, CASE WHEN p.disposa_cotxe THEN 'ofereix_cotxe' ELSE 'propi' END),
		       COALESCE(NULLIF(ce.cotxe_origen, ''), COALESCE(p.ciutat_origen, '')),
		       COALESCE(ce.cotxe_places_totals, p.places_lliures),
		       COALESCE(TRIM(du.nom || ' ' || COALESCE(du.cognoms, '')), ''),
		       p.created_at, p.updated_at
		FROM team_competition_participants p
		JOIN usuaris u ON u.id = p.usuari_id
		LEFT JOIN team_competition_modalitats tm ON tm.id = p.modalitat_id
		LEFT JOIN club_carpool_entries ce ON ce.event_tipus = 'cursa' AND ce.event_id = p.team_competition_id AND ce.usuari_id = p.usuari_id
		LEFT JOIN club_carpool_entries dce ON dce.id = ce.cotxe_entry_id
		LEFT JOIN usuaris du ON du.id = dce.usuari_id
		ORDER BY p.created_at ASC
	`
	pRows, err := s.pool.Query(ctx, pQuery)
	if err != nil {
		return nil, err
	}
	defer pRows.Close()

	for pRows.Next() {
		var p models.TeamCompetitionParticipant
		var uNom, uCognoms string
		if err := pRows.Scan(
			&p.ID, &p.TeamCompetitionID, &p.UsuariID, &uNom, &uCognoms,
			&p.Estat, &p.Objectiu, &p.ModalitatID,
			&p.ModalitatNom, &p.ModalitatColor,
			&p.DisposaCotxe, &p.PlacesLliures,
			&p.Privacitat, &p.Comentari, &p.Kms, &p.CiutatOrigen,
			&p.TransportTipus, &p.CotxeOrigen, &p.CotxePlacesLliures, &p.ConductorNom,
			&p.CreatedAt, &p.UpdatedAt,
		); err != nil {
			return nil, err
		}

		p.UsuariNom = uNom
		if uCognoms != "" {
			p.UsuariNom = fmt.Sprintf("%s %s", uNom, uCognoms)
		}
		p.AtletaID = p.UsuariID
		p.Nom = p.UsuariNom
		p.Cognoms = uCognoms
		p.TipusObjectiu = p.Objectiu
		p.ComparteixTransport = p.TransportTipus == "ofereix_cotxe" || p.DisposaCotxe
		if p.CotxeOrigen != "" {
			p.CiutatOrigenTransport = p.CotxeOrigen
		} else if p.CiutatOrigen != nil {
			p.CiutatOrigenTransport = *p.CiutatOrigen
		}
		p.EsPrivada = (p.Privacitat == "privat")

		if idx, ok := idxByID[p.TeamCompetitionID]; ok {
			if p.UsuariID == currentUserID {
				pCopy := p
				result[idx].UserParticipant = &pCopy
			}
			if p.Privacitat == "equip" || p.UsuariID == currentUserID || isCoachOrAdmin {
				result[idx].Participants = append(result[idx].Participants, p)
				result[idx].Atletes = append(result[idx].Atletes, p)
				result[idx].ParticipantsCount++
				result[idx].TotalInscrits++
				if p.Privacitat == "equip" {
					result[idx].TotalPublics++
				}
			}
		}
	}

	return result, pRows.Err()
}

func (s *PostgresStore) getTeamCompetitionByID(ctx context.Context, compID, currentUserID string) (*models.TeamCompetition, error) {
	all, err := s.ListTeamCompetitions(ctx, currentUserID)
	if err != nil {
		return nil, err
	}
	for i := range all {
		if all[i].ID == compID {
			return &all[i], nil
		}
	}
	return nil, fmt.Errorf("cursa d'equip no trobada")
}

func (s *PostgresStore) syncTeamCompetitionModalitatsTx(ctx context.Context, tx pgx.Tx, compID string, inputs []models.UpsertTeamCompetitionModalitatInput) ([]string, error) {
	oldRows, err := tx.Query(ctx, `SELECT id, gpx_r2_key FROM team_competition_modalitats WHERE team_competition_id = $1`, compID)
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
					UPDATE team_competition_modalitats
					SET nom = $1, color_hex = $2, distancia_km = $3, desnivell_positiu = $4,
					    gpx_r2_key = $5, gpx_url = $6, enllac_extern = $7, ordre = $8
					WHERE id = $9 AND team_competition_id = $10
				`, nom, color, m.DistanciaKm, m.DesnivellPositiu,
					strings.TrimSpace(m.GpxR2Key), strings.TrimSpace(m.GpxURL), strings.TrimSpace(m.EnllacExtern), ordre,
					m.ID, compID)
				if err != nil {
					return nil, err
				}
				keptIDs[m.ID] = true
				continue
			}
		}

		_, err = tx.Exec(ctx, `
			INSERT INTO team_competition_modalitats
				(team_competition_id, nom, color_hex, distancia_km, desnivell_positiu, gpx_r2_key, gpx_url, enllac_extern, ordre)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		`, compID, nom, color, m.DistanciaKm, m.DesnivellPositiu,
			strings.TrimSpace(m.GpxR2Key), strings.TrimSpace(m.GpxURL), strings.TrimSpace(m.EnllacExtern), ordre)
		if err != nil {
			return nil, err
		}
	}

	for oid, oldKey := range oldMap {
		if !keptIDs[oid] {
			if oldKey != "" {
				removedKeys = append(removedKeys, oldKey)
			}
			if _, err := tx.Exec(ctx, `DELETE FROM team_competition_modalitats WHERE id = $1`, oid); err != nil {
				return nil, err
			}
		}
	}
	return removedKeys, nil
}

func resolveTeamCompFields(req models.CreateTeamCompetitionRequest) (dataInici string, localitzacio, web *string, distancia *float64, desnivell *int, gpxURL *string, modalitats []models.UpsertTeamCompetitionModalitatInput) {
	dataInici = req.DataInici
	if dataInici == "" {
		dataInici = req.Data
	}
	localitzacio = req.Localitzacio
	if localitzacio == nil {
		localitzacio = req.Poblacio
	}
	web = req.WebOficial
	if web == nil {
		web = req.EnllacOficial
	}
	distancia = req.DistanciaKm
	if distancia == nil {
		distancia = req.Kms
	}
	desnivell = req.DesnivellPositiu
	if desnivell == nil {
		desnivell = req.Desnivell
	}
	gpxURL = req.FitxerGpx

	for _, m := range req.Modalitats {
		if strings.TrimSpace(m.Nom) != "" {
			modalitats = append(modalitats, m)
		}
	}
	if len(modalitats) > 0 {
		first := modalitats[0]
		if first.DistanciaKm > 0 {
			d := first.DistanciaKm
			distancia = &d
		}
		if first.DesnivellPositiu > 0 {
			dp := first.DesnivellPositiu
			desnivell = &dp
		}
		if strings.TrimSpace(first.GpxURL) != "" {
			u := strings.TrimSpace(first.GpxURL)
			gpxURL = &u
		}
	} else if (distancia != nil && *distancia > 0) || (desnivell != nil && *desnivell > 0) || (gpxURL != nil && *gpxURL != "") {
		var d float64
		var dp int
		var u string
		if distancia != nil {
			d = *distancia
		}
		if desnivell != nil {
			dp = *desnivell
		}
		if gpxURL != nil {
			u = *gpxURL
		}
		modName := "Recorregut Principal"
		if req.Modalitat != nil && strings.TrimSpace(*req.Modalitat) != "" {
			modName = strings.TrimSpace(*req.Modalitat)
		}
		modalitats = append(modalitats, models.UpsertTeamCompetitionModalitatInput{
			Nom:              modName,
			ColorHex:         "#ea580c",
			DistanciaKm:      d,
			DesnivellPositiu: dp,
			GpxURL:           u,
			Ordre:            1,
		})
	}
	return
}

func (s *PostgresStore) CreateTeamCompetition(ctx context.Context, usuariID string, req models.CreateTeamCompetitionRequest) (*models.TeamCompetition, error) {
	dataInici, localitzacio, web, distancia, desnivell, gpxURL, modalitats := resolveTeamCompFields(req)
	if dataInici == "" {
		return nil, fmt.Errorf("la data d'inici és obligatòria")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var compID string
	err = tx.QueryRow(ctx, `
		INSERT INTO team_competitions (
			nom, data_inici, data_fi, localitzacio, modalitat,
			distancia_km, desnivell_positiu, web_oficial, fitxer_gpx, notes_equip, creat_per,
			created_at, updated_at
		) VALUES (
			$1, $2::date, $3::date, $4, $5,
			$6, $7, $8, $9, $10, $11,
			now(), now()
		)
		RETURNING id
	`, req.Nom, dataInici, req.DataFi, localitzacio, req.Modalitat,
		distancia, desnivell, web, gpxURL, req.NotesEquip, usuariID,
	).Scan(&compID)
	if err != nil {
		return nil, err
	}

	if len(modalitats) > 0 {
		if _, err := s.syncTeamCompetitionModalitatsTx(ctx, tx, compID, modalitats); err != nil {
			return nil, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.getTeamCompetitionByID(ctx, compID, usuariID)
}

func (s *PostgresStore) UpdateTeamCompetition(ctx context.Context, compID, usuariID string, isCoachOrAdmin bool, req models.CreateTeamCompetitionRequest) (*models.TeamCompetition, []string, error) {
	dataInici, localitzacio, web, distancia, desnivell, gpxURL, modalitats := resolveTeamCompFields(req)
	if dataInici == "" {
		return nil, nil, fmt.Errorf("la data d'inici és obligatòria")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx)

	var creatPer *string
	if err := tx.QueryRow(ctx, `SELECT creat_per::text FROM team_competitions WHERE id = $1`, compID).Scan(&creatPer); err != nil {
		if err == pgx.ErrNoRows {
			return nil, nil, fmt.Errorf("cursa no trobada")
		}
		return nil, nil, err
	}
	if !isCoachOrAdmin && (creatPer == nil || *creatPer != usuariID) {
		return nil, nil, fmt.Errorf("no tens permisos per editar aquesta cursa")
	}

	_, err = tx.Exec(ctx, `
		UPDATE team_competitions
		SET nom = $1, data_inici = $2::date, data_fi = $3::date, localitzacio = $4,
		    modalitat = $5, distancia_km = $6, desnivell_positiu = $7,
		    web_oficial = $8, fitxer_gpx = COALESCE($9, fitxer_gpx), notes_equip = $10,
		    updated_at = NOW()
		WHERE id = $11
	`, req.Nom, dataInici, req.DataFi, localitzacio,
		req.Modalitat, distancia, desnivell,
		web, gpxURL, req.NotesEquip, compID)
	if err != nil {
		return nil, nil, err
	}

	removedKeys, err := s.syncTeamCompetitionModalitatsTx(ctx, tx, compID, modalitats)
	if err != nil {
		return nil, nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	updated, err := s.getTeamCompetitionByID(ctx, compID, usuariID)
	return updated, removedKeys, err
}

func (s *PostgresStore) GetTeamCompetitionModalitatGPXLocation(ctx context.Context, compID, modalitatID string) (r2Key string, gpxURL string, filename string, err error) {
	var nom string
	err = s.pool.QueryRow(ctx, `
		SELECT gpx_r2_key, gpx_url, nom
		FROM team_competition_modalitats
		WHERE id = $1 AND team_competition_id = $2
	`, modalitatID, compID).Scan(&r2Key, &gpxURL, &nom)
	if err != nil {
		return "", "", "", fmt.Errorf("track GPX no trobat")
	}
	cleanName := strings.ReplaceAll(strings.ToLower(strings.TrimSpace(nom)), " ", "-")
	if cleanName == "" {
		cleanName = "track"
	}
	return r2Key, gpxURL, cleanName + ".gpx", nil
}

func (s *PostgresStore) DeleteTeamCompetition(ctx context.Context, compID, usuariID string, isCoachOrAdmin bool) ([]string, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var creatPer *string
	if err := tx.QueryRow(ctx, `SELECT creat_per::text FROM team_competitions WHERE id = $1`, compID).Scan(&creatPer); err != nil {
		return nil, fmt.Errorf("cursa no trobada")
	}
	if !isCoachOrAdmin && (creatPer == nil || *creatPer != usuariID) {
		return nil, fmt.Errorf("no tens permisos per eliminar aquesta cursa")
	}

	keys := []string{}
	mRows, _ := tx.Query(ctx, `SELECT gpx_r2_key FROM team_competition_modalitats WHERE team_competition_id = $1 AND gpx_r2_key <> ''`, compID)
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

	_, _ = tx.Exec(ctx, `DELETE FROM club_carpool_entries WHERE event_tipus = 'cursa' AND event_id = $1`, compID)
	tag, err := tx.Exec(ctx, `DELETE FROM team_competitions WHERE id = $1`, compID)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, fmt.Errorf("cursa no trobada")
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return keys, nil
}

func (s *PostgresStore) JoinTeamCompetition(ctx context.Context, teamCompetitionID, usuariID string, req models.JoinTeamCompetitionRequest) error {
	estat := req.Estat
	if estat == "" {
		estat = "inscrit"
	}

	objectiu := req.Objectiu
	if objectiu == "" && req.TipusObjectiu != "" {
		objectiu = req.TipusObjectiu
	}
	if objectiu == "" {
		objectiu = "A"
	}

	disposaCotxe := false
	if req.DisposaCotxe != nil {
		disposaCotxe = *req.DisposaCotxe
	} else if req.ComparteixTransport != nil {
		disposaCotxe = *req.ComparteixTransport
	}
	if req.TransportTipus == "ofereix_cotxe" {
		disposaCotxe = true
	} else if req.TransportTipus != "" {
		disposaCotxe = false
	}

	privacitat := "equip"
	if req.Privacitat != "" {
		privacitat = req.Privacitat
	} else if req.VisibilitatEquip != nil {
		if *req.VisibilitatEquip {
			privacitat = "equip"
		} else {
			privacitat = "privat"
		}
	}

	ciutatOrigen := req.CiutatOrigen
	if ciutatOrigen == nil {
		ciutatOrigen = req.CiutatOrigenTransport
	}
	if ciutatOrigen == nil && strings.TrimSpace(req.CotxeOrigen) != "" {
		orig := strings.TrimSpace(req.CotxeOrigen)
		ciutatOrigen = &orig
	}

	kms := req.Kms
	var modalitatID *string
	if req.ModalitatID != nil && strings.TrimSpace(*req.ModalitatID) != "" {
		mid := strings.TrimSpace(*req.ModalitatID)
		var modKms float64
		if errM := s.pool.QueryRow(ctx, `SELECT distancia_km FROM team_competition_modalitats WHERE id = $1 AND team_competition_id = $2`, mid, teamCompetitionID).Scan(&modKms); errM != nil {
			return fmt.Errorf("la modalitat seleccionada no pertany a aquesta cursa")
		}
		modalitatID = &mid
		if kms == nil && modKms > 0 {
			kms = &modKms
		}
	}

	placesLliures := req.PlacesLliures
	if req.TransportTipus == "ofereix_cotxe" && req.CotxePlacesTotals > 0 {
		placesLliures = req.CotxePlacesTotals
	}

	query := `
		INSERT INTO team_competition_participants (
			team_competition_id, usuari_id, estat, objectiu, modalitat_id,
			disposa_cotxe, places_lliures, privacitat, comentari, kms, ciutat_origen,
			created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5,
			$6, $7, $8, $9, $10, $11,
			now(), now()
		)
		ON CONFLICT (team_competition_id, usuari_id)
		DO UPDATE SET
			estat = EXCLUDED.estat,
			objectiu = EXCLUDED.objectiu,
			modalitat_id = EXCLUDED.modalitat_id,
			disposa_cotxe = EXCLUDED.disposa_cotxe,
			places_lliures = EXCLUDED.places_lliures,
			privacitat = EXCLUDED.privacitat,
			comentari = EXCLUDED.comentari,
			kms = COALESCE(EXCLUDED.kms, team_competition_participants.kms),
			ciutat_origen = COALESCE(EXCLUDED.ciutat_origen, team_competition_participants.ciutat_origen),
			updated_at = now()
	`
	if _, err := s.pool.Exec(ctx, query,
		teamCompetitionID, usuariID, estat, objectiu, nullableUUID(modalitatID),
		disposaCotxe, placesLliures, privacitat, req.Comentari, kms, ciutatOrigen,
	); err != nil {
		return err
	}

	// Sync unified carpool module if transport info supplied
	if req.TransportTipus != "" {
		_, err := s.UpsertClubCarpoolEntry(ctx, "cursa", teamCompetitionID, usuariID, models.UpsertClubCarpoolRequest{
			TransportTipus:    req.TransportTipus,
			CotxeOrigen:       req.CotxeOrigen,
			CotxeHora:         req.CotxeHora,
			CotxePlacesTotals: req.CotxePlacesTotals,
			CotxeNotes:        req.CotxeNotes,
			CotxeEntryID:      req.CotxeEntryID,
		})
		return err
	} else if req.DisposaCotxe != nil || req.ComparteixTransport != nil {
		if disposaCotxe {
			origen := "Sense especificar"
			if ciutatOrigen != nil && strings.TrimSpace(*ciutatOrigen) != "" {
				origen = strings.TrimSpace(*ciutatOrigen)
			}
			places := placesLliures
			if places < 1 {
				places = 1
			}
			_, err := s.UpsertClubCarpoolEntry(ctx, "cursa", teamCompetitionID, usuariID, models.UpsertClubCarpoolRequest{
				TransportTipus:    "ofereix_cotxe",
				CotxeOrigen:       origen,
				CotxePlacesTotals: places,
			})
			return err
		}
		_, err := s.UpsertClubCarpoolEntry(ctx, "cursa", teamCompetitionID, usuariID, models.UpsertClubCarpoolRequest{
			TransportTipus: "propi",
		})
		return err
	}

	return nil
}

func (s *PostgresStore) LeaveTeamCompetition(ctx context.Context, teamCompetitionID, usuariID string) error {
	_ = s.DeleteClubCarpoolEntry(ctx, "cursa", teamCompetitionID, usuariID)
	_, err := s.pool.Exec(ctx, `DELETE FROM team_competition_participants WHERE team_competition_id = $1 AND usuari_id = $2`, teamCompetitionID, usuariID)
	return err
}
