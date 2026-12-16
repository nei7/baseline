#!/bin/sh
# Backs up the database into one file, reads that file back to make sure it can be restored, and
# deletes old backups. The file is a pg_dump "custom" archive; scripts/restore-db.sh puts it back.
#
#   scripts/backup-db.sh            one backup, now
#   scripts/backup-db.sh --watch    keep running: one backup whenever the newest one is older than
#                                   BACKUP_EVERY_HOURS (the `backup` service in compose.yaml)
#   scripts/backup-db.sh --check    succeeds only when a recent backup exists (its health check)
#
# The database is DATABASE_URL, or the PG* variables of libpq (PGHOST, PGUSER, PGPASSWORD,
# PGDATABASE), which keep the password out of the process list.
#
#   BACKUP_DIR           where the files go                    default: .data/backups
#   BACKUP_EVERY_HOURS   --watch: hours between two backups    default: 24
#   BACKUP_KEEP_DAYS     older backups are deleted             default: 30
#   BACKUP_KEEP_MIN      ...but the newest N always stay       default: 7
#
# The files stay on the machine that made them. Copy them somewhere else as well: a backup next to
# the database does not survive the loss of the disk.
#
# Plain sh on purpose: this also runs in the Alpine image of PostgreSQL, which has no bash.
set -eu

ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
BACKUP_DIR=${BACKUP_DIR:-$ROOT/.data/backups}
BACKUP_EVERY_HOURS=${BACKUP_EVERY_HOURS:-24}
BACKUP_KEEP_DAYS=${BACKUP_KEEP_DAYS:-30}
BACKUP_KEEP_MIN=${BACKUP_KEEP_MIN:-7}

log() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) backup: $*"; }
fail() {
  echo "backup: $*" >&2
  exit 1
}

# The name of a backup made that many seconds ago. The time is in the name, in UTC, so names sort
# by age and a copied file keeps its age.
name_at() { echo "baseline-$(date -u -d "@$(($(date -u +%s) - $1))" +%Y%m%dT%H%M%SZ).dump"; }

# Finished backups, oldest first.
backups() { ls -1 "$BACKUP_DIR" 2>/dev/null | grep -E '^baseline-[0-9]{8}T[0-9]{6}Z\.dump$' | sort; }

# True when there is a backup younger than that many seconds.
has_recent() {
  newest=$(backups | tail -n 1)
  [ -n "$newest" ] && ! expr "$newest" \< "$(name_at "$1")" >/dev/null
}

prune() {
  cutoff=$(name_at $((BACKUP_KEEP_DAYS * 86400)))
  # Everything but the newest BACKUP_KEEP_MIN: if backups stop being made, the last ones stay.
  backups | sort -r | tail -n +$((BACKUP_KEEP_MIN + 1)) | while IFS= read -r name; do
    if expr "$name" \< "$cutoff" >/dev/null; then
      rm -f "$BACKUP_DIR/$name"
      log "removed $name (older than $BACKUP_KEEP_DAYS days)"
    fi
  done
}

# Every step is checked by hand: this also runs as `backup || ...`, where `set -e` does not apply.
backup() {
  database=${DATABASE_URL:-${PGDATABASE:-}}
  [ -n "$database" ] || fail "set DATABASE_URL, or PGHOST, PGUSER, PGPASSWORD and PGDATABASE"
  command -v pg_dump >/dev/null 2>&1 || fail "pg_dump is not on PATH (enter the dev shell: nix develop)"

  # The file holds health data and a journal: only its owner may read it.
  umask 077
  mkdir -p "$BACKUP_DIR" || return 1
  # What an interrupted run left behind.
  rm -f "$BACKUP_DIR"/baseline-*.dump.partial

  file="$BACKUP_DIR/$(name_at 0)"
  if ! pg_dump --dbname="$database" --format=custom --no-owner --no-privileges --file="$file.partial"; then
    rm -f "$file.partial"
    return 1
  fi
  # The whole archive is read back and turned into SQL that goes nowhere. A file that cannot be
  # read is not a backup, so it does not get the name of one.
  if ! pg_restore --file=/dev/null "$file.partial"; then
    rm -f "$file.partial"
    return 1
  fi
  mv "$file.partial" "$file" || return 1
  log "saved $(basename "$file") ($(wc -c <"$file" | tr -d ' ') bytes)"
  prune
}

watch() {
  sleeper=''
  # Asked to stop: leave at once, and do not leave the sleep behind.
  trap '[ -z "$sleeper" ] || kill "$sleeper" 2>/dev/null; exit 0' TERM INT
  log "one backup every $BACKUP_EVERY_HOURS h in $BACKUP_DIR, kept for $BACKUP_KEEP_DAYS days"
  while true; do
    # Asked often, so a restart neither skips a day nor makes an extra backup.
    if ! has_recent $((BACKUP_EVERY_HOURS * 3600)); then
      backup || log "FAILED, trying again in 10 minutes"
    fi
    # The sleep runs in the background: a signal interrupts `wait`, it would not interrupt `sleep`.
    sleep 600 &
    sleeper=$!
    wait "$sleeper" || true
  done
}

check() {
  # Twice the interval and an hour: one failed attempt is not an alarm, a missed day is.
  has_recent $((BACKUP_EVERY_HOURS * 2 * 3600 + 3600)) || fail "no backup in $BACKUP_DIR from the last $((BACKUP_EVERY_HOURS * 2 + 1)) hours"
}

case "${1:-}" in
  '') backup ;;
  --watch) watch ;;
  --check) check ;;
  *)
    echo "usage: $0 [--watch | --check]" >&2
    exit 2
    ;;
esac
