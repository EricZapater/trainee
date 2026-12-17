ALTER TABLE academia_visites_llico
    DROP COLUMN IF EXISTS entrenador_notificat_at,
    DROP COLUMN IF EXISTS checklist_completats;

ALTER TABLE academia_llicons
    DROP COLUMN IF EXISTS checklist;
