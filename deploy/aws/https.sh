#!/usr/bin/env bash
# Encrypt the connection between CloudFront and this server, with a free certificate
# from Let's Encrypt. Run it once, after strefia.deploydiary.com points at CloudFront
# (docs/DEPLOY_AWS.md, step 5):
#
#   sudo /opt/strefia/deploy/aws/https.sh
#
# Safe to run again. The certificate renews itself.
set -euo pipefail

DOMAIN=strefia.deploydiary.com
[[ $EUID -eq 0 ]] || { echo "Run with sudo: sudo $0" >&2; exit 1; }
cd "$(dirname "$0")"

echo "==> Installing Certbot, which gets and renews the certificate"
[[ -x /opt/certbot/bin/python ]] || python3.12 -m venv /opt/certbot
/opt/certbot/bin/pip install --quiet --disable-pip-version-check certbot

echo "==> Asking Let's Encrypt for a certificate"
if ! /opt/certbot/bin/certbot certonly --non-interactive --agree-tos --register-unsafely-without-email \
  --webroot -w /var/www/strefia-acme -d "$DOMAIN" --keep-until-expiring \
  --deploy-hook "systemctl reload nginx"; then
  echo "No certificate yet. Check that http://$DOMAIN reaches this server through CloudFront (steps 3 and 4), then run this again." >&2
  exit 1
fi

echo "==> Renewing it automatically"
install -m 644 strefia-cert.service strefia-cert.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --quiet --now strefia-cert.timer

echo "==> Turning on the encrypted port"
./nginx.sh
# Nginx takes a moment to pick up new settings. This also checks the certificate itself.
for _ in {1..10}; do
  if curl -fsS -o /dev/null --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/auth/login" 2>/dev/null; then
    echo "Encrypted. Now open port 443 and switch CloudFront to HTTPS (rest of step 5)."
    exit 0
  fi
  sleep 1
done
echo "The certificate is here, but Strefia doesn't answer on the encrypted port. Look at:" >&2
echo "  sudo journalctl -u strefia -u nginx -n 50 --no-pager" >&2
exit 1
