// ANGLE PARK (Math) — "Toy Set Island" (docs/design/08-OVERWORLD-RESTYLE.md §6). An orange-rimmed toy tray on
// graph paper: the skate bowl in the middle (degrees painted round its rim), two quarter pipes, the Great Loop
// road around it with ten lime ring-gates (the lessons), the giant flip scoreboard at the top, the boardwalk
// arcade down the right edge, a geometry garden with a protractor plaza on the left, and a red clip-cable bridge
// back to the Junction at the bottom. Guide: Tally.
// Things to find: a skateboard riding the bowl, a seesaw that tips toward you, a prize wheel, a counting abacus,
// a score horn, a boardwalk bell, the Fraction Rail (math-05's grind rail: it rings a scale when you touch it),
// the number line, a tangram, traffic-cone slalom, giant shapes, a ruler and a pencil.
//
// Show less, round two (docs/design/13 §9): no words painted on the board (degrees, protractor numbers, SCOREBOARD,
// THE FRACTION RAIL), no district-name sign by the gate, the bridge pill and the arcade's name only when you walk up;
// the bleachers and their crowd, the geometry garden's giant solids and the booth-counter games are gone with their
// walls. Kept: every lesson place (scoreboard, bowl, ramps, rail, the boardwalk booths), the touchables.
//
// Gameplay data is exactly the night district's (the night district it replaces): gate, loop points,
// station positions and facings, spots (gate, s1…s10, bowl, scoreboard), entries, sparks, instruments, the
// side quest, terrain base (bowl), quarter-pipe ramps, boardwalk floor, booth and scoreboard walls.
import * as THREE from 'three';
import { makeWorld } from './kit.js';
import { BIG_TRAY } from '../engine/followcam.js';
import { Q } from '../engine/quality.js';
import { toySet, toon, canvasTex, matFinish, lift, roundedBoxGeometry, boardPad, boardLand, boardStub, boardEdge, boardMask, boardEarth, archShape, roundShape, scallopShape } from '../engine/toybox.js';
import { CLIP, C, INK, SILVER, CYAN, WOOD, DISTRICTS } from '../engine/clip-palette.js';
import { bakeTrayLow, toyStyles, clouds, tree, lamp, clipBridge, clipPost, pennant, toyPortals, guideBeside, styleLoop } from './toy-kit.js';
import { buildRailStation } from './activities/railhop.js';
import { horizon } from './horizon.js';

const HALF = 60;
const BOWL = { x: 0, z: 8, r: 9, depth: 2.4 };
const bowlH = (x, z) => { const d = Math.hypot(x - BOWL.x, z - BOWL.z) / BOWL.r; return d >= 1 ? 0 : -BOWL.depth * (1 - d * d); };
const QP = [-1, 1].map((s) => ({ s, x0: s * 18, z0: 34, z1: 42 }));
const qpH = (q, x) => Math.max(0, (q.s * (x - q.x0) + 3) / 6) ** 2 * 2.5;
const rampsH = (x, z) => { for (const q of QP) if (z >= q.z0 && z <= q.z1 && x >= q.x0 - 3 && x <= q.x0 + 3) return qpH(q, x); return 0; };
const GATE = [0, 52, Math.PI];
const STATIONS = [[-10, 40], [-24, 31], [-31, 15], [-24, -2], [-10, -12], [8, -16], [24, -8], [33, 8], [26, 25], [13, 38]];
const D = DISTRICTS.anglepark;
const BOARDWALK = { x0: 37, x1: 47, z0: -46, z1: 46 };
const TRAY_EDGE = HALF + 0.6;

/** The board top: graph paper, the loop road (white, gray traces), the skate plaza, painted math. */
function groundTexture(curve, lands = []) {
  const px = Q.tier === 'low' ? 8 : 14, S = HALF * 2;
  return canvasTex(S * px, S * px, (g) => {
    g.scale(px, px); g.translate(HALF, HALF);
    g.fillStyle = D.ground; g.fillRect(-HALF, -HALF, S, S);
    // graph paper, kept quiet: only the bold line every 10 (the fine line every 2 is gone; docs/design/13)
    boardMask(g, -HALF, -HALF, S, S, D, { seed: 17 });   // the solder mask every board shares (docs/design/13 §11); the graph-paper lines are gone
    matFinish(g, -HALF, -HALF, S, S, 'rgba(230,120,40,.18)');
    boardEdge(g, -HALF, -HALF, S, S);   // the board outline (silkscreen)
    boardEarth(g, -HALF + 6, HALF - 6, HALF - 3.3, px);   // the EARTH strip along the near edge
    const pts = []; for (let i = 0; i <= 260; i++) { const p = curve.getPoint(i / 260); pts.push([p.x, p.z]); }
    const offset = (ps, d) => ps.map(([x, z], i) => { const [ax, az] = ps[Math.max(0, i - 1)], [bx, bz] = ps[Math.min(ps.length - 1, i + 1)]; const tx = bx - ax, tz = bz - az, l = Math.hypot(tx, tz) || 1; return [x - tz / l * d, z + tx / l * d]; });
    const road = (ps, w) => { for (const [col, dz] of [[CLIP.white.shade, 0.18], ['#ffffff', 0]]) { lift(g, px, dz > 0, 'rgba(150,80,30,.3)'); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); ps.forEach(([x, z], i) => (i ? g.lineTo(x, z + dz) : g.moveTo(x, z + dz))); g.stroke(); } };
    // the skate plaza round the bowl (pale concrete with joints)
    g.fillStyle = CLIP.white.shade; g.beginPath(); g.arc(BOWL.x, BOWL.z + 0.2, 14.2, 0, 7); g.fill();
    g.fillStyle = '#f5f6f9'; g.beginPath(); g.arc(BOWL.x, BOWL.z, 14, 0, 7); g.fill();
    g.strokeStyle = CLIP.white.shade; g.lineWidth = 0.08; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2; g.beginPath(); g.moveTo(BOWL.x + Math.cos(a) * 10, BOWL.z + Math.sin(a) * 10); g.lineTo(BOWL.x + Math.cos(a) * 14, BOWL.z + Math.sin(a) * 14); g.stroke(); }
    // degrees round the bowl: a tick every 30° (the numbers are no longer written: show less)
    g.strokeStyle = INK; for (let i = 0; i < 12; i++) { const a = -i * Math.PI / 6, r0 = BOWL.r + 0.5, r1 = BOWL.r + (i % 3 ? 1.0 : 1.5); g.lineWidth = i % 3 ? 0.1 : 0.18; g.beginPath(); g.moveTo(BOWL.x + Math.cos(a) * r0, BOWL.z + Math.sin(a) * r0); g.lineTo(BOWL.x + Math.cos(a) * r1, BOWL.z + Math.sin(a) * r1); g.stroke(); }
    // roads: the loop, spurs to the scoreboard, the boardwalk and the garden
    road([[0, -15.6], [0, -35]], 4.0); road([[32, 8], [37.5, 8]], 3.4); road([[-30.5, 15], [-38, 15]], 3.4); road([[0, 49], [0, 51.6]], 4.0);
    road(pts, 4.0);
    for (const [a, b] of lands) boardStub(g, a, b, 1.3, px);   // each lesson stop is a clip hole wired to the loop (docs/design/13 §10)
    for (const [, b] of lands) boardLand(g, b[0], b[1], 1.95, px);
    // the arrival plaza in front of the bridge
    boardPad(g, 0, 44, 6.6, px);   // a Makey pad: the red clip from the Junction lands on it
    // the protractor plaza (geometry garden)
    const PX = -47, PZ = 12, PR = 7.2;
    g.fillStyle = CLIP.white.shade; g.beginPath(); g.arc(PX, PZ + 0.2, PR, Math.PI, 0); g.closePath(); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(PX, PZ, PR, Math.PI, 0); g.closePath(); g.fill();
    g.strokeStyle = C.orange; g.lineWidth = 0.22; g.stroke();
    for (let d = 0; d <= 180; d += 10) { const a = Math.PI + d * Math.PI / 180, r1 = d % 30 ? PR - 0.6 : PR - 1.1; g.strokeStyle = INK; g.lineWidth = d % 30 ? 0.06 : 0.12; g.beginPath(); g.moveTo(PX + Math.cos(a) * PR, PZ + Math.sin(a) * PR); g.lineTo(PX + Math.cos(a) * r1, PZ + Math.sin(a) * r1); g.stroke(); }
    g.fillStyle = C.orange; g.beginPath(); g.arc(PX, PZ, 0.5, 0, 7); g.fill();
    g.strokeStyle = C.orange; g.lineWidth = 0.14; g.beginPath(); g.moveTo(PX, PZ); g.lineTo(PX + Math.cos(-Math.PI / 3) * (PR - 1.4), PZ + Math.sin(-Math.PI / 3) * (PR - 1.4)); g.stroke();
    // (no painted words: the degrees, protractor numbers, SCOREBOARD and THE FRACTION RAIL are gone — docs/design/13 §9)
  });
}

/** The flip scoreboard face: HOME n, TO LIGHT 10 − n, ten bulbs (lit ones twinkle). */
function drawScore(g, w, h, n, phase) {
  g.fillStyle = INK; g.fillRect(0, 0, w, h);
  g.fillStyle = C.orange; g.fillRect(0, 0, w, 40);
  g.fillStyle = '#ffffff'; g.font = '400 28px Bungee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('÷  ANGLE PARK  ÷', w / 2, 22);
  for (const [x, lab, v, col] of [[w * 0.27, 'HOME', n, C.banana], [w * 0.73, 'TO LIGHT', 10 - n, '#ffffff']]) {
    g.fillStyle = '#2d2740'; g.fillRect(x - 86, 62, 172, 112);
    g.fillStyle = col; g.font = '400 96px Bungee'; g.fillText(String(v), x, 124);
    g.fillStyle = '#c5c9ce'; g.font = '400 20px Bungee'; g.fillText(lab, x, 196);
    g.fillStyle = INK; g.fillRect(x - 86, 117, 172, 4);   // the flip seam
  }
  for (let i = 0; i < 10; i++) {
    const x = 40 + i * ((w - 80) / 9), lit = i < n, tw = lit && ((i + Math.floor(phase)) % 3 === 0);
    g.fillStyle = lit ? (tw ? '#ffffff' : C.banana) : '#3f444b'; g.beginPath(); g.arc(x, 232, 10, 0, 7); g.fill();
  }
}

export default {
  id: 'anglepark', title: 'Angle Park', short: 'Angle Park',
  build(ctx) {
    toyStyles();
    const cfg = { id: 'anglepark', pathway: 'math', title: 'Angle Park', glyph: '÷', accent: C.orange, accent2: CLIP.orange.shade };
    const k = makeWorld(ctx, {
      id: 'anglepark', title: 'Angle Park', mood: 'anglepark',
      camera: BIG_TRAY,   // a 120-unit tray, like Story Harbor and Spark Works
      terrain: { extraBlock: (x, z) => Math.abs(x) > HALF - 0.5 || Math.abs(z) > HALF - 0.5, base: (x, z) => ({ h: bowlH(x, z), kind: Math.hypot(x - BOWL.x, z - BOWL.z) < BOWL.r ? 'skate' : 'floor' }) },
    });
    const { scene, terrain } = k;
    const T = toySet();
    const { block, cyl, ball, cone, put, foot } = T;
    const low = Q.tier === 'low';
    const anchor = (x, y, z, parent = scene) => { const a = new THREE.Object3D(); a.position.set(x, y, z); parent.add(a); return a; };
    const label = (text, x, y, z, cls = 'pin-sign', when = null) => k.pin(anchor(x, y, z), text, cls, { text: true, when });

    // ---------------- the gate (same walls as the night arch) and the loop (same points) ----------------
    const [gx, gz, gyaw] = GATE;
    const fwd = new THREE.Vector3(Math.sin(gyaw), 0, Math.cos(gyaw)), side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    for (const s of [-1, 1]) { const p = new THREE.Vector3(gx, 0, gz).addScaledVector(side, s * 2.9); k.terrain.wall(p.x - 0.5, p.x + 0.5, p.z - 0.5, p.z + 0.5, 7, { round: true }); }
    for (const sd of [-1, 1]) { const p = new THREE.Vector3(gx, 0, gz).addScaledVector(fwd, 4).addScaledVector(side, sd * 4.2); lamp(T, p.x, p.z, 0, C.orange); k.terrain.wall(p.x - 0.25, p.x + 0.25, p.z - 0.25, p.z + 0.25, 5, { round: true }); }
    const gatePt = new THREE.Vector3(gx, 0, gz).addScaledVector(fwd, 2.5);
    const sts = STATIONS.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const loop = styleLoop(k.loop([gatePt, ...sts, gatePt.clone().addScaledVector(side, 0.01)], { accent: C.orange, width: 1.2, samplesPerSeg: 28, heightAt: rampsH }), C.orange);
    const order = Array.from({ length: 10 }, (_, i) => `math-${String(i + 1).padStart(2, '0')}`);
    // stations sit beside the trace (so the path reads), facing back along it — positions exactly as before
    const stations = order.map((id, i) => {
      const p = loop.pointAt(i, 1);
      const tan = loop.curve.getTangent(Math.min(1, (i + 1) / 11));
      const off = new THREE.Vector3(tan.z, 0, -tan.x).normalize().multiplyScalar(2.6 * (i % 2 ? 1 : -1));
      const pos = p.clone().add(off); pos.y = 0;
      const facing = Math.atan2(-off.x, -off.z);
      const rec = k.station(id, pos, { facing });
      rec.anchor = pos.clone(); rec.facing = facing;
      return rec;
    });
    const portalPins = toyPortals(k, T, stations);

    // guide: Tally stands next to the next open lesson
    const guide = k.npc({ who: 'tally', at: stations[0].pos.clone().add(new THREE.Vector3(1.8, 0, 1.8)), bark: [], scale: 1.15 });
    const guideLines = (next) => (!next ? ['Ten for ten! Angle Park is scored and lit. You rock.'] : ctx.quests.state(next) === 'missing' ? ['My next challenge is still being built. Count the sparks while you wait!', 'I counted. There are more than five.'] : ['That ring is your next one. Walk right in!', 'I keep score of everything. Even sneezes.']);
    guide.talk = () => { const next = order.find((id) => !ctx.save.isDone(id)); ctx.say(guideLines(next).map((text) => ({ who: 'tally', text })), { tally: guide.char }); };
    const placeGuide = () => {
      const i = Math.max(0, order.findIndex((id) => !ctx.save.isDone(id)));
      const s = stations[i === -1 ? 9 : i];
      const to = guideBeside(s, k.terrain, guide);
      guide.char.position.copy(to); guide.pos.copy(to); guide.wallAt(to); guide.bubble.position.set(to.x, to.y + 2.75, to.z); guide.baseY = to.y + 2.75;
    };
    // the side quest: a skater kid by the bowl
    // its "!" waits until you walk up while the ten rings are unfinished (the Lot's rule, docs/design/13 §8)
    k.npc({ who: 'kid', at: new THREE.Vector3(-6, 0, 20), yaw: 2.4, scale: 1.15, bark: ['Watch my combo!'], bangWhen: () => !k.stations.some((st) => st.state === 'open' || st.state === 'locked'),
      sideQuest: { id: 'ap-combo', title: 'Trick Combo', activity: 'echo', config: { keys: ['left', 'up', 'right'], lengths: [3, 4, 5], colors: [C.orange, C.red, C.banana] },
        intro: ['I do skate tricks in a pattern: left, up, right…', 'Can you copy my combo? Use the arrows.'], done: ['Same combo! Patterns make tricks easy to remember.'] } });

    // ---------------- the tray ----------------
    const W = HALF * 2;
    {
      // the top: one plane with a hole where the bowl dips in
      const sh = new THREE.Shape(); sh.moveTo(-HALF, -HALF); sh.lineTo(HALF, -HALF); sh.lineTo(HALF, HALF); sh.lineTo(-HALF, HALF); sh.closePath();
      const hole = new THREE.Path(); hole.absarc(BOWL.x, -BOWL.z, BOWL.r, 0, Math.PI * 2, true); sh.holes.push(hole);
      const geo = new THREE.ShapeGeometry(sh, low ? 24 : 40);
      const p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + HALF) / W, (p.getY(i) + HALF) / W);
      geo.rotateX(-Math.PI / 2);
      const top = put(geo, toon('#ffffff', { map: groundTexture(loop.curve, stations.map((s, i) => { const p = loop.pointAt(i, 1); return [[p.x, p.z], [s.pos.x, s.pos.z]]; })) }), 0, 0, 0, { cast: false }); top.receiveShadow = true;
    }
    // the rim is a frame (not a slab) so the bowl can dip below the board top
    for (const [w, h, y, c, r] of [[W + 1.6, 1.5, -0.86, C.orange, 0.7], [W + 0.4, 1.3, -1.95, CLIP.orange.shade, 0.5]]) {
      const t = 2.4;
      for (const s of [-1, 1]) {
        put(roundedBoxGeometry(w, h, t, r, low ? 1 : 2), toon(c), 0, y, s * (w - t) / 2, { cast: false });
        put(roundedBoxGeometry(t, h, w - 2 * t + 1, r, low ? 1 : 2), toon(c), s * (w - t) / 2, y, 0, { cast: false });
      }
    }
    clouds(T, [[-66, -5, 10, 3.0], [-65, -6, -24, 2.4], [66, -5, 20, 3.0], [65, -7, -10, 2.2], [20, -7, 66, 2.6], [-24, -6, 66, 2.8], [0, -9, -66, 3.2], [-52, -8, 60, 2.4], [52, -8, 62, 2.2], [-60, -9, 48, 2.0], [62, -10, 40, 2.0], [-40, -8, -64, 2.6], [40, -9, -64, 2.4]]);

    // ---------------- the bridge back to the Junction (red: where it goes) ----------------
    const nearGate = () => !!ctx.player && Math.hypot(ctx.player.pos.x - gx, ctx.player.pos.z - gz) < 5.2;   // the pill shows as you walk back to it
    clipBridge(T, k, { edge: [gx, TRAY_EDGE - 0.6], ang: Math.PI / 2, color: C.red, shade: CLIP.red.shade, island: DISTRICTS.junction.ground, label: 'THE JUNCTION', glyph: '★', inside: TRAY_EDGE - gz + 1.8, len: 22, drop: -6, when: nearGate });
    for (const s of [-1, 1]) {   // the bridge-head arch: two orange posts and a beam
      const p = new THREE.Vector3(gx, 0, gz).addScaledVector(side, s * 2.9);
      clipPost(T, p.x, p.z, C.orange, { h: 2.7, ry: Math.PI / 2 });   // two alligator clips bite the striped bar (docs/design/13 §11)
    }
    block(6.9, 0.6, 0.44, C.orange, gx, 2.98, gz, { r: 0.2, pop: true });
    for (let i = 0; i < 7; i++) block(0.62, 0.62, 0.48, i % 2 ? '#ffffff' : C.banana, gx - 1.86 + i * 0.62, 2.97, gz, { r: 0.04, cast: false });
    // (no district-name sign by the arch: the header band says where you are)

    // ---------------- the skate park ----------------
    {   // the bowl: a dish you can skate in (the terrain base shapes it), an orange coping ring and tick marks
      const prof = []; for (let i = 0; i <= 16; i++) { const d = i / 16; prof.push(new THREE.Vector2(d * BOWL.r, -BOWL.depth * (1 - d * d) + 0.01)); }
      put(new THREE.LatheGeometry(prof.reverse(), low ? 24 : 48), toon('#ffd9b8'), BOWL.x, 0, BOWL.z, { cast: false });
      {   // the coping: a fat pillowy lip turned round the rim (orange), a white band below it inside the dish, a plated rail on its inner edge
        const R = BOWL.r, seg = low ? 40 : 72, lip = [[R - 0.42, -0.1], [R - 0.44, 0.1], [R - 0.3, 0.24], [R, 0.3], [R + 0.42, 0.24], [R + 0.6, 0.1], [R + 0.62, -0.02]].map(([r, y]) => new THREE.Vector2(r, y)).reverse();
        put(new THREE.LatheGeometry(low ? lip : new THREE.SplineCurve(lip).getPoints(14), seg), toon(C.orange), BOWL.x, 0, BOWL.z, { pop: true });
        const band = []; for (let i = 0; i <= 3; i++) { const d = 0.9 + i * 0.022; band.push(new THREE.Vector2(d * R, -BOWL.depth * (1 - d * d) + 0.03)); }
        put(new THREE.LatheGeometry(band.reverse(), seg), toon('#ffffff'), BOWL.x, 0, BOWL.z, { cast: false });
        put(new THREE.TorusGeometry(R - 0.46, 0.09, 6, seg).rotateX(Math.PI / 2), toon(SILVER), BOWL.x, 0.12, BOWL.z, { cast: false });
      }
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = BOWL.r - 1.1, x = BOWL.x + Math.cos(a) * r, z = BOWL.z + Math.sin(a) * r; block(0.14, 0.06, 1.0, '#ffffff', x, bowlH(x, z) + 0.02, z, { r: 0, ry: -a + Math.PI / 2, cast: false }); }
      put(new THREE.CircleGeometry(1.3, 24).rotateX(-Math.PI / 2), toon('#ffffff'), BOWL.x, -BOWL.depth + 0.035, BOWL.z, { cast: false });   // the drain: a white ring, an orange button
      put(new THREE.CircleGeometry(1.05, 24).rotateX(-Math.PI / 2), toon(C.orange), BOWL.x, -BOWL.depth + 0.045, BOWL.z, { cast: false });
    }
    // quarter pipes (a function ramp each, and a deck), drawn as chunky orange wedges with silver coping
    for (const q of QP) {
      // the ramp reaches out under the cheeks (z ± 0.34) and the deck behind the coping stands 2.6 m up, so the
      // keycap stops at their faces instead of sinking into them (and lands on the deck after a ride up)
      k.terrain.fn(q.x0 - 3, q.x0 + 3, q.z0 - 0.34, q.z1 + 0.34, (x) => qpH(q, x), { kind: 'skate' });
      k.terrain.box(Math.min(q.x0 + 3 * q.s, q.x0 + 4.25 * q.s), Math.max(q.x0 + 3 * q.s, q.x0 + 4.25 * q.s), q.z0 - 0.34, q.z1 + 0.34, 2.6);
      // a toy quarter pipe: the white riding surface (soft edges), two chunky orange cheeks that follow the curve, a
      // leaning orange back with a white deck, a plated coping with banana end caps
      const n = 14, len = q.z1 - q.z0, zc = (q.z0 + q.z1) / 2, X = (i) => q.x0 - 3 * q.s + 6 * q.s * i / n;
      const sh = new THREE.Shape();
      for (let i = 0; i <= n; i++) (i ? sh.lineTo : sh.moveTo).call(sh, X(i), qpH(q, X(i)) + 0.02);
      sh.lineTo(q.x0 + 3.6 * q.s, 2.52); sh.lineTo(q.x0 + 3.6 * q.s, 0); sh.closePath();
      put(new THREE.ExtrudeGeometry(sh, low ? { depth: len, bevelEnabled: false, curveSegments: 2 } : { depth: len - 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelOffset: -0.06, bevelSegments: 2, curveSegments: 2 }), toon('#ffffff'), 0, 0, q.z0 + (low ? 0 : 0.06));
      const ck = new THREE.Shape(); ck.moveTo(X(0) - 0.5 * q.s, 0);
      for (let i = 0; i <= n; i++) ck.lineTo(X(i), qpH(q, X(i)) + 0.34);
      ck.quadraticCurveTo(q.x0 + 3.5 * q.s, 3.0, q.x0 + 3.9 * q.s, 3.0); ck.quadraticCurveTo(q.x0 + 4.25 * q.s, 3.0, q.x0 + 4.25 * q.s, 2.6); ck.lineTo(q.x0 + 4.25 * q.s, 0); ck.closePath();
      for (const z of [q.z0 - 0.12, q.z1 + 0.12]) T.slab(ck, 0.44, C.orange, 0, 0, z, { bevel: 0.12, curve: 6 });
      T.tblock(1.0, 2.62, len + 0.1, C.orange, q.x0 + 3.62 * q.s, 0, zc, { r: 0.2, top: 0.92, topZ: 1 });
      block(0.9, 0.1, len - 0.3, '#ffffff', q.x0 + 3.62 * q.s, 2.6, zc, { r: 0.04, cast: false });
      put(new THREE.CylinderGeometry(0.15, 0.15, len + 0.5, 12).rotateX(Math.PI / 2), toon(SILVER), q.x0 + 3 * q.s, 2.58, zc, { pop: true });
      for (const z of [q.z0 - 0.34, q.z1 + 0.34]) ball(0.24, C.banana, q.x0 + 3 * q.s, 2.58, z);
      foot(q.x0 + 1.5 * q.s, (q.z0 + q.z1) / 2, 3.6, 8.2);
    }
    // the Fraction Rail (math-05's grind rail, baked into the tray): lime ring 5's lesson plays here, by the bowl
    {
      const rail = buildRailStation(T, k, 12, 20);
      const m5 = stations[4];
      m5.spotFacing = m5.facing;                                   // #warp=anglepark,s5 still lands by the ring
      m5.anchor = rail.anchor; m5.facing = rail.facing;
      m5.guideSpot = [-6.5, 0, 0.9];                               // Tally leans by post 0
      m5.sceneShot = { pos: [-0.3, 7.0, 16.8], look: [-0.3, 1.4, 0] };
    }
    // a skateboard riding the bowl (it moves: its own mesh)
    const board = new THREE.Group(); scene.add(board);
    { const S = toySet(); S.block(1.5, 0.1, 0.45, C.orange, 0, 0.12, 0, { r: 0.05 }); S.block(1.3, 0.04, 0.38, INK, 0, 0.22, 0, { r: 0 }); for (const wx of [-0.5, 0.5]) for (const wz of [-0.18, 0.18]) S.put(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 8).rotateX(Math.PI / 2), toon(C.banana), wx, 0.07, wz); S.finish(board); }
    // a seesaw that tips toward whoever stands at an end
    const SEE = { x: -18, z: 12, half: 3.7 };
    const seesaw = new THREE.Group(); seesaw.position.set(SEE.x, 0.95, SEE.z); scene.add(seesaw);
    {
      T.lathe([[0.9, 0], [0.92, 0.12], [0.7, 0.3], [0.42, 0.62], [0.3, 0.86], [0.22, 0.95]], C.banana, SEE.x, 0, SEE.z, { pop: true });   // a turned fulcrum foot(SEE.x, SEE.z, 8.0, 1.2);
      k.terrain.wall(SEE.x - 0.45, SEE.x + 0.45, SEE.z - 0.45, SEE.z + 0.45, 1.0, { round: true });   // the turned fulcrum
      const S = toySet(); S.block(SEE.half * 2, 0.24, 0.84, C.orange, 0, -0.12, 0, { r: 0.12 });
      for (const s of [-1, 1]) { S.block(0.8, 0.12, 0.86, '#ffffff', s * (SEE.half - 0.6), 0.1, 0, { r: 0.04 }); S.cyl(0.07, 0.07, 0.6, SILVER, s * (SEE.half - 1.3), 0.1, 0, { seg: 8 }); S.put(new THREE.CapsuleGeometry(0.09, 0.56, 3, 8).rotateX(Math.PI / 2), toon(C.banana), s * (SEE.half - 1.3), 0.72, 0); }
      S.finish(seesaw);
      label('STAND ON AN END', SEE.x, 2.2, SEE.z, 'pin-sub', () => seeNear);
    }
    let seeNear = false, seeTilt = 0, seeLast = 0;

    // ---------------- the scoreboard stadium (top) ----------------
    k.terrain.wall(-6, 6, -41, -39, 14);
    // a big desk-calendar flip board leaning back at the camera (low, so you can read it from the plaza)
    T.tblock(14.4, 0.8, 4.9, C.orange, 0, 0, -38.9, { r: 0.36, top: 0.985, topZ: 0.9, pop: true }); foot(0, -38.9, 14.6, 5.2);
    for (const x of [-6.6, 6.6]) clipPost(T, x, -40.3, C.orange, { h: 3.9, y: 0.6, ry: Math.PI / 2 });   // the board hangs from a bar held by two alligator clips
    put(new THREE.CylinderGeometry(0.22, 0.22, 13.2, 10).rotateZ(Math.PI / 2), toon(SILVER), 0, 4.7, -40.2);
    for (let i = 0; i < 12; i++) put(new THREE.TorusGeometry(0.32, 0.07, 6, 12), toon(INK), -5.5 + i * 1.0, 4.7, -40.0, { ry: Math.PI / 2 });
    put(new THREE.PlaneGeometry(13.0, 5.6).rotateX(-0.78), toon(INK), 0, 2.75, -38.55, { cast: false });
    const scoreTex = canvasTex(512, 256, (g, w, h) => drawScore(g, w, h, 0, 0));
    const scoreFace = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 5.3), toon('#ffffff', { basic: true, map: scoreTex }));
    const scorePivot = new THREE.Group(); scorePivot.position.set(0, 4.7, -40.05); scorePivot.rotation.x = -0.78; scoreFace.position.y = -2.75; scorePivot.add(scoreFace); scene.add(scorePivot);
    let scoreN = -1, scoreFlip = 0, scorePhase = 0;
    const redrawScore = () => { const g = scoreTex.image.getContext('2d'); drawScore(g, 512, 256, Math.max(0, scoreN), scorePhase); scoreTex.needsUpdate = true; };
    // (the bleachers and their crowd are gone, with their walls: show less)

    // ---------------- the boardwalk arcade (right edge; floor + booth walls unchanged) ----------------
    k.terrain.box(37, 47, -46, 46, 0.4, { kind: 'floor' });
    block(10, 0.4, 92, WOOD, 42, 0, 0, { r: 0.08, cast: false });
    for (let z = -45; z <= 45; z += 2.2) block(10.02, 0.02, 0.1, '#9a6230', 42, 0.4, z, { r: 0, cast: false });
    for (const x of [37.3, 46.7]) for (let z = -44; z <= 44; z += 8) cyl(0.18, 0.18, 1.2, WOOD, x, 0.4, z, { seg: 6 });
    for (const x of [37.3, 46.7]) block(0.16, 0.16, 92, '#9a6230', x, 1.5, 0, { r: 0 });
    const BOOTHS = [[-36, C.red], [-18, '#ffffff'], [0, C.banana], [18, C.green], [36, C.red]];
    for (const [z, c] of BOOTHS) {
      const x = 45, y = 0.4; foot(x, z, 3.4, 3.4);
      // a toy booth: a body that leans in, a white scalloped valance all round, a bell-tent roof (turned) with a finial
      T.tblock(3, 2.4, 3, c, x, y, z, { r: 0.4, top: 0.9 });
      T.lathe([[2.1, 0], [2.42, 0.06], [2.46, 0.2], [2.0, 0.36]], '#ffffff', x, y + 2.36, z, { seg: low ? 8 : 16, smooth: false, cast: false });   // the white brim
      T.lathe([[1.95, 0], [1.9, 0.14], [1.3, 0.42], [0.72, 0.82], [0.34, 1.3], [0.18, 1.7]], C.orange, x, y + 2.62, z, { seg: low ? 8 : 16 });
      ball(0.26, C.banana, x, y + 4.36, z); pennant(T, x, y + 4.4, z, c === '#ffffff' ? C.red : c, { h: 1.2, s: 0.8 });
      block(0.7, 1.1, 2.8, '#ffffff', x - 1.75, y, z, { r: 0.1 });
      // (no counter games — cans, bottles, a jar of gumballs, a hoop: show less)
      k.terrain.wall(43.5, 46.5, z - 1.5, z + 1.5, 3);
    }
    label('BOARDWALK ARCADE', 42, 5.2, 9, 'pin-sign', () => !!ctx.player && ctx.player.pos.x > 30 && Math.abs(ctx.player.pos.z - 9) < 22);   // only when you walk up to it
    // the prize wheel (Space spins it; where does it stop?)
    const WH = { x: 45.2, z: 27 };
    const wheel = new THREE.Group(); wheel.position.set(WH.x, 2.6, WH.z + 0.3); scene.add(wheel);
    {
      block(0.5, 2.2, 0.5, CLIP.gray.base, WH.x, 0.4, WH.z, { r: 0.1 }); block(2.6, 0.3, 1.2, CLIP.gray.shade, WH.x, 0.4, WH.z, { r: 0.1 }); foot(WH.x, WH.z, 2.6, 1.4);
      cone(0.28, 0.5, C.banana, WH.x, 4.15, WH.z + 0.4, { rx: Math.PI, seg: 3, pop: true });
      k.terrain.wall(WH.x - 1.3, WH.x + 1.3, WH.z - 0.6, WH.z + 0.6, 2.5);
      const tex = canvasTex(256, 256, (g) => {
        const cols = [C.red, '#ffffff', C.orange, C.banana, C.green, '#ffffff', CYAN, C.banana];
        for (let i = 0; i < 8; i++) { g.fillStyle = cols[i]; g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, 124, i * Math.PI / 4, (i + 1) * Math.PI / 4); g.closePath(); g.fill(); }
        g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.stroke();
        g.fillStyle = INK; g.font = '400 30px Bungee'; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; g.fillText(String(i + 1), 128 + Math.cos(a) * 88, 128 + Math.sin(a) * 88); }
        g.beginPath(); g.arc(128, 128, 14, 0, 7); g.fill();
      });
      const face = new THREE.Mesh(new THREE.CircleGeometry(1.45, 32), toon('#ffffff', { map: tex })); wheel.add(face);
    }
    let wheelV = 0, wheelSpun = false;
    const wheelPin = label('?', WH.x, 5.3, WH.z, 'pin-score', () => wheelV === 0 && wheelSpun);
    k.touchable(wheel, { at: new THREE.Vector3(WH.x, 1.4, WH.z), capY: 2.6, radius: 2.8, label: 'Spin the prize wheel', onUse: () => { if (wheelV > 0) return; wheelV = 9 + Math.random() * 6; wheelSpun = true; ctx.sfx.play('wheelSpin'); ctx.caption('[clickety-click]'); } });
    // the boardwalk bell (touchable, same place and wall)
    {   // a desk bell on a turned stand: a plated foot, a white post, a banana bell with a flared lip, a red button
      const [x, y, z] = [41, 0.4, -20];
      T.lathe([[0.5, 0], [0.52, 0.1], [0.3, 0.2], [0.14, 0.34], [0.12, 1.0], [0.2, 1.1], [0.2, 1.18]], '#ffffff', x, y, z);
      cyl(0.5, 0.54, 0.1, SILVER, x, y, z);
      T.lathe([[0.62, 1.12], [0.6, 1.2], [0.5, 1.3], [0.46, 1.5], [0.36, 1.68], [0.18, 1.78]], C.banana, x, y, z, { pop: true });
      ball(0.13, C.red, x, y + 1.84, z); foot(x, z, 1.2, 1.2);
    }

    // ---------------- the geometry garden (left): the protractor plaza is painted on the board; its giant solids and
    // its name are gone (show less, docs/design/13 §9)
    // the score horn (touchable, same place)
    {   // a bulb horn on a turned stand: a flared orange bell (turned), a red rubber bulb, a plated collar
      const [x, , z] = [-36, 0, -14];
      T.lathe([[0.5, 0], [0.52, 0.1], [0.3, 0.2], [0.14, 0.34], [0.12, 1.1], [0.2, 1.22], [0.14, 1.34]], '#ffffff', x, 0, z);
      cyl(0.5, 0.54, 0.1, SILVER, x, 0, z);
      const bell = [[0.1, 0], [0.12, 0.3], [0.2, 0.6], [0.36, 0.85], [0.62, 1.02], [0.7, 1.06], [0.62, 1.07], [0.3, 0.9], [0.1, 0.5]].map(([r, h]) => new THREE.Vector2(r, h));
      put(new THREE.LatheGeometry(low ? bell : new THREE.SplineCurve(bell.slice(0, 6)).getPoints(12).concat(bell.slice(6)), low ? 12 : 20).rotateZ(-Math.PI / 2), toon(C.orange), x - 0.3, 1.45, z, { pop: true });
      put(new THREE.TorusGeometry(0.13, 0.05, 6, 12).rotateY(Math.PI / 2), toon(SILVER), x - 0.3, 1.45, z, { cast: false });
      ball(0.3, C.red, x - 0.56, 1.45, z, { sy: 0.9 }); foot(x, z, 1.2, 1.2);
    }

    // ---------------- the abacus (bottom-right): Space slides a bead over and counts ----------------
    const AB = { x: 26, z: 52 };
    {
      for (const s of [-1, 1]) block(0.45, 3.4, 0.6, WOOD, AB.x + s * 3.4, 0, AB.z, { r: 0.12, pop: true });
      for (const y of [0.25, 3.1]) block(7.2, 0.4, 0.6, WOOD, AB.x, y, AB.z, { r: 0.12 });
      for (let r = 0; r < 4; r++) put(new THREE.CylinderGeometry(0.04, 0.04, 6.6, 6).rotateZ(Math.PI / 2), toon(SILVER), AB.x, 2.6 - r * 0.6, AB.z);
      for (let r = 1; r < 4; r++) for (let i = 0; i < 10; i++) { const n = [0, 7, 3, 5][r]; ball(0.24, [C.orange, C.banana, C.green, C.red][r], AB.x + (i < n ? 2.9 - (n - 1 - i) * 0.5 : -2.9 + i * 0.5 - (i >= n ? 0 : 0)) - (i >= n ? 0 : 0), 2.6 - r * 0.6, AB.z, { sy: 0.8, seg: 8 }); }
      foot(AB.x, AB.z, 7.4, 1.2); k.terrain.wall(AB.x - 3.7, AB.x + 3.7, AB.z - 0.4, AB.z + 0.4, 3.4);
    }
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.26, low ? 10 : 12, low ? 6 : 8), toon('#ffffff'), 10);
    const beadX = new Float32Array(10), beadM = new THREE.Object3D();
    for (let i = 0; i < 10; i++) { beads.setColorAt(i, new THREE.Color(i < 5 ? C.red : '#ffffff')); beadX[i] = -2.9 + i * 0.5; }
    beads.frustumCulled = false; beads.castShadow = !low; scene.add(beads);
    let abCount = 0;
    const abPin = label('0', AB.x, 4.4, AB.z, 'pin-score', () => abCount > 0);
    const abMarker = anchor(AB.x, 0, AB.z);
    k.touchable(abMarker, { at: new THREE.Vector3(AB.x, 1.2, AB.z + 0.4), capY: 2.9, radius: 3.2, label: 'Count on the abacus', onUse: () => {
      abCount = (abCount + 1) % 11;
      if (abCount) ctx.sfx.play('count', { i: abCount }); else { ctx.sfx.play('place'); ctx.sfx.play('whooshDown', { dur: 0.25 }); }   // counting climbs a scale
      abPin.el.textContent = String(abCount); ctx.caption(abCount ? `[clack] ${abCount}` : '[clack-clack-clack: back to zero]', 900);
      if (abCount === 10) ctx.toast('Ten! One whole row. That is how an abacus counts.');
    } });

    // ---------------- trees, lamps, a few loose toys ----------------
    for (const [x, z, s] of [[-55, -54, 1.0], [-56, -22, 0.9], [-56, 44, 1.0], [-50, 55, 0.85], [-34, 55, 0.95], [-20, 55, 0.8], [12, 55, 0.9], [40, 54, 1.0], [53, 44, 0.9], [53, 18, 1.0], [53, -10, 0.85], [53, -40, 1.0], [40, -53, 0.9], [26, -52, 1.0], [-8, -53, 0.9], [8, -54, 0.8], [-26, -55, 1.0], [-30, -38, 0.85], [22, 14, 0.9], [-15, -1, 0.8], [9, -7, 0.85], [-20, 26, 0.75], [-56, 34, 0.8]].filter((_, i) => i % 4 === 0)) tree(T, terrain, x, z, s);   // six trees (a quarter of the first set)
    // (Thinned, docs/design/13 §7: lamps, dough blobs, toy blocks, base-ten blocks, plaza flowers, cone slalom, ruler and pencil are gone.)


    // ---------------- instruments ("everything is a key": same touch points as before) ----------------
    const instruments = [
      { at: [12, 0, 23.3], label: 'Ring the rail (it plays a scale)', onUse: (c) => { [60, 62, 64, 65, 67, 69, 71, 72].forEach((n, i) => c.sfx.note(n, 0.15, 'square', 0.08, i * 0.08)); c.caption('[the rail rings up a scale]'); } },
      { at: [-36, 0, -14], label: 'Honk the score horn', onUse: (c) => { c.sfx.play('horn'); c.caption('[HONK!]'); } },
      { at: [41, 0.4, -20], label: 'Ding the boardwalk bell', solid: 0.4, onUse: (c) => { c.sfx.play('bell'); c.caption('[ding]'); } },
    ];
    for (const ins of instruments) {
      const obj = anchor(...ins.at);
      k.touchable(obj, { key: 'space', at: new THREE.Vector3(ins.at[0], ins.at[1] + 0.5, ins.at[2]), capY: 1.4, radius: 2.6, label: ins.label, onUse: () => ins.onUse(ctx) });
      if (ins.solid) { const [x, , z] = ins.at; k.terrain.wall(x - ins.solid, x + ins.solid, z - ins.solid, z + ins.solid, 1.2); }
    }
    k.sparks([[0, -0.6, 8], [4, 0.8, 30], [-40, 0.8, 30], [42, 1.4, 0], [42, 1.4, 30], [-15, 0.8, -30], [20, 0.8, -35], [-44, 0.8, -40], [0, 3.2, 8], [30, 0.8, 46]].map((p) => new THREE.Vector3(...p)));

    if (low) bakeTrayLow(T, scene, HALF, -BOWL.depth - 0.3); else T.finish(scene, { contact: true });   // LOW: per-cell bake, merged outlines, unseen faces dropped
    horizon(scene, { id: 'anglepark', box: [-HALF, HALF, -HALF, HALF], motif: 'solids', seed: 29, gaps: [8, 20, 32, 44].map((d) => [gx - fwd.x * d, gz - fwd.z * d]) });   // the horizon (docs/design/13 §12)

    // ---------------- per frame ----------------
    let gateCool = 3;
    k.onUpdate((dt, t, cam, player) => {
      gateCool = Math.max(0, gateCool - dt);
      const d = Math.hypot(player.pos.x - gx, player.pos.z - gz);
      if (d < 1.8 && gateCool === 0 && ctx.mode() === 'world') { gateCool = 3; ctx.travel('junction', cfg.id); }
      const still = ctx.save.settings().motion === 'reduced';
      // the skateboard rides back and forth across the bowl
      const u = Math.sin(t * (still ? 0.3 : 1.15)) * (BOWL.r - 1.2), bx = BOWL.x + u, bz = BOWL.z + Math.sin(t * 0.37) * 1.2;
      board.position.set(bx, bowlH(bx, bz), bz);
      board.rotation.z = Math.atan((bowlH(bx + 0.1, bz) - bowlH(bx - 0.1, bz)) / 0.2);
      // the seesaw dips toward you when you stand at an end
      const px = player.pos.x - SEE.x, pz = player.pos.z - SEE.z;
      seeNear = Math.abs(pz) < 4 && Math.abs(px) < 7;
      const want = Math.abs(pz) < 1.3 && Math.abs(px) > 1.2 && Math.abs(px) < SEE.half + 0.9 ? -Math.sign(px) * 0.22 : (still ? 0 : Math.sin(t * 0.7) * 0.05);
      seeTilt += (want - seeTilt) * Math.min(1, dt * (still ? 20 : 4)); seesaw.rotation.z = -seeTilt;
      if (Math.abs(want) > 0.2 && Math.sign(want) !== seeLast) { seeLast = Math.sign(want); ctx.sfx.play('seesaw', { up: seeLast < 0 }); }
      if (Math.abs(want) < 0.2) seeLast = 0;
      // the prize wheel slows down and reports its number
      if (wheelV > 0) {
        wheel.rotation.z += wheelV * dt; wheelV = Math.max(0, wheelV - dt * 3.2);
        if (wheelV === 0) {
          const ang = ((wheel.rotation.z - Math.PI / 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2), num = Math.floor(ang / (Math.PI / 4)) + 1;
          wheelPin.el.textContent = `${num}!`; ctx.sfx.play('good'); ctx.caption(`[the wheel stops on ${num}]`, 1400);
        }
      }
      // abacus beads slide to their places
      for (let i = 0; i < 10; i++) {
        const target = i >= 10 - abCount ? 2.9 - (9 - i) * 0.5 : -2.9 + i * 0.5;
        beadX[i] += (target - beadX[i]) * Math.min(1, dt * (still ? 30 : 10));
        beadM.position.set(AB.x + beadX[i], 2.6, AB.z); beadM.scale.set(1, 0.8, 1); beadM.updateMatrix(); beads.setMatrixAt(i, beadM.matrix);
      }
      beads.instanceMatrix.needsUpdate = true;
      // the scoreboard: lit bulbs twinkle, a flip when the score changes
      scorePhase += dt * 2.5;
      if (Math.floor(scorePhase) !== Math.floor(scorePhase - dt * 2.5) && scoreN > 0) redrawScore();
      if (scoreFlip > 0) { scoreFlip = Math.max(0, scoreFlip - dt * 2.2); scoreFace.rotation.x = still ? 0 : (1 - scoreFlip) * Math.PI * 2; if (scoreFlip === 0) scoreFace.rotation.x = 0; }
    });

    const spawnPos = new THREE.Vector3(gx, 0, gz).addScaledVector(fwd, 6);
    const entry = new THREE.CatmullRomCurve3([
      new THREE.Vector3(gx, 9, gz).addScaledVector(fwd, -14), new THREE.Vector3(gx, 3, gz).addScaledVector(fwd, -4),
      new THREE.Vector3(gx, 0.5, gz).addScaledVector(fwd, 2), spawnPos.clone().setY(0.05),
    ]);

    return k.finish({
      spawn: { pos: spawnPos, yaw: gyaw + Math.PI },
      spots: {
        gate: { pos: spawnPos, yaw: gyaw + Math.PI },
        ...Object.fromEntries(stations.map((s, i) => { const f = s.spotFacing ?? s.facing; return [`s${i + 1}`, { pos: s.pos.clone().addScaledVector(new THREE.Vector3(-Math.sin(f), 0, -Math.cos(f)), -4), yaw: f }]; })),
        bowl: { pos: new THREE.Vector3(0, 0, 22), yaw: 0 }, scoreboard: { pos: new THREE.Vector3(0, 0, -24), yaw: 0 },
      },
      entries: { default: entry, junction: entry },
      stationOrder: order,
      hint: () => {
        const next = order.find((id) => !ctx.save.isDone(id));
        if (!next) return 'Angle Park is all lit up! Go back to the Junction over the red bridge.';
        return ctx.quests.state(next) === 'missing' ? 'The next lesson here is still being built. Look for sparks and things to touch!' : `Follow the road to lime ring ${parseInt(next.slice(-2), 10)}.`;
      },
      goal: () => { const n = k.stations.find((s) => s.isNext); return n ? `Walk into lime ring ${parseInt(n.questId.slice(-2), 10)}` : undefined; },
      onRefresh: () => {
        placeGuide(); portalPins();
        const n = ctx.save.pathwayProgress('math').done;
        if (n !== scoreN) { if (scoreN >= 0) scoreFlip = 1; scoreN = n; redrawScore(); }
      },
      more: { order, guide, district: cfg },
      onEnter: () => {
        if (!ctx.save.hasSeen('intro:anglepark') && !ctx.testing) {
          ctx.save.markSeen('intro:anglepark');
          ctx.say(['Hey! I am Tally. I keep score around here.', 'The lights went out and my scoreboard went blank. Want to help me count it back up?'].map((text) => ({ who: 'tally', text })), { tally: guide.char });
        }
      },
    });
  },
};
