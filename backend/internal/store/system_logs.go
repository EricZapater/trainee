package store

import (
	"context"
	"encoding/json"
	"log"
	"strings"

	"trainee-backend/internal/models"
)

func marshalLogDetails(detalls *string) *string {
	if detalls == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*detalls)
	if trimmed == "" {
		return nil
	}
	if json.Valid([]byte(trimmed)) {
		return &trimmed
	}
	b, err := json.Marshal(map[string]string{"detail": trimmed})
	if err != nil {
		return nil
	}
	out := string(b)
	return &out
}

// AddSystemLog adds a new log entry to the system_logs table
func (s *PostgresStore) AddSystemLog(ctx context.Context, accio, nivell, missatge string, detalls *string) error {
	query := `
		INSERT INTO system_logs (accio, nivell, missatge, detalls)
		VALUES ($1, $2, $3, $4::jsonb)
	`
	_, err := s.pool.Exec(ctx, query, accio, nivell, missatge, marshalLogDetails(detalls))
	if err != nil {
		log.Printf("[SYSTEM_LOGS] Error desant log (%s/%s): %v", accio, nivell, err)
	}
	return err
}

// GetSystemLogs retrieves system logs with pagination
func (s *PostgresStore) GetSystemLogs(ctx context.Context, limit, offset int) ([]models.SystemLog, error) {
	query := `
		SELECT id, accio, nivell, missatge, detalls, created_at
		FROM system_logs
		ORDER BY created_at DESC
		LIMIT $1 OFFSET $2
	`
	rows, err := s.pool.Query(ctx, query, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	logs := make([]models.SystemLog, 0)
	for rows.Next() {
		var log models.SystemLog
		if err := rows.Scan(
			&log.ID,
			&log.Accio,
			&log.Nivell,
			&log.Missatge,
			&log.Detalls,
			&log.CreatedAt,
		); err != nil {
			return nil, err
		}
		logs = append(logs, log)
	}

	if err := rows.Err(); err != nil {
		return nil, err
	}

	return logs, nil
}
