-- 000054_athlete_unes_and_billing_sync.up.sql
-- 1. Relació 1-a-N entre Atleta (usuari) i Unitats de Negoci (ex: Entrenaments, Gitraining)
CREATE TABLE IF NOT EXISTS atleta_unitats_negoci (
    usuari_id        UUID NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
    unitat_negoci_id UUID NOT NULL REFERENCES fin_unitats_negoci(id) ON DELETE CASCADE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (usuari_id, unitat_negoci_id)
);

CREATE INDEX IF NOT EXISTS idx_atleta_unitats_negoci_une ON atleta_unitats_negoci(unitat_negoci_id);

-- 2. Garantir que existeix la Unitat de Negoci 'Gitraining'
INSERT INTO fin_unitats_negoci (codi, nom, descripcio, serie_defecte_id, comissionable, activa, ordre)
SELECT
    'GIT',
    'Gitraining',
    'Entrenaments presencials i grupals Gitraining',
    (SELECT id FROM fin_series WHERE tipus = 'ordinaria' AND activa = TRUE ORDER BY any_fiscal DESC LIMIT 1),
    TRUE,
    TRUE,
    4
WHERE NOT EXISTS (
    SELECT 1 FROM fin_unitats_negoci
    WHERE UPPER(codi) = 'GIT' OR LOWER(nom) LIKE '%gitraining%'
);

-- 3. Segell de sincronització de resposta de formulari cap a la fitxa d'atleta/client
ALTER TABLE form_responses
    ADD COLUMN IF NOT EXISTS sincronitzat_fitxa_at TIMESTAMPTZ;
