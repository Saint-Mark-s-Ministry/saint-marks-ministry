#!/bin/sh
# Copies the live database into the empty practice one. Only reads from live, and
# does nothing if the copy is already there.
set -eu
if [ "$(psql -Atc "SELECT to_regclass('_prisma_migrations') IS NOT NULL")" = t ]; then
  echo "already copied"
  exit 0
fi
live=$(sed -n 's/^DATABASE_URL_UNPOOLED=//p' /setup/live.env | tr -d "\"'\r ")
if [ -z "$live" ]; then
  echo "DATABASE_URL_UNPOOLED is missing in live.env"
  exit 1
fi
pg_dump -Fc --no-owner --no-acl -f /tmp/live.dump "$live"
if ! pg_restore -l /tmp/live.dump | grep -q 'TABLE public SundaySchoolChild '; then
  echo "this is not the St. Mark's database, nothing copied"
  exit 1
fi
pg_restore --no-owner --no-acl --single-transaction -d "$PGDATABASE" /tmp/live.dump
echo "copied"
