-- 000055_create_academia_module.up.sql
-- Mòdul Acadèmia TrainEE: permís d'editor, categories normalitzades, lliçons Markdown, vídeos Cloudflare R2, Magic Links i Analítica

-- 1. Permís d'edició de l'Acadèmia als entrenadors (l'admin sempre hi té accés complet)
ALTER TABLE usuaris
    ADD COLUMN IF NOT EXISTS es_editor_academia BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Taula normalitzada de Categories (creables al vol sense duplicats)
CREATE TABLE IF NOT EXISTS academia_categories (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nom_normalitzat TEXT NOT NULL UNIQUE,
    nom             TEXT NOT NULL,
    ordre           INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_academia_categories_ordre ON academia_categories(ordre ASC, nom ASC);

-- 3. Taula principal de Lliçons
CREATE TABLE IF NOT EXISTS academia_llicons (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    titol           TEXT NOT NULL,
    descripcio      TEXT NOT NULL DEFAULT '',
    categoria_id    UUID REFERENCES academia_categories(id) ON DELETE SET NULL,
    tags            TEXT[] NOT NULL DEFAULT '{}'::text[],
    ordre           INT NOT NULL DEFAULT 0,
    publicada       BOOLEAN NOT NULL DEFAULT FALSE,
    es_publica      BOOLEAN NOT NULL DEFAULT FALSE,
    magic_token     TEXT NOT NULL UNIQUE,
    portada_r2_key  TEXT NOT NULL DEFAULT '',
    portada_url     TEXT NOT NULL DEFAULT '',
    imatges         JSONB NOT NULL DEFAULT '[]'::jsonb,
    documents       JSONB NOT NULL DEFAULT '[]'::jsonb,
    form_id         UUID REFERENCES forms(id) ON DELETE SET NULL,
    autor_id        UUID REFERENCES usuaris(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_academia_llicons_ordre ON academia_llicons(ordre ASC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_academia_llicons_categoria ON academia_llicons(categoria_id);
CREATE INDEX IF NOT EXISTS idx_academia_llicons_tags ON academia_llicons USING GIN (tags);

-- 4. Taula de Vídeos per Lliçó (emmagatzemats a Cloudflare R2)
CREATE TABLE IF NOT EXISTS academia_videos (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    llico_id      UUID NOT NULL REFERENCES academia_llicons(id) ON DELETE CASCADE,
    titol         TEXT NOT NULL,
    r2_key        TEXT NOT NULL,
    fallback_url  TEXT NOT NULL DEFAULT '',
    content_type  TEXT NOT NULL DEFAULT 'video/mp4',
    mida_bytes    BIGINT NOT NULL DEFAULT 0,
    durada_segons INT NOT NULL DEFAULT 0,
    ordre         INT NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_academia_videos_llico ON academia_videos(llico_id, ordre ASC);

-- 5. Seguiment d'Obertures de Lliçó (Trainees interns + Visitants Magic Link amb Nom i Mail)
CREATE TABLE IF NOT EXISTS academia_visites_llico (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    llico_id          UUID NOT NULL REFERENCES academia_llicons(id) ON DELETE CASCADE,
    usuari_id         UUID REFERENCES usuaris(id) ON DELETE CASCADE,
    visitant_nom      TEXT NOT NULL DEFAULT '',
    visitant_email    TEXT NOT NULL DEFAULT '',
    origen            TEXT NOT NULL DEFAULT 'intern' CHECK (origen IN ('intern', 'magic_link')),
    num_obertures     INT NOT NULL DEFAULT 1,
    primera_visita_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ultima_visita_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_academia_visites_user_uniq
    ON academia_visites_llico(llico_id, usuari_id)
    WHERE usuari_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_academia_visites_ext_uniq
    ON academia_visites_llico(llico_id, LOWER(visitant_email))
    WHERE usuari_id IS NULL AND visitant_email <> '';

CREATE INDEX IF NOT EXISTS idx_academia_visites_llico ON academia_visites_llico(llico_id, ultima_visita_at DESC);

-- 6. Seguiment de Progrés i Represa per Vídeo
CREATE TABLE IF NOT EXISTS academia_progres_videos (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    video_id          UUID NOT NULL REFERENCES academia_videos(id) ON DELETE CASCADE,
    llico_id          UUID NOT NULL REFERENCES academia_llicons(id) ON DELETE CASCADE,
    usuari_id         UUID REFERENCES usuaris(id) ON DELETE CASCADE,
    visitant_nom      TEXT NOT NULL DEFAULT '',
    visitant_email    TEXT NOT NULL DEFAULT '',
    ultim_segon       INT NOT NULL DEFAULT 0,
    max_segons_vistos INT NOT NULL DEFAULT 0,
    percentatge       INT NOT NULL DEFAULT 0,
    completat         BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_academia_progres_user_uniq
    ON academia_progres_videos(video_id, usuari_id)
    WHERE usuari_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_academia_progres_ext_uniq
    ON academia_progres_videos(video_id, LOWER(visitant_email))
    WHERE usuari_id IS NULL AND visitant_email <> '';

CREATE INDEX IF NOT EXISTS idx_academia_progres_llico ON academia_progres_videos(llico_id);
