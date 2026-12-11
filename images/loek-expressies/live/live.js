// "Live foto"-loops van de gele Loek-uitdrukkingen: 1-3 s, naadloos herhalend.
// Gebruik: node live.js <framesmap>   -> <framesmap>/<uitdrukking>/f0000.svg ...
const fs = require('fs');
const path = require('path');
const { E, COLORS, build } = require('../generate.js');

const OUT = process.argv[2] || path.join(__dirname, 'frames');
const FPS = 30, SIZE = 1080;
const C = COLORS.geel;
const PIVOT = [247, 276]; // onderkant van het boekje: daar ademt en wiegt hij omheen
const TAU = Math.PI * 2;

// Per uitdrukking: duur (s), knipper-moment (fractie van de loop, of null) en een bewegingsstijl
const CFG = {
  blij: [2.4, 0.55, 'rustig'], lachen: [1.6, null, 'stuiter'], knipoog: [2.0, null, 'wieg'],
  verliefd: [2.0, null, 'hartklop'], wauw: [1.6, null, 'stuiter'], verrast: [2.0, 0.7, 'rustig'],
  geschrokken: [1.2, null, 'tril'], verdrietig: [2.8, 0.5, 'zucht'], huilen: [1.6, null, 'snik'],
  boos: [1.6, 0.6, 'tril'], woedend: [1.2, null, 'trilHard'], denken: [2.8, 0.75, 'kantel'],
  idee: [1.6, 0.8, 'stuiter'], verward: [2.4, 0.4, 'kantelHeen'], slapen: [3.0, null, 'slaap'],
  moe: [2.8, 0.6, 'zucht'], cool: [2.0, null, 'knik'], trots: [2.4, 0.7, 'wieg'],
  'tong-uit': [1.6, null, 'stuiter'], duizelig: [2.0, null, 'draai'], verlegen: [2.4, 0.5, 'wieg'],
  bang: [1.2, null, 'tril'], vastberaden: [2.0, 0.6, 'knik'], oeps: [1.6, 0.5, 'tril'],
  sceptisch: [2.4, 0.65, 'kantel'], kusje: [2.0, null, 'hartklop'], ziek: [2.8, 0.55, 'zucht'],
  feest: [1.4, null, 'stuiter'], geslaagd: [1.8, null, 'stuiter'], neutraal: [2.4, 0.5, 'rustig'],
  ontroerd: [2.4, 0.6, 'zucht'], ondeugend: [2.0, 0.7, 'wieg'], 'x-ogen': [2.0, null, 'draai'],
  gefocust: [1.6, null, 'tril'],
};

const S = (u, n = 1) => Math.sin(u * TAU * n); // u = 0..1 binnen de loop, n hele periodes -> naadloos
function motion(style, u) {
  const m = { rot: 0, sx: 1, sy: 1, dx: 0, dy: 0, brow: 0, over: 0, eye: [0, 0], mouth: [1, 1], browTilt: 0 };
  const C2 = (n = 1) => Math.cos(u * TAU * n);
  const breathe = S(u);
  m.sy = 1 + 0.012 * breathe; m.sx = 1 - 0.006 * breathe; m.over = -2.5 * S(u, 1);
  switch (style) {
    case 'rustig': m.rot = 0.8 * S(u); m.eye = [3 * S(u), -1 * Math.abs(S(u))]; m.brow = -1.2 * Math.max(0, S(u, 2)); m.mouth = [1 + 0.06 * S(u, 2), 1 + 0.08 * S(u, 2)]; break;
    case 'wieg': m.rot = 2.2 * S(u); m.eye = [-3 * S(u), 1 * S(u, 2)]; m.browTilt = 2 * S(u); m.mouth = [1 + 0.08 * S(u, 2), 1]; break;
    case 'kantel': m.rot = 3 * Math.sin(u * TAU) ; m.eye = [3.5 * Math.max(0, S(u)) - 1, -3 * Math.max(0, S(u))]; m.browTilt = -3 * S(u); m.mouth = [1 - 0.15 * Math.max(0, S(u)), 1]; m.brow = -1.5 * Math.max(0, S(u)); break;
    case 'kantelHeen': m.rot = 4 * S(u); m.dx = 1.5 * S(u); m.eye = [-4 * S(u), 2 * C2(2)]; m.browTilt = 4 * S(u); m.mouth = [1, 1 + 0.2 * S(u, 2)]; break;
    case 'stuiter': { const b = Math.abs(S(u, 1)); m.dy = -7 * b; m.sy = 1 - 0.03 * (1 - b) + 0.02 * b; m.sx = 1 + 0.025 * (1 - b); m.brow = -2 * b; m.over = -5 * b; m.eye = [0, -1.5 * b]; m.mouth = [1 + 0.08 * b, 1 + 0.25 * b]; break; }
    case 'hartklop': { const p = Math.pow(Math.max(0, S(u, 2)), 6); m.sx = m.sy = 1 + 0.035 * p; m.over = -3 * S(u); m.eye = [0, 0]; m.mouth = [1 + 0.15 * p, 1 + 0.15 * p]; m.brow = -2.5 * p; break; }
    case 'tril': m.dx = 1.2 * S(u, 9); m.rot = 0.6 * S(u, 7); m.eye = [1.5 * S(u, 5), 0.8 * S(u, 7)]; m.mouth = [1 + 0.06 * S(u, 9), 1 + 0.12 * S(u, 6)]; m.brow = -1 * S(u, 4); break;
    case 'trilHard': m.dx = 2.2 * S(u, 12); m.rot = 1.2 * S(u, 9); m.over = -2 * S(u, 3); m.eye = [1.2 * S(u, 10), 0]; m.mouth = [1 + 0.08 * S(u, 12), 1 + 0.1 * S(u, 8)]; m.brow = 1.5 * Math.abs(S(u, 3)); break;
    case 'snik': { const p = Math.max(0, S(u, 2)); m.dy = 2.5 * p; m.sy = 1 - 0.02 * p; m.rot = 1 * S(u); m.mouth = [1 + 0.1 * p, 1 + 0.35 * p]; m.brow = -2 * p; m.browTilt = 1.5 * S(u); break; }
    case 'zucht': m.sy = 1 + 0.02 * breathe; m.dy = 1.5 * breathe; m.rot = 1 * S(u); m.eye = [2 * S(u), 2.5 + 1.5 * breathe]; m.brow = 1.2 * breathe; m.mouth = [1 - 0.1 * breathe, 1 + 0.15 * breathe]; break;
    case 'slaap': m.sy = 1 + 0.025 * breathe; m.rot = 2 * S(u); m.over = -6 * S(u); m.mouth = [1 + 0.25 * breathe, 1 + 0.45 * breathe]; m.brow = 1.2 * breathe; break;
    case 'knik': { const p = Math.max(0, S(u, 2)); m.dy = 3 * p; m.rot = -1.5 * p; m.eye = [2.5 * S(u), 0]; m.brow = 2 * p; m.mouth = [1 + 0.12 * p, 1]; break; }
    case 'draai': m.rot = 5 * S(u); m.dx = 3 * S(u, 1); m.eye = [3 * S(u, 2), 3 * C2(2)]; m.browTilt = 5 * S(u); m.mouth = [1 + 0.15 * S(u, 3), 1 + 0.2 * C2(3)]; break;
  }
  return m;
}

// Rustiger maken: alleen bewegen wat logisch is, en alles veel subtieler.
const NO_EYE_MOVE = new Set(['lachen', 'huilen', 'slapen', 'knipoog', 'feest', 'kusje', 'x-ogen', 'gefocust', 'cool', 'tong-uit', 'duizelig', 'wauw', 'geslaagd', 'verliefd']);
const OPEN_MOUTH = new Set(['lachen', 'wauw', 'feest', 'verliefd', 'idee', 'geslaagd', 'moe', 'geschrokken', 'slapen', 'verrast']);
function tame(key, m) {
  m.eye = NO_EYE_MOVE.has(key) ? [0, 0] : [m.eye[0] * 0.45, m.eye[1] * 0.35];
  m.mouth = OPEN_MOUTH.has(key) ? [1, 1 + (m.mouth[1] - 1) * 0.4] : [1, 1];
  m.brow *= 0.5; m.browTilt = 0;
  m.rot *= 0.5; m.dx *= 0.5; m.dy *= 0.6;
  m.sx = 1 + (m.sx - 1) * 0.5; m.sy = 1 + (m.sy - 1) * 0.5;
  return m;
}

const blinkAt = (u, tb, dur) => {
  if (tb == null) return 0;
  const d = (u - tb) * dur; // seconden t.o.v. knipper-moment
  return Math.abs(d) < 0.09 ? Math.cos((d / 0.09) * Math.PI / 2) : 0;
};

for (const key of Object.keys(E)) {
  const [dur, tb, style] = CFG[key];
  const n = Math.round(dur * FPS), dir = path.join(OUT, key);
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < n; i++) {
    const u = i / n, m = tame(key, motion(style, u));
    const [px, py] = PIVOT;
    const body = `translate(${(px + m.dx).toFixed(3)},${(py + m.dy).toFixed(3)}) rotate(${m.rot.toFixed(3)}) scale(${m.sx.toFixed(4)},${m.sy.toFixed(4)}) translate(${-px},${-py})`;
    const svg = build(key, C, { body, blink: blinkAt(u, tb, dur), brow: m.brow, browTilt: m.browTilt, eye: m.eye.map(v => +v.toFixed(3)), mouth: m.mouth.map(v => +v.toFixed(4)), over: `${body} translate(0,${m.over.toFixed(2)})` })
      .replace('width="512" height="512"', `width="${SIZE}" height="${SIZE}"`);
    fs.writeFileSync(path.join(dir, `f${String(i).padStart(4, '0')}.svg`), svg);
  }
}
console.log('frames klaar in', OUT);
