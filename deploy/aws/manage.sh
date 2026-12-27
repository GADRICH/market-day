#!/usr/bin/env bash
# Run one of Strefia's commands on the server, with its real settings. For example:
#
#   sudo /opt/strefia/deploy/aws/manage.sh flask user set-role you@example.com admin
set -euo pipefail

[[ $EUID -eq 0 ]] || { echo "Run with sudo: sudo $0 $*" >&2; exit 1; }
set -a
source /etc/strefia/app.env
set +a
cd /opt/strefia
command="$1"
shift
exec runuser -u strefia -- "/opt/strefia/venv/bin/$command" "$@"
