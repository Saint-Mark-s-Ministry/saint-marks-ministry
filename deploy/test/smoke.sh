#!/usr/bin/env bash
# Checks a running test copy: database, static files, private files, sign-in.
set -euo pipefail
base=${1:?usage: smoke.sh http://host:port}
jar=$(mktemp); trap 'rm -f "$jar"' EXIT

curl -fsS --retry 30 --retry-delay 2 --retry-all-errors "$base/api/health" | grep -q '"ok"'
curl -fsS "$base/manifest.json" > /dev/null
css=$(curl -fsSL "$base/login" | grep -oE '/_next/static/[^"]+\.css' | head -1)
curl -fsS "$base$css" > /dev/null
csrf=$(curl -fsS -c "$jar" "$base/api/auth/csrf" | sed -E 's/.*"csrfToken":"([^"]+)".*/\1/')
curl -fsS -b "$jar" -c "$jar" -o /dev/null "$base/api/auth/callback/credentials" \
  --data-urlencode "csrfToken=$csrf" --data-urlencode "email=priest@church.com" \
  --data-urlencode "password=password123" --data-urlencode "json=true"
curl -fsS -b "$jar" "$base/api/auth/session" | grep -q 'priest@church.com'
echo "smoke test passed: $base"
