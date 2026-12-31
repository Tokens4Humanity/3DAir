#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
args=()
for a in e75l-american:AAL e75l-united:UAL e75l-delta:DAL crj900-dal-rb:DAL crj900-aal-rb:AAL crj900-ual-rb:UAL e175:UAL e175:DAL e170:DAL;do
 args+=("$a:-88:4:1.04" "$a:82:3:1.04")
done
node tools/inspect.mjs "${args[@]}"
