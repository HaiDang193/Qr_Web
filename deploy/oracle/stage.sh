#!/usr/bin/env bash
# Start a private, synthetic-data installation on the dedicated VM.
set -euo pipefail
umask 077
fail() { echo "$*" >&2; exit 1; }
[[ $EUID == 0 ]] || fail "Run with sudo."
repo=$(cd "$(dirname "$0")/../.." && pwd -P)
[[ $repo == /opt/qrcare-private ]] || fail "Use the dedicated checkout at /opt/qrcare-private."
cd "$repo"
project=qrcare-oci-private
state=/etc/qrcare-private
mode=${1:-start}
case "$mode" in start|backup|status) ;; *) fail "Usage: stage.sh [start|backup|status]";; esac
# A systemd job will execute this checkout as root.
unsafe=$(find "$repo" -xdev ! -type l \( ! -user root -o -perm /022 \) -print -quit)
[[ -z $unsafe ]] || fail "Use a root-owned checkout with no group/other write permission."
unset DOCKER_CONTEXT APP_PORT POSTGRES_PASSWORD COMPOSE_FILE COMPOSE_PROFILES
export DOCKER_HOST=unix:///var/run/docker.sock COMPOSE_PROJECT_NAME="$project"
engine=$(docker version --format '{{.Server.Version}}')
[[ ${engine%%.*} =~ ^[0-9]+$ && ${engine%%.*} -ge 28 ]] || fail "Docker Engine 28 or newer is required for loopback port isolation."
exec 9>"/run/lock/$project.lock"
flock -w 120 9 || fail "Another private-stage operation is running."
compose() {
  docker compose -p "$project" --env-file "$state/stage.env" \
    -f deploy/compose.yml -f deploy/oracle/compose.private.yml "$@"
}
health() {
  compose ps
  curl --noproxy '*' --fail --silent --show-error --retry 8 --retry-connrefused \
    --cacert "$state/tls/localhost.crt" https://localhost:8443/api/health
  echo
}

if [[ $mode != start ]]; then
  [[ -f $state/schema-ready && -L deploy/production.env && $(readlink deploy/production.env) == "$state/stage.env" ]] || fail "Private stage has not been initialized."
  if [[ $mode == status ]]; then health; exit; fi
  # Keep completed snapshots until the owner selects a retention policy.
  export BACKUP_DIR=/var/backups/qrcare-oci-private KEEP_DAYS=all
  bash deploy/backup.sh
  exit
fi

if [[ -e deploy/production.env || -L deploy/production.env ]]; then
  [[ -L deploy/production.env && $(readlink deploy/production.env) == "$state/stage.env" ]] || fail "A deployment environment already exists in this checkout."
fi
install -d -m 0700 "$state" "$state/tls"
if [[ ! -f $state/stage.env ]]; then
  existing=$(docker volume ls --format '{{.Name}}')
  if grep -Fxq -e "${project}_db" -e "${project}_storage" <<< "$existing"; then
    fail "Private volumes already exist. Recover their original environment before starting."
  fi
  # Rename only after every secret has been generated successfully.
  db_password=$(openssl rand -hex 32)
  jwt_secret=$(openssl rand -hex 48)
  otp_secret=$(openssl rand -hex 48)
  temp_env=$(mktemp "$state/.stage.env.XXXXXX")
  cat > "$temp_env" <<EOF
NODE_ENV=production
APP_PORT=4801
APP_ORIGIN=https://localhost:8443
PUBLIC_QR_BASE_URL=https://localhost:8443
TRUST_PROXY=1
COOKIE_SECURE=true
EMAIL_PROVIDER=disabled
SMS_PROVIDER=disabled
MIGRATE_ON_START=false
POSTGRES_PASSWORD=$db_password
JWT_ACCESS_SECRET=$jwt_secret
OTP_SECRET=$otp_secret
EOF
  mv -T "$temp_env" "$state/stage.env"
  unset db_password jwt_secret otp_secret
fi
[[ -L deploy/production.env ]] || ln -s "$state/stage.env" deploy/production.env

if [[ ! -e $state/tls/localhost.key && ! -e $state/tls/localhost.crt ]]; then
  openssl req -x509 -newkey rsa:3072 -sha256 -nodes -days 365 \
    -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' \
    -addext 'basicConstraints=critical,CA:FALSE' -addext 'extendedKeyUsage=serverAuth' \
    -keyout "$state/tls/localhost.key" -out "$state/tls/localhost.crt"
fi
openssl x509 -checkend 3600 -noout -in "$state/tls/localhost.crt" || fail "Review the private preview certificate before starting."
[[ -s $state/tls/localhost.key ]] || fail "Private preview TLS key missing."
compose config --quiet
if [[ -f $state/schema-ready ]]; then
  docker volume inspect "${project}_db" "${project}_storage" >/dev/null || fail "A previously initialized volume is missing."
fi
compose build app
compose up -d --wait --wait-timeout 150 db
if [[ ! -f $state/schema-ready ]]; then
  # This project owns a new local database; an existing application DB requires a separate decision.
  table_count=$(compose exec -T db psql -U qrcare -d qrcare -Atc \
    "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema')")
  [[ $table_count == 0 ]] || fail "Tables already exist. Inspect the schema before applying any migration."
  compose run --rm --no-deps -T app node dist/scripts/migrate.js
  touch "$state/schema-ready"
fi
compose up -d --wait --wait-timeout 180
health
systemctl link "$repo/deploy/oracle/qrcare-private-backup.service" "$repo/deploy/oracle/qrcare-private-backup.timer"
systemctl daemon-reload
systemctl enable --now qrcare-private-backup.timer
