#!/usr/bin/env bash
set -euo pipefail
umask 077

# Decrypts, verifies, and optionally restores a TrainEE PostgreSQL backup from R2 or local disk.
#
# Usage:
#   Verify only (safe, non-destructive):
#     ./scripts/restore_postgres_r2.sh s3://<bucket>/backups/production/daily/trainee-production-....dump.age --verify-only
#     ./scripts/restore_postgres_r2.sh /path/to/backup.dump.enc --verify-only
#
#   Restore into a target database (destructive for existing tables in target DB):
#     ./scripts/restore_postgres_r2.sh <source> --target-db trainee_restore_test --i-know-what-i-am-doing

usage() {
  echo "Usage: $0 <s3://...|local-file> (--verify-only | --target-db <db> --i-know-what-i-am-doing)" >&2
  exit 2
}

if [[ $# -lt 2 ]]; then
  usage
fi

SOURCE="$1"
shift

VERIFY_ONLY=false
TARGET_DB=""
CONFIRMED=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --verify-only)
      VERIFY_ONLY=true
      shift
      ;;
    --target-db)
      TARGET_DB="${2:-}"
      shift 2
      ;;
    --i-know-what-i-am-doing)
      CONFIRMED=true
      shift
      ;;
    *)
      usage
      ;;
  esac
done

if [[ "$VERIFY_ONLY" != "true" && ( -z "$TARGET_DB" || "$CONFIRMED" != "true" ) ]]; then
  echo "ERROR: Pass --verify-only or both --target-db <db> and --i-know-what-i-am-doing." >&2
  exit 2
fi

ENV_FILE="${BACKUP_ENV_FILE:-/etc/trainee-backup.env}"
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  source "$ENV_FILE"
fi

TMPDIR_RESTORE="$(mktemp -d)"
cleanup() {
  rm -rf "$TMPDIR_RESTORE"
}
trap cleanup EXIT

if [[ "$SOURCE" == s3://* ]]; then
  : "${R2_ENDPOINT:?Missing R2_ENDPOINT}"
  command -v aws >/dev/null 2>&1 || { echo "ERROR: aws CLI not found." >&2; exit 1; }
  ENC_NAME="$(basename "$SOURCE")"
  ENC_FILE="${TMPDIR_RESTORE}/${ENC_NAME}"
  echo "[$(date -u +%FT%TZ)] Downloading ${SOURCE}..."
  aws s3 cp "$SOURCE" "$ENC_FILE" --endpoint-url "$R2_ENDPOINT" --only-show-errors
  if aws s3 cp "${SOURCE}.sha256" "${ENC_FILE}.sha256" --endpoint-url "$R2_ENDPOINT" --only-show-errors 2>/dev/null; then
    echo "[$(date -u +%FT%TZ)] Verifying SHA-256 checksum..."
    (cd "$TMPDIR_RESTORE" && sha256sum -c "${ENC_NAME}.sha256")
  fi
else
  ENC_FILE="$SOURCE"
  ENC_NAME="$(basename "$SOURCE")"
  if [[ -f "${SOURCE}.sha256" ]]; then
    echo "[$(date -u +%FT%TZ)] Verifying local SHA-256 checksum..."
    (cd "$(dirname "$SOURCE")" && sha256sum -c "${ENC_NAME}.sha256")
  fi
fi

RAW_DUMP="${TMPDIR_RESTORE}/restored.dump"
if [[ "$ENC_NAME" == *.age ]]; then
  : "${BACKUP_AGE_IDENTITY:?Missing BACKUP_AGE_IDENTITY (path to age private key)}"
  command -v age >/dev/null 2>&1 || { echo "ERROR: age not found." >&2; exit 1; }
  echo "[$(date -u +%FT%TZ)] Decrypting with age..."
  age -d -i "$BACKUP_AGE_IDENTITY" -o "$RAW_DUMP" "$ENC_FILE"
elif [[ "$ENC_NAME" == *.enc ]]; then
  : "${BACKUP_ENCRYPTION_KEY:?Missing BACKUP_ENCRYPTION_KEY}"
  command -v openssl >/dev/null 2>&1 || { echo "ERROR: openssl not found." >&2; exit 1; }
  echo "[$(date -u +%FT%TZ)] Decrypting with OpenSSL AES-256-CBC..."
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_ENCRYPTION_KEY -in "$ENC_FILE" -out "$RAW_DUMP"
else
  echo "ERROR: Unsupported archive extension for ${ENC_NAME} (expected .age or .enc)." >&2
  exit 1
fi

echo "[$(date -u +%FT%TZ)] Listing archive contents via pg_restore --list..."
if [[ -n "${PG_CONTAINER:-}" ]]; then
  docker exec -i "$PG_CONTAINER" pg_restore --list < "$RAW_DUMP" | head -n 40
else
  pg_restore --list "$RAW_DUMP" | head -n 40
fi

if [[ "$VERIFY_ONLY" == "true" ]]; then
  echo "[$(date -u +%FT%TZ)] Verification PASSED (no database modified)."
  exit 0
fi

echo "[$(date -u +%FT%TZ)] Restoring into database '${TARGET_DB}'..."
if [[ -n "${PG_CONTAINER:-}" ]]; then
  : "${PGUSER:?Missing PGUSER for PG_CONTAINER mode}"
  docker exec -i "$PG_CONTAINER" pg_restore -U "$PGUSER" -d "$TARGET_DB" --clean --if-exists --no-owner --no-privileges < "$RAW_DUMP"
else
  : "${PGUSER:?Missing PGUSER}"
  pg_restore -U "$PGUSER" -d "$TARGET_DB" --clean --if-exists --no-owner --no-privileges "$RAW_DUMP"
fi

echo "[$(date -u +%FT%TZ)] Restore completed successfully into '${TARGET_DB}'."
