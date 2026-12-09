// The one interaction language (docs/design/05-INTERACTION-LANGUAGE.md) as reusable world objects:
//
//   floating AMBER KEYCAP over a thing  → touchable: walk close, press Space (or the key shown) / Click
//   spinning PORTAL RING                → lesson whose PLAY is a 2.5D mini-game: walk in
//   glowing FLOOR PAD                   → lesson whose PLAY happens here in 3D: step on it
//   character with "!" bubble          → side quest: walk up, press Space
//   character with "…" bubble          → chatter / hint: walk up, press Space
//
// These builders only make meshes + records. The world kit (kit.js) owns the per-frame logic (focus, step-on,
// walk-in) so every world behaves identically. Records are plain objects; see 04-WORLD-API.md.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, glow, M, rbox, label, keycapTexture } from '../engine/materials.js';
import { vortexMaterial } from '../engine/shaders.js';
import { HEX } from '../engine/palette.js';
import { KEY_LABELS } from '../../shared/keys.js';
import { makeCast } from './characters.js';
import { toon, inkMat } from '../engine/toybox.js';
import { CLIP, SILVER } from '../engine/clip-palette.js';

const capBody = () => glow('#c98a00', 0.9);
const topMats = new Map();
function capTop(glyph, bg, fg) {
  const k = glyph + bg + fg;
  if (!topMats.has(k)) topMats.set(k, new THREE.MeshBasicMaterial({ map: keycapTexture(glyph, { bg, fg }), toneMapped: false }));
  return topMats.get(k);
}

/** A chunky keycap that faces the player. glyph: a key name ('space', 'left') or any short text ('★', '÷'). */
export function keycapMesh(glyph, { size = 0.42, bg = HEX.amber, fg = '#1a0838' } = {}) {
  const text = KEY_LABELS[glyph] || glyph;
  const wide = text.length > 2 ? 1.9 : 1;
  const g = new THREE.Group();
  g.add(M(rbox(size * wide, size, size * 0.45, size * 0.12), capBody(), 0, 0, -size * 0.06));
  const face = M(new THREE.PlaneGeometry(size * wide * 0.86, size * 0.86), capTop(text, bg, fg), 0, 0, size * 0.17);
  face.scale.x = 1; g.add(face);
  g.userData.billboard = true;
  return g;
}

/**
 * touchable(obj, { key:'space', label, onUse(ctx, rec), radius, capY, enabled() }) → record.
 * obj is any Object3D already in the scene; the keycap floats `capY` above its origin.
 */
export function touchable(obj, o = {}) {
  const key = o.key || 'space';
  const cap = keycapMesh(key, { size: o.capSize || 0.36 });
  const anchor = new THREE.Vector3();
  obj.updateMatrixWorld(true); obj.getWorldPosition(anchor);
  if (o.at) anchor.copy(o.at);
  cap.position.copy(anchor); cap.position.y += o.capY ?? 1.2;
  return { kind: 'touchable', obj, cap, key, label: o.label || 'Touch', onUse: o.onUse || (() => {}), radius: o.radius || 2.6, pos: anchor, enabled: o.enabled || (() => true), baseY: cap.position.y, hint: o.hint };
}

/**
 * Toy-set lesson pad (the toy overworld): a chunky lime puck on a white base with an ink outline — lime is used
 * for lesson stops and nothing else on a road. Its number and title are DOM pins on the `cap` / `title` anchors
 * (world kit). Parts: ring = white base (always), disc = lime top (open), lock = gray top (locked / coming
 * soon), done = deep-lime top (done).
 */
export function toyLessonPad(pos, { questId, glyph = '★', title = '', accent = CLIP.lime.base, radius = 1.3 } = {}) {
  const g = new THREE.Group(); g.position.copy(pos);
  const r = radius * 0.92, seg = 28;
  const ring = M(new THREE.CylinderGeometry(r, r * 1.04, 0.16, seg), toon(SILVER), 0, 0.08, 0);   // a clip hole's plated collar (docs/design/13 §10)
  const ink = M(new THREE.CylinderGeometry(r + 0.08, r * 1.04 + 0.08, 0.2, seg), inkMat(), 0, 0.09, 0);
  const disc = M(new THREE.CylinderGeometry(r * 0.8, r * 0.83, 0.26, seg), toon(CLIP.lime.base), 0, 0.13, 0);
  disc.add(M(new THREE.CylinderGeometry(r * 0.46, r * 0.46, 0.04, seg), toon(CLIP.lime.hi), 0, 0.14, 0));
  const lock = M(new THREE.CylinderGeometry(r * 0.8, r * 0.83, 0.2, seg), toon(CLIP.gray.base), 0, 0.1, 0);
  const done = M(new THREE.CylinderGeometry(r * 0.8, r * 0.83, 0.22, seg), toon(CLIP.lime.shade), 0, 0.11, 0);
  for (const m of [ring, disc, lock, done]) { m.castShadow = false; m.receiveShadow = true; }
  const cap = new THREE.Object3D(); cap.position.y = 0.3;
  const titleA = new THREE.Object3D(); titleA.position.y = 3.6;
  g.add(ink, ring, disc, lock, done, cap, titleA);
  return { kind: 'pad', toy: true, group: g, ring, disc, lock, done, cap, title: titleA, questId, glyph, titleText: title, pos: pos.clone(), radius, accent, state: 'open', inside: false, baseY: 0.3 };
}

/** A chunky padlock (one geometry: body + shackle) for locked portals. */
let padlockGeo = null;
function padlockGeometry() {
  if (!padlockGeo) {
    const body = rbox(0.62, 0.5, 0.18, 0.06); body.translate(0, 0, 0);
    const shackle = new THREE.TorusGeometry(0.2, 0.06, 8, 16, Math.PI); shackle.translate(0, 0.25, 0);
    const keyhole = new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8).rotateX(Math.PI / 2); keyhole.translate(0, 0.02, 0.02);
    padlockGeo = mergeGeometries([body.toNonIndexed(), shackle.toNonIndexed(), keyhole.toNonIndexed()].map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
  }
  return padlockGeo;
}

/** Quest portal: an upright ring with a swirling disc, the lesson glyph and title. States locked / open / done. */
export function questPortal(pos, { questId, glyph = '★', title = '', accent = HEX.amber, accent2 = HEX.pink, facing = 0 } = {}) {
  const g = new THREE.Group(); g.position.copy(pos); g.rotation.y = facing;
  const R = 1.5;
  const frame = M(new THREE.TorusGeometry(R, 0.12, 10, 40), glow(accent, 1.8), 0, R + 0.25, 0);
  const frameDim = M(new THREE.TorusGeometry(R, 0.12, 10, 40), mat(HEX.copper, { r: 0.5, m: 0.6 }), 0, R + 0.25, 0);
  const disc = M(new THREE.CircleGeometry(R - 0.05, 36), vortexMaterial(accent, accent2), 0, R + 0.25, 0);
  const base = M(new THREE.CylinderGeometry(1.1, 1.3, 0.25, 6), mat('#2a1f40', { r: 0.6 }), 0, 0.12, 0);
  const cap = keycapMesh(glyph, { size: 0.46 }); cap.position.y = R * 2 + 0.85;
  const titleL = label(title || ' ', 0.44, { font: 'Bungee', color: HEX.cream, glow: accent, stroke: '#1a0838', size: 80 }); titleL.position.y = R * 2 + 1.5; titleL.userData.billboard = true;
  const star = label('★ DONE', 0.28, { font: 'Bungee', color: HEX.amber, glow: HEX.amber, size: 70 }); star.position.set(0, 0.5, 1.4); star.visible = false;
  // locked / coming soon: a still, dark doorway with a padlock (no swirl), so it never looks like an open ring
  const dark = M(new THREE.CircleGeometry(R - 0.05, 36), mat('#191424', { r: 0.9 }), 0, R + 0.25, -0.01);
  const lock = M(padlockGeometry(), glow('#c9c2d6', 0.7), 0, R + 0.05, 0.06);   // unlit, so it reads at night
  g.add(frame, frameDim, disc, dark, lock, base, cap, titleL, star);
  return { kind: 'portal', group: g, frame, frameDim, disc, dark, lock, cap, title: titleL, star, questId, pos: pos.clone(), center: new THREE.Vector3(pos.x, pos.y + R + 0.25, pos.z), state: 'open', accent, baseY: cap.position.y };
}

/** Set a pad's or portal's look for its state: 'missing' | 'locked' | 'open' | 'next' | 'done'. */
export function setStationState(rec, state) {
  rec.state = state;
  const live = state === 'open' || state === 'next' || state === 'done';
  if (rec.toy) {
    rec.disc.visible = state === 'open' || state === 'next'; rec.lock.visible = !live; rec.done.visible = state === 'done';
    rec.cap.userData.hidden = state === 'missing'; rec.cap.visible = state !== 'missing';
    rec.title.userData.hidden = state !== 'open'; rec.title.visible = state === 'open';
    if (rec.pinDigit) rec.pinDigit.el.dataset.state = state;
  } else {
    rec.frame.visible = live; rec.frameDim.visible = !live;
    rec.disc.visible = live; rec.disc.material.uniforms.uDim.value = live ? 0 : 1;
    rec.dark.visible = !live; rec.lock.visible = !live;
    rec.star.visible = state === 'done';
  }
}

// "!" and "…" bubble textures are shared by every NPC.
const bubbleMats = {};
function bubbleMat(kind) {
  if (!bubbleMats[kind]) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = kind === '!' ? HEX.amber : HEX.cream; g.strokeStyle = '#1a0838'; g.lineWidth = 8;
    g.beginPath(); g.arc(64, 56, 48, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(50, 96); g.lineTo(64, 124); g.lineTo(78, 96); g.fill();
    g.fillStyle = '#1a0838'; g.font = '400 72px "Bungee"'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(kind === '!' ? '!' : '…', 64, kind === '!' ? 62 : 48);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    bubbleMats[kind] = new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false });
  }
  return bubbleMats[kind];
}

/**
 * npc({ who, at, yaw, bark: [lines], sideQuest? }) → record with .char (the character), .bubble.
 * bark lines are strings or { who, text }. sideQuest: { id, title, intro: [lines], start(ctx, rec) } — see kit.js.
 */
export function npc({ who, at, yaw = 0, bark = [], sideQuest = null, name, char = null, height = 2.75 }) {
  const c = char || makeCast(who);
  c.position.copy(at); c.rotation.y = yaw;
  const bubble = M(new THREE.PlaneGeometry(0.5, 0.5), bubbleMat(sideQuest ? '!' : '…'));
  bubble.position.set(at.x, at.y + height + 0.35, at.z); bubble.userData.billboard = true; bubble.renderOrder = 3;
  return { kind: 'npc', who, char: c, bubble, bark, sideQuest, name, pos: at.clone(), barkIndex: 0, radius: 3, baseY: bubble.position.y, setBubble: (k) => { bubble.material = bubbleMat(k); bubble.visible = !!k; } };
}
