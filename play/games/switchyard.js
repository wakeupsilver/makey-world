// MAKEY MAKEY WORLD — play/games/switchyard.js  ·  "Close the Loop" (sci-01, 4-PS3-2)
// Spec: docs/curriculum/games/switchyard.md. Content: web/data/quests/sci-01.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js.
//
// The Spark Works yard is a toy diorama: a chunky cable track leaves the board's KEY pad, runs past sleepy
// lamps and through gaps, and must come all the way back to the EARTH bar. The player fills the gaps with
// props (foil, an apple slice, a person…) and HOLDS their real key. Spark critters with eyes sit all along
// every wire.
//
// The dot rule (spec §1, do not break it): critters sit still and dim from the start. When the loop is
// complete AND the key is held, every critter starts running at the same instant, the same way round. With a
// gap, NO critter travels anywhere: they all freeze, the ones at the gap's edges peer over the edge and the
// ones behind stand on tiptoe to look (a confused huddle, in place), and the lamps keep snoring. Never animate
// a spark travelling out of the board on its own.
//
// Pure, DOM-free functions are exported for Node tests (spec §11): parsePath, startSlots, trayOf, isComplete,
// firstGap, traceWords, cycleOptions, solvableFix, checkYard, selfTest
// (node -e "import('./web/play/games/switchyard.js').then(m=>console.log(m.selfTest()))").

import { createStage25d, leanLine } from '../kit/stage25d.js';

export const meta = {
  id: 'switchyard', title: 'Close the Loop', pathway: 'sci',
  controls: ['left', 'right', 'up', 'down', 'space', 'click'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure logic ───────────────────────────────────────────
export const DEFAULT_PARTS = {
  empty: { label: 'nothing', bridge: 'no' }, air: { label: 'not touching', bridge: 'no' },
  wire: { label: 'wire', bridge: 'great' }, foil: { label: 'foil', bridge: 'great' }, spoon: { label: 'metal spoon', bridge: 'great' },
  apple: { label: 'apple slice', bridge: 'so-so' }, dough: { label: 'play dough', bridge: 'so-so' }, person: { label: 'a person', bridge: 'so-so' },
  hands: { label: 'holding hands', bridge: 'so-so' }, sharedSpoon: { label: 'both hold one spoon', bridge: 'great' },
  plasticFork: { label: 'plastic fork', bridge: 'no' }, rubberBand: { label: 'rubber band', bridge: 'no' }, craftStick: { label: 'dry craft stick', bridge: 'no' },
};
const EMPTYISH = new Set(['empty', 'air']);     // "no part": never goes back into the tray
// Stage-coordinate polylines (960 × 540 spec stage) from KEY (170,380) to EARTH (170,460) — spec §3.
const K = [170, 380], E = [170, 460];
export const SHAPES = {
  'ring-small': [K, [170, 200], [520, 200], [520, 460], E],
  ring: [K, [170, 140], [760, 140], [760, 460], E],
  bean: [K, [170, 120], [480, 120], [480, 240], [800, 240], [800, 460], E],
  'long-u': [K, [170, 110], [840, 110], [840, 460], E],
  'yard-big': [K, [170, 90], [420, 90], [420, 220], [640, 220], [640, 90], [860, 90], [860, 460], E],
};
const STEP = 4, DOT_GAP = 40, DOT_SPEED = 60, TRACE_SPEED = 200, GAP_HALF = 30, BRANCH_STEP = 70;

const bridgeOf = (parts, id) => ((parts && parts[id]) || { bridge: 'no' }).bridge !== 'no';
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
/** "lamp:A" → { kind: 'lamp', arg: 'A' } for every entry of a path list. */
export const parsePath = (path) => (path || []).map((raw) => { const [kind, arg] = String(raw).split(':'); return { kind, arg }; });
/** Every slot id (main path and branches) → its starting part. */
export function startSlots(puzzle) {
  const o = {};
  const add = (e) => { if (e.kind === 'slot' && !(e.arg in o)) o[e.arg] = (puzzle.slots && puzzle.slots[e.arg] && puzzle.slots[e.arg].start) || 'empty'; };
  parsePath(puzzle.path).forEach(add);
  for (const b of puzzle.branches || []) parsePath(b.path).forEach(add);
  return o;
}
/** The puzzle's spare parts: its tray plus every slot's own tray list. */
export function trayOf(puzzle) {
  const t = [...(puzzle.tray || [])];
  for (const sid of Object.keys(puzzle.slots || {})) for (const x of (puzzle.slots[sid].tray || [])) t.push(x);
  return t;
}
const partOfEl = (e, slots) => (e.kind === 'slot' ? (slots[e.arg] || 'empty') : e.kind === 'fixed' ? e.arg : null);
/** Index (in puzzle.path) of the first main-path slot/fixed part that is not a bridge, or -1 (spec §4). */
export function firstGap(puzzle, slots, parts = DEFAULT_PARTS) {
  const els = parsePath(puzzle.path);
  for (let i = 0; i < els.length; i++) { const p = partOfEl(els[i], slots); if (p != null && !bridgeOf(parts, p)) return i; }
  return -1;
}
export const isComplete = (puzzle, slots, parts = DEFAULT_PARTS) => firstGap(puzzle, slots, parts) < 0;
function wordFor(e, slots, parts) {
  if (e.kind === 'wire') return 'Wire.';
  if (e.kind === 'lamp') return 'Lamp.';
  if (e.kind === 'counter') return 'Counter.';
  if (e.kind === 'fan') return 'Fan.';
  const p = partOfEl(e, slots);
  return `${cap(((parts && parts[p]) || { label: p }).label)}.`;
}
/** Ohm's trace, word by word: "Key. Wire. Lamp. Apple slice. … EARTH. Home." or stops at "Gap here." */
export function traceWords(puzzle, slots, parts = DEFAULT_PARTS) {
  const w = ['Key.'];
  const gi = firstGap(puzzle, slots, parts);
  const els = parsePath(puzzle.path);
  for (let i = 0; i < els.length; i++) {
    w.push(wordFor(els[i], slots, parts));
    if (i === gi) { w.push('Gap here.'); return w; }
  }
  w.push('EARTH. Home.');
  return w;
}
/** UP/DOWN ring for one slot: "nothing", then every part now in the tray or in that slot, in the parts-table order. */
export function cycleOptions(slots, slotId, tray, parts = DEFAULT_PARTS) {
  const own = slots[slotId];
  const pool = EMPTYISH.has(own) ? tray : tray.concat([own]);
  return ['empty', ...Object.keys(parts).filter((x) => !EMPTYISH.has(x) && pool.includes(x))];
}
/** A fix puzzle can be solved with its tray (bridges parked in dead ends count as spares). */
export function solvableFix(puzzle, parts = DEFAULT_PARTS) {
  const slots = startSlots(puzzle), els = parsePath(puzzle.path);
  if (els.some((e) => e.kind === 'fixed' && !bridgeOf(parts, e.arg))) return false;
  const main = new Set(els.filter((e) => e.kind === 'slot').map((e) => e.arg));
  const need = [...main].filter((id) => !bridgeOf(parts, slots[id])).length;
  const spare = trayOf(puzzle).filter((x) => bridgeOf(parts, x)).length + Object.entries(slots).filter(([id, p]) => !main.has(id) && bridgeOf(parts, p)).length;
  return need <= spare;
}
/** Remix rule (spec §8): exactly one main-path slot is not a bridge, and the tray can fix it. */
export function checkYard(yard, parts = DEFAULT_PARTS) {
  const els = parsePath(yard.path);
  const gaps = els.filter((e) => e.kind === 'slot' && !bridgeOf(parts, (yard.slots || {})[e.arg] && yard.slots[e.arg].start)).length;
  const fixable = (yard.tray || []).some((x) => bridgeOf(parts, x));
  return { ok: gaps === 1 && fixable, gaps, fixable };
}
/** Content checks (spec §11). Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const parts = Object.assign({}, DEFAULT_PARTS, (config && config.parts) || {});
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  const t = { path: ['wire', 'lamp:A', 'slot:a', 'wire'], slots: { a: { start: 'empty' } }, tray: ['plasticFork', 'apple'] };
  eq(isComplete(t, { a: 'empty' }), false, 'empty slot is a gap');
  eq(isComplete(t, { a: 'apple' }), true, 'apple is a so-so bridge');
  eq(isComplete(t, { a: 'plasticFork' }), false, 'plastic is not a bridge');
  eq(firstGap(t, { a: 'empty' }), 2, 'firstGap');
  eq(traceWords(t, { a: 'plasticFork' }), ['Key.', 'Wire.', 'Lamp.', 'Plastic fork.', 'Gap here.'], 'traceWords gap');
  eq(traceWords(t, { a: 'apple' }).slice(-1), ['EARTH. Home.'], 'traceWords home');
  eq(cycleOptions({ a: 'empty' }, 'a', ['plasticFork', 'apple']), ['empty', 'apple', 'plasticFork'], 'cycleOptions');
  eq(checkYard({ path: ['slot:a', 'lamp:A', 'slot:b'], slots: { a: { start: 'wire' }, b: { start: 'rubberBand' } }, tray: ['wire'] }).ok, true, 'checkYard one gap');
  for (const lv of (config && config.levels) || []) {
    (lv.puzzles || []).forEach((pz, i) => {
      const id = `${lv.id}.${i + 1}`;
      if (!SHAPES[pz.shape]) f.push(`${id}: unknown shape ${pz.shape}`);
      const all = [...parsePath(pz.path), ...(pz.branches || []).flatMap((b) => parsePath(b.path))];
      for (const e of all) if (e.kind === 'fixed' && !parts[e.arg]) f.push(`${id}: unknown part ${e.arg}`);
      for (const x of [...trayOf(pz), ...Object.values(startSlots(pz))]) if (!parts[x]) f.push(`${id}: unknown part ${x}`);
      const slots = startSlots(pz);
      if (pz.type === 'fix') {
        if (isComplete(pz, slots, parts)) f.push(`${id}: fix puzzle is already complete`);
        if (!solvableFix(pz, parts)) f.push(`${id}: fix puzzle cannot be solved with its tray`);
      }
      if (pz.type === 'predict' && (isComplete(pz, slots, parts) ? 'loop' : 'gap') !== pz.answer) f.push(`${id}: predict answer is not the truth`);
      if (lv.id === 6) {
        const bad = parsePath(pz.path).filter((e) => (e.kind === 'slot' || e.kind === 'fixed') && !bridgeOf(parts, partOfEl(e, slots))).length;
        if (bad !== 3) f.push(`${id}: level 6 should start with 3 main-path gaps, has ${bad}`);
      }
    });
  }
  return f;
}

// Resample a polyline every STEP px so "point at arc length s" is an array lookup.
function resample(poly) {
  const pts = [];
  for (let i = 0; i < poly.length - 1; i++) {
    const [x0, y0] = poly[i], [x1, y1] = poly[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / STEP));
    for (let k = 0; k < n; k++) pts.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  pts.push(poly[poly.length - 1].slice());
  return pts;
}
/** Distance from (x, y) to a polyline. */
function distToPoly(poly, x, y) {
  let best = Infinity;
  for (let i = 0; i < poly.length - 1; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[i + 1];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    best = Math.min(best, Math.hypot(ax + dx * u - x, ay + dy * u - y));
  }
  return best;
}
/** Straight wire pieces of a polyline with the gap intervals [s0, s1] cut out: [[ax, ay, bx, by], …]. */
function wirePieces(poly, gaps) {
  const out = [];
  let s = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    let ivs = [[s, s + len]];
    for (const [g0, g1] of gaps) {
      const nx = [];
      for (const [a, b] of ivs) { if (g1 <= a || g0 >= b) nx.push([a, b]); else { if (g0 > a) nx.push([a, g0]); if (g1 < b) nx.push([g1, b]); } }
      ivs = nx;
    }
    for (const [a, b] of ivs) if (b - a > 1) {
      const u0 = (a - s) / len, u1 = (b - s) / len;
      out.push([ax + (bx - ax) * u0, ay + (by - ay) * u0, ax + (bx - ax) * u1, ay + (by - ay) * u1]);
    }
    s += len;
  }
  return out;
}

// ─────────────────────────────────────────── look ───────────────────────────────────────────
const U = 40, UZ = 33;                               // stage px per world unit (depth is stretched: the camera foreshortens it)
const wx = (sx) => (sx - 480) / U, wz = (sy) => (sy - 290) / UZ;
const INK = '#1f1a2e';
const CRIT_Y = 0.62, PROP_Y = 0.08;
const OHM = [12.7, 0, -1.6], STATIC_HOME = [11.6, 0, 6.3];
const BOARD = { x: -10.2, z: 3.95, keyX: -8.95, earthX: -8.45 };
const TRAY_Z = 8.0;
const SKIN = ['#8d5524', '#e0ac69', '#5c3a21', '#c68642', '#ff9450'];
const SHIRT = ['#35dc8a', '#ff6a13', '#39c8ff', '#8ec640', '#ff5068'];
const NUM = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX'];

const GAME_CSS = `
.sy-top{position:absolute;top:12px;left:16px;display:flex;align-items:center;gap:10px;max-width:58%;white-space:normal;text-align:left;z-index:2;pointer-events:none}
.sy-top b{font-family:var(--font-shout);font-weight:400;font-size:var(--type-s);color:#fff;background:#8f2f00;border:3px solid ${INK};border-radius:9px;padding:2px 8px 3px;white-space:nowrap}
.sy-part{font-size:var(--type-s);padding:3px 12px 4px}
.sy-part.is-no{border-style:dashed;background:#d8f6ff}
.sy-part.is-empty{border-style:dotted;background:${INK};color:#fff;border-color:#fff}
.sy-part.is-sel{background:#ffd21a;color:${INK};border-color:${INK};border-style:solid;transform:scale(1.12)}
.sy-part.is-sel.is-no{border-style:dashed}
.sy-part.is-gap{outline:4px dotted #ff5068;outline-offset:3px}
.sy-part.is-pop{animation:s25-pop .3s ease-out}
.sy-gappill{font-family:var(--font-shout);font-size:var(--type-s);padding:2px 12px 3px;background:#e8112d;color:#fff;border-color:${INK};animation:sy-gap 1s ease-in-out infinite}
@keyframes sy-gap{50%{transform:scale(1.14);box-shadow:3px 3px 0 ${INK},0 0 0 5px rgba(255,80,104,.35)}}
.s25[data-motion=reduced] .sy-gappill{animation:none}
.sy-part .s25-key{height:24px;min-width:26px;padding:0 5px}
.sy-trayitem{background:#ffe3c2}
.sy-lamp{font-size:var(--type-xs);padding:2px 11px 3px}
.sy-lamp.is-on{background:#ffe566}
.sy-lamp.is-dead{background:#e3e6ec;color:#5f5f6b;border-style:dashed}
.sy-z{font-family:var(--font-shout);font-size:26px;color:#fff;-webkit-text-stroke:2px ${INK};paint-order:stroke fill;animation:sy-z 2.2s ease-out infinite}
.sy-z span{display:inline-block;animation:sy-z2 2.2s ease-in-out infinite}
.sy-z span:nth-child(2){font-size:20px;animation-delay:.35s}.sy-z span:nth-child(3){font-size:15px;animation-delay:.7s}
@keyframes sy-z{0%{opacity:0;transform:translate(0,6px)}25%,75%{opacity:1}100%{opacity:0;transform:translate(10px,-16px)}}
@keyframes sy-z2{50%{transform:translateY(-6px) rotate(-12deg)}}
.s25[data-motion=reduced] .sy-z,.s25[data-motion=reduced] .sy-z span{animation:none}
.sy-q{font-family:var(--font-shout);font-size:30px;color:#7a5200;-webkit-text-stroke:2.5px ${INK};paint-order:stroke fill;animation:sy-q .7s ease-in-out infinite alternate}
@keyframes sy-q{from{transform:rotate(-14deg) scale(.9)}to{transform:rotate(12deg) scale(1.1)}}
.s25[data-motion=reduced] .sy-q{animation:none}
.sy-word{font-size:var(--type-s);padding:2px 10px 3px;background:#35dc8a;animation:sy-word 2.6s ease-out forwards}
.sy-word.is-gap{background:#e8112d;color:#fff;font-size:var(--type-m);animation:s25-pop .35s ease-out}
.sy-word.is-home{background:#8ec640;color:#173300;font-size:var(--type-m)}
@keyframes sy-word{0%{transform:scale(.5);opacity:0}12%{transform:scale(1.1);opacity:1}20%{transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:translateY(-14px)}}
.s25[data-motion=reduced] .sy-word{animation:none}
.sy-choices{display:grid;gap:12px;pointer-events:none}
.sy-choice{display:flex;align-items:center;justify-content:center;gap:10px;min-width:170px;padding:10px 18px 12px;border-radius:18px;background:#fff;color:${INK};
  border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};font-family:var(--font-shout);font-size:var(--type-l);transition:transform .15s,background .15s}
.sy-choice.is-word{font-family:var(--font-read);font-weight:700;font-size:var(--type-s);min-width:200px}
.sy-choice.is-sel{background:#ffd21a;transform:scale(1.1) rotate(-2deg)}
.sy-choice.is-dim{opacity:.55}
.sy-hold{position:absolute;left:16px;bottom:14px;display:flex;align-items:center;gap:8px;padding:4px 10px 5px 6px;font-size:var(--type-s);z-index:2;pointer-events:none}
.sy-hold__bar{position:relative;width:96px;height:16px;border-radius:9px;background:#d8f6ff;border:3px solid ${INK};overflow:hidden}
.sy-hold__bar i{position:absolute;inset:0;width:0;background:#8ec640}
.sy-hold__n{font-family:var(--font-shout);font-size:var(--type-m);min-width:84px}
.sy-hold.is-on{background:#ffe566}
.sy-board{font-size:var(--type-xs);padding:2px 10px 3px}
.sy-you{background:${INK};color:#fff;border-color:#fff;font-size:var(--type-xs);padding:1px 9px 2px}
.sy-count{display:grid;place-items:center;min-width:58px;height:52px;padding:0 8px;border-radius:12px;background:#3f444b;color:#00552a;border:4px solid ${INK};
  font-family:var(--font-shout);font-size:32px;box-shadow:0 4px 0 ${INK}}
.sy-arrow{font-family:var(--font-shout);font-size:46px;color:#7a5200;-webkit-text-stroke:3px ${INK};paint-order:stroke fill;animation:sy-bob .6s ease-in-out infinite}
.sy-arrow.is-static{color:#00552a;font-size:56px}
@keyframes sy-bob{50%{transform:translateY(-9px)}}
.s25[data-motion=reduced] .sy-arrow{animation:none}
.sy-tray{display:flex;align-items:center;gap:6px;font-family:var(--font-label);letter-spacing:var(--track-label);font-size:var(--type-s);background:#ff6a13;color:#1f1a2e;padding:3px 12px 4px}
.sy-static{max-width:270px;font-size:var(--type-m);padding:10px 14px 12px}
.sy-static .s25-bubble__who{background:#9ea3a8;color:#1f1a2e}
.sy-ohm{max-width:430px}
.sy-ohm .s25-bubble__who{background:#8ec640;color:#173300}
.sy-sign{font-family:var(--font-shout);font-size:var(--type-m);background:#e8112d;color:#fff;transform:rotate(-3deg)}
.sy-break{font-family:var(--font-label);letter-spacing:var(--track-label);font-size:var(--type-xs);background:#8ec640;color:#173300;padding:2px 9px 3px}
.sy-inset{position:absolute;left:16px;top:66px;width:330px;padding:12px 14px 12px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};
  font-family:var(--font-read);font-weight:600;font-size:var(--type-s);line-height:1.3;animation:s25-pop .3s ease-out;z-index:3}
.sy-inset__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#8f2f00}
.sy-inset svg{display:block;width:100%;height:auto;margin-top:6px}
/* ── lean screen (?ui=lean, docs/design/11): the goal on the line, keys under the game, information on the yard ── */
/* talk balloons with a tail down at whoever speaks (no name tags: the tail says who); --tail keeps it on the speaker */
.sy-bal{overflow:visible;max-width:320px;font-size:var(--type-m);line-height:1.25;padding:10px 16px 11px}
.sy-bal .s25-bubble__who{display:none}
.sy-bal::before,.sy-bal::after{content:'';position:absolute;pointer-events:none}
.sy-bal::before{bottom:-23px;left:calc(50% - 13px + var(--tail,0px));width:26px;height:22px;background:${INK};clip-path:polygon(0 0,100% 0,50% 100%)}
.sy-bal::after{bottom:-15px;left:calc(50% - 8px + var(--tail,0px));width:16px;height:16px;background:#fff;clip-path:polygon(0 0,100% 0,50% 100%)}
.sy-bal.sy-obal{max-width:360px}
.sy-bal.sy-sbal{max-width:260px;font-size:var(--type-s)}
/* the KEY pad's own hold meter (fills while the loop stays closed) */
.sy-keypill{display:flex;align-items:center;gap:7px}
.sy-kbar{position:relative;display:none;width:64px;height:13px;border-radius:8px;background:#d8f6ff;border:3px solid ${INK};overflow:hidden}
.sy-kbar i{position:absolute;inset:0;width:0;background:#8ec640}
.sy-keypill.is-meter .sy-kbar{display:block}
.sy-keypill.is-on{background:#ffe566}
/* the yard sign: your guess (and what really happened) on a sign in the middle of the yard */
.sy-ysign{min-width:150px;padding:6px 14px 8px;border-radius:12px;background:#fff3b8;color:${INK};border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};text-align:center;
  font-family:var(--font-read);font-weight:700;font-size:var(--type-s);line-height:1.25;white-space:nowrap}
.sy-ysign b{font-family:var(--font-shout);font-weight:400;font-size:var(--type-s)}
.sy-ysign .is-was{display:block;margin-top:4px;padding-top:4px;border-top:3px dashed ${INK}}
.sy-count.is-pick{background:#ffd21a;color:${INK};transform:scale(1.15);box-shadow:0 4px 0 ${INK},0 0 0 5px #fff,0 0 0 9px #e8112d}
/* keys: a small picture of what each one does; idle keys only fade (never dashed); a soft wait while the yard is busy */
.sy-kpic{flex:none;display:inline-grid;place-items:center;line-height:0}.sy-kpic[hidden]{display:none}
.sy-kpic svg{display:block;width:32px;height:32px;filter:drop-shadow(0 2px 0 rgba(31,26,46,.3))}
.s25--full .sy-rail .s25-tool.is-off{filter:grayscale(.55);border-style:solid;opacity:.5}
.s25--full .sy-rail .s25-tool{transition:opacity .25s}
.s25--full .sy-rail.sy-wait .s25-tool:not(.is-off){opacity:.72}
/* the worked example: one fixed slot, a low strip top centre over the factory skyline (the yard, the YOU hand and both
   characters stay in view); words on the left, Ohm's little yard on the right */
.s25--full .sy-inset{top:6px;left:0;right:0;margin:0 auto;width:min(500px,50%);display:grid;grid-template-columns:1fr 140px;column-gap:12px;align-items:center;
  padding:6px 12px 8px;font-size:var(--type-s);line-height:1.25}
.s25--full .sy-inset__k,.s25--full .sy-inset__t{grid-column:1}
.s25--full .sy-inset svg{grid-column:2;grid-row:1 / span 2;margin-top:0}
/* the sound caption: one fixed slot, just above the key bar (never on the keys) */
.mmk.sy-on[data-ui=lean] .mmk-caption{bottom:92px}
/* narrow screens: the key pictures step aside so every key's word fits */
@media (max-width:1150px){.sy-kpic{display:none}.sy-bal{font-size:var(--type-s);max-width:260px}.sy-bal.sy-sbal{max-width:230px}
  .s25--full .sy-inset{width:min(480px,54%);grid-template-columns:1fr 120px}}
`;
// Lean pictures on the keys (what each one does): the yellow selection ring hopping to the gap before / after, a part
// swapping into a gap, a part lifting out, the finger on the KEY pad, Ohm's green tracing glove, a broken ring (GAP) and a
// whole ring (LOOP), a tick for PICK, an arrow for NEXT, a red-and-white flag for READY.
const KPIC = (body) => `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true">${body}</svg>`;
const KEY_PICS = {
  back: KPIC(`<ellipse cx="21" cy="20" rx="10" ry="6" fill="none" stroke="#ffd21a" stroke-width="4"/><ellipse cx="21" cy="20" rx="10" ry="6" fill="none" stroke="${INK}" stroke-width="1.6"/><path d="M12 9H3m4-4-4 4 4 4" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`),
  next: KPIC(`<ellipse cx="13" cy="20" rx="10" ry="6" fill="none" stroke="#ffd21a" stroke-width="4"/><ellipse cx="13" cy="20" rx="10" ry="6" fill="none" stroke="${INK}" stroke-width="1.6"/><path d="M22 9h9m-4-4 4 4-4 4" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`),
  swap: KPIC(`<rect x="3" y="21" width="12" height="9" rx="2" fill="#c5c9ce" stroke="${INK}" stroke-width="2.2"/><path d="M19 25h12" stroke="#ff6a13" stroke-width="6" stroke-linecap="round"/><path d="M19 25h12" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/><path d="M8 16Q9 5 20 6m-4-4 4 4-4 4" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`),
  out: KPIC(`<rect x="5" y="25" width="24" height="6" rx="2" fill="#3f444b" stroke="${INK}" stroke-width="2"/><rect x="9" y="10" width="16" height="8" rx="2.5" fill="#ff6a13" stroke="${INK}" stroke-width="2.4"/><path d="M17 8V2m-4 4 4-4 4 4" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`),
  hold: KPIC(`<ellipse cx="17" cy="27" rx="12" ry="4.5" fill="#fff" stroke="${INK}" stroke-width="2.4"/><rect x="13" y="4" width="8" height="19" rx="4" fill="#c68642" stroke="${INK}" stroke-width="2.4"/><path d="M5 13l4 2M29 13l-4 2" stroke="#ffd21a" stroke-width="2.6" stroke-linecap="round"/>`),
  trace: KPIC(`<path d="M4 28V8h26v20" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="3 3"/><rect x="13" y="10" width="8" height="14" rx="4" fill="#35dc8a" stroke="${INK}" stroke-width="2.4"/><rect x="9" y="2" width="16" height="11" rx="5" fill="#35dc8a" stroke="${INK}" stroke-width="2.4"/>`),
  gap: KPIC(`<path d="M13 5H5v24h24V5h-8" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M13 5H5v24h24V5h-8" fill="none" stroke="#ff6a13" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="17" cy="5" r="3.2" fill="#ff5068"/>`),
  loop: KPIC(`<rect x="5" y="5" width="24" height="24" rx="2" fill="none" stroke="${INK}" stroke-width="6"/><rect x="5" y="5" width="24" height="24" rx="2" fill="none" stroke="#ffe566" stroke-width="2.6"/><circle cx="17" cy="17" r="4.5" fill="#ffe566" stroke="${INK}" stroke-width="2"/>`),
  pick: KPIC(`<circle cx="17" cy="17" r="13" fill="#35dc8a" stroke="${INK}" stroke-width="2.6"/><path d="M10 17.5l5 5 9-10" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`),
  go: KPIC(`<path d="M5 17h20" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/><path d="M18 8l9 9-9 9" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`),
  ready: KPIC(`<path d="M8 31V3" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><path d="M9 4h19l-4 6 4 6H9z" fill="#e8112d" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M15 7h5v6h-5z" fill="#fff"/>`),
};
// Lean balloons: lines over 12 words get a short twin here (stage25d leanLine); the bot run must leave window.__leanLong empty.
const LEAN_SAY = {
  'Somebody hid a gap. Trace it, fix it, then hold your key.': 'Somebody hid a gap. Can you find it?',
  // level 1's script: the instruction line already says the step, so the balloon says why
  'Add a wire from the lamp back to EARTH.': 'A loop must come all the way back to EARTH.',
  'Now light the lamp!': 'Out and back. Try it again!',
};

const FALLBACK = {
  model: { holdMs: 2000 },
  parts: DEFAULT_PARTS,
  levels: [{ id: 1, name: 'One wire', newIdea: 'A loop goes out and comes all the way back.', puzzles: [{ type: 'fix', shape: 'ring', path: ['wire', 'lamp:A', 'slot:a', 'wire'],
    slots: { a: { start: 'empty' } }, tray: ['plasticFork', 'foil'], after: 'Foil is a bridge. Plastic is not.' }] }],
  feedbackLines: { gap: 'Open circuit! Nothing moved. Let\'s trace it.', lit: 'The loop is closed! Every spark moves at once.',
    letGo: 'You let go, so the loop opened.', notBridge: 'The {part} is not a bridge.', deadEnd: 'That path never comes home.',
    predictRight: 'You guessed it! What made you think so?', predictSurprise: 'A surprise! What happened instead?' },
  hints: {}, captions: {},
  remix: { shapes: ['ring', 'bean', 'long-u'], partsAllowed: ['wire', 'foil', 'spoon', 'apple', 'dough', 'person', 'plasticFork', 'rubberBand', 'craftStick', 'empty'], saveKey: 'myYards', maxSaved: 5 },
};

// ── sound (docs/design/09-MUSIC-AND-SOUND.md) ──
// The kit already plays the card stingers and the focus bed (game0…game4 by level). The game adds bank sounds
// (sfx.play) and its own signature recipes in the doc's style (§3.1): a bright transient + a tuned body in the music's
// key, varied every play, rate-limited (never queued), skipped when sound is off, on the shared feedback bus.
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
// The held-key current hum, on the engine's hold API (sfx.hold: auto-released on blur / hidden tab / latch off / page
// close) while the PLAYER holds the KEY pad on a closed loop. set(k) glides it from a low do (0) up to sol, brighter and
// a little louder (1) as the current builds toward LIT.
function makeHum(sfx) {
  let h = null;
  function stop(rel = 0.09) { if (h) { h.stop(rel); h = null; } }
  function set(k, glide = 0.12) {
    if (!h) return;
    const q = Math.max(0, Math.min(1, k));
    h.set({ midi: h.lo + (h.hi - h.lo) * q, lp: 500 + 2300 * q, gain: 0.04 + 0.03 * q, glide });
  }
  function start(k = 0) {
    stop(0.03);
    const e = sfx.engine;
    if (!e || !sfx.hold) return;
    const lo = e.sc(0) - 12, hi = e.sc(4) - 12;
    // triangle + sine an octave up + a sawtooth "electric fizz" through the lowpass; 6.5 Hz ±14-cent purr (bank `hold`)
    const x = sfx.hold({ key: 'space', midi: lo, gain: 0.04, attack: 0.06, cat: 'feedback', lp: 500, essential: true, vib: { rate: 6.5, cents: 14 },
      layers: [{ type: 'triangle' }, { type: 'sine', mul: 2, g: 0.35 }, { type: 'sawtooth', mul: 1.004, g: 0.22, lp: true }] });
    if (!x.on) return;
    h = x; h.lo = lo; h.hi = hi;
    set(k, 0.02);
  }
  return { start, set, stop, get on() { return !!h && h.on; } };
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
  const parts = Object.assign({}, DEFAULT_PARTS, C.parts || {});
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = C.captions || {};
  const levels = (Array.isArray(C.levels) && C.levels.length ? C.levels : FALLBACK.levels).filter((l) => Array.isArray(l.puzzles));
  const holdDefault = (C.model && C.model.holdMs) || 2000;
  // easier controls: Easy input shortens the hold to 1 s (read per puzzle, so a change applies from the next one)
  const holdFor = (ms) => (kit.settings.easyInput ? Math.min(ms, 1000) : ms);
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const partOf = (id) => parts[id] || { label: String(id), bridge: 'no' };
  const isBridge = (id) => partOf(id).bridge !== 'no';
  const RM = kit.reducedMotion;
  const isRemix = ctx.mode === 'remix';
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;

  // ── stage ──
  const LEAN = kit.ui === 'lean';                     // the lean screen (?ui=lean, docs/design/11)
  const S = createStage25d(root, kit, {
    frame: '#00b85c', frameDark: '#00552a', frameInk: '#1f1a2e',   // science = green clip (brand.css --path-sci)
    label: 'Spark Works yard: a toy circuit track from the board\'s KEY pad round to EARTH, with spark critters, sleepy lamps and gaps to fill',
    rail: [
      // ←/→ choose which slot; ↑/↓ change the part in that slot (QA: both ↑ and ↓ used to say just "PART").
      { key: 'left', label: 'PREV SLOT', color: '#ffd21a' }, { key: 'right', label: 'NEXT SLOT', color: '#ffd21a' },
      { key: 'up', label: 'NEXT PART', color: '#ff6a13' }, { key: 'down', label: 'PREV PART', color: '#ff6a13' },
      { key: 'space', label: 'HOLD', color: '#e8112d', hold: true }, { key: 'click', label: 'TRACE', color: '#8ec640' },
    ],
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    hud: [{ id: 'loops', label: 'LOOPS', value: 0 }, { id: 'combo', label: 'STREAK', value: null }, { id: 'traced', label: 'TRACED', value: '★0' }, { id: 'breaks', label: 'BREAKS', value: null }],
    // lean: the 3D view is wider and shorter; the camera pulls in on the yard and its tray (less skyline and empty mat)
    camera: LEAN ? { fov: 24, tilt: 38, target: [0.7, 1.0, 0.9], fit: [28.6, 14.2], sway: 0.25 } : { fov: 24, tilt: 38, target: [0.8, 1.0, 0.4], fit: [28.5, 15.2], sway: 0.25 },
    pressSound: false,                  // the held KEY pad is the instrument here (the current hum); parts make their own sounds
    // one-switch scan only walks the keys that are on the bar and do something right now
    scanKeys: () => (LEAN ? ['left', 'up', 'down', 'right', 'space', 'click'].filter((k) => { const b = railBtn(k); return b && !b.hidden && !b.classList.contains('is-off'); }) : null),
    lean: true,                         // no face on the instruction line: Ohm already stands in the yard (owner, Dec 4: one face, one place)
  });
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  const railEl = S.shell.querySelector('.s25-rail');
  if (S.lean && railEl) railEl.classList.add('sy-rail');
  if (S.lean && kit.el) kit.el.classList.add('sy-on');
  /** Lean: keycap + small picture + one word; `hide` takes a key off the bar (a move not taught yet). */
  function railSet(key, label, pic, { off = false, hide = false } = {}) {
    const b = railBtn(key); if (!b) return;
    if (b.hidden !== hide) b.hidden = hide;
    const svg = pic ? KEY_PICS[pic] || '' : '';
    let pe = b.querySelector('.sy-kpic');
    if (!pe && svg) { pe = document.createElement('span'); pe.className = 'sy-kpic'; b.insertBefore(pe, b.querySelector('.s25-tool__label')); }
    if (pe && pe.dataset.k !== (svg ? pic : '')) { pe.dataset.k = svg ? pic : ''; pe.innerHTML = svg; pe.hidden = !svg; }
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    S.rail.off(key, !!off);
  }
  const T = S.THREE;
  // ── sound + juice ──
  // Juice limits (docs §4): shake ≤ 4 px, at most once per 500 ms, never on a wrong answer; hit-stop 40–80 ms on
  // successes only, never while a key is held, off with "Less motion" and "Slower".
  let lastShake = -9;
  const shake = (px) => { if (S.time - lastShake < 0.5) return; lastShake = S.time; S.bump(Math.min(4, px)); };
  const hitStop = (ms) => { if (!S.reducedMotion && !(kit.settings && kit.settings.slower) && !keys.isDown('space')) S.hitPause(Math.max(40, Math.min(80, ms))); };
  // lean (doc 12): no shouted words over the scene; each one repeated a balloon, the line or the world reacting
  const shout = (...a) => { if (!S.lean) S.shout(...a); };
  const voice = makeVoice(sfx);
  const hum = makeHum(sfx);
  // A conductor drops into a gap: the clip snaps shut and a tiny spark jumps the join (copper ting on top).
  const sWireSnap = () => {
    sfx.play('snap');
    voice('join', 0.05, (E) => {
      E.N({ at: 0.012, d: 0.004, g: 0.12, filt: { type: 'hp', f: 5200 } });
      E.T({ at: 0.014, f: 2600 * E.rv(0.08), f1: 4200, pt: 0.02, a: 0, d: 0.03, g: 0.05 });
      E.T({ at: 0.02, f: E.hz(E.pen(7)), a: 0.001, d: 0.22, g: 0.06 }); E.T({ at: 0.02, f: E.hz(E.pen(7)) * 2.76, a: 0.001, d: 0.06, g: 0.015 });
    });
  };
  // The loop closes and the current runs: a crisp ka-chunk under the thumb (the hum then takes over).
  const sClose = () => voice('close', 0.1, (E) => {
    E.N({ d: 0.006, g: 0.15, filt: { type: 'hp', f: 2400 } });
    E.T({ at: 0.004, type: 'triangle', f: 300 * E.rv(0.06), f1: 200, pt: 0.03, a: 0.001, d: 0.06, g: 0.14 });
    E.N({ at: 0.004, color: 'brown', d: 0.04, g: 0.08, filt: { type: 'lp', f: 700 } });
  });
  // LIT! A bright zap down the wire, then each bulb pings awake (a pentatonic chord, one note per lamp).
  const sLit = (n = 1) => voice('lit', 0.3, (E) => {
    for (let k = 0; k < 5; k++) E.N({ at: k * 0.011 + E.rand() * 0.006, d: 0.005, g: 0.1, filt: { type: 'hp', f: 3800 * E.rv(0.15) } });
    E.T({ type: 'square', f: 1800, f1: 600, pt: 0.07, a: 0.001, d: 0.08, g: 0.035, filt: { type: 'lp', f: 3200 } });
    E.T({ f: 2400, f1: 900, pt: 0.06, a: 0, d: 0.07, g: 0.05 });
    const notes = [E.sc(7), E.sc(9), E.sc(11), E.sc(14)].slice(0, Math.max(1, Math.min(4, n + 1)));
    notes.forEach((m, i) => { const f = E.hz(m), at = 0.07 + i * 0.05; E.T({ at, f, a: 0.001, d: 0.7, g: 0.12 }); E.T({ at, f: f * 2.76, a: 0.001, d: 0.16, g: 0.03 }); E.N({ at, d: 0.004, g: 0.05, filt: { type: 'hp', f: 5000 } }); });
  });
  // Open loop: the current sputters out at the gap. A gentle fizzle and a soft drop, never a buzzer.
  const sFizzle = () => voice('fizzle', 0.4, (E) => {
    for (let k = 0; k < 6; k++) E.N({ at: k * 0.05 + E.rand() * 0.03, d: 0.006 + k * 0.002, g: 0.07 * (1 - k / 7), filt: { type: 'bp', f: 3400 - k * 300, q: 1.4 } });
    E.N({ color: 'pink', a: 0.02, d: 0.3, g: 0.07, filt: { type: 'bp', f: 1800, f1: 500, ft: 0.3, q: 1 } });
    E.T({ type: 'triangle', f: E.hz(E.sc(4)), f1: E.hz(E.sc(2)), pt: 0.28, a: 0.01, d: 0.3, g: 0.06 });
  });
  // Ohm's trace finger taps each part: a little metal tok that climbs the scale as it goes round.
  const sTraceTap = (i) => sfx.play('menuMove', { i: i % 8, gain: 0.7 });
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  S.shell.classList.add('sy-game');
  const mine = [];                      // textures/geometries made here (disposed in destroy)
  const V3 = (x, y, z) => new T.Vector3(x, y, z);

  S.backdrop({
    trees: [[-17, -10], [-21, -13], [17, -11], [24, -14]],   // the kit's default count (4)
    clouds: 5,
  });
  // Spark Works skyline: chunky factory blocks with roofs, a white stripe, lit windows and smokestacks, and a
  // hedge in front (instanced: a handful of draws for the whole back layer).
  // lean (doc 12, show less): no skyline, no hedge, no smoke; the back of the yard stays quiet
  if (!S.lean) {
    const B = [[-9.5, -13, 5, 3.4, 2.6, '#ff6a13', '#d94a00'], [-3.6, -14, 4.4, 5, 2.6, '#39c8ff', '#1a9fd6'], [2.2, -13.5, 5, 3, 2.6, '#35dc8a', '#0a5f8a'],
      [7.9, -14, 4.2, 4.2, 2.6, '#ff5068', '#e8112d'], [-15, -12.5, 4, 2.4, 2.2, '#ffd21a', '#e0a400'], [13.6, -12.5, 4.4, 2.8, 2.2, '#8ec640', '#5fae12']];
    const blocks = S.instanced(S.geo.box(1, 1, 1, 0.12), S.mat('#ffffff'), 8, { colors: true });
    const roofs = S.instanced(S.geo.box(1, 1, 1, 0.1), S.mat('#ffffff'), 8, { colors: true });
    const stripes = S.instanced(S.geo.box(1, 1, 1), S.mat('#ffffff'), 8);
    const wins = S.instanced(S.geo.box(0.62, 0.7, 0.12, 0.05), S.mat('#fff3b8', { basic: true }), 60);
    let wn = 0;
    B.forEach(([x, z, w, h, d, c, dk], i) => {
      blocks.set(i, x, h / 2, z, w, h, d, 0, c);
      roofs.set(i, x, h + 0.18, z, w + 0.4, 0.36, d + 0.4, 0, dk);
      stripes.set(i, x, h * 0.62, z, w + 0.04, 0.32, d + 0.04);
      const cols = Math.max(2, Math.floor(w / 1.4)), rows = Math.max(1, Math.floor((h * 0.5) / 1.1));
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols && wn < 60; k++) wins.set(wn++, x - w / 2 + (k + 0.5) * (w / cols), 0.75 + r * 1.05, z + d / 2 + 0.02);
    });
    [blocks, roofs, stripes].forEach((m) => { m.count(B.length); m.commit(); });
    wins.count(wn); wins.commit();
    const stacks = S.instanced(S.geo.cyl(0.5, 0.62, 1, 10), S.mat('#e8112d'), 4);
    [[-4.6, -14, 8], [-2.4, -14, 6.8], [8.4, -14, 6.6]].forEach(([x, z, h], i) => stacks.set(i, x, h / 2, z, 1, h, 1));
    stacks.count(3); stacks.commit();
    const hedge = S.instanced(S.geo.box(2.6, 1.1, 1.2, 0.45), S.mat('#35dc8a'), 16);
    for (let i = 0; i < 14; i++) hedge.set(i, -17 + i * 2.55, 0.55, -10.2 - (i % 2) * 0.25, 1, 0.85 + (i % 3) * 0.12, 1);
    hedge.count(14); hedge.commit();
    S.pin('SPARK WORKS', V3(-10, 1.0, -9.9), { cls: 's25-pill sy-sign', anchor: 'top' });   // left of Ohm's bubble, under the pill
  }
  const puffs = S.instanced(S.geo.sphere(1, 9), S.mat('#ffffff'), 9);
  if (S.lean) { puffs.count(0); puffs.commit(); }
  // The yard mat under the whole track: the shared quiet board mat (docs/design/13 §9b), mint with a red rim.
  S.mat2d(24.4, 17.4, (g, w, h) => quietMat(g, w, h, 36, { base: '#cdf5dc', trace: '#9be8bb', ground: '#cdf5dc', r: 60, rim: '#e8112d', rimW: 14, seed: 19 }),
    { at: [-1.4, 0.03, 0.15], px: 36 });

  // ── the board (the source box: "a very good listener") ──
  const boardG = S.group({ at: [BOARD.x, 0, BOARD.z] });
  S.box(3.4, 0.55, 5.0, { r: 0.28, color: '#e8112d', parent: boardG, at: [0, 0.3, 0] });
  S.box(3.0, 0.08, 4.6, { r: 0.04, color: '#c40e26', parent: boardG, at: [0, 0.6, 0] });
  const keyPad = S.cyl(0.62, 0.66, 0.24, { color: '#ffffff', parent: boardG, at: [BOARD.keyX - BOARD.x, 0.7, wz(K[1]) - BOARD.z], seg: 22 });
  const keyPadMat = S.mat('#ffffff').clone(); keyPad.material = keyPadMat;
  S.box(2.9, 0.16, 0.58, { r: 0.07, color: '#e3e6ec', parent: boardG, at: [-0.15, 0.68, wz(E[1]) - BOARD.z] });     // the EARTH bar (F8)
  // the board's eyes (drawn with the shared eye instances each frame) + little rubber feet
  const feet = S.instanced(S.geo.cyl(0.32, 0.36, 0.2, 10), S.mat(INK), 4);
  [[-1.4, -2.1], [1.4, -2.1], [-1.4, 2.1], [1.4, 2.1]].forEach(([x, z], i) => feet.set(i, BOARD.x + x, 0.06, BOARD.z + z));
  feet.count(4); feet.commit();
  // the PLAYER's finger on the KEY pad: down while the key is held (you are part of the loop)
  const hand = S.sprite({ draw: drawHand, w: 256, h2: 256, height: 2.3, at: [BOARD.keyX + 0.15, 1.6, wz(K[1]) + 0.2], bob: 0.05 });
  hand.obj.center.set(0.5, 0.02);
  // lean: the KEY pad's label carries its own hold meter (the old SPACE HOLD pill repeated the key bar)
  const keyEl = document.createElement('div'); keyEl.className = 's25-pill sy-board sy-keypill';
  keyEl.innerHTML = '<span>KEY</span><span class="sy-kbar"><i></i></span>';
  const keyBar = keyEl.querySelector('.sy-kbar i'), keyWord = keyEl.firstChild;
  const keyPill = S.lean ? S.pin(keyEl, () => V3(BOARD.keyX + 0.75, 0.6, wz(K[1]) + 0.45), { anchor: 'top' })
    : S.pin('KEY', () => V3(BOARD.keyX + 0.75, 0.6, wz(K[1]) + 0.45), { cls: 's25-pill sy-board', anchor: 'top' });
  const earthPill = S.pin('EARTH', () => V3(BOARD.x - 0.4, 0.7, wz(E[1]) + 0.55), { cls: 's25-pill sy-board', anchor: 'top' });
  // lean: no YOU tag (the hand on the KEY pad says it)
  const youPill = S.pin('YOU', () => V3(hand.obj.position.x + 0.2, hand.obj.position.y + 2.3, hand.obj.position.z), { cls: 's25-pill sy-you', anchor: 'bottom' });
  if (S.lean) youPill.show(false);
  const holdEl = document.createElement('div'); holdEl.className = 's25-pill sy-hold';
  holdEl.innerHTML = '<span class="s25-key">SPACE</span><span class="sy-hold__n">HOLD</span><span class="sy-hold__bar"><i></i></span>';
  const holdN = holdEl.querySelector('.sy-hold__n'), holdBar = holdEl.querySelector('.sy-hold__bar i');
  S.view.appendChild(holdEl);
  const holdPin = { show(on) { holdEl.style.display = on && !S.lean ? '' : 'none'; } };

  // ── Ohm, Static, the tray shelf, the gate ──
  // lean: Ohm stands a step forward, so his balloon has open sky above his head at every size (it never covers his face)
  const OHMP = S.lean ? [OHM[0], OHM[1], OHM[2] + 2.2] : OHM;
  const ohm = S.sprite({ cast: 'ohm', mood: 'happy', height: 4.6, at: OHMP });
  ohm.obj.userData.floor = 0; S.blob(ohm.obj, { r: 1.5 });
  const stat = S.sprite({ cast: 'static', mood: 'happy', height: 1.9, at: STATIC_HOME });
  stat.obj.userData.floor = 0; S.blob(stat.obj, { r: 0.8 });
  const shelf = S.group({ at: [0, 0, TRAY_Z] });
  S.box(14.5, 0.36, 1.6, { r: 0.16, color: '#c98a4b', parent: shelf, at: [0.8, 0.18, 0] });
  S.box(14.5, 0.5, 0.2, { r: 0.08, color: '#a8682f', parent: shelf, at: [0.8, 0.45, 0.72] });
  const trayTag = S.pin('TRAY', () => V3(-6.0, 0.5, TRAY_Z - 0.3), { cls: 's25-pill sy-tray', anchor: 'bottom' });
  // lean: the gate stands a little nearer and smaller, so the shorter view never cuts its top off
  const gate = S.group({ at: S.lean ? [-9.6, 0, -7.9] : [-9.2, 0, -9.2] });
  if (S.lean) gate.scale.setScalar(0.66);
  S.box(0.7, 4.6, 0.7, { r: 0.2, color: '#e8112d', parent: gate, at: [-2.6, 2.3, 0] });
  S.box(0.7, 4.6, 0.7, { r: 0.2, color: '#e8112d', parent: gate, at: [2.6, 2.3, 0] });
  S.box(6.2, 0.7, 0.7, { r: 0.2, color: '#ffd21a', parent: gate, at: [0, 4.7, 0] });
  const doorL = S.group({ parent: gate, at: [-2.25, 0, 0] }), doorR = S.group({ parent: gate, at: [2.25, 0, 0] });
  S.box(2.2, 3.6, 0.25, { r: 0.1, color: '#3f444b', parent: doorL, at: [1.1, 2.0, 0] });
  S.box(2.2, 3.6, 0.25, { r: 0.1, color: '#3f444b', parent: doorR, at: [-1.1, 2.0, 0] });
  gate.visible = false;
  const gateS = { open: 0 };

  // Speech: Ohm (the guide) and Static (the not-villain).
  const bubble = document.createElement('div'); bubble.className = 's25-bubble sy-ohm';
  bubble.innerHTML = '<span class="s25-bubble__who">OHM</span><span class="sy-say"></span>';
  const sayEl = bubble.querySelector('.sy-say');
  const bubblePin = S.pin(bubble, () => V3(OHM[0] + 1.4, 4.75, OHM[2]), { anchor: 'bottom-right', offset: [0, 0] });
  const sbub = document.createElement('div'); sbub.className = 's25-bubble sy-static';
  sbub.innerHTML = '<span class="s25-bubble__who">STATIC</span><span class="sy-say"></span>';
  const sSayEl = sbub.querySelector('.sy-say');
  // Static's bubble sits above him, or below him when he is up in the back of the yard (Ohm's bubble lives there).
  const sOff = [0, 0];
  const sBubblePin = S.pin(sbub, () => V3(stat.obj.position.x, 2.3, stat.obj.position.z), { anchor: 'bottom', get offset() { const z = stat.obj.position.z; sOff[0] = stat.obj.position.x > 8 ? -70 : 0; sOff[1] = z < 1 ? 150 : -4; return sOff; } });
  sBubblePin.show(false);
  const topEl = document.createElement('div'); topEl.className = 's25-pill s25-pill--big s25-pill--read sy-top';
  if (!S.lean) S.view.appendChild(topEl);              // lean: the instruction line says the goal
  // lean: talk balloons over the speakers' heads (tails down at them), one voice at a time (S.voice)
  const mkBal = (cls) => { const d = document.createElement('div'); d.className = 's25-bubble sy-bal ' + cls; d.innerHTML = '<span class="sy-say"></span>'; return d; };
  const obal = mkBal('sy-obal'), oBalEl = obal.firstChild;
  const sbal = mkBal('sy-sbal'), sBalEl = sbal.firstChild;
  const oBalPin = S.pin(obal, () => V3(OHMP[0], OHMP[1] + 4.9, OHMP[2]), { anchor: 'bottom', offset: [-70, -26] });
  const sBalPin = S.pin(sbal, () => V3(stat.obj.position.x, 2.2, stat.obj.position.z), { anchor: 'bottom', offset: [0, -24] });
  oBalPin.show(false); sBalPin.show(false);
  if (S.lean) { oBalPin.el.style.zIndex = '6'; sBalPin.el.style.zIndex = '6'; bubblePin.show(false); }   // a balloon is never drawn behind a scene label
  // keep both balloons inside the play view; the tail slides back the other way, so it still points at the speaker
  for (const pn of [oBalPin, sBalPin]) pn.baseX = (pn.o.offset || [0, 0])[0];
  function keepInView(pn, inner) {
    if (!pn.shown || pn.el.style.display === 'none') return;
    const v = S.view.getBoundingClientRect(); if (!v.width) return;
    const r = pn.el.getBoundingClientRect(), off = pn.o.offset || (pn.o.offset = [0, 0]);
    const cur = off[0] - pn.baseX, natL = r.left - cur, natR = r.right - cur, pad = 10;
    let dx = 0;
    if (natR > v.right - pad) dx = v.right - pad - natR;
    if (natL + dx < v.left + pad) dx = v.left + pad - natL;
    dx = Math.round(dx);
    if (pn.baseY == null) pn.baseY = off[1];
    const natT = r.top - (off[1] - pn.baseY), dy = Math.round(Math.min(60, Math.max(0, v.top + 6 - natT)));
    if (pn.baseY + dy !== off[1]) pn.o.offset = [off[0], pn.baseY + dy];
    if (dx !== cur || !pn.tailSet) {
      pn.o.offset = [pn.baseX + dx, pn.o.offset[1]]; pn.tailSet = true;
      inner.style.setProperty('--tail', `${Math.max(-(r.width / 2 - 24), Math.min(r.width / 2 - 24, -(pn.baseX + dx)))}px`);
    }
  }
  if (S.lean) S.onFrame(() => { keepInView(oBalPin, obal); keepInView(sBalPin, sbal); });
  // lean: the yard sign in the middle of the loop carries your guess (and, after the test, what really happened)
  const signEl = document.createElement('div'); signEl.className = 'sy-ysign';
  const signAt = { x: 0, z: 0 };
  const signPin = S.pin(signEl, () => V3(signAt.x, 0.3, signAt.z), { anchor: 'center' });
  signPin.show(false);
  function setSign(html) { if (!S.lean) return; if (html) { signEl.innerHTML = html; signPin.show(true); } else signPin.show(false); }

  // ── shared instanced meshes: wires, joints, plugs, critters, eyes, rays ──
  const MAXW = 90;
  const wireOut = S.instanced(S.geo.box(1, 0.26, 0.64), S.mat(INK), MAXW);
  const wireCore = S.instanced(S.geo.box(1, 0.3, 0.36), S.mat('#ffffff'), MAXW, { colors: true });
  const jointOut = S.instanced(S.geo.cyl(0.32, 0.32, 0.26, 14), S.mat(INK), 40);
  const jointCore = S.instanced(S.geo.cyl(0.18, 0.18, 0.3, 12), S.mat('#ffffff'), 40, { colors: true });
  const plugs = S.instanced(S.geo.cyl(0.3, 0.34, 0.34, 12), S.mat('#c5c9ce'), 40);
  const MAXC = 110;
  const critBody = S.instanced(S.geo.sphere(0.34, 14), S.mat('#ffffff'), MAXC, { colors: true });
  const critTuft = S.instanced(S.geo.cone(0.12, 0.34, 5), S.mat('#ff6a13'), MAXC);
  const whites = S.instanced(S.geo.sphere(0.12, 8), S.mat('#ffffff', { basic: true }), MAXC * 2 + 20);
  const pupils = S.instanced(S.geo.sphere(0.07, 6), S.mat(INK, { basic: true }), MAXC * 2 + 20);
  const rays = S.instanced(S.geo.box(0.12, 0.5, 0.12), S.mat('#ffe566', { basic: true }), 48);
  const ringGeo = new T.TorusGeometry(1.0, 0.09, 8, 36); mine.push(ringGeo);
  const selRing = new T.Mesh(ringGeo, S.mat('#ffd21a', { basic: true })); selRing.rotation.x = Math.PI / 2; S.scene.add(selRing); selRing.visible = false;
  const gapRing = new T.Mesh(ringGeo, S.mat('#ff5068', { basic: true })); gapRing.rotation.x = Math.PI / 2; S.scene.add(gapRing); gapRing.visible = false;
  // The open-gap marker (see buildVisuals): a pink dashed hole lying on the ground. One shared material, so
  // every open gap pulses together, in place (opacity + a small scale; nothing travels).
  const gapMarkProto = S.mat2d(3.3, 2.3, (g, w, hh) => {
    g.clearRect(0, 0, w, hh);
    g.fillStyle = 'rgba(255,80,104,.62)'; g.beginPath(); g.roundRect(10, 10, w - 20, hh - 20, 30); g.fill();
    g.setLineDash([22, 14]); g.lineWidth = 12; g.lineCap = 'round'; g.strokeStyle = '#1f1a2e'; g.stroke();
  }, { transparent: true });
  gapMarkProto.material = new T.MeshBasicMaterial({ map: gapMarkProto.material.map, transparent: true, depthWrite: false }); // unlit: full pink
  mine.push(gapMarkProto.material);
  gapMarkProto.visible = false; gapMarkProto.renderOrder = 3;
  const haloTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,243,184,1)'); gr.addColorStop(0.45, 'rgba(255,229,102,.45)'); gr.addColorStop(1, 'rgba(255,229,102,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new T.CanvasTexture(c); mine.push(t); return t;
  })();

  // ── lamp rigs (pooled), counters, fan ──
  const lamps = [];
  for (let i = 0; i < 4; i++) {
    const g = S.group(); g.visible = false;
    S.cyl(0.46, 0.56, 0.5, { color: '#9ea3a8', parent: g, at: [0, 0.25, 0], seg: 14 });
    S.cyl(0.34, 0.4, 0.3, { color: '#c5c9ce', parent: g, at: [0, 0.62, 0], seg: 14 });
    const glassMat = S.mat('#9be7ff').clone();
    const body = S.group({ parent: g, at: [0, 0.8, 0] });
    const glass = new T.Mesh(S.geo.sphere(0.7, 18), glassMat); glass.position.y = 0.58; body.add(glass);
    const mouth = S.sphere(0.1, { color: INK, parent: body, at: [0, 0.42, 0.64], seg: 8 });
    const haloMat = new T.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 });
    const halo = new T.Sprite(haloMat); halo.position.y = 1.4; halo.scale.set(0.01, 0.01, 1); g.add(halo);
    lamps.push({ g, body, glass, glassMat, mouth, halo, haloMat, el: null, glow: 0, pin: null, zpin: null, wake: 0 });
  }
  const counters = [];
  for (let i = 0; i < 3; i++) {
    const g = S.group(); g.visible = false;
    S.box(1.35, 0.9, 1.0, { r: 0.18, color: '#3f444b', parent: g, at: [0, 0.45, 0] });
    S.box(1.0, 0.2, 0.8, { r: 0.08, color: '#35dc8a', parent: g, at: [0, 0.95, 0] });
    counters.push({ g, el: null, pin: null, digit: null });
  }
  const fan = S.group(); fan.visible = false;
  S.cyl(0.12, 0.14, 2.0, { color: '#e3e6ec', parent: fan, at: [0, 1.0, 0], seg: 8 });
  const fanHead = S.group({ parent: fan, at: [0, 2.0, 0.15] });
  ['#ff5068', '#ffd21a', '#35dc8a', '#8ec640'].forEach((c, k) => { const piv = S.group({ parent: fanHead }); piv.rotation.z = k * Math.PI / 2; S.box(0.42, 1.0, 0.08, { r: 0.04, color: c, parent: piv, at: [0, 0.5, 0] }); });
  S.sphere(0.16, { color: INK, parent: fanHead, at: [0, 0, 0.06] });

  // ── part props: little toys built from primitives, laid along the wire (local x = along the wire) ──
  const halfCyl = new T.CylinderGeometry(0.62, 0.62, 0.26, 18, 1, false, 0, Math.PI); mine.push(halfCyl);
  const halfCylIn = new T.CylinderGeometry(0.5, 0.5, 0.3, 18, 1, false, 0, Math.PI); mine.push(halfCylIn);
  const torus = new T.TorusGeometry(0.46, 0.08, 6, 22); mine.push(torus);
  function makePart(id, k = 0) {
    const g = new T.Group();
    const at = (o, x, y, z) => { o.position.set(x, y, z); g.add(o); return o; };
    const mesh = (geo, color) => new T.Mesh(geo, S.mat(color));
    const skin = (n) => SKIN[(k + n) % SKIN.length];
    switch (id) {
      case 'wire':
        at(mesh(S.geo.box(1.5, 0.34, 0.7, 0.12), INK), 0, 0.17, 0); g.userData.core = at(mesh(S.geo.box(1.52, 0.38, 0.44, 0.1), '#ff6a13'), 0, 0.2, 0);
        for (const x of [-0.78, 0.78]) at(mesh(S.geo.box(0.42, 0.42, 0.62, 0.12), '#e8112d'), x, 0.24, 0);   // clip ends
        break;
      case 'foil':
        at(mesh(S.geo.box(1.85, 0.12, 0.95, 0.05), '#c5c9ce'), 0, 0.08, 0);
        at(mesh(S.geo.box(0.7, 0.1, 0.5, 0.04), '#fff8f6'), -0.35, 0.16, 0.12).rotation.y = 0.5;
        at(mesh(S.geo.box(0.6, 0.1, 0.4, 0.04), '#d8f6ff'), 0.45, 0.15, -0.15).rotation.y = -0.4; break;
      case 'spoon': case 'sharedSpoon':
        at(mesh(S.geo.box(1.3, 0.12, 0.22, 0.05), '#c5c9ce'), -0.25, 0.2, 0);
        at(mesh(S.geo.sphere(0.4, 12), '#e3e6ec'), 0.55, 0.18, 0).scale.set(1.15, 0.35, 0.85);
        if (id === 'sharedSpoon') { at(mesh(S.geo.sphere(0.24, 10), skin(0)), -0.85, 0.32, 0); at(mesh(S.geo.sphere(0.24, 10), skin(2)), 0.2, 0.36, 0.05); }
        break;
      case 'apple': {
        const o = at(new T.Mesh(halfCyl, S.mat('#e8112d')), 0, 0.14, 0.2); o.rotation.y = Math.PI / 2 * 0 + Math.PI;
        const i2 = at(new T.Mesh(halfCylIn, S.mat('#fff3b8')), 0, 0.15, 0.2); i2.rotation.y = Math.PI;
        at(mesh(S.geo.sphere(0.07, 6), '#5c3a21'), -0.15, 0.32, -0.1); at(mesh(S.geo.sphere(0.07, 6), '#5c3a21'), 0.15, 0.32, -0.1); break;
      }
      case 'dough':
        at(mesh(S.geo.sphere(0.6, 14), '#ff5068'), -0.15, 0.25, 0).scale.set(1.25, 0.55, 0.9);
        at(mesh(S.geo.sphere(0.36, 12), '#ff5068'), 0.45, 0.25, 0.1).scale.set(1, 0.6, 1); break;
      case 'person': {
        at(mesh(S.geo.cyl(0.26, 0.36, 0.95, 12), SHIRT[k % SHIRT.length]), 0, 0.5, 0);
        at(mesh(S.geo.sphere(0.32, 12), skin(0)), 0, 1.25, 0);
        at(mesh(S.geo.box(1.8, 0.16, 0.18, 0.06), SHIRT[k % SHIRT.length]), 0, 0.85, 0);
        at(mesh(S.geo.sphere(0.14, 8), skin(0)), -0.92, 0.85, 0); at(mesh(S.geo.sphere(0.14, 8), skin(0)), 0.92, 0.85, 0);
        g.userData.person = true; break;
      }
      case 'hands':
        at(mesh(S.geo.box(0.85, 0.2, 0.22, 0.08), skin(1)), -0.5, 0.35, 0).rotation.z = 0.25;
        at(mesh(S.geo.box(0.85, 0.2, 0.22, 0.08), skin(3)), 0.5, 0.35, 0).rotation.z = -0.25;
        at(mesh(S.geo.sphere(0.24, 10), skin(1)), -0.07, 0.5, 0); at(mesh(S.geo.sphere(0.22, 10), skin(3)), 0.12, 0.48, 0.06); break;
      case 'plasticFork':
        at(mesh(S.geo.box(1.0, 0.12, 0.2, 0.05), '#35dc8a'), -0.45, 0.16, 0);
        at(mesh(S.geo.box(0.32, 0.12, 0.5, 0.05), '#35dc8a'), 0.2, 0.16, 0);
        for (const z of [-0.18, 0, 0.18]) at(mesh(S.geo.box(0.5, 0.1, 0.08), '#35dc8a'), 0.6, 0.16, z); break;
      case 'rubberBand': { const o = at(new T.Mesh(torus, S.mat('#39c8ff')), 0, 0.12, 0); o.rotation.x = Math.PI / 2; o.scale.set(1.6, 0.8, 1); break; }
      case 'craftStick': at(mesh(S.geo.box(1.75, 0.12, 0.38, 0.06), '#ffe566'), 0, 0.1, 0); break;
      case 'air':
        for (const [x, s] of [[-0.35, 0.22], [0.05, 0.3], [0.42, 0.2]]) at(new T.Mesh(S.geo.sphere(1, 10), S.mat('#ffffff', { transparent: true, opacity: 0.7 })), x, 0.7, 0).scale.setScalar(s);
        break;
      default: break;
    }
    return g;
  }

  // ── game state ──
  const G = {
    level: Math.min(Math.max(ctx.level || 1, 1), levels.length), pz: 0, phase: 'boot', P: null,
    tracedFirst: 0, breaksL5: 0, predictions: [], completed: false, tests: 0, streak: 0, loops: 0,
    toy: false, toyDone: false, rung: 0, rungAt: -99, idle: 0, fails: 0, levelTraced: [], mood: 'happy', moodT: 0, sSay: 0, inset: null,
  };
  let run = 0, alive = true;
  const pz = () => G.P;

  /** How long a lean balloon stays up (game ms): long enough to read it twice. */
  const balMs = (t) => Math.min(6500, 2600 + String(t || '').length * 55);
  function say(text, mood, ms) {
    if (S.lean) {
      // lean: one voice at a time (S.voice); the balloon's tail points down at Ohm
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) S.voice.hide('ohm');
      else S.voice.say('ohm', { on: () => { oBalEl.textContent = t; oBalPin.show(true); obal.classList.remove('is-new'); void obal.offsetWidth; obal.classList.add('is-new'); },
        off: () => oBalPin.show(false) }, balMs(t));
      if (mood) setMood(mood);
      if (text) hud.describe(text);
      return;
    }
    sayEl.textContent = text || '';
    bubblePin.show(!!text);
    bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new');
    if (mood) setMood(mood);
    if (text) hud.describe(text);
    if (ms) { const my = ++G.sayN; kit.after(ms, () => { if (G.sayN === my) bubblePin.show(false); }); } else G.sayN++;
  }
  G.sayN = 0;
  function setMood(m, hold = 2.4) { ohm.setMood(m); G.moodT = hold; }
  function staticSay(text, ms = 3500) {
    if (S.lean) {
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) S.voice.hide('static');
      else S.voice.say('static', { on: () => { sBalEl.textContent = t; sBalPin.show(true); }, off: () => sBalPin.show(false) }, Math.max(ms, balMs(t)));
      return;
    }
    sSayEl.textContent = text || ''; sBubblePin.show(!!text);
    if (text) { const my = ++G.sSay; kit.after(ms, () => { if (G.sSay === my) sBubblePin.show(false); }); }
  }
  const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));
  /** A line only the default screen shows: in lean the instruction line, the yard or another balloon already says it. */
  function dStaticSay(text, ms) { if (!S.lean) staticSay(text, ms); }
  function dCaption(text, ms) { if (!S.lean) hud.caption(text, ms); }

  // ── lean: the one instruction line (the goal, never the keys) and the key bar ──
  const sentences = (s) => String(s || '').match(/[^.!?]+[.!?]+/g) || (s ? [String(s)] : []);
  /** "Two people. They are not touching. Will the lamp light?" → question on the line, the rest in Ohm's balloon. */
  const questionOf = (ask) => { const ss = sentences(ask).map((x) => x.trim()); const q = ss.filter((x) => x.endsWith('?')); return q.length ? q[q.length - 1] : ''; };
  const storyOf = (ask) => sentences(ask).map((x) => x.trim()).filter((x) => !x.endsWith('?')).join(' ');
  const SCRIPT_GOAL = { 'space-held': 'Light the lamp with one wire.', next: 'Why did nothing move?', 'slot-filled': 'Add a wire back to EARTH.', lit: 'Now light the lamp!' };
  /** The goal right now, in plain words; null keeps the line as it is (a card has the floor). */
  function goalNow() {
    const p = pz(), ph = G.phase;
    if (ph === 'maker') return 'Hide one gap for a friend.';
    if (!p || ph === 'cards' || ph === 'boot' || ph === 'done') return null;
    if (G.toy) return 'Make the sparks run. Then let go!';
    if (ph === 'after') {
      const lv = levels[G.level - 1], last = !isRemix && lv && G.pz >= lv.puzzles.length - 1;
      if (last) return G.level === levels.length ? 'The gate is open! See your stars.' : 'Level done! See your stars.';
      return p.def.type === 'predict' || p.def.type === 'count' ? 'You found out! On to the next one.' : 'Loop closed! On to the next one.';
    }
    const w = scriptWait();
    if (w && SCRIPT_GOAL[w]) return SCRIPT_GOAL[w];
    const t = p.def.type;
    if (t === 'predict') return p.locked ? 'Test it and see!' : questionOf(p.def.ask) || 'Will the lamp light?';
    if (t === 'count') return p.locked ? 'Test it. Watch the counters!' : 'Which counter will count the most?';
    if (t === 'break') {
      const n = p.breaks.size, need = p.def.need || 2;
      return n === 0 ? 'Make both lamps go dark.' : n < need ? 'Now make them go dark another way.' : 'Find one more way, or go on.';
    }
    if (G.remixPlaying) return 'Find the hidden gap. Light the lamp.';
    if (G.level === levels.length && !isRemix) return 'Fix the yard. Open the gate!';
    const gaps = p.els.filter((e) => e.kind === 'slot').length, lit = p.els.filter((e) => e.kind === 'lamp').length;
    return `${gaps > 1 ? 'Fill every gap' : 'Fill the gap'}. Light the ${lit > 1 ? 'lamps' : 'lamp'}.`;
  }
  function leanAsk() {
    if (!S.lean) return;
    const t = goalNow();
    if (t == null) return;
    S.instruct(t, { read: () => sfx.say(t) });
  }
  /** Lean: the key bar for this moment (keycap + picture + one word, never the same word twice). */
  function leanRail() {
    if (!S.lean) return;
    const p = pz(), ph = G.phase, t = p && p.def.type;
    const after = ph === 'after';
    S.hintKey(!!p && !after && (ph === 'fix' || ph === 'choose'));
    if (G.toy) {
      for (const k of ['left', 'up', 'down', 'right']) railSet(k, '', '', { hide: true });
      railSet('space', 'HOLD', 'hold'); railSet('click', 'TRACE', 'trace', { hide: true });
      return;
    }
    const w = scriptWait();
    if (p && p.script >= 0 && !after) {
      // level 1 teaches one key at a time: first HOLD (and nothing happens), then ↑ puts the wire in
      const upOn = w === 'slot-filled' || p.def.script.slice(0, p.script).some((s) => s.wait === 'slot-filled');
      for (const k of ['left', 'down', 'right']) railSet(k, k === 'down' ? 'TAKE OUT' : k === 'left' ? 'BACK' : 'NEXT', '', { hide: true });
      railSet('up', 'SWAP', 'swap', { hide: !upOn, off: w !== 'slot-filled' });
      railSet('space', w === 'next' ? 'NEXT' : 'HOLD', w === 'next' ? 'go' : 'hold', { off: w === 'slot-filled' });
      railSet('click', 'TRACE', 'trace', { hide: true });
      return;
    }
    // doc 12: a key that does nothing in this moment leaves the bar (no faded keys); only the yard's short busy
    // moments (the silence, the trace) dim the bar a little
    if (after) {
      for (const k of ['left', 'up', 'down', 'right', 'click']) railSet(k, '', '', { hide: true });
      railSet('space', 'NEXT', 'go');
      return;
    }
    const choose = ph === 'choose' && p && !p.locked;
    const locked = p && (t === 'predict' || t === 'count');
    if (t === 'predict') { railSet('left', 'GAP', 'gap', { hide: !choose }); railSet('right', 'LOOP', 'loop', { hide: !choose }); }
    else {
      const many = !!p && (locked ? (p.def.choices || []).length > 1 : p.slotOrder.length > 1);
      const nav = locked ? choose : (ph === 'fix' || ph === 'maker') && many;
      railSet('left', 'BACK', 'back', { hide: !nav }); railSet('right', 'NEXT', 'next', { hide: !nav });
    }
    const parts2 = !locked && (ph === 'fix' || ph === 'maker');
    railSet('up', 'SWAP', 'swap', { hide: !parts2 }); railSet('down', 'TAKE OUT', 'out', { hide: !parts2 });
    if (choose && t === 'count') railSet('space', 'PICK', 'pick');
    else railSet('space', 'HOLD', 'hold', { hide: choose });     // a prediction is answered with ← / →, not SPACE
    if (ph === 'maker') railSet('click', 'READY', 'ready');
    else if (t === 'break' && p.breaks.size >= (p.def.need || 2)) railSet('click', 'DONE', 'go');
    else railSet('click', 'TRACE', 'trace');
  }
  /** Lean: a card is about to take the floor: no stale goal, balloon, sign or hint key under it. */
  function leanCard() {
    if (!S.lean) return;
    S.instruct(''); S.voice.clear(); S.hintKey(false); setSign(null);
    // under a card only SPACE does something (it closes the card); the other keys leave the bar
    for (const k of ['left', 'up', 'down', 'right', 'click']) railSet(k, '', '', { hide: true });
    railSet('space', 'NEXT', 'go');
  }
  /** Lean: the guess (and the truth, once known) on the yard sign; the chosen counter(s) light up. */
  function leanChoice() {
    const p = pz(); if (!S.lean || !p) return;
    const t = p.def.type;
    if (t !== 'predict' && t !== 'count') { setSign(null); return; }
    const xs = p.poly.map((q) => q[0]), ys = p.poly.map((q) => q[1]);
    signAt.x = wx((Math.min(...xs) + Math.max(...xs)) / 2); signAt.z = wz((Math.min(...ys) + Math.max(...ys)) / 2);
    const name = (k) => (t === 'count' ? String((p.def.choices || [])[k] || '') : k ? 'a LOOP' : 'a GAP');
    if (t === 'count') {
      const all = p.choice >= counters.filter((c) => c.el).length;
      for (const c of counters) if (c.el && c.digit) c.digit.classList.toggle('is-pick', !p.truth && (all || counters.indexOf(c) === p.choice));
    }
    if (t === 'predict' && !p.locked) { setSign(null); return; }
    if (t === 'count' && p.truth == null) { setSign(null); return; }   // doc 12: the lit counter is the guess; the sign comes with the truth
    let h = `${p.locked ? 'You said' : 'Your guess'}: <b>${esc(name(p.choice).replace(/^(The|All)/, (m) => m.toLowerCase()))}</b>`;
    if (p.truth != null) h += `<span class="is-was">It was: <b>${esc(t === 'count' ? name(p.def.answer).replace(/^(The|All)/, (m) => m.toLowerCase()) : p.truth === 'loop' ? 'a LOOP' : 'a GAP')}</b></span>`;
    setSign(h);
  }
  /** Lean: after a solved yard, the yard stays on screen and the key bar asks for NEXT (no card after every yard). */
  function afterWait() {
    return new Promise((resolve) => { G.afterAt = performance.now(); G.afterResolve = resolve; });
  }

  // ── build a live puzzle from data (layout in spec stage px, drawn in world units) ──
  function build(def) {
    const poly = SHAPES[def.shape] || SHAPES.ring;
    const samples = resample(poly);
    const L = (samples.length - 1) * STEP;
    const at = (s) => samples[Math.max(0, Math.min(samples.length - 1, Math.round(s / STEP)))];
    const tangent = (s) => { const a = at(Math.max(0, s - 8)), c = at(Math.min(L, s + 8)); return Math.atan2(-(c[1] - a[1]), c[0] - a[0]); };
    const N = def.path.length;
    const slots = {};
    const els = parsePath(def.path).map(({ kind, arg }, i) => {
      const s = ((i + 0.5) / N) * L;
      const e = { kind, arg, s, pos: at(s), ry: tangent(s), i, main: true };
      if (kind === 'slot') { slots[arg] = slots[arg] || { id: arg, part: (def.slots && def.slots[arg] && def.slots[arg].start) || 'empty', el: e }; e.slot = slots[arg]; }
      return e;
    });
    // Branches: dead ends leaving at element `at`, at a right angle, away from the loop's middle.
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
    const mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const branches = (def.branches || []).map((b) => {
      const base = els[b.at] ? els[b.at].pos : samples[0];
      const a = at(Math.max(0, els[b.at].s - 8)), c = at(Math.min(L, els[b.at].s + 8));
      let nx = -(c[1] - a[1]), ny = c[0] - a[0];
      if (Math.abs(nx) >= Math.abs(ny)) { nx = Math.sign(nx) || 1; ny = 0; } else { ny = Math.sign(ny) || 1; nx = 0; }
      if ((base[0] + nx * 10 - mid[0]) ** 2 + (base[1] + ny * 10 - mid[1]) ** 2 < (base[0] - mid[0]) ** 2 + (base[1] - mid[1]) ** 2) { nx = -nx; ny = -ny; }
      // Pick the first axis direction (away from the middle first) that stays on the yard and never runs along
      // or across the loop's own wire: a dead end must look like a dead end.
      const reach = BRANCH_STEP * b.path.length;
      const clearance = (dx, dy) => {
        const ex = base[0] + dx * reach, ey = base[1] + dy * reach;
        if (ex < 40 || ex > 920 || ey < 30 || ey > 470) return -1;
        let c = Infinity;
        for (let d = 44; d <= reach; d += 8) c = Math.min(c, distToPoly(poly, base[0] + dx * d, base[1] + dy * d));
        return c;
      };
      // sideways (x) dead ends read best through the tilted camera; depth-wise ones hide behind lamps
      const tries = [[nx, ny], [-nx, -ny], [ny, nx], [-ny, -nx]].map(([dx, dy], k) => ({ d: [dx, dy], c: clearance(dx, dy), k }))
        .filter((o) => o.c >= 34).sort((A, B) => (Math.abs(B.d[0]) - Math.abs(A.d[0])) || (A.k - B.k));
      const pick = tries.length ? tries[0].d : [nx, ny];
      nx = pick[0]; ny = pick[1];
      const bry = Math.atan2(-ny, nx);
      const bel = parsePath(b.path).map(({ kind, arg }, k) => {
        const e = { kind, arg, pos: [base[0] + nx * BRANCH_STEP * (k + 1), base[1] + ny * BRANCH_STEP * (k + 1)], ry: bry, main: false, bs: BRANCH_STEP * (k + 1) };
        if (kind === 'slot') { slots[arg] = { id: arg, part: (def.slots && def.slots[arg] && def.slots[arg].start) || 'empty', el: e }; e.slot = slots[arg]; }
        return e;
      });
      return { base, end: bel.length ? bel[bel.length - 1].pos : base, els: bel, dir: [nx, ny], len: reach };
    });
    const slotOrder = [...els.filter((e) => e.slot), ...branches.flatMap((b) => b.els.filter((e) => e.slot))].map((e) => e.slot)
      .filter((s, i, arr) => arr.indexOf(s) === i);
    const tray = trayOf(def);
    const gapS = els.filter((e) => e.kind === 'slot' || e.kind === 'fixed').map((e) => e.s);
    const solidS = els.filter((e) => e.kind === 'lamp' || e.kind === 'counter' || e.kind === 'fan').map((e) => e.s);
    const dots = [];
    for (let s = DOT_GAP / 2; s < L; s += DOT_GAP) dots.push(s);
    return { def, poly, samples, L, at, els, slots, slotOrder, sel: 0, tray, branches, gapS, solidS, dots,
      holdMs: holdFor(def.holdMs || holdDefault), offset: 0, held: 0, running: false, silence: 0, trace: null,
      choice: def.type === 'count' ? 0 : 1, locked: false, breaks: new Set(), counts: 0,
      tested: false, traced: false, confused: 0, failed: false, script: def.guided && Array.isArray(def.script) ? 0 : -1, solved: false, notice: null, revealed: {} };
  }
  const slotMap = (p) => Object.fromEntries(Object.values(p.slots).map((s) => [s.id, s.part]));
  function partAt(e) { return e.kind === 'slot' ? e.slot.part : e.kind === 'fixed' ? e.arg : null; }
  function firstGapEl(p) { const i = firstGap(p.def, slotMap(p), parts); return i < 0 ? null : p.els[i]; }
  const complete = (p) => !firstGapEl(p);

  // ── visuals for the live puzzle ──
  let Y = null;     // { group, pins: [], slotVis: {id: {...}}, fixedVis: [], trayVis: [] }
  const W = (pt, y = 0) => V3(wx(pt[0]), y, wz(pt[1]));
  function clearVisuals() {
    clearChips();
    if (!Y) return;
    for (const pn of Y.pins) pn.remove();
    // the tray props and the "?" marks live outside Y.group: take them away too (they used to linger into the next yard)
    for (const tv of Y.trayVis) S.scene.remove(tv.g);
    for (const q of Y.qPins) q.remove();
    S.scene.remove(Y.group);
    for (const l of lamps) { l.g.visible = false; l.el = null; }
    for (const c of counters) { c.g.visible = false; c.el = null; }
    fan.visible = false;
    selRing.visible = false; gapRing.visible = false;
    Y = null;
  }
  function addPin(content, target, o) { const pn = S.pin(content, target, o); Y.pins.push(pn); return pn; }
  function buildVisuals(p) {
    clearVisuals();
    Y = { group: S.group(), pins: [], slotVis: {}, fixedVis: [], trayVis: [], qPins: [], lampN: 0 };
    // wires: main loop (with gaps cut out under every slot/fixed part) + leads to the board + branches
    const segs = [], joints = [], plugAt = [];
    const gaps = p.gapS.map((s) => [s - GAP_HALF, s + GAP_HALF]);
    for (const w of wirePieces(p.poly, gaps)) segs.push({ w, main: true });
    p.poly.slice(1, -1).forEach((pt, i) => { const s = p.poly.slice(0, i + 2).reduce((a, q, j, arr) => a + (j ? Math.hypot(q[0] - arr[j - 1][0], q[1] - arr[j - 1][1]) : 0), 0); if (!gaps.some(([a, b]) => s > a - 4 && s < b + 4)) joints.push({ pt, main: true }); });
    for (const s of p.gapS) { plugAt.push(p.at(s - GAP_HALF), p.at(s + GAP_HALF)); }
    for (const b of p.branches) {
      const bgaps = b.els.filter((e) => e.kind === 'slot' || e.kind === 'fixed').map((e) => [e.bs - GAP_HALF, e.bs + GAP_HALF]);
      for (const w of wirePieces([b.base, b.end], bgaps)) segs.push({ w, main: false });
      for (const e of b.els) if (e.kind === 'slot' || e.kind === 'fixed') { const [nx, ny] = b.dir; plugAt.push([e.pos[0] - nx * GAP_HALF, e.pos[1] - ny * GAP_HALF], [e.pos[0] + nx * GAP_HALF, e.pos[1] + ny * GAP_HALF]); }
      joints.push({ pt: b.base, main: true });
    }
    Y.segs = segs; Y.joints = joints;
    // leads from the board pads to the loop ends (crossed when the leads are swapped)
    const kP = [BOARD.keyX, wz(K[1])], eP = [BOARD.earthX, wz(E[1])];
    const lead = (a, b, y) => Y.leads.push({ a, b, y });
    Y.leads = [];
    if (p.def.swapLeads) { lead(kP, [wx(E[0]) + 0.2, wz(E[1])], 0); lead(eP, [wx(K[0]) + 0.2, wz(K[1])], 0.35); } else { lead(kP, [wx(K[0]) + 0.2, wz(K[1])], 0); lead(eP, [wx(E[0]) + 0.2, wz(E[1])], 0); }
    plugs.count(0);
    plugAt.forEach((pt, i) => plugs.set(i, wx(pt[0]), 0.17, wz(pt[1])));
    plugs.count(plugAt.length); plugs.commit();
    // elements
    let lampI = 0, cntI = 0, slotK = 0;
    const allEls = [...p.els, ...p.branches.flatMap((b) => b.els)];
    for (const e of allEls) {
      const pos = W(e.pos);
      if (e.kind === 'lamp' && lampI < lamps.length) {
        const L0 = lamps[lampI++]; L0.el = e; L0.g.visible = true; L0.g.position.copy(pos); L0.glow = 0; L0.wake = 0;
        const big = e.arg === 'GATE'; L0.g.scale.setScalar(big ? 1.3 : 1);
        L0.dead = e.arg === 'decoy' || !e.main;
        const name = L0.dead ? 'DEAD END' : big ? 'GATE' : `LAMP ${e.arg}`;
        // lean: no name tags or Zzz on the lamps (a lamp is a lamp; dark or lit says the rest)
        if (S.lean) { L0.pin = null; L0.zpin = null; continue; }
        L0.pin = L0.dead ? addPin(name, () => V3(L0.g.position.x, 2.4, L0.g.position.z), { cls: 's25-pill sy-lamp is-dead', anchor: 'bottom' })
          : addPin(name, () => V3(L0.g.position.x, 0.2, L0.g.position.z + 1.05), { cls: 's25-pill sy-lamp', anchor: 'top' });
        L0.zpin = addPin('<span>Z</span><span>z</span><span>z</span>', () => V3(L0.g.position.x + 0.55, 2.35 * L0.g.scale.y, L0.g.position.z), { cls: 'sy-z', html: true, anchor: 'bottom-left' });
      } else if (e.kind === 'counter' && cntI < counters.length) {
        const c = counters[cntI++]; c.el = e; c.g.visible = true; c.g.position.copy(pos); c.g.rotation.y = e.ry;
        c.digit = document.createElement('div'); c.digit.className = 'sy-count'; c.digit.textContent = '0';
        c.pin = addPin(c.digit, () => V3(c.g.position.x, 1.2, c.g.position.z), { anchor: 'bottom' });
      } else if (e.kind === 'fan') {
        fan.visible = true; fan.position.copy(pos);
        if (!S.lean) addPin('FAN', () => V3(fan.position.x, 0.2, fan.position.z + 0.9), { cls: 's25-pill sy-lamp', anchor: 'top' });
      } else if (e.kind === 'slot' || e.kind === 'fixed') {
        const vis = { e, g: S.group({ parent: Y.group, at: [pos.x, 0, pos.z] }), prop: null, pop: 0, k: slotK++ };
        vis.g.rotation.y = e.ry;
        vis.base = S.box(1.95, 0.1, 1.3, { r: 0.05, color: e.kind === 'fixed' ? '#9ea3a8' : '#3f444b', parent: vis.g, at: [0, 0.05, 0] });
        if (e.kind === 'slot' && e.main) {
          // An open gap must read as OPEN at a glance (QA): the cable visibly stops, a pink dashed hole pulses
          // in place and a GAP pill sits over it. Nothing travels: spec §1 (no dot moves while there is a gap).
          vis.gapMark = gapMarkProto.clone(); vis.gapMark.visible = false; vis.gapMark.position.set(0, 0.17, 0); vis.g.add(vis.gapMark);
          // lean: no GAP word over it (the pink hole is the gap)
          vis.gapPin = S.lean ? null : addPin('GAP', () => V3(vis.g.position.x, 1.15, vis.g.position.z), { cls: 's25-pill sy-gappill', anchor: 'bottom' });
          if (vis.gapPin) vis.gapPin.show(false);
        }
        const pill = document.createElement('div'); pill.className = 's25-pill sy-part';
        vis.pill = pill;
        vis.pin = addPin(pill, () => V3(vis.g.position.x, 0.1, vis.g.position.z + 0.85), { anchor: 'top' });
        if (e.kind === 'slot') { Y.slotVis[e.slot.id] = vis; }
        else Y.fixedVis.push(vis);
        setProp(vis, partAt(e), false);
      }
    }
    Y.lampN = lampI;
    renderTray(false);
    refreshPills();
  }
  function setProp(vis, id, animate = true) {
    if (vis.prop) vis.g.remove(vis.prop);
    vis.prop = makePart(id, vis.k + (vis.e.kind === 'fixed' ? 2 : 0));
    vis.g.add(vis.prop);
    vis.part = id;
    vis.prop.position.y = PROP_Y;
    if (animate && !RM) { vis.drop = 1; vis.prop.position.y = 2.2; }
    vis.pop = 0.35;
  }
  function renderTray(animate) {
    if (!Y) return;
    for (const tv of Y.trayVis) { S.scene.remove(tv.g); if (tv.pin) { tv.pin.remove(); Y.pins.splice(Y.pins.indexOf(tv.pin), 1); } }
    Y.trayVis = [];
    const p = pz();
    const items = p ? p.tray.filter((x) => !EMPTYISH.has(x)) : [];
    const showShelf = !!(p && (items.length || p.def.type === 'fix' || p.def.type === 'break')) && !G.toy && G.phase !== 'maker';
    trayTag.show(showShelf && !S.lean); shelf.visible = showShelf;   // lean: no TRAY tag (the shelf says it)
    items.forEach((id, i) => {
      const x = 0.8 + (i - (items.length - 1) / 2) * (items.length >= 4 ? 3.6 : 4.7);
      const g = S.group({ at: [x, 0.4, TRAY_Z - 0.25] });
      const prop = makePart(id, i + 3); prop.scale.setScalar(1.05); prop.rotation.x = 0.55; g.add(prop);
      if (animate && !RM) { prop.position.y = 2; kit.tween(prop.position, { y: 0 }, 380, 'bounce'); }
      // lean: only the materials keep their name (a spare wire is plainly a wire)
      const pin = S.lean && id === 'wire' ? null : addPin(partOf(id).label, () => V3(x, 0.45, TRAY_Z + 0.78), { cls: 's25-pill sy-part sy-trayitem' });
      Y.trayVis.push({ g, pin, id });
    });
  }
  function refreshPills() {
    const p = pz(); if (!p || !Y) return;
    const selSlot = (G.phase === 'fix' || G.phase === 'maker') && !G.toy ? p.slotOrder[p.sel] : null;
    for (const vis of [...Object.values(Y.slotVis), ...Y.fixedVis]) {
      const part = partAt(vis.e), empty = EMPTYISH.has(part);
      const sel = vis.e.slot && vis.e.slot === selSlot;
      const revealed = !isBridge(part) && (p.revealed[vis.e.slot ? vis.e.slot.id : 'f' + vis.e.i] || vis.e === p.notice);
      const label = partOf(part).label;
      vis.pill.className = 's25-pill sy-part' + (empty ? ' is-empty' : revealed ? ' is-no' : '') + (sel ? ' is-sel' : '') + (vis.e === p.notice ? ' is-gap' : '');
      if (S.lean) {
        // lean (doc 12): a part's name shows only where it helps now: the slot you are changing, the spot the trace
        // stopped at, and the materials of a predict yard (reading them is the question). Wires and holes need no word.
        const named = part !== 'wire' && part !== 'empty' && (sel || vis.e === p.notice || (p.def.type === 'predict' && vis.e.kind === 'fixed'));
        vis.pin.show(named);
        if (named && vis.pill.textContent !== label) vis.pill.textContent = label;
      } else {
        const kc = sel;
        vis.pill.innerHTML = (kc ? '<span class="s25-key">↑</span>' : '') + esc(empty ? (part === 'air' ? 'not touching' : '? nothing') : label) + (kc ? '<span class="s25-key">↓</span>' : '');
      }
      if (vis.gapMark) {
        const open = empty && showGapMarks();
        vis.gapMark.visible = open; if (vis.gapPin) vis.gapPin.show(open); vis.base.visible = !open;
      }
    }
  }
  // Empty main-path slots are marked while you build or break (not in PREDICT, where spotting it is the task,
  // and not in a friend's remix yard, where the gap is meant to be hidden).
  const showGapMarks = () => G.phase === 'fix' && !G.toy && !G.remixPlaying;
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

  // ── choices (predict / count) ──
  let choiceWrap = null, choicePin = null;
  function showChoices(p) {
    hideChoices();
    if (p.def.type !== 'predict' && p.def.type !== 'count') return;
    if (S.lean) return;               // lean: the answers are the keys (GAP / LOOP) or the counters themselves, plus the yard sign
    choiceWrap = document.createElement('div'); choiceWrap.className = 'sy-choices';
    const xs = p.poly.map((q) => q[0]), ys = p.poly.map((q) => q[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    if (p.def.type === 'count') {
      choiceWrap.style.gridTemplateColumns = '1fr 1fr';
      (p.def.choices || []).forEach((ch) => { const d = document.createElement('div'); d.className = 'sy-choice is-word'; d.textContent = ch; choiceWrap.appendChild(d); });
    } else {
      choiceWrap.style.gridTemplateColumns = '1fr 1fr';
      for (const [w, k] of [['GAP', '←'], ['LOOP', '→']]) {
        const d = document.createElement('div'); d.className = 'sy-choice';
        d.innerHTML = k === '←' ? `<span class="s25-key">${k}</span>${w}` : `${w}<span class="s25-key">${k}</span>`;
        choiceWrap.appendChild(d);
      }
    }
    choicePin = S.pin(choiceWrap, () => V3(wx(cx), 0.5, wz(cy) + 0.2));
    updateChoices();
  }
  function hideChoices() { if (choicePin) { choicePin.remove(); choicePin = null; choiceWrap = null; } }
  function updateChoices() {
    leanChoice();
    const p = pz(); if (!choiceWrap || !p) return;
    [...choiceWrap.children].forEach((d, i) => {
      d.classList.toggle('is-sel', i === p.choice);
      d.classList.toggle('is-dim', p.locked && i !== p.choice);
      if (p.locked && i === p.choice && !d.dataset.ok) { d.dataset.ok = 1; d.append(' ✓'); }
    });
  }

  // ── level / puzzle flow ──
  async function start() {
    const my = ++run;
    G.phase = 'cards';
    hud.level(0, 0);
    if (isRemix) return remixStart(my);
    if (G.level === 1 && G.pz === 0 && !G.toyDone) return toy();
    leanCard();
    await S.card({ kind: 'intro', kicker: S.lean ? null : 'SPARK WORKS', title: 'Close the loop!', lines: S.lean ? ['Fill the gaps. Then hold the KEY pad to test your loop.']
      : ['Fill the gaps. Then HOLD your key.', { text: 'BUILDER: ← → pick a slot, ↑ ↓ change its part. PLAYER: hold the KEY pad (SPACE).', small: true }],
      keys: [{ key: 'space', label: 'LET\'S GO', primary: true }] });
    if (my !== run) return;
    levelStart(my);
  }
  // Toy first (Look & Feel v2): a closed toy loop with two lamps and a fan to poke, no goal, ~15 s.
  function toy() {
    G.toy = true; G.toyT = 0; G.toyTests = 0; G.toyEnding = false;
    G.P = build({ type: 'fix', shape: 'ring', path: ['wire', 'lamp:A', 'wire', 'fan:1', 'wire', 'lamp:B', 'wire'] });
    buildVisuals(G.P);
    G.phase = 'fix';
    hud.title(`${qTitle} · free play`);
    topEl.innerHTML = '<b>FREE PLAY</b> Hold SPACE. Let go. Again!';
    railFor();
    say(S.lean ? 'A toy loop! Hold the KEY pad. Watch the sparks run.' : 'A toy loop! Hold SPACE and watch the sparks run.', 'happy');
    S.rail.glow('space', true);
    leanRail(); leanAsk();
  }
  async function endToy() {
    const my = run;
    G.toyEnding = true; G.toy = false; G.toyDone = true; G.phase = 'cards';
    S.rail.glow('space', false);
    leanCard();
    await S.card({ kind: 'toyEnd', kicker: S.lean ? null : 'SPARK WORKS', title: 'Now fix the yard!', lines: S.lean ? ['Some loops have gaps. Fill them, then test your loop.']
      : ['Some loops have gaps. Fill them, then HOLD your key.', { text: 'BUILDER: ← → pick a slot, ↑ ↓ change its part. PLAYER: hold the KEY pad (SPACE).', small: true }],
      keys: [{ key: 'space', label: 'LET\'S GO', primary: true }] });
    if (my !== run) return;
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.level - 1];
    hud.level(G.level, levels.length);
    hud.title(`${qTitle} · ${lv.name}`);
    G.phase = 'cards';
    G.levelTraced = [];
    leanCard();
    // lean: no LEVEL n OF m kicker (the top bar's dots say it)
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.level} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || ''], keys: [{ key: 'space', label: 'PLAY', primary: true }] });
    if (my !== run) return;
    startPuzzle();
  }
  function startPuzzle() {
    const lv = levels[G.level - 1];
    hum.stop();
    G.P = build(lv.puzzles[G.pz]);
    const p = G.P, t = p.def.type;
    buildVisuals(p);
    gate.visible = G.level === levels.length && !isRemix; gateS.open = 0;
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.fails = 0;
    G.hintType = (C.hints && C.hints[t]) ? t : 'fix';
    hideHelp();
    G.phase = t === 'predict' || t === 'count' ? 'choose' : 'fix';
    showChoices(p);
    refreshPills();
    topEl.innerHTML = topText(p);
    S.hud.set('breaks', t === 'break' ? `${p.breaks.size}/${p.def.need || 2}` : null);
    railFor();
    p.truth = null; G.afterResolve = null;
    if (p.script >= 0) say(p.def.script[0].say, 'happy');
    // lean: the question goes on the instruction line; only the story around it is Ohm's to say
    else if (S.lean) say(storyOf(p.def.ask), 'happy');
    else say(p.def.ask || (t === 'fix' ? 'Fill every gap, then hold your key.' : ''), 'happy');
    twist(p);
    guideGlow();
    leanChoice(); leanRail(); leanAsk();
  }
  function topText(p) {
    const t = p.def.type;
    if (t === 'predict') return p.locked ? '<b>PREDICT</b> Now HOLD your key to find out.' : '<b>PREDICT</b> Will it light? Pick GAP or LOOP.';
    if (t === 'count') return p.locked ? '<b>COUNT</b> HOLD your key and watch.' : '<b>COUNT</b> Which counter counts the most?';
    if (t === 'break') return `<b>BREAK IT</b> Take out ONE wire. Find ${p.def.need || 2} places.`;
    if (G.remixPlaying) return '<b>FRIEND\'S YARD</b> Find the hidden gap.';
    return '<b>FIX</b> Fill the gaps. Then HOLD your key.';
  }
  function railFor() {
    const p = pz();
    const choose = G.phase === 'choose';
    const fixy = (G.phase === 'fix' || G.phase === 'maker') && p && p.slotOrder.length && !G.toy;
    S.rail.off('left', !(choose || fixy)); S.rail.off('right', !(choose || fixy));
    S.rail.off('up', !fixy); S.rail.off('down', !fixy);
    S.rail.off('click', !!G.toy);
  }
  function guideGlow() {
    for (const k of ['left', 'right', 'up', 'down', 'space', 'click']) S.rail.glow(k, false);
    const p = pz(); if (!p) return;
    if (G.toy) { S.rail.glow('space', true); return; }
    const w = scriptWait();
    if (w === 'space-held' || w === 'lit' || w === 'next') S.rail.glow('space', true);
    else if (w === 'slot-filled') S.rail.glow('up', true);
    else if (G.phase === 'choose') S.rail.glow('space', true);
  }

  // A little surprise at the start of each burst (v2: bursts with twists). Cosmetic only.
  function twist(p) {
    if (RM || G.remixPlaying) return;
    if (G.level === levels.length && G.pz === 0) return staticTangles(p);
    const n = (G.level * 7 + G.pz * 3) % 4;
    if (n === 0) { // DELIVERY: the parts drop in from the sky
      for (const vis of Object.values(Y.slotVis)) { vis.drop = 1.2; vis.prop.position.y = 3; }
      renderTray(true);
      shout('DELIVERY!', V3(0, 3, 4), { color: '#35dc8a', size: 44 }); sfx.play('whooshDown'); kit.after(380, () => { if (alive) { sfx.play('place'); shake(2); } });
    } else if (n === 1) staticPhotobomb();
    else if (n === 2) { // the lamps yawn
      for (const l of lamps) if (l.el) l.wake = 1;
      shout('YAWN…', lamps[0].el ? lamps[0].g.position.clone().add(V3(0, 3, 0)) : null, { color: '#ffe566', size: 40 });
      voice('yawn', 1, (E) => { E.T({ type: 'triangle', f: 330, f1: 190, pt: 0.6, a: 0.08, d: 0.55, g: 0.08, vib: { rate: 5, cents: 30, delay: 0.15 } }); E.N({ color: 'pink', a: 0.1, d: 0.45, g: 0.04, filt: { type: 'bp', f: 900, q: 0.8 } }); });
    } else { ohm.hop(1.1); shout('GO!', V3(OHMP[0], 5.4, OHMP[2]), { color: '#8ec640', size: 48 }); sfx.play('menuSelect'); G.blinkAll = 0.25; }
  }
  async function staticPhotobomb() {
    const p = stat.obj.position;
    stat.setMood('proud'); stat.hop(1.2, 380);
    sfx.play('staticGiggle');
    await kit.tween(p, { x: -7, z: 6.2 }, 700, 'inOut');
    dStaticSay('Hee hee! Nice yard.', 1600);   // lean: one voice, Ohm's line has the floor (the hop and giggle stay)
    stat.hop(1.0);
    await kit.after(500);
    await kit.tween(p, { x: STATIC_HOME[0], z: STATIC_HOME[2] }, 700, 'inOut');
    stat.setMood('happy');
  }
  async function staticTangles(p) {
    const my = run;
    staticSay('I tangled it! Hee hee.', 3000);
    stat.setMood('proud');
    shout('TANGLED!', V3(0, 3.4, 0), { color: '#39c8ff', size: 52 });
    const bad = p.els.filter((e) => (e.kind === 'slot' || e.kind === 'fixed') && !isBridge(partAt(e)));
    if (p.slots.x) bad.push(p.slots.x.el);
    const sp = stat.obj.position;
    for (const e of bad) {
      if (my !== run) return;
      const w = W(e.pos);
      await kit.tween(sp, { x: w.x + 0.9, z: w.z + 1.1 }, 380, 'inOut');
      stat.hop(1.0); S.burst(V3(w.x, 0.8, w.z), { count: 14, colors: ['#39c8ff', '#ffffff', '#ff5068'] }); sfx.play('staticZap', { gain: 0.7 });
      await kit.after(160);
    }
    if (my !== run) return;
    await kit.tween(sp, { x: STATIC_HOME[0], z: STATIC_HOME[2] }, 600, 'inOut');
    stat.setMood('happy');
  }

  async function solved() {
    const my = run, p = pz();
    if (p.solved) return;
    p.solved = true;
    const tf = !!(p.traced && p.tracedBeforeTest);
    if (tf) G.tracedFirst++;
    G.levelTraced.push(tf);
    G.streak = p.failed ? 0 : G.streak + 1;
    G.loops++;
    S.hud.set('loops', G.loops); S.hud.flash('loops');
    S.hud.set('traced', '★' + G.tracedFirst); if (tf) S.hud.flash('traced');
    S.hud.set('combo', G.streak >= 2 ? 'x' + G.streak : null); if (G.streak >= 2) S.hud.flash('combo');
    G.phase = 'cards';
    hideHelp();
    hud.caption('', 1);
    hitStop(70); shake(4);
    setMood('proud', 4); ohm.hop(1.2, 420);
    const gateLvl = G.level === levels.length && !isRemix;
    if (gateLvl) await openGate();
    else {
      shout(['LOOP!', 'LIT!', 'SPARK ON!', 'HOME!'][(G.loops + G.pz) % 4], V3(0, 3.5, 0), { color: '#ffe566', size: 66 });
      const lit = lamps.filter((l) => l.el && !l.dead);
      for (const l of lit) S.burst(l.g.position.clone().add(V3(0, 1.6, 0)), { count: Math.max(8, Math.floor(30 / Math.max(1, lit.length))), up: 8 });
      sLit(lit.length); kit.after(380, () => { if (alive) sfx.play('great'); });
    }
    await kit.after(1000);
    if (my !== run) return;
    if (isRemix) return remixSolved(my);
    const lv = levels[G.level - 1];
    if (S.lean) {
      // lean: no card after every yard. The yard stays in view, the sign keeps the guess and the truth, Ohm says the
      // after line in his balloon and the key bar asks for NEXT.
      G.phase = 'after';
      if (p.def.type === 'count' && p.truth == null) p.truth = 'loop';
      leanChoice(); leanRail(); leanAsk();
      say(p.def.after || '', 'proud');
      await afterWait();
      if (my !== run) return;
      S.voice.clear(); setSign(null);
      for (const c of counters) if (c.digit) c.digit.classList.remove('is-pick');
    } else {
      const L = [p.def.after || ''];
      if (p.def.type === 'predict' && p.guess) L.push({ text: `You said: ${p.guess.toUpperCase()}. It was: ${p.def.answer === 'loop' ? 'a LOOP' : 'a GAP'}.`, small: true });
      if (tf) L.push({ text: 'You traced it before testing. Like a real engineer!', small: true });
      const k = await S.card({ kind: 'after', kicker: `YARD ${G.pz + 1} OF ${lv.puzzles.length}`, title: kit.praise(), lines: L,
        keys: [{ key: 'space', label: 'NEXT', primary: true }] });
      if (my !== run) return;
      void k;
    }
    G.phase = 'cards';
    G.pz++;
    if (G.pz < lv.puzzles.length) return startPuzzle();
    ctx.progress(G.level / levels.length, `level ${G.level} done`);
    if (G.level < levels.length) {
      const n = G.levelTraced.filter(Boolean).length;
      const stars = 2 + (n * 2 >= G.levelTraced.length ? 1 : 0);
      leanCard();
      await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.level} DONE`, title: lv.name, stars: [stars, 3],
        lines: [lv.newIdea || '', S.lean ? { text: `Traced before testing: ${n} of ${G.levelTraced.length}.${stars < 3 ? ' Trace first for a star!' : ''}`, small: true }
          : { text: `Traced before testing: ${n} of ${G.levelTraced.length}.${stars < 3 ? ' Press CLICK to trace first!' : ''}`, small: true }],
        keys: [{ key: 'space', label: 'NEXT LEVEL', primary: true }] });
      if (my !== run) return;
      G.level++; G.pz = 0;
      return levelStart(my);
    }
    finish();
  }
  async function openGate() {
    gate.visible = true;
    hud.caption(caps.gate || 'clunk: the gate lamp comes on', 2200);
    sLit(4); sfx.play('unlock');
    await kit.tween(gateS, { open: 1 }, RM ? 10 : 900, 'out');
    shout('GATE OPEN!', V3(-6, 6, -7), { color: '#8ec640', size: 64 });
    S.burst(V3(-9.2, 4, -7), { count: 36, up: 10, speed: 9 });
    sfx.play('great'); shake(3);
  }
  async function finish() {
    const my = run;
    const stars = 1 + (G.tracedFirst >= 4 ? 1 : 0) + (G.breaksL5 >= 3 ? 1 : 0);
    G.phase = 'done';
    if (!G.completed) {
      G.completed = true;
      ctx.complete({ stars, data: { tracedFirst: G.tracedFirst, breaks: G.breaksL5, predictions: G.predictions } });
    }
    setMood('proud', 10);
    leanCard();
    await kit.cards.finish({ stars, title: 'The gate is open!', lines: ['You were part of every loop.', stars < 3 ? 'Stars: trace before you test, and find a third break.' : 'Every star! Trace, test, fix.'] });
    if (my !== run || !alive) return;
    G.level = 1; G.pz = 0; G.tracedFirst = 0; G.breaksL5 = 0; G.loops = 0; G.streak = 0;
    S.hud.set('loops', 0); S.hud.set('traced', '★0'); S.hud.set('combo', null);
    start();
  }

  // ── input ──
  function scriptWait() { const p = pz(); return p && p.script >= 0 && p.def.script[p.script] ? p.def.script[p.script].wait : null; }
  function scriptEvent(evt) {
    const p = pz();
    if (!p || p.script < 0 || scriptWait() !== evt) return;
    p.script++;
    const step = p.def.script[p.script];
    if (step) say(step.say, evt === 'space-held' ? 'surprised' : 'happy'); else p.script = -1;
    guideGlow();
    leanRail(); leanAsk();
  }
  const canAct = () => !S.cardOpen && !kit.cards.open && G.phase !== 'cards' && G.phase !== 'done' && G.phase !== 'after';
  /** Lean: SPACE (or CLICK) on the solved yard goes on (a short guard, like a card's, so the held key cannot skip it). */
  function afterNext() {
    if (G.phase !== 'after' || !G.afterResolve || S.cardOpen || kit.cards.open) return false;
    if (performance.now() - (G.afterAt || 0) < 450 / Math.max(1, kit.speed || 1)) return true;
    const r = G.afterResolve; G.afterResolve = null; sfx.play('menuSelect'); r();
    return true;
  }
  /** The guess clicks in (predict / count). */
  function lockChoice(p) {
    p.locked = true; sfx.play('latchOn');           // the prediction clicks in
    p.guess = p.def.type === 'predict' ? (p.choice ? 'loop' : 'gap') : null;
    if (p.def.type === 'predict') G.predictions.push({ id: `${G.level}.${G.pz + 1}`, guess: p.guess, truth: p.def.answer });
    say(S.lean ? 'Now hold the KEY pad to find out.' : 'Hold your key to find out.', 'surprised');
    G.phase = 'fix';
    updateChoices(); topEl.innerHTML = topText(p); railFor(); guideGlow();
    leanChoice(); leanRail(); leanAsk();
  }
  function moveSel(d) {
    const p = pz(); if (!p || !canAct()) return;
    G.idle = 0;
    if (G.phase === 'choose' && !p.locked && S.lean && p.def.type === 'predict') {
      // lean: ← is GAP and → is LOOP (spec §4): the key itself is the answer
      p.choice = d < 0 ? 0 : 1; sfx.play('menuMove', { i: p.choice * 2 + 1 });
      lockChoice(p); return;
    }
    if (G.phase === 'choose' && !p.locked) {
      const n = p.def.type === 'count' ? (p.def.choices || []).length : 2;
      p.choice = (p.choice + d + n) % n; sfx.play('menuMove', { i: p.choice * 2 + 1 });
      updateChoices(); return;
    }
    if ((G.phase !== 'fix' && G.phase !== 'maker') || !p.slotOrder.length || G.toy) { sfx.play('tick'); return; }
    p.sel = (p.sel + d + p.slotOrder.length) % p.slotOrder.length;
    sfx.play('menuMove', { i: p.sel });
    const vis = Y.slotVis[p.slotOrder[p.sel].id]; if (vis) vis.pop = 0.25;
    refreshPills();
  }
  function cyclePart(d) {
    const p = pz(); if (!p || !canAct()) return;
    G.idle = 0;
    if ((G.phase !== 'fix' && G.phase !== 'maker') || p.running || G.toy) { sfx.play('tick'); return; }
    const slot = p.slotOrder[p.sel]; if (!slot) return;
    if (p.trace) p.trace = null;          // changing a part stops Ohm's trace: the yard changed
    clearChips();
    if (p.confused > 0) { p.confused = 0; hideQ(); }
    let next;
    if (G.phase === 'maker') {
      const avail = remixCfg.partsAllowed.filter((x) => parts[x]);
      const cur = Math.max(0, avail.indexOf(slot.part));
      next = avail[(cur + d + avail.length) % avail.length];
    } else {
      const avail = cycleOptions(slotMap(p), slot.id, p.tray, parts);
      const cur = EMPTYISH.has(slot.part) ? 0 : avail.indexOf(slot.part);
      next = avail[(cur + d + avail.length) % avail.length];
      if (!EMPTYISH.has(slot.part)) p.tray.push(slot.part);
      if (!EMPTYISH.has(next)) p.tray.splice(p.tray.indexOf(next), 1);
    }
    if (next === 'empty' && slot.part === 'air' && G.phase !== 'maker') next = 'air';    // the air gap stays "not touching"
    slot.part = next; if (G.phase === 'fix') p.changed = true;     // the finish nudge: the yard changed since its last HOLD
    p.notice = null; delete p.revealed[slot.id];
    gapRing.visible = false;             // the old "gap here" ring is stale once a part changes (it read as a gap over a filled slot)
    const vis = Y.slotVis[slot.id];
    setProp(vis, next, true);
    S.burst(V3(vis.g.position.x, 0.6, vis.g.position.z), { count: 10, up: 4, speed: 3, size: 0.7, colors: ['#ffffff', '#ffd21a', '#ff6a13'] });
    // conductors snap in with a spark; a non-conductor just sets down (a tok); emptying the slot is a small pop out
    if (EMPTYISH.has(next)) sfx.play('pop', { size: 0.8 }); else if (isBridge(next)) sWireSnap(); else sfx.play('place');
    dCaption(caps.place || 'click: a part drops in', 1100);   // lean: the part visibly drops in (fewer pop-ups)
    renderTray(false);
    refreshPills();
    if (p.def.type === 'break') {
      const out = p.slotOrder.filter((s) => EMPTYISH.has(s.part)).length;
      if (out > 1) say('One gap is enough. Put one back.', 'puzzled');
    }
    if (isBridge(next) && slot.el.main) scriptEvent('slot-filled');
  }
  function pressSpace() {
    if (afterNext()) return;
    const p = pz(); if (!p || !canAct()) return;
    G.idle = 0;
    if (scriptWait() === 'next') { scriptEvent('next'); return; }
    if (G.phase === 'choose' && !p.locked) {
      // lean: a prediction is answered with ← GAP or → LOOP; SPACE only points at them
      if (S.lean && p.def.type === 'predict') { S.notYet('space', { right: ['left', 'right'], shout: false }); return; }
      lockChoice(p);
      return;
    }
    if ((G.phase !== 'fix' && G.phase !== 'maker') || p.silence > 0) return;
    if (p.trace) p.trace = null;          // testing stops the trace
    clearChips();
    G.tests++; p.changed = false;
    if (G.toy) G.toyTests++;
    if (!p.tested && p.traced) p.tracedBeforeTest = true;
    p.tested = true;
    // what was tested is now known: non-bridges get their dashed outline
    for (const s of Object.values(p.slots)) if (!isBridge(s.part)) p.revealed[s.id] = true;
    for (const e of p.els) if (e.kind === 'fixed' && !isBridge(e.arg)) p.revealed['f' + e.i] = true;
    hideQ();
    if (complete(p)) {
      p.running = true; p.held = 0; p.lastSec = 0; p.confused = 0; p.notice = null; hideQ();
      hud.caption(caps.hold || 'hum: the loop is closed', 0);
      say(G.toy ? 'Every spark runs at once! Now let go.' : lines.lit, 'proud');
      shake(2);                          // no hit-stop: the key is held
      sClose(); hum.start(0); sfx.play('spark', { gain: 0.35 });
      for (const l of lamps) if (l.el && !l.dead) S.burst(l.g.position.clone().add(V3(0, 1.5, 0)), { count: 10, up: 6, colors: ['#ffe566', '#ffffff', '#ffd21a'] });
      stat.setMood('worried'); stat.squash(0.3);
      if (!G.toy && Math.random() < 0.5) dStaticSay(['Aw. It works.', 'Hmph. Shiny.', 'No fair!'][G.tests % 3], 1500);   // lean: one voice, Ohm's line
    } else {
      // Real silence for 600 ms: nothing moves anywhere. Then the confused huddle and the trace.
      p.silence = 0.6; p.failed = true; G.fails++;
      hud.caption(caps.nothing || 'silence: nothing moves', 2000);
    }
    refreshPills();
  }
  function releaseSpace() {
    const p = pz(); if (!p) return;
    if (scriptWait() === 'space-held' && p.tested) scriptEvent('space-held');
    if (hum.on) { hum.stop(); sfx.play('release'); }   // let go: the current stops at once
    if (p.running && p.solved) p.running = false;      // a solved yard stops too when you let go (the dot rule)
    if (p.running && !p.solved) {
      p.running = false;
      setMood('happy');
      stat.setMood('happy');
      if (G.toy) say('They all stopped at once. You let go, so the loop opened!', 'surprised');
      else if (p.held * 1000 < p.holdMs && !p.letGoSaid) { p.letGoSaid = true; say(lines.letGo, 'surprised'); }
      hud.caption('', 1);
    }
  }
  const breaksDone = (p) => p.def.type === 'break' && p.breaks.size >= (p.def.need || 2);
  function startTrace(auto) {
    if (!auto && afterNext()) return;
    const p = pz(); if (!p || p.running || p.trace || !canAct() && !auto || G.toy) return;
    if (G.phase === 'maker') return makerReady();
    G.idle = 0;
    if (p.def.type === 'break' && p.breaks.size >= (p.def.need || 2) && !auto) { G.breaksL5 = Math.max(G.breaksL5, p.breaks.size); return solved(); }
    p.traced = true;
    p.trace = { s: 0, words: ['Key.'], next: 0, stop: firstGapEl(p) };
    if (!auto) hideQ();
    wordChip('Key.', V3(BOARD.keyX, 1.2, wz(K[1])));
    sfx.play('step', { surface: 'trace' });
    dCaption(caps.trace || 'tap, tap, tap: Ohm traces the path', 2500);   // lean: the finger and the words on the parts show it
    if (S.lean) S.voice.hide('ohm'); else say('Key.', 'happy');            // lean: each word sits on its part, not in a balloon
  }
  const chips = new Set();
  function wordChip(text, pos, cls = '') {
    const pn = S.pin(text, pos, { cls: 's25-pill sy-word ' + cls, anchor: 'bottom' });
    chips.add(pn);
    kit.after(cls ? 4200 : 2600, () => { pn.remove(); chips.delete(pn); });
  }
  function clearChips() { for (const pn of chips) pn.remove(); chips.clear(); }
  const offs = [
    keys.on(['left', 'a'], () => moveSel(-1)), keys.on(['right', 'd'], () => moveSel(1)),
    keys.on(['up', 'w'], () => cyclePart(1)), keys.on(['down', 's'], () => cyclePart(-1)),
    keys.on('space', pressSpace), keys.onUp('space', releaseSpace),
    keys.on('click', () => startTrace(false)),
    keys.on('f', onHint),
    keys.on('space', () => { keyPadPress = 1; }),
    // finish nudge (never says whether it is right): a changed yard waits for HOLD; enough breaks wait for DONE
    S.rail.nudge('space', () => { const p = pz(); return G.phase === 'fix' && !G.toy && !!p && !!p.changed && !p.running && !(p.script >= 0) && !breaksDone(p); }),
    // (DONE waits out Ohm's trace: CLICK is turned back while it walks)
    S.rail.nudge('click', () => { const p = pz(); return G.phase === 'fix' && !G.toy && !!p && !p.running && !p.trace && breaksDone(p); }),
  ];
  let keyPadPress = 0;

  // ── simulation (game time) ──
  function step(dt) {
    const p = pz(); if (!p) return;
    if (G.toy) { G.toyT += dt / (kit.settings.timeScale || 1); if ((G.toyT > 15 || G.toyTests >= 3) && !p.running && !G.toyEnding && canAct()) { endToy(); return; } }
    if (p.confused > 0) { p.confused -= dt; if (p.confused <= 0) hideQ(); }
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) ohm.setMood('happy'); }
    if (p.silence > 0) {
      p.silence -= dt;
      if (p.silence <= 0) {
        confusedHuddle(p);
        say(lines.gap, 'puzzled');
        if (p.def.type === 'break') logBreak(p);
        else if (p.def.type === 'predict') return truth(p, 'gap');
        else startTrace(true);
      }
    }
    if (p.running) {
      if (!keys.isDown('space')) { releaseSpace(); return; }
      p.offset = (p.offset + DOT_SPEED * dt) % DOT_GAP;
      p.held += dt;
      p.counts += (dt * DOT_SPEED) / DOT_GAP;
      const sec = Math.floor(p.held);
      if (sec !== p.lastSec && !G.toy) { p.lastSec = sec; if (sec >= 1 && sec * 1000 <= p.holdMs) { shout(NUM[sec - 1] + '!', V3(BOARD.x, 2.6, BOARD.z - 2), { color: '#8ec640', size: 40 }); sfx.play('count', { i: sec + 1 }); } }
      // the current hum climbs while the loop stays closed: low do → sol over the hold (free play: over 2 s)
      if (!hum.on) hum.start(0);          // (back from a pause with the key still down)
      hum.set(Math.min(1, (p.held * 1000) / (G.toy ? 2000 : Math.max(500, p.holdMs))));
      if (p.held * 1000 >= p.holdMs && !p.solved && !G.toy) {
        if (p.script >= 0) scriptEvent('lit');
        if (p.def.type === 'predict') return truth(p, 'loop');
        if (p.def.type === 'count') { say(p.choice === p.def.answer ? lines.predictRight : 'Look! They all count the same.', 'proud'); return solved(); }
        if (p.def.type === 'break') return;          // lit is not the goal here
        if (p.script < 0) solved();
      }
    }
    if (p.trace) {
      const t = p.trace;
      t.s += TRACE_SPEED * dt;
      while (t.next < p.els.length && p.els[t.next].s <= t.s) {
        const e = p.els[t.next];
        const word = e.kind === 'wire' ? 'Wire.' : e.kind === 'lamp' ? 'Lamp.' : e.kind === 'counter' ? 'Counter.' : e.kind === 'fan' ? 'Fan.' : `${cap(partOf(partAt(e)).label)}.`;
        t.words.push(word);
        if (t.words.length > 7) t.words.shift();
        sTraceTap(t.next);
        if (e === t.stop) {
          if (!S.lean) wordChip('Gap here!', W(e.pos, 1.4), 'is-gap');   // lean: the finger stops, the gap gets its ring and the part its name
          t.words.push('Gap here.');
          const pt = partAt(e);
          const deadEnd = p.branches.some((b) => b.els.some((x) => x.slot && isBridge(x.slot.part)));
          const why = deadEnd ? lines.deadEnd : !EMPTYISH.has(pt) ? fill(lines.notBridge, { part: partOf(pt).label }) : '';
          if (S.lean) { if (why) say(why, 'puzzled'); else setMood('puzzled'); }   // lean: "Gap here!" already sits on the gap
          else say(t.words.slice(-2).join(' ') + ' ' + why, 'puzzled');
          p.notice = e; p.revealed[e.slot ? e.slot.id : 'f' + e.i] = true;
          if (deadEnd) { const b = p.branches.find((bb) => bb.els.some((x) => x.slot && isBridge(x.slot.part))); if (b) shout('DEAD END', W(b.end, 2.4), { color: '#ff5068', size: 34 }); }
          sfx.play('bump');                // the finger stops at the gap: a dull, neutral tok (not "wrong")
          p.trace = null; refreshPills(); return;
        }
        wordChip(word, W(e.pos, 1.3));
        t.next++;
      }
      if (!S.lean) say(t.words.join(' '));
      if (t.s >= p.L) { t.words.push('EARTH. Home.'); wordChip('EARTH. Home!', V3(BOARD.earthX, 1.2, wz(E[1])), 'is-home'); say(S.lean ? 'The path comes all the way back!' : '…EARTH. Home! The path comes all the way back.', 'proud'); sfx.play('ringNear'); p.trace = null; }
    }
  }
  function logBreak(p) {
    const out = p.slotOrder.filter((s) => EMPTYISH.has(s.part));
    if (out.length !== 1) return;
    const fresh = !p.breaks.has(out[0].id);
    p.breaks.add(out[0].id);
    S.hud.set('breaks', `${p.breaks.size}/${p.def.need || 2}`); S.hud.flash('breaks');
    const vis = Y.slotVis[out[0].id];
    if (fresh && vis) { vis.breakPin = addPin(S.lean ? '✓' : `BREAK ${p.breaks.size} ✓`, () => V3(vis.g.position.x, 1.6, vis.g.position.z), { cls: 's25-pill sy-break', anchor: 'bottom' }); shout('BOTH DARK!', V3(0, 3, 0), { color: '#ff5068', size: 44 }); }
    say(`Break ${p.breaks.size}: both lamps went dark.`, 'surprised');
    if (p.breaks.size >= (p.def.bonus || 3)) { G.breaksL5 = p.breaks.size; solved(); return; }
    else if (p.breaks.size >= (p.def.need || 2)) { say(S.lean ? 'Bonus star: find one more place!' : `Break ${p.breaks.size}! Bonus star: one more place. Or CLICK to go on.`, 'proud'); S.rail.glow('click', true); }
    leanRail(); leanAsk();
  }
  function truth(p, result) {
    const guess = p.choice ? 'loop' : 'gap';
    p.truth = result; leanChoice();
    say(guess === result ? lines.predictRight : lines.predictSurprise, guess === result ? 'proud' : 'surprised');
    if (result === 'gap') startTrace(true);
    kit.after(result === 'gap' ? 1400 : 0, () => solved());
  }
  // The gap reaction: everybody freezes where they are. The critters at a gap's edges peer over it, the next
  // ones stand on tiptoe to look; "?" pops over the edge critters. Nobody travels (the dot rule).
  function confusedHuddle(p) {
    p.confused = 2.8;
    hideQ();
    const g = firstGapEl(p);
    const sPos = g ? g.s : null;
    if (g) {
      for (const side of [-1, 1]) for (const k of [22, 62]) {
        const pt = p.at(Math.max(0, Math.min(p.L, sPos + side * (GAP_HALF + k))));
        if (!S.lean) Y.qPins.push(S.pin(k > 30 ? '?' : '?!', () => V3(wx(pt[0]), k > 30 ? 1.9 : 1.4, wz(pt[1])), { cls: 'sy-q', anchor: 'bottom' }));
      }
      gapRing.visible = true; gapRing.position.copy(W(g.pos, 0.14)); gapRing.scale.setScalar(1.15);
      shout(['OPEN CIRCUIT!', 'HUH?', 'STUCK!'][G.tests % 3], W(g.pos, 2.4), { color: '#ff5068', size: 44 });
    }
    sFizzle();                           // the open loop: a gentle fizzle (no shake: docs §4)
    stat.setMood('proud'); stat.hop(0.9);
    if (!G.toy) dStaticSay(['Hee hee! Nothing moved!', 'A gap! My favorite.', 'Stuck! Hee hee.'][G.tests % 3], 1800);   // lean: one voice, Ohm's line
    if (G.fails >= 2 && G.rung === 0 && !p.def.guided) { G.rung = 1; G.rungAt = kit.time; staticPoint(); }
  }
  function hideQ() { if (Y) { for (const q of Y.qPins) q.remove(); Y.qPins = []; } if (pz() && !pz().notice) gapRing.visible = false; }

  // ── hints (F): Static's four rungs, five seconds apart ──
  function hintTarget() {
    const p = pz(); if (!p) return null;
    if (p.def.type === 'break') { const s = p.slotOrder.find((x) => !p.breaks.has(x.id)); return s ? s.el : null; }
    const g = firstGapEl(p);
    if (g) return g;
    return null;
  }
  let arrowPin = null;
  async function staticPoint() {
    const e = hintTarget();
    const w = e ? W(e.pos) : V3(BOARD.keyX, 0, wz(K[1]));
    const sp = stat.obj.position;
    G.pointing = (G.pointing || 0) + 1;
    const my = G.pointing;
    stat.setMood('surprised');
    sfx.play('hint');
    await kit.tween(sp, { x: w.x + 1.1, z: w.z + 1.2 }, 480, 'inOut');
    stat.hop(0.9);
    if (arrowPin) arrowPin.remove();
    arrowPin = S.pin('↓', V3(w.x, 2.2, w.z), { cls: 'sy-arrow is-static', anchor: 'bottom' });
    if (e && e.slot) { const i = pz().slotOrder.indexOf(e.slot); if (i >= 0) { pz().sel = i; refreshPills(); } }
    const fixing = e && e.slot && G.phase === 'fix' && !isBridge(e.slot.part);
    staticSay(fixing ? (S.lean ? 'Look here! Swap a part into this gap.' : 'Look here! ↑ NEXT PART fills it.') : 'Look here!', fixing ? 3200 : 2000);
    await kit.after(2800);
    if (my !== G.pointing) return;
    if (arrowPin) { arrowPin.remove(); arrowPin = null; }
    await kit.tween(sp, { x: STATIC_HOME[0], z: STATIC_HOME[2] }, 520, 'inOut');
    stat.setMood('happy');
  }
  function onHint() {
    const p = pz();
    if (G.toy) { say(S.lean ? 'Hold the KEY pad. Then let go. Watch the sparks!' : 'Hold SPACE. Then let go. Watch the sparks!', 'happy'); return; }
    if (!p || !canAct() || G.phase === 'maker') return;
    if (G.rung > 0 && kit.time - G.rungAt < 5) { stat.squash(0.3); staticSay('Wait for it…', 1200); return; }
    const lad = (C.hints && (C.hints[G.hintType] || C.hints.fix)) || [];
    if (G.rung >= 4) { staticSay(lad[3] || 'You can do it!', 3500); return; }
    G.rung++; G.rungAt = kit.time;
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(lad[1] || 'Put your finger on KEY. Follow the path.', 6000);
    else if (G.rung === 3) showInset(lad[2] || 'Watch Ohm fix a different yard.');
    else { staticSay(lad[3] || 'I did one step. You do the next.', 6000); staticStep(); }
  }
  async function staticStep() {
    const p = pz(), my = run;
    await kit.after(600);
    if (my !== run || pz() !== p) return;
    if (G.phase === 'choose' || p.def.type === 'predict' || p.def.type === 'count') return startTrace(true);
    if (p.def.type === 'break') {
      const s = p.slotOrder.find((x) => !p.breaks.has(x.id) && !EMPTYISH.has(x.part)); if (!s) return;
      p.sel = p.slotOrder.indexOf(s); while (!EMPTYISH.has(s.part)) cyclePart(-1);
      return;
    }
    const gap = p.slotOrder.find((s) => s.el.main && !isBridge(s.part));
    if (!gap) return;
    if (!p.tray.some(isBridge)) {
      const parked = p.slotOrder.find((s) => !s.el.main && isBridge(s.part));
      if (parked) { p.sel = p.slotOrder.indexOf(parked); for (let k = 0; k < 12 && !EMPTYISH.has(parked.part); k++) cyclePart(-1); }
    }
    p.sel = p.slotOrder.indexOf(gap);
    for (let k = 0; k < 12 && !isBridge(gap.part); k++) cyclePart(1);
    S.burst(W(gap.el.pos, 1), { count: 18, colors: ['#39c8ff', '#ffffff'] });
  }
  function showInset(text) {
    hideHelp();
    const box = document.createElement('div'); box.className = 'sy-inset';
    const anim = RM ? '' : '<animateMotion dur="2.4s" repeatCount="indefinite" keyPoints="0;0.62;0.62" keyTimes="0;0.7;1" calcMode="linear"><mpath href="#sy-ip"/></animateMotion>';
    box.innerHTML = `${S.lean ? '' : '<div class="sy-inset__k">OHM SHOWS YOU</div>'}<div class="sy-inset__t"></div>
      <svg viewBox="0 0 300 130" aria-hidden="true"><path id="sy-ip" d="M30 100V20H270V100H30" fill="none" stroke="none"/>
      <path d="M30 100V20H200M236 20H270V100H30" fill="none" stroke="#1f1a2e" stroke-width="12" stroke-linecap="round"/>
      <path d="M30 100V20H200M236 20H270V100H30" fill="none" stroke="#ff6a13" stroke-width="6" stroke-linecap="round"/>
      <rect x="10" y="88" width="40" height="32" rx="8" fill="#e8112d" stroke="#1f1a2e" stroke-width="3"/>
      <circle cx="150" cy="20" r="14" fill="#d8f6ff" stroke="#1f1a2e" stroke-width="3"/>
      <text x="218" y="48" text-anchor="middle" font-family="Bungee,Arial Black" font-size="16" fill="#ff5068">GAP</text>
      <circle r="9" fill="#35dc8a" stroke="#1f1a2e" stroke-width="3" cx="${RM ? 200 : 0}" cy="${RM ? 20 : 0}">${anim}</circle></svg>`;
    box.querySelector('.sy-inset__t').textContent = text;
    S.view.appendChild(box);
    G.inset = box;
    // lean: the worked example is the one box that holds the floor (one fixed slot, top left); balloons wait for it
    if (S.lean) S.voice.say('inset', { hold: true, on: () => { box.style.display = ''; }, off: () => { box.style.display = 'none'; } });
    const mine2 = box;
    kit.after(9000, () => { if (G.inset === mine2) hideHelp(); });
  }
  function hideHelp() { if (G.inset) { G.inset.remove(); G.inset = null; if (S.lean) S.voice.hide('inset'); } if (arrowPin) { arrowPin.remove(); arrowPin = null; } }

  // ── remix: Yard Maker (spec §8) ──
  async function remixStart(my) {
    hud.title(`${qTitle} · Yard Maker`);
    G.P = null; clearVisuals();
    const saved = ctx.store.get(remixCfg.saveKey, []) || [];
    G.phase = 'cards';
    topEl.innerHTML = '<b>YARD MAKER</b> Hide ONE gap for a friend.';
    leanCard();
    const k = await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: 'Yard Maker', lines: [remixCfg.ask || 'Make a yard for a friend. Hide exactly ONE gap.', S.lean ? null : { text: '← → pick a slot, ↑ ↓ change its part. CLICK when it is ready.', small: true },
      saved.length ? { text: `Saved yards: ${saved.length}.`, small: true } : null],
    keys: [{ key: 'space', label: 'MAKE ONE', primary: true }].concat(saved.length ? [{ key: 'down', label: 'PLAY NEWEST' }] : []) });
    if (my !== run) return;
    if (k === 'down' && saved.length) return playYard(my, saved[0]);
    G.shapeI = G.shapeI || 0;
    maker(my);
  }
  function makerDef(shape) {
    return { type: 'fix', shape, path: ['slot:a', 'slot:b', 'lamp:A', 'slot:c', 'slot:d', 'slot:e'],
      slots: { a: { start: 'wire' }, b: { start: 'wire' }, c: { start: 'wire' }, d: { start: 'wire' }, e: { start: 'wire' } }, tray: [] };
  }
  function maker() {
    const shapes = (remixCfg.shapes || ['ring']).filter((s) => SHAPES[s]);
    const shape = shapes[(G.shapeI || 0) % shapes.length];
    G.P = build(makerDef(shape));
    G.phase = 'maker'; G.remixPlaying = false;
    buildVisuals(G.P);
    topEl.innerHTML = `<b>YARD MAKER</b> Hide ONE gap. CLICK when ready.`;
    railFor(); guideGlow();
    say(S.lean ? 'Swap one wire for something sneaky.' : 'Pick a slot. Swap in a sneaky part. Then CLICK.', 'happy');
    leanRail(); leanAsk();
    hud.level(0, 0);
  }
  function makerReady() {
    const p = pz();
    const yard = { shape: p.def.shape, path: p.def.path, slots: Object.fromEntries(Object.values(p.slots).map((s) => [s.id, { start: s.part }])) };
    const gaps = checkYard({ ...yard, tray: ['wire'] }).gaps;
    if (gaps !== 1) { say(gaps ? `I found ${gaps} gaps. Hide exactly ONE.` : 'No gaps yet. Swap ONE wire for something sneaky.', 'puzzled'); sfx.miss(); return; }
    const r = kit.rng(String(Date.now()));
    const decoys = r.shuffle(remixCfg.partsAllowed.filter((x) => parts[x] && !isBridge(x) && !EMPTYISH.has(x))).slice(0, 2);
    yard.tray = ['wire', ...decoys];
    const saved = (ctx.store.get(remixCfg.saveKey, []) || []).slice(0, (remixCfg.maxSaved || 5) - 1);
    saved.unshift(yard);
    ctx.store.set(remixCfg.saveKey, saved);
    sfx.play('great'); S.burst(V3(0, 2, 0), { count: 30, up: 8 }); shout('SAVED!', V3(0, 3, 0), { color: '#8ec640', size: 56 });
    const my = run;
    G.phase = 'cards';
    leanCard();
    S.card({ kind: 'yardSaved', kicker: S.lean ? null : 'YARD SAVED', title: 'A sneaky yard!', lines: ['A friend gets a wire and two decoys.', { text: 'They hold their key to test it.', small: true }],
      keys: [{ key: 'space', label: 'PLAY IT', primary: true }, { key: 'down', label: 'MAKE ANOTHER' }] }).then((k) => {
      if (my !== run) return;
      if (k === 'down') { G.shapeI = (G.shapeI || 0) + 1; return maker(); }
      playYard(my, yard);
    });
  }
  function playYard(my, yard) {
    const def = { type: 'fix', shape: yard.shape, path: yard.path, slots: yard.slots, tray: yard.tray, after: 'You found the hidden gap!' };
    G.remixPlaying = true;
    G.P = build(def);
    buildVisuals(G.P);
    G.phase = 'fix';
    topEl.innerHTML = topText(G.P);
    railFor(); guideGlow();
    say('Somebody hid a gap. Trace it, fix it, then hold your key.', 'happy');
    leanRail(); leanAsk();
  }
  function remixSolved() {
    if (!G.completed) { G.completed = true; ctx.progress(1, 'yard fixed'); ctx.complete({ stars: 3, score: 1, data: { remix: true } }); }
    G.remixPlaying = false;
    G.shapeI = (G.shapeI || 0) + 1;
    maker();
  }

  // ── per-frame visuals ──
  // (the home-made drum loop is gone: the kit's focus bed plays under the game, game0 … game4 by level)
  let eyeN = 0;
  function eye(x, y, z, s, closed, lx = 0, ly = 0, cross = 0) {
    whites.set(eyeN, x, y, z, s, closed ? s * 0.15 : s, s * 0.5);
    pupils.set(eyeN, x + (lx + cross) * s * 0.35, y + ly * s * 0.35, z + 0.07 * s, s, closed ? 0.05 : s, s * 0.6);
    eyeN++;
  }
  const _ld = [0, 0];
  S.onFrame((dt, t) => {
    step(dt);
    const p = pz();
    eyeN = 0;
    // wires
    let wn = 0, jn = 0;
    const live = p && p.running;
    const coreCol = live ? '#ffe566' : '#ff6a13';
    if (p && Y) {
      for (const sg of Y.segs) {
        const [ax, ay, bx, by] = sg.w;
        const x0 = wx(ax), z0 = wz(ay), x1 = wx(bx), z1 = wz(by);
        const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0);
        wireOut.set(wn, (x0 + x1) / 2, 0.13, (z0 + z1) / 2, len, 1, 1, ry);
        wireCore.set(wn, (x0 + x1) / 2, 0.15, (z0 + z1) / 2, len, 1, 1, ry, sg.main ? coreCol : '#ff6a13');
        wn++;
      }
      for (const ld of Y.leads) {
        const [x0, z0] = ld.a, [x1, z1] = ld.b;
        const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0);
        wireOut.set(wn, (x0 + x1) / 2, 0.55 + ld.y, (z0 + z1) / 2, len, 1, 1, ry);
        wireCore.set(wn, (x0 + x1) / 2, 0.57 + ld.y, (z0 + z1) / 2, len, 1, 1, ry, coreCol);
        wn++;
      }
      for (const j of Y.joints) { jointOut.set(jn, wx(j.pt[0]), 0.13, wz(j.pt[1])); jointCore.set(jn, wx(j.pt[0]), 0.15, wz(j.pt[1]), 1, 1, 1, 0, j.main ? coreCol : '#ff6a13'); jn++; }
    }
    wireOut.count(wn); wireCore.count(wn); jointOut.count(jn); jointCore.count(jn);
    wireOut.commit(); wireCore.commit(); jointOut.commit(); jointCore.commit();

    // spark critters
    let cn = 0;
    G.blinkAll = Math.max(0, (G.blinkAll || 0) - dt);
    if (p && Y) {
      const dir = p.def.swapLeads ? -1 : 1;
      const travel = live && !RM;
      const off = travel ? p.offset * dir : 0;
      const huh = p.confused > 0;
      const g = huh ? firstGapEl(p) : null;
      const pulse = live && RM ? Math.max(0, Math.sin(t * Math.PI * 2)) * 0.18 : 0;
      for (let i = 0; i < p.dots.length && cn < MAXC; i++) {
        const s = (p.dots[i] + off + p.L * 2) % p.L;
        if (p.gapS.some((gs) => Math.abs(gs - s) < GAP_HALF + 6)) continue;
        if (p.solidS.some((ss) => Math.abs(ss - s) < 20)) continue;
        const [sx, sy] = p.at(s);
        const [qx, qy] = p.at(Math.max(0, Math.min(p.L, s + 6 * dir)));
        let x = wx(sx), z = wz(sy), y = CRIT_Y, sc = 1, rz = 0, rx = 0;
        let lx = 0, ly = 0, cross = 0, closed = !live && !huh;
        const blink = ((t * 0.7 + i * 0.37) % 4) < 0.12 || G.blinkAll > 0;
        if (live) {
          const ddx = wx(qx) - x, ddz = wz(qy) - z, dl = Math.hypot(ddx, ddz) || 1;
          lx = ddx / dl; ly = -ddz / dl;
          if (travel) y += Math.abs(Math.sin(t * 14 + i)) * 0.18;
          sc = 1.08 + pulse;
          closed = blink;
        } else if (huh) {
          // edge critters lean over the gap; the next ones stand on tiptoe; everyone looks around (no travel)
          const d = g ? s - g.s : 999;
          const ad = Math.abs(d) - GAP_HALF;
          if (g && ad < 50) {
                        const [tx, ty] = p.at(g.s);
            const ddx = wx(tx) - x, ddz = wz(ty) - z, dl = Math.hypot(ddx, ddz) || 1;
            lx = ddx / dl; ly = -ddz / dl - 0.4;
            if (!RM) {
              if (ad < 30) { x += ddx / dl * 0.16; z += ddz / dl * 0.16; rz = -(ddx / dl) * 0.5; rx = (ddz / dl) * 0.5; y += 0.04 + Math.sin(t * 22 + i) * 0.03; sc = 1.12; }   // peering over the edge
              else { y += 0.32 + Math.abs(Math.sin(t * 8 + i)) * 0.12; sc = 1.06; }                                                                       // tiptoe to see
            }
          } else {
            cross = Math.sin(t * 5 + i) > 0 ? 0.5 : -0.5;
            lx = Math.cos(t * 3 + i * 1.3) * 0.6; ly = 0.3;
            if (!RM) rz = Math.sin(t * 16 + i) * 0.12;
          }
        } else if (!RM) { y += Math.sin(t * 2 + i * 1.7) * 0.02; }
        const col = live ? '#ffe566' : huh ? '#ffd21a' : '#ffe566';
        critBody.set(cn, x, y, z, sc, sc * (live && travel ? 0.92 : 1), sc, 0, col, rx, rz);
        critTuft.set(cn, x + rz * -0.3, y + 0.34 * sc, z - 0.02, sc, sc, sc, i, null, 0.25 + rx, -0.25 + rz);
        eye(x - 0.12 * sc, y + 0.1 * sc, z + 0.29 * sc, sc, closed && !huh, lx, ly, cross);
        eye(x + 0.12 * sc, y + 0.1 * sc, z + 0.29 * sc, sc, closed && !huh, lx, ly, -cross);
        cn++;
      }
      // dead-end critters: they never move (no loop there); bored, watching the main loop
      for (const b of p.branches) {
        for (let d = 30; d < b.len - 20 && cn < MAXC; d += DOT_GAP) {
          if (b.els.some((e) => (e.kind === 'slot' || e.kind === 'fixed' || e.kind === 'lamp') && Math.abs(e.bs - d) < GAP_HALF + 8)) continue;
          const x = wx(b.base[0] + b.dir[0] * d), z = wz(b.base[1] + b.dir[1] * d), y = CRIT_Y;
          critBody.set(cn, x, y, z, 0.95, 0.95, 0.95, 0, '#ffe566');
          critTuft.set(cn, x, y + 0.29, z, 0.95, 0.95, 0.95, 0, null, 0.25, -0.25);
          eye(x - 0.1, y + 0.07, z + 0.23, 0.95, !live, -b.dir[0], b.dir[1]); eye(x + 0.1, y + 0.07, z + 0.23, 0.95, !live, -b.dir[0], b.dir[1]);
          cn++;
        }
      }
    }
    critBody.count(cn); critTuft.count(cn); critBody.commit(); critTuft.commit();

    // lamps: wake together, glow fades in over 300 ms, dance while lit; snore (Zz) while dark
    let rn = 0;
    for (const l of lamps) {
      if (!l.el) continue;
      const lit = live && !l.dead;
      l.glow += ((lit ? 1 : 0) - l.glow) * Math.min(1, dt / 0.12);
      l.wake = Math.max(0, l.wake - dt * 0.8);
      const gl = l.glow;
      l.glassMat.color.set(gl > 0.5 ? '#fff3b8' : '#9be7ff');
      l.glassMat.emissive.setRGB(gl * 0.75, gl * 0.62, gl * 0.18);
      l.haloMat.opacity = gl * 0.9;
      const hs = 0.01 + gl * 4.2; l.halo.scale.set(hs, hs, 1);
      const dance = lit && !RM;
      l.body.position.y = 0.8 + (dance ? Math.abs(Math.sin(t * 9)) * 0.25 : 0) + (l.wake > 0 && !RM ? Math.sin(l.wake * Math.PI) * 0.3 : 0);
      l.body.rotation.z = dance ? Math.sin(t * 9) * 0.14 : (l.dead ? 0.1 : 0);
      l.body.scale.set(1 + (l.wake > 0 ? Math.sin(l.wake * Math.PI) * 0.12 : 0), 1 - (l.wake > 0 ? Math.sin(l.wake * Math.PI) * -0.18 : 0), 1);
      l.mouth.scale.set(lit ? 1.9 : 1, lit ? 0.7 : (l.wake > 0 ? 2 : 0.9 + Math.sin(t * 1.6) * 0.25), 0.5);
      const gp = l.glass.getWorldPosition(_tmpV), sc = l.g.scale.x;
      const sleepy = !lit;
      eye(gp.x - 0.24 * sc, gp.y + 0.14 * sc, gp.z + 0.6 * sc, 1.25 * sc, sleepy && l.wake <= 0.1);
      eye(gp.x + 0.24 * sc, gp.y + 0.14 * sc, gp.z + 0.6 * sc, 1.25 * sc, sleepy && l.wake <= 0.1);
      if (l.zpin) l.zpin.show(!lit && gl < 0.1);
      if (l.pin) l.pin.inner.classList.toggle('is-on', lit);
      if (gl > 0.4 && rn < 40) {
        for (let k = 0; k < 8; k++) {
          const a = k * Math.PI / 4 + (RM ? 0 : t * 1.2);
          rays.set(rn++, gp.x + Math.cos(a) * 1.15 * sc, gp.y + Math.sin(a) * 1.15 * sc, gp.z, sc * gl, sc * gl * (1 + 0.2 * Math.sin(t * 6 + k)), sc * gl, 0, null, 0, a - Math.PI / 2);
        }
      }
    }
    rays.count(rn); rays.commit();
    // counters: every counter shows the same number (the same current all the way round)
    for (const c of counters) if (c.el && p) { const v = String(Math.floor(p.counts)); if (c.digit.textContent !== v) c.digit.textContent = v; }
    // fan (toy loop): spins only while the loop runs
    if (fan.visible) { G.fanV = (G.fanV || 0) + ((live ? 9 : 0) - (G.fanV || 0)) * Math.min(1, dt * 3); fanHead.rotation.z -= G.fanV * dt * (RM ? 0.3 : 1); }
    // the board: eyes look along the loop; the KEY pad dips while held; the finger presses it
    const held = keys.isDown('space') && (canAct() || !!(p && p.running));
    keyPadPress = Math.max(0, keyPadPress - dt * 5);
    keyPad.position.y = 0.7 - (held ? 0.08 : 0) - Math.sin(keyPadPress * Math.PI) * 0.05;
    keyPadMat.color.set(live ? '#ffe566' : held ? '#ffd6d0' : '#ffffff');
    keyPadMat.emissive.setRGB(live ? 0.4 : 0, live ? 0.32 : 0, 0);
    const hy = held ? 0.62 : 1.5 + (RM ? 0 : Math.sin(t * 2.4) * 0.12);
    hand.setBase(hand.obj.position.y + (hy - hand.obj.position.y) * Math.min(1, dt * 18));
    eye(BOARD.x - 0.95, 0.78, BOARD.z + 0.05, 3.0, ((t * 0.5) % 5) < 0.1, live ? 1 : 0.4, 0.7);
    eye(BOARD.x - 0.05, 0.78, BOARD.z + 0.05, 3.0, ((t * 0.5) % 5) < 0.1, live ? 1 : 0.4, 0.7);
    whites.count(eyeN); pupils.count(eyeN); whites.commit(); pupils.commit();
    // hold meter (lean: on the KEY pad's own label)
    const meter = !!p && !G.toy && (G.phase === 'fix' || G.phase === 'maker');
    if (S.lean) {
      const k = meter && live ? Math.min(1, (p.held * 1000) / p.holdMs) : 0, wd = Math.round(k * 100) + '%';
      if (keyBar.style.width !== wd) keyBar.style.width = wd;
      // doc 12: KEY and EARTH are named while the board is new (level 1); after that the pad's label is only its
      // hold meter, and only while the loop runs
      const named = G.level === 1 && !isRemix, keyOn = named || (meter && !!live);
      if (G.boardTags !== named + '|' + keyOn) {
        G.boardTags = named + '|' + keyOn;
        keyPill.show(keyOn); earthPill.show(named); keyWord.hidden = !named;
      }
      keyEl.classList.toggle('is-meter', meter && (named || !!live)); keyEl.classList.toggle('is-on', !!live && meter);
      // a soft wait while the yard is busy (the silence, Ohm's trace, the cheer): never a dashed, broken-looking bar
      if (railEl) railEl.classList.toggle('sy-wait', !!p && (p.silence > 0 || !!p.trace || (p.solved && G.phase === 'cards')));
    }
    if (meter) {
      const k = live ? Math.min(1, (p.held * 1000) / p.holdMs) : 0;
      holdBar.style.width = Math.round(k * 100) + '%';
      const txt = live ? (NUM[Math.min(NUM.length - 1, Math.floor(p.held))] + '…') : 'HOLD';
      if (holdN.textContent !== txt) holdN.textContent = txt;
      holdEl.classList.toggle('is-on', !!live);
      holdPin.show(true);
    } else holdPin.show(G.toy);
    // selection ring + arrow
    const selSlot = p && (G.phase === 'fix' || G.phase === 'maker') && !G.toy && p.slotOrder[p.sel];
    if (selSlot && Y && Y.slotVis[selSlot.id]) {
      const vis = Y.slotVis[selSlot.id];
      selRing.visible = true; selRing.position.set(vis.g.position.x, 0.14, vis.g.position.z);
      selRing.scale.setScalar(1 + (RM ? 0 : Math.sin(t * 6) * 0.06));
    } else selRing.visible = false;
    gapMarkProto.material.opacity = RM ? 1 : 0.8 + 0.2 * Math.sin(t * 5);
    if (Y) for (const vis of Object.values(Y.slotVis)) if (vis.gapMark && vis.gapMark.visible) vis.gapMark.scale.setScalar(RM ? 1 : 1 + 0.05 * Math.sin(t * 5));
    if (p && p.notice && Y) { gapRing.visible = true; gapRing.position.copy(W(p.notice.pos, 0.15)); gapRing.scale.setScalar(1.15 + (RM ? 0 : Math.sin(t * 4) * 0.08)); }
    // slot props: drop in with a bounce, pop
    if (Y) for (const vis of [...Object.values(Y.slotVis), ...Y.fixedVis]) {
      if (vis.drop > 0) { vis.drop = Math.max(0, vis.drop - dt * 3); vis.prop.position.y = PROP_Y + (vis.drop > 0 ? 2.2 * vis.drop * vis.drop : 0); }
      vis.pop = Math.max(0, vis.pop - dt);
      const q = RM ? 0 : Math.sin(Math.min(1, vis.pop / 0.35) * Math.PI) * 0.3;
      vis.prop.scale.set(1 + q * 0.6, 1 - q * 0.5, 1 + q * 0.6);
      if (vis.prop.userData.core) vis.prop.userData.core.material = S.mat(live && vis.e.main ? '#ffe566' : '#ff6a13');
      if (vis.prop.userData.person && vis.drop <= 0) vis.prop.position.y = PROP_Y + (live && vis.e.main && !RM ? Math.abs(Math.sin(t * 8 + vis.k)) * 0.15 : 0);
    }
    // trace marker: Ohm's finger walks the path
    if (p && p.trace) { const [sx, sy] = p.at(Math.min(p.L, p.trace.s)); traceMk.obj.visible = true; traceMk.obj.position.set(wx(sx), traceMk.obj.position.y, wz(sy) + 0.1); }
    else traceMk.obj.visible = false;
    // Ohm cheers while the loop runs; Static sulks
    if (live && !RM && Math.floor(t * 2) !== Math.floor((t - dt) * 2)) { ohm.hop(0.5, 300); }
    // gate
    if (gate.visible) { doorL.rotation.y = -gateS.open * 1.6; doorR.rotation.y = gateS.open * 1.6; }
    // smoke puffs from the stacks (lean: no stacks)
    if (!S.lean) for (let i = 0; i < 9; i++) {
      const k = ((t * 0.18 + i / 3) % 1), sx2 = [-4.6, -2.4, 8.4][i % 3], top = [8, 6.8, 6.6][i % 3];
      const sz = 0.5 + k * 1.3;
      puffs.set(i, sx2 + k * 1.6, top + 0.4 + k * 3.2, -14, sz, sz, sz);
    }
    if (!S.lean) { puffs.count(9); puffs.commit(); }
    // idle: rung 1 by itself after 20 s
    if (p && !G.toy && (G.phase === 'fix' || G.phase === 'choose') && !p.running && !p.trace && canAct() && !p.def.guided && G.phase !== 'maker') {
      G.idle += dt;
      if (G.idle > 20) { G.idle = 0; if (G.rung === 0) { G.rung = 1; G.rungAt = kit.time; } staticPoint(); }
    }
  });
  const _tmpV = new T.Vector3();
  const traceMk = S.sprite({ draw: drawFinger, w: 256, h2: 256, height: 1.7, at: [0, 0.4, 0], bob: 0.12 });
  traceMk.obj.visible = false;

  // ── keys + test hooks ──
  const hooks = {
    state: () => {
      const p = pz();
      return { level: G.level, puzzle: G.pz, phase: G.phase, type: p && p.def.type, complete: p ? complete(p) : false,
        slots: p ? p.slotOrder.map((s) => `${s.id}:${s.part}`) : [], tray: p ? p.tray.slice() : [], selected: p && p.slotOrder[p.sel] ? p.slotOrder[p.sel].id : null,
        held: p ? Math.round(p.held * 1000) : 0, running: !!(p && p.running), confused: !!(p && p.confused > 0), tracing: !!(p && p.trace), toy: G.toy,
        completed: G.completed, mode: ctx.mode, card: S.cardKind || (kit.cards.open ? 'kit' : null), stats: S.stats() };
    },
    get level() { return G.level; },
    win() { run++; S.closeCard(); kit.cards.close(); G.tracedFirst = 4; G.breaksL5 = 3; G.completed = false; finish(); },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const holdReal = () => (pz().holdMs + 400) / kit.speed + 150;
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        const p = pz();
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 300); continue; }
        if (G.phase === 'after') { await kit.after(500); if (G.phase === 'after') await kit.tap('space', 300); continue; }
        if (G.toy) { await keys.press('space', 700 / kit.speed + 100); await kit.after(400); continue; }
        if (!p || G.phase === 'cards' || p.trace || p.silence > 0 || p.solved) { await kit.after(150); continue; }
        if (G.phase === 'maker') {
          const c = p.slots.c;
          if (p.slotOrder[p.sel] !== c) { await kit.tap('right', 150); continue; }
          if (isBridge(c.part)) { await kit.tap('down', 150); continue; }
          await kit.tap('click', 300); continue;
        }
        const w = scriptWait();
        if (w === 'space-held') { await keys.press('space', 300); await kit.after(400); continue; }
        if (w === 'next') { await kit.tap('space', 300); continue; }
        const type = p.def.type;
        if (G.phase === 'choose') {
          const want = type === 'count' ? p.def.answer : (p.def.answer === 'loop' ? 1 : 0);
          if (S.lean && type === 'predict') {
            // lean: ← GAP / → LOOP answer at once
            if (!p.traced) { await kit.tap('click', 200); while (pz() === p && p.trace) await kit.after(150); }
            await kit.tap(want ? 'right' : 'left', 300); continue;
          }
          if (p.choice !== want) { await kit.tap('right', 200); continue; }
          if (!p.traced) { await kit.tap('click', 200); while (pz() === p && p.trace) await kit.after(150); }
          await kit.tap('space', 300); continue;
        }
        if (type === 'predict' || type === 'count') { await keys.press('space', holdReal()); await kit.after(500); continue; }
        if (type === 'break') {
          if (!p.traced) { await kit.tap('click', 200); while (pz() === p && p.trace) await kit.after(150); continue; }
          const target = p.slotOrder.find((s) => !p.breaks.has(s.id));
          if (!target) { await kit.after(200); continue; }
          const out = p.slotOrder.find((s) => EMPTYISH.has(s.part));
          if (out && out !== target) { await selectSlot(p, out); await kit.tap('up', 150); continue; }
          if (!out) { await selectSlot(p, target); await kit.tap('down', 150); continue; }
          await keys.press('space', 900 / kit.speed + 200); await kit.after(400);
          continue;
        }
        if (!p.traced) { await kit.tap('click', 200); while (pz() === p && p.trace) await kit.after(150); continue; }
        const gap = p.slotOrder.find((s) => s.el.main && !isBridge(s.part));
        if (gap) {
          if (!p.tray.some(isBridge)) {
            const parked = p.slotOrder.find((s) => !s.el.main && isBridge(s.part));
            if (parked) { await selectSlot(p, parked); for (let k = 0; k < 10 && !EMPTYISH.has(parked.part); k++) await kit.tap('down', 120); continue; }
          }
          await selectSlot(p, gap);
          for (let k = 0; k < 10 && !isBridge(gap.part); k++) await kit.tap('up', 120);
          continue;
        }
        await keys.press('space', holdReal()); await kit.after(400);
      }
      return G.completed;
    },
  };
  async function selectSlot(p, slot) { for (let k = 0; k < 10 && p.slotOrder[p.sel] !== slot; k++) await kit.tap('right', 120); }

  window.__game = hooks;
  start();

  return {
    destroy() {
      alive = false; run++;
      hum.stop(0.03);
      for (const off of offs) off();
      hideHelp(); hideChoices(); clearVisuals();
      S.destroy();
      for (const x of mine) { try { x.dispose(); } catch (_) { /* gone */ } }
      if (window.__game === hooks) delete window.__game;
    },
    pause() { hum.stop(); }, resume() {},
  };
}

// ── sprite art (our own drawings) ──
/** The PLAYER's hand, one finger pointing down at the KEY pad (simple, never gendered). */
function drawHand(g, w, h) {
  g.save(); g.translate(w / 2, h); g.lineJoin = 'round'; g.lineCap = 'round';
  const skin = '#c68642', shade = '#a86d34';
  g.strokeStyle = INK; g.lineWidth = 9;
  g.fillStyle = '#ff6a13'; g.beginPath(); g.roundRect(-46, -252, 92, 70, 18); g.fill(); g.stroke();            // sleeve
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(-52, -196, 104, 22, 10); g.fill(); g.stroke();             // cuff
  g.fillStyle = skin; g.beginPath(); g.roundRect(-58, -178, 116, 92, 38); g.fill(); g.stroke();                 // fist
  g.beginPath(); g.roundRect(-20, -104, 40, 98, 20); g.fill(); g.stroke();                                    // pointing finger
  g.fillStyle = shade; for (const x of [-36, -6]) { g.beginPath(); g.ellipse(x + 14, -98, 13, 10, 0, 0, 7); g.fill(); }   // curled knuckles
  g.lineWidth = 6; g.beginPath(); g.moveTo(-50, -120); g.quadraticCurveTo(-20, -104, 4, -128); g.stroke();      // thumb line
  g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(-6, -60, 7, 18, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(-28, -150, 16, 9, -0.3, 0, 7); g.fill();
  g.restore();
}
/** Ohm's tracing finger: a cyan glove with a sparkle, pointing at the path. */
function drawFinger(g, w, h) {
  g.save(); g.translate(w / 2, h); g.lineJoin = 'round';
  g.fillStyle = '#35dc8a'; g.strokeStyle = INK; g.lineWidth = 10;
  g.beginPath(); g.roundRect(-22, -130, 44, 124, 22); g.fill(); g.stroke();
  g.beginPath(); g.roundRect(-64, -230, 128, 112, 40); g.fill(); g.stroke();
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(-56, -246, 112, 28, 12); g.fill(); g.stroke();
  g.fillStyle = '#ffe566'; g.beginPath();
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? 12 : 30; g.lineTo(78 + Math.cos(a) * r, -200 + Math.sin(a) * r); }
  g.closePath(); g.fill(); g.lineWidth = 5; g.stroke();
  g.restore();
}
