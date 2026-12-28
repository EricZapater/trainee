-- Migració 000060: Mòdul Training Camps (projectes, N nivells/GPX, inscripcions interns+externs, formulari automàtic, fotos, facturació i repartiment % entrenadors)

CREATE TABLE IF NOT EXISTS club_training_camps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    titol TEXT NOT NULL,
    descripcio TEXT NOT NULL DEFAULT '',
    esport TEXT NOT NULL DEFAULT 'Trail Running',
    data_inici DATE NOT NULL,
    data_fi DATE NOT NULL,
    ubicacio TEXT NOT NULL DEFAULT '',
    google_maps_url TEXT NOT NULL DEFAULT '',
    limit_places INT,
    estat TEXT NOT NULL DEFAULT 'oberta' CHECK (estat IN ('esborrany', 'oberta', 'tancada', 'realitzada')),
    public_token TEXT NOT NULL UNIQUE,
    portada_r2_key TEXT NOT NULL DEFAULT '',
    portada_url TEXT NOT NULL DEFAULT '',
    article_id UUID REFERENCES fin_articles(id) ON DELETE SET NULL,
    unitat_negoci_id UUID REFERENCES fin_unitats_negoci(id) ON DELETE SET NULL,
    preu_base NUMERIC(12,2) NOT NULL DEFAULT 0,
    form_id UUID REFERENCES forms(id) ON DELETE SET NULL,
    creat_per UUID REFERENCES usuaris(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_club_camps_dates ON club_training_camps (data_inici DESC, data_fi DESC);
CREATE INDEX IF NOT EXISTS idx_club_camps_estat ON club_training_camps (estat);

CREATE TABLE IF NOT EXISTS club_training_camp_nivells (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    training_camp_id UUID NOT NULL REFERENCES club_training_camps(id) ON DELETE CASCADE,
    nom TEXT NOT NULL,
    descripcio TEXT NOT NULL DEFAULT '',
    color_hex TEXT NOT NULL DEFAULT '#ea580c',
    distancia_km NUMERIC(6,2) NOT NULL DEFAULT 0,
    desnivell_positiu INT NOT NULL DEFAULT 0,
    gpx_r2_key TEXT NOT NULL DEFAULT '',
    gpx_url TEXT NOT NULL DEFAULT '',
    enllac_extern TEXT NOT NULL DEFAULT '',
    ordre INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_club_camp_nivells_camp ON club_training_camp_nivells (training_camp_id, ordre ASC);

CREATE TABLE IF NOT EXISTS club_training_camp_entrenadors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    training_camp_id UUID NOT NULL REFERENCES club_training_camps(id) ON DELETE CASCADE,
    entrenador_id UUID NOT NULL REFERENCES entrenadors(id) ON DELETE CASCADE,
    percentatge NUMERIC(5,2) NOT NULL CHECK (percentatge > 0 AND percentatge <= 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_club_camp_entrenador UNIQUE (training_camp_id, entrenador_id)
);

CREATE INDEX IF NOT EXISTS idx_club_camp_entrenadors_camp ON club_training_camp_entrenadors (training_camp_id);

CREATE TABLE IF NOT EXISTS club_training_camp_inscripcions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    training_camp_id UUID NOT NULL REFERENCES club_training_camps(id) ON DELETE CASCADE,
    tipus TEXT NOT NULL CHECK (tipus IN ('intern', 'extern')),
    usuari_id UUID REFERENCES usuaris(id) ON DELETE CASCADE,
    extern_id UUID REFERENCES club_contactes_externs(id) ON DELETE SET NULL,
    nom TEXT NOT NULL,
    cognoms TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    email_normalitzat TEXT NOT NULL DEFAULT '',
    telefon TEXT NOT NULL DEFAULT '',
    poblacio TEXT NOT NULL DEFAULT '',
    nivell_id UUID REFERENCES club_training_camp_nivells(id) ON DELETE SET NULL,
    form_response_id UUID REFERENCES form_responses(id) ON DELETE SET NULL,
    factura_venda_id UUID REFERENCES fin_factures_venda(id) ON DELETE SET NULL,
    manage_token TEXT NOT NULL UNIQUE,
    estat TEXT NOT NULL DEFAULT 'confirmat' CHECK (estat IN ('confirmat', 'cancel_lat')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_club_camp_inscripcions_intern_actiu
    ON club_training_camp_inscripcions (training_camp_id, usuari_id)
    WHERE usuari_id IS NOT NULL AND estat = 'confirmat';

CREATE UNIQUE INDEX IF NOT EXISTS idx_club_camp_inscripcions_extern_actiu
    ON club_training_camp_inscripcions (training_camp_id, email_normalitzat)
    WHERE email_normalitzat <> '' AND estat = 'confirmat';

CREATE INDEX IF NOT EXISTS idx_club_camp_inscripcions_camp ON club_training_camp_inscripcions (training_camp_id, estat);

CREATE TABLE IF NOT EXISTS club_training_camp_fotos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    training_camp_id UUID NOT NULL REFERENCES club_training_camps(id) ON DELETE CASCADE,
    r2_key TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL,
    peu_foto TEXT NOT NULL DEFAULT '',
    amplada INT NOT NULL DEFAULT 0,
    alcada INT NOT NULL DEFAULT 0,
    mida_bytes BIGINT NOT NULL DEFAULT 0,
    pujat_per_usuari_id UUID REFERENCES usuaris(id) ON DELETE SET NULL,
    pujat_per_nom TEXT NOT NULL DEFAULT '',
    pujat_per_email TEXT NOT NULL DEFAULT '',
    ordre INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_club_camp_fotos_camp ON club_training_camp_fotos (training_camp_id, created_at DESC);

ALTER TABLE fin_factures_venda
    ADD COLUMN IF NOT EXISTS training_camp_id UUID REFERENCES club_training_camps(id) ON DELETE SET NULL;

ALTER TABLE fin_compres
    ADD COLUMN IF NOT EXISTS training_camp_id UUID REFERENCES club_training_camps(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_camp ON fin_factures_venda (training_camp_id) WHERE training_camp_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fin_compres_camp ON fin_compres (training_camp_id) WHERE training_camp_id IS NOT NULL;
