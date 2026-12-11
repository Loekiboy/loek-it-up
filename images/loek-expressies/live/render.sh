#!/bin/sh
# Rendert de live-foto-loops van de gele Loek:
#   mp4/loek-<x>.mp4   (1080x1080, crème achtergrond, H.264 via NVENC)
#   webm/loek-<x>.webm (1080x1080, transparant, VP9 met alfakanaal - voor overlays in edits)
# Gebruik: sh render.sh [uitdrukking ...]   (zonder argumenten: allemaal)
set -e
cd "$(dirname "$0")"
CHROME="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
FR="${FRAMES:-$(pwd -W 2>/dev/null || pwd)/frames}"
JOBS="${JOBS:-$(( $(nproc) - 4 ))}"
rm -rf "$FR"; node live.js "$FR"
LIST="$*"; [ -z "$LIST" ] && LIST=$(ls "$FR")
for k in $LIST; do ls "$FR/$k"/*.svg; done | xargs -P "$JOBS" -I{} sh -c 'd=$(mktemp -d); f="{}"; timeout 60 "$0" --headless=new --disable-gpu --no-first-run --hide-scrollbars --default-background-color=00000000 --user-data-dir="$d" --window-size=1080,1080 --screenshot="${f%.svg}.png" "file:///$f" >/dev/null 2>&1; rm -rf "$d" 2>/dev/null; true' "$CHROME"
mkdir -p mp4 webm
for k in $LIST; do
  ffmpeg -v error -y -f lavfi -i "color=c=0xfcf1d1:s=1080x1080:r=30" -framerate 30 -i "$FR/$k/f%04d.png" \
    -filter_complex "[0][1]overlay=shortest=1,format=yuv420p" -c:v h264_nvenc -preset p7 -tune hq -cq 16 -b:v 0 -movflags +faststart "mp4/loek-$k.mp4" &
  ffmpeg -v error -y -framerate 30 -i "$FR/$k/f%04d.png" -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 24 -row-mt 1 -deadline good -cpu-used 4 -auto-alt-ref 0 "webm/loek-$k.webm" &
  wait
  echo "$k"
done
rm -rf "$FR"
