#!/usr/bin/env bash
# Update Strefia on the server to the newest code on GitHub's main branch:
#
#   sudo /opt/strefia/deploy/aws/deploy.sh
set -euo pipefail

APP_DIR=/opt/strefia
[[ $EUID -eq 0 ]] || { echo "Run with sudo: sudo $0" >&2; exit 1; }
cd "$APP_DIR"

if [[ "${1:-}" != "--no-pull" ]]; then
  echo "==> Getting the latest code"
  git fetch origin main
  git merge --ff-only origin/main
  exec "$APP_DIR/deploy/aws/deploy.sh" --no-pull # go on with the new version of this script
fi

echo "==> Installing packages and building the styles"
venv/bin/pip install --quiet --disable-pip-version-check -r requirements/requirements-prod.txt
npm-24 install --no-package-lock --no-audit --no-fund --loglevel=error
npm-24 run --silent build:css

echo "==> Updating the database tables"
deploy/aws/manage.sh flask db upgrade

echo "==> Updating the service and Nginx settings"
install -m 644 deploy/aws/strefia.service /etc/systemd/system/strefia.service
systemctl daemon-reload
systemctl enable --quiet strefia
deploy/aws/nginx.sh

echo "==> Restarting Strefia"
systemctl restart strefia
for _ in {1..20}; do
  if curl -fsS -o /dev/null http://127.0.0.1:8001/auth/login 2>/dev/null; then
    echo "Deployed. Strefia is running."
    exit 0
  fi
  sleep 2
done
echo "Strefia did not start. Look at the logs with:" >&2
echo "  sudo journalctl -u strefia -n 50 --no-pager" >&2
exit 1
