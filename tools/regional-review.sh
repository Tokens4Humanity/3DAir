#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
args=()
for a in e145:AAL e145:blank e170:AAL e170:UAL e175:AAL crj700:AAL crj700:UAL;do
 args+=("$a:-83:6:1.04" "$a:77:9:1.14")
done
node tools/inspect.mjs "${args[@]}"
