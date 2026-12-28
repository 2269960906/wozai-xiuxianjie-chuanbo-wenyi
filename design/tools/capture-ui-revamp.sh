#!/usr/bin/env bash
# 用法：capture-ui-revamp.sh <before|after>
set -u
TAG="${1:-before}"
ROOT="D:/agent workplace"
GAME="$ROOT/wozai-xiuxianjie-chuanbo-wenyi"
OUT="$ROOT/design/realm-concepts/ui-revamp"
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
URLBASE="file:///D:/agent%20workplace/wozai-xiuxianjie-chuanbo-wenyi"

shot() { # name url w h budget out
  local name="$1" url="$2" w="$3" h="$4" budget="$5" out="$6"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --window-size="${w},${h}" --virtual-time-budget="$budget" \
    --screenshot="$(cygpath -w "$out")" "$url" >/dev/null 2>&1
  echo "shot $name -> $out"
}

# 桌面
shot title "$URLBASE/index.html" 1366 900 2200 "$OUT/${TAG}-title-desktop.png"
shot map   "$URLBASE/_ui_map.html" 1366 900 1900 "$OUT/${TAG}-map-desktop.png"
shot hud   "$URLBASE/_ui_hud.html" 1366 900 1700 "$OUT/${TAG}-hud-desktop.png"
shot tree  "$URLBASE/_ui_tree.html" 1366 900 1600 "$OUT/${TAG}-tree-desktop.png"
shot boon  "$URLBASE/_ui_boon.html" 1366 900 1400 "$OUT/${TAG}-boon-desktop.png"
shot omen  "$URLBASE/_ui_omen.html" 1366 900 1400 "$OUT/${TAG}-omen-desktop.png"

# 375px 窄屏（512 宽窗口 + iframe375 → 裁切 375×840）
for s in title map hud tree boon omen; do
  shot "narrow-$s" "$URLBASE/_ui_narrow_${s}.html" 512 840 1700 "$OUT/_raw_${TAG}_${s}.png"
  powershell -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$ROOT/design/tools/crop-ui-revamp.ps1")" \
    -src "$(cygpath -w "$OUT/_raw_${TAG}_${s}.png")" -dst "$(cygpath -w "$OUT/${TAG}-${s}-narrow.png")" >/dev/null
  rm -f "$OUT/_raw_${TAG}_${s}.png"
  echo "narrow ${TAG}-${s}-narrow.png"
done
