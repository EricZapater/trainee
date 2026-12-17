ALTER TABLE academia_llicons
    ADD COLUMN IF NOT EXISTS checklist JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE academia_visites_llico
    ADD COLUMN IF NOT EXISTS checklist_completats TEXT[] NOT NULL DEFAULT '{}'::text[],
    ADD COLUMN IF NOT EXISTS entrenador_notificat_at TIMESTAMPTZ;
