#!/usr/bin/env bash
# Puts the last commit of this branch on a plain server (no Coolify) and starts it there, with HTTPS.
#
#   scripts/deploy.sh root@203.0.113.10 baseline.example.com
#
# The server needs Docker with the compose plugin, ports 80 and 443 open to the world, and the
# domain must already point at it. Changes that are not committed are not sent, and neither is .env.
#
# On the server everything is in /opt/baseline:
#   .env    the secrets, made by the first deployment and never changed by the next ones. Optional
#           settings (ANTHROPIC_API_KEY, PUSH_*, OPENFOODFACTS_CONTACT) are added here by hand.
#   app/    the code, replaced each time. Every `docker compose` command from README works here.
set -euo pipefail

[ $# -eq 2 ] || { echo "usage: $0 user@server domain" >&2; exit 2; }
SERVER="$1"
DOMAIN="$2"
# The domain is put into a command and a file on the server.
[[ "$DOMAIN" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]] || { echo "Not a domain: $DOMAIN" >&2; exit 2; }

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
echo "sending $(git log -1 --format='%h %s')"

ssh "$SERVER" 'rm -rf /opt/baseline/next && mkdir -p /opt/baseline/next'
git archive HEAD | ssh "$SERVER" 'tar -x -C /opt/baseline/next'

ssh "$SERVER" "DOMAIN='$DOMAIN' bash -s" <<'REMOTE'
set -euo pipefail
cd /opt/baseline

if [ ! -f .env ]; then
  # Hex: the password becomes part of an address, where / or + would break it.
  (umask 077 && cat >.env <<ENV
COMPOSE_FILE=compose.yaml:compose.server.yaml
POSTGRES_PASSWORD=$(openssl rand -hex 24)
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BASELINE_DOMAIN=$DOMAIN
PUBLIC_URL=https://$DOMAIN
ENV
  )
  echo "made the secrets of this installation: /opt/baseline/.env"
fi
sed -i -e "s|^BASELINE_DOMAIN=.*|BASELINE_DOMAIN=$DOMAIN|" -e "s|^PUBLIC_URL=.*|PUBLIC_URL=https://$DOMAIN|" .env
ln -s ../.env next/.env

# The new version may change the database, so first a backup of what is there. No backup, no update.
if [ -d app ] && [ -n "$(cd app && docker compose ps --status running --quiet backup)" ]; then
  (cd app && docker compose exec -T backup backup-db.sh </dev/null)
fi

# Built before anything is stopped: a build that fails leaves the old version running.
(cd next && docker compose build </dev/null)
rm -rf previous
[ ! -d app ] || mv app previous
mv next app
cd app
docker compose up --detach --wait </dev/null
# Caddy reads its file only when it starts.
docker compose restart proxy </dev/null
docker compose ps
REMOTE

for _ in $(seq 30); do
  curl --fail --silent --show-error --output /dev/null "https://$DOMAIN/api/health" 2>/dev/null && echo "Baseline is at https://$DOMAIN" && exit
  sleep 2
done
echo "The app runs, but https://$DOMAIN does not answer. See on the server: cd /opt/baseline/app && docker compose logs proxy" >&2
exit 1
