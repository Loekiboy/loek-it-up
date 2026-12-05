// Regie: alle shots, gekoppeld aan de voice-over-tijdlijn (timeline.js).
// window.render(t) is een pure functie van t (frame-voor-frame renderen).
import * as THREE from 'three';
import { createBlocky, PRESETS, makeClassmate, createGoldfish } from './blocky.js';
import * as W from './world.js';
import { loadUiAssets, makeScreen, makeBadgeTexture, makePosterTexture } from './ui.js';
import { updateCaption, drawCaption, segById, DURATION, setCaptionY } from './captions.js';
let CAP_Y = 1010; const capY = y => { CAP_Y = y; };

const PURPLE = W.PURPLE, YELLOW = W.YELLOW;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = x => Math.min(1, Math.max(0, x));
const ease = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, u) => a + (b - a) * u;
const S = id => segById[id];
const wordT = (id, i) => { const w = S(id).words; return w[Math.min(i, w.length - 1)].t; };
const findWord = (id, re) => { const w = S(id).words; const k = w.findIndex(x => re.test(x.w)); return k < 0 ? S(id).end : w[k].t; };

// ---------------------------------------------------------------- renderer + camera
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(1080, 1920, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
const camera = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.05, 1200);

// telefoon-insert: hangt aan de camera, vult ~70% van het beeld
const insert = new THREE.Group(); camera.add(insert); insert.visible = false;
const PH_W = 0.37, PH_H = 0.80;
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(PH_W, PH_H, 0.035), new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.4, metalness: 0.2 }));
  insert.add(body);
  const skin = new THREE.MeshBasicMaterial({ color: 0xe0ab78 });
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.22, 0.12), skin);
  hand.position.set(0.2, -0.42, -0.04); hand.rotation.z = 0.3; insert.add(hand);
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.05), new THREE.MeshBasicMaterial({ color: 0xd49c6a }));
  thumb.position.set(0.15, -0.33, 0.035); thumb.rotation.z = 0.6; insert.add(thumb); insert.userData.thumb = thumb;
  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.2), new THREE.MeshBasicMaterial({ color: 0x1f2a5a }));
  sleeve.position.set(0.3, -0.62, -0.08); sleeve.rotation.z = 0.3; insert.add(sleeve);
}
const insertScreen = new THREE.Mesh(new THREE.PlaneGeometry(PH_W * 0.92, PH_W * 0.92 * 1170 / 540), new THREE.MeshBasicMaterial({ toneMapped: false }));
insertScreen.position.z = 0.019; insert.add(insertScreen);
const insertLight = new THREE.PointLight(0xffffff, 0, 3); insertLight.position.set(0, 0, 0.4); insert.add(insertLight);
function showInsert(screen, phase, t, { tilt = 0 } = {}) {
  screen.draw(phase);
  insertScreen.material.map = screen.texture; insertScreen.material.needsUpdate = true;
  insert.visible = true;
  insert.position.set(Math.sin(t * 1.3) * 0.012, 0.0 + Math.sin(t * 1.7) * 0.01, -1.2);
  insert.rotation.set(-0.05 + Math.sin(t * 0.9) * 0.015, tilt + Math.sin(t * 1.1) * 0.03, -0.04);
  insert.userData.thumb.position.y = -0.33 + Math.max(0, Math.sin(phase * Math.PI * 2)) * 0.03;
  capY(1745);
}

function cam(pos, target, fov = 40) {
  camera.position.copy(pos); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(target);
}
function camMove(a, b, u, fov = 40) {
  const k = ease(u);
  const p = a.position.clone().lerp(b.position, k), tg = a.target.clone().lerp(b.target, k);
  cam(p, tg, lerp(a.fov ?? fov, b.fov ?? fov, k));
}
const shot = (pos, target, fov) => ({ position: pos, target, fov });
// camera-schokje op een huss
function hussShake(t, times, amp = 0.025) {
  let s = 0; for (const h of times) { const d = t - h; if (d >= 0 && d < 0.18) s = Math.max(s, (1 - d / 0.18)); }
  camera.position.x += Math.sin(t * 90) * amp * s; camera.position.y += Math.cos(t * 77) * amp * s;
}
const hussOf = id => (S(id).huss || []).flatMap(h => [h + 0.04, h + 0.26, h + 0.45]);
// dans-fase: geheel getal = welke uitademing, fractie = voortgang (0.22 s per beweging)
function hussPhase(t, id) { const e = hussOf(id); let k = 0; for (let i = 0; i < e.length; i++) if (e[i] - 0.03 <= t) k = i; return k + clamp01((t - e[k] + 0.03) / 0.22); }

// ---------------------------------------------------------------- screens
let SC = {};
// ---------------------------------------------------------------- scenes
const scenes = {};
function newScene(night = true) { const s = new THREE.Scene(); const L = night ? W.applyNightLighting(s) : W.applyDayLighting(s); return { scene: s, lights: L }; }
function char(preset, extra = {}) {
  const o = typeof preset === 'string' ? { ...PRESETS[preset], ...extra } : { ...preset, ...extra };
  const b = createBlocky(o); b.setPhoneGlow(PURPLE, 0); b.scaleF = o.scale || 1;
  return b;
}
function seat(b, spot, seatY) {
  const y = (seatY ?? spot.seatY ?? spot.position.y) - 0.28 * b.scaleF;
  b.group.position.set(spot.position.x, y, spot.position.z); b.group.rotation.y = spot.rotationY ?? 0;
}
function heroChar() { const h = char('hero'); h.setBadge(SC.badge); return h; }

function build() {
  SC = {
    splash: makeScreen('loek-splash'), home: makeScreen('loek-home'),
    cards: makeScreen('loek-cards', { index: 0 }), cards2: makeScreen('loek-cards', { index: 1 }),
    typing: makeScreen('loek-typing'), nood: makeScreen('loek-noodstop'), koppel: makeScreen('loek-koppelrace'),
    streak: makeScreen('loek-home') && makeScreen('streak', { from: 1, days: 30 }),
    fr: makeScreen('loek-list', { title: 'Frans H3', lang: 'fr' }), de: makeScreen('loek-list', { title: 'Duits Kapitel 4', lang: 'de' }),
    en: makeScreen('loek-list', { title: 'English Unit 2', lang: 'en' }),
    grade: makeScreen('loek-grade', { mascot: 'feest', grade: '10' }), grade2: makeScreen('loek-grade', { mascot: 'geslaagd', grade: '10' }),
    sg: makeScreen('studygo'), sg2: makeScreen('studygo'), laptop: makeScreen('laptop-loek'),
    badge: makeBadgeTexture(), poster: makePosterTexture(),
  };

  // --- town (drone)
  { const s = newScene(true); const town = W.buildTown({ glowColor: PURPLE, glowIntensity: 1.2 }); s.scene.add(town.group); s.town = town; scenes.town = s; }

  // --- court (held op het pleintje) + goudviskom op tafel
  {
    const s = newScene(true); const court = W.buildCourt(); s.scene.add(court.group); s.court = court;
    const hero = heroChar(); hero.group.position.copy(court.anchors.heroSpot); s.scene.add(hero.group); s.hero = hero;
    const bowl = W.buildGoldfishBowl(); bowl.group.position.copy(court.anchors.tableSpot); s.scene.add(bowl.group); s.bowl = bowl;
    const fish = createGoldfish(); fish.group.position.copy(bowl.fishAnchor); fish.group.scale.setScalar(0.4); bowl.group.add(fish.group); s.fish = fish;
    const [pw, ph] = bowl.phoneStandSpot.size;
    const mini = new THREE.Group();
    mini.add(new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.012), new THREE.MeshStandardMaterial({ color: 0x15161c })));
    const ms = new THREE.Mesh(new THREE.PlaneGeometry(pw * 0.9, ph * 0.93), new THREE.MeshBasicMaterial({ toneMapped: false })); ms.position.z = 0.007; mini.add(ms);
    mini.position.copy(bowl.phoneStandSpot.position); mini.rotation.set(bowl.phoneStandSpot.rotation.x, 0, 0); bowl.group.add(mini);
    const miniLight = new THREE.PointLight(PURPLE, 0.6, 1.5); miniLight.position.set(bowl.phoneStandSpot.position.x, bowl.phoneStandSpot.position.y, 0.3); bowl.group.add(miniLight);
    s.mini = ms; s.miniLight = miniLight;
    const conf = W.buildConfetti(5, { width: 6, height: 7, depth: 4, top: 6 }); conf.group.position.set(0, 0, -1.6); s.scene.add(conf.group); s.conf = conf;
    scenes.court = s;
  }

  // --- kamers
  const roomOf = (variant, preset, spotName, pose, screenKey) => {
    const s = newScene(true); const room = W.buildRoom(variant); s.scene.add(room.group); s.room = room;
    const c = preset === 'hero' ? heroChar() : char(preset);
    const spot = room.anchors[spotName] || room.anchors.seatSpot || room.anchors.bedSpot || room.anchors.deskSpot;
    seat(c, spot); s.scene.add(c.group); s.c = c; s.pose = pose; s.seatPos = c.group.position.clone(); s.seatRot = c.group.rotation.y;
    if (room.posterMesh) { room.posterMesh.material.map = SC.poster; room.posterMesh.material.emissiveMap = SC.poster; room.posterMesh.material.needsUpdate = true; }
    if (room.laptopScreenMesh) { room.laptopScreenMesh.material.map = SC.laptop.texture; room.laptopScreenMesh.material.color.set(0xffffff); room.laptopScreenMesh.material.needsUpdate = true; }
    return s;
  };
  scenes.adam = roomOf('adam', 'adam', 'seatSpot', 'sitPhone');
  scenes.sister = roomOf('sister', 'sister', 'bedSpot', 'sitPhone');
  scenes.grandma = roomOf('grandma', 'grandma', 'seatSpot', 'sitPhone');
  scenes.heroRoom = roomOf('hero', 'hero', 'deskSpot', 'type');
  scenes.linda = roomOf('linda', 'linda', 'seatSpot', 'sitPhone');
  scenes.kevin = roomOf('kevin', 'kevin', 'seatSpot', 'sitPhone');

  // --- examenzaal
  {
    const s = newScene(false); const hall = W.buildExamHall(); s.scene.add(hall.group); s.hall = hall;
    s.kids = [];
    const heroIdx = Math.min(hall.deskSpots.length - 1, Math.floor(hall.deskSpots.length / 2) + 1);
    hall.deskSpots.forEach((spot, i) => {
      let c;
      if (i === heroIdx) { c = heroChar(); s.hero = c; }
      else if (i === heroIdx - 1) { c = char('adam'); s.adam = c; }
      else { const o = makeClassmate(i); if (o.hat && o.hat.type === 'beanie') o.hat = null; c = char(o); }
      seat(c, spot); s.scene.add(c.group); s.kids.push(c); c.spot = spot;
    });
    s.heroIdx = heroIdx;
    // lachende klasgenoot voor de close-up
    s.laugher = char({ ...makeClassmate(3), hat: { type: 'party', color: '#ff5fa2' } });
    s.scene.add(s.laugher.group); s.laugher.group.visible = false;
    scenes.hall = s;
  }

  // --- prikbord met cijfers
  { const s = newScene(false); const board = W.buildGradeBoard(['4.2', '5.1', '3.8', '4.6']); s.scene.add(board.group); s.board = board; scenes.board = s; }

  // --- scorebord
  {
    // in de examenzaal, tegen de voorwand rechts naast het FINAL TESTS-spandoek
    const hall = scenes.hall; const sb = W.buildScoreboard({ labels: ['STUDYGO', 'ME'], scores: [4, 10] });
    sb.group.scale.setScalar(0.7); sb.group.position.set(9.6, 0, -13.45); hall.scene.add(sb.group);
    const conf = W.buildConfetti(9, { width: 9, height: 7, depth: 5, top: 7.5 }); conf.group.position.set(7.5, 0, -10.5); conf.group.visible = false; hall.scene.add(conf.group);
    scenes.score = { scene: hall.scene, sb, conf, face: V(9.6, 3.5, -13.4) };
  }
}

// ---------------------------------------------------------------- shot helpers per set
function townShot(t, from, to, glow, a, b) {
  const s = scenes.town; s.town.update?.(t);
  if (typeof glow === 'function') glow(s.town, t); else s.town.setAllGlow(glow.color, glow.i);
  camMove(a, b, (t - from) / (to - from), 45);
  return s;
}
function courtHero(t, { face = 'neutral', pose = 'idle', phase = 0, phone = null, glow = YELLOW, glowI = 0 } = {}) {
  const s = scenes.court; const h = s.hero;
  h.setPose(pose, phase); h.setFace(face); h.setHeadTurn(0, pose === 'swipe' || pose === 'phone' ? 0.15 : 0);
  h.showPhone(phone ? phone.texture : null); h.setPhoneGlow(glow, glowI);
  s.conf.group.visible = false; s.fish.setMode('swim'); s.fish.animate(t); s.bowl.update(t);
  return s;
}
// camera op het echte hoofd van een personage
function headOf(c) { c.group.updateMatrixWorld(true); return c.parts.headC.getWorldPosition(new THREE.Vector3()); }
function faceShot(c, dist = 1.6, { dy = 0.02, side = 0.12, fov = 34, look = -0.04 } = {}) {
  const h = headOf(c), ry = c.group.rotation.y, f = V(Math.sin(ry), 0, Math.cos(ry)), r = V(f.z, 0, -f.x);
  return shot(h.clone().add(f.multiplyScalar(dist)).add(r.multiplyScalar(side)).add(V(0, dy, 0)), h.clone().add(V(0, look, 0)), fov);
}
const HERO_HEAD = 1.78;
const heroClose = (z = 2.2, dy = 0, fov = 34) => faceShot(scenes.court.hero, z * 1.75, { dy: dy + 0.05, fov, look: -0.42 });
const heroMid = (z = 4.6, fov = 40, ang = 0.08) => { const p = scenes.court.court.anchors.heroSpot; return shot(V(p.x + Math.sin(ang) * z, 1.45, p.z + Math.cos(ang) * z), V(p.x, 1.1, p.z), fov); };

function roomShot(name, t, u, { phone, glow = PURPLE, glowI = 2, face = 'neutral', pose, phase = t * 0.6, zoom = 1 } = {}) {
  const s = scenes[name]; const c = s.c; c.group.position.copy(s.seatPos); c.group.rotation.y = s.seatRot;
  c.setPose(pose || s.pose, phase); c.setFace(face); c.showPhone(phone ? phone.texture : null); c.setPhoneGlow(glow, glowI);
  if (phone) phone.draw((t * 0.35) % 1);
  camMove(faceShot(c, 3.4 / zoom, { dy: 0.15, side: 0.7, fov: 40, look: -0.45 }), faceShot(c, 2.5 / zoom, { dy: 0.08, side: 0.4, fov: 38, look: -0.35 }), u);
  return s;
}

function hallKids(t, { pose = 'sitPhone', face = 'neutral', glow = PURPLE, glowI = 1.6, heroPose, heroFace, heroGlow = YELLOW, heroPhone = null, kidPhone = SC.sg } = {}) {
  const s = scenes.hall; s.laugher.group.visible = false; if (scenes.score) scenes.score.conf.group.visible = false;
  s.kids.forEach((c, i) => {
    const isHero = c === s.hero;
    const p = typeof pose === 'function' ? pose(i) : pose;
    c.setPose(isHero ? (heroPose || p) : p, t * 0.7 + i * 0.13);
    c.setFace(isHero ? (heroFace || face) : (typeof face === 'function' ? face(i) : face));
    const usePhone = (isHero ? (heroPose || p) : p).toLowerCase().includes('phone');
    c.showPhone(usePhone ? (isHero ? (heroPhone || SC.home).texture : kidPhone.texture) : null);
    c.setPhoneGlow(isHero ? heroGlow : glow, usePhone ? glowI : 0);
    c.group.position.set(c.spot.position.x, (c.spot.seatY ?? c.spot.position.y) - 0.28 * c.scaleF, c.spot.position.z);
    c.group.rotation.y = c.spot.rotationY ?? 0;
  });
  return s;
}
const heroDeskShot = (s, dz = 1.9, dy = 0.15, fov = 36) => faceShot(s.hero, dz * 1.95, { dy: dy * 0.5 + 0.05, side: 0.3, fov, look: -0.4 - dy * 0.3 });

// ---------------------------------------------------------------- shotlijst
// [starttijd, functie(t, u, t0, t1) -> scene]; een shot loopt tot de volgende begint.
let SHOTS = [];
function defineShots() {
  const T = segById;
  const td = W.buildTown; // (alleen om lint stil te houden)
  const dr = scenes.town.town.anchors;
  const exceptT = findWord('town', /except/);
  const loekT_my = findWord('myphone', /Loek/);
  const list = [];
  const add = (t0, fn) => list.push([t0, fn]);

  // 1. Drone over de stad, alle ramen paars
  add(0, (t, u) => townShot(t, 0, exceptT, { color: PURPLE, i: 1.25 }, shot(V(-3, 22, 50), V(0, 2, -20), 45), shot(V(2, 16, 28), V(0, 2, -30), 45)));
  // except me -> close-up held, knipoog
  add(exceptT - 0.05, (t, u) => { const s = courtHero(t, { face: t > exceptT + 0.35 ? 'wink' : 'neutral' }); camMove(heroClose(2.6), heroClose(2.1), u); return s; });
  // I use Loek-it-up -> telefoon-insert splash
  add(T.myphone.start - 0.05, (t, u) => { const s = courtHero(t, { pose: 'phone', phone: SC.splash, glowI: 2 }); cam(V(0, 1.6, 4), V(0, 1.4, 0), 40); showInsert(SC.splash, (t - T.myphone.start) / 2, t); return s; });
  // huss 1: swipen op het plein
  add(T.huss1.start - 0.05, (t, u) => { const s = courtHero(t, { pose: 'hussDance', phase: hussPhase(t, 'huss1'), face: 'neutral' }); camMove(heroMid(4.3, 40, 0.6), heroMid(3.7, 40, 0.45), u); hussShake(t, hussOf('huss1')); capY(110); return s; });
  // every single night -> drone laag over de straat, paarse ramen
  add(T.windows.start - 0.05, (t, u) => townShot(t, T.windows.start, T.goldfish.start, { color: PURPLE, i: 1.4 }, shot(V(0, 9, 34), V(0, 2.5, 0), 45), shot(V(3, 7.5, 14), V(0, 2.5, -24), 45)));
  // even the mayor's goldfish
  add(T.goldfish.start - 0.05, (t, u) => {
    const s = courtHero(t); s.fish.setMode('swim'); s.mini.material.map = SC.sg.texture; s.mini.material.needsUpdate = true; SC.sg.draw((t * 0.5) % 1); s.miniLight.color.set(PURPLE);
    const tb = s.court.anchors.tableSpot, c = s.bowl.anchors.cam;
    camMove(shot(tb.clone().add(V(0.3, 1.0, 2.6)), tb.clone().add(V(0.22, 0.22, 0)), 38), shot(tb.clone().add(V(0.25, 0.7, 1.95)), tb.clone().add(V(0.22, 0.22, 0)), 38), u); capY(1380); return s;
  });
  // nobody gets good grades -> prikbord rood
  add(T.grades.start - 0.05, (t, u) => { const s = scenes.board; s.board.setGrades(['4.2', '5.1', '3.8', '4.6', '3.9', '5.3'], () => '#e53935'); const c = s.board.anchors.cam; camMove(shot(c.position.clone().add(V(0, 0, 1.4)), c.target), shot(c.position.clone().add(V(0, 0, 0.1)), c.target), u); capY(1500); return s; });
  // Adam / zus / oma (paars licht)
  add(T.adam.start - 0.05, (t, u) => roomShot('adam', t, u, { phone: SC.sg }));
  add(T.sister.start - 0.05, (t, u) => roomShot('sister', t, u, { phone: SC.sg2 }));
  add(T.grandma.start - 0.05, (t, u) => roomShot('grandma', t, u, { phone: SC.sg, zoom: 0.85 }));
  // but not me
  add(T.notme.start - 0.05, (t, u) => { const s = courtHero(t, { face: 'neutral' }); camMove(heroClose(2.0), heroClose(1.7), u); return s; });
  // montage op de huss
  {
    const hs = T.montage.huss;
    add(hs[0] - 0.05, (t, u) => { const s = scenes.heroRoom; const c = s.c; c.setPose('type', (t - hs[0]) / 0.22); c.setFace('neutral'); c.showPhone(null); SC.laptop.draw(((t - hs[0]) / 1.1) % 1); const ls = s.room.laptopScreenMesh; const lp = new THREE.Vector3(); ls.getWorldPosition(lp); camMove(shot(lp.clone().add(V(1.4, 0.7, 1.3)), lp.clone().add(V(0, 0.1, 0)), 40), shot(lp.clone().add(V(0.9, 0.45, 0.9)), lp.clone().add(V(0, 0.05, 0)), 38), u); hussShake(t, hussOf('montage')); capY(1500); return s; });
    add(hs[1] - 0.05, (t, u) => { const s = courtHero(t); cam(V(0, 1.6, 4), V(0, 1.4, 0), 40); showInsert(SC.nood, (t - hs[1]) / 0.95, t); hussShake(t, hussOf('montage')); return s; });
    add(hs[2] - 0.05, (t, u) => { const s = courtHero(t); cam(V(0, 1.6, 4), V(0, 1.4, 0), 40); showInsert(SC.koppel, (t - hs[2]) / 0.95, t); hussShake(t, hussOf('montage')); return s; });
    add(hs[3] - 0.05, (t, u) => { const s = courtHero(t, { pose: 'hussDance', phase: hussPhase(t, 'montage') - 9, face: 'neutral' }); camMove(heroMid(4.0, 40, -0.6), heroMid(3.5, 40, -0.45), u); hussShake(t, hussOf('montage')); capY(110); return s; });
  }
  // finals: examenzaal breed, iedereen met paarse telefoon
  add(T.finals.start - 0.05, (t, u) => { const s = hallKids(t, { pose: 'sitPhone' }); SC.sg.draw((t * 0.4) % 1); const c = s.hall.anchors.cam; camMove(shot(c.position.clone().add(V(0, 1.2, 0.8)), c.target, 48), shot(c.position.clone().add(V(0, 0.5, -0.6)), c.target, 48), u); return s; });
  add(T.finals2.start - 0.05, (t, u) => { const s = hallKids(t, { pose: 'sitPhone', glowI: 2.2 }); const k = s.kids[Math.max(0, s.heroIdx - 3)]; camMove(faceShot(k, 2.6, { dy: 0.9, side: 0.7, fov: 40, look: -0.55 }), faceShot(k, 2.1, { dy: 0.75, side: 0.5, fov: 38, look: -0.5 }), u); capY(300); return s; });
  // iedereen lacht
  add(T.laugh.start - 0.05, (t, u) => { const lt = findWord('laugh', /everybody/); const s = hallKids(t, { pose: t > lt ? 'laugh' : 'sitPhone', face: t > lt ? 'laugh' : 'neutral', heroPose: 'sit', heroFace: 'neutral' }); const h = headOf(s.hero), fr = s.hall.anchors.front; camMove(shot(V(h.x + 3.5, 4.6, h.z - 7.5), h.clone().add(V(0, -0.4, 0)), 44), shot(V(h.x + 2.5, 4.0, h.z - 6.0), h.clone().add(V(0, -0.4, 0)), 42), u); return s; });
  // "Who uses Loek-it-up?" close-up lachende klasgenoot met feesthoedje
  add(T.who.start - 0.05, (t, u) => {
    const s = hallKids(t, { pose: 'laugh', face: 'laugh', heroPose: 'sit' });
    const k = s.kids[1];
    camMove(faceShot(k, 2.9, { dy: 0.35, side: 0.4, fov: 40, look: -0.35 }), faceShot(k, 2.5, { dy: 0.3, side: 0.3, fov: 40, look: -0.3 }), u); return s;
  });
  // Then I took the test + huss: schrijven
  add(T.test.start - 0.05, (t, u) => { const s = hallKids(t, { pose: 'write', heroPose: 'write', heroFace: 'neutral' }); camMove(faceShot(s.hero, 3.0, { dy: -0.55, side: 1.6, fov: 40, look: -0.6 }), faceShot(s.hero, 2.5, { dy: -0.55, side: 1.3, fov: 38, look: -0.6 }), u); capY(280); return s; });
  add(T.huss2.start - 0.05, (t, u) => { const s = hallKids(t, { pose: 'write', heroPose: 'write', heroFace: 'neutral' }); s.hero.setPose('write', (t - T.huss2.start) / 0.11); const hp = s.hero.parts.armR.hand.getWorldPosition(new THREE.Vector3()), hd = headOf(s.hero), tg = hp.clone().lerp(hd, 0.35); camMove(shot(tg.clone().add(V(1.1, 0.2, -1.5)), tg, 40), shot(tg.clone().add(V(0.9, 0.15, -1.2)), tg, 38), u); hussShake(t, hussOf('huss2'), 0.03); capY(110); return s; });
  // 10/10 -> scorebord
  add(T.score.start - 0.05, (t, u) => { hallKids(t, { pose: 'sit', face: 'neutral', heroPose: 'sit' }); const s = scenes.score; const n = Math.round(lerp(0, 10, ease((t - T.score.start) / 0.9))); s.sb.setScores(4, n); s.conf.group.visible = true; s.conf.update(t - T.score.start); camMove(shot(V(1.0, 3.0, 0.5), s.face.clone().add(V(-1.2, -0.6, 0)), 46), shot(V(3.6, 3.1, -2.8), s.face.clone().add(V(-0.6, -0.5, 0)), 44), u); capY(1500); return s; });
  // iedereen stil
  add(T.silent.start - 0.05, (t, u) => { const s = hallKids(t, { pose: 'sit', face: 'shock', heroPose: 'sit', heroFace: 'smug' }); s.kids.forEach((c, i) => c.setHeadTurn(c === s.hero ? 0 : Math.sign(c.group.position.x - s.hero.group.position.x) * -0.5, 0)); const h = headOf(s.hero); camMove(shot(V(h.x - 1.5, 3.8, h.z - 8.5), h.clone().add(V(0, -0.5, 1.5)), 46), shot(V(h.x - 1.0, 3.3, h.z - 7.0), h.clone().add(V(0, -0.5, 1.5)), 44), u); return s; });
  // Adam loopt naar me toe en vraagt
  add(T.ask.start - 0.05, (t, u) => {
    const s = hallKids(t, { pose: 'sit', face: 'shock', heroPose: 'sit', heroFace: 'neutral' }); s.kids.forEach(c => c.setHeadTurn(0, 0));
    const A = s.adam, H = s.hero.group.position, ry = s.hero.group.rotation.y, f = V(Math.sin(ry), 0, Math.cos(ry)), side = V(f.z, 0, -f.x);
    const walkEnd = findWord('ask', /asked/);
    const k = clamp01((t - T.ask.start) / (walkEnd - T.ask.start));
    const sd = side.clone().multiplyScalar(Math.sign(A.spot.position.clone().sub(H).dot(side)) || 1); const start = V(A.spot.position.x, 0, A.spot.position.z).add(f.clone().multiplyScalar(-0.9)), end = V(H.x, 0, H.z).add(sd.clone().multiplyScalar(0.95)).add(f.clone().multiplyScalar(0.1));
    A.group.position.copy(start.clone().lerp(end, ease(k))); A.group.position.y = k < 1 ? 0 : 0;
    A.group.rotation.y = k < 1 ? Math.atan2(end.x - start.x, end.z - start.z) : Math.atan2(H.x - end.x, H.z - end.z);
    A.setPose(k < 1 ? 'walk' : 'idle', (t - T.ask.start) * 1.6); A.setFace(k < 1 ? 'neutral' : 'talk'); A.showPhone(null); A.setPhoneGlow(PURPLE, 0);
    const mid = V(H.x, 1.3, H.z).add(sd.clone().multiplyScalar(0.45));
    const am = mid.clone().lerp(V(A.spot.position.x, 1.3, A.spot.position.z), 0.4); camMove(shot(am.clone().add(f.clone().multiplyScalar(5.4)).add(sd.clone().multiplyScalar(1.2)).add(V(0, 0.9, 0)), am, 44), shot(mid.clone().add(f.clone().multiplyScalar(4.2)).add(sd.clone().multiplyScalar(0.9)).add(V(0, 0.6, 0)), mid, 42), u); return s;
  });
  // I told him the truth -> held close-up
  add(T.truth.start - 0.05, (t, u) => { const s = hallKids(t, { pose: 'sit', face: 'shock', heroPose: 'sit', heroFace: 'neutral' }); s.adam.group.visible = true; camMove(heroDeskShot(s, 1.5, 0.12, 34), heroDeskShot(s, 1.3, 0.12, 32), u); return s; });
  // "While you used StudyGo… I used Loek-it-up BTW" -> telefoon omhoog + knipoog
  add(T.wink.start - 0.05, (t, u) => {
    const lk = findWord('wink', /Loek/);
    const s = hallKids(t, { pose: 'sit', face: 'shock', heroPose: t > lk - 0.3 ? 'sitPhone' : 'sit', heroFace: t > lk ? 'wink' : 'neutral', heroPhone: SC.splash, heroGlow: YELLOW, glowI: 2.4 });
    SC.splash.draw(((t - T.wink.start) / 2) % 1);
    camMove(heroDeskShot(s, 1.35, 0.35, 38), heroDeskShot(s, 1.2, 0.3, 36), u); return s;
  });
  // de avond voor de volgende toets: ramen donker
  add(T.night.start - 0.05, (t, u) => townShot(t, T.night.start, T.heard.start, (town, t) => town.setAllGlow(PURPLE, lerp(1.2, 0.05, ease((t - T.night.start) / 1.6))), shot(V(-3, 22, 50), V(0, 2, -20), 45), shot(V(4, 13, 22), V(0, 2, -30), 45)));
  // then I heard it from every window -> ramen worden één voor één geel
  add(T.heard.start - 0.05, (t, u) => {
    const t0 = T.heard.start, t1 = T.huss3.end;
    return townShot(t, t0, t1 + 0.4, (town, t) => {
      const n = town.windows.length;
      for (let i = 0; i < n; i++) { const on = t0 + 0.2 + ((i * 7919) % n) / n * (t1 - t0 - 0.6); town.setWindowGlow(i, YELLOW, t > on ? Math.min(1.4, (t - on) * 6) : 0.04); }
    }, shot(V(4, 13, 22), V(0, 2, -30), 45), shot(V(-2, 26, 40), V(0, 2, -40), 45));
  });
  // tweede huss-sample: Adam, Linda en Kevin doen de huss-dans in hun kamer
  {
    const e = hussOf('huss3').slice(3);
    ['adam', 'linda', 'kevin'].forEach((name, k) => add(e[k] - 0.03, (t, u) => {
      const s = scenes[name], c = s.c;
      c.group.position.set(0.2, 0, 0.6); c.group.rotation.y = 0.25 * (k - 1);
      c.setPose('hussDance', hussPhase(t, 'huss3') - 3); c.setFace('neutral'); c.showPhone(null); c.setPhoneGlow(YELLOW, 0);
      cam(V(0.9 - k * 0.9, 1.45, 4.6), V(0.2, 1.05, 0.6), 42); hussShake(t, hussOf('huss3')); capY(110);
      return s;
    }));
  }
  // Adam Frans, Linda Duits, Kevin Engels (gele gloed)
  const roomThenPhone = (name, id, scr) => {
    const mid = lerp(S(id).start, S(id).end, 0.55);
    add(S(id).start - 0.05, (t, u) => roomShot(name, t, (t - S(id).start) / (mid - S(id).start), { phone: scr, glow: YELLOW, glowI: 2.3, face: 'smile' }));
    add(mid, (t, u) => { const s = roomShot(name, t, 1, { phone: scr, glow: YELLOW, glowI: 2.3, face: 'smile' }); cam(camera.position, camera.position.clone().add(V(0, -0.2, -1)), 40); showInsert(scr, (t - mid) / 1.3 + 0.2, t); return s; });
  };
  roomThenPhone('adam', 'french', SC.fr);
  roomThenPhone('linda', 'german', SC.de);
  roomThenPhone('kevin', 'english', SC.en);
  // Nobody uses StudyGo anymore -> stad helemaal geel
  add(T.nobody.start - 0.05, (t, u) => townShot(t, T.nobody.start, T.grinding.start, { color: YELLOW, i: 1.35 }, shot(V(0, 9, 34), V(0, 2.5, 0), 45), shot(V(3, 7.5, 14), V(0, 2.5, -24), 45)));
  // Everybody is grinding -> examenzaal, iedereen geel
  add(T.grinding.start - 0.05, (t, u) => { const s = hallKids(t, { pose: 'sitPhone', glow: YELLOW, glowI: 2.2, kidPhone: SC.cards, heroPose: 'sitPhone', heroPhone: SC.home }); SC.cards.draw((t * 0.8) % 1); const c = s.hall.anchors.cam; camMove(shot(c.position.clone().add(V(-2, 0.5, 1)), c.target, 44), shot(c.position.clone().add(V(2, -0.4, -2.5)), c.target, 42), u); return s; });
  // which is great…
  add(T.great.start - 0.05, (t, u) => { const s = courtHero(t, { face: 'smile' }); camMove(heroClose(2.1), heroClose(1.9), u); return s; });
  // except now I'm not the only one getting a 10 -> prikbord vol 10's, dan sip gezicht
  {
    const sadT = findWord('except', /only/);
    add(T.except.start - 0.05, (t, u) => { const s = scenes.board; s.board.setGrades(['10', '10', '10', '10', '10', '10'], () => '#2e9e44'); const c = s.board.anchors.cam; camMove(shot(c.position.clone().add(V(0, 0, 0.2)), c.target), shot(c.position.clone().add(V(0, 0, 1.4)), c.target), u); capY(1500); return s; });
    add(sadT, (t, u) => { const s = courtHero(t, { face: 'sad' }); camMove(heroClose(1.8), heroClose(1.6), u); return s; });
  }
  // But I'm happy…
  add(T.happy.start - 0.05, (t, u) => { const s = courtHero(t, { face: 'smile', pose: 'phone', phone: SC.grade2, glowI: 2.2 }); SC.grade2.draw(clamp01((t - T.happy.start) / 1.5)); camMove(heroMid(4.0), heroMid(3.2), u); return s; });
  // Even the mayor's goldfish got a 10 -> dansende vis, mini-telefoon geel met 10
  add(T.fish10.start - 0.05, (t, u) => {
    const s = courtHero(t); s.fish.setMode('dance'); s.fish.animate(t);
    s.mini.material.map = SC.grade.texture; s.mini.material.needsUpdate = true; SC.grade.draw(clamp01((t - T.fish10.start) / 1.4)); s.miniLight.color.set(YELLOW);
    const tb = s.court.anchors.tableSpot, c = s.bowl.anchors.cam;
    camMove(shot(tb.clone().add(V(0.3, 1.0, 2.6)), tb.clone().add(V(0.22, 0.22, 0)), 38), shot(tb.clone().add(V(0.25, 0.7, 1.95)), tb.clone().add(V(0.22, 0.22, 0)), 38), u); capY(1380); return s;
  });
  // slot: huss, armen omhoog, confetti, telefoon met Loek-it-up in de hand
  add(T.huss4.start - 0.05, (t, u) => {
    const s = courtHero(t, { pose: 'hussDance', phase: hussPhase(t, 'huss4'), face: 'neutral' });
    s.conf.group.visible = true; s.conf.update(t - T.huss4.start + 1.5);
    camMove(heroMid(4.2, 40, 0.55), heroMid(3.7, 40, 0.45), u); hussShake(t, hussOf('huss4')); capY(110);
    return s;
  });
  add(T.outro.start, (t, u) => {
    const s = courtHero(t, { pose: 'armsUp', phase: (t - T.outro.start) * 1.2, face: 'wink', phone: SC.splash, glowI: 2.5 });
    s.conf.group.visible = true; s.conf.update(t - T.huss4.start + 1.5);
    camMove(heroMid(4.6, 42), heroMid(4.3, 42), u);
    return s;
  });
  list.sort((a, b) => a[0] - b[0]);
  SHOTS = list.map(([t0, fn], i) => ({ t0, t1: i + 1 < list.length ? list[i + 1][0] : DURATION, fn }));
}

// ---------------------------------------------------------------- render
window.DURATION = DURATION;
window.ready = (async () => {
  await loadUiAssets();
  build();
  defineShots();
  window.__scenes = scenes;
  // shaders vooraf compileren
  for (const k in scenes) renderer.compile(scenes[k].scene, camera);
})();
window.render = function (t) {
  let sh = SHOTS[0];
  for (const s of SHOTS) if (s.t0 <= t) sh = s; else break;
  insert.visible = false; CAP_Y = 1010;
  const u = clamp01((t - sh.t0) / Math.max(0.01, sh.t1 - sh.t0));
  const s = sh.fn(t, u, sh.t0, sh.t1);
  s.scene.add(camera);
  renderer.render(s.scene, camera);
  setCaptionY(CAP_Y); updateCaption(t);
};
// snelle export: 3D + ondertitel samen op een canvas -> JPEG (base64), zonder screenshot
const outCanvas = document.createElement('canvas'); outCanvas.width = 1080; outCanvas.height = 1920;
const outCtx = outCanvas.getContext('2d');
window.frameJPEG = async function (t, q = 0.93) {
  window.render(t);
  outCtx.drawImage(canvas, 0, 0);
  drawCaption(outCtx, t);
  const blob = await new Promise(r => outCanvas.toBlob(r, 'image/jpeg', q));
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(bin);
};
// hardware-encoder (WebCodecs/VideoToolbox): H.264 Annex-B, chunks worden per batch opgehaald
let enc = null, encChunks = [], encFps = 30, encErr = null;
window.encStart = async function (fps = 30, bitrate = 16e6) {
  encFps = fps; encChunks = []; encErr = null; window._firstKey = true;
  enc = new VideoEncoder({ output: (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); encChunks.push(b); }, error: e => { encErr = String(e); } });
  const cfg = { codec: 'avc1.640033', width: 1080, height: 1920, bitrate, framerate: fps, hardwareAcceleration: 'prefer-hardware', avc: { format: 'annexb' }, latencyMode: 'quality' };
  const sup = await VideoEncoder.isConfigSupported(cfg);
  enc.configure(sup.supported ? cfg : { ...cfg, hardwareAcceleration: 'no-preference' });
  return sup.supported;
};
window.encFrame = async function (t, i, key) {
  window.render(t);
  outCtx.drawImage(canvas, 0, 0); drawCaption(outCtx, t);
  const vf = new VideoFrame(outCanvas, { timestamp: Math.round(i * 1e6 / encFps), duration: Math.round(1e6 / encFps) });
  enc.encode(vf, { keyFrame: key || window._firstKey }); window._firstKey = false; vf.close();
  while (enc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 1));
  if (encErr) throw new Error(encErr);
};
window.encBatch = async function (i0, n, f0 = 0) {
  for (let i = i0; i < i0 + n; i++) await window.encFrame((f0 + i) / encFps, i, i % 60 === 0);
  return window.encTake();
};
window.encTake = async function (flush = false) {
  if (flush) await enc.flush();
  const n = encChunks.reduce((a, b) => a + b.length, 0), all = new Uint8Array(n); let o = 0;
  for (const c of encChunks) { all.set(c, o); o += c.length; } encChunks = [];
  let bin = ''; for (let i = 0; i < all.length; i += 0x8000) bin += String.fromCharCode.apply(null, all.subarray(i, i + 0x8000));
  return btoa(bin);
};
window.SHOTLIST = () => SHOTS.map(s => s.t0.toFixed(2));

// gewone browser: afspelen
if (!location.search.includes('render')) {
  window.ready.then(() => {
    const t0 = performance.now();
    const loop = () => { window.render(((performance.now() - t0) / 1000) % DURATION); requestAnimationFrame(loop); };
    loop();
  });
}
