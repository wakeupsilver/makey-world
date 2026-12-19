// MAKEY MAKEY WORLD — play/games/pave-park.js  ·  "Pave the Park" (math-03, 4.NBT.B.5 + 4.MD.A.3)
// Spec: docs/curriculum/games/pave-park.md. Content: web/data/quests/math-03.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js.
//
// The model (spec §1): a skate-bowl floor of chunky square tiles. STRETCH (the four arrows) builds the
// rectangle and two counters never turn off: TILES (area) and FENCE (perimeter, real little posts around
// the lip). SAW (space) cuts the floor along a chalk line; a cut at a tens line makes rooms with a gold
// edge. PAVE (click) pours one of three tile pallets into each room: the right count fills it and the
// partial product drops into the equation pill, so 15 x 23 = 200 + 30 + 100 + 15 = 345 writes itself.
// A wrong pallet is funny (a hole Tally's wheel drops into, or a tile mountain Static surfs), then the
// room shows its rows. Later the unknown moves: you know the tiles and one side and stretch to the other.
//
// Pure, DOM-free functions are exported for Node tests: roomsOf, isEasy, tilesOf, fenceOf, palletsFor,
// palletOptions, judgePour, staticPaves, bestFloors, missingSide, equationFor, starsFor, remixFloors,
// chalkStops, floorLayout, selfTest
//   node -e "import('./web/play/games/pave-park.js').then(m=>console.log(m.selfTest(require('./web/data/quests/math-03.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';
import { portrait } from '../../shared/cast.js';

export const meta = {
  id: 'pave-park', title: 'Pave the Park', pathway: 'math',
  controls: ['up', 'down', 'left', 'right', 'space', 'click'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure logic ───────────────────────────────────────────
export const tilesOf = (w, l) => w * l;
export const fenceOf = (w, l) => 2 * (w + l);
/** 1342 → "1,342" (the equation pill and every pill use thousands commas). */
export const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const cutsOn = (cuts, axis, max) => Array.from(new Set((cuts || []).filter((c) => c.axis === axis && c.at > 0 && c.at < max).map((c) => c.at))).sort((a, b) => a - b);

/**
 * The rooms a floor w × l falls into after `cuts` ({ axis: 'l' | 'w', at }). Cuts on both axes make a grid.
 * Row-major: the band at the top (y = 0) first, left to right. → [{ w, l, x, y }]
 */
export function roomsOf(w, l, cuts) {
  const xs = [0, ...cutsOn(cuts, 'l', l), l], ys = [0, ...cutsOn(cuts, 'w', w), w];
  const out = [];
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) out.push({ w: ys[j + 1] - ys[j], l: xs[i + 1] - xs[i], x: xs[i], y: ys[j] });
  return out;
}
/** An easy room has a side that is a multiple of 10. */
export const isEasy = (room) => (room.w >= 10 && room.w % 10 === 0) || (room.l >= 10 && room.l % 10 === 0);

/** The tens or hundreds read as ones: 20 → 2, 300 → 3. Null when the side has no trailing zero. */
const dropZeros = (n) => { if (n < 10 || n % 10) return null; let s = n; while (s % 10 === 0 && s >= 10) s /= 10; return s; };
/** Every decoy kind's number for a room (null when that kind does not apply). */
export function decoyValues(room) {
  const { w, l } = room;
  let dz = null;
  if (dropZeros(l) != null) dz = w * dropZeros(l); else if (dropZeros(w) != null) dz = dropZeros(w) * l;
  return { addSides: w + l, dropZero: dz, oneRowMore: w * l + l, fence: 2 * (w + l) };
}
/**
 * The three pallets for one room: [{ n, kind }] with the answer first (kind 'answer'). The item's own
 * `pallets` list (room index → [answer, decoy, decoy]) wins when the rooms are the item's rooms.
 */
export function palletOptions(room, item = {}, cfg = {}, index = -1) {
  const ans = room.w * room.l;
  const dv = decoyValues(room);
  const own = item.pallets && index >= 0 ? item.pallets[index] || item.pallets[String(index)] : null;
  if (own && own.length >= 3 && own[0] === ans) {
    return own.slice(0, 3).map((n, k) => ({ n, kind: k === 0 ? 'answer' : (Object.keys(dv).find((key) => dv[key] === n) || 'other') }));
  }
  const out = [{ n: ans, kind: 'answer' }];
  const order = (cfg.pallets && cfg.pallets.decoys) || ['addSides', 'dropZero', 'oneRowMore', 'fence'];
  for (const kind of order) {
    const n = dv[kind];
    if (out.length >= 3) break;
    if (n == null || n <= 0 || out.some((o) => o.n === n)) continue;
    out.push({ n, kind });
  }
  for (let k = 1; out.length < 3; k++) { const n = ans + k * Math.max(1, room.l); if (!out.some((o) => o.n === n)) out.push({ n, kind: 'other' }); }
  return out;
}
/** palletsFor(room, item, cfg) → three numbers, the answer included (spec §11). */
export const palletsFor = (room, item, cfg, index) => palletOptions(room, item, cfg, index).map((o) => o.n);
/** What a pour of n tiles does to a room: { result: 'fit' | 'tooFew' | 'tooMany', kind: decoy kind | null }. */
export function judgePour(room, n) {
  const ans = room.w * room.l;
  if (n === ans) return { result: 'fit', kind: null };
  const dv = decoyValues(room);
  const kind = ['addSides', 'dropZero', 'fence', 'oneRowMore'].find((k) => dv[k] === n) || null;
  return { result: n < ans ? 'tooFew' : 'tooMany', kind };
}

/** Static's "fast way" (level 4): the indices of the rooms Static paves itself. */
export function staticPaves(item) {
  if (!item || !item.staticPaves) return [];
  const rooms = roomsOf(item.w, item.l, item.cuts);
  const used = new Set();
  return item.staticPaves.map(([w, l]) => {
    const i = rooms.findIndex((r, k) => !used.has(k) && r.w === w && r.l === l);
    if (i >= 0) used.add(i);
    return i;
  }).filter((i) => i >= 0);
}

/**
 * Every floor (w ≤ l) with `n` tiles (goal 'shortestFence') or a fence of `n` (goal 'mostTiles'), inside the
 * grid, and the best one. → { floors: [[w, l], …], best: [w, l] | null }
 */
export function bestFloors(n, goal, cfg = {}) {
  const g = cfg.grid || {}, maxW = g.maxW || 20, maxL = g.maxL || 30;
  const fits = (w, l) => (w <= maxW && l <= maxL) || (l <= maxW && w <= maxL);
  const floors = [];
  if (goal === 'mostTiles') { for (let w = 1; w <= n / 4; w++) { const l = n / 2 - w; if (Number.isInteger(l) && l >= w && fits(w, l)) floors.push([w, l]); } }
  else for (let w = 1; w * w <= n; w++) if (n % w === 0 && fits(w, n / w)) floors.push([w, n / w]);
  let best = null;
  for (const f of floors) {
    if (!best) { best = f; continue; }
    if (goal === 'mostTiles' ? f[0] * f[1] > best[0] * best[1] : fenceOf(f[0], f[1]) < fenceOf(best[0], best[1])) best = f;
  }
  return { floors, best };
}
/** tiles = side × ?  → the other side, or null when it does not come out whole. */
export const missingSide = (tiles, side) => (side > 0 && tiles % side === 0 ? tiles / side : null);

/** The equation the floor writes: "15 x 23 = 200 + 30 + 100 + 15 = 345" (one room: "3 x 4 = 12"). */
export function equationFor(item, rooms) {
  const w = item.type === 'missing' ? item.side : item.w, l = item.type === 'missing' ? item.answer : item.l;
  const rs = rooms && rooms.length ? rooms : [{ w, l }];
  const parts = rs.map((r) => r.w * r.l);
  const total = parts.reduce((a, b) => a + b, 0);
  return parts.length > 1 ? `${fmt(w)} x ${fmt(l)} = ${parts.map(fmt).join(' + ')} = ${fmt(total)}` : `${fmt(w)} x ${fmt(l)} = ${fmt(total)}`;
}

/** Stars for the whole game (config.stars): 1 for finishing, 2 for 10+ first pours, 3 if the best floors were also found unhinted. */
export function starsFor(firstPours, cfg = {}, bestOk = false) {
  const need = parseInt(String(cfg.two || '').replace(/\D+/g, ' ').trim(), 10) || 10;
  if (firstPours < need) return 1;
  return bestOk ? 3 : 2;
}

/** Remix (Bowl maker): every floor (w ≤ l, inside 20 × 30) that holds exactly `tiles`. */
export const remixFloors = (tiles, cfg = {}) => bestFloors(tiles, 'shortestFence', cfg).floors;
/** A friend's bowl: the `best` item the Bowl maker saves for a number of tiles. */
export function remixItem(tiles, cfg = {}) {
  const b = bestFloors(tiles, 'shortestFence', cfg);
  return { type: 'best', tiles, goal: 'shortestFence', scored: false, remix: true, floors: b.floors, answer: b.best,
    story: `A friend's bowl needs ${tiles} tiles. Make the shortest fence.`,
    after: `Same ${tiles} tiles. Closest to a square needs the least fence.` };
}

/**
 * Where the chalk line can sit along a side. To scale (≤ drawToScaleUpTo): every tile line. Longer: one stop
 * per place, biggest place first (124 → 100, 110, 120, 121, 122, 123): "saw at each place".
 */
export function chalkStops(len, toScaleUpTo = 30) {
  const out = [];
  if (len <= toScaleUpTo) { for (let i = 1; i < len; i++) out.push(i); return out; }
  let p = 1; while (p * 10 <= len) p *= 10;
  let base = 0;
  for (; p >= 1; p /= 10) {
    const k = Math.floor((len - base) / p);
    for (let j = 1; j <= k; j++) if (base + j * p < len) out.push(base + j * p);
    base += k * p;
  }
  return out;
}
/**
 * How a side of `len` tiles is drawn. To scale: one column per tile. Longer (the boardwalk): one segment per
 * chalk stop; a segment of 10, 100 or 1000 tiles is drawn as an end tile, a break gap ("≈") and an end tile.
 * → { len, disp (drawn length), scaled, segs: [{ a, b, d0, dw, gap }], cols: [{ d0, dw, real, gap }], D(x) }
 */
export function floorLayout(len, toScaleUpTo = 30) {
  const segs = [];
  if (len <= toScaleUpTo) {
    for (let i = 0; i < len; i++) segs.push({ a: i, b: i + 1, d0: i, dw: 1, gap: false });
  } else {
    const pts = [0, ...chalkStops(len, toScaleUpTo), len];
    let d = 0;
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1], n = b - a;
      const dw = n === 1 ? 1 : 1 + 1.6 * Math.log10(n);
      segs.push({ a, b, d0: d, dw, gap: n > 1 });
      d += dw;
    }
  }
  const cols = [];
  for (const s of segs) {
    if (!s.gap) { cols.push({ d0: s.d0, dw: 1, real: s.a, gap: false }); continue; }
    const gw = s.dw - 2;
    cols.push({ d0: s.d0, dw: 1, real: s.a, gap: false });
    cols.push({ d0: s.d0 + 1, dw: gw, real: s.a + 1, gap: true });
    cols.push({ d0: s.d0 + 1 + gw, dw: 1, real: s.b - 1, gap: false });
  }
  const disp = segs.length ? segs[segs.length - 1].d0 + segs[segs.length - 1].dw : 0;
  const D = (x) => {
    if (x <= 0) return 0;
    if (x >= len) return disp;
    for (const s of segs) if (x <= s.b) return s.d0 + ((x - s.a) / (s.b - s.a)) * s.dw;
    return disp;
  };
  return { len, disp, scaled: len <= toScaleUpTo, segs, cols, D };
}

export function fill(s, o) { return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m)); }
const sameFloor = (a, b) => !!a && !!b && ((a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]));

/** Node self-test of the pure functions and the quest content (spec §11). Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  const C = config || {};
  const dims = (rs) => rs.map((r) => [r.w, r.l]);
  // rooms and measures
  eq(dims(roomsOf(6, 14, [{ axis: 'l', at: 10 }])), [[6, 10], [6, 4]], '6 x 14 sawed at 10');
  eq(dims(roomsOf(15, 23, [{ axis: 'l', at: 20 }, { axis: 'w', at: 10 }])), [[10, 20], [10, 3], [5, 20], [5, 3]], '15 x 23 sawed both ways');
  eq(roomsOf(4, 6, []).length, 1, 'no cuts: one room');
  eq(roomsOf(4, 6, [{ axis: 'l', at: 6 }, { axis: 'l', at: 0 }]).length, 1, 'edge cuts are ignored');
  eq([isEasy({ w: 6, l: 10 }), isEasy({ w: 6, l: 4 }), isEasy({ w: 10, l: 3 })], [true, false, true], 'easy rooms');
  eq([tilesOf(6, 8), fenceOf(6, 8)], [48, 28], 'tiles and fence');
  // pallets and pours
  eq(palletsFor({ w: 6, l: 10 }, {}, C), [60, 16, 6], '6 x 10 pallets: answer, addSides, dropZero');
  eq(palletsFor({ w: 6, l: 4 }, {}, C), [24, 10, 28], '6 x 4 pallets: answer, addSides, oneRowMore');
  eq(palletsFor({ w: 2, l: 2 }, {}, C).length, 3, 'tiny room still gets three pallets');
  eq(judgePour({ w: 6, l: 10 }, 16), { result: 'tooFew', kind: 'addSides' }, 'added the sides');
  eq(judgePour({ w: 6, l: 10 }, 6), { result: 'tooFew', kind: 'dropZero' }, 'dropped the zero');
  eq(judgePour({ w: 6, l: 10 }, 70), { result: 'tooMany', kind: 'oneRowMore' }, 'one row too many');
  eq(judgePour({ w: 6, l: 10 }, 60).result, 'fit', 'exact fit');
  eq(judgePour({ w: 6, l: 4 }, 20).kind, 'fence', 'the fence, not the tiles');
  // best floors, missing sides, equations, stars, remix
  eq(bestFloors(24, 'shortestFence', C), { floors: [[1, 24], [2, 12], [3, 8], [4, 6]], best: [4, 6] }, '24 tiles');
  eq(bestFloors(20, 'mostTiles', C), { floors: [[1, 9], [2, 8], [3, 7], [4, 6], [5, 5]], best: [5, 5] }, 'fence of 20');
  eq([missingSide(48, 6), missingSide(50, 6)], [8, null], 'missing side');
  eq(equationFor({ w: 15, l: 23 }, roomsOf(15, 23, [{ axis: 'l', at: 20 }, { axis: 'w', at: 10 }])), '15 x 23 = 200 + 30 + 100 + 15 = 345', 'equation');
  eq(equationFor({ w: 2, l: 1342 }, roomsOf(2, 1342, [{ axis: 'l', at: 1000 }, { axis: 'l', at: 1300 }, { axis: 'l', at: 1340 }])), '2 x 1,342 = 2,000 + 600 + 80 + 4 = 2,684', 'commas');
  eq([starsFor(9, C.stars), starsFor(12, C.stars), starsFor(12, C.stars, true)], [1, 2, 3], 'stars');
  eq(remixFloors(13, C).length, 1, '13 tiles: only one floor (refused)');
  eq(remixFloors(24, C).length, 4, '24 tiles: four floors');
  eq(chalkStops(124), [100, 110, 120, 121, 122, 123], 'stops on 124');
  eq(chalkStops(1342).slice(0, 4), [1000, 1100, 1200, 1300], 'stops on 1,342');
  const L = floorLayout(124);
  eq([L.D(0), +L.D(124).toFixed(2), L.cols.length > 3, L.scaled], [0, +L.disp.toFixed(2), true, false], 'boardwalk layout');
  eq(floorLayout(14).disp, 14, 'to scale');
  const rm = C.remix && C.remix.tiles ? C.remix.tiles : { min: 12, max: 100 };
  for (let n = rm.min; n <= rm.max; n++) {
    const fl = remixFloors(n, C);
    if (fl.length >= 2) { const it = remixItem(n, C); if (!it.answer || it.answer[0] * it.answer[1] !== n) f.push(`remix ${n}: no best floor`); }
  }
  // the quest content
  let count = 0;
  for (const lv of C.levels || []) {
    for (const it of lv.items || []) {
      count++;
      const id = `level ${lv.id} "${(it.story || it.prompt || it.type).slice(0, 34)}"`;
      const g = C.grid || { maxW: 20, maxL: 30 };
      if (it.type === 'toy') continue;
      if ((it.type === 'stretch' || it.type === 'pave') && !it.prestretched && (it.w > g.maxW || it.l > g.maxL) && (it.l > g.maxW || it.w > g.maxL)) f.push(`${id}: ${it.w} x ${it.l} does not fit the grid`);
      if (it.rooms) {
        const w = it.type === 'missing' ? it.side : it.w, l = it.type === 'missing' ? it.answer : it.l;
        const rs = roomsOf(w, l, it.cuts);
        eq(dims(rs), it.rooms, `${id}: rooms`);
        if (rs.reduce((s, r) => s + r.w * r.l, 0) !== w * l) f.push(`${id}: rooms do not add up to ${w * l}`);
        rs.forEach((r, k) => {
          const p = palletsFor(r, it, C, k);
          if (p.length !== 3 || new Set(p).size !== 3) f.push(`${id}: room ${k} pallets ${p} are not three different numbers`);
          if (p.filter((n) => n === r.w * r.l).length !== 1) f.push(`${id}: room ${k} pallets ${p} must hold the answer once`);
        });
        if (it.type === 'pave' || it.then === 'pave') { const all = it.cuts.every((c) => (c.axis === 'l' ? chalkStops(l, g.drawToScaleUpTo || 30) : chalkStops(w)).includes(c.at)); if (!all) f.push(`${id}: a listed cut is not on a chalk stop`); }
      }
      if (it.equation && it.type !== 'ask' && it.type !== 'best') {
        const want = equationFor(it, it.rooms && roomsOf(it.type === 'missing' ? it.side : it.w, it.type === 'missing' ? it.answer : it.l, it.cuts));
        if (want !== it.equation) f.push(`${id}: equation "${it.equation}" but the floor writes "${want}"`);
      }
      if (it.twist === 'staticFastWay') {
        const sp = staticPaves(it);
        if (sp.length !== (it.staticPaves || []).length) f.push(`${id}: Static's rooms are not rooms of the floor`);
        const t = sp.reduce((s, i) => s + it.rooms[i][0] * it.rooms[i][1], 0);
        if (!it.predict || !/\d/.test(it.predict.ask) || !String(it.predict.ask).includes(fmt(t))) f.push(`${id}: the predict card should show Static's ${t}`);
        if (!it.predict || it.predict.choices[it.predict.answer] == null) f.push(`${id}: predict answer`);
      }
      if (it.type === 'ask') {
        const want = it.asks === 'fence' ? fenceOf(it.w, it.l) : tilesOf(it.w, it.l);
        if (Number(it.choices[it.answer]) !== want) f.push(`${id}: asks ${it.asks} but the answer is ${it.choices[it.answer]}, not ${want}`);
        if (new Set(it.choices).size !== it.choices.length) f.push(`${id}: repeated choices`);
      }
      if (it.type === 'best') {
        const b = bestFloors(it.goal === 'mostTiles' ? it.fence : it.tiles, it.goal, C);
        if (!sameFloor(b.best, it.answer)) f.push(`${id}: best floor is ${b.best}, not ${it.answer}`);
        eq(it.floors, b.floors, `${id}: the listed floors`);
      }
      if (it.type === 'missing') {
        if (it.side * it.answer !== it.tiles) f.push(`${id}: ${it.side} x ${it.answer} is not ${it.tiles}`);
        if (it.fence && Number(it.fence.choices[it.fence.answer]) !== fenceOf(it.side, it.answer)) f.push(`${id}: fence choice is not ${fenceOf(it.side, it.answer)}`);
        if (!it.fence && it.then !== 'pave') f.push(`${id}: no fence question and nothing after`);
      }
    }
  }
  if (C.levels) {
    if (C.levels.length !== 6) f.push(`expected 6 levels, found ${C.levels.length}`);
    if (count !== 23) f.push(`expected 23 items, found ${count}`);
  }
  return f;
}

// ─────────────────────────────────────────── the game ───────────────────────────────────────────
const INK = '#1f1a2e';
const ROOM_COL = ['#e8112d', '#00b85c', '#ffd21a', '#8be12a', '#39c8ff', '#ff6a13', '#ff5068', '#ff9450', '#35dc8a'];   // clip colors
const TOY_COL = ['#ffd6d0', '#cdf5dc', '#ffe566', '#b6f25c', '#9be7ff', '#ff9450'];
const PLAN_COL = ['#d8f6ff', '#9be7ff'];          // the floor plan while stretching (pale blueprint tiles)
const ROOM_TINT = ['#ffd6d0', '#cdf5dc', '#fff3b8', '#eaffd0', '#d8f6ff', '#ffe3c2', '#d8f6ff', '#ffe3c2', '#cdf5dc'];
const CONCRETE = ['#9ea3a8', '#b9bec8', '#c5c9ce'];   // unpaved: gray cracked concrete (clip gray)
const LIT = '#fff3b8';
const GOLD = '#ffd21a';
const TRICKS = ['OLLIE!', 'KICKFLIP!', 'TAIL GRAB!', '360!', 'NOSE GRIND!', 'HEELFLIP!'];

// world layout
const CX = -2.6, CZ = 2.0;            // the floor's centre
const FIT_L = 27.5, FIT_W = 15.2, SMAX = 4;   // drawn floor (with its lip) fits in FIT_L × FIT_W world units
const FIT_W_LEAN = 14;                        // lean: a little less deep, so a 16-wide floor clears the equation board at 1333x700
const PLAT = 0.5, TH = 0.3;           // platform height and tile height (floor-local units)
const PALX = 16.4, PALZ = [-3.6, 1.5, 6.6];
const STATIC_HOME = [14.0, 0, 9.6];

const ICON_TILES = `<svg viewBox="0 0 48 48" width="42" height="42" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round">
  <path d="M8 34 L24 26 L40 34 L24 42 Z" fill="#ff5068"/><path d="M8 34 v4 L24 46 v-4 Z" fill="#e8112d"/><path d="M40 34 v4 L24 46 v-4 Z" fill="#b80c22"/>
  <path d="M8 24 L24 16 L40 24 L24 32 Z" fill="#35dc8a"/><path d="M8 24 v4 L24 36 v-4 Z" fill="#00b85c"/><path d="M40 24 v4 L24 36 v-4 Z" fill="#00b85c"/>
  <path d="M8 14 L24 6 L40 14 L24 22 Z" fill="#ffd21a"/><path d="M8 14 v4 L24 26 v-4 Z" fill="#e0a400"/><path d="M40 14 v4 L24 26 v-4 Z" fill="#e0a400"/></g></svg>`;
const ICON_FENCE = `<svg viewBox="0 0 48 48" width="42" height="42" aria-hidden="true"><rect x="9" y="12" width="30" height="24" rx="3" fill="none" stroke="#ff5068" stroke-width="4"/>
  ${[[9, 12], [19, 12], [29, 12], [39, 12], [39, 24], [39, 36], [29, 36], [19, 36], [9, 36], [9, 24]].map(([x, y]) => `<rect x="${x - 3}" y="${y - 6}" width="6" height="10" rx="2" fill="#fff" stroke="${INK}" stroke-width="2.5"/>`).join('')}</svg>`;

const GAME_CSS = `
.pp-order{position:absolute;left:0;right:0;margin:0 auto;top:10px;display:flex;align-items:center;gap:12px;width:max-content;max-width:min(760px,60%);
  padding:6px 18px 8px 8px;border-radius:26px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};color:${INK};
  font-family:var(--font-read);font-weight:700;font-size:var(--type-m);line-height:1.25}
.pp-order.is-new{animation:pp-drop .45s cubic-bezier(.3,1.5,.6,1)}
@keyframes pp-drop{0%{transform:translateY(-90px)}100%{transform:none}}
.pp-order__who{flex:none;display:flex;flex-direction:column;align-items:center;margin:-2px 0}
.pp-order__who svg{display:block}
.pp-order__name{margin-top:-8px;padding:0 8px 1px;border-radius:999px;background:#35dc8a;border:3px solid ${INK};font-family:var(--font-label);font-weight:400;font-size:var(--type-xs);letter-spacing:var(--track-label)}
.pp-order__t{flex:1;min-width:0}
.pp-chip{flex:none;display:inline-flex;align-items:center;gap:6px;padding:3px 12px 4px;border-radius:14px;background:#fff8f6;border:3px dashed ${INK};
  font-family:var(--font-read);font-weight:800;font-size:var(--type-m);white-space:nowrap}
.pp-chip.is-ok{background:#eaffd0;border-style:solid;animation:pp-stamp .45s ease-out}
.pp-chip__ok{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#2f6a00;color:#fff;font-size:var(--type-xs)}
@keyframes pp-stamp{0%{transform:scale(1.6) rotate(-10deg)}60%{transform:scale(.92) rotate(3deg)}100%{transform:none}}
.pp-count{position:absolute;top:10px;display:flex;align-items:center;gap:8px;padding:6px 14px 6px 8px;border-radius:20px;background:#fff;border:4px solid ${INK};
  box-shadow:4px 4px 0 ${INK};color:${INK};min-width:150px}
.pp-count--tiles{left:12px}.pp-count--fence{right:12px}
.pp-count svg{flex:none;display:block}
.pp-count__k{display:block;font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);line-height:1;color:#7d0718}
.pp-count--tiles .pp-count__k{color:#8f2f00}
.pp-count__v{display:block;font-family:var(--font-read);font-weight:800;font-size:var(--type-xl);line-height:1.05;min-width:62px}
.pp-count__body{position:relative}
.pp-count.is-flash{animation:s25-pop .3s ease-out}
.pp-count.is-glow{box-shadow:4px 4px 0 ${INK},0 0 0 5px #ffd21a}
.pp-flap{position:absolute;inset:-4px -6px;display:grid;place-items:center;border-radius:10px;background:#39c8ff;color:${INK};border:3px solid ${INK};
  font-family:var(--font-shout);font-size:var(--type-l);transform-origin:50% 0;transition:transform .45s cubic-bezier(.3,1.4,.6,1)}
.pp-flap.is-open{transform:rotateX(100deg)}
.pp-delta{position:absolute;top:100%;left:0;margin-top:4px;padding:1px 10px 2px;border-radius:999px;background:${INK};color:#fff;font-family:var(--font-read);font-weight:800;font-size:var(--type-s);
  animation:pp-delta .9s ease-out forwards;pointer-events:none}
@keyframes pp-delta{0%{transform:translateY(-8px) scale(.6);opacity:0}20%{transform:none;opacity:1}75%{opacity:1}100%{transform:translateY(10px);opacity:0}}
.pp-eq{position:absolute;right:14px;bottom:12px;display:flex;flex-direction:column;align-items:flex-end;gap:2px;padding:6px 18px 8px;border-radius:22px;max-width:calc(100% - 380px);
  background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};color:${INK}}
.pp-eq__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#8f2f00}
.pp-eq__v{display:flex;align-items:center;flex-wrap:wrap;justify-content:flex-end;gap:0 9px;font-family:var(--font-read);font-weight:800;font-size:var(--type-xl);line-height:1.15;white-space:nowrap}
.pp-eq--long .pp-eq__v{font-size:var(--type-l)}.pp-eq--xlong .pp-eq__v{font-size:var(--type-m)}
.pp-eq__t{display:inline-block;padding:0 6px;border-radius:10px}
.pp-eq__t.is-room{background:var(--c,#e3e6ec);border:3px solid ${INK}}
.pp-eq__t.is-new{animation:pp-flip .5s ease-out}
.pp-eq__q{display:inline-grid;place-items:center;min-width:44px;padding:0 6px;border-radius:10px;background:#ffd21a;border:3px solid ${INK}}
.pp-eq.is-solved{background:#eaffd0}
@keyframes pp-flip{0%{transform:rotateX(90deg) scale(1.4)}60%{transform:rotateX(0) scale(1.2)}100%{transform:none}}
.pp-fly{position:absolute;padding:2px 12px;border-radius:12px;background:var(--c,#ffd21a);border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};
  font-family:var(--font-read);font-weight:800;font-size:var(--type-l);color:${INK};transition:transform .55s cubic-bezier(.5,-.3,.6,1);pointer-events:none}
.pp-say{position:absolute;left:12px;bottom:12px;max-width:min(360px,36%)}
.pp-tally .s25-bubble__who{background:#e8112d;color:#fff}
.pp-static{max-width:330px;font-size:var(--type-s);padding:9px 14px 11px}
.pp-static .s25-bubble__who{background:#9ea3a8;color:#1f1a2e}
.pp-room{display:inline-flex;align-items:center;gap:6px;padding:1px 10px 2px;border-radius:999px;background:rgba(255,255,255,.94);color:${INK};border:3px solid ${INK};
  box-shadow:2px 2px 0 ${INK};font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label);line-height:1.15}
.pp-room b{font-family:var(--font-read);font-weight:800;font-size:var(--type-m)}
.pp-room__easy{padding:0 6px;border-radius:7px;background:${GOLD};font-size:var(--type-xs);letter-spacing:var(--track-label)}
.pp-room.is-easy{border-color:#e0a400;box-shadow:2px 2px 0 #e0a400,0 0 0 3px ${GOLD}}
.pp-room.is-cur{background:#fff;transform:scale(1.12)}
.pp-room.is-paved{background:var(--c,#fff)}
.pp-room.is-new{animation:s25-pop .35s ease-out}
.pp-side{padding:1px 12px 2px;border-radius:999px;background:${INK};color:#fff;border:3px solid #fff;box-shadow:2px 2px 0 rgba(0,0,0,.35);
  font-family:var(--font-read);font-weight:800;font-size:var(--type-m);line-height:1.15}
.pp-side em{font-style:normal;font-family:var(--font-label);font-weight:400;font-size:var(--type-xs);letter-spacing:var(--track-label);color:#ffd21a;margin-right:6px}
.pp-chalk{padding:1px 12px 2px;border-radius:12px;background:#e8112d;color:#fff;border:3px solid ${INK};box-shadow:2px 2px 0 ${INK};
  font-family:var(--font-read);font-weight:800;font-size:var(--type-m);line-height:1.15}
.pp-chalk i{font-style:normal;padding:0 5px;border-radius:7px}
.pp-chalk i.is-ten{background:${GOLD};color:${INK}}
.pp-pal{display:flex;flex-direction:column;align-items:center;padding:2px 14px 4px;border-radius:16px;background:#fff;border:4px solid ${INK};box-shadow:3px 3px 0 ${INK};
  color:${INK};transition:transform .12s,background .12s}
.pp-pal b{font-family:var(--font-read);font-weight:800;font-size:var(--type-l);line-height:1.1}
.pp-pal small{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#5f5f6b;line-height:1}
.pp-pal.is-on{background:#eaffd0;transform:scale(1.14);box-shadow:3px 3px 0 ${INK},0 0 0 4px #fff,0 0 0 7px ${INK}}
.pp-pal.is-gone{opacity:.25}
.pp-rows{padding:2px 12px 3px;border-radius:12px;background:#ffd21a;border:3px solid ${INK};box-shadow:2px 2px 0 ${INK};font-family:var(--font-read);font-weight:800;font-size:var(--type-m)}
.pp-sign{display:grid;place-items:center;width:52px;height:52px;border-radius:10px;background:#fff;border:4px solid ${INK};box-shadow:3px 3px 0 ${INK};
  font-family:var(--font-shout);font-size:var(--type-xl);color:#e8112d;transform:rotate(-8deg)}
.pp-table{position:absolute;right:12px;bottom:12px;padding:10px 14px 12px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};
  font-family:var(--font-read);color:${INK};min-width:250px}
.pp-table__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#8f2f00;margin-bottom:4px}
.pp-table__r{display:flex;justify-content:space-between;gap:14px;padding:3px 8px;border-radius:9px;font-weight:600;font-size:var(--type-s)}
.pp-table__r b{font-weight:800}
.pp-table__r.is-new{animation:s25-pop .35s ease-out;background:#fff8f6}
.pp-table__r.is-best{background:#eaffd0;font-weight:800}
.pp-table__none{font-size:var(--type-s);color:#5f5f6b}
.pp-pred{position:absolute;left:0;right:0;margin:0 auto;width:max-content;max-width:min(860px,74%);top:4px;display:flex;flex-direction:column;align-items:center;gap:7px;padding:8px 20px 8px;
  border-radius:26px;background:#fff;border:5px solid ${INK};box-shadow:7px 7px 0 ${INK};animation:s25-pop .3s ease-out}
.pp-pred__ask{font-family:var(--font-read);font-weight:700;font-size:var(--type-m);color:${INK};text-align:center;max-width:760px}
.pp-pred__tiles{display:flex;gap:18px}
.pp-tile{min-width:200px;padding:7px 16px;border-radius:20px;background:var(--c,#35dc8a);border:4px solid ${INK};box-shadow:0 6px 0 ${INK};
  font-family:var(--font-read);font-weight:800;font-size:var(--type-m);color:${INK};text-align:center;transition:transform .12s}
.pp-tile.is-on{transform:translateY(-6px) scale(1.04);box-shadow:0 10px 0 ${INK},0 0 0 5px #fff,0 0 0 9px ${INK}}
.pp-pred__keys{display:flex;gap:10px;align-items:center;font-family:var(--font-label);font-size:var(--type-s);color:#5f5f6b}
.pp-inset{position:absolute;left:12px;top:96px;padding:12px 16px 14px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};
  font-family:var(--font-read);font-weight:600;font-size:var(--type-s);line-height:1.3;max-width:380px;animation:s25-pop .3s ease-out}
.pp-inset__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#7d0718}
.pp-inset__g{display:inline-grid;gap:3px;margin:10px 0 4px;padding:6px;border-radius:8px;background:#3f444b}
.pp-inset__g span{width:20px;height:20px;border-radius:4px;background:#9be7ff}
.pp-inset__g span.is-a{background:#ff5068}.pp-inset__g span.is-b{background:#35dc8a}.pp-inset__g span.is-lit{background:#ffd21a}
.pp-inset__g span.is-cut{box-shadow:4px 0 0 #fff}
.pp-inset__l{font-family:var(--font-read);font-weight:800;font-size:var(--type-m)}
.pp-maker{position:absolute;right:12px;bottom:12px;display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px 18px 14px;border-radius:24px;background:#fff;
  border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};max-width:320px;font-family:var(--font-read);color:${INK}}
.pp-maker__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#8f2f00}
.pp-maker__n{display:flex;align-items:center;gap:12px;font-weight:800;font-size:46px;line-height:1}
.pp-maker__chips{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
.pp-maker__chips span{padding:2px 10px 3px;border-radius:999px;background:#fff8f6;border:3px solid ${INK};font-weight:700;font-size:var(--type-s)}
.pp-maker__none{font-weight:600;font-size:var(--type-s);color:#c40e26;text-align:center}
.pp-maker.is-bad .pp-maker__n{color:#c40e26}
@media (max-width:1150px){
  .pp-order{font-size:var(--type-s);max-width:58%}.pp-count{min-width:120px;padding:4px 10px 4px 6px}.pp-count svg{width:32px;height:32px}.pp-count__v{font-size:var(--type-l)}
  .pp-eq__v{font-size:var(--type-l)}.pp-eq--long .pp-eq__v{font-size:var(--type-m)}.pp-eq--xlong .pp-eq__v{font-size:var(--type-s)}.pp-say .s25-bubble{font-size:var(--type-s)}
  .pp-eq{max-width:calc(100% - 350px)}.pp-say{max-width:min(320px,38%)}
}
/* ── lean screen (?ui=lean, docs/design/11): goal on the line, keys under the game, information on the objects ── */
/* talk balloons with a tail down at whoever speaks (no name tags: the tail says who); --tail keeps it on the speaker */
.pp-bal{overflow:visible;max-width:380px;font-size:var(--type-m);line-height:1.25;padding:10px 16px 11px}
.pp-bal .s25-bubble__who{display:none}
.pp-bal::before,.pp-bal::after{content:'';position:absolute;pointer-events:none}
.pp-bal::before{bottom:-23px;left:calc(50% - 13px + var(--tail,0px));width:26px;height:22px;background:${INK};clip-path:polygon(0 0,100% 0,50% 100%)}
.pp-bal::after{bottom:-15px;left:calc(50% - 8px + var(--tail,0px));width:17px;height:16px;background:#fff;clip-path:polygon(0 0,100% 0,50% 100%)}
.pp-bal.pp-static{max-width:300px;font-size:var(--type-m)}
/* the side pills carry the order: a tick when that side is the right size */
.pp-side.is-ok{background:#2f6a00}
.pp-side.is-ok::after{content:' ✓';color:#b6f25c}
/* keys: a small picture of what each one does; idle keys only fade (never dashed); a soft wait while the floor moves */
.pp-kpic{flex:none;display:inline-grid;place-items:center;line-height:0}.pp-kpic[hidden]{display:none}
.pp-kpic svg{display:block;width:30px;height:30px;filter:drop-shadow(0 2px 0 rgba(31,26,46,.35))}
.s25--full .pp-rail .s25-tool.is-off{filter:grayscale(.55);border-style:solid;opacity:.5}
.s25--full .pp-rail .s25-tool{transition:opacity .25s}
.s25--full .pp-rail.pp-wait .s25-tool:not(.is-off){opacity:.72}
.s25--full .pp-eq{max-width:calc(100% - 372px);padding:4px 16px 6px;box-shadow:4px 4px 0 ${INK}}
.s25--full .pp-eq__k{display:none}   /* show less: the board is plainly an equation */
.s25--full .pp-eq__v{font-size:var(--type-l)}.s25--full .pp-eq--long .pp-eq__v{font-size:var(--type-m)}.s25--full .pp-eq--xlong .pp-eq__v{font-size:var(--type-s)}
/* show less (doc 12): TILES and FENCE are two rows of ONE small board, bottom left, up only while the lesson asks about
   them (free play, level 1, tiles or fence, best floors, the missing side); the equation carries the paving levels */
.pp-meas{position:absolute;left:12px;bottom:12px;display:flex;gap:2px;padding:4px 8px;border-radius:20px;background:#fff;border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};color:${INK}}
.s25--full .pp-meas .pp-count{position:relative;top:auto;bottom:auto;left:auto;right:auto;min-width:0;padding:2px 10px 2px 2px;border:0;box-shadow:none;background:none}
.s25--full .pp-meas .pp-flap.is-open{opacity:0;transition:transform .45s cubic-bezier(.3,1.4,.6,1),opacity .2s .3s}   /* an open flap is not a tab on the board */
.s25--full .pp-meas .pp-count.is-glow{box-shadow:0 0 0 4px #ffd21a;border-radius:14px}
.s25--full .pp-inset{top:auto;bottom:12px;left:12px;max-width:400px}
.s25--full .pp-inset__g span{width:16px;height:16px}
@media (max-width:1150px){.pp-kpic svg{width:24px;height:24px}.pp-bal{font-size:var(--type-s);max-width:280px}.pp-bal.pp-static{max-width:240px;font-size:var(--type-s)}
  .s25--full .pp-rail{gap:6px}
  .s25--full .pp-rail .s25-tool{min-width:0;gap:5px;padding:4px 10px 4px 5px}.s25--full .pp-rail .s25-tool__glyph{min-width:30px;padding:0 5px}
  .s25--full .pp-rail .s25-tool--hint{margin-left:8px}
  .s25--full .pp-eq{max-width:calc(100% - 314px)}}
`;
// Lean pictures on the keys (what each one does): the floor growing a row or a column (or losing one), the saw blade,
// a pallet pouring tiles, the chalk line, a padlock, a pick between pallets.
const KPIC = (body) => `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true">${body}</svg>`;
const kgrid = (cols, rows, hot) => {
  let s = '';
  const cw = Math.min(8, 28 / cols), rh = Math.min(8, 24 / rows), x0 = 17 - (cols * cw) / 2, y0 = 18 - (rows * rh) / 2;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const h = hot(c, r);
    s += `<rect x="${(x0 + c * cw + 0.6).toFixed(1)}" y="${(y0 + r * rh + 0.6).toFixed(1)}" width="${(cw - 1.2).toFixed(1)}" height="${(rh - 1.2).toFixed(1)}" rx="1.3" fill="${h === 1 ? '#8be12a' : h === -1 ? '#ffffff' : '#9be7ff'}" stroke="${INK}" stroke-width="${h === -1 ? 1.4 : 1.8}"${h === -1 ? ' stroke-dasharray="2 1.6"' : ''}/>`;
  }
  return s;
};
const KEY_PICS = {
  longer: KPIC(kgrid(4, 2, (c) => (c === 3 ? 1 : 0))),
  shorter: KPIC(kgrid(4, 2, (c) => (c === 3 ? -1 : 0))),
  wider: KPIC(kgrid(3, 3, (c, r) => (r === 0 ? 1 : 0))),
  narrower: KPIC(kgrid(3, 3, (c, r) => (r === 0 ? -1 : 0))),
  saw: KPIC(`<circle cx="17" cy="17" r="12" fill="#ffd21a" stroke="${INK}" stroke-width="2.6"/>${Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * Math.PI * 2; const p = (r, d) => `${(17 + Math.cos(a + d) * r).toFixed(1)},${(17 + Math.sin(a + d) * r).toFixed(1)}`; return `<path d="M${p(11.5, -0.18)} L${p(15.5, 0.05)} L${p(11.5, 0.25)}" fill="#ffd21a" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`; }).join('')}<circle cx="17" cy="17" r="3.6" fill="${INK}"/>`),
  pave: KPIC(`<rect x="4" y="24" width="26" height="6" rx="1.5" fill="#c98b4a" stroke="${INK}" stroke-width="2.4"/><rect x="7" y="16" width="9" height="8" rx="1.5" fill="#ff5068" stroke="${INK}" stroke-width="2.2"/><rect x="18" y="16" width="9" height="8" rx="1.5" fill="#35dc8a" stroke="${INK}" stroke-width="2.2"/><rect x="12" y="6" width="9" height="9" rx="1.5" fill="#ffd21a" stroke="${INK}" stroke-width="2.2" transform="rotate(-14 16.5 10.5)"/>`),
  pallet: KPIC(`<rect x="5" y="9" width="24" height="15" rx="2.5" fill="#ff5068" stroke="${INK}" stroke-width="2.6"/><rect x="5" y="14.5" width="24" height="3" fill="#fff"/><rect x="3" y="24" width="28" height="6" rx="1.5" fill="#c98b4a" stroke="${INK}" stroke-width="2.4"/>`),
  chalk: KPIC(`${kgrid(4, 3, () => 0)}<path d="M17 3v28" stroke="#e8112d" stroke-width="4" stroke-linecap="round"/>`),
  lock: KPIC(`<path d="M11 15v-4a6 6 0 0 1 12 0v4" fill="none" stroke="${INK}" stroke-width="3.4"/><rect x="7" y="15" width="20" height="15" rx="3" fill="#ffd21a" stroke="${INK}" stroke-width="2.6"/><circle cx="17" cy="22" r="2.4" fill="${INK}"/>`),
  yes: KPIC(`<circle cx="17" cy="17" r="13" fill="#35dc8a" stroke="${INK}" stroke-width="2.6"/><path d="M10 17.5l5 5 9-10" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`),
  no: KPIC(`<circle cx="17" cy="17" r="13" fill="#ff9450" stroke="${INK}" stroke-width="2.6"/><path d="M11.5 11.5l11 11M22.5 11.5l-11 11" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/>`),
};
// Lean balloons: lines over 12 words get a short twin here (stage25d leanLine); the bot run must leave window.__leanLong empty.
const LEAN_SAY = {};

const FALLBACK = {
  grid: { maxW: 20, maxL: 30, drawToScaleUpTo: 30, holdRepeatPerSecond: 6 },
  levels: [{ id: 1, name: 'Two easy rooms', newIdea: 'Saw at the tens line.', items: [
    { type: 'pave', w: 6, l: 14, guided: true, scored: false, story: 'The little bowl is 6 wide and 14 long.', prompt: 'Slide the chalk line to the 10. Saw there. Then pave each room.',
      cuts: [{ axis: 'l', at: 10 }], rooms: [[6, 10], [6, 4]], equation: '6 x 14 = 60 + 24 = 84', after: '60 and 24 make 84.' }] }],
  feedbackLines: {
    tooFew: 'The tiles ran out! This room is {w} rows of {l}.', tooMany: 'Whoa, a tile mountain! This room is only {w} rows of {l}.',
    addSides: 'You added the sides. Fill the whole room: {w} rows of {l}.', dropZero: 'Look at the side again: {l}, not {short}. Count the tens.',
    fence: 'That is the fence around the room. We need the tiles inside.', paved: 'Paved! {w} x {l} = {tiles}.', floorDone: 'Floor done! {equation}',
    easyRoom: 'Easy room! A tens side.', notEasy: 'That works! Is there a tens line that makes easier rooms?',
    holes: '{tiles} tiles, and two rooms have no floor at all!', sameTiles: 'Same tiles as the {other} floor. Different fence!',
    shortest: 'Shortest fence for {tiles} tiles: {w} by {l}!', mostTiles: 'Most tiles inside a fence of {fence}: {w} by {l}!',
    tryAnother: 'That floor fits. Is there one with {goal}?', wrongSize: 'This floor has {tiles} tiles. We need {target}.',
    predictRight: 'You saw it! What made you think so?', predictSurprise: 'Surprise! Look at the empty rooms. They count too.',
    askTiles: 'That is the tiles inside. We need the fence around.', askFence: 'That is the fence around. We need the tiles inside.',
    askHalf: 'That is only halfway around: {w} + {l}. Go all the way!', wrongFence: 'This floor has a fence of {fence}. We need {target}.',
    turned: 'Same floor, turned. {tiles} either way.',
  },
  hints: {},
  captions: { stretch: 'skrrt, the floor stretches', chalk: 'squeak, the chalk line slides', saw: 'zzzip! the saw cuts', pave: 'shhhk, tiles pour in', fit: 'clack! a perfect fit',
    hole: 'plunk, a wheel in a hole', pile: 'rumble, a tile mountain', fence: 'tink tink tink, the fence goes around', sunrise: 'the sky turns pink: sunrise' },
  remix: { tiles: { min: 12, max: 100 }, saveKey: 'myBowls', maxSaved: 5 },
  stars: { two: '10 or more rooms paved on the first pour' },
};

// ── sound (docs/design/09-MUSIC-AND-SOUND.md) ──
// The kit already plays each rail key's note, the card stingers and the focus bed (game0…game4 by level). The game
// adds bank sounds (sfx.play) and its own signature recipes, built in the doc's style (§3.1): a bright transient + a
// tuned body in the music's key, varied every play, rate-limited (never queued), skipped when sound is off. They go to
// the shared engine's feedback bus, so they sit in the same mix as the bank (no limiter on their transients).
// voice(name, minGapSeconds, fn(E), delaySeconds = 0); E: T(tone) N(noise) hz(midi) sc(degree) pen(degree) rv(pct).
function makeVoice(sfx) {
  const last = {};
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  return (name, gap, fn, delay = 0) => {
    try {
      const e = sfx.engine;
      if (!e || sfx.muted || e.muted) return false;
      const c = e.ready(), B = c && e.buses;
      if (!B || !B.cat) return false;
      const t = c.currentTime + 0.002 + Math.max(0, delay);
      if (last[name] != null && Math.abs(t - last[name]) < gap) return false;
      last[name] = t;
      const dest = B.cat.feedback, v = e.rv(0.06);
      fn({ v, rv: e.rv, rand: e.rand, hz, sc: e.sc, pen: e.pen,
        T: (p) => e.tone(dest, t + (p.at || 0), { ...p, g: (p.g || 0) * v }),
        N: (p) => e.noise(dest, t + (p.at || 0), { ...p, g: (p.g || 0) * v }) });
      return true;
    } catch (_) { return false; }
  };
}

/**
 * The quiet board mat (docs/design/13 §9b), the same in every lesson game that prints a mat: the overworld's solder
 * mask at mat size. Two tones of the mat's own color in a big checker and a few thin traces ending in vias, low
 * contrast (the cast and the pads stay the loudest things). g = 2D canvas, w × h in px, px = px per world unit.
 * o = { base, trace, r: corner radius px, ground: the color round the corners (else they print black), rim: an
 * optional clip-color rim, rimW, seed, checker: false for no checker (a mat under a counting lesson) }.
 */
function quietMat(g, w, h, px, o) {
  const cell = 3 * px;
  if (o.ground) { g.fillStyle = o.ground; g.fillRect(0, 0, w, h); }
  g.save();
  g.beginPath(); g.roundRect(0, 0, w, h, o.r || 0); g.clip();
  g.fillStyle = o.base; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.16; g.fillStyle = o.trace;
  if (o.checker !== false) for (let i = 0; i * cell < w; i++) for (let j = 0; j * cell < h; j++) if ((i + j) & 1) g.fillRect(i * cell, j * cell, cell, cell);
  let s = (o.seed || 7) >>> 0; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  g.globalAlpha = 0.5; g.strokeStyle = o.trace; g.lineWidth = Math.max(1.5, 0.1 * px); g.lineCap = 'round'; g.lineJoin = 'round';
  const n = Math.max(3, Math.round((w * h) / (px * px) / 80));
  for (let k = 0; k < n; k++) {
    const x = px + R() * (w - 6 * px), y = px + R() * (h - 2 * px), a = px * (1.5 + R() * 2.5), b = px * (1 + R() * 2);
    const d = (y > h / 2 ? -1 : 1) * px * (0.6 + R() * 0.6);
    const pts = [[x, y], [x + a, y], [x + a + Math.abs(d), y + d], [x + a + Math.abs(d) + b, y + d]];
    g.beginPath(); pts.forEach(([X, Y], i) => (i ? g.lineTo(X, Y) : g.moveTo(X, Y))); g.stroke();
    for (const [X, Y] of [pts[0], pts[3]]) { g.fillStyle = o.base; g.beginPath(); g.arc(X, Y, 0.2 * px, 0, 7); g.fill(); g.stroke(); }
  }
  g.restore();
  if (o.rim) { const lw = o.rimW || 0.4 * px, i = lw / 2 + 2; g.strokeStyle = o.rim; g.lineWidth = lw; g.beginPath(); g.roundRect(i, i, w - 2 * i, h - 2 * i, Math.max(0, (o.r || 0) - i)); g.stroke(); }
}

export function mount(root, ctx) {
  const { kit } = ctx;
  const { keys, sfx, hud } = kit;
  const C = Object.assign({}, FALLBACK, ctx.config || {});
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, C.captions || {});
  const hintsCfg = C.hints || {};
  const grid = Object.assign({}, FALLBACK.grid, C.grid || {});
  const TOSCALE = grid.drawToScaleUpTo || 30;
  const levels = (Array.isArray(C.levels) && C.levels.length && C.levels[0].items ? C.levels : FALLBACK.levels);
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const isRemix = ctx.mode === 'remix';
  const RM = kit.reducedMotion;
  // easy input (spec §10): one press per axis jumps to the order size; the chalk jumps tens line to tens line
  // (live: the pause menu's Easy input applies from the next press; read kit.settings each time)
  const easyUrl = !!new URLSearchParams(window.location.search).get('easy');
  const EASY = () => !!(kit.settings.easyInput || easyUrl);
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const rng = kit.rng(C.seed != null ? 'pave-park-' + C.seed : 'pave-park');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // ── stage ──
  const RAIL = [
    { key: 'up', label: 'WIDER', color: '#ffd21a' }, { key: 'down', label: 'NARROWER', color: '#ffd21a' },
    { key: 'left', label: 'SHORTER', color: '#ffd21a' }, { key: 'right', label: 'LONGER', color: '#ffd21a' },
    { key: 'space', label: 'SAW', color: '#e8112d' }, { key: 'click', label: 'PAVE', color: '#8ec640' },
  ];
  const LEAN = kit.ui === 'lean';                     // the lean screen (?ui=lean, docs/design/11)
  const S = createStage25d(root, kit, {
    frame: '#ff6a13', frameDark: '#8f2f00', frameInk: '#1f1a2e',   // math = orange clip (brand.css --path-math)
    label: 'Angle Park before sunrise: a skate bowl floor of square toy tiles on a raised lip with a little fence around it, tile pallets on the right',
    rail: RAIL,
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    hud: [{ id: 'tiles', label: 'TILES', value: 0 }, { id: 'fence', label: 'FENCE', value: 0 }, { id: 'floor', label: 'FLOOR', value: '1/3' }]
      .concat(LEAN ? [{ id: 'first', label: 'FIRST POUR', value: null }] : []),
    // lean: the 3D view is wider and shorter; the camera pulls in on the floor and the pallets (less empty pad)
    camera: LEAN ? { fov: 24, tilt: 38, target: [0.6, 0, 0.9], fit: [41, 16.6], sway: 0.2 } : { fov: 24, tilt: 38, target: [0.8, 0, 1.0], fit: [43, 21], sway: 0.2 },
    // one-switch scan only walks the keys that are on the bar right now
    scanKeys: () => (LEAN ? ['left', 'up', 'down', 'right', 'space', 'click'].filter((k) => { const b = railBtn(k); return b && !b.hidden; }) : null),
    lean: true,                     // no face on the instruction line: Tally already skates in the scene (owner, Dec 4: one face, one place)
  });
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  const railEl = S.shell.querySelector('.s25-rail');
  if (S.lean && railEl) railEl.classList.add('pp-rail');
  /** Lean: keycap + small picture + one word; `hide` takes a key off the bar (a move not taught yet). */
  function railSet(key, label, pic, { off = false, hide = false } = {}) {
    const b = railBtn(key); if (!b) return;
    if (b.hidden !== hide) b.hidden = hide;
    const svg = pic ? KEY_PICS[pic] || '' : '';
    let pe = b.querySelector('.pp-kpic');
    if (!pe && svg) { pe = document.createElement('span'); pe.className = 'pp-kpic'; b.insertBefore(pe, b.querySelector('.s25-tool__label')); }
    if (pe && pe.dataset.k !== (svg ? pic : '')) { pe.dataset.k = svg ? pic : ''; pe.innerHTML = svg; pe.hidden = !svg; }
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    railOff[key] = !!off;
    S.rail.off(key, !!off);
  }
  const railOff = {};             // what the bar itself greys (railSet / setRail); guideGlow adds the guided step's refusals
  const T = S.THREE;
  const PX = LEAN ? PALX - 1 : PALX;   // lean: the tile yard one step in, so the chosen pallet's ring never runs off the right edge
  /** A word shouted into the scene. Lean (doc 12): none; the world reacts, and the pills, the equation or a balloon say it. */
  const shout = (...x) => (S.lean ? null : S.shout(...x));
  // lean: Static's hiding spot is behind the floor's back-right corner (the bottom-right is the equation board now)
  const HOME = LEAN ? [10.5, 0, -7.5] : STATIC_HOME;
  // Juice limits (docs §4 classroom-calm rules): shake ≤ 4 px, at most once per 500 ms, never on a wrong answer;
  // hit-stop 40–80 ms on successes only, off with "Less motion" and "Slower".
  let lastShake = -9;
  const shake = (px) => { if (S.time - lastShake < 0.5) return; lastShake = S.time; S.bump(Math.min(4, px)); };
  const hitStop = (ms) => { if (!S.reducedMotion && !(kit.settings && kit.settings.slower)) S.hitPause(Math.max(40, Math.min(80, ms))); };
  // ── this game's sounds ──
  const voice = makeVoice(sfx);
  const now = () => (sfx.engine ? sfx.engine.now : 0);
  // STRETCH: the dough floor stretches (a rubbery glide up) or squashes (down); its note climbs with the area, and the
  // new row of tiles clicks in.
  const sndStretch = (grow, area) => voice('stretch', 0.04, (E) => {
    const m = E.sc(Math.max(0, Math.min(12, Math.round(Math.sqrt(area) * 1.3) - 1))), f = E.hz(m);
    E.T({ type: 'triangle', f: grow ? f * 0.89 : f * 1.12, f1: f, pt: 0.07, a: 0.003, d: 0.15, g: 0.18 });
    E.T({ f: f * 2, a: 0.003, d: 0.08, g: 0.05 });
    for (let k = 0; k < 3; k++) E.N({ at: 0.03 + k * 0.025, d: 0.006, g: 0.1 - k * 0.02, filt: { type: 'bp', f: 3200 * E.rv(0.12), q: 1.5 } });
  });
  // SAW: a hand saw rasps along the chalk line (push-pull strokes with a woody body), the cut cracks off at the end.
  const sndSaw = (sec) => voice('saw', 0.15, (E) => {
    const n = Math.max(3, Math.round(sec / 0.06));
    for (let k = 0; k < n; k++) {
      const at = k * (sec / n), hi = k % 2 === 0;
      E.N({ at, a: 0.012, d: 0.05, g: 0.2, filt: { type: 'bp', f: (hi ? 3300 : 2300) * E.rv(0.08), q: 1.3 } });
      E.N({ at, color: 'brown', a: 0.01, d: 0.05, g: 0.12, filt: { type: 'lp', f: 900 } });
    }
  });
  // PAVE: a pallet tips and the tiles pour out, a crunchy rattle of little ceramic clicks over a soft pour.
  const sndPour = (sec = 0.45) => voice('pour', 0.15, (E) => {
    E.N({ color: 'pink', a: 0.05, h: sec * 0.4, d: sec * 0.6, g: 0.07, filt: { type: 'bp', f: 1800, f1: 3200, ft: sec, q: 0.8 } });
    for (let k = 0; k < 12; k++) E.N({ at: (k / 12) * sec + E.rand() * 0.02, d: 0.008, g: 0.16 * (1 - k / 16), filt: { type: 'bp', f: (2800 + E.rand() * 1800), q: 2 } });
    E.T({ at: sec * 0.85, type: 'triangle', f: 360, f1: 250, pt: 0.03, a: 0.001, d: 0.06, g: 0.12 });   // the last tile settles
  });
  // Too few tiles: Tally's wheel drops into the hole with a hollow wooden PLUNK.
  const sndPlunk = () => voice('plunk', 0.2, (E) => {
    E.T({ f: 330, f1: 190, pt: 0.08, a: 0.001, d: 0.16, g: 0.26 });
    E.N({ d: 0.05, g: 0.3, filt: { type: 'bp', f: 480, q: 3 } });
    E.N({ d: 0.006, g: 0.12, filt: { type: 'hp', f: 2500 } });
  });
  // Too many tiles: a little avalanche rumbles (clattering tiles over a soft low roll; no shake on a not-yet).
  const sndRumble = () => voice('rumble', 0.4, (E) => {
    E.N({ color: 'brown', a: 0.04, d: 0.6, g: 0.22, filt: { type: 'lp', f: 600 } });
    for (let k = 0; k < 10; k++) E.N({ at: 0.03 + k * 0.05 + E.rand() * 0.03, d: 0.01, g: 0.12, filt: { type: 'bp', f: 1800 + E.rand() * 1600, q: 1.8 } });
  });
  // Wheels hum across a finished room.
  const sndRoll = (sec) => voice('roll', 0.2, (E) => {
    E.N({ color: 'pink', a: 0.05, h: Math.max(0, sec - 0.2), d: 0.25, g: 0.06, filt: { type: 'bp', f: 650, f1: 1000, ft: sec, q: 0.9 } });
  });
  // A floor is finished: the trick. The tail pops (snap), the board swoops up, and it lands sparkly (great).
  function sndTrick() {
    sfx.play('snap'); sfx.play('whooshUp', { dur: 0.32 });
    sfx.play('great', { at: now() + 0.3 });
  }
  // Counted rows / fence posts: rising count ticks, scheduled on the audio clock so they keep time.
  function sndCount(n, step, gain = 0.6) {
    const t0 = now();
    for (let k = 0; k < Math.min(12, n); k++) sfx.play('count', { i: k, gain, at: t0 + k * step });
  }
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);

  // ── Angle Park, before sunrise: sky wall, ramps, trees, bunting, balloons ──
  // show less (doc 12, lean): no ramps, trees, bunting or balloons behind the floor; the sky and the sun stay
  if (LEAN) S.backdrop({ trees: false, clouds: 0 });
  else S.backdrop({
    ramps: [{ x: -21, z: -11.5, ry: 0.35, color: '#ff6a13', h: 3.4, w: 7 }, { x: 22, z: -12, ry: Math.PI - 0.35, color: '#ffd21a', h: 3.8, w: 7 },
      { x: -5, z: -15.5, ry: 0, color: '#e8112d', h: 3, w: 9 }, { x: 8.5, z: -15.2, ry: Math.PI, color: '#ff6a13', h: 2.8, w: 7 }],
    trees: [[-27, -9], [-19, -16], [20, -17], [27, -8.5]],   // the kit's default count (4): show less
    clouds: 0,
  });
  const skyC = document.createElement('canvas'); skyC.width = 8; skyC.height = 256;
  const skyTex = new T.CanvasTexture(skyC); skyTex.colorSpace = T.SRGBColorSpace;
  const skyMat = new T.MeshBasicMaterial({ map: skyTex });
  const skyWall = new T.Mesh(new T.PlaneGeometry(150, 36), skyMat);
  skyWall.position.set(0, 9, -19);
  S.scene.add(skyWall);
  const starC = document.createElement('canvas'); starC.width = 512; starC.height = 128;
  { const g = starC.getContext('2d'); const r = kit.rng('pp-stars'); g.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { const x = r() * 512, y = r() * 110, s = r() < 0.15 ? 2.4 : 1.2; g.globalAlpha = 0.5 + r() * 0.5; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); } }
  const starTex = new T.CanvasTexture(starC);
  const starMat = new T.MeshBasicMaterial({ map: starTex, transparent: true, depthWrite: false, opacity: 1 });
  const stars = new T.Mesh(new T.PlaneGeometry(150, 14), starMat);
  stars.position.set(0, 12, -18.9);
  S.scene.add(stars);
  const sunMat = new T.MeshBasicMaterial({ color: '#ffe566' });
  const sun = new T.Mesh(new T.CircleGeometry(2.6, 28), sunMat);
  sun.position.set(-9, 1, -18.8);
  S.scene.add(sun);
  const SKY = { k: -1 };
  const _ca = new T.Color(), _cb = new T.Color();
  const mix = (a, b, k) => { _ca.set(a); _cb.set(b); _ca.lerp(_cb, Math.max(0, Math.min(1, k))); return '#' + _ca.getHexString(); };
  function paintSky(k) {
    const g = skyC.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
    // early morning (a pale candy dawn, never night: the world is daylight) → the world's daytime sky
    gr.addColorStop(0, mix('#9be7ff', '#39c8ff', k)); gr.addColorStop(0.8, mix('#ffd6d0', '#9be7ff', k));
    gr.addColorStop(0.9, mix('#ffd6d0', '#ffd6d0', k)); gr.addColorStop(1, mix('#ffe3c2', '#fff3b8', k));
    g.fillStyle = gr; g.fillRect(0, 0, 8, 256); skyTex.needsUpdate = true;
    starMat.opacity = 0;
    sun.position.y = 1.5 + k * 9;
    sunMat.color.set(mix('#ff9450', '#ffd21a', k));
    // the lights stay the kit's (docs/design/13 §9b): only the painted sky and the sun disc tell the time of day
  }
  function setSunrise(k) {
    const from = SKY.k < 0 ? k : SKY.k;
    SKY.k = from;
    if (RM) { SKY.k = k; paintSky(k); return; }
    const st = { k: from };
    kit.tween(st, { k }, 1200, 'inOut');
    const off = S.onFrame(() => { SKY.k = st.k; paintSky(st.k); if (st.k === k) off(); });
  }
  paintSky(0); SKY.k = 0;
  // the skate pad under everything: the shared quiet board mat (docs/design/13 §9b) with an orange rim; no checker
  // here, so no printed square can be mistaken for an area tile
  S.mat2d(62, 24, (g, w, hh) => quietMat(g, w, hh, 28, { base: '#ffffff', trace: '#ffc890', ground: '#ffe3c2', checker: false, r: 60, rim: '#ff6a13', rimW: 12, seed: 5 }),
    { at: [1.5, 0.02, 1.2], px: 28 });
  // Static's home spot in the pad: playtest 2 + 3 read the jagged crack as a black zigzag shadow, so it is now
  // a soft round blob (darker middle, feathered rim) that Static sinks into
  S.mat2d(2.6, 2.6, (g, w, hh) => {
    const gr = g.createRadialGradient(w / 2, hh / 2, 0, w / 2, hh / 2, w / 2);
    gr.addColorStop(0, 'rgba(31,26,46,0.34)'); gr.addColorStop(0.55, 'rgba(31,26,46,0.2)'); gr.addColorStop(1, 'rgba(31,26,46,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, hh);
  }, { at: [HOME[0], 0.05, HOME[2]], px: 48, transparent: true });
  // bunting between the back trees, balloons at the corners (alive at idle)
  const flags = S.instanced(S.geo.cone(0.42, 0.9, 3), S.mat('#ffffff'), 44, { colors: true });
  const strings = [[[-27, 5.4, -9], [-14, 6.0, -12]], [[-14, 6.0, -12], [3, 6.1, -14.5]], [[3, 6.1, -14.5], [15, 6.0, -13]], [[15, 6.0, -13], [27, 5.4, -8.5]]];
  function stepBunting(t) {
    let n = 0;
    strings.forEach(([a, b], si) => {
      for (let k = 1; k < 11; k++) {
        const u = k / 11, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u - Math.sin(Math.PI * u) * 1.6, z = a[2] + (b[2] - a[2]) * u;
        flags.set(n++, x, y - 0.45, z, 1, 1, 0.25, RM ? 0 : Math.sin(t * 2.4 + k) * 0.25, S.colors[(k + si) % 6], Math.PI, 0);
      }
    });
    flags.count(n); flags.commit();
  }
  const balloons = S.instanced(S.geo.sphere(0.9, 12), S.mat('#ffffff'), 4, { colors: true });
  const BAL = [[-22.5, 4.4, -5.5, '#ff5068'], [-20.6, 3.7, -7.4, '#ffd21a'], [21.0, 4.6, -7, '#35dc8a'], [22.9, 3.9, -5.2, '#39c8ff']];
  function stepBalloons(t) {
    BAL.forEach(([x, y, z, c], k) => balloons.set(k, x + (RM ? 0 : Math.sin(t * 0.7 + k) * 0.3), y + (RM ? 0 : Math.sin(t * 1.3 + k * 2) * 0.35), z, 1, 1.2, 1, 0, c));
    balloons.count(BAL.length); balloons.commit();
  }
  if (!LEAN) for (const [x, y, z] of BAL) S.cyl(0.03, 0.03, y, { color: '#ffffff', at: [x, y / 2, z], seg: 4 });
  else { flags.count(0); flags.commit(); balloons.count(0); balloons.commit(); }

  // ── the floor (one group: scaled so any floor fits; tile = 1 floor unit) ──
  const FG = S.group({ at: [CX, 0, CZ] });
  const FL = { s: 1, Ld: 1, W: 1, off: 0 };      // drawn (tweened) floor: scale, drawn length, width, slide-away offset
  const TGT = { s: 1, Ld: 1, W: 1 };             // the floor's real size, drawn
  const skirt = S.box(1, 1, 1, { color: '#39c8ff', parent: FG });
  const plat = S.box(1, 1, 1, { color: '#d8f6ff', parent: FG });
  const coping = S.box(1, 1, 1, { color: '#ff5068', parent: FG });
  const MAXT = 660;
  const tiles = S.instanced(S.geo.box(0.92, TH, 0.92, 0.07), S.mat('#ffffff'), MAXT, { colors: true, parent: FG });
  const kerfs = S.instanced(S.geo.box(1, 1, 1), S.mat(INK), 16, { parent: FG });
  const edges = S.instanced(S.geo.box(1, 1, 1), S.mat('#ffffff'), 80, { colors: true, parent: FG });
  const posts = S.instanced(S.geo.box(0.16, 0.62, 0.16, 0.04), S.mat('#ffffff'), 170, { colors: true, parent: FG });
  const rails = S.instanced(S.geo.box(1, 0.09, 0.07), S.mat('#ffffff'), 170, { colors: true, parent: FG });
  const breaks = S.instanced(S.geo.box(0.62, 0.07, 0.16), S.mat('#ffffff'), 140, { parent: FG });
  const mount3 = S.instanced(S.geo.box(0.92, TH, 0.92, 0.07), S.mat('#ffffff'), 60, { colors: true, parent: FG });
  const chalk = S.box(1, 1, 1, { mat: S.mat('#ff5068', { basic: true }), parent: FG });
  const sawG = S.group({ parent: FG });
  const blade = S.cyl(0.62, 0.62, 0.1, { color: '#ffd21a', parent: sawG, seg: 14 }); blade.rotation.x = Math.PI / 2;
  S.cyl(0.2, 0.2, 0.16, { color: INK, parent: sawG, seg: 10 }).rotation.x = Math.PI / 2;
  const sawHandle = S.box(0.42, 1.2, 0.3, { r: 0.1, color: '#ff5068', parent: sawG, at: [0, 0.95, 0] });
  void sawHandle;
  chalk.visible = false; sawG.visible = false;

  // ── tile pallets (three, on the right) ──
  const pallets = PALZ.map((z, k) => {
    const g = S.group({ at: [PX + 10, 0, z] });
    const ring = S.box(3.0, 0.06, 2.6, { color: '#8ec640', parent: g, at: [0, 0.04, 0] });
    S.box(2.5, 0.22, 2.1, { r: 0.05, color: '#c98b4a', parent: g, at: [0, 0.2, 0] });
    S.box(2.5, 0.1, 0.3, { color: '#8a5a2b', parent: g, at: [0, 0.36, -0.7] }); S.box(2.5, 0.1, 0.3, { color: '#8a5a2b', parent: g, at: [0, 0.36, 0.7] });
    const stack = S.box(2.0, 1, 1.6, { r: 0.12, color: '#ff5068', parent: g, at: [0, 0.9, 0] });
    const band = S.box(2.06, 0.14, 1.66, { color: '#ffffff', parent: g, at: [0, 0.9, 0] });
    const shadow = S.blob(g, { r: 1.7 });
    const P = { g, shadow, ring, stack, band, k, x: PX + 10, y: 0, z, hop: 0, h: 1, on: false, opt: null, tilt: 0 };
    const _v = new T.Vector3();
    P.pin = S.pin('', () => _v.set(P.g.position.x, P.g.position.y + 0.6 + P.h + 0.5, P.g.position.z), { cls: 'pp-pal', html: true, anchor: 'bottom' });
    P.pin.show(false);
    ring.visible = false;
    return P;
  });

  // ── characters ──
  const tally = S.sprite({ cast: 'tally', mood: 'happy', height: 2.5, at: [CX - 12, 0.6, CZ + 6] });
  const stat = S.sprite({ cast: 'static', mood: 'happy', height: 2.0, at: HOME });
  const board = S.group({ at: [0, 0, 0] });
  S.box(1.7, 0.13, 0.75, { r: 0.06, color: '#ff5068', parent: board, at: [0, 0.06, 0] });
  for (const wx of [-0.52, 0.52]) { const w = S.cyl(0.14, 0.14, 0.85, { color: '#ffd21a', parent: board, at: [wx, -0.08, 0], seg: 10 }); w.rotation.x = Math.PI / 2; }
  const hat = S.box(1.15, 0.32, 1.15, { r: 0.08, color: '#ff5068' }); hat.visible = false;
  S.blob(tally.obj, { r: 0.95 }); S.blob(stat.obj, { r: 0.6 });
  const R = { x: CX - 12, y: 0.6, z: CZ + 6, u: 0.62, mode: 'lap', rot: 0, lean: 0, hatOn: false };
  const SP = { x: HOME[0], y: 0, z: HOME[2], sunk: 1, busy: false };

  // ── DOM ──
  const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; };
  const orderEl = mk('pp-order', '<div class="pp-order__who"></div><div class="pp-order__t"></div><div class="pp-chip"></div>');
  const orderWho = orderEl.children[0], orderT = orderEl.children[1], chipEl = orderEl.children[2];
  orderEl.style.display = 'none';
  const countTiles = mk('pp-count pp-count--tiles', `${ICON_TILES}<div class="pp-count__body"><span class="pp-count__k">TILES</span><span class="pp-count__v">0</span><div class="pp-flap">?</div></div>`);
  const countFence = mk('pp-count pp-count--fence', `${ICON_FENCE}<div class="pp-count__body"><span class="pp-count__k">FENCE</span><span class="pp-count__v">0</span><div class="pp-flap">?</div></div>`);
  const tilesV = countTiles.querySelector('.pp-count__v'), fenceV = countFence.querySelector('.pp-count__v');
  const tilesFlap = countTiles.querySelector('.pp-flap'), fenceFlap = countFence.querySelector('.pp-flap');
  tilesFlap.classList.add('is-open'); fenceFlap.classList.add('is-open');
  const eqEl = mk('pp-eq', '<div class="pp-eq__k">EQUATION</div><div class="pp-eq__v"></div>');
  const eqV = eqEl.lastChild;
  eqEl.style.display = 'none';
  const sayWrap = mk('pp-say', '<div class="s25-bubble pp-tally"><span class="s25-bubble__who">TALLY</span><span class="pp-say__t"></span></div>');
  const bubble = sayWrap.firstChild, sayT = sayWrap.querySelector('.pp-say__t');
  sayWrap.style.display = 'none';
  const tableEl = mk('pp-table'); tableEl.style.display = 'none';
  S.view.append(orderEl, countTiles, countFence, eqEl, sayWrap, tableEl);
  // show less (lean): TILES and FENCE are two rows of one small board, up only while the lesson asks about them
  const measEl = mk('pp-meas');
  if (LEAN) { measEl.append(countTiles, countFence); S.view.appendChild(measEl); }
  const sbub = mk('s25-bubble pp-static', '<span class="s25-bubble__who">STATIC</span><span class="pp-say__t"></span>');
  const sSayT = sbub.lastChild;
  const _sb = new T.Vector3();
  const sBubblePin = LEAN ? S.pin(sbub, () => _sb.set(stat.obj.position.x, stat.obj.position.y + 1.9, stat.obj.position.z), { anchor: 'bottom', offset: [-80, -24] })
    : S.pin(sbub, () => _sb.set(stat.obj.position.x - 0.4, stat.obj.position.y + 2.2, stat.obj.position.z), { anchor: 'bottom-right', offset: [10, 0] });
  sBubblePin.show(false);
  // lean: Tally's words are a balloon over her head (its tail down at her), not a name-tagged box in the corner
  const tbub = mk('s25-bubble pp-bal pp-tally', '<span class="pp-say__t"></span>');
  const tSayT = tbub.firstChild;
  const _tb = new T.Vector3();
  const tBubblePin = S.pin(tbub, () => _tb.set(tally.obj.position.x, tally.obj.position.y + (LEAN && R.hatOn ? 3.15 : 2.2), tally.obj.position.z), { anchor: 'bottom', offset: [-110, -26] });   // reaches left, away from the LONG pill
  tBubblePin.show(false);
  if (LEAN) {
    sbub.classList.add('pp-bal'); sayWrap.remove();
    // balloons sit above every pill and sign (a balloon is never drawn behind a scene label)
    tBubblePin.el.style.zIndex = '6'; sBubblePin.el.style.zIndex = '6';
  }
  // keep both balloons inside the play view; the tail slides back the other way, so it still points at the speaker
  for (const p of [tBubblePin, sBubblePin]) p.baseX = (p.o.offset || [0, 0])[0];
  function keepInView(pn, inner) {
    if (!pn.shown || pn.el.style.display === 'none') return;
    const v = S.view.getBoundingClientRect(); if (!v.width) return;
    const r = pn.el.getBoundingClientRect(), off = pn.o.offset || (pn.o.offset = [0, 0]);
    const cur = off[0] - pn.baseX, natL = r.left - cur, natR = r.right - cur, pad = 10;
    let dx = 0;
    if (natR > v.right - pad) dx = v.right - pad - natR;
    if (natL + dx < v.left + pad) dx = v.left + pad - natL;
    dx = Math.round(dx);
    // no room above the speaker's head (the back of a big floor): the balloon comes down a little, onto the hat
    if (pn.baseY == null) pn.baseY = off[1];
    const natT = r.top - (off[1] - pn.baseY), dy = Math.round(Math.min(22, Math.max(0, v.top + 6 - natT)));
    if (pn.baseY + dy !== off[1]) pn.o.offset = [off[0], pn.baseY + dy];
    if (dx !== cur || !pn.tailSet) {
      pn.o.offset = [pn.baseX + dx, pn.o.offset[1]]; pn.tailSet = true;
      inner.style.setProperty('--tail', `${Math.max(-(r.width / 2 - 24), Math.min(r.width / 2 - 24, -(pn.baseX + dx)))}px`);
    }
  }
  if (LEAN) S.onFrame(() => { keepInView(tBubblePin, tbub); keepInView(sBubblePin, sbub); });
  const _w = new T.Vector3();
  const fw = (x, y, z) => { _w.set(x, y, z); FG.localToWorld(_w); return _w; };
  const lenPin = S.pin('', () => { const v = fw(0, PLAT + TH, -FL.W / 2 - 0.95); return v; }, { cls: 'pp-side', html: true, anchor: 'bottom' });
  // lean: the WIDE pill hangs off the lip's outer edge, so it never sits on the first room's pill
  const widPin = LEAN ? S.pin('', () => fw(-FL.Ld / 2 - 0.8, PLAT, 0).clone(), { cls: 'pp-side', html: true, anchor: 'right' })
    : S.pin('', () => fw(-FL.Ld / 2 - 0.45, PLAT + TH, 0).clone(), { cls: 'pp-side', html: true, anchor: 'center' });
  lenPin.show(false); widPin.show(false);
  // lean: a long boardwalk fills the view, so the WIDE pill is nudged back inside it (never cut off at the edge)
  if (LEAN) S.onFrame(() => {
    if (!widPin.shown) return;
    const v = S.view.getBoundingClientRect(), r = widPin.el.getBoundingClientRect(); if (!v.width) return;
    const off = widPin.o.offset || (widPin.o.offset = [0, 0]);
    const dx = Math.max(0, Math.round(v.left + 6 - (r.left - off[0])));
    if (dx !== off[0]) widPin.o.offset = [dx, off[1]];
  });
  const chalkPin = S.pin('', [0, 0, 0], { cls: 'pp-chalk', html: true, anchor: 'top' }); chalkPin.v = new T.Vector3(); chalkPin.retarget(() => chalkPin.v); chalkPin.show(false);
  const roomPins = Array.from({ length: 12 }, () => { const p = S.pin('', [0, 0, 0], { cls: 'pp-room', html: true, anchor: 'center' }); p.v = new T.Vector3(); p.retarget(() => p.v); p.show(false); return p; });
  const rowsPin = S.pin('', [0, 0, 0], { cls: 'pp-rows', anchor: 'left' }); rowsPin.v = new T.Vector3(); rowsPin.retarget(() => rowsPin.v); rowsPin.show(false);
  const _sg = new T.Vector3();
  const signPin = S.pin('?', () => _sg.set(R.x + 1.5, R.y + 2.2, R.z), { cls: 'pp-sign', anchor: 'bottom' }); signPin.show(false);

  // ── state ──
  const G = {
    phase: 'boot', li: 0, ii: 0, item: null, levelItems: [], w: 1, l: 1, cuts: [], rooms: [], lay: floorLayout(1), cells: [], order: [], cur: -1, sel: 0, opts: [],
    chalk: { axis: 'l', idx: { l: 0, w: 0 } }, pours: 0, log: [], bestOk: {}, completed: false, toyT: 0, toyPresses: 0, toyDone: false,
    rung: 0, rungAt: -99, hintsUsed: 0, idle: 0, offPours: 0, pred: null, ask: null, locked: [], floorsDone: 0, queue: [], botMissed: {},
    saidNotEasy: false, inset: null, sSay: 0, moodT: 0, noHints: false, noHintsNext: false, dough: { qx: 0, qz: 0, vx: 0, vz: 0 }, pop: { rows: [], cols: [] },
    mount: null, model: null, hold: null, maker: null, totalFloors: 1, spicyDone: false, prevFloor: null, gone: -1,
  };
  let run = 0, alive = true;
  const it0 = () => G.item || {};

  /** How long a lean balloon stays up (game ms): long enough to read it twice. */
  const balMs = (t) => Math.min(6500, 2600 + String(t || '').length * 55);
  function say(text, mood) {
    if (S.lean) {
      // lean: one voice at a time (S.voice); the balloon's tail points down at Tally
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) S.voice.hide('tally');
      else S.voice.say('tally', { on: () => { tSayT.textContent = t; tBubblePin.show(true); tbub.classList.remove('is-new'); void tbub.offsetWidth; tbub.classList.add('is-new'); },
        off: () => tBubblePin.show(false) }, balMs(t));
      if (mood) setMood(mood);
      if (text) hud.describe(text);
      return;
    }
    sayT.textContent = text || '';
    sayWrap.style.display = text ? '' : 'none';
    bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new');
    if (mood) setMood(mood);
    if (text) hud.describe(text);
  }
  /** A line only the default screen shows: in lean the instruction line (and the key bar) already says it. */
  function dsay(text, mood) { if (S.lean) { if (mood) setMood(mood); return; } say(text, mood); }
  function setMood(m, hold = 2.2) { tally.setMood(m); G.moodT = hold; }
  function staticSay(text, ms = 3200) {
    if (S.lean) {
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) S.voice.hide('static');
      else S.voice.say('static', { on: () => { sSayT.textContent = t; sBubblePin.show(true); }, off: () => sBubblePin.show(false) }, Math.max(ms, balMs(t)));
      return;
    }
    sSayT.textContent = text || ''; sBubblePin.show(!!text);
    if (text) { const my = ++G.sSay; kit.after(ms, () => { if (G.sSay === my) sBubblePin.show(false); }); }
  }

  // ── lean: the one instruction line (the goal, never the keys) ──
  /** The goal right now, in plain words; null keeps the line as it is (a busy beat). */
  function goalNow() {
    const it = it0(), ph = G.phase;
    if (G.pred) return `Static has ${fmt(pavedSum())} tiles. Is the floor done?`;
    if (ph === 'maker') return 'Pick how many tiles your bowl needs.';
    if (ph === 'toy') return 'Stretch the toy floor. Watch both counters.';
    if (!G.item || ph === 'card' || ph === 'boot') return null;
    if (ph === 'won' || ph === 'done') return it.type === 'ask' || (it.type === 'missing' && it.fence) ? 'You got it!' : it.type === 'best' ? 'You found the best floor!' : 'Floor done!';
    if (ph === 'static') return "Watch Static's fast way.";
    if (ph === 'choose' && G.ask) return G.ask.asks === 'fence' ? 'How much fence goes all the way around?' : 'How many tiles cover this floor?';
    if (it.type === 'best') return it.goal === 'mostTiles' ? `Use ${it.fence} fence pieces. Lock the floor with the most tiles.` : `Use ${it.tiles} tiles. Lock the floor with the shortest fence.`;
    if (it.type === 'missing' && ph === 'stretch') return G.w * G.l === it.tiles ? `${it.tiles} tiles! Lock in this floor.` : `Stretch it until it has ${it.tiles} tiles.`;
    if (ph === 'stretch') return `Make it ${it.w} wide and ${fmt(it.l)} long.`;
    if (ph === 'ready') return 'Just right! Now saw it into easy rooms.';
    if (ph === 'saw') {
      if (it.guided) {
        const need = (it.cuts || []).find((c) => !G.cuts.some((x) => x.axis === c.axis && x.at === c.at));
        if (!need) return 'Now pave the rooms.';
        const both = (it.cuts || []).some((c) => c.axis === 'w');
        if (!both) return `Saw it at the ${fmt(need.at)}.`;
        return need.axis === 'l' ? `Saw it at ${need.at} along.` : `Now saw it at ${need.at} across.`;
      }
      if (G.cuts.length) return 'Saw more, or pave the rooms.';
      return it.prestretched ? 'Saw a room for each place.' : 'Saw it at a tens line.';
    }
    if ((ph === 'pave' || ph === 'busyPave') && G.rooms[G.cur]) { const r = G.rooms[G.cur]; return `Pave this room: ${r.w} ${r.w === 1 ? 'row' : 'rows'} of ${fmt(r.l)}.`; }
    return null;
  }
  function leanAsk() {
    if (!S.lean) return;
    const t = goalNow();
    if (t == null) return;
    G.askText = t;
    S.instruct(t, { read: () => sfx.say(G.askText) });
  }
  /**
   * Lean: the key bar for this moment (keycap + picture + one word). Show less (doc 12): a key that does nothing now
   * leaves the bar, and no two keys share a word. Busy beats only soften it (never dashed).
   */
  function leanRail() {
    const it = it0(), ph = G.phase;
    const wait = ['won', 'busy', 'busyPave', 'static'].includes(ph) && !G.pred;
    const under = ['card', 'boot', 'done'].includes(ph) && !G.pred;
    if (railEl) railEl.classList.toggle('pp-wait', wait);
    const away = (...ks) => { for (const k of ks) railSet(k, '', '', { hide: true }); };
    // under a card only SPACE does something (it closes the card)
    if (under) { away('left', 'up', 'down', 'right', 'click'); railSet('space', 'NEXT', ''); S.hintKey(false); return; }
    // F HINT shows while a hint exists; a busy beat leaves it as it is (the centred bar never jumps mid-animation)
    if (!wait) S.hintKey(['toy', 'stretch', 'ready', 'saw', 'pave', 'choose'].includes(ph) && !G.noHints && !G.pred);
    if (G.pred) {
      const w = (k) => String(G.pred.choices[k] || '').split(/[ ,]/)[0].toUpperCase() || (k ? 'NO' : 'YES');
      railSet('left', w(0), 'yes'); railSet('right', w(1), 'no');
      away('up', 'down', 'space', 'click');
      return;
    }
    if (wait) return;
    if (ph === 'saw') {
      // two keys slide the chalk along its line; a third turns it, only on floors sawn both ways (or to turn it back)
      const both = (it.cuts || []).some((c) => c.axis === 'w');
      if (G.chalk.axis === 'l') { railSet('left', 'BACK', 'chalk'); railSet('right', 'NEXT', 'chalk'); railSet('down', 'TURN', 'chalk', { hide: !both }); away('up'); }
      else { railSet('up', 'BACK', 'chalk'); railSet('down', 'NEXT', 'chalk'); railSet('right', 'TURN', 'chalk'); away('left'); }
      railSet('space', 'SAW', 'saw'); railSet('click', 'PAVE', 'pave', { hide: !G.cuts.length });
    } else if (ph === 'pave') {
      railSet('left', 'BACK', 'pallet'); railSet('right', 'NEXT', 'pallet');
      away('up', 'down', 'space'); railSet('click', 'PAVE', 'pave');
    } else if (ph === 'choose') {
      railSet('left', 'BACK', 'pallet'); railSet('right', 'NEXT', 'pallet');
      away('up', 'down', 'space'); railSet('click', 'CHOOSE', 'yes');
    } else if (ph === 'maker') {
      railSet('left', 'FEWER', ''); railSet('right', 'MORE', '');
      away('up', 'down', 'click'); railSet('space', 'SAVE', 'yes');
    } else {
      // stretching (free play, a floor to order, best floors, the missing side)
      const fixedW = it.type === 'missing', lock = it.type === 'best' || it.type === 'missing';
      railSet('left', 'SHORTER', 'shorter'); railSet('right', 'LONGER', 'longer');
      railSet('up', 'WIDER', 'wider', { hide: fixedW }); railSet('down', 'NARROWER', 'narrower', { hide: fixedW });
      railSet('space', 'SAW', 'saw', { hide: ph !== 'ready' });   // SAW joins the bar when the floor is the order's size
      railSet('click', 'LOCK', 'lock', { hide: !lock });
    }
  }

  // ── the floor model: layout, rooms, cells ──
  function rebuild() {
    const it = it0();
    G.lay = floorLayout(G.l, TOSCALE);
    const old = G.rooms;
    G.rooms = roomsOf(G.w, G.l, G.cuts).map((r, i) => {
      const o = old.find((q) => q.x === r.x && q.y === r.y && q.w === r.w && q.l === r.l);
      return o ? Object.assign(o, { i }) : Object.assign(r, { i, paved: false, fill: null, firstPour: null, tries: 0, color: ROOM_COL[i % ROOM_COL.length], tint: ROOM_TINT[i % ROOM_TINT.length], byStatic: false, isNew: true });
    });
    G.rooms.forEach((r, i) => { r.color = ROOM_COL[i % ROOM_COL.length]; r.tint = ROOM_TINT[i % ROOM_TINT.length]; });
    const cols = G.lay.cols;
    for (const r of G.rooms) { r.dcols = []; cols.forEach((c, ci) => { if (c.real >= r.x && c.real < r.x + r.l) r.dcols.push(ci); }); r.n = r.w * r.dcols.length; }
    const cells = [];
    for (let row = 0; row < G.w; row++) {
      cols.forEach((c, ci) => {
        const room = G.rooms.find((r) => row >= r.y && row < r.y + r.w && c.real >= r.x && c.real < r.x + r.l);
        const k = room ? (row - room.y) * room.dcols.length + room.dcols.indexOf(ci) : 0;
        cells.push({ row, ci, c, room, k, jit: ((row * 7 + ci * 13) % 5) / 5 });
      });
    }
    G.cells = cells;
    // the drawn size: fit the floor (only scaled floors grow; the boardwalk is drawn with break marks)
    const s = Math.min(SMAX, FIT_L / (Math.max(4, G.lay.disp) + 2.2), (LEAN ? FIT_W_LEAN : FIT_W) / (Math.max(3, G.w) + 2.2));
    TGT.s = s; TGT.Ld = G.lay.disp; TGT.W = G.w;
    void it;
  }
  const roomItemIndex = (room) => { const it = it0(); if (!it.rooms) return -1; const rs = roomsOf(G.w, G.l, G.cuts); if (rs.length !== it.rooms.length || !rs.every((r, k) => r.w === it.rooms[k][0] && r.l === it.rooms[k][1])) return -1; return room.i; };
  const roomCenter = (r) => { const x0 = G.lay.D(r.x), x1 = G.lay.D(r.x + r.l); return [(x0 + x1) / 2 - FL.Ld / 2, r.y + r.w / 2 - FL.W / 2, x1 - x0]; };
  const pavedSum = () => G.rooms.reduce((s, r) => s + (r.paved ? r.w * r.l : 0), 0);
  const matches = (it) => (G.w === it.w && G.l === it.l) || (G.w === it.l && G.l === it.w);

  // ── counters ──
  let lastTiles = null, lastFence = null;
  function counters(o = {}) {
    const it = it0();
    const tv = G.paving ? pavedSum() : G.w * G.l;
    const fv = fenceOf(G.w, G.l);
    const hideT = G.ask && G.ask.hide.tiles, hideF = G.ask && G.ask.hide.fence;
    tilesV.textContent = fmt(tv); fenceV.textContent = fmt(fv);
    tilesFlap.classList.toggle('is-open', !hideT); fenceFlap.classList.toggle('is-open', !hideF);
    S.hud.set('tiles', hideT ? '??' : fmt(tv)); S.hud.set('fence', hideF ? '??' : fmt(fv));
    S.hud.mark('tiles', !!hideT); S.hud.mark('fence', !!hideF);
    if (o.delta && lastTiles != null && !hideT) {
      const dt = tv - lastTiles, df = fv - lastFence;
      if (dt) delta(countTiles, dt); if (df) delta(countFence, df);
    }
    if (lastTiles !== tv && !hideT) { flash(countTiles); S.hud.flash('tiles'); }
    if (lastFence !== fv && !hideF) { flash(countFence); S.hud.flash('fence'); }
    lastTiles = tv; lastFence = fv;
    const want = it.type === 'missing' && (G.phase === 'stretch') && tv === it.tiles;
    if (S.lean) {
      // TILES: free play, level 1, tiles or fence, best floors, the missing side. FENCE: the same, but on a missing side
      // only for its fence question. The paving levels count on the equation board instead.
      const ty = it.type;
      const onT = ['toy', 'stretch', 'ask', 'best', 'missing'].includes(ty), onF = ['toy', 'stretch', 'ask', 'best'].includes(ty) || (ty === 'missing' && !!G.ask);
      countTiles.style.display = onT ? '' : 'none'; countFence.style.display = onF ? '' : 'none'; measEl.style.display = onT || onF ? '' : 'none';
    }
    countTiles.classList.toggle('is-glow', !!want);
  }
  function flash(el) { el.classList.remove('is-flash'); void el.offsetWidth; el.classList.add('is-flash'); }
  function delta(el, d) {
    const p = mk('pp-delta'); p.textContent = (d > 0 ? '+' : '−') + fmt(Math.abs(d));
    el.querySelector('.pp-count__body').appendChild(p);
    kit.after(950, () => p.remove());
  }

  // ── order card + equation ──
  function setOrder(html, who = 'tally') {
    if (S.lean) { orderEl.style.display = 'none'; return; }
    orderWho.innerHTML = portrait(who, 'happy', { size: 56 }) + `<span class="pp-order__name">${who === 'static' ? 'STATIC' : 'TALLY'}</span>`;
    orderT.innerHTML = html;
    orderEl.style.display = '';
    orderEl.classList.remove('is-new'); void orderEl.offsetWidth; if (!RM) orderEl.classList.add('is-new');
  }
  let chipOk = false;
  function renderChip() {
    const it = it0();
    let html = '', ok = false;
    if (G.phase === 'maker') html = '';
    else if (it.type === 'stretch' || it.type === 'pave' || (it.type === 'toy')) {
      if (it.type === 'toy') html = `${G.w} x ${G.l}`;
      else { ok = matches(it) || G.phase === 'saw' || G.phase === 'pave' || G.phase === 'busyPave' || G.phase === 'won'; html = `${ok ? `${it.w} x ${fmt(it.l)}` : `${G.w} x ${fmt(G.l)}`}${ok ? ' <span class="pp-chip__ok">✓</span>' : ''}`; }
    } else if (it.type === 'missing') { ok = G.w * G.l === it.tiles && G.locked.length > 0; html = `${it.side} x ${G.locked.length ? it.answer : '?'} = ${it.tiles}${ok ? ' <span class="pp-chip__ok">✓</span>' : ''}`; }
    else if (it.type === 'best') html = it.goal === 'mostTiles' ? `FENCE ${it.fence}` : `${it.tiles} TILES`;
    chipEl.style.display = html ? '' : 'none';
    if (chipEl.dataset.h !== html) { chipEl.innerHTML = html; chipEl.dataset.h = html; }
    if (ok && !chipOk) { chipEl.classList.remove('is-ok'); void chipEl.offsetWidth; }
    chipEl.classList.toggle('is-ok', ok);
    chipOk = ok;
  }
  /** The equation pill: terms in room order, "?" where a room is still dark. */
  function renderEq(o = {}) {
    const it = it0();
    const show = S.lean
      // show less: not while the floor is still being stretched (the line says the size), not on level 1 (TILES counts it),
      // not under the missing side's fence question (its 48 would be a decoy)
      ? (it.type === 'pave' && !['stretch', 'ready'].includes(G.phase)) || (it.type === 'missing' && G.locked.length > 0 && G.phase !== 'choose')
      : it.type === 'stretch' || it.type === 'pave' || it.type === 'missing';
    if (!show || G.phase === 'maker') { eqEl.style.display = 'none'; return; }
    eqEl.style.display = '';
    const q = '<span class="pp-eq__q">?</span>';
    let html;
    const W = it.type === 'missing' ? it.side : it.w;
    if (it.type === 'missing' && !G.locked.length) html = `<span>${W}</span><span>x</span>${q}<span>=</span><span>${fmt(it.tiles)}</span>`;
    else {
      const L = it.type === 'missing' ? it.answer : it.l;
      const inPave = G.cuts.length > 0;
      const head = `<span>${fmt(W)}</span><span>x</span><span>${fmt(L)}</span><span>=</span>`;
      if (!inPave) {
        const solved = G.phase === 'won' || (it.type === 'missing' && G.locked.length && it.then !== 'pave') || (it.type === 'missing' && G.locked.length && G.phase !== 'saw');
        html = head + (solved ? `<span class="pp-eq__t${o.flip ? ' is-new' : ''}">${fmt(W * L)}</span>` : q);
      } else {
        const terms = G.rooms.map((r) => (r.paved ? `<span class="pp-eq__t is-room${o.flip === r.i ? ' is-new' : ''}" style="--c:${r.color}" data-r="${r.i}">${fmt(r.w * r.l)}</span>` : `<span class="pp-eq__q" data-r="${r.i}">?</span>`));
        const all = G.rooms.every((r) => r.paved);
        html = head + terms.join('<span>+</span>') + (G.rooms.length > 1 ? `<span>=</span>${all ? `<span class="pp-eq__t${o.flip === 'total' ? ' is-new' : ''}">${fmt(pavedSum())}</span>` : q}` : '');
      }
    }
    eqV.innerHTML = html;
    const len = eqV.textContent.length + eqV.children.length;
    eqEl.classList.toggle('pp-eq--long', len > 26 && len <= 34); eqEl.classList.toggle('pp-eq--xlong', len > 34);
    eqEl.classList.toggle('is-solved', !!o.solved);
  }
  /** A partial product flies from its room pill to its slot in the equation. */
  function flyToEq(room) {
    const pin = roomPins[room.i]; if (!pin) return;
    const vr = S.view.getBoundingClientRect();
    const a = pin.el.getBoundingClientRect();
    const slot = eqV.querySelector(`[data-r="${room.i}"]`);
    const b = slot ? slot.getBoundingClientRect() : eqEl.getBoundingClientRect();
    const f = mk('pp-fly'); f.textContent = fmt(room.w * room.l); f.style.setProperty('--c', room.color);
    f.style.left = (a.left - vr.left + a.width / 2 - 30) + 'px'; f.style.top = (a.top - vr.top - 4) + 'px';
    S.view.appendChild(f);
    void f.offsetWidth;
    f.style.transform = `translate(${Math.round(b.left - a.left - a.width / 2 + 30)}px,${Math.round(b.top - a.top + 4)}px) scale(.85)`;
    kit.after(RM ? 50 : 560, () => f.remove());
  }

  // ── rail labels ──
  function railLabel(key, text) {
    const b = Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').includes(`(${S.keycap(key)})`));
    if (b) { const l = b.querySelector('.s25-tool__label'); if (l && l.textContent !== text) l.textContent = text; }
  }
  function setRail() {
    if (S.lean) { leanRail(); guideGlow(); return; }
    const it = it0(), ph = G.phase;
    const L = { up: 'WIDER', down: 'NARROWER', left: 'SHORTER', right: 'LONGER', space: 'SAW', click: 'PAVE' };
    const off = { up: false, down: false, left: false, right: false, space: false, click: false };
    if (ph === 'saw') { L.up = 'CHALK ↑'; L.down = 'CHALK ↓'; L.left = 'CHALK ←'; L.right = 'CHALK →'; L.click = 'DONE'; }
    else if (ph === 'pave' || ph === 'busyPave') { L.left = '◀ PALLET'; L.right = 'PALLET ▶'; off.up = off.down = off.space = true; }
    else if (ph === 'choose') { L.left = '◀ PICK'; L.right = 'PICK ▶'; L.click = 'CHOOSE'; L.space = 'YES'; off.up = off.down = true; }
    else if (ph === 'maker') { L.left = 'FEWER'; L.right = 'MORE'; L.space = 'SET'; L.click = 'SET'; off.up = off.down = true; }
    else if (it.type === 'best' || it.type === 'missing') { L.click = 'LOCK'; off.space = true; if (it.type === 'missing') off.up = off.down = true; }
    else if (it.type === 'toy') { off.space = off.click = true; }
    else if (it.type === 'stretch') { off.space = off.click = true; }
    else if (it.type === 'pave' && ph !== 'ready') off.click = true;
    if (ph === 'won' || ph === 'static' || ph === 'busyPave') for (const k of Object.keys(off)) off[k] = true;
    for (const k of Object.keys(L)) { railLabel(k, L[k]); railOff[k] = !!off[k]; S.rail.off(k, off[k]); }
    guideGlow();
  }
  function guideGlow() {
    leanAsk();
    const it = it0();
    // a guided step takes one key at a time (okGuided): every other key greys out in place, the right one glows
    // (playtest 2026-12-19 #1/#2: all four arrows looked live while only WIDER worked). Same as Relay Yard.
    const guiding = !!(it && it.guided && !G.pred && ['stretch', 'ready', 'saw', 'pave', 'choose'].includes(G.phase));
    for (const k of ['up', 'down', 'left', 'right', 'space', 'click']) {
      S.rail.glow(k, false);
      S.rail.off(k, !!railOff[k] || (guiding && !okGuided(k)));
    }
    if (G.phase === 'toy') { S.rail.glow(['up', 'right', 'down', 'left'][G.toyPresses % 4], G.toyPresses < 8); return; }
    if (G.phase === 'ready') { S.rail.glow('space', true); return; }
    if (it.guided && ['stretch', 'saw', 'pave', 'choose'].includes(G.phase)) { const k = wantKey(); if (k) S.rail.glow(k, true); }
  }

  // ── flow ──
  function start() {
    const my = ++run;
    hud.level(0, 0);
    G.totalFloors = levels.reduce((n, lv) => n + lv.items.filter((d) => d.type !== 'toy' && !d.spicy).length, 0);
    if (isRemix) return remixStart(my);
    if (ctx.level > 1) {
      G.li = Math.min(levels.length - 1, Math.max(0, (ctx.level || 1) - 1)); G.toyDone = true;
      G.floorsDone = levels.slice(0, G.li).reduce((n, lv) => n + lv.items.filter((d) => d.type !== 'toy' && !d.spicy).length, 0);
      setSunrise(G.floorsDone / Math.max(1, G.totalFloors));
    }
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.li];
    G.ii = 0; G.levelItems = lv.items.filter((d) => !d.spicy);
    hud.level(G.li + 1, levels.length);
    hud.title(`${qTitle} · ${lv.name}`);
    const first = G.levelItems[0];
    // toy first: no level pips yet, so free play runs at the game0 bed (endToy shows them)
    if (first && first.type === 'toy' && !G.toyDone) { hud.level(0, 0); return itemStart(my); }
    G.phase = 'card';
    if (S.lean) {
      S.instruct(''); S.voice.clear(); setRail();   // under the card only SPACE is on the bar
    }
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || lv.goal || ''],
      keys: [{ key: 'space', label: 'PLAY', primary: true }] });
    if (my !== run) return;
    if (G.levelItems[0] && G.levelItems[0].type === 'toy') G.ii = 1;
    itemStart(my);
  }
  function buildItem(def, li, ii) {
    const it = Object.assign({}, def);
    it.li = li; it.ii = ii; it.id = def.id || `${li + 1}.${ii + 1}`;
    if (it.type === 'missing') { it.w = it.side; it.l = it.answer; }
    return it;
  }
  async function itemStart(my, opts = {}) {
    const def = opts.def || G.levelItems[G.ii];
    const it = buildItem(def, G.li, G.ii);
    G.item = it;
    G.cuts = []; G.rooms = []; G.locked = []; G.ask = null; G.pred = null; G.model = null; G.mount = null; G.queue = [];
    G.rung = 0; G.rungAt = -99; G.hintsUsed = 0; G.idle = 0; G.offPours = 0; G.nopes = 0; G.saidNotEasy = false; G.cur = -1; G.opts = [];
    G.chalk = { axis: 'l', idx: { l: 0, w: 0 } }; G.paving = false; G.pop = { rows: [], cols: [] }; G.ghost = null; G.bestFound = false;
    G.noHints = !!G.noHintsNext; G.noHintsNext = false;
    G.sSay++; sBubblePin.show(false); hideHelp(); tableEl.style.display = 'none';
    palletsOut(true);
    chalk.visible = false; sawG.visible = false; chalkPin.show(false);
    hat.visible = false; R.hatOn = false;
    if (it.type === 'toy') { G.w = it.start ? it.start[0] : 3; G.l = it.start ? it.start[1] : 3; }
    else if (it.type === 'ask' || it.prestretched) { G.w = it.w; G.l = it.l; }
    else if (it.type === 'missing') { G.w = it.side; G.l = 1; }
    else { G.w = 1; G.l = 1; }
    lastTiles = null; lastFence = null;
    rebuild();
    // the next floor drops in (the old one slid away)
    if (!RM && !opts.keep) { FL.off = -1; const o = { k: -1 }; kit.tween(o, { k: 0 }, 420, 'back'); const off = S.onFrame(() => { FL.off = o.k; if (o.k === 0) off(); }); }
    if (it.prestretched && !RM) { FL.Ld = 0.5; }
    const scored = G.levelItems.filter((d) => d.type !== 'toy');
    const idx = scored.indexOf(def);
    S.hud.set('floor', idx >= 0 ? `${idx + 1}/${scored.length}` : (isRemix ? '1/1' : null));
    if (it.type === 'toy') return toy(my);
    setOrder(esc(def.story || def.prompt || ''));
    if (def.story && kit.settings.readAloud) sfx.say(def.story);
    if (S.lean) { S.voice.clear(); setMood('happy'); }   // show less: the story only repeated the goal on the line (the card and read-aloud keep it)
    if (it.type === 'ask') return askStart(it, my);
    if (it.type === 'best') { G.phase = 'stretch'; renderTable(); dsay(it.guided ? it.prompt : 'Stretch a floor. CLICK locks it into the table.', 'happy'); }
    else if (it.type === 'missing') { G.phase = 'stretch'; dsay(it.guided ? it.prompt : `${it.side} wide is fixed. Stretch it LONGER until TILES says ${it.tiles}. Then LOCK.`, 'puzzled'); }
    else if (it.prestretched) { G.phase = 'busy'; dsay('Tally rolls out the floor…', 'happy'); setRail(); await rollOut(my); if (my !== run) return; enterSaw(my); }
    else { G.phase = 'stretch'; dsay(it.guided ? it.prompt : ['Stretch it to the order.', 'Read the order. Stretch the floor.', 'Width with ↑ ↓. Length with ← →.'][(G.li + G.ii) % 3], 'happy'); }
    setRail(); renderChip(); renderEq(); counters();
    if (!it.prestretched) twist(it);
  }
  function toy(my) {
    G.phase = 'toy'; G.toyT = 0; G.toyPresses = 0;
    hud.title(`${qTitle} · free play`);
    setOrder(`<b>${esc(it0().prompt || 'A toy floor! Stretch it. Squash it.')}</b>`);
    dsay('Every arrow stretches or squashes the floor. Watch both counters!', 'happy');   // lean: the line already says it
    setRail(); renderChip(); renderEq(); counters();
    void my;
  }
  async function endToy() {
    const my = run;
    G.phase = 'card'; G.toyDone = true;
    dsay(it0().after || '', 'proud');   // lean: the card says it; no echo balloon behind it
    shout('DOUGH FLOOR!', fw(0, 3, 0).clone(), { color: '#ff5068', size: 48 });
    await kit.after(RM ? 400 : 1100);
    if (my !== run) return;
    if (S.lean) { S.instruct(''); S.voice.clear(); setRail(); }
    await S.card({ kind: 'toyEnd', kicker: S.lean ? null : 'ANGLE PARK', title: 'Pave the park!', lines: [it0().after || 'A wider, longer floor needs more tiles and more fence.', S.lean ? null : 'Stretch each floor to its order. Tiles cover it. Fence goes around.'],   // lean: the level card says it next
      keys: [{ key: 'space', label: "LET'S GO", primary: true }] });
    if (my !== run) return;
    if (levels[G.li]) { hud.title(`${qTitle} · ${levels[G.li].name}`); hud.level(G.li + 1, levels.length); }   // free play is over: the header names the level, the bed adds level 1's layer
    G.ii++;
    itemStart(my);
  }
  async function rollOut(my) {
    // the boardwalk arrives already stretched: Tally rolls it out like a carpet
    if (RM) { FL.Ld = TGT.Ld; return; }
    R.mode = 'busy';
    const st = { k: 0 };
    const x0 = -TGT.Ld / 2, z = TGT.W / 2 + 0.9;
    const off = S.onFrame(() => { FL.Ld = Math.max(0.5, TGT.Ld * st.k); const p = fw(x0 + TGT.Ld * st.k, PLAT, z); R.x = p.x; R.z = p.z; R.y = p.y + 0.1; });
    sndRoll(1.1);
    await kit.tween(st, { k: 1 }, 1100, 'out');
    off();
    if (my !== run) return;
    S.burst(fw(TGT.Ld / 2, PLAT + 1, 0).clone(), { count: 16, up: 5 });
    tally.hop(0.8);
    R.mode = 'lap';
  }

  // A little surprise at the start of each burst (v2: bursts with twists).
  function twist(it) {
    if (RM || it.guided) return;
    const n = (G.li * 5 + G.ii * 3) % 4;
    if (n === 0) { tally.hop(0.9); shout('GO!', new T.Vector3(R.x, R.y + 3.6, R.z), { color: '#8ec640', size: 44 }); sfx.play('pop'); }
    else if (n === 1) staticPeek();
    else if (n === 2 && !S.lean) { S.burst(new T.Vector3(BAL[2][0], BAL[2][1], BAL[2][2]), { count: 14, up: 6 }); sfx.play('pop', { size: 0.8 }); }
    else { tally.squash(0.3); stat.hop(0.8); }
  }
  async function staticPeek() {
    if (SP.busy) return;
    SP.busy = true;
    stat.setMood('proud');
    await kit.tween(SP, { sunk: 0 }, 220, 'out');
    stat.hop(1.0, 380); sfx.play('staticGiggle', { gain: 0.7 });
    if (!S.lean) staticSay(['Kssh! Count me too!', 'Hee hee. Hiding!', 'Psst. Tens are easy.'][(G.li + G.ii) % 3], 1800);   // lean: Static just peeks
    await kit.after(900);
    await kit.tween(SP, { sunk: 1 }, 260, 'in');
    SP.busy = false;
    stat.setMood('happy');
  }

  // ── stretching ──
  function stretch(key, repeat) {
    const it = it0();
    const dw = key === 'up' ? 1 : key === 'down' ? -1 : 0, dl = key === 'right' ? 1 : key === 'left' ? -1 : 0;
    if (it.type === 'missing' && dw) { if (!repeat) nope(key, `The width is fixed: ${it.side} wide.`); return; }
    let nw = Math.max(1, Math.min(grid.maxW, G.w + dw)), nl = Math.max(1, Math.min(grid.maxL, G.l + dl));
    if (EASY() && !repeat && (it.type === 'stretch' || it.type === 'pave' || it.type === 'missing')) {
      const tw = it.type === 'missing' ? it.side : it.w, tl = it.type === 'missing' ? it.answer : it.l;
      if (dw && Math.sign(tw - G.w) === dw) nw = tw;
      if (dl && Math.sign(tl - G.l) === dl) nl = tl;
    }
    if (nw === G.w && nl === G.l) { if (!repeat) { sfx.play('bump'); tally.squash(0.2); staticSay(nw === 1 || nl === 1 ? 'Squashed flat! One row is the least.' : 'The bowl ends there!', 1400); } return; }
    const ow = G.w, ol = G.l;
    G.w = nw; G.l = nl;
    if (G.phase === 'toy') G.toyPresses++;
    rebuild();
    // the new row / column ripples in; the floor squashes like dough
    for (let k = 0; k < nw - ow; k++) G.pop.rows.unshift(kit.time);
    for (let k = 0; k < ow - nw; k++) G.pop.rows.shift();
    for (let k = 0; k < nl - ol; k++) G.pop.cols.push(kit.time);
    for (let k = 0; k < ol - nl; k++) G.pop.cols.pop();
    const D = G.dough, big = G.phase === 'toy' ? 2.2 : 1;
    if (dl) D.vx += dl * 3.2 * big; if (dw) D.vz += dw * 3.2 * big;
    const area = G.w * G.l;
    sndStretch(dl + dw > 0, area);
    if (!repeat) hud.caption(caps.stretch, 600);
    tally.squash(G.phase === 'toy' ? 0.35 : 0.12);
    if (G.phase === 'toy') { R.lean = (dl || dw) * 0.5; shake(1.5); }
    counters({ delta: true });
    renderChip();
    if (it.type === 'stretch' || it.type === 'pave') {
      if (matches(it)) onOrderSize();
      else if (G.phase === 'ready') { G.phase = 'stretch'; setRail(); }
    }
    if (it.type === 'missing' && G.w * G.l === it.tiles) { S.rail.glow('click', true); sfx.play('spark', { combo: 2 }); }
    guideGlow();
  }
  function onOrderSize() {
    const it = it0();
    renderChip();
    sfx.play('snap'); sfx.play('good');                  // order size: the floor clicks to the order
    S.burst(fw(0, PLAT + 1.2, -FL.W / 2).clone(), { count: 12, up: 4, size: 0.8 });
    if (G.w !== it.w) {
      // a turned floor is the same floor: spin it to the order's way
      say(fill(lines.turned, { tiles: G.w * G.l }), 'surprised');
      G.w = it.w; G.l = it.l; rebuild(); FL.Ld = TGT.Ld; FL.W = TGT.W;
      G.pop.rows = []; G.pop.cols = [];
      FG.rotation.y = RM ? 0 : Math.PI / 2;
      if (!RM) kit.tween(FG.rotation, { y: 0 }, 420, 'back');
      counters();
    }
    if (it.type === 'stretch') return stretchDone();
    G.phase = 'ready';
    dsay(it.guided ? 'Order size! Now press SAW.' : 'Order size! SAW it into easy rooms.', 'happy');
    setRail();
  }
  async function stretchDone() {
    // level 1: the whole floor is one room; it paves itself and the fence goes around
    const my = run, it = it0();
    G.phase = 'busy';
    setRail();
    const room = G.rooms[0];
    room.fill = { t0: S.time, count: room.n, dur: 0.6 };
    room.paved = true;
    sndPour(0.5);
    hud.caption(caps.pave, 700);
    await kit.after(RM ? 100 : 650);
    if (my !== run) return;
    fenceSweep();
    await kit.after(RM ? 100 : 700);
    if (my !== run) return;
    success(it);
  }
  function fenceSweep() {
    G.fenceT = S.time;
    hud.caption(caps.fence, 1200);
    const n = fenceOf(G.w, G.l);
    sndCount(n, 0.05, 0.5);                              // the fence posts pop up around it, counting
  }

  // ── sawing ──
  const stopsOf = (axis) => chalkStops(axis === 'l' ? G.l : G.w, TOSCALE);
  const chalkAt = (axis = G.chalk.axis) => { const st = stopsOf(axis); return st[Math.max(0, Math.min(st.length - 1, G.chalk.idx[axis]))]; };
  async function enterSaw(my) {
    const it = it0();
    G.phase = 'saw';
    G.chalk = { axis: 'l', idx: { l: 0, w: 0 } };
    chalk.visible = true; sawG.visible = true;
    setRail(); renderChip(); renderEq(); counters();
    sfx.play('pop');
    if (it.twist === 'staticFastWay') return staticFastWay(my);
    if (it.guided) dsay(it.prompt || 'Slide the chalk to a tens line. Press SAW.', 'happy');
    else dsay(it.prestretched ? 'Saw at the hundreds. Then the tens.' : ['Slide the chalk. Find a tens line.', 'Where is a ten hiding?', 'Saw it into easy rooms.'][(G.ii + G.li) % 3], 'happy');
    if (it.li === 1 && it.ii === 0) shout('SAW TIME!', fw(0, 3, 0).clone(), { color: '#ff5068', size: 44 });
  }
  function chalkMove(key, repeat) {
    const axis = key === 'left' || key === 'right' ? 'l' : 'w';
    if (axis !== G.chalk.axis) {
      if (repeat) return;
      G.chalk.axis = axis;
      if (S.lean) setRail();
      sfx.play('menuMove', { i: axis === 'l' ? 1 : 3 });
      hud.caption(axis === 'l' ? 'the chalk line turns: it cuts the length' : 'the chalk line turns: it cuts the width', 900);
      chalkPop = 1;
      guideGlow();
      return;
    }
    const d = key === 'right' || key === 'down' ? 1 : -1;
    const st = stopsOf(axis);
    let ni = Math.max(0, Math.min(st.length - 1, G.chalk.idx[axis] + d));
    if (EASY()) { let j = G.chalk.idx[axis] + d; while (j > 0 && j < st.length - 1 && st[j] % 10) j += d; ni = Math.max(0, Math.min(st.length - 1, j)); }
    if (!st.length) { if (!repeat) nope(key, 'This side is only one tile. Nothing to saw.'); return; }
    if (ni === G.chalk.idx[axis]) { if (!repeat) sfx.play('bump'); return; }
    G.chalk.idx[axis] = ni;
    const at = st[ni];
    if (at % 10 === 0) sfx.play('spark', { combo: 1, gain: 0.8 }); else sfx.play('tick');   // a tens line rings
    if (!repeat) hud.caption(caps.chalk, 500);
    chalkPop = at % 10 === 0 ? 1 : 0.4;
    guideGlow();
  }
  let chalkPop = 0;
  async function sawCut() {
    const it = it0(), my = run;
    const axis = G.chalk.axis, at = chalkAt(axis);
    if (at == null) return nope('space');
    if (G.cuts.some((c) => c.axis === axis && c.at === at)) { sfx.play('bump'); hud.caption('tick: already cut there', 700); staticSay('Already cut! Hee hee.', 1200); return; }
    if (G.cuts.filter((c) => c.axis === axis).length >= 4) { nope('space', 'That is plenty of cuts that way.'); return; }
    G.phase = 'busy';
    // the saw buzzes along the chalk line
    sndSaw(RM ? 0.15 : 0.32);
    hud.caption(caps.saw, 800);
    R.mode = 'watch';
    const sweep = { k: 0 };
    G.sawing = { axis, at, k: 0 };
    const off = S.onFrame(() => { G.sawing.k = sweep.k; });
    await kit.tween(sweep, { k: 1 }, RM ? 80 : 320, 'inOut');
    off();
    if (my !== run) return;
    G.sawing = null;
    G.cuts.push({ axis, at });
    rebuild();
    sfx.play('snap');                                     // the cut cracks off
    shake(2); hitStop(50);
    const p = axis === 'l' ? fw(G.lay.D(at) - FL.Ld / 2, PLAT + TH, FL.W / 2) : fw(FL.Ld / 2, PLAT + TH, at - FL.W / 2);
    S.burst(p.clone(), { count: 14, up: 4, speed: 5, size: 0.7, colors: ['#ff9450', '#fff3b8', '#ffffff', '#c8a070'] });   // sawdust
    tally.hop(0.4, 260);
    R.mode = 'lap';
    const easyNew = G.rooms.filter((r) => r.isNew && isEasy(r));
    G.rooms.forEach((r) => { r.isNew = false; });
    if (easyNew.length) { sfx.play('good', { streak: 2 }); shout('EASY!', fw(...roomCenter(easyNew[0]).slice(0, 1), PLAT + 2, roomCenter(easyNew[0])[1]).clone(), { color: GOLD, size: 42 }); say(lines.easyRoom, 'proud'); }
    else if (!G.rooms.some(isEasy) && !G.saidNotEasy) { G.saidNotEasy = true; say(lines.notEasy, 'puzzled'); }
    G.phase = 'saw';
    setRail();   // the first cut brings PAVE onto the bar
    if (it.guided) {
      const k = wantKey();
      if (k === 'click') dsay('Sawed! Now press PAVE to pour tiles.', 'happy');
      else if (it.cuts && G.cuts.length < it.cuts.length) dsay(it.prompt || 'Saw the next line.', 'happy');
    }
    guideGlow();
    flushQueue();
  }
  function doneSawing() {
    if (!G.cuts.length) { nope('click', 'Saw it first! Slide the chalk to a tens line.'); return; }
    startPave();
  }

  // ── paving ──
  function startPave() {
    G.phase = 'pave'; G.paving = true;
    chalk.visible = false; sawG.visible = false; chalkPin.show(false);
    G.order = G.rooms.filter((r) => !r.paved).sort((a, b) => b.w * b.l - a.w * a.l || a.i - b.i).map((r) => r.i);
    setRail(); renderEq(); counters();
    S.hud.flash('tiles');
    nextRoom();
  }
  function nextRoom() {
    const left = G.order.filter((i) => !G.rooms[i].paved);
    if (!left.length) return floorDone();
    G.cur = left[0];
    const room = G.rooms[G.cur];
    G.offPours = 0;
    const opts = palletOptions(room, it0(), C, roomItemIndex(room));
    G.opts = rng.shuffle ? rng.shuffle(opts) : opts;
    G.sel = 0;
    palletsIn(room.color);
    hidePinsFlash();
    const it = it0();
    if (it.guided && G.order.length && room.i === G.order[0]) dsay(`This room is ${room.w} rows of ${fmt(room.l)}. Pick its pallet with ← →. CLICK paves it.`, 'happy');
    else dsay(['Which pallet fills this room?', `${room.w} rows of ${fmt(room.l)}. Which pallet?`, 'Pick a pallet. PAVE pours it.'][(G.cur + G.ii) % 3], 'happy');
    if (kit.settings.readAloud) sfx.say(`${room.w} rows of ${room.l}`);
    moveStatic();
    guideGlow();
  }
  function hidePinsFlash() { roomPins.forEach((p) => p.inner.classList.remove('is-new')); }
  function palletsIn(color, choices) {
    pallets.forEach((P, k) => {
      const o = choices ? { n: choices[k], kind: 'choice' } : G.opts[k];
      P.opt = o || null;
      P.g.visible = !!o;
      P.pin.show(!!o);
      if (!o) return;
      P.stack.material = S.mat(choices ? '#fff3b8' : color);
      P.h = choices ? 0.9 : 0.45 + 0.32 * Math.log10(o.n + 1);
      P.pin.set(`<b>${fmt(o.n)}</b>${choices || S.lean ? '' : '<small>TILES</small>'}`, true);
      P.x = PX + 9 + k * 2; P.y = 0; P.z = PALZ[k]; P.tilt = 0;
      if (RM) P.x = PX;
      else kit.tween(P, { x: PX + (k === 1 ? 0.6 : 0) }, 380 + k * 120, 'back');
      P.gone = false;
    });
    const t0 = now();
    for (let k = 0; k < 3; k++) if (pallets[k] && pallets[k].opt) sfx.play('place', { gain: 0.55, at: t0 + (RM ? 0.05 : 0.3 + k * 0.12) });   // three pallets thunk down
    renderPallets();
    guideGlow();   // the right pallet only exists now: the guided glow (and the keys it greys) follow it
  }
  function palletsOut(now) {
    // between rooms the three pallets wait in the tile yard: wrapped, no numbers
    pallets.forEach((P, k) => {
      P.pin.show(false);
      P.opt = null; P.gone = false;
      const park = () => { if (P.opt) return; P.g.visible = !S.lean;   // lean: the tile yard is empty until a room needs it
        P.stack.material = S.mat(['#fff3b8', '#ffd6d0', '#d8f6ff'][k]); P.h = 0.7 + k * 0.22; P.y = 0; P.z = PALZ[k]; P.tilt = 0; };
      if (now || RM) { park(); P.x = PX + (k === 1 ? 0.6 : 0); return; }
      kit.tween(P, { x: PX + 10 }, 300, 'in').then(() => { if (P.opt) return; park(); P.x = PX + 10; kit.tween(P, { x: PX + (k === 1 ? 0.6 : 0) }, 500 + k * 100, 'out'); });
    });
    renderPallets();
  }
  function renderPallets() {
    pallets.forEach((P, k) => {
      const on = k === G.sel && !!P.opt && (G.phase === 'pave' || G.phase === 'choose');
      P.on = on;
      P.ring.visible = on;
      P.pin.inner.classList.toggle('is-on', on);
      P.pin.inner.classList.toggle('is-gone', !!P.gone);
    });
  }
  function selectPallet(d) {
    const n = pallets.filter((P) => P.opt && !P.gone).length;
    if (!n) return;
    let s = G.sel;
    for (let k = 0; k < 3; k++) { s = (s + d + 3) % 3; if (pallets[s].opt && !pallets[s].gone) break; }
    G.sel = s;
    pallets[s].hop = 1;
    sfx.play('menuMove', { i: s * 2 });
    renderPallets();
    guideGlow();
  }
  async function pour() {
    const my = run, it = it0();
    const P = pallets[G.sel];
    if (!P || !P.opt || P.gone) return;
    const room = G.rooms[G.cur];
    const n = P.opt.n;
    const j = judgePour(room, n);
    room.tries++;
    G.pours++;
    G.phase = 'busyPave';
    setRail();
    // the pallet slides over the room and tips
    const [cx, cz] = roomCenter(room);
    const dst = fw(cx, PLAT + 1.6, cz).clone();
    const home = { x: P.x, z: P.z };
    await kit.tween(P, { x: dst.x, z: dst.z, y: 1.4 }, RM ? 60 : 300, 'inOut');
    if (my !== run) return;
    P.tilt = 1;
    sndPour(0.42);
    hud.caption(caps.pave, 800);
    const many = j.result === 'tooMany';
    const count = j.result === 'fit' || many ? room.n : Math.max(0, Math.min(room.n - 1, Math.floor((n / (room.w * room.l)) * room.n)));
    room.fill = { t0: S.time, count, dur: Math.min(0.75, 0.25 + room.n * 0.004) };
    await kit.after(RM ? 80 : 420);
    if (my !== run) return;
    if (j.result === 'fit') return paved(room, P, my);
    // off: funny first, then the model, then the pallet rolls back
    P.tilt = 0;
    kit.tween(P, { x: home.x, z: home.z, y: 0 }, RM ? 60 : 380, 'inOut');
    if (many) await tileMountain(room, n, my); else await wheelInHole(room, my);
    if (my !== run) return;
    await showModel(room, j, n, my);
    if (my !== run) return;
    room.fill = null;
    G.offPours++;
    G.phase = 'pave';
    setRail(); renderPallets();
    if (G.offPours >= 2 && G.rung < 1 && !G.noHints) { G.rung = 1; G.rungAt = kit.time; staticPoint(); }
    flushQueue();
  }
  async function paved(room, P, my) {
    const it = it0();
    room.paved = true;
    room.firstPour = room.tries === 1;
    G.log.push({ id: it.id, li: it.li, room: room.i, firstPour: room.firstPour, scored: !!it.scored, tries: room.tries });
    P.tilt = 0; P.g.visible = false; P.pin.show(false); P.opt = null;
    pallets.forEach((Q) => { if (Q !== P && Q.opt) { Q.pin.show(false); kit.tween(Q, { x: PX + 10 }, 280, 'in'); Q.opt = null; } });
    P.x = PX + 10; P.y = 0; P.z = PALZ[P.k];
    // a perfect fit: the room clicks shut and a bright ding climbs with each room paved on this floor
    sfx.play('snap'); sfx.play('good', { streak: Math.min(5, G.rooms.filter((r) => r.paved).length - 1) });
    hud.caption(caps.fit, 900);
    hitStop(70); shake(3);
    const [cx, cz] = roomCenter(room);
    S.burst(fw(cx, PLAT + 0.8, cz).clone(), { count: 18, up: 6, speed: 6, colors: [room.color, '#ffffff', room.color, GOLD] });
    shout(`${fmt(room.w * room.l)}!`, fw(cx, PLAT + 2, cz).clone(), { color: room.color, size: 52 });
    renderEq({ flip: room.i });
    flyToEq(room);
    counters();
    const line = fill(lines.paved, { w: room.w, l: fmt(room.l), tiles: fmt(room.w * room.l) });
    dsay(line, 'proud');
    if (kit.settings.readAloud) sfx.say(`${room.w} rows of ${room.l}. ${room.w * room.l}.`);
    G.phase = 'busy';
    await tallyTests(room, my);
    if (my !== run) return;
    G.phase = 'pave';
    setRail();
    nextRoom();
  }
  async function tallyTests(room, my) {
    // Tally rolls across the finished room to test it
    if (RM) { await kit.after(250); return; }
    R.mode = 'busy';
    const [cx, cz, dw] = roomCenter(room);
    const a = fw(cx - dw / 2 - 0.6, PLAT + TH, cz).clone(), b = fw(cx + dw / 2 + 0.3, PLAT + TH, cz).clone();
    await kit.tween(R, { x: a.x, y: a.y, z: a.z }, 260, 'inOut');
    if (my !== run) return;
    sndRoll(0.42);
    await kit.tween(R, { x: b.x }, 420, 'linear');
    tally.hop(0.7, 300);
    R.mode = 'lap';
  }
  async function wheelInHole(room, my) {
    // too few: a dark hole. Tally rolls in, a wheel drops through with a plunk, she pops up wearing a tile as a hat
    G.phase = 'busyPave';
    if (RM) { hud.caption(caps.hole, 1400); await kit.after(500); return; }
    R.mode = 'busy';
    const holeK = Math.min(room.n - 1, room.fill.count);
    const cell = G.cells.find((c) => c.room === room && c.k === holeK) || G.cells.find((c) => c.room === room);
    const hx = cell.c.d0 + cell.c.dw / 2 - FL.Ld / 2, hz = cell.row + 0.5 - FL.W / 2;
    const p = fw(hx, PLAT + TH, hz).clone();
    await kit.tween(R, { x: p.x - 1.2, y: p.y, z: p.z }, 320, 'inOut');
    if (my !== run) return;
    await kit.tween(R, { x: p.x }, 200, 'in');
    R.lean = 0.6;
    await kit.tween(R, { y: p.y - 0.7 }, 120, 'in');
    sndPlunk();
    hud.caption(caps.hole, 1500);
    setMood('surprised', 3);
    dsay('Whoa! My wheel found a hole!', 'surprised');   // lean: the plunk shows it; the model's line follows
    shout('PLUNK!', p.clone().add(new T.Vector3(0, 2.4, 0)), { color: '#ffd21a', size: 46 });
    await kit.after(380);
    if (my !== run) return;
    hat.visible = true; R.hatOn = true; hat.material = S.mat(room.color); G.beat = 'hat';
    tally.hop(1.2, 420); R.lean = 0;
    await kit.tween(R, { y: p.y }, 200, 'out');
    if (!S.lean) signPin.show(true);
    stat.hop(0.6); if (!S.lean) staticSay('Nice hat! Kssh-hee!', 1600);
    await kit.after(700);
    signPin.show(false);
    R.mode = 'lap';
  }
  async function tileMountain(room, n, my) {
    // too many: the extra tiles pile into a wobbly mountain; Static surfs down it; it slides back to the pallet
    const [cx, cz] = roomCenter(room);
    const extra = Math.max(14, Math.min(35, Math.round(((n - room.w * room.l) / (room.w * room.l)) * room.n)));
    G.mount = { cx, cz, n: extra, t0: S.time, slide: 0, col: mix(room.color, '#ffffff', 0.12) };
    dsay('Whoa! Too many tiles!', 'surprised');
    sndRumble();
    hud.caption(caps.pile, 1500);
    setMood('surprised', 3);
    if (RM) { await kit.after(600); G.mount = null; return; }
    shout('RUMBLE!', fw(cx, PLAT + 4, cz).clone(), { color: '#ff6a13', size: 46 }); G.beat = 'mountain';
    await kit.after(400);
    if (my !== run) return;
    // Static pops out of its crack and surfs down
    SP.busy = true;
    const top = fw(cx, PLAT + TH + mountH(extra), cz).clone();
    await kit.tween(SP, { x: top.x - 0.4, y: top.y, z: top.z, sunk: 0 }, 300, 'out');
    stat.setMood('proud'); if (!S.lean) staticSay('Wheee! Tile surfing!', 1600);
    sfx.play('whooshDown', { dur: 0.5 }); sfx.play('staticGiggle', { gain: 0.7 });
    const foot = fw(cx + 2.4, PLAT + TH, cz + 1.2).clone();
    await kit.tween(SP, { x: foot.x, y: foot.y, z: foot.z }, 520, 'in');
    stat.hop(1.0, 320);
    await kit.after(250);
    if (my !== run) return;
    kit.tween(G.mount, { slide: 1 }, 420, 'in');
    await kit.after(440);
    G.mount = null;
    SP.busy = false;
    moveStatic();
  }
  const mountH = (n) => (n > 13 ? 4 : n > 9 ? 3 : 2) * TH * 1.9;
  async function showModel(room, j, n, my) {
    // the model: the room's rows light one at a time, with a count pill
    const kind = j.kind && lines[j.kind] ? j.kind : j.result;
    const dz = dropZeros(room.l) != null ? { l: fmt(room.l), short: dropZeros(room.l) } : { l: fmt(room.w), short: dropZeros(room.w) };
    const line = fill(lines[kind] || lines[j.result], Object.assign({ w: room.w, l: fmt(room.l), tiles: fmt(room.w * room.l) }, kind === 'dropZero' ? dz : {}));
    say(line, 'puzzled');
    sfx.miss();                                           // the kind not-yet, then the rows count themselves
    const rowDur = RM ? 0.08 : Math.min(0.32, 1.6 / room.w);
    sndCount(room.w, rowDur, 0.5);
    G.model = { room, t0: S.time, rowDur }; G.beat = 'model';
    const total = room.w * rowDur * 1000;
    rowsPin.show(true);
    await kit.after(total + (RM ? 300 : 900));
    if (my !== run) return;
    G.model = null; rowsPin.show(false); G.beat = null;
    hat.visible = false; R.hatOn = false;
    void n;
  }
  async function floorDone() {
    const my = run, it = it0();
    G.phase = 'busy';
    G.cur = -1;
    palletsOut();
    renderEq({ flip: 'total', solved: true });
    counters();
    const eqs = equationFor(it, G.rooms);
    dsay(fill(lines.floorDone, { equation: eqs }), 'proud');   // lean: the line says Floor done!, the equation board the total
    fenceSweep();
    await kit.after(RM ? 300 : 500);
    if (my !== run) return;
    success(it);
  }

  // ── a floor is finished ──
  async function success(it) {
    const my = run;
    G.phase = 'won';
    G.floorsDone++;
    setRail();
    renderChip(); renderEq({ solved: true }); counters();
    sndTrick();
    hitStop(80); shake(4);
    const trick = TRICKS[G.floorsDone % TRICKS.length];
    shout(trick, new T.Vector3(R.x, R.y + 4, R.z), { color: '#ffd21a', size: 58 });
    S.burst(fw(0, PLAT + 1.5, 0).clone(), { count: 24, up: 9, speed: 8 });
    setMood('proud', 4);
    stat.setMood('proud');
    if (!isRemix) setSunrise(Math.min(1, G.floorsDone / Math.max(1, G.totalFloors)));
    if (G.floorsDone % 4 === 0) hud.caption(caps.sunrise, 1200);
    // victory lap
    R.fast = RM ? 0 : 2.4;
    await kit.after(RM ? 300 : 900);
    if (my !== run) return;
    R.fast = 0;
    if (it.after) say(it.after, 'proud');
    if (it.twist === 'sameTiles') await sameTiles(it, my);
    if (my !== run) return;
    if (it.type === 'stretch' || it.type === 'pave') G.prevFloor = { w: it.w, l: it.l };
    await kit.after(RM ? 900 : 1500);
    if (my !== run) return;
    // the floor slides away
    if (!RM) { const o = { k: 0 }; kit.tween(o, { k: 1 }, 380, 'in'); const off = S.onFrame(() => { FL.off = o.k; if (o.k === 1) off(); }); await kit.after(400); }
    if (my !== run) return;
    nextItem(my);
  }
  async function sameTiles(it, my) {
    const o = it.compareWith || (G.prevFloor && [G.prevFloor.w, G.prevFloor.l]);
    if (!o) return;
    G.ghost = { w: o[0], l: o[1] };
    shout('84 AGAIN!', fw(0, 4, 0).clone(), { color: '#35dc8a', size: 44 });
    if (!S.lean) staticSay(fill(lines.sameTiles, { other: `${o[0]} x ${o[1]}` }), 4200);
    sfx.play('good', { streak: 3 });
    const t0 = fenceOf(it.w, it.l), t1 = fenceOf(o[0], o[1]);
    dsay(`${it.w} x ${it.l}: fence ${t0}.  ${o[0]} x ${o[1]}: fence ${t1}.  Same ${it.w * it.l} tiles!`, 'surprised');
    await kit.after(RM ? 1500 : 2800);
    G.ghost = null;
    void my;
  }
  function nextItem(my) {
    if (isRemix) return remixSolved(my);
    G.ii++;
    if (G.ii < G.levelItems.length) return itemStart(my);
    return levelDone(my);
  }
  const levelLog = (li) => G.log.filter((r) => r.li === li && r.scored);
  async function levelDone(my) {
    ctx.progress((G.li + 1) / levels.length, `level ${G.li + 1} done`);
    const rs = levelLog(G.li);
    const firsts = rs.filter((r) => r.firstPour).length;
    const stars = !rs.length ? 3 : firsts === rs.length ? 3 : firsts * 2 >= rs.length ? 2 : 1;
    G.phase = 'card';
    if (G.li + 1 < levels.length) {
      // lean: the card carries the one count that means something for the whole level (first pours), as a chip;
      // the last floor's TILES / FENCE / FLOOR numbers stay off it
      if (S.lean) { S.instruct(''); S.voice.clear(); S.hintKey(false); for (const id of ['tiles', 'fence', 'floor']) S.hud.set(id, null); S.hud.set('first', rs.length ? `${firsts} of ${rs.length}` : null); setRail(); }
      await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: levels[G.li].name, stars: [stars, 3],
        lines: [levels[G.li].newIdea || '', rs.length && !S.lean ? { text: `Rooms paved on the first pour: ${firsts} of ${rs.length}.`, small: true } : null],
        keys: [{ key: 'space', label: 'NEXT LEVEL', primary: true }] });
      if (S.lean) S.hud.set('first', null);
      if (my !== run) return;
      G.li++;
      return levelStart(my);
    }
    finish();
  }
  const firstPours = () => G.log.filter((r) => r.scored && r.firstPour).length;
  const bestAll = () => { const ids = []; levels.forEach((lv, li) => lv.items.forEach((d, ii) => { if (d.type === 'best') ids.push(d.id || `${li + 1}.${ii + 1}`); })); return ids.length > 0 && ids.every((id) => G.bestOk[id]); };
  async function finish() {
    const my = run;
    const fp = firstPours();
    const stars = starsFor(fp, C.stars, bestAll());
    G.phase = 'done';
    if (S.lean) { S.instruct(''); S.voice.clear(); setRail(); }   // under the finish card: no stale line, balloon or keys
    S.burst(new T.Vector3(0, 5, 0), { count: 30, up: 10, speed: 9 });
    setMood('proud', 10);
    setSunrise(1);
    if (!G.completed) {
      G.completed = true;
      ctx.complete({ stars, score: fp, data: { firstPour: fp, roomsPaved: G.log.length, bestFound: bestAll() } });
    }
    await kit.cards.finish({ stars, score: fp, title: 'The park is paved by sunrise!', lines: ['A big multiplication is easy rooms added up.', stars < 2 ? 'For more stars, pave rooms on the first pour.' : stars < 3 ? 'For three stars, find the best floors in level 5 without a hint.' : 'Room after room on the first pour!'] });
    if (my !== run || !alive) return;
    // the spicy boardwalk is offered after completion
    const spicy = levels.flatMap((lv, li) => lv.items.map((d, ii) => ({ d, li, ii }))).find((x) => x.d.spicy);
    if (spicy && !G.spicyDone) {
      const k = await S.card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY!', title: 'The beach path', lines: [spicy.d.story || '', { text: 'A bonus floor: four places, four rooms.', small: true }],
        keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'right', label: 'PLAY AGAIN' }] });
      if (my !== run || !alive) return;
      if (k === 'space') { G.spicyDone = true; G.li = spicy.li; G.levelItems = [spicy.d]; G.ii = 0; G.afterSpicy = true; return itemStart(my); }
    }
    restart(my);
  }
  function restart(my) { G.li = 0; G.toyDone = true; G.log = []; G.floorsDone = 0; G.afterSpicy = false; setSunrise(0); levelStart(my); }

  // ── Static's fast way (level 4) ──
  async function staticFastWay(my) {
    const it = it0();
    G.phase = 'static';
    setRail();
    dsay('Wait… Static has a fast way?', 'surprised');   // lean: the line says it
    SP.busy = true;
    await kit.tween(SP, { sunk: 0 }, 260, 'out');
    stat.setMood('proud'); stat.hop(1.2, 400);
    if (!S.lean) staticSay('Kssh! I know a FAST way!', 2200);
    await kit.after(RM ? 200 : 900);
    // Static saws at 20 and at 10…
    for (const c of it.cuts) {
      if (my !== run) return;
      G.chalk.axis = c.axis;
      const st = stopsOf(c.axis); G.chalk.idx[c.axis] = Math.max(0, st.indexOf(c.at));
      await kit.after(RM ? 50 : 300);
      G.sawing = { axis: c.axis, at: c.at, k: 0 };
      sndSaw(RM ? 0.12 : 0.3);
      const sw = { k: 0 }; const off = S.onFrame(() => { if (G.sawing) G.sawing.k = sw.k; });
      await kit.tween(sw, { k: 1 }, RM ? 60 : 300, 'inOut'); off();
      G.sawing = null;
      G.cuts.push({ axis: c.axis, at: c.at }); rebuild(); sfx.play('snap'); shake(2);
    }
    chalk.visible = false; sawG.visible = false;
    // …and paves only the two corner rooms
    for (const ri of staticPaves(it)) {
      if (my !== run) return;
      const room = G.rooms[ri];
      const [cx, cz] = roomCenter(room);
      const p = fw(cx, PLAT + TH, cz).clone();
      await kit.tween(SP, { x: p.x, y: p.y, z: p.z }, RM ? 60 : 380, 'inOut');
      stat.hop(0.8, 260);
      room.fill = { t0: S.time, count: room.n, dur: 0.4 }; room.paved = true; room.byStatic = true; G.paving = true; counters();
      sndPour(0.3);
      await kit.after(RM ? 100 : 500);
    }
    if (my !== run) return;
    G.phase = 'pave';
    G.order = [];
    counters(); renderEq();
    const t = pavedSum();
    shout(`${fmt(t)}?`, fw(0, PLAT + 3.4, 0).clone(), { color: '#39c8ff', size: 56 });
    staticSay('Done! 200 + 15 = 215. Fast!', 2600);
    dsay(fill(lines.holes, { tiles: fmt(t) }), 'worried');   // lean: it would answer the question before it is asked
    await kit.tween(SP, { x: HOME[0], y: 0, z: HOME[2] }, RM ? 60 : 500, 'inOut');
    SP.busy = false;
    await kit.after(RM ? 300 : 900);
    if (my !== run) return;
    G.phase = 'static';
    const pick = await predictCard(it.predict);
    if (my !== run) return;
    say(pick === it.predict.answer ? lines.predictRight : lines.predictSurprise, pick === it.predict.answer ? 'proud' : 'surprised');
    shout('HOLES!', fw(0, PLAT + 3, 0).clone(), { color: '#e8112d', size: 50 });
    await kit.after(RM ? 400 : 1400);
    if (my !== run) return;
    startPave();
  }
  function predictCard(p) {
    if (S.lean) {
      // lean: no card over the floor. The question is the instruction line; the two answers are the ← and → keys.
      return new Promise((resolve) => {
        G.pred = { box: null, sel: 0, n: p.choices.length, answer: p.answer, choices: p.choices,
          done: (k) => { G.pred = null; setRail(); resolve(k); } };
        setRail();
      });
    }
    return new Promise((resolve) => {
      const box = mk('pp-pred', `<div class="pp-pred__ask">${esc(p.ask)}</div><div class="pp-pred__tiles">${p.choices.map((c, k) => `<div class="pp-tile${k === 0 ? ' is-on' : ''}" style="--c:${k ? '#ffd6d0' : '#cdf5dc'}">${esc(c)}</div>`).join('')}</div>
        <div class="pp-pred__keys"><span class="s25-key">←</span><span class="s25-key">→</span> choose <span class="s25-key">SPACE</span> pick</div>`);
      S.view.appendChild(box);
      orderEl.style.visibility = 'hidden';
      G.pred = { box, sel: 0, n: p.choices.length, answer: p.answer, done: (k) => { box.remove(); orderEl.style.visibility = ''; G.pred = null; resolve(k); } };
    });
  }
  function predKey(key) {
    const P = G.pred; if (!P) return;
    if (S.lean) {
      if (key === 'left' || key === 'right') { const k = key === 'left' ? 0 : 1; sfx.play('menuSelect'); P.done(k); }
      else S.notYet(key, { right: ['left', 'right'], shout: false });
      return;
    }
    if (key === 'left' || key === 'right') {
      P.sel = (P.sel + (key === 'right' ? 1 : -1) + P.n) % P.n;
      P.box.querySelectorAll('.pp-tile').forEach((t, k) => t.classList.toggle('is-on', k === P.sel));
      sfx.play('menuMove', { i: P.sel * 2 });
    } else if (key === 'space' || key === 'click') { sfx.play('menuSelect'); P.done(P.sel); }
  }

  // ── tiles or fence? (ask items, and the fence question of missing items) ──
  function askStart(it, my) {
    G.ask = { asks: it.asks, choices: it.choices.map(Number), answer: it.answer, tries: 0, hide: { tiles: true, fence: true }, unit: it.asks === 'fence' ? 'FENCE' : 'TILES', after: it.after, from: 'ask' };
    G.phase = 'choose'; G.sel = 0;
    dsay('Does the order want TILES or FENCE? Pick a number.', 'puzzled');
    setRail(); renderChip(); renderEq(); counters();
    palletsIn('#fff3b8', G.ask.choices);
    void my;
  }
  function fenceAsk(it) {
    G.ask = { asks: 'fence', choices: it.fence.choices.map(Number), answer: it.fence.answer, tries: 0, hide: { tiles: false, fence: true }, unit: 'FENCE', after: it.after, from: 'missing' };
    G.phase = 'choose'; G.sel = 0;
    dsay(`${it.side} by ${it.answer}. Now the fence: how much goes all the way around?`, 'puzzled');
    setRail(); counters(); renderEq();
    palletsIn('#fff3b8', G.ask.choices);
  }
  async function choosePick() {
    const my = run, A = G.ask, it = it0();
    const P = pallets[G.sel]; if (!A || !P || !P.opt) return;
    const n = P.opt.n;
    A.tries++;
    const tv = G.w * G.l, fv = fenceOf(G.w, G.l);
    const want = A.asks === 'fence' ? fv : tv;
    G.phase = 'busy';
    setRail();
    if (n === want) {
      A.hide[A.asks] = false; counters();
      sfx.play('snap'); sfx.play('good', { streak: 1 });   // tiles or fence: the right measure flips open
      flash(A.asks === 'fence' ? countFence : countTiles);
      if (A.asks === 'fence') fenceSweep(); else { const r = G.rooms[0]; r.fill = { t0: S.time, count: r.n, dur: 0.5 }; }
      G.log.push({ id: it.id, li: it.li, room: A.from, firstPour: A.tries === 1, scored: !!it.scored, tries: A.tries });
      palletsOut();
      await kit.after(RM ? 200 : 700);
      if (my !== run) return;
      G.ask = null;
      if (A.from === 'missing') { G.rooms[0].fill = { t0: S.time, count: G.rooms[0].n, dur: 0.5 }; G.rooms[0].paved = true; }
      return success(it);
    }
    // off: the other flap opens when the number was the other measure; then the model shows why
    let line;
    if (A.asks === 'fence' && n === tv) { A.hide.tiles = false; line = lines.askTiles; G.model = { room: G.rooms[0], t0: S.time, rowDur: Math.min(0.3, 1.4 / G.w) }; rowsPin.show(true); }
    else if (A.asks === 'tiles' && n === fv) { A.hide.fence = false; line = lines.askFence; fenceSweep(); }
    else if (n * 2 === fv) { line = fill(lines.askHalf, { w: G.w, l: G.l }); G.halfFence = S.time; }
    else line = A.asks === 'fence' ? 'Fence goes all the way around. Count every edge.' : 'Tiles fill the whole floor: every row.';
    counters();
    sfx.miss();
    tally.squash(0.3); setMood('puzzled', 3);
    shout('HMM?', fw(0, PLAT + 3, 0).clone(), { color: '#39c8ff', size: 44 });
    say(line, 'puzzled');
    P.gone = true; renderPallets();
    await kit.after(RM ? 900 : 2200);
    if (my !== run) return;
    G.model = null; rowsPin.show(false);
    P.gone = false;
    if (A.asks === 'fence' && n === tv) { /* tiles flap stays open: the 48 was the tiles */ }
    G.phase = 'choose';
    setRail(); renderPallets();
    flushQueue();
  }

  // ── best floors (level 5) ──
  function renderTable() {
    const it = it0();
    if (it.type !== 'best' || (S.lean && !G.locked.length)) { tableEl.style.display = 'none'; return; }
    tableEl.style.display = '';
    const rows = G.locked.map((f, k) => {
      const best = it.answer && sameFloor(f, it.answer) && G.bestFound;
      return `<div class="pp-table__r${k === G.locked.length - 1 ? ' is-new' : ''}${best ? ' is-best' : ''}"><span><b>${f[0]} x ${f[1]}</b></span><span>tiles ${f[0] * f[1]} · fence ${fenceOf(f[0], f[1])}</span></div>`;
    });
    tableEl.innerHTML = `${S.lean ? '' : '<div class="pp-table__k">FLOORS TRIED</div>'}${rows.join('') || (S.lean ? '<div class="pp-table__none">No floors yet.</div>' : '<div class="pp-table__none">Lock a floor with CLICK.</div>')}`;
  }
  async function lockFloor() {
    const my = run, it = it0();
    const tv = G.w * G.l, fv = fenceOf(G.w, G.l);
    if (it.type === 'missing') {
      if (tv !== it.tiles) { nope('click', fill(lines.wrongSize, { tiles: tv, target: it.tiles })); showRowsQuick(); return; }
      G.locked.push([G.w, G.l]);
      G.phase = 'busy';
      setRail();
      sfx.play('snap'); sfx.play('great');                // the missing side found: it locks and rings
      hitStop(60);
      shout(`${G.l} LONG!`, fw(0, PLAT + 3, 0).clone(), { color: '#8ec640', size: 50 });
      renderChip(); renderEq({ flip: true }); counters();
      say(S.lean ? `It is ${it.answer} long!` : `${it.side} x ${it.answer} = ${it.tiles}. It is ${it.answer} long!`, 'proud');   // lean: the equation board shows the sum
      await kit.after(RM ? 400 : 1200);
      if (my !== run) return;
      if (it.fence) return fenceAsk(it);
      if (it.then === 'pave') { G.item.type = 'pave'; G.item.w = it.side; G.item.l = it.answer; shout('NOW SAW IT!', fw(0, PLAT + 3, 0).clone(), { color: '#ff5068', size: 44 }); return enterSaw(my); }
      return success(it);
    }
    // best
    const okSize = it.goal === 'mostTiles' ? fv === it.fence : tv === it.tiles;
    if (!okSize) {
      nope('click', it.goal === 'mostTiles' ? fill(lines.wrongFence, { fence: fv, target: it.fence }) : fill(lines.wrongSize, { tiles: tv, target: it.tiles }));
      return;
    }
    const f = G.w <= G.l ? [G.w, G.l] : [G.l, G.w];
    if (!G.locked.some((x) => sameFloor(x, f))) G.locked.push(f);
    sfx.play('snap'); sfx.play('count', { i: G.locked.length + 2 });   // locked into the table; each new floor a step higher
    S.burst(fw(0, PLAT + 1, 0).clone(), { count: 12, up: 5 });
    if (sameFloor(f, it.answer)) {
      G.bestFound = true;
      renderTable();
      if (!G.hintsUsed) G.bestOk[it.id] = true;
      G.log.push({ id: it.id, li: it.li, room: 'best', firstPour: !G.hintsUsed, scored: false, tries: G.locked.length });
      const line = it.goal === 'mostTiles' ? fill(lines.mostTiles, { fence: it.fence, w: f[0], l: f[1] }) : fill(lines.shortest, { tiles: it.tiles, w: f[0], l: f[1] });
      shout('BEST!', fw(0, PLAT + 3, 0).clone(), { color: '#8ec640', size: 54 }); sfx.play('great', { at: now() + 0.12 });
      say(line, 'proud');
      G.phase = 'busy';
      setRail();
      await kit.after(RM ? 600 : 1600);
      if (my !== run) return;
      fenceSweep();
      return success(Object.assign({}, it, { after: G.locked.length >= (it.floors || []).length ? it.after : `${line} ${it.after || ''}` }));
    }
    renderTable();
    say(fill(lines.tryAnother, { goal: it.goal === 'mostTiles' ? 'more tiles' : 'a shorter fence' }), 'puzzled');
  }
  function showRowsQuick() { G.model = { room: G.rooms[0], t0: S.time, rowDur: Math.min(0.25, 1.2 / G.w) }; rowsPin.show(true); const m = G.model; kit.after(G.w * m.rowDur * 1000 + 700, () => { if (G.model === m) { G.model = null; rowsPin.show(false); } }); }

  // ── input ──
  const ARROWS = ['up', 'down', 'left', 'right'];
  function canAct() { return ['toy', 'stretch', 'ready', 'saw', 'pave', 'choose', 'maker'].includes(G.phase) && !S.cardOpen && !G.pred; }
  function okGuided(key) {
    const it = it0();
    if (!it.guided || G.phase === 'toy') return true;
    const want = wantKey();
    if (key === want) return true;
    if (G.phase === 'saw' && want && ARROWS.includes(key) && ARROWS.includes(want)) {
      const ax = (k) => (k === 'left' || k === 'right' ? 'l' : 'w');
      if (ax(key) === ax(want) && G.chalk.axis !== ax(want)) return true;   // either arrow turns the chalk
    }
    if (G.phase === 'pave' && (key === 'left' || key === 'right') && want !== 'click') return true;
    return false;
  }
  function onKey(key, repeat) {
    if (G.pred) { if (!repeat) predKey(key); return; }
    if (G.phase === 'maker' && !S.cardOpen) return makerKey(key, repeat);
    if (!canAct()) {
      if (!repeat && (G.phase === 'busy' || G.phase === 'busyPave') && G.queue.length < 3 && !S.cardOpen) G.queue.push(key);
      return;
    }
    G.idle = 0;
    if (!okGuided(key)) { if (!repeat) nope(key); return; }
    const ph = G.phase, it = it0();
    if (ph === 'toy' || ph === 'stretch' || ph === 'ready') {
      if (ARROWS.includes(key)) return stretch(key, repeat);
      if (repeat) return;
      if (key === 'space') { if (ph === 'ready') return enterSaw(run); return nope(key, it.type === 'pave' ? (S.lean ? 'Make it the right size first.' : 'Stretch it to the order first.') : null); }
      if (key === 'click') { if (it.type === 'best' || it.type === 'missing') return lockFloor(); if (ph === 'ready') return enterSaw(run); return nope(key); }
    } else if (ph === 'saw') {
      if (ARROWS.includes(key)) return chalkMove(key, repeat);
      if (repeat) return;
      if (key === 'space') return sawCut();
      if (key === 'click') return doneSawing();
    } else if (ph === 'pave') {
      if (repeat) return;
      if (key === 'left' || key === 'right') return selectPallet(key === 'right' ? 1 : -1);
      if (key === 'click') return pour();
      return nope(key);
    } else if (ph === 'choose') {
      if (repeat) return;
      if (key === 'left' || key === 'right') return selectPallet(key === 'right' ? 1 : -1);
      if (key === 'click' || key === 'space') return choosePick();
      return nope(key);
    }
  }
  // A wrong press still answers (playtest 2): boing + wobble, a one-line nudge at the right control,
  // and after 2 misses in this step Static points (hint rung 1).
  const KEY_WORD = { up: '↑ WIDER', down: '↓ NARROWER', left: '← SHORTER', right: '→ LONGER', space: 'SPACE: SAW', click: 'CLICK' };
  function nope(key, text) {
    tally.squash(0.15);
    const it = it0();
    const want = G.phase === 'toy' ? null : wantKey();
    S.notYet(key, { right: want });
    if (!text && want && S.lean) {
      // lean: never name keys (the right key flashes in the bar); only the stretch step gets a word
      // a guided arrow step: name the side that is still short, in the bar's own word (WIDER first!)
      // (ready: the floor IS the right size, so no line; the glowing SAW is the pointer)
      if (G.phase === 'stretch' && it.guided && ARROWS.includes(want)) text = `${railWord(want)} first!`;
      else if (G.phase === 'stretch') text = 'Not yet! Make it the right size first.';
    } else if (!text && want) {
      const word = want === 'click' ? (G.phase === 'pave' || G.phase === 'choose' ? 'CLICK: PAVE' : 'CLICK') : KEY_WORD[want];
      text = `Not yet! ${G.phase === 'stretch' || G.phase === 'ready' ? 'Match the order first.' : 'One step at a time.'} Next: ${word}.`;
    }
    if (!text && G.phase === 'toy' && !S.lean) text = 'Arrows stretch the floor! SAW and PAVE come next.';   // lean: only the arrows are on the bar
    if (text) say(text, 'puzzled');
    if (G.phase !== 'toy' && it && it.type !== 'toy') {
      G.nopes = (G.nopes || 0) + 1;
      if (G.nopes >= 2 && G.rung < 1 && !G.noHints) { G.rung = 1; G.rungAt = kit.time; staticPoint(); }
    }
  }
  const railWord = (k) => { const b = railBtn(k), l = b && b.querySelector('.s25-tool__label'); const t = l ? l.textContent.trim() : ''; return t ? t[0] + t.slice(1).toLowerCase() : 'This way'; };
  function flushQueue() {
    const q = G.queue.splice(0);
    q.forEach((k, i) => kit.after(i * 60, () => onKey(k)));
  }
  // holds: after 400 ms the arrows repeat at holdRepeatPerSecond (stretch, chalk and the maker)
  function stepHold() {
    const H = G.hold;
    if (!H) return;
    if (!keys.isDown(H.key) || S.cardOpen) { G.hold = null; return; }
    const holdable = ['toy', 'stretch', 'ready', 'saw', 'maker'].includes(G.phase);
    if (!holdable) return;
    const rate = grid.holdRepeatPerSecond || 6;
    let n = 0;
    while (kit.time >= H.next && n++ < 3) { H.next += 1 / rate; onKey(H.key, true); }
  }
  const offs = [];
  for (const k of ['up', 'down', 'left', 'right', 'space', 'click']) {
    offs.push(keys.on(k, () => {
      if (ARROWS.includes(k)) G.hold = { key: k, next: kit.time + 0.4 };
      onKey(k, false);
    }));
  }
  offs.push(keys.on('f', () => onHint()));

  // ── what the next right key is (guided glow, the bot) ──
  function wantKey(botMiss) {
    const it = it0(); if (!it || G.pred) return null;
    const toward = (tw, tl) => (G.w < tw ? 'up' : G.w > tw ? 'down' : G.l < tl ? 'right' : G.l > tl ? 'left' : null);
    if (G.phase === 'stretch' || G.phase === 'ready') {
      if (it.type === 'best') { const nx = (it.floors || []).find((f) => !G.locked.some((x) => sameFloor(x, f))) || it.answer; return toward(nx[0], nx[1]) || 'click'; }
      if (it.type === 'missing') return G.l < it.answer ? 'right' : G.l > it.answer ? 'left' : 'click';
      const k = toward(it.w, it.l);
      return k || (G.phase === 'ready' ? 'space' : null);
    }
    if (G.phase === 'saw') {
      const need = (it.cuts || []).find((c) => !G.cuts.some((x) => x.axis === c.axis && x.at === c.at));
      if (!need) return 'click';
      if (G.chalk.axis !== need.axis) return need.axis === 'l' ? 'right' : 'down';
      const st = stopsOf(need.axis), want = st.indexOf(need.at), have = G.chalk.idx[need.axis];
      if (have < want) return need.axis === 'l' ? 'right' : 'down';
      if (have > want) return need.axis === 'l' ? 'left' : 'up';
      return 'space';
    }
    if (G.phase === 'pave') {
      let target = G.opts.findIndex((o) => o.kind === 'answer');
      if (botMiss) { const m = G.opts.findIndex((o) => o.kind === 'addSides'); if (m >= 0) target = m; }
      return G.sel === target ? 'click' : 'right';
    }
    if (G.phase === 'choose' && G.ask) {
      let target = pallets.findIndex((P) => P.opt && P.opt.n === G.ask.choices[G.ask.answer]);
      if (botMiss) target = (target + 1) % 3;
      return G.sel === target ? 'click' : 'right';
    }
    return null;
  }

  // ── hints (F): Static's four rungs ──
  const ladderKey = () => {
    const it = it0();
    if (G.phase === 'saw') return 'saw';
    if (G.phase === 'pave') return 'pave';
    if (G.phase === 'choose') return 'ask';
    if (it.type === 'best') return 'best';
    if (it.type === 'missing') return 'missing';
    return 'stretch';
  };
  async function staticPoint() {
    const it = it0(); if (!it || SP.busy) return;
    if (kit.settings.readAloud && it.story) sfx.say(it.story);
    const lk = ladderKey();
    SP.busy = true;
    await kit.tween(SP, { sunk: 0 }, 200, 'out');
    stat.setMood('surprised');
    const go = (lx, lz, ms = 360) => { const p = fw(lx, PLAT + TH, lz).clone(); return kit.tween(SP, { x: p.x, y: p.y, z: p.z }, RM ? 60 : ms, 'inOut'); };
    const hw = FL.Ld / 2, hh = FL.W / 2;
    staticSay(['Psst! Look here!', 'Watch me!', 'Over here!'][G.rung % 3], 2400);
    if (lk === 'stretch' || lk === 'ask') { for (const [x, z] of [[-hw, hh], [hw, hh], [hw, -hh], [-hw, -hh], [-hw, hh]]) await go(x, z, 300); if (lk === 'ask') await go(0, 0); }
    else if (lk === 'saw') {
      const need = (it.cuts || [])[G.cuts.length] || (it.cuts || [])[0] || { axis: 'l', at: 10 };
      if (need.axis === 'l') await go(G.lay.D(need.at) - FL.Ld / 2, hh); else await go(hw, need.at - FL.W / 2);
      stat.hop(1, 300); await kit.after(300); stat.hop(1, 300);
    } else if (lk === 'pave' && G.cur >= 0) { const [cx, cz] = roomCenter(G.rooms[G.cur]); await go(cx, cz); stat.squash(0.45); await kit.after(900); }
    else if (lk === 'missing') { await go(-hw, 0); stat.hop(0.8); await kit.after(600); }
    else { stat.hop(1); await kit.after(600); }
    await kit.after(500);
    SP.busy = false;
    stat.setMood('happy');
    moveStatic();
  }
  function onHint() {
    if (G.phase === 'toy') { say(S.lean ? 'Make it wide, then long. Watch TILES and FENCE!' : 'Arrows stretch the floor. Watch TILES and FENCE!', 'happy'); return; }
    if (G.phase === 'maker') { staticSay(S.lean ? 'Pick a number with more than one floor.' : 'Pick with ← →. SPACE sets it.', 2400); return; }
    if (!canAct() || !G.item) return;
    if (G.noHints) { staticSay('This one is all yours!', 2000); return; }
    if (G.rung > 0 && kit.time - G.rungAt < 4) { stat.squash(0.3); staticSay('Wait for it…', 1200); return; }
    const lk = ladderKey();
    const lad = hintsCfg[lk] || [];
    if (G.rung >= 4) { staticSay(lad[3] || '', 3500); return; }
    G.rung++; G.rungAt = kit.time; G.hintsUsed++;
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(lad[1] || '', 6500);
    else if (G.rung === 3) showInset(lk, lad[2] || '');
    else { staticSay(lad[3] || '', 6000); staticDoesOne(lk); }
  }
  async function staticDoesOne(lk) {
    // rung 4: Static does one move and you finish; the next item is done alone
    const it = it0(), my = run;
    G.noHintsNext = true;
    await kit.after(600);
    if (my !== run || G.item !== it) return;
    stat.hop(1.0);
    if (lk === 'stretch' && G.phase === 'stretch') { while (G.item === it && G.w !== it.w && G.phase === 'stretch') { stretch(G.w < it.w ? 'up' : 'down', true); await kit.after(140); } }
    else if (lk === 'missing' && G.phase === 'stretch') { while (G.item === it && G.l !== it.answer - 1 && G.phase === 'stretch') { stretch(G.l < it.answer - 1 ? 'right' : 'left', true); await kit.after(140); } }
    else if (lk === 'saw' && G.phase === 'saw') {
      const need = (it.cuts || []).find((c) => !G.cuts.some((x) => x.axis === c.axis && x.at === c.at));
      if (need) { G.chalk.axis = need.axis; G.chalk.idx[need.axis] = Math.max(0, stopsOf(need.axis).indexOf(need.at)); chalkPop = 1; sfx.play('spark', { combo: 1, gain: 0.8 }); }
    } else if (lk === 'pave' && G.phase === 'pave') {
      const k = pallets.findIndex((P) => P.opt && !P.gone && P.opt.kind !== 'answer');
      if (k >= 0) { pallets[k].gone = true; pallets[k].pin.show(false); kit.tween(pallets[k], { x: PX + 10 }, 300, 'in'); if (G.sel === k) selectPallet(1); renderPallets(); }
    } else if (lk === 'ask' && G.ask) { flash(G.ask.asks === 'fence' ? countFence : countTiles); (G.ask.asks === 'fence' ? countFence : countTiles).classList.add('is-glow'); kit.after(3000, () => countTiles.classList.remove('is-glow') || countFence.classList.remove('is-glow')); }
    else if (lk === 'best' && G.phase === 'stretch') {
      const nx = (it.floors || []).find((f) => !G.locked.some((x) => sameFloor(x, f)) && !sameFloor(f, it.answer));
      if (nx) { G.w = nx[0]; G.l = nx[1]; rebuild(); counters(); lockFloor(); }
    }
    guideGlow();
  }
  function showInset(lk, text) {
    hideHelp();
    const box = mk('pp-inset', '<div class="pp-inset__k">TALLY SHOWS YOU</div><div class="pp-inset__t"></div><div class="pp-inset__g"></div><div class="pp-inset__l"></div>');
    box.querySelector('.pp-inset__t').textContent = text || '';
    const gEl = box.querySelector('.pp-inset__g'), lEl = box.querySelector('.pp-inset__l');
    S.view.appendChild(box);
    G.inset = box;
    // lean: the worked example is the one box that holds the floor (one fixed slot, top right); balloons wait for it
    // (bottom left: the TILES and FENCE board steps aside while it is up, so Tally and the pills stay in view)
    const board = (on) => { for (const el of S.lean ? [measEl] : [countTiles, countFence]) el.style.visibility = on ? '' : 'hidden'; };
    if (S.lean) S.voice.say('inset', { hold: true, on: () => { box.style.display = ''; board(false); }, off: () => { box.style.display = 'none'; board(true); } });
    // frames: [w, l, cutAt, litRows, label, two colors?]
    const F = {
      stretch: [[1, 1, 0, 0, '1 x 1'], [2, 1, 0, 0, 'wider: 2 x 1'], [2, 2, 0, 0, 'longer: 2 x 2'], [2, 3, 0, 0, 'longer: 2 x 3 = 6 tiles']],
      saw: [[5, 12, 0, 0, '5 x 12'], [5, 12, 10, 0, 'saw at 10'], [5, 12, 10, 0, '5 x 10 = 50 and 5 x 2 = 10']],
      pave: [[3, 10, 0, 1, '1 row of 10'], [3, 10, 0, 2, '2 rows of 10'], [3, 10, 0, 3, '3 rows of 10 = 30']],
      ask: [[2, 3, 0, 0, 'fence: 2 + 3 + 2 + 3 = 10'], [2, 3, 0, 2, 'tiles: 2 rows of 3 = 6']],
      best: [[1, 12, 0, 0, '1 x 12: fence 26'], [3, 4, 0, 0, '3 x 4: fence 14']],
      missing: [[4, 1, 0, 0, '4 tiles'], [4, 2, 0, 0, '8'], [4, 3, 0, 0, '12'], [4, 4, 0, 0, '16'], [4, 5, 0, 0, '20: five long']],
    }[lk] || [];
    let k = 0;
    const stop = kit.every(1000, () => {
      if (G.inset !== box) { stop(); return; }
      const f = F[Math.min(k, F.length - 1)];
      if (!f) { stop(); return; }
      const [w, l, cut, lit, label] = f;
      gEl.style.gridTemplateColumns = `repeat(${l}, ${S.lean ? 16 : 20}px)`;
      let html = '';
      for (let r = 0; r < w; r++) for (let c = 0; c < l; c++) html += `<span class="${cut ? (c < cut ? 'is-a' : 'is-b') : ''}${r < lit ? ' is-lit' : ''}${cut && c === cut - 1 ? ' is-cut' : ''}"></span>`;
      gEl.innerHTML = html; lEl.textContent = label;
      sfx.play('menuMove', { i: k % 5, gain: 0.45 });
      k++;
      if (k > F.length + 6) { stop(); hideHelp(); }
    });
  }
  function hideHelp() { if (G.inset) { G.inset.remove(); G.inset = null; if (S.lean) S.voice.hide('inset'); } }

  // ── Static: hides in a crack of the next unpaved room ──
  function moveStatic() {
    if (SP.busy) return;
    const left = G.phase === 'pave' || G.phase === 'busyPave' ? G.order.filter((i) => !G.rooms[i].paved && i !== G.cur) : [];
    const target = left.length ? G.rooms[left[left.length - 1]] : null;
    if (target) { const [cx, cz] = roomCenter(target); const p = fw(cx + 0.3, PLAT + TH, cz + 0.2); SP.home = [p.x, p.y, p.z]; }
    else SP.home = HOME;
  }

  // ── remix: Bowl maker ──
  async function remixStart(my) {
    hud.title(`${qTitle} · Bowl maker`);
    hud.level(1, 1);
    S.hud.set('floor', null);
    const saved = ctx.store.get(remixCfg.saveKey, []) || [];
    G.phase = 'card';
    const k = await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: 'Bowl maker', lines: [remixCfg.ask || 'Design a bowl for a friend.', { text: S.lean ? 'Pick how many tiles, then save your bowl.' : 'Pick a number of tiles with ← →. SPACE sets it.', small: true },
      saved.length ? { text: `Saved bowls: ${saved.length}.`, small: true } : null],
    keys: [{ key: 'space', label: 'MAKE ONE', primary: true }].concat(saved.length ? [{ key: 'right', label: "PLAY A FRIEND'S" }] : []) });
    if (my !== run) return;
    if (k === 'right' && saved.length) return playBowl(my, saved[0].tiles);
    maker();
  }
  function maker() {
    G.phase = 'maker'; G.item = { type: 'maker', li: 0, ii: 0, id: 'maker' };
    G.maker = G.maker || { n: 24 };
    G.cuts = []; G.rooms = []; G.ask = null;
    palletsOut(true); tableEl.style.display = 'none';
    setOrder('<b>Bowl maker:</b> pick how many tiles your bowl needs.');
    if (!G.makerEl) { G.makerEl = mk('pp-maker'); S.view.appendChild(G.makerEl); }
    G.makerEl.style.display = '';
    S.hud.set('floor', null);
    say('Pick how many tiles. More than one floor should fit!', 'happy');
    setRail(); renderEq();
    makerRender();
  }
  function makerRender() {
    const M = G.maker, fl = remixFloors(M.n, C);
    const b = bestFloors(M.n, 'shortestFence', C).best;
    if (b) { G.w = b[0]; G.l = b[1]; } else { G.w = 1; G.l = Math.min(grid.maxL, M.n); }
    rebuild(); counters();
    G.makerEl.classList.toggle('is-bad', fl.length < 2);
    G.makerEl.innerHTML = `<div class="pp-maker__k">TILES IN THE BOWL</div><div class="pp-maker__n">${S.lean ? M.n : `<span class="s25-key">←</span>${M.n}<span class="s25-key">→</span>`}</div>
      ${fl.length >= 2 ? `<div class="pp-maker__k">FLOORS THAT FIT: ${fl.length}</div><div class="pp-maker__chips">${fl.map((f) => `<span>${f[0]} x ${f[1]}</span>`).join('')}</div>` : `<div class="pp-maker__none">${fl.length ? 'Only one floor fits. Pick a number with more floors.' : 'No floor fits in the park. Pick another number.'}</div>`}`;
    renderChip();
  }
  function makerKey(key, repeat) {
    const M = G.maker; if (!M) return;
    const d = key === 'right' ? 1 : key === 'left' ? -1 : 0;
    if (d) {
      const lo = (remixCfg.tiles && remixCfg.tiles.min) || 12, hi = (remixCfg.tiles && remixCfg.tiles.max) || 100;
      M.n = Math.max(lo, Math.min(hi, M.n + d));
      sfx.play('count', { i: M.n % 11, gain: 0.6 });
      makerRender();
      return;
    }
    if (repeat || (key !== 'space' && key !== 'click')) return;
    const fl = remixFloors(M.n, C);
    if (fl.length < 2) { nope(key, fl.length ? 'Only one floor fits. Pick a number with more floors.' : 'No floor fits in the park. Pick another number.'); return; }
    makeCard();
  }
  async function makeCard() {
    const n = G.maker.n, my = run;
    const saved = (ctx.store.get(remixCfg.saveKey, []) || []).filter((x) => x && x.tiles !== n);
    saved.unshift({ tiles: n });
    ctx.store.set(remixCfg.saveKey, saved.slice(0, remixCfg.maxSaved || 5));
    S.burst(new T.Vector3(0, 5, 0), { count: 20 });       // the card that follows has its sound
    G.makerEl.style.display = 'none';
    G.phase = 'card';
    const fl = remixFloors(n, C);
    const k = await S.card({ kind: 'bowlCard', kicker: S.lean ? null : 'BOWL SAVED', title: `${n} tiles`, lines: [`A friend finds the floor with the least fence. ${fl.length} floors fit.`, { text: 'Floors: ' + fl.map((f) => `${f[0]} x ${f[1]}`).join(', '), small: true }],
      keys: [{ key: 'space', label: 'PLAY IT', primary: true }, { key: 'right', label: 'MAKE ANOTHER' }] });
    if (my !== run) return;
    if (k === 'right') return maker();
    playBowl(my, n);
  }
  function playBowl(my, n) {
    if (G.makerEl) G.makerEl.style.display = 'none';
    const def = remixItem(n, C);
    G.levelItems = [def]; G.ii = 0; G.li = 0;
    itemStart(my, { def });
  }
  async function remixSolved(my) {
    if (!G.completed) { G.completed = true; ctx.progress(1, 'friend bowl paved'); ctx.complete({ stars: 3, score: 1, data: { remix: true } }); }
    await kit.after(200);
    if (my !== run) return;
    maker();
  }

  // ── per-frame: the floor ──
  const _c = new T.Color();
  function cellColor(cell, t) {
    const ph = G.phase, room = cell.room;
    if (ph === 'toy') return TOY_COL[(cell.row + cell.ci) % TOY_COL.length];
    if (!room) return PLAN_COL[(cell.row + cell.ci) % 2];
    const M = G.model;
    if (room.fill) {
      const f = room.fill, n = Math.max(1, room.n);
      const due = f.t0 + (cell.k / n) * f.dur;
      if (cell.k < f.count && t >= due) return room.color;
    }
    if (M && M.room === room) {
      const lit = Math.floor((t - M.t0) / M.rowDur);
      if (cell.row - room.y <= lit) return LIT;
    }
    if (room.paved) return room.color;
    if (ph === 'pave' || ph === 'busyPave' || ph === 'static' || (G.cuts.length && ph === 'busy' && G.cur >= 0)) {
      if (room.i === G.cur && ph !== 'static') return mix(CONCRETE[0], '#1a9fd6', 0.35 + 0.35 * Math.sin(t * 5));
      return CONCRETE[(cell.row + cell.ci) % 3];
    }
    if (ph === 'saw' && G.chalk) {
      const ax = G.chalk.axis, at = chalkAt(ax);
      if (at != null) {
        const before = ax === 'l' ? cell.c.real < at : cell.row < at;
        const part = before ? at : (ax === 'l' ? G.l : G.w) - at;
        const inRoom = ax === 'l' ? (room.x < at && room.x + room.l > at) : (room.y < at && room.y + room.w > at);
        if (inRoom && part % 10 === 0) return (cell.row + cell.ci) % 2 ? '#ffe566' : '#fff3b8';
      }
    }
    if (G.cuts.length && G.rooms.length > 1) return (cell.row + cell.ci) % 2 ? room.tint : mix(room.tint, '#ffffff', 0.35);
    if (G.ghost) return PLAN_COL[(cell.row + cell.ci) % 2];
    return PLAN_COL[(cell.row + cell.ci) % 2];
  }
  function renderFloor(dt, t) {
    // drawn size eases toward the floor's real size; the dough spring wobbles it
    const k = Math.min(1, dt * 11);
    FL.s += (TGT.s - FL.s) * Math.min(1, dt * 6); FL.Ld += (TGT.Ld - FL.Ld) * k; FL.W += (TGT.W - FL.W) * k;
    if (RM) { FL.s = TGT.s; FL.Ld = TGT.Ld; FL.W = TGT.W; }
    const D = G.dough;
    D.vx += (-160 * D.qx - 11 * D.vx) * dt; D.qx += D.vx * dt; D.vz += (-160 * D.qz - 11 * D.vz) * dt; D.qz += D.vz * dt;
    const qx = RM ? 0 : Math.max(-0.12, Math.min(0.12, D.qx * 0.08)), qz = RM ? 0 : Math.max(-0.12, Math.min(0.12, D.qz * 0.08));
    FG.scale.set(FL.s * (1 + qx), FL.s * (1 - (qx + qz) * 0.8), FL.s * (1 + qz));
    FG.position.set(CX + FL.off * (FL.off < 0 ? 0 : 46), FL.off < 0 ? -FL.off * 9 : 0, CZ);
    const Ld = FL.Ld, W = FL.W, hl = Ld / 2, hw = W / 2;
    // platform, skirt, coping
    skirt.scale.set(Ld + 2.1, PLAT * 0.55, W + 2.1); skirt.position.set(0, PLAT * 0.275, 0);
    plat.scale.set(Ld + 1.5, PLAT, W + 1.5); plat.position.set(0, PLAT / 2, 0);
    coping.scale.set(Ld + 1.62, 0.1, W + 1.62); coping.position.set(0, PLAT - 0.04, 0);
    // tiles
    let n = 0;
    const popRow = G.pop.rows, popCol = G.pop.cols;
    const colPop = (ci) => { const tt = popCol[ci - (G.lay.cols.length - popCol.length)]; return tt == null ? 0 : tt; };
    for (const cell of G.cells) {
      if (n >= MAXT) break;
      const c = cell.c;
      const x = c.d0 + c.dw / 2 - hl, z = cell.row + 0.5 - hw;
      let y = PLAT + TH / 2, sx = (c.dw - 0.08) / 0.92, sc = 1, rx = 0, rz = 0;
      // pop-in for a new row / column (40 ms per tile, capped at 300 ms)
      const tp = Math.max(popRow[cell.row] || 0, colPop(cell.ci));
      if (tp && !RM) {
        const delay = Math.min(0.3, (cell.ci + cell.row) * 0.04 * 0.5);
        const a = (kit.time - tp - delay) / 0.22;
        if (a < 0) sc = 0.01; else if (a < 1) { sc = Math.sin(a * Math.PI * 0.75) / Math.sin(Math.PI * 0.75) * (a < 1 ? 1 : 1); y += (1 - a) * 0.6; }
      }
      const col = cellColor(cell, t);
      const room = cell.room;
      // tiles drop in when a room is paved
      if (room && room.fill && !RM) {
        const f = room.fill, due = f.t0 + (cell.k / Math.max(1, room.n)) * f.dur;
        if (cell.k < f.count && t >= due && t < due + 0.16) y += (1 - (t - due) / 0.16) * 1.6;
      }
      // cracked concrete: unpaved tiles in the pave phase sit a little crooked
      if (col === CONCRETE[0] || col === CONCRETE[1] || col === CONCRETE[2]) { rx = (cell.jit - 0.5) * 0.09; rz = ((cell.jit * 7) % 1 - 0.5) * 0.09; y -= 0.04; }
      tiles.set(n++, x, y, z, sx * sc, sc, sc, 0, col, rx, rz);
    }
    tiles.count(n); tiles.commit();
    // tile mountain (too many)
    let nm = 0;
    if (G.mount) {
      const M = G.mount;
      const layers = [[3, 3], [2, 2], [2, 1], [1, 1]];
      let placed = 0;
      for (let L = 0; L < layers.length && placed < M.n; L++) {
        const [a, b] = layers[L];
        for (let i = 0; i < a && placed < M.n; i++) for (let j = 0; j < b && placed < M.n; j++) {
          const wob = RM ? 0 : Math.sin(t * 9 + placed) * 0.08 * (1 + L * 0.6);
          const sx2 = M.cx + (i - (a - 1) / 2) * 0.8 + M.slide * 14 + wob * L, sz2 = M.cz + (j - (b - 1) / 2) * 0.8;
          mount3.set(nm++, sx2, PLAT + TH * 1.5 + L * TH * 1.9 + 0.02 + Math.abs(wob), sz2, 1, 1, 1, placed * 0.7, M.col, 0.25 * Math.sin(placed * 1.7) + wob, 0.25 * Math.cos(placed * 2.3));
          placed++;
        }
      }
      // the rest spill in a ring
      for (; placed < M.n && nm < 60; placed++) { const a = placed * 2.4; mount3.set(nm++, M.cx + Math.cos(a) * 1.9 + M.slide * 14, PLAT + TH * 1.5 + 0.02, M.cz + Math.sin(a) * 1.4, 1, 1, 1, a, M.col, 0.2); }
    }
    mount3.count(nm); mount3.commit();
    // kerfs (saw cuts) and the live chalk line
    let nk = 0;
    for (const cut of G.cuts) {
      if (cut.axis === 'l') kerfs.set(nk++, G.lay.D(cut.at) - hl, PLAT + TH + 0.02, 0, 0.12, 0.06, W + 0.3);
      else kerfs.set(nk++, 0, PLAT + TH + 0.02, cut.at - hw, Ld + 0.3, 0.06, 0.12);
    }
    kerfs.count(nk); kerfs.commit();
    chalkPop = Math.max(0, chalkPop - dt * 3);
    if (chalk.visible || G.sawing) {
      const ax = G.sawing ? G.sawing.axis : G.chalk.axis;
      const at = G.sawing ? G.sawing.at : chalkAt(ax);
      const pulse = 1 + chalkPop * 0.8 + (RM ? 0 : Math.sin(t * 6) * 0.15);
      chalk.visible = true;
      if (ax === 'l') { const x = G.lay.D(at) - hl; chalk.scale.set(0.16 * pulse, 0.05, W + 0.6); chalk.position.set(x, PLAT + TH + 0.06, 0); sawG.position.set(x, PLAT + TH + 0.65, G.sawing ? hw + 0.6 - (W + 1.2) * G.sawing.k : hw + 0.7); sawG.rotation.y = Math.PI / 2; }
      else { const z = at - hw; chalk.scale.set(Ld + 0.6, 0.05, 0.16 * pulse); chalk.position.set(0, PLAT + TH + 0.06, z); sawG.position.set(G.sawing ? -hl - 0.6 + (Ld + 1.2) * G.sawing.k : -hl - 0.7, PLAT + TH + 0.65, z); sawG.rotation.y = 0; }
      blade.rotation.y = G.sawing ? t * 40 : t * 2;
      sawG.visible = true;
      // the chalk pill shows the split: 10 + 4
      const total = ax === 'l' ? G.l : G.w;
      const a = at, b = total - at;
      const tag = (v) => `<i class="${v % 10 === 0 ? 'is-ten' : ''}">${fmt(v)}</i>`;
      const html = `${tag(a)}+${tag(b)}`;
      if (chalkPin.lastH !== html) { chalkPin.set(html, true); chalkPin.lastH = html; }
      if (ax === 'l') chalkPin.v.copy(fw(G.lay.D(at) - hl, PLAT + TH, hw + 1.05)); else chalkPin.v.copy(fw(hl + 1.0, PLAT + TH, at - hw));
      chalkPin.o.anchor = ax === 'l' ? 'top' : 'left';
      chalkPin.show(G.phase === 'saw' || !!G.sawing);
    } else chalkPin.show(false);
    if (!G.sawing && G.phase !== 'saw') { chalk.visible = false; sawG.visible = false; }
    // room borders: gold for easy rooms, white for the rest; the current room pulses
    let ne = 0;
    if (G.cuts.length && G.phase !== 'toy') {
      for (const r of G.rooms) {
        const x0 = G.lay.D(r.x) - hl, x1 = G.lay.D(r.x + r.l) - hl, z0 = r.y - hw, z1 = r.y + r.w - hw;
        const easy = isEasy(r), cur = r.i === G.cur && (G.phase === 'pave' || G.phase === 'busyPave');
        const col = cur ? mix('#ffffff', '#ffd21a', 0.5 + 0.5 * Math.sin(t * 6)) : easy ? GOLD : '#ffffff';
        const th = easy || cur ? 0.16 : 0.08, y = PLAT + TH + 0.05, i = 0.1;
        edges.set(ne++, (x0 + x1) / 2, y, z0 + i, x1 - x0 - 2 * i, 0.05, th, 0, col);
        edges.set(ne++, (x0 + x1) / 2, y, z1 - i, x1 - x0 - 2 * i, 0.05, th, 0, col);
        edges.set(ne++, x0 + i, y, (z0 + z1) / 2, th, 0.05, z1 - z0 - 2 * i, 0, col);
        edges.set(ne++, x1 - i, y, (z0 + z1) / 2, th, 0.05, z1 - z0 - 2 * i, 0, col);
      }
    }
    // the ghost of the compared floor (level 2 twist): its outline over this one
    if (G.ghost) {
      const gl = G.ghost.l, gw = G.ghost.w, y = PLAT + TH + 0.3 + (RM ? 0 : Math.sin(t * 3) * 0.08);
      const col = '#39c8ff';
      edges.set(ne++, 0, y, -gw / 2, gl, 0.1, 0.18, 0, col); edges.set(ne++, 0, y, gw / 2, gl, 0.1, 0.18, 0, col);
      edges.set(ne++, -gl / 2, y, 0, 0.18, 0.1, gw, 0, col); edges.set(ne++, gl / 2, y, 0, 0.18, 0.1, gw, 0, col);
    }
    edges.count(ne); edges.commit();
    // break marks on the boardwalk: a white zig-zag across each gap
    let nb = 0;
    for (const c of G.lay.cols) {
      if (!c.gap) continue;
      const xm = c.d0 + c.dw / 2 - hl;
      for (let r = 0; r < G.w * 2 && nb < 140; r++) { const z = -hw + (r + 0.5) * 0.5; breaks.set(nb++, xm + (r % 2 ? 0.14 : -0.14), PLAT + TH + 0.04, z, 1, 1, 1, r % 2 ? 0.9 : -0.9); }
    }
    breaks.count(nb); breaks.commit();
    // the fence: a post at every tile corner on the lip, a rail on every tile edge (fence = perimeter)
    let np = 0, nr = 0;
    const off = 0.45, py = PLAT + 0.31;
    const sweepK = G.fenceT != null ? (t - G.fenceT) / 1.2 : 9;
    const perim = 2 * (G.lay.cols.length + G.w);
    const postCol = (idx, x, z) => {
      const lit = sweepK >= 0 && sweepK <= 1.3 && idx / perim <= sweepK;
      const half = G.halfFence != null && t - G.halfFence < 2.2 && (idx < perim / 2);
      return lit || half ? '#ffd21a' : '#ffffff';
    };
    const fp = (x, z, idx) => { if (np < 170) posts.set(np++, x, py + (sweepK >= 0 && sweepK <= 1.3 && Math.abs(idx / perim - sweepK) < 0.04 && !RM ? 0.25 : 0), z, 1, 1, 1, 0, postCol(idx, x, z)); };
    const fr = (x, z, len, rot, idx) => { if (nr < 170) rails.set(nr++, x, py + 0.12, z, len, 1, 1, rot, postCol(idx, x, z) === '#ffd21a' ? '#ffd21a' : '#ffffff'); };
    let idx = 0;
    const xs = [0]; for (const c of G.lay.cols) xs.push(c.d0 + c.dw);
    // top edge (left → right), right edge (top → bottom), bottom edge (right → left), left edge (bottom → top)
    for (let i = 0; i < xs.length; i++) { fp(xs[i] - hl, -hw - off, idx); if (i) fr((xs[i] + xs[i - 1]) / 2 - hl, -hw - off, xs[i] - xs[i - 1], 0, idx); idx++; }
    for (let r = 1; r <= G.w; r++) { fp(hl + off, r - hw, idx); fr(hl + off, r - 0.5 - hw, 1, Math.PI / 2, idx); idx++; }
    for (let i = xs.length - 2; i >= 0; i--) { fp(xs[i] - hl, hw + off, idx); fr((xs[i] + xs[i + 1]) / 2 - hl, hw + off, xs[i + 1] - xs[i], 0, idx); idx++; }
    for (let r = G.w - 1; r >= 1; r--) { fp(-hl - off, r - hw, idx); fr(-hl - off, r + 0.5 - hw, 1, Math.PI / 2, idx); idx++; }
    fr(-hl - off, 0.5 - hw, 1, Math.PI / 2, idx);
    posts.count(np); posts.commit(); rails.count(nr); rails.commit();
    FG.updateMatrixWorld(true);
  }
  function renderPins(t) {
    const it = it0(), ph = G.phase;
    // side pills: length on the far edge, width on the left edge
    // lean: once the floor is sawn into rooms and paved, the room pills and the equation carry the sizes
    const showSides = ph !== 'boot' && ph !== 'maker' && it.type !== 'ask' && G.item && !(S.lean && (G.paving || ph === 'static'));
    const hideW = G.ask && G.ask.hide.tiles && G.ask.hide.fence && false;
    lenPin.show(!!showSides && !hideW); widPin.show(!!showSides && !hideW);
    const lh = S.lean ? fmt(G.l) : `<em>LONG</em>${fmt(G.l)}`, wh = S.lean ? String(G.w) : `<em>WIDE</em>${G.w}`;   // lean: a number on its side, like any area picture
    if (lenPin.lastH !== lh) { lenPin.set(lh, true); lenPin.lastH = lh; }
    if (widPin.lastH !== wh) { widPin.set(wh, true); widPin.lastH = wh; }
    if (S.lean) {
      // the order lives on the floor: each side pill gets a tick when that side is the size the order wants
      const sized = (it.type === 'stretch' || it.type === 'pave') && ph !== 'toy';
      const okW = sized ? G.w === it.w : it.type === 'missing';
      const okL = sized ? G.l === it.l : it.type === 'missing' && G.w * G.l === it.tiles;
      lenPin.inner.classList.toggle('is-ok', !!okL); widPin.inner.classList.toggle('is-ok', !!okW);
    }
    if (it.type === 'ask') { lenPin.show(true); widPin.show(true); }
    // room pills
    const showRooms = G.cuts.length > 0 && G.rooms.length > 1;
    roomPins.forEach((p, k) => {
      const r = G.rooms[k];
      // lean: while a room counts its rows, the other rooms' pills step back (the row count rides beside it)
      // lean: all rooms while sawing (the cut is the decision); while paving only the room being filled (the paved ones
      // are on the equation in their colour); none once the floor is done
      const leanOn = !S.lean || (G.cur >= 0 && G.paving ? r && r.i === G.cur && ph !== 'won' : ph === 'saw' || ph === 'static' || (ph === 'busy' && !G.paving));
      const on = showRooms && !!r && ph !== 'toy' && !(G.mount && r.i === G.cur) && !(S.lean && G.model && G.model.room !== r) && leanOn;
      p.show(on);
      if (!on) return;
      const [cx, cz, dw] = roomCenter(r);
      const narrow = dw * FL.s < 2.3;
      const edgeRight = r.x + r.l === G.l;
      if (narrow && edgeRight) { p.v.copy(fw(cx + dw / 2 + 0.5, PLAT + TH, cz)); p.o.anchor = 'left'; }
      else { p.v.copy(fw(cx, PLAT + TH, cz)); p.o.anchor = 'center'; }
      const easy = isEasy(r);
      const html = r.paved ? `${r.w} x ${fmt(r.l)} <b>${fmt(r.w * r.l)}</b>` : `${easy && !S.lean ? '<span class="pp-room__easy">EASY</span>' : ''}${r.w} x ${fmt(r.l)}`;   // lean: the gold edge says easy
      if (p.lastH !== html) { p.set(html, true); p.lastH = html; p.inner.classList.remove('is-new'); void p.inner.offsetWidth; p.inner.classList.add('is-new'); }
      p.inner.classList.toggle('is-easy', easy && !r.paved);
      p.inner.classList.toggle('is-cur', r.i === G.cur && (ph === 'pave' || ph === 'busyPave'));
      p.inner.classList.toggle('is-paved', !!r.paved);
      p.inner.style.setProperty('--c', r.color);
    });
    // the model's count pill rides down the rows
    if (G.model) {
      const M = G.model, r = M.room;
      const lit = Math.max(0, Math.min(r.w - 1, Math.floor((t - M.t0) / M.rowDur)));
      const x1 = G.lay.D(r.x + r.l) - FL.Ld / 2;
      rowsPin.v.copy(fw(x1 + 0.6, PLAT + TH, r.y + lit + 0.5 - FL.W / 2));
      const txt = `${lit + 1} ${lit ? 'rows' : 'row'} of ${fmt(r.l)}`;
      if (rowsPin.inner.textContent !== txt) rowsPin.set(txt);
    }
  }
  // ── per-frame: characters, pallets ──
  function lapPoint(u) {
    const hl = FL.Ld / 2 + 0.95, hw = FL.W / 2 + 0.95;
    const P = 2 * (2 * hl + 2 * hw); let d = ((u % 1) + 1) % 1 * P / 2;
    // only the near half and the two sides (Tally stays in view, never behind the floor)
    // lean: the back half of the left side, so her balloon rises into the open sky, clear of the side pills
    // lean: a wide floor reaches the top of the view, so she comes forward and her balloon keeps its sky (never on her
    // hat); once paving starts the side pills are gone and she can use the middle of the left side
    const f = G.w >= 12 ? 0.45 : G.w >= 8 ? 0.7 : 1, mid = (G.paving || G.phase === 'static') && G.w >= 8;
    const pts = !S.lean ? [[-hl, -hw * 0.35], [-hl, hw], [-hl * 0.5, hw]] : mid ? [[-hl, hw * 0.25], [-hl, -hw * 0.15]] : [[-hl, -hw * 0.4 * f], [-hl, -hw * 0.85 * f]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; const L = Math.hypot(bx - ax, bz - az);
      if (d <= L) return [ax + (bx - ax) * d / L, az + (bz - az) * d / L];
      d -= L;
    }
    return pts[pts.length - 1];
  }
  const LAP = { u: 0.25, dir: 1 };
  S.onFrame((dt, t) => {
    renderFloor(dt, t);
    renderPins(t);
    // Tally: slow laps of the lip (back and forth along the near side), stops to watch a cut
    if (R.mode === 'lap') {
      const sp = (R.fast ? R.fast : 0.04) * (RM ? 0.5 : 1);
      LAP.u += LAP.dir * sp * dt;
      if (LAP.u > 1) { LAP.u = 1; LAP.dir = -1; } if (LAP.u < 0) { LAP.u = 0; LAP.dir = 1; }
      const [lx, lz] = lapPoint(LAP.u * 0.999);
      const padEdge = S.lean ? fw(-FL.Ld / 2 - 0.75, 0, 0).x : 0;   // (fw reuses one vector: read it first)
      const p = fw(lx, PLAT, lz);
      // lean: on a skinny floor she skates beside it (on the pad), clear of the LONG pill above the floor
      if (S.lean && p.x > CX - 5.5) { p.x = CX - 5.5; if (p.x < padEdge) p.y = 0; }
      R.x += (p.x - R.x) * Math.min(1, dt * 6); R.z += (p.z - R.z) * Math.min(1, dt * 6); R.y += (p.y + 0.12 - R.y) * Math.min(1, dt * 6);
    }
    R.lean *= Math.pow(0.05, dt);
    tally.obj.position.x = R.x; tally.obj.position.z = R.z; tally.y0 = R.y + 0.18;
    tally.obj.material.rotation = RM ? 0 : R.lean * 0.4 + (G.phase === 'toy' ? Math.sin(t * 7) * 0.05 : 0);
    board.position.set(R.x, R.y + 0.12, R.z);
    board.rotation.y = R.mode === 'lap' ? (LAP.dir > 0 ? 0 : Math.PI) : 0;
    tally.obj.userData.floor = R.y;
    hat.visible = R.hatOn;
    if (R.hatOn) { hat.position.set(R.x, tally.obj.position.y + tally.base.y * 1.02, R.z); hat.rotation.set(0.15, 0.6, RM ? 0 : Math.sin(t * 4) * 0.12); }
    // Static: hides in a crack (only its eyes show), scoots to the next crack after each room
    if (!SP.busy) {
      const h = SP.home || HOME;
      SP.x += (h[0] - SP.x) * Math.min(1, dt * 5); SP.y += (h[1] - SP.y) * Math.min(1, dt * 5); SP.z += (h[2] - SP.z) * Math.min(1, dt * 5);
      const want = G.phase === 'won' || G.phase === 'done' ? 0 : 1;
      SP.sunk += (want - SP.sunk) * Math.min(1, dt * 4);
    }
    stat.obj.position.x = SP.x; stat.obj.position.z = SP.z; stat.y0 = SP.y - SP.sunk * 0.72;
    stat.obj.userData.floor = SP.y;
    // pallets: hop when chosen, tip when pouring
    pallets.forEach((P) => {
      P.hop = Math.max(0, P.hop - dt * 4);
      const bob = P.on && !RM ? 0.25 + Math.sin(t * 5) * 0.08 : 0;
      P.g.position.set(P.x, P.y + bob + Math.sin(P.hop * Math.PI) * 0.6, P.z);
      P.g.rotation.z = P.tilt ? -0.5 : 0;
      P.shadow.visible = P.g.visible;   // (lean: an empty tile yard leaves no shadows behind)
      P.stack.scale.y = P.h; P.stack.position.y = 0.32 + P.h / 2; P.band.position.y = 0.32 + P.h * 0.55;
    });
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) tally.setMood('happy'); }
    // idle: Static points by itself after 20 s (rung 1)
    const it = G.item;
    if (['stretch', 'saw', 'pave', 'choose'].includes(G.phase) && it && !it.guided && !G.noHints && !S.cardOpen) {
      G.idle += dt;
      if (G.idle > 20) { G.idle = 0; G.rung = Math.max(G.rung, 1); G.rungAt = kit.time; staticPoint(); }
    }
    if (G.phase === 'toy') {
      G.toyT += dt / (kit.settings.timeScale || 1);   // easier controls: Slower keeps free play open longer
      const sec = (it && it.seconds) || 15;
      if (((G.toyT >= sec && G.toyPresses >= 8) || G.toyT >= 25) && (S.settled(1200) || G.toyT > 45) && !G.hold) { G.phase = 'card'; endToy(); }
    }
    stepHold();
    if (!LEAN) { stepBunting(t); stepBalloons(t); }
  });

  // ── test hooks ──
  const hooks = {
    state() {
      const it = G.item;
      return { level: G.li + 1, item: G.ii, id: it && it.id, type: it && it.type, phase: G.phase, w: G.w, l: G.l, cuts: G.cuts.map((c) => ({ ...c })),
        rooms: G.rooms.map((r) => ({ w: r.w, l: r.l, x: r.x, y: r.y, paved: !!r.paved, firstPour: r.firstPour })), tiles: G.w * G.l, paved: pavedSum(), fence: fenceOf(G.w, G.l),
        pours: G.pours, chalk: { axis: G.chalk.axis, at: chalkAt() }, sel: G.sel, pallets: G.opts.map((o) => o.n), kinds: G.opts.map((o) => o.kind), locked: G.locked.length, beat: G.beat || null, mode: ctx.mode, completed: G.completed,
        firstPours: firstPours(), card: S.cardKind || (kit.cards.open ? kit.cards.current : null), predict: !!G.pred, floorsDone: G.floorsDone, scale: +FL.s.toFixed(2), stats: S.stats() };
    },
    get level() { return G.li + 1; },
    win() { run++; S.closeCard(); kit.cards.close(); if (G.pred) G.pred.done(0); G.log = []; for (let k = 0; k < 12; k++) G.log.push({ id: 'w' + k, li: 0, firstPour: true, scored: true }); levels.forEach((lv, li) => lv.items.forEach((d, ii) => { if (d.type === 'best') G.bestOk[d.id || `${li + 1}.${ii + 1}`] = true; })); G.completed = false; finish(); },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const press = async (k) => { await keys.press(k, 40); await kit.after(40); };
      let toyK = 0;
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 200, 40); continue; }
        if (G.pred) { const P = G.pred; await press(S.lean ? (P.answer === 0 ? 'left' : 'right') : P.sel === P.answer ? 'space' : 'right'); continue; }
        if (G.phase === 'toy') { if (G.toyPresses >= 10) { await kit.after(200); continue; } /* enough toy presses: let the last action play out (free play ends only when the stage is quiet) */ await press(['up', 'right', 'up', 'right', 'down', 'left', 'right', 'up', 'left'][toyK++ % 9]); await kit.after(400); continue; }
        if (G.phase === 'maker') { await press('space'); await kit.after(150); continue; }
        if (!['stretch', 'ready', 'saw', 'pave', 'choose'].includes(G.phase)) { await kit.after(60); continue; }
        const k = botKey();
        if (!k) { await kit.after(80); continue; }
        await press(k);
      }
      return G.completed;
    },
  };
  /** One scripted wrong pour per level (spec §11): the addSides pallet on the first scored room (an off pick on level 5). */
  function botKey() {
    const it = G.item; if (!it) return null;
    const miss = it.scored && G.li >= 1 && !G.botMissed[G.li] && ((G.phase === 'pave' && G.rooms[G.cur] && G.rooms[G.cur].tries === 0) || (G.phase === 'choose' && G.ask && G.ask.tries === 0 && G.ask.from === 'ask'));
    const k = wantKey(miss);
    if (miss && k === 'click') G.botMissed[G.li] = true;
    return k;
  }

  window.__game = hooks;
  start();

  return {
    destroy() {
      alive = false; run++;
      for (const off of offs) off();
      hideHelp();
      try { skyTex.dispose(); starTex.dispose(); skyMat.dispose(); starMat.dispose(); sunMat.dispose(); } catch (_) { /* gone */ }
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() {}, resume() {},
  };
}
