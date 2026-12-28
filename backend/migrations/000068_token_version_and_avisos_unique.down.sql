DROP INDEX IF EXISTS uq_fin_avisos_log_email_no_factura;
DROP INDEX IF EXISTS uq_fin_avisos_log_factura;

ALTER TABLE usuaris
    DROP COLUMN IF EXISTS token_version;
