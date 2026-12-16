#!/bin/sh
# Restores a backup made by scripts/backup-db.sh into an EMPTY database.
#
#   scripts/restore-db.sh <file.dump>
#
# The database is DATABASE_URL, or the PG* variables of libpq (PGHOST, PGUSER, PGPASSWORD,
# PGDATABASE).
#
# It never overwrites anything: a database that already has tables is refused. To go back to a
# backup, restore it into a new, empty database and point the app at that one (README, "Kopie
# zapasowe"). Everything is restored in one transaction, so a failure leaves the database empty.
set -eu

fail() {
  echo "restore: $*" >&2
  exit 1
}

file=${1:-}
[ -n "$file" ] || {
  echo "usage: $0 <file.dump>" >&2
  exit 2
}
[ -f "$file" ] || fail "$file is not a file"

database=${DATABASE_URL:-${PGDATABASE:-}}
[ -n "$database" ] || fail "set DATABASE_URL, or PGHOST, PGUSER, PGPASSWORD and PGDATABASE"
command -v pg_restore >/dev/null 2>&1 || fail "pg_restore is not on PATH (enter the dev shell: nix develop)"

tables=$(psql --dbname="$database" -X -At -v ON_ERROR_STOP=1 -c "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r', 'p') and n.nspname <> 'information_schema' and n.nspname !~ '^pg_'")
[ "$tables" = "0" ] || fail "the database already has $tables tables; a backup is restored only into an empty database"

pg_restore --dbname="$database" --no-owner --no-privileges --exit-on-error --single-transaction "$file"
echo "restore: $file is back in the database"
