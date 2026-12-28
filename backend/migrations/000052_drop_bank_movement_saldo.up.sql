-- 000052_drop_bank_movement_saldo.up.sql
-- No gestionem el camp Saldo bancari a TrainEE

ALTER TABLE fin_moviments_bancaris
    DROP COLUMN IF EXISTS saldo;
