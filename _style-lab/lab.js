// THROWAWAY overworld style lab (docs/design/08-OVERWORLD-RESTYLE.md). Not part of the game; nothing imports it.
// One sample board (a slice of The Lot) drawn in three looks:  ?look=a  paper craft tabletop
//                                                              ?look=b  toy set island (stage25d toon toybox)
//                                                              ?look=c  circuit-board city (ink outlines)
// ?quality=low = the Chromebook path (no shadow map, blob shadows, pixel ratio 1, no AA).
// ?view=swatch = the clip palette, flat vs lit.   ?chrome=0 hides the HUD mock.   Arrows / WASD move the capsule.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const P = new URLSearchParams(location.search);
const LOOK = ['a', 'b', 'c'].includes(P.get('look')) ? P.get('look') : 'b';
const LOW = P.get('quality') === 'low';
const VIEW = P.get('view') === 'swatch' ? 'swatch' : 'board';
const POP = P.get('pop') === '1';   // the recommended mix: look B + ink outlines ONLY on what you can use (player, lesson pads, bridge clips)
if (P.get('chrome') === '0' || VIEW === 'swatch') document.body.classList.add('nochrome');

// ───────── the vivid clip palette (final, see doc §Palette). hi = top light, base = the color, shade = side, deep = ink-side ─────────
export const CLIP = {
  lime:   { hi: '#b6f25c', base: '#8be12a', shade: '#5fae12', deep: '#2f6a00' },
  green:  { hi: '#35dc8a', base: '#00b85c', shade: '#00873f', deep: '#00552a' },
  banana: { hi: '#ffe566', base: '#ffd21a', shade: '#e0a400', deep: '#9a6a00' },
  orange: { hi: '#ff9450', base: '#ff6a13', shade: '#d94a00', deep: '#8f2f00' },
  red:    { hi: '#ff5068', base: '#e8112d', shade: '#b80c22', deep: '#7d0718' },
  white:  { hi: '#ffffff', base: '#ffffff', shade: '#e3e6ec', deep: '#b9bec8' },
  gray:   { hi: '#c5c9ce', base: '#9ea3a8', shade: '#6f757c', deep: '#3f444b' },
};
const PHOTO = { lime: '#81c344', green: '#0a9a55', banana: '#f3cb21', orange: '#ef6424', red: '#e0354a', white: '#ecece8', gray: '#a3a49f' };
const INK = '#1f1a2e', SILVER = '#d5dae2', CYAN = '#2ee6e6', WOOD = '#b9793f';
const C = Object.fromEntries(Object.entries(CLIP).map(([k, v]) => [k, v.base]));

// ───────── the three looks ─────────
const LOOKS = {
  a: { name: 'LOOK A · PAPER CRAFT TABLETOP', toon: false, r: 0.04, cam: { fov: 30, pitch: 50, dist: 38 },
    hemi: ['#ffffff', '#ffd9b8', 1.75], sun: ['#fff3dc', 1.85, [-9, 18, 8]], bg: '#e9c592',
    ground: '#ffd3cc', groundTrace: '#f7aeb2', road: '#ffffff', roadSide: '#d9dce3', trace: '#9ea3a8', via: '#c98a4b',
    rim: C.red, grass: '#a7e86a' },
  b: { name: 'LOOK B · TOY SET ISLAND', toon: true, ramp: [150, 215, 255], r: 0.34, cam: { fov: 27, pitch: 46, dist: 40 },
    hemi: ['#ffffff', '#ffd8f0', 1.85], sun: ['#ffffff', 1.55, [-10, 20, 5]], bg: null, sky: ['#39c8ff', '#9be7ff', '#ffe3f1'],
    ground: '#ffd6d0', groundTrace: '#ffb0b6', road: '#ffffff', roadSide: '#cfd4dc', trace: '#9ea3a8', via: '#ffd21a',
    rim: C.red, grass: '#8be12a' },
  c: { name: 'LOOK C · CIRCUIT-BOARD CITY', toon: true, ramp: [165, 222, 255], r: 0.16, outline: true, cam: { fov: 23, pitch: 56, dist: 51 },
    hemi: ['#ffffff', '#ffe9e9', 2.0], sun: ['#ffffff', 1.35, [-10, 20, 5]], bg: '#fff8f6',
    ground: '#e8112d', groundTrace: '#ff5068', road: '#ffffff', roadSide: '#b9bec8', trace: '#9ea3a8', via: '#ffd21a',
    rim: '#ffd21a', grass: '#8be12a' },
};
const L = LOOKS[LOOK];

// ───────── renderer ─────────
const canvas = document.getElementById('c'), view = document.getElementById('view'), pinsEl = document.getElementById('pins');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW, powerPreference: LOW ? 'low-power' : 'default' });
renderer.outputColorSpace = THREE.SRGBColorSpace;          // NO tone mapping: lit color = the hex, like stage25d
renderer.setPixelRatio(LOW ? 1 : Math.min(devicePixelRatio || 1, 1.5));
renderer.shadowMap.enabled = !LOW;
renderer.shadowMap.type = LOOK === 'c' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(L.cam.fov, 16 / 9, 1, 400);

function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = LOW ? 1 : 4;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.repeat); }
  return t;
}
if (L.sky) scene.background = canvasTex(4, 256, (g) => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, L.sky[0]); gr.addColorStop(0.5, L.sky[1]); gr.addColorStop(1, L.sky[2]); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); });
else scene.background = new THREE.Color(L.bg);

const hemi = new THREE.HemisphereLight(L.hemi[0], L.hemi[1], L.hemi[2]);
const sun = new THREE.DirectionalLight(L.sun[0], L.sun[1]);
sun.position.set(...L.sun[2]); scene.add(hemi, sun, sun.target);
if (!LOW) {
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.radius = LOOK === 'c' ? 1.5 : 4;
  const s = sun.shadow.camera; s.left = -30; s.right = 30; s.top = 26; s.bottom = -26; s.near = 1; s.far = 80;
  sun.position.set(...L.sun[2]).multiplyScalar(2);
}
let ramp = null;
if (L.toon) {
  const d = []; for (const v of L.ramp) d.push(v, v, v, 255);
  ramp = new THREE.DataTexture(new Uint8Array(d), L.ramp.length, 1, THREE.RGBAFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.generateMipmaps = false; ramp.needsUpdate = true;
}

// ───────── toybox: cached materials + chunky geometry (same recipe as play/kit/stage25d.js) ─────────
const matCache = new Map();
function mat(color, o = {}) {
  const key = `${color}|${o.basic ? 1 : 0}|${o.opacity ?? 1}|${o.side || 0}|${o.map ? o.map.uuid : ''}`;
  let m = matCache.get(key); if (m) return m;
  const common = { color: new THREE.Color(color), transparent: o.opacity != null || !!o.transparent, opacity: o.opacity ?? 1, side: o.side || THREE.FrontSide, map: o.map || null };
  m = o.basic ? new THREE.MeshBasicMaterial(common) : L.toon ? new THREE.MeshToonMaterial({ ...common, gradientMap: ramp }) : new THREE.MeshLambertMaterial(common);
  if (common.transparent) m.depthWrite = false;
  matCache.set(key, m); return m;
}
function roundedBoxGeometry(w, h, d, r) {      // copied from stage25d.js (pillowy extrusion)
  const b = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
  const iw = w - 2 * b, ih = h - 2 * b, cr = Math.min(b * 0.9, iw / 2, ih / 2), s = new THREE.Shape(), x0 = -iw / 2, y0 = -ih / 2;
  s.moveTo(x0 + cr, y0); s.lineTo(x0 + iw - cr, y0); s.quadraticCurveTo(x0 + iw, y0, x0 + iw, y0 + cr);
  s.lineTo(x0 + iw, y0 + ih - cr); s.quadraticCurveTo(x0 + iw, y0 + ih, x0 + iw - cr, y0 + ih);
  s.lineTo(x0 + cr, y0 + ih); s.quadraticCurveTo(x0, y0 + ih, x0, y0 + ih - cr); s.lineTo(x0, y0 + cr); s.quadraticCurveTo(x0, y0, x0 + cr, y0);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 3 });
  g.translate(0, 0, -(d - 2 * b) / 2); g.computeVertexNormals(); return g;
}
const boxGeo = (w, h, d, r = L.r) => (r > 0.02 ? roundedBoxGeometry(w, h, d, r) : new THREE.BoxGeometry(w, h, d));

const world = new THREE.Group(); scene.add(world);      // everything static; merged by material at the end
const solid = [], popList = [];                                       // meshes that get an ink outline in look C
const feet = [];                                        // footprints: blob shadows on LOW, white sticker bases in look A
function put(geo, material, x, y, z, o = {}) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
  if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz; if (o.rx) m.rotation.x = o.rx;
  m.userData.cast = o.cast !== false; m.userData.recv = o.recv !== false; (o.parent || world).add(m);
  if (o.outline !== false && !material.transparent) solid.push(m);
  if (o.pop) popList.push(m);
  return m;
}
/** A box standing on y. */
const block = (w, h, d, color, x, y, z, o = {}) => put(boxGeo(w, h, d, o.r ?? L.r), o.mat || mat(color), x, y + h / 2, z, o);
const cyl = (rt, rb, h, color, x, y, z, o = {}) => put(new THREE.CylinderGeometry(rt, rb, h, o.seg || 18), o.mat || mat(color), x, y + h / 2, z, o);
const ball = (r, color, x, y, z, o = {}) => { const m = put(new THREE.SphereGeometry(r, o.seg || 14, 10), o.mat || mat(color), x, y, z, o); if (o.sy) m.scale.y = o.sy; return m; };
const foot = (x, z, w, d, round) => feet.push([x, z, w, d, round]);

const pins = [];
function pin(html, x, y, z, cls = 'pill') { const el = document.createElement('div'); el.className = 'pin ' + cls; el.innerHTML = html; pinsEl.appendChild(el); pins.push({ el, p: new THREE.Vector3(x, y, z) }); return el; }

// ───────── board textures (one canvas per board: tint + faint traces; a second, transparent one for road traces) ─────────
const PX = LOW ? 28 : 44;
function boardTex(x0, z0, w, d, draw, transparent) {
  return canvasTex(Math.round(w * PX), Math.round(d * PX), (g) => { g.scale(PX, PX); g.translate(-x0, -z0); if (!transparent) { g.fillStyle = L.ground; g.fillRect(x0, z0, w, d); } draw(g); });
}
function trace(g, pts, color, w) { g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); }
function via(g, x, z, r, color, hole) { g.fillStyle = color; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); g.fillStyle = hole; g.beginPath(); g.arc(x, z, r * 0.45, 0, 7); g.fill(); }

// ───────── props ─────────
function board(x0, x1, z0, z1, rim, o = {}) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = o.y || 0;
  const top = boardTex(x0, z0, w, d, o.draw || (() => {}));
  if (LOOK === 'a') {            // corrugated cardboard: kraft slab, a dark flute line, a white paper sheet on top
    block(w, 0.5, d, '#d9a066', cx, y - 1.3, cz, { r: 0, outline: false }); block(w - 0.1, 0.3, d - 0.1, '#b9793f', cx, y - 0.8, cz, { r: 0, outline: false });
    block(w, 0.38, d, '#e2ad74', cx, y - 0.5, cz, { r: 0, outline: false }); block(w + 0.3, 0.12, d + 0.3, rim, cx, y - 0.12, cz, { r: 0, outline: false });
    for (const [tx, tz, ry] of [[x0 + 0.5, z1 - 0.5, -0.78], [x1 - 0.5, z1 - 0.5, 0.78], [x0 + 0.5, z0 + 0.5, 0.78], [x1 - 0.5, z0 + 0.5, -0.78]]) block(3.6, 0.03, 1.0, '#ffe07a', tx, y + 0.02, tz, { r: 0, ry, cast: false, outline: false });
  } else if (LOOK === 'b') {     // a toy tray: thick rounded rim in the district color, darker foot
    put(roundedBoxGeometry(w + 1.5, 1.5, d + 1.5, 0.7), mat(rim), cx, y - 0.85, cz, { outline: false, rx: 0 });
    put(roundedBoxGeometry(w + 0.5, 1.2, d + 0.5, 0.5), mat(CLIP.red.deep === rim ? rim : shadeOf(rim)), cx, y - 1.9, cz, { outline: false });
  } else {                       // a PCB: thin board with a gold plated edge, on standoffs over the paper table
    block(w + 0.5, 0.2, d + 0.5, rim, cx, y - 0.2, cz, { r: 0.08 }); block(w, 0.5, d, shadeOf(L.ground), cx, y - 0.72, cz, { r: 0.05 });
    for (const [sx, sz] of [[x0 + 1, z0 + 1], [x1 - 1, z0 + 1], [x0 + 1, z1 - 1], [x1 - 1, z1 - 1]]) { cyl(0.42, 0.42, 0.06, C.banana, sx, y, sz, { outline: false, cast: false }); cyl(0.2, 0.2, 0.07, '#fff8f6', sx, y, sz, { outline: false, cast: false }); }
  }
  put(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat('#ffffff', { map: top }), cx, y + 0.001, cz, { cast: false, outline: false }).userData.keep = true;
}
function shadeOf(hex) { for (const v of Object.values(CLIP)) if (v.base === hex) return v.shade; const c = new THREE.Color(hex); c.multiplyScalar(0.78); return '#' + c.getHexString(); }
function road(x0, x1, z0, z1, y = 0) {
  const w = x1 - x0, d = z1 - z0;
  block(w, 0.16, d, L.road, (x0 + x1) / 2, y, (z0 + z1) / 2, { r: LOOK === 'a' ? 0 : 0.07, cast: false, outline: false });
}
function building(cx, cz, w, d, h, o) {
  foot(cx, cz, w, d);
  block(w, h, d, o.wall, cx, 0, cz);
  if (LOOK === 'a') {            // paper: a folded gable roof sheet with a white under-edge
    block(w + 0.5, 0.1, d + 0.5, '#ffffff', cx, h, cz, { r: 0 });
    const s = new THREE.Shape(); s.moveTo(-d / 2 - 0.25, 0); s.lineTo(0, o.gable ?? 1.1); s.lineTo(d / 2 + 0.25, 0); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w + 0.3, bevelEnabled: false }); g.translate(0, 0, -(w + 0.3) / 2); g.rotateY(Math.PI / 2);
    put(g, mat(o.roof), cx, h + 0.1, cz);
  } else {                       // toy: a pillowy roof cap + a small top block
    block(w + 0.5, 0.55, d + 0.5, o.roof, cx, h - 0.05, cz, { r: LOOK === 'b' ? 0.26 : 0.12 });
    block(w * 0.34, 0.5, d * 0.4, o.trim || '#ffffff', cx + w * 0.18, h + 0.5, cz - d * 0.1);
  }
  const fz = cz + d / 2;
  block(1.0, 1.5, 0.14, o.door || INK, cx + (o.doorX ?? 0), 0, fz + 0.03, { r: 0.1, cast: false });
  if (o.portholes) for (let i = 0; i < o.portholes; i++) {   // the laundromat's washers
    const px = cx - w / 2 + 1.1 + i * ((w - 2.2) / (o.portholes - 1));
    if (Math.abs(px - cx - (o.doorX ?? 0)) < 0.95) continue;
    put(new THREE.CylinderGeometry(0.52, 0.52, 0.14, 18).rotateX(Math.PI / 2), mat(SILVER), px, 1.25, fz + 0.04, { cast: false });
    put(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 18).rotateX(Math.PI / 2), mat(CYAN), px, 1.25, fz + 0.06, { cast: false, outline: false });
  } else for (let i = 0; i < (o.windows || 2); i++) {
    const n = o.windows || 2, px = cx - w / 2 + (w / (n + 1)) * (i + 1);
    block(0.8, 0.8, 0.12, CYAN, px, h * 0.58, fz + 0.03, { r: 0.08, cast: false });
  }
  if (o.awning) for (let i = 0; i < 6; i++) block((w - 0.2) / 6, 0.14, 1.0, i % 2 ? '#ffffff' : o.awning, cx - w / 2 + 0.1 + (w - 0.2) / 12 + i * (w - 0.2) / 6, h * 0.42, fz + 0.5, { r: 0.04, rx: 0.32 });
  if (LOOK === 'c') for (let i = 0; i < Math.floor(w / 1.1); i++) for (const s of [-1, 1])        // chip legs
    block(0.34, 0.2, 0.5, SILVER, cx - w / 2 + 0.6 + i * 1.1, 0, cz + s * (d / 2 + 0.18), { r: 0.04, cast: false, outline: false });
  if (o.sign) pin(o.sign, cx, h + (LOOK === 'a' ? 1.0 : 0.9), cz + d / 2, 'pill shout');
}
function tree(x, z, s = 1) {
  foot(x, z, 1.7 * s, 1.7 * s, true);
  if (LOOK === 'a') {            // paper cones on a stick
    cyl(0.16 * s, 0.2 * s, 1.0 * s, WOOD, x, 0, z, { seg: 6 });
    put(new THREE.ConeGeometry(1.15 * s, 1.7 * s, 7), mat(C.green), x, (0.9 + 0.85) * s, z); put(new THREE.ConeGeometry(0.85 * s, 1.4 * s, 7), mat(C.lime), x, (1.9 + 0.7) * s, z);
  } else if (LOOK === 'b') {     // lollipop tree
    cyl(0.2 * s, 0.26 * s, 1.3 * s, WOOD, x, 0, z, { seg: 8 });
    ball(1.05 * s, C.green, x, 2.0 * s, z); ball(0.7 * s, C.lime, x + 0.55 * s, 2.75 * s, z + 0.25 * s); ball(0.55 * s, C.lime, x - 0.6 * s, 2.5 * s, z + 0.3 * s);
  } else {                       // an LED on two legs
    cyl(0.07, 0.07, 1.0 * s, SILVER, x - 0.3 * s, 0, z, { seg: 6, outline: false }); cyl(0.07, 0.07, 1.0 * s, SILVER, x + 0.3 * s, 0, z, { seg: 6, outline: false });
    cyl(0.95 * s, 0.95 * s, 0.22 * s, CLIP.green.shade, x, 0.95 * s, z); cyl(0.8 * s, 0.8 * s, 1.0 * s, C.green, x, 1.1 * s, z); ball(0.8 * s, C.lime, x, 2.1 * s, z);
  }
}
function truck(cx, cz) {
  foot(cx, cz, 6.2, 2.6);
  for (const wx of [-1.9, 1.9]) for (const wz of [-1.05, 1.05]) {
    put(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 14).rotateX(Math.PI / 2), mat(INK), cx + wx, 0.5, cz + wz, { outline: false });
    put(new THREE.CylinderGeometry(0.22, 0.22, 0.44, 10).rotateX(Math.PI / 2), mat('#ffffff'), cx + wx, 0.5, cz + wz, { outline: false, cast: false });
  }
  block(4.3, 2.3, 2.3, C.red, cx + 0.6, 0.5, cz); block(1.5, 1.6, 2.2, '#ffffff', cx - 2.3, 0.5, cz);            // box + cab
  block(0.9, 0.7, 2.0, CYAN, cx - 2.55, 1.3, cz, { r: 0.1, cast: false });                                          // windshield
  block(2.6, 0.95, 0.14, INK, cx + 0.7, 1.45, cz + 1.17, { r: 0.08, cast: false });                                // order window
  block(2.9, 0.16, 0.5, C.banana, cx + 0.7, 1.28, cz + 1.4, { r: 0.05 });                                           // counter
  for (let i = 0; i < 6; i++) block(0.55, 0.12, 1.2, i % 2 ? '#ffffff' : C.banana, cx - 0.68 + i * 0.55, 2.5, cz + 1.55, { r: 0.04, rx: 0.3 });
  block(4.5, 0.3, 2.5, '#ffffff', cx + 0.6, 2.75, cz, { r: 0.1 });
  // the giant taco on the roof
  const sh = mat(C.banana, { side: THREE.DoubleSide });
  for (const s of [-1, 1]) put(new THREE.CylinderGeometry(1.15, 1.15, 0.16, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), sh, cx + 0.6, 3.05, cz + s * 0.3, { rx: s * 0.3 });
  ball(0.42, C.green, cx - 0.1, 3.75, cz); ball(0.4, C.red, cx + 0.6, 3.95, cz); ball(0.42, C.lime, cx + 1.3, 3.75, cz); ball(0.3, C.orange, cx + 0.95, 4.05, cz + 0.05);
  pin('MEMO’S TACOS', cx + 0.6, 5.3, cz, 'pill shout');
}
function car(cx, cz, color, ry = 0) {
  const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = ry; world.add(g); foot(cx, cz, 2.6, 1.6);
  block(2.5, 0.65, 1.4, color, 0, 0.28, 0, { parent: g }); block(1.3, 0.55, 1.2, '#ffffff', -0.15, 0.9, 0, { parent: g });
  for (const wx of [-0.75, 0.75]) for (const wz of [-0.66, 0.66]) put(new THREE.CylinderGeometry(0.32, 0.32, 0.3, 12).rotateX(Math.PI / 2), mat(INK), wx, 0.32, wz, { parent: g, outline: false });
}
function pad(x, z, n, active) {
  cyl(1.0, 1.05, 0.14, '#ffffff', x, 0, z, { cast: false, seg: 24, pop: true }); cyl(0.82, 0.86, 0.26, C.lime, x, 0, z, { cast: false, seg: 24 });
  cyl(0.5, 0.5, 0.3, CLIP.lime.hi, x, 0, z, { cast: false, seg: 20, outline: false });
  pin(String(n), x, 0.5, z, 'digit');
  if (active) { const a = put(new THREE.ConeGeometry(0.42, 0.75, 4), mat(C.banana), x, 2.3, z, { rx: Math.PI }); a.userData.bob = true; movers.push(a); pin('SPACE', x, 3.25, z, 'pill go'); }
}
function clipBridge(x0, x1, z, color, y = 0) {
  const len = x1 - x0, n = Math.round(len / 0.92);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; block(0.74, 0.16, 2.7, '#ffffff', x0 + t * len, y + 0.04 - Math.sin(t * Math.PI) * 0.22, z, { r: 0.06 }); }
  for (const s of [-1, 1]) {
    const zz = z + s * 1.55;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x0 - 1.6, y + 0.32, zz), new THREE.Vector3(x0 + 0.4, y + 0.3, zz), new THREE.Vector3((x0 + x1) / 2, y - 0.18, zz + s * 0.12), new THREE.Vector3(x1 - 0.4, y + 0.3, zz), new THREE.Vector3(x1 + 1.6, y + 0.32, zz)]);
    put(new THREE.TubeGeometry(curve, 28, 0.2, 8), mat(color), 0, 0, 0);
    for (const [ex, dir] of [[x0, -1], [x1, 1]]) {            // an alligator clip biting each board edge: vinyl boot + silver jaws
      put(new THREE.CylinderGeometry(0.44, 0.27, 1.9, 12).rotateZ(Math.PI / 2 * dir), mat(color), ex + dir * 1.25, y + 0.42, zz, { pop: true });
      block(0.8, 0.12, 0.42, SILVER, ex + dir * 2.45, y + 0.42, zz, { r: 0.04, rz: 0.22 * dir }); block(0.8, 0.12, 0.42, SILVER, ex + dir * 2.45, y + 0.22, zz, { r: 0.04, rz: -0.1 * dir });
    }
  }
}
function banana(x, z, ry) {
  const g = new THREE.Group(); g.position.set(x, 0.42, z); g.rotation.set(Math.PI / 2, 0, ry); world.add(g); foot(x, z, 2.6, 1.6);
  put(new THREE.TorusGeometry(1.25, 0.42, 8, 14, 1.9), mat(C.banana), 0, 0, 0, { parent: g });
  ball(0.2, '#5a3a1a', 1.25, 0, 0, { parent: g, outline: false }); ball(0.2, '#5a3a1a', 1.25 * Math.cos(1.9), 1.25 * Math.sin(1.9), 0, { parent: g, outline: false });
}
const movers = [];
function makePlayer() {
  const g = new THREE.Group(); g.scale.setScalar(1.25); scene.add(g);
  const add = (geo, color, x, y, z) => { const m = new THREE.Mesh(geo, mat(color)); m.position.set(x, y, z); m.castShadow = !LOW; g.add(m); return m; };
  add(new THREE.CapsuleGeometry(0.6, 0.95, 6, 14), '#ffffff', 0, 1.2, 0);
  add(new THREE.SphereGeometry(0.63, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), C.red, 0, 1.8, 0).scale.y = 0.75;
  add(new THREE.CylinderGeometry(0.64, 0.64, 0.14, 14), C.banana, 0, 1.76, 0);
  for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.13, 8, 6), INK, s * 0.24, 1.38, 0.54); add(new THREE.SphereGeometry(0.26, 8, 6), C.red, s * 0.3, 0.18, 0.1).scale.y = 0.6; }
  if (L.outline || POP) { const o = new THREE.Mesh(new THREE.CapsuleGeometry(0.69, 0.98, 6, 14), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })); o.position.y = 1.2; g.add(o); }
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.95, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: 0.55 })); blob.position.y = 0.19; g.add(blob);
  return g;
}
let _blob; function blobTex() { return _blob || (_blob = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, 'rgba(31,26,46,.75)'); r.addColorStop(0.6, 'rgba(31,26,46,.45)'); r.addColorStop(1, 'rgba(31,26,46,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); })); }

// ───────── the sample board: a slice of The Lot ─────────
const B0 = [-13, 11, -9, 8], B1 = [16.5, 34, -12.5, 4.5];
function drawLotGround(g) {
  const t = L.groundTrace, w = 0.2;
  [[[-13, -3.4], [-9, -3.4], [-8.2, -2.6], [-8.2, 0.2]], [[-1, 0.3], [0.6, 0.3], [1.4, -0.5], [5.4, -0.5]], [[11, 1], [10.4, 1], [10.4, 6.2], [9.8, 6.8], [6.4, 6.8]],
    [[-13, 6.6], [-9.3, 6.6]], [[-6, 8], [-6, 6.4], [-2, 6.4], [-1.4, 7], [3, 7]], [[-0.6, -9], [-0.6, -4.2], [0.2, -3.6], [4.4, -3.6]], [[5.6, -9], [5.6, -5.6]], [[10.6, -9], [10.6, -5.6]]]
    .forEach((p) => { trace(g, p, t, w); via(g, p[0][0], p[0][1], 0.34, t, L.ground); via(g, p[p.length - 1][0], p[p.length - 1][1], 0.34, t, L.ground); });
  g.strokeStyle = '#ffffff'; g.lineWidth = 0.14;                                    // parking stalls
  for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-12.6, -3.6 + i * 1.75); g.lineTo(-9.2, -3.6 + i * 1.75); g.stroke(); }
  g.fillStyle = L.groundTrace;                                                      // grass-patch underlay is drawn as geometry; a star stamp here
  star(g, 3.4, 0.6, 0.7);
}
function star(g, x, z, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, z + Math.sin(a) * rr); } g.closePath(); g.fill(); }
function drawRoadTraces(g) {
  const c = L.trace, w = 0.17;
  const T = [[[-13, 2.5], [-2, 2.5], [-1.3, 3.1], [4.6, 3.1], [5.3, 2.5], [6.9, 2.5], [6.9, -2.3], [7.5, -2.9], [11, -2.9]],
    [[-13, 4.7], [-8, 4.7], [-7.4, 4.1], [0, 4.1], [0.6, 4.7], [8.5, 4.7], [9.1, 4.1], [9.1, -3.6], [9.6, -4.1], [11, -4.1]],
    [[-10.5, 3.6], [-5.2, 3.6]], [[3.2, 3.95], [7.2, 3.95]], [[8, 1.6], [8, -1.6]]];
  T.forEach((p) => trace(g, p, c, w));
  for (const [x, z] of [[-10.5, 3.6], [-5.2, 3.6], [3.2, 3.95], [7.2, 3.95], [8, 1.6], [8, -1.6]]) via(g, x, z, 0.3, L.via, L.road);
  for (const [x, z] of [[-12.3, 2.5], [-12.3, 4.7], [10.4, -2.9], [10.4, -4.1]]) via(g, x, z, 0.24, c, L.road);
}
function buildBoard() {
  board(...B0, L.rim, { draw: drawLotGround });
  road(-13, 9.7, 1.9, 5.3); road(6.3, 9.7, -5.2, 5.3); road(6.3, 11, -5.2, -1.8);
  const tw = B0[1] - B0[0], td = B0[3] - B0[2];
  put(new THREE.PlaneGeometry(tw, td).rotateX(-Math.PI / 2), mat('#ffffff', { map: boardTex(B0[0], B0[2], tw, td, drawRoadTraces, true), transparent: true }), (B0[0] + B0[1]) / 2, 0.172, (B0[2] + B0[3]) / 2, { cast: false, outline: false }).userData.keep = true;

  // grass patches (low pads) so trees and props have a home
  for (const [x, z, w, d] of [[-3.2, 6.85, 11.5, 1.9], [10.35, 3.6, 1.1, 8.2], [4.9, -1.6, 2.3, 5.6]]) block(w, 0.12, d, L.grass, x, 0, z, { r: LOOK === 'a' ? 0 : 0.06, cast: false, outline: LOOK === 'c' });

  building(-6.5, -6.5, 10, 3.6, 4.0, { wall: '#ffffff', roof: C.green, trim: C.banana, portholes: 6, doorX: 0, door: C.red, sign: 'SPIN CITY', gable: 1.3 });
  building(2.5, -6.6, 4.6, 3.4, 5.4, { wall: C.orange, roof: '#ffffff', trim: C.red, windows: 2, awning: C.banana, doorX: 0, sign: 'BIKE FIX', gable: 1.5 });
  building(-11.0, 6.9, 2.6, 1.7, 1.9, { wall: C.banana, roof: C.red, trim: '#ffffff', windows: 1, doorX: 0.7, gable: 0.7 });
  foot(9.4, -7.2, 2.4, 2.4);                                                         // a water tank on legs: the tall silhouette
  cyl(1.15, 1.15, 3.4, C.green, 9.4, 1.4, -7.2); cyl(1.3, 1.3, 0.3, '#ffffff', 9.4, 4.7, -7.2); put(new THREE.ConeGeometry(1.3, 0.9, 18), mat(C.banana), 9.4, 5.45, -7.2);
  for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) cyl(0.14, 0.14, 1.5, SILVER, 9.4 + dx, 0, -7.2 + dz, { seg: 6, outline: false });

  truck(-4.6, -1.4);
  pad(-6.2, 0.85, 1, true); pad(-3.9, 0.85, 2); pad(-1.6, 0.85, 3);
  car(-10.9, -2.7, C.banana, 0); car(-10.9, -0.95, C.green, 0);
  // crates by the truck, a lamp, cones
  foot(0.3, -2.3, 2.2, 1.5); block(0.95, 0.95, 0.95, C.orange, -0.1, 0, -2.4); block(0.95, 0.95, 0.95, C.banana, 0.95, 0, -2.2); block(0.9, 0.9, 0.9, C.green, 0.4, 0.95, -2.35);
  cyl(0.1, 0.13, 3.4, C.gray, 5.0, 0.1, 0.4, { seg: 8 }); ball(0.42, C.banana, 5.0, 3.7, 0.4); foot(5.0, 0.4, 0.9, 0.9);
  for (const [x, z] of [[5.9, 0.9], [-12.2, 1.2], [-8.6, 1.2]]) { put(new THREE.ConeGeometry(0.4, 1.3, 12), mat(C.orange), x, 0.85, z); cyl(0.3, 0.36, 0.2, '#ffffff', x, 0.55, z, { seg: 12, outline: false, cast: false }); cyl(0.5, 0.5, 0.1, C.orange, x, 0.16, z, { seg: 12 }); }
  tree(-7.4, 6.95, 0.95); tree(-3.3, 7.0, 0.8); tree(4.9, -2.9, 1.0); tree(10.35, 0.9, 0.9);
  banana(1.4, 6.9, 0.5);
  { // a loose clip cable snaking from the banana off the front edge: "everything is a key"
    const cv = new THREE.CatmullRomCurve3([new THREE.Vector3(2.4, 0.5, 6.9), new THREE.Vector3(3.6, 0.3, 7.4), new THREE.Vector3(5.2, 0.28, 6.9), new THREE.Vector3(6.8, 0.28, 7.5), new THREE.Vector3(8.4, 0.28, 7.2), new THREE.Vector3(9.4, 0.2, 8.6), new THREE.Vector3(9.9, -1.0, 9.4)]);
    put(new THREE.TubeGeometry(cv, 40, 0.14, 7), mat(C.lime), 0, 0, 0); put(new THREE.CylinderGeometry(0.3, 0.18, 1.1, 10).rotateZ(Math.PI / 2), mat(C.lime), 2.6, 0.55, 6.85, { ry: -0.2 });
  }

  clipBridge(11, 16.5, -3.5, C.orange);
  pin('TO ANGLE PARK →', 13.75, 3.3, -3.5, 'pill');

  // the neighbor: a sliver of Angle Park (orange)
  const keep = { g: L.ground, t: L.groundTrace, r: L.rim };
  L.ground = LOOK === 'c' ? C.orange : '#ffe3c2'; L.groundTrace = LOOK === 'c' ? CLIP.orange.hi : '#ffc890';
  board(...B1, LOOK === 'c' ? C.banana : C.orange, { draw: (g) => { trace(g, [[20, -9], [20, -6.5], [24, -6.5]], L.groundTrace, 0.2); via(g, 24, -6.5, 0.34, L.groundTrace, L.ground); trace(g, [[19, 3], [19, 0.6], [26, 0.6]], L.groundTrace, 0.2); } });
  road(16.5, 34, -5.2, -1.8);
  block(3.6, 3.4, 3.2, '#ffffff', 21.5, 0, -8.6); block(4.1, 0.55, 3.7, C.orange, 21.5, 3.35, -8.6, { r: 0.2 }); foot(21.5, -8.6, 3.6, 3.2);
  { const s = new THREE.Shape(); s.moveTo(-1.6, 0); s.lineTo(0, 2.4); s.lineTo(1.6, 0); s.closePath(); const gg = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false }); put(gg, mat(C.banana), 19.3, 0.12, 1.2); foot(19.3, 1.4, 3.2, 0.8); }
  tree(18.4, -9.6, 0.9); tree(26, 1.5, 1.0);
  L.ground = keep.g; L.groundTrace = keep.t;
}

// ───────── backgrounds ─────────
function buildBackground() {
  if (LOOK === 'a') {            // a warm wooden desk with maker stuff lying around the boards
    const wood = canvasTex(512, 512, (g) => { g.fillStyle = '#f0c98f'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 4; i++) { g.fillStyle = ['#ecc286', '#f3cf99', '#e9bd7f', '#f1ca92'][i]; g.fillRect(0, i * 128, 512, 126); }
      g.strokeStyle = 'rgba(160,100,40,.22)'; g.lineWidth = 2; for (let i = 0; i < 46; i++) { const y = Math.random() * 512, x = Math.random() * 512; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 60, y + 4, x + 120, y - 4, x + 200, y + 2); g.stroke(); }
      g.fillStyle = 'rgba(120,70,30,.35)'; for (let i = 0; i < 4; i++) g.fillRect(0, i * 128 + 126, 512, 2); }, { repeat: [5, 5] });
    put(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), mat('#ffffff', { map: wood }), 0, -1.56, 0, { cast: false, outline: false }).userData.keep = true;
    // a pencil in front, a copper-tape roll, dough blobs
    const pg = new THREE.Group(); pg.position.set(-3, -1.2, 10.9); pg.rotation.y = 0.06; world.add(pg);
    put(new THREE.CylinderGeometry(0.36, 0.36, 12, 6).rotateZ(Math.PI / 2), mat(C.banana), 0, 0, 0, { parent: pg }); put(new THREE.ConeGeometry(0.36, 1.0, 6).rotateZ(-Math.PI / 2), mat('#f3d2a2'), 6.5, 0, 0, { parent: pg });
    put(new THREE.ConeGeometry(0.13, 0.36, 6).rotateZ(-Math.PI / 2), mat(INK), 6.84, 0, 0, { parent: pg }); put(new THREE.CylinderGeometry(0.37, 0.37, 0.5, 8).rotateZ(Math.PI / 2), mat(SILVER), -6.2, 0, 0, { parent: pg });
    put(new THREE.CylinderGeometry(0.36, 0.36, 0.8, 8).rotateZ(Math.PI / 2), mat('#ff8fb0'), -6.8, 0, 0, { parent: pg });
    put(new THREE.TorusGeometry(1.2, 0.5, 8, 20).rotateX(Math.PI / 2), mat('#c98a4b'), 13.6, -1.1, 8.3); ball(1.3, C.lime, -15.6, -1.2, -1.5, { sy: 0.55 }); ball(0.9, C.orange, -15.2, -1.25, 1.2, { sy: 0.5 });
  } else if (LOOK === 'b') {     // floating in a candy sky: clouds under and around the trays
    const cm = mat('#ffffff', { basic: true });
    for (const [x, y, z, s] of [[-17, -4, 2, 2.2], [-15.5, -5, -8, 1.7], [14, -5, 9.5, 2.4], [5, -6, 11.5, 1.6], [-7, -6, 11.5, 2.0], [13.5, -5, 0.5, 1.5], [0, -7, -13, 2.4], [22, -6, 8, 2.2], [-19, -6, 9, 1.8]])
      for (const [dx, dy, dz, r] of [[0, 0, 0, 1], [1.1, -0.15, 0.2, 0.78], [-1.05, -0.2, 0.1, 0.72], [0.3, 0.2, -0.8, 0.7], [2.0, -0.35, 0, 0.5]]) put(new THREE.SphereGeometry(r * s, 12, 8), cm, x + dx * s, y + dy * s, z + dz * s, { cast: false, outline: false });
  } else {                       // the lesson page as a tabletop: white paper with pale-pink circuit traces
    const paper = canvasTex(512, 512, (g) => { g.fillStyle = '#fff8f6'; g.fillRect(0, 0, 512, 512); const t = '#f9c9c9';
      const S = 512 / 16; g.scale(S, S);
      [[[0, 2], [5, 2], [6, 3], [6, 8]], [[16, 5], [11, 5], [10, 6], [10, 10], [9, 11], [3, 11]], [[2, 16], [2, 13.5]], [[13, 0], [13, 3]], [[8, 16], [8, 14], [13, 14], [14, 13], [16, 13]], [[0, 7], [3, 7]]]
        .forEach((p) => { trace(g, p, t, 0.22); via(g, p[p.length - 1][0], p[p.length - 1][1], 0.42, t, '#fff8f6'); });
      g.fillStyle = t; star(g, 13, 9, 0.8); via(g, 4, 5, 0.7, t, '#fff8f6'); }, { repeat: [5, 5] });
    put(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), mat('#ffffff', { map: paper }), 0, -1.7, 0, { cast: false, outline: false }).userData.keep = true;
  }
}

// ───────── finish: outlines (C), sticker bases (A), blob shadows (LOW), merge by material ─────────
function finish() {
  world.updateMatrixWorld(true);
  if (LOOK === 'a') for (const [x, z, w, d, round] of feet) { if (round) cyl(w / 2 + 0.28, w / 2 + 0.28, 0.07, '#ffffff', x, 0.125, z, { seg: 20, cast: false, outline: false }); else block(w + 0.5, 0.07, d + 0.5, '#ffffff', x, 0.005, z, { r: 0, cast: false, outline: false }); }
  if (LOW) {
    const gs = feet.map(([x, z, w, d]) => new THREE.PlaneGeometry(w + 1.6, d + 1.6).rotateX(-Math.PI / 2).translate(x + 0.45, 0.2, z - 0.15));
    const m = new THREE.Mesh(mergeGeometries(gs), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: 0.5 })); m.userData.keep = true; m.renderOrder = 2; scene.add(m);
  }
  world.updateMatrixWorld(true);
  const prep = (m, grow = 0) => {
    let g = m.geometry.clone();
    if (grow) { g.computeBoundingBox(); const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
      g.translate(-c.x, -c.y, -c.z); g.scale((s.x + 2 * grow) / Math.max(s.x, 0.01), (s.y + 2 * grow) / Math.max(s.y, 0.01), (s.z + 2 * grow) / Math.max(s.z, 0.01)); g.translate(c.x, c.y + grow + 0.012, c.z); }   // grown hull, lifted so its bottom cap draws a clean contact ring on the ground
    g.applyMatrix4(m.matrixWorld); if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    return g;
  };
  if (L.outline || POP) {
    const o = new THREE.Mesh(mergeGeometries((L.outline ? solid : popList).map((m) => prep(m, 0.085))), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
    o.userData.keep = true; scene.add(o);
  }
  const buckets = new Map(), keepers = [];
  world.traverse((m) => { if (!m.isMesh) return; if (m.userData.keep || m.userData.bob) { keepers.push(m); return; } const k = m.material.uuid + (m.userData.cast ? 'c' : 'n'); (buckets.get(k) || buckets.set(k, []).get(k)).push(m); });
  for (const list of buckets.values()) {
    const mm = new THREE.Mesh(mergeGeometries(list.map((m) => prep(m))), list[0].material);
    mm.castShadow = !LOW && list[0].userData.cast; mm.receiveShadow = !LOW; scene.add(mm);
  }
  for (const m of keepers) { m.updateMatrixWorld(true); const p = m.getWorldPosition(new THREE.Vector3()); scene.attach(m); m.position.copy(p); m.receiveShadow = !LOW && !m.userData.bob; m.castShadow = !LOW && !!m.userData.bob; }
  scene.remove(world);
}

// ───────── palette swatch view ─────────
const samples = [];
function buildSwatch() {
  const names = Object.keys(CLIP), paper = mat('#fff8f6', { basic: true });
  put(new THREE.PlaneGeometry(80, 60).rotateX(-Math.PI / 2), paper, 0, -0.01, 0, { cast: false, outline: false }).userData.keep = true;
  put(new THREE.PlaneGeometry(80, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.22 }), 0, 0, 0, { cast: false, outline: false }).userData.keep = true;
  names.forEach((n, i) => {
    const x = (i - 3) * 3.7, v = CLIP[n];
    const chip = (hex, cx, z, w = 3.0, d = 1.5) => { put(new THREE.BoxGeometry(w + 0.14, 0.04, d + 0.14), mat(INK, { basic: true }), cx, 0.02, z, { cast: false, outline: false }); return put(new THREE.BoxGeometry(w, 0.07, d), mat(hex, { basic: true }), cx, 0.035, z, { cast: false, outline: false }); };
    chip(PHOTO[n], x, -6.2); chip(v.base, x, -4.3);
    chip(v.hi, x - 1.02, -2.7, 0.9, 0.9); chip(v.base, x, -2.7, 0.9, 0.9); chip(v.shade, x + 1.02, -2.7, 0.9, 0.9); chip(v.deep, x, -1.85, 2.94, 0.34);
    block(2.6, 1.7, 2.0, v.base, x, 0, 1.2, { r: Math.max(L.r, 0.12) }); ball(0.95, v.base, x - 0.5, 0.95, 4.6);
    put(new THREE.CylinderGeometry(0.42, 0.24, 1.9, 12).rotateZ(Math.PI / 2), mat(v.base), x + 0.9, 0.42, 6.6, { ry: 0.5 }); block(0.7, 0.12, 0.36, SILVER, x - 0.25, 0.36, 7.25, { r: 0.04, ry: 0.5 });
    samples.push({ n, top: new THREE.Vector3(x, 1.7, 1.2), front: new THREE.Vector3(x, 0.85, 2.2), flat: new THREE.Vector3(x, 0.06, -4.3) });
    pin(`<b>${n.toUpperCase()}</b>${v.base}`, x, 0, -7.6, 'hex');
  });
  const lx = -3.5 * 3.7 + 0.3;
  for (const [t, z] of [['photo sample (washed out)', -6.2], ['vivid · flat hex', -4.3], ['hi · base · shade / deep', -2.5], [`lit in three.js (look ${LOOK.toUpperCase()})`, 1.6], ['ball', 4.6], ['clip boot', 6.8]]) { const e = pin(t, lx, 0, z, 'rowlab'); e.style.transform = 'translate(-100%,-50%)'; }
}

// ───────── build + camera + loop ─────────
const player = { x: 1.6, z: 3.6 };
let avatar = null;
if (VIEW === 'swatch') { buildSwatch(); finish(); }
else { buildBackground(); buildBoard(); finish(); avatar = makePlayer(); }

const camTarget = new THREE.Vector3();
function placeCamera(snap) {
  const c = VIEW === 'swatch' ? { fov: 24, pitch: 52, dist: 39 } : L.cam, p = THREE.MathUtils.degToRad(c.pitch);
  const want = VIEW === 'swatch' ? new THREE.Vector3(-1.5, 0, 0.9) : new THREE.Vector3(player.x, 0.6, player.z - 1.5);
  camTarget.lerp(want, snap ? 1 : 0.12);
  camera.fov = c.fov; camera.position.set(camTarget.x, camTarget.y + Math.sin(p) * c.dist, camTarget.z + Math.cos(p) * c.dist); camera.lookAt(camTarget);
  if (!LOW) { sun.target.position.copy(camTarget); sun.position.copy(camTarget).add(new THREE.Vector3(...L.sun[2]).multiplyScalar(2)); }
}
function resize() { const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize(); placeCamera(true);

const v3 = new THREE.Vector3();
function layoutPins() { const w = view.clientWidth, h = view.clientHeight; for (const p of pins) { v3.copy(p.p).project(camera); p.el.style.left = ((v3.x + 1) / 2 * w).toFixed(1) + 'px'; p.el.style.top = ((1 - v3.y) / 2 * h).toFixed(1) + 'px'; } }

const down = new Set();
addEventListener('keydown', (e) => { down.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', (e) => down.delete(e.code));
const cap = document.getElementById('cap');
let last = performance.now(), frames = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (avatar) {
    const dx = (down.has('ArrowRight') || down.has('KeyD') ? 1 : 0) - (down.has('ArrowLeft') || down.has('KeyA') ? 1 : 0), dz = (down.has('ArrowDown') || down.has('KeyS') ? 1 : 0) - (down.has('ArrowUp') || down.has('KeyW') ? 1 : 0);
    if (dx || dz) { const n = Math.hypot(dx, dz); player.x += dx / n * 7 * dt; player.z += dz / n * 7 * dt; avatar.rotation.y = Math.atan2(dx, dz); }
    avatar.position.set(player.x, 0.16 + (dx || dz ? Math.abs(Math.sin(now / 90)) * 0.18 : 0), player.z);
    placeCamera(false);
  }
  for (const m of movers) m.position.y = 2.3 + Math.sin(now / 260) * 0.18;
  renderer.render(scene, camera); layoutPins();
  if (++frames === 3) { cap.innerHTML = `STYLE LAB · <b>${L.name}${POP ? ' + INK POP' : ''}</b>${LOW ? ' · QUALITY LOW' : ''} · ${renderer.info.render.calls} draw calls · ${Math.round(renderer.info.render.triangles / 1000)}k tris`; window.__stats = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; }
  requestAnimationFrame(frame);
}
/** Lab helper: what color did the renderer really put on screen for each swatch (top face, front face, flat chip)? */
window.__sample = () => {
  renderer.render(scene, camera); const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(4), out = {};
  const read = (p) => { v3.copy(p).project(camera); gl.readPixels(Math.round((v3.x + 1) / 2 * W), Math.round((v3.y + 1) / 2 * H), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return '#' + [px[0], px[1], px[2]].map((n) => n.toString(16).padStart(2, '0')).join(''); };
  for (const s of samples) out[s.n] = { hex: CLIP[s.n].base, flat: read(s.flat), top: read(s.top), front: read(s.front) };
  return out;
};
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { requestAnimationFrame(frame); setTimeout(() => { window.__ready = true; }, 400); });
