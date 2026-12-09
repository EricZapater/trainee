-- Migració 000057: Flag de compromís Wellness per atleta
ALTER TABLE atletes
ADD COLUMN IF NOT EXISTS compromis_wellness BOOLEAN NOT NULL DEFAULT FALSE;
