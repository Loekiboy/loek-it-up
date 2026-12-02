// "Eye lock"-video: Loeks ogen (glazen + pupillen) staan vast op het scherm,
// het hoofd eromheen wisselt van kleur op de beat en schuift steeds naar links.
// Gebruik: node eyelock.js <framesmap>     (schrijft f0000.svg ... als 1080x1920 frames)
const fs = require('fs');
const path = require('path');
const { P, base, COLORS, MOUTH, BROWS, recolor, L, R } = require('../generate.js');

const OUT = process.argv[2] || path.join(__dirname, 'frames');
fs.mkdirSync(OUT, { recursive: true });

const W = 1080, H = 1920, FPS = 30, DUR = 11.04;
const EYE = { x: (L.x + R.x) / 2, y: (L.y + R.y) / 2 }; // midden tussen de ogen (logo-eenheden)

// Beats gemeten uit het geluid: eerste drop op 3.76 s, daarna elke ~0.4645 s (~129 BPM)
const BEAT0 = 3.76, BEAT = 0.4645;
const beat = k => BEAT0 + k * BEAT;
const SEGMENTS = [
  ['blauw', 'normaal', 'smile'], ['rood', 'hoog', 'lach'], ['limoen', 'sceptisch', 'scheef'],
  ['paars', 'ontspannen', 'open'], ['oranje', 'hoog', 'o'], ['turquoise', 'normaal', 'grijns'],
  ['roze', 'zorgen', 'golf'], ['groen', 'hoog', 'groteO'], ['grijs', 'ontspannen', 'kat'],
  ['paars', 'normaal', 'tong'], ['blauw', 'recht', 'recht'], ['oranje', 'hoog', 'lach'],
];
const FINAL = beat(SEGMENTS.length); // ~9.33 s: uitzoomen naar de gele Loek

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeIO = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = t => 1 - Math.pow(1 - t, 3);
const ramp = (t, t0, t1, f = easeIO) => f(clamp((t - t0) / (t1 - t0)));
const mix = (a, b, t) => {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('');
};

// ---------- ogen (vast op het scherm) ----------
function eyes({ look = [2, -2.5], lidCov = 0, lidCol = '#000', pupilR = 6.6, happy = false, intro = false }) {
  let s = '';
  if (!intro) s += base.bridge;
  for (const e of [L, R]) {
    s += `<circle cx="${e.x}" cy="${e.y}" r="21.44" fill="#fcfcfc" stroke="#000" stroke-width="8.5"/>`;
    if (happy) {
      s += `<path d="M${e.x - 10},${e.y + 5} Q${e.x},${e.y - 10} ${e.x + 10},${e.y + 5}" fill="none" stroke="#000" stroke-width="5.5" stroke-linecap="round"/>`;
      continue;
    }
    s += `<circle cx="${e.x + look[0]}" cy="${e.y + look[1]}" r="${pupilR}" fill="#000"/>`;
    if (lidCov > 0.001) {
      const y = e.y - 17.2 + lidCov * 34.6;
      s += `<g clip-path="url(#clip${e.id})"><rect x="${e.x - 20}" y="${e.y - 20}" width="40" height="${y - e.y + 20}" fill="${lidCol}"/>` +
        (lidCov < 0.99 ? `<path d="M${e.x - 20},${y} L${e.x + 20},${y}" stroke="#000" stroke-width="5.5"/>` : '') + '</g>';
    }
  }
  return s;
}

// ---------- hoofd (beweegt) ----------
function head(c, brows, mouth, hx, hy, pop) {
  const inner = recolor(base.page, c) + recolor(base.cover, c) + recolor(base.nose, c) + MOUTH[mouth] + BROWS[brows] + base.hair;
  const tr = `translate(${EYE.x + hx},${EYE.y + hy}) scale(${pop}) translate(${-EYE.x},${-EYE.y})`;
  // pootjes van de bril: van het (bewegende) hoofd naar het (vaste) glas
  const pt = (x, y) => [EYE.x + hx + (x - EYE.x) * pop, EYE.y + hy + (y - EYE.y) * pop];
  const [lx, ly] = pt(165, 191.1), [rx, ry] = pt(309.7, 190.5);
  const temples = `<path d="M${lx},${ly} L190.45,198.23 M${rx},${ry} L288.43,196.44" stroke="#000" stroke-width="10.5" stroke-linecap="round" fill="none"/>`;
  return `<g transform="${tr}">${inner}</g>${temples}`;
}

const defs = `<defs>${[L, R].map(e => `<clipPath id="clip${e.id}"><circle cx="${e.x}" cy="${e.y}" r="17.2"/></clipPath>`).join('')}</defs>`;
const bg = (c, id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.page}"/><stop offset="1" stop-color="${mix(c.page, c.cover, 0.55)}"/></linearGradient>`;

function frame(t) {
  let scale = 8, ax = 540, ay = 1020; // waar de ogen op het scherm staan
  let body = '', background = '#000', grad = '', text = '';

  if (t < BEAT0) {
    // Intro: alleen de ogen op zwart. Openen, rondkijken, knipperen, achterdochtig toeknijpen.
    let look = [0, 0], cov = 0;
    cov = 1 - ramp(t, 0.35, 0.75);
    if (t > 1.15) look = [lerp(0, -8, ramp(t, 1.15, 1.35)), 0];
    if (t > 1.85) look = [lerp(-8, 8, ramp(t, 1.85, 2.1)), 0];
    if (t > 2.45) look = [lerp(8, 0, ramp(t, 2.45, 2.6)), lerp(0, -2, ramp(t, 2.45, 2.6))];
    if (t > 2.6 && t < 2.9) cov = Math.sin(((t - 2.6) / 0.3) * Math.PI);
    if (t >= 3.0) cov = lerp(0, 0.42, ramp(t, 3.0, 3.6));
    const pupilR = t >= 3.08 ? lerp(6.6, 5.2, ramp(t, 3.08, 3.6)) : 6.6;
    body = eyes({ look, lidCov: cov, lidCol: '#000', pupilR, intro: true });
  } else if (t < FINAL) {
    const k = Math.floor((t - BEAT0) / BEAT);
    const [cname, brows, mouth] = SEGMENTS[k];
    const c = COLORS[cname];
    const u = (t - beat(k)) / BEAT; // 0..1 binnen deze beat
    const hx = lerp(18, -18, easeOut(u)); // hoofd schuift naar links
    const hy = Math.sin(u * Math.PI) * -2;
    const pop = 1 + 0.05 * (1 - ramp(u, 0, 0.3, easeOut));
    grad = bg(c, 'bg'); background = 'url(#bg)';
    body = head(c, brows, mouth, hx, hy, pop) + eyes({});
  } else {
    // Slot: uitzoomen naar de hele gele Loek; ogen schuiven terug op hun plek.
    const c = COLORS.geel;
    const z = ramp(t, FINAL, FINAL + 0.55);
    scale = lerp(8, 4.6, z);
    ax = lerp(540, 540 + (EYE.x - 247) * 4.6, z);
    ay = lerp(1020, 780 + (EYE.y - 172) * 4.6, z);
    const hx = lerp(-18, 0, easeOut(clamp((t - FINAL) / 0.4)));
    const happy = t >= beat(SEGMENTS.length + 2);
    grad = bg(c, 'bg'); background = 'url(#bg)';
    body = head(c, happy ? 'hoog' : 'normaal', happy ? 'lach' : 'smile', hx, 0, 1) + eyes({ happy });
    const a = ramp(t, beat(SEGMENTS.length + 1), beat(SEGMENTS.length + 1) + 0.3, easeOut);
    if (a > 0) {
      text = `<g opacity="${a}" transform="translate(0,${(1 - a) * 40})" font-family="'Segoe UI Black','Arial Black','Segoe UI',sans-serif" text-anchor="middle" fill="#2b2418">` +
        `<text x="540" y="1440" font-size="132" font-weight="900">Loek-it-up</text>` +
        `<text x="540" y="1520" font-size="50" font-weight="600" fill="#5a4a2a">welke kleur ben jij?</text></g>`;
    }
  }

  const world = `<g transform="translate(${ax},${ay}) scale(${scale}) translate(${-EYE.x},${-EYE.y})">${body}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `${defs.replace('</defs>', grad + '</defs>')}<rect width="${W}" height="${H}" fill="${background}"/>${world}${text}</svg>\n`;
}

const N = Math.round(DUR * FPS);
for (let i = 0; i < N; i++) fs.writeFileSync(path.join(OUT, `f${String(i).padStart(4, '0')}.svg`), frame(i / FPS));
console.log(`${N} frames -> ${OUT}`);
