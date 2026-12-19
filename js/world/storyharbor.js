// STORY HARBOR (English) — "Toy Set Island" (docs/design/08-OVERWORLD-RESTYLE.md §6): a banana-yellow tray with
// a toy-blue plastic harbor along its top edge. The red-and-white Lighthouse Library on the west pier, Quill's
// radio boat (QUILL FM, rings pulsing up the mast) on the east pier, the Print Shop (a giant pencil on the roof,
// pages popping out of the press), the Little Theater (blinking marquee), a Letter Fountain in the middle of
// town, a beach, and in the water a rubber duck doing laps and the Great Loop crossing as a floating cable on buoys.
// Guide: Quill. Side quest: the keeper's Morse lamp.
// Show less, round two (docs/design/13 §9): every landmark left is a lesson place (lighthouse: ela-02/06 and the
// Morse lamp; radio boat: ela-01/04; print shop: ela-03/07; little theater: ela-05; the east-pier crates: ela-08's
// dock market) or the town's crossroads (the fountain). The giant book, alphabet blocks, Story Street houses,
// campfire, toy train, beach toys, paper boats, fish, sea serpent and island are gone with their walls; place
// names show only when you walk up.
//
// Gameplay data is the night harbor's, unchanged: gate, the ten loop stations (same curve, same offsets and
// facings), spots, sparks, the water / dock terrain, every landmark wall, Plot Mountain (ela-02) behind its pad
// and Two Sides of the Story (ela-04) on the radio boat. Two fixes: a jetty at x 18…23 so #warp=…,boat lands on
// planks (it used to drop you into the water), and the buoy bell floats where you can reach it from the beach.
import * as THREE from 'three';
import { buildSubjectTray, vcGeometry, pennant } from './toy-kit.js';
import { toon, canvasTex, archShape, roundShape } from '../engine/toybox.js';
import { CLIP, C, INK, SILVER, CYAN, WOOD } from '../engine/clip-palette.js';
import { Q } from '../engine/quality.js';
import { buildPlotHill } from './activities/harbor.js';

const SHORE = -14;   // water is north of this line (z < SHORE), except on docks
const DOCKS = [[-36, -30, -46, SHORE + 1], [-36, -14, -46, -39], [4, 12, -34, SHORE + 1], [10, 30, -34, -30], [36, 40, -26, SHORE + 1],
  [18, 23, -30, SHORE + 1]];   // the boat jetty (new: the 'boat' spot stands on it). The west pier is 7 m deep (was 6) so the keycap fits round the lighthouse onto it
const onDock = (x, z) => DOCKS.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
const WATER = '#2aa7f0', WATER_HI = '#8fe3ff';
const LH = [-33, -44];        // the lighthouse (its lamp is Wren's telescope in ela-04: keep it at y ≈ 17)
const BOAT = [22, -38];       // the radio boat (ela-04's set is anchored here: deck top at y ≈ 1.05)

/** Ripples on toy-blue plastic (tiles; its offset drifts). */
function waterTexture() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = WATER; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = WATER_HI; g.lineWidth = 7; g.lineCap = 'round';
    for (const [x, y] of [[30, 40], [150, 30], [90, 110], [210, 120], [40, 190], [160, 210], [230, 240]]) { g.beginPath(); g.arc(x, y, 18, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
    g.fillStyle = '#ffffff'; for (const [x, y] of [[100, 60], [200, 180], [20, 130]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  }, { repeat: [24, 9] });
}

export default {
  id: 'storyharbor', title: 'Story Harbor', short: 'Harbor',
  build(ctx) {
    const low = Q.tier === 'low';
    let boatGrp = null, beam = null, duck = null, rings = [], sheet = null, bulbs = [], buoyBob = null;

    const world = buildSubjectTray(ctx, {
      id: 'storyharbor', pathway: 'ela', title: 'Story Harbor', glyph: '¶', mood: 'storyharbor', seed: 11,
      gate: [0, 52, Math.PI],
      stations: [[-14, 40], [-30, 30], [-40, 12], [-30, -4], [-33, -36], [-14, -8], [8, -24], [20, 0], [36, -6], [30, 28]],
      land: [-60, 60, SHORE, 60],
      isLand: (x, z, r) => z - r > SHORE + 2 || onDock(x, z),
      guide: { who: 'quill', lines: (next) => (!next ? ['Every word is back on the air. Story Harbor is lit!'] : ctx.quests.state(next) === 'missing' ? ['My next show is still being written…', 'Want to hear a secret? Words are keys too.'] : ['…', 'Oh! You are here. That ring is the next story. Go on in.']) },
      intro: ['…', 'Oh! Hi. I am Quill. I run the radio boat.', 'The harbor went quiet when the loop broke. Help me get the words back on the air?'],
      side: { who: 'kid', at: [-22, -43], yaw: 0.6, bark: ['The lamp talks in short and long blinks.'],
        sideQuest: { id: 'sh-morse', title: 'The Morse Lamp', activity: 'rhythm', config: { patterns: [['S', 'L'], ['L', 'S', 'S'], ['S', 'S', 'L', 'S']] },
          intro: ['I am the night keeper. My lamp sends messages in blinks.', 'Watch the blinks, then tap them back with SPACE. Short and long!'], done: ['Message received! Light carries information, just like words do.'] } },
      instruments: [
        { at: [-21, 0, -16.2], label: 'Ring the buoy bell', radius: 3.3, capY: 2.2,
          build: (T, h, x, y, z) => { buoyBob = h.anim(x, -0.3, z, (S) => { S.cyl(0.75, 0.9, 0.7, C.red, 0, 0, 0, { pop: true }); S.cyl(0.78, 0.78, 0.18, '#ffffff', 0, 0.55, 0); for (const s of [-1, 1]) S.block(0.12, 1.3, 0.12, SILVER, s * 0.4, 0.7, 0, { r: 0 }); S.block(1.0, 0.14, 0.14, SILVER, 0, 1.95, 0, { r: 0 }); S.cone(0.36, 0.5, C.banana, 0, 1.4, 0, { pop: true }); S.ball(0.1, INK, 0, 1.35, 0); }); },
          onUse: (c) => { c.sfx.play('buoyBell'); c.caption('[clang… the buoy bell rings]'); if (buoyBob) buoyBob.userData.ring = 1; } },
        { at: [16, 0, -16], label: 'Blow the foghorn', radius: 3.3, capY: 2.4,   // out in the water: reach it from the jetty or the quay
          build: (T, h, x, y, z) => { T.cyl(0.35, 0.4, 1.6, '#ffffff', x, -0.6, z); T.lathe([[0.4, 0.4], [0.46, 0.46], [0.46, 0.58], [0.3, 0.7], [0.16, 0.9], [0.14, 1.3]], C.red, x, 0, z, { smooth: false });
            const bell = [[0.12, 0], [0.14, 0.4], [0.24, 0.75], [0.44, 1.02], [0.7, 1.2], [0.78, 1.24], [0.7, 1.25], [0.36, 1.05], [0.12, 0.6]].map(([r, hh]) => new THREE.Vector2(r, hh));   // a turned horn with a flared lip
            T.put(new THREE.LatheGeometry(bell, 18).rotateX(Math.PI / 2).rotateY(-0.6), toon(C.banana), x + 0.32, 1.5, z - 0.46, { pop: true }); T.ball(0.3, C.red, x + 0.42, 1.5, z - 0.62); },
          onUse: (c) => { c.sfx.note(43, 1.4, 'sawtooth', 0.12); c.caption('[BWAAAMP — the foghorn]'); } },
        { at: [-6, 0, 18], label: 'Play the dock planks', solid: 1.2, capY: 1.6,
          build: (T, h, x, y, z) => { T.block(3.0, 0.55, 1.5, WOOD, x, 0, z, { r: 0.12 }); T.foot(x, z, 3, 1.5); for (let i = 0; i < 7; i++) T.block(0.34, 0.14, 1.25 - i * 0.08, [C.red, C.orange, C.banana, C.green, '#39c8ff', '#7a5cff', '#ff8fb0'][i], x - 1.05 + i * 0.35, 0.55, z, { r: 0.04, pop: true }); for (const s of [-1, 1]) T.ball(0.12, '#ffffff', x + s * 1.35, 0.95, z + 0.6, { seg: 8 }); },
          onUse: (c) => { [72, 74, 76, 79, 81, 84, 86].forEach((n, i) => c.sfx.note(n, 0.2, 'triangle', 0.14, i * 0.1)); c.caption('[plink-plonk xylophone]'); } },
        { at: [-3.5, 0, -12.2], label: 'Read the message in a bottle', capY: 1.4,
          build: (T, h, x, y, z) => { const g = new THREE.Group(); g.position.set(x, 0.3, z); g.rotation.set(0, 0.7, Math.PI / 2 - 0.15); T.root.add(g); T.cyl(0.24, 0.24, 0.8, '#7ff0c0', 0, -0.4, 0, { parent: g, pop: true }); T.cyl(0.1, 0.18, 0.3, '#7ff0c0', 0, 0.4, 0, { parent: g }); T.cyl(0.1, 0.1, 0.12, WOOD, 0, 0.7, 0, { parent: g }); T.block(0.3, 0.5, 0.06, '#fff8e8', 0, -0.25, 0, { parent: g, r: 0 }); },
          onUse: (c) => { const notes = ['“Once upon a time…” — every story starts with a key.', '“Help! I am stuck in a sentence!” — signed, a comma', '“Dear finder: words are switches. Say one out loud.”']; c.caption(`[a note in a bottle: ${notes[Math.floor(Math.random() * notes.length)]}]`, 4200); c.sfx.note(79, 0.3, 'triangle', 0.12); c.sfx.note(84, 0.4, 'triangle', 0.1, 0.12); } },
      ],
      sparks: [[-33, 0.8, -44], [-20, 0.8, -42], [8, 0.8, -32], [28, 0.8, -32], [38, 0.8, -24], [-44, 0.8, 30], [44, 0.8, 40], [0, 0.8, -4], [-10, 0.8, 30], [24, 0.8, 18]],
      spots: { lighthouse: { pos: new THREE.Vector3(-33, 0, -24), yaw: 0 }, boat: { pos: new THREE.Vector3(20, 0, -26), yaw: 0 } },
      base: (x, z) => (z < SHORE && !onDock(x, z) ? { h: -3, kind: 'water' } : { h: 0, kind: 'floor' }),
      extraBlock: (x, z) => z < SHORE && !onDock(x, z),

      // ---------------------------------------------------------------- ground paint
      paint(P) {
        // sand along the shore, wave lace at its edge
        P.rect(-60, SHORE, 120, 3.4, '#ffe58a');
        for (let x = -59; x < 60; x += 2.2) P.disc(x, SHORE + 3.4, 1.1, '#ffe58a');
        for (let i = 0; i < 90; i++) P.disc(-59 + ((i * 37) % 118), SHORE + 0.6 + ((i * 13) % 26) / 10, 0.07, '#e0a400');
        // side roads: plaza → fountain → book → beach, a spur to the theater and the print shop
        P.road([[0, 40], [2, 30], [4, 20], [4, 8], [1, 0], [-3, -8], [-3.5, -11]], 3.0);
        P.road([[4, 14], [-6, 16], [-14, 24]], 2.6);
        P.road([[4, 14], [14, 16], [24, 18], [33, 19]], 2.6);
        P.road([[-34, 3], [-28, 2], [-16, 4], [-4, 10], [4, 14]], 2.6);
        P.road([[7, -10], [8, -6], [6, 0], [4, 8]], 2.6);
        P.road([[20.5, -13], [20.5, -6], [20, -1]], 2.6);
        P.pad(4, 14, 7.0, { fill: '#ffffff', ring: false });   // the fountain plaza: a bare plated pad (white, tin-silver rim)
        // (no painted glyph or words: docs/design/13 §9)
        P.pad(0, 44, 7.5);   // the arrival plaza is a Makey pad: the red clip from the Junction lands on it (docs/design/13 §10)
        // circuit traces from the road to things you can touch
        P.trace([[-6, 16.5], [-6, 17.2]], CLIP.gray.base, 0.2); P.via(-6, 16.2, 0.3);
        P.via(16, -13.2, 0.3); P.via(-21, -12.9, 0.3); P.via(-3.5, -11, 0.3);
      },

      // ---------------------------------------------------------------- the set
      set(T, h, k) {
        const { block, cyl, ball, cone, put, foot, tube } = T;
        const scene = k.scene, terrain = k.terrain;
        // ---- water: toy-blue plastic inlay with drifting ripples (its own mesh: the texture moves)
        const wtex = waterTexture();
        const water = new THREE.Mesh(new THREE.PlaneGeometry(120, 120 + SHORE).rotateX(-Math.PI / 2), toon('#ffffff', { map: wtex }));
        water.position.set(0, -0.32, (-60 + SHORE) / 2); water.receiveShadow = !low; scene.add(water);
        k.onUpdate((dt, t) => { if (!h.calm()) { wtex.offset.x = (t * 0.012) % 1; wtex.offset.y = Math.sin(t * 0.4) * 0.01; } });
        // the quay: a white curb with banana caps along the shore (gaps at the docks)
        const gaps = DOCKS.filter((d) => d[3] >= SHORE).map(([x0, x1]) => [x0 - 0.3, x1 + 0.3]).sort((a, b) => a[0] - b[0]);
        let x = -60;
        for (const [g0, g1] of [...gaps, [60, 60]]) { if (g0 - x > 0.6) block(g0 - x, 0.22, 0.6, '#ffffff', (x + g0) / 2, -0.02, SHORE + 0.15, { r: 0.1, cast: false }); x = Math.max(x, g1); }
        // ---- docks: plank boards on white posts
        DOCKS.forEach(([x0, x1, z0, z1], di) => {
          const w = x1 - x0, d = z1 - z0, alongZ = d > w;
          block(w, 0.3, d, WOOD, (x0 + x1) / 2, -0.3, (z0 + z1) / 2, { r: 0.08, cast: false });
          const n = Math.floor((alongZ ? d : w) / 1.25);
          for (let i = 0; i < n; i += 2) {
            if (alongZ) block(w - 0.2, 0.03, 1.1, '#d9a066', (x0 + x1) / 2, 0, z0 + 0.65 + i * 1.25, { r: 0, cast: false });
            else block(1.1, 0.03, d - 0.2, '#d9a066', x0 + 0.65 + i * 1.25, 0, (z0 + z1) / 2, { r: 0, cast: false });
          }
          // posts every ~4 m on both long edges (white with a red band)
          for (let s = 0; s <= (alongZ ? d : w); s += 4) for (const e of [0, 1]) {
            const px = alongZ ? (e ? x1 + 0.1 : x0 - 0.1) : x0 + s, pz = alongZ ? z0 + s : (e ? z1 + 0.1 : z0 - 0.1);
            if (pz > SHORE - 0.5) continue;
            cyl(0.22, 0.22, 1.4, '#ffffff', px, -0.9, pz, { seg: low ? 6 : 8, cast: false }); cyl(0.24, 0.24, 0.16, C.red, px, 0.25, pz, { seg: low ? 6 : 8, cast: false });   // a few pixels wide: 6 sides on LOW
          }
          h.reserve(x0, x1, z0, z1);
        });
        // bollards with rope and life rings along the piers
        for (const [bx, bz] of [[-30.3, -20], [-30.3, -28], [11.7, -18], [11.7, -26], [29.6, -30.4], [39.6, -18], [22.6, -24]]) { cyl(0.28, 0.34, 0.6, INK, bx, 0, bz, { seg: 10 }); ball(0.3, INK, bx, 0.6, bz, { seg: 8 }); }
        // crates on the east pier: ela-08's dock market
        for (let i = 0; i < 6; i++) block(0.85, 0.8, 0.85, [C.orange, C.banana, '#ffffff'][i % 3], 26 + (i % 3) * 0.95, i > 2 ? 0.8 : 0, -31.2, { r: 0.12 });
        foot(27, -31.2, 3, 1);

        // ---- the Lighthouse Library on the west pier (lamp room at y ≈ 17: Wren watches the boat from there)
        {
          const [lx, lz] = LH;
          foot(lx, lz, 6.4, 6.4);
          // a turned tower (docs/design/13 §11): a stepped foot, a shaft that flares out toward the ground, four red
          // bands that follow the same curve, a gallery that swells out under the lamp room, an onion roof
          const seg = low ? 14 : 24, RT = (y) => 2.15 + 1.05 * Math.pow(1 - Math.min(1, y / 15.8), 1.8);
          const prof = (y0, y1, grow = 0, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const y = y0 + (y1 - y0) * i / n; return [RT(y) + grow, y]; });
          T.lathe([[3.55, 0], [3.6, 0.22], [3.36, 0.5], [3.3, 0.66]], '#ffffff', lx, 0, lz, { seg, smooth: false });
          T.lathe(prof(0.5, 15.9, 0, low ? 6 : 10), '#ffffff', lx, 0, lz, { seg, smooth: false });
          for (let i = 0; i < 4; i++) T.lathe(prof(2.4 + i * 3.4, 4.0 + i * 3.4, 0.07, 3), C.red, lx, 0, lz, { seg, smooth: false, cast: false });
          T.lathe([[2.1, 15.5], [2.5, 15.75], [2.95, 15.95], [3.0, 16.2], [2.8, 16.28]], '#ffffff', lx, 0, lz, { seg, smooth: false });   // the gallery
          for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; cyl(0.06, 0.06, 0.8, INK, lx + Math.cos(a) * 2.55, 16.2, lz + Math.sin(a) * 2.55, { seg: 4, cast: false }); }
          put(new THREE.TorusGeometry(2.55, 0.07, 4, low ? 18 : 28).rotateX(Math.PI / 2), toon(INK), lx, 17.0, lz, { cast: false });
          cyl(1.6, 1.6, 2.2, CYAN, lx, 16.25, lz, { seg: low ? 12 : 18 });                              // the lamp room
          ball(0.85, C.banana, lx, 17.2, lz);
          T.lathe([[2.45, 18.4], [2.4, 18.56], [1.7, 18.95], [0.9, 19.6], [0.36, 20.3], [0.16, 20.7]], C.red, lx, 0, lz, { seg: low ? 12 : 18 }); ball(0.35, C.banana, lx, 20.8, lz);
          pennant(T, lx, 20.9, lz, C.banana, { h: 1.6 });
          T.slab(archShape(2.2, 3.1), 0.5, C.banana, lx, 0.55, lz + RT(1.6) - 0.2);                     // the door (faces you): a banana arch round an ink door
          T.slab(archShape(1.5, 2.6), 0.5, INK, lx, 0.6, lz + RT(1.6) - 0.1, { cast: false });
          for (let i = 0; i < 3; i++) { const wy = 5.6 + i * 3.4; put(new THREE.CylinderGeometry(0.52, 0.52, 0.3, low ? 10 : 16).rotateX(Math.PI / 2), toon(CYAN), lx, wy, lz + RT(wy) - 0.06, { cast: false }); }   // round windows
          k.terrain.wall(lx - 3.4, lx + 3.4, lz - 3.4, lz + 3.4, 20, { round: true });   // round like its foot: the dock corner by it stays wide enough for the keycap
          h.placeSign('LIGHTHOUSE', lx, 4.4, lz + 3.2);
          // the beam: two pale cones that sweep the harbor (its own mesh)
          beam = new THREE.Group(); beam.position.set(lx, 17.2, lz); scene.add(beam);
          const bm = toon('#fff3a0', { basic: true, opacity: 0.32, side: THREE.DoubleSide });
          for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(2.2, 15, 16, 1, true).rotateZ(s * Math.PI / 2).translate(s * 8.3, 0, 0), bm); c.renderOrder = 2; beam.add(c); }
        }

        // ---- Quill's radio boat (ela-04's set: hull x 17…27, deck top y 1.05, cabin x 19…23)
        {
          const [bx, bz] = BOAT;
          k.terrain.wall(17, 27, -40, -36, 3);
          boatGrp = h.anim(bx, 0, bz, (S) => {
            // a boat-shaped hull (docs/design/13 §11): one outline (round stern, pointed bow) pushed up three times —
            // the banana hull, the red gunwale, the white deck. Same length, beam and deck height as before.
            const hull = (len, wid, bow) => { const s = new THREE.Shape(), a = len / 2, b = wid / 2; s.moveTo(-a + 0.9, -b); s.lineTo(a - 1.4, -b); s.quadraticCurveTo(a + bow * 0.45, -b * 0.82, a + bow, 0); s.quadraticCurveTo(a + bow * 0.45, b * 0.82, a - 1.4, b); s.lineTo(-a + 0.9, b); s.quadraticCurveTo(-a, b, -a, b - 0.9); s.lineTo(-a, -b + 0.9); s.quadraticCurveTo(-a, -b, -a + 0.9, -b); return s; };
            const up = { rx: -Math.PI / 2 };
            S.slab(hull(10.2, 4.2, 2.3), 1.7, C.banana, 0, 0.2, 0, { ...up, bevel: 0.34 });
            S.slab(hull(10.5, 4.5, 2.45), 0.3, C.red, 0, 0.39, 0, { ...up, bevel: 0.12 });
            S.slab(hull(9.4, 3.5, 1.9), 0.1, '#ffffff', 0, 1.01, 0, { ...up, bevel: 0 });
            S.tblock(4.0, 2.25, 3.0, '#ffffff', -1, 1.05, 0, { r: 0.45, top: 0.88 });                  // the cabin
            S.slab(roundShape(4.5, 0.6, 0.34, { top: true }), 3.5, C.red, -1, 3.18, 0, { bevel: 0.12 });
            for (const wx of [-2.0, 0.0]) S.put(new THREE.CylinderGeometry(0.44, 0.44, 0.14, low ? 10 : 16).rotateX(Math.PI / 2), toon(CYAN), wx, 2.15, 1.4, { cast: false });   // portholes
            S.lathe([[0.2, 1.05], [0.12, 1.5], [0.08, 4], [0.07, 9.35]], SILVER, 2, 0, 0, { seg: 6, smooth: false });   // the radio mast
            S.ball(0.32, C.red, 2, 9.6, 0);
            { const f = new THREE.Shape(); f.moveTo(0, 0); f.lineTo(1.5, -0.38); f.lineTo(0, -0.76); f.closePath(); S.slab(f, 0.07, '#ffffff', 2.08, 7.3, 0, { bevel: 0, sway: 1.6, cast: false }); }   // a pennant: it drifts in the breeze
            for (const s of [-1, 1]) for (let i = 0; i < 4; i++) S.cyl(0.26, 0.26, 0.2, i % 2 ? C.red : '#ffffff', -3.6 + i * 2.4, 0.42, s * 2.25, { rx: Math.PI / 2, seg: 10 });   // fenders
            S.put(new THREE.TorusGeometry(0.42, 0.13, 6, 14), toon(C.red), -1, 2.1, -1.55);
          });
          // radio waves: three banana rings that climb the mast and grow (one mesh each)
          for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.07, 6, 24).rotateX(Math.PI / 2), toon(C.banana)); r.position.set(bx + 2, 8.6, bz); scene.add(r); rings.push(r); }
          h.placeSign('QUILL FM', bx, 5.6, bz + 2.4);
          h.reserve(16, 28, -41, -35);
        }

        // ---- the Print Shop (west): a giant pencil on the roof, a press that pops pages out
        {
          const cx = -40, cz = 2;
          foot(cx, cz, 10, 8);
          T.tblock(9.6, 5.0, 7.6, '#ffffff', cx, 0, cz, { r: 0.5, top: 0.96, topZ: 0.94 });      // a toy shop: it leans in, under a loaf roof
          T.slab(roundShape(10.3, 1.2, 0.8, { top: true }), 8.3, C.banana, cx, 4.86, cz, { bevel: 0.18 });
          T.slab(archShape(2.9, 3.5), 0.3, C.banana, cx - 2.6, 0, cz + 3.6, { cast: false });   // a banana surround (docs/design/13 §12)
          T.slab(archShape(2.3, 3.2), 0.4, INK, cx - 2.6, 0, cz + 3.66);                           // the door
          T.slab(roundShape(3.6, 1.8, 0.6), 0.24, CYAN, cx + 2.1, 1.7, cz + 3.66, { cast: false });   // the shop window
          // the pencil lying across the roof
          const g = new THREE.Group(); g.position.set(cx + 0.4, 6.62, cz - 0.6); g.rotation.y = 0.35; T.root.add(g);
          put(new THREE.CylinderGeometry(0.6, 0.6, 7.6, 6).rotateZ(Math.PI / 2), toon(C.banana), 0, 0, 0, { parent: g });
          put(new THREE.ConeGeometry(0.6, 1.5, 6).rotateZ(-Math.PI / 2), toon('#f3d2a2'), 4.55, 0, 0, { parent: g });
          put(new THREE.ConeGeometry(0.22, 0.55, 6).rotateZ(-Math.PI / 2), toon(INK), 5.1, 0, 0, { parent: g });
          put(new THREE.CylinderGeometry(0.61, 0.61, 0.5, 8).rotateZ(Math.PI / 2), toon(SILVER), -4.05, 0, 0, { parent: g });
          put(new THREE.CylinderGeometry(0.6, 0.6, 0.8, 8).rotateZ(Math.PI / 2), toon('#ff8fb0'), -4.7, 0, 0, { parent: g });
          // the press: a red machine at the corner, a white page pops out and flutters down (animated)
          block(2.0, 1.6, 1.6, C.red, cx + 5.8, 0, cz + 4.2, { r: 0.24 });
          cyl(0.45, 0.45, 2.2, SILVER, cx + 5.8, 1.6, cz + 4.2, { rz: Math.PI / 2, seg: 10 });
          sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.4), toon('#ffffff', { side: THREE.DoubleSide })); sheet.position.set(cx + 5.8, 1.7, cz + 5.0); scene.add(sheet);
          k.terrain.wall(-45, -35, -2, 6, 6);
          k.terrain.wall(cx + 4.7, cx + 6.9, cz + 3.4, cz + 5.0, 1.6);
          h.placeSign('PRINT SHOP', cx, 6.6, cz + 3.6);
          h.reserve(-46, -31, -3, 9);
          h.reserve(-47.5, -38.5, 8.6, 11);   // (where pages dried on a line: kept clear, so the trees stay put)
        }

        // ---- the Little Theater (east): curtains facing you, a marquee with blinking bulbs
        {
          const cx = 40, cz = 20;
          foot(cx, cz, 12, 9);
          T.tblock(11.6, 6.2, 8.6, C.red, cx, 0, cz, { r: 0.5, top: 0.97, topZ: 0.95 });
          T.slab(roundShape(12.3, 1.5, 1.2, { top: true }), 9.3, C.banana, cx, 6.02, cz, { bevel: 0.2 });   // a loaf roof
          T.slab(roundShape(8.8, 4.9, 1.4, { top: true }), 0.4, '#ffffff', cx, 0.1, cz + 4.3);               // the proscenium
          T.slab(roundShape(7.9, 4.4, 1.1, { top: true }), 0.4, INK, cx, 0.1, cz + 4.36, { cast: false });   // the dark stage
          for (const s of [-1, 1]) {   // curtains drawn back
            const c = new THREE.Shape(); c.moveTo(s * 0.1, 4.3); c.lineTo(s * 3.4, 4.3); c.quadraticCurveTo(s * 3.9, 4.2, s * 3.9, 3.6); c.lineTo(s * 3.9, 0); c.lineTo(s * 2.7, 0); c.quadraticCurveTo(s * 2.4, 2.7, s * 0.1, 4.3);
            T.slab(c, 0.3, '#b80c22', cx, 0.14, cz + 4.52, { bevel: 0.08, cast: false });
          }
          block(8.4, 0.9, 0.5, C.banana, cx, 4.8, cz + 4.5, { r: 0.3 });                        // the marquee
          for (let i = 0; i < 2; i++) {   // two sets of bulbs that take turns
            const pos = []; for (let j = 0; j < 11; j++) pos.push([cx - 4.0 + j * 0.8, 5.25, cz + 4.82]);
            const geos = pos.filter((_, j) => j % 2 === i).map(([x2, y2, z2]) => new THREE.SphereGeometry(0.16, 8, 6).translate(x2, y2, z2));
            const m = new THREE.Mesh(mergeAll(geos), toon(i ? '#ffffff' : C.orange, { basic: true })); scene.add(m); bulbs.push(m);
          }
          k.terrain.wall(34, 46, 15.5, 24.5, 7);
          h.placeSign('THEATER', cx, 7.4, cz + 4.6);
          h.reserve(33.5, 47, 15, 26);
        }

        // ---- the fountain (center): where the town's roads meet (the hopping letters are gone: show less)
        {
          const fx = 4, fz = 14;
          foot(fx, fz, 6.6, 6.6);
          T.lathe([[3.55, 0], [3.6, 0.2], [3.3, 0.44], [3.36, 0.66], [3.2, 0.78], [2.96, 0.74], [2.94, 0.56]], '#ffffff', fx, 0, fz, { seg: low ? 18 : 28, smooth: false });   // a turned basin
          put(new THREE.TorusGeometry(3.2, 0.28, 8, low ? 22 : 32).rotateX(Math.PI / 2), toon(C.banana), fx, 0.78, fz);
          cyl(2.9, 2.9, 0.06, WATER, fx, 0.66, fz, { seg: low ? 18 : 28, cast: false });
          T.lathe([[0.95, 0.66], [0.7, 0.9], [0.42, 1.4], [0.46, 1.9], [0.8, 2.2]], '#ffffff', fx, 0, fz, { seg: low ? 10 : 16 });   // the stem
          T.lathe([[0.5, 2.05], [1.2, 2.2], [1.6, 2.42], [1.66, 2.6], [1.5, 2.64]], C.banana, fx, 0, fz, { seg: low ? 12 : 18 });   // the bowl
          ball(0.55, '#39c8ff', fx, 2.9, fz);
          k.terrain.wall(fx - 3.2, fx + 3.2, fz - 3.2, fz + 3.2, 1.0, { round: true });   // a round basin
          h.reserve(fx - 7, fx + 7, fz - 7, fz + 7);
        }

        // (show less, docs/design/13 §9: the giant book, alphabet blocks, Story Street houses, beach toys, crab, paper
        //  boats, fish, sea serpent, island, campfire, toy train and quote benches are gone, with their walls. Their
        //  areas stay reserved, so the trees stand where they stood.)
        for (const r of [[-20, -8, 19.5, 28.5], [13.5, 20, 18.5, 24], [-4.1, 1.1, -6.5, -1.5], [7.1, 11.9, -5.7, -0.7], [11, 16, 2, 7], [-30, -22, 45, 53], [31.4, 52.6, 40.3, 52.7]]) h.reserve(...r);
        // the rubber duck doing laps (it squeaks when you are down at the water)
        duck = h.anim(-2, -0.32, -40, (S) => {
          S.ball(1.2, C.banana, 0, 0.6, 0, { sy: 0.7 }); S.ball(0.75, C.banana, 0.75, 1.5, 0); S.cone(0.3, 0.55, C.orange, 1.45, 1.38, 0, { rz: -Math.PI / 2, seg: 8 });
          for (const s of [-1, 1]) { S.ball(0.15, '#ffffff', 1.12, 1.72, s * 0.35, { seg: 8 }); S.ball(0.08, INK, 1.22, 1.74, s * 0.38, { seg: 6 }); }
          S.cone(0.5, 0.6, C.banana, -1.1, 0.75, 0, { rz: Math.PI / 2.6, seg: 8 });
        });
        // buoys under the loop cable where it crosses the water (the circuit floats over)
        for (let i = 0; i < h.roadPts.length; i += 3) {
          const p = h.roadPts[i]; if (p.z >= SHORE - 0.5 || onDock(p.x, p.z)) continue;
          cyl(0.5, 0.55, 0.42, i % 2 ? '#ffffff' : C.banana, p.x, -0.42, p.z, { seg: 10, cast: false });
        }
        // (the twelve lamp posts are gone: docs/design/13 §7)
      },

      // ---------------------------------------------------------------- station tweaks (as before)
      landmarks(k, c, T, h) {
        // Plot Mountain (ela-02): the foil hill with five landings stands behind its pad, away from the loop trace;
        // Keeper Wren waits at the lighthouse door at its top.
        // Two Sides of the Story (ela-04): the lesson plays on the radio boat; Quill waits on the east dock
        const tt = k.stations.find((s) => s.questId === 'ela-04');
        if (tt) { tt.anchor = new THREE.Vector3(BOAT[0], 0, BOAT[1]); tt.facing = 0; tt.guideSpot = [2, 0, 5.5]; tt.sceneShot = { pos: [5, 4.5, 11], look: [0, 1.6, 0] }; }
        const pm = k.stations.find((s) => s.questId === 'ela-02');
        if (pm) {
          const f = pm.facing, back = new THREE.Vector3(-Math.sin(f), 0, -Math.cos(f));
          const anchor = pm.pos.clone().addScaledVector(back, 7.5); anchor.y = 0;
          pm.plotHill = buildPlotHill(k, anchor, f);
          if (low) bakeVc(pm.plotHill.group);   // LOW: its ~12 still parts in one draw call (same colors, same shading)
          pm.anchor = anchor; pm.facing = f;
          pm.guideSpot = [-2.2, 0, 2.7];                                  // Quill stands left of the reading board
          // front on, the whole hill and its five landings in view; a wide lens for PLAY too (the hill's shots were
          // framed for one: through the 30° follow lens they were a wall of foil; QA3 P1-7)
          pm.sceneShot = { pos: [0, 6.8, 13.5], look: [0, 1.7, 0], fov: 46 }; pm.lessonFov = 60;
          // left of the door, on the foil (x = 1.0 floated 0.3 above the slope and the summit lantern's post ran
          // through the toy Wren's hand and face)
          const wrenAt = anchor.clone().add(new THREE.Vector3(-1.0, 2.89, -0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), f));
          k.npc({ who: 'wren', at: wrenAt, yaw: f, height: 2.35, bark: ['Mind the book drop, dear.', 'Every story has a shape. Ours is a hill.', 'A topic is a word. A theme is an idea you can keep.'] });
          const right = new THREE.Vector3(Math.cos(f), 0, -Math.sin(f));
          for (let t = -8.5; t <= 8.5; t += 1) { const p = anchor.clone().addScaledVector(right, t); h.reserve(p.x - 2, p.x + 2, p.z - 2, p.z + 2); }
          h.sign('PLOT MOUNTAIN', anchor.x, 6.4, anchor.z, 'pin-sub', h.near(anchor.x, anchor.z, 13));   // only when you walk up
        }
      },

      // ---------------------------------------------------------------- trees, bushes, flowers, pencils
      scatter(h) {
        const r = h.rng;
        let n = 0;
        // no lime lawns (lime is for lesson rings; docs/design/13 §9). The draws stay, so the trees keep their places.
        for (let i = 0, m = 0; i < 600 && m < 5; i++) {
          const w = 6 + r() * 6, d = 4.5 + r() * 3.5, x = -54 + r() * 108, z = SHORE + 6 + r() * (54 - (SHORE + 6));
          if (!h.free(x, z, Math.max(w, d) / 2 - 1.2)) continue;
          m++;
        }
        for (let i = 0; i < 900 && n < 20; i++) {   // every other one of the twenty tree spots: ten trees
          const x = -57 + r() * 114, z = SHORE + 4 + r() * (56 - SHORE - 4), s = 0.8 + r() * 0.45;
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
      let squeakAt = 0;
      k.onUpdate((dt, t, cam, player) => {
        const still = calm();
        // the rubber duck squeaks now and then when you are down at the water (never more than every 9 s)
        if (duck && player && ctx.mode() === 'world' && t > squeakAt && Math.hypot(player.pos.x - duck.position.x, player.pos.z - duck.position.z) < 16) { squeakAt = t + 9 + Math.random() * 6; ctx.sfx.play('duck'); }
        if (beam) beam.rotation.y = still ? 0.6 : t * 0.5;
        if (boatGrp) { const bob = still || ctx.mode() !== 'world' ? 0 : 1; boatGrp.position.y = Math.sin(t * 1.3) * 0.06 * bob; boatGrp.rotation.z = Math.sin(t * 0.9) * 0.015 * bob; }
        rings.forEach((r, i) => { const u = still ? i / 3 : ((t * 0.45 + i / 3) % 1); r.position.y = 8.2 + u * 2.4; r.scale.setScalar(0.5 + u * 1.6); r.visible = u < 0.92; });
        if (buoyBob) { buoyBob.userData.ring = Math.max(0, (buoyBob.userData.ring || 0) - dt * 1.2); const w = still ? 0 : 1; buoyBob.position.y = -0.3 + Math.sin(t * 1.6) * 0.08 * w; buoyBob.rotation.z = Math.sin(t * 1.1) * 0.06 * w + Math.sin(t * 22) * 0.12 * buoyBob.userData.ring; }
        if (duck) { const a = still ? 0.8 : t * 0.12; duck.position.set(-2 + Math.cos(a) * 11, -0.32 + Math.sin(t * 2) * 0.05, -38 + Math.sin(a) * 5.5); duck.rotation.y = -a - Math.PI / 2 + Math.PI; }
        if (sheet) { const u = still ? 0.3 : (t * 0.35) % 1; sheet.position.set(-34.2, 1.7 + Math.sin(u * Math.PI) * 0.8 - u * 1.2, 7.0 + u * 2.0); sheet.rotation.set(-1.2 + u * 0.9, 0, Math.sin(u * 9) * 0.2); sheet.visible = u < 0.95; }
        bulbs.forEach((b, i) => { b.visible = still ? true : (Math.floor(t * 2.5) % 2) === i; });
      });
    }
    return world;
  },
};

/**
 * LOW: bake the still, plain-colored toon meshes under `group` (not the group's own direct children that something
 * animates or swaps: only meshes nested one level down, the merged set) into ONE vertex-colored toon mesh — the same
 * recipe toySet uses for every prop, so it shades the same. Draw calls only.
 */
function bakeVc(group) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert(), parts = [], done = [];
  for (const holder of group.children) {
    if (holder.isMesh) continue;
    holder.traverse((m) => {
      const mt = m.material;
      if (!m.isMesh || m.isInstancedMesh || !mt || !mt.isMeshToonMaterial || mt.map || mt.transparent || mt.vertexColors || mt.side !== THREE.FrontSide) return;
      parts.push([m.geometry, mt.color, inv.clone().multiply(m.matrixWorld)]); done.push(m);
    });
  }
  if (parts.length < 2) return;
  for (const m of done) m.parent.remove(m);
  group.add(new THREE.Mesh(vcGeometry(parts), toon('#ffffff', { vc: true })));
}

function mergeAll(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return out;
}
