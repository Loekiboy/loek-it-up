// Eén woord tegelijk (zoals het origineel), "HUSS!" in hoofdletters op elke uitademing.
const TL = window.TIMELINE;
const HUSS_OFFSETS = [0.04, 0.26, 0.45];   // drie uitademingen in huss-huss-huss.mp3
const HUSS_SHOW = 0.19;

const events = [];   // {t, end, text, huss}
for (const s of TL.segments) {
  if (s.words) {
    s.words.forEach((w, i) => {
      const next = s.words[i + 1];
      const end = next ? next.t : s.end + 0.12;
      events.push({ t: w.t, end, text: w.w.replace(/^"|"$/g, '').replace(/[“”]/g, ''), huss: false });
    });
  }
  for (const h of s.huss || []) for (const o of HUSS_OFFSETS) events.push({ t: h + o, end: h + o + HUSS_SHOW, text: 'HUSS!', huss: true });
}
events.sort((a, b) => a.t - b.t);

const cap = document.getElementById('cap');
let lastKey = '';
export function updateCaption(t) {
  let ev = null;
  for (const e of events) { if (e.t <= t && t < e.end) ev = e; if (e.t > t) break; }
  const key = ev ? ev.t + ev.text : '';
  if (key === lastKey) return ev;
  lastKey = key;
  cap.textContent = ev ? ev.text : '';
  cap.className = ev && ev.huss ? 'huss' : '';
  if (ev && ev.huss) cap.style.transform = 'scale(1.08)'; else cap.style.transform = '';
  return ev;
}
export const segById = Object.fromEntries(TL.segments.map(s => [s.id, s]));
export const DURATION = TL.duration;
export const hussTimes = TL.segments.flatMap(s => (s.huss || []).flatMap(h => HUSS_OFFSETS.map(o => h + o)));

// Zelfde ondertitel, maar direct op een 2D-canvas getekend (snelle frame-export zonder screenshot).
let CY = 1010;
export function setCaptionY(y) { CY = y; cap.style.top = y + 'px'; }
export function drawCaption(ctx, t) {
  let ev = null;
  for (const e of events) { if (e.t <= t && t < e.end) ev = e; if (e.t > t) break; }
  if (!ev) return;
  const size = ev.huss ? 132 : 92, y = CY + size * 0.95;
  ctx.save();
  ctx.font = `${ev.huss ? 900 : 800} ${size}px Rubik`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
  ctx.translate(540, y); if (ev.huss) ctx.scale(1.08, 1.08);
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowOffsetY = 6; ctx.shadowBlur = 0;
  ctx.lineWidth = 14; ctx.strokeStyle = '#000'; ctx.strokeText(ev.text, 0, 0);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#fff'; ctx.fillText(ev.text, 0, 0);
  ctx.restore();
}
