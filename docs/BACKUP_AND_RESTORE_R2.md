# Backups xifrats de PostgreSQL cap a Cloudflare R2

Aquesta guia activa els scripts versionats [backup_postgres_r2.sh](file:///Users/eric.zapater/Developer/trainee/scripts/backup_postgres_r2.sh) i [restore_postgres_r2.sh](file:///Users/eric.zapater/Developer/trainee/scripts/restore_postgres_r2.sh) al VPS.

---

## 1. Generar clau de xifrat (opció recomanada: `age`)

Al teu ordinador personal (o gestor de contrasenyes):
```bash
age-keygen -o trainee-backup.key
```
* **Clau pública** (`age1...`) → va al VPS (`BACKUP_AGE_RECIPIENT`). El VPS pot **xifrar** però no desxifrar backups antics.
* **Clau privada** (`trainee-backup.key`) → desa-la **fora del VPS** (gestor de contrasenyes / còpia offline). Només la necessites per restaurar.

*(Alternativa si no vols instal·lar `age`: fes servir `BACKUP_ENCRYPTION_KEY="$(openssl rand -hex 32)"` i el script utilitzarà OpenSSL AES-256-CBC PBKDF2 600k iteracions.)*

---

## 2. Crear el fitxer de configuració `/etc/trainee-backup.env` al VPS

```bash
sudo install -m 600 /dev/null /etc/trainee-backup.env
sudo tee /etc/trainee-backup.env >/dev/null <<'EOF'
BACKUP_ENV=production
R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
R2_BUCKET=<NOM_BUCKET_PRIVAT_BACKUPS>
AWS_ACCESS_KEY_ID=<R2_ACCESS_KEY_ID>
AWS_SECRET_ACCESS_KEY=<R2_SECRET_ACCESS_KEY>

# Opció recomanada (age)
BACKUP_AGE_RECIPIENT=age1...

# Mode contenidor Docker
PG_CONTAINER=<nom-contenidor-postgres>
PGUSER=<usuari-postgres>
PGDATABASE=<nom-base-dades>

# Retenció
BACKUP_PREFIX=backups
RETENTION_DAILY_DAYS=14
RETENTION_WEEKLY_DAYS=60
EOF
```

*Recomanació:* crea un **token R2 separat** amb permisos restringits exclusivament al bucket privat de backups (sense compartir les credencials d'uploads de l'Acadèmia).

---

## 3. Programar execució diària (Cron o systemd timer)

### Cron (`03:30 Europe/Madrid`)
```bash
sudo tee /etc/cron.d/trainee-backup >/dev/null <<'EOF'
CRON_TZ=Europe/Madrid
30 3 * * * root /opt/apps/trainee/scripts/backup_postgres_r2.sh >> /var/log/trainee-backup.log 2>&1
EOF
```

### Prova manual immediata
```bash
sudo /opt/apps/trainee/scripts/backup_postgres_r2.sh
```

---

## 4. Simulacre mensual de verificació i restauració

### Verificar integritat sense tocar cap base de dades
```bash
BACKUP_AGE_IDENTITY=/ruta/segura/trainee-backup.key \
  ./scripts/restore_postgres_r2.sh \
  s3://<NOM_BUCKET_PRIVAT_BACKUPS>/backups/production/daily/<FITXER>.dump.age \
  --verify-only
```

### Restaurar en una base de dades de proves
```bash
BACKUP_AGE_IDENTITY=/ruta/segura/trainee-backup.key \
  ./scripts/restore_postgres_r2.sh \
  s3://<NOM_BUCKET_PRIVAT_BACKUPS>/backups/production/daily/<FITXER>.dump.age \
  --target-db trainee_restore_test \
  --i-know-what-i-am-doing
```
