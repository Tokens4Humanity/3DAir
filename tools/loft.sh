#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
node --input-type=module -e 'import fs from "node:fs";fs.writeFileSync(".local/inspect/profile-selection.json",JSON.stringify(process.argv.slice(1)))' -- "$@"
trap 'rm -f .local/inspect/profile-selection.json' EXIT
node tools/mcp.mjs blender execute_blender_code tools/profiles-mcp.py
file=.local/inspect/profiles.log
for i in {1..120};do
 if grep -q '3Dair profiles finished' "$file";then break;fi
 if grep -q Traceback "$file";then tail -28 "$file";exit 1;fi
 sleep 1
done
grep '3Dair profiles finished' "$file"
if [[ "${1:-}" == "--verify" ]];then
 grep 'Verified exterior, motion and lights' "$file"
 exit 0
fi
node tools/profiles-pack.mjs > .local/inspect/loft.log
tail -3 .local/inspect/loft.log
