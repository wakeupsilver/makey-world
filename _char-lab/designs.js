// THROWAWAY character lab (docs/design/10-OVERWORLD-CHARACTER.md) — the three candidate walkers.
//   A  makeWalker('a')  KEYCAP   a walking toy keyboard key: crew face on the key top, crew color = key color
//   B  makeWalker('b')  VINYL    a big-headed vinyl toy kid in a crew-color helmet, crew face on the helmet
//   C  makeWalker('c')  CLIP     an alligator-clip critter: silver jaws, crew-color sleeve, crew face on its back
// Every walker honours the contract engine/player.js already has for player.avatar (world/characters.js
// makeAvatar): a Group that faces +Z with userData.setFace(emoji), userData.shadow and userData.update(dt, player)
// — so it can be dropped into the live game unchanged (shoot.mjs does exactly that for the in-world renders).
// New on top: userData.setColor(clip), setCable(clip), press(), pop(), wiggle().
import * as THREE from 'three';
import { buildRig, keycapGeometry, place, rbox, Motion } from './rig.js';
import { SILVER, INK } from '../js/engine/clip-palette.js';

const WHITE = '#ffffff', PINK = '#ff9db0';
const cylX = (r, h, seg) => new THREE.CylinderGeometry(r, r, h, seg).rotateZ(Math.PI / 2);
const cylZ = (r0, r1, h, seg) => new THREE.CylinderGeometry(r0, r1, h, seg).rotateX(Math.PI / 2);   // r0 at +Z
const ball = (r, seg = 10) => new THREE.SphereGeometry(r, seg, Math.max(5, Math.round(seg * 0.7)));

/** The round crew-face sticker lying flat (emoji "up" = −Z = up-screen under the fixed follow camera). */
function sticker(r, y, z, low, baseH = 0.07) {
  return [
    { geo: place(new THREE.CylinderGeometry(r + 0.03, r + 0.03, baseH, low ? 14 : 24), [0, y - baseH / 2, z]), color: WHITE, bone: 'face', grow: 0.06 },
    { geo: place(new THREE.CircleGeometry(r, low ? 14 : 24).rotateX(-Math.PI / 2), [0, y + 0.012, z]), face: true, bone: 'face', outline: false },
  ];
}
/** Two ink eyes + glints (+ a smile unless low) on a face plane at z, tilted back by `tilt`. */
function eyes(x, y, z, r, tilt, low, smileY = null) {
  const parts = [];
  for (const s of [-1, 1]) {
    parts.push({ geo: place(ball(r, low ? 8 : 12), [s * x, y, z], [-tilt, 0, 0], [1, 1.28, 0.45]), color: INK, bone: 'eyes', outline: false });
    parts.push({ geo: place(ball(r * 0.34, 6), [s * x + r * 0.3, y + r * 0.5, z + r * 0.42 - tilt * r * 0.5]), color: WHITE, bone: 'eyes', outline: false });
  }
  if (smileY != null && !low) parts.push({ geo: place(new THREE.TorusGeometry(r * 0.7, r * 0.2, 5, 8, Math.PI).rotateZ(Math.PI), [0, smileY, z + (y - smileY) * Math.tan(tilt) + 0.02], [-tilt, 0, 0]), color: INK, bone: 'body', outline: false });
  return parts;
}
/** Two stub legs with chunky white shoes. */
function legs(x, hipY, r, shoe, low, names = ['legL', 'legR'], z = 0) {
  const parts = [];
  [-1, 1].forEach((s, i) => {
    parts.push({ geo: place(new THREE.CylinderGeometry(r, r, hipY - 0.1, low ? 6 : 8), [s * x, (hipY + 0.1) / 2, z]), color: INK, bone: names[i], outline: false });
    parts.push({ geo: place(rbox(shoe[0], shoe[1], shoe[2], 0.11, low ? 1 : 2), [s * x, shoe[1] / 2, z + shoe[2] * 0.2]), color: WHITE, bone: names[i], grow: 0.055 });
  });
  return parts;
}
/** Two stub arms with white mitts. shoulder / hand are given for the +x arm; the other one is mirrored. */
function arms(shoulder, hand, r, mitt, color, low) {
  const parts = [];
  [-1, 1].forEach((s, i) => {
    const a = new THREE.Vector3(s * shoulder[0], shoulder[1], shoulder[2]), b = new THREE.Vector3(s * hand[0], hand[1], hand[2]);
    const d = b.clone().sub(a), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    const g = new THREE.CylinderGeometry(r, r, d.length(), low ? 6 : 8); g.applyQuaternion(q); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    parts.push({ geo: g, color, bone: i ? 'armR' : 'armL', outline: color !== INK });
    parts.push({ geo: place(ball(mitt, low ? 7 : 10), [b.x, b.y, b.z]), color: WHITE, bone: i ? 'armR' : 'armL', grow: 0.055 });
  });
  return parts;
}
/**
 * The alligator-clip cable tail (district color): a tube on three soft bones, ending in a little clip whose top
 * jaw is its own bone. pts are in model space in the x = 0 plane. end: 'clip' | 'plug'.
 */
function cable(parent, pts, r, low, end = 'clip') {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const J = [0, 0.36, 0.7], W = 0.13;
  const bones = [['tail1', parent, pts[0]], ['tail2', 'tail1', curve.getPointAt(J[1]).toArray()], ['tail3', 'tail2', curve.getPointAt(J[2]).toArray()]];
  const skin = (p, uv) => {
    const u = uv.x;
    for (let j = 1; j < 3; j++) if (u < J[j] + W) { const k = Math.max(0, Math.min(1, (u - (J[j] - W)) / (2 * W))); return k <= 0 ? [[`tail${j}`, 1]] : [[`tail${j}`, 1 - k], [`tail${j + 1}`, k]]; }
    return [['tail3', 1]];
  };
  const seg = low ? 9 : 16, rad = low ? 5 : 7;
  const parts = [{ geo: new THREE.TubeGeometry(curve, seg, r, rad), og: new THREE.TubeGeometry(curve, seg, r + 0.055, rad), color: 'cable', skin }];
  const tip = curve.getPointAt(1), dir = curve.getTangentAt(1).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  const at = (g, z, extra = null) => { if (extra) g.applyMatrix4(extra); g.translate(0, 0, z); g.applyQuaternion(q); g.translate(tip.x, tip.y, tip.z); return g; };
  if (end === 'clip') {
    const hinge = tip.clone().addScaledVector(dir, 0.36);
    bones.push(['jaw', 'tail3', hinge.toArray()]);
    parts.push({ geo: at(cylZ(0.13, 0.18, 0.42, low ? 6 : 10), 0.15), color: 'cable', bone: 'tail3', grow: 0.055 });   // the clip's rubber boot
    for (const s of [-1, 1]) {
      const m = new THREE.Matrix4().makeRotationX(-s * 0.3).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.26));
      parts.push({ geo: at(taperSlab(0.3, 0.08, 0.2, 0.06, 0.52), 0.08, m), color: SILVER, bone: s > 0 ? 'jaw' : 'tail3', grow: 0.05 });
    }
  } else {
    parts.push({ geo: at(ball(r * 2.1, low ? 7 : 10), 0.06), color: 'cable', bone: 'tail3', grow: 0.05 });
    parts.push({ geo: at(cylZ(0.05, 0.07, 0.22, 6), 0.3), color: SILVER, bone: 'tail3', grow: 0.04 });
  }
  return { bones, parts };
}
/** A slab that tapers along Z, centered on z = 0: (w0 × h0) at the back, (w1 × h1) at the front. */
function taperSlab(w0, h0, w1, h1, len) {
  const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getZ(i); p.setXYZ(i, p.getX(i) * (w0 + (w1 - w0) * k), p.getY(i) * (h0 + (h1 - h0) * k), (k - 0.5) * len); }
  const out = g.toNonIndexed(); out.computeVertexNormals(); return out;
}
function tailPose(B, c, k = 1) {
  B.tail1.rotation.set(c.tailLift * 0.5, c.tail[0] * k, 0); B.tail2.rotation.set(c.tailLift * 0.3, c.tail[1] * k, 0); B.tail3.rotation.set(c.tailLift * 0.2, c.tail[2] * k, 0);
  if (B.jaw) B.jaw.rotation.x = -c.jaw * 0.5;
}

// ================================================================================================ A · KEYCAP
function keycap(o) {
  const low = o.low, H0 = 0.68, H = 1.08, top = H0 + H, OZ = -0.1;
  // the sculpted key: 1.9 × 1.62 at the base, 1.5 × 1.3 at the top, the top set back so the front face slopes
  const K = { wb: 1.9, db: 1.62, wt: 1.5, dt: 1.3, h: H, rb: 0.36, rt: 0.32, n: low ? 3 : 5, oz: OZ };
  const frontZ = (y) => K.db / 2 + ((K.dt / 2 + OZ) - K.db / 2) * ((y - H0) / H), sideX = (y) => K.wb / 2 + (K.wt / 2 - K.wb / 2) * ((y - H0) / H);
  const tilt = Math.atan2(K.db / 2 - (K.dt / 2 + OZ), H), eyeY = H0 + 0.5, armY = H0 + 0.56;
  const tail = cable('body', [[0, 1.1, -0.76], [0, 0.96, -1.2], [0, 1.1, -1.58], [0, 1.46, -1.76]], 0.1, low);
  const bones = [['root', null, [0, 0, 0]], ['body', 'root', [0, H0, 0]], ['face', 'body', [0, top, OZ]], ['eyes', 'body', [0, eyeY, frontZ(eyeY)]],
    ['armL', 'body', [-sideX(armY), armY, 0.05]], ['armR', 'body', [sideX(armY), armY, 0.05]], ['legL', 'root', [-0.46, 0.8, 0.12]], ['legR', 'root', [0.46, 0.8, 0.12]], ...tail.bones];
  const parts = [
    { geo: place(keycapGeometry(K), [0, H0, 0]), color: 'crew', bone: 'body', grow: 0.075 },
    { geo: place(keycapGeometry({ wb: 2.04, db: 1.76, wt: 2.0, dt: 1.72, h: 0.27, rb: 0.42, rt: 0.4, n: low ? 3 : 5 }), [0, H0 - 0.05, 0]), color: 'crewShade', bone: 'body', grow: 0.07 },   // the key's rim
    ...sticker(0.58, top + 0.035, OZ, low),
    ...(o.eyes === false ? [] : eyes(0.36, eyeY, frontZ(eyeY) + 0.005, 0.16, tilt, low, eyeY - 0.17)),
    ...legs(0.46, 0.8, 0.14, [0.54, 0.31, 0.86], low, ['legL', 'legR'], 0.12),
    ...arms([sideX(armY), armY, 0.05], [sideX(armY) + 0.3, armY - 0.25, 0.12], 0.08, 0.2, INK, low),
    ...tail.parts,
  ];
  const rig = buildRig({ bones, parts, low, xray: o.xray, scale: o.scale ?? 0.85 });
  const B = rig.B;
  rig.pose = (c, yaw) => {
    rig.rest();
    B.root.position.y = c.popY; B.root.rotation.y = c.spin * Math.PI * 2;
    B.body.position.y = H0 + c.bob - 0.3 * c.press - 0.16 * c.crouch;           // a key press travels DOWN over the legs
    B.body.scale.set(c.sxz, c.sy, c.sxz); B.body.rotation.set(c.lean, 0, c.roll);
    [B.legL, B.legR].forEach((leg, i) => {
      const s = i ? -1 : 1, down = Math.max(c.press, c.crouch);
      leg.rotation.set(-s * c.swing + (c.popY > 0 ? s * 0.35 : 0), 0, (i ? 1 : -1) * 0.3 * c.press);
      leg.scale.y = 1 - 0.5 * down; leg.position.y += Math.max(0, s * Math.cos(c.phase)) * 0.1 * c.moving;
    });
    [B.armL, B.armR].forEach((arm, i) => { const s = i ? 1 : -1; arm.rotation.set(s * c.swing * 1.1, 0, s * (c.armsUp * 1.9 + c.press * 0.8 + 0.06 * c.idleSway)); });
    B.face.rotation.y = -(yaw + B.root.rotation.y);                              // the legend always reads upright
    B.eyes.scale.y = 1 - 0.88 * c.blink;
    tailPose(B, c);
  };
  return rig;
}

// ================================================================================================ B · VINYL KID
function vinyl(o) {
  const low = o.low;
  const tail = cable('body', [[0, 0.64, -0.5], [0, 0.46, -0.86], [0, 0.56, -1.2], [0, 0.88, -1.38]], 0.07, low);
  const bones = [['root', null, [0, 0, 0]], ['body', 'root', [0, 0.42, 0]], ['head', 'body', [0, 1.02, 0]], ['face', 'head', [0, 2.38, 0]], ['eyes', 'head', [0, 1.38, 0.66]],
    ['armL', 'body', [-0.44, 0.94, 0]], ['armR', 'body', [0.44, 0.94, 0]], ['legL', 'root', [-0.22, 0.46, 0]], ['legR', 'root', [0.22, 0.46, 0]], ...tail.bones];
  const face = eyes(0.37, 1.38, 0.655, 0.13, 0, low, 1.22).map((p) => (p.bone === 'body' ? { ...p, bone: 'head' } : p));
  const parts = [
    { geo: place(rbox(0.8, 0.66, 0.62, 0.27, low ? 1 : 2), [0, 0.73, 0]), color: 'crew', bone: 'body' },
    { geo: place(rbox(0.58, 0.5, 0.3, 0.12, low ? 1 : 2), [0, 0.74, -0.42]), color: WHITE, bone: 'body' },                       // backpack: the cable plugs in here
    { geo: place(rbox(1.5, 1.22, 1.32, 0.44, low ? 1 : 3), [0, 1.63, 0]), color: WHITE, bone: 'head', grow: 0.075 },
    { geo: place(rbox(1.62, 0.6, 1.44, 0.29, low ? 1 : 3), [0, 2.08, 0]), color: 'crew', bone: 'head', grow: 0.075 },            // the helmet
    ...[-1, 1].map((s) => ({ geo: place(cylX(0.22, 0.14, low ? 8 : 12), [s * 0.86, 1.78, 0]), color: '#ffd21a', bone: 'head', grow: 0.05 })),   // toy joint pegs
    ...sticker(0.5, 2.41, 0, low),
    ...face,
    ...[-1, 1].map((s) => ({ geo: place(new THREE.CircleGeometry(0.11, 10), [s * 0.57, 1.22, 0.667]), color: PINK, bone: 'head', outline: false })),
    ...legs(0.22, 0.46, 0.12, [0.38, 0.23, 0.56], low),
    ...arms([0.44, 0.94, 0], [0.68, 0.62, 0.04], 0.085, 0.155, 'crew', low),
    ...tail.parts,
  ];
  const rig = buildRig({ bones, parts, low, xray: o.xray, scale: o.scale ?? 0.85 });
  const B = rig.B;
  rig.pose = (c, yaw) => {
    rig.rest();
    B.root.position.y = c.popY; B.root.rotation.y = c.spin * Math.PI * 2;
    B.body.position.y = 0.42 + c.bob - 0.13 * c.press - 0.1 * c.crouch;
    B.body.scale.set(c.sxz, c.sy, c.sxz); B.body.rotation.set(c.lean * 0.8, 0, c.roll);
    B.head.rotation.set(-c.lean * 0.5 + 0.05 * Math.sin(c.phase * 2) * c.moving - 0.14 * c.armsUp, 0, -c.roll * 1.6 + 0.04 * c.idleSway);   // the big head bobbles
    [B.legL, B.legR].forEach((leg, i) => {
      const s = i ? -1 : 1, down = Math.max(c.press, c.crouch);
      leg.rotation.set(-s * c.swing + (c.popY > 0 ? s * 0.35 : 0), 0, (i ? 1 : -1) * 0.25 * c.press);
      leg.scale.y = 1 - 0.45 * down; leg.position.y += Math.max(0, s * Math.cos(c.phase)) * 0.09 * c.moving;
    });
    [B.armL, B.armR].forEach((arm, i) => { const s = i ? 1 : -1; arm.rotation.set(s * c.swing * 1.2, 0, s * (c.armsUp * 2.2 + c.press * 0.9 + 0.08 * c.idleSway)); });
    B.face.rotation.y = -(yaw + B.root.rotation.y);
    B.eyes.scale.y = 1 - 0.88 * c.blink;
    tailPose(B, c);
  };
  return rig;
}

// ================================================================================================ C · CLIP CRITTER
/** A slab that tapers along +Z from (w0 × h0) at z = 0 to (w1 × h1) at z = len. */
function taper(w0, h0, w1, h1, len) {
  const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1).translate(0, 0, 0.5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getZ(i); p.setXYZ(i, p.getX(i) * (w0 + (w1 - w0) * k), p.getY(i) * (h0 + (h1 - h0) * k), k * len); }
  const out = g.toNonIndexed(); out.computeVertexNormals(); return out;
}
function clip(o) {
  const low = o.low, Y = 0.74, SY = 0.8, HZ = 0.5, JL = 1.0;   // body axis height, its flatness, the jaw hinge, jaw length
  const tail = cable('body', [[0, Y, -1.3], [0, Y - 0.26, -1.66], [0, Y - 0.2, -2.0], [0, Y + 0.16, -2.2]], 0.085, low, 'plug');
  const bones = [['root', null, [0, 0, 0]], ['body', 'root', [0, 0.3, 0]], ['jawT', 'body', [0, Y + 0.07, HZ]], ['jawB', 'body', [0, Y - 0.09, HZ]],
    ['eyes', 'body', [0, 1.3, 0.34]], ['face', 'body', [0, 1.25, -0.42]],
    ['legFL', 'root', [-0.46, 0.42, 0.3]], ['legFR', 'root', [0.46, 0.42, 0.3]], ['legBL', 'root', [-0.42, 0.42, -0.72]], ['legBR', 'root', [0.42, 0.42, -0.72]], ...tail.bones];
  // the rubber sleeve: a lathe along Z, fat behind the jaws, tapering to the cable (a clip's "boot")
  const prof = [[0, -1.34], [0.15, -1.32], [0.22, -1.16], [0.36, -0.96], [0.56, -0.62], [0.63, -0.2], [0.62, 0.2], [0.54, 0.46], [0.4, 0.58], [0, 0.6]].map(([r, a]) => new THREE.Vector2(r, a));
  const sleeve = new THREE.LatheGeometry(prof, low ? 10 : 16).rotateX(Math.PI / 2); sleeve.scale(1, SY, 1); sleeve.translate(0, Y, 0);
  const jaw = (up) => {
    const s = up ? 1 : -1, rot = new THREE.Matrix4().makeRotationX(up ? -0.16 : 0.08), mv = new THREE.Matrix4().makeTranslation(0, Y + (up ? 0.07 : -0.09), HZ);
    const put = (g) => g.applyMatrix4(rot).applyMatrix4(mv);
    const out = [{ geo: put(taper(0.82, 0.2, 0.46, 0.11, JL)), color: SILVER, bone: up ? 'jawT' : 'jawB', grow: 0.06 }];
    const n = low ? 3 : 5;
    for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
      const k = (i + 0.9) / (n + 0.3), w = 0.82 + (0.46 - 0.82) * k;
      out.push({ geo: put(place(new THREE.ConeGeometry(0.07, 0.16, 4), [side * (w / 2 - 0.075), -s * 0.12, k * JL], [up ? Math.PI : 0, 0, 0])), color: WHITE, bone: up ? 'jawT' : 'jawB', outline: false });
    }
    return out;
  };
  const stub = (name, x, z) => [
    { geo: place(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 6), [x, 0.25, z]), color: INK, bone: name, outline: false },
    { geo: place(ball(0.2, low ? 7 : 9), [x * 1.06, 0.11, z + 0.08], [0, 0, 0], [1, 0.6, 1.35]), color: WHITE, bone: name, grow: 0.05 },
  ];
  const parts = [
    { geo: sleeve, color: 'crew', bone: 'body', grow: 0.075 },
    { geo: place(new THREE.TorusGeometry(0.33, 0.045, 5, low ? 9 : 14), [0, Y, -1.02], [0, 0, 0], [1, SY, 1]), color: 'crewShade', bone: 'body', outline: false },   // the boot's grip rib
    ...jaw(true), ...jaw(false),
    ...[-1, 1].flatMap((s) => [
      { geo: place(ball(0.23, low ? 8 : 12), [s * 0.27, 1.3, 0.34]), color: WHITE, bone: 'eyes', grow: 0.055 },
      { geo: place(ball(0.12, low ? 6 : 10), [s * 0.27, 1.34, 0.51], [0, 0, 0], [1, 1.15, 0.6]), color: INK, bone: 'eyes', outline: false },
    ]),
    { geo: place(new THREE.CylinderGeometry(0.5, 0.52, 0.2, low ? 12 : 22), [0, 1.17, -0.42]), color: WHITE, bone: 'face', grow: 0.06 },   // a big round button on its back
    { geo: place(new THREE.CircleGeometry(0.47, low ? 14 : 24).rotateX(-Math.PI / 2), [0, 1.282, -0.42]), face: true, bone: 'face', outline: false },
    ...stub('legFL', -0.46, 0.3), ...stub('legFR', 0.46, 0.3), ...stub('legBL', -0.42, -0.72), ...stub('legBR', 0.42, -0.72),
    ...tail.parts,
  ];
  const rig = buildRig({ bones, parts, low, xray: o.xray, scale: o.scale ?? 0.85 });
  const B = rig.B;
  rig.pose = (c, yaw) => {
    rig.rest();
    B.root.position.y = c.popY; B.root.rotation.y = c.spin * Math.PI * 2;
    B.body.position.y = 0.3 + c.bob * 0.6 - 0.12 * c.press - 0.08 * c.crouch;
    B.body.scale.set(c.sxz, c.sy, c.sxz);
    B.body.rotation.set(c.lean * 0.4 + 0.3 * c.press - 0.35 * c.armsUp, 0.1 * Math.sin(c.phase) * c.moving, c.roll);   // dips its nose to bite the pad; a gator waddle
    const open = 0.06 + 0.04 * c.idleSway + 0.16 * Math.abs(Math.sin(c.phase)) * c.moving - 0.3 * c.press + Math.max(0, c.sy - 1) * 3.2 + 0.75 * c.armsUp;
    B.jawT.rotation.x = -Math.max(-0.16, open); B.jawB.rotation.x = Math.max(-0.08, open * 0.45);
    [B.legFL, B.legFR, B.legBL, B.legBR].forEach((leg, i) => {
      const s = i === 0 || i === 3 ? 1 : -1, down = Math.max(c.press, c.crouch);   // a trot: diagonal pairs
      leg.rotation.set(-s * c.swing * 1.1 + (c.popY > 0 ? (i < 2 ? -0.6 : 0.6) : 0), 0, (i % 2 ? 1 : -1) * 0.35 * c.press);
      leg.scale.y = 1 - 0.4 * down; leg.position.y += Math.max(0, s * Math.cos(c.phase)) * 0.08 * c.moving;
    });
    B.face.rotation.y = -(yaw + B.root.rotation.y + B.body.rotation.y);
    B.eyes.scale.y = 1 - 0.8 * c.blink;
    tailPose(B, c, 1.5);
  };
  return rig;
}

const BUILD = { a: keycap, b: vinyl, c: clip };
export const NAMES = { a: 'KEYCAP', b: 'VINYL KID', c: 'CLIP CRITTER' };
const SHADOW = { a: [1.2, 1.1], b: [0.95, 0.95], c: [0.95, 1.9] };

/** makeWalker('a' | 'b' | 'c', { face, color, cable, low, xray, eyes, cancelHop }) → the avatar Group. */
export function makeWalker(design = 'a', o = {}) {
  const rig = (BUILD[design] || keycap)(o), g = rig.group, motion = new Motion(), sh = g.userData.shadow;
  rig.setColor(o.color || 'red'); rig.setCable(o.cable || 'red'); rig.setFace(o.face || '🌮');
  sh.scale.set(SHADOW[design][0], 1, SHADOW[design][1]);
  const apply = (c) => { rig.pose(c, g.rotation.y); sh.rotation.y = g.rotation.y; const k = 1 - Math.min(0.45, c.popY * 0.3); sh.scale.set(SHADOW[design][0] * k, 1, SHADOW[design][1] * k); };
  Object.assign(g.userData, {
    design, rig, motion, face: o.face || '🌮',
    setFace: (e) => rig.setFace(e), setColor: (c) => rig.setColor(c), setCable: (c) => rig.setCable(c),
    press: () => motion.press(), pop: () => motion.pop(), wiggle: () => motion.wiggle(),
    /** Called by engine/player.js syncAvatar every frame (after it set position + rotation.y). */
    update(dt, p) {
      // today's player.js adds its own toy hop to the avatar; the walker does its own, so take that one back out
      if (o.cancelHop && p && !p.reduceMotion && p.grounded && (p.speed || 0) > 1) rig.inner.position.y = -Math.abs(Math.sin(p.bob * 1.6)) * 0.16; else rig.inner.position.y = 0;
      apply(motion.step(dt, p));
    },
    /** Freeze a pose for a render: the lab sets motion fields by hand, then calls this. */
    refresh(reduce = false, grounded = true) { apply(motion.channels(reduce, grounded)); },
  });
  g.userData.refresh();
  return g;
}
