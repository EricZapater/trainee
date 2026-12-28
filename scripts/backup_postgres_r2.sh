#!/usr/bin/env bash
set -euo pipefail
umask 077

# Encrypted PostgreSQL backup to a private Cloudflare R2 bucket.
# See docs/BACKUP_AND_RESTORE_R2.md for setup and scheduling.
#
# Required env vars:
#   BACKUP_ENV            Environment label (e.g. pre, production)
#   R2_ENDPOINT           https://<account_id>.r2.cloudflarestorage.com
#   R2_BUCKET             Private R2 bucket name
#   AWS_ACCESS_KEY_ID     R2 Access Key ID (scoped to the backup bucket)
#   AWS_SECRET_ACCESS_KEY R2 Secret Access Key
#
# Encryption (at least ONE required — script fails closed if missing):
#   BACKUP_AGE_RECIPIENT  age public key (age1...) — recommended
#   BACKUP_ENCRYPTION_KEY Strong passphrase for OpenSSL AES-256-CBC PBKDF2
#
# Database source (either container mode or direct libpq mode):
#   PG_CONTAINER          Docker container name running Postgres (uses docker exec)
#   PGUSER / PGDATABASE   Database user and name (required for container mode)
#   DATABASE_URL          Full PostgreSQL URL (direct pg_dump mode)
#
# Optional:
#   BACKUP_PREFIX         Object prefix (default: backups)
#   RETENTION_DAILY_DAYS  Days to keep daily dumps (default: 14)
#   RETENTION_WEEKLY_DAYS Days to keep weekly dumps (default: 60)

ENV_FILE="${BACKUP_ENV_FILE:-/etc/trainee-backup.env}"
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  source "$ENV_FILE"
fi

BACKUP_ENV="${BACKUP_ENV:-production}"
BACKUP_PREFIX="${BACKUP_PREFIX:-backups}"
RETENTION_DAILY_DAYS="${RETENTION_DAILY_DAYS:-14}"
RETENTION_WEEKLY_DAYS="${RETENTION_WEEKLY_DAYS:-60}"

: "${R2_ENDPOINT:?Missing R2_ENDPOINT}"
: "${R2_BUCKET:?Missing R2_BUCKET}"
: "${AWS_ACCESS_KEY_ID:?Missing AWS_ACCESS_KEY_ID}"
: "${AWS_SECRET_ACCESS_KEY:?Missing AWS_SECRET_ACCESS_KEY}"

if [[ -z "${BACKUP_AGE_RECIPIENT:-}" && -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "ERROR: Set BACKUP_AGE_RECIPIENT or BACKUP_ENCRYPTION_KEY (refusing unencrypted upload)." >&2
  exit 1
fi

command -v aws >/dev/null 2>&1 || { echo "ERROR: aws CLI not found." >&2; exit 1; }

TMPDIR_BACKUP="$(mktemp -d)"
cleanup() {
  rm -rf "$TMPDIR_BACKUP"
}
trap cleanup EXIT

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASE_NAME="trainee-${BACKUP_ENV}-${STAMP}.dump"
RAW_DUMP="${TMPDIR_BACKUP}/${BASE_NAME}"

echo "[$(date -u +%FT%TZ)] Dumping PostgreSQL for env=${BACKUP_ENV}..."
if [[ -n "${PG_CONTAINER:-}" ]]; then
  : "${PGUSER:?Missing PGUSER for PG_CONTAINER mode}"
  : "${PGDATABASE:?Missing PGDATABASE for PG_CONTAINER mode}"
  docker exec "$PG_CONTAINER" pg_dump -U "$PGUSER" -d "$PGDATABASE" -Fc --no-owner --no-privileges > "$RAW_DUMP"
elif [[ -n "${DATABASE_URL:-}" ]]; then
  pg_dump "$DATABASE_URL" -Fc --no-owner --no-privileges > "$RAW_DUMP"
else
  : "${PGUSER:?Missing PGUSER or DATABASE_URL/PG_CONTAINER}"
  : "${PGDATABASE:?Missing PGDATABASE or DATABASE_URL/PG_CONTAINER}"
  pg_dump -Fc --no-owner --no-privileges > "$RAW_DUMP"
fi

if [[ ! -s "$RAW_DUMP" ]]; then
  echo "ERROR: Generated dump file is empty." >&2
  exit 1
fi

if [[ -n "${BACKUP_AGE_RECIPIENT:-}" ]]; then
  command -v age >/dev/null 2>&1 || { echo "ERROR: age not found." >&2; exit 1; }
  ENC_NAME="${BASE_NAME}.age"
  ENC_FILE="${TMPDIR_BACKUP}/${ENC_NAME}"
  echo "[$(date -u +%FT%TZ)] Encrypting with age..."
  age -r "$BACKUP_AGE_RECIPIENT" -o "$ENC_FILE" "$RAW_DUMP"
else
  command -v openssl >/dev/null 2>&1 || { echo "ERROR: openssl not found." >&2; exit 1; }
  ENC_NAME="${BASE_NAME}.enc"
  ENC_FILE="${TMPDIR_BACKUP}/${ENC_NAME}"
  echo "[$(date -u +%FT%TZ)] Encrypting with OpenSSL AES-256-CBC (PBKDF2 600k)..."
  openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_ENCRYPTION_KEY -in "$RAW_DUMP" -out "$ENC_FILE"
fi

rm -f "$RAW_DUMP"

SHA_FILE="${ENC_FILE}.sha256"
(cd "$TMPDIR_BACKUP" && sha256sum "$ENC_NAME" > "${ENC_NAME}.sha256")

DAILY_PATH="s3://${R2_BUCKET}/${BACKUP_PREFIX}/${BACKUP_ENV}/daily"
echo "[$(date -u +%FT%TZ)] Uploading ${ENC_NAME} to ${DAILY_PATH}/..."
aws s3 cp "$ENC_FILE" "${DAILY_PATH}/${ENC_NAME}" --endpoint-url "$R2_ENDPOINT" --only-show-errors
aws s3 cp "$SHA_FILE" "${DAILY_PATH}/${ENC_NAME}.sha256" --endpoint-url "$R2_ENDPOINT" --only-show-errors

# Keep weekly snapshot on Sundays (day 7)
if [[ "$(date -u +%u)" == "7" ]]; then
  WEEKLY_PATH="s3://${R2_BUCKET}/${BACKUP_PREFIX}/${BACKUP_ENV}/weekly"
  echo "[$(date -u +%FT%TZ)] Copying weekly snapshot to ${WEEKLY_PATH}/..."
  aws s3 cp "${DAILY_PATH}/${ENC_NAME}" "${WEEKLY_PATH}/${ENC_NAME}" --endpoint-url "$R2_ENDPOINT" --only-show-errors
  aws s3 cp "${DAILY_PATH}/${ENC_NAME}.sha256" "${WEEKLY_PATH}/${ENC_NAME}.sha256" --endpoint-url "$R2_ENDPOINT" --only-show-errors
fi

prune_prefix() {
  local prefix="$1"
  local days="$2"
  local cutoff
  cutoff="$(date -u -d "${days} days ago" +%Y-%m-%d 2>/dev/null || date -u -v-"${days}"d +%Y-%m-%d)"
  aws s3 ls "s3://${R2_BUCKET}/${prefix}/" --endpoint-url "$R2_ENDPOINT" | while read -r fdate _ftime _fsize fname; do
    [[ -z "${fname:-}" ]] && continue
    if [[ "$fdate" < "$cutoff" ]]; then
      echo "[$(date -u +%FT%TZ)] Pruning expired backup ${prefix}/${fname} (${fdate} < ${cutoff})"
      aws s3 rm "s3://${R2_BUCKET}/${prefix}/${fname}" --endpoint-url "$R2_ENDPOINT" --only-show-errors
    fi
  done
}

prune_prefix "${BACKUP_PREFIX}/${BACKUP_ENV}/daily" "$RETENTION_DAILY_DAYS"
prune_prefix "${BACKUP_PREFIX}/${BACKUP_ENV}/weekly" "$RETENTION_WEEKLY_DAYS"

echo "[$(date -u +%FT%TZ)] Backup completed successfully: ${ENC_NAME}"
