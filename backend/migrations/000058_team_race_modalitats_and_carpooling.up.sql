-- Migració 000058: N modalitats/GPX a Curses d'Equip + Mòdul unificat Club → Compartir Cotxe ("Busco cotxe des de...")

CREATE TABLE IF NOT EXISTS team_competition_modalitats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_competition_id UUID NOT NULL REFERENCES team_competitions(id) ON DELETE CASCADE,
    nom TEXT NOT NULL,
    color_hex TEXT NOT NULL DEFAULT '#ea580c',
    distancia_km NUMERIC(6,2) NOT NULL DEFAULT 0,
    desnivell_positiu INT NOT NULL DEFAULT 0,
    gpx_r2_key TEXT NOT NULL DEFAULT '',
    gpx_url TEXT NOT NULL DEFAULT '',
    enllac_extern TEXT NOT NULL DEFAULT '',
    ordre INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_team_comp_modalitats_comp
    ON team_competition_modalitats (team_competition_id, ordre ASC);

-- Backfill de curses d'equip existents amb distància, desnivell o GPX cap a 1 modalitat inicial
INSERT INTO team_competition_modalitats (
    team_competition_id, nom, color_hex, distancia_km, desnivell_positiu, gpx_url, ordre
)
SELECT tc.id,
       COALESCE(NULLIF(TRIM(tc.modalitat), ''), 'Recorregut Principal'),
       '#ea580c',
       COALESCE(tc.distancia_km, 0),
       COALESCE(tc.desnivell_positiu, 0),
       COALESCE(tc.fitxer_gpx, ''),
       1
FROM team_competitions tc
WHERE (tc.distancia_km IS NOT NULL OR tc.desnivell_positiu IS NOT NULL OR NULLIF(TRIM(tc.fitxer_gpx), '') IS NOT NULL)
  AND NOT EXISTS (
      SELECT 1 FROM team_competition_modalitats tm WHERE tm.team_competition_id = tc.id
  );

ALTER TABLE team_competition_participants
    ADD COLUMN IF NOT EXISTS modalitat_id UUID REFERENCES team_competition_modalitats(id) ON DELETE SET NULL;

ALTER TABLE club_sortida_inscripcions
    ADD COLUMN IF NOT EXISTS estat_solicitud TEXT NOT NULL DEFAULT 'acceptat'
    CHECK (estat_solicitud IN ('pendent', 'acceptat', 'rebutjat'));

-- Taula unificada de vehicle compartit per a Curses d'Equip i Training Camps (les Sortides segueixen a club_sortida_inscripcions per suport d'externs)
CREATE TABLE IF NOT EXISTS club_carpool_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_tipus TEXT NOT NULL CHECK (event_tipus IN ('cursa', 'training_camp')),
    event_id UUID NOT NULL,
    usuari_id UUID NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
    transport_tipus TEXT NOT NULL DEFAULT 'propi' CHECK (transport_tipus IN ('propi', 'ofereix_cotxe', 'passatger', 'pendent_cotxe')),
    cotxe_origen TEXT NOT NULL DEFAULT '',
    cotxe_hora TEXT NOT NULL DEFAULT '',
    cotxe_places_totals INT NOT NULL DEFAULT 0,
    cotxe_notes TEXT NOT NULL DEFAULT '',
    cotxe_entry_id UUID REFERENCES club_carpool_entries(id) ON DELETE SET NULL,
    estat_solicitud TEXT NOT NULL DEFAULT 'acceptat' CHECK (estat_solicitud IN ('pendent', 'acceptat', 'rebutjat')),
    alerta_sense_cotxe BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_club_carpool_event_user UNIQUE (event_tipus, event_id, usuari_id)
);

CREATE INDEX IF NOT EXISTS idx_club_carpool_event
    ON club_carpool_entries (event_tipus, event_id);

CREATE INDEX IF NOT EXISTS idx_club_carpool_driver
    ON club_carpool_entries (cotxe_entry_id)
    WHERE cotxe_entry_id IS NOT NULL;

-- Backfill de participants de curses d'equip que oferien cotxe
INSERT INTO club_carpool_entries (
    event_tipus, event_id, usuari_id, transport_tipus, cotxe_origen, cotxe_places_totals
)
SELECT 'cursa',
       p.team_competition_id,
       p.usuari_id,
       'ofereix_cotxe',
       COALESCE(NULLIF(TRIM(p.ciutat_origen), ''), 'Sense especificar'),
       GREATEST(COALESCE(p.places_lliures, 1), 1)
FROM team_competition_participants p
WHERE p.disposa_cotxe = TRUE
ON CONFLICT (event_tipus, event_id, usuari_id) DO NOTHING;
