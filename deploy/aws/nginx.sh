#!/usr/bin/env bash
# Install Strefia's Nginx settings. Used by deploy.sh and https.sh, run as root.
set -euo pipefail
cd "$(dirname "$0")"

mkdir -p /var/www/strefia-acme
install -m 644 nginx-strefia.conf /etc/nginx/conf.d/strefia.conf
if [[ -f /etc/letsencrypt/live/strefia.deploydiary.com/fullchain.pem ]]; then
  install -m 644 nginx-strefia-https.conf /etc/nginx/conf.d/strefia-https.conf
fi
if ! nginx -t -q; then
  rm -f /etc/nginx/conf.d/strefia.conf /etc/nginx/conf.d/strefia-https.conf # never leave the blog with broken settings
  echo "Nginx didn't accept the new settings, so they were removed. The blog is not affected." >&2
  exit 1
fi
systemctl reload nginx
