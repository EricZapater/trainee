package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"trainee-backend/internal/models"
)

func generateClubToken(prefix string, numBytes int) string {
	b := make([]byte, numBytes)
	_, _ = rand.Read(b)
	return prefix + hex.EncodeToString(b)
}

func formatNomCurt(nom, cognoms string) string {
	n := strings.TrimSpace(nom)
	c := strings.TrimSpace(cognoms)
	if n == "" && c == "" {
		return "Participant"
	}
	if c == "" {
		return n
	}
	r := []rune(c)
	return fmt.Sprintf("%s %s.", n, strings.ToUpper(string(r[0])))
}

func isValidSortidaEstat(e string) bool {
	return e == "esborrany" || e == "oberta" || e == "tancada" || e == "realitzada"
}

func isValidTransportTipus(t string) bool {
	return t == "propi" || t == "ofereix_cotxe" || t == "passatger" || t == "pendent_cotxe"
}

// ============================================================
// 1. Sortides i Modalitats
// ============================================================

func (s *PostgresStore) loadModalitatsBySortidaID(ctx context.Context, sortidaID string) ([]models.ClubSortidaModalitat, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT m.id, m.sortida_id, m.nom, m.etiqueta, m.color_hex,
		       m.distancia_km, m.desnivell_positiu, m.nivell,
		       m.gpx_r2_key, m.gpx_url, m.enllac_extern, m.ordre,
		       (SELECT COUNT(*) FROM club_sortida_inscripcions i
		        WHERE i.modalitat_id = m.id AND i.estat = 'confirmat') AS total_inscrits
		FROM club_sortida_modalitats m
		WHERE m.sortida_id = $1
		ORDER BY m.ordre ASC, m.created_at ASC
	`, sortidaID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.ClubSortidaModalitat{}
	for rows.Next() {
		var m models.ClubSortidaModalitat
		if err := rows.Scan(
			&m.ID, &m.SortidaID, &m.Nom, &m.Etiqueta, &m.ColorHex,
			&m.DistanciaKm, &m.DesnivellPositiu, &m.Nivell,
			&m.GpxR2Key, &m.GpxURL, &m.EnllacExtern, &m.Ordre, &m.TotalInscrits,
		); err != nil {
			return nil, err
		}
		list = append(list, m)
	}
	return list, rows.Err()
}

func (s *PostgresStore) loadModalitatsBySortidaIDs(ctx context.Context, sortidaIDs []string) (map[string][]models.ClubSortidaModalitat, error) {
	result := make(map[string][]models.ClubSortidaModalitat, len(sortidaIDs))
	if len(sortidaIDs) == 0 {
		return result, nil
	}
	rows, err := s.pool.Query(ctx, `
		SELECT m.id, m.sortida_id, m.nom, m.etiqueta, m.color_hex,
		       m.distancia_km, m.desnivell_positiu, m.nivell,
		       m.gpx_r2_key, m.gpx_url, m.enllac_extern, m.ordre,
		       (SELECT COUNT(*) FROM club_sortida_inscripcions i
		        WHERE i.modalitat_id = m.id AND i.estat = 'confirmat') AS total_inscrits
		FROM club_sortida_modalitats m
		WHERE m.sortida_id = ANY($1::uuid[])
		ORDER BY m.ordre ASC, m.created_at ASC
	`, sortidaIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var m models.ClubSortidaModalitat
		if err := rows.Scan(
			&m.ID, &m.SortidaID, &m.Nom, &m.Etiqueta, &m.ColorHex,
			&m.DistanciaKm, &m.DesnivellPositiu, &m.Nivell,
			&m.GpxR2Key, &m.GpxURL, &m.EnllacExtern, &m.Ordre, &m.TotalInscrits,
		); err != nil {
			return nil, err
		}
		result[m.SortidaID] = append(result[m.SortidaID], m)
	}
	return result, rows.Err()
}

func (s *PostgresStore) ListClubSortides(ctx context.Context, includeDrafts bool, viewerUserID *string) ([]models.ClubSortida, error) {
	whereClause := "WHERE s.estat <> 'esborrany'"
	if includeDrafts {
		whereClause = "WHERE 1=1"
	}

	var viewerArg interface{}
	if viewerUserID != nil && *viewerUserID != "" {
		viewerArg = *viewerUserID
	} else {
		viewerArg = nil
	}

	rows, err := s.pool.Query(ctx, fmt.Sprintf(`
		SELECT s.id, s.titol, s.descripcio, s.esport, s.data_hora,
		       s.punt_trobada, s.google_maps_url, s.limit_places, s.estat,
		       s.public_token, s.portada_r2_key, s.portada_url, s.creat_per::text,
		       s.created_at, s.updated_at,
		       (SELECT COUNT(*) FROM club_sortida_inscripcions i WHERE i.sortida_id = s.id AND i.estat = 'confirmat') AS total_inscrits,
		       (SELECT COUNT(*) FROM club_sortida_inscripcions i WHERE i.sortida_id = s.id AND i.estat = 'confirmat' AND i.tipus = 'intern') AS inscrits_interns,
		       (SELECT COUNT(*) FROM club_sortida_inscripcions i WHERE i.sortida_id = s.id AND i.estat = 'confirmat' AND i.tipus = 'extern') AS inscrits_externs,
		       (SELECT COUNT(*) FROM club_sortida_fotos f WHERE f.sortida_id = s.id) AS total_fotos,
		       COALESCE((
		           SELECT SUM(GREATEST(0, c.cotxe_places_totals - (
		               SELECT COUNT(*) FROM club_sortida_inscripcions p
		               WHERE p.cotxe_inscripcio_id = c.id AND p.estat = 'confirmat' AND p.estat_solicitud = 'acceptat'
		           )))
		           FROM club_sortida_inscripcions c
		           WHERE c.sortida_id = s.id AND c.estat = 'confirmat' AND c.transport_tipus = 'ofereix_cotxe'
		       ), 0) AS places_cotxe_lliures,
		       (SELECT COUNT(*) FROM club_sortida_inscripcions i WHERE i.sortida_id = s.id AND i.estat = 'confirmat' AND i.transport_tipus = 'pendent_cotxe') AS pendents_cotxe_count,
		       CASE WHEN $1::uuid IS NULL THEN FALSE ELSE EXISTS(
		           SELECT 1 FROM club_sortida_inscripcions i
		           WHERE i.sortida_id = s.id AND i.usuari_id = $1::uuid AND i.estat = 'confirmat'
		       ) END AS meu_inscrit
		FROM club_sortides s
		%s
		ORDER BY s.data_hora DESC
	`, whereClause), viewerArg)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.ClubSortida{}
	for rows.Next() {
		var it models.ClubSortida
		if err := rows.Scan(
			&it.ID, &it.Titol, &it.Descripcio, &it.Esport, &it.DataHora,
			&it.PuntTrobada, &it.GoogleMapsURL, &it.LimitPlaces, &it.Estat,
			&it.PublicToken, &it.PortadaR2Key, &it.PortadaURL, &it.CreatPer,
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

	sortidaIDs := make([]string, len(list))
	for i := range list {
		sortidaIDs[i] = list[i].ID
	}
	modsBySortida, errM := s.loadModalitatsBySortidaIDs(ctx, sortidaIDs)
	for i := range list {
		if errM == nil {
			if mods := modsBySortida[list[i].ID]; mods != nil {
				list[i].Modalitats = mods
				continue
			}
		}
		list[i].Modalitats = []models.ClubSortidaModalitat{}
	}
	return list, nil
}

func (s *PostgresStore) getClubSortidaHeader(ctx context.Context, whereSQL string, arg interface{}, viewerUserID *string) (*models.ClubSortida, error) {
	var viewerArg interface{}
	if viewerUserID != nil && *viewerUserID != "" {
		viewerArg = *viewerUserID
	}

	var it models.ClubSortida
	err := s.pool.QueryRow(ctx, fmt.Sprintf(`
		SELECT s.id, s.titol, s.descripcio, s.esport, s.data_hora,
		       s.punt_trobada, s.google_maps_url, s.limit_places, s.estat,
		       s.public_token, s.portada_r2_key, s.portada_url, s.creat_per::text,
		       s.created_at, s.updated_at,
		       (SELECT COUNT(*) FROM club_sortida_inscripcions i WHERE i.sortida_id = s.id AND i.estat = 'confirmat') AS total_inscrits,
		       (SELECT COUNT(*) FROM club_sortida_inscripcions i WHERE i.sortida_id = s.id AND i.estat = 'confirmat' AND i.tipus = 'intern') AS inscrits_interns,
		       (SELECT COUNT(*) FROM club_sortida_inscripcions i WHERE i.sortida_id = s.id AND i.estat = 'confirmat' AND i.tipus = 'extern') AS inscrits_externs,
		       (SELECT COUNT(*) FROM club_sortida_fotos f WHERE f.sortida_id = s.id) AS total_fotos,
		       COALESCE((
		           SELECT SUM(GREATEST(0, c.cotxe_places_totals - (
		               SELECT COUNT(*) FROM club_sortida_inscripcions p
		               WHERE p.cotxe_inscripcio_id = c.id AND p.estat = 'confirmat' AND p.estat_solicitud = 'acceptat'
		           )))
		           FROM club_sortida_inscripcions c
		           WHERE c.sortida_id = s.id AND c.estat = 'confirmat' AND c.transport_tipus = 'ofereix_cotxe'
		       ), 0) AS places_cotxe_lliures,
		       (SELECT COUNT(*) FROM club_sortida_inscripcions i WHERE i.sortida_id = s.id AND i.estat = 'confirmat' AND i.transport_tipus = 'pendent_cotxe') AS pendents_cotxe_count,
		       CASE WHEN $2::uuid IS NULL THEN FALSE ELSE EXISTS(
		           SELECT 1 FROM club_sortida_inscripcions i
		           WHERE i.sortida_id = s.id AND i.usuari_id = $2::uuid AND i.estat = 'confirmat'
		       ) END AS meu_inscrit
		FROM club_sortides s
		WHERE %s
	`, whereSQL), arg, viewerArg).Scan(
		&it.ID, &it.Titol, &it.Descripcio, &it.Esport, &it.DataHora,
		&it.PuntTrobada, &it.GoogleMapsURL, &it.LimitPlaces, &it.Estat,
		&it.PublicToken, &it.PortadaR2Key, &it.PortadaURL, &it.CreatPer,
		&it.CreatedAt, &it.UpdatedAt,
		&it.TotalInscrits, &it.InscritsInterns, &it.InscritsExterns,
		&it.TotalFotos, &it.PlacesCotxeLliures, &it.PendentsCotxeCount,
		&it.MeuInscrit,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("sortida del club no trobada")
		}
		return nil, err
	}

	mods, err := s.loadModalitatsBySortidaID(ctx, it.ID)
	if err != nil {
		return nil, err
	}
	it.Modalitats = mods
	return &it, nil
}

func (s *PostgresStore) buildClubSortidaDetail(ctx context.Context, sortida *models.ClubSortida, viewerUserID *string, viewerEmail string, manageToken string, isCoach bool) (*models.ClubSortidaDetailResponse, error) {
	resp := &models.ClubSortidaDetailResponse{
		Sortida:      *sortida,
		Cotxes:       []models.ClubCarPublicSummary{},
		Participants: []models.ClubParticipantPublicSummary{},
		Fotos:        []models.ClubSortidaFoto{},
	}

	// 1. Cotxes públics (SENSE exposar telèfons ni emails ni cognoms complets!)
	carRows, err := s.pool.Query(ctx, `
		SELECT c.id, c.nom, c.cognoms, c.tipus, c.cotxe_origen, c.cotxe_hora,
		       c.cotxe_places_totals, c.cotxe_notes,
		       (SELECT COUNT(*) FROM club_sortida_inscripcions p
		        WHERE p.cotxe_inscripcio_id = c.id AND p.estat = 'confirmat' AND p.estat_solicitud = 'acceptat') AS ocupades
		FROM club_sortida_inscripcions c
		WHERE c.sortida_id = $1 AND c.estat = 'confirmat' AND c.transport_tipus = 'ofereix_cotxe'
		ORDER BY c.created_at ASC
	`, sortida.ID)
	if err != nil {
		return nil, err
	}
	for carRows.Next() {
		var id, nom, cognoms, tipus, origen, hora, notes string
		var totals, ocupades int
		if err := carRows.Scan(&id, &nom, &cognoms, &tipus, &origen, &hora, &totals, &notes, &ocupades); err != nil {
			carRows.Close()
			return nil, err
		}
		lliures := totals - ocupades
		if lliures < 0 {
			lliures = 0
		}
		resp.Cotxes = append(resp.Cotxes, models.ClubCarPublicSummary{
			InscripcioID:      id,
			NomCurt:           formatNomCurt(nom, cognoms),
			Tipus:             tipus,
			CotxeOrigen:       origen,
			CotxeHora:         hora,
			CotxePlacesTotals: totals,
			PlacesOcupades:    ocupades,
			PlacesLliures:     lliures,
			CotxeNotes:        notes,
		})
	}
	if err := carRows.Err(); err != nil {
		carRows.Close()
		return nil, err
	}
	carRows.Close()

	// 2. Participants resumits públicament (Nom curt + modalitat + opció transport)
	partRows, err := s.pool.Query(ctx, `
		SELECT i.nom, i.cognoms, i.tipus, i.modalitat_id::text, COALESCE(m.nom, ''), i.transport_tipus, i.poblacio,
		       i.cotxe_origen, i.cotxe_notes
		FROM club_sortida_inscripcions i
		LEFT JOIN club_sortida_modalitats m ON m.id = i.modalitat_id
		WHERE i.sortida_id = $1 AND i.estat = 'confirmat'
		ORDER BY i.created_at ASC
	`, sortida.ID)
	if err != nil {
		return nil, err
	}
	for partRows.Next() {
		var nom, cognoms, tipus, modNom, transp, pob, cOrigen, cNotes string
		var modID *string
		if err := partRows.Scan(&nom, &cognoms, &tipus, &modID, &modNom, &transp, &pob, &cOrigen, &cNotes); err != nil {
			partRows.Close()
			return nil, err
		}
		resp.Participants = append(resp.Participants, models.ClubParticipantPublicSummary{
			NomCurt:        formatNomCurt(nom, cognoms),
			Tipus:          tipus,
			ModalitatID:    modID,
			ModalitatNom:   modNom,
			TransportTipus: transp,
			Poblacio:       pob,
			CotxeOrigen:    cOrigen,
			CotxeNotes:     cNotes,
		})
	}
	if err := partRows.Err(); err != nil {
		partRows.Close()
		return nil, err
	}
	partRows.Close()

	// 3. Pròpia inscripció (per sessió autenticada o per manage_token)
	var meva models.ClubSortidaInscripcio
	var foundMeva bool
	if viewerUserID != nil && *viewerUserID != "" {
		errM := s.pool.QueryRow(ctx, `
			SELECT i.id, i.sortida_id, i.tipus, i.usuari_id::text, i.extern_id::text,
			       i.nom, i.cognoms, i.email, i.telefon, i.poblacio,
			       i.modalitat_id::text, COALESCE(m.nom, ''), i.transport_tipus,
			       i.cotxe_origen, i.cotxe_hora, i.cotxe_places_totals, i.cotxe_notes,
			       i.cotxe_inscripcio_id::text, i.manage_token, i.estat_solicitud, i.alerta_sense_cotxe, i.estat,
			       i.created_at, i.updated_at
			FROM club_sortida_inscripcions i
			LEFT JOIN club_sortida_modalitats m ON m.id = i.modalitat_id
			WHERE i.sortida_id = $1 AND i.usuari_id = $2::uuid AND i.estat = 'confirmat'
			LIMIT 1
		`, sortida.ID, *viewerUserID).Scan(
			&meva.ID, &meva.SortidaID, &meva.Tipus, &meva.UsuariID, &meva.ExternID,
			&meva.Nom, &meva.Cognoms, &meva.Email, &meva.Telefon, &meva.Poblacio,
			&meva.ModalitatID, &meva.ModalitatNom, &meva.TransportTipus,
			&meva.CotxeOrigen, &meva.CotxeHora, &meva.CotxePlacesTotals, &meva.CotxeNotes,
			&meva.CotxeInscripcioID, &meva.ManageToken, &meva.EstatSolicitud, &meva.AlertaSenseCotxe, &meva.Estat,
			&meva.CreatedAt, &meva.UpdatedAt,
		)
		if errM == nil {
			foundMeva = true
		}
	} else if strings.TrimSpace(manageToken) != "" {
		errM := s.pool.QueryRow(ctx, `
			SELECT i.id, i.sortida_id, i.tipus, i.usuari_id::text, i.extern_id::text,
			       i.nom, i.cognoms, i.email, i.telefon, i.poblacio,
			       i.modalitat_id::text, COALESCE(m.nom, ''), i.transport_tipus,
			       i.cotxe_origen, i.cotxe_hora, i.cotxe_places_totals, i.cotxe_notes,
			       i.cotxe_inscripcio_id::text, i.manage_token, i.estat_solicitud, i.alerta_sense_cotxe, i.estat,
			       i.created_at, i.updated_at
			FROM club_sortida_inscripcions i
			LEFT JOIN club_sortida_modalitats m ON m.id = i.modalitat_id
			WHERE i.sortida_id = $1 AND i.manage_token = $2 AND i.estat = 'confirmat'
			LIMIT 1
		`, sortida.ID, strings.TrimSpace(manageToken)).Scan(
			&meva.ID, &meva.SortidaID, &meva.Tipus, &meva.UsuariID, &meva.ExternID,
			&meva.Nom, &meva.Cognoms, &meva.Email, &meva.Telefon, &meva.Poblacio,
			&meva.ModalitatID, &meva.ModalitatNom, &meva.TransportTipus,
			&meva.CotxeOrigen, &meva.CotxeHora, &meva.CotxePlacesTotals, &meva.CotxeNotes,
			&meva.CotxeInscripcioID, &meva.ManageToken, &meva.EstatSolicitud, &meva.AlertaSenseCotxe, &meva.Estat,
			&meva.CreatedAt, &meva.UpdatedAt,
		)
		if errM == nil {
			foundMeva = true
		}
	}
	if foundMeva {
		resp.MevaInscripcio = &meva
		if viewerEmail == "" {
			viewerEmail = strings.ToLower(strings.TrimSpace(meva.Email))
		}
	}

	// 4. Fotos de l'Àlbum Hoffman
	fotos, errF := s.ListClubSortidaFotos(ctx, sortida.ID, viewerUserID, viewerEmail, isCoach)
	if errF == nil {
		resp.Fotos = fotos
	}

	return resp, nil
}

func (s *PostgresStore) GetClubSortidaDetailByID(ctx context.Context, id string, viewerUserID *string, viewerEmail string, manageToken string, isCoach bool) (*models.ClubSortidaDetailResponse, error) {
	sortida, err := s.getClubSortidaHeader(ctx, "s.id = $1", id, viewerUserID)
	if err != nil {
		return nil, err
	}
	if sortida.Estat == "esborrany" && !isCoach {
		return nil, fmt.Errorf("aquesta sortida encara és un esborrany")
	}
	return s.buildClubSortidaDetail(ctx, sortida, viewerUserID, viewerEmail, manageToken, isCoach)
}

func (s *PostgresStore) GetClubSortidaDetailByPublicToken(ctx context.Context, token string, viewerUserID *string, viewerEmail string, manageToken string, isCoach bool) (*models.ClubSortidaDetailResponse, error) {
	sortida, err := s.getClubSortidaHeader(ctx, "s.public_token = $1", token, viewerUserID)
	if err != nil {
		return nil, err
	}
	if sortida.Estat == "esborrany" && !isCoach {
		return nil, fmt.Errorf("aquesta sortida encara no està publicada")
	}
	return s.buildClubSortidaDetail(ctx, sortida, viewerUserID, viewerEmail, manageToken, isCoach)
}

func (s *PostgresStore) syncSortidaModalitatsTx(ctx context.Context, tx pgx.Tx, sortidaID string, inputs []models.UpsertClubModalitatInput) (removedKeys []string, err error) {
	oldRows, err := tx.Query(ctx, `SELECT id, gpx_r2_key FROM club_sortida_modalitats WHERE sortida_id = $1`, sortidaID)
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
			if idx == 0 {
				color = "#ea580c"
			} else {
				color = "#10b981"
			}
		}

		if m.ID != "" {
			if oldKey, ok := oldMap[m.ID]; ok {
				if oldKey != "" && oldKey != m.GpxR2Key {
					removedKeys = append(removedKeys, oldKey)
				}
				_, err = tx.Exec(ctx, `
					UPDATE club_sortida_modalitats
					SET nom = $1, etiqueta = $2, color_hex = $3, distancia_km = $4,
					    desnivell_positiu = $5, nivell = $6, gpx_r2_key = $7,
					    gpx_url = $8, enllac_extern = $9, ordre = $10
					WHERE id = $11 AND sortida_id = $12
				`, nom, strings.TrimSpace(m.Etiqueta), color, m.DistanciaKm,
					m.DesnivellPositiu, strings.TrimSpace(m.Nivell), strings.TrimSpace(m.GpxR2Key),
					strings.TrimSpace(m.GpxURL), strings.TrimSpace(m.EnllacExtern), ordre,
					m.ID, sortidaID)
				if err != nil {
					return nil, err
				}
				keptIDs[m.ID] = true
				continue
			}
		}

		_, err = tx.Exec(ctx, `
			INSERT INTO club_sortida_modalitats
				(sortida_id, nom, etiqueta, color_hex, distancia_km, desnivell_positiu, nivell, gpx_r2_key, gpx_url, enllac_extern, ordre)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
		`, sortidaID, nom, strings.TrimSpace(m.Etiqueta), color, m.DistanciaKm,
			m.DesnivellPositiu, strings.TrimSpace(m.Nivell), strings.TrimSpace(m.GpxR2Key),
			strings.TrimSpace(m.GpxURL), strings.TrimSpace(m.EnllacExtern), ordre)
		if err != nil {
			return nil, err
		}
	}

	for oid, oldKey := range oldMap {
		if !keptIDs[oid] {
			if oldKey != "" {
				removedKeys = append(removedKeys, oldKey)
			}
			if _, err := tx.Exec(ctx, `DELETE FROM club_sortida_modalitats WHERE id = $1`, oid); err != nil {
				return nil, err
			}
		}
	}
	return removedKeys, nil
}

func (s *PostgresStore) CreateClubSortida(ctx context.Context, req models.UpsertClubSortidaRequest, creatPer *string) (*models.ClubSortida, error) {
	if !isValidSortidaEstat(req.Estat) {
		return nil, fmt.Errorf("estat de sortida no vàlid")
	}
	esport := strings.TrimSpace(req.Esport)
	if esport == "" {
		esport = "Trail Running"
	}
	token := generateClubToken("cs_", 9)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var sortidaID string
	err = tx.QueryRow(ctx, `
		INSERT INTO club_sortides
			(titol, descripcio, esport, data_hora, punt_trobada, google_maps_url, limit_places, estat, public_token, portada_r2_key, portada_url, creat_per)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		RETURNING id
	`, strings.TrimSpace(req.Titol), req.Descripcio, esport, req.DataHora,
		strings.TrimSpace(req.PuntTrobada), strings.TrimSpace(req.GoogleMapsURL), req.LimitPlaces,
		req.Estat, token, strings.TrimSpace(req.PortadaR2Key), strings.TrimSpace(req.PortadaURL),
		nullableUUID(creatPer),
	).Scan(&sortidaID)
	if err != nil {
		return nil, err
	}

	if _, err := s.syncSortidaModalitatsTx(ctx, tx, sortidaID, req.Modalitats); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.getClubSortidaHeader(ctx, "s.id = $1", sortidaID, creatPer)
}

func (s *PostgresStore) UpdateClubSortida(ctx context.Context, id string, req models.UpsertClubSortidaRequest) (*models.ClubSortida, []string, error) {
	if !isValidSortidaEstat(req.Estat) {
		return nil, nil, fmt.Errorf("estat de sortida no vàlid")
	}
	esport := strings.TrimSpace(req.Esport)
	if esport == "" {
		esport = "Trail Running"
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx)

	var oldPortadaKey string
	err = tx.QueryRow(ctx, `SELECT portada_r2_key FROM club_sortides WHERE id = $1`, id).Scan(&oldPortadaKey)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil, fmt.Errorf("sortida no trobada")
		}
		return nil, nil, err
	}

	var obsoleteKeys []string
	if oldPortadaKey != "" && oldPortadaKey != strings.TrimSpace(req.PortadaR2Key) {
		obsoleteKeys = append(obsoleteKeys, oldPortadaKey)
	}

	_, err = tx.Exec(ctx, `
		UPDATE club_sortides
		SET titol = $1, descripcio = $2, esport = $3, data_hora = $4,
		    punt_trobada = $5, google_maps_url = $6, limit_places = $7, estat = $8,
		    portada_r2_key = $9, portada_url = $10, updated_at = NOW()
		WHERE id = $11
	`, strings.TrimSpace(req.Titol), req.Descripcio, esport, req.DataHora,
		strings.TrimSpace(req.PuntTrobada), strings.TrimSpace(req.GoogleMapsURL), req.LimitPlaces,
		req.Estat, strings.TrimSpace(req.PortadaR2Key), strings.TrimSpace(req.PortadaURL), id)
	if err != nil {
		return nil, nil, err
	}

	modKeys, err := s.syncSortidaModalitatsTx(ctx, tx, id, req.Modalitats)
	if err != nil {
		return nil, nil, err
	}
	obsoleteKeys = append(obsoleteKeys, modKeys...)

	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	header, err := s.getClubSortidaHeader(ctx, "s.id = $1", id, nil)
	return header, obsoleteKeys, err
}

func (s *PostgresStore) DeleteClubSortida(ctx context.Context, id string) ([]string, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	keys := []string{}
	var portadaKey string
	if err := tx.QueryRow(ctx, `SELECT portada_r2_key FROM club_sortides WHERE id = $1`, id).Scan(&portadaKey); err == nil && portadaKey != "" {
		keys = append(keys, portadaKey)
	}

	mRows, _ := tx.Query(ctx, `SELECT gpx_r2_key FROM club_sortida_modalitats WHERE sortida_id = $1 AND gpx_r2_key <> ''`, id)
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

	fRows, _ := tx.Query(ctx, `SELECT r2_key FROM club_sortida_fotos WHERE sortida_id = $1 AND r2_key <> ''`, id)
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

	if _, err := tx.Exec(ctx, `DELETE FROM club_sortides WHERE id = $1`, id); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return keys, nil
}

func (s *PostgresStore) GetClubModalitatGPXLocation(ctx context.Context, sortidaID, publicToken, modalitatID string) (r2Key string, gpxURL string, filename string, err error) {
	var where string
	var arg string
	if sortidaID != "" {
		where = "s.id = $1"
		arg = sortidaID
	} else {
		where = "s.public_token = $1"
		arg = publicToken
	}

	var nom string
	err = s.pool.QueryRow(ctx, fmt.Sprintf(`
		SELECT m.gpx_r2_key, m.gpx_url, m.nom
		FROM club_sortida_modalitats m
		JOIN club_sortides s ON s.id = m.sortida_id
		WHERE %s AND m.id = $2
	`, where), arg, modalitatID).Scan(&r2Key, &gpxURL, &nom)
	if err != nil {
		return "", "", "", fmt.Errorf("track GPX no trobat")
	}
	cleanName := strings.ReplaceAll(strings.ToLower(strings.TrimSpace(nom)), " ", "-")
	if cleanName == "" {
		cleanName = "track"
	}
	return r2Key, gpxURL, cleanName + ".gpx", nil
}

// ============================================================
// 2. Inscripcions Internes / Externes + Carpooling Atòmic
// ============================================================

type carpoolFields struct {
	ModalitatID       *string
	TransportTipus    string
	CotxeOrigen       string
	CotxeHora         string
	CotxePlacesTotals int
	CotxeNotes        string
	CotxeInscripcioID *string
}

func (s *PostgresStore) applyRegistrationWithCarpoolTx(
	ctx context.Context,
	tx pgx.Tx,
	sortidaID string,
	tipus string,
	usuariID *string,
	externID *string,
	nom, cognoms, email, emailNorm, telefon, poblacio string,
	cf carpoolFields,
	existingInscripcioID string,
) (*models.ClubSortidaInscripcio, error) {
	if !isValidTransportTipus(cf.TransportTipus) {
		return nil, fmt.Errorf("opció de transport no vàlida")
	}

	// Validar estat i límit de places si és nova inscripció
	var estatSortida string
	var limitPlaces *int
	err := tx.QueryRow(ctx, `SELECT estat, limit_places FROM club_sortides WHERE id = $1 FOR SHARE`, sortidaID).Scan(&estatSortida, &limitPlaces)
	if err != nil {
		return nil, fmt.Errorf("sortida no trobada")
	}
	if estatSortida != "oberta" {
		return nil, fmt.Errorf("les inscripcions d'aquesta sortida estan tancades")
	}
	if existingInscripcioID == "" && limitPlaces != nil && *limitPlaces > 0 {
		var currentCount int
		_ = tx.QueryRow(ctx, `SELECT COUNT(*) FROM club_sortida_inscripcions WHERE sortida_id = $1 AND estat = 'confirmat'`, sortidaID).Scan(&currentCount)
		if currentCount >= *limitPlaces {
			return nil, fmt.Errorf("s'ha assolit el límit màxim de places per a aquesta sortida (%d)", *limitPlaces)
		}
	}

	// Validar modalitat pertany a la sortida
	if cf.ModalitatID != nil && *cf.ModalitatID != "" {
		var ok bool
		_ = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM club_sortida_modalitats WHERE id = $1 AND sortida_id = $2)`, *cf.ModalitatID, sortidaID).Scan(&ok)
		if !ok {
			return nil, fmt.Errorf("la modalitat seleccionada no pertany a aquesta sortida")
		}
	} else {
		// Si no s'ha passat modalitat i n'hi ha alguna, agafar la primera per defecte
		var defaultMod string
		if errM := tx.QueryRow(ctx, `SELECT id FROM club_sortida_modalitats WHERE sortida_id = $1 ORDER BY ordre ASC LIMIT 1`, sortidaID).Scan(&defaultMod); errM == nil && defaultMod != "" {
			cf.ModalitatID = &defaultMod
		}
	}

	estatSolicitud := "acceptat"

	// Neteja dels camps de cotxe segons l'opció triada
	switch cf.TransportTipus {
	case "ofereix_cotxe":
		if strings.TrimSpace(cf.CotxeOrigen) == "" {
			cf.CotxeOrigen = strings.TrimSpace(poblacio)
		}
		if strings.TrimSpace(cf.CotxeOrigen) == "" {
			return nil, fmt.Errorf("cal indicar des d'on surts si ofereixes cotxe")
		}
		if cf.CotxePlacesTotals < 1 || cf.CotxePlacesTotals > 8 {
			return nil, fmt.Errorf("les places lliures del cotxe han d'estar entre 1 i 8")
		}
		cf.CotxeInscripcioID = nil

	case "passatger":
		if cf.CotxeInscripcioID == nil || *cf.CotxeInscripcioID == "" {
			return nil, fmt.Errorf("cal seleccionar un cotxe disponible o triar pendent de cotxe")
		}
		if existingInscripcioID != "" && *cf.CotxeInscripcioID == existingInscripcioID {
			return nil, fmt.Errorf("no pots ser passatger del teu propi cotxe")
		}
		// Bloqueig atòmic del cotxe conductor per evitar overbooking!
		var driverSortidaID, driverTransport, driverEstat string
		var driverUserID *string
		var placesTotals int
		errLock := tx.QueryRow(ctx, `
			SELECT sortida_id, transport_tipus, estat, cotxe_places_totals, usuari_id::text
			FROM club_sortida_inscripcions
			WHERE id = $1
			FOR UPDATE
		`, *cf.CotxeInscripcioID).Scan(&driverSortidaID, &driverTransport, &driverEstat, &placesTotals, &driverUserID)
		if errLock != nil || driverSortidaID != sortidaID || driverTransport != "ofereix_cotxe" || driverEstat != "confirmat" {
			return nil, fmt.Errorf("el cotxe seleccionat ja no està disponible")
		}
		var occupied int
		_ = tx.QueryRow(ctx, `
			SELECT COUNT(*)
			FROM club_sortida_inscripcions
			WHERE cotxe_inscripcio_id = $1 AND estat = 'confirmat' AND estat_solicitud = 'acceptat'
			  AND id <> COALESCE($2::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
		`, *cf.CotxeInscripcioID, nullableStringPtr(existingInscripcioID)).Scan(&occupied)
		if occupied >= placesTotals {
			return nil, fmt.Errorf("aquest cotxe s'acaba d'omplir; tria un altre cotxe o marca 'Pendent d'assignar'")
		}
		if tipus == "intern" && driverUserID != nil && *driverUserID != "" {
			keepAccepted := false
			if existingInscripcioID != "" {
				var prevCarID *string
				var prevEstatSol string
				if errPrev := tx.QueryRow(ctx, `SELECT cotxe_inscripcio_id::text, estat_solicitud FROM club_sortida_inscripcions WHERE id = $1`, existingInscripcioID).Scan(&prevCarID, &prevEstatSol); errPrev == nil {
					if prevCarID != nil && *prevCarID == *cf.CotxeInscripcioID && prevEstatSol == "acceptat" {
						keepAccepted = true
					}
				}
			}
			if !keepAccepted {
				estatSolicitud = "pendent"
			}
		}
		cf.CotxeOrigen = ""
		cf.CotxeHora = ""
		cf.CotxePlacesTotals = 0
		cf.CotxeNotes = ""

	case "pendent_cotxe":
		if strings.TrimSpace(cf.CotxeOrigen) == "" {
			cf.CotxeOrigen = strings.TrimSpace(poblacio)
		}
		cf.CotxeHora = ""
		cf.CotxePlacesTotals = 0
		cf.CotxeInscripcioID = nil

	default: // 'propi'
		cf.CotxeOrigen = ""
		cf.CotxeHora = ""
		cf.CotxePlacesTotals = 0
		cf.CotxeNotes = ""
		cf.CotxeInscripcioID = nil
	}

	var inscripcioID string
	var manageToken string

	if existingInscripcioID != "" {
		// Comprovar si era conductor i passa a no tenir cotxe o redueix places
		var prevTransport string
		_ = tx.QueryRow(ctx, `SELECT transport_tipus FROM club_sortida_inscripcions WHERE id = $1 FOR UPDATE`, existingInscripcioID).Scan(&prevTransport)
		if prevTransport == "ofereix_cotxe" {
			if cf.TransportTipus != "ofereix_cotxe" {
				// Passar els seus passatgers automàticament a pendent_cotxe amb alerta!
				_, err = tx.Exec(ctx, `
					UPDATE club_sortida_inscripcions
					SET transport_tipus = 'pendent_cotxe', cotxe_inscripcio_id = NULL, alerta_sense_cotxe = TRUE, updated_at = NOW()
					WHERE cotxe_inscripcio_id = $1 AND estat = 'confirmat'
				`, existingInscripcioID)
				if err != nil {
					return nil, err
				}
			} else {
				var passCount int
				_ = tx.QueryRow(ctx, `SELECT COUNT(*) FROM club_sortida_inscripcions WHERE cotxe_inscripcio_id = $1 AND estat = 'confirmat'`, existingInscripcioID).Scan(&passCount)
				if cf.CotxePlacesTotals < passCount {
					return nil, fmt.Errorf("ja tens %d passatgers assignats; no pots reduir a %d places", passCount, cf.CotxePlacesTotals)
				}
			}
		}

		err = tx.QueryRow(ctx, `
			UPDATE club_sortida_inscripcions
			SET extern_id = COALESCE($1, extern_id),
			    nom = $2, cognoms = $3, email = $4, email_normalitzat = $5,
			    telefon = $6, poblacio = $7, modalitat_id = $8,
			    transport_tipus = $9, cotxe_origen = $10, cotxe_hora = $11,
			    cotxe_places_totals = $12, cotxe_notes = $13, cotxe_inscripcio_id = $14,
			    estat_solicitud = $15, alerta_sense_cotxe = FALSE, estat = 'confirmat', updated_at = NOW()
			WHERE id = $16
			RETURNING id, manage_token
		`, nullableUUID(externID), nom, cognoms, email, emailNorm,
			telefon, poblacio, nullableUUID(cf.ModalitatID),
			cf.TransportTipus, strings.TrimSpace(cf.CotxeOrigen), strings.TrimSpace(cf.CotxeHora),
			cf.CotxePlacesTotals, strings.TrimSpace(cf.CotxeNotes), nullableUUID(cf.CotxeInscripcioID),
			estatSolicitud, existingInscripcioID,
		).Scan(&inscripcioID, &manageToken)
		if err != nil {
			return nil, err
		}
	} else {
		manageToken = generateClubToken("cm_", 12)
		err = tx.QueryRow(ctx, `
			INSERT INTO club_sortida_inscripcions
				(sortida_id, tipus, usuari_id, extern_id, nom, cognoms, email, email_normalitzat,
				 telefon, poblacio, modalitat_id, transport_tipus, cotxe_origen, cotxe_hora,
				 cotxe_places_totals, cotxe_notes, cotxe_inscripcio_id, estat_solicitud, manage_token)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
			RETURNING id
		`, sortidaID, tipus, nullableUUID(usuariID), nullableUUID(externID),
			nom, cognoms, email, emailNorm,
			telefon, poblacio, nullableUUID(cf.ModalitatID),
			cf.TransportTipus, strings.TrimSpace(cf.CotxeOrigen), strings.TrimSpace(cf.CotxeHora),
			cf.CotxePlacesTotals, strings.TrimSpace(cf.CotxeNotes), nullableUUID(cf.CotxeInscripcioID),
			estatSolicitud, manageToken,
		).Scan(&inscripcioID)
		if err != nil {
			return nil, err
		}
	}

	var out models.ClubSortidaInscripcio
	err = tx.QueryRow(ctx, `
		SELECT i.id, i.sortida_id, i.tipus, i.usuari_id::text, i.extern_id::text,
		       i.nom, i.cognoms, i.email, i.telefon, i.poblacio,
		       i.modalitat_id::text, COALESCE(m.nom, ''), i.transport_tipus,
		       i.cotxe_origen, i.cotxe_hora, i.cotxe_places_totals, i.cotxe_notes,
		       i.cotxe_inscripcio_id::text, i.manage_token, i.estat_solicitud, i.alerta_sense_cotxe, i.estat,
		       i.created_at, i.updated_at
		FROM club_sortida_inscripcions i
		LEFT JOIN club_sortida_modalitats m ON m.id = i.modalitat_id
		WHERE i.id = $1
	`, inscripcioID).Scan(
		&out.ID, &out.SortidaID, &out.Tipus, &out.UsuariID, &out.ExternID,
		&out.Nom, &out.Cognoms, &out.Email, &out.Telefon, &out.Poblacio,
		&out.ModalitatID, &out.ModalitatNom, &out.TransportTipus,
		&out.CotxeOrigen, &out.CotxeHora, &out.CotxePlacesTotals, &out.CotxeNotes,
		&out.CotxeInscripcioID, &out.ManageToken, &out.EstatSolicitud, &out.AlertaSenseCotxe, &out.Estat,
		&out.CreatedAt, &out.UpdatedAt,
	)
	return &out, err
}

func nullableStringPtr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func (s *PostgresStore) UpsertClubInscripcioInterna(ctx context.Context, sortidaID, usuariID string, req models.InscriureInternRequest) (*models.ClubSortidaInscripcio, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	// Obtenir dades de l'usuari intern i de la seva fitxa fiscal si n'hi ha (població, telèfon)
	var nom, cognoms, email, telefon, poblacio string
	err = tx.QueryRow(ctx, `
		SELECT COALESCE(u.nom, ''), COALESCE(u.cognoms, ''), COALESCE(u.email, ''),
		       COALESCE(fc.telefon, ''), COALESCE(NULLIF(TRIM($2), ''), fc.poblacio, '')
		FROM usuaris u
		LEFT JOIN fin_clients fc ON fc.usuari_id = u.id
		WHERE u.id = $1
	`, usuariID, req.Poblacio).Scan(&nom, &cognoms, &email, &telefon, &poblacio)
	if err != nil {
		return nil, fmt.Errorf("usuari no trobat (%v)", err)
	}

	var existingID string
	_ = tx.QueryRow(ctx, `
		SELECT id FROM club_sortida_inscripcions
		WHERE sortida_id = $1 AND usuari_id = $2::uuid AND estat = 'confirmat'
		LIMIT 1
	`, sortidaID, usuariID).Scan(&existingID)

	res, err := s.applyRegistrationWithCarpoolTx(
		ctx, tx, sortidaID, "intern", &usuariID, nil,
		nom, cognoms, email, strings.ToLower(strings.TrimSpace(email)), telefon, poblacio,
		carpoolFields{
			ModalitatID:       req.ModalitatID,
			TransportTipus:    req.TransportTipus,
			CotxeOrigen:       req.CotxeOrigen,
			CotxeHora:         req.CotxeHora,
			CotxePlacesTotals: req.CotxePlacesTotals,
			CotxeNotes:        req.CotxeNotes,
			CotxeInscripcioID: req.CotxeInscripcioID,
		},
		existingID,
	)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return res, nil
}

func (s *PostgresStore) UpsertClubInscripcioExternaByToken(ctx context.Context, publicToken string, req models.InscriureExternRequest) (*models.ClubSortidaInscripcio, *models.ClubSortida, error) {
	nom := strings.TrimSpace(req.Nom)
	cognoms := strings.TrimSpace(req.Cognoms)
	email := strings.TrimSpace(req.Email)
	emailNorm := strings.ToLower(email)
	telefon := strings.TrimSpace(req.Telefon)
	poblacio := strings.TrimSpace(req.Poblacio)

	if nom == "" || emailNorm == "" || !strings.Contains(emailNorm, "@") || telefon == "" || poblacio == "" {
		return nil, nil, fmt.Errorf("nom, telèfon, població i correu electrònic vàlid són obligatoris")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx)

	var sortidaID string
	err = tx.QueryRow(ctx, `SELECT id FROM club_sortides WHERE public_token = $1`, publicToken).Scan(&sortidaID)
	if err != nil {
		return nil, nil, fmt.Errorf("sortida no trobada")
	}

	// Upsert al Directori / CRM d'Externs
	var externID string
	var consentTime *time.Time
	if req.AcceptaEmails {
		now := time.Now()
		consentTime = &now
	}
	err = tx.QueryRow(ctx, `
		INSERT INTO club_contactes_externs
			(nom, cognoms, email, email_normalitzat, telefon, poblacio, accepta_emails, data_consentiment_emails)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (email_normalitzat) DO UPDATE SET
			nom = EXCLUDED.nom,
			cognoms = COALESCE(NULLIF(EXCLUDED.cognoms, ''), club_contactes_externs.cognoms),
			email = EXCLUDED.email,
			telefon = EXCLUDED.telefon,
			poblacio = EXCLUDED.poblacio,
			accepta_emails = EXCLUDED.accepta_emails,
			data_consentiment_emails = CASE
				WHEN EXCLUDED.accepta_emails THEN COALESCE(club_contactes_externs.data_consentiment_emails, NOW())
				ELSE club_contactes_externs.data_consentiment_emails
			END,
			updated_at = NOW()
		RETURNING id
	`, nom, cognoms, email, emailNorm, telefon, poblacio, req.AcceptaEmails, consentTime).Scan(&externID)
	if err != nil {
		return nil, nil, err
	}

	// Detectar si ja estava inscrit (per manage_token o per email)
	var existingID string
	if strings.TrimSpace(req.ManageToken) != "" {
		_ = tx.QueryRow(ctx, `
			SELECT id FROM club_sortida_inscripcions
			WHERE sortida_id = $1 AND manage_token = $2 AND estat = 'confirmat'
			LIMIT 1
		`, sortidaID, strings.TrimSpace(req.ManageToken)).Scan(&existingID)
	}
	if existingID == "" {
		var dupID string
		if errDup := tx.QueryRow(ctx, `
			SELECT id FROM club_sortida_inscripcions
			WHERE sortida_id = $1 AND email_normalitzat = $2 AND estat = 'confirmat'
			LIMIT 1
		`, sortidaID, emailNorm).Scan(&dupID); errDup == nil && dupID != "" {
			return nil, nil, fmt.Errorf("ja existeix una inscripció confirmada amb aquest correu; utilitza l'enllaç de gestió del correu de confirmació per modificar-la")
		}
	}

	res, err := s.applyRegistrationWithCarpoolTx(
		ctx, tx, sortidaID, "extern", nil, &externID,
		nom, cognoms, email, emailNorm, telefon, poblacio,
		carpoolFields{
			ModalitatID:       req.ModalitatID,
			TransportTipus:    req.TransportTipus,
			CotxeOrigen:       req.CotxeOrigen,
			CotxeHora:         req.CotxeHora,
			CotxePlacesTotals: req.CotxePlacesTotals,
			CotxeNotes:        req.CotxeNotes,
			CotxeInscripcioID: req.CotxeInscripcioID,
		},
		existingID,
	)
	if err != nil {
		return nil, nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	sortida, _ := s.getClubSortidaHeader(ctx, "s.id = $1", sortidaID, nil)
	return res, sortida, nil
}

func (s *PostgresStore) CancelClubInscripcio(ctx context.Context, sortidaID string, usuariID *string, publicToken string, manageToken string) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var inscripcioID, prevTransport string
	if usuariID != nil && *usuariID != "" && sortidaID != "" {
		err = tx.QueryRow(ctx, `
			SELECT id, transport_tipus FROM club_sortida_inscripcions
			WHERE sortida_id = $1 AND usuari_id = $2::uuid AND estat = 'confirmat'
			FOR UPDATE
		`, sortidaID, *usuariID).Scan(&inscripcioID, &prevTransport)
	} else {
		err = tx.QueryRow(ctx, `
			SELECT i.id, i.transport_tipus
			FROM club_sortida_inscripcions i
			JOIN club_sortides s ON s.id = i.sortida_id
			WHERE s.public_token = $1 AND i.manage_token = $2 AND i.estat = 'confirmat'
			FOR UPDATE
		`, publicToken, strings.TrimSpace(manageToken)).Scan(&inscripcioID, &prevTransport)
	}
	if err != nil {
		return fmt.Errorf("inscripció activa no trobada")
	}

	if prevTransport == "ofereix_cotxe" {
		_, err = tx.Exec(ctx, `
			UPDATE club_sortida_inscripcions
			SET transport_tipus = 'pendent_cotxe', cotxe_inscripcio_id = NULL, alerta_sense_cotxe = TRUE, updated_at = NOW()
			WHERE cotxe_inscripcio_id = $1 AND estat = 'confirmat'
		`, inscripcioID)
		if err != nil {
			return err
		}
	}

	_, err = tx.Exec(ctx, `
		UPDATE club_sortida_inscripcions
		SET estat = 'cancel_lat', cotxe_inscripcio_id = NULL, updated_at = NOW()
		WHERE id = $1
	`, inscripcioID)
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// ============================================================
// 3. Coordinació Backoffice de Cotxes i Inscrits
// ============================================================

func (s *PostgresStore) GetClubSortidaCoordinacio(ctx context.Context, sortidaID string) (*models.ClubSortidaCoordinacioResponse, error) {
	header, err := s.getClubSortidaHeader(ctx, "s.id = $1", sortidaID, nil)
	if err != nil {
		return nil, err
	}

	rows, err := s.pool.Query(ctx, `
		SELECT i.id, i.sortida_id, i.tipus, i.usuari_id::text, i.extern_id::text,
		       i.nom, i.cognoms, i.email, i.telefon, i.poblacio,
		       i.modalitat_id::text, COALESCE(m.nom, ''), i.transport_tipus,
		       i.cotxe_origen, i.cotxe_hora, i.cotxe_places_totals, i.cotxe_notes,
		       i.cotxe_inscripcio_id::text, i.manage_token, i.estat_solicitud, i.alerta_sense_cotxe, i.estat,
		       i.created_at, i.updated_at
		FROM club_sortida_inscripcions i
		LEFT JOIN club_sortida_modalitats m ON m.id = i.modalitat_id
		WHERE i.sortida_id = $1 AND i.estat = 'confirmat'
		ORDER BY i.alerta_sense_cotxe DESC, i.created_at ASC
	`, sortidaID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	all := []models.ClubSortidaInscripcio{}
	passatgersByCar := map[string][]models.ClubSortidaInscripcio{}
	drivers := []models.ClubSortidaInscripcio{}
	pendents := []models.ClubSortidaInscripcio{}
	propis := []models.ClubSortidaInscripcio{}

	for rows.Next() {
		var r models.ClubSortidaInscripcio
		if err := rows.Scan(
			&r.ID, &r.SortidaID, &r.Tipus, &r.UsuariID, &r.ExternID,
			&r.Nom, &r.Cognoms, &r.Email, &r.Telefon, &r.Poblacio,
			&r.ModalitatID, &r.ModalitatNom, &r.TransportTipus,
			&r.CotxeOrigen, &r.CotxeHora, &r.CotxePlacesTotals, &r.CotxeNotes,
			&r.CotxeInscripcioID, &r.ManageToken, &r.EstatSolicitud, &r.AlertaSenseCotxe, &r.Estat,
			&r.CreatedAt, &r.UpdatedAt,
		); err != nil {
			return nil, err
		}
		all = append(all, r)
		switch r.TransportTipus {
		case "ofereix_cotxe":
			drivers = append(drivers, r)
		case "passatger":
			if r.CotxeInscripcioID != nil {
				passatgersByCar[*r.CotxeInscripcioID] = append(passatgersByCar[*r.CotxeInscripcioID], r)
			} else {
				pendents = append(pendents, r)
			}
		case "pendent_cotxe":
			pendents = append(pendents, r)
		default:
			propis = append(propis, r)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	cotxes := []models.ClubCarCoordGroup{}
	for _, d := range drivers {
		ps := passatgersByCar[d.ID]
		if ps == nil {
			ps = []models.ClubSortidaInscripcio{}
		}
		acceptedCount := 0
		for _, p := range ps {
			if p.EstatSolicitud == "" || p.EstatSolicitud == "acceptat" {
				acceptedCount++
			}
		}
		lliures := d.CotxePlacesTotals - acceptedCount
		if lliures < 0 {
			lliures = 0
		}
		cotxes = append(cotxes, models.ClubCarCoordGroup{
			Conductor:  d,
			Passatgers: ps,
			Lliures:    lliures,
		})
	}

	return &models.ClubSortidaCoordinacioResponse{
		Sortida:       *header,
		Cotxes:        cotxes,
		PendentsCotxe: pendents,
		Propis:        propis,
		Inscrits:      all,
	}, nil
}

func (s *PostgresStore) AssignarCotxeManual(ctx context.Context, inscripcioID string, cotxeInscripcioID *string) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var sortidaID, currTransport string
	err = tx.QueryRow(ctx, `
		SELECT sortida_id, transport_tipus
		FROM club_sortida_inscripcions
		WHERE id = $1 AND estat = 'confirmat'
		FOR UPDATE
	`, inscripcioID).Scan(&sortidaID, &currTransport)
	if err != nil {
		return fmt.Errorf("inscripció no trobada")
	}
	if currTransport == "ofereix_cotxe" {
		return fmt.Errorf("aquesta persona és conductora d'un cotxe")
	}

	if cotxeInscripcioID != nil && *cotxeInscripcioID != "" {
		var dSortida, dTransp, dEstat string
		var totals int
		errD := tx.QueryRow(ctx, `
			SELECT sortida_id, transport_tipus, estat, cotxe_places_totals
			FROM club_sortida_inscripcions WHERE id = $1 FOR UPDATE
		`, *cotxeInscripcioID).Scan(&dSortida, &dTransp, &dEstat, &totals)
		if errD != nil || dSortida != sortidaID || dTransp != "ofereix_cotxe" || dEstat != "confirmat" {
			return fmt.Errorf("cotxe destí no vàlid")
		}
		var occupied int
		_ = tx.QueryRow(ctx, `
			SELECT COUNT(*) FROM club_sortida_inscripcions
			WHERE cotxe_inscripcio_id = $1 AND estat = 'confirmat' AND estat_solicitud = 'acceptat' AND id <> $2
		`, *cotxeInscripcioID, inscripcioID).Scan(&occupied)
		if occupied >= totals {
			return fmt.Errorf("aquest cotxe no té places lliures")
		}

		_, err = tx.Exec(ctx, `
			UPDATE club_sortida_inscripcions
			SET transport_tipus = 'passatger', cotxe_inscripcio_id = $1, estat_solicitud = 'acceptat', alerta_sense_cotxe = FALSE, updated_at = NOW()
			WHERE id = $2
		`, *cotxeInscripcioID, inscripcioID)
	} else {
		_, err = tx.Exec(ctx, `
			UPDATE club_sortida_inscripcions
			SET transport_tipus = 'pendent_cotxe', cotxe_inscripcio_id = NULL, estat_solicitud = 'acceptat', alerta_sense_cotxe = FALSE, updated_at = NOW()
			WHERE id = $1
		`, inscripcioID)
	}
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// ============================================================
// 4. Àlbum de Fotos tipus "Hoffman" (Cloudflare R2 Zero-Disc)
// ============================================================

func (s *PostgresStore) ListClubSortidaFotos(ctx context.Context, sortidaID string, viewerUserID *string, viewerEmail string, isCoach bool) ([]models.ClubSortidaFoto, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, sortida_id, r2_key, url, peu_foto, amplada, alcada, mida_bytes,
		       pujat_per_usuari_id::text, pujat_per_nom, pujat_per_email, ordre, created_at
		FROM club_sortida_fotos
		WHERE sortida_id = $1
		ORDER BY created_at DESC, ordre ASC
	`, sortidaID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	cleanViewerEmail := strings.ToLower(strings.TrimSpace(viewerEmail))
	list := []models.ClubSortidaFoto{}
	for rows.Next() {
		var f models.ClubSortidaFoto
		var uploaderEmail string
		if err := rows.Scan(
			&f.ID, &f.SortidaID, &f.R2Key, &f.URL, &f.PeuFoto, &f.Amplada, &f.Alcada, &f.MidaBytes,
			&f.PujatPerUsuariID, &f.PujatPerNom, &uploaderEmail, &f.Ordre, &f.CreatedAt,
		); err != nil {
			return nil, err
		}
		if isCoach {
			f.PotEsborrar = true
		} else if viewerUserID != nil && *viewerUserID != "" && f.PujatPerUsuariID != nil && *f.PujatPerUsuariID == *viewerUserID {
			f.PotEsborrar = true
		} else if cleanViewerEmail != "" && uploaderEmail != "" && strings.ToLower(strings.TrimSpace(uploaderEmail)) == cleanViewerEmail {
			f.PotEsborrar = true
		}
		list = append(list, f)
	}
	return list, rows.Err()
}

func (s *PostgresStore) VerifyClubExternUploadAuth(ctx context.Context, publicToken, email, manageToken string) (sortidaID string, uploaderNom string, uploaderEmail string, err error) {
	err = s.pool.QueryRow(ctx, `SELECT id FROM club_sortides WHERE public_token = $1`, publicToken).Scan(&sortidaID)
	if err != nil {
		return "", "", "", fmt.Errorf("sortida no trobada")
	}
	if strings.TrimSpace(manageToken) != "" {
		var nom, cognoms, em string
		errM := s.pool.QueryRow(ctx, `
			SELECT nom, cognoms, email_normalitzat
			FROM club_sortida_inscripcions
			WHERE sortida_id = $1 AND manage_token = $2 AND estat = 'confirmat'
			LIMIT 1
		`, sortidaID, strings.TrimSpace(manageToken)).Scan(&nom, &cognoms, &em)
		if errM == nil {
			return sortidaID, formatNomCurt(nom, cognoms), em, nil
		}
	}
	cleanEmail := strings.ToLower(strings.TrimSpace(email))
	if cleanEmail == "" {
		return "", "", "", fmt.Errorf("indica el correu electrònic amb què et vas inscriure a la sortida per poder pujar fotos")
	}
	var nom, cognoms string
	errE := s.pool.QueryRow(ctx, `
		SELECT nom, cognoms
		FROM club_sortida_inscripcions
		WHERE sortida_id = $1 AND email_normalitzat = $2 AND estat = 'confirmat'
		LIMIT 1
	`, sortidaID, cleanEmail).Scan(&nom, &cognoms)
	if errE != nil {
		return "", "", "", fmt.Errorf("només els inscrits a aquesta sortida hi poden pujar fotos")
	}
	return sortidaID, formatNomCurt(nom, cognoms), cleanEmail, nil
}

func (s *PostgresStore) AddClubSortidaFoto(ctx context.Context, sortidaID string, usuariID *string, uploaderNom, uploaderEmail string, req models.CreateClubFotoRequest) (*models.ClubSortidaFoto, error) {
	var f models.ClubSortidaFoto
	var upEmail string
	err := s.pool.QueryRow(ctx, `
		INSERT INTO club_sortida_fotos
			(sortida_id, r2_key, url, peu_foto, amplada, alcada, mida_bytes, pujat_per_usuari_id, pujat_per_nom, pujat_per_email)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		RETURNING id, sortida_id, r2_key, url, peu_foto, amplada, alcada, mida_bytes,
		          pujat_per_usuari_id::text, pujat_per_nom, pujat_per_email, ordre, created_at
	`, sortidaID, strings.TrimSpace(req.R2Key), strings.TrimSpace(req.URL),
		strings.TrimSpace(req.PeuFoto), req.Amplada, req.Alcada, req.MidaBytes,
		nullableUUID(usuariID), strings.TrimSpace(uploaderNom), strings.ToLower(strings.TrimSpace(uploaderEmail)),
	).Scan(
		&f.ID, &f.SortidaID, &f.R2Key, &f.URL, &f.PeuFoto, &f.Amplada, &f.Alcada, &f.MidaBytes,
		&f.PujatPerUsuariID, &f.PujatPerNom, &upEmail, &f.Ordre, &f.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	f.PotEsborrar = true
	return &f, nil
}

func (s *PostgresStore) DeleteClubSortidaFoto(ctx context.Context, sortidaID, fotoID string, usuariID *string, viewerEmail string, isCoach bool) (r2Key string, url string, err error) {
	var ownerUserID *string
	var ownerEmail string
	err = s.pool.QueryRow(ctx, `
		SELECT r2_key, url, pujat_per_usuari_id::text, pujat_per_email
		FROM club_sortida_fotos
		WHERE id = $1 AND sortida_id = $2
	`, fotoID, sortidaID).Scan(&r2Key, &url, &ownerUserID, &ownerEmail)
	if err != nil {
		return "", "", fmt.Errorf("fotografia no trobada")
	}

	canDelete := isCoach
	if !canDelete && usuariID != nil && *usuariID != "" && ownerUserID != nil && *ownerUserID == *usuariID {
		canDelete = true
	}
	if !canDelete && viewerEmail != "" && ownerEmail != "" && strings.ToLower(strings.TrimSpace(viewerEmail)) == strings.ToLower(strings.TrimSpace(ownerEmail)) {
		canDelete = true
	}
	if !canDelete {
		return "", "", fmt.Errorf("només pots esborrar les teves pròpies fotografies")
	}

	if _, err := s.pool.Exec(ctx, `DELETE FROM club_sortida_fotos WHERE id = $1`, fotoID); err != nil {
		return "", "", err
	}
	return r2Key, url, nil
}

func (s *PostgresStore) DeleteClubSortidaFotosBatch(ctx context.Context, sortidaID string, fotoIDs []string, deleteAll bool) ([]string, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var rows pgx.Rows
	if deleteAll {
		rows, err = tx.Query(ctx, `SELECT r2_key FROM club_sortida_fotos WHERE sortida_id = $1 AND r2_key <> ''`, sortidaID)
	} else if len(fotoIDs) > 0 {
		rows, err = tx.Query(ctx, `SELECT r2_key FROM club_sortida_fotos WHERE sortida_id = $1 AND id = ANY($2::uuid[]) AND r2_key <> ''`, sortidaID, fotoIDs)
	} else {
		return []string{}, nil
	}
	if err != nil {
		return nil, err
	}
	keys := []string{}
	for rows.Next() {
		var k string
		if rows.Scan(&k) == nil && k != "" {
			keys = append(keys, k)
		}
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	if deleteAll {
		if _, err := tx.Exec(ctx, `DELETE FROM club_sortida_fotos WHERE sortida_id = $1`, sortidaID); err != nil {
			return nil, err
		}
	} else {
		if _, err := tx.Exec(ctx, `DELETE FROM club_sortida_fotos WHERE sortida_id = $1 AND id = ANY($2::uuid[])`, sortidaID, fotoIDs); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return keys, nil
}

// ============================================================
// 5. CRM Directori d'Externs
// ============================================================

func (s *PostgresStore) ListClubExterns(ctx context.Context, onlyOptIn bool, captatFilter *bool, query string) ([]models.ClubContacteExtern, error) {
	conds := []string{"1=1"}
	args := []interface{}{}
	argIdx := 1

	if onlyOptIn {
		conds = append(conds, "e.accepta_emails = TRUE")
	}
	if captatFilter != nil {
		conds = append(conds, fmt.Sprintf("e.captat_per_la_secta = $%d", argIdx))
		args = append(args, *captatFilter)
		argIdx++
	}
	if q := strings.TrimSpace(query); q != "" {
		conds = append(conds, fmt.Sprintf("(LOWER(e.nom || ' ' || e.cognoms || ' ' || e.email || ' ' || e.poblacio || ' ' || e.telefon) LIKE $%d)", argIdx))
		args = append(args, "%"+strings.ToLower(q)+"%")
		argIdx++
	}

	rows, err := s.pool.Query(ctx, fmt.Sprintf(`
		SELECT e.id, e.nom, e.cognoms, e.email, e.telefon, e.poblacio,
		       e.accepta_emails, e.data_consentiment_emails,
		       e.captat_per_la_secta, e.captat_at, e.atleta_id::text, e.notes,
		       COUNT(i.id) FILTER (WHERE i.estat = 'confirmat') AS num_sortides,
		       MAX(s.data_hora) FILTER (WHERE i.estat = 'confirmat') AS ultima_sortida_at,
		       e.created_at, e.updated_at
		FROM club_contactes_externs e
		LEFT JOIN club_sortida_inscripcions i ON i.extern_id = e.id
		LEFT JOIN club_sortides s ON s.id = i.sortida_id
		WHERE %s
		GROUP BY e.id
		ORDER BY e.captat_per_la_secta DESC, e.updated_at DESC
	`, strings.Join(conds, " AND ")), args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.ClubContacteExtern{}
	for rows.Next() {
		var c models.ClubContacteExtern
		if err := rows.Scan(
			&c.ID, &c.Nom, &c.Cognoms, &c.Email, &c.Telefon, &c.Poblacio,
			&c.AcceptaEmails, &c.DataConsentimentEmails,
			&c.CaptatPerLaSecta, &c.CaptatAt, &c.AtletaID, &c.Notes,
			&c.NumSortides, &c.UltimaSortidaAt, &c.CreatedAt, &c.UpdatedAt,
		); err != nil {
			return nil, err
		}
		list = append(list, c)
	}
	return list, rows.Err()
}

func (s *PostgresStore) UpdateClubExtern(ctx context.Context, id string, req models.UpdateClubExternRequest) (*models.ClubContacteExtern, error) {
	if req.CaptatPerLaSecta != nil {
		if *req.CaptatPerLaSecta {
			_, err := s.pool.Exec(ctx, `
				UPDATE club_contactes_externs
				SET captat_per_la_secta = TRUE, captat_at = COALESCE(captat_at, NOW()), updated_at = NOW()
				WHERE id = $1
			`, id)
			if err != nil {
				return nil, err
			}
		} else {
			_, err := s.pool.Exec(ctx, `
				UPDATE club_contactes_externs
				SET captat_per_la_secta = FALSE, captat_at = NULL, updated_at = NOW()
				WHERE id = $1
			`, id)
			if err != nil {
				return nil, err
			}
		}
	}
	if req.AcceptaEmails != nil {
		_, err := s.pool.Exec(ctx, `
			UPDATE club_contactes_externs
			SET accepta_emails = $1,
			    data_consentiment_emails = CASE WHEN $1 THEN COALESCE(data_consentiment_emails, NOW()) ELSE data_consentiment_emails END,
			    updated_at = NOW()
			WHERE id = $2
		`, *req.AcceptaEmails, id)
		if err != nil {
			return nil, err
		}
	}
	if req.Notes != nil {
		if _, err := s.pool.Exec(ctx, `UPDATE club_contactes_externs SET notes = $1, updated_at = NOW() WHERE id = $2`, strings.TrimSpace(*req.Notes), id); err != nil {
			return nil, err
		}
	}
	if req.AtletaID != nil {
		if _, err := s.pool.Exec(ctx, `UPDATE club_contactes_externs SET atleta_id = $1, updated_at = NOW() WHERE id = $2`, nullableUUID(req.AtletaID), id); err != nil {
			return nil, err
		}
	}

	var c models.ClubContacteExtern
	err := s.pool.QueryRow(ctx, `
		SELECT e.id, e.nom, e.cognoms, e.email, e.telefon, e.poblacio,
		       e.accepta_emails, e.data_consentiment_emails,
		       e.captat_per_la_secta, e.captat_at, e.atleta_id::text, e.notes,
		       COUNT(i.id) FILTER (WHERE i.estat = 'confirmat') AS num_sortides,
		       MAX(s.data_hora) FILTER (WHERE i.estat = 'confirmat') AS ultima_sortida_at,
		       e.created_at, e.updated_at
		FROM club_contactes_externs e
		LEFT JOIN club_sortida_inscripcions i ON i.extern_id = e.id
		LEFT JOIN club_sortides s ON s.id = i.sortida_id
		WHERE e.id = $1
		GROUP BY e.id
	`, id).Scan(
		&c.ID, &c.Nom, &c.Cognoms, &c.Email, &c.Telefon, &c.Poblacio,
		&c.AcceptaEmails, &c.DataConsentimentEmails,
		&c.CaptatPerLaSecta, &c.CaptatAt, &c.AtletaID, &c.Notes,
		&c.NumSortides, &c.UltimaSortidaAt, &c.CreatedAt, &c.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &c, nil
}
