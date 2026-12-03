# Maakt de voice-over (gratis Microsoft Edge TTS) + tijdlijn met woord-timings.
#   ~/.venvs/tts/bin/python tts.py [stem] [rate]
# -> build/voice/<id>.mp3, build/timeline.json
# "Loek-it-up" wordt uitgesproken als "Look it up", "StudyGo" als "Study Go".
import asyncio, json, re, subprocess, sys
from pathlib import Path
import edge_tts

HERE = Path(__file__).parent
VOICE = sys.argv[1] if len(sys.argv) > 1 else "en-US-ChristopherNeural"
RATE = sys.argv[2] if len(sys.argv) > 2 else "-6%"
OUT = HERE / "build" / "voice"
OUT.mkdir(parents=True, exist_ok=True)

GAP = 0.24          # stilte na elke zin
HUSS_LEN = 0.64     # huss-huss-huss.mp3: 3 uitademingen (0.04/0.26/0.45 s), klinkt tot 0.63 s
HUSS_GAP = 0.08
LEAD = 0.25         # stilte aan het begin

def to_tts(text):
    t = text.replace("Loek-it-up", "Look it up").replace("StudyGo", "Study Go")
    return t.replace('"', "")

def expand(word):
    """Hoeveel TTS-woorden horen bij dit ondertitelwoord."""
    if "Loek-it-up" in word: return 3
    if "StudyGo" in word: return 2
    if "10/10" in word: return 4
    if "BTW" in word: return 3
    return 1

def dur(p):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)]).decode())

async def synth(text, path):
    c = edge_tts.Communicate(text, VOICE, rate=RATE, boundary="WordBoundary")
    marks = []
    with open(path, "wb") as f:
        async for ch in c.stream():
            if ch["type"] == "audio": f.write(ch["data"])
            elif ch["type"] == "WordBoundary": marks.append((ch["offset"] / 1e7, ch["text"], ch["duration"] / 1e7))
    # knip stilte voor/na weg op basis van de woordgrenzen
    a = max(0, marks[0][0] - 0.04); b = marks[-1][0] + marks[-1][2] + 0.12
    wav = path.with_suffix(".wav")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(path), "-ss", f"{a:.3f}", "-to", f"{b:.3f}", "-ar", "48000", "-ac", "1", str(wav)], check=True)
    return [(o - a, w, d) for o, w, d in marks]

async def main():
    lines = json.loads((HERE / "lines.json").read_text())
    t = LEAD; tl = []
    for ln in lines:
        if "text" in ln:
            p = OUT / f"{ln['id']}.mp3"
            marks = await synth(ln.get("tts") or to_tts(ln["text"]), p)
            d = dur(p.with_suffix(".wav"))
            words, k = [], 0
            for w in ln["text"].split():
                if k < len(marks): words.append({"w": w, "t": round(t + marks[k][0], 3)})
                else: words.append({"w": w, "t": round(t + d * 0.9, 3)})
                k += expand(w)
            if k != len(marks): print(f"  let op {ln['id']}: {k} verwacht, {len(marks)} TTS-woorden {[m[1] for m in marks]}")
            tl.append({"id": ln["id"], "start": round(t, 3), "end": round(t + d, 3), "file": f"voice/{ln['id']}.wav", "words": words})
            t += d + GAP
        elif "huss" in ln:
            g = ln.get("gap", HUSS_GAP); hs = []
            for i in range(ln["huss"]):
                hs.append(round(t, 3)); t += HUSS_LEN + g
            tl.append({"id": ln["id"], "start": hs[0], "end": round(t - g, 3), "huss": hs})
            t += 0.25
        elif "pause" in ln:
            tl.append({"id": ln["id"], "start": round(t, 3), "end": round(t + ln["pause"], 3)})
            t += ln["pause"]
        print(f"{tl[-1]['start']:6.2f}–{tl[-1]['end']:6.2f}  {ln['id']}")
    data = {"voice": VOICE, "rate": RATE, "duration": round(t, 3), "segments": tl}
    (HERE / "build" / "timeline.json").write_text(json.dumps(data, indent=1, ensure_ascii=False))
    (HERE / "web" ).mkdir(exist_ok=True)
    (HERE / "web" / "timeline.js").write_text("window.TIMELINE = " + json.dumps(data, ensure_ascii=False) + ";\n")
    print(f"totaal {t:.2f} s")

asyncio.run(main())
