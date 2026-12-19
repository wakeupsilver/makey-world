// MAKEY MAKEY WORLD — play/games/blink-timer.js  ·  "Blink Timer" (math-08; 4.NF.C.5, 4.NF.C.6, 4.NF.C.7)
// Spec: docs/curriculum/games/blink-timer.md. Content: web/data/quests/math-08.json → play.config.
// Look: docs/design/07 (2.5D toybox in a bezel) on the shared stage, play/kit/stage25d.js, clip palette of docs/design/08,
// inside the orange math bezel. Built lean-first (docs/design/11 + 12): one instruction line, keys under the game,
// ONE talk balloon (Tally's), everything else lives on an object in the scene.
//
// The model: the start gate at Angle Park from the side. A white rail is ONE SECOND long, with a post at every tenth.
// The start lamp lights, a lime spark runs along the rail at one rail per second, and the child's slap stops it: a time
// is a spot on the rail. The spark fizzles, the big timer shows the number (0.38), and the child finds its home again:
// HOP by tenths, ZOOM (a real magnification of one tenth into ten hundredths, with the whole rail kept small above),
// HOP by hundredths, lock. A flag on the lantern counts in pieces ("3 tenths and 8 hundredths").
// Duels are races the child bets on: pick a time card, RACE, and two bars grow along the rail at one speed, hundredth
// by hundredth inside the zoomed tenth. The smaller one stops first and eats a taco while the other keeps going.
// A wrong answer plays out on the rail (the lantern goes where the answer says); nothing is a popup.
//
// Pure, DOM-free functions are exported for Node tests: fmt, parse, parts, threeNames, words, say, roundTime, classify,
// step, judgePlace, judgeSum, judgeDuel, judgeHopTo, judgeBuild, makeNames, compare, tones, starsFor, selfTest
//   node -e "import('./web/play/games/blink-timer.js').then(m=>console.log(m.selfTest(JSON.parse(require('fs').readFileSync('web/data/quests/math-08.json')).play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';

export const meta = {
  id: 'blink-timer', title: 'Blink Timer', pathway: 'math',
  controls: ['left', 'right', 'up', 'space'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure core ───────────────────────────────────────────
// Positions on the rail are whole THOUSANDTHS of a second inside the game (`pos`), so one zoom more never needs a
// fraction. Everything a child or a test sees is in hundredths (`h`), as the spec says.

/** 38 → '0.38', 40 → '0.4', 9 → '0.09', 125 → '1.25', 100 → '1'. */
export const fmt = (h) => (Math.round(h) / 100).toFixed(2).replace(/0$/, '').replace(/\.0$/, '').replace(/\.$/, '');
/** thousandths → text: 385 → '0.385', 380 → '0.38'. */
export const fmtM = (m) => (m % 10 === 0 ? fmt(m / 10) : (m / 1000).toFixed(3));
/** '0.4' → 40 (hundredths). */
export const parse = (s) => Math.round(parseFloat(String(s)) * 100);
export const parts = (h) => ({ tenths: Math.floor(Math.round(h) / 10), rest: Math.round(h) % 10 });
/** The three names of a spot: 38 → ['38/100', '3/10 + 8/100', '0.38']; 40 → ['4/10', '40/100', '0.4']. */
export function threeNames(h) {
  const { tenths, rest } = parts(h);
  return rest === 0 ? [`${tenths}/10`, `${h}/100`, fmt(h)] : [`${h}/100`, `${tenths}/10 + ${rest}/100`, fmt(h)];
}
const pl = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`;
/** The flag's words: pieces, never digits. 38 → '3 tenths and 8 hundredths', 30 → '3 tenths', 7 → '0 tenths and 7 hundredths'. */
export function words(h) {
  const n = Math.round(h), w = Math.floor(n / 100), t = Math.floor(n / 10) % 10, r = n % 10;
  const out = [];
  if (w) out.push(pl(w, 'whole'));
  if (!w || t || r) out.push(pl(t, 'tenth'));
  if (r) out.push(pl(r, 'hundredth'));
  return out.length > 1 ? `${out.slice(0, -1).join(', ')} and ${out[out.length - 1]}` : out[0];
}
export const wordsM = (m) => words(Math.floor(m / 10)) + (m % 10 ? ` and ${pl(m % 10, 'thousandth')}` : '');
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const num = (n) => (n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '') : `one hundred${n % 100 ? ' ' + num(n % 100) : ''}`);
/** Read it right: 38 → 'thirty-eight hundredths', 40 → 'four tenths'. Never "point thirty-eight". */
export function say(h) {
  const n = Math.round(h);
  if (n % 10 === 0 && n < 100) return `${num(n / 10)} tenth${n === 10 ? '' : 's'}`;
  return `${num(n)} hundredth${n === 1 ? '' : 's'}`;
}
/** 38 → 'zero point three eight'. */
export const sayDigits = (h) => fmt(h).split('').map((c) => (c === '.' ? 'point' : ONES[Number(c)])).join(' ');

export const roundTime = (ms) => Math.round(ms / 10);
/** A tap, judged only as "can it go on the rail": tooSoon | tooLong | grew (1 second or more) | ok. */
export function classify(ms, cfg = {}) {
  if (ms < (cfg.tooSoonUnder == null ? 0.1 : cfg.tooSoonUnder) * 1000) return 'tooSoon';
  if (ms >= (cfg.tooLongFrom == null ? 2 : cfg.tooLongFrom) * 1000) return 'tooLong';
  return roundTime(ms) >= 100 ? 'grew' : 'ok';
}
const UNIT = [100, 10, 1];           // thousandths moved by one hop at zoom 0, 1, 2
/**
 * One press on the rail. state: { pos (thousandths), zoom 0|1|2, win (start of the zoomed window) }, key: left|right|up,
 * cfg: { max (thousandths, 1000 or 2000), zooms (deepest zoom, 1 or 2) }. Returns the next { pos, zoom, win, did }:
 * did = hop | back | hopSmall | backSmall | snap (ten small hops made one bigger piece) | slide (the window moved on)
 *     | zoomIn | zoomOut | edge.
 */
export function step(state, key, cfg = {}) {
  const max = cfg.max || 1000, zooms = cfg.zooms || 1;
  let { pos, zoom, win } = state;
  const u = UNIT[zoom], W = u * 10;
  if (key === 'up') {
    if (zoom < zooms) { zoom++; const w = UNIT[zoom] * 10; win = Math.min(Math.floor(pos / w) * w, max - w); return { pos, zoom, win, did: 'zoomIn' }; }
    return { pos, zoom: 0, win: 0, did: 'zoomOut' };
  }
  const dir = key === 'right' ? 1 : key === 'left' ? -1 : 0;
  if (!dir) return { pos, zoom, win, did: 'none' };
  const np = pos + dir * u;
  if (np < 0 || np > max) return { pos, zoom, win, did: 'edge' };
  if (zoom === 0) return { pos: np, zoom, win, did: dir > 0 ? 'hop' : 'back' };
  if (dir > 0 && pos === win + W) return { pos: np, zoom, win: win + W, did: 'slide' };
  if (dir < 0 && pos === win) return { pos: np, zoom, win: win - W, did: 'slide' };
  return { pos: np, zoom, win, did: dir > 0 ? (np === win + W ? 'snap' : 'hopSmall') : 'backSmall' };
}
const targetM = (item) => (item.zooms === 2 ? item.target : item.target * 10);
/** A lock on a `place` (or own) item: right | tenthsOnly (right tenth, never zoomed) | swapped (digits) | off. */
export function judgePlace(item, pos, zoom) {
  const tm = targetM(item);
  if (pos === tm) return 'right';
  if (zoom === 0 && tm % 100 !== 0 && pos === Math.floor(tm / 100) * 100) return 'tenthsOnly';
  if (tm % 10 === 0 && tm < 1000) { const h = tm / 10, sw = (h % 10) * 10 + Math.floor(h / 10); if (sw !== h && pos === sw * 10) return 'swapped'; }
  return 'off';
}
/** A lock on a `sum` item: right | tops (added the two tops: 3 + 8 = 11) | off. */
export function judgeSum(item, pos) {
  if (pos === item.answer * 10) return 'right';
  if (pos === (item.tenths + item.hundredths) * 10) return 'tops';
  return 'off';
}
/** A duel pick ('a' | 'b' | 'tie'): right | tie (called two names of one spot different) | longer. */
export function judgeDuel(item, pick) {
  if (pick === item.answer) return 'right';
  return item.answer === 'tie' ? 'tie' : 'longer';
}
export const judgeHopTo = (own, pos) => (own && own.length && pos === Math.min(...own) * 10 ? 'right' : 'off');
/** Which tag (hundredths) still without a home is at this spot: its index, or -1. */
export const judgeBuild = (tagsLeft, pos) => (tagsLeft || []).findIndex((h) => h * 10 === pos);
export const compare = (a, b) => (a > b ? '>' : a < b ? '<' : '=');
function rng32(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** The `names` card for an own time h: h/100 is right; h/10 and tenths-digit/hundredths-digit are the two traps. */
export function makeNames(h, seed = 1) {
  const t = Math.floor(h / 10), r = h % 10;
  const right = `${h}/100`;
  const wrong = [`${h}/10`, r === 0 ? `${t}/100` : t === 0 ? `${r}/10` : `${t}/${r}`];
  const seen = [right];
  for (let i = 0; i < wrong.length; i++) { let k = 10; while (seen.includes(wrong[i])) { wrong[i] = `${h + k}/100`; k += 10; } seen.push(wrong[i]); }
  const list = [right, ...wrong], rnd = rng32(seed * 131 + h);
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return { choices: list, answer: list.indexOf(right) };
}
const PENT = [0, 2, 4, 7, 9];
/** The hop's note (midi): one pentatonic step per tenth from D4; hundredths an octave up. */
export function tones(h, zoom = 0) {
  const k = zoom ? Math.round(h) % 10 : Math.floor(Math.round(h) / 10);
  return 62 + (zoom ? 12 : 0) + PENT[k % 5] + 12 * Math.floor(k / 5);
}
/** Stars: 1 = done; 2 = 13 of 18 scored answers first try (scaled to the answers played); 3 = also both traps, no hint. */
export function starsFor(s = {}, cfg = {}) {
  const scored = Math.max(1, s.scored || 18);
  const need = Math.max(1, Math.ceil(((cfg.twoOf || 13) / (cfg.of || 18)) * scored));
  if ((s.firstTry || 0) < need) return 1;
  return (s.trapsTotal || 0) > 0 && (s.traps || 0) >= s.trapsTotal ? 3 : 2;
}
export function fill(s, o) { return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] != null ? o[k] : m)); }
const wc = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const evalFrac = (s) => { let v = 0; for (const p of String(s).split('+')) { const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(p); if (m) v += (Number(m[1]) / Number(m[2])) * 100; else if (/^\s*[\d.]+\s*$/.test(p)) v += parseFloat(p) * 100; else return NaN; } return Math.round(v * 1000) / 1000; };

/** Content checks (spec §11). Returns { ok, errors, checked }. */
export function selfTest(config) {
  const C = config || FALLBACK;
  const errors = [], warnings = [];
  let checked = 0;
  const bad = (m) => errors.push(m);
  const chk = (cond, m) => { checked++; if (!cond) bad(m); };
  const levels = C.levels || [];
  const growsTo = ((C.rail && C.rail.growsTo) || 2) * 100;
  const std = [], all = [];
  for (const lv of levels) for (const it of lv.items || []) { all.push({ lv, it }); if (!it.extra && !it.spicy) std.push({ lv, it }); }
  chk(std.length >= 18 && std.length <= 22, `the standard run has ${std.length} items (18–22)`);
  const lim = (s, n, what) => chk(String(s || '').length <= n, `${what} is ${String(s || '').length} chars (max ${n}): "${String(s).slice(0, 40)}…"`);
  const bal = (s, what) => chk(wc(fill(s, { decimal: '0.38', hundredths: 38, tenths: 3, rest: 8, flag: '9 tenths and 9 hundredths', n: 3 })) <= 12, `${what} is over 12 words: "${s}"`);
  const NO = /\b(wrong|loser)\b|point thirty/i;
  const NO_OWN = /\b(fast|faster|slow|slower|quick|quicker|best|beat|beats|win|wins|record|good)\b/i;
  const duels = [];
  for (const { lv, it } of all) {
    const id = `L${lv.id} ${it.type}`;
    for (const k of ['story', 'ask', 'after', 'prompt', 'afterAllSame']) if (it[k] != null) { chk(!NO.test(it[k]), `${id}.${k} has a banned word`); }
    if (it.story) { lim(it.story, 120, `${id}.story`); bal(it.story, `${id}.story`); }
    if (it.ask) lim(it.ask, 80, `${id}.ask`);
    if (it.prompt) lim(it.prompt, 85, `${id}.prompt`);
    if (it.after) { lim(it.after, 120, `${id}.after`); bal(it.after, `${id}.after`); }
    if (it.choices) { chk(it.choices.length <= 3, `${id} has more than 3 choices`); it.choices.forEach((c) => lim(c, 46, `${id} choice`)); chk(it.answer >= 0 && it.answer < it.choices.length, `${id} answer index out of range`); }
    if (['own', 'names', 'hopTo'].includes(it.type)) for (const k of ['prompt', 'ask', 'after', 'afterAllSame']) if (it[k]) chk(!NO_OWN.test(it[k]), `${id}.${k} judges a child's own time: "${it[k]}"`);
    if (it.type === 'place') {
      const max = it.zooms === 2 ? growsTo * 10 : growsTo;
      chk(Number.isInteger(it.target) && it.target >= 0 && it.target <= max, `${id} target ${it.target} is off the rail`);
    }
    if (it.type === 'sum') {
      chk(it.answer === it.tenths * 10 + it.hundredths, `${id} answer ${it.answer} is not ${it.tenths} tenths + ${it.hundredths} hundredths`);
      chk(it.answer >= 0 && it.answer <= growsTo, `${id} answer is off the rail`);
      if (it.equation) { lim(it.equation, 47, `${id}.equation`); for (const p of it.equation.split('=')) chk(Math.abs(evalFrac(p) - it.answer) < 1e-6, `${id} equation part "${p.trim()}" is not ${it.answer} hundredths`); }
      if (it.predict) {
        const p = it.predict; lim(p.ask, 80, `${id}.predict.ask`); p.choices.forEach((c) => lim(c, 46, `${id} predict choice`));
        chk(p.choices.length <= 3 && p.answer >= 0 && p.answer < p.choices.length, `${id} predict answer out of range`);
        if (/^\d+\/\d+$/.test(p.choices[p.answer] || '')) chk(evalFrac(p.choices[p.answer]) === it.answer, `${id} predict answer does not name ${it.answer}/100`);
      }
    }
    if (it.type === 'duel') {
      duels.push({ it, std: !it.extra });
      chk(it.a.hundredths === parse(it.a.show) && it.b.hundredths === parse(it.b.show), `${id} hundredths do not match the shown times`);
      const want = it.a.hundredths === it.b.hundredths ? 'tie' : it.a.hundredths < it.b.hundredths ? 'a' : 'b';
      chk(it.answer === want, `${id} answer should be ${want}`);
      chk((want === 'tie') === !!it.tie, `${id} tie card and answer disagree`);
      chk(new RegExp(`${it.a.hundredths}/100`).test(it.rename || '') && new RegExp(`${it.b.hundredths}/100`).test(it.rename || ''), `${id} rename must state both in hundredths`);
      lim(it.a.who, 14, `${id} name`); lim(it.b.who, 14, `${id} name`);
    }
    if (it.type === 'sign') chk(it.choices[it.answer] === compare(parse(it.left), parse(it.right)), `${id} sign answer is not ${compare(parse(it.left), parse(it.right))}`);
    if (it.type === 'card' && it.board) {
      const b = C.boards && C.boards[it.board];
      const sorted = b ? b.hundredths.slice().sort((x, y) => x - y) : [];
      const asNums = (c) => String(c).split(',').map((x) => parse(x));
      chk(b && asNums(it.choices[it.answer]).join() === sorted.join(), `${id} order answer is not the board sorted`);
      for (const c of it.choices) chk(asNums(c).slice().sort((x, y) => x - y).join() === sorted.join(), `${id} choice "${c}" is not the same four times`);
    }
  }
  for (const k of Object.keys(C.boards || {})) {
    const b = C.boards[k];
    chk(b.list.length <= 4 && b.list.map((x) => parse(x.time)).join() === b.hundredths.join(), `board ${k}: hundredths do not match the list`);
    b.list.forEach((x) => lim(x.who, 14, `board ${k} name`));
    b.hundredths.forEach((h) => chk(Number.isInteger(h) && h >= 0 && h <= growsTo, `board ${k}: ${h} is off the rail`));
  }
  const cards = (C.timer && C.timer.cards) || [];
  chk(cards.length && cards.every((c) => Number.isInteger(c) && c >= 10 && c <= 99) && new Set(cards).size === cards.length && cards.some((c) => c % 10), 'timer.cards must be different whole hundredths 10–99, one with hundredths');
  for (const h of [38, 40, 7, 9, 50, 99, 100, 125]) { const n = makeNames(h, C.seed || 1); chk(new Set(n.choices).size === 3 && n.choices[n.answer] === `${h}/100`, `makeNames(${h}) is not three different choices`); }
  const stdD = duels.filter((d) => d.std).map((d) => d.it);
  chk(new Set(stdD.map((d) => d.answer)).size > 1, 'the duel answers are all on one side');
  const len = (s) => String(s).replace('.', '').length;
  chk(duels.some(({ it }) => it.answer !== 'tie' && len(it[it.answer].show) > len(it[it.answer === 'a' ? 'b' : 'a'].show)), 'no pair where the longer number is the smaller one');
  // (a warning, not an error: the quest's pairs are the spec's; see the build report)
  if (!duels.some(({ it }) => it.answer !== 'tie' && len(it[it.answer].show) < len(it[it.answer === 'a' ? 'b' : 'a'].show))) warnings.push('no pair where the shorter number is the smaller one: "more digits is smaller" survives every duel');
  chk(duels.some(({ it }) => it.a.hundredths < 10 || it.b.hundredths < 10), 'no pair with a zero in the tenths place');
  chk(duels.some(({ it }) => it.answer === 'tie'), 'no tie pair');
  const fb = C.feedbackLines || {};
  for (const k of Object.keys(fb)) { lim(fb[k], 95, `feedbackLines.${k}`); chk(!NO.test(fb[k]), `feedbackLines.${k} has a banned word`); if (!/^hop/.test(k)) bal(fb[k], `feedbackLines.${k}`); }
  for (const k of ['wait', 'tooSoon', 'tooLong', 'time', 'dealt', 'grew', 'locked', 'hopToOff']) if (fb[k]) chk(!NO_OWN.test(fb[k]), `feedbackLines.${k} judges a child's own time`);
  for (const k of Object.keys(C.hints || {})) (C.hints[k] || []).forEach((hText, i) => { lim(hText, 86, `hints.${k}[${i}]`); if (i > 0) bal(hText, `hints.${k}[${i}]`); });
  return { ok: errors.length === 0, errors, warnings, checked };
}

// ─────────────────────────────────────────── look ───────────────────────────────────────────
const INK = '#1f1a2e';
const K = {   // the clip palette (docs/design/08 §5)
  orange: '#ff6a13', orangeHi: '#ff9450', orangeDeep: '#8f2f00', banana: '#ffd21a', bananaHi: '#ffe566', bananaShade: '#e0a400',
  lime: '#8be12a', limeUi: '#8ec640', limeHi: '#b6f25c', green: '#00b85c', greenHi: '#35dc8a', red: '#e8112d', redHi: '#ff5068',
  white: '#ffffff', whiteShade: '#e3e6ec', gray: '#9ea3a8', grayShade: '#6f757c', cyan: '#2ee6e6', fuzz: '#f4efe2',
};
const X0 = -11.5, LEN = 20, X1 = X0 + LEN;   // the rail on the stage (world units)
const RAIL_Y = 2.6;                           // the rail's top
const MX0 = -7.5, MLEN = 12, MINI_Y = 7.3;    // the small whole rail (shown while zoomed)
const LAMP_AT = [-15, 6.5, 0.4];              // the start lamp, under the gate's beam
const TALLY_AT = [12.7, 0, 1];
const PIP_AT = [-16.2, 0, 1.6], BO_AT = [-13.9, 0, 1.9];
const STATIC_HOME = [-16.6, 9.35, 0.3];
const TOP_X = -2.5;                           // the middle of the content column (timer, tiles, duel cards)

// Lines with no home in the quest file (the instruction line states the goal, never the keys).
const GOAL = {
  toy: 'Play with the rail!', wait: 'Tap when the lamp lights!', find: 'Find a home for {decimal}.', lockIt: 'You found it. Lock it in!',
  duel: 'Pick the smaller time.', sign: 'Which sign goes in the gap?', hopTo: 'Find your crew\'s smallest number.', build: 'Give each time a home.',
  again: 'Pick again: which time is smaller?', remixNew: 'Tap when the lamp lights!', remixA: 'Find the smallest orange lamp.', remixB: 'Find the smallest yellow ring.',
  remixAdd: 'Add them: find {a} + {b}.',
};
const LINES = {
  edge: 'That is the end of the rail.', railEnd: 'Open circuit! That is past the end of the rail.', dealtNote: 'Pip\'s time: {decimal} seconds. Find its home.',
  remixSmall: 'Smallest of each set: {a} and {b}.', remixDone: 'Two sets, one rail. Counted!', remixSum: '{a} + {b} = {sum}/100. That is {decimal}.',
};
const EXTRA_CAPS = { fizz: 'pfft: open circuit', spark: 'zzip: a spark runs along the rail', boing: 'boing: the rail gives up', ring: 'ting: a lamp rings', swing: 'clunk: the sign falls off its nail' };

// A copy of the quest content (web/data/quests/math-08.json → play.config), for standalone play. The quest file wins.
// A copy of the quest content (web/data/quests/math-08.json → play.config), for standalone play. The quest file wins.
const FALLBACK = {
  "seed": 808,
  "rail": {"growsTo":2},
  "timer": {"waitMin":1.5,"waitMax":4,"tooSoonUnder":0.1,"tooLongFrom":2,"cards":[42,36,51,47,33]},
  "own": {"count":4,"enough":3},
  "boards": {
    "meet": {
      "title": "The Blink Board",
      "list": [{"who":"Pip","time":"0.4"},{"who":"Bo","time":"0.38"},{"who":"Tally","time":"0.5"},{"who":"(no name)","time":"0.09"}],
      "hundredths": [40,38,50,9]
    }
  },
  "levels": [
    {
      "id": 1,
      "name": "Slap!",
      "newIdea": "Tenths get you close. Hundredths get you there.",
      "items": [{"type":"toy","seconds":15,"scored":false,"prompt":"Play with the rail!","after":"Each HOP is one tenth. ZOOM cuts a tenth into ten."},{"type":"own","guided":true,"scored":false,"prompt":"Tap when the lamp lights!","steps":["Get close to {decimal}. Do not pass it!","Now cut that tenth into ten.","Land on {decimal}."],"after":"Your time has a home, and three names."},{"type":"own","scored":true,"prompt":"A new slapper! Tap when the lamp lights.","after":"Two lamps on the rail. Nobody else has this rail."}]
    },
    {
      "id": 2,
      "name": "Tenths and hundredths",
      "newIdea": "The first place after the point counts tenths. The second counts hundredths.",
      "items": [{"type":"place","scored":true,"target":70,"show":"0.7","flag":"words","story":"My one slow, careful tap took 0.7 seconds.","ask":"Find a home for 0.7.","after":"7 tenths. The 7 sits in the tenths place."},{"type":"card","scored":true,"ask":"0.7 is how many hundredths?","choices":["7 hundredths","70 hundredths","700 hundredths"],"answer":1,"after":"Each tenth is 10 hundredths. So 0.7 is 70 hundredths."},{"type":"own","scored":true,"prompt":"Slapper three! Tap when the lamp lights.","after":"Three lamps, close together. Hundredths tell them apart."},{"type":"names","from":"own","scored":true,"ask":"Which fraction is {decimal}?","wrongFrom":["overTen","digitOverDigit"],"after":"{decimal} is {hundredths} hundredths: {hundredths}/100."}]
    },
    {
      "id": 3,
      "name": "Add them up",
      "newIdea": "To add tenths and hundredths, rename the tenths first. 3/10 is 30/100.",
      "items": [{"type":"sum","scored":true,"guided":true,"tenths":3,"hundredths":8,"answer":38,"flag":"decimal","story":"My old stopwatch has two dials: tenths and hundredths.","predict":{"ask":"3/10 + 8/100 = ?","choices":["11/100","38/100","11/110"],"answer":1},"prompt":"Check it: find 3 tenths and 8 hundredths.","equation":"3/10 + 8/100 = 30/100 + 8/100 = 38/100 = 0.38","after":"3 tenths is 30 hundredths. 8 more makes 38: 0.38."},{"type":"sum","scored":true,"tenths":6,"hundredths":4,"answer":64,"flag":"decimal","story":"Bo taps. The dials say 6 tenths and 4 hundredths.","ask":"Find 6 tenths and 4 hundredths.","equation":"6/10 + 4/100 = 60/100 + 4/100 = 64/100 = 0.64","after":"60 hundredths and 4 hundredths: 64/100. That is 0.64."},{"type":"place","scored":true,"target":7,"show":"7/100","flag":"decimal","twist":"tallySeven","story":"A toy car hit the pad: 7 hundredths. I wrote 0.7!","ask":"Is 0.7 right? Find 7 hundredths.","after":"No tenths at all, so a 0 holds that place: 0.07."},{"type":"sum","scored":true,"extra":true,"tenths":2,"hundredths":15,"answer":35,"flag":"decimal","story":"The hundredths dial went round and kept going: 15 hundredths!","ask":"Find 2 tenths and 15 hundredths.","equation":"2/10 + 15/100 = 20/100 + 15/100 = 35/100 = 0.35","after":"Ten hundredths snapped into one more tenth: 0.35."}]
    },
    {
      "id": 4,
      "name": "Smaller wins",
      "newIdea": "Less time means quicker. To compare two decimals, count both in hundredths.",
      "items": [{"type":"duel","scored":true,"starThree":true,"twist":"tallyLonger","a":{"who":"Pip","show":"0.4","hundredths":40},"b":{"who":"Bo","show":"0.38","hundredths":38},"answer":"b","story":"4 is less than 38. Pip was quicker!","ask":"Was Pip quicker? Pick the smaller time.","rename":"0.4 = 40/100. 0.38 = 38/100.","after":"40 hundredths is more than 38. Bo was quicker!"},{"type":"sign","scored":true,"left":"0.4","right":"0.38","ask":"Which sign goes in the gap?","choices":[">","<","="],"answer":0,"after":"0.4 > 0.38. Four tenths is greater than thirty-eight hundredths."},{"type":"duel","scored":true,"twist":"tallyShort","a":{"who":"Tally","show":"0.5","hundredths":50},"b":{"who":"Pip","show":"0.45","hundredths":45},"answer":"b","story":"Mine is shorter to write. Short number, short time!","ask":"Is she right? Pick the smaller time.","rename":"0.5 = 50/100. 0.45 = 45/100.","after":"50 hundredths is more than 45. A short number can be bigger!"},{"type":"duel","scored":true,"a":{"who":"Pip","show":"0.3","hundredths":30},"b":{"who":"Bo","show":"0.45","hundredths":45},"answer":"a","story":"Pip: 0.3 seconds. Bo: 0.45 seconds. Who was quicker?","ask":"Pick the smaller time.","rename":"0.3 = 30/100. 0.45 = 45/100.","after":"30 hundredths is less than 45. Short wins this time!"},{"type":"duel","scored":true,"extra":true,"a":{"who":"Bo","show":"0.27","hundredths":27},"b":{"who":"Pip","show":"0.3","hundredths":30},"answer":"a","story":"Bo: 0.27 seconds. Pip: 0.3 seconds. Who was quicker?","ask":"Pick the smaller time.","rename":"0.27 = 27/100. 0.3 = 30/100.","after":"27 hundredths is less than 30. The longer number is smaller!"}]
    },
    {
      "id": 5,
      "name": "Zero and the tie",
      "newIdea": "A zero can hold a place. 0.6 and 0.60 sit on the same spot.",
      "items": [{"type":"duel","scored":true,"starThree":true,"twist":"staticTime","a":{"who":"(no name)","show":"0.09","hundredths":9},"b":{"who":"PARK RECORD","show":"0.1","hundredths":10},"answer":"a","story":"9 is more than 1. The park record is safe!","ask":"Is it safe? Pick the smaller time.","rename":"0.09 = 9/100. 0.1 = 10/100.","after":"0.1 is 10 hundredths. 0.09 is only 9. A new record!"},{"type":"duel","scored":true,"tie":true,"twist":"tallySixty","a":{"who":"Pip, old board","show":"0.6","hundredths":60},"b":{"who":"Pip, new timer","show":"0.60","hundredths":60},"answer":"tie","story":"The new timer says 0.60. Sixty! Pip got slower!","ask":"Pick the smaller time. Or call a tie.","rename":"0.6 = 6/10 = 60/100. 0.60 = 60/100.","after":"6 tenths is 60 hundredths. One spot, two names!"},{"type":"own","scored":true,"prompt":"One more slapper! Tap when the lamp lights.","after":"Four lamps. Four numbers nobody had measured before."},{"type":"hopTo","from":"own","want":"smallest","scored":true,"ask":"Find your crew's smallest number.","after":"Farthest left is least. The hundredths wobble: that is real measuring.","afterAllSame":"Every try landed on one spot! That spot is the smallest."}]
    },
    {
      "id": 6,
      "name": "Blink Board",
      "newIdea": "Put every time on one rail. Then the rail does the comparing.",
      "items": [{"type":"build","board":"meet","scored":true,"story":"Four times are waiting. Each one needs a home.","prompt":"Give each time a home.","after":"Four times, four spots. Now you can see them all at once."},{"type":"card","board":"meet","scored":true,"ask":"Read the lamps from least to most.","choices":["0.4, 0.5, 0.09, 0.38","0.5, 0.4, 0.38, 0.09","0.09, 0.38, 0.4, 0.5"],"answer":2,"after":"Left to right: 9, 38, 40 and 50 hundredths."},{"type":"sum","scored":true,"finale":true,"tenths":2,"hundredths":9,"answer":29,"flag":"decimal","story":"Last race! Pip trained all week: 2 tenths and 9 hundredths.","predict":{"ask":"Is Pip's new time smaller than 0.38?","choices":["Yes. 29 hundredths is less than 38.","No. 2 + 9 is 11, and 11 is more.","No. Two dials make a longer time."],"answer":0},"prompt":"Check it: find 2 tenths and 9 hundredths.","equation":"2/10 + 9/100 = 20/100 + 9/100 = 29/100 = 0.29","after":"0.29 < 0.38: less time. The Blink Board is full!"},{"type":"place","scored":false,"spicy":true,"target":385,"show":"0.385","flag":"off","zooms":2,"story":"A camera timed Bo at 0.385 seconds: three places!","ask":"Find 0.385. Cut the rail twice!","after":"0.385 is halfway between 0.38 and 0.39. Those are thousandths."}]
    }
  ],
  "feedbackLines": {
    "hopTenth": "{n} tenths.",
    "hopHundredth": "{t} tenths and {h} hundredths.",
    "zoomIn": "Zoom! One tenth, cut into ten hundredths.",
    "zoomOut": "Back out. The whole second.",
    "snap": "Ten hundredths: that is one more tenth.",
    "edge": "That is the end of the rail.",
    "wait": "Wait for the lamp...",
    "tooSoon": "Too soon! The lamp was not on yet. Wait for it.",
    "tooLong": "Longer than the rail! Tap when the lamp lights.",
    "time": "{decimal} seconds. A brand new number! Now find its home.",
    "dealt": "Pip's time: {decimal} seconds. Find its home.",
    "grew": "One second or more! The rail grows to 2.",
    "locked": "{hundredths}/100. {tenths}/10 + {rest}/100. {decimal}.",
    "placeOff": "Open circuit! That spot is {flag}. Count again.",
    "placeTenthsOnly": "Open circuit! The tenths are right. ZOOM for the hundredths.",
    "placeSwapped": "Open circuit! Which digit counts tenths? Which counts hundredths?",
    "sumTops": "Open circuit! Tenths and hundredths are different sizes. Rename the tenths first.",
    "sumOff": "Open circuit! HOP the tenths first. Then ZOOM for the hundredths.",
    "duelLonger": "Open circuit! Count both in hundredths. Which is fewer?",
    "duelTie": "Open circuit! Count both in hundredths. Is one of them really more?",
    "signOff": "Open circuit! The open side faces the greater number.",
    "hopToOff": "Open circuit! Which orange lamp is farthest left?",
    "buildOff": "Open circuit! Read that time again. Tenths first, then hundredths.",
    "buildLeft": "{n} times still need a home.",
    "predictRight": "You predicted it! Now prove it on the rail.",
    "predictSurprise": "A surprise! Hop it and count the pieces.",
    "observed": "Thank you. That goes in the blink log."
  },
  "hints": {
    "place": [
      "(Static rides the chalk lamp along the posts, then points at the ZOOM pad.)",
      "Read the time out loud. How many tenths? How many hundredths?",
      "Like 62 cents: six dimes get close, then two pennies.",
      "Static hops the tenths for you. You finish the hundredths."
    ],
    "own": [
      "(Static slaps a tiny pad, reads its own time, and looks for it on the rail.)",
      "Which two posts is your time between? Which one comes first?",
      "Like a ruler: 3 centimeters first, then 8 small marks.",
      "Static finds your tenth. You zoom in and finish."
    ],
    "sum": [
      "(Static turns the tenths dial, then the hundredths dial, then points at the rail.)",
      "The two dials count different sizes. Rename the tenths as hundredths.",
      "Like coins: trade each dime for 10 pennies. Count them all.",
      "Static hops the tenths. You zoom and hop the hundredths."
    ],
    "duel": [
      "(Static sets both times on the rail and looks from one to the other.)",
      "Give both numbers the same size pieces. How many hundredths each?",
      "4 dimes or 38 pennies? Trade the dimes. Which is less?",
      "Static counts one time in hundredths. You count the other."
    ],
    "sign": [
      "(Static opens its mouth wide toward the number farther right on the rail.)",
      "Which number is farther right on the rail? That one is greater.",
      "7 > 5: the open side of the sign faces the 7.",
      "Static crosses out one sign. You choose from two."
    ],
    "build": [
      "(Static points at the next time on the list, then at a post on the rail.)",
      "Does this time have hundredths? Do you need to zoom?",
      "Like a ruler: 0.09 has no whole centimeters. Just 9 small marks.",
      "Static puts the lamp in the right tenth. You finish."
    ]
  },
  "remix": {
    "ask": "What will you change about your tap?",
    "changes": ["the other hand","an elbow","the lamp far away","something else"],
    "saveKey": "myTimes",
    "maxSaved": 5
  },
  "captions": {
    "hop": "tok: one tenth",
    "hopSmall": "tik: one hundredth",
    "back": "tok: one step back",
    "edge": "bump: the end of the rail",
    "zoomIn": "zwip: the rail zooms in",
    "zoomOut": "zwoop: the rail zooms out",
    "snap": "clunk: ten hundredths snap into a tenth",
    "wait": "tick... tick...: the lamp is waiting",
    "lamp": "ding: the lamp is on",
    "slap": "pat: a hand on the pad",
    "tooSoon": "whoops: Pip falls off the start line",
    "time": "brrring: the timer shows a time",
    "lock": "thock: the time has a home",
    "names": "tap tap tap: three names print",
    "race": "zzzip: two bars race along the rail",
    "taco": "crunch: Bo is already eating a taco",
    "equals": "clink: Tally hangs up her equals sign",
    "board": "ta-da: the Blink Board is full",
    "static": "kssh: a time with no name"
  },
  "done": "Four times, in order from least to most. The smallest has no name, and something fuzzy waits under the lamp."
};

const GAME_CSS = `
.bt-shell .s25-view{--bt-bal:270px}
.bt-shell.s25--full .s25-tool.is-off{filter:grayscale(.5);border-style:solid}   /* lean: a key that waits is dimmed, never dashed */
.bt-flag{display:inline-block;padding:3px 12px 4px;border-radius:10px;background:#fff;color:${INK};border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};
  font-family:var(--font-read);font-weight:700;font-size:var(--type-s,20px);line-height:1.15;white-space:nowrap}
.bt-flag.is-num{font-family:var(--font-shout);font-weight:400;font-size:var(--type-m,24px)}
.bt-flag.is-pop{animation:s25-pop .22s ease-out}
.bt-lab{font-family:var(--font-shout);font-size:var(--type-l,28px);line-height:1;color:${INK};-webkit-text-stroke:5px #fff;paint-order:stroke fill}
.bt-lab.is-s{font-size:var(--type-m,24px)}
.bt-tag{padding:1px 8px 2px;border-radius:8px;background:#fff;color:${INK};border:2px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs,16px);letter-spacing:.04em;text-transform:uppercase;white-space:nowrap}
.bt-top{position:absolute;left:46.5%;top:12px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:12px;pointer-events:none;z-index:3}
.bt-duelrow{display:flex;align-items:center;gap:22px}
.bt-watch{display:flex;flex-direction:column;align-items:center;gap:6px}
.bt-watch__face{display:flex;align-items:baseline;gap:10px;padding:6px 22px 8px;border-radius:20px;background:${INK};color:#fff;border:4px solid ${INK};box-shadow:0 0 0 4px ${K.banana},0 6px 0 4px ${K.bananaShade}}
.bt-watch__n{font-family:var(--font-shout);font-size:var(--type-hero,56px);line-height:1;color:${K.bananaHi};min-width:2.6ch;text-align:center}
.bt-watch__u{font-family:var(--font-label);font-size:var(--type-s,20px);letter-spacing:.04em;text-transform:uppercase;color:#fff}
.bt-watch__who{font-family:var(--font-label);font-size:var(--type-s,20px);letter-spacing:.04em;text-transform:uppercase;color:${K.bananaHi}}
.bt-watch.is-pop .bt-watch__face{animation:s25-pop .3s ease-out}
.bt-dials{display:flex;gap:18px;align-items:center}
.bt-dial{display:flex;flex-direction:column;align-items:center;gap:1px}
.bt-dial svg{display:block;width:74px;height:74px}
.bt-dial__l{font-family:var(--font-label);font-size:var(--type-xs,16px);letter-spacing:.04em;text-transform:uppercase;color:#fff}
.bt-dials__plus{font-family:var(--font-shout);font-size:var(--type-xl,34px);color:#fff}
.bt-paper{padding:4px 16px 5px;background:#fffdf3;color:${INK};border:3px solid ${INK};border-radius:4px;box-shadow:3px 3px 0 ${INK};transform:rotate(-1deg);
  font-family:var(--font-shout);font-size:var(--type-s,20px);line-height:1.25;max-width:440px;text-align:center;animation:bt-print .45s ease-out}
.bt-paper span{white-space:nowrap}
.bt-paper i{font-style:normal;color:${K.grayShade};margin:0 .35em}
@keyframes bt-print{0%{clip-path:inset(0 0 100% 0);transform:translateY(-12px) rotate(-1deg)}100%{clip-path:inset(0 0 0 0);transform:rotate(-1deg)}}
.s25[data-motion=reduced] .bt-paper{animation:none}
.bt-tiles{display:flex;gap:12px;align-items:stretch;justify-content:center}
.bt-tiles.is-col{flex-direction:column;gap:8px}
.bt-tile{display:grid;place-items:center;min-width:128px;padding:10px 18px 11px;border-radius:16px;background:#fff;color:${INK};border:4px solid ${INK};box-shadow:0 5px 0 ${INK};
  font-family:var(--font-read);font-weight:700;font-size:var(--type-m,24px);line-height:1.15;white-space:nowrap;transition:transform .1s,background .12s}
.bt-tiles.is-num .bt-tile{font-family:var(--font-shout);font-weight:400;font-size:var(--type-l,28px)}
.bt-tiles.is-col .bt-tile{font-size:var(--type-s,20px);padding:8px 16px 9px;justify-items:start;text-align:left}
.bt-tile.is-sel{background:${K.banana};transform:translateY(-5px);box-shadow:0 10px 0 ${INK}}
.bt-tile.is-right{background:${K.limeHi}}
.bt-tile.is-off{opacity:.38;border-style:dashed;box-shadow:none;transform:none}
.bt-dcard{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:150px;padding:8px 18px 10px;border-radius:18px;background:#fff;color:${INK};border:4px solid ${INK};box-shadow:0 5px 0 ${INK};transition:transform .1s,background .12s}
.bt-dcard__who{font-family:var(--font-label);font-size:var(--type-s,20px);letter-spacing:.04em;text-transform:uppercase;display:flex;align-items:center;gap:7px;white-space:nowrap}
.bt-dcard__who.is-long{font-size:var(--type-xs,16px)}
.bt-dcard__who::before{content:'';width:14px;height:14px;border-radius:50%;background:var(--who,#fff);border:2px solid ${INK}}
.bt-dcard__t{font-family:var(--font-shout);font-size:var(--type-hero,56px);line-height:1}
.bt-dcard__h{font-family:var(--font-read);font-weight:700;font-size:var(--type-s,20px);min-height:1.2em;color:${K.orangeDeep}}
.bt-dcard.is-sel,.bt-mid.is-sel{background:${K.banana};transform:translateY(-6px);box-shadow:0 11px 0 ${INK}}
.bt-dcard.is-right{background:${K.limeHi}}
.bt-mid{display:grid;place-items:center;min-width:86px;height:86px;padding:0 12px;border-radius:18px;background:#fff;color:${INK};border:4px solid ${INK};box-shadow:0 5px 0 ${INK};
  font-family:var(--font-shout);font-size:var(--type-m,24px);line-height:1;transition:transform .1s,background .12s}
.bt-mid.is-sign{font-size:var(--type-hero,56px);min-width:96px;height:96px;transform-origin:50% -10px}
.bt-mid.is-blank{border-style:dashed;color:${K.gray}}
.bt-mid.is-right{background:${K.limeHi}}
.bt-mid.is-swing{animation:bt-swing .9s ease-in-out}
@keyframes bt-swing{0%{transform:rotate(0)}20%{transform:rotate(24deg) translateY(8px)}45%{transform:rotate(-17deg) translateY(8px)}70%{transform:rotate(9deg) translateY(4px)}100%{transform:rotate(0)}}
.s25[data-motion=reduced] .bt-mid.is-swing{animation:none;outline:4px dashed ${INK}}
.bt-board{display:flex;gap:10px;padding:10px 12px;border-radius:14px;background:${K.grayShade};border:4px solid ${INK};box-shadow:0 5px 0 ${INK}}
.bt-chalk{display:flex;flex-direction:column;align-items:center;min-width:92px;padding:3px 10px 5px;border-radius:9px;border:2px dashed rgba(255,255,255,.75);color:#fff}
.bt-chalk__who{font-family:var(--font-label);font-size:var(--type-xs,16px);letter-spacing:.04em;text-transform:uppercase}
.bt-chalk__t{font-family:var(--font-shout);font-size:var(--type-l,28px);line-height:1.05}
.bt-chalk.is-done{background:${K.limeHi};color:${INK};border:2px solid ${INK}}
.bt-rlab{padding:1px 9px 2px;border-radius:9px;background:var(--who,#fff);color:${INK};border:3px solid ${INK};font-family:var(--font-read);font-weight:700;font-size:var(--type-xs,16px);white-space:nowrap}
.bt-bal{max-width:var(--bt-bal);font-size:var(--type-s,20px);line-height:1.28;padding:10px 14px 12px;overflow:visible}
.bt-bal::before,.bt-bal::after{content:'';position:absolute;pointer-events:none}
.bt-bal::before{bottom:-22px;right:26px;width:24px;height:22px;background:${INK};clip-path:polygon(0 0,100% 0,100% 100%)}
.bt-bal::after{bottom:-13px;right:30px;width:15px;height:15px;background:#fff;clip-path:polygon(0 0,100% 0,100% 100%)}
.bt-askd{flex:1;min-width:0;padding:0 10px;font-family:var(--font-read);font-weight:700;font-size:var(--type-s,20px);line-height:1.12;color:var(--frame-ink,#fff);text-align:center;text-wrap:balance}
.mmk.bt-on .mmk-caption{right:auto;bottom:auto;transform:translateX(-50%);font-size:var(--type-xs,16px);padding:2px 10px 3px;text-align:center}
.mmk.bt-on.bt-talking .mmk-caption{opacity:0!important}
@media (max-width:1150px){
  .bt-shell .s25-view{--bt-bal:214px}
  .bt-paper{max-width:380px}
  .bt-dcard__t{font-size:44px}
  .bt-duelrow{gap:14px}
  .bt-tile{min-width:104px;padding:8px 12px 9px}
  .bt-dcard{min-width:128px;padding:6px 12px 8px}
  .bt-dial svg{width:62px;height:62px}
  .bt-chalk{min-width:78px;padding:3px 6px 5px}
}
.bt-tight .bt-top{left:44%}
.bt-shell.bt-tight .s25-view{--bt-bal:200px}
.bt-tight .bt-tiles.is-num .bt-tile{font-size:var(--type-m,24px);min-width:96px}
.bt-tight .bt-paper{max-width:340px}
@media (max-height:740px){
  .bt-watch__n{font-size:48px}
  .bt-dial svg{width:62px;height:62px}
}
`;

// ── sound (docs/design/09): the kit plays the card stingers and the focus bed; the game adds bank sounds and tuned hops.
export function mount(root, ctx) {
  const { kit } = ctx;
  const { keys, sfx, hud } = kit;
  const C = Object.assign({}, FALLBACK, ctx.config || {});
  if (!(Array.isArray(C.levels) && C.levels.length && C.levels[0].items)) C.levels = FALLBACK.levels;
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, EXTRA_CAPS, C.captions || {});
  const hintsCfg = Object.assign({}, FALLBACK.hints, C.hints || {});
  const timerCfg = Object.assign({}, FALLBACK.timer, C.timer || {});
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const boards = C.boards || FALLBACK.boards;
  const levels = C.levels;
  const isRemix = ctx.mode === 'remix';
  const params = new URLSearchParams(window.location.search);
  const playAll = !!params.get('all');
  const calmUrl = !!params.get('calm');
  const rm = () => !!kit.reducedMotion;
  const ts = () => (kit.settings && kit.settings.timeScale) || 1;
  const calm = () => calmUrl || !!(kit.settings && kit.settings.oneSwitch);     // a scan cannot be timed: deal a card
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const L_ = (key, o) => fill(lines[key] || LINES[key] || '', o || {});
  const now = () => window.performance.now();

  // ── stage ──
  const RAIL = [
    { key: 'left', label: 'BACK', color: K.white }, { key: 'up', label: 'ZOOM', color: K.cyan },
    { key: 'right', label: 'HOP', color: K.banana }, { key: 'space', label: 'SLAP', color: K.limeUi },
  ];
  const S = createStage25d(root, kit, {
    frame: K.orange, frameDark: K.orangeDeep, frameInk: INK, district: 'math',
    label: 'The start gate at Angle Park, seen from the side: an orange gate with a round start lamp on the left, a long white rail from 0 to 1 second with a post at every tenth, and Tally with the timer on the right',
    rail: RAIL,
    scanKeys: () => ['left', 'up', 'right', 'space'].filter((k) => { const b = railBtn(k); return b && !b.hidden && !b.classList.contains('is-off'); }),
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    hud: [{ id: 'tries', label: 'TRIES', value: '0/4' }, { id: 'first', label: 'FIRST TRY', value: 0 }],
    camera: { fov: 22, tilt: 9, target: [-1.6, 5.3, 0], fit: [34.6, 12.6], sway: 0.04 },
    pressSound: ['space'],        // HOP and BACK play their own tuned tok
    lean: true,                   // no face on the instruction line: Tally already stands in the scene (one face, one place)
  });
  const T = S.THREE;
  const _v = new T.Vector3();
  S.shell.classList.add('bt-shell');
  if (kit.el) kit.el.classList.add('bt-on');
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  const low = S.tier === 'low';
  const mine = [];
  const own = (x) => { mine.push(x); return x; };
  const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; };
  // default screen (no ?ui=lean): the instruction sits on the bezel's top strip, between the counters and the keycaps
  let askD = null;
  if (!S.lean) { const grow = S.shell.querySelector('.s25-strip .s25-grow'); if (grow) { askD = mk('bt-askd'); grow.replaceWith(askD); } }

  // ── state ──
  const G = {
    phase: 'boot', li: 0, ii: 0, item: null, list: [], busy: false, queue: [], log: [], completed: false,
    pos: 0, zoom: 0, win: 0, railMax: 1000, flagMode: 'words', task: null, guide: null,
    own: [], dealt: [], dealtK: 0, board: [], lastTime: null, tagsLeft: [], tagList: [],
    lampLit: false, lampT: 0, lampWait: 0, litAt: 0, tooSoon: 0,
    choice: null, duel: null, sign: null, waitKey: null,
    rung: 0, idle: 0, misses: 0, usedHint: false, hints: 0, traps: 0, noHints: false,
    toyT: 0, toyN: 0, toyDone: false, balTok: 0, moodT: 0, lastSay: '', said: {}, botMiss: {}, spicyDone: false, afterSpicy: false,
    remix: null,
  };
  let run = 0, alive = true;
  const ok = (my) => my === run && alive;
  const it0 = () => G.item || {};
  const firstTry = () => G.log.filter((r) => r.first).length;

  // ── Angle Park: hills, clouds, two far ramps ──
  S.backdrop({ hills: [K.limeHi, '#9be8bb', '#cdf5dc', K.greenHi], clouds: low ? 2 : 4, trees: false });

  // ── the gate (left): two posts, a beam, the start lamp hanging under it ──
  S.box(0.8, 9, 0.8, { color: K.orange, at: [-17.6, 4.5, 0], r: 0.2 });
  S.box(0.8, 9, 0.8, { color: K.orange, at: [-12.6, 4.5, 0], r: 0.2 });
  S.box(6.4, 0.9, 1, { color: K.orange, at: [-15.1, 8.85, 0], r: 0.25 });
  S.cyl(0.09, 0.09, 1.3, { color: INK, at: [LAMP_AT[0], 7.85, LAMP_AT[2]], seg: 6 });
  S.cyl(0.55, 0.75, 0.5, { color: K.grayShade, at: [LAMP_AT[0], 7.35, LAMP_AT[2]], seg: 12 });
  const lampOff = S.mat('#c5c9ce'), lampOn = S.mat(K.banana, { emissive: '#c79a00' });
  const lamp = S.sphere(0.95, { at: LAMP_AT, seg: 16, mat: lampOff });
  const lampGlow = S.sphere(1, { at: LAMP_AT, seg: 12, mat: S.mat(K.bananaHi, { basic: true, transparent: true, opacity: 0.35 }) }); lampGlow.visible = false;

  // ── the rail: a white grind rail, one second long; its posts and ticks are redrawn through the zoom window ──
  S.box(LEN + 0.8, 0.42, 0.7, { color: K.white, at: [(X0 + X1) / 2, RAIL_Y - 0.21, 0], r: 0.14 });
  S.box(LEN + 0.8, 0.12, 0.74, { color: K.grayShade, at: [(X0 + X1) / 2, RAIL_Y - 0.48, 0] });
  const tickIns = S.instanced(S.geo.box(1, 1, 1), S.mat('#ffffff'), 180, { colors: true });
  const VW = { a: 0, span: 1000 };                          // the window of the rail on screen (thousandths)
  const xOf = (v) => X0 + ((v - VW.a) / VW.span) * LEN;
  const inView = (v, pad = 0.02) => { const x = xOf(v); return x >= X0 - pad && x <= X1 + pad; };

  // ── the small whole rail (only while zoomed): the lime box is the piece you are inside ──
  const miniG = S.group({ at: [0, MINI_Y, -0.2] });
  S.box(MLEN + 0.3, 0.14, 0.2, { color: K.white, parent: miniG, at: [MX0 + MLEN / 2, 0, 0] });
  const miniTicks = S.instanced(S.geo.box(1, 1, 1), S.mat('#ffffff'), 24, { colors: true, parent: miniG });
  const miniBox = S.box(1, 1.0, 0.3, { parent: miniG, mat: S.mat(K.lime, { basic: true, transparent: true, opacity: 0.7 }), at: [0, 0, 0.05] });
  const miniDot = S.sphere(0.2, { parent: miniG, color: K.banana, at: [0, 0.2, 0.3], seg: 8 });
  const miniLines = [0, 1].map(() => S.box(1, 0.05, 0.05, { mat: S.mat(K.lime, { basic: true, transparent: true, opacity: 0.6 }) }));
  miniG.visible = false;
  const MV = { k: 0 };                                      // 0 hidden … 1 shown

  // ── the lantern (the child's marker): a fat banana bulb on a stem; its flag says where it is ──
  const lanG = S.group({ at: [X0, RAIL_Y, 0.1] });
  S.cyl(0.13, 0.18, 1.0, { color: INK, parent: lanG, at: [0, 0.5, 0], seg: 8 });
  S.cyl(0.42, 0.34, 0.28, { color: K.grayShade, parent: lanG, at: [0, 1.0, 0], seg: 10 });
  S.sphere(0.74, { parent: lanG, at: [0, 1.72, 0], seg: 14, mat: S.mat(K.banana, { emissive: '#a67c00' }) });
  const LN = { v: 0, from: 0, k: 1, hop: 0, lean: 0, wob: 0, sq: 0, show: false, fly: 0 };

  // ── lamps that found a home: orange = the crew's tries, white = park characters, banana ring = remix, fuzzy = no name ──
  const ringGeo = own(new T.TorusGeometry(0.42, 0.15, 8, 18));
  const LAMP_MAT = { own: S.mat(K.orange, { emissive: '#7a2c00' }), park: S.mat(K.white, { emissive: '#666666' }), remix: S.mat(K.banana, { emissive: '#8a6a00' }), fuzzy: S.mat(K.fuzz, { emissive: '#555044' }) };
  const lampPool = [];
  for (let i = 0; i < 14; i++) {
    const g = S.group({ at: [0, RAIL_Y, 0.05] });
    S.cyl(0.09, 0.12, 0.8, { color: INK, parent: g, at: [0, 0.4, 0], seg: 6 });
    S.cyl(0.3, 0.24, 0.2, { color: K.grayShade, parent: g, at: [0, 0.78, 0], seg: 8 });
    const bulb = S.sphere(0.52, { parent: g, at: [0, 1.22, 0], seg: 12, mat: LAMP_MAT.own });
    const ring = new T.Mesh(ringGeo, LAMP_MAT.remix); ring.position.set(0, 1.2, 0); g.add(ring);
    const fz = [0, 1, 2].map((k) => { const b = S.box(1.25, 0.09, 0.09, { parent: g, color: K.fuzz, at: [0, 1.15, 0] }); b.rotation.z = (k * Math.PI) / 3; return b; });
    g.visible = false;
    const rec = { g, bulb, ring, fz, on: false, v: 0, kind: 'own', scope: 'item', stack: 0, pop: 0, tag: '', up: 0 };
    rec.pin = softPin(S.pin(mk('bt-tag', ''), () => V3(xOf(rec.v), RAIL_Y + 2.1 + rec.stack * 1.15 + rec.up * 0.85, 0.05), { anchor: 'bottom', offset: [0, -2] }));
    lampPool.push(rec);
  }

  // ── the spark: the timer's light, one rail per second ──
  const spark = S.sphere(0.36, { at: [X0, RAIL_Y + 0.36, 0.2], seg: 10, mat: S.mat(K.limeHi, { basic: true }) }); spark.visible = false;
  const SK = { on: false, v: 0 };

  // ── two bars along the rail: the racers of a duel, or the two parts of a sum ──
  const segs = [0, 1].map((i) => {
    const bar = S.box(1, 0.4, 0.5, { at: [0, 0, 0.35], color: K.white }); bar.visible = false;
    const head = S.sphere(0.42, { at: [0, 0, 0.35], seg: 12, color: K.white }); head.visible = false;
    const rec = { bar, head, on: false, a: 0, b: 0, row: i, col: K.white, text: '' };
    rec.pin = softPin(S.pin(mk('bt-rlab', ''), () => V3(Math.min(X1, Math.max(X0, xOf(rec.b))), RAIL_Y + (i ? 2.0 : -0.75), 0.6), { anchor: i ? 'bottom' : 'top', offset: [0, i ? -4 : 4] }));
    return rec;
  });

  // ── cast: Tally with the timer (right), Pip and Bo at the gate, Static on the beam ──
  const tally = S.sprite({ cast: 'tally', mood: 'happy', height: 4.3, at: [TALLY_AT[0], 1.2, TALLY_AT[2]] });
  S.box(3.2, 1.5, 1.1, { color: K.orange, at: [TALLY_AT[0], 0.75, TALLY_AT[2] + 0.8], r: 0.25 });
  S.box(3.5, 0.28, 1.3, { color: K.white, at: [TALLY_AT[0], 1.6, TALLY_AT[2] + 0.8], r: 0.1 });
  function drawSkater(g, W, H, mood, o) {
    const cx = W / 2, s = W / 256;
    g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 6 * s;
    const blob = (x, y, w, h, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.fill(); g.stroke(); };
    // the board
    g.fillStyle = o.deck; g.beginPath(); g.roundRect(cx - 86 * s, H - 34 * s, 172 * s, 16 * s, 8 * s); g.fill(); g.stroke();
    blob(cx - 52 * s, H - 12 * s, 11 * s, 10 * s, '#fff'); blob(cx + 52 * s, H - 12 * s, 11 * s, 10 * s, '#fff');
    g.fillStyle = o.pants; g.beginPath(); g.roundRect(cx - 44 * s, H - 128 * s, 36 * s, 96 * s, 14 * s); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(cx + 8 * s, H - 128 * s, 36 * s, 96 * s, 14 * s); g.fill(); g.stroke();
    g.fillStyle = o.shirt; g.beginPath(); g.roundRect(cx - 60 * s, H - 230 * s, 120 * s, 118 * s, 40 * s); g.fill(); g.stroke();
    blob(cx - 66 * s, H - 168 * s, 18 * s, 40 * s, o.shirt);
    if (mood === 'taco') {
      // the arm is up, holding a taco
      blob(cx + 70 * s, H - 206 * s, 18 * s, 34 * s, o.shirt);
      g.fillStyle = K.banana; g.beginPath(); g.arc(cx + 78 * s, H - 246 * s, 34 * s, Math.PI, 2 * Math.PI); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = K.lime; g.beginPath(); g.ellipse(cx + 78 * s, H - 248 * s, 26 * s, 7 * s, 0, 0, 7); g.fill(); g.lineWidth = 3 * s; g.stroke(); g.lineWidth = 6 * s;
    } else blob(cx + 66 * s, H - 168 * s, 18 * s, 40 * s, o.shirt);
    blob(cx, H - 276 * s, 58 * s, 56 * s, o.skin);
    // the helmet
    g.fillStyle = o.helmet; g.beginPath(); g.ellipse(cx, H - 296 * s, 64 * s, 46 * s, 0, Math.PI, 2 * Math.PI); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(cx - 40 * s, H - 330 * s, 80 * s, 10 * s, 5 * s); g.fill();
    const ey = H - 272 * s, wide = mood === 'surprised' ? 1.35 : 1;
    for (const ex of [-20, 20]) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(cx + ex * s, ey, 11 * s * wide, 13 * s * wide, 0, 0, 7); g.fill(); g.lineWidth = 4 * s; g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(cx + ex * s + 3 * s, ey + 2 * s, 6 * s, 0, 7); g.fill(); }
    g.lineWidth = 5 * s; g.beginPath();
    if (mood === 'surprised') { g.fillStyle = INK; g.ellipse(cx, ey + 30 * s, 9 * s, 12 * s, 0, 0, 7); g.fill(); }
    else if (mood === 'taco') { g.fillStyle = INK; g.ellipse(cx + 6 * s, ey + 28 * s, 14 * s, 10 * s, 0, 0, 7); g.fill(); }
    else { g.arc(cx, ey + 16 * s, 18 * s, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  }
  const LOOKS = {
    Pip: { shirt: K.lime, pants: '#00552a', skin: '#c98a5e', helmet: K.red, deck: K.banana },
    Bo: { shirt: K.banana, pants: K.red, skin: '#8d5a3b', helmet: K.cyan, deck: K.orange },
  };
  const WHO_COL = { Pip: K.redHi, Bo: K.cyan, Tally: K.white };
  const kids = {};
  for (const [who, at] of [['Pip', PIP_AT], ['Bo', BO_AT]]) {
    const spr = S.sprite({ w: 256, h2: 372, height: who === 'Pip' ? 3.5 : 3.3, at, draw: (g, W, H, mood) => drawSkater(g, W, H, mood, LOOKS[who]) });
    S.blob(spr.obj, { r: 0.9 });
    kids[who] = { spr, at, tip: 0, moodT: 0 };
  }
  const stat = S.sprite({ cast: 'static', mood: 'happy', height: 1.5, at: STATIC_HOME });
  const SP = { x: STATIC_HOME[0], y: STATIC_HOME[1], z: STATIC_HOME[2], busy: false };

  // ── DOM on the scene ──
  function V3(x, y, z) { return _v.set(x, y, z); }
  /** A pin that stays placed every frame; only its content hides (so it never flashes at a stale spot). */
  function softPin(pn) { pn.soft = (on = true) => { pn.inner.style.display = on ? '' : 'none'; pn.on = !!on; return pn; }; pn.soft(false); return pn; }
  const flagEl = mk('bt-flag', '');
  const flagPin = softPin(S.pin(flagEl, () => V3(Math.min(X1, Math.max(X0, xOf(LN.v))), RAIL_Y + 2.6, 0.1), { anchor: 'bottom-left', offset: [-16, -4] }));
  const labPins = [];
  for (let i = 0; i < 7; i++) { const rec = { v: 0 }; rec.pin = softPin(S.pin(mk('bt-lab', ''), () => V3(xOf(rec.v), 0.1, 0.9), { anchor: 'top', offset: [0, 5] })); labPins.push(rec); }
  // The top slot (docs/design/11: a fixed slot that never moves): the timer or the board, the duel cards, the tiles.
  // One column at the top of the view, over the middle of the rail; what is not needed right now is not there.
  const topEl = mk('bt-top', ''); S.view.appendChild(topEl);
  const slot = (el, parent = topEl) => { parent.appendChild(el); const r = { el, inner: el, on: false, soft(on = true) { el.style.display = on ? '' : 'none'; r.on = !!on; return r; } }; return r.soft(false); };
  const watchEl = mk('bt-watch', '');
  const watchPin = slot(watchEl);
  const boardEl = mk('bt-board', '');
  const boardPin = slot(boardEl);
  const duelRow = mk('bt-duelrow', ''); topEl.appendChild(duelRow);
  const cardEls = { a: mk('bt-dcard', ''), mid: mk('bt-mid', ''), b: mk('bt-dcard', '') };
  const cardPins = { a: slot(cardEls.a, duelRow), mid: slot(cardEls.mid, duelRow), b: slot(cardEls.b, duelRow) };
  const tilesEl = mk('bt-tiles', '');
  const tilesPin = slot(tilesEl);
  const narrow = () => S.view.clientWidth < 1000;
  const capEl = kit.el ? kit.el.querySelector('.mmk-caption') : null;
  const balEl = mk('s25-bubble bt-bal', '<span></span>'), balT = balEl.firstChild;
  const balShow = (on) => { balPin.soft(on); if (kit.el) kit.el.classList.toggle('bt-talking', !!on); };
  const balPin = softPin(S.pin(balEl, () => V3(TALLY_AT[0] - 0.4, 6.2, TALLY_AT[2]), { anchor: 'bottom-right', offset: [44, -22] }));
  balPin.el.style.zIndex = '6';

  // ── words: ONE balloon (Tally's), the instruction line, sound captions ──
  const balMs = (t) => Math.min(6000, 2400 + String(t || '').length * 52);
  function setMood(m, hold = 2.6) { tally.setMood(m); G.moodT = hold; }
  function talk(text, mood, ms) {
    const t = leanLine(text || '', null, 12);
    if (mood) setMood(mood);
    if (!t) { hush(); return; }
    const tok = ++G.balTok;
    S.voice.say('tally', {
      on: () => { balT.textContent = t; balShow(true); balEl.classList.remove('is-new'); void balEl.offsetWidth; balEl.classList.add('is-new'); },
      off: () => { if (G.balTok === tok) balShow(false); },
    }, ms || balMs(t));
    hud.describe(t); G.lastSay = t;
  }
  function hush() { G.balTok++; S.voice.hide('tally'); balShow(false); }
  function ask(text, o = {}) {
    const t = String(text || '');
    G.ask = t;
    if (S.lean) S.instruct(t, { read: () => readNow(), keys: o.keys || [] });
    else if (askD) { if (askD.textContent !== t) { askD.textContent = t; if (t && kit.settings.readAloud) { try { sfx.say(t); } catch (_) { /* no speech */ } } } }
  }
  /** Read aloud: the instruction, then where the lantern is (never a time while the lamp waits). */
  function readNow() {
    let t = G.ask || '';
    if (G.phase === 'rail' && G.flagMode !== 'off') t += `. ${G.flagMode === 'words' ? wordsM(G.pos) : sayDigits(G.pos / 10)}`;
    try { sfx.say(t); } catch (_) { /* no speech */ }
  }
  function cap(id, ms = 1300) { if (caps[id]) hud.caption(caps[id], ms); }
  function snd(name, o) { try { sfx.play(name, o); } catch (_) { /* muted */ } }
  function note(midi, sec = 0.16, gain = 0.5) { try { sfx.note(midi, sec, 'triangle', gain); } catch (_) { /* muted */ } }

  // ── the key bar: one verb per key, for what it does right now ──
  const KEYSETS = {
    toy: { left: 'BACK', up: 'ZOOM', right: 'HOP', space: 'SLAP' },
    wait: { up: 'DEAL', space: 'SLAP' },
    lit: { space: 'SLAP' },
    rail: { left: 'BACK', up: 'ZOOM', right: 'HOP', space: 'LOCK' },
    pick: { left: 'BACK', right: 'NEXT', space: 'PICK' },
    duel: { left: 'BACK', right: 'NEXT', space: 'RACE' },
    again: { left: 'BACK', right: 'NEXT', space: 'PICK' },
    sign: { left: 'BACK', right: 'TURN', space: 'LOCK' },
    go: { space: 'GO' },
  };
  let keySet = 'toy', keysOff = false;
  function setKeys(name, off = false) {
    // a card is up (level intro / level done / finish): GO does nothing under it, so the bar that was there stays, dimmed
    // (solid, never dashed) instead of vanishing: the layout does not jump and the keys that come back are in place
    if (S.lean && name === 'go' && off && RAIL.some((r) => { const b = railBtn(r.key); return b && !b.hidden; })) {
      keySet = name; keysOff = off;
      for (const r of RAIL) { const b = railBtn(r.key); if (b && !b.hidden) { S.rail.off(r.key, true); S.rail.glow(r.key, false); } }
      S.hintKey(false);
      return;
    }
    keySet = name; keysOff = off;
    const set = KEYSETS[name] || {};
    for (const r of RAIL) {
      const b = railBtn(r.key); if (!b) continue;
      const lab = set[r.key];
      if (S.lean) b.hidden = !lab || (name === 'go' && off);   // lean: GO under a card does nothing, so it leaves the bar
      if (lab) { const l = b.querySelector('.s25-tool__label'); if (l && l.textContent !== lab) l.textContent = lab; b.setAttribute('aria-label', `${lab} (${S.keycap(r.key)})`); }
      S.rail.off(r.key, off || !lab);
      S.rail.glow(r.key, false);
    }
    S.hintKey(!off && hintOK());
  }
  function busy(on) { G.busy = !!on; setKeys(keySet, !!on); if (!on) { guideNow(); flushQueue(); } }

  // ── the rail's window (zoom) ──
  function setView(ms = 350) {
    const a = G.zoom ? G.win : 0, span = G.zoom === 0 ? G.railMax : G.zoom === 1 ? 100 : 10;
    if (rm() || ms <= 0) { VW.a = a; VW.span = span; MV.k = G.zoom ? 1 : 0; return Promise.resolve(); }
    kit.tween(MV, { k: G.zoom ? 1 : 0 }, ms, 'out');
    return kit.tween(VW, { a, span }, ms, 'inOut');
  }
  function railReset(o = {}) {
    G.pos = o.pos || 0; G.zoom = 0; G.win = 0;
    LN.v = LN.from = G.pos; LN.k = 1; LN.hop = 0; LN.lean = 0; LN.wob = 0;
    return setView(o.ms == null ? 300 : o.ms);
  }
  function setFlag(pop) {
    const mode = G.flagMode;
    if (!LN.show || mode === 'off') { flagPin.soft(false); return; }
    const t = mode === 'words' ? wordsM(G.pos) : fmtM(G.pos);
    flagEl.textContent = t; flagEl.classList.toggle('is-num', mode !== 'words');
    flagPin.soft(true);
    if (pop && !rm()) { flagEl.classList.remove('is-pop'); void flagEl.offsetWidth; flagEl.classList.add('is-pop'); }
  }
  function lantern(on) { LN.show = !!on; lanG.visible = !!on; setFlag(); }
  function moveLantern(to, ms = 130) { LN.from = LN.v; LN.k = 0; G.pos = to; kit.tween(LN, { k: 1 }, rm() ? 0 : ms, 'out'); }

  // ── lamps ──
  function addLamp(v, kind, tag, scope) {
    const rec = lampPool.find((l) => !l.on); if (!rec) return null;
    Object.assign(rec, { on: true, v, kind, tag: tag || '', scope: scope || 'item', pop: 1, stack: lampPool.filter((l) => l.on && l !== rec && l.v === v).length });
    rec.bulb.material = LAMP_MAT[kind] || LAMP_MAT.park;
    rec.bulb.visible = kind !== 'remix'; rec.ring.visible = kind === 'remix'; for (const f of rec.fz) f.visible = kind === 'fuzzy';
    rec.pin.inner.textContent = rec.tag;
    return rec;
  }
  function clearLamps(scope) { for (const l of lampPool) if (l.on && (!scope || l.scope === scope)) { l.on = false; l.g.visible = false; l.pin.soft(false); } }
  /** Which lamps show for this item: the crew's own only when the item is about them (show less). */
  function lampShown(l) {
    const t = it0().type;
    if (l.scope === 'own' || l.scope === 'remix') return t !== 'sign' && (isRemix || G.phase === 'done' || ['own', 'names', 'hopTo'].includes(t));
    return true;
  }
  function restoreOwn() { clearLamps('own'); G.own.forEach((h, i) => addLamp(h * 10, 'own', `Try ${i + 1}`, 'own')); for (const l of lampPool) l.pop = 0; }
  function setSeg(i, o) { const s = segs[i]; if (!o) { s.on = false; s.pin.soft(false); return s; } Object.assign(s, { on: true, a: o.a || 0, b: o.b == null ? o.a || 0 : o.b, col: o.col || K.white, text: o.text || '' }); s.bar.material = S.mat(s.col); s.head.material = S.mat(s.col); s.head.visible = o.head !== false; s.headOn = o.head !== false; s.pin.inner.textContent = s.text; s.pin.inner.style.setProperty('--who', s.col); s.pin.soft(!!s.text); return s; }
  function segText(i, t) { const s = segs[i]; s.text = t || ''; s.pin.inner.textContent = s.text; s.pin.soft(!!s.text && s.on); }

  // ── the timer (top middle): a time, two dials, or a fraction; a paper strip prints under it ──
  const dialSvg = (n) => {
    let d = '';
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * Math.PI - Math.PI / 2, x = 37 + Math.cos(a) * 29, y = 37 + Math.sin(a) * 29; d += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="${i < Math.min(10, n) ? K.banana : '#4a4458'}" stroke="#fff" stroke-width="1.5"/>`; }
    return `<svg viewBox="0 0 74 74" aria-hidden="true">${d}<text x="37" y="47" text-anchor="middle" font-family="Bungee,Arial Black,sans-serif" font-size="27" fill="#fff">${n}</text></svg>`;
  };
  function watch(o) {
    if (!o) { watchPin.soft(false); G.watch = null; return; }
    G.watch = o;
    let face = '';
    if (o.dials) face = `<div class="bt-dials"><div class="bt-dial">${dialSvg(o.dials[0])}<span class="bt-dial__l">tenths</span></div><span class="bt-dials__plus">+</span><div class="bt-dial">${dialSvg(o.dials[1])}<span class="bt-dial__l">hundredths</span></div></div>`;
    else face = `${o.who ? `<span class="bt-watch__who">${esc(o.who)}</span>` : ''}<span class="bt-watch__n">${esc(o.text)}</span>${o.unit ? `<span class="bt-watch__u">${esc(o.unit)}</span>` : ''}`;
    watchEl.innerHTML = `<div class="bt-watch__face">${face}</div>${o.paper ? `<div class="bt-paper">${o.paper}</div>` : ''}`;
    watchPin.soft(true);
    if (o.pop && !rm()) { watchEl.classList.remove('is-pop'); void watchEl.offsetWidth; watchEl.classList.add('is-pop'); }
  }
  function paper(html) { if (G.watch) watch(Object.assign({}, G.watch, { paper: html, pop: false })); }
  const eqHtml = (t) => String(t).split('=').map((x, i) => `<span>${i ? '<i>=</i>' : ''}${esc(x.trim())}</span>`).join(' ');
  const namesHtml = (h) => threeNames(h).map((x) => `<span>${esc(x)}</span>`).join('<i>·</i> ');
  /** The digits roll, then settle: the same for every time (a time is data, never a score). */
  async function rollTime(my, h, who) {
    const end = fmt(h);
    if (!rm()) for (let k = 0; k < 5; k++) { watch({ text: `0.${String(10 + Math.floor(Math.random() * 89))}`, unit: 'seconds', who }); snd('count', { i: k }); await kit.after(80); if (!ok(my)) return; }
    watch({ text: end, unit: 'seconds', who, pop: true }); snd('place'); cap('time');
    if (kit.settings.readAloud) { try { sfx.say(`${sayDigits(h)} seconds: ${say(h)}`); } catch (_) { /* no speech */ } }
  }
  function boardShow(on) {
    if (!on) { boardPin.soft(false); return; }
    boardEl.innerHTML = G.tagList.map((t) => `<div class="bt-chalk${t.done ? ' is-done' : ''}"><span class="bt-chalk__who">${esc(t.who)}</span><span class="bt-chalk__t">${esc(t.time)}</span></div>`).join('');
    boardPin.soft(true);
  }

  // ── flow ──
  function playList(lv) { return lv.items.filter((d) => !d.spicy && (playAll || !d.extra)); }
  function scoredCount() { let n = 0; for (const lv of levels) for (const d of playList(lv)) if (d.scored !== false) n++; return Math.max(1, n); }
  function hud2() { S.hud.set('tries', `${G.own.length}/${(C.own && C.own.count) || 4}`); S.hud.set('first', firstTry()); }
  function saveOwn() { try { ctx.store.set('own', { own: G.own.slice(), dealt: G.dealt.slice() }); } catch (_) { /* no store */ } }
  function start() {
    const my = ++run;
    hud.level(0, 0);
    if (isRemix) return remixStart(my);
    if (ctx.level > 1) {
      G.li = Math.min(levels.length - 1, Math.max(0, ctx.level - 1)); G.toyDone = true;
      // coming back mid-quest: the crew's lamps return from the save (or Pip's cards stand in)
      let saved = null; try { saved = ctx.store.get('own', null); } catch (_) { /* no store */ }
      const need = levels.slice(0, G.li).reduce((n, lv) => n + lv.items.filter((d) => d.type === 'own').length, 0);
      G.own = saved && Array.isArray(saved.own) ? saved.own.slice(0, need) : [];
      G.dealt = saved && Array.isArray(saved.dealt) ? saved.dealt.slice(0, G.own.length) : [];
      while (G.own.length < need) { G.own.push(timerCfg.cards[G.dealtK++ % timerCfg.cards.length]); G.dealt.push(true); }
      if (G.own.some((h) => h >= 100)) G.railMax = 2000;
      restoreOwn();
    }
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.li];
    G.ii = 0; G.list = playList(lv);
    clearLamps('level'); clearLamps('item');
    const toyNow = !!(G.list[0] && G.list[0].type === 'toy' && !G.toyDone);
    hud.level(toyNow ? 0 : G.li + 1, toyNow ? 0 : levels.length);
    hud.title(`${qTitle} · ${lv.name}`);
    hud2();
    if (toyNow) return itemStart(my);
    resetItemUI(); G.phase = 'intro'; setKeys('go', true); ask('');
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || ''], keys: [{ key: 'space', label: 'PLAY', primary: true }] });
    if (!ok(my)) return;
    if (G.list[0] && G.list[0].type === 'toy') G.ii = 1;
    itemStart(my);
  }
  function resetItemUI() {
    hush(); watch(null); boardShow(false); tilesPin.soft(false); for (const k of ['a', 'b', 'mid']) cardPins[k].soft(false);
    setSeg(0, null); setSeg(1, null); S.progress(null);
    G.choice = null; G.duel = null; G.sign = null; G.task = null; G.guide = null; G.waitKey = null;
    SK.on = false; spark.visible = false; setLamp(false);
    SP.busy = false; SP.x = STATIC_HOME[0]; SP.y = STATIC_HOME[1]; SP.z = STATIC_HOME[2];
    for (const k of Object.keys(kids)) kids[k].spr.setMood('happy');
    lantern(false);
  }
  async function itemStart(my, o = {}) {
    const def = o.def || G.list[G.ii];
    if (!def) return levelDone(my);
    const it = Object.assign({}, def, { li: G.li, ii: G.ii, id: def.id || `${G.li + 1}.${G.ii + 1}` });
    G.item = it;
    G.rung = 0; G.idle = 0; G.misses = 0; G.queue = []; G.usedHint = false; G.noHints = false;
    S.notYet.reset();
    clearLamps('item');
    resetItemUI();
    G.phase = 'busy'; G.busy = true; setKeys('rail', true);
    if (!it.keepZoom) await railReset();
    if (!ok(my)) return;
    G.busy = false;
    const handler = { toy: toyStart, own: ownStart, place: placeStart, card: cardItem, names: namesItem, sum: sumStart, duel: duelStart, sign: signStart, hopTo: hopToStart, build: buildStart }[it.type];
    if (!handler) { G.ii++; return itemStart(my); }
    return handler(my);
  }
  function record(first, o = {}) {
    const it = it0();
    if (it.scored === false || it.spicy || isRemix) return;
    if (G.log.some((r) => r.id === it.id && r.li === it.li)) return;
    G.log.push({ li: G.li, id: it.id, type: it.type, first: !!first, hint: !!G.usedHint });
    if (it.starThree && first && !G.usedHint) G.traps++;
    hud2(); if (first) S.hud.flash('first');
  }
  async function finishItem(my, text, o = {}) {
    G.phase = 'won'; busy(true);
    if (!o.quiet) { snd('great'); S.bump(2); }
    setMood('proud', 3);
    const line = text == null ? it0().after : text;
    if (line) talk(fill(line, o.fill || {}), 'proud');
    await kit.after(rm() ? 1000 : Math.min(3400, 1500 + String(line || '').length * 26));
    if (!ok(my)) return;
    G.busy = false;
    nextItem(my);
  }
  function nextItem(my) {
    if (isRemix) { if (G.remixNext) { const f = G.remixNext; G.remixNext = null; return f(my); } return remixOwn(my); }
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
    if (G.li + 1 >= levels.length) return finish();
    resetItemUI(); G.phase = 'intro'; setKeys('go', true); ask('');
    if (!rm()) S.burst([TOP_X, 9, 0], { count: low ? 16 : 30, up: 8, speed: 8, colors: [K.orange, K.banana, K.white] });
    await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: levels[G.li].name, stars: [stars, 3], lines: [levels[G.li].newIdea || ''], keys: [{ key: 'space', label: 'NEXT LEVEL', primary: true }] });
    if (!ok(my)) return;
    G.li++;
    levelStart(my);
  }
  function tallyUp() { return { scored: scoredCount(), firstTry: firstTry(), traps: G.traps, trapsTotal: levels.reduce((n, lv) => n + playList(lv).filter((d) => d.starThree).length, 0) }; }
  async function finish() {
    const my = run;
    const t = tallyUp();
    const stars = starsFor(t, C.starRule || {});
    resetItemUI(); G.phase = 'done'; setKeys('go', true); ask('');
    if (!G.completed) { G.completed = true; ctx.complete({ stars, score: t.firstTry, data: { own: G.own.slice(), dealt: G.dealt.slice(), firstTry: t.firstTry, traps: t.traps, log: G.log.slice() } }); }
    // every lamp on the rail rings once, left to right, at its spot's pitch
    await railReset({ ms: 250 });
    const lit = lampPool.filter((l) => l.on).sort((a, b) => a.v - b.v);
    cap('board', 2200);
    if (!rm()) S.burst([TOP_X, 9, 0], { count: low ? 20 : 50, up: 10, speed: 9, colors: [K.orange, K.banana, K.white, K.lime] });
    lit.forEach((l, i) => kit.after(160 * i, () => { if (!alive) return; l.pop = 1; note(tones(l.v / 10), 0.3, 0.5); }));
    const need = Math.max(1, Math.ceil((13 / 18) * t.scored));
    const next = stars < 2 ? `For two stars: ${need} answers right on the first try (${t.firstTry} today).`
      : stars < 3 ? 'For three stars: dodge both of Tally\'s traps with no hint.' : 'Same size pieces, then compare. Counted!';
    // lean: a card says at most two short things (docs/design/12): one story beat, then the next star
    const leanNext = stars < 2 ? `Next star: ${need} right on the first try.` : stars < 3 ? 'Next star: dodge both traps, no hint.' : null;
    await kit.cards.finish({ stars, score: t.firstTry, title: 'The Blink Board is full!', lines: S.lean ? [C.doneShort || 'Four times, least to most.', leanNext].filter(Boolean) : [C.done || FALLBACK.done, next] });
    if (!ok(my)) return;
    const spicy = levels.flatMap((lv, li) => lv.items.map((d) => ({ d, li }))).find((x) => x.d.spicy);
    if (spicy && !G.spicyDone) {
      G.phase = 'intro';
      const k = await S.card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY!', title: 'Thousandths', lines: [spicy.d.story || ''], keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'right', label: 'PLAY AGAIN' }] });
      if (!ok(my)) return;
      if (k === 'space') { G.spicyDone = true; G.li = spicy.li; G.list = [spicy.d]; G.ii = 0; G.afterSpicy = true; clearLamps(); return itemStart(my); }
    }
    restart(my);
  }
  function restart(my) {
    G.li = 0; G.toyDone = true; G.log = []; G.traps = 0; G.own = []; G.dealt = []; G.dealtK = 0; G.railMax = 1000; G.botMiss = {};
    clearLamps(); hud2(); levelStart(my);
  }

  // ── free play: the rail is a toy; SLAP sends a spark down it ──
  function toyStart() {
    G.phase = 'toy'; G.toyT = 0; G.toyN = 0; G.flagMode = 'words';
    lantern(true); setKeys('toy'); ask(it0().prompt || GOAL.toy);
  }
  function toyKey(key) {
    G.toyN++;
    if (key === 'space') {
      if (SK.on) return;
      setLamp(true); snd('bell'); cap('spark', 1100); kids.Pip.spr.hop(0.7, 320);
      SK.on = true; SK.v = 0; spark.visible = true;
      kit.tween(SK, { v: G.railMax }, rm() ? 0 : 1100, 'linear').then(() => { if (!alive || G.phase !== 'toy') return; SK.on = false; spark.visible = false; setLamp(false); S.burst([X1, RAIL_Y + 0.5, 0.2], { count: 8, colors: [K.lime, K.limeHi, K.white], speed: 5, up: 5 }); snd('pop'); });
      return;
    }
    move(key);
  }
  async function endToy() {
    const my = run;
    G.toyDone = true; busy(true);
    talk(it0().after || '', 'happy');
    await kit.after(2600);
    if (!ok(my)) return;
    SK.on = false; spark.visible = false; setLamp(false);
    G.busy = false;
    hud.level(G.li + 1, levels.length);
    nextItem(my);
  }

  // ── moving on the rail ──
  function move(key) {
    const it = it0();
    const n = step({ pos: G.pos, zoom: G.zoom, win: G.win }, key, { max: G.railMax, zooms: it.zooms || 1 });
    if (n.did === 'none') return;
    if (G.missLine === G.balTok && n.did !== 'edge') hush();
    if (n.did === 'edge') { snd('bump'); cap('edge', 900); LN.lean = key === 'right' ? 1 : -1; S.rail.flash(key); if (!G.said.edge) { G.said.edge = 1; talk(L_('edge'), 'neutral', 2200); } return; }
    G.moved = true;                    // the finish nudge: the lantern moved since the last LOCK
    if (n.did === 'zoomIn' || n.did === 'zoomOut') {
      G.zoom = n.zoom; G.win = n.win;
      const into = n.did === 'zoomIn';
      snd(into ? 'whooshUp' : 'whooshDown'); cap(into ? 'zoomIn' : 'zoomOut', 1200);
      if (into && !rm()) for (let k = 0; k < 5; k++) kit.after(260 + k * 45, () => { if (alive) snd('tick'); });
      setView(350); setFlag();
      if (into && !G.said.zoomIn && !G.guide) { G.said.zoomIn = 1; talk(L_('zoomIn'), 'happy', 2600); }
      afterMove(); return;
    }
    const winMoved = n.win !== G.win;
    G.zoom = n.zoom; G.win = n.win;
    moveLantern(n.pos, 130);
    LN.sq = 1;
    if (winMoved) setView(260);
    const small = n.zoom > 0;
    note(tones(n.pos / (n.zoom === 2 ? 1 : 10), small ? 1 : 0), 0.16, small ? 0.3 : 0.55);
    if (n.did === 'snap') {
      snd('snap'); cap('snap', 1500);
      if (!rm()) S.burst([xOf(n.pos), RAIL_Y + 0.4, 0.2], { count: 8, colors: [K.banana, K.white, K.orange], speed: 4, up: 4 });
      if (!G.said.snap) { G.said.snap = 1; talk(L_('snap'), 'happy', 2600); }
    } else if (!G.said[small ? 'hopSmall' : 'hop']) { G.said[small ? 'hopSmall' : 'hop'] = 1; cap(small ? 'hopSmall' : (key === 'left' ? 'back' : 'hop'), 1000); }
    setFlag(true);
    if (kit.settings.readAloud && G.flagMode !== 'off') { try { sfx.say(G.flagMode === 'words' ? wordsM(G.pos) : sayDigits(G.pos / 10)); } catch (_) { /* no speech */ } }
    afterMove();
  }
  function afterMove() { guideNow(); }
  function flushQueue() { if (G.busy || !G.queue.length) return; const k = G.queue.shift(); kit.after(30, () => onKey(k)); }

  // ── the start lamp, and a time of the crew's own ──
  function setLamp(on) { G.lampLit = !!on; lamp.material = on ? lampOn : lampOff; lampGlow.visible = !!on; }
  function ownStart(my) {
    const it = it0();
    G.flagMode = 'words';
    if (G.railMax !== 1000 && !G.own.some((h) => h >= 100)) { G.railMax = 1000; setView(300); }
    ask(it.prompt || GOAL.wait, { keys: ['space'] });
    if (calm()) return dealCard(my);
    armLamp();
  }
  function armLamp() {
    G.phase = 'waiting'; setLamp(false); setKeys('wait');
    G.lampT = 0; G.lampWait = timerCfg.waitMin + Math.random() * (timerCfg.waitMax - timerCfg.waitMin);
    SK.on = false; spark.visible = false;
    cap('wait', 1600);
  }
  function lightLamp() {
    G.phase = 'lit'; setLamp(true); G.litAt = now(); setKeys('lit');
    snd('bell'); cap('lamp', 900);
    if (!rm()) S.burst(LAMP_AT, { count: 6, colors: [K.banana, K.bananaHi, K.white], speed: 3, up: 2 });
    SK.on = true; SK.v = 0; spark.visible = true;
  }
  async function lampKey(key) {
    const my = run;
    if (key === 'up' && G.phase === 'waiting') return dealCard(my);
    if (key !== 'space') return;
    const ms = G.phase === 'lit' ? now() - G.litAt : -1;
    const kind = ms < 0 ? 'tooSoon' : classify(ms, timerCfg);
    cap('slap', 600);
    if (kind === 'tooSoon' || kind === 'tooLong') {
      G.phase = 'busy'; busy(true); setLamp(false); SK.on = false; spark.visible = false; G.tooSoon += kind === 'tooSoon' ? 1 : 0;
      if (kind === 'tooSoon') {
        // Pip falls off the start line and laughs: not a miss, not counted, no limit
        snd('duck'); cap('tooSoon', 1800); kids.Pip.tip = 1; kids.Pip.spr.setMood('surprised');
        S.shout('TOO SOON!', [PIP_AT[0] + 2, 5.2, 1], { color: K.bananaHi, size: 40 });
      } else snd('bump');
      talk(L_(kind), 'happy', 2400);
      await kit.after(rm() ? 1200 : 1900);
      if (!ok(my)) return;
      kids.Pip.tip = 0; kids.Pip.spr.setMood('happy');
      if (G.railMax !== 1000 && !G.own.some((h) => h >= 100)) { G.railMax = 1000; setView(300); }
      G.busy = false; armLamp();
      return;
    }
    const h = roundTime(ms);
    SK.on = false; SK.v = ms;
    if (!rm()) S.burst([Math.min(X1, xOf(ms)), RAIL_Y + 0.5, 0.2], { count: 10, colors: [K.lime, K.limeHi, K.white], speed: 5, up: 5 });
    snd('pop'); spark.visible = false; setLamp(false);
    gotTime(my, h, false, kind === 'grew');
  }
  function dealCard(my) {
    const h = timerCfg.cards[G.dealtK++ % timerCfg.cards.length];
    SK.on = false; spark.visible = false; setLamp(false);
    snd('cardOpen');
    gotTime(my, h, true, false);
  }
  async function gotTime(my, h, dealt, grew) {
    const it = it0();
    G.phase = 'busy'; busy(true);
    G.lastTime = h;
    if (h >= 100 && G.railMax < 2000) { G.railMax = 2000; setView(500); }
    await rollTime(my, h, null);
    if (!ok(my)) return;
    const dealtT = dealt ? L_('dealt', { decimal: fmt(h) }) || L_('dealtNote', { decimal: fmt(h) }) : '';
    talk(grew ? L_('grew') : dealt ? (S.lean ? dealtT.replace(/\s*Find its home\.$/, '') : dealtT) : L_('time', { decimal: fmt(h) }), 'happy', 3000);   // lean: the line says "Find a home for …" (one place)
    G.task = { kind: 'own', target: h * 10, dealt, set: it.set || 'own' };
    G.guide = it.guided ? { step: -1 } : null;
    railPhase(my, fill(GOAL.find, { decimal: fmt(h) }));
  }
  /** The rail is live: hop, zoom, lock. */
  function railPhase(my, line) {
    G.phase = 'rail'; G.moved = false; lantern(true); setFlag();
    G.busy = false; setKeys('rail');
    if (G.guide) guideNow(); else ask(line);
    flushQueue();
  }
  /** A guided placement: one short goal at a time; the key that does it glows. */
  function guideNow() {
    if (!G.guide || G.phase !== 'rail' || !G.task) return;
    const tm = G.task.target, tenth = Math.floor(tm / 100) * 100, it = it0();
    const stepK = G.pos === tm ? 3 : G.zoom >= 1 && G.win === Math.min(tenth, G.railMax - 100) ? 2 : G.zoom === 0 && G.pos === tenth ? 1 : 0;
    const want = wantKey();
    for (const r of RAIL) S.rail.glow(r.key, r.key === want);
    if (stepK === G.guide.step) return;
    G.guide.step = stepK;
    const st = it.steps || [];
    const text = stepK === 3 ? GOAL.lockIt : fill(st[stepK] || GOAL.find, { decimal: fmtM(tm) });
    ask(text, { keys: want ? [want] : [] });
  }
  /** The next right key toward the task's spot (the guide's glow, Static's narrowing, the bot). */
  function wantKey() {
    const tk = G.task; if (!tk || G.phase !== 'rail') return null;
    const tm = tk.kind === 'build' ? (G.tagsLeft.length ? G.tagsLeft[0] * 10 : null) : tk.target;
    if (tm == null) return null;
    if (G.pos === tm) return 'space';
    const u = UNIT[G.zoom], stop = Math.floor(tm / u) * u;
    if (G.pos === stop) return 'up';
    if (G.zoom > 0 && (stop < G.win || stop > G.win + u * 10)) return G.pos < stop ? 'right' : 'left';
    return G.pos < stop ? 'right' : 'left';
  }

  // ── a lock on the rail ──
  async function lockNow(my) {
    const tk = G.task, it = it0();
    if (!tk) return;
    G.moved = false;
    cap('slap', 500);
    if (tk.kind === 'build') return buildLock(my);
    let res;
    if (tk.kind === 'sum') res = judgeSum(it, G.pos);
    else if (tk.kind === 'hopTo') res = tk.all ? (tk.set.some((h) => h * 10 === G.pos) ? 'right' : 'off') : judgeHopTo(tk.set, G.pos);
    else res = judgePlace({ target: tk.target, zooms: 2 }, G.pos, G.zoom);
    if (res !== 'right') {
      const line = tk.kind === 'sum' ? L_(res === 'tops' ? 'sumTops' : 'sumOff')
        : tk.kind === 'hopTo' ? L_('hopToOff')
          : res === 'tenthsOnly' ? L_('placeTenthsOnly') : res === 'swapped' ? L_('placeSwapped')
            : L_('placeOff', { flag: wordsM(G.pos), decimal: fmtM(tk.target) });
      if (res === 'swapped' && it.twist === 'tallySeven') { const l = lampPool.find((x) => x.on && x.tag === 'Tally'); if (l) l.pop = 1; }
      return fizz(my, line);
    }
    if (!tk.proof) record(G.misses === 0);
    return homeNow(my);
  }
  /** Open circuit: the lantern fizzles and wobbles, Tally says which kind of miss it was. The lantern stays put. */
  async function fizz(my, line, o = {}) {
    busy(true);
    G.misses++;
    if (!it0().guided && !G.task?.proof) record(false);
    snd('notYet'); cap('fizz', 1100);
    LN.wob = 1;
    if (!rm()) S.burst([xOf(G.pos), RAIL_Y + 1.6, 0.3], { count: 6, colors: [K.gray, K.whiteShade, INK], speed: 3, up: 3 });
    talk(line, 'puzzled'); G.missLine = G.balTok;
    await kit.after(o.ms || 1100);
    if (!ok(my)) return;
    busy(false);
    if (G.misses >= 2 && G.rung < 1 && hintOK()) autoHint();
  }
  /** The spot is right: the lantern's light stays as a lamp, the timer prints the spot's names. */
  async function homeNow(my) {
    const tk = G.task, it = it0();
    busy(true);
    snd('place'); snd('good'); cap('lock', 1300);
    if (!rm()) S.burst([xOf(G.pos), RAIL_Y + 1.6, 0.3], { count: 6, colors: tk.kind === 'own' ? [K.orange, K.orangeHi, K.white] : [K.white, K.banana, K.lime], speed: 5, up: 6 });
    lantern(false);
    for (const r of RAIL) S.rail.glow(r.key, false);
    kids.Pip.spr.hop(0.5, 300); kit.after(120, () => { if (alive) kids.Bo.spr.hop(0.5, 300); });
    let after = it.after, fillO = {};
    if (tk.kind === 'own') {
      const h = tk.target / 10, remix = tk.set === 'remix';
      if (remix) { G.remix.second.push(h); addLamp(tk.target, 'remix', `New ${G.remix.second.length}`, 'remix'); }
      else { G.own.push(h); G.dealt.push(!!tk.dealt); addLamp(tk.target, 'own', `Try ${G.own.length}`, 'own'); saveOwn(); hud2(); S.hud.flash('tries'); }
      paper(namesHtml(h)); cap('names', 1500);
      for (let k = 0; k < 3; k++) kit.after(120 * k, () => { if (alive) snd('type'); });
    } else if (tk.kind === 'place') {
      if (it.twist === 'tallySeven') {
        // Tally's lamp at 0.7 hops over to stand beside the right spot
        const l = lampPool.find((x) => x.on && x.tag === 'Tally');
        if (l) { l.stack = 1; kit.tween(l, { v: tk.target }, rm() ? 0 : 800, 'inOut').then(() => { l.pop = 1; }); }
      }
      addLamp(tk.target, 'park', '', 'item');
      if (!it.zooms && tk.target % 10 === 0 && !tk.sumOf) paper(namesHtml(tk.target / 10));
      if (tk.sumOf) paper(eqHtml(tk.sumOf));
    } else if (tk.kind === 'sum') {
      // the hops group in two colors: the tenths, then the hundredths
      const t = Math.min(it.tenths * 100, tk.target);
      G.zoom = 0; G.win = 0; await setView(350);
      if (!ok(my)) return;
      setSeg(0, { a: 0, b: t, col: K.orange, text: pl(it.tenths, 'tenth'), head: false });
      setSeg(1, { a: t, b: tk.target, col: K.banana, text: pl(it.hundredths, 'hundredth'), head: false });
      addLamp(tk.target, 'park', it.finale ? 'Pip' : '', 'item');
      paper(eqHtml(it.equation || threeNames(it.answer).join(' = ')));
    } else if (tk.kind === 'hopTo') {
      const l = lampPool.find((x) => x.on && x.v === G.pos); if (l) l.pop = 1;
      if (tk.allSame && it.afterAllSame) after = it.afterAllSame;
      if (tk.after) after = tk.after;
    }
    if (tk.done) return tk.done(my);
    finishItem(my, after, { fill: fillO });
  }

  // ── place: a time someone else made ──
  function placeStart(my) {
    const it = it0();
    G.flagMode = it.flag || 'words';
    G.task = { kind: 'place', target: targetM(it) };
    if (it.twist === 'tallySeven') addLamp(700, 'park', 'Tally', 'item');
    watch({ text: it.show || fmtM(G.task.target), unit: /\//.test(it.show || '') ? '' : 'seconds' });
    if (it.story) talk(it.story, 'happy');
    railPhase(my, it.ask || fill(GOAL.find, { decimal: it.show }));
  }

  // ── choice tiles: BACK / NEXT move the light, the pad picks; the rail shows what the answer means ──
  function choose(o) {
    return new Promise((resolve) => {
      const col = o.choices.some((c) => String(c).length > (narrow() ? 10 : 16));
      G.choice = { choices: o.choices, answer: o.answer, sel: 0, off: new Set(), col, resolve };
      tilesEl.className = `bt-tiles${col ? ' is-col' : ''}${o.choices.every((c) => /^[\d/ .,<>=]+$/.test(c)) ? ' is-num' : ''}`;
      renderTiles(); tilesPin.soft(true);
      if (col) watchPin.soft(false);          // a column of sentences needs the timer's place
      G.phase = 'card'; G.busy = false; setKeys('pick');
    });
  }
  function renderTiles(right) {
    const P = G.choice; if (!P) return;
    tilesEl.innerHTML = P.choices.map((c, i) => `<div class="bt-tile${i === P.sel ? ' is-sel' : ''}${P.off.has(i) ? ' is-off' : ''}${right === i ? ' is-right' : ''}">${esc(c)}</div>`).join('');
  }
  function choiceKey(key) {
    const P = G.choice; if (!P) return;
    if (key === 'left' || key === 'right') {
      const n = P.choices.length, d = key === 'right' ? 1 : -1;
      let s = P.sel; for (let k = 0; k < n; k++) { s = (s + d + n) % n; if (!P.off.has(s)) break; }
      P.sel = s; snd('menuMove'); renderTiles();
      if (kit.settings.readAloud) { try { sfx.say(String(P.choices[s])); } catch (_) { /* no speech */ } }
      return;
    }
    if (key === 'space') { snd('menuSelect'); const r = P.resolve; P.resolve = null; if (r) r(P.sel); }
  }
  /** Ask until the right tile is picked; onMiss(i) plays the miss out on the rail. Returns true if the first pick was right. */
  async function cardLoop(my, o) {
    let first = true, tries = 0;
    const P0 = { choices: o.choices, answer: o.answer };
    let offs = new Set();
    for (;;) {
      const p = choose(P0); G.choice.off = offs; if (offs.has(G.choice.sel)) G.choice.sel = [0, 1, 2].find((i) => !offs.has(i)) || 0; renderTiles();
      if (G.rung >= 4 && o.answer != null) { /* Static already crossed one out */ }
      const i = await p;
      if (!ok(my)) return null;
      tries++;
      busy(true);
      if (o.answer == null || i === o.answer) { renderTiles(i); if (G.watch) watchPin.soft(true); return { first, pick: i }; }
      if (first && o.scored !== false) record(false);
      first = false; G.misses++;
      offs = new Set(G.choice.off); offs.add(i);
      snd('notYet');
      tilesPin.soft(false);
      await o.onMiss(i);
      if (!ok(my)) return null;
      if (G.misses >= 2 && G.rung < 1) autoHint();
      if (tries > 6) return { first, pick: o.answer };
    }
  }
  /** What a tile says, as a spot on the rail (thousandths): '38/100', '7 hundredths', '42/10'. null = not a spot. */
  function spotOf(text) {
    let m = /^(\d+)\/(100|10)$/.exec(String(text).trim());
    if (m) return Number(m[1]) * (m[2] === '100' ? 10 : 100);
    m = /^(\d+) hundredths?$/.exec(String(text).trim());
    return m ? Number(m[1]) * 10 : null;
  }
  /** The lantern goes where the answer says (and runs out of rail if the answer is past the end). */
  async function goTo(my, v) {
    G.flagMode = 'decimal';
    await railReset({ ms: 200 }); if (!ok(my)) return;
    lantern(true);
    if (v > G.railMax) {
      moveLantern(G.railMax, 700); snd('whooshUp'); await kit.after(720); if (!ok(my)) return;
      LN.lean = 1; snd('bump'); S.bump(2); cap('edge', 1200); setFlag(true);
      return 'end';
    }
    const tenth = Math.floor(v / 100) * 100;
    for (let p = 100; p <= tenth; p += 100) { moveLantern(p, 110); note(tones(p / 10), 0.12, 0.45); setFlag(); await kit.after(125); if (!ok(my)) return; }
    if (v % 100) {
      G.zoom = 1; G.win = Math.min(tenth, G.railMax - 100); snd('whooshUp'); await setView(320); if (!ok(my)) return;
      for (let p = tenth + 10; p <= v; p += 10) { moveLantern(p, 90); note(tones(p / 10, 1), 0.1, 0.3); setFlag(); await kit.after(100); if (!ok(my)) return; }
    }
    setFlag(true);
    return 'spot';
  }
  /** A bar counts up to v in hundredths: the answer, as pieces you can see. */
  async function countTo(my, v, col = K.orange) {
    await railReset({ ms: 200 }); if (!ok(my)) return;
    const s = setSeg(0, { a: 0, b: 0, col, text: '0 hundredths' });
    const n = Math.floor(v / 100);
    for (let k = 1; k <= n; k++) { s.b = k * 100; segText(0, `${k * 10} hundredths`); note(tones(k * 10), 0.12, 0.45); await kit.after(rm() ? 60 : 150); if (!ok(my)) return; }
    if (v % 100) { s.b = v; segText(0, `${v / 10} hundredths`); note(tones(v / 10, 1), 0.12, 0.4); await kit.after(200); }
  }
  async function spotMiss(my, text, line, nullLine) {
    const v = spotOf(text);
    if (v == null) {
      // not a spot at all (11/110): the rail tries to cut itself into odd pieces and gives up
      G.jit = 1; snd('bump'); cap('boing', 1300);
      talk(nullLine || line, 'puzzled');
      await kit.after(1500); G.jit = 0;
      return;
    }
    const r = await goTo(my, v); if (!ok(my)) return;
    snd('notYet'); cap('fizz', 1100); LN.wob = 1;
    talk(r === 'end' ? L_('railEnd') : line, 'puzzled');
    await kit.after(1900); if (!ok(my)) return;
    lantern(false); await railReset({ ms: 250 });
  }
  async function cardItem(my) {
    const it = it0();
    const order = !!it.board;
    G.flagMode = 'decimal';
    if (order && !lampPool.some((l) => l.on && l.scope === 'level')) placeBoard(it.board);
    if (!order) { const m = /(\d\.\d+)/.exec(it.ask || ''); if (m) addLamp(parse(m[1]) * 10, 'park', '', 'item'); }
    ask(it.ask || '');
    const res = await cardLoop(my, { choices: it.choices, answer: it.answer, onMiss: async (i) => {
      if (order) { await ringOrder(my, it.choices[i]); talk(L_('duelLonger'), 'puzzled'); await kit.after(1500); }
      else await spotMiss(my, it.choices[i], L_('placeOff', { flag: wordsM(spotOf(it.choices[i]) || 0) }), L_('duelLonger'));
    } });
    if (!res || !ok(my)) return;
    if (res.first) record(true);
    tilesPin.soft(false);
    if (order) await ringOrder(my, it.choices[res.pick]);
    else { const v = spotOf(it.choices[res.pick]); if (v != null) await countTo(my, v); }
    if (!ok(my)) return;
    finishItem(my);
  }
  function placeBoard(id) { const b = boards[id]; if (!b) return; b.list.forEach((x, i) => addLamp(b.hundredths[i] * 10, /no name/i.test(x.who) ? 'fuzzy' : 'park', /no name/i.test(x.who) ? '?' : x.who, 'level')); for (const l of lampPool) l.pop = 0; }
  /** A spark visits the lamps in the order the tile reads them: left to right is one smooth sweep, anything else zigzags. */
  async function ringOrder(my, text) {
    const vals = String(text).split(',').map((x) => parse(x) * 10);
    SK.on = false; spark.visible = true; SK.v = vals[0];
    for (const v of vals) {
      await kit.tween(SK, { v }, rm() ? 0 : 240, 'inOut'); if (!ok(my)) return;
      const l = lampPool.find((x) => x.on && x.v === v); if (l) l.pop = 1;
      note(tones(v / 10), 0.22, 0.5); cap('ring', 700);
      await kit.after(150); if (!ok(my)) return;
    }
    spark.visible = false;
  }
  async function namesItem(my) {
    const it = it0();
    const h = G.own.length ? G.own[G.own.length - 1] : timerCfg.cards[0];
    const N = makeNames(h, C.seed || 1);
    const f = { decimal: fmt(h), hundredths: h };
    G.flagMode = 'decimal';
    watch({ text: fmt(h), unit: 'seconds' });
    ask(fill(it.ask || '', f));
    const res = await cardLoop(my, { choices: N.choices, answer: N.answer, onMiss: (i) => spotMiss(my, N.choices[i], L_('placeOff', { flag: wordsM(spotOf(N.choices[i]) || 0) }), L_('placeSwapped')) });
    if (!res || !ok(my)) return;
    if (res.first) record(true);
    tilesPin.soft(false);
    await countTo(my, h * 10);
    if (!ok(my)) return;
    finishItem(my, it.after, { fill: f });
  }

  // ── sum: two dials, added by hopping ──
  async function sumStart(my) {
    const it = it0();
    G.flagMode = it.flag || 'decimal';
    watch({ dials: [it.tenths, it.hundredths] });
    if (it.finale && !lampPool.some((l) => l.on && l.v === 380)) addLamp(380, 'park', 'Bo', 'item');
    if (it.story) talk(it.story, 'happy');
    let proof = false;
    if (it.predict) {
      ask(it.predict.ask);
      const res = await cardLoop(my, { choices: it.predict.choices, answer: it.predict.answer, onMiss: (i) => spotMiss(my, it.predict.choices[i], L_('sumTops')) });
      if (!res || !ok(my)) return;
      record(res.first);
      tilesPin.soft(false); proof = true;
      talk(L_(res.first ? 'predictRight' : 'predictSurprise'), 'happy', 2600);
      await railReset({ ms: 200 }); if (!ok(my)) return;
    }
    G.task = { kind: 'sum', target: it.answer * 10, proof };
    G.guide = it.guided && !it.predict ? { step: -1 } : null;
    railPhase(my, proof ? it.prompt || it.ask : it.ask || it.prompt);
  }

  // ── duel: bet on a time, then the race runs on the rail ──
  function duelCard(el, d, o = {}) {
    el.style.setProperty('--who', WHO_COL[d.who] || (/no name/i.test(d.who) ? K.fuzz : K.white));
    el.innerHTML = `${d.who ? `<span class="bt-dcard__who${String(d.who).length > 8 ? ' is-long' : ''}">${esc(d.who)}</span>` : ''}<span class="bt-dcard__t">${esc(d.show)}</span><span class="bt-dcard__h">${o.sub ? esc(o.sub) : ''}</span>`;
  }
  function renderDuel() {
    const D = G.duel; if (!D) return;
    const pick = D.opts[D.sel];
    for (const k of ['a', 'b']) { duelCard(cardEls[k], D[k], { sub: D.sub[k] }); cardEls[k].className = `bt-dcard${pick === k && !D.locked ? ' is-sel' : ''}${D.right === k ? ' is-right' : ''}`; cardPins[k].soft(true); }
    if (D.tie) { cardEls.mid.textContent = 'TIE'; cardEls.mid.className = `bt-mid${pick === 'tie' && !D.locked ? ' is-sel' : ''}${D.right === 'tie' ? ' is-right' : ''}`; cardPins.mid.soft(true); }
    else cardPins.mid.soft(false);
  }
  function duelStart(my) {
    const it = it0();
    G.duel = { a: it.a, b: it.b, tie: !!it.tie, opts: it.tie ? ['a', 'tie', 'b'] : ['a', 'b'], sel: 0, tries: 0, raced: false, sub: {}, right: null, locked: false };
    renderDuel();
    if (it.story) talk(it.story, it.twist ? 'proud' : 'happy');
    G.phase = 'duel'; setKeys('duel'); ask(it.ask || GOAL.duel);
  }
  function duelKey(key) {
    const D = G.duel; if (!D) return;
    if (key === 'left' || key === 'right') { const n = D.opts.length; D.sel = (D.sel + (key === 'right' ? 1 : -1) + n) % n; snd('menuMove'); renderDuel(); if (kit.settings.readAloud) { const k = D.opts[D.sel]; try { sfx.say(k === 'tie' ? 'a tie' : `${D[k].who}: ${sayDigits(D[k].hundredths)}`); } catch (_) { /* no speech */ } } return; }
    if (key === 'space') duelGo(run);
  }
  async function duelGo(my) {
    const D = G.duel, it = it0();
    const pick = D.opts[D.sel];
    busy(true); D.tries++; D.locked = true; D.pick = pick; renderDuel();
    const res = judgeDuel(it, pick);
    if (D.tries === 1) record(res === 'right');
    if (!D.raced) { hush(); await race(my, it); if (!ok(my)) return; D.raced = true; }
    if (res === 'right') {
      D.right = pick; renderDuel();
      return finishItem(my);
    }
    G.misses++;
    snd('notYet');
    talk(L_(res === 'tie' ? 'duelTie' : 'duelLonger'), 'puzzled');
    await kit.after(2300); if (!ok(my)) return;
    D.locked = false; renderDuel();
    G.phase = 'duel'; ask(GOAL.again); setKeys('again'); busy(false);
  }
  /** The window that shows both finishes: the tenth that ends at (or holds) the greater time. */
  const raceWin = (a, b) => { const hi = Math.max(a, b), lo = Math.min(a, b); const w = Math.max(0, Math.ceil(hi / 100) * 100 - 100); return lo >= w ? w : null; };
  /** The proof, every time: two bars grow from 0 at one speed, hundredth by hundredth inside the zoomed tenth. */
  async function race(my, it) {
    const A = it.a.hundredths * 10, B = it.b.hundredths * 10;
    const colA = WHO_COL[it.a.who] || K.orange, colB = WHO_COL[it.b.who] === colA ? K.banana : (WHO_COL[it.b.who] || K.banana);
    const short = (w) => (/no name/i.test(w) ? '?' : String(w).split(',')[0].toUpperCase());
    await railReset({ ms: 200 }); if (!ok(my)) return;
    setLamp(true); snd('bell'); cap('race', 1500);
    const sa = setSeg(0, { a: 0, b: 0, col: colA, text: short(it.a.who) }), sb = setSeg(1, { a: 0, b: 0, col: colB, text: short(it.b.who) });
    const w = raceWin(A, B);
    const pre = w == null ? Math.min(A, B) : w;
    if (pre > 0) { const ms = rm() ? 0 : 500 + pre * 1.6; kit.tween(sa, { b: Math.min(A, pre) }, ms, 'linear'); await kit.tween(sb, { b: Math.min(B, pre) }, ms, 'linear'); if (!ok(my)) return; }
    if (w != null) { G.zoom = 1; G.win = w; snd('whooshUp'); cap('zoomIn', 1000); await setView(380); if (!ok(my)) return; }
    setLamp(false);
    // hundredth by hundredth: the smaller time stops first
    let first = true;
    const stepMs = rm() ? 40 : 135;
    for (let p = pre + 10; p <= Math.max(A, B); p += 10) {
      if (p <= A) { sa.b = p; segText(0, `${p / 10} hundredths`); }
      if (p <= B) { sb.b = p; segText(1, `${p / 10} hundredths`); }
      note(tones(p / 10, 1), 0.09, 0.3);
      await kit.after(stepMs); if (!ok(my)) return;
      if (first && (p === A || p === B) && A !== B) { first = false; await tacoFor(my, A < B ? it.a.who : it.b.who, p); if (!ok(my)) return; }
    }
    segText(0, `${A / 10} hundredths`); segText(1, `${B / 10} hundredths`);
    G.duel.sub = { a: `${A / 10}/100`, b: `${B / 10}/100` }; renderDuel();
    if (A === B) {
      // one spot, two names: the two bump helmets on the same post
      snd('latchOn'); snd('bell'); cap('equals', 1700); S.bump(2);
      if (!rm()) S.burst([xOf(A), RAIL_Y + 1, 0.4], { count: 8, colors: [K.white, K.banana], speed: 4, up: 4 });
      S.shout('BONK!', [Math.min(X1 - 2, xOf(A)), RAIL_Y + 3.4, 0.4], { color: K.bananaHi, size: 44 });
    }
    await kit.after(rm() ? 500 : 800);
  }
  /** The one who stopped first is already eating a taco. */
  async function tacoFor(my, who) {
    snd('horn'); cap('taco', 1600);
    const kid = kids[who];
    if (kid) { kid.spr.setMood('taco'); kid.spr.hop(0.6, 300); kid.moodT = 6; S.shout('CRUNCH!', [kid.at[0] + 1.2, 5.4, kid.at[2]], { color: K.bananaHi, size: 40 }); }
    else if (/no name/i.test(who)) { snd('staticGiggle'); cap('static', 1600); stat.hop(0.8, 300); S.shout('KSSH!', [SP.x + 2, SP.y + 0.6, SP.z], { color: K.limeHi, size: 38 }); }
    else { tally.hop(0.6, 300); S.shout('CRUNCH!', [TALLY_AT[0] - 1.5, 5.6, 1], { color: K.bananaHi, size: 40 }); }
    await kit.after(rm() ? 200 : 520);
  }

  // ── sign: turn the sign in the gap between the two times ──
  function renderSign(cls = '') {
    const Sg = G.sign; if (!Sg) return;
    const cur = Sg.sel < 0 ? '?' : Sg.opts[Sg.sel];
    cardEls.mid.textContent = cur; cardEls.mid.className = `bt-mid is-sign${Sg.sel < 0 ? ' is-blank' : ''} ${cls}`; cardPins.mid.soft(true);
  }
  const SIGN_SAY = { '>': 'is greater than', '<': 'is less than', '=': 'is equal to' };
  async function signStart(my) {
    const it = it0();
    const a = parse(it.left) * 10, b = parse(it.right) * 10;
    duelCard(cardEls.a, { who: '', show: it.left }, { sub: `${a / 10}/100` }); duelCard(cardEls.b, { who: '', show: it.right }, { sub: `${b / 10}/100` });
    cardEls.a.className = cardEls.b.className = 'bt-dcard'; cardPins.a.soft(true); cardPins.b.soft(true);
    G.sign = { opts: it.choices || ['>', '<', '='], answer: it.answer, sel: -1, off: new Set() };
    renderSign();
    // the two times stay on the rail behind the sign, in hundredths
    const w = raceWin(a, b);
    if (w != null) { G.zoom = 1; G.win = w; }
    setView(300);
    setSeg(0, { a: 0, b: a, col: K.redHi, text: `${a / 10} hundredths` }); setSeg(1, { a: 0, b, col: K.cyan, text: `${b / 10} hundredths` });
    G.phase = 'sign'; G.busy = false; setKeys('sign'); ask(it.ask || GOAL.sign);
  }
  async function signKey(key) {
    const Sg = G.sign, it = it0(), my = run; if (!Sg) return;
    if (key === 'left' || key === 'right') {
      const n = Sg.opts.length, d = key === 'right' ? 1 : -1;
      let s = Sg.sel < 0 ? (d > 0 ? -1 : 0) : Sg.sel;
      for (let k = 0; k < n; k++) { s = (s + d + n) % n; if (!Sg.off.has(s)) break; }
      Sg.sel = s; snd('menuMove'); renderSign();
      if (kit.settings.readAloud) { try { sfx.say(`${it.left} ${SIGN_SAY[Sg.opts[s]]} ${it.right}`); } catch (_) { /* no speech */ } }
      return;
    }
    if (key !== 'space') return;
    if (Sg.sel < 0) { S.notYet('space', { right: 'right', shout: false }); return; }
    busy(true);
    if (Sg.sel === Sg.answer) {
      record(G.misses === 0);
      renderSign('is-right'); snd('place'); snd('good');
      if (!rm()) S.burst([TOP_X, 9.7, 0], { count: 8, colors: [K.lime, K.white, K.banana], speed: 4, up: 5 });
      return finishItem(my);
    }
    record(false); G.misses++;
    snd('notYet'); cap('swing', 1300); renderSign('is-swing');
    talk(L_('signOff'), 'puzzled');
    await kit.after(1500); if (!ok(my)) return;
    renderSign(); busy(false);
    if (G.misses >= 2 && G.rung < 1) autoHint();
  }

  // ── hopTo: the smallest number of the crew's own ──
  function hopToStart(my, o = {}) {
    const it = it0();
    const set = o.set || G.own;
    G.flagMode = 'words';
    G.task = { kind: 'hopTo', set, target: Math.min(...set) * 10, allSame: new Set(set).size === 1, after: o.after, done: o.done };
    railPhase(my, o.ask || it.ask || GOAL.hopTo);
  }

  // ── build: four times, four homes ──
  function buildStart(my) {
    const it = it0();
    const b = boards[it.board] || boards.meet;
    G.flagMode = 'words';
    G.tagList = b.list.map((x, i) => ({ who: /no name/i.test(x.who) ? '?' : x.who, time: x.time, h: b.hundredths[i], done: false }));
    G.tagsLeft = G.tagList.map((t) => t.h);
    G.task = { kind: 'build', target: null };
    boardShow(true);
    if (it.story) talk(it.story, 'happy');
    S.progress(`${G.tagsLeft.length} to go`);
    railPhase(my, it.prompt || GOAL.build);
  }
  async function buildLock(my) {
    const it = it0();
    const i = judgeBuild(G.tagsLeft, G.pos);
    if (i < 0) return fizz(my, L_('buildOff'));
    busy(true);
    const h = G.tagsLeft[i]; G.tagsLeft.splice(i, 1);
    const tag = G.tagList.find((t) => t.h === h && !t.done); if (tag) tag.done = true;
    const fuzzy = tag && tag.who === '?';
    addLamp(G.pos, fuzzy ? 'fuzzy' : 'park', tag ? tag.who : '', 'level');
    snd('place'); cap('lock', 1100); boardShow(true);
    if (!rm()) S.burst([xOf(G.pos), RAIL_Y + 1.6, 0.3], { count: 6, colors: [K.white, K.banana, K.lime], speed: 5, up: 6 });
    if (fuzzy) { snd('pop'); snd('staticGiggle'); cap('static', 1600); stat.hop(0.8, 320); setMood('surprised', 2.4); }
    S.progress(G.tagsLeft.length ? `${G.tagsLeft.length} to go` : null);
    if (!G.tagsLeft.length) { record(G.misses === 0); lantern(false); return finishItem(my); }
    await kit.after(500); if (!ok(my)) return;
    lantern(false);
    await railReset({ ms: 250 }); if (!ok(my)) return;
    lantern(true); busy(false);
  }

  // ── input ──
  const QUEUE_OK = new Set(['rail', 'toy']);
  function canAct() { return !S.cardOpen && !kit.cards.open && alive; }
  function onKey(key) {
    if (!canAct()) return;
    if (G.waitKey) { if (key === 'space') { snd('menuSelect'); G.waitKey(); } return; }
    const ph = G.phase;
    if (G.busy) { if (QUEUE_OK.has(ph) && G.queue.length < 3) G.queue.push(key); return; }
    G.idle = 0;
    const my = run;
    if (ph === 'toy') return toyKey(key);
    if (ph === 'waiting' || ph === 'lit') return lampKey(key);
    if (ph === 'rail') return key === 'space' ? lockNow(my) : move(key);
    if (ph === 'card') return choiceKey(key);
    if (ph === 'duel') return duelKey(key);
    if (ph === 'sign') return signKey(key);
  }
  const offs = [];
  for (const k of ['up', 'left', 'right', 'space']) offs.push(keys.on(k, () => onKey(k)));
  offs.push(keys.on('f', () => onHint()));
  // finish nudge: a lantern moved and left standing waits for LOCK (never says whether the spot is right),
  // but only once the rail is zoomed as deep as the time needs: on a coarser rail the next step is UP, not LOCK
  const depthOf = (m) => (m % 100 === 0 ? 0 : m % 10 === 0 ? 1 : 2);
  function lockDepth() {
    const tk = G.task; if (!tk) return 0;
    const ms = tk.kind === 'build' ? (G.tagsLeft || []).map((h) => h * 10) : tk.kind === 'hopTo' ? (tk.set || []).map((h) => h * 10) : [tk.target];
    return ms.length ? Math.min(...ms.map(depthOf)) : 0;
  }
  offs.push(S.rail.nudge('space', () => G.phase === 'rail' && !G.busy && !G.guide && !!G.task && !!G.moved && G.zoom >= lockDepth()));

  // ── hints (F): point → a question → another example → Static does the first part (spec §7) ──
  function hintOK() { return ['rail', 'card', 'duel', 'sign'].includes(G.phase) && !G.busy && !isRemix && !G.noHints && !(G.item && G.item.spicy); }
  function ladder() {
    const it = it0();
    const k = it.type === 'own' ? 'own' : it.type === 'sum' ? 'sum' : it.type === 'duel' || (it.type === 'card' && it.board) ? 'duel' : it.type === 'sign' ? 'sign' : it.type === 'build' ? 'build' : 'place';
    return hintsCfg[k] || hintsCfg.place || [];
  }
  function autoHint() { if (G.rung < 1 && hintOK()) { G.rung = 1; staticPoint(); } }
  function staticPoint() {
    snd('hint'); snd('staticGiggle');
    hud.describe(ladder()[0] || '');
    const want = G.phase === 'rail' ? wantKey() : G.phase === 'sign' || G.phase === 'card' || G.phase === 'duel' ? 'right' : null;
    if (G.phase === 'rail') { SP.busy = true; kit.tween(SP, { x: Math.min(X1, Math.max(X0, xOf(G.pos))) + 0.2, y: RAIL_Y + 4.3, z: 0.6 }, rm() ? 0 : 500, 'inOut'); kit.after(2600, () => { if (alive) { SP.busy = false; kit.tween(SP, { x: STATIC_HOME[0], y: STATIC_HOME[1], z: STATIC_HOME[2] }, rm() ? 0 : 500, 'inOut'); } }); }
    else stat.hop(0.9, 320);
    if (want) { S.rail.glow(want, true); const item = G.item; kit.after(3000, () => { if (alive && G.item === item && !G.guide) S.rail.glow(want, false); }); }
  }
  function onHint() {
    if (!canAct() || !hintOK()) return;
    const it = it0(), lad = ladder();
    G.rung = Math.min(4, G.rung + 1); G.usedHint = true; G.hints++; G.idle = 0;
    if (G.rung === 1) return staticPoint();
    snd('hint');
    if (G.rung < 4) return talk(lad[G.rung - 1] || '', 'happy', 4200);
    talk(lad[3] || '', 'happy', 3600); snd('staticGiggle'); stat.hop(0.8, 300);
    // Static does the first part; the child finishes
    if (G.phase === 'rail' && G.task) {
      const tm = G.task.kind === 'build' ? (G.tagsLeft[0] || 0) * 10 : G.task.target;
      const tenth = Math.floor(tm / 100) * 100;
      G.zoom = 0; G.win = 0; setView(300); moveLantern(tenth, 500); setFlag(); guideNow();
    } else if (G.phase === 'duel' && G.duel) { G.duel.sub.a = `${it.a.hundredths}/100`; renderDuel(); }
    else if (G.phase === 'sign' && G.sign) { const w = G.sign.opts.findIndex((x, i) => i !== G.sign.answer && !G.sign.off.has(i)); if (w >= 0) { G.sign.off.add(w); if (G.sign.sel === w) G.sign.sel = -1; renderSign(); } }
    else if (G.phase === 'card' && G.choice && G.choice.answer != null) { const w = G.choice.choices.findIndex((x, i) => i !== G.choice.answer && !G.choice.off.has(i)); if (w >= 0) { G.choice.off.add(w); if (G.choice.sel === w) G.choice.sel = G.choice.answer === 0 ? (w === 1 ? 2 : 1) : 0; if (G.choice.off.has(G.choice.sel)) G.choice.sel = G.choice.answer; renderTiles(); } }
  }

  // ── remix: change one thing, make three new times, compare the two sets (spec §8) ──
  async function remixStart(my) {
    hud.title(`${qTitle} · Slap remix`);
    let saved = null; try { saved = ctx.store.get('own', null); } catch (_) { /* no store */ }
    const mine2 = saved && Array.isArray(saved.own) && saved.own.length;
    G.own = mine2 ? saved.own.slice(0, 4) : timerCfg.cards.slice(0, 3);
    G.dealt = G.own.map(() => true); G.dealtK = mine2 ? 0 : 3;
    if (G.own.some((h) => h >= 100)) G.railMax = 2000;
    G.remix = { change: '', second: [] };
    G.item = { type: 'card', id: 'remix.change', scored: false };
    restoreOwn(); resetItemUI(); await railReset({ ms: 0 });
    ask(remixCfg.ask || 'What will you change about your tap?');
    const res = await cardLoop(my, { choices: remixCfg.changes.map((c) => c.charAt(0).toUpperCase() + c.slice(1)), answer: null, scored: false, onMiss: async () => {} });
    if (!res || !ok(my)) return;
    G.remix.change = remixCfg.changes[res.pick]; tilesPin.soft(false);
    remixOwn(my);
  }
  function remixOwn(my) {
    if (G.remix.second.length >= 3) return remixCompare(my);
    resetItemUI();
    G.item = { type: 'own', id: `remix.own${G.remix.second.length}`, scored: false, set: 'remix', prompt: GOAL.remixNew, after: '' };
    G.misses = 0; G.rung = 0; G.busy = false;
    G.flagMode = 'words';
    ask(GOAL.remixNew, { keys: ['space'] });
    S.progress(`New ${G.remix.second.length + 1} of 3`);
    if (calm()) return dealCard(my);
    armLamp();
  }
  async function remixCompare(my) {
    resetItemUI(); S.progress(null);
    await railReset({ ms: 250 }); if (!ok(my)) return;
    const first = G.own.slice(), second = G.remix.second.slice();
    const a = Math.min(...first), b = Math.min(...second);
    G.item = { type: 'hopTo', id: 'remix.a', scored: false };
    hopToStart(my, { set: first, ask: GOAL.remixA, done: async (m1) => {
      await kit.after(900); if (!ok(m1)) return;
      resetItemUI(); await railReset({ ms: 250 }); if (!ok(m1)) return;
      G.item = { type: 'hopTo', id: 'remix.b', scored: false }; G.misses = 0;
      hopToStart(m1, { set: second, ask: GOAL.remixB, done: async (m2) => {
        await kit.after(900); if (!ok(m2)) return;
        resetItemUI();
        const signs = ['>', '<', '='];
        G.item = { type: 'sign', id: 'remix.sign', scored: false, left: fmt(a), right: fmt(b), choices: signs, answer: signs.indexOf(compare(a, b)), after: fill(LINES.remixSmall, { a: fmt(a), b: fmt(b) }) };
        G.misses = 0;
        G.remixNext = remixAdd;
        signStart(m2);
      } });
    } });
  }
  async function remixAdd(my) {
    resetItemUI();
    const a = G.remix.second[0], b = G.remix.second[1], sum = a + b;
    if (sum > 100 && G.railMax < 2000) G.railMax = 2000;
    await railReset({ ms: 300 }); if (!ok(my)) return;
    G.item = { type: 'place', id: 'remix.add', scored: false, target: sum, show: `${fmt(a)} + ${fmt(b)}`, flag: 'decimal', after: fill(LINES.remixSum, { a: `${a}/100`, b: `${b}/100`, sum, decimal: fmt(sum) }) };
    G.misses = 0; G.flagMode = 'decimal';
    G.task = { kind: 'place', target: sum * 10, sumOf: `${a}/100 + ${b}/100 = ${sum}/100`, done: remixDone };
    watch({ text: `${fmt(a)} + ${fmt(b)}`, unit: '' });
    railPhase(my, fill(GOAL.remixAdd, { a: fmt(a), b: fmt(b) }));
  }
  async function remixDone(my) {
    talk(it0().after || LINES.remixDone, 'proud');
    try {
      const list = ctx.store.get(remixCfg.saveKey || 'myTimes', []) || [];
      list.push({ change: G.remix.change, first: G.own.slice(), second: G.remix.second.slice() });
      ctx.store.set(remixCfg.saveKey || 'myTimes', list.slice(-(remixCfg.maxSaved || 5)));
    } catch (_) { /* no store */ }
    await kit.after(2800); if (!ok(my)) return;
    G.phase = 'done'; setKeys('go', true); ask('');
    if (!G.completed) { G.completed = true; ctx.progress(1, 'remix done'); ctx.complete({ stars: 3, score: G.remix.second.length, data: { remix: true, change: G.remix.change, first: G.own.slice(), second: G.remix.second.slice() } }); }
    await kit.cards.finish({ stars: 3, title: 'Slap remix!', lines: [LINES.remixDone] });
    if (!ok(my)) return;
    G.completed = false; clearLamps(); remixStart(++run);
  }

  // ── per frame ──
  const TICK_WHITE = '#ffffff', TICK_BIG = K.orange;
  function writeRail(t) {
    let n = 0;
    const jit = G.jit && !rm() ? 1 : 0;
    const put = (v, w, h, y, col) => {
      if (n >= 178) return;
      const x = xOf(v) + (jit ? Math.sin(t * 40 + v) * 0.12 : 0);
      if (x < X0 - 0.3 || x > X1 + 0.3) return;
      tickIns.set(n++, x, y, 0, w, h, 0.42, 0, col);
    };
    const a = Math.max(0, VW.a - VW.span * 0.02), b = Math.min(G.railMax, VW.a + VW.span * 1.02);
    // tenths: a post from the ground to the rail; wholes and halves are taller and orange
    for (let v = Math.ceil(a / 100) * 100; v <= b; v += 100) {
      const big = v % 500 === 0;
      put(v, big ? 0.6 : 0.36, RAIL_Y + (big ? 0.6 : -0.3), (RAIL_Y + (big ? 0.6 : -0.3)) / 2, big ? TICK_BIG : K.whiteShade);
    }
    // hundredths grow out of the rail as the window closes in on one tenth
    const k1 = Math.max(0, Math.min(1, (420 - VW.span) / 300));
    if (k1 > 0.02) for (let v = Math.ceil(a / 10) * 10; v <= b; v += 10) { if (v % 100 === 0) continue; const hh = (v % 50 === 0 ? 1.15 : 0.8) * k1; put(v, 0.16, hh, RAIL_Y - 0.5 - hh / 2, K.grayShade); }
    const k2 = Math.max(0, Math.min(1, (42 - VW.span) / 30));
    if (k2 > 0.02) for (let v = Math.ceil(a); v <= b; v += 1) { if (v % 10 === 0) continue; const hh = (v % 5 === 0 ? 0.8 : 0.55) * k2; put(v, 0.1, hh, RAIL_Y - 0.5 - hh / 2, K.gray); }
    tickIns.count(n); tickIns.commit();
    // labels: 0, the halves and the wholes; zoomed in, the two ends of the window
    const want = [];
    for (let v = 0; v <= G.railMax; v += 500) want.push(v);
    if (G.zoom) { const W = UNIT[G.zoom] * 10; for (const v of [G.win, G.win + W]) if (!want.includes(v)) want.push(v); }
    let li = 0;
    for (const v of want) { if (li >= labPins.length) break; if (!inView(v, 0.25)) continue; const r = labPins[li++]; r.v = v; const txt = fmtM(v); if (r.txt !== txt) { r.txt = txt; r.pin.inner.textContent = txt; r.pin.inner.classList.toggle('is-s', txt.length > 3); } if (!r.pin.on) r.pin.soft(true); }
    for (; li < labPins.length; li++) if (labPins[li].pin.on) labPins[li].pin.soft(false);
  }
  function writeMini() {
    const k = MV.k;
    miniG.visible = k > 0.02;
    for (const l of miniLines) l.visible = miniG.visible;
    if (!miniG.visible) return;
    miniG.scale.set(1, Math.max(0.05, k), 1);
    const mx = (v) => MX0 + (v / G.railMax) * MLEN;
    let n = 0;
    for (let v = 0; v <= G.railMax; v += 100) { const big = v % 500 === 0; miniTicks.set(n++, mx(v), 0, 0, big ? 0.14 : 0.08, big ? 0.7 : 0.42, 0.22, 0, big ? TICK_BIG : TICK_WHITE); }
    miniTicks.count(n); miniTicks.commit();
    const w = Math.max(0.16, (VW.span / G.railMax) * MLEN), c = mx(VW.a + VW.span / 2);
    miniBox.scale.x = w; miniBox.position.x = c;
    miniDot.position.x = mx(LN.v);
    // two lime lines open the box out onto the big rail (a magnifying glass, never a cut)
    [[c - w / 2, X0], [c + w / 2, X1]].forEach(([xa, xb], i) => {
      const ya = MINI_Y - 0.45 * k, yb = RAIL_Y + 0.05, dx = xb - xa, dy = yb - ya, len = Math.hypot(dx, dy), l = miniLines[i];
      l.position.set((xa + xb) / 2, (ya + yb) / 2, -0.25); l.scale.x = len; l.rotation.z = Math.atan2(dy, dx);
      l.material.opacity = 0.5 * k;
    });
  }
  let lastDescribed = '', frameN = 0;
  S.onFrame((dt, t) => {
    if (!alive) return;
    if (frameN++ % 20 === 0) S.shell.classList.toggle('bt-tight', S.view.clientWidth < 900);
    // the lantern: hops in an arc, leans at the end of the rail, wobbles on an open circuit
    LN.v = LN.from + (G.pos - LN.from) * LN.k;
    LN.hop = rm() ? 0 : Math.sin(Math.PI * LN.k) * (G.zoom ? 0.28 : 0.6) * (LN.k < 1 ? 1 : 0);
    LN.lean *= Math.pow(0.002, dt); LN.wob = Math.max(0, LN.wob - dt * 1.1); LN.sq = Math.max(0, LN.sq - dt * 5);
    const lx = Math.min(X1 + 0.3, Math.max(X0 - 0.3, xOf(LN.v)));
    lanG.visible = LN.show;
    lanG.position.set(lx, RAIL_Y + LN.hop, 0.1);
    lanG.rotation.z = rm() ? 0 : -LN.lean * 0.3 + Math.sin(LN.wob * 19) * 0.1 * Math.min(1, LN.wob * 3);
    const sq = rm() ? 0 : LN.sq * 0.14; lanG.scale.set(1 + sq * 0.6, 1 - sq, 1);
    // the flag flips to the left of the lantern on the right part of the rail, so it never leaves the view
    const right = lx > X0 + LEN * 0.45;
    flagPin.o.anchor = right ? 'bottom-right' : 'bottom-left'; flagPin.o.offset = [right ? 16 : -16, -4];
    writeRail(t); writeMini();
    // lamps (a tag steps up when its neighbour to the left is close, so two names never sit on each other)
    let lastX = -99, lastUp = 0;
    for (const l of lampPool.filter((x) => x.on && x.tag && lampShown(x)).sort((a, b) => a.v - b.v)) { const x = xOf(l.v); l.up = x - lastX < 2.3 && l.stack === 0 ? (lastUp + 1) % 3 : 0; lastX = x; lastUp = l.up; }
    for (const l of lampPool) {
      if (!l.on) continue;
      const vis = lampShown(l) && inView(l.v, 0.1);
      l.g.visible = vis;
      if (l.pin.on !== (vis && !!l.tag)) l.pin.soft(vis && !!l.tag);
      if (!vis) continue;
      l.pop = Math.max(0, l.pop - dt * 2.4);
      const s = 1 + (rm() ? 0 : Math.sin(l.pop * Math.PI) * 0.35);
      l.g.position.set(xOf(l.v), RAIL_Y + l.stack * 1.15, 0.05); l.g.scale.set(s, s, s);
      if (l.kind === 'fuzzy' && !rm()) for (let k = 0; k < 3; k++) l.fz[k].rotation.z = (k * Math.PI) / 3 + t * 0.9;
    }
    // bars
    for (const s of segs) {
      const xa = Math.max(X0, Math.min(X1, xOf(s.a))), xb = Math.max(X0, Math.min(X1, xOf(s.b)));
      const y = RAIL_Y + 0.25 + s.row * 0.5 + (s.headOn === false ? -s.row * 0.5 : 0);
      s.bar.visible = s.on && xb - xa > 0.02; s.head.visible = s.on && s.headOn !== false && inView(s.b, 0.1);
      if (s.bar.visible) { s.bar.scale.x = xb - xa; s.bar.position.set((xa + xb) / 2, y, 0.35); }
      if (s.head.visible) s.head.position.set(xb, y + 0.08, 0.35);
    }
    // the spark: while the lamp is lit it runs at one rail per second of REAL time (that is what the timer measures)
    if (G.phase === 'lit' && SK.on) {
      SK.v = now() - G.litAt;
      if (SK.v > G.railMax) {
        if (G.railMax < 2000) { G.railMax = 2000; setView(450); cap('zoomOut', 900); }
        else { SK.on = false; spark.visible = false; snd('pop'); }
      }
    }
    if (spark.visible) spark.position.set(Math.min(X1 + 0.2, xOf(SK.v)), RAIL_Y + 0.36 + (rm() ? 0 : Math.sin(t * 30) * 0.05), 0.2);
    if (lampGlow.visible) { const g = 1.25 + (rm() ? 0 : Math.sin(t * 5) * 0.06); lampGlow.scale.set(g, g, g); }
    // the lamp waits a different while every time; nothing counts down
    if (G.phase === 'waiting' && !G.busy && canAct()) { G.lampT += dt; if (G.lampT >= G.lampWait) lightLamp(); }
    // cast
    for (const k of Object.keys(kids)) {
      const kd = kids[k];
      kd.spr.obj.material.rotation = rm() ? (kd.tip ? -0.5 : 0) : kd.spr.obj.material.rotation + ((kd.tip ? -1.35 : 0) - kd.spr.obj.material.rotation) * Math.min(1, dt * 9);
      if (kd.moodT > 0) { kd.moodT -= dt; if (kd.moodT <= 0) kd.spr.setMood('happy'); }
    }
    stat.obj.position.x = SP.x; stat.obj.position.z = SP.z; stat.y0 = SP.y + (SP.busy || rm() ? 0 : Math.max(0, Math.sin(t * 1.3)) * 0.16);
    tally.obj.material.rotation = rm() ? 0 : Math.sin(t * 1.1) * 0.02;
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) tally.setMood('happy'); }
    // idle: Static points by itself after 20 s (never while the lamp waits)
    if (hintOK() && !G.guide && !S.cardOpen) { G.idle += dt; if (G.idle > 20 * ts()) { G.idle = 0; autoHint(); } }
    if (G.phase === 'toy' && !G.busy) {
      G.toyT += dt / ts();
      const sec = (it0().seconds) || 15;
      if (((G.toyT >= sec && G.toyN >= 4) || G.toyT >= 25) && (S.settled(1600) || G.toyT > 40) && !SK.on) { G.phase = 'busy'; endToy(); }
    }
    // the sound caption has one slot: on the ground under the first half of the rail (between the rail's numbers)
    if (capEl && (capEl.classList.contains('is-on') || !capEl.dataset.bt)) {
      const v = S.view.getBoundingClientRect(), k = (capEl.offsetParent || kit.el).getBoundingClientRect();
      const a = S.project([X0 + LEN * 0.08, 0.1, 0.9]), b = S.project([X0 + LEN * 0.44, 0.1, 0.9]);
      const css = `left:${Math.round(v.left - k.left + (a.x + b.x) / 2)}px;top:${Math.round(v.top - k.top + a.y + 6)}px;max-width:${Math.round(b.x - a.x)}px`;
      if (capEl.dataset.bt !== css) { capEl.dataset.bt = css; capEl.style.cssText = css; }
    }
    const d = `${G.phase}|${G.pos}|${G.zoom}`;
    if (d !== lastDescribed && G.phase === 'rail') { lastDescribed = d; hud.describe(`The lantern is at ${wordsM(G.pos)}${G.zoom ? ', zoomed in' : ''}`); }
  });

  // ── test hooks ──
  const hooks = {
    state() {
      const it = G.item;
      return {
        level: G.li + 1, item: G.ii, id: it && it.id, type: it && it.type, phase: G.phase, busy: G.busy, zoom: G.zoom,
        chalk: G.zoom === 2 ? G.pos : G.pos / 10, win: G.win, railMax: G.railMax, flag: flagPin.on ? flagEl.textContent : '', lampLit: G.lampLit, lastTime: G.lastTime,
        own: G.own.slice(), dealt: G.dealt.slice(), board: lampPool.filter((l) => l.on && l.scope === 'level').map((l) => l.v / 10),
        duel: G.duel ? { a: G.duel.a.hundredths, b: G.duel.b.hundredths, pick: G.duel.pick || null } : { a: null, b: null, pick: null },
        sign: G.sign ? { sel: G.sign.sel, answer: G.sign.answer } : null,
        choice: G.choice && G.phase === 'card' ? { sel: G.choice.sel, answer: G.choice.answer, n: G.choice.choices.length } : null,
        tagsLeft: G.tagsLeft.slice(), firstTry: firstTry(), hintsUsed: G.hints, tooSoon: G.tooSoon, stars: starsFor(tallyUp(), C.starRule || {}),
        target: G.task && G.task.target != null ? G.task.target / 10 : null, ask: G.ask || '', said: G.lastSay, keys: keySet,
        completed: G.completed, mode: ctx.mode, card: S.cardKind || (kit.cards.open ? kit.cards.current : null), played: G.list.length, stats: S.stats(),
      };
    },
    get level() { return G.li + 1; },
    win() {
      run++; S.closeCard(); kit.cards.close();
      if (G.choice && G.choice.resolve) { const r = G.choice.resolve; G.choice.resolve = null; r(0); }
      if (isRemix) { G.completed = true; ctx.progress(1, 'win'); ctx.complete({ stars: 3, score: 3, data: { remix: true } }); return; }
      G.log = []; G.traps = 0;
      let k = 0;
      for (const [li, lv] of levels.entries()) for (const d of playList(lv)) if (d.scored !== false) { G.log.push({ li, id: 'w' + k++, type: d.type, first: true, hint: false }); if (d.starThree) G.traps++; }
      while (G.own.length < 4) { G.own.push(timerCfg.cards[G.own.length % timerCfg.cards.length]); G.dealt.push(true); }
      G.li = levels.length - 1; G.completed = false; G.busy = false; resetItemUI(); restoreOwn(); hud2();
      ctx.progress(1, 'win');
      finish();
    },
    /**
     * Plays legitimately with key presses. Own times are dealt (ZOOM while the lamp waits), so a run is the same every
     * time. One deliberate miss per level. bot({ until: (state) => bool }) stops early; bot({ lamp: true }) waits for
     * the lamp instead (one too-early tap first) and returns after the first counted time.
     */
    async bot(o = {}) {
      const press = async (k) => { await keys.press(k, 40); await kit.after(45); };
      let toyK = 0, early = false, seen = '';
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 200, 40); continue; }
        if (G.waitKey) { await kit.after(300); if (G.waitKey) await press('space'); continue; }
        if (G.phase === 'toy') { if (G.busy || toyK >= 8) { await kit.after(200); continue; } await press(['right', 'right', 'up', 'right', 'right', 'up', 'left', 'space'][toyK++ % 8]); await kit.after(260); continue; }
        if (G.busy) { await kit.after(60); continue; }
        const it = it0();
        const seenK = `${G.li}.${G.ii}.${G.phase}.${it.id}`;
        if (['card', 'duel', 'sign'].includes(G.phase) && seen !== seenK) { seen = seenK; await kit.after(700); continue; }
        if (G.phase === 'waiting') {
          if (!o.lamp) { await press('up'); continue; }
          if (!early) { early = true; await press('space'); continue; }      // too soon: must not count
          await kit.after(60); continue;
        }
        if (G.phase === 'lit') {
          if (!o.lamp) { await kit.after(60); continue; }
          await new Promise((r) => window.setTimeout(r, 300)); await press('space');
          await kit.after(900); return { tooSoon: G.tooSoon, lastTime: G.lastTime };
        }
        if (G.phase === 'rail') {
          const tk = G.task, miss = !isRemix && !G.botMiss[G.li];
          if (miss && G.li === 0 && it.guided && tk.target % 100 && G.zoom === 0 && G.pos === Math.floor(tk.target / 100) * 100) { G.botMiss[0] = true; await press('space'); await kit.after(200); continue; }
          if (miss && G.li === 5 && tk.kind === 'build') { G.botMiss[5] = true; await press('space'); await kit.after(200); continue; }
          const k = wantKey();
          if (!k) { await kit.after(80); continue; }
          await press(k); await kit.after(k === 'up' ? 380 : 90);
          continue;
        }
        if (G.phase === 'card' && G.choice) {
          const P = G.choice;
          let want = P.answer == null ? 0 : P.answer;
          if (!isRemix && G.li === 2 && !G.botMiss[2] && it.type === 'sum') { const w = P.choices.indexOf('11/100'); if (w >= 0 && !P.off.has(w)) want = w; }
          if (P.sel !== want) { await press('right'); continue; }
          if (want !== P.answer && P.answer != null) G.botMiss[2] = true;
          await press('space'); await kit.after(120); continue;
        }
        if (G.phase === 'duel' && G.duel) {
          const D = G.duel;
          let want = it.answer;
          if (G.li === 3 && !G.botMiss[3]) want = it.answer === 'a' ? 'b' : 'a';
          if (G.li === 4 && !G.botMiss[4] && it.answer === 'tie') want = 'a';
          if (D.opts[D.sel] !== want) { await press('right'); continue; }
          if (want !== it.answer) G.botMiss[G.li] = true;
          await press('space'); await kit.after(120); continue;
        }
        if (G.phase === 'sign' && G.sign) { if (G.sign.sel !== G.sign.answer) { await press('right'); continue; } await press('space'); await kit.after(120); continue; }
        await kit.after(80);
      }
      return G.completed;
    },
  };
  window.__game = hooks;
  setKeys('toy', true);
  start();

  return {
    destroy() {
      alive = false; run++;
      for (const off of offs) off();
      if (kit.el) kit.el.classList.remove('bt-on', 'bt-talking');
      if (capEl) { capEl.style.cssText = ''; delete capEl.dataset.bt; }
      try { for (const x of mine) x.dispose(); } catch (_) { /* gone */ }
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() {},
    resume() { if (G.phase === 'lit') { G.litAt = now(); SK.v = 0; } },
  };
}
