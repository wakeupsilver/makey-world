// THROWAWAY character lab (docs/design/10-OVERWORLD-CHARACTER.md). Not part of the game; nothing imports it.
// A faithful slice of The Lot (the real toybox, clip palette, follow camera, light rig and lesson pads; the
// ground paint is copied from world/lot.js) with the candidate walkers on it. See index.html for the URL options.
import * as THREE from 'three';
import { Q, setQ, pickQuality } from '../js/engine/quality.js';
import { toySet, toon, canvasTex, trace, via, skyTexture, roundedBoxGeometry } from '../js/engine/toybox.js';
import { CLIP, C, INK, SILVER, CYAN, WOOD, SKY, DISTRICTS } from '../js/engine/clip-palette.js';
import { FollowCam } from '../js/engine/followcam.js';
import { toyLessonPad } from '../js/world/grammar.js';
import { makeAvatar } from '../js/world/characters.js';
import { AVATARS } from '../shared/save.js';
import { makeWalker, NAMES } from './designs.js';

const P = new URLSearchParams(location.search);
setQ(pickQuality('medium'));
const LOW = Q.tier === 'low';
const pick = (k, list, d) => (list.includes(P.get(k)) ? P.get(k) : d);
let DESIGN = pick('design', ['a', 'b', 'c', 'now'], 'a');
const ANIM = pick('anim', ['idle', 'walk', 'press', 'pop', 'cable'], 'idle');
const VIEW = pick('view', ['hero', 'game', 'mid', 'behind', 'lineup', 'sheet'], 'hero');
const FACE = AVATARS.includes(P.get('face')) ? P.get('face') : '🌮';
const COLOR = CLIP[P.get('color')] ? P.get('color') : 'red';
const CABLE = CLIP[P.get('cable')] ? P.get('cable') : DISTRICTS.lot.clip;
const FREEZE = P.has('t') ? Number(P.get('t')) : null;
const ZOOM = P.has('zoom') ? Number(P.get('zoom')) : 1;
if (P.get('chrome') === '0') document.body.classList.add('nochrome');
// three crews to prove the customization (face, crew color, district cable)
const CREWS = [{ face: '🌮', color: 'red', cable: 'red' }, { face: '🐙', color: 'banana', cable: 'orange' }, { face: '🚀', color: 'green', cable: 'banana' },
  { face: '🤖', color: 'orange', cable: 'green' }, { face: '🦄', color: 'white', cable: 'red' }, { face: '⚡', color: 'gray', cable: 'green' }];

// ───────── renderer + light rig (main.js / world/kit.js makeWorld, unchanged numbers) ─────────
const canvas = document.getElementById('c'), pinsEl = document.getElementById('pins');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.pixelRatio));
renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = !LOW; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = skyTexture(SKY);
const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 600);
scene.add(new THREE.HemisphereLight('#ffffff', '#ffd8f0', 1.85));
const sun = new THREE.DirectionalLight('#ffffff', 1.55); sun.position.set(-10, 20, 5); scene.add(sun, sun.target);
if (!LOW) {
  sun.castShadow = true; sun.shadow.mapSize.set(Q.tier === 'high' ? 2048 : 1024, Q.tier === 'high' ? 2048 : 1024);
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.radius = 4;
  const c = sun.shadow.camera; c.left = -40; c.right = 40; c.top = 36; c.bottom = -36; c.near = 1; c.far = 110;
}

// ───────── the Lot slice ─────────
const D = DISTRICTS.lot, X0 = -22.6, X1 = 22.6, Z0 = -22.4, Z1 = 30.6;
function groundTexture() {   // world/lot.js groundTexture, minus the road words
  const px = LOW ? 13 : 21, w = X1 - X0, d = Z1 - Z0;
  return canvasTex(Math.round(w * px), Math.round(d * px), (g) => {
    g.scale(px, px); g.translate(-X0, -Z0);
    g.fillStyle = D.ground; g.fillRect(X0, Z0, w, d);
    const pt = D.trace;
    [[[-21, 2], [-16.5, 2], [-15.6, 2.9], [-15.6, 6]], [[21, 4], [16, 4], [15.2, 4.8], [15.2, 8]], [[-20.8, -8.2], [-17.5, -8.2]], [[20.8, -8.2], [17.5, -8.2]],
      [[-3, 31], [-3, 29.2], [-6.5, 29.2]], [[3, 31], [3, 29.2], [6.5, 29.2]]]
      .forEach((p) => { trace(g, p, pt, 0.2); via(g, p[0][0], p[0][1], 0.34, pt, D.ground); via(g, p[p.length - 1][0], p[p.length - 1][1], 0.34, pt, D.ground); });
    const road = (x0, x1, z0, z1) => { g.fillStyle = CLIP.white.shade; g.fillRect(x0, z0 + 0.14, x1 - x0, z1 - z0); g.fillStyle = '#ffffff'; g.fillRect(x0, z0, x1 - x0, z1 - z0); };
    road(-22, 22, -9.3, -4.6); road(-14.6, -12.2, -4.6, 29.6); road(12.2, 14.6, -4.6, 29.6); road(-14.6, 14.6, 3.2, 6.6); road(-2.3, 2.3, 6.6, 30.6);
    g.strokeStyle = '#ffffff'; g.lineWidth = 0.16;
    for (const s of [-1, 1]) for (let z = -8; z <= 28; z += 3) { g.beginPath(); g.moveTo(s * 14.8, z); g.lineTo(s * 21.2, z); g.stroke(); }
    const tc = CLIP.gray.base, tw = 0.17;
    [[[-14.4, 4.0], [-6.2, 4.0], [-5.6, 3.5], [3.2, 3.5], [3.8, 4.1], [14.4, 4.1]],
      [[-14.4, 5.9], [-1.4, 5.9], [-0.8, 6.5], [-0.8, 30.4]], [[0.9, 30.4], [0.9, 7.2], [1.5, 6.6], [3.9, 6.6], [4.4, 6.0], [14.4, 6.0]],
      [[-13.0, -4.4], [-13.0, 3.2]], [[13.4, -4.4], [13.4, 3.2]], [[-13.6, 6.6], [-13.6, 29.4]], [[13.0, 6.6], [13.0, 29.4]],
      [[-21.8, -7.0], [-6, -7.0], [-5.4, -6.4], [5.6, -6.4], [6.2, -7.0], [21.8, -7.0]], [[-21.8, -8.6], [21.8, -8.6]]]
      .forEach((p) => trace(g, p, tc, tw));
    for (const [x, z] of [[-14.4, 4.0], [14.4, 4.1], [-14.4, 5.9], [14.4, 6.0], [-0.8, 30.2], [0.9, 30.2]]) via(g, x, z, 0.26, tc, '#ffffff');
    for (const [x, z] of [[3.2, 3.5], [-6.2, 4.0], [-0.8, 24.5], [0.9, 24.5]]) via(g, x, z, 0.32, C.banana, '#ffffff');
  });
}
const T = toySet();
{
  const { block, cyl, ball, put, foot } = T, W = X1 - X0, Dp = Z1 - Z0, CX = (X0 + X1) / 2, CZ = (Z0 + Z1) / 2;
  const top = put(new THREE.PlaneGeometry(W, Dp).rotateX(-Math.PI / 2), toon('#ffffff', { map: groundTexture() }), CX, 0, CZ, { cast: false }); top.receiveShadow = true;
  put(roundedBoxGeometry(W + 1.6, 1.5, Dp + 1.6, 0.7, LOW ? 1 : 2), toon(CLIP.red.base), CX, -0.86, CZ, { cast: false });
  put(roundedBoxGeometry(W + 0.4, 1.3, Dp + 0.4, 0.5, LOW ? 1 : 2), toon(CLIP.red.shade), CX, -1.95, CZ, { cast: false });
  const cloud = toon('#ffffff', { basic: true });
  for (const [x, y, z, s] of [[-27, -5, 4, 2.6], [27, -5, 12, 2.8], [10, -7, 35, 2.4], [-10, -6, 35, 2.6], [-22, -7, 30, 2.0], [22, -7, 30, 2.2]])
    for (const [dx, dy, dz, r] of [[0, 0, 0, 1], [1.1, -0.15, 0.2, 0.78], [-1.05, -0.2, 0.1, 0.72]]) put(new THREE.SphereGeometry(r * s, 10, 7), cloud, x + dx * s, y + dy * s, z + dz * s, { cast: false });
  // the shops along the back + a stand-in for Memo's truck
  block(24.2, 4.4, 5.6, '#ffffff', -9.5, 0, -14.6); block(24.7, 0.55, 6.1, C.green, -9.5, 4.35, -14.6, { r: 0.26 });
  block(12, 5.2, 5.6, C.orange, 15.6, 0, -14.6); block(12.5, 0.55, 6.1, '#ffffff', 15.6, 5.15, -14.6, { r: 0.26 });
  block(6.4, 2.5, 2.9, C.red, 0.4, 0.3, -1.6, { r: 0.4 }); block(6.8, 0.3, 3.3, '#ffffff', 0.4, 2.8, -1.6, { r: 0.12 }); foot(0.4, -1.6, 6.4, 2.9);
  for (let i = 0; i < 6; i++) block(0.82, 0.12, 1.1, i % 2 ? '#ffffff' : C.banana, -1.65 + i * 0.82, 2.25, 0.25, { r: 0.04, rx: 0.3, cast: false });
  for (const wx of [-2.0, 2.6]) put(new THREE.CylinderGeometry(0.45, 0.45, 0.4, 14).rotateX(Math.PI / 2), toon(INK), wx, 0.45, -0.2, { cast: false });
  // parked toy cars
  const CAR = [C.red, C.banana, C.green, C.orange, '#ffffff', '#39c8ff']; let ci = 0;
  for (const side of [-1, 1]) for (let z = -3.5; z <= 26.5; z += 3) {
    if ((z * 7 + side * 3) % 4 === 0) continue;
    const c = CAR[ci++ % CAR.length], x = side * 17.2; foot(x, z, 4.2, 1.9);
    block(4.0, 0.8, 1.8, c, x, 0.28, z, { r: 0.3 }); block(2.0, 0.66, 1.6, c === '#ffffff' ? C.red : '#ffffff', x + side * 0.35, 1.0, z, { r: 0.24 });
    block(0.12, 0.42, 1.3, CYAN, x - side * 0.68, 1.12, z, { r: 0, cast: false });
    for (const wx of [-1.3, 1.3]) for (const wz of [-0.82, 0.82]) put(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 10).rotateX(Math.PI / 2), toon(INK), x + wx, 0.36, z + wz, { cast: false });
  }
  // lawns, trees, lamps
  const slab = (x0, x1, z0, z1, h, color, cr) => {
    const sh = new THREE.Shape(), w = x1 - x0, d = z1 - z0;
    sh.moveTo(cr, 0); sh.lineTo(w - cr, 0); sh.quadraticCurveTo(w, 0, w, cr); sh.lineTo(w, d - cr); sh.quadraticCurveTo(w, d, w - cr, d); sh.lineTo(cr, d); sh.quadraticCurveTo(0, d, 0, d - cr); sh.lineTo(0, cr); sh.quadraticCurveTo(0, 0, cr, 0);
    put(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 4 }).rotateX(Math.PI / 2).translate(x0, h, z0), toon(color), 0, 0, 0, { cast: false });
  };
  for (const s of [-1, 1]) { const a = s < 0 ? -11.4 : 3.6, b = s < 0 ? -3.6 : 11.4; slab(a, b, 8.4, 17.6, 0.1, C.lime, 1.2); slab(a, b, 18.8, 28.6, 0.1, C.lime, 1.2); }
  const tree = (x, z, s = 1) => { foot(x, z, 1.7 * s, 1.7 * s); cyl(0.2 * s, 0.26 * s, 1.3 * s, WOOD, x, 0, z, { seg: 8 }); ball(1.05 * s, C.green, x, 2.0 * s, z); ball(0.7 * s, C.lime, x + 0.55 * s, 2.75 * s, z + 0.25 * s); ball(0.55 * s, C.lime, x - 0.6 * s, 2.5 * s, z + 0.3 * s); };
  tree(-10.4, 15.2, 1.1); tree(-5.4, 14.6, 0.9); tree(10.6, 15.6, 1); tree(6.0, 15.4, 0.85); tree(-19.8, -7.6, 0.9); tree(19.8, -7.4, 0.9);
  for (const [x, z] of [[-6.4, 2.6], [7.4, 2.6]]) { foot(x, z, 0.8, 0.8); cyl(0.36, 0.42, 0.4, CLIP.gray.shade, x, 0, z); cyl(0.12, 0.14, 4.4, CLIP.gray.base, x, 0.3, z, { seg: 8 }); ball(0.46, C.banana, x, 4.9, z); }
  // the giant banana with a clip cable ("everything is a key")
  const bc = new THREE.CatmullRomCurve3([[-9.4, 0.5, 23.2], [-8.2, 0.42, 24.3], [-6.6, 0.42, 24.6], [-5.2, 0.55, 23.8]].map((p) => new THREE.Vector3(...p)));
  put(new THREE.TubeGeometry(bc, 16, 0.46, 8), toon(C.banana), 0, 0, 0, { pop: true }); foot(-7.3, 24, 4.6, 1.6);
  T.finish(scene);
}
// the Lot's five lesson pads (the real builder, the real places)
const pads = [], pins = [];
for (let i = 0; i < 5; i++) {
  const rec = toyLessonPad(new THREE.Vector3(-4.2 + i * 1.3, 0, 1.7), { questId: `start-0${i + 1}`, glyph: String(i + 1), radius: 0.62 });
  rec.lock.visible = rec.done.visible = false; scene.add(rec.group); pads.push(rec);
  pins.push({ obj: rec.cap, html: String(i + 1), cls: 'digit', rec });
}

// ───────── walkers ─────────
const walkers = [];   // { g, home: Vector3, yaw, design }
function addWalker(design, crew, x, z, yawDeg, y = 0) {
  const g = design === 'now' ? makeAvatar(crew.face) : makeWalker(design, { ...crew, low: LOW, xray: P.get('xray') === '1', eyes: P.get('eyes') !== '0' });
  g.rotation.y = THREE.MathUtils.degToRad(yawDeg);
  g.position.set(x, y, z); g.userData.shadow.position.set(x, y + 0.04, z);
  scene.add(g, g.userData.shadow);
  const w = { g, design, home: new THREE.Vector3(x, y, z), yaw: g.rotation.y, p: { pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), speed: 0, grounded: true, reduceMotion: P.get('motion') === 'reduced', bob: 0 } };
  walkers.push(w); return w;
}
function clearWalkers() { for (const w of walkers) scene.remove(w.g, w.g.userData.shadow); walkers.length = 0; for (let i = pins.length - 1; i >= 0; i--) if (pins[i].tag) { pins[i].el && pins[i].el.remove(); pins.splice(i, 1); } }
const tag = (x, y, z, html, cls = 'tag') => { const o = new THREE.Object3D(); o.position.set(x, y, z); scene.add(o); pins.push({ obj: o, html, cls, tag: true }); };
const crew0 = { face: FACE, color: COLOR, cable: CABLE };
const yawP = P.has('yaw') ? Number(P.get('yaw')) : null;

const follow = new FollowCam(camera); follow.configure({ ahead: 5, bounds: [-5, 5, -4, 20] });   // the Lot's own camera
let look = null;   // { at: Vector3, pitch, dist, fov } for the close views
function build() {
  clearWalkers(); look = null;
  if (VIEW === 'sheet') {
    // everything at the game camera's distance: today's capsule + A + B + C, facing you (row 1) and walking away (row 2)
    ['now', 'a', 'b', 'c'].forEach((d, i) => {
      const x = -9 + i * 6;
      addWalker(d, crew0, x, 4.9, 25, 0); addWalker(d, crew0, x, 11.4, 180, Math.abs(x) > 4 ? 0.1 : 0);
      tag(x, 0, 7.7, d === 'now' ? 'TODAY' : `${d.toUpperCase()} · ${NAMES[d]}`, d === 'now' ? 'tag now' : 'tag');
    });
    walkers.forEach((w, i) => { w.walk = i % 2 === 1; });
  } else if (VIEW === 'lineup') {
    const d = DESIGN === 'now' ? 'a' : DESIGN, sp = d === 'c' ? 2.5 : 2.6;
    [0, 1, 2].forEach((i) => { const cr = i === 0 ? crew0 : CREWS[(CREWS.findIndex((c) => c.face === FACE) + i + CREWS.length) % CREWS.length] || CREWS[i]; addWalker(d, cr, (i - 1) * sp, 12, yawP ?? [28, 0, -28][i]); });
    look = { at: new THREE.Vector3(0, 0.85, 12), pitch: 30, dist: 12.5, fov: 30 };
  } else {
    const onPad = ANIM === 'press', x = onPad ? pads[2].pos.x : 0, z = onPad ? 1.7 : (VIEW === 'game' ? 9 : 12);
    const yaw = yawP ?? (VIEW === 'behind' ? 160 : VIEW === 'game' ? 180 : ANIM === 'walk' ? 60 : 32);
    const w = addWalker(DESIGN, crew0, x, z, yaw, onPad ? 0.2 : 0); w.walk = ANIM === 'walk';
    if (VIEW === 'hero') look = { at: new THREE.Vector3(x, DESIGN === 'c' ? 0.6 : 0.9, z), pitch: 24, dist: DESIGN === 'c' ? 7.2 : 7.8, fov: 30 };
    if (VIEW === 'behind') look = { at: new THREE.Vector3(x, 0.8, z), pitch: 45, dist: 9.5, fov: 30 };
    if (VIEW === 'mid') look = { at: new THREE.Vector3(x, 0.7, z - 0.4), pitch: 45, dist: 15, fov: 30 };
  }
  if (look) { if (P.has('dist')) look.dist = Number(P.get('dist')); if (P.has('pitch')) look.pitch = Number(P.get('pitch')); }
  document.getElementById('capName').textContent = VIEW === 'sheet' ? 'TODAY · A · B · C' : DESIGN === 'now' ? 'TODAY · CAPSULE' : `${DESIGN.toUpperCase()} · ${NAMES[DESIGN]}`;
  document.getElementById('capInfo').textContent = `${VIEW} · ${ANIM} · quality ${Q.tier}`;
  for (const p of pins) if (!p.el) { p.el = document.createElement('div'); p.el.className = `pin ${p.cls}`; p.el.innerHTML = p.html; pinsEl.appendChild(p.el); }
}
build();

// ───────── animation driver ─────────
const keys = new Set(); let free = false, autoT = 0;
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code.startsWith('Arrow') || ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) { free = true; e.preventDefault(); }
  const each = (f) => walkers.forEach((w) => w.design !== 'now' && f(w.g.userData));
  if (e.code === 'Space') { each((u) => u.pop()); e.preventDefault(); }
  if (e.code === 'KeyP') each((u) => u.press());
  if (e.code === 'KeyC') each((u) => u.wiggle());
  if (e.code === 'KeyF') { crew0.face = AVATARS[(AVATARS.indexOf(crew0.face) + 1) % AVATARS.length]; walkers[0].g.userData.setFace(crew0.face); }
  if (e.code === 'KeyK') { const ks = ['red', 'orange', 'banana', 'green', 'white', 'gray']; crew0.color = ks[(ks.indexOf(crew0.color) + 1) % ks.length]; each((u) => u.setColor(crew0.color)); }
  if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) { DESIGN = 'abc'[Number(e.code.slice(5)) - 1]; build(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
const down = (...c) => c.some((k) => keys.has(k));

/** Freeze every walker in the pose ?anim / ?t asks for (renders). */
function freeze(t) {
  walkers.forEach((w, i) => {
    const u = w.g.userData; if (w.design === 'now') { if (w.walk) w.g.position.y = w.home.y + 0.12; return; }
    const m = u.motion; m.t = 10; m.pressAt = m.popAt = m.wigAt = m.landAt = -9; m.moving = 0; m.phase = 0;
    const anim = VIEW === 'sheet' ? (w.walk ? 'walk' : 'idle') : ANIM;
    if (anim === 'idle') m.t = 10 + t;
    if (anim === 'walk') { m.moving = 1; m.phase = (t + (VIEW === 'sheet' ? 0.3 : 0)) * Math.PI * 2; }
    if (anim === 'press') m.pressAt = 10 - t / 1000;
    if (anim === 'pop') { m.popAt = 10 - t / 1000; m.wigAt = m.popAt + 0.43; }
    if (anim === 'cable') m.wigAt = 10 - t / 1000;
    u.refresh(w.p.reduceMotion);
  });
}
function live(dt) {
  autoT += dt;
  walkers.forEach((w) => {
    const p = w.p, u = w.g.userData;
    let vx = 0, vz = 0;
    if (free && w === walkers[0]) { vx = (down('ArrowRight', 'KeyD') ? 1 : 0) - (down('ArrowLeft', 'KeyA') ? 1 : 0); vz = (down('ArrowDown', 'KeyS') ? 1 : 0) - (down('ArrowUp', 'KeyW') ? 1 : 0); }
    else if (!free && w.walk && VIEW !== 'sheet') { const a = autoT * 6.5 / 3.2; vx = -Math.sin(a); vz = Math.cos(a) * (VIEW === 'game' ? 1 : 0.6); }   // a loop, so every side shows
    else if (!free && w.walk) { vz = -1; if (p.pos.z < 8) p.pos.z = 14; }
    const len = Math.hypot(vx, vz), want = len > 0.01 ? 6.5 : 0;
    p.speed += (want - p.speed) * Math.min(1, dt * 12);
    if (len > 0.01) {
      let y1 = Math.atan2(vx, vz), dy = y1 - w.g.rotation.y; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      w.g.rotation.y += dy * Math.min(1, dt * 14);
      p.pos.x += (vx / len) * p.speed * dt; p.pos.z += (vz / len) * p.speed * dt; p.bob += p.speed * dt * 2.2;
    }
    const pad = pads.find((r) => Math.hypot(r.pos.x - p.pos.x, r.pos.z - p.pos.z) < 0.62);
    if (pad !== w.pad) { w.pad = pad; if (pad && u.press) u.press(); }
    p.pos.y = pad ? 0.2 : w.home.y;
    w.g.position.copy(p.pos); u.shadow.position.set(p.pos.x, p.pos.y + 0.04, p.pos.z);
    if (w.design === 'now') { w.g.position.y += p.speed > 1 ? Math.abs(Math.sin(p.bob * 1.6)) * 0.16 : 0; return; }
    if (!free) {
      if (ANIM === 'press' && Math.floor(autoT / 1.5) !== Math.floor((autoT - dt) / 1.5)) u.press();
      if (ANIM === 'pop' && Math.floor(autoT / 2) !== Math.floor((autoT - dt) / 2)) u.pop();
      if (ANIM === 'cable' && Math.floor(autoT / 1.6) !== Math.floor((autoT - dt) / 1.6)) u.wiggle();
    }
    u.update(dt, p);
  });
  for (const r of pads) { const on = walkers.some((w) => w.pad === r); r.disc.position.y += ((on ? 0.05 : 0.13) - r.disc.position.y) * Math.min(1, dt * 20); r.occupied = on; }   // the pad sinks like a key
}

// ───────── camera + pins + loop ─────────
const fakePlayer = { pos: new THREE.Vector3(), grounded: true };
function placeCamera() {
  if (look) {
    const a = THREE.MathUtils.degToRad(look.pitch);
    camera.position.set(look.at.x, look.at.y + Math.sin(a) * look.dist, look.at.z + Math.cos(a) * look.dist); camera.rotation.set(-a, 0, 0, 'YXZ');
    if (camera.fov !== look.fov) { camera.fov = look.fov; camera.updateProjectionMatrix(); }
  } else {
    fakePlayer.pos.copy(VIEW === 'sheet' ? new THREE.Vector3(0, 0, ZOOM !== 1 ? 12.2 : 10) : walkers[0].p.pos); fakePlayer.pos.y = 0;
    follow.snap(fakePlayer);
    if (ZOOM !== 1) { camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(15)) / ZOOM)); camera.updateProjectionMatrix(); }
  }
}
const v = new THREE.Vector3();
function placePins() {
  const w = innerWidth, h = innerHeight;
  for (const p of pins) {
    p.obj.getWorldPosition(v).project(camera);
    const hide = v.z > 1 || (p.rec && p.rec.occupied);
    p.el.style.display = hide ? 'none' : ''; p.el.style.left = `${(v.x * 0.5 + 0.5) * w}px`; p.el.style.top = `${(-v.y * 0.5 + 0.5) * h}px`;
  }
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (FREEZE != null && !free) freeze(FREEZE); else live(dt);
  if (FREEZE != null) for (const r of pads) { r.occupied = walkers.some((w) => Math.hypot(r.pos.x - w.home.x, r.pos.z - w.home.z) < 0.62); r.disc.position.y = r.occupied && ANIM === 'press' ? 0.05 : 0.13; }
  placeCamera(); renderer.render(scene, camera); placePins();
  requestAnimationFrame(frame);
}
document.fonts.ready.then(() => { requestAnimationFrame(frame); setTimeout(() => { window.__lab.ready = true; }, 300); });

window.__lab = {
  ready: false, walkers, scene, camera, renderer,
  /** Draw calls + triangles of the whole frame, and of the walkers alone (frame minus a frame without them). */
  stats() {
    const read = () => { renderer.render(scene, camera); return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; };
    const all = read(); walkers.forEach((w) => { w.g.visible = w.g.userData.shadow.visible = false; });
    const none = read(); walkers.forEach((w) => { w.g.visible = w.g.userData.shadow.visible = true; });
    return { tier: Q.tier, frame: all, walkers: walkers.length, perWalker: { calls: (all.calls - none.calls) / walkers.length, triangles: Math.round((all.triangles - none.triangles) / walkers.length) } };
  },
};
