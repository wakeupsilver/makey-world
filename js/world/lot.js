// THE LOT — "Toy Set Island" (docs/design/08-OVERWORLD-RESTYLE.md, look B + ink on usable things). A red-rimmed
// toy tray floating in a candy sky: Memo's taco truck in the middle, the Spin City laundromat, the dryers and Bike
// Fix along the back, toy cars in clip colors down both sides, lollipop trees, a giant banana with a clip cable
// ("everything is a key"). The truck's order window is Truck Stop Training (start-01 … start-05 on lime pads);
// the washer in the back of the truck is start-06, the secret knock. Once it is learned the washer stays open:
// dive in and ride the slide down to the Junction.
// Side content: Rita the busker ("!" → repeat her pattern), and three dryers that play notes (low to high).
//
// Everything the lessons, tests and warps rely on is exactly where the night Lot had it: the same station ids
// and positions, spots, entries, spawn, sparks and EVERY terrain box / wall (this file only redraws the set
// around them). The truck is a dollhouse: its front is open above the counter and its roof lifts off while you
// are inside, so the washer and circle 6 stay visible from the follow camera.
import * as THREE from 'three';
import { makeWorld } from './kit.js';
import { sudsMaterial, vortexMaterial } from '../engine/shaders.js';
import { glow } from '../engine/materials.js';
import { Q } from '../engine/quality.js';
import { toySet, toon, canvasTex, matFinish, lift, outlineMesh, roundedBoxGeometry, boardEdge, boardMask, boardEarth, archShape, roundShape, scallopShape } from '../engine/toybox.js';
import { CLIP, C, INK, SILVER, CYAN, WOOD, DISTRICTS } from '../engine/clip-palette.js';
import { makeCharacter } from './characters.js';
import { horizon } from './horizon.js';

const D = DISTRICTS.lot;
// the tray top (walkable inside the old boundary walls: x ±22, z −11.7 … 30)
const X0 = -22.6, X1 = 22.6, Z0 = -22.4, Z1 = 30.6;
const CAR_COLORS = [C.red, C.banana, C.green, C.orange, '#ffffff', '#39c8ff', C.banana, C.red];

/** The board top: the calm pink mat, white parking stalls, plain white roads. */
function groundTexture() {
  const px = Q.tier === 'low' ? 13 : 21, w = X1 - X0, d = Z1 - Z0;
  return canvasTex(Math.round(w * px), Math.round(d * px), (g) => {
    g.scale(px, px); g.translate(-X0, -Z0);
    g.fillStyle = D.ground; g.fillRect(X0, Z0, w, d);
    boardMask(g, X0, Z0, w, d, D, { seed: 3, density: 1.7 });   // the solder mask: two quiet tones and copper traces (docs/design/13 §11)
    matFinish(g, X0, Z0, w, d);   // the calm mat (docs/design/13)
    boardEdge(g, X0, Z0, w, d, 1.0, 0.16);   // the board outline (silkscreen; docs/design/13 §10)
    boardEarth(g, X0 + 2.6, X1 - 2.6, Z1 - 1.05, px, { h: 1.2, step: 2.4 });   // the EARTH strip along the near edge
    // roads: white boards with a soft shade edge on the down-screen side (reads raised from the high camera)
    const roads = [[-22, 22, -9.3, -4.6],                          // the back road along the laundromat
      [-14.6, -12.2, -4.6, 29.6], [12.2, 14.6, -4.6, 29.6],       // parking aisles
      [-14.6, 14.6, 3.2, 6.6],                                    // the cross road in front of the truck
      [-2.3, 2.3, 6.6, 30.6]];                                    // the way in (runs off the front edge)
    lift(g, px); g.fillStyle = CLIP.white.shade; for (const [x0, x1, z0, z1] of roads) g.fillRect(x0, z0 + 0.14, x1 - x0, z1 - z0);   // + a soft drop shadow: boards lying ON the mat
    lift(g, px, false); g.fillStyle = '#ffffff'; for (const [x0, x1, z0, z1] of roads) g.fillRect(x0, z0, x1 - x0, z1 - z0);
    // parking stalls (white lines) and wheel-stop paint
    g.strokeStyle = '#ffffff'; g.lineWidth = 0.16;
    for (const s of [-1, 1]) for (let z = -8; z <= 28; z += 3) { g.beginPath(); g.moveTo(s * 14.8, z); g.lineTo(s * 21.2, z); g.stroke(); }
    // no painted road words (docs/design/13 §8): the next circle's own pin and the goal line say where to go
  });
}

/** Memo's menu, painted under the truck's roof (you read it when the lid tips open). */
function menuTexture() {
  return canvasTex(640, 256, (g) => {
    g.fillStyle = INK; g.fillRect(0, 0, 640, 256);
    g.strokeStyle = C.banana; g.lineWidth = 10; g.strokeRect(10, 10, 620, 236);
    g.textBaseline = 'middle'; g.fillStyle = C.banana; g.font = '400 46px Bungee'; g.textAlign = 'left'; g.fillText('MENU', 36, 58);
    g.fillStyle = C.lime; g.font = '400 24px Bungee'; g.textAlign = 'right'; g.fillText('TRUCK STOP TRAINING TODAY', 604, 58);
    g.fillStyle = '#ffffff'; g.font = '800 30px "JetBrains Mono"'; g.textAlign = 'left';
    [['tacos', '3'], ['elote', '2'], ['agua fresca', '1'], ['horchata', '1']].forEach(([a, b], i) => {
      const x = 40 + (i % 2) * 300, y = 130 + Math.floor(i / 2) * 62;
      g.fillText(a, x, y); g.textAlign = 'right'; g.fillText(b, x + 250, y); g.textAlign = 'left';
    });
  });
}

export default {
  id: 'lot', title: 'The Lot', short: 'Lot',
  build(ctx) {
    const k = makeWorld(ctx, {
      id: 'lot', title: 'The Lot', mood: 'lot',
      camera: { ahead: 5, bounds: [-5, 5, -4, 20] },   // the whole width of the tray and its rims in view
    });
    const { scene, terrain } = k;
    const T = toySet();
    const { block, cyl, ball, put, foot } = T;
    const low = Q.tier === 'low';
    const label = (text, x, y, z, cls = 'pin-sign', when = null) => { const a = new THREE.Object3D(); a.position.set(x, y, z); scene.add(a); return k.pin(a, text, cls, { text: true, when }); };

    // ---------------- the tray ----------------
    const W = X1 - X0, Dp = Z1 - Z0, CX = (X0 + X1) / 2, CZ = (Z0 + Z1) / 2;
    const top = put(new THREE.PlaneGeometry(W, Dp).rotateX(-Math.PI / 2), toon('#ffffff', { map: groundTexture() }), CX, 0, CZ, { cast: false });
    top.receiveShadow = true;
    put(roundedBoxGeometry(W + 1.6, 1.5, Dp + 1.6, 0.7, low ? 1 : 2), toon(CLIP.red.base), CX, -0.86, CZ, { cast: false });
    put(roundedBoxGeometry(W + 0.4, 1.3, Dp + 0.4, 0.5, low ? 1 : 2), toon(CLIP.red.shade), CX, -1.95, CZ, { cast: false });
    // the sidewalk in front of the shops (terrain: a 0.15 floor box)
    block(45.2, 0.15, 2.4, CLIP.white.shade, 0, 0, -10.5, { r: 0.05, cast: false });
    terrain.box(-23, 23, -11.7, -9.3, 0.15, { kind: 'floor' });
    terrain.wall(-24, -22, -12, 32); terrain.wall(22, 24, -12, 32); terrain.wall(-24, 24, 30, 32);

    // clouds under and around the tray (unlit white, part of the one merged mesh)
    const cloud = toon('#ffffff', { basic: true });
    for (const [x, y, z, s] of [[-27, -5, 4, 2.6], [-26, -6, -12, 2.0], [27, -5, 12, 2.8], [26, -6, -4, 2.0], [10, -7, 35, 2.4], [-10, -6, 35, 2.6], [0, -8, -26, 3.0], [-22, -7, 30, 2.0], [22, -7, 30, 2.2], [-30, -9, 22, 2.2], [30, -9, 26, 2.0]])
      for (const [dx, dy, dz, r] of [[0, 0, 0, 1], [1.1, -0.15, 0.2, 0.78], [-1.05, -0.2, 0.1, 0.72], [0.3, 0.2, -0.8, 0.7], [2.0, -0.35, 0, 0.5]]) put(new THREE.SphereGeometry(r * s, low ? 9 : 12, low ? 6 : 8), cloud, x + dx * s, y + dy * s, z + dz * s, { cast: false });

    // ---------------- the shops along the back (terrain: one wall, as before) ----------------
    terrain.wall(-23, 23, -17.7, -11.7, 7);
    const shop = (x0, x1, h, wall, roof, trim) => {
      const w = x1 - x0, cx = (x0 + x1) / 2; foot(cx, -14.6, w, 5.6);
      // a designed toy shop (docs/design/13 §11): a body that leans in a little on a plinth, a loaf roof (a round-topped
      // outline pushed front to back), a scalloped valance under its front edge, and a keycap for a roof sign
      block(w, 0.5, 5.7, CLIP.white.shade, cx, 0, -14.6, { r: 0.16 });
      T.tblock(w - 0.25, h, 5.5, wall, cx, 0, -14.6, { r: 0.5, top: 1 - 0.5 / w, topZ: 0.93 });
      T.slab(roundShape(w + 0.5, 1.25, 0.8, { top: true }), 6.3, roof, cx, h - 0.12, -14.6, { bevel: 0.18 });
      T.slab(scallopShape(w - 0.1, 0.72, Math.round(w / 1.25)), 0.22, roof === '#ffffff' ? C.red : '#ffffff', cx, h - 0.06, -11.5, { bevel: 0.06, cast: false });
      if (trim) { const kx = cx + w * 0.18; T.tblock(2.3, 1.05, 2.3, trim, kx, h + 1.0, -14.9, { r: 0.3, top: 0.74 }); T.tblock(1.5, 0.22, 1.5, '#ffffff', kx, h + 2.0, -14.9, { r: 0.1, top: 0.9 }); }   // a keycap
      return cx;
    };
    // SPIN CITY 24H LAUNDROMAT
    shop(-21.6, 2.6, 4.4, '#ffffff', C.green, C.banana);
    for (let i = 0; i < 9; i += 2) {   // five portholes (were eight)
      const px = -20.2 + i * 2.65; if (Math.abs(px - -8.0) < 1.2) continue;
      put(new THREE.CylinderGeometry(0.62, 0.62, 0.14, low ? 14 : 20).rotateX(Math.PI / 2), toon(SILVER), px, 1.7, -11.74, { cast: false });
      put(new THREE.CylinderGeometry(0.44, 0.44, 0.16, low ? 14 : 20).rotateX(Math.PI / 2), toon(CYAN), px, 1.7, -11.7, { cast: false });
    }
    T.slab(archShape(1.5, 2.6), 0.24, C.red, -8.0, 0.15, -11.74, { cast: false });   // a round-topped door
    // (no SPIN CITY / 24H LAUNDROMAT signs, no alley hedge: docs/design/13 §8 — the shops are a backdrop, not a goal)
    // the dryer den (the three dryers stand outside it)
    const dd = shop(4.6, 9.6, 3.4, '#ffffff', C.red, null);
    T.slab(roundShape(3.9, 1.15, 0.5), 0.2, CYAN, dd, 1.35, -11.76, { cast: false });
    // BIKE FIX
    shop(9.6, 21.6, 5.2, C.orange, '#ffffff', C.red);
    for (const wx of [12.6, 18.6]) { T.slab(archShape(2.14, 1.72), 0.14, '#ffffff', wx, 1.98, -11.82, { cast: false }); T.block(2.5, 0.18, 0.4, '#ffffff', wx, 1.84, -11.74, { r: 0.08, cast: false }); T.slab(archShape(1.7, 1.5), 0.2, CYAN, wx, 2.2, -11.76, { cast: false }); }   // white frames and sills (docs/design/13 §12)
    T.slab(archShape(2.1, 2.85), 0.18, '#ffffff', 15.6, 0.15, -11.8, { cast: false }); T.slab(archShape(1.6, 2.6), 0.24, INK, 15.6, 0.15, -11.74, { cast: false });
    // (no BIKE FIX sign, striped awning, toy bikes, corner hedges, water tank or billboard: docs/design/13 §8)

    // ---------------- parked toy cars (terrain: the same walls) ----------------
    // four cars, two a side and staggered (were twelve, and twenty-four before that): the sides read as a parking lot,
    // not as a wall of toys (docs/design/13 §8). Each takes its own wall with it.
    let ci = 0;
    for (const [side, z] of [[-1, -0.5], [1, 5.5], [-1, 17.5], [1, 23.5]]) {
      {
        const c = CAR_COLORS[ci++ % CAR_COLORS.length], x = side * 17.2;
        foot(x, z, 4.2, 1.9);
        T.tblock(4.0, 0.86, 1.86, c, x, 0.26, z, { r: 0.36, top: 0.93 });   // a chunky toy car: the body and the cabin both lean in
        T.tblock(2.3, 0.74, 1.62, c === '#ffffff' ? C.red : '#ffffff', x + side * 0.35, 1.0, z, { r: 0.3, top: 0.7, topZ: 0.86 });
        for (const e of [-1, 1]) block(0.2, 0.26, 1.5, SILVER, x + e * 2.0, 0.34, z, { r: 0.08, cast: false });   // bumpers
        block(0.12, 0.42, 1.3, CYAN, x - side * 0.68, 1.12, z, { r: 0, cast: false });
        for (const wx of [-1.3, 1.3]) for (const wz of [-0.82, 0.82]) put(new THREE.CylinderGeometry(0.36, 0.36, 0.3, low ? 10 : 14).rotateX(Math.PI / 2), toon(INK), x + wx, 0.36, z + wz, { cast: false });
        terrain.wall(side * 17.2 - 2.2, side * 17.2 + 2.2, z - 1.0, z + 1.0, 1.6);
      }
    }

    // ---------------- grass, trees, lamps, tables ----------------
    // lawns: rounded lime slabs (two per side, a white stepping-stone gap between)
    const slab = (x0, x1, z0, z1, h, color, cr) => {
      const sh = new THREE.Shape(), w = x1 - x0, d = z1 - z0;
      sh.moveTo(cr, 0); sh.lineTo(w - cr, 0); sh.quadraticCurveTo(w, 0, w, cr); sh.lineTo(w, d - cr); sh.quadraticCurveTo(w, d, w - cr, d); sh.lineTo(cr, d); sh.quadraticCurveTo(0, d, 0, d - cr); sh.lineTo(0, cr); sh.quadraticCurveTo(0, 0, cr, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 4 }).rotateX(Math.PI / 2).translate(x0, h, z0);
      put(g, toon(color), 0, 0, 0, { cast: false });
    };
    for (const s of [-1, 1]) {
      const a = s < 0 ? -11.4 : 3.6, b = s < 0 ? -3.6 : 11.4;
      slab(a, b, 8.4, 17.6, 0.1, C.lime, 1.2); slab(a, b, 18.8, 28.6, 0.1, C.lime, 1.2);
    }
    const tree = (x, z, s = 1) => {
      foot(x, z, 1.7 * s, 1.7 * s);
      cyl(0.2 * s, 0.26 * s, 1.3 * s, WOOD, x, 0, z, { seg: 8 });
      ball(1.05 * s, C.green, x, 2.0 * s, z, { sway: 1 }); ball(0.7 * s, C.lime, x + 0.55 * s, 2.75 * s, z + 0.25 * s, { sway: 1.5 }); ball(0.55 * s, C.lime, x - 0.6 * s, 2.5 * s, z + 0.3 * s, { sway: 1.5 });   // the crowns drift a little (MEDIUM+)
      terrain.wall(x - 0.4 * s, x + 0.4 * s, z - 0.4 * s, z + 0.4 * s, 2.5 * s, { round: true });   // round like its trunk and crown
    };
    tree(-9.6, 11.4, 1.05); tree(-10.0, 24.6, 1.0);   // one tree per lawn (were ten, with bushes, flowers, lamps and picnic tables)
    tree(10.0, 14.6, 1.0); tree(10.2, 26.2, 0.95);

    // the generator beside the truck (terrain: the same); a clip cable feeds the truck
    block(1.15, 0.85, 0.85, C.banana, 4.6, 0, -2.2, { r: 0.16 }); block(0.5, 0.12, 0.5, INK, 4.6, 0.85, -2.2, { r: 0.04 });
    terrain.wall(4.0, 5.2, -2.65, -1.75, 0.9);
    T.tube([[4.15, 0.55, -2.2], [3.95, 0.3, -1.6], [3.75, 0.95, -1.0], [3.62, 1.2, -0.85]], 0.07, C.red);
    put(new THREE.CylinderGeometry(0.16, 0.1, 0.5, 10).rotateZ(Math.PI / 2), toon(C.red), 4.3, 0.55, -2.2, { pop: true });

    // ---------------- maker props: the giant banana + clip cable (the pencil, blocks, battery and dough are gone) ----------------
    {
      const g = new THREE.Group(); g.position.set(-7.4, 0.48, 20.2); g.rotation.set(Math.PI / 2, 0, 0.5); T.root.add(g); foot(-7.4, 20.2, 2.8, 1.8);
      put(new THREE.TorusGeometry(1.35, 0.46, low ? 6 : 8, low ? 10 : 14, 1.9), toon(C.banana), 0, 0, 0, { parent: g, pop: true });
      ball(0.22, '#5a3a1a', 1.35, 0, 0, { parent: g }); ball(0.22, '#5a3a1a', 1.35 * Math.cos(1.9), 1.35 * Math.sin(1.9), 0, { parent: g });
      terrain.wall(-8.8, -6.0, 19.4, 21.0, 1.0);
      // its clip: a lime boot biting the stem, the cable snaking down the lawn and off the front edge
      put(new THREE.CylinderGeometry(0.3, 0.18, 1.1, 10).rotateZ(Math.PI / 2), toon(C.lime), -6.2, 0.6, 19.4, { ry: 0.6, pop: true });
      T.tube([[-5.6, 0.55, 19.0], [-4.6, 0.25, 19.8], [-3.6, 0.18, 22.0], [-4.4, 0.18, 24.2], [-3.3, 0.18, 26.4], [-3.9, 0.18, 29.2], [-3.6, 0.0, 30.8], [-3.7, -1.4, 31.4]], 0.13, C.lime);
    }
    // giant toy arrow keys on the right lawn: the controls, as a toy (↑ is up the screen)
    {
      const keyCap = (x, z, ang) => {
        block(1.45, 0.62, 1.45, '#ffffff', x, 0.1, z, { r: 0.28, pop: true }); foot(x, z, 1.5, 1.5);
        const g = new THREE.Group(); g.position.set(x, 0.74, z); g.rotation.y = ang; T.root.add(g);
        block(0.22, 0.06, 0.62, INK, 0, 0, 0.14, { parent: g, r: 0, cast: false });
        put(new THREE.ConeGeometry(0.36, 0.5, 3).rotateX(-Math.PI / 2).rotateZ(Math.PI), toon(INK), 0, 0.03, -0.32, { parent: g, cast: false, sy: 0.15 });
      };
      keyCap(7.2, 11.0, 0); keyCap(5.6, 12.65, Math.PI / 2); keyCap(7.2, 12.65, Math.PI); keyCap(8.8, 12.65, -Math.PI / 2);
      terrain.wall(6.4, 8.0, 10.2, 11.8, 0.7); terrain.wall(4.8, 9.6, 11.85, 13.45, 0.7);
    }

    // ---------------- THE TRUCK ----------------  body x −3.6…3.6, z −3.4…−0.6, floor 0.5, roof 3.3
    foot(0, -2.0, 9.0, 3.2);
    block(7.4, 0.42, 2.7, CLIP.gray.deep, 0, 0.1, -2.0, { r: 0.12 });                        // chassis
    block(7.2, 0.06, 2.75, CLIP.gray.hi, 0, 0.47, -2.0, { r: 0, cast: false });              // the floor you walk on
    for (const wx of [-2.4, 2.4]) for (const wz of [-0.45, -3.55]) {
      put(new THREE.TorusGeometry(0.36, 0.2, low ? 6 : 10, low ? 12 : 20), toon(INK), wx, 0.5, wz, { cast: false });                              // a fat toy tire
      put(new THREE.CylinderGeometry(0.24, 0.24, 0.42, 12).rotateX(Math.PI / 2), toon('#ffffff'), wx, 0.5, wz, { cast: false });                  // a white hub with a banana cap
      put(new THREE.SphereGeometry(0.1, 8, 6), toon(C.banana), wx, 0.5, wz + Math.sign(wz + 2) * 0.2, { cast: false });
    }
    block(7.2, 2.9, 0.2, C.red, 0, 0.5, -3.3, { r: 0.08 });                                    // back wall
    for (const sx of [-3.5, 3.5]) block(0.3, 0.22, 2.9, '#ffffff', sx, 3.18, -2.0, { r: 0.08, cast: false });   // white caps on the side walls, under the lid
    for (const sx of [-3.5, 3.5]) block(0.2, 2.9, 2.8, C.red, sx, 0.5, -2.0, { r: 0.08 });    // side walls
    block(4.85, 1.05, 0.18, C.red, -1.175, 0.5, -0.66, { r: 0.06 });                        // the counter wall under the window
    block(4.85, 0.16, 0.18, '#ffffff', -1.175, 1.5, -0.66, { r: 0 });                        // its white trim
    block(4.4, 0.1, 0.56, SILVER, -1.1, 1.52, -0.4, { r: 0.03 });                              // the order counter (activities sit here)
    // the door: a wide doorway at the front right (x 1.3 … 3.3, QA3 P1-4: it was a 1.4 m gap), white door posts,
    // a banana door step as wide as the doorway
    block(0.24, 2.9, 0.18, C.red, -3.48, 0.5, -0.66, { r: 0.06 }); block(0.2, 2.9, 0.18, C.red, 1.2, 0.5, -0.66, { r: 0.06 });
    block(0.3, 2.9, 0.18, C.red, 3.45, 0.5, -0.66, { r: 0.06 });                              // right of the door
    for (const dx of [1.36, 3.24]) block(0.12, 2.75, 0.24, '#ffffff', dx, 0.5, -0.64, { r: 0.04, cast: false });   // door posts
    block(2.0, 0.25, 0.7, C.banana, 2.3, 0, -0.25, { r: 0.06, cast: false });                  // the door step (terrain box 0.25)
    for (let i = 0; i < 8; i++) {   // the awning: eight boards, each ending in a round scallop that hangs from its front edge
      const c = i % 2 ? '#ffffff' : C.banana, ax = -3.25 + i * 0.64;
      // flatter than it was (0.36): the back edge stays put, the front rides 0.15 higher so the scallops clear the top
      // of Memo's cap in the lesson shot (it used to cut across it)
      block(0.64, 0.12, 1.05, c, ax, 2.92, -0.16, { r: 0.05, rx: 0.16 });
      T.slab(scallopShape(0.64, 0.2, 2), 0.1, c, ax, 2.84, 0.36, { bevel: 0.03, cast: false });   // shallow: Memo's face stays in view in the lesson shot
    }
    // the cab on the left (it fills the left standoff wall)
    T.tblock(1.75, 2.0, 2.5, '#ffffff', -4.45, 0.45, -2.0, { r: 0.5, top: 0.86, topZ: 0.9 }); T.tblock(1.5, 0.26, 2.25, C.red, -4.4, 2.4, -2.0, { r: 0.12, top: 0.9 });
    block(0.24, 0.3, 2.6, SILVER, -5.38, 0.36, -2.0, { r: 0.1 });   // the bumper
    block(0.14, 0.75, 2.0, CYAN, -5.3, 1.45, -2.0, { r: 0.05, cast: false }); for (const hz of [-2.85, -1.15]) { put(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 12).rotateZ(Math.PI / 2), toon(SILVER), -5.32, 0.92, hz, { cast: false }); put(new THREE.SphereGeometry(0.16, 10, 8), toon(C.banana), -5.34, 0.92, hz, { cast: false }); }   // round headlamps in plated rings
    // inside: the prep counter, the grill, a shelf of toppings (terrain: the same inside walls)
    block(4.6, 1.0, 0.7, SILVER, -1.0, 0.5, -1.1, { r: 0.06 });
    block(2.2, 0.95, 0.6, CLIP.gray.shade, -2.2, 0.5, -3.0, { r: 0.08 }); block(2.0, 0.06, 0.5, C.orange, -2.2, 1.45, -3.0, { r: 0, cast: false });
    for (let i = 0; i < 4; i++) cyl(0.17, 0.17, 0.22, [C.red, C.green, C.banana, C.orange][i], -2.9 + i * 0.6, 1.5, -1.1, { seg: 10 });
    block(1.2, 1.7, 0.45, '#ffffff', 2.85, 0.5, -3.05, { r: 0.1 });                            // the fridge beside circle 6
    // (the crates and propane tank behind the truck are gone: docs/design/13 §8; the standoff walls stay)
    terrain.box(-3.6, 3.6, -3.4, -0.6, 0.5, { kind: 'metal' }); terrain.box(1.3, 3.3, -0.6, 0.1, 0.25, { kind: 'metal' });
    terrain.wall(-5.2, 5.2, -5.0, -3.25, 3.4); terrain.wall(-5.2, -3.45, -5.0, -0.55, 3.4); terrain.wall(3.45, 5.2, -5.0, -0.55, 3.4);   // sides + back
    terrain.wall(-4.1, 1.3, -0.75, -0.55, 3.4); terrain.wall(3.3, 4.1, -0.75, -0.2, 3.4); terrain.wall(-3.3, 1.2, -1.45, -0.75, 1.5);   // the doorway: x 1.3 … 3.3
    terrain.wall(0.2, 1.6, -3.3, -2.85, 2.2); terrain.wall(-3.8, 1.15, -0.6, -0.15, 1.6, { bottom: 1.0 });

    // the lid: roof, header and the giant taco, hinged at the back like a lunchbox. It tips open when you come
    // close (Memo, the counter, the washer and circle 6 all show) and closes again when you walk away.
    const L = toySet(), hinge = new THREE.Group(), lid = new THREE.Group();
    hinge.position.set(0, 3.45, -3.7); lid.position.set(0, -3.45, 3.7); hinge.add(lid); scene.add(hinge);
    L.block(7.7, 0.3, 3.3, '#ffffff', 0, 3.3, -2.0, { r: 0.12 });
    L.block(7.2, 0.3, 0.2, C.red, 0, 3.05, -0.66, { r: 0.05 });
    L.put(new THREE.PlaneGeometry(6.4, 2.56).rotateX(Math.PI / 2), toon('#ffffff', { map: menuTexture() }), 0, 3.28, -2.0, { cast: false });
    const shell = toon(C.banana, { side: THREE.DoubleSide });
    for (const s of [-1, 1]) L.put(new THREE.CylinderGeometry(1.25, 1.25, 0.18, low ? 12 : 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), shell, 0.4, 3.62, -2.0 + s * 0.3, { rx: s * 0.3 });
    L.ball(0.44, C.green, -0.35, 4.3, -2.0); L.ball(0.42, C.red, 0.4, 4.5, -2.0); L.ball(0.44, C.lime, 1.15, 4.3, -2.0); L.ball(0.32, C.orange, 0.8, 4.62, -1.95);
    // a string of bulbs along the header: two sets that take turns (MEDIUM+; still on LOW and on Less motion)
    const bulbAt = (i) => [-3.3 + i * 0.6, 3.02, -0.5];
    if (low) for (let i = 0; i < 12; i++) L.put(new THREE.SphereGeometry(0.12, 6, 4), toon(i % 2 ? C.banana : '#ffffff'), ...bulbAt(i), { cast: false });   // lit toon: they bake into the lid's one mesh (no draw call)
    L.finish(lid);
    const bulbs = low ? [] : [0, 1].map((par) => { const S2 = toySet(); for (let i = par; i < 12; i += 2) S2.put(new THREE.SphereGeometry(0.12, 10, 7), glow(par ? C.banana : '#fff3d0', 2), ...bulbAt(i), { cast: false }); const grp = new THREE.Group(); S2.finish(grp); lid.add(grp); return grp; });
    // (no floating MEMO'S TACOS sign: the next circle's pin is the one label over the truck — docs/design/13 §8)

    // ---- the washer (front-loader facing you; its door animates) ----
    const washer = new THREE.Group();
    const wbody = new THREE.Mesh(roundedBoxGeometry(1.3, 1.5, 0.5, 0.14), toon('#ffffff')); wbody.position.y = 0.75; washer.add(wbody);
    const wring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.08, 10, 28), toon(SILVER)); wring.position.set(0, 0.7, 0.27); washer.add(wring);
    const doorPivot = new THREE.Group(); doorPivot.position.set(-0.46, 0.7, 0.3); washer.add(doorPivot);
    const sudsM = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), sudsMaterial()); sudsM.position.x = 0.46; doorPivot.add(sudsM);
    const dRing = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.05, 8, 28), toon(C.banana)); dRing.position.set(0.46, 0, 0.01); doorPivot.add(dRing);
    const drum = new THREE.Mesh(new THREE.CircleGeometry(0.4, 40), vortexMaterial('#2ee6e6', '#ff6caf')); drum.position.set(0, 0.7, 0.262); drum.visible = false; washer.add(drum);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12).rotateX(Math.PI / 2), toon(C.red)); btn.position.set(0.4, 1.32, 0.27); washer.add(btn);
    washer.position.set(0.9, 0.57, -3.15); k.add(washer);
    washer.updateMatrixWorld(true);
    const washerInk = outlineMesh([wbody], 0.06); k.add(washerInk);
    const door = { open: 0, target: 0 };
    let inside = false, lidOpen = 0;
    label('SECRET KNOCK ONLY', 0.9, 2.45, -3.0, 'pin-sub', () => inside && door.open < 0.5);

    // ---- Memo, working the truck ----
    const memo = makeCharacter('memo'); memo.scale.setScalar(1.06);
    k.npc({ who: 'memo', char: memo, at: new THREE.Vector3(-1.3, 0.5, -1.85), height: 2.1, bark: [] });
    const memoRec = k.npcs[0]; memoRec.radius = 3.4; memoRec.talk = () => memoTalk();

    // ---- Truck Stop Training: five pads at the order window + the knock pad by the washer ----
    const counter = { anchor: new THREE.Vector3(-1.1, 0, -0.4), facing: 0 };
    // pads are numbered 1…6 (the goal line and Memo say "circle 1"); letters like E or G read as keys to press
    ['start-01', 'start-02', 'start-03', 'start-04', 'start-05'].forEach((id, i) => {
      const rec = k.station(id, new THREE.Vector3(-4.2 + i * 1.3, 0, 1.7), { where: 'world', radius: 0.62, glyph: String(i + 1) });   // clear of the door path
      rec.anchor = counter.anchor; rec.facing = 0;
      // the lesson shot stands back on the road with a wide lens: the whole toy truck front, the awning, Memo head to
      // apron, the washer and some sky (QA3 P1-3: the 30° follow lens made it a headless Memo in a red box)
      rec.lessonFov = 56; rec.sceneShot = { pos: [0.6, 2.2, 6.4], look: [0.35, 1.85, -1.2], fov: 40 };
    });
    // the knock pad sits just inside the door (walk straight in), the washer it opens is right behind it
    const knockPad = k.station('start-06', new THREE.Vector3(2.4, 0.5, -1.75), { where: 'world', radius: 0.62, glyph: '6' });
    knockPad.anchor = new THREE.Vector3(0.9, 0, -2.85); knockPad.facing = 0;
    knockPad.lessonFov = 56; knockPad.sceneShot = { pos: [0.4, 2.3, 8.6], look: [-0.5, 1.5, 0.2], fov: 40 };   // the washer and Memo, from the road

    k.touchable(washer, {
      key: 'space', at: new THREE.Vector3(0.9, 1.0, -2.6), capY: 1.6, radius: 2.2,
      label: 'The washer',
      onUse: () => {
        if (ctx.save.isDone('start-06') || ctx.unlockAll) { ctx.dive(washer); return; }
        if (ctx.quests.state('start-06') === 'locked') ctx.say([{ who: 'memo', text: 'That washer only opens for the secret knock. Finish your training at the window first!' }], { memo });
        else ctx.startLesson('start-06', knockPad);   // knocking on the washer starts the knock lesson too
      },
    });
    k.touchables.at(-1).labelFn = () => (ctx.save.isDone('start-06') ? 'Dive into the washer (ride the slide!)' : 'Knock on the washer');

    // ---- Rita the busker: side quest "repeat my pattern" ----
    // While Truck Stop Training is not finished, the side quests' "!" only shows when you walk up to them, so the next
    // lime circle is the one thing that calls from across the Lot (docs/design/13 §8). Nothing about the quests changes.
    const trained = () => ctx.save.isDone('start-06') || ctx.unlockAll;
    k.npc({ bangWhen: trained,
      who: 'busker', at: new THREE.Vector3(-8.2, 0, 5.4), yaw: 0.6, scale: 1.2,
      bark: ['Music is just a pattern you can touch.', 'Buckets, pots, a fence… everything is a drum!'],
      sideQuest: { id: 'lot-busker', title: "Rita's Pattern", activity: 'echo', config: { keys: ['left', 'up', 'right', 'down'], lengths: [3, 4, 5] },
        intro: ['Hey! I play a pattern on my buckets. Can you play it back?', 'Use the arrows. Listen first!'], done: ['You have got rhythm! Patterns are everywhere.'] },
    });
    for (let i = 0; i < 3; i++) { cyl(0.26, 0.21, 0.46, [C.banana, C.orange, C.red][i], -8.9 + i * 0.55, 0, 6.2, { seg: 12 }); cyl(0.24, 0.24, 0.03, '#ffffff', -8.9 + i * 0.55, 0.46, 6.2, { seg: 12 }); }
    foot(-8.4, 6.2, 1.8, 0.6);

    // ---- the dryers that play notes (NP-object side quest: play them low to high) ----
    const dryNotes = [60, 64, 67], played = [];
    const dryBangA = new THREE.Object3D(); dryBangA.position.set(7.4, 2.6, -11.0); scene.add(dryBangA);
    k.pin(dryBangA, '!', 'pin-bubble bang', { text: true });
    const dryerParts = [];
    for (let i = 0; i < 3; i++) {
      const x = 6 + i * 1.4;
      dryerParts.push(block(1.15, 1.35, 0.85, '#ffffff', x, 0.15, -11.0, { r: 0.14 }));
      put(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 16).rotateX(Math.PI / 2), toon([C.orange, C.banana, C.green][i]), x, 0.88, -10.55, { cast: false });
      put(new THREE.TorusGeometry(0.38, 0.05, 6, 18), toon(SILVER), x, 0.88, -10.55, { cast: false });
      const marker = new THREE.Object3D(); marker.position.set(x, 0, -11.0); k.add(marker);
      terrain.wall(5.4 + i * 1.4, 6.6 + i * 1.4, -11.45, -10.55, 1.4);
      k.touchable(marker, { key: 'space', at: new THREE.Vector3(x, 0.7, -10.6), capY: 1.3, radius: 2, label: `Dryer ${['low', 'middle', 'high'][i]} note`, onUse: () => {
        ctx.sfx.note(dryNotes[i], 0.5, 'triangle', 0.22); ctx.caption(`[dryer hums: ${['low', 'middle', 'high'][i]} note]`, 1200);
        played.push(i); if (played.length > 3) played.shift();
        if (!ctx.save.hasSeen('side:lot-dryers') && played.join() === '0,1,2') ctx.sideDone({ id: 'lot-dryers', title: 'Dryer Song', at: marker.position });
      } });
    }
    for (const m of dryerParts) T.pops.push(m);

    // ---- sparks (same places) ----
    k.sparks([[-12, 0.8, 8], [12, 0.8, 6], [0, 0.8, 22], [-18, 0.8, -6], [18, 0.8, 24], [7.8, 1.6, 2.5], [-15, 0.8, 26], [3, 0.8, -8.5]].map((p) => new THREE.Vector3(...p)));

    T.finish(scene, { contact: true });   // MEDIUM+: contact shadows where props meet the board
    horizon(scene, { id: 'lot', box: [X0, X1, Z0, Z1], motif: 'keys', seed: 5, hills: 16, gaps: [[-3.7, 37]] });   // the horizon (docs/design/13 §12)

    const memoTalk = () => {
      const next = ['start-01', 'start-02', 'start-03', 'start-04', 'start-05', 'start-06'].find((id) => !ctx.save.isDone(id));
      const lines = !next ? ['¡Órale! You know the knock. The washer is open for you, mijo… and for everyone.', 'Dive in. The Junction needs you.']
        : next === 'start-06' ? ['Five for five! Now the last secret: the knock. Walk in my door (the yellow step at the front of my truck) and step on circle 6.']
          : [`Step on circle ${next.slice(-1)} at my window. I will show you.`, 'Remember: a loop has to come all the way back.'];
      ctx.say(lines.map((text) => ({ who: 'memo', text })), { memo });
    };

    k.onUpdate((dt, t, cam, player) => {
      door.target = ctx.save.isDone('start-06') || ctx.unlockAll ? 1 : 0;
      door.open += (door.target - door.open) * Math.min(1, dt * 3);
      doorPivot.rotation.y = -door.open * 1.9;
      drum.visible = door.open > 0.15; drum.material.uniforms.uHover.value = door.open;
      const p = player.pos; inside = p.x > -3.7 && p.x < 3.7 && p.z > -3.5 && p.z < -0.5 && p.y > 0.3;
      const near = inside || (ctx.mode() === 'world' && Math.abs(p.x) < 7.5 && p.z > -6.5 && p.z < 4.6) || ctx.mode() === 'cine';   // lessons at the counter keep it shut (eye-level shots)
      const want = near ? 1 : 0;
      lidOpen = ctx.save.settings().motion === 'reduced' ? want : lidOpen + (want - lidOpen) * Math.min(1, dt * 5);
      hinge.rotation.x = -1.25 * (lidOpen * lidOpen * (3 - 2 * lidOpen));
      bulbs.forEach((b, i) => { b.visible = ctx.save.settings().motion === 'reduced' || (Math.floor(t * 1.6) % 2) === i; });
      memoRec.bubble.visible = lidOpen > 0.5;   // Memo's "…" only when you can see Memo
      dryBangA.visible = !ctx.save.hasSeen('side:lot-dryers') && (trained() || (Math.abs(p.x - 7.4) < 5 && p.z < -5));
    });

    const next = () => ['start-01', 'start-02', 'start-03', 'start-04', 'start-05', 'start-06'].find((id) => !ctx.save.isDone(id));
    return k.finish({
      spawn: { pos: new THREE.Vector3(0, 0, 12), yaw: 0 },
      spots: { truck: { pos: new THREE.Vector3(-1.1, 0, 3.2), yaw: 0 }, washer: { pos: new THREE.Vector3(2.3, 0.25, 0.3), yaw: 0 }, busker: { pos: new THREE.Vector3(-6.5, 0, 7.5), yaw: 0.6 }, dryers: { pos: new THREE.Vector3(7.4, 0, -7), yaw: 0 } },
      entries: { default: new THREE.CatmullRomCurve3([new THREE.Vector3(0.9, 1.4, -2.7), new THREE.Vector3(2.4, 1.2, -1.2), new THREE.Vector3(2.6, 0.6, 1.5), new THREE.Vector3(2.0, 0.1, 4.5)]) },
      hint: () => {
        const n = next();
        if (!n) return 'Walk into the truck and use the washer to ride the slide.';
        if (n === 'start-06') return 'Walk up the yellow step at the front of the truck. Step on circle 6.';
        return `Walk to Memo's window and step on lime circle ${n.slice(-1)}.`;
      },
      stationOrder: null,
      goal: () => {
        const n = next();
        if (!n) return 'Dive into the washer!';
        return n === 'start-06' ? 'Up the yellow step: circle 6' : `Step on lime circle ${n.slice(-1)}`;
      },
      guideTarget: () => (next() ? null : new THREE.Vector3(1.6, 0.5, -2.2)) || (k.stations.find((s) => s.isNext) || {}).pos || null,
      more: { memo, washer, washerFocus: new THREE.Vector3(0.9, 1.27, -2.8), counter, lid },
      onEnter: () => {
        if (!ctx.save.hasSeen('intro:lot') && !ctx.testing) {
          ctx.save.markSeen('intro:lot');
          ctx.cutscene([
            { cam: { pos: [0, 44, 62], look: [0, 0, 5] }, dur: 0 },          // the whole island first…
            { cam: { pos: [1.5, 2.6, 6], look: [-1.1, 1.9, -1] }, dur: 3 },   // …then swoop down to Memo's window
            // short on purpose: lesson 1's SCENE does the real welcome (QA: Memo said it twice)
            { say: [{ who: 'memo', text: '¡Oye! Over here, at my truck!' }, { who: 'memo', text: 'See lime circle 1? Step on it. I will show you.' }] },
          ], { memo });
        }
      },
    });
  },
};
