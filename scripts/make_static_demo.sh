#!/usr/bin/env bash
# Builds a static copy of the hackathon demo (no server needed) into apps/mobile/dist-static.
# Needs the API running locally first:  cd services/api && uvicorn app.main:app --port 8000
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
API="${API:-http://localhost:8000}"
OUT="$ROOT/apps/mobile/public/demo-data"
mkdir -p "$OUT"
curl -sf -X POST "$API/v1/demo/seed" -H 'Content-Type: application/json' -d '{"language":"en","tz":480}' -o "$OUT/seed.json"
TOKEN=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['token'])" "$OUT/seed.json")
curl -sf "$API/v1/me" -H "Authorization: Bearer $TOKEN" -o "$OUT/me.json"
curl -sf "$API/v1/brain?tz=480" -H "Authorization: Bearer $TOKEN" -o "$OUT/brain.json"
echo "Saved demo data: $(ls "$OUT" | tr '\n' ' ')"
cd "$ROOT/apps/mobile"
EXPO_PUBLIC_STATIC_DEMO=1 npx expo export --platform web --output-dir dist-static
# Netlify skips folders named node_modules, so move Expo's bundled fonts/icons to assets/nm.
if [ -d dist-static/assets/node_modules ]; then
  mv dist-static/assets/node_modules dist-static/assets/nm
  grep -rl "/assets/node_modules/" dist-static/_expo dist-static/index.html | while read -r f; do
    sed -i.bak 's#/assets/node_modules/#/assets/nm/#g' "$f" && rm -f "$f.bak"
  done
fi
echo "Static site ready: apps/mobile/dist-static"
