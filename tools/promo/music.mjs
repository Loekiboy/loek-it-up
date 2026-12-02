// Synthetiseert de soundtrack (120 BPM, vrolijke marimba-pop) + UI-geluidjes, in sync met promo.html.
// node music.mjs        -> out/music.wav       (eindigt met fade-out)
// node music.mjs loop   -> out/music-loop.wav  (naadloos herhaalbaar)
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const LOOP = process.argv.includes('loop');
const SR = 44100, DUR = 30, NOUT = SR * DUR, N = NOUT + SR * 4;
const L = new Float32Array(N), R = new Float32Array(N);    // drums / fx (droog)
const ML = new Float32Array(N), MR = new Float32Array(N);  // muziek (sidechain)
const DL = new Float32Array(N), DR = new Float32Array(N);  // delay-send

let seed = 12345; const noise = () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x3fffffff) - 1;
const add = (bl, br, i, v, pan = 0) => { if (i < 0 || i >= N) return; bl[i] += v * (1 - pan); br[i] += v * (1 + pan); };
const S = t => Math.round(t * SR);
const midi = m => 440 * Math.pow(2, (m - 69) / 12);
const B = .5, E = .25, X = .125; // tel, 8e, 16e

// ---------- instrumenten ----------
function kick(t, amp = 1) {
  let ph = 0;
  for (let i = 0; i < S(.4); i++) {
    const x = i / SR, f = 50 + 120 * Math.exp(-x * 35);
    ph += 2 * Math.PI * f / SR;
    add(L, R, S(t) + i, (Math.sin(ph) * Math.exp(-x * 9) + (x < .003 ? noise() * .2 : 0)) * amp * .85);
  }
}
function clap(t, amp = .5) {
  let lp = 0, prev = 0;
  for (let i = 0; i < S(.25); i++) {
    const x = i / SR; let e = Math.exp(-x * 25);
    for (const o of [0, .01, .02]) if (x >= o && x < o + .009) e = Math.max(e, Math.exp(-(x - o) * 200));
    const w = noise(); lp += .5 * (w - lp); const hp = lp - prev; prev = lp;
    add(L, R, S(t) + i, hp * e * amp * 2, (i % 2 ? .12 : -.12));
  }
}
function shaker(t, amp = .1, pan = .25) {
  let p1 = 0, p2 = 0;
  for (let i = 0; i < S(.07); i++) {
    const x = i / SR, w = noise(), h1 = w - p1; p1 = w; const h2 = h1 - p2; p2 = h1;
    add(L, R, S(t) + i, h2 * Math.sin(Math.PI * Math.min(1, x / .07)) ** 2 * amp * .4, pan);
  }
}
function tamb(t, amp = .12) { // tamboerijn: ruis + belletjes
  let p = 0;
  for (let i = 0; i < S(.18); i++) {
    const x = i / SR, w = noise(), h = w - p; p = w;
    const jingle = Math.sin(2 * Math.PI * 7200 * x) * .3 + Math.sin(2 * Math.PI * 9100 * x) * .2;
    add(L, R, S(t) + i, (h * .6 + jingle * h) * Math.exp(-x * 22) * amp, -.3);
  }
}
function crash(t, amp = .3, len = 2) {
  let p = 0;
  for (let i = 0; i < S(len); i++) { const x = i / SR, w = noise(), h = w - p; p = w; add(L, R, S(t) + i, h * Math.exp(-x * 2.5) * amp * .3, Math.sin(i * .001) * .4); }
}
// marimba: grondtoon + 4e harmonische (die snel wegsterft)
function marimba(t, m, { amp = .2, pan = 0, send = .3, dec = 6 } = {}) {
  const f = midi(m);
  for (let i = 0; i < S(1.0); i++) {
    const x = i / SR, att = Math.min(1, x / .002);
    const v = (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * dec) + Math.sin(2 * Math.PI * f * 3.99 * x) * .35 * Math.exp(-x * 40) + Math.sin(2 * Math.PI * f * 10 * x) * .08 * Math.exp(-x * 90)) * att * amp;
    add(ML, MR, S(t) + i, v, pan); add(DL, DR, S(t) + i, v * send, pan);
  }
}
// lead: zachte "fluit/pluck" (driehoek + sinus, met vibrato)
function lead(t, m, { dur = .2, amp = .13, send = .35 } = {}) {
  const f = midi(m); let ph = 0;
  for (let i = 0; i < S(dur + .3); i++) {
    const x = i / SR, vib = 1 + .004 * Math.sin(2 * Math.PI * 5.5 * x) * Math.min(1, x / .15);
    ph += f * vib / SR;
    const tri = 1 - 4 * Math.abs(ph - Math.floor(ph + .5));
    const env = Math.min(1, x / .006) * (x < dur ? Math.exp(-x * 3) : Math.exp(-dur * 3) * Math.exp(-(x - dur) * 25));
    const v = (tri * .55 + Math.sin(2 * Math.PI * ph) * .6) * env * amp;
    add(ML, MR, S(t) + i, v, .12); add(DL, DR, S(t) + i, v * send, .12);
  }
}
function bass(t, m, dur = .2, amp = .32) {
  const f = midi(m); let ph = 0, lp = 0;
  for (let i = 0; i < S(dur + .05); i++) {
    const x = i / SR, env = Math.min(1, x / .003) * (x < dur ? Math.exp(-x * 4) : Math.exp(-dur * 4) * Math.exp(-(x - dur) * 70));
    ph += f / SR; const saw = 2 * (ph - Math.floor(ph + .5));
    const fc = 200 + 1400 * Math.exp(-x * 22), a = 1 - Math.exp(-2 * Math.PI * fc / SR);
    lp += a * (saw - lp);
    add(ML, MR, S(t) + i, (lp * .55 + Math.sin(2 * Math.PI * ph) * .7) * env * amp);
  }
}
function glock(t, m, amp = .08) { // belletje voor fonkeling
  const f = midi(m);
  for (let i = 0; i < S(1.2); i++) { const x = i / SR; const v = (Math.sin(2 * Math.PI * f * x) + .3 * Math.sin(2 * Math.PI * f * 2.76 * x) * Math.exp(-x * 8)) * Math.exp(-x * 3.5) * amp; add(ML, MR, S(t) + i, v, -.2); add(DL, DR, S(t) + i, v * .5, -.2); }
}
function pad(t, notes, len, amp = .05) { // zachte akkoordbed (detuned sinussen)
  for (const m of notes) for (const d of [-1, 1]) {
    const f = midi(m) * (1 + d * .003);
    for (let i = 0; i < S(len); i++) { const x = i / SR, env = Math.min(1, x / .3) * Math.min(1, (len - x) / .4); add(ML, MR, S(t) + i, Math.sin(2 * Math.PI * f * x) * env * amp / notes.length, d * .5); }
  }
}
function blip(t, f = 1200, amp = .12, len = .07, pan = 0) {
  let ph = 0;
  for (let i = 0; i < S(len); i++) { const x = i / SR; ph += f * (1 + .4 * Math.exp(-x * 60)) / SR; add(L, R, S(t) + i, Math.sin(2 * Math.PI * ph) * Math.exp(-x * 55) * amp, pan); }
}
function key(t) {
  let p = 0; const pan = noise() * .3;
  for (let i = 0; i < S(.03); i++) { const x = i / SR, w = noise(), h = w - p; p = w * .6; add(L, R, S(t) + i, h * Math.exp(-x * 260) * .2 + Math.sin(2 * Math.PI * 2400 * x) * Math.exp(-x * 400) * .05, pan); }
}
function whoosh(t, len = .3, amp = .15) {
  const n = S(len); let lp = 0;
  for (let i = 0; i < n; i++) {
    const x = i / n, env = Math.sin(Math.PI * x) ** 2, fc = 300 + 5000 * x, a = 1 - Math.exp(-2 * Math.PI * fc / SR);
    lp += a * (noise() - lp); add(L, R, S(t) + i, lp * env * amp, (x - .5) * .8);
  }
}
function riser(t0, t1, amp = .4) {
  const n = S(t1 - t0); let lp = 0, ph = 0;
  for (let i = 0; i < n; i++) {
    const x = i / n, fc = 200 + 7000 * x * x, a = 1 - Math.exp(-2 * Math.PI * fc / SR);
    lp += a * (noise() - lp); ph += (300 + 900 * x * x) / SR;
    add(L, R, S(t0) + i, (lp * .4 + Math.sin(2 * Math.PI * ph) * .07) * x * x * amp, Math.sin(x * 20) * .3);
  }
}

// ---------- muziek ----------
// C – G – Am – F, één akkoord per maat (2 s), vanaf 5.0
const CH = { C: [60, 64, 67], G: [59, 62, 67], Am: [57, 60, 64], F: [57, 60, 65] };
const ROOT = { C: 36, G: 43, Am: 45, F: 41 };
const PROG = ['C', 'G', 'Am', 'F'];
const MEL = { // 8 achtsten per maat, null = rust
  C: [76, null, 79, null, 81, 79, 76, null],
  G: [74, null, 79, null, 83, 81, 79, null],
  Am: [84, null, 81, null, 79, 76, 79, null],
  F: [81, 79, 77, null, 76, null, 72, null],
};
const END = 26;            // eindakkoord
const chordAt = t => PROG[((Math.floor((t - 5) / 2) % 4) + 4) % 4];

// intro (0–4): marimba-hits op de woorden, dan pulserende maat
[0, .5, 1].forEach((t, k) => { [57, 64, 69].forEach(m => marimba(t, m + (k === 2 ? 2 : 0), { amp: .16, dec: 5 })); kick(t, .7); });
crash(1.5, .2, 1.2);
for (let t = 1.5; t < 4; t += E) {
  const c = t < 3 ? 'F' : 'G', i8 = Math.round((t - 1.5) / E);
  marimba(t, CH[c][i8 % 3] + 12, { amp: .11, pan: (i8 % 2 ? .3 : -.3) });
  if (i8 % 2 === 1) shaker(t, .1);
}
for (let t = 1.5; t < 4; t += B) { kick(t, .8); bass(t, ROOT[t < 3 ? 'F' : 'G'], .2, .26); }
clap(2.5, .35); clap(3.5, .35);
// "Geen paniek." – stilte + riser
marimba(4.0, 57, { amp: .14, send: .8 }); marimba(4.0, 64, { amp: .1, send: .8 });
riser(4.2, 5.0);

// groove (5 – END), per zestiende
for (let t = 5; t < END - 1e-6; t += X) {
  const p16 = Math.round((t - 5) / X) % 16;
  const c = chordAt(t), bar = Math.floor((t - 5) / 2);
  const typing = t >= 13 && t < 16.5;              // rustiger onder het typen
  const race = t >= 19 && t < 23.5;
  // drums
  if (p16 === 0 || p16 === 8 || p16 === 6 || (p16 === 14 && bar % 2 === 1)) kick(t, p16 % 8 === 0 ? 1 : .7);
  if (p16 === 4 || p16 === 12) clap(t, typing ? .35 : .5);
  if (p16 % 2 === 1) shaker(t, race ? .13 : .09, p16 % 4 === 1 ? .3 : -.2);
  if (p16 % 4 === 2 && !typing) tamb(t, .07);
  // bas: stuiterende octaven op 8en
  if (p16 % 2 === 0) bass(t, ROOT[c] + (p16 % 4 === 2 ? 12 : 0), .11, .28);
  // marimba: gebroken akkoord op 8en
  if (p16 % 2 === 0) { const n = CH[c][[0, 1, 2, 1][(p16 / 2) % 4]] + 12; marimba(t, n, { amp: p16 % 4 === 2 ? .12 : .08, pan: (p16 % 4 === 2 ? .35 : -.35), dec: 8 }); }
  // melodie (niet tijdens typen; tijdens koppelrace een octaaf hoger)
  if (p16 % 2 === 0 && !typing) {
    const m = MEL[c][p16 / 2];
    if (m) lead(t, m + (race ? 12 : 0), { amp: race ? .08 : .12 });
  }
}
for (let t = 5; t < END; t += 2) pad(t, CH[chordAt(t)].map(m => m + 12), 2, .05);
// accenten
crash(5.0, .4); crash(13.0, .15, 1.2); crash(16.5, .25); crash(19.0, .2); crash(23.5, .45, 2.6);
[6.2, 9.75, 12.75, 16.25, 18.75, 23.25].forEach(t => whoosh(t, .28, .13));
[84, 88, 91, 96].forEach((m, i) => glock(23.5 + i * .125, m, .07));   // resultaat

// eind
kick(END, 1.1); crash(END, .45, 3.5);
[48, 60, 64, 67, 72, 76].forEach((m, i) => marimba(END + i * .04, m, { amp: .16, dec: 2.2, send: .5 }));
pad(END, [60, 64, 67, 72], LOOP ? 2.2 : 3.6, .08);
bass(END, 36, LOOP ? 1 : 1.6, .35);
[79, 84].forEach((m, i) => glock(END + 1.75 + i * .25, m, .06));
if (LOOP) { // terug naar het begin
  for (let t = END + 2; t < DUR; t += B) { kick(t, .7); shaker(t + E, .09); }
  clap(END + 2.5, .4); clap(END + 3.5, .45);
  [67, 71, 74, 79].forEach((m, i) => marimba(END + 3 + i * .125, m, { amp: .1 }));
  riser(DUR - 1, DUR, .3); whoosh(DUR - .4, .4, .18);
}

// ---------- UI-geluidjes (matchen promo.html) ----------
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
for (let s = 0; s < 4; s++) blip(19.25 + s, 2200, .035, .03);                                    // klok

// ---------- mix ----------
const dly = S(B * .75);
for (let i = dly; i < N; i++) { DL[i] += DR[i - dly] * .35; DR[i] += DL[i - dly] * .35; }
const taps = [[.023, .2], [.041, .15], [.067, .1], [.097, .07]];
const duck = new Float32Array(N).fill(1);   // lichte sidechain op de tellen
for (let t = 0; t < DUR + 2; t += B) { const s0 = S(t); for (let i = 0; i < S(.25); i++) { const j = s0 + i; if (j < N) duck[j] = Math.min(duck[j], 1 - .3 * Math.exp(-i / SR * 14) * Math.min(1, i / 60)); } }
const outL = new Float32Array(N), outR = new Float32Array(N);
for (let i = 0; i < N; i++) {
  let ml = ML[i] + DL[i] * .55, mr = MR[i] + DR[i] * .55;
  for (const [d, g] of taps) { const j = i - S(d); if (j >= 0) { ml += MR[j] * g; mr += ML[j] * g; } }
  outL[i] = L[i] + ml * duck[i];
  outR[i] = R[i] + mr * duck[i];
}
if (LOOP) for (let i = NOUT; i < N; i++) { outL[i - NOUT] += outL[i]; outR[i - NOUT] += outR[i]; }
let peak = 0;
for (let i = 0; i < NOUT; i++) {
  const x = i / SR, f = !LOOP && x > DUR - 1.4 ? Math.max(0, 1 - (x - (DUR - 1.4)) / 1.4) : 1;
  outL[i] = Math.tanh(outL[i] * 1.1) * f; outR[i] = Math.tanh(outR[i] * 1.1) * f;
  peak = Math.max(peak, Math.abs(outL[i]), Math.abs(outR[i]));
}
const g = .89 / peak;
const buf = Buffer.alloc(44 + NOUT * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + NOUT * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(NOUT * 4, 40);
for (let i = 0; i < NOUT; i++) {
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, outL[i] * g)) * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, outR[i] * g)) * 32767), 46 + i * 4);
}
mkdirSync(path.join(here, 'out'), { recursive: true });
const name = LOOP ? 'music-loop.wav' : 'music.wav';
writeFileSync(path.join(here, 'out', name), buf);
console.log(name, 'ok, peak', peak.toFixed(2));
