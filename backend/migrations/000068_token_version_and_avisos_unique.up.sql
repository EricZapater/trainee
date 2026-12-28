ALTER TABLE usuaris
    ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 1;

-- Deduplicate any existing duplicate billing notice rows before adding partial unique indexes
DELETE FROM fin_avisos_cobrament_log a
USING fin_avisos_cobrament_log b
WHERE a.ctid > b.ctid
  AND a.tipus = b.tipus
  AND a.any_mes = b.any_mes
  AND (
    (a.factura_id IS NOT NULL AND a.factura_id = b.factura_id)
    OR (a.factura_id IS NULL AND b.factura_id IS NULL AND a.destinatari_email = b.destinatari_email)
  );

CREATE UNIQUE INDEX IF NOT EXISTS uq_fin_avisos_log_factura
    ON fin_avisos_cobrament_log(tipus, any_mes, factura_id)
    WHERE factura_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_fin_avisos_log_email_no_factura
    ON fin_avisos_cobrament_log(tipus, any_mes, destinatari_email)
    WHERE factura_id IS NULL;
