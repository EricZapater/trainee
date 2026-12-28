DROP INDEX IF EXISTS idx_fin_compres_camp;
DROP INDEX IF EXISTS idx_fin_factures_venda_camp;

ALTER TABLE fin_compres DROP COLUMN IF EXISTS training_camp_id;
ALTER TABLE fin_factures_venda DROP COLUMN IF EXISTS training_camp_id;

DROP TABLE IF EXISTS club_training_camp_fotos;
DROP TABLE IF EXISTS club_training_camp_inscripcions;
DROP TABLE IF EXISTS club_training_camp_entrenadors;
DROP TABLE IF EXISTS club_training_camp_nivells;
DROP TABLE IF EXISTS club_training_camps;
