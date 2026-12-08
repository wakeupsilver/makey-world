// Small procedural props shared by the worlds. Everything is primitives; callers merge static groups with
// mergeByMaterial to keep draw calls down.
import * as THREE from 'three';
import { mat, glow, M, rbox, label } from '../engine/materials.js';
import { HEX } from '../engine/palette.js';

export function car(color) {
  const g = new THREE.Group();
  g.add(M(rbox(4.3, 0.75, 1.85, 0.2), mat(color, { r: 0.3, m: 0.4 }), 0, 0.62, 0));
  g.add(M(rbox(2.2, 0.62, 1.68, 0.18), mat('#141022', { r: 0.1, m: 0.8 }), -0.2, 1.22, 0));
  for (const x of [-1.35, 1.35]) for (const z of [-0.85, 0.85]) g.add(M(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12).rotateX(Math.PI / 2), mat('#111'), x, 0.36, z));
  for (const z of [-0.6, 0.6]) { g.add(M(new THREE.BoxGeometry(0.05, 0.12, 0.35), glow('#fff3d0', 0.6), 2.16, 0.72, z)); g.add(M(new THREE.BoxGeometry(0.05, 0.12, 0.4), glow('#ff2040', 1.2), -2.16, 0.72, z)); }
  return g;
}

export function lampPost(h = 8, color = '#ffb35a') {
  const g = new THREE.Group();
  g.add(M(new THREE.CylinderGeometry(0.12, 0.18, h, 8), mat('#4a4454', { m: 0.7 }), 0, h / 2, 0));
  g.add(M(new THREE.BoxGeometry(1.6, 0.12, 0.3), mat('#4a4454', { m: 0.7 }), -0.7, h, 0));
  g.add(M(new THREE.BoxGeometry(0.8, 0.18, 0.5), glow(color, 2.5), -1.3, h - 0.1, 0));
  g.add(M(new THREE.CylinderGeometry(0.4, 0.45, 0.5, 10), mat('#8a8494', { r: 0.9 }), 0, 0.25, 0));
  return g;
}

/** A soft cone of light under a lamp: cheap fake for a spot light (additive, no lighting cost). */
export function lightPool(radius = 5, color = '#ffb35a', opacity = 0.12) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  m.position.y = 0.02; return m;
}

export function tree(h = 4, leaf = '#2f8a4a') {
  const g = new THREE.Group();
  g.add(M(new THREE.CylinderGeometry(0.15, 0.25, h * 0.5, 7), mat('#5a3a22', { r: 0.9 }), 0, h * 0.25, 0));
  g.add(M(new THREE.IcosahedronGeometry(h * 0.32, 0), mat(leaf, { r: 0.9 }), 0, h * 0.62, 0));
  g.add(M(new THREE.IcosahedronGeometry(h * 0.22, 0), mat(leaf, { r: 0.9 }), h * 0.12, h * 0.85, 0.1));
  return g;
}

export function crate(s = 0.8, color = '#b5743a') { return M(rbox(s, s, s, 0.04), mat(color, { r: 0.85 }), 0, s / 2, 0); }

/** A neon sign: label + dark backing board. */
export function neonSign(text, h, { color = HEX.cream, glowC = HEX.pink, stroke = HEX.red, back = '#1a0838', font = 'Bungee' } = {}) {
  const g = new THREE.Group();
  const l = label(text, h, { font, color, glow: glowC, stroke, size: 110 });
  const w = h * l.userData.aspect;
  g.add(M(rbox(w * 1.02, h * 1.15 * text.split('\n').length ** 0.2, 0.15, 0.06), mat(back), 0, 0, -0.1));
  l.position.z = 0.0; g.add(l);
  return g;
}

/** An arch/gate (two pillars + lintel) with a glowing inner trim. Opening faces +z. */
export function arch(w = 6, h = 6, color = HEX.amber, body = '#2a1f40') {
  const g = new THREE.Group();
  for (const s of [-1, 1]) { g.add(M(rbox(0.8, h, 0.8, 0.1), mat(body, { r: 0.6 }), s * (w / 2 + 0.4), h / 2, 0)); g.add(M(new THREE.BoxGeometry(0.12, h - 0.4, 0.12), glow(color, 1.8), s * (w / 2 - 0.02), h / 2, 0.42)); }
  g.add(M(rbox(w + 1.6, 0.9, 0.9, 0.1), mat(body, { r: 0.6 }), 0, h + 0.45, 0));
  g.add(M(new THREE.BoxGeometry(w, 0.12, 0.12), glow(color, 1.8), 0, h - 0.02, 0.42));
  return g;
}

export { HEX };
