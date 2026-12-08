// The keycap hero (a PROPOSAL for the owner: docs/design/10 is still open, docs/design/13 §10). Built in code after
// "Kip the Keycap" in the owner's Makey Holiday World (reference/holiday-world/play/games/holiday-world-kip.js):
// a chunky white keycap with a banana riding on top, big eyes, pink cheeks, red legs and white sneakers.
// Ours is drawn with the world's own toon materials and ink outline, and keeps the old walker's contract
// (engine/player.js syncAvatar, main.js): userData.setFace(emoji), .face, .shadow, .update(dt, player).
//   - the crew's face is a round sticker on the BACK of the key: the side you see while you walk up the screen;
//   - the holiday scarf, the hats and the clip-cable tail are left out (show less; no rope to simulate).
// 9 draw calls (the old walker: 10). `?hero=walker` brings the old walker back (world/characters.js makeAvatar).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Q } from '../engine/quality.js';
import { toon, canvasTex, blobShadow } from '../engine/toybox.js';
import { CLIP, INK } from '../engine/clip-palette.js';

const S = 1.6;   // the key is ~1.6 wide and ~2 tall with its banana: the old walker's footprint

export function makeKip(emoji = '🌮') {
  const g = new THREE.Group(), body = new THREE.Group(); body.scale.setScalar(S); g.add(body);
  const low = Q.tier === 'low';
  const c0 = new THREE.Color(), c1 = new THREE.Color();
  /** parts [geometry, color | (x, y, z) => color] → one non-indexed vertex-colored geometry. */
  const bake = (parts) => mergeGeometries(parts.map(([geo, col]) => {
    const q = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(q.attributes)) if (!['position', 'normal'].includes(k)) q.deleteAttribute(k);
    const P = q.attributes.position, a = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { if (typeof col === 'function') col(P.getX(i), P.getY(i), P.getZ(i), c0); else c0.set(col); a[i * 3] = c0.r; a[i * 3 + 1] = c0.g; a[i * 3 + 2] = c0.b; }
    q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q;
  }));
  const at = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => geo.scale(sx, sy, sz).translate(x, y, z);
  const mesh = (geo, m, cast = true, parent = body) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast && !low; parent.add(o); return o; };
  const skin = toon('#ffffff', { vc: true });

  // ---- the keycap: a rounded box, narrower at the top, with a shallow dish in the top face ----
  const CAP_Y = 1.06, CAP_H = 0.84, CAP_W = 1.14;
  const cap = (grow = 0) => {
    const q = new RoundedBoxGeometry(CAP_W + grow * 2, CAP_H + grow * 2, CAP_W + grow * 2, low ? 2 : 4, 0.16 + grow);
    const P = q.attributes.position, h = CAP_H / 2 + grow;
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i), t = (y + h) / (2 * h), s = 1 - 0.2 * t;   // the taper
      let x = P.getX(i) * s, z = P.getZ(i) * s, yy = y;
      if (!grow && y > h - 0.06) yy -= 0.055 * Math.max(0, 1 - Math.hypot(x, z) / 0.44);   // the dish
      P.setXYZ(i, x, yy, z);
    }
    q.computeVertexNormals(); return q.translate(0, CAP_Y, 0);
  };
  const side0 = new THREE.Color('#aab1c4'), side1 = new THREE.Color('#eef0f6');
  const capColor = (x, y, z, out) => {   // a white top, sides that run from cool gray at the skirt to near white
    const t = (y - (CAP_Y - CAP_H / 2)) / CAP_H;
    if (t > 0.9) out.set('#ffffff'); else out.copy(side0).lerp(side1, Math.min(1, Math.max(0, t / 0.85)));
  };
  const FZ = 0.5;   // the front face (z+) at eye height
  mesh(bake([
    [cap(), capColor],
    [at(new RoundedBoxGeometry(CAP_W + 0.1, 0.13, CAP_W + 0.1, 2, 0.06), 0, CAP_Y - CAP_H / 2 + 0.01, 0), CLIP.red.base],   // the red skirt under the key
    ...[-1, 1].map((sd) => [new THREE.SphereGeometry(0.085, 10, 6).scale(1, 0.75, 0.25).rotateX(-0.12).translate(sd * 0.33, CAP_Y - 0.1, FZ + 0.015), '#ff9db5']),   // cheeks
    [at(new THREE.TorusGeometry(0.075, 0.019, 5, 12, Math.PI).rotateZ(Math.PI).rotateX(-0.12), 0, CAP_Y - 0.08, FZ + 0.03), INK],                          // a small smile
  ]), skin);
  // eyes: tall ink ovals with a white glint; one mesh, so a blink is one scale
  const eyes = mesh(bake([
    ...[-1, 1].flatMap((sd) => [
      [at(new THREE.SphereGeometry(0.105, 12, 8), sd * 0.19, 0, 0, 0.72, 1.12, 0.4), INK],
      [at(new THREE.SphereGeometry(0.034, 8, 6), sd * 0.19 + 0.03, 0.05, 0.035, 1, 1, 0.5), '#ffffff'],
    ]),
  ]), toon('#ffffff', { basic: true, vc: true }), false);
  eyes.position.set(0, CAP_Y + 0.1, FZ - 0.015); eyes.rotation.x = -0.1;
  // the banana on top (it wobbles on a spring)
  const banana = new THREE.Group(); banana.position.set(0, CAP_Y + CAP_H / 2 - 0.02, 0.02); banana.rotation.y = 0.35; banana.scale.setScalar(1.25); body.add(banana);
  {
    const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3((t - 0.5) * 0.82, Math.sin(t * Math.PI) * 0.1 + 0.1, Math.sin(t * Math.PI) * -0.17)); }
    const cv = new THREE.CatmullRomCurve3(pts), N = low ? 10 : 18, R = low ? 6 : 10, pos = [], idx = [];
    const p = new THREE.Vector3(), tn = new THREE.Vector3(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= N; i++) {   // a tube that is fat in the middle and thin at both ends
      const t = i / N, r = 0.03 + Math.sin(t * Math.PI) * 0.105; cv.getPoint(t, p); cv.getTangent(t, tn); n1.crossVectors(tn, up).normalize(); n2.crossVectors(n1, tn).normalize();
      for (let k = 0; k < R; k++) { const a = (k / R) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; pos.push(p.x + n1.x * c + n2.x * s, p.y + n1.y * c + n2.y * s, p.z + n1.z * c + n2.z * s); }
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < R; k++) { const a = i * R + k, b = i * R + (k + 1) % R, c = a + R, d = b + R; idx.push(a, b, c, b, d, c); }
    const tube = new THREE.BufferGeometry(); tube.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tube.setIndex(idx); tube.computeVertexNormals();
    const peel = (x, y, z, out) => { out.set(Math.abs(x) > 0.36 ? CLIP.banana.shade : CLIP.banana.base); };
    mesh(bake([
      [tube, peel],
      [at(new THREE.SphereGeometry(0.045, 8, 6), 0.41, 0.1, 0), '#6b4a1a'],
      [new THREE.CylinderGeometry(0.026, 0.036, 0.11, 6).rotateZ(1.0).translate(-0.43, 0.13, 0), '#6b4a1a'],
    ]), skin, true, banana);
  }
  // legs: a red leg, a white sock band, a white sneaker with an ink sole; the pivot is the hip
  const HIP = 0.62;
  const legs = [-1, 1].map((sd) => {
    const leg = mesh(bake([
      [at(new THREE.CapsuleGeometry(0.12, 0.26, 3, low ? 6 : 10), 0, -0.22, 0), CLIP.red.base],
      [new THREE.TorusGeometry(0.12, 0.02, 4, 12).rotateX(Math.PI / 2).translate(0, -0.2, 0), '#ffffff'],
      [at(new RoundedBoxGeometry(0.31, 0.17, 0.46, 2, 0.07), 0, -0.5, 0.08), '#ffffff'],
      [at(new THREE.BoxGeometry(0.32, 0.05, 0.47), 0, -0.595, 0.08), INK],
    ]), skin);
    leg.position.set(sd * 0.28, HIP, 0);
    return leg;
  });
  // the ink line (an inverted hull) and the x-ray silhouette where a building hides you (as the old walker)
  const hull = () => { const q = cap(0.05).toNonIndexed(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; };
  mesh(hull(), toon(INK, { basic: true, side: THREE.BackSide }), false);
  body.traverse((o) => { if (o.isMesh) o.renderOrder = 5; });
  const xray = mesh(hull(), new THREE.MeshBasicMaterial({ color: '#4a3d6e', depthWrite: false, depthFunc: THREE.GreaterDepth }), false); xray.renderOrder = 4;
  // the crew face: a round sticker on the back of the key
  const badge = mesh(new THREE.CircleGeometry(0.27, 20), new THREE.MeshBasicMaterial({ transparent: true }), false);
  badge.position.set(0, CAP_Y + 0.02, -0.535); badge.rotation.set(0.12, Math.PI, 0); badge.renderOrder = 6;
  g.userData.setFace = (e) => {
    if (badge.material.map) badge.material.map.dispose();
    badge.material.map = canvasTex(128, 128, (c) => { c.fillStyle = '#ffffff'; c.strokeStyle = INK; c.lineWidth = 10; c.beginPath(); c.arc(64, 64, 56, 0, 7); c.fill(); c.stroke(); c.font = '70px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e, 64, 70); });
    badge.material.needsUpdate = true;
  };
  g.userData.setFace(emoji);
  g.userData.shadow = blobShadow(0.9, 0.5);
  g.userData.hero = 'kip';

  // ---- motion: procedural, driven by the physics body it is handed (engine/player.js syncAvatar) ----
  let t = Math.random() * 3, walk = 0, wasGrounded = true, landT = 9, landA = 0, airV = 0, bA = 0, bV = 0, prevYaw = null, lean = 0;
  g.userData.update = (dt, p) => {
    t += dt;
    const k = p.reduceMotion ? 0.5 : 1, sp = p.speed || 0, grounded = p.grounded !== false;
    walk += ((grounded && sp > 0.8 ? 1 : 0) - walk) * Math.min(1, dt * 12);
    if (!grounded) airV = p.vel ? p.vel.y : 0;
    if (grounded && !wasGrounded) { landT = 0; landA = Math.min(0.3, 0.07 + Math.abs(airV) * 0.022) * k; bV -= 3 * k; }
    wasGrounded = grounded; landT += dt;
    const ph = (p.bob || 0) * 1.6;                        // one |sin| hump = one step (the same phase as the hop)
    let sy = 1 + Math.sin(t * 2.6) * 0.02 * (1 - walk);   // breathe
    sy -= Math.cos(ph * 2) * 0.045 * walk * k;            // a key press on each footfall
    if (!grounded) sy += Math.min(0.12, Math.abs(airV) * 0.014) * k;
    sy -= landA * Math.exp(-landT * 9) * Math.cos(landT * 19);
    const sxz = 1 + (1 / Math.sqrt(sy) - 1) * 0.7;
    body.scale.set(S * sxz, S * sy, S * sxz);
    lean += (0.13 * walk * k - lean) * Math.min(1, dt * 8);
    body.rotation.x = lean; body.rotation.z = Math.sin(ph) * 0.07 * walk * (p.reduceMotion ? 0 : 1);
    const blink = (t % 3.4) < 0.12 || ((t + 1.3) % 7.9) < 0.1;
    eyes.scale.y = blink ? 0.12 : 1;
    legs.forEach((leg, i) => {
      const a = ph + (i ? Math.PI : 0), air = grounded ? 0 : 1;
      leg.rotation.x = -Math.sin(a) * 0.85 * walk + air * (i ? 0.5 : -0.35);
      leg.position.y = HIP + Math.max(0, Math.cos(a)) * 0.07 * walk + (sy - 1) * 0.2;
    });
    // the banana: a soft spring kicked by turning, steps and landings
    const yaw = p.yaw || 0, dYaw = prevYaw == null ? 0 : ((yaw - prevYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; prevYaw = yaw;
    bV += (-bA * 90 - bV * 8) * dt - dYaw * 5 * k - Math.cos(ph) * walk * dt * 7 * k;
    bA = Math.max(-0.5, Math.min(0.5, bA + bV * dt));
    banana.rotation.z = bA; banana.rotation.x = bA * 0.3;
  };
  g.userData.update(0, {});
  return g;
}
