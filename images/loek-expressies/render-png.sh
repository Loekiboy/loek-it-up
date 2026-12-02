#!/bin/sh
# Zet alle SVG's om naar transparante 512x512 PNG's met headless Chrome.
cd "$(dirname "$0")"
CHROME="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
BASE="$(cd .. && pwd -W 2>/dev/null || pwd)/loek-expressies"
find svg -name '*.svg' | while read f; do
  out="png/${f#svg/}"; out="${out%.svg}.png"; mkdir -p "$(dirname "$out")"
  printf '%s\t%s\n' "$f" "$out"
done | xargs -P 6 -L 1 sh -c 'd=$(mktemp -d); timeout 40 "$0" --headless=new --disable-gpu --no-first-run --hide-scrollbars --default-background-color=00000000 --window-size=512,512 --user-data-dir="$d" --screenshot="$PWD/$2" "file:///'"$BASE"'/$1" >/dev/null 2>&1; rm -rf "$d"' "$CHROME"
