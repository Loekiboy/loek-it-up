#!/bin/sh
# Rendert de eye-lock video: frames (SVG) -> PNG met parallelle headless Chrome -> MP4 met NVENC (GPU).
# Gebruik: sh render.sh <geluid.mp4|wav> [uitvoer.mp4]
set -e
cd "$(dirname "$0")"
AUDIO="$1"; OUTFILE="${2:-loek-eye-lock.mp4}"
CHROME="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
FR="${FRAMES:-$(pwd -W 2>/dev/null || pwd)/frames}"
JOBS="${JOBS:-$(( $(nproc) - 4 ))}"
rm -rf "$FR"; node eyelock.js "$FR"
ls "$FR"/*.svg | xargs -P "$JOBS" -I{} sh -c 'd=$(mktemp -d); f="{}"; timeout 60 "$0" --headless=new --disable-gpu --no-first-run --hide-scrollbars --user-data-dir="$d" --window-size=1080,1920 --screenshot="${f%.svg}.png" "file:///$f" >/dev/null 2>&1; rm -rf "$d" 2>/dev/null; true' "$CHROME"
echo "$(ls "$FR"/*.png | wc -l) PNG-frames"
ffmpeg -v error -y -framerate 120 -i "$FR/f%04d.png" -i "$AUDIO" -map 0:v -map 1:a -vf "tmix=frames=2,fps=60" \
  -c:v h264_nvenc -preset p7 -tune hq -rc vbr -cq 16 -b:v 0 -profile:v high -pix_fmt yuv420p \
  -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "$OUTFILE"
echo "klaar: $OUTFILE"
