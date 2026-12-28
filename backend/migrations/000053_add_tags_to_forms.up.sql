-- 000053_add_tags_to_forms.up.sql
-- Categorització de formularis dinàmics per tags (ex: '1r contacte', 'força', 'trail')

ALTER TABLE forms
    ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}'::text[];

CREATE INDEX IF NOT EXISTS idx_forms_tags ON forms USING GIN (tags);
