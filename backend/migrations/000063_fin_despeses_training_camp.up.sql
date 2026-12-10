ALTER TABLE fin_despeses
    ADD COLUMN IF NOT EXISTS training_camp_id UUID REFERENCES club_training_camps(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_fin_despeses_camp ON fin_despeses (training_camp_id) WHERE training_camp_id IS NOT NULL;

-- Backfill factures de venda i compres existents vinculades a l'article d'un Training Camp
UPDATE fin_factures_venda fv
SET training_camp_id = tc.id
FROM club_training_camps tc
WHERE fv.training_camp_id IS NULL
  AND tc.article_id IS NOT NULL
  AND fv.article_id = tc.article_id;

UPDATE fin_compres c
SET training_camp_id = tc.id
FROM club_training_camps tc
WHERE c.training_camp_id IS NULL
  AND tc.article_id IS NOT NULL
  AND c.article_id = tc.article_id;
