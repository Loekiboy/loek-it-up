// Genereert Loek-gezichtsuitdrukkingen in meerdere kleuren op basis van images/logo.svg.
// Gebruik: node images/loek-expressies/generate.js   (daarna render-png.sh voor PNG's)
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const LOGO = fs.readFileSync(path.join(ROOT, '..', 'logo.svg'), 'utf8');
const P = LOGO.split('<path').slice(1).map(s => '<path' + s.slice(0, s.indexOf('/>') + 2));
// Volgorde in logo.svg: 0 achterpagina, 1 kaft, 2 poot links, 3 neus, 4 brug, 5/6 glazen,
// 7 poot rechts, 8 mond, 9/10 pupillen, 11/12 wenkbrauwen, 13 haar
const base = { page: P[0], cover: P[1], templeL: P[2], nose: P[3], bridge: P[4], templeR: P[7], hair: P[13] };

const COLORS = {
  geel:     { cover: '#fdc204', page: '#fcf1d1', nose: '#e89d05' },
  oranje:   { cover: '#ff8a1f', page: '#ffe8d1', nose: '#d9620a' },
  rood:     { cover: '#ef3b3b', page: '#ffe0dc', nose: '#b81f1f' },
  roze:     { cover: '#ff7eb6', page: '#ffe6f1', nose: '#e0488a' },
  paars:    { cover: '#9b6bff', page: '#efe6ff', nose: '#6f3fd6' },
  blauw:    { cover: '#3d8bff', page: '#e1eeff', nose: '#1f5fcc' },
  turquoise:{ cover: '#22c7d6', page: '#dcf8fa', nose: '#0f97a3' },
  groen:    { cover: '#3cc46b', page: '#e0f7e8', nose: '#23914a' },
  limoen:   { cover: '#b5e02c', page: '#f3fbd8', nose: '#82a812' },
  grijs:    { cover: '#a6adb8', page: '#eef0f3', nose: '#737b87' },
};

const D = '#000000';
const WATER = '#6cc4ff';
const PINK = '#ff6b81';
const GOLD = '#ffc21a';
const RED = '#ff3b5c';
const L = { x: 210, y: 202.3, id: 'L' };
const R = { x: 267, y: 202.8, id: 'R' };

// Lijndiktes, afgeleid van logo.svg: gezicht 5.5 (mond), wenkbrauwen 6, objecten 6, kleine details 3.5.
const FACE = 5.5, BROW = 6, OBJ = 6, DETAIL = 3.5;

const ln = (d, w = FACE, c = D) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const fillp = (d, f, w = OBJ, c = D) => `<path d="${d}" fill="${f}" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const flat = (d, f) => `<path d="${d}" fill="${f}"/>`;
const circ = (x, y, r, f = D, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${extra}/>`;
const g = (t, inner) => `<g transform="${t}">${inner}</g>`;

// ---------- ogen ----------
const lenses = () => [L, R].map(e => circ(e.x, e.y, 21.44, '#fcfcfc', `stroke="${D}" stroke-width="8.5"`)).join('');
const pupil = (e, dx = 2, dy = -2.5, r = 6.6) => circ(e.x + dx, e.y + dy, r);
const pupilHi = (e, dx = 1, dy = -1, r = 9) => pupil(e, dx, dy, r) + circ(e.x + dx - r * 0.35, e.y + dy - r * 0.38, r * 0.32, '#fff');
const happyEye = e => ln(`M${e.x - 10},${e.y + 5} Q${e.x},${e.y - 10} ${e.x + 10},${e.y + 5}`);
const closedEye = e => ln(`M${e.x - 10},${e.y - 1} Q${e.x},${e.y + 8} ${e.x + 10},${e.y - 1}`);
const xEye = e => ln(`M${e.x - 7},${e.y - 7} L${e.x + 7},${e.y + 7} M${e.x + 7},${e.y - 7} L${e.x - 7},${e.y + 7}`);
const squintEye = (e, dir) => ln(`M${e.x - 8 * dir},${e.y - 7} L${e.x + 7 * dir},${e.y} L${e.x - 8 * dir},${e.y + 7}`);
const heartPath = s => `M0,${0.9 * s} C${-1.25 * s},${0.05 * s} ${-0.7 * s},${-1 * s} 0,${-0.38 * s} C${0.7 * s},${-1 * s} ${1.25 * s},${0.05 * s} 0,${0.9 * s}Z`;
const heart = (x, y, s, f = RED) => g(`translate(${x},${y})`, flat(heartPath(s), f));
const heartEye = e => heart(e.x, e.y, 12);
const starPath = (r1, r2, n = 5) => {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = -Math.PI / 2 + i * Math.PI / n;
    d += (i ? 'L' : 'M') + (r * Math.cos(a)).toFixed(2) + ',' + (r * Math.sin(a)).toFixed(2);
  }
  return d + 'Z';
};
const starEye = e => g(`translate(${e.x},${e.y + 1})`, `<path d="${starPath(13.5, 6)}" fill="${GOLD}" stroke="${GOLD}" stroke-width="3" stroke-linejoin="round"/>`);
const spiralEye = (e, dir = 1) => {
  let d = '';
  for (let i = 0; i <= 48; i++) {
    const t = i / 48 * Math.PI * 4, r = 1 + i / 48 * 10.5;
    d += (i ? 'L' : 'M') + (e.x + dir * r * Math.cos(t)).toFixed(2) + ',' + (e.y + r * Math.sin(t)).toFixed(2);
  }
  return ln(d, 4);
};
// ooglid binnen het glas; cov 0..1 = hoeveel van het oog bedekt is, tilt = scheef
const lid = (e, cov, tilt = 0, col) => {
  const y = e.y - 17.2 + cov * 34.4;
  return `<g clip-path="url(#clip${e.id})"><path d="M${e.x - 20},${e.y - 20} L${e.x + 20},${e.y - 20} L${e.x + 20},${y - tilt} L${e.x - 20},${y + tilt}Z" fill="${col}"/>` +
    ln(`M${e.x - 20},${y + tilt} L${e.x + 20},${y - tilt}`) + '</g>';
};
const water = e => `<g clip-path="url(#clip${e.id})"><path d="M${e.x - 20},${e.y + 8} q5,-3 10,0 t10,0 t10,0 t10,0 L${e.x + 20},${e.y + 22} L${e.x - 20},${e.y + 22}Z" fill="${WATER}"/></g>`;

// Pixel-art zonnebril op een raster van 8 eenheden (16 x 4 pixels)
const pixelShades = () => {
  const px = 8, x0 = 176, y0 = 182;
  const rows = [
    '################',
    '.#w#####.#w#####',
    '.##w####.##w####',
    '..#####...#####.',
  ];
  let out = '';
  rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    out += `<rect x="${x0 + c * px}" y="${y0 + r * px}" width="${px + 0.3}" height="${px + 0.3}" fill="${ch === 'w' ? '#ffffff' : '#000000'}"/>`;
  }));
  return `<g shape-rendering="crispEdges">${out}</g>`;
};

// ---------- wenkbrauwen (allemaal dikte 6, zoals het logo) ----------
const BROWS = {
  normaal: P[11] + P[12],
  hoog: ln('M199,146 Q215,133 231,142', BROW) + ln('M248,141 Q265,132 281,146', BROW),
  boos: ln('M200,148 L231,160', BROW) + ln('M249,160 L280,148', BROW),
  zorgen: ln('M200,159 Q215,155 231,146', BROW) + ln('M249,146 Q265,155 280,159', BROW),
  recht: ln('M200,155 L231,157', BROW) + ln('M249,157 L280,155', BROW),
  sceptisch: ln('M200,157 L231,157', BROW) + ln('M248,145 Q265,134 282,147', BROW),
  sceptischOm: ln('M198,147 Q215,134 232,145', BROW) + ln('M249,157 L280,157', BROW),
  ontspannen: ln('M201,154 Q216,148 231,153', BROW) + ln('M249,153 Q264,148 279,154', BROW),
};

// ---------- monden (alle lijnen 5.5, zoals de glimlach van het logo) ----------
const SMILE = P[8];
const tongue = (cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${PINK}"/>`;
const openMouth = (d, tng) => `<clipPath id="mclip"><path d="${d}"/></clipPath>` + flat(d, D) + `<g clip-path="url(#mclip)">${tng}</g>` + fillp(d, 'none', FACE);
const MOUTH = {
  smile: SMILE,
  klein: ln('M230,244 Q240,252 250,244'),
  open: openMouth('M221,237 Q240,240 259,237 Q257,260 240,260 Q223,260 221,237Z', tongue(240, 261, 12, 8)),
  lach: openMouth('M215,235 Q240,239 265,235 Q262,263 240,263 Q218,263 215,235Z', tongue(240, 265, 16, 10)),
  o: `<ellipse cx="240" cy="247" rx="6.5" ry="8.5" fill="${D}"/>`,
  groteO: openMouth('M240,235 C253,235 253,261 240,261 C227,261 227,235 240,235Z', tongue(240, 263, 9, 7)),
  frons: ln('M225,253 Q240,238 255,253'),
  kleineFrons: ln('M230,251 Q240,243 250,251'),
  recht: ln('M229,247 L251,247'),
  scheef: ln('M230,248 L251,244'),
  golf: ln('M222,248 q4.5,-5 9,0 q4.5,5 9,0 q4.5,-5 9,0 q4.5,5 9,0'),
  grijns: ln('M227,246 Q244,251 255,239'),
  tong: fillp('M232,246 L232,254 Q240,265 248,254 L248,246Z', PINK, FACE) + ln('M240,250 L240,256', DETAIL) + SMILE,
  tanden: fillp('M224,239 L256,239 Q260,239 260,243 L260,251 Q260,255 256,255 L224,255 Q220,255 220,251 L220,243 Q220,239 224,239Z', '#fff', FACE) + ln('M221,247 L259,247 M230.5,240 L230.5,254 M240,240 L240,254 M249.5,240 L249.5,254', DETAIL),
  geeuw: openMouth('M240,232 C255,232 255,264 240,264 C225,264 225,232 240,232Z', tongue(240, 266, 10, 9)),
  kus: ln('M236,237 Q249,239 241,245.5 Q250,252 236,254'),
  kat: ln('M225,242 Q232.5,252 240,243 Q247.5,252 255,242'),
  mini: `<ellipse cx="240" cy="248" rx="4.5" ry="5.5" fill="${D}"/>`,
  wiebel: ln('M222,249 q6,-6 12,-1 q6,5 12,0 q5,-5 10,1'),
};

// ---------- extra's: plat, zonder outline, alleen waar het iets toevoegt ----------
const drop = (x, y, s, f = WATER) => g(`translate(${x},${y}) scale(${s})`, flat('M0,-12 C4,-5 8,-1 8,4 A8,8 0 0 1 -8,4 C-8,-1 -4,-5 0,-12Z', f));
const zz = (x, y, s) => ln(`M${x},${y} L${x + s},${y} L${x},${y + s} L${x + s},${y + s}`, FACE);
const question = (x, y) => ln(`M${x - 9},${y - 9} A10,10 0 1 1 ${x + 4},${y + 1} Q${x},${y + 3} ${x},${y + 9}`, BROW) + circ(x, y + 19, 3.6);
const bulb = (x, y) => [
  ln(`M${x - 27},${y - 20} L${x - 33},${y - 26} M${x},${y - 32} L${x},${y - 40} M${x + 27},${y - 20} L${x + 33},${y - 26}`),
  fillp(`M${x - 8},${y + 16} L${x + 8},${y + 16} L${x + 8},${y + 24} Q${x},${y + 29} ${x - 8},${y + 24}Z`, '#b9c0c8'),
  fillp(`M${x - 8},${y + 16} C${x - 8},${y + 7} ${x - 17},${y + 3} ${x - 17},${y - 6} A17,17 0 1 1 ${x + 17},${y - 6} C${x + 17},${y + 3} ${x + 8},${y + 7} ${x + 8},${y + 16}Z`, '#fff27a'),
].join('');
const partyHat = () => {
  const cone = 'M216,94 Q247,103 278,94 L249,30Z';
  return g('rotate(-7 247 94)',
    `<clipPath id="hatclip"><path d="${cone}"/></clipPath>` +
    flat(cone, '#ff5c8a') +
    `<g clip-path="url(#hatclip)">${flat('M200,78 L300,70 L300,80 L200,88Z', '#ffe14d')}${flat('M200,54 L300,46 L300,55 L200,63Z', '#ffe14d')}</g>` +
    fillp(cone, 'none') + circ(249, 30, 8, '#ffe14d', `stroke="${D}" stroke-width="${OBJ}"`));
};
const confetti = () => [
  [160, 60, 25, '#ff5c8a'], [338, 52, -20, '#3d8bff'], [148, 128, -40, '#3cc46b'], [352, 112, 35, '#ff8a1f'], [318, 26, 10, '#9b6bff'],
].map(([x, y, r, c]) => g(`translate(${x},${y}) rotate(${r})`, `<rect x="-7" y="-3" width="14" height="6" rx="1.5" fill="${c}"/>`)).join('');
const gradCap = () => g('rotate(-4 250 80)',
  fillp('M215,76 L285,76 L283,99 Q250,108 217,99Z', '#262626') +
  flat('M176,72 L250,88 L324,72 L324,78 L250,95 L176,78Z', '#000') +
  fillp('M176,72 L250,56 L324,72 L250,88Z', '#333333') +
  ln('M250,72 L304,80 L304,102', 4, GOLD) + flat('M299,100 L309,100 L311,116 L297,116Z', GOLD) + circ(250, 72, 4.5, GOLD));
const thermo = () => ln('M250,248 L291,227', 16) + ln('M250,248 L291,227', 7, '#ffffff') + ln('M250,248 L265,240.3', 7, '#ff3b3b');

// ---------- uitdrukkingen ----------
const E = {
  blij:        { label: 'Blij', eyes: () => pupil(L) + pupil(R), brows: 'normaal', mouth: 'smile' },
  lachen:      { label: 'Lachen', eyes: () => happyEye(L) + happyEye(R), brows: 'hoog', mouth: 'lach' },
  knipoog:     { label: 'Knipoog', eyes: () => pupil(L) + happyEye(R), brows: 'normaal', mouth: 'grijns' },
  verliefd:    { label: 'Verliefd', eyes: () => heartEye(L) + heartEye(R), brows: 'ontspannen', mouth: 'open' },
  wauw:        { label: 'Wauw', eyes: () => starEye(L) + starEye(R), brows: 'hoog', mouth: 'lach' },
  verrast:     { label: 'Verrast', eyes: () => pupilHi(L, 0, 0, 8) + pupilHi(R, 0, 0, 8), brows: 'hoog', mouth: 'o' },
  geschrokken: { label: 'Geschrokken', eyes: () => pupil(L, 0, 0, 3.2) + pupil(R, 0, 0, 3.2), brows: 'hoog', mouth: 'groteO' },
  verdrietig:  { label: 'Verdrietig', eyes: c => pupilHi(L, 0, 3, 8) + pupilHi(R, 0, 3, 8) + lid(L, 0.3, -4, c.cover) + lid(R, 0.3, 4, c.cover), brows: 'zorgen', mouth: 'frons', over: () => drop(206, 238, 0.9) },
  huilen:      { label: 'Huilen', eyes: () => closedEye(L) + closedEye(R), brows: 'zorgen', mouth: 'golf', underEyes: () => ln('M204,222 C201,238 207,252 203,268', 8, WATER) + ln('M273,223 C276,238 270,252 274,268', 8, WATER) },
  boos:        { label: 'Boos', eyes: c => pupil(L, 3, 2, 6) + pupil(R, -3, 2, 6) + lid(L, 0.35, -5, c.cover) + lid(R, 0.35, 5, c.cover), brows: 'boos', mouth: 'frons' },
  woedend:     { label: 'Woedend', eyes: c => pupil(L, 3, 3, 4.5) + pupil(R, -3, 3, 4.5) + lid(L, 0.42, -6, c.cover) + lid(R, 0.42, 6, c.cover), brows: 'boos', mouth: 'tanden' },
  denken:      { label: 'Denken', eyes: () => pupil(L, 6, -7) + pupil(R, 6, -7), brows: 'sceptisch', mouth: 'scheef' },
  idee:        { label: 'Idee!', eyes: () => pupilHi(L, 4, -6, 8) + pupilHi(R, 4, -6, 8), brows: 'hoog', mouth: 'open', over: () => bulb(340, 78) },
  verward:     { label: 'Verward', eyes: () => pupil(L, -6, 4, 5) + pupil(R, 6, -6, 7.5), brows: 'sceptischOm', mouth: 'golf', over: () => question(342, 96) },
  slapen:      { label: 'Slapen', eyes: () => closedEye(L) + closedEye(R), brows: 'ontspannen', mouth: 'mini', over: () => zz(340, 92, 12) + zz(354, 56, 18) },
  moe:         { label: 'Moe', eyes: c => pupil(L, 0, 6, 6) + pupil(R, 0, 6, 6) + lid(L, 0.58, 0, c.cover) + lid(R, 0.58, 0, c.cover), brows: 'ontspannen', mouth: 'geeuw' },
  cool:        { label: 'Cool', lensOff: true, noBridge: true, eyes: () => pixelShades(), brows: 'recht', mouth: 'grijns' },
  trots:       { label: 'Trots', eyes: c => pupil(L, 3, 4, 6.6) + pupil(R, 3, 4, 6.6) + lid(L, 0.45, 0, c.cover) + lid(R, 0.45, 0, c.cover), brows: 'sceptisch', mouth: 'grijns' },
  'tong-uit':  { label: 'Tong uit', eyes: () => happyEye(L) + pupil(R, 0, 0, 7.5), brows: 'hoog', mouth: 'tong' },
  duizelig:    { label: 'Duizelig', eyes: () => spiralEye(L, 1) + spiralEye(R, -1), brows: 'zorgen', mouth: 'wiebel' },
  verlegen:    { label: 'Verlegen', eyes: () => pupil(L, -3, 7, 6) + pupil(R, -3, 7, 6), brows: 'zorgen', mouth: 'klein' },
  bang:        { label: 'Bang', eyes: () => pupilHi(L, 0, 0, 6) + pupilHi(R, 0, 0, 6), brows: 'zorgen', mouth: 'golf', over: () => drop(150, 150, 1.2) },
  vastberaden: { label: 'Vastberaden', eyes: c => pupil(L, 0, 2, 7) + pupil(R, 0, 2, 7) + lid(L, 0.3, -3, c.cover) + lid(R, 0.3, 3, c.cover), brows: 'boos', mouth: 'recht' },
  oeps:        { label: 'Oeps', eyes: () => pupil(L, 0, 0, 6) + pupil(R, 0, 0, 6), brows: 'zorgen', mouth: 'tanden', over: () => drop(150, 150, 1.2) },
  sceptisch:   { label: 'Sceptisch', eyes: c => pupil(L, 7, 1, 6) + pupil(R, 7, 1, 6) + lid(L, 0.42, 0, c.cover), brows: 'sceptisch', mouth: 'recht' },
  kusje:       { label: 'Kusje', eyes: () => closedEye(L) + happyEye(R), brows: 'ontspannen', mouth: 'kus', over: () => heart(342, 228, 10) },
  ziek:        { label: 'Ziek', eyes: c => pupil(L, 0, 4, 5) + pupil(R, 0, 4, 5) + lid(L, 0.5, -3, c.cover) + lid(R, 0.5, 3, c.cover), brows: 'zorgen', mouth: 'kleineFrons', over: () => thermo() },
  feest:       { label: 'Feest', eyes: () => happyEye(L) + happyEye(R), brows: 'hoog', mouth: 'lach', top: () => partyHat(), over: () => confetti() },
  geslaagd:    { label: 'Geslaagd', eyes: () => starEye(L) + starEye(R), brows: 'hoog', mouth: 'open', top: () => gradCap() },
  neutraal:    { label: 'Neutraal', eyes: () => pupil(L, 0, 0, 6) + pupil(R, 0, 0, 6), brows: 'recht', mouth: 'recht' },
  ontroerd:    { label: 'Ontroerd', eyes: () => pupilHi(L, 0, 0, 10) + pupilHi(R, 0, 0, 10) + water(L) + water(R), brows: 'zorgen', mouth: 'klein' },
  ondeugend:   { label: 'Ondeugend', eyes: c => pupil(L, -6, 2, 6) + pupil(R, -6, 2, 6) + lid(L, 0.38, -2, c.cover) + lid(R, 0.38, 2, c.cover), brows: 'sceptischOm', mouth: 'kat' },
  'x-ogen':    { label: 'K.O.', eyes: () => xEye(L) + xEye(R), brows: 'zorgen', mouth: 'tong' },
  gefocust:    { label: 'Gefocust', eyes: () => squintEye(L, 1) + squintEye(R, -1), brows: 'boos', mouth: 'recht' },
};

const recolor = (s, c) => s.replace('#fcf1d1', c.page).replace('#fdc204', c.cover).replace('#e89d05', c.nose);

// anim (optioneel, voor de live-foto-loops): { body: transform, blink: 0-1, brow: dy, mouthDy, over: transform }
function build(key, c, anim = {}) {
  const e = E[key];
  const blinkLids = anim.blink > 0.01 ? [L, R].map(x => { const y = x.y - 17.2 + anim.blink * 34.4; return `<g clip-path="url(#clip${x.id})"><rect x="${x.x - 20}" y="${x.y - 20}" width="40" height="${y - x.y + 20}" fill="${c.cover}"/>` + (anim.blink < 0.99 ? `<path d="M${x.x - 20},${y} L${x.x + 20},${y}" stroke="#000" stroke-width="5.5"/>` : `<path d="M${x.x - 11},${x.y + 2} Q${x.x},${x.y + 8} ${x.x + 11},${x.y + 2}" fill="none" stroke="#000" stroke-width="5.5" stroke-linecap="round"/>`) + '</g>'; }).join('') : '';
  const tg = (t, inner) => t ? `<g transform="${t}">${inner}</g>` : inner;
  const body = recolor(base.page, c) + recolor(base.cover, c);
  const parts = [
    body,
    base.templeL,
    recolor(base.nose, c),
    e.noBridge ? '' : base.bridge,
    e.lensOff ? '' : lenses(),
    base.templeR,
    // ogen kunnen binnen de glazen rondkijken (anim.eye = [dx, dy]); geknipt op de glazen
    anim.eye && !e.lensOff ? `<g clip-path="url(#clipBoth)"><g transform="translate(${anim.eye[0]},${anim.eye[1]})">${e.eyes(c)}</g></g>` : e.eyes(c),
    blinkLids,
    tg(anim.mouth ? `translate(240,247) scale(${anim.mouth[0]},${anim.mouth[1]}) translate(-240,-247)` : '', MOUTH[e.mouth]),
    e.underEyes ? e.underEyes(c) : '',
    tg(anim.brow || anim.browTilt ? `translate(0,${anim.brow || 0}) rotate(${anim.browTilt || 0} 240 155)` : '', BROWS[e.brows]),
    base.hair,
    e.top ? e.top(c) : '',
  ];
  const over = e.over ? tg(anim.over, e.over(c)) : '';
  const defs = `<defs>${[L, R].map(x => `<clipPath id="clip${x.id}"><circle cx="${x.x}" cy="${x.y}" r="17.2"/></clipPath>`).join('')}<clipPath id="clipBoth">${[L, R].map(x => `<circle cx="${x.x}" cy="${x.y}" r="17.2"/>`).join('')}</clipPath></defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="115 10 270 270">` +
    `<title>Loek – ${e.label}</title>${defs}` +
    `<g fill-rule="nonzero" stroke-miterlimit="10">${tg(anim.body, parts.join(''))}${over}</g></svg>\n`;
}

module.exports = { P, base, COLORS, MOUTH, BROWS, recolor, L, R, D, E, build };
if (require.main === module) {
const out = path.join(ROOT, 'svg');
let n = 0;
for (const [cname, c] of Object.entries(COLORS)) {
  fs.mkdirSync(path.join(out, cname), { recursive: true });
  for (const key of Object.keys(E)) {
    fs.writeFileSync(path.join(out, cname, `loek-${key}.svg`), build(key, c));
    n++;
  }
}
fs.writeFileSync(path.join(ROOT, 'manifest.json'), JSON.stringify({
  colors: Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, v.cover])),
  expressions: Object.fromEntries(Object.entries(E).map(([k, v]) => [k, v.label])),
}, null, 2));
console.log(`${n} SVG's geschreven (${Object.keys(E).length} uitdrukkingen x ${Object.keys(COLORS).length} kleuren)`);

// Overzichtspagina met de gegevens erin, zodat hij ook werkt als je hem direct opent (file://)
const data = JSON.stringify({ colors: Object.keys(COLORS), expressions: Object.fromEntries(Object.entries(E).map(([k, v]) => [k, v.label])) });
fs.writeFileSync(path.join(ROOT, 'preview.html'), `<!doctype html><meta charset="utf-8"><title>Loek expressies</title>
<style>body{font-family:system-ui,sans-serif;background:#f6f3ea;margin:16px;color:#222}h2{margin:24px 0 8px;text-transform:capitalize}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}
figure{margin:0;background:#fff;border-radius:12px;padding:6px;text-align:center;font-size:12px}img{width:100%;display:block}
select{font-size:16px;padding:4px}</style>
<h1>Loek – gezichtsuitdrukkingen</h1>
<label>Kleur: <select id="k"></select></label> <label><input type="checkbox" id="all"> alle kleuren</label>
<div id="out"></div>
<script>
const m=${data};
const k=document.getElementById('k'),all=document.getElementById('all'),out=document.getElementById('out');
for(const c of m.colors)k.add(new Option(c,c));
const render=()=>{out.innerHTML='';for(const c of all.checked?m.colors:[k.value]){
 out.insertAdjacentHTML('beforeend','<h2>'+c+'</h2><div class="grid">'+Object.entries(m.expressions).map(([e,l])=>'<figure><img src="svg/'+c+'/loek-'+e+'.svg" alt="'+l+'"><figcaption>'+l+'</figcaption></figure>').join('')+'</div>');}};
k.onchange=all.onchange=render;render();
</script>
`);
}
