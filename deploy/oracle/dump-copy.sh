#!/bin/sh
# Runs only on a disposable PostgreSQL 17 copy held entirely in tmpfs.
# Input: compressed cold cluster archive. Output: verified PostgreSQL custom dump.
set -eu
umask 077
for dir in /tmp /var/lib/postgresql/data /var/run/postgresql; do
  awk -v target="$(readlink -f "$dir")" '$2 == target && $3 == "tmpfs" { found=1 } END { exit !found }' /proc/mounts || { echo "Missing scratch tmpfs at $dir" >&2; exit 1; }
done
test ! -e "$PGDATA/PG_VERSION"
tar -xzf - -C /var/lib/postgresql
test "$(cat "$PGDATA/PG_VERSION")" = 17
docker-entrypoint.sh postgres -c listen_addresses= -c unix_socket_directories=/tmp > /tmp/db.log 2>&1 &
server=$!
trap 'kill -TERM "$server" 2>/dev/null || true; wait "$server" || true' EXIT
attempt=0
until pg_isready -q -h /tmp -U qrcare -d qrcare; do
  kill -0 "$server" 2>/dev/null || exit 1
  attempt=$((attempt + 1))
  test "$attempt" -lt 60 || exit 1
  sleep 1
done
pg_dump -h /tmp -U qrcare -d qrcare --format=custom --file=/tmp/qrcare.dump
pg_restore --file=/dev/null /tmp/qrcare.dump
cat /tmp/qrcare.dump
