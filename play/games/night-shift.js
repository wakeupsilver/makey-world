// MAKEY MAKEY WORLD — play/games/night-shift.js  ·  "Night Shift" (sci-05, The Wake-Up Machine; 4-PS3-4, 3-5-ETS1-1, 3-5-ETS1-3)
// Spec: docs/curriculum/games/night-shift.md. Content: web/data/quests/sci-05.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js, in the green
// science bezel (brand.css --path-sci) with relay-yard's energy bundle, so energy looks the same all over Spark Works.
//
// The night bench in the Power Station. A cardboard greenhouse stands on a long workbench; its door flops open onto a
// door switch (two foil jaws with a sponge spacer between). Four slots: STORE, SWITCH, OUTPUT and the SPACER knob.
// RUN (CLICK) opens the door ten times (a trial strip fills: a bell for a ring, a circle for a miss), then Static
// tiptoes past in a quiet minute (a ring now is a FALSE ring, a red star). The Wake-Up Card on the wall ticks its
// criteria. A failed run replays its worst trial in slow motion, close on the failure point, and the child changes
// ONE thing. SPACE is the child's own door switch: the toy, the real bench (ten real trials and a real quiet minute).
//
// Accuracy guards (spec §1, binding): devices change energy, nothing makes it (the generator box and the sun panel
// at night never ring); the switch is a GATE on the wire, never a store; the door's push only closes the gate, it is
// never drawn on the energy strip; one ring is never "it works"; the sim is fixed lists, no hidden luck.
//
// Pure, DOM-free functions are exported for Node tests (spec §11): need, storeWorks, outputTakes, trial, quiet, run,
// meets, changes, failurePoint, realBench, starsFor, selfTest
//   node -e "import('./web/play/games/night-shift.js').then(m=>console.log(m.selfTest(require('./web/data/quests/sci-05.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';
import { drawTo as drawCast } from '../../shared/cast.js';
/** The first sentence of a line (lean finish cards say at most two short things, docs/design/12). */
const firstSentence = (s) => { const t = String(s || ''); const m = t.match(/^.*?[.!?](?=\s|$)/); return m ? m[0] : t; };

export const meta = {
  id: 'night-shift', title: 'Night Shift', pathway: 'sci',
  controls: ['left', 'right', 'up', 'down', 'click', 'space'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure logic ───────────────────────────────────────────
export const SLOTS = Object.freeze(['store', 'switch', 'output', 'spacer']);
/** Remix triggers (spec §8): each one its own fixed pushes and bumps. */
export const REMIX_DOORS = Object.freeze({
  mat: Object.freeze({ label: 'STEP MAT', pushes: [7, 6, 7, 7, 6, 7, 6, 7, 7, 6], bumps: [2, 3, 4, 3, 2, 4], look: 'big pushes, big bumps' }),
  lid: Object.freeze({ label: 'LIFTED LID', pushes: [3, 2, 3, 3, 3, 2, 3, 3, 3, 3], bumps: [1, 1, 0, 1, 1, 1], look: 'small pushes, almost no bumps' }),
  ball: Object.freeze({ label: 'ROLLING BALL', pushes: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], bumps: [], look: 'the same push every time, no bumps' }),
});
const dict = (o, k) => (o && o[k]) || {};
const simOf = (cfg) => (cfg && cfg.sim) || {};
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** The door (or remix trigger) by id: { label, pushes[10], bumps[] }. */
export function doorOf(id, cfg) {
  const d = dict(simOf(cfg), 'doors')[id] || REMIX_DOORS[id];
  return d || { label: String(id || 'DOOR').toUpperCase(), pushes: new Array(10).fill(0), bumps: [] };
}
/** How hard a push must be to close the jaws: the spacer plus the switch's extra springiness. */
export function need(m, cfg) {
  const s = dict(cfg, 'switches')[m && m.switch];
  return num(m && m.spacer) + (s ? num(s.extra) : 0);
}
/** Can this store send current at this time of day? (always · day · never) */
export function storeWorks(store, time, cfg) {
  const s = dict(cfg, 'stores')[store];
  if (!s) return false;
  return s.works === 'always' || (s.works === 'day' && time === 'day');
}
/** Does this output take in current (and change it into sound or light)? */
export function outputTakes(output, cfg) {
  const o = dict(cfg, 'outputs')[output];
  return !!(o && o.in === 'current');
}
function pushOf(m, d, i, cfg) {
  const pl = dict(simOf(cfg), 'places')[m && m.place];
  return num(d.pushes[i]) + (pl ? num(pl.push) : 0);
}
/** One door opening: 'ring' or 'miss'. */
export function trial(m, door, i, cfg, time = 'night') {
  const d = typeof door === 'string' ? doorOf(door, cfg) : door;
  return pushOf(m, d, i, cfg) >= need(m, cfg) && storeWorks(m.store, time, cfg) && outputTakes(m.output, cfg) ? 'ring' : 'miss';
}
/** The quiet minute: how many of Static's bumps ring the chime (false rings). */
export function quiet(m, door, cfg, time = 'night') {
  const d = typeof door === 'string' ? doorOf(door, cfg) : door;
  if (!storeWorks(m.store, time, cfg) || !outputTakes(m.output, cfg)) return 0;
  const n = need(m, cfg);
  return (d.bumps || []).filter((b) => num(b) >= n).length;
}
/** Ten trials and a quiet minute. Every run of the same machine on the same door gives the same numbers. */
export function run(m, doorId, time, cfg) {
  const d = doorOf(doorId, cfg);
  const n = need(m, cfg);
  const works = storeWorks(m.store, time, cfg), takes = outputTakes(m.output, cfg);
  const trials = d.pushes.map((_, i) => { const push = pushOf(m, d, i, cfg); const closes = push >= n; return { i, push, need: n, closes, ring: closes && works && takes }; });
  const bumps = (d.bumps || []).map((b, i) => { const closes = num(b) >= n; return { i, bump: num(b), need: n, closes, ring: closes && works && takes }; });
  const rings = trials.filter((t) => t.ring).length;
  const falseRings = bumps.filter((b) => b.ring).length;
  let worst = null;
  if (rings < 9) {
    if (!works || !takes) worst = { kind: 'trial', i: 0 };
    else { const miss = trials.filter((t) => !t.ring).sort((a, b) => a.push - b.push || a.i - b.i)[0]; worst = { kind: 'trial', i: miss ? miss.i : 0 }; }
  } else if (falseRings) worst = { kind: 'bump', i: bumps.findIndex((b) => b.ring) };
  return { rings, falseRings, trials, bumps, need: n, works, takes, output: m.output, worst, door: doorId, time };
}
/** Does a run meet the goal? (default: the Wake-Up Card, 9 of 10 and no false rings) */
export function meets(res, goal = {}) {
  if (!res) return false;
  const g = goal || {};
  return res.rings >= num(g.rings, 9) && res.falseRings <= num(g.falseRings, 0) && (!g.output || res.output === g.output);
}
/** How many slots differ between two machines (store, switch, output, spacer, place). */
export function changes(a, b) {
  if (!a || !b) return 0;
  return ['store', 'switch', 'output', 'spacer', 'place', 'trigger'].filter((k) => (a[k] == null ? null : a[k]) !== (b[k] == null ? null : b[k])).length;
}
/** The failure point of a run: tooStiff | tooLoose | noStore | generator | sunNight | noOutput | needBoth | null. */
export function failurePoint(m, res, cfg, goal = {}) {
  if (!res) return null;
  const g = goal || {};
  if (!res.works) {
    const s = dict(cfg, 'stores')[m.store];
    if (m.store === 'generator' || (s && s.trap)) return 'generator';
    if (s && s.works === 'day') return 'sunNight';
    return 'noStore';
  }
  if (!res.takes) return 'noOutput';
  if (res.rings < num(g.rings, 9)) return 'tooStiff';
  if (res.falseRings > num(g.falseRings, 0)) return 'tooLoose';
  if (g.output && m.output !== g.output) return 'needBoth';
  return null;
}
/**
 * The real bench (config.realBench) from timed key events, all in ms from the start:
 *   { downs: [t…], ups: [t…], windows: [[from, to]…], quiet: [from, to] | null }
 * A press in a window is a ring (presses closer than debounceMs count once); a window with none is a miss; a press
 * outside every window (or in the quiet minute) is a false ring; SPACE down for 3 s before a window opens is stuck.
 */
export function realBench(ev, cfg) {
  const rb = (cfg && cfg.realBench) || {};
  const deb = num(rb.debounceMs, 300);
  const downs = ((ev && ev.downs) || []).slice().sort((a, b) => a - b);
  const ups = ((ev && ev.ups) || []).slice().sort((a, b) => a - b);
  const wins = (ev && ev.windows) || [];
  const counted = [];
  let last = -Infinity;
  for (const t of downs) { if (t - last >= deb) counted.push(t); last = t; }
  const inWin = (t) => wins.findIndex(([a, b]) => t >= a && t <= b);
  const trials = wins.map(([a, b]) => (counted.some((t) => t >= a && t <= b) ? 'ring' : 'miss'));
  const rings = trials.filter((x) => x === 'ring').length;
  const falseRings = counted.filter((t) => inWin(t) < 0).length;
  let stuck = false;
  for (const [a] of wins) {
    const d = downs.filter((t) => t <= a - 3000).pop();
    if (d == null) continue;
    const u = ups.find((t) => t > d);
    if (u == null || u >= a) { stuck = true; break; }
  }
  return { rings, misses: wins.length - rings, falseRings, stuck, trials };
}
/** ★ the greenhouse machine met the card · ★★ within two runs, one change at a time · ★★★ and the true chain before any hint. */
export function starsFor(s) {
  const st = s || {};
  if (!st.met) return 1;
  const two = num(st.runsToMeet, 99) <= 2 && st.oneChange !== false;
  return 1 + (two ? 1 : 0) + (two && st.chainFirst ? 1 : 0);
}

const LOG_RE = { rings: /rang\s+(\d+)\s+(?:times\s+)?(?:out\s+)?of\s+10/i, falseN: /(\d+)\s+times?\s+by itself/i, never: /never by itself/i, mats: /(\d+)\s+materials/i };
/** A test log written as words ("Rang 9 of 10, never by itself, 5 materials") → { rings, falseRings, materials }. */
export function readLog(text) {
  const s = String(text || '');
  const r = LOG_RE.rings.exec(s), f = LOG_RE.falseN.exec(s), m = LOG_RE.mats.exec(s);
  return { rings: r ? Number(r[1]) : 0, falseRings: f ? Number(f[1]) : 0, materials: m ? Number(m[1]) : null };
}
const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !['use', 'the', 'and', 'out', 'when'].includes(w));
/** Which list of the card a sorted line belongs to: 0 criteria, 1 constraints, -1 neither. */
export function cardSide(line, card) {
  const lw = words(line);
  let best = { side: -1, score: 0 };
  [(card && card.criteria) || [], (card && card.constraints) || []].forEach((list, side) => {
    for (const e of list) { const ew = new Set(words(e.text)); const sc = lw.filter((w) => ew.has(w)).length / Math.max(1, lw.length); if (sc > best.score) best = { side, score: sc }; }
  });
  return best.score >= 0.6 ? best.side : -1;
}

/** Checks the whole content (spec §11). Returns a list of problems ([] = all good). */
export function selfTest(config) {
  const C = config || {};
  const P = [];
  const levels = C.levels || [];
  if (levels.length !== 6) P.push(`expected 6 levels, found ${levels.length}`);
  const sp = C.spacer || { min: 1, max: 5 };
  const spacers = []; for (let s = num(sp.min, 1); s <= num(sp.max, 5); s++) spacers.push(s);
  const known = (k, id) => Object.prototype.hasOwnProperty.call(dict(C, k), id);
  const checkMachine = (m, where) => {
    if (!m) return;
    if (m.store != null && !known('stores', m.store)) P.push(`${where}: unknown store "${m.store}"`);
    if (m.switch != null && !known('switches', m.switch)) P.push(`${where}: unknown switch "${m.switch}"`);
    if (m.output != null && !known('outputs', m.output)) P.push(`${where}: unknown output "${m.output}"`);
  };
  let items = 0;
  levels.forEach((lv, li) => {
    const answers = [];
    (lv.items || []).forEach((it, ii) => {
      items++;
      const where = `level ${li + 1} item ${ii + 1} (${it.type})`;
      const door = it.door || 'bench', time = it.time || 'night';
      if ((it.door) && !dict(simOf(C), 'doors')[it.door]) P.push(`${where}: unknown door "${it.door}"`);
      checkMachine(it.start, where);
      const choiceSets = [];
      if (Array.isArray(it.choices)) choiceSets.push([it.choices, it.answer]);
      if (it.predict) choiceSets.push([it.predict.choices, it.predict.answer]);
      for (const [ch, a] of choiceSets) {
        if (!(Number.isInteger(a) && a >= 0 && a < (ch || []).length)) P.push(`${where}: answer out of range`);
        answers.push(a);
      }
      if (it.type === 'machine' && it.expect && !it.guided) {
        const r = run(it.start, door, time, C);
        if (r.rings !== it.expect.rings || r.falseRings !== it.expect.falseRings) P.push(`${where}: expect ${it.expect.rings}/${it.expect.falseRings} but the run gives ${r.rings}/${r.falseRings}`);
      }
      if (it.type === 'machine' && it.expect && it.guided) {
        {
          const m = { ...it.start };
          for (const s of it.script || []) { if (!s.say || !s.wait) P.push(`${where}: a script step needs say and wait`); const mm = /^(store|switch|output):(\w+)$/.exec(s.wait || ''); if (mm) m[mm[1]] = mm[2]; }
          const g = run(m, door, time, C);
          if (g.rings !== it.expect.rings || g.falseRings !== it.expect.falseRings) P.push(`${where}: the guided machine gives ${g.rings}/${g.falseRings}, not the expected ${it.expect.rings}/${it.expect.falseRings}`);
        }
      }
      if (it.type === 'fix') {
        const ok = (s) => meets(run({ ...it.start, spacer: s }, door, time, C), it.goal);
        const accept = Array.isArray(it.accept) ? it.accept : [it.answerSpacer];
        for (const s of accept) if (!ok(s)) P.push(`${where}: spacer ${s} does not meet the goal`);
        for (const s of spacers) if (!accept.includes(s) && ok(s)) P.push(`${where}: spacer ${s} also meets the goal (list it in accept)`);
        if (ok(it.start.spacer) && !Array.isArray(it.accept)) P.push(`${where}: the start already meets the goal`);
      }
      if (it.type === 'store') {
        const r = run({ store: it.store, switch: 'sponge', output: 'chime', spacer: 4 }, door, time, C);
        const yes = /^yes/i.test(String(it.predict && it.predict.choices[it.predict.answer]));
        if (yes !== r.rings > 0) P.push(`${where}: the predict answer says ${yes ? 'it rings' : 'it does not ring'}, the run says ${r.rings} rings`);
      }
      if (it.type === 'design' && it.goal) {
        const places = it.places ? Object.keys(dict(simOf(C), 'places')) : [it.start && it.start.place];
        let found = false;
        for (const st of Object.keys(dict(C, 'stores'))) for (const sw of Object.keys(dict(C, 'switches'))) for (const o of Object.keys(dict(C, 'outputs'))) for (const s of spacers) for (const pl of places) {
          if (meets(run({ store: st, switch: sw, output: o, spacer: s, place: pl }, door, time, C), it.goal)) found = true;
        }
        if (!found) P.push(`${where}: no machine meets the goal`);
        if (it.answer) {
          const m = { ...it.start, ...it.answer };
          if (!meets(run(m, door, time, C), it.goal)) P.push(`${where}: the answer machine does not meet the goal`);
          if (it.places) for (const s of spacers) if (meets(run({ ...it.start, spacer: s, place: 'near' }, door, time, C), it.goal)) P.push(`${where}: spacer ${s} works near the hinge`);
        }
      }
      if (it.type === 'sort') {
        const side = cardSide(it.line, C.card);
        if (side < 0) P.push(`${where}: "${it.line}" is not on the Wake-Up Card`);
        else if (side !== it.answer) P.push(`${where}: "${it.line}" is a ${side ? 'constraint' : 'criterion'} on the card`);
      }
      if (it.type === 'logs') {
        const good = (it.choices || []).map((c) => { const l = readLog(c); return l.rings >= 9 && l.falseRings === 0 && (l.materials == null || l.materials <= 6); });
        good.forEach((g, i) => { if (g !== (i === it.answer)) P.push(`${where}: log ${i + 1} ${g ? 'meets' : 'does not meet'} the card`); });
      }
    });
    if (answers.length >= 2 && new Set(answers).size < 2) P.push(`level ${li + 1}: every answer is choice ${answers[0] + 1}`);
  });
  if (items < 20) P.push(`only ${items} items (spec: 22)`);
  // sweet spots (spec §5)
  if (dict(simOf(C), 'doors').bench) {
    const w = spacers.filter((s) => meets(run({ store: 'laptop', switch: 'sponge', output: 'chime', spacer: s }, 'bench', 'night', C)));
    if (w.length !== 1) P.push(`the test door's sponge sweet spot is not unique (${w.join(', ')})`);
  }
  if (dict(simOf(C), 'doors').catflap) {
    if (spacers.some((s) => meets(run({ store: 'laptop', switch: 'sponge', output: 'chime', spacer: s, place: 'near' }, 'catflap', 'night', C)))) P.push('a spacer works near the cat flap hinge');
    if (!spacers.some((s) => meets(run({ store: 'laptop', switch: 'sponge', output: 'chime', spacer: s, place: 'edge' }, 'catflap', 'night', C)))) P.push('no spacer works at the cat flap edge');
  }
  for (const door of Object.keys(dict(simOf(C), 'doors')).concat(Object.keys(REMIX_DOORS))) for (const t of ['night', 'day']) for (const s of spacers) {
    for (const st of ['generator', 'none']) if (known('stores', st) && run({ store: st, switch: 'sponge', output: 'chime', spacer: s }, door, t, C).rings + quiet({ store: st, switch: 'sponge', output: 'chime', spacer: s }, door, C, t) > 0) P.push(`"${st}" rings on the ${door} door`);
  }
  if (known('stores', 'sun')) {
    if (run({ store: 'sun', switch: 'sponge', output: 'chime', spacer: 4 }, 'bench', 'night', C).rings) P.push('the sun panel rings at night');
    if (!run({ store: 'sun', switch: 'sponge', output: 'chime', spacer: 4 }, 'bench', 'day', C).rings) P.push('the sun panel does not ring by day');
  }
  // every remix trigger can meet the card
  for (const id of Object.keys(REMIX_DOORS)) {
    let ok = false;
    for (const sw of Object.keys(dict(C, 'switches'))) for (const s of spacers) if (meets(run({ store: 'laptop', switch: sw, output: 'both', spacer: s, trigger: id }, id, 'night', C))) ok = true;
    if (!ok) P.push(`remix trigger ${id}: nothing meets the card`);
  }
  // the real bench
  const rb = realBench({ downs: [500, 650, 9000], ups: [560, 700, 9100], windows: [[400, 1400], [2000, 3000]], quiet: [5000, 10000] }, C);
  if (rb.rings !== 1 || rb.misses !== 1 || rb.falseRings !== 1 || rb.stuck) P.push(`realBench miscounts: ${JSON.stringify(rb)}`);
  if (!realBench({ downs: [0], ups: [6000], windows: [[4000, 5000]] }, C).stuck) P.push('realBench misses a stuck switch');
  // accuracy guard: no line says a device makes or creates energy
  const said = JSON.stringify({ f: C.feedbackLines, h: C.hints, a: levels.map((lv) => (lv.items || []).map((it) => [it.say, it.after, it.story, it.ask, (it.script || []).map((s) => s.say)])), s: Object.values(dict(C, 'stores')).map((s) => s.say) });
  // a line that denies it may say it ("No device makes energy from nothing")
  const bad = /(makes|made|creates|created)\s+(the\s+)?energy/i.exec(said.replace(/\b(no \w+|never|nothing|cannot|can't)\s+(makes?|creates?)\s+energy/gi, ''));
  if (bad) P.push(`a feedback line says "${bad[0]}"`);
  if (starsFor({ met: true, runsToMeet: 2, oneChange: true, chainFirst: true }) !== 3) P.push('a perfect finale does not earn 3 stars');
  return P;
}

// ─────────────────────────────────────────── look ───────────────────────────────────────────
const INK = '#1f1a2e';
const X = { store: -9.4, sw: -3.7, out: 1.9, knob: 6.7, bed: 12.7 };
const ROWZ = 0.95;
const GH = { x: X.sw, z: -2.35, w: 3.9, d: 2.3, h: 2.35 };
const HINGE = { y: 0.34, z: -1.08 };
const DOOR_L = 1.6;
const CONTACT_Z = ROWZ - 0.55;      // the door's edge lands on the back of the top jaw
const STATIC_HOME = [9.9, 0, 3.5];
const BULB = [-0.6, 5.5, -0.9];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const SVG = (vb, body, w = 24) => `<svg viewBox="${vb}" width="${w}" height="${w}" aria-hidden="true">${body}</svg>`;
const ST = `stroke="${INK}" stroke-width="2" stroke-linejoin="round"`;
const ICON = {
  laptop: SVG('0 0 24 24', `<rect x="4" y="4" width="16" height="11" rx="2" fill="#1a9fd6" ${ST}/><rect x="9" y="7" width="7" height="5" rx="1" fill="#8ec640" stroke="#fff" stroke-width="1.2"/><path d="M2 17h20l-2 3H4z" fill="#c5c9ce" ${ST}/>`),
  pack: SVG('0 0 24 24', `<rect x="3" y="8" width="18" height="12" rx="2.5" fill="#e8112d" ${ST}/><path d="M8.5 8V6a3.5 3.5 0 0 1 7 0v2" fill="none" ${ST}/><rect x="10" y="12" width="4" height="4" rx="1" fill="#ffd21a" stroke="${INK}" stroke-width="1.4"/>`),
  sun: SVG('0 0 24 24', `<circle cx="12" cy="12" r="5" fill="#ffd21a" ${ST}/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M5 19l2-2" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`),
  generator: SVG('0 0 24 24', `<rect x="3" y="7" width="14" height="13" rx="1.5" fill="#d9a066" ${ST}/><path d="M3 11h14M3 15h14" stroke="#9a6a3a" stroke-width="1.5"/><path d="M17 12h3v-5h2" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`),
  none: SVG('0 0 24 24', `<circle cx="12" cy="12" r="8" fill="#fff" stroke="${INK}" stroke-width="2" stroke-dasharray="3 3"/>`),
  hinge: SVG('0 0 24 24', `<path d="M3 18L21 18M3 18L19 7" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/><path d="M6 17.5L20 17.5M6 16L17 8.6" stroke="#c5c9ce" stroke-width="2"/>`),
  sponge: SVG('0 0 24 24', `<rect x="2" y="5" width="20" height="3" rx="1" fill="#c5c9ce" ${ST}/><rect x="3" y="9" width="4" height="6" rx="1" fill="#ffd21a" stroke="${INK}" stroke-width="1.5"/><rect x="17" y="9" width="4" height="6" rx="1" fill="#ffd21a" stroke="${INK}" stroke-width="1.5"/><rect x="2" y="16" width="20" height="3" rx="1" fill="#c5c9ce" ${ST}/>`),
  wiper: SVG('0 0 24 24', `<path d="M4 6Q12 13 20 9" fill="none" stroke="#c5c9ce" stroke-width="4" stroke-linecap="round"/><path d="M4 6Q12 13 20 9" fill="none" stroke="${INK}" stroke-width="1.2"/><rect x="3" y="16" width="18" height="3" rx="1" fill="#c5c9ce" ${ST}/>`),
  chime: SVG('0 0 24 24', `<path d="M5 17h14l-1.8-2.4V10a5.2 5.2 0 0 0-10.4 0v4.6z" fill="#ffd21a" ${ST}/><circle cx="12" cy="19.6" r="2" fill="${INK}"/>`),
  lamp: SVG('0 0 24 24', `<path d="M12 2.5a6.2 6.2 0 0 0-3.6 11.2V16h7.2v-2.3A6.2 6.2 0 0 0 12 2.5z" fill="#ffe566" ${ST}/><rect x="8.8" y="17" width="6.4" height="4" rx="1.2" fill="#5f5f6b" stroke="${INK}" stroke-width="1.6"/>`),
  both: SVG('0 0 34 24', `<path d="M2 17h12l-1.6-2.2V10.5a4.4 4.4 0 0 0-8.8 0v4.3z" fill="#ffd21a" ${ST}/><circle cx="8" cy="19.6" r="1.8" fill="${INK}"/><path d="M25 3a5 5 0 0 0-2.9 9.1V14h5.8v-1.9A5 5 0 0 0 25 3z" fill="#ffe566" ${ST}/><rect x="22.4" y="15" width="5.2" height="3.6" rx="1" fill="#5f5f6b" stroke="${INK}" stroke-width="1.4"/>`, 32),
  bell: SVG('0 0 24 24', `<path d="M5 17h14l-1.8-2.4V10a5.2 5.2 0 0 0-10.4 0v4.6z" fill="#ffd21a" ${ST}/><circle cx="12" cy="19.6" r="2" fill="${INK}"/>`, 22),
  star: SVG('0 0 24 24', `<path d="M12 2.5l2.9 6.2 6.6.7-5 4.5 1.4 6.6L12 17.2 6.1 20.5l1.4-6.6-5-4.5 6.6-.7z" fill="#e8112d" ${ST}/>`, 20),
  lock: '<svg class="ns-lock" viewBox="0 0 16 18" width="14" height="16" role="img" aria-label="locked"><rect x="2" y="8" width="12" height="9" rx="2" fill="#1f1a2e"/><path d="M5 8V5.5a3 3 0 0 1 6 0V8" fill="none" stroke="#1f1a2e" stroke-width="2.4"/></svg>',
  card: '<svg viewBox="0 0 40 30" width="36" height="27" aria-hidden="true"><path d="M3 25L37 25L33 7L3 25Z" fill="#fff" stroke="#1f1a2e" stroke-width="3" stroke-linejoin="round"/><path d="M8 23L33 23M9 20.5L31 10" stroke="#c5c9ce" stroke-width="2.5"/><rect x="28" y="16" width="6" height="6" rx="1.5" fill="#ffd21a" stroke="#1f1a2e" stroke-width="1.6"/></svg>',
  moon: SVG('0 0 24 24', `<path d="M15 3a9 9 0 1 0 6 14A7 7 0 0 1 15 3z" fill="#ffe566" ${ST}/>`, 22),
};
const TRIG_ICON = { mat: SVG('0 0 24 24', `<rect x="2" y="13" width="20" height="7" rx="3" fill="#ff5068" ${ST}/><path d="M9 4c3 0 4 3 4 5v3H7V8c0-2 0-4 2-4z" fill="#fff" ${ST}/>`), lid: SVG('0 0 24 24', `<rect x="3" y="11" width="18" height="9" rx="1.5" fill="#d9a066" ${ST}/><path d="M3 9l16-6 2 3L5 12z" fill="#ff6a13" ${ST}/>`), ball: SVG('0 0 24 24', `<circle cx="12" cy="12" r="8" fill="#35dc8a" ${ST}/><path d="M5 9q7 4 14 0" fill="none" stroke="#fff" stroke-width="2"/>`) };

const GAME_CSS = `
.s25-tool__glyph.kc-has-cap{display:flex;flex-direction:column;align-items:center;gap:3px}
.s25-tool__glyph.kc-has-cap svg{display:block;height:22px;width:auto}
.kc-cap{display:block;font-size:13px;line-height:1}
.ns-carded .s25-pins,.ns-carded .ns-ohm,.ns-carded .ns-left,.ns-carded .ns-energy,.ns-carded .ns-real,.ns-carded .ns-wall{visibility:hidden}
.ns-wall{position:absolute;left:14px;top:12px;width:292px;padding:30px 12px 10px;border-radius:16px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};z-index:3;
  pointer-events:none;transform:rotate(-1.2deg);font-family:var(--font-read)}
.ns-wall::before{content:'';position:absolute;left:50%;top:-9px;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:#e8112d;border:3px solid ${INK}}
.ns-wall__k{position:absolute;top:-16px;left:14px;padding:3px 12px 4px;border-radius:9px;background:#00b85c;color:${INK};border:3px solid ${INK};font-family:var(--font-shout);font-size:var(--type-xs);transform:rotate(-3deg);box-shadow:2px 2px 0 ${INK};white-space:nowrap}
.ns-wall__h{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#00552a;margin:2px 0 3px}
.ns-wall__h.is-lim{color:#5f5f6b;margin-top:7px}
.ns-row{display:flex;align-items:center;gap:8px;font-weight:600;font-size:var(--type-xs);line-height:1.2;margin:4px 0;transition:opacity .3s}
.ns-row.is-hid{opacity:.55}
.ns-row.is-hid>span:not(.ns-tick){color:transparent;background:#d8f6ff;border-radius:6px;width:190px;white-space:nowrap;overflow:hidden}
.ns-row.is-hid small{display:none}
.ns-row.is-hid .ns-tick{border-style:dashed;border-color:#c5c9ce}
.ns-row.is-dim{opacity:.45}
.ns-row.is-pop{animation:s25-pop .45s ease-out}
.ns-row small{font-family:var(--font-label);font-weight:400;font-size:var(--type-xs);color:#5f5f6b;letter-spacing:var(--track-label);margin-left:auto}
.ns-tick{flex:none;display:grid;place-items:center;width:24px;height:24px;border-radius:6px;border:3px solid ${INK};background:#fff;font-family:var(--font-shout);font-size:var(--type-xs);line-height:1;color:#fff}
.ns-tick.is-on{background:#8ec640;color:#173300;animation:s25-pop .4s ease-out}
.ns-tick.is-off{background:#ffd6d0;color:#7d0718}
.ns-row.is-limit .ns-tick{border-style:dashed}
.ns-ohm{position:absolute;right:16px;top:14px;max-width:min(400px,33%);font-size:var(--type-m);z-index:4;pointer-events:none}
.ns-ohm::after{content:'';position:absolute;right:66px;bottom:-22px;width:26px;height:22px;background:#fff;border:4px solid ${INK};border-top:0;border-left:0;transform:skewX(28deg);border-radius:0 0 6px 0}
.ns-ohm .s25-bubble__who{background:#00b85c;color:${INK}}
.ns-static{max-width:250px;font-size:var(--type-s);padding:9px 13px 11px;line-height:1.25}
.ns-static .s25-bubble__who{background:#9ea3a8;color:#1f1a2e}
.ns-sb{z-index:6}
.ns-left{position:absolute;left:14px;bottom:44px;display:flex;flex-direction:column;align-items:flex-start;gap:8px;z-index:3;pointer-events:none;max-width:calc(100% - 28px)}
.ns-top{display:block;position:absolute;left:322px;top:14px;max-width:calc(100% - 750px);z-index:3;pointer-events:none;white-space:normal;line-height:1.4;font-size:var(--type-s)}
.ns-top:empty{display:none}
.ns-top b{font-family:var(--font-shout);font-weight:400;font-size:var(--type-xs);color:#fff;background:#00873f;border:3px solid ${INK};border-radius:9px;padding:2px 8px 3px;white-space:nowrap;vertical-align:middle;margin-right:4px}
.ns-top .s25-key{display:inline-grid;height:26px;min-width:28px;width:auto;white-space:nowrap;font-size:13px;padding:0 6px;box-shadow:0 2px 0 ${INK};vertical-align:middle;margin:0 2px}
.ns-trials{display:flex;flex-direction:column;gap:5px;padding:7px 10px 8px;border-radius:16px;background:#fff;border:3px solid ${INK};box-shadow:4px 4px 0 ${INK}}
.ns-trials:empty{display:none}
.ns-trow{display:flex;align-items:center;gap:4px}
.ns-trow.is-prev{opacity:.7}
.ns-trow.is-prev .ns-tb{width:21px;height:21px;border-radius:6px}.ns-trow.is-prev .ns-tb svg{width:15px;height:15px}
.ns-trow.is-prev .ns-tb.is-miss::after{width:9px;height:9px;border-width:2px}
.ns-trow.is-prev .ns-qd{width:14px;height:14px}.ns-trow.is-prev .ns-qd svg{width:13px;height:13px}
.ns-trow__k{flex:none;min-width:62px;font-family:var(--font-shout);font-size:var(--type-xs);color:#00552a;margin-right:4px}
.ns-tb{flex:none;display:grid;place-items:center;width:31px;height:31px;border-radius:8px;background:#e3e6ec;border:2px solid #9ea3a8}
.ns-tb.is-ring{background:#ffd21a;border-color:${INK};animation:s25-pop .3s ease-out}
.ns-tb.is-miss{background:#fff;border-color:#9ea3a8}
.ns-tb.is-miss::after{content:'';width:15px;height:15px;border-radius:50%;border:3px solid #6f757c}
.ns-tb.is-now{outline:3px solid ${INK};outline-offset:1px}
.ns-tb.is-worst{outline:4px dashed #e8112d;outline-offset:2px}
.ns-qk{flex:none;display:flex;align-items:center;gap:3px;margin-left:8px;font-family:var(--font-label);font-size:var(--type-xs);color:#4a4458;letter-spacing:var(--track-label)}
.ns-qd{flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#e3e6ec;border:2px solid #9ea3a8}
.ns-qd.is-calm{background:#9be8bb;border-color:${INK}}
.ns-qd.is-false{background:#fff;border-color:#e8112d;width:24px;height:24px;animation:s25-pop .35s ease-out}
.ns-trow__r{flex:none;margin-left:8px;font-family:var(--font-shout);font-size:var(--type-xs);color:${INK};white-space:nowrap}
.ns-trow__r i{font-style:normal;color:#b80c22}
.ns-trow__c{flex:none;margin-left:6px;padding:1px 7px 2px;border-radius:8px;background:#00b85c;color:${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);white-space:nowrap}
.ns-trow__c.is-two{background:#ff9450;color:${INK}}
.ns-energy{display:flex;align-items:center;gap:4px;padding:5px 10px 6px 8px;border-radius:14px;
  background:#fff;border:3px solid ${INK};box-shadow:4px 4px 0 ${INK};pointer-events:none}
.ns-energy__k{font-family:var(--font-shout);font-size:var(--type-xs);line-height:1.05;color:#00552a;text-align:left;margin-right:4px;white-space:normal;width:84px}
.ns-e{display:inline-flex;align-items:center;gap:3px;padding:2px 8px 3px;border-radius:10px;background:#e3e6ec;color:#4a4458;border:2px solid #9ea3a8;font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);white-space:nowrap;transition:background .15s,color .15s}
.ns-e.is-lit{background:#ffd21a;color:${INK};border-color:${INK};box-shadow:0 0 14px 2px rgba(255,229,102,.75)}
.ns-e.is-gate{background:transparent;border-style:dashed}
.ns-e.is-gate.is-lit{background:#35dc8a;color:${INK};box-shadow:0 0 12px 2px rgba(53,220,138,.6)}
.ns-e.is-spread.is-lit{background:#ff9450}
.ns-e.is-no{background:#ffd6d0;color:#7d0718;border-color:${INK}}
.ns-ar{color:#6f757c;font-family:var(--font-shout);font-size:var(--type-xs)}
.ns-e svg{width:18px;height:18px;flex:none}
.ns-slot{display:inline-flex;align-items:center;gap:6px;font-family:var(--font-label);font-size:var(--type-s);padding:2px 10px 3px;border-width:3px;box-shadow:2px 2px 0 ${INK};letter-spacing:var(--track-label);flex-direction:column;gap:0;line-height:1.05;text-align:center}
.ns-slot__k{font-family:var(--font-shout);font-size:var(--type-xs);color:#00552a}
.ns-slot__v{display:inline-flex;align-items:center;gap:5px}
.ns-slot svg{display:block}
.ns-slot.is-cur{outline:4px solid #35dc8a;outline-offset:2px;background:#fff8f6}
.ns-slot.is-cur .ns-slot__v::before{content:'▲▼';font-family:var(--font-shout);font-size:var(--type-xs);letter-spacing:-1px;color:#00552a;margin-right:2px}
.ns-slot.is-locked .ns-slot__v::before{content:none}
.ns-slot.is-bad{background:#ffd6d0;animation:ns-wob .5s ease-in-out 2}
.ns-slot.is-changed{animation:s25-pop .35s ease-out}
.ns-lock{margin-left:2px;opacity:.75}
@keyframes ns-wob{25%{transform:rotate(-4deg)}75%{transform:rotate(4deg)}}
.ns-chip{font-family:var(--font-read);font-weight:700;font-size:var(--type-s);letter-spacing:0;padding:2px 10px 3px;background:#fff;animation:ns-chip 1.9s ease-out forwards}
.ns-chip.is-push{font-family:var(--font-shout);font-weight:400;font-size:var(--type-xs);background:#fff3b8}
.ns-chip.is-touch{font-family:var(--font-shout);font-weight:400;font-size:var(--type-xs);background:#35dc8a}
.ns-chip.is-gap{font-family:var(--font-shout);font-weight:400;font-size:var(--type-s);background:#e8112d;color:#fff}
.ns-chip.is-warm{background:#ffe3c2;font-family:var(--font-shout);font-weight:400;font-size:var(--type-xs)}
.ns-chip.is-bump{font-family:var(--font-shout);font-weight:400;font-size:var(--type-xs);background:#d8f6ff}
@keyframes ns-chip{0%{transform:scale(.5);opacity:0}12%{transform:scale(1.1);opacity:1}20%{transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:translateY(-14px)}}
.ns-need{font-family:var(--font-shout);font-size:var(--type-xs);padding:2px 9px 3px;background:${INK};color:#fff;border-color:#fff;box-shadow:2px 2px 0 rgba(0,0,0,.4)}
.ns-need i{font-style:normal;color:#ffd21a}
.ns-need.is-yes{background:#35dc8a;color:${INK};border-color:${INK}}.ns-need.is-yes i{color:#00552a}
.ns-need.is-no{background:#e8112d;color:#fff;border-color:${INK}}.ns-need.is-no i{color:#fff}
.ns-need.is-big{font-size:var(--type-s);padding:4px 12px 5px}
.ns-gate{font-family:var(--font-shout);font-size:var(--type-xs);padding:1px 8px 2px;background:#fff;border-style:dashed}
.ns-gate.is-shut{background:#35dc8a;border-style:solid}
.ns-sign{font-family:var(--font-shout);font-size:var(--type-xs);padding:2px 9px 3px;background:#ffd21a;transform:rotate(-4deg);transition:transform .3s}
.ns-sign.is-flip{background:#e8112d;color:#fff;transform:rotate(3deg) scaleX(-1)}
.ns-sign.is-flip span{display:inline-block;transform:scaleX(-1)}
.ns-door{font-family:var(--font-label);font-size:var(--type-xs);padding:1px 9px 2px;background:${INK};color:#fff;border-color:#fff;box-shadow:2px 2px 0 rgba(0,0,0,.4);letter-spacing:var(--track-label)}
.ns-station{font-family:var(--font-shout);font-size:var(--type-xs);background:#00b85c;color:${INK};transform:rotate(-2deg)}
.ns-z{font-family:var(--font-shout);color:#9be7ff;-webkit-text-stroke:2px ${INK};paint-order:stroke fill;font-size:26px;white-space:nowrap}
.ns-z span{display:inline-block;animation:ns-z 2.4s ease-in-out infinite}
.ns-z span:nth-child(2){font-size:32px;animation-delay:.5s}.ns-z span:nth-child(3){font-size:40px;animation-delay:1s}
@keyframes ns-z{0%{opacity:0;transform:translateY(8px)}30%{opacity:1}100%{opacity:0;transform:translateY(-22px)}}
.ns-fail{width:var(--d,120px);height:var(--d,120px);border-radius:50%;border:5px dashed #ff5068;box-shadow:0 0 0 3px #fff,inset 0 0 0 3px #fff;animation:ns-spin 6s linear infinite}
.ns-faillab{font-family:var(--font-shout);font-size:var(--type-xs);background:#e8112d;color:#fff;padding:2px 9px 3px}
@keyframes ns-spin{to{transform:rotate(360deg)}}
.ns-arrow{font-family:var(--font-shout);font-size:var(--type-hero);color:#00552a;-webkit-text-stroke:3px ${INK};paint-order:stroke fill;animation:ns-bob .6s ease-in-out infinite}
@keyframes ns-bob{50%{transform:translateY(-9px)}}
.ns-choices{display:grid;gap:9px;pointer-events:none;justify-items:start;max-width:100%}
.ns-ask{grid-column:1/-1;justify-self:start;max-width:620px;white-space:normal;text-align:left;font-family:var(--font-read);font-weight:700;font-size:var(--type-s);letter-spacing:0;padding:6px 16px 8px;line-height:1.3}
.ns-choice{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;max-width:300px;align-self:stretch;padding:7px 14px 9px;border-radius:18px;background:#fff;color:${INK};white-space:normal;text-align:center;
  border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};font-family:var(--font-read);font-weight:700;font-size:var(--type-s);line-height:1.2;transition:transform .15s,background .15s}
.ns-choice.is-sel{background:#ffd21a;transform:scale(1.05) rotate(-1.5deg)}
.ns-choice.is-x{opacity:.45;text-decoration:line-through}
.ns-choice.is-droop{animation:ns-droop .6s ease-out;background:#ffd6d0}
@keyframes ns-droop{30%{transform:rotate(6deg) translateY(8px)}100%{transform:none}}
.ns-mini{display:flex;gap:2px;align-items:center}
.ns-mini i{display:block;width:12px;height:12px;border-radius:3px;background:#ffd21a;border:1.5px solid ${INK}}
.ns-mini i.m{background:#fff}
.ns-mini b{display:block;width:12px;height:12px;margin-left:2px;background:#e8112d;clip-path:polygon(50% 0,62% 36%,100% 38%,70% 60%,80% 100%,50% 76%,20% 100%,30% 60%,0 38%,38% 36%)}
.ns-real{position:absolute;left:326px;top:14px;display:flex;align-items:center;gap:14px;padding:10px 20px 12px 12px;border-radius:22px;background:#fff;border:5px solid ${INK};
  box-shadow:6px 6px 0 ${INK};z-index:5;pointer-events:none;font-family:var(--font-read);max-width:min(450px,calc(100% - 760px))}
.ns-real[hidden]{display:none}
.ns-real.is-go{background:#ffd21a;animation:s25-pop .35s ease-out}
.ns-real.is-quiet{background:#d8f6ff}
.ns-real.is-stuck{background:#ffd6d0}
.ns-real__ring{flex:none;position:relative;width:74px;height:74px}
.ns-real__ring svg{position:absolute;inset:0}
.ns-real__n{position:absolute;inset:0;display:grid;place-items:center;font-family:var(--font-shout);font-size:var(--type-m);color:${INK}}
.ns-real__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#00552a}
.ns-real__t{font-family:var(--font-shout);font-size:var(--type-l);line-height:1.05;color:${INK}}
.ns-real__s{font-weight:600;font-size:var(--type-s);line-height:1.25;margin-top:2px}
.ns-inset{position:absolute;right:16px;top:120px;width:340px;padding:12px 14px 12px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};
  font-family:var(--font-read);font-weight:600;font-size:var(--type-s);line-height:1.3;animation:s25-pop .3s ease-out;z-index:4;pointer-events:none}
.ns-inset__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#00552a}
.ns-inset svg{display:block;width:100%;height:auto;margin-top:6px}
.ns-saved{display:flex;flex-wrap:wrap;gap:6px;max-width:560px}
.ns-saved span{font-family:var(--font-label);font-size:var(--type-xs);padding:2px 9px 3px;border-radius:10px;background:#8ec640;color:#173300;border:3px solid ${INK};letter-spacing:var(--track-label)}
.s25[data-motion=reduced] .ns-chip,.s25[data-motion=reduced] .ns-arrow,.s25[data-motion=reduced] .ns-z span,.s25[data-motion=reduced] .ns-fail,.s25[data-motion=reduced] .ns-slot.is-bad{animation:none}
.s25[data-motion=reduced] .ns-z span{opacity:.9}
/* ── lean screen (?ui=lean, docs/design/11 + 12): the goal on the line, keys under the game, only what the next action needs ── */
/* talk balloons with a tail down at whoever speaks (no name tags: the tail says who); --tail keeps it on the speaker */
.ns-bal{position:relative;overflow:visible;max-width:330px;font-size:var(--type-m);line-height:1.25;padding:10px 16px 11px}
.ns-bal .s25-bubble__who{display:none}
.ns-bal::before,.ns-bal::after{content:'';position:absolute;pointer-events:none}
.ns-bal::before{bottom:-23px;left:calc(50% - 13px + var(--tail,0px));width:26px;height:22px;background:${INK};clip-path:polygon(0 0,100% 0,50% 100%)}
.ns-bal::after{bottom:-15px;left:calc(50% - 8px + var(--tail,0px));width:16px;height:16px;background:#fff;clip-path:polygon(0 0,100% 0,50% 100%)}
.ns-bal.ns-sbal{max-width:280px}
/* Ohm lies in his bed in the corner: his balloon sits to the left of his face, its tail pointing right at him */
.ns-bal.ns-obal{max-width:360px}
.ns-bal.ns-obal::before{bottom:auto;left:auto;right:-23px;top:50%;margin-top:-13px;width:22px;height:26px;clip-path:polygon(0 0,100% 50%,0 100%)}
.ns-bal.ns-obal::after{bottom:auto;left:auto;right:-14px;top:50%;margin-top:-8px;width:15px;height:16px;clip-path:polygon(0 0,100% 50%,0 100%)}
/* keys: keycap + a small picture of what it does + one word; idle keys only fade (never dashed) */
.ns-kpic{flex:none;display:inline-grid;place-items:center;line-height:0}.ns-kpic[hidden]{display:none}
.ns-kpic svg{display:block;width:30px;height:30px;filter:drop-shadow(0 2px 0 rgba(31,26,46,.3))}
.ns-kpic svg[width="32"]{width:40px;height:30px}
.s25--full .ns-rail .s25-tool{min-width:0;padding:4px 16px 4px 7px}
.s25--full .ns-rail .s25-tool.is-off{filter:grayscale(.55);border-style:solid;opacity:.5}
.s25--full .ns-rail .s25-tool{transition:opacity .25s}
/* the trial strip: a paper tape on the bench's front edge (its own fixed place); it rests while a question is up */
.s25--full .ns-left{left:10px;right:10px;bottom:8px;align-items:center;max-width:none}
.s25--full .ns-left.is-ask .ns-trials{display:none}
.s25--full .ns-trials{background:#fffdf3;border-radius:6px;box-shadow:3px 3px 0 ${INK};padding:5px 10px 6px}
.s25--full .ns-choices{justify-items:center}
/* the run before sits on the tape as one slim line (only its boxes and its score), so the tape stays under the bench */
.s25--full .ns-trials{gap:2px}
.s25--full .ns-trow.is-prev .ns-tb{width:15px;height:15px;border-radius:4px;border-width:1.5px}.s25--full .ns-trow.is-prev .ns-tb svg{width:11px;height:11px}
.s25--full .ns-trow.is-prev .ns-tb.is-miss::after{width:6px;height:6px;border-width:1.5px}
.s25--full .ns-trow.is-prev .ns-qd{width:10px;height:10px;border-width:1.5px}.s25--full .ns-trow.is-prev .ns-qd svg{width:10px;height:10px}
.s25--full .ns-trow.is-prev .ns-trow__k,.s25--full .ns-trow.is-prev .ns-trow__c,.s25--full .ns-trow.is-prev .ns-qk svg{display:none}
.s25--full .ns-trow.is-prev .ns-trow__r{line-height:1}
/* the answer tiles: one line each where they can; the bench lifts so they sit on the floor in front of it */
.s25--full .ns-choice{max-width:360px;justify-self:stretch;padding:6px 16px 8px}
.s25--full .ns-ask.is-note{justify-self:center;background:#fff3b8;border-radius:6px;transform:rotate(-1deg);font-size:var(--type-m);max-width:600px;padding:4px 16px 6px}
/* the Wake-Up Card: pinned only while it is what you decide (the sort) or what a test checks (its unmet rules) */
.s25--full .ns-wall{width:auto;max-width:330px;padding:26px 14px 8px}
.s25--full .ns-wall[data-mode=off]{display:none}
.s25--full .ns-wall .ns-row{font-size:var(--type-s)}
.s25--full .ns-wall .ns-row.is-gone,.s25--full .ns-wall:not([data-mode=full]) .ns-wall__h{display:none}
.s25--full .ns-wall .ns-row.is-hid>span:not(.ns-tick){width:220px}
.s25--full .ns-wall .ns-row small{display:none}
/* the energy path rides along the bench's front edge, its chips only (no name over it) */
.s25--full .ns-energy{padding:3px 8px 4px 6px;gap:3px}
.s25--full .ns-energy__k{display:none}
/* the slot pills: role + part only (the keys already say ↑ ↓, a locked part simply has no part keys) */
.s25--full .ns-slot.is-cur .ns-slot__v::before{content:none}
.s25--full .ns-slot .ns-lock{display:none}
/* the real bench and the quiet minute: a small clock on the greenhouse (what to do is on the instruction line) */
.s25--full .ns-real{position:relative;left:auto;top:auto;max-width:none;gap:10px;padding:5px;border-width:4px;border-radius:50%;box-shadow:4px 4px 0 ${INK}}
.s25--full .ns-real__ring{width:54px;height:54px}.s25--full .ns-real__ring svg{width:54px;height:54px}
.s25--full .ns-real__n{font-size:var(--type-s)}
/* the worked example (hint rung 3): one fixed slot, a low strip top centre (Ohm, the card and the bench stay in view) */
.s25--full .ns-inset{top:6px;right:auto;left:0;right:0;margin:0 auto;width:min(540px,48%);display:grid;grid-template-columns:1fr 190px;column-gap:12px;align-items:center;
  padding:6px 12px 8px;line-height:1.25}
.s25--full .ns-inset__k{display:none}
.s25--full .ns-inset__t{grid-column:1}
.s25--full .ns-inset svg{grid-column:2;grid-row:1;margin-top:0}
/* the sound caption: one fixed slot, bottom right of the play area (never on the keys) */
.mmk.ns-on[data-ui=lean] .mmk-caption{left:auto;right:30px;bottom:172px;transform:none;max-width:300px;font-size:var(--type-s);text-align:left}
@media (max-width:1150px){
  .ns-bal{font-size:var(--type-s);max-width:280px}.ns-bal.ns-sbal{max-width:240px}
  .ns-kpic svg{width:26px;height:26px}.ns-kpic svg[width="32"]{width:34px;height:26px}
  .s25--full .ns-rail .ns-kpic[data-p=back],.s25--full .ns-rail .ns-kpic[data-p=next]{display:none}
  .s25--full .ns-rail{gap:6px}.s25--full .ns-rail .s25-tool{gap:6px;padding:4px 11px 4px 5px}
  .s25--full .ns-rail .s25-tool__glyph{min-width:32px;padding:0 5px}.s25--full .ns-rail .s25-tool--hint{margin-left:8px}
  .s25--full .ns-choice{max-width:320px}
  .mmk.ns-on[data-ui=lean] .mmk-caption{right:16px;max-width:240px}
}
`;
// Lean pictures on the keys (what each one does). ↑ / ↓ show the part they put in (the part's own icon), so the key bar
// reads "↑ CHIME" / "↓ NOTHING"; on the SPACER they read THICKER / THINNER.
const KPIC = (body) => `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true">${body}</svg>`;
const SPACER_PIC = (h, up) => KPIC(`<rect x="3" y="4" width="28" height="4" rx="1.5" fill="#c5c9ce" stroke="${INK}" stroke-width="1.8"/><rect x="4" y="${28 - h}" width="7" height="${h}" fill="#ffd21a" stroke="${INK}" stroke-width="1.8"/><rect x="23" y="${28 - h}" width="7" height="${h}" fill="#ffd21a" stroke="${INK}" stroke-width="1.8"/><rect x="3" y="28" width="28" height="4" rx="1.5" fill="#c5c9ce" stroke="${INK}" stroke-width="1.8"/><path d="${up ? 'M17 24V12m-4 4 4-4 4 4' : 'M17 12v12m-4-4 4 4 4-4'}" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`);
const KEY_PICS = {
  back: KPIC(`<ellipse cx="21" cy="22" rx="10" ry="5.5" fill="none" stroke="#35dc8a" stroke-width="4"/><ellipse cx="21" cy="22" rx="10" ry="5.5" fill="none" stroke="${INK}" stroke-width="1.6"/><path d="M13 9H3m4-4-4 4 4 4" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`),
  next: KPIC(`<ellipse cx="13" cy="22" rx="10" ry="5.5" fill="none" stroke="#35dc8a" stroke-width="4"/><ellipse cx="13" cy="22" rx="10" ry="5.5" fill="none" stroke="${INK}" stroke-width="1.6"/><path d="M21 9h10m-4-4 4 4-4 4" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`),
  thicker: SPACER_PIC(14, true), thinner: SPACER_PIC(6, false),
  run: KPIC(`<rect x="3" y="4" width="13" height="26" rx="1.5" fill="#d9a066" stroke="${INK}" stroke-width="2.2"/><circle cx="13" cy="17" r="1.6" fill="${INK}"/><path d="M19 9q8 8 0 16M23 6q11 11 0 22" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`),
  pick: KPIC(`<circle cx="17" cy="17" r="13" fill="#35dc8a" stroke="${INK}" stroke-width="2.6"/><path d="M10 17.5l5 5 9-10" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`),
  go: KPIC(`<path d="M5 17h20" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/><path d="M18 8l9 9-9 9" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`),
  skip: KPIC(`<circle cx="17" cy="17" r="13" fill="#d8f6ff" stroke="${INK}" stroke-width="2.6"/><path d="M17 8v9l6 4" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><path d="M27 25l5 5" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`),
  move: KPIC(`<rect x="3" y="20" width="28" height="9" rx="2" fill="#c5c9ce" stroke="${INK}" stroke-width="2.2"/><path d="M6 13h20m-4-4 4 4-4 4" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`),
};
/** Lean key words for the part a key would put in (one short word or two; never the same word as another key). */
const PART_WORD = {
  store: { laptop: 'BATTERY', pack: 'PACK', sun: 'SUN PANEL', generator: 'GENERATOR', none: 'EMPTY' },
  switch: { hinge: 'HINGE', sponge: 'SPONGE', wiper: 'WIPER' },
  output: { chime: 'CHIME', lamp: 'LAMP', both: 'BOTH', none: 'NOTHING' },
  trigger: { mat: 'MAT', lid: 'LID', ball: 'BALL' },
};
// Lean balloons: lines over 12 words get a short twin here (stage25d leanLine); the bot run must leave window.__leanLong empty.
// Also lines the game builds itself; the instruction line already says the goal, so a balloon says why.
const LEAN_SAY = {
  'Night shift! Build my wake-up machine. It must ring AND light up. Then RUN.': 'Night shift! My morning chime broke. Build me a wake-up machine!',
  'Ohm\'s own greenhouse door. It pushes harder. Turn the SPACER, then RUN.': 'My own greenhouse door! It pushes harder.',
  'Turn the SPACER knob. Change one thing, then RUN. Ring 9 of 10, never by itself.': 'Find the right spacer. Change one thing at a time.',
  'Turn the SPACER knob. Change one thing, then RUN.': 'Find the right spacer. Change one thing at a time.',
  'Ohm\'s machine is built. Press CLICK: ten trials and a quiet minute.': 'My machine is built. Let\'s test it ten times.',
  'Press CLICK to run it.': 'Let\'s test it!',
  'A new trigger! Pick it with UP and DOWN. Then a switch and a spacer. RUN to test.': 'A new trigger! Pick one, then a switch and a spacer.',
  'Dawn! It rang and lit up, and I am awake on time. Nine in ten is not luck. It is a design.': 'Dawn! It rang and lit up. I woke up on time!',
  'Every ring: the bundle leaves the store, rides the wire, and the chime changes it into sound.': 'Each ring, energy leaves the store. The chime changes it into sound.',
  'Version 2 meets the card. At dawn the chime rings, the lamp flashes, and Ohm wakes up on time.': 'Version 2 meets the card! Now watch the window.',
  'No spacer works near the hinge. At the door\'s edge, the flap pushes harder. Sometimes you move the switch, not just the spacer.': 'At the edge the flap pushes harder. Sometimes, move the switch!',
  'Hm. Does it say what the machine must DO? Or is it a limit on building it?': 'Hm. Is it what the machine must DO, or a building limit?',
  'Hm. Did pushing harder make the ring louder? The push only closes the gate.': 'Hm. Your push only closes the gate. Where does energy start?',
  'Hm. A switch is a gate. It opens and closes. Where is the store?': 'Hm. A switch is only a gate. Where is the store?',
  'Does it say what the machine must DO, or a LIMIT on how you build it?': 'Is it something it must DO, or a LIMIT?',
};
// The model (spec §6.5), in two balloons of ≤ 12 words for the lean screen.
const MODEL_LEAN = ['The chime changes current into sound. The energy came from a store.', 'The switch only opens and closes the gate.'];

const FALLBACK = {
  stores: {
    laptop: { label: 'COMPUTER BATTERY', works: 'always' }, pack: { label: 'BATTERY PACK', works: 'always' },
    sun: { label: 'SUN PANEL', works: 'day', say: 'The sun panel needs light. At night there is none to change.' },
    generator: { label: 'GENERATOR BOX', works: 'never', trap: true, say: 'Nothing goes in, so nothing can come out.' },
    none: { label: 'EMPTY', works: 'never', say: 'No store, no ring.' },
  },
  switches: { hinge: { label: 'CARD HINGE', extra: 1 }, sponge: { label: 'SPONGE PAD', extra: 0 }, wiper: { label: 'DOOR WIPER', extra: 0 } },
  outputs: { chime: { label: 'CHIME', in: 'current', out: 'sound' }, lamp: { label: 'LAMP', in: 'current', out: 'light' }, both: { label: 'CHIME + LAMP', in: 'current', out: 'sound and light' }, none: { label: 'NOTHING', in: null, out: null } },
  spacer: { min: 1, max: 5, start: 3, label: 'SPACER' },
  sim: {
    doors: {
      bench: { label: 'TEST DOOR', pushes: [5, 4, 5, 5, 3, 5, 4, 5, 4, 5], bumps: [1, 2, 2, 1, 3, 1] },
      greenhouse: { label: 'OHM\'S GREENHOUSE DOOR', pushes: [6, 5, 6, 6, 4, 6, 5, 6, 5, 6], bumps: [1, 2, 2, 1, 3, 1] },
    },
    places: { near: { label: 'NEAR THE HINGE', push: 0 }, edge: { label: 'AT THE DOOR\'S EDGE', push: 1 } },
    quietSeconds: 6,
  },
  card: {
    criteria: [{ id: 'rings', text: 'Rings when the door opens: 9 times out of 10 or more' }, { id: 'quiet', text: 'Never rings by itself in a quiet minute' }, { id: 'both', text: 'Rings and lights up' }],
    constraints: [{ id: 'materials', text: 'Six materials or fewer' }, { id: 'time', text: 'Built in 15 minutes' }],
  },
  realBench: { key: 'space', trials: 10, windowSeconds: 5, debounceMs: 300, quietSeconds: 60 },
  levels: [
    { id: 1, name: 'Ring it', newIdea: 'A wake-up machine has a store, a switch and an output.', items: [
      { type: 'machine', guided: true, scored: false, door: 'bench', time: 'night', start: { store: 'none', switch: 'sponge', output: 'none', spacer: 4 },
        script: [{ say: 'Press UP until the STORE says COMPUTER BATTERY.', wait: 'store:laptop' }, { say: 'Press RIGHT twice, then UP until the OUTPUT says CHIME.', wait: 'output:chime' }, { say: 'Press CLICK to run ten trials.', wait: 'run' }],
        expect: { rings: 9, falseRings: 0 }, after: '9 rings out of 10. Not one ring by itself.' },
    ] },
    { id: 2, name: 'Static walks past', newIdea: 'Too thin rings by itself and too thick never rings, so test for the spot between.', items: [
      { type: 'fix', scored: true, door: 'bench', time: 'night', start: { store: 'laptop', switch: 'sponge', output: 'chime', spacer: 2 }, locked: ['store', 'switch', 'output'], goal: { rings: 9, falseRings: 0 }, answerSpacer: 4, after: 'Spacer 4 meets both rules.' },
    ] },
    { id: 3, name: 'Night shift', newIdea: 'Design, test, find the failure point, change one thing, test again.', items: [
      { type: 'design', scored: true, finale: true, door: 'greenhouse', time: 'night', start: { store: 'none', switch: 'hinge', output: 'none', spacer: 1 }, goal: { rings: 9, falseRings: 0, output: 'both' }, versions: 2, after: 'At dawn the chime rings, the lamp flashes, and Ohm wakes up on time.' },
    ] },
  ],
  feedbackLines: {
    ring: 'Ring! {n} of 10.', miss: 'Miss. The jaws didn\'t meet.', falseRing: 'Ring! Nobody opened the door. A false ring.',
    meets: 'It meets the card! {rings} of 10, no false rings.', notYet: '{rings} of 10, {falseRings} false. Watch the replay. What failed?',
    tooStiff: 'Zzz. The jaws never met on that push. Is the spacer too thick?', tooLoose: 'Static tiptoed past and it rang. Is the spacer too thin?',
    noStore: 'No store, no ring. A machine needs somewhere for its energy to start.', generator: 'Nothing goes in, so nothing comes out. A device only changes energy.',
    sunNight: 'The sun panel yawns. At night there is no light to change.', noOutput: 'The bundle reaches the end of the wire, and nothing changes it into sound.',
    twoChanges: 'You changed {n} things. Change one, so you know which one worked.', stuck: 'Your switch is stuck closed. Open the jaws, then try again.',
    realRing: 'Ring! Trial {n}.', realMiss: 'No ring on trial {n}. Write it as a miss.', realFalse: 'A ring with no trial. Write it as a false ring.',
    predictRight: 'You predicted it. What made you think so?', predictSurprise: 'A surprise! That is the good part. Test it once more to be sure.',
  },
  hints: {
    machine: ['(Static sits in the empty slot and taps it.)', 'Does your machine have a store, a switch and an output?', 'A flashlight has a battery, a button and a bulb. Three parts.', 'Static fills one slot for you. You fill the rest.'],
    failure: ['(Static points at the switch in the replay.)', 'In the slow-motion miss, do the jaws touch?', 'A door that sticks: push harder, or plane the edge thinner.', 'Static crosses out one failure point that can\'t be it.'],
    spacer: ['(Static tiptoes past the bench, very carefully.)', 'Did it miss real openings, or ring when nobody opened it?', 'A squeaky floorboard: too loose, it squeaks when a cat walks by.', 'Static turns the knob one step the right way. You run it.'],
    energy: ['(Static pats the generator box. Nothing happens.)', 'Where does the energy start? What does the chime change it into?', 'A flashlight: the battery is the store. The bulb changes current into light.', 'Static crosses out one chain that starts with no store.'],
  },
  captions: {
    door: 'creak: the door swings open', chime: 'ding-ding: the wake-up chime', lamp: 'the lamp flashes', miss: 'thup: the jaws stop short', snore: 'zzz: Ohm sleeps through it',
    falseRing: 'ding! nobody opened the door', tiptoe: 'tip, tip, tip: Static tiptoes past', generator: 'hmmm... pfft: the generator box puffs', yawn: 'the sun panel yawns',
    run: 'whirr: ten trials start', card: 'tick: a criterion is met', dawn: 'the sun comes up',
  },
  model: { likeNotLike: 'This is like your real switch, but real doors push a little differently every time.' },
  remix: { ask: 'Change the trigger: a step on a mat, a lifted lid or a rolling ball. Pick a switch and a spacer that meet the card.', saveKey: 'myMachines', maxSaved: 5 },
  done: 'Dawn at Spark Works. The greenhouse door opens, the chime rings and the lamp flashes. Ohm sits up, wide awake.',
};
const CARD_SHORT = { rings: 'Rings 9 of 10 or more', quiet: 'Never rings by itself', both: 'Rings and lights up', materials: 'Six materials or fewer', time: 'Built in 15 minutes' };
const CARD_HINTS = ['(Static points at the Wake-Up Card.)', 'Does it say what the machine must DO, or a LIMIT on how you build it?', 'A lunchbox: "keeps food cold" is a must-do. "Fits in my bag" is a limit.', 'Static crosses out one answer that can\'t be it.'];
const MODEL_LINE = 'The chime changes current into sound. The current\'s energy came from a store. The switch only opens and closes the gate.';
const SAFE_LINE = 'Makey Makey power is tiny, like 3 AA batteries: not enough to hurt you.';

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

export function mount(root, ctx) {
  const { kit } = ctx;
  const { keys, sfx, hud } = kit;
  const cfgIn = ctx.config || {};
  const hasItems = Array.isArray(cfgIn.levels) && cfgIn.levels.length && Array.isArray(cfgIn.levels[0].items);
  const C = Object.assign({}, FALLBACK, cfgIn);
  for (const k of ['stores', 'switches', 'outputs', 'sim', 'card', 'realBench']) if (!cfgIn[k]) C[k] = FALLBACK[k];
  const levels = hasItems ? cfgIn.levels : FALLBACK.levels;
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, C.captions || {});
  const hintSets = Object.assign({}, FALLBACK.hints, C.hints || {});
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const RB = Object.assign({}, FALLBACK.realBench, C.realBench || {});
  const isRemix = ctx.mode === 'remix';
  const RM = () => kit.reducedMotion;
  const TS = () => (kit.settings && kit.settings.timeScale) || 1;
  const qTitle = (ctx.quest && ctx.quest.title) || 'The Wake-Up Machine';
  const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));
  const STORES = Object.keys(C.stores), SWITCHES = Object.keys(C.switches), OUTPUTS = Object.keys(C.outputs);
  const SPMIN = num(C.spacer && C.spacer.min, 1), SPMAX = num(C.spacer && C.spacer.max, 5);
  const QUIET_S = num(C.sim && C.sim.quietSeconds, 6);
  const labelOf = (slot, v) => {
    if (slot === 'spacer') return `${v}`;
    if (slot === 'place') return (dict(C.sim, 'places')[v] || {}).label || String(v || '').toUpperCase();
    if (slot === 'trigger') return (REMIX_DOORS[v] || {}).label || String(v).toUpperCase();
    const d = slot === 'store' ? C.stores : slot === 'switch' ? C.switches : C.outputs;
    return (d[v] && d[v].label) || String(v || '').toUpperCase();
  };

  // ── stage ──
  const LEAN = kit.ui === 'lean';                     // the lean screen (?ui=lean, docs/design/11)
  const S = createStage25d(root, kit, {
    frame: '#00b85c', frameDark: '#00552a', frameInk: '#1f1a2e',   // science = green clip (brand.css --path-sci)
    label: 'The night bench in the Power Station: a cardboard greenhouse whose door flops onto a foil door switch, a store, a chime and a lamp on a long workbench, the Wake-Up Card on the wall, and Ohm asleep in bed',
    rail: [
      { key: 'left', label: 'SLOT ◀', color: '#ffd21a' }, { key: 'right', label: 'SLOT ▶', color: '#ffd21a' },
      { key: 'up', label: 'PART ▲', color: '#ff6a13' }, { key: 'down', label: 'PART ▼', color: '#ff6a13' },
      { key: 'click', label: 'RUN', color: '#8ec640' }, { key: 'space', label: 'MY SWITCH', color: '#e8112d' },
    ],
    // lean: the one-switch scan only walks the keys that are on the bar and do something right now
    scanKeys: () => (LEAN ? ['left', 'up', 'down', 'right', 'space', 'click'].filter((k) => { const b = railBtn(k); return b && !b.hidden && !b.classList.contains('is-off'); }) : scanKeys()),
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    hud: [{ id: 'rings', label: 'RINGS', value: '0/10' }, { id: 'false', label: 'FALSE', value: 0 }, { id: 'runs', label: 'RUNS', value: 0 }],
    // lean: the 3D view is wider and shorter; the camera pulls in on the bench (less empty floor under it)
    camera: LEAN ? { fov: 24, tilt: 31, target: [1.6, 1.25, 0.9], fit: [30.6, 12.6], sway: 0.16 } : { fov: 24, tilt: 31, target: [1.6, 1.5, 0.3], fit: [31.5, 14.4], sway: 0.16 },
    sky: ['#120b38', '#0a5f8a', '#1a9fd6'],
    say: (line) => say(line, 'puzzled', 3600),
    lean: true,                         // no face on the instruction line: Ohm already lies in his bed (owner, Dec 4: one face, one place)
  });
  const T = S.THREE;
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  const mine = [];
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((b) => (b.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  const swBtn = railBtn('space');
  if (swBtn) { const gl = swBtn.querySelector('.s25-tool__glyph'); if (gl) { gl.innerHTML = ICON.card + '<span class="kc-cap">SPACE</span>'; gl.classList.remove('is-word'); gl.classList.add('kc-has-cap'); } }   // playtest 3: every rail tile shows its key
  const clickBtn = railBtn('click');
  const railEl = S.shell.querySelector('.s25-rail');
  if (S.lean && railEl) railEl.classList.add('ns-rail');
  if (S.lean && kit.el) kit.el.classList.add('ns-on');
  let steadySig = '';                  // steadyParts(): the machine ↑ / ↓ were last sized for
  /** Lean: keycap + small picture + one word; `hide` takes a key off the bar (it does nothing in this moment). */
  function railSet(key, label, pic, { off = false, hide = false } = {}) {
    const b = railBtn(key); if (!b) return;
    if (b.hidden !== hide) b.hidden = hide;
    const svg = pic ? (pic.startsWith('<') ? pic : KEY_PICS[pic] || '') : '';
    let pe = b.querySelector('.ns-kpic');
    if (!pe && svg) { pe = document.createElement('span'); pe.className = 'ns-kpic'; b.insertBefore(pe, b.querySelector('.s25-tool__label')); }
    if (pe && pe.dataset.k !== svg) { pe.dataset.k = svg; pe.dataset.p = pic && !pic.startsWith('<') ? pic : ''; pe.innerHTML = svg; pe.hidden = !svg; }
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    S.rail.off(key, !!off);
  }
  function clickLabel(word) {
    if (S.lean) return;                 // lean: leanRail() names every key
    if (!clickBtn) return;
    const l = clickBtn.querySelector('.s25-tool__label');
    if (l && l.textContent !== word) { l.textContent = word; clickBtn.setAttribute('aria-label', `${word} (CLICK)`); }
  }

  // ── game state ──
  const G = {
    level: clamp(Math.floor(ctx.level || 1), 1, levels.length), ii: 0, phase: 'boot', def: null,
    M: { store: 'laptop', switch: 'sponge', output: 'chime', spacer: 4 }, prevM: null, locked: new Set(), slots: SLOTS.slice(), cursor: 0,
    door: 'bench', time: 'night', runs: 0, itemRuns: 0, res: null, completed: false, carded: false,
    finale: { met: false, runs: 0, oneChange: true, runsToMeet: 99 }, chainFirst: false, realLogs: [], versions: [],
    lv: { wrong: 0, hints: 0 }, rung: 0, rungAt: -99, idle: 0, toy: false, toyT: 0, toyPresses: 0, queue: [],
    revealed: new Set(['rings', 'quiet', 'both', 'materials', 'time']), busy: false, spicyRun: false, ohmAwakeT: 0, ohmState: 'sleep',
    doorA: 0, sq: 0, gap: 0.5, swShake: 0, genShake: 0, sunYawn: 0, lampK: 0, ringK: [9, 9, 9], wisps: [], bundle: { on: false, k: 0, x: 0, y: 0, z: 0 },
    real: null, botWrong: {}, dawnK: 0, hit: 0, sayN: 0, sSay: 0, pointing: 0, inset: null, fail: null, remixSaved: [],
  };
  let run_ = 0, alive = true;

  // ── the room: back wall with a night window, the bench, the bulb ──
  S.box(70, 0.2, 40, { color: '#cdf5dc', at: [0, -1.45, 2] });   // a light floor (the lower third stays daylight-light; only the window is night)
  S.mat2d(44, 13, (g, w, h) => {
    g.fillStyle = '#ffe3c2'; g.fillRect(0, 0, w, h);
    // faint circuit traces on the wall (our own drawing)
    g.strokeStyle = '#cdf5dc'; g.lineWidth = 6; g.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const y = 30 + ((i * 89) % (h * 0.6)), x = 20 + ((i * 263) % (w - 200)), d = i % 2 ? 30 : -30;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 90, y); g.lineTo(x + 120, y + d); g.lineTo(x + 210, y + d); g.stroke();
      g.beginPath(); g.arc(x, y, 10, 0, 7); g.stroke();
    }
    // the green wainscot (Spark Works) with a rail
    g.fillStyle = '#00b85c'; g.fillRect(0, h * 0.68, w, h * 0.32);
    g.fillStyle = '#00873f'; g.fillRect(0, h * 0.68, w, 12);
    g.fillStyle = '#35dc8a'; for (let x = 18; x < w; x += 56) g.fillRect(x, h * 0.72, 30, h * 0.24);
    // a pegboard with tool shapes on the right
    g.fillStyle = '#e9b97a'; g.fillRect(w * 0.74, h * 0.22, w * 0.2, h * 0.36);
    g.fillStyle = '#c48a4a'; for (let y = h * 0.25; y < h * 0.56; y += 18) for (let x = w * 0.75; x < w * 0.935; x += 18) { g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
    g.fillStyle = '#e8112d'; g.fillRect(w * 0.77, h * 0.3, 14, 70); g.fillStyle = '#35dc8a'; g.beginPath(); g.arc(w * 0.83, h * 0.36, 22, 0, 7); g.fill();
    g.fillStyle = '#ffd21a'; g.fillRect(w * 0.87, h * 0.28, 40, 16); g.fillRect(w * 0.885, h * 0.28, 12, 70);
  }, { at: [0.5, 5.1, -5.3], upright: true, px: 26 });
  // on the wainscot under the window: the top strip belongs to the speech bubbles (lean: no sign; the room says it)
  if (!S.lean) S.pin('POWER STATION · NIGHT BENCH', V3(5.2, 1.75, -5.2), { cls: 's25-pill ns-station', anchor: 'center' });
  const winNight = S.mat2d(8.6, 4.4, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0d0a33'); gr.addColorStop(1, '#0a5f8a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff'; for (let i = 0; i < 46; i++) { const x = (i * 97) % w, y = (i * 61) % (h * 0.85); g.globalAlpha = 0.4 + (i % 3) * 0.25; g.beginPath(); g.arc(x, y, 1.6 + (i % 4) * 0.7, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.fillStyle = '#fff3b8'; g.beginPath(); g.arc(w * 0.76, h * 0.3, h * 0.14, 0, 7); g.fill();
    g.fillStyle = '#1b1450'; g.beginPath(); g.arc(w * 0.79, h * 0.26, h * 0.13, 0, 7); g.fill();
    g.fillStyle = '#0a5f8a'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(w * (0.08 + i * 0.18), h, w * 0.12, h * 0.22, 0, 0, 7); g.fill(); }
    g.strokeStyle = '#00873f'; g.lineWidth = 18; g.strokeRect(9, 9, w - 18, h - 18); g.lineWidth = 10; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  }, { at: [5.2, 4.7, -5.2], upright: true, px: 40 });
  const winDawn = S.mat2d(8.6, 4.4, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9be7ff'); gr.addColorStop(0.6, '#ffd6d0'); gr.addColorStop(1, '#ffe566');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd21a'; g.beginPath(); g.arc(w * 0.62, h * 0.86, h * 0.26, 0, 7); g.fill();
    g.strokeStyle = '#ff6a13'; g.lineWidth = 8; for (let k = 0; k < 7; k++) { const a = Math.PI + (k / 6) * Math.PI; g.beginPath(); g.moveTo(w * 0.62 + Math.cos(a) * h * 0.32, h * 0.86 + Math.sin(a) * h * 0.32); g.lineTo(w * 0.62 + Math.cos(a) * h * 0.45, h * 0.86 + Math.sin(a) * h * 0.45); g.stroke(); }
    g.fillStyle = '#8be12a'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(w * (0.08 + i * 0.18), h, w * 0.12, h * 0.22, 0, 0, 7); g.fill(); }
    g.strokeStyle = '#00873f'; g.lineWidth = 18; g.strokeRect(9, 9, w - 18, h - 18); g.lineWidth = 10; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  }, { at: [5.2, 4.7, -5.15], upright: true, px: 40, transparent: true });
  winDawn.material.opacity = 0; winDawn.visible = false;
  // the bench: a long wooden top with dashed slot outlines and a warm pool of light under the bulb
  S.box(31.4, 1.2, 9.8, { r: 0.3, color: '#b9793f', at: [1.6, -0.62, 0.2] });
  S.mat2d(30.8, 9.2, (g, w, h) => {
    g.fillStyle = '#ff9450'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8b577'; for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 30);
    g.strokeStyle = '#d29a5c'; g.lineWidth = 3; for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = 'rgba(160,100,40,.35)'; g.lineWidth = 2; for (let i = 0; i < 40; i++) { const y = (i * 37) % h, x = (i * 211) % w; g.beginPath(); g.moveTo(x, y + 8); g.bezierCurveTo(x + 60, y + 2, x + 120, y + 14, x + 190, y + 8); g.stroke(); }
    const lx = ((BULB[0] - 1.6 + 15.4) / 30.8) * w, ly = ((BULB[2] - 0.2 + 4.6) / 9.2) * h;
    const rg = g.createRadialGradient(lx, ly, 10, lx, ly, w * 0.3); rg.addColorStop(0, 'rgba(255,243,184,.85)'); rg.addColorStop(1, 'rgba(255,243,184,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  }, { at: [1.6, 0.005, 0.2], px: 24 });
  const legs = S.instanced(S.geo.box(0.9, 2.4, 0.9, 0.12), S.mat('#8a5428'), 4);
  [[-13.4, 4.4], [16.6, 4.4], [-13.4, -4.0], [16.6, -4.0]].forEach(([x, z], i) => legs.set(i, x, -2.2, z)); legs.count(4); legs.commit();
  // the hanging bulb (decorative: the bench's own light, never part of the machine)
  S.cyl(0.05, 0.05, 6, { color: INK, at: [BULB[0], BULB[1] + 3.8, BULB[2]], seg: 6 });
  S.cone(1.0, 0.75, { color: '#00b85c', at: [BULB[0], BULB[1] + 0.62, BULB[2]], seg: 16 });
  S.sphere(0.38, { mat: S.mat('#fff3b8', { basic: true }), at: BULB, seg: 14 });
  const bulbHalo = S.sphere(1, { mat: S.mat('#fff3b8', { basic: true, transparent: true, opacity: 0.22 }), at: BULB, seg: 14 });

  // ── slot pads and the cursor ring ──
  const PADC = { store: '#ffd21a', switch: '#35dc8a', output: '#ff5068', spacer: '#39c8ff', trigger: '#ff6a13', place: '#35dc8a' };
  const pads = S.instanced(S.geo.box(3.0, 0.1, 2.3, 0.05), S.mat('#ffffff'), 4, { colors: true });
  [[X.store, 'store'], [X.sw, 'switch'], [X.out, 'output'], [X.knob, 'spacer']].forEach(([x, k], i) => pads.set(i, x, 0.06, ROWZ, 1, 1, 1, 0, PADC[k]));
  pads.count(4); pads.commit();
  const curG = new T.TorusGeometry(1.75, 0.08, 6, 40); mine.push(curG);
  const cursorRing = new T.Mesh(curG, S.mat('#35dc8a', { basic: true })); cursorRing.rotation.x = -Math.PI / 2; S.scene.add(cursorRing); cursorRing.visible = false;

  // ── the greenhouse (its door is the trigger) ──
  S.box(GH.w + 0.3, 0.3, GH.d + 0.4, { r: 0.08, color: '#b97a3f', at: [GH.x, 0.15, GH.z] });
  S.box(GH.w, GH.h, GH.d, { mat: S.mat('#d8f6ff', { transparent: true, opacity: 0.38 }), at: [GH.x, 0.3 + GH.h / 2, GH.z] });
  const roof = S.cyl(1.55, 1.55, GH.w + 0.25, { color: '#35dc8a', seg: 3, at: [GH.x, 0.3 + GH.h + 0.62, GH.z] }); roof.rotation.z = Math.PI / 2; roof.rotation.x = Math.PI / 2 + Math.PI / 6; roof.scale.set(1, 1, 0.8);
  const posts = S.instanced(S.geo.box(0.16, GH.h, 0.16), S.mat('#00873f'), 4);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b], i) => posts.set(i, GH.x + a * GH.w / 2, 0.3 + GH.h / 2, GH.z + b * GH.d / 2)); posts.count(4); posts.commit();
  S.cyl(0.45, 0.36, 0.6, { color: '#c4643a', at: [GH.x + 1.0, 0.6, GH.z - 0.2], seg: 12 });
  const leaves = S.instanced(S.geo.cone(0.22, 1.1, 6), S.mat('#35dc8a'), 6);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; leaves.set(k, GH.x + 1.0 + Math.cos(a) * 0.18, 1.25, GH.z - 0.2 + Math.sin(a) * 0.18, 1, 1, 1, 0, null, Math.sin(a) * 0.45, Math.cos(a) * 0.45); }
  leaves.count(6); leaves.commit();
  S.box(2.05, DOOR_L + 0.1, 0.08, { color: '#2a2340', at: [GH.x, HINGE.y + DOOR_L / 2, HINGE.z - 0.1] });
  const doorG = S.group({ at: [GH.x, HINGE.y, HINGE.z] });
  const doorPanel = S.box(1.95, DOOR_L, 0.14, { r: 0.05, color: '#d9a066', parent: doorG, at: [0, DOOR_L / 2, 0.08] });
  const knobM = S.sphere(0.13, { color: '#ffd21a', parent: doorG, at: [0.62, DOOR_L * 0.8, 0.2], seg: 10 });
  S.box(1.95, 0.18, 0.22, { r: 0.06, color: '#e8112d', parent: doorG, at: [0, DOOR_L - 0.05, 0.2] });   // the door's edge: what pushes the jaws
  const ears = S.instanced(S.geo.cone(0.28, 0.4, 4), S.mat('#ff6a13'), 2, { parent: doorG });
  ears.set(0, -0.6, DOOR_L + 0.12, 0.08); ears.set(1, 0.6, DOOR_L + 0.12, 0.08); ears.count(0); ears.commit();
  const doorPill = S.pin('TEST DOOR', V3(GH.x + (S.lean ? 0.5 : 0), 0.3 + GH.h + 1.5, GH.z), { cls: 's25-pill ns-door', anchor: 'bottom' });
  // remix triggers: a stomping step mat and a rolling ball (the lid uses the door flap)
  const foot = S.group({ at: [X.sw, 4, ROWZ] }); foot.visible = false;
  S.box(1.3, 0.5, 1.9, { r: 0.2, color: '#ff5068', parent: foot, at: [0, 0, 0.1] });
  S.box(1.0, 1.4, 1.0, { r: 0.25, color: '#ffffff', parent: foot, at: [0, 0.9, -0.3] });
  const ball = S.sphere(0.55, { color: '#35dc8a', at: [X.sw - 3, 1, ROWZ], seg: 16 }); ball.visible = false;

  // ── the door switch: two foil jaws, sponge spacers between; the top jaw sinks when pushed ──
  const swG = S.group({ at: [X.sw, 0.12, ROWZ] }); swG.scale.setScalar(1.3);
  S.box(2.3, 0.08, 1.4, { color: '#ffffff', parent: swG, at: [0, 0.04, 0] });
  S.box(1.8, 0.05, 1.55, { color: '#d5dae2', parent: swG, at: [0, 0.1, 0.06] });
  const gapBack = S.box(1.8, 1, 0.04, { color: INK, parent: swG, at: [0, 0.3, -0.62] });
  const spongeG = S.geo.box(0.34, 1, 1.25, 0.04);
  const spL = new T.Mesh(spongeG, S.mat('#ffd21a')); spL.position.set(-0.96, 0.08, 0); swG.add(spL);
  const spR = new T.Mesh(spongeG, S.mat('#ffd21a')); spR.position.set(0.96, 0.08, 0); swG.add(spR);
  const fold = S.box(0.08, 1, 1.4, { color: '#ffffff', parent: swG, at: [-1.15, 0.08, 0] });
  const topPivot = S.group({ parent: swG, at: [-1.15, 0.5, 0] });
  const topCard = S.box(2.3, 0.08, 1.4, { color: '#ffffff', parent: topPivot, at: [1.15, 0.04, 0] });
  const topFoil = S.box(1.8, 0.05, 1.55, { color: '#d5dae2', parent: topPivot, at: [1.15, -0.02, 0.06] });
  const wiperStrip = S.box(2.2, 0.06, 0.45, { color: '#d5dae2', parent: topPivot, at: [1.15, 0.02, 0] }); wiperStrip.visible = false;
  const needPin = S.pin('', V3(X.sw + 1.4, 1.5, ROWZ + 0.3), { cls: 's25-pill ns-need', anchor: 'left', html: true });
  const gatePin = S.pin('GATE', V3(X.sw - 2.1, 0.25, ROWZ - 0.55), { cls: 's25-pill ns-gate', anchor: 'bottom' });

  // ── the wire: store → GATE → output (one way, like relay-yard's track) ──
  const wireO = S.instanced(S.geo.box(1, 0.14, 0.24), S.mat(INK), 8);
  const wireC = S.instanced(S.geo.box(1, 0.16, 0.12), S.mat('#ff6a13'), 8);
  const WIRE = [[X.store + 1.0, X.sw - 1.25], [X.sw + 1.25, X.out - 0.95]];
  WIRE.forEach(([a, b], i) => { wireO.set(i, (a + b) / 2, 0.14, ROWZ - 0.55, b - a, 1, 1); wireC.set(i, (a + b) / 2, 0.15, ROWZ - 0.55, b - a, 1, 1); });
  wireO.count(2); wireC.count(2); wireO.commit(); wireC.commit();

  // ── stores and outputs: toy props, built once, shown by id ──
  const props = { store: {}, output: {} };
  function prop(kind, id) {
    const reg = props[kind];
    if (reg[id]) return reg[id];
    const g = S.group({ at: [kind === 'store' ? X.store : X.out, 0.12, ROWZ] }); g.userData.s = 1.2;
    const p = { g, id, parts: {} };
    const P_ = p.parts;
    switch (id) {
      case 'laptop': {
        S.box(2.1, 0.16, 1.4, { r: 0.05, color: '#c5c9ce', parent: g, at: [0, 0.08, 0.15] });
        S.box(1.7, 0.03, 0.8, { color: '#9ea3a8', parent: g, at: [0, 0.18, 0.25] });
        const scr = S.group({ parent: g, at: [0, 0.16, -0.5] }); scr.rotation.x = -0.28;
        S.box(2.1, 1.35, 0.1, { r: 0.04, color: '#c5c9ce', parent: scr, at: [0, 0.68, 0] });
        S.box(1.85, 1.12, 0.04, { color: '#1a9fd6', parent: scr, at: [0, 0.68, 0.06] });
        S.box(0.8, 0.46, 0.05, { r: 0.04, color: '#8ec640', parent: scr, at: [0, 0.68, 0.09] });
        S.box(0.1, 0.2, 0.05, { color: '#8ec640', parent: scr, at: [0.45, 0.68, 0.09] });
        p.h = 1.6; break;
      }
      case 'pack': {
        S.box(1.7, 0.95, 1.15, { r: 0.14, color: '#e8112d', parent: g, at: [0, 0.48, 0] });
        S.box(1.75, 0.18, 1.2, { r: 0.06, color: '#7d0718', parent: g, at: [0, 0.98, 0] });
        S.box(0.5, 0.45, 0.1, { r: 0.06, color: '#ffd21a', parent: g, at: [0, 0.5, 0.6] });
        const tg = new T.TorusGeometry(0.17, 0.06, 6, 12, Math.PI); mine.push(tg);
        const sh = new T.Mesh(tg, S.mat('#ffd21a')); sh.position.set(0, 0.74, 0.62); g.add(sh);
        p.h = 1.4; break;
      }
      case 'sun': {
        S.cyl(0.1, 0.14, 1.0, { color: '#2a2340', parent: g, at: [0, 0.5, 0], seg: 8 });
        const pan = S.group({ parent: g, at: [0, 1.05, 0] }); pan.rotation.x = -0.7; P_.pan = pan;
        S.box(2.0, 0.1, 1.4, { r: 0.03, color: '#ffffff', parent: pan });
        P_.cells = S.box(1.84, 0.06, 1.24, { color: '#0a5f8a', parent: pan, at: [0, 0.05, 0] });
        S.cyl(0.26, 0.26, 0.06, { color: '#ffd21a', parent: pan, at: [0.6, 0.1, -0.35], seg: 14 });
        p.h = 2.0; break;
      }
      case 'generator': {
        const body = S.group({ parent: g }); P_.body = body;
        S.box(1.9, 1.4, 1.4, { r: 0.08, color: '#d9a066', parent: body, at: [0, 0.7, 0] });
        S.box(1.95, 0.12, 1.45, { color: '#9a6a3a', parent: body, at: [0, 0.45, 0] });
        S.box(1.95, 0.12, 1.45, { color: '#9a6a3a', parent: body, at: [0, 1.0, 0] });
        const crank = S.group({ parent: body, at: [1.0, 0.85, 0] }); P_.crank = crank;
        S.box(0.12, 0.7, 0.12, { color: '#ffd21a', parent: crank, at: [0.06, 0.3, 0] });
        S.box(0.4, 0.12, 0.12, { color: '#ffd21a', parent: crank, at: [0.2, 0.62, 0] });
        p.h = 1.6; break;
      }
      case 'none': default: {
        const tg = new T.TorusGeometry(0.75, 0.06, 6, 24); mine.push(tg);
        const r = new T.Mesh(tg, S.mat('#ffffff', { transparent: true, opacity: 0.85 })); r.rotation.x = -Math.PI / 2; r.position.y = 0.06; g.add(r);
        p.h = 0.4; break;
      }
      case 'chime': case 'both': case 'lamp': {
        const bellAt = id === 'both' ? -0.62 : 0, lampAt = id === 'both' ? 0.68 : 0;
        if (id !== 'lamp') {
          S.box(0.16, 1.5, 0.16, { color: '#2a2340', parent: g, at: [bellAt - 0.55, 0.75, -0.2] });
          S.box(0.7, 0.14, 0.16, { color: '#2a2340', parent: g, at: [bellAt - 0.25, 1.5, -0.2] });
          const bell = S.group({ parent: g, at: [bellAt, 1.45, -0.2] }); P_.bell = bell;
          S.sphere(0.5, { color: '#ffd21a', parent: bell, at: [0, -0.38, 0], seg: 16, sy: 0.95 });
          S.cyl(0.56, 0.56, 0.12, { color: '#e0a400', parent: bell, at: [0, -0.62, 0], seg: 16 });
          S.sphere(0.13, { color: '#e0a400', parent: bell, at: [0, -0.8, 0], seg: 8 });
          S.box(0.9, 0.12, 0.6, { r: 0.04, color: '#2a2340', parent: g, at: [bellAt - 0.3, 0.06, -0.2] });
        }
        if (id !== 'chime') {
          S.cyl(0.32, 0.4, 0.45, { color: '#5f5f6b', parent: g, at: [lampAt, 0.25, 0.1], seg: 12 });
          P_.bulbM = S.mat('#fff3b8').clone(); mine.push(P_.bulbM);
          const b = new T.Mesh(S.geo.sphere(0.5, 16), P_.bulbM); b.position.set(lampAt, 0.98, 0.1); g.add(b); P_.bulb = b;
          P_.haloM = S.mat('#ffe566', { basic: true, transparent: true, opacity: 0.35 }).clone(); mine.push(P_.haloM);
          const hl = new T.Mesh(S.geo.sphere(1, 14), P_.haloM); hl.position.copy(b.position); hl.scale.setScalar(0.01); g.add(hl); P_.halo = hl;
        }
        p.h = 1.9; p.bellAt = bellAt; p.lampAt = lampAt; break;
      }
    }
    g.visible = false;
    reg[id] = p;
    return p;
  }
  let shownStore = null, shownOut = null;
  const signPin = S.pin('<span>FREE ENERGY!</span>', V3(X.store, 2.35, ROWZ), { cls: 's25-pill ns-sign', anchor: 'bottom', html: true }); signPin.show(false);
  function showProps() {
    const st = prop('store', G.M.store || 'none');
    if (shownStore !== st) { if (shownStore) shownStore.g.visible = false; st.g.visible = true; shownStore = st; st.g.scale.setScalar(0.7); kit.tween(st.g.scale, { x: 1.2, y: 1.2, z: 1.2 }, RM() ? 10 : 260, 'back'); }
    const o = prop('output', G.M.output || 'none');
    if (shownOut !== o) { if (shownOut) shownOut.g.visible = false; o.g.visible = true; shownOut = o; o.g.scale.setScalar(0.7); kit.tween(o.g.scale, { x: 1.2, y: 1.2, z: 1.2 }, RM() ? 10 : 260, 'back'); }
    signPin.show(G.M.store === 'generator' && !isRemix);
    if (G.M.store !== 'generator') signPin.inner.classList.remove('is-flip');
  }

  // ── the SPACER knob ──
  S.cyl(1.05, 1.15, 0.3, { color: '#2a2340', at: [X.knob, 0.25, ROWZ], seg: 24 });
  const knobG = S.group({ at: [X.knob, 0.4, ROWZ] });
  S.cyl(0.72, 0.78, 0.55, { color: '#39c8ff', parent: knobG, at: [0, 0.28, 0], seg: 20 });
  S.box(0.18, 0.12, 0.7, { color: '#ffd21a', parent: knobG, at: [0, 0.6, 0.32] });
  const ticks = S.instanced(S.geo.box(0.2, 0.1, 0.2, 0.03), S.mat('#ffffff'), 5, { colors: true });
  const knobAng = (v) => -Math.PI * 0.75 + ((v - SPMIN) / Math.max(1, SPMAX - SPMIN)) * Math.PI * 1.5;
  for (let v = SPMIN; v <= SPMAX; v++) { const a = knobAng(v); ticks.set(v - SPMIN, X.knob + Math.sin(a) * 1.0, 0.42, ROWZ + Math.cos(a) * 1.0); }
  ticks.count(SPMAX - SPMIN + 1); ticks.commit();

  // ── Ohm's bed in the corner, Ohm and Static ──
  S.box(4.4, 0.7, 3.6, { r: 0.18, color: '#ff5068', at: [X.bed, 0.35, -1.5] });
  S.box(4.4, 2.6, 0.45, { r: 0.22, color: '#e8112d', at: [X.bed, 1.3, -3.35] });
  S.box(1.8, 0.5, 0.95, { r: 0.22, color: '#ffffff', at: [X.bed, 0.95, -2.6] });
  const ohm = S.sprite({ draw: drawOhm, w: 256, h2: 256, height: 4.0, at: [X.bed, 0.2, -2.2], mood: 'sleep' });
  ohm.obj.userData.floor = 0;
  S.box(4.2, 0.7, 2.3, { r: 0.3, color: '#35dc8a', at: [X.bed, 0.8, -0.7] });
  const dots = S.instanced(S.geo.cyl(0.22, 0.22, 0.04, 10), S.mat('#ffffff'), 6);
  [[-1.4, 0.2], [-0.4, 0.6], [0.6, 0.1], [1.5, 0.55], [-1.0, 1.0], [1.0, 1.05]].forEach(([x, z], i) => dots.set(i, X.bed + x, 1.16, -1.5 + z)); dots.count(6); dots.commit();
  const zPin = S.pin('<span>z</span><span>z</span><span>Z</span>', V3(X.bed + 1.0, 3.6, -2.2), { cls: 'ns-z', anchor: 'bottom', html: true });
  const stat = S.sprite({ draw: drawStatic, w: 256, h2: 256, height: 1.9, at: STATIC_HOME });
  S.blob(stat.obj, { r: 0.8 });
  // the energy bundle (relay-yard's picture of energy) and what the output changes it into
  const bundleMat = S.mat('#ffe566', { basic: true }).clone(); mine.push(bundleMat);
  const bundle = new T.Mesh(S.geo.sphere(0.36, 16), bundleMat); S.scene.add(bundle); bundle.visible = false;
  const haloMat = S.mat('#ffe566', { basic: true, transparent: true, opacity: 0.3 }).clone(); mine.push(haloMat);
  const halo = new T.Mesh(S.geo.sphere(0.66, 14), haloMat); S.scene.add(halo); halo.visible = false;
  const ringGeo = new T.TorusGeometry(0.7, 0.07, 6, 28); mine.push(ringGeo);
  const sndRings = S.instanced(ringGeo, S.mat('#9be7ff', { basic: true, transparent: true, opacity: 0.8 }), 3);
  const wispM = S.instanced(S.geo.sphere(0.16, 8), S.mat('#ff9450', { transparent: true, opacity: 0.65 }), 10);
  const puffM = S.instanced(S.geo.sphere(0.5, 10), S.mat('#c5c9ce', { transparent: true, opacity: 0.75 }), 6);

  // ── DOM: the Wake-Up Card, Ohm's bubble, the instruction pill, the trial strip and the energy strip ──
  const wall = document.createElement('div'); wall.className = 'ns-wall'; S.view.appendChild(wall);
  const crit = (C.card && C.card.criteria) || [], lim = (C.card && C.card.constraints) || [];
  wall.innerHTML = `<div class="ns-wall__k">WAKE-UP CARD</div><div class="ns-wall__h">MUST DO</div>${crit.map((c) => `<div class="ns-row" data-id="${esc(c.id)}" title="${esc(c.text)}"><span class="ns-tick" aria-label="not checked yet"></span><span>${esc(CARD_SHORT[c.id] || c.text)}</span></div>`).join('')}<div class="ns-wall__h is-lim">LIMITS</div>${lim.map((c) => `<div class="ns-row is-limit" data-id="${esc(c.id)}" title="${esc(c.text)}"><span class="ns-tick"></span><span>${esc(CARD_SHORT[c.id] || c.text)}</span></div>`).join('')}`;
  const rowEl = (id) => wall.querySelector(`.ns-row[data-id="${id}"]`);
  function cardTick(id, on) {
    const r = rowEl(id); if (!r) return;
    const t = r.querySelector('.ns-tick');
    t.className = `ns-tick${on === true ? ' is-on' : on === false ? ' is-off' : ''}`;
    t.textContent = on === true ? '✓' : on === false ? '✗' : '';
    t.setAttribute('aria-label', on === true ? 'met' : on === false ? 'not met' : 'not checked yet');
  }
  function cardReset() { for (const c of crit.concat(lim)) cardTick(c.id, null); }
  /**
   * Lean: how much of the card is pinned (docs/design/12, show less). 'full' while the card is what you decide (the
   * sorts and the logs); 'goal' while a test checks a machine: only this machine's must-do rows, and once a test has
   * missed, only the unmet ones; 'off' everywhere else (free play, questions, the stores, the real bench).
   */
  function wallMode() {
    const d = G.def, ph = G.phase;
    if (!d || ph === 'cards' || ph === 'done' || ph === 'boot') return 'off';
    if (d.type === 'sort' || d.type === 'logs') return 'full';
    if (!(isRemix || ['machine', 'fix', 'design'].includes(d.type))) return 'off';
    if (ph === 'choose') return G.ch && G.ch.kind === 'ask' && /card/i.test(G.ch.ask) ? 'goal' : 'off';   // "Does it meet the card?"

    return 'goal';
  }
  function wallLean() {
    const mode = wallMode();
    const want = !!(G.def && G.def.goal && G.def.goal.output === 'both') || isRemix;
    const ids = ['rings', 'quiet'].concat(want ? ['both'] : []);
    const unmet = G.phase === 'build' && G.res ? ids.filter((id) => { const r = rowEl(id); return r && r.querySelector('.ns-tick.is-off'); }) : [];
    const show = mode === 'full' ? crit.concat(lim).map((c) => c.id).filter((id) => id !== 'both' || want) : unmet.length ? unmet : ids;
    const key = `${mode}|${show.join(',')}`;
    if (key === G.wallKey) return;
    G.wallKey = key; wall.dataset.mode = mode;
    for (const r of wall.querySelectorAll('.ns-row')) r.classList.toggle('is-gone', !show.includes(r.dataset.id));
  }
  function cardReveal() {
    for (const c of crit.concat(lim)) { const r = rowEl(c.id); if (r) r.classList.toggle('is-hid', !G.revealed.has(c.id)); }
    const both = rowEl('both');
    if (both) {
      const want = G.def && G.def.goal && G.def.goal.output === 'both';
      both.classList.toggle('is-dim', !want && !isRemix);
      let s = both.querySelector('small'); if (!s) { s = document.createElement('small'); both.appendChild(s); }
      s.textContent = !want && !isRemix ? 'FINALE' : '';
    }
  }
  const bubble = document.createElement('div'); bubble.className = 's25-bubble ns-ohm';
  bubble.innerHTML = '<span class="s25-bubble__who">OHM</span><span class="ns-say"></span>';
  const sayEl = bubble.querySelector('.ns-say');
  S.view.appendChild(bubble); bubble.style.display = 'none';
  const sbub = document.createElement('div'); sbub.className = 's25-bubble ns-static';
  sbub.innerHTML = '<span class="s25-bubble__who">STATIC</span><span class="ns-say"></span>';
  const sSayEl = sbub.querySelector('.ns-say');
  const sOff = [0, 0];
  const sBubblePin = S.pin(sbub, () => V3(stat.obj.position.x, stat.obj.position.y + 1.7, stat.obj.position.z),
    { get anchor() { return stat.obj.position.x > 2 ? 'right' : 'left'; }, get offset() { sOff[0] = stat.obj.position.x > 2 ? -30 : 30; sOff[1] = -24; return sOff; } });
  sBubblePin.el.classList.add('ns-sb'); sBubblePin.show(false);
  // lean: talk balloons over the speakers' heads (tails down at them), one voice at a time (S.voice)
  const mkBal = (cls) => { const d = document.createElement('div'); d.className = 's25-bubble ns-bal ' + cls; d.innerHTML = '<span class="ns-say"></span>'; return d; };
  const obal = mkBal('ns-obal'), oBalEl = obal.firstChild;
  const sbal = mkBal('ns-sbal'), sBalEl = sbal.firstChild;
  // (asleep, Ohm leans left on his pillow: the balloon steps further left so it never covers his face)
  const oBalPin = S.pin(obal, () => V3(X.bed - (G.ohmState === 'sleep' ? 2.6 : 1.7), ohm.obj.position.y + 2.0, -2.2), { anchor: 'right', offset: [-26, 0] });
  const sBalPin = S.pin(sbal, () => V3(stat.obj.position.x, stat.obj.position.y + 1.5, stat.obj.position.z), { anchor: 'bottom', offset: [0, -22] });
  oBalPin.show(false); sBalPin.show(false);
  oBalPin.el.style.zIndex = '6'; sBalPin.el.style.zIndex = '6';   // a balloon is never drawn behind a scene label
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
  if (S.lean) S.onFrame(() => {
    keepInView(sBalPin, sbal);
    // the clock sign stands where the door's name is: the name steps aside while the clock is up
    const clock = !realEl.hidden;
    if (clock && doorPill.shown) { doorPill.show(false); G.doorByClock = true; }
    else if (!clock && G.doorByClock) { G.doorByClock = false; updateSlots(); }
  });
  const left = document.createElement('div'); left.className = 'ns-left'; S.view.appendChild(left);
  const topEl = document.createElement('div'); topEl.className = 's25-pill s25-pill--read ns-top';
  if (!S.lean) S.view.appendChild(topEl);              // lean: the instruction line says the goal (the key bar says the keys)
  const choiceHost = document.createElement('div'); left.appendChild(choiceHost);
  const trialsEl = document.createElement('div'); trialsEl.className = 'ns-trials'; left.appendChild(trialsEl);
  trialsEl.setAttribute('role', 'group'); trialsEl.setAttribute('aria-label', 'trial strip');
  // lean: on the bench's front edge; on a 4:3 view (a smaller bench) a little lower, clear of the slot names
  const ePos = V3(X.store + 4.6, -0.42, 5.15);
  const energyAt = () => { if (S.lean) { const r = S.view.getBoundingClientRect(); const n = r.width / Math.max(1, r.height) < 2; ePos.y = n ? -0.85 : -0.38; ePos.x = X.store + (n ? 5.3 : 4.6); } return ePos; };
  const energyPin = S.pin('', S.lean ? energyAt : ePos, { cls: 'ns-energy', anchor: 'center' });
  const energyEl = energyPin.inner;
  energyEl.setAttribute('aria-label', 'energy strip');
  const realEl = document.createElement('div'); realEl.className = 'ns-real'; realEl.hidden = true;
  // lean: the real-bench / quiet-minute clock is a small sign above the greenhouse (the door it is about); the words
  // "Open your box door now!" go on the instruction line
  if (S.lean) S.pin(realEl, V3(GH.x + 0.9, 0.3 + GH.h + 1.25, GH.z), { anchor: 'bottom' }).el.style.zIndex = '5';
  else S.view.appendChild(realEl);
  realEl.setAttribute('aria-live', 'polite');

  // slot pills (DOM words under every slot)
  const slotPins = {};
  const slotX = { store: X.store, switch: X.sw, output: X.out, spacer: X.knob, trigger: GH.x, place: X.sw };
  const slotPinAt = { store: V3(X.store, 0.05, ROWZ + 1.3), switch: V3(X.sw, 0.05, ROWZ + 1.3), output: V3(X.out, 0.05, ROWZ + 1.3), spacer: V3(X.knob, 0.05, ROWZ + 1.3), trigger: V3(GH.x, 0.3 + GH.h + 1.5, GH.z), place: V3(X.sw, 4.6, GH.z) };
  for (const k of ['store', 'switch', 'output', 'spacer', 'trigger', 'place']) slotPins[k] = S.pin('', slotPinAt[k], { cls: 's25-pill ns-slot', anchor: k === 'trigger' || k === 'place' ? 'bottom' : 'top', html: true });
  const SLOT_WORD = { store: 'STORE', switch: 'SWITCH', output: 'OUTPUT', spacer: 'SPACER', trigger: 'TRIGGER', place: 'PLACE' };
  function iconFor(slot, v) {
    if (slot === 'trigger') return TRIG_ICON[v] || '';
    if (slot === 'spacer') return `<svg viewBox="0 0 30 20" width="30" height="20" aria-hidden="true"><rect x="1" y="1" width="28" height="3" rx="1" fill="#c5c9ce" stroke="${INK}" stroke-width="1.2"/><rect x="2" y="${16 - v * 2.3}" width="6" height="${v * 2.3}" fill="#ffd21a" stroke="${INK}" stroke-width="1.2"/><rect x="22" y="${16 - v * 2.3}" width="6" height="${v * 2.3}" fill="#ffd21a" stroke="${INK}" stroke-width="1.2"/><rect x="1" y="16" width="28" height="3" rx="1" fill="#c5c9ce" stroke="${INK}" stroke-width="1.2"/></svg>`;
    return ICON[v] || '';
  }
  function updateSlots() {
    const showing = G.phase !== 'boot' && G.def && G.def.type !== 'real' && !['sort', 'logs', 'fairTest', 'chain', 'predict'].includes(G.def && G.def.type);
    const pillsOn = showing && !(S.lean && G.phase === 'choose');   // lean: the answer tiles sit on the bench's front; the locked parts' names rest
    const useSlots = new Set(G.slots);
    for (const k of Object.keys(slotPins)) {
      const pn = slotPins[k];
      const on = pillsOn && (useSlots.has(k) || (isRemix && ['store', 'output'].includes(k)) || (!isRemix && k !== 'trigger' && k !== 'place' && SLOTS.includes(k)));
      pn.show(on);
      if (!on) continue;
      const v = k === 'trigger' ? G.M.trigger : G.M[k];
      const locked = G.locked.has(k) || (isRemix && (k === 'store' || k === 'output'));
      const cur = G.slots[G.cursor] === k && (G.phase === 'build' || G.phase === 'toy');
      // lean: the short part name (the same word as on the key bar), so the four pills never run into each other
      const val = k === 'spacer' ? `${v} ${v <= SPMIN ? 'THIN' : v >= SPMAX ? 'THICK' : ''}`.trim() : (S.lean && (PART_WORD[k] || {})[v]) || labelOf(k, v);
      pn.inner.className = `s25-pill ns-slot${cur ? ' is-cur' : ''}${locked ? ' is-locked' : ''}${G.fail && G.fail.slot === k ? ' is-bad' : ''}`;
      pn.set(`<span class="ns-slot__k">${SLOT_WORD[k]}</span><span class="ns-slot__v">${iconFor(k, v)}${esc(val)}${locked ? ICON.lock : ''}</span>`, true);
    }
    if (G.phase !== 'run' && G.phase !== 'replay') needSay();
    // lean: the push rule shows while doors push (a run, the replay); the door and the gate need no name tag
    needPin.show(showing && (!S.lean || G.phase === 'run' || G.phase === 'replay'));
    gatePin.show(showing && !S.lean);
    doorPill.show(!S.lean && ((showing && !isRemix && !G.slots.includes('place')) || !!(G.def && G.def.type === 'real')));
    G.energyWant = !G.carded && G.phase !== 'boot' && G.phase !== 'choose' && !(G.def && ['sort', 'logs', 'fairTest', 'predict'].includes(G.def.type) && G.phase !== 'run');
    // lean: the energy path is up while energy moves (a run, the replay, free play, the chain's answer) or while the
    // STORE or OUTPUT can still change; on a fixed machine it would only repeat itself
    if (S.lean && G.phase === 'real') G.energyWant = false;     // the real bench: your own switch, the tape records it
    if (S.lean && G.energyWant && (G.phase === 'build' || G.phase === 'toy')) G.energyWant = G.phase === 'toy' || !(G.locked.has('store') && G.locked.has('output')) || isRemix;
    cursorRing.visible = showing && (G.phase === 'build' || G.phase === 'toy') && !G.carded;
  }

  // ── the trial strip ──
  function stripRow(label, cls = '') {
    const row = document.createElement('div'); row.className = `ns-trow ${cls}`;
    row.innerHTML = `<span class="ns-trow__k">${esc(label)}</span>${'<span class="ns-tb" aria-label="not yet"></span>'.repeat(10)}<span class="ns-qk">${ICON.moon}</span>${'<span class="ns-qd" aria-label="quiet: not yet"></span>'.repeat(6)}<span class="ns-trow__r"></span>`;
    return row;
  }
  let curRow = null;
  function stripNew(label, keepPrev) {
    const prev = curRow;
    trialsEl.textContent = '';
    if (keepPrev && prev) { prev.classList.add('is-prev'); prev.querySelectorAll('.is-now,.is-worst').forEach((e) => e.classList.remove('is-now', 'is-worst')); trialsEl.appendChild(prev); }
    curRow = stripRow(label); trialsEl.appendChild(curRow);
    return curRow;
  }
  function stripQuietCount(n) {
    if (!curRow) return;
    const ds = curRow.querySelectorAll('.ns-qd');
    ds.forEach((d, i) => { d.hidden = i >= n; });
    curRow.querySelector('.ns-qk').hidden = n === 0 && !G.real;
  }
  function stripSet(i, kind) {
    if (!curRow) return;
    const b = curRow.querySelectorAll('.ns-tb')[i]; if (!b) return;
    curRow.querySelectorAll('.ns-tb.is-now').forEach((e) => e.classList.remove('is-now'));
    b.className = `ns-tb is-${kind}`;
    b.innerHTML = kind === 'ring' ? ICON.bell : '';
    b.setAttribute('aria-label', kind === 'ring' ? `trial ${i + 1}: ring` : kind === 'miss' ? `trial ${i + 1}: miss` : `trial ${i + 1}`);
  }
  function stripNow(i) { if (!curRow) return; curRow.querySelectorAll('.ns-tb').forEach((b, k) => b.classList.toggle('is-now', k === i)); }
  function stripQuiet(i, kind) {
    if (!curRow) return;
    const d = curRow.querySelectorAll('.ns-qd')[i]; if (!d) return;
    d.className = `ns-qd is-${kind}`; d.innerHTML = kind === 'false' ? ICON.star : '';
    d.setAttribute('aria-label', kind === 'false' ? 'false ring' : 'quiet');
  }
  function stripResult(text, html) { if (!curRow) return; const r = curRow.querySelector('.ns-trow__r'); if (html) r.innerHTML = text; else r.textContent = text; }
  function stripChange(text, two) { if (!curRow) return; const c = document.createElement('span'); c.className = `ns-trow__c${two ? ' is-two' : ''}`; c.textContent = text; curRow.appendChild(c); }
  function stripWorst(i) { if (!curRow) return; const b = curRow.querySelectorAll('.ns-tb')[i]; if (b) b.classList.add('is-worst'); }

  // ── the energy strip: STORE → CURRENT → GATE → CHIME/LAMP → SPREAD OUT (the door's push is never on it) ──
  function outWord(o) { return o === 'chime' ? `${ICON.chime}SOUND` : o === 'lamp' ? `${ICON.lamp}LIGHT` : o === 'both' ? `${ICON.chime}${ICON.lamp}SOUND + LIGHT` : 'NO OUTPUT'; }
  function energyBuild() {
    energyEl.innerHTML = `<span class="ns-energy__k">ENERGY PATH</span><span class="ns-e" data-k="store">${G.M.store === 'none' ? 'NO STORE' : 'STORE'}</span><span class="ns-ar">▶</span><span class="ns-e" data-k="current">CURRENT</span><span class="ns-ar">▶</span><span class="ns-e is-gate" data-k="gate">GATE</span><span class="ns-ar">▶</span><span class="ns-e" data-k="out">${outWord(G.M.output)}</span><span class="ns-ar">▶</span><span class="ns-e is-spread" data-k="spread">SPREAD OUT</span>`;
  }
  const eChip = (k) => energyEl.querySelector(`.ns-e[data-k="${k}"]`);
  function energyLight(upTo) {
    const order = ['store', 'current', 'gate', 'out', 'spread'];
    order.forEach((k, i) => { const e = eChip(k); if (e) e.classList.toggle('is-lit', i <= upTo && upTo >= 0); });
  }
  function energyNo(k, word) { const e = eChip(k); if (!e) return; e.classList.add('is-no'); e.textContent = word; }

  // ── talking ──
  /** How long a lean balloon stays up (game ms): long enough to read it twice. */
  const balMs = (t) => Math.min(6500, 2600 + String(t || '').length * 55);
  function say(text, mood, ms) {
    if (S.lean) {
      // lean: one voice at a time (S.voice); the balloon's tail points down at Ohm in his bed
      G.chainN = (G.chainN || 0) + 1;
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) { S.voice.hide('ohm'); return; }
      S.voice.say('ohm', { on: () => { oBalEl.textContent = t; oBalPin.show(true); obal.classList.remove('is-new'); void obal.offsetWidth; obal.classList.add('is-new'); },
        off: () => oBalPin.show(false) }, Math.max(ms || 0, balMs(t)));
      ohmWake(mood || 'happy', Math.max(3.5, t.length * 0.06)); hud.describe(t); if (kit.settings.readAloud) sfx.say(t);
      return;
    }
    sayEl.textContent = text || '';
    bubble.style.display = text ? '' : 'none';
    bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new');
    if (text) { ohmWake(mood || 'happy', Math.max(3.5, String(text).length * 0.06)); hud.describe(text); if (kit.settings.readAloud) sfx.say(text); }
    const my = ++G.sayN;
    if (ms) kit.after(ms, () => { if (G.sayN === my) bubble.style.display = 'none'; });
  }
  function ohmWake(mood = 'happy', secs = 3) { G.ohmState = 'awake'; G.ohmAwakeT = secs; ohm.setMood(mood); }
  function ohmSleep() { G.ohmState = 'sleep'; G.ohmAwakeT = 0; ohm.setMood('sleep'); }
  function staticSay(text, ms = 3200) {
    if (S.lean) {
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) S.voice.hide('static');
      else S.voice.say('static', { on: () => { sBalEl.textContent = t; sBalPin.show(true); }, off: () => sBalPin.show(false) }, Math.max(ms, balMs(t)));
      return;
    }
    sSayEl.textContent = text || ''; sBubblePin.show(!!text);
    if (text) { const my = ++G.sSay; kit.after(ms, () => { if (G.sSay === my) sBubblePin.show(false); }); }
  }
  /** A line only the default screen shows: in lean the instruction line, the bench or Ohm's balloon already says it. */
  function dStaticSay(text, ms) { if (!S.lean) staticSay(text, ms); }
  /**
   * Ohm says several lines. Default: one bubble with all of them. Lean: one balloon after another (each ≤ 12 words),
   * each up long enough to read; a newer say() cancels the rest. Resolves when the last one has had its time.
   */
  function sayChain(parts, mood) {
    let list = parts.map((x) => String(x || '').trim()).filter(Boolean);
    if (S.lean) list = [].concat(...list.map(leanSplit));
    if (!S.lean) { say(list.join(' '), mood); return kit.after(Math.min(4200, 1400 + list.join(' ').length * 30)); }
    return new Promise((resolve) => {
      let i = 0;
      const nextLine = () => {
        if (i >= list.length) { resolve(); return; }
        const t = list[i++];
        say(t, mood);
        const my = G.chainN;
        kit.after(i < list.length ? balMs(leanLine(t, LEAN_SAY)) * 0.85 : Math.min(3400, balMs(leanLine(t, LEAN_SAY)) * 0.7), () => { if (my !== G.chainN) { resolve(); return; } nextLine(); });
      };
      nextLine();
    });
  }
  /** Lean: a line as balloons of ≤ 12 words (its hand-written short twin if it has one, else whole sentences grouped). */
  function leanSplit(t) {
    if (Object.prototype.hasOwnProperty.call(LEAN_SAY, t)) return [LEAN_SAY[t]];
    const wc = (x) => x.split(/\s+/).filter(Boolean).length;
    if (wc(t) <= 12) return [t];
    const out = [];
    for (const sn of (t.match(/[^.!?…]+[.!?…]+["'’”)]*|[^.!?…]+$/g) || [t]).map((x) => x.trim()).filter(Boolean)) {
      const last = out.length - 1;
      if (last >= 0 && wc(out[last]) + wc(sn) <= 12) out[last] += ' ' + sn; else out.push(sn);
    }
    return out;
  }
  /** The model line: one bubble in the default screen, two short balloons in lean. */
  const modelParts = () => (S.lean ? MODEL_LEAN : [MODEL_LINE]);
  function chip(text, pos, ms = 1900, cls = '') { const pn = S.pin(text, pos, { cls: `s25-pill ns-chip ${cls}`, anchor: 'bottom' }); kit.after(ms, () => pn.remove()); return pn; }
  /** A chip only the default screen shows: in lean the push pill, the energy path, the tape or a balloon already says it. */
  function dChip(...a) { return S.lean ? null : chip(...a); }
  /** A scene shout only the default screen shows: in lean the instruction line or a balloon already says it. */
  function dShout(...a) { if (!S.lean) S.shout(...a); }
  const K = (n) => `<span class="s25-key">${n}</span>`;

  // ── sound (docs/design/09; every sound has a caption or a visible twin) ──
  // Juice limits (docs §4): shake ≤ 4 px, at most once per 500 ms, never on a wrong answer (a false ring is one);
  // hit-stop 40–80 ms on successes only, off with "Less motion" and "Slower".
  let lastShake = -9;
  const shake = (px) => { if (S.time - lastShake < 0.5) return; lastShake = S.time; S.bump(Math.min(4, px)); };
  const hitStop = (ms) => { if (!RM() && !(kit.settings && kit.settings.slower)) S.hitPause(Math.max(40, Math.min(80, ms))); };
  const voice = makeVoice(sfx);
  // the chime output: ding-ding, two bright bell bars (sol′ then mi′) with a bell's inharmonic shimmer
  function ding(soft) {
    voice('ding', 0.12, (E) => {
      const g = soft ? 0.07 : 0.12;
      [E.sc(11), E.sc(9)].forEach((m, i) => { const f = E.hz(m), at = i * 0.13; E.T({ at, f, a: 0.001, d: soft ? 0.45 : 0.8, g }); E.T({ at, f: f * 2.76, a: 0.001, d: 0.2, g: g * 0.25 }); E.T({ at, f: f * 5.4, a: 0.001, d: 0.06, g: g * 0.1 }); });
      E.N({ d: 0.004, g: g * 0.5, filt: { type: 'hp', f: 4000 } });
    });
  }
  // the door creaks open: a short, woody creak (bandpassed reed with a wobble), up where a Chromebook can play it
  function creak() {
    voice('creak', 0.15, (E) => {
      const r = E.rv(0.08);
      E.T({ type: 'sawtooth', f: 260 * r, f1: 300 * r, pt: 0.16, a: 0.02, d: 0.16, g: 0.07, filt: { type: 'bp', f: 950 * r, q: 6 }, vib: { rate: 11, cents: 60 } });
      E.N({ color: 'pink', a: 0.02, d: 0.12, g: 0.03, filt: { type: 'bp', f: 1400, q: 2 } });
    });
  }
  // the switch's jaws touch: a crisp click (the gate shuts)
  function click() {
    voice('click', 0.06, (E) => {
      E.N({ d: 0.005, g: 0.2, filt: { type: 'hp', f: 2600 * E.rv(0.1) } });
      E.T({ f: 1700 * E.rv(0.06), f1: 1200, pt: 0.012, a: 0, d: 0.018, g: 0.06 });
      E.T({ at: 0.004, type: 'triangle', f: 420, f1: 300, pt: 0.02, a: 0.001, d: 0.035, g: 0.1 });
    });
  }
  // the jaws stop short of each other: a soft felt thup
  function thup() { sfx.play('bump', { gain: 0.8 }); }
  // the sleeping robot snores (in and out, a little wheeze)
  function snore() {
    voice('snore', 1.2, (E) => {
      E.N({ color: 'pink', a: 0.25, d: 0.35, g: 0.06, filt: { type: 'bp', f: 420, f1: 700, ft: 0.4, q: 2 } });
      E.T({ type: 'triangle', at: 0.05, f: 110, f1: 130, pt: 0.4, a: 0.2, d: 0.3, g: 0.04, am: { rate: 22, depth: 0.6 } });
      E.N({ at: 0.75, color: 'pink', a: 0.05, d: 0.35, g: 0.04, filt: { type: 'bp', f: 1800, f1: 900, ft: 0.3, q: 1 } });
    });
  }
  // Ohm wakes: a yawn that slides up and down, then a happy robot ding (FM, exact pitch)
  function wake() {
    voice('wake', 0.8, (E) => {
      E.T({ type: 'triangle', f: E.hz(E.sc(2)), f1: E.hz(E.sc(5)), pt: 0.22, a: 0.04, d: 0.3, g: 0.07, vib: { rate: 5, cents: 25, delay: 0.1 } });
      E.T({ at: 0.24, type: 'triangle', f: E.hz(E.sc(5)), f1: E.hz(E.sc(1)), pt: 0.25, a: 0.01, d: 0.28, g: 0.05 });
      E.N({ color: 'pink', a: 0.08, d: 0.35, g: 0.03, filt: { type: 'bp', f: 900, q: 0.8 } });
      const f = E.hz(E.sc(7) + 12);
      E.T({ at: 0.55, f, a: 0.001, d: 0.5, g: 0.1, fm: { ratio: 2, index: 1.5, index1: 0.05, d: 0.08 } }); E.T({ at: 0.58, f: f * 4, a: 0.001, d: 0.05, g: 0.02 });
    });
  }
  // Ohm, already awake, answers a ring: a tiny robot bip-bip
  function beep() { voice('beep', 0.15, (E) => { [E.sc(9), E.sc(11)].forEach((m, i) => E.T({ at: i * 0.09, f: E.hz(m), a: 0.002, h: 0.03, d: 0.06, g: 0.06, fm: { ratio: 2, index: 1.5, index1: 0.3, d: 0.05 } })); }); }
  // a FALSE ring: the bell glitches with a soft bzzt (gentle: a buzz of the bell, not a buzzer)
  function falseBuzz() {
    voice('false', 0.3, (E) => {
      E.T({ type: 'sawtooth', f: E.hz(E.sc(4)), a: 0.005, h: 0.12, d: 0.08, g: 0.05, filt: { type: 'lp', f: 1600 }, am: { rate: 28, depth: 0.8 } });
      E.T({ type: 'triangle', f: E.hz(E.sc(4)), f1: E.hz(E.sc(2)), pt: 0.2, a: 0.005, d: 0.2, g: 0.05 });
    });
  }
  // the quiet minute: crickets (pairs of tiny chirps, high but under 6 kHz), now and then
  function crickets() {
    voice('cricket', 0.3, (E) => {
      const f = 4200 * E.rv(0.05), n = 2 + Math.floor(E.rand() * 2);
      for (let k = 0; k < n; k++) E.T({ at: k * 0.085, f, a: 0.004, h: 0.03, d: 0.03, g: 0.022, am: { rate: 45, depth: 0.9 } });
    });
  }
  // the generator box: hmmm… pfft (a hopeful hum that gives up into a puff)
  function genPfft() {
    voice('gen', 0.5, (E) => {
      E.T({ type: 'triangle', f: E.hz(E.sc(0)), f1: E.hz(E.sc(0)) * 0.94, pt: 0.6, a: 0.05, h: 0.35, d: 0.2, g: 0.06, am: { rate: 8, depth: 0.5 } });
      E.N({ at: 0.6, color: 'pink', a: 0.01, d: 0.3, g: 0.12, filt: { type: 'bp', f: 900, f1: 400, ft: 0.25, q: 1 } });
    });
  }
  // the sun panel yawns at night (no light to change)
  function sunYawn() {
    voice('yawn', 1, (E) => { E.T({ type: 'triangle', f: 330, f1: 190, pt: 0.6, a: 0.08, d: 0.55, g: 0.08, vib: { rate: 5, cents: 30, delay: 0.15 } }); E.N({ color: 'pink', a: 0.1, d: 0.45, g: 0.04, filt: { type: 'bp', f: 900, q: 0.8 } }); });
  }
  // (the home-made night drone is gone: the kit's focus bed plays under the game, game0 … game4 by level)

  // ── zoom (the slow-motion close-up): a crop of the camera's view around one point ──
  const Z = { k: 1, tx: 0, ty: 0, lift: 0 };
  const BENCH_FRONT = V3(1.6, -1.22, 5.1);            // the bottom of the bench's front edge
  function applyZoom() {
    const cam = S.camera;
    const r = S.view.getBoundingClientRect(); const vw = Math.max(2, r.width), vh = Math.max(2, r.height);
    // lean: on a taller view (4:3) the bench slides down a little, so the empty floor under it shrinks (the wall gets it)
    // (and while a question is up it lifts by Z.lift, so the answer tiles sit on the floor, not on the bench)
    const dy = S.lean ? Math.round(Math.max(0, vh - vw / 2.35) * 0.5 - Z.lift) : 0;
    if (Z.k <= 1.001) {
      if (dy !== 0) { if (!cam.view || !cam.view.enabled || cam.view.offsetY !== -dy || cam.view.fullWidth !== vw || cam.view.fullHeight !== vh) cam.setViewOffset(vw, vh, 0, -dy, vw, vh); }
      else if (cam.view && cam.view.enabled) cam.clearViewOffset();
      return;
    }
    const w = vw / Z.k, h = vh / Z.k;
    cam.setViewOffset(vw, vh, clamp(Z.tx - w / 2, 0, vw - w), clamp(Z.ty - h / 2, 0, vh - h) - dy, w, h);
  }
  async function zoomTo(pos, k = 2.1) {
    Z.k = 1; applyZoom();
    const p = S.project(pos); Z.tx = p.x; Z.ty = p.y;
    if (RM()) { Z.k = k; return; }
    await kit.tween(Z, { k }, 520, 'inOut');
  }
  async function zoomOut() { if (RM()) { Z.k = 1; return; } await kit.tween(Z, { k: 1 }, 420, 'inOut'); }

  // ── flow ──
  function scanKeys() {
    if (G.phase === 'choose') return ['left', 'right', 'click'];
    if (G.phase === 'real') return G.real && G.real.quiet ? ['space', 'click'] : ['space'];
    if (G.phase === 'build') return ['left', 'right', 'up', 'down', 'click'];
    if (G.phase === 'toy') return ['space', 'up', 'right', 'click'];
    return null;
  }
  const canAct = () => alive && !S.cardOpen && !(kit.cards && kit.cards.open) && !kit.paused;
  async function start() {
    const my = ++run_;
    G.phase = 'cards';
    hud.level(0, 0);
    if (isRemix) return remixStart(my);
    if (G.level >= 3 || !levels.some((lv) => (lv.items || []).some((it) => it.type === 'sort'))) G.revealed = new Set(crit.concat(lim).map((c) => c.id));
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.level - 1];
    const toyFirst = !!(lv.items && lv.items[0] && lv.items[0].type === 'toy');
    hud.level(toyFirst ? 0 : G.level, toyFirst ? 0 : levels.length);   // free play runs at the game0 bed (startItem shows the pips after it)
    hud.title(`${qTitle} · ${lv.name}`);
    G.phase = 'cards';
    G.lv = { wrong: 0, hints: 0 };
    clearItem();
    const sorts = lv.items.filter((it) => it.type === 'sort');
    if (sorts.length) for (const it of sorts) { const side = cardSide(it.line, C.card); const list = side === 0 ? crit : lim; const hit = list.find((e) => cardSide(it.line, { criteria: side === 0 ? [e] : [], constraints: side === 1 ? [e] : [] }) === side); if (hit) G.revealed.delete(hit.id); }
    cardReveal();
    const extra = [];
    if (G.level === 1 || lv.items.some((it) => it.type === 'real')) extra.push({ text: SAFE_LINE, small: true });
    if (G.level === 3 && C.model && C.model.likeNotLike) extra.push({ text: C.model.likeNotLike, small: true });
    leanCard('levelIntro', 'PLAY');
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.level} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || lv.goal || '', ...extra], keys: [{ key: 'space', label: 'PLAY', primary: true }] });
    if (my !== run_) return;
    G.ii = 0;
    startItem();
  }
  function clearItem() {
    hideHelp(); hideChoices(); clearFail();
    G.queue = []; G.busy = false; G.toy = false; G.real = null; realEl.hidden = true; realEl.className = 'ns-real'; G.realLine = null; G.quietNow = false;
    if (S.lean) S.progress(null);
    G.doorA = 0; G.sq = 0; G.bundle.on = false; Z.k = 1; applyZoom();
    G.prevM = null; G.itemRuns = 0; G.res = null; G.versions = [];
    signPin.inner.classList.remove('is-flip');
  }
  function setMachine(def) {
    const st = def.start || {};
    G.M = { store: st.store || 'laptop', switch: st.switch || 'sponge', output: st.output || 'chime', spacer: num(st.spacer, 4) };
    if (def.type === 'store') G.M = { store: def.store, switch: 'sponge', output: 'chime', spacer: 4 };
    if (def.places) G.M.place = st.place || 'near';
    G.slots = SLOTS.slice(); if (def.places) G.slots.push('place');
    G.locked = new Set(def.locked || []);
    if (def.type === 'store' || (def.type === 'machine' && !def.guided)) G.locked = new Set(SLOTS);
    if (def.guided) G.locked = new Set(['switch', 'spacer']);
    G.door = def.door || 'bench'; G.time = def.time || 'night';
    G.cursor = Math.max(0, G.slots.findIndex((k) => !G.locked.has(k)));
    if (def.guided) G.cursor = 0;
    setDoorLook();
  }
  function setDoorLook() {
    const d = G.door;
    const col = d === 'greenhouse' ? '#00b85c' : d === 'catflap' ? '#ff6a13' : d === 'lid' ? '#ff6a13' : '#d9a066';
    doorPanel.material = S.mat(col);
    doorPanel.scale.set(1, d === 'catflap' ? 0.75 : 1, d === 'greenhouse' ? 1.6 : 1);
    ears.count(d === 'catflap' ? 2 : 0); ears.commit();
    knobM.visible = d !== 'catflap';
    foot.visible = d === 'mat'; ball.visible = d === 'ball';
    doorPill.set((S.lean && { greenhouse: 'OHM\'S DOOR', bench: 'TEST DOOR', catflap: 'CAT FLAP' }[d]) || doorOf(d, C).label || 'DOOR');
  }
  function startItem() {
    const lv = levels[G.level - 1];
    const def = lv.items[G.ii];
    if (!def || (def.spicy && !G.spicyRun)) return levelEnd();
    clearItem();
    G.def = def;
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.itemHinted = false; G.itemWrong = 0; G.chainMissed = false;
    G.scriptI = def.guided && Array.isArray(def.script) ? 0 : null;
    S.notYet.reset();
    cardReset(); cardReveal();
    const t = def.type;
    if (['sort', 'logs', 'fairTest', 'chain', 'predict'].includes(t)) {
      if (!G.M) setMachine({ start: {} });
      energyBuild(); showProps();
      trialsEl.textContent = ''; curRow = null;
      if (t === 'predict' && def.twist === 'staticOnce') return staticOnce(def);
      G.phase = 'choose';
      return askCard(def);
    }
    if (t === 'real') return realStart(def);
    setMachine(def);
    showProps(); energyBuild();
    trialsEl.textContent = ''; curRow = null;
    G.phase = t === 'toy' ? 'toy' : 'build';
    if (t === 'toy') { G.M = { store: 'laptop', switch: 'sponge', output: 'chime', spacer: 4 }; G.locked = new Set(); G.toy = true; G.toyT = 0; G.toyPresses = 0; showProps(); energyBuild(); }
    if (t === 'store') { G.phase = 'choose'; askCard({ ...def.predict, kind: 'predict' }); }
    else say(itemSay(def), 'happy');
    twist(def);
    if (def.finale) { G.finale = { met: false, runs: 0, oneChange: true, runsToMeet: 99 }; }
    hud.title(`${qTitle} · ${lv.name}${t === 'toy' ? ' · free play' : ''}`);
    if (t === 'toy') hud.level(0, 0); else hud.level(G.level, levels.length);
    updateSlots(); railFor(); topText();
  }
  function itemSay(def) {
    if (def.guided && def.script) return def.script[0].say;
    if (def.say) return def.say;
    if (def.type === 'machine') return def.story || 'Ohm\'s machine is built. Press CLICK: ten trials and a quiet minute.';
    if (def.type === 'fix') return def.twist === 'heavierDoor' ? 'Ohm\'s own greenhouse door. It pushes harder. Turn the SPACER, then RUN.' : `Turn the SPACER knob. Change one thing, then RUN. ${def.goal && def.goal.output ? '' : 'Ring 9 of 10, never by itself.'}`.trim();
    if (def.type === 'design') return def.spicy ? 'A cat flap pushes softly. Find a spacer, or move the switch.' : 'Night shift! Build my wake-up machine. It must ring AND light up. Then RUN.';
    if (def.type === 'store') return 'Press CLICK to run it.';
    return 'Build it, then RUN.';
  }
  function twist(def) {
    const sh = (w, c) => dShout(w, V3(GH.x, 4.2, GH.z), { color: c, size: 46 });
    if (def.twist === 'heavierDoor') { sh('HEAVIER DOOR!', '#35dc8a'); return; }
    if (def.spicy) { sh('SPICY!', '#ff5068'); return; }
    // (lean: Static only hops; one voice, and Ohm's line has the floor)
    if (def.finale) { sh('NIGHT SHIFT!', '#ffd21a'); kit.after(500, () => { dStaticSay('Ooh, an empty bench! I can help!', 3000); stat.hop(0.7); }); return; }
    if (def.type === 'store' && def.store === 'generator') { dShout('FREE ENERGY?!', V3(X.store, 3.2, ROWZ), { color: '#ffd21a', size: 44 }); kit.after(400, () => { dStaticSay('Look! It says FREE ENERGY!', 3200); stat.hop(0.8); }); return; }
    if (def.type === 'fix' || def.type === 'machine') { if (!RM()) ohm.hop(0.4); }
  }
  function topText() {
    const def = G.def; let h = '';
    if (!def) { topEl.innerHTML = ''; return; }
    const w = scriptWait();
    if (G.phase === 'toy') h = `<b>FREE PLAY</b> ${K('SPACE')} is your switch. ${K('↑')}${K('↓')} change parts.`;
    else if (G.phase === 'build' && def.guided && w) h = w === 'run' ? `<b>RUN</b> ${K('CLICK')} runs ten trials.` : /^store/.test(w) ? `<b>STORE</b> ${K('↑')} until COMPUTER BATTERY.` : `<b>OUTPUT</b> ${K('→')}${K('→')} then ${K('↑')} until CHIME.`;
    else if (G.phase === 'build') {
      const locked = G.slots.every((k) => G.locked.has(k));
      h = locked ? `<b>${def.type === 'store' ? 'TEST IT' : 'RUN IT'}</b> ${K('CLICK')} ten trials and a quiet minute.` : `<b>${def.type === 'fix' ? 'FIX IT' : def.finale ? `VERSION ${G.itemRuns + 1}` : 'BUILD'}</b> ${K('←')}${K('→')} slot ${K('↑')}${K('↓')} part ${K('CLICK')} run`;
    } else if (G.phase === 'run') h = '<b>TESTING</b> 10 openings, then a quiet minute.';
    else if (G.phase === 'replay') h = '<b>SLOW MOTION</b> Watch the failure point.';
    else if (G.phase === 'choose') h = '';
    topEl.innerHTML = h;
    leanAsk();
  }
  function railFor() {
    const ph = G.phase;
    const w = scriptWait();
    const build = ph === 'build' || ph === 'toy';
    const allLocked = G.slots.every((k) => G.locked.has(k));
    S.rail.off('left', !((build && !allLocked && (!w || /^output/.test(w))) || ph === 'choose'));
    S.rail.off('right', !((build && !allLocked && (!w || /^output/.test(w))) || ph === 'choose'));
    S.rail.off('up', !(build && !allLocked && (!w || w !== 'run')));
    S.rail.off('down', !(build && !allLocked && !w));
    S.rail.off('click', !((build && (!w || w === 'run')) || ph === 'choose' || (ph === 'real' && G.real && G.real.quiet)));
    S.rail.off('space', !(build || ph === 'real' || ph === 'choose'));
    clickLabel(ph === 'choose' ? 'CHOOSE' : ph === 'real' ? 'END QUIET' : 'RUN');
    for (const k of ['left', 'right', 'up', 'down', 'click', 'space']) S.rail.glow(k, false);
    if (w === 'run' || (ph === 'build' && allLocked)) S.rail.glow('click', true);
    else if (w && /^store/.test(w)) S.rail.glow('up', true);
    else if (w && /^output/.test(w)) S.rail.glow(G.slots[G.cursor] === 'output' ? 'up' : 'right', true);
    if (ph === 'toy') S.rail.glow('space', true);
    if (ph === 'choose') S.rail.glow('click', true);
    if (ph === 'real' && G.real && G.real.open) S.rail.glow('space', true);
    leanRail();
  }
  function scriptWait() { const d = G.def; return d && d.guided && d.script && G.scriptI != null && d.script[G.scriptI] ? d.script[G.scriptI].wait : null; }

  // ── lean: the one instruction line (the goal, never the keys) and the key bar ──
  const sentences = (s) => String(s || '').match(/[^.!?]+[.!?]+/g) || (s ? [String(s)] : []);
  /** "6 rings out of 10. Watch the miss. What is the failure point?" → the question on the line, the rest in Ohm's balloon. */
  const questionOf = (ask) => { const ss = sentences(ask).map((x) => x.trim()); const q = ss.filter((x) => x.endsWith('?')); return q.length ? q[q.length - 1] : ''; };
  const storyOf = (ask) => sentences(ask).map((x) => x.trim()).filter((x) => !x.endsWith('?')).join(' ');
  const SCRIPT_GOAL = { 'store:laptop': 'Put the computer battery in the STORE.', 'output:chime': 'Now put the chime on the OUTPUT.', run: 'Run it: open the door ten times!' };   // the CLICK key says RUN
  /** The goal right now, in plain words; null keeps the line as it is (a card has the floor). */
  function goalNow() {
    const d = G.def, ph = G.phase;
    if (!d || ph === 'cards' || ph === 'boot' || ph === 'done') return null;
    if (ph === 'toy') return 'Tap your own switch. Ring the chime!';
    if (ph === 'real') return G.realLine || null;
    if (ph === 'run') return G.quietNow ? 'The quiet minute: nobody opens the door.' : 'Ten door openings. Watch the strip fill!';
    if (ph === 'replay') return 'Slow motion: find the failure point.';
    if (ph === 'choose' && G.ch) {
      const k = G.ch.kind;
      if (k === 'sort') return 'Must it DO this, or is it a LIMIT?';
      if (k === 'predict' && d.type === 'store') return questionOf(d.predict && d.predict.ask) || 'Will the chime ring?';
      return questionOf(G.ch.ask) || 'Pick one.';
    }
    if (ph !== 'build') return null;
    if (isRemix) return G.itemRuns ? 'Change one thing. Meet the card!' : 'Pick a trigger. Meet the card!';
    const w = scriptWait();
    if (w && SCRIPT_GOAL[w]) return SCRIPT_GOAL[w];
    if (G.slots.every((k) => G.locked.has(k))) return d.type === 'store' ? 'Test it. Does the chime ring?' : 'Run it ten times. Check the card.';   // the key's word: TEST or RUN (d0Run)
    if (G.itemRuns > 0) return `Change one thing. ${d0Run() === 'TEST' ? 'Test' : 'Run'} it again.`;
    if (d.type === 'fix') return d.twist === 'heavierDoor' ? 'A heavier door! Find the spacer that works.' : 'Find the spacer that meets the card.';
    if (d.spicy) return 'Make the cat flap ring the chime.';
    if (d.type === 'design') return 'Build a machine that rings AND lights up.';
    return `Build it, then ${d0Run().toLowerCase()} it.`;
  }
  function leanAsk(text) {
    if (!S.lean) return;
    const t = text != null ? text : goalNow();
    if (t == null) return;
    const ph = G.phase;
    const keys = ph === 'build' && (scriptWait() === 'run' || G.slots.every((k) => G.locked.has(k))) ? ['click'] : ph === 'toy' ? ['space'] : [];
    S.instruct(t, { read: () => sfx.say(t), keys });
  }
  /** Lean: the word and picture for ↑ / ↓ on this slot (the part each would put in). */
  function partKey(slot, d) {
    if (slot === 'spacer') return d > 0 ? ['THICKER', 'thicker', G.M.spacer >= SPMAX] : ['THINNER', 'thinner', G.M.spacer <= SPMIN];
    if (slot === 'place') { const o = optionsFor('place'); const v = o[(o.indexOf(G.M.place) + 1) % o.length]; return [v === 'edge' ? 'TO THE EDGE' : 'TO THE HINGE', 'move', false]; }
    const opts = optionsFor(slot) || [];
    const key = slot === 'trigger' ? 'trigger' : slot;
    const i = Math.max(0, opts.indexOf(G.M[key]));
    const v = opts[(i + d + opts.length) % opts.length];
    return [(PART_WORD[slot] || {})[v] || labelOf(slot, v), slot === 'trigger' ? TRIG_ICON[v] : ICON[v] || ICON.none, false];
  }
  /** Lean: ↑ / ↓ change word and picture with the slot and the part (BATTERY → PACK → LAMP), which changed their widths
   *  and slid every key beside them 10–30 px between guided steps. Each keeps the width of the widest word + picture it
   *  can show on this machine (every part of each slot the cursor can reach), measured once per machine in one frame
   *  (nothing paints in between), so the bar stays put. No slots: the keys size themselves again (off the bench). */
  function steadyParts(slots) {
    const sig = slots ? `${G.level}|${slots.join(',')}|${window.innerWidth}` : '';
    if (sig === steadySig) return;
    steadySig = sig;
    for (const [key, d] of [['up', 1], ['down', -1]]) {
      const b = railBtn(key); if (!b) continue;
      b.style.width = b.style.flex = '';
      if (!sig) continue;
      const words = [];
      for (const slot of slots) {
        if (slot === 'spacer') words.push(partKey(slot, d));
        else if (slot === 'place') words.push(['TO THE EDGE', 'move'], ['TO THE HINGE', 'move']);
        else for (const v of optionsFor(slot) || []) words.push([(PART_WORD[slot] || {})[v] || labelOf(slot, v), slot === 'trigger' ? TRIG_ICON[v] : ICON[v] || ICON.none]);
      }
      b.style.flex = 'none';                    // natural width, not what the bar squeezed it to
      let w = 0;
      for (const [word, pic] of words) { railSet(key, word, pic); w = Math.max(w, b.offsetWidth); }   // (unhides it: leanRail hides it again)
      b.style.flex = '0 .75 auto';              // a full bar (1024 px) squeezes the steady keys too, a bit less than the
      b.style.width = `${w}px`;                 // rest (their widest words fill them): steady either way
      // (leanRail sets the real word right after, in the same frame)
    }
  }
  /** Lean: the key bar for this moment (keycap + picture + one word, never the same word twice). */
  function leanRail() {
    if (!S.lean) return;
    const ph = G.phase, w = scriptWait();
    const build = ph === 'build' || ph === 'toy';
    const busy = ph === 'run' || ph === 'replay';
    S.hintKey(!!G.def && (build || ph === 'choose' || ph === 'real'));
    // a run or the replay: no key does anything, so the bar rests empty (arrows pressed now still wait in the queue)
    if (busy) { for (const k of ['left', 'up', 'down', 'right', 'space', 'click']) { const b = railBtn(k); if (b) b.hidden = true; } return; }
    if (ph === 'choose') {
      const many = G.ch && G.ch.n > 1;
      railSet('left', 'BACK', 'back', { off: !many }); railSet('right', 'NEXT', 'next', { off: !many });
      railSet('up', '', '', { hide: true }); railSet('down', '', '', { hide: true });
      railSet('space', 'MY SWITCH', '', { hide: true });          // SPACE picks too; the bar shows one PICK
      railSet('click', 'PICK', 'pick');
      return;
    }
    if (ph === 'real') {
      for (const k of ['left', 'up', 'down', 'right']) railSet(k, '', '', { hide: true });
      railSet('space', 'MY SWITCH', '');
      railSet('click', 'SKIP', 'skip', { hide: !(G.real && G.real.quiet) });   // a teacher ends the real quiet minute early
      return;
    }
    if (build) {
      const slot = G.slots[G.cursor];
      const allLocked = G.slots.every((k) => G.locked.has(k));
      const slotLocked = G.locked.has(slot) || (isRemix && (slot === 'store' || slot === 'output'));
      // one free slot (a fix: only the SPACER turns): BACK / NEXT would only visit locked parts, so they leave the bar
      const free = G.slots.filter((k) => !G.locked.has(k) && !(isRemix && (k === 'store' || k === 'output'))).length;
      const navHide = allLocked || (free < 2 && !slotLocked);
      const navOff = !!w && !/^output/.test(w);
      railSet('left', 'BACK', 'back', { off: navOff || G.cursor <= 0, hide: navHide });
      railSet('right', 'NEXT', 'next', { off: navOff || G.cursor >= G.slots.length - 1, hide: navHide });
      const [uw, up, uEnd] = partKey(slot, 1), [dw, dp, dEnd] = partKey(slot, -1);
      steadyParts(navHide ? [slot] : G.slots);
      const partsOff = allLocked || slotLocked || w === 'run' || (!!w && /^output/.test(w) && slot !== 'output');
      railSet('up', uw, up, { off: partsOff || uEnd, hide: allLocked });
      // two choices (near / edge): ↑ moves it; ↓ would say the same thing, so it rests off the bar
      railSet('down', dw, dp, { off: partsOff || dEnd || !!w, hide: allLocked || slot === 'place' });
      railSet('space', 'MY SWITCH', '', { off: !!w && w !== 'run' });
      railSet('click', d0Run(), 'run', { off: !!w && w !== 'run' });
      // a guided step names one key: the keys it turns back stay on the bar greyed out in place (railSet's `off` above,
      // S.rail.off, the kit's bar-truth rule) and the one it takes glows (railFor), so the bar never jumps between steps
      return;
    }
    leanKeysRest(S.cardOpen || (kit.cards && kit.cards.open) ? S.cardKind || 'card' : null);
  }
  const d0Run = () => (G.def && G.def.type === 'store' ? 'TEST' : 'RUN');
  /** Lean: under a card (or between moments) only SPACE does something; the other keys leave the bar. */
  function leanKeysRest(card, label) {
    steadyParts(null);
    for (const k of ['left', 'up', 'right', 'click']) railSet(k, '', '', { hide: true });
    railSet('down', 'PLAY AGAIN', '', { hide: card !== 'finish' || !label });   // no spicy: PLAY AGAIN is the main button, on SPACE
    if (card === 'finish') railSet('space', label || 'PLAY AGAIN', '', {});
    else railSet('space', label || G.cardLabel || 'GO', '', { hide: !card });
    S.hintKey(false);
  }
  /** Lean: a card is about to take the floor: no stale goal, balloon or hint key under it. */
  function leanCard(kind, label) {
    if (!S.lean) return;
    S.instruct(''); S.progress(null); S.voice.clear();
    G.cardLabel = label;
    leanKeysRest(kind || 'card', label);
  }
  function scriptCheck(evt) {
    const d = G.def; if (!d || !d.guided || !d.script) return;
    const w = scriptWait(); if (!w) return;
    const m = /^(store|switch|output):(\w+)$/.exec(w);
    if ((m && G.M[m[1]] === m[2]) || evt === w) {
      G.scriptI++;
      S.notYet.reset();
      const st = d.script[G.scriptI];
      if (st) say(st.say, 'happy');
      sfx.play('good'); S.burst(V3(slotX[m ? m[1] : 'switch'], 1.6, ROWZ), { count: 14, colors: ['#35dc8a', '#ffffff', '#ffd21a'] });
      railFor(); topText();
    }
  }

  // ── the bench: moving the cursor and changing parts ──
  function optionsFor(slot) {
    if (slot === 'store') return STORES; if (slot === 'switch') return SWITCHES; if (slot === 'output') return OUTPUTS;
    if (slot === 'place') return Object.keys(dict(C.sim, 'places'));
    if (slot === 'trigger') return Object.keys(REMIX_DOORS);
    return null;
  }
  function onDir(dx, dy) {
    if (!canAct()) return;
    G.idle = 0;
    if (G.phase === 'choose') { if (dx || dy) choiceMove(dx || dy); return; }
    if (G.phase === 'run' || G.phase === 'replay') { if (G.queue.length < 3) G.queue.push([dx, dy]); return; }
    if (G.phase !== 'build' && G.phase !== 'toy') return;
    const w = scriptWait();
    if (dx) {
      if (w && !/^output/.test(w)) { S.notYet(dx < 0 ? 'left' : 'right', { right: w === 'run' ? 'click' : 'up' }); return; }
      if (G.slots.every((k) => G.locked.has(k))) { S.notYet(dx < 0 ? 'left' : 'right', { right: 'click', shout: 'RUN IT!' }); return; }
      G.cursor = clamp(G.cursor + dx, 0, G.slots.length - 1);
      sfx.play('menuMove', { i: G.cursor }); updateSlots(); railFor();
      if (w) scriptCheck();
      return;
    }
    const slot = G.slots[G.cursor];
    if (w === 'run') { S.notYet(dy < 0 ? 'up' : 'down', { right: 'click' }); return; }
    if (w && /^output/.test(w) && slot !== 'output') { S.notYet(dy < 0 ? 'up' : 'down', { right: 'right', line: 'First press RIGHT to the OUTPUT slot.' }); return; }
    if (G.locked.has(slot) || (isRemix && (slot === 'store' || slot === 'output'))) {
      sfx.play('bump'); const pn = slotPins[slot];
      if (pn) { pn.inner.classList.remove('is-bad'); void pn.inner.offsetWidth; pn.inner.classList.add('is-bad'); kit.after(500, () => pn.inner.classList.remove('is-bad')); }
      chip('locked for this test', V3(slotX[slot], 2.6, ROWZ), 1400);
      return;
    }
    changePart(slot, dy < 0 ? 1 : -1);
  }
  function changePart(slot, d) {
    if (slot === 'spacer') {
      const v = clamp(G.M.spacer + d, SPMIN, SPMAX);
      if (v === G.M.spacer) { sfx.play('bump'); chip(d > 0 ? 'thickest already' : 'thinnest already', V3(X.knob, 2.4, ROWZ), 1200); return; }
      G.M.spacer = v;
      sfx.play('place'); sfx.play('count', { i: v });          // a spacer slides in: thicker climbs the scale
      dChip(d > 0 ? 'thicker' : 'thinner', V3(X.sw, 2.2, ROWZ), 1100);
    } else {
      const opts = optionsFor(slot);
      const key = slot === 'trigger' ? 'trigger' : slot;
      const i = opts.indexOf(G.M[key]);
      G.M[key] = opts[((i < 0 ? 0 : i) + d + opts.length) % opts.length];
      if (slot === 'trigger') { G.door = G.M.trigger; setDoorLook(); }
      sfx.play('snap', { gain: 0.8 });                     // a part clips into its slot
      if (slot === 'store' || slot === 'output') { showProps(); energyBuild(); }
    }
    const pn = slotPins[slot]; if (pn) { pn.inner.classList.remove('is-changed'); void pn.inner.offsetWidth; pn.inner.classList.add('is-changed'); }
    if (G.fail) clearFail();
    if (G.toy) G.toyPresses++;
    updateSlots(); energyBuild();
    scriptCheck();
    leanRail();                          // lean: ↑ / ↓ now name the next parts
  }

  // ── SPACE: your own door switch (the toy and the bench) ──
  async function mySwitch() {
    if (G.busy) return;
    G.busy = true;
    const my = run_;
    if (G.toy) G.toyPresses++;
    const t = { push: 9, need: need(G.M, C), closes: true, ring: storeWorks(G.M.store, G.time, C) && outputTakes(G.M.output, C) };
    try { await doTrial(t, { mine: true }); } finally { if (my === run_) G.busy = false; }
    if (my !== run_) return;
    if (!G.toySaid && G.toy && t.ring) { G.toySaid = true; const def = G.def; kit.after(500, () => { if (G.def === def) say(def.after || 'Your switch closed the gate. The store sent the energy.', 'happy', 5000); }); }
    else if (!t.ring && !G.toy) say(lines[failurePoint(G.M, run(G.M, G.door, G.time, C), C)] || lines.noStore, 'puzzled', 4000);
  }

  // one door opening, animated: the door flops onto the jaws; if they touch, the gate closes and the bundle rides
  async function doTrial(t, o = {}) {
    const my = run_;
    const slow = !!o.slow, k = slow ? 4.5 : o.mine ? 1.4 : 1;
    const ok = () => my === run_ && alive;
    if (!o.mine || G.door !== 'ball') creak();
    if (slow || o.first) hud.caption(caps.door, 1400);
    if (!o.mine) needSay(t.push, t.need, 'PUSH', slow);
    await kit.tween(G, { doorA: 1 }, 170 * k, 'in');
    if (!ok()) return;
    const sq = t.closes ? 1 : Math.min(0.82, (t.push / Math.max(1, t.need)) * 0.82);
    await kit.tween(G, { sq }, 90 * k, 'out');
    if (!ok()) return;
    if (slow && !o.mine) dChip(`▼ PUSH ${t.push}`, V3(X.sw, 1.6, CONTACT_Z), 3600, 'is-push');
    if (t.closes) {
      click();
      S.burst(V3(X.sw + 0.2, 0.6, ROWZ + 0.4), { count: slow ? 18 : 6, colors: ['#ffffff', '#35dc8a', '#ffe566'], speed: 3, up: 3, size: 0.5, life: 0.5 });
      gatePin.inner.classList.add('is-shut'); gatePin.set('GATE SHUT');
      if (slow) dChip('TOUCH!', V3(X.sw, 1.3, ROWZ + 0.8), 2200, 'is-touch');
    } else {
      thup();
      if (slow) { dChip('GAP!', V3(X.sw, 1.35, ROWZ + 0.8), 3600, 'is-gap'); hud.caption(caps.miss, 1800); }
    }
    if (t.ring) await energyRide(slow);
    else if (t.closes) await noEnergy(slow || o.mine);
    if (!ok()) return;
    if (t.ring) { if (!o.quietRing) ohmReact('ring', slow); }
    else if (!t.closes && !o.mine) ohmReact('miss', slow);
    await kit.after(slow ? 900 : 70);
    if (!ok()) return;
    gatePin.inner.classList.remove('is-shut'); gatePin.set('GATE');
    if (!slow) needSay();
    await kit.tween(G, { sq: 0, doorA: 0 }, 150 * k, 'out');
  }
  // the rule on one pill (playtest 3: grade-4 words): PUSH 5 · NEEDS 4 ✓ → the jaws touch; PUSH 3 · NEEDS 4 ✗ GAP
  function needSay(v, n, word = 'PUSH', big = false) {
    if (v == null) { needPin.inner.className = 's25-pill ns-need'; needPin.set(`NEEDS A PUSH OF <i>${need(G.M, C)}</i>`, true); return; }
    const ok = v >= n;
    needPin.inner.className = `s25-pill ns-need ${ok ? 'is-yes' : 'is-no'}${big ? ' is-big' : ''}`;
    needPin.set(`${word} <i>${v}</i> · NEEDS <i>${n}</i> ${ok ? '✓' : '✗ GAP'}`, true);
  }
  // the bundle leaves the STORE, rides the wire as current through the GATE, and the output changes it
  async function energyRide(slow) {
    const my = run_;
    energyBuild();
    const b = G.bundle; b.on = true; b.k = 0;
    const st = { k: 0 };
    const dur = slow ? 1500 : 230;
    const off = S.onFrame(() => { b.k = st.k; energyLight(st.k < 0.15 ? 0 : st.k < 0.5 ? 1 : st.k < 0.75 ? 2 : 2); });
    await kit.tween(st, { k: 1 }, dur, 'linear');
    off();
    b.on = false;
    if (my !== run_) return;
    energyLight(3);
    const o = G.M.output;
    const p = prop('output', o);
    if (o === 'chime' || o === 'both') { ding(!slow && G.phase === 'run'); G.ringK = [0, -0.25, -0.5]; if (p.parts.bell) p.swing = 1; }
    if (o === 'lamp' || o === 'both') { G.lampK = 1; if (o === 'lamp') sfx.play('spark', { gain: slow || G.phase !== 'run' ? 1 : 0.6 }); }
    if (!G.capRing) { G.capRing = true; hud.caption(o === 'lamp' ? caps.lamp : caps.chime, 1500); }
    S.burst(V3(X.out, 2.0, ROWZ), { count: slow ? 20 : 8, colors: o === 'lamp' ? ['#ffe566', '#ffffff'] : ['#9be7ff', '#ffd21a', '#ffffff'], speed: 3, up: 4, size: 0.6, life: 0.6 });
    if (slow || G.phase !== 'run') dShout(o === 'lamp' ? 'FLASH!' : 'DING!', V3(X.out, 3.3, ROWZ), { color: '#ffd21a', size: 44 });
    // a little warmth spreads out (never "lost")
    for (let q = 0; q < 3; q++) G.wisps.push({ x: X.out + (Math.random() - 0.5) * 1.4, y: 1.2, z: ROWZ + (Math.random() - 0.5) * 0.6, k: 0, d: Math.random() * 6 });
    kit.after(slow ? 500 : 120, () => { if (my === run_) energyLight(4); });
    kit.after(slow ? 1400 : 420, () => { if (my === run_) energyLight(-1); });
    if (slow) dChip('a little warmth spreads out', V3(X.out + 0.8, 3.0, ROWZ), 2600, 'is-warm');
  }
  // the gate shut, but nothing carried energy to the output (or nothing changed it)
  async function noEnergy(loud) {
    const my = run_;
    const m = G.M;
    energyBuild();
    if (!storeWorks(m.store, G.time, C)) {
      const fp = m.store === 'generator' ? 'generator' : (C.stores[m.store] || {}).works === 'day' ? 'sunNight' : 'noStore';
      energyNo('store', m.store === 'none' ? 'NO STORE' : 'NOTHING IN');
      if (loud || !G.noStoreShown) {
        G.noStoreShown = true;
        if (fp === 'generator') generatorPuff(loud);
        else if (fp === 'sunNight') { G.sunYawn = 1; sunYawn(); hud.caption(caps.yawn, 1600); dChip('yaaawn…', V3(X.store, 2.8, ROWZ), 1800); }
        else dChip('no store', V3(X.store, 1.6, ROWZ), 1400);
      }
      await kit.after(loud ? 700 : 80);
    } else if (!outputTakes(m.output, C)) {
      const b = G.bundle; b.on = true; const st = { k: 0 };
      const off = S.onFrame(() => { b.k = st.k; energyLight(st.k < 0.5 ? 1 : 2); });
      await kit.tween(st, { k: 1 }, loud ? 1100 : 230, 'linear'); off(); b.on = false;
      if (my !== run_) return;
      energyNo('out', 'NOTHING CHANGES IT');
      if (loud || !G.noOutShown) { G.noOutShown = true; dChip('…nothing changes it', V3(X.out, 1.8, ROWZ), 1800); }
      for (let q = 0; q < 2; q++) G.wisps.push({ x: X.out - 0.8, y: 0.8, z: ROWZ - 0.5, k: 0, d: q });
    }
  }
  function generatorPuff(loud) {
    G.genShake = 1.4;
    genPfft();
    hud.caption(caps.generator, 1800);
    kit.after(650, () => { G.puff = { k: 0, x: X.store, z: ROWZ }; signPin.inner.classList.add('is-flip'); signPin.set('<span>NOTHING IN</span>', true); });
    if (loud) kit.after(900, async () => { const sp = stat.obj.position; await kit.tween(sp, { x: X.store + 1.5, z: ROWZ + 1.1 }, RM() ? 10 : 600, 'inOut'); stat.hop(0.4); staticSay('(pat, pat) There, there.', 2400); kit.after(2600, () => { if (alive && G.phase !== 'run') kit.tween(sp, { x: STATIC_HOME[0], z: STATIC_HOME[2] }, RM() ? 10 : 700, 'inOut'); }); });
  }
  function ohmReact(kind, slow) {
    if (kind === 'ring') {
      const wasAsleep = G.ohmState === 'sleep';
      if (wasAsleep) { ohm.setMood('happy'); G.ohmState = 'awake'; }
      G.ohmAwakeT = slow ? 2.5 : 0.5;
      if (!RM()) ohm.hop(slow ? 0.6 : 0.25, 300);
      if (slow || G.phase !== 'run') { if (wasAsleep) wake(); else beep(); }
      if (!RM() && Math.random() < 0.5) stat.hop(0.5, 300);
    } else if (kind === 'miss') {
      ohmSleep();
      if (slow) { snore(); hud.caption(caps.snore, 1800); dChip('zzzzz…', V3(X.bed, 3.6, -2), 2400); }
    } else if (kind === 'jolt') {
      G.ohmState = 'awake'; G.ohmAwakeT = 2.2; ohm.setMood('jolt');
      if (!RM()) ohm.hop(1.0, 360);         // (no screen shake: a false ring is a not-yet, docs §4)
      falseBuzz();
    }
  }

  // ── RUN: ten trials, the quiet minute, the card ──
  async function runMachine() {
    if (G.busy || G.phase === 'run') return null;
    const my = run_;
    const def = G.def;
    G.phase = 'run'; G.busy = true; G.capRing = false; G.noStoreShown = false; G.noOutShown = false;
    hideHelp(); clearFail(); updateSlots(); railFor(); topText();
    const M = { ...G.M, trigger: isRemix ? G.M.trigger : undefined };
    const changed = G.prevM ? changes(G.prevM, M) : -1;
    G.runs++; G.itemRuns++;
    S.hud.set('runs', G.runs); S.hud.flash('runs');
    const res = run(M, G.door, G.time, C);
    G.res = res;
    const vlabel = def && (def.finale || def.type === 'design' || isRemix) ? `V${G.itemRuns}` : `RUN ${G.itemRuns}`;
    stripNew(vlabel, G.itemRuns > 1);
    stripQuietCount(doorOf(G.door, C).bumps.length);
    if (changed >= 0) stripChange(changed === 1 ? `changed: ${changedSlot(G.prevM, M)}` : changed === 0 ? 'no change' : `${changed} changes`, changed >= 2);
    if (changed >= 2) { say(fill(lines.twoChanges, { n: changed }), 'puzzled', 4200); if (def && def.finale) G.finale.oneChange = false; }
    else if (changed === 0 && !isRemix) say('Same machine, same door: the same numbers. Change one thing.', 'puzzled', 3600);
    cardReset();
    if (!S.lean) { G.sayN++; bubble.style.display = 'none'; }
    else if (!(changed >= 2 || (changed === 0 && !isRemix))) S.voice.hide('ohm');   // lean: a "change one thing" line stays readable
    hud.caption(caps.run, 1300); sfx.play('whooshUp', { dur: 0.3, gain: 0.7 });
    S.hud.set('rings', '0/10'); S.hud.set('false', 0);
    ohmSleep();
    let rings = 0;
    for (let i = 0; i < res.trials.length; i++) {
      const t = res.trials[i];
      stripNow(i);
      await doTrial(t, { first: i === 0, showPush: true });
      if (my !== run_) return null;
      stripSet(i, t.ring ? 'ring' : 'miss');
      if (t.ring) { rings++; S.hud.set('rings', `${rings}/10`); S.hud.flash('rings'); }
    }
    await quietMinute(res);
    if (my !== run_) return null;
    stripResult(`${res.rings}/10${res.falseRings ? ` · <i>${res.falseRings} false</i>` : ''}`, true);
    await judge(res, M);
    if (my !== run_) return null;
    G.prevM = { ...M };
    if (G.real == null) G.versions.push({ M, res });
    G.busy = false;
    return res;
  }
  function changedSlot(a, b) { const k = ['store', 'switch', 'output', 'spacer', 'place', 'trigger'].find((s) => (a[s] == null ? null : a[s]) !== (b[s] == null ? null : b[s])); return k ? `${k} ${k === 'spacer' ? b.spacer : labelOf(k, b[k]).toLowerCase()}` : ''; }
  async function quietMinute(res, slowI = -1) {
    const my = run_;
    const bumps = res.bumps;
    const n = Math.max(1, bumps.length);
    const total = (slowI >= 0 ? 3.6 : QUIET_S) * 1000;
    const sp = stat.obj.position;
    if (slowI < 0) hud.caption(caps.tiptoe, 1800);
    realEl.hidden = slowI >= 0; realEl.className = 'ns-real is-quiet';
    if (S.lean) {
      // lean: the goal on the line, a small clock on the greenhouse (the long words were a box over the scene)
      realEl.innerHTML = `<div class="ns-real__ring">${ringSvg(1)}<div class="ns-real__n">60</div></div>`;
      if (slowI < 0) { G.quietNow = true; leanAsk(); }
    } else realEl.innerHTML = `<div class="ns-real__ring">${ringSvg(1)}<div class="ns-real__n">60</div></div><div><div class="ns-real__k">THE QUIET MINUTE (sped up)</div><div class="ns-real__t">NOBODY TOUCHES IT</div><div class="ns-real__s">Static tiptoes past. Any ring now is a false ring.</div></div>`;
    const nEl = realEl.querySelector('.ns-real__n'), arc = realEl.querySelector('.ns-arc');
    const clock = { k: 0 };
    const off = S.onFrame(() => { nEl.textContent = String(Math.max(0, Math.ceil(60 * (1 - clock.k)))); if (arc) arc.style.strokeDashoffset = String(clock.k * 207); });
    kit.tween(clock, { k: 1 }, total, 'linear');
    const x0 = X.store - 2.2, x1 = X.out + 1.8;
    if (slowI < 0) { sp.x = x0 - 3; sp.z = 3.0; }
    const z = 3.0;
    // the quiet minute is quiet: only crickets, and Static's tiptoes
    const stopCrickets = slowI < 0 ? kit.every(520, () => { if (alive && my === run_ && Math.random() < 0.7) crickets(); }) : () => {};
    const off0 = off;
    const offAll = () => { stopCrickets(); off0(); if (G.quietNow) { G.quietNow = false; leanAsk(); } };
    stat.setMood('happy');
    const list = slowI >= 0 ? [bumps[slowI]] : bumps;
    const steps = slowI >= 0 ? 1 : n;
    for (let s = 0; s < steps; s++) {
      const bmp = list[s];
      const tx = slowI >= 0 ? X.sw - 2.3 : x0 + ((s + 0.5) / n) * (x1 - x0);
      await kit.tween(sp, { x: tx, z }, (total / steps) * 0.55, 'inOut');
      if (my !== run_) { offAll(); return; }
      stat.hop(0.35, 220);
      sfx.play('step', { surface: 'grass', gain: 0.6 });   // tip
      if (bmp) {
        dChip(`bump ${bmp.bump}`, V3(tx, 2.4, z), slowI >= 0 ? 2800 : 900, 'is-bump');
        needSay(bmp.bump, bmp.need, 'BUMP', slowI >= 0);
        G.swShake = 0.5;
        await kit.tween(G, { sq: bmp.closes ? 1 : Math.min(0.7, (bmp.bump / Math.max(1, bmp.need)) * 0.7) }, slowI >= 0 ? 600 : 80, 'out');
        if (bmp.ring) {
          S.burst(V3(X.sw, 0.6, ROWZ + 0.4), { count: 10, colors: ['#ffffff', '#35dc8a'], speed: 3, up: 3, size: 0.5, life: 0.5 });
          await energyRide(slowI >= 0);
          if (my !== run_) { offAll(); return; }
          if (slowI < 0) stripQuiet(s, 'false');
          S.shout('FALSE RING!', V3(X.sw, 3.6, ROWZ), { color: '#ff5068', size: 42 });
          hud.caption(caps.falseRing, 1600);
          ohmReact('jolt');
          S.hud.set('false', bumps.slice(0, s + 1).filter((b) => b.ring).length); S.hud.flash('false');
          if (slowI >= 0) { staticSay('Who, me? I was just tiptoeing!', 2800); stat.setMood('surprised'); }
        } else if (slowI < 0) stripQuiet(s, 'calm');
        await kit.tween(G, { sq: 0 }, slowI >= 0 ? 500 : 80, 'out');
        if (slowI < 0) needSay();
      } else if (slowI < 0) stripQuiet(s, 'calm');
      await kit.after((total / steps) * 0.25);
      if (my !== run_) { offAll(); return; }
    }
    if (slowI < 0) await kit.after(Math.max(0, total * 0.1));
    offAll(); realEl.hidden = true;
    stat.setMood('happy');
    kit.tween(sp, { x: STATIC_HOME[0], z: STATIC_HOME[2] }, RM() ? 10 : 700, 'inOut');
  }
  function ringSvg(frac) {
    return `<svg viewBox="0 0 74 74" width="74" height="74" aria-hidden="true"><circle cx="37" cy="37" r="33" fill="#fff" stroke="${INK}" stroke-width="5"/><circle class="ns-arc" cx="37" cy="37" r="33" fill="none" stroke="#00b85c" stroke-width="8" stroke-dasharray="207" stroke-dashoffset="${(1 - frac) * 207}" transform="rotate(-90 37 37)"/></svg>`;
  }
  async function judge(res, M) {
    const my = run_;
    const goal = (G.def && G.def.goal) || {};
    const checks = [['rings', res.rings >= num(goal.rings, 9)], ['quiet', res.falseRings <= num(goal.falseRings, 0)]];
    if (goal.output === 'both' || isRemix) checks.push(['both', M.output === 'both']);
    let k = 0, missed = false;
    for (const [id, ok] of checks) {
      await kit.after(220);
      if (my !== run_) return;
      cardTick(id, ok);
      if (ok) { sfx.play('count', { i: 2 + k++ * 2 }); hud.caption(caps.card, 600); } else if (!missed) { missed = true; sfx.miss(); }
    }
    await kit.after(160);
    for (const c of lim) cardTick(c.id, true);
  }

  // ── after a run: model, failure point, replay, next ──
  function clearFail() { if (G.fail) { for (const p of G.fail.pins) p.remove(); G.fail = null; updateSlots(); } }
  function showFail(fp) {
    clearFail();
    const at = fp === 'noOutput' ? V3(X.out, 1.0, ROWZ) : ['noStore', 'generator', 'sunNight'].includes(fp) ? V3(X.store, 1.0, ROWZ) : fp === 'needBoth' ? V3(X.out, 1.0, ROWZ) : V3(X.sw, 0.5, ROWZ);
    const ring = document.createElement('div'); ring.className = 'ns-fail'; ring.style.setProperty('--d', `${Math.round(110 * Z.k)}px`);
    const p1 = S.pin(ring, at, { anchor: 'center' });
    // lean: the ring marks it; the instruction line already says "failure point"
    const p2 = S.pin(S.lean ? '' : 'FAILURE POINT', at, { cls: 's25-pill ns-faillab', anchor: 'bottom', offset: [0, -58] }); if (S.lean) p2.show(false);
    const slot = ['tooStiff', 'tooLoose'].includes(fp) ? 'spacer' : fp === 'noOutput' || fp === 'needBoth' ? 'output' : ['noStore', 'generator', 'sunNight'].includes(fp) ? 'store' : null;
    G.fail = { fp, pins: [p1, p2], slot, ring };
    updateSlots();
  }
  async function replay(res, fp) {
    const my = run_;
    G.phase = 'replay'; railFor(); topText();
    const swAt = V3(X.sw, 0.7, ROWZ);
    if (fp === 'tooStiff') {
      await zoomTo(swAt);
      if (my !== run_) return;
      stripWorst(res.worst.i);
      dChip(`trial ${res.worst.i + 1}: the softest push`, V3(X.sw, 2.6, ROWZ), 2600);
      await doTrial(res.trials[res.worst.i], { slow: true });
    } else if (fp === 'tooLoose') {
      await zoomTo(swAt);
      if (my !== run_) return;
      await quietMinute(res, res.worst.i);
    } else if (['generator', 'sunNight', 'noStore'].includes(fp)) {
      await zoomTo(V3(X.store + 1.6, 0.9, ROWZ + 0.6), 1.6);
      if (my !== run_) return;
      if (fp === 'generator') { signPin.inner.classList.remove('is-flip'); signPin.set('<span>FREE ENERGY!</span>', true); await kit.after(400); generatorPuff(true); await kit.after(2400); }
      else if (fp === 'sunNight') { G.sunYawn = 1; hud.caption(caps.yawn, 1800); dChip('yaaawn… no light to change', V3(X.store, 2.9, ROWZ), 2600); sunYawn(); await kit.after(2200); }
      else { dChip('an empty socket: no store', V3(X.store, 1.6, ROWZ), 2600); await kit.after(1800); }
    } else if (fp === 'noOutput') {
      await zoomTo(V3(X.out - 1, 1.0, ROWZ), 1.8);
      if (my !== run_) return;
      await noEnergy(true); await kit.after(1000);
    } else if (fp === 'needBoth') {
      dChip('rings, but no light', V3(X.out, 2.6, ROWZ), 2600); await kit.after(1200);
    }
    if (my !== run_) return;
    showFail(fp);
    await kit.after(500);
    await zoomOut();
    needSay();
    if (G.fail) G.fail.ring.style.setProperty('--d', '110px');
  }
  async function afterRun(res) {
    const my = run_;
    const def = G.def;
    if (!res || my !== run_) return;
    const goal = def.goal || { rings: 9, falseRings: 0 };
    const ok = meets(res, goal);
    const fp = failurePoint(G.M, res, C, goal);
    const head = ok ? fill(lines.meets, res) : fill(lines.notYet, res);
    if (def.type === 'toy') {
      G.phase = 'toy';
      if (S.lean) sayChain(ok ? [head] : [head, lines[fp]], ok ? 'proud' : 'puzzled');
      else say(ok ? head : `${head} ${lines[fp] || ''}`, ok ? 'proud' : 'puzzled', 4500);
      updateSlots(); railFor(); topText(); return;
    }
    if (def.type === 'machine') {
      if (def.guided) {
        celebrate(false);
        say(def.after || head, 'proud');
        await kit.after(3200); if (my !== run_) return;
        return nextItem();
      }
      say(head, 'puzzled');
      leanAsk(`${res.rings} of 10${res.falseRings ? `, ${res.falseRings} by itself` : ''}. What went wrong?`);
      if (fp) await replay(res, fp);
      if (my !== run_) return;
      G.phase = 'choose';
      return askCard({ ...def, kind: 'ask' });
    }
    if (def.type === 'store') {
      const r = G.predRight;
      const line = res.rings ? `${fill(lines.meets, res)}` : (lines[fp] || '');
      if (S.lean) {
        // lean: one short balloon at a time; what happened goes on the line
        leanAsk(res.rings ? `It rang ${res.rings} of 10!` : 'No ring at all. Why not?');
        sayChain([line, r ? lines.predictRight : lines.predictSurprise], res.rings ? 'proud' : 'puzzled');
        if (fp && res.rings === 0) await replay(res, fp);
        if (my !== run_) return;
        leanAsk(res.rings ? 'It rings: this is a store!' : fp === 'sunNight' ? 'No light at night, so no ring.' : fp === 'generator' ? 'Nothing goes in, so nothing comes out.' : 'No store, no ring.');
        await kit.after(1200); if (my !== run_) return;
        await sayChain([def.after, ...(res.rings ? modelParts() : [])], 'happy');
        if (my !== run_) return;
        await kit.after(600); if (my !== run_) return;
        return nextItem();
      }
      say(`${line} ${r ? lines.predictRight : lines.predictSurprise}`.trim(), res.rings ? 'proud' : 'puzzled');
      if (fp && res.rings === 0) await replay(res, fp);
      if (my !== run_) return;
      await kit.after(1200); if (my !== run_) return;
      say(`${def.after || ''} ${res.rings ? MODEL_LINE : ''}`.trim(), 'happy');
      await kit.after(3800); if (my !== run_) return;
      return nextItem();
    }
    if (def.type === 'fix' || def.type === 'design' || isRemix) {
      if (def.finale) { G.finale.runs = G.itemRuns; }
      if (ok) {
        if (def.finale) { G.finale.met = true; G.finale.runsToMeet = G.itemRuns; }
        if (isRemix) return remixMet(res);
        celebrate(true);
        if (S.lean) {
          leanAsk('It meets the card!');
          if (def.finale) { sayChain([head], 'proud'); await kit.after(2200); if (my !== run_) return; return dawn(); }
          await sayChain([head, def.after], 'proud');
          if (my !== run_) return;
          await kit.after(500); if (my !== run_) return;
          return nextItem();
        }
        say(`${head} ${def.after || ''}`.trim(), 'proud');
        if (def.finale) { await kit.after(1600); if (my !== run_) return; return dawn(); }
        await kit.after(3800); if (my !== run_) return;
        return nextItem();
      }
      say(lines[fp] || head, 'puzzled');
      leanAsk(`${res.rings} of 10${res.falseRings ? `, ${res.falseRings} by itself` : ''}. What went wrong?`);
      if (fp) await replay(res, fp);
      if (my !== run_) return;
      if (S.lean) {
        // lean: the line says "Change one thing. Run it again."; Ohm's balloons say why (≤ 12 words each)
        if (['generator', 'sunNight', 'noStore', 'noOutput'].includes(fp)) sayChain([lines[fp], ...modelParts()], 'happy');
        else if (fp === 'needBoth') say('It rings! My card also says: light up.', 'happy');
        else if (lines[fp]) say(lines[fp], 'happy');
      } else if (['generator', 'sunNight', 'noStore', 'noOutput'].includes(fp)) say(`${lines[fp]} ${MODEL_LINE}`, 'happy');
      else if (fp === 'needBoth') say('It rings! Ohm\'s card also says: light up. Change one thing.', 'happy');
      else say(`${lines[fp] || ''} Change one thing, then RUN again.`.trim(), 'happy');
      G.phase = 'build'; updateSlots(); railFor(); topText();
      flushQueue();
      if (G.itemRuns >= 3 && G.rung < 1 && !isRemix) { G.rung = 1; G.rungAt = kit.time; staticPoint(); }
      return;
    }
    G.phase = 'build'; updateSlots(); railFor(); topText();
  }
  function flushQueue() { const q = G.queue.splice(0); for (const [dx, dy] of q) onDir(dx, dy); }
  function celebrate(big) {
    S.burst(V3(X.out, 2.4, ROWZ), { count: big ? 34 : 20 });
    dShout(big ? 'IT MEETS THE CARD!' : '9 OF 10!', V3(X.sw + 2, 3.8, ROWZ), { color: '#8be12a', size: big ? 46 : 44 });
    sfx.play('great'); shake(3); hitStop(60);
    ohmWake('proud', 3); if (!RM()) { ohm.hop(0.8); stat.hop(0.9); }
  }
  async function nextItem() {
    const lv = levels[G.level - 1];
    G.ii++;
    const next = lv.items[G.ii];
    if (next && !(next.spicy && !G.spicyRun)) return startItem();
    return levelEnd();
  }
  async function levelEnd() {
    const my = run_;
    const lv = levels[G.level - 1];
    ctx.progress(G.level / levels.length, `level ${G.level} done`);
    if (G.level >= levels.length) return finish();
    const stars = 1 + (G.lv.wrong === 0 ? 1 : 0) + (G.lv.hints === 0 ? 1 : 0);
    clearItem(); G.def = null; G.phase = 'cards'; updateSlots(); topText(); railFor();
    leanCard('levelDone', 'NEXT LEVEL');
    await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.level} DONE`, title: lv.name, stars: [stars, 3], lines: [lv.newIdea || '', { text: 'A failed run is data: change one thing and test again.', small: true }], keys: [{ key: 'space', label: 'NEXT LEVEL', primary: true }] });
    if (my !== run_) return;
    G.level++; G.ii = 0;
    levelStart(my);
  }

  // ── the finale: dawn ──
  async function dawn() {
    const my = run_;
    G.phase = 'cards'; topText(); railFor(); updateSlots();
    hud.caption(caps.dawn, 2200);
    winDawn.visible = true;
    kit.tween(winDawn.material, { opacity: 1 }, RM() ? 10 : 1800, 'inOut');
    G.dawnK = 0; kit.tween(G, { dawnK: 1 }, RM() ? 10 : 1800, 'inOut');
    sfx.play('portalEnter', { gain: 0.6 });                 // dawn rises
    await kit.after(900); if (my !== run_) return;
    // the morning: the door opens, it rings and lights, and Ohm sits up on time
    G.M.output = 'both'; showProps();
    await doTrial({ push: doorOf(G.door, C).pushes[0], need: need(G.M, C), closes: true, ring: true }, { first: true });
    if (my !== run_) return;
    ohmWake('proud', 30); G.nightcapOff = true; ohm.setMood('proud');
    dShout('OHM WOKE UP ON TIME!', V3(X.bed - 3, 4.6, -1), { color: '#ffd21a', size: 44 });
    S.burst(V3(X.bed, 4, -1.5), { count: 30 }); shake(4); hitStop(80); sfx.play('great');
    stat.setMood('sleep'); G.staticAsleep = true;
    kit.tween(stat.obj.position, { x: X.knob + 2.4, z: 2.4 }, RM() ? 10 : 800, 'inOut');
    leanAsk('Dawn! Ohm woke up on time!');
    say('Dawn! It rang and lit up, and I am awake on time. Nine in ten is not luck. It is a design.', 'proud');
    await kit.after(4200); if (my !== run_) return;
    nextItem();
  }
  async function finish(fromSpicy) {
    const my = run_;
    const stars = starsFor({ ...G.finale, chainFirst: G.chainFirst });
    G.phase = 'done';
    clearItem(); G.def = null; updateSlots(); topText(); railFor();
    ctx.progress(1, 'Ohm woke up on time');
    if (!G.completed) {
      G.completed = true;
      ctx.complete({ stars, data: { runs: G.runs, oneChange: G.finale.oneChange, realLogs: G.realLogs } });
    }
    ohmWake('proud', 30);
    const spicy = levels[levels.length - 1].items.find((p) => p.spicy);
    const next = stars < 3 ? (stars < 2 ? 'Next star: meet the card in two runs, one change at a time.' : 'Third star: pick the true energy chain before any hint.') : 'Every star! Criteria, ten trials, one change, and the energy chain.';
    leanCard('finish', spicy && !fromSpicy ? 'CAT FLAP' : null);
    const k = await S.card({ kind: 'finish', kicker: S.lean ? null : 'THE WAKE-UP MACHINE', title: 'Ohm woke up on time!', stars: [stars, 3],
      lines: [S.lean ? firstSentence((levels[levels.length - 1].items.find((p) => p.finale) || {}).after || 'Version 2 meets the card.') : (levels[levels.length - 1].items.find((p) => p.finale) || {}).after || 'Version 2 meets the card.', { text: next, small: true }],   // lean: two short things (docs/design/12)
      keys: (spicy && !fromSpicy ? [{ key: 'space', label: 'SPICY: THE CAT FLAP', primary: true }] : []).concat([{ key: S.lean && (!spicy || fromSpicy) ? 'space' : 'down', label: 'PLAY AGAIN', primary: !spicy || !!fromSpicy }]) });   // lean: the main button wears SPACE (docs/design/12)
    if (my !== run_ || !alive) return;
    if (k === 'space' && spicy && !fromSpicy) { G.level = levels.length; G.ii = levels[levels.length - 1].items.indexOf(spicy); G.spicyRun = true; return startItem(); }
    restart();
  }
  function restart() {
    G.level = 1; G.ii = 0; G.runs = 0; G.spicyRun = false; G.chainFirst = false; G.realLogs = [];
    G.finale = { met: false, runs: 0, oneChange: true, runsToMeet: 99 };
    S.hud.set('runs', 0); S.hud.set('rings', '0/10'); S.hud.set('false', 0);
    winDawn.material.opacity = 0; winDawn.visible = false; G.dawnK = 0; G.nightcapOff = false; G.staticAsleep = false;
    stat.setMood('happy'); ohmSleep();
    start();
  }

  // ── choice cards: sort, logs, predict, fair test, chain, and "what is the failure point?" ──
  let choiceEl = null;
  function miniLog(text) {
    const l = readLog(text);
    if (!/rang/i.test(text)) return '';
    let h = '<span class="ns-mini" aria-hidden="true">';
    for (let i = 0; i < 10; i++) h += `<i class="${i < l.rings ? '' : 'm'}"></i>`;
    for (let i = 0; i < Math.min(5, l.falseRings); i++) h += '<b></b>';
    return `${h}</span>`;
  }
  function askCard(o) {
    hideChoices();
    const def = G.def;
    const kind = o.kind || def.type;
    const ask = o.ask || (kind === 'sort' ? `Sort it: "${def.line}"` : def.ask) || 'Choose one.';
    const choices = o.choices || def.choices || [];
    choiceEl = document.createElement('div'); choiceEl.className = 'ns-choices';
    choiceEl.style.gridTemplateColumns = `repeat(${Math.min(3, choices.length)}, ${S.lean && choices.length <= 2 ? 'minmax(0, 360px)' : `minmax(0, ${S.lean ? 320 : 300}px)`})`;
    const a = document.createElement('div'); a.className = 's25-pill ns-ask';
    a.textContent = (def.story && kind !== 'ask' ? `${def.story} ` : '') + ask;
    // lean: only the tiles stay (the question is the instruction line, the story is Ohm's); a sort keeps its line on a
    // note above the two tiles, because the line is what you sort
    if (S.lean && kind === 'sort') { a.classList.add('is-note'); a.textContent = `“${def.line}”`; choiceEl.appendChild(a); }
    else if (!S.lean) choiceEl.appendChild(a);
    choices.forEach((c, i) => {
      const d = document.createElement('div'); d.className = 'ns-choice'; d.dataset.i = i;
      d.innerHTML = `${kind === 'logs' ? miniLog(c) : ''}<span>${esc(c)}</span>`;
      choiceEl.appendChild(d);
    });
    choiceHost.appendChild(choiceEl);
    G.ch = { n: choices.length, answer: o.answer != null ? o.answer : def.answer, kind, sel: 0, x: new Set(), locked: false, choices, ask };
    if (S.lean) {
      // lean: the story part of the question in Ohm's balloon (a sort's question is already on the line and the note)
      const story = kind === 'predict' && def.type !== 'store' ? '' : kind === 'sort' ? '' : (def.story && kind !== 'ask' ? def.story : storyOf(ask));
      if (story) say(story, kind === 'ask' ? 'puzzled' : 'happy');
      else if (kind === 'chain') say('Where does the ring\'s energy really start?', 'puzzled');
      else if (kind === 'logs') say('Check every rule on the card, one at a time.', 'puzzled');
    } else if (kind !== 'ask' && kind !== 'predict' && def.story) say(def.story, 'happy');
    else if (kind === 'sort') say('Is it something the machine must DO, or a LIMIT?', 'happy');
    else if (kind === 'chain') say('Where does the ring\'s energy really start?', 'puzzled');
    else if (kind === 'logs') say('Check every rule on the card, one at a time.', 'puzzled');
    if (!S.lean && kit.settings.readAloud) sfx.say(ask);   // lean: the instruction line reads the question
    G.phase = 'choose';
    updateChoices(); updateSlots(); railFor(); topText();
  }
  function hideChoices() { if (choiceEl) { choiceEl.remove(); choiceEl = null; } G.ch = null; }
  function updateChoices() {
    if (!choiceEl || !G.ch) return;
    for (const d of choiceEl.querySelectorAll('.ns-choice')) { const i = Number(d.dataset.i); d.classList.toggle('is-sel', i === G.ch.sel); d.classList.toggle('is-x', G.ch.x.has(i)); }
  }
  function choiceMove(d) {
    const c = G.ch; if (!c || c.locked) return;
    let s = c.sel;
    for (let k = 0; k < c.n; k++) { s = (s + d + c.n) % c.n; if (!c.x.has(s)) break; }
    c.sel = s; sfx.play('menuMove', { i: s * 2 + 1 }); updateChoices();
  }
  async function choosePick() {
    const c = G.ch; if (!c || c.locked) return;
    const my = run_;
    const def = G.def;
    c.locked = true; sfx.play('latchOn');
    const right = c.sel === c.answer;
    const tile = choiceEl && choiceEl.querySelector(`.ns-choice[data-i="${c.sel}"]`);
    if (c.kind === 'predict') {
      // predictions are never wrong: the test decides
      G.predRight = right;
      hideChoices();
      say(`You said: “${c.choices[c.sel]}” ${def.type === 'store' ? (S.lean ? 'Let\'s test it!' : 'Now RUN it and see.') : ''}`.trim(), 'surprised');
      if (def.type === 'store') { await kit.after(900); if (my !== run_) return; G.phase = 'build'; updateSlots(); railFor(); topText(); return; }
      await kit.after(1400); if (my !== run_) return;
      if (S.lean) {
        leanAsk('Test it ten times to be sure.');
        await sayChain([right ? lines.predictRight : lines.predictSurprise, def.after], 'happy');
        if (my !== run_) return;
        await kit.after(400); if (my !== run_) return;
        return nextItem();
      }
      say(`${right ? lines.predictRight : lines.predictSurprise} ${def.after || ''}`.trim(), 'happy');
      await kit.after(3400); if (my !== run_) return;
      return nextItem();
    }
    if (!right) {
      G.lv.wrong++; G.itemWrong++;
      if (def.type === 'chain') G.chainMissed = true;
      if (tile) { tile.classList.remove('is-droop'); void tile.offsetWidth; tile.classList.add('is-droop'); }
      sfx.miss();
      say(wrongLine(def, c), 'puzzled', 4500);
      c.x.add(c.sel);
      await kit.after(900); if (my !== run_) return;
      c.locked = false; choiceMove(1);
      if (G.itemWrong >= 2 && G.rung < 1) { G.rung = 1; G.rungAt = kit.time; staticPoint(); }
      return;
    }
    // right
    if (def.type === 'chain' && !G.chainMissed && !G.itemHinted) G.chainFirst = true;
    if (tile) { tile.classList.add('is-sel'); }
    sfx.play('good', { streak: 2 }); shake(2);
    S.burst(V3(X.sw, 3, ROWZ + 1), { count: 18 });
    if (def.type === 'sort') {
      const side = c.answer;
      const id = (side === 0 ? crit : lim).map((e) => e.id).find((idd) => cardSide(def.line, { criteria: side === 0 ? crit.filter((e) => e.id === idd) : [], constraints: side === 1 ? lim.filter((e) => e.id === idd) : [] }) === side);
      if (id) { G.revealed.add(id); cardReveal(); const r = rowEl(id); if (r) { r.classList.remove('is-pop'); void r.offsetWidth; r.classList.add('is-pop'); cardTick(id, true); } }
      dShout(side === 0 ? 'MUST DO!' : 'A LIMIT!', V3(X.store, 4.2, ROWZ), { color: side === 0 ? '#8be12a' : '#ffd21a', size: 42 });
    }
    hideChoices();
    if (def.type === 'chain') { G.phase = 'cards'; updateSlots(); energyBuild(); energyLight(4); }
    if (S.lean) {
      // lean: the answer stays on the line, Ohm says why (in balloons of ≤ 12 words), then the next one comes by itself
      leanAsk(def.type === 'sort' ? (c.answer === 0 ? 'Yes: a must-do rule!' : 'Yes: a limit!') : `Yes! ${String(c.choices[c.sel]).replace(/[.!]$/, '')}.`);
      if (def.type === 'chain') railFor();
      await sayChain([def.after || 'Yes!'], 'proud');
      if (my !== run_) return;
      await kit.after(500); if (my !== run_) return;
    } else {
      say(def.after || 'Yes!', 'proud');
      await kit.after(c.kind === 'ask' ? 3400 : 3000); if (my !== run_) return;
    }
    if (def.type === 'chain' || def.type === 'logs') { energyLight(-1); }
    nextItem();
  }
  function wrongLine(def, c) {
    if (def.type === 'sort') return c.sel === 0 ? 'Hm. Does it say what the machine must DO? Or is it a limit on building it?' : 'Hm. Is it a limit on materials or time? Or a success rule?';
    if (def.type === 'logs') { const l = readLog(c.choices[c.sel]); return l.falseRings ? 'Hm. Check the second rule: it rang by itself.' : l.rings < 9 ? `Hm. ${l.rings} of 10 is not 9. Check the first rule.` : 'Hm. Let us check every rule on the card.'; }
    if (def.type === 'chain') return /push/i.test(c.choices[c.sel]) ? 'Hm. Did pushing harder make the ring louder? The push only closes the gate.' : 'Hm. A switch is a gate. It opens and closes. Where is the store?';
    if (def.type === 'fairTest') return 'Hm. Two things changed at once. Can you tell which one did it?';
    if (c.kind === 'ask') return 'Hm. Let us test it. Watch the replay again.';
    return 'Hm. Let us test it.';
  }
  // Static's machine rang once: one opening, Static dances, then the prediction
  async function staticOnce(def) {
    const my = run_;
    G.M = { store: 'laptop', switch: 'sponge', output: 'chime', spacer: 5 }; G.door = 'bench'; G.time = 'night'; G.locked = new Set(SLOTS); G.slots = SLOTS.slice(); setDoorLook();
    showProps(); energyBuild(); G.phase = 'run'; updateSlots(); railFor(); topText();
    say(def.story || 'Static\'s machine rang on the first try.', 'happy');
    await kit.after(900); if (my !== run_) return;
    const t = run(G.M, 'bench', 'night', C).trials[0];
    await doTrial(t, { first: true, showPush: true });
    if (my !== run_) return;
    dShout('IT WORKS!!', V3(STATIC_HOME[0] - 2, 3.6, STATIC_HOME[2]), { color: '#39c8ff', size: 46 });
    staticSay('IT RANG! IT WORKS! (dance, dance)', 3200);
    for (let q = 0; q < 3; q++) { stat.hop(0.7, 300); await kit.after(340); if (my !== run_) return; }
    G.phase = 'choose';
    askCard({ ...def.predict, ask: def.ask, choices: def.choices, answer: def.answer, kind: 'predict' });
  }

  // ── the real bench (config.realBench): ten real trials and a real quiet minute ──
  async function realStart(def) {
    const my = run_;
    G.phase = 'cards';
    if (!G.M || !storeWorks(G.M.store, 'night', C) || !outputTakes(G.M.output, C)) G.M = { store: 'laptop', switch: 'sponge', output: def.version === 2 ? 'both' : 'chime', spacer: 4 };
    G.locked = new Set(SLOTS); showProps(); energyBuild(); updateSlots(); railFor(); topText();
    leanCard('realIntro', 'START');
    await S.card({ kind: 'realIntro', kicker: S.lean ? (def.version === 2 ? 'VERSION 2' : null) : (def.version === 2 ? 'REAL BENCH · VERSION 2' : 'THE REAL BENCH'), title: 'Test your real switch', lines: [def.say || 'Your BUILDER opens the box door each time the game says NOW.', { text: 'With no kit, the PLAYER presses SPACE instead.', small: true }, S.lean ? null : { text: 'Ten trials, then one quiet minute. Hands off!', small: true }], keys: [{ key: 'space', label: 'START', primary: true }] });
    if (my !== run_) return;
    const R = G.real = { ev: { downs: [], ups: [], windows: [], quiet: null }, t0: kit.time, n: 0, open: false, quiet: false, endQuiet: false, pressedIn: false, stuckSaid: false, downAt: keys.isDown('space') ? 0 : null, lastFx: -9 };
    G.phase = 'real';
    stripNew(def.version === 2 ? 'REAL V2' : 'REAL', false); stripQuietCount(0);
    say('Ready? Close the box door. Wait for NOW.', 'happy', 3000);
    const winMs = num(RB.windowSeconds, 5) * 1000;
    const trials = num(def.trials, num(RB.trials, 10));
    for (let n = 1; n <= trials; n++) {
      R.n = n;
      realBanner('get', n, trials);
      await kit.after(1300);
      if (my !== run_) return;
      // a switch held down for 3 s before a window: stuck closed
      while (keys.isDown('space') && R.downAt != null && rt() - R.downAt >= 3000) {
        if (!R.stuckSaid) { R.stuckSaid = true; R.stuck = true; realBanner('stuck', n, trials); say(lines.stuck, 'worried', 4000); }
        await kit.after(250); if (my !== run_) return;
      }
      R.open = true; R.pressedIn = false;
      const a = rt();
      realBanner('go', n, trials);
      railFor();
      sfx.play('menuSelect');                               // NOW!
      const t0 = kit.time;
      await waitFor(() => R.pressedIn || (kit.time - t0) * 1000 >= winMs * TS(), winMs * TS() + 60000);
      if (my !== run_) return;
      if (R.pressedIn) await kit.after(900);
      if (my !== run_) return;
      R.open = false;
      R.ev.windows.push([a, rt()]);
      const r = realBench(R.ev, C);
      stripSet(n - 1, r.trials[n - 1]);
      if (r.trials[n - 1] === 'miss') { say(fill(lines.realMiss, { n }), 'worried', 2200); ohmReact('miss', false); }
      S.hud.set('rings', `${r.rings}/${n}`);
      railFor();
    }
    // the real quiet minute (CLICK ends it early: a teacher skip)
    R.quiet = true; R.endQuiet = false;
    const qMs = num(RB.quietSeconds, 60) * 1000 * TS();
    const qa = rt();
    say('The quiet minute. Hands off the door. Does it ring by itself?', 'happy', 4000);
    realEl.hidden = false; realEl.className = 'ns-real is-quiet';
    if (S.lean) { G.realLine = 'Hands off! Does it ring by itself?'; leanAsk(); S.progress(null); realEl.innerHTML = `<div class="ns-real__ring">${ringSvg(1)}<div class="ns-real__n">60</div></div>`; }
    else realEl.innerHTML = `<div class="ns-real__ring">${ringSvg(1)}<div class="ns-real__n">60</div></div><div><div class="ns-real__k">THE REAL QUIET MINUTE</div><div class="ns-real__t">HANDS OFF!</div><div class="ns-real__s">${K('CLICK')} ends it early (teacher).</div></div>`;
    railFor();
    const nEl = realEl.querySelector('.ns-real__n'), arc = realEl.querySelector('.ns-arc');
    const q0 = kit.time;
    const off = S.onFrame(() => { const k = clamp(((kit.time - q0) * 1000) / qMs, 0, 1); nEl.textContent = String(Math.ceil(num(RB.quietSeconds, 60) * (1 - k))); if (arc) arc.style.strokeDashoffset = String(k * 207); });
    await waitFor(() => R.endQuiet || (kit.time - q0) * 1000 >= qMs, qMs + 120000);
    off();
    if (my !== run_) return;
    R.ev.quiet = [qa, rt()];
    R.quiet = false;
    realEl.hidden = true;
    const r = realBench(R.ev, C);
    const log = { version: def.version || 1, rings: r.rings, misses: r.misses, falseRings: r.falseRings, stuck: r.stuck, quietCut: R.endQuiet };
    G.realLogs.push(log);
    stripResult(`${r.rings}/${trials}${r.falseRings ? ` · <i>${r.falseRings} false</i>` : ''}`, true);
    cardReset(); cardTick('rings', r.rings >= 9); cardTick('quiet', r.falseRings === 0);
    G.phase = 'cards'; railFor(); topText();
    leanCard('realDone', 'LOGGED IT');
    await S.card({ kind: 'realDone', kicker: S.lean ? null : 'YOUR TEST LOG', title: `${r.rings} rings of ${trials}`, lines: [`Misses: ${r.misses}. False rings: ${r.falseRings}.${R.endQuiet ? ' (quiet minute ended early)' : ''}`, def.after || 'Write the rings, misses and false rings on your test log.', { text: 'The real bench is the final test: real doors push a little differently every time.', small: true }], keys: [{ key: 'space', label: 'LOGGED IT', primary: true }] });
    if (my !== run_) return;
    G.real = null;
    nextItem();
  }
  const rt = () => (G.real ? (kit.time - G.real.t0) * 1000 : 0);
  function realBanner(kind, n, of) {
    realEl.hidden = false;
    realEl.className = `ns-real${kind === 'go' ? ' is-go' : kind === 'stuck' ? ' is-stuck' : ''}`;
    const t = kind === 'go' ? 'OPEN THE DOOR NOW!' : kind === 'stuck' ? 'STUCK CLOSED' : 'CLOSE THE DOOR…';
    const s = kind === 'go' ? 'Your switch is SPACE.' : kind === 'stuck' ? 'Open the jaws, then try again.' : 'Get ready.';
    if (S.lean) {
      // lean: what to do goes on the instruction line; the sign on the greenhouse keeps the clock and one word
      G.realLine = kind === 'go' ? 'Open your box door now!' : kind === 'stuck' ? 'Your switch is stuck closed. Open it.' : 'Close your box door. Get ready…';
      leanAsk(); S.progress(`Trial ${n} of ${of}`);
      // the clock only while the door is open (its ring runs down); the trial number is the one readout
      realEl.innerHTML = `<div class="ns-real__ring">${ringSvg(1)}</div>`;
      realEl.hidden = kind !== 'go';
      if (kind === 'go') S.voice.hide('ohm');              // "wait for NOW" is over: the line says it
    } else realEl.innerHTML = `<div class="ns-real__ring">${ringSvg(kind === 'go' ? 1 : 0)}<div class="ns-real__n">${n}</div></div><div><div class="ns-real__k">REAL TRIAL ${n} OF ${of}</div><div class="ns-real__t">${t}</div><div class="ns-real__s">${s}</div></div>`;
    if (kind === 'go') {
      const arc = realEl.querySelector('.ns-arc'); const t0 = kit.time; const winMs = num(RB.windowSeconds, 5) * 1000 * TS();
      const off = S.onFrame(() => { const k = clamp(((kit.time - t0) * 1000) / winMs, 0, 1); if (arc) arc.style.strokeDashoffset = String(k * 207); if (!G.real || !G.real.open || k >= 1) off(); });
    }
  }
  function realDown() {
    const R = G.real; if (!R) return;
    const t = rt();
    R.downAt = t;
    const lastRaw = R.ev.downs.length ? R.ev.downs[R.ev.downs.length - 1] : -1e9;
    R.ev.downs.push(t);
    if (t - lastRaw < num(RB.debounceMs, 300)) return;   // a bouncing switch counts once
    if (R.open && !R.pressedIn) {
      R.pressedIn = true;
      say(fill(lines.realRing, { n: R.n }), 'happy', 1800);
      realMirror(true);
    } else if (R.open) { /* a second press in the same window: still one ring */ }
    else {
      const r = realBench(R.ev, C);
      say(lines.realFalse, 'surprised', 2600);
      S.hud.set('false', r.falseRings); S.hud.flash('false');
      if (R.quiet) { const ds = curRow && curRow.querySelector('.ns-qk'); if (ds) { ds.hidden = false; const st = document.createElement('span'); st.className = 'ns-qd is-false'; st.innerHTML = ICON.star; st.setAttribute('aria-label', 'false ring'); ds.after(st); } }
      S.shout('FALSE RING!', V3(X.sw, 3.6, ROWZ), { color: '#ff5068', size: 40 });
      realMirror(false);
    }
  }
  function realUp() { const R = G.real; if (!R) return; R.ev.ups.push(rt()); R.downAt = null; }
  async function realMirror(inWin) {
    // the machine on screen mirrors each real ring: the chime rings through the computer's speaker (the real output)
    if (G.busy) { ding(); G.ringK = [0, -0.25, -0.5]; return; }
    G.busy = true; const my = run_;
    await doTrial({ push: 9, need: need(G.M, C), closes: true, ring: true }, { mine: true, quietRing: !inWin });
    if (my === run_) G.busy = false;
    if (!inWin) ohmReact('jolt');
  }
  function waitFor(cond, maxMs = 60000) {
    return new Promise((res) => { const t0 = kit.time; const off = S.onFrame(() => { if (!alive || cond() || (kit.time - t0) * 1000 > maxMs) { off(); res(alive && cond()); } }); });
  }

  // ── keys ──
  function onSpace() {
    if (!canAct()) return;
    G.idle = 0;
    if (G.phase === 'real') return realDown();
    if (G.phase === 'choose') return choosePick();
    if (G.phase === 'build' || G.phase === 'toy') {
      if (scriptWait() && scriptWait() !== 'run') { S.notYet('space', { right: /^store/.test(scriptWait()) ? 'up' : 'right', shout: 'FIRST THE PARTS!' }); return; }
      return mySwitch();
    }
  }
  function onClick() {
    if (!canAct()) return;
    G.idle = 0;
    if (G.phase === 'choose') return choosePick();
    if (G.phase === 'real') { if (G.real && G.real.quiet) { G.real.endQuiet = true; sfx.play('menuSelect'); } return; }
    if (G.phase === 'build' || G.phase === 'toy') {
      const w = scriptWait();
      if (w && w !== 'run') { S.notYet('click', { right: /^store/.test(w) ? 'up' : G.slots[G.cursor] === 'output' ? 'up' : 'right', shout: 'FIRST THE PARTS!' }); return; }
      if (G.busy) return;
      if (w === 'run') scriptCheck('run');
      const toy = G.phase === 'toy';
      runMachine().then((res) => { if (res) { if (toy) G.phase = 'toy'; afterRun(res); } });
    }
  }
  const offs = [
    keys.on(['left', 'a'], () => onDir(-1, 0)), keys.on(['right', 'd'], () => onDir(1, 0)),
    keys.on(['up', 'w'], () => onDir(0, -1)), keys.on(['down', 's'], () => onDir(0, 1)),
    keys.on('space', onSpace), keys.on('click', onClick), keys.on('f', onHint),
    keys.onUp ? keys.onUp('space', () => realUp()) : () => {},
  ];
  // tap-to-latch is off on the real bench: a latched SPACE would look exactly like a switch stuck closed
  if (keys.blockLatch) offs.push(keys.blockLatch(() => G.phase === 'real'));

  // ── hints (F): Static's four rungs (spec §7) ──
  let arrowPin = null;
  function hintType() {
    const d = G.def; if (!d) return 'machine';
    if (d.type === 'sort' || d.type === 'logs') return 'card';
    if (d.type === 'store' || d.type === 'chain') return 'energy';
    if (d.type === 'fix') return 'spacer';
    if (G.phase === 'choose' || G.fail) return G.fail && ['tooLoose'].includes(G.fail.fp) ? 'spacer' : 'failure';
    return 'machine';
  }
  function ladder(type) { return type === 'card' ? CARD_HINTS : hintSets[type] || hintSets.machine || []; }
  function hintTarget(type) {
    if (type === 'card') return V3(-11.5, 4.6, -4.8);
    if (type === 'energy') return V3(X.store, 1.8, ROWZ);
    if (type === 'machine') { const empty = ['store', 'output'].find((k) => (k === 'store' ? !storeWorks(G.M.store, G.time, C) : !outputTakes(G.M.output, C))); return V3(slotX[empty || 'switch'], 1.8, ROWZ); }
    return V3(X.sw, 1.4, ROWZ);
  }
  async function staticPoint() {
    const my = ++G.pointing;
    const type = hintType();
    const lad = ladder(type);
    const sp = stat.obj.position;
    stat.setMood('surprised');
    sfx.play('hint');
    const w = hintTarget(type);
    await kit.tween(sp, { x: clamp(w.x + 0.6, -12, 14), z: ROWZ + 1.9 }, RM() ? 10 : 520, 'inOut');
    if (my !== G.pointing) return;
    stat.hop(0.8);
    if (arrowPin) arrowPin.remove();
    arrowPin = S.pin('↓', w, { cls: 'ns-arrow', anchor: 'bottom' });
    staticSay({ machine: 'This slot is empty!', failure: 'Look at the jaws!', spacer: 'Tip… tip… tip…', energy: '(pat, pat) Hello, box?', card: 'Read the card!' }[type] || 'Look here!', 2600);
    if (lad[0] && !S.lean) hud.caption(lad[0], 2600);   // lean: you see Static do it (fewer pop-ups)
    await kit.after(2800);
    if (my !== G.pointing) return;
    if (arrowPin) { arrowPin.remove(); arrowPin = null; }
    stat.setMood('happy');
    if (G.phase !== 'run' && G.phase !== 'replay') kit.tween(sp, { x: STATIC_HOME[0], z: STATIC_HOME[2] }, RM() ? 10 : 520, 'inOut');
  }
  function onHint() {
    if (!canAct()) return;
    if (G.phase === 'toy') { say(S.lean ? 'Tap your switch. Try other parts. Then run ten tests.' : 'SPACE is your switch. UP and DOWN change parts. CLICK runs ten trials.', 'happy', 3600); return; }
    if (G.phase === 'real') { say(G.real && G.real.quiet ? 'Hands off the door. Wait for the minute to end.' : 'When it says NOW, open your box door.', 'happy', 3000); return; }
    if (!G.def || G.phase === 'run' || G.phase === 'replay' || G.phase === 'cards') return;
    if (G.rung > 0 && kit.time - G.rungAt < 3) { stat.squash(0.3); return; }
    const type = hintType();
    const lad = ladder(type);
    G.lv.hints++; G.itemHinted = true;
    if (G.rung >= 4) { staticSay(lad[3] || 'You can do it!', 3500); return; }
    G.rung++; G.rungAt = kit.time;
    if (G.rung === 1) { const a = G.def.ask || G.def.line || G.def.story; if (a && kit.settings.readAloud) sfx.say(a); staticPoint(); }
    else if (G.rung === 2) staticSay(lad[1] || 'What do you notice?', 6000);
    else if (G.rung === 3) showInset(lad[2] || 'Watch an example.', type);
    else { staticSay(lad[3] || 'I do one step. You do the next.', 6000); staticStep(type); }
  }
  async function staticStep(type) {
    const my = run_;
    await kit.after(700);
    if (my !== run_) return;
    if (G.phase === 'choose' && G.ch) {
      const c = G.ch;
      const bad = [...Array(c.n).keys()].find((i) => i !== c.answer && !c.x.has(i) && (type !== 'energy' || /push|switch|nothing/i.test(c.choices[i])));
      const pick = bad != null ? bad : [...Array(c.n).keys()].find((i) => i !== c.answer && !c.x.has(i));
      if (pick != null) { c.x.add(pick); if (c.sel === pick) choiceMove(1); updateChoices(); stat.hop(0.8); }
      return;
    }
    if (G.phase !== 'build') return;
    if (type === 'spacer' || (G.fail && ['tooStiff', 'tooLoose'].includes(G.fail.fp))) {
      if (G.locked.has('spacer')) return;
      const goal = G.def.goal || {};
      const good = (s) => meets(run({ ...G.M, spacer: s }, G.door, G.time, C), goal);
      const target = [SPMIN, SPMIN + 1, SPMIN + 2, SPMIN + 3, SPMAX].filter(good).sort((a, b) => Math.abs(a - G.M.spacer) - Math.abs(b - G.M.spacer))[0];
      if (target == null || target === G.M.spacer) return;
      G.cursor = G.slots.indexOf('spacer');
      changePart('spacer', target > G.M.spacer ? 1 : -1);
      S.burst(V3(X.knob, 1.5, ROWZ), { count: 14, colors: ['#39c8ff', '#ffffff'] }); stat.hop(1);
      return;
    }
    // machine: fill one empty slot (a store or an output)
    const slot = !storeWorks(G.M.store, G.time, C) && !G.locked.has('store') ? 'store' : !outputTakes(G.M.output, C) && !G.locked.has('output') ? 'output' : null;
    if (!slot) return;
    G.M[slot] = slot === 'store' ? 'laptop' : (G.def.goal && G.def.goal.output) || 'chime';
    G.cursor = G.slots.indexOf(slot);
    showProps(); energyBuild(); updateSlots(); clearFail();
    S.burst(V3(slotX[slot], 1.5, ROWZ), { count: 16, colors: ['#39c8ff', '#ffffff'] }); stat.hop(1); sfx.play('snap'); sfx.play('staticGiggle', { gain: 0.6 });
    scriptCheck();
  }
  function showInset(text, type) {
    hideHelp();
    const box = document.createElement('div'); box.className = 'ns-inset';
    const t = (x, c, w, l) => `<rect x="${x}" y="18" width="${w}" height="30" rx="7" fill="${c}" stroke="#1f1a2e" stroke-width="3"/><text x="${x + w / 2}" y="66" text-anchor="middle" font-family="Fjalla One,sans-serif" font-size="14" fill="#1f1a2e">${l}</text>`;
    let svg = '';
    if (type === 'machine' || type === 'energy') svg = `<svg viewBox="0 0 300 74">${t(6, '#ffd21a', 74, 'BATTERY')}<path d="M84 33h20" stroke="#ff6a13" stroke-width="5"/>${t(108, '#35dc8a', 70, 'BUTTON')}<path d="M182 33h20" stroke="#ff6a13" stroke-width="5"/>${t(206, '#ffe566', 86, 'BULB')}<circle cx="249" cy="10" r="7" fill="#ffe566" stroke="#1f1a2e" stroke-width="2"/></svg>`;
    else if (type === 'spacer') svg = `<svg viewBox="0 0 300 74"><rect x="10" y="40" width="280" height="14" rx="4" fill="#e9b97a" stroke="#1f1a2e" stroke-width="3"/><rect x="120" y="30" width="60" height="10" rx="3" fill="#e9b97a" stroke="#1f1a2e" stroke-width="3"/><circle cx="60" cy="24" r="12" fill="#ff6a13" stroke="#1f1a2e" stroke-width="3"/><path d="M190 18c8-8 16-8 24 0M200 10c10-8 20-8 30 0" fill="none" stroke="#39c8ff" stroke-width="3"/><text x="250" y="70" text-anchor="middle" font-family="Fjalla One,sans-serif" font-size="14" fill="#1f1a2e">squeak!</text></svg>`;
    else if (type === 'card') svg = `<svg viewBox="0 0 300 74">${t(6, '#eaffd0', 136, 'MUST: keeps food cold')}${t(156, '#d8f6ff', 136, 'LIMIT: fits my bag')}</svg>`;
    else svg = `<svg viewBox="0 0 300 74"><rect x="40" y="8" width="16" height="60" fill="#d9a066" stroke="#1f1a2e" stroke-width="3"/><path d="M56 12L120 30L120 60L56 66Z" fill="#ffd21a" stroke="#1f1a2e" stroke-width="3"/><rect x="128" y="22" width="10" height="44" fill="#e9b97a" stroke="#1f1a2e" stroke-width="3"/><text x="220" y="44" text-anchor="middle" font-family="Fjalla One,sans-serif" font-size="16" fill="#1f1a2e">stuck: a gap</text></svg>`;
    box.innerHTML = `<div class="ns-inset__k">OHM SHOWS YOU</div><div class="ns-inset__t"></div>${svg}`;
    box.querySelector('.ns-inset__t').textContent = text;
    G.inset = box;
    if (S.lean) {
      // lean: the worked example holds the floor (balloons wait for it), in its one fixed slot
      S.voice.say('inset', { hold: true, on: () => S.view.appendChild(box), off: () => { box.remove(); if (G.inset === box) G.inset = null; } }, 9000);
      return;
    }
    S.view.appendChild(box);
    kit.after(9000, () => { if (G.inset === box) hideHelp(); });
  }
  function hideHelp() { if (G.inset) { G.inset.remove(); G.inset = null; if (S.lean) S.voice.hide('inset'); } if (arrowPin) { arrowPin.remove(); arrowPin = null; } }

  // ── remix: Trigger swap (config.remix) ──
  async function remixStart(my) {
    hud.title(`${qTitle} · Trigger swap`);
    G.revealed = new Set(crit.concat(lim).map((c) => c.id)); cardReveal();
    G.remixSaved = (ctx.store && ctx.store.get(remixCfg.saveKey || 'myMachines', [])) || [];
    const saved = G.remixSaved.length ? `Saved machines: ${G.remixSaved.length}.` : '';
    leanCard('remixIntro', 'BUILD');
    await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: 'Trigger swap', lines: [remixCfg.ask || 'Pick a trigger, a switch and a spacer.', { text: `Ten trials and a quiet minute. ${saved}`.trim(), small: true }], keys: [{ key: 'space', label: 'BUILD', primary: true }] });
    if (my !== run_) return;
    G.def = { type: 'design', remix: true, goal: { rings: 9, falseRings: 0, output: 'both' } };
    G.M = { store: 'laptop', switch: 'sponge', output: 'both', spacer: 3, trigger: 'mat' };
    G.slots = ['trigger', 'switch', 'spacer']; G.locked = new Set(); G.cursor = 0; G.door = 'mat'; G.time = 'night';
    setDoorLook(); showProps(); energyBuild(); cardReset(); cardReveal();
    G.phase = 'build';
    say('A new trigger! Pick it with UP and DOWN. Then a switch and a spacer. RUN to test.', 'happy');
    remixSavedPill();
    updateSlots(); railFor(); topText();
  }
  function remixSavedPill() {
    let el = left.querySelector('.ns-saved');
    if (!G.remixSaved.length) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.className = 'ns-saved'; left.insertBefore(el, trialsEl); }
    el.innerHTML = G.remixSaved.map((m) => `<span>${esc((REMIX_DOORS[m.trigger] || {}).label || m.trigger)} · ${esc(labelOf('switch', m.switch))} · ${m.spacer} · ${m.rings}/10 ✓</span>`).join('');
  }
  async function remixMet(res) {
    const my = run_;
    celebrate(true);
    const entry = { trigger: G.M.trigger, switch: G.M.switch, spacer: G.M.spacer, rings: res.rings, falseRings: res.falseRings };
    if (!G.remixSaved.some((m) => m.trigger === entry.trigger && m.switch === entry.switch && m.spacer === entry.spacer)) {
      G.remixSaved = [entry].concat(G.remixSaved).slice(0, num(remixCfg.maxSaved, 5));
      try { ctx.store && ctx.store.set(remixCfg.saveKey || 'myMachines', G.remixSaved); } catch (_) { /* storage blocked */ }
    }
    remixSavedPill();
    say(`It meets the card on the ${labelOf('trigger', entry.trigger).toLowerCase()}! Saved. Try another trigger.`, 'proud');
    if (!G.completed) { G.completed = true; ctx.progress(1, 'a trigger met the card'); ctx.complete({ stars: 3, data: { remix: true, machine: entry } }); }
    await kit.after(1500); if (my !== run_) return;
    G.prevM = null; G.itemRuns = 0;
    G.phase = 'build'; updateSlots(); railFor(); topText();
  }

  // ── every frame ──
  const _c = new T.Color(), _d = new T.Color();
  S.onFrame((dt, t) => {
    if (S.lean) {
      wallLean();
      const ask = !!choiceEl;
      if (ask !== left.classList.contains('is-ask')) left.classList.toggle('is-ask', ask);
      // a question is up: the bench lifts just enough that the answer tiles sit on the floor in front of it
      let want = 0;
      if (ask && G.phase === 'choose') {
        const v = S.view.getBoundingClientRect(), c = choiceEl.getBoundingClientRect();
        if (v.height > 0 && c.height > 0) want = clamp(S.project(BENCH_FRONT).y + Z.lift + 8 - (c.top - v.top), 0, v.height * 0.22);
      }
      Z.lift += (want - Z.lift) * Math.min(1, dt * 7);
      if (Math.abs(want - Z.lift) < 0.5) Z.lift = want;
    }
    applyZoom();
    const ew = !!G.energyWant && Z.k < 1.05 && !G.carded;
    if (ew !== G.energyOn) { G.energyOn = ew; energyPin.show(ew); }
    const carded = !!(S.cardOpen || (kit.cards && kit.cards.open));
    if (carded !== G.carded) { G.carded = carded; S.shell.classList.toggle('ns-carded', carded); updateSlots(); }
    step(dt);
    // the switch: sponge thickness from the spacer; the top jaw sinks with the squeeze
    const n = need(G.M, C);
    const gapRest = 0.1 + 0.1 * n;
    G.gap += (gapRest - G.gap) * Math.min(1, dt * 10);
    const sw = G.M.switch;
    const shake = G.swShake > 0 ? Math.sin(t * 60) * 0.03 * G.swShake : 0;
    G.swShake = Math.max(0, G.swShake - dt * 2);
    const gapNow = Math.max(0.0, G.gap * (1 - G.sq)) + shake;
    const spH = Math.max(0.05, (0.1 + 0.1 * G.M.spacer) * (1 - G.sq * 0.85));
    spL.scale.y = spR.scale.y = spH; spL.position.y = spR.position.y = 0.08 + spH / 2;
    spL.visible = sw !== 'hinge';
    fold.visible = sw === 'hinge';
    topPivot.position.y = 0.09 + gapNow;
    gapBack.scale.y = Math.max(0.01, gapNow); gapBack.position.y = 0.125 + gapNow / 2; gapBack.visible = sw !== 'hinge' && gapNow > 0.02;
    if (sw === 'hinge') { fold.scale.y = Math.max(0.05, 0.12 + 0.02); fold.position.y = 0.1; topPivot.position.y = 0.12; topPivot.rotation.z = Math.atan2(gapNow, 2.3); }
    else topPivot.rotation.z = 0;
    topCard.visible = topFoil.visible = sw !== 'wiper'; wiperStrip.visible = sw === 'wiper';
    // the trigger: the door flops open onto the top jaw (or the mat stomps, or the ball rolls)
    const jawTop = 0.12 + 1.3 * (0.17 + (sw === 'hinge' ? gapNow * 0.6 : gapNow));
    const contact = Math.atan2(CONTACT_Z - HINGE.z, Math.max(0.05, jawTop - HINGE.y));
    const flap = G.door !== 'mat' && G.door !== 'ball';
    const ease = G.doorA * G.doorA * (3 - 2 * G.doorA);
    doorG.rotation.x = flap ? contact * ease : 0;
    if (G.door === 'mat') foot.position.y = jawTop + 0.3 + (1 - ease) * 3.2;
    if (G.door === 'ball') { ball.position.x = X.sw - 3.2 + ease * 3.2; ball.position.y = jawTop + 0.55; ball.rotation.z = -ease * 6; }
    // the bundle rides store → gate → output
    const b = G.bundle;
    bundle.visible = halo.visible = b.on && !G.carded;
    if (b.on) {
      const k = b.k;
      const xa = X.store + 0.4, xb = X.out - 0.2;
      b.x = xa + (xb - xa) * k; b.z = ROWZ - 0.55; b.y = 0.75 + (RM() ? 0 : Math.abs(Math.sin(t * 9)) * 0.12) + (k < 0.08 ? (0.08 - k) * 8 : 0);
      bundle.position.set(b.x, b.y, b.z); halo.position.copy(bundle.position);
      halo.scale.setScalar(1 + (RM() ? 0 : Math.sin(t * 10) * 0.1));
      if (!RM() && Math.floor(t * 16) !== Math.floor((t - dt) * 16)) S.burst(V3(b.x - 0.3, b.y, b.z), { count: 2, colors: ['#ffe566', '#ffffff'], speed: 0.6, up: 0.6, size: 0.35, life: 0.3 });
    }
    // sound rings out of the chime; the lamp flashes; warmth spreads out
    const op = shownOut;
    let rn = 0;
    for (let q = 0; q < 3; q++) {
      G.ringK[q] += dt * 1.6;
      const k = G.ringK[q];
      if (k > 0 && k < 1 && op && op.parts.bell) { const s = 0.6 + k * 2.2; sndRings.set(rn++, X.out + (op.bellAt || 0), 1.2, ROWZ - 0.1, s, s, s); }
    }
    sndRings.count(rn); sndRings.commit();
    sndRings.mesh.material.opacity = 0.75;
    if (op && op.parts.bell) { op.swing = Math.max(0, (op.swing || 0) - dt * 1.5); op.parts.bell.rotation.z = RM() ? 0 : Math.sin(t * 22) * 0.35 * op.swing; }
    G.lampK = Math.max(0, G.lampK - dt * 1.4);
    if (op && op.parts.bulbM) {
      _c.set('#fff3b8'); _d.set('#ffe566'); op.parts.bulbM.color.copy(_c.lerp(_d, Math.min(1, G.lampK * 1.5)));
      op.parts.bulbM.emissive.set(G.lampK > 0.05 ? '#ffd21a' : '#000000'); op.parts.bulbM.emissiveIntensity = G.lampK;
      op.parts.halo.scale.setScalar(0.01 + G.lampK * 1.6);
    }
    let wn = 0;
    for (let i = G.wisps.length - 1; i >= 0; i--) { const w = G.wisps[i]; w.k += dt * 0.7; if (w.k >= 1) { G.wisps.splice(i, 1); continue; } }
    for (const w of G.wisps) { if (wn >= 10) break; const s = (1 - w.k) * 1.1; wispM.set(wn++, w.x + Math.sin(w.d + w.k * 6) * 0.3, w.y + w.k * 2.4, w.z, s, s, s); }
    wispM.count(wn); wispM.commit();
    // the generator box shakes and puffs one sad cloud
    const gp = props.store.generator;
    if (gp) { G.genShake = Math.max(0, G.genShake - dt); gp.parts.body.position.x = G.genShake > 0 && !RM() ? Math.sin(t * 50) * 0.06 : 0; gp.parts.crank.rotation.x = G.genShake > 0 ? t * 8 : 0; }
    if (G.puff) {
      G.puff.k += dt / 1.8; const k = G.puff.k;
      for (let q = 0; q < 5; q++) { const a = q * 1.25; const s = (0.5 + k * 0.9) * (1 - Math.max(0, k - 0.65) / 0.35); puffM.set(q, G.puff.x + Math.cos(a) * 0.5 * (0.4 + k), 1.8 + k * 1.2 + Math.sin(a) * 0.2, G.puff.z + Math.sin(a) * 0.3, Math.max(0.01, s), Math.max(0.01, s * 0.8), Math.max(0.01, s)); }
      puffM.count(5); if (k >= 1) { G.puff = null; puffM.count(0); }
    } else puffM.count(0);
    puffM.commit();
    const sp = props.store.sun;
    if (sp) { G.sunYawn = Math.max(0, G.sunYawn - dt * 0.6); sp.parts.pan.rotation.x = -0.7 + (RM() ? 0 : Math.sin(G.sunYawn * Math.PI) * 0.5); sp.parts.cells.material = S.mat(G.time === 'day' || G.dawnK > 0.5 ? '#1a9fd6' : '#0a5f8a'); }
    // the knob points at the spacer
    knobG.rotation.y += (-knobAng(G.M.spacer) - knobG.rotation.y) * Math.min(1, dt * 10);
    for (let v = SPMIN; v <= SPMAX; v++) { const a = knobAng(v); ticks.set(v - SPMIN, X.knob + Math.sin(a) * 1.0, 0.42, ROWZ + Math.cos(a) * 1.0, 1, 1, 1, 0, v <= G.M.spacer ? '#ffd21a' : '#5f5f6b'); }
    ticks.commit();
    // the cursor ring sits on the slot being changed
    const ck = G.slots[G.cursor];
    if (cursorRing.visible && ck) {
      const cx = ck === 'trigger' ? GH.x : ck === 'place' ? X.sw : slotX[ck];
      const cz = ck === 'trigger' ? GH.z + 1.4 : ROWZ;
      cursorRing.position.x += (cx - cursorRing.position.x) * Math.min(1, dt * 14); cursorRing.position.z = cz; cursorRing.position.y = 0.16;
      const s = 1 + (RM() ? 0 : Math.sin(t * 5) * 0.04); cursorRing.scale.set(s, s, s);
    }
    // the bulb hums softly; Ohm breathes in his sleep
    bulbHalo.scale.setScalar(1 + (RM() ? 0 : Math.sin(t * 2.3) * 0.05));
    const asleep = G.ohmState === 'sleep';
    const wantY = asleep ? 0.35 : 1.05;
    ohm.y0 += (wantY - ohm.y0) * Math.min(1, dt * 6);
    ohm.obj.material.rotation += ((asleep ? 0.32 : 0) - ohm.obj.material.rotation) * Math.min(1, dt * 6);
    if (asleep && !RM()) ohm.obj.scale.y *= 1 + Math.sin(t * 1.6) * 0.015;
    zPin.show(asleep && !G.carded);
    if (G.staticAsleep) stat.obj.material.rotation = 0.5;
    else stat.obj.material.rotation += ((G.phase === 'run' && !RM() ? Math.sin(t * 6) * 0.08 : 0) - stat.obj.material.rotation) * Math.min(1, dt * 5);
    if (G.dawnK > 0) S.scene.background = G.dawnK > 0.5 ? dawnSky() : S.scene.background;
  });
  let dawnTex = null;
  function dawnSky() {
    if (dawnTex) return dawnTex;
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#9be7ff'); gr.addColorStop(0.7, '#ffd6d0'); gr.addColorStop(1, '#ffe566');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    dawnTex = new T.CanvasTexture(c); dawnTex.colorSpace = T.SRGBColorSpace; mine.push(dawnTex);
    return dawnTex;
  }
  function step(dt) {
    if (G.ohmAwakeT > 0) { G.ohmAwakeT -= dt; if (G.ohmAwakeT <= 0 && !G.nightcapOff && G.phase !== 'done') ohmSleep(); }
    // Static wanders the bench at idle
    G.statT = (G.statT || 0) + dt;
    if (G.statT > 6 && !RM() && (G.phase === 'build' || G.phase === 'choose' || G.phase === 'toy') && !G.staticAsleep) {
      G.statT = 0; const sp = stat.obj.position;
      const tx = STATIC_HOME[0] + (Math.random() - 0.5) * 3.2;
      stat.hop(0.4, 340); kit.tween(sp, { x: tx }, 700, 'inOut');
    }
    if (G.phase === 'toy') {
      G.toyT += dt / TS();
      const secs = num(G.def && G.def.seconds, 15);
      if (((G.toyT > secs && G.toyPresses >= 3) || G.toyT > 30) && !G.busy && canAct() && (S.settled(1200) || G.toyT > 45)) endToy();
    }
    if ((G.phase === 'build' || G.phase === 'choose') && canAct() && G.def && !G.def.guided) {
      G.idle += dt;
      if (G.idle > 20 * TS()) { G.idle = 0; if (G.rung === 0) { G.rung = 1; G.rungAt = kit.time; } staticPoint(); }
    }
  }
  async function endToy() {
    const my = run_;
    G.phase = 'cards'; G.toy = false;
    railFor(); updateSlots(); topText();
    say(G.def.after || 'Every ring: the bundle leaves the store, rides the wire, and the chime changes it into sound.', 'proud', 5000);
    await kit.after(1800); if (my !== run_) return;
    nextItem();
  }

  // ── test hooks ──
  const botPress = (name, ms) => kit.tap(name, ms);
  async function botGoSlot(slot) {
    const i = G.slots.indexOf(slot);
    while (alive && G.cursor !== i && (G.phase === 'build' || G.phase === 'toy')) await botPress(G.cursor < i ? 'right' : 'left', 160);
  }
  async function botSet(slot, v) {
    await botGoSlot(slot);
    let guard = 12;
    if (slot === 'spacer') { while (alive && G.M.spacer !== v && guard-- > 0) await botPress(G.M.spacer < v ? 'up' : 'down', 180); return; }
    const opts = optionsFor(slot);
    while (alive && G.M[slot] !== v && guard-- > 0) {
      const i = opts.indexOf(G.M[slot]), j = opts.indexOf(v);
      const upSteps = (j - i + opts.length) % opts.length;
      await botPress(upSteps <= opts.length / 2 ? 'up' : 'down', 180);
    }
  }
  function botTarget() {
    const d = G.def; if (!d) return null;
    if (isRemix) return G.itemRuns === 0 ? { trigger: 'mat', switch: 'sponge', spacer: 3 } : { trigger: 'mat', switch: 'hinge', spacer: 5 };
    if (d.type === 'fix') {
      const goal = d.goal || {};
      const ok = (s) => meets(run({ ...G.M, spacer: s }, G.door, G.time, C), goal);
      if (ok(G.M.spacer)) return {};
      const want = d.answerSpacer != null ? d.answerSpacer : (d.accept || [4])[0];
      if (changes(G.prevM || { ...d.start }, G.M) >= 1) return {};          // one change per run
      return { spacer: G.M.spacer + Math.sign(want - G.M.spacer) };
    }
    if (d.type === 'design' && d.spicy) return G.itemRuns === 0 ? { place: 'near', spacer: 3 } : G.itemRuns === 1 ? { place: 'edge' } : { place: 'edge', spacer: (d.answer && d.answer.spacer) || 4 };
    if (d.type === 'design') return G.itemRuns === 0 ? { store: 'laptop', output: (d.goal && d.goal.output) || 'both', spacer: 2 } : { spacer: 3 };
    return {};
  }
  const hooks = {
    state: () => ({
      level: G.level, item: G.ii, type: G.def ? G.def.type : null, phase: G.phase, machine: { ...G.M }, door: G.door, time: G.time,
      rings: G.res ? G.res.rings : 0, falseRings: G.res ? G.res.falseRings : 0, runs: G.runs, itemRuns: G.itemRuns,
      changed: G.prevM ? changes(G.prevM, G.M) : 0, cursor: G.slots[G.cursor], choice: G.ch ? G.ch.sel : null, real: G.real ? { n: G.real.n, open: G.real.open, quiet: G.real.quiet } : null,
      completed: G.completed, mode: ctx.mode, finale: { ...G.finale }, realLogs: G.realLogs.slice(), zoom: Z.k,
      card: S.cardKind || (kit.cards && kit.cards.open ? 'kit' : null), stats: S.stats(),
    }),
    get level() { return G.level; },
    win() { run_++; S.closeCard(); if (kit.cards && kit.cards.close) kit.cards.close(); G.finale = { met: true, runs: 2, oneChange: true, runsToMeet: 2 }; G.chainFirst = true; G.completed = false; finish(); },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const W = (ms) => kit.after(ms);
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (S.cardOpen || (kit.cards && kit.cards.open)) { await botPress(S.cardKind === 'finish' ? 'down' : 'space', 320); continue; }
        const d = G.def;
        const ph = G.phase;
        if (ph === 'toy') {
          if (G.toyPresses < 4) { await botPress(['space', 'up', 'space', 'down'][G.toyPresses % 4], 600); while (G.busy) await W(80); continue; }
          await W(200); continue;
        }
        if (ph === 'choose' && G.ch) {
          const want = G.ch.answer;
          if (G.ch.sel !== want && !G.ch.locked) { await botPress('right', 180); continue; }
          if (!G.ch.locked) await botPress('click', 450); else await W(150);
          continue;
        }
        if (ph === 'real' && G.real) {
          const R = G.real;
          if (R.quiet) { await W(900); if (G.real && G.real.quiet) await botPress('click', 300); continue; }
          if (R.open && !R.pressedIn) { await W(250); await botPress('space', 200); continue; }
          if (!R.open && R.n === 3 && !G.botFalse && (d && d.version !== 2)) { G.botFalse = true; await W(300); await botPress('space', 200); continue; }
          await W(100); continue;
        }
        if (ph === 'build' && d) {
          const w = scriptWait();
          if (w) {
            const m = /^(store|switch|output):(\w+)$/.exec(w);
            if (m) { await botSet(m[1], m[2]); continue; }
            await botPress('click', 400); continue;
          }
          if (G.busy) { await W(120); continue; }
          const tgt = botTarget() || {};
          let changed = false;
          for (const [k, v] of Object.entries(tgt)) { if (G.locked.has(k)) continue; if (G.M[k] !== v) { await botSet(k, v); changed = true; } }
          if (changed) continue;
          await botPress('click', 400);
          await waitFor(() => G.phase !== 'run' && G.phase !== 'replay' && !G.busy, 60000);
          continue;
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
      for (const off of offs) { try { off(); } catch (_) { /* gone */ } }
      hideHelp(); hideChoices();
      try { S.camera.clearViewOffset(); } catch (_) { /* gone */ }
      S.destroy();
      for (const x of mine) { try { x.dispose(); } catch (_) { /* gone */ } }
      if (window.__game === hooks) delete window.__game;
    },
    pause() {}, resume() {},
  };
}

// ── canvas art (our own drawings) ──
/** Ohm: asleep in a nightcap, jolted awake in it, or wide awake. */
function drawOhm(g, w, h, mood) {
  const castMood = mood === 'sleep' ? 'happy' : mood === 'jolt' ? 'surprised' : mood;
  if (drawCast(g, 'ohm', w / 2, h / 2, Math.min(w, h) * 0.98, castMood) === false) { g.fillStyle = '#8ec640'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.4, 0, 7); g.fill(); }
  if (mood === 'sleep' || mood === 'jolt') {
    g.save(); g.translate(w * 0.36, h * 0.2); g.rotate(-0.42); g.lineJoin = 'round';
    g.fillStyle = '#1a9fd6'; g.strokeStyle = INK; g.lineWidth = 5;
    g.beginPath(); g.moveTo(-34, 14); g.quadraticCurveTo(-6, -40, 30, -58); g.quadraticCurveTo(22, -20, 40, 14); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#ffffff'; for (const [x, y] of [[-8, -2], [12, -22], [26, 0]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(-40, 8, 86, 16, 8); g.fill(); g.stroke();
    g.beginPath(); g.arc(30, -60, 11, 0, 7); g.fill(); g.stroke();
    g.restore();
  }
}
/** Static, the small spark critter (asleep at dawn). */
function drawStatic(g, w, h, mood) {
  if (drawCast(g, 'static', w / 2, h / 2, Math.min(w, h) * 0.98, mood === 'sleep' ? 'happy' : mood) === false) { g.fillStyle = '#39c8ff'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.4, 0, 7); g.fill(); }
}
