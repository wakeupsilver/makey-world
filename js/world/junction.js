// THE JUNCTION — "Toy Set Island" (docs/design/08-OVERWORLD-RESTYLE.md §6: the hub). A round red-rimmed toy tray
// in the candy sky, under the Lot. A big white hub disc carries the Great Loop around THE GROUND FLOOR (the secret
// inventors' clubhouse, an open-top dollhouse); three white roads with gray circuit traces run out to three
// clip-cable bridges, each cable in its destination's color (Angle Park orange, Story Harbor banana, Spark Works
// green). Walk onto a bridge head to ride the current. The slide from the Lot's washer swoops down out of the sky
// onto the north road; the washer at the top edge takes you back up.
// Things to find: a jack-in-the-box that pops when you come close, a spinning top, a wind-up car on a chalk race
// track, a pinwheel, a big red button you should not press, the hopscotch, giant books, dice and a banana.
//
// Show less, round two (docs/design/13 §9): the words on the board only show when you walk up (BACK UP TO THE LOT,
// THE GROUND FLOOR, DON'T PRESS, the finale door's count, the locked-gate line); the floor's "THE LOT ↑", the
// clubhouse's second line, the drinks sign, the awning and half the trees are gone. The three bridge pills (where
// each road goes) stay: they are the way to every district.
//
// Everything the game relies on is where the night Junction had it: BRANCHES, the gate triggers and posts, the
// slide and entry curves, the ring + branch loops (same points, same segments), spots, spawn, sparks, Static,
// the clubhouse walls, jukebox, snack counter, Invention Wall and finale door (same touch points and walls).
import * as THREE from 'three';
import { makeWorld } from './kit.js';
import { Q } from '../engine/quality.js';
import { GFX } from '../engine/gfx.js';
import { toySet, toon, canvasTex, trace, star, boardPad, boardMask, archShape, roundShape } from '../engine/toybox.js';
import { CLIP, C, INK, SILVER, CYAN, WOOD, DISTRICTS } from '../engine/clip-palette.js';
import { vortexMaterial } from '../engine/shaders.js';
import { canvasPanel, draw } from './activities/registry.js';
import { horizon } from './horizon.js';
import { toyStyles, clouds, tree, clipBridge, clipPost, pennant, styleLoop, chuteGeometry, chuteRims, arcWall, roundTray } from './toy-kit.js';

const R_PLAZA = 36, R_RING = 11, R_GATE = 32, R_ROOM = 7;
export const BRANCHES = [
  { id: 'anglepark', pathway: 'math', title: 'ANGLE PARK', glyph: '÷', angle: -Math.PI / 6, accent: C.orange, accent2: CLIP.orange.shade, clip: 'orange' },
  { id: 'storyharbor', pathway: 'ela', title: 'STORY HARBOR', glyph: '¶', angle: Math.PI + Math.PI / 6, accent: C.banana, accent2: CLIP.banana.shade, clip: 'banana' },
  { id: 'sparkworks', pathway: 'sci', title: 'SPARK WORKS', glyph: 'Ω', angle: Math.PI / 2, accent: C.green, accent2: CLIP.green.shade, clip: 'green' },
];
const at = (r, a, y = 0) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
const D = DISTRICTS.junction;
const LOT_A = -Math.PI / 2;

/** The tray top: pink board, the hub (a bare plated pad) + ring road, white roads, a red Makey pad at each bridge head. */
function groundTexture(branchCurves) {
  const R = R_PLAZA, px = Q.tier === 'low' ? 12 : Q.tier === 'high' && GFX.on ? 28 : 20;
  return canvasTex(R * 2 * px, R * 2 * px, (g) => {
    g.scale(px, px); g.translate(R, R);
    g.fillStyle = D.ground; g.fillRect(-R, -R, 2 * R, 2 * R);
    boardMask(g, -R, -R, 2 * R, 2 * R, D, { seed: 9, density: 0.8 });   // the solder mask: two quiet tones and copper traces (docs/design/13 §11)
    if (GFX.on) {   // the play-mat (docs/design/13): the same pink, but it reads as a made thing — a soft glow in the
      // middle and the board darkening a little where it meets the rim. Nothing else is printed on it:
      // the faint board traces and stars of the first version are gone (owner, Dec 7: show less on every screen)
      const glow = g.createRadialGradient(0, -4, 6, 0, 0, R); glow.addColorStop(0, 'rgba(255,232,224,.5)'); glow.addColorStop(0.5, 'rgba(255,214,208,0)'); glow.addColorStop(1, 'rgba(255,176,182,.42)');
      g.fillStyle = glow; g.fillRect(-R, -R, 2 * R, 2 * R);
      const lip = g.createRadialGradient(0, 0, R - 3.2, 0, 0, R); lip.addColorStop(0, 'rgba(214,92,120,0)'); lip.addColorStop(0.7, 'rgba(214,92,120,.12)'); lip.addColorStop(1, 'rgba(190,60,100,.34)');
      g.fillStyle = lip; g.fillRect(-R, -R, 2 * R, 2 * R);
    }
    // a soft drop shadow under the white boards (roads, hub disc), so they sit ON the mat instead of being printed in it
    const lifted = (on) => { if (!GFX.on) return; g.shadowColor = on ? 'rgba(170,60,100,.38)' : 'rgba(0,0,0,0)'; g.shadowBlur = on ? 0.55 * px : 0; g.shadowOffsetX = on ? -0.1 * px : 0; g.shadowOffsetY = on ? 0.3 * px : 0; };
    // roads first (white with a shade edge down-screen), then the hub disc over their inner ends
    const road = (pts, w) => {
      for (const [col, dz] of [[CLIP.white.shade, 0.16], ['#ffffff', 0]]) { lifted(dz > 0); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z + dz) : g.moveTo(x, z + dz))); g.stroke(); }
    };
    const samples = (curve, n = 80) => { const out = []; for (let i = 0; i <= n; i++) { const p = curve.getPointAt(i / n); out.push([p.x, p.z]); } return out; };
    const offset = (pts, d) => pts.map(([x, z], i) => { const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)]; const tx = bx - ax, tz = bz - az, l = Math.hypot(tx, tz) || 1; return [x - tz / l * d, z + tx / l * d]; });
    if (GFX.on) {   // the EARTH strip: plated clip holes along the near rim, either side of the Spark Works bridge
      for (const [a0, a1] of [[0.2, 0.44], [0.56, 0.8]].map((v) => v.map((t) => t * Math.PI))) {
        const arc = (c, lw, dz) => { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); g.arc(0, dz, R - 2.6, a0, a1); g.stroke(); };
        lifted(true); arc(CLIP.gray.hi, 1.5, 0.1); lifted(false); arc(CLIP.gray.base, 1.5, 0); arc(SILVER, 1.34, 0);
        for (let a = a0 + 0.012; a <= a1; a += 2.6 / (R - 2.6)) { g.fillStyle = CLIP.gray.shade; g.beginPath(); g.arc(Math.cos(a) * (R - 2.6), Math.sin(a) * (R - 2.6), 0.3, 0, 7); g.fill(); }
      }
    }
    const lotRoad = [[0, -12], [0, -35.4]];
    road(lotRoad, 6.4);
    branchCurves.forEach((cv) => { const s = samples(cv); s.push([s.at(-1)[0] * 1.03, s.at(-1)[1] * 1.03]); road(s, 3.8); });
    // each road ends in a Makey pad where its clip bridge bites the board (docs/design/13 §10)
    for (const b of BRANCHES) { const p = at(R_GATE - 3.6, b.angle); boardPad(g, p.x, p.z, 3.1, px); }
    boardPad(g, 0, 0, 13.5, px, { fill: '#ffffff', ring: false });   // the hub: a bare plated pad (white, tin-silver rim)
    // circuit traces: ring road edges, branch road edges (a thin stripe in the destination color inside them)
    const tc = CLIP.gray.base;
    branchCurves.forEach((cv, i) => {
      const s = samples(cv).filter(([x, z]) => Math.hypot(x, z) > 12.6);
      for (const sd of [-1, 1]) { trace(g, offset(s, sd * 1.15), BRANCHES[i].accent, 0.12); }
    });
    trace(g, [[-2.6, -12.9], [-2.6, -35]], tc, 0.17); trace(g, [[2.6, -12.9], [2.6, -35]], tc, 0.17);
    // the clubhouse floor: a red-and-white checkerboard with a star in the middle
    g.save(); g.beginPath(); g.arc(0, 0, R_ROOM - 0.25, 0, 7); g.clip();
    for (let x = -7; x < 7; x++) for (let z = -7; z < 7; z++) { g.fillStyle = (x + z) & 1 ? '#ffffff' : '#ffc1c8'; g.fillRect(x * 1.2, z * 1.2, 1.2, 1.2); }
    g.restore();
    g.fillStyle = CLIP.red.base; star(g, 0, -0.6, 1.5); g.fillStyle = '#ffffff'; star(g, 0, -0.6, 0.6);
    // (no painted words: "THE LOT ↑" is gone; the washer at the top and its pin say it — docs/design/13 §9)
  });
}

/** The Invention Wall, toy edition: white board, a row per pathway, earned keycaps in the clip colors. */
function drawWall(g, w, h, save, quests) {
  g.fillStyle = '#ffffff'; draw.round(g, 4, 4, w - 8, h - 8, 22); g.fill(); g.strokeStyle = INK; g.lineWidth = 8; g.stroke();
  g.fillStyle = C.banana; draw.round(g, 4, 4, w - 8, 50, 22); g.fill(); g.fillRect(4, 30, w - 8, 24);
  draw.text(g, 'INVENTION WALL', w / 2, 31, 30, INK);
  const rows = [['start', 6, C.red, '★', '#ffffff'], ['math', 10, C.orange, '÷', INK], ['ela', 10, C.banana, '¶', INK], ['sci', 10, C.green, 'Ω', INK]];
  rows.forEach(([p, n, c, glyph, fg], r) => {
    const y = 86 + r * 56;
    for (let i = 0; i < n; i++) {
      const id = `${p}-${String(i + 1).padStart(2, '0')}`, done = save.isDone(id), x = 84 + i * 64;
      g.fillStyle = done ? INK : CLIP.white.shade; draw.round(g, x - 25, y - 19, 52, 44, 9); g.fill();
      g.fillStyle = done ? c : '#f4f5f8'; draw.round(g, x - 26, y - 22, 52, 40, 9); g.fill();
      draw.text(g, done ? (quests.keycap(id) || '★') : String(i + 1), x, y - 1, done ? 22 : 16, done ? fg : CLIP.gray.base);
    }
    g.fillStyle = c; g.beginPath(); g.arc(34, y - 2, 20, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
    draw.text(g, glyph, 34, y, 22, fg);
  });
}

export default {
  id: 'junction', title: 'The Junction', short: 'Junction',
  build(ctx) {
    toyStyles();
    const k = makeWorld(ctx, {
      id: 'junction', title: 'The Junction', mood: 'junction',
      camera: { ahead: 2.6, bounds: [-22, 22, -27, 24] },
      terrain: { extraBlock: (x, z) => Math.hypot(x, z) > R_PLAZA - 0.6 },
    });
    const { terrain, scene } = k;
    const T = toySet();
    const { block, cyl, ball, cone, put, foot } = T;
    const low = Q.tier === 'low';
    const anchor = (x, y, z) => { const a = new THREE.Object3D(); a.position.set(x, y, z); scene.add(a); return a; };
    const label = (text, x, y, z, cls = 'pin-sign', when = null) => k.pin(anchor(x, y, z), text, cls, { text: true, when });
    /** True while the player is within r of (x, z): words that only show when you walk up (docs/design/13 §9). */
    const near = (x, z, r) => () => !!ctx.player && Math.hypot(ctx.player.pos.x - x, ctx.player.pos.z - z) < r;

    // ---- the Great Loop: center ring (3 segments, one per district) + three branches of 10 (unchanged) ----
    const ringPts = []; for (let i = 0; i < 30; i++) ringPts.push(at(R_RING, BRANCHES[0].angle + (i / 30) * Math.PI * 2));
    const ring = styleLoop(k.loop(ringPts, { accent: C.red, segments: 3, closed: true, width: 1.4 }), C.red);
    const branchLoops = BRANCHES.map((b) => {
      const pts = [at(R_RING, b.angle), at(18, b.angle + 0.05), at(25, b.angle - 0.04), at(R_GATE - 1.5, b.angle)];
      return styleLoop(k.loop(pts, { accent: b.accent, segments: 10, width: 1.1 }), b.accent);
    });
    k.loopObj = ring;

    // ---------------- the tray ----------------
    const top = put(new THREE.CircleGeometry(R_PLAZA, low ? 64 : 96).rotateX(-Math.PI / 2), toon('#ffffff', { map: groundTexture(branchLoops.map((l) => l.curve)) }), 0, 0, 0, { cast: false });
    top.receiveShadow = true;
    roundTray(T, R_PLAZA, C.red, CLIP.red.shade);
    clouds(T, [[-40, -5, 6, 2.8], [-38, -6, -14, 2.2], [40, -5, 16, 2.8], [39, -7, -6, 2.0], [12, -7, 42, 2.4], [-14, -6, 41, 2.6], [0, -9, -42, 3.0], [-30, -8, 30, 2.2], [30, -8, 32, 2.0], [-26, -9, -32, 2.2], [26, -9, -34, 2.0], [-46, -11, 24, 2.0]]);

    // ---- gates: three clip-cable bridges, each in its destination's color ----
    const gates = BRANCHES.map((b) => {
      const clip = CLIP[b.clip], tint = DISTRICTS[b.id].ground;
      const side = new THREE.Vector3(-Math.sin(b.angle), 0, Math.cos(b.angle));
      for (const s of [-1, 1]) {   // the bridge-head posts (same walls as the night gate)
        const p = at(R_GATE, b.angle).add(side.clone().multiplyScalar(s * 2.9)); terrain.wall(p.x - 0.5, p.x + 0.5, p.z - 0.5, p.z + 0.5, 7, { round: true });
        clipPost(T, p.x, p.z, clip.base, { h: 2.1, ry: -b.angle });   // an alligator clip in the destination's color: you clip into a district
      }
      const e = at(R_PLAZA, b.angle);
      const br = clipBridge(T, k, { edge: [e.x, e.z], ang: b.angle, color: clip.base, shade: clip.shade, island: tint, label: b.title, glyph: b.glyph, inside: R_PLAZA - R_GATE + 2.6, len: 22, drop: -6 });
      const lockL = anchor(...at(R_GATE - 3.4, b.angle, 0.4).toArray());
      k.pin(lockL, 'Finish Truck Stop Training first', 'pin-sub', { when: near(lockL.position.x, lockL.position.z, 10) });
      return { ...b, pos: at(R_GATE - 0.5, b.angle), lockL, portal: br.anchor, armed: true };
    });

    // ---- the slide from the Lot: an open toy chute swooping out of the sky onto the north road ----
    const slide = new THREE.CatmullRomCurve3([at(6, -Math.PI / 2, 46), at(14, -Math.PI / 2 + 0.9, 34), at(20, -Math.PI / 2 - 0.6, 22), at(26, -Math.PI / 2 + 0.3, 11), at(25, -Math.PI / 2, 4), at(20, -Math.PI / 2, 0.6), at(16.5, -Math.PI / 2, 0.05)]);
    {   // the chute: banana with a paler stripe every few boards (one mesh, vertex colors), red rims
      const nSeg = low ? 90 : 140, mSeg = low ? 8 : 12, cg = chuteGeometry(slide, 1.15, nSeg, mSeg).toNonIndexed(), n = cg.attributes.position.count, col = new Float32Array(n * 3);
      const c0 = new THREE.Color(C.banana), c1 = new THREE.Color(CLIP.banana.hi), per = mSeg * 6, band = low ? 5 : 7;
      for (let i = 0; i < n; i++) { const c = Math.floor(Math.floor(i / per) / band) % 2 ? c1 : c0; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      cg.setAttribute('color', new THREE.BufferAttribute(col, 3)); cg.computeVertexNormals();
      k.add(new THREE.Mesh(cg, toon('#ffffff', { vc: true, side: THREE.DoubleSide })));
    }
    for (const rim of chuteRims(slide, 1.15, low ? 50 : 80)) T.tube(rim, 0.13, C.red, { seg: low ? 60 : 110 });
    for (const tt of [0.62, 0.7, 0.78]) {   // three turned posts hold up the low swoop (none on the road); the chute runs through a red hoop on each
      const p = slide.getPointAt(tt); if (Math.abs(p.x) < 4.5 || p.y < 2) continue;
      const h = p.y - 1.15 - 0.42, tn = slide.getTangentAt(tt);
      T.lathe([[0.62, 0], [0.66, 0.14], [0.56, 0.3], [0.3, 0.52], [0.24, 0.9], [0.22, Math.max(1.0, h - 0.5)], [0.3, Math.max(1.1, h - 0.3)], [0.34, Math.max(1.2, h - 0.12)], [0.2, Math.max(1.3, h)]], '#ffffff', p.x, 0, p.z, { smooth: false });
      cyl(0.34, 0.34, 0.2, C.red, p.x, 0.52, p.z, { seg: 12 });
      put(new THREE.TorusGeometry(1.52, 0.17, low ? 6 : 8, low ? 16 : 28), toon(C.red), p.x, p.y - 0.1, p.z, { ry: Math.atan2(tn.x, tn.z), pop: true });
      foot(p.x, p.z, 1.2, 1.2);
    }
    clouds(T, [[4, 30, -12, 2.6], [10, 20, -18, 2.0], [-9, 12, -24, 1.6]]);

    // ---- back up to the Lot: a big front-loader at the top edge ----
    const lotDoor = new THREE.Object3D(); lotDoor.position.copy(at(R_PLAZA - 0.8, LOT_A)); scene.add(lotDoor);
    T.tblock(3.1, 3.0, 1.8, '#ffffff', 0, 0, -35.3, { r: 0.5, top: 0.93, pop: true }); foot(0, -35.3, 3.2, 2.0);
    T.slab(roundShape(3.0, 0.62, 0.3, { top: true }), 1.84, C.red, 0, 2.92, -35.3, { bevel: 0.1 });
    put(new THREE.TorusGeometry(1.0, 0.16, 8, low ? 20 : 28), toon(C.banana), 0, 1.45, -34.38, { pop: true });
    put(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 10).rotateX(Math.PI / 2), toon(C.red), 1.1, 2.6, -34.38);
    put(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 10).rotateX(Math.PI / 2), toon(C.green), 0.8, 2.6, -34.38);
    const swirl = new THREE.Mesh(new THREE.CircleGeometry(0.92, 32), vortexMaterial(CYAN, '#ff6caf')); swirl.position.set(0, 1.45, -34.36); k.add(swirl);
    label('↑ BACK UP TO THE LOT', 0, 4.2, -35.2, 'pin-sub', near(0, -35, 10));
    k.touchable(lotDoor, { at: at(R_PLAZA - 1.6, LOT_A, 1.0), capY: 1.4, radius: 2.6, label: 'Ride back up to the Lot', onUse: () => ctx.travel('lot', 'junction') });

    // ---------------- THE GROUND FLOOR (clubhouse): an open-top dollhouse ----------------
    const doorA = -Math.PI / 2, gap = 0.42;
    for (let i = 0; i < 28; i++) {   // the same 28 wall boxes as the night room
      const a = (i / 28) * Math.PI * 2; const d = Math.atan2(Math.sin(a - doorA), Math.cos(a - doorA)); if (Math.abs(d) < gap + 0.06) continue;
      const p = at(R_ROOM, a); terrain.wall(p.x - 0.55, p.x + 0.55, p.z - 0.55, p.z + 0.55, 3.6);
    }
    // the far (up-screen) half is tall, the near half is a low wall so the camera sees in
    const wallPart = (a0, a1, h) => {
      put(arcWall(R_ROOM - 0.3, R_ROOM + 0.3, a0, a1, h), toon('#ffffff'), 0, 0, 0);
      put(arcWall(R_ROOM - 0.38, R_ROOM + 0.38, a0, a1, 0.32), toon(C.red), 0, h, 0);
    };
    wallPart(Math.PI - 0.12, doorA + 2 * Math.PI - gap, 2.6);       // west → door (angles run π … 3π/2)
    wallPart(doorA + 2 * Math.PI + gap, 2 * Math.PI + 0.12, 2.6);   // door → east
    wallPart(0.12, Math.PI - 0.12, 0.9);                            // the near half
    // turned posts (a foot, a waist, a collar) where the wall steps down and at the door; a keycap sits on each door post
    const post = (x, z, h, pop) => T.lathe([[0.56, 0], [0.6, 0.14], [0.46, 0.4], [0.4, h * 0.5], [0.4, h - 0.5], [0.52, h - 0.34], [0.52, h - 0.12], [0.4, h]], C.red, x, 0, z, { seg: low ? 10 : 16, smooth: false, pop });
    for (const a of [0.12, Math.PI - 0.12]) { const p = at(R_ROOM, a); post(p.x, p.z, 2.9, false); pennant(T, p.x, 2.9, p.z, a < 1 ? C.banana : C.green, { h: 1.5 }); }
    for (const s of [-1, 1]) { const p = at(R_ROOM, doorA + s * gap); post(p.x, p.z, 3.3, true); T.tblock(0.86, 0.5, 0.86, C.banana, p.x, 3.3, p.z, { r: 0.16, top: 0.76 }); }
    T.slab(roundShape(5.6, 1.05, 1.0, { top: true }), 0.7, C.red, 0, 2.95, -R_ROOM, { bevel: 0.14 });   // the lintel over the door: a round-shouldered arch
    T.tblock(1.1, 0.62, 0.5, '#ffffff', 0, 3.2, -R_ROOM + 0.42, { r: 0.14, top: 0.8, cast: false });   // its keystone is a keycap
    // its name sits on the low front wall (a sign over the back door would hide you standing at it)
    label('THE GROUND FLOOR', 0, 1.6, R_ROOM + 0.4, 'pin-sign', near(0, 0, 12));

    // Invention Wall: a slot per quest; earned keycaps show. A big board tilted up at the camera.
    const wallPanel = canvasPanel(5.6, 2.24, 768);
    wallPanel.position.set(0, 1.25, 3.7); wallPanel.rotation.x = -0.8; k.add(wallPanel);
    block(5.9, 0.16, 2.5, INK, 0, 0.36, 3.7, { r: 0.04, rx: -0.8, cast: false });
    for (const s of [-1, 1]) block(0.22, 1.3, 0.22, CLIP.gray.base, s * 2.6, 0, 4.3, { r: 0 });
    terrain.wall(-2.9, 2.9, 3.0, 4.5, 1.4);
    const redrawWall = () => wallPanel.userData.redraw((g, w, h) => drawWall(g, w, h, ctx.save, ctx.quests));

    // Jukebox (west wall) and snack counter (east wall): things to touch.
    const juke = new THREE.Object3D(); juke.position.copy(at(R_ROOM - 1.2, Math.PI, 0)); scene.add(juke);
    {
      const jx = juke.position.x, jz = juke.position.z, g = new THREE.Group(); g.position.set(jx, 0, jz); g.rotation.y = 0.5; T.root.add(g); foot(jx, jz, 1.3, 1.1);
      const o = { parent: g };
      block(1.1, 1.9, 0.8, C.red, 0, 0, 0, { ...o, r: 0.3, pop: true });
      put(new THREE.CylinderGeometry(0.55, 0.55, 0.8, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), toon(C.banana), 0, 1.9, 0, o);
      put(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 16).rotateX(Math.PI / 2), toon(INK), 0, 1.25, 0.41, o);
      for (let i = 0; i < 4; i++) block(0.8, 0.08, 0.06, [C.lime, C.orange, CYAN, '#ffffff'][i], 0, 0.4 + i * 0.14, 0.41, { ...o, r: 0, cast: false });
    }
    terrain.wall(juke.position.x - 0.5, juke.position.x + 0.5, juke.position.z - 0.7, juke.position.z + 0.7, 2);
    const noteA = anchor(juke.position.x + 0.3, 2.9, juke.position.z);
    const notePin = k.pin(noteA, '♪', 'pin-note', { text: true, when: () => noteUntil > clock });
    let noteUntil = -1, clock = 0;
    const songs = [[60, 64, 67, 72], [57, 60, 64, 69], [62, 65, 69, 74], [55, 59, 62, 67]];
    let song = 0;
    k.touchable(juke, { at: juke.position.clone().setY(1), capY: 1.5, radius: 2.4, label: 'Play the jukebox', onUse: () => {
      const s = songs[song++ % songs.length]; s.forEach((n, i) => ctx.sfx.note(n, 0.35, 'triangle', 0.18, i * 0.18)); ctx.caption('[jukebox plays a happy tune]');
      notePin.el.textContent = ['♪', '♫', '♪♫', '♬'][song % 4]; notePin.el.classList.remove('pin-note'); void notePin.el.offsetWidth; notePin.el.classList.add('pin-note'); noteUntil = clock + 1.1;
    } });
    const snack = new THREE.Object3D(); snack.position.copy(at(R_ROOM - 1.4, 0, 0)); scene.add(snack);
    {
      const sx = snack.position.x, sz = snack.position.z; foot(sx, sz, 1.0, 2.6);
      block(0.85, 1.0, 2.5, WOOD, sx, 0, sz, { r: 0.12 }); block(0.95, 0.12, 2.6, '#ffffff', sx, 1.0, sz, { r: 0.05 });
      cyl(0.26, 0.26, 0.7, '#fff3e0', sx, 1.12, sz - 0.55, { seg: 14, pop: true }); cyl(0.28, 0.28, 0.1, SILVER, sx, 1.82, sz - 0.55, { seg: 14 });
      cyl(0.26, 0.26, 0.7, '#ff8fb0', sx, 1.12, sz + 0.45, { seg: 14, pop: true }); cyl(0.28, 0.28, 0.1, SILVER, sx, 1.82, sz + 0.45, { seg: 14 });
      for (const dz of [-1.05, 0.0, 1.0]) cyl(0.11, 0.09, 0.24, ['#ffffff', C.lime, C.red][Math.round(dz + 1)], sx - 0.2, 1.12, sz + dz, { seg: 8 });
    }
    let sip = 0;
    k.touchable(snack, { at: snack.position.clone().setY(1), capY: 1.4, radius: 2.4, label: 'Pour a drink', onUse: () => { ctx.sfx.play('splash'); ctx.caption('[glug glug]'); ctx.toast(sip++ % 2 ? 'Agua fresca! Sweet and cold.' : 'Horchata! Cinnamon and rice. Yum.'); } });
    terrain.wall(snack.position.x - 0.45, snack.position.x + 0.45, snack.position.z - 1.3, snack.position.z + 1.3, 1.2);
    // Finale door (opens at 30/30): a round-top door with three bulbs, one per branch
    const fdoor = new THREE.Object3D(); fdoor.position.copy(at(R_ROOM - 0.5, Math.PI / 4)); scene.add(fdoor);
    {
      const g = new THREE.Group(); g.position.copy(fdoor.position); g.rotation.y = -0.65; T.root.add(g); foot(g.position.x, g.position.z, 2.2, 0.8);
      const o = { parent: g };
      block(2.2, 2.6, 0.5, C.red, 0, 0, 0, { ...o, r: 0.12, pop: true });
      put(new THREE.CylinderGeometry(1.1, 1.1, 0.5, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), toon(C.red), 0, 2.6, 0, { ...o, pop: true });
      block(1.5, 2.3, 0.1, INK, 0, 0, 0.27, { ...o, r: 0 });
      put(new THREE.CylinderGeometry(0.75, 0.75, 0.1, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), toon(INK), 0, 2.3, 0.27, o);
      BRANCHES.forEach((b, i) => ball(0.2, b.accent, -0.6 + i * 0.6, 3.25, 0.3, o));
      ball(0.12, C.banana, 0.5, 1.2, 0.35, o);
    }
    const fdl = label('0 / 30', fdoor.position.x, 4.4, fdoor.position.z, 'pin-score', near(fdoor.position.x, fdoor.position.z, 8));
    k.touchable(fdoor, { at: at(R_ROOM - 0.9, Math.PI / 4, 1), capY: 1.8, radius: 2.4, label: 'The finale door', onUse: () => {
      const p = ctx.save.progress(); const n = p.math.done + p.ela.done + p.sci.done;
      if (n >= 30 || ctx.unlockAll) ctx.startLesson('finale-01', null);
      else ctx.say([{ who: 'static', text: `Bzzt… this door needs all three branches lit. ${n} of 30 quests done!` }]);
    } });

    // ---- Static, hiding near the broken loop ----
    k.npc({ who: 'static', at: at(R_RING + 3, -Math.PI / 2 + 0.6), yaw: Math.PI, height: 1.1, scale: 1.3,
      bark: ['Bzzt! I did not break the loop. Nope. Not me.', '…Okay, maybe one tiny zap. It was an accident!', 'Psst. Press F anywhere and I will give you a hint.'] });

    // ---------------- around the board: a few trees ----------------
    for (const [a, r, s] of [[-130, 31, 1.0], [110, 32.5, 1.0], [12, 32.5, 0.85]]) {   // three trees (were fourteen, then six)
      const p = at(r, a * Math.PI / 180); tree(T, terrain, p.x, p.z, s);
    }
    // (Thinned, docs/design/13 §7: the lamps, flowers, books, dice, rocket, banana, pencil, toy blocks, dough blobs,
    //  wind-up car and pinwheel are gone, with their walls. What is left is the hub, the roads, the gates and three toys to touch.)
    // ---------------- things that move ----------------
    // a jack-in-the-box: the lid flips and Jack boings up when you come close (Space cranks the tune again)
    const JB = { x: 15.4, z: 13.0 };
    const jackLid = new THREE.Group(), jackHinge = new THREE.Group(), jack = new THREE.Group();
    {
      block(1.8, 1.7, 1.8, C.banana, JB.x, 0, JB.z, { r: 0.18, pop: true }); foot(JB.x, JB.z, 2.0, 2.0);
      for (const dy of [0.35, 1.2]) block(1.84, 0.18, 1.84, C.red, JB.x, dy, JB.z, { r: 0.05 });
      put(new THREE.CylinderGeometry(0.12, 0.12, 0.4, 8).rotateZ(Math.PI / 2), toon(SILVER), JB.x + 1.08, 0.95, JB.z);
      block(0.12, 0.7, 0.14, SILVER, JB.x + 1.3, 0.62, JB.z, { r: 0 }); ball(0.17, C.red, JB.x + 1.3, 0.55, JB.z);
      terrain.wall(JB.x - 0.95, JB.x + 0.95, JB.z - 0.95, JB.z + 0.95, 1.8);
      jackHinge.position.set(JB.x, 1.72, JB.z - 0.9); jackLid.position.set(0, 0, 0.9); jackHinge.add(jackLid); scene.add(jackHinge);
      const L = toySet(); L.block(1.9, 0.22, 1.9, C.red, 0, 0, 0, { r: 0.08 }); L.ball(0.18, C.banana, 0, 0.28, 0); L.finish(jackLid);
      jack.position.set(JB.x, 0.4, JB.z); scene.add(jack);
      const J = toySet();
      for (let i = 0; i < 5; i++) J.put(new THREE.TorusGeometry(0.32, 0.06, 6, 14).rotateX(Math.PI / 2), toon(SILVER), 0, 0.2 + i * 0.22, 0);
      J.ball(0.55, '#ffffff', 0, 1.65, 0); J.ball(0.14, C.red, 0, 1.6, 0.52);
      for (const s of [-1, 1]) J.ball(0.08, INK, s * 0.2, 1.8, 0.47);
      J.cone(0.4, 0.8, C.green, 0, 2.05, 0, { seg: 10 }); J.ball(0.13, C.banana, 0, 2.9, 0);
      for (const s of [-1, 1]) J.ball(0.2, C.orange, s * 0.42, 1.25, 0.05);
      J.finish(jack);
    }
    const jackS = { open: 0, want: 0, v: 0, popped: false };
    const popJack = (tune) => {
      if (tune) [67, 72, 72, 74, 74, 76, 72, 67].forEach((n, i) => ctx.sfx.note(n, 0.18, 'square', 0.06, i * 0.16));   // the wind-up tune (a music box)
      // the bank's jack-in-the-box: six ratchet ticks as the crank turns, then the BOING; the lid pops on the boing
      setTimeout(() => { ctx.sfx.play('jackInBox'); ctx.caption('[crank-crank… boing!]', 1200); setTimeout(() => { jackS.want = 1; jackS.v = 9; }, 390); }, tune ? 1000 : 0);
    };
    k.touchable(jack, { at: new THREE.Vector3(JB.x, 1.0, JB.z), capY: 2.6, radius: 2.8, label: 'Crank the jack-in-the-box', onUse: () => { jackS.want = 0; jackS.popped = true; popJack(true); } });
    // a spinning top
    const topG = new THREE.Group(); topG.position.set(13.6, 0, 23.2); scene.add(topG);
    {
      const S = toySet();
      S.cone(0.75, 0.9, C.red, 0, 0.0, 0, { rx: Math.PI, seg: 16 });
      S.cyl(0.95, 0.75, 0.35, C.banana, 0, 0.9, 0, { seg: 16 }); S.cyl(0.95, 0.95, 0.12, '#ffffff', 0, 1.25, 0, { seg: 16 });
      S.cone(0.95, 0.55, C.green, 0, 1.37, 0, { seg: 16 }); S.cyl(0.1, 0.1, 0.6, C.orange, 0, 1.85, 0, { seg: 8 }); S.ball(0.16, C.orange, 0, 2.45, 0);
      S.finish(topG);
      foot(13.6, 23.2, 1.6, 1.6); terrain.wall(12.9, 14.3, 22.5, 23.9, 1.6, { round: true });   // the spinning top
    }
    let topSpin = 7;
    k.touchable(topG, { at: new THREE.Vector3(13.6, 1.0, 23.2), capY: 2.0, radius: 2.4, label: 'Spin the top', onUse: () => { topSpin = 26; ctx.sfx.play('whooshUp', { dur: 0.6 }); ctx.sfx.sweep(400, 1300, 0.6, 'sine', 0.05); ctx.caption('[whirrrr]'); } });
    // the big red button (please do not press it)
    const button = new THREE.Group(); button.position.set(-10.5, 0, 18.2); scene.add(button);
    {
      cyl(0.7, 0.8, 0.9, '#ffffff', -10.5, 0, 18.2, { seg: 16, pop: true }); cyl(0.78, 0.78, 0.1, INK, -10.5, 0.9, 18.2, { seg: 16 }); foot(-10.5, 18.2, 1.6, 1.6);
      terrain.wall(-11.2, -9.8, 17.5, 18.9, 1.1, { round: true });
      const S = toySet(); S.cyl(0.5, 0.55, 0.3, C.red, 0, 0.98, 0, { seg: 16 }); S.ball(0.5, C.red, 0, 1.22, 0, { sy: 0.4 }); S.finish(button);
    }
    label("DON'T PRESS", -10.5, 2.4, 18.2, 'pin-sub', near(-10.5, 18.2, 7));
    const jokes = ['Okay… nothing broke. Probably.', 'Bzzt! Who pressed that? I said DON\'T!', 'Confetti! That is all it does. Honest.', 'You really like buttons. Me too.'];
    let bpress = 0, bdown = 0;
    k.touchable(button, { at: new THREE.Vector3(-10.5, 1.0, 18.2), capY: 1.7, radius: 2.4, label: 'Press the big red button', onUse: () => {
      bdown = 0.25; ctx.sfx.play('place'); ctx.sfx.play('great'); ctx.caption('[pop! confetti]');
      if (ctx.fx) ctx.fx.burst(new THREE.Vector3(-10.5, 1.6, 18.2), { n: 50, colors: [C.red, C.banana, C.green, C.orange, '#ffffff'], speed: 6, up: 4 });
      ctx.toast(jokes[bpress++ % jokes.length]);
    } });

    k.sparks([at(20, 0.4, 1), at(28, 1.8, 1), at(14, 2.3, 1), at(24, 3.4, 1), at(30, 4.4, 1), at(20, 5.2, 1), at(9, 1.2, 1), at(4, 0, 1), at(16, 2.9, 1), at(27, 0.9, 1)]);

    T.finish(scene, { contact: true });   // MEDIUM+: contact shadows where props meet the board
    horizon(scene, { id: 'junction', R: R_PLAZA, motif: 'keys', seed: 17, hills: 18, gaps: BRANCHES.flatMap((b) => [10, 22, 34].map((d) => { const p = at(R_PLAZA + d, b.angle); return [p.x, p.z]; })) });   // the horizon (docs/design/13 §12)

    const refresh = () => {
      const prog = ctx.save.progress();
      const trained = ctx.save.pathwayProgress('start').done >= 6 || ctx.unlockAll;
      BRANCHES.forEach((b, i) => {
        const done = prog[b.pathway].done;
        for (let s = 0; s < 10; s++) branchLoops[i].setState(s, s < done ? 2 : s === done && trained ? 1 : 0);
        ring.setState(i, done >= 10 ? 2 : 0);
        gates[i].lockL.visible = !trained; gates[i].lockL.userData.hidden = trained;
      });
      const n = prog.math.done + prog.ela.done + prog.sci.done;
      fdl.el.textContent = `${n} / 30`;
      redrawWall();
    };

    const trainedNow = () => ctx.save.pathwayProgress('start').done >= 6 || ctx.unlockAll;
    function nextBranch() {
      if (!trainedNow()) return null;
      const prog = ctx.save.progress();
      const open = BRANCHES.filter((b) => { const n = prog[b.pathway].done; const st = n < 10 ? ctx.quests.state(`${b.pathway}-${String(n + 1).padStart(2, '0')}`) : 'done'; return st === 'open'; });
      return open.sort((x, y) => prog[x.pathway].done - prog[y.pathway].done)[0] || null;
    }
    let gateCool = 0;
    k.onUpdate((dt, t, cam, player) => {
      clock = t;
      gateCool = Math.max(0, gateCool - dt);
      for (const g of gates) {
        const d = Math.hypot(player.pos.x - g.pos.x, player.pos.z - g.pos.z);
        if (d < 2.4 && gateCool === 0 && ctx.mode() === 'world') {
          gateCool = 2;
          const trained = ctx.save.pathwayProgress('start').done >= 6 || ctx.unlockAll;
          if (trained) ctx.travel(g.id, 'junction'); else { ctx.toast('This gate opens after Truck Stop Training.'); player.vel.multiplyScalar(-1); }
        }
      }
      const still = ctx.save.settings().motion === 'reduced';
      // jack: pops when you walk up, tucks back in when you leave
      const dj = Math.hypot(player.pos.x - JB.x, player.pos.z - JB.z);
      if (dj < 4.2 && !jackS.popped && ctx.mode() === 'world') { jackS.popped = true; popJack(false); }
      if (dj > 7.5 && jackS.popped) { jackS.popped = false; jackS.want = 0; }
      if (still) jackS.open = jackS.want; else { jackS.v += ((jackS.want - jackS.open) * 120 - jackS.v * 9) * dt; jackS.open += jackS.v * dt; }
      const o = Math.max(0, jackS.open);
      jackHinge.rotation.x = -Math.min(1, o * 1.6) * 2.0;
      jack.position.y = 0.4 + o * 1.5; jack.scale.y = 0.35 + Math.min(1.2, o) * 0.65; jack.visible = o > 0.02;
      jack.rotation.z = still ? 0 : Math.sin(t * 5) * 0.08 * Math.min(1, o);
      // the top, the button
      topSpin += (7 - topSpin) * Math.min(1, dt * 0.4);
      topG.rotation.y += topSpin * dt * (still ? 0.3 : 1); topG.rotation.z = still ? 0 : Math.sin(t * 1.7) * 0.06; topG.rotation.x = still ? 0 : Math.cos(t * 1.7) * 0.06;
      bdown = Math.max(0, bdown - dt); button.position.y = bdown > 0 ? -0.18 : 0;
    });

    const entries = { slide, default: slide };
    for (const b of BRANCHES) entries[b.id] = new THREE.CatmullRomCurve3([at(R_GATE + 6, b.angle, 6), at(R_GATE, b.angle, 2), at(R_GATE - 5, b.angle, 0.4), at(R_GATE - 9, b.angle, 0.05)]);
    entries.lot = new THREE.CatmullRomCurve3([at(R_PLAZA - 1, -Math.PI / 2, 1.4), at(R_PLAZA - 4, -Math.PI / 2, 0.6), at(R_PLAZA - 7, -Math.PI / 2, 0.05)]);

    return k.finish({
      spawn: { pos: at(16, -Math.PI / 2), yaw: Math.PI },
      spots: { center: { pos: at(R_ROOM + 3, -Math.PI / 2), yaw: Math.PI }, clubhouse: { pos: new THREE.Vector3(0, 0, 0), yaw: 0 }, wall: { pos: new THREE.Vector3(0, 0, 2), yaw: Math.PI }, ...Object.fromEntries(gates.map((g) => [g.id, { pos: at(R_GATE - 8, g.angle), yaw: Math.atan2(-Math.cos(g.angle), -Math.sin(g.angle)) }])) },
      entries,
      hint: () => (ctx.save.pathwayProgress('start').done >= 6 || ctx.unlockAll ? 'Pick a bridge and walk onto it to ride the current. The pulsing path shows your next quest.' : 'Finish Truck Stop Training in the Lot first.'),
      onRefresh: refresh,
      // the next district: the open branch with the fewest lessons done (math, ELA, science break ties)
      goal: () => { const b = nextBranch(); return !b ? (trainedNow() ? 'Walk the Great Loop: every district' : 'Finish Truck Stop Training first') : `Take the ${b.title} gate`; },
      guideTarget: () => {
        const b = nextBranch(); if (!b) return null;
        const g = gates.find((x) => x.id === b.id), p = ctx.player.pos;
        // keep the arrows on the walkways: aim at the branch start first if the straight line would cross the clubhouse
        const vx = g.pos.x - p.x, vz = g.pos.z - p.z, L = Math.hypot(vx, vz) || 1, tt = Math.max(0, Math.min(1, -(p.x * vx + p.z * vz) / (L * L)));
        const cx = p.x + vx * tt, cz = p.z + vz * tt;
        return Math.hypot(cx, cz) < R_ROOM + 3 && Math.hypot(p.x, p.z) > R_ROOM + 2 ? at(R_RING + 4, b.angle) : g.pos;
      },
      more: { gates, branchLoops, ring, branches: BRANCHES },
      onEnter: () => {
        refresh();
        if (!ctx.save.hasSeen('intro:junction') && !ctx.testing) {
          ctx.save.markSeen('intro:junction');
          const stat = k.npcs[0].char;
          ctx.cutscene([
            { cam: { pos: [0, 52, 62], look: [0, 0, 0] }, dur: 0 },               // the whole hub tray first…
            { cam: { pos: [13, 4.5, -4], look: [7.9, 0.9, -11.5] }, dur: 3 },     // …then down to Static by the broken ring
            { say: [{ who: 'static', text: 'Bzzt! Oh! A visitor! Um… the lights were like this when I got here.' }, { who: 'static', text: 'The Great Loop is broken in three places. Nobody can fix it. Probably.' }, { who: 'you', text: 'Walk onto a bridge to ride the current. Each lit quest fixes a piece of the loop.' }] },
          ], { static: stat });
        }
      },
    });
  },
};
