package store

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"

	"trainee-backend/internal/models"
)

func isValidCarpoolEventTipus(t string) bool {
	return t == "sortida" || t == "cursa" || t == "training_camp"
}

func (s *PostgresStore) ListClubCarpoolEvents(ctx context.Context, usuariID, filterTipus string) ([]models.ClubCarpoolEventItem, error) {
	items := []models.ClubCarpoolEventItem{}

	// 1. Sortides del Club (estat oberta o tancada)
	if filterTipus == "" || filterTipus == "sortida" {
		rows, err := s.pool.Query(ctx, `
			SELECT s.id, s.titol, s.data_hora, s.punt_trobada, s.esport,
			       (SELECT COUNT(*) FROM club_sortida_inscripcions i
			        WHERE i.sortida_id = s.id AND i.estat = 'confirmat' AND i.transport_tipus = 'ofereix_cotxe') AS cotxes_count,
			       COALESCE((
			           SELECT SUM(GREATEST(0, c.cotxe_places_totals - (
			               SELECT COUNT(*) FROM club_sortida_inscripcions p
			               WHERE p.cotxe_inscripcio_id = c.id AND p.estat = 'confirmat'
			           )))
			           FROM club_sortida_inscripcions c
			           WHERE c.sortida_id = s.id AND c.estat = 'confirmat' AND c.transport_tipus = 'ofereix_cotxe'
			       ), 0) AS places_lliures,
			       (SELECT COUNT(*) FROM club_sortida_inscripcions i
			        WHERE i.sortida_id = s.id AND i.estat = 'confirmat' AND i.transport_tipus = 'pendent_cotxe') AS pendents_count,
			       COALESCE((SELECT i.transport_tipus FROM club_sortida_inscripcions i
			                 WHERE i.sortida_id = s.id AND i.usuari_id = $1::uuid AND i.estat = 'confirmat' LIMIT 1), '') AS meu_transport,
			       COALESCE((SELECT i.cotxe_origen FROM club_sortida_inscripcions i
			                 WHERE i.sortida_id = s.id AND i.usuari_id = $1::uuid AND i.estat = 'confirmat' LIMIT 1), '') AS meu_cotxe_origen,
			       EXISTS(SELECT 1 FROM club_sortida_inscripcions i
			              WHERE i.sortida_id = s.id AND i.usuari_id = $1::uuid AND i.estat = 'confirmat') AS estic_inscrit
			FROM club_sortides s
			WHERE s.estat IN ('oberta', 'tancada')
			ORDER BY s.data_hora ASC
		`, usuariID)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var it models.ClubCarpoolEventItem
			it.Tipus = "sortida"
			if err := rows.Scan(
				&it.EventID, &it.Titol, &it.DataHora, &it.Ubicacio, &it.Esport,
				&it.CotxesCount, &it.PlacesLliures, &it.PendentsCount,
				&it.MeuTransport, &it.MeuCotxeOrigen, &it.EsticInscrit,
			); err != nil {
				rows.Close()
				return nil, err
			}
			items = append(items, it)
		}
		rows.Close()
	}

	// 2. Curses d'Equip (recents i futures)
	if filterTipus == "" || filterTipus == "cursa" {
		rows, err := s.pool.Query(ctx, `
			SELECT tc.id, tc.nom, tc.data_inici::timestamptz, COALESCE(tc.localitzacio, ''), COALESCE(tc.modalitat, 'Competició'),
			       (SELECT COUNT(*) FROM club_carpool_entries c
			        WHERE c.event_tipus = 'cursa' AND c.event_id = tc.id AND c.transport_tipus = 'ofereix_cotxe') AS cotxes_count,
			       COALESCE((
			           SELECT SUM(GREATEST(0, c.cotxe_places_totals - (
			               SELECT COUNT(*) FROM club_carpool_entries p
			               WHERE p.cotxe_entry_id = c.id AND p.transport_tipus = 'passatger'
			           )))
			           FROM club_carpool_entries c
			           WHERE c.event_tipus = 'cursa' AND c.event_id = tc.id AND c.transport_tipus = 'ofereix_cotxe'
			       ), 0) AS places_lliures,
			       (SELECT COUNT(*) FROM club_carpool_entries c
			        WHERE c.event_tipus = 'cursa' AND c.event_id = tc.id AND c.transport_tipus = 'pendent_cotxe') AS pendents_count,
			       COALESCE((SELECT c.transport_tipus FROM club_carpool_entries c
			                 WHERE c.event_tipus = 'cursa' AND c.event_id = tc.id AND c.usuari_id = $1::uuid LIMIT 1), '') AS meu_transport,
			       COALESCE((SELECT c.cotxe_origen FROM club_carpool_entries c
			                 WHERE c.event_tipus = 'cursa' AND c.event_id = tc.id AND c.usuari_id = $1::uuid LIMIT 1), '') AS meu_cotxe_origen,
			       EXISTS(SELECT 1 FROM club_carpool_entries c
			              WHERE c.event_tipus = 'cursa' AND c.event_id = tc.id AND c.usuari_id = $1::uuid)
			       OR EXISTS(SELECT 1 FROM team_competition_participants tp
			                 WHERE tp.team_competition_id = tc.id AND tp.usuari_id = $1::uuid) AS estic_inscrit
			FROM team_competitions tc
			WHERE tc.data_inici >= CURRENT_DATE - INTERVAL '14 days'
			ORDER BY tc.data_inici ASC
		`, usuariID)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var it models.ClubCarpoolEventItem
			it.Tipus = "cursa"
			if err := rows.Scan(
				&it.EventID, &it.Titol, &it.DataHora, &it.Ubicacio, &it.Esport,
				&it.CotxesCount, &it.PlacesLliures, &it.PendentsCount,
				&it.MeuTransport, &it.MeuCotxeOrigen, &it.EsticInscrit,
			); err != nil {
				rows.Close()
				return nil, err
			}
			items = append(items, it)
		}
		rows.Close()
	}

	// Lot 4 afegirà Training Camps aquí sota

	sort.Slice(items, func(i, j int) bool {
		if items[i].DataHora.Equal(items[j].DataHora) {
			return items[i].Titol < items[j].Titol
		}
		return items[i].DataHora.Before(items[j].DataHora)
	})

	return items, nil
}

func (s *PostgresStore) GetClubCarpoolEventDetail(ctx context.Context, tipus, eventID, usuariID string) (*models.ClubCarpoolEventDetail, error) {
	if !isValidCarpoolEventTipus(tipus) {
		return nil, fmt.Errorf("tipus d'esdeveniment no vàlid")
	}

	detail := &models.ClubCarpoolEventDetail{
		Cotxes:   []models.ClubCarpoolCarItem{},
		Pendents: []models.ClubCarpoolPendingItem{},
	}

	if tipus == "sortida" {
		detail.Event.Tipus = "sortida"
		detail.Event.EventID = eventID
		if err := s.pool.QueryRow(ctx, `
			SELECT titol, data_hora, punt_trobada, esport
			FROM club_sortides WHERE id = $1
		`, eventID).Scan(&detail.Event.Titol, &detail.Event.DataHora, &detail.Event.Ubicacio, &detail.Event.Esport); err != nil {
			return nil, fmt.Errorf("sortida no trobada")
		}

		coord, err := s.GetClubSortidaCoordinacio(ctx, eventID)
		if err != nil {
			return nil, err
		}
		driverNames := map[string]string{}
		for _, grp := range coord.Cotxes {
			nom := strings.TrimSpace(grp.Conductor.Nom + " " + grp.Conductor.Cognoms)
			driverNames[grp.Conductor.ID] = nom
			pass := []models.ClubCarpoolPassengerItem{}
			for _, p := range grp.Passatgers {
				pUID := ""
				if p.UsuariID != nil {
					pUID = *p.UsuariID
				}
				pass = append(pass, models.ClubCarpoolPassengerItem{
					EntryID:        p.ID,
					UsuariID:       pUID,
					Nom:            strings.TrimSpace(p.Nom + " " + p.Cognoms),
					Tipus:          p.Tipus,
					EstatSolicitud: "acceptat",
				})
			}
			dUID := ""
			if grp.Conductor.UsuariID != nil {
				dUID = *grp.Conductor.UsuariID
			}
			detail.Cotxes = append(detail.Cotxes, models.ClubCarpoolCarItem{
				EntryID:           grp.Conductor.ID,
				UsuariID:          dUID,
				Nom:               nom,
				Tipus:             grp.Conductor.Tipus,
				CotxeOrigen:       grp.Conductor.CotxeOrigen,
				CotxeHora:         grp.Conductor.CotxeHora,
				CotxePlacesTotals: grp.Conductor.CotxePlacesTotals,
				PlacesOcupades:    len(pass),
				PlacesLliures:     grp.Lliures,
				CotxeNotes:        grp.Conductor.CotxeNotes,
				Passatgers:        pass,
			})
			detail.Event.PlacesLliures += grp.Lliures
		}
		detail.Event.CotxesCount = len(detail.Cotxes)

		for _, p := range coord.PendentsCotxe {
			pUID := ""
			if p.UsuariID != nil {
				pUID = *p.UsuariID
			}
			detail.Pendents = append(detail.Pendents, models.ClubCarpoolPendingItem{
				EntryID:          p.ID,
				UsuariID:         pUID,
				Nom:              strings.TrimSpace(p.Nom + " " + p.Cognoms),
				Tipus:            p.Tipus,
				CotxeOrigen:      p.CotxeOrigen,
				CotxeNotes:       p.CotxeNotes,
				AlertaSenseCotxe: p.AlertaSenseCotxe,
			})
		}
		detail.Event.PendentsCount = len(detail.Pendents)

		for _, ins := range coord.Inscrits {
			if ins.UsuariID != nil && *ins.UsuariID == usuariID {
				condNom := ""
				if ins.CotxeInscripcioID != nil {
					condNom = driverNames[*ins.CotxeInscripcioID]
				}
				detail.MeuEstat = &models.ClubCarpoolMyStatus{
					EntryID:           ins.ID,
					TransportTipus:    ins.TransportTipus,
					CotxeOrigen:       ins.CotxeOrigen,
					CotxeHora:         ins.CotxeHora,
					CotxePlacesTotals: ins.CotxePlacesTotals,
					CotxeNotes:        ins.CotxeNotes,
					CotxeEntryID:      ins.CotxeInscripcioID,
					ConductorNom:      condNom,
					AlertaSenseCotxe:  ins.AlertaSenseCotxe,
				}
				detail.Event.EsticInscrit = true
				detail.Event.MeuTransport = ins.TransportTipus
				detail.Event.MeuCotxeOrigen = ins.CotxeOrigen
				break
			}
		}
		return detail, nil
	}

	if tipus == "training_camp" {
		return nil, fmt.Errorf("training camps encara no estan disponibles (Lot 4)")
	}

	// tipus == "cursa"
	detail.Event.Tipus = "cursa"
	detail.Event.EventID = eventID
	var esport sqlNullStr
	var loc sqlNullStr
	if err := s.pool.QueryRow(ctx, `
		SELECT nom, data_inici::timestamptz, localitzacio, modalitat
		FROM team_competitions WHERE id = $1
	`, eventID).Scan(&detail.Event.Titol, &detail.Event.DataHora, &loc.V, &esport.V); err != nil {
		return nil, fmt.Errorf("cursa no trobada")
	}
	if loc.V != nil {
		detail.Event.Ubicacio = *loc.V
	}
	if esport.V != nil && *esport.V != "" {
		detail.Event.Esport = *esport.V
	} else {
		detail.Event.Esport = "Competició"
	}

	rows, err := s.pool.Query(ctx, `
		SELECT c.id, c.usuari_id::text, TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')),
		       c.transport_tipus, c.cotxe_origen, c.cotxe_hora, c.cotxe_places_totals,
		       c.cotxe_notes, c.cotxe_entry_id::text, c.estat_solicitud, c.alerta_sense_cotxe
		FROM club_carpool_entries c
		JOIN usuaris u ON u.id = c.usuari_id
		WHERE c.event_tipus = $1 AND c.event_id = $2
		ORDER BY c.alerta_sense_cotxe DESC, c.created_at ASC
	`, tipus, eventID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	type rowEntry struct {
		ID           string
		UsuariID     string
		Nom          string
		Transport    string
		Origen       string
		Hora         string
		PlacesTotals int
		Notes        string
		CotxeEntryID *string
		EstatSol     string
		Alerta       bool
	}
	all := []rowEntry{}
	driverNames := map[string]string{}
	passByCar := map[string][]models.ClubCarpoolPassengerItem{}

	for rows.Next() {
		var r rowEntry
		if err := rows.Scan(
			&r.ID, &r.UsuariID, &r.Nom, &r.Transport, &r.Origen, &r.Hora,
			&r.PlacesTotals, &r.Notes, &r.CotxeEntryID, &r.EstatSol, &r.Alerta,
		); err != nil {
			return nil, err
		}
		all = append(all, r)
		if r.Transport == "ofereix_cotxe" {
			driverNames[r.ID] = r.Nom
		}
		if r.Transport == "passatger" && r.CotxeEntryID != nil {
			passByCar[*r.CotxeEntryID] = append(passByCar[*r.CotxeEntryID], models.ClubCarpoolPassengerItem{
				EntryID:        r.ID,
				UsuariID:       r.UsuariID,
				Nom:            r.Nom,
				Tipus:          "intern",
				EstatSolicitud: r.EstatSol,
			})
		}
	}
	rows.Close()

	for _, r := range all {
		switch r.Transport {
		case "ofereix_cotxe":
			pass := passByCar[r.ID]
			if pass == nil {
				pass = []models.ClubCarpoolPassengerItem{}
			}
			lliures := r.PlacesTotals - len(pass)
			if lliures < 0 {
				lliures = 0
			}
			detail.Cotxes = append(detail.Cotxes, models.ClubCarpoolCarItem{
				EntryID:           r.ID,
				UsuariID:          r.UsuariID,
				Nom:               r.Nom,
				Tipus:             "intern",
				CotxeOrigen:       r.Origen,
				CotxeHora:         r.Hora,
				CotxePlacesTotals: r.PlacesTotals,
				PlacesOcupades:    len(pass),
				PlacesLliures:     lliures,
				CotxeNotes:        r.Notes,
				Passatgers:        pass,
			})
			detail.Event.PlacesLliures += lliures
		case "pendent_cotxe":
			detail.Pendents = append(detail.Pendents, models.ClubCarpoolPendingItem{
				EntryID:          r.ID,
				UsuariID:         r.UsuariID,
				Nom:              r.Nom,
				Tipus:            "intern",
				CotxeOrigen:      r.Origen,
				CotxeNotes:       r.Notes,
				AlertaSenseCotxe: r.Alerta,
			})
		}

		if r.UsuariID == usuariID {
			condNom := ""
			if r.CotxeEntryID != nil {
				condNom = driverNames[*r.CotxeEntryID]
			}
			detail.MeuEstat = &models.ClubCarpoolMyStatus{
				EntryID:           r.ID,
				TransportTipus:    r.Transport,
				CotxeOrigen:       r.Origen,
				CotxeHora:         r.Hora,
				CotxePlacesTotals: r.PlacesTotals,
				CotxeNotes:        r.Notes,
				CotxeEntryID:      r.CotxeEntryID,
				ConductorNom:      condNom,
				AlertaSenseCotxe:  r.Alerta,
			}
			detail.Event.EsticInscrit = true
			detail.Event.MeuTransport = r.Transport
			detail.Event.MeuCotxeOrigen = r.Origen
		}
	}

	detail.Event.CotxesCount = len(detail.Cotxes)
	detail.Event.PendentsCount = len(detail.Pendents)
	return detail, nil
}

type sqlNullStr struct {
	V *string
}

func (s *PostgresStore) UpsertClubCarpoolEntry(ctx context.Context, tipus, eventID, usuariID string, req models.UpsertClubCarpoolRequest) (*models.ClubCarpoolEventDetail, error) {
	if !isValidCarpoolEventTipus(tipus) {
		return nil, fmt.Errorf("tipus d'esdeveniment no vàlid")
	}
	if !isValidTransportTipus(req.TransportTipus) {
		return nil, fmt.Errorf("opció de transport no vàlida")
	}

	if tipus == "sortida" {
		var modID *string
		var poblacio string
		_ = s.pool.QueryRow(ctx, `
			SELECT modalitat_id::text, poblacio
			FROM club_sortida_inscripcions
			WHERE sortida_id = $1 AND usuari_id = $2::uuid AND estat = 'confirmat'
			LIMIT 1
		`, eventID, usuariID).Scan(&modID, &poblacio)

		_, err := s.UpsertClubInscripcioInterna(ctx, eventID, usuariID, models.InscriureInternRequest{
			ModalitatID:       modID,
			TransportTipus:    req.TransportTipus,
			CotxeOrigen:       req.CotxeOrigen,
			CotxeHora:         req.CotxeHora,
			CotxePlacesTotals: req.CotxePlacesTotals,
			CotxeNotes:        req.CotxeNotes,
			CotxeInscripcioID: req.CotxeEntryID,
			Poblacio:          poblacio,
		})
		if err != nil {
			return nil, err
		}
		return s.GetClubCarpoolEventDetail(ctx, tipus, eventID, usuariID)
	}

	if tipus == "training_camp" {
		return nil, fmt.Errorf("training camps encara no estan disponibles (Lot 4)")
	}

	// tipus == "cursa"
	var compExists bool
	if err := s.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM team_competitions WHERE id = $1)`, eventID).Scan(&compExists); err != nil || !compExists {
		return nil, fmt.Errorf("cursa no trobada")
	}

	var fallbackPob string
	_ = s.pool.QueryRow(ctx, `SELECT COALESCE(fc.poblacio, '') FROM usuaris u LEFT JOIN fin_clients fc ON fc.usuari_id = u.id WHERE u.id = $1`, usuariID).Scan(&fallbackPob)

	origen := strings.TrimSpace(req.CotxeOrigen)
	hora := strings.TrimSpace(req.CotxeHora)
	notes := strings.TrimSpace(req.CotxeNotes)
	placesTotals := req.CotxePlacesTotals
	cotxeEntryID := req.CotxeEntryID

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var existingID, prevTransport string
	_ = tx.QueryRow(ctx, `
		SELECT id, transport_tipus
		FROM club_carpool_entries
		WHERE event_tipus = $1 AND event_id = $2 AND usuari_id = $3
		FOR UPDATE
	`, tipus, eventID, usuariID).Scan(&existingID, &prevTransport)

	switch req.TransportTipus {
	case "ofereix_cotxe":
		if origen == "" {
			origen = strings.TrimSpace(fallbackPob)
		}
		if origen == "" {
			return nil, fmt.Errorf("cal indicar des d'on surts si ofereixes cotxe")
		}
		if placesTotals < 1 || placesTotals > 8 {
			return nil, fmt.Errorf("les places lliures del cotxe han d'estar entre 1 i 8")
		}
		cotxeEntryID = nil
	case "passatger":
		if cotxeEntryID == nil || *cotxeEntryID == "" {
			return nil, fmt.Errorf("cal seleccionar un cotxe disponible")
		}
		if existingID != "" && *cotxeEntryID == existingID {
			return nil, fmt.Errorf("no pots ser passatger del teu propi cotxe")
		}
		var dTipus, dEventID, dTransp string
		var dPlaces int
		errL := tx.QueryRow(ctx, `
			SELECT event_tipus, event_id, transport_tipus, cotxe_places_totals
			FROM club_carpool_entries WHERE id = $1 FOR UPDATE
		`, *cotxeEntryID).Scan(&dTipus, &dEventID, &dTransp, &dPlaces)
		if errL != nil || dTipus != tipus || dEventID != eventID || dTransp != "ofereix_cotxe" {
			return nil, fmt.Errorf("el cotxe seleccionat ja no està disponible")
		}
		var occupied int
		_ = tx.QueryRow(ctx, `
			SELECT COUNT(*) FROM club_carpool_entries
			WHERE cotxe_entry_id = $1 AND transport_tipus = 'passatger' AND id <> COALESCE($2::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
		`, *cotxeEntryID, nullableStringPtr(existingID)).Scan(&occupied)
		if occupied >= dPlaces {
			return nil, fmt.Errorf("aquest cotxe s'acaba d'omplir")
		}
		origen = ""
		hora = ""
		placesTotals = 0
		notes = ""
	case "pendent_cotxe":
		if origen == "" {
			origen = strings.TrimSpace(fallbackPob)
		}
		if origen == "" {
			return nil, fmt.Errorf("cal indicar des d'on busques cotxe")
		}
		hora = ""
		placesTotals = 0
		cotxeEntryID = nil
	default: // 'propi'
		origen = ""
		hora = ""
		placesTotals = 0
		notes = ""
		cotxeEntryID = nil
	}

	if existingID != "" && prevTransport == "ofereix_cotxe" {
		if req.TransportTipus != "ofereix_cotxe" {
			if _, err := tx.Exec(ctx, `
				UPDATE club_carpool_entries
				SET transport_tipus = 'pendent_cotxe', cotxe_entry_id = NULL, alerta_sense_cotxe = TRUE, updated_at = NOW()
				WHERE cotxe_entry_id = $1 AND transport_tipus = 'passatger'
			`, existingID); err != nil {
				return nil, err
			}
		} else {
			var passCount int
			_ = tx.QueryRow(ctx, `SELECT COUNT(*) FROM club_carpool_entries WHERE cotxe_entry_id = $1 AND transport_tipus = 'passatger'`, existingID).Scan(&passCount)
			if placesTotals < passCount {
				return nil, fmt.Errorf("ja tens %d passatgers assignats; no pots reduir a %d places", passCount, placesTotals)
			}
		}
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO club_carpool_entries (
			event_tipus, event_id, usuari_id, transport_tipus,
			cotxe_origen, cotxe_hora, cotxe_places_totals, cotxe_notes,
			cotxe_entry_id, estat_solicitud, alerta_sense_cotxe, created_at, updated_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'acceptat', FALSE, NOW(), NOW())
		ON CONFLICT (event_tipus, event_id, usuari_id) DO UPDATE SET
			transport_tipus = EXCLUDED.transport_tipus,
			cotxe_origen = EXCLUDED.cotxe_origen,
			cotxe_hora = EXCLUDED.cotxe_hora,
			cotxe_places_totals = EXCLUDED.cotxe_places_totals,
			cotxe_notes = EXCLUDED.cotxe_notes,
			cotxe_entry_id = EXCLUDED.cotxe_entry_id,
			alerta_sense_cotxe = FALSE,
			updated_at = NOW()
	`, tipus, eventID, usuariID, req.TransportTipus,
		origen, hora, placesTotals, notes, nullableUUID(cotxeEntryID))
	if err != nil {
		return nil, err
	}

	// Sync participant summary columns if user joined the race
	_, _ = tx.Exec(ctx, `
		UPDATE team_competition_participants
		SET disposa_cotxe = $3,
		    places_lliures = $4,
		    ciutat_origen = NULLIF($5, ''),
		    updated_at = NOW()
		WHERE team_competition_id = $1 AND usuari_id = $2
	`, eventID, usuariID, req.TransportTipus == "ofereix_cotxe", placesTotals, origen)

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.GetClubCarpoolEventDetail(ctx, tipus, eventID, usuariID)
}

func (s *PostgresStore) DeleteClubCarpoolEntry(ctx context.Context, tipus, eventID, usuariID string) error {
	if !isValidCarpoolEventTipus(tipus) {
		return fmt.Errorf("tipus d'esdeveniment no vàlid")
	}

	if tipus == "sortida" {
		var modID *string
		var poblacio string
		errQ := s.pool.QueryRow(ctx, `
			SELECT modalitat_id::text, poblacio
			FROM club_sortida_inscripcions
			WHERE sortida_id = $1 AND usuari_id = $2::uuid AND estat = 'confirmat'
			LIMIT 1
		`, eventID, usuariID).Scan(&modID, &poblacio)
		if errQ != nil {
			return nil
		}
		_, err := s.UpsertClubInscripcioInterna(ctx, eventID, usuariID, models.InscriureInternRequest{
			ModalitatID:    modID,
			TransportTipus: "propi",
			Poblacio:       poblacio,
		})
		return err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var entryID, transp string
	errE := tx.QueryRow(ctx, `
		SELECT id, transport_tipus FROM club_carpool_entries
		WHERE event_tipus = $1 AND event_id = $2 AND usuari_id = $3 FOR UPDATE
	`, tipus, eventID, usuariID).Scan(&entryID, &transp)
	if errE != nil {
		return nil
	}

	if transp == "ofereix_cotxe" {
		_, _ = tx.Exec(ctx, `
			UPDATE club_carpool_entries
			SET transport_tipus = 'pendent_cotxe', cotxe_entry_id = NULL, alerta_sense_cotxe = TRUE, updated_at = NOW()
			WHERE cotxe_entry_id = $1 AND transport_tipus = 'passatger'
		`, entryID)
	}

	if _, err := tx.Exec(ctx, `DELETE FROM club_carpool_entries WHERE id = $1`, entryID); err != nil {
		return err
	}

	if tipus == "cursa" {
		_, _ = tx.Exec(ctx, `
			UPDATE team_competition_participants
			SET disposa_cotxe = FALSE, places_lliures = 0, updated_at = NOW()
			WHERE team_competition_id = $1 AND usuari_id = $2
		`, eventID, usuariID)
	}

	return tx.Commit(ctx)
}

func (s *PostgresStore) AssignClubCarpoolManual(ctx context.Context, tipus, eventID, entryID string, driverEntryID *string) error {
	if !isValidCarpoolEventTipus(tipus) {
		return fmt.Errorf("tipus d'esdeveniment no vàlid")
	}
	if tipus == "sortida" {
		return s.AssignarCotxeManual(ctx, entryID, driverEntryID)
	}
	if tipus == "training_camp" {
		return fmt.Errorf("training camps encara no estan disponibles (Lot 4)")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var curTransp string
	if err := tx.QueryRow(ctx, `
		SELECT transport_tipus FROM club_carpool_entries
		WHERE id = $1 AND event_tipus = $2 AND event_id = $3 FOR UPDATE
	`, entryID, tipus, eventID).Scan(&curTransp); err != nil {
		return fmt.Errorf("registre de transport no trobat")
	}
	if curTransp == "ofereix_cotxe" {
		return fmt.Errorf("aquesta persona ofereix el seu propi cotxe")
	}

	if driverEntryID != nil && *driverEntryID != "" {
		var dTransp string
		var dPlaces int
		errD := tx.QueryRow(ctx, `
			SELECT transport_tipus, cotxe_places_totals FROM club_carpool_entries
			WHERE id = $1 AND event_tipus = $2 AND event_id = $3 FOR UPDATE
		`, *driverEntryID, tipus, eventID).Scan(&dTransp, &dPlaces)
		if errD != nil || dTransp != "ofereix_cotxe" {
			return fmt.Errorf("cotxe destí no vàlid")
		}
		var occupied int
		_ = tx.QueryRow(ctx, `
			SELECT COUNT(*) FROM club_carpool_entries
			WHERE cotxe_entry_id = $1 AND transport_tipus = 'passatger' AND id <> $2
		`, *driverEntryID, entryID).Scan(&occupied)
		if occupied >= dPlaces {
			return fmt.Errorf("aquest cotxe no té places lliures")
		}

		_, err = tx.Exec(ctx, `
			UPDATE club_carpool_entries
			SET transport_tipus = 'passatger', cotxe_entry_id = $1, alerta_sense_cotxe = FALSE, updated_at = NOW()
			WHERE id = $2
		`, *driverEntryID, entryID)
	} else {
		_, err = tx.Exec(ctx, `
			UPDATE club_carpool_entries
			SET transport_tipus = 'pendent_cotxe', cotxe_entry_id = NULL, alerta_sense_cotxe = FALSE, updated_at = NOW()
			WHERE id = $1
		`, entryID)
	}
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

var _ = time.Now
