#!/bin/sh
# Nightly copy of the database and uploads into /backups, kept for 14 days.
# Each copy is restored into a scratch database before it counts as good.
# These hold private records: keep /backups off public shares.
set -eu
umask 077
[ -t 1 ] || exec > /proc/1/fd/1 2>&1 # show cron's output in the container log
name=/backups/$(date -u +%FT%H%M%SZ)
trap 'rm -f "$name".*.partial; dropdb --if-exists --force backup_check' EXIT

pg_dump -Fc -f "$name.db.partial"
dropdb --if-exists --force backup_check
createdb backup_check
pg_restore --exit-on-error --no-owner -d backup_check "$name.db.partial"
count='SELECT count(*) FROM "_prisma_migrations"'
[ "$(psql -Atc "$count")" = "$(psql -d backup_check -Atc "$count")" ]

tar -czf "$name.files.partial" -C /files .
tar -tzf "$name.files.partial" > /dev/null

mv "$name.files.partial" "$name.files.tar.gz"
mv "$name.db.partial" "$name.dump" # last, so a .dump always has its files
find /backups -type f \( -name '*.dump' -o -name '*.files.tar.gz' \) -mtime +14 -delete
echo "backup ok: $name.dump"
# Optional check-in after a good backup, so a monitor can alert when none comes.
if [ -n "${BACKUP_PING_URL:-}" ]; then
  wget -q -T 20 -O /dev/null --post-data '' "$BACKUP_PING_URL" || echo "backup check-in failed"
fi
