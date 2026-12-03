// UI-schermen voor telefoon/laptop als CanvasTextures (Loek-it-up + generieke "StudyGo").
// Alles wordt deterministisch getekend: draw(phase) met phase 0..1.
import * as THREE from 'three';

// ---------- assets ----------
const ROOT = new URL('../../../../../', import.meta.url);            // repo-root (vanuit web/js/)
const R = p => new URL(p, ROOT).href;
const FONT = 'Rubik, "Segoe UI", Tahoma, Geneva, Verdana, sans-serif';
const PLAIN = 'Arial, Helvetica, sans-serif';
const MASCOTS = ['blij', 'lachen', 'knipoog', 'cool', 'trots', 'feest', 'geslaagd', 'vastberaden', 'gefocust', 'wauw', 'denken'];
const A = { logo: null, m: {} };

function loadImg(src) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => { console.warn('ui.js: kon niet laden', src); res(null); };
    im.src = src;
  });
}
let _loading = null;
export function loadUiAssets() {
  if (_loading) return _loading;
  const fonts = [
    new FontFace('Rubik', `url("${new URL('../fonts/Rubik-VariableFont_wght.ttf', import.meta.url).href}")`, { weight: '300 900' }),
    new FontFace('FA6', `url("${R('fonts/fontawesome/webfonts/fa-solid-900.woff2')}")`, { weight: '900' }),
  ].map(f => f.load().then(ff => { document.fonts.add(ff); }).catch(e => console.warn('ui.js font', e)));
  _loading = Promise.all([
    ...fonts,
    loadImg(R('images/logo.svg')).then(i => { A.logo = i; }),
    ...MASCOTS.map(n => loadImg(R(`images/loek-expressies/png/geel/loek-${n}.png`)).then(i => { A.m[n] = i; })),
  ]).then(() => true);
  return _loading;
}

// ---------- kleuren ----------
const C = {
  y: '#FFD93D', yd: '#F5C800', yl: '#FFF3B8', or: '#FF8C42', br: '#6D4C41',
  cream: '#FFFEF7', bg: '#FFF9E6', ink: '#2D2A26', mid: '#5C5650', light: '#8C8680',
  ok: '#4CAF50', okl: '#E8F5E9', okd: '#2e7d32', err: '#E53935', errl: '#FFEBEE',
  red: '#ef3b3b', turq: '#22c7d6', line: '#eee8d8', white: '#fff',
};

// ---------- woordenlijsten ----------
const LISTS = {
  fr: {
    title: 'Frans H3', lang: 'fr', from: 'French', to: 'Dutch', label: 'FRENCH', count: 48, done: 32, accents: ['é', 'è', 'ê', 'ë', 'ç', 'à'],
    words: [['le chien', 'de hond'], ['la bibliothèque', 'de bibliotheek'], ['la maison', 'het huis'], ['le vélo', 'de fiets'], ['la fenêtre', 'het raam'],
      ['la pomme', 'de appel'], ["l'écureuil", 'de eekhoorn'], ['la grenouille', 'de kikker'], ['le pamplemousse', 'de grapefruit'], ['la cuisine', 'de keuken'],
      ['la chaise', 'de stoel'], ['le fromage', 'de kaas']],
  },
  de: {
    title: 'Duits Kapitel 4', lang: 'de', from: 'German', to: 'Dutch', label: 'GERMAN', count: 36, done: 21, accents: ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ü'],
    words: [['der Hund', 'de hond'], ['das Fahrrad', 'de fiets'], ['die Schule', 'de school'], ['das Brötchen', 'het broodje'], ['der Schlüssel', 'de sleutel'],
      ['die Straße', 'de straat'], ['das Eichhörnchen', 'de eekhoorn'], ['der Kühlschrank', 'de koelkast'], ['die Tür', 'de deur'], ['das Fenster', 'het raam'],
      ['der Stuhl', 'de stoel'], ['die Küche', 'de keuken']],
  },
  en: {
    title: 'English Unit 2', lang: 'en', from: 'English', to: 'Dutch', label: 'ENGLISH', count: 52, done: 40, accents: ['é', 'ë', 'ï', 'ä', 'ö', 'ü'],
    words: [['the squirrel', 'de eekhoorn'], ['the library', 'de bibliotheek'], ['the kitchen', 'de keuken'], ['the bicycle', 'de fiets'], ['the window', 'het raam'],
      ['the homework', 'het huiswerk'], ['the neighbour', 'de buurman'], ['the weather', 'het weer'], ['the chair', 'de stoel'], ['the cheese', 'de kaas'],
      ['the frog', 'de kikker'], ['the key', 'de sleutel']],
  },
};
function pickList(o = {}) {
  if (o.lang && LISTS[o.lang]) return { ...LISTS[o.lang], ...(o.title ? { title: o.title } : {}) };
  const t = (o.title || '').toLowerCase();
  if (t.includes('duits') || t.includes('german') || t.includes('deutsch')) return { ...LISTS.de, title: o.title };
  if (t.includes('engl')) return { ...LISTS.en, title: o.title };
  return { ...LISTS.fr, ...(o.title ? { title: o.title } : {}) };
}

// ---------- helpers ----------
const cl = v => Math.min(1, Math.max(0, v));
const prog = (p, a, d) => cl((p - a) / d);
const lerp = (a, b, t) => a + (b - a) * t;
const eOut = x => 1 - Math.pow(1 - x, 3);
const eIn = x => x * x * x;
const eIO = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eBack = x => { const c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const f = (w, s, fam = FONT) => `${w} ${s}px ${fam}`;
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function box(ctx, x, y, w, h, r, fill, { sh = 0, stroke = null, lw = 3, shColor = 'rgba(45,42,38,.16)' } = {}) {
  ctx.save();
  if (sh) { ctx.shadowColor = shColor; ctx.shadowBlur = 22 * sh; ctx.shadowOffsetY = 7 * sh; }
  rr(ctx, x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.restore();
  if (stroke) { ctx.save(); rr(ctx, x, y, w, h, r); ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); ctx.restore(); }
}
function circle(ctx, cx, cy, r, fill, { sh = 0, stroke = null, lw = 3 } = {}) {
  ctx.save();
  if (sh) { ctx.shadowColor = 'rgba(45,42,38,.18)'; ctx.shadowBlur = 20 * sh; ctx.shadowOffsetY = 6 * sh; }
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.restore();
  if (stroke) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
}
function text(ctx, s, x, y, { font = f(600, 24), color = C.ink, align = 'left', base = 'middle', maxW = 0, ls = 0, alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
  ctx.letterSpacing = ls + 'px';
  if (maxW) {
    const w = ctx.measureText(s).width;
    if (w > maxW) { const m = /(\d+(?:\.\d+)?)px/.exec(font); ctx.font = font.replace(m[0], (parseFloat(m[1]) * maxW / w).toFixed(1) + 'px'); }
  }
  ctx.fillText(s, x, y);
  const w = ctx.measureText(s).width;
  ctx.restore();
  return w;
}
function measure(ctx, s, font, ls = 0) { ctx.save(); ctx.font = font; ctx.letterSpacing = ls + 'px'; const w = ctx.measureText(s).width; ctx.restore(); return w; }
const IC = {
  fire: '', bolt: '', keyboard: '', clone: '', link: '', stopwatch: '', check: '', x: '',
  speaker: '', house: '', book: '', layers: '', trophy: '', star: '', chart: '', gear: '',
  plus: '+', play: '', arrow: '', user: '', signal: '', wifi: '', battery: '', lock: '',
  hand: '', rotate: '', clipboard: '', chevron: '', bars: '', search: '', bell: '',
};
function icon(ctx, name, x, y, size, color = C.ink, align = 'center') {
  ctx.save(); ctx.font = `900 ${size}px FA6`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(IC[name] ?? name, x, y); ctx.restore();
}
function img(ctx, im, cx, cy, size, { rot = 0, alpha = 1, sx = 1 } = {}) {
  if (!im) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(sx, 1);
  const w = size * im.naturalWidth / im.naturalHeight;
  ctx.drawImage(im, -w / 2, -size / 2, w, size); ctx.restore();
}
// logo: (cx,cy) midden, h = hoogte
function logo(ctx, cx, cy, h, { rot = 0, shadow = false } = {}) {
  if (!A.logo) { circle(ctx, cx, cy, h / 2, C.y, { stroke: '#000', lw: h * .05 }); return; }
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
  if (shadow) { ctx.shadowColor = 'rgba(45,42,38,.25)'; ctx.shadowBlur = h * .08; ctx.shadowOffsetY = h * .04; }
  const w = h * 176.01 / 208.13; ctx.drawImage(A.logo, -w / 2, -h / 2, w, h); ctx.restore();
}
// woordmerk "Loek it Up"; x = links (align left) of midden (center); y = middellijn
function wordmark(ctx, x, y, size, { align = 'left', color = C.ink, up = C.yd, upStroke = null, maxW = 0, weight = 800 } = {}) {
  let s = size;
  const ls = -0.03 * s;
  const fullW = () => measure(ctx, 'Loek it Up', f(weight, s), -0.03 * s);
  if (maxW && fullW() > maxW) s = s * maxW / fullW();
  const font = f(weight, s), lsp = -0.03 * s;
  const wa = measure(ctx, 'Loek it ', font, lsp), wb = measure(ctx, 'Up', font, lsp);
  const x0 = align === 'center' ? x - (wa + wb) / 2 : x;
  text(ctx, 'Loek it ', x0, y, { font, color, ls: lsp, base: 'middle' });
  if (upStroke) {
    ctx.save(); ctx.font = font; ctx.letterSpacing = lsp + 'px'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = s * .12; ctx.strokeStyle = upStroke; ctx.strokeText('Up', x0 + wa, y); ctx.restore();
  }
  text(ctx, 'Up', x0 + wa, y, { font, color: up, ls: lsp, base: 'middle' });
  return wa + wb;
}
function flag(ctx, lang, x, y, w, h, r = 10) {
  ctx.save(); rr(ctx, x, y, w, h, r); ctx.clip();
  if (lang === 'fr') {
    ['#0055A4', '#fff', '#EF4135'].forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x + i * w / 3, y, w / 3 + 1, h); });
  } else if (lang === 'nl') {
    ['#AE1C28', '#fff', '#21468B'].forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x, y + i * h / 3, w, h / 3 + 1); });
  } else if (lang === 'de') {
    ['#1a1a1a', '#DD0000', '#FFCE00'].forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x, y + i * h / 3, w, h / 3 + 1); });
  } else {
    ctx.fillStyle = '#012169'; ctx.fillRect(x, y, w, h);
    const ln = (lw, c) => { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.moveTo(x + w, y); ctx.lineTo(x, y + h); ctx.stroke(); };
    ln(h * .3, '#fff'); ln(h * .11, '#C8102E');
    ctx.fillStyle = '#fff'; ctx.fillRect(x + w / 2 - h * .17, y, h * .34, h); ctx.fillRect(x, y + h / 2 - h * .17, w, h * .34);
    ctx.fillStyle = '#C8102E'; ctx.fillRect(x + w / 2 - h * .1, y, h * .2, h); ctx.fillRect(x, y + h / 2 - h * .1, w, h * .2);
  }
  ctx.restore();
  ctx.save(); rr(ctx, x, y, w, h, r); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.stroke(); ctx.restore();
}

// ---------- gedeelde telefoon-onderdelen ----------
const PW = 540, PH = 1170;
function statusBar(ctx, W, light = false) {
  const c = light ? '#fff' : C.ink;
  text(ctx, '9:41', 44, 30, { font: f(700, 24), color: c });
  icon(ctx, 'signal', W - 128, 30, 18, c); icon(ctx, 'wifi', W - 94, 30, 18, c); icon(ctx, 'battery', W - 52, 30, 20, c);
}
// witte app-balk met logo + woordmerk (altijd herkenbaar)
function topBar(ctx, { y = 54, h = 108, right = 'streak', streak = 12 } = {}) {
  ctx.save(); ctx.shadowColor = 'rgba(45,42,38,.12)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, y, PW, h); ctx.restore();
  logo(ctx, 62, y + h / 2, 82);
  wordmark(ctx, 112, y + h / 2 + 2, 42);
  if (right === 'streak') {
    box(ctx, PW - 118, y + h / 2 - 27, 96, 54, 27, '#FFF1E6');
    icon(ctx, 'fire', PW - 92, y + h / 2, 26, C.or);
    text(ctx, String(streak), PW - 74, y + h / 2 + 1, { font: f(800, 28), color: C.ink });
  }
  return y + h;
}
function subBar(ctx, y, cur, total, { x0 = 28, x1 = PW - 28, fillC = C.y } = {}) {
  box(ctx, x0, y - 26, 52, 52, 14, '#fff', { sh: .5 });
  icon(ctx, 'x', x0 + 26, y, 24, C.mid);
  const lbl = `${cur}/${total}`;
  const lw = measure(ctx, lbl, f(700, 24));
  const bx = x0 + 70, bw = x1 - bx - lw - 18;
  box(ctx, bx, y - 8, bw, 16, 8, C.line);
  box(ctx, bx, y - 8, Math.max(16, bw * cur / total), 16, 8, fillC);
  text(ctx, lbl, x1, y + 1, { font: f(700, 24), color: C.mid, align: 'right' });
}
function pill(ctx, cx, cy, label, ic, { bg = C.yl, color = '#8a6d00', size = 22, h = 46 } = {}) {
  const tw = measure(ctx, label, f(700, size));
  const w = tw + (ic ? size * 1.6 : 0) + 36;
  box(ctx, cx - w / 2, cy - h / 2, w, h, 12, bg);
  let x = cx - w / 2 + 18;
  if (ic) { icon(ctx, ic, x + size * .55, cy, size * .9, color); x += size * 1.6; }
  text(ctx, label, x, cy + 1, { font: f(700, size), color });
  return w;
}
function confetti(ctx, W, H, phase, { n = 90, seed = 11, burst = 0 } = {}) {
  const r = rng(seed);
  const cols = [C.red, '#3d8bff', C.turq, C.ok, '#9b6bff', '#ff7eb6', C.ink, C.or, '#fff'];
  for (let i = 0; i < n; i++) {
    const x0 = r() * W, sp = .35 + r() * .5, y0 = r(), w = 12 + r() * 12, h = w * (.4 + r() * .4), rs = (r() - .5) * 18, sw = r() * 6.28;
    const tt = phase * sp * 1.6 + y0;
    const y = ((tt % 1.15) - .1) * H;
    const x = x0 + Math.sin(tt * 9 + sw) * 18;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rs * tt); ctx.scale(1, Math.cos(tt * 14 + sw));
    ctx.fillStyle = cols[i % cols.length];
    if (i % 4 === 0) { ctx.beginPath(); ctx.arc(0, 0, w * .35, 0, 6.28); ctx.fill(); } else ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
}
function bgFill(ctx, W, H, c) { ctx.fillStyle = c; ctx.fillRect(0, 0, W, H); }

// typ-oefening (gedeeld door telefoon + laptop). Geeft {ok, n} terug.
function typingCard(ctx, x, y, w, h, list, idx, phase, s = 1) {
  const [q, a] = list.words[idx % list.words.length];
  const ts = .08, te = .6, okAt = .7;
  const n = phase < ts ? 0 : Math.min(a.length, Math.floor((phase - ts) / (te - ts) * a.length) + 1);
  const ok = phase >= okAt;
  box(ctx, x, y, w, h, 28 * s, '#fff', { sh: s });
  const cx = x + w / 2;
  pill(ctx, cx, y + 52 * s, 'Type', 'keyboard', { size: 22 * s, h: 46 * s });
  const dirW = measure(ctx, `${list.from} → ${list.to}`, f(600, 22 * s)) + 46 * s;
  flag(ctx, list.lang, cx - dirW / 2, y + 96 * s, 34 * s, 24 * s, 5 * s);
  text(ctx, `${list.from} → ${list.to}`, cx - dirW / 2 + 46 * s, y + 109 * s, { font: f(600, 22 * s), color: C.light });
  const qw = text(ctx, q, cx - 20 * s, y + 182 * s, { font: f(800, 58 * s), align: 'center', maxW: w - 120 * s, ls: -1 * s });
  icon(ctx, 'speaker', cx - 20 * s + qw / 2 + 32 * s, y + 182 * s, 28 * s, C.light);
  // invoer
  const ix = x + 28 * s, iy = y + 236 * s, iw = w - 56 * s, ih = 92 * s;
  if (!ok) {
    box(ctx, ix - 5 * s, iy - 5 * s, iw + 10 * s, ih + 10 * s, 22 * s, 'rgba(255,217,61,.35)');
    box(ctx, ix, iy, iw, ih, 18 * s, '#fff', { stroke: C.y, lw: 4 * s });
  } else {
    const k = prog(phase, okAt, .12);
    box(ctx, ix - 5 * s, iy - 5 * s, iw + 10 * s, ih + 10 * s, 22 * s, 'rgba(76,175,80,.22)');
    box(ctx, ix, iy, iw, ih, 18 * s, C.okl, { stroke: C.ok, lw: 4 * s });
    const r0 = lerp(4, 24, eBack(k)) * s;
    circle(ctx, ix + iw - 46 * s, iy + ih / 2, r0, C.ok);
    if (k > .3) icon(ctx, 'check', ix + iw - 46 * s, iy + ih / 2, 22 * s, '#fff');
  }
  const typed = a.slice(0, n);
  const tcx = cx - (ok ? 26 * s : 0);
  const tw = text(ctx, typed, tcx, iy + ih / 2 + 2 * s, { font: f(700, 40 * s), align: 'center', color: ok ? C.okd : C.ink, maxW: iw - 120 * s });
  if (!ok && (n < a.length || Math.floor(phase * 16) % 2 === 0)) {
    ctx.fillStyle = C.ink; ctx.fillRect(cx + tw / 2 + 3 * s, iy + ih / 2 - 22 * s, 3 * s, 44 * s);
  }
  // accenttekens
  const cw = 52 * s, gap = 12 * s, tot = 6 * cw + 5 * gap;
  list.accents.forEach((ch, i) => {
    const bx = cx - tot / 2 + i * (cw + gap);
    box(ctx, bx, iy + ih + 26 * s, cw, 50 * s, 12 * s, '#fff', { sh: .45 * s, stroke: C.line, lw: 2 * s });
    text(ctx, ch, bx + cw / 2, iy + ih + 52 * s, { font: f(700, 26 * s), align: 'center' });
  });
  // knop / feedback
  const by = iy + ih + 104 * s, bh = 76 * s;
  const press = (() => { const b = prog(phase, okAt - .06, .06); return b > 0 && b < 1 ? Math.sin(b * Math.PI) : 0; })();
  if (!ok) {
    ctx.save(); ctx.translate(cx, by + bh / 2); ctx.scale(1 - press * .05, 1 - press * .05);
    box(ctx, -iw / 2, -bh / 2, iw, bh, 18 * s, C.y, { sh: .5 * s });
    icon(ctx, 'check', -52 * s, 0, 26 * s, C.ink);
    text(ctx, 'Check', -26 * s, 2 * s, { font: f(800, 32 * s) });
    ctx.restore();
  } else {
    const k = prog(phase, okAt, .15);
    ctx.save(); ctx.globalAlpha = k; ctx.translate(cx, by + bh / 2); ctx.scale(lerp(.85, 1, eBack(k)), lerp(.85, 1, eBack(k)));
    box(ctx, -iw / 2, -bh / 2, iw, bh, 18 * s, C.ok);
    icon(ctx, 'check', -iw / 2 + 40 * s, 0, 28 * s, '#fff');
    text(ctx, 'Correct!', -iw / 2 + 70 * s, 2 * s, { font: f(800, 34 * s), color: '#fff' });
    const xk = prog(phase, okAt + .05, .15);
    box(ctx, iw / 2 - 138 * s, -24 * s, 120 * s, 48 * s, 24 * s, `rgba(255,255,255,${.95 * xk})`);
    text(ctx, '+10 XP', iw / 2 - 78 * s, 2 * s, { font: f(900, 24 * s), color: C.okd, align: 'center', alpha: xk });
    ctx.restore();
  }
  return { ok, n };
}

// ---------- telefoon-schermen ----------
function sHome(ctx, ph, o) {
  bgFill(ctx, PW, PH, C.cream);
  // kop
  ctx.save(); ctx.shadowColor = 'rgba(45,42,38,.12)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 4; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, PW, 200); ctx.restore();
  statusBar(ctx, PW);
  logo(ctx, 92, 128, 120, { rot: Math.sin(ph * Math.PI * 4) * .04 });
  wordmark(ctx, 168, 130, 64, { maxW: 350 });
  // hero
  box(ctx, 24, 226, 492, 236, 32, C.y, { sh: .8 });
  text(ctx, 'Hi Sam!', 54, 286, { font: f(800, 50), ls: -1 });
  text(ctx, 'Ready to study?', 54, 334, { font: f(600, 28), color: 'rgba(45,42,38,.72)' });
  box(ctx, 52, 372, 218, 62, 31, '#fff', { sh: .4 });
  const fl = 1 + Math.sin(ph * Math.PI * 8) * .08;
  ctx.save(); ctx.translate(92, 403); ctx.scale(fl, fl); icon(ctx, 'fire', 0, 0, 30, C.or); ctx.restore();
  text(ctx, `${o.streak ?? 12} days`, 118, 405, { font: f(800, 30) });
  img(ctx, A.m.blij, 408, 342 + Math.sin(ph * Math.PI * 2) * 5, 230, { rot: -.06 });
  // lijsten
  text(ctx, 'My lists', 30, 512, { font: f(800, 36), ls: -.5 });
  pill(ctx, PW - 84, 512, 'New', 'plus', { size: 22, h: 46 });
  const press = prog(ph, .6, .1) * (1 - prog(ph, .8, .1));
  ['fr', 'de', 'en'].forEach((k, i) => {
    const L = LISTS[k], y = 552 + i * 152;
    ctx.save();
    if (i === 0 && press > 0) { ctx.translate(PW / 2, y + 66); ctx.scale(1 - press * .03, 1 - press * .03); ctx.translate(-PW / 2, -y - 66); }
    box(ctx, 24, y, 492, 132, 26, '#fff', { sh: .7, stroke: i === 0 && press > 0 ? `rgba(255,217,61,${press})` : null, lw: 5 });
    flag(ctx, k, 44, y + 36, 84, 60, 12);
    text(ctx, L.title, 148, y + 44, { font: f(800, 32), maxW: 260, ls: -.5 });
    text(ctx, `${L.count} words · ${L.from}`, 148, y + 80, { font: f(500, 22), color: C.light });
    box(ctx, 148, y + 102, 250, 12, 6, C.line);
    box(ctx, 148, y + 102, 250 * L.done / L.count, 12, 6, C.yd);
    circle(ctx, 462, y + 66, 34, C.y);
    icon(ctx, 'play', 465, y + 66, 26, C.ink);
    ctx.restore();
  });
  // dagdoel
  const goal = 14 + Math.round(4 * eOut(prog(ph, .2, .5)));
  icon(ctx, 'trophy', 44, 1008, 24, C.yd);
  text(ctx, 'Daily goal', 66, 1009, { font: f(700, 22), color: C.mid });
  box(ctx, 200, 1002, 220, 14, 7, C.line); box(ctx, 200, 1002, 220 * goal / 20, 14, 7, C.ok);
  text(ctx, `${goal}/20`, 512, 1009, { font: f(800, 22), color: C.mid, align: 'right' });
  // navigatie
  ctx.save(); ctx.shadowColor = 'rgba(45,42,38,.1)'; ctx.shadowBlur = 16; ctx.fillStyle = '#fff'; ctx.fillRect(0, 1052, PW, 118); ctx.restore();
  ['house', 'book', 'chart', 'user'].forEach((ic, i) => {
    const cx = 68 + i * 135;
    if (i === 0) box(ctx, cx - 50, 1078, 100, 58, 29, C.y);
    icon(ctx, ic, cx, 1107, 32, i === 0 ? C.ink : C.light);
  });
}

function sCards(ctx, ph, o) {
  const L = pickList(o), idx = o.index ?? 0;
  bgFill(ctx, PW, PH, C.bg); statusBar(ctx, PW); topBar(ctx);
  subBar(ctx, 206, 5 + idx, L.count);
  pill(ctx, 120, 274, 'Flashcards', 'clone', { size: 22 });
  const tw = measure(ctx, L.title, f(700, 22));
  flag(ctx, L.lang, PW - 28 - tw - 46, 262, 34, 24, 5);
  text(ctx, L.title, PW - 28, 275, { font: f(700, 22), color: C.mid, align: 'right' });

  const X = 40, Y = 322, CW = 460, CH = 540;
  const sw = prog(ph, .68, .3);
  const face = (word, back) => {
    box(ctx, X, Y, CW, CH, 34, back ? C.yl : '#fff', { sh: 1.1, stroke: back ? C.y : null, lw: 4 });
    const lbl = back ? L.to.toUpperCase() : L.label;
    const lw = measure(ctx, lbl, f(800, 22), 3);
    flag(ctx, back ? 'nl' : L.lang, X + CW / 2 - (lw + 46) / 2, Y + 50, 34, 24, 5);
    text(ctx, lbl, X + CW / 2 - (lw + 46) / 2 + 46, Y + 63, { font: f(800, 22), color: C.light, ls: 3 });
    text(ctx, word, X + CW / 2, Y + CH / 2 - 10, { font: f(800, 66), align: 'center', maxW: CW - 70, ls: -1.5 });
    if (!back) {
      icon(ctx, 'rotate', X + CW / 2 - 70, Y + CH - 56, 22, C.light);
      text(ctx, 'Tap to flip', X + CW / 2 - 50, Y + CH - 55, { font: f(600, 24), color: C.light });
    } else {
      img(ctx, A.m.knipoog, X + CW - 74, Y + CH - 74, 110, { rot: .1 });
    }
  };
  // stapel
  ctx.save(); ctx.translate(PW / 2, Y + CH); ctx.scale(.88, .88); ctx.translate(-PW / 2, -(Y + CH) + 60);
  box(ctx, X, Y, CW, CH, 34, '#fff', { sh: .6 }); ctx.restore();
  ctx.save(); const ns = lerp(.94, 1, eOut(sw)); ctx.translate(PW / 2, Y + CH); ctx.scale(ns, ns); ctx.translate(-PW / 2, -(Y + CH) + lerp(30, 0, eOut(sw)));
  face(L.words[(idx + 1) % L.words.length][0], false); ctx.restore();
  // hoofdkaart
  const fp = prog(ph, .12, .36), ang = eIO(fp) * Math.PI, sx = Math.max(.02, Math.abs(Math.cos(ang)));
  const back = fp >= .5;
  ctx.save();
  ctx.translate(PW / 2 + eIn(sw) * 640, Y + CH + 200); ctx.rotate(sw * .45); ctx.translate(-PW / 2, -(Y + CH + 200));
  ctx.translate(PW / 2, 0); ctx.scale(sx, 1 + (1 - sx) * .04); ctx.translate(-PW / 2, 0);
  face(back ? L.words[idx % L.words.length][1] : L.words[idx % L.words.length][0], back);
  const st = prog(ph, .62, .08);
  if (st > 0) {
    ctx.save(); ctx.globalAlpha = st; ctx.translate(X + 120, Y + 130); ctx.rotate(-.25);
    rr(ctx, -100, -38, 200, 76, 14); ctx.lineWidth = 7; ctx.strokeStyle = C.ok; ctx.stroke();
    text(ctx, 'GOT IT', 0, 3, { font: f(900, 40), color: C.ok, align: 'center', ls: 2 }); ctx.restore();
  }
  ctx.restore();
  // knoppen
  const g = prog(ph, .6, .1) * (1 - prog(ph, .9, .1));
  circle(ctx, 170, 950, 62, C.errl, { sh: .6 }); icon(ctx, 'x', 170, 950, 46, C.err);
  ctx.save(); ctx.translate(370, 950); ctx.scale(1 + g * .1, 1 + g * .1);
  circle(ctx, 0, 0, 62, g > .3 ? C.ok : C.okl, { sh: .6 }); icon(ctx, 'check', 0, 0, 46, g > .3 ? '#fff' : C.ok); ctx.restore();
  text(ctx, 'Still learning', 170, 1050, { font: f(700, 24), color: C.mid, align: 'center' });
  text(ctx, 'Got it', 370, 1050, { font: f(700, 24), color: C.mid, align: 'center' });
}

function sTyping(ctx, ph, o) {
  const L = pickList(o), idx = o.index ?? 1;
  bgFill(ctx, PW, PH, C.bg); statusBar(ctx, PW); topBar(ctx);
  const ok = ph >= .7;
  subBar(ctx, 206, 41 + (ok ? 1 : 0), L.count + 39);
  typingCard(ctx, 28, 252, 484, 536, L, idx, ph);
  const k = prog(ph, .7, .25);
  if (!ok) img(ctx, A.m.gefocust, 270, 990, 290, { rot: Math.sin(ph * 30) * .02 });
  else img(ctx, A.m.lachen, 270, 990 - eOut(k) * 14, 290 * lerp(.85, 1, eBack(k)), { rot: lerp(-.1, .04, eOut(k)) });
}

function sNoodstop(ctx, ph, o) {
  const L = pickList(o);
  bgFill(ctx, PW, PH, C.red); statusBar(ctx, PW, true); topBar(ctx);
  circle(ctx, 80, 246, 46, C.y, { sh: .6 });
  icon(ctx, 'bolt', 80, 246, 46, C.ink);
  text(ctx, 'Emergency Cram', 144, 232, { font: f(800, 44), color: '#fff', maxW: 370, ls: -1 });
  text(ctx, 'Your 10 hardest words', 144, 274, { font: f(600, 24), color: '#ffe3e3' });
  const hard = [6, 7, 8, 1, 4].map(i => L.words[i]);
  const wrong = [5, 4, 4, 3, 3];
  let fixed = 0;
  hard.forEach(([a, b], i) => {
    const p = prog(ph, i * .07, .2);
    const y = 330 + i * 122 + (1 - eOut(p)) * 40;
    const fx = i < 4 && ph >= .45 + i * .12;
    if (fx) fixed++;
    const fk = fx ? prog(ph, .45 + i * .12, .08) : 0;
    ctx.save(); ctx.globalAlpha = cl(p * 3);
    ctx.translate(PW / 2, y + 52); ctx.scale(1 + Math.sin(fk * Math.PI) * .04, 1 + Math.sin(fk * Math.PI) * .04); ctx.translate(-PW / 2, -y - 52);
    box(ctx, 28, y, 484, 104, 22, '#fff', { sh: 1, shColor: 'rgba(80,10,10,.25)' });
    circle(ctx, 76, y + 52, 26, fx ? C.ok : C.red);
    if (fx) icon(ctx, 'check', 76, y + 52, 22, '#fff');
    else text(ctx, String(i + 1), 76, y + 53, { font: f(800, 26), color: '#fff', align: 'center' });
    text(ctx, a, 120, y + 38, { font: f(700, 32), maxW: 230, ls: -.5 });
    text(ctx, b, 120, y + 74, { font: f(500, 22), color: C.mid });
    const chip = fx ? 'Got it!' : `${wrong[i]}× wrong`;
    const cw = measure(ctx, chip, f(800, 20)) + 28;
    box(ctx, 492 - cw, y + 34, cw, 38, 19, fx ? C.okl : C.errl);
    text(ctx, chip, 492 - cw / 2, y + 54, { font: f(800, 20), color: fx ? C.okd : C.err, align: 'center' });
    ctx.restore();
  });
  text(ctx, `${fixed}/10`, 40, 1012, { font: f(900, 76), color: '#fff', ls: -2 });
  text(ctx, 'words fixed', 42, 1066, { font: f(700, 26), color: '#ffe3e3' });
  img(ctx, A.m.vastberaden, 410, 1030 + Math.sin(ph * Math.PI * 4) * 4, 240, { rot: .06 });
}

function sKoppel(ctx, ph, o) {
  const L = pickList(o);
  bgFill(ctx, PW, PH, C.turq); statusBar(ctx, PW); topBar(ctx);
  icon(ctx, 'link', 50, 232, 34, C.ink);
  text(ctx, 'Match Race', 80, 232, { font: f(800, 44), ls: -1 });
  const secs = 45 - Math.floor(ph * 15);
  box(ctx, PW - 158, 204, 130, 56, 28, '#fff', { sh: .5 });
  icon(ctx, 'stopwatch', PW - 126, 232, 26, secs <= 33 ? C.err : C.ink);
  text(ctx, `0:${String(secs).padStart(2, '0')}`, PW - 104, 234, { font: f(800, 28), color: secs <= 33 ? C.err : C.ink });
  const pairs = L.words.slice(0, 6);
  const tiles = [];
  pairs.forEach(([a, b], i) => { tiles.push({ t: a, p: i }, { t: b, p: i }); });
  const order = [3, 8, 0, 11, 5, 2, 9, 6, 1, 10, 4, 7];
  const MT = [.12, .32, .52, .72];
  const matchOf = p => p < 4 ? MT[p] : 9;
  let matched = 0; MT.forEach(t => { if (ph >= t) matched++; });
  // voortgang
  box(ctx, 28, 290, 400, 16, 8, 'rgba(255,255,255,.5)');
  box(ctx, 28, 290, Math.max(16, 400 * matched / 6), 16, 8, '#fff');
  text(ctx, `${matched}/6`, PW - 28, 299, { font: f(800, 26), align: 'right' });
  const TW = 152, TH = 126, G = 14, X0 = 28, Y0 = 336;
  order.forEach((ti, k) => {
    const T = tiles[ti], col = k % 3, row = Math.floor(k / 3);
    const x = X0 + col * (TW + G), y = Y0 + row * (TH + G);
    const tm = matchOf(T.p);
    const sel = ph >= tm - .08 && ph < tm && T.t === pairs[T.p][0];
    const done = ph >= tm;
    const out = done ? prog(ph, tm + .07, .07) : 0;
    if (out >= 1) { box(ctx, x, y, TW, TH, 18, 'rgba(255,255,255,.22)'); return; }
    const pop = done ? Math.sin(prog(ph, tm, .07) * Math.PI) * .08 : 0;
    const sc = (1 + pop) * (1 - eIn(out));
    ctx.save(); ctx.translate(x + TW / 2, y + TH / 2); ctx.scale(sc, sc);
    box(ctx, -TW / 2, -TH / 2, TW, TH, 18, done ? C.ok : sel ? C.yl : '#fff', { sh: .6, stroke: sel ? C.y : done ? C.ok : null, lw: 5 });
    const words = T.t.split(' ');
    const lines = T.t.length > 10 && words.length > 1 ? [words[0], words.slice(1).join(' ')] : [T.t];
    lines.forEach((ln, li) => text(ctx, ln, 0, (li - (lines.length - 1) / 2) * 32 + 2, { font: f(700, 28), color: done ? '#fff' : C.ink, align: 'center', maxW: TW - 18 }));
    ctx.restore();
  });
  img(ctx, A.m.lachen, 270, 1030 + Math.sin(ph * Math.PI * 4) * 5, 250);
}

function sList(ctx, ph, o) {
  const L = pickList(o), idx = o.index ?? 2;
  bgFill(ctx, PW, PH, C.bg); statusBar(ctx, PW); topBar(ctx);
  box(ctx, 28, 192, 484, 150, 28, '#fff', { sh: .8 });
  flag(ctx, L.lang, 50, 222, 108, 76, 14);
  text(ctx, L.title, 180, 238, { font: f(800, 36), maxW: 310, ls: -1 });
  text(ctx, `${L.count} words · ${L.from} → ${L.to}`, 180, 276, { font: f(600, 21), color: C.light, maxW: 310 });
  const done = L.done + (ph >= .55 ? 1 : 0);
  box(ctx, 180, 300, 230, 14, 7, C.line); box(ctx, 180, 300, 230 * done / L.count, 14, 7, C.yd);
  text(ctx, `${done}/${L.count}`, 490, 308, { font: f(800, 20), color: C.mid, align: 'right' });
  pill(ctx, PW / 2, 384, 'Learn', 'layers', { size: 22 });
  const [q, a] = L.words[idx % L.words.length];
  box(ctx, 28, 422, 484, 196, 28, '#fff', { sh: .8 });
  text(ctx, 'What does this mean?', PW / 2, 462, { font: f(600, 22), color: C.light, align: 'center' });
  text(ctx, q, PW / 2, 540, { font: f(800, 60), align: 'center', maxW: 440, ls: -1.5 });
  const opts = [L.words[(idx + 3) % 12][1], a, L.words[(idx + 5) % 12][1], L.words[(idx + 7) % 12][1]];
  const pick = 1, tap = .45, show = .52;
  opts.forEach((t, i) => {
    const y = 644 + i * 106;
    const isC = i === pick && ph >= show;
    const pr = i === pick ? (() => { const b = prog(ph, tap, .07); return b > 0 && b < 1 ? Math.sin(b * Math.PI) : 0; })() : 0;
    ctx.save(); ctx.translate(PW / 2, y + 45); ctx.scale(1 - pr * .04, 1 - pr * .04); ctx.translate(-PW / 2, -y - 45);
    box(ctx, 28, y, 484, 90, 20, isC ? C.ok : '#fff', { sh: .4, stroke: isC ? C.ok : C.line, lw: 3 });
    box(ctx, 46, y + 21, 48, 48, 12, isC ? 'rgba(255,255,255,.25)' : C.yl);
    if (isC) icon(ctx, 'check', 70, y + 45, 24, '#fff');
    else text(ctx, 'ABCD'[i], 70, y + 46, { font: f(800, 24), color: '#8a6d00', align: 'center' });
    text(ctx, t, 116, y + 47, { font: f(700, 32), color: isC ? '#fff' : C.ink, maxW: 370 });
    ctx.restore();
  });
  const xk = prog(ph, show, .3);
  if (xk > 0) text(ctx, '+10 XP', 490, 724 - eOut(xk) * 40, { font: f(900, 32), color: C.or, align: 'right', alpha: Math.sin(xk * Math.PI) * 1.4 });
  img(ctx, ph >= show ? A.m.blij : A.m.denken, 440, 1094, 150, { rot: .08 });
  text(ctx, ph >= show ? 'Nice one!' : 'Think...', 352, 1104, { font: f(800, 30), color: C.ink, align: 'right' });
}

function sGrade(ctx, ph, o) {
  bgFill(ctx, PW, PH, C.y);
  const g = ctx.createRadialGradient(PW / 2, 700, 50, PW / 2, 700, 600); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, PW, PH);
  confetti(ctx, PW, PH, ph, { n: 70, seed: 5 });
  statusBar(ctx, PW); topBar(ctx);
  const mk = prog(ph, 0, .25);
  img(ctx, A.m[o.mascot || 'feest'], 270, 330 + Math.sin(ph * Math.PI * 4) * 6, 290 * lerp(.4, 1, eBack(mk)), { rot: lerp(-.2, -.03, eOut(mk)) });
  text(ctx, o.title || 'Great job!', PW / 2, 528, { font: f(900, 66), align: 'center', ls: -2 });
  text(ctx, "You've learned all the words!", PW / 2, 580, { font: f(600, 26), color: 'rgba(45,42,38,.75)', align: 'center' });
  const gk = prog(ph, .1, .3);
  ctx.save(); ctx.translate(PW / 2, 770); ctx.rotate(lerp(-.3, -.04, eOut(gk))); ctx.scale(lerp(.2, 1, eBack(gk)), lerp(.2, 1, eBack(gk)));
  ctx.globalAlpha = gk > 0 ? 1 : 0;
  box(ctx, -150, -160, 300, 320, 44, '#fff', { sh: 1.4 });
  text(ctx, 'GRADE', 0, -112, { font: f(800, 26), color: C.light, align: 'center', ls: 4 });
  text(ctx, String(o.grade ?? '10'), 0, 16, { font: f(900, 190), color: C.ok, align: 'center', ls: -8 });
  [-1, 0, 1].forEach(i => { const sk = prog(ph, .3 + (i + 1) * .07, .15); if (sk > 0) { ctx.save(); ctx.translate(i * 52, 118 - (i === 0 ? 8 : 0)); ctx.scale(eBack(sk), eBack(sk)); icon(ctx, 'star', 0, 0, 40, C.yd); ctx.restore(); } });
  ctx.restore();
  const sk = prog(ph, .35, .2);
  ctx.save(); ctx.globalAlpha = sk;
  box(ctx, 40, 978, 214, 124, 26, '#fff', { sh: .8 });
  box(ctx, 286, 978, 214, 124, 26, '#fff', { sh: .8 });
  text(ctx, String(Math.round(48 * eOut(prog(ph, .35, .4)))), 147, 1024, { font: f(900, 58), color: C.ok, align: 'center' });
  text(ctx, 'Correct', 147, 1072, { font: f(700, 22), color: C.mid, align: 'center' });
  text(ctx, '0', 393, 1024, { font: f(900, 58), color: C.err, align: 'center' });
  text(ctx, 'Wrong', 393, 1072, { font: f(700, 22), color: C.mid, align: 'center' });
  ctx.restore();
}

function sSplash(ctx, ph) {
  bgFill(ctx, PW, PH, C.y);
  // stralen
  ctx.save(); ctx.translate(PW / 2, 480); ctx.rotate(ph * Math.PI * .5);
  ctx.fillStyle = 'rgba(255,255,255,.22)';
  for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-70, -900); ctx.lineTo(70, -900); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  const g = ctx.createRadialGradient(PW / 2, 480, 20, PW / 2, 480, 360); g.addColorStop(0, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,217,61,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, PW, PH);
  statusBar(ctx, PW);
  const b = Math.sin(ph * Math.PI * 4) * 8;
  ctx.save(); ctx.fillStyle = 'rgba(109,76,65,.18)'; ctx.beginPath(); ctx.ellipse(PW / 2, 718, 140 - b, 18, 0, 0, 6.28); ctx.fill(); ctx.restore();
  logo(ctx, PW / 2, 480 + b, 430, { rot: Math.sin(ph * Math.PI * 2) * .04 });
  wordmark(ctx, PW / 2, 820, 100, { align: 'center', up: '#fff', upStroke: C.ink, maxW: 490, weight: 900 });
  text(ctx, 'Learn your words. Fast.', PW / 2, 902, { font: f(700, 32), color: 'rgba(45,42,38,.8)', align: 'center' });
  box(ctx, 110, 1000, 320, 84, 42, C.ink, { sh: .8 });
  text(ctx, "Let's go", PW / 2 - 18, 1043, { font: f(800, 34), color: '#fff', align: 'center' });
  icon(ctx, 'arrow', PW / 2 + 76, 1043, 28, C.y);
}

function sStudyGo(ctx, ph) {
  const P1 = '#7b3cff', P2 = '#5a22d6';
  bgFill(ctx, PW, PH, '#f1eff6');
  const g = ctx.createLinearGradient(0, 0, PW, 300); g.addColorStop(0, P1); g.addColorStop(1, P2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, PW, 300);
  statusBar(ctx, PW, true);
  icon(ctx, 'bars', 40, 112, 28, '#fff');
  text(ctx, 'StudyGo', 80, 114, { font: `600 38px ${PLAIN}`, color: '#fff' });
  icon(ctx, 'bell', PW - 44, 112, 26, 'rgba(255,255,255,.8)');
  text(ctx, 'Lesson 3 - Vocabulary', 40, 196, { font: `400 26px ${PLAIN}`, color: 'rgba(255,255,255,.85)' });
  box(ctx, 40, 236, 460, 10, 5, 'rgba(255,255,255,.25)');
  box(ctx, 40, 236, 460 * .3, 10, 5, '#fff');
  // kaart
  box(ctx, 32, 296, 476, 430, 12, '#fff', { sh: .5, shColor: 'rgba(60,30,120,.15)' });
  text(ctx, 'Question 12 of 40', 60, 340, { font: `400 22px ${PLAIN}`, color: '#9a95a8' });
  text(ctx, 'la maison', PW / 2, 470, { font: `400 50px ${PLAIN}`, color: '#3a3646', align: 'center' });
  ctx.fillStyle = '#d8d4e2'; ctx.fillRect(70, 620, 400, 3);
  text(ctx, 'Type your answer', 72, 596, { font: `400 24px ${PLAIN}`, color: '#bdb8c9' });
  box(ctx, 32, 756, 476, 84, 10, '#d9d0f5');
  text(ctx, 'Next', PW / 2, 799, { font: `600 30px ${PLAIN}`, color: P2, align: 'center' });
  // grijze rijtjes
  for (let i = 0; i < 3; i++) {
    box(ctx, 32, 870 + i * 84, 476, 68, 10, '#fff');
    box(ctx, 56, 892 + i * 84, 150 + (i * 47 % 90), 22, 6, '#e6e2ee');
    box(ctx, 380, 892 + i * 84, 100, 22, 6, '#efecf4');
  }
  // laad-spinner
  ctx.save(); ctx.translate(PW / 2, 1128); ctx.rotate(ph * Math.PI * 6);
  ctx.lineWidth = 6; ctx.strokeStyle = '#d9d0f5'; ctx.beginPath(); ctx.arc(0, 0, 18, 0, 6.28); ctx.stroke();
  ctx.strokeStyle = P1; ctx.beginPath(); ctx.arc(0, 0, 18, 0, 1.6); ctx.stroke(); ctx.restore();
}

function sStreak(ctx, ph, o) {
  const days = o.days ?? 30, from = o.from ?? 0;
  bgFill(ctx, PW, PH, C.cream);
  const g = ctx.createRadialGradient(PW / 2, 480, 30, PW / 2, 480, 520); g.addColorStop(0, 'rgba(255,140,66,.45)'); g.addColorStop(.6, 'rgba(255,217,61,.25)'); g.addColorStop(1, 'rgba(255,254,247,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, PW, PH);
  statusBar(ctx, PW); topBar(ctx, { right: 'none' });
  const cp = prog(ph, 0, .7);
  const n = Math.round(lerp(from, days, eOut(cp)));
  const pk = prog(ph, .7, .15), bump = Math.sin(pk * Math.PI) * .12;
  const fl = 1 + Math.sin(ph * Math.PI * 10) * .03 + bump;
  ctx.save(); ctx.translate(PW / 2, 470); ctx.scale(fl, fl * (1 + Math.sin(ph * Math.PI * 7) * .02));
  ctx.shadowColor = 'rgba(255,140,66,.7)'; ctx.shadowBlur = 60;
  ctx.font = '900 330px FA6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const fg = ctx.createLinearGradient(0, -170, 0, 170); fg.addColorStop(0, C.y); fg.addColorStop(.55, C.or); fg.addColorStop(1, '#ef5b2b');
  ctx.fillStyle = fg; ctx.fillText(IC.fire, 0, 0); ctx.restore();
  ctx.save(); ctx.translate(PW / 2, 770); ctx.scale(1 + bump, 1 + bump);
  text(ctx, String(n), 0, 0, { font: f(900, 190), align: 'center', ls: -6 }); ctx.restore();
  text(ctx, 'day streak!', PW / 2, 880, { font: f(800, 50), color: C.or, align: 'center', ls: -1 });
  'MTWTFSS'.split('').forEach((d, i) => {
    const cx = 72 + i * 66, on = i < 6 || ph >= .7;
    circle(ctx, cx, 972, 27, on ? C.or : '#fff', { sh: on ? 0 : .4 });
    if (on) icon(ctx, 'check', cx, 972, 22, '#fff'); else text(ctx, d, cx, 973, { font: f(800, 22), color: C.light, align: 'center' });
    text(ctx, d, cx, 1022, { font: f(700, 18), color: C.mid, align: 'center' });
  });
  img(ctx, A.m.trots, 270, 1110, 120);
}

// ---------- laptop ----------
const LW = 1280, LH = 800;
function lLoek(ctx, ph, o) {
  const L = pickList(o), idx = o.index ?? 1;
  bgFill(ctx, LW, LH, C.bg);
  // browser
  ctx.fillStyle = '#e9e6df'; ctx.fillRect(0, 0, LW, 52);
  [['#ff5f57', 22], ['#febc2e', 44], ['#28c840', 66]].forEach(([c, x]) => circle(ctx, x, 26, 7, c));
  box(ctx, 96, 10, 230, 42, 10, C.cream);
  logo(ctx, 118, 31, 24);
  text(ctx, 'Loek it Up', 138, 32, { font: f(600, 17), color: C.ink });
  box(ctx, 350, 12, 560, 30, 15, '#fff');
  icon(ctx, 'lock', 370, 27, 13, C.light);
  text(ctx, 'loek.oerlemans.tv/loek-it-up', 386, 28, { font: f(500, 16), color: C.mid });
  // app-kop
  ctx.save(); ctx.shadowColor = 'rgba(45,42,38,.1)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3; ctx.fillStyle = '#fff'; ctx.fillRect(0, 52, LW, 84); ctx.restore();
  logo(ctx, 58, 94, 64);
  wordmark(ctx, 98, 96, 38);
  [['house', 'Home', 1], ['book', 'My lists', 0], ['chart', 'Stats', 0]].forEach(([ic, t, on], i) => {
    const x = 470 + i * 150;
    if (on) box(ctx, x - 14, 72, 128, 44, 12, C.y);
    icon(ctx, ic, x + 8, 94, 18, on ? C.ink : C.mid);
    text(ctx, t, x + 28, 95, { font: f(on ? 700 : 500, 19), color: on ? C.ink : C.mid });
  });
  box(ctx, LW - 186, 70, 96, 48, 24, '#FFF1E6');
  icon(ctx, 'fire', LW - 160, 94, 22, C.or);
  text(ctx, '12', LW - 142, 95, { font: f(800, 24) });
  circle(ctx, LW - 50, 94, 24, C.bg, { stroke: '#eee', lw: 2 });
  text(ctx, 'S', LW - 50, 95, { font: f(800, 20), align: 'center' });
  // zijbalk
  ctx.fillStyle = C.cream; ctx.fillRect(0, 136, 300, LH - 136);
  ctx.fillStyle = C.line; ctx.fillRect(299, 136, 2, LH - 136);
  text(ctx, 'My lists', 28, 178, { font: f(800, 24) });
  ['fr', 'de', 'en'].forEach((k, i) => {
    const y = 206 + i * 78, on = k === L.lang;
    if (on) { box(ctx, 16, y, 268, 66, 14, C.yl); box(ctx, 16, y + 10, 6, 46, 3, C.yd); }
    flag(ctx, k, 34, y + 17, 46, 32, 7);
    text(ctx, LISTS[k].title, 94, y + 25, { font: f(700, 19), maxW: 180 });
    text(ctx, `${LISTS[k].count} words`, 94, y + 47, { font: f(500, 15), color: C.light });
  });
  const ok = ph >= .7;
  img(ctx, ok ? A.m.lachen : A.m.gefocust, 150, 650, 210, { rot: ok ? .05 : 0 });
  // hoofdgedeelte
  const mx = 300, mw = LW - 300;
  subBar(ctx, 182, 41 + (ok ? 1 : 0), L.count + 39, { x0: mx + 180, x1: mx + mw - 180 });
  typingCard(ctx, mx + mw / 2 - 300, 230, 600, 520, L, idx, ph, .96);
}

// ---------- publieke API ----------
const KINDS = {
  'loek-home': sHome, 'loek-cards': sCards, 'loek-typing': sTyping, 'loek-noodstop': sNoodstop, 'loek-koppelrace': sKoppel,
  'loek-list': sList, 'loek-grade': sGrade, 'loek-splash': sSplash, 'studygo': sStudyGo, 'streak': sStreak, 'laptop-loek': lLoek,
};
export const SCREEN_KINDS = Object.keys(KINDS);

export function makeScreen(kind, opts = {}) {
  const fn = KINDS[kind];
  if (!fn) throw new Error('ui.js: onbekend scherm ' + kind);
  const laptop = kind.startsWith('laptop');
  const canvas = document.createElement('canvas');
  canvas.width = laptop ? LW : PW; canvas.height = laptop ? LH : PH;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  let last = null;
  function draw(phase = 0) {
    const p = cl(phase);
    if (p === last) return;
    last = p;
    ctx.save(); ctx.clearRect(0, 0, canvas.width, canvas.height); fn(ctx, p, opts); ctx.restore();
    texture.needsUpdate = true;
  }
  draw(0);
  return { canvas, texture, draw, kind, opts };
}

export function makeBadgeTexture(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  logo(ctx, size / 2, size / 2, size * .94);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function makePosterTexture() {
  const W = 640, H = 960;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  bgFill(ctx, W, H, C.y);
  ctx.save(); ctx.translate(W / 2, 470); ctx.fillStyle = 'rgba(255,255,255,.25)';
  for (let i = 0; i < 14; i++) { ctx.rotate(Math.PI / 7); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-60, -900); ctx.lineTo(60, -900); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  // halftone-stipjes onderin
  ctx.fillStyle = 'rgba(245,200,0,.9)';
  for (let y = 760; y < H; y += 22) for (let x = 11; x < W; x += 22) { const r = (y - 760) / 200 * 7; ctx.beginPath(); ctx.arc(x + ((y / 22) % 2) * 11, y, r, 0, 6.28); ctx.fill(); }
  wordmark(ctx, W / 2, 120, 104, { align: 'center', up: '#fff', upStroke: C.ink, maxW: 560, weight: 900 });
  img(ctx, A.m.cool, W / 2, 480, 520, { rot: -.05 });
  logo(ctx, 92, 820, 120, { rot: -.15, shadow: true });
  box(ctx, 170, 778, 420, 96, 20, C.ink);
  text(ctx, 'STUDY SMARTER', 380, 828, { font: f(900, 44), color: C.y, align: 'center', ls: 1, maxW: 390 });
  ctx.lineWidth = 18; ctx.strokeStyle = C.cream; ctx.strokeRect(9, 9, W - 18, H - 18);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
