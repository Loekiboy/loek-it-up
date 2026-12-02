#!/bin/sh
# Voegt beeld + kant-en-klare audio (uit mixsong.mjs) samen.
#   sh mux.sh <frames.mp4> <audio.wav> <uitvoer.mp4>
# Loudness: vaste gain naar -14 LUFS (geen dynamische loudnorm, zodat een loop naadloos blijft) + limiter.
cd "$(dirname "$0")"
V="$1"; A="$2"; O="$3"
I=$(ffmpeg -hide_banner -i "$A" -af ebur128=framelog=quiet -f null - 2>&1 | grep -E '^\s+I:' | tail -1 | awk '{print $2}')
GAIN=$(awk -v i="$I" 'BEGIN{print -14 - i}')
echo "gemeten $I LUFS -> gain $GAIN dB"
ffmpeg -y -loglevel error -i "$V" -i "$A" \
  -filter_complex "[1:a]volume=${GAIN}dB,alimiter=limit=0.89:level=false,aresample=48000[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart "$O"
echo "klaar: $O"
