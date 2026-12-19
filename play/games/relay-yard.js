// MAKEY MAKEY WORLD — play/games/relay-yard.js  ·  "Energy on the Move" (sci-04, 4-PS3-2; stretch 5-PS3-1)
// Spec: docs/curriculum/games/relay-yard.md. Content: web/data/quests/sci-04.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js, in the
// Spark Works dress of switchyard, bridge-the-gap and graphite-bridge: orange bezel, factory skyline, mint circuit
// floor, spark critters with eyes on every wire. Energy gets its own picture (one glowing bundle that rides one way)
// so it is never confused with current (critters that go round the wire loop, out and back).
//
// The Power Station floor after the lights popped. Each relay is a track of tile slots from a STORE to a TARGET.
// Carriers (WIRE current, AIR sound, BEAM light, BAR heat) carry one kind; devices change one kind into another.
// RUN (the leaf, SPACE) sends the bundle. A tile that cannot carry what arrives is a dead end: bonk, and a little
// warm puff. The ENERGY LEDGER (STORE, MOVING, ARRIVED, SPREAD OUT; blocks, never numbers) always adds up.
// Accuracy guards (spec §1, binding): nothing is "made", "used up" or "lost"; a KEY is a gate, never a source; the
// banana, leaf and hand are never stores; the Makey Makey loop is a MESSAGE ring that never touches the energy
// track; the volume knob, not pressing harder, makes the hum louder.
//
// Pure, DOM-free functions are exported for Node tests (spec §11): tileInfo, accepts, outOf, run, runEnd,
// ledgerTotal, spreadOf, slotOptions, fits, solve, stuckKind, judgeChoice, starsFor, firstRunSlots, selfTest
//   node -e "import('./web/play/games/relay-yard.js').then(m=>console.log(m.selfTest(require('./web/data/quests/sci-04.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';
import { drawTo as drawCast } from '../../shared/cast.js';
/** The first sentence of a line (lean finish cards say at most two short things, docs/design/12). */
const firstSentence = (s) => { const t = String(s || ''); const m = t.match(/^.*?[.!?](?=\s|$)/); return m ? m[0] : t; };

export const meta = {
  id: 'relay-yard', title: 'Relay Yard', pathway: 'sci',
  controls: ['left', 'right', 'up', 'down', 'space', 'click'],
  holds: ['space'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure logic ───────────────────────────────────────────
export const OPEN = Object.freeze({ _: 'carrier', _d: 'device', _s: 'store' });
const KIND_WORD = { current: 'current', sound: 'sound', light: 'light', heat: 'heat', motion: 'motion', food: 'food' };
const cap1 = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const dict = (cfg, k) => (cfg && cfg[k]) || {};
export const blocksOf = (cfg) => Math.max(4, Number(cfg && cfg.ledger && cfg.ledger.blocks) || 12);
export const isOpen = (id) => id == null || Object.prototype.hasOwnProperty.call(OPEN, id);

/** What a track id is: { role: store|notStore|carrier|gate|wall|device|target|empty|unknown, … }. */
export function tileInfo(id, cfg) {
  if (isOpen(id)) return { role: 'empty', id, slot: OPEN[id] || 'carrier' };
  const car = dict(cfg, 'carriers');
  if (id === 'KEY') return { role: 'gate', id, carries: 'current', spread: 0, label: 'KEY' };
  if (id === 'wall') return { role: 'wall', id, label: 'WALL' };
  if (id === 'usb') return { role: 'carrier', id, carries: 'current', spread: car.wire && car.wire.spread != null ? Number(car.wire.spread) : 1, label: 'USB', like: 'wire' };
  if (car[id]) return { role: 'carrier', id, carries: car[id].carries, spread: car[id].spread != null ? Number(car[id].spread) : 1, label: car[id].label || id.toUpperCase() };
  const d = dict(cfg, 'devices')[id];
  if (d) return { role: 'device', id, in: d.in, out: d.out, label: d.label || id.toUpperCase(), spicyOnly: !!d.spicyOnly };
  const s = dict(cfg, 'stores')[id];
  if (s) return { role: 'store', id, out: s.out, label: s.label || id.toUpperCase() };
  const n = dict(cfg, 'notStores')[id];
  if (n) return { role: 'notStore', id, label: n.label || id.toUpperCase(), say: n.say || '' };
  const t = dict(cfg, 'targets')[id];
  if (t) return { role: 'target', id, needs: t.needs, label: t.label || id.toUpperCase(), spicyOnly: !!t.spicyOnly };
  return { role: 'unknown', id, label: String(id).toUpperCase() };
}

/** Does this tile take in `kind`? (a carrier of that kind, a device whose `in` it is, the target that needs it) */
export function accepts(id, kind, cfg) {
  const t = tileInfo(id, cfg);
  if (t.role === 'carrier' || t.role === 'gate') return t.carries === kind;
  if (t.role === 'device') return t.in === kind;
  if (t.role === 'target') return t.needs === kind;
  return false;
}
/** The kind that leaves this tile when `kind` arrives (null when it cannot pass). */
export function outOf(id, kind, cfg) {
  if (!accepts(id, kind, cfg)) return null;
  const t = tileInfo(id, cfg);
  return t.role === 'device' ? t.out : t.role === 'target' ? null : kind;
}

/**
 * Run a relay. Returns the steps { at, kind, ledger, ev?, end? }; the last step has `end`:
 * 'arrived' | 'deadEnd' (with `reason`: carrier | wrongDevice | wall | open | empty | wrongTarget | noTarget)
 * | 'noStore' (with `notStore`: the not-store id, or null) | 'gateOpen'.
 * o.gateHeld: SPACE is down (KEY tiles close; with o.message the COMPUTER gets the "SPACE is down" message).
 * o.volume never changes the ledger: it only changes how fast blocks leave STORE (the game's animation).
 */
export function run(track, cfg, o = {}) {
  const N = blocksOf(cfg);
  const L = { store: 0, moving: 0, arrived: 0, spread: 0 };
  const snap = () => ({ ...L });
  const steps = [];
  const t0 = tileInfo((track || [])[0], cfg);
  if (t0.role !== 'store') {
    steps.push({ at: 0, kind: null, ledger: snap(), end: 'noStore', notStore: t0.role === 'notStore' ? t0.id : null });
    return steps;
  }
  let kind = t0.out;
  L.store = N; steps.push({ at: 0, kind, ledger: snap(), ev: 'store' });
  L.store = 0; L.moving = N; steps.push({ at: 0, kind, ledger: snap(), ev: 'leave' });
  for (let i = 1; i < track.length; i++) {
    const id = track[i], t = tileInfo(id, cfg);
    const gate = t.role === 'gate' || (o.message && id === 'computer');
    if (accepts(id, kind, cfg)) {
      if (gate && !o.gateHeld) { steps.push({ at: i, kind, ledger: snap(), end: 'gateOpen', tile: id }); return steps; }
      if (t.role === 'target') { L.arrived += L.moving; L.moving = 0; steps.push({ at: i, kind, ledger: snap(), end: 'arrived', tile: id }); return steps; }
      const want = t.role === 'device' ? 1 : (t.spread || 0);
      const s = Math.max(0, Math.min(want, L.moving - 1));
      L.moving -= s; L.spread += s;
      const from = kind;
      kind = outOf(id, kind, cfg);
      steps.push({ at: i, kind, from, ledger: snap(), ev: t.role === 'device' ? 'change' : 'ride', spread: s, tile: id });
    } else {
      const reason = t.role === 'wall' ? 'wall' : t.role === 'device' ? 'wrongDevice' : t.role === 'empty' ? (kind === 'current' ? 'open' : 'empty')
        : t.role === 'target' ? 'wrongTarget' : 'carrier';
      L.spread += L.moving; L.moving = 0;
      steps.push({ at: i, kind, ledger: snap(), end: 'deadEnd', reason, tile: id });
      return steps;
    }
  }
  L.spread += L.moving; L.moving = 0;
  steps.push({ at: track.length - 1, kind, ledger: snap(), end: 'deadEnd', reason: 'noTarget', tile: track[track.length - 1] });
  return steps;
}
export const runEnd = (steps) => steps[steps.length - 1];
export const ledgerTotal = (l) => (l ? (l.store || 0) + (l.moving || 0) + (l.arrived || 0) + (l.spread || 0) : 0);
/** How many blocks spread out on the way (the whole run, held gate). */
export function spreadOf(track, cfg, o = {}) { return runEnd(run(track, cfg, { gateHeld: true, ...o })).ledger.spread; }

/** The ids an open slot cycles through (UP = next). null is "empty". */
export function slotOptions(slot, cfg, item) {
  const spicy = !!(item && item.spicy);
  if (slot === '_d') return Object.keys(dict(cfg, 'devices')).filter((k) => spicy || !dict(cfg, 'devices')[k].spicyOnly).concat([null]);
  if (slot === '_s') return ((item && item.storeChoices) || Object.keys(dict(cfg, 'stores')).concat(Object.keys(dict(cfg, 'notStores')))).concat([null]);
  return ['wire', 'air', 'beam', 'bar', null];
}
const fillTrack = (track, fill) => track.map((id, i) => (fill && Object.prototype.hasOwnProperty.call(fill, i) ? fill[i] : id));
/** The kind arriving at slot i of `track` (null if a slot before it is still open, or the chain broke). */
export function arriving(track, i, cfg, o = {}) {
  const t0 = tileInfo(track[0], cfg);
  if (t0.role !== 'store') return null;
  let kind = t0.out;
  for (let k = 1; k < i; k++) { kind = outOf(track[k], kind, cfg); if (!kind) return null; }
  return kind;
}
/** The options that could go in slot `i` given the tile before it (easy input; never the answer by itself). */
export function fits(track, i, cfg, item) {
  const slot = (item && item.slotTypes && item.slotTypes[i]) || (isOpen(track[i]) ? track[i] || '_' : '_');
  const opts = slotOptions(slot, cfg, item).filter((x) => x != null);
  if (slot === '_s') return opts.filter((x) => tileInfo(x, cfg).role === 'store');
  const kind = arriving(track, i, cfg);
  if (!kind) return opts;
  return opts.filter((x) => accepts(x, kind, cfg));
}
/**
 * One filling of the open slots (`_`, `_d`, `_s`) that reaches the target with the gate held, or null.
 * Returns { slot index: id }. A depth-first search that follows the kind tile by tile (tiny: ≤ 8 slots).
 */
export function solve(track, cfg, item) {
  const o = { gateHeld: true, message: !!(item && (item.gate === 'message' || item.finale)) };
  const fill = {};
  const T = track.slice();
  function go(i, kind) {
    if (i >= T.length) return false;
    const id = T[i];
    if (i === 0) {
      if (isOpen(id)) {
        for (const x of slotOptions(id || '_s', cfg, item)) { if (x == null || tileInfo(x, cfg).role !== 'store') continue; T[0] = x; fill[0] = x; if (go(1, tileInfo(x, cfg).out)) return true; }
        T[0] = id; delete fill[0]; return false;
      }
      const t = tileInfo(id, cfg); return t.role === 'store' && go(1, t.out);
    }
    if (isOpen(id)) {
      for (const x of slotOptions(id || '_', cfg, item)) {
        if (x == null || !accepts(x, kind, cfg)) continue;
        T[i] = x; fill[i] = x;
        const t = tileInfo(x, cfg);
        if (t.role === 'target' || go(i + 1, outOf(x, kind, cfg))) return true;
      }
      T[i] = id; delete fill[i]; return false;
    }
    if (!accepts(id, kind, cfg)) return false;
    if (tileInfo(id, cfg).role === 'target') return true;
    return go(i + 1, outOf(id, kind, cfg));
  }
  const ok = go(0, null);
  if (!ok) return null;
  return runEnd(run(fillTrack(track, fill), cfg, o)).end === 'arrived' ? { ...fill } : null;
}
/** When no filling works: the kind that gets stuck furthest along ("Light has nothing to ride here."). */
export function stuckKind(track, cfg, item) {
  let best = { at: -1, kind: null };
  const T = track.slice();
  function go(i, kind) {
    if (i > best.at) best = { at: i, kind };
    if (i >= T.length) return;
    const id = T[i];
    if (isOpen(id)) {
      for (const x of slotOptions(id || '_', cfg, item)) if (x != null && accepts(x, kind, cfg) && tileInfo(x, cfg).role !== 'target') go(i + 1, outOf(x, kind, cfg));
      return;
    }
    if (accepts(id, kind, cfg) && tileInfo(id, cfg).role !== 'target') go(i + 1, outOf(id, kind, cfg));
  }
  const t0 = tileInfo(T[0], cfg);
  if (t0.role !== 'store') return { at: 0, kind: null, line: 'A relay needs a store.' };
  go(1, t0.out);
  const k = best.kind;
  const tgt = tileInfo(T[T.length - 1], cfg);
  if (best.at >= T.length - 1 && tgt.role === 'target' && k) return { ...best, line: `The ${tgt.label.toLowerCase()} needs ${tgt.needs}, but ${k} gets there.` };
  return { ...best, line: `${cap1(KIND_WORD[k] || k || 'Energy')} has nothing to ride here.` };
}
/** Choices: observation answers are never wrong (`right` is true; `match` says if it matched the model). */
export function judgeChoice(item, i) {
  const a = item ? item.answer : -1;
  const observe = !!(item && item.observe);
  return { right: observe ? true : i === a, match: i === a, observe };
}
/** Relays that count for FIRST RUN: the child runs them and a first run can arrive (not the toy, bench, guided
 *  relay, the no-store relay, the finale or the spicy chain). */
export function countsFirstRun(def) {
  if (!def || def.scored === false || def.guided || def.spicy) return false;
  return ['relay', 'route', 'ledger', 'mismatch', 'volume'].includes(def.type);
}
export const firstRunSlots = (config) => ((config && config.levels) || []).reduce((n, lv) => n + (lv.relays || []).filter(countsFirstRun).length, 0);
/** ★ the rice drum ran · ★★ 8+ relays ran on the first RUN · ★★★ and every "where did the rest go?" was right first. */
export function starsFor(firstRuns, spreadRight, cfg) {
  const m = /(\d+)/.exec((cfg && cfg.stars && cfg.stars.two) || '');
  const need = m ? Number(m[1]) : 8;
  const two = (Number(firstRuns) || 0) >= need;
  return 1 + (two ? 1 : 0) + (two && spreadRight ? 1 : 0);
}

/** Checks the whole content (spec §11). Returns a list of problems ([] = all good). */
export function selfTest(config) {
  const C = config || {};
  const P = [];
  const N = blocksOf(C);
  const known = (id) => isOpen(id) || tileInfo(id, C).role !== 'unknown';
  const sumOk = (steps, where) => {
    for (const s of steps) {
      const t = ledgerTotal(s.ledger);
      if (s.end === 'noStore') { if (t !== 0) P.push(`${where}: a no-store run has blocks in the ledger`); continue; }
      if (t !== N) P.push(`${where}: ledger step at ${s.at} adds to ${t}, not ${N}`);
    }
  };
  const levels = C.levels || [];
  if (!levels.length) P.push('no levels');
  let relayCount = 0;
  levels.forEach((lv, li) => (lv.relays || []).forEach((def, ri) => {
    relayCount++;
    const where = `level ${li + 1} relay ${ri + 1} (${def.type})`;
    const tracks = def.routes ? Object.entries(def.routes) : def.track ? [['', def.track]] : [];
    for (const [rk, tr] of tracks) for (const id of tr) if (!known(id)) P.push(`${where}${rk ? ` route ${rk}` : ''}: unknown tile "${id}"`);
    for (const id of def.storeChoices || []) if (!known(id)) P.push(`${where}: unknown store choice "${id}"`);
    const msg = def.gate === 'message' || !!def.finale;
    const opt = { gateHeld: true, message: msg };
    if (Array.isArray(def.choices) && !(def.answer >= 0 && def.answer < def.choices.length)) P.push(`${where}: answer out of range`);
    if (def.predict && !(def.predict.answer >= 0 && def.predict.answer < (def.predict.choices || []).length)) P.push(`${where}: predict answer out of range`);
    for (const st of def.steps || []) if (st.ask && !(st.answer >= 0 && st.answer < (st.choices || []).length)) P.push(`${where}: bench answer out of range`);
    const checkAnswer = (tr, ans, tag) => {
      const filled = fillTrack(tr, ans);
      const steps = run(filled, C, opt);
      sumOk(steps, `${where}${tag}`);
      if (runEnd(steps).end !== 'arrived') P.push(`${where}${tag}: the answer filling does not arrive (${runEnd(steps).end} at ${runEnd(steps).at})`);
      // one right tile per slot: every other option in one open slot (others at the answer) must not arrive
      for (const k of Object.keys(ans)) {
        const i = Number(k);
        const slot = tr[i];
        if (!isOpen(slot)) continue;
        for (const x of slotOptions(slot || '_', C, def)) {
          if (x === ans[k]) continue;
          if ((def.alsoOk || []).includes(x)) continue;
          const alt = filled.slice(); alt[i] = x == null ? slot : x;
          if (runEnd(run(alt, C, opt)).end === 'arrived') P.push(`${where}${tag}: slot ${i} also arrives with "${x}" (list it in alsoOk)`);
        }
      }
      if (!solve(tr, C, def)) P.push(`${where}${tag}: solve() finds nothing`);
    };
    if (def.type === 'relay' || def.type === 'finale') {
      const tr = def.track || [];
      const open = tr.map((id, i) => (isOpen(id) ? i : -1)).filter((i) => i >= 0);
      if (def.answer) checkAnswer(tr, def.answer, '');
      else if (open.length) P.push(`${where}: open slots but no answer`);
      else sumOk(run(tr, C, opt), where);
      if (!open.length && def.type === 'relay' && runEnd(run(tr, C, opt)).end !== 'arrived') P.push(`${where}: prefilled relay does not arrive`);
      if (def.gate === true || tr.includes('KEY')) {
        const filled = fillTrack(tr, def.answer || {});
        if (runEnd(run(filled, C, { ...opt, gateHeld: false })).end !== 'gateOpen') P.push(`${where}: the KEY does not hold the bundle while SPACE is up`);
      }
      if (def.finale) {
        const sock = tr.findIndex((id) => id === '_s');
        if (sock < 0) P.push(`${where}: the finale has no store socket`);
        for (const x of def.storeChoices || []) {
          const f = fillTrack(tr, { [sock]: x });
          const e = runEnd(run(f, C, opt)).end;
          if (x === 'laptop' && e !== 'arrived') P.push(`${where}: the finale does not arrive with the computer's battery`);
          if (x !== 'laptop' && e === 'arrived') P.push(`${where}: the finale arrives with "${x}" in the socket`);
          if (x !== 'laptop' && tileInfo(x, C).role === 'store') P.push(`${where}: "${x}" is a real store in the finale socket`);
        }
        const f = fillTrack(tr, def.answer || {});
        if (runEnd(run(f, C, { gateHeld: false, message: true })).end === 'arrived') P.push(`${where}: the finale arrives without the message`);
        if (def.staticStore && tileInfo(def.staticStore, C).role !== 'notStore') P.push(`${where}: Static's store must be a not-store`);
      }
    }
    if (def.type === 'route') {
      const ks = Object.keys(def.routes || {});
      if (ks.length !== 2) P.push(`${where}: a route needs two routes`);
      const want = (def.answer && def.answer.route) || null;
      const res = {};
      for (const k of ks) {
        const tr = def.routes[k];
        const fill = {};
        if (def.answer) for (const [i, v] of Object.entries(def.answer)) if (i !== 'route' && isOpen(tr[Number(i)])) fill[i] = v;
        const steps = run(fillTrack(tr, k === want ? fill : (solve(tr, C, def) || {})), C, opt);
        sumOk(steps, `${where} route ${k}`);
        res[k] = runEnd(steps);
      }
      if (want) {
        const other = ks.find((k) => k !== want);
        const tr = def.routes[want];
        const ans = {}; for (const [i, v] of Object.entries(def.answer)) if (i !== 'route') ans[i] = v;
        checkAnswer(tr, ans, ` route ${want}`);
        if (!(res[want].end === 'arrived' && (res[other].end !== 'arrived' || res[want].ledger.arrived > res[other].ledger.arrived))) P.push(`${where}: route ${want} does not deliver more`);
      } else if (ks.length === 2) {
        const [a, b] = ks;
        if (res[a].end !== 'arrived' || res[b].end !== 'arrived') P.push(`${where}: both routes should arrive to compare`);
        else if (res[a].ledger.arrived === res[b].ledger.arrived) P.push(`${where}: both routes deliver the same`);
        else {
          const shorter = def.routes[a].length < def.routes[b].length ? a : b, longer = shorter === a ? b : a;
          if (!(res[shorter].ledger.arrived > res[longer].ledger.arrived)) P.push(`${where}: the shorter route does not deliver more`);
        }
      }
    }
    if (def.type === 'ledger' || def.type === 'volume' || def.type === 'chain') {
      const steps = run(def.track || [], C, opt);
      sumOk(steps, where);
      if (runEnd(steps).end !== 'arrived') P.push(`${where}: prefilled track does not arrive`);
      if (def.type === 'ledger' && !(runEnd(steps).ledger.spread > 0)) P.push(`${where}: nothing spread out, so the question has no evidence`);
      if (def.type === 'volume') {
        const a = runEnd(run(def.track, C, { ...opt, volume: 0 })).ledger, b = runEnd(run(def.track, C, { ...opt, volume: 2 })).ledger;
        if (JSON.stringify(a) !== JSON.stringify(b)) P.push(`${where}: the volume changes the ledger`);
        if (def.knob && !def.track.includes(def.knob)) P.push(`${where}: the knob "${def.knob}" is not on the track`);
        if (runEnd(run(def.track, C, { ...opt, gateHeld: false })).end !== 'gateOpen') P.push(`${where}: the KEY does not hold the bundle while SPACE is up`);
      }
    }
    if (def.type === 'mismatch') {
      const tr = def.track || [];
      const st = run(tr, C, opt);
      sumOk(st, where);
      if (runEnd(st).end !== 'deadEnd') P.push(`${where}: the mismatch track should end in a dead end`);
      if (!def.answer2) P.push(`${where}: no answer2 to fix it`);
      else {
        const slotOf = {}; for (const k of Object.keys(def.answer2)) slotOf[k] = tileInfo(tr[Number(k)], C).role === 'device' ? '_d' : '_';
        const tmpl = tr.map((id, i) => (slotOf[i] ? slotOf[i] : id));
        checkAnswer(tmpl, def.answer2, ' fix');
      }
    }
    if (def.type === 'noStore') {
      for (const held of [true, false]) if (runEnd(run(def.track || [], C, { gateHeld: held })).end !== 'noStore') P.push(`${where}: should end in noStore (gateHeld ${held})`);
      if (ledgerTotal(runEnd(run(def.track || [], C, { gateHeld: true })).ledger) !== 0) P.push(`${where}: the ledger is not empty`);
    }
    if (def.guided && Array.isArray(def.script)) for (const s of def.script) if (!s.say || !s.wait) P.push(`${where}: script step needs say and wait`);
  }));
  // spread-out words only (spec §12)
  // (a wrong choice may say it; a line that denies it may say it: "never used up", "nothing is lost")
  const scan = JSON.stringify({ levels: C.levels, feedbackLines: C.feedbackLines, hints: C.hints })
    .replace(/"Used up and gone"/g, '').replace(/never (used up|makes energy|lost)/gi, '').replace(/(nothing|none of it) is lost/gi, '').replace(/never makes energy/gi, '');
  for (const bad of [/used up/i, /\blost\b/i, /makes energy/i]) { const m = bad.exec(scan); if (m) P.push(`content says "${m[0]}" outside a wrong choice`); }
  if (relayCount < 19) P.push(`only ${relayCount} relays (spec: 19)`);
  if (firstRunSlots(C) < 8) P.push('fewer than 8 first-run relays: two stars cannot be earned');
  if (starsFor(firstRunSlots(C), true, C) !== 3) P.push('a perfect run does not earn 3 stars');
  return P;
}

// ─────────────────────────────────────────── look ───────────────────────────────────────────
const INK = '#1f1a2e';
const TRACK0 = { xl: -10.4, xr: 7.2, z1: -1.8, zA: -4.3, zB: -0.4 };
const LED0 = { x: [1.9, 4.3, 6.7, 9.1], z: 4.8, bin: ['store', 'moving', 'arrived', 'spread'] };
const OHM0 = [-12.5, 0, 3.2], STATIC_HOME = [13.2, 0, -1.0];
const RING = { x: -6.6, z: 3.9, r: 1.2 };
const LAMP_X = (k) => -9.6 + k * 3.3, LAMP_Z = -7.0;
const BUNDLE_COL = { current: '#ffe566', sound: '#9be7ff', light: '#fff8f6', heat: '#ff9450', motion: '#cdf5dc', food: '#b6f25c' };
const KIND_AS = { current: 'by current', sound: 'as sound', light: 'as light', heat: 'as heat', motion: 'as motion', food: 'as food' };
const SLAB_COL = { wire: '#3f444b', usb: '#3f444b', KEY: '#3f444b', air: '#d8f6ff', beam: '#fff8f6', bar: '#e3e6ec', wall: '#e9d2ad', empty: '#ffffff', prop: '#1a9fd6', store: '#3f444b', target: '#3f444b', notStore: '#3f444b' };
const VOL = ['LOW', 'MID', 'HIGH'];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICON = {
  wire: '<svg viewBox="0 0 26 16" width="24" aria-hidden="true"><rect x="2" y="2.5" width="22" height="11" rx="5.5" fill="none" stroke="#d94a00" stroke-width="3"/><path d="M9 2.5l3 0M17 13.5l-3 0" stroke="#1f1a2e" stroke-width="2"/><circle cx="8" cy="2.5" r="2" fill="#ffd21a" stroke="#1f1a2e" stroke-width="1.2"/><circle cx="18" cy="13.5" r="2" fill="#ffd21a" stroke="#1f1a2e" stroke-width="1.2"/></svg>',
  air: '<svg viewBox="0 0 26 16" width="24" aria-hidden="true"><circle cx="5" cy="9" r="3.5" fill="#d8f6ff" stroke="#1f1a2e" stroke-width="1.6"/><circle cx="13" cy="7" r="4" fill="#d8f6ff" stroke="#1f1a2e" stroke-width="1.6"/><circle cx="21" cy="9" r="3.5" fill="#d8f6ff" stroke="#1f1a2e" stroke-width="1.6"/></svg>',
  beam: '<svg viewBox="0 0 26 16" width="24" aria-hidden="true"><rect x="1" y="4" width="24" height="8" rx="2" fill="#fff8f6" stroke="#1f1a2e" stroke-width="1.6"/><path d="M3 8h20" stroke="#ffd21a" stroke-width="3"/></svg>',
  bar: '<svg viewBox="0 0 26 16" width="24" aria-hidden="true"><rect x="1" y="5" width="24" height="7" rx="3.5" fill="#c5c9ce" stroke="#1f1a2e" stroke-width="1.6"/><rect x="15" y="5" width="10" height="7" rx="3.5" fill="#ff6a13" stroke="#1f1a2e" stroke-width="1.6"/></svg>',
};
const LOCK = '<svg class="ry-lock" viewBox="0 0 16 18" width="13" aria-label="locked"><rect x="2" y="8" width="12" height="9" rx="2" fill="#1f1a2e"/><path d="M5 8V5.5a3 3 0 0 1 6 0V8" fill="none" stroke="#1f1a2e" stroke-width="2.4"/></svg>';
const LEAF_SVG = '<svg viewBox="0 0 40 30" width="34" aria-hidden="true"><path d="M5 25 C6 10 18 3 35 4 C34 18 24 27 5 25Z" fill="#cdf5dc" stroke="#1f1a2e" stroke-width="3"/><path d="M7 23 L28 9" stroke="#1f1a2e" stroke-width="2"/></svg>';

const GAME_CSS = `
.s25-tool__glyph.kc-has-cap{display:flex;flex-direction:column;align-items:center;gap:3px}
.s25-tool__glyph.kc-has-cap svg{display:block;height:22px;width:auto}
.kc-cap{display:block;font-size:13px;line-height:1}
.ry-top{position:absolute;top:12px;right:16px;display:block;max-width:54%;white-space:normal;text-align:left;line-height:1.45;z-index:4;pointer-events:none}
.ry-top:empty{display:none}
.ry-top b{font-family:var(--font-shout);font-weight:400;font-size:var(--type-xs);color:#fff;background:#8f2f00;border:3px solid ${INK};border-radius:9px;padding:2px 8px 3px;white-space:nowrap;vertical-align:middle;margin-right:4px}
.ry-top .s25-key{display:inline-grid;height:26px;min-width:28px;font-size:13px;padding:0 6px;box-shadow:0 2px 0 ${INK};vertical-align:middle;margin:0 2px}
.ry-carded .s25-pins,.ry-carded .ry-top,.ry-carded .ry-ohm,.ry-carded .ry-choices,.ry-carded .ry-inset{visibility:hidden}
.ry-ohm{position:absolute;left:18px;top:22px;max-width:40%;font-size:var(--type-m);z-index:4;pointer-events:none}
.ry-ohm::after{content:'';position:absolute;left:58px;bottom:-22px;width:26px;height:22px;background:#fff;border:4px solid ${INK};border-top:0;border-right:0;transform:skewX(-28deg);border-radius:0 0 0 6px}
.ry-ohm .s25-bubble__who{background:#8ec640;color:#173300}
@media (max-width:1150px){.ry-top{font-size:var(--type-s);max-width:50%}.ry-ohm{font-size:var(--type-s);max-width:42%}}
.ry-static{max-width:250px;font-size:var(--type-s);padding:16px 13px 11px;line-height:1.25}
.ry-static .s25-bubble__who{background:#9ea3a8;color:#1f1a2e}
.ry-sb{z-index:6}
.ry-tag{display:inline-flex;align-items:center;gap:5px;font-family:var(--font-label);font-size:var(--type-s);padding:1px 10px 2px;border-width:3px;box-shadow:2px 2px 0 ${INK};letter-spacing:var(--track-label)}
.ry-tag svg{display:block}
.ry-tag.is-carrier{background:#fff}
.ry-tag.is-store{background:#ffd21a}.ry-tag.is-target{background:#eaffd0}.ry-tag.is-device{background:#d8f6ff}
.ry-tag.is-not{background:#ffd6d0}
.ry-tag.is-empty{background:#fff8f6;color:#5f5f6b;border-style:dashed}
.ry-tag.is-wall{background:#e9d2ad}
.ry-tag.is-cur{outline:4px solid #35dc8a;outline-offset:2px}
.ry-tag.is-bad{background:#ff9450;animation:ry-wob .5s ease-in-out infinite}
.ry-tag .ry-lock{margin-left:2px;opacity:.75}
@keyframes ry-wob{25%{transform:rotate(-4deg)}75%{transform:rotate(4deg)}}
.ry-flag{font-family:var(--font-shout);font-size:var(--type-m);padding:2px 12px 3px;background:#ffd21a}
.ry-flag.is-sel{background:#35dc8a;outline:4px solid #fff;outline-offset:1px}
.ry-flag small{font-family:var(--font-label);font-size:var(--type-xs);margin-left:6px}
.ry-flag i{font-style:normal;letter-spacing:1px;color:#2f6a00;font-size:var(--type-xs);margin-left:6px}
.ry-jar{font-family:var(--font-label);font-size:var(--type-s);padding:1px 9px 2px;border-width:3px;box-shadow:2px 2px 0 ${INK};text-align:center;line-height:1}
.ry-jar.is-spread{background:#ffe3c2}
.ry-jar--q{background:none;border:0;box-shadow:none;padding:0;color:#fff;font-size:var(--type-s);letter-spacing:var(--track-label);text-shadow:0 1px 0 ${INK}}
.ry-jar--q.is-spread{background:none;color:#ffb98a}
.ry-jar.is-glow{background:#ffd21a;animation:s25-pop .5s ease-out infinite alternate}
.ry-jar--q.is-glow{background:none;color:#ffe566}
.ry-ledger{display:inline-flex;align-items:baseline;gap:10px;font-family:var(--font-shout);font-size:var(--type-xs);line-height:1.05;padding:4px 14px 5px;background:#fff;color:${INK};border-color:${INK}}
.ry-ledger small{font-family:var(--font-read);font-weight:600;font-size:var(--type-xs);color:#00552a;letter-spacing:0}
.ry-bundle{font-family:var(--font-read);font-weight:700;font-size:var(--type-s);letter-spacing:0;padding:1px 10px 2px;border-width:3px;box-shadow:2px 2px 0 ${INK}}
.ry-bundle b{font-family:var(--font-shout);font-weight:400;font-size:var(--type-xs);margin-right:5px;color:#8f2f00}
.ry-chip{font-family:var(--font-read);font-weight:700;font-size:var(--type-s);letter-spacing:0;padding:2px 10px 3px;background:#fff;animation:ry-chip 2.4s ease-out forwards}
.ry-chip.is-warm{background:#ffe3c2;font-family:var(--font-shout);font-weight:400;font-size:var(--type-s)}
@keyframes ry-chip{0%{transform:scale(.5);opacity:0}12%{transform:scale(1.1);opacity:1}20%{transform:scale(1)}85%{opacity:1}100%{opacity:0;transform:translateY(-12px)}}
.ry-knob{font-family:var(--font-shout);font-size:var(--type-xs);padding:2px 10px 3px;background:#fff}
.ry-knob i{font-style:normal;letter-spacing:2px;color:#00552a;margin:0 5px}
.ry-knob.is-cur{outline:4px solid #35dc8a;outline-offset:2px;background:#ffe566}
.ry-ring{font-family:var(--font-label);font-size:var(--type-s);padding:2px 11px 3px;background:#fff;border-style:dashed;white-space:nowrap}
.ry-ring b{font-family:var(--font-shout);font-weight:400;font-size:var(--type-xs);color:#00552a;margin-right:6px}
.ry-note{font-family:var(--font-shout);font-size:var(--type-xs);padding:3px 11px 4px;background:#d8f6ff;border-style:dashed}
.ry-screen{font-family:var(--font-shout);font-size:var(--type-xs);padding:2px 8px 3px;background:#1f1a2e;color:#35dc8a;border-color:#cdf5dc}
.ry-arrow{font-family:var(--font-shout);font-size:var(--type-hero);color:#00552a;-webkit-text-stroke:3px ${INK};paint-order:stroke fill;animation:ry-bob .6s ease-in-out infinite}
@keyframes ry-bob{50%{transform:translateY(-9px)}}
.ry-sign{font-family:var(--font-shout);font-size:var(--type-s);background:#e8112d;color:#fff;transform:rotate(-3deg)}
.ry-choices{position:absolute;left:16px;bottom:12px;display:grid;gap:10px;z-index:3;pointer-events:none;max-width:min(560px,48%);justify-items:start}
.ry-choice{display:flex;align-items:center;justify-content:center;gap:10px;max-width:300px;padding:6px 14px 8px;border-radius:18px;background:#fff;color:${INK};white-space:normal;text-align:center;
  border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};font-family:var(--font-read);font-weight:700;font-size:var(--type-s);line-height:1.2;transition:transform .15s,background .15s}
.ry-choice.is-sel{background:#ffd21a;transform:scale(1.06) rotate(-2deg)}
.ry-choice.is-x{opacity:.45;text-decoration:line-through}
.ry-ask{grid-column:1/-1;justify-self:start;max-width:560px;white-space:normal;text-align:center;font-family:var(--font-read);font-weight:700;font-size:var(--type-m);letter-spacing:0;padding:6px 16px 8px}
.ry-inset{position:absolute;left:18px;bottom:16px;width:340px;padding:12px 14px 12px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};
  font-family:var(--font-read);font-weight:600;font-size:var(--type-s);line-height:1.3;animation:s25-pop .3s ease-out;z-index:3;pointer-events:none}
.ry-inset__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#8f2f00}
.ry-inset svg{display:block;width:100%;height:auto;margin-top:6px}
.s25[data-motion=reduced] .ry-chip,.s25[data-motion=reduced] .ry-arrow,.s25[data-motion=reduced] .ry-tag.is-bad,.s25[data-motion=reduced] .ry-jar.is-glow{animation:none}
/* ── lean screen (?ui=lean, docs/design/11): the goal on the line, balloons on the speakers, keys under the game ── */
/* talk balloons with a tail on whoever speaks (no name tags: the tail says who) */
.ry-bal{overflow:visible;max-width:300px;font-size:var(--type-m);line-height:1.25;padding:10px 16px 11px}
.ry-bal .s25-bubble__who{display:none}
.ry-bal::before,.ry-bal::after{content:'';position:absolute;pointer-events:none}
.ry-bal::before{bottom:-23px;width:26px;height:22px;background:${INK}}
.ry-bal::after{bottom:-15px;width:17px;height:16px;background:#fff}
.ry-bal--bl::before{left:calc(22px + var(--tail,0px));clip-path:polygon(0 0,100% 0,0 100%)}
.ry-bal--bl::after{left:calc(26px + var(--tail,0px));clip-path:polygon(0 0,100% 0,0 100%)}
.ry-bal--br::before{right:calc(22px - var(--tail,0px));clip-path:polygon(0 0,100% 0,100% 100%)}
.ry-bal--br::after{right:calc(26px - var(--tail,0px));clip-path:polygon(0 0,100% 0,100% 100%)}
.ry-bal.ry-static{max-width:280px}
/* the sound caption: one fixed slot just above the key bar, never on the keys */
.mmk.ry-on[data-ui=lean] .mmk-caption{bottom:96px}
/* keys: a small picture of what each one does (↑ / ↓ show the tile you will get); idle keys only fade (never dashed) */
.ry-kpic{flex:none;display:inline-grid;place-items:center;line-height:0}.ry-kpic[hidden]{display:none}
.ry-kpic svg{display:block;width:34px;height:22px;filter:drop-shadow(0 2px 0 rgba(31,26,46,.3))}
.s25--full .ry-rail .s25-tool.is-off{filter:grayscale(.55);border-style:solid;opacity:.5}
.s25--full .ry-rail .s25-tool{transition:opacity .25s}
.s25--full .ry-rail.ry-wait .s25-tool:not(.is-off):not(.ry-live){opacity:.8}
/* the answer tiles: one fixed slot along the bottom of the view (the question is the instruction line) */
.s25--full .ry-choices{left:200px;bottom:10px;max-width:calc(54% - 200px)}
.s25--full .ry-choice{padding:7px 12px 9px}
/* the worked example: one fixed slot, bottom left (the tiles' slot: they are never up together) */
.s25--full .ry-inset{bottom:10px;width:320px}
@media (max-width:1150px){.ry-bal{font-size:var(--type-s);max-width:250px}.ry-bal.ry-static{max-width:230px}
  .ry-kpic svg{width:28px;height:18px}
  .s25--full .ry-rail{gap:6px}
  .s25--full .ry-rail .s25-tool{min-width:0;gap:6px;padding:4px 10px 4px 5px}.s25--full .ry-rail .s25-tool__glyph{min-width:32px;padding:0 5px}
  .s25--full .ry-rail .s25-tool--hint{margin-left:8px}
  .s25--full .ry-tag{font-size:var(--type-xs);padding:1px 7px 2px;gap:4px}.s25--full .ry-tag svg{width:20px}.s25--full .ry-jar{font-size:var(--type-xs);padding:1px 7px 2px}
  .s25--full .ry-choices{left:180px;max-width:calc(54% - 180px)}.s25--full .ry-choice{max-width:250px}.s25--full .ry-inset{width:280px}}
`;
// Lean pictures on the keys (what each one does). ↑ / ↓ on an open slot show the tile that key puts there.
const KPIC = (body, w = 34, h = 22) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${body}</svg>`;
const KEY_PICS = {
  wire: ICON.wire, usb: ICON.wire, air: ICON.air, beam: ICON.beam, bar: ICON.bar,
  empty: KPIC(`<rect x="5" y="3" width="24" height="16" rx="4" fill="#fff" stroke="${INK}" stroke-width="2.2" stroke-dasharray="4 3"/>`),
  speaker: KPIC(`<rect x="8" y="2" width="18" height="18" rx="3" fill="#3f444b" stroke="${INK}" stroke-width="2"/><circle cx="17" cy="11" r="5.5" fill="#c5c9ce" stroke="${INK}" stroke-width="1.6"/><circle cx="17" cy="11" r="2" fill="#5f5f6b"/>`),
  lamp: KPIC(`<circle cx="17" cy="9" r="7" fill="#ffe566" stroke="${INK}" stroke-width="2"/><rect x="13" y="15" width="8" height="5" rx="1.5" fill="#5f5f6b" stroke="${INK}" stroke-width="1.6"/>`),
  solar: KPIC(`<path d="M5 18l5-15h19l-5 15z" fill="#1a9fd6" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M13 3l-5 15M21 3l-5 15M7.5 10.5h19" stroke="#fff" stroke-width="1.4"/>`),
  heater: KPIC(`<rect x="6" y="2" width="22" height="18" rx="3" fill="#fff8f6" stroke="${INK}" stroke-width="2"/><path d="M10 7h14M10 11h14M10 15h14" stroke="#ff6a13" stroke-width="2.4" stroke-linecap="round"/>`),
  dynamo: KPIC(`<rect x="4" y="6" width="18" height="12" rx="6" fill="#e8112d" stroke="${INK}" stroke-width="2"/><path d="M22 12h5V4h4" fill="none" stroke="#ffd21a" stroke-width="3" stroke-linecap="round"/>`),
  computer: KPIC(`<rect x="7" y="2" width="20" height="13" rx="2" fill="#1a9fd6" stroke="${INK}" stroke-width="2"/><path d="M3 18h28" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`),
  battery: KPIC(`<rect x="3" y="5" width="25" height="13" rx="3" fill="#ff6a13" stroke="${INK}" stroke-width="2"/><rect x="28" y="9" width="3.5" height="5" fill="${INK}"/><path d="M11 11.5h7M14.5 8v7" stroke="#fff" stroke-width="2.2"/>`),
  laptop: KPIC(`<rect x="3" y="5" width="25" height="13" rx="3" fill="#8ec640" stroke="${INK}" stroke-width="2"/><rect x="28" y="9" width="3.5" height="5" fill="${INK}"/><path d="M11 11.5h7M14.5 8v7" stroke="#fff" stroke-width="2.2"/>`),
  sun: KPIC(`<path d="M17 1v4M17 17v4M7 11H3M31 11h-4M10 4l2.5 2.5M24 4l-2.5 2.5M10 18l2.5-2.5M24 18l-2.5-2.5" stroke="#ff6a13" stroke-width="2.4" stroke-linecap="round"/><circle cx="17" cy="11" r="5.5" fill="#ffd21a" stroke="${INK}" stroke-width="2"/>`),
  spring: KPIC(`<path d="M4 11c2-8 4-8 6 0s4 8 6 0 4-8 6 0 4 8 6 0" fill="none" stroke="#5f5f6b" stroke-width="3" stroke-linecap="round"/>`),
  banana: KPIC(`<path d="M5 6c2 11 16 14 25 5-4 12-24 12-25-5z" fill="#ffe566" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`),
  leaf: LEAF_SVG,
  hand: KPIC(`<path d="M9 20V9a2 2 0 0 1 4 0V4a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v9c0 3-2 4-5 4z" fill="#ff9450" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`),
  pick: KPIC(`<circle cx="17" cy="11" r="9.5" fill="#35dc8a" stroke="${INK}" stroke-width="2.6"/><path d="M12 11.5l3.5 3.5 6.5-7" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`),
  next: KPIC(`<path d="M6 11h18" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M19 4l8 7-8 7" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`),
  louder: KPIC(`<path d="M3 8h5l6-5v16l-6-5H3z" fill="#3f444b" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><path d="M18 7c2 2 2 6 0 8M22 4c4 4 4 10 0 14M26 1c6 6 6 14 0 20" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`),
  softer: KPIC(`<path d="M3 8h5l6-5v16l-6-5H3z" fill="#3f444b" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><path d="M18 8c1.5 1.5 1.5 4.5 0 6" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`),
  gap: KPIC(`<rect x="5" y="3" width="24" height="16" rx="4" fill="#fff8f6" stroke="${INK}" stroke-width="2.2" stroke-dasharray="4 3"/><text x="17" y="16" text-anchor="middle" font-family="Bungee,sans-serif" font-size="11" fill="${INK}">?</text>`),
  check: KPIC(`<circle cx="17" cy="11" r="9.5" fill="#ffe566" stroke="${INK}" stroke-width="2.6"/><path d="M12 11.5l3.5 3.5 6.5-7" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`),
};
// Short words for a tile on a key (the tag on the floor keeps the full name)
const KEY_WORD = { laptop: 'BATTERY', leaf: 'FOIL LEAF', hand: 'HAND', solar: 'SOLAR', spring: 'SPRING' };
// Lean balloons: lines over 12 words get a short twin here (stage25d leanLine); the bot run must leave window.__leanLong empty.
const LEAN_SAY = {
  'The wires and the lamp got a little warm. That energy spread into the air. None of it vanished.': 'The wires and the lamp got warm. None of it vanished!',
  'Fewer tiles, less spread out on the way. The short route gets more to the drum.': 'Fewer tiles, less spread out. The short route gets more!',
  'It warmed the lamp and the air around it. Now swap the lamp for a speaker, and the rice dances.': 'The dead end warmed the lamp. The speaker made the rice dance!',
  'Hold: the lamp lights. Let go: it stops. Nothing is lost while it waits.': 'Hold: the lamp lights. Let go: it stops. Nothing is lost.',
  'Static jumped on the key. Nothing! A key is a gate, never a source.': 'Static jumped on the key. A key is a gate, never a source.',
  'Louder means more energy out of the battery each second. The knob does that. The key just says yes.': 'The knob sends more energy each second. The key just says yes.',
};

const FALLBACK = {
  carriers: { wire: { label: 'WIRE', carries: 'current', spread: 1 }, air: { label: 'AIR', carries: 'sound', spread: 2 }, beam: { label: 'BEAM', carries: 'light', spread: 1 }, bar: { label: 'BAR', carries: 'heat', spread: 2 } },
  devices: { lamp: { label: 'LAMP', in: 'current', out: 'light' }, speaker: { label: 'SPEAKER', in: 'current', out: 'sound' } },
  stores: { battery: { label: 'BATTERY', out: 'current' } }, notStores: {}, targets: { 'lamp-post': { label: 'LAMP POST', needs: 'current' } },
  ledger: { blocks: 12 },
  levels: [{ id: 1, name: 'Carry it', newIdea: 'Energy leaves a store and rides the tiles.', relays: [{ type: 'relay', scored: true, track: ['battery', 'wire', '_', 'lamp-post'], answer: { 2: 'wire' }, after: 'It arrived.' }] }],
  feedbackLines: {
    arrived: 'It arrived! The {target} got its {kind}.', deadEnd: 'Bonk! {kind} can\'t ride {tile}. It spread out right here as a little warmth.',
    wrongDevice: 'A {device} takes in {in}. This one is getting {kind}.', wall: 'Cardboard stops light. Light needs a clear, straight path.',
    noStore: 'Nothing to move. A relay needs a store.', notStore: '{thing} is not a store. It can\'t fill the relay.',
    gateOpen: 'Let go: the gate is open. Nothing moves, and nothing is lost.', harder: 'Pressing harder changed nothing. The key only says yes.',
    louder: 'Louder! More energy out of the battery each second.', spread: 'The rest spread out as a little warmth. Nothing vanished.',
    testTwice: 'Different from your prediction? Test it twice.', predictRight: 'You predicted it. What made you think so?',
    predictSurprise: 'A surprise! That is the good part. Test it once more to be sure.',
  },
  hints: {}, captions: {}, hum: { hz: 90 }, remix: { saveKey: 'myRelays', maxSaved: 5 },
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
  const caps = C.captions || {};
  const levels = (Array.isArray(C.levels) && C.levels.length && C.levels[0].relays ? C.levels : FALLBACK.levels).filter((l) => Array.isArray(l.relays));
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const RM = () => kit.reducedMotion;
  const isRemix = ctx.mode === 'remix';
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));
  const NB = blocksOf(C);
  const HUM_HZ = Number(C.hum && C.hum.hz) || 90;
  const label = (id) => tileInfo(id, C).label || String(id).toUpperCase();
  const lower = (s) => String(s || '').toLowerCase();

  // ── stage ──
  const LEAN = kit.ui === 'lean';                     // the lean screen (?ui=lean, docs/design/11)
  // lean: the track starts right of Ohm (his balloon over his head never covers the store); the jars spread out so their
  // words sit in one row; the district lamps are shorter so the whole row stays in the wider, shorter view
  const TRACK = LEAN ? { ...TRACK0, xl: -6.8, xr: 7.8, z1: -2.5, zA: -5.9, zB: -1.8 } : TRACK0;
  const LED = LEAN ? { ...LED0, x: [2.0, 4.8, 7.6, 10.4], z: 4.6 } : LED0;
  const OHM = LEAN ? [-11.9, 0, 3.0] : OHM0;
  const STAGGER = LEAN ? 112 : 126;     // px between jar centres under which their words take two rows
  const LAMP_S = LEAN ? 0.7 : 1;
  const S = createStage25d(root, kit, {
    frame: '#00b85c', frameDark: '#00552a', frameInk: '#1f1a2e',   // science = green clip (brand.css --path-sci)
    label: 'The Power Station floor at Spark Works: a track of relay tiles from a store to a target, a glowing energy bundle, spark critters on the wires, and the energy ledger jars',
    rail: [
      // playtest 2: the same words as the banner ("← → move")
      { key: 'left', label: 'MOVE', color: '#ffd21a' }, { key: 'right', label: 'MOVE', color: '#ffd21a' },
      { key: 'up', label: 'TILE ▲', color: '#ff6a13' }, { key: 'down', label: 'TILE ▼', color: '#ff6a13' },
      { key: 'space', label: 'RUN', color: '#e8112d', hold: true }, { key: 'click', label: 'CHOOSE', color: '#8ec640' },
    ],
    // one-switch scan only walks the keys that are on the bar right now (lean)
    scanKeys: () => (LEAN ? ['left', 'up', 'down', 'right', 'space', 'click'].filter((k) => { const b = railBtn(k); return b && !b.hidden && !b.classList.contains('is-off'); })
      : G.phase === 'choose' || G.phase === 'route' ? ['left', 'right', 'click'] : G.phase === 'bench' ? ['space'] : null),
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    // lean: no chips while playing (the district lamps on the back wall show LAMPS); RELAYS and FIRST RUN ride on the level card
    hud: LEAN ? [{ id: 'relays', label: 'RELAYS', value: 0 }, { id: 'first', label: 'FIRST RUN', value: null }]
      : [{ id: 'relays', label: 'RELAYS', value: 0 }, { id: 'first', label: 'FIRST RUN', value: 0 }, { id: 'lamps', label: 'LAMPS', value: '0/6' }],
    // lean: the view is wider and shorter; the camera pulls in on the track, the jars, Ohm and Static
    camera: LEAN ? { fov: 24, tilt: 33, target: [0.6, 0.9, 0.3], fit: [30.0, 11.6], sway: 0.14 } : { fov: 24, tilt: 36, target: [0.2, 0.6, 1.2], fit: [29.8, 12], sway: 0.14 },
    lean: true,                     // no face on the instruction line: Ohm already stands in the scene (owner, Dec 4: one face, one place)
  });
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  const railEl = S.shell.querySelector('.s25-rail');
  if (S.lean && railEl) railEl.classList.add('ry-rail');
  if (S.lean && kit.el) kit.el.classList.add('ry-on');
  /** Lean: keycap + small picture + one word; `hide` takes a key off the bar (it does nothing in this moment). */
  function railSet(key, label, pic, { off = false, hide = false } = {}) {
    const b = railBtn(key); if (!b) return;
    if (b.hidden !== hide) b.hidden = hide;
    const svg = pic ? KEY_PICS[pic] || '' : '';
    let pe = b.querySelector('.ry-kpic');
    if (!pe && svg) { pe = document.createElement('span'); pe.className = 'ry-kpic'; b.insertBefore(pe, b.querySelector('.s25-tool__label')); }
    if (pe && pe.dataset.k !== (svg ? pic : '')) { pe.dataset.k = svg ? pic : ''; pe.innerHTML = svg; pe.hidden = !svg; }
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    S.rail.off(key, !!off);
  }
  /** A word shouted into the scene. Lean (doc 12): none; the world reacts, the balloon or the line already says it. */
  const shout = (...a) => (S.lean ? null : S.shout(...a));
  const T = S.THREE;
  // ── sound + juice ──
  // Juice limits (docs §4): shake ≤ 4 px, at most once per 500 ms, never on a wrong answer; hit-stop 40–80 ms on
  // successes only, never while a key is held, off with "Less motion" and "Slower".
  let lastShake = -9;
  const shake = (px) => { if (S.time - lastShake < 0.5) return; lastShake = S.time; S.bump(Math.min(4, px)); };
  const hitStop = (ms) => { if (!S.reducedMotion && !(kit.settings && kit.settings.slower) && !keys.isDown('space')) S.hitPause(Math.max(40, Math.min(80, ms))); };
  const voice = makeVoice(sfx);
  // The energy rides one segment: an airy whoosh along the track (its length is the ride), a soft ping that climbs
  // the pentatonic tile by tile (a route is a rising phrase), and a top layer for what carries it:
  //   wire → an electric zip · air → three soft sound ripples · beam → a bright shing · bar → a warm tsss · device → a clunk
  const sRide = (k, si, dur) => voice('ride', 0.05, (E) => {
    const len = Math.max(0.16, Math.min(0.6, dur || 0.4));
    E.N({ color: 'pink', a: len * 0.35, d: len * 0.65, g: 0.12, filt: { type: 'bp', f: 500, f1: 1900, ft: len * 0.9, q: 1.1 } });
    const p = E.hz(E.pen(Math.min(9, 2 + si)) + 12);
    E.T({ f: p, a: 0.002, d: 0.22, g: 0.05 }); E.T({ f: p * 2.76, a: 0.001, d: 0.05, g: 0.012 });
    if (k === 'wire') {
      E.T({ type: 'triangle', f: 700, f1: 1500, pt: 0.1, a: 0.002, d: 0.12, g: 0.05 });
      for (let q = 0; q < 3; q++) E.N({ at: 0.02 + q * 0.03 + E.rand() * 0.01, d: 0.004, g: 0.05, filt: { type: 'hp', f: 4500 } });
    } else if (k === 'air') {
      for (let q = 0; q < 3; q++) E.T({ at: q * 0.08, type: 'triangle', f: 330 * E.rv(0.04), a: 0.01, d: 0.07, g: 0.07 * (1 - q * 0.25), filt: { type: 'bp', f: 600, q: 1 } });
    } else if (k === 'beam') {
      E.T({ f: 1800, f1: 3200, pt: 0.16, a: 0.005, d: 0.18, g: 0.035 });
      E.N({ a: 0.01, d: 0.12, g: 0.025, filt: { type: 'hp', f: 6000 } });
    } else if (k === 'bar') {
      E.N({ a: 0.05, d: 0.3, g: 0.05, filt: { type: 'bp', f: 3800, q: 0.8 } });
    } else if (k === 'device') {
      E.T({ type: 'triangle', f: 280, f1: 200, pt: 0.03, a: 0.001, d: 0.06, g: 0.14 }); E.N({ d: 0.01, g: 0.1, filt: { type: 'bp', f: 1500, q: 1.5 } });
    }
  });
  // Ledger jars: every block that lands in a jar glugs, a step higher as that jar fills, so the totals ADD UP out
  // loud. ARRIVED glugs are bright, SPREAD OUT ones warm and soft, MOVING light; a fresh store pours in low.
  // When the jars hold every block again (nothing left moving) a conservation chime: three bells that close on do.
  function sGlugs(moves, chime) {
    if (!moves.length && !chime) return;
    voice('glug', 0, (E) => {
      let end = 0;
      for (const m of moves.slice(0, 14)) {
        const deg = Math.min(9, m.n), at = m.at;
        const base = m.jar === 2 ? 7 : m.jar === 3 ? 3 : m.jar === 1 ? 5 : 0;
        const f = E.hz(E.pen(Math.min(12, base + deg)) - (m.jar === 0 ? 12 : 0));
        const warm = m.jar === 3;
        E.T({ at, f: f * 0.7, f1: f, pt: 0.03, a: 0.002, d: warm ? 0.12 : 0.09, g: warm ? 0.07 : 0.1, filt: warm ? { type: 'lp', f: 1400 } : undefined });
        E.N({ at, color: 'pink', d: 0.025, g: 0.05, filt: { type: 'bp', f: f * 2, q: 3 } });
        end = Math.max(end, at);
      }
      if (chime) {
        const at = end + 0.18;
        [E.sc(4), E.sc(9), E.sc(7)].forEach((m, i) => { const f = E.hz(m + 12); E.T({ at: at + i * 0.09, f, a: 0.001, d: 0.9, g: 0.08 }); E.T({ at: at + i * 0.09, f: f * 2.76, a: 0.001, d: 0.2, g: 0.018 }); });
        E.T({ at: at + 0.18, f: E.hz(E.sc(0)), a: 0.01, d: 0.8, g: 0.05 });
      }
    });
  }
  // A device turns one kind of energy into another: a clip clunk and two plinks going up (from → to).
  const sChange = () => { sfx.play('snap', { gain: 0.7 }); voice('change', 0.1, (E) => { E.T({ at: 0.03, f: E.hz(E.sc(4) + 12), a: 0.001, d: 0.18, g: 0.07 }); E.T({ at: 0.09, f: E.hz(E.sc(7) + 12), a: 0.001, d: 0.3, g: 0.08 }); }); };
  // A dead end: the energy puffs into a little warm cloud (soft, never a buzzer).
  const sPuff = () => voice('puff', 0.3, (E) => {
    E.N({ color: 'pink', a: 0.04, d: 0.45, g: 0.1, filt: { type: 'bp', f: 1100, f1: 500, ft: 0.4, q: 0.8 } });
    E.T({ type: 'triangle', f: E.hz(E.sc(2)), f1: E.hz(E.sc(0)), pt: 0.3, a: 0.02, d: 0.3, g: 0.04 });
  });
  // The wrong device spits it out: a soft sputter.
  const sSputter = () => voice('sputter', 0.3, (E) => {
    for (let q = 0; q < 5; q++) E.N({ at: q * 0.05 + E.rand() * 0.02, d: 0.02, g: 0.08 * (1 - q * 0.15), filt: { type: 'bp', f: 900 + q * 150, q: 1.5 } });
  });
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  const mine = [];
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const runBtn = Array.from(S.shell.querySelectorAll('.s25-tool')).find((b) => /^RUN/.test(b.getAttribute('aria-label') || ''));
  if (runBtn && !S.lean) { const gl = runBtn.querySelector('.s25-tool__glyph'); if (gl) { gl.innerHTML = LEAF_SVG + '<span class="kc-cap">SPACE</span>'; gl.classList.remove('is-word'); gl.classList.add('kc-has-cap'); } }   // playtest 3: every rail tile shows its key

  // ── game state ──
  const G = {
    level: Math.min(Math.max(ctx.level || 1, 1), levels.length), ri: 0, phase: 'boot', P: null,
    relays: 0, firstRuns: 0, lamps: 0, spreadRight: true, completed: false, toyDone: false, lv: null,
    rung: 0, rungAt: -99, idle: 0, mood: 0, sayN: 0, sSay: 0, inset: null, vol: 1, running: false, ride: null,
    bundle: { x: 0, y: 1.2, z: 0, on: false, kind: 'current', glow: 0, hidden: false, sq: 0 }, live: [], liveT: 0,
    act: {}, heat: {}, beamTo: {}, ripple: null, wobble: null, jarGlow: [0, 0, 0, 0], led: { store: 0, moving: 0, arrived: 0, spread: 0 },
    warm: 0, botWrong: {}, humOn: false, note: null, lampsLit: new Array(6).fill(0), runTok: 0,
  };

  // ── the Spark Works backdrop (the same district dress as switchyard, bridge-the-gap and graphite-bridge) ──
  S.backdrop({ trees: [[-17, -12], [-21, -14], [17, -12], [24, -15]], clouds: 5 });   // the kit's default count (4)
  {
    const B = [[-9.5, -16, 5, 3.4, 2.6, '#ff6a13', '#d94a00'], [-3.6, -17, 4.4, 5, 2.6, '#39c8ff', '#1a9fd6'], [2.2, -16.5, 5, 3, 2.6, '#35dc8a', '#0a5f8a'],
      [7.9, -17, 4.2, 4.2, 2.6, '#ff5068', '#e8112d'], [-15, -15.5, 4, 2.4, 2.2, '#ffd21a', '#e0a400'], [13.6, -15.5, 4.4, 2.8, 2.2, '#8ec640', '#5fae12']];
    const blocks = S.instanced(S.geo.box(1, 1, 1, 0.12), S.mat('#ffffff'), 8, { colors: true });
    const roofs = S.instanced(S.geo.box(1, 1, 1, 0.1), S.mat('#ffffff'), 8, { colors: true });
    const wins = S.instanced(S.geo.box(0.62, 0.7, 0.12, 0.05), S.mat('#fff3b8', { basic: true }), 60);
    let wn = 0;
    B.forEach(([x, z, w, h, d, c, dk], i) => {
      blocks.set(i, x, h / 2, z, w, h, d, 0, c);
      roofs.set(i, x, h + 0.18, z, w + 0.4, 0.36, d + 0.4, 0, dk);
      const cols = Math.max(2, Math.floor(w / 1.4)), rows = Math.max(1, Math.floor((h * 0.5) / 1.1));
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols && wn < 60; k++) wins.set(wn++, x - w / 2 + (k + 0.5) * (w / cols), 0.75 + r * 1.05, z + d / 2 + 0.02);
    });
    [blocks, roofs].forEach((m) => { m.count(B.length); m.commit(); });
    wins.count(wn); wins.commit();
    const stacks = S.instanced(S.geo.cyl(0.5, 0.62, 1, 10), S.mat('#e8112d'), 4);
    [[-4.6, -17, 8], [-2.4, -17, 6.8], [8.4, -17, 6.6]].forEach(([x, z, h], i) => stacks.set(i, x, h / 2, z, 1, h, 1));
    stacks.count(3); stacks.commit();
  }
  const smoke = S.instanced(S.geo.sphere(1, 9), S.mat('#ffffff'), 9);
  // the station floor: the shared quiet board mat (docs/design/13 §9b), mint with a red rim
  S.mat2d(34, 20, (g, w, h) => quietMat(g, w, h, 24, { base: '#cdf5dc', trace: '#9be8bb', ground: '#cdf5dc', r: 50, rim: '#e8112d', rimW: 12, seed: 23 }),
    { at: [0.2, 0.02, 2.2], px: 24 });
  // a long rubber track mat under the relay (a purple tray, like the test lab)
  const trayM = S.box(1, 0.12, 1, { r: 0.05, color: '#1a9fd6', at: [0, 0.06, 0] });
  const trayM2 = S.box(1, 0.12, 1, { r: 0.05, color: '#1a9fd6', at: [0, 0.06, 0] }); trayM2.visible = false;
  // the back wall: the Power Station, a kraft wainscot with gauges; the district lamps stand in front of it
  S.mat2d(33.4, 4.4, (g, w, h) => {
    g.fillStyle = '#e9b97a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffe3c2'; g.fillRect(0, 0, w, h * 0.55);
    if (!LEAN) for (let x = 30; x < w - 60; x += 120) {   // lean: no gauges (decor that crowds the back of the play area)
      g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.arc(x + 30, h * 0.28, 22, 0, 7); g.fill(); g.stroke();
      g.strokeStyle = '#e8112d'; g.lineWidth = 4; g.beginPath(); g.moveTo(x + 30, h * 0.28); g.lineTo(x + 30 + 14 * Math.cos(-0.6 - (x % 3)), h * 0.28 + 14 * Math.sin(-0.6 - (x % 3))); g.stroke();
    }
    g.fillStyle = '#d94a00'; g.fillRect(0, h * 0.58, w, 10);
    g.fillStyle = '#c48a4a'; for (let y = h * 0.68; y < h; y += 20) for (let x = 12; x < w; x += 22) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  }, { at: [0.2, 2.2, -7.9], upright: true, px: 30 });
  if (!LEAN) S.pin('POWER STATION', V3(12, 1.5, -7.8), { cls: 's25-pill ry-sign', anchor: 'center' });   // right, under the pill: Ohm's bubble owns the top-left
  // district lamps on the back wall: one warms up per level finished (decorative, never a timer; lean: not built, a counter
  // during play that only crowds the wall; the level card is the reward)
  const lampPosts = S.instanced(S.geo.cyl(0.12, 0.16, 3.2, 8), S.mat('#3f444b'), 6);
  const lampHeads = S.instanced(S.geo.sphere(0.48, 12), S.mat('#ffffff', { basic: true }), 6, { colors: true });
  const lampHalo = S.instanced(S.geo.sphere(1, 12), S.mat('#ffe566', { basic: true, transparent: true, opacity: 0.28 }), 6);
  const lampCaps = S.instanced(S.geo.cone(0.6, 0.4, 10), S.mat('#3f444b'), 6);
  for (let k = 0; k < 6; k++) { lampPosts.set(k, LAMP_X(k), 1.6 * LAMP_S, LAMP_Z, 1, LAMP_S, 1); lampCaps.set(k, LAMP_X(k), 3.75 * LAMP_S, LAMP_Z); }
  const LAMPS_N = LEAN ? 0 : 6;
  lampPosts.count(LAMPS_N); lampCaps.count(LAMPS_N); lampPosts.commit(); lampCaps.commit();

  // ── cast: Ohm (waters the fern in his chest) and Static (hugs a foil leaf) ──
  const ohm = S.sprite({ draw: drawOhm, w: 256, h2: 256, height: 4.4, at: OHM });
  ohm.obj.userData.floor = 0; S.blob(ohm.obj, { r: 1.5 });
  const stat = S.sprite({ draw: drawStatic, w: 256, h2: 256, height: 2.1, at: STATIC_HOME });
  S.blob(stat.obj, { r: 0.8 });
  const bubble = document.createElement('div'); bubble.className = 's25-bubble ry-ohm';
  bubble.innerHTML = '<span class="s25-bubble__who">OHM</span><span class="ry-say"></span>';
  const sayEl = bubble.querySelector('.ry-say');
  S.view.appendChild(bubble); bubble.style.display = 'none';
  const sbub = document.createElement('div'); sbub.className = 's25-bubble ry-static';
  sbub.innerHTML = '<span class="s25-bubble__who">STATIC</span><span class="ry-say"></span>';
  const sSayEl = sbub.querySelector('.ry-say');
  const sOff = [0, 0];
  const sBubblePin = S.lean
    // lean: a balloon over Static's head, its tail down at him; it reaches into the room (left while he is on the right)
    ? S.pin(sbub, () => V3(stat.obj.position.x, stat.obj.position.y + 1.8, stat.obj.position.z), { get anchor() { return stat.obj.position.x > 0 ? 'bottom-right' : 'bottom-left'; }, get offset() { sOff[0] = stat.obj.position.x > 0 ? 30 : -30; sOff[1] = -4; return sOff; } })
    : S.pin(sbub, () => V3(stat.obj.position.x, stat.obj.position.y + 1.6, stat.obj.position.z),
    // (while Static points at a tile from its right, the bubble opens to the right: the tile and the arrow stay clear)
    { get anchor() { return stat.obj.position.x > -2 && !G.statPoint ? 'right' : 'left'; }, get offset() { sOff[0] = stat.obj.position.x > -2 && !G.statPoint ? -34 : 34; sOff[1] = -36; return sOff; } });   // -36: clears the tile labels under him
  sBubblePin.el.classList.add('ry-sb'); sBubblePin.show(false);
  // lean: Ohm's balloon sits over his head with its tail down at him (the corner name-tag bubble is the default screen's);
  // Static's balloon sits over his head too, reaching into the room
  let oBubblePin = null;
  if (S.lean) {
    bubble.remove(); bubble.style.display = '';
    bubble.classList.remove('ry-ohm'); bubble.classList.add('ry-bal', 'ry-bal--bl');
    oBubblePin = S.pin(bubble, () => V3(OHM[0] + 0.1, ohm.obj.position.y + 4.7, OHM[2]), { anchor: 'bottom-left', offset: [-34, 0] });
    oBubblePin.show(false);
    sbub.classList.add('ry-bal');
    oBubblePin.el.style.zIndex = '6'; sBubblePin.el.style.zIndex = '6';   // a balloon is never drawn behind a scene label
  }
  const sBalSide = () => { const r = stat.obj.position.x > 0; sbub.classList.toggle('ry-bal--br', r); sbub.classList.toggle('ry-bal--bl', !r); };
  // lean: keep a balloon inside the play view; its tail slides back the other way, so it still points at the speaker
  function keepInView(pn, inner) {
    if (!pn || !pn.shown || pn.el.style.display === 'none') return;
    const v = S.view.getBoundingClientRect(); if (!v.width) return;
    const r = inner.getBoundingClientRect(), off = pn.o.offset || (pn.o.offset = [0, 0]);
    if (pn.baseX == null) pn.baseX = off[0];
    const cur = off[0] - pn.baseX, natL = r.left - cur, natR = r.right - cur, pad = 8;
    let dx = 0;
    if (natR > v.right - pad) dx = v.right - pad - natR;
    if (natL + dx < v.left + pad) dx = v.left + pad - natL;
    dx = Math.round(dx);
    if (dx !== cur) { pn.o.offset = [pn.baseX + dx, off[1]]; inner.style.setProperty('--tail', `${Math.max(-(r.width - 70), Math.min(r.width - 70, -dx))}px`); }
  }
  const topEl = document.createElement('div'); topEl.className = 's25-pill s25-pill--big s25-pill--read ry-top';
  if (!S.lean) S.view.appendChild(topEl);              // lean: the key hints are gone (the key bar says it); the goal is the instruction line

  // ── the tile meshes (one instanced mesh per kind; ≤ 24 tiles) ──
  const MT = 24;
  const slabs = S.instanced(S.geo.box(1, 0.3, 1, 0.08), S.mat('#ffffff'), MT, { colors: true });
  const cableO = S.instanced(S.geo.box(1, 0.15, 0.22), S.mat(INK), 80);
  const cableC = S.instanced(S.geo.box(1, 0.17, 0.11), S.mat('#ff6a13'), 80);
  const puffs = S.instanced(S.geo.sphere(0.26, 10), S.mat('#ffffff'), 90, { colors: true });
  const glass = S.instanced(S.geo.box(1, 0.6, 0.86, 0.1), S.mat('#d8f6ff', { transparent: true, opacity: 0.42 }), MT);
  const rails = S.instanced(S.geo.box(1, 0.08, 0.1), S.mat('#ffffff'), MT * 2);
  const beams = S.instanced(S.geo.box(1, 0.16, 0.16), S.mat('#fff3b8', { basic: true }), MT);
  const bars = S.instanced(S.geo.cyl(0.24, 0.24, 1, 12), S.mat('#ffffff'), MT, { colors: true });
  const walls = S.instanced(S.geo.box(0.5, 1.8, 1.7, 0.06), S.mat('#d9b98a'), 4);
  const flaps = S.instanced(S.geo.box(0.95, 0.14, 0.9, 0.05), S.mat('#e8112d'), 4);
  const plugs = S.instanced(S.geo.box(0.42, 0.3, 0.6, 0.06), S.mat('#c5c9ce'), 4);
  const dash = S.instanced(S.geo.box(0.34, 0.06, 0.1), S.mat('#39c8ff', { basic: true }), 160);
  const cursorM = S.instanced(S.geo.box(1, 0.06, 0.12), S.mat('#35dc8a', { basic: true }), 4);
  const MAXC = 70;
  const critBody = S.instanced(S.geo.sphere(0.2, 12), S.mat('#ffffff'), MAXC, { colors: true });
  const critTuft = S.instanced(S.geo.cone(0.07, 0.2, 5), S.mat('#ff6a13'), MAXC);
  const whites = S.instanced(S.geo.sphere(0.12, 8), S.mat('#ffffff', { basic: true }), MAXC * 2 + 8);
  const pupils = S.instanced(S.geo.sphere(0.07, 6), S.mat(INK, { basic: true }), MAXC * 2 + 8);
  const cloud = S.instanced(S.geo.sphere(0.5, 10), S.mat('#ffe3c2', { transparent: true, opacity: 0.55 }), 8);
  // the bundle: one glowing toon ball with a soft halo (never labelled electricity)
  const bundleMat = S.mat('#ffe566', { basic: true }).clone(); mine.push(bundleMat);
  const bundle = new T.Mesh(S.geo.sphere(0.42, 16), bundleMat); S.scene.add(bundle); bundle.visible = false;
  const haloMat = S.mat('#ffe566', { basic: true, transparent: true, opacity: 0.3 }).clone(); mine.push(haloMat);
  const halo = new T.Mesh(S.geo.sphere(0.75, 16), haloMat); S.scene.add(halo); halo.visible = false;
  const bundlePin = S.pin('', () => V3(G.bundle.x, G.bundle.y + 0.95, G.bundle.z), { cls: 's25-pill ry-bundle', anchor: 'bottom', html: true }); bundlePin.show(false);

  // ── the ENERGY LEDGER: four clear jars on a shelf, blocks that hop jar to jar (no numbers, ever) ──
  S.box(LED.x[3] - LED.x[0] + 2.2, 0.36, 2.0, { r: 0.12, color: '#3f444b', at: [(LED.x[0] + LED.x[3]) / 2, 0.18, LED.z] });
  S.box(LED.x[3] - LED.x[0] + 2.2, 0.5, 0.24, { r: 0.08, color: '#ff6a13', at: [(LED.x[0] + LED.x[3]) / 2, 0.55, LED.z - 1.0] });
  const jars = S.instanced(S.geo.cyl(0.82, 0.82, 1.75, 20), S.mat('#ffffff', { transparent: true, opacity: 0.34 }), 4, { colors: true });
  const lids = S.instanced(S.geo.cyl(0.86, 0.86, 0.14, 20), S.mat('#ffffff'), 4, { colors: true });
  const blockM = S.instanced(S.geo.box(0.42, 0.36, 0.42, 0.05), S.mat('#ffffff'), NB, { colors: true });
  const wisps = S.instanced(S.geo.sphere(0.16, 8), S.mat('#ff9450', { transparent: true, opacity: 0.6 }), 8);
  for (let j = 0; j < 4; j++) lids.set(j, LED.x[j], 2.18, LED.z, 1, 1, 1, 0, j === 3 ? '#ff9450' : '#ffffff');
  lids.count(4); lids.commit();
  const JAR_WORD = ['STORE', 'MOVING', 'ARRIVED', 'SPREAD OUT'];
  // (lean: each jar's word sits on the shelf's front edge under that jar, the ledger's name just under the shelf)
  const jarPins = JAR_WORD.map((w, j) => (LEAN
    ? S.pin(w, V3(LED.x[j], 0.2, LED.z + 1.0), { cls: `ry-jar ry-jar--q${j === 3 ? ' is-spread' : ''}`, anchor: 'center' })
    : S.pin(w, V3(LED.x[j], 0.04, LED.z + 1.05), { cls: `s25-pill ry-jar${j === 3 ? ' is-spread' : ''}`, anchor: 'top', get offset() { return [0, (LED.x[1] - LED.x[0]) * (G.ppuL || 50) < STAGGER && j % 2 ? 32 : 0]; } })));
  // lean: the jars are the ledger; their four words are painted quietly on the shelf's front edge, no name strip under it
  if (!LEAN) S.pin('ENERGY LEDGER<small>every block is somewhere</small>', V3((LED.x[0] + LED.x[3]) / 2, 0.04, LED.z + 1.05), { cls: 's25-pill ry-ledger', anchor: 'top', html: true, get offset() { return [0, LEAN ? 16 : (LED.x[1] - LED.x[0]) * (G.ppuL || 50) < STAGGER ? 74 : 42]; } });
  const blk = Array.from({ length: NB }, (_, k) => ({ jar: -1, x: LED.x[0], y: -2, z: LED.z, tx: LED.x[0], ty: -2, tz: LED.z, hop: 0, delay: 0, k }));

  // ── message ring (finale + hum bench): the Makey Makey's own loop, off to the side, never on the track ──
  const ring = S.group({ at: [RING.x, 0, RING.z] }); ring.visible = false;
  const ringDash = S.instanced(S.geo.box(0.34, 0.08, 0.12), S.mat('#39c8ff', { basic: true }), 20, { parent: ring, colors: true });
  for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; ringDash.set(k, Math.cos(a) * RING.r, 0.25, Math.sin(a) * RING.r * 0.75, 1, 1, 1, -a + Math.PI / 2, '#39c8ff'); }
  ringDash.count(20); ringDash.commit();
  { // the four on the ring: the board, the leaf, you, EARTH
    const at = (a) => [Math.cos(a) * RING.r, 0, Math.sin(a) * RING.r * 0.75];
    const b = at(Math.PI * 1.1); S.box(0.9, 0.22, 0.6, { r: 0.08, color: '#e8112d', parent: ring, at: [b[0], 0.3, b[2]] }); S.cyl(0.16, 0.16, 0.06, { color: '#ffffff', parent: ring, at: [b[0] - 0.18, 0.43, b[2]], seg: 10 });
    const l = at(Math.PI * 1.6); S.sphere(0.36, { color: '#cdf5dc', parent: ring, at: [l[0], 0.34, l[2]], seg: 12 }).scale.set(1, 0.25, 0.7);
    const y = at(Math.PI * 0.1); S.sphere(0.3, { color: '#ff9450', parent: ring, at: [y[0], 0.42, y[2]], seg: 12 }).scale.set(1, 0.8, 0.8);
    const e = at(Math.PI * 0.6); S.box(0.9, 0.16, 0.24, { r: 0.05, color: '#5f5f6b', parent: ring, at: [e[0], 0.3, e[2]] });
  }
  const ringPin = S.pin('<b>MESSAGE</b> board · leaf · you · EARTH', V3(RING.x, 0.1, RING.z + RING.r * 0.75 + 0.5), { cls: 's25-pill ry-ring', anchor: 'top', html: true }); ringPin.show(false);
  const notePin = S.pin('SPACE is down', () => (G.note ? V3(G.note.x, G.note.y, G.note.z) : V3(0, -9, 0)), { cls: 's25-pill ry-note', anchor: 'top', offset: [0, 10] }); notePin.show(false);   // playtest 3: hangs BELOW its point, so it stacks under the device's "current → …" chip

  // ── props (stores, devices, targets, not-stores): toy groups, built once per id and reused ──
  const pool = new Map();
  function prop(id) {
    const list = pool.get(id) || []; pool.set(id, list);
    let p = list.find((q) => !q.used);
    if (!p) { p = buildProp(id); list.push(p); }
    p.used = true; p.g.visible = true; p.act = 0; p.work = 0; p.shake = 0;
    return p;
  }
  function freeProps() { for (const list of pool.values()) for (const p of list) { p.used = false; p.g.visible = false; } }
  function glowMat(c) { const m = S.mat(c).clone(); mine.push(m); return m; }
  function buildProp(id) {
    const g = S.group(); const p = { g, id, h: 2, parts: {} };
    const P_ = p.parts;
    const mesh = (geo, m, at, parent = g) => { const x = new T.Mesh(geo, m); x.position.set(...at); parent.add(x); return x; };
    switch (id) {
      case 'battery': case 'laptop': {
        S.cyl(0.6, 0.6, 1.7, { color: id === 'laptop' ? '#8ec640' : '#ff6a13', parent: g, at: [0, 1.15, 0], seg: 18 });
        S.cyl(0.62, 0.62, 0.55, { color: INK, parent: g, at: [0, 0.5, 0], seg: 18 });
        S.cyl(0.24, 0.24, 0.26, { color: '#e3e6ec', parent: g, at: [0, 2.12, 0], seg: 12 });
        if (id === 'laptop') { S.box(0.95, 0.07, 0.62, { color: '#c5c9ce', parent: g, at: [0, 0.82, 0.78] }); const sc = S.box(0.95, 0.6, 0.06, { color: '#1a9fd6', parent: g, at: [0, 1.12, 0.5] }); sc.rotation.x = -0.25; }
        else { S.box(0.36, 0.1, 0.06, { color: '#ffffff', parent: g, at: [0, 1.5, 0.6] }); S.box(0.1, 0.36, 0.06, { color: '#ffffff', parent: g, at: [0, 1.5, 0.6] }); }
        p.h = 2.3; break;
      }
      case 'sun': {
        S.cyl(0.1, 0.14, 1.4, { color: '#3f444b', parent: g, at: [0, 0.9, 0], seg: 8 });
        P_.core = S.sphere(0.72, { color: '#ffd21a', parent: g, at: [0, 2.0, 0], seg: 18 });
        const rg = S.group({ parent: g, at: [0, 2.0, 0.15] });
        const rays = S.instanced(S.geo.cone(0.24, 0.7, 6), S.mat('#ff6a13'), 8, { parent: rg });
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; rays.set(k, Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0, 1, 1, 1, 0, null, 0, a - Math.PI / 2); }
        rays.count(8); rays.commit(); P_.rays = rg;
        p.h = 3.2; break;
      }
      case 'spring': {
        const tg = new T.TorusGeometry(0.42, 0.09, 6, 18); mine.push(tg);
        const coils = S.instanced(tg, S.mat('#c5c9ce'), 6, { parent: g });
        for (let k = 0; k < 6; k++) coils.set(k, 0, 0.5 + k * 0.22, 0, 1, 1, 1, 0, null, Math.PI / 2);
        coils.count(6); coils.commit(); P_.coils = coils;
        S.box(1.2, 0.2, 1.2, { r: 0.06, color: '#3f444b', parent: g, at: [0, 0.4, 0] });
        const key = S.group({ parent: g, at: [0.55, 1.1, 0] }); P_.key = key;
        S.box(0.5, 0.12, 0.12, { color: '#ffd21a', parent: key, at: [0.25, 0, 0] });
        S.box(0.12, 0.5, 0.12, { color: '#ffd21a', parent: key, at: [0.5, 0, 0] });
        p.h = 2.0; break;
      }
      case 'banana': {
        const segs = S.instanced(S.geo.sphere(0.26, 10), S.mat('#ffe566'), 5, { parent: g });
        for (let k = 0; k < 5; k++) { const a = -0.9 + k * 0.45; segs.set(k, Math.sin(a) * 0.75, 0.75 + (1 - Math.cos(a)) * 0.5, 0, 1.1, 0.95, 0.95); }
        segs.count(5); segs.commit();
        S.cyl(0.07, 0.09, 0.22, { color: '#6b4a1e', parent: g, at: [-0.62, 1.12, 0], seg: 6 }).rotation.z = 0.7;
        p.h = 1.6; break;
      }
      case 'leaf': {
        S.sphere(0.6, { color: '#cdf5dc', parent: g, at: [0, 0.6, 0], seg: 14 }).scale.set(1.1, 0.16, 0.7);
        S.box(0.9, 0.05, 0.07, { color: '#6f757c', parent: g, at: [0, 0.68, 0] }).rotation.y = 0.5;
        p.h = 1.1; break;
      }
      case 'hand': {
        S.sphere(0.42, { color: '#ff9450', parent: g, at: [0, 0.75, 0], seg: 12 }).scale.set(1, 0.55, 0.8);
        const fingers = S.instanced(S.geo.cyl(0.09, 0.1, 0.55, 8), S.mat('#ff9450'), 5, { parent: g });
        [[-0.27, 0.42, 0.15], [-0.09, 0.47, 0.25], [0.09, 0.46, 0.26], [0.26, 0.42, 0.2]].forEach(([x, , z], k) => fingers.set(k, x, 0.98, z - 0.15, 1, 1, 1, 0, null, -0.2));
        fingers.set(4, -0.45, 0.78, 0.1, 1, 0.8, 1, 0, null, 0, 1.1);
        fingers.count(5); fingers.commit();
        p.h = 1.4; break;
      }
      case 'speaker': {
        S.box(1.1, 1.25, 0.85, { r: 0.12, color: '#3f444b', parent: g, at: [0, 0.95, 0] });
        const cone = S.cyl(0.24, 0.46, 0.22, { color: '#c5c9ce', parent: g, at: [0, 0.9, 0.46], seg: 16 }); cone.rotation.x = Math.PI / 2; P_.cone = cone;
        S.sphere(0.16, { color: '#5f5f6b', parent: g, at: [0, 0.9, 0.58], seg: 10 });
        P_.knob = S.cyl(0.14, 0.14, 0.14, { color: '#e8112d', parent: g, at: [0.36, 1.65, 0.2], seg: 10 });
        p.h = 1.9; break;
      }
      case 'lamp': {
        S.cyl(0.32, 0.4, 0.5, { color: '#5f5f6b', parent: g, at: [0, 0.55, 0], seg: 12 });
        P_.bulbM = glowMat('#fff3b8');
        P_.bulb = mesh(S.geo.sphere(0.5, 16), P_.bulbM, [0, 1.3, 0]);
        S.box(0.06, 0.3, 0.06, { color: '#d94a00', parent: g, at: [0, 1.3, 0] });
        p.h = 1.9; break;
      }
      case 'solar': {
        S.cyl(0.08, 0.1, 0.9, { color: '#3f444b', parent: g, at: [0, 0.75, 0], seg: 8 });
        const pan = S.group({ parent: g, at: [0, 1.25, 0] }); pan.rotation.x = -0.75;
        S.box(1.4, 0.1, 1.0, { r: 0.03, color: '#ffffff', parent: pan, at: [0, 0, 0] });
        P_.cellM = glowMat('#1a9fd6');
        mesh(S.geo.box(1.28, 0.06, 0.88), P_.cellM, [0, 0.05, 0], pan);
        S.box(0.04, 0.08, 0.9, { color: '#ffffff', parent: pan, at: [-0.21, 0.06, 0] }); S.box(0.04, 0.08, 0.9, { color: '#ffffff', parent: pan, at: [0.21, 0.06, 0] });
        p.h = 1.9; break;
      }
      case 'heater': {
        S.box(1.15, 1.15, 0.6, { r: 0.12, color: '#fff8f6', parent: g, at: [0, 0.9, 0] });
        P_.coilM = glowMat('#b80c22');
        for (let k = 0; k < 3; k++) { const c = mesh(S.geo.cyl(0.07, 0.07, 0.85, 8), P_.coilM, [0, 0.62 + k * 0.28, 0.32]); c.rotation.z = Math.PI / 2; }
        p.h = 1.7; break;
      }
      case 'dynamo': {
        const body = S.cyl(0.46, 0.46, 1.0, { color: '#e8112d', parent: g, at: [0, 0.85, 0], seg: 16 }); body.rotation.z = Math.PI / 2;
        S.cyl(0.5, 0.5, 0.12, { color: '#3f444b', parent: g, at: [-0.5, 0.85, 0], seg: 16 }).rotation.z = Math.PI / 2;
        const crank = S.group({ parent: g, at: [0.6, 0.85, 0] }); P_.crank = crank;
        S.box(0.1, 0.62, 0.12, { color: '#ffd21a', parent: crank, at: [0, 0.28, 0] });
        S.cyl(0.08, 0.08, 0.36, { color: '#ffd21a', parent: crank, at: [0.12, 0.56, 0], seg: 8 }).rotation.z = Math.PI / 2;
        p.h = 1.7; break;
      }
      case 'computer': {
        S.box(1.4, 0.1, 1.0, { r: 0.03, color: '#c5c9ce', parent: g, at: [0, 0.4, 0.1] });
        S.box(1.2, 0.03, 0.6, { color: '#9ea3a8', parent: g, at: [0, 0.46, 0.18] });
        const scr = S.group({ parent: g, at: [0, 0.42, -0.4] }); scr.rotation.x = -0.22;
        S.box(1.4, 0.95, 0.08, { r: 0.03, color: '#c5c9ce', parent: scr, at: [0, 0.48, 0] });
        P_.scrM = glowMat('#3f444b');
        mesh(S.geo.box(1.22, 0.78, 0.04), P_.scrM, [0, 0.48, 0.05], scr);
        P_.knob = S.cyl(0.13, 0.13, 0.12, { color: '#e8112d', parent: g, at: [0.55, 0.5, 0.45], seg: 10 });
        p.h = 1.5; break;
      }
      case 'fern-food': case 'fern': {
        S.cyl(0.5, 0.38, 0.7, { color: '#c4643a', parent: g, at: [0, 0.65, 0], seg: 14 });
        S.cyl(0.52, 0.52, 0.1, { color: '#6b3a22', parent: g, at: [0, 1.0, 0], seg: 14 });
        const fr = S.instanced(S.geo.cone(0.16, 1.1, 6), S.mat('#35dc8a'), 7, { parent: g });
        P_.fronds = fr; P_.nFr = 7;
        p.h = 2.4; break;
      }
      case 'lamp-post': {
        S.cyl(0.11, 0.15, 2.8, { color: '#3f444b', parent: g, at: [0, 1.7, 0], seg: 8 });
        S.cyl(0.4, 0.5, 0.26, { color: '#3f444b', parent: g, at: [0, 3.25, 0], seg: 12 });
        P_.bulbM = glowMat('#d8f6ff');
        P_.bulb = mesh(S.geo.sphere(0.38, 14), P_.bulbM, [0, 2.95, 0]);
        p.h = 3.5; break;
      }
      case 'doorbell': {
        S.box(1.0, 1.3, 0.3, { r: 0.1, color: '#ffffff', parent: g, at: [0, 1.0, 0] });
        S.cyl(0.18, 0.18, 0.14, { color: '#e8112d', parent: g, at: [0, 0.75, 0.18], seg: 12 }).rotation.x = Math.PI / 2;
        const bell = S.group({ parent: g, at: [0, 1.95, 0] }); P_.bell = bell;
        S.sphere(0.42, { color: '#ffd21a', parent: bell, at: [0, 0, 0], seg: 14, sy: 0.85 });
        S.sphere(0.1, { color: '#e0a400', parent: bell, at: [0, -0.36, 0], seg: 8 });
        p.h = 2.5; break;
      }
      case 'drum': {
        S.cyl(0.78, 0.7, 0.95, { color: '#ff5068', parent: g, at: [0, 0.78, 0], seg: 20 });
        S.cyl(0.82, 0.82, 0.08, { color: '#ffffff', parent: g, at: [0, 1.28, 0], seg: 20 });
        S.cyl(0.84, 0.84, 0.1, { color: '#e8112d', parent: g, at: [0, 1.24, 0], seg: 20 });
        const gr = S.instanced(S.geo.box(0.17, 0.1, 0.09, 0.03), S.mat('#fff3b8'), 16, { parent: g });
        P_.grains = gr; p.h = 1.7; break;
      }
      case 'mug': {
        S.cyl(0.52, 0.48, 0.95, { color: '#35dc8a', parent: g, at: [0, 0.8, 0], seg: 18 });
        S.cyl(0.46, 0.46, 0.06, { color: '#7a4a2a', parent: g, at: [0, 1.22, 0], seg: 18 });
        const tg = new T.TorusGeometry(0.26, 0.07, 6, 12); mine.push(tg);
        mesh(tg, S.mat('#35dc8a'), [0.55, 0.85, 0]);
        const st = S.instanced(S.geo.sphere(0.2, 8), S.mat('#ffffff', { transparent: true, opacity: 0.7 }), 4, { parent: g });
        P_.steam = st; p.h = 1.6; break;
      }
      case 'snail': {
        const sn = S.group({ parent: g }); P_.snail = sn;
        S.sphere(0.5, { color: '#ff6a13', parent: sn, at: [-0.1, 0.95, 0], seg: 14 });
        S.sphere(0.25, { color: '#ffd21a', parent: sn, at: [-0.1, 0.98, 0.32], seg: 10 });
        S.sphere(0.32, { color: '#d9c28f', parent: sn, at: [0.15, 0.55, 0], seg: 12 }).scale.set(2.1, 0.7, 0.9);
        S.cyl(0.04, 0.04, 0.4, { color: '#d9c28f', parent: sn, at: [0.68, 0.85, 0.08], seg: 6 }).rotation.z = -0.4;
        S.sphere(0.08, { color: INK, parent: sn, at: [0.77, 1.05, 0.08], seg: 6 });
        p.h = 1.6; break;
      }
      default: {
        S.box(1, 1, 1, { r: 0.12, color: '#9be7ff', parent: g, at: [0, 0.8, 0] });
        p.h = 1.4;
      }
    }
    return p;
  }

  let run_ = 0, alive = true;
  const pz = () => G.P;
  /** How long a lean balloon stays up (game ms): long enough to read it twice. */
  function balMs(t) { return Math.min(6500, 2600 + String(t || '').length * 55); }
  function say(text, mood, ms) {
    if (S.lean) {
      // lean: one voice at a time (S.voice); the balloon's tail points down at Ohm
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) S.voice.hide('ohm');
      else S.voice.say('ohm', { on: () => { sayEl.textContent = t; oBubblePin.show(true); bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new'); },
        off: () => oBubblePin.show(false) }, Math.max(ms || 0, balMs(t)));
      if (mood) setMood(mood);
      if (text) hud.describe(text);
      return;
    }
    sayEl.textContent = text || '';
    bubble.style.display = text ? '' : 'none';
    bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new');
    if (mood) setMood(mood);
    if (text) { hud.describe(text); if (kit.settings.readAloud) sfx.say(text); }
    const my = ++G.sayN;
    if (ms) kit.after(ms, () => { if (G.sayN === my) bubble.style.display = 'none'; });
  }
  function setMood(m, hold = 2.6) { ohm.setMood(m); G.mood = hold; }
  function staticSay(text, ms = 3200) {
    if (S.lean) {
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) S.voice.hide('static');
      else S.voice.say('static', { on: () => { sSayEl.textContent = t; sBalSide(); sBubblePin.show(true); }, off: () => sBubblePin.show(false) }, Math.max(ms, balMs(t)));
      return;
    }
    sSayEl.textContent = text || ''; sBubblePin.show(!!text);
    if (text) { const my = ++G.sSay; kit.after(ms, () => { if (G.sSay === my) sBubblePin.show(false); }); }
  }
  const relayPins = [];
  function addPin(content, target, o) { const pn = S.pin(content, target, o); relayPins.push(pn); return pn; }
  function chip(text, pos, ms = 2400, cls = '') { const pn = S.pin(text, pos, { cls: `s25-pill ry-chip ${cls}`, anchor: 'bottom' }); kit.after(ms, () => pn.remove()); return pn; }
  const K = (n) => `<span class="s25-key">${n}</span>`;
  /** A Static line only the default screen shows (lean: one voice; Ohm's line already says it). */
  function dStaticSay(text, ms) { if (!S.lean) staticSay(text, ms); }

  // ── lean: the one instruction line (the goal, never the keys) and the keys under the game ──
  /** The question sentence of an ask ("Light can't ride AIR. Run it anyway. Where …?" → its last question). */
  function askSplit(ask) {
    const s = String(ask || '').match(/[^.!?]+[.!?]+/g) || [String(ask || '')];
    if (s.length < 2) return { story: '', q: String(ask || '').trim() };
    return { story: s.slice(0, -1).map((x) => x.trim()).join(' '), q: s[s.length - 1].trim() };
  }
  /** "the fern" / "Ohm's fern": a target's name in a sentence. */
  function theName(id) {
    const l = label(id);
    return /'S /.test(l) ? l.toLowerCase().replace(/^ohm/, 'Ohm') : `the ${lower(l)}`;
  }
  const targetOfRow = (row) => (row ? row.track[row.track.length - 1] : null);
  /** The goal right now, in plain words; null keeps the line as it is (a card, a run or the after beat has the floor). */
  function goalNow() {
    const P = pz(), ph = G.phase;
    if (G.afterWait) return G.afterLine || null;
    if (ph === 'mk-ends') return 'Pick a store and a target.';
    if (ph === 'mk-len') return 'How long is your relay?';
    if (ph === 'mk-tiles') return 'Lay tiles. Leave a gap for a friend.';
    if (!P || ph === 'cards' || ph === 'boot' || ph === 'done' || ph === 'run' || ph === 'anim') return null;
    if (G.toy) return 'Change tiles and run. Find a bonk!';
    const d = P.def, t = P.type, row = rowOf(P);
    const tgt = targetOfRow(row), ti = tgt ? tileInfo(tgt, C) : null;
    const getTo = ti && ti.role === 'target' ? `Get ${KIND_WORD[ti.needs] || ti.needs} to ${theName(tgt)}.` : 'Get the energy to the target.';
    if (ph === 'choose') {
      if (t === 'bench') { const st = d.steps[P.step] || {}; return askSplit(st.ask).q; }
      if (P.stage === 'predict' && d.predict) return askSplit(d.predict.ask).q;
      return askSplit(d.ask).q;
    }
    if (ph === 'route') return `Pick a route to ${theName(tgt)}.`;
    if (ph === 'bench') { const st = d.steps[P.step] || {}; return /volume/i.test(st.say || '') ? 'Turn up the volume. Hold your leaf again.' : 'Hold your leaf. Watch your real rice!'; }
    if (G.remixPlaying) return 'Fill your friend\'s gaps. Then run it.';
    if (d.guided) return 'Light up the lamp post!';
    if (t === 'mismatch') return P.stage === 'fix' ? `Swap the ${lower(label(row.tmpl[P.cursor] || ''))} so ${theName(tgt)} works.`.replace('swap the _d', 'swap the device') : 'Run it anyway. Watch the jars.';
    if (t === 'ledger' || t === 'chain') return 'Run it. Watch the energy jars.';
    if (t === 'noStore') return 'Hold your leaf. Does the lamp light?';
    if (t === 'volume') return P.vols.size ? 'Turn up the speaker. Then hold again.' : 'Hold your leaf. Listen to the hum.';
    if (d.finale) return 'Find the real store. Make the rice dance!';
    if (row && row.track.includes('KEY')) return 'Hold your leaf to close the gate.';
    if (t === 'route' && row && !row.open.size) return getTo;
    return getTo;
  }
  function leanAsk() {
    if (!S.lean) return;
    const g = goalNow();
    if (g == null) return;
    G.askText = g;
    S.instruct(g, { read: () => sfx.say(g) });
  }
  function topSet(P) { if (!S.lean) topEl.innerHTML = topText(P); else leanAsk(); }
  /** Lean: a card has the floor: no stale goal, balloon or hint key behind it. */
  function leanQuiet() { if (S.lean) { S.instruct(''); S.voice.clear(); S.hintKey(false); G.askText = ''; railLean(); } }
  /** The tile id that ↑ (d = 1) or ↓ (d = -1) would put in slot i (the same list cycleTile walks). */
  function tileOpts(P, row, i) {
    let opts = slotOptions(markerOf(row, i), C, P.def);
    const ex = P.exclude.get(i); if (ex) opts = opts.filter((x) => !ex.has(x));
    if (kit.settings.easyInput) {
      const f = fits(row.track.map((id, k) => (k === i ? markerOf(row, i) : id)), i, C, { ...P.def, slotTypes: { [i]: markerOf(row, i) } });
      const easy = opts.filter((x) => x != null && f.includes(x));
      if (easy.length) opts = easy;
    }
    return opts;
  }
  function nextOpt(P, row, i, d) {
    const opts = tileOpts(P, row, i);
    const cur = isOpen(row.track[i]) ? null : row.track[i];
    let k = opts.indexOf(cur);
    if (k < 0) k = d > 0 ? -1 : 0;
    return opts[(k + d + opts.length) % opts.length];
  }
  const keyWord = (id) => (id == null ? 'EMPTY' : KEY_WORD[id] || label(id));
  const keyPic = (id) => (id == null ? 'empty' : KEY_PICS[id] ? id : null);
  /** Lean: the keys for this moment. Keys that do nothing now leave the bar or fade (never dashed); a run only dims it. */
  function railLean() {
    if (!S.lean) return;
    const P = pz(), ph = G.phase;
    const wait = ph === 'run' || ph === 'anim';
    if (railEl) railEl.classList.toggle('ry-wait', wait && !G.afterWait);
    const A = ['left', 'up', 'down', 'right'];
    if (G.afterWait) {
      for (const k of A) railSet(k, k.toUpperCase(), null, { hide: true });
      railSet('space', 'NEXT', 'next'); railSet('click', 'CLICK', null, { hide: true });
      S.hintKey(false); return;
    }
    if (ph === 'mk-ends' || ph === 'mk-len' || ph === 'mk-tiles') {
      if (ph === 'mk-ends') { railSet('left', 'STORE', null); railSet('right', 'TARGET', null); }
      else if (ph === 'mk-len') { railSet('left', 'FEWER', null); railSet('right', 'MORE', null); }
      else { railSet('left', 'LEFT', null); railSet('right', 'RIGHT', null); }
      railSet('up', ph === 'mk-len' ? 'UP' : 'CHANGE', null, { hide: ph === 'mk-len' }); railSet('down', 'DOWN', null, { hide: true });
      railSet('space', 'GAP', 'gap', { hide: ph !== 'mk-tiles' });
      railSet('click', ph === 'mk-tiles' ? 'CHECK' : 'NEXT', ph === 'mk-tiles' ? 'check' : 'next');
      S.hintKey(false); return;
    }
    const row = rowOf(P);
    const spaceBtn = railBtn('space'); if (spaceBtn) spaceBtn.classList.remove('ry-live');
    if (!P || ph === 'cards' || ph === 'done' || ph === 'boot') {
      // a card has the floor: only its SPACE key stays on the bar
      for (const k of A) railSet(k, k.toUpperCase(), null, { hide: true });
      railSet('space', 'NEXT', 'next'); railSet('click', 'CLICK', null, { hide: true });
      S.hintKey(false); return;
    }
    if (ph === 'choose') {
      railSet('left', 'BACK', null); railSet('right', 'NEXT', null);
      railSet('up', 'UP', null, { hide: true }); railSet('down', 'DOWN', null, { hide: true });
      railSet('space', 'PICK', 'pick', { off: !!(P && P.locked) }); railSet('click', 'CLICK', null, { hide: true });
    } else if (ph === 'route') {
      railSet('left', 'LEFT', null, { hide: true }); railSet('right', 'RIGHT', null, { hide: true });
      railSet('up', `ROUTE ${(P.rows[0] || {}).key || 'A'}`, null); railSet('down', `ROUTE ${(P.rows[1] || {}).key || 'B'}`, null);
      railSet('space', 'RUN', 'leaf', { hide: true }); railSet('click', 'PICK', 'pick');
    } else if (ph === 'bench' || (ph === 'run' && P && P.type === 'bench')) {
      const knob = P && P.knob >= 0 && /volume/i.test(((P.def.steps || [])[P.step] || {}).say || '');
      railSet('left', 'LEFT', null, { hide: true }); railSet('right', 'RIGHT', null, { hide: true });
      railSet('up', 'LOUDER', 'louder', { hide: !knob }); railSet('down', 'SOFTER', 'softer', { hide: !knob });
      railSet('space', 'HOLD', 'leaf'); railSet('click', 'CLICK', null, { hide: true });
    } else {
      // building (and running): ← → move along the track; ↑ ↓ show the tile they put in this slot; SPACE runs (or holds)
      const guided = !!(P && P.def.guided);
      const w = scriptWait();
      const live = (ph === 'build' || ph === 'toy' || wait) && !!row;
      const gated = row && P && isGatedRow(P, row.track);
      // a built relay (nothing to change, no knob) needs only the leaf: the arrows leave the bar
      const built = row && !row.open.size && P.type !== 'volume';
      railSet('left', 'LEFT', null, { off: !live || (guided && !wait), hide: built });
      railSet('right', 'RIGHT', null, { off: !live || (guided && !wait && !(w && /^at:/.test(w))), hide: built });
      const onKnob = P && P.type === 'volume' && P.cursor === P.knob;
      const openHere = live && row && row.open.has(P.cursor);
      if (onKnob) {
        railSet('up', 'LOUDER', 'louder', { off: G.vol >= 2 }); railSet('down', 'SOFTER', 'softer', { off: G.vol <= 0 });
      } else if (openHere) {
        const up = nextOpt(P, row, P.cursor, 1), dn = nextOpt(P, row, P.cursor, -1);
        railSet('up', keyWord(up), keyPic(up), { off: guided && !(w && /^tile:/.test(w)) });
        railSet('down', keyWord(dn), keyPic(dn), { hide: dn === up || keyWord(dn) === keyWord(up), off: guided });
      } else {
        railSet('up', 'CHANGE', null, { off: !wait, hide: built }); railSet('down', 'DOWN', null, { hide: true });
      }
      railSet('space', gated ? 'HOLD' : 'RUN', 'leaf', { off: !live || (guided && w !== 'run' && !wait) });
      if (wait && gated && spaceBtn) spaceBtn.classList.add('ry-live');   // while the gate waits, the leaf is the one live key
      railSet('click', 'CLICK', null, { hide: true });
    }
    S.hintKey(!!P && !G.toy && !(P.def.guided) && ['build', 'choose', 'route'].includes(ph) && !G.remixPlaying && P.type !== 'bench');
  }
  /** Lean: the beat after a relay (no card after every relay). Resolves when SPACE (or CLICK) NEXT is pressed. */
  function afterBeat(P, n, k) {
    let line = n ? `Relay ${k} of ${n} works!` : 'It works!';
    if (P.type === 'bench') line = 'Hum bench done!';
    else if (P.type === 'noStore') line = 'No store, nothing moves!';
    G.afterWait = true; G.afterAt = kit.time; G.afterLine = line;
    hideTiles(); hideHelp();
    railLean();
    S.instruct(line, { read: () => sfx.say(line), keys: ['space'] }); G.askText = line;
    S.rail.glow('space', true);
    if (P.def.after && !P.saidAfter) say(P.def.after, 'proud');
    return new Promise((resolve) => { G.afterResolve = resolve; });
  }
  /** Lean: keys during the after beat. SPACE / CLICK = next; every other key is swallowed. */
  function afterKey(key) {
    if (!G.afterWait) return false;
    if (kit.time - G.afterAt < 0.6) return true;   // a key mashed at the end of a run does not skip it
    if (key !== 'space' && key !== 'click') return true;
    G.afterWait = false; G.afterLine = '';
    const r = G.afterResolve; G.afterResolve = null;
    S.rail.glow('space', false);
    S.voice.clear();
    railLean();
    sfx.play('menuSelect');
    if (r) r('space');
    return true;
  }

  // ── the track on the floor ──
  // P.rows[r] = { key, z, tmpl (the item's ids), track (ids now; open slots hold their marker), open: Map(i → '_'|'_d'|'_s'), xs, d, tiles: [{prop,…}] }
  function layoutRows(P, defs) {
    freeProps();
    for (const pn of relayPins.splice(0)) pn.remove();
    const maxN = Math.max(...defs.map((r) => r.ids.length));
    const span = TRACK.xr - TRACK.xl;
    const d = Math.min(3.6, span / Math.max(1, maxN - 1));
    const x0 = maxN * d - d > span - 0.01 ? TRACK.xl : (TRACK.xl + TRACK.xr) / 2 - ((maxN - 1) * d) / 2;
    P.rows = defs.map((r) => {
      const row = { key: r.key || '', z: r.z, tmpl: r.ids.slice(), track: r.ids.slice(), open: new Map(), d, xs: r.ids.map((_, i) => x0 + i * d), tiles: [] };
      r.ids.forEach((id, i) => { if (isOpen(id)) row.open.set(i, id || '_'); });
      for (const [i, v] of Object.entries(r.fill || {})) row.track[Number(i)] = v;
      for (const i of r.extraOpen || []) row.open.set(i, r.extraOpen.type || '_');
      return row;
    });
    for (const row of P.rows) buildRow(P, row);
    const w = (maxN - 1) * d + 2.6;
    trayM.scale.set(w, 1, 2.5); trayM.position.set(x0 + ((maxN - 1) * d) / 2, 0.06, P.rows[0].z);
    trayM2.visible = P.rows.length > 1;
    if (P.rows[1]) { trayM2.scale.set(w, 1, 2.5); trayM2.position.set(x0 + ((maxN - 1) * d) / 2, 0.06, P.rows[1].z); }
  }
  const PROP_ROLES = new Set(['store', 'notStore', 'device', 'target']);
  function buildRow(P, row) {
    row.tiles = row.track.map((id, i) => ({ i, prop: null, pin: null, sc: 1, pop: 0 }));
    row.track.forEach((id, i) => setTileProp(P, row, i));
    row.track.forEach((id, i) => {
      const t = row.tiles[i];
      // lean, two routes: the back route's words stand behind it (in front they ran into the front route's props)
      const back = S.lean && P.rows.length > 1 && row === P.rows[0];
      t.pin = addPin('', () => V3(row.xs[i], 0.08, back ? row.z - 1.75 : row.z + 1.1), { cls: 's25-pill ry-tag', anchor: back ? 'bottom' : 'top', html: true,
        get offset() { return [0, !(S.lean && P.rows.length > 1) && row.d * (G.ppu || 40) < 124 && i % 2 ? -36 : 0]; } });   // lean, two routes: no stagger (it ran into the other row)
      updateTag(P, row, i);
    });
    if (P.rows.length > 1) {
      row.flag = addPin('', V3(row.xs[row.xs.length - 1] + row.d * 0.5 + 0.7, 0.3, row.z), { cls: 's25-pill ry-flag', anchor: 'left', html: true });
      updateFlags(P);
    }
  }
  function setTileProp(P, row, i) {
    const t = row.tiles[i]; const id = row.track[i];
    if (t.prop) { t.prop.used = false; t.prop.g.visible = false; t.prop = null; }
    const info = tileInfo(id, C);
    if (!PROP_ROLES.has(info.role)) return;
    const pr = prop(id);
    const s = Math.min(S.lean && P.rows.length > 1 ? 1.0 : 1.3, row.d / 2.0);   // lean: two routes keep their props a size smaller (both rows stay readable)
    pr.g.scale.setScalar(s); pr.g.position.set(row.xs[i], 0.2, row.z); pr.g.rotation.set(0, 0, 0);
    pr.s = s; pr.row = row; pr.i = i;
    t.prop = pr;
  }
  function updateTag(P, row, i) {
    const t = row.tiles[i]; if (!t || !t.pin) return;
    const id = row.track[i], info = tileInfo(id, C);
    const open = row.open.has(i);
    const locked = !open && P.rows.some((r) => r.open.size) && !P.def.prefilled && P.type !== 'maker';
    let cls = 'is-carrier', html = '';
    if (info.role === 'empty') { const s = row.open.get(i) || '_'; cls = 'is-empty'; html = s === '_d' ? 'DEVICE?' : s === '_s' ? 'STORE?' : '? TILE'; }
    else if (info.role === 'carrier' || info.role === 'gate') html = `${ICON[info.like || id] || ''}${esc(info.label)}`;
    else if (info.role === 'wall') { cls = 'is-wall'; html = 'WALL'; }
    else { cls = info.role === 'store' ? 'is-store' : info.role === 'target' ? 'is-target' : info.role === 'notStore' ? 'is-not' : 'is-device'; html = esc(info.label); }
    if (locked && info.role !== 'empty' && !S.lean) html += LOCK;   // lean: no lock icons (a locked tile says so when you try it)
    // lean: an open slot is already a dashed tile with the cursor on it, and ↑ / ↓ show what goes there: no "? TILE" tag.
    // Two routes: the ends and devices are the same pictures on both rows, so only the carriers (what the routes differ by) keep a word.
    if (S.lean && (info.role === 'empty' || (P.rows.length > 1 && PROP_ROLES.has(info.role)))) { t.pin.show(false); return; }
    // a long run of the same carrier gets one word, on its middle tile (the tiles show their shape)
    if (info.role === 'carrier' && !open) {
      let a = i, b = i; while (a > 0 && row.track[a - 1] === id && !row.open.has(a - 1)) a--; while (b < row.track.length - 1 && row.track[b + 1] === id && !row.open.has(b + 1)) b++;
      if (b - a >= 2 && i !== Math.floor((a + b) / 2)) { t.pin.show(false); return; }
    }
    t.pin.show(true);
    const cur = G.phase !== 'route' && P.rows[P.ri] === row && P.cursor === i && ['build', 'toy', 'maker', 'mk-tiles'].includes(G.phase);
    const bad = G.wobble && G.wobble.row === row && G.wobble.i === i;
    t.pin.inner.className = `s25-pill ry-tag ${cls}${cur ? ' is-cur' : ''}${bad ? ' is-bad' : ''}`;
    t.pin.set(html, true);
  }
  function updateTags(P) { if (!P || !P.rows) return; for (const row of P.rows) row.track.forEach((_, i) => updateTag(P, row, i)); }
  function updateFlags(P) {
    if (!P || !P.rows || P.rows.length < 2) return;
    P.rows.forEach((row, r) => {
      if (!row.flag) return;
      const res = P.results && P.results[row.key];
      const blocks = res && res.end === 'arrived' ? `<i>${'■'.repeat(res.ledger.arrived)}</i>` : res ? '<small>dead end</small>' : '';
      row.flag.inner.className = `s25-pill ry-flag${P.ri === r && G.phase === 'route' ? ' is-sel' : ''}`;
      row.flag.set(`${esc(row.key)}${blocks}`, true);
    });
  }
  const rowOf = (P) => (P && P.rows ? P.rows[P.ri || 0] : null);
  const markerOf = (row, i) => row.open.get(i) || '_';

  // ── flow ──
  async function start() {
    const my = ++run_;
    G.phase = 'cards';
    hud.level(0, 0);
    if (isRemix) return remixStart(my);
    const first = levels[0].relays[0];
    if (G.level === 1 && G.ri === 0 && !G.toyDone && first && first.type === 'toy') return toy();
    levelStart(my);
  }
  function newP(def) {
    return { def, type: def.type, rows: null, ri: 0, cursor: 0, runs: 0, firstJudged: false, solved: false, deadEnds: 0, choice: 0, tiles: null,
      locked: false, misses: 0, script: def.guided && Array.isArray(def.script) ? 0 : -1, stage: 'build', exclude: new Map(), results: {}, vols: new Set(), hinted: false };
  }
  function toy() {
    const def = levels[0].relays[0];
    clearRelay();
    G.toy = true; G.toyT = 0; G.toyPresses = 0; G.toyEnding = false;
    const P = G.P = newP({ ...def, prefilled: true });
    const ids = def.track.slice();
    layoutRows(P, [{ ids, z: TRACK.z1 }]);
    for (let i = 1; i < ids.length - 1; i++) if (tileInfo(ids[i], C).role === 'carrier') P.rows[0].open.set(i, '_');
    P.cursor = 1;
    G.phase = 'toy';
    hud.title(`${qTitle} · free play`);
    setStoreLedger(P);
    say(S.lean ? 'A toy yard!' : def.say || 'A toy yard! Change the tiles. Then run it with your leaf.', 'happy');   // lean: the line says what to do (one place)
    railFor(); guideGlow(); updateTags(P); topSet(P);
  }
  async function endToy() {
    const my = run_;
    G.toyEnding = true; G.toy = false; G.toyDone = true; G.phase = 'cards';
    leanQuiet();
    await S.card({ kind: 'toyEnd', kicker: S.lean ? null : `LEVEL 1 OF ${levels.length}`, title: 'Fix the relays!', lines: [levels[0].newIdea || 'Carry energy from a STORE to a TARGET.', { text: 'Makey Makey power is tiny, like 3 AA batteries: not enough to hurt you.', small: true }],
      keys: [{ key: 'space', label: 'LET\'S GO', primary: true }] });
    if (my !== run_) return;
    G.ri = 1;
    levelStart(my, true);
  }
  async function levelStart(my, skipCard) {
    const lv = levels[G.level - 1];
    hud.level(G.level, levels.length);
    hud.title(`${qTitle} · ${lv.name}`);
    G.phase = 'cards';
    G.lv = { first: 0, slots: lv.relays.filter(countsFirstRun).length, hints: 0, wrong: 0 };
    clearRelay();
    const extra = [];
    if (G.level === 4 && C.model && C.model.likeNotLike) extra.push({ text: C.model.likeNotLike, small: true });
    if (G.level === 6 || (G.level === 1 && lv.relays.some((r) => r.type === 'bench'))) extra.push({ text: 'Makey Makey power is tiny, like 3 AA batteries: not enough to hurt you.', small: true });
    if (!skipCard || G.level > 1) {
      leanQuiet();
      await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.level} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || '', ...extra], keys: [{ key: 'space', label: 'PLAY', primary: true }] });
      if (my !== run_) return;
    }
    if (G.ri === 0 && lv.relays[0] && lv.relays[0].type === 'toy') G.ri = 1;
    startRelay();
  }
  function clearRelay() {
    hideHelp(); hideTiles();
    G.runTok++; cancelRide();
    G.running = false; G.humOn = false; humStop();
    G.P = null; G.wobble = null; G.act = {}; G.heat = {}; G.beamTo = {}; G.ripple = null; G.live = []; G.liveT = 0; G.note = null;
    G.bundle.on = false; G.bundle.hidden = false; bundlePin.show(false); notePin.show(false);
    ring.visible = false; ringPin.show(false);
    if (G.knobPin) { G.knobPin.remove(); G.knobPin = null; }
    if (G.scrPin) { G.scrPin.remove(); G.scrPin = null; }
  }
  function startRelay() {
    const lv = levels[G.level - 1];
    const def = lv.relays[G.ri];
    if (!def || (def.spicy && !G.spicyRun)) return levelEnd();
    clearRelay();
    const P = G.P = newP(def);
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.relayHint = false;
    const t = def.type;
    if (t === 'route') {
      const ks = Object.keys(def.routes);
      layoutRows(P, ks.map((k, r) => ({ key: k, ids: def.routes[k], z: r === 0 ? TRACK.zA : TRACK.zB })));
      P.ri = Math.max(0, ks.length - 1);
      G.phase = 'route';
      say(def.story || 'Two ways to go. Which one?', 'happy');
    } else if (t === 'bench') {
      layoutRows(P, [{ ids: ['laptop', 'usb', 'computer', 'wire', 'speaker', 'air', 'drum'], z: TRACK.z1 }]);
      P.knob = 2; P.step = 0; P.repeated = false; P.holdT = 0;
      ring.visible = true; ringPin.show(true);
      benchStep();
    } else {
      const fillMap = {};
      if (t === 'finale' && def.staticStore) { const s = def.track.indexOf('_s'); if (s >= 0) fillMap[s] = def.staticStore; }
      layoutRows(P, [{ ids: def.track, z: TRACK.z1, fill: fillMap }]);
      const row = P.rows[0];
      P.cursor = row.open.size ? Math.min(...row.open.keys()) : 0;
      if (def.guided) P.cursor = 1;
      if (t === 'volume') { P.knob = def.track.indexOf(def.knob); G.vol = 1; }
      if (t === 'finale') { ring.visible = true; ringPin.show(true); P.cursor = 0; }
      if (def.predict) { P.stage = 'predict'; G.phase = 'choose'; showTiles(P, def.predict.choices, { ask: def.predict.ask, answer: def.predict.answer, kind: 'predict' }); say(S.lean ? `${[def.story, askSplit(def.predict.ask).story].filter(Boolean).join(' ')} Predict first!`.trim() : 'Predict first. Then the run decides.', 'puzzled'); }
      else { G.phase = 'build'; say(relaySay(def), 'happy'); }
      if (t === 'noStore') P.cursor = 0;
    }
    setStoreLedger(P);
    if (P.knob >= 0 && (t === 'volume' || t === 'bench')) makeKnobPin(P);
    updateTags(P); updateFlags(P);
    topSet(P);
    railFor(); guideGlow();
    twist(P);
    if (def.story && kit.settings.readAloud && !def.say) sfx.say(def.story);
  }
  function relaySay(def) {
    if (def.guided && def.script) return def.script[0].say;
    if (def.say) return def.say;
    if (def.type === 'ledger' || def.type === 'chain') return S.lean ? (def.story || 'This relay is built. Watch the jars!') : `${def.story || 'A finished relay.'} Run it and watch the ledger.`.trim();
    if (def.type === 'mismatch') return S.lean ? (askSplit(def.ask).story || 'Run it anyway!') : def.ask || 'Run it anyway.';
    if (def.type === 'volume') return 'Hold your leaf to hear it. Then turn up the speaker.';
    return def.story || 'Fill the empty slots. Then run it.';
  }
  function topText(P) {
    if (!P) return '';
    const t = P.type;
    if (G.phase === 'mk-ends') return `<b>RELAY MAKER</b> ${K('←')}${K('→')} store or target, ${K('↑')}${K('↓')} change, ${K('CLICK')} next.`;
    if (G.phase === 'mk-len') return `<b>LENGTH</b> ${K('←')}${K('→')} fewer or more slots, ${K('CLICK')} next.`;
    if (G.phase === 'mk-tiles') return `<b>TILES</b> ${K('↑')}${K('↓')} tile, ${K('SPACE')} gap or fixed, ${K('CLICK')} check.`;
    if (G.toy) return `<b>FREE PLAY</b> ${K('←')}${K('→')} move, ${K('↑')}${K('↓')} tile, ${K('SPACE')} run!`;
    if (G.phase === 'route') return `<b>PICK A ROUTE</b> ${K('↑')}${K('↓')} or ${K('←')}${K('→')} choose, ${K('CLICK')} lock it.`;
    if (G.phase === 'choose') return `<b>${P.stage === 'predict' ? 'PREDICT' : t === 'bench' ? 'LOOK' : 'ASK'}</b> ${K('←')}${K('→')} choose, ${K('SPACE')} pick.`;
    if (G.phase === 'bench') return `<b>HUM BENCH</b> Hold ${K('SPACE')}. Watch your <i>real</i> rice.${P.def.steps && P.def.steps[P.step] && /volume/i.test(P.def.steps[P.step].say || '') ? ` ${K('↑')} turns the knob.` : ''}`;
    if (G.phase === 'run') return P.rows && P.rows.some((r) => r.track.includes('KEY')) || t === 'finale' ? `<b>HOLD</b> ${K('SPACE')} closes the gate.` : '<b>RUN</b> Watch where it goes.';
    if (P.def.guided) return `<b>CARRY IT</b> ${K('→')} move, ${K('↑')} tile, ${K('SPACE')} run.`;
    if (t === 'noStore') return `<b>NO STORE</b> Hold ${K('SPACE')} as long as you like.`;
    if (t === 'volume') return P.vols.size ? `<b>KNOB</b> ${K('→')} to the SPEAKER, ${K('↑')}${K('↓')} volume, hold ${K('SPACE')}.` : `<b>KEY</b> Hold ${K('SPACE')}. Let go. Hold again.`;
    if (P.rows && P.rows.some((r) => r.track.includes('KEY'))) return `<b>KEY</b> Hold ${K('SPACE')}. Let go. Hold again.`;
    if (t === 'finale') return `<b>THE RICE DRUM</b> ${K('↑')}${K('↓')} the store, hold ${K('SPACE')}.`;
    const open = rowOf(P) && rowOf(P).open.size;
    if (!open) return `<b>${t === 'mismatch' ? 'RUN IT ANYWAY' : 'RUN'}</b> Press ${K('SPACE')} and watch the ledger.`;
    return `<b>${G.remixPlaying ? 'FRIEND\'S RELAY' : 'RELAY'}</b> ${K('←')}${K('→')} move, ${K('↑')}${K('↓')} tile, ${K('SPACE')} run.`;
  }
  function railFor() {
    if (S.lean) return railLean();
    const P = pz();
    const build = G.phase === 'build' || G.phase === 'toy';
    const w = scriptWait();
    const guided = P && P.def.guided && w;
    const row = rowOf(P);
    const canTile = build && row && (row.open.size || (P.type === 'volume' && P.vols.size) || P.type === 'bench');
    const maker = G.phase === 'mk-ends' || G.phase === 'mk-len' || G.phase === 'mk-tiles';
    S.rail.off('left', !((build && !guided) || G.phase === 'choose' || G.phase === 'route' || maker || (guided && false)));
    S.rail.off('right', !((build && (!guided || w === 'at:3' || /^at:/.test(w || ''))) || G.phase === 'choose' || G.phase === 'route' || maker));
    S.rail.off('up', !((canTile && (!guided || /^tile:/.test(w || ''))) || G.phase === 'route' || maker || (G.phase === 'bench' && P && P.knob >= 0)));
    S.rail.off('down', !((canTile && !guided) || G.phase === 'route' || maker || (G.phase === 'bench' && P && P.knob >= 0)));
    S.rail.off('space', !((build && (!guided || w === 'run')) || G.phase === 'run' || G.phase === 'bench' || G.phase === 'choose' || G.phase === 'mk-tiles'));
    S.rail.off('click', !(G.phase === 'choose' || G.phase === 'route' || maker));
  }
  function guideGlow() {
    for (const k of ['left', 'right', 'up', 'down', 'space', 'click']) S.rail.glow(k, false);
    const P = pz(); if (!P) return;
    if (G.toy) { S.rail.glow('up', true); S.rail.glow('space', true); return; }
    const w = scriptWait();
    if (w && /^at:/.test(w)) S.rail.glow('right', true);
    if (w && /^tile:/.test(w)) S.rail.glow('up', true);
    if (w === 'run') S.rail.glow('space', true);
    if (G.phase === 'choose') S.rail.glow('space', true);
    if (G.phase === 'route') S.rail.glow('click', true);
    if (G.phase === 'bench') S.rail.glow('space', true);
    if (G.phase === 'build' && !w && rowOf(P) && !rowOf(P).track.some((id, i) => rowOf(P).open.has(i) && isOpen(id))) S.rail.glow('space', true);
  }
  function scriptWait() { const P = pz(); return P && P.script >= 0 && P.def.script[P.script] ? P.def.script[P.script].wait : null; }
  function scriptEvent(evt) {
    const P = pz();
    if (!P || P.script < 0 || scriptWait() !== evt) return;
    P.script++;
    const st = P.def.script[P.script];
    if (st) say(st.say, 'happy'); else P.script = -1;
    railFor(); guideGlow(); topSet(P);
  }
  function scriptCheck() {
    const P = pz(); const w = scriptWait(); if (!w) return;
    const row = rowOf(P);
    if (/^at:/.test(w) && P.cursor === Number(w.slice(3))) scriptEvent(w);
    else if (/^tile:/.test(w) && row && row.track.includes(w.slice(5)) && row.track[P.cursor] === w.slice(5)) scriptEvent(w);
  }
  // a cosmetic twist at the start of each burst (spec §5)
  function twist(P) {
    if (G.remixPlaying || isRemix || G.toy) return;
    const d = P.def;
    const sh = (w, c) => shout(w, V3(-1.5, 3.6, 0), { color: c, size: 48 });
    if (d.finale) { sh('BANANA!', '#ffe566'); kit.after(500, () => { staticSay('Hee hee! I put a BANANA in the store socket!', 4000); stat.hop(0.8); }); return; }
    if (d.spicy) { sh('SPICY!', '#ff5068'); return; }
    if (d.twist === 'wall') { sh('CARDBOARD!', '#d9b98a'); return; }
    if (d.twist === 'airStays') { sh('AIR!', '#d8f6ff'); return; }
    if (d.twist === 'spring') { sh('WOUND UP!', '#35dc8a'); return; }
    if (d.type === 'noStore') { sh('NO STORE!', '#ff5068'); kit.after(400, () => staticSay('I\'ll make it go! I\'m VERY bouncy!', 3500)); return; }
    if (d.type === 'volume') { sh('VOLUME!', '#39c8ff'); return; }
    if (d.type === 'mismatch') { sh('MIX-UP!', '#ff6a13'); return; }
    if (d.type === 'bench') { sh('HUM BENCH!', '#8ec640'); return; }
    if (RM()) return;
    ohm.hop(0.9); sfx.play('menuSelect');
  }

  // ── the ledger ──
  function ledgerTo(l, o = {}) {
    G.led = { ...l };
    const want = [l.store || 0, l.moving || 0, l.arrived || 0, l.spread || 0];
    const have = [0, 0, 0, 0];
    for (const b of blk) if (b.jar >= 0) have[b.jar]++;
    const total = want.reduce((a, b) => a + b, 0);
    if (!total) { for (const b of blk) { b.jar = -1; b.ty = -2; } return; }
    const moves = [];
    if (o.reset || blk.some((b) => b.jar < 0)) {
      // a fresh store: blocks drop into their jars from above
      let k = 0;
      want.forEach((n, j) => { for (let c = 0; c < n; c++) { const b = blk[k++]; b.jar = j; b.y = 3.6 + c * 0.15; b.x = LED.x[j]; b.delay = c * 0.03; if (c % 3 === 2) moves.push({ jar: j, n: c / 3, at: 0.12 + c * 0.03 }); } });
    } else {
      let delay = 0;
      for (let j = 0; j < 4; j++) {
        while (have[j] > want[j]) {
          const to = [0, 1, 2, 3].find((q) => have[q] < want[q]);
          if (to == null) break;
          const b = blk.filter((x) => x.jar === j).sort((a, c) => slotY(c) - slotY(a))[0];
          b.jar = to; b.hop = 1; b.delay = delay;
          if (to >= 2) moves.push({ jar: to, n: have[to], at: delay + 0.12 });        // lands about 120 ms after its hop
          delay += o.slow ? 0.07 : 0.035;
          have[j]--; have[to]++;
        }
      }
    }
    if (!o.quiet) sGlugs(moves, !o.reset && moves.length > 0 && !want[1] && total === NB);
    placeBlocks();
  }
  function slotY(b) { return b.ty; }
  function placeBlocks() {
    const cnt = [0, 0, 0, 0];
    for (const b of blk) {
      if (b.jar < 0) continue;
      const n = cnt[b.jar]++;
      b.tx = LED.x[b.jar] + ((n % 3) - 1) * 0.46; b.ty = 0.62 + Math.floor(n / 3) * 0.4; b.tz = LED.z + ((Math.floor(n / 3) % 2) ? 0.1 : -0.1);
    }
  }
  function setStoreLedger(P) {
    const row = rowOf(P);
    const has = row && tileInfo(row.track[0], C).role === 'store';
    ledgerTo(has ? { store: NB, moving: 0, arrived: 0, spread: 0 } : { store: 0, moving: 0, arrived: 0, spread: 0 }, { reset: true });
  }

  // ── the hum (spec §9): a gentle low tone while SPACE is held on the bench and in the finale; stops at once ──
  const hum = { osc: null, osc2: null, gain: null };
  const humGain = () => [0.05, 0.085, 0.13][G.vol] || 0.085;
  function humStart() {
    if (hum.osc) { try { hum.gain.gain.setTargetAtTime(humGain(), sfx.context.currentTime, 0.05); } catch (_) { /* closed */ } return; }
    const ac = sfx.context, out = sfx.output;
    if (!ac || !out || kit.muted || ac.state !== 'running') return;
    try {
      const g = ac.createGain(); g.gain.value = 0; g.connect(out);
      const o1 = ac.createOscillator(); o1.type = 'sine'; o1.frequency.value = HUM_HZ; o1.connect(g);
      const g2 = ac.createGain(); g2.gain.value = 0.35; g2.connect(g);
      const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = HUM_HZ * 2; o2.connect(g2);
      const t = ac.currentTime;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(humGain(), t + 0.06);
      o1.start(t); o2.start(t);
      hum.osc = o1; hum.osc2 = o2; hum.gain = g; hum.g2 = g2;
    } catch (_) { humStop(); }
  }
  function humStop() {
    if (!hum.osc) return;
    const { osc, osc2, gain, g2 } = hum;
    hum.osc = hum.osc2 = hum.gain = hum.g2 = null;
    try {
      const ac = sfx.context; const t = ac.currentTime;
      gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + 0.025);
      osc.stop(t + 0.04); osc2.stop(t + 0.04);
      setTimeout(() => { try { osc.disconnect(); osc2.disconnect(); gain.disconnect(); g2.disconnect(); } catch (_) { /* gone */ } }, 120);
    } catch (_) { try { osc.stop(); osc2.stop(); gain.disconnect(); } catch (__) { /* gone */ } }
  }
  const offPause = kit.onPause ? kit.onPause((p) => { if (p) humStop(); }) : () => {};

  // ── RUN: the bundle rides the tiles ──
  const holdDown = () => keys.isDown('space');
  function cancelRide() { if (G.ride) { const r = G.ride; G.ride = null; r.res(false); } }
  function rideTo(x, z, dur, gated) {
    return new Promise((res) => { G.ride = { x0: G.bundle.x, z0: G.bundle.z, x1: x, z1: z, k: 0, dur: Math.max(0.05, dur), gated, res }; });
  }
  const tileDur = () => [0.62, 0.42, 0.28][G.vol] || 0.42;
  const isGatedRow = (P, track) => track.includes('KEY') || P.def.gate === 'message' || P.type === 'bench';
  function waitFor(cond, maxMs = 60000) {
    return new Promise((res) => { const t0 = kit.time; const off = S.onFrame(() => { if (!alive || cond() || (kit.time - t0) * 1000 > maxMs) { off(); res(alive && cond()); } }); });
  }
  async function startRun(o = {}) {
    const P = pz(); if (!P || G.running) return null;
    G.changed = false;
    const my = run_, tok = ++G.runTok;
    const live = () => my === run_ && tok === G.runTok && alive;
    const row = o.row || rowOf(P);
    const track = row.track.slice();
    const msg = P.def.gate === 'message' || P.type === 'bench';
    const gated = isGatedRow(P, track);
    const steps = run(track, C, { gateHeld: true, message: msg });
    const end = runEnd(steps);
    G.running = true; G.runRow = row; G.deadNow = false;
    const back = G.phase;
    G.phase = 'run'; topSet(P); railFor(); updateTags(P);
    if (!o.auto) { P.runs++; G.idle = 0; scriptEvent('run'); }
    hideHelp();
    G.live = []; G.liveT = 0; G.act = {}; G.heat = {}; G.beamTo = {};
    for (const r of P.rows) for (const tl of r.tiles) if (tl.prop) tl.prop.act = 0;
    if (G.scrPin) G.scrPin.show(false);
    if (G.wobble && G.wobble.row === row) G.wobble = null;
    if (G.toy) G.toyPresses++;
    hud.caption(caps.run || 'hmmm, the relay hums', 900);
    ohm.squash(0.25); setMood('surprised', 1.5); G.lean = 1;
    // the message ring: holding SPACE sends "SPACE is down" to the COMPUTER (it never touches the energy track)
    if (msg) {
      const ci = track.indexOf('computer');
      const ok = await sendMessage(row, ci, my);
      if (!live()) return null;
      if (!ok) return finishRun(P, my, back, { end: 'released' }, tok, o.auto);
      if (end.end === 'arrived' && track.includes('drum')) G.humOn = true;     // the computer's speaker hums at once
    }
    if (end.end === 'noStore') { await noStoreBeat(P, row, end, my, track); return finishRun(P, my, back, end, tok, o.auto); }
    // a fresh store: 12 blocks, then they leave STORE (faster at HIGH: the knob, never the key)
    ledgerTo(steps[0].ledger, { reset: true });
    const b = G.bundle;
    b.x = row.xs[0]; b.z = row.z; b.y = 1.6; b.kind = steps[0].kind; b.on = true; b.hidden = false; b.sq = 0.4;
    bundlePin.set(`<b>ENERGY</b>${KIND_AS[b.kind] || ''}`, true); bundlePin.show(true);
    const st0 = row.tiles[0].prop; if (st0) st0.work = 1;
    if (P.type === 'volume' || P.type === 'bench') { if (G.vol === 2 && !o.auto) { kit.after(500, () => { if (pz() === P) say(lines.louder, 'proud', 3500); }); } }
    await kit.after(([700, 450, 260][G.vol] || 450) * (msg ? 0.5 : 1));
    if (!live()) return null;
    ledgerTo(steps[1].ledger, { slow: G.vol === 0 });
    sfx.play('whooshUp', { dur: 0.3, gain: 0.8 });          // the energy leaves the STORE
    const gateAt = track.findIndex((id, i) => i > 0 && (id === 'KEY' || (msg && id === 'computer')));
    for (let si = 2; si < steps.length; si++) {
      const s = steps[si];
      const prev = steps[si - 1];
      const info = tileInfo(track[s.at], C);
      const dur = s.end === 'deadEnd' ? tileDur() * 0.55 : tileDur() * (o.auto ? 0.8 : 1) * (msg ? 0.5 : 1);
      // the energy picture on each tile: a ripple through AIR, a bright line down a BEAM, a glow creeping along a BAR
      b.hidden = info.role === 'carrier' && (info.carries === 'sound' || info.carries === 'heat');
      if (!s.end || s.end === 'arrived' || s.end === 'gateOpen') rideSound(track[s.at], info, si - 2, dur);
      if (info.carries === 'sound') G.ripple = { row, i: s.at, k: 0 };
      if (info.carries === 'light' && info.role === 'carrier') G.beamTo[`${row.key}:${s.at}`] = { row, i: s.at, k: 0 };
      if (info.carries === 'heat' && info.role === 'carrier') G.heat[`${row.key}:${s.at}`] = { row, i: s.at, k: 0 };
      if (prev.kind === 'current') markLive(row, s.at);
      const gatedNow = gated && gateAt > 0 && s.at >= gateAt;
      const ok = await rideTo(row.xs[s.at] - (s.end === 'deadEnd' ? row.d * 0.38 : 0), row.z, dur, gatedNow);
      if (!ok || !live()) return null;
      if (s.end) break;
      ledgerTo(s.ledger);
      if (s.ev === 'change') deviceWork(row, s.at, s.from, s.kind);
      b.kind = s.kind;
      bundlePin.set(`<b>ENERGY</b>${KIND_AS[b.kind] || ''}`, true);
    }
    b.hidden = false;
    if (end.end === 'arrived') await arriveBeat(P, row, end, my, gated, track);
    else if (end.end === 'deadEnd') await deadEndBeat(P, row, end, my, track);
    return finishRun(P, my, back, end, tok, o.auto);
  }
  /** Stop a run where it is (the bench lets go): no beat after it. */
  function abortRun(back) {
    G.runTok++; cancelRide();
    G.running = false; G.runRow = null; G.lean = 0; G.humOn = false;
    G.bundle.on = false; bundlePin.show(false); notePin.show(false); G.note = null;
    if (G.phase === 'run') G.phase = back;
  }
  function finishRun(P, my, back, end, tok, auto) {
    if (my !== run_ || pz() !== P || tok !== G.runTok) return null;
    G.running = false; G.runRow = null; G.lean = 0;
    if (G.phase === 'run') G.phase = back === 'run' ? 'build' : back;
    G.bundle.on = false; bundlePin.show(false); G.humOn = false;
    topSet(P); railFor(); guideGlow(); updateTags(P);
    if (!auto) afterRun(P, end);
    return end;
  }
  function rideSound(id, info, si = 0, dur = 0.4) {
    const k = info.role === 'carrier' || info.role === 'gate' ? (info.like || (info.role === 'gate' ? 'wire' : id)) : null;
    sRide(k || (info.role === 'device' ? 'device' : ''), si, dur);
    if (k === 'wire') hud.caption(caps.wire || 'zip, along the wire', 700);
    else if (k === 'air') hud.caption(caps.air || 'brrr, the air shakes', 700);
    else if (k === 'beam') hud.caption(caps.beam || 'shing, a beam of light', 700);
    else if (k === 'bar') hud.caption(caps.bar || 'tsss, the bar warms', 800);
  }
  function markLive(row, i) { G.live.push({ row, i }); }
  function deviceWork(row, i, from, to) {
    const t = row.tiles[i]; if (t && t.prop) { t.prop.work = 1; t.prop.squash = 1; }
    sChange();
    chip(`${from} → ${to}`, V3(row.xs[i], (t && t.prop ? t.prop.h * t.prop.s : 1.5) + 0.6, row.z), 2000).el.style.zIndex = 6;
    S.burst(V3(row.xs[i], 1.4, row.z + 0.3), { count: 8, colors: [BUNDLE_COL[from] || '#fff', BUNDLE_COL[to] || '#fff', '#ffffff'], speed: 2.5, up: 3, size: 0.6, life: 0.5 });
  }
  async function sendMessage(row, ci, my) {
    // the note leaves the ring (only while SPACE is down) and lands on the COMPUTER
    const P = pz();
    if (G.holdChip) { G.holdChip.remove(); G.holdChip = null; }
    G.note = { x: RING.x, y: 1.0, z: RING.z, k: 0 };
    notePin.show(true);
    sfx.play('whooshUp', { dur: 0.5, gain: 0.5 });        // the message note floats from the ring
    const cx = ci >= 0 ? row.xs[ci] : RING.x, cz = row.z;
    const ok = await new Promise((res) => {
      const off = S.onFrame((dt) => {
        if (!alive || my !== run_ || pz() !== P) { off(); res(false); return; }
        if (!holdDown() && !G.botHold) { off(); res(false); return; }
        G.note.k = Math.min(1, G.note.k + dt / 0.6);
        const k = G.note.k;
        G.note.x = RING.x + (cx - RING.x) * k; G.note.z = RING.z + (cz - RING.z) * k; G.note.y = 1.0 + Math.sin(Math.PI * k) * 1.8 + k * 0.9;
        if (k >= 1) { off(); res(true); }
      });
    });
    notePin.show(false); G.note = null;
    if (!ok) return false;
    sfx.play('menuSelect');
    hud.caption('click: "SPACE is down"', 1400);
    if (ci >= 0) { const pr = row.tiles[ci].prop; if (pr) pr.msg = 1.5; }
    if (ci >= 0 && !G.scrPin) G.scrPin = addPin('SPACE is down', V3(row.xs[ci], 1.7, row.z - 0.3), { cls: 's25-pill ry-screen', anchor: 'bottom' });
    if (G.scrPin) G.scrPin.show(true);
    return true;
  }
  async function noStoreBeat(P, row, end, my, track) {
    ledgerTo({ store: 0, moving: 0, arrived: 0, spread: 0 });
    const t0 = tileInfo(track[0], C);
    const ki = track.indexOf('KEY');
    if (t0.role === 'notStore') {
      // the finale's not-store: the message arrives and nothing else happens (the computer has no muscle without its battery)
      const th = t0.label;
      sfx.miss();
      shout('NOTHING!', V3(row.xs[0] + (S.lean ? 2.4 : 0), 3, row.z), { color: '#ff5068', size: 44 });   // lean: clear of Ohm's balloon
      const why = t0.say || fill(lines.notStore, { thing: cap1(lower(th)) });
      if (S.lean && !P.saidNot) staticSay('Heh. My banana didn\'t do it?', 2600);   // lean: Static first, then Ohm says why
      say(S.lean ? `Nothing moved! ${why}` : `${why} The computer got the message. Nothing moved.`, 'puzzled', 6500);
      if (!P.saidNot) { P.saidNot = true; kit.after(1200, () => { if (pz() === P) { dStaticSay('Heh. The banana didn\'t do it?', 2600); stat.hop(0.5); } }); }
      await waitFor(() => !holdDown() && !G.botHold, 8000);
      return;
    }
    // a KEY with no store: Static jumps on it, jumps harder, then sits on it and folds its arms (spec §6.2)
    say(lines.noStore, 'puzzled', 7000);
    sfx.miss();
    if (ki >= 0) {
      const sp = stat.obj.position;
      await kit.tween(sp, { x: row.xs[ki], z: row.z + 0.2 }, RM() ? 10 : 520, 'inOut');
      if (my !== run_) return;
      G.statOnKey = 1;
      for (const [h, ms, w] of [[0.9, 420, 'boing'], [1.6, 520, 'BOING!'], [0.4, 300, 'kssh']]) {
        stat.hop(h, ms); sfx.play('pop', { size: 0.7 + h * 0.3 }); hud.caption(caps.static || 'boing, boing, kssh', 900);
        chip(w, V3(row.xs[ki], 2.8, row.z), 1200);
        await kit.after(ms + 120); if (my !== run_) return;
      }
      stat.setMood('worried'); stat.squash(0.35);
      staticSay('Hmph. I jumped with ALL my fuzz.', 3500);
    }
    const t1 = kit.time;
    let harder = false;
    await waitFor(() => {
      if (!harder && (kit.time - t1) > 3 && (holdDown() || G.botHold)) { harder = true; say(lines.harder, 'happy', 6000); shout('NOTHING!', V3(row.xs[Math.max(0, ki)], 3, row.z), { color: '#9be7ff', size: 40 }); }
      return !holdDown() && !G.botHold && (kit.time - t1) > 0.6;
    }, 12000);
    P.heldNoStore = true;
    stat.setMood('happy'); G.statOnKey = 0;
    kit.tween(stat.obj.position, { x: STATIC_HOME[0], z: STATIC_HOME[2] }, RM() ? 10 : 600, 'inOut');
  }
  const TARGET_FX = {
    'lamp-post': ['LIT!', '#ffe566', 'bell'], doorbell: ['DING-DING!', '#ffd21a', 'bell'], drum: ['TIKKA-TIKKA!', '#ff5068', 'drum'],
    fern: ['IT UNFOLDS!', '#8ec640', 'fern'], mug: ['STEAMY!', '#35dc8a', 'mug'], snail: ['CRAWL!', '#ff6a13', 'fern'],
  };
  async function arriveBeat(P, row, end, my, gated, track) {
    const tid = track[end.at];
    const fx = TARGET_FX[tid] || ['ARRIVED!', '#8ec640', 'bell'];
    ledgerTo(end.ledger);
    G.bundle.on = false; bundlePin.show(false);
    const pr = row.tiles[end.at].prop; if (pr) pr.act = 1;
    G.act[end.at] = 1; G.liveT = 2.5;
    G.jarGlow[2] = 2.2; if (end.ledger.spread) G.jarGlow[3] = 2.2;
    targetSound(tid);
    S.burst(V3(row.xs[end.at], 2.4, row.z), { count: 20, colors: [fx[1], '#ffffff', '#8ec640', '#ffe566'] }); hitStop(60); shake(2);
    shout(fx[0], V3(row.xs[end.at], 3.8, row.z), { color: fx[1], size: 50 });
    const info = tileInfo(tid, C);
    const tName = /'S /.test(info.label) ? info.label.toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : `The ${lower(info.label)}`;
    let ln = fill(lines.arrived.replace(/The \{target\}/, '{tn}'), { tn: tName, target: lower(info.label), kind: info.needs });
    if (end.ledger.spread && (G.level >= 4 || P.type === 'ledger')) ln = S.lean ? `${tName} got its ${info.needs}! The rest spread out as warmth.` : `${ln} ${lines.spread}`;
    if (!P.after2) say(ln, 'proud', 5000);
    if (tid === 'drum') G.humOn = true;
    if (gated) {
      // hold: it stays on (and hums); let go: it stops. Nothing is lost while it waits.
      const t0 = kit.time;
      await waitFor(() => (!holdDown() && !G.botHold) || (kit.time - t0) > 25);
      if (my !== run_) return;
      G.humOn = false; if (pr) pr.act = 0;
      if (P.type === 'relay' || P.type === 'volume') say(lines.gateOpen, 'happy', 4000);
    } else {
      await kit.after(1100);
    }
    G.humOn = false;
  }
  function targetSound(tid) {
    // each target answers in its own voice, then the arrival ding (good)
    if (tid === 'drum') { const c = sfx.engine; for (let q = 0; q < 6; q++) sfx.play('drumHat', { gain: 0.8, at: c && c.now ? c.now + 0.01 + q * 0.08 : undefined }); hud.caption(caps.drum || 'tikka-tikka, the rice dances', 1500); }
    else if (tid === 'doorbell') { sfx.play('bell'); kit.after(260, () => { if (alive) sfx.play('bell', { gain: 0.7 }); }); hud.caption(caps.bell || 'ding-ding, the doorbell', 1500); }
    else if (tid === 'fern' || tid === 'snail') { sfx.play('whooshUp', { dur: 0.45, gain: 0.6 }); hud.caption(tid === 'fern' ? (caps.fern || 'the fern unfolds') : 'the snail crawls on', 1500); }
    else if (tid === 'mug') { voice('steam', 0.5, (E) => E.N({ a: 0.15, d: 0.5, g: 0.04, filt: { type: 'hp', f: 3000 } })); hud.caption(caps.mug || 'steam curls up from the mug', 1500); }
    else { sfx.play('spark'); hud.caption('the lamp lights up', 1300); }
    sfx.play('good');
  }
  async function deadEndBeat(P, row, end, my, track) {
    const i = end.at;
    const pos = V3(row.xs[i] - row.d * 0.3, 1.2, row.z);
    G.deadNow = true;
    if (end.reason === 'wrongDevice') {
      const pr = row.tiles[i].prop; if (pr) pr.shake = 1;
      sSputter();
      S.burst(V3(row.xs[i], 1.6, row.z), { count: 10, colors: ['#5f5f6b', '#c5c9ce', '#ff9450'], speed: 3, up: 3, size: 0.7, life: 0.6 });
      hud.caption('sputter, the device spits it out', 1200);
      await kit.after(350);
      if (my !== run_) return;
      await rideTo(row.xs[i] - row.d * 0.85, row.z, 0.22, false);
    } else if (!RM()) {
      // bonk, like a ball on a window
      sfx.play('bump');                    // (no shake or hit-stop: a dead end is a not-yet, docs §4)
      G.bundle.sq = 1;
      shout('BONK!', V3(row.xs[i], 3, row.z), { color: '#ff5068', size: 46 });
      await rideTo(row.xs[i] - row.d * 0.6, row.z, 0.2, false);
    }
    hud.caption(caps.bonk || 'bonk, a dead end', 900);
    if (my !== run_) return;
    // then it puffs into a little warm cloud
    G.bundle.on = false; bundlePin.show(false);
    G.puff = { x: pos.x, z: pos.z, k: 0 };
    sPuff(); hud.caption(caps.puff || 'fff, a warm puff', 1400);
    if (!S.lean) chip('fff…', V3(pos.x, 2.4, pos.z), 1800, 'is-warm');   // lean: the warm cloud and the caption say it
    S.burst(pos, { count: 14, colors: ['#ff9450', '#ffe3c2', '#ffffff'], speed: 2, up: 2.5, size: 0.9, life: 0.9 });
    ledgerTo(end.ledger, { slow: true });
    G.jarGlow[3] = 3.2;
    G.wobble = { row, i: isOpen(row.tmpl[i]) || row.open.has(i) ? i : prevOpen(row, i) };
    // Static runs into the cloud and warms its paws, very pleased
    if (!G.toy || !G.statWarmT || kit.time - G.statWarmT > 6) {
      G.statWarmT = kit.time;
      const paws = ['Ooh! Warm paws!', 'Toasty!', 'Mmm, cozy puff!'][P.deadEnds % 3];
      G.pawsLine = S.lean ? paws : null;   // lean: Static's joke first (one voice at a time), then Ohm's model line
      // (lean: he stands just behind the track, so no tile word covers his face)
      kit.tween(stat.obj.position, { x: pos.x + 0.6, z: row.z + (S.lean ? -1.5 : 1.6) }, RM() ? 10 : 500, 'inOut').then(() => {
        if (!alive) return;
        stat.hop(0.5); G.warm = 2.6; if (!S.lean) staticSay(paws, 2400);
        kit.after(3200, () => { if (alive && !G.statOnKey) kit.tween(stat.obj.position, { x: STATIC_HOME[0], z: STATIC_HOME[2] }, RM() ? 10 : 700, 'inOut'); });
      });
    }
    // then the model, always
    const info = tileInfo(end.tile, C);
    const kindW = cap1(KIND_WORD[end.kind] || end.kind || 'energy');
    let ln;
    const warm = S.lean ? 'It spread out as warmth.' : lines.spread;   // lean: one balloon, ≤ 12 words
    if (end.reason === 'wall') ln = S.lean ? `Cardboard stops light! ${warm}` : `${lines.wall} ${lines.spread}`;
    else if (end.reason === 'wrongDevice') ln = S.lean ? `The ${lower(info.label)} needs ${info.in}, not ${end.kind}. ${warm}` : `${fill(lines.wrongDevice, { device: lower(info.label), in: info.in, kind: end.kind })} ${warm}`;
    else if (end.reason === 'open') ln = `Open circuit! No wire here. ${S.lean ? warm : 'It spread out right here as a little warmth.'}`;
    else if (end.reason === 'empty') ln = `Bonk! ${kindW} has no tile to ride. ${S.lean ? warm : 'It spread out right here as a little warmth.'}`;
    else if (end.reason === 'wrongTarget') ln = `The ${lower(info.label)} needs ${info.needs}, not ${end.kind}. ${S.lean ? warm : 'It spread out here as a little warmth.'}`;
    else ln = fill(lines.deadEnd, { kind: kindW, tile: info.label || end.tile });
    if (S.lean) {
      // after the BONK shout: Static's two words, then Ohm's model line (queued: one voice at a time)
      const paws = G.pawsLine; G.pawsLine = null;
      kit.after(700, () => { if (pz() !== P || !alive) return; if (paws) staticSay(paws, 1800); say(ln, 'thinking', 7000); });
    } else say(ln, 'thinking', 7000);
    setMood('puzzled', 3);
    await kit.after(900);
  }
  function prevOpen(row, i) { for (let k = i; k >= 0; k--) if (row.open.has(k)) return k; return i; }

  // after a run: count FIRST RUN, then each item's next beat
  function afterRun(P, end) {
    if (!end || !P || pz() !== P) return;
    const e = end.end;
    if (e === 'released') return;
    const counts = countsFirstRun(P.def) && !G.remixPlaying && (P.type !== 'mismatch' || P.stage === 'fix');
    if (counts && !P.firstJudged && e !== 'gateOpen') {
      P.firstJudged = true;
      if (e === 'arrived') { G.firstRuns++; if (G.lv) G.lv.first++; if (!S.lean) { S.hud.set('first', G.firstRuns); S.hud.flash('first'); } }
    }
    if (e === 'deadEnd') {
      P.deadEnds++;
      if (P.deadEnds >= 2 && G.rung === 0 && !P.def.guided && !G.toy) { G.rung = 1; G.rungAt = kit.time; staticPoint(); }
    }
    if (G.toy) { G.phase = 'toy'; topSet(P); railFor(); guideGlow(); return; }
    const t = P.type;
    if (t === 'route') {
      P.results[rowOf(P).key] = end; updateFlags(P);
      if (e !== 'arrived') { G.phase = 'route'; railFor(); guideGlow(); topSet(P); return; }
      return routeCompare(P);
    }
    if (t === 'ledger' || t === 'chain') { if (e === 'arrived') return askNow(P); return; }
    if (t === 'mismatch') {
      if (P.stage === 'build' && e === 'deadEnd') return askNow(P);
      if (P.stage === 'fix' && e === 'arrived') return solved(P);
      return;
    }
    if (t === 'noStore') { if (P.heldNoStore) return solved(P); return; }
    if (t === 'volume') {
      if (e !== 'arrived') return;
      P.vols.add(G.vol);
      if (P.vols.size >= 2 || P.runs >= 4) return askNow(P);
      P.cursor = P.knob; updateKnob(P); updateTags(P);
      say('Now turn up the speaker\'s volume knob. Then hold your leaf again.', 'happy');
      topSet(P); railFor();
      return;
    }
    if (t === 'finale') { if (e === 'arrived') return finaleWin(P); return; }
    if (t === 'bench') return;
    if (e === 'arrived') return solved(P);
  }
  async function routeCompare(P) {
    const my = run_;
    G.phase = 'anim'; railFor(); if (S.lean) { S.instruct('Watch the other route run.'); G.askText = 'Watch the other route run.'; } else topEl.innerHTML = '<b>COMPARE</b> Ohm runs the other route.';
    const other = P.rows.findIndex((r, k) => k !== P.ri && !P.results[r.key]);
    if (other >= 0) {
      await kit.after(900);
      if (my !== run_ || pz() !== P) return;
      say('Now I run the other route. Compare them!', 'happy');
      const keep = P.ri; P.ri = other;
      const orow = P.rows[other];
      // fill its open slots with the right tiles first (the game's own run)
      const sol = solve(orow.tmpl, C, P.def);
      if (sol) for (const [i, v] of Object.entries(sol)) { orow.track[Number(i)] = v; setTileProp(P, orow, Number(i)); }
      updateTags(P);
      await kit.after(700);
      if (my !== run_ || pz() !== P) return;
      const e2 = await startRun({ auto: true, row: orow });
      if (my !== run_ || pz() !== P) return;
      P.results[orow.key] = e2 || runEnd(run(orow.track, C, { gateHeld: true })); P.ri = keep; updateFlags(P);
      await kit.after(900);
      if (my !== run_ || pz() !== P) return;
    }
    if (P.def.ask) return askNow(P);
    solved(P);
  }
  function askNow(P) {
    const def = P.def;
    P.stage = 'ask';
    G.phase = 'choose';
    showTiles(P, def.choices || [], { ask: def.ask, answer: def.answer, kind: 'ask' });
    if (S.lean) { const st = askSplit(def.ask).story; if (st) say(st, 'puzzled'); }   // lean: the question is the line, the story Ohm's balloon
    topSet(P); railFor(); guideGlow();
    if (kit.settings.readAloud && def.ask) sfx.say(def.ask);
  }

  async function solved(P) {
    if (P.solved) return;
    P.solved = true;
    const my = run_;
    G.phase = 'cards';
    hideHelp();
    if (P.def.scored !== false && !G.remixPlaying) { G.relays++; S.hud.set('relays', G.relays); S.hud.flash('relays'); }
    sfx.play('great'); hitStop(60); shake(3);
    await kit.after(600);
    if (my !== run_) return;
    if (G.remixPlaying) return remixSolved();
    nextAfter(P);
  }
  async function nextAfter(P, extra) {
    const my = run_;
    const lv = levels[G.level - 1];
    G.phase = 'cards';
    if (S.lean && !P.def.spicy) {
      // lean (docs/design/11: no modal after every relay): the target stays lit and the jars stay full; Ohm says the after
      // line in his balloon; the line says which relay works; SPACE NEXT on the key bar goes on
      const all = lv.relays.filter((r) => r.type !== 'toy' && !r.spicy);
      await afterBeat(P, all.length, all.indexOf(P.def) + 1);
      if (my !== run_) return;
      G.ri++;
      const nx = lv.relays[G.ri];
      if (nx && !nx.spicy) return startRelay();
      return levelEnd();
    }
    const L = [P.def.after || ''];
    if (extra) L.push({ text: extra, small: true });
    if (P.guessText) L.push({ text: P.guessText, small: true });
    const n = lv.relays.filter((r) => r.type !== 'toy' && !r.spicy).length, k = lv.relays.filter((r) => r.type !== 'toy' && !r.spicy).indexOf(P.def) + 1;
    // playtest 2: titles true to energy (kit.praise() can say "Everything is a key", which is start-03's idea)
    const ENERGY_PRAISE = ['It arrived!', 'Energy delivered!', 'It made it all the way!', 'Store to target!', 'The relay works!'];
    G.praiseN = (G.praiseN || 0) + 1;
    await S.card({ kind: 'after', kicker: P.def.spicy ? (S.lean ? null : 'SPICY') : `RELAY ${Math.max(1, k)} OF ${n}`, title: ENERGY_PRAISE[(G.praiseN - 1) % ENERGY_PRAISE.length], lines: L, keys: [{ key: 'space', label: 'NEXT', primary: true }] });
    if (my !== run_) return;
    if (P.def.spicy) { G.spicyRun = false; return finish(true); }
    G.ri++;
    const next = lv.relays[G.ri];
    if (next && !next.spicy) return startRelay();
    levelEnd();
  }
  async function levelEnd() {
    const my = run_;
    const lv = levels[G.level - 1];
    ctx.progress(G.level / levels.length, `level ${G.level} done`);
    lightLamp(G.level - 1);
    if (G.level >= levels.length) return finish();
    const s = G.lv || { first: 0, slots: 0, hints: 0, wrong: 0 };
    const stars = 1 + (s.first >= s.slots ? 1 : 0) + (s.hints === 0 && s.wrong === 0 ? 1 : 0);
    clearRelay();
    leanQuiet();
    // lean: the level's numbers ride on the card as chips (RELAYS, FIRST RUN), not as a sentence
    if (S.lean) S.hud.set('first', s.slots ? `${s.first} OF ${s.slots}` : null);
    await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.level} DONE`, title: lv.name, stars: [stars, 3],
      lines: S.lean ? [lv.newIdea || ''] : [lv.newIdea || '', { text: s.slots ? `Ran on the first RUN: ${s.first} of ${s.slots}. A district lamp warms up.` : 'A district lamp warms up.', small: true }],
      keys: [{ key: 'space', label: 'NEXT LEVEL', primary: true }] });
    if (my !== run_) return;
    G.level++; G.ri = 0;
    levelStart(my);
  }
  function lightLamp(k) {
    if (k < 0 || k > 5) return;
    G.lamps = Math.max(G.lamps, k + 1);
    S.hud.set('lamps', `${G.lamps}/6`); S.hud.flash('lamps');
    kit.tween(G.lampsLit, { [k]: 1 }, 700, 'out');
    if (!LEAN) S.burst(V3(LAMP_X(k), 4 * LAMP_S, LAMP_Z + 0.5), { count: 16, colors: ['#ffe566', '#ffffff', '#ff6a13'] });
  }
  async function finaleWin(P) {
    const my = run_;
    G.phase = 'cards';
    sfx.play('great'); kit.after(300, () => { if (alive) sfx.play('bell'); });
    hud.caption(LEAN ? 'the rice dances' : 'the whole district lights up', 1800);
    for (let k = 0; k < 6; k++) kit.after(k * 140, () => { if (alive) { G.lamps = 6; S.hud.set('lamps', '6/6'); kit.tween(G.lampsLit, { [k]: 1 }, 500, 'out'); if (!LEAN) S.burst(V3(LAMP_X(k), 4 * LAMP_S, LAMP_Z + 0.5), { count: 12, colors: ['#ffe566', '#ff5068', '#35dc8a'] }); } });
    shout('THE RICE DANCES!', V3(0, 4.5, 0), { color: '#ffe566', size: 50 }); shake(4);
    staticSay('My banana was a bridge, not a store! Hee!', 3000);
    G.relays++; S.hud.set('relays', G.relays);
    await kit.after(1900);
    if (my !== run_) return;
    G.lastAfter = P.def.after || '';
    finish();
  }
  async function finish(fromSpicy) {
    const my = run_;
    const stars = starsFor(G.firstRuns, G.spreadRight, C);
    G.phase = 'done';
    clearRelay();
    ctx.progress(1, 'the rice drum ran');
    if (!G.completed) {
      G.completed = true;
      ctx.complete({ stars, data: { firstRuns: G.firstRuns, spreadRight: G.spreadRight } });
    }
    setMood('proud', 10);
    leanQuiet();
    if (S.lean) { const sl = firstRunSlots(C); S.hud.set('first', sl ? `${Math.min(G.firstRuns, sl)} OF ${sl}` : null); }
    const spicy = levels[levels.length - 1].relays.find((p) => p.spicy);
    const k = await S.card({ kind: 'finish', kicker: S.lean ? '' : 'ENERGY ON THE MOVE', title: S.lean ? 'The rice dances!' : 'The district is lit!', stars: [stars, 3],
      lines: [S.lean ? firstSentence(G.lastAfter || 'Nothing vanishes.') : G.lastAfter || 'The battery is the muscle. The loop is the messenger. Nothing vanishes.',   // lean: two short things (docs/design/12)
        { text: stars < 3 ? (stars < 2 ? 'Next star: more relays that run on the first RUN.' : 'Third star: say where the rest went, every time, before a hint.') : 'Every star! Store, carriers, target, and every last bit.', small: true }],
      keys: (spicy && !fromSpicy ? [{ key: 'space', label: 'SPICY: SUN TO SNAIL', primary: true }] : []).concat([{ key: S.lean && (!spicy || fromSpicy) ? 'space' : 'down', label: 'PLAY AGAIN', primary: !spicy || fromSpicy }]) });   // lean: the main button wears SPACE (docs/design/12)
    if (my !== run_ || !alive) return;
    if (k === 'space' && spicy && !fromSpicy) { G.ri = levels[levels.length - 1].relays.indexOf(spicy); G.level = levels.length; G.spicyRun = true; return startRelay(); }
    restart();
  }
  function restart() {
    G.level = 1; G.ri = 0; G.relays = 0; G.firstRuns = 0; G.spreadRight = true; G.spicyRun = false; G.lamps = 0;
    G.lampsLit.fill(0);
    S.hud.set('relays', 0); S.hud.set('first', S.lean ? null : 0); S.hud.set('lamps', '0/6');
    G.toyDone = true;
    start();
  }

  // ── choices (predict, ask, bench observe) ──
  let tilesWrap = null;
  function showTiles(P, labels, o = {}) {
    hideTiles();
    tilesWrap = document.createElement('div'); tilesWrap.className = 'ry-choices';
    const long = labels.some((c) => String(c).length > 26);
    tilesWrap.style.gridTemplateColumns = `repeat(${long && labels.length > 2 ? 1 : labels.length}, auto)`;
    if (o.ask && !S.lean) { const a = document.createElement('div'); a.className = 's25-pill ry-ask'; a.textContent = o.ask; tilesWrap.appendChild(a); }
    labels.forEach((l, i) => { const d = document.createElement('div'); d.className = 'ry-choice'; d.textContent = l; d.dataset.tile = i; tilesWrap.appendChild(d); });
    S.view.appendChild(tilesWrap);
    P.tiles = { n: labels.length, answer: o.answer, kind: o.kind || 'ask', observe: !!o.observe, x: new Set() };
    P.choice = 0; P.locked = false;
    updateTiles();
  }
  function hideTiles() { if (tilesWrap) { tilesWrap.remove(); tilesWrap = null; } }
  function updateTiles() {
    const P = pz(); if (!tilesWrap || !P || !P.tiles) return;
    for (const d of tilesWrap.querySelectorAll('.ry-choice')) { const i = Number(d.dataset.tile); d.classList.toggle('is-sel', i === P.choice); d.classList.toggle('is-x', P.tiles.x.has(i)); }
  }
  async function choosePick() {
    const P = pz(); if (!P || !P.tiles || P.locked) return;
    const my = run_;
    const kind = P.tiles.kind;
    P.locked = true; sfx.play('latchOn');
    if (kind === 'bench') return benchAnswer(P);
    if (kind === 'predict') {
      const q = P.def.predict;
      const guess = q.choices[P.choice];
      const right = P.choice === q.answer;
      hideTiles();
      say(S.lean ? 'Got it! Now the run decides.' : `You said: “${guess}” Now the run decides.`, 'surprised');
      P.guessText = `You said: ${guess} The run said: ${q.choices[q.answer]}`;
      P.predRight = right;
      await kit.after(900);
      if (my !== run_ || pz() !== P) return;
      if (P.type === 'relay' && rowOf(P).open.size) {
        // the model: Ohm tries the device you asked about, and the run decides
        const row = rowOf(P);
        const slot = [...row.open.keys()][0];
        const demo = Object.keys(C.devices || {}).find((k) => /solar/i.test(k) && /solar/i.test(q.ask)) || null;
        if (demo) {
          row.track[slot] = demo; setTileProp(P, row, slot); updateTags(P);
          G.phase = 'anim';
          await kit.after(500);
          await startRun({ auto: true });
          if (my !== run_ || pz() !== P) return;
          row.track[slot] = markerOf(row, slot); setTileProp(P, row, slot);
          G.wobble = null;
        }
        say(S.lean ? `${right ? 'You called it!' : 'A surprise!'} Now fill the slot yourself.` : right ? `${lines.predictRight} Now fill the slot yourself.` : `${lines.predictSurprise} Now fill the slot yourself.`, right ? 'proud' : 'surprised', 6000);
      } else say(S.lean ? `${right ? 'You called it!' : 'Hmm, a surprise?'} Hold your leaf and see.` : `${right ? lines.predictRight : lines.predictSurprise} Hold your leaf and see.`, right ? 'proud' : 'surprised', 6000);
      P.stage = 'build'; G.phase = 'build';
      updateTags(P); topSet(P); railFor(); guideGlow();
      return;
    }
    // ask: scored
    const j = judgeChoice({ answer: P.tiles.answer }, P.choice);
    const spreadQ = P.type === 'ledger' || P.type === 'mismatch';
    if (j.right) {
      if (spreadQ && (P.misses || P.hinted)) G.spreadRight = false;
      sfx.play('good', { streak: 2 }); shake(2); shout('YES!', V3(-1.5, 3.4, 0), { color: '#8ec640', size: 52 });
      S.burst(V3(-1.5, 2, 2), { count: 20, colors: ['#8ec640', '#ffe566', '#ffffff'] });
      hideTiles();
      if (P.type === 'mismatch') {
        const sw = lower(label(P.def.track[Number(Object.keys(P.def.answer2)[0])]));
        say(S.lean ? `Yes! It spread out as warmth. Now swap the ${sw}.` : `${lines.spread} Now fix it: swap the ${sw}.`, 'proud', 6000);
        await kit.after(1200);
        if (my !== run_ || pz() !== P) return;
        const row = rowOf(P);
        for (const k of Object.keys(P.def.answer2)) { const i = Number(k); row.open.set(i, tileInfo(row.track[i], C).role === 'device' ? '_d' : '_'); P.cursor = i; }
        P.stage = 'fix'; G.phase = 'build'; G.wobble = { row, i: P.cursor };
        updateTags(P); topSet(P); railFor(); guideGlow();
        shout('FIX IT!', V3(row.xs[P.cursor], 3.4, row.z), { color: '#35dc8a', size: 44 });
        return;
      }
      if (!S.lean || !P.def.after) say(P.def.after || lines.predictRight, 'proud', 5000);   // lean: the after beat says it
      P.after2 = true;
      await kit.after(1400);
      if (my !== run_ || pz() !== P) return;
      return solved(P);
    }
    P.misses++; P.locked = false;
    if (G.lv) G.lv.wrong++;
    if (spreadQ) G.spreadRight = false;
    sfx.miss();
    P.tiles.x.add(P.choice);
    const pickW = (P.def.choices || [])[P.choice] || '';
    if (/used up|gone|disappears|vanish/i.test(pickW)) { say('Every block is still in a jar. Look at SPREAD OUT!', 'thinking', 6000); G.jarGlow[3] = 3; }
    else if (/battery/i.test(pickW)) { say('Energy rides one way. Look: nothing went back into STORE.', 'thinking', 6000); G.jarGlow[0] = 3; }
    else if (/harder|longer/i.test(pickW)) { say(lines.harder, 'thinking', 6000); }
    else if (/long route|same/i.test(pickW)) { say('Count the blocks on each flag. Every tile spreads some.', 'thinking', 6000); }
    else say('Look at the jars again. Where are the blocks now?', 'puzzled', 5000);
    dStaticSay('Hmm! Look again.', 1800);
    P.choice = [...Array(P.tiles.n).keys()].find((i) => !P.tiles.x.has(i)) ?? 0;
    updateTiles();
  }

  // ── the hum bench (level 1) ──
  function benchStep() {
    const P = pz(); if (!P) return;
    const st = P.def.steps[P.step];
    if (!st) return benchDone(P);
    hideTiles();
    if (st.ask) {
      G.phase = 'choose';
      showTiles(P, st.choices, { ask: st.ask, answer: st.answer, kind: 'bench', observe: !!st.observe });
      say('Look at your real rice drum. What did you see?', 'puzzled');
      S.rail.glow('click', true);
    } else {
      G.phase = 'bench'; P.holdT = 0; P.held = false;
      say(st.say || P.def.say, 'happy');
      if (/volume/i.test(st.say || '')) { P.cursor = P.knob; G.vol = Math.min(2, G.vol); updateKnob(P); }
    }
    topSet(P); railFor(); guideGlow(); updateTags(P);
  }
  async function benchAnswer(P) {
    const my = run_;
    const st = P.def.steps[P.step];
    const j = judgeChoice(st, P.choice);
    hideTiles();
    if (!j.match && !P.repeated) {
      P.repeated = true;
      say(lines.testTwice || 'Test it twice.', 'surprised', 4500);
      shout('TEST IT TWICE!', V3(-1.5, 3.4, 0), { color: '#35dc8a', size: 44 });
      await kit.after(1400);
      if (my !== run_ || pz() !== P) return;
      P.step = Math.max(0, P.step - 1);
      return benchStep();
    }
    P.repeated = false;
    sfx.play('good');
    say(j.match ? lines.predictRight : (P.step >= 3 ? 'Turning the knob up made the rice jump higher.' : 'Pressing harder changes nothing. The key only says yes.'), 'proud', 4500);
    await kit.after(1500);
    if (my !== run_ || pz() !== P) return;
    P.step++;
    benchStep();
  }
  function benchDone(P) { hideTiles(); G.phase = 'cards'; if (!S.lean) say(P.def.after || '', 'proud', 5000); solved(P); }   // lean: the after beat says it
  function benchHoldTick(dt) {
    const P = pz(); if (!P || P.type !== 'bench' || !(G.phase === 'bench' || (G.phase === 'run' && P.held))) return;
    const down = holdDown() || G.botHold;
    if (down && !P.held) { P.held = true; P.holdT = 0; if (!G.running) startRun({ auto: true }); }
    if (down) P.holdT += dt;
    if (!down && P.held) {
      P.held = false;
      abortRun('bench');
      if (P.holdT >= 1.2) { P.step++; G.phase = 'cards'; kit.after(500, () => { if (pz() === P) benchStep(); }); }
      else { notePin.show(false); G.holdChip = chip('Hold it a bit longer', V3(RING.x, 2.2, RING.z), 1400); }   // playtest 3: the next note clears it (no pill over pill)
    }
  }

  // ── the volume knob (on the computer or the speaker) ──
  function makeKnobPin(P) {
    if (G.knobPin) G.knobPin.remove();
    const row = rowOf(P);
    G.knobPin = S.pin('', () => { const pr = row.tiles[P.knob] && row.tiles[P.knob].prop; return V3(row.xs[P.knob], (pr ? pr.h * pr.s : 1.6) + 0.7, row.z); }, { cls: 's25-pill ry-knob', anchor: 'bottom', html: true,
      get offset() { return [0, S.lean && G.scrPin && G.scrPin.shown ? -34 : 0]; } });   // lean: above the computer's SPACE IS DOWN screen
    updateKnob(P);
  }
  function updateKnob(P) {
    if (!G.knobPin) return;
    const bars = ['▮▯▯', '▮▮▯', '▮▮▮'][G.vol];
    G.knobPin.inner.className = `s25-pill ry-knob${P.cursor === P.knob && (G.phase === 'build' || G.phase === 'bench') ? ' is-cur' : ''}`;
    G.knobPin.set(`VOLUME<i>${bars}</i>${VOL[G.vol]}`, true);
  }
  function turnKnob(P, d) {
    const v = Math.max(0, Math.min(2, G.vol + d));
    if (v === G.vol) { sfx.play('bump'); chip(d > 0 ? 'Already HIGH' : 'Already LOW', V3(rowOf(P).xs[P.knob], 3, rowOf(P).z), 1200); return; }
    G.vol = v; updateKnob(P); railLean();
    sfx.play('tick'); sfx.play('count', { i: 2 + v * 2 }); hud.caption(`click: the volume knob turns to ${VOL[v]}`, 1000);
    const pr = rowOf(P).tiles[P.knob].prop; if (pr) pr.squash = 0.6;
    if (hum.osc) humStart();
  }

  // ── input ──
  const canAct = () => !S.cardOpen && !kit.cards.open && alive && !['cards', 'done', 'boot', 'anim'].includes(G.phase);
  function onDir(dx, dy) {
    if (afterKey(dx < 0 ? 'left' : dx > 0 ? 'right' : dy < 0 ? 'up' : 'down')) return;
    const P = pz(); if (!P || !canAct()) return;
    G.idle = 0;
    if (G.phase === 'run') { sfx.play('tick'); return; }
    if (G.phase === 'choose') {
      if (P.locked || !P.tiles) { sfx.play('tick'); return; }
      const d = dx || dy;
      P.choice = (P.choice + d + P.tiles.n) % P.tiles.n; updateTiles(); sfx.play('menuMove', { i: P.choice * 2 + 1 }); return;
    }
    if (G.phase === 'route') { const d = dx || dy; P.ri = S.lean && dy ? (dy < 0 ? 0 : P.rows.length - 1) : (P.ri + d + P.rows.length) % P.rows.length; updateFlags(P); sfx.play('menuMove', { i: P.ri * 3 }); hud.caption(`route ${P.rows[P.ri].key}`, 700); return; }   // lean: ↑ the back route, ↓ the front one
    if (G.phase === 'mk-ends' || G.phase === 'mk-len' || G.phase === 'mk-tiles') return makerDir(dx, dy);
    if (G.phase === 'bench') { if (dy && P.knob >= 0) return turnKnob(P, -dy); sfx.play('tick'); return; }
    if (G.phase !== 'build' && G.phase !== 'toy') return;
    const row = rowOf(P);
    if (dx) {
      const w = scriptWait();
      if (w && !/^at:/.test(w)) { sfx.play('tick'); chip(/^tile:/.test(w) ? 'Change this tile' : 'Run it now!', V3(row.xs[P.cursor], 2.6, row.z), 1200); return; }
      if (P.def.guided && dx < 0) { sfx.play('tick'); return; }
      const n = P.cursor + dx;
      if (n < 0 || n >= row.track.length) { sfx.play('bump'); return; }
      P.cursor = n; G.curPop = 1;                         // (the kit plays the arrow's note)
      if (G.toy) G.toyPresses++;
      updateTags(P); updateKnob(P); scriptCheck(); railLean();
      return;
    }
    // up / down: change the slot's tile (UP = next kind)
    const changed = () => { if (G.phase === 'build') G.changed = true; };      // the finish nudge: the relay changed since its last RUN
    if (P.type === 'volume' && P.cursor === P.knob) { changed(); return turnKnob(P, -dy); }
    const w = scriptWait();
    if (w && !/^tile:/.test(w)) { sfx.play('tick'); chip(/^at:/.test(w) ? 'Move right first' : 'Run it now!', V3(row.xs[P.cursor], 2.6, row.z), 1200); return; }
    if (!row.open.has(P.cursor)) {
      sfx.play('bump');
      const t = row.tiles[P.cursor]; if (t) t.pop = -0.6;
      chip(P.def.prefilled || !row.open.size ? 'This relay is built. Run it!' : 'This tile is locked', V3(row.xs[P.cursor], 2.6, row.z), 1300);
      return;
    }
    changed();
    cycleTile(P, row, P.cursor, -dy);
  }
  function cycleTile(P, row, i, d) {
    let opts = slotOptions(markerOf(row, i), C, P.def);
    const ex = P.exclude.get(i); if (ex) opts = opts.filter((x) => !ex.has(x));
    if (kit.settings.easyInput) {
      const f = fits(row.track.map((id, k) => (k < i ? id : k === i ? markerOf(row, i) : id)), i, C, { ...P.def, slotTypes: { [i]: markerOf(row, i) } });
      const easy = opts.filter((x) => x != null && f.includes(x));
      if (easy.length) opts = easy;
    }
    const cur = isOpen(row.track[i]) ? null : row.track[i];
    let k = opts.indexOf(cur);
    if (k < 0) k = d > 0 ? -1 : 0;
    const nx = opts[(k + d + opts.length) % opts.length];
    row.track[i] = nx == null ? markerOf(row, i) : nx;
    setTileProp(P, row, i);
    const t = row.tiles[i]; if (t) t.pop = 1;
    if (G.wobble && G.wobble.row === row && G.wobble.i === i) G.wobble = null;
    const info = tileInfo(row.track[i], C);
    if (info.role === 'empty') sfx.play('pop', { size: 0.8 }); else sfx.play('place', { gain: 0.7 });   // a tile clacks into the slot
    hud.caption(info.role === 'empty' ? 'pop, the slot is empty' : `clack, ${lower(info.label)} tile`, 800);
    S.burst(V3(row.xs[i], 0.8, row.z), { count: 6, colors: ['#ffffff', BUNDLE_COL[info.carries || info.out || info.in] || '#9be7ff'], speed: 2, up: 2.4, size: 0.5, life: 0.4 });
    if (G.toy) G.toyPresses++;
    if (i === 0) setStoreLedger(P);
    G.idle = 0;
    updateTags(P); scriptCheck(); guideGlow(); railLean();
  }
  function onSpace() {
    if (afterKey('space')) return;
    const P = pz(); if (!P || !canAct()) return;
    G.idle = 0;
    if (G.phase === 'choose') return choosePick();
    if (G.phase === 'mk-tiles') return makerGap();
    if (G.phase === 'bench') return;          // the hold is read each frame
    if (G.phase === 'build' || G.phase === 'toy') {
      const w = scriptWait();
      if (w && w !== 'run') { sfx.play('tick'); chip(/^at:/.test(w) ? 'Move right first' : 'Change the tile first', V3(rowOf(P).xs[P.cursor], 2.6, rowOf(P).z), 1200); return; }
      startRun();
    }
  }
  function onClick() {
    if (afterKey('click')) return;
    const P = pz(); if (!P || !canAct()) return;
    G.idle = 0;
    if (G.phase === 'choose') return choosePick();
    if (G.phase === 'route') {
      sfx.play('menuSelect'); G.phase = 'build';
      const row = rowOf(P);
      P.cursor = row.open.size ? Math.min(...row.open.keys()) : 0;
      shout(`ROUTE ${row.key}!`, V3(row.xs[0] + 2, 3, row.z), { color: '#35dc8a', size: 44 });
      say(row.open.size ? 'Fill the gap. Then run it!' : 'Run it with your leaf!', 'happy');
      updateFlags(P); updateTags(P); topSet(P); railFor(); guideGlow();
      return;
    }
    if (G.phase === 'mk-ends' || G.phase === 'mk-len' || G.phase === 'mk-tiles') return makerNext();
    if (G.phase === 'build' || G.phase === 'toy') { sfx.play('tick'); chip('Your leaf runs it', V3(rowOf(P).xs[P.cursor], 2.6, rowOf(P).z), 1200); }
  }
  const offs = [
    keys.on(['left', 'a'], () => onDir(-1, 0)), keys.on(['right', 'd'], () => onDir(1, 0)),
    keys.on(['up', 'w'], () => onDir(0, -1)), keys.on(['down', 's'], () => onDir(0, 1)),
    keys.on('space', onSpace), keys.on('click', onClick), keys.on('f', onHint),
    // finish nudge: a changed relay waits for RUN (never says whether it carries the energy)
    // (not while a guided step still waits for something other than RUN: SPACE is turned back then)
    S.rail.nudge('space', () => G.phase === 'build' && !G.toy && !G.running && !!G.changed && !(scriptWait() && scriptWait() !== 'run')),
  ];

  // ── hints (F): Static's four rungs (spec §7) ──
  let arrowPin = null;
  function hintType(P) {
    const d = P.def;
    if (P.type === 'noStore' || P.type === 'volume' || d.finale || (P.rows && P.rows.some((r) => r.track.includes('KEY')))) return 'gate';
    if (P.type === 'ledger' || P.type === 'chain' || (P.type === 'mismatch' && P.stage !== 'fix') || G.phase === 'choose') return 'ledger';
    const row = rowOf(P);
    if (row && [...row.open.values()].includes('_d')) return 'device';
    return 'relay';
  }
  function solutionOf(P) {
    const row = rowOf(P); if (!row) return null;
    if (P.def.answer2 && P.stage === 'fix') return P.def.answer2;
    if (P.def.answer) { const a = {}; for (const [k, v] of Object.entries(P.def.answer)) if (k !== 'route') a[k] = v; if (Object.keys(a).length) return a; }
    return solve(row.tmpl.map((id, i) => (row.open.has(i) ? markerOf(row, i) : row.track[i])), C, P.def);
  }
  function hintSlot(P) {
    const row = rowOf(P); const sol = solutionOf(P); if (!row || !sol) return null;
    const wrong = Object.keys(sol).map(Number).filter((i) => row.track[i] !== sol[i]).sort((a, b) => a - b);
    return wrong.length ? wrong[0] : null;
  }
  async function staticPoint() {
    const P = pz(); if (!P) return;
    const sp = stat.obj.position;
    const my = G.pointing = (G.pointing || 0) + 1;
    stat.setMood('surprised');
    sfx.play('hint');
    const type = hintType(P);
    const row = rowOf(P);
    let w = null;
    if (type === 'ledger') {
      for (const k of [0.2, 0.5, 0.8]) { if (!row) break; const x = row.xs[0] + (row.xs[row.xs.length - 1] - row.xs[0]) * k; await kit.tween(sp, { x, z: row.z + 1.5 }, 300, 'inOut'); stat.hop(0.5); chip('sniff sniff… warm!', V3(x, 2.3, row.z + 1.5), 1000); }
      w = V3(LED.x[3], 2.9, LED.z); G.jarGlow[3] = 3;
    } else if (type === 'gate' && row) {
      const ki = row.track.indexOf('KEY');
      const i = ki >= 0 ? ki : 0;
      w = V3(row.xs[i], 2.2, row.z);
      await kit.tween(sp, { x: row.xs[i] + 0.4, z: row.z + 1.4 }, 520, 'inOut');
      for (let q = 0; q < 2; q++) { stat.hop(0.8); await kit.after(380); }
    } else if (row) {
      const i = hintSlot(P);
      // Static stands behind the row, between this tile and the next, so the "? TILE" and its label stay in view.
      if (i != null) { w = V3(row.xs[i], 2.2, row.z); G.statPoint = true; await kit.tween(sp, { x: row.xs[i] + row.d * 0.5, z: row.z - 1.3 }, 520, 'inOut'); if (i > 0) chip('← what comes in?', V3(row.xs[i - 1], 2.8, row.z), 2200); }
    }
    stat.hop(0.9);
    if (arrowPin) arrowPin.remove();
    if (w) arrowPin = S.pin('↓', w, { cls: 'ry-arrow', anchor: 'bottom' });
    staticSay(type === 'ledger' ? 'Sniff… it\'s warm here!' : 'Look here!', 2000);
    await kit.after(2800);
    if (my !== G.pointing) return;
    if (arrowPin) { arrowPin.remove(); arrowPin = null; }
    G.statPoint = false;
    if (!G.statOnKey) { stat.hop(0.8); await kit.tween(sp, { x: STATIC_HOME[0], z: STATIC_HOME[2] }, 520, 'inOut'); }
    stat.setMood('happy');
  }
  function onHint() {
    const P = pz();
    if (G.toy) { say('Change a tile. Run it. Find a funny dead end!', 'happy', 3500); return; }
    if (!P || !canAct() || G.phase === 'run' || /^mk-/.test(G.phase)) return;
    if (P.type === 'bench') { say('Hold your leaf. Look at your real rice drum.', 'happy', 3500); return; }
    if (G.rung > 0 && kit.time - G.rungAt < 4) { stat.squash(0.3); staticSay('Wait for it…', 1200); return; }
    const type = hintType(P);
    const lad = (C.hints && C.hints[type]) || [];
    P.hinted = true; G.relayHint = true; if (G.lv) G.lv.hints++;
    if (G.rung >= 4) { staticSay(lad[3] || 'You can do it!', 3500); return; }
    G.rung++; G.rungAt = kit.time;
    const ask = P.def.ask || (P.def.predict && P.def.predict.ask) || P.def.story || P.def.say;
    if (ask && G.rung === 1 && kit.settings.readAloud) sfx.say(ask);
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(lad[1] || 'What kind of energy leaves the tile before this one?', 6000);
    else if (G.rung === 3) showInset(lad[2] || 'Watch an example.', type);
    else { staticSay(lad[3] || 'I do one step. You do the next.', 6000); staticStep(type); }
  }
  async function staticStep(type) {
    const P = pz(), my = run_;
    await kit.after(700);
    if (my !== run_ || pz() !== P) return;
    const row = rowOf(P);
    if (G.phase === 'choose' && P.tiles && P.tiles.kind !== 'bench') {
      const ans = P.tiles.kind === 'predict' ? P.def.predict.answer : P.tiles.answer;
      const bad = [...Array(P.tiles.n).keys()].find((i) => i !== ans && !P.tiles.x.has(i));
      if (bad != null) { P.tiles.x.add(bad); if (P.choice === bad) P.choice = ans; updateTiles(); }
      if (type === 'ledger') G.jarGlow[3] = 3;
      return;
    }
    if (!row || G.phase !== 'build') return;
    if (type === 'gate' && P.def.finale) {
      // pull out one fake store
      const sock = 0, cur = row.track[sock];
      if (tileInfo(cur, C).role === 'notStore') {
        P.exclude.set(sock, new Set([...(P.exclude.get(sock) || []), cur]));
        row.track[sock] = markerOf(row, sock); setTileProp(P, row, sock); setStoreLedger(P); updateTags(P);
        S.burst(V3(row.xs[sock], 1.2, row.z), { count: 12, colors: ['#ffe566', '#ffffff'] }); stat.hop(1);
      }
      return;
    }
    const i = hintSlot(P); if (i == null) return;
    if (type === 'device') {
      const sol = solutionOf(P);
      const opts = slotOptions(markerOf(row, i), C, P.def).filter((x) => x && x !== sol[i]);
      const kind = arriving(row.track, i, C);
      const gone = opts.filter((x) => !kind || !accepts(x, kind, C)).slice(0, 2);
      P.exclude.set(i, new Set([...(P.exclude.get(i) || []), ...gone]));
      if (gone.includes(row.track[i])) { row.track[i] = markerOf(row, i); setTileProp(P, row, i); }
      chip(`no ${gone.map((x) => lower(label(x))).join(', no ')}`, V3(row.xs[i], 3, row.z), 2600);
      S.burst(V3(row.xs[i], 1, row.z), { count: 12, colors: ['#39c8ff', '#ffffff'] });
      updateTags(P);
      return;
    }
    const sol = solutionOf(P);
    row.track[i] = sol[i]; setTileProp(P, row, i); setStoreLedger(P);
    S.burst(V3(row.xs[i], 1, row.z), { count: 16, colors: ['#39c8ff', '#ffffff'] }); sfx.play('place'); sfx.play('staticGiggle', { gain: 0.6 });
    G.wobble = null; updateTags(P);
  }
  function showInset(text, type) {
    hideHelp();
    const box = document.createElement('div'); box.className = 'ry-inset';
    const tile = (x, c, w, l) => `<rect x="${x}" y="22" width="${w}" height="26" rx="6" fill="${c}" stroke="#1f1a2e" stroke-width="3"/><text x="${x + w / 2}" y="66" text-anchor="middle" font-family="Fjalla One,sans-serif" font-size="14" fill="#1f1a2e">${l}</text>`;
    let svg = '';
    if (type === 'relay') svg = `<svg viewBox="0 0 300 74">${tile(6, '#ffd21a', 60, 'SUN')}<path d="M70 35h12" stroke="#1f1a2e" stroke-width="3"/>${tile(86, '#fff8f6', 80, 'BEAM')}<path d="M90 35h72" stroke="#ffd21a" stroke-width="5"/><path d="M170 35h12" stroke="#1f1a2e" stroke-width="3"/>${tile(186, '#eaffd0', 100, 'FERN')}</svg>`;
    else if (type === 'device') svg = `<svg viewBox="0 0 300 74">${tile(6, '#ff6a13', 70, 'BATTERY')}${tile(86, '#3f444b', 50, 'WIRE')}${tile(146, '#d8f6ff', 70, 'LAMP')}<circle cx="181" cy="14" r="9" fill="#ffe566" stroke="#1f1a2e" stroke-width="2"/>${tile(226, '#fff8f6', 66, 'LIGHT')}</svg>`;
    else if (type === 'ledger') svg = `<svg viewBox="0 0 300 74"><circle cx="70" cy="34" r="22" fill="#ff9450" stroke="#1f1a2e" stroke-width="3"/><circle cx="120" cy="34" r="22" fill="#ff9450" stroke="#1f1a2e" stroke-width="3"/><path d="M160 20c10 8 10 20 0 28M180 14c14 12 14 28 0 40M200 8c18 16 18 36 0 52" fill="none" stroke="#ff6a13" stroke-width="4"/><text x="250" y="40" text-anchor="middle" font-family="Fjalla One,sans-serif" font-size="16" fill="#1f1a2e">WARM!</text></svg>`;
    else svg = `<svg viewBox="0 0 300 74"><rect x="20" y="10" width="44" height="54" rx="6" fill="#fff" stroke="#1f1a2e" stroke-width="3"/><rect x="34" y="20" width="16" height="22" rx="3" fill="#8ec640" stroke="#1f1a2e" stroke-width="2"/><path d="M80 37h60" stroke="#1f1a2e" stroke-width="3" stroke-dasharray="6 6"/><circle cx="180" cy="34" r="22" fill="#e3e6ec" stroke="#1f1a2e" stroke-width="3"/><text x="245" y="40" text-anchor="middle" font-family="Fjalla One,sans-serif" font-size="16" fill="#1f1a2e">no power</text></svg>`;
    box.innerHTML = `<div class="ry-inset__k">WATCH THIS</div><div class="ry-inset__t"></div>${svg}`;
    box.querySelector('.ry-inset__t').textContent = text;
    S.view.appendChild(box);
    G.inset = box;
    // lean: the worked example is the one box that holds the floor (one fixed slot, bottom left); balloons wait for it
    if (S.lean) S.voice.say('inset', { hold: true, on: () => { box.style.display = ''; }, off: () => { box.style.display = 'none'; } });
    kit.after(9000, () => { if (G.inset === box) hideHelp(); });
  }
  function hideHelp() { if (G.inset) { G.inset.remove(); G.inset = null; if (S.lean) S.voice.hide('inset'); } if (arrowPin) { arrowPin.remove(); arrowPin = null; } }

  // ── remix: Relay maker (spec §8) ──
  const MK_STORES = Object.keys(C.stores || {}), MK_TARGETS = Object.keys(C.targets || {}).filter((k) => !(C.targets[k] || {}).spicyOnly);
  const MK_TILES = ['wire', 'air', 'beam', 'bar'].concat(Object.keys(C.devices || {}).filter((k) => !(C.devices[k] || {}).spicyOnly && k !== 'computer'), [null]);
  async function remixStart(my) {
    hud.title(`${qTitle} · Relay maker`);
    clearRelay(); leanQuiet();
    const saved = ctx.store.get(remixCfg.saveKey, []) || [];
    G.phase = 'cards';
    topEl.innerHTML = '';
    const k = await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: 'Relay maker', lines: [remixCfg.ask || 'Build a relay for a friend.',
      { text: 'Pick a store and a target, lay tiles, and leave gaps. The game checks that a chain can fill them.', small: true }, saved.length ? { text: `Saved relays: ${saved.length}.`, small: true } : null],
    keys: [{ key: 'space', label: 'MAKE ONE', primary: true }].concat(saved.length ? [{ key: 'down', label: 'PLAY NEWEST' }] : []) });
    if (my !== run_) return;
    if (k === 'down' && saved.length) return playFriend(saved[0]);
    maker();
  }
  function maker() {
    clearRelay();
    G.remixPlaying = false;
    const P = G.P = newP({ type: 'maker', scored: false });
    P.mk = { store: 0, target: 0, len: 3, tiles: ['wire', 'wire', 'wire'], gaps: new Set(), end: 0 };
    makerLayout(P);
    G.phase = 'mk-ends';
    topSet(P); railFor(); guideGlow();
    say('Pick a store and a target for your relay.', 'happy');
  }
  function makerTrack(P) { const m = P.mk; return [MK_STORES[m.store]].concat(m.tiles.slice(0, m.len), [MK_TARGETS[m.target]]); }
  function makerLayout(P) {
    const ids = makerTrack(P);
    layoutRows(P, [{ ids, z: TRACK.z1 }]);
    const row = rowOf(P);
    P.mk.tiles.slice(0, P.mk.len).forEach((t, k) => { if (t == null) row.track[k + 1] = '_'; });
    row.track = row.track.map((id) => (id == null ? '_' : id));
    for (let k = 1; k <= P.mk.len; k++) row.open.set(k, '_');
    row.track.forEach((_, i) => setTileProp(P, row, i));
    if (G.phase === 'mk-ends') P.cursor = P.mk.end ? row.track.length - 1 : 0;
    P.cursor = Math.min(P.cursor, row.track.length - 1);
    setStoreLedger(P);
    updateTags(P); makerGapTags(P);
  }
  function makerGapTags(P) {
    const row = rowOf(P);
    row.track.forEach((id, i) => {
      if (i === 0 || i === row.track.length - 1) return;
      const t = row.tiles[i]; if (!t || !t.pin) return;
      if (P.mk.gaps.has(i)) { t.pin.inner.classList.add('is-empty'); t.pin.set(`GAP · ${t.pin.inner.textContent.replace(/^GAP · /, '')}`, false); }
    });
  }
  function makerDir(dx, dy) {
    const P = pz(); const m = P.mk; const row = rowOf(P);
    if (G.phase === 'mk-ends') {
      if (dx) { m.end = dx > 0 ? 1 : 0; P.cursor = m.end ? row.track.length - 1 : 0; sfx.play('menuMove', { i: m.end * 3 }); updateTags(P); return; }
      if (m.end) m.target = (m.target - dy + MK_TARGETS.length) % MK_TARGETS.length; else m.store = (m.store - dy + MK_STORES.length) % MK_STORES.length;
      sfx.play('place'); makerLayout(P); const t = row.tiles[P.cursor]; if (rowOf(P).tiles[P.cursor]) rowOf(P).tiles[P.cursor].pop = 1; return;
    }
    if (G.phase === 'mk-len') {
      const d = dx || -dy; const n = Math.max(3, Math.min(8, m.len + d));
      if (n === m.len) { sfx.play('bump'); return; }
      m.len = n; while (m.tiles.length < n) m.tiles.push('wire');
      m.gaps = new Set([...m.gaps].filter((g) => g <= n));
      sfx.play('count', { i: n }); makerLayout(P); return;
    }
    // tiles
    if (dx) { const n = Math.max(1, Math.min(m.len, P.cursor + dx)); if (n === P.cursor) { sfx.play('bump'); return; } P.cursor = n; updateTags(P); makerGapTags(P); return; }
    const k = P.cursor - 1;
    const cur = m.tiles[k] == null ? null : m.tiles[k];
    const ix = MK_TILES.indexOf(cur);
    m.tiles[k] = MK_TILES[(ix - dy + MK_TILES.length) % MK_TILES.length];
    sfx.play('place');
    makerLayout(P); rowOf(P).tiles[P.cursor].pop = 1;
  }
  function makerGap() {
    const P = pz(); const m = P.mk; const i = P.cursor;
    if (i < 1 || i > m.len) return;
    if (m.gaps.has(i)) m.gaps.delete(i); else m.gaps.add(i);
    sfx.play(m.gaps.has(i) ? 'pop' : 'place');
    hud.caption(m.gaps.has(i) ? 'a gap for your friend' : 'a fixed tile', 900);
    updateTags(P); makerGapTags(P);
  }
  function makerNext() {
    const P = pz();
    if (G.phase === 'mk-ends') { G.phase = 'mk-len'; P.cursor = 1; say('How long? From 3 to 8 slots.', 'happy'); }
    else if (G.phase === 'mk-len') { G.phase = 'mk-tiles'; P.cursor = 1; say('Lay tiles. Mark a GAP for your friend to fill.', 'happy'); }
    else return makerCheck();
    sfx.play('menuSelect'); topSet(P); railFor(); guideGlow(); updateTags(P); makerGapTags(P);
  }
  async function makerCheck() {
    const P = pz(), my = run_; const m = P.mk;
    const full = makerTrack(P).map((id) => (id == null ? '_' : id));
    const tmpl = full.map((id, i) => {
      if (i === 0 || i === full.length - 1) return id;
      if (!m.gaps.has(i) && id !== '_') return id;
      return tileInfo(id, C).role === 'device' ? '_d' : '_';
    });
    if (!m.gaps.size) { say('Leave at least one GAP for your friend to fill.', 'puzzled', 4000); sfx.miss(); return; }
    const sol = solve(tmpl, C, { type: 'relay' });
    if (!sol) {
      const st = stuckKind(tmpl, C);
      sfx.miss();
      say(`Not yet. ${st.line}`, 'puzzled', 5000);
      if (st.at > 0 && st.at < full.length) { G.wobble = { row: rowOf(P), i: st.at }; updateTags(P); makerGapTags(P); }
      return;
    }
    const relay = { track: tmpl, answer: sol };
    const saved = [relay].concat(ctx.store.get(remixCfg.saveKey, []) || []).slice(0, remixCfg.maxSaved || 5);
    ctx.store.set(remixCfg.saveKey, saved);
    sfx.play('great'); shout('IT CAN RUN!', V3(-1.5, 3, 0), { color: '#8ec640', size: 50 }); S.burst(V3(-1.5, 2, 0), { count: 24, colors: ['#8ec640', '#ffe566', '#ffffff'] });
    G.phase = 'cards';
    leanQuiet();
    const k = await S.card({ kind: 'remixSaved', kicker: S.lean ? null : 'SAVED', title: 'A relay for a friend', lines: [`A chain can fill your ${m.gaps.size === 1 ? 'gap' : 'gaps'}. Your friend has to find it.`, { text: 'Play it yourself first?', small: true }],
      keys: [{ key: 'space', label: 'PLAY IT', primary: true }, { key: 'down', label: 'MAKE ANOTHER' }] });
    if (my !== run_) return;
    if (k === 'down') return maker();
    playFriend(relay);
  }
  function playFriend(f) {
    clearRelay();
    G.remixPlaying = true;
    const def = { type: 'relay', scored: false, track: f.track, answer: f.answer, after: 'A friend\'s relay, running!' };
    const P = G.P = newP(def);
    layoutRows(P, [{ ids: def.track, z: TRACK.z1 }]);
    P.cursor = Math.min(...rowOf(P).open.keys());
    G.phase = 'build';
    setStoreLedger(P);
    say('A friend\'s relay! Fill the gaps. Then run it.', 'happy');
    updateTags(P); topSet(P); railFor(); guideGlow();
  }
  function remixSolved() {
    const my = run_;
    if (!G.completed) { G.completed = true; ctx.progress(1, 'relay solved'); ctx.complete({ stars: 3, data: { remix: true } }); }
    G.phase = 'cards';
    leanQuiet();
    S.card({ kind: 'remixDone', kicker: S.lean ? null : 'IT RAN', title: kit.praise(), lines: ['The energy got all the way to the target.', { text: 'Make your own relay next.', small: true }],
      keys: [{ key: 'space', label: 'MAKE ONE', primary: true }] }).then(() => { if (my === run_) maker(); });
  }

  // ── per-frame ──
  // (the home-made piston loop is gone: the kit's focus bed plays under the game, game0 … game4 by level)
  let eyeN = 0;
  function eye(x, y, z, s, closed, lx = 0, ly = 0) {
    whites.set(eyeN, x, y, z, s, closed ? s * 0.15 : s, s * 0.5);
    pupils.set(eyeN, x + lx * s * 0.35, y + ly * s * 0.35, z + 0.07 * s, s, closed ? 0.05 : s, s * 0.6);
    eyeN++;
  }
  const hash = (i) => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };
  function wireLike(id) { return id === 'wire' || id === 'usb' || id === 'KEY'; }
  function drawTiles(t, dt) {
    const P = pz();
    let n = 0, cn = 0, pn = 0, gn = 0, rn = 0, bn = 0, br = 0, wn = 0, fn = 0, un = 0, dn = 0, cr = 0, kc = 0;
    eyeN = 0;
    if (P && P.rows && !G.carded) {
      for (const row of P.rows) {
        const w = Math.min(2.5, row.d * 0.88), dep = row.d > 2.8 ? 2.2 : 1.9;
        row.track.forEach((id, i) => {
          const x = row.xs[i], z = row.z, info = tileInfo(id, C), tl = row.tiles[i];
          if (!tl) return;
          tl.pop = (tl.pop || 0) * Math.pow(0.002, dt);
          const wob = G.wobble && G.wobble.row === row && G.wobble.i === i && !RM() ? Math.sin(t * 14) * 0.06 : 0;
          const sq = tl.pop;
          const y0 = 0.27 + wob + (RM() ? 0 : Math.max(0, sq) * 0.25);
          const col = info.role === 'empty' ? SLAB_COL.empty : PROP_ROLES.has(info.role) ? SLAB_COL.prop : SLAB_COL[info.like || id] || '#e3e6ec';
          if (n < MT) slabs.set(n++, x, y0, z, w * (1 + sq * 0.08), 1 + sq * 0.3, dep * (1 - sq * 0.05), 0, col);
          if (info.role === 'empty') {
            // a dashed outline: an open slot
            for (let q = 0; q < 8 && dn < 160; q++) { const a = (q / 8) * Math.PI * 2; dash.set(dn++, x + Math.cos(a) * w * 0.34, y0 + 0.17, z + Math.sin(a) * dep * 0.34, 1, 1, 1, -a + Math.PI / 2); }
          }
          if (wireLike(id)) {
            const isKey = id === 'KEY';
            for (const lz of [-0.48, 0.48]) {
              if (isKey) {
                for (const sx of [-1, 1]) { cableO.set(cn, x + sx * w * 0.36, y0 + 0.2, z + lz, w * 0.3, 1, 1); cableC.set(cn, x + sx * w * 0.36, y0 + 0.21, z + lz, w * 0.3, 1, 1); cn++; }
              } else { cableO.set(cn, x, y0 + 0.2, z + lz, row.d + 0.02, 1, 1); cableC.set(cn, x, y0 + 0.21, z + lz, row.d + 0.02, 1, 1); cn++; }
            }
            if (isKey && kc < 4) {
              const closed = (holdDown() || G.botHold) && G.phase !== 'cards';
              G.flap = G.flap == null ? 0 : G.flap; tl.fl = (tl.fl || 0) + ((closed ? 1 : 0) - (tl.fl || 0)) * Math.min(1, dt * 14);
              const k = tl.fl;
              flaps.set(kc++, x - w * 0.2 * (1 - k), y0 + 0.32 + (1 - k) * 0.35 + (G.statOnKey ? -0.06 : 0), z, w * 0.5, 1, 1, 0, null, 0, (1 - k) * 0.9);
            }
            if (id === 'usb' && un < 4) plugs.set(un++, x + w * 0.3, y0 + 0.32, z - 0.48, 1, 1, 1);
          } else if (info.role === 'carrier' && info.carries === 'sound') {
            const rip = G.ripple && G.ripple.row === row && G.ripple.i === i ? G.ripple : null;
            for (let q = 0; q < 6 && pn < 90; q++) {
              const px = x - w * 0.36 + (q % 3) * w * 0.36, pz2 = z + (q < 3 ? -0.4 : 0.35);
              const ph = rip ? Math.max(0, 1 - Math.abs((px - (x - w / 2)) / w - rip.k) * 3) : 0;
              const bob = RM() ? 0 : Math.sin(t * 2.4 + q * 1.3 + i) * 0.06;
              const s = 1 + ph * 0.6;
              puffs.set(pn++, px, y0 + 0.42 + bob + ph * 0.15, pz2, s, s, s, 0, ph > 0.1 ? '#d8f6ff' : '#ffffff');
            }
          } else if (info.role === 'carrier' && info.carries === 'light') {
            glass.set(gn++, x, y0 + 0.42, z, row.d * 0.98, 1, 1);
            rails.set(rn++, x, y0 + 0.74, z - 0.42, row.d, 1, 1); rails.set(rn++, x, y0 + 0.74, z + 0.42, row.d, 1, 1);
            const bm = G.beamTo[`${row.key}:${i}`];
            if (bm) { bm.k = Math.min(1, bm.k + dt * 4); beams.set(bn++, x - row.d / 2 + (row.d * bm.k) / 2, y0 + 0.42, z, row.d * bm.k, 1, 1); }
          } else if (info.role === 'carrier' && info.carries === 'heat') {
            const ht = G.heat[`${row.key}:${i}`];
            if (ht) ht.k = Math.min(1, ht.k + dt * 2.2);
            const k = ht ? ht.k : 0;
            const c = new T.Color('#c5c9ce').lerp(new T.Color('#ff6a13'), k);
            bars.set(br++, x, y0 + 0.4, z, 1.5, row.d * 0.98, 1.5, 0, `#${c.getHexString()}`, 0, Math.PI / 2);
          } else if (id === 'wall' && wn < 4) walls.set(wn++, x, y0 + 0.9, z, 1, 1, 1);
        });
        // current: spark critters going round each wire loop, out on the back lane and home on the front lane (two
        // pictures: the critters loop and come home; the bundle rides on top, one way)
        let a = 0;
        while (a < row.track.length) {
          if (!wireLike(row.track[a])) { a++; continue; }
          let b = a; while (b + 1 < row.track.length && wireLike(row.track[b + 1])) b++;
          const xa = row.xs[a] - row.d * 0.5, xb = row.xs[b] + row.d * 0.5;
          const live = G.running && !G.deadNow && G.runRow === row && G.live.some((l) => l.row === row && l.i >= a && l.i <= b + 1)
            && (!row.track.slice(a, b + 1).includes('KEY') || holdDown() || G.botHold) || (G.liveT > 0 && G.live.some((l) => l.row === row && l.i >= a && l.i <= b + 1));
          const L = 2 * (xb - xa) + 1.9;
          const nD = Math.max(2, Math.round(L / 0.95));
          row.off = row.off || {};
          row.off[a] = ((row.off[a] || 0) + (live && !RM() ? dt * 2.2 : 0)) % L;
          for (let q = 0; q < nD && cr < MAXC; q++) {
            let s = (q * L) / nD + row.off[a];
            s %= L;
            let x, zz, dir;
            const top = xb - xa;
            if (s < top) { x = xa + s; zz = row.z - 0.48; dir = 1; }
            else if (s < top + 0.95) { x = xb; zz = row.z - 0.48 + (s - top); dir = 0; }
            else if (s < 2 * top + 0.95) { x = xb - (s - top - 0.95); zz = row.z + 0.48; dir = -1; }
            else { x = xa; zz = row.z + 0.48 - (s - 2 * top - 0.95); dir = 0; }
            if (row.track.slice(a, b + 1).includes('KEY')) { const ki = row.track.indexOf('KEY', a); if (Math.abs(x - row.xs[ki]) < row.d * 0.18 && !(holdDown() || G.botHold)) continue; }
            const y = 0.72 + (live && !RM() ? Math.abs(Math.sin(t * 9 + q)) * 0.08 : Math.sin(t * 2 + q * 1.7) * 0.015);
            const blink = ((t * 0.7 + q * 0.37) % 4) < 0.12;
            critBody.set(cr, x, y, zz, 1, 1, 1, 0, live ? '#ffe566' : '#ffe566');
            critTuft.set(cr, x, y + 0.2, zz - 0.02, 1, 1, 1, q, null, 0.25, -0.25);
            eye(x - 0.08, y + 0.05, zz + 0.17, 0.62, blink || !live && (t + q) % 9 < 0.5, dir * 0.8, 0.1);
            eye(x + 0.08, y + 0.05, zz + 0.17, 0.62, blink, dir * 0.8, 0.1);
            cr++;
          }
          a = b + 1;
        }
      }
      // cursor ring on the active row
      const row = rowOf(P);
      const showCur = row && ['build', 'toy', 'mk-ends', 'mk-tiles', 'mk-len'].includes(G.phase);
      if (showCur) {
        G.curX = G.curX == null ? row.xs[P.cursor] : G.curX + (row.xs[P.cursor] - G.curX) * Math.min(1, dt * 16);
        const w = Math.min(2.5, row.d * 0.88) + 0.3, dep = (row.d > 2.8 ? 2.2 : 1.9) + 0.3, x = G.curX, z = row.z, y = 0.47 + (RM() ? 0 : Math.sin(t * 5) * 0.04);
        cursorM.set(0, x, y, z - dep / 2, w, 1, 1); cursorM.set(1, x, y, z + dep / 2, w, 1, 1);
        cursorM.set(2, x - w / 2, y, z, 0.12 / 1, 1, dep / 0.12, 0); cursorM.set(3, x + w / 2, y, z, 0.12, 1, dep / 0.12, 0);
        cursorM.count(4);
      } else cursorM.count(0);
      cursorM.commit();
    } else { cursorM.count(0); cursorM.commit(); }
    slabs.count(n); cableO.count(cn); cableC.count(cn); puffs.count(pn); glass.count(gn); rails.count(rn); beams.count(bn); bars.count(br); walls.count(wn); flaps.count(kc); plugs.count(un); dash.count(dn);
    critBody.count(cr); critTuft.count(cr);
    for (const m of [slabs, cableO, cableC, puffs, glass, rails, beams, bars, walls, flaps, plugs, dash, critBody, critTuft]) m.commit();
    // the props: work, act, idle wobble
    for (const list of pool.values()) for (const pr of list) {
      if (!pr.used) continue;
      const P_ = pr.parts;
      pr.work = Math.max(0, (pr.work || 0) - dt * 1.2); pr.shake = Math.max(0, (pr.shake || 0) - dt * 1.5); pr.squash = Math.max(0, (pr.squash || 0) - dt * 3); pr.msg = Math.max(0, (pr.msg || 0) - dt * 0.3);
      const row = pr.row, i = pr.i;
      if (!row) continue;
      const tl = row.tiles[i];
      const pop = tl ? tl.pop || 0 : 0;
      const sq = RM() ? 0 : pr.squash * Math.sin(t * 30) * 0.08 + pop * 0.15;
      pr.g.scale.set(pr.s * (1 + sq), pr.s * (1 - sq), pr.s * (1 + sq));
      pr.g.position.x = row.xs[i] + (RM() ? 0 : pr.shake * Math.sin(t * 50) * 0.12);
      const on = pr.act > 0.5;
      const k = on ? 1 : 0;
      if (P_.bulbM) P_.bulbM.color.set(k || (pr.id === 'lamp' && pr.work > 0.1) ? '#ffe566' : pr.id === 'lamp' ? '#fff3b8' : '#d8f6ff');
      if (P_.bulbM) P_.bulbM.emissive.set(k || (pr.id === 'lamp' && pr.work > 0.1) ? '#7a5200' : '#000000');
      if (P_.cellM) P_.cellM.emissive.set(pr.work > 0.1 ? '#0a5f8a' : '#000000');
      if (P_.coilM) P_.coilM.color.set(pr.work > 0.1 ? '#ff6a13' : '#b80c22');
      if (P_.scrM) P_.scrM.color.set(pr.msg > 0.1 || pr.work > 0.1 ? '#1a9fd6' : '#3f444b');
      if (P_.crank) P_.crank.rotation.x += (pr.work > 0.05 ? dt * 9 : 0);
      if (P_.key) P_.key.rotation.x += (pr.work > 0.05 ? -dt * 5 : 0);
      if (P_.coils) { const comp = pr.work > 0.05 ? 0.8 + 0.2 * Math.sin(t * 20) : 1; for (let q = 0; q < 6; q++) P_.coils.set(q, 0, 0.5 + q * 0.22 * comp, 0, 1, 1, 1, 0, null, Math.PI / 2); P_.coils.commit(); }
      if (P_.cone) P_.cone.scale.y = 1 + ((pr.work > 0.05 || (G.humOn && G.runRow === row)) && !RM() ? Math.sin(t * 40) * 0.25 : 0);
      if (P_.core) P_.core.scale.setScalar(1 + (RM() ? 0 : Math.sin(t * 2) * 0.04));
      if (P_.rays) P_.rays.rotation.z = RM() ? 0 : t * 0.3;
      if (P_.bell) P_.bell.rotation.z = on && !RM() ? Math.sin(t * 22) * 0.3 : 0;
      if (P_.grains) {
        const amp = on ? (G.humOn ? [0.18, 0.32, 0.5][G.vol] : 0.3) : 0;
        for (let q = 0; q < 16; q++) {
          const a = q * 2.4, r = 0.18 + (q % 4) * 0.14;
          const jump = amp && !RM() ? Math.abs(Math.sin(t * (11 + q % 3) + q)) * amp : (amp ? amp * 0.3 : 0);
          P_.grains.set(q, Math.cos(a) * r, 1.36 + jump, Math.sin(a) * r * 0.8, 1, 1, 1, a + (amp ? t * 3 : 0));
        }
        P_.grains.count(16); P_.grains.commit();
      }
      if (P_.fronds) {
        const grow = pr.id === 'fern-food' ? 1 : 0.55 + (on ? 0.45 : 0) + (RM() ? 0 : Math.sin(t * 1.5) * 0.03);
        for (let q = 0; q < P_.nFr; q++) { const a = (q / P_.nFr) * Math.PI * 2; P_.fronds.set(q, Math.cos(a) * 0.18, 1.1 + 0.45 * grow, Math.sin(a) * 0.15, grow, grow, grow, 0, null, Math.sin(a) * 0.55 * grow, -Math.cos(a) * 0.55 * grow); }
        P_.fronds.count(P_.nFr); P_.fronds.commit();
      }
      if (P_.steam) {
        for (let q = 0; q < 4; q++) { const k2 = ((t * 0.6 + q / 4) % 1); const s = on ? 0.6 + k2 : 0.001; P_.steam.set(q, Math.sin(t + q) * 0.15, 1.4 + k2 * 1.4, 0, s, s, s); }
        P_.steam.count(4); P_.steam.commit();
      }
      if (P_.snail) P_.snail.position.x = on && !RM() ? Math.sin(t * 1.2) * 0.25 : 0;
    }
  }
  function drawLedger(t, dt) {
    let n = 0, wn = 0;
    for (const b of blk) {
      if (b.jar < 0) continue;
      if (b.delay > 0) { b.delay -= dt; }
      else {
        const k = Math.min(1, dt * (b.hop ? 7 : 9));
        b.x += (b.tx - b.x) * k; b.z += (b.tz - b.z) * k;
        const arc = b.hop && !RM() ? Math.sin(Math.min(1, Math.abs(b.tx - b.x) / 1.6) * Math.PI) * 0.9 : 0;
        b.y += (b.ty - b.y) * k; if (Math.abs(b.tx - b.x) < 0.02) b.hop = 0;
        b.dy = arc;
      }
      const spread = b.jar === 3;
      const wob = spread && !RM() ? Math.sin(t * 3 + b.k) * 0.05 : 0;
      const col = b.jar === 0 ? '#ffd21a' : b.jar === 1 ? '#35dc8a' : b.jar === 2 ? '#8ec640' : '#ff9450';
      blockM.set(n++, b.x + wob, b.y + (b.dy || 0), b.z, spread ? 0.95 : 1, spread ? 0.8 : 1, spread ? 0.95 : 1, spread ? t * 0.4 + b.k : 0, col);
    }
    blockM.count(n); blockM.commit();
    const nSp = G.led.spread || 0;
    for (let q = 0; q < Math.min(8, nSp ? 3 + Math.min(5, nSp) : 0); q++) { const k = ((t * 0.35 + q / 6) % 1); const s = 0.5 + k * 0.9; wisps.set(wn++, LED.x[3] + Math.sin(t * 1.3 + q) * 0.4, 0.8 + k * 2.2, LED.z + Math.cos(q) * 0.2, s, s, s); }
    wisps.count(wn); wisps.commit();
    for (let j = 0; j < 4; j++) {
      G.jarGlow[j] = Math.max(0, G.jarGlow[j] - dt);
      const g = G.jarGlow[j] > 0 ? 0.5 + 0.5 * Math.sin(t * 8) : 0;
      jars.set(j, LED.x[j], 1.26, LED.z, 1, 1, 1, 0, g > 0.3 ? '#ffe566' : j === 3 ? '#ffe3c2' : '#fff8f6');
      jarPins[j].inner.classList.toggle('is-glow', G.jarGlow[j] > 0);
    }
    jars.count(4); jars.commit();
  }

  const _pa = { x: 0, y: 0 }, _pb = { x: 0, y: 0 };
  S.onFrame((dt, t) => {
    G.ppu = Math.abs(S.project(V3(1, 0, TRACK.z1), _pb).x - S.project(V3(0, 0, TRACK.z1), _pa).x);
    G.ppuL = Math.abs(S.project(V3(1, 0, LED.z), _pb).x - S.project(V3(0, 0, LED.z), _pa).x);
    step(dt);
    const carded = !!(kit.cards.open || S.cardOpen);
    if (carded !== G.carded) { G.carded = carded; S.shell.classList.toggle('ry-carded', carded); }
    drawTiles(t, dt);
    drawLedger(t, dt);
    if (S.lean) keepInView(oBubblePin, bubble);
    // the bundle
    const b = G.bundle;
    if (G.ride) {
      const r = G.ride;
      const waiting = r.gated && !holdDown() && !G.botHold;
      if (!waiting) r.k += dt / r.dur;
      G.gateWait = waiting;
      const k = Math.min(1, r.k);
      b.x = r.x0 + (r.x1 - r.x0) * k; b.z = r.z0 + (r.z1 - r.z0) * k;
      if (G.ripple) G.ripple.k = k;
      if (r.k >= 1) { G.ride = null; r.res(true); }
      if (waiting && !G.saidGate && pz()) { G.saidGate = true; say(lines.gateOpen, 'happy', 4000); }
    } else G.gateWait = false;
    if (!G.running) G.saidGate = false;
    b.sq = Math.max(0, b.sq - dt * 3);
    const vis = b.on && !b.hidden && !G.carded;
    bundle.visible = halo.visible = vis;
    if (vis) {
      const pulse = G.gateWait ? 0.85 + 0.15 * Math.sin(t * 5) : 1 + (RM() ? 0 : Math.sin(t * 12) * 0.06);
      b.y = 1.25 + (RM() ? 0 : Math.abs(Math.sin(t * 7)) * 0.12);
      bundle.position.set(b.x, b.y, b.z); halo.position.copy(bundle.position);
      bundle.scale.set(pulse * (1 + b.sq * 0.4), pulse * (1 - b.sq * 0.3), pulse);
      halo.scale.setScalar(pulse * (1.1 + (RM() ? 0 : Math.sin(t * 6) * 0.08)));
      const c = BUNDLE_COL[b.kind] || '#ffe566';
      bundleMat.color.set(c); haloMat.color.set(c);
      if (!RM() && !G.gateWait && Math.floor(t * 14) !== Math.floor((t - dt) * 14)) S.burst(V3(b.x - 0.3, b.y, b.z), { count: 2, colors: [c, '#ffffff'], speed: 0.6, up: 0.6, size: 0.35, life: 0.35 });
    } else if (b.on && b.hidden) { b.y = 1.0; }
    bundlePin.show(b.on && !G.carded);
    // the warm puff cloud at a dead end
    if (G.puff) {
      G.puff.k += dt / 2.2;
      const k = G.puff.k;
      for (let q = 0; q < 6; q++) { const a = q * 1.05; const s = (0.6 + k * 1.2) * (1 - Math.max(0, k - 0.7) / 0.3); cloud.set(q, G.puff.x + Math.cos(a) * 0.55 * (0.5 + k), 1.0 + k * 1.1 + Math.sin(a) * 0.25, G.puff.z + Math.sin(a) * 0.3, Math.max(0.01, s), Math.max(0.01, s * 0.8), Math.max(0.01, s)); }
      cloud.count(6); if (k >= 1) { G.puff = null; cloud.count(0); }
    } else cloud.count(0);
    cloud.commit();
    // district lamps
    for (let k = 0; k < 6; k++) { const L = G.lampsLit[k] || 0; const c = new T.Color('#3f444b').lerp(new T.Color('#ffe566'), L); lampHeads.set(k, LAMP_X(k), 3.4 * LAMP_S, LAMP_Z, 1, 1, 1, 0, `#${c.getHexString()}`); lampHalo.set(k, LAMP_X(k), 3.4 * LAMP_S, LAMP_Z, L * (1 + (RM() ? 0 : Math.sin(t * 2 + k) * 0.06)), L, L); }
    lampHeads.count(LAMPS_N); lampHalo.count(LAMPS_N); lampHeads.commit(); lampHalo.commit();
    // the message ring glows while SPACE is down (finale and bench)
    if (ring.visible) {
      const on = holdDown() || G.botHold;
      for (let q = 0; q < 20; q++) { const a = (q / 20) * Math.PI * 2; const lit = on && !RM() ? ((q / 20 + t * 0.8) % 1) < 0.35 : on; ringDash.set(q, Math.cos(a) * RING.r, 0.25, Math.sin(a) * RING.r * 0.75, 1, 1, 1, -a + Math.PI / 2, lit ? '#ffe566' : '#39c8ff'); }
      ringDash.commit();
    }
    // Static: warms its paws in warm puffs, sits on keys; Ohm leans in to watch a run, waters his fern at idle
    whites.count(eyeN); pupils.count(eyeN); whites.commit(); pupils.commit();
    if (G.warm > 0) { G.warm -= dt; stat.obj.material.rotation = RM() ? 0 : Math.sin(t * 10) * 0.12; } else if (stat.obj.material.rotation) stat.obj.material.rotation = 0;
    const lean = G.lean ? -0.12 : 0;
    ohm.obj.material.rotation += (lean + (G.water > 0 && !RM() ? 0.1 : 0) - ohm.obj.material.rotation) * Math.min(1, dt * 6);
    // smoke from the stacks
    for (let i = 0; i < 9; i++) {
      const k = ((t * 0.18 + i / 3) % 1), sx2 = [-4.6, -2.4, 8.4][i % 3], top = [8, 6.8, 6.6][i % 3];
      const sz = 0.5 + k * 1.3;
      smoke.set(i, sx2 + k * 1.6, top + 0.4 + k * 3.2, -17, sz, sz, sz);
    }
    smoke.count(9); smoke.commit();
    // the hum: only while SPACE is held, and only when the relay is humming (bench, finale, volume); stops at once
    const wantHum = alive && !kit.paused && !G.carded && G.humOn && (holdDown() || G.botHold);
    if (wantHum) { humStart(); if (Math.floor(t * 1.5) !== Math.floor((t - dt) * 1.5)) hud.caption(caps.hum || 'a low hum', 800); } else humStop();
  });
  function step(dt) {
    const P = pz();
    if (G.mood > 0) { G.mood -= dt; if (G.mood <= 0) ohm.setMood('happy'); }
    G.liveT = Math.max(0, G.liveT - dt);
    // Ohm waters the fern in his chest now and then
    G.waterT = (G.waterT || 0) + dt;
    if (G.waterT > 7 && !G.running) { G.waterT = 0; G.water = 1.2; S.burst(V3(OHM[0] + 0.9, 2.9, OHM[2] + 0.3), { count: 5, colors: ['#9be7ff', '#d8f6ff'], speed: 0.6, up: 0.8, size: 0.35, life: 0.6 }); }
    G.water = Math.max(0, (G.water || 0) - dt);
    // Static hops at idle, and onto KEY tiles now and then
    G.statT = (G.statT || 0) + dt;
    if (G.statT > 5.5 && !G.statOnKey && !RM()) { G.statT = 0; stat.hop(0.4, 340); }
    // the drum target hums on screen while the bench is held
    if (P && P.type === 'bench') benchHoldTick(dt);
    if (P && G.humOn && P.rows) { const row = G.runRow || rowOf(P); const di = row ? row.track.indexOf('drum') : -1; if (di >= 0 && row.tiles[di].prop) row.tiles[di].prop.act = 1; }
    if (!P) return;
    if (G.toy) {
      G.toyT += dt / (kit.settings.timeScale || 1);   // easier controls: Slower keeps free play open longer
      const secs = P.def.seconds || 15;
      if (((G.toyT > secs && G.toyPresses >= 8) || G.toyT > 25) && G.phase === 'toy' && !G.running && !G.toyEnding && canAct() && (S.settled(1200) || G.toyT > 45)) { endToy(); return; }
    }
    if ((G.phase === 'build' || G.phase === 'choose' || G.phase === 'route') && canAct() && !P.def.guided && !G.remixPlaying && P.type !== 'bench' && P.type !== 'maker') {
      G.idle += dt;
      if (G.idle > 20 * (kit.settings.timeScale || 1)) { G.idle = 0; if (G.rung === 0) { G.rung = 1; G.rungAt = kit.time; } staticPoint(); }
    }
  }

  // ── test hooks ──
  const botPress = (name, ms) => kit.tap(name, ms);
  async function botHold(ms, until) {
    G.botHoldReq = true;
    keys.press('space', Infinity);
    const t0 = kit.time;
    await waitFor(() => (until && until()) || (kit.time - t0) * 1000 > ms, ms + 30000);
    keys.release('space');
    await kit.after(250);
  }
  const hooks = {
    state: () => {
      const P = pz(); const row = rowOf(P);
      return { level: G.level, relay: G.ri, type: P && P.type, phase: G.phase, stage: P && P.stage, track: row ? row.track.slice() : null, route: row && P.rows.length > 1 ? row.key : null,
        cursor: P ? P.cursor : 0, ledger: { ...G.led }, firstRun: G.firstRuns, relays: G.relays, lamps: G.lamps, spreadRight: G.spreadRight, volume: VOL[G.vol],
        running: G.running, toy: !!G.toy, completed: G.completed, choice: P ? P.choice : null, mode: ctx.mode, humming: !!hum.osc,
        card: S.cardKind || (kit.cards.open ? 'kit' : null) || (G.afterWait ? 'after' : null), ask: S.lean ? (G.askText || '') : null, voice: S.lean ? S.voice.current : null, stats: S.stats() };
    },
    get level() { return G.level; },
    win() { run_++; S.closeCard(); kit.cards.close(); G.firstRuns = Math.max(8, G.firstRuns); G.spreadRight = true; G.completed = false; finish(); },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const W = (ms) => kit.after(ms);
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await botPress(S.cardKind === 'finish' ? 'down' : 'space', 300); continue; }
        if (G.afterWait) { if (kit.time - G.afterAt < 0.8) await W(120); else await botPress('space', 300); continue; }   // lean: NEXT on the key bar
        const P = pz();
        if (!P || ['cards', 'boot', 'done', 'run', 'anim'].includes(G.phase) || (G.running && P.type !== 'bench')) { await W(120); continue; }
        if (G.toy) { if (G.toyPresses >= 10) { await kit.after(200); continue; } /* enough toy presses: let the last action play out (free play ends only when the stage is quiet) */ const seq = ['up', 'space', 'right', 'up', 'up', 'space', 'down', 'right', 'up', 'space']; G.botToy = (G.botToy || 0) + 1; await botPress(seq[G.botToy % seq.length], 420); if (G.running) await waitFor(() => !G.running, 8000); continue; }
        if (G.phase === 'choose') {
          const want = P.tiles.kind === 'predict' ? P.def.predict.answer : P.tiles.answer;
          if (P.choice !== want) { await botPress('right', 160); continue; }
          await botPress(P.tiles.kind === 'bench' && !S.lean ? 'click' : 'space', 400); continue;   // lean bar: SPACE PICK (CLICK hides)
        }
        if (G.phase === 'route') {
          const want = (P.def.answer && P.def.answer.route) || 'B';
          if (rowOf(P).key !== want) { await botPress('right', 160); continue; }
          await botPress('click', 400); continue;
        }
        if (G.phase === 'bench') {
          const st = P.def.steps[P.step];
          if (st && /volume/i.test(st.say || '') && G.vol < 2) { await botPress('up', 250); continue; }
          await botHold(1900); await W(300); continue;
        }
        if (/^mk-/.test(G.phase)) {
          const m = P.mk;
          if (G.phase === 'mk-ends') { await botPress('click', 300); continue; }
          if (G.phase === 'mk-len') { await botPress('click', 300); continue; }
          if (!m.gaps.size) { if (P.cursor !== 2) { await botPress(P.cursor < 2 ? 'right' : 'left', 150); continue; } await botPress('space', 250); continue; }
          await botPress('click', 600); continue;
        }
        if (G.phase === 'build') {
          const row = rowOf(P);
          const gated = isGatedRow(P, row.track);
          if (P.def.guided) {
            const w = scriptWait();
            if (w && /^at:/.test(w)) { await botPress('right', 260); continue; }
            if (w && /^tile:/.test(w)) { await botPress('up', 260); continue; }
            await botPress('space', 400); await waitFor(() => !G.running, 15000); continue;
          }
          if (P.type === 'volume' && P.vols.size && !P.vols.has(2) && G.vol < 2) {
            if (P.cursor !== P.knob) { await botPress(P.cursor < P.knob ? 'right' : 'left', 140); continue; }
            await botPress('up', 220); continue;
          }
          if (P.def.finale && !P.botBanana) { P.botBanana = true; await botHold(2600); continue; }   // run Static's banana once: the message arrives, nothing moves
          const sol = solutionOf(P) || {};
          // one scripted dead end per level (a wrong tile first), so the feedback path runs
          const lvKey = G.level;
          if (!G.botWrong[lvKey] && !P.runs && row.open.size && (P.type === 'relay') && !P.def.predict) {
            const i = Math.min(...row.open.keys());
            const wrong = slotOptions(markerOf(row, i), C, P.def).find((x) => x && x !== sol[i] && x !== row.track[i]);
            if (row.track[i] !== wrong && wrong && P.botWrongSet !== i) {
              if (P.cursor !== i) { await botPress(P.cursor < i ? 'right' : 'left', 140); continue; }
              await botPress('up', 180);
              if (row.track[i] === wrong || tileInfo(row.track[i], C).role !== 'empty' && row.track[i] !== sol[i]) { P.botWrongSet = i; G.botWrong[lvKey] = true; await botPress('space', 300); await waitFor(() => !G.running, 15000); }
              continue;
            }
          }
          const todo = Object.keys(sol).map(Number).filter((i) => row.track[i] !== sol[i] && row.open.has(i)).sort((a, b) => a - b);
          if (todo.length) {
            const i = todo[0];
            if (P.cursor !== i) { await botPress(P.cursor < i ? 'right' : 'left', 140); continue; }
            await botPress('up', 160); continue;
          }
          if (gated) { await botHold(P.type === 'noStore' ? 4200 : 9000, () => P.solved || (P.type === 'volume' && G.led.arrived > 0 && !G.running) || (G.led.arrived > 0 && G.phase === 'run' && G.act && Object.keys(G.act).length > 0)); await waitFor(() => !G.running, 15000); continue; }
          await botPress('space', 400); await waitFor(() => !G.running, 20000); continue;
        }
        await W(150);
      }
      return G.completed;
    },
  };
  window.__game = hooks;

  start();

  return {
    destroy() {
      alive = false; run_++;
      humStop(); offPause();
      cancelRide();
      for (const off of offs) off();
      hideHelp(); hideTiles();
      S.destroy();
      for (const x of mine) { try { x.dispose(); } catch (_) { /* gone */ } }
      if (window.__game === hooks) delete window.__game;
    },
    pause() { humStop(); }, resume() {},
  };
}

// ── canvas art (our own drawings) ──
/** Ohm with a little watering can for the fern in his chest. */
function drawOhm(g, w, h, mood) {
  if (drawCast(g, 'ohm', w / 2, h / 2, Math.min(w, h) * 0.98, mood) === false) { g.fillStyle = '#8ec640'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.4, 0, 7); g.fill(); }
  g.save(); g.translate(w * 0.74, h * 0.66); g.rotate(-0.25); g.lineJoin = 'round';
  g.fillStyle = '#35dc8a'; g.strokeStyle = INK; g.lineWidth = 5;
  g.beginPath(); g.roundRect(-26, -18, 46, 38, 8); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-24, -6); g.lineTo(-50, -26); g.lineTo(-46, -32); g.lineTo(-20, -14); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.arc(4, -18, 13, Math.PI, 0); g.stroke();
  g.fillStyle = '#9be7ff'; for (const [x, y] of [[-54, -22], [-60, -12], [-56, -2]]) { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); }
  g.restore();
}
/** Static hugging its foil leaf. */
function drawStatic(g, w, h, mood) {
  if (drawCast(g, 'static', w / 2, h / 2, Math.min(w, h) * 0.98, mood) === false) { g.fillStyle = '#39c8ff'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.4, 0, 7); g.fill(); }
  g.save(); g.translate(w * 0.62, h * 0.72); g.rotate(-0.4); g.lineJoin = 'round';
  g.fillStyle = '#cdf5dc'; g.strokeStyle = INK; g.lineWidth = 5;
  g.beginPath(); g.moveTo(-30, 14); g.bezierCurveTo(-28, -16, 4, -30, 34, -26); g.bezierCurveTo(32, 4, 8, 22, -30, 14); g.closePath(); g.fill(); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.moveTo(-24, 10); g.lineTo(22, -18); g.stroke();
  g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(0, -10, 8, 3, -0.6, 0, 7); g.fill();
  g.restore();
}
