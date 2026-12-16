#!/usr/bin/env bash
# Local PostgreSQL for development, without Docker: one cluster in .data/postgres that listens on
# 127.0.0.1 only. Anybody who can open a connection from this machine is let in without a
# password (trust), which is fine for a database that holds development data and is not reachable
# from the network. Never use this for anything else.
#
#   pnpm db:up      create the cluster on first use, start it, create the database
#   pnpm db:down    stop it
#   pnpm db:reset   delete everything and start again
#   pnpm db:psql    open a prompt
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA="$ROOT/.data/postgres"
LOG="$ROOT/.data/postgres.log"
PORT="${BASELINE_DB_PORT:-5433}"
DATABASE="baseline"
ROLE="baseline"

need() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "$1 is not on PATH. Enter the dev shell first: nix develop (or: direnv allow)." >&2
    exit 1
  }
}

running() { pg_ctl -D "$DATA" status >/dev/null 2>&1; }

up() {
  need initdb
  need pg_ctl
  if [ ! -f "$DATA/PG_VERSION" ]; then
    mkdir -p "$DATA"
    initdb -D "$DATA" -U "$ROLE" --auth=trust --encoding=UTF8 --locale=C >/dev/null
    echo "created a new cluster in .data/postgres"
  fi
  if running; then
    echo "postgres is already running on 127.0.0.1:$PORT"
  else
    # No unix socket: its path would have to be short, and the port on localhost is enough.
    pg_ctl -D "$DATA" -l "$LOG" -w -o "-c listen_addresses=127.0.0.1 -c port=$PORT -c unix_socket_directories=''" start >/dev/null
    echo "postgres is up on 127.0.0.1:$PORT (log: .data/postgres.log)"
  fi
  if ! psql -h 127.0.0.1 -p "$PORT" -U "$ROLE" -d postgres -Atc "select 1 from pg_database where datname = '$DATABASE'" | grep -q 1; then
    createdb -h 127.0.0.1 -p "$PORT" -U "$ROLE" "$DATABASE"
    echo "created database $DATABASE"
  fi
  echo "DATABASE_URL=postgres://$ROLE@127.0.0.1:$PORT/$DATABASE"
}

down() {
  need pg_ctl
  if running; then
    pg_ctl -D "$DATA" -m fast -w stop >/dev/null
    echo "postgres stopped"
  else
    echo "postgres is not running"
  fi
}

case "${1:-}" in
  up) up ;;
  down) down ;;
  reset)
    down
    rm -rf "$DATA" "$LOG"
    up
    ;;
  psql)
    need psql
    exec psql -h 127.0.0.1 -p "$PORT" -U "$ROLE" "$DATABASE"
    ;;
  status)
    need pg_ctl
    pg_ctl -D "$DATA" status
    ;;
  *)
    echo "usage: $0 up | down | reset | psql | status" >&2
    exit 2
    ;;
esac
