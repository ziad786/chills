#!/usr/bin/env bash
# Launcher icons, made from the app's own icon in the repo, so no binary has to
# be committed. The red mark on the black tile, exactly as the site uses it.
set -euo pipefail

cd "$(dirname "$0")/.."
SRC=../icons/icon-red-1024.png
RES=android/app/src/main/res

[ -f "$SRC" ] || { echo "no $SRC"; exit 1; }

if command -v magick >/dev/null 2>&1; then IM=magick; else IM=convert; fi

# the mark inside the 1024 tile, measured once
CROP="667x687+178+168"

for d in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  name=${d%%:*}; k=${d##*:}
  dir="$RES/mipmap-$name"
  mkdir -p "$dir"

  # the icon as it is on the site, for launchers that do not mask
  n=$(python3 -c "print(int(48*$k))")
  $IM "$SRC" -resize "${n}x${n}" -strip "$dir/ic_launcher.png"

  # round launchers: same icon, cut to a circle
  $IM "$SRC" -resize "${n}x${n}" -background black -alpha remove -alpha off \
      \( -size "${n}x${n}" xc:none -fill white -draw "circle $((n/2)),$((n/2)) $((n/2)),0" \) \
      -compose CopyOpacity -composite -strip "$dir/ic_launcher_round.png"

  # adaptive icon foreground: 108dp canvas, the mark inside the 72dp safe zone
  f=$(python3 -c "print(int(108*$k))")
  m=$(python3 -c "print(int(108*$k*0.56))")
  $IM "$SRC" -crop "$CROP" +repage -resize "${m}x${m}" \
      -background none -gravity center -extent "${f}x${f}" -strip "$dir/ic_launcher_foreground.png"
done

echo "icons: written to $RES/mipmap-*"
