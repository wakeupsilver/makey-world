// SPARK WORKS (Science) — "Toy Set Island" (docs/design/08-OVERWORLD-RESTYLE.md §6): a green tray built like a
// giant circuit kit. The Power Station with four giant AA cells and a solar field, a walk-in Greenhouse dome with
// a sunflower that turns to watch you, the Weather Tower (cups spin), the Test Lab, a breadboard plaza in the
// middle, and four things to touch (battery bank, wind chimes, sprinkler, potato battery). Batteries and sunlight
// only: nothing here shows mains electricity as safe. Guide: Ohm. Side quest: Lab Steps.
// Show less, round two (docs/design/13 §9): the landmarks left are the lesson places — the Power Station and its AA
// cells (sci-01/04/05; a spark sits on a cell), the Test Lab (sci-02/03), the Weather Tower (sci-06/07), the
// Greenhouse (sci-08) — the solar field beside the station and the breadboard plaza (the crossroads). The Big LED,
// toy sun, garden beds and raincloud, wind turbines, horseshoe magnet, lying AA cell, multimeter, hamster wheel,
// solar car, the plaza's blinking LEDs, jumper wires and racing electrons, and the lab's beaker table are gone with
// their walls; place names show only when you walk up.
//
// Gameplay data is the night Spark Works', unchanged: gate, the ten loop stations (same curve, offsets and
// facings), spots, sparks, instruments, the side quest and every landmark wall but one: the greenhouse is now a
// dome you can walk into (its door faces you), so #warp=sparkworks,greenhouse lands inside it instead of inside
// a solid wall.
import * as THREE from 'three';
import { buildSubjectTray, pennant } from './toy-kit.js';
import { toon, archShape, roundShape } from '../engine/toybox.js';
import { CLIP, C, INK, SILVER, CYAN, WOOD } from '../engine/clip-palette.js';
import { Q } from '../engine/quality.js';

const GH = [-30, -24];   // the greenhouse center (warp spot 'greenhouse')
const BLUE = '#39c8ff';

export default {
  id: 'sparkworks', title: 'Spark Works', short: 'Spark Works',
  build(ctx) {
    const low = Q.tier === 'low';
    const blinks = [];
    let flower = null, cups = null, potLed = null;

    const world = buildSubjectTray(ctx, {
      id: 'sparkworks', pathway: 'sci', title: 'Spark Works', glyph: 'Ω', mood: 'sparkworks', seed: 23,
      gate: [0, 52, Math.PI],
      stations: [[12, 40], [28, 30], [36, 12], [26, -4], [10, -16], [-8, -24], [-26, -16], [-36, 2], [-28, 22], [-12, 38]],
      guide: { who: 'ohm', lines: (next) => (!next ? ['All ten tests passed. Twice. Spark Works is glowing.'] : ctx.quests.state(next) === 'missing' ? ['The next test is not ready.', 'Let us find out… later.'] : ['Hello. That is your next test.', 'Let us find out. Walk in.']) },
      intro: ['Hello. I am Ohm. I test everything twice.', 'The power station went dark. Let us find out why. Together.'],
      side: { who: 'kid', at: [18, -32], yaw: -0.4, bark: ['Every good test has steps in order.'],
        sideQuest: { id: 'sw-steps', title: 'Lab Steps', activity: 'echo', config: { keys: ['w', 'a', 's', 'd'], lengths: [3, 4, 4], colors: [C.lime, '#ff5fa2', CYAN, C.banana] },
          intro: ['I am setting up an experiment. The steps go in order.', 'Repeat my steps with W A S D from the back of your board!'], done: ['Same steps, same result. That is how scientists check!'] } },
      instruments: [
        { at: [-14, 0, 10], label: 'Tap the battery bank', solid: 1.2, capY: 2.4,
          build: (T, h, x, y, z) => { T.foot(x, z, 3.4, 1.4); for (let i = 0; i < 4; i++) { const bx = x - 1.2 + i * 0.8; T.lathe([[0.3, 0], [0.38, 0.1], [0.38, 1.46], [0.3, 1.6]], i % 2 ? INK : C.green, bx, 0, z, { smooth: false, pop: true }); T.lathe([[0.36, 1.0], [0.4, 1.06], [0.4, 1.4], [0.36, 1.46]], C.banana, bx, 0, z, { smooth: false }); T.lathe([[0.15, 1.6], [0.15, 1.74], [0.1, 1.8]], SILVER, bx, 0, z, { smooth: false }); } T.block(3.5, 0.16, 1.3, '#ffffff', x, 0, z, { r: 0.08, cast: false }); /* four turned cells on a white tray */ T.tube([[x - 1.2, 1.85, z], [x - 0.8, 2.15, z], [x - 0.4, 1.85, z]], 0.06, C.red); T.tube([[x + 0.4, 1.85, z], [x + 0.8, 2.15, z], [x + 1.2, 1.85, z]], 0.06, INK); },
          onUse: (c) => { [64, 67, 71, 74].forEach((n, i) => c.sfx.note(n, 0.25, 'square', 0.07, i * 0.09)); c.caption('[bzzt-bzzt: the batteries hum a chord]'); } },
        { at: [22, 0, 14], label: 'Ring the wind chimes', capY: 3.2,
          build: (T, h, x, y, z) => { T.lathe([[0.42, 0], [0.44, 0.1], [0.24, 0.22], [0.11, 0.4], [0.09, 3.2], [0.16, 3.3], [0.1, 3.46]], '#ffffff', x, 0, z, { smooth: false }); T.cyl(0.18, 0.18, 0.14, C.green, x, 0.42, z, { seg: 12 }); T.put(new THREE.CapsuleGeometry(0.11, 1.5, 3, 8).rotateZ(Math.PI / 2), toon(C.green), x, 3.38, z); T.ball(0.16, C.banana, x, 3.56, z); for (let i = 0; i < 5; i++) T.put(new THREE.CapsuleGeometry(0.075, 0.5 + i * 0.15, 3, 8), toon([SILVER, C.banana, SILVER, C.orange, SILVER][i]), x - 0.6 + i * 0.3, 3.2 - 0.3 - i * 0.075, z, { pop: true }); T.foot(x, z, 1.4, 0.8); },
          onUse: (c) => { [84, 88, 91, 86, 93].forEach((n, i) => c.sfx.note(n, 0.6, 'sine', 0.08, i * 0.13)); c.caption('[ting-a-ling: wind chimes]'); } },
        { at: [-30, 0, -34], label: 'Turn on the sprinkler', capY: 1.6,
          build: (T, h, x, y, z) => { T.lathe([[0.4, 0], [0.42, 0.1], [0.24, 0.2], [0.13, 0.36], [0.12, 0.9], [0.2, 1.0]], C.green, x, 0, z, { smooth: false, pop: true }); T.lathe([[0.2, 1.0], [0.34, 1.04], [0.34, 1.14], [0.12, 1.26]], C.banana, x, 0, z, { smooth: false }); T.put(new THREE.TorusGeometry(0.5, 0.07, 6, 14).rotateX(Math.PI / 2), toon(C.green), x + 0.6, 0.08, z + 0.3); },
          onUse: (c) => { c.sfx.noise(0.8, { filter: 3000, gain: 0.08 }); c.caption('[pssshh: the sprinkler sprays]'); c.fx.burst(new THREE.Vector3(-30, 1.2, -34), { n: 40, colors: ['#9ff', '#bff', '#fff'], speed: 4, size: 0.1, grav: -10 }); } },
        { at: [16, 0, 26], label: 'Squeeze the potato battery', capY: 1.8,
          build: (T, h, x, y, z) => {
            T.foot(x, z, 3, 1.6); T.block(3.0, 0.3, 1.4, '#ffffff', x, 0, z, { r: 0.14 });
            for (let i = 0; i < 3; i++) { const px = x - 1 + i * 1.0; T.ball(0.42, '#c8935a', px, 0.68, z, { sy: 0.8, pop: true }); T.block(0.1, 0.5, 0.22, C.orange, px - 0.15, 0.75, z, { r: 0.04 }); T.block(0.1, 0.5, 0.22, SILVER, px + 0.15, 0.75, z, { r: 0.04 }); }
            T.tube([[x - 0.85, 1.0, z], [x - 0.5, 1.4, z], [x - 0.15, 1.0, z]], 0.05, C.red); T.tube([[x + 0.15, 1.0, z], [x + 0.5, 1.4, z], [x + 0.85, 1.0, z]], 0.05, C.red);
            T.tube([[x + 1.15, 1.0, z], [x + 1.6, 1.5, z + 0.2], [x + 1.75, 1.2, z + 0.5]], 0.05, INK);
            potLed = h.anim(x + 1.75, 0.3, z + 0.5, (S) => { S.cyl(0.03, 0.03, 0.9, SILVER, -0.08, 0, 0, { seg: 4 }); S.cyl(0.03, 0.03, 0.9, SILVER, 0.08, 0, 0, { seg: 4 }); });
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), toon(C.red).clone()); bulb.position.set(x + 1.75, 1.3, z + 0.5); h.k.scene.add(bulb); blinks.push({ m: bulb, on: C.red, off: CLIP.red.deep, rate: 0, pot: true });
            h.wall(x - 1.5, x + 1.5, z - 0.7, z + 0.7, 1);
          },
          onUse: (c) => { const b = blinks.find((q) => q.pot); if (b) b.flash = 1.6; c.sfx.note(76, 0.2, 'square', 0.06); c.sfx.note(88, 0.4, 'sine', 0.08, 0.1); c.caption('[a tiny glow: three potatoes make enough to light the LED]', 2600); } },
      ],
      sparks: [[0, 0.8, 0], [40, 0.8, 40], [-40, 0.8, 40], [-44, 0.8, -44], [44, 0.8, -30], [-18, 0.8, -40], [0, 0.8, 24], [30, 0.8, -20], [-20, 0.8, 30], [14, 6.4, -40]],
      spots: { power: { pos: new THREE.Vector3(0, 0, -20), yaw: 0 }, greenhouse: { pos: new THREE.Vector3(GH[0], 0, GH[1]), yaw: 0 } },

      // ---------------------------------------------------------------- ground paint
      paint(P) {
        // the breadboard plaza: a white board, two power rails (red +, ink −), rows of holes
        P.rect(-8.5, 4.5, 21, 15, '#ffffff'); P.rect(-8.5, 19.2, 21, 0.3, CLIP.white.shade);
        for (const [z, c] of [[5.4, C.red], [6.2, INK], [17.8, C.red], [18.6, INK]]) P.rect(-7.6, z - 0.06, 19.2, 0.12, c);
        for (let x = -7; x <= 11; x += 0.9) for (const z of [5.8, 18.2]) P.disc(x, z, 0.13, CLIP.gray.base);
        for (let x = -7; x <= 11; x += 0.9) for (let z = 7.6; z <= 16.6; z += 0.9) if (Math.abs(z - 12.1) > 0.6) P.disc(x, z, 0.12, CLIP.gray.hi);
        P.rect(-7.6, 11.9, 19.2, 0.4, CLIP.white.shade);
        // a road into the plaza from the gate side and spurs to the landmarks
        P.road([[2, 36], [2, 26], [2, 19.6]], 3.0);
        P.road([[2, 4.5], [1, -6], [0, -20]], 3.0);
        P.road([[-8.5, 12], [-20, 12], [-33, 8]], 2.6);
        P.road([[12.5, 12], [22, 13], [35, 10]], 2.6);
        P.road([[-30, -19.5], [-30, -16], [-27, -14]], 2.4);
        P.road([[-38, 20.6], [-34, 18]], 2.4);
        P.pad(0, 44, 7.5);   // the arrival plaza is a Makey pad: the red clip from the Junction lands on it (docs/design/13 §10)
        // the greenhouse floor: dark soil, stepping stones from the door
        P.disc(GH[0], GH[1], 5.4, '#b9793f'); P.disc(GH[0], GH[1], 4.9, '#9a5f2e');
        for (let i = 0; i < 4; i++) P.disc(-31.5, -20.4 - i * 1.4, 0.55, '#ffffff');
        // the solar field's paving
        P.rect(24.5, -44, 16, 9.5, '#ffffff');
        // traces to the touchable things
        P.via(-14, 12.4, 0.3); P.via(22, 13.6, 0.3); P.via(16, 24.4, 0.3); P.via(-30, -32.2, 0.3);
      },

      // ---------------------------------------------------------------- the set
      set(T, h, k) {
        const { block, cyl, ball, cone, put, foot, tube } = T;
        const scene = k.scene, terrain = k.terrain;

        // ---- the Power Station (north): a green-roofed hall and four giant AA cells
        {
          const cx = 4, cz = -44;
          foot(cx, cz, 23, 9);
          // a toy hall (docs/design/13 §11): it leans in under a loaf roof, round-topped windows and door
          T.tblock(22, 7.0, 8, '#ffffff', cx, 0, cz - 1.2, { r: 0.6, top: 0.98, topZ: 0.93 });
          T.slab(roundShape(22.7, 1.5, 1.1, { top: true }), 8.7, C.green, cx, 6.82, cz - 1.2, { bevel: 0.2 });
          const frame = (w, h, d, c, x, y, z, sill = true) => { T.slab(archShape(w + 0.44, h + 0.22), d * 0.7, c, x, y - 0.22, z - 0.06, { cast: false }); if (sill) T.block(w + 0.8, 0.18, 0.4, c, x, y - 0.36, z + 0.02, { r: 0.08, cast: false }); };   // window and door trim (docs/design/13 §12)
          for (let i = 0; i < 5; i++) if (i !== 2) { frame(1.9, 1.9, 0.24, C.green, cx - 8 + i * 4, 3.3, cz + 2.62); T.slab(archShape(1.9, 1.9), 0.24, CYAN, cx - 8 + i * 4, 3.3, cz + 2.62, { cast: false }); }
          T.slab(archShape(3.7, 4.15), 0.3, C.green, cx, 0, cz + 2.6, { cast: false });   // the door's green surround
          T.slab(archShape(3.0, 3.8), 0.4, INK, cx, 0, cz + 2.68);
          pennant(T, cx + 9.4, 8.3, cz - 1.2, C.banana, { h: 1.8, s: 1.2 });
          put(new THREE.TorusGeometry(0.9, 0.18, 8, 20), toon(C.banana), cx, 5.9, cz + 2.9);            // the Ω-ish lightning badge
          block(0.5, 1.1, 0.2, C.banana, cx - 0.12, 5.6, cz + 3.0, { r: 0.04, rz: 0.4 });
          for (let i = 0; i < 4; i++) {   // AA cells standing in front, + up
            const bx = cx - 9 + i * 6, bz = cz + 5.0;
            foot(bx, bz, 2.6, 2.6);
            // a real AA cell, turned: a rounded foot, the wrapper, a label band with soft shoulders, the plated nub
            const sg = low ? 14 : 22;
            T.lathe([[1.05, 0], [1.22, 0.1], [1.27, 0.3], [1.27, 4.6]], i % 2 ? INK : C.green, bx, 0, bz, { seg: sg, smooth: false });
            T.lathe([[1.28, 4.6], [1.28, 6.5], [1.2, 6.82], [0.95, 7.0]], i % 2 ? C.banana : '#ffffff', bx, 0, bz, { seg: sg, smooth: false });
            T.lathe([[0.56, 6.98], [0.58, 7.42], [0.5, 7.58], [0.3, 7.62]], SILVER, bx, 0, bz, { seg: 12, smooth: false });
            block(0.9, 0.18, 0.12, '#ffffff', bx, 2.6, bz + 1.24, { r: 0 }); block(0.18, 0.9, 0.12, '#ffffff', bx, 2.24, bz + 1.24, { r: 0 });
          }
          tube([[cx - 9, 7.6, cz + 5], [cx - 6, 8.8, cz + 5.2], [cx - 3, 7.6, cz + 5]], 0.14, C.red);
          tube([[cx + 3, 7.6, cz + 5], [cx + 6, 8.8, cz + 5.2], [cx + 9, 7.6, cz + 5]], 0.14, C.red);
          terrain.wall(-8, 16, -49, -38, 12);
          h.placeSign('POWER STATION', cx, 9.6, cz + 3, 16);
          h.reserve(-9, 17, -50, -36.5);
        }
        // ---- the solar field (north-east): blue panels on posts
        for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {   // toy panels: a turned foot and post, a white tray with soft corners, a blue face cut in three cells, a banana pivot
          const px = 26 + i * 3.4, pz = -42 + r * 3, g = new THREE.Group(); g.position.set(px, 1.04, pz); g.rotation.x = -0.5; T.root.add(g);
          T.lathe([[0.34, 0], [0.35, 0.08], [0.2, 0.16], [0.1, 0.3], [0.09, 0.86], [0.15, 0.94]], '#ffffff', px, 0, pz, { smooth: false, seg: low ? 8 : 12 });
          ball(0.17, C.banana, px, 0.98, pz, { seg: 8 });
          block(3.0, 0.16, 1.8, '#ffffff', 0, -0.08, 0, { parent: g, r: 0.08 });
          if (low) block(2.76, 0.04, 1.56, BLUE, 0, 0.07, 0, { parent: g, r: 0, cast: false });
          else for (let c = 0; c < 3; c++) block(0.86, 0.05, 1.54, BLUE, -0.92 + c * 0.92, 0.065, 0, { parent: g, r: 0.03, cast: false });
        }
        foot(33, -39, 17, 9); h.reserve(24, 42, -45, -34);

        h.reserve(-16.5, -11.5, -36.5, -31.5);   // (the Big LED stood here: kept clear, so the trees stay put)

        // ---- the Greenhouse: a dome you can walk into (door toward you), plants and a sunflower inside
        {
          const [gx, gz] = GH, rx = 6, rz = 4.5;
          foot(gx, gz, 12.5, 9.5);
          // the low wall ring with a door gap (front, x −33 … −30)
          const N = 28;
          for (let i = 0; i < N; i++) {
            const a = (i / N) * Math.PI * 2, x = gx + Math.cos(a) * rx, z = gz + Math.sin(a) * rz;
            if (z > gz + 3 && x > -33.2 && x < -29.8) continue;   // the doorway
            T.tblock(1.5, 0.74, 0.66, '#ffffff', x, 0, z, { r: 0.22, top: 0.96, topZ: 0.8, ry: -a + Math.PI / 2, cast: false });   // a pillowy kerb
            terrain.wall(x - 0.55, x + 0.55, z - 0.55, z + 0.55, 3.4);
          }
          // the glass dome (one transparent shell) + white ribs
          const glass = new THREE.Mesh(new THREE.SphereGeometry(1, low ? 18 : 28, low ? 8 : 12, 0, Math.PI * 2, 0, Math.PI / 2), toon('#bff6ff', { opacity: 0.32, side: THREE.DoubleSide }));
          glass.scale.set(rx, 4.6, rz); glass.position.set(gx, 0.6, gz); glass.renderOrder = 2; scene.add(glass);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI, pts = [];
            for (let j = 0; j <= 10; j++) { const b = (j / 10) * Math.PI; pts.push([gx + Math.cos(b) * Math.cos(a) * rx, 0.6 + Math.sin(b) * 4.6, gz + Math.cos(b) * Math.sin(a) * rz]); }
            tube(pts, 0.08, '#ffffff', { seg: low ? 16 : 24 });
          }
          // a door frame + plants inside: pots, lollipop shrubs, a tomato vine
          // the door: two turned green posts and a round arch (a toy croquet hoop), a banana keystone ball
          for (const s of [-1, 1]) { T.lathe([[0.36, 0], [0.38, 0.12], [0.24, 0.26], [0.17, 0.5], [0.16, 2.3]], C.green, -31.5 + s * 1.7, 0, gz + rz - 0.1, { smooth: false }); cyl(0.24, 0.24, 0.16, '#ffffff', -31.5 + s * 1.7, 0.5, gz + rz - 0.1, { seg: 12 }); }
          put(new THREE.TorusGeometry(1.7, 0.16, low ? 6 : 8, low ? 12 : 20, Math.PI), toon(C.green), -31.5, 2.3, gz + rz - 0.1);
          ball(0.3, C.banana, -31.5, 4.0, gz + rz - 0.1);
          // a turned cap where the ribs meet, and a green band where the glass meets the kerb
          T.lathe([[0.9, 0], [0.86, 0.14], [0.5, 0.26], [0.22, 0.5], [0.2, 0.7]], '#ffffff', gx, 5.12, gz, { smooth: false }); ball(0.3, C.green, gx, 5.98, gz);
          for (const [px, pz, c, s] of [[-34.2, -24.5, C.red, 1], [-33.0, -26.6, C.orange, 0.8], [-30.0, -27.4, '#ff8fb0', 0.9], [-26.6, -26.0, C.banana, 0.8], [-25.4, -23.4, C.red, 0.7]]) {
            cyl(0.42, 0.32, 0.6, C.orange, px, 0, pz, { seg: 10 }); ball(0.55 * s, C.green, px, 1.0 * s + 0.4, pz); ball(0.16, c, px + 0.3, 1.2 * s + 0.4, pz + 0.3, { seg: 6 }); ball(0.14, c, px - 0.25, 1.0 * s + 0.5, pz + 0.35, { seg: 6 });
            terrain.wall(px - 0.45, px + 0.45, pz - 0.45, pz + 0.45, 1.6, { round: true });   // a round pot
          }
          // the sunflower: it turns to watch you
          cyl(0.1, 0.12, 3.0, C.green, -27.2, 0, -21.8, { seg: 6 }); put(new THREE.ConeGeometry(0.4, 1.0, 4).rotateZ(1.1), toon(C.green), -27.6, 1.2, -21.8);
          terrain.wall(-27.6, -26.8, -22.2, -21.4, 3, { round: true });
          flower = h.anim(-27.2, 3.2, -21.8, (S) => {
            S.cyl(0.62, 0.62, 0.2, '#7a4a1a', 0, -0.1, 0, { rx: Math.PI / 2, seg: 16 });
            for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; S.put(new THREE.SphereGeometry(0.3, 8, 6).scale(1, 0.55, 1.8).rotateX(Math.PI / 2).rotateZ(a + Math.PI / 2), toon(C.banana), Math.cos(a) * 0.85, Math.sin(a) * 0.85, -0.02); }
            S.ball(0.08, INK, -0.2, 0.12, 0.12, { seg: 6 }); S.ball(0.08, INK, 0.2, 0.12, 0.12, { seg: 6 });
            S.put(new THREE.TorusGeometry(0.18, 0.04, 4, 10, Math.PI).rotateZ(Math.PI), toon(INK), 0, -0.1, 0.12);
          });
          h.placeSign('GREENHOUSE', gx, 6.4, gz + 1.4);
          h.reserve(gx - rx - 1, gx + rx + 1, gz - rz - 1, gz + rz + 1.6);
        }
        h.reserve(-24, -13, -39, -30);   // (the garden beds and their raincloud were here)

        // ---- the Weather Tower (east): white lattice, spinning cups, a vane
        {
          const wx = 36, wz = -16;
          foot(wx, wz, 3, 3);
          // a turned mast (docs/design/13 §11): a wide foot, a slim shaft with three green collars, a crow's-nest deck
          const WR = (y) => 0.46 + 0.95 * Math.pow(1 - Math.min(1, y / 9), 2.2);
          T.lathe([[1.5, 0], [1.55, 0.22], [WR(0.5), 0.5], [WR(1.5), 1.5], [WR(3), 3], [WR(5), 5], [WR(8), 8], [0.46, 14.3]], '#ffffff', wx, 0, wz, { seg: low ? 8 : 14, smooth: false });
          for (const y of [3.2, 7, 10.8]) cyl(WR(y) + 0.1, WR(y) + 0.12, 0.6, C.green, wx, y, wz, { seg: 12, cast: false });
          T.lathe([[0.46, 14.2], [0.9, 14.7], [1.45, 14.95], [1.5, 15.3], [1.3, 15.4]], C.green, wx, 0, wz, { seg: low ? 8 : 14, smooth: false }); ball(0.4, C.banana, wx, 15.8, wz);
          cups = h.anim(wx, 16.3, wz, (S) => { for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; S.cyl(0.03, 0.03, 1.2, SILVER, Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6, { rz: Math.PI / 2, ry: a, seg: 4 }); S.ball(0.26, [C.red, '#ffffff', C.banana][i], Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2); } S.cyl(0.08, 0.08, 0.5, SILVER, 0, -0.25, 0, { seg: 5 }); });
          terrain.wall(34.5, 37.5, -17.5, -14.5, 18, { round: true });   // the turned mast's round foot
          h.placeSign('WEATHER TOWER', wx, 3.6, wz + 1.6);
          h.reserve(33, 39, -19, -12.5);
        }

        // ---- the Test Lab (west): a white lab, beakers on a table that bubble
        {
          const cx = -40, cz = 26;
          foot(cx, cz, 9.4, 10.4);
          T.tblock(9.0, 4.2, 10.0, '#ffffff', cx, 0, cz, { r: 0.5, top: 0.96 });
          T.slab(roundShape(9.7, 1.0, 0.7, { top: true }), 10.7, C.green, cx, 4.06, cz, { bevel: 0.18 });
          cyl(1.4, 1.4, 1.6, '#ffffff', cx - 1.5, 4.7, cz - 1.5, { seg: 14 }); put(new THREE.SphereGeometry(1.4, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(CYAN), cx - 1.5, 6.3, cz - 1.5);   // an observatory bump
          block(2.0, 3.0, 0.3, INK, cx + 4.55, 0, cz + 2.5, { r: 0.2, ry: Math.PI / 2 });
          for (const wz2 of [-2.5, 0]) block(0.2, 1.4, 1.8, CYAN, cx + 4.55, 1.6, cz + wz2, { r: 0.1, cast: false });
          const frame = (w, h, d, c, x, y, z, sill = true) => { T.slab(archShape(w + 0.44, h + 0.22), d * 0.7, c, x, y - 0.22, z - 0.06, { cast: false }); if (sill) T.block(w + 0.8, 0.18, 0.4, c, x, y - 0.36, z + 0.02, { r: 0.08, cast: false }); };   // window and door trim (docs/design/13 §12)
          for (let i = 0; i < 3; i++) { frame(1.6, 1.6, 0.24, C.green, cx - 2.6 + i * 2.6, 1.5, cz + 4.88); T.slab(archShape(1.6, 1.6), 0.24, CYAN, cx - 2.6 + i * 2.6, 1.5, cz + 4.88, { cast: false }); }
          terrain.wall(-44.5, -35.5, 21, 31, 4.5);
          h.placeSign('TEST LAB', cx, 5.6, cz + 5.2);
          h.reserve(-46, -34, 19.5, 33);
          h.reserve(-43, -37, 32.1, 35.1);   // (the beaker table stood here)
        }

        // ---- the breadboard plaza (center): the crossroads. One big resistor lies across it (the seven blinking LEDs, the
        //  jumper wires and the racing electrons are gone: show less, docs/design/13 §9)
        {
          // the resistor: a beige body with color bands lying across two holes
          const g = new THREE.Group(); g.position.set(3.0, 0.65, 15.4); T.root.add(g); foot(3, 15.4, 5, 1.4);
          put(new THREE.CapsuleGeometry(0.55, 2.2, 4, low ? 10 : 14).rotateZ(Math.PI / 2), toon('#f3d2a2'), 0, 0, 0, { parent: g, pop: true });
          [C.orange, INK, C.red, C.banana].forEach((c, i) => put(new THREE.CylinderGeometry(0.57, 0.57, 0.22, 14).rotateZ(Math.PI / 2), toon(c), -0.9 + i * 0.55, 0, 0, { parent: g }));
          for (const s of [-1, 1]) tube([[3 + s * 1.6, 0.65, 15.4], [3 + s * 2.3, 0.65, 15.4], [3 + s * 2.5, 0.0, 15.4]], 0.06, SILVER);
          terrain.wall(0.4, 5.6, 14.8, 16, 1.2);
          h.reserve(-11, 15, 2.5, 22);
        }

        // (gone, docs/design/13 §9: the hamster wheel, four wind turbines, the horseshoe magnet, the lying AA cell, the
        //  multimeter and the solar car with its speedway. Their areas stay reserved, so the trees stand where they stood.)
        for (const r of [[-14.5, -8, 24, 28], [47.5, 52.5, 33.5, 38.5], [-54.5, -49.5, -46.5, -41.5], [49.5, 54.5, -48.5, -43.5], [-52.5, -47.5, 1.5, 6.5], [38.5, 45.5, 42, 47.4], [22.5, 29.5, -28.5, -23.5], [-49.5, -30.5, 41, 53]]) h.reserve(...r);

        // ---- lamps
        // (the twelve lamp posts are gone: docs/design/13 §7)
      },

      // ---------------------------------------------------------------- trees, bushes, flowers, little LEDs
      scatter(h) {
        const r = h.rng;
        let n = 0;
        // no lime lawns (lime is for lesson rings; docs/design/13 §9). The draws stay, so the trees keep their places.
        for (let i = 0, m = 0; i < 600 && m < 5; i++) {
          const w = 6 + r() * 6, d = 4.5 + r() * 3.5, x = -54 + r() * 108, z = -56 + r() * (54 - (-56));
          if (!h.free(x, z, Math.max(w, d) / 2 - 1.2)) continue;
          m++;
        }
        for (let i = 0; i < 1000 && n < 20; i++) {   // every other one of the twenty tree spots: ten trees
          const x = -57 + r() * 114, z = -57 + r() * 113, s = 0.8 + r() * 0.45;
          if (!h.free(x, z, 1.6 * s)) continue;
          const hi = r() < 0.5 ? C.lime : CLIP.green.hi;
          if (n % 2 === 0) h.tree(x, z, s, C.green, hi);
          h.reserve(x - 1.2 * s, x + 1.2 * s, z - 1.2 * s, z + 1.2 * s);
          n++;
        }
        // (no flower clumps: show less)
      },
    });

    // ---------------------------------------------------------------- the little animations
    {
      const k = world.kit, calm = () => ctx.save.settings().motion === 'reduced';
      k.onUpdate((dt, t, cam, player) => {
        const still = calm();
        if (cups && !still) cups.rotation.y = t * 3;
        for (const b of blinks) {
          let on;
          if (b.pot) { b.flash = Math.max(0, (b.flash || 0) - dt); on = b.flash > 0 || still; }
          else on = still || Math.sin(t * b.rate * 3 + b.phase) > -0.3;
          if (b.set) { if (b.was !== on) { b.was = on; b.set(on ? b.on : b.off); } } else b.m.material.color.set(on ? b.on : b.off);
        }
        if (flower && player) { const want = Math.atan2(player.pos.x - flower.position.x, player.pos.z - flower.position.z); flower.rotation.y += (Math.max(-1.2, Math.min(1.2, want)) - flower.rotation.y) * Math.min(1, dt * 2); }
      });
    }
    return world;
  },
};
