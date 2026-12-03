// Mixt voice-over + huss + achtergrondmuziek op de tijdlijn uit build/timeline.json.
//   node mix.mjs            -> build/audio.wav  (genormaliseerd naar -14 LUFS)
//   MUSIC_DB=-17 node mix.mjs   (muziekniveau t.o.v. origineel)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const B = p => path.join(here, 'build', p);
const tl = JSON.parse(readFileSync(B('timeline.json'), 'utf8'));
const DUR = tl.duration;
const MUSIC = path.join(here, 'sounds', 'background music.mp3');
const HUSS = path.join(here, 'sounds', 'huss-huss-huss.mp3');
const MUSIC_DB = parseFloat(process.env.MUSIC_DB ?? '-15');
const HUSS_DB = parseFloat(process.env.HUSS_DB ?? '0');

// Muziek: alleen het intro (eerste 8 maten, zonder stem) en dat steeds herhalen, zoals het origineel.
// 93.6 BPM, eerste tel op 0.186 s (uit analyze.mjs). Las op de maatgrens met korte crossfade.
const SR = 48000, PERIOD = 60 / 93.6, PHASE = 0.186, BEATS = +(process.env.LOOP_BEATS ?? 32);
const L = BEATS * PERIOD, XF = Math.round(0.06 * SR);
{
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', MUSIC, '-t', String(PHASE + L + 1), '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const song = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const N = Math.ceil((DUR + 1) * SR), out = new Float32Array(N * 2);
  const s0 = Math.round(PHASE * SR), Ls = Math.round(L * SR);
  for (let i = 0; i < N; i++) {
    let j = i, xf = 0;
    if (i >= s0 + Ls) { const k = (i - s0) % Ls; j = s0 + k; xf = k; }
    for (const c of [0, 1]) {
      let v = song[2 * j + c] || 0;
      if (i >= s0 + Ls && xf < XF) { const g = xf / XF; v = v * g + (song[2 * (j + Ls) + c] || 0) * (1 - g); }
      out[2 * i + c] = v;
    }
  }
  const tmp = B('music-loop.f32');
  writeFileSync(tmp, Buffer.from(out.buffer));
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', tmp, B('music-loop.wav')]);
}
const inputs = ['-i', B('music-loop.wav')];
const chains = [`[0:a]atrim=0:${DUR},asetpts=N/SR/TB,volume=${MUSIC_DB}dB,afade=t=in:d=0.3,afade=t=out:st=${(DUR - 2.2).toFixed(2)}:d=2.2,aresample=48000,aformat=channel_layouts=stereo[m]`];
const labels = ['[m]'];
let k = 1;
for (const s of tl.segments) {
  if (s.file) {
    inputs.push('-i', B(s.file));
    const ms = Math.round(s.start * 1000);
    chains.push(`[${k}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[v${k}]`);
    labels.push(`[v${k}]`); k++;
  }
  for (const h of s.huss || []) {
    inputs.push('-i', HUSS);
    const ms = Math.round(h * 1000);
    chains.push(`[${k}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${HUSS_DB}dB,adelay=${ms}|${ms}[h${k}]`);
    labels.push(`[h${k}]`); k++;
  }
}
const fc = chains.join(';') + ';' + labels.join('') + `amix=inputs=${labels.length}:normalize=0:dropout_transition=0,atrim=0:${DUR}[pre]`;
const raw = B('audio-raw.wav');
execFileSync('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', fc, '-map', '[pre]', '-ar', '48000', raw], { stdio: 'inherit' });
let I;
try { I = parseFloat(execFileSync('sh', ['-c', `ffmpeg -hide_banner -i "${raw}" -af ebur128=framelog=quiet -f null - 2>&1 | grep -E '^\\s+I:' | tail -1 | awk '{print $2}'`]).toString()); } catch { I = -14; }
const gain = -14 - I;
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.89:level=false`, '-ar', '48000', B('audio.wav')], { stdio: 'inherit' });
console.log(`gemeten ${I} LUFS -> gain ${gain.toFixed(2)} dB; ${B('audio.wav')} (${DUR}s)`);
