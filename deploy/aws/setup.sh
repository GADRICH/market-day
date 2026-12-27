#!/usr/bin/env bash
# Put Strefia on the server that already runs the DeployDiary blog. Run it once,
# after cloning this repo to /opt/strefia (docs/DEPLOY_AWS.md, step 1):
#
#   sudo bash /opt/strefia/deploy/aws/setup.sh
#
# Safe to run again: it keeps the settings and data that are already there.
set -euo pipefail

APP_DIR=/opt/strefia
ENV_DIR=/etc/strefia
BLOG_ENV=/etc/deploydiary/app.env

[[ $EUID -eq 0 ]] || { echo "Run with sudo: sudo bash $0" >&2; exit 1; }
[[ -f "$BLOG_ENV" ]] || { echo "Can't find $BLOG_ENV. Is this the server that runs the blog?" >&2; exit 1; }
cd "$APP_DIR"

echo "==> Adding 1 GB of swap (spare memory on disk, so two apps fit on a small server)"
if [[ -z "$(swapon --show --noheadings)" ]]; then
  dd if=/dev/zero of=/swapfile bs=1M count=1024 status=none
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Installing Python, Node (it builds the styles) and Git"
dnf install -y -q python3.12 python3.12-pip nodejs24 nodejs24-npm git

echo "==> Creating the 'strefia' user the app runs as (no login, no sudo)"
id strefia >/dev/null 2>&1 || useradd --system --no-create-home --shell /sbin/nologin strefia

echo "==> Installing Python packages (a few minutes)"
[[ -x venv/bin/python ]] || python3.12 -m venv venv
venv/bin/pip install --quiet --disable-pip-version-check -r requirements/requirements-prod.txt

echo "==> Creating Strefia's own database on the blog's RDS server"
mkdir -p -m 755 "$ENV_DIR"
if [[ -f "$ENV_DIR/app.env" ]]; then
  echo "    already done, keeping $ENV_DIR/app.env"
else
  # The blog's login is used once, to make a separate database and a separate login.
  ADMIN_DATABASE_URL="$(set -a; source "$BLOG_ENV"; echo "$DATABASE_URL")" \
    venv/bin/python deploy/aws/create_database.py "$ENV_DIR/app.env"
fi

chmod +x deploy/aws/*.sh
deploy/aws/deploy.sh --no-pull
