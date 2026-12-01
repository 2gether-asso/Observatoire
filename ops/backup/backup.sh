#!/bin/sh
# Sauvegarde quotidienne chiffrée (AES-256) de la base, conservée BACKUP_RETENTION_DAYS jours.
#
# Restaurer une sauvegarde :
#   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE \
#     -in backups/observatoire-AAAAMMJJ-HHMMSS.dump.enc -out /tmp/restore.dump
#   pg_restore --clean --if-exists -d "$DATABASE_URL" /tmp/restore.dump && rm /tmp/restore.dump
set -eu
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE manquant}"
RETENTION="${BACKUP_RETENTION_DAYS:-30}"
INTERVAL="${BACKUP_INTERVAL_SECONDS:-86400}"

while true; do
  TS=$(date +%Y%m%d-%H%M%S)
  OUT="/backups/observatoire-$TS.dump.enc"
  TMP=$(mktemp)
  if pg_dump -Fc -f "$TMP" \
     && openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -in "$TMP" -out "$OUT.part" \
     && mv "$OUT.part" "$OUT"; then
    echo "[backup] $OUT"
  else
    echo "[backup] ÉCHEC de la sauvegarde $TS" >&2
    rm -f "$OUT.part"
  fi
  rm -f "$TMP"
  find /backups -name 'observatoire-*.dump.enc' -mtime +"$RETENTION" -delete
  sleep "$INTERVAL"
done
