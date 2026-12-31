-- 000070_billing_multi_quotas_reconciliation_and_series_rollover.down.sql

ALTER TABLE fin_series
    DROP COLUMN IF EXISTS serie_origen_id;

DROP INDEX IF EXISTS idx_fin_conciliacio_alies_clients_client;
DROP TABLE IF EXISTS fin_conciliacio_alies_clients;

DROP INDEX IF EXISTS idx_fin_factures_venda_atleta_quota;
ALTER TABLE fin_factures_venda
    DROP COLUMN IF EXISTS atleta_quota_id;

DROP INDEX IF EXISTS idx_atleta_quotes_usuari_pausat;
DROP INDEX IF EXISTS idx_atleta_quotes_article;
DROP INDEX IF EXISTS idx_atleta_quotes_usuari;
DROP TABLE IF EXISTS atleta_quotes;
