-- 000050_coach_settlements_and_liquidada.down.sql
ALTER TABLE fin_compres
    DROP COLUMN IF EXISTS liquidacio_id,
    DROP COLUMN IF EXISTS liquidada;

ALTER TABLE fin_factures_venda
    DROP COLUMN IF EXISTS liquidada_at,
    DROP COLUMN IF EXISTS liquidacio_id,
    DROP COLUMN IF EXISTS liquidada;

DROP TABLE IF EXISTS fin_liquidacions_entrenador;
