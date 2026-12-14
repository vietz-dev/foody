#!/usr/bin/env bash
# The bundled Postgres password goes into DATABASE_URL, so characters that are special in a URL
# (the ones `openssl rand -base64` produces: / + =) must reach the DSN percent-encoded.
set -euo pipefail
chart="$(dirname "$0")/.."
secrets=(--set secrets.betterAuthSecret=ci --set secrets.oidcClientId=ci
  --set secrets.oidcClientSecret=ci --set secrets.anthropicApiKey=ci)

rendered="$(helm template test-release "$chart" "${secrets[@]}" \
  --set postgres.enabled=true --set 'postgres.auth.password=a/b+c=d e')"

fail() { echo "FAIL: $1" >&2; exit 1; }

grep -qx '  password: "a/b+c=d e"' <<<"$rendered" || fail "raw password missing for the Postgres server"
grep -qx '  password-urlencoded: "a%2Fb%2Bc%3Dd%20e"' <<<"$rendered" ||
  fail "password is not percent-encoded"
# Every container that builds DATABASE_URL must read the encoded copy.
count_urlkey="$(grep -c 'key: password-urlencoded' <<<"$rendered")"
[ "$count_urlkey" -ge 3 ] || fail "DATABASE_URL consumers do not use the encoded password ($count_urlkey)"
# The server itself still needs the raw password.
grep -A4 'name: POSTGRES_PASSWORD' <<<"$rendered" | grep -q 'key: password$' ||
  fail "postgres server lost the raw password"
echo "ok"
