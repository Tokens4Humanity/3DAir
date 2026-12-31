#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
node tools/ga-pack.mjs >.local/inspect/ga-pack.log
node tools/profiles-pack.mjs >.local/inspect/loft.log
node tools/regional.mjs
