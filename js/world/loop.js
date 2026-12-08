// The Great Loop: a glowing circuit trace in the floor, built as ONE ribbon mesh with a segment index per
// vertex. Segment states: 0 locked (dull copper with gaps = "broken"), 1 next (moving chevrons), 2 lit
// (solid, bright, current flowing). Shape + motion + color, so color is never the only cue.
//
//   const loop = buildLoop(points, { accent, segments: 11, width: 1.2, closed: false })
//   loop.mesh                 → add to the scene
//   loop.setState(i, 0|1|2)   → instant
//   loop.lightUp(i, timeline) → sweep the light along segment i (about 1.2 s)
//   loop.pointAt(i, u)        → Vector3 on segment i at 0..1
//   loop.curve                → the CatmullRom curve through the points (rides can follow it)
//
// Segment i runs from points[i] to points[i+1] (so N points give N-1 segments unless `segments` is given,
// in which case the whole curve is split into equal parts).
import * as THREE from 'three';
import { loopMaterial } from '../engine/shaders.js';

export function buildLoop(points, { accent = '#ffbf00', segments = null, width = 1.1, y = 0.035, closed = false, heightAt = null, samplesPerSeg = 24 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => p.clone()), closed, 'centripetal');
  const nSeg = segments || (closed ? points.length : points.length - 1);
  const pos = [], uv = [], seg = [], us = [], ds = [], idx = [];
  const side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let dist = 0, prev = null, v = 0;
  const segRange = (i) => segments ? [i / nSeg, (i + 1) / nSeg] : [i / (closed ? points.length : points.length - 1), (i + 1) / (closed ? points.length : points.length - 1)];
  for (let i = 0; i < nSeg; i++) {
    const [t0, t1] = segRange(i);
    for (let k = 0; k <= samplesPerSeg; k++) {
      const t = t0 + (t1 - t0) * (k / samplesPerSeg);
      const p = segments ? curve.getPointAt(Math.min(1, t)) : curve.getPoint(Math.min(1, t));
      const tan = segments ? curve.getTangentAt(Math.min(1, t)) : curve.getTangent(Math.min(1, t));
      side.crossVectors(tan, up).normalize().multiplyScalar(width / 2);
      if (prev) dist += p.distanceTo(prev);
      prev = p.clone();
      const h = heightAt ? heightAt(p.x, p.z) : p.y;
      pos.push(p.x - side.x, h + y, p.z - side.z, p.x + side.x, h + y, p.z + side.z);
      uv.push(dist, 0, dist, 1);
      seg.push(i, i); us.push(k / samplesPerSeg, k / samplesPerSeg); ds.push(dist, dist);
      if (k < samplesPerSeg) { const a = v; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      v += 2;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aSeg', new THREE.Float32BufferAttribute(seg, 1));
  geo.setAttribute('aU', new THREE.Float32BufferAttribute(us, 1));
  geo.setAttribute('aD', new THREE.Float32BufferAttribute(ds, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const material = loopMaterial(accent, nSeg);
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 1;
  const U = material.uniforms;

  return {
    mesh, curve, segments: nSeg, length: dist,
    state: (i) => U.uState.value[i],
    setState(i, s) { if (i < 0 || i >= nSeg) return; U.uState.value[i] = s; U.uLight.value[i] = s === 2 ? 1 : 0; },
    lightUp(i, timeline, dur = 1.2) {
      if (i < 0 || i >= nSeg) return;
      U.uState.value[i] = 2; U.uLight.value[i] = 0;
      timeline.tween(dur, (k) => { U.uLight.value[i] = k; }, { ease: 'inOut' });
    },
    pointAt(i, u = 0.5) {
      const [t0, t1] = segRange(i); const t = t0 + (t1 - t0) * u;
      return segments ? curve.getPointAt(t) : curve.getPoint(t);
    },
  };
}
