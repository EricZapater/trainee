-- Migració 000056: Mòdul Club · Sortides Mensuals (2+ modalitats/GPX, Carpooling atòmic, Àlbum Hoffman R2 i CRM d'Externs)

CREATE TABLE IF NOT EXISTS club_sortides (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    titol TEXT NOT NULL,
    descripcio TEXT NOT NULL DEFAULT '',
    esport TEXT NOT NULL DEFAULT 'Trail Running',
    data_hora TIMESTAMPTZ NOT NULL,
    punt_trobada TEXT NOT NULL DEFAULT '',
    google_maps_url TEXT NOT NULL DEFAULT '',
    limit_places INT,
    estat TEXT NOT NULL DEFAULT 'oberta' CHECK (estat IN ('esborrany', 'oberta', 'tancada', 'realitzada')),
    public_token TEXT NOT NULL UNIQUE,
    portada_r2_key TEXT NOT NULL DEFAULT '',
    portada_url TEXT NOT NULL DEFAULT '',
    creat_per UUID REFERENCES usuaris(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_club_sortides_data_hora ON club_sortides (data_hora DESC);
CREATE INDEX IF NOT EXISTS idx_club_sortides_estat ON club_sortides (estat);

CREATE TABLE IF NOT EXISTS club_sortida_modalitats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sortida_id UUID NOT NULL REFERENCES club_sortides(id) ON DELETE CASCADE,
    nom TEXT NOT NULL,
    etiqueta TEXT NOT NULL DEFAULT '',
    color_hex TEXT NOT NULL DEFAULT '#ea580c',
    distancia_km NUMERIC(6,2) NOT NULL DEFAULT 0,
    desnivell_positiu INT NOT NULL DEFAULT 0,
    nivell TEXT NOT NULL DEFAULT '',
    gpx_r2_key TEXT NOT NULL DEFAULT '',
    gpx_url TEXT NOT NULL DEFAULT '',
    enllac_extern TEXT NOT NULL DEFAULT '',
    ordre INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_club_modalitats_sortida ON club_sortida_modalitats (sortida_id, ordre ASC);

CREATE TABLE IF NOT EXISTS club_contactes_externs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nom TEXT NOT NULL,
    cognoms TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL,
    email_normalitzat TEXT NOT NULL UNIQUE,
    telefon TEXT NOT NULL DEFAULT '',
    poblacio TEXT NOT NULL DEFAULT '',
    accepta_emails BOOLEAN NOT NULL DEFAULT FALSE,
    data_consentiment_emails TIMESTAMPTZ,
    captat_per_la_secta BOOLEAN NOT NULL DEFAULT FALSE,
    captat_at TIMESTAMPTZ,
    atleta_id UUID REFERENCES atletes(id) ON DELETE SET NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_club_externs_captat ON club_contactes_externs (captat_per_la_secta);
CREATE INDEX IF NOT EXISTS idx_club_externs_optin ON club_contactes_externs (accepta_emails);

CREATE TABLE IF NOT EXISTS club_sortida_inscripcions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sortida_id UUID NOT NULL REFERENCES club_sortides(id) ON DELETE CASCADE,
    tipus TEXT NOT NULL CHECK (tipus IN ('intern', 'extern')),
    usuari_id UUID REFERENCES usuaris(id) ON DELETE CASCADE,
    extern_id UUID REFERENCES club_contactes_externs(id) ON DELETE SET NULL,
    nom TEXT NOT NULL,
    cognoms TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    email_normalitzat TEXT NOT NULL DEFAULT '',
    telefon TEXT NOT NULL DEFAULT '',
    poblacio TEXT NOT NULL DEFAULT '',
    modalitat_id UUID REFERENCES club_sortida_modalitats(id) ON DELETE SET NULL,
    transport_tipus TEXT NOT NULL DEFAULT 'propi' CHECK (transport_tipus IN ('propi', 'ofereix_cotxe', 'passatger', 'pendent_cotxe')),
    cotxe_origen TEXT NOT NULL DEFAULT '',
    cotxe_hora TEXT NOT NULL DEFAULT '',
    cotxe_places_totals INT NOT NULL DEFAULT 0,
    cotxe_notes TEXT NOT NULL DEFAULT '',
    cotxe_inscripcio_id UUID REFERENCES club_sortida_inscripcions(id) ON DELETE SET NULL,
    manage_token TEXT NOT NULL UNIQUE,
    alerta_sense_cotxe BOOLEAN NOT NULL DEFAULT FALSE,
    estat TEXT NOT NULL DEFAULT 'confirmat' CHECK (estat IN ('confirmat', 'cancel_lat')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_club_inscripcions_intern_actiu
    ON club_sortida_inscripcions (sortida_id, usuari_id)
    WHERE usuari_id IS NOT NULL AND estat = 'confirmat';

CREATE UNIQUE INDEX IF NOT EXISTS idx_club_inscripcions_extern_actiu
    ON club_sortida_inscripcions (sortida_id, email_normalitzat)
    WHERE email_normalitzat <> '' AND estat = 'confirmat';

CREATE INDEX IF NOT EXISTS idx_club_inscripcions_sortida ON club_sortida_inscripcions (sortida_id, estat);
CREATE INDEX IF NOT EXISTS idx_club_inscripcions_cotxe ON club_sortida_inscripcions (cotxe_inscripcio_id) WHERE cotxe_inscripcio_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_club_inscripcions_extern ON club_sortida_inscripcions (extern_id) WHERE extern_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS club_sortida_fotos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sortida_id UUID NOT NULL REFERENCES club_sortides(id) ON DELETE CASCADE,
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

CREATE INDEX IF NOT EXISTS idx_club_fotos_sortida ON club_sortida_fotos (sortida_id, created_at DESC);
