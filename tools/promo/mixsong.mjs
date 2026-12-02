// Maakt de audio voor de reclame met een echt nummer + UI-geluidjes + app-geluiden.
//   node mixsong.mjs <nummer.mp3> [loop]   -> out/audio-song.wav of out/audio-song-loop.wav
// Gebruikt alleen stukken zonder zang; de energieke sectie (beat 80) begint precies op de logo-onthulling.
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const [song, mode] = process.argv.slice(2);
const LOOP = mode === 'loop';
const SR = 48000;

// moet gelijk zijn aan TIMEMAP in promo.html
const TIMEMAP = { period: 60 / 94.08, design: [0, 1.5, 4, 5, 6.5, 10, 13, 16.5, 19, 23.5, 26, 30], beats: [0, 3, 7, 9, 11, 17, 22, 28, 32, 39, 43, 48] };
const SONG_PHASE = 0.508;      // tijd van beat 0 in het nummer
const P = TIMEMAP.period;
const LEN = TIMEMAP.beats.at(-1) * P;
const realFromDesign = d => {
  const { design: D, beats: Bt } = TIMEMAP;
  for (let i = 0; i < D.length - 1; i++) if (d < D[i + 1] || i === D.length - 2) return Bt[i] * P + (d - D[i]) * (Bt[i + 1] - Bt[i]) * P / (D[i + 1] - D[i]);
};

const decode = (file, ss = 0, t = null) => {
  const args = ['-v', 'error', ...(ss ? ['-ss', String(ss)] : []), '-i', file, ...(t ? ['-t', String(t)] : []), '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'];
  const b = execFileSync('ffmpeg', args, { maxBuffer: 1 << 30 });
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
};

const N = Math.round(LEN * SR);
const XF = Math.round(.35 * SR);                        // crossfade op de loopnaad
// Alleen delen ZONDER zang (bepaald met stem-scheiding): [eerste beat in het nummer, aantal beats].
// 23–31: rustig intro (onder de hook), 80–110: energiekste instrumentale deel (drop op het logo),
// 115–122: rustiger instrumentaal (eindbeeld). Sprongen vallen op dezelfde positie in de maat.
const PIECES = [[23, 9], [80, 31], [115, 8]];
const songAll = decode(song);
const seg = new Float32Array((N + SR) * 2);
const SPLICE = Math.round(.012 * SR);
{
  let w = 0;
  PIECES.forEach(([b0, nb], pi) => {
    const from = Math.round((SONG_PHASE + b0 * P) * SR);
    const len = Math.round(nb * P * SR) + (pi === PIECES.length - 1 ? SR : SPLICE);   // laatste stuk 1 s langer voor de loop-staart, andere iets langer voor de las
    for (let i = 0; i < len; i++) {
      const fi = pi > 0 && i < SPLICE ? i / SPLICE : 1;
      for (const c of [0, 1]) {
        const v = (songAll[2 * (from + i) + c] || 0) * fi;
        if (pi > 0 && i < SPLICE) seg[2 * (w + i) + c] = seg[2 * (w + i) + c] * (1 - fi) + v;   // korte crossfade op de las
        else seg[2 * (w + i) + c] = v;
      }
    }
    w += Math.round(nb * P * SR);
  });
}
const out = new Float32Array(N * 2);
for (let i = 0; i < N; i++) {
  let g = 1;
  if (!LOOP) { const x = i / SR; g = Math.min(1, x / .01) * (x > LEN - 2 ? Math.max(0, (LEN - x) / 2) : 1); }
  out[2 * i] = (seg[2 * i] || 0) * g; out[2 * i + 1] = (seg[2 * i + 1] || 0) * g;
}
if (LOOP) { // equal-power crossfade: staart van het fragment loopt over in het begin
  for (let i = 0; i < XF; i++) {
    const a = Math.sin(i / XF * Math.PI / 2), b = Math.cos(i / XF * Math.PI / 2);
    for (const c of [0, 1]) out[2 * i + c] = (seg[2 * i + c] || 0) * a + (seg[2 * (N + i) + c] || 0) * b;
  }
}
// muziek iets zachter zodat de UI-geluiden erbovenuit komen
for (let i = 0; i < out.length; i++) out[i] *= .8;

// UI-geluidjes (sfx.wav is al op de echte tijdlijn gezet) + app-geluiden
const sfx = decode(path.join(here, 'out', 'sfx.wav'));
for (let i = 0; i < Math.min(out.length, sfx.length); i++) out[i] += sfx[i] * .9;
const place = (file, designT, vol) => {
  const s = decode(file), o = Math.round(realFromDesign(designT) * SR) * 2;
  for (let i = 0; i < s.length && o + i < out.length; i++) out[o + i] += s[i] * vol;
};
const snd = f => path.resolve(here, '..', '..', 'sounds', f);
place(snd('correct.mp3'), 14.5, .5); place(snd('correct.mp3'), 16.0, .5); place(snd('confetti.mp3'), 23.5, .55);

// wegschrijven (float WAV); loudness + limiter gebeurt bij het muxen
const buf = Buffer.alloc(44 + out.length * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + out.length * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(3, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 8, 28); buf.writeUInt16LE(8, 32); buf.writeUInt16LE(32, 34); buf.write('data', 36); buf.writeUInt32LE(out.length * 4, 40);
Buffer.from(out.buffer).copy(buf, 44);
mkdirSync(path.join(here, 'out'), { recursive: true });
const name = LOOP ? 'audio-song-loop.wav' : 'audio-song.wav';
writeFileSync(path.join(here, 'out', name), buf);
console.log(name, `stukken ${PIECES.map(([b, n]) => (SONG_PHASE + b * P).toFixed(1) + 's+' + n + 'b').join(', ')}, lengte ${LEN.toFixed(3)} s`);
