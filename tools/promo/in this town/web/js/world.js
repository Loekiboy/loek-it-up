// world.js — low-poly sets for the "In this town" Loek-it-up parody.
// Units: teen character ~2.0 tall, feet at y=0. Everything deterministic (seeded RNG, pure f(t)).
// Static geometry is merged per builder into ONE vertex-coloured mesh (few draw calls).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PURPLE = 0x8b3dff;   // StudyGo
export const YELLOW = 0xffd93d;   // Loek-it-up

// ---------------------------------------------------------------- helpers
export function rngFrom(seed = 1) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function mtx(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
}
const mul = (a, b) => (a ? a.clone().multiply(b) : b.clone());

const VC_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true });
const G = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),          // bottom at 0
  cyl: (n = 10) => new THREE.CylinderGeometry(1, 1, 1, n).translate(0, 0.5, 0),
  ico: new THREE.IcosahedronGeometry(1, 0),
  ico1: new THREE.IcosahedronGeometry(1, 1),
  sph: new THREE.SphereGeometry(1, 10, 8),
};

// Kit: collects coloured geometry, builds one merged mesh.  box(): y = bottom of the box.
class Kit {
  constructor() { this.geos = []; }
  add(geo, color, matrix, parent) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(mul(parent, matrix || new THREE.Matrix4()));
    if (!g.attributes.color) {
      const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    this.geos.push(g); return this;
  }
  box(color, w, h, d, x = 0, y = 0, z = 0, ry = 0, parent, rx = 0, rz = 0) { return this.add(G.box, color, mtx(x, y, z, rx, ry, rz, w, h, d), parent); }
  cyl(color, r, h, x = 0, y = 0, z = 0, n = 10, parent, rx = 0, rz = 0, r2) {
    const g = r2 === undefined ? G.cyl(n) : new THREE.CylinderGeometry(r2 / r, 1, 1, n).translate(0, 0.5, 0);
    return this.add(g, color, mtx(x, y, z, rx, 0, rz, r, h, r), parent);
  }
  blob(color, r, x, y, z, sy = 1, parent, detail = 0) { return this.add(detail ? G.ico1 : G.ico, color, mtx(x, y, z, 0, 0, 0, r, r * sy, r), parent); }
  build({ cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(mergeGeometries(this.geos), VC_MAT);
    m.castShadow = cast; m.receiveShadow = receive; this.geos = []; return m;
  }
}

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.userData = { canvas: c, ctx: g }; return t;
}
const FONT = '"Arial Black", "Arial Rounded MT Bold", Impact, "Helvetica Neue", sans-serif';

let _glowTex = null;
function glowTex() {
  return _glowTex || (_glowTex = canvasTex(128, 128, (g, w) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    r.addColorStop(0.6, 'rgba(255,255,255,0.12)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  }));
}
let _paneTex = null;
function paneTex() {
  return _paneTex || (_paneTex = canvasTex(64, 80, (g, w, h) => {
    const r = g.createRadialGradient(32, 40, 4, 32, 40, 48);
    r.addColorStop(0, '#ffffff'); r.addColorStop(1, '#b8b8b8');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3a3a3a'; g.fillRect(29, 0, 6, h); g.fillRect(0, 37, w, 6);
  }));
}
function glowMat(color, opacity = 0.6) {
  return new THREE.MeshBasicMaterial({ map: glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
}
function glowPoints(positions, color, size, opacity = 0.8) {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions.flatMap(p => [p.x, p.y, p.z]), 3));
  const m = new THREE.PointsMaterial({ map: glowTex(), color, size, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const p = new THREE.Points(g, m); p.renderOrder = 5; return p;
}

// ---------------------------------------------------------------- lighting
function skyTexture(stops) {
  const t = canvasTex(4, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  return t;
}
function lighting(scene, o) {
  const prev = { background: scene.background, fog: scene.fog };
  scene.background = skyTexture(o.sky);
  scene.fog = new THREE.Fog(o.fog, o.fogNear, o.fogFar);
  const hemi = new THREE.HemisphereLight(o.hemiSky, o.hemiGround, o.hemiI);
  const sun = new THREE.DirectionalLight(o.sun, o.sunI);
  sun.position.copy(o.sunPos); sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 4;
  const ambient = new THREE.AmbientLight(o.amb, o.ambI);
  const lights = [hemi, sun, sun.target, ambient];
  lights.forEach(l => scene.add(l));
  const res = {
    hemi, sun, ambient, lights,
    // fit the shadow frustum around a region (call per shot for crisp shadows)
    setShadowArea(center = V(0, 0, 0), half = 20) {
      const dir = o.sunPos.clone().normalize();
      sun.target.position.copy(center); sun.position.copy(center).addScaledVector(dir, 80);
      const c = sun.shadow.camera; c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = 1; c.far = 200; c.updateProjectionMatrix();
    },
    remove() { lights.forEach(l => scene.remove(l)); scene.background = prev.background; scene.fog = prev.fog; },
  };
  res.setShadowArea(V(0, 0, 0), o.shadowHalf);
  return res;
}
/** Night: navy gradient sky, blue moonlight with shadows, slight haze. Returns {hemi,sun,ambient,lights,setShadowArea(center,half),remove()} */
export function applyNightLighting(scene) {
  return lighting(scene, {
    sky: [[0, '#070d26'], [0.45, '#14214d'], [0.8, '#2b3c74'], [1, '#3b4c85']],
    fog: 0x24336a, fogNear: 45, fogFar: 230,
    hemiSky: 0x8ea6ff, hemiGround: 0x2c3a2a, hemiI: 1.25,
    sun: 0xbccbff, sunI: 1.9, sunPos: V(-22, 40, 26),
    amb: 0x334477, ambI: 0.35, shadowHalf: 22,
  });
}
/** Day / warm indoor: light-blue sky, warm sun. Same return shape as night. */
export function applyDayLighting(scene) {
  return lighting(scene, {
    sky: [[0, '#7cc4ff'], [0.7, '#bfe3ff'], [1, '#e9f6ff']],
    fog: 0xd9ecff, fogNear: 60, fogFar: 260,
    hemiSky: 0xfff4e0, hemiGround: 0x9a8a70, hemiI: 1.6,
    sun: 0xfff0d6, sunI: 2.3, sunPos: V(18, 36, 30),
    amb: 0xffffff, ambI: 0.35, shadowHalf: 18,
  });
}

// ---------------------------------------------------------------- shared props
function moonSprite() {
  const tex = canvasTex(512, 512, (g) => {
    const halo = g.createRadialGradient(256, 256, 90, 256, 256, 256);
    halo.addColorStop(0, 'rgba(255,245,210,0.55)'); halo.addColorStop(0.35, 'rgba(200,215,255,0.18)'); halo.addColorStop(1, 'rgba(160,180,255,0)');
    g.fillStyle = halo; g.fillRect(0, 0, 512, 512);
    const d = g.createRadialGradient(236, 236, 10, 256, 256, 110);
    d.addColorStop(0, '#fffdf0'); d.addColorStop(1, '#f3e6b8');
    g.fillStyle = d; g.beginPath(); g.arc(256, 256, 104, 0, 7); g.fill();
    g.fillStyle = 'rgba(200,185,140,0.35)';
    [[220, 220, 22], [290, 250, 14], [250, 305, 18], [300, 200, 9], [200, 285, 8]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, toneMapped: false }));
  s.renderOrder = -1; return s;
}
function stars(seed, count = 260, radius = 330) {
  const r = rngFrom(seed), pts = [];
  for (let i = 0; i < count; i++) {
    const az = r() * Math.PI * 2, el = 0.08 + r() * 1.2;
    pts.push(V(Math.cos(az) * Math.cos(el) * radius, Math.sin(el) * radius, Math.sin(az) * Math.cos(el) * radius));
  }
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
}
function gablePrism(halfD, rise, len) {
  const s = new THREE.Shape(); s.moveTo(-halfD, 0); s.lineTo(halfD, 0); s.lineTo(0, rise); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2).rotateY(Math.PI / 2);
}

const WALLS = [0xf5c542, 0x4f9be0, 0xf28cb1, 0xe05a4f, 0x7fd1b9, 0xf3e7cf, 0xf29b4b, 0x9ad35a];
const ROOFS = [0x7a2b2b, 0x3f4555, 0x6b4a3a, 0x2f4470, 0x8c3b52];
const OFF_PANE = new THREE.Color(0x1b2236);

// One house; front faces local +z. Pushes window records into ctx.windows.
function addHouse(ctx, M, o) {
  const { kit } = ctx, r = o.rng;
  const w = o.w, d = o.d, two = o.stories === 2, H = two ? 5.3 : 3.3;
  kit.box(0x8b857c, w + 0.25, 0.35, d + 0.25, 0, 0, 0, 0, M);
  kit.box(o.wall, w, H, d, 0, 0.3, 0, 0, M);
  kit.box(0xffffff, w + 0.08, 0.18, d + 0.08, 0, H + 0.2, 0, 0, M); // eave trim
  if (o.hip) {
    const cone = new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
    kit.add(cone, o.roof, mtx(0, H + 0.38, 0, 0, 0, 0, (w / 2 + 0.6) * 1.414, 2.0, (d / 2 + 0.6) * 1.414), M);
  } else {
    kit.add(gablePrism(d / 2 + 0.55, 2.1, w + 0.6), o.roof, mtx(0, H + 0.36, 0), M);
    kit.add(gablePrism(d / 2 - 0.05, 1.8, w + 0.02), o.wall, mtx(0, H + 0.36, 0), M);
  }
  if (r() < 0.5) kit.box(0x8a4b3a, 0.6, 2.2, 0.6, w * 0.25, H + 0.6, -d * 0.15, 0, M);
  // door + step + porch light
  const dx = two ? 0 : (r() < 0.5 ? -w * 0.18 : w * 0.18);
  kit.box(0xffffff, 1.2, 2.25, 0.1, dx, 0.3, d / 2, 0, M);
  kit.box(o.door, 0.95, 2.0, 0.14, dx, 0.3, d / 2 + 0.02, 0, M);
  kit.box(0xbdb6aa, 1.6, 0.2, 0.9, dx, 0, d / 2 + 0.3, 0, M);
  kit.cyl(0xffe08a, 0.08, 0.2, dx + 0.75, 2.2, d / 2 + 0.1, 6, M);
  ctx.bulbs.push(V(dx + 0.75, 2.3, d / 2 + 0.25).applyMatrix4(M));
  const rec = { windows: [], spill: null };
  const addWin = (x, y, z, ry) => {
    const L = mul(M, mtx(x, y, z, 0, ry, 0));
    kit.box(0xffffff, 1.32, 1.5, 0.1, 0, -0.75, 0, 0, L);
    kit.box(0xffffff, 1.5, 0.1, 0.3, 0, -0.82, 0.08, 0, L);
    const pane = new THREE.Mesh(ctx.paneGeo, new THREE.MeshBasicMaterial({ map: paneTex(), color: OFF_PANE.clone(), toneMapped: false }));
    pane.applyMatrix4(mul(L, mtx(0, 0, 0.065)));
    const glow = new THREE.Mesh(ctx.glowGeo, glowMat(0xffffff, 0));
    glow.applyMatrix4(mul(L, mtx(0, 0, 0.035))); glow.renderOrder = 4;
    ctx.group.add(pane, glow);
    const wr = { pane, glow, house: rec, color: new THREE.Color(0), intensity: 0 };
    rec.windows.push(wr); ctx.windows.push(wr);
  };
  const y1 = 1.75, y2 = 4.05;
  const fx = two ? [-w * 0.3, w * 0.3] : [dx > 0 ? -w * 0.22 : w * 0.22];
  if (!two && w > 5.5) fx.push(dx > 0 ? -w * 0.4 + 0.3 : w * 0.4 - 0.3);
  for (const x of fx) addWin(x, y1, d / 2, 0);
  if (two) for (const x of [-w * 0.3, 0, w * 0.3]) addWin(x, y2, d / 2, 0);
  for (const s of [-1, 1]) { addWin(s * w / 2, y1, 0, s * Math.PI / 2); if (two) addWin(s * w / 2, y2, 0, s * Math.PI / 2); }
  if (o.spill !== false) {
    const sp = new THREE.Mesh(ctx.spillGeo, glowMat(0xffffff, 0));
    sp.applyMatrix4(mul(M, mtx(0, 0.06, d / 2 + 2.4, -Math.PI / 2, 0, 0, w + 4, 6.5, 1)));
    sp.renderOrder = 3; ctx.group.add(sp); rec.spill = sp;
  }
  ctx.houses.push(rec);
  return rec;
}
function makeHouseCtx(group) {
  return {
    kit: new Kit(), group, windows: [], houses: [], bulbs: [],
    paneGeo: new THREE.PlaneGeometry(1.06, 1.24), glowGeo: new THREE.PlaneGeometry(4.2, 4.2), spillGeo: new THREE.PlaneGeometry(1, 1),
  };
}
function glowApi(ctx) {
  const setWindowGlow = (i, hex, intensity = 1) => {
    const w = ctx.windows[i]; if (!w) return;
    w.color.set(hex); w.intensity = intensity;
    const k = Math.min(1, Math.max(0, intensity));
    w.pane.material.color.copy(OFF_PANE).lerp(w.color, k);
    const boost = 1.3 + (1 - (0.3 * w.color.r + 0.59 * w.color.g + 0.11 * w.color.b)) * 1.6;
    w.glow.material.color.copy(w.color).multiplyScalar(boost * Math.max(0, intensity)); w.glow.material.opacity = 1;
    const h = w.house; if (h.spill) {
      const c = new THREE.Color(0); let s = 0;
      for (const x of h.windows) { c.r += x.color.r * x.intensity; c.g += x.color.g * x.intensity; c.b += x.color.b * x.intensity; s += x.intensity; }
      if (s > 0) c.multiplyScalar(1 / s);
      const boost = 1.2 + (1 - (0.3 * c.r + 0.59 * c.g + 0.11 * c.b)) * 1.2;
      h.spill.material.color.copy(c).multiplyScalar(boost); h.spill.material.opacity = Math.min(1, 0.85 * s / h.windows.length);
    }
  };
  const setAllGlow = (hex, intensity = 1) => ctx.windows.forEach((_, i) => setWindowGlow(i, hex, intensity));
  return { setWindowGlow, setAllGlow };
}
function addTree(kit, r, x, y, z, s = 1) {
  if (r() < 0.55) {
    kit.cyl(0x6b4630, 0.22 * s, 1.4 * s, x, y, z, 6);
    const c = pick(r, [0x2f7d3a, 0x3c8f45, 0x276b35, 0x4a9a4a]);
    kit.blob(c, 1.5 * s, x, y + 2.4 * s, z, 1.0); kit.blob(c, 1.0 * s, x + 0.6 * s, y + 3.3 * s, z + 0.2 * s, 1);
  } else {
    kit.cyl(0x5e3d2a, 0.2 * s, 1.0 * s, x, y, z, 6);
    const c = pick(r, [0x1f5e3a, 0x2a6e45, 0x245a36]);
    for (let k = 0; k < 3; k++) kit.add(new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0), c, mtx(x, y + (0.9 + k * 1.0) * s, z, 0, k, 0, (1.5 - k * 0.38) * s, 1.7 * s, (1.5 - k * 0.38) * s));
  }
}
function addCar(kit, color, x, z, ry, parent) {
  const M = mul(parent, mtx(x, 0, z, 0, ry, 0));
  kit.box(color, 1.9, 0.75, 3.9, 0, 0.35, 0, 0, M);
  kit.box(color, 1.7, 0.12, 2.0, 0, 1.68, -0.2, 0, M);
  kit.box(0x223049, 1.6, 0.58, 1.9, 0, 1.1, -0.2, 0, M);
  for (const sx of [-1, 1]) for (const sz of [-1.25, 1.25]) kit.add(G.cyl(10), 0x1b1b1f, mtx(sx > 0 ? 1.0 : -0.7, 0.38, sz, 0, 0, Math.PI / 2, 0.38, 0.3, 0.38), M);
  kit.box(0xfff1b0, 0.4, 0.18, 0.06, -0.6, 0.78, 1.95, 0, M); kit.box(0xfff1b0, 0.4, 0.18, 0.06, 0.6, 0.78, 1.95, 0, M);
  kit.box(0xd02020, 0.4, 0.16, 0.06, -0.6, 0.8, -1.95, 0, M); kit.box(0xd02020, 0.4, 0.16, 0.06, 0.6, 0.8, -1.95, 0, M);
}
function addStreetlight(kit, x, z, ry, bulbs, parent) {
  const M = mul(parent, mtx(x, 0, z, 0, ry, 0));
  kit.cyl(0x2c2f38, 0.12, 4.6, 0, 0, 0, 8, M);
  kit.box(0x2c2f38, 0.12, 0.12, 1.4, 0, 4.5, 0.6, 0, M);
  kit.box(0x2c2f38, 0.5, 0.18, 0.7, 0, 4.4, 1.25, 0, M);
  kit.box(0xfff2c0, 0.4, 0.06, 0.55, 0, 4.36, 1.25, 0, M);
  bulbs.push(V(0, 4.25, 1.25).applyMatrix4(M));
}

// ---------------------------------------------------------------- 2. TOWN
const roadX = z => 7 * Math.sin(z / 20);
const roadA = z => Math.atan2((7 / 20) * Math.cos(z / 20), 1);
/**
 * buildTown({glowColor, glowIntensity, seed}) → {group, windows, setWindowGlow(i,hex,int), setAllGlow(hex,int), houses, anchors, update(t)}
 * Road runs along -z (z +30 … -110), gently S-curved. Camera looks toward -z.
 */
export function buildTown({ glowColor = PURPLE, glowIntensity = 1, seed = 7 } = {}) {
  const group = new THREE.Group(); group.name = 'town';
  const r = rngFrom(seed), ctx = makeHouseCtx(group), kit = ctx.kit;
  // ground with hills away from the street
  const hillH = (x, z) => {
    const d = Math.abs(x - roadX(z));
    const n = Math.sin(x * 0.07 + 1.3) * Math.cos(z * 0.05) * 0.5 + 0.5 + Math.sin(x * 0.13 - z * 0.09) * 0.25;
    return smooth(19, 55, d) * (3 + 9 * n) + smooth(-90, -150, z) * 18 * (0.6 + 0.4 * Math.sin(x * 0.05));
  };
  {
    const g = new THREE.PlaneGeometry(420, 420, 60, 60).rotateX(-Math.PI / 2).translate(0, 0, -60).toNonIndexed();
    const p = g.attributes.position, col = new Float32Array(p.count * 3), base = [0x2f6b33, 0x2a6230, 0x357538, 0x29592c].map(c => new THREE.Color(c));
    for (let i = 0; i < p.count; i++) p.setY(i, hillH(p.getX(i), p.getZ(i)) - 0.02);
    for (let i = 0; i < p.count; i += 3) { const c = base[Math.floor(r() * 4)]; for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    kit.add(g);
  }
  // road + sidewalks as ribbons
  const ribbon = (a, b, y, color) => {
    const pos = [];
    for (let z = 34; z > -130; z -= 2) {
      const z2 = z - 2, p = (zz, o) => { const A = roadA(zz); return [roadX(zz) + Math.cos(A) * o, y, zz - Math.sin(A) * o]; };
      const [a1, b1, a2, b2] = [p(z, a), p(z, b), p(z2, a), p(z2, b)];
      pos.push(...a1, ...a2, ...b1, ...b1, ...a2, ...b2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    kit.add(g, color);
  };
  ribbon(3.6, -3.6, 0.04, 0x3b3e48);
  ribbon(5.4, 3.6, 0.14, 0xa7a49c); ribbon(-3.6, -5.4, 0.14, 0xa7a49c);
  for (let z = 30; z > -128; z -= 5) kit.box(0xf3d34a, 0.18, 0.02, 2.2, roadX(z), 0.05, z, roadA(z));
  // houses
  const houses = [];
  for (let side = -1; side <= 1; side += 2) {
    for (let k = 0; k < 9; k++) {
      const z = 16 - k * 12.5 + (side > 0 ? 5 : 0), A = roadA(z), off = 11.5 + r() * 1.2;
      const x = roadX(z) + side * Math.cos(A) * off, zz = z - side * Math.sin(A) * off;
      const ry = side > 0 ? A - Math.PI / 2 : A + Math.PI / 2;
      const M = mtx(x, 0, zz, 0, ry, 0);
      houses.push(addHouse(ctx, M, { rng: r, w: 5.4 + r() * 1.6, d: 5.4, stories: r() < 0.5 ? 2 : 1, hip: r() < 0.35, wall: WALLS[(k * 3 + (side > 0 ? 1 : 0)) % WALLS.length], roof: pick(r, ROOFS), door: pick(r, [0x7a3e2a, 0x2f4470, 0xc0392b, 0x2e7d4f]) }));
      // driveway, mailbox, hedge, garden fence
      kit.box(0x9e9a92, 2.6, 0.06, 4.8, 3.6, 0, 5.2, 0, M);
      kit.cyl(0x5a3d2b, 0.06, 1.0, -2.6, 0, 6.6, 6, M); kit.box(pick(r, [0x2e6bd1, 0xd03a3a, 0x333333]), 0.4, 0.35, 0.6, -2.6, 1.0, 6.6, 0, M);
      if (r() < 0.6) for (let f = -3.6; f <= 1.8; f += 0.45) kit.box(0xf4f0e6, 0.12, 0.8, 0.08, f, 0, 7.2, 0, M);
      if (r() < 0.7) kit.blob(0x2f7a3a, 0.7, -3.4, 0.45, 2.9, 0.8, M);
      if (r() < 0.8) { const P = V(-5.2 + r(), 0, -1 - r() * 3).applyMatrix4(M); addTree(kit, r, P.x, hillH(P.x, P.z), P.z, 0.9 + r() * 0.4); }
    }
  }
  // back trees on the slopes
  for (let i = 0; i < 70; i++) {
    const z = 30 - r() * 170, side = r() < 0.5 ? -1 : 1, x = roadX(z) + side * (19 + r() * 40);
    addTree(kit, r, x, hillH(x, z) - 0.2, z, 1 + r() * 0.8);
  }
  // streetlights & cars
  const bulbs = [], pools = [];
  for (let z = 26, i = 0; z > -110; z -= 15, i++) {
    const side = i % 2 ? 1 : -1, A = roadA(z), x = roadX(z) + side * Math.cos(A) * 4.7, zz = z - side * Math.sin(A) * 4.7;
    addStreetlight(kit, x, zz, A + (side > 0 ? -Math.PI / 2 : Math.PI / 2), bulbs);
    pools.push(V(roadX(z) + side * Math.cos(A) * 3.6, 0.08, z - side * Math.sin(A) * 3.6));
  }
  const carCols = [0xe63946, 0x3a86ff, 0xffbe0b, 0xf1f1f1, 0x2ec4b6, 0xff7aa2, 0x6c757d];
  for (let i = 0; i < 8; i++) {
    const z = 20 - i * 15 - r() * 4, side = i % 2 ? 1 : -1, A = roadA(z), o = 2.6;
    addCar(kit, carCols[i % carCols.length], roadX(z) + side * Math.cos(A) * o, z - side * Math.sin(A) * o, A + (r() < 0.5 ? Math.PI : 0));
  }
  // distant big hills
  const hillCols = [0x1d4a2b, 0x22552f, 0x1a4026];
  for (let i = 0; i < 9; i++) kit.blob(hillCols[i % 3], 40 + r() * 30, -160 + i * 42 + r() * 10, -18, -200 - r() * 40, 0.55, null, 1);
  const town = kit.build();
  group.add(town);
  // light pools on road + bulb glows
  const poolGeo = mergeGeometries(pools.map(p => new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2).translate(p.x, p.y, p.z)));
  const poolMesh = new THREE.Mesh(poolGeo, glowMat(0xffc46b, 0.45)); poolMesh.renderOrder = 3; group.add(poolMesh);
  group.add(glowPoints(bulbs, 0xffd27a, 5.5, 0.9));
  group.add(glowPoints(ctx.bulbs, 0xffd27a, 2.2, 0.8));
  // moon + stars
  const moon = moonSprite(); moon.position.set(28, 70, -230); moon.scale.setScalar(80); group.add(moon);
  group.add(stars(seed + 3));
  const api = glowApi(ctx);
  api.setAllGlow(glowColor, glowIntensity);
  return {
    group, windows: ctx.windows.map(w => w.pane), houses, moon, ...api,
    anchors: {
      droneStart: { position: V(-3, 15, 36), target: V(0, 2, -12) },
      droneEnd: { position: V(3, 44, 4), target: V(0, 0, -42) },
      streetLevel: { position: V(1, 1.7, 22), target: V(0, 2.5, 0) },
    },
    roadX,
  };
}

// ---------------------------------------------------------------- 3. COURT
function courtTexture() {
  return canvasTex(1024, 768, (g, w, h) => {
    g.fillStyle = '#8d8f95'; g.fillRect(0, 0, w, h);
    const r = rngFrom(42);
    for (let i = 0; i < 3000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'; g.fillRect(r() * w, r() * h, 3, 3); }
    // painted key (hoop at top edge)
    g.fillStyle = '#2f6fd6'; g.fillRect(w / 2 - 140, 0, 280, 330);
    g.strokeStyle = '#ffffff'; g.lineWidth = 10;
    g.strokeRect(14, 14, w - 28, h - 28);
    g.strokeRect(w / 2 - 140, 14, 280, 316);
    g.beginPath(); g.arc(w / 2, 330, 120, 0, Math.PI); g.stroke();
    g.beginPath(); g.moveTo(90, 14); g.lineTo(90, 200); g.arc(w / 2, 200, w / 2 - 90, Math.PI, 0, true); g.lineTo(w - 90, 14); g.stroke();
    g.beginPath(); g.arc(w / 2, h - 14, 110, Math.PI, 0); g.stroke();
  });
}
/**
 * buildCourt() → {group, anchors:{heroSpot, tableSpot, hoop, cam}, windows, setAllGlow, setWindowGlow, update(t)}
 * Court 13 x 10 centred at origin; hoop at z=-4.6 facing +z. Camera from +z.
 */
export function buildCourt({ seed = 11, glowColor = 0xffc96b } = {}) {
  const group = new THREE.Group(); group.name = 'court';
  const r = rngFrom(seed), ctx = makeHouseCtx(group), kit = ctx.kit;
  // grass
  {
    const g = new THREE.PlaneGeometry(80, 70, 24, 20).rotateX(-Math.PI / 2).toNonIndexed();
    const p = g.attributes.position, col = new Float32Array(p.count * 3), cs = [0x2f6b33, 0x2a6230, 0x357538].map(c => new THREE.Color(c));
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, smooth(16, 34, Math.hypot(x, z * 1.2)) * 6 * (0.5 + 0.5 * Math.sin(x * 0.2))); }
    for (let i = 0; i < p.count; i += 3) { const c = cs[Math.floor(r() * 3)]; for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); kit.add(g);
  }
  const CW = 13, CD = 10;
  kit.box(0x7c7e84, CW + 0.4, 0.1, CD + 0.4, 0, -0.02, 0);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(CW, CD).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: courtTexture(), roughness: 0.95 }));
  pad.position.y = 0.085; pad.receiveShadow = true; group.add(pad);
  // hoop
  const hz = -CD / 2 + 0.2;
  kit.cyl(0x2b2e36, 0.14, 3.6, 0, 0, hz - 0.9, 8);
  kit.box(0x2b2e36, 0.16, 0.16, 1.1, 0, 3.4, hz - 0.45);
  kit.box(0xf07a1a, 2.1, 1.3, 0.1, 0, 2.95, hz + 0.1);
  kit.box(0xffffff, 0.8, 0.08, 0.04, 0, 3.12, hz + 0.16); kit.box(0xffffff, 0.8, 0.08, 0.04, 0, 3.62, hz + 0.16);
  kit.box(0xffffff, 0.08, 0.58, 0.04, -0.36, 3.12, hz + 0.16); kit.box(0xffffff, 0.08, 0.58, 0.04, 0.36, 3.12, hz + 0.16);
  kit.add(new THREE.TorusGeometry(0.34, 0.035, 6, 18).rotateX(Math.PI / 2), 0xe8451c, mtx(0, 3.05, hz + 0.55));
  const net = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.22, 0.5, 12, 2, true), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.8 }));
  net.position.set(0, 2.8, hz + 0.55); group.add(net);
  // fence
  const fenceRun = (x1, z1, x2, z2) => {
    const L = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(x2 - x1, z2 - z1), n = Math.round(L / 0.36);
    for (let i = 0; i <= n; i++) { const t = i / n; kit.box(pick(r, [0x9a6a43, 0x8f6140, 0xa5744a]), 0.3, 1.9 + (i % 2) * 0.08, 0.08, x1 + (x2 - x1) * t, 0, z1 + (z2 - z1) * t, a + Math.PI / 2); }
    kit.box(0x6e4a30, 0.08, 0.12, L, (x1 + x2) / 2, 1.3, (z1 + z2) / 2, a);
    kit.box(0x6e4a30, 0.08, 0.12, L, (x1 + x2) / 2, 0.4, (z1 + z2) / 2, a);
  };
  const FX = 9.5, FZb = -8, FZf = 8;
  fenceRun(-FX, FZb, FX, FZb); fenceRun(-FX, FZb, -FX, FZf); fenceRun(FX, FZb, FX, FZf);
  // houses behind
  ctx.windows.length = 0;
  [[-11, -17, 0xf5c542, 2], [0.5, -19, 0x4f9be0, 2], [11.5, -16.5, 0xf28cb1, 1], [-21, -10, 0xe05a4f, 1], [21, -8, 0x7fd1b9, 2]].forEach(([x, z, wall, st], i) => {
    const ry = Math.atan2(-x, -z) + Math.PI;
    addHouse(ctx, mtx(x, 0, z, 0, i < 3 ? 0 : ry * 0 + (x < 0 ? Math.PI / 2 : -Math.PI / 2), 0), { rng: r, w: 6.2, d: 5.6, stories: st, hip: i === 1, wall, roof: pick(r, ROOFS), door: 0x7a3e2a, spill: false });
  });
  for (let i = 0; i < 14; i++) { const a = -Math.PI * 0.95 + i * 0.14, R = 25 + r() * 6; addTree(kit, r, Math.cos(a) * R, 0.5, Math.sin(a) * R * 0.9 - 4, 1.1 + r() * 0.5); }
  // string-light poles + strands
  const poles = [V(-8.6, 0, -7.4), V(8.6, 0, -7.4), V(-8.6, 0, 6.5), V(8.6, 0, 6.5)];
  poles.forEach(p => { kit.cyl(0x5a3d2b, 0.1, 4.3, p.x, 0, p.z, 6); });
  const strands = [[0, 1], [0, 3], [1, 2], [0, 2], [1, 3]];
  const bulbPos = [], bulbCol = [], linePts = [];
  const bulbColors = [0xfff0b0, 0xffd36a, 0xffb347, 0xfff0b0, 0xff8fa3, 0x9fd8ff];
  strands.forEach(([a, b], si) => {
    const A = poles[a].clone().setY(4.2), B = poles[b].clone().setY(4.2), L = A.distanceTo(B), n = Math.round(L / 0.55), sag = 0.9 + 0.1 * si;
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, P = A.clone().lerp(B, t); P.y -= sag * 4 * t * (1 - t);
      if (prev) linePts.push(prev, P.clone()); prev = P.clone();
      if (i > 0 && i < n) { bulbPos.push(P.clone().setY(P.y - 0.12)); bulbCol.push(bulbColors[(i + si) % bulbColors.length]); }
    }
  });
  const wire = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(linePts), new THREE.LineBasicMaterial({ color: 0x1c1c22 }));
  group.add(wire);
  const bulbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.09, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbPos.length);
  bulbPos.forEach((p, i) => { bulbs.setMatrixAt(i, mtx(p.x, p.y, p.z)); bulbs.setColorAt(i, new THREE.Color(bulbCol[i])); });
  group.add(bulbs);
  group.add(glowPoints(bulbPos, 0xffd27a, 1.1, 0.75));
  // warm fill from the strings
  [V(-3, 3.6, -1), V(3.5, 3.6, 2)].forEach(p => { const l = new THREE.PointLight(0xffc27a, 26, 0, 2); l.position.copy(p); group.add(l); });
  // round white table + chairs
  const T = V(3.4, 0, 4.0);
  kit.cyl(0xf4f4f0, 0.75, 0.06, T.x, 0.8, T.z, 18); kit.cyl(0xdcdcd6, 0.06, 0.8, T.x, 0, T.z, 8); kit.cyl(0xdcdcd6, 0.35, 0.05, T.x, 0, T.z, 12);
  [[-1.0, 0.2], [0.4, -1.0]].forEach(([dx, dz]) => { const x = T.x + dx, z = T.z + dz; kit.box(0xf4f4f0, 0.5, 0.06, 0.5, x, 0.5, z); kit.box(0xf4f4f0, 0.5, 0.55, 0.06, x, 0.55, z + (dz < 0 ? -0.25 : 0.25)); for (const a of [-0.2, 0.2]) for (const b of [-0.2, 0.2]) kit.box(0xdcdcd6, 0.05, 0.5, 0.05, x + a, 0, z + b); });
  // balloons on fence & table
  const balloonCols = [0xff4d6d, 0xffd93d, 0x4cc9f0, 0xffffff, 0xb5179e, 0xff9f1c];
  const strings = [];
  [[-FX + 0.1, -6.5], [-FX + 0.1, -2], [FX - 0.1, -5], [FX - 0.1, 1.5], [-3.5, FZb + 0.1], [4, FZb + 0.1]].forEach(([x, z], k) => {
    for (let j = 0; j < 3; j++) {
      const bx = x + (j - 1) * 0.35 + (x < 0 ? 0.3 : x > 0 && Math.abs(x) > 8 ? -0.3 : 0), by = 2.6 + j * 0.25 + (j === 1 ? 0.35 : 0), bz = z + (Math.abs(x) > 8 ? (j - 1) * 0.3 : 0.3);
      kit.blob(balloonCols[(k * 3 + j) % balloonCols.length], 0.3, bx, by, bz, 1.2, null, 1);
      strings.push(V(bx, by - 0.36, bz), V(x, 1.8, z));
    }
  });
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(strings), new THREE.LineBasicMaterial({ color: 0xeeeeee })));
  // bench by fence
  kit.box(0x9a6a43, 2.6, 0.1, 0.5, -6.8, 0.5, 2.5, Math.PI / 2); kit.box(0x5a3d2b, 0.1, 0.5, 0.4, -6.8, 0, 1.4); kit.box(0x5a3d2b, 0.1, 0.5, 0.4, -6.8, 0, 3.6);
  group.add(kit.build());
  group.add(glowPoints(ctx.bulbs, 0xffd27a, 1.8, 0.7));
  const moon = moonSprite(); moon.position.set(-30, 55, -140); moon.scale.setScalar(50); group.add(moon);
  group.add(stars(seed));
  const api = glowApi(ctx); api.setAllGlow(glowColor, 1);
  return {
    group, windows: ctx.windows.map(w => w.pane), ...api, moon, bulbs,
    anchors: {
      heroSpot: V(0, 0, 0.8), tableSpot: V(T.x, 0.86, T.z), hoop: V(0, 3.05, hz + 0.55),
      cam: { position: V(0, 2.3, 10), target: V(0, 1.9, -1.5) },
    },
  };
}

// ---------------------------------------------------------------- 4. ROOMS
const ROOM_VARIANTS = {
  hero: { wall: '#4f7fd6', floor: 0xb07a4a, accent: 0xffd93d, rug: 0xffd93d, bedCol: 0x3a5fb0, blanket: 0xffd93d, sofa: null, bed: true, desk: true },
  sister: { wall: '#f6a9c9', floor: 0xc8956a, accent: 0xff5fa2, rug: 0xffffff, bedCol: 0xffffff, blanket: 0xff7eb6, bed: true, desk: true },
  linda: { wall: '#8fd6c2', floor: 0xc8956a, accent: 0xff7a59, rug: 0xfff3d6, bedCol: 0xffffff, blanket: 0xff9a6b, bed: true, desk: true },
  kevin: { wall: '#86c46f', floor: 0x9c6a42, accent: 0xff8c1a, rug: 0x333a4a, bedCol: 0x333a4a, blanket: 0xff8c1a, bed: true, desk: true },
  adam: { wall: '#e9d6a9', floor: 0xa66f42, accent: 0x2f8f5f, rug: 0xc0392b, sofa: 0x2f8f5f, bed: false, desk: false },
  grandma: { wall: 'flowers', floor: 0x7a2f3a, accent: 0xb24a7a, rug: 0xe8c27a, armchair: 0xa04a78, bed: false, desk: false },
};
function wallTexture(kind, w = 512, h = 256) {
  if (kind === 'flowers') return canvasTex(512, 512, (g) => {
    g.fillStyle = '#f3e3c8'; g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#e7d3b0'; for (let x = 0; x < 512; x += 64) g.fillRect(x, 0, 6, 512);
    const r = rngFrom(5);
    for (let y = 32; y < 512; y += 64) for (let x = (y / 64) % 2 ? 0 : 32; x < 540; x += 64) {
      const c = ['#d9506f', '#e98ab0', '#c0392b', '#7f8fd0'][Math.floor(r() * 4)];
      g.fillStyle = '#6aa266'; g.beginPath(); g.ellipse(x + 10, y + 8, 9, 4, 0.6, 0, 7); g.fill();
      g.fillStyle = c; for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.beginPath(); g.arc(x + Math.cos(a) * 8, y + Math.sin(a) * 8, 7, 0, 7); g.fill(); }
      g.fillStyle = '#ffd93d'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    }
  });
  return canvasTex(w, h, (g) => {
    g.fillStyle = kind; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.10)'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 12, h);
  });
}
function nightWindowTex(seed = 3) {
  return canvasTex(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1433'); gr.addColorStop(1, '#2d3f78');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = rngFrom(seed); g.fillStyle = '#ffffff'; for (let i = 0; i < 40; i++) g.fillRect(r() * w, r() * h * 0.6, 2, 2);
    g.fillStyle = 'rgba(255,240,200,0.25)'; g.beginPath(); g.arc(190, 60, 36, 0, 7); g.fill();
    g.fillStyle = '#fff5d6'; g.beginPath(); g.arc(190, 60, 22, 0, 7); g.fill();
    g.fillStyle = '#1d3a26'; g.beginPath(); g.moveTo(0, 200); g.quadraticCurveTo(80, 150, 160, 190); g.quadraticCurveTo(220, 170, 256, 185); g.lineTo(256, 256); g.lineTo(0, 256); g.fill();
    for (let i = 0; i < 4; i++) { const x = 10 + i * 64, hh = 40 + r() * 20; g.fillStyle = '#1a2240'; g.fillRect(x, 256 - hh - 10, 48, hh + 10); g.beginPath(); g.moveTo(x - 4, 256 - hh - 10); g.lineTo(x + 24, 256 - hh - 32); g.lineTo(x + 52, 256 - hh - 10); g.fill(); g.fillStyle = '#ffd36a'; g.fillRect(x + 8, 256 - hh + 4, 10, 10); g.fillRect(x + 30, 256 - hh + 4, 10, 10); }
  });
}
function posterTex(kind) {
  return canvasTex(256, 360, (g, w, h) => {
    const P = {
      a: ['#ff5d8f', '#ffd93d', '#2b2d42'], b: ['#3a86ff', '#ffbe0b', '#ffffff'], c: ['#06d6a0', '#ef476f', '#073b4c'],
      d: ['#ffd93d', '#ff8c1a', '#1e1e2a'], e: ['#c77dff', '#ffffff', '#3c096c'],
    }[kind] || ['#ffd93d', '#ff8c1a', '#222'];
    g.fillStyle = P[0]; g.fillRect(0, 0, w, h);
    g.fillStyle = P[2]; g.fillRect(10, 10, w - 20, h - 20);
    g.fillStyle = P[0]; g.beginPath(); g.arc(w / 2, h * 0.42, 80, 0, 7); g.fill();
    g.fillStyle = P[1]; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, R = i % 2 ? 26 : 60; g.lineTo(w / 2 + Math.cos(a) * R, h * 0.42 + Math.sin(a) * R); } g.fill();
    g.fillStyle = P[1]; g.fillRect(40, h - 90, w - 80, 22); g.fillRect(60, h - 58, w - 120, 14);
  });
}
function heroPosterPlaceholder() {
  return canvasTex(256, 360, (g, w, h) => {
    g.fillStyle = '#ffd93d'; g.fillRect(0, 0, w, h); g.fillStyle = '#1e1e2a'; g.fillRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#ffd93d'; g.font = `900 40px ${FONT}`; g.textAlign = 'center'; g.fillText('LOEK', w / 2, 150); g.fillText('IT UP', w / 2, 200);
  });
}
function calendarTex(text = 'TUESDAY') {
  return canvasTex(512, 640, (g, w, h) => {
    g.fillStyle = '#fffdf6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d62828'; g.fillRect(0, 0, w, 150);
    g.fillStyle = '#ffffff'; g.font = `900 48px ${FONT}`; g.textAlign = 'center'; g.fillText('THIS WEEK', w / 2, 100);
    g.fillStyle = '#111'; let fs = 104; g.font = `900 ${fs}px ${FONT}`; while (g.measureText(text).width > w - 40) g.font = `900 ${--fs}px ${FONT}`;
    g.fillText(text, w / 2, 280);
    g.fillStyle = '#d62828'; g.font = `900 170px ${FONT}`; g.fillText('2', w / 2, 470);
    g.strokeStyle = '#bbb'; g.lineWidth = 3;
    for (let i = 0; i < 7; i++) g.strokeRect(20 + i * 67, 520, 67, 50);
    g.fillStyle = '#d62828'; g.beginPath(); g.arc(20 + 1 * 67 + 33, 545, 20, 0, 7); g.fill();
    g.fillStyle = '#333'; for (let x = 60; x < w; x += 130) { g.beginPath(); g.arc(x, 18, 10, 0, 7); g.fill(); }
  });
}
/**
 * buildRoom(variant) → {group, anchors:{seatSpot,deskSpot,bedSpot,cam}, laptopScreenMesh, posterMesh, calendarMesh, lamp}
 * Room 7 wide (x -3.5..3.5), back wall at z=-3, open toward +z, height 3.4. Spots: {position, rotationY} (rotationY: +z-forward char faces that way).
 */
export function buildRoom(variant = 'hero') {
  const v = ROOM_VARIANTS[variant] || ROOM_VARIANTS.hero;
  const group = new THREE.Group(); group.name = 'room-' + variant;
  const kit = new Kit(), r = rngFrom(variant.length * 17 + 3);
  const W = 5.6, Hh = 4.0, BZ = -3, FZ = 8, FLZ = 9;
  kit.box(v.floor, W, 0.1, FLZ - BZ, 0, -0.1, (BZ + FLZ) / 2);
  for (let x = -W / 2 + 0.5; x < W / 2; x += 0.5) kit.box(new THREE.Color(v.floor).multiplyScalar(0.82).getHex(), 0.03, 0.005, FLZ - BZ, x, 0, (BZ + FLZ) / 2);
  const wt = wallTexture(v.wall); wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
  const wallMat = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.95 });
  const mkWall = (w, h, x, y, z, ry) => { const tt = wt.clone(); tt.repeat.set(w / (v.wall === 'flowers' ? 2 : 3.5), h / (v.wall === 'flowers' ? 2 : 1.75)); tt.needsUpdate = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat.clone()); m.material.map = tt; m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; group.add(m); return m; };
  mkWall(W, Hh, 0, Hh / 2, BZ, 0);
  mkWall(FZ - BZ, Hh, -W / 2, Hh / 2, (BZ + FZ) / 2, Math.PI / 2);
  mkWall(FZ - BZ, Hh, W / 2, Hh / 2, (BZ + FZ) / 2, -Math.PI / 2);
  // baseboards + ceiling strip
  kit.box(0xffffff, W, 0.15, 0.05, 0, 0, BZ + 0.02); kit.box(0xffffff, 0.05, 0.15, FZ - BZ, -W / 2 + 0.02, 0, (BZ + FZ) / 2); kit.box(0xffffff, 0.05, 0.15, FZ - BZ, W / 2 - 0.02, 0, (BZ + FZ) / 2);
  { const c = new THREE.Mesh(new THREE.PlaneGeometry(W, FZ - BZ).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6f685f, roughness: 1 })); c.position.set(0, Hh, (BZ + FZ) / 2); group.add(c); }
  kit.box(0xffffff, W, 0.12, 0.1, 0, Hh - 0.12, BZ + 0.05);
  // window with night outside
  const WX = variant === 'adam' ? -1.9 : 0.5, WY = 1.9;
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.3), new THREE.MeshBasicMaterial({ map: nightWindowTex(variant.length), toneMapped: false }));
  outside.position.set(WX, WY, BZ + 0.02); group.add(outside);
  kit.box(0xffffff, 1.7, 0.1, 0.12, WX, WY - 0.7, BZ); kit.box(0xffffff, 1.7, 0.1, 0.12, WX, WY + 0.65, BZ);
  kit.box(0xffffff, 0.1, 1.4, 0.12, WX - 0.8, WY - 0.7, BZ); kit.box(0xffffff, 0.1, 1.4, 0.12, WX + 0.8, WY - 0.7, BZ);
  kit.box(0xffffff, 0.06, 1.3, 0.1, WX, WY - 0.65, BZ); kit.box(0xffffff, 1.5, 0.06, 0.1, WX, WY, BZ);
  kit.box(0xffffff, 1.9, 0.08, 0.3, WX, WY - 0.75, BZ + 0.1);
  const cur = new THREE.Color(v.accent).lerp(new THREE.Color(0xffffff), 0.35).getHex();
  kit.box(cur, 0.45, 1.9, 0.1, WX - 1.05, WY - 1.0, BZ + 0.12); kit.box(cur, 0.45, 1.9, 0.1, WX + 1.05, WY - 1.0, BZ + 0.12);
  kit.box(0x777777, 2.6, 0.05, 0.05, WX, WY + 0.95, BZ + 0.15);
  // rug
  kit.cyl(v.rug, 1.4, 0.03, 0.2, 0, 0.3, 20, null, 0, 0);
  const anchors = { cam: { position: V(0, 1.9, 7.2), target: V(-0.1, 1.35, -1) } };
  let laptopScreenMesh = null, posterMesh = null, calendarMesh = null;
  const posters = [];
  // DESK + CHAIR + LAPTOP + LAMP (left wall)
  if (v.desk) {
    const dx = -W / 2 + 0.45, dz = -0.9;
    kit.box(0xe9dcc4, 0.8, 0.07, 1.6, dx, 0.84, dz);
    for (const a of [-0.7, 0.7]) kit.box(0xd3c4a8, 0.7, 0.84, 0.06, dx, 0, dz + a);
    kit.box(0xd3c4a8, 0.6, 0.5, 0.5, dx, 0.3, dz + 0.4);
    // chair
    const cx = dx + 1.05;
    kit.box(0x2b2e36, 0.55, 0.08, 0.55, cx, 0.52, dz); kit.box(0x2b2e36, 0.08, 0.7, 0.5, cx + 0.27, 0.6, dz);
    kit.cyl(0x555a66, 0.05, 0.5, cx, 0.03, dz, 6); kit.cyl(0x555a66, 0.3, 0.04, cx, 0, dz, 5);
    kit.box(v.accent, 0.5, 0.06, 0.5, cx, 0.6, dz);
    anchors.deskSpot = { position: V(cx, 0, dz), rotationY: -Math.PI / 2, seatY: 0.62 };
    // laptop (faces +x, turned toward camera)
    const LM = mtx(dx + 0.1, 0.91, dz, 0, Math.PI / 2 - 0.45, 0);
    kit.box(0x9aa0aa, 0.62, 0.03, 0.42, 0, 0, 0, 0, LM);
    kit.box(0x5c6270, 0.5, 0.005, 0.2, 0, 0.03, 0.05, 0, LM);
    const SM = mul(LM, mtx(0, 0.02, -0.2, -0.28, 0, 0));
    kit.box(0x9aa0aa, 0.62, 0.4, 0.025, 0, 0, 0, 0, SM);
    laptopScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.35), new THREE.MeshBasicMaterial({ color: 0x223355, toneMapped: false }));
    laptopScreenMesh.applyMatrix4(mul(SM, mtx(0, 0.2, 0.014))); group.add(laptopScreenMesh);
    // desk lamp
    kit.cyl(0x333333, 0.12, 0.03, dx - 0.15, 0.91, dz - 0.6, 10); kit.cyl(0x333333, 0.02, 0.5, dx - 0.15, 0.93, dz - 0.6, 5, null, 0, 0.3);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.2, 10, 1, true), new THREE.MeshBasicMaterial({ color: v.accent, side: THREE.DoubleSide, toneMapped: false }));
    shade.position.set(dx - 0.05, 1.42, dz - 0.6); shade.rotation.z = -0.5; group.add(shade);
    const ll = new THREE.PointLight(0xffd59a, 5, 0, 2); ll.position.set(dx + 0.15, 1.3, dz - 0.5); group.add(ll);
    group.add(glowPoints([V(dx + 0.02, 1.32, dz - 0.6)], 0xffd27a, 0.9, 0.7));
    // books + mug
    [0xe63946, 0x3a86ff, 0x2ec4b6].forEach((c, i) => kit.box(c, 0.3, 0.06, 0.22, dx - 0.05, 0.91 + i * 0.06, dz + 0.55, i * 0.2));
    kit.cyl(0xffffff, 0.05, 0.1, dx - 0.1, 0.91, dz + 0.25, 8);
  }
  // BED (right wall)
  if (v.bed) {
    const bx = W / 2 - 0.75, bz0 = BZ + 0.05;
    kit.box(0x8a5a3a, 1.4, 0.35, 2.7, bx, 0, bz0 + 1.35);
    kit.box(0x8a5a3a, 1.4, 1.2, 0.1, bx, 0, bz0 + 0.05);
    kit.box(v.bedCol, 1.3, 0.25, 2.6, bx, 0.35, bz0 + 1.35);
    kit.box(0xffffff, 0.9, 0.16, 0.45, bx, 0.6, bz0 + 0.45);
    kit.box(v.blanket, 1.36, 0.1, 1.75, bx, 0.58, bz0 + 1.75);
    kit.box(v.blanket, 0.06, 0.4, 1.75, bx - 0.68, 0.28, bz0 + 1.75);
    anchors.bedSpot = { position: V(bx, 0.62, bz0 + 1.4), rotationY: -Math.PI / 2 };
    // nightstand
    kit.box(0xd3c4a8, 0.5, 0.55, 0.45, bx - 1.05, 0, bz0 + 0.3);
  }
  // SOFA (adam)
  if (v.sofa) {
    const sx = 0.6, sz = BZ + 0.55, c = v.sofa, c2 = new THREE.Color(c).multiplyScalar(0.8).getHex();
    kit.box(c2, 2.6, 0.42, 0.95, sx, 0, sz + 0.2); kit.box(c, 2.6, 0.85, 0.3, sx, 0.3, sz - 0.2);
    kit.box(c, 0.3, 0.7, 1.0, sx - 1.3, 0, sz + 0.2); kit.box(c, 0.3, 0.7, 1.0, sx + 1.3, 0, sz + 0.2);
    kit.box(c, 1.05, 0.14, 0.8, sx - 0.55, 0.42, sz + 0.25); kit.box(c, 1.05, 0.14, 0.8, sx + 0.55, 0.42, sz + 0.25);
    kit.box(0xffd93d, 0.4, 0.4, 0.14, sx + 0.95, 0.55, sz - 0.0, 0, null, -0.2, 0.2);
    anchors.seatSpot = { position: V(sx - 0.5, 0.56, sz + 0.3), rotationY: 0 };
    kit.box(0x8a5a3a, 1.3, 0.06, 0.7, sx, 0.42, sz + 1.6);
    for (const a of [-0.55, 0.55]) for (const b of [-0.28, 0.28]) kit.box(0x6b4630, 0.06, 0.42, 0.06, sx + a, 0, sz + 1.6 + b);
    kit.cyl(0xffffff, 0.05, 0.1, sx + 0.3, 0.48, sz + 1.6, 8); kit.box(0xff4d6d, 0.25, 0.04, 0.25, sx - 0.3, 0.48, sz + 1.6, 0.3);
  }
  // ARMCHAIR (grandma)
  if (v.armchair) {
    const ax = 0.4, az = BZ + 1.1, c = v.armchair, c2 = new THREE.Color(c).multiplyScalar(0.78).getHex();
    kit.box(c2, 1.2, 0.45, 1.0, ax, 0, az); kit.box(c, 1.2, 1.25, 0.25, ax, 0.2, az - 0.5, 0, null, -0.08);
    kit.box(c, 0.22, 0.75, 1.0, ax - 0.6, 0, az); kit.box(c, 0.22, 0.75, 1.0, ax + 0.6, 0, az);
    kit.box(c, 0.95, 0.14, 0.85, ax, 0.45, az + 0.05);
    kit.box(0xffffff, 0.6, 0.02, 0.4, ax, 1.45, az - 0.55, 0, null, -0.08); // doily
    anchors.seatSpot = { position: V(ax, 0.58, az + 0.1), rotationY: 0 };
    // side table with tea
    kit.cyl(0x7a4a2e, 0.35, 0.05, ax + 1.25, 0.65, az + 0.2, 12); kit.cyl(0x7a4a2e, 0.05, 0.65, ax + 1.25, 0, az + 0.2, 6);
    kit.cyl(0xffffff, 0.07, 0.09, ax + 1.25, 0.7, az + 0.25, 10); kit.cyl(0xffffff, 0.12, 0.01, ax + 1.25, 0.7, az + 0.25, 12);
    // floor lamp
    kit.cyl(0x6b4630, 0.2, 0.04, ax - 1.3, 0, az - 0.2, 10); kit.cyl(0x6b4630, 0.03, 1.6, ax - 1.3, 0, az - 0.2, 5);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 0.4, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe7b0, side: THREE.DoubleSide, toneMapped: false }));
    shade.position.set(ax - 1.3, 1.75, az - 0.2); group.add(shade);
    // calendar
    calendarMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.375), new THREE.MeshBasicMaterial({ map: calendarTex('TUESDAY') }));
    calendarMesh.material = new THREE.MeshStandardMaterial({ map: calendarMesh.material.map, roughness: 0.9, emissive: 0xffffff, emissiveMap: calendarMesh.material.map, emissiveIntensity: 0.35 });
    calendarMesh.position.set(-1.9, 2.0, BZ + 0.03); group.add(calendarMesh);
    // picture frames
    [[1.55, 2.3, 0xd4a017], [2.3, 1.95, 0xd4a017]].forEach(([x, y, c], i) => { kit.box(c, 0.6, 0.75, 0.05, x, y - 0.37, BZ + 0.03); kit.box(i ? 0x7fa7d9 : 0x9ccf8c, 0.45, 0.6, 0.06, x, y - 0.3, BZ + 0.035); });
  }
  // shelf / plant
  if (!v.bed) {
    const shx = W / 2 - 0.3;
    kit.box(0x8a5a3a, 0.45, 1.9, 1.2, shx, 0, 0.3);
    for (let i = 0; i < 4; i++) { kit.box(0x6b4630, 0.47, 0.04, 1.22, shx, 0.4 + i * 0.45, 0.3); for (let b = 0; b < 6; b++) if (r() < 0.75) kit.box(pick(r, [0xe63946, 0x3a86ff, 0xffbe0b, 0x2ec4b6, 0xffffff]), 0.3, 0.3 + r() * 0.08, 0.08, shx, 0.44 + i * 0.45, -0.2 + b * 0.16); }
  }
  {
    const px = v.bed ? -0.9 : -W / 2 + 0.6, pz = v.bed ? BZ + 0.45 : BZ + 0.5;
    kit.cyl(0xc0653a, 0.22, 0.4, px, 0, pz, 8, null, 0, 0, 0.28);
    kit.blob(0x3c8f45, 0.38, px, 0.75, pz, 1.1); kit.blob(0x2f7d3a, 0.28, px + 0.15, 1.05, pz + 0.05, 1);
  }
  // posters
  if (variant === 'hero') {
    posterMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.26), new THREE.MeshStandardMaterial({ map: heroPosterPlaceholder(), roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 0.25 }));
    posterMesh.material.emissiveMap = posterMesh.material.map;
    posterMesh.position.set(-1.6, 2.05, BZ + 0.03); group.add(posterMesh);
    posters.push(['b', -W / 2 + 0.03, 2.2, -0.2, Math.PI / 2]);
  } else if (v.bed) {
    posters.push([variant === 'sister' ? 'a' : variant === 'kevin' ? 'd' : 'c', -1.6, 2.1, BZ + 0.03, 0], ['e', -W / 2 + 0.03, 2.2, -0.2, Math.PI / 2]);
  } else if (variant === 'adam') {
    posters.push(['d', 0.6, 2.2, BZ + 0.03, 0], ['b', 1.6, 2.35, BZ + 0.03, 0]);
  }
  posters.forEach(([k, x, y, z, ry]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.05), new THREE.MeshStandardMaterial({ map: posterTex(k), roughness: 0.9 })); m.position.set(x, y, z); m.rotation.y = ry; group.add(m); });
  // lights: warm ceiling fill + cool window
  const fill = new THREE.PointLight(0xffe2b8, 14, 0, 2); fill.position.set(0.3, 2.0, 3.2); group.add(fill);
  const win = new THREE.PointLight(0x8fa8ff, 3, 0, 2); win.position.set(WX, WY, BZ + 0.6); group.add(win);
  const room = kit.build(); group.add(room);
  return { group, anchors, ...anchors, laptopScreenMesh, posterMesh, calendarMesh, lights: [fill, win] };
}

// ---------------------------------------------------------------- 5. EXAM HALL
function textBanner(text, { w = 2048, h = 440, bg = '#d62828', fg = '#ffffff', border = '#ffd93d' } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = border; g.lineWidth = 22; g.strokeRect(26, 26, w - 52, h - 52);
    let fs = 300; g.font = `900 ${fs}px ${FONT}`; while (g.measureText(text).width > w - 200) g.font = `900 ${--fs}px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillText(text, w / 2 + 10, h / 2 + 14);
    g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 4);
  });
}
function gymFloorTex() {
  return canvasTex(1024, 1024, (g, w, h) => {
    const r = rngFrom(9);
    for (let x = 0; x < w; x += 32) { g.fillStyle = `hsl(${30 + r() * 6},${55 + r() * 10}%,${58 + r() * 8}%)`; g.fillRect(x, 0, 32, h); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, 0, 2, h); for (let y = r() * 200; y < h; y += 220 + r() * 100) g.fillRect(x, y, 32, 2); }
    g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect(40, 40, w - 80, h - 80);
    g.beginPath(); g.moveTo(40, h / 2); g.lineTo(w - 40, h / 2); g.stroke();
    g.strokeStyle = '#2f6fd6'; g.lineWidth = 10; g.beginPath(); g.arc(w / 2, h / 2, 110, 0, 7); g.stroke();
    g.fillStyle = 'rgba(47,111,214,0.55)'; g.fillRect(w / 2 - 120, 40, 240, 230); g.fillRect(w / 2 - 120, h - 270, 240, 230);
  });
}
function whiteboardTex() {
  return canvasTex(1024, 380, (g, w, h) => {
    g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, w, h);
    g.textAlign = 'left'; g.fillStyle = '#1f4fbf'; g.font = `700 64px "Comic Sans MS", "Marker Felt", sans-serif`;
    g.fillText('Phones away!', 50, 100); g.fillStyle = '#d62828'; g.fillText('Time: 90 min', 50, 200);
    g.fillStyle = '#222'; g.fillText('Good luck :)', 560, 300);
    g.strokeStyle = '#1f4fbf'; g.lineWidth = 6; g.beginPath(); g.moveTo(580, 80); g.lineTo(960, 80); g.moveTo(580, 150); g.lineTo(900, 150); g.stroke();
  });
}
/**
 * buildExamHall() → {group, deskSpots:[{position,rotationY,deskTop}], anchors:{cam, front, teacherSpot}, bannerMesh}
 * Gym 26 wide (x ±13), front wall (banner/whiteboard) at z=-14 facing +z; desks face -z.
 */
export function buildExamHall({ seed = 21 } = {}) {
  const group = new THREE.Group(); group.name = 'examHall';
  const kit = new Kit(), r = rngFrom(seed);
  const HW = 13, FZ = -14, BZ = 12, H = 8;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * HW, BZ - FZ).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: gymFloorTex(), roughness: 0.6 }));
  floor.position.set(0, 0, (FZ + BZ) / 2); floor.receiveShadow = true; group.add(floor);
  // walls (no shadow casting so the sun still lights the interior)
  const wallKit = new Kit();
  wallKit.box(0xf1e6cf, 2 * HW, H, 0.3, 0, 0, FZ - 0.15);
  wallKit.box(0xf1e6cf, 0.3, H, BZ - FZ, -HW - 0.15, 0, (FZ + BZ) / 2); wallKit.box(0xf1e6cf, 0.3, H, BZ - FZ, HW + 0.15, 0, (FZ + BZ) / 2);
  wallKit.box(0x2f5fb3, 2 * HW, 1.4, 0.32, 0, 0, FZ - 0.15);
  wallKit.box(0x2f5fb3, 0.32, 1.4, BZ - FZ, -HW - 0.15, 0, (FZ + BZ) / 2); wallKit.box(0x2f5fb3, 0.32, 1.4, BZ - FZ, HW + 0.15, 0, (FZ + BZ) / 2);
  wallKit.box(0xffd93d, 2 * HW, 0.2, 0.34, 0, 1.4, FZ - 0.15);
  wallKit.box(0xffd93d, 0.34, 0.2, BZ - FZ, -HW - 0.15, 1.4, (FZ + BZ) / 2); wallKit.box(0xffd93d, 0.34, 0.2, BZ - FZ, HW + 0.15, 1.4, (FZ + BZ) / 2);
  wallKit.box(0xe4dccb, 2 * HW + 0.6, 0.3, BZ - FZ, 0, H, (FZ + BZ) / 2);
  for (let z = FZ + 2; z < BZ; z += 4) wallKit.box(0x8a8f99, 2 * HW, 0.35, 0.3, 0, H - 0.35, z);
  // achterwand (was open: camera's naar achteren zagen lucht)
  wallKit.box(0xf1e6cf, 2 * HW, H, 0.3, 0, 0, BZ + 0.15);
  wallKit.box(0x2f5fb3, 2 * HW, 1.4, 0.32, 0, 0, BZ + 0.15);
  wallKit.box(0xffd93d, 2 * HW, 0.2, 0.34, 0, 1.4, BZ + 0.15);
  for (const dx of [-8, 8]) { wallKit.box(0x8a5a3a, 1.8, 2.6, 0.12, dx, 0, BZ - 0.02); wallKit.box(0xcfeaff, 0.5, 0.8, 0.14, dx - 0.4, 1.4, BZ - 0.03); wallKit.box(0xcfeaff, 0.5, 0.8, 0.14, dx + 0.4, 1.4, BZ - 0.03); wallKit.box(0x333333, 0.08, 0.3, 0.16, dx + 0.75, 1.15, BZ - 0.05); }
  wallKit.box(0x6b4630, 3.2, 2.2, 0.5, -3.6, 0, BZ - 0.25); wallKit.box(0xd9eef7, 2.9, 1.6, 0.06, -3.6, 0.45, BZ - 0.52);
  [[-4.4, 0x9a9a9a], [-3.6, 0xffd93d], [-2.8, 0xc8834a]].forEach(([x, c]) => { wallKit.box(c, 0.32, 0.5, 0.32, x, 1.2, BZ - 0.3); wallKit.box(c, 0.2, 0.25, 0.2, x, 0.95, BZ - 0.3); });
  [[3.6, 0xff6fae], [5.3, 0x22c7d6], [10.5, 0x7bd389], [-10.5, 0xff8c42]].forEach(([x, c]) => { wallKit.box(0xffffff, 1.3, 1.7, 0.05, x, 2.3, BZ - 0.01); wallKit.box(c, 1.1, 1.0, 0.07, x, 2.8, BZ - 0.02); });
  group.add(wallKit.build({ cast: false }));
  // high windows (bright)
  const winMat = new THREE.MeshBasicMaterial({ color: 0xcfeaff, toneMapped: false });
  for (let z = FZ + 3; z < BZ - 1; z += 4.5) for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.6), winMat); m.position.set(s * (HW - 0.01), 6.2, z); m.rotation.y = -s * Math.PI / 2; group.add(m); kit.box(0xffffff, 0.1, 0.12, 3.2, s * (HW - 0.05), 5.35, z); }
  // banner + whiteboard
  const bannerMesh = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.58), new THREE.MeshStandardMaterial({ map: textBanner('FINAL TESTS'), roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 0.25 }));
  bannerMesh.material.emissiveMap = bannerMesh.material.map;
  bannerMesh.position.set(0, 5.6, FZ + 0.05); group.add(bannerMesh);
  kit.cyl(0x888888, 0.05, 0.05, -6, 6.9, FZ + 0.05, 4); kit.cyl(0x888888, 0.05, 0.05, 6, 6.9, FZ + 0.05, 4);
  kit.box(0x9aa0aa, 7.4, 2.8, 0.1, 0, 1.6, FZ + 0.05);
  const wb = new THREE.Mesh(new THREE.PlaneGeometry(7.1, 2.6), new THREE.MeshStandardMaterial({ map: whiteboardTex(), roughness: 0.5 }));
  wb.position.set(0, 3.0, FZ + 0.12); group.add(wb);
  kit.box(0x9aa0aa, 7.2, 0.08, 0.25, 0, 1.6, FZ + 0.2);
  // clock
  kit.cyl(0xffffff, 0.45, 0.08, -9.5, 5.6, FZ + 0.05, 16, null, Math.PI / 2); kit.cyl(0x222222, 0.5, 0.06, -9.5, 5.6, FZ + 0.02, 16, null, Math.PI / 2);
  kit.box(0x111111, 0.05, 0.32, 0.03, -9.5, 5.6, FZ + 0.15); kit.box(0x111111, 0.25, 0.05, 0.03, -9.5, 5.6, FZ + 0.15);
  // teacher desk
  kit.box(0x8a5a3a, 2.4, 0.95, 1.0, -6.5, 0, FZ + 2.2); kit.box(0x6b4630, 2.5, 0.06, 1.1, -6.5, 0.95, FZ + 2.2);
  kit.box(0xffffff, 0.5, 0.15, 0.35, -6.9, 1.01, FZ + 2.2); kit.cyl(0xe63946, 0.06, 0.12, -6.0, 1.01, FZ + 2.1, 8);
  // hoop on back wall
  kit.box(0xffffff, 2.0, 1.2, 0.1, 0, 3.0, BZ - 0.4); kit.add(new THREE.TorusGeometry(0.34, 0.035, 6, 16).rotateX(Math.PI / 2), 0xe8451c, mtx(0, 3.05, BZ - 0.8));
  // bleachers along the left wall (facing +x)
  for (let i = 0; i < 5; i++) {
    const x = -HW + 0.6 + (4 - i) * 0.75;
    kit.box(0x5a6270, 0.75, 0.45 * (i + 1), 16, x, 0, -1);
    kit.box(pick(r, [0xc6893f, 0xbf8139]), 0.8, 0.08, 16.1, x, 0.45 * (i + 1), -1);
  }
  // rows of desks
  const deskSpots = [];
  const cols = [-6.6, -3.3, 0, 3.3, 6.6], rows = [-7.5, -4.3, -1.1, 2.1];
  for (const z of rows) for (const x of cols) {
    kit.box(0xe0c9a0, 1.1, 0.06, 0.72, x, 0.84, z); kit.box(0x777e8a, 1.0, 0.04, 0.6, x, 0.6, z);
    for (const a of [-0.48, 0.48]) for (const b of [-0.3, 0.3]) kit.box(0x777e8a, 0.05, 0.84, 0.05, x + a, 0, z + b);
    kit.box(0xffffff, 0.42, 0.01, 0.56, x - 0.1, 0.9, z + 0.02, (r() - 0.5) * 0.3);
    kit.box(0xffd93d, 0.32, 0.03, 0.03, x + 0.32, 0.9, z + 0.05, 0.6);
    const cz = z + 0.75;
    kit.box(0x2f5fb3, 0.62, 0.06, 0.56, x, 0.55, cz); kit.box(0x2f5fb3, 0.62, 0.55, 0.06, x, 0.75, cz + 0.27);
    for (const a of [-0.27, 0.27]) for (const b of [-0.24, 0.24]) kit.box(0x777e8a, 0.04, 0.55, 0.04, x + a, 0, cz + b);
    deskSpots.push({ position: V(x, 0, cz), rotationY: Math.PI, seatY: 0.6, deskTop: V(x, 0.9, z) });
  }
  // ceiling lights
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3d6, toneMapped: false });
  for (const x of [-6, 0, 6]) for (const z of [-9, -2, 5]) { const m = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.6), lampMat); m.position.set(x, H - 0.4, z); group.add(m); }
  [V(-5, 6, -4), V(5, 6, -4), V(0, 6, 4)].forEach(p => { const l = new THREE.PointLight(0xffe2b0, 55, 0, 2); l.position.copy(p); group.add(l); });
  group.add(kit.build());
  return {
    group, deskSpots, bannerMesh,
    anchors: { cam: { position: V(0, 3.4, 10.5), target: V(0, 2.6, -8) }, front: V(0, 0, FZ + 3.5), teacherSpot: { position: V(-6.5, 0, FZ + 3.2), rotationY: 0 } },
  };
}

// ---------------------------------------------------------------- 6. GRADE BOARD
const SUBJECTS = ['MATH', 'FRENCH', 'HISTORY', 'BIOLOGY', 'ENGLISH', 'GERMAN'];
const defaultGradeColor = g => (parseFloat(g) >= 5.5 ? '#14a83c' : '#e02020');
function drawSheet(ctx, w, h, subject, grade, color, seed) {
  const r = rngFrom(seed);
  ctx.fillStyle = '#fffef7'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#b9d3f0'; ctx.lineWidth = 3; for (let y = 120; y < h; y += 34) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  ctx.strokeStyle = '#f2a0a0'; ctx.beginPath(); ctx.moveTo(50, 0); ctx.lineTo(50, h); ctx.stroke();
  ctx.fillStyle = '#1b1b1b'; ctx.textAlign = 'center'; ctx.font = `900 58px ${FONT}`; ctx.fillText(subject, w / 2, 82);
  ctx.fillStyle = '#9a9a9a'; for (let i = 0; i < 5; i++) ctx.fillRect(70, h - 150 + i * 26, 120 + r() * 250, 6);
  ctx.save(); ctx.translate(w / 2, h * 0.5); ctx.rotate(-0.08);
  ctx.strokeStyle = color; ctx.lineWidth = 14; ctx.beginPath(); ctx.ellipse(0, 0, 195, 150, 0, 0, 7); ctx.stroke();
  ctx.fillStyle = color; let fs = 220; ctx.font = `900 ${fs}px ${FONT}`; while (ctx.measureText(grade).width > 330) ctx.font = `900 ${--fs}px ${FONT}`;
  ctx.textBaseline = 'middle'; ctx.fillText(grade, 0, 8); ctx.restore();
}
/**
 * buildGradeBoard(grades=['4.2','5.1','3.8','4.6']) → {group, sheets, setGrades(arr, colorFn?), anchors:{cam, board}}
 * Board centred at x=0, y≈2.1 on wall z=0 facing +z.
 */
export function buildGradeBoard(grades = ['4.2', '5.1', '3.8', '4.6']) {
  const group = new THREE.Group(); group.name = 'gradeBoard';
  const kit = new Kit(), r = rngFrom(99);
  // hallway
  kit.box(0xeee6d6, 16, 6, 0.2, 0, 0, -0.1, 0, null);
  kit.box(0x3d6fb8, 16, 1.1, 0.24, 0, 0, -0.1); kit.box(0xffd93d, 16, 0.12, 0.26, 0, 1.1, -0.1);
  kit.box(0xd8d0c0, 16, 0.3, 0.3, 0, 5.6, -0.1);
  {
    const ft = canvasTex(256, 256, (g) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#d9d4c7' : '#b9b2a2'; g.fillRect(i * 32, j * 32, 32, 32); } });
    ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(5, 3);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(16, 10).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.5 }));
    f.position.set(0, 0, 5); f.receiveShadow = true; group.add(f);
  }
  // lockers left/right
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x = s * (2.35 + i * 0.75), c = [0xe05a4f, 0x2ec4b6, 0xe05a4f, 0x3a86ff][i];
    kit.box(c, 0.72, 3.0, 0.6, x, 0, 0.3); kit.box(0x222222, 0.4, 0.04, 0.02, x, 2.6, 0.61); kit.box(0x222222, 0.4, 0.04, 0.02, x, 2.5, 0.61); kit.box(0xcccccc, 0.06, 0.2, 0.04, x + 0.25, 1.4, 0.61);
  }
  // cork board
  const BW = 3.2, BH = 3.6, BY = 2.5;
  kit.box(0x8a5a3a, BW + 0.24, BH + 0.24, 0.1, 0, BY - BH / 2 - 0.12, 0.05);
  const cork = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#c99a5b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2500; i++) { g.fillStyle = r() < 0.5 ? 'rgba(120,70,20,0.25)' : 'rgba(255,230,180,0.2)'; g.fillRect(r() * w, r() * h, 2, 2); } });
  const corkM = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), new THREE.MeshStandardMaterial({ map: cork, roughness: 1 }));
  corkM.position.set(0, BY, 0.16); corkM.receiveShadow = true; group.add(corkM);
  // header strip
  const head = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.48), new THREE.MeshStandardMaterial({ map: textBanner('TEST RESULTS', { w: 1024, h: 200, bg: '#ffffff', fg: '#1b1b1b', border: '#2f5fb3' }), roughness: 0.9 }));
  head.position.set(0, BY + BH / 2 - 0.15, 0.2); head.rotation.z = 0.015; group.add(head);
  // sheets
  const N = Math.max(4, grades.length), sheets = [], cols = N > 4 ? 3 : 2, rows = Math.ceil(N / cols);
  const cw = (BW - 0.2) / cols, rh = (BH - 0.75) / rows, SH = Math.min(rh - 0.1, (cw - 0.12) / 0.746), SW = SH * 0.746;
  for (let i = 0; i < N; i++) {
    const tex = canvasTex(400, 536, () => {});
    const m = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.2 }));
    const cx = i % cols, cy = Math.floor(i / cols);
    m.position.set(-BW / 2 + 0.1 + cw * (cx + 0.5) + (r() - 0.5) * 0.06, BY + BH / 2 - 0.65 - rh * (cy + 0.5) + (r() - 0.5) * 0.06, 0.19 + i * 0.002); m.rotation.z = (r() - 0.5) * 0.1; m.castShadow = true;
    group.add(m);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshStandardMaterial({ color: [0xe63946, 0x3a86ff, 0xffbe0b, 0x2ec4b6][i % 4], roughness: 0.4 }));
    pin.position.set(m.position.x - SW * 0.32, m.position.y + SH / 2 - 0.07, 0.24); group.add(pin);
    sheets.push({ mesh: m, tex });
  }
  group.add(kit.build());
  const setGrades = (arr, colorFn = defaultGradeColor) => {
    sheets.forEach((s, i) => {
      const g = arr[i]; s.mesh.visible = g !== undefined && g !== null;
      if (!s.mesh.visible) return;
      const { canvas, ctx } = s.tex.userData; drawSheet(ctx, canvas.width, canvas.height, SUBJECTS[i % SUBJECTS.length], String(g), colorFn(String(g), i), i * 7 + 1);
      s.tex.needsUpdate = true;
    });
  };
  setGrades(grades);
  return { group, sheets, setGrades, anchors: { board: V(0, BY, 0.2), cam: { position: V(0, 2.5, 6.6), target: V(0, 2.4, 0) } } };
}

// ---------------------------------------------------------------- 7. SCOREBOARD
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' };
function drawDigit(g, ch, x, y, w, h, on, off) {
  const t = w * 0.2, s = (seg, col) => {
    g.fillStyle = col; g.beginPath();
    const hz = (x0, y0) => { g.moveTo(x0 + t / 2, y0); g.lineTo(x0 + w - t / 2, y0); g.lineTo(x0 + w - t, y0 + t / 2); g.lineTo(x0 + w - t / 2, y0 + t); g.lineTo(x0 + t / 2, y0 + t); g.lineTo(x0, y0 + t / 2); };
    const vt = (x0, y0, len) => { g.moveTo(x0 + t / 2, y0); g.lineTo(x0 + t, y0 + t / 2); g.lineTo(x0 + t, y0 + len - t / 2); g.lineTo(x0 + t / 2, y0 + len); g.lineTo(x0, y0 + len - t / 2); g.lineTo(x0, y0 + t / 2); };
    const hh = (h - t) / 2;
    ({ a: () => hz(x, y), g: () => hz(x, y + hh), d: () => hz(x, y + 2 * hh), f: () => vt(x - t * 0.1, y + t / 2, hh), b: () => vt(x + w - t * 0.9, y + t / 2, hh), e: () => vt(x - t * 0.1, y + hh + t / 2, hh), c: () => vt(x + w - t * 0.9, y + hh + t / 2, hh) })[seg]();
    g.closePath(); g.fill();
  };
  for (const k of 'abcdefg') s(k, off);
  g.save(); g.shadowColor = on; g.shadowBlur = 30;
  for (const k of SEG[ch] || '') s(k, on);
  g.restore();
}
/**
 * buildScoreboard() → {group, setScores(left,right), setLabels(left,right), faceMesh, anchors:{cam}}
 * Board face 7.2 x 4.2 centred at (0, 5.0, 0) facing +z, on two posts.
 */
export function buildScoreboard({ labels = ['STUDYGO', 'ME'], scores = [4, 10] } = {}) {
  const group = new THREE.Group(); group.name = 'scoreboard';
  const kit = new Kit();
  const FW = 7.2, FH = 4.2, CY = 5.0;
  kit.box(0x15161a, FW + 0.5, FH + 0.5, 0.6, 0, CY - FH / 2 - 0.25, -0.3);
  kit.box(0xd62828, FW + 0.5, 0.25, 0.65, 0, CY + FH / 2 + 0.25, -0.3);
  for (const s of [-1, 1]) { kit.box(0x3a3d45, 0.35, CY - FH / 2, 0.35, s * 2.6, 0, -0.4); }
  for (let i = -3; i <= 3; i++) kit.box(0xffd93d, 0.3, 0.3, 0.3, i * 1.05, CY + FH / 2 + 0.5, -0.3);
  group.add(kit.build());
  const tex = canvasTex(1440, 840, () => {});
  const face = new THREE.Mesh(new THREE.PlaneGeometry(FW, FH), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  face.position.set(0, CY, 0.01); group.add(face);
  group.add(glowPoints([...Array(7)].map((_, i) => V((i - 3) * 1.05, CY + FH / 2 + 0.65, 0)), 0xffd27a, 1.6, 0.8));
  let L = labels.slice(), S = scores.slice();
  const draw = () => {
    const { ctx: g, canvas } = tex.userData, w = canvas.width, h = canvas.height;
    g.fillStyle = '#0b0b0e'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2a2a30'; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28); g.beginPath(); g.moveTo(w / 2, 40); g.lineTo(w / 2, h - 40); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    [0, 1].forEach(k => {
      const cx = w * (0.25 + 0.5 * k);
      g.fillStyle = k ? '#ffffff' : '#ffffff'; let fs = 110; g.font = `900 ${fs}px ${FONT}`; while (g.measureText(L[k]).width > w / 2 - 80) g.font = `900 ${--fs}px ${FONT}`;
      g.fillText(L[k], cx, 120);
      g.fillStyle = k ? '#ffd93d' : '#8b3dff'; g.fillRect(cx - 160, 190, 320, 12);
      const str = String(S[k]).padStart(2, ' ').slice(-2), dw = 230, dh = 470, gap = 40, x0 = cx - dw - gap / 2;
      for (let j = 0; j < 2; j++) drawDigit(g, str[j] === ' ' ? null : str[j], x0 + j * (dw + gap), 260, dw, dh, '#ffd400', '#2a2410');
    });
    tex.needsUpdate = true;
  };
  draw();
  return {
    group, faceMesh: face,
    setScores(a, b) { S = [a, b]; draw(); },
    setLabels(a, b) { L = [a, b]; draw(); },
    anchors: { face: V(0, CY, 0), cam: { position: V(0, 3.4, 15), target: V(0, 4.4, 0) } },
  };
}

// ---------------------------------------------------------------- 8. GOLDFISH BOWL
/**
 * buildGoldfishBowl() → {group, fishAnchor, phoneStandSpot:{position, rotation(Euler), size:[w,h]}, update(t)}
 * Bowl base at y=0 (place group at court.anchors.tableSpot). Bowl radius 0.34, phone stand at +x.
 */
export function buildGoldfishBowl() {
  const group = new THREE.Group(); group.name = 'goldfishBowl';
  const R = 0.34, cy = R * Math.cos(0.4), kit = new Kit(), r = rngFrom(77);
  const glassOpt = { color: 0xd9f2ff, transparent: true, opacity: 0.22, shininess: 120, specular: 0xffffff, depthWrite: false };
  const glassGeo = new THREE.SphereGeometry(R, 28, 18, 0, Math.PI * 2, 0.62, Math.PI - 0.62 - 0.4);
  const back = new THREE.Mesh(glassGeo, new THREE.MeshPhongMaterial({ ...glassOpt, side: THREE.BackSide })); back.position.y = cy; back.renderOrder = 10;
  const front = new THREE.Mesh(glassGeo, new THREE.MeshPhongMaterial({ ...glassOpt, side: THREE.FrontSide, opacity: 0.18 })); front.position.y = cy; front.renderOrder = 12;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R * Math.sin(0.62), 0.012, 6, 28).rotateX(Math.PI / 2), new THREE.MeshPhongMaterial({ ...glassOpt, opacity: 0.5 })); lip.position.y = cy + R * Math.cos(0.62); lip.renderOrder = 12;
  const wR = R * 0.96, wTop = 1.05;
  const water = new THREE.Mesh(new THREE.SphereGeometry(wR, 24, 14, 0, Math.PI * 2, wTop, Math.PI - wTop - 0.42), new THREE.MeshPhongMaterial({ color: 0x6fcfff, transparent: true, opacity: 0.26, shininess: 60, depthWrite: false }));
  water.position.y = cy; water.renderOrder = 11;
  const surf = new THREE.Mesh(new THREE.CircleGeometry(wR * Math.sin(wTop), 24).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.45, shininess: 100, depthWrite: false }));
  surf.position.y = cy + wR * Math.cos(wTop); surf.renderOrder = 11;
  // base disc + glow highlight
  kit.cyl(0xcfe9f5, R * Math.sin(0.4) * 0.98, 0.012, 0, 0, 0, 20);
  // gravel
  for (let i = 0; i < 60; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R * 0.55; kit.add(new THREE.DodecahedronGeometry(1, 0), pick(r, [0xff7aa2, 0x4cc9f0, 0xffd93d, 0xffffff, 0x7bd389]), mtx(Math.cos(a) * d, 0.035 + r() * 0.03, Math.sin(a) * d, r(), r(), 0, 0.026, 0.022, 0.026)); }
  // plant + castle
  for (let i = 0; i < 4; i++) kit.add(new THREE.ConeGeometry(0.025, 0.22 + i * 0.03, 5).translate(0, 0.11, 0), 0x2fa84f, mtx(-0.1 + i * 0.03, 0.05, -0.08 + (i % 2) * 0.04, 0, 0, (i - 1.5) * 0.25));
  kit.box(0xb5a48a, 0.09, 0.12, 0.09, 0.11, 0.05, -0.1); kit.box(0x6b4a3a, 0.035, 0.05, 0.01, 0.11, 0.06, -0.054);
  // phone stand (+x)
  const PX = 0.52, PZ = 0.04, tilt = -0.28;
  kit.box(0x2b2e36, 0.16, 0.02, 0.14, PX, 0, PZ);
  kit.box(0x2b2e36, 0.12, 0.2, 0.015, PX, 0.01, PZ - 0.03, 0, null, tilt);
  kit.box(0x2b2e36, 0.15, 0.03, 0.02, PX, 0.02, PZ + 0.04);
  const inner = kit.build();
  group.add(inner, back, water, surf, front, lip);
  const phoneH = 0.26;
  const phonePos = V(PX, 0.035 + Math.cos(-tilt) * phoneH / 2, PZ + 0.025 + Math.sin(tilt) * phoneH / 2);
  return {
    group,
    fishAnchor: V(0, cy - 0.02, 0.02),
    phoneStandSpot: { position: phonePos, rotation: new THREE.Euler(tilt, -0.25, 0), size: [0.13, phoneH] },
    anchors: { cam: { position: V(0.25, 0.55, 1.6), target: V(0.25, 0.25, 0) } },
    update(t) { surf.position.y = cy + wR * Math.cos(wTop) + Math.sin(t * 2.1) * 0.003; },
  };
}

// ---------------------------------------------------------------- 9. CONFETTI
/**
 * buildConfetti(seed, {count, width, height, depth, top}) → {group, update(t)}; pure function of t.
 * Falls in a box centred at x=0,z=0 from y=top to y=top-height (loops).
 */
export function buildConfetti(seed = 1, { count = 420, width = 8, height = 10, depth = 5, top = 8 } = {}) {
  const r = rngFrom(seed), group = new THREE.Group(); group.name = 'confetti';
  const cols = [0xffd93d, 0xffd93d, 0xff9f1c, 0xffffff, 0xfff3a0, 0xffb703].map(c => new THREE.Color(c));
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.14), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), count);
  mesh.frustumCulled = false;
  const P = [];
  for (let i = 0; i < count; i++) { P.push({ x: (r() - 0.5) * width, z: (r() - 0.5) * depth, y0: r() * height, v: 1.1 + r() * 0.9, sa: 0.15 + r() * 0.3, sf: 1 + r() * 2, ph: r() * 6.28, rx: 2 + r() * 6, ry: 1 + r() * 4, s: 0.8 + r() * 0.6 }); mesh.setColorAt(i, cols[i % cols.length]); }
  group.add(mesh);
  const o = new THREE.Object3D();
  const update = (t) => {
    P.forEach((p, i) => {
      const y = top - (((p.y0 + p.v * t) % height) + height) % height;
      o.position.set(p.x + Math.sin(t * p.sf + p.ph) * p.sa, y, p.z + Math.cos(t * p.sf * 0.7 + p.ph) * p.sa * 0.5);
      o.rotation.set(t * p.rx + p.ph, t * p.ry, p.ph); o.scale.setScalar(p.s); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { group, update, mesh };
}
