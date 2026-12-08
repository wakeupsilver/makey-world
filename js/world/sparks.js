// Sparks: small lime collectibles. One InstancedMesh per world (one draw call). Walk through one to collect it;
// collected ids go to the save (save.addSpark('<world>-<n>')) so they stay collected across visits.
import * as THREE from 'three';
import { glow } from '../engine/materials.js';
import { HEX } from '../engine/palette.js';

export function buildSparks(worldId, points, save, { size = 0.22, color = HEX.lime } = {}) {   // the toy boards use bigger banana sparks
  const geo = new THREE.OctahedronGeometry(size, 0);
  const mesh = new THREE.InstancedMesh(geo, glow(color, 2.2), Math.max(1, points.length));
  mesh.frustumCulled = false;
  const items = points.map((p, i) => ({ id: `${worldId}-${i + 1}`, pos: p.clone(), got: save.hasSpark(`${worldId}-${i + 1}`) }));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler(), v = new THREE.Vector3();

  function draw(t) {
    items.forEach((it, i) => {
      const k = it.got ? 0 : 1;
      e.set(0, t * 2 + i, 0.4); q.setFromEuler(e); s.setScalar(k * (1 + Math.sin(t * 4 + i) * 0.12));
      v.copy(it.pos); v.y += Math.sin(t * 2 + i * 1.3) * 0.15;
      m.compose(v, q, s); mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  draw(0);

  return {
    mesh, items,
    get total() { return items.length; },
    get found() { return items.filter((x) => x.got).length; },
    /** Returns the item collected this frame (or null). */
    update(t, playerPos) {
      let got = null;
      for (const it of items) {
        if (it.got) continue;
        const dx = it.pos.x - playerPos.x, dz = it.pos.z - playerPos.z, dy = it.pos.y - (playerPos.y + 0.9);
        if (dx * dx + dz * dz < 1.4 && Math.abs(dy) < 1.6) { it.got = true; save.addSpark(it.id); got = it; break; }
      }
      draw(t);
      return got;
    },
    refresh() { for (const it of items) it.got = save.hasSpark(it.id); },
  };
}
