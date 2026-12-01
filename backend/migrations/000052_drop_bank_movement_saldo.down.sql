-- 000052_drop_bank_movement_saldo.down.sql

ALTER TABLE fin_moviments_bancaris
    ADD COLUMN IF NOT EXISTS saldo NUMERIC(12,2) NOT NULL DEFAULT 0.00;
