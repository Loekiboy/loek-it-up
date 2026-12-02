// Analyseert een nummer: tempo (BPM), beat-fase en energie per seconde.
// node analyze.mjs <bestand.mp3>
import { execFileSync } from 'node:child_process';
const file = process.argv[2];
const SR = 11025, HOP = 128;
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const fr = HOP / SR;                       // seconden per frame
// onset-envelope: positieve verandering van log-energie in 3 banden
const bands = [[0, .08], [.08, .3], [.3, 1]];
const nF = Math.floor(x.length / HOP) - 1;
const env = new Float32Array(nF), rms = new Float32Array(nF);
let lp1 = 0, lp2 = 0, prev = [0, 0, 0];
for (let f = 0; f < nF; f++) {
  let e = [0, 0, 0], r = 0;
  for (let i = f * HOP; i < (f + 1) * HOP; i++) {
    const s = x[i]; lp1 += .08 * (s - lp1); lp2 += .3 * (s - lp2);
    e[0] += lp1 * lp1; e[1] += (lp2 - lp1) ** 2; e[2] += (s - lp2) ** 2; r += s * s;
  }
  let o = 0;
  for (let b = 0; b < 3; b++) { const l = Math.log(1e-9 + e[b]); o += Math.max(0, l - prev[b]); prev[b] = l; }
  env[f] = o; rms[f] = Math.sqrt(r / HOP);
}
// tempo via autocorrelatie (70–180 BPM)
let best = 0, bestLag = 0; const scores = [];
for (let bpm = 70; bpm <= 180; bpm += .1) {
  const lag = 60 / bpm / fr; let s = 0;
  for (let f = 0; f + lag * 2 < nF; f++) { const l = Math.round(f + lag), l2 = Math.round(f + 2 * lag); s += env[f] * ((env[l] || 0) + .5 * (env[l2] || 0)); }
  scores.push([bpm, s]); if (s > best) { best = s; bestLag = bpm; }
}
scores.sort((a, b) => b[1] - a[1]);
const bpm = bestLag, period = 60 / bpm;
// fase: offset die de som van onsets op beatposities maximaliseert
let bestPh = 0, bestS = -1;
for (let ph = 0; ph < period; ph += .002) {
  let s = 0; for (let t = ph; t < nF * fr; t += period) s += env[Math.round(t / fr)] || 0;
  if (s > bestS) { bestS = s; bestPh = ph; }
}
// energie per seconde
const perSec = [];
for (let s = 0; s < Math.floor(nF * fr); s++) {
  let r = 0, c = 0; for (let f = Math.round(s / fr); f < Math.round((s + 1) / fr) && f < nF; f++) { r += rms[f] ** 2; c++; }
  perSec.push(20 * Math.log10(Math.sqrt(r / c) + 1e-9));
}
console.log(JSON.stringify({ bpm: +bpm.toFixed(2), top: scores.slice(0, 6).map(([b, s]) => [+b.toFixed(1), +(s / best).toFixed(3)]), phase: +bestPh.toFixed(3), period: +period.toFixed(4) }));
console.log('dB per seconde:'); console.log(perSec.map((d, i) => `${i}:${d.toFixed(0)}`).join(' '));
