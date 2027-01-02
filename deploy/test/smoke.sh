#!/usr/bin/env bash
# Checks a running test copy: database, static files, private files, sign-in.
set -euo pipefail
base=${1:?usage: smoke.sh http://host:port}
jar=$(mktemp); trap 'rm -f "$jar"' EXIT

curl -fsS --retry 30 --retry-delay 2 --retry-all-errors "$base/api/health" | grep -q '"ok"'
curl -fsS "$base/manifest.json" > /dev/null
css=$(curl -fsSL "$base/login" | grep -oE '/_next/static/[^"]+\.css' | head -1)
curl -fsS "$base$css" > /dev/null
sign_in() {
  csrf=$(curl -fsS -b "$jar" -c "$jar" "$base/api/auth/csrf" | sed -E 's/.*"csrfToken":"([^"]+)".*/\1/')
  curl -fsS -b "$jar" -c "$jar" -o /dev/null "$base/api/auth/callback/credentials" \
    --data-urlencode "csrfToken=$csrf" --data-urlencode "email=priest@church.com" \
    --data-urlencode "password=password123" --data-urlencode "json=true"
  curl -fsS -b "$jar" "$base/api/auth/session" | grep 'priest@church.com'
}
# A new account can't do anything until it sets a password; keep the same one so
# this can run again.
if sign_in | grep -q '"mustChangePassword":true'; then
  curl -fsS -b "$jar" -o /dev/null -H 'Content-Type: application/json' "$base/api/auth/change-password" \
    -d '{"currentPassword":"password123","newPassword":"password123"}'
fi
sign_in > /dev/null

# An upload comes back unchanged to someone signed in, and to nobody else.
png=$(mktemp); trap 'rm -f "$jar" "$png"' EXIT
printf 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' | base64 -d > "$png"
file=$(curl -fsS -b "$jar" -F "file=@$png;type=image/png" "$base/api/profile-picture/upload" | sed -E 's/.*"url":"([^"]+)".*/\1/')
[[ $file == /api/files/profile-pictures/* ]]
curl -fsS -b "$jar" "$base$file" | cmp - "$png"
[[ $(curl -sS -o /dev/null -w '%{http_code}' "$base$file") == 401 ]]
echo "smoke test passed: $base"
