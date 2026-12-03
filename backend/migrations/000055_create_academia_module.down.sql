-- 000055_create_academia_module.down.sql

DROP TABLE IF EXISTS academia_progres_videos;
DROP TABLE IF EXISTS academia_visites_llico;
DROP TABLE IF EXISTS academia_videos;
DROP TABLE IF EXISTS academia_llicons;
DROP TABLE IF EXISTS academia_categories;

ALTER TABLE usuaris
    DROP COLUMN IF EXISTS es_editor_academia;
