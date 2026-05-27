#!/usr/bin/env bash
# Renders the iOS app icon SVG to a 1024×1024 PNG (the only size Xcode 14+
# needs in the asset catalog). Re-run after editing the SVG.
set -euo pipefail
cd "$(dirname "$0")/.."

SVG="MotionKeyApp/Assets.xcassets/AppIcon.appiconset/icon.svg"
PNG="MotionKeyApp/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png"

if ! command -v rsvg-convert >/dev/null 2>&1; then
  echo "rsvg-convert not found. Install with: brew install librsvg" >&2
  exit 1
fi

rsvg-convert -w 1024 -h 1024 "$SVG" -o "$PNG"
echo "wrote $PNG ($(du -h "$PNG" | cut -f1))"
