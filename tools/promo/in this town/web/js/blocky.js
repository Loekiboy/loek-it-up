// Blocky characters for the "In this town" promo. Pure functions of pose/phase, no clocks, no Math.random.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;
const matCache = new Map();
function mat(color) {
  const key = String(color);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, flatShading: true }));
  return matCache.get(key);
}
const geoCache = new Map();
function geo(w, h, d, r) {
  const key = [w, h, d, r].map(v => v.toFixed(4)).join(',');
  if (!geoCache.has(key)) geoCache.set(key, r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)) : new THREE.BoxGeometry(w, h, d));
  return geoCache.get(key);
}
function box(w, h, d, color, r = 0, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo(w, h, d, r), typeof color === 'object' ? color : mat(color));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function shade(hex, f) {
  const c = new THREE.Color(hex);
  if (f < 0) c.lerp(new THREE.Color('#000000'), -f); else c.lerp(new THREE.Color('#ffffff'), f);
  return '#' + c.getHexString();
}
const smooth = x => x * x * (3 - 2 * x);
const clamp01 = x => Math.max(0, Math.min(1, x));

// ---------- dimensions (teen units, total height 2.0 at scale 1) ----------
const D = {
  legLen: 0.8, thigh: 0.4, shin: 0.3, shoe: 0.1, legW: 0.26, legD: 0.28, hipX: 0.14,
  torsoW: 0.58, torsoH: 0.66, torsoD: 0.32,
  armW: 0.2, shoulderDrop: 0.1, upper: 0.36, fore: 0.26, hand: 0.12,
  headW: 0.58, headH: 0.5, headD: 0.5, neck: 0.04,
};

// ---------- faces ----------
const FACES = ['neutral', 'smile', 'wink', 'laugh', 'sad', 'shock', 'talk', 'smug'];
function drawFace(ctx, W, H, name, o) {
  ctx.clearRect(0, 0, W, H);
  const ink = '#1d1a22', red = '#c92a3b', dark = '#5b0c19', tongue = '#ff8592';
  const ex = [W * 0.32, W * 0.68], ey = H * 0.52, erx = W * 0.058, ery = H * 0.105;
  const by = H * 0.33, my = H * 0.77;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const blush = () => {
    ctx.fillStyle = 'rgba(255,110,120,0.45)';
    for (const x of [W * 0.2, W * 0.8]) { ctx.beginPath(); ctx.ellipse(x, H * 0.67, W * 0.065, H * 0.045, 0, 0, TAU); ctx.fill(); }
  };
  const ovalEye = (x, sx = 1, sy = 1) => {
    ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(x, ey, erx * sx, ery * sy, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x + erx * 0.3 * sx, ey - ery * 0.38 * sy, erx * 0.32 * sx, erx * 0.32 * sx, 0, 0, TAU); ctx.fill();
  };
  const closedEye = (x, up = true) => { // ^ shaped arc
    ctx.strokeStyle = ink; ctx.lineWidth = W * 0.028; ctx.beginPath();
    if (up) { ctx.moveTo(x - erx * 1.3, ey + ery * 0.35); ctx.quadraticCurveTo(x, ey - ery * 1.1, x + erx * 1.3, ey + ery * 0.35); }
    else { ctx.moveTo(x - erx * 1.3, ey - ery * 0.1); ctx.quadraticCurveTo(x, ey + ery * 0.9, x + erx * 1.3, ey - ery * 0.1); }
    ctx.stroke();
  };
  const brow = (x, tilt, dy = 0, len = 1) => {
    ctx.strokeStyle = ink; ctx.lineWidth = W * 0.026; ctx.beginPath();
    const l = W * 0.075 * len;
    ctx.moveTo(x - l, by + dy - tilt); ctx.lineTo(x + l, by + dy + tilt); ctx.stroke();
  };
  const bigMouth = (w, h, open = 1) => { // D-shaped open smile
    ctx.fillStyle = dark; ctx.strokeStyle = ink; ctx.lineWidth = W * 0.018;
    ctx.beginPath(); ctx.moveTo(W / 2 - w, my - h * 0.35);
    ctx.quadraticCurveTo(W / 2, my - h * 0.5, W / 2 + w, my - h * 0.35);
    ctx.quadraticCurveTo(W / 2 + w * 0.9, my + h * open, W / 2, my + h * open);
    ctx.quadraticCurveTo(W / 2 - w * 0.9, my + h * open, W / 2 - w, my - h * 0.35);
    ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#fff'; ctx.fillRect(W / 2 - w, my - h * 0.6, w * 2, h * 0.42);
    ctx.fillStyle = tongue; ctx.beginPath(); ctx.ellipse(W / 2, my + h * open * 0.95, w * 0.55, h * 0.45, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(W / 2 - w, my - h * 0.35);
    ctx.quadraticCurveTo(W / 2, my - h * 0.5, W / 2 + w, my - h * 0.35);
    ctx.quadraticCurveTo(W / 2 + w * 0.9, my + h * open, W / 2, my + h * open);
    ctx.quadraticCurveTo(W / 2 - w * 0.9, my + h * open, W / 2 - w, my - h * 0.35);
    ctx.closePath(); ctx.stroke();
  };
  ctx.strokeStyle = ink;
  switch (name) {
    case 'smile':
      blush(); ovalEye(ex[0]); ovalEye(ex[1]);
      ctx.lineWidth = W * 0.03; ctx.beginPath(); ctx.moveTo(W * 0.38, my - H * 0.03); ctx.quadraticCurveTo(W / 2, my + H * 0.1, W * 0.62, my - H * 0.03); ctx.stroke();
      break;
    case 'wink':
      blush(); ovalEye(ex[0]); closedEye(ex[1]);
      brow(ex[0], -H * 0.015, -H * 0.03); brow(ex[1], H * 0.0, -H * 0.0);
      bigMouth(W * 0.15, H * 0.12, 1);
      break;
    case 'laugh':
      blush(); closedEye(ex[0]); closedEye(ex[1]);
      brow(ex[0], H * 0.02, -H * 0.04); brow(ex[1], -H * 0.02, -H * 0.04);
      bigMouth(W * 0.17, H * 0.15, 1.15);
      break;
    case 'sad':
      ovalEye(ex[0], 0.9, 0.85); ovalEye(ex[1], 0.9, 0.85);
      brow(ex[0], -H * 0.04, 0); brow(ex[1], H * 0.04, 0); // inner ends up
      ctx.lineWidth = W * 0.026; ctx.beginPath(); ctx.moveTo(W * 0.38, my + H * 0.03);
      ctx.bezierCurveTo(W * 0.43, my - H * 0.05, W * 0.47, my + H * 0.05, W * 0.5, my - H * 0.005);
      ctx.bezierCurveTo(W * 0.53, my - H * 0.05, W * 0.57, my + H * 0.05, W * 0.62, my + H * 0.03); ctx.stroke();
      break;
    case 'shock':
      for (const x of ex) {
        ctx.fillStyle = '#fff'; ctx.lineWidth = W * 0.018; ctx.beginPath(); ctx.ellipse(x, ey, erx * 1.45, erx * 1.45, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(x, ey, erx * 0.6, erx * 0.6, 0, 0, TAU); ctx.fill();
      }
      brow(ex[0], H * 0.02, -H * 0.06); brow(ex[1], -H * 0.02, -H * 0.06);
      ctx.fillStyle = dark; ctx.lineWidth = W * 0.018; ctx.beginPath(); ctx.ellipse(W / 2, my + H * 0.02, W * 0.06, H * 0.085, 0, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    case 'talk':
      ovalEye(ex[0]); ovalEye(ex[1]);
      ctx.fillStyle = dark; ctx.lineWidth = W * 0.016; ctx.beginPath(); ctx.ellipse(W / 2, my, W * 0.08, H * 0.055, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = tongue; ctx.beginPath(); ctx.ellipse(W / 2, my + H * 0.03, W * 0.045, H * 0.02, 0, 0, TAU); ctx.fill();
      break;
    case 'smug':
      for (const x of ex) {
        ctx.save(); ctx.beginPath(); ctx.rect(0, ey - ery * 0.15, W, H); ctx.clip(); ovalEye(x); ctx.restore();
        ctx.lineWidth = W * 0.024; ctx.beginPath(); ctx.moveTo(x - erx * 1.25, ey - ery * 0.15); ctx.lineTo(x + erx * 1.25, ey - ery * 0.15); ctx.stroke();
      }
      brow(ex[0], H * 0.0, H * 0.02); brow(ex[1], -H * 0.03, -H * 0.05);
      ctx.lineWidth = W * 0.03; ctx.beginPath(); ctx.moveTo(W * 0.4, my + H * 0.01); ctx.quadraticCurveTo(W * 0.53, my + H * 0.05, W * 0.63, my - H * 0.05); ctx.stroke();
      break;
    default: // neutral
      ovalEye(ex[0]); ovalEye(ex[1]);
      ctx.lineWidth = W * 0.026; ctx.beginPath(); ctx.moveTo(W * 0.43, my); ctx.lineTo(W * 0.57, my); ctx.stroke();
  }
  if (o.glasses) {
    ctx.strokeStyle = '#3a2440'; ctx.lineWidth = W * 0.022; ctx.fillStyle = 'rgba(220,240,255,0.25)';
    for (const x of ex) { ctx.beginPath(); ctx.roundRect(x - W * 0.12, ey - H * 0.12, W * 0.24, H * 0.22, W * 0.05); ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(ex[0] + W * 0.12, ey - H * 0.03); ctx.quadraticCurveTo(W / 2, ey - H * 0.07, ex[1] - W * 0.12, ey - H * 0.03); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex[0] - W * 0.12, ey - H * 0.04); ctx.lineTo(0, ey - H * 0.06); ctx.moveTo(ex[1] + W * 0.12, ey - H * 0.04); ctx.lineTo(W, ey - H * 0.06); ctx.stroke();
  }
}

// ---------- presets ----------
export const PRESETS = {
  hero: { skin: '#f2c28b', shirt: '#1f2a5a', pants: '#34558b', shoes: '#f4f1ea', hoodie: true, drawstrings: '#FFD93D',
    hair: { color: '#e0561b', style: 'messy' }, hat: { type: 'beanie', color: '#FFD93D' }, scale: 1 },
  adam: { skin: '#e9b383', shirt: '#2fa84f', pants: '#3b3f4a', shoes: '#e7e7e7', hoodie: true, drawstrings: '#ffffff',
    hair: { color: '#6b4226', style: 'short' }, hat: null, scale: 1 },
  sister: { skin: '#f4c9a0', shirt: '#ff6fae', pants: '#6a7fd1', shoes: '#ffffff', sleeves: 'short',
    hair: { color: '#b08a4a', style: 'ponytail' }, hat: null, scale: 0.86, headScale: 1.06 },
  grandma: { skin: '#f0c7a6', shirt: '#7d4fb3', pants: '#5b5566', shoes: '#4a3b35', cardigan: true, glasses: true,
    hair: { color: '#c9c9cf', style: 'bun' }, hat: null, scale: 0.88 },
  linda: { skin: '#d9a273', shirt: '#1ec8c0', pants: '#2d2f45', shoes: '#ffffff',
    hair: { color: '#1b1b22', style: 'ponytail' }, hat: null, scale: 0.98 },
  kevin: { skin: '#9a6440', shirt: '#ffffff', pants: '#3460a8', shoes: '#e03a3a', sleeves: 'short',
    hair: { color: '#1f1712', style: 'short' }, hat: { type: 'cap', color: '#e03a3a' }, scale: 1.0 },
};

export function makeClassmate(i) {
  const r = mulberry32(1000 + i * 7919);
  const pick = a => a[Math.floor(r() * a.length) % a.length];
  const skins = ['#f2c28b', '#e9b383', '#d9a273', '#b87a4b', '#8d5a36', '#f6d2b0', '#6e4329'];
  const shirts = ['#ff7a3d', '#3db5ff', '#9b5cff', '#ffcf3d', '#3dd68c', '#ff4f6d', '#5d6bff', '#20c4b0', '#f5f5f5', '#ff9fd0'];
  const pants = ['#2d3047', '#34558b', '#4a4a4a', '#6b4f3a', '#1f5f4a', '#3a3a6a'];
  const hairs = ['#1b1b22', '#4a2d1a', '#6b4226', '#b08a4a', '#e8c26a', '#8a2b1a', '#2b2b2b'];
  const styles = ['short', 'messy', 'ponytail', 'bun', 'short', 'messy', 'none'];
  const hatRoll = r();
  return {
    skin: pick(skins), shirt: pick(shirts), pants: pick(pants), shoes: pick(['#ffffff', '#222222', '#e03a3a', '#3a7bff']),
    hair: { color: pick(hairs), style: pick(styles) },
    hat: hatRoll < 0.18 ? { type: 'cap', color: pick(shirts) } : hatRoll < 0.28 ? { type: 'beanie', color: pick(shirts) } : null,
    hoodie: r() < 0.35, sleeves: r() < 0.4 ? 'short' : 'long', glasses: r() < 0.2,
    scale: 0.94 + r() * 0.1,
  };
}

// ---------- character ----------
export function createBlocky(opts = {}) {
  const o = {
    skin: '#f2c28b', shirt: '#4a7bff', pants: '#2d3047', shoes: '#ffffff', hair: { color: '#4a2d1a', style: 'short' },
    hat: null, glasses: false, hoodie: false, cardigan: false, sleeves: 'long', drawstrings: '#ffffff', scale: 1, headScale: 1,
    ...opts,
  };
  o.hair = { color: '#4a2d1a', style: 'short', ...(opts.hair || {}) };
  const S = o.scale;

  const group = new THREE.Group(); group.name = 'blocky';
  const rig = new THREE.Group(); rig.scale.setScalar(S); group.add(rig);

  // hips (pelvis pivot): torso bends here, legs hang from here
  const hips = new THREE.Group(); hips.position.y = D.legLen; rig.add(hips);
  hips.add(box(D.torsoW - 0.02, 0.16, D.torsoD - 0.02, o.pants, 0.03, 0, 0.02, 0));
  const torso = new THREE.Group(); hips.add(torso);
  const longSleeve = o.hoodie || o.cardigan || o.sleeves !== 'short';
  torso.add(box(D.torsoW, D.torsoH - 0.06, D.torsoD, o.shirt, 0.05, 0, 0.06 + (D.torsoH - 0.06) / 2, 0));
  const fz = D.torsoD / 2;
  if (o.hoodie) {
    const dk = shade(o.shirt, -0.18);
    torso.add(box(D.torsoW * 0.62, 0.17, 0.04, dk, 0.02, 0, 0.2, fz + 0.005)); // pocket
    torso.add(box(D.torsoW * 0.94, 0.2, 0.16, dk, 0.06, 0, D.torsoH - 0.04, -fz + 0.02)); // rolled hood
    torso.add(box(0.1, 0.12, D.torsoD * 0.9, dk, 0.03, -D.torsoW * 0.33, D.torsoH - 0.02, -0.02));
    torso.add(box(0.1, 0.12, D.torsoD * 0.9, dk, 0.03, D.torsoW * 0.33, D.torsoH - 0.02, -0.02));
    for (const sx of [-1, 1]) {
      torso.add(box(0.035, 0.24, 0.03, o.drawstrings, 0, sx * 0.075, D.torsoH - 0.15, fz + 0.015));
      torso.add(box(0.05, 0.05, 0.045, o.drawstrings, 0.01, sx * 0.075, D.torsoH - 0.285, fz + 0.02));
    }
  } else if (o.cardigan) {
    torso.add(box(0.16, D.torsoH - 0.1, 0.03, '#f1e7d0', 0, 0, 0.06 + (D.torsoH - 0.1) / 2, fz + 0.002));
    for (let k = 0; k < 4; k++) torso.add(box(0.04, 0.04, 0.03, shade(o.shirt, -0.3), 0.01, 0.1, 0.16 + k * 0.12, fz + 0.012));
  } else {
    torso.add(box(0.2, 0.05, 0.03, shade(o.shirt, -0.15), 0, 0, D.torsoH - 0.03, fz)); // collar
  }

  // neck + head
  const neck = new THREE.Group(); neck.position.y = D.torsoH; torso.add(neck);
  neck.add(box(0.2, 0.08, 0.2, o.skin, 0, 0, 0.02, 0));
  const head = new THREE.Group(); neck.add(head);
  const hs = o.headScale;
  const HW = D.headW * hs, HH = D.headH * hs, HD = D.headD * hs;
  const headC = new THREE.Group(); headC.position.y = D.neck + HH / 2; head.add(headC);
  const w = HW / 2, h = HH / 2, d = HD / 2;
  const hatOn = o.hat && o.hat.type && o.hat.type !== 'party';
  // under a beanie/cap the skull is trimmed so its corners never poke through the hat
  headC.add(hatOn ? box(HW, HH - 0.1, HD, o.skin, 0.07, 0, -0.05, 0) : box(HW, HH, HD, o.skin, 0.07));

  // face
  const FW = 512, FH = Math.round(512 * HH / HW);
  const faceCanvas = document.createElement('canvas'); faceCanvas.width = FW; faceCanvas.height = FH;
  const faceCtx = faceCanvas.getContext('2d');
  const faceTex = new THREE.CanvasTexture(faceCanvas); faceTex.colorSpace = THREE.SRGBColorSpace; faceTex.anisotropy = 4;
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, transparent: true, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(HW * 0.94, HH * 0.94), faceMat);
  facePlane.position.set(0, -h * 0.02, d + 0.003); facePlane.receiveShadow = true; headC.add(facePlane);
  let faceName = null;
  function setFace(name) { if (name === faceName) return; faceName = name; drawFace(faceCtx, FW, FH, name, o); faceTex.needsUpdate = true; }
  setFace('neutral');

  // hair & hats (all in headC coords: center of head)
  const hc = o.hair.color, style = o.hair.style, hat = o.hat && o.hat.type ? o.hat : null;
  if (style !== 'none') {
    if (!hat || hat.type === 'party') headC.add(box(HW + 0.05, 0.1, HD + 0.05, hc, 0.03, 0, h - 0.015, 0)); // top
    const capped = hat && hat.type !== 'party';
    headC.add(box(HW + 0.05, capped ? HH * 0.62 : HH * 0.78, 0.07, hc, 0.03, 0, capped ? -h * 0.1 : h * 0.22, -d - 0.01)); // back
    for (const sx of [-1, 1]) headC.add(box(0.06, capped ? 0.2 : HH * 0.5, HD * 0.62, hc, 0.02, sx * (w + 0.012), capped ? -0.01 : h * 0.42, -d * 0.3));
    if (!hat || hat.type === 'party') {
      if (style === 'messy') {
        // chunky fringe pieces
        const fr = [[-0.18, 0.25], [-0.06, -0.2], [0.07, 0.3], [0.19, -0.25]];
        for (const [x, rz] of fr) { const m = box(0.15, 0.13, 0.07, hc, 0.02, x * hs, h - 0.08, d + 0.015); m.rotation.z = rz; headC.add(m); }
        const sp = [[-0.2, 0.06, 0.4, 0.2], [0.0, 0.1, -0.2, -0.3], [0.18, 0.02, -0.4, 0.2], [-0.08, -0.15, 0.3, 0.5], [0.12, -0.17, -0.2, 0.45]];
        for (const [x, z, rz, rx] of sp) { const m = box(0.13, 0.12, 0.13, hc, 0.02, x * hs, h + 0.05, z * hs); m.rotation.set(rx, 0, rz); headC.add(m); }
      } else {
        headC.add(box(HW + 0.04, 0.08, 0.06, hc, 0.02, 0, h - 0.055, d + 0.01)); // fringe
        headC.add(box(HW * 0.4, 0.11, 0.06, hc, 0.02, -w * 0.45, h - 0.08, d + 0.015)); // side-swept bit
      }
    } else if (style === 'messy') {
      // tufts sticking out under the hat
      const tf = [[0.0, 0.45, 0.5], [0.04, 0.85, 0.15], [-0.05, 0.3, -0.25], [0.02, 0.7, -0.65]];
      for (const sx of [-1, 1]) for (const [y, rz, zf] of tf) { const m = box(0.1, 0.16, 0.14, hc, 0.025, sx * (w + 0.03), y, d * zf); m.rotation.z = sx * rz; headC.add(m); }
      for (const [x, rz] of [[-0.215, 0.55], [-0.12, 0.25], [0.2, -0.5]]) { const m = box(0.1, 0.1, 0.06, hc, 0.02, x * hs, h * 0.3, d + 0.03); m.rotation.z = rz; headC.add(m); }
      for (const [x, rz] of [[-0.18, 0.3], [0, 0], [0.18, -0.3]]) { const m = box(0.13, 0.12, 0.08, hc, 0.02, x, -h * 0.55, -d - 0.04); m.rotation.z = rz; headC.add(m); }
    }
    if (style === 'ponytail') {
      headC.add(box(0.1, 0.08, 0.06, '#ff4f8b', 0.02, 0, h * 0.35, -d - 0.07));
      const tail = box(0.15, 0.42, 0.13, hc, 0.05, 0, -h * 0.35, -d - 0.1); tail.rotation.x = 0.18; headC.add(tail);
    }
    if (style === 'bun') headC.add(box(0.24, 0.2, 0.22, hc, 0.08, 0, h + 0.1, -d * 0.35));
  }
  let badge = null;
  if (hat) {
    const hcol = hat.color || '#FFD93D';
    if (hat.type === 'beanie') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, Math.PI / 2), mat(hcol));
      dome.scale.set(w + 0.05, 0.36, d + 0.05); dome.position.y = h - 0.15; dome.rotation.y = Math.PI / 10; headC.add(dome);
      headC.add(box(HW + 0.11, 0.13, HD + 0.11, shade(hcol, -0.1), 0.05, 0, h - 0.13, 0)); // folded band
      headC.add(box(0.13, 0.11, 0.13, shade(hcol, 0.25), 0.05, 0, h + 0.22, 0)); // pom
      badge = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.15), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
      badge.position.set(0, h - 0.12, d + 0.063); badge.visible = false; headC.add(badge);
    } else if (hat.type === 'cap') {
      headC.add(box(HW + 0.06, 0.17, HD + 0.06, hcol, 0.06, 0, h + 0.0, 0));
      const brim = box(HW * 0.86, 0.035, 0.24, shade(hcol, -0.1), 0.012, 0, h - 0.07, d + 0.1); brim.rotation.x = -0.08; headC.add(brim);
      badge = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.11), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
      badge.position.set(0, h + 0.0, d + 0.032); badge.visible = false; headC.add(badge);
    } else if (hat.type === 'party') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.38, 6), mat(hcol)); cone.castShadow = true;
      cone.position.set(0.04, h + 0.23, 0); cone.rotation.z = -0.15; headC.add(cone);
      headC.add(box(0.08, 0.08, 0.08, '#ffffff', 0.03, 0.07, h + 0.43, 0));
    }
    if (badge && hat.badgeTexture) { badge.material.map = hat.badgeTexture; badge.visible = true; }
  }
  headC.children.forEach(m => { if (m.isMesh && m !== facePlane) m.castShadow = false; });
  function setBadge(tex) { if (!badge) return; badge.material.map = tex || null; badge.material.needsUpdate = true; badge.visible = !!tex; }

  // arms
  const sleeveCol = o.shirt;
  function makeArm(side) { // side: +1 = character's left (+x), -1 = right
    const sh = new THREE.Group(); sh.position.set(side * (D.torsoW / 2 + D.armW / 2 + 0.005), D.torsoH - D.shoulderDrop, 0); torso.add(sh);
    const upLen = D.upper + D.shoulderDrop;
    if (longSleeve) sh.add(box(D.armW, upLen, D.armW + 0.02, sleeveCol, 0.04, 0, D.shoulderDrop - upLen / 2, 0));
    else {
      sh.add(box(D.armW + 0.02, 0.2, D.armW + 0.04, sleeveCol, 0.04, 0, D.shoulderDrop - 0.1, 0));
      sh.add(box(D.armW - 0.01, upLen - 0.18, D.armW, o.skin, 0.03, 0, D.shoulderDrop - 0.18 - (upLen - 0.18) / 2, 0));
    }
    const el = new THREE.Group(); el.rotation.order = 'YXZ'; el.position.y = -D.upper; sh.add(el);
    el.add(box(D.armW - 0.01, D.fore, D.armW + (longSleeve ? 0.01 : -0.01), longSleeve ? sleeveCol : o.skin, 0.035, 0, -D.fore / 2 + 0.02, 0));
    if (o.hoodie || o.cardigan) el.add(box(D.armW + 0.01, 0.05, D.armW + 0.03, shade(sleeveCol, -0.15), 0.015, 0, -D.fore + 0.02, 0));
    const hand = new THREE.Group(); hand.position.y = -D.fore; el.add(hand);
    hand.add(box(0.18, D.hand + 0.02, 0.18, o.skin, 0.05, 0, -D.hand / 2, 0));
    return { sh, el, hand };
  }
  const armL = makeArm(1), armR = makeArm(-1);

  // legs
  function makeLeg(side) {
    const hip = new THREE.Group(); hip.position.set(side * D.hipX, 0, 0); hips.add(hip);
    hip.add(box(D.legW, D.thigh + 0.04, D.legD, o.pants, 0.04, 0, -D.thigh / 2 + 0.02, 0));
    const knee = new THREE.Group(); knee.position.y = -D.thigh; hip.add(knee);
    knee.add(box(D.legW - 0.01, D.shin + 0.02, D.legD - 0.01, o.pants, 0.04, 0, -D.shin / 2 + 0.01, 0));
    knee.add(box(D.legW + 0.02, D.shoe, D.legD + 0.08, o.shoes, 0.035, 0, -D.shin - D.shoe / 2, 0.04));
    knee.add(box(D.legW + 0.03, 0.025, D.legD + 0.09, shade(o.shoes, -0.25), 0.01, 0, -D.shin - D.shoe + 0.012, 0.04));
    return { hip, knee };
  }
  const legL = makeLeg(1), legR = makeLeg(-1);

  // phone in right hand
  const PW = 0.12, PH = 0.26, PT = 0.022;
  const phone = new THREE.Group(); phone.visible = false; armR.hand.add(phone);
  phone.position.set(0, -0.17, 0.0);
  const phoneBody = box(PW, PH, PT, '#24252d', 0.012); phone.add(phoneBody);
  const SW = PW - 0.012, SH = SW * 19.5 / 9;
  const screenMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), screenMat);
  screen.position.z = PT / 2 + 0.001; phone.add(screen);
  const thumb = box(0.05, 0.075, 0.04, o.skin, 0.018, 0.02, -0.04, PT / 2 + 0.02); phone.add(thumb);
  let glow = null;
  function setPhoneGlow(colorHex, intensity = 1.5) {
    if (!glow) {
      glow = new THREE.PointLight(colorHex, 0, 2.2 * S, 2);
      glow.position.set(0, 0.02, 0.14); phone.add(glow);
    }
    glow.color.set(colorHex); glow.intensity = intensity * S * S;
  }
  function showPhone(tex) {
    if (tex === null || tex === false) { phone.visible = false; return; }
    phone.visible = true;
    screenMat.map = tex && tex.isTexture ? tex : null;
    screenMat.color.set(screenMat.map ? '#ffffff' : '#101018');
    screenMat.needsUpdate = true;
  }

  // props (lazy)
  let pencil = null, guitar = null, finger = null;
  function getPencil() {
    if (!pencil) {
      pencil = new THREE.Group(); armR.hand.add(pencil);
      pencil.add(box(0.035, 0.26, 0.035, '#ffcf3d', 0, 0, 0, 0)); pencil.add(box(0.03, 0.05, 0.03, '#f2d2a8', 0, 0, -0.15, 0));
      pencil.add(box(0.04, 0.04, 0.04, '#ff7fa0', 0, 0, 0.14, 0));
      pencil.position.set(0, -0.12, 0.08); pencil.rotation.x = 0.9;
    }
    return pencil;
  }
  function getGuitar() {
    if (!guitar) {
      guitar = new THREE.Group(); torso.add(guitar);
      const body = new THREE.Group(); guitar.add(body);
      body.add(box(0.42, 0.34, 0.12, '#d2532d', 0.08, 0, -0.08, 0));
      body.add(box(0.34, 0.3, 0.12, '#d2532d', 0.08, 0, 0.2, 0));
      body.add(box(0.1, 0.1, 0.02, '#2a1a12', 0.03, 0, 0.08, 0.06));
      body.add(box(0.2, 0.04, 0.02, '#2a1a12', 0, 0, -0.12, 0.065));
      body.add(box(0.07, 0.62, 0.05, '#6b4226', 0.01, 0, 0.62, 0.02));
      body.add(box(0.12, 0.14, 0.05, '#2a1a12', 0.02, 0, 0.98, 0.02));
      guitar.position.set(0.02, 0.26, D.torsoD / 2 + 0.08); guitar.rotation.z = -1.05;
    }
    return guitar;
  }
  function getFinger() {
    if (!finger) { finger = box(0.06, 0.14, 0.06, o.skin, 0.02, 0, -D.hand - 0.05, 0.03); armR.hand.add(finger); }
    return finger;
  }

  const headTurn = { yaw: 0, pitch: 0 };
  const poseHead = { x: 0, y: 0, z: 0 };
  function setHeadTurn(yaw = 0, pitch = 0) { headTurn.yaw = yaw; headTurn.pitch = pitch; applyHead(); }
  function applyHead() { head.rotation.set(poseHead.x + headTurn.pitch, poseHead.y + headTurn.yaw, poseHead.z); }

  const joints = [hips, torso, neck, head, armL.sh, armL.el, armL.hand, armR.sh, armR.el, armR.hand, legL.hip, legL.knee, legR.hip, legR.knee];
  const rest = joints.map(j => j.position.clone());
  function reset() {
    joints.forEach((j, i) => { j.position.copy(rest[i]); j.rotation.set(0, 0, 0); j.scale.set(1, 1, 1); });
    rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0);
    poseHead.x = poseHead.y = poseHead.z = 0;
    if (pencil) pencil.visible = false; if (guitar) guitar.visible = false; if (finger) finger.visible = false;
    thumb.visible = false; phone.position.set(0, -0.17, 0); phone.rotation.set(0, 0, 0);
  }

  // orient the phone so its screen faces the eyes (computed in rig space)
  const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _p = new THREE.Vector3(), _e = new THREE.Vector3(), _q = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _up = new THREE.Vector3();
  function aimPhone(aimFwd = 0.1) {
    rig.updateMatrixWorld(true);
    _inv.copy(rig.matrixWorld).invert();
    _m.multiplyMatrices(_inv, phone.matrixWorld); _p.setFromMatrixPosition(_m);
    _m.multiplyMatrices(_inv, headC.matrixWorld); _e.set(0, 0.06, d * 0.2 + aimFwd * 0.1).applyMatrix4(_m);
    _up.set(0, 1, 0);
    _m.lookAt(_e, _p, _up); _q.setFromRotationMatrix(_m);
    _m.multiplyMatrices(_inv, armR.hand.matrixWorld); _m.decompose(_p, _qh, _e);
    phone.quaternion.copy(_qh.invert().multiply(_q));
  }

  const sitBase = () => { hips.position.y = 0.42; legL.hip.rotation.x = legR.hip.rotation.x = -Math.PI / 2; legL.knee.rotation.x = legR.knee.rotation.x = Math.PI / 2; legL.hip.rotation.y = 0.06; legR.hip.rotation.y = -0.06; };

  function setPose(name, phase = 0) {
    reset();
    const s = Math.sin(TAU * phase), c = Math.cos(TAU * phase);
    switch (name) {
      case 'walk': {
        hips.position.y += 0.035 * Math.abs(c) - 0.02;
        legL.hip.rotation.x = s * 0.6; legR.hip.rotation.x = -s * 0.6;
        legL.knee.rotation.x = Math.max(0, -c) * 0.7 * (s < 0 ? 1 : 0.4); legR.knee.rotation.x = Math.max(0, c) * 0.7 * (s > 0 ? 1 : 0.4);
        armL.sh.rotation.x = -s * 0.55; armR.sh.rotation.x = s * 0.55; armL.el.rotation.x = -0.25; armR.el.rotation.x = -0.25;
        armL.sh.rotation.z = 0.06; armR.sh.rotation.z = -0.06;
        torso.rotation.y = s * 0.06; poseHead.y = -s * 0.05; torso.rotation.x = 0.04;
        break;
      }
      case 'hussDance': {
        // huss-dans (trend): voorovergebogen, vuisten bij de borst, scherpe knieheffing om-en-om op elke "huss", klein sprongetje
        const k = Math.floor(phase), u = phase - k, lift = Math.sin(Math.PI * clamp01(u / 0.55)), left = k % 2 === 0;
        const up = left ? legL : legR, down = left ? legR : legL;
        rig.position.y = 0.06 * lift; hips.position.y -= 0.05;
        torso.rotation.x = 0.3 + 0.08 * lift; poseHead.x = -0.28;
        up.hip.rotation.x = -1.55 * lift - 0.1; up.knee.rotation.x = 2.0 * lift + 0.15;
        down.hip.rotation.x = -0.18; down.knee.rotation.x = 0.32;
        const aUp = left ? armR : armL, aDn = left ? armL : armR, sg = left ? 1 : -1;
        aUp.sh.rotation.set(-0.95 - 0.35 * lift, 0, 0.18 * sg); aUp.el.rotation.set(-1.55, 0, 0);
        aDn.sh.rotation.set(-0.35 + 0.25 * lift, 0, -0.18 * sg); aDn.el.rotation.set(-1.75, 0, 0);
        torso.rotation.y = 0.12 * sg * lift;
        break;
      }
      case 'swipe': {
        armL.sh.rotation.z = 0.08; armL.el.rotation.x = -0.15;
        armR.sh.rotation.set(-0.95, 0, 0.38); armR.el.rotation.set(-1.25, 0.95, 0);
        const sw = smooth(clamp01(phase / 0.45));
        armR.hand.rotation.z = -0.15 + 0.3 * Math.sin(Math.PI * clamp01(phase / 0.45));
        poseHead.x = 0.28;
        aimPhone(0.45);
        thumb.visible = true;
        const lift = phase < 0.45 ? 0 : Math.sin(Math.PI * (phase - 0.45) / 0.55);
        thumb.position.set(0.025 - 0.02 * sw, -0.08 + 0.13 * (phase < 0.45 ? sw : 1 - (phase - 0.45) / 0.55), PT / 2 + 0.02 + 0.04 * lift);
        thumb.rotation.z = 0.3;
        break;
      }
      case 'phone': case 'sitPhone': {
        if (name === 'sitPhone') { sitBase(); torso.rotation.x = 0.12; }
        armR.sh.rotation.set(-0.55, 0, 0.4); armR.el.rotation.set(-1.35, 0.5, 0);
        armL.sh.rotation.set(-0.55, 0, -0.4); armL.el.rotation.set(-1.35, -0.5, 0);
        poseHead.x = 0.5 + 0.02 * s;
        aimPhone(0.25);
        thumb.visible = true; thumb.position.set(0.02, -0.04 + 0.03 * s, PT / 2 + 0.02);
        break;
      }
      case 'write': {
        sitBase(); torso.rotation.x = 0.32; poseHead.x = 0.45;
        armR.sh.rotation.set(-1.15, 0, 0.18); armR.el.rotation.set(-0.7 + 0.06 * Math.sin(TAU * phase * 2), 0.6 * s * 0.25, 0);
        armR.hand.rotation.set(0.15, 0, 0); armR.sh.rotation.y = 0.12 * Math.sin(TAU * phase * 3);
        armL.sh.rotation.set(-1.15, 0, -0.25); armL.el.rotation.set(-0.7, -0.5, 0);
        getPencil().visible = true;
        torso.rotation.z = 0.02 * s;
        break;
      }
      case 'type': {
        sitBase(); torso.rotation.x = 0.1; poseHead.x = 0.25;
        const tL = Math.max(0, Math.sin(TAU * phase * 2)), tR = Math.max(0, Math.sin(TAU * phase * 2 + 2));
        armR.sh.rotation.set(-0.55, 0, 0.12); armR.el.rotation.set(-1.0 - 0.12 * tR, 0.35, 0);
        armL.sh.rotation.set(-0.55, 0, -0.12); armL.el.rotation.set(-1.0 - 0.12 * tL, -0.35, 0);
        break;
      }
      case 'sit': {
        sitBase(); torso.rotation.x = -0.04 + 0.01 * s;
        armR.sh.rotation.set(-0.7, 0, 0.1); armR.el.rotation.set(-0.9, 0.35, 0);
        armL.sh.rotation.set(-0.7, 0, -0.1); armL.el.rotation.set(-0.9, -0.35, 0);
        break;
      }
      case 'laugh': {
        const b = Math.abs(Math.sin(TAU * phase * 2));
        hips.position.y += 0.04 * b; torso.rotation.x = -0.38 - 0.08 * b; poseHead.x = -0.35 - 0.06 * b;
        armR.sh.rotation.set(-0.3, 0, 0.35); armR.el.rotation.set(-1.25, 0.6, 0);
        armL.sh.rotation.set(-0.3, 0, -0.35); armL.el.rotation.set(-1.25, -0.6, 0);
        legL.hip.rotation.x = 0.12; legR.hip.rotation.x = 0.12; legL.knee.rotation.x = legR.knee.rotation.x = 0.1;
        legL.hip.rotation.z = 0.06; legR.hip.rotation.z = -0.06;
        torso.rotation.z = 0.05 * Math.sin(TAU * phase * 2);
        break;
      }
      case 'armsUp': {
        const b = Math.abs(Math.sin(TAU * phase));
        hips.position.y += 0.1 * b;
        armL.sh.rotation.z = 2.6 + 0.2 * b; armR.sh.rotation.z = -2.6 - 0.2 * b;
        armL.el.rotation.z = 0.25; armR.el.rotation.z = -0.25;
        poseHead.x = -0.18;
        legL.hip.rotation.z = 0.08 + 0.1 * b; legR.hip.rotation.z = -0.08 - 0.1 * b;
        break;
      }
      case 'karate': {
        hips.position.y -= 0.07;
        legL.hip.rotation.set(-0.45, 0, 0.12); legL.knee.rotation.x = 0.4; legR.hip.rotation.set(0.35, 0, -0.12); legR.knee.rotation.x = 0.1;
        const p = ((phase % 1) + 1) % 1;
        const seg = Math.floor(p * 3), q = p * 3 - seg, ext = Math.sin(Math.PI * Math.min(1, q * 1.4));
        const guard = (arm, side) => { arm.sh.rotation.set(0.25, 0, side * 0.15); arm.el.rotation.set(-1.9, 0, 0); };
        const punch = (arm, side, e) => { arm.sh.rotation.set(0.25 - (0.25 + Math.PI / 2) * e, 0, side * 0.15 * (1 - e) - side * 0.1 * e); arm.el.rotation.set(-1.9 * (1 - e), 0, 0); };
        guard(armL, 1); guard(armR, -1);
        if (seg === 0) { punch(armR, -1, ext); torso.rotation.y = 0.3 * ext; }
        else if (seg === 1) { punch(armL, 1, ext); torso.rotation.y = -0.3 * ext; }
        else {
          legR.hip.rotation.set(0.35 - 1.85 * ext, 0, -0.12); legR.knee.rotation.x = 0.9 * (1 - ext) + 0.05;
          legL.hip.rotation.x = -0.1; legL.knee.rotation.x = 0.15; torso.rotation.x = -0.15 * ext;
          armL.sh.rotation.set(-0.6, 0, 0.9); armL.el.rotation.x = -1.0; armR.sh.rotation.set(0.6, 0, -0.4);
        }
        poseHead.x = -0.05;
        break;
      }
      case 'guitar': {
        const g = getGuitar(); g.visible = true;
        armL.sh.rotation.set(-0.9, 0, 0.9); armL.el.rotation.set(-0.55, 0, 0); armL.hand.rotation.x = -0.4;
        const st = Math.sin(TAU * phase * 2);
        armR.sh.rotation.set(-0.35, 0, -0.1); armR.el.rotation.set(-1.25 + 0.25 * st, 0.75, 0);
        poseHead.x = 0.25; poseHead.z = 0.12 * s; poseHead.y = 0.2;
        torso.rotation.z = 0.04 * s; hips.position.y += 0.02 * Math.abs(st);
        break;
      }
      case 'pushup': {
        const down = 0.5 - 0.5 * c; // 0 = up, 1 = down
        const th = 0.5 - 0.22 * down; // body incline from floor
        const L = D.legLen + D.torsoH - D.shoulderDrop;
        hips.rotation.x = Math.PI / 2 - th;
        hips.position.set(0, D.legLen * Math.sin(th) + 0.08, 0);
        rig.position.z = -0.15;
        const H = L * Math.sin(th) + 0.08 - 0.02; // shoulder height above floor
        const armLen = D.upper + D.fore + D.hand;
        const a = Math.acos(Math.min(1, H / armLen));
        for (const [arm, side] of [[armL, 1], [armR, -1]]) {
          arm.sh.rotation.set(-hips.rotation.x + a, 0, side * 0.12); arm.el.rotation.set(-2 * a, 0, 0);
          arm.hand.rotation.x = a;
        }
        poseHead.x = -0.6;
        break;
      }
      case 'shrug': {
        const b = 0.5 + 0.5 * s;
        armL.sh.position.y += 0.05 + 0.02 * b; armR.sh.position.y += 0.05 + 0.02 * b;
        armL.sh.rotation.set(0.05, 0, 0.35); armL.el.rotation.set(-1.4, 0, 0.6); armL.hand.rotation.y = -0.4;
        armR.sh.rotation.set(0.05, 0, -0.35); armR.el.rotation.set(-1.4, 0, -0.6); armR.hand.rotation.y = 0.4;
        poseHead.z = 0.18; neck.position.y -= 0.03;
        break;
      }
      case 'point': {
        armR.sh.rotation.set(-1.5 + 0.03 * s, -0.12, 0.05); armR.el.rotation.x = -0.05;
        getFinger().visible = true;
        armL.sh.rotation.set(0.1, 0, 0.25); armL.el.rotation.set(-1.2, -0.3, 0);
        torso.rotation.y = -0.12; poseHead.y = 0.1;
        break;
      }
      default: { // idle
        torso.scale.y = 1 + 0.012 * s; neck.position.y = D.torsoH * (1 + 0.012 * s);
        armL.sh.rotation.z = 0.07 + 0.02 * s; armR.sh.rotation.z = -0.07 - 0.02 * s;
        armL.el.rotation.x = -0.12; armR.el.rotation.x = -0.12;
        poseHead.x = 0.02 * c;
      }
    }
    applyHead();
    if (phone.visible && !['swipe', 'phone', 'sitPhone'].includes(name)) { /* stays in hand as-is */ }
  }

  setPose('idle', 0);

  return {
    group, rig, opts: o, scale: S, height: 2.0 * S,
    parts: { hips, torso, neck, head, headC, armL, armR, legL, legR, face: facePlane },
    phone, phoneScreen: screen, badge,
    setPose, setFace, setHeadTurn, showPhone, setPhoneGlow, setBadge,
    get face() { return faceName; },
    get glow() { return glow; },
  };
}
export const POSES = ['hussDance', 'idle', 'walk', 'swipe', 'phone', 'write', 'laugh', 'armsUp', 'sit', 'sitPhone', 'type', 'karate', 'guitar', 'pushup', 'shrug', 'point'];
export { FACES };

// ---------- goldfish ----------
export function createGoldfish() {
  const group = new THREE.Group(); group.name = 'goldfish';
  const body = new THREE.Group(); group.add(body);
  const O = '#ff8a1f', O2 = '#ffb347', O3 = '#ff6a00';
  body.add(box(0.52, 0.38, 0.28, O, 0.1));
  body.add(box(0.2, 0.26, 0.3, O2, 0.06, 0.12, -0.03, 0)); // lighter cheeks
  body.add(box(0.06, 0.06, 0.08, '#c94a3a', 0.02, 0.27, -0.06, 0)); // mouth
  body.add(box(0.06, 0.03, 0.2, O3, 0.01, 0.268, -0.02, 0));
  for (const sz of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(0.12, 0.07, sz * 0.15); body.add(eye);
    eye.add(box(0.16, 0.16, 0.05, '#ffffff', 0.04));
    eye.add(box(0.09, 0.1, 0.03, '#1b1b22', 0.02, 0.025, -0.005, sz * 0.03));
    eye.add(box(0.03, 0.03, 0.02, '#ffffff', 0, 0.045, 0.025, sz * 0.045));
  }
  const dorsal = box(0.22, 0.13, 0.04, O3, 0.03, -0.04, 0.24, 0); dorsal.rotation.z = -0.3; body.add(dorsal);
  const finPiv = [];
  for (const sz of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(0.0, -0.1, sz * 0.15); body.add(p);
    const f = box(0.14, 0.04, 0.1, O3, 0.015, -0.05, 0, sz * 0.04); f.rotation.z = 0.4; p.add(f); finPiv.push(p);
  }
  const tail = new THREE.Group(); tail.position.set(-0.26, 0, 0); body.add(tail);
  tail.add(box(0.08, 0.14, 0.12, O, 0.03, -0.02, 0, 0));
  const t1 = box(0.22, 0.12, 0.05, O3, 0.03, -0.12, 0.08, 0); t1.rotation.z = -0.55; tail.add(t1);
  const t2 = box(0.22, 0.12, 0.05, O3, 0.03, -0.12, -0.08, 0); t2.rotation.z = 0.55; tail.add(t2);
  let mode = 'swim';
  function setMode(m) { mode = m; }
  function animate(t) {
    if (mode === 'dance') {
      const b = Math.sin(TAU * t * 2);
      body.position.set(0, 0.08 * Math.abs(b), 0);
      body.rotation.set(0.25 * Math.sin(TAU * t), -Math.PI / 2 + 0.35 * Math.sin(TAU * t), 0.15 * b);
      tail.rotation.y = 0.7 * Math.sin(TAU * t * 4);
      finPiv[0].rotation.x = 0.6 * Math.sin(TAU * t * 4); finPiv[1].rotation.x = -0.6 * Math.sin(TAU * t * 4);
    } else {
      body.position.set(0, 0.03 * Math.sin(TAU * t * 0.7), 0);
      body.rotation.set(0, 0.12 * Math.sin(TAU * t * 1.6 + 1), 0.04 * Math.sin(TAU * t * 0.7));
      tail.rotation.y = 0.45 * Math.sin(TAU * t * 1.6);
      finPiv[0].rotation.x = 0.3 * Math.sin(TAU * t * 2); finPiv[1].rotation.x = -0.3 * Math.sin(TAU * t * 2);
    }
  }
  animate(0);
  group.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return { group, body, tail, animate, setMode, get mode() { return mode; } };
}
