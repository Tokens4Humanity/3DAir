#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
node tools/private-kits.mjs
python3 tools/ga-plan.py >.local/inspect/ga-plan.log
uv run --with pillow python tools/ga-photos.py
node --input-type=module -e 'import fs from "node:fs";fs.writeFileSync(".local/inspect/ga-selection.json",JSON.stringify(process.argv.slice(1)))' "$@"
trap 'rm -f .local/inspect/ga-selection.json' EXIT
node tools/mcp.mjs blender execute_blender_code tools/ga-mcp.py
file=.local/inspect/ga.log
for i in {1..120};do
 if grep -q '3Dair GA finished' "$file";then break;fi
 if grep -q Traceback "$file";then tail -28 "$file";exit 1;fi
 sleep 1
done
grep '3Dair GA finished' "$file"
