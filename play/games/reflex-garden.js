// MAKEY MAKEY WORLD — play/games/reflex-garden.js  ·  "Sense, Think, Act" (sci-08, 4-LS1-2)
// Spec: docs/curriculum/games/reflex-garden.md. Content: web/data/quests/sci-08.json → play.config.
// Look: docs/design/07 (2.5D toybox in a bezel) on the shared stage (play/kit/stage25d.js), green science bezel,
// the clip palette of docs/design/08 §5. Screen: docs/design/11 (lean) + 12 (show less, one type system).
//
// The model (spec §1): the Greenhouse at Spark Works. One animal at a time sits large on the leaf table with five
// marked parts. A length of orange yarn starts at the cue (the lamp, a finger, a rustling leaf, a flower …). LEFT and
// RIGHT move the yarn's free end from part to part, the big pad ties it. Three ties, then the big pad sends a message:
// a soft banana dot runs along the yarn the child laid, and the animal does what THAT path would make it do. A right
// path (sense organ → brain → muscles) plays the response; any other path plays out as a gag in the scene (the ear
// waits on a little chair for a sound that never comes, the legs dance with a "?", the stomach gurgles). Then the
// child is the animal for three timed tries: the garden clock measures each wait in hundredths of a second and a dot
// drops on the paper strip; the middle dot is ringed. Ms. Watt's logged times are an equal, calm choice every round.
//
// Pure, DOM-free functions are exported for Node tests: partsOf, roleOf, nextPart, judgePath, judgeFork, roundTime,
// classify, middle, stripRange, logFor, judgeCard, stopCard, starsFor, selfTest
//   node -e "import('./web/play/games/reflex-garden.js').then(m=>console.log(m.selfTest(require('./web/data/quests/sci-08.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';

export const meta = {
  id: 'reflex-garden', title: 'Sense, Think, Act', pathway: 'sci',
  controls: ['left', 'right', 'space', 'click'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure core ───────────────────────────────────────────
export function partsOf(animal, cfg) { const a = cfg && cfg.animals && cfg.animals[animal]; return (a && a.parts) || []; }
export function partOf(animal, id, cfg) { return partsOf(animal, cfg).find((p) => p.id === id) || null; }
/** 'sense' | 'brain' | 'muscle' | 'other' */
export function roleOf(animal, id, cfg) { const p = partOf(animal, id, cfg); return p ? p.role : 'other'; }
/** The next untied part in list order (dir +1 / -1), wrapping; `skip` parts are passed over. */
export function nextPart(animal, yarnAt, tied, dir, cfg) {
  const ps = partsOf(animal, cfg), n = ps.length, skip = tied || [];
  if (!n) return null;
  let i = ps.findIndex((p) => p.id === yarnAt);
  if (i < 0) i = dir > 0 ? -1 : 0;
  for (let k = 1; k <= n; k++) { const j = (((i + dir * k) % n) + n) % n; if (!skip.includes(ps[j].id)) return ps[j].id; }
  return yarnAt;
}
export function firstFree(animal, tied, cfg) { const p = partsOf(animal, cfg).find((x) => !(tied || []).includes(x.id)); return p ? p.id : null; }
/** Judge a laid path by the first stop that departs from item.path (spec §4.2). */
export function judgePath(item, tied, cfg) {
  const path = item.path || [], A = item.animal;
  for (let i = 0; i < 3; i++) {
    if (tied[i] === path[i]) continue;
    const r = roleOf(A, tied[i], cfg);
    let key = 'notOnPath';
    if (i === 0) key = r === 'sense' ? 'wrongSense' : r === 'brain' ? 'brainFirst' : 'notOnPath';
    else if (i === 1) key = r === 'muscle' ? 'skipBrain' : 'notOnPath';
    else key = r === 'muscle' ? 'wrongMuscle' : 'notOnPath';
    return { ok: false, firstOff: i, key, part: tied[i] };
  }
  return { ok: true, firstOff: -1, key: 'arrived' };
}
/** The fork's second branch: one more stop tied to the brain. */
export function judgeFork(item, partId, cfg) {
  const want = item.fork2 && item.fork2.last;
  if (partId === want) return { ok: true, firstOff: -1, key: 'arrived' };
  return { ok: false, firstOff: 2, key: roleOf(item.animal, partId, cfg) === 'muscle' ? 'wrongMuscle' : 'notOnPath', part: partId };
}
/** Milliseconds → whole hundredths of a second (never thousandths: no false precision). */
export const roundTime = (ms) => Math.max(0, Math.round((Number(ms) || 0) / 10));
export function classify(ms, cfg) {
  const T = (cfg && cfg.timing) || {};
  const s = (Number(ms) || 0) / 1000;
  if (s < (T.tooSoonUnder == null ? 0.1 : T.tooSoonUnder)) return 'tooSoon';
  if (s >= (T.tooLongFrom == null ? 3 : T.tooLongFrom)) return 'tooLong';
  return 'ok';
}
/** The middle of an odd-length list (the summary is always the middle, never the smallest). */
export function middle(times) { const t = (times || []).slice().sort((a, b) => a - b); return t.length ? t[Math.floor(t.length / 2)] : null; }
export function stripRange(times) { const m = Math.max(0, ...(times || []).map(Number)); return m <= 60 ? 60 : m <= 100 ? 100 : 300; }
export function logFor(item, cfg) {
  const L = (cfg && cfg.timing && cfg.timing.wattLog) || {};
  const key = item.as === 'bee' && item.cue === 'light' && L.bee ? 'bee' : item.cue;
  return (L[key] || L.light || []).slice();
}
export const judgeCard = (item, index) => index === item.answer;
const RESPONSE_DOES = [[/freez|holds? still/i, 'holds still'], [/pulls? in/i, 'pulls in'], [/\bOUT\b/, 'pushes out'], [/hops/i, 'hop away'],
  [/under a leaf/i, 'fly to cover'], [/flies/i, 'fly'], [/tongue/i, 'flick the tongue'], [/jumps/i, 'jump away'], [/taps?/i, 'tap the pad']];
const MUSCLE_DOES = { handMuscles: 'move the hand', bodyMuscles: 'move the body', legMuscles: 'move the legs', wingMuscles: 'beat the wings', tongueMuscle: 'flick the tongue' };
const OTHER_IS = { stomach: 'holds lunch', shell: 'a hard home', tail: 'a fluffy tail', stinger: 'for stinging' };
/** The little card a stop shows when the message reaches it. */
export function stopCard(animal, partId, item, cfg) {
  const p = partOf(animal, partId, cfg); if (!p) return '';
  if (p.role === 'sense') return `takes in ${p.takes || 'information'}`;
  if (p.role === 'brain') return 'works on it';
  if (p.role === 'muscle') {
    const right = item && ((item.path && item.path[2] === partId && !item.forkStage) || (item.fork2 && item.forkStage && item.fork2.last === partId));
    const resp = item && (item.forkStage && item.fork2 ? item.fork2.response : item.response);
    if (right && resp) { const m = RESPONSE_DOES.find(([re]) => re.test(resp)); if (m) return m[1]; }
    return MUSCLE_DOES[partId] || 'moves';
  }
  return OTHER_IS[partId] || 'not on this path';
}
const nums = (s) => (String(s == null ? '' : s).match(/\d+/g) || []).map(Number);
/** Stars (spec §4): 1 = the garden path is whole; 2 = ≥ 11 of 15 first-try (scaled to the scored answers played);
 *  3 = also both starThree cards right with no hint. No star depends on any time. */
export function starsFor(s = {}, cfg = {}) {
  const [need = 11, of = 15] = nums(cfg.two);
  const scored = Math.max(1, s.scored || of);
  const two = (s.firstTry || 0) >= Math.ceil((need / of) * scored - 1e-9);
  return 1 + (two ? 1 : 0) + (two && s.starThree ? 1 : 0);
}
export function fill(s, o) { return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] != null ? o[k] : m)); }
const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

export function selfTest(config) {
  const f = [];
  const C = config || {};
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  // the pure core on a tiny body
  const T = { animals: { t: { parts: [{ id: 'e', role: 'sense', takes: 'light' }, { id: 'a', role: 'sense', takes: 'sound' }, { id: 'b', role: 'brain' }, { id: 'm', role: 'muscle' }, { id: 'o', role: 'other' }] } } };
  const it = { animal: 't', path: ['e', 'b', 'm'] };
  eq(judgePath(it, ['e', 'b', 'm'], T).key, 'arrived', 'judge right');
  eq(judgePath(it, ['a', 'b', 'm'], T).key, 'wrongSense', 'judge wrongSense');
  eq(judgePath(it, ['b', 'e', 'm'], T).key, 'brainFirst', 'judge brainFirst');
  eq(judgePath(it, ['e', 'm', 'b'], T), { ok: false, firstOff: 1, key: 'skipBrain', part: 'm' }, 'judge skipBrain');
  eq(judgePath(it, ['o', 'b', 'm'], T).key, 'notOnPath', 'judge notOnPath');
  eq(judgePath(it, ['e', 'b', 'o'], T).key, 'notOnPath', 'judge stop 3 other');
  eq([nextPart('t', 'e', ['a'], 1, T), nextPart('t', 'e', [], -1, T), nextPart('t', 'o', ['e'], 1, T)], ['b', 'o', 'a'], 'nextPart');
  eq([roundTime(344), roundTime(345.2), middle([34, 29, 38]), stripRange([34, 70]), stripRange([120])], [34, 35, 34, 100, 300], 'time maths');
  eq([classify(50, {}), classify(300, {}), classify(3100, {})], ['tooSoon', 'ok', 'tooLong'], 'classify');
  if (!C.animals) return f;
  // animals: exactly five parts, one brain, a sense with `takes`, a muscle
  for (const [name, a] of Object.entries(C.animals)) {
    const ps = a.parts || [];
    if (ps.length !== 5) f.push(`${name}: ${ps.length} parts, want exactly 5`);
    if (new Set(ps.map((p) => p.id)).size !== ps.length || new Set(ps.map((p) => p.label)).size !== ps.length) f.push(`${name}: part ids/labels repeat`);
    if (ps.filter((p) => p.role === 'brain').length !== 1) f.push(`${name}: needs exactly one brain`);
    if (!ps.some((p) => p.role === 'sense') || ps.some((p) => p.role === 'sense' && !p.takes)) f.push(`${name}: sense parts need takes`);
    if (!ps.some((p) => p.role === 'muscle')) f.push(`${name}: no muscle`);
    for (const p of ps) if (String(p.label).length > 18) f.push(`${name}.${p.id}: label over 18 chars`);
  }
  const okPath = (A, p, where) => {
    if (!C.animals[A]) { f.push(`${where}: unknown animal ${A}`); return; }
    if (!Array.isArray(p) || p.length !== 3) { f.push(`${where}: path needs 3 stops`); return; }
    const roles = p.map((id) => (partOf(A, id, C) ? roleOf(A, id, C) : 'missing'));
    eq(roles, ['sense', 'brain', 'muscle'], `${where} path roles`);
  };
  const T2 = C.timing || {};
  let std = 0, scored = 0;
  const LIM = { cue: 40, response: 49, story: 125, prompt: 135, ask: 91, after: 167 };
  for (const lv of C.levels || []) {
    const laid = [];
    const answers = [];
    lv.items.forEach((d, k) => {
      const id = `L${lv.id}.${k + 1}`;
      if (!d.extra && !d.spicy) { std++; if (d.scored) scored += d.type === 'relay' ? (d.legs || []).length : 1; }
      for (const [key, max] of Object.entries(LIM)) if (d[key] && String(d[key]).length > max) f.push(`${id}: ${key} over ${max} chars`);
      if (d.type === 'wire') {
        okPath(d.animal, d.path, id); laid.push(d.path);
        if (d.fork) {
          const l = d.fork2 && d.fork2.last;
          if (roleOf(d.animal, l, C) !== 'muscle' || l === d.path[2]) f.push(`${id}: fork2.last must be another muscle`);
        }
      }
      if (d.type === 'relay') {
        const legs = d.legs || [];
        legs.forEach((g, j) => { okPath(g.animal, g.path, `${id} leg ${j + 1}`); if (g.cue && g.cue.length > 40) f.push(`${id} leg ${j + 1}: cue over 40`); });
        if (new Set(legs.map((g) => g.animal)).size !== 3) f.push(`${id}: relay needs three animals`);
        if (new Set(legs.map((g) => (partOf(g.animal, g.path[0], C) || {}).takes)).size !== 3) f.push(`${id}: relay needs three kinds of information`);
        if (new Set(legs.map((g) => g.path[2])).size !== 3) f.push(`${id}: relay needs three different muscles`);
      }
      if (d.type === 'cut') {
        const b = d.between || [];
        if (!laid.some((p) => p.some((x, j) => x === b[0] && p[j + 1] === b[1]))) f.push(`${id}: cut.between is not two neighbouring stops of a path laid earlier`);
      }
      if (d.type === 'time') {
        if (!C.animals[d.as]) f.push(`${id}: time as unknown animal`);
        if (!T2.cues || !T2.cues[d.cue]) f.push(`${id}: cue ${d.cue} not in timing.cues`);
        const log = logFor(d, C);
        if (log.length !== (T2.trials || 3) || log.some((n) => !Number.isInteger(n) || n < 15 || n > 99)) f.push(`${id}: wattLog needs ${T2.trials || 3} whole numbers 15–99`);
      }
      if (d.choices) {
        if (d.choices.length !== 3) f.push(`${id}: needs three choices`);
        for (const c of d.choices) if (String(c).length > 77) f.push(`${id}: choice over 77 chars`);
        if (d.type !== 'notice' && !(d.answer >= 0 && d.answer < d.choices.length)) f.push(`${id}: answer out of range`);
        if (d.type !== 'notice' && d.answer != null) answers.push(d.answer);
      }
      if (d.log === 'watt') {
        const L = T2.wattLog || {};
        const ml = middle(L.light), mc = middle(L.choice);
        const txt = `${d.story || ''} ${d.ask || ''}`;
        if (!(mc > ml)) f.push(`${id}: two pads' middle must be larger`);
        if (!txt.includes(String(ml)) || !txt.includes(String(mc))) f.push(`${id}: the card must quote the middles ${ml} and ${mc}`);
        eq(nums(d.story), [...(L.light || []), ...(L.choice || [])], `${id}: story lists the logged numbers`);
      }
    });
    if (answers.length >= 3 && new Set(answers).size < 2) f.push(`level ${lv.id}: every answer is the same choice`);
  }
  if ((C.levels || []).length) {
    if (std < 18 || std > 22) f.push(`standard run has ${std} items, want 18–22`);
    if (scored !== 15) f.push(`standard run has ${scored} scored answers, want 15`);
  }
  // child-facing words (guards 1, 3, 6)
  const BAD = /\b(wrong|reflex|nerve wire|best|record|beat|winner|too slow|fastest)\b/i;
  const scan = (x, p, item) => {
    if (typeof x === 'string') {
      if (BAD.test(x)) f.push(`banned word in ${p}: "${x.match(BAD)[0]}"`);
      if (/\bwires?\b/i.test(x) && !(item && item.twist === 'ohmWire') && !/^model|^honest|^pads|^path/.test(p)) f.push(`"wire" outside the finale card: ${p}`);
      return;
    }
    if (Array.isArray(x)) x.forEach((v, k) => scan(v, `${p}[${k}]`, item));
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (k === 'type' || k === 'twist' || k === 'log' || k === 'from') continue; scan(v, `${p}.${k}`, item); }
  };
  (C.levels || []).forEach((lv) => lv.items.forEach((d, k) => scan(d, `L${lv.id}.${k + 1}`, d)));
  scan(C.feedbackLines, 'feedbackLines'); scan(C.hints, 'hints');
  // lean balloon lines: ≤ 12 words (docs/design/11)
  const bal = [];
  (C.levels || []).forEach((lv) => lv.items.forEach((d, k) => { for (const key of ['story', 'prompt', 'after', 'ask']) if (d[key]) bal.push([`L${lv.id}.${k + 1}.${key}`, d[key]]); if (d.fork2) bal.push([`L${lv.id}.${k + 1}.fork2`, d.fork2.prompt]); for (const g of d.legs || []) bal.push([`L${lv.id} leg`, g.say]); }));
  for (const [k, v] of Object.entries(C.feedbackLines || {})) bal.push([`feedback.${k}`, v]);
  for (const [k, v] of Object.entries(C.hints || {})) v.forEach((x, j) => { if (j) bal.push([`hint.${k}.${j}`, x]); });
  for (const [where, line] of bal) if (words(line) > 12) f.push(`${where}: a balloon line over 12 words`);
  return f;
}

// ─────────────────────────────────────────── the scene ───────────────────────────────────────────
const INK = '#1f1a2e';
const K = {
  green: '#00b85c', greenHi: '#35dc8a', greenShade: '#00873f', greenDeep: '#00552a', lime: '#8be12a', limeHi: '#b6f25c', limeUi: '#8ec640', limeShade: '#5fae12',
  banana: '#ffd21a', bananaHi: '#ffe566', bananaShade: '#e0a400', orange: '#ff6a13', orangeHi: '#ff9450', orangeDeep: '#8f2f00', feeler: '#ff8a1e',
  red: '#e8112d', redHi: '#ff5068', white: '#ffffff', whiteShade: '#e3e6ec', gray: '#9ea3a8', grayHi: '#c5c9ce', grayShade: '#6f757c', grayDeep: '#3f444b',
  tint: '#cdf5dc', trace: '#9be8bb', pink: '#ff9ec4',
};
const TABLE_Y = 1.25;
const H_MAIN = 7.2;
const X_WIRE = -0.1, X_PANEL = -1.9, K_PANEL = 0.78;
const OHM_AT = [-12.2, 0, 0.6];
const STATIC_R = [10.9, 0, 1.6], STATIC_L = [-7.7, 0, 2.6];
const LAMP_AT = [-5.6, 9.3, 0];
const YARN_COLS = [K.orange, K.redHi, K.green];

// Each part: [u, v] on the drawing (0..1, v down), label side and the label's own [u, v] (outside the outline).
const PARTS_AT = {
  you: { eyes: [0.6, 0.22, 'r', 0.84, 0.14], ears: [0.465, 0.25, 'l', 0.24, 0.27], brain: [0.52, 0.155, 'l', 0.3, 0.04], handMuscles: [0.71, 0.5, 'r', 0.98, 0.44], stomach: [0.5, 0.57, 'r', 0.98, 0.66] },
  snail: { skin: [0.875, 0.37, 'r', 1.04, 0.33], eyeSpots: [0.74, 0.215, 'l', 0.6, 0.13], brain: [0.8, 0.58, 'r', 1.02, 0.56], bodyMuscles: [0.58, 0.84, 'r', 1.0, 0.8], shell: [0.36, 0.52, 'l', 0.12, 0.64] },
  rabbit: { ears: [0.645, 0.15, 'l', 0.48, 0.09], eyes: [0.775, 0.4, 'r', 0.98, 0.3], brain: [0.66, 0.46, 'r', 0.98, 0.52], legMuscles: [0.35, 0.8, 'l', 0.08, 0.88], tail: [0.165, 0.6, 'l', 0.02, 0.6] },
  bee: { eyes: [0.845, 0.53, 'r', 1.02, 0.67], antennae: [0.885, 0.28, 'r', 1.02, 0.19], brain: [0.74, 0.47, 'r', 1.02, 0.43], wingMuscles: [0.6, 0.56, 'b', 0.62, 0.86], stinger: [0.15, 0.62, 'l', 0.03, 0.7] },
  frog: { eyes: [0.69, 0.34, 'r', 0.9, 0.24], brain: [0.62, 0.45, 'b', 0.5, 0.3], tongueMuscle: [0.8, 0.565, 'r', 0.98, 0.6], legMuscles: [0.3, 0.8, 'l', 0.08, 0.86], skin: [0.4, 0.56, 'l', 0.1, 0.5] },
};
// Where each cue object sits, in the animal's [u, v] (the lamp hangs in the room).
const CUE_AT = { leaf: [-0.12, 0.42], finger: [1.12, 0.2], flower: [1.16, 0.74], smell: [1.12, 0.06], bug: [1.15, 0.42], bugL: [-0.12, 0.5], shadow: [1.08, 0.02],
  drops: [0.5, -0.12], hiss: [-0.16, 0.18], carrot: [1.14, 0.8] };
const GOAL = [
  [/hand taps/i, 'Make your hand tap the pad.'], [/pulls into/i, 'Make the snail pull in.'], [/freezes/i, 'Make the rabbit freeze.'],
  [/bee flies to the flower/i, 'Make the bee fly to the flower.'], [/flicks out its tongue/i, 'Make the frog flick its tongue.'], [/jumps away/i, 'Make the frog jump away.'],
  [/comes OUT/i, 'Make the snail come out.'], [/hops away/i, 'Make the rabbit hop away.'], [/under a leaf/i, 'Make the bee fly under a leaf.'],
];
const goalFor = (resp) => { const m = GOAL.find(([re]) => re.test(resp || '')); return m ? m[1] : `Make it happen: ${String(resp || '').toLowerCase()}`; };
// Short instruction lines (≤ 8 words, docs/design/11) for the moments the config does not word itself.
const LINES = {
  toy: 'Try every pad.',
  send: 'Send a message down the yarn.',
  ready: 'Time it, or use Ms. Watt\'s times?',
  calm: 'Show each logged time with the big pad.',   // the key says SHOW
  calmPath: 'Send a message for each logged time.',
  timeIt: 'We will time it',
  watt: 'Show Ms. Watt\'s times',
  fork: 'Same eyes, same brain. Where now?',
  watch: 'Watch the message go.',
  middle: 'middle',
  sprinkler: 'The sprinkler is on!',
  allThree: 'One sprinkler, three answers.',
  spicyTitle: 'Your own setup',
  remixTitle: 'Test lab',
  pickChange: 'Pick one thing to change.',
  stays: 'What will stay the same?',
  plain: 'Five tries the plain way.',
  changed: 'Five tries with the change.',
  whatChanged: 'What was the one thing you changed?',
  notice2: 'What do you notice about the two middles?',
  spread: 'What do you notice about the spread?',
  mixed: 'Not a fair test of speed: two kinds of cue.',
  jumpedBug: 'The frog jumped away from a tiny bug! Bug: LEFT. Shadow: RIGHT.',
};
const STAY_CHOICES = ['The same person, pad and computer.', 'Everything changes at once.', 'Only the clock.'];
const NOTICE_MID = ['The changed middle is bigger.', 'About the same.', 'The changed middle is smaller.'];
const NOTICE_SPREAD = ['The changed dots spread out more.', 'About the same spread.', 'The changed dots bunch closer.'];

// A small config so the game runs on its own (?game=reflex-garden with no quest): two levels from the real lesson.
const FALLBACK = {
  animals: {
    you: { label: 'YOU', parts: [{ id: 'eyes', label: 'eyes', role: 'sense', takes: 'light' }, { id: 'ears', label: 'ears', role: 'sense', takes: 'sound' }, { id: 'brain', label: 'brain', role: 'brain' }, { id: 'handMuscles', label: 'hand muscles', role: 'muscle' }, { id: 'stomach', label: 'stomach', role: 'other' }] },
    snail: { label: 'SNAIL', parts: [{ id: 'skin', label: 'skin of the feeler', role: 'sense', takes: 'touch' }, { id: 'eyeSpots', label: 'eye spots', role: 'sense', takes: 'light' }, { id: 'brain', label: 'brain', role: 'brain' }, { id: 'bodyMuscles', label: 'body muscles', role: 'muscle' }, { id: 'shell', label: 'shell', role: 'other' }] },
  },
  timing: { trials: 3, waitMin: 1.5, waitMax: 4, tooSoonUnder: 0.1, tooLongFrom: 3, cues: { light: 'lamp', touch: 'feeler' }, wattLog: { light: [34, 29, 38], touch: [27, 31, 25] } },
  stars: { two: '11 or more of the 15' },
  levels: [
    { id: 1, name: 'The wait', newIdea: 'There is always a wait. A message is on its way.', items: [
      { type: 'time', as: 'you', cue: 'light', scored: false, prompt: 'Tap the big pad when the lamp lights.', after: 'Three tries, three waits. None of them zero.' },
      { type: 'wire', scored: true, animal: 'you', cue: 'The garden lamp lights.', response: 'Your hand taps the pad.', path: ['eyes', 'brain', 'handMuscles'], prompt: 'Where does the message go first?', after: 'Eyes, brain, hand muscles. That is where your wait went.' }] },
    { id: 2, name: 'Snail: touch', newIdea: 'Skin takes in touch and tells the brain.', items: [
      { type: 'wire', scored: true, animal: 'snail', cue: 'A finger touches the feeler.', response: 'The snail pulls into its shell.', path: ['skin', 'brain', 'bodyMuscles'], after: 'Skin, brain, body muscles.' },
      { type: 'cut', scored: true, animal: 'snail', between: ['skin', 'brain'], story: 'Static borrows the yarn between the skin and the brain.', ask: 'Ohm touches the feeler again. What happens?', choices: ['The snail pulls in anyway.', 'Nothing. The message never reaches the brain.', 'The snail pulls in twice as fast.'], answer: 1, after: 'No path to the brain, so no muscle is told to pull.' }] },
  ],
  feedbackLines: {
    yarn: '{part}.', tied: 'Tied to the {part}.', arrived: '{sense}, brain, {muscle}. The message arrived.',
    skipBrain: 'Open circuit! The muscles got a message. Who decided what it means?',
    wrongSense: 'Open circuit! The {part}: waiting for {takes}. What came in?',
    brainFirst: 'Open circuit! The brain has nothing to work on yet.',
    wrongMuscle: 'Open circuit! The message reached the {part}. Is that what happened?',
    notOnPath: 'Open circuit! The {part} has no idea what to do.',
    tooSoon: 'Too soon! That was a guess. Wait for the cue.', tooLong: 'The message got lost on the way. Try again.',
    time: '{n} hundredths of a second.', middle: 'Three tries: {a}, {b}, {c}. The middle one is {m}.',
    wrongPad: 'The frog licked a shadow! Bug: LEFT. Shadow: RIGHT.', cardOff: 'Open circuit! Trace the path. Which stop does it ask about?',
    observed: 'Thank you. That goes in the garden log.',
  },
  hints: {
    wire: ['(points)', 'What kind of information is this? Which part takes it in?', 'A doorbell rings: ears, brain, legs.', 'Static ties the first stop. You tie the next two.'],
    idea: ['(points)', 'Look at your three dots. Is any at zero?', 'Catching a ball takes a moment too.', 'Static crosses out one answer.'],
    cut: ['(points)', 'Which two stops did that piece join?', 'A doorbell with its cord cut never rings.', 'Static crosses out one answer.'],
    card: ['(points)', 'Which stop takes it in? Which works on it?', 'Smell toast: nose, brain, legs.', 'Static crosses out one answer.'],
    compare: ['(points)', 'What was the one thing that changed?', 'Choosing shoes first takes longer.', 'Static points at what changed.'],
  },
  captions: {
    yarn: 'tik: the yarn end moves', tie: 'tok: the yarn is tied', send: 'pip: a message sets off', stop: 'plink: the message reaches a stop',
    respond: 'ta-da: the animal responds', dance: 'boing boing: the legs dance by themselves', gurgle: 'glorp: the stomach gurgles', lamp: 'ding: the garden lamp is on',
    rustle: 'shhk: a leaf rustles', touch: 'tap: the feeler touches', clock: 'tick: a dot lands on the strip', middle: 'ring: the middle dot is ringed',
    tooSoon: 'whoops: that was a guess', sprinkler: 'tss tss tss: the sprinkler comes on', static: 'kssh: Static borrows a piece of yarn',
  },
  remix: { changes: ['the other hand', 'eyes closed, sound only', 'after ten jumping jacks', 'the feeler on your shoulder', 'something else'], saveKey: 'myTrials', maxSaved: 5 },
  done: 'The garden path is whole.',
};

const GAME_CSS = `
.rg-shell .s25-view{background:#9be7ff}
.rg-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden;will-change:transform}
.rg-yarn{fill:none;stroke-linecap:round;stroke-linejoin:round}
.rg-lab{display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:3px 10px 4px;border-radius:12px;background:#fff;border:3px solid ${INK};box-shadow:2px 2px 0 ${INK};
  font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);text-transform:uppercase;line-height:1.1;color:${INK};transition:background .15s,transform .15s}
.rg-lab.is-r{align-items:flex-start}.rg-lab.is-l{align-items:flex-end}
.rg-lab.is-at{background:${K.limeHi}}
.rg-lab.is-tied{background:#ffe3c9}
.rg-lab.is-pop{animation:rg-pop .35s ease-out}
.rg-lab.is-wob{animation:rg-wob .5s ease-in-out 3}
.rg-lab i{font-style:normal;font-family:var(--font-read);font-weight:600;font-size:15px;letter-spacing:0;text-transform:none;color:#3d3654}
.rg-lab i:empty{display:none}
@keyframes rg-pop{0%{transform:scale(.8)}60%{transform:scale(1.12)}100%{transform:none}}
@keyframes rg-wob{25%{transform:rotate(-6deg)}75%{transform:rotate(6deg)}}
.s25[data-motion=reduced] .rg-lab.is-wob{animation:none;outline:3px dashed ${K.red}}
.rg-cuetag{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:2;padding:3px 11px 4px;border-radius:10px;background:#fffdf3;border:3px solid ${INK};box-shadow:2px 2px 0 ${INK};font-family:var(--font-read);font-weight:600;font-size:17px;color:${INK};white-space:nowrap}
.rg-cuetag[hidden]{display:none}
.rg-shell:not(.s25--full) .rg-cuetag{left:auto;right:14px;transform:none}
.rg-goal{position:absolute;left:14px;top:12px;max-width:min(560px,52%);padding:8px 16px 9px;border-radius:14px;background:#fff;border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};
  font-family:var(--font-read);font-weight:700;font-size:var(--type-m);line-height:1.2;color:${INK};z-index:3}
.rg-goal:empty{display:none}
.rg-bal{position:relative;width:max-content;max-width:230px;white-space:normal;padding:10px 15px 11px;border-radius:20px;background:#fff;border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};
  font-family:var(--font-read);font-weight:600;font-size:var(--type-s);line-height:1.28;color:${INK}}
.rg-bal::before,.rg-bal::after{content:'';position:absolute;pointer-events:none}
.rg-bal::before{bottom:-21px;left:26px;width:24px;height:20px;background:${INK};clip-path:polygon(0 0,100% 0,0 100%)}
.rg-bal::after{bottom:-13px;left:30px;width:15px;height:14px;background:#fff;clip-path:polygon(0 0,100% 0,0 100%)}
.rg-bal.is-r::before{left:auto;right:26px;clip-path:polygon(0 0,100% 0,100% 100%)}.rg-bal.is-r::after{left:auto;right:30px;clip-path:polygon(0 0,100% 0,100% 100%)}
.rg-bal.is-new{animation:rg-pop .3s ease-out}
.rg-panel{position:absolute;right:16px;top:14px;bottom:14px;width:min(42%,470px);display:flex;flex-direction:column;gap:10px;align-items:stretch;justify-content:flex-start;pointer-events:none;z-index:2}
.rg-panel[hidden]{display:none}
.rg-clock{align-self:center;display:flex;align-items:center;gap:14px;padding:8px 16px 8px 10px;border-radius:22px;background:${K.grayHi};border:4px solid ${INK};box-shadow:4px 4px 0 ${INK}}
.rg-clock[hidden]{display:none}
.rg-clock svg{display:block;width:92px;height:92px}
.rg-read{display:flex;flex-direction:column;align-items:center;min-width:104px;padding:2px 10px 4px;border-radius:12px;background:#fff;border:3px solid ${INK}}
.rg-read b{font-family:var(--font-shout);font-weight:400;font-size:56px;line-height:1;color:${INK}}
.rg-read span{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);text-transform:uppercase;color:#4a4458}
.rg-read.is-new b{animation:rg-pop .35s ease-out}
.rg-strips{display:flex;flex-direction:column;gap:8px}
.rg-strips:empty{display:none}
.rg-strip{position:relative;padding:4px 16px 22px;border-radius:8px;background:#fff;border:3px solid ${INK};box-shadow:3px 3px 0 ${INK}}
.rg-strip__lab{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);text-transform:uppercase;color:#4a4458;height:18px;line-height:18px}
.rg-strip__band{position:relative;height:34px;border-bottom:3px solid ${INK}}
.rg-strip__tick{position:absolute;bottom:-3px;width:2px;height:9px;background:${INK};transform:translateX(-1px)}
.rg-strip__n{position:absolute;top:100%;margin-top:3px;transform:translateX(-50%);font-family:var(--font-label);font-size:14px;color:#4a4458}
.rg-strip__dot{position:absolute;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:${INK};border:3px solid ${INK};transition:left .6s cubic-bezier(.3,1.3,.6,1),bottom .3s;animation:rg-drop .4s ease-out}
.rg-strip__dot.is-ring{background:#fff}
.rg-strip__dot.is-mid{box-shadow:0 0 0 4px ${K.lime},0 0 0 6px ${INK}}
.rg-strip__mid{position:absolute;top:-17px;transform:translateX(-50%);font-family:var(--font-label);font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:${K.greenDeep};transition:left .6s}
@keyframes rg-drop{0%{transform:translateY(-40px);opacity:0}70%{transform:translateY(3px);opacity:1}100%{transform:none}}
.s25[data-motion=reduced] .rg-strip__dot{animation:none;transition:none}
.rg-tiles{display:flex;flex-direction:column;gap:9px;margin-top:auto}
.rg-tiles:empty{display:none}
.rg-tile{position:relative;padding:8px 16px 9px;border-radius:16px;background:var(--c,#fff);border:4px solid ${INK};box-shadow:0 4px 0 ${INK};font-family:var(--font-read);font-weight:700;font-size:var(--type-s);line-height:1.25;color:${INK};transition:transform .12s}
.rg-tile.is-on{transform:translateX(-6px) scale(1.02);box-shadow:0 7px 0 ${INK},0 0 0 4px #fff,0 0 0 8px ${INK}}
.rg-tile.is-gone{opacity:.35}
.rg-tile.is-gone::after{content:'';position:absolute;left:4%;right:4%;top:48%;height:5px;border-radius:3px;background:${K.red};transform:rotate(-3deg)}
.rg-tile.is-off{animation:rg-shake .35s ease-out}
@keyframes rg-shake{20%{transform:translateX(-8px)}40%{transform:translateX(7px)}60%{transform:translateX(-5px)}80%{transform:translateX(3px)}}
.rg-mark{transform-box:fill-box;transform-origin:center}
.rg-mark.is-wob{animation:rg-wob .5s ease-in-out 3}
.rg-q{font-family:var(--font-shout);font-size:34px;fill:${INK};paint-order:stroke;stroke:#fff;stroke-width:6px}
.rg-num{font-family:var(--font-shout);font-size:13px;fill:#fff;text-anchor:middle;dominant-baseline:central;pointer-events:none}
.mmk.rg-on .mmk-caption{font-family:var(--font-read);font-size:var(--type-s)}
.mmk.rg-on[data-ui=lean] .mmk-caption{bottom:104px}
@media (max-width:1150px){.rg-bal{max-width:190px}.rg-panel{width:min(44%,420px)}.rg-clock svg{width:78px;height:78px}.rg-read b{font-size:46px}.rg-tile{font-size:18px;padding:7px 13px 8px}.rg-cuetag{font-size:16px}}
`;

// ── drawings: the five animals, side view, facing right (spec §3: big friendly toy drawings, alive at idle) ──
function drawAnimal(name, g, W, H, mood) {
  const x = (u) => u * W, y = (v) => v * H, r = (u) => u * W;
  g.lineJoin = 'round'; g.lineCap = 'round';
  const fillStroke = (fillC, lw = 10) => { if (fillC) { g.fillStyle = fillC; g.fill(); } g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); };
  const ell = (u, v, ru, rv, c, rot = 0, lw = 10) => { g.beginPath(); g.ellipse(x(u), y(v), r(ru), r(rv), rot, 0, Math.PI * 2); fillStroke(c, lw); };
  const line = (pts, c, w) => { g.beginPath(); g.moveTo(x(pts[0][0]), y(pts[0][1])); for (const p of pts.slice(1)) g.lineTo(x(p[0]), y(p[1])); g.strokeStyle = INK; g.lineWidth = w + 10; g.stroke(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
  const brain = (u, v, s = 1) => { ell(u, v, 0.05 * s, 0.036 * s, K.pink, 0, 6); g.beginPath(); g.moveTo(x(u - 0.03 * s), y(v)); g.quadraticCurveTo(x(u - 0.01 * s), y(v - 0.025 * s), x(u + 0.005 * s), y(v)); g.quadraticCurveTo(x(u + 0.02 * s), y(v + 0.02 * s), x(u + 0.035 * s), y(v - 0.005 * s)); g.lineWidth = 4; g.strokeStyle = '#c4457a'; g.stroke(); };
  const eye = (u, v, s = 1, wide = false) => { ell(u, v, (wide ? 0.026 : 0.019) * s, (wide ? 0.026 : 0.022) * s, INK, 0, 2); g.fillStyle = '#fff'; g.beginPath(); g.arc(x(u + 0.007 * s), y(v - 0.008 * s), r(0.007 * s), 0, 7); g.fill(); };
  if (name === 'you') {
    const skin = '#f2c29b';
    // pad on a little block
    g.beginPath(); g.roundRect(x(0.77), y(0.72), r(0.17), y(0.23), 12); fillStroke(K.grayHi, 8);
    g.beginPath(); g.roundRect(x(0.775), y(0.69), r(0.16), y(0.05), 10); fillStroke(mood === 'tap' ? K.lime : K.limeUi, 8);
    // legs + shoes
    line([[0.47, 0.68], [0.46, 0.92]], K.grayDeep, 26); line([[0.55, 0.68], [0.57, 0.92]], K.grayDeep, 26);
    ell(0.48, 0.94, 0.05, 0.025, INK, 0, 4); ell(0.59, 0.94, 0.05, 0.025, INK, 0, 4);
    // torso
    g.beginPath(); g.roundRect(x(0.4), y(0.36), r(0.22), y(0.34), 40); fillStroke(K.banana);
    // arm
    const hand = mood === 'tap' ? [0.84, 0.66] : mood === 'dance' ? [0.82, 0.3] : mood === 'idle2' ? [0.82, 0.56] : [0.81, 0.58];
    line([[0.56, 0.43], [0.66, 0.5]], K.banana, 30);
    line([[0.65, 0.5], hand], skin, 22);
    ell(hand[0], hand[1], 0.032, 0.03, skin, 0, 8);
    // head, hair, ear, eye
    ell(0.52, 0.24, 0.12, 0.12, skin);
    g.beginPath(); g.arc(x(0.52), y(0.24), r(0.12), Math.PI * 0.95, Math.PI * 1.85); g.lineTo(x(0.5), y(0.2)); g.closePath(); fillStroke('#6b4a33', 8);
    ell(0.465, 0.25, 0.026, 0.038, skin, 0, 7);
    eye(0.6, 0.22, 1);
    brain(0.52, 0.155, 0.9);
    return;
  }
  if (name === 'snail') {
    const body = '#f3cf8a';
    if (mood !== 'in') {
      g.beginPath(); g.moveTo(x(0.1), y(0.9)); g.quadraticCurveTo(x(0.4), y(0.74), x(0.72), y(0.76)); g.quadraticCurveTo(x(0.92), y(0.78), x(0.9), y(0.9)); g.closePath(); fillStroke(body);
      // head + neck
      ell(0.8, 0.64, 0.085, 0.15, body, 0.15);
      // feelers (sway with mood)
      const lt = mood === 'idle2' ? [0.71, 0.22] : [0.74, 0.21];
      const rt = mood === 'twitch' ? [0.93, 0.42] : mood === 'idle2' ? [0.9, 0.25] : [0.88, 0.23];
      line([[0.78, 0.52], lt], body, 12); line([[0.83, 0.52], rt], body, 12);
      ell(lt[0], lt[1], 0.022, 0.022, INK, 0, 3); ell(rt[0], rt[1], 0.022, 0.022, INK, 0, 3);
      line([[0.86, 0.66], [0.93, 0.62]], body, 8);
      eye(0.84, 0.58, 0.7);
      brain(0.79, 0.58, 0.75);
    }
    const sy = mood === 'in' ? 0.66 : 0.56;
    ell(0.38, sy, 0.22, 0.21, K.orangeHi);
    g.beginPath(); for (let k = 0; k <= 60; k++) { const a = k * 0.21, rr = 0.2 - k * 0.0031; const px = x(0.38 + Math.cos(a) * rr * 0.9), py = y(sy + Math.sin(a) * rr * 0.9); if (k) g.lineTo(px, py); else g.moveTo(px, py); } g.lineWidth = 8; g.strokeStyle = K.orangeDeep; g.stroke();
    return;
  }
  if (name === 'rabbit') {
    const fur = '#d8b48f', inner = '#ffc9d8';
    const hop = mood === 'hop';
    ell(0.17, 0.6, 0.06, 0.06, '#fff');
    ell(hop ? 0.3 : 0.36, hop ? 0.84 : 0.86, 0.16, 0.07, fur, hop ? -0.3 : 0);
    ell(0.42, 0.66, 0.25, 0.21, fur);
    ell(0.62, 0.88, 0.06, 0.035, fur);
    // ears: up and alert when frozen
    const tilt = mood === 'freeze' ? 0 : -0.28;
    ell(0.62, 0.17, 0.045, 0.14, fur, tilt); ell(0.62, 0.18, 0.02, 0.1, inner, tilt, 4);
    ell(0.69, 0.17, 0.045, 0.14, fur, mood === 'freeze' ? 0.08 : 0.12); ell(0.69, 0.18, 0.02, 0.1, inner, mood === 'freeze' ? 0.08 : 0.12, 4);
    ell(0.7, 0.44, 0.14, 0.12, fur);
    // collar + red tag
    g.beginPath(); g.moveTo(x(0.58), y(0.52)); g.quadraticCurveTo(x(0.66), y(0.58), x(0.76), y(0.54)); g.lineWidth = 12; g.strokeStyle = K.red; g.stroke();
    ell(0.67, 0.6, 0.018, 0.022, K.red, 0, 4);
    eye(0.775, 0.4, 1, mood === 'freeze');
    ell(mood === 'idle2' ? 0.845 : 0.84, mood === 'idle2' ? 0.43 : 0.45, 0.018, 0.014, K.pink, 0, 4);
    brain(0.66, 0.46, 0.8);
    return;
  }
  if (name === 'bee') {
    const wingY = mood === 'idle2' ? 0.36 : mood === 'fly' ? 0.28 : 0.3;
    g.globalAlpha = 0.85;
    ell(0.48, wingY, 0.11, 0.16, '#eefaff', -0.45, 7); ell(0.62, wingY - 0.02, 0.1, 0.15, '#eefaff', 0.25, 7);
    g.globalAlpha = 1;
    // stinger
    g.beginPath(); g.moveTo(x(0.2), y(0.58)); g.lineTo(x(0.11), y(0.62)); g.lineTo(x(0.2), y(0.66)); g.closePath(); fillStroke(INK, 4);
    // abdomen with stripes
    g.save(); g.beginPath(); g.ellipse(x(0.38), y(0.6), r(0.2), r(0.16), 0, 0, Math.PI * 2); g.fillStyle = K.banana; g.fill(); g.clip();
    g.fillStyle = INK; for (const u of [0.27, 0.37, 0.47]) g.fillRect(x(u), y(0.4), r(0.045), y(0.4)); g.restore();
    ell(0.38, 0.6, 0.2, 0.16, null);
    // legs
    for (const u of [0.5, 0.58, 0.66]) line([[u, 0.66], [u - 0.03, 0.8]], INK, 4);
    ell(0.6, 0.56, 0.1, 0.1, K.bananaShade);
    ell(0.77, 0.52, 0.115, 0.11, '#4a4458');
    line([[0.76, 0.43], [0.84, 0.3], [0.885, 0.28]], INK, 5); line([[0.8, 0.43], [0.92, 0.34]], INK, 5);
    ell(0.885, 0.28, 0.018, 0.018, INK, 0, 3); ell(0.92, 0.34, 0.016, 0.016, INK, 0, 3);
    ell(0.845, 0.53, 0.04, 0.055, '#2a2440', 0, 4);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x(0.855), y(0.51), r(0.012), 0, 7); g.fill();
    brain(0.74, 0.47, 0.75);
    return;
  }
  if (name === 'frog') {
    const skin = K.lime, dark = K.limeShade;
    const jump = mood === 'jump';
    ell(jump ? 0.22 : 0.3, jump ? 0.86 : 0.82, jump ? 0.2 : 0.16, 0.075, skin, jump ? 0.25 : 0);
    ell(0.45, 0.66, 0.27, 0.2, skin);
    for (const [u, v, s] of [[0.36, 0.56, 0.03], [0.46, 0.5, 0.025], [0.3, 0.66, 0.022]]) ell(u, v, s, s * 0.8, dark, 0, 0.01);
    ell(0.64, 0.87, 0.07, 0.035, skin);
    if (mood === 'idle2') ell(0.73, 0.6, 0.07, 0.045, '#d8f7a8', 0, 6);
    ell(0.68, 0.5, 0.17, 0.13, skin);
    ell(0.69, 0.35, 0.07, 0.07, '#fff');
    eye(0.705, 0.35, 1.2);
    g.beginPath(); g.moveTo(x(0.57), y(0.56)); g.quadraticCurveTo(x(0.72), y(0.6), x(0.84), y(0.54)); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
    if (mood === 'tongue') line([[0.83, 0.55], [0.99, 0.5]], K.pink, 12);
    brain(0.62, 0.45, 0.75);
  }
}

// ── sound: the game's own little recipes (docs/design/09 §3.1), on the shared engine's feedback bus ──
function makeVoice(sfx) {
  const last = {};
  return (name, gap, fn) => {
    try {
      const e = sfx.engine;
      if (!e || sfx.muted || e.muted) return false;
      const c = e.ready(), B = c && e.buses;
      if (!B || !B.cat) return false;
      const t = c.currentTime + 0.002;
      if (last[name] != null && Math.abs(t - last[name]) < gap) return false;
      last[name] = t;
      const dest = B.cat.feedback;
      fn({ N: (p) => e.noise(dest, t + (p.at || 0), p), T: (p) => e.tone(dest, t + (p.at || 0), p) });
      return true;
    } catch (_) { return false; }
  };
}

export function mount(root, ctx) {
  const { kit } = ctx;
  const { keys, sfx, hud } = kit;
  const C = Object.assign({}, FALLBACK, ctx.config || {});
  if (!(Array.isArray(C.levels) && C.levels.length && C.levels[0].items)) { C.levels = FALLBACK.levels; C.animals = FALLBACK.animals; }
  const LN = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const CAP = Object.assign({}, FALLBACK.captions, C.captions || {});
  const HINTS = Object.assign({}, FALLBACK.hints, C.hints || {});
  const TM = Object.assign({}, FALLBACK.timing, C.timing || {});
  const REMIX = Object.assign({}, FALLBACK.remix, C.remix || {});
  const levels = C.levels;
  const isRemix = ctx.mode === 'remix';
  const params = new URLSearchParams(window.location.search);
  const ALL = !!params.get('all');
  const LEAN = kit.ui === 'lean';
  const rm = () => !!kit.reducedMotion;
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const line = (t) => (LEAN ? leanLine(t) : String(t || ''));
  const L = (key, o) => fill(line(LN[key] || ''), o || {});
  const label = (A, id) => (partOf(A, id, C) || {}).label || id;
  const playLevels = (ctx.quest && ctx.quest.play && ctx.quest.play.levels) || [];
  const read = (t) => { if (kit.settings && kit.settings.readAloud && t) { try { sfx.say(t); } catch (_) { /* no speech */ } } };
  const voice = makeVoice(sfx);

  // ── stage ──
  const RAIL = [
    { key: 'left', label: '◀ LEFT', color: K.white }, { key: 'right', label: 'RIGHT ▶', color: K.banana },
    { key: 'space', label: 'BIG PAD', color: K.limeUi }, { key: 'click', label: 'FEELER', color: K.feeler },
  ];
  const S = createStage25d(root, kit, {
    frame: K.green, frameDark: K.greenDeep, frameInk: INK, district: 'sci',
    label: 'The Greenhouse at Spark Works: a big leaf table with one animal on it, a garden lamp above, Ohm on the left and Static in a flower pot',
    rail: RAIL, scanKeys: () => scanKeys(),
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    hud: [{ id: 'paths', label: 'PATHS', value: '0' }, { id: 'first', label: 'FIRST TRY', value: 0 }],
    camera: { fov: 24, tilt: 9, target: [0, 4.7, 0], fit: [28.5, 12.4], sway: 0 },
    sky: ['#39c8ff', '#9be7ff', '#d8f6ff'],
    say: (t) => ohmSay(t, 'puzzled'),
    lean: true,                       // Ohm stands in the scene: no face on the instruction line (one face, one place)
  });
  const T = S.THREE;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  S.shell.classList.add('rg-shell');
  if (kit.el) kit.el.classList.add('rg-on');
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);

  // ── game state ──
  const G = {
    li: 0, ii: 0, list: [], item: null, phase: 'busy', busy: false, animal: null, panelOn: false,
    w: null, yarns: [], cue: null, cueText: '', cut: null, light: false, dot: null, ghost: null,
    times: { you: [], snail: [], rabbit: [], bee: [], frog: [] }, calm: {}, paths: {}, forks: {}, noticed: null,
    trial: 0, cueShown: false, side: null, lastTime: null, round: null,
    choice: null, log: [], star3: {}, usedHint: false, rung: 0, rungAt: -99, idle: 0, misses: 0, noHints: false, noHintsNext: false,
    toyT: 0, toyPresses: 0, completed: false, demoSeen: false, botMiss: {}, botEarly: {}, labels: {}, props: [], marks: {}, legN: 0,
  };
  // restore the crew's strips from the save (DR-26)
  try { const sv = ctx.store && ctx.store.get('garden', null); if (sv && sv.times) { Object.assign(G.times, sv.times); Object.assign(G.calm, sv.calm || {}); } } catch (_) { /* no save */ }
  const saveGarden = () => { try { if (ctx.store) ctx.store.set('garden', { times: G.times, calm: G.calm, noticed: G.noticed }); } catch (_) { /* optional */ } };
  let run = 0, alive = true;
  const ok = (my) => my === run && alive;
  const it0 = () => G.item || {};

  // ── the greenhouse ──
  S.backdrop({ hills: [K.lime, K.green, K.limeHi, K.greenHi], clouds: 3, trees: false });
  // glass back wall: white posts and beams, pale glass, one roof panel propped open with a red prop
  const glass = S.mat('#dff7ff', { transparent: true, opacity: 0.45 });
  S.box(46, 12, 0.1, { mat: glass, at: [0, 6, -8.2] });
  const posts = S.instanced(S.geo.box(0.32, 12.4, 0.34, 0.05), S.mat('#ffffff'), 12);
  [-22.5, -18, 18, 22.5].forEach((x, i) => posts.set(i, x, 6.2, -8));
  posts.count(4); posts.commit();
  S.box(46, 0.34, 0.4, { color: K.white, at: [0, 12.2, -8], r: 0.06 });
  // plants along the back (two instanced draws) and their pots
  const pl = [[-19, -6.4, 1.2], [19.5, -6.8, 1.2]];
  const pots = S.instanced(S.geo.cyl(0.75, 0.55, 1.2, 10), S.mat(K.orangeHi), pl.length);
  const leaves = S.instanced(S.geo.sphere(1.3, 9), S.mat('#ffffff'), pl.length * 2, { colors: true });
  pl.forEach(([x, z, s], i) => { pots.set(i, x, 0.6, z, s, 1, s); leaves.set(i * 2, x, 1.9 * s + 0.6, z, s * 1.05, s * 1.35, s, 0, i % 2 ? K.green : K.lime); leaves.set(i * 2 + 1, x + 0.7 * s, 1.4 * s + 0.6, z + 0.3, s * 0.8, s, s * 0.8, 0, i % 2 ? K.limeShade : K.greenHi); });
  pots.count(pl.length); leaves.count(pl.length * 2); pots.commit(); leaves.commit();
  // the leaf table
  S.cyl(0.6, 0.8, TABLE_Y, { color: K.greenShade, at: [X_WIRE, TABLE_Y / 2, 0.4] });
  S.cyl(5.4, 5.0, 0.42, { color: K.green, at: [X_WIRE, TABLE_Y - 0.2, 0.4], seg: 28 });
  S.mat2d(10.4, 6.4, (g, w, h) => {
    g.strokeStyle = K.greenHi; g.lineWidth = 10; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w * 0.06, h / 2); g.lineTo(w * 0.94, h / 2); g.stroke();
    g.lineWidth = 7; for (let k = 1; k < 6; k++) { const x0 = w * (0.12 + k * 0.14); g.beginPath(); g.moveTo(x0, h / 2); g.lineTo(x0 + w * 0.08, h * 0.12); g.moveTo(x0, h / 2); g.lineTo(x0 + w * 0.08, h * 0.88); g.stroke(); }
  }, { at: [X_WIRE, TABLE_Y + 0.02, 0.4], px: 24, transparent: true });
  // the garden lamp: cord, shade, bulb (gray → banana, and it stays lit)
  S.cyl(0.05, 0.05, 3.2, { color: INK, at: [LAMP_AT[0], LAMP_AT[1] + 1.9, 0] });
  S.cone(0.95, 0.75, { color: K.green, at: [LAMP_AT[0], LAMP_AT[1] + 0.35, 0], seg: 16 }).rotation.x = Math.PI;
  const bulbOff = S.mat(K.grayHi), bulbOn = S.mat(K.banana, { emissive: '#7a5200' });
  const bulb = S.sphere(0.42, { mat: bulbOff, at: [LAMP_AT[0], LAMP_AT[1] - 0.15, 0], seg: 14 });
  const glow = S.sphere(0.95, { mat: S.mat(K.bananaHi, { basic: true, transparent: true, opacity: 0.35 }), at: [LAMP_AT[0], LAMP_AT[1] - 0.15, 0], seg: 14 });
  glow.visible = false;
  function lamp(on) { bulb.material = on ? bulbOn : bulbOff; glow.visible = !!on; G.light = !!on; }
  // Ohm with a watering can (left), Static in a flower pot (right)
  const ohm = S.sprite({ cast: 'ohm', mood: 'happy', h: 4.6, at: OHM_AT });
  S.blob(ohm.obj, { r: 1.5 });
  const potM = S.cyl(0.85, 0.65, 1.2, { color: K.orangeHi, at: [STATIC_R[0], 0.6, STATIC_R[2]] });
  const stat = S.sprite({ cast: 'static', mood: 'happy', h: 2.3, at: [STATIC_R[0], 1.15, STATIC_R[2]] });
  const SP = { x: STATIC_R[0], z: STATIC_R[2], busy: false };
  // the animals (one sprite each; only the one on the table is visible)
  const ANIM = {};
  for (const name of Object.keys(C.animals)) {
    const spr = S.sprite({ draw: (g, w, h, mood) => drawAnimal(name, g, w, h, mood), w: 512, h2: 512, height: H_MAIN, at: [X_WIRE, TABLE_Y, 0.9], mood: 'idle' });
    spr.obj.visible = false;
    ANIM[name] = { name, spr, x: X_WIRE, lift: 0, k: 1, dx: 0, wig: 0, pose: 'idle', hold: 0, frozen: false };
  }

  // ── DOM: svg overlay (yarn, markers, cue objects), labels, panel, balloons ──
  const SVGNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('class', 'rg-svg'); svg.setAttribute('aria-hidden', 'true');
  const gLead = document.createElementNS(SVGNS, 'g'), gCue = document.createElementNS(SVGNS, 'g'), gYarn = document.createElementNS(SVGNS, 'g'), gMark = document.createElementNS(SVGNS, 'g'), gProp = document.createElementNS(SVGNS, 'g');
  svg.append(gLead, gCue, gYarn, gMark, gProp);
  const dotEl = document.createElementNS(SVGNS, 'g');
  dotEl.innerHTML = `<circle r="15" fill="${K.bananaHi}" opacity=".45"/><circle r="8" fill="${K.banana}" stroke="${INK}" stroke-width="3"/><text class="rg-q" x="12" y="-12" display="none">?</text>`;
  svg.appendChild(dotEl); dotEl.style.display = 'none';
  S.view.insertBefore(svg, S.view.querySelector('.s25-pins'));
  const mkSvg = (tag, attrs, parent) => { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); if (parent) parent.appendChild(e); return e; };
  const div = (cls, html) => { const e = document.createElement('div'); e.className = cls; if (html != null) e.innerHTML = html; return e; };

  // the panel: one fixed slot at the right of the play area (clock + paper strips + choice tiles)
  const panel = div('rg-panel'); panel.hidden = true;
  const clockEl = div('rg-clock', `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="#fff" stroke="${INK}" stroke-width="6"/>${Array.from({ length: 12 }, (_, k) => { const a = (k / 12) * Math.PI * 2; return `<line x1="${50 + Math.sin(a) * 34}" y1="${50 - Math.cos(a) * 34}" x2="${50 + Math.sin(a) * 40}" y2="${50 - Math.cos(a) * 40}" stroke="${INK}" stroke-width="${k % 3 ? 2 : 4}"/>`; }).join('')}<line class="rg-hand" x1="50" y1="50" x2="50" y2="14" stroke="${K.red}" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="50" r="6" fill="${INK}"/></svg><div class="rg-read"><b>0</b><span>hundredths</span></div>`);
  const handEl = clockEl.querySelector('.rg-hand'), readEl = clockEl.querySelector('.rg-read'), digitsEl = readEl.querySelector('b');
  const stripsEl = div('rg-strips'), tilesEl = div('rg-tiles');
  panel.append(clockEl, stripsEl, tilesEl);
  S.view.appendChild(panel);
  // default UI only: the goal is a paper slip at the top left (lean: the kit's instruction line)
  const goalEl = div('rg-goal'); if (!S.lean) S.view.appendChild(goalEl);
  // balloons: Ohm (tail down-left to Ohm) and Static (tail down-right)
  const ohmBal = div('rg-bal');
  const ohmPin = S.pin(ohmBal, () => V(ohm.obj.position.x - 1.2, 4.75, OHM_AT[2]), { anchor: 'bottom-left' });
  ohmPin.show(false);
  // Static's balloon opens toward the middle of the play area from whichever side Static is on
  const statBal = div('rg-bal is-r');
  const statPinR = S.pin(statBal, () => V(stat.obj.position.x + 0.9, stat.obj.position.y + 2.45, stat.obj.position.z), { anchor: 'bottom-right' });
  const statBalL = div('rg-bal');
  const statPinL = S.pin(statBalL, () => V(stat.obj.position.x - 0.9, stat.obj.position.y + 2.45, stat.obj.position.z), { anchor: 'bottom-left' });
  statPinR.show(false); statPinL.show(false);
  const statPin = { show(on) { if (!on) { statPinR.show(false); statPinL.show(false); } } };
  // the cue's words: a paper sign in one fixed slot at the top of the greenhouse (the object itself is in the scene)
  const cueTag = div('rg-cuetag'); cueTag.hidden = true; S.view.appendChild(cueTag);
  const cuePin = { show(on) { cueTag.hidden = !on; } };

  // ── positions ──
  const _w = new T.Vector3();
  function partWorld(A, id, out = _w) {
    const a = ANIM[A], P = PARTS_AT[A] && PARTS_AT[A][id];
    if (!a || !P) return out.set(0, 0, 0);
    const o = a.spr.obj.position, h = H_MAIN * a.k;
    return out.set(o.x + (P[0] - 0.5) * h, o.y + (1 - P[1]) * h, o.z + 0.3);
  }
  function labelWorld(A, id) {
    const a = ANIM[A], P = PARTS_AT[A] && PARTS_AT[A][id];
    if (!a || !P) return V(0, -50, 0);
    const o = a.spr.obj.position, h = H_MAIN * a.k;
    return V(o.x + (P[3] - 0.5) * h, o.y + (1 - P[4]) * h, o.z + 0.3);
  }
  function cueWorld(kind, tag, A0) {
    if (!kind) return V(0, -50, 0);
    if (kind === 'lamp') return tag ? V(LAMP_AT[0] + 3.4, LAMP_AT[1] + 0.1, 0.3) : V(LAMP_AT[0], LAMP_AT[1] - 0.5, 0.3);
    const A = A0 || G.animal || 'snail', a = ANIM[A];
    if (!a) return V(0, -50, 0);
    const o = a.spr.obj.position, h = H_MAIN * a.k, c = CUE_AT[kind] || [1.1, 0.3];
    return V(o.x + (c[0] - 0.5) * h, a.lift + TABLE_Y + (1 - c[1]) * h, o.z + 0.3);
  }
  const scr = (v) => S.project(v);

  // ── showing an animal ──
  function showAnimal(A, o = {}) {
    for (const a of Object.values(ANIM)) a.spr.obj.visible = false;
    G.animal = A;
    const a = ANIM[A]; if (!a) return;
    a.spr.obj.visible = true; a.k = o.k || (G.panelOn ? K_PANEL : 1); a.dx = 0; a.wig = 0; a.frozen = false; a.spr.bob = 0.06;
    kit.tween(a, { x: o.x != null ? o.x : (G.panelOn ? X_PANEL : X_WIRE), dx: 0, lift: 0 }, 0);   // also stops a slide still under way
    setPose(A, 'idle');
    buildLabels(A);
  }
  function setPose(A, p, ms) { const a = ANIM[A]; if (!a) return; a.pose = p; a.hold = ms ? ms / 1000 : 0; a.spr.setMood(p); }
  function panelMode(on) {
    G.panelOn = !!on;
    panel.hidden = !on;
    const a = ANIM[G.animal];
    if (a && !G.tableau) { const to = on ? X_PANEL : X_WIRE, k = on ? K_PANEL : 1; if (rm()) { a.x = to; a.k = k; } else kit.tween(a, { x: to, k }, 420, 'inOut'); }
    const s = on ? STATIC_L : STATIC_R;
    if (!SP.busy) { if (rm()) { SP.x = s[0]; SP.z = s[2]; } else { stat.hop(1.2, 420); kit.tween(SP, { x: s[0], z: s[2] }, 420, 'inOut'); } }
    showLabels();
  }
  // part labels: DOM pills beside the animal, a leader line to each marker (hidden while the panel is up)
  function buildLabels(A) {
    for (const p of Object.values(G.labels)) p.remove();
    G.labels = {};
    for (const part of partsOf(A, C)) {
      const P = PARTS_AT[A] && PARTS_AT[A][part.id]; if (!P) continue;
      const el = div(`rg-lab is-${P[2]}`, `<span>${esc(part.label)}</span><i></i>`);
      const anchor = P[2] === 'l' ? 'right' : P[2] === 'b' ? 'bottom' : 'left';
      const pin = S.pin(el, () => labelWorld(G.animal, part.id), { anchor });
      pin.id = part.id; pin.lab = el;
      G.labels[part.id] = pin;
    }
    showLabels();
  }
  function showLabels() {
    const on = !G.panelOn && G.labelsOn !== false;
    for (const p of Object.values(G.labels)) p.show(on);
  }
  function stopText(id, text) { const p = G.labels[id]; if (p) { p.lab.querySelector('i').textContent = text || ''; } }
  function clearStopTexts() { for (const id of Object.keys(G.labels)) stopText(id, ''); }
  function labPop(id, cls = 'is-pop') { const p = G.labels[id]; if (!p) return; p.lab.classList.remove(cls); void p.lab.offsetWidth; p.lab.classList.add(cls); }

  // ── cue objects (small, under 8% of the play area; light cues step on and stay lit, never blink) ──
  const CUE_SVG = {
    leaf: `<path d="M-22 10 C-18 -18 10 -24 24 -20 C20 4 0 20 -22 10Z" fill="${K.lime}" stroke="${INK}" stroke-width="4"/><path d="M-18 8 L18 -16" stroke="${K.greenShade}" stroke-width="3"/>`,
    finger: `<rect x="-26" y="-9" width="36" height="18" rx="9" fill="#f2c29b" stroke="${INK}" stroke-width="4"/><rect x="-36" y="-14" width="16" height="28" rx="6" fill="${K.banana}" stroke="${INK}" stroke-width="4"/>`,
    flower: `<g class="rg-flower">${[0, 1, 2, 3, 4].map((k) => `<ellipse cx="0" cy="-13" rx="8" ry="13" transform="rotate(${k * 72})" fill="${K.red}" stroke="${INK}" stroke-width="3"/>`).join('')}<circle r="8" fill="${K.banana}" stroke="${INK}" stroke-width="3"/></g><path d="M0 14 L0 40" stroke="${K.greenShade}" stroke-width="5"/>`,
    bud: `<ellipse cx="0" cy="-4" rx="9" ry="15" fill="${K.grayHi}" stroke="${INK}" stroke-width="3"/><path d="M0 10 L0 40" stroke="${K.greenShade}" stroke-width="5"/>`,
    smell: `<path d="M-14 14 q8 -10 0 -18 q-8 -8 0 -18 M0 16 q8 -10 0 -18 q-8 -8 0 -18 M14 14 q8 -10 0 -18 q-8 -8 0 -18" fill="none" stroke="${K.red}" stroke-width="4" stroke-linecap="round" opacity=".8"/>`,
    bug: `<ellipse cx="-6" cy="-8" rx="9" ry="6" fill="#eefaff" stroke="${INK}" stroke-width="2.5"/><ellipse cx="6" cy="-8" rx="9" ry="6" fill="#eefaff" stroke="${INK}" stroke-width="2.5"/><circle r="8" fill="${INK}"/>`,
    shadow: `<ellipse rx="54" ry="30" fill="${INK}" opacity=".55"/>`,
    drops: `${[[-16, -6], [2, 6], [18, -10]].map(([x, y]) => `<path d="M${x} ${y - 12} C${x + 7} ${y} ${x + 7} ${y + 8} ${x} ${y + 8} C${x - 7} ${y + 8} ${x - 7} ${y} ${x} ${y - 12}Z" fill="#7fd8ff" stroke="${INK}" stroke-width="3"/>`).join('')}`,
    hiss: `<rect x="-10" y="-6" width="20" height="26" rx="5" fill="${K.gray}" stroke="${INK}" stroke-width="4"/><path d="M-4 -10 L-16 -26 M0 -10 L0 -30 M4 -10 L16 -26" stroke="#7fd8ff" stroke-width="4" stroke-linecap="round"/>`,
    carrot: `<path d="M-6 -16 L6 -16 L0 22Z" fill="${K.orange}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M-6 -18 L-10 -30 M0 -18 L0 -32 M6 -18 L10 -30" stroke="${K.green}" stroke-width="4" stroke-linecap="round"/>`,
  };
  const cueEl = mkSvg('g', {}, gCue);
  function setCue(kind, text, shown = true) {
    G.cue = kind; G.cueText = text || '';
    G.cueVisible = shown;
    cueEl.innerHTML = kind && kind !== 'lamp' && CUE_SVG[kind] ? CUE_SVG[kind] : '';
    const unseen = kind === 'leaf' || kind === 'hiss' || kind === 'smell';   // a lamp, a finger, a flower, a bug show themselves
    cueTag.textContent = text || ''; cuePin.show(!!text && shown && !G.panelOn && unseen);
  }
  function cueKindOf(def) {
    const t = `${def.cue || ''}`;
    if (/lamp/i.test(t)) return 'lamp';
    if (/flower opens|colors/i.test(t)) return 'flower';
    if (/smell/i.test(t)) return 'smell';
    if (/rustle/i.test(t)) return 'leaf';
    if (/hiss/i.test(t)) return 'hiss';
    if (/drops/i.test(t)) return 'drops';
    if (/shadow/i.test(t)) return 'shadow';
    if (/bug/i.test(t)) return 'bug';
    if (/finger|touch/i.test(t)) return 'finger';
    return 'lamp';
  }

  // ── speech: one voice at a time (S.voice), tails point at the speaker ──
  function ohmSay(text, mood, ms = 0) {
    const t = line(text);
    if (mood) ohm.setMood(mood);
    if (!t) { S.voice.hide('ohm'); return; }
    hud.describe(t); G.lastSay = t;
    if (!S.lean) statPin.show(false);
    S.voice.say('ohm', { on: () => { ohmBal.textContent = t; ohmPin.show(true); ohmBal.classList.remove('is-new'); void ohmBal.offsetWidth; ohmBal.classList.add('is-new'); }, off: () => ohmPin.show(false) }, ms);
  }
  function staticSay(text, ms = 3200) {
    const t = line(text);
    if (!t) { S.voice.hide('static'); return; }
    hud.describe(t);
    if (!S.lean) ohmPin.show(false);
    S.voice.say('static', { on: () => {
      const left = SP.x < 0, el = left ? statBalL : statBal;
      el.textContent = t; statPinL.show(left); statPinR.show(!left);
      el.classList.remove('is-new'); void el.offsetWidth; el.classList.add('is-new');
    }, off: () => statPin.show(false) }, ms);
  }
  /** The one instruction line: the goal, never the keys (docs/design/11 "Words on screen"). */
  function goal(text, keysToo) {
    G.goal = text || '';
    if (S.lean) S.instruct(text || '', { read: () => sfx.say(G.goal), keys: keysToo || [] });
    else goalEl.textContent = text || '';
    if (text) hud.describe(text);
  }
  const cap = (k, ms = 1200) => { if (CAP[k]) hud.caption(CAP[k], ms); };

  // ── key bar (lean: keycap + one verb; keys the moment does not use leave the bar) ──
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  function railSet(key, word, off, hide) {
    const b = railBtn(key); if (!b) return;
    const l = b.querySelector('.s25-tool__label');
    const text = word;
    if (l && l.textContent !== text) l.textContent = text;
    b.setAttribute('aria-label', `${word || 'not used now'} (${S.keycap(key)})`);
    if (S.lean) b.hidden = !!hide;
    S.rail.off(key, !!off);
  }
  function setRail() {
    const ph = G.phase, H = S.lean;
    const R = G.round || {};
    let m;   // [left, right, space, click] → word or null (hidden), '' = shown but dim
    if (G.choice) m = ['BACK', 'NEXT', 'PICK', null];
    else if (ph === 'toy') m = ['BACK', 'NEXT', 'TAP', 'FEELER'];
    else if (ph === 'wire') m = ['BACK', 'NEXT', 'TIE', null];
    else if (ph === 'send') m = [null, null, 'SEND', null];
    else if (ph === 'calm') m = [null, null, R.path ? 'SEND' : 'SHOW', null];
    else if (ph === 'waiting' || ph === 'cue') m = R.cue === 'choice' ? ['BUG', 'SHADOW', null, null] : R.cue === 'touch' ? [null, null, 'TAP', 'FEELER'] : [null, null, 'TAP', null];
    else m = G.lastRail || [null, null, null, null];
    const live = !G.busy && (G.choice || ['toy', 'wire', 'send', 'calm', 'waiting', 'cue'].includes(ph));
    G.lastRail = m;
    ['left', 'right', 'space', 'click'].forEach((k, i) => railSet(k, m[i] || '', !live || m[i] == null, H && (!live || m[i] == null)));   // lean: a key that does nothing right now leaves the bar (never dashed)
    S.hintKey(!!hintKind() && !G.busy);
    if (!S.lean) { S.hud.set('paths', `${G.log.filter((r) => r.path).length}`); S.hud.set('first', G.log.filter((r) => r.first).length); }
  }
  function scanKeys() {
    if (G.choice) return ['left', 'right', 'space'];
    if (G.phase === 'wire' || G.phase === 'toy') return ['left', 'right', 'space'];
    if (G.phase === 'send' || G.phase === 'calm') return ['space'];
    return ['left', 'right', 'space', 'click'];
  }

  // ── the yarn (orange cord with a twist) and the message dot ──
  const yarnPool = [], leadPool = [], markPool = {};
  function yarnPath(i) {
    while (yarnPool.length <= i) {
      const g = mkSvg('g', {}, gYarn);
      const a = mkSvg('path', { class: 'rg-yarn', stroke: INK, 'stroke-width': 13 }, g);
      const b = mkSvg('path', { class: 'rg-yarn', stroke: K.orange, 'stroke-width': 8 }, g);
      const c = mkSvg('path', { class: 'rg-yarn', stroke: K.orangeDeep, 'stroke-width': 2.5, 'stroke-dasharray': '3 7', opacity: 0.7 }, g);
      yarnPool.push({ g, a, b, c, d: '' });
    }
    return yarnPool[i];
  }
  const curve = (p, q, sag = 26) => { const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2 + sag; return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`; };
  const qAt = (p, q, k, sag = 26) => { const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2 + sag, u = 1 - k; return { x: u * u * p.x + 2 * u * k * mx + k * k * q.x, y: u * u * p.y + 2 * u * k * my + k * k * q.y }; };
  /** Anchors in screen space: 'cue' or a part id of `A`. */
  function anchorPt(A, a, cueKind) {
    if (a === 'cue') { const p = scr(cueWorld(cueKind || G.cue, false, A)); return { x: p.x, y: p.y }; }
    const p = scr(partWorld(A, a)); return { x: p.x, y: p.y };
  }
  /** Every yarn on screen: G.yarns = [{ A, pts: ['cue', id, …], col, cue, loose }]. */
  function drawYarn() {
    let n = 0;
    const segs = [];
    for (const y of G.yarns) {
      if (!ANIM[y.A] || !ANIM[y.A].spr.obj.visible) continue;
      for (let i = 0; i + 1 < y.pts.length; i++) {
        if (G.cut && y.main && ((y.pts[i] === G.cut[0] && y.pts[i + 1] === G.cut[1]))) continue;
        segs.push({ p: anchorPt(y.A, y.pts[i], y.cue), q: anchorPt(y.A, y.pts[i + 1], y.cue), col: y.col || K.orange, loose: false });
      }
    }
    // the tied chain and the loose free end while laying a path
    const w = G.w;
    if (w && w.def && w.def.path && (G.phase === 'wire' || G.phase === 'send')) {
      const chain = w.forkStage ? ['cue', w.def.path[0], w.def.path[1], ...(w.branch || [])] : ['cue', ...w.tied];
      for (let i = 0; i + 1 < chain.length; i++) segs.push({ p: anchorPt(G.animal, chain[i]), q: anchorPt(G.animal, chain[i + 1]), col: w.forkStage ? K.redHi : K.orange, loose: false });
    }
    if (w && (G.phase === 'wire' || G.phase === 'toy') && w.yarnAt) {
      const from = w.forkStage ? w.def.path[1] : (w.tied.length ? w.tied[w.tied.length - 1] : (G.phase === 'toy' ? null : 'cue'));
      if (from) segs.push({ p: anchorPt(G.animal, from), q: anchorPt(G.animal, w.yarnAt), col: K.orange, loose: true });
    }
    for (const s of segs) {
      const P = yarnPath(n++);
      const d = curve(s.p, s.q, s.loose ? 40 : 22);
      if (P.d !== d) { P.a.setAttribute('d', d); P.b.setAttribute('d', d); P.c.setAttribute('d', d); P.d = d; }
      if (P.col !== s.col) { P.b.setAttribute('stroke', s.col); P.col = s.col; }
      P.g.style.display = '';
      P.g.style.opacity = s.loose ? '0.55' : '1';
    }
    for (let i = n; i < yarnPool.length; i++) yarnPool[i].g.style.display = 'none';
  }
  function drawMarks() {
    const A = G.animal, w = G.w;
    const on = A && ANIM[A] && ANIM[A].spr.obj.visible && G.marksOn !== false && !G.tableau;
    const ids = on ? partsOf(A, C).map((p) => p.id) : [];
    for (const id of Object.keys(markPool)) if (!ids.includes(id)) markPool[id].g.style.display = 'none';
    let li = 0;
    for (const id of ids) {
      let m = markPool[id];
      if (!m) {
        const g = mkSvg('g', {}, gMark), gi = mkSvg('g', { class: 'rg-mark' }, g);
        m = markPool[id] = { g, gi, ring: mkSvg('circle', { r: 9, fill: '#fff', stroke: INK, 'stroke-width': 3.5 }, gi), sel: mkSvg('circle', { r: 16, fill: 'none', stroke: K.lime, 'stroke-width': 5 }, gi),
          ptr: mkSvg('path', { d: 'M0 -20 L-9 -34 L9 -34Z', fill: K.lime, stroke: INK, 'stroke-width': 3 }, gi), num: mkSvg('text', { class: 'rg-num' }, gi), last: '' };
      }
      const p = anchorPt(A, id);
      const tiedIx = w ? (w.forkStage ? (w.def.path.slice(0, 2).concat(w.branch || [])).indexOf(id) : w.tied.indexOf(id)) : -1;
      const tied = tiedIx >= 0 || (!w && G.yarns.some((y) => y.A === A && y.pts.includes(id)));
      const at = w && (G.phase === 'wire' || G.phase === 'toy') && w.yarnAt === id;
      const key = `${p.x.toFixed(0)},${p.y.toFixed(0)}|${tied}|${at}|${tiedIx}`;
      m.g.style.display = (G.labelsOn === false && !tied && !at) ? 'none' : '';
      if (key !== m.last) {
        m.last = key;
        m.g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
        m.ring.setAttribute('fill', tied ? K.orange : '#fff');
        m.ring.setAttribute('r', tied ? 11 : 9);
        m.sel.style.display = at ? '' : 'none'; m.ptr.style.display = at ? '' : 'none';
        m.num.textContent = tiedIx >= 0 ? String(tiedIx + 1) : '';
      }
      // leader line to the label
      const lab = G.labels[id];
      let L = leadPool[li];
      if (!L) { L = leadPool[li] = mkSvg('line', { stroke: INK, 'stroke-width': 2.5, 'stroke-dasharray': '2 4', opacity: 0.8 }, gLead); }
      li++;
      if (lab && lab.shown) {
        const q = scr(labelWorld(A, id));
        L.setAttribute('x1', p.x.toFixed(1)); L.setAttribute('y1', p.y.toFixed(1)); L.setAttribute('x2', q.x.toFixed(1)); L.setAttribute('y2', q.y.toFixed(1)); L.style.display = '';
        lab.lab.classList.toggle('is-at', !!at); lab.lab.classList.toggle('is-tied', !!tied && !at);
      } else L.style.display = 'none';
    }
    for (let i = li; i < leadPool.length; i++) leadPool[i].style.display = 'none';
    // the ghost demo: a see-through ring hops along the parts once (the first time LEFT / RIGHT matter)
    if (G.ghost && on) {
      const gh = G.ghost, ps = partsOf(A, C), k = gh.k * (ps.length - 1), i = Math.min(ps.length - 2, Math.floor(k));
      const p = anchorPt(A, ps[i].id), q = anchorPt(A, ps[i + 1].id), f = k - i;
      if (!gh.el) gh.el = mkSvg('circle', { r: 16, fill: 'none', stroke: K.lime, 'stroke-width': 5 }, gProp);
      gh.el.setAttribute('cx', (p.x + (q.x - p.x) * f).toFixed(1)); gh.el.setAttribute('cy', (p.y + (q.y - p.y) * f - Math.sin(f * Math.PI) * 18).toFixed(1));
      gh.el.setAttribute('opacity', (0.75 * Math.sin(Math.PI * gh.k)).toFixed(2));
    }
    // the cue object
    if (G.cue && G.cue !== 'lamp' && G.cueVisible !== false) {
      const c = scr(cueWorld(G.cue));
      cueEl.setAttribute('transform', `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)})`);
      cueEl.style.display = '';
    } else cueEl.style.display = 'none';
    // props (the chair, the thought bubble, a "?", a piece of yarn) follow their part
    for (const pr of G.props) {
      const p = pr.at === 'static' ? scr(V(stat.obj.position.x - 0.9, stat.obj.position.y + 1.2, stat.obj.position.z + 0.5)) : anchorPt(pr.A || A, pr.at, pr.cue);
      pr.el.setAttribute('transform', `translate(${(p.x + (pr.dx || 0)).toFixed(1)} ${(p.y + (pr.dy || 0)).toFixed(1)})`);
    }
  }
  function addProp(at, html, o = {}) { const el = mkSvg('g', {}, gProp); el.innerHTML = html; const pr = { at, el, A: o.A, cue: o.cue, dx: o.dx || 0, dy: o.dy || 0 }; G.props.push(pr); return pr; }
  function clearProps() { for (const p of G.props) p.el.remove(); G.props = []; }
  function drawDot() {
    const D = G.dot;
    if (!D) { dotEl.style.display = 'none'; return; }
    const p = D.from, q = D.to;
    const P = qAt(anchorPt(D.A, p, D.cue), anchorPt(D.A, q, D.cue), D.k, 22);
    dotEl.style.display = '';
    dotEl.setAttribute('transform', `translate(${P.x.toFixed(1)} ${(P.y + (D.wob ? Math.sin(S.time * 30) * 3 : 0)).toFixed(1)})`);
    dotEl.style.opacity = D.fade == null ? '1' : String(D.fade);
    dotEl.querySelector('.rg-q').setAttribute('display', D.q ? '' : 'none');
  }
  /** Send the message dot along pts (anchors) on animal A. At each stop it rests 120 ms and calls onStop(i, id). */
  async function runDot(A, pts, o = {}) {
    const my = run;
    const slow = o.slow ? 2.2 : 1;
    const last = o.stopAt != null ? Math.min(o.stopAt, pts.length - 1) : pts.length - 1;
    if (rm()) {
      // less motion: the stop cards appear in order, no travelling dot
      for (let i = 1; i <= last; i++) { if (!ok(my)) return; if (o.gapAt === i) return 'gap'; if (o.onStop) o.onStop(i, pts[i]); await kit.after(300 * slow); }
      return;
    }
    voice('send', 0.05, (E) => E.T({ f: 880, a: 0.002, d: 0.09, g: 0.2, type: 'sine' }));
    sfx.play('pop', { gain: 0.6 });
    for (let i = 0; i + 1 < pts.length; i++) {
      if (!ok(my)) return;
      if (o.stopAt != null && i >= o.stopAt) break;
      const D = { A, from: pts[i], to: pts[i + 1], k: 0, cue: o.cue, q: false };
      G.dot = D;
      const p = anchorPt(A, pts[i], o.cue), q = anchorPt(A, pts[i + 1], o.cue);
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      const ms = Math.max(170, Math.min(560, len * 1.6)) * slow;
      if (o.gapAt === i + 1) {
        // the cut: the dot reaches the gap, wobbles on the brink, fades
        await kit.tween(D, { k: 0.02 }, ms * 0.6, 'linear');
        D.wob = true; await kit.after(600); D.wob = false;
        await kit.tween(D, { fade: 0 }, 500, 'out');
        G.dot = null;
        return 'gap';
      }
      await kit.tween(D, { k: 1 }, ms, 'linear');
      if (!ok(my)) return;
      if (o.q && i + 1 === last) D.q = true;
      if (o.onStop) o.onStop(i + 1, pts[i + 1]);
      await kit.after(120 * slow);
    }
    if (!o.keep) G.dot = null;
  }
  const SPARK_DEG = [0, 2, 4];
  function stopSound(i) { sfx.play('spark', { i: SPARK_DEG[(i - 1) % 3] || 0, gain: 0.7 }); }

  // ── the clock and the paper strips ──
  let handA = 0;
  function clockShow(on) { clockEl.hidden = !on; }
  function clockSet(n) { digitsEl.textContent = n == null ? '0' : String(n); readEl.classList.remove('is-new'); void readEl.offsetWidth; readEl.classList.add('is-new'); }
  function clockHand(a) { handA = a; handEl.setAttribute('transform', `rotate(${(a * 360).toFixed(1)} 50 50)`); }
  /** strips: [{ label, times, ring (dot shape), mid }] */
  function setStrips(list) {
    stripsEl.innerHTML = '';
    const range = stripRange(list.flatMap((s) => s.times));
    for (const s of list || []) {
      const el = div('rg-strip');
      const ticks = Array.from({ length: Math.floor(range / (range > 100 ? 50 : 10)) + 1 }, (_, k) => k * (range > 100 ? 50 : 10));
      el.innerHTML = `<div class="rg-strip__lab">${esc(s.label || '')}</div><div class="rg-strip__band">${ticks.map((t) => `<i class="rg-strip__tick" style="left:${(t / range) * 100}%"></i><span class="rg-strip__n" style="left:${(t / range) * 100}%">${t}</span>`).join('')}</div>`;
      const band = el.querySelector('.rg-strip__band');
      const seen = {};
      s.times.forEach((t, k) => {
        const d = div(`rg-strip__dot${s.ring ? ' is-ring' : ''}`);
        const n = (seen[t] = (seen[t] || 0) + 1);
        d.style.left = `${(t / range) * 100}%`; d.style.bottom = `${2 + (n - 1) * 15}px`;
        if (s.mid && k === s.times.indexOf(middle(s.times))) d.classList.add('is-mid');
        band.appendChild(d);
      });
      if (s.mid && s.times.length) { const m = div('rg-strip__mid', LINES.middle); m.style.left = `${(middle(s.times) / range) * 100}%`; band.appendChild(m); }
      stripsEl.appendChild(el);
    }
  }

  // ── choice tiles (in the panel; the question is the instruction line) ──
  function choose(o) {
    return new Promise((resolve) => {
      const gone = o.gone || new Set();
      const cols = [K.bananaHi, K.limeHi, '#ffc9a8'];
      tilesEl.innerHTML = o.choices.map((c, k) => `<div class="rg-tile${gone.has(k) ? ' is-gone' : ''}" style="--c:${cols[k % 3]}">${esc(c)}</div>`).join('');
      let sel = o.none ? -1 : 0; while (sel >= 0 && gone.has(sel) && sel < o.choices.length - 1) sel++;
      G.choice = { sel, n: o.choices.length, answer: o.answer, kind: o.kind || 'card', gone, choices: o.choices,
        done: (k) => { tilesEl.innerHTML = ''; G.choice = null; setRail(); resolve(k); } };
      tilesEl.querySelectorAll('.rg-tile').forEach((t, k) => t.classList.toggle('is-on', k === sel));
      if (o.ask) goal(o.ask);
      read(`${o.ask || ''}. ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`);
      hud.describe(`${o.ask || ''} ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`);
      G.phase = 'choice'; setRail();
    });
  }
  function choiceKey(key) {
    const P = G.choice; if (!P) return;
    G.idle = 0;
    const tiles = tilesEl.querySelectorAll('.rg-tile');
    if (key === 'left' || key === 'right') {
      const dir = key === 'right' ? 1 : -1;
      if (P.sel < 0) P.sel = dir > 0 ? -1 : P.n;
      for (let k = 0; k < P.n; k++) { P.sel = (P.sel + dir + P.n) % P.n; if (!P.gone.has(P.sel)) break; }
      tiles.forEach((t, k) => t.classList.toggle('is-on', k === P.sel));
      sfx.play('menuMove', { i: P.sel * 2 });
      read(P.choices[P.sel]);
    } else if (key === 'space') {
      if (P.sel < 0 || P.gone.has(P.sel)) { S.notYet('space', { right: 'right', shout: false }); return; }
      sfx.play('menuSelect'); P.done(P.sel);
    }
  }
  /** A card that comes back with the picked choice struck out after each miss. Resolves true when right first time. */
  async function cardLoop(my, o, onMiss) {
    const gone = new Set(); let first = true;
    for (;;) {
      const k = await choose(Object.assign({}, o, { gone }));
      if (!ok(my)) return null;
      if (o.answer == null || k === o.answer) return { first, k };
      first = false; gone.add(k); G.misses++;
      G.busy = true; setRail();
      await onMiss(k);
      G.busy = false;
      if (!ok(my)) return null;
      if (G.misses >= 2 && !G.noHints) autoHint();
    }
  }

  // ── flow ──
  function playList(lv) { return lv.items.filter((d) => !d.spicy && (ALL || !d.extra)); }
  const scoredSlots = () => levels.reduce((n, lv) => n + playList(lv).reduce((m, d) => m + (d.scored ? (d.type === 'relay' ? (d.legs || []).length : 1) : 0), 0), 0);
  function start() {
    const my = ++run;
    hud.level(0, 0);
    if (isRemix) return remixStart(my);
    if (ctx.level > 1) { G.li = Math.min(levels.length - 1, Math.max(0, (ctx.level || 1) - 1)); G.toyDone = true; }
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.li];
    G.ii = 0; G.list = playList(lv); G.paths = Object.assign({}, G.paths);
    hud.level(G.li + 1, levels.length);
    hud.title(`${qTitle} · ${lv.name}`);
    const first = G.list[0];
    if (first && first.type === 'toy' && !G.toyDone) { hud.level(0, 0); return itemStart(my); }
    resetItemUI(); G.phase = 'card'; setRail();
    const pl = playLevels[G.li] || {};
    if (!G.goal) goal(lv.name);                      // the line is never empty (an empty line resizes the view)
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: lv.name, lines: [pl.goal || ''], keys: [{ key: 'space', label: 'PLAY', primary: true }] });
    if (!ok(my)) return;
    if (G.list[0] && G.list[0].type === 'toy') G.ii = 1;
    itemStart(my);
  }
  function resetItemUI() {
    S.voice.clear(); ohmPin.show(false); statPin.show(false); S.progress(null);   // the goal line is replaced by the next item's (an empty line would resize the view)
    G.w = null; G.dot = null; G.cut = null; G.ghost = null; G.choice = null; tilesEl.innerHTML = '';
    clearProps(); clearStopTexts(); setCue(null);
    for (const p of Object.values(G.labels)) { p.lab.classList.remove('is-wob'); }
    for (const m of Object.values(markPool)) m.gi.classList.remove('is-wob');
    G.labelsOn = true; G.marksOn = true; G.tableau = false;
    for (const a of Object.values(ANIM)) { a.k = G.panelOn ? K_PANEL : 1; a.dx = 0; a.wig = 0; a.lift = 0; a.frozen = false; a.spr.bob = 0.06; a.spr.obj.material.opacity = 1; }
  }
  async function itemStart(my, o = {}) {
    const def = o.def || G.list[G.ii];
    if (!def) return levelDone(my);
    const it = Object.assign({}, def, { li: G.li, ii: G.ii });
    G.item = it;
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.misses = 0; G.busy = false; G.usedHint = false;
    G.noHints = !!G.noHintsNext; G.noHintsNext = false;
    S.notYet.reset();
    resetItemUI();
    G.phase = 'busy'; setRail();
    const wireNext = async (m, i) => { await wireItem(m, i); if (ok(m)) nextItem(m); };
    const handler = { toy: toyItem, time: timeItem, idea: cardItem, card: cardItem, wire: wireNext, cut: cutItem, notice: noticeItem, relay: relayItem }[it.type];
    if (!handler) { G.ii++; return itemStart(my); }
    return handler(my, it);
  }
  function record(first, o = {}) {
    const it = it0();
    if (isRemix || !it.scored) return;
    G.log.push({ li: G.li, first: !!first, path: !!o.path, three: it.starThree || null });
    if (it.starThree) G.star3[it.starThree] = !!first && !G.usedHint;
    setRail();
  }
  async function afterLine(my, text, mood = 'proud') {
    const t = line(text);
    if (t) ohmSay(t, mood);
    await kit.after(rm() ? 900 : Math.min(3400, 1500 + t.length * 24));
    return ok(my);
  }
  function nextItem(my) { G.ii++; if (G.ii < G.list.length) return itemStart(my); return levelDone(my); }
  async function levelDone(my) {
    ctx.progress((G.li + 1) / levels.length, `level ${G.li + 1} done`);
    const rs = G.log.filter((r) => r.li === G.li);
    const firsts = rs.filter((r) => r.first).length;
    const stars = !rs.length ? 3 : firsts === rs.length ? 3 : firsts * 2 >= rs.length ? 2 : 1;
    resetItemUI(); panelMode(false); G.phase = 'card'; setRail();
    sfx.play('great');
    S.burst([X_WIRE, TABLE_Y + 2, 0.6], { count: rm() ? 10 : 30, up: 9, speed: 7, colors: [K.green, K.banana, K.white, K.lime] });
    if (ANIM[G.animal]) ANIM[G.animal].spr.hop(0.5, 360);
    if (!rm()) S.bump(3);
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
    const slots = scoredSlots();
    const firstTry = G.log.filter((r) => r.first).length;
    const three = Object.keys(G.star3).length >= 2 ? Object.values(G.star3).every(Boolean) : false;
    const stars = starsFor({ firstTry, scored: slots, starThree: three }, C.stars || {});
    G.phase = 'done'; setRail();
    S.burst([X_WIRE, 5, 0.6], { count: 30, up: 10, speed: 9, colors: [K.green, K.banana, K.white, K.lime] });
    sfx.play('win');
    if (!G.completed) {
      G.completed = true;
      ctx.complete({ stars, score: firstTry, data: { times: G.times, calm: G.calm, noticed: G.noticed, firstTry, log: G.log.map((r) => ({ level: r.li + 1, first: r.first })) } });
    }
    const next = stars < 2 ? `For more stars: right on the first try (${firstTry} of ${slots} today).` : stars < 3 ? 'For three stars: the two big-idea cards with no hint.' : 'Every path ran, and the big ideas stuck.';
    await kit.cards.finish({ stars, score: firstTry, title: 'The garden path is whole!', lines: [line(C.doneShort || 'Sense organ, brain, muscles: one path, and it takes time.'), next] });
    if (!ok(my)) return;
    const spicy = levels.flatMap((lv, li) => lv.items.map((d) => ({ d, li }))).find((x) => x.d.spicy);
    if (spicy && !G.spicyDone) {
      G.phase = 'card';
      const k = await S.card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY!', title: LINES.spicyTitle, lines: [line(spicy.d.story || '')], keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'right', label: 'PLAY AGAIN' }] });
      if (!ok(my)) return;
      if (k === 'space') { G.spicyDone = true; G.li = spicy.li; G.list = [spicy.d]; G.ii = 0; G.afterSpicy = true; return itemStart(my); }
    }
    restart(my);
  }
  function restart(my) { G.li = 0; G.toyDone = true; G.log = []; G.star3 = {}; G.afterSpicy = false; setRail(); levelStart(my); }

  // ── the toy (free play, 15 s): the big pad jumps the clock hand and lights the lamp; LEFT / RIGHT walk a loose
  //    yarn end round a sleeping snail; the feeler makes the snail's own feeler twitch. Nothing is judged. ──
  function toyItem(my, it) {
    panelMode(true); clockShow(true); setStrips([]);
    showAnimal(ANIM.snail ? 'snail' : Object.keys(ANIM)[0]);
    G.labelsOn = false; showLabels();
    G.w = { def: { animal: G.animal, path: [] }, tied: [], yarnAt: partsOf(G.animal, C)[0].id };
    G.toyT = 0; G.toyPresses = 0;
    goal(LINES.toy, ['space']);
    if (it.prompt) ohmSay(it.prompt, 'happy');
    G.phase = 'toy'; setRail();
  }
  function toyKey(key) {
    G.toyPresses++;
    if (key === 'left' || key === 'right') { moveYarn(key === 'right' ? 1 : -1); return; }
    if (key === 'space') {
      lamp(true); sfx.play('bell', { gain: 0.5 }); cap('lamp', 900);
      clockHand(handA + 0.18);
      clockSet(G.toyPresses);
      kit.after(900, () => { if (G.phase === 'toy') lamp(false); });
      return;
    }
    if (key === 'click') { setPose(G.animal, 'twitch', 500); sfx.play('pop', { size: 1.3 }); cap('touch', 900); }
  }
  async function endToy() {
    const my = run;
    G.phase = 'busy'; setRail(); lamp(false); clockHand(0); clockSet(0);
    const it = it0();
    await afterLine(my, it.after || '', 'happy');
    if (!ok(my)) return;
    G.toyDone = true;
    hud.level(G.li + 1, levels.length);
    nextItem(my);
  }

  // ── laying a path (wire) ──
  function wireItem(my, it, o = {}) {
    return new Promise((resolve) => {
      const def = o.def || it;
      panelMode(false); clockShow(false); setStrips([]);
      showAnimal(def.animal);
      G.labelsOn = true; showLabels();
      const kind = cueKindOf(def);
      setCue(kind, def.cue);
      if (kind === 'lamp') lamp(true); else lamp(false);
      G.yarns = [];
      G.w = { def, tied: [], yarnAt: partsOf(def.animal, C)[0].id, first: true, forkStage: 0, branch: [], resolve, my, misses: 0 };
      goal(line(goalFor(def.response)), ['left', 'right']);
      const intro = def.story || def.say || def.prompt;
      if (intro) ohmSay(intro, 'happy');
      else if (o.leg) ohmSay(o.leg, 'happy');
      G.phase = 'wire'; setRail();
      read(`${def.cue} ${def.response}`);
      if (!G.demoSeen && !rm()) {
        G.demoSeen = true;
        kit.after(900, () => { if (!ok(my) || G.phase !== 'wire' || G.w.tied.length) return; const gh = { k: 0 }; G.ghost = gh; S.rail.glow('right', true); kit.tween(gh, { k: 1 }, 1600, 'linear').then(() => { if (G.ghost === gh) { G.ghost = null; if (gh.el) gh.el.remove(); } S.rail.glow('right', false); }); });
      }
    });
  }
  function moveYarn(dir) {
    const w = G.w; if (!w) return;
    const skip = w.forkStage ? w.def.path.slice(0, 2) : w.tied;
    w.yarnAt = nextPart(G.animal, w.yarnAt, skip, dir, C);
    const ix = partsOf(G.animal, C).findIndex((p) => p.id === w.yarnAt);
    sfx.play('menuMove', { i: ix * 2 });
    read(label(G.animal, w.yarnAt));
    if (G.ghost) { if (G.ghost.el) G.ghost.el.remove(); G.ghost = null; }
  }
  function tie() {
    const w = G.w;
    const id = w.yarnAt;
    if (w.forkStage) { w.branch = [id]; }
    else w.tied.push(id);
    sfx.play('place'); sfx.play('snap', { gain: 0.5 });
    labPop(id);
    const n = w.forkStage ? 1 : w.tied.length;
    if (w.forkStage || n >= 3) {
      G.phase = 'send'; goal(LINES.send, ['space']); setRail();
      return;
    }
    w.yarnAt = nextPart(G.animal, id, w.tied, 1, C);
    setRail();
  }
  async function sendPath() {
    const w = G.w, def = w.def, A = def.animal, my = run;
    G.busy = true; G.phase = 'sending'; setRail(); G.idle = 0;
    S.voice.hide('ohm');
    const item = Object.assign({}, def, { forkStage: w.forkStage });
    const j = w.forkStage ? judgeFork(def, w.branch[0], C) : judgePath(def, w.tied, C);
    const laid = w.forkStage ? ['cue', def.path[0], def.path[1], w.branch[0]] : ['cue', ...w.tied];
    // the main yarn stays drawn while the dot runs
    const fixed = w.forkStage ? [{ A, pts: ['cue', ...def.path], col: K.orange, cue: w.cue0 || G.cue }] : [];
    G.yarns = fixed.concat([{ A, pts: laid, col: w.forkStage ? K.redHi : K.orange, cue: G.cue, main: true }]);
    G.phase = 'running'; setRail();
    const stopAt = j.ok ? null : j.firstOff + 1;   // the dot runs to the first stop that departs, and stops there
    await runDot(A, laid, { stopAt, cue: G.cue, keep: !j.ok, q: j.key === 'skipBrain', onStop: (i, id) => {
      stopSound(i);
      const isOff = !j.ok && i === j.firstOff + 1;
      const offCard = { wrongSense: `waiting for ${(partOf(A, id, C) || {}).takes || 'its turn'}…`, skipBrain: 'now what?', brainFirst: 'nothing to work on' }[j.key];
      stopText(id, isOff && offCard ? offCard : stopCard(A, id, item, C));
      labPop(id);
      if (kit.settings && kit.settings.readAloud) read(`${label(A, id)}: ${stopCard(A, id, item, C)}`);
    } });
    if (!ok(my)) return;
    if (j.ok) {
      G.dot = null;
      await respond(my, A, w.forkStage ? def.fork2.response : def.response);
      if (!ok(my)) return;
      if (!w.forkStage) G.paths[A] = def.path.slice();
      else G.forks[A] = [def.path[1], w.branch[0]];
      if (def.fork && !w.forkStage) {
        // the fork: a new cue, the same eyes and brain; tie only the last stop
        w.cue0 = G.cue;
        w.forkStage = 1; w.branch = [];
        w.yarnAt = nextPart(A, def.path[1], def.path.slice(0, 2), 1, C);
        G.yarns = [{ A, pts: ['cue', ...def.path], col: K.orange, cue: w.cue0 }];
        clearStopTexts(); clearProps();
        setPose(A, 'idle');
        setCue(cueKindOf(def.fork2), def.fork2.cue);
        goal(line(goalFor(def.fork2.response)));
        ohmSay(def.fork2.prompt || LINES.fork, 'happy');
        G.busy = false; G.phase = 'wire'; setRail();
        return;
      }
      const first = w.first;
      sfx.play('good');
      S.burst(partWorld(A, (w.forkStage ? w.branch[0] : def.path[2])).clone(), { count: 6, up: 5, speed: 4, colors: [K.green, K.lime, K.limeHi] });
      if (!o_relay()) record(first, { path: true });
      const sense = label(A, def.path[0]), muscle = label(A, w.forkStage ? w.branch[0] : def.path[2]);
      const said = def.after && !w.relay ? def.after : L('arrived', { sense: sense.charAt(0).toUpperCase() + sense.slice(1), muscle });
      if (!w.noAfter) await afterLine(my, said);
      if (!ok(my)) return;
      G.busy = false;
      w.resolve({ first });
      return;
    }
    // a model that runs to a silly end: the gag plays where the message got to
    w.first = false; w.misses++; G.misses++;
    await gag(my, A, j, item);
    if (!ok(my)) return;
    G.dot = null;
    // then the model: untie from the first stop that departs (right stops stay tied); the yarn end comes back
    const bad = j.part;
    if (G.labels[bad]) labPop(bad, 'is-wob');
    if (markPool[bad]) { const gi = markPool[bad].gi; gi.classList.remove('is-wob'); void gi.getBoundingClientRect(); gi.classList.add('is-wob'); }
    sfx.play('notYet'); ohm.setMood('puzzled');
    const p = partOf(A, bad, C) || {};
    ohmSay(L(j.key, { part: p.label || bad, takes: p.takes || '' }), 'puzzled');
    if (w.forkStage) { w.branch = []; w.yarnAt = nextPart(A, def.path[1], def.path.slice(0, 2), 1, C); }
    else { w.tied = w.tied.slice(0, j.firstOff); w.yarnAt = nextPart(A, w.tied.length ? w.tied[w.tied.length - 1] : partsOf(A, C)[partsOf(A, C).length - 1].id, w.tied, 1, C); }
    G.yarns = w.forkStage ? [{ A, pts: ['cue', ...def.path], col: K.orange, cue: w.cue0 }] : [];
    await kit.after(rm() ? 300 : 900);
    if (!ok(my)) return;
    clearStopTexts(); clearProps();
    for (const id of (w.forkStage ? def.path.slice(0, 2) : w.tied)) stopText(id, stopCard(A, id, item, C));
    setPose(A, 'idle'); ANIM[A].wig = 0;
    goal(line(goalFor(w.forkStage ? def.fork2.response : def.response)));
    G.busy = false; G.phase = 'wire'; setRail();
    if (w.misses >= 2 && !G.noHints) autoHint();
  }
  const o_relay = () => !!(G.w && G.w.relay);
  /** The animal does what the right path makes it do. */
  async function respond(my, A, resp) {
    const a = ANIM[A]; if (!a) return;
    cap('respond', 1000);
    const labelsWere = G.labelsOn; G.labelsOn = false; showLabels();   // while the animal moves, its labels step aside
    const r = String(resp || '');
    if (/taps/i.test(r)) { setPose(A, 'tap', 900); sfx.play('press'); a.spr.squash(0.15); }
    else if (/pulls into/i.test(r)) { setPose(A, 'in'); sfx.play('whooshDown'); a.spr.squash(0.3); }
    else if (/\bOUT\b/.test(r)) { setPose(A, 'in'); await kit.after(250); setPose(A, 'idle'); a.spr.squash(-0.35); sfx.play('whooshUp'); }
    else if (/freezes/i.test(r)) { setPose(A, 'freeze'); a.frozen = true; a.spr.bob = 0; sfx.play('place'); }
    else if (/hops/i.test(r)) { setPose(A, 'hop'); a.spr.hop(1.2, 420); sfx.play('whooshUp'); if (!rm()) { await kit.tween(a, { dx: 2.2 }, 420, 'out'); await kit.tween(a, { dx: 0 }, 420, 'inOut'); } setPose(A, 'idle'); }
    else if (/flies/i.test(r)) { setPose(A, 'fly'); sfx.play('whooshUp'); if (!rm()) { await kit.tween(a, { dx: /leaf/.test(r) ? -2.4 : 2.6, lift: 1.4 }, 520, 'out'); await kit.after(250); await kit.tween(a, { dx: 0, lift: 0 }, 520, 'inOut'); } setPose(A, 'idle'); }
    else if (/tongue/i.test(r)) { setPose(A, 'tongue', 800); sfx.play('pop', { size: 0.8 }); }
    else if (/jumps/i.test(r)) { setPose(A, 'jump'); a.spr.hop(1.6, 460); sfx.play('whooshUp'); if (!rm()) { await kit.tween(a, { dx: -2.4 }, 460, 'out'); await kit.tween(a, { dx: 0 }, 460, 'inOut'); } setPose(A, 'idle'); }
    else a.spr.hop(0.6);
    if (!ok(my)) return;
    S.burst(partWorld(A, (PARTS_AT[A] && Object.keys(PARTS_AT[A])[0]) || 'brain').clone(), { count: 6, up: 4, speed: 3, colors: [K.green, K.lime, K.banana] });
    await kit.after(rm() ? 300 : 700);
    G.labelsOn = labelsWere; showLabels();
  }
  /** Funny, then the model (spec §6). */
  async function gag(my, A, j, item) {
    const a = ANIM[A], id = j.part;
    if (j.key === 'wrongSense') {
      // the ear waits, politely, on a tiny chair; the cue shines on
      addProp(id, `<g transform="translate(-44 6)"><path d="M4 30 L4 52 M30 30 L30 52 M6 40 L28 40" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><rect x="0" y="24" width="34" height="8" rx="3" fill="${K.banana}" stroke="${INK}" stroke-width="3"/><rect x="0" y="-6" width="8" height="34" rx="3" fill="${K.banana}" stroke="${INK}" stroke-width="3"/></g>`);
      sfx.play('bump', { gain: 0.5 });
      await kit.after(1300);
    } else if (j.key === 'brainFirst') {
      // a thought bubble with nothing in it
      addProp(id, `<g transform="translate(26 -40)"><circle cx="-14" cy="26" r="4" fill="#fff" stroke="${INK}" stroke-width="2.5"/><circle cx="-6" cy="16" r="6" fill="#fff" stroke="${INK}" stroke-width="2.5"/><ellipse cx="16" cy="-6" rx="30" ry="20" fill="#fff" stroke="${INK}" stroke-width="3"/></g>`);
      sfx.play('pop', { size: 1.4, gain: 0.5 });
      await kit.after(1400);
    } else if (j.key === 'skipBrain') {
      // the legs dance by themselves, a "?" on the message; the animal looks down, surprised
      sfx.play('jackInBox', { gain: 0.6 }); hud.caption(`boing boing: the ${label(A, id)} wiggle on their own`, 1400);
      setPose(A, PARTS_AT[A] && /hand/.test(id) ? 'dance' : 'idle');
      if (!rm()) { await kit.tween(a, { wig: 1 }, 1200, 'linear'); a.wig = 0; } else await kit.after(800);
      await kit.after(300);
    } else if (j.key === 'wrongMuscle') {
      // the wrong muscle does its job: the frog flicks its tongue at a shadow, it sticks and snaps back
      if (/tongue/i.test(id)) { setPose(A, 'tongue', 700); sfx.play('pop'); await kit.after(400); a.spr.squash(0.3); sfx.play('snap'); }
      else if (/leg/i.test(id)) { setPose(A, A === 'frog' ? 'jump' : 'hop'); a.spr.hop(0.9, 380); sfx.play('whooshUp'); await kit.after(500); setPose(A, 'idle'); }
      else if (/wing/i.test(id)) { setPose(A, 'fly'); a.spr.hop(0.7, 360); await kit.after(500); setPose(A, 'idle'); }
      else { setPose(A, 'tap', 600); sfx.play('press'); }
      await kit.after(700);
    } else {
      // not on any path: the stomach gurgles, the shell knocks, the tail fluffs, the stinger … wiggles
      if (id === 'stomach') { sfx.play('duck', { gain: 0.6 }); cap('gurgle', 1200); }
      else if (id === 'shell') { sfx.play('bump'); sfx.play('bump', { gain: 0.6 }); }
      else sfx.play('pop', { size: 1.6, gain: 0.6 });
      addProp(id, `<text class="rg-q" x="10" y="-14">?</text>`);
      a.spr.squash(0.25);
      await kit.after(1300);
    }
    void item;
  }

  // ── a timing round: be the animal (spec §4.3) ──
  async function timeItem(my, it) {
    const A = it.as;
    panelMode(true); clockShow(true); clockHand(0); clockSet(0);
    showAnimal(A);
    G.labelsOn = false; showLabels();
    const path = G.paths[A] || null;
    G.yarns = path ? [{ A, pts: path.slice(), col: K.orange }] : [];
    if (G.forks[A]) G.yarns.push({ A, pts: G.forks[A].slice(), col: K.redHi });
    const kind = it.cue === 'choice' ? null : it.cue === 'light' ? (A === 'bee' ? 'bud' : 'lamp') : it.cue === 'touch' ? 'finger' : 'leaf';
    setCue(kind === 'leaf' ? null : kind, '', kind !== 'finger');
    lamp(false);
    goal(LINES.ready);
    const R = G.round = { A, it, cue: it.cue, times: [], path };
    if (it.cue === 'sound' && sfx.muted) R.cue = 'touch';          // "Sound off or not heard": the touch round
    setStrips([{ label: '', times: [], mid: false }]);
    // the ready card: two equal choices, the light on neither (a no-speed way is an equal choice every round)
    goal(LINES.ready);
    const pick = await choose({ choices: [LINES.timeIt, LINES.watt], none: true, kind: 'ready' });
    if (!ok(my)) return;
    R.calm = pick === 1; G.calm[A] = R.calm;
    G.times[A] = [];
    setStrips([{ label: R.calm ? 'Ms. Watt' : '', times: [], mid: false }]);
    S.pressSound(false);
    if (R.calm) {
      R.log = logFor(it, C);
      goal(path ? LINES.calmPath : LINES.calm, ['space']);
      G.phase = 'calm'; setRail();
      return;
    }
    goal(timeGoal(R), R.cue === 'choice' ? ['left', 'right'] : R.cue === 'touch' ? ['click', 'space'] : ['space']);
    if (it.prompt) ohmSay(it.prompt, 'happy', 4200);
    await kit.after(rm() ? 600 : 1800);
    if (!ok(my)) return;
    G.trial = 0;
    nextTry(my);
  }
  function timeGoal(R) {
    if (R.cue === 'choice') return 'Catch the bug. Dodge the shadow.';
    if (R.cue === 'touch') return 'Tap the big pad when you feel it.';
    if (R.cue === 'sound') return 'Tap the big pad when you hear it.';
    return R.A === 'bee' ? 'Tap the big pad when the flower opens.' : 'Tap the big pad when the lamp lights.';
  }
  function nextTry(my) {
    const R = G.round; if (!R || !ok(my)) return;
    clockHand(0); clockSet(0); lamp(false); G.cueShown = false; G.side = null;
    if (R.cue === 'choice') setCue(null, '');
    if (R.A === 'bee' && R.cue === 'light') setCue('bud', '');
    setPose(R.A, 'idle');
    if (R.cue === 'touch') { G.phase = 'waiting'; setRail(); duck(true); return; }
    G.phase = 'waiting'; setRail(); duck(true);
    const wait = (TM.waitMin + Math.random() * (TM.waitMax - TM.waitMin)) * 1000;
    R.waitT = kit.after(wait, () => { if (ok(my) && G.phase === 'waiting' && G.round === R) cueOn(my); });
  }
  let musicDucked = false;
  function duck(on) {
    if (on === musicDucked) return; musicDucked = on;
    try { const e = sfx.engine; if (e && e.music && e.music.reading) e.music.reading(on); } catch (_) { /* no music */ }
  }
  function cueOn(my) {
    const R = G.round;
    G.phase = 'cue'; G.cueShown = true; R.cueAt = performance.now();
    if (R.cue === 'light') { if (R.A === 'bee') setCue('flower', ''); else lamp(true); sfx.play('bell', { gain: 0.45 }); cap('lamp', 900); }
    else if (R.cue === 'sound') { voice('rustle', 0.2, (E) => { for (let k = 0; k < 3; k++) E.N({ at: k * 0.065, color: 'pink', a: 0.003, d: 0.035, g: 0.3, filt: { type: 'bp', f: 2200, f1: 3600, ft: 0.035, q: 1.2 } }); }); }
    else if (R.cue === 'choice') { G.side = Math.random() < 0.5 ? 'left' : 'right'; setCue(G.side === 'left' ? 'bugL' : 'shadow', ''); if (G.side === 'left') { cueEl.innerHTML = CUE_SVG.bug; } }
    setRail();
    R.lostT = kit.after(TM.tooLongFrom * 1000, () => { if (ok(my) && G.phase === 'cue' && G.round === R) lostTry(my); });
  }
  async function lostTry(my) {
    G.phase = 'busy'; G.cueShown = false; setRail(); duck(false);
    ohmSay(L('tooLong'), 'puzzled');
    await kit.after(1600);
    if (ok(my)) nextTry(my);
  }
  async function tooSoon(my) {
    const R = G.round;
    if (R.waitT) R.waitT.cancel(); if (R.lostT) R.lostT.cancel();
    G.phase = 'busy'; G.cueShown = false; setRail(); duck(false);
    sfx.play('staticGiggle', { gain: 0.35 }); cap('tooSoon', 1000);
    stat.setMood('surprised'); stat.squash(0.3);
    staticSay(L('tooSoon'), 2400);
    await kit.after(1800);
    stat.setMood('happy');
    if (ok(my)) nextTry(my);
  }
  async function wrongPad(my) {
    const R = G.round;
    if (R.lostT) R.lostT.cancel();
    G.phase = 'busy'; G.cueShown = false; setRail(); duck(false);
    setPose(R.A, G.side === 'right' ? 'tongue' : 'jump', 700); sfx.play('staticGiggle', { gain: 0.35 });
    if (G.side === 'left') ANIM[R.A].spr.hop(0.8, 360);
    ohmSay(G.side === 'right' ? L('wrongPad') : LINES.jumpedBug, 'happy');
    await kit.after(1800);
    if (ok(my)) nextTry(my);
  }
  async function stopClock(my, ms) {
    const R = G.round;
    if (R.lostT) R.lostT.cancel();
    duck(false);
    const c = classify(ms, { timing: TM });
    if (c === 'tooSoon') return tooSoon(my);
    if (c === 'tooLong') return lostTry(my);
    const n = roundTime(ms);
    G.phase = 'busy'; G.cueShown = false; setRail();
    sfx.play('press');                                  // the same single press every time, after the clock stopped
    return countTry(my, n);
  }
  /** A counted try: the clock shows it, a dot drops on the strip, the message runs the path in slow motion. */
  async function countTry(my, n) {
    const R = G.round;
    G.lastTime = n; R.times.push(n); G.times[R.A] = R.times.slice(); saveGarden();
    clockHand(Math.min(1, n / 100)); clockSet(n);
    if (R.cue !== 'choice' && R.A !== 'you') setPose(R.A, R.cue === 'touch' && R.A === 'snail' ? 'in' : 'idle', 600);
    hud.describe(L('time', { n })); read(`${n} hundredths of a second`);
    sfx.play('tick'); sfx.play('place', { gain: 0.6 }); cap('clock', 900);
    setStrips([{ label: R.calm ? 'Ms. Watt' : '', times: R.times, mid: false, ring: false }]);
    const pth = R.path && R.cue === 'choice' && G.side === 'right' && G.forks[R.A] ? [R.path[0], ...G.forks[R.A]] : R.path;
    if (pth) await runDot(R.A, pth.slice(), { slow: true, onStop: (i) => stopSound(i + 1) });
    else await kit.after(900);
    if (!ok(my)) return;
    if (R.times.length < (R.trials || TM.trials || 3)) { if (R.calm) { G.phase = 'calm'; setRail(); } else nextTry(my); return; }
    // the middle dot is ringed
    for (let k = 0; k < R.times.length; k++) { sfx.play('count', { i: k }); await kit.after(160); }
    sfx.play('menuSelect'); cap('middle', 900);
    setStrips([{ label: R.calm ? 'Ms. Watt' : '', times: R.times, mid: true }]);
    clockSet(middle(R.times));
    S.pressSound(true);
    if (R.remix) {
      ohmSay(`The middle one is ${middle(R.times)}.`, 'proud');
      await kit.after(rm() ? 700 : 1600);
      G.round = null;
      const done = G.remixR; G.remixR = null;
      if (ok(my) && done) done.done(R.times.slice());
      return;
    }
    const [a, b, c] = R.times;
    ohmSay(L('middle', { a, b, c, m: middle(R.times) }), 'proud');
    await kit.after(rm() ? 900 : 2600);
    if (!ok(my)) return;
    await afterLine(my, R.it.after || '');
    if (!ok(my)) return;
    G.round = null;
    nextItem(my);
  }

  // ── cards: idea, card (and the compare card with Ms. Watt's log) ──
  function wattStrips() {
    const W = TM.wattLog || {};
    return [{ label: 'Ms. Watt · one pad', times: W.light || [], mid: true }, { label: 'Ms. Watt · two pads', times: W.choice || [], mid: true, ring: true }];
  }
  async function cardItem(my, it) {
    const A = G.animal && ANIM[G.animal] ? G.animal : 'you';
    goal(line(it.ask));
    panelMode(true);
    showAnimal(cardAnimal(it) || A);
    G.labelsOn = false; showLabels();
    const path = G.paths[G.animal];
    G.yarns = path ? [{ A: G.animal, pts: path.slice(), col: K.orange }] : [];
    setCue(null, '');
    clockShow(it.type === 'idea');
    if (it.log === 'watt') setStrips(wattStrips());
    else if (it.type === 'idea') setStrips([{ label: G.calm.you ? 'Ms. Watt' : '', times: G.times.you.length ? G.times.you : logFor({ as: 'you', cue: 'light' }, C), mid: true }]);
    else setStrips([]);
    if (it.type === 'idea') clockSet(middle(G.times.you.length ? G.times.you : logFor({ as: 'you', cue: 'light' }, C)));
    if (it.story) ohmSay(it.story, 'happy');
    const res = await cardLoop(my, { choices: it.choices, answer: it.answer, ask: line(it.ask), kind: it.log ? 'compare' : it.type }, (k) => cardGag(my, it, k));
    if (!res) return;
    record(res.first);
    await cardRight(my, it);
    if (!ok(my)) return;
    await afterLine(my, it.after);
    if (!ok(my)) return;
    nextItem(my);
  }
  function cardAnimal(it) {
    const t = `${it.story || ''} ${it.ask || ''}`;
    for (const A of ['rabbit', 'bee', 'frog', 'snail']) if (new RegExp(A, 'i').test(t) && ANIM[A]) return A;
    if (it.log || it.type === 'idea') return 'you';
    if (/brain's job|Makey|computer|wire/i.test(t)) return G.animal || 'you';
    return null;
  }
  /** A wrong pick plays out in the scene, then Ohm asks (never tells). */
  async function cardGag(my, it, k) {
    const tile = tilesEl.querySelectorAll('.rg-tile')[k];
    if (tile) { tile.classList.remove('is-off'); void tile.offsetWidth; tile.classList.add('is-off'); }
    sfx.play('notYet'); ohm.setMood('puzzled');
    const A = G.animal, c = String(it.choices[k] || '');
    if (/skipped|straight to the wings/i.test(c) && A) {
      // the message skips the brain: the muscles dance with a "?"
      const mus = (G.paths[A] || [])[2];
      if (mus) { await runDot(A, [(G.paths[A] || [])[0], mus], { keep: true, q: true }); sfx.play('jackInBox', { gain: 0.6 }); hud.caption(`boing boing: the ${label(A, mus)} wiggle on their own`, 1200); if (!rm()) { await kit.tween(ANIM[A], { wig: 1 }, 1000, 'linear'); ANIM[A].wig = 0; } G.dot = null; }
    } else if (/nothing changed/i.test(c) && A) {
      setPose(A, 'freeze', 1200); sfx.play('place'); await kit.after(1000);
    } else if (/tired|try really hard/i.test(c)) {
      stat.squash(0.4); stat.hop(0.9, 380); sfx.play('staticGiggle', { gain: 0.4 }); await kit.after(800);
    } else if (/twice as fast|anyway|by itself/i.test(c)) {
      await kit.after(200);
    } else { a2(A); await kit.after(700); }
    ohmSay(it.type === 'idea' ? (HINTS.idea || [])[1] || L('cardOff') : L('cardOff'), 'puzzled');
    await kit.after(1400);
  }
  function a2(A) { if (A && ANIM[A]) ANIM[A].spr.squash(0.25); }
  /** A right pick: the scene shows it once. */
  async function cardRight(my, it) {
    const A = G.animal, c = String(it.choices[it.answer] || '');
    sfx.play('good');
    if (/sense organ, and what the muscles do/i.test(c) && A === 'rabbit') {
      setCue('carrot', '', true);
      G.yarns = [{ A, pts: ['cue', 'eyes', 'brain', 'legMuscles'], col: K.orange, cue: 'carrot' }];
      await runDot(A, ['cue', 'eyes', 'brain', 'legMuscles'], { cue: 'carrot', onStop: (i) => stopSound(i) });
      if (!ok(my)) return;
      await respond(my, A, 'hops');
    } else if (/to the brain/i.test(c) && A === 'bee') {
      G.yarns = [{ A, pts: ['cue', 'eyes', 'brain', 'wingMuscles'], col: K.orange, cue: 'flower' }, { A, pts: ['cue', 'antennae', 'brain'], col: K.redHi, cue: 'smell' }];
      setCue('flower', '', true);
      addProp('cue', CUE_SVG.smell, { A, cue: 'smell' });
      await runDot(A, ['cue', 'antennae', 'brain'], { cue: 'smell', onStop: (i) => stopSound(i) });
      await runDot(A, ['cue', 'eyes', 'brain', 'wingMuscles'], { cue: 'flower', onStop: (i) => stopSound(i) });
      if (!ok(my)) return;
      await respond(my, A, 'flies');
    } else if (/travel and be worked on/i.test(c)) {
      lamp(true); await kit.after(500);
    } else await kit.after(300);
  }

  // ── the cut yarn: Static borrows a piece; what happens now? ──
  async function cutItem(my, it) {
    const A = it.animal;
    panelMode(true); clockShow(false); setStrips([]);
    showAnimal(A);
    G.labelsOn = false; showLabels();
    const path = G.paths[A] || (levels[G.li].items.find((d) => d.type === 'wire' && d.animal === A) || {}).path;
    G.paths[A] = path;
    setCue('finger', '', true);
    G.yarns = [{ A, pts: ['cue', ...path], col: K.orange, cue: 'finger', main: true }];
    G.busy = true; setRail();
    goal(line(it.ask));
    if (it.story) ohmSay(it.story, 'surprised');
    // Static hops over and lifts the piece out
    SP.busy = true;
    const pa = partWorld(A, it.between[0]).clone(), pb = partWorld(A, it.between[1]).clone();
    const mid = pa.add(pb).multiplyScalar(0.5);
    stat.setMood('surprised');
    await kit.tween(SP, { x: mid.x + 1.2, z: 2.2 }, rm() ? 60 : 520, 'inOut');
    sfx.play('staticZap', { gain: 0.5 }); sfx.play('snap'); cap('static', 1000);
    G.cut = it.between.slice();
    addProp('static', `<path d="M-26 6 Q0 24 26 4" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M-26 6 Q0 24 26 4" fill="none" stroke="${K.orange}" stroke-width="7" stroke-linecap="round"/>`);
    const home = G.panelOn ? STATIC_L : STATIC_R;
    await kit.tween(SP, { x: home[0], z: home[2] }, rm() ? 60 : 520, 'inOut');
    SP.busy = false; stat.setMood('happy');
    G.busy = false;
    if (!ok(my)) return;
    const res = await cardLoop(my, { choices: it.choices, answer: it.answer, ask: line(it.ask), kind: 'cut' }, async () => { await cutDemo(my, it); ohmSay(L('cardOff'), 'puzzled'); await kit.after(1400); });
    if (!res) return;
    record(res.first);
    await cutDemo(my, it);
    if (!ok(my)) return;
    // Static hands the yarn back
    clearProps(); G.cut = null; sfx.play('snap'); stat.hop(0.8, 360);
    await afterLine(my, it.after);
    if (!ok(my)) return;
    nextItem(my);
  }
  async function cutDemo(my, it) {
    const A = it.animal, path = G.paths[A];
    const pts = ['cue', ...path];
    const gapAt = pts.indexOf(it.between[1]);
    setPose(A, 'twitch', 400); sfx.play('pop', { size: 1.3 }); cap('touch', 800);
    await runDot(A, pts, { cue: 'finger', gapAt, onStop: (i) => stopSound(i) });
    // the snail goes on eating: nothing pulls
    if (ok(my)) await kit.after(700);
  }

  // ── notice: the crew's own two strips; no right answer ──
  async function noticeItem(my, it) {
    goal(line(it.ask));
    panelMode(true); clockShow(false);
    showAnimal('frog'); G.labelsOn = false; showLabels();
    G.yarns = G.paths.frog ? [{ A: 'frog', pts: G.paths.frog.slice(), col: K.orange }] : [];
    if (G.forks.frog) G.yarns.push({ A: 'frog', pts: G.forks.frog.slice(), col: K.redHi });
    const strips = (it.strips || ['you', 'frog']).map((A, k) => {
      const own = G.times[A] && G.times[A].length >= 3 && !G.calm[A];
      const times = own ? G.times[A] : logFor({ as: A, cue: A === 'frog' ? 'choice' : 'light' }, C);
      return { label: `${k ? 'two pads' : 'one pad'}${own ? '' : ' · Ms. Watt'}`, times, mid: true, ring: k === 1 };
    });
    setStrips(strips);
    const res = await cardLoop(my, { choices: it.choices, answer: null, ask: line(it.ask), kind: 'notice' }, async () => {});
    if (!res) return;
    G.noticed = it.choices[res.k]; saveGarden();
    ohmSay(L('observed'), 'happy');
    await kit.after(1600);
    if (!ok(my)) return;
    await afterLine(my, it.after, 'happy');
    if (!ok(my)) return;
    nextItem(my);
  }

  // ── the finale: the sprinkler, three paths in a row, then all three animals together ──
  async function relayItem(my, it) {
    const legs = it.legs || [];
    G.busy = true; setRail();
    showAnimal(legs[0].animal); panelMode(false);
    sfx.play('splash'); cap('sprinkler', 1600);
    goal(LINES.sprinkler);
    if (it.story) ohmSay(it.story, 'surprised');
    await kit.after(1800);
    if (!ok(my)) return;
    G.busy = false;
    const laid = [];
    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i];
      G.legN = i + 1;
      resetItemUI();
      S.progress((L('leg', { n: i + 1 }) || `Path ${i + 1} of 3`).replace(/\.$/, ''));
      const p = new Promise((resolve) => { wireItem(my, it, { def: Object.assign({}, leg, { story: leg.say }), leg: leg.say }).then(resolve); });
      G.w.relay = true; G.w.noAfter = false;
      const r = await p;
      if (!ok(my)) return;
      record(r.first, { path: true });
      laid.push({ A: leg.animal, path: leg.path, resp: leg.response, cue: cueKindOf(leg) });
    }
    // all three, side by side, small; three paths in three colours; three responses together
    resetItemUI(); S.progress(null);
    G.tableau = true; G.labelsOn = false; showLabels();
    goal(LINES.allThree);
    const xs = [-4.0, -0.1, 3.8];
    for (const a of Object.values(ANIM)) a.spr.obj.visible = false;
    laid.forEach((l, k) => { const a = ANIM[l.A]; a.spr.obj.visible = true; a.k = 0.56; a.x = xs[k]; a.dx = 0; a.lift = 0; setPose(l.A, 'idle'); });
    G.yarns = laid.map((l, k) => ({ A: l.A, pts: ['cue', ...l.path], col: YARN_COLS[k], cue: l.cue }));
    for (const l of laid) if (CUE_SVG[l.cue]) addProp('cue', `<g transform="scale(.8)">${CUE_SVG[l.cue]}</g>`, { A: l.A, cue: l.cue });
    G.animal = null;
    sfx.play('win');
    for (let k = 0; k < laid.length; k++) {
      const l = laid[k];
      G.animal = l.A;
      await runDot(l.A, ['cue', ...l.path], { cue: l.cue, onStop: (i) => stopSound(i) });
      if (!ok(my)) return;
    }
    await Promise.all(laid.map((l) => respond(my, l.A, l.resp)));
    if (!ok(my)) return;
    sfx.play('splash', { gain: 0.6 });
    await afterLine(my, it.after);
    if (!ok(my)) return;
    G.tableau = false;
    nextItem(my);
  }

  // ── input ──
  function canAct() { return !S.cardOpen && !kit.cards.open && alive; }
  function onKey(key) {
    if (!canAct()) return;
    const ph = G.phase;
    // timing rounds first: nothing is queued while a cue is waiting
    if (ph === 'waiting' || ph === 'cue') return timingKey(key);
    if (G.busy) return;
    if (G.choice) return choiceKey(key);
    G.idle = 0;
    if (ph === 'toy') return toyKey(key);
    if (ph === 'wire') {
      if (key === 'left' || key === 'right') return moveYarn(key === 'right' ? 1 : -1);
      if (key === 'space') return tie();
      return S.notYet(key, { right: 'space', shout: false });
    }
    if (ph === 'send') { if (key === 'space') return sendPath(); return S.notYet(key, { right: 'space', shout: false }); }
    if (ph === 'calm') {
      if (key !== 'space') return S.notYet(key, { right: 'space', shout: false });
      const R = G.round; G.phase = 'busy'; setRail();
      return countTry(run, R.log[R.times.length]);
    }
  }
  function timingKey(key) {
    const R = G.round, my = run, now = performance.now();
    if (!R) return;
    if (R.cue === 'touch') {
      if (key === 'click') { if (G.phase === 'waiting') { G.phase = 'cue'; G.cueShown = true; R.cueAt = now; setPose(R.A, 'twitch', 600); cap('touch', 800); setRail(); R.lostT = kit.after(TM.tooLongFrom * 1000, () => { if (ok(my) && G.phase === 'cue' && G.round === R) lostTry(my); }); } return; }   // a click that stays down counts once
      if (key === 'space') { if (G.phase === 'waiting') return tooSoon(my); return stopClock(my, now - R.cueAt); }
      return;
    }
    if (R.cue === 'choice') {
      if (key !== 'left' && key !== 'right') return;
      if (G.phase === 'waiting') return tooSoon(my);
      if (key !== G.side) return wrongPad(my);
      return stopClock(my, now - R.cueAt);
    }
    if (key !== 'space') return;
    if (G.phase === 'waiting') return tooSoon(my);
    return stopClock(my, now - R.cueAt);
  }
  const offs = [];
  for (const k of ['left', 'right', 'space', 'click']) offs.push(keys.on(k, () => onKey(k)));
  offs.push(keys.on('f', () => onHint()));

  // ── hints (F): Static's ladder; none while a cue is waiting, none in time / notice ──
  function hintKind() {
    const it = it0();
    if (G.phase === 'waiting' || G.phase === 'cue' || G.phase === 'calm' || G.phase === 'toy') return null;
    if (G.choice && G.choice.kind === 'ready') return null;
    if (it.type === 'wire' || it.type === 'relay') return G.phase === 'wire' || G.phase === 'send' ? 'wire' : null;
    if (it.type === 'idea') return G.choice ? 'idea' : null;
    if (it.type === 'cut') return G.choice ? 'cut' : null;
    if (it.type === 'card') return G.choice ? (it.log ? 'compare' : 'card') : null;
    return null;
  }
  function autoHint() { if (G.rung < 1 && hintKind()) { G.rung = 1; G.rungAt = kit.time; G.usedHint = true; staticPoint(); } }
  async function staticPoint() {
    if (SP.busy) return;
    SP.busy = true; G.usedHint = true;
    stat.setMood('surprised');
    const A = G.animal, head = A && PARTS_AT[A] && PARTS_AT[A].brain ? partWorld(A, 'brain').clone() : V(0, 4, 0);
    const home = G.panelOn ? STATIC_L : STATIC_R;
    await kit.tween(SP, { x: head.x + (G.panelOn ? -2.6 : 2.6), z: 2.4 }, rm() ? 60 : 500, 'out');
    for (let k = 0; k < 3; k++) { stat.hop(0.6, 240); await kit.after(300); }
    await kit.tween(SP, { x: home[0], z: home[2] }, rm() ? 60 : 500, 'inOut');
    SP.busy = false; stat.setMood('happy');
  }
  function onHint() {
    if (!canAct()) return;
    const kind = hintKind();
    if (G.phase === 'toy') { staticSay(LINES.toy, 2000); return; }
    if (!kind || G.busy) return;
    if (G.noHints) { staticSay('This one is all yours!', 2000); return; }
    if (G.rung > 0 && kit.time - G.rungAt < 2.5) { stat.squash(0.3); return; }
    const lad = HINTS[kind] || [];
    G.usedHint = true; G.rung++; G.rungAt = kit.time;
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(lad[1] || '', 6000);
    else if (G.rung === 3) ohmSay(lad[2] || '', 'happy', 7000);
    else { staticSay(lad[3] || '', 5000); staticNarrows(); G.rung = 3; }
  }
  async function staticNarrows() {
    const my = run, it = G.item;
    G.noHintsNext = true;
    await kit.after(500);
    if (!ok(my) || G.item !== it) return;
    stat.hop(1.0);
    const P = G.choice;
    if (P && P.answer != null) {
      const x = Array.from({ length: P.n }, (_, k) => k).find((k) => k !== P.answer && !P.gone.has(k));
      if (x != null) { P.gone.add(x); tilesEl.querySelectorAll('.rg-tile')[x].classList.add('is-gone'); if (P.sel === x) choiceKey('right'); sfx.play('whooshDown', { dur: 0.3 }); }
      return;
    }
    const w = G.w;
    if (w && G.phase === 'wire' && !w.forkStage && !w.tied.length) {
      w.yarnAt = w.def.path[0]; tie();
    }
  }

  // ── remix: the test lab (spec §8) ──
  async function remixStart(my) {
    hud.title(`${qTitle} · ${LINES.remixTitle}`);
    hud.level(1, 1);
    goal(LINES.pickChange);
    G.phase = 'card'; setRail();
    await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: LINES.remixTitle, lines: [line(REMIX.ask || 'Change one thing. Five tries before, five after.')], keys: [{ key: 'space', label: 'START', primary: true }] });
    if (!ok(my)) return;
    const it = { type: 'remix', scored: false, as: 'you', cue: 'light' };
    G.item = it;
    resetItemUI(); panelMode(true); clockShow(true); showAnimal('you'); G.labelsOn = false; showLabels();
    const ch = await choose({ choices: (REMIX.changes || []).slice(0, 5), ask: LINES.pickChange, kind: 'change' });
    if (!ok(my)) return;
    const change = REMIX.changes[ch];
    await cardLoop(my, { choices: STAY_CHOICES, answer: 0, ask: LINES.stays, kind: 'stays' }, async () => { ohmSay(L('cardOff'), 'puzzled'); await kit.after(1200); });
    if (!ok(my)) return;
    const changedCue = /sound only/i.test(change) ? 'sound' : /shoulder/i.test(change) ? 'touch' : 'light';
    const plain = await remixStrip(my, 'light', LINES.plain, []);
    if (!plain) return;
    const changed = await remixStrip(my, changedCue, LINES.changed, [{ label: 'plain', times: plain, mid: true }]);
    if (!changed) return;
    const mixed = changedCue !== 'light';
    setStrips([{ label: 'plain', times: plain, mid: true }, { label: change, times: changed, mid: true, ring: true }]);
    if (mixed) hud.caption(LINES.mixed, 3000);
    const others = REMIX.changes.filter((c) => c !== change).slice(0, 2);
    const opts = [change, ...others];
    await cardLoop(my, { choices: opts, answer: 0, ask: LINES.whatChanged, kind: 'which' }, async () => { await kit.after(600); });
    if (!ok(my)) return;
    const nres = await cardLoop(my, { choices: mixed ? NOTICE_SPREAD : NOTICE_MID, answer: null, ask: mixed ? LINES.spread : LINES.notice2, kind: 'notice' }, async () => {});
    if (!ok(my) || !nres) return;
    const noticed = (mixed ? NOTICE_SPREAD : NOTICE_MID)[nres.k];
    try {
      const saved = (ctx.store && ctx.store.get(REMIX.saveKey || 'myTrials', [])) || [];
      saved.unshift({ change, plain, changed, noticed });
      ctx.store.set(REMIX.saveKey || 'myTrials', saved.slice(0, REMIX.maxSaved || 5));
    } catch (_) { /* optional */ }
    ohmSay(L('observed'), 'happy');
    await kit.after(1400);
    if (!G.completed) { G.completed = true; ctx.progress(1, 'a test was run'); ctx.complete({ stars: 3, score: 1, data: { remix: true, change } }); }
    G.phase = 'card'; setRail();
    const k = await S.card({ kind: 'remixNext', kicker: 'REMIX', title: 'Again?', lines: ['Change a different thing.'], keys: [{ key: 'space', label: 'NEW TEST', primary: true }] });
    if (!ok(my) || !k) return;
    remixStart(my);
  }
  /** One strip of five tries (or Ms. Watt's logged times for that cue). */
  function remixStrip(my, cue, ask, before) {
    return new Promise((resolve) => {
      const it = { type: 'time', as: cue === 'touch' ? 'snail' : 'you', cue, scored: false, prompt: ask, after: '' };
      const R0 = { done: resolve };
      G.remixR = R0;
      (async () => {
        setStrips(before);
        goal(LINES.ready);
        const pick = await choose({ choices: [LINES.timeIt, LINES.watt], none: true, kind: 'ready' });
        if (!ok(my)) return resolve(null);
        const R = G.round = { A: it.as, it, cue, times: [], path: G.paths[it.as] || null, calm: pick === 1, remix: true, trials: pick === 1 ? 3 : 5 };
        S.pressSound(false);
        if (R.calm) { R.log = logFor({ as: it.as, cue }, C); goal(LINES.calm); G.phase = 'calm'; setRail(); }
        else { goal(ask); nextTry(my); }
      })();
    });
  }

  // ── per frame ──
  S.onFrame((dt, t) => {
    // animals: position, wiggle (the dance), poses that time out, idle life (nose twitch, feelers sway, wings blur)
    for (const a of Object.values(ANIM)) {
      if (!a.spr.obj.visible) continue;
      a.spr.obj.position.x = a.x + a.dx;
      a.spr.base.x = a.spr.base.y = H_MAIN * a.k;
      a.spr.y0 = TABLE_Y + a.lift;
      a.spr.obj.material.rotation = a.wig > 0 && a.wig < 1 && !rm() ? Math.sin(a.wig * Math.PI * 10) * 0.12 : 0;
      if (a.hold > 0) { a.hold -= dt; if (a.hold <= 0) a.spr.setMood(a.pose = (a.frozen ? 'freeze' : 'idle')); }
      else if (!a.frozen && (a.pose === 'idle' || a.pose === 'idle2') && !rm()) {
        const want = Math.sin(t * (a.name === 'bee' ? 14 : 1.7) + a.x) > (a.name === 'bee' ? 0 : 0.82) ? 'idle2' : 'idle';
        if (want !== a.pose) { a.pose = want; a.spr.setMood(want); }
      }
    }
    // Ohm sways and leans to watch the dot; Static rides its pot
    ohm.obj.material.rotation = rm() ? 0 : Math.sin(t * 1.3) * 0.03 + (G.dot ? -0.05 : 0);
    stat.obj.position.x = SP.x; stat.obj.position.z = SP.z;
    const inPot = Math.abs(SP.x - STATIC_R[0]) < 0.4;
    potM.visible = inPot;
    stat.y0 = inPot ? 1.15 : 0.1;
    stat.obj.userData.floor = stat.y0;
    drawYarn(); drawMarks(); drawDot();
    // the clock hand sweeps while a try is running (never a countdown)
    if (G.phase === 'cue' && G.round && G.round.cueAt) clockHand(((performance.now() - G.round.cueAt) / 1000) % 1);
    // idle: Static points by itself after 20 s (rung 1); never while a cue is waiting
    if (hintKind() && !G.busy && !S.cardOpen && !G.noHints && !isRemix) { G.idle += dt; if (G.idle > 20 * ((kit.settings && kit.settings.timeScale) || 1)) { G.idle = 0; autoHint(); } }
    if (G.phase === 'toy') {
      G.toyT += dt;
      const sec = (it0().seconds) || 15;
      if ((G.toyT >= sec && G.toyPresses >= 3 || G.toyT >= 30) && S.settled(1500)) endToy();
    }
  });

  // ── test hooks ──
  const hooks = {
    state() {
      const it = G.item || {}, w = G.w, R = G.round;
      return { level: G.li + 1, item: G.ii, type: it.type || null, phase: G.phase, busy: G.busy, animal: G.animal,
        yarnAt: w ? w.yarnAt : null, tied: w ? (w.forkStage ? w.def.path.slice(0, 2).concat(w.branch) : w.tied.slice()) : [], leg: G.legN || 0, forkPart: w && w.forkStage ? (w.branch[0] || null) : null,
        trial: R ? R.times.length : 0, cueShown: G.cueShown, side: G.side, lastTime: G.lastTime, times: G.times, calm: G.calm,
        middle: R && R.times.length >= 3 ? middle(R.times) : null, light: G.light, cards: G.choice ? G.choice.choices.slice() : [],
        firstTry: G.log.filter((r) => r.first).length, hintsUsed: G.rung, stars: G.completed ? null : null, completed: G.completed, mode: ctx.mode,
        card: S.cardKind || (kit.cards.open ? 'kit' : null), stats: S.stats() };
    },
    get level() { return G.li + 1; },
    win() {
      run++; S.closeCard(); kit.cards.close(); if (G.choice) G.choice.done(0);
      G.log = []; const n = scoredSlots(); for (let k = 0; k < n; k++) G.log.push({ li: 5, first: true, path: false });
      G.star3 = { wait: true, brain: true };
      G.completed = false; G.busy = false; finish();
    },
    /** Plays with key presses only. bot({ timed: true }) plays the timing rounds for real. */
    async bot(o = {}) {
      const timed = !!o.timed;
      const press = async (k) => { await keys.press(k, 40); await kit.after(50); };
      let toyK = 0;
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 200, 40); continue; }
        if (G.choice && !G.busy) {
          const P = G.choice, want = botChoice(P, timed);
          await press(P.sel === want ? 'space' : 'right');
          continue;
        }
        const ph = G.phase;
        if (ph === 'toy') { if (G.toyPresses >= 6) { await kit.after(200); continue; } await press(['right', 'space', 'right', 'click', 'left', 'space'][toyK++ % 6]); await kit.after(350); continue; }
        if (ph === 'waiting' || ph === 'cue') {
          const R = G.round, key = `${G.li}.${G.ii}`;
          if (R.cue === 'touch') { if (ph === 'waiting') { await kit.after(400); await press('click'); } else { await kit.after(300); await press('space'); } continue; }
          if (ph === 'waiting') { if (!G.botEarly[key]) { G.botEarly[key] = true; await kit.after(100); await press(R.cue === 'choice' ? 'left' : 'space'); continue; } await kit.after(40); continue; }
          await kit.after(300);
          if (R.cue === 'choice') { if (!G.botEarly[key + 'p']) { G.botEarly[key + 'p'] = true; await press(G.side === 'left' ? 'right' : 'left'); continue; } await press(G.side); continue; }
          await press('space'); continue;
        }
        if (G.busy) { await kit.after(60); continue; }
        if (ph === 'wire') { const want = botWirePart(); await press(G.w.yarnAt === want ? 'space' : 'right'); continue; }
        if (ph === 'send' || ph === 'calm') { await press('space'); await kit.after(80); continue; }
        await kit.after(80);
      }
      return G.completed;
    },
  };
  function botChoice(P, timed) {
    if (P.kind === 'ready') return timed ? 0 : 1;
    const it = it0();
    if (P.answer == null) return 0;
    if (it.twist === 'ohmWire' && !G.botMiss['card' + G.li]) { const w = 0; if (P.sel === w) G.botMiss['card' + G.li] = true; if (!P.gone.has(w)) return w; }
    return P.answer;
  }
  // one deliberate miss per level so each feedback path runs (spec §11)
  function botWirePart() {
    const w = G.w, def = w.def;
    if (w.forkStage) {
      if (!G.botMiss[G.li] && G.li === 4) { if (w.yarnAt === def.path[2]) G.botMiss[G.li] = true; return def.path[2]; }
      return def.fork2.last;
    }
    const plan = { 0: ['ears', 'brain', 'handMuscles'], 1: ['skin', 'bodyMuscles', 'brain'], 2: ['brain', 'ears', 'legMuscles'], 3: ['stinger', 'brain', 'wingMuscles'] }[G.li];
    if (plan && !G.botMiss[G.li] && w.first && !w.relay && def.animal === ['you', 'snail', 'rabbit', 'bee'][G.li]) {
      const want = plan[w.tied.length];
      if (w.tied.length === 2 && w.yarnAt === want) G.botMiss[G.li] = true;
      return want;
    }
    return def.path[w.tied.length];
  }

  window.__game = hooks;
  start();

  return {
    destroy() {
      alive = false; run++;
      for (const off of offs) off();
      duck(false);
      if (kit.el) kit.el.classList.remove('rg-on');
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() {},
    resume() { if (G.lastSay && kit.settings.readAloud && G.phase !== 'done') sfx.say(G.lastSay); },
  };
}
