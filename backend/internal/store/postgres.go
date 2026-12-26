package store

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"trainee-backend/internal/models"
)

type dbtx interface {
	Exec(ctx context.Context, sql string, arguments ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type BrevoSync interface {
	SyncContact(email, name, surname string, active bool) (*int64, error)
	DeleteContact(email string) error
}

type PostgresStore struct {
	pool            *pgxpool.Pool
	brevo           BrevoSync
	modulesCacheMu  sync.RWMutex
	modulesCache    models.ModulesConfig
	modulesCacheExp time.Time
	modulesCacheGen uint64
}

func NewPostgresStore(ctx context.Context, dbURL string) (*PostgresStore, error) {
	cfg, err := pgxpool.ParseConfig(dbURL)
	if err != nil {
		return nil, fmt.Errorf("error analitzant la configuració de la base de dades: %w", err)
	}
	cfg.MaxConns = 25
	cfg.MinConns = 2
	cfg.MaxConnLifetime = 30 * time.Minute
	cfg.MaxConnIdleTime = 5 * time.Minute
	cfg.HealthCheckPeriod = 1 * time.Minute

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("error connectant a la base de dades: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("error fent ping a la base de dades: %w", err)
	}
	return &PostgresStore{pool: pool}, nil
}

func (s *PostgresStore) SetBrevo(b BrevoSync) {
	s.brevo = b
}

func (s *PostgresStore) Ping(ctx context.Context) error {
	return s.pool.Ping(ctx)
}

func (s *PostgresStore) Close() {
	s.pool.Close()
}

// PoolStats retorna les estadístiques actuals del pool PostgreSQL (pgxpool).
func (s *PostgresStore) PoolStats() *pgxpool.Stat {
	if s == nil || s.pool == nil {
		return nil
	}
	return s.pool.Stat()
}

// withAdvisoryLock serialitza operacions crítiques per clau usant una connexió dedicada de pgxpool.
func (s *PostgresStore) withAdvisoryLock(ctx context.Context, lockKey string, fn func(ctx context.Context) error) error {
	conn, err := s.pool.Acquire(ctx)
	if err != nil {
		return err
	}
	defer conn.Release()

	if _, err := conn.Exec(ctx, `SELECT pg_advisory_lock(hashtext($1))`, lockKey); err != nil {
		return err
	}
	defer func() {
		unlockCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_, _ = conn.Exec(unlockCtx, `SELECT pg_advisory_unlock(hashtext($1))`, lockKey)
	}()

	return fn(ctx)
}

// TryAdvisoryLockWork intenta adquirir un lock de sessió no bloquejant en una connexió dedicada.
// Retorna (false, nil) si una altra instància ja està executant la tasca.
func (s *PostgresStore) TryAdvisoryLockWork(ctx context.Context, lockKey string, fn func(ctx context.Context) error) (bool, error) {
	conn, err := s.pool.Acquire(ctx)
	if err != nil {
		return false, err
	}
	defer conn.Release()

	var acquired bool
	if err := conn.QueryRow(ctx, `SELECT pg_try_advisory_lock(hashtext($1))`, lockKey).Scan(&acquired); err != nil {
		return false, err
	}
	if !acquired {
		return false, nil
	}
	defer func() {
		unlockCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_, _ = conn.Exec(unlockCtx, `SELECT pg_advisory_unlock(hashtext($1))`, lockKey)
	}()

	return true, fn(ctx)
}
