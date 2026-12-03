#!/usr/bin/env bash
# Install a release tarball from deploy/make-release.ps1 on the Raspberry Pi.
#
#   bash install-release.sh ~/organic-farm-<commit>.tar.gz
#
# Steps: back up the database (service still running), stop the service, swap in the new
# backend/ and web/dist/ (the old ones are kept as *.prev), install requirements if they
# changed, run preflight, start, and wait for /health. If preflight or /health fails, the
# previous code is put back and started again.
#
# .env, the database, logs, .venv and secrets/ are never touched.
# Override APP_DIR or SERVICE in the environment if yours differ.
set -euo pipefail

APP_DIR="${APP_DIR:-/home/pi/erp-app}"
SERVICE="${SERVICE:-organic-farm}"
PY="$APP_DIR/.venv/bin/python"

die() { echo "ERROR: $*" >&2; exit 1; }

[ $# -eq 1 ] || die "usage: bash install-release.sh RELEASE.tar.gz"
release="$(realpath "$1")"
[ -f "$release" ] || die "release not found: $release"
[ -x "$PY" ] || die "no virtualenv at $APP_DIR/.venv (see docs/deploy/RASPBERRY_PI.md, first install)"
[ -f "$APP_DIR/.env" ] || die "no $APP_DIR/.env"

stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
tar -xzf "$release" -C "$stage"
[ -f "$stage/backend/app/main.py" ] && [ -f "$stage/web/dist/index.html" ] || die "not a release tarball: $release"
echo "Installing $(grep '^commit=' "$stage/RELEASE" 2>/dev/null || echo 'unknown commit')"

cd "$APP_DIR"

if [ -d backend ] && [ "${SKIP_BACKUP:-0}" != "1" ]; then
    echo "== Backing up the database"
    # The installed (old) code takes this backup; code from before --pre-update existed exits 2 on it.
    backup() { (cd backend && "$PY" -m scripts.db_backup "$@"); }
    if backup create --pre-update 2>/dev/null; then
        :
    elif [ $? -eq 2 ] && backup create; then
        :
    else
        die "backup failed; nothing was changed. Set SKIP_BACKUP=1 only if there is no database yet."
    fi
fi

echo "== Stopping $SERVICE"
sudo systemctl stop "$SERVICE" || true

swap_in() {
    rm -rf backend.prev web/dist.prev deploy.prev RELEASE.prev
    [ -f RELEASE ] && cp RELEASE RELEASE.prev
    [ -d backend ] && mv backend backend.prev
    [ -d web/dist ] && mv web/dist web/dist.prev
    [ -d deploy ] && mv deploy deploy.prev
    mkdir -p web
    mv "$stage/backend" backend
    mv "$stage/web/dist" web/dist
    mv "$stage/deploy" deploy
    cp "$stage/README.md" "$stage/.env.example" "$stage/RELEASE" .
}

roll_back() {
    echo "== Rolling back to the previous code" >&2
    if [ -d backend.prev ]; then
        rm -rf backend web/dist deploy
        mv backend.prev backend
        [ -d web/dist.prev ] && mv web/dist.prev web/dist
        [ -d deploy.prev ] && mv deploy.prev deploy
        [ -f RELEASE.prev ] && mv RELEASE.prev RELEASE
        sudo systemctl start "$SERVICE" || true
        echo "Previous code restarted. If the new code already migrated the database, restore the" >&2
        echo "erp-pre-update-* backup made above: (cd backend && $PY -m scripts.db_backup list)" >&2
    else
        echo "No previous code to roll back to; the service stays stopped." >&2
    fi
    echo "See: journalctl -u $SERVICE -n 100" >&2
    exit 1
}

echo "== Swapping in the new code"
swap_in

if [ ! -f backend.prev/requirements.txt ] || ! cmp -s backend/requirements.txt backend.prev/requirements.txt; then
    echo "== Installing requirements"
    "$PY" -m pip install -r backend/requirements.txt || roll_back
fi

echo "== Preflight"
(cd backend && "$PY" -m scripts.preflight) || roll_back

echo "== Starting $SERVICE"
sudo systemctl start "$SERVICE"
for _ in $(seq 1 30); do
    if "$PY" -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)" 2>/dev/null; then
        echo "== Healthy"
        if ! cmp -s deploy/organic-farm.service "/etc/systemd/system/$SERVICE.service"; then
            echo "NOTE: deploy/organic-farm.service differs from the installed unit; review and copy it if intended."
        fi
        exit 0
    fi
    sleep 2
done
echo "ERROR: /health did not answer within 60 seconds" >&2
sudo systemctl stop "$SERVICE" || true
roll_back
