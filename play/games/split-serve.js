// MAKEY MAKEY WORLD — play/games/split-serve.js  ·  "Split & Serve" (math-06, 4.NF.A.1 + 4.NF.A.2)
// Spec: docs/curriculum/games/split-serve.md. Content: web/data/quests/math-06.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js, in the clip
// palette of docs/design/08 §5 (daylight, ink outlines, no navy): playtest 3, P1-5.
//
// The model (spec §1): the midway pizza stand in Angle Park at lunch. A giant round pizza sits on the orange
// counter, cut by an X into four wedges, exactly like the crew's paper plate. The four foil wedges fill or empty
// their quarter. SPLIT brings the blade down and cuts EVERY piece into one more equal part (2, then 3, then 4):
// both numbers on the name tag change by the same factor and the filling never moves. Past twelve pieces the
// wheel glues back into its biggest pieces. The proof is always the roll: the filled pieces scoot together, the
// wheel rolls one turn along the rail (its rim is exactly as long as the rail, 0 to 1) and its filled rim paints
// the rail. Equal fractions stop at the same spot. Then two customers each say "mine is bigger": pick, give a
// reason, and the roll tests the reason.
//
// Play length (spec author's note: 28 items is tight for an 18-minute play beat). The game plays 24 of the 28
// config items by default (TRIM below drops one repeat per level: the second rename 1/2 → ?/10, the odd-one-out
// card, the 1/6 vs 1/8 pair and the 1/2 vs 3/5 pair; each tool is still met). ?all=1 plays every item. The star
// thresholds ("8 of 10") scale to the pairs and reasons actually played.
//
// Pure, DOM-free functions are exported for Node tests: frac, same, cmp, sign, maxSplit, split, nameOf, family,
// canCommon, tools, judgeMake, judgeCompare, rollLength, orderOf, starsFor, reasonFamily, selfTest
//   node -e "import('./web/play/games/split-serve.js').then(m=>console.log(m.selfTest(require('./web/data/quests/math-06.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';
import { portrait } from '../../shared/cast.js';

export const meta = {
  id: 'split-serve', title: 'Split & Serve', pathway: 'math',
  controls: ['up', 'right', 'down', 'left', 'space', 'click'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure logic ───────────────────────────────────────────
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
export const lcm = (a, b) => (a / gcd(a, b)) * b;
const maxPieces = (cfg) => (cfg && cfg.split && cfg.split.maxPieces) || 12;
/** A fraction as [top, bottom]. */
export const frac = (a, b) => [a, b];
/** Same amount (a·d = c·b). */
export const same = (f, g) => f[0] * g[1] === g[0] * f[1];
/** −1 | 0 | 1. */
export const cmp = (f, g) => Math.sign(f[0] * g[1] - g[0] * f[1]);
export const sign = (f, g) => ['<', '=', '>'][cmp(f, g) + 1];
/** How many parts each base piece can be cut into before the stand's limit: ⌊12 / b⌋. */
export const maxSplit = (b, cfg) => Math.floor(maxPieces(cfg) / b);
/** One SPLIT: n + 1, or glue back to n = 1 past the limit, or tooTiny when the base cannot be cut at all. */
export function split(w, cfg) {
  const m = maxSplit(w.base[1], cfg);
  if (m <= 1) return { ...w, tooTiny: true, glued: false };
  if (w.n + 1 > m) return { ...w, n: 1, glued: true, tooTiny: false };
  return { ...w, n: w.n + 1, glued: false, tooTiny: false };
}
export const nameOf = (w) => [w.base[0] * w.n, w.base[1] * w.n];
/** Every name the stand can print for a base fraction. */
export function family(base, cfg) { const out = []; for (let n = 1; n <= Math.max(1, maxSplit(base[1], cfg)); n++) out.push([base[0] * n, base[1] * n]); return out; }
/** Can both be cut into the same piece size within the stand's limit? */
export const canCommon = (f, g, cfg) => lcm(f[1], g[1]) <= maxPieces(cfg);
/** The strategies that settle a pair. */
export function tools(f, g, cfg) {
  const t = [];
  if (f[1] === g[1]) t.push('sameBottom');
  if (f[0] === g[0]) t.push('sameTop');
  if (Math.sign(2 * f[0] - f[1]) * Math.sign(2 * g[0] - g[1]) === -1) t.push('half');
  if (canCommon(f, g, cfg)) t.push('common');
  return t;
}
/** 'served' | 'sameSpot' | 'tooLittle' | 'tooMuch' | 'wrongName'. `w` is a wheel ({ base, n }) or a name [a, b]. */
export function judgeMake(w, order, needName) {
  const name = Array.isArray(w) ? w : nameOf(w);
  const c = cmp(name, order);
  if (c < 0) return 'tooLittle';
  if (c > 0) return 'tooMuch';
  if (name[0] === order[0] && name[1] === order[1]) return 'served';
  if (needName && name[1] !== order[1]) return 'wrongName';
  return 'sameSpot';
}
/** 'left' | 'right' | 'same': which plate holds more. */
export const sideOf = (f, g) => ({ 1: 'left', 0: 'same', '-1': 'right' })[cmp(f, g)];
/** 'pickRight' | 'tie' | 'pickRightReasonOff' | 'pickWrong'. reason = the because-card index (null: no card). */
export function judgeCompare(item, pick, reason) {
  const want = sideOf(item.left, item.right);
  if (pick !== want) return 'pickWrong';
  if (item.because && reason != null && reason !== item.because.answer) return 'pickRightReasonOff';
  return want === 'same' ? 'tie' : 'pickRight';
}
/** How far a wheel's paint goes: fraction × rim (size 1, or config.roll.mini). */
export const rollLength = (f, size = 1) => (f[0] / f[1]) * size;
/** Indexes from the smallest to the biggest. */
export const orderOf = (wheels) => wheels.map((w, i) => i).sort((i, j) => cmp(wheels[i], wheels[j]) || i - j);
const nums = (s) => (String(s == null ? '' : s).match(/\d+/g) || []).map(Number);
/** Stars (config.stars): 1 for the rush served; 2 for 8 of 10 pairs right on the first SERVE; 3 also 8 of 10 true reasons, no hint.
 *  The "of 10" scales to the pairs and reasons actually played (TRIM). */
export function starsFor(s = {}, cfg = {}) {
  const n2 = nums(cfg.two)[0] || 8, n3 = nums(cfg.three)[0] || 8;
  const need2 = Math.max(1, Math.ceil((n2 / 10) * (s.pairs || 10)));
  const need3 = Math.max(1, Math.ceil((n3 / 10) * (s.reasonSlots || 10)));
  if ((s.firstTry || 0) < need2) return 1;
  return (s.reasons || 0) >= need3 ? 3 : 2;
}
/** Which kind of not-always-true reason a line is (spec §6.4), for Tally's counterexample. */
export function reasonFamily(text) {
  const t = String(text || '').toLowerCase();
  if (/short/.test(t)) return 'oneShort';
  if (/both have \d+ pieces, so they are equal|so they are equal/.test(t) && /both have/.test(t)) return 'sameCount';
  if (/(\d+) is the same as \1/.test(t)) return 'sameBottom';
  if (/bigger pieces, so|is less than \d+, so/.test(t)) return 'biggerPieces';
  return 'biggerNumbers';
}
export const COUNTER = {
  biggerNumbers: { pair: [[2, 3], [5, 12]], claim: 'Bigger numbers win?' },
  biggerPieces: { pair: [[1, 2], [7, 8]], claim: 'The bigger pieces always win?' },
  oneShort: { pair: [[1, 2], [7, 8]], claim: 'One piece short each, so equal?' },
  sameCount: { pair: [[1, 2], [1, 8]], claim: 'The same count, so equal?' },
  sameBottom: { pair: [[1, 8], [7, 8]], claim: 'The same bottom, so equal?' },
};
export function fill(s, o) { return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m)); }
const parseFrac = (s) => { const m = /^(\d+)\/(\d+)$/.exec(String(s).trim()); return m ? [Number(m[1]), Number(m[2])] : null; };

/** Node self-test of the pure functions and the quest content (spec §11). Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  const C = config || {};
  let w = { base: [3, 4], n: 1 };
  w = split(w, C); eq(nameOf(w), [6, 8], 'split 3/4');
  w = split(w, C); eq(nameOf(w), [9, 12], 'split again');
  w = split(w, C); eq([w.n, w.glued, nameOf(w)], [1, true, [3, 4]], 'glue past 12');
  eq(split({ base: [3, 8], n: 1 }, C).tooTiny, true, 'eighths cannot be cut');
  eq(split({ base: [7, 12], n: 1 }, C).tooTiny, true, 'twelfths cannot be cut');
  eq(family([2, 3], C), [[2, 3], [4, 6], [6, 9], [8, 12]], 'family of 2/3');
  eq([same([3, 4], [6, 8]), cmp([2, 3], [3, 4]), sign([5, 8], [3, 8]), sign([4, 6], [2, 3])], [true, -1, '>', '='], 'same / cmp / sign');
  eq([canCommon([3, 8], [7, 12], C), canCommon([2, 3], [3, 4], C)], [false, true], 'canCommon');
  eq(tools([3, 8], [7, 12], C), ['half'], 'tools 3/8 vs 7/12');
  eq(tools([5, 12], [5, 8], C), ['sameTop', 'half'], 'tools 5/12 vs 5/8');
  eq([judgeMake([2, 4], [1, 2], false), judgeMake([3, 4], [6, 8], true), judgeMake([1, 4], [1, 2]), judgeMake([3, 4], [1, 2]), judgeMake({ base: [3, 4], n: 2 }, [6, 8], true)],
    ['sameSpot', 'wrongName', 'tooLittle', 'tooMuch', 'served'], 'judgeMake');
  const ci = { left: [5, 8], right: [3, 8], because: { answer: 0 } };
  eq([judgeCompare(ci, 'left', 0), judgeCompare(ci, 'left', 1), judgeCompare(ci, 'right', 0), judgeCompare({ left: [4, 6], right: [2, 3], because: { answer: 1 } }, 'same', 1)],
    ['pickRight', 'pickRightReasonOff', 'pickWrong', 'tie'], 'judgeCompare');
  eq(orderOf([[2, 3], [5, 12], [1, 2]]), [1, 2, 0], 'orderOf');
  eq([rollLength([1, 2], 0.5), rollLength([3, 4])], [0.25, 0.75], 'rollLength');
  eq([starsFor({ firstTry: 7, reasons: 10 }, C.stars), starsFor({ firstTry: 8, reasons: 7 }, C.stars), starsFor({ firstTry: 9, reasons: 8 }, C.stars)], [1, 2, 3], 'stars');
  eq([reasonFamily('12 is more than 8, so 5/12 is more.'), reasonFamily('Each is one piece short of a whole, so they are equal.'), reasonFamily('Both have 5 pieces, so they are equal.'),
    reasonFamily('8 is the same as 8, so they are equal.'), reasonFamily('Eighths are bigger pieces, so 3/8 is more.')], ['biggerNumbers', 'oneShort', 'sameCount', 'sameBottom', 'biggerPieces'], 'reasonFamily');
  for (const [k, c] of Object.entries(COUNTER)) {
    const [a, b] = c.pair;
    const ok = k === 'biggerNumbers' ? cmp(a, b) > 0 && b[0] > a[0] && b[1] > a[1] : k === 'biggerPieces' ? a[1] < b[1] && cmp(a, b) < 0
      : k === 'oneShort' ? a[1] - a[0] === b[1] - b[0] && !same(a, b) : k === 'sameCount' ? a[0] === b[0] && !same(a, b) : a[1] === b[1] && !same(a, b);
    if (!ok) f.push(`counterexample ${k} does not break its reason`);
  }
  // content
  const asked = (C.split && C.split.asked) || [2, 3, 4, 5, 6, 8, 10, 12];
  const den = (d, id, what) => { if (!asked.includes(d)) f.push(`${id}: ${what} asks for a denominator ${d} outside split.asked`); };
  const choices = (list, ans, id, what) => {
    if (!Array.isArray(list) || list.length < 2) { f.push(`${id}: ${what} needs choices`); return; }
    if (!(ans >= 0 && ans < list.length)) f.push(`${id}: ${what} answer index ${ans} out of range`);
    if (new Set(list.map((x) => JSON.stringify(x))).size !== list.length) f.push(`${id}: ${what} repeats a choice`);
  };
  const toolUse = { sameBottom: 0, sameTop: 0, half: 0, common: 0 };
  let count = 0;
  for (const lv of C.levels || []) {
    const answers = [];
    for (const it of lv.items || []) {
      count++;
      const id = `level ${lv.id} ${it.type} "${String(it.story || it.ask || it.prompt || '').slice(0, 30)}"`;
      const card = (list, ans, what) => { choices(list, ans, id, what); answers.push(ans); };
      if (it.type === 'make') {
        const q = (it.order[0] * 4) / it.order[1];
        if (!(Number.isInteger(q) && q >= 0 && q <= 4)) f.push(`${id}: ${it.order.join('/')} cannot be built from four wedges`);
        if (it.needName && !family([q, 4], C).some((n) => n[0] === it.order[0] && n[1] === it.order[1])) f.push(`${id}: ${it.order.join('/')} is not a name SPLIT can print`);
        den(it.order[1], id, 'order');
      }
      if (it.type === 'rename' || it.type === 'join') {
        const fam = family(it.wheel, C);
        if (!fam.some((n) => n[1] === it.want)) f.push(`${id}: want ${it.want} is not in the family of ${it.wheel.join('/')}`);
        den(it.want, id, 'want');
        if (it.predict) { card(it.predict.choices, it.predict.answer, 'predict'); if (Number(it.predict.choices[it.predict.answer]) !== (it.wheel[0] * it.want) / it.wheel[1]) f.push(`${id}: predict answer is not ${(it.wheel[0] * it.want) / it.wheel[1]}`); }
        if (it.type === 'join' && !(it.startSplit >= 1 && it.startSplit <= maxSplit(it.wheel[1], C))) f.push(`${id}: startSplit out of range`);
      }
      if (it.type === 'predict') {
        card(it.choices, it.answer, 'predict');
        const nx = nameOf(split({ base: it.wheel, n: 1 }, C)), pick = parseFrac(it.choices[it.answer]);
        if (!pick || pick[0] !== nx[0] || pick[1] !== nx[1]) f.push(`${id}: predict answer should be ${nx.join('/')}`);
      }
      if (it.type === 'size' || it.type === 'critique' || it.type === 'whole' || it.type === 'add') card(it.choices, it.answer, it.type);
      if (it.type === 'critique' && same(it.left, it.right) !== (it.answer === 0)) f.push(`${id}: critique answer does not match the amounts`);
      if (it.type === 'match') {
        card(it.choices, it.answer, 'match');
        const eqs = it.choices.map((c, k) => (same(c, it.wheel) ? k : -1)).filter((k) => k >= 0);
        if (eqs.length !== 1 || eqs[0] !== it.answer) f.push(`${id}: match needs exactly one equal plate (the answer)`);
        it.choices.forEach((c) => den(c[1], id, 'plate'));
      }
      if (it.type === 'odd') {
        card(it.choices, it.answer, 'odd');
        const rest = it.choices.filter((c, k) => k !== it.answer);
        if (!rest.every((c) => same(c, rest[0])) || same(it.choices[it.answer], rest[0])) f.push(`${id}: odd needs exactly one unequal plate (the answer)`);
        it.choices.forEach((c) => den(c[1], id, 'plate'));
      }
      if (it.type === 'pattern') {
        card(it.choices, it.answer, 'pattern');
        const t0 = it.tape[0];
        if (!it.tape.every((n, k) => n[0] === t0[0] * (k + 1) && n[1] === t0[1] * (k + 1))) f.push(`${id}: the tape is not one family`);
        const nx = parseFrac(it.choices[it.answer]), k = it.tape.length + 1;
        if (!nx || nx[0] !== t0[0] * k || nx[1] !== t0[1] * k) f.push(`${id}: pattern answer is not the next name`);
      }
      if (it.type === 'compare') {
        const want = sideOf(it.left, it.right);
        if (it.answer !== want) f.push(`${id}: answer ${it.answer}, want ${want}`);
        const ts = tools(it.left, it.right, C);
        if (!ts.includes(it.tool)) f.push(`${id}: tool ${it.tool} does not settle ${it.left.join('/')} vs ${it.right.join('/')} (${ts.join(', ')})`);
        if (it.twist === 'noCommonCut' && canCommon(it.left, it.right, C)) f.push(`${id}: noCommonCut pair can be cut to match`);
        if (lv.id >= 4 && toolUse[it.tool] != null) toolUse[it.tool]++;
        if (it.because) card(it.because.choices, it.because.answer, 'because');
        den(it.left[1], id, 'left'); den(it.right[1], id, 'right');
      }
      if (it.type === 'whole') {
        const mini = (C.roll && C.roll.mini) || 0.5;
        const l = rollLength(it.left, it.leftSize === 'mini' ? mini : 1), r = rollLength(it.right, it.rightSize === 'mini' ? mini : 1);
        if (/mini half is the shorter/i.test(it.after || '') && !(l < r)) f.push(`${id}: the mini half should roll shorter`);
      }
      if (it.type === 'order') {
        eq(it.answerOrder, orderOf(it.wheels), `${id}: answerOrder`);
        it.wheels.forEach((x) => den(x[1], id, 'wheel'));
      }
      if (it.type === 'add') { const s = parseFrac(it.choices[it.answer]); const [a, b] = it.parts; const sum = [a[0] * b[1] + b[0] * a[1], a[1] * b[1]]; if (!s || !same(s, sum)) f.push(`${id}: add answer`); }
    }
    if (answers.length >= 3 && new Set(answers).size < 2) f.push(`level ${lv.id}: every card answer is choice ${answers[0] + 1}`);
  }
  if (C.levels && C.levels.length) {
    for (const t of ['sameBottom', 'sameTop', 'half', 'common']) { const need = t === 'sameBottom' ? 1 : 2; if (toolUse[t] < need) f.push(`levels 4-6 use ${t} ${toolUse[t]} times, want ${need}+`); }
    if (C.levels.length !== 6) f.push(`expected 6 levels, found ${C.levels.length}`);
    if (count !== 28) f.push(`expected 28 items, found ${count}`);
  }
  // no child-facing line says "wrong" (keys are not lines)
  const scan = (x, path) => {
    if (typeof x === 'string') { if (/\bwrong\b/i.test(x)) f.push(`"wrong" in ${path}`); return; }
    if (Array.isArray(x)) x.forEach((v, k) => scan(v, `${path}[${k}]`));
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) scan(v, `${path}.${k}`);
  };
  scan(C.levels, 'levels'); scan(C.feedbackLines, 'feedbackLines'); scan(C.hints, 'hints'); scan(LINES, 'built-in lines');
  return f;
}

// ─────────────────────────────────────────── the game ───────────────────────────────────────────
const INK = '#1f1a2e';
// the clip palette (docs/design/08 §5)
const K = {
  lime: '#8be12a', limeUi: '#8ec640', limeHi: '#b6f25c', limeDeep: '#2f6a00', green: '#00b85c', greenHi: '#35dc8a', greenShade: '#00873f', greenDeep: '#00552a',
  banana: '#ffd21a', bananaHi: '#ffe566', bananaShade: '#e0a400', bananaDeep: '#7a5200', orange: '#ff6a13', orangeHi: '#ff9450', orangeShade: '#d94a00', orangeDeep: '#8f2f00',
  red: '#e8112d', redHi: '#ff5068', redShade: '#b80c22', white: '#ffffff', whiteShade: '#e3e6ec', whiteDeep: '#b9bec8', gray: '#9ea3a8', grayShade: '#6f757c', grayDeep: '#3f444b',
  silver: '#d5dae2', tint: '#ffe3c2', trace: '#ffc890',
};
const CLIPS = [K.red, K.orange, K.banana, K.lime, K.green, K.white];
const PY = 1.0;                                   // the counter top
const RAIL_L = 18;                               // the rail, 0 to 1
const R = RAIL_L / (2 * Math.PI);                // a giant wheel's rim is exactly one rail long
const RX0 = -RAIL_L / 2;                         // x of the 0 post
const HOME_Z = -1.6;                             // the wheels' row on the counter
const LANE = { A: HOME_Z + R + 0.4, B: HOME_Z + R + 0.4 + 0.95 + 2 * R + 0.4 };
const laneWheelZ = (lane, size) => LANE[lane] - 0.4 - R * size;
const HOMES = { 1: [[0, HOME_Z]], 2: [[-5.6, HOME_Z], [5.6, HOME_Z]], 3: [[-7.4, HOME_Z], [0, HOME_Z], [7.4, HOME_Z]] };
const TALLY_HOME = [10.2, 0, -6.5];
const STATIC_HOME = [-10.5, PY, -0.6];
const PIP_AT = [-14.0, 0, 1.6], BO_AT = [14.0, 0, 0.6], DOT_AT = [-14.6, 0, -3.6];
// Lean, embodied (docs/design/11, "fewer popups"): the camera leaves room for Tally's chalkboard on an easel by the
// counter's front-left corner (Tally stands beside it, a fixed
// corner prop drawn in the page so it lines up at every size), Static perches on the tape printer, and the compare sign stands
// on a post at the back of the counter between the plates. Every one of these is a fixed place.
const LEAN_CAM = { fov: 24, tilt: 42, target: [-2.8, 1.0, 3.7], fit: [42.5, 17.6], sway: 0.12 };
const PIP_LEAN = [-16.0, 0, -2.8], BO_LEAN = [15.6, 0, -2.8];
const STATIC_LEAN = [11.9, PY + 1.3, -3.3];
const SIGN_AT = [0, PY, -4.75];
const H_FULL = 0.62, H_EMPTY = 0.12;
const WEDGE = { up: 0, right: 1, down: 2, left: 3 };
const WEDGE_KEYS = ['up', 'right', 'down', 'left'];
const TRIM = { 2: [3], 3: [3], 4: [2], 5: [2] };   // level id → item indexes (0-based) skipped by default (see the header)

// Built-in lines (scanned by selfTest for "wrong", like the config).
const LINES = {
  fillFirst: 'Fill a wedge first. Touch the foil on your plate.',
  custWheel: 'This is the customer\'s wheel. The filling stays. Use SPLIT.',
  pickFirst: 'Pick a plate first: ◀ or ▶, or ▲ for = SAME.',
  pickWheel: 'Pick a plate to SPLIT: ◀ or ▶.',
  downIdle: 'With two plates: ◀ ▶ picks a plate, ▲ means they are the SAME.',
  orderIdle: '◀ ▶ picks a plate. SERVE the smallest first.',
  rushSplit: 'You may SPLIT a plate to check it. Then SERVE the smallest.',
  orderNext: 'Served! Now the next smallest.',
  pickedLeft: 'You picked {who}\'s plate.', pickedRight: 'You picked {who}\'s plate.', pickedSame: 'You picked = SAME.',
  peek: '{who} peeks through the gap.', heavy: 'Oof. Too heavy! It slides down the counter.',
  watch: 'Watch the rail.', becauseAsk: 'Why? Pick the reason that is ALWAYS true.',
  rubOut: 'Tally rubs out her chalk line and writes the true one.',
  crumbs: 'Achoo! The crumbs settle back into the same small slice.',
  setterHelp: '◀ ▶ picks the cut. ▲ ▼ adds or takes a filled piece. SPLIT cuts. SERVE sets the plate.',
  fooled: 'Did it fool your partner? Roll and see!',
};

const FALLBACK = {
  names: { 2: ['half', 'halves'], 3: ['third', 'thirds'], 4: ['fourth', 'fourths'], 5: ['fifth', 'fifths'], 6: ['sixth', 'sixths'], 8: ['eighth', 'eighths'], 9: ['ninth', 'ninths'], 10: ['tenth', 'tenths'], 12: ['twelfth', 'twelfths'] },
  split: { maxPieces: 12, asked: [2, 3, 4, 5, 6, 8, 10, 12] },
  roll: { mini: 0.5 },
  levels: [
    { id: 1, name: 'Chop it', newIdea: 'SPLIT cuts every piece. More pieces, smaller pieces, the same amount.', items: [
      { type: 'toy', seconds: 15, scored: false, prompt: 'A pizza! Touch a wedge to fill it. Slap the SPLIT pad.', after: 'SPLIT made more pieces, not more filling.' },
      { type: 'make', order: [3, 4], scored: true, story: 'Pip wants 3/4 of a wheel.', after: '3 of 4 equal pieces. That is 3/4.' },
      { type: 'make', order: [6, 8], needName: true, scored: true, story: 'Bo only counts in eighths. Bo\'s ticket says 6/8.', after: '3 pieces became 6. 4 pieces became 8. The filling did not move.' }] },
    { id: 2, name: 'Who gets more?', newIdea: 'Same size pieces: count them.', items: [
      { type: 'compare', scored: true, left: [5, 8], right: [3, 8], answer: 'left', tool: 'sameBottom',
        because: { choices: ['The pieces are the same size, and 5 is more than 3.', '8 is the same as 8, so they are equal.'], answer: 0 }, after: '5/8 > 3/8. Same size pieces, so just count.' }] },
  ],
  feedbackLines: {
    split: 'Chop! Every piece is cut in {n}. {a}/{b} is now {a2}/{b2}.', glue: 'Shloop! The wheel is back in its biggest pieces: {a}/{b}.',
    tooTiny: 'These pieces are as small as the stand will cut. Try another way to be sure.', served: 'Served! {a}/{b}.', sameSpot: 'Same spot, new name! {a}/{b} = {c}/{d}.',
    tooLittle: 'Open circuit! That plate rolls to {a}/{b}. The ticket\'s spot is farther on.', tooMuch: 'Open circuit! That plate rolls past the ticket\'s spot. Empty a wedge.',
    wrongName: 'Right amount! But this customer counts in {name}. SPLIT until the name matches.', predictRight: 'You predicted it. What made you think so?',
    predictSurprise: 'A surprise! Watch the blade and count the pieces.', addNotSplit: 'Open circuit! Adding to the top and the bottom moves the spot. Watch the roll.',
    pickRight: '{left} {sign} {right}. And your reason is always true.', pickRightReasonOff: 'Right plate! But that reason has an open circuit. Watch the roll and pick again.',
    pickWrong: 'Open circuit! Watch them roll. Which one goes farther?', tie: 'A tie! {left} = {right}. Same spot.', notSameWhole: 'Open circuit! Look at the wheels. Are they the same size?',
    orderOff: 'Open circuit! Roll all three. Which one stops first?',
  },
  hints: {},
  captions: { fill: 'plop: a wedge fills', empty: 'pip: a wedge empties', split: 'CHOP: every piece is cut', glue: 'shloop: the pieces join up', tiny: 'tink: too tiny to cut',
    tape: 'zzzt: the name tape prints', roll: 'rrrrum: the wheel rolls', spot: 'ding: it stops on its spot', half: 'tick: past the half post', serve: 'ting: order up',
    crumbs: 'achoo: Static sneezes crumbs', tie: 'ta-da: a tie', static: 'kssh: Static giggles' },
  remix: { ask: 'Set two plates that you think will fool your partner. Your partner picks the bigger one and says why. Then roll them.', saveKey: 'myPairs', maxSaved: 5 },
  stars: { two: '8 or more pairs compared right on the first SERVE', three: 'you also picked a true reason 8 or more times with no hint' },
  done: 'The lunch rush is over. Pip and Bo share one bench, plates side by side.',
};

// Lean screen (?ui=lean, docs/design/11): short lines for the one bubble (≤ 12 words, same meaning, grade 4). Keyed by
// the long line or its {template}; the config's lines (math-06) and the built-in ones. Lines not listed here keep whole
// sentences up to 12 words (stage25d leanLine).
const LEAN_SAY = {
  'Open circuit! Watch them roll. Which one goes farther?': 'Open circuit! Which one goes farther?',   // the line says "Watch them roll."
  'Chop! Every piece is cut in {n}. {a}/{b} is now {a2}/{b2}.': 'Chop! Every piece is cut in {n}.',   // the flag and the tape show the new name
  'With two plates: ◀ ▶ picks a plate, ▲ means they are the SAME.': '◀ ▶ picks a plate. ▲ means they are the SAME.',
  '◀ ▶ picks the cut. ▲ ▼ adds or takes a filled piece. SPLIT cuts. SERVE sets the plate.': 'Arrows set the plate. SPLIT cuts. SERVE sets it.',
  'These pieces are as small as the stand will cut. Try another way to be sure.': 'These pieces are as small as the stand cuts. Try another way.',
  'Open circuit! That plate rolls to {a}/{b}. The ticket\'s spot is farther on.': 'Open circuit! {a}/{b} stops short of the ticket\'s spot.',
  'Right amount! But this customer counts in {name}. SPLIT until the name matches.': 'Right amount! Now SPLIT until it is in {name}.',
  'Open circuit! Adding to the top and the bottom moves the spot. Watch the roll.': 'Open circuit! Adding to the top and the bottom moves the spot.',
  'Right plate! But that reason has an open circuit. Watch the roll and pick again.': 'Right plate! But that reason has an open circuit.',
  'How many of your four wedges make that amount? Then, does the name match?': 'How many of four wedges make that amount? Does the name match?',
  'How many pieces does the customer want in the whole wheel? How many cuts in each piece make that?': 'How many pieces in the whole wheel? How many cuts in each?',
  'Did every piece get cut the same way? Or did someone just add?': 'Was every piece cut the same way? Or did someone add?',
  'Are the pieces the same size? Is the count the same? Is one past half?': 'Same size pieces? Same count? Is one past half?',
  'Is a half of something small always more than a third of something big?': 'Half of a small wheel, or a third of a giant one?',
  '3 pieces became 6. 4 pieces became 8. The filling did not move.': '3 became 6. 4 became 8. The filling did not move.',
  'Each fourth is cut in 3. 3 × 3 = 9 filled, 4 × 3 = 12 in all.': 'Each fourth is cut in 3: 9 filled, 12 in all.',
  '2 of 4 pieces is the same amount as 1 of 2. Same spot, new name.': '2/4 is the same amount as 1/2. Same spot, new name.',
  '3/4 is filled. SPLIT will cut each piece in 2. What will the name be?': 'SPLIT halves each piece of 3/4. What is the new name?',
  'More pieces, not more pizza. The wheel rolls to the very same spot.': 'More pieces, not more pizza. It rolls to the same spot.',
  'After a SPLIT there are 6 filled pieces, not 3. Is there more pizza?': 'Now there are 6 filled pieces, not 3. Is there more pizza?',
  'Each third was cut in 4. 2 × 4 = 8. So 2/3 = 8/12.': 'Each third was cut in 4. So 2/3 = 8/12.',
  'Each half was cut in 5. 1 × 5 = 5. So 1/2 = 5/10.': 'Each half was cut in 5. So 1/2 = 5/10.',
  'Top times 6, bottom times 6. Every name on the tape is the same spot.': 'Top times 6, bottom times 6. Every name is the same spot.',
  '6/8 rolls to the same spot as 3/4. 4/5 rolls a little past it.': '6/8 rolls to the same spot as 3/4. 4/5 rolls past.',
  '4/6, 6/9, 8/12 and 2/3: four names, one spot. Fewer pieces means bigger pieces.': '4/6, 6/9, 8/12 and 2/3: four names, one spot.',
  'Tally says: \'2/3 = 11/12. Look: 3 + 9 = 12, so 2 + 9 = 11.\'': '2/3 = 11/12! I added 9 to the top and the bottom.',
  '11/12 rolls almost to 1. 2/3 stops far behind it. Not the same spot.': '11/12 rolls almost to 1. 2/3 stops far behind it.',
  '4/6 rolls past the half post. The other three all stop on it.': '4/6 rolls past the half post. The others stop on it.',
  'Three of these plates are one spot. Which is the odd one out?': 'Three plates are one spot. Which is the odd one out?',
  '3/8 < 7/12. No blade could make these pieces match, and you did not need one.': '3/8 < 7/12. You did not even need to SPLIT.',
  '5/6 > 3/4. Both are one piece short, but a sixth is a smaller piece to be missing.': '5/6 > 3/4. A missing sixth is smaller than a missing fourth.',
  'Fractions only compare when the whole is the same. Rolled out, the mini half is the shorter one.': 'Fractions only compare when the whole is the same size.',
  'Static holds 1/2 of a mini wheel. Bo holds 1/3 of the giant wheel. Static crackles: half beats a third!': 'Static: 1/2 of a mini wheel. Bo: 1/3 of a giant one.',
  'One plate holds 1/2 of a wheel and 1/4 of a wheel.': 'One plate holds 1/2 and 1/4 of a wheel.',
  'Static chopped Bo\'s wheel into sixths: 4/6. Bo wants thirds again. Keep slapping the SPLIT pad.': 'Static chopped Bo\'s wheel into sixths. Bo wants thirds again!',
};
// Lean: the instruction line for each choice card (≤ 8 words, verb first).
const LEAN_ASK = {
  predict: 'What will the new name be?', size: 'Is there more pizza now?', rename: 'Which number is missing?', pattern: 'Which name comes next?',
  match: 'Which plate has the same amount?', odd: 'Which plate does not belong?', critique: 'Is Tally right?',
  because: 'Which reason is always true?', whole: 'Who has more pizza?', add: 'What is the total?',
};
// Lean: the instruction line says the GOAL in plain words, never the keys (the key bar under the game shows what each key
// does; owner, Dec 4: "why duplicate that info?"). Guided first tickets add the one move; the glowing key shows which.
const LEAN_GUIDED = { 'Touch three wedges. Then SERVE.': 'fill three slices.', 'Keep three wedges filled. Slap the SPLIT pad once. Then SERVE.': 'split it once.' };
const titleCase = (w) => String(w || '').charAt(0) + String(w || '').slice(1).toLowerCase();

const GAME_CSS = `
.s25.ss-shell{background-color:${K.tint}}   /* the board round the bezel: the kit's calm glow (docs/design/13 §9b), no graph paper */
.ss-shell .s25-count{background:#fff;border:3px solid ${INK};box-shadow:0 3px 0 ${INK};color:${INK}}
.ss-shell .s25-count__l{color:${K.orangeDeep}}.ss-shell .s25-count__v{color:${INK}}
.ss-shell .s25-tool__glyph svg{display:block;filter:drop-shadow(0 2px 0 ${INK})}
.ss-shell .s25-view{background:#9be7ff}
.mmk.ss-on .mmk-caption{bottom:30px;max-width:min(330px,26%);font-family:var(--font-read);font-size:var(--type-s);background:#fff;color:${INK};border:3px solid ${INK};box-shadow:3px 3px 0 ${INK}}
.ss-fr{display:inline-flex;flex-direction:column;align-items:center;font-family:var(--font-shout);font-size:30px;line-height:.95;color:${INK}}
.ss-fr i{display:block;align-self:stretch;min-width:30px;height:4px;margin:3px 0 4px;border-radius:2px;background:${INK}}
.ss-fr.is-sm{font-size:20px}.ss-fr.is-sm i{height:3px;min-width:20px;margin:2px 0 3px}
.ss-fr.is-lg{font-size:40px}.ss-fr.is-lg i{height:5px}
.ss-fr b{font-weight:400}.ss-fr .is-q{display:inline-grid;place-items:center;min-width:34px;border-radius:8px;background:${K.banana};border:3px solid ${INK};padding:0 4px}
.ss-fi{display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;font-size:.74em;line-height:.92;font-weight:800;margin:0 2px}
.s25-bubble .ss-fi b,.ss-choice .ss-fi b{color:inherit}
.ss-fi i{display:block;align-self:stretch;height:2px;margin:1px 0;background:currentColor;border-radius:1px}.ss-fi b{font-weight:800}
.ss-tag{position:relative;display:flex;align-items:center;gap:8px;padding:12px 12px 6px 12px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};color:${INK}}
.ss-tag__who{position:absolute;top:-14px;left:10px;padding:1px 9px 2px;border-radius:999px;background:var(--who,${K.banana});border:3px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);line-height:1.1}
.ss-tag__nm{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${K.orangeDeep};max-width:70px;white-space:normal;line-height:1.05}
.ss-tag.is-pop{animation:ss-flip .42s ease-out}
.ss-tag.is-picked{box-shadow:4px 4px 0 ${INK},0 0 0 5px ${K.lime}}
@keyframes ss-flip{0%{transform:rotateX(90deg) scale(1.1)}60%{transform:rotateX(-12deg) scale(1.05)}100%{transform:none}}
.ss-chip{display:inline-flex;flex-direction:column;align-items:center;padding:2px 7px;border-radius:10px;background:${K.limeHi};border:3px solid ${INK};font-family:var(--font-read);font-weight:800;font-size:var(--type-xs);line-height:1.05}
.ss-chip i{display:block;align-self:stretch;height:2px;margin:2px 0;background:${INK}}
.ss-chip.is-glue{background:${K.bananaHi}}
.ss-ticket{position:absolute;left:12px;top:12px;display:flex;gap:10px;align-items:center;max-width:min(440px,36%);padding:8px 14px 10px 8px;border-radius:20px;background:#fff;border:4px solid ${INK};
  box-shadow:5px 5px 0 ${INK};font-family:var(--font-read);font-weight:600;font-size:var(--type-s);line-height:1.25;color:${INK};z-index:2}
.ss-ticket::before{content:'';position:absolute;left:-4px;right:-4px;top:-10px;height:12px;background:radial-gradient(circle at 8px 12px,transparent 7px,${INK} 7px,${INK} 9px,transparent 9px) 0 0/16px 12px repeat-x}
.ss-ticket.is-new{animation:ss-drop .45s cubic-bezier(.3,1.5,.6,1)}
@keyframes ss-drop{0%{transform:translateY(-90px)}100%{transform:none}}
.ss-ticket__who{flex:none;display:flex;flex-direction:column;align-items:center;gap:2px}
.ss-ticket__k{padding:0 8px 1px;border-radius:999px;background:${K.orange};border:2px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${INK}}
.ss-ticket__t{flex:1;min-width:0}.ss-ticket__f{flex:none;display:flex;flex-direction:column;align-items:center;gap:2px}.ss-ticket__name{font-family:var(--font-label);font-size:var(--type-xs);color:${K.orangeDeep};letter-spacing:var(--track-label)}
.ss-ava{display:grid;place-items:center;width:46px;height:46px;border-radius:50%;border:3px solid ${INK};background:var(--c);font-family:var(--font-shout);font-size:20px;color:${INK}}
.ss-say{position:absolute;right:12px;bottom:10px;max-width:min(390px,32%);z-index:2}
.ss-say .s25-bubble{font-size:var(--type-m);padding:16px 16px 11px;max-width:none}
.ss-tally .s25-bubble__who{background:${K.red};color:#fff}
.ss-static{max-width:250px;font-size:var(--type-s);padding:16px 12px 9px}.ss-static .s25-bubble__who{background:${K.gray};color:${INK}}
.ss-cust{max-width:200px;font-size:var(--type-s);padding:16px 12px 8px}.ss-cust .s25-bubble__who{background:${K.banana}}
.ss-tape{position:absolute;left:12px;bottom:8px;display:flex;align-items:center;gap:6px;min-width:120px;max-width:min(400px,30%);padding:19px 14px 6px;border-radius:6px 6px 16px 16px;background:#fff;
  border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};z-index:2;overflow:hidden}
.ss-tape::before{content:'NAME TAPE';position:absolute;left:10px;top:0;font-family:var(--font-label);font-size:var(--type-xs);line-height:1.1;letter-spacing:var(--track-label);color:${K.orangeDeep}}
.ss-tape .ss-fr{font-size:22px}.ss-tape .ss-fr i{height:3px;margin:2px 0 3px}
.ss-tape__eq{font-family:var(--font-shout);font-size:24px;color:${K.orangeShade}}
.ss-tape .is-new{animation:ss-print .4s ease-out}.ss-tape .is-hl{background:${K.limeHi};border-radius:8px;box-shadow:0 0 0 3px ${K.limeHi}}
.ss-tape__blank{display:inline-grid;place-items:center;width:38px;height:50px;border-radius:8px;border:3px dashed ${INK};font-family:var(--font-shout);font-size:24px;background:${K.bananaHi}}
@keyframes ss-print{0%{transform:translateX(30px);opacity:0}100%{transform:none;opacity:1}}
.ss-sign{display:grid;place-items:center;width:66px;height:66px;border-radius:16px;background:#fff;border:4px solid ${INK};box-shadow:0 5px 0 ${INK};font-family:var(--font-shout);font-size:40px;color:${INK}}
.ss-sign.is-pick{background:${K.limeHi};box-shadow:0 5px 0 ${INK},0 0 0 5px #fff,0 0 0 9px ${INK}}
.ss-sign.is-done{background:${K.banana};animation:ss-stamp .45s ease-out}
@keyframes ss-stamp{0%{transform:scale(1.7) rotate(-12deg)}60%{transform:scale(.9) rotate(4deg)}100%{transform:none}}
.ss-rl{padding:1px 8px 2px;border-radius:9px;background:#fff;border:3px solid ${INK};font-family:var(--font-shout);font-size:16px;color:${INK}}
.ss-rl.is-half{background:${K.banana}}
.ss-spot{padding:2px 8px 3px;border-radius:12px;background:#fff;border:3px solid ${INK};box-shadow:2px 2px 0 ${INK}}
.ss-spot .ss-fr{font-size:18px}.ss-spot .ss-fr i{height:3px;min-width:18px}
.ss-spot.is-a{background:${K.limeHi}}.ss-spot.is-b{background:#bff3d6}
.ss-board{padding:2px 16px 4px;border-radius:12px;background:#fff;border:4px solid ${INK};font-family:var(--font-shout);font-size:42px;line-height:1;color:${K.red};box-shadow:4px 4px 0 ${INK};animation:ss-stamp .5s ease-out}
.ss-choice{position:absolute;left:12px;right:12px;bottom:58px;margin:0 auto;width:max-content;max-width:calc(100% - 24px);display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px 18px 10px;
  border-radius:24px;background:#fff;border:5px solid ${INK};box-shadow:7px 7px 0 ${INK};animation:s25-pop .3s ease-out;z-index:3}
.ss-choice.is-raised{bottom:92px}
.ss-choice__kick{position:absolute;top:-17px;left:22px;padding:2px 12px 3px;border-radius:9px;background:${K.red};color:#fff;border:3px solid ${INK};transform:rotate(-3deg);font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label)}
.ss-choice__story{font-family:var(--font-read);font-weight:500;font-size:var(--type-s);color:#3d3654;text-align:center;max-width:760px}
.ss-choice__ask{font-family:var(--font-read);font-weight:700;font-size:var(--type-m);color:${INK};text-align:center;max-width:760px}
.ss-choice__tiles{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
.ss-choice.is-col .ss-choice__tiles{flex-direction:column;align-items:stretch;width:100%}
.ss-tile{position:relative;display:flex;align-items:center;justify-content:center;gap:10px;min-width:120px;padding:6px 16px;border-radius:18px;background:var(--c,#fff);border:4px solid ${INK};box-shadow:0 5px 0 ${INK};
  font-family:var(--font-read);font-weight:700;font-size:var(--type-m);color:${INK};text-align:center;transition:transform .12s}
.ss-choice.is-col .ss-tile{justify-content:flex-start;text-align:left;font-size:var(--type-s);padding:5px 14px}
.ss-tile.is-on{transform:translateY(-4px) scale(1.03);box-shadow:0 9px 0 ${INK},0 0 0 4px #fff,0 0 0 8px ${INK}}
.ss-tile.is-off{animation:ss-shake .35s ease-out}
.ss-tile.is-gone{opacity:.35}
.ss-tile.is-gone::after{content:'';position:absolute;left:4%;right:4%;top:46%;height:6px;border-radius:3px;background:${K.red};transform:rotate(-4deg)}
.ss-tile__n{flex:none;display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:#fff;border:3px solid ${INK};font-family:var(--font-key);font-size:13px}
.ss-choice__keys{display:flex;gap:8px;align-items:center;font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label);color:#5f5f6b}
@keyframes ss-shake{20%{transform:translateX(-8px)}40%{transform:translateX(7px)}60%{transform:translateX(-5px)}80%{transform:translateX(3px)}}
.ss-chalk{position:absolute;left:12px;top:12px;width:min(390px,34%);padding:12px 16px 14px;border-radius:20px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};
  font-family:var(--font-read);font-weight:600;font-size:var(--type-s);line-height:1.3;color:${INK};animation:s25-pop .3s ease-out;z-index:2}
.ss-chalk__k{display:inline-block;padding:1px 10px 2px;margin-bottom:4px;border-radius:8px;background:${K.red};color:#fff;border:2px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label)}
.ss-chalk__q{font-weight:700}.ss-chalk__q s{text-decoration:line-through 4px ${K.red}}
.ss-chalk__row{display:flex;align-items:center;gap:8px;margin:6px 0}
.ss-chalk__bar{position:relative;flex:1;height:18px;border-radius:9px;background:${K.whiteShade};border:3px solid ${INK};overflow:hidden}
.ss-chalk__bar i{position:absolute;left:0;top:0;bottom:0;width:0;background:${K.lime};transition:width 1.1s linear}
.ss-chalk__bar.is-b i{background:repeating-linear-gradient(135deg,${K.green} 0 7px,${K.greenHi} 7px 12px)}
.ss-chalk__bar::after{content:'';position:absolute;left:50%;top:-3px;bottom:-3px;width:3px;background:${K.bananaShade}}
.ss-chalk__res{margin-top:4px;font-weight:700}
.ss-chalk p{margin:3px 0}.ss-chalk p.is-new{animation:s25-pop .35s ease-out;background:${K.bananaHi};border-radius:8px}
.ss-setter{position:absolute;left:12px;top:12px;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 14px 10px;border-radius:20px;background:#fff;border:4px solid ${INK};
  box-shadow:5px 5px 0 ${INK};font-family:var(--font-read);font-size:var(--type-s);font-weight:600;color:${INK};max-width:270px;text-align:center;z-index:2}
.ss-setter__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${K.orangeDeep}}
.ss-rack{display:flex;gap:5px}.ss-rack span{padding:1px 6px;border-radius:8px;border:2px solid ${INK};font-family:var(--font-shout);font-size:15px}.ss-rack span.is-on{background:${K.lime}}
/* lean screen (docs/design/11): the choice box is only its tiles; the question is the instruction line */
.ss-shell.s25--full .ss-choice{left:var(--ss-tray-l,330px);right:14px;bottom:16px;margin:0 auto;max-width:calc(100% - var(--ss-tray-l,330px) - 28px);padding:14px 18px;gap:10px;box-shadow:6px 6px 0 ${INK}}
.ss-shell.s25--full .ss-choice.is-raised{bottom:176px}
.ss-shell.s25--full .ss-tile{padding:8px 18px}
.ss-shell.s25--full .ss-say{right:14px;bottom:14px;max-width:min(400px,33%)}
.s25-ask__t:has(.ss-fi){line-height:1.45}.s25-ask__t .ss-fi{font-size:.72em;line-height:.95;vertical-align:middle;margin:0 3px}
/* ── lean, embodied (docs/design/11 "fewer popups"): every piece of information is an object with a fixed home ── */
/* the order flag: a paper flag on a toothpick stuck in the plate's rim; its pole-side band is the owner's colour */
.ss-flag{position:relative;display:flex;align-items:flex-start;--who:#fff;pointer-events:none}
.ss-flag.is-L{flex-direction:row-reverse}
.ss-flag.is-low{align-items:stretch}.ss-flag.is-low .ss-flag__pole{height:auto;margin:-6px 0}.ss-flag.is-low .ss-flag__p{margin-top:0}
.ss-flag__pole{flex:none;width:7px;height:92px;border-radius:4px;background:linear-gradient(90deg,#f6dcae,#d9a866);border:2px solid ${INK};box-sizing:border-box}
.ss-flag__p{display:flex;align-items:center;gap:7px;margin-top:3px;padding:5px 11px 4px 9px;background:#fff;border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};color:${INK}}
.ss-flag.is-R .ss-flag__p,.ss-flag.is-B .ss-flag__p{margin-left:-2px;border-left:9px solid var(--who);border-radius:2px 12px 12px 2px}
.ss-flag.is-L .ss-flag__p{margin-right:-2px;border-right:9px solid var(--who);border-radius:12px 2px 2px 12px;flex-direction:row-reverse;padding:5px 9px 4px 11px}
.ss-flag .ss-fr{font-size:27px}.ss-flag .ss-fr i{height:4px;min-width:28px;margin:2px 0 3px}
.ss-flag__nm{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#4a4458;max-width:62px;line-height:1.05;white-space:normal}
.ss-flag.is-picked .ss-flag__p{box-shadow:3px 3px 0 ${INK},0 0 0 5px ${K.limeHi}}
.ss-flag.is-ghost .ss-flag__p{border-style:dashed;background:#fffaf0}
.ss-flag.is-pop{animation:ss-wave .5s ease-out}.ss-flag.is-L{transform-origin:100% 100%}.ss-flag.is-R,.ss-flag.is-B{transform-origin:0 100%}
@keyframes ss-wave{0%{transform:rotate(0)}30%{transform:rotate(-7deg)}60%{transform:rotate(4deg)}100%{transform:none}}
.ss-flag .ss-chip{font-size:14px;padding:1px 5px}
/* the compare sign: a little signboard on a post */
.ss-sign.is-post{width:58px;height:58px;border-radius:12px;font-size:36px;box-shadow:0 4px 0 ${INK}}
.ss-sign.is-flip{animation:ss-signflip .42s ease-out}
@keyframes ss-signflip{0%{transform:perspective(300px) rotateY(90deg)}100%{transform:none}}
/* Tally's chalkboard on its easel in the front-left corner (always there, blank when unused); Tally stands in front, beside it */
.ss-easel{position:absolute;left:16px;bottom:0;width:300px;height:var(--ez-h,268px);pointer-events:none;z-index:2}
.ss-easel__leg{position:absolute;bottom:-6px;width:13px;height:48px;border-radius:5px;background:linear-gradient(90deg,#d99a5a,#b0743a);border:3px solid ${INK};box-sizing:border-box}
.ss-easel__leg{left:34px;transform:rotate(8deg)}.ss-easel__leg.is-r{left:auto;right:76px;transform:rotate(-8deg)}
.ss-easel__leg.is-b{left:118px;height:40px;background:#9c6a36;transform:none;opacity:.9}
.ss-easel::after{content:'';position:absolute;left:10px;bottom:-12px;width:240px;height:26px;border-radius:50%;background:rgba(31,26,46,.16)}
.ss-easel .ss-board2{position:absolute;left:0;bottom:34px;z-index:1}
.ss-easel__tally{position:absolute;left:236px;bottom:-4px;width:132px;height:132px;z-index:3;transform-origin:50% 100%;animation:ss-idle 3.2s ease-in-out infinite}
.ss-easel__tally svg{display:block}
.ss-easel__tally.is-hop{animation:ss-hop .42s ease-out}.ss-easel__tally.is-squash{animation:ss-squash .3s ease-out}
.s25[data-motion=reduced] .ss-easel__tally{animation:none}
@keyframes ss-idle{0%,100%{transform:rotate(-1.5deg)}50%{transform:rotate(1.5deg) translateY(-2px)}}
@keyframes ss-hop{0%{transform:none}40%{transform:translateY(-22px) scale(.96,1.05)}100%{transform:none}}
@keyframes ss-squash{0%{transform:none}40%{transform:scale(1.07,.93)}100%{transform:none}}
.ss-easel .ss-say2{position:absolute;left:96px;bottom:calc(34px + var(--bd-h,184px) + 22px);z-index:3}
.ss-board2{position:relative;box-sizing:border-box;width:262px;height:var(--bd-h,184px);padding:10px 14px 12px;border-radius:12px;background:radial-gradient(ellipse at 30% 30%,#3c6152,#2a4639 70%);
  border:8px solid #c98a4b;box-shadow:0 0 0 3px ${INK},5px 6px 0 3px ${INK};color:#f7f4e8;font-family:var(--font-read);font-weight:600;font-size:17px;line-height:1.28;overflow:hidden}
.ss-board2::after{content:'';position:absolute;right:16px;bottom:5px;width:30px;height:7px;border-radius:3px;background:#fff;opacity:.85;transform:rotate(-8deg)}
.ss-board2.is-on::after{display:none}
.ss-board2:not(.is-on)::before{content:'';position:absolute;left:22px;right:60px;top:40%;height:26px;border-radius:50%;background:rgba(255,255,255,.06);transform:rotate(-4deg)}
.ss-board2.is-new{animation:ss-board .35s ease-out}
@keyframes ss-board{0%{transform:rotate(-1.5deg) scale(1.02)}100%{transform:none}}
.ss-board2__c{height:100%;display:flex;flex-direction:column;justify-content:center}
.ss-chalkw .ss-chalk__k{display:none}
.ss-chalkw .ss-fr{color:#fff}.ss-chalkw .ss-fr i{background:#fff}
.ss-chalkw .ss-fr.is-sm{font-size:19px}
.ss-chalkw .ss-chalk__q{font-weight:700;color:${K.bananaHi}}.ss-chalkw .ss-chalk__q s{text-decoration:line-through 4px #ff8fa3}
.ss-chalkw .ss-chalk__row{display:flex;align-items:center;gap:8px;margin:3px 0}
.ss-chalkw .ss-chalk__row svg{width:34px;height:34px;flex:none}
.ss-chalkw .ss-chalk__bar{position:relative;flex:1;height:16px;border-radius:8px;background:rgba(255,255,255,.08);border:2.5px solid rgba(255,255,255,.9);overflow:hidden}
.ss-chalkw .ss-chalk__bar i{position:absolute;left:0;top:0;bottom:0;width:0;background:${K.lime};transition:width 1.1s linear}
.ss-chalkw .ss-chalk__bar.is-b i{background:repeating-linear-gradient(135deg,${K.green} 0 7px,${K.greenHi} 7px 12px)}
.ss-chalkw .ss-chalk__bar::after{content:'';position:absolute;left:50%;top:-3px;bottom:-3px;width:3px;background:${K.banana}}
.ss-chalkw .ss-chalk__res{margin-top:3px;font-weight:600}
.ss-chalkw p{margin:2px 0}.ss-chalkw p.is-new{animation:s25-pop .35s ease-out;color:${K.bananaHi}}
/* the name tape, laid along the front edge of the counter */
.ss-tape.is-laid{position:relative;left:auto;bottom:auto;box-sizing:border-box;width:300px;max-width:none;min-width:0;height:56px;padding:3px 14px;justify-content:center;gap:6px;
  border-radius:3px;background:#fffdf3;border:3px solid ${INK};border-left:10px solid var(--who,#fff);box-shadow:0 3px 0 ${INK};transform:rotate(-.5deg);transition:opacity .2s}
.ss-tape.is-laid::before{content:none}
.ss-tape.is-laid .ss-fr{font-size:20px}
.ss-tape.is-laid.is-empty{opacity:.5;border-style:dashed;border-left-width:3px;background:#fff8ec}
/* talk balloons: a tail that points at the speaker (it stays on them when the balloon slides back inside the view) */
.ss-bal{overflow:visible}
.ss-bal::before,.ss-bal::after{content:'';position:absolute;pointer-events:none}
.ss-bal::before{bottom:-23px;width:26px;height:22px;background:${INK}}
.ss-bal::after{bottom:-15px;width:17px;height:16px;background:#fff}
.ss-bal--bl::before{left:calc(20px + var(--tail,0px));clip-path:polygon(0 0,100% 0,0 100%)}
.ss-bal--bl::after{left:calc(24px + var(--tail,0px));clip-path:polygon(0 0,100% 0,0 100%)}
.ss-bal--br::before{right:calc(20px - var(--tail,0px));clip-path:polygon(0 0,100% 0,100% 100%)}
.ss-bal--br::after{right:calc(24px - var(--tail,0px));clip-path:polygon(0 0,100% 0,100% 100%)}
.ss-bal--b::before{left:calc(50% - 13px + var(--tail,0px));clip-path:polygon(0 0,100% 0,50% 100%)}
.ss-bal--b::after{left:calc(50% - 8px + var(--tail,0px));clip-path:polygon(0 0,100% 0,50% 100%)}
.ss-bal--r::before{right:-23px;top:50%;margin-top:-13px;width:22px;height:26px;bottom:auto;clip-path:polygon(0 0,100% 50%,0 100%)}
.ss-bal--r::after{right:-14px;top:50%;margin-top:-8px;width:15px;height:16px;bottom:auto;clip-path:polygon(0 0,100% 50%,0 100%)}
.ss-bal--l::before{left:-23px;top:50%;margin-top:-13px;width:22px;height:26px;bottom:auto;clip-path:polygon(100% 0,0 50%,100% 100%)}
.ss-bal--l::after{left:-14px;top:50%;margin-top:-8px;width:15px;height:16px;bottom:auto;clip-path:polygon(100% 0,0 50%,100% 100%)}
.ss-say2 .s25-bubble{width:max-content;max-width:232px;font-size:var(--type-s);padding:15px 16px 11px}
.ss-shell.s25--full .ss-cust,.ss-shell.s25--full .ss-static{max-width:230px}
/* key bar pictures (what the arrow does) */
.ss-kpic{flex:none;display:inline-grid;place-items:center;line-height:0}.ss-kpic[hidden]{display:none}
.ss-kpic svg{display:block;width:34px;height:34px;filter:drop-shadow(0 2px 0 ${INK})}
.ss-kpic svg[width="46"]{width:46px;height:30px}
@media (max-width:1150px){
  .ss-easel{--bd-h:166px;width:270px}.ss-easel .ss-board2{width:236px}.ss-easel__leg.is-r{right:62px}
  .ss-easel__tally{left:212px;width:112px;height:112px;bottom:-4px}.ss-easel__tally svg{width:112px;height:112px}
  .ss-flag .ss-fr{font-size:26px}.ss-flag__nm{max-width:58px}.ss-flag__pole{height:86px}
  .ss-say2 .s25-bubble{max-width:240px}.ss-shell.s25--full .ss-cust,.ss-shell.s25--full .ss-static{max-width:190px}
}
/* the sound caption: one fixed slot, the bottom-right corner of the play area */
.mmk.ss-on[data-ui=lean] .mmk-caption{left:auto;right:var(--ss-cap-r,40px);bottom:var(--ss-cap-b,110px);transform:none;max-width:300px;font-family:var(--font-read);font-size:var(--type-s);text-align:left}
.mmk.ss-on.ss-choosing .mmk-caption{opacity:0!important}
@media (max-width:1150px){
  .ss-say .s25-bubble{font-size:var(--type-s)}.ss-fr{font-size:26px}.ss-tape{max-width:min(380px,38%)}
  .ss-say{max-width:min(330px,31%)}.ss-tile{font-size:var(--type-s)}
}
/* show less (docs/design/12), lean: the tail says who talks, so no name tags on the balloons; the choice is only its
   tiles (no box, no numbers), right of Tally so her face stays clear; while the scene acts the keys only dim */
.ss-shell .ss-bal .s25-bubble__who{display:none}
.ss-shell .s25-bubble.ss-bal{padding-top:11px}
.ss-shell .s25-rail.ss-wait .s25-tool.is-off{filter:none;border-style:solid;opacity:.6}
.ss-shell.s25--full{--ss-tray-l:404px}
.ss-shell.s25--full .ss-choice{background:none;border:0;box-shadow:none;padding:0 0 4px}
.ss-shell.s25--full .ss-choice.is-col .ss-tile{font-size:var(--type-s)}
.ss-shell.s25--full .ss-tile__n{display:none}
@media (max-width:1150px){ .ss-shell.s25--full{--ss-tray-l:352px} }
`;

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
  if (!(Array.isArray(C.levels) && C.levels.length && C.levels[0].items)) C.levels = FALLBACK.levels;
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, C.captions || {});
  const hintsCfg = C.hints || {};
  const names = Object.assign({}, FALLBACK.names, C.names || {});
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const MINI = (C.roll && C.roll.mini) || 0.5;
  const levels = C.levels;
  const isRemix = ctx.mode === 'remix';
  const params = new URLSearchParams(window.location.search);
  const useTrim = !params.get('all') && C.levels !== FALLBACK.levels;
  const rm = () => !!kit.reducedMotion;
  const ts = () => (kit.settings && kit.settings.timeScale) || 1;
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const frH = (f, cls = '') => `<span class="ss-fr ${cls}"><b>${f[0]}</b><i></i><b>${f[1]}</b></span>`;
  const fracify = (s) => esc(s).replace(/(\d+)\/(\d+)/g, (m, a, b) => `<span class="ss-fi"><b>${a}</b><i></i><b>${b}</b></span>`);
  const fs = (f) => `${f[0]}/${f[1]}`;
  const pieceName = (d, many = true) => { const n = names[d] || names[String(d)]; return n ? n[many ? 1 : 0] : `${d}ths`; };
  const LEAN = kit.ui === 'lean';                       // the lean screen (?ui=lean, docs/design/11)
  const lean = (t) => (LEAN ? leanLine(t, LEAN_SAY) : t);
  const L = (key, o) => fill(lean(lines[key] || LINES[key] || ''), o || {});

  // ── stage ──
  const RAIL = [
    { key: 'up', label: 'TOP', color: K.banana }, { key: 'right', label: 'RIGHT', color: K.banana },
    { key: 'down', label: 'BOTTOM', color: K.banana }, { key: 'left', label: 'LEFT', color: K.banana },
    { key: 'space', label: 'SPLIT', color: K.red }, { key: 'click', label: 'SERVE', color: K.limeUi },
  ];
  const S = createStage25d(root, kit, {
    frame: K.orange, frameDark: K.orangeDeep, frameInk: INK,     // math = orange clip (brand.css --path-math)
    label: 'The midway pizza stand in Angle Park: a giant round pizza cut into four wedges on an orange counter, a split blade above it, and a white rail from 0 to 1 along the front',
    rail: RAIL,
    scanKeys: () => scanKeys(),
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    hud: [{ id: 'served', label: 'SERVED', value: 0 }, { id: 'first', label: 'FIRST TRY', value: 0 }, { id: 'why', label: 'REASONS', value: 0 }],
    camera: LEAN ? LEAN_CAM : { fov: 24, tilt: 42, target: [0, 1.0, 3.1], fit: [31, 15.6], sway: 0.15 },
    sky: ['#39c8ff', '#9be7ff', '#d8f6ff'],        // ground: the kit's calm math mat (the district tint with a soft glow)
    say: (t) => say(t, 'puzzled'),
    lean: true,                                    // no face on the instruction line: Tally already stands in the scene (owner, Dec 4: one face, one place)
  });
  const TH = TALLY_HOME, SH = S.lean ? STATIC_LEAN : STATIC_HOME;
  const T = S.THREE;
  // Juice limits (docs §4 classroom-calm rules): shake ≤ 4 px, at most once per 500 ms, never on a wrong answer;
  // hit-stop 40–80 ms on successes only, off with "Less motion" and "Slower".
  let lastShake = -9;
  const shout = (...a) => { if (!S.lean) S.shout(...a); };   // lean (docs/design/12): no word shouts; the flag, the sign and the rail say it
  const shake = (px) => { if (S.time - lastShake < 0.5) return; lastShake = S.time; S.bump(Math.min(4, px)); };
  const hitStop = (ms) => { if (!S.reducedMotion && !(kit.settings && kit.settings.slower)) S.hitPause(Math.max(40, Math.min(80, ms))); };
  const voice = makeVoice(sfx);
  S.shell.classList.add('ss-shell');
  if (kit.el) kit.el.classList.add('ss-on');
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  // the four wedge pads on the rail are drawn as the four quarters of a little plate (the rail is a picture of the controller)
  const plateGlyph = (q) => {
    const arc = (k) => { const a0 = (-135 + k * 90) * Math.PI / 180, a1 = a0 + Math.PI / 2, r = 13; return `M17 17L${(17 + r * Math.cos(a0)).toFixed(1)} ${(17 + r * Math.sin(a0)).toFixed(1)}A${r} ${r} 0 0 1 ${(17 + r * Math.cos(a1)).toFixed(1)} ${(17 + r * Math.sin(a1)).toFixed(1)}Z`; };
    return `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true"><circle cx="17" cy="17" r="15.5" fill="#fff" stroke="${INK}" stroke-width="2.5"/>${[0, 1, 2, 3].map((k) => `<path d="${arc(k)}" fill="${k === q ? K.orange : '#fff'}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`).join('')}</svg>`;
  };
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  if (!S.lean) WEDGE_KEYS.forEach((k, q) => { const b = railBtn(k); const g = b && b.querySelector('.s25-tool__glyph'); if (g) { g.innerHTML = plateGlyph(q); g.classList.remove('is-word'); } });

  // ── Angle Park at noon: the kit's calm ground, skate ramps, the kit's trees, bunting ──
  // lean (show less, docs/design/12): no ramps, trees or bunting behind the stand; they crowded the edges of the pizza
  S.backdrop({ hills: [K.lime, K.green, K.limeHi, K.greenHi], clouds: 4, trees: LEAN ? false : [[-19, -11], [-28, -14], [19, -11], [29, -14]],
    ramps: LEAN ? [] : [{ x: -22, z: -13, ry: 0.35, color: K.orange, h: 3.4, w: 7 }, { x: 23, z: -13.5, ry: Math.PI - 0.35, color: K.banana, h: 3.8, w: 7 },
      { x: -7, z: -17, ry: 0, color: K.orangeHi, h: 3, w: 9 }, { x: 9, z: -16.5, ry: Math.PI, color: K.red, h: 2.8, w: 7 }] });
  // the stand: counter, front face, awning, poles
  const CX = 12.6, CZ0 = -5.6, CZ1 = 9.7;
  S.box(CX * 2, PY, CZ1 - CZ0, { color: K.orange, at: [0, PY / 2, (CZ0 + CZ1) / 2] });
  S.mat2d(CX * 2 - 0.2, CZ1 - CZ0 - 0.2, (g, w, hh) => {
    quietMat(g, w, hh, 20, { base: K.orangeHi, trace: '#ffb07a', seed: 3 });
  }, { at: [0, PY + 0.01, (CZ0 + CZ1) / 2], px: 20 });
  S.mat2d(CX * 2, PY, (g, w, hh) => { const n = 26; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? K.orange : K.orangeShade; g.fillRect((i * w) / n, 0, w / n + 1, hh); } g.fillStyle = INK; g.fillRect(0, 0, w, hh * 0.12); }, { at: [0, PY / 2, CZ1 + 0.01], upright: true, px: 24 });
  S.box(CX * 2 + 0.3, 0.22, 0.5, { color: K.white, at: [0, PY + 0.06, CZ1], r: 0.08 });
  for (const sx of [-CX, CX]) {
    S.box(0.6, 8.6, 0.6, { color: K.white, at: [sx, 4.3, CZ0 - 0.6], r: 0.12 });
    for (let k = 0; k < 4; k++) S.box(0.66, 0.5, 0.66, { color: K.red, at: [sx, 1.6 + k * 2, CZ0 - 0.6] });
  }
  S.box(CX * 2 + 0.6, 0.5, 0.6, { color: K.orangeDeep, at: [0, 8.4, CZ0 - 0.6], r: 0.1 });
  const awn = S.instanced(S.geo.box(1.42, 1.5, 0.3, 0.05), S.mat('#ffffff'), 18, { colors: true });
  for (let i = 0; i < 18; i++) awn.set(i, -12.1 + i * 1.42, 7.55, CZ0 - 0.3, 1, 1, 1, 0, i % 2 ? K.white : K.orange, -0.35, 0);
  awn.count(18); awn.commit();
  // bunting between the poles and the trees (alive at idle)
  const flags = S.instanced(S.geo.cone(0.42, 0.9, 3), S.mat('#ffffff'), 40, { colors: true });
  const strings = [[[-26, 5.2, -9], [-12.6, 8.0, -6]], [[12.6, 8.0, -6], [26, 5.2, -9]]];
  function stepBunting(t) {
    if (LEAN) { if (!flags.off) { flags.off = true; flags.count(0); flags.commit(); } return; }
    let n = 0;
    strings.forEach(([a, b], si) => { for (let k = 1; k < 12; k++) { const u = k / 12, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u - Math.sin(Math.PI * u) * 1.4, z = a[2] + (b[2] - a[2]) * u; flags.set(n++, x, y - 0.45, z, 1, 1, 0.25, rm() ? 0 : Math.sin(t * 2.4 + k) * 0.25, CLIPS[(k + si) % 6], Math.PI, 0); } });
    flags.count(n); flags.commit();
  }
  // the name-tape printer (left back) and the ticket rack (right back, Static's perch)
  S.box(1.9, 1.3, 1.4, { r: 0.18, color: K.gray, at: [11.7, PY + 0.65, -3.2] });
  S.box(1.5, 0.12, 0.5, { color: K.white, at: [11.7, PY + 1.36, -2.7], r: 0.04 });
  const tapeCurl = S.box(0.5, 0.06, 1.6, { color: K.white, at: [11.7, PY + 0.75, -2.0] }); tapeCurl.rotation.x = 0.7;
  if (!LEAN) {   // lean: the order is the instruction line, so the empty ticket rack goes
    S.cyl(0.12, 0.12, 2.4, { color: K.grayShade, at: [-10.5, PY + 1.2, -2.6], seg: 8 });
    S.box(2.4, 0.16, 0.16, { color: K.grayShade, at: [-10.5, PY + 2.3, -2.6] });
    for (let k = 0; k < 3; k++) S.box(0.62, 0.8, 0.04, { color: K.white, at: [-11.3 + k * 0.8, PY + 1.82, -2.5] });
  }

  // ── the rails: white boards, gray traces, 0 and 1 posts (orange), the half post (banana) ──
  for (const ln of ['A', 'B']) {
    S.box(RAIL_L + 1.0, 0.14, 0.8, { color: K.white, at: [0, PY + 0.07, LANE[ln]], r: 0.05 });
    S.box(RAIL_L, 0.02, 0.07, { color: K.gray, at: [0, PY + 0.15, LANE[ln] + 0.3] });
    for (const x of [RX0, RX0 + RAIL_L]) S.cyl(0.16, 0.16, 0.9, { color: K.orange, at: [x, PY + 0.45, LANE[ln] + 0.3], seg: 8 });
    S.cyl(0.12, 0.12, 0.7, { color: K.bananaShade, at: [0, PY + 0.35, LANE[ln] + 0.3], seg: 8 });
  }
  const halfTops = S.instanced(S.geo.sphere(0.24, 10), S.mat(K.banana), 2);
  const paintBar = S.instanced(S.geo.box(1, 0.06, 1), S.mat('#ffffff'), 8, { colors: true });
  const paintHatch = S.instanced(S.geo.box(0.09, 0.07, 0.36), S.mat(K.white), 160);
  const paintTick = S.instanced(S.geo.box(0.07, 0.09, 0.5), S.mat(INK), 80);

  // ── wheels: plates, an ink groove disc, and pieces (one sector geometry per piece count) ──
  const sectorGeo = new Map();
  function geoFor(N) {
    if (sectorGeo.has(N)) return sectorGeo.get(N);
    let g;
    if (N === 1) { g = new T.CylinderGeometry(R * 0.965, R * 0.965, 1, 40); g.translate(0, 0.5, 0); }
    else {
      const half = Math.PI / N, d = Math.min(0.5, 0.07 / Math.sin(half)), r = R * 0.965 - d;
      const s = new T.Shape();
      const a0 = Math.PI / 2 - half, a1 = Math.PI / 2 + half;
      s.moveTo(0, d); s.lineTo(r * Math.cos(a0), d + r * Math.sin(a0));
      s.absarc(0, d, r, a0, a1, false); s.lineTo(0, d);
      g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: Math.max(3, Math.ceil(24 / N)) });
      g.rotateX(-Math.PI / 2); g.computeVertexNormals();
    }
    sectorGeo.set(N, g);
    return g;
  }
  const pieceMeshes = new Map();
  function pieceMesh(N) {
    let m = pieceMeshes.get(N);
    if (!m) { m = S.instanced(geoFor(N), S.mat('#ffffff'), 80, { colors: true }); pieceMeshes.set(N, m); m.n = 0; }
    return m;
  }
  const tops = S.instanced(S.geo.sphere(0.17, 6), S.mat('#ffffff'), 150, { colors: true });
  const ring = new T.Mesh(new T.TorusGeometry(R + 0.55, LEAN ? 0.2 : 0.16, 6, 44), S.mat(LEAN ? K.white : K.lime)); ring.rotation.x = Math.PI / 2; ring.visible = false; S.scene.add(ring);
  const rimGeo = LEAN ? new T.TorusGeometry(R + 0.3, 0.17, 6, 44) : null;
  const WHEELS = [0, 1, 2].map((i) => {
    const g = S.group();
    S.cyl(R + 0.45, R + 0.35, 0.16, { color: K.white, parent: g, at: [0, 0.08, 0], seg: 40 });
    S.cyl(R + 0.47, R + 0.47, 0.05, { color: K.whiteDeep, parent: g, at: [0, 0.18, 0], seg: 40 });
    S.cyl(R * 0.975, R * 0.975, 0.08, { color: INK, parent: g, at: [0, 0.2, 0], seg: 40 });
    // lean: the plate's rim is painted in its owner's colour (Pip green, Bo banana): ownership without a name card
    let rim = null;
    if (LEAN) { rim = new T.Mesh(rimGeo, S.mat(K.white)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.19; g.add(rim); }
    g.visible = false;
    return { i, g, rim, on: false, b: 4, fill: new Set(), n: 1, size: 1, x: 0, z: HOME_Z, hx: 0, hz: HOME_Z, psi: 0, lift: 0, pop: 0, sq: 0, slot: [], slotT: [], h: [], N: 0,
      who: 'YOU', kind: 'kid', tape: [], tag: null, hideTag: false, served: false };
  });
  const nm = (w) => [w.fill.size * w.n, w.b * w.n];
  const baseOf = (w) => [w.fill.size, w.b];
  // ── characters ──
  const tally = S.sprite({ cast: 'tally', mood: 'happy', height: 4.4, at: TH });
  let tallyDom = null;
  if (LEAN) {
    // lean: Tally stands by her chalkboard in the front-left corner (a page-drawn prop, so she lines up with the board at
    // every size); the 3D sprite behind the counter is not used. Her moods, hops and squashes drive the drawn Tally.
    tally.obj.visible = false;
    const setM = tally.setMood, hopM = tally.hop, sqM = tally.squash;
    const draw = (m) => { if (tallyDom && tallyDom.dataset.m !== m) { tallyDom.dataset.m = m; tallyDom.innerHTML = portrait('tally', m, { size: 132, bg: false, clip: false }); } };
    const bounce = (cls) => { if (!tallyDom || rm()) return; tallyDom.classList.remove('is-hop', 'is-squash'); void tallyDom.offsetWidth; tallyDom.classList.add(cls); };
    tally.setMood = (m) => { setM.call(tally, m); draw(m || 'happy'); return tally; };
    tally.hop = (...a) => { hopM.apply(tally, a); bounce('is-hop'); return tally; };
    tally.squash = (...a) => { sqM.apply(tally, a); bounce('is-squash'); return tally; };
    tally.drawDom = draw;
  } else S.blob(tally.obj, { r: 0.9 });
  const stat = S.sprite({ cast: 'static', mood: 'happy', height: 1.5, at: SH });
  S.blob(stat.obj, { r: 0.55 });
  const SP = { x: SH[0], y: SH[1], z: SH[2], busy: false };
  function drawKid(g, W, H, mood, o) {
    const cx = W / 2, s = W / 256;
    g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 6 * s;
    const blob = (x, y, w, h, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.fill(); g.stroke(); };
    g.fillStyle = o.pants; g.beginPath(); g.roundRect(cx - 44 * s, H - 120 * s, 36 * s, 96 * s, 14 * s); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(cx + 8 * s, H - 120 * s, 36 * s, 96 * s, 14 * s); g.fill(); g.stroke();
    blob(cx - 30 * s, H - 22 * s, 30 * s, 14 * s, '#ffffff'); blob(cx + 30 * s, H - 22 * s, 30 * s, 14 * s, '#ffffff');
    g.fillStyle = o.shirt; g.beginPath(); g.roundRect(cx - 60 * s, H - 222 * s, 120 * s, 118 * s, 40 * s); g.fill(); g.stroke();
    blob(cx - 66 * s, H - 160 * s, 18 * s, 40 * s, o.shirt); blob(cx + 66 * s, H - 160 * s, 18 * s, 40 * s, o.shirt);
    blob(cx, H - 268 * s, 58 * s, 56 * s, o.skin);
    g.fillStyle = o.hair; g.beginPath(); g.ellipse(cx, H - 296 * s, 60 * s, 34 * s, 0, Math.PI, 2 * Math.PI); g.fill(); g.stroke();
    if (o.cap) { g.fillStyle = o.cap; g.beginPath(); g.ellipse(cx, H - 304 * s, 58 * s, 30 * s, 0, Math.PI, 2 * Math.PI); g.fill(); g.stroke(); g.beginPath(); g.roundRect(cx - 4 * s, H - 312 * s, 76 * s, 16 * s, 8 * s); g.fill(); g.stroke(); }
    const ey = H - 268 * s, wide = mood === 'surprised' ? 1.35 : 1;
    for (const ex of [-20, 20]) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(cx + ex * s, ey, 11 * s * wide, 13 * s * wide, 0, 0, 7); g.fill(); g.lineWidth = 4 * s; g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(cx + ex * s + 2 * s, ey + 2 * s, 6 * s, 0, 7); g.fill(); }
    g.lineWidth = 5 * s; g.beginPath();
    if (mood === 'surprised') { g.fillStyle = INK; g.ellipse(cx, ey + 30 * s, 9 * s, 12 * s, 0, 0, 7); g.fill(); }
    else if (mood === 'puzzled') { g.moveTo(cx - 16 * s, ey + 32 * s); g.lineTo(cx + 16 * s, ey + 26 * s); g.stroke(); g.beginPath(); g.moveTo(cx + 8 * s, ey - 26 * s); g.lineTo(cx + 30 * s, ey - 20 * s); g.stroke(); }
    else { g.arc(cx, ey + 18 * s, 18 * s, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
    g.fillStyle = 'rgba(232,17,45,.3)'; g.beginPath(); g.ellipse(cx - 36 * s, ey + 18 * s, 9 * s, 6 * s, 0, 0, 7); g.ellipse(cx + 36 * s, ey + 18 * s, 9 * s, 6 * s, 0, 0, 7); g.fill();
    // the plate they hold up: white, with a golden wedge
    g.lineWidth = 5 * s; const px = cx + o.plateSide * 70 * s, py = H - 178 * s;
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(px, py, 46 * s, 20 * s, 0, 0, 7); g.fill(); g.stroke();
    if (o.rim) { g.fillStyle = o.rim; g.beginPath(); g.ellipse(px, py, 46 * s, 20 * s, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(px, py, 34 * s, 13 * s, 0, 0, 7); g.fill(); g.lineWidth = 3 * s; g.stroke(); g.lineWidth = 5 * s; }
    g.fillStyle = K.banana; g.beginPath(); g.moveTo(px, py); g.ellipse(px, py, 34 * s, 13 * s, 0, Math.PI, 1.5 * Math.PI + 0.9); g.closePath(); g.fill(); g.stroke();
  }
  const LOOKS = {
    PIP: { shirt: K.lime, pants: K.greenDeep, skin: '#c98a5e', hair: '#3a2416', cap: K.orange, plateSide: 1 },
    BO: { shirt: K.banana, pants: K.red, skin: '#8d5a3b', hair: INK, plateSide: -1 },
    DOT: { shirt: K.white, pants: K.orangeShade, skin: '#f2c19a', hair: K.red, cap: K.red, plateSide: 1 },
  };
  // the owner colours (lean): each child's shirt, their plate's rim, their flag and the plate they hold up all match
  const WHO_COL = { YOU: K.white, PIP: K.lime, BO: K.banana, DOT: K.red, STATIC: K.gray, TICKET: K.orangeHi };
  if (LEAN) for (const who of ['PIP', 'BO', 'DOT']) LOOKS[who].rim = WHO_COL[who];
  const kids = {};
  for (const [who, at] of [['PIP', LEAN ? PIP_LEAN : PIP_AT], ['BO', LEAN ? BO_LEAN : BO_AT], ['DOT', DOT_AT]]) {
    const spr = S.sprite({ w: 256, h2: 352, height: who === 'DOT' ? 3.2 : 3.6, at, draw: (g, W, H, mood) => drawKid(g, W, H, mood, LOOKS[who]) });
    S.blob(spr.obj, { r: 0.8 });
    kids[who] = { spr, at, x: at[0], tx: at[0] };
  }
  kids.DOT.spr.obj.visible = false;
  // the split blade: a silver cleaver with a red handle, hanging over the picked wheel
  const bladeG = S.group({ at: [0, PY + 4.7, HOME_Z] });
  S.box(2.5, 1.4, 0.18, { color: K.silver, parent: bladeG, at: [0, 0, 0], r: 0.06 });
  S.box(2.5, 0.2, 0.22, { color: INK, parent: bladeG, at: [0, -0.72, 0] });
  S.cyl(0.22, 0.22, 0.24, { color: K.whiteDeep, parent: bladeG, at: [0.7, 0.25, 0.1], seg: 10 }).rotation.x = Math.PI / 2;
  S.box(1.7, 0.42, 0.42, { color: K.red, parent: bladeG, at: [-2.05, 0.4, 0], r: 0.16 });
  S.cyl(0.05, 0.05, 3.0, { color: K.grayShade, parent: bladeG, at: [0, 2.2, 0], seg: 6 });
  const BL = { x: 0, z: HOME_Z, drop: 0, shake: 0, on: false };
  // Tally's tie sign (appears at the first tie)
  const signG = S.group({ at: [-3.4, 6.0, CZ0 - 0.6] });
  S.box(2.6, 1.5, 0.22, { color: K.white, parent: signG, r: 0.1 });
  S.box(0.12, 1.6, 0.12, { color: K.grayShade, parent: signG, at: [-0.9, 1.4, 0] }); S.box(0.12, 1.6, 0.12, { color: K.grayShade, parent: signG, at: [0.9, 1.4, 0] });
  signG.visible = false;

  // ── DOM ──
  const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; };
  const ticketEl = mk('ss-ticket', '<div class="ss-ticket__who"></div><div class="ss-ticket__t"></div><div class="ss-ticket__f"></div>');
  const ticketWho = ticketEl.children[0], ticketT = ticketEl.children[1], ticketF = ticketEl.children[2];
  ticketEl.style.display = 'none';
  const sayWrap = mk('ss-say', '<div class="s25-bubble ss-tally"><span class="s25-bubble__who">TALLY</span><span class="ss-say__t"></span></div>');
  const bubble = sayWrap.firstChild, sayT = sayWrap.querySelector('.ss-say__t');
  sayWrap.style.display = 'none';
  const tapeEl = mk('ss-tape'); tapeEl.style.display = 'none';
  S.view.append(ticketEl, sayWrap, tapeEl);
  const _v = new T.Vector3();
  const V = (x, y, z) => _v.set(x, y, z);
  const SG = { atRail: false };
  for (const w of WHEELS) {
    if (S.lean) {
      // Lean, embodied: an order flag on a toothpick stuck in the plate's rim (there is no counter between a plate and
      // its rail: the rim touches rail A). The toothpick sits on the outer side of the plate, the flag opens away from
      // the pizza, and it rides along when the plate rolls to the rail and back. On the back row its pole is tall (the
      // flag stands above the rail's 0 and 1); in the front lane the flag slides down its pole to sit beside the plate,
      // between the two rails. At the rail the clip moves round to the side that keeps the compare sign clear.
      const o = { anchor: 'bottom-right', offset: [0, 0] };
      w.flagSide = 'L';
      const flagEl = mk('ss-flag');
      w.tag = S.pin(flagEl, () => {
        const r = (R + 0.42) * w.size, low = w.z > LANE.A || (SG.rolling && SG.atRail);   // the flag dips while the plates roll
        const rs = SG.atRail && w.railSide, side = rs === 'B' || (!rs && low) ? (w.x + r + 4.6 > 15.5 ? 'L' : 'R') : rs || w.flagSide;
        const cls = `${side}${low ? 'l' : ''}`;
        if (w.flagCls !== cls) { w.flagCls = cls; const c = flagEl.classList; c.remove('is-L', 'is-R', 'is-B'); c.add(`is-${side}`); c.toggle('is-low', low); }
        o.anchor = low ? (side === 'L' ? 'right' : 'left') : side === 'L' ? 'bottom-right' : 'bottom-left';
        if (low) return V(w.x + (side === 'L' ? -r : r), PY + 0.2, w.z + 0.5 * w.size);
        if (side === 'B') return V(w.x, PY + 0.2, w.z - r);
        return V(w.x + (side === 'L' ? -r : r), PY + 0.2, w.z);
      }, o);
      w.tag.show(false);
      continue;
    }
    // At home the tag rides behind the wheel. On the front rail (lane B) that spot is the back wheel and its rail, so
    // the tag moves beside the wheel's left rim instead, over the empty counter the wheel just rolled across (QA4 P1-2).
    const o = { anchor: 'bottom', offset: [0, -4] };
    w.tag = S.pin(mk('ss-tag'), () => {
      const inB = w.z > laneWheelZ('A', MINI) + 0.3;   // headed for, on, or coming back from lane B
      const side = inB && (SG.atRail || w.hz < LANE.A);
      o.anchor = side ? 'right' : 'bottom'; o.offset = side ? [-10, 0] : [0, -4];
      if (side) return V(w.x - R * w.size, PY + 0.3, w.z);
      // on lane A the landing chip sits on the wheel's front edge: a mini wheel's tag lifts clear of it
      const tz = w.z - R * 0.62 * w.size;
      return V(w.x + (w.hx < -1 ? -1 : 1) * R * 0.78 * w.size, PY + 0.3, SG.atRail ? Math.min(tz, LANE.A - 4.2) : tz);
    }, o);
    w.tag.show(false);
  }
  // lean: the compare sign is a little signboard on a post at the back of the counter between the plates, always there
  const signPin = S.lean
    ? S.pin(mk('ss-sign is-post', '?'), () => V(SIGN_AT[0], SIGN_AT[1] + 1.3, SIGN_AT[2]), { anchor: 'bottom' })
    : S.pin(mk('ss-sign', '?'), () => (SG.atRail ? V(RX0 + RAIL_L + 1.9, PY + 0.3, (LANE.A + LANE.B) / 2) : V(0, PY + 0.6, HOME_Z + 0.6)), { anchor: 'center' });
  signPin.show(false);
  const signEl = signPin.inner;
  // lean: Tally's chalkboard on its easel (a fixed object in the scene, blank when unused) and the name tape laid
  // along the front edge of the counter (dim when empty)
  let boardEl = null, tapePin = null, signPost = null;
  if (S.lean) {
    signPost = S.cyl(0.13, 0.13, 1.3, { color: K.grayShade, at: [SIGN_AT[0], SIGN_AT[1] + 0.65, SIGN_AT[2]], seg: 8 });
    signPost.visible = false;
    const easel = mk('ss-easel', '<i class="ss-easel__leg"></i><i class="ss-easel__leg is-r"></i><i class="ss-easel__leg is-b"></i><div class="ss-board2"><div class="ss-board2__c"></div></div><div class="ss-easel__tally"></div>');
    S.view.appendChild(easel);
    boardEl = easel.querySelector('.ss-board2');
    tallyDom = easel.querySelector('.ss-easel__tally');
    tally.drawDom('happy');
    tapePin = S.pin(tapeEl, () => V(1.4, PY - 0.06, CZ1 + 0.05), { anchor: 'left', offset: [0, 30] });   // starts just right of the ½ mark
    tapeEl.style.display = '';
    tapeEl.classList.add('is-laid', 'is-empty');
  }
  const boardPin = S.pin(mk('ss-board', '='), () => V(-3.4, 6.0, CZ0 - 0.4), { anchor: 'center' }); boardPin.show(false);
  let railPins = [];
  railPins = [
    S.pin(mk('ss-rl', '0'), () => V(RX0, PY + 0.2, LANE.A - 0.75), { anchor: 'bottom' }),
    S.pin(mk('ss-rl', '1'), () => V(RX0 + RAIL_L, PY + 0.2, LANE.A - 0.75), { anchor: 'bottom' }),
    S.lean ? S.pin(mk('ss-rl is-half', '½'), () => V(0, PY + 0.05, LANE.B + 0.6), { anchor: 'top', offset: [0, 2] })   // lean: under the rail, clear of the flags
      : S.pin(mk('ss-rl is-half', '½'), () => V(0, PY + 0.9, LANE.B + 0.3), { anchor: 'bottom', offset: [0, -14] }),
  ];
  const SPOT = { A: null, B: null };
  const spotPins = ['A', 'B'].map((ln) => {
    const p = S.pin(mk('ss-spot is-' + ln.toLowerCase()), () => V(RX0 + (SPOT[ln] ? SPOT[ln].len : 0), PY + 0.25, LANE[ln] - 0.45), { anchor: 'bottom' });
    p.show(false); p.key = ''; return p;
  });
  function stepSpots() {
    // a stopped wheel's name sits at the end of its paint, just above its own rail (on its own wheel's front edge)
    ['A', 'B'].forEach((ln, k) => {
      let e = null;
      for (const p of G.paint) if (p.lane === ln && !p.thin && p.done) e = p;
      SPOT[ln] = e;
      const pin = spotPins[k], on = !S.lean && !!e && !G.choice && !G.chalk;   // lean: the flag on the plate already says it
      if (on) { const key = fs(e.name); if (pin.key !== key) { pin.key = key; pin.set(frH(e.name), true); } }
      if (pin.shown !== on) pin.show(on);
    });
    const halfOn = !G.choice && !(SPOT.B && Math.abs(SPOT.B.len - RAIL_L / 2) < 2.2);
    if (railPins[2].shown !== halfOn) railPins[2].show(halfOn);
    if (S.lean) { const ends = !G.choice && G.W.length !== 3; for (const p of [railPins[0], railPins[1]]) if (p.shown !== ends) p.show(ends); }   // three plates roll on the front rail only
    // a 0 / ½ / 1 label never sits on top of a name tag or a landing chip: it ducks out while one is over it
    const over = [];
    for (const w of WHEELS) if (w.tag.shown) over.push(w.tag.inner.getBoundingClientRect());
    for (const sp of spotPins) if (sp.shown) over.push(sp.inner.getBoundingClientRect());
    for (const rp of railPins) {
      if (!rp.shown) continue;
      const a = rp.inner.getBoundingClientRect();
      const hid = over.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
      const v = hid ? 'hidden' : '';
      if (rp.inner.style.visibility !== v) rp.inner.style.visibility = v;
    }
  }
  const sbub = mk('s25-bubble ss-static' + (S.lean ? ' ss-bal ss-bal--bl' : ''), '<span class="s25-bubble__who">STATIC</span><span></span>');
  const sSayT = sbub.lastChild;
  const sO = { anchor: 'bottom-left', offset: [-26, -6] };
  const sBubblePin = S.lean
    // on the printer his balloon opens to the right (clear of Bo's plate flag); out on the counter it sits right above him
    ? S.pin(sbub, () => {
      const home = Math.abs(SP.x - SH[0]) < 1.5 && Math.abs(SP.z - SH[2]) < 1.5;
      if (sO.home !== home) { sO.home = home; sO.anchor = home ? 'bottom-left' : 'bottom'; sO.offset = home ? [-26, -6] : [0, -8]; sO.base = null; sbub.style.removeProperty('--tail'); sbub.classList.toggle('ss-bal--bl', home); sbub.classList.toggle('ss-bal--b', !home); }
      return V(SP.x - (home ? 0.2 : 0), SP.y + 1.5, SP.z);
    }, sO)
    : S.pin(sbub, () => V(SP.x + 0.6, SP.y + 0.9, SP.z), { anchor: 'left', offset: [10, 0] });
  sBubblePin.show(false);
  const custPins = {};
  for (const who of ['PIP', 'BO']) {
    const el = mk('s25-bubble ss-cust', `<span class="s25-bubble__who">${who}</span><span></span>`);
    if (S.lean) {
      // lean: a talk balloon over the speaker's head, opening away from the plates (Pip's to the left, Bo's to the
      // right), its tail pointing down at them; where the top of the view is too close it sits beside their head instead
      const o = { anchor: 'bottom-left', offset: [0, 0] }, isBo = who === 'BO';
      custPins[who] = S.pin(el, () => V(kids[who].x, o.side ? 3.25 : 3.95, kids[who].at[2]), o);
      custPins[who].mode = (side) => {
        o.side = side; o.base = null;
        o.anchor = side ? (isBo ? 'left' : 'right') : (isBo ? 'bottom-left' : 'bottom-right');
        o.offset = side ? [isBo ? 40 : -40, 0] : [isBo ? -34 : 34, -6];
        el.style.removeProperty('--tail');
        el.className = `s25-bubble ss-cust ss-bal ss-bal--${side ? (isBo ? 'l' : 'r') : (isBo ? 'bl' : 'br')}`;
      };
      custPins[who].mode(false);
    } else custPins[who] = S.pin(el, () => V(kids[who].x, 3.9, kids[who].at[2]), { anchor: who === 'BO' ? 'bottom-right' : 'bottom-left', offset: [who === 'BO' ? 20 : -20, 0] });
    custPins[who].show(false);
  }
  // lean: Tally's own talk balloon, beside her by the chalkboard (one voice at a time, stage25d S.voice)
  let tallyPin = null;
  if (S.lean) {
    sayWrap.className = 'ss-say2'; bubble.classList.add('ss-bal', 'ss-bal--br');
    tallyDom.parentNode.appendChild(sayWrap);
  }
  // balloons stay inside the play area: a pinned balloon that would cross the left or right edge slides back in (its
  // tail stays on the speaker)
  const keepIn = (p) => {
    if (!p || !p.shown || !p.inner.offsetWidth) return;
    const o = p.o; o.base = o.base || (o.offset || [0, 0]).slice();
    const v = S.view.getBoundingClientRect(), r = p.inner.getBoundingClientRect();
    const off = o.offset || o.base, cx = off[0] - o.base[0], cy = off[1] - o.base[1];
    const b = { l: r.left - cx, r: r.right - cx, t: r.top - cy, b: r.bottom - cy };   // where the balloon would sit unshifted
    let nx = 0, ny = 0;
    if (b.l < v.left + 8) nx = v.left + 8 - b.l; else if (b.r > v.right - 8) nx = v.right - 8 - b.r;
    if (b.t < v.top + 6) ny = v.top + 6 - b.t;
    // never over a plate's flag or the compare sign: lift above it if there is room, else drop below it
    const hits = [];
    for (const w of WHEELS) if (w.on && w.tag.shown) hits.push(w.tag.inner.getBoundingClientRect());
    if (signPin.shown) hits.push(signEl.getBoundingClientRect());
    for (const rp of railPins) if (rp.shown) hits.push(rp.inner.getBoundingClientRect());
    for (let k = 0; k < 2; k++) {
      for (const h of hits) {
        const l = b.l + nx, rr = b.r + nx, t = b.t + ny, bb = b.b + ny;
        if (l < h.right && h.left < rr && t < h.bottom && h.top < bb) {
          const up = h.top - 6 - bb;
          if (t + up >= v.top + 6) ny += up; else ny += h.bottom + 6 - t;
        }
      }
    }
    nx = Math.round(nx); ny = Math.round(ny);
    if (nx === cx && ny === cy) return;
    o.offset = [o.base[0] + nx, o.base[1] + ny];
    p.inner.style.setProperty('--tail', `${-nx}px`);
  };

  // ── state ──
  const G = {
    phase: 'boot', li: 0, ii: 0, item: null, list: [], W: [], picked: 0, pickSide: null, sel: 0, busy: false, queue: [], log: [], completed: false,
    toyT: 0, toyPresses: 0, toyDone: false, rung: 0, rungAt: -99, idle: 0, misses: 0, noHints: false, noHintsNext: false, usedHint: false,
    choice: null, chalk: null, paint: [], served: 0, firstServe: true, reasonFirst: null, halfLit: 0, edit: false, botWrong: {}, botReason: {}, botCard: {},
    demoSeen: {}, demoT: false,
    tieShown: false, spicyDone: false, afterSpicy: false, orderServed: [], setK: 0, remixPair: null, sSay: 0, moodT: 0, guidedStep: 0,
  };
  let run = 0, alive = true;
  const ok = (my) => my === run && alive;
  const it0 = () => G.item || {};

  function say(text, mood) {
    G.nopeUp = false;               // a new line replaces a turned-back key's "Not yet!" (nope sets it again after)
    if (S.lean) {
      // one voice at a time: Tally's bubble waits its turn (stage25d S.voice); the choice tiles never hide it
      const t = lean(text);
      if (!t) S.voice.hide('tally');
      else S.voice.say('tally', { on: () => { sayT.innerHTML = fracify(t); sayWrap.style.display = ''; bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new'); }, off: () => { sayWrap.style.display = 'none'; } });
      if (mood) setMood(mood);
      if (text) { hud.describe(text); G.lastSay = text; }
      return;
    }
    sayT.innerHTML = fracify(text || '');
    sayWrap.style.display = text && !G.choice ? '' : 'none';
    bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new');
    if (mood) setMood(mood);
    if (text) { hud.describe(text); G.lastSay = text; }
  }
  /** Lean: the one instruction line (≤ 8 words, verb first); default: Tally says `text` as before. */
  function ask(leanText, text, mood = 'happy', keysToo) {
    if (!S.lean) { say(text, mood); return; }
    S.voice.hide('tally');
    setAsk(leanText, keysToo);
    if (mood) setMood(mood);
    hud.describe(leanText);
  }
  // Lean: the instruction line. Its action words are drawn as the key caps that do them ("Then [CLICK] SERVE"), the
  // keys it names pulse once in the key bar, and a new line is read aloud once when read-aloud is on (doc 11). It is
  // drawn after this turn's setRail(), so the keys it pulses are already live.
  const KC_WORD = { SERVE: 'click', SPLIT: 'space', CLICK: 'click' };
  let askQueued = false;
  function setAsk(leanText, keysToo) {
    G.askLean = leanText || ''; G.askKeys = keysToo || [];
    if (askQueued) return;
    askQueued = true;
    queueMicrotask(() => {
      askQueued = false;
      if (!alive) return;
      const named = [];
      const html = fracify(G.askLean).replace(/\b(SERVE|SPLIT|CLICK)\b/g, (m) => {
        const k = KC_WORD[m]; named.push(k);
        const b = railBtn(k), col = b ? b.style.getPropertyValue('--c') : '';
        return `<span class="s25-kc"${col ? ` style="--c:${col}"` : ''}>${esc(S.keycap(k))}</span>${m === 'CLICK' ? '' : m}`;
      });
      const fresh = G.askLean && G.askLean !== G.askSaid;
      G.askSaid = G.askLean;
      S.instruct(html, { html: true, read: () => sfx.say(G.askLean), keys: named.concat(G.askKeys), speak: false });
      if (fresh && kit.settings && kit.settings.readAloud) { try { sfx.say(G.askLean); } catch (_) { /* no speech */ } }
    });
  }
  function setMood(m, hold = 2.2) { tally.setMood(m); G.moodT = hold; }
  function staticSay(text, ms = 3000) {
    if (S.lean) {
      const t = lean(text);
      if (!t) S.voice.hide('static');
      else S.voice.say('static', { on: () => { sSayT.innerHTML = fracify(t); sBubblePin.show(true); }, off: () => sBubblePin.show(false) }, ms);
      return;
    }
    sSayT.innerHTML = fracify(text || ''); sBubblePin.show(!!text);
    if (text) { const my = ++G.sSay; kit.after(ms, () => { if (G.sSay === my) sBubblePin.show(false); }); }
  }
  function custSay(who, text, ms = 2200) {
    const p = custPins[who]; if (!p) return;
    const on = () => {
      if (p.mode) { const k = kids[who], h = S.project(V(k.x, 3.95, k.at[2])); p.mode(h.y < 112); }   // no room above: beside the head
      p.inner.lastChild.innerHTML = fracify(text); p.show(true); p.inner.classList.remove('is-new'); void p.inner.offsetWidth; p.inner.classList.add('is-new');
    };
    if (S.lean) { S.voice.say(who, { on, off: () => p.show(false) }, ms); return; }
    on();
    kit.after(ms, () => p.show(false));
  }
  function setTicket(who, html, big) {
    if (S.lean) { ticketEl.style.display = 'none'; G.ticketWho = who; return; }   // lean: the order is the instruction line
    if (!html) { ticketEl.style.display = 'none'; return; }
    const col = { PIP: K.lime, BO: K.banana, DOT: K.white, STATIC: K.gray, TALLY: K.red }[who] || K.orangeHi;
    ticketWho.innerHTML = (who === 'STATIC' || who === 'TALLY' ? portrait(who.toLowerCase(), 'happy', { size: 50 }) : `<span class="ss-ava" style="--c:${col}">${esc((who || '?')[0])}</span>`) + `<span class="ss-ticket__k">${esc(who || 'TICKET')}</span>`;
    ticketT.innerHTML = html;
    ticketF.innerHTML = big || ''; ticketF.style.display = big ? '' : 'none';
    ticketEl.style.display = G.chalk ? 'none' : '';
    ticketEl.classList.remove('is-new'); void ticketEl.offsetWidth; if (!rm()) ticketEl.classList.add('is-new');
  }

  // ── tags, tape, the sign ──
  const TAG_COL = { YOU: K.lime, PIP: K.lime, BO: K.banana, DOT: K.white, STATIC: K.gray, TICKET: K.orangeHi };
  const ownerOf = (w) => (w.who === 'YOU' && G.cust ? G.cust : w.who);
  function renderTag(w, chip) {
    const n = nm(w);
    if (S.lean) {
      // the order flag: the name big (stacked), the piece word small, the flag's edge and the plate's rim in the owner's colour
      const col = WHO_COL[ownerOf(w)] || K.white;
      const picked = G.phase === 'pair' && !!G.pickSide && G.pickSide !== 'same' && G.W[G.picked] === w;
      const nmText = w.kind === 'ghost' ? '' : pieceName(n[1]);
      w.flagCls = '';
      w.tag.inner.className = `ss-flag${picked ? ' is-picked' : ''}${w.kind === 'ghost' ? ' is-ghost' : ''}`;
      w.tag.inner.style.setProperty('--who', col);
      w.tag.inner.innerHTML = `<i class="ss-flag__pole"></i><div class="ss-flag__p">${frH(n)}${chip || ''}${nmText ? `<span class="ss-flag__nm">${esc(nmText)}</span>` : ''}</div>`;
      if (w.rim) w.rim.material = S.mat(col);
      return;
    }
    const nmText = w.kind === 'ghost' ? '' : pieceName(n[1]);
    w.tag.inner.innerHTML = `<span class="ss-tag__who" style="--who:${TAG_COL[w.who] || K.banana}">${esc(w.who)}</span>${frH(n)}${chip || ''}${nmText ? `<span class="ss-tag__nm">${esc(nmText)}</span>` : ''}`;
    w.tag.inner.classList.toggle('is-picked', G.phase === 'pair' && !!G.pickSide && G.pickSide !== 'same' && G.W[G.picked] === w);
  }
  function flipTag(w, chip) { renderTag(w, chip); const el = w.tag.inner; el.classList.remove('is-pop'); void el.offsetWidth; if (!rm()) el.classList.add('is-pop'); }
  function showTags() { for (const w of WHEELS) w.tag.show(w.on && !w.hideTag && !G.choiceHideTags); }
  const focusWheel = () => (G.phase === 'pair' || G.phase === 'set' ? G.W[G.picked] : G.phase === 'order' ? G.W[G.sel] : G.W[0]);
  function tapePush(w) {
    const n = nm(w);
    const k = w.tape.findIndex((x) => x[0] === n[0] && x[1] === n[1]);
    if (k < 0) { w.tape.push(n); w.tapeHl = w.tape.length - 1; w.tapeNew = true; } else { w.tapeHl = k; w.tapeNew = false; }
    renderTape();
  }
  function renderTape(blank) {
    const w = focusWheel();
    if (S.lean) {
      // the tape lies on the counter's front edge all the time: it holds the focused plate's names, dim when empty
      const on = !!(w && w.on && w.kind !== 'ghost' && !G.hideTape && w.tape.length);
      const list = on ? w.tape.slice(blank ? -4 : -5) : [], off = on ? w.tape.length - list.length : 0;
      let html = list.map((n, k) => `${k ? '<span class="ss-tape__eq">=</span>' : ''}<span class="${off + k === w.tapeHl ? 'is-hl' : ''}${off + k === w.tape.length - 1 && w.tapeNew ? ' is-new' : ''}">${frH(n)}</span>`).join('');
      if (blank && on) html += '<span class="ss-tape__eq">=</span><span class="ss-tape__blank">?</span>';
      const key = `${html}|${on}`;
      if (tapeEl.dataset.k !== key) { tapeEl.dataset.k = key; tapeEl.innerHTML = html; }
      tapeEl.classList.toggle('is-empty', !on);
      const vis = G.choice && !G.choice.keepTape ? 'hidden' : '';   // the choice tiles have the front of the counter
      if (tapeEl.style.visibility !== vis) tapeEl.style.visibility = vis;
      tapeEl.style.setProperty('--who', on ? (WHO_COL[ownerOf(w)] || K.white) : K.white);
      if (w) w.tapeNew = false;
      return;
    }
    if (!w || !w.on || G.hideTape || G.rolling || (G.choice && !G.choice.keepTape) || w.kind === 'ghost') { tapeEl.style.display = 'none'; return; }
    const list = w.tape.slice(-5), off = w.tape.length - list.length;
    let html = list.map((n, k) => `${k ? '<span class="ss-tape__eq">=</span>' : ''}<span class="${off + k === w.tapeHl ? 'is-hl' : ''}${off + k === w.tape.length - 1 && w.tapeNew ? ' is-new' : ''}">${frH(n)}</span>`).join('');
    if (blank) html += '<span class="ss-tape__eq">=</span><span class="ss-tape__blank">?</span>';
    tapeEl.innerHTML = html;
    tapeEl.style.display = list.length ? '' : 'none';
    w.tapeNew = false;
  }
  function setSign(s, cls) {
    const was = signEl.textContent;
    signEl.textContent = s; signEl.className = 'ss-sign' + (S.lean ? ' is-post' : '') + (cls ? ' ' + cls : '');
    // lean: the board on the post flips over to its new face
    if (S.lean && was !== s && !rm()) { void signEl.offsetWidth; signEl.classList.add('is-flip'); }
  }

  // ── wheels ──
  function setWheels(specs, homesKey) {
    const homes = HOMES[homesKey || specs.length];
    WHEELS.forEach((w, i) => {
      const sp = specs[i];
      w.on = !!sp; w.g.visible = !!sp; w.hideTag = false; w.served = false;
      if (!sp) { w.tag.show(false); return; }
      w.b = sp.base[1]; w.n = sp.n || 1; w.size = sp.size || 1; w.who = sp.who || 'YOU'; w.kind = sp.kind || 'cust';
      w.fill = sp.fill ? new Set(sp.fill) : new Set(Array.from({ length: sp.base[0] }, (_, k) => k));
      const hm = homes[i] || [0, HOME_Z];
      w.flagSide = specs.length === 3 ? 'B' : hm[0] > 0.5 ? 'R' : 'L';   // three plates: every flag stands behind its plate
      w.hx = hm[0]; w.hz = hm[1]; w.x = hm[0]; w.z = hm[1]; w.psi = 0; w.lift = 0; w.pop = 0; w.N = 0;
      w.tape = []; tapePush(w);
      renderTag(w);
    });
    G.W = WHEELS.filter((w) => w.on);
    showTags(); renderTape();
  }
  function resetSlots(w) { const N = w.b * w.n; w.N = N; w.slot = Array.from({ length: N }, (_, j) => j); w.slotT = w.slot.slice(); w.h = Array.from({ length: N }, (_, j) => (isFilled(w, j) ? hFull(w) : H_EMPTY)); }
  const isFilled = (w, j) => w.fill.has(Math.floor(j / w.n));
  const hFull = (w) => (w.kind === 'ghost' ? 0.42 : H_FULL);
  function scoot(w) {
    const N = w.b * w.n; if (w.N !== N) resetSlots(w);
    const filled = [], empty = [];
    for (let j = 0; j < N; j++) (isFilled(w, j) ? filled : empty).push(j);
    filled.forEach((j, k) => { w.slotT[j] = k; }); empty.forEach((j, k) => { w.slotT[j] = filled.length + k; });
    return filled.length;
  }
  function unscoot(w) { for (let j = 0; j < w.slotT.length; j++) w.slotT[j] = j; }

  // ── sounds (each with a caption and a visible twin) ──
  function cap(id, ms = 1200) { if (caps[id]) hud.caption(caps[id], ms); }
  // Fill a foil wedge: a soft plop that steps up the scale with each filled quarter. Empty it: a small pop back.
  function sPlop(n = 1) {
    voice('plop', 0.03, (E) => {
      const f = E.hz(E.pen(Math.min(8, n + 2)));
      E.T({ f: f * 1.35, f1: f, pt: 0.03, a: 0.001, d: 0.13, g: 0.17 }); E.T({ f: f * 2, a: 0.001, d: 0.05, g: 0.04 });
      E.N({ color: 'pink', d: 0.03, g: 0.13, filt: { type: 'lp', f: 1600 } });
      E.N({ d: 0.005, g: 0.08, filt: { type: 'hp', f: 3500 } });                                           // foil crinkle
    });
    cap('fill', 900);
  }
  function sPip() { sfx.play('pop', { size: 1.4 }); cap('empty', 900); }
  // SPLIT: the blade comes down. A sharp edge click, a woody board thunk, and a short steel ring that climbs with the
  // number of parts (2, 3, 4 … pieces per quarter).
  function sChop(n) {
    voice('chop', 0.06, (E) => {
      const r = E.rv(0.06), ring = E.hz(E.pen(Math.min(9, n + 4), 1));
      E.N({ d: 0.008, g: 0.32, filt: { type: 'hp', f: 2600 * r } });
      E.T({ type: 'triangle', f: 320 * r, f1: 190 * r, pt: 0.03, a: 0.001, d: 0.07, g: 0.24 });
      E.N({ color: 'brown', d: 0.05, g: 0.2, filt: { type: 'lp', f: 800 } });
      E.T({ at: 0.004, f: ring, a: 0.001, d: 0.22, g: 0.07 }); E.T({ at: 0.004, f: ring * 2.76, a: 0.001, d: 0.06, g: 0.03 });
    });
    cap('split', 1100);
  }
  // Past twelve pieces the wheel glues back: a rubbery squish down into its biggest pieces, then a little pop.
  function sGlue() {
    voice('glue', 0.2, (E) => {
      E.T({ type: 'triangle', f: 760, f1: 280, pt: 0.24, a: 0.01, d: 0.28, g: 0.14 });
      E.N({ color: 'pink', a: 0.02, d: 0.2, g: 0.08, filt: { type: 'bp', f: 1400, f1: 600, ft: 0.22, q: 1 } });
      E.T({ at: 0.27, f: 380, f1: 900, pt: 0.035, a: 0.001, d: 0.07, g: 0.18 });
    });
    cap('glue', 1200);
  }
  function sTiny() { sfx.play('bump'); cap('tiny', 1100); }
  // The wheel stops on the rail: a wooden stop-clack and a bell ting. Two wheels stopping on the SAME spot ring a
  // bright chord together (equal fractions!).
  function sDing(unison) {
    voice('stop', 0.05, (E) => {
      E.N({ d: 0.01, g: 0.2, filt: { type: 'bp', f: 2300, q: 1.4 } });
      E.T({ type: 'triangle', f: 360, f1: 250, pt: 0.03, a: 0.001, d: 0.05, g: 0.12 });
      const notes = unison ? [E.sc(7), E.sc(9), E.sc(11)] : [E.sc(7)];
      notes.forEach((m, i) => { const f = E.hz(m); E.T({ at: 0.02 + i * 0.03, f, a: 0.001, d: unison ? 0.9 : 0.6, g: unison ? 0.11 : 0.14 }); E.T({ at: 0.02 + i * 0.03, f: f * 2.76, a: 0.001, d: 0.18, g: 0.03 }); });
    });
    if (unison) sfx.play('snap', { gain: 0.7 });
    cap('spot', 1000);
  }
  function sServe() { sfx.play('bell', { gain: 0.8 }); cap('serve', 1000); }
  function sTape() {
    voice('tape', 0.1, (E) => { for (let k = 0; k < 4; k++) E.N({ at: k * 0.05, d: 0.006, g: 0.08, filt: { type: 'hp', f: 4500 } }); });
  }
  function sStatic() { sfx.play('staticZap'); cap('static', 900); }
  // The roll: a wooden wheel rumbles along the rail, its rim clicking once per turn.
  function sRoll(sec) {
    voice('roll', 0.2, (E) => {
      E.N({ color: 'pink', a: 0.05, h: Math.max(0, sec - 0.2), d: 0.25, g: 0.07, filt: { type: 'bp', f: 520, f1: 820, ft: sec, q: 0.9 } });
      for (let k = 0; k < Math.round(sec / 0.16); k++) E.N({ at: 0.08 + k * 0.16, d: 0.008, g: 0.06, filt: { type: 'bp', f: 2000, q: 1.6 } });
    });
  }
  // Tally strikes out a reason that is not always true: a pencil scratch.
  const sScratch = () => voice('scratch', 0.2, (E) => {
    E.N({ a: 0.02, d: 0.22, g: 0.08, filt: { type: 'bp', f: 3200, f1: 2200, ft: 0.22, q: 1.4 } });
  });

  // ── the blade ──
  async function doSplit(w, o = {}) {
    const r = split({ base: baseOf(w), n: w.n }, C);
    if (G.phase === 'toy') G.toyPresses++;
    if (r.tooTiny) {
      sTiny(); BL.shake = 1; w.pop = 0.25;
      if (!o.quiet) say(L('tooTiny'), 'puzzled');
      return 'tiny';
    }
    G.busy = true;
    const my = run;
    BL.x = w.x; BL.z = w.z;
    const st = { k: 0 };
    BL.anim = st;
    if (!rm()) await kit.tween(st, { k: 1 }, 110, 'in');
    if (my !== run) return 'gone';
    const before = nm(w);
    w.n = r.n; resetSlots(w); w.pop = 1; shake(r.glued ? 1.5 : 2.5);
    if (r.glued) sGlue(); else sChop(w.n);
    S.burst([w.x, PY + 0.9, w.z], { count: r.glued ? 8 : 14, up: 4, speed: 4, colors: [K.banana, K.bananaHi, K.lime, K.red] });
    const after = nm(w), base = baseOf(w);
    const chip = r.glued ? '' : `<span class="ss-chip">${base[0]}×${w.n}<i></i>${base[1]}×${w.n}</span>`;
    flipTag(w, chip);
    tapePush(w); sTape();
    if (!o.quiet) say(r.glued ? L('glue', { a: after[0], b: after[1] }) : L('split', { n: w.n, a: base[0], b: base[1], a2: after[0], b2: after[1] }), 'happy');
    tally.squash(0.2);
    if (!rm()) await kit.tween(st, { k: 0 }, 200, 'out');
    BL.anim = null;
    if (my !== run) return 'gone';
    G.busy = false;
    void before;
    afterMove();
    return r.glued ? 'glue' : 'split';
  }
  function toggleWedge(w, q) {
    if (G.phase === 'toy') G.toyPresses++;
    if (w.fill.has(q)) { w.fill.delete(q); sPip(); }
    else { w.fill.add(q); sPlop(w.fill.size); for (let j = q * w.n; j < (q + 1) * w.n; j++) if (w.h[j] != null) w.h[j] = H_FULL * 1.9; }
    w.tape = []; tapePush(w);
    renderTag(w); w.pop = Math.max(w.pop, 0.15);
    tally.squash(0.1);
  }

  // ── the roll: the proof, every time ──
  function clearPaint() { G.paint = []; }
  async function roll(list, my, o = {}) {
    // list: [{ w, lane: 'A' | 'B', sub }] — each wheel goes to the 0 post of its lane, scoots its filling together,
    // then all roll at one speed: the farther one keeps rolling after the nearer one stops.
    if (!o.keep) clearPaint();
    G.rolling = true; SG.rolling = true; SG.atRail = true; if (!S.lean) tapeEl.style.display = 'none';
    const es = list.map((e) => {
      const w = e.w, s = w.size, N = w.b * w.n;
      const k = scoot(w);
      const s0 = -Math.PI / w.b;
      const psi0 = Math.PI - s0 - (k * 2 * Math.PI) / N;
      const d = (k / N) * s * RAIL_L;
      // lean: the flag's clip goes round to the side of the plate that stays clear at its stopping spot
      const xf = RX0 + d; w.railSide = e.lane === 'A' ? (xf <= 2.2 ? 'L' : 'R') : 'B';   // B = front lane: decided as it rolls
      const p = { lane: e.lane, sub: e.sub, thin: e.sub != null, len: 0, col: e.lane === 'A' ? K.lime : K.green, hatch: e.lane === 'B', seg: (RAIL_L * s) / N, d, name: nm(w), who: w.who };
      G.paint.push(p);
      return { w, cz: laneWheelZ(e.lane, s), psi0, d, p, stopped: false, half: false };
    });
    if (rm()) {
      for (const e of es) { e.w.x = RX0 + e.d; e.w.z = e.cz; e.w.psi = e.psi0 + e.d / (R * e.w.size); e.w.slot = e.w.slotT.slice(); e.p.len = e.d; }
      cap('roll', 1200);
      await kit.after(300);
      sDing(es.length > 1 && es.every((e) => Math.abs(e.d - es[0].d) < 1e-6));
      for (const e of es) e.p.done = true;
      G.rolling = false; SG.rolling = false;
      return es;
    }
    await Promise.all(es.map((e) => kit.tween(e.w, { x: RX0, z: e.cz, psi: e.psi0 }, 420, 'inOut')));
    if (!ok(my)) return es;
    cap('roll', 1600);
    const dmax = Math.max(0.001, ...es.map((e) => e.d));
    const st = { dist: 0 };
    const speed = 7.5;   // rail units per second
    sRoll(Math.max(0.35, dmax / speed));
    await new Promise((resolve) => {
      kit.tween(st, { dist: dmax }, Math.max(350, (dmax / speed) * 1000), 'linear');
      const off = S.onFrame(() => {
        const stopsNow = [];
        for (const e of es) {
          const dd = Math.min(st.dist, e.d);
          e.w.x = RX0 + dd; e.w.psi = e.psi0 + dd / (R * e.w.size); e.p.len = dd;
          if (!e.half && dd > RAIL_L / 2 + 0.01) { e.half = true; G.halfLit = 1; sfx.play('tick', { pitch: 1.3 }); cap('half', 800); }
          if (!e.stopped && st.dist >= e.d - 1e-6) { e.stopped = true; e.p.done = true; stopsNow.push(e); e.w.sq = 1; }
        }
        if (stopsNow.length) { sDing(stopsNow.length > 1 || (es.length > 1 && es.every((e) => Math.abs(e.d - es[0].d) < 1e-6))); for (const e of stopsNow) S.burst([e.w.x, PY + 0.6, LANE[e.lane]], { count: 8, up: 3, speed: 3, colors: [e.p.col, K.white] }); }
        if (!alive || st.dist >= dmax - 1e-6 || my !== run) { off(); resolve(); }
      });
    });
    if (!ok(my)) return es;
    for (const e of es) e.p.done = true;
    G.rolling = false; SG.rolling = false;
    return es;
  }
  async function goHome(ws, my, ms = 380) {
    for (const w of ws) unscoot(w);
    for (const w of ws) w.railSide = null;
    for (const p of G.paint) p.done = false;
    SG.atRail = false;
    renderTape();
    if (rm()) { for (const w of ws) { w.x = w.hx; w.z = w.hz; w.psi = 0; } return; }
    await Promise.all(ws.map((w) => kit.tween(w, { x: w.hx, z: w.hz, psi: 0 }, ms, 'inOut')));
    void my;
  }

  // ── rail labels per mode ──
  // lean: one verb per key (the keycap already shows the arrow); '—' = not usable now (greyed, no word)
  const LEAN_VERB = { '▲ CHOICE': '', '▼ CHOICE': '', '◀ CHOICE': 'BACK', 'CHOICE ▶': 'NEXT', '= SAME': 'SAME', 'THIS ONE ▶': 'PICK', '◀ THIS ONE': 'PICK',
    'NEXT ▶': 'NEXT', '◀ NEXT': 'BACK', 'CUT ▶': 'CUT', '◀ CUT': 'CUT', TOP: '', RIGHT: '', BOTTOM: '', LEFT: '', '—': '' };   // the wedge keys: their picture is the label
  // lean: the four arrow keys carry a tiny picture of what they do: the quarter of the plate they fill, or the plate
  // they pick (Pip's on the left, Bo's on the right), or = for SAME
  const pairGlyph = (side) => {
    const c = (x, on, col) => `<circle cx="${x}" cy="15" r="${on ? 10.5 : 8}" fill="${on ? K.bananaHi : '#fff'}" stroke="${on ? col : K.whiteDeep}" stroke-width="${on ? 4 : 2.5}"/>${on ? `<circle cx="${x}" cy="15" r="13" fill="none" stroke="${INK}" stroke-width="2"/>` : ''}`;
    if (side === 'same') return `<svg viewBox="0 0 46 30" width="46" height="30" aria-hidden="true">${c(9, false)}${c(37, false)}<path d="M17 11h12M17 19h12" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/></svg>`;
    return `<svg viewBox="0 0 46 30" width="46" height="30" aria-hidden="true">${side === 'left' ? c(14, true, K.lime) + c(37, false) : c(9, false) + c(32, true, K.bananaShade)}</svg>`;
  };
  const KEY_PIC = { TOP: () => plateGlyph(0), RIGHT: () => plateGlyph(1), BOTTOM: () => plateGlyph(2), LEFT: () => plateGlyph(3),
    '◀ THIS ONE': () => pairGlyph('left'), 'THIS ONE ▶': () => pairGlyph('right'), '= SAME': () => pairGlyph('same') };
  const KEY_ARIA = { TOP: 'fill the top piece', RIGHT: 'fill the right piece', BOTTOM: 'fill the bottom piece', LEFT: 'fill the left piece' };
  function railSet(key, label, color, off, hide = false) {
    const b = railBtn(key); if (!b) return;
    if (S.lean) {
      // show less (doc 12): a key this moment does not use leaves the bar (never a dashed, empty key)
      if (b.hidden !== !!hide) b.hidden = !!hide;
      // a key the moment does not use is greyed with no word and no picture: never a stale label
      const pic = !off && KEY_PIC[label] ? KEY_PIC[label]() : '';
      let pe = b.querySelector('.ss-kpic');
      if (!pe && pic) { pe = document.createElement('span'); pe.className = 'ss-kpic'; b.insertBefore(pe, b.querySelector('.s25-tool__label')); }
      if (pe && pe.dataset.k !== (pic ? label : '')) { pe.dataset.k = pic ? label : ''; pe.innerHTML = pic; pe.hidden = !pic; }
      const aria = KEY_ARIA[label];
      label = off && WEDGE[key] != null ? '' : (LEAN_VERB[label] != null ? LEAN_VERB[label] : label);
      if (!label && !pic) off = true;
      const l = b.querySelector('.s25-tool__label');
      if (l && l.textContent !== label) l.textContent = label;
      b.setAttribute('aria-label', `${aria || label || 'not used now'} (${S.keycap(key)})`);
      if (color) b.style.setProperty('--c', color);
      railOff[key] = !!off;
      S.rail.off(key, !!off);
      return;
    }
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    if (color) b.style.setProperty('--c', color);
    railOff[key] = !!off;
    S.rail.off(key, !!off);
  }
  const railOff = {};             // what setRail greys; guideGlow adds a guided step's turned-back keys on top
  const RAIL_LIVE = new Set(['toy', 'wheel', 'pair', 'order', 'set']);
  const railEl = S.shell.querySelector('.s25-rail');
  function setRail() {
    const ph = G.phase, it = it0(), H = S.lean;   // H: lean hides the keys this moment does not use (doc 12)
    // lean: while the scene acts (a roll, a card), the keys keep their words and pictures and only dim a little
    const wait = S.lean && !G.choice && !RAIL_LIVE.has(ph) && G.railShown;
    if (railEl && S.lean) railEl.classList.toggle('ss-wait', !!wait);
    if (wait) {
      for (const k of ['up', 'right', 'down', 'left', 'space', 'click']) { railOff[k] = true; S.rail.off(k, true); }
      S.hintKey(false); guideGlow(); maybeDemo();
      return;
    }
    if (S.lean && (G.choice || RAIL_LIVE.has(ph))) G.railShown = true;
    if (G.choice) {
      // CLICK still picks; the bar shows SPACE PICK once
      railSet('up', '▲ CHOICE', K.bananaHi, S.lean, H); railSet('down', '▼ CHOICE', K.bananaHi, S.lean, H); railSet('left', '◀ CHOICE', K.bananaHi, false); railSet('right', 'CHOICE ▶', K.bananaHi, false);
      railSet('space', 'PICK', K.red, false); railSet('click', 'PICK', K.limeUi, false, H);
    } else if (ph === 'pair') {
      railSet('up', '= SAME', K.banana, false); railSet('right', 'THIS ONE ▶', K.banana, false); railSet('down', '—', K.banana, true, H); railSet('left', '◀ THIS ONE', K.banana, false);
      railSet('space', 'SPLIT', K.red, false); railSet('click', 'SERVE', K.limeUi, false);
    } else if (ph === 'order') {
      railSet('up', '—', K.banana, true, H); railSet('right', 'NEXT ▶', K.banana, false); railSet('down', '—', K.banana, true, H); railSet('left', '◀ NEXT', K.banana, false);
      railSet('space', 'SPLIT', K.red, false); railSet('click', 'SERVE', K.limeUi, false);
    } else if (ph === 'set') {
      railSet('up', 'MORE', K.banana, false); railSet('right', 'CUT ▶', K.banana, false); railSet('down', 'LESS', K.banana, false); railSet('left', '◀ CUT', K.banana, false);
      railSet('space', 'SPLIT', K.red, false); railSet('click', 'SET', K.limeUi, false);
    } else {
      const live = ph === 'toy' || ph === 'wheel';
      const wedgesOn = live && (ph === 'toy' || G.edit);
      // taught one at a time (spec §2): the wedges in the toy, CLICK in the first ticket, SPACE in the second
      const spaceTaught = isRemix || G.li > 0 || ph === 'toy' || (it.type === 'make' && G.ii >= 2) || it.type !== 'make';
      // lean: idle wedges (the customer's plate) and an untaught SPLIT leave the bar
      const hw = H && live && !wedgesOn, hs = H && live && !spaceTaught;
      railSet('up', 'TOP', K.banana, !wedgesOn, hw); railSet('right', 'RIGHT', K.banana, !wedgesOn, hw); railSet('down', 'BOTTOM', K.banana, !wedgesOn, hw); railSet('left', 'LEFT', K.banana, !wedgesOn, hw);
      railSet('space', 'SPLIT', K.red, !live || !spaceTaught, hs); railSet('click', 'SERVE', K.limeUi, !live);
    }
    // lean: the F HINT key shows only while a hint exists
    S.hintKey(!!G.item && !G.noHints && (!!G.choice || (!G.busy && (ph === 'set' || (LIVE.has(ph) && ph !== 'toy')))));
    guideGlow();
    maybeDemo();
  }
  function scanKeys() {
    if (S.lean) return scanKeys0().map((k) => (k === 'click' && G.choice ? 'space' : k)).filter((k) => { const b = railBtn(k); return !b || !b.hidden; });   // only keys on the bar
    return scanKeys0();
  }
  function scanKeys0() {
    if (G.choice) return ['left', 'right', 'click'];
    if (G.phase === 'pair') return ['left', 'up', 'right', 'space', 'click'];
    if (G.phase === 'order') return ['left', 'right', 'space', 'click'];
    if (G.phase === 'set') return ['left', 'right', 'up', 'down', 'space', 'click'];
    if (G.phase === 'wheel' && !G.edit) return ['space', 'click'];
    return ['up', 'right', 'down', 'left', 'space', 'click'];
  }
  function guideGlow() {
    for (const k of ['space', 'left', 'up', 'right', 'down', 'click']) S.rail.glow(k, false);
    if (G.phase === 'toy') { S.rail.glow(['up', 'right', 'space', 'down', 'left', 'click'][G.toyPresses % 6], G.toyPresses < 8); return; }
    const it = it0();
    const k = it.guided && !G.busy && !G.choice ? wantKey() : null;
    if (k) S.rail.glow(k, true);
    // a guided step turns back every key but the one it wants (and the free wedges of a make step): those grey out
    // in place, so the bar never offers a key that only answers "Not yet!" (playtest 2026-12-19 #1/#10)
    const guiding = !!k && LIVE.has(G.phase);
    for (const x of ['space', 'left', 'up', 'right', 'down', 'click']) if (x in railOff) S.rail.off(x, railOff[x] || (guiding && !guidedTakes(x, k)));
  }
  /** What onKey's guided gate lets through (keep the two the same). */
  function guidedTakes(key, want) {
    const it = it0();
    return !want || key === want || (G.phase === 'wheel' && WEDGE[key] != null && it.type === 'make');
  }

  // ── flow ──
  function playList(lv) {
    const skip = (C.trim && C.trim[lv.id]) || (useTrim ? TRIM[lv.id] : null) || [];
    return lv.items.filter((d, i) => !d.spicy && !skip.includes(i));
  }
  const PAIR_TYPES = new Set(['compare', 'whole', 'order']);
  function slots() {
    let pairs = 0, reasons = 0;
    levels.forEach((lv) => { if (lv.id < 4 && levels.length > 2) return; for (const d of playList(lv)) { if (d.scored === false) continue; if (PAIR_TYPES.has(d.type)) pairs++; if ((d.type === 'compare' && d.because) || d.type === 'whole') reasons++; } });
    return { pairs: Math.max(1, pairs), reasons: Math.max(1, reasons) };
  }
  function start() {
    const my = ++run;
    hud.level(0, 0);
    if (isRemix) return remixStart(my);
    if (ctx.level > 1) { G.li = Math.min(levels.length - 1, Math.max(0, (ctx.level || 1) - 1)); G.toyDone = true; }
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.li];
    G.demoSeen = {};
    G.ii = 0; G.list = playList(lv);
    hud.level(G.li + 1, levels.length);
    hud.title(`${qTitle} · ${lv.name}`);
    const first = G.list[0];
    // toy first: no level pips yet, so free play runs at the game0 bed (endToy shows them)
    if (first && first.type === 'toy' && !G.toyDone) { hud.level(0, 0); return itemStart(my); }
    G.phase = 'card'; setRail();
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || lv.goal || '', lv.goal ? { text: lv.goal, small: true } : null],
      keys: [{ key: 'space', label: 'PLAY', primary: true }] });
    if (!ok(my)) return;
    if (G.list[0] && G.list[0].type === 'toy') G.ii = 1;
    itemStart(my);
  }
  function resetItemUI() {
    if (S.lean) { S.voice.clear(); G.askLean = ''; G.askSaid = ''; S.instruct(''); S.progress(null); }
    G.sSay++; sBubblePin.show(false); hideChalk(); setTicket(null); signPin.show(false); clearPaint();
    for (const p of Object.values(custPins)) p.show(false);
    G.hideTape = false; G.ticketOn = false; SG.atRail = false; SG.rolling = false; BL.on = false; SP.busy = false; SP.x = SH[0]; SP.y = SH[1]; SP.z = SH[2]; ring.visible = false; G.picked = 0; G.pickSide = null; G.sel = 0; G.orderServed = [];
    G.cust = null;
    kids.DOT.spr.obj.visible = false;
  }
  async function itemStart(my, o = {}) {
    const def = o.def || G.list[G.ii];
    if (!def) return levelDone(my);
    const it = Object.assign({}, def, { li: G.li, ii: G.ii, id: def.id || `${G.li + 1}.${G.ii + 1}` });
    G.item = it;
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.misses = 0; G.queue = []; G.busy = false; G.dirty = false; G.firstServe = true; G.reasonFirst = null; G.usedHint = false; G.guidedStep = 0;
    G.noHints = !!G.noHintsNext; G.noHintsNext = false; G.edit = false;
    S.notYet.reset();
    resetItemUI();
    G.phase = 'busy'; setRail();
    if (it.type !== 'make') G.kidCarry = null;
    const handler = {
      toy: toyStart, make: makeStart, predict: predictItem, size: sizeItem, rename: renameStart, join: renameStart, pattern: patternItem,
      match: plateCardItem, odd: plateCardItem, critique: critiqueItem, compare: compareStart, whole: wholeItem, order: orderStart, add: addItem,
    }[it.type];
    if (!handler) { G.ii++; return itemStart(my); }
    return handler(my);
  }
  function record(first, o = {}) {
    const it = it0();
    if (isRemix || it.scored === false) return;
    G.log.push({ li: G.li, id: it.id, first: !!first, pair: PAIR_TYPES.has(it.type), reason: o.reason == null ? null : !!o.reason });
    counters();
  }
  function counters() {
    S.hud.set('served', G.served);
    S.hud.set('first', G.log.filter((r) => r.first).length);
    S.hud.set('why', G.log.filter((r) => r.reason).length);
  }
  async function finishItem(my, text) {
    const it = it0();
    G.phase = 'won'; G.busy = true; setRail();
    G.served++; counters(); S.hud.flash('served');
    sfx.play('great'); shake(3); hitStop(60);
    S.burst([0, PY + 3, HOME_Z], { count: 18, up: 8, speed: 7, colors: CLIPS });
    setMood('proud', 3); stat.setMood('proud');
    for (const k of Object.values(kids)) k.spr.setMood('happy');
    const line = text || it.after;
    if (line) say(line, 'proud');
    await kit.after(rm() ? 900 : Math.min(3200, 1400 + String(line || '').length * 22));
    if (!ok(my)) return;
    G.busy = false;
    nextItem(my);
  }
  function nextItem(my) {
    if (isRemix) return remixAfterPlay(my);
    G.ii++;
    if (G.afterSpicy) { G.afterSpicy = false; return restart(my); }
    if (G.ii < G.list.length) return itemStart(my);
    return levelDone(my);
  }
  async function levelDone(my) {
    ctx.progress((G.li + 1) / levels.length, `level ${G.li + 1} done`);
    const rs = G.log.filter((r) => r.li === G.li);
    const firsts = rs.filter((r) => r.first).length;
    const stars = !rs.length ? 3 : firsts === rs.length ? 3 : firsts * 2 >= rs.length ? 2 : 1;
    G.phase = 'card'; setRail(); resetItemUI(); sayWrap.style.display = 'none'; if (S.lean) { G.hideTape = true; renderTape(); } else tapeEl.style.display = 'none'; if (S.lean) S.voice.clear();
    if (G.li + 1 < levels.length) {
      await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: levels[G.li].name, stars: [stars, 3],
        lines: [levels[G.li].newIdea || '', rs.length ? { text: `Right on the first try: ${firsts} of ${rs.length}.`, small: true } : null],
        keys: [{ key: 'space', label: 'NEXT LEVEL', primary: true }] });
      if (!ok(my)) return;
      G.li++;
      return levelStart(my);
    }
    finish();
  }
  async function finish() {
    const my = run;
    const sl = slots();
    const pairs = G.log.filter((r) => r.pair);
    const firstTry = pairs.filter((r) => r.first).length;
    const reasons = G.log.filter((r) => r.reason).length;
    const stars = starsFor({ firstTry, reasons, pairs: sl.pairs, reasonSlots: sl.reasons }, C.stars || {});
    G.phase = 'done'; setRail();
    S.burst([0, 5, 0], { count: 30, up: 10, speed: 9, colors: CLIPS });
    setMood('proud', 10);
    if (!G.completed) { G.completed = true; ctx.complete({ stars, score: firstTry, data: { firstTry, reasons, pairs: sl.pairs } }); }
    const next = stars < 2 ? `For more stars: compare right on the first SERVE (${firstTry} of ${sl.pairs} today).` : stars < 3 ? `For three stars: pick a reason that is always true, with no hint (${reasons} of ${sl.reasons} today).` : 'Sharp splitting and true reasons!';
    // lean: a card says at most two short things (docs/design/12): one story beat, then the next star
    const leanNext = stars < 2 ? `Next star: more first-try SERVEs (${firstTry} today).` : stars < 3 ? 'Next star: an always-true reason, no hint.' : null;
    await kit.cards.finish({ stars, score: firstTry, title: 'The lunch rush is served!', lines: S.lean ? [C.doneShort || 'Pip and Bo share one bench.', leanNext].filter(Boolean) : [C.done || FALLBACK.done, next] });
    if (!ok(my)) return;
    const spicy = levels.flatMap((lv, li) => lv.items.map((d) => ({ d, li }))).find((x) => x.d.spicy);
    if (spicy && !G.spicyDone) {
      G.phase = 'card';
      const k = await S.card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY!', title: 'One plate, two parts', lines: [spicy.d.story || '', { text: 'A bonus plate: split the half to match.', small: true }],
        keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'right', label: 'PLAY AGAIN' }] });
      if (!ok(my)) return;
      if (k === 'space') { G.spicyDone = true; G.li = spicy.li; G.list = [spicy.d]; G.ii = 0; G.afterSpicy = true; return itemStart(my); }
    }
    restart(my);
  }
  function restart(my) { G.li = 0; G.toyDone = true; G.log = []; G.served = 0; counters(); G.tieShown = false; boardPin.show(false); signG.visible = false; levelStart(my); }

  // ── choice cards (predict, size, plates, because, …) ──
  function tileHtml(c) {
    if (Array.isArray(c)) return `${pieSvg(c[0], c[1])}${frH(c, 'is-sm')}`;
    const f = parseFrac(c);
    return f ? frH(f, 'is-sm') : fracify(c);
  }
  function choose(o) {
    return new Promise((resolve) => {
      const gone = o.gone || new Set();
      const col = o.choices.some((c) => typeof c === 'string' && c.length > 22);
      const cols = [K.bananaHi, K.limeHi, '#ffc9a8', '#ffffff'];
      const tilesHtml = `<div class="ss-choice__tiles">${o.choices.map((c, k) => `<div class="ss-tile${gone.has(k) ? ' is-gone' : ''}" style="--c:${cols[k % 4]}">${col ? `<span class="ss-tile__n">${k + 1}</span>` : ''}<span>${tileHtml(c)}</span></div>`).join('')}</div>`;
      const box = S.lean
        // lean: only the tiles; the question is the instruction line, the story is the one bubble (docs/design/11)
        ? mk('ss-choice' + (col ? ' is-col' : '') + (o.keepTape ? ' is-raised' : ''), tilesHtml)
        : mk('ss-choice' + (col ? ' is-col' : '') + (o.keepTape ? ' is-raised' : ''), `${o.kicker ? `<div class="ss-choice__kick">${esc(o.kicker)}</div>` : ''}${o.story ? `<div class="ss-choice__story">${fracify(o.story)}</div>` : ''}<div class="ss-choice__ask">${fracify(o.ask)}</div>
        ${tilesHtml}
        <div class="ss-choice__keys"><span class="s25-key">←</span><span class="s25-key">→</span> choose · <span class="s25-key">CLICK</span> pick</div>`);
      const askBefore = G.askLean;
      if (S.lean) {
        ask(o.leanAsk || LEAN_ASK[o.kind] || 'Pick an answer.', '');
        const said = lean(o.leanSay != null ? o.leanSay : (o.story || o.ask || ''));
        if (said) say(said, null);
      }
      if (S.lean && kit.el) kit.el.classList.add('ss-choosing');   // the tray has the bottom of the view: the caption pill steps aside
      S.view.appendChild(box);
      let sel = 0; while (gone.has(sel) && sel < o.choices.length - 1) sel++;
      G.choice = { box, sel, n: o.choices.length, answer: o.answer, kind: o.kind || 'card', gone, keepTape: !!o.keepTape,
        done: (k) => { box.remove(); G.choice = null; if (kit.el) kit.el.classList.remove('ss-choosing'); if (!S.lean) sayWrap.style.display = sayT.textContent ? '' : 'none'; else setAsk(askBefore); railPins.forEach((p) => p.show(true)); renderTape(); setRail(); resolve(k); } };
      box.querySelectorAll('.ss-tile').forEach((t, k) => t.classList.toggle('is-on', k === sel));
      if (S.lean && !o.keepTape) renderTape();
      if (!S.lean) sayWrap.style.display = 'none';
      if (!o.keepTape && !S.lean) tapeEl.style.display = 'none'; railPins.forEach((p) => p.show(false));
      if (kit.settings.readAloud) { try { sfx.say(`${o.ask}. ${o.choices.map((c, k) => `${k + 1}: ${Array.isArray(c) ? fs(c) : c}`).join('. ')}`); } catch (_) { /* no speech */ } }
      hud.describe(`${o.ask} ${o.choices.map((c, k) => `${k + 1}: ${Array.isArray(c) ? fs(c) : c}`).join('. ')}`);
      setRail();
    });
  }
  function choiceKey(key) {
    const P = G.choice; if (!P) return;
    G.idle = 0;
    const tiles = P.box.querySelectorAll('.ss-tile');
    if (key === 'left' || key === 'right' || key === 'up' || key === 'down') {
      const dir = key === 'right' || key === 'down' ? 1 : -1;
      for (let k = 0; k < P.n; k++) { P.sel = (P.sel + dir + P.n) % P.n; if (!P.gone.has(P.sel)) break; }
      tiles.forEach((t, k) => t.classList.toggle('is-on', k === P.sel));
      sfx.play('menuMove', { i: P.sel * 2 });
    } else if (key === 'space' || key === 'click') {
      if (P.gone.has(P.sel)) { S.notYet(key, { shout: false }); return; }
      sfx.play('menuSelect'); P.done(P.sel);
    }
  }
  /** A card that comes back with a choice struck out after each miss. Resolves true when right on the first pick. */
  async function cardLoop(my, o, onMiss) {
    const gone = new Set(); let first = true;
    for (;;) {
      const k = await choose(Object.assign({}, o, { gone }));
      if (!ok(my)) return null;
      if (k === o.answer) return first;
      first = false; gone.add(k); G.misses++;
      await onMiss(k);
      if (!ok(my)) return null;
      if (G.misses >= 2 && !G.noHints) autoHint();
    }
  }
  function pieSvg(a, b, s = 46, col = K.banana) {
    const r = s / 2 - 3, c = s / 2;
    if (b === 1) return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r}" fill="${a ? col : '#fff'}" stroke="${INK}" stroke-width="2.5"/></svg>`;
    let p = '';
    for (let j = 0; j < b; j++) {
      const a0 = -Math.PI / 2 - Math.PI / b + (j * 2 * Math.PI) / b, a1 = a0 + (2 * Math.PI) / b;
      p += `<path d="M${c} ${c}L${(c + r * Math.cos(a0)).toFixed(1)} ${(c + r * Math.sin(a0)).toFixed(1)}A${r} ${r} 0 0 1 ${(c + r * Math.cos(a1)).toFixed(1)} ${(c + r * Math.sin(a1)).toFixed(1)}Z" fill="${j < a ? col : '#fff'}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
    }
    return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true">${p}</svg>`;
  }

  // ── the chalk panel: Tally's counterexamples, the model, and hint rung 3 ──
  function showChalk(html) {
    hideChalk();
    if (S.lean) {
      // lean: Tally draws it in chalk on her board (always in the scene); no box pops over the counter
      const box = mk('ss-chalkw', html);
      boardEl.firstChild.appendChild(box); G.chalk = box;
      boardEl.classList.add('is-on'); boardEl.classList.remove('is-new'); void boardEl.offsetWidth; if (!rm()) boardEl.classList.add('is-new');
      kit.after(60, () => box.querySelectorAll('.ss-chalk__bar i').forEach((b) => { b.style.width = b.dataset.w; }));
      setMood('counting', 2.5);
      return box;
    }
    const box = mk('ss-chalk', html);
    S.view.appendChild(box); G.chalk = box; ticketEl.style.display = 'none';
    kit.after(60, () => box.querySelectorAll('.ss-chalk__bar i').forEach((b) => { b.style.width = b.dataset.w; }));
    // lean: the chalk panel is the one prompt box while it is up; bubbles wait (stage25d S.voice, hold)
    if (S.lean) S.voice.say('chalk', { hold: true, on: () => { box.style.display = ''; }, off: () => { box.style.display = 'none'; } });
    return box;
  }
  function hideChalk() {
    if (!G.chalk) return;
    G.chalk.remove(); G.chalk = null;
    if (S.lean) { boardEl.classList.remove('is-on', 'is-new'); return; }
    if (ticketT.innerHTML && G.ticketOn) ticketEl.style.display = '';
  }
  const barRow = (f, cls, size = 1) => `<div class="ss-chalk__row">${pieSvg(f[0], f[1], 40, cls === 'is-b' ? K.green : K.lime)}${frH(f, 'is-sm')}<div class="ss-chalk__bar ${cls}"><i data-w="${(rollLength(f, size) * 100).toFixed(1)}%"></i></div></div>`;
  async function counterexample(text, my) {
    const fam = COUNTER[reasonFamily(text)];
    const [a, b] = fam.pair;
    const box = showChalk(`<div class="ss-chalk__k">TALLY TESTS IT</div><div class="ss-chalk__q">${esc(fam.claim)}</div>${barRow(a, '')}${barRow(b, 'is-b')}<div class="ss-chalk__res">${frH(a, 'is-sm')} ${sign(a, b)} ${frH(b, 'is-sm')}: that reason has an open circuit.</div>`);
    sfx.miss();                                           // that reason has an open circuit: the kind not-yet
    await kit.after(rm() ? 1600 : 3400);
    if (!ok(my) || G.chalk !== box) return;
    box.querySelector('.ss-chalk__q').innerHTML = `<s>${esc(fam.claim)}</s>`;
    sScratch();
    await kit.after(rm() ? 500 : 900);
  }
  function modelHtml(f, g) {
    const ts2 = tools(f, g, C);
    let res;
    if (ts2.includes('sameBottom')) res = `Same size pieces. Count them: ${f[0]} and ${g[0]}.`;
    else if (ts2.includes('common')) { const d = lcm(f[1], g[1]); const f2 = [f[0] * d / f[1], d], g2 = [g[0] * d / g[1], d]; res = `In ${pieceName(d)}: ${frH(f2, 'is-sm')} and ${frH(g2, 'is-sm')}. ${f2[0]} ${pieceName(d)}, ${g2[0]} ${pieceName(d)}.`; }
    else if (ts2.includes('half')) { const lo = cmp(f, g) < 0 ? f : g, hi = lo === f ? g : f; res = `${frH(lo, 'is-sm')} is less than half. ${frH(hi, 'is-sm')} is more than half.`; }
    else if (ts2.includes('sameTop')) { const big = f[1] < g[1] ? f : g; res = `The same count. ${pieceName(big[1])[0].toUpperCase() + pieceName(big[1]).slice(1)} are bigger pieces.`; }
    else res = 'Look where each one stops on the rail.';
    return `<div class="ss-chalk__k">TALLY SHOWS YOU</div>${barRow(f, '')}${barRow(g, 'is-b')}<div class="ss-chalk__res">${res}</div>`;
  }

  // ── items ──
  const whoOf = (it, fallback) => { const st = it.story || ''; const m = /\b(Pip|Bo)'s\b/.exec(st) || /\b(Pip|Bo|Static)\b/.exec(st); return m ? m[1].toUpperCase() : fallback; };
  function toyStart(my) {
    setWheels([{ base: [0, 4], kind: 'kid', who: 'YOU' }]);
    G.phase = 'toy'; G.toyT = 0; G.toyPresses = 0; G.edit = true; BL.on = true; ring.visible = true;
    hud.title(`${qTitle} · free play`);
    ask('Fill some slices. Then slap to split the pizza!', it0().prompt || 'A pizza! Touch a slice to fill it. Slap the SPLIT pad to cut it smaller.', 'happy', WEDGE_KEYS.concat('space'));
    setRail();
    void my;
  }
  async function endToy() {
    const my = run;
    G.phase = 'card'; G.toyDone = true; setRail();
    say(it0().after || '', 'proud');
    shout('CHOP CHOP!', [0, PY + 4, HOME_Z], { color: K.banana, size: 48 });
    await kit.after(rm() ? 400 : 1100);
    if (!ok(my)) return;
    await S.card({ kind: 'toyEnd', kicker: S.lean ? null : 'THE MIDWAY PIZZA STAND', title: 'Split & Serve!', lines: [it0().after || 'SPLIT made more pieces, not more filling.', 'Make the orders, then judge who gets more.'],
      keys: [{ key: 'space', label: "LET'S GO", primary: true }] });
    if (!ok(my)) return;
    if (levels[G.li]) { hud.title(`${qTitle} · ${levels[G.li].name}`); hud.level(G.li + 1, levels.length); }   // the bed adds level 1's layer
    G.ii++;
    itemStart(my);
  }
  async function toyRoll(my) {
    const w = G.W[0];
    G.toyPresses++;
    if (!w.fill.size) { S.notYet('click', { right: ['up', 'right', 'down', 'left'], shout: 'FILL ME!' }); return; }
    G.busy = true; sServe();
    await roll([{ w, lane: 'A' }], my);
    if (!ok(my)) return;
    shout(`${fs(nm(w))}!`, [w.x, PY + 3, w.z], { color: K.lime, size: 40 });
    await kit.after(rm() ? 300 : 700);
    await goHome([w], my);
    G.busy = false; afterMove();
  }
  // L1 — make: fill wedges (and SPLIT) to match the ticket; the kid's wheel carries over between tickets
  function makeStart(my) {
    const it = it0();
    const prev = G.kidCarry || { fill: [], n: 1 };
    setWheels([{ base: [prev.fill.length, 4], fill: prev.fill, n: prev.n, kind: 'kid', who: 'YOU' }]);
    G.phase = 'wheel'; G.edit = true; BL.on = true; ring.visible = true;
    const who = whoOf(it, ['PIP', 'BO'][G.ii % 2]);
    G.cust = who;
    renderTag(G.W[0]);
    G.ticketOn = true;
    setTicket(who, fracify(it.story || ''), `${frH(it.order, 'is-lg')}${it.needName ? `<span class="ss-ticket__name">in ${esc(pieceName(it.order[1]))}</span>` : ''}`);
    kids[who] && kids[who].spr.hop(0.5);
    const full = it.guided ? it.prompt : it.needName ? `Make ${fs(it.order)}. Fill wedges, SPLIT to match the name, then SERVE.` : `Make ${fs(it.order)} of a wheel. Then SERVE.`;
    ask(it.guided && LEAN_GUIDED[it.prompt] ? `Make ${fs(it.order)}: ${LEAN_GUIDED[it.prompt]}` : it.needName ? `Make ${fs(it.order)} in ${pieceName(it.order[1])}.` : `Make ${fs(it.order)} for ${titleCase(who)}.`, full);
    setRail();
    void my;
  }
  async function serveWheel(my) {
    const it = it0(), w = G.W[0];
    if (it.type === 'rename' || it.type === 'join') return serveRename(my);
    const name = nm(w);
    if (!name[0]) { S.notYet('click', { right: ['up', 'right', 'down', 'left'] }); say(LINES.fillFirst, 'puzzled'); return; }
    const res = judgeMake(name, it.order, it.needName);
    G.busy = true; G.phase = 'busy'; setRail(); sServe();
    // the ticket's ghost wheel rolls beside the plate
    const g = WHEELS[1];
    g.on = true; g.g.visible = true; g.b = it.order[1]; g.n = 1; g.size = 1; g.kind = 'ghost'; g.who = 'TICKET'; g.fill = new Set(Array.from({ length: it.order[0] }, (_, k) => k));
    g.x = RX0; g.z = laneWheelZ('B', 1); g.hx = g.x; g.hz = g.z; g.psi = 0; g.N = 0; g.tape = [];
    renderTag(g); showTags();
    await roll([{ w, lane: 'A' }, { w: g, lane: 'B' }], my);
    if (!ok(my)) return;
    const cust = kids[G.cust];
    if (res === 'served' || res === 'sameSpot') {
      record(G.firstServe);
      shout(res === 'served' ? 'SERVED!' : 'SAME SPOT!', [w.x, PY + 3.5, w.z], { color: K.lime, size: 48 }); sfx.play('good', { streak: res === 'served' ? 1 : 3 });
      say(res === 'served' ? L('served', { a: name[0], b: name[1] }) : L('sameSpot', { a: name[0], b: name[1], c: it.order[0], d: it.order[1] }), 'proud');
      if (cust) { cust.spr.setMood('happy'); cust.spr.hop(0.9); }
      await kit.after(rm() ? 700 : 1700);
      if (!ok(my)) return;
      g.on = false; g.g.visible = false; showTags();
      await goHome([w], my);
      G.kidCarry = { fill: Array.from(w.fill), n: w.n };
      return finishItem(my);
    }
    sfx.miss();                                           // not yet: the rail shows why
    if (res === 'wrongName') { say(L('wrongName', { name: pieceName(it.order[1]) }), 'puzzled'); if (cust) cust.spr.setMood('puzzled'); }
    else {
      if (G.firstServe) record(false);
      G.misses++;
      say(L(res, { a: name[0], b: name[1] }), 'puzzled');
      if (cust) { cust.spr.setMood('puzzled'); custSay(G.cust, res === 'tooLittle' ? '(peeks through the gap)' : 'Oof! Too heavy.', 1800); }
    }
    G.firstServe = false;
    await kit.after(rm() ? 900 : 2100);
    if (!ok(my)) return;
    g.on = false; g.g.visible = false; showTags(); clearPaint();
    await goHome([w], my);
    G.busy = false; G.phase = 'wheel'; setRail();
    if (G.misses >= 2 && !G.noHints && !it.guided) autoHint();
  }
  // L2 — predict, then the blade really falls
  async function predictItem(my) {
    const it = it0();
    setWheels([{ base: it.wheel, kind: 'cust', who: 'YOU' }]);
    BL.on = true; ring.visible = true;
    say(it.ask, 'puzzled');
    await kit.after(rm() ? 200 : 700);
    if (!ok(my)) return;
    const k = await choose({ kicker: 'PREDICT', ask: it.ask, choices: it.choices, answer: it.answer, kind: 'predict' });
    if (!ok(my)) return;
    const right = k === it.answer;
    record(right);
    say(right ? L('predictRight') : L('predictSurprise'), right ? 'proud' : 'surprised');
    await kit.after(rm() ? 300 : 900);
    if (!ok(my)) return;
    await doSplit(G.W[0], { quiet: true });
    if (!ok(my)) return;
    G.busy = true;
    shout(fs(nm(G.W[0])), [0, PY + 4, HOME_Z], { color: K.banana, size: 50 });
    await kit.after(rm() ? 300 : 900);
    if (!ok(my)) return;
    finishItem(my);
  }
  // L2 — size: Static chops its slice into crumbs and cheers "more!"
  async function sizeItem(my) {
    const it = it0();
    setWheels([{ base: it.wheel, kind: 'cust', who: 'YOU' }, { base: it.wheel, kind: 'cust', who: 'STATIC' }]);
    say(it.story || '', 'surprised');
    SP.busy = true;
    await kit.tween(SP, { x: G.W[1].x + 1.2, y: PY + 0.8, z: G.W[1].z + 1.6 }, rm() ? 80 : 520, 'inOut');
    if (!ok(my)) return;
    stat.setMood('proud'); stat.hop(1);
    staticSay('Kssh! Chop chop! MORE!', 2200);
    await doSplit(G.W[1], { quiet: true });
    if (!ok(my)) return;
    S.burst([G.W[1].x, PY + 1, G.W[1].z], { count: 20, up: 5, colors: [K.banana, K.bananaHi] });
    await kit.after(rm() ? 300 : 900);
    if (!ok(my)) return;
    const first = await cardLoop(my, { kicker: 'MORE PIZZA?', ask: it.ask, choices: it.choices, answer: it.answer, kind: 'size' }, async () => {
      // "more pieces is more": Static proudly holds up the crumbs, sneezes, and the crumbs settle back
      stat.hop(1.2); sfx.play('staticZap'); cap('crumbs', 1400);
      S.burst([G.W[1].x, PY + 2.4, G.W[1].z], { count: 26, up: 6, speed: 6, colors: [K.banana, K.bananaHi, K.lime] });
      say(LINES.crumbs, 'amused');
      await kit.after(rm() ? 400 : 1000);
      await sameSpotRoll(my);
    });
    if (first == null) return;
    record(first);
    await sameSpotRoll(my);
    if (!ok(my)) return;
    SP.busy = false;
    finishItem(my);
  }
  async function sameSpotRoll(my) {
    await roll([{ w: G.W[0], lane: 'A' }, { w: G.W[1], lane: 'B' }], my);
    if (!ok(my)) return;
    await kit.after(rm() ? 500 : 1300);
    if (!ok(my)) return;
    await goHome(G.W, my);
  }
  // L2/L3 — rename (SPLIT until the bottom is `want`) and join (SPLIT on through the glue)
  async function renameStart(my) {
    const it = it0();
    const who = whoOf(it, it.type === 'join' ? 'BO' : 'PIP');
    setWheels([{ base: it.wheel, n: it.startSplit || 1, kind: 'cust', who }]);
    G.W[0].tape = [];
    if (it.startSplit > 1) { for (let n = 1; n <= it.startSplit; n++) { G.W[0].n = n; if (n === it.startSplit) tapePush(G.W[0]); } G.W[0].n = it.startSplit; }
    else tapePush(G.W[0]);
    renderTag(G.W[0]);
    BL.on = true; ring.visible = true; G.cust = who; G.ticketOn = true;
    renderTag(G.W[0]);
    const q = `<span class="ss-fr is-lg"><b class="is-q">?</b><i></i><b>${it.want}</b></span>`;
    setTicket(who, fracify(it.story || ''), `${q}<span class="ss-ticket__name">in ${esc(pieceName(it.want))}</span>`);
    if (it.predict) {
      say(it.predict.ask, 'puzzled');
      await kit.after(rm() ? 200 : 600);
      if (!ok(my)) return;
      const k = await choose({ kicker: 'THE MISSING NUMBER', ask: it.predict.ask, choices: it.predict.choices, answer: it.predict.answer, kind: 'rename' });
      if (!ok(my)) return;
      G.predictOk = k === it.predict.answer;
      if (!G.predictOk) G.firstServe = false;
      if (S.lean) { ask(`Split it into ${it.want} equal slices.`, '', 'happy', ['space']); say(G.predictOk ? L('predictRight') : L('predictSurprise'), G.predictOk ? 'proud' : 'surprised'); }
      else say(G.predictOk ? `${L('predictRight')} Now SPLIT to check, then SERVE.` : `${L('predictSurprise')} SPLIT until the bottom is ${it.want}.`, G.predictOk ? 'proud' : 'surprised');
    } else if (S.lean && it.type === 'join') { ask(`Split it into ${pieceName(it.want)}.`, '', 'happy', ['space']); say(it.story || '', 'happy'); }
    else ask(`Split it into ${it.want} equal slices.`, it.type === 'join' ? `${it.story || ''}` : `SPLIT until the bottom is ${it.want}. Then SERVE.`);
    G.phase = 'wheel'; G.edit = false; setRail();
  }
  async function serveRename(my) {
    const it = it0(), w = G.W[0];
    const name = nm(w);
    if (name[1] !== it.want) {
      G.firstServe = false; G.misses++;
      say(L('wrongName', { name: pieceName(it.want) }), 'puzzled');
      S.notYet('click', { right: 'space', shout: 'NOT YET!' });
      if (G.misses >= 2 && !G.noHints) autoHint();
      return;
    }
    G.busy = true; G.phase = 'busy'; setRail(); sServe();
    record(G.firstServe);
    // the proof: the renamed wheel rolls beside the first name of this amount
    const g = WHEELS[1], base = w.tape[0] || baseOf(w);
    g.on = true; g.g.visible = true; g.b = base[1]; g.n = 1; g.size = 1; g.kind = 'ghost'; g.who = 'TICKET'; g.fill = new Set(Array.from({ length: base[0] }, (_, k) => k));
    g.x = RX0; g.z = laneWheelZ('B', 1); g.hx = g.x; g.hz = g.z; g.psi = 0; g.N = 0; g.tape = [];
    renderTag(g); showTags();
    await roll([{ w, lane: 'A' }, { w: g, lane: 'B' }], my);
    if (!ok(my)) return;
    say(L('sameSpot', { a: name[0], b: name[1], c: base[0], d: base[1] }), 'proud');
    if (kids[G.cust]) kids[G.cust].spr.hop(0.8);
    await kit.after(rm() ? 700 : 1600);
    if (!ok(my)) return;
    g.on = false; g.g.visible = false; showTags();
    await goHome([w], my);
    finishItem(my);
  }
  // L2 — pattern: the tape prints the family, then: what comes next?
  async function patternItem(my) {
    const it = it0();
    const base = it.tape[0];
    setWheels([{ base, kind: 'cust', who: 'YOU' }]);
    BL.on = true; ring.visible = true;
    const w = G.W[0];
    for (let k = 2; k <= it.tape.length; k++) {
      await kit.after(rm() ? 120 : 380);
      if (!ok(my)) return;
      await doSplit(w, { quiet: true });
      if (!ok(my)) return;
      G.busy = true;
    }
    renderTape(true);
    say(it.ask, 'puzzled');
    await kit.after(rm() ? 300 : 900);
    if (!ok(my)) return;
    const first = await cardLoop(my, { kicker: 'THE NAME TAPE', ask: it.ask, choices: it.choices, answer: it.answer, kind: 'pattern', keepTape: true }, async (k) => {
      const f = parseFrac(it.choices[k]);
      say(S.lean ? (f ? `Open circuit! Next is top and bottom times ${it.tape.length + 1}.` : 'Open circuit! Look at the top and the bottom.')
        : f ? `Open circuit! ${fs(f)} is not on this tape's spot. Look: the top and the bottom are both times ${it.tape.length}, so next is times ${it.tape.length + 1}.` : 'Open circuit! Look at the top and the bottom.', 'puzzled');
      await kit.after(rm() ? 800 : 1800);
    });
    if (first == null) return;
    record(first);
    await doSplit(w, { quiet: true });
    if (!ok(my)) return;
    G.busy = true;
    shout(fs(nm(w)), [0, PY + 4, HOME_Z], { color: K.banana, size: 48 });
    finishItem(my);
  }
  // L3 — match / odd: a card of plates; the picked one rolls against the wheel
  async function plateCardItem(my) {
    const it = it0();
    const isOdd = it.type === 'odd';
    const ref = isOdd ? it.choices.find((c, k) => k !== it.answer) : it.wheel;
    setWheels([{ base: ref, kind: 'cust', who: isOdd ? 'TICKET' : 'YOU' }]);
    BL.on = false; ring.visible = false;
    say(it.ask, 'puzzled');
    await kit.after(rm() ? 200 : 600);
    if (!ok(my)) return;
    const test = async (k) => {
      const g = WHEELS[1], f = it.choices[k];
      g.on = true; g.g.visible = true; g.b = f[1]; g.n = 1; g.size = 1; g.kind = 'cust'; g.who = 'PIP'; g.fill = new Set(Array.from({ length: f[0] }, (_, j) => j));
      g.x = RX0; g.z = laneWheelZ('B', 1); g.hx = g.x; g.hz = g.z; g.psi = 0; g.N = 0; g.tape = [];
      renderTag(g); showTags();
      await roll([{ w: G.W[0], lane: 'A' }, { w: g, lane: 'B' }], my);
    };
    const first = await cardLoop(my, { kicker: isOdd ? 'ODD ONE OUT' : 'SAME SPOT?', ask: it.ask, choices: it.choices, answer: it.answer, kind: it.type }, async (k) => {
      await test(k);
      if (!ok(my)) return;
      const f = it.choices[k];
      say(isOdd ? `Open circuit! ${fs(f)} stops on the same spot as ${fs(ref)}. Try another.` : `Open circuit! ${fs(f)} ${cmp(f, ref) > 0 ? 'rolls past' : 'stops before'} ${fs(ref)}.`, 'puzzled');
      await kit.after(rm() ? 900 : 2000);
      if (!ok(my)) return;
      WHEELS[1].on = false; WHEELS[1].g.visible = false; showTags(); clearPaint();
      await goHome([G.W[0]], my);
    });
    if (first == null) return;
    record(first);
    await test(it.answer);
    if (!ok(my)) return;
    shout(isOdd ? 'ODD ONE!' : 'SAME SPOT!', [0, PY + 3.5, HOME_Z], { color: K.lime, size: 46 });
    await kit.after(rm() ? 300 : 700);
    finishItem(my);
  }
  // L3 — critique: Tally adds 9 to the top and the bottom
  async function critiqueItem(my) {
    const it = it0();
    setWheels([{ base: it.left, kind: 'cust', who: 'PIP' }, { base: it.right, kind: 'cust', who: 'BO' }]);
    signPin.show(true); setSign('?');
    say(it.story || '', 'sly');
    await kit.after(rm() ? 400 : 1300);
    if (!ok(my)) return;
    const first = await cardLoop(my, { kicker: 'IS TALLY RIGHT?', story: it.story, ask: it.ask, choices: it.choices, answer: it.answer, kind: 'critique' }, async () => {
      say(L('addNotSplit'), 'puzzled');
      await roll([{ w: G.W[0], lane: 'A' }, { w: G.W[1], lane: 'B' }], my);
      if (!ok(my)) return;
      await kit.after(rm() ? 700 : 1500);
      if (!ok(my)) return;
      await goHome(G.W, my);
    });
    if (first == null) return;
    record(first);
    await roll([{ w: G.W[0], lane: 'A' }, { w: G.W[1], lane: 'B' }], my);
    if (!ok(my)) return;
    setSign(sign(it.left, it.right), 'is-done');
    const fam = family(it.left, C), mult = fam.find((n) => n[1] === it.right[1]) || fam[fam.length - 1];
    showChalk(`<div class="ss-chalk__k">TALLY'S CHALK</div><div class="ss-chalk__q"><s>${frH(it.left, 'is-sm')} = ${frH(it.right, 'is-sm')}</s></div><div class="ss-chalk__res">${frH(it.left, 'is-sm')} = ${frH(mult, 'is-sm')} Split, so multiply!</div>`);
    say(LINES.rubOut, 'amused');
    await kit.after(rm() ? 700 : 1500);
    finishItem(my);
  }
  // L4–6 — compare: two customers, "mine is bigger"
  async function compareStart(my) {
    const it = it0();
    const lw = it.leftWho || 'PIP', rw = it.rightWho || 'BO';
    setWheels([{ base: it.left, kind: 'cust', who: lw }, { base: it.right, kind: 'cust', who: rw }]);
    signPin.show(true); setSign('?');
    G.phase = 'pair'; G.picked = 0; G.pickSide = null; BL.on = true; ring.visible = false;
    if (!it.remix) { custSay('PIP', 'Mine is bigger!', 1900); kit.after(700, () => { if (G.item === it) custSay('BO', 'No, MINE is!', 1900); }); }
    kids.PIP.spr.hop(0.6); kit.after(600, () => kids.BO.spr.hop(0.6));
    ask(it.guided ? 'Pick a plate and split it into twelfths.' : 'Which plate has more pizza?',
      it.guided ? it.prompt : it.remix ? 'Your partner\'s pair! Pick the bigger one (or = SAME), say why out loud, then SERVE.' : ['Who gets more? Pick a plate, or = SAME. SPLIT if it helps. Then SERVE.', 'Two plates. Which is more? Pick, then SERVE.', 'Pick the bigger order, or = SAME. Then say why.'][(G.li + G.ii) % 3], 'happy', ['left', 'right']);
    setRail();
    void my;
  }
  function pickWheel(i) {
    G.picked = i; G.pickSide = i === 0 ? 'left' : 'right';
    setSign(S.lean ? (i === 0 ? '>' : '<') : '?', S.lean ? 'is-pick' : '');
    const w = G.W[i];
    sfx.play('menuMove', { i: i ? 4 : 1 });
    w.pop = Math.max(w.pop, 0.3);
    for (const x of G.W) renderTag(x);
    renderTape();
    const k = kids[w.who]; if (k) k.spr.hop(0.4);
    guideGlow();   // a guided compare moves on (pick → SPLIT): the glow and the greyed keys follow
  }
  function pickSame() {
    G.picked = -1; G.pickSide = 'same';
    setSign('=', 'is-pick');
    sfx.play('menuMove', { i: 2 });
    for (const x of G.W) renderTag(x);
    renderTape();
    guideGlow();
  }
  async function serveCompare(my) {
    const it = it0();
    if (!G.pickSide) { S.notYet('click', { right: ['left', 'up', 'right'] }); say(LINES.pickFirst, 'puzzled'); return; }
    const pick = G.pickSide;
    G.busy = true; G.phase = 'busy'; setRail(); sServe();
    let reason = null;
    if (it.because) {
      const story = pick === 'same' ? `Your pick: ${fs(it.left)} = ${fs(it.right)}.` : `Your pick: ${fs(it.left)} ${pick === 'left' ? '>' : '<'} ${fs(it.right)}.`;
      reason = await choose({ kicker: 'SAY WHY', story, leanSay: '', ask: LINES.becauseAsk, choices: it.because.choices, answer: it.because.answer, kind: 'because' });
      if (!ok(my)) return;
    }
    const res = it.remix ? (pick === sideOf(it.left, it.right) ? (pick === 'same' ? 'tie' : 'pickRight') : 'pickWrong') : judgeCompare(it, pick, reason);
    if (G.firstServe) { G.firstServe = false; G.pairFirst = res !== 'pickWrong'; }
    if (res !== 'pickWrong' && G.reasonFirst == null && reason != null) G.reasonFirst = reason === it.because.answer && !G.usedHint;
    // the proof: both roll from 0
    if (!rm() && pick !== 'same') { const pw = G.W[pick === 'left' ? 0 : 1]; pw.pop = 0.4; }
    const pairAsk = G.askLean;
    if (S.lean) { S.voice.hide('tally'); setAsk('Watch them roll.'); setMood('counting'); } else say(LINES.watch, 'counting');
    await roll([{ w: G.W[0], lane: 'A' }, { w: G.W[1], lane: 'B' }], my);
    if (!ok(my)) return;
    if (res === 'pickWrong') {
      G.misses++;
      sfx.miss();
      const pw = pick === 'same' ? null : G.W[pick === 'left' ? 0 : 1];
      say(it.remix ? `${fs(it.left)} ${sign(it.left, it.right)} ${fs(it.right)}. ${LINES.fooled}` : L('pickWrong'), 'puzzled');
      if (pw && kids[pw.who]) { kids[pw.who].spr.setMood('surprised'); custSay(pw.who, 'Hey! Theirs rolled farther.', 1800); }
      if (it.remix) return remixReveal(my);
      if (S.lean) setSign(sign(it.left, it.right), 'is-done');   // the roll proved it: the sign turns to the true one while Tally shows why
      showChalk(modelHtml(it.left, it.right));
      await kit.after(rm() ? 1500 : 3400);
      if (!ok(my)) return;
      hideChalk();
      for (const w of G.W) { w.n = 1; resetSlots(w); w.tape = []; tapePush(w); renderTag(w); }
      await goHome(G.W, my);
      if (!ok(my)) return;
      G.pickSide = null; G.picked = 0; setSign('?');
      G.busy = false; G.phase = 'pair'; setRail();
      if (S.lean) setAsk(pairAsk, ['left', 'right']);
      say('The wheels are back. Try again: which plate is more?', 'happy');
      if (G.misses >= 2 && !G.noHints) autoHint();
      return;
    }
    if (it.remix) return remixReveal(my);
    setSign(sign(it.left, it.right), 'is-done');
    sfx.play('snap');                                     // the comparison is proven: the sign clicks shut
    if (res === 'pickRightReasonOff') {
      say(L('pickRightReasonOff'), 'puzzled');
      await kit.after(rm() ? 600 : 1300);
      if (!ok(my)) return;
      const gone = new Set([reason]);
      await counterexample(it.because.choices[reason], my);
      if (!ok(my)) return;
      hideChalk();
      for (;;) {
        const k = await choose({ kicker: 'SAY WHY', story: `${fs(it.left)} ${sign(it.left, it.right)} ${fs(it.right)}`, ask: LINES.becauseAsk, choices: it.because.choices, answer: it.because.answer, gone, kind: 'because' });
        if (!ok(my)) return;
        if (k === it.because.answer) break;
        gone.add(k);
        await counterexample(it.because.choices[k], my);
        if (!ok(my)) return;
        hideChalk();
      }
    }
    const lf = it.left, rf = it.right;
    record(G.pairFirst, { reason: it.because ? !!G.reasonFirst : null });
    if (res === 'tie' || sideOf(lf, rf) === 'same') {
      sfx.play('good', { streak: 4 }); cap('tie', 1400);
      if (!G.tieShown) { G.tieShown = true; if (!S.lean) { signG.visible = true; boardPin.show(true); } tally.hop(1.2); }
      say(L('tie', { left: fs(lf), right: fs(rf) }), 'proud');
    } else say(L('pickRight', { left: fs(lf), right: fs(rf), sign: sign(lf, rf) }), 'proud');
    hud.caption(`${fs(lf)} ${{ '<': 'is less than', '=': 'is equal to', '>': 'is greater than' }[sign(lf, rf)]} ${fs(rf)}`, 1800);
    await kit.after(rm() ? 900 : 2000);
    if (!ok(my)) return;
    finishItem(my);
  }
  // L5 — the whole: half of a mini wheel against a third of the giant one
  async function wholeItem(my) {
    const it = it0();
    setWheels([{ base: it.left, size: it.leftSize === 'mini' ? MINI : 1, kind: 'cust', who: 'STATIC' }, { base: it.right, size: it.rightSize === 'mini' ? MINI : 1, kind: 'cust', who: 'BO' }]);
    signPin.show(true); setSign('?');
    say(it.story || '', 'puzzled');
    SP.busy = true;
    if (!S.lean) await kit.tween(SP, { x: G.W[0].x - 2.4, y: PY, z: G.W[0].z + 2.2 }, rm() ? 80 : 520, 'inOut');   // lean: he calls it from his perch; the grey flag says the mini plate is his
    if (!ok(my)) return;
    stat.hop(1); staticSay('Kssh! Half beats a third!', 2400);
    await kit.after(rm() ? 400 : 1200);
    if (!ok(my)) return;
    const rollBoth = async () => {
      await roll([{ w: G.W[0], lane: 'A' }, { w: G.W[1], lane: 'B' }], my);
      if (!ok(my)) return;
      await kit.after(rm() ? 700 : 1600);
      if (!ok(my)) return;
      await goHome(G.W, my);
    };
    const first = await cardLoop(my, { kicker: 'SAME WHOLE?', story: it.story, ask: it.ask, choices: it.choices, answer: it.answer, kind: 'whole' }, async () => {
      say(L('notSameWhole'), 'puzzled');
      G.W[0].pop = 1; G.W[1].pop = 1;
      await rollBoth();
    });
    if (first == null) return;
    record(first, { reason: first && !G.usedHint });
    say(it.after || '', 'proud');
    await roll([{ w: G.W[0], lane: 'A' }, { w: G.W[1], lane: 'B' }], my);
    if (!ok(my)) return;
    SP.busy = false;
    finishItem(my);
  }
  // L6 finale — order three plates, smallest first
  async function orderStart(my) {
    const it = it0();
    const whos = ['PIP', 'DOT', 'BO'];
    setWheels(it.wheels.map((f, k) => ({ base: f, kind: 'cust', who: whos[k] })), 3);
    kids.DOT.spr.obj.visible = true; kids.DOT.spr.hop(0.6);
    G.phase = 'order'; G.sel = 0; G.orderServed = []; G.orderMiss = false; BL.on = true; ring.visible = true;
    ask('Serve the smallest plate first.', it.story || 'Serve the smallest order first.');
    setRail();
    void my;
  }
  function orderMove(dir) {
    const left = G.W.map((w, k) => k).filter((k) => !G.W[k].served);
    if (!left.length) return;
    let p = left.indexOf(G.sel); if (p < 0) p = 0;
    G.sel = left[(p + dir + left.length) % left.length];
    sfx.play('menuMove', { i: G.sel * 2 });
    G.W[G.sel].pop = 0.3; renderTape();
    guideGlow();
  }
  async function serveOrder(my) {
    const it = it0();
    const want = it.answerOrder[G.orderServed.length];
    const w = G.W[G.sel];
    G.busy = true; G.phase = 'busy'; setRail(); sServe();
    w.hideTag = false;
    await roll([{ w, lane: 'B', sub: G.orderServed.length }], my, { keep: true });
    if (!ok(my)) return;
    if (G.sel === want) {
      G.orderServed.push(G.sel); w.served = true;
      sDing(false); shout(`${G.orderServed.length}!`, [w.x, PY + 3, w.z], { color: K.lime, size: 44 });
      const k = kids[w.who]; if (k) k.spr.hop(0.9);
      await kit.after(rm() ? 300 : 700);
      if (!ok(my)) return;
      // the served wheel goes to its customer; its paint stays on the rail
      w.on = false; w.g.visible = false; showTags();
      S.burst([w.x, PY + 1, w.z], { count: 16, up: 5, colors: CLIPS });
      if (G.orderServed.length >= it.answerOrder.length) {
        record(!G.orderMiss);
        say(it.after || '', 'proud');
        shout('RUSH SERVED!', [0, PY + 4, HOME_Z], { color: K.banana, size: 52 });
        return finishItem(my);
      }
      const left = G.W.map((x, k2) => k2).filter((k2) => !G.W[k2].served);
      G.sel = left[0];
      say(LINES.orderNext, 'happy');
    } else {
      G.orderMiss = true; G.misses++;
      say(L('orderOff'), 'puzzled');
      // the model: Tally lays the two side by side; the smallest one left stops first
      const sm = it.wheels[want], mine = it.wheels[G.sel];
      showChalk(modelHtml(mine, sm));
      await kit.after(rm() ? 1200 : 3000);
      if (!ok(my)) return;
      hideChalk();
      G.paint = G.paint.filter((p) => p.lane === 'B' && p.sub < G.orderServed.length);
      await goHome([w], my);
      if (G.misses >= 2 && !G.noHints) autoHint();
    }
    if (!ok(my)) return;
    G.busy = false; G.phase = 'order'; setRail();
  }
  // spicy — one plate holds 1/2 and 1/4 of a wheel
  async function addItem(my) {
    const it = it0();
    const [a, b] = it.parts;
    setWheels([{ base: a, kind: 'cust', who: 'YOU' }, { base: b, kind: 'cust', who: 'PIP' }]);
    say(it.story || '', 'happy');
    await kit.after(rm() ? 300 : 900);
    if (!ok(my)) return;
    const first = await cardLoop(my, { kicker: 'SPICY!', story: it.story, ask: it.ask, choices: it.choices, answer: it.answer, kind: 'add' }, async () => {
      say(S.lean ? `Open circuit! SPLIT the half into ${pieceName(b[1])} first.` : `Open circuit! You cannot add pieces of two sizes. Split the half into ${pieceName(b[1])} first.`, 'puzzled');
      await kit.after(rm() ? 900 : 2000);
    });
    if (first == null) return;
    const w = G.W[0], g = G.W[1];
    const n = b[1] / a[1];
    while (ok(my) && w.n < n) { await doSplit(w, { quiet: true }); G.busy = true; }
    if (!ok(my)) return;
    // the quarter slides onto the big wheel
    await kit.tween(g, { x: w.x + 0.6, z: w.z }, rm() ? 80 : 600, 'inOut');
    if (!ok(my)) return;
    const sum = [a[0] * n + b[0], b[1]];
    w.b = b[1]; w.n = 1; w.fill = new Set(Array.from({ length: sum[0] }, (_, k) => k)); resetSlots(w); w.pop = 1;
    g.on = false; g.g.visible = false; showTags();
    flipTag(w); tapePush(w); sPlop();
    shout(fs(sum), [w.x, PY + 4, w.z], { color: K.banana, size: 50 });
    finishItem(my);
  }

  // ── input ──
  const LIVE = new Set(['toy', 'wheel', 'pair', 'order', 'set']);
  function canAct() { return !S.cardOpen && !kit.cards.open && alive; }
  function onKey(key) {
    if (!canAct()) return;
    if (G.choice) { choiceKey(key); return; }
    G.dirtyWas = G.dirty;           // a turned-back key (nope) changes nothing, so it leaves the finish nudge as it was
    const ph = G.phase;
    if (!LIVE.has(ph) || G.busy) { if (G.busy && LIVE.has(ph) && G.queue.length < 3) G.queue.push(key); else if (!LIVE.has(ph)) sfx.play('tick'); return; }
    G.idle = 0;
    const it = it0();
    if (it.guided && ph !== 'toy') {
      const want = wantKey();
      if (!guidedTakes(key, want)) { nope(key); return; }
    }
    // the press was taken: a "Not yet! Next: ▲" from before is no longer true (playtest 2026-12-19 #10)
    if (G.nopeUp) say('');
    G.dirty = key !== 'click';      // the finish nudge: something changed since the last SERVE
    const my = run;
    if (ph === 'set') return setKey(key);
    if (ph === 'order') {
      if (key === 'left' || key === 'right') return orderMove(key === 'right' ? 1 : -1);
      if (key === 'space') return doSplit(G.W[G.sel]);
      if (key === 'click') return serveOrder(my);
      return nope(key, LINES.orderIdle);
    }
    if (ph === 'pair') {
      if (key === 'left') return pickWheel(0);
      if (key === 'right') return pickWheel(1);
      if (key === 'up') return pickSame();
      if (key === 'down') return nope('down', LINES.downIdle);
      if (key === 'space') { if (!G.pickSide || G.pickSide === 'same') return nope('space', LINES.pickWheel); return doSplit(G.W[G.picked]); }
      if (key === 'click') return serveCompare(my);
      return;
    }
    const w = G.W[0];
    if (WEDGE[key] != null) { if (!(ph === 'toy' || G.edit)) return nope(key, LINES.custWheel); toggleWedge(w, WEDGE[key]); guideGlow(); return; }   // the glow moves on with the slice
    if (key === 'space') return doSplit(w);
    if (key === 'click') return ph === 'toy' ? toyRoll(my) : serveWheel(my);
  }
  const KEY_WORD = { left: '◀', up: '▲', right: '▶', down: '▼', click: 'SERVE', space: 'SPLIT' };
  function nope(key, text) {
    G.dirty = !!G.dirtyWas;
    tally.squash(0.15);
    const want = it0().guided ? wantKey() : null;
    S.notYet(key, { right: want || undefined });
    if (!text && want) text = `Not yet! Next: ${KEY_WORD[want] || 'the glowing pad'}.`;
    if (text) { say(text, 'puzzled'); G.nopeUp = true; }
    G.nopes = (G.nopes || 0) + 1;
    if (G.nopes >= 2 && G.rung < 1 && G.phase !== 'toy' && !it0().guided) { G.rung = 1; G.rungAt = kit.time; staticPoint(); }
  }
  function afterMove() { guideGlow(); flushQueue(); }
  function flushQueue() {
    if (G.busy || !G.queue.length) return;
    const k = G.queue.shift();
    kit.after(30, () => onKey(k));
  }
  const offs = [];
  for (const k of ['up', 'down', 'left', 'right', 'space', 'click']) offs.push(keys.on(k, () => onKey(k)));
  // finish nudge: a plate made, split or picked waits for SERVE (SET); never says whether it is right
  // (a made plate needs filling on it: SERVE on an empty one is turned back)
  offs.push(S.rail.nudge('click', () => G.dirty && !G.busy && !G.choice && ['wheel', 'order', 'set', 'pair'].includes(G.phase) && (G.phase !== 'pair' || !!G.pickSide)
    && !(G.phase === 'wheel' && !['rename', 'join'].includes(it0().type) && !nm(G.W[0])[0])));
  offs.push(keys.on('f', () => onHint()));

  // ── what the next right key is (guided glow, the bot) ──
  function wantKey() {
    const it = it0(), ph = G.phase;
    if (ph === 'wheel') {
      const w = G.W[0];
      if (it.type === 'make') {
        const q = (it.order[0] * 4) / it.order[1];
        if (w.fill.size < q) return WEDGE_KEYS.find((k) => !w.fill.has(WEDGE[k]));
        if (w.fill.size > q) return WEDGE_KEYS.slice().reverse().find((k) => w.fill.has(WEDGE[k]));
        if (it.needName && nm(w)[1] !== it.order[1]) return 'space';
        return 'click';
      }
      if (it.type === 'rename' || it.type === 'join') return nm(G.W[0])[1] === it.want ? 'click' : 'space';
    }
    if (ph === 'pair') {
      const want = it.answer || sideOf(it.left, it.right);
      if (it.tool === 'common' && canCommon(it.left, it.right, C)) {
        const d = lcm(it.left[1], it.right[1]);
        for (let i = 0; i < 2; i++) { if (nm(G.W[i])[1] !== d) return G.picked === i && G.pickSide !== 'same' && G.pickSide ? 'space' : i === 0 ? 'left' : 'right'; }
      }
      if (G.pickSide !== want) return want === 'left' ? 'left' : want === 'right' ? 'right' : 'up';
      return 'click';
    }
    if (ph === 'order') { const t = it.answerOrder[G.orderServed.length]; return G.sel === t ? 'click' : 'right'; }
    return null;
  }

  // ── hints (F): Static's four rungs ──
  const ladderKey = () => {
    const it = it0();
    return ({ make: 'make', rename: 'rename', predict: 'rename', join: 'same', size: 'same', match: 'same', odd: 'same', critique: 'same', pattern: 'same',
      compare: it.tool === 'common' ? 'common' : 'compare', whole: 'whole', order: 'compare', add: 'common' })[it.type] || 'make';
  };
  function autoHint() { if (G.rung < 1) { G.rung = 1; G.rungAt = kit.time; G.usedHint = true; staticPoint(); } }
  async function staticPoint() {
    const it = it0(); if (!it || SP.busy) return;
    const lad = hintsCfg[ladderKey()] || [];
    if (lad[0]) hud.caption(lad[0].replace(/[()]/g, ''), 2600);
    if (kit.settings.readAloud && G.lastSay) sfx.say(G.lastSay);
    SP.busy = true; G.usedHint = true;
    stat.setMood('surprised');
    staticSay(['Psst! Look here!', 'Watch me!', 'Over here!'][G.rung % 3], 2200);
    const t = G.phase === 'pair' || it.type === 'compare' ? [0, PY, LANE.A + 0.3] : G.W[0] ? [G.W[0].x + R * 0.9, PY, G.W[0].z + 1.2] : [0, PY, 0];
    await kit.tween(SP, { x: t[0], y: t[1], z: t[2] }, rm() ? 80 : 520, 'out');
    for (let k = 0; k < 3; k++) { stat.hop(0.7, 260); await kit.after(320); }
    if (G.phase === 'pair' || it.type === 'compare') G.halfLit = 1.4;
    await kit.tween(SP, { x: SH[0], y: SH[1], z: SH[2] }, rm() ? 80 : 520, 'inOut');
    SP.busy = false;
    stat.setMood('happy');
  }
  function onHint() {
    if (!canAct()) return;
    const ph = G.phase;
    if (ph === 'toy') { say('Try every pad: the four wedges, SPLIT and SERVE!', 'happy'); return; }
    if (ph === 'set') { staticSay(LINES.setterHelp, 4000); return; }
    if (!G.item || !(LIVE.has(ph) || G.choice)) return;
    if (G.noHints) { staticSay('This one is all yours!', 2000); return; }
    if (G.rung > 0 && kit.time - G.rungAt < 3) { stat.squash(0.3); staticSay('Wait for it…', 1200); return; }
    const lad = hintsCfg[ladderKey()] || [];
    G.usedHint = true;
    if (G.rung >= 4) { staticSay(lad[3] || '', 3500); return; }
    G.rung++; G.rungAt = kit.time;
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(lad[1] || '', 6000);
    else if (G.rung === 3) showInset(lad[2] || '');
    else { staticSay(lad[3] || '', 5000); staticNarrows(); }
  }
  function showInset(text) {
    const parts = String(text || '').split(/(?<=[.!?:])\s+/).filter(Boolean);
    const box = showChalk(`<div class="ss-chalk__k">TALLY SHOWS YOU</div><div class="ss-chalk__l"></div>`);
    const lEl = box.querySelector('.ss-chalk__l');
    let k = 0;
    const add = () => { if (G.chalk !== box) return false; if (k < parts.length) { lEl.querySelectorAll('p').forEach((x) => x.classList.remove('is-new')); const p = document.createElement('p'); p.innerHTML = fracify(parts[k]); p.className = 'is-new'; lEl.appendChild(p); sfx.play('menuMove', { i: k % 5, gain: 0.45 }); } k++; if (k > parts.length + 5) { hideChalk(); return false; } return true; };
    add();
    const stop = kit.every(1300, () => { if (!add()) stop(); });
  }
  async function staticNarrows() {
    // rung 4: Static does one step and you finish; the next item is done alone
    const it = it0(), my = run;
    G.noHintsNext = true;
    await kit.after(600);
    if (!ok(my) || G.item !== it) return;
    stat.hop(1.0);
    const P = G.choice;
    if (P) {
      const wrongs = Array.from({ length: P.n }, (_, k) => k).filter((k) => k !== P.answer && !P.gone.has(k));
      if (wrongs.length) { const x = wrongs[0]; P.gone.add(x); P.box.querySelectorAll('.ss-tile')[x].classList.add('is-gone'); if (P.sel === x) choiceKey('right'); sfx.play('whooshDown', { dur: 0.3 }); sfx.play('staticGiggle', { gain: 0.6 }); }
      return;
    }
    if (G.phase === 'wheel' && it.type === 'make' && !G.busy) {
      const q = (it.order[0] * 4) / it.order[1], w = G.W[0];
      w.fill = new Set([0, 1, 2, 3].slice(0, q)); w.tape = []; tapePush(w); renderTag(w); sPlop(q);
    } else if (G.phase === 'wheel' && !G.busy) { if (nm(G.W[0])[1] !== it.want) doSplit(G.W[0]); }
    else if (G.phase === 'pair' && !G.busy && canCommon(it.left, it.right, C)) {
      const d = lcm(it.left[1], it.right[1]);
      const w = G.W[0];
      while (ok(my) && nm(w)[1] !== d && G.phase === 'pair') { while (G.busy && ok(my)) await kit.after(40); await doSplit(w, { quiet: true }); }
      say('Static split the left wheel. You split the other one.', 'happy');
    } else if (G.phase === 'pair') G.halfLit = 2;
    guideGlow();
  }

  // ── remix: fool your partner ──
  const RACK = [2, 3, 4, 5, 6, 8];
  let setterEl = null;
  async function remixStart(my) {
    hud.title(`${qTitle} · Fool your partner`);
    hud.level(1, 1);
    const saved = (ctx.store && ctx.store.get(remixCfg.saveKey, [])) || [];
    G.phase = 'card'; setRail();
    const k = await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: 'Fool your partner', lines: [remixCfg.ask || 'Set two plates that might fool your partner.', { text: LINES.setterHelp, small: true },
      saved.length ? { text: `Saved pairs: ${saved.length}. The stand keeps score of pairs, never of people.`, small: true } : null],
    keys: [{ key: 'space', label: 'SET A PAIR', primary: true }].concat(saved.length ? [{ key: 'right', label: 'PLAY A SAVED PAIR' }] : []) });
    if (!ok(my)) return;
    if (k === 'right' && saved.length) return remixPlay(my, saved[0]);
    setter();
  }
  function setter() {
    resetItemUI();
    G.item = { type: 'set', li: 0, ii: 0, id: 'set' };
    setWheels([{ base: [1, 2], kind: 'cust', who: 'PIP' }, { base: [1, 3], kind: 'cust', who: 'BO' }]);
    G.phase = 'set'; G.picked = 0; G.setK = 0; BL.on = true; ring.visible = true;
    if (!setterEl) { setterEl = mk('ss-setter'); S.view.appendChild(setterEl); }
    setterEl.style.display = '';
    ask('Set the left plate to fool your partner.', 'Set the LEFT plate. Make a pair that could fool your partner!', 'sly');
    setterRender(); setRail();
  }
  function setterRender() {
    const w = G.W[G.setK];
    setterEl.innerHTML = `<div class="ss-setter__k">SETTING PLATE ${G.setK + 1} OF 2</div><div class="ss-rack">${RACK.map((d) => `<span class="${d === w.b ? 'is-on' : ''}">${d}</span>`).join('')}</div><div>◀ ▶ cut · ▲ ▼ filling · SPLIT · SERVE sets</div>`;
    for (const x of G.W) renderTag(x);
  }
  function setKey(key) {
    const w = G.W[G.setK];
    G.picked = G.setK;
    if (key === 'left' || key === 'right') {
      const p = RACK.indexOf(w.b), np = RACK[(Math.max(0, p) + (key === 'right' ? 1 : -1) + RACK.length) % RACK.length];
      const a = Math.min(w.fill.size, np - 1 || 1);
      w.b = np; w.n = 1; w.fill = new Set(Array.from({ length: Math.max(1, a) }, (_, k) => k)); resetSlots(w); w.pop = 0.6; w.tape = []; tapePush(w);
      sfx.play('menuMove', { i: np });
    } else if (key === 'up' || key === 'down') {
      const a = w.fill.size + (key === 'up' ? 1 : -1);
      if (a < 1 || a > w.b) { S.notYet(key, { shout: false }); return; }
      w.fill = new Set(Array.from({ length: a }, (_, k) => k)); w.n = 1; resetSlots(w); w.tape = []; tapePush(w);
      if (key === 'up') sPlop(a); else sPip();
    } else if (key === 'space') { doSplit(w); return; }
    else if (key === 'click') {
      sfx.play('snap'); w.pop = 1;                         // this plate is set
      if (G.setK === 0) { G.setK = 1; G.picked = 1; ask('Now set the right plate.', 'Now set the RIGHT plate.', 'sly'); setterRender(); return; }
      return remixSaved(run);
    }
    setterRender();
  }
  async function remixSaved(my) {
    const pair = { left: nm(G.W[0]), right: nm(G.W[1]) };
    const saved = ((ctx.store && ctx.store.get(remixCfg.saveKey, [])) || []).filter((x) => x && !(same(x.left, pair.left) && same(x.right, pair.right) && x.left[1] === pair.left[1] && x.right[1] === pair.right[1]));
    saved.unshift(pair);
    try { ctx.store.set(remixCfg.saveKey, saved.slice(0, remixCfg.maxSaved || 5)); } catch (_) { /* optional */ }
    if (setterEl) setterEl.style.display = 'none';
    G.phase = 'card'; setRail();
    const k = await S.card({ kind: 'pairSaved', kicker: S.lean ? null : 'PAIR SET', title: 'Hand it over!', lines: [`${fs(pair.left)} and ${fs(pair.right)}.`, { text: 'Your partner picks the bigger one, says why out loud, then SERVE rolls both.', small: true }],
      keys: [{ key: 'space', label: 'PARTNER PLAYS', primary: true }, { key: 'right', label: 'SET ANOTHER' }] });
    if (!ok(my)) return;
    if (k === 'right') return setter();
    remixPlay(my, pair);
  }
  function remixPlay(my, pair) {
    if (setterEl) setterEl.style.display = 'none';
    G.list = [{ type: 'compare', remix: true, scored: false, left: pair.left, right: pair.right, answer: sideOf(pair.left, pair.right), tool: tools(pair.left, pair.right, C)[0] || 'common' }];
    G.ii = 0; G.li = 0;
    itemStart(my, { def: G.list[0] });
  }
  async function remixReveal(my) {
    const it = it0();
    setSign(sign(it.left, it.right), 'is-done');
    const fooled = G.pickSide !== sideOf(it.left, it.right);
    say(`${fs(it.left)} ${sign(it.left, it.right)} ${fs(it.right)}. ${fooled ? 'That pair fooled them! Now explain it together.' : 'Not fooled! Can you set a trickier pair?'}`, fooled ? 'amused' : 'proud');
    shout(fooled ? 'FOOLED!' : 'NOT FOOLED!', [0, PY + 4, HOME_Z], { color: fooled ? K.banana : K.lime, size: 48 });
    await kit.after(rm() ? 900 : 2200);
    if (!ok(my)) return;
    finishItem(my);
  }
  async function remixAfterPlay(my) {
    if (!G.completed) { G.completed = true; ctx.progress(1, 'a pair was played'); ctx.complete({ stars: 3, score: 1, data: { remix: true } }); }
    G.phase = 'card'; setRail();
    const k = await S.card({ kind: 'remixNext', kicker: 'REMIX', title: 'Again?', lines: ['Swap jobs: the partner sets the next pair.'],
      keys: [{ key: 'space', label: 'SET A PAIR', primary: true }, { key: 'right', label: 'PLAY IT AGAIN' }] });
    if (!ok(my)) return;
    if (k === 'right') return itemStart(my, { def: G.list[0] });
    setter();
  }


  // ── lean: ghost demos (doc 11: the first time a new action appears in a level, the object shows the move once) ──
  // SPLIT: see-through cut lines flash across the plate while the blade dips. SERVE: a see-through plate slides to the
  // rail's 0 and rolls a little. PICK: a see-through ring visits one plate, then the other. Never blocks a key.
  const ghostMat = LEAN ? new T.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0, depthWrite: false }) : null;
  const ghostFill = LEAN ? new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }) : null;
  const ghostCuts = LEAN ? S.instanced(S.geo.box(1, 1, 1), ghostMat, 24) : null;
  const ghostPlate = LEAN ? new T.Mesh(new T.CylinderGeometry(R + 0.45, R + 0.45, 0.2, 40), ghostFill) : null;
  const ghostRing = LEAN ? new T.Mesh(new T.TorusGeometry(R + 0.55, 0.22, 6, 44), ghostFill) : null;
  if (LEAN) { ghostPlate.visible = false; ghostRing.visible = false; ghostRing.rotation.x = Math.PI / 2; S.scene.add(ghostPlate, ghostRing); }
  const GD = { on: null, k: 0, w: null, x: 0, z: 0 };
  function demoKeys() {
    if (!S.lean || rm() || G.busy || G.choice || !LIVE.has(G.phase) || G.phase === 'set' || S.cardOpen) return [];
    const on = (k) => { const b = railBtn(k); return b && !b.classList.contains('is-off'); };
    const out = [];
    if (G.phase === 'pair') out.push('pick');
    if (on('space') && G.phase !== 'toy') out.push('split');
    if (on('click') && G.phase !== 'toy') out.push('serve');
    return out.filter((a) => !G.demoSeen[a]);
  }
  function maybeDemo() {
    if (!S.lean || GD.on || G.demoT) return;
    if (!demoKeys().length) return;
    const my = run, it = G.item;
    G.demoT = true;
    kit.after(rm() ? 0 : 900, () => { G.demoT = false; if (my === run && G.item === it) runDemo(my); });
  }
  async function runDemo(my) {
    const list = demoKeys();
    if (!list.length) return;
    const a = list[0];
    G.demoSeen[a] = true;
    const w = G.phase === 'pair' ? G.W[G.pickSide && G.pickSide !== 'same' ? G.picked : 0] : focusWheel();
    if (!w || !w.on) return;
    GD.on = a; GD.w = w; GD.k = 0;
    const st = { k: 0 };
    if (a === 'split') {
      const r = split({ base: baseOf(w), n: w.n }, C);
      if (r.tooTiny || r.glued) { GD.on = null; return maybeDemo(); }
      GD.N = w.b * r.n;
      const bl = { k: 0 }; BL.anim = bl; BL.x = w.x; BL.z = w.z;
      kit.tween(bl, { k: 0.55 }, 260, 'in').then(() => kit.tween(bl, { k: 0 }, 420, 'out')).then(() => { if (BL.anim === bl) BL.anim = null; });
      S.rail.glow('space', true);
    } else if (a === 'serve') { GD.x = w.x; GD.z = w.z; S.rail.glow('click', true); }
    else { S.rail.glow('left', true); }
    GD.st = st;
    await kit.tween(st, { k: 1 }, a === 'split' ? 1000 : 1500, 'linear');
    S.rail.glow('space', false); S.rail.glow('click', false); S.rail.glow('left', false); S.rail.glow('right', false);
    GD.on = null; ghostCuts.count(0); ghostCuts.commit(); ghostPlate.visible = false; ghostRing.visible = false;
    guideGlow();
    if (my === run) kit.after(500, () => { if (my === run) maybeDemo(); });
  }
  function stepDemo() {
    if (!GD.on) return;
    const k = GD.st ? GD.st.k : 0, w = GD.w, fade = Math.sin(Math.PI * Math.min(1, k));
    if (!w || !w.on || G.busy && GD.on !== 'serve') { ghostCuts.count(0); ghostCuts.commit(); ghostPlate.visible = false; ghostRing.visible = false; return; }
    if (GD.on === 'split') {
      const N = GD.N, s0 = -Math.PI / w.b, step = (2 * Math.PI) / N, r = R * w.size;
      for (let j = 0; j < N; j++) {
        const th = s0 + j * step + w.psi;
        ghostCuts.set(j, w.x + Math.sin(th) * r / 2, PY + 1.05, w.z - Math.cos(th) * r / 2, r, 0.06, 0.12, Math.PI / 2 - th);
      }
      ghostCuts.count(N); ghostCuts.commit(); ghostMat.opacity = 0.75 * fade;
    } else if (GD.on === 'serve') {
      // slide to the 0 post of rail A, then roll a quarter of the way
      const u = Math.min(1, k / 0.45), v = Math.max(0, (k - 0.45) / 0.55);
      ghostPlate.visible = true; ghostPlate.scale.set(w.size, 1, w.size);
      ghostPlate.position.set(GD.x + (RX0 - GD.x) * u + v * RAIL_L * 0.25, PY + 0.3, GD.z + (laneWheelZ('A', w.size) - GD.z) * u);
      ghostFill.opacity = 0.55 * fade;
    } else if (GD.on === 'pick') {
      const L2 = G.W[0], R2 = G.W[1]; if (!L2 || !R2) return;
      const u = k < 0.5 ? L2 : R2;
      ghostRing.visible = true; ghostRing.position.set(u.x, PY + 0.1, u.z); ghostRing.scale.setScalar(u.size);
      ghostFill.opacity = 0.8 * Math.sin(Math.PI * ((k * 2) % 1));
      S.rail.glow('left', k < 0.5); S.rail.glow('right', k >= 0.5);
    }
  }
  // the sound caption pill has one fixed slot in lean: the bottom-right corner of the play area
  let capT = 0;
  function capSlot(t) {
    if (t - capT < 0.4 || !kit.el) return; capT = t;
    const k = kit.el.getBoundingClientRect(), v = S.view.getBoundingClientRect();
    kit.el.style.setProperty('--ss-cap-r', `${Math.round(k.right - v.right + 12)}px`);
    kit.el.style.setProperty('--ss-cap-b', `${Math.round(k.bottom - v.bottom + 12)}px`);
  }

  // ── per frame ──
  const _blk = new T.Color();
  function writeWheels(dt, t) {
    for (const m of pieceMeshes.values()) m.n = 0;
    let nt = 0;
    for (const w of WHEELS) {
      w.g.visible = w.on;
      if (!w.on) continue;
      const N = w.b * w.n;
      if (w.N !== N || w.slot.length !== N) resetSlots(w);
      w.pop = Math.max(0, w.pop - dt * 2.6);
      w.sq = Math.max(0, w.sq - dt * 3);
      const bounce = rm() ? 0 : Math.sin((1 - w.sq) * Math.PI * 3) * w.sq * 0.08;
      w.g.position.set(w.x, PY + w.lift, w.z);
      w.g.scale.set(w.size * (1 + bounce), 1, w.size * (1 + bounce));
      const mesh = pieceMesh(N);
      const s0 = -Math.PI / w.b, step = (2 * Math.PI) / N;
      const k = Math.min(1, dt * 9);
      const ghost = w.kind === 'ghost';
      for (let j = 0; j < N; j++) {
        w.slot[j] += (w.slotT[j] - w.slot[j]) * k;
        const filled = isFilled(w, j);
        const ht = filled ? hFull(w) : H_EMPTY;
        w.h[j] += (ht - w.h[j]) * Math.min(1, dt * 12);
        const th = s0 + (w.slot[j] + 0.5) * step + w.psi;
        const off = w.pop * 0.42 * w.size;
        const px = w.x + Math.sin(th) * off, pz = w.z - Math.cos(th) * off;
        const y = PY + 0.24 + w.lift + w.pop * 0.3;
        const h = Math.max(0.05, w.h[j]);
        if (mesh.n < 80) mesh.set(mesh.n++, px, y, pz, w.size, h, w.size, -th, filled ? (ghost ? K.bananaHi : K.banana) : K.whiteShade);
        if (filled && !ghost && h > 0.3) {
          if (mesh.n < 80) mesh.set(mesh.n++, px, y + h, pz, w.size * 0.72, 0.2 * (h / H_FULL), w.size * 0.72, -th, K.bananaHi);
          const rr = N <= 4 ? [0.38, 0.62, 0.84] : N <= 8 ? [0.42, 0.74] : [0.5, 0.78];
          rr.forEach((r, q) => {
            if (nt >= 150) return;
            const rad = r * R * w.size, a = th + (N <= 4 ? (q - 1) * 0.35 : 0);
            const top = y + h + (r < 0.72 ? 0.2 * (h / H_FULL) : 0) + 0.06;
            const col = (j + q) % 3 === 0 ? K.red : (j + q) % 3 === 1 ? K.lime : K.green;
            tops.set(nt++, px + Math.sin(a) * rad, top, pz - Math.cos(a) * rad, w.size * (q % 2 ? 0.9 : 1.1), w.size * 0.6, w.size, a, col);
          });
        }
      }
    }
    for (const m of pieceMeshes.values()) { m.count(m.n); m.mesh.visible = m.n > 0; if (m.n) m.commit(); }
    tops.count(nt); tops.commit();
    void _blk; void t;
  }
  function writePaint(t) {
    let nb = 0, nh = 0, nk = 0;
    for (const p of G.paint) {
      if (p.len <= 0.001) continue;
      const z = LANE[p.lane] + (p.sub ? (p.sub === 1 ? -0.24 : 0.24) : 0);
      const thick = p.thin ? 0.22 : 0.5;
      paintBar.set(nb++, RX0 + p.len / 2, PY + 0.17, z, p.len, 1, thick, 0, p.col);
      if (p.hatch) for (let x = 0.2; x < p.len - 0.05 && nh < 160; x += 0.42) paintHatch.set(nh++, RX0 + x, PY + 0.18, z, 1, 1, thick / 0.5, 0.65);
      for (let x = p.seg; x <= p.len + 1e-4 && nk < 80; x += p.seg) paintTick.set(nk++, RX0 + x, PY + 0.2, z, 1, 1, thick / 0.5 + 0.1);
    }
    paintBar.count(nb); paintBar.commit(); paintHatch.count(nh); paintHatch.commit(); paintTick.count(nk); paintTick.commit();
    G.halfLit = Math.max(0, G.halfLit - 0.02);
    const hs = 1 + G.halfLit * 0.9 + (G.halfLit > 0 && !rm() ? Math.sin(t * 20) * 0.1 : 0);
    halfTops.set(0, 0, PY + 0.75, LANE.A + 0.3, hs); halfTops.set(1, 0, PY + 0.75, LANE.B + 0.3, hs);
    halfTops.count(2); halfTops.commit();
  }
  function writeBlade(dt, t) {
    const fw = focusWheel();
    const showB = BL.on && !G.rolling && fw && fw.on && LIVE.has(G.phase) || (BL.anim && fw);
    bladeG.visible = !!showB;
    ring.visible = !!(!G.rolling && fw && fw.on && fw.x === fw.hx && (G.phase === 'pair' ? G.pickSide && G.pickSide !== 'same' : LIVE.has(G.phase)));
    if (ring.visible) { ring.position.set(fw.x, PY + 0.06, fw.z); ring.scale.setScalar(fw.size); }
    if (!showB) return;
    const tx = BL.anim ? BL.x : fw.x, tz = BL.anim ? BL.z : fw.z;
    bladeG.position.x += (tx - bladeG.position.x) * Math.min(1, dt * 10);
    bladeG.position.z += (tz - bladeG.position.z) * Math.min(1, dt * 10);
    const k = BL.anim ? BL.anim.k : 0;
    BL.shake = Math.max(0, BL.shake - dt * 3);
    bladeG.position.y = PY + 4.7 - k * 3.5 + (rm() ? 0 : Math.sin(t * 1.6) * 0.15) + (rm() ? 0 : Math.sin(t * 50) * BL.shake * 0.12);
    bladeG.rotation.z = rm() ? 0 : Math.sin(t * 0.9) * 0.04;
    bladeG.scale.x = fw && fw.hx < -1 ? -1 : 1;   // the handle points away from the name tag
  }
  S.onFrame((dt, t) => {
    writeWheels(dt, t);
    writePaint(t);
    stepSpots();
    writeBlade(dt, t);
    stepBunting(t);
    if (S.lean) {
      if (signPost.visible !== signPin.shown) signPost.visible = signPin.shown;
      keepIn(tallyPin); keepIn(custPins.PIP); keepIn(custPins.BO); keepIn(sBubblePin);
      stepDemo(); capSlot(t);
    }
    // Tally: sways and counts under her breath at idle
    tally.obj.position.x = TH[0] + (rm() ? 0 : Math.sin(t * 0.7) * 0.35);
    tally.obj.material.rotation = rm() ? 0 : Math.sin(t * 1.6) * 0.03;
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) tally.setMood('happy'); }
    stat.obj.position.x = SP.x; stat.obj.position.z = SP.z; stat.y0 = SP.y + (SP.busy || rm() ? 0 : Math.max(0, Math.sin(t * 1.1)) * 0.25);
    stat.obj.userData.floor = SP.y;
    for (const k of Object.values(kids)) { k.spr.obj.material.rotation = rm() ? 0 : Math.sin(t * 1.3 + k.at[0]) * 0.04; }
    // idle: Static points by itself after 20 s (rung 1)
    const it = G.item;
    if ((LIVE.has(G.phase) && G.phase !== 'toy' && G.phase !== 'set' || G.choice) && it && !it.guided && !G.noHints && !S.cardOpen && !G.busy && !isRemix) {
      G.idle += dt;
      if (G.idle > 20 * ts()) { G.idle = 0; autoHint(); }
    }
    if (G.phase === 'toy') {
      G.toyT += dt / ts();
      const sec = (it && it.seconds) || 15;
      if (!G.busy && ((G.toyT >= sec && G.toyPresses >= 5) || G.toyT >= 25) && (S.settled(2000) || G.toyT > 45)) { G.phase = 'card'; endToy(); }
    }
  });

  // ── test hooks ──
  const hooks = {
    state() {
      const it = G.item;
      return { level: G.li + 1, item: G.ii, id: it && it.id, type: it && it.type, phase: G.phase, busy: G.busy,
        wheels: G.W.filter((w) => w.on).map((w) => ({ who: w.who, name: nm(w), n: w.n, size: w.size })), picked: G.pickSide, sel: G.sel,
        names: (focusWheel() && focusWheel().tape.map(fs)) || [], choice: G.choice ? { kind: G.choice.kind, sel: G.choice.sel, answer: G.choice.answer } : null,
        firstTry: G.log.filter((r) => r.first).length, reasons: G.log.filter((r) => r.reason).length, served: G.served, completed: G.completed, mode: ctx.mode,
        card: S.cardKind || (kit.cards.open ? kit.cards.current : null), played: G.list.length, stats: S.stats() };
    },
    get level() { return G.li + 1; },
    win() {
      run++; S.closeCard(); kit.cards.close(); if (G.choice) G.choice.done(0);
      const sl = slots(); G.log = [];
      for (let k = 0; k < sl.pairs; k++) G.log.push({ li: 5, id: 'w' + k, first: true, pair: true, reason: k < sl.reasons });
      G.completed = false; G.busy = false; finish();
    },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const press = async (k) => { await keys.press(k, 40); await kit.after(45); };
      let toyK = 0;
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 200, 40); continue; }
        if (G.choice) { const P = G.choice; const want = botChoice(P); await press(P.sel === want ? (S.lean ? 'space' : 'click') : 'right'); continue; }   // lean bar: SPACE PICK (CLICK hides)
        if (G.phase === 'toy') { if (G.toyPresses >= 9) { await kit.after(200); continue; } if (G.busy) { await kit.after(60); continue; } await press(['up', 'right', 'space', 'down', 'click', 'space', 'left', 'up', 'click'][toyK++ % 9]); await kit.after(420); continue; }
        if (G.busy || !LIVE.has(G.phase)) { await kit.after(60); continue; }
        const k = botKey();
        if (!k) { await kit.after(80); continue; }
        await press(k);
        await kit.after(40);
      }
      return G.completed;
    },
  };
  function botChoice(P) {
    const it = it0();
    const key = `${G.li}`;
    // one not-always-true reason per level (levels 4–6) and one missed card per level (levels 2–3), so both feedback paths run
    if (P.kind === 'because' && !it.guided && !G.botReason[key] && G.li >= 3 && !isRemix && G.pickSide === sideOf(it.left, it.right)) {
      const w = Array.from({ length: P.n }, (_, k) => k).find((k) => k !== P.answer && !P.gone.has(k));
      if (w != null) { if (P.sel === w) G.botReason[key] = true; return w; }
    }
    if (['size', 'match', 'critique', 'pattern'].includes(P.kind) && !G.botCard[key]) {
      const w = Array.from({ length: P.n }, (_, k) => k).find((k) => k !== P.answer && !P.gone.has(k));
      if (w != null) { if (P.sel === w) G.botCard[key] = true; return w; }
    }
    return P.answer;
  }
  function botKey() {
    const it = it0();
    if (G.phase === 'set') return 'click';
    if (G.phase === 'wheel' && it.type === 'make' && !it.guided && !G.botWrong[G.li]) {
      // one early SERVE per level: a plate with the right amount but the old name (or too little)
      const w = G.W[0];
      if (w.fill.size >= 1 && nm(w)[0] > 0 && (judgeMake(nm(w), it.order, it.needName) !== 'served' && judgeMake(nm(w), it.order, it.needName) !== 'sameSpot')) { G.botWrong[G.li] = true; return 'click'; }
    }
    if (G.phase === 'pair' && !it.guided && !it.remix && !G.botWrong[G.li] && G.firstServe) {
      const want = sideOf(it.left, it.right);
      const bad = want === 'left' ? 'right' : 'left';
      if (G.pickSide !== bad) return bad;
      G.botWrong[G.li] = true; return 'click';
    }
    return wantKey();
  }

  window.__game = hooks;
  start();

  return {
    destroy() {
      alive = false; run++;
      for (const off of offs) off();
      hideChalk();
      if (kit.el) { kit.el.classList.remove('ss-on', 'ss-choosing'); kit.el.style.removeProperty('--ss-cap-r'); kit.el.style.removeProperty('--ss-cap-b'); }
      try { for (const g of sectorGeo.values()) g.dispose(); ring.geometry.dispose(); } catch (_) { /* gone */ }
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() {},
    resume() { if (G.lastSay && kit.settings.readAloud && G.phase !== 'done') sfx.say(G.lastSay); },
  };
}
