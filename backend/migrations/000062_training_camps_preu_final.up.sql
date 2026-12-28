ALTER TABLE club_training_camps
    ADD COLUMN IF NOT EXISTS preu_final NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS iva_percentatge NUMERIC(5,2) NOT NULL DEFAULT 21.00;

UPDATE club_training_camps c
SET iva_percentatge = COALESCE((SELECT a.iva_percentatge FROM fin_articles a WHERE a.id = c.article_id), 21.00),
    preu_final = CASE
        WHEN c.article_id IS NOT NULL AND COALESCE((SELECT a.preu_final FROM fin_articles a WHERE a.id = c.article_id), 0) > 0
            THEN (SELECT a.preu_final FROM fin_articles a WHERE a.id = c.article_id)
        WHEN c.preu_base > 0
            THEN ROUND((c.preu_base * (1.0 + COALESCE((SELECT a.iva_percentatge FROM fin_articles a WHERE a.id = c.article_id), 21.00) / 100.0))::numeric, 2)
        ELSE 0.00
    END
WHERE c.preu_final = 0;
