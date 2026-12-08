// MAKEY MAKEY WORLD — play/games/jump-plot.js  ·  "Long Jump Line Plot" (math-07, 4.MD.B.4 + 4.NF.B.3c/d)
// Spec: docs/curriculum/games/jump-plot.md. Content: web/data/quests/math-07.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js, in the clip
// palette of docs/design/08 §5 (daylight, ink outlines). Sound and juice: docs/design/09.
//
// The model (spec §1): the long jump pit at Angle Park, seen square on. A dark chalk rail along the front of the sand
// carries a white number line from 0 to 2 with a mark at every eighth; the record board hangs above the sand with the
// very same marks along its bottom edge. Both live on ONE plane that faces the camera exactly (it leans back by the
// camera's tilt), so every X on the board is straight above its mark on the line, at any screen size. HOP and BACK
// move a stick of chalk one eighth; X chalks a jump: Pip rides the kicker, lands on that mark, and the X floats up to
// the board. Height of a stack = how many; place along the line = how long. Then the Jump Judge asks, and the child
// answers ON the line: hop to a value, plant the chalk and hop a difference (a tape counts the hops), or hop two
// jumps end to end (the view pulls back and the line grows to 3). Eight hops snap into one whole.
//
// Play length: the standard run is 19 items (the two "extra" items play with ?all=1; the spicy fourths card comes
// after ctx.complete). Star thresholds ("10 of 14") scale to the scored items actually played.
//
// Pure, DOM-free functions are exported for Node tests: name, improper, flag, parse, plot, countWhere, rangeOf,
// sumOf, evalSide, judgeHopTo, judgePlant, judgeGap, judgeSum, judgeBuild, makeCount, tones, starsFor, selfTest
//   node -e "import('./web/play/games/jump-plot.js').then(m=>console.log(m.selfTest(require('./web/data/quests/math-07.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';
import { portrait } from '../../shared/cast.js';

export const meta = {
  id: 'jump-plot', title: 'Long Jump Line Plot', pathway: 'math',
  controls: ['left', 'right', 'space'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure core ───────────────────────────────────────────
const PARTS = 8;
const partsOf = (cfg) => (cfg && cfg.scale && cfg.scale.parts) || PARTS;
/** 5 → '5/8', 8 → '1', 12 → '1 4/8', 0 → '0'. */
export function name(e, parts = PARTS) {
  e = Math.round(Number(e) || 0);
  const w = Math.floor(e / parts), r = e - w * parts;
  if (!r) return String(w);
  return w ? `${w} ${r}/${parts}` : `${r}/${parts}`;
}
/** 12 → '12/8'. */
export const improper = (e, parts = PARTS) => `${Math.round(Number(e) || 0)}/${parts}`;
/** The flag's names: one name, or past 1 both ways (['12/8', '1 4/8']). */
export const flag = (e, parts = PARTS) => (e > parts && e % parts ? [improper(e, parts), name(e, parts)] : [name(e, parts)]);
/** '1 4/8' → 12, '5/8' → 5, '2' → 16, '1 1/4' → 10 (in eighths). NaN when it does not parse. */
export function parse(s, parts = PARTS) {
  const t = String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
  let m;
  if ((m = /^(\d+) (\d+)\/(\d+)$/.exec(t))) return Number(m[1]) * parts + (Number(m[2]) * parts) / Number(m[3]);
  if ((m = /^(\d+)\/(\d+)$/.exec(t))) return (Number(m[1]) * parts) / Number(m[2]);
  if (/^\d+$/.test(t)) return Number(t) * parts;
  return NaN;
}
/** A line plot of a data set (in eighths). */
export function plot(list) {
  const counts = new Map();
  for (const e of list || []) counts.set(e, (counts.get(e) || 0) + 1);
  const marks = Array.from(counts.keys()).sort((a, b) => a - b);
  const tallest = marks.reduce((m, k) => Math.max(m, counts.get(k)), 0);
  return { counts, total: (list || []).length, stacks: marks.length, tallest, most: marks.filter((k) => counts.get(k) === tallest),
    longest: marks.length ? marks[marks.length - 1] : null, shortest: marks.length ? marks[0] : null, marks };
}
export const countWhere = (list, test) => (list || []).filter(test).length;
export const rangeOf = (list) => (list && list.length ? Math.max(...list) - Math.min(...list) : 0);
export const sumOf = (parts) => (parts || []).reduce((a, b) => a + b, 0);
/** One side of an equation in eighths: '10/8 − 3/8' → 7. */
export function evalSide(s, parts = PARTS) {
  let total = 0, sign = 1, ok = true;
  for (const tok of String(s == null ? '' : s).replace(/[−–]/g, '-').trim().split(/\s*([+-])\s*/)) {
    if (tok === '+') sign = 1; else if (tok === '-') sign = -1;
    else if (tok) { const v = parse(tok, parts); if (!Number.isFinite(v)) ok = false; total += sign * v; }
  }
  return ok ? total : NaN;
}
/** 'right' | 'ladder' (pressed under the tallest stack for "longest") | 'mostOff' | 'longestOff' | 'hopOff'. */
export function judgeHopTo(item, chalk, board) {
  const p = plot(board);
  if (item.want === 'most') {
    if (p.tallest <= 1) return (p.counts.get(chalk) || 0) > 0 ? 'right' : 'mostOff';
    return (p.counts.get(chalk) || 0) === p.tallest ? 'right' : 'mostOff';
  }
  if (item.want === 'longest') {
    if (chalk === p.longest) return 'right';
    if (p.tallest > 1 && (p.counts.get(chalk) || 0) === p.tallest) return 'ladder';
    return 'longestOff';
  }
  return chalk === item.answerEighths ? 'right' : 'hopOff';
}
/** A gap plants on either of its two ends (the tape works both ways). */
export const judgePlant = (item, chalk) => chalk === item.fromEighths || chalk === item.toEighths;
/** 'right' | 'gapOff' | 'gapStack' (locked on another stack: how many, not how far) | 'unplanted'. */
export function judgeGap(item, planted, chalk, hops, board) {
  if (planted == null) return 'unplanted';
  if (!judgePlant(item, planted)) return 'gapOff';
  const other = planted === item.fromEighths ? item.toEighths : item.fromEighths;
  if (chalk === other && hops === item.answerEighths) return 'right';
  if (chalk !== planted && (plot(board || []).counts.get(chalk) || 0) > 0) return 'gapStack';
  return 'gapOff';
}
export const judgeSum = (item, chalk) => (chalk === item.answerEighths ? 'right' : 'sumOff');
export const judgeBuild = (tagsLeft, chalk) => ((tagsLeft || []).includes(chalk) ? 'right' : 'buildOff');
const WRONG_FROM = {
  stacks: (p) => p.stacks, tallest: (p) => p.tallest, total: (p) => p.total,
  stacksAtLeast: (p, it) => p.marks.filter((k) => k >= (it.eighths || 0)).length,
};
/** A count card from the crew's own board: three different choices, smallest first, and the answer's index. */
export function makeCount(item, own) {
  const p = plot(own);
  const answer = item.want === 'atLeast' ? countWhere(own, (e) => e >= (item.eighths || 0)) : p.total;
  const vals = [answer];
  for (const w of item.wrongFrom || ['stacks', 'tallest']) {
    let v = WRONG_FROM[w] ? WRONG_FROM[w](p, item) : answer + 1;
    for (let d = 1; vals.includes(v) || v < 0; d++) v = answer + (d % 2 ? 1 : -1) * Math.ceil(d / 2);
    vals.push(v);
  }
  const sorted = vals.slice().sort((a, b) => a - b);
  return { choices: sorted.map(String), answer: sorted.indexOf(answer), value: answer };
}
/** The hop's note: a pentatonic step per eighth inside each unit; wholes and halves get their own colour. */
export const tones = (e, parts = PARTS) => ({ step: ((e % parts) + parts) % parts, whole: e % parts === 0, half: e % parts === parts / 2, unit: Math.floor(e / parts) });
const nums = (s) => (String(s == null ? '' : s).match(/\d+/g) || []).map(Number);
/** Stars (config.stars): 1 the board is back; 2 "10 of 14" first tries (scaled to the scored items played); 3 also both
 *  stack-or-length items with no hint. s = { firstTry, scored, star3, star3Slots }. */
export function starsFor(s = {}, cfg = {}) {
  const n = nums(cfg.two), n2 = n[0] || 10, of = n[1] || 14;
  const need2 = Math.max(1, Math.ceil((n2 / of) * (s.scored || of)));
  if ((s.firstTry || 0) < need2) return 1;
  return (s.star3 || 0) >= (s.star3Slots == null ? 2 : s.star3Slots) ? 3 : 2;
}
export function fill(s, o) { return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m)); }
const cmpTest = (ask) => {
  const t = String(ask || '');
  let m = /(?:longer|more) than (\d+)/i.exec(t); if (m) { const v = Number(m[1]) * PARTS; return (e) => e > v; }
  m = /shorter than (\d+)/i.exec(t); if (m) { const v = Number(m[1]) * PARTS; return (e) => e < v; }
  m = /(\d+) unit or longer/i.exec(t); if (m) { const v = Number(m[1]) * PARTS; return (e) => e >= v; }
  return null;
};
const boardOf = (C, it) => {
  const b = (C.boards || {})[it.board]; if (!b) return null;
  const list = (b.eighths || []).slice();
  if (it.withTiny && b.tiny != null) list.push(b.tiny);
  return list;
};

/** Node self-test of the pure core and the quest content (spec §11). Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  const C = config || {};
  const parts = partsOf(C), top = ((C.scale && C.scale.to) || 2) * parts, sumTop = ((C.scale && C.scale.sumTo) || 3) * parts;
  eq([name(5), name(8), name(12), name(0), name(16), improper(12)], ['5/8', '1', '1 4/8', '0', '2', '12/8'], 'name / improper');
  eq([flag(12), flag(8), flag(5)], [['12/8', '1 4/8'], ['1'], ['5/8']], 'flag');
  eq([parse('1 4/8'), parse('5/8'), parse('2'), parse('1 1/4'), parse('1/4')], [12, 5, 16, 10, 2], 'parse');
  const pb = plot([3, 4, 4, 5, 5, 5, 7, 9, 9, 10]);
  eq([pb.total, pb.stacks, pb.tallest, pb.most, pb.longest, pb.shortest], [10, 6, 3, [5], 10, 3], 'plot');
  eq([rangeOf([3, 10, 5]), sumOf([6, 7]), countWhere([3, 9, 10], (e) => e > 8)], [7, 13, 2], 'rangeOf / sumOf / countWhere');
  eq([evalSide('10/8 − 3/8'), evalSide('1 4/8 + 1 1/8'), evalSide('6/8 + 7/8')], [7, 21, 13], 'evalSide');
  const bb = [5, 9, 7, 9, 12, 6, 9, 10];
  eq([judgeHopTo({ want: 'longest' }, 9, bb), judgeHopTo({ want: 'longest' }, 12, bb), judgeHopTo({ want: 'longest' }, 7, bb), judgeHopTo({ want: 'most' }, 9, bb), judgeHopTo({ want: 'most' }, 12, bb), judgeHopTo({ answerEighths: 10 }, 10, [])],
    ['ladder', 'right', 'longestOff', 'right', 'mostOff', 'right'], 'judgeHopTo');
  const allDiff = [1, 3, 5, 7, 9, 11];
  if (!allDiff.every((e) => judgeHopTo({ want: 'most' }, e, allDiff) === 'right')) f.push('hopTo most on an all-different board must accept every X');
  const gi = { fromEighths: 3, toEighths: 10, answerEighths: 7 };
  eq([judgeGap(gi, 3, 10, 7, pb.marks), judgeGap(gi, 10, 3, 7, pb.marks), judgeGap(gi, 3, 5, 2, [3, 5, 10]), judgeGap(gi, 3, 6, 3, [3, 10]), judgeGap(gi, null, 3, 0)],
    ['right', 'right', 'gapStack', 'gapOff', 'unplanted'], 'judgeGap');
  eq([judgeSum({ answerEighths: 13 }, 13), judgeSum({ answerEighths: 13 }, 6), judgeBuild([6, 9], 9), judgeBuild([6, 9], 7)], ['right', 'sumOff', 'right', 'buildOff'], 'judgeSum / judgeBuild');
  for (const board of [[6, 6, 6, 6, 6, 6], [1, 2, 3, 4, 5, 6, 7, 8], [5, 9, 7, 9, 12, 6], [9, 9, 9, 9, 9, 9, 9, 9]]) {
    for (const it of [{ want: 'total', wrongFrom: ['stacks', 'tallest'] }, { want: 'atLeast', eighths: 8, wrongFrom: ['stacksAtLeast', 'total'] }]) {
      const m = makeCount(it, board);
      if (new Set(m.choices).size !== 3 || m.choices[m.answer] !== String(m.value)) f.push(`makeCount ${it.want} on [${board}] gives ${JSON.stringify(m)}`);
    }
  }
  eq([tones(8).whole, tones(12).half, tones(13).step], [true, true, 5], 'tones');
  eq([starsFor({ firstTry: 9, scored: 14, star3: 2 }, C.stars || {}), starsFor({ firstTry: 10, scored: 14, star3: 1 }, C.stars || {}), starsFor({ firstTry: 10, scored: 14, star3: 2 }, C.stars || {})], [1, 2, 3], 'starsFor');
  // content
  const inRange = (list, what, max = top) => { for (const e of list || []) if (!(Number.isInteger(e) && e >= 0 && e <= max)) f.push(`${what}: ${e} is not on the line 0…${max}`); };
  const boards = C.boards || {};
  for (const [k, b] of Object.entries(boards)) { inRange(b.eighths, `boards.${k}`); if (b.tiny != null) inRange([b.tiny], `boards.${k}.tiny`); }
  if (boards.meet && boards.meet.list) eq(boards.meet.list.map((s) => parse(s, parts)), boards.meet.eighths, 'boards.meet.eighths = the parsed list');
  if (boards.pip) {
    const p = plot(boards.pip.eighths);
    if (p.most.includes(p.longest)) f.push('boards.pip: the tallest stack must not be the longest jump');
    let empty = 0; for (let e = p.shortest; e <= p.longest; e++) if (!p.counts.has(e)) empty++;
    if (!empty) f.push('boards.pip: needs an empty mark between its Xs');
  }
  const choices = (list, ans, id) => {
    if (!Array.isArray(list) || list.length < 2) { f.push(`${id}: needs choices`); return; }
    if (!(ans >= 0 && ans < list.length)) f.push(`${id}: answer index ${ans} out of range`);
    if (new Set(list.map(String)).size !== list.length) f.push(`${id}: repeats a choice`);
  };
  let std = 0;
  for (const lv of C.levels || []) {
    const answers = [];
    for (const it of lv.items || []) {
      if (!it.extra && !it.spicy) std++;
      const id = `level ${lv.id} ${it.type} "${String(it.story || it.ask || it.prompt || '').slice(0, 28)}"`;
      const board = it.board ? boardOf(C, it) : null;
      if (it.board && !board) f.push(`${id}: no board "${it.board}"`);
      if (Array.isArray(it.choices) && it.answer != null) { choices(it.choices, it.answer, id); answers.push(it.answer); }
      if (it.predict) { choices(it.predict.choices, it.predict.answer, `${id} predict`); answers.push(it.predict.answer); }
      if (it.type === 'gap') {
        if (it.answerEighths !== it.toEighths - it.fromEighths) f.push(`${id}: answer ${it.answerEighths} ≠ ${it.toEighths} − ${it.fromEighths}`);
        if (board) {
          if (!board.includes(it.fromEighths) || !board.includes(it.toEighths)) f.push(`${id}: an end is not on its board`);
          if (!it.story) { const p = plot(board); if (it.fromEighths !== p.shortest || it.toEighths !== p.longest) f.push(`${id}: should run from the shortest to the longest`); }
        }
        inRange([it.fromEighths, it.toEighths], id);
      }
      if (it.type === 'sum') {
        const want = (it.startEighths || 0) + sumOf(it.parts);
        if (it.answerEighths !== want) f.push(`${id}: answer ${it.answerEighths} ≠ ${want}`);
        if (want > sumTop) f.push(`${id}: ${want} is past the line's end ${sumTop}`);
        if (it.predict && parse(it.predict.choices[it.predict.answer], parts) !== want) f.push(`${id}: predict answer does not name ${want}`);
      }
      if ((it.type === 'gap' || it.type === 'sum') && it.equation) {
        const sides = String(it.equation).split('=').map((x) => evalSide(x, parts));
        if (sides.some((v) => !Number.isFinite(v)) || sides.some((v) => v !== sides[0]) || sides[sides.length - 1] !== it.answerEighths) f.push(`${id}: equation "${it.equation}" does not balance to ${it.answerEighths}`);
      }
      if (it.type === 'count' && board && Array.isArray(it.choices)) {
        const t = cmpTest(it.ask);
        if (!t) f.push(`${id}: cannot read the count's test`);
        else if (Number(it.choices[it.answer]) !== countWhere(board, t)) f.push(`${id}: answer ${it.choices[it.answer]} ≠ ${countWhere(board, t)}`);
      }
      if (it.type === 'hopTo' && it.spicy) { const m = /(\d+ \d+\/4)/.exec(it.story || ''); if (!m || parse(m[1], parts) !== it.answerEighths) f.push(`${id}: spicy answer is not the fourths call in eighths`); }
      if (it.type === 'hopTo' && it.answerEighths != null) inRange([it.answerEighths], id);
    }
    if (answers.length >= 3 && new Set(answers).size < 2) f.push(`level ${lv.id}: every card answer is choice ${answers[0] + 1}`);
  }
  if (C.levels && C.levels.length) {
    if (C.levels.length !== 6) f.push(`expected 6 levels, found ${C.levels.length}`);
    if (std < 18 || std > 22) f.push(`the standard run has ${std} items, want 18–22`);
  }
  // child-facing lines: never "wrong", never a jump ranked good or bad, never a simplest-form fraction (spicy aside)
  const scan = (x, path) => {
    if (typeof x === 'string') {
      if (/\bwrong\b/i.test(x)) f.push(`"wrong" in ${path}`);
      if (/\b(good|bad|better|worse|worst)\s+(jump|cap|jumper)/i.test(x)) f.push(`a ranking word in ${path}`);
      if (/(^|[^\d])\d+\/[24]\b/.test(x)) f.push(`a fraction not in eighths in ${path}`);
      return;
    }
    if (Array.isArray(x)) x.forEach((v, k) => { if (!v || !v.spicy) scan(v, `${path}[${k}]`); });
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) if (!v || !v.spicy) scan(v, `${path}.${k}`);
  };
  scan(C.levels, 'levels'); scan(C.feedbackLines, 'feedbackLines'); scan(C.hints, 'hints'); scan(LINES, 'built-in lines');
  return f;
}

// ─────────────────────────────────────────── the game ───────────────────────────────────────────
const INK = '#1f1a2e';
// the clip palette (docs/design/08 §5)
const K = {
  lime: '#8be12a', limeUi: '#8ec640', limeHi: '#b6f25c', limeDeep: '#2f6a00', green: '#00b85c', greenHi: '#35dc8a', greenDeep: '#00552a',
  banana: '#ffd21a', bananaHi: '#ffe566', bananaShade: '#e0a400', orange: '#ff6a13', orangeHi: '#ff9450', orangeShade: '#d94a00', orangeDeep: '#8f2f00',
  red: '#e8112d', redHi: '#ff5068', white: '#ffffff', whiteShade: '#e3e6ec', whiteDeep: '#b9bec8', gray: '#9ea3a8', grayShade: '#6f757c', grayDeep: '#3f444b',
  tint: '#ffe3c2', trace: '#ffc890', sand: '#ffe9a8', sandShade: '#f2cf78', slate: '#6f757c', fuzz: '#f3efe6',
};
const CLIPS = [K.red, K.orange, K.banana, K.lime, K.green, K.white];
// the pit (pit-local units; the pit group sits with x = 0 on the line's 0)
const U = 1.35;                    // one eighth along the line
const X0 = -11;                    // world x of the 0 mark
const TILT = 14;                   // camera tilt; the face plane leans back by the same angle
const ZF = 2.0;                    // the face plane's foot (z)
const LIP_TOP = 1.6, LINE_Y = 1.24, SAND_Y = 1.36;
const SLATE_B = 4.25, SLATE_T = 11.75, TICK_Y = 4.7, XB = 5.2, XP = 0.84;   // a stack of 8 still fits under the cards
const EXT_SCALE = 0.665;           // the pull-back for end-to-end sums: 0…3 fits where 0…2 was
const RAMP = { top: [-4.5, 2.7], lip: [-0.55, SAND_Y + 0.1] };
const PIP_Z = ZF - 1.0;
const TALLY_AT = [X0 + 16 * U + 2.2, 0, ZF - 0.3];
const BOT_JUMPS = [5, 9, 7, 9, 12, 6, 9, 10];
const BOT_REMIX = [6, 8, 11, 10, 7, 13];
const SAMPLE = [5, 9, 7, 9, 12, 6, 9, 10];

// Built-in lines (scanned by selfTest like the config).
const LINES = {
  zeroAsk: 'A jump of 0? Chalk it again if the cap did not move.',
  toyHi: 'A stick of chalk! Hop it, then chalk an X.',
  firstJump: 'Push the cap. Measure it. Hop to that mark and chalk it.',
  guessed: 'Your line plot! You guessed: {pick}.',
  nopeLean: 'Not yet! Try the glowing pad.', toyHint: 'Try all three pads!',
  keepAsk: 'Jump {n} of {total} is next. Keep jumping?',
  keepGo: 'Jump again', keepStop: 'That is all our jumps',
  enough: 'Six jumps is enough for the Judge. The board is yours.',
  plantFirst: 'Plant the chalk on one of the two Xs.',
  planted: 'Planted on {name}. Now hop to the other X.',
  sumGo: 'That is {name}. Now hop {m} more.',
  upOrAlong: 'Up the stack, or along the line?',
  pointFar: 'Pip looks down from the stack… and points way down the line.',
  pipNowhere: 'Pip jumps for 6/8… and there is no mark to land on!',
  eraseOff: 'Open circuit! No mark for {name}? Then where would Pip land?',
  tiny: 'Seven on the list. Eight on the board? Hmm. Counted.',
  wipe: 'Swish! Tally wipes the slate for real jumps.',
  longer: 'The line is longer now: 0 to 3.',
  youSaid: 'You said: {pick}.',
  remixTitle: 'Jump remix', recordBoard: 'RECORD BOARD',
  practice: 'A practice board from Pip, so you can play this level.',
  hopOff: 'Open circuit! Cut each fourth in two. Then count the eighths.',
  edgeEnd: 'That is the end of the line.',
  hopsWord: '{n} hops', hopWord: '1 hop',
};

// ── lean screen (?ui=lean, docs/design/11) ──
// The instruction line says the GOAL or the question in plain words, never the keys (owner, Dec 4: the key bar under
// the game already says what each key does). Tally and Static talk in balloons with a tail on the speaker, one at a
// time; whose board it is hangs on the board's top as a sign; the judge's list is a paper taped to the board.
// show less (Dec 7): the board and the line fill the stage; the fit height is what bound the 1280-wide view (the bottom
// third was empty floor), so it shrinks and the view centres on the board + line
const LEAN_CAM_DX = 2.3, LEAN_FIT_W = 35.5, LEAN_FIT_H = 13.4, LEAN_CAM_Y = 5.7;
// Balloon lines over 12 words get a short twin here (stage25d leanLine); the bot run must leave window.__leanLong empty.
// (Nearly empty: the lines themselves were rewritten to ≤ 12 words in the Dec 5 wording pass, so both screens read the same.)
const LEAN_SAY = {   // lean: the instruction line says the move (one place)
  'A stick of chalk! Hop it, then chalk an X.': 'A stick of chalk!',
};
// The X key's verb per moment, and the small pictures on the keys (what each one does to the chalk).
const KPIC = (body) => `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true">${body}</svg>`;
const KEY_PICS = {
  back: KPIC(`<path d="M28 21q-6-12-12 0q-6-12-12 0" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/><path d="M8 13l-4 8 8 1" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`),
  hop: KPIC(`<path d="M5 21q6-12 12 0q6-12 12 0" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/><path d="M26 13l4 8-8 1" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`),
  chalk: KPIC(`<path d="M9 9l16 16M25 9L9 25" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M9 9l16 16M25 9L9 25" stroke="#ff6a13" stroke-width="4.5" stroke-linecap="round"/>`),
  plant: KPIC(`<path d="M12 31V5" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/><path d="M13 6h16l-4 5 4 5H13z" fill="#ff6a13" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`),
  pick: KPIC(`<circle cx="17" cy="17" r="13" fill="#b6f25c" stroke="${INK}" stroke-width="3"/><path d="M10 17.5l5 5 9-10" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`),
  prev: KPIC(`<path d="M22 6L10 17l12 11" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`),
  next: KPIC(`<path d="M12 6l12 11-12 11" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`),
};

const FALLBACK = {
  scale: { unit: 'park unit', parts: 8, from: 0, to: 2, sumTo: 3 },
  jumps: { count: 3, enough: 3 },
  boards: {},
  stars: { two: '1 or more of the 2 questions right on the first try', three: 'and the longest jump with no hint' },
  levels: [
    { id: 1, name: 'Chalk it', newIdea: 'One X is one jump. Its place on the line tells how long.', items: [
      { type: 'toy', seconds: 8, scored: false, prompt: 'Hop the chalk along the line.', after: 'Each hop is one eighth, and each X is one jump. Now the board is clean for real jumps.' },
      { type: 'record', jumps: 3, scored: false, prompt: 'Push the cap. Measure it. Chalk its X.', after: 'Three jumps, three Xs.' }] },
    { id: 2, name: 'Read and hop', newIdea: 'The X farthest right is the longest jump. Hop to add.', items: [
      { type: 'hopTo', from: 'own', want: 'longest', scored: true, starThree: true, ask: 'Find your longest jump.', after: 'The longest jump is the X farthest to the right.' },
      { type: 'sum', scored: true, parts: [6, 7], answerEighths: 13, prompt: 'From 0, hop 6 eighths, then 7 more.', equation: '6/8 + 7/8 = 13/8 = 1 5/8', after: '13 eighths: 1 5/8.' }] },
  ],
  feedbackLines: {
    hop: '{name}.', x: 'X! One jump of {name}.', stack: 'X! That makes {n} jumps of {name}.', recorded: 'Jump {n} of {total} is on the board.',
    past: 'Past 2? That one does not count. Push gentler and jump again.', mostOff: 'Open circuit! Which mark has the most Xs above it?',
    longestOff: 'Open circuit! Tall stack, yes. But which X is farthest along?', countOff: 'Open circuit! Touch each X with your eyes and count again.',
    gapOff: 'Open circuit! Count the hops between the two Xs.', gapStack: 'Open circuit! That is how many Xs, not how far.',
    sumOff: 'Open circuit! Hop the first jump, then keep going.', sumSixteenths: 'Open circuit! They are still eighths. Only the count grows.',
    buildOff: 'Open circuit! Read that length on the list again.', buildLeft: '{n} jumps on the list still need an X.',
    mixed: '{n} eighths. That is {whole} whole and {rest} eighths: {name}.', predictRight: 'You predicted it! What made you think so?',
    predictSurprise: 'A surprise! Hop it and count the pieces.', observed: 'Thanks! That goes in the jump log.', edge: 'That is the end of the line.',
  },
  hints: {},
  captions: {
    hop: 'tok: the chalk hops one eighth', back: 'tok: the chalk hops back', edge: 'bump: the end of the line', chalk: 'skritch: an X is chalked', jump: 'whoosh: Pip flies',
    land: 'poof: Pip lands in the sand', stack: 'clack: the X lands on its stack', plant: 'thock: the chalk is planted', tape: 'zzzip: the tape stretches out',
    whole: 'clunk: 8 eighths snap into 1', ladder: 'tap tap tap: Pip climbs the stack', erase: 'squeak: Static rubs out a mark', tiny: 'pip: a tiny X pops up',
    board: 'ta-da: the record board is back', static: 'kssh: Static looks at the board',
  },
  remix: { ask: 'Change one thing about your jumps. Jump six more times. Your new Xs are yellow, on the same line.', saveKey: 'myBoards', maxSaved: 5 },
  done: 'The record board is full again.',
};

const GAME_CSS = `
.s25.jp-shell{background:${K.tint};background-image:linear-gradient(${K.trace}66 2px,transparent 2px),linear-gradient(90deg,${K.trace}66 2px,transparent 2px);background-size:34px 34px}
.jp-shell .s25-count{background:#fff;border:3px solid ${INK};box-shadow:0 3px 0 ${INK};color:${INK}}
.jp-shell .s25-count__l{color:${K.orangeDeep}}.jp-shell .s25-count__v{color:${INK}}
.jp-shell .s25-view{background:#9be7ff}
.mmk.jp-on .mmk-caption{bottom:20px;max-width:min(420px,34%);font-size:var(--type-s);padding:3px 12px 4px;background:#fff;color:${INK};border:3px solid ${INK};box-shadow:3px 3px 0 ${INK}}
.jp-fi{display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;font-size:.74em;line-height:.92;font-weight:800;margin:0 2px}
.jp-fi i{display:block;align-self:stretch;height:2px;margin:1px 0;background:currentColor;border-radius:1px}.jp-fi b{font-weight:800}
.jp-fr{display:inline-flex;align-items:center;gap:4px;font-family:var(--font-shout);line-height:.95;color:${INK}}
.jp-fr .jp-st{display:inline-flex;flex-direction:column;align-items:center;font-size:.72em}
.jp-fr .jp-st i{display:block;align-self:stretch;min-width:16px;height:3px;margin:2px 0 3px;border-radius:2px;background:${INK}}
.jp-fr .jp-dot{font-family:var(--font-read);font-weight:800;font-size:.7em;color:${K.orangeDeep}}
.jp-flag{position:relative;display:flex;align-items:center;gap:6px;padding:3px 9px 4px;border-radius:12px;background:#fff;border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};font-size:var(--type-m)}
.jp-flag::after{content:'';position:absolute;left:50%;bottom:-11px;width:14px;height:10px;margin-left:-7px;background:${INK};clip-path:polygon(0 0,100% 0,50% 100%)}
.jp-flag.is-pop{animation:jp-pop .22s ease-out}
.jp-flag__hops{padding:1px 8px 2px;border-radius:999px;background:${K.limeHi};border:2px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${INK}}
.jp-flag.is-ghost{opacity:.55}
@keyframes jp-pop{0%{transform:scale(1.14)}100%{transform:none}}
.jp-num{display:grid;place-items:center;min-width:30px;padding:0 6px 1px;border-radius:9px;background:#fff;border:2px solid ${INK};font-family:var(--font-shout);font-size:var(--type-s);line-height:1.1;color:${INK}}
.jp-num.is-ext{background:${K.bananaHi}}
.jp-one{padding:0 9px 1px;border-radius:9px;background:${K.orange};border:3px solid ${INK};font-family:var(--font-shout);font-size:var(--type-s);color:#fff;-webkit-text-stroke:0;text-shadow:0 2px 0 ${INK}}
.jp-one.is-new{animation:jp-stamp .45s ease-out}
.jp-eq{padding:5px 14px 6px;border-radius:14px;background:#fff;border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};font-family:var(--font-read);font-weight:800;font-size:var(--type-m);color:${INK};white-space:nowrap}
.jp-eq .jp-fi{font-size:.8em}
.jp-peg{padding:1px 7px 2px;border-radius:8px;background:${K.orange};border:2px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#fff}
@keyframes jp-stamp{0%{transform:scale(1.6) rotate(-10deg)}60%{transform:scale(.92) rotate(3deg)}100%{transform:none}}
.jp-q{position:absolute;left:12px;top:10px;display:flex;flex-direction:column;gap:3px;max-width:min(600px,47%);padding:8px 16px 10px;border-radius:20px;background:#fff;border:4px solid ${INK};
  box-shadow:5px 5px 0 ${INK};font-family:var(--font-read);color:${INK};z-index:2}
.jp-q.is-new{animation:jp-drop .4s cubic-bezier(.3,1.5,.6,1)}
@keyframes jp-drop{0%{transform:translateY(-70px)}100%{transform:none}}
.jp-q__row{display:flex;align-items:center;gap:10px}
.jp-q__k{align-self:flex-start;padding:1px 10px 2px;border-radius:8px;background:${K.orange};border:2px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${INK}}
.jp-q__s{font-weight:500;font-size:var(--type-s);line-height:1.25;color:#3d3654}
.jp-q__a{font-weight:700;font-size:var(--type-m);line-height:1.25}
.jp-q__big{font-family:var(--font-shout);font-size:var(--type-m);line-height:1;color:${K.orangeShade}}
.jp-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:3px}
.jp-tag{position:relative;padding:2px 9px 3px;border-radius:9px;background:${K.grayDeep};border:3px solid ${INK};font-family:var(--font-read);font-weight:800;font-size:var(--type-s);color:#fff}
.jp-tag.is-used{background:${K.limeHi};color:${INK}}
.jp-tag.is-used::after{content:'✓';position:absolute;right:-8px;top:-10px;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#fff;border:2px solid ${INK};font-size:12px;color:${INK}}
.jp-tag.is-new{animation:jp-stamp .45s ease-out}
.jp-say{position:absolute;right:12px;top:10px;max-width:min(380px,31%);z-index:2}
.jp-say .s25-bubble{font-size:var(--type-m);padding:16px 15px 10px;max-width:none}
.jp-tally .s25-bubble__who{background:${K.red};color:#fff}
.jp-static{max-width:250px;font-size:var(--type-s);padding:16px 12px 9px}.jp-static .s25-bubble__who{background:${K.gray};color:${INK}}
.jp-choice{position:absolute;left:12px;right:12px;top:14px;margin:0 auto;width:max-content;max-width:min(860px,calc(100% - 24px));display:flex;flex-direction:column;align-items:center;gap:6px;padding:16px 18px 8px;
  border-radius:24px;background:#fff;border:5px solid ${INK};box-shadow:7px 7px 0 ${INK};animation:s25-pop .3s ease-out;z-index:3}
.jp-choice__kick{position:absolute;top:-17px;left:22px;padding:2px 12px 3px;border-radius:9px;background:${K.orange};color:${INK};border:3px solid ${INK};transform:rotate(-3deg);font-family:var(--font-label);letter-spacing:var(--track-label);font-size:var(--type-xs)}
.jp-choice__story{font-family:var(--font-read);font-weight:500;font-size:var(--type-s);color:#3d3654;text-align:center;max-width:780px}
.jp-choice__ask{font-family:var(--font-read);font-weight:700;font-size:var(--type-m);color:${INK};text-align:center;max-width:780px}
.jp-choice__tiles{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
.jp-choice.is-col .jp-choice__tiles{flex-direction:column;align-items:stretch;width:100%;gap:7px}
.jp-tile{position:relative;display:flex;align-items:center;justify-content:center;gap:10px;min-width:110px;padding:6px 16px;border-radius:18px;background:var(--c,#fff);border:4px solid ${INK};box-shadow:0 5px 0 ${INK};
  font-family:var(--font-read);font-weight:700;font-size:var(--type-m);color:${INK};text-align:center;transition:transform .12s}
.jp-choice.is-col .jp-tile{justify-content:flex-start;text-align:left;font-size:var(--type-s);padding:3px 12px;box-shadow:0 4px 0 ${INK}}
.jp-tile.is-on{transform:translateY(-4px) scale(1.03);box-shadow:0 9px 0 ${INK},0 0 0 4px #fff,0 0 0 8px ${INK}}
.jp-tile.is-gone{opacity:.35}
.jp-tile.is-gone::after{content:'';position:absolute;left:4%;right:4%;top:46%;height:6px;border-radius:3px;background:${K.red};transform:rotate(-4deg)}
.jp-tile__n{flex:none;display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:#fff;border:3px solid ${INK};font-family:var(--font-shout);font-size:13px}
.jp-choice__keys{display:flex;gap:8px;align-items:center;font-family:var(--font-label);font-size:var(--type-xs);color:#5f5f6b}
.jp-choice__keys .s25-key{transform:scale(.85)}
.jp-inset{position:absolute;left:12px;top:10px;width:min(420px,36%);padding:12px 16px 14px;border-radius:20px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};
  font-family:var(--font-read);font-weight:600;font-size:var(--type-s);line-height:1.3;color:${INK};animation:s25-pop .3s ease-out;z-index:3}
.jp-inset__k{display:inline-block;padding:1px 10px 2px;margin-bottom:4px;border-radius:8px;background:${K.red};color:#fff;border:2px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label)}
.jp-inset p{margin:3px 0}.jp-inset p.is-new{animation:s25-pop .35s ease-out;background:${K.bananaHi};border-radius:8px}
.jp-count{display:grid;place-items:center;min-width:30px;height:30px;padding:0 6px;border-radius:50%;background:${K.limeHi};border:3px solid ${INK};font-family:var(--font-shout);font-size:var(--type-xs);color:${INK}}
.jp-count.is-new{animation:jp-stamp .3s ease-out}
.jp-title{padding:2px 12px 3px;border-radius:10px;background:#fff;border:3px solid ${INK};font-family:var(--font-shout);font-size:var(--type-m);color:${K.orangeShade};box-shadow:3px 3px 0 ${INK};animation:jp-stamp .5s ease-out}
/* ── lean screen (?ui=lean, docs/design/11): one instruction line, keys under the game, information on the objects ── */
/* talk balloons with a tail pointing down at whoever speaks (Tally on the right, Static under the ramp) */
.jp-bal{position:relative;overflow:visible;max-width:280px;font-size:var(--type-m);line-height:1.25;padding:14px 15px 11px}
.jp-bal::before,.jp-bal::after{content:'';position:absolute;pointer-events:none}
.jp-bal::before{bottom:-31px;width:24px;height:30px;background:${INK}}
.jp-bal::after{bottom:-22px;width:15px;height:24px;background:#fff}
.jp-bal--br::before{right:34px;clip-path:polygon(0 0,100% 0,100% 100%)}.jp-bal--br::after{right:38px;clip-path:polygon(0 0,100% 0,100% 100%)}
.jp-bal--bl::before{left:22px;clip-path:polygon(0 0,100% 0,0 100%)}.jp-bal--bl::after{left:26px;clip-path:polygon(0 0,100% 0,0 100%)}
.jp-bal.jp-static--lean{max-width:620px;font-size:var(--type-s);padding:10px 14px 9px 14px}
.jp-bal .s25-bubble__who{display:none}
.jp-bal--tl::before{top:-27px;bottom:auto;left:26px;width:24px;height:26px;clip-path:polygon(0 0,100% 100%,0 100%)}.jp-bal--tl::after{top:-18px;bottom:auto;left:30px;width:15px;height:20px;clip-path:polygon(0 0,100% 100%,0 100%)}
/* the judge's list taped to the board (no heading: Tally names it) */
.jp-list{position:relative;display:flex;flex-direction:column;gap:4px;max-width:330px;padding:6px 10px 8px;border-radius:6px;background:#fffdf4;border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};transform:rotate(-1.5deg)}
.jp-list::before{content:'';position:absolute;left:50%;top:-10px;width:54px;height:16px;margin-left:-27px;background:rgba(255,210,26,.8);transform:rotate(3deg)}
.jp-list .jp-tags{margin:0;gap:5px}.jp-list .jp-tag{font-size:var(--type-s);padding:1px 7px 2px}
/* the choice: only its tiles, in one fixed place at the top of the view (the question is the instruction line) */
.s25--full .jp-choice.is-lean{top:10px;padding:10px 14px;gap:0;box-shadow:6px 6px 0 ${INK};max-width:calc(100% - 300px);margin:0 auto;left:0;right:0}
.s25--full .jp-choice.is-lean.is-col{max-width:min(640px,calc(100% - 300px))}
/* the hint's worked example (rung 3): one fixed slot, top left of the view */
.s25--full .jp-inset{top:10px;left:10px;width:min(380px,34%)}
/* the sound caption: one fixed slot, the top-left corner of the view (sky over the ramp) */
.mmk.jp-on[data-ui=lean] .mmk-caption{left:44px;right:auto;top:150px;bottom:auto;transform:none;max-width:250px;font-size:var(--type-s);text-align:left}
/* keys carry a small picture of what they do; a quiet wait state while the scene acts (never dashed) */
.jp-kpic{flex:none;display:inline-grid;place-items:center;line-height:0}.jp-kpic[hidden]{display:none}
.jp-kpic svg{display:block;width:32px;height:32px}
.s25--full .s25-rail.jp-wait .s25-tool.is-off{filter:none;border-style:solid;opacity:.62}
@media (max-width:1150px){.jp-kpic svg{width:26px;height:26px}.jp-bal{font-size:var(--type-s);max-width:230px}.jp-list .jp-tag{font-size:var(--type-xs)}}
@media (max-width:1150px){
  .jp-q{max-width:min(520px,50%)}.jp-q__a{font-size:var(--type-s)}.jp-q__s{font-size:var(--type-xs)}.jp-say .s25-bubble{font-size:var(--type-s)}.jp-say{max-width:min(330px,33%)}
  .jp-choice__ask{font-size:var(--type-s)}.jp-tile{font-size:var(--type-s)}.jp-flag{font-size:var(--type-s);padding:2px 7px 3px}.jp-tag{font-size:var(--type-xs)}
}
`;

// ── sound (docs/design/09-MUSIC-AND-SOUND.md) ──
// The kit plays the card stingers and the focus bed (game0…game4 by level). Rail press notes are OFF here (spec §9):
// the hop's own pitched tok IS the press sound. Signature recipes in the doc's style (§3.1): a bright transient + a
// tuned body in the music's key, varied every play, rate-limited (never queued), skipped when sound is off.
// voice(name, minGapSeconds, fn(E), delaySeconds = 0); E: T(tone) N(noise) hz(midi) sc(degree) pen(degree) rv(pct).
function makeVoice(sfx) {
  const last = {};
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  return (nm, gap, fn, delay = 0) => {
    try {
      const e = sfx.engine;
      if (!e || sfx.muted || e.muted) return false;
      const c = e.ready(), B = c && e.buses;
      if (!B || !B.cat) return false;
      const t = c.currentTime + 0.002 + Math.max(0, delay);
      if (last[nm] != null && Math.abs(t - last[nm]) < gap) return false;
      last[nm] = t;
      const dest = B.cat.feedback, v = e.rv(0.06);
      fn({ v, rv: e.rv, rand: e.rand, hz, sc: e.sc, pen: e.pen,
        T: (p) => e.tone(dest, t + (p.at || 0), { ...p, g: (p.g || 0) * v }),
        N: (p) => e.noise(dest, t + (p.at || 0), { ...p, g: (p.g || 0) * v }) });
      return true;
    } catch (_) { return false; }
  };
}
const ease = (k) => 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function mount(root, ctx) {
  const { kit } = ctx;
  const { keys, sfx, hud } = kit;
  const C = Object.assign({}, FALLBACK, ctx.config || {});
  if (!(Array.isArray(C.levels) && C.levels.length && C.levels[0].items)) C.levels = FALLBACK.levels;
  const fromFallback = C.levels === FALLBACK.levels;
  if (fromFallback) { C.jumps = FALLBACK.jumps; C.stars = FALLBACK.stars; }
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, C.captions || {});
  const hintsCfg = C.hints || {};
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const P = partsOf(C);
  const TOP = ((C.scale && C.scale.to) || 2) * P, SUMTOP = ((C.scale && C.scale.sumTo) || 3) * P;
  const JC = Object.assign({ count: 8, enough: 6 }, C.jumps || {});
  const boards = C.boards || {};
  const levels = C.levels;
  const isRemix = ctx.mode === 'remix';
  const params = new URLSearchParams(window.location.search);
  const playAll = !!params.get('all');
  const rm = () => !!kit.reducedMotion;
  const ts = () => (kit.settings && kit.settings.timeScale) || 1;
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const fracify = (s) => esc(s).replace(/(\d+)\/(\d+)/g, (m, a, b) => `<span class="jp-fi"><b>${a}</b><i></i><b>${b}</b></span>`);
  const nm = (e) => name(e, P);
  const L = (key, o) => fill(lines[key] || LINES[key] || '', o || {});
  const store = ctx.store || null;
  const sget = (k, fb) => { try { return store ? store.get(k, fb) : fb; } catch (_) { return fb; } };
  const sset = (k, v) => { try { if (store) store.set(k, v); } catch (_) { /* optional */ } };
  // a spoken name: "one and three eighths"
  const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
  const spoken = (e) => { const w = Math.floor(e / P), r = e % P; const fr = r ? `${WORDS[r] || r} ${r === 1 ? 'eighth' : 'eighths'}` : ''; return w && r ? `${WORDS[w]} and ${fr}` : r ? fr : WORDS[w] || String(w); };

  // ── state ──
  const G = {
    phase: 'boot', li: 0, ii: 0, item: null, list: [], busy: false, queue: [], log: [], completed: false,
    chalk: 0, planted: null, hops: 0, own: [], xs: [], boardKey: '', ext: false, extK: 0,
    toyT: 0, toyPresses: 0, toyDone: false, rung: 0, rungAt: -99, idle: 0, misses: 0, noHints: false, noHintsNext: false, usedHint: false,
    choice: null, inset: null, predictPick: null, zeroAsk: false, pastSaid: false, recLeft: 0, stopJumps: false,
    tags: [], tagRefused: false, litMarks: [], zip: 0, erased: [], extra: null, extraK: 0, arcs: [], barX: [], barsOn: 0, eqX: 0,
    dropT: 0, dropSet: null, hl: null, botMiss: {}, sSay: 0, moodT: 0, firstWrong: false, spicyDone: false, afterSpicy: false,
    partSaid: 0, remixN: 0, remixChange: null, holdT: { left: 0, right: 0 }, stackTrap: 0, lastCap: {},
  };
  let run = 0, alive = true;
  const ok = (my) => my === run && alive;
  const it0 = () => G.item || {};
  const maxE = () => (G.ext ? SUMTOP : TOP);
  /** x on the face for a mark (eighths, may be fractional). While Static's zipper is shut, marks past an erased one slide left. */
  function posOf(e) {
    if (!G.zip || !G.erased.length) return e;
    let shift = 0;
    for (const r of G.erased) { if (e > r + 0.001) shift += 1; else if (Math.abs(e - r) < 0.001) shift += 0.5; }
    return e - G.zip * shift;
  }
  const xOf = (e) => posOf(e) * U;

  // ── stage ──
  const RAIL = [
    { key: 'left', label: '◀ BACK', color: K.white }, { key: 'right', label: 'HOP ▶', color: K.banana }, { key: 'space', label: 'X', color: K.limeUi },
  ];
  const TR = (TILT * Math.PI) / 180;
  const faceAt = (y, dx = 0) => [X0 + 7.6 * U + dx, y * Math.cos(TR), ZF - y * Math.sin(TR)];
  const LEAN = kit.ui === 'lean';                    // the lean screen (?ui=lean, docs/design/11)
  const S = createStage25d(root, kit, {
    frame: K.orange, frameDark: K.orangeDeep, frameInk: INK,     // math = orange clip (brand.css --path-math)
    label: 'The long jump pit at Angle Park, seen from the side: an orange kicker ramp, a tray of sand with a white chalk number line from 0 to 2 in eighths, and the gray record board above it with the same marks',
    rail: RAIL, pressSound: false,
    scanKeys: () => (G.choice ? ['left', 'right', 'space'] : ['left', 'right', 'space']),
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    hud: [{ id: 'jumps', label: 'JUMPS', value: `0/${JC.count}` }, { id: 'first', label: 'FIRST TRY', value: 0 }],
    district: 'math',
    // lean: the view pulls back a little and the pit moves left, so Tally and her balloon get the open air on the right
    camera: LEAN ? { fov: 22, tilt: TILT, target: faceAt(LEAN_CAM_Y, LEAN_CAM_DX), fit: [LEAN_FIT_W, LEAN_FIT_H], sway: 0 }
      : { fov: 22, tilt: TILT, target: faceAt(6.55), fit: [31, 16.3], sway: 0 },
    sky: ['#39c8ff', '#9be7ff', '#d8f6ff'], ground: K.tint,
    say: (t) => say(t, 'puzzled'),
    lean: true,                     // no face on the instruction line: Tally already stands in the scene (owner, Dec 4: one face, one place)
  });
  const T = S.THREE;
  // Juice limits (docs/design/09 §4): shake ≤ 4 px, at most once per 500 ms, never on a wrong answer (here: the level
  // clear only, spec §9); hit-stop 40–80 ms on successes only, off with "Less motion" and "Slower".
  let lastShake = -9;
  const shake = (px) => { if (S.time - lastShake < 0.5) return; lastShake = S.time; S.bump(Math.min(4, px)); };
  const hitStop = (ms) => { if (!S.reducedMotion && !(kit.settings && kit.settings.slower)) S.hitPause(Math.max(40, Math.min(80, ms))); };
  const voice = makeVoice(sfx);
  S.shell.classList.add('jp-shell');
  if (kit.el) kit.el.classList.add('jp-on');
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  for (const L2 of S.scene.children) {   // white lights that add to ~1 (doc 08 §5): colors show their hex
    if (L2.isHemisphereLight) { L2.intensity = 1.85; L2.groundColor.set('#ffe3e8'); }
    else if (L2.isDirectionalLight) { L2.intensity = 1.5; L2.position.set(-8, 18, 14); }
  }
  // the rail pads drawn as what they do: a chalk arrow back, a chalk arrow on, a chalk X
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  const GLYPH = {
    left: `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true"><path d="M27 17H9M15 10l-7 7 7 7" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    right: `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true"><path d="M5 22q6-12 12 0q6-12 12 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M26 14l4 8-8 1" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    space: `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true"><path d="M9 9l16 16M25 9L9 25" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M9 9l16 16M25 9L9 25" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/></svg>`,
  };
  // lean: the keycap stays the key (← → SPACE); the picture of what it does sits beside it (railSet)
  if (!LEAN) for (const k of ['left', 'right', 'space']) { const b = railBtn(k); const g = b && b.querySelector('.s25-tool__glyph'); if (g) { g.innerHTML = GLYPH[k]; g.classList.remove('is-word'); } }
  const railEl = S.shell.querySelector('.s25-rail');

  // ── Angle Park in the daytime: hills, clip-color trees, far skate ramps, graph-paper ground ──
  // lean (show less): hills and sky only; no far skate ramps, no trees, no judge's table
  S.backdrop({ hills: [K.lime, K.green, K.limeHi, K.greenHi], clouds: 4, trees: false,
    ramps: LEAN ? [] : [{ x: -21, z: -14, ry: 0.35, color: K.orange, h: 3.4, w: 7 }, { x: 22, z: -15, ry: Math.PI - 0.35, color: K.banana, h: 3.8, w: 7 }, { x: 4, z: -19, ry: 0, color: K.red, h: 2.6, w: 8 }] });
  S.mat2d(80, 30, (g, w, hh) => {
    g.fillStyle = K.tint; g.fillRect(0, 0, w, hh);
    g.strokeStyle = K.trace; g.lineWidth = 3;
    for (let x = 0; x < w; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, hh); g.stroke(); }
    for (let y = 0; y < hh; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }, { at: [0, 0.01, -3], px: 14 });
  if (!LEAN) {
    const spots = [[-19, -9], [-25, -7], [-29, -12], [20, -9], [27, -7], [30, -12], [-9, -12], [11, -12]];
    const trunk = S.instanced(S.geo.cyl(0.3, 0.38, 1.8, 6), S.mat('#b9793f'), spots.length);
    const crown = S.instanced(S.geo.sphere(1.6, 9), S.mat('#ffffff'), spots.length, { colors: true });
    spots.forEach(([x, z], i) => { const s = 0.9 + ((i * 37) % 7) / 12; trunk.set(i, x, 0.9 * s, z, s); crown.set(i, x, 2.9 * s, z, s * 1.05, s * 1.15, s * 1.05, 0, i % 3 ? K.green : K.lime); });
    trunk.count(spots.length); crown.count(spots.length); trunk.commit(); crown.commit();
  }

  // ── the pit group (scales for the pull-back) and the face plane inside it (line + board, square to the camera) ──
  const pit = S.group({ at: [X0, 0, 0] });
  const face = S.group({ at: [0, 0, ZF], parent: pit });
  face.rotation.x = -TR;
  const LEN = (n) => n * P * U;
  // sand tray (three unit segments, the third only when the line grows to 3) + the kicker ramp + the book
  const seg = (k, make) => { const g = S.group({ parent: pit }); make(g, k); return g; };
  const SEGS = [0, 1, 2].map((k) => seg(k, (g) => {
    S.box(LEN(1) + 0.02, SAND_Y, 3.6, { color: K.sand, parent: g, at: [LEN(k) + LEN(1) / 2, SAND_Y / 2, ZF - 2.6] });
  }));
  S.box(1.6, SAND_Y + 0.1, 3.8, { color: K.orange, parent: pit, at: [-0.8, (SAND_Y + 0.1) / 2, ZF - 2.6], r: 0.12 });
  const trayEnd = S.box(1.6, SAND_Y + 0.1, 3.8, { color: K.orange, parent: pit, at: [LEN(2) + 0.8, (SAND_Y + 0.1) / 2, ZF - 2.6], r: 0.12 });
  // the kicker: an orange chute leaning on a book
  const ramp = S.group({ parent: pit, at: [-2.6, 0, PIP_Z] });
  {
    const dx = RAMP.top[0] - RAMP.lip[0], dy = RAMP.top[1] - RAMP.lip[1], len = Math.hypot(dx, dy), ang = Math.atan2(dy, -dx);
    const chute = S.box(len, 0.22, 1.3, { color: K.orange, parent: ramp, at: [(RAMP.top[0] + RAMP.lip[0]) / 2 + 2.6, (RAMP.top[1] + RAMP.lip[1]) / 2 - 0.12, 0], r: 0.08 });
    chute.rotation.z = ang;
    for (const sz of [-0.6, 0.6]) { const w = S.box(len, 0.36, 0.14, { color: K.orangeShade, parent: ramp, at: [(RAMP.top[0] + RAMP.lip[0]) / 2 + 2.6, (RAMP.top[1] + RAMP.lip[1]) / 2 + 0.04, sz] }); w.rotation.z = ang; }
    S.box(2.2, 1.0, 1.8, { color: K.red, parent: ramp, at: [RAMP.top[0] + 2.6 + 0.5, 0.5, 0], r: 0.1 });
    S.box(2.0, 0.16, 1.66, { color: K.white, parent: ramp, at: [RAMP.top[0] + 2.6 + 0.6, 0.5, 0.02] });
    S.box(2.3, 1.0, 1.9, { color: K.banana, parent: ramp, at: [RAMP.top[0] + 2.6 + 0.4, 1.5, 0], r: 0.1 });
    S.box(2.1, 0.16, 1.76, { color: K.white, parent: ramp, at: [RAMP.top[0] + 2.6 + 0.5, 1.5, 0.02] });
  }
  // the chalk rail (the lip): dark gray, three segments + caps
  const LIP_D = 0.42;
  const lipSegs = [0, 1, 2].map((k) => {
    const g = S.group({ parent: face });
    S.box(LEN(1) + 0.02, LIP_TOP, LIP_D, { color: K.grayDeep, parent: g, at: [LEN(k) + LEN(1) / 2, LIP_TOP / 2, -LIP_D / 2] });
    S.box(LEN(1) + 0.02, 0.1, 0.06, { color: K.white, parent: g, at: [LEN(k) + LEN(1) / 2, LINE_Y, 0.02] });
    return g;
  });
  S.box(1.7, LIP_TOP + 0.1, LIP_D + 0.1, { color: K.orange, parent: face, at: [-0.85, (LIP_TOP + 0.1) / 2, -LIP_D / 2], r: 0.1 });
  const lipEnd = S.box(1.7, LIP_TOP + 0.1, LIP_D + 0.1, { color: K.orange, parent: face, at: [LEN(2) + 0.85, (LIP_TOP + 0.1) / 2, -LIP_D / 2], r: 0.1 });
  // the record board: a gray slate in an orange frame, on two posts, with the same marks along its bottom edge
  const slateTex = (g, w, hh) => {
    g.fillStyle = K.slate; g.fillRect(0, 0, w, hh);
    for (let i = 0; i < 40; i++) { const x = (i * 197) % w, y = (i * 131) % hh, r = 30 + (i * 17) % 60; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.07)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const x = (i * 263) % w, y = 20 + (i * 97) % (hh - 40); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 60, y - 14, x + 140, y + 6); g.stroke(); }
  };
  const SH = SLATE_T - SLATE_B;
  const slateSegs = [0, 1, 2].map((k) => {
    const g = S.group({ parent: face });
    S.mat2d(LEN(1) + (k === 1 ? 0 : 0.01), SH, slateTex, { upright: true, parent: g, at: [LEN(k) + LEN(1) / 2, SLATE_B + SH / 2, -0.55], px: 22 });
    S.box(LEN(1) + 0.02, 0.07, 0.05, { color: K.white, parent: g, at: [LEN(k) + LEN(1) / 2, TICK_Y, -0.5] });
    return g;
  });
  const slateEnds = [S.box(1.25, SH, 0.1, { color: K.slate, parent: face, at: [-0.62, SLATE_B + SH / 2, -0.58] })];
  const slateEndPlane = S.box(1.25, SH, 0.1, { color: K.slate, parent: face, at: [LEN(2) + 0.62, SLATE_B + SH / 2, -0.58] });
  slateEnds.push(slateEndPlane);
  // the slate is drawn unlit (doc 08 §5: a color shows its hex), so the gray reads as a chalkboard, not a mirror
  face.traverse((o) => { if (o.isMesh && o.material && o.material.map && o.position.z < -0.5) { const old = o.material; o.material = new T.MeshBasicMaterial({ map: old.map }); old.dispose(); } });
  for (const b of slateEnds) { const old = b.material; b.material = new T.MeshBasicMaterial({ color: K.slate }); void old; }
  const frameTop = S.box(1, 0.5, 0.5, { color: K.orange, parent: face, at: [0, SLATE_T + 0.2, -0.5], r: 0.12 });
  const frameBot = S.box(1, 0.42, 0.75, { color: K.orange, parent: face, at: [0, SLATE_B - 0.16, -0.4], r: 0.12 });
  const frameL = S.box(0.5, SH + 0.9, 0.5, { color: K.orange, parent: face, at: [-1.45, SLATE_B + SH / 2, -0.5], r: 0.12 });
  const frameR = S.box(0.5, SH + 0.9, 0.5, { color: K.orange, parent: face, at: [LEN(2) + 1.45, SLATE_B + SH / 2, -0.5], r: 0.12 });
  const postL = S.cyl(0.18, 0.18, SLATE_B - LIP_TOP + 0.2, { color: K.white, parent: face, at: [-1.45, (SLATE_B + LIP_TOP) / 2, -0.7], seg: 8 });
  const postR = S.cyl(0.18, 0.18, SLATE_B - LIP_TOP + 0.2, { color: K.white, parent: face, at: [LEN(2) + 1.45, (SLATE_B + LIP_TOP) / 2, -0.7], seg: 8 });
  // the judge's table and Tally
  // (behind Tally and to her right, so it never covers the line's end)
  // lean: Tally steps right, clear of the board, so her balloon has the open air beside it; the table stands behind her
  const TA = LEAN ? [TALLY_AT[0] + 4.3, TALLY_AT[1], TALLY_AT[2]] : TALLY_AT;
  const TB = LEAN ? [TA[0] - 1.9, ZF - 2.2] : [TALLY_AT[0] + 1.3, ZF - 1.9];
  const table = [S.box(2.2, 2.0, 1.3, { color: K.orange, at: [TB[0], 1.0, TB[1]], r: 0.12 }),
    S.box(2.4, 0.18, 1.5, { color: K.white, at: [TB[0], 2.06, TB[1]], r: 0.06 }),
    S.box(0.8, 0.08, 1.0, { color: K.whiteShade, at: [TB[0] - 0.4, 2.18, TB[1]] }),
    S.cyl(0.06, 0.06, 1.6, { color: K.grayShade, at: [TB[0] + 0.6, 2.9, TB[1] + 0.3], seg: 6 })];
  const judgeFlag = S.box(0.9, 0.6, 0.06, { color: K.lime, at: [TB[0] + 1.07, 3.4, TB[1] + 0.3] });
  if (LEAN) for (const m of [...table, judgeFlag]) m.visible = false;
  const tally = S.sprite({ cast: 'tally', mood: 'happy', height: 4.3, at: TA });
  S.blob(tally.obj, { r: 0.9 });
  const stat = S.sprite({ cast: 'static', mood: 'happy', height: 1.35, at: [-3.2, 0, ZF + 0.6], parent: pit });
  const SP = { x: -3.2, y: 0, z: ZF + 0.6, home: [-3.2, 0, ZF + 0.6], busy: false };
  // Pip: helmet, a skateboard under one arm (custom draw; moods: happy surprised puzzled point wave)
  function drawPip(g, W, H, mood) {
    const cx = W / 2, s = W / 256;
    g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 6 * s;
    const blob = (x, y, w, h, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.fill(); g.stroke(); };
    const rr = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.stroke(); };
    rr(cx - 40 * s, H - 112 * s, 34 * s, 88 * s, 14 * s, K.greenDeep); rr(cx + 6 * s, H - 112 * s, 34 * s, 88 * s, 14 * s, K.greenDeep);
    blob(cx - 28 * s, H - 20 * s, 28 * s, 13 * s, '#fff'); blob(cx + 28 * s, H - 20 * s, 28 * s, 13 * s, '#fff');
    // the skateboard under the left arm
    g.save(); g.translate(cx - 86 * s, H - 168 * s); g.rotate(-1.25);
    rr(-62 * s, -11 * s, 124 * s, 22 * s, 11 * s, K.banana);
    blob(-38 * s, 16 * s, 9 * s, 9 * s, K.red); blob(38 * s, 16 * s, 9 * s, 9 * s, K.red); g.restore();
    rr(cx - 56 * s, H - 214 * s, 112 * s, 110 * s, 38 * s, K.lime);
    blob(cx - 62 * s, H - 160 * s, 17 * s, 38 * s, K.lime);
    if (mood === 'point') { g.save(); g.translate(cx + 60 * s, H - 186 * s); g.rotate(-0.25); rr(0, -15 * s, 74 * s, 30 * s, 14 * s, K.lime); blob(84 * s, 0, 15 * s, 13 * s, '#c98a5e'); g.restore(); }
    else if (mood === 'wave') { g.save(); g.translate(cx + 56 * s, H - 196 * s); g.rotate(-1.9); rr(0, -15 * s, 70 * s, 30 * s, 14 * s, K.lime); blob(80 * s, 0, 15 * s, 15 * s, '#c98a5e'); g.restore(); }
    else if (mood === 'puzzled') { g.save(); g.translate(cx + 50 * s, H - 196 * s); g.rotate(-2.3); rr(0, -14 * s, 84 * s, 28 * s, 13 * s, K.lime); g.restore(); }
    else blob(cx + 62 * s, H - 160 * s, 17 * s, 38 * s, K.lime);
    blob(cx, H - 258 * s, 56 * s, 54 * s, '#c98a5e');
    // the red helmet with a white stripe
    g.fillStyle = K.red; g.beginPath(); g.ellipse(cx, H - 282 * s, 64 * s, 46 * s, 0, Math.PI, 2 * Math.PI); g.lineTo(cx + 64 * s, H - 276 * s); g.lineTo(cx - 64 * s, H - 276 * s); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(cx - 8 * s, H - 326 * s, 16 * s, 46 * s, 6 * s); g.fill();
    if (mood === 'puzzled') blob(cx + 46 * s, H - 300 * s, 15 * s, 13 * s, '#c98a5e');
    const ey = H - 252 * s, wide = mood === 'surprised' ? 1.35 : 1;
    for (const ex of [-20, 20]) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(cx + ex * s, ey, 11 * s * wide, 13 * s * wide, 0, 0, 7); g.fill(); g.lineWidth = 4 * s; g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(cx + ex * s + (mood === 'point' ? 5 : 2) * s, ey + 2 * s, 6 * s, 0, 7); g.fill(); }
    g.lineWidth = 5 * s; g.beginPath();
    if (mood === 'surprised') { g.fillStyle = INK; g.ellipse(cx, ey + 30 * s, 9 * s, 12 * s, 0, 0, 7); g.fill(); }
    else if (mood === 'puzzled') { g.moveTo(cx - 16 * s, ey + 32 * s); g.lineTo(cx + 16 * s, ey + 26 * s); g.stroke(); }
    else { g.arc(cx, ey + 18 * s, 18 * s, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
    g.fillStyle = 'rgba(232,17,45,.3)'; g.beginPath(); g.ellipse(cx - 36 * s, ey + 18 * s, 9 * s, 6 * s, 0, 0, 7); g.ellipse(cx + 36 * s, ey + 18 * s, 9 * s, 6 * s, 0, 0, 7); g.fill();
  }
  const pip = S.sprite({ w: 256, h2: 336, height: 2.35, at: [RAMP.top[0], RAMP.top[1], PIP_Z], parent: pit, draw: drawPip });
  const PIP = { x: RAMP.top[0], y: RAMP.top[1], z: PIP_Z, path: null, k: 0, home: true };

  // ── instanced marks on the face plane ──
  const tickGeo = S.geo.box(0.11, 1, 0.07);
  const lineTicks = S.instanced(tickGeo, S.mat('#ffffff'), 30, { parent: face, colors: true });
  const boardTicks = S.instanced(S.geo.box(0.09, 1, 0.05), S.mat('#ffffff'), 30, { parent: face, colors: true });
  const extraTicks = S.instanced(S.geo.box(0.07, 1, 0.08), S.mat('#ffffff'), 40, { parent: face, colors: true });   // sixteenths (gag) / fourths (spicy)
  const xBar = S.instanced(S.geo.box(0.7, 0.19, 0.16, 0.07), S.mat('#ffffff'), 120, { parent: face, colors: true });
  const xInk = S.instanced(S.geo.box(0.86, 0.34, 0.08, 0.1), S.mat('#ffffff'), 120, { parent: face, colors: true });
  const rings = S.instanced(new T.TorusGeometry(0.27, 0.085, 6, 18), S.mat('#ffffff'), 20, { parent: face, colors: true });
  const ringInk = S.instanced(new T.TorusGeometry(0.27, 0.16, 6, 18), S.mat(INK), 20, { parent: face });
  const arcGeo = new T.TorusGeometry(U / 2 - 0.03, 0.065, 4, 14, Math.PI);
  const arcs = S.instanced(arcGeo, S.mat('#ffffff'), 40, { parent: face, colors: true });
  const bars = S.instanced(S.geo.box(1, 0.24, 0.12, 0.05), S.mat('#ffffff'), 4, { parent: face, colors: true });
  const dashes = S.instanced(S.geo.box(0.08, 0.22, 0.05), S.mat('#ffffff'), 220, { parent: face, colors: true });
  const lit = S.instanced(new T.TorusGeometry(0.42, 0.09, 6, 20), S.mat(K.lime), 6, { parent: face });
  const tape = S.box(1, 0.2, 0.08, { color: K.orange, parent: face, at: [0, LINE_Y, 0.06] }); tape.visible = false;
  // the chalk: a fat banana stick standing on the rail, and the planted peg
  const chalkG = S.group({ parent: face });
  S.cyl(0.21, 0.23, 0.78, { color: K.banana, parent: chalkG, at: [0, 0.39, 0], seg: 12 });
  S.cyl(0.215, 0.215, 0.14, { color: INK, parent: chalkG, at: [0, 0.5, 0], seg: 12 });
  S.cyl(0.13, 0.2, 0.14, { color: K.bananaHi, parent: chalkG, at: [0, 0.85, 0], seg: 12 });
  const pegG = S.group({ parent: face }); pegG.visible = false;
  S.cyl(0.07, 0.07, 0.9, { color: INK, parent: pegG, at: [0, 0.45, 0], seg: 6 });
  S.box(0.55, 0.36, 0.06, { color: K.orange, parent: pegG, at: [0.3, 0.72, 0] });

  // ── DOM ──
  const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; };
  const qEl = mk('jp-q'); qEl.style.display = 'none';
  const sayWrap = mk('jp-say', '<div class="s25-bubble jp-tally"><span class="s25-bubble__who">TALLY</span><span class="jp-say__t"></span></div>');
  const bubble = sayWrap.firstChild, sayT = sayWrap.querySelector('.jp-say__t');
  sayWrap.style.display = 'none';
  S.view.append(qEl, sayWrap);
  const _v = new T.Vector3();
  /** A point on the face plane (x along the line, y up the board) in world coordinates. */
  const W = (x, y, z = 0.3) => { _v.set(x, y, z); return face.localToWorld(_v); };
  const CH = { x: 0, lean: 0, wob: 0, sq: 0, push: 0 };
  const flagPin = S.pin(mk('jp-flag'), () => W(xOf(CH.x), LIP_TOP + 1.0, -0.2), { anchor: 'bottom', offset: [0, -10] });
  const flagEl = flagPin.inner;
  const numPins = [0, 1, 2, 3].map((w) => { const p = S.pin(mk('jp-num' + (w === 3 ? ' is-ext' : ''), String(w)), () => W(xOf(w * P), 0.3, 0.1), { anchor: 'center' }); if (w === 3) p.show(false); return p; });
  const eqPin = S.pin(mk('jp-eq'), () => W(G.eqX || 0, it0().type === 'sum' ? SLATE_B + 1.6 : LIP_TOP + 1.15, -0.2), { anchor: 'bottom' });   // a sum's board is empty: the equation goes up on it eqPin.show(false);
  const onePins = [0, 1, 2].map((k) => { const p = S.pin(mk('jp-one', '1'), () => W(G.barX[k] || 0, LINE_Y + (G.partCols ? 0.98 : 0.5), 0.2), { anchor: 'center' }); p.show(false); return p; });
  const pegPin = S.pin(mk('jp-peg', 'START'), () => W(xOf(G.planted == null ? 0 : G.planted) + 0.55, LIP_TOP + 0.95, -0.2), { anchor: 'left' }); pegPin.show(false);
  const countPins = [];
  const titlePin = S.pin(mk('jp-title', LINES.recordBoard), () => W(LEN(1), SLATE_T - 0.7, 0), { anchor: 'center' }); titlePin.show(false);
  const sbub = mk('s25-bubble jp-static', '<span class="s25-bubble__who">STATIC</span><span></span>');
  const sSayT = sbub.lastChild;
  const sBubblePin = S.pin(sbub, () => { _v.set(SP.x + 0.6, SP.y + 1.3, SP.z); return pit.localToWorld(_v); }, { anchor: 'bottom-left', offset: [6, 0] }); sBubblePin.show(false);

  // Lean (docs/design/11 "fewer popups"): every text has a home. Tally and Static talk in balloons with a tail on the
  // speaker (one at a time, S.voice); the question card goes (the question is the instruction line, the story is
  // Tally's balloon); whose board it is hangs on the board as a sign; the judge's list is a paper taped to the board.
  let tBalPin = null, signPin = null, listPin = null;
  const _tb = new T.Vector3(), _sb = new T.Vector3();
  if (LEAN) {
    sayWrap.remove();
    bubble.classList.add('jp-bal', 'jp-bal--br');
    tBalPin = S.pin(bubble, () => _tb.set(TA[0] + 1.0, 4.6, TA[2]), { anchor: 'bottom-right', offset: [16, -36] });
    tBalPin.show(false);
    // Static's balloon lies on the ground in front of the pit, under the number line, its tail up at him (above him
    // it would cover the line's start and the board's first stacks)
    sbub.classList.add('jp-bal', 'jp-bal--tl', 'jp-static--lean');
    sBubblePin.retarget(() => { _sb.set(SP.x, 0, SP.home[2] + 0.4); return pit.localToWorld(_sb); });
    sBubblePin.o.anchor = 'top'; sBubblePin.o.offset = [0, 26];
    // (show less: no YOUR JUMPS / THE BIG MEET sign on the board; the line says "your", Tally says whose list it is)
    listPin = S.pin(mk('jp-list'), () => W(LEN(0.36), SLATE_T - 0.62, 0.1), { anchor: 'top' }); listPin.show(false);
  }
  const leanT = (t) => leanLine(t, LEAN_SAY);
  /** Two lines in one balloon on the default screen; lean keeps the first (≤ 12 words, one voice). */
  const two = (a, b) => (S.lean ? a : `${a} ${b}`);
  /** How long a balloon stays up (game ms): long enough to read twice. */
  const balMs = (t) => Math.min(6500, 2600 + String(t || '').length * 55);
  /** Lean: the one instruction line: the goal or the question, never the keys. keysToo pulse once in the key bar. */
  function ask(text, o = {}) {
    if (!S.lean) return;
    G.askLean = text || '';
    S.instruct(G.askLean, { read: () => sfx.say(G.askLean), keys: o.keys || [], speak: o.speak !== false });
  }
  /** Lean: a balloon never leaves the view; it slides along (its tail still points down at the speaker). */
  function keepIn(pin, base) {
    if (!pin || !pin.shown) return;
    const vr = S.view.getBoundingClientRect(), br = pin.inner.getBoundingClientRect();
    if (!br.width) return;
    const cur = pin.o.offset[0], left = br.left - cur, right = br.right - cur;
    let want = base;
    if (right + want > vr.right - 10) want = vr.right - 10 - right;
    if (left + want < vr.left + 10) want = vr.left + 10 - left;
    if (Math.abs(want - cur) > 0.5) pin.o.offset = [want, pin.o.offset[1]];
  }
  /** Lean: the sign on the board's top rail says whose jumps these are. */
  function boardSign() {
    if (!signPin) return;
    const k = G.boardKey || '';
    const txt = G.choice || G.phase === 'done' || isRemix ? '' : /^own:./.test(k) && G.own.length ? 'YOUR JUMPS' : k === 'pip' ? "PIP'S OLD BOARD" : /^meet/.test(k) ? 'THE BIG MEET' : '';
    if (signPin.inner.textContent !== txt) signPin.inner.textContent = txt;
    if (signPin.shown !== !!txt) signPin.show(!!txt);
  }
  function say(text, mood) {
    if (LEAN) {
      const t = leanT(text);
      if (!t) S.voice.hide('tally');
      else S.voice.say('tally', { on: () => { sayT.innerHTML = fracify(t); tBalPin.show(true); bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new'); },
        off: () => tBalPin.show(false) }, balMs(t));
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
  function setMood(m, hold = 2.2) { tally.setMood(m); G.moodT = hold; }
  function staticSay(text, ms = 3000) {
    if (LEAN) {
      const t = leanT(text);
      if (!t) S.voice.hide('static');
      else S.voice.say('static', { on: () => { sSayT.innerHTML = fracify(t); sBubblePin.show(true); }, off: () => sBubblePin.show(false) }, ms);
      return;
    }
    sSayT.innerHTML = fracify(text || ''); sBubblePin.show(!!text);
    if (text) { const my = ++G.sSay; kit.after(ms, () => { if (G.sSay === my) sBubblePin.show(false); }); }
  }
  /** Tally tells the story (her own words when the story quotes her); the question card keeps only the question. */
  function tellStory(story, mood = 'happy') {
    if (!story) return;
    const m = /^Tally[^:']*:\s*'(.+)'\s*$/.exec(story);
    say(m ? m[1] : story, mood);
  }
  function setQ(o) {
    if (LEAN) {
      // lean: the question is the instruction line; a jump count is its one readout; the list is a paper on the board
      qEl.style.display = 'none'; G.q = o || null;
      if (!o) { ask(''); S.progress(null); listPin.show(false); return; }
      if (o.ask != null) ask(o.ask, { keys: o.keys });
      S.progress(o.big ? o.big.charAt(0) + o.big.slice(1).toLowerCase() : null);
      if (o.tags) {
        listPin.inner.innerHTML = `<div class="jp-tags">${o.tags.map((t, k) => `<span class="jp-tag${t.used ? ' is-used' : ''}${o.newTag === k ? ' is-new' : ''}">${fracify(t.s)}</span>`).join('')}</div>`;
        listPin.show(true);
      } else listPin.show(false);
      boardSign();
      return;
    }
    if (!o) { qEl.style.display = 'none'; G.q = null; return; }
    G.q = o;
    const tags = o.tags ? `<div class="jp-tags">${o.tags.map((t, k) => `<span class="jp-tag${t.used ? ' is-used' : ''}${o.newTag === k ? ' is-new' : ''}">${fracify(t.s)}</span>`).join('')}</div>` : '';
    qEl.innerHTML = `<div class="jp-q__row">${o.kicker ? `<div class="jp-q__k">${esc(o.kicker)}</div>` : ''}${o.big ? `<div class="jp-q__big">${esc(o.big)}</div>` : ''}</div>${o.story ? `<div class="jp-q__s">${fracify(o.story)}</div>` : ''}${o.ask ? `<div class="jp-q__a">${fracify(o.ask)}</div>` : ''}${tags}`;
    qEl.style.display = G.inset || G.choice ? 'none' : '';
    if (o.anim !== false) { qEl.classList.remove('is-new'); void qEl.offsetWidth; if (!rm()) qEl.classList.add('is-new'); }
  }
  // the flag: '5/8', '1', or '12/8 · 1 4/8', and a HOPS badge while a tape or a sum is running
  const frHtml = (s) => { const m = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(s); if (!m) return `<span>${esc(s)}</span>`; return `${m[1] ? `<span>${m[1]}</span>` : ''}<span class="jp-st"><b>${m[2]}</b><i></i><b>${m[3]}</b></span>`; };
  let flagKey = '';
  function renderFlag(pop) {
    const names = flag(G.chalk, P);
    const anchored = G.planted != null && (it0().type === 'gap' || it0().type === 'sum');
    const hops = anchored ? `<span class="jp-flag__hops">${G.hops === 1 ? LINES.hopWord : fill(LINES.hopsWord, { n: G.hops })}</span>` : '';
    const key = names.join('|') + hops;
    if (key !== flagKey) {
      flagKey = key;
      flagEl.innerHTML = `<span class="jp-fr">${names.map(frHtml).join('<span class="jp-dot">·</span>')}</span>${hops}`;
    }
    if (pop && !rm()) { flagEl.classList.remove('is-pop'); void flagEl.offsetWidth; flagEl.classList.add('is-pop'); }
  }
  const cap = (id, ms = 1100) => { if (!caps[id]) return; const now = kit.time; if (G.lastCap[id] && now - G.lastCap[id] < 1500) return; G.lastCap[id] = now; hud.caption(caps[id], ms); };

  // ── sounds (each with a caption and a visible twin) ──
  // HOP / BACK: a wood tok on a tuned bar, one pentatonic step per eighth inside each unit (do re mi sol la do′ re′ mi′).
  // A whole number adds a low do and a box thunk; a half a soft sol. Hopping the line plays a run that comes home at 1.
  function sHop(e, back) {
    const tn = tones(e, P);
    voice('hop', 0.028, (E) => {
      const f = E.hz(E.pen(tn.step, 1)) * E.rv(0.004);
      E.N({ d: 0.006, g: 0.16, filt: { type: 'bp', f: 2400 * E.rv(0.1), q: 1.6 } });                          // the stick's click
      E.T({ type: 'triangle', f: f * 1.5, f1: f, pt: 0.012, a: 0.001, d: back ? 0.08 : 0.11, g: 0.2 });        // the bar
      E.T({ f: f * 3.9, a: 0.001, d: 0.035, g: 0.035 });
      if (tn.whole) { E.T({ f: E.hz(E.pen(0, -1)), a: 0.002, d: 0.32, g: 0.2 }); E.N({ color: 'brown', d: 0.07, g: 0.16, filt: { type: 'lp', f: 500 } }); }
      else if (tn.half) E.T({ at: 0.01, f: E.hz(E.pen(3, 0)), a: 0.004, d: 0.22, g: 0.07 });
    });
    cap(back ? 'back' : 'hop', 800);
  }
  function sEdge() { sfx.play('bump'); cap('edge'); }
  // X chalked: two chalk strokes (pink noise swept 1.8 → 3.2 kHz, 45 ms, 60 ms apart), then a soft place
  function sSkritch() {
    voice('skritch', 0.15, (E) => {
      for (let k = 0; k < 2; k++) E.N({ at: k * 0.06, color: 'pink', a: 0.004, d: 0.045, g: 0.22, filt: { type: 'bp', f: 1800 * E.rv(0.08), f1: 3200 * E.rv(0.08), ft: 0.045, q: 2.2 } });
    });
    sfx.play('place', { gain: 0.55 });
    cap('chalk');
  }
  function sWhoosh() { sfx.play('whooshUp', { dur: 0.3 }); cap('jump', 900); }
  // the sand poof: brown noise under 900 Hz and a soft thud
  function sPoof() {
    voice('poof', 0.08, (E) => {
      E.N({ color: 'brown', a: 0.003, d: 0.09, g: 0.3, filt: { type: 'lp', f: 900 * E.rv(0.1) } });
      E.N({ color: 'pink', a: 0.01, d: 0.12, g: 0.07, filt: { type: 'bp', f: 1300, q: 0.8 } });
      E.T({ type: 'triangle', f: 190 * E.rv(0.08), f1: 110, pt: 0.05, a: 0.002, d: 0.08, g: 0.2 });
    });
    cap('land', 900);
  }
  // the X lands on its stack: snap, then a plink at pentatonic degree = stack height (how MANY sounds different from how FAR)
  function sStack(h) {
    sfx.play('snap', { gain: 0.65 });
    voice('stack', 0.05, (E) => { const f = E.hz(E.pen(Math.min(9, h + 1), 1)); E.T({ at: 0.03, f, a: 0.001, d: 0.38, g: 0.13 }); E.T({ at: 0.03, f: f * 2.76, a: 0.001, d: 0.09, g: 0.03 }); });
    cap('stack', 900);
  }
  function sPlant() {
    sfx.play('place');
    voice('thock', 0.1, (E) => { E.T({ type: 'triangle', f: 150 * E.rv(0.05), f1: 95, pt: 0.04, a: 0.001, d: 0.12, g: 0.24 }); E.N({ d: 0.006, g: 0.12, filt: { type: 'bp', f: 1400, q: 1.4 } }); });
    cap('plant');
  }
  // the tape: a 30 ms zipper grain per hop, rising with the count
  function sTape(n) {
    voice('tape', 0.03, (E) => { E.N({ d: 0.03, g: 0.1, filt: { type: 'bp', f: 1500 + Math.min(16, n) * 160, q: 3 } }); E.N({ at: 0.012, d: 0.012, g: 0.06, filt: { type: 'hp', f: 4200 } }); });
    cap('tape', 900);
  }
  // eight eighths snap into one whole: snap + do mi sol together (a chord: one whole)
  function sWhole() {
    sfx.play('snap');
    voice('whole', 0.2, (E) => { [0, 2, 4].forEach((d, i) => { const f = E.hz(E.sc(d, 1)); E.T({ at: 0.03 + i * 0.012, f, a: 0.002, d: 0.7, g: 0.09 }); E.T({ at: 0.03, f: f * 2, a: 0.001, d: 0.12, g: 0.02 }); }); });
    cap('whole');
  }
  // Pip climbs the stack: six quick counts rising, a pause, one long horn far away
  function sLadder(n) { for (let k = 0; k < n; k++) kit.after(k * 120, () => sfx.play('count', { i: k + 1, gain: 0.7 })); cap('ladder', 1500); }
  function sErase() {
    voice('squeak', 0.3, (E) => { E.T({ type: 'triangle', f: 1350, f1: 1750, pt: 0.09, a: 0.005, d: 0.12, g: 0.1 }); E.T({ at: 0.13, type: 'triangle', f: 1700, f1: 1250, pt: 0.1, a: 0.005, d: 0.12, g: 0.09 }); });
    voice('zip', 0.3, (E) => { for (let k = 0; k < 7; k++) E.N({ at: 0.32 + k * 0.035, d: 0.02, g: 0.07, filt: { type: 'bp', f: 3000 - k * 260, q: 3 } }); });
    cap('erase', 1400);
  }
  function sTiny() { sfx.play('pop', { size: 0.45, gain: 0.6 }); kit.after(260, () => sfx.play('staticGiggle', { gain: 0.35 })); kit.after(520, () => sfx.play('staticGiggle', { gain: 0.3 })); cap('tiny', 1400); }
  function sXylo(e, at) { voice('xylo' + (at % 2), 0.05, (E) => { const tn = tones(e, P); const f = E.hz(E.pen(tn.step, 1 + Math.min(1, tn.unit))); E.N({ d: 0.005, g: 0.1, filt: { type: 'hp', f: 3000 } }); E.T({ f, a: 0.001, d: 0.45, g: 0.15 }); E.T({ f: f * 3.9, a: 0.001, d: 0.06, g: 0.03 }); }); }
  const sType = () => sfx.play('type', { gain: 0.5 });

  // ── the board: Xs on stacks ──
  // x = { e, kind: 'own' | 'old' | 'remix' | 'tiny' | 'toy', t0 (float-up start), from ('sand' | 'drop' | 'none'), gone (t), stick }
  const KIND_COL = { own: K.orange, old: K.white, remix: K.banana, tiny: K.fuzz, toy: K.whiteShade };
  function setBoard(list, kind, key, o = {}) {
    if (key && key === G.boardKey && !o.force) return;
    G.boardKey = key || '';
    const now = S.time;
    G.xs = (list || []).map((e, i) => ({ e, kind: typeof kind === 'function' ? kind(e, i) : kind, t0: o.recap && !rm() ? now + i * (o.gap || 0.12) : now - 9, from: o.recap ? 'drop' : 'none' }));
  }
  function addX(e, kind, o = {}) {
    const x = { e, kind, t0: S.time + (o.delay || 0), from: rm() ? 'none' : (o.from || 'sand'), stick: o.stick !== false };
    if (rm()) x.t0 = S.time - 9;
    G.xs.push(x);
    return x;
  }
  const stackOf = (e) => G.xs.filter((x) => x.e === e && !x.gone).length;
  const boardList = () => G.xs.filter((x) => !x.gone && x.stick !== false).map((x) => x.e);
  function setExtra(kind) { G.extra = kind; G.extraK = 0; if (kind) kit.tween(G, { extraK: 1 }, rm() ? 10 : 380, 'out'); }

  // ── the line grows to 3 (end-to-end sums): the pit pulls back; marks keep their spacing ──
  async function setExt(on) {
    if (G.ext === on) return;
    G.ext = on;
    if (G.chalk > maxE()) G.chalk = maxE();
    for (const s2 of [SEGS[2], lipSegs[2], slateSegs[2]]) s2.visible = true;
    numPins[3].show(on);
    if (rm()) { G.extK = on ? 1 : 0; if (on) S.shout(LINES.longer, null, { color: K.banana, size: 30 }); return; }
    sfx.play(on ? 'whooshDown' : 'whooshUp', { dur: 0.35, gain: 0.6 });
    await kit.tween(G, { extK: on ? 1 : 0 }, 650, 'inOut');
  }
  function applyExt() {
    const k = G.extK, s = 1 - (1 - EXT_SCALE) * k;
    pit.scale.setScalar(s);
    pit.position.y = k * 0.5;
    const show3 = k > 0.001;
    for (const s2 of [SEGS[2], lipSegs[2], slateSegs[2]]) s2.visible = show3;
    const end = LEN(show3 ? 3 : 2);
    trayEnd.position.x = end + 0.8; lipEnd.position.x = end + 0.85; slateEndPlane.position.x = end + 0.6;
    frameR.position.x = end + 1.45; postR.position.x = end + 1.45;
    frameTop.scale.x = end + 3.4; frameTop.position.x = end / 2;
    frameBot.scale.x = end + 3.4; frameBot.position.x = end / 2;
    void frameL; void postL;
  }

  // ── per frame: marks, Xs, arcs, the chalk ──
  function writeTicks(t) {
    const n = (G.extK > 0.001 ? SUMTOP : TOP);
    let i = 0;
    for (let e = 0; e <= n; e++) {
      const whole = e % P === 0, half = e % (P / 2) === 0;
      const er = G.erased.includes(e) ? 1 - G.zip : 1;
      const len = (whole ? 0.5 : half ? 0.36 : 0.22) * er;
      const lit2 = G.litMarks.includes(e) ? 1 : 0;
      const col = lit2 ? K.limeHi : e > TOP ? K.bananaHi : K.white;
      lineTicks.set(i, xOf(e), LINE_Y - len / 2, 0.03, 1 + lit2 * 0.4, Math.max(0.001, len), 1, 0, col);
      const bl = (whole ? 0.42 : half ? 0.3 : 0.18) * er;
      boardTicks.set(i, xOf(e), TICK_Y - bl / 2, -0.47, 1, Math.max(0.001, bl), 1, 0, col);
      i++;
    }
    lineTicks.count(i); boardTicks.count(i); lineTicks.commit(); boardTicks.commit();
    let j = 0;
    if (G.extra && G.extraK > 0) {
      if (G.extra === 'sixteenths') for (let e = 0; e < TOP; e++) extraTicks.set(j++, xOf(e + 0.5), LINE_Y - 0.12 * G.extraK, 0.06, 0.9, Math.max(0.001, 0.24 * G.extraK), 1, 0, K.redHi);
      else for (let e = 0; e <= TOP; e += 2) extraTicks.set(j++, xOf(e), LINE_Y + 0.22 * G.extraK, 0.06, 1.3, Math.max(0.001, 0.44 * G.extraK), 1, 0, K.banana);
    }
    extraTicks.count(j); extraTicks.commit();
    // lime rings round lit marks (hint rung 4, the right answer's glow)
    let l = 0;
    for (const e of G.litMarks) if (l < 6) lit.set(l++, xOf(e), LINE_Y + 0.02, 0.08, 1 + (rm() ? 0 : Math.sin(t * 6) * 0.06));
    lit.count(l); lit.commit();
  }
  function writeXs(t) {
    const h = new Map(), gapDone = new Set();
    let nb = 0, nr = 0;
    const keep = [];
    for (const x of G.xs) {
      if (x.gone != null && t - x.gone > 0.45) continue;
      keep.push(x);
      const k = h.get(x.e) || 0;
      let y = XB + k * XP;
      if (x.kind === 'remix' && gapDone.has(x.e)) y += 0.14;      // the new set stands on the old one with a thin gap
      if (x.kind !== 'remix') gapDone.add(x.e);
      h.set(x.e, k + 1);
      const a = clamp((t - x.t0) / 0.42, 0, 1);
      let yy = y, sc = 1;
      if (t < x.t0) { if (x.from === 'drop') continue; yy = LIP_TOP + 0.45; sc = 0.001; }
      else if (a < 1 && x.from === 'sand') { yy = LIP_TOP + 0.45 + (y - LIP_TOP - 0.45) * ease(a); sc = 0.75 + 0.25 * a; }
      else if (a < 1 && x.from === 'drop') { yy = y + (1 - ease(a)) * 2.2; sc = 1; }
      else { const p = t - x.t0 - 0.42; sc = p < 0.16 && !rm() ? (p < 0.06 ? 1.2 - p : 0.94 + (p - 0.06) * 0.6) : 1; }
      if (x.gone != null) { const g = clamp((t - x.gone) / 0.45, 0, 1); sc *= 1 - g; yy += g * 0.4; }
      const xx = xOf(x.e) + (x.wob && !rm() ? Math.sin((t - x.t0) * 22) * 0.06 : 0);
      const isHl = G.hl && G.hl.has(x);
      const ink = isHl ? K.lime : INK;
      if (x.kind === 'remix') {
        if (nr < 20) { rings.set(nr, xx, yy, 0.12, sc, sc, sc, 0, K.banana); ringInk.set(nr, xx, yy, 0.02, sc, sc, sc * 0.6); nr++; }
        continue;
      }
      if (nb > 116) continue;
      const tiny = x.kind === 'tiny', s2 = sc * (tiny ? 0.62 : 1), tilt2 = tiny ? 0.18 : 0;
      for (const r of [Math.PI / 4, -Math.PI / 4]) {
        xInk.set(nb, xx, yy, 0.02, s2 * (isHl ? 1.12 : 1), s2 * (isHl ? 1.3 : 1), 1, 0, ink, 0, r + tilt2);
        xBar.set(nb, xx, yy, 0.12, s2, s2, 1, 0, KIND_COL[x.kind] || K.white, 0, r + tilt2);
        nb++;
      }
    }
    G.xs = keep;
    xBar.count(nb); xInk.count(nb); xBar.commit(); xInk.commit();
    rings.count(nr); ringInk.count(nr); rings.commit(); ringInk.commit();
  }
  // arcs: transient ones fade (a hop draws one); anchored ones (gap / sum) stay and are counted; 8 snap into a 1 bar
  function writeArcs(t) {
    let n = 0, nb = 0;
    const it = it0();
    const anchored = G.planted != null && (it.type === 'gap' || it.type === 'sum');
    G.arcs = G.arcs.filter((a) => t - a.t0 < 1.1);
    if (!anchored) {
      for (const a of G.arcs) { const life = (t - a.t0) / 1.1, s = Math.max(0.001, a.k != null ? 1 : (1 - life)); if (n < 40) arcs.set(n++, xOf(a.e + 0.5), LINE_Y + 0.1, 0.1, s, s, 1, 0, K.bananaHi); }
    } else {
      const lo = Math.min(G.planted, G.chalk), hi = Math.max(G.planted, G.chalk), dir = G.chalk >= G.planted ? 1 : -1;
      const fullBars = Math.floor((hi - lo) / P);
      G.barX = [];
      for (let b = 0; b < fullBars && b < 3; b++) {
        const a0 = G.planted + dir * b * P, a1 = a0 + dir * P;
        const cx = (xOf(a0) + xOf(a1)) / 2, w = Math.abs(xOf(a1) - xOf(a0));
        const pop = G.barT && G.barT[b] != null ? clamp((t - G.barT[b]) / 0.3, 0, 1) : 1;
        bars.set(nb++, cx, LINE_Y + (G.partCols ? 0.98 : 0.5), 0.12, Math.max(0.01, w * (0.55 + 0.45 * ease(pop))), 1 + (1 - pop) * 0.6, 1, 0, K.orange);
        G.barX[b] = cx;
      }
      for (let e = lo; e < hi && n < 40; e++) {
        const j = dir > 0 ? e - G.planted : G.planted - e - 1;     // which hop this arc is (0 = first from the anchor)
        if (j < fullBars * P && !G.partCols) continue;
        let col = K.white;
        if (G.partCols) { let acc = 0, pi = 0; for (; pi < G.partCols.length; pi++) { acc += G.partCols[pi]; if (j < acc) break; } col = pi % 2 ? K.banana : K.orangeHi; }
        arcs.set(n++, xOf(e + 0.5), LINE_Y + 0.1, 0.1, 1, 1, 1, 0, col);
      }
    }
    for (let b = 0; b < 3; b++) { const on = anchored && b < G.barX.length; if (onePins[b].shown !== on) onePins[b].show(on); }
    arcs.count(n); arcs.commit(); bars.count(nb); bars.commit();
    // the tape behind the planted chalk
    tape.visible = anchored && it.type === 'gap' && G.chalk !== G.planted;
    if (tape.visible) { const a = xOf(G.planted), b = xOf(CH.x); tape.position.x = (a + b) / 2; tape.scale.x = Math.max(0.01, Math.abs(b - a)); }
    pegG.visible = G.planted != null && (it.type === 'gap' || it.type === 'sum');
    if (pegG.visible) pegG.position.set(xOf(G.planted), LIP_TOP, -0.2);
  }
  // dotted drop lines: every X in question drops straight down to its mark on the line (the model)
  function writeDashes(t) {
    let n = 0;
    if (G.dropSet && t < G.dropT) {
      const k = clamp(1 - (G.dropT - t) / 2.6, 0, 1);
      for (const e of G.dropSet.marks) {
        const topY = XB + (G.dropSet.heights.get(e) - 1) * XP - 0.45;
        const len = (topY - LIP_TOP) * Math.min(1, k * 2.5);
        for (let y = topY; y > topY - len && n < 220; y -= 0.42) dashes.set(n++, xOf(e), y, 0.15, 1, 1, 1, 0, K.limeHi);
      }
    } else if (G.dropSet) G.dropSet = null;
    dashes.count(n); dashes.commit();
  }
  function writeChalk(dt, t) {
    CH.x += (G.chalk - CH.x) * Math.min(1, dt * (rm() ? 60 : 16));
    if (Math.abs(G.chalk - CH.x) < 0.002) CH.x = G.chalk;
    CH.sq = Math.max(0, CH.sq - dt * 5); CH.lean *= Math.pow(0.002, dt); CH.push = Math.max(0, CH.push - dt * 3);
    let wob = 0;
    if (CH.wob > 0) { CH.wob = Math.max(0, CH.wob - dt); wob = rm() ? 0 : Math.sin((0.36 - CH.wob) * Math.PI * 2 / 0.12) * 0.105 * Math.min(1, CH.wob * 4); }
    chalkG.position.set(xOf(CH.x), LIP_TOP - CH.push * 0.12, -0.2);
    const sq = rm() ? 0 : CH.sq;
    chalkG.scale.set(1 + sq * 0.08, 1 - sq * 0.14, 1 + sq * 0.08);
    chalkG.rotation.z = (rm() ? 0 : CH.lean) + wob + (rm() || G.busy ? 0 : Math.sin(t * 1.7) * 0.025);
    chalkG.visible = G.phase !== 'boot';
    const fOn = !!(chalkG.visible && !G.choice && !G.eqShown && (G.phase === 'line' || G.phase === 'toy' || G.phase === 'busy' || G.phase === 'won'));
    if (flagPin.shown !== fOn) flagPin.show(fOn);
  }
  function writePip(dt) {
    if (PIP.path) {
      const p = PIP.path, k = PIP.k;
      if (p.slide) { PIP.x = p.x0 + (p.x1 - p.x0) * k; PIP.y = p.y0 + (p.y1 - p.y0) * k; }
      else { PIP.x = p.x0 + (p.x1 - p.x0) * k; PIP.y = p.y0 + (p.y1 - p.y0) * k + Math.sin(Math.PI * k) * p.h; }
    }
    pip.obj.position.x = PIP.x; pip.obj.position.z = PIP.z; pip.y0 = PIP.y;
    pip.obj.material.rotation = PIP.path && !PIP.path.slide && !rm() ? -0.35 * Math.sin(Math.PI * PIP.k) * (PIP.path.x1 >= PIP.path.x0 ? 1 : -1) : 0;
    void dt;
  }
  async function pipMove(x1, y1, ms, o = {}) {
    const st = { k: 0 };
    PIP.path = { x0: PIP.x, y0: PIP.y, x1, y1, h: o.h || 0, slide: !!o.slide };
    PIP.k = 0;
    if (rm() || ms <= 0) { PIP.x = x1; PIP.y = y1; PIP.path = null; return; }
    const tw = kit.tween(st, { k: 1 }, ms, o.ease || 'linear');
    const off = S.onFrame(() => { PIP.k = st.k; });
    await tw; off();
    PIP.k = 1; PIP.x = x1; PIP.y = y1; PIP.path = null;
  }
  async function pipHome() { PIP.home = true; if (Math.abs(PIP.x - RAMP.top[0]) < 0.05) return; await pipMove(RAMP.top[0], RAMP.top[1], 520, { h: 1.6, ease: 'inOut' }); }
  /** Pip rides the kicker and lands on mark e (spec §1, guard 1: an X never appears without a jump). */
  async function pipJump(e, my) {
    PIP.home = false;
    pip.setMood('happy');
    const x1 = xOf(e) * 1.0, y1 = SAND_Y - 0.2;
    if (rm()) { PIP.x = x1; PIP.y = y1; sPoof(); return; }
    if (Math.abs(PIP.x - RAMP.top[0]) > 0.1 || Math.abs(PIP.y - RAMP.top[1]) > 0.1) await pipMove(RAMP.top[0], RAMP.top[1], 220, { h: 0.8 });
    if (!ok(my)) return;
    pip.squash(0.2);
    await pipMove(RAMP.lip[0], RAMP.lip[1], 230, { slide: true, ease: 'in' });
    if (!ok(my)) return;
    sWhoosh();
    await pipMove(x1, y1, 330 + Math.abs(x1 - RAMP.lip[0]) * 14, { h: 2.2 + Math.abs(x1) * 0.06 });
    if (!ok(my)) return;
    sPoof(); hitStop(40); pip.squash(0.35);
    _v.set(x1, SAND_Y, PIP_Z + 0.2); pit.localToWorld(_v);
    S.burst([_v.x, _v.y, _v.z], { count: 6, up: 3, speed: 2.5, size: 0.8, life: 0.5, colors: [K.sand, K.sandShade, '#fff6d8'] });
  }

  // ── rail labels per mode ──
  function railSet(key, label, color, off, pic) {
    const b = railBtn(key); if (!b) return;
    if (S.lean) {
      // keycap + small picture + one verb; while the scene acts the keys keep their words and only dim a little (jp-wait)
      const svg = pic ? KEY_PICS[pic] || '' : '';
      let pe = b.querySelector('.jp-kpic');
      if (!pe && svg) { pe = document.createElement('span'); pe.className = 'jp-kpic'; b.insertBefore(pe, b.querySelector('.s25-tool__label')); }
      if (pe && pe.dataset.k !== (svg ? pic : '')) { pe.dataset.k = svg ? pic : ''; pe.innerHTML = svg; pe.hidden = !svg; }
      const l2 = b.querySelector('.s25-tool__label');
      if (l2 && l2.textContent !== label) { l2.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
      if (color) b.style.setProperty('--c', color);
      S.rail.off(key, !!off);
      return;
    }
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    if (color) b.style.setProperty('--c', color);
    S.rail.off(key, !!off);
  }
  function setRail() {
    const it = it0(), ph = G.phase;
    if (S.lean) {
      // lean: one verb per key (the keycap carries the arrow); the X key names what it does right now
      const live = ph === 'line' || ph === 'toy';
      railEl.classList.toggle('jp-wait', !G.choice && !live);
      if (G.choice) { railSet('left', 'BACK', K.white, false, 'prev'); railSet('right', 'NEXT', K.banana, false, 'next'); railSet('space', 'PICK', K.limeUi, false, 'pick'); }
      else {
        let x = 'CHALK', pic = 'chalk';
        if (ph === 'line' && it.type === 'gap' && G.planted == null) { x = 'PLANT'; pic = 'plant'; }
        else if (ph === 'line' && (it.type === 'gap' || it.type === 'sum' || it.type === 'hopTo')) { x = 'PICK'; pic = 'pick'; }
        railSet('left', 'BACK', K.white, !live, 'back'); railSet('right', 'HOP', K.banana, !live, 'hop'); railSet('space', x, K.limeUi, !live, pic);
      }
      // the F HINT key shows only while a hint exists (Static's ladder for this kind of question)
      const hasHint = !!G.item && !isRemix && !G.noHints && (hintsCfg[ladderKey()] || []).length > 0;
      S.hintKey(hasHint && ((ph === 'line' && !G.busy) || (!!G.choice && G.choice.answer >= 0)));
      boardSign();
      guideGlow();
      return;
    }
    if (G.choice) { railSet('left', '◀ LAST', K.white, false); railSet('right', 'NEXT ▶', K.banana, false); railSet('space', 'CHOOSE', K.limeUi, false); }
    else {
      const live = ph === 'line' || ph === 'toy';
      let x = 'X';
      if (ph === 'line' && it.type === 'gap') x = G.planted == null ? 'PLANT' : 'LOCK';
      else if (ph === 'line' && (it.type === 'sum' || it.type === 'hopTo')) x = 'LOCK';
      railSet('left', '◀ BACK', K.white, !live); railSet('right', 'HOP ▶', K.banana, !live); railSet('space', x, K.limeUi, !live);
    }
    guideGlow();
  }
  function guideGlow() {
    for (const k of ['left', 'right', 'space']) S.rail.glow(k, false);
    if (G.phase === 'toy') { S.rail.glow(['right', 'right', 'left', 'space'][G.toyPresses % 4], G.toyPresses < 6); return; }
    const it = it0();
    if (it.guided && !G.busy && !G.choice && G.phase === 'line') { const k = wantKey(); if (k) S.rail.glow(k, true); }
  }

  // ── flow ──
  function playList(lv) { return lv.items.filter((d) => !d.spicy && (playAll || !d.extra)); }
  function slots() {
    let scored = 0, star3 = 0;
    levels.forEach((lv, i) => { if (i < G.startLi) return; for (const d of playList(lv)) { if (d.scored === false) continue; scored++; if (d.starThree) star3++; } });
    return { scored: Math.max(1, scored), star3 };
  }
  function restoreOwn(li) {
    const saved = sget('myBoard', []);
    const good = Array.isArray(saved) ? saved.filter((e) => Number.isInteger(e) && e >= 0 && e <= TOP) : [];
    const n1 = levels[0] ? levels[0].items.filter((d) => d.type === 'record').reduce((a, d) => a + (d.jumps || 0), 0) : 3;
    if (li <= 0) return [];
    if (li === 1) return (good.length >= n1 ? good : SAMPLE).slice(0, n1);
    if (good.length >= Math.min(JC.enough, JC.count)) return good.slice(0, JC.count);
    G.practice = true;
    return SAMPLE.slice(0, JC.count);
  }
  function start() {
    const my = ++run;
    hud.level(0, 0);
    G.startLi = 0;
    if (isRemix) return remixStart(my);
    if (ctx.level > 1) { G.li = Math.min(levels.length - 1, Math.max(0, (ctx.level || 1) - 1)); G.toyDone = true; G.startLi = G.li; }
    G.own = restoreOwn(G.li);
    G.recapped = G.li === 0;
    counters();
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.li];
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
    if (G.own.length && G.li > 0 && !G.recapped) {
      // coming back to a later level: the crew's board is restored, and their Xs drop in, in order (spec §5, DR-26)
      G.recapped = true;
      setBoard(G.own, 'own', 'own:' + G.own.join(','), { recap: true, gap: 0.14, force: true });
      if (G.practice) say(LINES.practice, 'happy');
      for (let i = 0; i < G.own.length; i++) kit.after(i * 140 + 420, () => { if (ok(my)) sStack(i % 4); });
      await kit.after(rm() ? 300 : 420 + G.own.length * 140 + 400);
      if (!ok(my)) return;
    }
    itemStart(my);
  }
  function resetItemUI() {
    G.sSay++; sBubblePin.show(false); hideInset(); setQ(null); sayT.innerHTML = ''; sayWrap.style.display = 'none';
    if (S.lean) S.voice.clear();
    G.planted = null; G.hops = 0; G.partCols = null; G.barT = []; G.barX = []; G.litMarks = []; G.hl = null; G.eqShown = false; eqPin.show(false); pegPin.show(false);
    G.dropSet = null; G.partSaid = 0; G.zeroAsk = false;
    for (const p of countPins) p.remove(); countPins.length = 0;
    SP.busy = false; SP.x = SP.home[0]; SP.y = SP.home[1]; SP.z = SP.home[2];
  }
  function boardFor(it) {
    if (isRemix) return;
    const meetB = boards.meet || {}, pipB = boards.pip || {};
    if (it.type === 'toy') return setBoard([], 'toy', 'toy');
    if (it.board === 'pip') return setBoard(pipB.eighths || [], 'old', 'pip', { recap: G.boardKey !== 'pip', gap: 0.06 });
    if (it.board === 'meet' && it.type === 'build') return setBoard([], 'old', 'meet-build');
    if (it.board === 'meet') {
      if (G.boardKey === 'meet-build' && it.withTiny) { G.boardKey = 'meet+tiny'; return; }
      const list = (meetB.eighths || []).slice(), kinds = list.map(() => 'old');
      if (it.withTiny && meetB.tiny != null) { list.push(meetB.tiny); kinds.push('tiny'); }
      return setBoard(list, (e, i) => kinds[i], it.withTiny ? 'meet+tiny' : 'meet', { recap: true, gap: 0.06 });
    }
    if (it.type === 'gap' && it.story) return setBoard([it.fromEighths, it.toEighths], 'old', `story:${it.fromEighths}-${it.toEighths}`, { recap: true, gap: 0.15 });
    if (it.type === 'sum') return setBoard([], 'old', 'sum');
    if (it.spicy) return;
    return setBoard(G.own, 'own', 'own:' + G.own.join(','), { recap: G.boardKey !== 'own:' + G.own.join(','), gap: 0.06 });
  }
  async function itemStart(my, o = {}) {
    const def = o.def || G.list[G.ii];
    if (!def) return levelDone(my);
    if (def.type === 'record' && (G.stopJumps || G.own.length >= JC.count) && !isRemix) { G.ii++; return itemStart(my); }
    const it = Object.assign({}, def, { li: G.li, ii: G.ii, id: def.id || `${G.li + 1}.${G.ii + 1}` });
    G.item = it;
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.misses = 0; G.queue = []; G.busy = false; G.firstWrong = false; G.usedHint = false; G.nopes = 0;
    G.noHints = !!G.noHintsNext; G.noHintsNext = false;
    S.notYet.reset();
    resetItemUI();
    G.phase = 'busy'; setRail();
    if (it.type !== 'sum' && G.ext) await setExt(false);
    if (!ok(my)) return;
    if (it.type !== 'spicy' && G.extra && !it.spicy) setExtra(null);
    boardFor(it);
    const handler = { toy: toyStart, record: recordStart, predict: predictItem, count: countItem, hopTo: hopToStart, critique: critiqueItem, card: eraseItem, gap: gapStart, sum: sumStart, build: buildStart }[it.type];
    if (!handler) { G.ii++; return itemStart(my); }
    return handler(my);
  }
  function record(first, o = {}) {
    const it = it0();
    if (isRemix || it.scored === false) return;
    G.log.push({ li: G.li, id: it.id, first: !!first, star3: it.starThree ? !!(first && !G.usedHint) : null, ...o });
    counters();
  }
  function counters() {
    S.hud.set('jumps', `${Math.min(G.own.length, JC.count)}/${JC.count}`);
    if (S.lean) {
      // lean: the chips ride on the level-clear card, so FIRST TRY counts this level ("3 of 3"); empty = no chip
      if (G.li > 1 && !isRemix) S.hud.set('jumps', '');          // the jump count matters while the board fills (levels 1–2)
      const rs = G.log.filter((r) => r.li === G.li);
      S.hud.set('first', rs.length ? `${rs.filter((r) => r.first).length} of ${rs.length}` : '');
      return;
    }
    S.hud.set('first', G.log.filter((r) => r.first).length);
  }
  async function finishItem(my, text, o = {}) {
    const it = it0();
    G.phase = 'won'; G.busy = true; setRail();
    if (o.great) { sfx.play('great'); hitStop(60); S.burst(W(LEN(1), SLATE_T - 1, 0.6).toArray(), { count: 14, up: 6, speed: 6, colors: CLIPS }); }
    setMood('proud', 3); stat.setMood('happy'); pip.setMood('happy');
    const line = text || it.after;
    if (line) say(line, 'proud');
    await kit.after(rm() ? 900 : Math.min(3400, 1500 + String(line || '').length * 22));
    if (!ok(my)) return;
    G.busy = false;
    nextItem(my);
  }
  function nextItem(my) {
    if (isRemix) return remixNext(my);
    G.ii++;
    if (G.afterSpicy) { G.afterSpicy = false; setExtra(null); return restart(my); }
    if (G.ii < G.list.length) return itemStart(my);
    return levelDone(my);
  }
  async function levelDone(my) {
    ctx.progress((G.li + 1) / levels.length, `level ${G.li + 1} done`);
    const rs = G.log.filter((r) => r.li === G.li);
    const firsts = rs.filter((r) => r.first).length;
    const stars = !rs.length ? 3 : firsts === rs.length ? 3 : firsts * 2 >= rs.length ? 2 : 1;
    G.phase = 'card'; setRail(); resetItemUI(); say('');
    // the board does one happy hop; 30 confetti in orange, banana and white
    G.boardHop = S.time; shake(3);
    S.burst(W(LEN(1), SLATE_T - 2, 0.6).toArray(), { count: 30, up: 8, speed: 8, colors: [K.orange, K.banana, K.white, K.orangeHi] });
    await kit.after(rm() ? 200 : 700);
    if (!ok(my)) return;
    if (G.li + 1 < levels.length) {
      await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: levels[G.li].name, stars: [stars, 3],
        lines: [levels[G.li].newIdea || '', rs.length && !S.lean ? { text: `Right on the first try: ${firsts} of ${rs.length}.`, small: true } : null],   // lean: the chips on the card say it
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
    const firstTry = G.log.filter((r) => r.first).length;
    const star3 = G.log.filter((r) => r.star3).length;
    const stars = starsFor({ firstTry, scored: sl.scored, star3, star3Slots: sl.star3 }, C.stars || {});
    G.phase = 'done'; setRail(); resetItemUI();
    if (G.ext) await setExt(false);
    if (!ok(my)) return;
    const meetB = boards.meet;
    if (meetB && meetB.eighths) {
      const list = meetB.eighths.slice(), kinds = list.map(() => 'old');
      if (meetB.tiny != null) { list.push(meetB.tiny); kinds.push('tiny'); }
      setBoard(list, (e, i) => kinds[i], 'meet+tiny', { recap: true, gap: 0.08 });
    } else setBoard(G.own, 'own', 'own:' + G.own.join(','), { recap: true, gap: 0.08 });
    await kit.after(rm() ? 200 : 900);
    if (!ok(my)) return;
    // the finale: Tally chalks RECORD BOARD; every X rings once, left to right, at its mark's pitch (a xylophone)
    titlePin.show(true); sfx.play('menuSelect', { gain: 0.5 }); hud.caption(caps.board || 'ta-da: the record board is back', 1600);
    const xs = G.xs.filter((x) => !x.gone).slice().sort((a, b) => a.e - b.e);
    const step = rm() ? 0 : 150;
    xs.forEach((x, i) => kit.after(250 + i * step, () => { if (!ok(my)) return; sXylo(x.e, i); x.t0 = S.time - 0.42; G.hl = new Set([x]); }));
    await kit.after(250 + xs.length * step + 300);
    if (!ok(my)) return;
    G.hl = null;
    S.burst(W(LEN(1), SLATE_T - 1, 0.6).toArray(), { count: 30, up: 10, speed: 9, colors: CLIPS });
    setMood('proud', 10); pip.setMood('wave');
    await kit.after(rm() ? 400 : 1300);
    if (!ok(my)) return;
    if (!G.completed) {
      G.completed = true;
      ctx.complete({ stars, score: firstTry, data: { own: G.own.slice(), firstTry, scored: sl.scored, stackTrap: G.stackTrap, log: G.log.map((r) => ({ id: r.id, first: r.first })) } });
    }
    const next = stars < 2 ? `For more stars: answers right on the first try (${firstTry} of ${sl.scored} today).`
      : stars < 3 ? 'For three stars: tell a stack\'s height from a jump\'s length with no hint, both times.' : 'One X, one jump. Its spot says how far.';
    // lean: a card says at most two short things (docs/design/12): one story beat, then the next star
    const leanNext = stars < 2 ? `Next star: more first tries (${firstTry} today).` : stars < 3 ? 'Next star: stack or jump? No hint, both times.' : null;
    await kit.cards.finish({ stars, score: firstTry, title: 'The record board is back!', lines: S.lean ? [C.doneShort || 'Something fuzzy is practicing its jump.', leanNext].filter(Boolean) : [C.done || FALLBACK.done, next] });
    if (!ok(my)) return;
    titlePin.show(false);
    const spicy = levels.flatMap((lv, li) => lv.items.map((d) => ({ d, li }))).find((x) => x.d.spicy);
    if (spicy && !G.spicyDone) {
      G.phase = 'card';
      const k = await S.card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY!', title: 'A judge who counts in fourths', lines: [spicy.d.story || '', { text: 'A bonus jump: where does its X go?', small: true }],
        keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'right', label: 'PLAY AGAIN' }] });
      if (!ok(my)) return;
      if (k === 'space') { G.spicyDone = true; G.li = spicy.li; G.list = [spicy.d]; G.ii = 0; G.afterSpicy = true; return itemStart(my); }
    }
    restart(my);
  }
  function restart(my) {
    G.li = 0; G.toyDone = true; G.log = []; G.own = []; G.stopJumps = false; G.startLi = 0; G.recapped = true; G.predictPick = null; G.pastSaid = false;
    sset('myBoard', []); counters(); setBoard([], 'own', 'own:', { force: true }); levelStart(my);
  }

  // ── choice cards ──
  function choose(o) {
    return new Promise((resolve) => {
      const gone = o.gone || new Set();
      const col = o.choices.some((c) => String(c).length > 22);
      const cols = [K.bananaHi, K.limeHi, '#ffc9a8', '#ffffff'];
      const tilesHtml = `<div class="jp-choice__tiles">${o.choices.map((c, k) => `<div class="jp-tile${gone.has(k) ? ' is-gone' : ''}" style="--c:${cols[k % 4]}">${col ? `<span class="jp-tile__n">${k + 1}</span>` : ''}<span>${fracify(c)}</span></div>`).join('')}</div>`;
      if (S.lean) {
        // lean: only the tiles, in one fixed place at the top of the view; the question is the instruction line and the
        // story is Tally's balloon; the keys under the game say BACK / NEXT / PICK
        const box = mk('jp-choice is-lean' + (col ? ' is-col' : ''), tilesHtml);
        S.view.appendChild(box);
        let sel = 0; while (gone.has(sel) && sel < o.choices.length - 1) sel++;
        // the question stays on the line after a pick (Tally answers it); the next step writes its own line
        G.choice = { box, sel, n: o.choices.length, answer: o.answer, kind: o.kind || 'card', gone,
          done: (k) => { box.remove(); G.choice = null; setRail(); resolve(k); } };
        box.querySelectorAll('.jp-tile').forEach((t, k) => t.classList.toggle('is-on', k === sel));
        ask(o.leanAsk || o.ask, { speak: false });
        if (o.story) tellStory(o.story);
        if (kit.settings.readAloud) { try { sfx.say(`${o.ask}. ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`); } catch (_) { /* no speech */ } }
        hud.describe(`${o.story ? o.story + ' ' : ''}${o.ask} ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`);
        setRail();
        return;
      }
      const box = mk('jp-choice' + (col ? ' is-col' : ''), `${o.kicker ? `<div class="jp-choice__kick">${esc(o.kicker)}</div>` : ''}${o.story ? `<div class="jp-choice__story">${fracify(o.story)}</div>` : ''}<div class="jp-choice__ask">${fracify(o.ask)}</div>
        <div class="jp-choice__tiles">${o.choices.map((c, k) => `<div class="jp-tile${gone.has(k) ? ' is-gone' : ''}" style="--c:${cols[k % 4]}">${col ? `<span class="jp-tile__n">${k + 1}</span>` : ''}<span>${fracify(c)}</span></div>`).join('')}</div>
        <div class="jp-choice__keys"><span class="s25-key">←</span><span class="s25-key">→</span> choose · <span class="s25-key">SPACE</span> X picks</div>`);
      S.view.appendChild(box);
      let sel = 0; while (gone.has(sel) && sel < o.choices.length - 1) sel++;
      // the card sits at the top, over the sky and the empty top of the board: the stacks and the line stay in view
      sayWrap.style.display = 'none'; qEl.style.display = 'none';
      G.choice = { box, sel, n: o.choices.length, answer: o.answer, kind: o.kind || 'card', gone,
        done: (k) => { box.remove(); G.choice = null; if (sayT.textContent) sayWrap.style.display = ''; if (G.q && !G.inset) qEl.style.display = ''; setRail(); resolve(k); } };
      box.querySelectorAll('.jp-tile').forEach((t, k) => t.classList.toggle('is-on', k === sel));
      if (kit.settings.readAloud) { try { sfx.say(`${o.ask}. ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`); } catch (_) { /* no speech */ } }
      hud.describe(`${o.story ? o.story + ' ' : ''}${o.ask} ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`);
      setRail();
    });
  }
  function choiceKey(key) {
    const Pc = G.choice; if (!Pc) return;
    G.idle = 0;
    const tiles = Pc.box.querySelectorAll('.jp-tile');
    if (key === 'left' || key === 'right') {
      const dir = key === 'right' ? 1 : -1;
      for (let k = 0; k < Pc.n; k++) { Pc.sel = (Pc.sel + dir + Pc.n) % Pc.n; if (!Pc.gone.has(Pc.sel)) break; }
      tiles.forEach((t, k) => t.classList.toggle('is-on', k === Pc.sel));
      sfx.play('menuMove', { i: Pc.sel * 2 });
    } else if (key === 'space') {
      if (Pc.gone.has(Pc.sel)) { S.notYet(key, { shout: false }); return; }
      sfx.play('menuSelect'); Pc.done(Pc.sel);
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
      notYetFx();
      await onMiss(k);
      if (!ok(my)) return null;
      if (G.misses >= 2 && !G.noHints) autoHint();
    }
  }
  function notYetFx() { sfx.miss(); setMood('puzzled'); S.strip.flash('f'); CH.wob = 0.36; }

  // ── the inset: Tally's model (hint rung 3) ──
  function showInset(html) {
    hideInset();
    const box = mk('jp-inset', html);
    S.view.appendChild(box); G.inset = box; qEl.style.display = 'none';
    return box;
  }
  function hideInset() { if (G.inset) { G.inset.remove(); G.inset = null; if (G.q) qEl.style.display = ''; } }
  function showInsetLines(text) {
    const parts2 = String(text || '').split(/(?<=[.!?:])\s+/).filter(Boolean);
    const box = showInset(`${S.lean ? '' : '<div class="jp-inset__k">TALLY SHOWS YOU</div>'}<div class="jp-inset__l"></div>`);
    const lEl = box.querySelector('.jp-inset__l');
    let k = 0;
    const add = () => { if (G.inset !== box) return false; if (k < parts2.length) { lEl.querySelectorAll('p').forEach((x) => x.classList.remove('is-new')); const p = document.createElement('p'); p.innerHTML = fracify(parts2[k]); p.className = 'is-new'; lEl.appendChild(p); sfx.play('menuMove', { i: k % 5, gain: 0.45 }); } k++; if (k > parts2.length + 5) { hideInset(); if (S.lean) S.voice.hide('inset'); return false; } return true; };
    // lean: the worked example holds the floor (one voice at a time); its box has one fixed place, top left
    if (S.lean) S.voice.say('inset', { hold: true, on: () => {}, off: () => { if (G.inset === box) hideInset(); } });
    add();
    const stop = kit.every(1300, () => { if (!add()) stop(); });
  }

  // ── the models (funny first, then the model; spec §6) ──
  function dropLines(xsFilter, ms = 2600) {
    const heights = new Map();
    for (const x of G.xs) if (!x.gone && (!xsFilter || xsFilter(x))) heights.set(x.e, (heights.get(x.e) || 0) + 1);
    G.dropSet = { marks: Array.from(heights.keys()), heights };
    G.dropT = S.time + ms / 1000;
  }
  async function countAloud(my, list, o = {}) {
    // Static taps each X that fits, one at a time; a lime count pops on it
    const sorted = list.slice();
    G.hl = new Set();
    for (let i = 0; i < sorted.length; i++) {
      if (!ok(my)) return;
      const x = sorted[i]; G.hl.add(x);
      sfx.play('count', { i: Math.min(8, i + 1), gain: 0.7 });
      const ix = G.xs.filter((y) => y.e === x.e && !y.gone).indexOf(x);
      const p = S.pin(mk('jp-count is-new', String(i + 1)), () => W(xOf(x.e) + 0.5, XB + ix * XP + 0.2, 0.4), { anchor: 'left' });
      countPins.push(p);
      await kit.after(rm() ? 120 : o.step || 330);
    }
    await kit.after(rm() ? 300 : 900);
    if (!ok(my)) return;
    G.hl = null; for (const p of countPins) p.remove(); countPins.length = 0;
  }
  async function hopsAloud(my, from, to, o = {}) {
    // the hops counted out loud in eighths, one arc per count; 8 snap into a 1 bar
    const dir = to >= from ? 1 : -1, n = Math.abs(to - from);
    const keepPlant = G.planted;
    G.planted = from; G.chalk = from; renderFlag();
    for (let i = 1; i <= n; i++) {
      if (!ok(my)) return;
      G.chalk = from + dir * i; G.hops = i; sHop(G.chalk, dir < 0); if (i % P === 0) { sWhole(); G.barT[Math.floor(i / P) - 1] = S.time; }
      renderFlag();
      await kit.after(rm() ? 60 : o.step || 190);
    }
    await kit.after(rm() ? 400 : 900);
    if (!ok(my)) return;
    G.planted = keepPlant;
  }
  /** Ladder gag (spec §6.1): Pip climbs the tallest stack, looks around, points far down the line at the lone X. */
  async function ladderGag(my, stackE, farE) {
    G.stackTrap++;
    const h = Math.max(1, stackOf(stackE));
    const xTop = xOf(stackE);
    pip.setMood('happy');
    PIP.home = false;
    if (rm()) {
      PIP.x = xTop; PIP.y = boardY(h) - 1.2; pip.setMood('point'); sLadder(h);
      say(LINES.pointFar, 'surprised');
      G.litMarks = [farE];
      await kit.after(1600);
    } else {
      await pipMove(xTop, SAND_Y - 0.1, 420, { h: 1.6 });
      if (!ok(my)) return;
      sLadder(Math.min(8, h + 3));
      const y0 = PIP.y, yTop = boardY(h) - 1.25;
      for (let k = 1; k <= h + 2; k++) { await pipMove(xTop, y0 + ((yTop - y0) * k) / (h + 2), 115, { h: 0.12 }); if (!ok(my)) return; }
      pip.setMood('surprised'); pip.squash(0.25);
      await kit.after(550);
      if (!ok(my)) return;
      pip.setMood('point');
      say(LINES.pointFar, 'surprised');
      G.litMarks = [farE];
      sfx.play('horn', { gain: 0.45 });
      await kit.after(1500);
    }
    if (!ok(my)) return;
    G.litMarks = [];
    pip.setMood('happy');
    pipHome();
  }
  const boardY = (h) => { _v.set(0, XB + (h - 1) * XP, 0.6); face.updateMatrix(); _v.applyMatrix4(face.matrix); return _v.y; };
  /** The sixteenths gag (spec §6.2): the pit is cut into sixteenths, the chalk takes 13 tiny hops and lands short. */
  async function sixteenthsGag(my, answer) {
    setExtra('sixteenths');
    const save = G.chalk;
    G.chalk = 0; CH.x = 0;
    PIP.home = false;
    pipMove(xOf(answer), SAND_Y - 0.2, rm() ? 0 : 600, { h: 2.4 });
    await kit.after(rm() ? 200 : 500);
    for (let k = 1; k <= 13; k++) { if (!ok(my)) return; G.chalk = k / 2; sHop(k, false); await kit.after(rm() ? 40 : 120); }
    pip.setMood('wave'); flagEl.classList.add('is-ghost');
    await kit.after(rm() ? 600 : 1500);
    if (!ok(my)) return;
    flagEl.classList.remove('is-ghost');
    setExtra(null); G.chalk = save; pip.setMood('happy'); pipHome();
  }

  // ── items ──
  function toyStart(my) {
    setBoard([], 'toy', 'toy');
    G.phase = 'toy'; G.toyT = 0; G.toyPresses = 0;
    hud.title(`${qTitle} · free play`);
    const it = it0();
    setQ({ kicker: 'FREE PLAY', ask: it.prompt || 'Hop the chalk along the line.' });
    say(LINES.toyHi, 'happy');
    renderFlag(); setRail();
    void my;
  }
  async function endToy() {
    const my = run;
    G.phase = 'card'; G.toyDone = true; setRail();
    // one swipe of Tally's sleeve: the scrap slate is wiped clean for real jumps
    say(LINES.wipe, 'proud');
    sfx.play('whooshDown', { dur: 0.4, gain: 0.7 });
    G.xs.forEach((x, i) => { x.gone = S.time + i * 0.04; });
    await kit.after(rm() ? 300 : 900);
    if (!ok(my)) return;
    setBoard([], 'own', 'own:', { force: true });
    await S.card({ kind: 'toyEnd', kicker: S.lean ? null : 'THE LONG JUMP PIT', title: 'Chalk it!', lines: [it0().after || 'Each hop is one eighth, and each X is one jump. Now the board is clean for real jumps.', S.lean ? null : 'Now jump for real: push the cap, measure it, and chalk its X.'],   // lean: the line says the next step
      keys: [{ key: 'space', label: "LET'S JUMP", primary: true }] });
    if (!ok(my)) return;
    if (levels[G.li]) { hud.title(`${qTitle} · ${levels[G.li].name}`); hud.level(G.li + 1, levels.length); }   // the bed adds level 1's layer
    G.ii++;
    itemStart(my);
  }
  function recordStart(my) {
    const it = it0();
    G.recLeft = Math.min(it.jumps || 1, JC.count - G.own.length);
    if (isRemix) G.recLeft = it.jumps;
    recordQ();
    G.phase = 'line'; renderFlag(); setRail();
    say(it.guided ? LINES.firstJump : '', 'happy');
    void my;
  }
  function recordQ() {
    const it = it0();
    const n = isRemix ? G.remixN + 1 : G.own.length + 1, total = isRemix ? it.jumps : JC.count;
    setQ({ kicker: isRemix ? 'NEW JUMPS · YELLOW' : 'MEASURE · HOP · X', big: `JUMP ${n} OF ${total}`, ask: it.prompt || 'Push the cap. Measure it. Chalk its X.' });
  }
  async function recordX(my) {
    const it = it0(), e = G.chalk;
    if (e === 0 && !G.zeroAsk) { G.zeroAsk = true; say(LINES.zeroAsk, 'surprised'); sfx.play('hint', { gain: 0.6 }); return; }
    G.zeroAsk = false;
    G.busy = true; setRail();
    await chalkAndJump(my, e, isRemix ? 'remix' : 'own');
    if (!ok(my)) return;
    if (isRemix) G.remixSecond.push(e); else { G.own.push(e); sset('myBoard', G.own.slice()); G.boardKey = 'own:' + G.own.join(','); }
    G.recLeft--;
    counters(); S.hud.flash('jumps');
    const n = isRemix ? G.remixSecond.length : G.own.length, h = stackOf(e);
    say(h > 1 ? L('stack', { n: h, name: nm(e) }) : L('x', { name: nm(e) }), 'happy');
    if (!isRemix && !S.lean) kit.after(rm() ? 400 : 1100, () => { if (ok(my) && G.item === it) hud.caption(L('recorded', { n, total: JC.count }), 1400); });   // lean: the line's readout counts
    await kit.after(rm() ? 300 : 650);
    if (!ok(my)) return;
    G.busy = false;
    if (isRemix) G.remixN = n;
    if (G.recLeft <= 0) {
      let line = it.after;
      if (G.predictPick && !isRemix && G.li === 1) line = S.lean ? fill(LINES.guessed, { pick: G.predictPick }) : `${line} ${fill(LINES.youSaid, { pick: G.predictPick })}`;
      return finishItem(my, line, { great: true });
    }
    if (!isRemix && G.own.length >= JC.enough && G.own.length < JC.count) {
      G.phase = 'card'; setRail();
      const k = await choose({ kicker: `JUMP ${G.own.length + 1} OF ${JC.count}`, ask: fill(LINES.keepAsk, { n: G.own.length + 1, total: JC.count }), leanAsk: 'Keep jumping?', choices: [LINES.keepGo, LINES.keepStop], answer: 0, kind: 'keep' });
      if (!ok(my)) return;
      if (k === 1) { G.stopJumps = true; return finishItem(my, LINES.enough, { great: true }); }
    }
    G.phase = 'line'; recordQ(); setRail(); flushQueue();
  }
  /** One X: skritch, Pip jumps and lands on the mark, the X floats straight up to its stack. */
  async function chalkAndJump(my, e, kind, o = {}) {
    sSkritch(); CH.sq = 1;
    await kit.after(rm() ? 60 : 160);
    if (!ok(my)) return;
    await pipJump(e, my);
    if (!ok(my)) return;
    const x = addX(e, kind, { stick: o.stick });
    if (o.stick === false) x.wob = true;
    await kit.after(rm() ? 60 : 430);
    if (!ok(my)) return;
    if (o.stick === false) { x.gone = S.time; pip.setMood('puzzled'); pip.squash(0.2); }
    else sStack(stackOf(e));
    if (o.stick !== false) kit.after(rm() ? 300 : 500, () => { if (ok(my) && PIP.home === false && !o.stay) pipHome(); });
  }
  async function predictItem(my) {
    const it = it0();
    G.phase = 'card'; setRail();
    const k = await choose({ kicker: 'PREDICT', ask: it.ask, choices: it.choices, answer: -1, kind: 'observe' });
    if (!ok(my)) return;
    G.predictPick = it.choices[k];
    say(S.lean ? it.after || L('observed') : `${L('observed')} ${it.after || ''}`, 'happy');
    await kit.after(rm() ? 700 : 2200);
    if (!ok(my)) return;
    nextItem(my);
  }
  const fitTest = (it) => {
    if (it.from === 'own') return it.want === 'atLeast' ? (e) => e >= (it.eighths || 0) : () => true;
    return cmpTest(it.ask) || (() => true);
  };
  async function countItem(my) {
    const it = it0();
    let card;
    if (it.from === 'own') { const m = makeCount(it, G.own); card = { choices: m.choices, answer: m.answer }; }
    else card = { choices: it.choices.map(String), answer: it.answer };
    G.phase = 'card'; setRail();
    const kick = it.board === 'pip' ? "PIP'S OLD BOARD" : it.board === 'meet' ? 'THE BIG MEET' : 'YOUR BOARD';
    const first = await cardLoop(my, { kicker: kick, story: it.story, ask: it.ask, choices: card.choices, answer: card.answer, kind: 'count' }, async () => {
      say(L('countOff'), 'puzzled');
      const t = fitTest(it);
      await countAloud(my, G.xs.filter((x) => !x.gone && t(x.e)).sort((a, b) => a.e - b.e));
    });
    if (first == null) return;
    record(first);
    sfx.good({ streak: Math.min(5, G.log.filter((r) => r.first).length) });
    finishItem(my);
  }
  function hopToStart(my) {
    const it = it0();
    G.phase = 'line';
    if (it.spicy) setExtra('fourths');
    if (it.twist === 'tallyTallest' && it.story) {
      const p = plot(boardList());
      tellStory(it.story, 'sly');
      if (p.tallest > 1 && !rm()) G.hl = new Set(G.xs.filter((x) => x.e === p.most[0]));
      kit.after(2600, () => { if (G.item === it) G.hl = null; });
      setQ({ kicker: 'YOUR BOARD', ask: it.ask });
    } else { tellStory(it.story); setQ({ kicker: it.spicy ? 'SPICY · FOURTHS' : it.from === 'own' ? 'YOUR BOARD' : 'THE JUDGE ASKS', ask: it.ask }); }
    renderFlag(); setRail();
    void my;
  }
  async function hopToX(my) {
    const it = it0();
    const board = it.spicy ? [] : boardList();
    const r = judgeHopTo(it, G.chalk, board);
    G.busy = true; setRail();
    if (r === 'right') {
      record(!G.firstWrong);
      G.litMarks = [G.chalk]; CH.push = 1;
      sfx.good({ streak: Math.min(5, G.log.filter((x) => x.first).length) }); hitStop(50);
      const p = plot(board);
      const line = it.want === 'most' && p.tallest <= 1 && it.afterNoRepeat ? it.afterNoRepeat : it.after;
      if (it.spicy) { await chalkAndJump(my, G.chalk, 'own', { stay: true }); if (!ok(my)) return; }
      return finishItem(my, line);
    }
    G.firstWrong = true; G.misses++;
    notYetFx();
    if (r === 'ladder') {
      const p = plot(board);
      await ladderGag(my, G.chalk, p.longest);
      if (!ok(my)) return;
      say(two(L('longestOff'), LINES.upOrAlong), 'thinking');
    } else {
      say(L(r === 'mostOff' ? 'mostOff' : r === 'longestOff' ? 'longestOff' : 'hopOff'), 'puzzled');
      if (!it.spicy) dropLines();
    }
    await kit.after(rm() ? 500 : 1200);
    if (!ok(my)) return;
    G.busy = false; setRail();
    if (G.misses >= 2 && !G.noHints) autoHint();
    flushQueue();
  }
  async function critiqueItem(my) {
    const it = it0();
    G.phase = 'card'; setRail();
    const p = plot(boardList());
    tellStory(it.story, 'sly');
    G.hl = new Set(G.xs.filter((x) => x.e === p.most[0]));
    await kit.after(rm() ? 900 : 2600);
    if (!ok(my)) return;
    G.hl = null;
    const first = await cardLoop(my, { kicker: "PIP'S OLD BOARD", ask: it.ask, choices: it.choices, answer: it.answer, kind: 'critique' }, async (k) => {
      if (k === 0) { await ladderGag(my, p.most[0], p.longest); if (!ok(my)) return; say(two(L('longestOff'), LINES.upOrAlong), 'thinking'); }
      else { say(LINES.upOrAlong, 'thinking'); dropLines(); }
      await kit.after(rm() ? 400 : 1400);
    });
    if (first == null) return;
    record(first);
    sfx.good({ streak: 2 }); G.litMarks = [p.longest];
    finishItem(my);
  }
  async function eraseItem(my) {
    const it = it0();
    G.phase = 'card'; setRail();
    const p = plot(boardList());
    G.erased = [];
    for (let e = p.shortest; e <= p.longest; e++) if (!p.counts.has(e)) G.erased.push(e);
    // Static scurries out and rubs the empty marks off; the line closes up like a zipper
    say(it.story, 'surprised');
    stat.setMood('happy'); SP.busy = true;
    for (const e of G.erased) {
      await kit.tween(SP, { x: xOf(e), y: SAND_Y - 0.25, z: PIP_Z + 0.3 }, rm() ? 60 : 500, 'inOut');
      if (!ok(my)) return;
      stat.hop(0.5, 240); sErase(); cap('static', 900);
      await kit.after(rm() ? 100 : 420);
    }
    if (!ok(my)) return;
    await kit.tween(G, { zip: 1 }, rm() ? 60 : 700, 'inOut');
    if (!ok(my)) return;
    kit.tween(SP, { x: SP.home[0], y: SP.home[1], z: SP.home[2] }, rm() ? 60 : 600, 'inOut').then(() => { SP.busy = false; });
    await kit.after(rm() ? 300 : 900);
    if (!ok(my)) return;
    const first = await cardLoop(my, { kicker: "PIP'S OLD BOARD", ask: it.ask, choices: it.choices, answer: it.answer, kind: 'card' }, async () => {
      // Pip tries to land on 6/8 and finds nowhere to stand
      say(LINES.pipNowhere, 'surprised');
      const e = G.erased[0];
      await pipJump(e, my);
      if (!ok(my)) return;
      pip.setMood('surprised'); PIP.y -= 0.5;
      await kit.after(rm() ? 400 : 1100);
      if (!ok(my)) return;
      pip.setMood('puzzled');
      say(fill(LINES.eraseOff, { name: nm(e) }), 'puzzled');
      pipHome();
    });
    if (first == null) return;
    record(first);
    // the marks pop back: every eighth keeps its place
    sfx.play('pop', { size: 1.2 });
    await kit.tween(G, { zip: 0 }, rm() ? 60 : 600, 'out');
    if (!ok(my)) return;
    sfx.good({ streak: 2 }); G.litMarks = G.erased.slice();
    G.erased = [];
    finishItem(my);
  }
  function gapStart(my) {
    const it = it0();
    G.phase = 'line'; G.planted = null; G.hops = 0;
    const kick = it.board === 'pip' ? "PIP'S OLD BOARD" : it.board === 'meet' ? 'THE BIG MEET' : 'HOW MUCH FARTHER?';
    tellStory(it.story, it.twist === 'tinyX' ? 'surprised' : 'happy');
    setQ({ kicker: kick, ask: it.ask });
    if (S.lean && !/plant/i.test(it.story || '')) say(LINES.plantFirst, 'happy');          // lean: the step, in Tally's words (queued after the story); the X key says PLANT
    if (it.twist === 'tinyX') { const t = G.xs.find((x) => x.kind === 'tiny'); if (t) { t.wob = true; kit.after(900, () => { t.wob = false; }); } }   // it wobbles: still there
    renderFlag(); setRail();
    void my;
  }
  async function gapX(my) {
    const it = it0();
    if (G.planted == null) {
      if (judgePlant(it, G.chalk)) {
        G.planted = G.chalk; G.hops = 0; G.barT = [];
        sPlant(); CH.push = 1; pegPin.inner.textContent = 'START'; pegPin.show(true);
        say(fill(LINES.planted, { name: nm(G.chalk) }), 'happy');
        renderFlag(); setRail();
        return;
      }
      G.firstWrong = true; G.misses++;
      notYetFx(); say(S.lean ? `Open circuit! ${LINES.plantFirst}` : `${L('gapOff')} ${LINES.plantFirst}`, 'puzzled');
      if (G.misses >= 2 && !G.noHints) autoHint();
      return;
    }
    const r = judgeGap(it, G.planted, G.chalk, G.hops, boardList());
    G.busy = true; setRail();
    if (r === 'right') {
      record(!G.firstWrong);
      sfx.good({ streak: Math.min(5, G.log.filter((x) => x.first).length) }); hitStop(50);
      G.litMarks = [G.planted, G.chalk];
      await printEquation(my, it.equation || `${nm(Math.max(G.planted, G.chalk))} − ${nm(Math.min(G.planted, G.chalk))} = ${nm(it.answerEighths)}`);
      if (!ok(my)) return;
      return finishItem(my);
    }
    G.firstWrong = true; G.misses++;
    notYetFx();
    say(L(r === 'gapStack' ? 'gapStack' : 'gapOff'), 'puzzled');
    const from = G.planted, to = G.chalk;
    await hopsAloud(my, from, to);
    if (!ok(my)) return;
    G.chalk = G.planted; G.hops = 0; G.barT = []; renderFlag();
    G.busy = false; setRail();
    if (G.misses >= 2 && !G.noHints) autoHint();
    flushQueue();
  }
  async function printEquation(my, eq) {
    // the equation prints on the tape, letter by letter, with type ticks
    const lo = Math.min(G.planted == null ? G.chalk : G.planted, G.chalk), hi = Math.max(G.planted == null ? G.chalk : G.planted, G.chalk);
    G.eqX = (xOf(lo) + xOf(hi)) / 2; G.eqShown = true;
    flagPin.show(false); eqPin.show(true);
    const text = String(eq);
    if (rm()) { eqPin.set(fracify(text), true); return; }
    const words = text.split(' ');
    for (let i = 1; i <= words.length; i++) {
      if (!ok(my)) return;
      eqPin.set(fracify(words.slice(0, i).join(' ')), true);
      if (i % 2) sType();
      await kit.after(90);
    }
  }
  async function sumStart(my) {
    const it = it0();
    G.phase = 'busy'; setRail();
    await setExt(true);
    if (!ok(my)) return;
    if (it.predict) {
      G.phase = 'card'; setRail();
      const first = await cardLoop(my, { kicker: 'END TO END', story: it.story, ask: it.predict.ask, choices: it.predict.choices, answer: it.predict.answer, kind: 'predict' }, async (k) => {
        if (/\/16\b/.test(it.predict.choices[k])) { say(L('sumSixteenths'), 'puzzled'); await sixteenthsGag(my, it.answerEighths); }
        else { say(L('predictSurprise'), 'puzzled'); await kit.after(rm() ? 300 : 900); }
      });
      if (first == null) return;
      record(first);
      say(L(first ? 'predictRight' : 'predictSurprise'), 'happy');
      sfx.good({ streak: 1 });
    }
    const start0 = it.startEighths || 0;
    G.chalk = start0; CH.x = start0; G.planted = start0; G.hops = 0; G.barT = []; G.partCols = null;
    pegPin.inner.textContent = start0 ? `START ${nm(start0)}` : 'START'; pegPin.show(!!start0);
    if (!it.predict) tellStory(it.story);
    setQ({ kicker: 'END TO END', ask: it.prompt || it.ask });
    G.phase = 'line'; renderFlag(); setRail();
  }
  async function sumX(my) {
    const it = it0();
    const r = judgeSum(it, G.chalk);
    G.busy = true; setRail();
    if (r === 'right') {
      if (!it.predict) record(!G.firstWrong);
      G.partCols = it.parts.slice();
      sfx.good({ streak: Math.min(5, G.log.filter((x) => x.first).length) }); hitStop(50);
      G.litMarks = [G.chalk];
      const n = G.chalk, whole = Math.floor(n / P), rest = n % P;
      if (n > P && rest) say(L('mixed', { n, whole, rest, name: nm(n) }), 'proud');
      await printEquation(my, it.equation || `${nm(n)}`);
      if (!ok(my)) return;
      await kit.after(rm() ? 300 : 1600);
      if (!ok(my)) return;
      return finishItem(my, it.after);
    }
    G.firstWrong = true; G.misses++;
    notYetFx();
    say(L('sumOff'), 'puzzled');
    const start0 = it.startEighths || 0;
    await hopsAloud(my, start0, G.chalk);
    if (!ok(my)) return;
    G.chalk = start0; G.hops = 0; G.barT = []; renderFlag();
    G.busy = false; setRail();
    if (G.misses >= 2 && !G.noHints) autoHint();
    flushQueue();
  }
  function buildStart(my) {
    const it = it0(), b = boards[it.board] || {};
    G.tags = (b.list || []).map((s, i) => ({ s, e: (b.eighths || [])[i], used: false }));
    G.tagRefused = false;
    G.phase = 'line';
    tellStory(it.story);
    setQ({ kicker: "THE JUDGE'S LIST", ask: it.prompt, tags: G.tags });
    renderFlag(); setRail();
    void my;
  }
  async function buildX(my) {
    const it = it0();
    const left = G.tags.filter((t) => !t.used).map((t) => t.e);
    const r = judgeBuild(left, G.chalk);
    G.busy = true; setRail();
    if (r === 'right') {
      const k = G.tags.findIndex((t) => !t.used && t.e === G.chalk);
      G.tags[k].used = true;
      setQ(Object.assign({}, G.q, { tags: G.tags, newTag: k, anim: false }));
      await chalkAndJump(my, G.chalk, 'old');
      if (!ok(my)) return;
      const n = G.tags.filter((t) => !t.used).length;
      if (n) { say(L('buildLeft', { n }), 'happy'); G.busy = false; setRail(); flushQueue(); return; }
      record(!G.tagRefused);
      const b = boards[it.board] || {};
      if (b.tiny != null) {
        say(it.after, 'proud');
        await kit.after(rm() ? 600 : 2000);
        if (!ok(my)) return;
        addX(b.tiny, 'tiny', { from: 'drop' }); sTiny();
        G.boardKey = 'meet-build';
        tally.squash(0.2); setMood('thinking', 3); say(LINES.tiny, 'thinking');
        stat.look && stat.look(-1);
        await kit.after(rm() ? 900 : 2400);
        if (!ok(my)) return;
        return finishItem(my, it.after, { great: true });
      }
      return finishItem(my, it.after, { great: true });
    }
    // Pip jumps there anyway, lands, looks at the list, scratches the helmet; the X does not stick
    G.tagRefused = true; G.firstWrong = true; G.misses++;
    await chalkAndJump(my, G.chalk, 'old', { stick: false });
    if (!ok(my)) return;
    notYetFx();
    say(L('buildOff'), 'puzzled');
    await kit.after(rm() ? 600 : 1300);
    if (!ok(my)) return;
    pip.setMood('happy'); pipHome();
    G.busy = false; setRail();
    if (G.misses >= 2 && !G.noHints) autoHint();
    flushQueue();
  }

  // ── input ──
  function canAct() { return !S.cardOpen && !kit.cards.open && alive; }
  function onKey(key) {
    if (!canAct()) return;
    if (G.choice) { choiceKey(key); return; }
    const ph = G.phase;
    const live = ph === 'line' || ph === 'toy';
    if (!live || G.busy) { if (G.busy && live && G.queue.length < 3) G.queue.push(key); else if (!live) sfx.play('tick', { gain: 0.5 }); return; }
    G.idle = 0;
    const it = it0();
    if (it.guided && ph === 'line' && it.type === 'sum') { const want = wantKey(); if (want && key !== want) { nope(key, want); return; } }
    if (key === 'left' || key === 'right') return move(key === 'right' ? 1 : -1);
    if (key === 'space') return act();
  }
  function nope(key, want) {
    tally.squash(0.15);
    S.notYet(key, { right: want || undefined });
    say(S.lean ? LINES.nopeLean : `Not yet! Next: ${({ left: '◀ BACK', right: 'HOP ▶', space: 'X' })[want] || 'the glowing pad'}.`, 'puzzled');
  }
  function move(dir) {
    const it = it0(), n = G.chalk + dir;
    if (G.phase === 'toy') G.toyPresses++;
    if (n < 0 || n > maxE()) {
      sEdge(); CH.lean = dir * 0.22;
      if (!G.edgeSaid || kit.time - G.edgeSaid > 4) { G.edgeSaid = kit.time; say(L('edge') || LINES.edgeEnd, 'amused'); }
      guideGlow(); return;
    }
    G.chalk = n; CH.sq = 1;
    sHop(n, dir < 0);
    const anchored = G.planted != null && (it.type === 'gap' || it.type === 'sum');
    if (anchored) {
      const before = G.hops;
      G.hops = Math.abs(n - G.planted);
      if (it.type === 'gap') sTape(G.hops);
      if (G.hops > before && G.hops % P === 0) { sWhole(); G.barT[G.hops / P - 1] = S.time; }
      if (it.type === 'sum' && it.parts && it.parts.length > 1) {
        let acc = it.startEighths || 0;
        for (let k = 0; k < it.parts.length - 1; k++) { acc += it.parts[k]; if (n === acc && G.partSaid <= k && dir > 0) { G.partSaid = k + 1; say(fill(LINES.sumGo, { name: nm(n), m: it.parts[k + 1] }), 'happy'); } }
      }
    } else G.arcs.push({ e: Math.min(n, n - dir), t0: S.time });
    if (G.phase === 'line' && it.type === 'record' && n === TOP && !G.pastSaid) { G.pastSaid = true; say(L('past'), 'amused'); }
    renderFlag(true);
    if (kit.settings.readAloud) { try { sfx.say(spoken(n)); } catch (_) { /* no speech */ } }
    hud.describe(nm(n));
    guideGlow(); flushQueue();
  }
  function act() {
    const it = it0(), my = run;
    if (G.phase === 'toy') {
      G.toyPresses++; G.busy = true;
      chalkAndJump(my, G.chalk, 'toy').then(() => { if (ok(my)) { G.busy = false; guideGlow(); flushQueue(); } });
      return;
    }
    if (it.type === 'record') return recordX(my);
    if (it.type === 'hopTo') return hopToX(my);
    if (it.type === 'gap') return gapX(my);
    if (it.type === 'sum') return sumX(my);
    if (it.type === 'build') return buildX(my);
  }
  function flushQueue() {
    if (G.busy || !G.queue.length) return;
    const k = G.queue.shift();
    kit.after(30, () => onKey(k));
  }
  const offs = [];
  for (const k of ['left', 'right', 'space']) offs.push(keys.on(k, () => onKey(k)));
  offs.push(keys.on('f', () => onHint()));
  // the down/up/click pads do nothing here; they answer so a stray press is never silent
  for (const k of ['up', 'down', 'click']) offs.push(keys.on(k, () => { if (canAct() && !G.choice) sfx.play('tick', { gain: 0.4 }); }));

  // ── the next right key (guided glow, hint, bot) ──
  function targetFor() {
    const it = it0();
    if (it.type === 'sum') return it.answerEighths;
    if (it.type === 'gap') return G.planted == null ? it.fromEighths : (G.planted === it.fromEighths ? it.toEighths : it.fromEighths);
    if (it.type === 'hopTo') { const p = plot(boardList()); return it.want === 'most' ? p.most[0] : it.want === 'longest' ? p.longest : it.answerEighths; }
    if (it.type === 'build') { const t = G.tags.find((x) => !x.used); return t ? t.e : null; }
    return null;
  }
  function wantKey() {
    const t = targetFor();
    if (t == null) return null;
    return G.chalk < t ? 'right' : G.chalk > t ? 'left' : 'space';
  }

  // ── hints (F): Static's four rungs ──
  const ladderKey = () => ({ record: 'record', hopTo: 'read', critique: 'read', count: 'count', card: 'count', gap: 'gap', sum: 'sum', build: 'build' })[it0().type] || 'record';
  function autoHint() { if (G.rung < 1) { G.rung = 1; G.rungAt = kit.time; G.usedHint = true; staticPoint(); } }
  async function staticPoint() {
    const it = it0(); if (!it || SP.busy) return;
    const lad = hintsCfg[ladderKey()] || [];
    if (lad[0]) hud.caption(lad[0].replace(/[()]/g, ''), 2800);
    if (kit.settings.readAloud && G.lastSay) sfx.say(G.lastSay);
    SP.busy = true; G.usedHint = true;
    stat.setMood('surprised'); sfx.play('staticZap', { gain: 0.6 }); cap('static', 900);
    staticSay(['Psst! Look here!', 'Watch me!', 'Over here!'][G.rung % 3], 2200);
    const p = plot(boardList());
    const tx = it.type === 'record' ? 2.5 : it.type === 'gap' ? it.fromEighths : (it.type === 'hopTo' || it.type === 'critique') && p.longest != null ? p.longest : it.type === 'sum' ? (it.startEighths || 0) : p.shortest != null ? p.shortest : 4;
    if ((it.type === 'hopTo' || it.type === 'critique') && p.tallest > 1) {
      await kit.tween(SP, { x: xOf(p.most[0]), y: SAND_Y - 0.25, z: PIP_Z + 0.3 }, rm() ? 80 : 520, 'out');
      for (let k = 0; k < 2; k++) { stat.hop(0.5, 240); await kit.after(300); }
    }
    await kit.tween(SP, { x: xOf(tx), y: SAND_Y - 0.25, z: PIP_Z + 0.3 }, rm() ? 80 : 620, 'out');
    for (let k = 0; k < 3; k++) { stat.hop(0.7, 260); await kit.after(320); }
    await kit.tween(SP, { x: SP.home[0], y: SP.home[1], z: SP.home[2] }, rm() ? 80 : 560, 'inOut');
    SP.busy = false;
    stat.setMood('happy');
  }
  function onHint() {
    if (!canAct()) return;
    const ph = G.phase;
    if (ph === 'toy') { say(S.lean ? LINES.toyHint : 'Try every pad: HOP, BACK and X!', 'happy'); return; }
    if (!G.item || !(ph === 'line' || G.choice)) return;
    if (G.noHints) { staticSay('This one is all yours!', 2000); return; }
    if (G.rung > 0 && kit.time - G.rungAt < 3) { stat.squash(0.3); staticSay('Wait for it…', 1200); return; }
    const lad = hintsCfg[ladderKey()] || [];
    G.usedHint = true;
    sfx.play('hint', { gain: 0.6 });
    if (G.rung >= 4) { staticSay(lad[3] || '', 3500); return; }
    G.rung++; G.rungAt = kit.time;
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(lad[1] || '', 6000);
    else if (G.rung === 3) showInsetLines(lad[2] || '');
    else { staticSay(lad[3] || '', 5000); staticNarrows(); }
  }
  async function staticNarrows() {
    // rung 4: Static does one step and you finish; the next item is done alone
    const it = it0(), my = run;
    G.noHintsNext = true;
    await kit.after(600);
    if (!ok(my) || G.item !== it) return;
    stat.hop(1.0);
    const Pc = G.choice;
    if (Pc) {
      const wrongs = Array.from({ length: Pc.n }, (_, k) => k).filter((k) => k !== Pc.answer && !Pc.gone.has(k) && Pc.answer >= 0);
      if (wrongs.length) { const x = wrongs[0]; Pc.gone.add(x); Pc.box.querySelectorAll('.jp-tile')[x].classList.add('is-gone'); if (Pc.sel === x) choiceKey('right'); sfx.play('whooshDown', { dur: 0.3 }); sfx.play('staticGiggle', { gain: 0.6 }); }
      return;
    }
    if (G.phase !== 'line' || G.busy) return;
    if (it.type === 'hopTo') { const t = targetFor(); const other = boardList().find((e) => e !== t); G.litMarks = [t, other != null ? other : t].sort((a, b) => a - b); sfx.play('spark', { gain: 0.5 }); }
    else if (it.type === 'gap' && G.planted == null) { G.chalk = it.fromEighths; G.planted = it.fromEighths; G.hops = 0; sPlant(); pegPin.inner.textContent = 'START'; pegPin.show(true); renderFlag(); setRail(); }
    else if (it.type === 'sum') { G.chalk = (it.startEighths || 0) + it.parts[0]; G.hops = it.parts[0]; G.partSaid = 1; sHop(G.chalk); renderFlag(); say(fill(LINES.sumGo, { name: nm(G.chalk), m: it.parts[1] || 0 }), 'happy'); }
    else if (it.type === 'build') { const t = targetFor(); if (t != null) { G.chalk = t; sHop(t); renderFlag(); } }
    guideGlow();
  }

  // ── remix: change one thing, six new jumps in yellow, two questions about both boards ──
  async function remixStart(my) {
    hud.title(`${qTitle} · ${LINES.remixTitle}`);
    hud.level(1, 1);
    const saved = sget('myBoard', []);
    G.own = Array.isArray(saved) && saved.length >= 3 ? saved.slice(0, JC.count) : SAMPLE.slice();
    G.remixSecond = []; G.remixN = 0;
    counters();
    setBoard(G.own, 'own', 'remix-own', { recap: true, gap: 0.1, force: true });
    G.phase = 'card'; setRail();
    const boardsSaved = sget(remixCfg.saveKey, []);
    await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: LINES.remixTitle, lines: [remixCfg.ask || 'Change one thing. Jump six more times.',
      { text: Array.isArray(boardsSaved) && boardsSaved.length ? `Saved boards: ${boardsSaved.length}. The game saves boards, never people.` : 'The game saves boards, never people.', small: true }],
    keys: [{ key: 'space', label: 'CHANGE ONE THING', primary: true }] });
    if (!ok(my)) return;
    const k = await choose({ kicker: 'REMIX', ask: 'What did your crew change?', choices: ['A different cap', 'The other hand', 'A paper landing strip', 'Something else'], answer: -1, kind: 'change' });
    if (!ok(my)) return;
    G.remixChange = ['a different cap', 'the other hand', 'a paper landing strip', 'something else'][k];
    say('Thanks! New jumps are yellow rings on the same line.', 'happy');
    G.list = [{ type: 'record', jumps: 6, scored: false, prompt: 'Push the cap. Measure it. Chalk its X.', after: 'Six new jumps. Two sets on one line.' }];
    G.ii = 0; G.li = 0; G.remixStep = 0;
    itemStart(my, { def: G.list[0] });
  }
  async function remixNext(my) {
    G.remixStep = (G.remixStep || 0) + 1;
    if (G.remixStep === 1) {
      // question 1: which set had the longer longest jump?
      const a = plot(G.own).longest, b = plot(G.remixSecond).longest;
      const ans = a > b ? 0 : b > a ? 1 : 2;
      G.item = { type: 'remixQ', li: 0, ii: 1, id: 'remix-1' };
      G.phase = 'card'; setRail();
      const first = await cardLoop(my, { kicker: 'THE JUDGE ASKS', ask: 'Which set had the longer longest jump?', choices: ['The orange set', 'The yellow set', 'They are the same length'], answer: ans, kind: 'remixQ' }, async () => {
        say(two(L('longestOff'), LINES.upOrAlong), 'puzzled'); dropLines(); await kit.after(rm() ? 400 : 1600);
      });
      if (first == null) return;
      sfx.good({ streak: 2 });
      if (a === b) return remixDone(my, `Both longest jumps were ${nm(a)}. Same spot!`);
      say(`The ${a > b ? 'orange' : 'yellow'} set went farther. By how much?`, 'happy');
      await kit.after(rm() ? 600 : 1500);
      if (!ok(my)) return;
      const lo = Math.min(a, b), hi = Math.max(a, b);
      const def = { type: 'gap', scored: false, fromEighths: lo, toEighths: hi, answerEighths: hi - lo, story: 'Plant the chalk on the shorter longest jump.', ask: 'How much farther did that set jump?',
        equation: `${nm(hi)} − ${nm(lo)} = ${nm(hi - lo)}`, after: `${hi - lo} hops: ${nm(hi - lo)} farther.` };
      return itemStart(my, { def });
    }
    return remixDone(my);
  }
  async function remixDone(my, line) {
    const saved = (Array.isArray(sget(remixCfg.saveKey, [])) ? sget(remixCfg.saveKey, []) : []).slice();
    saved.unshift({ change: G.remixChange, first: G.own.slice(), second: G.remixSecond.slice() });
    sset(remixCfg.saveKey, saved.slice(0, remixCfg.maxSaved || 5));
    if (line) { say(line, 'proud'); await kit.after(rm() ? 600 : 1800); if (!ok(my)) return; }
    if (!G.completed) { G.completed = true; ctx.progress(1, 'a remix board was saved'); ctx.complete({ stars: 3, score: 1, data: { remix: true, change: G.remixChange } }); }
    G.phase = 'card'; setRail();
    const k = await S.card({ kind: 'remixNext', kicker: 'REMIX', title: 'Two boards, one line', lines: [`You changed: ${G.remixChange}. Compare the orange and the yellow Xs.`, { text: 'Swap jobs, change something else, and jump again.', small: true }],
      keys: [{ key: 'space', label: 'AGAIN', primary: true }] });
    if (!ok(my)) return;
    void k;
    sset('myBoard', G.own.slice());
    remixStart(my);
  }

  // ── per frame ──
  S.onFrame((dt, t) => {
    applyExt();
    writeTicks(t);
    writeXs(t);
    writeArcs(t);
    writeDashes(t);
    writeChalk(dt, t);
    writePip(dt);
    if (S.lean) { boardSign(); keepIn(tBalPin, 16); keepIn(sBubblePin, sbub.offsetWidth / 2 - 44); }
    // the board's happy hop at a level clear
    const bh = G.boardHop != null ? t - G.boardHop : 9;
    face.position.y = bh < 0.45 && !rm() ? Math.sin((bh / 0.45) * Math.PI) * 0.2 : 0;
    // Tally sways and counts under her breath at idle; Static fidgets under the ramp
    tally.obj.position.x = TA[0] + (rm() ? 0 : Math.sin(t * 0.7) * 0.25);
    tally.obj.material.rotation = rm() ? 0 : Math.sin(t * 1.6) * 0.03;
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) tally.setMood('happy'); }
    judgeFlag.rotation.y = rm() ? 0 : Math.sin(t * 2.2) * 0.25;
    stat.obj.position.x = SP.x; stat.obj.position.z = SP.z; stat.y0 = SP.y + (SP.busy || rm() ? 0 : Math.max(0, Math.sin(t * 1.1)) * 0.18);
    // idle: Static points by itself after 20 s (rung 1)
    const it = G.item;
    const idleOk = (G.phase === 'line' || !!G.choice) && it && !it.guided && it.type !== 'record' && !G.noHints && !S.cardOpen && !G.busy && !isRemix && (!G.choice || G.choice.answer >= 0);
    if (idleOk) {
      G.idle += dt;
      if (G.idle > 20 * ts()) { G.idle = 0; autoHint(); }
    }
    // easy input: hold HOP or BACK to walk, one eighth every 0.6 s
    if (kit.settings && kit.settings.easyInput && (G.phase === 'line' || G.phase === 'toy') && !G.choice && !G.busy && canAct()) {
      for (const k2 of ['left', 'right']) {
        if (keys.isDown(k2)) { G.holdT[k2] += dt / ts(); if (G.holdT[k2] >= 0.6) { G.holdT[k2] = 0; move(k2 === 'right' ? 1 : -1); } }
        else G.holdT[k2] = 0;
      }
    }
    if (G.phase === 'toy') {
      G.toyT += dt / ts();
      const sec = (it && it.seconds) || 15;
      if (!G.busy && ((G.toyT >= sec && G.toyPresses >= 4) || G.toyT >= sec + 10) && (S.settled(1500) || G.toyT > sec + 25)) { G.phase = 'card'; endToy(); }
    }
    pit.updateMatrixWorld(true);
  });

  // ── test hooks ──
  const hooks = {
    state() {
      const it = G.item;
      return { level: G.li + 1, item: G.ii, id: it && it.id, type: it && it.type, phase: G.phase, busy: G.busy, chalk: G.chalk, planted: G.planted, hops: G.hops,
        own: G.own.slice(), board: boardList(), firstTry: G.log.filter((r) => r.first).length, ext: G.ext, completed: G.completed, mode: ctx.mode,
        choice: G.choice ? { kind: G.choice.kind, sel: G.choice.sel, answer: G.choice.answer } : null,
        card: S.cardKind || (kit.cards.open ? kit.cards.current : null), played: G.list.length, stats: S.stats() };
    },
    get level() { return G.li + 1; },
    win() {
      run++; S.closeCard(); kit.cards.close(); if (G.choice) G.choice.done(0);
      const sl = slots(); G.log = [];
      if (!G.own.length) G.own = SAMPLE.slice();
      for (let k = 0; k < sl.scored; k++) G.log.push({ li: 5, id: 'w' + k, first: true, star3: k < sl.star3 });
      G.completed = false; G.busy = false;
      if (isRemix) { G.completed = true; ctx.progress(1, 'win'); ctx.complete({ stars: 3, score: 1, data: { remix: true } }); return; }
      finish();
    },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const press = async (k) => { await keys.press(k, 40); await kit.after(45); };
      let toyK = 0;
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 200, 40); continue; }
        if (G.choice) { const Pc = G.choice; const want = botChoice(Pc); await press(Pc.sel === want ? 'space' : 'right'); continue; }
        if (G.phase === 'toy') { if (G.toyPresses >= 7) { await kit.after(200); continue; } if (G.busy) { await kit.after(60); continue; } await press(['right', 'right', 'right', 'space', 'right', 'left', 'space'][toyK++ % 7]); await kit.after(260); continue; }
        if (G.busy || G.phase !== 'line') { await kit.after(60); continue; }
        const k = botKey();
        if (!k) { await kit.after(80); continue; }
        await press(k);
        await kit.after(30);
      }
      return G.completed;
    },
  };
  function botChoice(Pc) {
    const it = it0();
    if (Pc.kind === 'observe' || Pc.kind === 'change') return 1 % Pc.n;
    if (Pc.kind === 'keep') return 0;
    // one deliberate miss: the tops-and-bottoms predict in level 5, so the sixteenths path runs
    if (Pc.kind === 'predict' && G.li === 4 && !G.botMiss[G.li] && it.predict) {
      const w = it.predict.choices.findIndex((c, k) => /\/16\b/.test(c) && !Pc.gone.has(k));
      if (w >= 0) { if (Pc.sel === w) G.botMiss[G.li] = true; return w; }
    }
    return Pc.answer;
  }
  function botKey() {
    const it = it0();
    let t = null;
    if (it.type === 'record') t = isRemix ? BOT_REMIX[G.remixSecond.length % BOT_REMIX.length] : BOT_JUMPS[G.own.length % BOT_JUMPS.length];
    else if (it.type === 'hopTo' && it.want === 'longest' && !G.botMiss[G.li] && !it.guided && levels.length > 2) {
      const p = plot(boardList());
      if (p.tallest > 1 && p.most[0] !== p.longest) { t = p.most[0]; if (G.chalk === t) { G.botMiss[G.li] = true; return 'space'; } }
    } else if (it.type === 'build' && !G.botMiss[G.li]) {
      const used = new Set(G.tags.map((x) => x.e)); let off = 7; while (used.has(off)) off++;
      t = off; if (G.chalk === t) { G.botMiss[G.li] = true; return 'space'; }
    }
    if (t == null) t = targetFor();
    if (t == null) return null;
    return G.chalk < t ? 'right' : G.chalk > t ? 'left' : 'space';
  }

  window.__game = hooks;
  start();

  return {
    destroy() {
      alive = false; run++;
      for (const off of offs) off();
      hideInset();
      if (kit.el) kit.el.classList.remove('jp-on');
      try { arcGeo.dispose(); } catch (_) { /* gone */ }
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() {},
    resume() { if (G.lastSay && kit.settings.readAloud && G.phase !== 'done') sfx.say(G.lastSay); },
  };
}
