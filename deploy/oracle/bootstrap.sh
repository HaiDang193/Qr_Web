#!/usr/bin/env bash
# Provision Docker on a dedicated Ubuntu VM. Run as root after verifying the SSH host.
set -euo pipefail
[[ $EUID == 0 ]] || { echo "Run with sudo." >&2; exit 1; }
source /etc/os-release
[[ $ID == ubuntu ]] || { echo "Ubuntu is required." >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive
if ! systemctl is-active --quiet docker && [[ -d /var/lib/docker/containers ]]; then
  existing=$(find /var/lib/docker/containers -mindepth 1 -maxdepth 1 -print -quit)
  [[ -z $existing ]] || { echo "Review existing stopped Docker workloads before starting the engine." >&2; exit 1; }
fi

if ! command -v docker >/dev/null; then
  apt-get update
  apt-get --no-remove install -y ca-certificates curl
  install -d -m 0755 /etc/apt/keyrings
  temp=$(mktemp -d)
  trap 'rm -rf -- "$temp"' EXIT
  curl --fail --silent --show-error --location https://download.docker.com/linux/ubuntu/gpg -o "$temp/docker.asc"
  cat > "$temp/docker.sources" <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: ${UBUNTU_CODENAME:-$VERSION_CODENAME}
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
  for dest in /etc/apt/keyrings/docker.asc /etc/apt/sources.list.d/docker.sources; do
    src="$temp/${dest##*/}"
    if [[ -e $dest ]]; then
      cmp -s "$src" "$dest" || { echo "Review existing Docker APT configuration at $dest." >&2; exit 1; }
    else
      install -m 0644 "$src" "$dest"
    fi
  done
  apt-get update
  apt-get --no-remove install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
docker compose version
docker buildx version
systemctl enable --now docker
docker version --format 'Docker Engine {{.Server.Version}}'
