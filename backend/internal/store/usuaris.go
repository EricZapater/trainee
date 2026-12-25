package store

import (
	"context"
	"errors"
	"fmt"
	"log"

	"github.com/jackc/pgx/v5"
	"trainee-backend/internal/models"
)

func (s *PostgresStore) CreateUsuari(ctx context.Context, nom, cognoms, email, passwordHash, rol, idioma string) (*models.Usuari, error) {
	var u models.Usuari
	err := s.pool.QueryRow(ctx,
		`INSERT INTO usuaris (nom, cognoms, email, password_hash, rol, idioma, notificacions_tauler)
		 VALUES ($1, $2, $3, $4, $5, $6, true)
		 RETURNING id, nom, COALESCE(cognoms, ''), email, password_hash, rol, es_administracio, COALESCE(es_editor_academia, FALSE), COALESCE(es_estadistiques, FALSE), COALESCE(must_change_password, FALSE), actiu, COALESCE(idioma, 'CAT'), notificacions_tauler, brevo_id, COALESCE(brevo_sync_status, 'pending'), COALESCE(token_version, 1), created_at`,
		nom, cognoms, email, passwordHash, rol, idioma,
	).Scan(&u.ID, &u.Nom, &u.Cognoms, &u.Email, &u.PasswordHash, &u.Rol, &u.EsAdministracio, &u.EsEditorAcademia, &u.EsEstadistiques, &u.MustChangePassword, &u.Actiu, &u.Idioma, &u.NotificacionsTauler, &u.BrevoID, &u.BrevoSyncStatus, &u.TokenVersion, &u.CreatedAt)
	if err != nil {
		return nil, err
	}

	if s.brevo != nil {
		go s.syncBrevo(u.Email, u.Nom, u.Cognoms, u.Actiu)
	}

	return &u, nil
}

func (s *PostgresStore) GetUsuariByEmail(ctx context.Context, email string) (*models.Usuari, error) {
	var u models.Usuari
	err := s.pool.QueryRow(ctx,
		`SELECT id, nom, COALESCE(cognoms, ''), email, password_hash, rol, es_administracio, COALESCE(es_editor_academia, FALSE), COALESCE(es_estadistiques, FALSE), COALESCE(must_change_password, FALSE), actiu, COALESCE(idioma, 'CAT'), notificacions_tauler, brevo_id, COALESCE(brevo_sync_status, 'pending'), COALESCE(token_version, 1), created_at
		 FROM usuaris WHERE LOWER(email) = LOWER($1)`,
		email,
	).Scan(&u.ID, &u.Nom, &u.Cognoms, &u.Email, &u.PasswordHash, &u.Rol, &u.EsAdministracio, &u.EsEditorAcademia, &u.EsEstadistiques, &u.MustChangePassword, &u.Actiu, &u.Idioma, &u.NotificacionsTauler, &u.BrevoID, &u.BrevoSyncStatus, &u.TokenVersion, &u.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *PostgresStore) GetUsuariByID(ctx context.Context, id string) (*models.Usuari, error) {
	var u models.Usuari
	err := s.pool.QueryRow(ctx,
		`SELECT id, nom, COALESCE(cognoms, ''), email, password_hash, rol, es_administracio, COALESCE(es_editor_academia, FALSE), COALESCE(es_estadistiques, FALSE), COALESCE(must_change_password, FALSE), actiu, COALESCE(idioma, 'CAT'), notificacions_tauler, brevo_id, COALESCE(brevo_sync_status, 'pending'), COALESCE(token_version, 1), created_at
		 FROM usuaris WHERE id = $1`,
		id,
	).Scan(&u.ID, &u.Nom, &u.Cognoms, &u.Email, &u.PasswordHash, &u.Rol, &u.EsAdministracio, &u.EsEditorAcademia, &u.EsEstadistiques, &u.MustChangePassword, &u.Actiu, &u.Idioma, &u.NotificacionsTauler, &u.BrevoID, &u.BrevoSyncStatus, &u.TokenVersion, &u.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *PostgresStore) GetUsuariAuthState(ctx context.Context, id string) (actiu bool, tokenVersion int, err error) {
	err = s.pool.QueryRow(ctx,
		`SELECT actiu, COALESCE(token_version, 1) FROM usuaris WHERE id = $1`,
		id,
	).Scan(&actiu, &tokenVersion)
	return actiu, tokenVersion, err
}

func (s *PostgresStore) UpdateUsuariPassword(ctx context.Context, id, passwordHash string) error {
	_, err := s.pool.Exec(ctx,
		`UPDATE usuaris SET password_hash = $1, must_change_password = FALSE, token_version = COALESCE(token_version, 1) + 1 WHERE id = $2`,
		passwordHash, id,
	)
	return err
}

func (s *PostgresStore) SetUsuariMustChangePassword(ctx context.Context, id string, mustChange bool) error {
	_, err := s.pool.Exec(ctx,
		`UPDATE usuaris SET must_change_password = $1 WHERE id = $2`,
		mustChange, id,
	)
	return err
}

func (s *PostgresStore) ClaimOnboardingMilestoneNotification(ctx context.Context, usuariID, milestone string) (bool, error) {
	switch milestone {
	case "activated":
		tag, err := s.pool.Exec(ctx, `
			UPDATE usuaris
			SET onboarding_notificat_activat_at = now()
			WHERE id = $1 AND onboarding_notificat_activat_at IS NULL
		`, usuariID)
		if err != nil {
			return false, err
		}
		return tag.RowsAffected() > 0, nil
	case "profile_completed":
		tag, err := s.pool.Exec(ctx, `
			UPDATE usuaris
			SET onboarding_notificat_perfil_at = now()
			WHERE id = $1
			  AND onboarding_notificat_activat_at IS NOT NULL
			  AND onboarding_notificat_perfil_at IS NULL
		`, usuariID)
		if err != nil {
			return false, err
		}
		return tag.RowsAffected() > 0, nil
	default:
		return false, fmt.Errorf("fita d'onboarding desconeguda: %s", milestone)
	}
}

func (s *PostgresStore) ResetOnboardingMilestoneNotification(ctx context.Context, usuariID, milestone string) error {
	switch milestone {
	case "activated":
		_, err := s.pool.Exec(ctx, `UPDATE usuaris SET onboarding_notificat_activat_at = NULL WHERE id = $1`, usuariID)
		return err
	case "profile_completed":
		_, err := s.pool.Exec(ctx, `UPDATE usuaris SET onboarding_notificat_perfil_at = NULL WHERE id = $1`, usuariID)
		return err
	default:
		return nil
	}
}

func (s *PostgresStore) UpdateUsuariIdioma(ctx context.Context, id, idioma string) error {
	_, err := s.pool.Exec(ctx,
		`UPDATE usuaris SET idioma = $1 WHERE id = $2`,
		idioma, id,
	)
	return err
}

func (s *PostgresStore) UpdateUsuariNotificacionsTauler(ctx context.Context, id string, notificacionsTauler bool) error {
	_, err := s.pool.Exec(ctx,
		`UPDATE usuaris SET notificacions_tauler = $1 WHERE id = $2`,
		notificacionsTauler, id,
	)
	return err
}

func (s *PostgresStore) UpdateUsuariProfile(ctx context.Context, id, nom, cognoms, email string, notificacionsTauler *bool) error {
	var oldActiu bool
	_ = s.pool.QueryRow(ctx, `SELECT actiu FROM usuaris WHERE id = $1`, id).Scan(&oldActiu)

	if notificacionsTauler != nil {
		_, err := s.pool.Exec(ctx,
			`UPDATE usuaris SET nom = $1, cognoms = $2, email = $3, notificacions_tauler = $4 WHERE id = $5`,
			nom, cognoms, email, *notificacionsTauler, id,
		)
		if err == nil && s.brevo != nil {
			go s.syncBrevo(email, nom, cognoms, oldActiu)
		}
		return err
	}

	_, err := s.pool.Exec(ctx,
		`UPDATE usuaris SET nom = $1, cognoms = $2, email = $3 WHERE id = $4`,
		nom, cognoms, email, id,
	)

	if err == nil && s.brevo != nil {
		go s.syncBrevo(email, nom, cognoms, oldActiu)
	}

	return err
}

func (s *PostgresStore) ListAllUsuaris(ctx context.Context) ([]models.Usuari, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT u.id, u.nom, COALESCE(u.cognoms, ''), u.email, u.rol, u.es_administracio, COALESCE(u.es_editor_academia, FALSE), COALESCE(u.es_estadistiques, FALSE), COALESCE(u.must_change_password, FALSE),
		        COALESCE((SELECT a.compromis_wellness FROM atletes a WHERE a.usuari_id = u.id LIMIT 1), FALSE),
		        u.actiu, COALESCE(u.idioma, 'CAT'), u.notificacions_tauler, u.brevo_id, COALESCE(u.brevo_sync_status, 'pending'), u.created_at
		 FROM usuaris u ORDER BY u.nom`,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var usuaris []models.Usuari
	for rows.Next() {
		var u models.Usuari
		if err := rows.Scan(&u.ID, &u.Nom, &u.Cognoms, &u.Email, &u.Rol, &u.EsAdministracio, &u.EsEditorAcademia, &u.EsEstadistiques, &u.MustChangePassword, &u.CompromisWellness, &u.Actiu, &u.Idioma, &u.NotificacionsTauler, &u.BrevoID, &u.BrevoSyncStatus, &u.CreatedAt); err != nil {
			return nil, err
		}
		usuaris = append(usuaris, u)
	}
	return usuaris, rows.Err()
}

func (s *PostgresStore) UpdateUsuariAdministracio(ctx context.Context, usuariID string, esAdministracio bool) error {
	tag, err := s.pool.Exec(ctx,
		`UPDATE usuaris SET es_administracio = $1 WHERE id = $2 AND rol = 'entrenador'`,
		esAdministracio, usuariID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("només es pot modificar el rol d'administració a usuaris amb rol entrenador")
	}
	return nil
}

func (s *PostgresStore) UpdateUsuariEditorAcademia(ctx context.Context, usuariID string, esEditor bool) error {
	tag, err := s.pool.Exec(ctx,
		`UPDATE usuaris SET es_editor_academia = $1 WHERE id = $2 AND rol = 'entrenador'`,
		esEditor, usuariID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("només es pot modificar el permís d'editor d'Acadèmia a usuaris amb rol entrenador")
	}
	return nil
}

func (s *PostgresStore) UpdateUsuariEstadistiques(ctx context.Context, usuariID string, esEstadistiques bool) error {
	tag, err := s.pool.Exec(ctx,
		`UPDATE usuaris SET es_estadistiques = $1 WHERE id = $2 AND rol <> 'admin'`,
		esEstadistiques, usuariID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("no s'ha pogut actualitzar el permís d'Estadístiques")
	}
	return nil
}

func (s *PostgresStore) UpdateUsuariCompromisWellness(ctx context.Context, usuariID string, enabled bool) error {
	tag, err := s.pool.Exec(ctx,
		`UPDATE atletes SET compromis_wellness = $1 WHERE usuari_id = $2`,
		enabled, usuariID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("aquest usuari no té fitxa d'atleta")
	}
	return nil
}

func (s *PostgresStore) ListEntrenadors(ctx context.Context) ([]models.Entrenador, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT id, usuari_id, nom, created_at
		 FROM entrenadors ORDER BY nom`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	entrenadors := []models.Entrenador{}
	for rows.Next() {
		var e models.Entrenador
		if err := rows.Scan(&e.ID, &e.UsuariID, &e.Nom, &e.CreatedAt); err != nil {
			return nil, err
		}
		entrenadors = append(entrenadors, e)
	}
	return entrenadors, rows.Err()
}

func (s *PostgresStore) GetEntrenadorByUsuariID(ctx context.Context, usuariID string) (*models.Entrenador, error) {
	var e models.Entrenador
	err := s.pool.QueryRow(ctx,
		`SELECT id, usuari_id, nom, created_at
		 FROM entrenadors WHERE usuari_id = $1`,
		usuariID,
	).Scan(&e.ID, &e.UsuariID, &e.Nom, &e.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			var rol string
			_ = s.pool.QueryRow(ctx, `SELECT rol FROM usuaris WHERE id = $1`, usuariID).Scan(&rol)
			if rol == "admin" {
				errAdmin := s.pool.QueryRow(ctx,
					`SELECT id, usuari_id, nom, created_at
					 FROM entrenadors ORDER BY created_at ASC LIMIT 1`,
				).Scan(&e.ID, &e.UsuariID, &e.Nom, &e.CreatedAt)
				if errAdmin == nil {
					return &e, nil
				}
			}
		}
		return nil, err
	}
	return &e, nil
}

func (s *PostgresStore) GetUsuariByEntrenadorID(ctx context.Context, entrenadorID string) (*models.Usuari, error) {
	var u models.Usuari
	err := s.pool.QueryRow(ctx,
		`SELECT u.id, u.nom, COALESCE(u.cognoms, ''), u.email, u.password_hash, u.rol, u.actiu, COALESCE(u.idioma, 'CAT'), u.notificacions_tauler, u.brevo_id, COALESCE(u.brevo_sync_status, 'pending'), u.created_at
		 FROM usuaris u
		 JOIN entrenadors e ON u.id = e.usuari_id
		 WHERE e.id = $1 OR e.usuari_id = $1 OR u.id = $1`,
		entrenadorID,
	).Scan(&u.ID, &u.Nom, &u.Cognoms, &u.Email, &u.PasswordHash, &u.Rol, &u.Actiu, &u.Idioma, &u.NotificacionsTauler, &u.BrevoID, &u.BrevoSyncStatus, &u.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *PostgresStore) GetUsuariByAtletaID(ctx context.Context, atletaID string) (*models.Usuari, error) {
	var u models.Usuari
	err := s.pool.QueryRow(ctx,
		`SELECT u.id, u.nom, u.cognoms, u.email, u.password_hash, u.rol, u.actiu, u.idioma, u.notificacions_tauler, u.brevo_id, u.brevo_sync_status, u.created_at
		 FROM usuaris u
		 JOIN atletes a ON u.id = a.usuari_id
		 WHERE a.id = $1 OR a.usuari_id = $1 OR u.id = $1`,
		atletaID,
	).Scan(&u.ID, &u.Nom, &u.Cognoms, &u.Email, &u.PasswordHash, &u.Rol, &u.Actiu, &u.Idioma, &u.NotificacionsTauler, &u.BrevoID, &u.BrevoSyncStatus, &u.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *PostgresStore) ClaimEntrenador(ctx context.Context, entrenadorID, usuariID string) error {
	tag, err := s.pool.Exec(ctx,
		`UPDATE entrenadors SET usuari_id = $1
		 WHERE id = $2 AND usuari_id IS NULL`,
		usuariID, entrenadorID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("perfil d'entrenador no disponible o ja reclamat")
	}
	return nil
}

func (s *PostgresStore) CreateAtleta(ctx context.Context, usuariID, entrenadorID string) (*models.Atleta, error) {
	var a models.Atleta
	err := s.pool.QueryRow(ctx,
		`INSERT INTO atletes (usuari_id, entrenador_id)
		 VALUES ($1, $2)
		 RETURNING id, usuari_id, entrenador_id, created_at`,
		usuariID, entrenadorID,
	).Scan(&a.ID, &a.UsuariID, &a.EntrenadorID, &a.CreatedAt)
	if err != nil {
		return nil, err
	}
	if _, errSync := s.pool.Exec(ctx, `
		INSERT INTO fin_clients (usuari_id, nom_fiscal, email, actiu)
		SELECT u.id, TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')), u.email, u.actiu
		FROM usuaris u
		WHERE u.id = $1 AND u.rol = 'atleta' AND u.actiu = TRUE
		  AND NOT EXISTS (SELECT 1 FROM fin_clients fc WHERE fc.usuari_id = u.id)
	`, usuariID); errSync != nil {
		log.Printf("Avis: no s'ha pogut sincronitzar fin_clients per l'usuari %s: %v", usuariID, errSync)
	}
	return &a, nil
}

func (s *PostgresStore) GetAtletaByUsuariID(ctx context.Context, usuariID string) (*models.Atleta, error) {
	var a models.Atleta
	err := s.pool.QueryRow(ctx,
		`SELECT a.id, a.usuari_id, COALESCE(a.entrenador_id::text, ''), COALESCE(a.compromis_wellness, FALSE), a.created_at, u.nom, COALESCE(u.cognoms, ''), u.email, u.actiu
		 FROM atletes a
		 JOIN usuaris u ON u.id = a.usuari_id
		 WHERE a.usuari_id = $1`,
		usuariID,
	).Scan(&a.ID, &a.UsuariID, &a.EntrenadorID, &a.CompromisWellness, &a.CreatedAt, &a.Nom, &a.Cognoms, &a.Email, &a.Actiu)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			// Si l'usuari és admin, garantim que tingui un perfil d'atleta associat
			var rol string
			_ = s.pool.QueryRow(ctx, `SELECT rol FROM usuaris WHERE id = $1`, usuariID).Scan(&rol)
			if rol == "admin" {
				var primerEntrenadorID string
				_ = s.pool.QueryRow(ctx, `SELECT id FROM entrenadors ORDER BY created_at ASC LIMIT 1`).Scan(&primerEntrenadorID)
				if primerEntrenadorID != "" {
					_, _ = s.pool.Exec(ctx,
						`INSERT INTO atletes (usuari_id, entrenador_id) VALUES ($1, $2) ON CONFLICT (usuari_id) DO NOTHING`,
						usuariID, primerEntrenadorID,
					)
					errRetry := s.pool.QueryRow(ctx,
						`SELECT a.id, a.usuari_id, COALESCE(a.entrenador_id::text, ''), COALESCE(a.compromis_wellness, FALSE), a.created_at, u.nom, COALESCE(u.cognoms, ''), u.email, u.actiu
						 FROM atletes a
						 JOIN usuaris u ON u.id = a.usuari_id
						 WHERE a.usuari_id = $1`,
						usuariID,
					).Scan(&a.ID, &a.UsuariID, &a.EntrenadorID, &a.CompromisWellness, &a.CreatedAt, &a.Nom, &a.Cognoms, &a.Email, &a.Actiu)
					if errRetry == nil {
						return &a, nil
					}
				}
			}
		}
		return nil, err
	}
	return &a, nil
}

func (s *PostgresStore) ReassignAtleta(ctx context.Context, atletaID, nouEntrenadorID string) error {
	tag, err := s.pool.Exec(ctx,
		`UPDATE atletes SET entrenador_id = $1 WHERE id = $2`,
		nouEntrenadorID, atletaID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("atleta no trobat o no actualitzat")
	}
	// Sincronitzar subscripcions actives i esborranys de factura d'aquest atleta al nou entrenador
	_, _ = s.pool.Exec(ctx, `
		UPDATE fin_subscripcions
		SET entrenador_id = $1
		WHERE activa = TRUE
		  AND client_id IN (
			  SELECT fc.id FROM fin_clients fc
			  JOIN atletes a ON a.usuari_id = fc.usuari_id
			  WHERE a.id = $2
		  )
	`, nouEntrenadorID, atletaID)
	_, _ = s.pool.Exec(ctx, `
		UPDATE fin_factures_venda
		SET entrenador_id = $1
		WHERE liquidada = FALSE
		  AND client_id IN (
			  SELECT fc.id FROM fin_clients fc
			  JOIN atletes a ON a.usuari_id = fc.usuari_id
			  WHERE a.id = $2
		  )
	`, nouEntrenadorID, atletaID)
	return nil
}

func (s *PostgresStore) ListAtletesByEntrenadorID(ctx context.Context, entrenadorID string) ([]models.Atleta, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT a.id, a.usuari_id, COALESCE(en.id::text, a.entrenador_id::text), COALESCE(en.nom, ''),
		        COALESCE(a.compromis_wellness, FALSE), a.created_at, u.nom, u.cognoms, u.email, u.actiu
		 FROM atletes a
		 JOIN usuaris u ON u.id = a.usuari_id
		 LEFT JOIN entrenadors en ON (en.id = a.entrenador_id OR en.usuari_id = a.entrenador_id)
		 WHERE a.entrenador_id = $1
		    OR a.entrenador_id IN (SELECT id FROM entrenadors WHERE usuari_id = $1 OR id = $1)
		    OR a.entrenador_id IN (SELECT usuari_id FROM entrenadors WHERE id = $1 OR usuari_id = $1)
		 ORDER BY u.nom`,
		entrenadorID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	atletes := []models.Atleta{}
	for rows.Next() {
		var a models.Atleta
		if err := rows.Scan(&a.ID, &a.UsuariID, &a.EntrenadorID, &a.EntrenadorNom, &a.CompromisWellness, &a.CreatedAt, &a.Nom, &a.Cognoms, &a.Email, &a.Actiu); err != nil {
			return nil, err
		}
		atletes = append(atletes, a)
	}
	return atletes, rows.Err()
}

func (s *PostgresStore) ListAllAtletes(ctx context.Context) ([]models.Atleta, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT a.id, a.usuari_id, COALESCE(en.id::text, a.entrenador_id::text), COALESCE(en.nom, ''),
		        COALESCE(a.compromis_wellness, FALSE), a.created_at, u.nom, u.cognoms, u.email, u.actiu
		 FROM atletes a
		 JOIN usuaris u ON u.id = a.usuari_id
		 LEFT JOIN entrenadors en ON (en.id = a.entrenador_id OR en.usuari_id = a.entrenador_id)
		 ORDER BY u.nom, u.cognoms`,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	atletes := []models.Atleta{}
	for rows.Next() {
		var a models.Atleta
		if err := rows.Scan(&a.ID, &a.UsuariID, &a.EntrenadorID, &a.EntrenadorNom, &a.CompromisWellness, &a.CreatedAt, &a.Nom, &a.Cognoms, &a.Email, &a.Actiu); err != nil {
			return nil, err
		}
		atletes = append(atletes, a)
	}
	return atletes, rows.Err()
}

func (s *PostgresStore) ListAllActiveAtletes(ctx context.Context) ([]models.Atleta, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT a.id, a.usuari_id, a.entrenador_id, COALESCE(a.compromis_wellness, FALSE), a.created_at, u.nom, u.email, u.actiu, u.idioma
		 FROM atletes a
		 JOIN usuaris u ON u.id = a.usuari_id
		 WHERE u.actiu = true
		 ORDER BY u.nom`,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	atletes := []models.Atleta{}
	for rows.Next() {
		var a models.Atleta
		if err := rows.Scan(&a.ID, &a.UsuariID, &a.EntrenadorID, &a.CompromisWellness, &a.CreatedAt, &a.Nom, &a.Email, &a.Actiu, &a.Idioma); err != nil {
			return nil, err
		}
		atletes = append(atletes, a)
	}
	return atletes, rows.Err()
}

func (s *PostgresStore) ToggleAtletaCompromisWellness(ctx context.Context, atletaID string, enabled bool) error {
	_, err := s.pool.Exec(ctx, `UPDATE atletes SET compromis_wellness = $1 WHERE id = $2`, enabled, atletaID)
	return err
}

func (s *PostgresStore) ToggleUserStatus(ctx context.Context, usuariID string, actiu bool, changedBy *string, motiu, observacions string) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	_, err = tx.Exec(ctx,
		`UPDATE usuaris SET actiu = $1, token_version = CASE WHEN $1 = FALSE THEN COALESCE(token_version, 1) + 1 ELSE COALESCE(token_version, 1) END WHERE id = $2`,
		actiu, usuariID,
	)
	if err != nil {
		return err
	}

	accio := "deactivate"
	if actiu {
		accio = "activate"
	}

	_, err = tx.Exec(ctx,
		`INSERT INTO user_status_history (usuari_id, accio, changed_by, motiu, observacions) VALUES ($1, $2, $3, $4, $5)`,
		usuariID, accio, changedBy, motiu, observacions,
	)
	if err != nil {
		return err
	}

	err = tx.Commit(ctx)
	if err == nil && s.brevo != nil {
		var u models.Usuari
		_ = s.pool.QueryRow(context.Background(), `SELECT nom, COALESCE(cognoms, ''), email FROM usuaris WHERE id = $1`, usuariID).Scan(&u.Nom, &u.Cognoms, &u.Email)
		go s.syncBrevo(u.Email, u.Nom, u.Cognoms, actiu)
	}

	return err
}

func (s *PostgresStore) UpdateBrevoSyncStatus(ctx context.Context, email string, brevoID *int64, status string) error {
	var idStr *string
	if brevoID != nil {
		str := fmt.Sprintf("%d", *brevoID)
		idStr = &str
	}
	_, err := s.pool.Exec(ctx,
		`UPDATE usuaris SET brevo_id = $1, brevo_sync_status = $2 WHERE email = $3`,
		idStr, status, email,
	)
	return err
}

func (s *PostgresStore) syncBrevo(email, nom, cognoms string, actiu bool) {
	if s.brevo == nil {
		return
	}
	id, err := s.brevo.SyncContact(email, nom, cognoms, actiu)
	ctx := context.Background()
	if err != nil {
		s.UpdateBrevoSyncStatus(ctx, email, nil, "failed")
		fmt.Printf("[BREVO SYNC ERROR] Failed to sync %s: %v\n", email, err)
	} else {
		s.UpdateBrevoSyncStatus(ctx, email, id, "synced")
	}
}

func (s *PostgresStore) GetUserStatusHistory(ctx context.Context, usuariID string) ([]models.UserStatusHistory, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT id, usuari_id, accio, changed_by, COALESCE(motiu, ''), COALESCE(observacions, ''), created_at
		 FROM user_status_history
		 WHERE usuari_id = $1
		 ORDER BY created_at DESC`,
		usuariID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var history []models.UserStatusHistory
	for rows.Next() {
		var h models.UserStatusHistory
		if err := rows.Scan(&h.ID, &h.UsuariID, &h.Accio, &h.ChangedBy, &h.Motiu, &h.Observacions, &h.CreatedAt); err != nil {
			return nil, err
		}
		history = append(history, h)
	}
	return history, rows.Err()
}

func (s *PostgresStore) ForceBrevoSync(ctx context.Context, id string) error {
	var u models.Usuari
	err := s.pool.QueryRow(ctx, `SELECT nom, cognoms, email, actiu FROM usuaris WHERE id = $1`, id).Scan(&u.Nom, &u.Cognoms, &u.Email, &u.Actiu)
	if err != nil {
		return err
	}
	if s.brevo != nil {
		go s.syncBrevo(u.Email, u.Nom, u.Cognoms, u.Actiu)
	}
	return nil
}

func (s *PostgresStore) UpdateAtletaDetails(ctx context.Context, usuariID, nom, cognoms string) error {
	tag, err := s.pool.Exec(ctx,
		`UPDATE usuaris SET nom = $1, cognoms = $2 WHERE id = $3`,
		nom, cognoms, usuariID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("usuari no trobat o no actualitzat")
	}
	return nil
}

