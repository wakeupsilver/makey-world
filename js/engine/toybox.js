// The toybox kit for the toy-set overworld (docs/design/08-OVERWORLD-RESTYLE.md §4, §8): the same recipe as the
// stage25d lesson games — toon materials on a bright 3-step ramp, pillowy rounded boxes, white light, no tone
// mapping — plus the bits a free-roaming board needs: a static-set builder that bakes everything into ONE
// vertex-colored toon mesh, an ink outline hull for the things you can use (one more draw call), blob shadows
// for the LOW tier (one more), and canvas textures for board tops and road traces.
//
//   const T = toySet();                                   // collects meshes; nothing is drawn until finish()
//   T.block(4, 2, 3, C.red, x, 0, z);                     // a pillowy box standing on y = 0
//   T.cyl(0.5, 0.5, 1, C.lime, x, 0, z, { pop: true });   // pop: gets the ink outline
//   T.finish(scene);                                      // bake: ~3 draw calls for the whole set
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Q } from './quality.js';
import { INK, SILVER, CLIP } from './clip-palette.js';
import { GFX, rampData } from './gfx.js';
import { dressToon } from './render-pipeline.js';

const LOW = () => Q.tier === 'low';

let ramp = null;
/** The toon ramp: lit 255 · front ~215 · shade ~150, with soft shoulders and a cool shade step (engine/gfx.js;
 *  `?gfx=0` gives stage25d's three hard gray steps back). */
export function toonRamp() {
  if (!ramp) {
    const r = rampData();
    ramp = new THREE.DataTexture(r.data, r.width, 1, THREE.RGBAFormat);
    ramp.minFilter = ramp.magFilter = r.linear ? THREE.LinearFilter : THREE.NearestFilter; ramp.generateMipmaps = false; ramp.needsUpdate = true;
  }
  return ramp;
}

const cache = new Map();
/** A cached toon (or unlit, o.basic) material. Never mutate what it returns. */
export function toon(color, o = {}) {
  const key = `${color}|${o.basic ? 1 : 0}|${o.opacity ?? 1}|${o.side || 0}|${o.map ? o.map.uuid : ''}|${o.vc ? 1 : 0}|${o.sway ? 1 : 0}|${o.glow ? 1 : 0}`;
  let m = cache.get(key); if (m) return m;
  const common = { color: new THREE.Color(color), transparent: o.opacity != null || !!o.transparent, opacity: o.opacity ?? 1, side: o.side || THREE.FrontSide, map: o.map || null, vertexColors: !!o.vc };
  m = o.basic ? new THREE.MeshBasicMaterial(common) : new THREE.MeshToonMaterial({ ...common, gradientMap: toonRamp() });
  if (common.transparent) m.depthWrite = false;
  if (!o.basic) dressToon(m, { sway: !!o.sway, glow: !!o.glow });   // MEDIUM+: rim sheen, highlight dab, tinted cast shadows (engine/gfx.js), the sky in it and plated silver; o.glow: its lime shines (engine/render-pipeline.js)
  cache.set(key, m); return m;
}
/** The ink outline material (inverted hull). */
export const inkMat = () => toon(INK, { basic: true, side: THREE.BackSide });

/** stage25d's pillowy box: a rounded-rectangle extrusion with a fat bevel. */
export function roundedBoxGeometry(w, h, d, r, seg = 2) {
  const b = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
  const iw = w - 2 * b, ih = h - 2 * b, cr = Math.min(b * 0.9, iw / 2, ih / 2), s = new THREE.Shape(), x0 = -iw / 2, y0 = -ih / 2;
  s.moveTo(x0 + cr, y0); s.lineTo(x0 + iw - cr, y0); s.quadraticCurveTo(x0 + iw, y0, x0 + iw, y0 + cr);
  s.lineTo(x0 + iw, y0 + ih - cr); s.quadraticCurveTo(x0 + iw, y0 + ih, x0 + iw - cr, y0 + ih);
  s.lineTo(x0 + cr, y0 + ih); s.quadraticCurveTo(x0, y0 + ih, x0, y0 + ih - cr); s.lineTo(x0, y0 + cr); s.quadraticCurveTo(x0, y0, x0 + cr, y0);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: seg, curveSegments: seg + 1 });
  g.translate(0, 0, -(d - 2 * b) / 2); g.computeVertexNormals(); return g;
}

/** A cylinder with soft rims (a lathe): the toy roundness of the box, for cells, posts, pucks and towers. b = rim radius. */
export function roundedCylGeometry(rt, rb, h, b, seg = 18, arc = 2) {
  const pts = [new THREE.Vector2(0, -h / 2)], Q = Math.PI / 2;
  for (let i = 0; i <= arc; i++) { const a = (i / arc) * Q; pts.push(new THREE.Vector2(rb - b + Math.sin(a) * b, -h / 2 + b - Math.cos(a) * b)); }
  for (let i = 0; i <= arc; i++) { const a = (i / arc) * Q; pts.push(new THREE.Vector2(rt - b + Math.cos(a) * b, h / 2 - b + Math.sin(a) * b)); }
  pts.push(new THREE.Vector2(0, h / 2));
  return new THREE.LatheGeometry(pts, seg);
}

/** A canvas texture (sRGB). draw(g, w, h). o.repeat = [u, v] tiles it. */
export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = LOW() ? 1 : 4;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.repeat); }
  return t;
}
/** A vertical gradient for scene.background (top → bottom). */
export function skyTexture(stops) {
  if (!GFX.on) return canvasTex(4, 256, (g) => { const gr = g.createLinearGradient(0, 0, 0, 256); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c)); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); });
  // the same gradient with air in it: a warm sun-glow where the light comes from (upper left).
  // Painted once; it is still just the background, on every tier.
  return canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const sun = g.createRadialGradient(w * 0.2, h * 0.06, 0, w * 0.2, h * 0.06, w * 0.6); sun.addColorStop(0, 'rgba(255,252,224,.6)'); sun.addColorStop(0.35, 'rgba(255,250,230,.2)'); sun.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sun; g.fillRect(0, 0, w, h);
  });
}
let blob = null;
/** A soft ink spot: blob shadows under props (LOW) and under every character. */
export function blobTexture() {
  return blob || (blob = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, 'rgba(31,26,46,.75)'); r.addColorStop(0.6, 'rgba(31,26,46,.45)'); r.addColorStop(1, 'rgba(31,26,46,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }));
}
let contact = null;
/** A tight, centered ink spot: the contact shadow where a prop meets the board (MEDIUM+, under the real shadow). */
export function contactTexture() {
  return contact || (contact = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(58,32,92,.62)'); r.addColorStop(0.45, 'rgba(58,32,92,.34)'); r.addColorStop(0.8, 'rgba(58,32,92,.08)'); r.addColorStop(1, 'rgba(58,32,92,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }));
}
/** A blob shadow disc (its own mesh) for things that move. */
export function blobShadow(radius = 0.9, opacity = 0.5) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 20).rotateX(-Math.PI / 2), toon('#ffffff', { basic: true, map: blobTexture(), opacity }));
  m.renderOrder = 2; return m;
}

// ---- canvas drawing helpers for board tops (world units; call after g.scale(px, px)) ----
/** The calm play-mat finish for a rectangular board top (docs/design/13): a soft glow in the middle and the board
 *  darkening a little where it meets the rim. `edge` = the rim-shadow color (the district's trace color works). */
export function matFinish(g, x0, z0, w, d, edge = 'rgba(190,60,100,.2)') {
  if (!GFX.on) return;
  const cx = x0 + w / 2, cz = z0 + d / 2, R = Math.hypot(w, d) / 2;
  const glow = g.createRadialGradient(cx, cz, R * 0.1, cx, cz, R * 0.75); glow.addColorStop(0, 'rgba(255,255,255,.3)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow; g.fillRect(x0, z0, w, d);
  const t = Math.min(3.2, w * 0.06, d * 0.06);
  for (const [gx0, gz0, gx1, gz1, rx, rz, rw, rd] of [[x0, 0, x0 + t, 0, x0, z0, t, d], [x0 + w, 0, x0 + w - t, 0, x0 + w - t, z0, t, d], [0, z0, 0, z0 + t, x0, z0, w, t], [0, z0 + d, 0, z0 + d - t, x0, z0 + d - t, w, t]]) {
    const gr = g.createLinearGradient(gx0, gz0, gx1, gz1); gr.addColorStop(0, edge); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.globalCompositeOperation = 'multiply'; g.fillStyle = gr; g.fillRect(rx, rz, rw, rd); g.globalCompositeOperation = 'source-over';
  }
}
/** Soft drop shadow for the next strokes / fills (white road boards lying ON the mat). lift(g, px, false) turns it off. */
export function lift(g, px, on = true, color = 'rgba(120,60,90,.32)') {
  if (!GFX.on) return;
  g.shadowColor = on ? color : 'rgba(0,0,0,0)'; g.shadowBlur = on ? 0.55 * px : 0; g.shadowOffsetX = on ? -0.1 * px : 0; g.shadowOffsetY = on ? 0.3 * px : 0;
}
// ---- the Makey board grammar (docs/design/13 §10): every board is drawn as a Makey Makey board ----
//   a plaza        = a PAD:  a round land in Makey red, a white silkscreen ring inside it, a tin-silver rim
//   a lesson stop  = a CLIP HOLE: a plated silver land, wired to the road by a short white stub trace
//   the board edge = a thin white silkscreen line just inside the rim
// All of it is paint on the board top (no meshes, no draw calls). Exact SILVER paint is drawn as plated metal by
// the MEDIUM+ shader (engine/render-pipeline.js: it carries the sky).
/** A Makey pad at (x, z), radius r. o.fill = the mask color (Makey red), o.ring = false for no silkscreen ring. */
export function boardPad(g, x, z, r, px, o = {}) {
  const disc = (rr, c, dz = 0) => { g.fillStyle = c; g.beginPath(); g.arc(x, z + dz, rr, 0, 7); g.fill(); };
  lift(g, px, true, o.shadow || 'rgba(90,40,70,.34)'); disc(r, CLIP.gray.hi, 0.14); lift(g, px, false);
  disc(r, SILVER); disc(r - 0.42, o.fill || CLIP.red.base);
  if (o.ring !== false) { g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(0.2, r * 0.045); g.beginPath(); g.arc(x, z, r - 0.42 - Math.max(0.5, r * 0.11), 0, 7); g.stroke(); }
}
/** The plated land of a clip hole (a lesson stop stands on it). */
export function boardLand(g, x, z, r, px) {
  const disc = (rr, c, dz = 0) => { g.fillStyle = c; g.beginPath(); g.arc(x, z + dz, rr, 0, 7); g.fill(); };
  lift(g, px, true, 'rgba(90,40,70,.3)'); disc(r, CLIP.gray.hi, 0.1); lift(g, px, false); disc(r, SILVER);
  g.strokeStyle = CLIP.gray.base; g.lineWidth = 0.09; g.beginPath(); g.arc(x, z, r - 0.045, 0, 7); g.stroke();   // a crisp edge: a plated land, not a puddle
}
/** A short white trace from a road to a lesson stop: the stop is wired to the loop. */
export function boardStub(g, a, b, w, px) {
  const line = (c, dz) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0], a[1] + dz); g.lineTo(b[0], b[1] + dz); g.stroke(); };
  lift(g, px, true, 'rgba(90,60,70,.26)'); line(CLIP.white.shade, 0.14); lift(g, px, false); line('#ffffff', 0);
}
/** The board outline: a white silkscreen line `inset` inside a rectangular board top (rounded corners). */
export function boardEdge(g, x0, z0, w, d, inset = 1.5, lw = 0.2) {
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = lw; g.beginPath(); g.roundRect(x0 + inset, z0 + inset, w - 2 * inset, d - 2 * inset, 2.4); g.stroke();
}
export function trace(g, pts, color, w) { g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); }
export function via(g, x, z, r, color, hole) { g.fillStyle = color; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); g.fillStyle = hole; g.beginPath(); g.arc(x, z, r * 0.45, 0, 7); g.fill(); }
export function star(g, x, z, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, z + Math.sin(a) * rr); } g.closePath(); g.fill(); }

/**
 * Baked ground shade (after Makey Holiday World's buildToy, which darkens every toy near the ground): a part that
 * STANDS on the board (taller than 1.1, its bottom at ground level) gets its vertex colors pulled toward the shade
 * violet at its base, fading out 0.9 up. Flat things (roads, planks, pucks) and anything above the ground are left
 * alone. Free on every tier (it is in the vertex colors); `?gfx=0` turns it off.
 */
const AO_TINT = [0.74, 0.68, 0.88], AO_K = 0.2, AO_H = 0.9;
function groundShade(g, col) {
  const p = g.attributes.position, n = p.count;
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { const y = p.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (y1 - y0 < 1.1 || y0 < -0.15 || y0 > 0.45) return;
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / AO_H)), k = AO_K * (1 - t * t * (3 - 2 * t));
    if (k <= 0) continue;
    for (let c = 0; c < 3; c++) col[i * 3 + c] *= 1 - k * (1 - AO_TINT[c]);
  }
}

/** Strip a geometry down to position/normal/uv, non-indexed, transformed by `matrix` (for merging). */
function prep(geo, matrix, grow = 0) {
  let g = geo.clone();
  if (grow) {   // the inverted hull: scaled out by `grow` on every side, lifted so its bottom draws a contact ring
    g.computeBoundingBox(); const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
    g.translate(-c.x, -c.y, -c.z); g.scale((s.x + 2 * grow) / Math.max(s.x, 0.01), (s.y + 2 * grow) / Math.max(s.y, 0.01), (s.z + 2 * grow) / Math.max(s.z, 0.01)); g.translate(c.x, c.y + grow * 0.6, c.z);
  }
  g.applyMatrix4(matrix); if (g.index) g = g.toNonIndexed();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
/** One merged ink hull around `meshes` (their current world transforms). One draw call. */
export function outlineMesh(meshes, grow = 0.085) {
  const gs = meshes.map((m) => { m.updateWorldMatrix(true, false); return prep(m.geometry, m.matrixWorld, grow); });
  const o = new THREE.Mesh(mergeGeometries(gs), inkMat()); o.userData.outline = true; return o;
}

/**
 * A static toy set. Everything added through it is baked by finish(scene) into:
 *  - ONE vertex-colored toon mesh for every opaque untextured part (casts + receives the sun's shadow on MEDIUM+),
 *  - one mesh per textured / transparent material,
 *  - the ink outline hull around parts flagged { pop: true },
 *  - blob shadows under every foot() on LOW (no shadow map there).
 * Parts flagged { keep: true } are left as their own meshes (things that animate).
 */
export function toySet({ r = 0.34 } = {}) {
  const root = new THREE.Group();
  const pops = [], feet = [];
  const low = LOW();
  const T = {
    root, pops, feet,
    /** Add a mesh at x, y, z (its center). o: rx ry rz, parent, pop, keep, cast(false), sy. */
    put(geo, material, x, y, z, o = {}) {
      const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
      if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
      if (o.sy) m.scale.y = o.sy;
      m.userData.cast = o.cast !== false; if (o.keep) m.userData.keep = true;
      if (o.sway) m.userData.sway = o.sway;   // leaves: the baked mesh drifts these vertices a little (MEDIUM+)
      (o.parent || root).add(m);
      if (o.pop) pops.push(m);
      return m;
    },
    /** Box geometry with the toy roundness (plain boxes for small parts on LOW: ~10× fewer triangles). */
    boxGeo(w, h, d, rr = r) {
      const rad = Math.min(rr, Math.min(w, h, d) * 0.45);
      if (rad < 0.02 || (low && Math.min(w, h, d) < 0.6)) return new THREE.BoxGeometry(w, h, d);
      return roundedBoxGeometry(w, h, d, rad, low ? 1 : 2);
    },
    /** A box standing on y (x, z = its center). color or o.mat. */
    block(w, h, d, color, x, y, z, o = {}) { return T.put(T.boxGeo(w, h, d, o.r ?? r), o.mat || toon(color), x, y + h / 2, z, o); },
    /** A cylinder standing on y. */
    cyl(rt, rb, h, color, x, y, z, o = {}) {
      const b = o.r ?? Math.min(0.1, h * 0.4, Math.min(rt, rb) * 0.3);   // soft rims on MEDIUM+ (not on textured or hair-thin parts)
      const g = (low || o.mat || o.seg < 12 || b < 0.03) ? new THREE.CylinderGeometry(rt, rb, h, o.seg || (low ? 10 : 18)) : roundedCylGeometry(rt, rb, h, b, o.seg || 18);
      return T.put(g, o.mat || toon(color), x, y + h / 2, z, o);
    },
    /** A sphere centered at y. */
    ball(rad, color, x, y, z, o = {}) { return T.put(new THREE.SphereGeometry(rad, o.seg || (low ? 8 : 14), low ? 6 : 10), o.mat || toon(color), x, y, z, o); },
    /** A cone standing on y (tip up; o.rx = Math.PI points it down). */
    cone(rad, h, color, x, y, z, o = {}) { return T.put(new THREE.ConeGeometry(rad, h, o.seg || (low ? 10 : 16)), o.mat || toon(color), x, y + h / 2, z, o); },
    /** A cable along points. */
    tube(points, rad, color, o = {}) { const cv = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p)))); return T.put(new THREE.TubeGeometry(cv, o.seg || (low ? 20 : 36), rad, low ? 6 : 8), o.mat || toon(color), 0, 0, 0, o); },
    /** A footprint: a blob shadow on LOW. */
    foot(x, z, w, d) { feet.push([x, z, w, d]); },
    /** Bake into `scene`. Returns { mesh, outline, blobs, contact }. o.contact: contact shadows under every foot() (MEDIUM+). */
    finish(scene, o = {}) {
      root.updateMatrixWorld(true);
      const out = {};
      if (!low && GFX.soft && o.contact && feet.some(([, , w, d]) => Math.max(w, d) <= 4.5)) {
        const gs = feet.filter(([, , w, d]) => Math.max(w, d) <= 4.5).map(([x, z, w, d]) => new THREE.PlaneGeometry(w + 0.9, d + 0.9).rotateX(-Math.PI / 2).translate(x, 0.035, z));   // big footprints would read as a smudge, not contact
        out.contact = new THREE.Mesh(mergeGeometries(gs), toon('#ffffff', { basic: true, map: contactTexture(), opacity: 0.7 })); out.contact.renderOrder = 1; scene.add(out.contact);
      }
      let anySway = false;
      if (pops.length) { out.outline = outlineMesh(pops); scene.add(out.outline); }
      if (low && feet.length) {
        const gs = feet.map(([x, z, w, d]) => new THREE.PlaneGeometry(w + 1.4, d + 1.4).rotateX(-Math.PI / 2).translate(x + 0.4, 0.03, z - 0.12));
        out.blobs = new THREE.Mesh(mergeGeometries(gs), toon('#ffffff', { basic: true, map: blobTexture(), opacity: 0.45 })); out.blobs.renderOrder = 1; scene.add(out.blobs);
      }
      const vc = [], other = new Map(), keepers = [];
      root.traverse((m) => {
        if (!m.isMesh) return;
        if (m.userData.keep) { keepers.push(m); return; }
        for (let p = m.parent; p && p !== root; p = p.parent) if (p.userData.keep) return;
        const mt = m.material;
        if (!mt.map && !mt.transparent && !mt.vertexColors && mt.side === THREE.FrontSide && (mt.isMeshToonMaterial || mt.isMeshBasicMaterial)) {
          const g = prep(m.geometry, m.matrixWorld), n = g.attributes.position.count, col = new Float32Array(n * 3), c = mt.color;
          for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
          if (GFX.on && !mt.isMeshBasicMaterial && m.userData.cast !== false) groundShade(g, col);   // it sits on the board
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          if (GFX.soft && !mt.isMeshBasicMaterial) { const sw = new Float32Array(n); if (m.userData.sway) { sw.fill(m.userData.sway); anySway = true; } g.setAttribute('aSway', new THREE.BufferAttribute(sw, 1)); }
          (mt.isMeshBasicMaterial ? (other.get('vcB') || other.set('vcB', []).get('vcB')) : vc).push(g);
        } else (other.get(mt) || other.set(mt, []).get(mt)).push(prep(m.geometry, m.matrixWorld));
      });
      if (vc.length) {
        out.mesh = new THREE.Mesh(mergeGeometries(vc), toon('#ffffff', { vc: true, sway: anySway }));
        out.mesh.castShadow = !low; out.mesh.receiveShadow = !low; scene.add(out.mesh);
      }
      for (const [k, gs] of other) {
        const mt = k === 'vcB' ? toon('#ffffff', { basic: true, vc: true }) : k;
        const mesh = new THREE.Mesh(mergeGeometries(gs), mt); mesh.receiveShadow = !low && !mt.transparent; mesh.renderOrder = mt.transparent ? 1 : 0; scene.add(mesh);
      }
      for (const m of keepers) { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.matrixWorld.decompose(p, q, s); scene.add(m); m.position.copy(p); m.quaternion.copy(q); m.scale.copy(s); m.castShadow = !low; m.receiveShadow = !low; }
      root.traverse((m) => { if (m.isMesh && !m.userData.keep && m.geometry) m.geometry.dispose(); });
      return out;
    },
  };
  return T;
}
