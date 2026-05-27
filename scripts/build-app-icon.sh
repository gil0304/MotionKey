#!/usr/bin/env bash
# Render every iOS icon size from icon.svg so notifications, settings,
# spotlight, home screen, and the App Store all have a crisp variant.
#
# Re-run after editing icon.svg.
#
# Why not single-size? Xcode 14+'s "one 1024 → auto-derive everything"
# story works for the home-screen variant but skips the 20pt
# notification + 29pt settings variants, leaving iOS to fall back to
# its generic gray placeholder in the notification banner.

set -euo pipefail
cd "$(dirname "$0")/.."

SVG="MotionKeyApp/Assets.xcassets/AppIcon.appiconset/icon.svg"
OUT="MotionKeyApp/Assets.xcassets/AppIcon.appiconset"

if ! command -v rsvg-convert >/dev/null 2>&1; then
  echo "rsvg-convert not found. Install with: brew install librsvg" >&2
  exit 1
fi

render() {
  local px="$1" file="$2"
  rsvg-convert -w "$px" -h "$px" "$SVG" -o "$OUT/$file"
  printf "  %4dx%-4d  %s\n" "$px" "$px" "$file"
}

echo "rendering icons →"
# iPhone
render  40  AppIcon-20@2x.png       # Notification 20pt @2x
render  60  AppIcon-20@3x.png       # Notification 20pt @3x
render  58  AppIcon-29@2x.png       # Settings 29pt @2x
render  87  AppIcon-29@3x.png       # Settings 29pt @3x
render  80  AppIcon-40@2x.png       # Spotlight 40pt @2x
render 120  AppIcon-40@3x.png       # Spotlight 40pt @3x
render 120  AppIcon-60@2x.png       # App 60pt @2x
render 180  AppIcon-60@3x.png       # App 60pt @3x
# iPad
render  20  AppIcon-20.png          # Notification 20pt @1x (iPad)
render  40  AppIcon-20@2x~ipad.png  # Notification 20pt @2x (iPad)
render  29  AppIcon-29.png          # Settings 29pt @1x (iPad)
render  58  AppIcon-29@2x~ipad.png  # Settings 29pt @2x (iPad)
render  40  AppIcon-40.png          # Spotlight 40pt @1x (iPad)
render  80  AppIcon-40@2x~ipad.png  # Spotlight 40pt @2x (iPad)
render  76  AppIcon-76.png          # App 76pt @1x (iPad, legacy)
render 152  AppIcon-76@2x.png       # App 76pt @2x (iPad)
render 167  AppIcon-83.5@2x.png     # App 83.5pt @2x (iPad Pro 12.9")
# Marketing
render 1024 AppIcon-1024.png        # App Store

echo "✓ wrote 18 variants into $OUT"
