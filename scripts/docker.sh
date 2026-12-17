#!/usr/bin/env bash
# The whole app in Docker on this machine: the same images and the same compose.yaml as on the
# server, at http://localhost:8080. Its database is a Docker volume, separate from the one of
# `pnpm db:up`.
#
#   pnpm docker:up            build the images, start everything, wait until it answers
#   pnpm docker:user          create the first account (asks for name, e-mail and password)
#   pnpm docker:down          stop the containers; the data stays on the volumes
#   scripts/docker.sh ...     anything else goes to `docker compose`: ps, logs -f app, exec ...
#   scripts/docker.sh daemon stop    stop the Docker daemon this script started
#
# When no Docker answers, a rootless daemon is started as a service of this user: no sudo, no
# change to the system, data in ~/.local/share/docker. It lives until the next logout; the
# containers come back with the next `pnpm docker:up`. On NixOS the permanent way is
#   virtualisation.docker.rootless = { enable = true; setSocketVariable = true; };
# which uses the same directory and the same socket.
#
# The password of the database and the secret of the sessions are made once and kept in
# .env.docker. Optional settings (ANTHROPIC_API_KEY, PUSH_*) are taken from .env when it exists.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SECRETS="$ROOT/.env.docker"
UNIT="docker-rootless"
export BASELINE_PORT="${BASELINE_PORT:-8080}"

command -v docker >/dev/null 2>&1 || {
  echo "docker is not on PATH. Enter the dev shell first: nix develop (or: direnv allow)." >&2
  exit 1
}

answers() { docker info >/dev/null 2>&1; }

# Prefers a Docker that is already there, whoever started it.
find_daemon() {
  answers && return
  export DOCKER_HOST="unix://${XDG_RUNTIME_DIR:?}/docker.sock"
  answers
}

start_daemon() {
  find_daemon && return
  command -v systemd-run >/dev/null 2>&1 || {
    echo "No Docker daemon answers, and starting one here needs systemd. Start Docker and try again." >&2
    exit 1
  }
  systemctl --user reset-failed "$UNIT" 2>/dev/null || true
  # Delegate: without it the memory limits of compose.yaml cannot be applied.
  # /run/wrappers/bin has newuidmap, which the rootless mode needs, on NixOS.
  systemd-run --user --quiet --unit="$UNIT" --description="Docker (rootless), started by $ROOT" \
    --property=Delegate=yes --property=KillMode=mixed --property=LimitNOFILE=infinity --property=TasksMax=infinity \
    --setenv=PATH="/run/wrappers/bin:/run/current-system/sw/bin:/usr/bin:/bin:/usr/sbin:/sbin" \
    "$(command -v dockerd-rootless || command -v dockerd-rootless.sh)"
  for _ in $(seq 60); do
    answers && echo "started a rootless Docker daemon (systemctl --user status $UNIT)" && return
    sleep 0.5
  done
  echo "The Docker daemon did not start. See: journalctl --user -u $UNIT" >&2
  exit 1
}

random_hex() { od -An -tx1 -N"$1" /dev/urandom | tr -d ' \n'; }

make_secrets() {
  [ -f "$SECRETS" ] && return
  # Hex: the password becomes part of an address, where / or + would break it.
  (umask 077 && printf 'POSTGRES_PASSWORD=%s\nBETTER_AUTH_SECRET=%s\n' "$(random_hex 24)" "$(random_hex 32)" >"$SECRETS")
  echo "made the secrets of this installation: .env.docker (not in git; the database opens only with them)"
}

compose() {
  local files=()
  [ -f "$ROOT/.env" ] && files+=(--env-file "$ROOT/.env")
  files+=(--env-file "$SECRETS")
  # The shell may carry the development values of these from .env, and the shell wins over files.
  env -u POSTGRES_PASSWORD -u BETTER_AUTH_SECRET -u DATABASE_URL PUBLIC_URL="http://localhost:$BASELINE_PORT" \
    docker compose --project-directory "$ROOT" "${files[@]}" -f "$ROOT/compose.yaml" -f "$ROOT/compose.local.yaml" "$@"
}

case "${1:-}" in
  '')
    echo "usage: $0 up | down | user | daemon stop | any docker compose command" >&2
    exit 2
    ;;
  daemon)
    [ "${2:-}" = stop ] || { echo "usage: $0 daemon stop" >&2; exit 2; }
    systemctl --user stop "$UNIT"
    ;;
  up)
    shift
    start_daemon
    make_secrets
    compose up --build --detach --wait "$@"
    echo "Baseline is at http://localhost:$BASELINE_PORT"
    ;;
  *)
    find_daemon || { echo "No Docker daemon answers. Start everything with: pnpm docker:up" >&2; exit 1; }
    make_secrets
    if [ "$1" = user ]; then
      compose exec app node_modules/.bin/tsx scripts/create-user.ts
    else
      compose "$@"
    fi
    ;;
esac
