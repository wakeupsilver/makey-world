// The toy-set kit for the districts after the Lot (docs/design/08-OVERWORLD-RESTYLE.md §6, §8, look B): every
// shared piece the Junction, Angle Park, Story Harbor and Spark Works draw with. Nothing here changes what a
// world DOES (stations, loops, terrain, spots); it only draws. (The Lot predates it and builds its own set.)
//
//   toyStyles()                           → the extra DOM pin styles (ring numbers, bridge pills, notes, signs)
//   vcGeometry(parts)                     → one vertex-colored geometry from [geometry, color, matrix?] parts
//   clouds(T, list)                       → puffy clouds under / around a tray (part of the baked set)
//   tree(T, terrain, x, z, s) · lamp(T, x, z) → lollipop trees and lamps (Lot recipe)
//   clipBridge(T, k, {...})               → white planks + two clip cables in the destination color, silver jaws
//                                           biting the board edge, a sliver of the destination island far out
//   toyPortals(k, T, stations)            → THE lesson ring-gate for every district: quest portals reskinned as
//                                           bright lime-and-white rings on lime pads (gray + lock when locked);
//                                           still kind 'portal' (walk-in, states, lesson shots all unchanged)
//   styleLoop(loop, lit, next)            → the Great Loop recolored for daylight (Junction, Angle Park)
//   toyLoop(loop, clip)                   → the Great Loop as a toy trace with chevrons (Harbor, Spark Works)
//   chuteGeometry(curve, r, n) · chuteRims → an open half-pipe along a curve (the Junction's slide)
//   arcWall(r0, r1, a0, a1, h)            → a thick curved wall (extruded annulus sector)
//   roundTray(T, R, color, shade)         → a round tray with a pillowy rim
//   buildSubjectTray(ctx, cfg)            → a whole subject district as a square tray (Harbor, Spark Works)
//   mulberry(seed)                        → a tiny seeded random
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeWorld } from './kit.js';
import { BIG_TRAY } from '../engine/followcam.js';
import { horizon } from './horizon.js';
import { Q } from '../engine/quality.js';
import { shared } from '../engine/shaders.js';
import { toySet, toon, canvasTex, trace, via, star, matFinish, lift, roundedBoxGeometry, outlineMesh, boardPad, boardLand, boardStub, boardEdge, boardMask, boardEarth } from '../engine/toybox.js';
import { CLIP, C, INK, SILVER, WOOD, DISTRICTS } from '../engine/clip-palette.js';

const low = () => Q.tier === 'low';

// ---------------------------------------------------------------- DOM pin styles (style.css is shared; these only add class names)
let styled = false;
export function toyStyles() {
  if (styled || typeof document === 'undefined') return; styled = true;
  const s = document.createElement('style'); s.dataset.from = 'toy-kit';
  s.textContent = `
.pin-ring { font: 400 19px/1 var(--shout); min-width: 36px; height: 36px; padding: 3px 6px 0; box-sizing: border-box; display: grid; place-items: center; border-radius: 999px;
  background: #8be12a; color: #173300; border: 3px solid var(--ink); box-shadow: 2px 3px 0 var(--ink); }
.pin-ring[data-state="done"] { background: #2f6a00; color: #fff; }
.pin-ring[data-state="locked"], .pin-ring[data-state="missing"] { background: #e3e6ec; color: #3f444b; box-shadow: none; border-color: #3f444b; }
.pin-ring[data-state="locked"], .pin-ring[data-state="missing"], .pin-ring[data-state="open"] { visibility: hidden; }   /* show less (docs/design/13 §9): only the next and the done rings wear a number */
.pin-cable { font: 400 17px/1 var(--shout); color: var(--ink); background: #fff; border: 3px solid var(--ink); border-radius: 999px; padding: 6px 14px 4px 6px;
  box-shadow: 3px 3px 0 var(--ink); display: flex; align-items: center; gap: 8px; }
.pin-cable b { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; border: 2.5px solid var(--ink); font-weight: 400; padding-top: 2px; box-sizing: border-box; }
.pin-note { font: 400 26px/1 var(--shout); color: var(--ink); text-shadow: 2px 2px 0 #fff, -2px -2px 0 #fff, 2px -2px 0 #fff, -2px 2px 0 #fff; animation: pinNote 1.1s ease-out forwards; }
@keyframes pinNote { from { transform: translateY(0) scale(.6); opacity: 0; } 20% { opacity: 1; transform: translateY(-10px) scale(1.1); } to { transform: translateY(-60px) scale(1); opacity: 0; } }
.pin-score { font: 400 16px/1 var(--label); letter-spacing: .05em; color: #fff; background: var(--ink); border-radius: 8px; padding: 5px 9px 4px; }
.pin-sign.st-banana { background: #ffd21a; color: #1f1a2e; }
.pin-sign.st-green { background: #00b85c; color: #1f1a2e; }
.pin-sign.st-white { background: #fff; color: #1f1a2e; }
.pin-sign.st-tilt { transform: rotate(3deg); }
.st-bridge { font: 400 17px/1 var(--shout); color: #fff; background: #e8112d; border: 3px solid var(--ink); border-radius: 999px; padding: 6px 14px 4px; box-shadow: 3px 3px 0 var(--ink); }
@media (prefers-reduced-motion: reduce) { .pin-note { animation: none; } }
`;
  document.head.appendChild(s);
}

/** One vertex-colored geometry from parts [[geometry, color, matrix?], …] (draws with toon('#fff', { vc: true })). */
export function vcGeometry(parts) {
  const gs = parts.map(([geo, color, m]) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(color);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  return mergeGeometries(gs);
}
const mx = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));

/** Puffy clouds: [x, y, z, size] each (unlit white, baked into the set). */
export function clouds(T, list) {
  const m = toon('#ffffff', { basic: true }), l = low();
  for (const [x, y, z, s] of list)
    for (const [dx, dy, dz, r] of [[0, 0, 0, 1], [1.1, -0.15, 0.2, 0.78], [-1.05, -0.2, 0.1, 0.72], [0.3, 0.2, -0.8, 0.7], [2.0, -0.35, 0, 0.5]].slice(0, l ? 3 : 5))
      T.put(new THREE.SphereGeometry(r * s, l ? 7 : 12, l ? 5 : 8), m, x + dx * s, y + dy * s, z + dz * s, { cast: false });
}

/** A lollipop tree (with its trunk wall when `terrain` is given). */
export function tree(T, terrain, x, z, s = 1, crown = C.green, top = C.lime) {
  T.foot(x, z, 1.7 * s, 1.7 * s);
  T.cyl(0.2 * s, 0.26 * s, 1.3 * s, WOOD, x, 0, z, { seg: 8 });
  const o = low() ? { seg: 8 } : {};
  const o1 = { ...o, sway: 1 }, o2 = { ...o, sway: 1.5 };   // the crown drifts a little in the breeze (MEDIUM+; engine/gfx.js)
  T.ball(1.05 * s, crown, x, 2.0 * s, z, o1); T.ball(0.7 * s, top, x + 0.55 * s, 2.75 * s, z + 0.25 * s, o2); T.ball(0.55 * s, top, x - 0.6 * s, 2.5 * s, z + 0.3 * s, o2);
  if (terrain) terrain.wall(x - 0.4 * s, x + 0.4 * s, z - 0.4 * s, z + 0.4 * s, 2.5 * s, { round: true });   // round like its trunk and crown
}
/** A toy lamp post (no wall: callers add one only where the night world had one): a turned foot and post, a white
 *  cup, a round bulb in the district's color. */
export function lamp(T, x, z, y = 0, bulb = C.banana, h = 4.4) {
  T.foot(x, z, 0.8, 0.8);
  T.lathe([[0.46, 0], [0.48, 0.1], [0.34, 0.26], [0.17, 0.5], [0.13, 0.9], [0.11, h - 0.5], [0.13, h - 0.25], [0.3, h - 0.1], [0.5, h + 0.08], [0.5, h + 0.2]], CLIP.gray.base, x, y, z, { seg: low() ? 7 : 12, smooth: false });
  T.lathe([[0.2, h + 0.02], [0.48, h + 0.12], [0.54, h + 0.3], [0.5, h + 0.36]], '#ffffff', x, y, z, { seg: low() ? 8 : 14, smooth: false });
  T.ball(0.46, bulb, x, y + h + 0.6, z);
}
/** A pennant on a thin pole standing on y (docs/design/13 §11): it drifts in the breeze with the tree crowns (MEDIUM+,
 *  the baked mesh's sway; still on LOW and on Less motion). No draw call of its own. */
export function pennant(T, x, y, z, color, o = {}) {
  const h = o.h || 1.7, s = o.s || 1, sw = o.sway ?? 1.6;
  T.cyl(0.05 * s, 0.06 * s, h, '#ffffff', x, y, z, { seg: 5, cast: false });
  const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(1.35 * s, -0.36 * s); sh.lineTo(0, -0.72 * s); sh.closePath();
  T.slab(sh, 0.07, color, x + 0.03, y + h, z, { bevel: 0, sway: sw, cast: false, ry: o.ry || 0 });
}
/** The outline of one alligator-clip jaw, seen from the side: a plate that narrows to a blunt tip, teeth on its inner edge. sd = ±1. */
function jawShape(sd) {
  const s = new THREE.Shape(), X = (v) => v * sd;
  s.moveTo(X(-0.02), 0); s.lineTo(X(0.36), 0); s.lineTo(X(0.36), 0.8); s.quadraticCurveTo(X(0.34), 1.3, X(0.12), 1.42); s.lineTo(X(-0.02), 1.36);
  for (let i = 0; i < 4; i++) { const y = 1.36 - (i + 0.5) * 0.24; s.lineTo(X(-0.13), y + 0.02); s.lineTo(X(-0.02), y - 0.1); }
  s.lineTo(X(-0.02), 0); return s;
}
/**
 * An alligator-clip post (docs/design/13 §11): a rubber boot in `color` with a flared foot and a grip collar, and two
 * tin-silver jaws open at the top. The gate posts of every board are these: you clip into a district. o.h = boot
 * height, o.ry = which way the jaws face, o.y = base height.
 */
export function clipPost(T, x, z, color, o = {}) {
  const h = o.h || 2.5, y = o.y || 0, l = low();
  T.foot(x, z, 1.4, 1.4);
  T.lathe([[0.64, 0], [0.68, 0.14], [0.6, 0.34], [0.5, 0.6], [0.47, h * 0.5], [0.56, h * 0.56], [0.58, h * 0.74], [0.47, h * 0.8], [0.4, h - 0.12], [0.3, h]], color, x, y, z, { pop: true, seg: l ? 10 : 18, smooth: false });
  const g = new THREE.Group(); g.position.set(x, y + h - 0.16, z); g.rotation.y = o.ry || 0; T.root.add(g);
  for (const sd of [-1, 1]) T.slab(jawShape(sd), 0.66, SILVER, sd * 0.1, 0, 0, { parent: g, rz: -sd * 0.2, bevel: 0.05, pop: true, curve: 3 });
  T.put(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 8).rotateX(Math.PI / 2), toon(CLIP.gray.shade), 0, 0.22, 0, { parent: g, cast: false });   // the hinge pin
}

/**
 * A clip-cable bridge leaving a board. edge = [x, z] on the rim, ang = outward direction (radians in x/z),
 * color = the destination's clip color, island = its ground tint. `inside` = how far the planks reach back onto
 * the board (to the gate trigger). Returns the anchor for its pill.
 */
export function clipBridge(T, k, { edge, ang, color, shade, island, label, glyph, len = 24, drop = -6, inside = 6, width = 3.6, rimY = -0.9, when = null }) {
  const u = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), v = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang));
  const E = new THREE.Vector3(edge[0], 0, edge[1]);
  const at = (d, y) => E.clone().addScaledVector(u, d).setY(y);
  // the deck path: on the board, over the rim, a gentle sag, up to the far island
  const path = new THREE.CatmullRomCurve3([at(-inside, 0.07), at(-inside * 0.5, 0.08), at(0.2, 0.12), at(len * 0.3, drop * 0.25 - 0.9), at(len * 0.65, drop * 0.6 - 0.8), at(len, drop)]);
  const plankMat = toon('#ffffff'), seam = toon(CLIP.white.shade);
  const L = path.getLength(), n = Math.floor(L / 1.05);
  const p = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    path.getPointAt(i / n, p); path.getTangentAt(i / n, t);
    const m = T.put(new THREE.BoxGeometry(width, 0.14, 0.78), i % 2 ? plankMat : seam, p.x, p.y, p.z, { cast: false });
    m.lookAt(p.clone().add(t));
  }
  // the two cables, each with a silver jaw biting the rim and a rubber boot, then off along the deck
  for (const s of [-1, 1]) {
    const off = v.clone().multiplyScalar(s * (width / 2 + 0.25));
    const pts = []; for (let i = 0; i <= 10; i++) { path.getPointAt(i / 10, p); pts.push(p.clone().add(off).setY(p.y + 0.32 + Math.sin(i / 10 * Math.PI) * 0.15)); }
    T.tube(pts, 0.2, color, { pop: true });
    for (const [d, y0, flip] of [[0, rimY, 1], [len, drop + rimY + 0.1, -1]]) {   // jaws at the board rim and at the far island
      const J = at(d, 0).add(off);
      const g = new THREE.Group(); g.position.set(J.x, 0, J.z); g.rotation.y = -ang + (flip > 0 ? 0 : Math.PI); T.root.add(g);
      const up = d === 0 ? 0.32 : drop + 0.32, dn = d === 0 ? y0 - 0.2 : drop - 1.3;
      T.block(1.5, 0.22, 0.62, SILVER, 0.1, up, 0, { parent: g, r: 0.08, pop: true });                    // top jaw
      T.block(1.5, 0.22, 0.62, SILVER, 0.1, dn, 0, { parent: g, r: 0.08 });                                // bottom jaw (under the rim)
      for (const tx of [-0.45, -0.05, 0.35]) T.cone(0.1, 0.22, SILVER, tx, up - 0.18, 0, { parent: g, rx: Math.PI, seg: 4 });
      T.put(new THREE.CylinderGeometry(0.34, 0.48, 1.5, low() ? 10 : 14).rotateZ(Math.PI / 2), toon(color), 1.4, up + 0.1, 0, { parent: g, pop: true });   // the boot
    }
  }
  // the far island: a sliver of the destination tray
  const F = at(len + 5.5, drop - 0.2), fr = (a) => ({ ry: -ang + a });
  T.put(new THREE.CylinderGeometry(7, 7, 0.3, low() ? 20 : 32), toon(island), F.x, F.y + 0.05, F.z, { cast: false });
  T.put(new THREE.CylinderGeometry(7.5, 7.2, 1.4, low() ? 20 : 32), toon(color), F.x, F.y - 0.72, F.z, { cast: false });
  T.put(new THREE.CylinderGeometry(7, 6.6, 1.0, low() ? 20 : 32), toon(shade || color), F.x, F.y - 1.8, F.z, { cast: false });
  for (const [dx, dz, sc] of [[2.5, -2.5, 0.9], [-2.2, 2.6, 0.75], [3.6, 2.0, 0.6]]) {
    const q = F.clone().addScaledVector(u, dx).addScaledVector(v, dz); q.y = F.y + 0.2;
    T.cyl(0.18 * sc, 0.22 * sc, 1.2 * sc, WOOD, q.x, q.y, q.z, { seg: 6 }); T.ball(0.95 * sc, C.green, q.x, q.y + 1.8 * sc, q.z); T.ball(0.6 * sc, C.lime, q.x + 0.4 * sc, q.y + 2.4 * sc, q.z);
  }
  { const q = F.clone().addScaledVector(u, -1.5).addScaledVector(v, -2.8); T.block(2.6, 1.6, 2.2, '#ffffff', q.x, F.y + 0.2, q.z, fr(0)); T.block(3.0, 0.5, 2.6, color, q.x, F.y + 1.75, q.z, { ...fr(0), r: 0.2 }); }
  clouds(T, [[F.x + u.x * 2, F.y - 3.2, F.z + u.z * 2, 2.4], [F.x - v.x * 6, F.y - 2.6, F.z - v.z * 6, 1.8]]);
  // its pill on the board, just inside the bridge head
  const a = new THREE.Object3D(); a.position.copy(at(-inside + 1.4, 3.3)); k.scene.add(a);
  const pin = label ? k.pin(a, `<b style="background:${color}">${glyph}</b>${label}`, 'pin-cable', { when }) : null;   // when: e.g. only as you walk up to it
  return { anchor: a, pin, path };
}

// ---------------------------------------------------------------- lesson rings (one look for every district)
// A bright toy ring-gate: an ink-outlined lime torus with white studs around a white face (a lime band + a lime
// dot, like a target: "walk in here"); done = a lime face with a white star; locked / missing = a gray ring with a
// gray padlock on a pale face. Each state is ONE vertex-colored mesh (one draw call per ring, no shader); the kit
// spins it slowly (rotation.z) and makes the next lesson breathe (scale). It leans back toward the camera so it
// reads as a round doorway from the high follow camera, not a slot.
const RING_R = 1.4, RING_Y = 1.85, RING_TILT = 0.45, CAP_Y = 3.7, TITLE_Y = 4.9;
let ringGeo = null, doneGeo = null, lockedGeo = null;
function starShape(r, inner = 0.45) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * inner : r; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  return new THREE.ShapeGeometry(s);
}
function ringGeos() {
  if (ringGeo) return;
  const l = low(), seg = l ? 20 : 40, ts = l ? 6 : 10, z = (d) => mx(0, 0, d);
  const rim = (outline, body, studA, studB) => {
    const parts = [[new THREE.TorusGeometry(RING_R, 0.29, ts, seg), outline, z(-0.12)], [new THREE.TorusGeometry(RING_R, 0.23, ts, seg), body]];   // the ink ring sits behind: a thin outline around the lime
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; parts.push([new THREE.SphereGeometry(0.13, l ? 5 : 8, l ? 3 : 6), i % 2 ? studB : studA, mx(Math.cos(a) * RING_R, Math.sin(a) * RING_R, 0.18)]); }
    return parts;
  };
  const face = (c) => [new THREE.CircleGeometry(RING_R - 0.06, seg), c, z(-0.04)];
  const band = (r0, r1, c, d) => [new THREE.RingGeometry(r0, r1, seg), c, z(d)];
  ringGeo = vcGeometry([
    ...rim(INK, C.lime, '#ffffff', CLIP.lime.hi),
    face('#ffffff'), band(RING_R - 0.3, RING_R - 0.06, CLIP.lime.hi, -0.035),
    band(0.5, 0.8, C.lime, -0.03), [new THREE.CircleGeometry(0.26, l ? 16 : 24), CLIP.lime.shade, z(-0.03)],
  ]);
  doneGeo = vcGeometry([
    ...rim(INK, C.lime, '#ffffff', CLIP.lime.hi),
    face(C.lime), band(RING_R - 0.3, RING_R - 0.06, CLIP.lime.shade, -0.035),
    [starShape(0.78), '#ffffff', z(-0.03)],
  ]);
  lockedGeo = vcGeometry([
    ...rim(CLIP.gray.deep, CLIP.gray.hi, CLIP.white.shade, CLIP.white.shade),
    face(CLIP.white.shade),
    [new THREE.BoxGeometry(0.72, 0.58, 0.24), CLIP.gray.deep, mx(0, -0.12, 0.08)],
    [new THREE.TorusGeometry(0.22, 0.07, 6, 14, Math.PI), CLIP.gray.deep, mx(0, 0.17, 0.08)],
    [new THREE.CylinderGeometry(0.07, 0.07, 0.1, 8), '#ffffff', mx(0, -0.1, 0.21, Math.PI / 2)],
  ]);
}

/**
 * Reskin the quest portals made by k.station() as toy ring-gates: a white puck with a lime top and two white
 * posts (baked into T) and the ring above it, facing the camera. The record keeps every field the kit and
 * main.js use (frame, frameDim, disc + its uHover / uDim uniforms, dark, lock, star, cap, title, center, group)
 * so states, breathing, walk-in and the lesson shots behave as before; the number and title are DOM pins.
 * `disc` is an empty holder now (the face is part of the ring mesh); its uHover (set by the kit when you are
 * near) lifts the ring a little. Rings further than `cull` from the player are hidden (draw calls).
 * Returns refresh(): call it after the kit set the states (the face and the number pin follow; ★ when done).
 */
/**
 * Where a district guide waits by ring (or pad) s: 2.4 m to its east or west, level with it, on the side away from
 * the road it hangs off (s.facing points back at the road). That keeps the guide off both ways in: the strip
 * down-screen of the ring (you walk up into it; selftest walks in from 3.4 m south) and the spur from the road.
 * The other side if a wall is there. The guide's own box is dropped first (wallAt puts it back, solid).
 */
export function guideBeside(s, terrain, guide) {
  if (guide && guide.wall) guide.wall.active = false;
  const roadX = s.pos.x + Math.sin(s.facing || 0) * 2.6, side = Math.sign(s.pos.x - roadX) || 1;
  for (const sd of [side, -side]) { const p = new THREE.Vector3(s.pos.x + sd * 2.4, s.pos.y, s.pos.z - 0.3); if (!terrain.blocked(p.x, p.z, p.y, 0.75)) return p; }
  return new THREE.Vector3(s.pos.x + side * 2.4, s.pos.y, s.pos.z - 0.3);
}

export function toyPortals(k, T, stations, { cull = 46 } = {}) {
  toyStyles(); ringGeos();
  const vc = toon('#ffffff', { vc: true });
  for (const rec of stations) {
    if (rec.kind !== 'portal') continue;
    const g = rec.group;
    for (const o of [...g.children]) {   // drop the night meshes (their canvas labels own textures)
      g.remove(o);
      o.traverse((m) => { if (m.isMesh && m.material && m.material.map && (o === rec.title || o === rec.star)) m.material.map.dispose(); });
    }
    g.rotation.y = 0;   // face the camera (the walk-in test is a radius; the lesson shot and return use this)
    const P = rec.pos;
    T.cyl(1.36, 1.5, 0.22, SILVER, P.x, P.y, P.z, { seg: 24, pop: true });   // the clip hole's plated collar (docs/design/13 §10)
    T.cyl(1.04, 1.08, 0.08, C.lime, P.x, P.y + 0.22, P.z, { seg: 24 });
    for (const s of [-1, 1]) T.block(0.36, 1.25, 0.36, '#ffffff', P.x + s * (RING_R + 0.1), P.y + 0.15, P.z + 0.15, { r: 0.1 });
    T.foot(P.x, P.z, 2.9, 1.7);
    const root = new THREE.Group(); g.add(root);
    const frame = new THREE.Mesh(ringGeo, vc), frameDim = new THREE.Mesh(lockedGeo, vc);
    for (const m of [frame, frameDim]) { m.position.y = RING_Y; m.rotation.x = -RING_TILT; m.castShadow = !low(); }
    const disc = new THREE.Object3D(); disc.material = { uniforms: { uHover: { value: 0 }, uDim: { value: 0 } } };
    const dark = new THREE.Object3D(), lock = new THREE.Object3D(), starA = new THREE.Object3D();
    const cap = new THREE.Object3D(); cap.position.y = CAP_Y;
    const title = new THREE.Object3D(); title.position.y = TITLE_Y;
    root.add(frame, frameDim, disc, dark, lock, starA, cap, title);
    Object.assign(rec, { frame, frameDim, disc, dark, lock, star: starA, cap, title, baseY: CAP_Y, toyRoot: root, center: new THREE.Vector3(P.x, P.y + RING_Y, P.z) });
    rec.pinNum = k.pin(cap, String(parseInt(rec.questId.split('-')[1], 10)), 'pin-ring', { text: true });
    rec.pinTitle = k.pin(title, (k.ctx.quests.title(rec.questId) || 'Coming soon'), 'pin-title', { text: true, when: () => rec.isNext && rec.state !== 'missing' });
  }
  const all = stations.filter((s) => s.toyRoot);
  k.onUpdate((dt, t, cam, player) => {
    for (const s of all) {
      s.toyRoot.visible = Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z) < cull;
      s.frame.position.y = RING_Y + s.disc.material.uniforms.uHover.value * 0.22;
    }
  });
  return () => {
    for (const s of all) {
      const n = parseInt(s.questId.split('-')[1], 10);
      s.frame.geometry = s.state === 'done' ? doneGeo : ringGeo;
      s.pinNum.el.dataset.state = s.isNext ? 'next' : s.state; s.pinNum.el.textContent = s.state === 'done' ? `★${n}` : String(n);
    }
  };
}

// ---------------------------------------------------------------- the Great Loop, two daylight looks
/** The Great Loop by day: locked = a broken gray trace, next = banana chevrons, lit = `lit` (the district color). */
export function styleLoop(loop, lit, next = CLIP.banana.shade) {
  const U = loop.mesh.material.uniforms;
  U.cCopper.value.set('#d3d7dc'); U.cNext.value.set(next); U.cLit.value.set(lit).multiplyScalar(0.72);
  return loop;
}

const CS = '#include <colorspace_fragment>';
/** The Great Loop as a toy trace. Shares uState / uLight with buildLoop's material, so setState / lightUp drive it. */
function toyLoopMaterial(old, lit, n) {
  const L = CLIP[lit] || CLIP.banana;
  return new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uState: old.uniforms.uState, uLight: old.uniforms.uLight,
      cLit: { value: new THREE.Color(L.base) }, cHi: { value: new THREE.Color('#ffffff') }, cNext: { value: new THREE.Color(CLIP.lime.base) },
      cOff: { value: new THREE.Color(CLIP.gray.hi) }, cEdge: { value: new THREE.Color(CLIP.gray.base) }, cInk: { value: new THREE.Color(INK) } },
    vertexShader: `attribute float aSeg; attribute float aU; attribute float aD; varying float vSeg; varying float vU; varying float vD; varying float vX;
      void main(){ vSeg=aSeg; vU=aU; vD=aD; vX=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */`
      uniform float uState[${n}]; uniform float uLight[${n}]; uniform float uTime; uniform vec3 cLit,cHi,cNext,cOff,cEdge,cInk;
      varying float vSeg; varying float vU; varying float vD; varying float vX;
      void main(){
        int i=int(vSeg+0.5); float st=0.0; float li=0.0;
        for(int k=0;k<${n};k++){ if(k==i){ st=uState[k]; li=uLight[k]; } }
        float e=abs(vX-0.5)*2.0; vec3 c;
        if(st>1.5 && vU<=li+0.001){
          float flow=fract(vD*0.15-uTime*0.8);
          c=mix(cLit,cHi,0.75*smoothstep(0.0,0.08,flow)*(1.0-smoothstep(0.08,0.2,flow)));
          if(e>0.8) c=cInk;
        } else if(st>0.5){
          float chev=fract(vD*0.5-e*0.4-uTime*0.9);
          c=mix(cOff,cNext,step(0.5,chev));
          if(e>0.8) c=cInk;
        } else {
          if(fract(vD*0.4)>0.62 || e>0.34) discard;
          c=cEdge;
        }
        gl_FragColor=vec4(c,1.0);
        ${CS}
      }`,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}
/** The Great Loop as a toy trace on the subject trays: swaps buildLoop's material for toyLoopMaterial (same uniforms). */
export function toyLoop(loop, clip) {
  const old = loop.mesh.material; loop.mesh.material = toyLoopMaterial(old, clip, loop.segments); old.dispose();
  return loop;
}

/** An open half-pipe along `curve` (radius r): the slide. Inside and outside both draw (one DoubleSide mesh). */
export function chuteGeometry(curve, r = 1.1, n = 100, m = 10) {
  const pos = [], idx = [], up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, p); curve.getTangentAt(i / n, t);
    s.crossVectors(t, up).normalize(); d.crossVectors(s, t).normalize().negate();   // d points down-ish
    for (let j = 0; j <= m; j++) { const a = (j / m) * Math.PI; const q = p.clone().addScaledVector(s, Math.cos(a) * r).addScaledVector(d, Math.sin(a) * r); pos.push(q.x, q.y, q.z); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** The two rims of the chute (for rails). */
export function chuteRims(curve, r = 1.1, n = 40) {
  const up = new THREE.Vector3(0, 1, 0), out = [[], []], p = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { curve.getPointAt(i / n, p); curve.getTangentAt(i / n, t); s.crossVectors(t, up).normalize(); out[0].push(p.clone().addScaledVector(s, r)); out[1].push(p.clone().addScaledVector(s, -r)); }
  return out;
}

/** A thick curved wall: the ring between r0 and r1 from angle a0 to a1 (x = r cos a, z = r sin a), h tall. */
export function arcWall(r0, r1, a0, a1, h, seg = 16) {
  const sh = new THREE.Shape();
  for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg; const x = Math.cos(a) * r1, y = -Math.sin(a) * r1; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
  for (let i = seg; i >= 0; i--) { const a = a0 + (a1 - a0) * i / seg; sh.lineTo(Math.cos(a) * r0, -Math.sin(a) * r0); }
  return new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 1 }).rotateX(-Math.PI / 2);
}

/** A round tray: a pillowy rim (lathe) in `color`, a darker underside. */
export function roundTray(T, R, color, shade) {
  const l = low(), seg = l ? 48 : 80;
  const prof = [[0, -1.5], [R + 0.3, -1.5], [R + 0.7, -1.3], [R + 0.85, -0.85], [R + 0.78, -0.35], [R + 0.5, -0.06], [R + 0.05, 0.0], [0, 0.0]].map(([x, y]) => new THREE.Vector2(x, y));
  T.put(new THREE.LatheGeometry(prof.reverse(), seg), toon(color), 0, -0.02, 0, { cast: false });
  T.put(new THREE.CylinderGeometry(R + 0.2, R - 1.2, 1.2, seg), toon(shade), 0, -2.0, 0, { cast: false });
}

// ---------------------------------------------------------------- a subject district as a toy tray
// Story Harbor and Spark Works. The same bones and the SAME data out as the night districts' old template (an arrival gate back
// to the Junction, the Great Loop from the gate past 10 lesson stations and back, a guide who waits by the next open
// lesson, a side-quest character, touchable instruments, sparks, landmarks; station positions + facings, spots,
// entries, stationOrder, the gate trigger and terrain all computed exactly as there), drawn as a toy tray in the sky:
//   - a tray in the district's clip color with a raised rim; the board top is one painted canvas (ground tint,
//     the loop's road = a white board with gray circuit traces, the Makey board grammar of docs/design/13 §10:
//     a red pad where the clip bridge lands, a plated clip hole + stub trace at every lesson stop, a silkscreen
//     outline); clouds under and around it;
//   - the Great Loop as a toy trace on that road (toyLoop); quest portals as the shared lime ring-gates;
//   - the gate as a red alligator-clip cable bridge leaving the front edge toward the Junction;
//   - static props baked by toySet() PER 30 m CELL, so the follow camera only draws the cells it can see.
//
//   buildSubjectTray(ctx, { id, pathway, title, glyph, mood, gate, stations, guide, side, instruments, sparks,
//     spots, base, extraBlock, land, isLand, camera, paint(P, h), set(T, h, k), landmarks(k, ctx, T, h), scatter(h) })
const HALF = 60;
export function buildSubjectTray(ctx, cfg) {
  toyStyles();
  const D = DISTRICTS[cfg.id], CL = CLIP[D.clip], low = Q.tier === 'low';
  const half = HALF;
  const k = makeWorld(ctx, {
    id: cfg.id, title: cfg.title, mood: cfg.mood || cfg.id,
    camera: { ...BIG_TRAY, ...cfg.camera },
    terrain: { extraBlock: (x, z, y) => Math.abs(x) > half - 0.5 || Math.abs(z) > half - 0.5 || (cfg.extraBlock ? cfg.extraBlock(x, z, y) : false), base: cfg.base },
  });
  const { scene, terrain } = k;
  const T = toySet(), G = toySet();   // T: props (baked per cell) · G: the tray itself
  const rng = mulberry(cfg.seed || 7);
  const reserved = [], keepOut = [];
  const [gx, gz, gyaw] = cfg.gate;
  const fwd = new THREE.Vector3(Math.sin(gyaw), 0, Math.cos(gyaw)), side = new THREE.Vector3(fwd.z, 0, -fwd.x);

  // the loop curve first: its road is painted under it (same points as the template)
  const gatePt = new THREE.Vector3(gx, 0, gz).addScaledVector(fwd, 2.5);
  const loopPts = [gatePt, ...cfg.stations.map(([x, z]) => new THREE.Vector3(x, 0, z)), gatePt.clone().addScaledVector(side, 0.01)];
  const roadPts = new THREE.CatmullRomCurve3(loopPts.map((p) => p.clone()), false, 'centripetal').getSpacedPoints(220);
  const isLand = cfg.isLand || (() => true);

  const lawns = [];
  const h = {
    T, G, k, ctx, rng, low, D, CL, roadPts, lawns,
    /** A lime lawn painted on the board (under the roads): x, z = its center. */
    lawn(x, z, w, d, color = C.lime) { lawns.push([x - w / 2, z - d / 2, w, d, color]); },
    /** Keep scattered props out of this rectangle. */
    reserve(x0, x1, z0, z1) { reserved.push([x0, x1, z0, z1]); },
    wall: (...a) => terrain.wall(...a),
    /** Free for a scattered prop of radius r: on land, off the roads, clear of pads / spots / landmarks. */
    free(x, z, r = 1) {
      if (Math.abs(x) > half - 2.5 - r || Math.abs(z) > half - 2.5 - r || !isLand(x, z, r)) return false;
      for (const [x0, x1, z0, z1] of reserved) if (x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r) return false;
      for (const p of roadPts) if ((p.x - x) ** 2 + (p.z - z) ** 2 < (r + 2.4) ** 2) return false;
      for (const p of keepOut) if ((p.x - x) ** 2 + (p.z - z) ** 2 < (r + 4.2) ** 2) return false;
      return true;
    },
    sign(text, x, y, z, cls = `pin-sign st-${D.clip}`, when = null) { const a = new THREE.Object3D(); a.position.set(x, y, z); scene.add(a); return k.pin(a, text, cls, { text: true, when }); },
    /** True while the player is within r of (x, z): for words that only show when you walk up (docs/design/13 §9). */
    near: (x, z, r) => () => !!ctx.player && Math.hypot(ctx.player.pos.x - x, ctx.player.pos.z - z) < r,
    /** A lesson place's name: shows only when you walk up to it (the wide view stays quiet). */
    placeSign(text, x, y, z, r = 13, cls = 'pin-sign st-white') { return h.sign(text, x, y, z, cls, h.near(x, z, r)); },
    calm: () => ctx.save.settings().motion === 'reduced',
    /** A small animated prop baked into its own group at (x, y, z): 1 draw call (2 with pops). */
    anim(x, y, z, build) { const grp = new THREE.Group(); grp.position.set(x, y, z); const S = toySet(); build(S, grp); S.finish(grp); scene.add(grp); return grp; },
    tree(x, z, s = 1, top = C.green, hi = C.lime) {
      T.foot(x, z, 1.7 * s, 1.7 * s);
      T.cyl(0.2 * s, 0.26 * s, 1.3 * s, WOOD, x, 0, z, { seg: 7 });
      T.ball(1.05 * s, top, x, 2.0 * s, z, { sway: 1 }); T.ball(0.7 * s, hi, x + 0.55 * s, 2.75 * s, z + 0.25 * s, { sway: 1.5 }); T.ball(0.55 * s, hi, x - 0.6 * s, 2.5 * s, z + 0.3 * s, { sway: 1.5 });   // the crowns drift in the breeze, as in the Junction (MEDIUM+)
      terrain.wall(x - 0.4 * s, x + 0.4 * s, z - 0.4 * s, z + 0.4 * s, 2.5 * s, { round: true });
    },
    lolly(x, z, s = 1, color = C.green) {
      T.foot(x, z, 1.3 * s, 1.3 * s);
      T.cyl(0.12 * s, 0.14 * s, 1.6 * s, '#ffffff', x, 0, z, { seg: 6 }); T.ball(0.85 * s, color, x, 2.2 * s, z);
      terrain.wall(x - 0.3 * s, x + 0.3 * s, z - 0.3 * s, z + 0.3 * s, 2.5 * s, { round: true });
    },
    bush(x, z, s = 1, c1 = C.green, c2 = CLIP.green.hi) { T.ball(0.62 * s, c1, x, 0.45 * s, z); T.ball(0.48 * s, c2, x + 0.45 * s, 0.38 * s, z + 0.2); T.foot(x, z, 1.4 * s, 1.2 * s); terrain.wall(x - 0.5 * s, x + 0.5 * s, z - 0.5 * s, z + 0.5 * s, 0.9, { round: true }); },
    flower(x, z, c) { T.cyl(0.05, 0.05, 0.4, C.green, x, 0, z, { seg: low ? 3 : 4, cast: false }); T.put(new THREE.SphereGeometry(0.2, low ? 5 : 6, low ? 3 : 10), toon(c), x, 0.5, z); },   // a few pixels wide: 5 × 3 on LOW
    lamp(x, z, head = C.banana, wall = true) {
      lamp(T, x, z, 0, head, 4.2);
      if (wall) terrain.wall(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 8, { round: true });
    },
    cloud(x, y, z, s, set = G) {
      const m = toon('#ffffff', { basic: true });
      for (const [dx, dy, dz, r] of [[0, 0, 0, 1], [1.1, -0.15, 0.2, 0.78], [-1.05, -0.2, 0.1, 0.72], [0.3, 0.2, -0.8, 0.7], [2.0, -0.35, 0, 0.5]].slice(0, low ? 3 : 5))   // 3 puffs on LOW, like clouds()
        set.put(new THREE.SphereGeometry(r * s, low ? 9 : 12, low ? 6 : 8), m, x + dx * s, y + dy * s, z + dz * s, { cast: false });
    },
  };

  // ---------------- the tray: floor, land plate (painted top), raised rim, clouds
  const [lx0, lx1, lz0, lz1] = cfg.land || [-half, half, -half, half];
  G.put(roundedBoxGeometry(half * 2 + 1.0, 1.4, half * 2 + 1.0, 0.6, low ? 1 : 2), toon(CL.shade), 0, -1.4, 0, { cast: false });
  G.put(new THREE.BoxGeometry(lx1 - lx0, 0.7, lz1 - lz0), toon(D.ground), (lx0 + lx1) / 2, -0.355, (lz0 + lz1) / 2, { cast: false });
  const RW = 1.6, RH = 1.15, RB = -0.75;
  for (const s of [-1, 1]) {
    G.put(roundedBoxGeometry(half * 2 + RW * 2, RH, RW, 0.5, low ? 1 : 2), toon(CL.base), 0, RB + RH / 2, s * (half + RW / 2), { cast: false });
    G.put(roundedBoxGeometry(RW, RH, half * 2, 0.5, low ? 1 : 2), toon(CL.base), s * (half + RW / 2), RB + RH / 2, 0, { cast: false });
  }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) G.cyl(0.5, 0.5, 0.3, '#ffffff', x * (half + RW / 2), RB + RH, z * (half + RW / 2), { seg: 12, cast: false });
  const NC = low ? 12 : 24; for (let i = 0; i < NC; i++) { const a = (i / NC) * Math.PI * 2 + rng() * 0.2, r = half + 9 + rng() * 9; h.cloud(Math.cos(a) * r, -6 - rng() * 5, Math.sin(a) * r, 2.2 + rng() * 1.6); }

  // ---------------- the gate: a red clip-cable bridge off the front edge, toward the Junction
  for (const s of [-1, 1]) { const p = new THREE.Vector3(gx, 0, gz).addScaledVector(side, s * 2.9); terrain.wall(p.x - 0.5, p.x + 0.5, p.z - 0.5, p.z + 0.5, 7, { round: true }); }   // the turned clip posts
  {
    const red = C.red;
    for (const s of [-1, 1]) {   // posts: red clip boots, silver jaws on top
      clipPost(T, gx + s * 2.9, gz, red, { h: 2.5, ry: Math.PI / 2 });
    }
    const arch = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * (i / 14); arch.push([gx - Math.cos(a) * 2.9, 3.4 + Math.sin(a) * 1.5, gz]); }
    T.tube(arch, 0.17, red);
    let i = 0;
    for (let z = gz + 1.6; z < half + 14; z += 1.15, i++) {
      const y = z < half - 0.2 ? 0 : -(z - half) * 0.24;
      T.block(4.0, 0.22, 0.85, i % 2 ? '#ffffff' : CLIP.white.shade, gx, y - 0.22, z, { r: 0.06, cast: false });
    }
    for (const s of [-1, 1]) {
      const x = gx + s * 2.3;
      T.tube([[gx + s * 2.9, 1.2, gz + 0.5], [x, 1.1, gz + 3], [x, 0.95, half - 1.5], [x, 1.0, half + 0.6], [x, -0.5, half + 7], [x, -2.6, half + 14]], 0.17, red);
      T.block(0.65, 0.3, 1.3, SILVER, x, 0.45, half + 0.8, { r: 0.1, pop: true }); T.block(0.65, 0.3, 1.3, SILVER, x, -1.05, half + 0.8, { r: 0.1 });
    }
    h.cloud(gx - 2, -4.2, half + 14, 2.4, T); h.cloud(gx + 3.4, -4.8, half + 15, 2.0, T);
    const a = new THREE.Object3D(); a.position.set(gx, 4.6, gz + 2.2); scene.add(a);   // just down-screen of the arch: clear of the player arriving above it
    k.pin(a, '★ TO THE JUNCTION', 'st-bridge', { text: true, when: h.near(gx, gz, 5.2) });   // only as you walk back to it: arriving, the next ring is the loud thing
    h.reserve(gx - 4.8, gx + 4.8, gz - 1.5, half);
  }
  for (const sd of [-1, 1]) { const p = new THREE.Vector3(gx, 0, gz).addScaledVector(fwd, 4).addScaledVector(side, sd * 4.2); h.lamp(p.x, p.z, CL.base, false); terrain.wall(p.x - 0.25, p.x + 0.25, p.z - 0.25, p.z + 0.25, 5, { round: true }); }
  const plazaAt = new THREE.Vector3(gx, 0, gz).addScaledVector(fwd, 8);
  h.reserve(plazaAt.x - 7.5, plazaAt.x + 7.5, plazaAt.z - 7.5, plazaAt.z + 7.5);
  // (no district-name sign by the gate: the header band already says where you are — docs/design/13 §9)

  // ---------------- the loop + stations (exactly the template's math), then the toy skins
  const loop = toyLoop(k.loop(loopPts, { accent: CL.base, width: 1.2, samplesPerSeg: 28 }), D.clip);
  const order = Array.from({ length: 10 }, (_, i) => `${cfg.pathway}-${String(i + 1).padStart(2, '0')}`);
  const stations = order.map((id, i) => {
    const p = loop.pointAt(i, 1);
    const tan = loop.curve.getTangent(Math.min(1, (i + 1) / 11));
    const off = new THREE.Vector3(tan.z, 0, -tan.x).normalize().multiplyScalar(2.6 * (i % 2 ? 1 : -1));
    const pos = p.clone().add(off); pos.y = 0;
    const facing = Math.atan2(-off.x, -off.z);
    const rec = k.station(id, pos, { facing });
    rec.anchor = pos.clone(); rec.facing = facing;
    return rec;
  });
  h.lands = stations.map((s, i) => { const p = loop.pointAt(i, 1); return [[p.x, p.z], [s.pos.x, s.pos.z]]; });   // each stop is a clip hole wired to the loop (painted)
  const spotOf = (s) => s.pos.clone().addScaledVector(new THREE.Vector3(-Math.sin(s.facing), 0, -Math.cos(s.facing)), -4);
  const spawnPos = new THREE.Vector3(gx, 0, gz).addScaledVector(fwd, 6);
  for (const s of stations) keepOut.push(s.pos, spotOf(s), s.pos.clone().add(new THREE.Vector3(0, 0, 3.4)));
  keepOut.push(spawnPos, ...Object.values(cfg.spots || {}).map((s) => s.pos));
  const ringRefresh = toyPortals(k, T, stations);

  // ---------------- guide, side quest, instruments, sparks
  const guide = k.npc({ who: cfg.guide.who, at: stations[0].pos.clone().add(new THREE.Vector3(1.8, 0, 1.8)), bark: [], scale: 1.15 });
  guide.talk = () => {
    const next = order.find((id) => !ctx.save.isDone(id));
    ctx.say(cfg.guide.lines(next, ctx).map((text) => ({ who: cfg.guide.who, text })), { [cfg.guide.who]: guide.char });
  };
  const placeGuide = () => {
    const i = Math.max(0, order.findIndex((id) => !ctx.save.isDone(id)));
    const s = stations[i === -1 ? 9 : i];
    const to = guideBeside(s, terrain, guide);
    guide.char.position.copy(to); guide.pos.copy(to); guide.wallAt(to); guide.bubble.position.set(to.x, to.y + 2.75, to.z); guide.baseY = to.y + 2.75;
  };
  if (cfg.side) {
    const [sx, sz] = cfg.side.at;
    // its "!" waits until you walk up while the district's ten rings are unfinished (the Lot's rule, docs/design/13 §8)
    k.npc({ who: cfg.side.who, at: new THREE.Vector3(sx, 0, sz), yaw: cfg.side.yaw || 0, bark: cfg.side.bark || [], sideQuest: cfg.side.sideQuest, scale: 1.2, bangWhen: () => !k.stations.some((st) => st.state === 'open' || st.state === 'locked') });
    h.reserve(sx - 1.6, sx + 1.6, sz - 1.6, sz + 1.6);
  }
  for (const ins of cfg.instruments || []) {
    const [x, y, z] = ins.at;
    const marker = new THREE.Object3D(); marker.position.set(x, y, z); scene.add(marker);
    if (ins.build) ins.build(T, h, x, y, z);
    k.touchable(marker, { key: ins.key || 'space', at: new THREE.Vector3(x, y + 0.5, z), capY: ins.capY || 1.6, radius: ins.radius || 2.6, label: ins.label, onUse: () => ins.onUse(ctx) });
    if (ins.solid) terrain.wall(x - ins.solid, x + ins.solid, z - ins.solid, z + ins.solid, 1.2);
    h.reserve(x - 2, x + 2, z - 2, z + 2);
  }
  k.sparks((cfg.sparks || []).map((p) => new THREE.Vector3(...p)));

  // ---------------- the district's set + landmarks (station tweaks), then the scatter
  if (cfg.set) cfg.set(T, h, k);
  if (cfg.landmarks) cfg.landmarks(k, ctx, T, h);
  if (cfg.scatter) cfg.scatter(h);
  const topMesh = G.put(new THREE.PlaneGeometry(lx1 - lx0, lz1 - lz0).rotateX(-Math.PI / 2), toon('#ffffff', { map: groundTexture(cfg, D, roadPts, [lx0, lx1, lz0, lz1], h) }), (lx0 + lx1) / 2, 0, (lz0 + lz1) / 2, { cast: false });
  topMesh.receiveShadow = true;
  if (!low) G.finish(scene);
  else {   // LOW: the same bake, minus the cloud puffs' hidden insides (dropUnseen)
    const balls = solidBalls(new Map([[0, G]])), tmp = new THREE.Group(), vcB = toon('#ffffff', { basic: true, vc: true }), vc = toon('#ffffff', { vc: true });
    G.finish(tmp);
    for (const m of [...tmp.children]) { if (m.isMesh && (m.material === vcB || m.material === vc)) m.geometry = dropUnseen(m.geometry, half, false, balls); scene.add(m); }
  }
  bakeCells(T, scene, 30, { cellX: 30, cellZ: 30, half });
  // the horizon beyond the board edge (one unlit mesh; docs/design/13 §12): the bridge's way out is kept clear
  horizon(scene, { id: cfg.id, box: [-half, half, -half, half], motif: cfg.horizon || { storyharbor: 'sails', sparkworks: 'cells' }[cfg.id] || 'keys', seed: (cfg.seed || 7) * 13, y: cfg.id === 'storyharbor' ? -2.7 : undefined, gaps: [8, 20, 32, 44].map((d) => [gx - fwd.x * d, gz - fwd.z * d]) });

  let gateCool = 3;
  k.onUpdate((dt, t, cam, player) => {
    gateCool = Math.max(0, gateCool - dt);
    const d = Math.hypot(player.pos.x - gx, player.pos.z - gz);
    if (d < 1.8 && gateCool === 0 && ctx.mode() === 'world') { gateCool = 3; ctx.travel('junction', cfg.id); }
  });

  const entry = new THREE.CatmullRomCurve3([
    new THREE.Vector3(gx, 9, gz).addScaledVector(fwd, -14), new THREE.Vector3(gx, 3, gz).addScaledVector(fwd, -4),
    new THREE.Vector3(gx, 0.5, gz).addScaledVector(fwd, 2), spawnPos.clone().setY(0.05),
  ]);
  return k.finish({
    spawn: { pos: spawnPos, yaw: gyaw + Math.PI },
    spots: { gate: { pos: spawnPos, yaw: gyaw + Math.PI }, ...Object.fromEntries(stations.map((s, i) => [`s${i + 1}`, { pos: spotOf(s), yaw: s.facing }])), ...(cfg.spots || {}) },
    entries: { default: entry, junction: entry },
    stationOrder: order,
    hint: () => {
      const next = order.find((id) => !ctx.save.isDone(id));
      if (!next) return `${cfg.title} is all lit up! Go back to the Junction through the gate.`;
      return ctx.quests.state(next) === 'missing' ? 'The next lesson here is still being built. Look for sparks and things to touch!' : `Follow the white road to lime ${(k.stations.find((st) => st.questId === next) || {}).kind === 'pad' ? 'circle' : 'ring'} ${parseInt(next.slice(-2), 10)}.`;
    },
    onRefresh: () => {
      placeGuide();
      ringRefresh();
      if (cfg.onRefresh) cfg.onRefresh(k, ctx);
    },
    more: { order, guide, district: cfg },
    onEnter: () => {
      if (!ctx.save.hasSeen('intro:' + cfg.id) && !ctx.testing && cfg.intro) {
        ctx.save.markSeen('intro:' + cfg.id);
        ctx.say(cfg.intro.map((text) => ({ who: cfg.guide.who, text })), { [cfg.guide.who]: guide.char });
      }
    },
  });
}

/**
 * Bake a toy set per `cell`-sized square (by each top-level part's center): the camera draws only the cells it sees.
 * LOW (the Chromebook draw budget: ≤ 80 calls while walking, docs/qa/2026-12-02-playtest-4.md P1-5): the follow camera
 * sees most of a tray at once, and each cell cost 2–3 calls. There only the opaque toy parts stay per cell
 * (`lowCells.cellX` × `lowCells.cellZ`, for culling); the ink outlines and every textured / transparent /
 * double-sided part merge into ONE mesh per material for the whole tray, and dropUnseen strips the triangles no camera
 * can see. Same materials, same visible geometry: nothing looks different, only fewer draw calls and triangles.
 */
function bakeCells(T, scene, cell, lowCells = null) {
  T.root.updateMatrixWorld(true);
  const lowTier = Q.tier === 'low' && lowCells;
  const cx = lowTier ? lowCells.cellX : cell, cz = lowTier ? lowCells.cellZ : cell;
  const sets = new Map(), box = new THREE.Box3(), c = new THREE.Vector3();
  const get = (x, z) => { const key = `${Math.floor(x / cx)},${Math.floor(z / cz)}`; let s = sets.get(key); if (!s) { s = toySet(); s.root.userData.cellSet = s; sets.set(key, s); } return s; };
  for (const child of [...T.root.children]) { box.setFromObject(child); box.getCenter(c); get(c.x, c.z).root.attach(child); }
  if (!lowTier) {
    for (const m of T.pops) { let o = m; while (o.parent && !o.parent.userData.cellSet) o = o.parent; if (o.parent) o.parent.userData.cellSet.pops.push(m); }
    for (const s of sets.values()) s.finish(scene);
  } else {
    const live = T.pops.filter((m) => { for (let o = m; o; o = o.parent) if (o.userData.cellSet) return true; return false; });
    if (live.length) { const o = outlineMesh(live); o.geometry = dropUnseen(o.geometry, lowCells.half, true, null, lowCells.floor); scene.add(o); }   // every ink outline of the tray: one mesh
    const tmp = new THREE.Group(), vcMat = toon('#ffffff', { vc: true }), byMat = new Map();
    const balls = solidBalls(sets);
    for (const s of sets.values()) s.finish(tmp);
    for (const m of [...tmp.children]) {
      if (m.isMesh && m.material === vcMat) m.geometry = dropUnseen(m.geometry, lowCells.half, false, balls, lowCells.floor);
      if (!m.isMesh || m.material === vcMat) { scene.add(m); continue; }   // the opaque toy parts stay per strip (culling)
      (byMat.get(m.material) || byMat.set(m.material, []).get(m.material)).push(m);
    }
    for (const [mt, ms] of byMat) {
      const one = ms.length === 1 ? ms[0] : new THREE.Mesh(mergeGeometries(ms.map((m) => m.geometry)), mt);
      one.renderOrder = ms[0].renderOrder; one.receiveShadow = ms[0].receiveShadow; one.castShadow = ms[0].castShadow;
      scene.add(one);
      if (one !== ms[0]) for (const m of ms) m.geometry.dispose();
    }
  }
  const B = toySet(); B.feet.push(...T.feet); B.finish(scene, { contact: true });   // LOW blob shadows: one mesh for the whole tray (1 draw call, not 1 per cell)
}

/**
 * LOW only: drop the triangles of a baked (non-indexed, world-space) geometry that no camera can ever see, so the
 * triangle budget goes to what is on screen: faces on the board that point down at ground level (the bottoms of things
 * standing on it) or are flat undersides lower than 1 m (every camera in a tray is well above that), faces wholly
 * under the board top or the water (y < -0.34) inside
 * the tray (`half`), and faces wholly inside a solid opaque ball of the same bake (`balls`: a trunk's top inside its
 * crown, the hidden half of a crown's second puff, a stem's tip inside its flower). For an outline hull (BackSide,
 * `hull`) only the second rule applies. Nothing visible changes.
 */
function dropUnseen(geo, half, hull, balls = null, floor = -0.34) {
  const pos = geo.attributes.position, n = pos.count, keep = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const inside = (p, q, r) => {
    const list = balls.grid.get(balls.key(p.x, p.z));
    if (list) for (const s of list) if (p.distanceToSquared(s.c) < s.r2 && q.distanceToSquared(s.c) < s.r2 && r.distanceToSquared(s.c) < s.r2) return true;
    return false;
  };
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    const inTray = Math.max(Math.abs(a.x), Math.abs(b.x), Math.abs(c.x), Math.abs(a.z), Math.abs(b.z), Math.abs(c.z)) < half - 0.5;
    const top = Math.max(a.y, b.y, c.y);
    if (inTray && top < floor) continue;                                   // under the board / the water
    if (balls && inside(a, b, c)) continue;                                // inside a solid ball
    if (!hull && inTray && top < 1.0) {                                    // a bottom face on (or just above) the board
      e1.subVectors(b, a); e2.subVectors(c, a); e1.cross(e2);
      const len = e1.length(), ny = len > 0 ? e1.y / len : 0;
      if (ny < -0.999 || (top < 0.12 && ny < -0.5)) continue;              // flat undersides below 1 m; any downward face at ground level
    }
    keep.push(i);
  }
  if (keep.length * 3 === n) return geo;
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const sz = attr.itemSize, src = attr.array, dst = new src.constructor(keep.length * 3 * sz);
    keep.forEach((i, j) => dst.set(src.subarray(i * sz, (i + 3) * sz), j * 3 * sz));
    out.setAttribute(name, new THREE.BufferAttribute(dst, sz, attr.normalized));
  }
  geo.dispose();
  return out;
}

/**
 * The solid balls of a bake (closed, opaque, untextured, front-sided spheres) as world-space spheres of their
 * INSCRIBED radius (the faceted mesh is fully outside it), in a 4 m grid. Used by dropUnseen.
 */
function solidBalls(sets) {
  const grid = new Map(), key = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (const set of sets.values()) set.root.traverse((m) => {
    if (!m.isMesh || m.geometry.type !== 'SphereGeometry') return;
    const g = m.geometry.parameters, mt = m.material;
    if (g.phiLength < Math.PI * 2 - 1e-3 || g.thetaStart > 1e-3 || g.thetaLength < Math.PI - 1e-3) return;
    if (mt.map || mt.transparent || mt.side !== THREE.FrontSide || !(mt.isMeshToonMaterial || mt.isMeshBasicMaterial)) return;
    m.matrixWorld.decompose(p, q, s);
    const r = g.radius * Math.min(s.x, s.y, s.z) * Math.cos(Math.PI / g.widthSegments) * Math.cos(Math.PI / g.heightSegments) * 0.98;
    const ball = { c: p.clone(), r2: r * r };
    for (let x = Math.floor((p.x - r) / 4); x <= Math.floor((p.x + r) / 4); x++) for (let z = Math.floor((p.z - r) / 4); z <= Math.floor((p.z + r) / 4); z++) {
      const k = `${x},${z}`; (grid.get(k) || grid.set(k, []).get(k)).push(ball);
    }
  });
  return { grid, key };
}

/** LOW only: bake a whole-tray toy set the way buildSubjectTray does (cells for culling, merged outlines, dropUnseen). */
export function bakeTrayLow(T, scene, half, floor = -0.34) { bakeCells(T, scene, 30, { cellX: 30, cellZ: 30, half, floor }); }

/** Paint the board top: ground tint, faint traces, the loop road (white board, gray traces), the district's paint. */
function groundTexture(cfg, D, roadPts, [x0, x1, z0, z1], h) {
  const px = Q.tier === 'low' ? 8 : 13, w = x1 - x0, d = z1 - z0;
  return canvasTex(Math.round(w * px), Math.round(d * px), (g) => {
    g.scale(px, px); g.translate(-x0, -z0);
    g.fillStyle = D.ground; g.fillRect(x0, z0, w, d);
    boardMask(g, x0, z0, w, d, D, { seed: cfg.seed || 7 });   // the solder mask: two quiet tones and copper traces (docs/design/13 §11)
    matFinish(g, x0, z0, w, d, D.trace + '70');   // the calm mat (docs/design/13)
    const P = {
      g, px, D,
      /** A white road board along [[x, z]…] with two gray circuit traces. */
      road(pts, wd = 3.4) {
        const line = (c, lw, dz = 0) => { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z + dz) : g.moveTo(x, z + dz))); g.stroke(); };
        lift(g, px, true, 'rgba(90,90,70,.28)'); line(CLIP.white.shade, wd, 0.18); lift(g, px, false); line('#ffffff', wd); line(CLIP.gray.base, wd - 0.8); line('#ffffff', wd - 1.14);
      },
      trace: (pts, c = CLIP.gray.base, lw = 0.17) => trace(g, pts, c, lw),
      via: (x, z, rr = 0.3, c = SILVER, hole = CLIP.gray.deep) => via(g, x, z, rr, c, hole),   // a plated via: tin-silver ring, dark hole
      star: (x, z, rr, c) => { g.fillStyle = c; star(g, x, z, rr); },
      disc(x, z, rr, c) { g.fillStyle = c; g.beginPath(); g.arc(x, z, rr, 0, 7); g.fill(); },
      ring(x, z, rr, c, lw) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(x, z, rr, 0, 7); g.stroke(); },
      rect(x, z, ww, dd, c) { g.fillStyle = c; g.fillRect(x, z, ww, dd); },
      /** A Makey pad (a plaza): red mask, white silkscreen ring, tin-silver rim. o.fill / o.ring as boardPad. */
      pad: (x, z, rr, o) => boardPad(g, x, z, rr, px, o),
      /** A plated silver land (a clip hole). */
      land: (x, z, rr) => boardLand(g, x, z, rr, px),
      text(t, x, z, size, c, rot = 0) { g.save(); g.translate(x, z); g.rotate(rot); g.scale(1 / px, 1 / px); g.fillStyle = c; g.font = `400 ${Math.round(size * px)}px Bungee`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 0); g.restore(); },
    };
    for (const [lx, lz, lw, ld, c] of h.lawns) {
      const rr = Math.min(1.4, lw / 3, ld / 3), box = (dz, col) => { g.fillStyle = col; g.beginPath(); g.roundRect(lx, lz + dz, lw, ld, rr); g.fill(); };
      box(0.22, CLIP.lime.shade); box(0, c);
    }
    if (cfg.paintUnder) cfg.paintUnder(P, h);
    if (!cfg.land) boardEdge(g, x0, z0, w, d);   // the board outline (silkscreen), where the land fills the tray
    boardEarth(g, x0 + 6, x1 - 6, z1 - 3.3, px);   // the EARTH strip along the near edge (the bridge crosses it)
    P.road(roadPts.map((p) => [p.x, p.z]));
    for (const [a, b] of h.lands || []) boardStub(g, a, b, 1.3, px);
    if (cfg.paint) cfg.paint(P, h);
    for (const [, b] of h.lands || []) boardLand(g, b[0], b[1], 1.95, px);
  });
}

export function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
