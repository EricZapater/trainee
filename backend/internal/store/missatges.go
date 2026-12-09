package store

import (
	"context"
	"fmt"
	"strings"

	"trainee-backend/internal/models"
)

func (s *PostgresStore) SearchMessagingUsers(ctx context.Context, currentUserID, query string) ([]models.MissatgeUserSummary, error) {
	q := strings.TrimSpace(query)
	like := "%" + q + "%"
	rows, err := s.pool.Query(ctx, `
		SELECT id::text, nom, COALESCE(cognoms, ''), rol, email, COALESCE(idioma, 'CAT')
		FROM usuaris
		WHERE actiu = TRUE
		  AND id <> $1::uuid
		  AND ($2 = '' OR LOWER(nom || ' ' || COALESCE(cognoms, '')) LIKE LOWER($3) OR LOWER(email) LIKE LOWER($3))
		ORDER BY nom ASC, cognoms ASC
		LIMIT 50
	`, currentUserID, q, like)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.MissatgeUserSummary{}
	for rows.Next() {
		var u models.MissatgeUserSummary
		if err := rows.Scan(&u.ID, &u.Nom, &u.Cognoms, &u.Rol, &u.Email, &u.Idioma); err != nil {
			return nil, err
		}
		list = append(list, u)
	}
	return list, rows.Err()
}

func (s *PostgresStore) GetUserNotificationContact(ctx context.Context, usuariID string) (*models.MissatgeUserSummary, error) {
	var u models.MissatgeUserSummary
	err := s.pool.QueryRow(ctx, `
		SELECT id::text, nom, COALESCE(cognoms, ''), rol, email, COALESCE(idioma, 'CAT')
		FROM usuaris
		WHERE id = $1::uuid
	`, usuariID).Scan(&u.ID, &u.Nom, &u.Cognoms, &u.Rol, &u.Email, &u.Idioma)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func orderConversaUsers(u1, u2 string) (string, string) {
	if strings.ToLower(u1) < strings.ToLower(u2) {
		return u1, u2
	}
	return u2, u1
}

func (s *PostgresStore) GetOrCreateConversa(ctx context.Context, user1ID, user2ID string) (*models.MissatgeConversa, error) {
	if user1ID == user2ID {
		return nil, fmt.Errorf("no pots iniciar una conversa amb tu mateix")
	}
	aID, bID := orderConversaUsers(user1ID, user2ID)

	var convID string
	err := s.pool.QueryRow(ctx, `
		INSERT INTO missatges_converses (usuari_a_id, usuari_b_id)
		VALUES ($1::uuid, $2::uuid)
		ON CONFLICT (usuari_a_id, usuari_b_id) DO UPDATE SET usuari_a_id = EXCLUDED.usuari_a_id
		RETURNING id::text
	`, aID, bID).Scan(&convID)
	if err != nil {
		return nil, err
	}

	convs, err := s.listConversesWhere(ctx, user1ID, "c.id = $2::uuid", convID)
	if err != nil {
		return nil, err
	}
	if len(convs) == 0 {
		return nil, fmt.Errorf("conversa no trobada")
	}
	return &convs[0], nil
}

func (s *PostgresStore) listConversesWhere(ctx context.Context, currentUserID string, extraWhere string, extraArg interface{}) ([]models.MissatgeConversa, error) {
	where := `(c.usuari_a_id = $1::uuid OR c.usuari_b_id = $1::uuid)`
	args := []interface{}{currentUserID}
	if extraWhere != "" {
		where += " AND " + extraWhere
		args = append(args, extraArg)
	}

	rows, err := s.pool.Query(ctx, fmt.Sprintf(`
		SELECT c.id::text,
		       CASE WHEN c.usuari_a_id = $1::uuid THEN c.usuari_b_id::text ELSE c.usuari_a_id::text END AS other_id,
		       CASE WHEN c.usuari_a_id = $1::uuid THEN TRIM(ub.nom || ' ' || COALESCE(ub.cognoms, ''))
		            ELSE TRIM(ua.nom || ' ' || COALESCE(ua.cognoms, '')) END AS other_nom,
		       CASE WHEN c.usuari_a_id = $1::uuid THEN ub.rol ELSE ua.rol END AS other_rol,
		       COALESCE((SELECT m.cos FROM missatges m WHERE m.conversa_id = c.id ORDER BY m.created_at DESC LIMIT 1), '') AS last_cos,
		       COALESCE((SELECT m.tipus FROM missatges m WHERE m.conversa_id = c.id ORDER BY m.created_at DESC LIMIT 1), 'normal') AS last_tipus,
		       c.ultim_missatge_at,
		       (SELECT COUNT(*) FROM missatges m WHERE m.conversa_id = c.id AND m.receptor_id = $1::uuid AND m.llegit_at IS NULL) AS unread
		FROM missatges_converses c
		JOIN usuaris ua ON ua.id = c.usuari_a_id
		JOIN usuaris ub ON ub.id = c.usuari_b_id
		WHERE %s
		ORDER BY c.ultim_missatge_at DESC
	`, where), args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.MissatgeConversa{}
	for rows.Next() {
		var it models.MissatgeConversa
		if err := rows.Scan(
			&it.ID, &it.AltreUsuariID, &it.AltreUsuariNom, &it.AltreUsuariRol,
			&it.UltimMissatgeCos, &it.UltimMissatgeTipus, &it.UltimMissatgeAt, &it.NoLlegits,
		); err != nil {
			return nil, err
		}
		list = append(list, it)
	}
	return list, rows.Err()
}

func (s *PostgresStore) ListConversesByUser(ctx context.Context, usuariID string) ([]models.MissatgeConversa, error) {
	return s.listConversesWhere(ctx, usuariID, "", nil)
}

func (s *PostgresStore) GetConversaMessages(ctx context.Context, conversaID, usuariID string) (*models.MissatgeConversa, []models.MissatgeItem, error) {
	convs, err := s.listConversesWhere(ctx, usuariID, "c.id = $2::uuid", conversaID)
	if err != nil {
		return nil, nil, err
	}
	if len(convs) == 0 {
		return nil, nil, fmt.Errorf("conversa no trobada o sense accés")
	}

	// Marcar com a llegits tots els missatges rebuts per l'usuari en aquesta conversa
	_, _ = s.pool.Exec(ctx, `
		UPDATE missatges
		SET llegit_at = NOW()
		WHERE conversa_id = $1::uuid AND receptor_id = $2::uuid AND llegit_at IS NULL
	`, conversaID, usuariID)

	rows, err := s.pool.Query(ctx, `
		SELECT m.id::text, m.conversa_id::text, m.emissor_id::text,
		       TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')) AS emissor_nom,
		       m.receptor_id::text, m.cos, m.tipus, m.ref_event_tipus,
		       m.ref_event_id::text, m.ref_entry_id::text, m.ref_estat,
		       m.llegit_at, m.created_at
		FROM missatges m
		JOIN usuaris u ON u.id = m.emissor_id
		WHERE m.conversa_id = $1::uuid
		ORDER BY m.created_at ASC
	`, conversaID)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()

	msgs := []models.MissatgeItem{}
	for rows.Next() {
		var m models.MissatgeItem
		if err := rows.Scan(
			&m.ID, &m.ConversaID, &m.EmissorID, &m.EmissorNom,
			&m.ReceptorID, &m.Cos, &m.Tipus, &m.RefEventTipus,
			&m.RefEventID, &m.RefEntryID, &m.RefEstat,
			&m.LlegitAt, &m.CreatedAt,
		); err != nil {
			return nil, nil, err
		}
		msgs = append(msgs, m)
	}
	conv := convs[0]
	conv.NoLlegits = 0
	return &conv, msgs, rows.Err()
}

func (s *PostgresStore) CountUnreadMessages(ctx context.Context, usuariID string) (int, error) {
	var total int
	err := s.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM missatges
		WHERE receptor_id = $1::uuid AND llegit_at IS NULL
	`, usuariID).Scan(&total)
	return total, err
}

func (s *PostgresStore) HasPendingCarpoolSolicitudMessage(ctx context.Context, refEntryID, receptorID string) (bool, error) {
	var exists bool
	err := s.pool.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM missatges
			WHERE ref_entry_id = $1::uuid
			  AND receptor_id = $2::uuid
			  AND tipus = 'carpool_solicitud'
			  AND ref_estat = 'pendent'
		)
	`, refEntryID, receptorID).Scan(&exists)
	return exists, err
}

func (s *PostgresStore) CreateMissatge(ctx context.Context, emissorID, receptorID, cos, tipus, refEventTipus string, refEventID, refEntryID *string, refEstat string) (*models.MissatgeItem, error) {
	trimmed := strings.TrimSpace(cos)
	if trimmed == "" {
		return nil, fmt.Errorf("el missatge no pot estar buit")
	}
	if tipus == "" {
		tipus = "normal"
	}
	conv, err := s.GetOrCreateConversa(ctx, emissorID, receptorID)
	if err != nil {
		return nil, err
	}

	var id string
	err = s.pool.QueryRow(ctx, `
		INSERT INTO missatges (
			conversa_id, emissor_id, receptor_id, cos, tipus,
			ref_event_tipus, ref_event_id, ref_entry_id, ref_estat
		) VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9)
		RETURNING id::text
	`, conv.ID, emissorID, receptorID, trimmed, tipus,
		refEventTipus, nullableUUID(refEventID), nullableUUID(refEntryID), refEstat,
	).Scan(&id)
	if err != nil {
		return nil, err
	}

	_, _ = s.pool.Exec(ctx, `
		UPDATE missatges_converses SET ultim_missatge_at = NOW() WHERE id = $1::uuid
	`, conv.ID)

	var out models.MissatgeItem
	err = s.pool.QueryRow(ctx, `
		SELECT m.id::text, m.conversa_id::text, m.emissor_id::text,
		       TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')) AS emissor_nom,
		       m.receptor_id::text, m.cos, m.tipus, m.ref_event_tipus,
		       m.ref_event_id::text, m.ref_entry_id::text, m.ref_estat,
		       m.llegit_at, m.created_at
		FROM missatges m
		JOIN usuaris u ON u.id = m.emissor_id
		WHERE m.id = $1::uuid
	`, id).Scan(
		&out.ID, &out.ConversaID, &out.EmissorID, &out.EmissorNom,
		&out.ReceptorID, &out.Cos, &out.Tipus, &out.RefEventTipus,
		&out.RefEventID, &out.RefEntryID, &out.RefEstat,
		&out.LlegitAt, &out.CreatedAt,
	)
	return &out, err
}

func (s *PostgresStore) UpdateMissatgesRefEstat(ctx context.Context, refEntryID, newEstat string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE missatges
		SET ref_estat = $1
		WHERE ref_entry_id = $2::uuid AND tipus = 'carpool_solicitud'
	`, newEstat, refEntryID)
	return err
}

func (s *PostgresStore) UpsertPushSubscription(ctx context.Context, usuariID string, req models.UpsertPushSubscriptionRequest) error {
	_, err := s.pool.Exec(ctx, `
		INSERT INTO push_subscriptions (usuari_id, endpoint, p256dh, auth_secret, user_agent, updated_at)
		VALUES ($1::uuid, $2, $3, $4, $5, NOW())
		ON CONFLICT (endpoint) DO UPDATE SET
			usuari_id = EXCLUDED.usuari_id,
			p256dh = EXCLUDED.p256dh,
			auth_secret = EXCLUDED.auth_secret,
			user_agent = EXCLUDED.user_agent,
			updated_at = NOW()
	`, usuariID, strings.TrimSpace(req.Endpoint), strings.TrimSpace(req.Keys.P256dh), strings.TrimSpace(req.Keys.Auth), strings.TrimSpace(req.UserAgent))
	return err
}

func (s *PostgresStore) DeletePushSubscription(ctx context.Context, usuariID, endpoint string) error {
	_, err := s.pool.Exec(ctx, `
		DELETE FROM push_subscriptions WHERE usuari_id = $1::uuid AND endpoint = $2
	`, usuariID, strings.TrimSpace(endpoint))
	return err
}

func (s *PostgresStore) DeletePushSubscriptionByEndpoint(ctx context.Context, endpoint string) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM push_subscriptions WHERE endpoint = $1`, strings.TrimSpace(endpoint))
	return err
}

func (s *PostgresStore) ListPushSubscriptionsByUser(ctx context.Context, usuariID string) ([]models.PushSubscription, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id::text, usuari_id::text, endpoint, p256dh, auth_secret, user_agent, created_at
		FROM push_subscriptions
		WHERE usuari_id = $1::uuid
		ORDER BY updated_at DESC
	`, usuariID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []models.PushSubscription{}
	for rows.Next() {
		var sub models.PushSubscription
		if err := rows.Scan(&sub.ID, &sub.UsuariID, &sub.Endpoint, &sub.P256dh, &sub.AuthSecret, &sub.UserAgent, &sub.CreatedAt); err != nil {
			return nil, err
		}
		list = append(list, sub)
	}
	return list, rows.Err()
}
