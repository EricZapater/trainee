package store

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// CreatePasswordResetToken invalida tokens previs no usats de l'usuari i en desa un de nou (hash SHA-256).
func (s *PostgresStore) CreatePasswordResetToken(ctx context.Context, usuariID, tokenHash string, expiresAt time.Time) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `
		UPDATE password_reset_tokens
		SET used_at = now()
		WHERE usuari_id = $1 AND used_at IS NULL
	`, usuariID); err != nil {
		return err
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO password_reset_tokens (usuari_id, token_hash, expires_at)
		VALUES ($1, $2, $3)
	`, usuariID, tokenHash, expiresAt); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

// ConsumePasswordResetToken marca atòmicament un token vàlid i no expirat com a utilitzat i retorna l'usuari_id.
func (s *PostgresStore) ConsumePasswordResetToken(ctx context.Context, tokenHash string) (string, error) {
	var usuariID string
	err := s.pool.QueryRow(ctx, `
		UPDATE password_reset_tokens
		SET used_at = now()
		WHERE token_hash = $1
		  AND used_at IS NULL
		  AND expires_at > now()
		RETURNING usuari_id::text
	`, tokenHash).Scan(&usuariID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", fmt.Errorf("enllaç de recuperació invàlid, caducat o ja utilitzat")
		}
		return "", err
	}
	return usuariID, nil
}
