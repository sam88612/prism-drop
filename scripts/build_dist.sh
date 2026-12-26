#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

python3 scripts/generate_assets.py
if command -v sips >/dev/null 2>&1; then
  sips -z 720 1280 assets/cover-1280x720.png >/dev/null
fi

rm -rf dist
mkdir -p dist/tmp-web dist/tmp-cg

# 1) Standalone Web / Cloudflare Pages / itch.io bundle
cp index.html style.css manifest.json sw.js privacy.html dist/tmp-web/
cp -R src assets dist/tmp-web/
(cd dist/tmp-web && zip -qr ../prism-drop-web.zip .)

# 2) CrazyGames Portal bundle (auto-enables CrazyGames SDK v3 script tag)
cp -R dist/tmp-web/* dist/tmp-cg/
python3 - <<'PY'
with open("dist/tmp-cg/index.html", "r", encoding="utf-8") as f:
    html = f.read()
html = html.replace(
    '<!-- <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script> -->',
    '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>'
)
with open("dist/tmp-cg/index.html", "w", encoding="utf-8") as f:
    f.write(html)
PY
(cd dist/tmp-cg && zip -qr ../prism-drop-crazygames.zip .)

# 3) GameDistribution Portal bundle (uses gamedistributionGameId from src/config.js)
cp -R dist/tmp-web dist/tmp-gd
(cd dist/tmp-gd && zip -qr ../prism-drop-gamedistribution.zip .)

rm -rf dist/tmp-web dist/tmp-cg dist/tmp-gd
echo "Built release zips:"
ls -lh dist/*.zip
