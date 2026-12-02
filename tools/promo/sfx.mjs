// UI-geluidjes (tikjes, blips) op de echte tijdlijn van de clip met nummer.
// node sfx.mjs -> out/sfx.wav
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// moet gelijk zijn aan TIMEMAP in promo.html
const TIMEMAP = { period: 60 / 94.08, design: [0, 1.5, 4, 5, 6.5, 10, 13, 16.5, 19, 23.5, 26, 30], beats: [0, 3, 7, 9, 11, 17, 22, 28, 32, 39, 43, 48] };
const P = TIMEMAP.period;
const M = d => {
  const { design: D, beats: Bt } = TIMEMAP;
  for (let i = 0; i < D.length - 1; i++) if (d < D[i + 1] || i === D.length - 2) return Bt[i] * P + (d - D[i]) * (Bt[i + 1] - Bt[i]) * P / (D[i + 1] - D[i]);
};
const SR = 44100, N = Math.round(TIMEMAP.beats.at(-1) * P * SR) + SR;
const L = new Float32Array(N), R = new Float32Array(N);
let seed = 99; const noise = () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x3fffffff) - 1;
const add = (i, v, pan = 0) => { if (i >= 0 && i < N) { L[i] += v * (1 - pan); R[i] += v * (1 + pan); } };
const S = t => Math.round(t * SR);

function blip(d, f = 1200, amp = .12, len = .07, pan = 0) {
  const s0 = S(M(d)); let ph = 0;
  for (let i = 0; i < S(len); i++) { const x = i / SR; ph += f * (1 + .4 * Math.exp(-x * 60)) / SR; add(s0 + i, Math.sin(2 * Math.PI * ph) * Math.exp(-x * 55) * amp, pan); }
}
function key(d) {
  const s0 = S(M(d)); let p = 0; const pan = noise() * .3;
  for (let i = 0; i < S(.03); i++) { const x = i / SR, w = noise(), h = w - p; p = w * .6; add(s0 + i, h * Math.exp(-x * 260) * .22 + Math.sin(2 * Math.PI * 2400 * x) * Math.exp(-x * 400) * .05, pan); }
}

// ontwerptijden (zelfde als in promo.html); M() zet ze op de echte tijdlijn
for (let i = 0; i < 6; i++) blip(7.1 + i * .12, 900 + i * 70, .05, .05, (i % 2 ? .3 : -.3));   // rijen plakken
key(8.5); blip(8.55, 600, .1, .09);                                                              // knop
blip(9.1, 1320, .1, .12); blip(9.18, 1760, .09, .14);                                            // lijst klaar
for (let i = 0; i < 6; i++) blip(10.25 + i * .25, 700 + [0, 2, 4, 5, 7, 9][i] * 40, .07, .08, (i % 2 ? .4 : -.4)); // tegels
blip(12.25, 1500, .09, .1);
for (let i = 0; i < 14; i++) key(13.4 + i * .06);
for (let i = 0; i < 8; i++) key(15.25 + i * .06);
key(14.48); key(15.98);
for (let i = 0; i < 5; i++) blip(17.0 + i * .15, 500 + i * 50, .05, .06);                        // noodstop-kaarten
[20.25, 21.0, 21.75, 22.5].forEach((t, i) => { blip(t - .35, 900, .06, .05); blip(t, 1000 + i * 150, .09, .1); blip(t + .06, 1500 + i * 200, .07, .1); });

const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
}
mkdirSync(path.join(here, 'out'), { recursive: true });
writeFileSync(path.join(here, 'out', 'sfx.wav'), buf);
console.log('sfx.wav ok');
