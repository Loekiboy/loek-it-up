// "Eye lock"-trend met Loek (zoals de Alight Motion-tutorial van @sesang0074):
// extreme close-up, alleen de pupillen staan vast op het scherm. Het hele hoofd (bril, ooglid,
// wenkbrauw, haar) schuift er op elke beat met een S-curve (snel - stilstand - snel) naar links langs.
// Gebruik: node eyelock.js <framesmap>     (schrijft f0000.svg ... als 1080x1920 frames)
const fs = require('fs');
const path = require('path');
const { base, COLORS, MOUTH, BROWS, recolor, L, R } = require('../generate.js');

const OUT = process.argv[2] || path.join(__dirname, 'frames');
fs.mkdirSync(OUT, { recursive: true });

// 120 subframes per seconde; render.sh mengt er telkens 2 tot 60 fps met lichte motion blur.
const W = 1080, H = 1920, FPS = 120, DUR = 11.04;
// Vaste pupillen (wereldcoördinaten = logo-eenheden). Het rechteroog staat midden in beeld.
const PUP = [{ x: L.x + 2, y: L.y - 2.5 }, { x: R.x + 2, y: R.y - 2.5 }];
const FOCUS = PUP[1];
const PUPIL_R = 6.6, LENS_IN = 17.2;

// Beats gemeten uit het geluid: drop op 3.76 s, daarna elke ~0.4645 s (~129 BPM)
const BEAT0 = 3.76, BEAT = 0.4645;
const beat = k => BEAT0 + k * BEAT;
// [kleur, wenkbrauwen, ooglid (0-1), scheefstand ooglid, mond]
const SEGMENTS = [
  ['blauw', 'normaal', 0, 0, 'smile'],
  ['rood', 'hoog', 0, 0, 'o'],
  ['limoen', 'sceptisch', 0.3, 0, 'scheef'],
  ['paars', 'ontspannen', 0.45, 0, 'grijns'],
  ['oranje', 'boos', 0.32, 5, 'recht'],
  ['turquoise', 'zorgen', 0.18, -4, 'golf'],
  ['roze', 'hoog', 0, 0, 'lach'],
  ['groen', 'recht', 0.5, 0, 'recht'],
  ['rood', 'boos', 0.36, 6, 'tanden'],
  ['blauw', 'hoog', 0, 0, 'groteO'],
  ['grijs', 'ontspannen', 0.55, 0, 'klein'],
  ['oranje', 'hoog', 0, 0, 'lach'],
];
const FINAL = beat(SEGMENTS.length); // ~9.33 s: uitzoomen naar de gele Loek
const PALETTE = Object.keys(COLORS); // de tien Loek-kleuren voor de afsluitende kleurenrij

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeIO = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = t => 1 - Math.pow(1 - t, 3);
const ramp = (t, t0, t1, f = easeIO) => f(clamp((t - t0) / (t1 - t0)));
// S-curve zoals in de tutorial: vlot erin, rustig in het midden, vlot eruit (zacht genoeg om niet te haperen)
const sCurve = u => { const v = 2 * u - 1; return 0.5 + 0.5 * Math.sign(v) * Math.pow(Math.abs(v), 1.7); };

// Eén frame van Loek. fx = horizontale verschuiving van het hoofd t.o.v. de vaste pupillen.
function loek(c, { fx = 0, brows = "normaal", mouth = "smile", lid = 0, tilt = 0, happy = false, free = false, alpha = 1 }) {
  const lenses = [L, R].map(e => `<circle cx="${e.x}" cy="${e.y}" r="21.44" fill="#fcfcfc" stroke="#000" stroke-width="8.5"/>`).join('');
  const faceA = recolor(base.page, c) + recolor(base.cover, c) + base.templeL + recolor(base.nose, c) + base.bridge + lenses + base.templeR;
  // pupillen: vast in de wereld, maar alleen zichtbaar binnen het (bewegende) glas
  const pupils = happy ? '' : PUP.map((p, i) => `<circle cx="${p.x}" cy="${p.y}" r="${PUPIL_R}" fill="#000"${free ? "" : ` clip-path="url(#w${i})"`}/>`).join('');
  let lids = '';
  if (happy) {
    lids = [L, R].map(e => `<path d="M${e.x - 10},${e.y + 5} Q${e.x},${e.y - 10} ${e.x + 10},${e.y + 5}" fill="none" stroke="#000" stroke-width="5.5" stroke-linecap="round"/>`).join('');
  } else if (lid > 0.001) {
    lids = [L, R].map((e, i) => {
      const t = i ? tilt : -tilt, y = e.y - LENS_IN + lid * 34.4;
      return `<g clip-path="url(#f${i})"><path d="M${e.x - 20},${e.y - 20} L${e.x + 20},${e.y - 20} L${e.x + 20},${y - t} L${e.x - 20},${y + t}Z" fill="${c.cover}"/>` +
        (lid < 0.99 ? `<path d="M${e.x - 20},${y + t} L${e.x + 20},${y - t}" stroke="#000" stroke-width="5.5" stroke-linecap="round"/>` : '') + '</g>';
    }).join('');
  }
  const faceB = lids + MOUTH[mouth] + BROWS[brows] + base.hair;
  const clips = [L, R].map((e, i) =>
    `<clipPath id="w${i}"><circle cx="${e.x + fx}" cy="${e.y}" r="${LENS_IN}"/></clipPath><clipPath id="f${i}"><circle cx="${e.x}" cy="${e.y}" r="${LENS_IN}"/></clipPath>`).join('');
  const tr = `translate(${fx},0)`, op = alpha < 1 ? ` opacity="${alpha.toFixed(3)}"` : '';
  return { clips, body: `<g transform="${tr}"${op}>${faceA}</g>${pupils}<g transform="${tr}"${op}>${faceB}</g>` };
}

function frame(t) {
  let scale = 12, cx = FOCUS.x, cy = FOCUS.y + 6; // camera: wereldpunt dat in het midden van het scherm staat
  let c = COLORS.geel, opts = {}, text = '';

  if (t < BEAT0) {
    // Intro: eerst alleen de pupil, dan fadet de rest van Loek erbij; knipperen; achterdochtig toeknijpen.
    const alpha = ramp(t, 0.8, 1.9);
    let lid = 0;
    if (t > 2.55 && t < 2.85) lid = Math.sin(((t - 2.55) / 0.3) * Math.PI);
    if (t >= 3.0) lid = lerp(0, 0.45, ramp(t, 3.0, 3.65));
    opts = { alpha, lid, free: alpha < 1, brows: t >= 3.0 ? 'recht' : (t > 1.9 && t < 2.5 ? 'hoog' : 'normaal'), mouth: t >= 3.0 ? 'recht' : 'smile' };
  } else if (t < FINAL) {
    const k = Math.floor((t - BEAT0) / BEAT);
    const [cname, brows, lid, tilt, mouth] = SEGMENTS[k];
    const u = (t - beat(k)) / BEAT;
    c = COLORS[cname];
    opts = { fx: lerp(10, -10, sCurve(u)), brows, mouth, lid, tilt };
  } else {
    // Slot: hoofd komt tot stilstand en de camera zoomt uit naar de hele gele Loek
    const z = ramp(t, FINAL, FINAL + 0.6);
    scale = lerp(12, 4.6, z);
    cx = lerp(FOCUS.x, 247, z);
    const happyAt = beat(SEGMENTS.length + 2);
    const happy = t >= happyAt;
    // Kleine opleving op het moment dat Loek gaat lachen, daarna staat hij rustig stil.
    if (happy) scale *= 1 + 0.012 * Math.sin(ramp(t, happyAt, happyAt + 0.38, easeOut) * Math.PI);
    opts = { fx: lerp(-10, 0, ramp(t, FINAL, FINAL + 0.4)), brows: happy ? 'hoog' : 'normaal', mouth: happy ? 'lach' : 'smile', happy };

    // Titel komt iets eerder en ploft zacht in beeld. Daaronder verschijnt een rij van alle
    // Loek-kleuren, zodat de vraag "welke kleur ben jij?" visueel wordt verteld.
    const a = ramp(t, FINAL + 0.42, FINAL + 0.78, easeOut);
    if (a > 0) {
      const pop = lerp(0.94, 1, a), titleY = lerp(20, 0, a);
      const dots = PALETTE.map((name, i) => {
        const start = FINAL + 0.6 + i * 0.025;
        const da = ramp(t, start, start + 0.2, easeOut);
        return `<circle cx="${540 + (i - 4.5) * 58}" cy="${1606 + 8 * (1 - da)}" r="${lerp(9, 15, da)}" fill="${COLORS[name].cover}" opacity="${da.toFixed(3)}"/>`;
      }).join('');
      text = `<g opacity="${a.toFixed(3)}" transform="translate(540 ${1520 + titleY}) scale(${pop.toFixed(3)}) translate(-540 -1520)" ` +
        `font-family="Montserrat,'Arial Black','Segoe UI',sans-serif" text-anchor="middle" fill="#2b2418">` +
        `<text x="540" y="1520" font-size="136" font-weight="900" letter-spacing="-2">Loek-it-up</text>` +
        dots + `</g>`;
    }
  }

  const { clips, body } = loek(c, opts);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs>${clips}</defs>` +
    `<rect width="${W}" height="${H}" fill="${c.page}"/>` +
    `<g transform="translate(${W / 2},${H / 2}) scale(${scale}) translate(${-cx},${-cy})">${body}</g>${text}</svg>\n`;
  return svg;
}

const N = Math.round(DUR * FPS);
// render.sh mengt subframe 2n-1 met 2n. Valt daartussen een cut, dan gebruiken we 2x hetzelfde beeld
// zodat er geen spookbeeld van twee hoofden ontstaat.
const segOf = t => (t < BEAT0 ? -1 : t >= FINAL ? 99 : Math.floor((t - BEAT0) / BEAT));
for (let i = 0; i < N; i++) {
  let t = i / FPS;
  if (i % 2 === 1 && segOf(t) !== segOf((i + 1) / FPS)) t = (i + 1) / FPS;
  fs.writeFileSync(path.join(OUT, `f${String(i).padStart(4, '0')}.svg`), frame(t));
}
console.log(`${N} frames -> ${OUT}`);
