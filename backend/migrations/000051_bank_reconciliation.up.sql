-- 000051_bank_reconciliation.up.sql
-- Conciliació Bancària Semi-Automàtica BBVA (Entrades, Sortides, 1-a-N, Alta al vol i Memòria d'Àlies)

CREATE TABLE IF NOT EXISTS fin_moviments_bancaris (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    remesa              TEXT NOT NULL UNIQUE,
    data_proces         DATE NOT NULL,
    data_valor          DATE NOT NULL,
    codi                TEXT NOT NULL DEFAULT '',
    concepte            TEXT NOT NULL DEFAULT '',
    observacions        TEXT NOT NULL DEFAULT '',
    oficina             TEXT NOT NULL DEFAULT '',
    import              NUMERIC(12,2) NOT NULL,
    saldo               NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    ordre_importacio    INT NOT NULL DEFAULT 0,
    estat               TEXT NOT NULL DEFAULT 'pendent' CHECK (estat IN ('pendent', 'conciliat', 'ignorat')),
    tipus_conciliacio   TEXT NOT NULL DEFAULT '',
    resum_conciliacio   TEXT NOT NULL DEFAULT '',
    detall_conciliacio  JSONB NOT NULL DEFAULT '{}'::jsonb,
    conciliat_at        TIMESTAMPTZ,
    conciliat_per       UUID REFERENCES usuaris(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fin_moviments_bancaris_estat ON fin_moviments_bancaris(estat);
CREATE INDEX IF NOT EXISTS idx_fin_moviments_bancaris_dates ON fin_moviments_bancaris(data_proces DESC, ordre_importacio ASC);

ALTER TABLE fin_factures_cobraments
    ADD COLUMN IF NOT EXISTS moviment_bancari_id UUID REFERENCES fin_moviments_bancaris(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_fin_factures_cobraments_moviment ON fin_factures_cobraments(moviment_bancari_id);

CREATE TABLE IF NOT EXISTS fin_conciliacio_alies (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patro_normalitzat   TEXT NOT NULL UNIQUE,
    label_original      TEXT NOT NULL,
    tipus_desti         TEXT NOT NULL CHECK (tipus_desti IN ('client', 'proveidor', 'despesa')),
    client_id           UUID REFERENCES fin_clients(id) ON DELETE CASCADE,
    proveidor_id        UUID REFERENCES fin_proveidors(id) ON DELETE CASCADE,
    beneficiari_nom     TEXT NOT NULL DEFAULT '',
    categoria_despesa   TEXT NOT NULL DEFAULT '',
    article_id          UUID REFERENCES fin_articles(id) ON DELETE SET NULL,
    unitat_negoci_id    UUID REFERENCES fin_unitats_negoci(id) ON DELETE SET NULL,
    entrenador_id       UUID REFERENCES entrenadors(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fin_conciliacio_alies_tipus ON fin_conciliacio_alies(tipus_desti);
