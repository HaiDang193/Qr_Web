#!/usr/bin/env bash
# Nightly backup for the docker compose deployment: database dump + uploaded avatars.
# Schedule with cron, e.g.  15 2 * * *  /opt/qrcare/deploy/backup.sh >> /var/log/qrcare-backup.log 2>&1
#
# Backups contain personal data. Keep BACKUP_DIR on an encrypted disk, copy it off the server
# (see docs/operations.md), restrict access, and test a restore regularly.
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/qrcare}" # absolute path
KEEP_DAYS="${KEEP_DAYS:-14}"
[[ $KEEP_DAYS == all || $KEEP_DAYS =~ ^[0-9]+$ ]] || { echo "KEEP_DAYS must be a number or all." >&2; exit 1; }

umask 077 # backup files readable by the owner only
mkdir -p "$BACKUP_DIR"
BACKUP_DIR=$(cd "$BACKUP_DIR" && pwd -P)
exec 9>"$BACKUP_DIR/.backup.lock"
flock -n 9 || { echo "A backup is already running." >&2; exit 1; }
STAMP="$(date +%Y%m%d-%H%M%S)"
dump="$BACKUP_DIR/db-$STAMP.dump"
avatars="$BACKUP_DIR/storage-$STAMP.tar.gz"
[[ ! -e $dump && ! -e $avatars ]] || { echo "A snapshot already exists at this timestamp." >&2; exit 1; }

cd "$(dirname "$0")" # deploy/, where compose.yml and production.env live
compose() { docker compose --env-file production.env -f compose.yml "$@"; }

# Write to *.partial and rename only on success, so a failed run never leaves a file that
# looks like a valid backup.
trap 'rm -f -- "$dump.partial" "$avatars.partial"' EXIT

# Consistent logical dump in PostgreSQL's compressed custom format (restore with pg_restore).
compose exec -T db pg_dump -U qrcare -d qrcare --format=custom > "$dump.partial"
compose exec -T db pg_restore --list < "$dump.partial" > /dev/null

# Avatar files from the app's storage volume.
compose exec -T app tar -C /data -czf - storage > "$avatars.partial"
tar -tzf "$avatars.partial" > /dev/null
mv -- "$avatars.partial" "$avatars"
mv -- "$dump.partial" "$dump"

# An operator can keep all snapshots until a retention policy is agreed.
if [[ $KEEP_DAYS != all ]]; then
  find "$BACKUP_DIR" -type f \( -name 'db-*.dump' -o -name 'storage-*.tar.gz' \) -mtime +"$KEEP_DAYS" -delete
fi

echo "$(date -Is) backup ok: db-$STAMP.dump storage-$STAMP.tar.gz"
