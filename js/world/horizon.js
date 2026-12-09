// The horizon (docs/design/13 §12): something worth looking at beyond the edge of every board. Soft hills rise out of
// the mist round the tray in the district's own tint, a second, paler range stands behind them to the north, and a
// few far toy shapes say where you are (giant keycaps and a banana for the Lot and the Junction, solids for Angle
// Park, sails and a far lighthouse for Story Harbor, cells, a bulb and wind turbines for Spark Works).
// It is a backdrop, not scenery: off the board, no collision, nothing to touch, no words. Everything is hazed toward
// the sky so it sits back and adds no clutter on the board itself.
// Cost: ONE merged, unlit, vertex-coloured mesh per district (one draw call on every tier; the light is baked into
// the colours), ~3k triangles on LOW and ~9k on MEDIUM+. No shadows, no animation.
//
//   horizon(scene, { id: 'anglepark', box: [-60, 60, -60, 60], motif: 'solids', gaps: [[gx, 70], [gx, 84]] });
//   horizon(scene, { id: 'junction', R: 36, motif: 'keys', gaps: [...] });
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Q } from '../engine/quality.js';
import { toon, roundedBoxGeometry, tapered } from '../engine/toybox.js';
import { CLIP, C, DISTRICTS, SILVER } from '../engine/clip-palette.js';

const MIST = new THREE.Color('#fff3f9'), SUN = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();
const c0 = new THREE.Color(), n0 = new THREE.Vector3();
const smooth = (t) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };

/** Bake light, haze and a fade into the mist at the foot into a geometry's vertex colours. y0…y1 = the fade's span. */
function paint(geo, color, { haze = 0.4, y0 = null, y1 = null } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const P = g.attributes.position, N = g.attributes.normal, a = new Float32Array(P.count * 3);
  if (y0 == null) { g.computeBoundingBox(); y0 = g.boundingBox.min.y; y1 = y0 + (g.boundingBox.max.y - y0) * 0.55; }
  for (let i = 0; i < P.count; i++) {
    const lit = 0.8 + 0.2 * Math.max(0, n0.fromBufferAttribute(N, i).dot(SUN));
    c0.set(color).multiplyScalar(lit).lerp(MIST, haze).lerp(MIST, 0.9 * (1 - smooth((P.getY(i) - y0) / Math.max(0.01, y1 - y0))));
    a[i * 3] = c0.r; a[i * 3 + 1] = c0.g; a[i * 3 + 2] = c0.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}

/** The far toy shapes. Each returns [[geometry, color], …] standing on y = 0 at the origin, about 12 tall. */
const MOTIFS = {
  keys(i, low, D) {   // a stack of two giant keycaps on a red skirt; every third one is a banana standing on its end
    if (i % 3 === 2) return [[new THREE.TorusGeometry(7, 2.3, low ? 5 : 8, low ? 8 : 14, 2.0).rotateZ(0.55).translate(-3, 1, 0), C.banana], [new THREE.SphereGeometry(1.1, 6, 4).translate(-3 + 7 * Math.cos(2.55), 1 + 7 * Math.sin(2.55), 0), '#8a6a2a']];
    const cap = (w, h, y, ry) => tapered(roundedBoxGeometry(w, h, w, w * 0.2, low ? 1 : 2), 0.8).rotateY(ry).translate(0, y + h / 2, 0);
    return [[roundedBoxGeometry(10, 1.4, 10, 0.6, 1).translate(0, 0.7, 0), CLIP[D.clip].base], [cap(9, 6.4, 1.2, 0.2), '#ffffff'], [cap(6.4, 4.6, 7.8, -0.3), '#ffffff'], [roundedBoxGeometry(7.2, 0.8, 7.2, 0.3, 1).rotateY(-0.3).translate(0, 7.7, 0), CLIP[D.clip].base]];
  },
  solids(i, low) {    // Angle Park: a cone, a cube on its corner, a ball on a post, a pyramid
    const k = i % 4;
    if (k === 0) return [[new THREE.ConeGeometry(5.2, 13, low ? 10 : 20).translate(0, 6.5, 0), C.orange], [new THREE.CylinderGeometry(3.25, 3.7, 1.5, low ? 10 : 20).translate(0, 4.4, 0), '#ffffff']];
    if (k === 1) return [[roundedBoxGeometry(7.5, 7.5, 7.5, 0.9, low ? 1 : 2).rotateZ(0.62).rotateX(0.5).translate(0, 6.2, 0), C.banana]];
    if (k === 2) return [[new THREE.CylinderGeometry(1.1, 1.6, 6, 10).translate(0, 3, 0), '#ffffff'], [new THREE.SphereGeometry(4.4, low ? 10 : 18, low ? 6 : 12).translate(0, 9.4, 0), C.red]];
    return [[new THREE.ConeGeometry(6.4, 10, 4).rotateY(0.5).translate(0, 5, 0), C.orange]];
  },
  sails(i, low) {     // Story Harbor: sailboats on the far water, and one far lighthouse
    if (i % 4 === 1) return [[new THREE.LatheGeometry([[3.0, 0], [2.3, 6], [1.9, 11], [2.6, 11.3], [2.6, 12], [1.6, 12.2], [1.6, 14], [2.0, 14.2], [0.3, 16.4], [0.01, 16.5]].map(([r, y]) => new THREE.Vector2(r, y)), low ? 8 : 16), '#ffffff'], [new THREE.CylinderGeometry(2.42, 2.66, 2.4, low ? 8 : 16).translate(0, 4.2, 0), C.red], [new THREE.CylinderGeometry(1.7, 1.7, 1.7, low ? 8 : 16).translate(0, 13.1, 0), C.banana]];
    const tri = new THREE.Shape(); tri.moveTo(0.3, 0); tri.lineTo(5.8, 0); tri.quadraticCurveTo(3.6, 6.2, 0.3, 11); tri.closePath();
    const jib = new THREE.Shape(); jib.moveTo(-0.3, 0.6); jib.lineTo(-4.2, 0.6); jib.quadraticCurveTo(-2.2, 4.6, -0.3, 8.4); jib.closePath();
    const ext = (s) => new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false, curveSegments: low ? 3 : 6 }).translate(0, 3.2, -0.15);
    return [[new THREE.SphereGeometry(1, low ? 8 : 14, low ? 4 : 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(6.4, 3.0, 2.6).translate(0, 3.0, 0), i % 2 ? C.red : C.banana], [new THREE.CylinderGeometry(6.4, 6.4, 0.5, low ? 8 : 14).scale(1, 1, 2.6 / 6.4).translate(0, 3.0, 0), '#ffffff'],
      [new THREE.CylinderGeometry(0.22, 0.22, 12, 5).translate(0, 9, 0), '#b9793f'], [ext(tri), '#ffffff'], [ext(jib), i % 2 ? C.banana : '#ffffff']];
  },
  cells(i, low) {     // Spark Works: a giant AA cell, a bulb, a wind turbine
    const k = i % 3, seg = low ? 10 : 18;
    if (k === 0) return [[new THREE.CylinderGeometry(2.8, 2.8, 11, seg).translate(0, 5.5, 0), C.green], [new THREE.CylinderGeometry(2.86, 2.86, 3.2, seg).translate(0, 8.6, 0), C.banana], [new THREE.CylinderGeometry(1.0, 1.0, 1.2, seg).translate(0, 11.6, 0), SILVER]];
    if (k === 1) return [[new THREE.CylinderGeometry(1.7, 2.1, 3.6, seg).translate(0, 1.8, 0), CLIP.gray.base], [new THREE.SphereGeometry(4.2, seg, low ? 6 : 12).scale(1, 1.12, 1).translate(0, 7.6, 0), C.banana]];
    const parts = [[new THREE.CylinderGeometry(0.5, 1.0, 14, 8).translate(0, 7, 0), '#ffffff'], [new THREE.SphereGeometry(0.9, 8, 6).translate(0, 14, 0.5), C.green]];
    for (let b = 0; b < 3; b++) parts.push([roundedBoxGeometry(1.2, 6.4, 0.3, 0.14, 1).translate(0, 3.4, 0).rotateZ(b * Math.PI * 2 / 3 + 0.4).translate(0, 14, 0.7), '#ffffff']);
    return parts;
  },
};

/**
 * Build the horizon for a board. o.box = [x0, x1, z0, z1] or o.R (a round board); o.id = the district (tint);
 * o.motif = 'keys' | 'solids' | 'sails' | 'cells'; o.gaps = [[x, z], …] points to keep clear (bridges); o.y = the
 * height the far shapes stand on (Story Harbor's float on its water);
 * o.seed. Returns the mesh.
 */
export function horizon(scene, o) {
  const low = Q.tier === 'low', D = DISTRICTS[o.id] || DISTRICTS.lot, clip = CLIP[D.clip];
  let s = (o.seed || 11) >>> 0; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const [x0, x1, z0, z1] = o.box || [-o.R, o.R, -o.R, o.R], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  /** The board's edge along angle a (0 = east, −π/2 = north, the top of the screen) and the way out from there. */
  const edge = (a) => {
    const dx = Math.cos(a), dz = Math.sin(a);
    if (o.R) return [cx + dx * o.R, cz + dz * o.R, dx, dz];
    const t = Math.min((dx > 0 ? x1 - cx : cx - x0) / Math.max(1e-6, Math.abs(dx)), (dz > 0 ? z1 - cz : cz - z0) / Math.max(1e-6, Math.abs(dz)));
    return [cx + dx * t, cz + dz * t, dx, dz];
  };
  const clear = (x, z, r) => !(o.gaps || []).some(([gx, gz]) => Math.hypot(x - gx, z - gz) < r + 7);
  const W = new THREE.Color('#ffffff'), tones = [D.trace, c0.set(clip.base).lerp(W, 0.45).getStyle(), c0.set(clip.base).lerp(W, 0.68).getStyle()], parts = [];
  const hill = (x, z, r, top, h, color, haze) => parts.push(paint(new THREE.SphereGeometry(1, low ? 8 : 14, low ? 3 : 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(r, h, r * (0.8 + R() * 0.3)).translate(x, top - h, z), color, { haze, y0: top - h * 0.8, y1: top - h * 0.15 }));
  // the near range: all the way round; low to the south (the bridge crosses there), up to the board's height to the north
  const N = o.hills ?? 28;
  for (let i = 0; i < N; i++) {
    const a = (i + R() * 0.7) / N * Math.PI * 2, [bx, bz, nx, nz] = edge(a), south = nz > 0.35, north = nz < -0.35;
    // the camera looks down and north: south of the board only a narrow band shows, so those hills hug the rim
    const r = south ? 7 + R() * 4 : 9 + R() * 8, d = r * 0.5 + (south ? 1.5 + R() * 3 : 3 + R() * 12), x = bx + nx * d, z = bz + nz * d, h = r * (0.5 + R() * 0.3);
    let top = north ? -6 + R() * 4.5 : south ? -3.6 + R() * 2 : -7 + R() * 7;
    if (d < r) top = Math.min(top, -1.7 + h * (1 - Math.sqrt(1 - (d / r) ** 2)));   // never through the board's rim
    if (!clear(x, z, r - 4)) continue;
    hill(x, z, r, top, h, tones[i % 3], 0.16);
  }
  // the far range: bigger, paler, behind the north edge only (the top of the screen)
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4 + R() * 0.6) * 0.3, [bx, bz, nx, nz] = edge(a), r = 15 + R() * 10, d = 34 + R() * 24;
    hill(bx + nx * d, bz + nz * d, r, 1 + R() * 8, r * (0.6 + R() * 0.3), tones[(i + 1) % 3], 0.6);
  }
  // the far toy shapes: mostly north, one out to each side
  const build = MOTIFS[o.motif || 'keys'];
  (o.spots || [[-Math.PI / 2 - 0.62, 14, 1.0], [-Math.PI / 2 - 0.2, 17, 1.15], [-Math.PI / 2 + 0.26, 15, 1.05], [-Math.PI / 2 + 0.66, 13, 0.95], [0.12, 13, 0.9], [Math.PI - 0.15, 13, 0.9]]).forEach(([a, d, sc], i) => {
    const [bx, bz, nx, nz] = edge(a), x = bx + nx * d, z = bz + nz * d, y = o.y ?? (nz < -0.35 ? -4 : -7);
    if (!clear(x, z, 8)) return;
    hill(x, z, 11 * sc, y + 0.8, 7, tones[i % 3], 0.16);
    const m = new THREE.Matrix4().makeRotationY((R() - 0.5) * 0.8).scale(new THREE.Vector3(sc, sc, sc)).setPosition(x, y, z);
    for (const [g, color] of build(i, low, D)) { g.computeVertexNormals(); parts.push(paint(g.applyMatrix4(m), color, { haze: 0.22, y0: y - 2, y1: y + 1.5 })); }
  });
  const mesh = new THREE.Mesh(mergeGeometries(parts), toon('#ffffff', { basic: true, vc: true }));
  mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; mesh.userData.horizon = true;
  scene.add(mesh);
  return mesh;
}
