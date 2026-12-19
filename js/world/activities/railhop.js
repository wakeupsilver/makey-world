// Angle Park's in-world activity: `rail-hop` (math-05, The Fraction Rail).
// Spec: docs/curriculum/games/rail-hop.md. Content: web/data/quests/math-05.json → play.config. Rules: railhop-core.js.
//
// The grind rail is a permanent prop of Angle Park (buildRailStation, baked into the tray's toy set: no extra draw
// calls), standing in the RAIL zone by the bowl. The activity adds the number posts, the cut rings, the lamps, the
// chalk hop arcs, the stall cones and Pip (a small toy skater) on it. Keys only:
//   UP = CUT (every unit into more equal parts; wraps round) · DOWN = CUT BACK (keyboard) · RIGHT = HOP · LEFT = BACK
//   CLICK = LAND (in a two-jump ride the first CLICK is a STALL) · on a choice card ← → move, CLICK chooses.
// Words are DOM (pills, Tally's card, equation chips, stacked fractions); the 3D shows the rail, rings, arcs, lamps.
//
// Set-local frame (the set stands at the station's anchor, facing 0): the rail runs along +X at y = RAIL_Y, the
// camera looks from +Z, 0 is on the left at x = -5. The short rail (posts 0, 1, 2) has 4 m units and runs on to
// 2½; the long rail (level 6, posts 0 and 4) has 2.5 m units. Both use the same 10 m of steel.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { registerActivity } from './registry.js';
import { toon, inkMat, canvasTex } from '../../engine/toybox.js';
import { CLIP, C, INK, SILVER } from '../../engine/clip-palette.js';
import { KEY_LABELS } from '../../../shared/keys.js';
import { portrait } from '../../../shared/cast.js';
import { a11y } from '../../game/a11y.js';
import { Q } from '../../engine/quality.js';
import * as R from './railhop-core.js';

export const RAIL_Y = 0.95;
const X0 = -5, LEN = 10, OVER = 0.7, LAMP_Y = 3.22;
const unitOf = (posts) => LEN / R.railEnd(posts);

// ---------------------------------------------------------------- the permanent station (baked into the tray)
/**
 * The grind rail in Angle Park's RAIL zone: a steel bar on two toy stands over an orange skate ledge, with a foam
 * pit in front. `T` is the tray's toySet (world coordinates), so it bakes into the tray's few draw calls.
 * Returns { anchor, facing } for the math-05 station.
 */
export function buildRailStation(T, k, x, z) {
  const { block, cyl, ball, put, foot } = T;
  const y = RAIL_Y;
  // the ledge under the rail (orange with a white lip), the stands at both ends
  T.tblock(LEN + OVER * 2 + 0.6, 0.22, 1.0, C.orange, x, 0, z - 0.1, { r: 0.1, top: 0.995, topZ: 0.9 });
  block(LEN + OVER * 2 + 0.4, 0.04, 0.16, '#ffffff', x, 0.22, z + 0.32, { r: 0 , cast: false });
  for (const dx of [X0 - OVER + 0.15, X0 + LEN + OVER - 0.15]) {
    // a turned stand: a flared white foot, a slim post, an orange collar, a banana ball on the rail's end
    T.lathe([[0.3, 0], [0.31, 0.06], [0.17, 0.14], [0.085, 0.26], [0.075, y - 0.42], [0.12, y - 0.36], [0.1, y - 0.24]], '#ffffff', x + dx, 0.22, z, { smooth: false });
    cyl(0.14, 0.14, 0.1, C.orange, x + dx, 0.22 + 0.12, z, { seg: 12 });
    ball(0.16, C.banana, x + dx, y, z, { seg: 12 });
  }
  put(new THREE.CylinderGeometry(0.075, 0.075, LEN + OVER * 2, 10).rotateZ(Math.PI / 2), toon(SILVER), x, y, z, { pop: true });
  // the foam pit in front (white rim, a heap of foam cubes in the clip colors)
  const pz = z + 1.75, pw = LEN + 0.8, pd = 1.5;
  for (const s of [-1, 1]) { block(pw + 0.22, 0.36, 0.22, '#ffffff', x, 0, pz + s * (pd / 2), { r: 0.1 }); block(0.22, 0.36, pd + 0.22, '#ffffff', x + s * (pw / 2), 0, pz, { r: 0.1 }); }   // a pillowy rim
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.17, 0.17, 0.42, C.orange, x + sx * (pw / 2), 0, pz + sz * (pd / 2), { seg: 12 });                                                  // orange corner pegs
  block(pw - 0.1, 0.06, pd - 0.1, CLIP.gray.base, x, 0, pz, { r: 0, cast: false });
  const cols = [C.red, C.banana, C.green, '#ffffff', C.orange, '#2ee6e6', '#ff8fb0'];
  for (let i = 0; i < 26; i++) {
    const fx = -pw / 2 + 0.4 + ((i * 0.417) % 1) * (pw - 0.8), fz = -pd / 2 + 0.3 + ((i * 0.619) % 1) * (pd - 0.6);
    block(0.3, 0.26, 0.3, cols[i % cols.length], x + fx, 0.05 + (i % 3) * 0.06, pz + fz, { r: 0.08, ry: (i * 0.7) % 1.5 });
  }
  foot(x, z + 0.8, LEN + 1.6, 3.2);
  k.terrain.wall(x - LEN / 2 - 1.2, x + LEN / 2 + 1.2, z - 0.7, z + 2.6, 1.0);
  return { anchor: new THREE.Vector3(x - (X0 + LEN / 2), 0, z), facing: 0 };
}

// ---------------------------------------------------------------- small helpers
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** "5/8 = 2/8 + 3/8" → stacked fractions (HTML). */
const fracify = (s) => esc(s).replace(/(\d+)\s*\/\s*(\d+)/g, '<span class="rh-fr"><span class="n">$1</span><span class="d">$2</span></span>');
const fr = (a, b) => `<span class="rh-fr"><span class="n">${a}</span><span class="d">${b}</span></span>`;
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Bake a little figure into one vertex-colored toon mesh (+ one ink hull for BackSide parts). */
function bake(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), vc = [], ink = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (o.material.side === THREE.BackSide) { ink.push(g); return; }
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = o.material.color;
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); vc.push(g);
  });
  const out = new THREE.Group();
  if (vc.length) { const m = new THREE.Mesh(mergeGeometries(vc), toon('#ffffff', { vc: true })); m.castShadow = true; out.add(m); }
  if (ink.length) out.add(new THREE.Mesh(mergeGeometries(ink), inkMat()));
  return out;
}
const MSH = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };

/** Pip, the skate kid: a chunky toy figure on an orange board, arms out for balance. Origin = under the board. */
function makePip() {
  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);                 // tilts and wobbles
  const parts = new THREE.Group();
  const deck = new THREE.BoxGeometry(0.92, 0.07, 0.3);
  parts.add(MSH(deck, toon(C.orange), 0, 0.12, 0));
  for (const s of [-1, 1]) {
    parts.add(MSH(new THREE.BoxGeometry(0.16, 0.05, 0.3), toon(C.orange), s * 0.5, 0.15, 0).rotateZ(s * 0.35));   // kicktails
    parts.add(MSH(new THREE.BoxGeometry(0.08, 0.05, 0.22), toon(SILVER), s * 0.3, 0.07, 0));
    for (const w of [-1, 1]) parts.add(MSH(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10).rotateX(Math.PI / 2), toon(C.banana), s * 0.3, 0.045, w * 0.12));
    // legs (standing sideways on the board, facing the camera), shoes, arms out
    parts.add(MSH(new THREE.CapsuleGeometry(0.075, 0.26, 4, 8), toon('#3a5bd9'), s * 0.15, 0.36, 0).rotateZ(s * -0.18));
    parts.add(MSH(new THREE.BoxGeometry(0.2, 0.09, 0.16), toon('#ffffff'), s * 0.2, 0.2, 0.02));
    parts.add(MSH(new THREE.CapsuleGeometry(0.055, 0.3, 4, 8), toon('#2ee6e6'), s * 0.33, 0.78, 0).rotateZ(s * 1.15));
    parts.add(MSH(new THREE.SphereGeometry(0.065, 8, 6), toon('#f2c69b'), s * 0.5, 0.86, 0));
    parts.add(MSH(new THREE.SphereGeometry(0.03, 6, 4), toon(INK, { basic: true }), s * 0.075, 1.07, 0.185));     // eyes
  }
  parts.add(MSH(new THREE.CapsuleGeometry(0.19, 0.2, 4, 12), toon('#2ee6e6'), 0, 0.7, 0));                          // tee
  parts.add(MSH(new THREE.BoxGeometry(0.12, 0.12, 0.02), toon(C.banana), 0, 0.72, 0.19));                           // a star badge
  parts.add(MSH(new THREE.SphereGeometry(0.21, 14, 10), toon('#f2c69b'), 0, 1.04, 0));                              // head
  parts.add(MSH(new THREE.TorusGeometry(0.06, 0.015, 4, 10, Math.PI).rotateZ(Math.PI), toon(INK), 0, 0.99, 0.19));   // smile
  const hull = MSH(new THREE.CapsuleGeometry(0.235, 0.6, 4, 12), inkMat(), 0, 0.82, 0); hull.scale.set(1, 1, 0.95); parts.add(hull);
  rig.add(bake(parts));
  const helmet = new THREE.Group();
  const hp = new THREE.Group();
  hp.add(MSH(new THREE.SphereGeometry(0.235, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(C.orange)));
  hp.add(MSH(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 14), toon('#ffffff'), 0, 0.02, 0));
  hp.add(MSH(new THREE.SphereGeometry(0.255, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), inkMat()));
  helmet.add(bake(hp)); helmet.position.set(0, 1.1, 0); rig.add(helmet);
  root.userData = { rig, helmet, helmetHome: helmet.position.clone() };
  return root;
}

// ---------------------------------------------------------------- styles (once)
const CSS = `
.rh-ui { position: fixed; inset: 0; z-index: 6; pointer-events: none; }
/* the "0" post number stands right over the YOUR TURN tag's corner of the panel: on the rail the tag hangs from the
   panel's bottom edge instead (same corner, same look), so the posts keep their place and neither covers the other */
body:has(.rh-ui) #act::before { top: auto; bottom: -16px; }
.rh-lab { position: absolute; left: 0; top: 0; will-change: transform; }
.rh-lab[hidden] { display: none; }
.rh-fr { display: inline-flex; flex-direction: column; align-items: center; line-height: .92; vertical-align: middle; margin: 0 2px; }
.rh-fr .n { border-bottom: .12em solid currentColor; padding: 0 .14em .04em; }
.rh-fr .d { padding-top: .04em; }
.rh-post { display: grid; place-items: center; width: 52px; height: 52px; font: 400 32px var(--shout); color: var(--ink); background: #fff; border: 4px solid var(--ink); border-radius: 50%; box-shadow: 3px 3px 0 var(--ink); }
.rh-post.pop { animation: rhPop .55s cubic-bezier(.3, 1.8, .5, 1); }
.rh-lamp { font: 400 22px var(--shout); color: #fff; background: #4a4458; border: 3px solid var(--ink); border-radius: 14px; padding: 5px 10px 3px; box-shadow: 3px 3px 0 var(--ink); transition: background .25s; }
.rh-lamp.lit { background: #ffd21a; color: var(--ink); box-shadow: 0 0 18px #ffe566, 3px 3px 0 var(--ink); }
.rh-lamp.blink { animation: rhBlink .32s 4; }
.rh-lamp.turn { animation: rhTurn 1.2s ease-in-out; }
.rh-lamp.wrong { animation: rhWrong 1.3s ease-in forwards; font-size: 34px; background: #fff; color: var(--red); }
.rh-count { font: 400 24px var(--shout); color: var(--ink); background: #fff; border: 3px solid var(--ink); border-radius: 999px; padding: 5px 14px 2px; box-shadow: 3px 3px 0 var(--ink); white-space: nowrap; }
.rh-count.whole { background: var(--lime); color: var(--lime-ink); }
.rh-count.pop { animation: rhPop .35s cubic-bezier(.3, 1.8, .5, 1); }
.rh-sign { font: 400 22px var(--shout); color: #fff; background: var(--red); border: 3px solid var(--ink); border-radius: 8px; padding: 4px 10px 2px; transform: rotate(-6deg); box-shadow: 3px 3px 0 var(--ink); }
.rh-pads { position: absolute; left: 50%; top: 112px; transform: translateX(-50%); display: flex; gap: 12px; }
.rh-pads[hidden] { display: none; }
.rh-pads .pm-pill { position: static; font-size: 22px; }
.rh-pads .pm-pill small { font: 700 17px var(--read); color: var(--ink); text-transform: none; letter-spacing: 0; background: #ffe14d; border: 2px solid var(--ink); border-radius: 8px; padding: 0 7px; margin-left: 2px; }
.rh-pads .pm-pill.press { background: var(--lime); color: var(--lime-ink); transform: translateY(2px); box-shadow: 1px 1px 0 var(--ink); }
.rh-pads .pm-pill.wob { animation: rhWob .45s; }
.rh-pads .pm-pill.scan { outline: 5px solid var(--red); outline-offset: 2px; }
.rh-pads .pm-pill.off { opacity: .35; }
.rh-side { position: absolute; right: 18px; top: 158px; width: min(380px, 34vw); display: flex; flex-direction: column; align-items: flex-end; gap: 12px; }
.rh-side.left { right: auto; left: 18px; align-items: flex-start; }
.rh-side.left .rh-chip { align-items: flex-start; }
.rh-tally { width: 100%; box-sizing: border-box; display: flex; gap: 10px; align-items: flex-start; background: var(--paper); border: 4px solid var(--ink); border-radius: 18px; box-shadow: var(--toy); padding: 10px 14px 10px 10px; }
.rh-tally[hidden] { display: none; }
.rh-tally .pic svg { display: block; width: 64px; height: 64px; border-radius: 12px; }
.rh-tally .t { font: 600 22px/1.3 var(--read); color: var(--ink); }
.rh-tally .t .rh-fr { font-weight: 700; }
.rh-tally.pop { animation: rhPop .35s cubic-bezier(.3, 1.6, .5, 1); }
.rh-chip { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
.rh-chip > span { font: 600 28px var(--read); color: var(--ink); background: #fff; border: 4px solid var(--ink); border-radius: 16px; padding: 6px 18px; box-shadow: 4px 4px 0 var(--ink); white-space: nowrap; }
.rh-chip > span.new { animation: rhPop .45s cubic-bezier(.3, 1.8, .5, 1); background: #f1ffe0; }
.rh-banner { position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%) rotate(-3deg); text-align: center; font: 400 54px var(--shout); color: #fff; background: #ff6a13; border: 5px solid var(--ink); border-radius: 22px; padding: 10px 30px 6px; box-shadow: var(--toy-lg); animation: rhBanner 1.8s ease-in-out forwards; }
.rh-banner small { display: block; font: 400 22px var(--label); letter-spacing: .08em; color: #ffe3c2; }
.rh-ui .pm-page.top { top: 112px; }
.rh-ui .pm-text .rh-fr, .rh-ui .pm-tile .rh-fr { font-weight: 700; }
.rh-ui .pm-tile { font-size: 24px; align-items: center; }
.rh-ui .pm-tile.x { opacity: .3; text-decoration: line-through; }
@keyframes rhPop { 0% { transform: scale(.4); } 100% { transform: none; } }
@keyframes rhBlink { 50% { background: #ffd21a; color: var(--ink); transform: scale(1.15); } }
@keyframes rhTurn { 0%, 100% { transform: none; } 30%, 70% { transform: rotateY(180deg) scale(1.1); } }
@keyframes rhWrong { 0% { transform: scale(1.4); } 40% { transform: scale(1.5) rotate(-8deg); } 100% { transform: translate(140px, 120px) rotate(40deg) scale(.8); opacity: 0; } }
@keyframes rhWob { 25% { transform: rotate(-8deg); } 75% { transform: rotate(8deg); } }
@keyframes rhBanner { 0% { transform: translate(-50%, -50%) rotate(-3deg) scale(.3); opacity: 0; } 15% { transform: translate(-50%, -50%) rotate(-3deg) scale(1.08); opacity: 1; } 25%, 80% { transform: translate(-50%, -50%) rotate(-3deg) scale(1); opacity: 1; } 100% { transform: translate(-50%, -50%) rotate(-3deg) scale(.9); opacity: 0; } }
body.calm .rh-ui * { animation: none !important; transition: none !important; }
@media (max-width: 900px) { .rh-side { top: auto; bottom: 230px; right: 10px; width: 46vw; } .rh-pads { top: 100px; gap: 6px; } .rh-pads .pm-pill { font-size: 16px; } }
`;
function styles() { if (document.getElementById('rh-style')) return; const s = document.createElement('style'); s.id = 'rh-style'; s.textContent = CSS; document.head.appendChild(s); }

const DEAD = Symbol('dead');
const PADS = [{ key: 'left', label: 'BACK', arrow: '◀' }, { key: 'up', label: 'CUT', arrow: '▲' }, { key: 'right', label: 'HOP', arrow: '▶' }, { key: 'click', label: 'LAND', arrow: '●' }];
const RIDE_KEYS = ['left', 'up', 'right', 'click'];

// ================================================================ the activity
registerActivity('rail-hop', {
  title: 'The Fraction Rail',
  start(a) {
    styles();
    const cfg = a.config || {}, fb = cfg.feedbackLines || {}, capt = cfg.captions || {}, H = cfg.hints || {};
    const names = cfg.names || R.DEFAULT_NAMES;
    const levels = cfg.levels || [];
    const qid = (a.quest && a.quest.id) || 'math-05';
    const store = a.save && a.save.store ? a.save.store(qid) : { get: (k, d) => d, set: () => false };
    const reduced = () => a.save.settings().motion === 'reduced';
    const cap = (k, ms = 1200) => a.caption(`[${capt[k] || k}]`, ms);
    const line = (k, vars, dflt = '') => a.line(fb[k] || dflt, vars).replace(/\b1 hops\b/g, '1 hop');
    const v3 = new THREE.Vector3(), v4 = new THREE.Vector3();

    // ---- state ----
    const st = {
      level: 0, item: 0, type: 'intro', mode: 'busy', posts: [0, 1, 2], U: 4, cuts: R.cutsFor(cfg, 1),
      rs: R.initState([1]), lamps: [], lit: 0, litTotal: 0, firstTry: 0, combosNoHint: 0, misses: 0, hintsItem: 0, idle: 0,
      card: null, lockCut: false, ride: null, startA: 0, ghostTo: 0, done: false, finale: false, fast: false, remix: null, saved: null,
      levelMiss: new Set(), levelWrong: new Set(), stars: 0,
    };
    let dead = false, waiter = null;
    const X = (v) => X0 + v * st.U;
    const S = (sec) => sec * (st.fast ? 0.12 : 1) * (a.timeScale || 1);
    const W = async (sec) => { await a.timeline.wait(S(sec)); if (dead) throw DEAD; };
    const tween = (dur, f) => new Promise((res) => { if (reduced() || dur <= 0) { f(1); res(); return; } a.timeline.tween(S(dur), f, { done: res }); }).then(() => { if (dead) throw DEAD; });
    const nextKey = (test) => new Promise((res) => { waiter = { test, res }; });

    // ---- 3D: posts, rings, arcs, lamps, halos, cones, light bands, Pip, Static, Tally ----
    const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false, ...o });
    const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; a.add(m); return m; };
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    // posts: an orange pole with a white ball, behind the rail
    const postGeo = mergeGeometries([new THREE.CylinderGeometry(0.09, 0.1, 1.75, 10).translate(0, 0.875, 0), new THREE.SphereGeometry(0.17, 12, 8).translate(0, 1.8, 0)]);
    const postMesh = inst(postGeo, toon('#ffffff'), 6); postMesh.castShadow = true;
    // cut rings round the rail (equal cuts glow banana; Static's paint is pink; pre-painted marks are ink)
    const LOWQ = Q.tier === 'low';
    const rings = inst(new THREE.TorusGeometry(0.2, 0.065, LOWQ ? 4 : 6, LOWQ ? 10 : 16).rotateY(Math.PI / 2), basic('#ffffff'), 96);
    // chalk hop arcs in front of the rail
    const arcs = inst(new THREE.TorusGeometry(0.5, 0.03, LOWQ ? 3 : 4, LOWQ ? 12 : 18, Math.PI), basic('#ffffff'), 64);
    // lamps: an L pole behind the rail, a bulb over the spot, a soft halo when lit
    const poleGeo = mergeGeometries([new THREE.CylinderGeometry(0.05, 0.06, 3.6, 6).translate(0, 1.8, -0.95), new THREE.BoxGeometry(0.08, 0.08, 1.0).translate(0, 3.58, -0.48), new THREE.ConeGeometry(0.2, 0.22, 10, 1, true).translate(0, 3.45, 0)]);
    const poles = inst(poleGeo, toon('#ffffff', { side: THREE.DoubleSide }), 8);
    const bulbs = inst(new THREE.SphereGeometry(0.19, 12, 8), basic('#ffffff'), 8);
    const haloTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,240,150,.95)'); r.addColorStop(0.4, 'rgba(255,214,60,.45)'); r.addColorStop(1, 'rgba(255,214,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    const halos = inst(new THREE.PlaneGeometry(1.6, 1.6), basic('#ffffff', { map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 8);
    const cones = inst(new THREE.ConeGeometry(0.13, 0.34, 10).translate(0, 0.17, 0), toon(C.orange), 6);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), basic('#ffe566', { transparent: true, opacity: 0.42, depthWrite: false })); band.visible = false; a.add(band);
    const flash = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), basic(CLIP.lime.hi, { transparent: true, opacity: 0.75, depthWrite: false })); flash.visible = false; a.add(flash);
    const pip = makePip(); a.add(pip);
    const { rig, helmet } = pip.userData;
    const static_ = a.spawnCast('static', [X0 + LEN + OVER - 0.15, RAIL_Y + 0.1, 0]); static_.scale.setScalar(0.55);
    const staticHome = static_.position.clone();
    const guide = a.world && a.world.guide;
    const tally = guide && guide.char ? guide.char : a.spawnCast('tally', [X0 - 1.6, 0, 0.9]);
    const castMap = { tally };
    const gesture = (who, g, s = 1.6) => { const c = who === 'tally' ? tally : static_; if (c && c.userData.gesture) c.userData.gesture(g, s); if (c && c.userData.say) c.userData.say(s); };

    // ---- DOM ----
    const ui = document.createElement('div'); ui.className = 'rh-ui';
    ui.innerHTML = `<div class="rh-pads">${PADS.map((p) => `<div class="pm-pill" data-k="${p.key}"><span class="cap">${esc(KEY_LABELS[p.key] || p.key)}</span>${p.label}${p.key === 'up' ? ' <small class="rh-cutname">no cut</small>' : ''}</div>`).join('')}</div>
      <div class="rh-labs"></div>
      <div class="rh-side"><div class="rh-tally" hidden><div class="pic">${(() => { try { return portrait('tally', 'happy', { size: 64, bg: true }); } catch { return ''; } })()}</div><div class="t"></div></div>
      <div class="rh-chip"></div></div>
      <div class="pm-page top" hidden><div class="pm-tag"></div><div class="pm-text"></div><div class="pm-tiles"></div><div class="pm-fb" hidden></div></div>`;
    document.body.appendChild(ui); document.body.classList.add('pm-on');
    const $ = (s) => ui.querySelector(s);
    const padsEl = $('.rh-pads'), labsEl = $('.rh-labs'), tallyEl = $('.rh-tally'), tallyTxt = $('.rh-tally .t'), chipEl = $('.rh-chip'), sideEl = $('.rh-side');
    const cardEl = $('.pm-page'), cardTag = $('.pm-tag'), cardText = $('.pm-text'), cardTiles = $('.pm-tiles'), cardFb = $('.pm-fb');
    const padEl = Object.fromEntries([...padsEl.children].map((el) => [el.dataset.k, el]));
    const cutName = $('.rh-cutname');
    const pressPad = (k) => { const el = padEl[k === 'space' ? 'click' : k === 'down' ? 'up' : k]; if (!el) return; el.classList.add('press'); a.timeline.after(0.15, () => el.classList.remove('press')); };
    const wobble = (k) => { const el = padEl[k === 'down' ? 'up' : k]; if (!el) return; el.classList.remove('wob'); void el.offsetWidth; el.classList.add('wob'); };

    // projected labels: { el, at: () => Vector3 (set-local), when }
    const labs = [];
    const lab = (cls, html, at, when = () => true) => { const el = document.createElement('div'); el.className = 'rh-lab'; const inner = document.createElement('div'); inner.className = cls; inner.innerHTML = html; el.appendChild(inner); labsEl.appendChild(el); const L = { el, inner, at, when }; labs.push(L); return L; };
    const unlab = (L) => { const i = labs.indexOf(L); if (i >= 0) labs.splice(i, 1); L.el.remove(); };
    const countLab = lab('rh-count', '', () => v4.set(pip.position.x, pip.position.y + 1.62, pip.position.z), () => st.countOn);
    const signLab = lab('rh-sign', 'THE END', () => v4.copy(static_.position).add(new THREE.Vector3(0, 1.05, 0)), () => st.sign);

    let tallyTimer = null;
    const say = (html, ms = 0) => {
      tallyTxt.innerHTML = html; tallyEl.hidden = false; tallyEl.classList.remove('pop'); void tallyEl.offsetWidth; tallyEl.classList.add('pop');
      gesture('tally', 'point', 1.2);
      if (tallyTimer) { tallyTimer(); tallyTimer = null; }
      if (ms) tallyTimer = a.timeline.after(ms / 1000 * (a.timeScale || 1), () => { tallyEl.hidden = true; tallyTimer = null; });
      if (a.save.settings().readAloud) a.sfx.say(tallyTxt.textContent);
    };
    let countTimer = null;
    const count = (text, whole = false) => {
      countLab.inner.textContent = text; countLab.inner.className = `rh-count${whole ? ' whole' : ''}`; void countLab.inner.offsetWidth; countLab.inner.classList.add('pop');
      st.countOn = true; if (countTimer) countTimer(); countTimer = a.timeline.after(1.6 * (a.timeScale || 1), () => { st.countOn = false; countTimer = null; });
      if (a.save.settings().readAloud) a.sfx.say(text);
    };
    const chip = (html, add = false) => { if (!add) chipEl.innerHTML = ''; chipEl.querySelectorAll(':scope > span').forEach((s) => s.classList.remove('new')); if (html) chipEl.insertAdjacentHTML('beforeend', `<span class="new">${html}</span>`); };
    const banner = (title, kicker) => { const b = document.createElement('div'); b.className = 'rh-banner'; b.innerHTML = `<small>${esc(kicker)}</small>${esc(title)}`; ui.appendChild(b); a.timeline.after(1.9, () => b.remove()); };
    const instruct = (text) => a.instruct(text, RIDE_KEYS);

    // ---- drawing the rail ----
    const postLabs = [];
    function setRail(posts, { pop = false, shown = posts } = {}) {
      st.posts = posts; st.U = unitOf(posts);
      postLabs.splice(0).forEach(unlab);
      posts.forEach((p, i) => {
        dummy.position.set(X(p), 0.22, -0.32); dummy.scale.set(1, shown.includes(p) ? 1 : 0.001, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        postMesh.setMatrixAt(i, dummy.matrix); postMesh.setColorAt(i, col.set(p === 0 ? '#ffffff' : C.orange));
        postLabs.push(lab(`rh-post${pop ? ' pop' : ''}`, String(p), () => v4.set(X(p), 0.05, 0.62), () => st.postVis[p] !== false));
      });
      st.postVis = Object.fromEntries(posts.map((p) => [p, shown.includes(p)]));
      postMesh.count = posts.length; postMesh.instanceMatrix.needsUpdate = true; if (postMesh.instanceColor) postMesh.instanceColor.needsUpdate = true;
      drawRings(); drawArcs(); drawLamps(); placePip(true);
    }
    function showPost(p, on = true) {
      const i = st.posts.indexOf(p); if (i < 0) return;
      st.postVis[p] = on;
      dummy.position.set(X(p), 0.22, -0.32); dummy.scale.set(1, on ? 1 : 0.001, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); postMesh.setMatrixAt(i, dummy.matrix); postMesh.instanceMatrix.needsUpdate = true;
    }
    // rings: the cut (every unit), pre-painted marks (st.premarks per unit, ink), Static's paint (st.staticMarks in 0…1, pink)
    const ringPop = [];   // [index, born]
    function drawRings(popIn = false) {
      const end = R.railEnd(st.posts); let n = 0;
      const put = (v, c, s = 1, pop = false) => { if (n >= 96) return; dummy.position.set(X(v), RAIL_Y, 0); dummy.scale.setScalar(pop && popIn && !reduced() ? 0.001 : s); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); rings.setMatrixAt(n, dummy.matrix); rings.setColorAt(n, col.set(c)); if (pop && popIn && !reduced()) ringPop.push([n, a.timeline.t + ringPop.length * 0.014]); n++; };
      const d = st.rs.d;
      ringPop.length = 0;
      if (d > 1) for (let k = 1; k * (1 / d) < end - 1e-6; k++) if (k % d) put(k / d, '#ffa400', 1, true);
      if (st.premarks) for (let u = 0; u < Math.ceil(end); u++) for (let k = 1; k <= st.premarks; k++) { const v = u + k / (st.premarks + 1); if (v < end) put(v, '#3f444b', 0.92); }
      if (st.staticMarks) for (const v of st.staticMarks) put(v, '#ff4fb8', 1.15);
      for (const p of st.posts) if (st.postVis[p] !== false) put(p, '#ffffff', 1.25);
      rings.count = n; rings.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    }
    // arcs: one per hop from 0 (cyan for the start hops of a join, pink ghosts for hops taken back, lime for the model)
    function drawArcs() {
      const d = st.rs.d, h = 1 / d * st.U; let n = 0;
      const put = (k, c) => { if (n >= 64) return; dummy.position.set(X((k + 0.5) / d), RAIL_Y + 0.1, 0.34); dummy.rotation.set(0, 0, 0); dummy.scale.set(h, Math.min(1.1, 0.35 + h * 0.3), 1); dummy.updateMatrix(); arcs.setMatrixAt(n, dummy.matrix); arcs.setColorAt(n, col.set(c)); n++; };
      if (st.model) { for (let k = 0; k < st.model.n; k++) { const hm = 1 / st.model.d * st.U; dummy.position.set(X((k + 0.5) / st.model.d), RAIL_Y + 0.1, 0.34); dummy.rotation.set(0, 0, 0); dummy.scale.set(hm, Math.min(1.1, 0.35 + hm * 0.3), 1); dummy.updateMatrix(); arcs.setMatrixAt(n, dummy.matrix); arcs.setColorAt(n, col.set(k < (st.model.lit ?? st.model.n) ? CLIP.lime.base : '#cfd3da')); n++; } }
      else {
        for (let k = 0; k < st.rs.pos; k++) put(k, k < st.startA ? '#2ee6e6' : '#ffffff');
        for (let k = st.rs.pos; k < st.ghostTo; k++) put(k, '#ff8fb0');
      }
      arcs.count = n; arcs.instanceMatrix.needsUpdate = true; if (arcs.instanceColor) arcs.instanceColor.needsUpdate = true;
    }
    function drawLamps() {
      const ls = st.lamps; poles.count = bulbs.count = halos.count = ls.length;
      ls.forEach((l, i) => {
        const x = X(R.value(l)); dummy.rotation.set(0, l.turn || 0, 0); dummy.scale.setScalar(1);
        dummy.position.set(x, 0, 0); dummy.updateMatrix(); poles.setMatrixAt(i, dummy.matrix); poles.setColorAt(i, col.set(l.lit ? C.orange : CLIP.gray.base));
        dummy.rotation.set(0, 0, 0); dummy.position.set(x, LAMP_Y, 0); dummy.updateMatrix(); bulbs.setMatrixAt(i, dummy.matrix); bulbs.setColorAt(i, col.set(l.lit ? '#fff3a0' : l.blink ? '#ffd21a' : '#4a4458'));
        dummy.position.set(x, LAMP_Y, 0.05); dummy.scale.setScalar(l.lit ? 1 + Math.sin(a.timeline.t * 3 + i) * 0.08 : 0.001); dummy.updateMatrix(); halos.setMatrixAt(i, dummy.matrix);
        if (l.L) l.L.inner.className = `rh-lamp${l.lit ? ' lit' : ''}${l.L.extra ? ' ' + l.L.extra : ''}`;
      });
      for (const m of [poles, bulbs, halos]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
    function setLamps(list, { hide = false } = {}) {
      for (const l of st.lamps) if (l.L) unlab(l.L);
      st.lamps = list.map((f) => ({ a: f.a, b: f.b, lit: !!f.lit, hide: f.hide ?? hide, firstTry: true }));
      for (const l of st.lamps) { l.L = lab('rh-lamp', l.hide && !l.lit ? '?' : fr(l.a, l.b), () => v4.set(X(R.value(l)), LAMP_Y + 0.68, 0)); }
      st.lit = st.lamps.filter((l) => l.lit).length;
      drawLamps();
    }
    const lampLabel = (l, html) => { l.L.inner.innerHTML = html; };
    function lightLamp(l, { quiet = false } = {}) {
      l.lit = true; lampLabel(l, fr(l.a, l.b)); st.lit++; st.litTotal++;
      drawLamps();
      if (quiet) return;
      cap('lamp', 1200); a.sfx.sweep(260, 900, 0.35, 'sine', 0.13); a.sfx.chord([72, 76, 79], 0.5, 'triangle', 0.12, 0.12);
      a.fx.burst(a.set.localToWorld(v3.set(X(R.value(l)), LAMP_Y, 0)), { n: 36, speed: 4, colors: ['#fff3a0', '#ffd21a', '#ffffff', '#ff6a13'], size: 0.12, up: 3 });
    }

    // ---- Pip ----
    const pipT = { x: X(0), y: RAIL_Y + 0.07, bounce: 0, off: false, wob: 0, spin: 0, shrug: 0 };
    function placePip(snap = false) { pipT.x = X(st.rs.pos / st.rs.d); if (snap || reduced()) { pip.position.set(pipT.x, RAIL_Y + 0.07, 0); } }
    const pipWorld = () => a.set.localToWorld(v3.set(pip.position.x, pip.position.y + 0.1, 0.1));

    // ---- camera: a low side view; it trucks with Pip on HOP and pulls back to the whole rail on LAND ----
    const cam = { mode: 'whole', pos: new THREE.Vector3(), look: new THREE.Vector3(), cur: new THREE.Vector3(), curLook: new THREE.Vector3(), init: false };
    const WHOLE = { pos: [-0.3, 7.0, 16.8], look: [-0.3, 1.4, 0] };
    function camTarget() {
      if (cam.mode === 'follow' && !reduced()) { const cx = THREE.MathUtils.clamp(pip.position.x * 0.35, -1.6, 1.2); cam.pos.set(cx, 6.8, 16.0); cam.look.set(cx, 1.4, 0); }
      // on a card the view steps back and tips up so the lamp tags sit just under the card (top 112 px, about 207 px tall
      // for NAME THE LAMP) while the post numbers stay where they were: the tag a question asks about is never under it
      else if (cam.mode === 'card') { cam.pos.set(-0.3, 6.6, 20.6); cam.look.set(-0.3, 3.0, 0); }
      else { cam.pos.set(...WHOLE.pos); cam.look.set(...WHOLE.look); }
    }

    // ---- Tally's card never covers a lamp: it sits top right and moves to the top left when that hides less. A lamp is
    // its tag, bulb and pole down to the rail; the lamp Pip is heading for counts most, then unlit lamps, then lit ones.
    const lampBoxes = (w, h) => {
      const v = st.rs.pos / st.rs.d, un = st.lamps.filter((l) => !l.lit);
      const aim = un.reduce((b, l) => (!b || Math.abs(R.value(l) - v) < Math.abs(R.value(b) - v) ? l : b), null);
      return st.lamps.map((l) => {
        const x = X(R.value(l)); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const [px, py, pz] of [[x, LAMP_Y + 0.68, 0], [x, 3.6, -0.95], [x, RAIL_Y, -0.95]]) {
          a.set.localToWorld(v3.set(px, py, pz)); v3.project(a.camera);
          const sx = (v3.x * 0.5 + 0.5) * w, sy = (-v3.y * 0.5 + 0.5) * h;
          x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
        }
        // the tag (up to about 60 x 70 px) is centred on its point; plus a small margin
        return { box: [x0 - 38, y0 - 42, x1 + 38, y1], weight: l === aim ? 100 : l.lit ? 1 : 10 };
      });
    };
    function sideClear(w, h) {
      if (!st.lamps.length || sideEl.style.visibility === 'hidden') return;
      const r = sideEl.getBoundingClientRect(); if (r.height < 4) return;
      const left = sideEl.classList.contains('left'), boxes = lampBoxes(w, h);
      const cost = (s) => boxes.reduce((n, { box: b, weight }) => n + (b[0] < s[2] && b[2] > s[0] && b[1] < s[3] && b[3] > s[1] ? weight : 0), 0);
      const here = cost([r.left, r.top, r.right, r.bottom]), there = cost([w - r.right, r.top, w - r.left, r.bottom]);
      if (left ? there <= here : there < here) sideEl.classList.toggle('left', !left); // the right is home: it wins ties
    }

    // ---- per frame: Pip, lamps, Static, labels, camera ----
    a.onUpdate((dt, t) => {
      if (dead) return;
      // Pip rides toward its spot; hops bounce; idle rocks on the board and taps a toe
      const k = reduced() ? 1 : Math.min(1, dt * 12);
      if (!pipT.off) {
        pip.position.x += (pipT.x - pip.position.x) * k;
        pipT.bounce = Math.max(0, pipT.bounce - dt * 4.5);
        pip.position.y = RAIL_Y + 0.07 + Math.sin(pipT.bounce * Math.PI) * 0.32;
        pip.position.z += (0 - pip.position.z) * k;
      }
      const moving = Math.abs(pipT.x - pip.position.x) > 0.02;
      pipT.wob = Math.max(0, pipT.wob - dt); pipT.shrug = Math.max(0, pipT.shrug - dt);
      rig.rotation.z = (moving ? -Math.sign(pipT.x - pip.position.x) * 0.12 : Math.sin(t * 1.6) * 0.04) + Math.sin(pipT.wob * 30) * pipT.wob * 0.5;
      rig.rotation.y = pipT.spin;
      rig.position.y = pipT.shrug > 0 ? Math.abs(Math.sin(pipT.shrug * 12)) * 0.08 : 0;
      if (pipT.spin) pipT.spin = Math.max(0, pipT.spin - dt * 9);
      // lamps hum (lit halos pulse); Static crackles where it sits
      if (st.lamps.some((l) => l.lit)) drawLamps();
      // labels follow the 3D
      const w = innerWidth, h = innerHeight;
      for (const L of labs) {
        let show = L.when();
        if (show) { a.set.localToWorld(v3.copy(L.at())); v3.project(a.camera); show = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1; }
        if (show) L.el.style.transform = `translate(${((v3.x * 0.5 + 0.5) * w) | 0}px, ${((-v3.y * 0.5 + 0.5) * h) | 0}px) translate(-50%, -50%)`;
        L.el.hidden = !show;
      }
      sideClear(w, h);
      // ring pop-in after a CUT
      if (ringPop.length) {
        for (let i = ringPop.length - 1; i >= 0; i--) {
          const [n, born] = ringPop[i], age = (a.timeline.t - born) / 0.18;
          rings.getMatrixAt(n, dummy.matrix); dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
          const s = age <= 0 ? 0.001 : age >= 1 ? 1 : 0.3 + Math.sin(age * Math.PI * 0.5) * 0.9;
          dummy.scale.setScalar(Math.max(0.001, s)); dummy.updateMatrix(); rings.setMatrixAt(n, dummy.matrix);
          if (age >= 1) ringPop.splice(i, 1);
        }
        rings.instanceMatrix.needsUpdate = true;
      }
      // camera
      camTarget();
      if (!cam.init) { cam.cur.copy(a.camera.position); a.set.worldToLocal(cam.cur); a.camera.getWorldDirection(v3); cam.curLook.copy(a.camera.position).addScaledVector(v3, 12); a.set.worldToLocal(cam.curLook); cam.init = true; }
      const ck = reduced() ? 1 : Math.min(1, dt * (cam.mode === 'follow' ? 3 : 2.2));
      cam.cur.lerp(cam.pos, ck); cam.curLook.lerp(cam.look, ck);
      a.camera.position.copy(a.set.localToWorld(v3.copy(cam.cur)));
      a.camera.lookAt(a.set.localToWorld(v4.copy(cam.curLook)));
      // idle (rung 1 of the hint ladder after 20 s with nothing pressed on the rail)
      if (st.mode === 'ride' || st.mode === 'card') { st.idle += dt; if (st.idle > 20 && !st.idleHinted) { st.idleHinted = true; rung1(); } }
    });

    // ---- the rail's verbs ----
    const end = () => R.railEnd(st.posts);
    function doCut(dir) {
      if (st.lockCut) { a.sfx.note(48, 0.15, 'square', 0.06); wobble('up'); say(esc(st.lockCut)); return; }
      st.rs = R.cut(st.rs, dir, st.cuts);
      if (st.rs.ci === st.lastCi && dir) { st.rs = { ...R.initState(st.cuts, dir > 0 ? 0 : st.cuts.length - 1) }; }   // wrap round: past eighths, back to no cut
      st.lastCi = st.rs.ci;
      st.ghostTo = 0; st.startA = 0; st.model = null; drawArcs(); drawRings(true); placePip(); drawCones();
      const d = st.rs.d;
      cutName.textContent = d === 1 ? 'no cut' : R.unitName(d, true, names);
      const nr = Math.min(10, d - 1);
      for (let i = 0; i < nr; i++) a.sfx.note(88 + (i % 3) * 2, 0.05, 'sine', 0.05, i * 0.03);
      if (d > 1) cap('cut', 900);
      a.sfx.sweep(700, 300, 0.12, 'triangle', 0.05);
      say(d === 1 ? 'No cuts. One hop is a whole unit.' : fracify(a.line(fb.cut || 'Every unit is cut into {d} equal parts. One hop is 1/{d}.', { d })), 2600);
      st.idle = 0;
    }
    function doHop(dir) {
      const s = st.rs, d = s.d;
      if (dir < 0 && s.pos === 0) { a.sfx.drum('kick', 0.5); a.caption('[bonk: post 0]', 700); pipT.wob = 0.3; return; }
      if (dir > 0 && (s.pos + 1) / d > end() + 1e-9) { a.sfx.drum('kick', 0.5); a.caption('[bonk: the end of the rail]', 900); pipT.wob = 0.3; return; }
      st.rs = dir > 0 ? R.hop(s) : R.back(s);
      if (dir < 0 && st.rs.stall.length) st.rs.stall = st.rs.stall.filter((x) => x < st.rs.pos);
      const n = st.rs.pos;
      pipT.bounce = 1; placePip(); drawArcs(); drawCones();
      cam.mode = 'follow';
      // tk: the pitch climbs with each part and starts again at every post (a unit sounds like one rising run)
      const kk = n % d;
      if (kk === 0 && n > 0) { a.sfx.note(84, 0.18, 'sine', 0.12); cap('post', 700); }
      else a.sfx.note(62 + Math.round(12 * (kk / d)), 0.07, 'square', 0.07);
      a.sfx.noise(0.08, { filter: 5200, gain: 0.03 });
      cap(dir > 0 ? 'hop' : 'back', 600);
      if (!reduced()) a.fx.burst(pipWorld(), { n: 6, speed: 2, colors: ['#ffbf00', '#fff3e0'], size: 0.05, life: 0.4, up: 1 });
      // Tally counts out loud with the unit name
      const word = n === 0 ? 'zero' : d === 1 ? `${R.numWord(n)}` : R.nameOf(n, d, names);
      if (n > 0 && n % d === 0) count(`${cap1(word)}. That's ${n / d}!`, true); else count(cap1(word));
      // a two-jump ride with stalls at the posts (the 2 1/8 lamp)
      if (st.ride && st.ride.postStall && dir > 0 && n % d === 0 && n > 0 && !st.rs.stall.includes(n)) stall(true);
      if (st.ride && st.ride.forced && dir > 0 && n === st.ride.forced && !st.rs.stall.length) stall(true);
      if (!st.firstKey) { st.firstKey = true; a.cue('afterFirstKey', castMap); }
      st.idle = 0;
    }
    function drawCones() {
      const list = st.rs.stall || []; cones.count = list.length;
      list.forEach((p, i) => { dummy.position.set(X(p / st.rs.d), RAIL_Y + 0.07, 0.2); dummy.scale.setScalar(1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); cones.setMatrixAt(i, dummy.matrix); });
      cones.instanceMatrix.needsUpdate = true;
    }
    function stall(auto = false) {
      if (st.rs.pos === 0) { say('Hop first! Then stall.', 1800); a.sfx.note(48, 0.15, 'square', 0.06); return; }
      st.rs = { ...st.rs, stall: [...st.rs.stall, st.rs.pos] }; drawCones();
      cap('stall', 900); a.sfx.sweep(900, 300, 0.2, 'sawtooth', 0.05); pipT.wob = 0.35;
      const jumps = R.combo(st.rs.stall, st.rs.pos);
      say(fracify(line('stall', { a: jumps[jumps.length - 1], d: st.rs.d }, 'Stall! First jump: {a}/{d}.')), 2200);
      if (!auto) st.idle = 0;
    }

    // ---- input ----
    const off = a.keys.on((name, type) => {
      if (dead || type !== 'down') return;
      if (['left', 'right', 'up', 'down', 'click', 'space'].includes(name)) pressPad(name);
      st.idle = 0;
      if (st.scan && (name === 'space' || name === 'click') && (st.mode === 'ride' || st.mode === 'toy')) { const k = st.scanKeys[st.scanI]; if (k) { route(k, true); return; } }
      route(name);
    });
    function route(name, fromScan = false) {
      const land = name === 'click' || name === 'space';
      if (st.mode === 'ride') {
        if (name === 'up' || name === 'down') doCut(name === 'up' ? 1 : -1);
        else if (name === 'right') doHop(1);
        else if (name === 'left') doHop(-1);
        else if (land) {
          if (st.ride && st.ride.manualStall && !st.rs.stall.length && st.rs.pos > 0 && !st.ride.postStall) { stall(); return; }
          if (st.rs.pos === 0 && st.remix !== 'set') { say('Hop first! Then LAND.', 1600); a.sfx.note(48, 0.12, 'square', 0.05); return; }
          resolve('land');
        }
        return;
      }
      if (st.mode === 'card') {
        const c = st.card; if (!c) return;
        if (name === 'left' || name === 'right') { const dir = name === 'right' ? 1 : -1; let i = c.sel; for (let t = 0; t < c.list.length; t++) { i = (i + dir + c.list.length) % c.list.length; if (!c.crossed.has(i)) break; } c.sel = i; a.sfx.tick(); drawCard(); }
        else if (land) { if (c.crossed.has(c.sel)) { a.sfx.note(48, 0.15, 'square', 0.06); return; } resolve(c.sel); }
        return;
      }
      if (st.mode === 'after') { if (a.timeline.t - st.afterAt > 0.6) resolve('skip'); return; }
      if (st.mode === 'toy') {
        if (name === 'up' || name === 'down') doCut(name === 'up' ? 1 : -1);
        else if (name === 'right') doHop(1);
        else if (name === 'left') doHop(-1);
        else if (land) { landAnim(); cap('land', 700); count(st.rs.pos ? `Pip landed on ${st.rs.pos}/${st.rs.d}` : 'Pip landed on 0'); }
        st.toyLast = a.timeline.t;
      }
    }
    const resolve = (v) => { if (waiter && waiter.test(v)) { const w = waiter; waiter = null; w.res(v); } };
    const waitLand = () => { st.mode = 'ride'; st.idle = 0; st.idleHinted = false; return nextKey((v) => v === 'land').then(() => { st.mode = 'busy'; if (dead) throw DEAD; return { ...st.rs }; }); };

    // one-switch: the pills light one at a time; SPACE / CLICK does the lit one
    let scanOff = null;
    if (a11y.get('oneSwitch')) {
      st.scan = true; st.scanKeys = ['up', 'right', 'left', 'click']; st.scanI = 0;
      const step = { slow: 2.2, medium: 1.5, fast: 1.0 }[a11y.get('oneSwitch')] || 1.5;
      scanOff = a.timeline.every(step, () => {
        if (dead) return;
        if (st.mode === 'card' && st.card) { route('right'); return; }   // on a card the reading light walks the choices; SPACE picks
        st.scanI = (st.scanI + 1) % st.scanKeys.length;
        for (const [k, el] of Object.entries(padEl)) el.classList.toggle('scan', st.mode !== 'card' && k === st.scanKeys[st.scanI]);
      });
    }

    // ---- choice cards (← → move the reading light, CLICK chooses) ----
    function drawCard() {
      const c = st.card; if (!c) return;
      cardTiles.innerHTML = c.list.map((t, i) => `<div class="pm-tile${i === c.sel ? ' on' : ''}${c.crossed.has(i) ? ' x' : ''}"><b>${'ABC'[i] || i + 1}</b><span>${fracify(t)}</span></div>`).join('');
    }
    async function card(tag, ask, list, { answer = null, scored = true, onWrong = null } = {}) {
      st.card = { tag, ask, list, sel: 0, crossed: new Set(), answer, scored, wrongs: 0 };
      cardEl.hidden = false; cardTag.textContent = tag; cardText.innerHTML = fracify(ask); cardFb.hidden = true; drawCard();
      padsEl.hidden = true; tallyEl.hidden = true; sideEl.style.visibility = 'hidden'; cam.mode = 'card';
      a.instruct('← → move the light. CLICK chooses.', ['left', 'right', 'click']);
      for (;;) {
        st.mode = 'card'; st.idle = 0; st.idleHinted = false;
        const pick = await nextKey((v) => typeof v === 'number'); if (dead) throw DEAD;
        st.mode = 'busy';
        if (answer == null || pick === answer) { cardEl.hidden = true; padsEl.hidden = false; sideEl.style.visibility = ''; st.card = null; cam.mode = 'whole'; return pick; }
        st.card.wrongs++; st.misses++; a.sfx.miss();
        if (onWrong) await onWrong(pick);
        st.card.crossed.add(pick); if (st.card.sel === pick) st.card.sel = st.card.list.findIndex((_, i) => !st.card.crossed.has(i));
        if (st.misses >= 2 && !st.rung1) rung1();
        drawCard();
      }
    }
    const cardSay = (html) => { cardFb.innerHTML = html; cardFb.hidden = false; };

    // ---- the reading pause after each item (any key goes on after a moment) ----
    async function after(text, { min = 2.2 } = {}) {
      if (!text) return;
      say(fracify(text));
      const words = String(text).split(/\s+/).length;
      st.mode = 'after'; st.afterAt = a.timeline.t;
      const wait = Math.max(min, Math.min(6.5, 1.4 + words * 0.24));
      await Promise.race([a.timeline.wait(S(wait)), nextKey((v) => v === 'skip')]);
      waiter = null; if (dead) throw DEAD;
      st.mode = 'busy';
    }

    // ---- feedback: funny first, then the model ----
    function landAnim() {
      a.sfx.drum('snare', 0.35); pipT.bounce = 0.5;
      if (!reduced()) a.fx.burst(pipWorld(), { n: 10, speed: 2.5, colors: ['#ffffff', '#c5c9ce'], size: 0.06, life: 0.5, up: 1.5 });
    }
    async function sploof(lamp) {
      cap('sploof', 1600); a.sfx.noise(0.35, { filter: 900, gain: 0.12 }); a.sfx.sweep(500, 140, 0.4, 'sine', 0.1);
      if (lamp) { lamp.blink = true; lamp.L.extra = 'blink'; drawLamps(); a.timeline.after(1.4, () => { lamp.blink = false; lamp.L.extra = ''; drawLamps(); }); }
      if (reduced()) return;
      pipT.wob = 0.6; await W(0.5);
      pipT.off = true; const x0 = pip.position.x, y0 = pip.position.y;
      await tween(0.45, (t) => { pip.position.set(x0 + t * 0.2, y0 + Math.sin(t * Math.PI) * 0.6 - t * (y0 - 0.15), t * 1.7); rig.rotation.x = t * 1.4; });
      a.fx.burst(a.set.localToWorld(v3.set(x0, 0.4, 1.7)), { n: 24, speed: 3, colors: [C.red, C.banana, C.green, '#2ee6e6', '#ffffff'], size: 0.12, up: 3 });
      await W(0.5);
    }
    async function sailPast(lamp) {
      cap('whoosh', 1500); a.sfx.sweep(300, 1400, 0.35, 'sawtooth', 0.06);
      if (lamp) { lamp.L.extra = 'turn'; drawLamps(); lamp.turn = Math.PI; drawLamps(); a.timeline.after(1.3, () => { lamp.L.extra = ''; lamp.turn = 0; drawLamps(); }); }
      if (reduced()) return;
      const target = Math.min(X(end()) + 0.3, pip.position.x + 2.2);
      pipT.off = true; const x0 = pip.position.x;
      // Static pops up past the spot and catches Pip's helmet
      static_.position.set(Math.min(X(end()), x0 + 1.6), RAIL_Y + 0.1, -0.5); cap('static', 900); a.sfx.noise(0.15, { filter: 3000, gain: 0.05 });
      await tween(0.5, (t) => { pip.position.x = x0 + (target - x0) * t; pip.position.y = RAIL_Y + 0.07 + Math.sin(t * Math.PI) * 0.7; helmet.position.y = pip.userData.helmetHome.y + t * 0.6; });
      helmet.position.copy(pip.userData.helmetHome).add(new THREE.Vector3(0, 0.9, 0));
      await W(0.6);
    }
    async function shrugUnder(lamp) {
      const v = R.value(lamp), d = st.rs.d, lo = Math.floor(v * d) / d, hi = Math.ceil(v * d) / d;
      if (reduced()) return;
      for (let i = 0; i < 2; i++) { pipT.x = X(lo); pipT.bounce = 1; await W(0.32); pipT.x = X(hi); pipT.bounce = 1; await W(0.32); }
      pipT.shrug = 0.8; await W(0.6);
    }
    function resetPip() { pipT.off = false; rig.rotation.x = 0; helmet.position.copy(pip.userData.helmetHome); static_.position.copy(staticHome); placePip(true); }
    /** The model: Tally brackets 0 to 1 in light, the equal spaces flash one at a time as she counts, the lamp's spot as hops. */
    async function model(lamp, { keepCut = false } = {}) {
      st.mode = 'busy'; gesture('tally', 'point', 3);
      const b = lamp.b, n = lamp.a;
      band.visible = true; band.position.set(X(0.5), RAIL_Y, 0); band.scale.set(st.U, 0.5, 0.5);
      flash.visible = true;
      for (let k = 0; k < b; k++) {
        flash.position.set(X((k + 0.5) / b), RAIL_Y, 0); flash.scale.set(st.U / b - 0.06, 0.62, 0.62);
        count(cap1(b === 1 ? 'one whole' : R.nameOf(k + 1, b, names)), k + 1 === b);
        a.sfx.note(64 + Math.round(12 * ((k + 1) / b)), 0.12, 'triangle', 0.1);
        await W(0.5);
      }
      flash.visible = false;
      st.model = { n, d: b, lit: 0 }; drawArcs();
      for (let k = 1; k <= n; k++) { st.model.lit = k; drawArcs(); a.sfx.note(60 + ((k - 1) % b) * 2, 0.06, 'square', 0.05); await W(0.16); }
      say(`${fracify(`${n}/${b}`)} is <b>${n} hop${n === 1 ? '' : 's'} of ${fracify(`1/${b}`)}</b>.`);
      chip(fracify(R.multipleOf(n, b)));
      await W(1.8);
      band.visible = false; st.model = null;
      if (!keepCut) { st.rs = R.initState(st.cuts); st.lastCi = 0; cutName.textContent = 'no cut'; }
      else st.rs = { ...st.rs, pos: st.startPos || 0, stall: [] };
      drawRings(); drawArcs(); drawCones(); resetPip(); chip('');
    }
    async function miss(kind, lamp, at) {
      st.misses++; a.sfx.miss();
      const vars = { a: at.pos, d: at.d, lamp: lamp ? `${lamp.a}/${lamp.b}` : '' };
      if (kind === 'short') { say(fracify(line('short', vars))); await sploof(lamp); }
      else if (kind === 'long') { say(fracify(line('long', vars))); await sailPast(lamp); }
      else if (kind === 'betweenMarks') { say(fracify(line('betweenMarks', vars))); await shrugUnder(lamp); }
      if (st.misses >= 2 && !st.rung1) rung1();
      await W(1.2);
      if (lamp) await model(lamp, { keepCut: st.keepCut });
      else resetPip();
    }

    // ---- hints (F): a ladder per item type; the last rung narrows the step and you finish it ----
    const ladderOf = (it) => ({ name: 'name', equal: 'name', predict: 'past', equation: 'add', join: 'add', separate: 'add', missing: 'add', sum: 'add', combo: 'combo', unit: 'unit' }[it.type]
      || (R.lampsOf(it).some((l) => R.value(l) > 1) && st.level === 3 ? 'past' : 'hop'));
    function rung1() {
      st.rung1 = true;
      const L = H[st.ladder] || []; const stage = L.find((h) => /^\(/.test(h));
      if (stage) a.caption(`[${stage.slice(1, -1)}]`, 3500);
      static_.position.set(X(0) + 0.1, RAIL_Y + 0.75 + 0.1, -0.32); cap('static', 800);
      a.timeline.after(3, () => { if (!dead && !st.sign) static_.position.copy(staticHome); });
    }
    function narrow() {
      if (st.mode === 'card' && st.card) {
        const c = st.card; const wrong = c.list.map((_, i) => i).filter((i) => i !== c.answer && !c.crossed.has(i));
        // "Static covers the choice that counts marks / adds the bottoms" — the first wrong one in the list
        if (wrong.length > 1) { c.crossed.add(wrong[0]); if (c.sel === wrong[0]) c.sel = c.answer; drawCard(); }
        return;
      }
      if (st.mode === 'ride') {
        const lamp = st.ride ? st.lamps[0] : target();
        if (st.ride && st.ride.manualStall && lamp) { const d = R.smallestCut(lamp, st.cuts), k = R.hopsTo(lamp, d); if (st.rs.d !== d) setCut(d); st.ride.forced = Math.max(1, Math.floor(k / 2)); a.caption('[Static drops a stall cone on the rail]', 2000); return; }
        if (lamp && !st.lockCut) { const d = R.smallestCut(lamp, st.cuts); if (d && st.rs.d !== d) { setCut(d); a.caption('[Static sets the cut]', 1600); } }
      }
    }
    function setCut(d) { const ci = st.cuts.indexOf(d); if (ci < 0) return; st.rs = { ...R.initState(st.cuts, ci) }; st.lastCi = ci; cutName.textContent = d === 1 ? 'no cut' : R.unitName(d, true, names); drawRings(true); drawArcs(); drawCones(); placePip(); }
    const target = () => { const un = st.lamps.filter((l) => !l.lit); if (!un.length) return null; const v = st.rs.pos / st.rs.d; return un.reduce((b, l) => (Math.abs(R.value(l) - v) < Math.abs(R.value(b) - v) ? l : b), un[0]); };

    // ---- item runners ----
    function prepItem(it, { keepRail = false } = {}) {
      st.type = it.type; st.misses = 0; st.hintsItem = 0; st.rung1 = false; st.idle = 0; st.idleHinted = false;
      st.premarks = it.marks || 0; st.staticMarks = null; st.startA = 0; st.ghostTo = 0; st.model = null; st.lockCut = false; st.ride = null; st.keepCut = false; st.startPos = 0;
      st.ladder = ladderOf(it); a.hint(H[st.ladder] || []);
      if (!keepRail) setRail(it.rail && it.rail.posts ? it.rail.posts : st.level === 6 ? [0, 1, 2, 3, 4] : [0, 1, 2]);
      st.rs = R.initState(st.cuts); st.lastCi = 0; cutName.textContent = 'no cut';
      setLamps([]); chip(''); resetPip(); drawRings(); drawArcs(); drawCones();
      cam.mode = 'whole';
    }
    async function toyItem(it) {
      prepItem(it);
      say(esc(it.prompt || 'A dark rail! CUT makes marks. HOP and BACK move Pip.'));
      instruct(it.prompt || 'Try every pad.');
      st.mode = 'toy'; st.toyLast = a.timeline.t; const t0 = a.timeline.t;
      while (!(a.timeline.t - t0 > S(it.seconds || 15) && a.timeline.t - st.toyLast > S(2))) await W(0.2);
      st.mode = 'busy';
      await after(it.after);
    }
    async function lightItem(it) {
      prepItem(it, { keepRail: !!st.keepRail });
      const lamps = R.lampsOf(it);
      setLamps(lamps, { hide: !!it.hideLabel });
      const story = [it.story, it.prompt].filter(Boolean).join(' ');
      if (story) say(fracify(story));
      instruct(it.prompt || (lamps.length > 1 ? 'Light every lamp. CUT, HOP, then LAND.' : 'CUT, HOP, then LAND on the lamp.'));
      while (st.lamps.some((l) => !l.lit)) {
        const at = await waitLand();
        landAnim(); cap('land', 700); cam.mode = 'whole';
        const hit = st.lamps.find((l) => !l.lit && R.same(R.landing(at), l));
        if (hit) {
          const res = R.judgeLand(at, hit);
          if (it.scored !== false && hit.firstTry) st.firstTry++;
          lightLamp(hit); pipT.spin = Math.PI * 2;
          const vars = { a: at.pos, d: at.d, lamp: `${hit.a}/${hit.b}` };
          say(fracify(res === 'sameSpot' ? line('sameSpot', vars) : line('lit', vars)), 3200);
          chip(fracify(it.type === 'share' ? `3 ÷ 4 = ${hit.a}/${hit.b}` : R.multipleOf(at.pos, at.d)));
          await W(1.4);
          if (st.lamps.some((l) => !l.lit)) { st.rs = { ...st.rs, pos: 0 }; st.ghostTo = 0; drawArcs(); resetPip(); }
        } else {
          const lamp = target(), res = R.judgeLand(at, lamp);
          lamp.firstTry = false;
          await miss(res, lamp, at);
        }
      }
      await after(it.after);
    }
    async function nameItem(it) {
      prepItem(it);
      const spaces = R.spacesFromMarks(it.marks), lamp = { a: it.lampAt, b: spaces };
      setLamps([lamp], { hide: true });
      await W(0.4);
      const countSpaces = async () => { flash.visible = true; for (let k = 0; k < spaces; k++) { flash.position.set(X((k + 0.5) / spaces), RAIL_Y, 0); flash.scale.set(st.U / spaces - 0.06, 0.62, 0.62); count(String(k + 1), k + 1 === it.lampAt); a.sfx.note(64 + k * 2, 0.1, 'triangle', 0.1); await W(0.45); } flash.visible = false; };
      await card('NAME THE LAMP', it.ask, it.choices, { answer: it.answer, onWrong: async (pick) => {
        const l = st.lamps[0]; l.L.inner.innerHTML = fracify(it.choices[pick]); l.L.extra = 'wrong'; drawLamps();
        cardSay(fracify(line('wrongName', { marks: it.marks, spaces }, 'Count the spaces, not the marks.')));
        await W(1.3); l.L.extra = ''; lampLabel(l, '?'); drawLamps();
        await countSpaces();
      } });
      await countSpaces();
      lightLamp(st.lamps[0]); chip(fracify(`${it.lampAt}/${spaces} = ${R.multipleOf(it.lampAt, spaces).split('= ')[1]}`));
      await after(it.after);
    }
    async function equalItem(it) {
      prepItem(it);
      // Static paints marks that are not equal
      const marks = it.staticMarks || [0.2, 0.3, 0.8];
      say(esc(it.ask)); cap('static', 900);
      for (const m of marks) { static_.position.set(X(m), RAIL_Y + 0.1, -0.35); st.staticMarks = (st.staticMarks || []).concat(m); drawRings(); a.sfx.noise(0.12, { filter: 3500, gain: 0.05 }); await W(0.45); }
      static_.position.copy(staticHome);
      const showSpaces = async () => {
        const m = [0, ...marks.slice().sort((x, y) => x - y), 1]; flash.visible = true;
        for (let k = 1; k < m.length; k++) { flash.position.set(X((m[k] + m[k - 1]) / 2), RAIL_Y, 0); flash.scale.set((m[k] - m[k - 1]) * st.U - 0.06, 0.62, 0.62); count(`space ${k}`); a.sfx.note(60 + k * 3, 0.1, 'triangle', 0.1); await W(0.5); }
        flash.visible = false;
      };
      await card("STATIC'S MARKS", it.ask, it.choices, { answer: it.answer, onWrong: async () => { cardSay(esc(line('notEqual', {}, 'Count the spaces. Are they equal?'))); await showSpaces(); } });
      // Pip refuses to ride them (a shrug), and the real fourths ring in
      pipT.shrug = 1; cap('static', 800); await W(0.8);
      st.staticMarks = null; setCut(4); await W(0.6);
      await after(it.after);
    }
    async function predictItem(it) {
      prepItem(it);
      static_.position.set(X(1), 1.82 + 0.22, -0.32); st.sign = true; cap('static', 900);
      const pick = await card('PREDICT', it.ask, it.choices, {});
      say(esc(pick === it.answer ? (fb.predictRight || 'You predicted it.') : (fb.predictSurprise || 'A surprise! Watch.')));
      await W(1.2);
      // Static hops off post 1; the rail lights past it
      st.sign = false;
      await tween(0.6, (t) => { static_.position.set(X(1) + t * 2.6, 2.04 + Math.sin(t * Math.PI) * 0.8 - t * (2.04 - RAIL_Y - 0.1), -0.32 + t * 0.3); });
      band.visible = true; band.position.set(X((1 + end()) / 2), RAIL_Y, 0); band.scale.set((end() - 1) * st.U, 0.5, 0.5); a.sfx.sweep(300, 900, 0.6, 'sine', 0.1);
      await W(1.2); band.visible = false; static_.position.copy(staticHome);
      await after(it.after);
    }
    /** Pip rides the jumps by itself (an equation replay, a sum shown on the rail). */
    async function autoRide(jumps, d) {
      setCut(d); await W(0.3);
      let p = 0;
      for (let j = 0; j < jumps.length; j++) {
        for (let k = 0; k < jumps[j]; k++) { doHop(1); p++; await W(0.28); }
        if (j < jumps.length - 1) { stall(true); await W(0.4); }
      }
      landAnim(); cap('land', 700); cam.mode = 'whole';
      await W(0.6);
      return p;
    }
    async function equationItem(it) {
      prepItem(it);
      const lamp = R.lampsOf(it)[0]; setLamps([lamp]);
      say(esc('Watch the ride. Count the hops.'));
      await autoRide([lamp.a], lamp.b);
      lightLamp(st.lamps[0], { quiet: false });
      await card('WHICH EQUATION?', it.ask, it.choices, { answer: it.answer, onWrong: async () => {
        cardSay(esc(line('wrongEquation', {}, 'Look at the hops.')));
        st.model = { n: lamp.a, d: lamp.b, lit: 0 }; for (let k = 1; k <= lamp.a; k++) { st.model.lit = k; drawArcs(); count(`hop ${k}`); a.sfx.note(60 + k * 2, 0.08, 'square', 0.05); await W(0.3); } st.model = null; drawArcs();
      } });
      chip(fracify(it.choices[it.answer]));
      await after(it.after);
    }
    async function joinItem(it) {
      prepItem(it);
      const [sa, sb] = it.start, start = { a: sa, b: sb };
      setCut(sb); st.lockCut = `The cut stays ${R.unitName(sb, true, names)} for this one.`;
      st.rs = { ...st.rs, pos: sa }; st.startA = it.type === 'join' ? sa : 0; st.startPos = sa;
      const want = it.type === 'join' ? sa + it.hops : it.type === 'separate' ? sa - it.back : it.lamp[0] * sb / it.lamp[1];
      if (it.type === 'missing') setLamps([{ ...start, lit: true }, { a: it.lamp[0], b: it.lamp[1] }]);
      drawArcs(); placePip(true);
      say(fracify(it.story)); instruct(it.story);
      for (;;) {
        const at = await waitLand(); landAnim(); cam.mode = 'whole';
        if (at.pos === want) break;
        st.misses++; a.sfx.miss(); pipT.wob = 0.6;
        say(fracify(`Pip landed on ${at.pos}/${at.d}. ${it.type === 'join' ? `Start at ${sa}/${sb} and HOP ${it.hops} more.` : it.type === 'separate' ? `Start at ${sa}/${sb} and go BACK ${it.back}.` : 'Hop to the 3/4 lamp.'}`));
        await W(1.6); st.rs = { ...st.rs, pos: sa }; st.ghostTo = 0; drawArcs(); resetPip();
      }
      if (it.type === 'separate') { st.ghostTo = sa; drawArcs(); }
      if (it.type === 'missing') { lightLamp(st.lamps[1]); }
      else a.sfx.good();
      const right = it.choices[it.answer];
      await card('HOPS ADD UP', it.ask, it.choices, { answer: it.answer, onWrong: async (pick) => {
        const bad = it.choices[pick], m = bad.match(/(\d+)\/(\d+)/);
        const addB = m && Number(m[2]) !== sb && Number(m[2]) !== 0;
        cardSay(esc(addB ? line('addBottoms', {}, 'Same size hops join.') : line('wrongEquation', {}, 'Look at the hops.')));
        // the model: every hop flashes, from 0, the same size
        st.model = { n: want, d: sb, lit: 0 }; for (let k = 1; k <= want; k++) { st.model.lit = k; drawArcs(); count(R.nameOf(k, sb, names)); a.sfx.note(60 + k * 2, 0.08, 'square', 0.05); await W(0.32); } st.model = null; drawArcs();
      } });
      const eq = it.type === 'join' ? `${sa}/${sb} + ${it.hops}/${sb} = ${right}` : it.type === 'separate' ? `${sa}/${sb} − ${it.back}/${sb} = ${right}` : `${it.lamp[0]}/${it.lamp[1]} = ${sa}/${sb} + ${right}`;
      chip(fracify(eq));
      await after(it.after);
    }
    async function comboItem(it) {
      prepItem(it);
      const lamp = R.lampsOf(it)[0]; setLamps([lamp]);
      const rides = it.stallAt === 'posts' ? 1 : (it.rides || 2);
      const done = [];
      st.ride = { manualStall: it.stallAt !== 'posts', postStall: it.stallAt === 'posts' };
      say(fracify([it.story, it.prompt].filter(Boolean).join(' ')));
      instruct(it.prompt || (it.stallAt === 'posts' ? 'HOP all the way. Pip stalls on every post. LAND on the lamp.' : 'HOP, LAND once to STALL, HOP on, LAND on the lamp.'));
      st.comboRides = 0;
      while (done.length < rides) {
        const at = await waitLand(); landAnim(); cam.mode = 'whole';
        const res = R.judgeLand(at, lamp);
        if (res === 'lit' || res === 'sameSpot') {
          const jumps = R.combo(at.stall, at.pos);
          if (jumps.length < 2) { say(esc('One long jump! This time stall once on the way: LAND partway, then HOP on.'), 3200); a.sfx.note(55, 0.2, 'triangle', 0.08); await W(1.4); st.rs = { ...st.rs, pos: 0, stall: [] }; drawArcs(); drawCones(); resetPip(); continue; }
          if (done.length && !R.differentSplit(jumps, at.d, done[0].jumps, done[0].d)) { say(esc(line('sameWay', {}, 'Same two jumps. Try different sizes.')), 3200); a.sfx.note(55, 0.2, 'triangle', 0.08); await W(1.4); st.rs = { ...st.rs, pos: 0, stall: [] }; drawArcs(); drawCones(); resetPip(); continue; }
          done.push({ jumps, d: at.d }); st.comboRides = done.length;
          if (it.scored !== false && st.lamps[0].firstTry && done.length === 1) st.firstTry++;
          if (!st.lamps[0].lit) lightLamp(st.lamps[0]); else { a.sfx.chord([72, 76, 79], 0.4, 'triangle', 0.12); cap('lamp', 900); }
          pipT.spin = Math.PI * 2;
          const eq = R.equationOf(jumps, at.d);
          chip(fracify(eq), done.length > 1);
          say(fracify(line('comboDone', { eq, lamp: `${lamp.a}/${lamp.b}` })), 3200);
          await W(1.8);
          if (done.length < rides) {
            say(esc('Now ride it a different way: different jump sizes.'), 0); instruct('Ride to the lamp a different way.');
            st.rs = { ...st.rs, pos: 0, stall: [] }; drawArcs(); drawCones(); resetPip();
          }
        } else {
          st.lamps[0].firstTry = false;
          await miss(res, lamp, at);
        }
      }
      if (rides >= 2 && st.hintsItem === 0) st.combosNoHint++;
      st.ride = null;
      await after(it.after);
    }
    async function sumItem(it) {
      prepItem(it);
      const m = String(it.ask).match(/(\d+)\s*\/\s*(\d+)/), lamp = { a: Number(m[1]), b: Number(m[2]) };
      setLamps([lamp]);
      const rideChoice = async (s) => {
        const terms = s.split('+').map((t) => t.trim().match(/(\d+)\/(\d+)/)).filter(Boolean).map((x) => ({ a: Number(x[1]), b: Number(x[2]) }));
        const d = terms.reduce((L, t) => (L * t.b) / R.gcd(L, t.b), 1);
        if (!st.cuts.includes(d)) return;
        await autoRide(terms.map((t) => (t.a * d) / t.b), d);
      };
      await card('WHICH SUM?', it.ask, it.choices, { answer: it.answer, onWrong: async (pick) => {
        cardSay(esc(line('wrongEquation', {}, 'Look at the hops.')));
        cardEl.hidden = true; cam.mode = 'whole'; await rideChoice(it.choices[pick]); await W(0.8);
        st.rs = R.initState(st.cuts); st.lastCi = 0; drawRings(); drawArcs(); drawCones(); resetPip(); cardEl.hidden = false; cam.mode = 'card';
      } });
      await rideChoice(it.choices[it.answer]);
      lightLamp(st.lamps[0]); chip(fracify(`${it.choices[it.answer]} = ${lamp.a}/${lamp.b}`));
      await after(it.after);
    }
    async function unitItem(it) {
      st.keepRail = false;
      prepItem(it);
      setRail([0, 1, 2, 3, 4], { shown: [0, 4] });
      say(esc(it.ask));
      await card('FIND THE UNIT', it.ask, it.choices, { answer: it.answer, onWrong: async () => {
        cardSay(esc('Open circuit! The rail runs from 0 to 4. Count the units on it: 1, 2, 3, 4.'));
        flash.visible = true; for (let k = 0; k < 4; k++) { flash.position.set(X(k + 0.5), RAIL_Y, 0); flash.scale.set(st.U - 0.08, 0.62, 0.62); count(String(k + 1)); a.sfx.note(64 + k * 3, 0.12, 'triangle', 0.1); await W(0.5); } flash.visible = false;
      } });
      for (const p of [1, 2, 3]) { showPost(p, true); drawRings(); const L = postLabs[st.posts.indexOf(p)]; if (L) { L.inner.classList.remove('pop'); void L.inner.offsetWidth; L.inner.classList.add('pop'); } a.sfx.note(76 + p * 2, 0.2, 'sine', 0.12); cap('post', 700); await W(0.45); }
      say(esc(fb.unitFound || 'Post 1 lights up.'), 2600);
      st.keepRail = true;
      await after(it.after);
    }
    async function finaleGrind() {
      cap('grind', 2400); a.sfx.noise(1.6, { filter: 4200, gain: 0.05 }); a.sfx.win && a.sfx.win();
      setCut(4);
      band.visible = true;
      const e = end(), x0 = X(0);
      st.rs = { ...st.rs, pos: 0 }; drawArcs();
      await tween(2.2, (t) => {
        pip.position.x = x0 + (X(e) - x0) * t; pipT.x = pip.position.x; band.scale.set(Math.max(0.01, (X(e) - x0) * t), 0.5, 0.5); band.position.set(x0 + (X(e) - x0) * t / 2, RAIL_Y, 0);
        if (Math.random() < 0.4) a.fx.burst(pipWorld(), { n: 4, speed: 2.5, colors: ['#ffbf00', '#ffffff'], size: 0.06, life: 0.4, up: 1 });
      });
      for (const l of st.lamps) a.fx.burst(a.set.localToWorld(v3.set(X(R.value(l)), LAMP_Y, 0)), { n: 30, speed: 4, colors: ['#fff3a0', '#ffd21a', '#ff6a13', '#ffffff'], size: 0.12, up: 3 });
      a.sfx.chord([67, 72, 76, 79], 0.8, 'triangle', 0.14);
      // Static rides the last lamp
      const last = st.lamps[st.lamps.length - 1]; if (last) static_.position.set(X(R.value(last)), LAMP_Y + 0.3, 0);
      pipT.spin = Math.PI * 4;
      await W(1.2);
      if (cfg.done) await after(cfg.done, { min: 3 });
      band.visible = false; static_.position.copy(staticHome);
    }

    // ---- the remix: Lamp setter (hang up to three lamps, one past 1; a partner lights them) ----
    async function remix() {
      const rx = cfg.remix || {};
      st.level = 7; st.type = 'remix'; st.keepRail = false;
      prepItem({ type: 'remix' });
      st.cuts = R.cutsFor(cfg, 1);
      const hung = [];
      say(esc(rx.ask || 'Hang three lamps for a partner.')); instruct('CUT, HOP, then LAND to hang a lamp. Hang 3, one past 1.');
      st.remix = 'set';
      while (hung.length < 3) {
        const at = await waitLand(); landAnim(); cam.mode = 'whole';
        const f = { a: at.pos, b: at.d };
        if (at.pos === 0) { say(esc('Hop first! A lamp cannot hang on 0.'), 2200); continue; }
        if (hung.some((h) => R.same(h, f))) { say(esc('A lamp already hangs there. Pick a new spot.'), 2400); continue; }
        if (hung.length === 2 && !hung.some((h) => R.value(h) > 1) && R.value(f) <= 1) { say(esc('One lamp must live past 1! Hop on past post 1.'), 2800); a.sfx.note(48, 0.15, 'square', 0.06); continue; }
        hung.push(f); setLamps(hung.map((h) => ({ ...h, hide: false })));
        a.sfx.note(79, 0.15, 'sine', 0.12); cap('lamp', 700);
        say(fracify(`Lamp ${hung.length} hangs at ${f.a}/${f.b}.`), 2000);
        st.rs = { ...st.rs, pos: 0 }; drawArcs(); resetPip();
      }
      const prev = store.get(rx.saveKey || 'myLamps', []);
      const sets = (Array.isArray(prev) ? prev : []).concat([hung.map((h) => [h.a, h.b])]).slice(-(rx.maxSaved || 5));
      store.set(rx.saveKey || 'myLamps', sets); st.saved = sets.length;
      await after('Saved in My Lamps. Now pass the keys: your partner lights them. The numbers stay hidden until each one lights.', { min: 2.5 });
      st.remix = 'light';
      st.rs = R.initState(st.cuts); st.lastCi = 0; cutName.textContent = 'no cut'; drawRings(); drawArcs(); resetPip();
      await lightItem({ type: 'light', lamps: hung.map((h) => [h.a, h.b]), hideLabel: true, scored: false, story: 'Partner: light every lamp. Count the spaces!' });
      st.remix = 'done';
      say(esc('Every lamp lit! Swap and hang a new set any time.'), 2600);
      await W(1.2);
    }

    // ---- the script ----
    const RUN = { toy: toyItem, light: lightItem, share: lightItem, name: nameItem, equal: equalItem, predict: predictItem, equation: equationItem, join: joinItem, separate: joinItem, missing: joinItem, combo: comboItem, sum: sumItem, unit: unitItem };
    const run = async () => {
      cam.mode = 'whole';
      setRail([0, 1, 2]); setLamps([]); placePip(true);
      if (guide && guide.char === tally) { tally.position.copy(a.set.localToWorld(v3.set(X0 - 1.5, 0, 0.9))); tally.rotation.y = 0.5; }
      if (guide && guide.char === tally) { guide.pos.copy(tally.position); if (guide.bubble) guide.bubble.position.set(tally.position.x, tally.position.y + 2.75, tally.position.z); guide.baseY = tally.position.y + 2.75; }
      let startLevel = Math.max(1, Math.min(6, Number(store.get('railLevel', 1)) || 1));
      if (startLevel > 1) {   // welcome back: a quiet recap grind of the rail, then the level you were on
        a.toast(`Welcome back! Level ${startLevel}.`, 2200);
        setCut(2); await tween(1.6, (t) => { pip.position.x = X(0) + (X(end()) - X(0)) * t; pipT.x = pip.position.x; }); resetPip();
      }
      for (const lv of levels) {
        if (lv.id < startLevel) continue;
        st.level = lv.id; st.cuts = R.cutsFor(cfg, lv.id); store.set('railLevel', lv.id);
        st.keepRail = false;
        banner(lv.name, `LEVEL ${lv.id} OF ${levels.length}`); a.sfx.chord([60, 64, 67], 0.4, 'triangle', 0.1);
        if (lv.newIdea) say(esc(lv.newIdea), 3600);
        await W(1.9);
        const items = lv.items || [];
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          if (it.type === 'share') continue;   // the spicy one comes after the finale
          st.item = i + 1;
          const fn = RUN[it.type]; if (!fn) continue;
          if (it.finale) st.keepRail = true;
          await fn(it);
          if (it.finale) { st.finale = true; await finaleGrind(); }
        }
        a.progress(lv.id, levels.length); a.sfx.good();
      }
      store.set('railLevel', 1);
      // the spicy one, if wanted
      const share = (levels.find((l) => l.id === 6) || { items: [] }).items.find((x) => x.type === 'share');
      if (share) {
        const go = await card('SPICY!', share.story, ['Try it!', 'Not now'], {});
        if (go === 0) { st.keepRail = true; st.item = 99; await lightItem({ ...share, type: 'share' }); }
      }
      if (cfg.remix) {
        const go = await card('REMIX · LAMP SETTER', cfg.remix.ask || 'Hang lamps for a partner.', ['Hang lamps!', 'Not now'], {});
        if (go === 0) await remix();
      }
      st.done = true; st.mode = 'busy';
      st.stars = R.starsFor({ finale: st.finale, firstTry: st.firstTry, combosNoHint: st.combosNoHint });
      a.complete({ stars: st.stars });
    };
    run().catch((e) => { if (e !== DEAD && !dead) console.error(e); });

    return {
      stop() {
        dead = true; off(); waiter = null; ui.remove(); if (scanOff) scanOff(); document.body.classList.remove('pm-on');
        if (tallyTimer) tallyTimer(); if (countTimer) countTimer();
        if (guide && guide.char === tally) { /* the world puts Tally back on refresh */ }
        haloTex.dispose(); postGeo.dispose(); poleGeo.dispose();
        a.sfx.stopSpeech && a.sfx.stopSpeech();
      },
      onHint() { st.hintsItem++; if (st.hintsItem >= 4) narrow(); },
      get state() {
        return {
          level: st.level, item: st.item, type: st.type, mode: st.mode, cut: st.rs.d, pos: st.rs.pos, hops: st.rs.pos, stall: st.rs.stall.slice(),
          lit: st.lamps.filter((l) => l.lit).length, lamps: st.lamps.map((l) => `${l.a}/${l.b}${l.lit ? '*' : ''}`), litTotal: st.litTotal, firstTry: st.firstTry,
          combosNoHint: st.combosNoHint, finale: st.finale, card: st.card ? { tag: st.card.tag, sel: st.card.sel, answer: st.card.answer } : null, remix: st.remix, saved: st.saved, done: st.done, stars: st.stars,
        };
      },
      /** Plays it legitimately through the real keys: one deliberate short LAND and one wrong card per level. */
      async bot() {
        st.fast = !window.__botSlow;
        const P = async (k) => { await a.press(k, 40); await a.timeline.wait(window.__botSlow ? 0.25 : 0.03); };
        const until = (fn, s = 8) => a.until(fn, s);
        const cutTo = async (d) => { let n = 0; while (st.rs.d !== d && n++ < 12) await P('up'); };
        const hopTo = async (k) => { let n = 0; while (st.rs.pos !== k && n++ < 40) await P(st.rs.pos < k ? 'right' : 'left'); };
        while (!dead && !st.done) {
          await until(() => dead || st.done || ['ride', 'card', 'after', 'toy'].includes(st.mode) || a.dialogueActive(), 15);
          if (dead || st.done) break;
          if (a.dialogueActive()) { await a.advanceDialogue(); continue; }
          if (window.__botPause) await a.timeline.wait(window.__botPause);
          if (st.mode === 'after') { await until(() => st.mode !== 'after', st.fast ? 3 : 1.2); if (st.mode === 'after' && a.timeline.t - st.afterAt > 0.7) await P('click'); await until(() => st.mode !== 'after', 2); continue; }
          if (st.mode === 'toy') { for (const k of ['up', 'up', 'right', 'right', 'left', 'click']) await P(k); await until(() => st.mode !== 'toy', 20); continue; }
          if (st.mode === 'card') {
            const c = st.card; if (!c) { await a.timeline.wait(0.1); continue; }
            let want = c.answer == null ? 0 : c.answer;
            if (c.answer != null && c.scored && !st.levelWrong.has(st.level) && c.wrongs === 0) { st.levelWrong.add(st.level); want = c.list.findIndex((_, i) => i !== c.answer); }
            let n = 0; while (st.card === c && c.sel !== want && n++ < 8) await P('right');
            const before = c.wrongs; await P('click');
            await until(() => st.card !== c || c.wrongs !== before || st.mode !== 'card', 6);
            if (st.card === c) await until(() => st.mode === 'card', 15);
            continue;
          }
          if (st.mode === 'ride') {
            // the remix setter hangs 1/2, 3/4 and 5/4
            if (st.remix === 'set') { const n = st.lamps.length, [d, k] = [[2, 1], [4, 3], [4, 5]][n] || [4, 7]; await cutTo(d); await hopTo(k); await P('click'); await until(() => st.lamps.length > n || st.mode !== 'ride', 4); continue; }
            if (st.type === 'join' || st.type === 'separate' || st.type === 'missing') {
              const lv = levels.find((l) => l.id === st.level), it = lv.items[st.item - 1];
              const want = it.type === 'join' ? it.start[0] + it.hops : it.type === 'separate' ? it.start[0] - it.back : it.lamp[0] * it.start[1] / it.lamp[1];
              await hopTo(want); await P('click'); await until(() => st.mode !== 'ride', 4); continue;
            }
            const lamp = st.type === 'combo' ? st.lamps[0] : target(); if (!lamp) { await a.timeline.wait(0.1); continue; }
            const d = R.smallestCut(lamp, st.cuts), k = R.hopsTo(lamp, d);
            if (st.type === 'combo') {
              if (st.ride && st.ride.postStall) { await cutTo(d); await hopTo(k); await P('click'); await until(() => st.mode !== 'ride', 4); continue; }
              const j1 = st.comboRides ? 2 : 1;
              await cutTo(d); await hopTo(j1); await P('click'); await hopTo(k); await P('click');
              await until(() => st.mode !== 'ride', 4); continue;
            }
            // one deliberate short LAND per level (scored items)
            if (!st.levelMiss.has(st.level) && st.level >= 1 && st.type === 'light' && k > 1 && st.item > 3 - (st.level > 1 ? 3 : 0)) { st.levelMiss.add(st.level); await cutTo(d); await hopTo(k - 1); await P('click'); await until(() => st.mode !== 'ride', 4); await until(() => st.mode === 'ride' || st.mode === 'after', 20); continue; }
            await cutTo(d); await hopTo(k); await P('click');
            await until(() => st.mode !== 'ride', 4); continue;
          }
          await a.timeline.wait(0.1);
        }
      },
    };
  },
});
