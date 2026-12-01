-- 000053_add_tags_to_forms.down.sql

DROP INDEX IF EXISTS idx_forms_tags;

ALTER TABLE forms
    DROP COLUMN IF EXISTS tags;
