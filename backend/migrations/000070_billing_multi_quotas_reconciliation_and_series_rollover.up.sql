-- 000070_billing_multi_quotas_reconciliation_and_series_rollover.up.sql
-- 1. Múltiples quotes recurrents per atleta (1-a-N) amb entrenador i pausa independents
CREATE TABLE IF NOT EXISTS atleta_quotes (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuari_id     UUID NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
    article_id    UUID NOT NULL REFERENCES fin_articles(id) ON DELETE RESTRICT,
    entrenador_id UUID REFERENCES entrenadors(id) ON DELETE SET NULL,
    pausat        BOOLEAN NOT NULL DEFAULT FALSE,
    pausat_per    UUID REFERENCES usuaris(id) ON DELETE SET NULL,
    pausat_data   TIMESTAMPTZ,
    ordre         INT NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_atleta_quotes_usuari ON atleta_quotes(usuari_id);
CREATE INDEX IF NOT EXISTS idx_atleta_quotes_article ON atleta_quotes(article_id);
CREATE INDEX IF NOT EXISTS idx_atleta_quotes_usuari_pausat ON atleta_quotes(usuari_id, pausat);

INSERT INTO atleta_quotes (usuari_id, article_id, entrenador_id, pausat, pausat_per, pausat_data, ordre)
SELECT u.id, u.article_quota_id, NULL, COALESCE(u.pausat_facturacio, FALSE), u.pausat_facturacio_per, u.pausat_facturacio_data, 0
FROM usuaris u
WHERE u.article_quota_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM atleta_quotes aq WHERE aq.usuari_id = u.id);

-- 2. Seguiment de la quota d'origen a les factures de venda
ALTER TABLE fin_factures_venda
    ADD COLUMN IF NOT EXISTS atleta_quota_id UUID REFERENCES atleta_quotes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_atleta_quota
    ON fin_factures_venda(atleta_quota_id) WHERE atleta_quota_id IS NOT NULL;

-- 3. Àlies multi-client per a conciliació bancària BBVA (famílies / pagadors múltiples)
CREATE TABLE IF NOT EXISTS fin_conciliacio_alies_clients (
    alies_id   UUID NOT NULL REFERENCES fin_conciliacio_alies(id) ON DELETE CASCADE,
    client_id  UUID NOT NULL REFERENCES fin_clients(id) ON DELETE CASCADE,
    ordre      INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (alies_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_fin_conciliacio_alies_clients_client
    ON fin_conciliacio_alies_clients(client_id);

INSERT INTO fin_conciliacio_alies_clients (alies_id, client_id, ordre)
SELECT a.id, a.client_id, 0
FROM fin_conciliacio_alies a
WHERE a.tipus_desti = 'client'
  AND a.client_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- 4. Llinatge anual de sèries de facturació
ALTER TABLE fin_series
    ADD COLUMN IF NOT EXISTS serie_origen_id UUID REFERENCES fin_series(id) ON DELETE SET NULL;
