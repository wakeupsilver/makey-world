// The material choke point (Engine Notes §3.1, §7.4). Quality-aware and IMMUTABLE:
//  - mat(color, opts) is cached by its arguments: never call it with a continuously varying value, and never
//    mutate what it returns (clone it first if you want to animate one mesh).
//  - glow(color, i) is unlit neon (MeshBasicMaterial, not tone-mapped) so it reads as light on every tier;
//    on 'high' values above 1 feed the bloom pass.
//  - mergeByMaterial(group) bakes a static prop into one mesh per material (the big draw-call saver).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Q } from './quality.js';
import { PIPE } from './render-pipeline.js';
import { label as rawLabel } from './textures.js';

const cache = new Map();

export function mat(color, o = {}) {
  const key = 'm' + color + JSON.stringify(o);
  let m = cache.get(key);
  if (!m) {
    const common = { color, transparent: !!o.opacity, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide };
    if (o.e) { common.emissive = new THREE.Color(o.e); common.emissiveIntensity = o.ei ?? 1; }
    if (o.map) common.map = o.map;
    m = Q.lambert ? new THREE.MeshLambertMaterial(common)
      : new THREE.MeshStandardMaterial({ ...common, roughness: o.r ?? 0.55, metalness: o.m ?? 0 });
    cache.set(key, m);
  }
  return m;
}

/** Neon / emissive trim. i ≈ 0.5 (dim) … 3 (blazing). */
export function glow(color, i = 2) {
  const key = 'g' + color + i;
  let m = cache.get(key);
  if (!m) {
    const k = PIPE.on ? 0.5 + i * 0.58 : Math.min(1.15, 0.45 + i * 0.3);   // with the HDR pass, i ≥ 2 is brighter than white and blooms
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false });
    cache.set(key, m);
  }
  return m;
}

/** A see-through glow (additive), for halos, beams and windows. */
export function haze(color, opacity = 0.35) {
  const key = 'h' + color + opacity;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false });
    cache.set(key, m);
  }
  return m;
}

export const M = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o; };
export const rbox = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2));

/** Text label scaled to the quality tier (smaller canvas on low; same world size). */
export function label(text, height, o = {}) {
  return rawLabel(text, height, { ...o, size: Math.round((o.size || 96) * Q.labelScale) || 48 });
}

/**
 * Bake every mesh under `group` (positions relative to the group) into one mesh per material.
 * Skips meshes flagged userData.keep (animated parts) and anything that is not a plain Mesh.
 * Returns a new Group to use instead; the old geometries are disposed.
 */
function colorBucket(m) {
  if (m.map || m.transparent || m.vertexColors || m.userData.noBucket) return null;
  const emissive = m.emissive && (m.emissive.r || m.emissive.g || m.emissive.b);
  if (m.isMeshLambertMaterial && !emissive) return 'vcL' + m.side;
  // roughness / metalness snap to a few steps (thirds / halves): the look barely changes, the call count does
  if (m.isMeshStandardMaterial && !emissive) return `vcS${m.side}/${(Math.round(m.roughness * 3) / 3).toFixed(2)}/${(Math.round(m.metalness * 2) / 2).toFixed(2)}`;
  if (m.isMeshBasicMaterial && m.toneMapped === false) return 'vcB' + m.side;
  return null;
}
function vertexColorMaterial(key) {
  if (!cache.has(key)) {
    const [sideS, r, mt] = key.slice(3).split('/'), side = Number(sideS);
    cache.set(key, key.startsWith('vcL') ? new THREE.MeshLambertMaterial({ vertexColors: true, side })
      : key.startsWith('vcS') ? new THREE.MeshStandardMaterial({ vertexColors: true, side, roughness: Number(r), metalness: Number(mt) })
        : new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side }));
  }
  return cache.get(key);
}

export function mergeByMaterial(group, { keepGroup = false } = {}) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map(); const kept = [];
  group.traverse((o) => {
    if (o === group) return;
    if (o.userData.keep) { kept.push(o); return; }
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material)) return;
    for (let p = o.parent; p && p !== group; p = p.parent) if (p.userData.keep) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    // Plain colored materials (no texture, opaque, no emissive) share ONE vertex-colored material per kind (and,
    // on Standard tiers, per roughness/metalness), so a set of 40 colors costs a few draw calls, not 40.
    const bucket = colorBucket(o.material);
    let key = o.material;
    if (bucket) {
      const c = o.material.color, n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      key = bucket;
    }
    if (!byMat.has(key)) byMat.set(key, []);
    byMat.get(key).push(g);
  });
  const out = keepGroup ? group : new THREE.Group();
  if (keepGroup) for (const c of [...group.children]) if (!c.userData.keep) group.remove(c);
  for (const [k, geos] of byMat) {
    const m = typeof k === 'string' ? vertexColorMaterial(k) : k;
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (merged) { const mesh = new THREE.Mesh(merged, m); mesh.renderOrder = m.transparent ? 2 : 0; out.add(mesh); }
  }
  if (!keepGroup) {
    // Kept (animated) parts move over with their transform relative to the group.
    for (const k of kept) {
      const rel = new THREE.Matrix4().multiplyMatrices(inv, k.matrixWorld);
      k.removeFromParent(); rel.decompose(k.position, k.quaternion, k.scale); out.add(k);
    }
    out.position.copy(group.position); out.quaternion.copy(group.quaternion); out.scale.copy(group.scale);
    out.userData = group.userData;
  }
  return out;
}

// ---- keycaps: one canvas texture per glyph, shared by every keycap with that glyph ----
const capTex = new Map();
export function keycapTexture(glyph, { bg = '#ffbf00', fg = '#1a0838' } = {}) {
  const key = glyph + bg + fg;
  if (capTex.has(key)) return capTex.get(key);
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, 0, 256, 40);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const len = [...glyph].length;
  g.font = `400 ${len > 4 ? 52 : len > 2 ? 70 : len > 1 ? 100 : 150}px "Bungee"`;
  g.fillText(glyph, 128, 140);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  capTex.set(key, t);
  return t;
}
