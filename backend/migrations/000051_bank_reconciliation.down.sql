-- 000051_bank_reconciliation.down.sql

DROP TABLE IF EXISTS fin_conciliacio_alies;

ALTER TABLE fin_factures_cobraments
    DROP COLUMN IF EXISTS moviment_bancari_id;

DROP TABLE IF EXISTS fin_moviments_bancaris;
