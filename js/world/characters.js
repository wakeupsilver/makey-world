// Characters. The cast (Memo, Tally, Quill, Rita, Wren, the kids, Ohm, Static) are toy figures in the keycap
// hero's family, built in world/toy-cast.js (docs/design/13 §12): chunky, a big head, the hero's face, a few brand
// colours, baked into ~5–7 draw calls each (the old two-jointed rig was ~16).
// Every builder returns an Object3D whose userData = { name, head, st, say(sec), gesture(name, sec), update(dt, t,
// lookAt) } so dialogue.js and the world kit never care what kind of body it is (Ohm and Static are not people).
import * as THREE from 'three';
import { toon, blobShadow, canvasTex } from '../engine/toybox.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Q } from '../engine/quality.js';
import { makeKip } from './kip.js';
import { TOY_CAST, makeToyPerson, makeToyOhm, makeToyStatic } from './toy-cast.js';

export const SPECS = TOY_CAST;
/** A person of the cast by id ('memo', 'tally', 'quill', 'busker', 'wren', 'kid') or from a spec like TOY_CAST's. */
export function makeCharacter(spec) { return makeToyPerson(typeof spec === 'string' ? (TOY_CAST[spec] || TOY_CAST.kid) : spec); }
export const makeOhm = makeToyOhm, makeStatic = makeToyStatic;

export function makeCast(who) {
  if (who === 'ohm') return makeToyOhm();
  if (who === 'static') return makeToyStatic();
  return makeToyPerson(TOY_CAST[who] || TOY_CAST.kid);
}

// ---- the player's avatar (toy-set overworld): a chunky toy figure in the clip palette, an ink outline (it is
// the one thing you always use), a blob shadow, and the crew's emoji on a chest badge. Faces +Z; player.js
// turns it to the walking direction and gives it a little hop. ~8 draw calls.
/** THE HERO SWITCH (one place): 'kip' = the keycap hero (world/kip.js; a proposal, docs/design/13 §10), 'walker' =
 *  the capsule kid in the red cap below. `?hero=walker` / `?hero=kip` in the URL wins. */
export const HERO = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('hero')) || 'kip';

export function makeAvatar(emoji = '🌮') {
  if (HERO !== 'walker') return makeKip(emoji);
  // The walker is still the placeholder design (a white capsule kid in a red cap; docs/design/10 has the three
  // proposed replacements). The graphics study (docs/design/13) rebuilt how it is MADE and how it MOVES: a lathed
  // bean body, cap, face and cheeks baked into one vertex-colored soft-toy mesh; eyes that blink; shoes and mitts
  // that swing; breathing, a waddle, stretch in the air and a squash on landing. 10 draw calls (it was 12).
  const g = new THREE.Group(), body = new THREE.Group(); body.scale.setScalar(1.15); g.add(body);
  const low = Q.tier === 'low', RED = '#e8112d', INK = '#1f1a2e';
  const col = new THREE.Color();
  /** [geometry, color] parts → one non-indexed vertex-colored geometry. */
  const bake = (parts) => mergeGeometries(parts.map(([geo, c]) => {
    const q = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
    col.set(c); const n = q.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q;
  }));
  const at = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => geo.scale(sx, sy, sz).translate(x, y, z);
  const seg = low ? 14 : 28;
  // the bean: a little wider at the hips than at the shoulders, a soft round bottom
  const prof = (grow = 0) => [[0, 0.24], [0.26, 0.255], [0.45, 0.33], [0.57, 0.48], [0.615, 0.68], [0.615, 0.92], [0.59, 1.3], [0.575, 1.66]].map(([x, y], i) => new THREE.Vector2(x ? x + grow : 0, y - (i < 3 ? grow : 0)));
  const curve = (pts) => new THREE.SplineCurve(pts).getPoints(low ? 12 : 22);
  const dome = (r, grow = 0) => at(new THREE.SphereGeometry(r + grow, seg, low ? 6 : 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.66, 0, 1, 0.8, 1);
  const brim = (grow = 0) => at(new THREE.CylinderGeometry(0.5 + grow, 0.52 + grow, 0.085 + grow * 0.9, low ? 10 : 18, 1, false, -Math.PI / 2, Math.PI), 0, 1.655, 0.36, 1, 1, 0.95);
  const skin = toon('#ffffff', { vc: true });
  const mesh = (geo, m, cast = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast; body.add(o); return o; };

  mesh(bake([
    [new THREE.LatheGeometry(curve(prof()), seg), '#ffffff'],
    [dome(0.6), RED], [brim(), RED],
    [at(new THREE.CylinderGeometry(0.612, 0.612, 0.14, seg, 1, true), 0, 1.69, 0), '#ffd21a'],            // the cap band
    [at(new THREE.SphereGeometry(0.1, 10, 6), 0, 2.14, 0, 1, 0.6, 1), '#ffd21a'],                            // the cap button
    ...[-1, 1].map((sd) => [new THREE.SphereGeometry(0.1, 10, 6).scale(1, 0.8, 0.25).rotateY(sd * 0.66).translate(sd * 0.368, 1.13, 0.474), '#ff9db5']),   // cheeks
    [at(new THREE.TorusGeometry(0.075, 0.02, 5, 10, Math.PI).rotateZ(Math.PI), 0, 1.17, 0.6), INK],          // a small smile
  ]), skin);
  // eyes: tall ink ovals with a white glint; one mesh, so a blink is one scale
  const eyes = mesh(bake([
    ...[-1, 1].flatMap((sd) => [
      [at(new THREE.SphereGeometry(0.105, 12, 8), sd * 0.21, 0, 0.545, 1, 1.3, 0.5), INK],
      [at(new THREE.SphereGeometry(0.036, 8, 6), sd * 0.21 + 0.035, 0.055, 0.6, 1, 1, 0.5), '#ffffff'],
    ]),
  ]), toon('#ffffff', { basic: true, vc: true }), false);
  eyes.position.y = 1.36;
  const shoe = () => at(new THREE.SphereGeometry(0.27, low ? 8 : 14, low ? 6 : 8), 0, 0, 0, 1, 0.62, 1.35);
  const feet = [-1, 1].map((sd) => { const f = mesh(shoe(), toon(RED)); f.position.set(sd * 0.29, 0.17, 0.16); return f; });
  const mitts = [-1, 1].map((sd) => { const m = mesh(new THREE.SphereGeometry(0.15, low ? 8 : 12, low ? 6 : 8), toon(RED)); m.position.set(sd * 0.72, 0.8, 0.06); return m; });
  // the ink line: an inverted hull around the bean, the cap and its brim
  const hull = () => mergeGeometries([new THREE.LatheGeometry(curve(prof(0.055)), seg), dome(0.6, 0.055), brim(0.04)].map((q) => { const n = q.index ? q.toNonIndexed() : q; n.deleteAttribute('uv'); return n; }));
  mesh(hull(), toon(INK, { basic: true, side: THREE.BackSide }), false);
  // x-ray: where a building or the truck hides you, an ink silhouette shows through (only the hidden part draws)
  // (it draws after the world but BEFORE the avatar itself, so the avatar never hides its own silhouette)
  body.traverse((o) => { if (o.isMesh) o.renderOrder = 5; });
  const xray = mesh(hull(), new THREE.MeshBasicMaterial({ color: '#4a3d6e', depthWrite: false, depthFunc: THREE.GreaterDepth }), false); xray.renderOrder = 4;
  const badge = mesh(new THREE.CircleGeometry(0.25, 20), new THREE.MeshBasicMaterial({ transparent: true }), false); badge.position.set(0, 0.74, 0.622); badge.rotation.x = -0.04;
  g.userData.setFace = (e) => {
    if (badge.material.map) badge.material.map.dispose();
    badge.material.map = canvasTex(128, 128, (c) => { c.fillStyle = '#ffffff'; c.strokeStyle = INK; c.lineWidth = 10; c.beginPath(); c.arc(64, 64, 56, 0, 7); c.fill(); c.stroke(); c.font = '70px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e, 64, 70); });
    badge.material.needsUpdate = true;
  };
  g.userData.setFace(emoji);
  g.userData.shadow = blobShadow(0.85, 0.5);

  // ---- motion: all procedural, driven by the physics body it is handed (engine/player.js syncAvatar) ----
  let t = Math.random() * 3, walk = 0, wasGrounded = true, landT = 9, landA = 0, airV = 0;
  g.userData.update = (dt, p) => {
    t += dt;
    const k = p.reduceMotion ? 0.5 : 1, sp = p.speed || 0, grounded = p.grounded !== false;
    walk += ((grounded && sp > 0.8 ? 1 : 0) - walk) * Math.min(1, dt * 12);
    if (!grounded) airV = p.vel ? p.vel.y : 0;
    if (grounded && !wasGrounded) { landT = 0; landA = Math.min(0.26, 0.06 + Math.abs(airV) * 0.02) * k; }
    wasGrounded = grounded; landT += dt;
    const ph = (p.bob || 0) * 1.6;                       // one |sin| hump = one step (the same phase as the hop)
    let sy = 1 + Math.sin(t * 2.6) * 0.018 * (1 - walk);  // breathe
    sy -= Math.cos(ph * 2) * 0.04 * walk * k;             // a little squash on each footfall
    if (!grounded) sy += Math.min(0.12, Math.abs(airV) * 0.014) * k;
    sy -= landA * Math.exp(-landT * 9) * Math.cos(landT * 19);
    const sxz = 1 + (1 / Math.sqrt(sy) - 1) * 0.6;
    body.scale.set(1.15 * sxz, 1.15 * sy, 1.15 * sxz);
    body.rotation.x = 0.11 * walk * k; body.rotation.z = Math.sin(ph) * 0.06 * walk * (p.reduceMotion ? 0 : 1);
    const blink = (t % 3.4) < 0.12 || ((t + 1.3) % 7.9) < 0.1;
    eyes.scale.y = blink ? 0.12 : 1;
    feet.forEach((f, i) => {
      const s = i ? 1 : -1, a = ph + (i ? Math.PI : 0), air = grounded ? 0 : 1;
      f.position.z = 0.16 + Math.sin(a) * 0.26 * walk + air * 0.05 * s;
      f.position.y = 0.17 + Math.max(0, Math.cos(a)) * 0.15 * walk - air * 0.05;
      f.rotation.x = -Math.sin(a) * 0.5 * walk + air * 0.5;
      f.position.x = s * (0.29 + air * 0.05);
    });
    mitts.forEach((m, i) => {
      const s = i ? 1 : -1, a = ph + (i ? 0 : Math.PI), air = grounded ? 0 : 1;
      m.position.z = 0.06 + Math.sin(a) * 0.24 * walk;
      m.position.y = 0.8 + Math.abs(Math.sin(a)) * 0.05 * walk + Math.sin(t * 2.6 + i) * 0.012 + air * 0.32;
      m.position.x = s * (0.72 + air * 0.08);
    });
  };
  g.userData.update(0, {});
  return g;
}
