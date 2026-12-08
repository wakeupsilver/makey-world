// THROWAWAY character lab (docs/design/10-OVERWORLD-CHARACTER.md). Nothing in the game imports this folder.
//
// rig.js — the cheap toy rig every candidate walker is built on:
//   * ONE SkinnedMesh for the whole body (vertex colors × one small canvas texture that holds the crew face),
//   * ONE SkinnedMesh for the ink outline (the toybox inverted hull, sharing the skeleton),
//   * the usual blob shadow                                             → 3 draw calls, whatever the pose,
//   * (+1 only while a building hides you: the x-ray silhouette, off by default).
// Parts are rigid (each vertex follows one bone) except where a part gives a `skin` function (the cable tail).
// Colors are tokens ('crew', 'crewShade', 'crewHi', 'cable', 'cableShade') or hex, so the crew color and the
// district cable color can change at run time by rewriting a few vertex colors (no new materials).
import * as THREE from 'three';
import { toonRamp, inkMat, blobShadow, roundedBoxGeometry } from '../js/engine/toybox.js';
import { CLIP, INK } from '../js/engine/clip-palette.js';

export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOut = (u) => 1 - (1 - u) * (1 - u);
const easeOut3 = (u) => 1 - (1 - u) ** 3;
const easeInOut = (u) => u * u * (3 - 2 * u);

// ------------------------------------------------------------------------------------------------ geometry
const KEEP = ['position', 'normal', 'uv'];
function strip(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (!KEEP.includes(k)) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
/** The toybox inverted hull: the part scaled out by `grow` on every side about its own middle. */
function grown(g0, grow) {
  const g = g0.clone(); g.computeBoundingBox();
  const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
  g.translate(-c.x, -c.y, -c.z);
  g.scale((s.x + 2 * grow) / Math.max(s.x, 0.01), (s.y + 2 * grow) / Math.max(s.y, 0.01), (s.z + 2 * grow) / Math.max(s.z, 0.01));
  g.translate(c.x, c.y, c.z); return g;
}
const M4 = new THREE.Matrix4(), E = new THREE.Euler(), Qt = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3();
/** Place a geometry: at [x, y, z], rot [x, y, z] (radians, XYZ), scale number | [x, y, z]. Returns a new geometry. */
export function place(geo, at = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
  const g = geo.clone();
  S.set(...(Array.isArray(scale) ? scale : [scale, scale, scale]));
  g.applyMatrix4(M4.compose(V.set(...at), Qt.setFromEuler(E.set(rot[0], rot[1], rot[2])), S));
  return g;
}
export const rbox = (w, h, d, r = 0.1, seg = 2) => roundedBoxGeometry(w, h, d, Math.min(r, Math.min(w, h, d) * 0.48), seg);

/** A rounded-rectangle outline (n points per corner), counter-clockwise seen from above. */
function rrect(w, d, r, n) {
  const pts = [], hw = w / 2 - r, hd = d / 2 - r;
  for (const [cx, cz, a0] of [[hw, hd, 0], [-hw, hd, Math.PI / 2], [-hw, -hd, Math.PI], [hw, -hd, Math.PI * 1.5]])
    for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return pts;
}
/**
 * A chunky keycap: a rounded-rectangle frustum with a soft shoulder and a slightly dished top.
 * Stands on y = 0, top at y = h. wb/db = the base, wt/dt = the top.
 */
export function keycapGeometry({ wb, db, wt, dt, h, rb = 0.3, rt = 0.26, n = 5, oz = 0 }) {
  // [k, y, grow]: k = 0 base outline … 1 top outline, grow = extra margin at that ring
  const rings = [[0, 0, -0.07], [0, 0.07, 0], [0.9, h - 0.17, 0.02], [1, h - 0.045, 0], [1, h, -0.1]];
  const pos = [], idx = [], m = 4 * (n + 1);
  for (const [k, y, gr] of rings) for (const [x, z] of rrect(lerp(wb, wt, k) + 2 * gr, lerp(db, dt, k) + 2 * gr, Math.max(0.04, lerp(rb, rt, k) + gr), n)) pos.push(x, y, z + oz * k);
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < m; i++) {
    const a = r * m + i, b = r * m + (i + 1) % m, c = a + m, d = b + m;
    idx.push(a, c, b, b, c, d);
  }
  const top = pos.length / 3; pos.push(0, h - 0.035, oz);   // the dish
  for (let i = 0; i < m; i++) idx.push((rings.length - 1) * m + i, top, (rings.length - 1) * m + (i + 1) % m);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // make sure it faces out (the test: the first side ring's normal points away from the axis)
  const nr = g.attributes.normal, p = g.attributes.position;
  if (nr.getX(m) * p.getX(m) + nr.getZ(m) * p.getZ(m) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}

// ------------------------------------------------------------------------------------------------ the crew face
/** The crew face as a round sticker (white, ink ring, the emoji). One small canvas; everything else on the body
 *  samples its white corner, so body + face are ONE material and one draw call. */
export function faceTexture(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = size > 128 ? 4 : 1;
  const draw = (emoji) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, size, size);
    g.font = `${Math.round(size * 0.72)}px "Apple Color Emoji", "Noto Color Emoji", "Segoe UI Emoji", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, size / 2, size * 0.54);
    t.needsUpdate = true;
  };
  return { texture: t, draw };
}
const WHITE_UV = [0.02, 0.02];   // a corner of the sticker canvas: always white, even three mip levels down

// ------------------------------------------------------------------------------------------------ the rig
/**
 * bones: [[name, parent | null, [x, y, z]], …]  (pivots in model space, rest pose; the model faces +Z, feet on y = 0)
 * parts: [{ geo, color, bone | skin(pos, uv) → [[bone, w], [bone, w]], face, outline, og, grow }, …]
 *   geo is already placed in model space. face: true = keep its uv (it shows the crew face). outline: false = no
 *   ink hull. og = a hand-made hull geometry (the cable: a fatter tube).
 */
export function buildRig({ bones, parts, grow = 0.07, faceSize = 256, colors = {}, xray = false, low = false, scale = 1 }) {
  const group = new THREE.Group(), inner = new THREE.Group(); group.add(inner);
  const B = {}, list = [];
  for (const [name, parent, p] of bones) {
    const b = new THREE.Bone(); b.name = name; b.userData.rest = new THREE.Vector3(...p);
    if (parent) { B[parent].add(b); b.position.copy(b.userData.rest).sub(B[parent].userData.rest); } else { b.position.copy(b.userData.rest); inner.add(b); }
    b.userData.home = b.position.clone(); b.userData.i = list.length; B[name] = b; list.push(b);
  }
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);

  const acc = () => ({ pos: [], nor: [], uv: [], col: [], si: [], sw: [], n: 0 });
  const body = acc(), hull = acc(), tokens = [];
  const tmp = new THREE.Vector3(), tuv = new THREE.Vector2();
  const push = (A, g, part, colored) => {
    const p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv, n = p.count;
    for (let i = 0; i < n; i++) {
      A.pos.push(p.getX(i), p.getY(i), p.getZ(i)); A.nor.push(nr.getX(i), nr.getY(i), nr.getZ(i));
      if (part.face && colored) A.uv.push(uv.getX(i), uv.getY(i)); else A.uv.push(...WHITE_UV);
      if (part.skin) {
        const w = part.skin(tmp.fromBufferAttribute(p, i), tuv.fromBufferAttribute(uv, i));
        A.si.push(B[w[0][0]].userData.i, w[1] ? B[w[1][0]].userData.i : 0, 0, 0); A.sw.push(w[0][1], w[1] ? w[1][1] : 0, 0, 0);
      } else { A.si.push(B[part.bone].userData.i, 0, 0, 0); A.sw.push(1, 0, 0, 0); }
      if (colored) A.col.push(1, 1, 1);
    }
    if (colored) tokens.push({ token: part.face ? '#ffffff' : part.color, start: A.n, count: n });
    A.n += n;
  };
  for (const part of parts) {
    const g = strip(part.geo); push(body, g, part, true);
    if (part.outline !== false) push(hull, part.og ? strip(part.og) : grown(g, part.grow ?? grow), part, false);
  }
  const geoOf = (A, colored) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(A.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(A.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2));
    if (colored) g.setAttribute('color', new THREE.Float32BufferAttribute(A.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(A.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(A.sw, 4));
    return g;
  };
  const face = faceTexture(low ? 128 : faceSize);
  const bodyMat = new THREE.MeshToonMaterial({ vertexColors: true, map: face.texture, gradientMap: toonRamp() });
  const ident = new THREE.Matrix4();
  const mk = (geo, material, order) => { const m = new THREE.SkinnedMesh(geo, material); m.frustumCulled = false; m.renderOrder = order; inner.add(m); m.bind(skeleton, ident); return m; };
  const bodyMesh = mk(geoOf(body, true), bodyMat, 5); bodyMesh.castShadow = !low;
  const hullMesh = mk(geoOf(hull, false), inkMat(), 5);
  let xrayMesh = null;
  if (xray) {   // only the part a building hides draws (see characters.js makeAvatar); the game shows it on demand
    xrayMesh = mk(hullMesh.geometry, new THREE.MeshBasicMaterial({ color: '#4a3d6e', depthWrite: false, depthFunc: THREE.GreaterDepth }), 4);
  }

  // ---- colors ----
  const palette = { crew: CLIP.red.base, crewShade: CLIP.red.shade, crewHi: CLIP.red.hi, crewDeep: CLIP.red.deep, cable: CLIP.red.base, cableShade: CLIP.red.shade, ...colors };
  const col = bodyMesh.geometry.attributes.color, c = new THREE.Color();
  const paint = () => {
    for (const t of tokens) { c.set(palette[t.token] || t.token); for (let i = t.start; i < t.start + t.count; i++) col.setXYZ(i, c.r, c.g, c.b); }
    col.needsUpdate = true;
  };
  paint();
  const clipOf = (name) => CLIP[name] || { base: name, shade: new THREE.Color(name).multiplyScalar(0.72).getStyle(), hi: name, deep: INK };

  const rig = {
    group, inner, B, bones: list, skeleton, body: bodyMesh, hull: hullMesh, xray: xrayMesh, face, palette,
    triangles: (body.n + hull.n) / 3,
    /** Crew color: a clip name ('lime', 'banana', …) or a hex. */
    setColor(name) { const k = clipOf(name); Object.assign(palette, { crew: k.base, crewShade: k.shade, crewHi: k.hi, crewDeep: k.deep }); paint(); },
    /** The cable takes the color of the district you are in. */
    setCable(name) { const k = clipOf(name); Object.assign(palette, { cable: k.base, cableShade: k.shade }); paint(); },
    setFace(emoji) { rig.emoji = emoji; face.draw(emoji); },
    /** Back to the rest pose (call first in every pose function). */
    rest() { for (const b of list) { b.position.copy(b.userData.home); b.rotation.set(0, 0, 0); b.scale.set(1, 1, 1); } },
  };
  inner.scale.setScalar(scale); rig.scale = scale;
  group.userData.shadow = blobShadow(0.95 * scale, 0.5);
  group.userData.rig = rig;
  return rig;
}

// ------------------------------------------------------------------------------------------------ motion
// The animation spec in code (doc §5). Everything is a closed-form curve of "ms since the event", so a pose can
// be frozen for a render (?t=) and the engineer can copy the numbers.
/** Stepping on a lime pad = a key press. 520 ms. sy = body height scale, k = how far the key is down (0..1). */
export function pressEnv(ms) {
  if (!(ms >= 0) || ms > 520) return { sy: 1, k: 0 };
  if (ms < 70) { const u = easeOut(ms / 70); return { sy: 1 - 0.34 * u, k: u }; }
  if (ms < 170) return { sy: 0.66, k: 1 };
  if (ms < 300) { const u = (ms - 170) / 130; return { sy: 0.66 + 0.48 * easeOut3(u), k: 1 - easeOut(u) }; }
  const u = (ms - 300) / 220; return { sy: 1 + 0.14 * (1 - u) ** 2 * Math.cos(u * Math.PI * 1.5), k: 0 };
}
/** A lesson starts = the key pops up. 760 ms. y = jump height, up = arms up, spin = 0..1 of one twirl. */
export function popEnv(ms) {
  if (!(ms >= 0) || ms > 760) return { sy: 1, y: 0, up: 0, spin: 0, k: 0 };
  if (ms < 110) { const u = easeOut(ms / 110); return { sy: 1 - 0.28 * u, y: 0, up: 0, spin: 0, k: u }; }
  if (ms < 430) { const u = (ms - 110) / 320; return { sy: 1 + 0.2 * (1 - Math.sin(Math.PI * u)), y: 1.15 * 4 * u * (1 - u), up: 1, spin: easeInOut(u), k: 0 }; }
  if (ms < 520) { const u = (ms - 430) / 90; return { sy: 0.74 + 0.46 * Math.max(0, 1 - u * 3), y: 0, up: 1 - u, spin: 1, k: Math.min(1, u * 3) }; }
  const u = (ms - 520) / 240; return { sy: 1 - 0.26 * (1 - u) ** 1.2 * Math.cos(u * Math.PI * 1.5), y: 0, up: 0, spin: 1, k: (1 - u) ** 2 };
}
/** The cable connects: a wave runs down the tail. 640 ms. i = which tail bone (0 = root). */
export function wiggleEnv(ms, i) {
  if (!(ms >= 0) || ms > 640) return 0;
  return 0.6 * Math.sin((ms / 160) * Math.PI * 2 - 1.1 * i) * Math.exp(-ms / 260);
}
/** Landing from a jump / the washer slide: a squash that scales with the fall. 260 ms. */
export function landEnv(ms, impact = 8) {
  if (!(ms >= 0) || ms > 260) return 1;
  const a = Math.min(0.3, impact * 0.022), u = ms / 260;
  return 1 - a * (1 - u) ** 1.5 * Math.cos(u * Math.PI * 1.6);
}

export const STRIDE = 1.1;   // world units per step (two steps = one walk cycle)

/**
 * The walker's motion state. step(dt, player) reads what engine/player.js already has (speed, grounded, vel.y,
 * reduceMotion) and returns the channels every design's pose() uses.
 */
export class Motion {
  constructor() { this.t = 0; this.phase = 0; this.moving = 0; this.idle = 0; this.pressAt = -9; this.popAt = -9; this.wigAt = -9; this.landAt = -9; this.impact = 0; this.wasGrounded = true; this.vy = 0; }
  press() { this.pressAt = this.t; }
  pop() { this.popAt = this.t; this.wigAt = this.t + 0.43; }
  wiggle() { this.wigAt = this.t; }
  step(dt, p = {}) {
    const sp = p.speed || 0, grounded = p.grounded !== false, reduce = !!p.reduceMotion;
    this.t += dt;
    if (grounded && sp > 0.8) { this.phase += (sp * dt / (STRIDE * 2)) * Math.PI * 2; this.idle = 0; } else this.idle += dt;
    this.moving += ((grounded && sp > 0.8 ? Math.min(1, sp / 6.5) : 0) - this.moving) * Math.min(1, dt * 12);
    if (grounded && !this.wasGrounded) { this.landAt = this.t; this.impact = Math.abs(this.vy); }
    this.wasGrounded = grounded; this.vy = p.vel ? p.vel.y : 0;
    return this.channels(reduce, grounded);
  }
  channels(reduce = false, grounded = true) {
    const t = this.t, ph = this.phase, mv = this.moving, soft = reduce ? 0.5 : 1;
    const press = pressEnv((t - this.pressAt) * 1000), pop = popEnv((t - this.popAt) * 1000), land = landEnv((t - this.landAt) * 1000, this.impact);
    const air = grounded ? 0 : clamp01(Math.abs(this.vy) / 8);
    const breathe = 1 + 0.02 * Math.sin(t * Math.PI * 2 / 2.4) * (1 - mv);
    const walkSq = 1 + 0.05 * Math.cos(ph * 2) * mv * soft;
    const sy = lerp(1, press.sy, soft) * lerp(1, pop.sy, soft) * lerp(1, land, soft) * breathe * walkSq * (1 + 0.12 * air);
    const blinkT = (t % 3.4); const blink = blinkT > 3.28 ? 1 : 0;
    return {
      t, phase: ph, moving: mv, reduce,
      sy, sxz: 1 + (1 / Math.sqrt(sy) - 1) * 0.5,
      bob: reduce ? 0 : 0.11 * Math.abs(Math.cos(ph)) * mv,            // the toy hop: up as the feet pass
      lean: 0.13 * mv + 0.1 * air, roll: 0.07 * Math.sin(ph) * mv * soft,
      swing: Math.sin(ph) * 0.78 * mv,                                 // legs ± (arms use the opposite sign)
      press: press.k, crouch: pop.k, popY: reduce ? 0 : pop.y, armsUp: Math.max(pop.up, air), spin: reduce ? 0 : pop.spin,
      blink: blink || (press.k > 0.5 ? 1 : 0),
      idleSway: Math.sin(t * Math.PI * 2 / 3.2) * (1 - mv),
      tail: [0, 1, 2].map((i) => wiggleEnv((t - this.wigAt) * 1000, i) + 0.2 * Math.sin(ph - 0.8 * i - 0.5) * mv + 0.1 * Math.sin(t * Math.PI * 2 / 3.2 - 0.6 * i) * (1 - mv)),
      tailLift: 0.35 * press.k + 0.3 * pop.up + (0.1 + 0.1 * Math.sin(ph * 2 - 0.6)) * mv,   // perks up on a press, bounces on a walk
      jaw: clamp01(Math.max(wiggleEnv((t - this.wigAt) * 1000, 0) * 1.6, 0)),
    };
  }
}
