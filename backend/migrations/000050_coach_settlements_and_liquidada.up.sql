-- 000050_coach_settlements_and_liquidada.up.sql

-- 1. Garantir que qualsevol usuari amb rol = 'entrenador' tingui fila a entrenadors
INSERT INTO entrenadors (usuari_id, nom)
SELECT u.id, TRIM(u.nom || CASE WHEN COALESCE(u.cognoms, '') <> '' THEN ' ' || u.cognoms ELSE '' END)
FROM usuaris u
WHERE u.rol = 'entrenador'
  AND NOT EXISTS (SELECT 1 FROM entrenadors e WHERE e.usuari_id = u.id);

-- 2. Vincular clients orfes (usuari_id IS NULL) amb l'usuari atleta si coincideix email o nom complet
UPDATE fin_clients fc
SET usuari_id = u.id
FROM usuaris u
WHERE fc.usuari_id IS NULL
  AND u.rol = 'atleta'
  AND fc.email <> ''
  AND LOWER(TRIM(fc.email)) = LOWER(TRIM(u.email))
  AND NOT EXISTS (SELECT 1 FROM fin_clients fc2 WHERE fc2.usuari_id = u.id);

UPDATE fin_clients fc
SET usuari_id = u.id
FROM usuaris u
WHERE fc.usuari_id IS NULL
  AND u.rol = 'atleta'
  AND LOWER(TRIM(fc.nom_fiscal)) = LOWER(TRIM(u.nom || ' ' || COALESCE(u.cognoms, '')))
  AND NOT EXISTS (SELECT 1 FROM fin_clients fc2 WHERE fc2.usuari_id = u.id);

-- 3. Taula de Liquidacions d'Entrenador Fetes / Tancades
CREATE TABLE IF NOT EXISTS fin_liquidacions_entrenador (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mes                     TEXT NOT NULL,
    entrenador_id           UUID NOT NULL REFERENCES entrenadors(id) ON DELETE CASCADE,
    mode_calcul             TEXT NOT NULL DEFAULT 'total' CHECK (mode_calcul IN ('total', 'base')),
    num_factures_liquidades INT NOT NULL DEFAULT 0,
    venut                   NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    cobrat                  NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    pendent                 NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    impagat                 NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    comprat                 NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    net_sobre_cobrat        NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    comissio_cedida         NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    comissio_rebuda         NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    liquidacio_final        NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    snapshot_json           JSONB NOT NULL DEFAULT '{}'::jsonb,
    data_liquidacio         DATE NOT NULL DEFAULT CURRENT_DATE,
    notes                   TEXT NOT NULL DEFAULT '',
    created_by              UUID REFERENCES usuaris(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (mes, entrenador_id)
);

CREATE INDEX IF NOT EXISTS idx_fin_liquidacions_entrenador_mes ON fin_liquidacions_entrenador(mes);

-- 4. Flag liquidada i vincle amb la liquidació a Factures de Venda (i Compres)
ALTER TABLE fin_factures_venda
    ADD COLUMN IF NOT EXISTS liquidada BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS liquidacio_id UUID REFERENCES fin_liquidacions_entrenador(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS liquidada_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_liquidada ON fin_factures_venda(liquidada);
CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_liquidacio ON fin_factures_venda(liquidacio_id);

ALTER TABLE fin_compres
    ADD COLUMN IF NOT EXISTS liquidada BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS liquidacio_id UUID REFERENCES fin_liquidacions_entrenador(id) ON DELETE SET NULL;

-- 5. Resincronitzar l'entrenador_id de totes les factures encara NO liquidades (liquidada = FALSE)
--    amb l'entrenador actual de l'atleta (corregint factures emeses abans de reassignar atletes a PRE)
UPDATE fin_factures_venda fv
SET entrenador_id = sub.coach_id
FROM (
    SELECT fc.id AS client_id, en.id AS coach_id
    FROM fin_clients fc
    JOIN atletes atl ON atl.usuari_id = fc.usuari_id
    JOIN entrenadors en ON (en.id = atl.entrenador_id OR en.usuari_id = atl.entrenador_id)
) sub
WHERE fv.client_id = sub.client_id
  AND fv.liquidada = FALSE;

-- Igualment per a les subscripcions actives
UPDATE fin_subscripcions sb
SET entrenador_id = sub.coach_id
FROM (
    SELECT fc.id AS client_id, en.id AS coach_id
    FROM fin_clients fc
    JOIN atletes atl ON atl.usuari_id = fc.usuari_id
    JOIN entrenadors en ON (en.id = atl.entrenador_id OR en.usuari_id = atl.entrenador_id)
) sub
WHERE sb.client_id = sub.client_id
  AND sb.activa = TRUE;
