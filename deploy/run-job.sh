#!/bin/sh
# Calls one scheduled route, e.g. run-job /api/cron/audit-retention
exec > /proc/1/fd/1 2>&1 # show cron's output in the container log
echo "$(date -u +%FT%TZ) $1"
printf 'Authorization: Bearer %s' "$CRON_SECRET" |
  curl -fsS --max-time 300 -o /dev/null -w '%{http_code}\n' -H @- "$APP_URL$1"
