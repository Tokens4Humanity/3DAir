#!/bin/sh
set -eu
# Run only the upstream, deterministic roundel generator required by the A220.
cd .local/livesfo/library/sfo-aircraft-library/scripts
mkdir -p ../assets/airliners/preparation/brand-art
uv run --with numpy --with Pillow python -c "from prepare_evening_livery_art import canada_roundel; canada_roundel()"
