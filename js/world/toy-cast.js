// The toy cast (docs/design/13 §12): Memo, Tally, Quill, Rita, Wren, the kids, Ohm and Static in the SAME toy family
// as the keycap hero (world/kip.js) — chunky, a big head, the hero's face (tall ink eyes with a glint, pink cheeks,
// a small smile), two or three brand colours each, toon materials and the ink line. Colours and key features follow
// the 2D portraits in web/shared/cast.js (Memo's banana cap and mustache, Tally's red beanie and cyan hoodie,
// Quill's curls and cyan headphones, Ohm's white head box and cyan door face, Static's purple fuzz and whiskers),
// so the 3D and the 2D read as one character.
//
// Cheap: everything rigid is baked into vertex-coloured meshes. A person is body + head + eyes + two mitts (5 draw
// calls), plus two ink hulls on MEDIUM+ (7) and a mouth only while talking. The old rig was ~16.
// Contract (unchanged, world/characters.js): an Object3D whose userData = { name, head, st, say(sec), gesture(name,
// sec), update(dt, t, lookAt) }. `head` is where the speech bubble hangs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Q } from '../engine/quality.js';
import { toon, roundedBoxGeometry } from '../engine/toybox.js';
import { CLIP, C, INK, CYAN, SILVER } from '../engine/clip-palette.js';

const PINK = '#ff5fa2', BLUSH = '#ff9db5', PURPLE = '#5b0ecc', NAVY = '#26407a', WHITE = '#ffffff';

/** The cast. top / bottom = shirt and trousers; hat, hair, extra = the features the portrait is known by. */
export const TOY_CAST = {
  memo:   { name: 'MEMO',  skin: '#c98552', top: C.red,    bottom: WHITE,     hair: '#4a2410', hat: 'cap',    hatColor: C.banana, brim: C.orange, extra: ['apron', 'mustache', 'spatula'], legs: false, scale: 0.9 },
  tally:  { name: 'TALLY', skin: '#a86b45', top: CYAN,     bottom: INK,       hair: '#2b1408', hat: 'beanie', hatColor: C.red, pom: C.banana, extra: ['ponytail', 'hood', 'board'], scale: 1.1 },
  quill:  { name: 'QUILL', skin: '#d29a6c', top: PURPLE,   bottom: INK,       hair: '#2a140c', hat: 'headphones', hatColor: CYAN, hairStyle: 'cloud', extra: ['scarf'], scarf: PINK, scale: 1.1 },
  busker: { name: 'RITA',  skin: '#a8714c', top: PINK,     bottom: INK,       hair: '#1c0f0a', hat: 'beanie', hatColor: C.banana, pom: WHITE, hairStyle: 'curly', extra: [], scale: 1.05 },
  wren:   { name: 'WREN',  skin: '#a8724e', top: NAVY,     bottom: INK,       hair: '#dfe3ec', hat: 'none', hairStyle: 'bun', extra: ['scarf', 'glasses'], scarf: C.banana, scale: 1.02 },
  kid:    { name: '',      skin: '#e0a878', top: C.orange, bottom: NAVY,      hair: '#3a2210', hat: 'none', hairStyle: 'short', extra: [], scale: 0.95 },
};

const col = new THREE.Color();
/** parts [geometry, color | (x, y, z, out) => void] → one non-indexed vertex-coloured geometry. */
function bake(parts) {
  return mergeGeometries(parts.map(([geo, c]) => {
    const q = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
    const P = q.attributes.position, a = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { if (typeof c === 'function') c(P.getX(i), P.getY(i), P.getZ(i), col); else col.set(c); a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q;
  }));
}
const at = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => geo.scale(sx, sy, sz).translate(x, y, z);
const hullGeo = (gs) => mergeGeometries(gs.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; }));
const skinMat = () => toon(WHITE, { vc: true }), flatMat = () => toon(WHITE, { basic: true, vc: true }), inkHull = () => toon(INK, { basic: true, side: THREE.BackSide });

/** The hero's eyes: tall ink ovals with a white glint, one mesh (a blink is one scale). gap = half the distance between them. */
function eyesGeo(gap, s = 1) {
  return bake([-1, 1].flatMap((sd) => [
    [at(new THREE.SphereGeometry(0.105 * s, 12, 8), sd * gap, 0, 0, 0.74, 1.14, 0.4), INK],
    [at(new THREE.SphereGeometry(0.035 * s, 8, 6), sd * gap + 0.032 * s, 0.052 * s, 0.036 * s, 1, 1, 0.5), WHITE],
  ]));
}
const smileGeo = (r = 0.085) => new THREE.TorusGeometry(r, 0.021, 5, 12, Math.PI).rotateZ(Math.PI);
const mouthGeo = (w = 0.1) => bake([[at(new THREE.SphereGeometry(w, 12, 8), 0, 0, 0, 1, 0.8, 0.3), INK], [at(new THREE.SphereGeometry(w * 0.55, 8, 6), 0, -w * 0.32, 0.012, 1, 0.5, 0.3), PINK]]);

/**
 * The shared motion: breathe, look at you, blink, talk, and the gestures dialogue and the activities ask for
 * ('wave' | 'cheer' | 'point'). mitts = [left, right] meshes with a rest position; o.cook = Memo's flipping hand.
 */
function rig(root, { name, body, head, eyes, mouth, mitts, anchor, cook = false, clampY = 1.0, foot }) {
  const st = { blink: 2, talk: 0, gesture: null, gt: 0 };
  const tmp = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), eul = new THREE.Euler();
  const rest = mitts.map((m) => m.position.clone()), goal = new THREE.Vector3();
  root.userData = {
    name, head: anchor, st, foot,   // foot: the figure's half width in metres, head and hair included (before the root's scale); kit.js sizes the collision box from it
    say(seconds = 2) { st.talk = seconds; },
    gesture(g, seconds = 1.6) { st.gesture = g; st.gt = seconds; },
    update(dt, t, lookAt) {
      const sy = 1 + Math.sin(t * 2.4) * 0.018; body.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
      q0.copy(head.quaternion);
      if (lookAt && root.parent) {
        head.lookAt(tmp.copy(lookAt)); eul.setFromQuaternion(head.quaternion, 'YXZ');
        eul.y = THREE.MathUtils.clamp(eul.y, -clampY, clampY); eul.x = THREE.MathUtils.clamp(eul.x, -0.35, 0.3); eul.z = 0; q1.setFromEuler(eul);
      } else q1.setFromEuler(eul.set(0, Math.sin(t * 0.6) * 0.4, 0));
      head.quaternion.copy(q0).slerp(q1, Math.min(1, dt * 4));
      st.blink -= dt; if (st.blink < 0) st.blink = 2 + Math.random() * 3;
      eyes.scale.y = st.blink < 0.12 ? 0.12 : 1;
      st.talk = Math.max(0, st.talk - dt);
      if (mouth) { mouth.visible = st.talk > 0; if (mouth.visible) mouth.scale.y = 0.45 + Math.abs(Math.sin(t * 15)) * 0.75; }
      st.gt = Math.max(0, st.gt - dt); if (st.gt === 0) st.gesture = null;
      const ease = Math.min(1, dt * 9), g = st.gesture;
      mitts.forEach((m, i) => {
        const r = rest[i], right = i === 1; goal.copy(r); goal.y += Math.sin(t * 2.4 + i * 2) * 0.02;
        if (g === 'cheer') goal.set(r.x * 1.12, r.y + 1.02 + Math.abs(Math.sin(t * 9)) * 0.12, r.z);
        else if (g === 'wave' && right) goal.set(r.x * 1.2 + Math.sin(t * 11) * 0.16, r.y + 0.98, r.z);
        else if (g === 'point' && right) goal.set(r.x * 0.7, r.y + 0.32, r.z + 0.62);
        else if (cook && right) { goal.set(r.x * 0.84, r.y + 0.16 + Math.abs(Math.sin(t * 5)) * 0.16, r.z + 0.3); m.rotation.x = -0.5 + Math.sin(t * 5 + 0.6) * 0.45; }
        m.position.lerp(goal, ease);
      });
    },
  };
  root.userData.update(0, 0, null);
  return root;
}

// ---------------------------------------------------------------- the people
const HEAD = { y: 1.44, a: 0.52, b: 0.47, c: 0.5 };   // the head: an egg lying wide (centre height, half width / height / depth)
const zOn = (x, y) => HEAD.c * Math.sqrt(Math.max(0.05, 1 - (x / HEAD.a) ** 2 - (y / HEAD.b) ** 2));   // the face surface

export function makeToyPerson(spec) {
  const s = { scale: 1, legs: true, hairStyle: 'none', hat: 'none', extra: [], ...spec };
  const low = Q.tier === 'low', seg = low ? 12 : 22, ring = low ? 8 : 14;
  const root = new THREE.Group(), fig = new THREE.Group(); root.add(fig);
  fig.scale.setScalar(s.scale); if (!s.legs) fig.position.y = 0.35 * s.scale;   // Memo stands behind his counter
  const has = (k) => s.extra.includes(k);
  const mesh = (geo, m, parent = fig, cast = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast && !low; parent.add(o); return o; };

  // ---- body: a bean (hips wider than shoulders), trousers below the belt line, two shoes ----
  const prof = (grow = 0) => [[0.001, 0.1], [0.3, 0.11], [0.44, 0.2], [0.48, 0.4], [0.45, 0.66], [0.38, 0.88], [0.27, 1.02], [0.16, 1.08], [0.001, 1.1]].map(([r, y], i, arr) => new THREE.Vector2(r > 0.01 ? r + grow : 0.001, y + (i === 0 ? -grow : i === arr.length - 1 ? grow : 0)));
  const curve = (pts) => (low ? pts : new THREE.SplineCurve(pts).getPoints(18));
  const bodyParts = [
    [new THREE.LatheGeometry(curve(prof()), seg), (x, y, z, out) => out.set(y < 0.4 ? s.bottom : s.top)],
    ...(s.legs ? [-1, 1].map((sd) => [at(new THREE.SphereGeometry(0.2, ring, low ? 6 : 8), sd * 0.21, 0.11, 0.1, 1, 0.56, 1.35), WHITE]) : []),
  ];
  if (has('apron')) bodyParts.push([at(roundedBoxGeometry(0.52, 0.56, 0.1, 0.05, 1), 0, 0.62, 0.42).rotateX(0), WHITE], [at(roundedBoxGeometry(0.2, 0.13, 0.05, 0.02, 1), 0, 0.56, 0.49), C.banana]);
  if (has('scarf')) bodyParts.push([at(new THREE.TorusGeometry(0.27, 0.1, 6, ring).rotateX(Math.PI / 2), 0, 1.02, 0.02, 1, 0.8, 1), s.scarf], [at(roundedBoxGeometry(0.17, 0.36, 0.08, 0.04, 1), 0.16, 0.84, 0.36).rotateZ(0), s.scarf]);
  if (has('hood')) bodyParts.push([at(new THREE.TorusGeometry(0.29, 0.085, 6, ring).rotateX(Math.PI / 2), 0, 1.0, -0.02, 1, 0.8, 1), '#0080a9'], ...[-1, 1].map((sd) => [at(new THREE.CapsuleGeometry(0.022, 0.2, 2, 6), sd * 0.1, 0.8, 0.41), C.banana]));
  if (has('board')) bodyParts.push([at(roundedBoxGeometry(0.34, 1.06, 0.07, 0.03, 1), -0.62, 0.58, -0.18).rotateZ(0), C.orange], ...[0.22, 0.94].map((y) => [at(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 8).rotateZ(Math.PI / 2), -0.62, y, -0.26), C.banana]));
  const body = mesh(bake(bodyParts), skinMat());
  if (!low) mesh(hullGeo([new THREE.LatheGeometry(curve(prof(0.045)), seg)]), inkHull(), body, false);

  // ---- head: the egg, the cheeks and the smile, the hair and the hat — one mesh ----
  const head = new THREE.Group(); head.position.y = HEAD.y; fig.add(head);
  const egg = (grow = 0) => at(new THREE.SphereGeometry(1, seg, low ? 10 : 16), 0, 0, 0, HEAD.a + grow, HEAD.b + grow, HEAD.c + grow);
  /** A shell over the top of the head: `down` = how far it comes down (0…1 of a half sphere), tipped back by `tip`. */
  const shell = (grow, down, tip, y = 0) => at(new THREE.SphereGeometry(1, seg, low ? 6 : 9, 0, Math.PI * 2, 0, Math.PI * 0.5 * down), 0, 0, 0, HEAD.a + grow, HEAD.b + grow, HEAD.c + grow).rotateX(-tip).translate(0, y, 0);
  const EY = 0.03, MY = -0.2, gap = 0.19;
  const parts = [
    [egg(), s.skin],
    ...[-1, 1].map((sd) => [new THREE.SphereGeometry(0.085, 10, 6).scale(1, 0.72, 0.25).rotateY(sd * 0.55).translate(sd * 0.34, -0.12, zOn(0.34, -0.12) + 0.005), BLUSH]),
    [smileGeo().translate(0, MY + 0.05, zOn(0, MY) + 0.02), INK],
    ...[-1, 1].map((sd) => [at(new THREE.SphereGeometry(0.09, 8, 6), sd * (HEAD.a - 0.01), -0.03, -0.02, 0.5, 1, 0.8), s.skin]),   // ears
  ];
  const hairC = s.hair, ballGeo = (r) => (low ? new THREE.IcosahedronGeometry(r, 0) : new THREE.SphereGeometry(r, 10, 7));
  if (s.hairStyle === 'short') parts.push([shell(0.035, 1.02, 0.5), hairC]);
  if (s.hairStyle === 'bun') parts.push([shell(0.035, 1.05, 0.55), hairC], [at(ballGeo(0.19), 0, HEAD.b + 0.1, -0.12), hairC], [new THREE.CylinderGeometry(0.025, 0.025, 0.62, 6).rotateZ(1.25).translate(0, HEAD.b + 0.13, -0.12), C.banana]);
  if (s.hairStyle === 'cloud') {   // Quill's curl cloud: the portrait's eight puffs
    parts.push([shell(0.04, 1.0, 0.5), hairC]);
    for (const [x, y, z, r] of [[0, 0.52, -0.02, 0.2], [-0.27, 0.43, 0.0, 0.18], [0.27, 0.43, 0.0, 0.18], [-0.47, 0.2, -0.08, 0.17], [0.47, 0.2, -0.08, 0.17], [-0.3, 0.3, -0.34, 0.2], [0.3, 0.3, -0.34, 0.2], [0, 0.36, -0.42, 0.2], [-0.4, -0.12, -0.26, 0.16], [0.4, -0.12, -0.26, 0.16]]) parts.push([at(ballGeo(r), x, y, z), hairC]);
  }
  if (s.hairStyle === 'curly') for (let i = 0; i < 9; i++) { const a = Math.PI * (0.08 + i / 8 * 0.84) + Math.PI; parts.push([at(ballGeo(0.15), Math.cos(a) * 0.47, -0.06 - Math.abs(Math.cos(a)) * 0.1, Math.sin(a) * 0.44 - 0.02), hairC]); }
  if (has('ponytail')) parts.push([at(ballGeo(0.17), 0.3, 0.02, -0.5), hairC], [at(ballGeo(0.13), 0.38, -0.2, -0.58), hairC], [at(new THREE.TorusGeometry(0.08, 0.04, 5, 10), 0.24, 0.12, -0.44).rotateY(0), PINK], [shell(0.03, 1.12, 0.62), hairC]);
  if (s.hat === 'cap') parts.push(
    [shell(0.05, 0.98, 0.42, 0.02), s.hatColor],
    [at(new THREE.CylinderGeometry(0.4, 0.42, 0.07, ring, 1, false, -Math.PI / 2, Math.PI), 0, 0.29, 0.36, 1, 1, 0.95).rotateX(0.16), s.brim || s.hatColor],
    [at(ballGeo(0.07), 0, HEAD.b + 0.05, -0.2), C.red]);
  if (s.hat === 'beanie') parts.push(
    [shell(0.06, 0.92, 0.4, 0.05).scale(1, 1.1, 1), s.hatColor],
    [at(new THREE.TorusGeometry(0.5, 0.085, 6, seg).rotateX(Math.PI / 2), 0, 0, 0, 1.06, 1, 1.03).rotateX(-0.4).translate(0, 0.1, -0.02), s.hatColor === C.red ? WHITE : CLIP.banana.shade],
    [at(ballGeo(0.13), 0, HEAD.b + 0.2, -0.2), s.pom || WHITE]);
  if (s.hat === 'headphones') parts.push(
    [new THREE.TorusGeometry(0.58, 0.05, 6, ring, Math.PI).scale(1, 0.98, 1).translate(0, 0, -0.02), s.hatColor],
    ...[-1, 1].map((sd) => [at(new THREE.CylinderGeometry(0.17, 0.17, 0.14, ring).rotateZ(Math.PI / 2), sd * (HEAD.a + 0.06), -0.02, -0.02, 1, 1.2, 1), s.hatColor]));
  if (has('mustache')) parts.push(...[-1, 1].map((sd) => [at(new THREE.SphereGeometry(0.1, 8, 6), 0, 0, 0, 1.5, 0.55, 0.5).rotateZ(-sd * 0.3).translate(sd * 0.11, -0.13, zOn(0.11, -0.13) + 0.03), s.hair]), [at(new THREE.SphereGeometry(0.07, 8, 6), 0, -0.07, zOn(0, -0.07) + 0.02, 1, 0.8, 0.8), '#a86a3c']);
  if (has('glasses')) parts.push(...[-1, 1].map((sd) => [new THREE.TorusGeometry(0.115, 0.016, 5, 14).translate(sd * gap, EY, zOn(gap, EY) + 0.05), INK]), [at(new THREE.BoxGeometry(0.16, 0.02, 0.02), 0, EY, zOn(0.08, EY) + 0.05), INK]);
  mesh(bake(parts), skinMat(), head);
  if (!low) mesh(hullGeo([egg(0.04)]), inkHull(), head, false);
  const eyes = mesh(eyesGeo(gap), flatMat(), head, false); eyes.position.set(0, EY, zOn(gap, EY) - 0.012);
  const mouth = mesh(mouthGeo(has('mustache') ? 0.075 : 0.09), flatMat(), head, false); mouth.position.set(0, MY + (has('mustache') ? -0.04 : 0), zOn(0, MY) + 0.012); mouth.visible = false;

  // ---- mitts: two round hands that float at the sides (the hero has none; the cast talk with theirs) ----
  const mitts = [-1, 1].map((sd) => {
    const g = [[new THREE.SphereGeometry(0.15, ring, low ? 6 : 8), has('hood') ? s.top : s.skin]];
    if (sd > 0 && has('spatula')) g.push([at(new THREE.CylinderGeometry(0.022, 0.022, 0.46, 6), 0, 0.3, 0), '#6b4a1a'], [at(roundedBoxGeometry(0.24, 0.26, 0.03, 0.012, 1), 0, 0.62, 0), SILVER]);
    const m = mesh(bake(g), skinMat()); m.position.set(sd * 0.63, 0.66, 0.1); return m;
  });
  const anchor = new THREE.Object3D(); anchor.position.y = (HEAD.y + HEAD.b + (s.hat === 'beanie' ? 0.3 : 0.12)) * s.scale + fig.position.y - 0.3; root.add(anchor);
  return rig(root, { name: s.name, body, head, eyes, mouth, mitts, anchor, cook: has('spatula'), foot: 0.58 * s.scale });   // the head with its hair (0.52 + 0.06) is the widest part
}

// ---------------------------------------------------------------- Ohm
/** Ohm, the gardener robot: a green bean body with a banana panel (a red and a cyan button), a white head box with
 *  a round cyan door for a face, orange ear bolts and a sprout for an antenna (the portrait's features). */
export function makeToyOhm() {
  const low = Q.tier === 'low', seg = low ? 12 : 22, ring = low ? 8 : 14;
  const root = new THREE.Group(), fig = new THREE.Group(); root.add(fig);
  const mesh = (geo, m, parent = fig, cast = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast && !low; parent.add(o); return o; };
  const GREEN = '#8ec640';   // the portrait's leaf green (not the lime of a lesson stop)
  const prof = (grow = 0) => [[0.001, 0.02 - grow], [0.4 + grow, 0.03], [0.5 + grow, 0.14], [0.52 + grow, 0.4], [0.48 + grow, 0.72], [0.36 + grow, 0.92], [0.2 + grow, 1.0], [0.001, 1.02 + grow]].map(([r, y]) => new THREE.Vector2(r, y));
  const curve = (pts) => (low ? pts : new THREE.SplineCurve(pts).getPoints(18));
  const body = mesh(bake([
    [new THREE.LatheGeometry(curve(prof()), seg), (x, y, z, out) => out.set(y < 0.16 ? CLIP.gray.deep : GREEN)],
    [at(roundedBoxGeometry(0.46, 0.34, 0.1, 0.05, 1), 0, 0.52, 0.47), C.banana],
    [at(new THREE.SphereGeometry(0.06, 8, 6), -0.1, 0.54, 0.52, 1, 1, 0.6), C.red], [at(new THREE.SphereGeometry(0.06, 8, 6), 0.1, 0.54, 0.52, 1, 1, 0.6), CYAN],
    [at(new THREE.CylinderGeometry(0.1, 0.12, 0.14, ring), 0, 1.04, 0), SILVER],
  ]), skinMat());
  if (!low) mesh(hullGeo([new THREE.LatheGeometry(curve(prof(0.045)), seg)]), inkHull(), body, false);
  const head = new THREE.Group(); head.position.y = 1.5; fig.add(head);
  const box = (grow = 0) => roundedBoxGeometry(0.98 + grow * 2, 0.86 + grow * 2, 0.8 + grow * 2, 0.22 + grow, low ? 1 : 3);
  const FZ = 0.4;
  mesh(bake([
    [box(), WHITE],
    [at(new THREE.CylinderGeometry(0.36, 0.36, 0.06, seg).rotateX(Math.PI / 2), 0, -0.02, FZ), '#5f5f6b'],     // the door ring
    [at(new THREE.CylinderGeometry(0.3, 0.3, 0.08, seg).rotateX(Math.PI / 2), 0, -0.02, FZ + 0.005), CYAN],    // the door glass
    [smileGeo(0.07).translate(0, -0.12, FZ + 0.06), INK],
    ...[-1, 1].map((sd) => [new THREE.SphereGeometry(0.05, 8, 5).scale(1, 0.7, 0.25).translate(sd * 0.2, -0.1, FZ + 0.045), BLUSH]),
    ...[-1, 1].map((sd) => [at(roundedBoxGeometry(0.14, 0.3, 0.2, 0.05, 1), sd * 0.53, -0.02, 0), C.orange]),   // ear bolts
    [at(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 6), 0, 0.52, 0), INK],                                      // the sprout
    ...[-1, 1].map((sd) => [at(new THREE.SphereGeometry(0.13, 8, 6), sd * 0.12, 0.66, 0, 1, 0.45, 0.7).rotateZ(-sd * 0.35), GREEN]),
  ]), skinMat(), head);
  if (!low) mesh(hullGeo([box(0.04)]), inkHull(), head, false);
  const eyes = mesh(eyesGeo(0.12, 0.85), flatMat(), head, false); eyes.position.set(0, 0.03, FZ + 0.05);
  const mouth = mesh(mouthGeo(0.07), flatMat(), head, false); mouth.position.set(0, -0.17, FZ + 0.07); mouth.visible = false;
  const mitts = [-1, 1].map((sd) => { const m = mesh(new THREE.SphereGeometry(0.15, ring, low ? 6 : 8), toon(GREEN)); m.position.set(sd * 0.68, 0.62, 0.08); return m; });
  const anchor = new THREE.Object3D(); anchor.position.y = 1.85; root.add(anchor);
  return rig(root, { name: 'OHM', body, head, eyes, mouth, mitts, anchor, clampY: 1.2, foot: 0.52 });
}

// ---------------------------------------------------------------- Static
/** Static: a fuzzy purple ball of static cling with banana lightning whiskers and two cyan antenna bobbles. It
 *  hovers and bounces; the whiskers crackle. The old one's size and height (activities perch it on rails and shelves). */
export function makeToyStatic() {
  const low = Q.tier === 'low';
  const root = new THREE.Group(), head = new THREE.Group(); head.position.y = 0.5; root.add(head);
  const mesh = (geo, m, parent = head, cast = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast && !low; parent.add(o); return o; };
  const fuzz = (r, amp) => {   // a ball with soft tufts
    const g = new THREE.IcosahedronGeometry(r, low ? 2 : 3), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + Math.max(0, Math.sin(v.x * 26 / r * 0.32) * Math.cos(v.y * 24 / r * 0.32) * Math.sin(v.z * 22 / r * 0.32 + 1)) * amp); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g;
  };
  const ball = mesh(bake([
    [fuzz(0.34, 0.22), (x, y, z, out) => out.set(z > 0.2 && Math.hypot(x, y + 0.02) < 0.24 ? '#b98aff' : '#9a47ff')],   // a paler face patch
    ...[-1, 1].map((sd) => [new THREE.SphereGeometry(0.05, 8, 5).scale(1, 0.7, 0.3).translate(sd * 0.19, -0.06, 0.3), BLUSH]),
    [smileGeo(0.05).translate(0, -0.07, 0.345), INK],
    ...[-1, 1].flatMap((sd) => [[new THREE.CylinderGeometry(0.012, 0.012, 0.2, 5).rotateZ(-sd * 0.35).translate(sd * 0.14, 0.4, 0), INK], [at(new THREE.SphereGeometry(0.055, 8, 6), sd * 0.175, 0.5, 0), CYAN]]),
    ...[-1, 1].map((sd) => [at(new THREE.SphereGeometry(0.075, 8, 6), sd * 0.13, -0.36, 0.06, 1, 0.6, 1.3), '#5b0ecc']),   // two little feet
  ]), skinMat());
  if (!low) mesh(hullGeo([new THREE.SphereGeometry(0.385, 14, 10)]), inkHull(), head, false);
  const eyes = mesh(eyesGeo(0.105, 0.82), flatMat(), ball, false); eyes.position.set(0, 0.05, 0.325);
  const whParts = [];
  for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) {
    const pts = [[0.26, -0.02 + k * 0.1], [0.4, 0.05 + k * 0.1], [0.44, -0.05 + k * 0.1], [0.6, 0.02 + k * 0.12]].map(([x, y]) => new THREE.Vector3(sd * x, y, 0.16));
    whParts.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 6, 0.022, 4), C.banana]);
  }
  const wh = mesh(bake(whParts), flatMat(), ball, false);
  const anchor = new THREE.Object3D(); anchor.position.y = 0.55; root.add(anchor);
  const st = { talk: 0, cheer: 0 }, tmp = new THREE.Vector3(), q = new THREE.Quaternion(), eul = new THREE.Euler(); let turn = 0;
  root.userData = {
    name: 'STATIC', head: anchor, st, foot: 0.42,
    say(sec = 2) { st.talk = sec; },
    gesture(g, sec = 1) { if (g === 'cheer') st.cheer = sec; },
    update(dt, t, lookAt) {
      st.cheer = Math.max(0, st.cheer - dt); st.talk = Math.max(0, st.talk - dt);
      // it turns to face you when you are near (it used to show you its back)
      let want = 0;
      if (lookAt && root.parent) { root.getWorldPosition(tmp); root.getWorldQuaternion(q); eul.setFromQuaternion(q, 'YXZ'); want = Math.atan2(lookAt.x - tmp.x, lookAt.z - tmp.z) - eul.y; want = Math.atan2(Math.sin(want), Math.cos(want)); }
      turn += (want - turn) * Math.min(1, dt * 4); head.rotation.y = turn;
      const hop = Math.abs(Math.sin(t * (st.cheer > 0 ? 7 : 3))), sy = 1 + (hop - 0.5) * 0.12;
      head.position.y = 0.5 + hop * (st.cheer > 0 ? 0.3 : 0.12); head.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
      ball.rotation.y = Math.sin(t * 1.3) * 0.25;
      wh.visible = Math.sin(t * 23) > -0.6;
      const blink = (t % 3.1) < 0.12;
      eyes.scale.y = blink ? 0.12 : st.talk > 0 ? 1 + Math.sin(t * 20) * 0.15 : 1;
    },
  };
  root.userData.update(0, 0);
  return root;
}
