// Characters. makeCharacter(spec) is the generalized rig from 1derworld's Memo (Engine Notes §3.6): shaped
// torso, two-jointed arms, a face that blinks, looks at you and talks — now with optional legs, hats, hair
// styles and props. Rigid parts are merged by material so a character costs ~16 draw calls, not ~45.
// Every builder returns an Object3D whose userData = { name, head, say(sec), gesture(name), update(dt, t, lookAt) }
// so dialogue.js and the world kit never care what kind of body it is (Ohm and Static are not humanoid).
import * as THREE from 'three';
import { mat, glow, M, rbox, label, mergeByMaterial } from '../engine/materials.js';
import { HEX } from '../engine/palette.js';
import { toon, blobShadow, canvasTex } from '../engine/toybox.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Q } from '../engine/quality.js';
import { makeKip } from './kip.js';

export const SPECS = {
  memo: { name: 'MEMO', skin: '#c98c5e', shirt: '#2f5fb8', pants: '#2a2238', hair: '#1f150f', hairStyle: 'short', hat: 'cap', hatColor: '#d8202f', apron: true, mustache: true, legs: false, prop: 'spatula', tag: HEX.red },
  tally: { name: 'TALLY', skin: '#8d5a3b', shirt: '#ffbf00', pants: '#25258c', hair: '#2a160c', hairStyle: 'puffs', hat: 'helmet', hatColor: '#e8112d', legs: true, scale: 0.82, prop: 'board', tag: HEX.red },
  // Quill matches the 2D cast art (shared/cast.js): brown skin, black curls, cyan headphones, purple top (QA3 P1-7)
  quill: { name: 'QUILL', skin: '#d29a6c', shirt: '#5b0ecc', pants: '#1f1a2e', hair: '#2a140c', hairStyle: 'cloud', hat: 'headphones', hatColor: '#2ee6e6', legs: true, scale: 0.8, prop: 'keytar', tag: '#ff5fa2' },
  busker: { name: 'RITA', skin: '#a8714c', shirt: '#ff6caf', pants: '#1a0838', hair: '#120a06', hairStyle: 'curly', hat: 'beanie', hatColor: '#a6ee70', legs: true, scale: 0.95, prop: 'none', tag: HEX.magenta },
  wren: { name: 'WREN', skin: '#a8724e', shirt: '#26407a', pants: '#1f1a2e', hair: '#dfe3ec', hairStyle: 'puffs', hat: 'none', legs: true, scale: 0.9, prop: 'none', tag: '#8fd3ff' },
  kid: { name: '', skin: '#e0a878', shirt: '#4c97ff', pants: '#2a2238', hair: '#3a2210', hairStyle: 'short', hat: 'none', legs: true, scale: 0.78, prop: 'none' },
};

export function makeCharacter(spec) {
  if (typeof spec === 'string') spec = SPECS[spec];
  if (spec.kind === 'ohm' || spec === SPECS.ohm) return makeOhm();
  const s = { scale: 1, legs: true, hairStyle: 'short', hat: 'none', ...spec };
  const skin = mat(s.skin, { r: 0.6 }), skinDark = mat(new THREE.Color(s.skin).multiplyScalar(0.8).getStyle(), { r: 0.6 });
  const shirt = mat(s.shirt, { r: 0.75 }), hairM = mat(s.hair, { r: 0.9 }), dark = mat('#1a0f0a', { r: 0.4 }), white = mat('#fbf8f2', { r: 0.3 });
  const pantsM = mat(s.pants || '#2a2238', { r: 0.85 }), hatM = mat(s.hatColor || '#d8202f', { r: 0.6 });
  const root = new THREE.Group();
  const yBase = s.legs ? 0 : -0.95 + 0.95;   // Memo stands behind a counter: no legs, waist at 0.95
  const lift = s.legs ? 0 : 0;

  // ---- body (torso, legs, apron, name tag) ----
  const body = new THREE.Group();
  const prof = [[0.0, 0], [0.2, 0], [0.235, 0.12], [0.25, 0.28], [0.245, 0.42], [0.23, 0.55], [0.2, 0.63], [0.12, 0.67], [0.06, 0.68]].map(([r, y]) => new THREE.Vector2(r, y));
  const torso = M(new THREE.LatheGeometry(prof, 18), shirt, 0, 0.95, 0); torso.scale.set(1.08, 1, 0.78); body.add(torso);
  body.add(M(new THREE.CylinderGeometry(0.065, 0.075, 0.12, 10), skin, 0, 1.68, 0));
  if (s.legs) {
    body.add(M(new THREE.CylinderGeometry(0.215, 0.2, 0.18, 14), pantsM, 0, 0.92, 0));
    for (const x of [-0.1, 0.1]) {
      body.add(M(new THREE.CapsuleGeometry(0.075, 0.62, 3, 8), pantsM, x, 0.5, 0));
      body.add(M(rbox(0.13, 0.09, 0.24, 0.04), mat('#f4efe6', { r: 0.6 }), x, 0.05, 0.04));
    }
  } else body.add(M(new THREE.CylinderGeometry(0.2, 0.2, 0.4, 14), pantsM, 0, 0.75, 0));
  if (s.apron) {
    const ap = mat('#f4efe6', { r: 0.85 });
    const apron = M(rbox(0.4, 0.58, 0.02, 0.01), ap, 0, 1.18, 0.19); apron.rotation.x = -0.06; body.add(apron);
    body.add(M(new THREE.BoxGeometry(0.03, 0.22, 0.012), ap, -0.12, 1.55, 0.17), M(new THREE.BoxGeometry(0.03, 0.22, 0.012), ap, 0.12, 1.55, 0.17));
  }
  if (s.prop === 'keytar') { const k = M(rbox(0.5, 0.12, 0.06, 0.02), mat('#2a2238'), 0, 1.15, 0.24); k.rotation.z = 0.35; body.add(k); for (let i = 0; i < 6; i++) body.add(M(new THREE.BoxGeometry(0.05, 0.02, 0.03), white, -0.15 + i * 0.055, 1.13 + i * 0.019, 0.275)); }
  if (s.prop === 'board') { const b = M(rbox(0.22, 0.8, 0.03, 0.02), mat(HEX.amber), 0.34, 0.95, -0.05); b.rotation.z = -0.15; body.add(b); }
  const bodyM = mergeByMaterial(body); root.add(bodyM);
  // (no chest name tag: the dialogue bubble names the speaker, and it saves a draw call per character)

  // ---- head ----
  const head = new THREE.Group(); head.position.set(0, 1.86, 0.01); root.add(head);
  const hs = new THREE.Group();
  const skull = M(new THREE.SphereGeometry(0.135, 18, 14), skin); skull.scale.set(0.95, 1.12, 1.0); hs.add(skull);
  for (const sd of [-1, 1]) { const ear = M(new THREE.SphereGeometry(0.03, 8, 6), skinDark, sd * 0.128, 0, -0.005); ear.scale.set(0.5, 1, 0.8); hs.add(ear); }
  const nose = M(new THREE.SphereGeometry(0.026, 8, 6), skinDark, 0, -0.012, 0.132); nose.scale.set(1, 1.2, 1.1); hs.add(nose);
  for (const sd of [-1, 1]) { const brow = M(rbox(0.05, 0.012, 0.012, 0.005), hairM, sd * 0.05, 0.072, 0.118); brow.rotation.z = -sd * 0.12; hs.add(brow); }
  if (s.mustache) { const st = M(new THREE.TorusGeometry(0.045, 0.014, 6, 14, Math.PI), hairM, 0, -0.045, 0.118); st.rotation.z = Math.PI; st.scale.set(1.15, 0.7, 1); hs.add(st); }
  // hair
  const hair = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => { const h = M(geo, hairM, x, y, z); h.scale.set(sx, sy, sz); hs.add(h); return h; };
  if (s.hairStyle === 'short') hair(new THREE.SphereGeometry(0.14, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.03, -0.01, 1, 0.9, 1.05);
  if (s.hairStyle === 'puffs') { hair(new THREE.SphereGeometry(0.14, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.03, -0.01); for (const sd of [-1, 1]) hair(new THREE.IcosahedronGeometry(0.075, 1), sd * 0.13, 0.12, -0.02); }
  if (s.hairStyle === 'long') { hair(new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), 0, 0.02, -0.01); hair(rbox(0.28, 0.3, 0.08, 0.04), 0, -0.1, -0.09); }
  if (s.hairStyle === 'cloud') {   // Quill's curly hair cloud (the 2D portrait's look)
    hair(new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.03, -0.01, 1.05, 1, 1.08);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; hair(new THREE.IcosahedronGeometry(0.068, 1), Math.cos(a) * 0.13, 0.1 + Math.sin(i * 1.7) * 0.03, Math.sin(a) * 0.11 - 0.04); }
    hair(new THREE.IcosahedronGeometry(0.08, 1), 0, 0.17, -0.03);
  }
  if (s.hairStyle === 'curly') for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; hair(new THREE.IcosahedronGeometry(0.06, 0), Math.cos(a) * 0.1, 0.09 + Math.sin(i * 1.7) * 0.02, Math.sin(a) * 0.1 - 0.02); }
  // hats
  if (s.hat === 'cap') { const cap = M(new THREE.SphereGeometry(0.14, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hatM, 0, 0.07, -0.005); cap.scale.set(1, 0.85, 1.02); hs.add(cap); const brim = M(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 14, 1, false, -Math.PI / 2, Math.PI), hatM, 0, 0.075, 0.1); brim.scale.z = 0.9; brim.rotation.x = 0.12; hs.add(brim); }
  if (s.hat === 'beanie') { const b = M(new THREE.SphereGeometry(0.145, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), hatM, 0, 0.06, -0.01); b.scale.set(1, 1.1, 1); hs.add(b); hs.add(M(new THREE.SphereGeometry(0.035, 8, 6), hatM, 0, 0.23, -0.01)); }
  if (s.hat === 'helmet') { const b = M(new THREE.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hatM, 0, 0.05, -0.01); hs.add(b); hs.add(M(new THREE.BoxGeometry(0.02, 0.04, 0.3), glow(HEX.amber, 1.2), 0, 0.2, -0.01)); }
  if (s.hat === 'headphones') { const band = M(new THREE.TorusGeometry(0.15, 0.015, 6, 16, Math.PI), hatM, 0, 0.03, 0); hs.add(band); for (const sd of [-1, 1]) { const cup = M(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), hatM, sd * 0.15, 0.0, 0); cup.rotation.z = Math.PI / 2; hs.add(cup); } }
  head.add(mergeByMaterial(hs));
  // eyes (one group so a blink is one scale), jaw (talks)
  const eyesG = new THREE.Group(); eyesG.position.set(0, 0.03, 0.112);
  for (const sd of [-1, 1]) { eyesG.add(M(new THREE.SphereGeometry(0.022, 10, 8), white, sd * 0.048, 0, 0)); eyesG.add(M(new THREE.SphereGeometry(0.012, 8, 6), dark, sd * 0.048, 0, 0.014)); }
  const eyes = mergeByMaterial(eyesG); head.add(eyes);
  const jawG = new THREE.Group();
  const chin = M(new THREE.SphereGeometry(0.1, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), skin); chin.scale.set(1.05, 0.9, 1.05); jawG.add(chin);
  const mouth = M(new THREE.TorusGeometry(0.025, 0.006, 5, 10, Math.PI), mat('#5a1f1a'), 0, -0.075, 0.095); mouth.rotation.z = Math.PI; jawG.add(mouth);
  const jaw = mergeByMaterial(jawG); jaw.position.set(0, -0.06, 0.02); head.add(jaw);   // one draw call on low

  // ---- arms ----
  const arm = (side) => {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 0.255, 1.58, 0); root.add(shoulder);
    const up = new THREE.Group();
    up.add(M(new THREE.SphereGeometry(0.075, 10, 8), shirt));
    up.add(M(new THREE.CapsuleGeometry(0.068, 0.14, 3, 8), shirt, 0, -0.12, 0));
    shoulder.add(mergeByMaterial(up));
    const elbow = new THREE.Group(); elbow.position.y = -0.26; shoulder.add(elbow);
    const lo = new THREE.Group();
    lo.add(M(new THREE.CapsuleGeometry(0.05, 0.2, 3, 8), skin, 0, -0.12, 0));
    lo.add(M(rbox(0.075, 0.09, 0.04, 0.018), skin, 0, -0.27, 0));
    if (side > 0 && s.prop === 'spatula') { lo.add(M(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 5), mat('#3a2a1a'), 0, -0.32, 0)); lo.add(M(new THREE.BoxGeometry(0.1, 0.004, 0.08), mat('#d8d8e0', { m: 1, r: 0.25 }), 0, -0.43, 0.03)); }
    elbow.add(mergeByMaterial(lo));
    return { shoulder, elbow };
  };
  const L = arm(-1), R = arm(1);
  if (s.scale !== 1) root.scale.setScalar(s.scale);

  const st = { blink: 2, talk: 0, gesture: null, gt: 0, wave: 0 };
  const tmp = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), eul = new THREE.Euler();
  const isCook = s.prop === 'spatula';
  root.userData = {
    name: s.name, head, st,
    say(seconds = 2) { st.talk = seconds; },
    gesture(name, seconds = 1.6) { st.gesture = name; st.gt = seconds; },
    update(dt, t, lookAt) {
      bodyM.scale.y = 1 + Math.sin(t * 2.2) * 0.01;
      q0.copy(head.quaternion);
      if (lookAt && root.parent) {
        head.lookAt(tmp.copy(lookAt));
        eul.setFromQuaternion(head.quaternion, 'YXZ');
        eul.y = THREE.MathUtils.clamp(eul.y, -1.0, 1.0); eul.x = THREE.MathUtils.clamp(eul.x, -0.4, 0.35); eul.z = 0;
        q1.setFromEuler(eul);
      } else q1.setFromEuler(eul.set(0, Math.sin(t * 0.6) * 0.5, 0));
      head.quaternion.copy(q0).slerp(q1, Math.min(1, dt * 4));
      st.blink -= dt; if (st.blink < 0) st.blink = 2 + Math.random() * 3;
      eyes.scale.y = st.blink < 0.12 ? 0.12 : 1;
      st.talk = Math.max(0, st.talk - dt);
      jaw.rotation.x = st.talk > 0 ? Math.abs(Math.sin(t * 16)) * 0.18 : 0;
      st.gt = Math.max(0, st.gt - dt); if (st.gt === 0) st.gesture = null;
      const ease = Math.min(1, dt * 8);
      if (st.gesture === 'wave') { R.shoulder.rotation.z += (2.6 - R.shoulder.rotation.z) * ease; R.shoulder.rotation.x += (0 - R.shoulder.rotation.x) * ease; R.elbow.rotation.z = Math.sin(t * 10) * 0.4; R.elbow.rotation.x = 0; }
      else if (st.gesture === 'cheer') { for (const A of [L, R]) { A.shoulder.rotation.x += (-2.8 - A.shoulder.rotation.x) * ease; A.elbow.rotation.x = -0.3; } }
      else if (st.gesture === 'point') { R.shoulder.rotation.x += (-1.4 - R.shoulder.rotation.x) * ease; R.elbow.rotation.x = 0; R.shoulder.rotation.z = 0.1; }
      else if (isCook) { R.shoulder.rotation.x = -0.55 + Math.sin(t * 5) * 0.15; R.shoulder.rotation.z = 0.15; R.elbow.rotation.x = -0.9 + Math.sin(t * 5 + 0.6) * 0.45; R.elbow.rotation.z = 0; }
      else { R.shoulder.rotation.x = -0.1 + Math.sin(t * 1.3 + 1) * 0.06; R.shoulder.rotation.z = 0.12; R.elbow.rotation.x = -0.3; R.elbow.rotation.z = 0; }
      if (st.gesture !== 'cheer') { L.shoulder.rotation.x = -0.25 + Math.sin(t * 1.3) * 0.06; L.shoulder.rotation.z = -0.12; L.elbow.rotation.x = -0.5; }
    },
  };
  return root;
}

/** Ohm: a calm gardener robot built from old laundromat parts (washer-drum body, dryer-vent arms, porthole face). */
export function makeOhm() {
  const root = new THREE.Group();
  const shell = mat('#e8e6f0', { r: 0.35, m: 0.3 }), steel = mat('#9a98a8', { r: 0.3, m: 0.8 }), dark = mat('#1a1428', { r: 0.4 });
  const b = new THREE.Group();
  b.add(M(new THREE.CylinderGeometry(0.42, 0.45, 0.2, 18), dark, 0, 0.1, 0));                       // wheel base
  b.add(M(rbox(0.8, 0.9, 0.7, 0.12), shell, 0, 0.7, 0));                                            // washer body
  b.add(M(new THREE.TorusGeometry(0.24, 0.04, 8, 24), steel, 0, 0.72, 0.36));                       // door ring
  b.add(M(new THREE.CircleGeometry(0.22, 20), mat('#2a5a3a', { r: 0.5 }), 0, 0.72, 0.355));         // soil window
  for (let i = 0; i < 5; i++) b.add(M(new THREE.ConeGeometry(0.03, 0.12, 5), mat(HEX.lime), -0.12 + i * 0.06, 0.66 + (i % 2) * 0.04, 0.36));
  b.add(M(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 8), steel, 0, 1.25, 0));                      // neck
  const body = mergeByMaterial(b); root.add(body);
  const head = new THREE.Group(); head.position.set(0, 1.55, 0); root.add(head);
  const h = new THREE.Group();
  h.add(M(new THREE.CylinderGeometry(0.26, 0.26, 0.32, 20).rotateX(Math.PI / 2), shell));            // dryer-drum head
  h.add(M(new THREE.TorusGeometry(0.2, 0.03, 8, 22), steel, 0, 0, 0.16));
  h.add(M(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 5), steel, 0.12, 0.3, 0));                    // antenna
  h.add(M(new THREE.SphereGeometry(0.05, 8, 6), mat(HEX.lime), 0.12, 0.46, 0));                      // little leaf-bulb
  head.add(mergeByMaterial(h));
  const face = M(new THREE.CircleGeometry(0.18, 20), glow('#0b2a20', 1), 0, 0, 0.165); head.add(face);
  const eyes = new THREE.Group(); eyes.position.z = 0.17; head.add(eyes);
  for (const sd of [-1, 1]) eyes.add(M(new THREE.CircleGeometry(0.035, 12), glow(HEX.lime, 2), sd * 0.07, 0.03, 0));
  const mouth = M(new THREE.PlaneGeometry(0.1, 0.018), glow(HEX.lime, 1.6), 0, -0.07, 0.171); head.add(mouth);
  const arms = [];
  for (const sd of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sd * 0.45, 0.95, 0); root.add(sh);
    const a = new THREE.Group();
    for (let i = 0; i < 6; i++) a.add(M(new THREE.TorusGeometry(0.06, 0.02, 6, 12).rotateX(Math.PI / 2), steel, 0, -0.06 - i * 0.07, 0));
    a.add(M(new THREE.SphereGeometry(0.07, 8, 6), mat(HEX.lime, { r: 0.5 }), 0, -0.5, 0));
    sh.add(mergeByMaterial(a)); arms.push(sh);
  }
  const st = { talk: 0, blink: 2, gesture: null, gt: 0 };
  const tmp = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), eul = new THREE.Euler();
  root.userData = {
    name: 'OHM', head, st,
    say(sec = 2) { st.talk = sec; },
    gesture(name, sec = 1.6) { st.gesture = name; st.gt = sec; },
    update(dt, t, lookAt) {
      body.position.y = Math.sin(t * 2) * 0.015;
      q0.copy(head.quaternion);
      if (lookAt) { head.lookAt(tmp.copy(lookAt)); eul.setFromQuaternion(head.quaternion, 'YXZ'); eul.y = THREE.MathUtils.clamp(eul.y, -1.2, 1.2); eul.x = THREE.MathUtils.clamp(eul.x, -0.4, 0.4); eul.z = Math.sin(t * 0.7) * 0.08; q1.setFromEuler(eul); }
      else q1.setFromEuler(eul.set(0, Math.sin(t * 0.4) * 0.6, Math.sin(t * 0.7) * 0.1));
      head.quaternion.copy(q0).slerp(q1, Math.min(1, dt * 3));
      st.blink -= dt; if (st.blink < 0) st.blink = 3 + Math.random() * 3;
      eyes.scale.y = st.blink < 0.1 ? 0.15 : 1;
      st.talk = Math.max(0, st.talk - dt);
      mouth.scale.y = st.talk > 0 ? 1 + Math.abs(Math.sin(t * 14)) * 3 : 1;
      st.gt = Math.max(0, st.gt - dt);
      arms.forEach((a, i) => { a.rotation.z = (i ? -1 : 1) * (0.15 + Math.sin(t * 1.5 + i) * 0.05) + (st.gt > 0 && i === 1 ? -2.2 : 0); });
    },
  };
  return root;
}

/** Static: a small fuzzy, crackly lint-ball with lightning whiskers. Hovers and bounces. */
export function makeStatic() {
  const root = new THREE.Group();
  const fuzz = new THREE.IcosahedronGeometry(0.32, 2);
  const p = fuzz.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); v.multiplyScalar(1 + (Math.sin(v.x * 40) * Math.cos(v.y * 37) * Math.sin(v.z * 33)) * 0.12); p.setXYZ(i, v.x, v.y, v.z); }
  fuzz.computeVertexNormals();
  const head = new THREE.Group(); head.position.y = 0.5; root.add(head);
  const ball = M(fuzz, mat('#9a86b8', { r: 1 })); head.add(ball);
  const eyes = new THREE.Group(); eyes.position.set(0, 0.05, 0.27); head.add(eyes);
  for (const sd of [-1, 1]) { eyes.add(M(new THREE.SphereGeometry(0.07, 10, 8), mat('#ffffff'), sd * 0.1, 0, 0)); eyes.add(M(new THREE.SphereGeometry(0.035, 8, 6), mat('#120626'), sd * 0.1, 0, 0.05)); }
  const wh = new THREE.Group();
  for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) {
    const pts = [new THREE.Vector3(sd * 0.2, -0.04 + k * 0.06, 0.22), new THREE.Vector3(sd * 0.36, 0.0 + k * 0.08, 0.25), new THREE.Vector3(sd * 0.42, -0.08 + k * 0.08, 0.22), new THREE.Vector3(sd * 0.56, -0.02 + k * 0.1, 0.2)];
    wh.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 6, 0.008, 3), glow(HEX.amber, 2.5)));
  }
  head.add(wh);
  for (const sd of [-1, 1]) root.add(M(new THREE.SphereGeometry(0.06, 8, 6), mat('#6a5a88'), sd * 0.12, 0.05, 0.05));
  const st = { talk: 0 };
  root.userData = {
    name: 'STATIC', head, st,
    say(sec = 2) { st.talk = sec; },
    gesture() {},
    update(dt, t) {
      head.position.y = 0.5 + Math.abs(Math.sin(t * 3)) * 0.12;
      ball.rotation.y = Math.sin(t * 1.3) * 0.3;
      wh.visible = Math.sin(t * 23) > -0.6;
      st.talk = Math.max(0, st.talk - dt);
      eyes.scale.y = st.talk > 0 ? 1 + Math.sin(t * 20) * 0.15 : 1;
    },
  };
  return root;
}

export function makeCast(who) {
  if (who === 'ohm') return makeOhm();
  if (who === 'static') return makeStatic();
  return makeCharacter(SPECS[who] || SPECS.kid);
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
