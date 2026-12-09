// MAKEY MAKEY WORLD — play/games/tower-relay.js  ·  "Tower Relay" (sci-07 Secret Signals, 4-PS4-3, 3-5-ETS1-2)
// Spec: docs/curriculum/games/tower-relay.md. Content: web/data/quests/sci-07.json → play.config.
// Look: docs/design/07 (2.5D toybox in a green science bezel) on the shared stage, play/kit/stage25d.js, in the clip
// palette of docs/design/08 §5 (daylight, ink outlines, light toy chips). Sound and juice: docs/design/09.
//
// The model (spec §1): the top of the Weather Tower. Three toy stations across the circuit lawn have signal lamps and
// flap signs. The crew's own key (SPACE, a clothespin) is the tower lamp's switch: the lamp is on for EXACTLY as long as
// the key is down, with its own beep, and a paper tape draws every on and off. Nothing ever crosses the yard but on and
// off: letters appear only at an end, on a flap sign, after a chart lookup the child can watch. Three codes over the
// same eight letters (count, short-long = real Morse, two-key), a fair test of the three, fog that eats a flash.
//
// Play length: the standard run is 18 items with 10 scored messages (the "extra" cards play with ?all=1; the spicy
// picture comes after ctx.complete). Star thresholds ("8 or more of the 10") scale to the messages actually played.
// Timing (longAt 0.6 s, letterRest 1.5 s) is [UNVERIFIED] with children: it is generous (a grace zone near the line
// counts toward the wanted mark), stretched by Slower (timing.slower), and adjustable with ?longAt= and ?rest= (seconds).
// Tap to latch, Easier controls and One switch all switch to the no-hold scheme: 0 = short, 1 = long, OK = end letter.
//
// Pure, DOM-free functions are exported for Node tests: classify, marksFrom, encode, decode, decodeOne, markCount,
// flashPlan, judgeRead, judgeSend, drop, picture, uniqueChart, trial, starsFor, selfTest
//   node -e "import('./web/play/games/tower-relay.js').then(m=>console.log(m.selfTest(require('./web/data/quests/sci-07.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';
import { drawTo } from '../../shared/cast.js';

export const meta = {
  id: 'tower-relay', title: 'Tower Relay', pathway: 'sci',
  controls: ['space', 'left', 'right', 'click'],
  holds: ['space'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure core ───────────────────────────────────────────
const MORSE = Object.freeze({ A: '.-', E: '.', H: '....', I: '..', N: '-.', O: '---', S: '...', T: '-' });
const DEFAULT_CHART = [
  { letter: 'A', count: 1, shortLong: '.-', twoKey: '000' }, { letter: 'E', count: 2, shortLong: '.', twoKey: '001' },
  { letter: 'H', count: 3, shortLong: '....', twoKey: '010' }, { letter: 'I', count: 4, shortLong: '..', twoKey: '011' },
  { letter: 'N', count: 5, shortLong: '-.', twoKey: '100' }, { letter: 'O', count: 6, shortLong: '---', twoKey: '101' },
  { letter: 'S', count: 7, shortLong: '...', twoKey: '110' }, { letter: 'T', count: 8, shortLong: '-', twoKey: '111' },
];
const DEFAULT_TIMING = { longAt: 0.6, letterRest: 1.5, bounce: 0.06, flash: { short: 0.35, long: 1.05, gap: 0.45, letterGap: 1.6 }, slower: 1.7 };
const CODE_OF_CHOICE = (s) => (/two/i.test(s) ? 'twoKey' : /short|long|morse/i.test(s) ? 'shortLong' : /count/i.test(s) ? 'count' : null);
const clean = (w) => String(w == null ? '' : w).toUpperCase().replace(/[^A-Z]/g, '');
const chartOf = (c) => (Array.isArray(c) ? c : (c && c.chart && Array.isArray(c.chart.letters)) ? c.chart.letters : (c && Array.isArray(c.letters)) ? c.letters : DEFAULT_CHART);
const timingOf = (c) => Object.assign({}, DEFAULT_TIMING, (c && c.timing) || (c && c.flash ? c : {}));

/** A letter's pattern in a code, as a string: count '....', short-long '.-', two-key '010', a crew's own 'mine'. */
export function patternOf(row, code) {
  if (!row) return '';
  if (code === 'count') return '.'.repeat(Math.max(0, row.count | 0));
  return String(row[code] == null ? '' : row[code]);
}
/** 'short' | 'long' for one squeeze (seconds). */
export function classify(downT, upT, cfg = {}) { return (upT - downT) >= (cfg.longAt || 0.6) ? 'long' : 'short'; }
/** events [{ down, t }] (seconds) → letters as pattern strings ('.-'), bounces merged, split at rests. */
export function marksFrom(events, cfg = {}) {
  const bounce = cfg.bounce == null ? 0.06 : cfg.bounce, rest = cfg.letterRest || 1.5;
  const ev = (events || []).slice().sort((a, b) => a.t - b.t);
  const marks = [];
  let cur = null;
  for (const e of ev) {
    if (e.down) {
      const last = marks[marks.length - 1];
      if (!cur && last && e.t - last.t1 < bounce) { cur = marks.pop(); continue; }   // a wobble: the same mark
      if (!cur) cur = { t0: e.t, t1: null };
    } else if (cur) { cur.t1 = e.t; marks.push(cur); cur = null; }
  }
  const letters = [];
  let p = '', prev = null;
  for (const m of marks) {
    if (prev && m.t0 - prev.t1 >= rest && p) { letters.push(p); p = ''; }
    p += classify(m.t0, m.t1, cfg) === 'long' ? '-' : '.';
    prev = m;
  }
  if (p) letters.push(p);
  return letters;
}
export function encode(word, code, chart) {
  const ch = chartOf(chart);
  return clean(word).split('').map((L) => { const r = ch.find((x) => x.letter === L); return r ? patternOf(r, code) : ''; });
}
export function decodeOne(p, code, chart) {
  const ch = chartOf(chart), s = String(p || '');
  if (!s) return '?';
  for (const r of ch) { const q = patternOf(r, code); if (q && (code === 'count' ? q.length === s.length : q === s)) return r.letter; }
  return '?';
}
export function decode(patterns, code, chart) { return (patterns || []).map((p) => decodeOne(p, code, chart)).join(''); }
export function markCount(word, code, chart) { return encode(word, code, chart).reduce((a, p) => a + p.length, 0); }
/** The blinks a station makes for a word: [{ lamp: 'main' | '0' | '1', on, off, letter, mark, long }] (seconds). */
export function flashPlan(word, code, cfg = {}, scale = 1) {
  const tm = timingOf(cfg), F = tm.flash, out = [];
  let t = 0;
  encode(word, code, chartOf(cfg)).forEach((p, li) => {
    if (li) t += (F.letterGap - F.gap) * scale;
    p.split('').forEach((c, mi) => {
      const long = code === 'shortLong' && c === '-';
      const d = (long ? F.long : F.short) * scale;
      out.push({ lamp: code === 'twoKey' ? c : 'main', on: t, off: t + d, letter: li, mark: mi, long });
      t += d + F.gap * scale;
    });
  });
  return out;
}
export function judgeRead(item, letterIndex, tile) { return clean(item && item.word)[letterIndex] === tile ? 'right' : 'off'; }
/** got = the patterns the crew sent, one per letter. 'arrived' or { got, firstDiff: { letter, mark, kind } }. */
export function judgeSend(item, got, code, chart) {
  const word = clean(item.word), c = code || item.code, want = encode(word, c, chart);
  const read = decode(got, c, chart);
  if (read === word) return 'arrived';
  for (let i = 0; i < want.length; i++) {
    const a = String((got || [])[i] || ''), b = want[i];
    if (decodeOne(a, c, chart) === word[i]) continue;
    if (c === 'count') return { got: read, firstDiff: { letter: i, mark: Math.min(a.length, b.length), kind: a.length < b.length ? 'fewer' : 'more' } };
    let j = 0; while (j < a.length && j < b.length && a[j] === b[j]) j++;
    let kind = c === 'twoKey' ? 'bit' : 'missing';
    if (c === 'shortLong') {
      if (j < a.length && j < b.length) kind = a[j] === '.' ? 'shortForLong' : 'longForShort';
      else if (j < a.length) kind = 'restMissed';
    }
    return { got: read, firstDiff: { letter: i, mark: j, kind } };
  }
  return { got: read, firstDiff: { letter: 0, mark: 0, kind: 'missing' } };
}
/** Fog: drop one mark. Patterns (strings) lose the mark; a flash plan marks that flash { lost: true }. */
export function drop(plan, lost = {}) {
  const L = lost.letter | 0, M = lost.mark | 0;
  if ((plan || []).every((x) => typeof x === 'string')) return plan.map((p, i) => (i === L ? p.slice(0, M) + p.slice(M + 1) : p));
  return (plan || []).map((f) => (f.letter === L && f.mark === M ? { ...f, lost: true } : f));
}
export function picture(rows) { return (rows || []).map((r) => String(r).split('').map((c) => c === '1')); }
export function uniqueChart(patterns) { const p = (patterns || []).map(String); return p.every(Boolean) && new Set(p).size === p.length; }
/** A fair-test row: events [{ down, t }] for the one-key codes or [{ bit, t }] for two-key → { seconds, right, n }. */
export function trial(events, word, code, chart, cfg = {}) {
  const w = clean(word), ev = (events || []).slice().sort((a, b) => a.t - b.t);
  if (!ev.length) return { seconds: 0, right: 0, n: w.length };
  let letters;
  if (code === 'twoKey') { const bits = ev.filter((e) => e.bit != null).map((e) => String(e.bit)).join(''); letters = []; for (let i = 0; i < bits.length; i += 3) letters.push(bits.slice(i, i + 3)); }
  else letters = marksFrom(ev, timingOf(cfg));
  const right = w.split('').filter((L, i) => decodeOne(letters[i], code, chart) === L).length;
  return { seconds: Math.round((ev[ev.length - 1].t - ev[0].t) * 10) / 10, right, n: w.length };
}
const nums = (s) => (String(s == null ? '' : s).match(/\d+/g) || []).map(Number);
/** Stars (config.stars): 1 the relay is complete; 2 "8 or more of the 10" messages first try (scaled to the messages
 *  played); 3 also both big-idea cards right with no hint. s = { relay, first, messages, ideas, ideaSlots }. */
export function starsFor(s = {}, cfg = {}) {
  if (s.relay === false) return 1;
  const n = nums(cfg.two), n2 = n[0] || 8, of = n[1] || 10;
  const need = Math.max(1, Math.ceil((n2 / of) * (s.messages || of)));
  if ((s.first || 0) < need) return 1;
  return (s.ideas || 0) >= (s.ideaSlots == null ? 2 : s.ideaSlots) ? 3 : 2;
}
export function fill(s, o) { return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m)); }

/** Node self-test of the pure core and the quest content (spec §11). Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  const C = config || {};
  const chart = chartOf(C), tm = timingOf(C);
  // the chart and the three codes
  if (chart.length !== 8) f.push(`the chart has ${chart.length} letters, want 8`);
  for (const code of ['count', 'shortLong', 'twoKey']) if (!uniqueChart(chart.map((r) => patternOf(r, code)))) f.push(`${code}: two letters share a pattern`);
  eq(chart.map((r) => r.count).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8], 'count patterns are 1 … 8');
  eq(chart.map((r) => r.twoKey).sort(), ['000', '001', '010', '011', '100', '101', '110', '111'], 'two-key patterns are the eight 3-bit strings');
  for (const r of chart) if (MORSE[r.letter] !== r.shortLong) f.push(`short-long ${r.letter} is "${r.shortLong}", International Morse is "${MORSE[r.letter]}"`);
  // the core
  eq([classify(0, 0.2, tm), classify(0, 0.6, tm), classify(0, 1.4, tm)], ['short', 'long', 'long'], 'classify');
  let mono = true, was = 0;
  for (let d = 0; d <= 3; d += 0.05) { const k = classify(0, d, tm) === 'long' ? 1 : 0; if (k < was) mono = false; was = k; }
  if (!mono) f.push('classify is not monotonic');
  eq(marksFrom([{ down: true, t: 0 }, { down: false, t: 0.2 }, { down: true, t: 0.24 }, { down: false, t: 0.3 }, { down: true, t: 0.8 }, { down: false, t: 1.7 }, { down: true, t: 3.6 }, { down: false, t: 3.8 }], tm),
    ['.-', '.'], 'marksFrom (a 40 ms bounce merges, a rest splits)');
  eq([judgeRead({ word: 'HI' }, 1, 'I'), judgeRead({ word: 'HI' }, 0, 'I')], ['right', 'off'], 'judgeRead');
  eq(judgeSend({ word: 'HOT', code: 'shortLong' }, ['....', '---', '-'], 'shortLong', chart), 'arrived', 'judgeSend arrived');
  eq(judgeSend({ word: 'ON', code: 'shortLong' }, ['---', '..'], 'shortLong', chart), { got: 'OI', firstDiff: { letter: 1, mark: 0, kind: 'shortForLong' } }, 'judgeSend shortForLong');
  eq(judgeSend({ word: 'HI', code: 'count' }, ['...', '...'], 'count', chart), { got: 'HH', firstDiff: { letter: 1, mark: 3, kind: 'fewer' } }, 'judgeSend count');
  eq(trial([{ bit: 1, t: 0 }, { bit: 1, t: 0.5 }, { bit: 1, t: 1 }, { bit: 0, t: 2 }, { bit: 0, t: 2.5 }, { bit: 1, t: 3 }], 'TE', 'twoKey', chart), { seconds: 3, right: 2, n: 2 }, 'trial (two-key)');
  eq([starsFor({ first: 7, messages: 10, ideas: 2 }, C.stars || {}), starsFor({ first: 8, messages: 10, ideas: 1 }, C.stars || {}), starsFor({ first: 8, messages: 10, ideas: 2 }, C.stars || {})], [1, 2, 3], 'starsFor');
  // words: decode(encode(w)) = w in every code, only chart letters
  const words = new Set();
  const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { for (const [k, v] of Object.entries(x)) { if ((k === 'word' || k === 'arrives') && typeof v === 'string') words.add(v); else walk(v); } } };
  walk(C.levels || []);
  for (const w of words) {
    if (!/^[A-Z ]+$/.test(w) || clean(w).split('').some((L) => !chart.some((r) => r.letter === L))) f.push(`word "${w}" uses a letter that is not on the chart`);
    for (const code of ['count', 'shortLong', 'twoKey']) if (decode(encode(w, code, chart), code, chart) !== clean(w)) f.push(`decode(encode("${w}")) in ${code}`);
  }
  // flash plans: no two starts closer than 0.5 s, no lamp-on shorter than 0.3 s
  for (const w of words) for (const code of ['count', 'shortLong', 'twoKey']) {
    const pl = flashPlan(w, code, C);
    pl.forEach((x, i) => { if (x.off - x.on < 0.3) f.push(`flashPlan ${w}/${code}: a flash shorter than 0.3 s`); if (i && x.on - pl[i - 1].on < 0.5) f.push(`flashPlan ${w}/${code}: two flashes closer than 0.5 s`); });
  }
  // stations see each other both ways; the Power Station sees only the tower
  const st = C.stations || {};
  for (const [id, s] of Object.entries(st)) for (const o of s.sees || []) if (!(st[o] && (st[o].sees || []).includes(id))) f.push(`stations: ${id} sees ${o} but not back`);
  if (st.power && JSON.stringify(st.power.sees) !== '["tower"]') f.push('stations: the Power Station must see only the tower');
  // items
  const codes = C.codes || {};
  const ideaTags = [];
  let std = 0, compareWins = new Set(), msgs = 0;
  const choiceOk = (list, ans, id) => {
    if (!Array.isArray(list) || list.length < 2) { f.push(`${id}: needs choices`); return false; }
    if (ans != null && !(ans >= 0 && ans < list.length)) { f.push(`${id}: answer index ${ans} out of range`); return false; }
    if (new Set(list.map(String)).size !== list.length) f.push(`${id}: repeats a choice`);
    return true;
  };
  for (const lv of C.levels || []) {
    const answers = [];
    for (const it of lv.items || []) {
      const id = `level ${lv.id} ${it.type} "${String(it.ask || it.story || it.prompt || it.word || '').slice(0, 24)}"`;
      if (!it.extra && !it.spicy) { std++; if (['read', 'send', 'noisy'].includes(it.type) && it.scored) msgs++; if (it.type === 'relay') msgs += (it.legs || []).length; }
      if (it.type === 'idea') ideaTags.push(it.starThree);
      if (Array.isArray(it.choices) && it.answer != null) { if (choiceOk(it.choices, it.answer, id)) answers.push(it.answer); }
      if (it.type === 'compare') {
        const mk = { count: markCount(it.word, 'count', chart), shortLong: markCount(it.word, 'shortLong', chart), twoKey: markCount(it.word, 'twoKey', chart) };
        eq(it.marks, mk, `${id}: marks`);
        const byChoice = (it.choices || []).map((c) => mk[CODE_OF_CHOICE(c)]);
        const min = Math.min(...byChoice);
        if (byChoice.filter((v) => v === min).length !== 1 || byChoice[it.answer] !== min) f.push(`${id}: the answer is not the unique fewest marks`);
        compareWins.add(CODE_OF_CHOICE(it.choices[it.answer]));
      }
      if (it.type === 'noisy') {
        const got = decode(drop(encode(it.word, it.code, chart), it.lost), it.code, chart);
        if (got !== it.arrives) f.push(`${id}: the fog turns ${it.word} into ${got}, not ${it.arrives}`);
        if (/\?/.test(got)) f.push(`${id}: the fogged word is not made of chart letters`);
      }
      if (it.type === 'relay') {
        const cs = (it.legs || []).map((l) => l.code);
        if (new Set(cs).size !== 3) f.push(`${id}: the legs do not use three different codes`);
        const pk = it.pick || {};
        if (choiceOk(pk.choices, null, id + ' pick')) {
          const oneKey = pk.choices.map((c, k) => ((codes[CODE_OF_CHOICE(c)] || {}).keys === 1 ? k : -1)).filter((k) => k >= 0);
          eq((pk.accept || []).slice().sort(), oneKey, `${id}: pick.accept lists the one-key codes`);
        }
      }
      if (it.type === 'picture') {
        const g = picture(it.rows), plus = g.every((r, y) => r.every((v, x) => v === (x === 2 || y === 2)));
        if (plus !== /plus/i.test(String((it.choices || [])[it.answer]))) f.push(`${id}: picture(rows) is not the named answer`);
      }
    }
    if (answers.length >= 3 && new Set(answers).size < 2) f.push(`level ${lv.id}: every answer is choice ${answers[0] + 1}`);
  }
  if (C.levels && C.levels.length > 2) {
    if (C.levels.length !== 6) f.push(`expected 6 levels, found ${C.levels.length}`);
    if (std < 18 || std > 22) f.push(`the standard run has ${std} items, want 18–22`);
    eq(ideaTags.slice().sort(), ['chart', 'pattern'], 'the two idea cards carry the two starThree tags');
    if (!compareWins.has('count') || !compareWins.has('shortLong')) f.push('each one-key code must win a compare item once');
    const two = nums((C.stars || {}).two);
    if (two[1] && two[1] !== msgs) f.push(`stars.two counts ${two[1]} messages, the standard run has ${msgs}`);
  }
  // child-facing lines: never "wrong", "spy", "secret", or a time in seconds outside the trial table
  const scan = (x, path) => {
    if (typeof x === 'string') {
      if (/\bwrong\b/i.test(x)) f.push(`"wrong" in ${path}`);
      if (/\bspy\b/i.test(x)) f.push(`"spy" in ${path}`);
      if (/\bsecret\b/i.test(x)) f.push(`"secret" in ${path}`);
      if (!/trialRow/.test(path) && (/\b\d+(\.\d+)?\s*(sec|secs|seconds?)\b/i.test(x) || /\b\d+\.\d+\s*s\b/.test(x))) f.push(`a time in seconds in ${path}`);
      return;
    }
    if (Array.isArray(x)) x.forEach((v, k) => scan(v, `${path}[${k}]`));
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) scan(v, `${path}.${k}`);
  };
  scan(C.levels, 'levels'); scan(C.feedbackLines, 'feedbackLines'); scan(C.hints, 'hints'); scan(C.captions, 'captions'); scan(LINES, 'built-in lines');
  return f;
}

// ─────────────────────────────────────────── the game ───────────────────────────────────────────
const INK = '#1f1a2e';
const K = {
  lime: '#8be12a', limeUi: '#8ec640', limeHi: '#b6f25c', limeDeep: '#2f6a00', green: '#00b85c', greenHi: '#35dc8a', greenShade: '#00873f', greenDeep: '#00552a',
  banana: '#ffd21a', bananaHi: '#ffe566', bananaShade: '#e0a400', bananaDeep: '#7a5200', orange: '#ff6a13', orangeHi: '#ff9450', orangeShade: '#d94a00',
  red: '#e8112d', redHi: '#ff5068', redDeep: '#7d0718', white: '#ffffff', whiteShade: '#e3e6ec', whiteDeep: '#b9bec8',
  gray: '#9ea3a8', grayHi: '#c5c9ce', grayShade: '#6f757c', grayDeep: '#3f444b', silver: '#d5dae2', sky: '#39c8ff', skyHi: '#9be7ff', window: '#2ee6e6',
  pink: '#ff5fa2', purple: '#9a47ff', tint: '#cdf5dc', paper: '#fffdf4',
};
// the yard (world units; the camera looks from the tower top over the circuit lawn)
const ST = {
  power: { x: -13.2, z: -8.5, lampX: -10.6, label: 'POWER STATION' },
  greenhouse: { x: 0.6, z: -11, lampX: 3.6, label: 'GREENHOUSE' },
  workshop: { x: 13.4, z: -8.5, lampX: 13.4, label: 'WORKSHOP' },
};
const LAMP_Y = 5.0;
const TANK = { x: -6.4, z: -8.8, r: 2.3, h: 4.6 };
const TOWER = { x: -2.4, y: 2.7, z: 2.6 };
const PADL = { x0: 0.25, x1: 1.65, y: 2.3, z: 2.6 };
const OHM_AT = [-14.6, 0, -0.4];
const STATIC_AT = [14.2, 0, 0.2];
const DEGREE = { tower: 5, power: 0, greenhouse: 2, workshop0: 4, workshop1: 7 };   // la · do · mi · sol · do′ (bed key)

const LINES = {
  toySay: 'A telegraph key! Squeeze it. Let go. Watch the tape.',
  toyPads: 'Tap the 0 and 1 pads too!',
  keyFor2: 'In the two-key code the 0 and 1 pads do the talking.',
  watch: 'WATCH THE LAMP',
  pickAsk: 'Find that pattern on the chart.',
  again: 'Watch it again.',
  sendAsk: 'SENDER, squeeze the word. RECORDER, call each pattern.',
  sendEasy: '0 is a short mark. 1 is a long mark. OK ends the letter.',
  send2: 'Tap the 0 and 1 pads. Three taps make a letter.',
  readyAgain: 'Send it again, from the first letter.',
  tank: 'The big tank hides Ms. Watt\'s lamp from the others.',
  copyAsk: 'Read the first letter of this copy.',
  autoRead: 'The tower reads the rest.',
  picAsk: 'Ms. Watt sends five rows. A 1 means on.',
  trialGo: 'Send {word} in the {code}. The clock starts on your first mark.',
  trialAgain: 'One more try of that code? It adds a second row.',
  trialHead: 'FAIR TEST',
  model: 'Your tape on top. The chart\'s tape under it.',
  noHints: 'This one is all yours!',
  waitHint: 'Wait for it…',
  marksDone: 'Short, long, short, long. Two kinds of mark.',
  netEmpty: 'Static looks in the net. Empty! It turns the net inside out.',
  mixed: 'Static swaps the Greenhouse chart for a mixed-up one.',
  relayDone: 'Three lamps answer the tower, one after another.',
  remixTitle: 'Code lab',
  remixKind: 'Make your own chart. Will your patterns be marks on the KEY, or taps on the 0 and 1 pads?',
  remixMake: 'Make a pattern for {letter}: up to four marks. Then rest.',
  remixMakePads: 'Make a pattern for {letter}: up to four taps on the 0 and 1 pads.',
  remixDup: 'Two letters share that pattern. A receiver could not tell them apart.',
  remixLong: 'Four marks at most. Try a shorter pattern.',
  remixWall: 'SENDER, go behind the folder. Send three words with your own chart.',
  remixPick: 'Choose a word to send.',
  remixAsk: 'Is your code better at anything? At what?',
  remixSaved: 'Your chart and your test are saved.',
};

const FALLBACK = {
  seed: 707,
  chart: { letters: DEFAULT_CHART },
  codes: {
    count: { label: 'COUNT CODE', keys: 1, say: 'Tap the letter\'s number on the chart.' },
    shortLong: { label: 'SHORT-LONG CODE', keys: 1, say: 'Each letter is a mix of short and long marks.' },
    twoKey: { label: 'TWO-KEY CODE', keys: 2, say: 'Each letter is three taps on the 0 and 1 pads.' },
  },
  stations: { power: { label: 'POWER STATION', sees: ['tower'] }, greenhouse: { label: 'GREENHOUSE', sees: ['tower', 'workshop'] }, workshop: { label: 'WORKSHOP', sees: ['tower', 'greenhouse'] }, tower: { label: 'WEATHER TOWER', sees: ['power', 'greenhouse', 'workshop'] } },
  timing: DEFAULT_TIMING,
  levels: [
    { id: 1, name: 'On and off', newIdea: 'A key can only be on or off. A count of ons can stand for a letter.', items: [
      { type: 'toy', seconds: 8, scored: false, prompt: 'A telegraph key! Squeeze it. Let go.', after: 'The tower lamp is on for as long as you hold.' },
      { type: 'read', scored: true, from: 'power', code: 'count', word: 'HI', story: 'Ms. Watt\'s lamp is blinking.', after: 'Ms. Watt says HI.' },
      { type: 'send', scored: true, to: 'power', code: 'count', word: 'HI', story: 'Answer her.', after: 'The Power Station read HI.' }] },
    { id: 2, name: 'Short and long', newIdea: 'Two kinds of mark make Morse code.', items: [
      { type: 'send', scored: true, to: 'greenhouse', code: 'shortLong', word: 'ON', story: 'Tell the Greenhouse: ON.', after: 'Short and long carried a word.' },
      { type: 'idea', scored: true, starThree: 'pattern', ask: 'What crossed the yard?', choices: ['The letters', 'Light, on and off, in a pattern', 'A voice'], answer: 1, after: 'Only a pattern crossed over.' }] },
  ],
  stars: { one: 'the relay is complete', two: '2 or more of the 3 messages arrived right on the first try', three: 'and the big-idea card with no hint' },
  feedbackLines: {
    short: 'Short.', long: 'Long.', rest: 'Rest. That letter is done.', letter: '{pattern}: that is {letter}.',
    noLetter: 'That pattern is not on the chart. Wipe it with OK and send the letter again.', wiped: 'Wiped. Send that letter again.',
    readRight: '{letter}. It is on the sign.', readOff: 'Open circuit! Look at the tape. Count the marks in the box again.',
    arrived: '{station} read {word}. It arrived.', arrivedOff: 'Open circuit! {station} read {got}. Lay the two tapes together and find the first mark that differs.',
    shortForLong: 'Open circuit! That mark was meant to be long. Hold until the bar passes the line.', longForShort: 'Open circuit! That mark was meant to be short. A quick pinch.',
    restMissed: 'Open circuit! Two letters ran together. Rest until the rest bar is full.', compareOff: 'Open circuit! Count the bars on each tape. Which tape has the fewest?',
    fogged: 'The fog ate a flash.', trialRow: '{code}: {seconds} seconds, {right} of {n} letters right.', observed: 'Thank you. That goes in the signal log.',
  },
  hints: {},
  captions: {
    on: 'beeep: the tower lamp is on', short: 'bip: a short mark', long: 'beeep: a long mark', rest: 'tick: the tape rolls on', box: 'tok: a letter is boxed',
    zero: 'tup: a 0', one: 'tip: a 1', flap: 'flap-flap: the sign shows a letter', arrived: 'ding-ding: the word arrived', pigeon: 'coo: a pigeon tilts its head',
    envelope: 'fwap: the envelope blows back', fog: 'fwoosh: fog rolls in', wipe: 'swish: a letter is wiped', relay: 'three lamps answer, one after another', static: 'kssh, kssh, ksssssh: Static crackles',
  },
  remix: { saveKey: 'myCodes', maxSaved: 5 },
  done: 'Three station lamps answer the tower, one after another.',
};

const GAME_CSS = `
.tr-shell .s25-view{background:#9be7ff}
.tr-shell .s25-count{background:#fff;border:3px solid ${INK};box-shadow:0 3px 0 ${INK};color:${INK}}
.tr-shell .s25-count__l{color:${K.greenDeep}}.tr-shell .s25-count__v{color:${INK}}
.mmk.tr-on .mmk-caption{left:auto;right:28px;bottom:auto;top:154px;transform:none;max-width:min(320px,26%);font-size:15px;padding:3px 12px 4px;background:#fff;color:${INK};border:3px solid ${INK};box-shadow:3px 3px 0 ${INK}}
.tr-task{position:absolute;left:12px;top:10px;width:auto;min-width:min(380px,40%);max-width:min(640px,54%);display:flex;flex-direction:column;gap:6px;padding:9px 14px 10px;border-radius:20px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};font-family:'Lexend','Segoe UI',sans-serif;color:${INK};z-index:3;box-sizing:border-box}
.tr-task.is-wide{width:min(760px,64%)}
.tr-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.tr-kick{flex:none;padding:2px 10px 3px;border-radius:9px;background:${K.green};border:3px solid ${INK};font-family:'Fjalla One',sans-serif;font-size:15px;letter-spacing:.05em;color:#fff}
.tr-code{flex:none;padding:2px 9px 3px;border-radius:9px;background:${K.bananaHi};border:3px solid ${INK};font-family:'Fjalla One',sans-serif;font-size:14px;letter-spacing:.05em}
.tr-clock{margin-left:auto;padding:1px 10px 2px;border-radius:9px;background:#fff;border:3px solid ${INK};font-family:'Bungee',sans-serif;font-size:16px}
.tr-story{font-weight:500;font-size:17px;line-height:1.32;color:#3d3654}
.tr-ask{font-weight:700;font-size:20px;line-height:1.24}
.tr-word{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;padding:2px 0 2px}
.tr-wl{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:46px;padding:3px 7px 5px;border-radius:11px;border:3px solid ${INK};background:#fff}
.tr-wl b{font-family:'Bungee',sans-serif;font-size:26px;line-height:1;font-weight:400}
.tr-wl.is-now{background:${K.bananaHi};box-shadow:0 4px 0 ${INK};transform:translateY(-3px)}
.tr-wl.is-done{background:${K.limeHi}}
.tr-wl.is-miss{background:#ffe0e5;border-color:${K.red}}
.tr-wl.is-gap{border:none;background:none;min-width:10px;padding:0}
.tr-wl.is-guide{animation:tr-pulse .9s ease-in-out infinite}
.tr-pat{display:flex;gap:3px;align-items:center;justify-content:center;flex-wrap:wrap;max-width:76px;min-height:12px}
.tr-pat i{display:block;height:10px;border-radius:3px;background:${INK}}
.tr-pat i.s{width:10px}.tr-pat i.l{width:30px;background:${K.banana};box-shadow:inset 0 0 0 3px ${INK}}
.tr-pat i.b0,.tr-pat i.b1{width:17px;height:17px;border-radius:4px;border:2px solid ${INK};font-style:normal;font-family:'Bungee',sans-serif;font-size:10px;line-height:14px;text-align:center;color:${INK}}
.tr-pat i.b0{background:#fff;transform:translateY(4px)}.tr-pat i.b1{background:${K.orange};transform:translateY(-4px)}
.tr-pat.is-gray i{background:#cfd2d8;box-shadow:none}.tr-pat.is-gray i.l{background:#e6e8ec;box-shadow:inset 0 0 0 3px #aeb3bb}
.tr-pat.is-gray i.b0,.tr-pat.is-gray i.b1{background:#eef0f3;border-color:#aeb3bb;color:#8d939c}
.tr-choices{display:flex;flex-wrap:wrap;gap:10px;padding:4px 0 6px}
.tr-ch{position:relative;padding:6px 14px 7px;border-radius:13px;background:#fff;border:3px solid ${INK};box-shadow:0 5px 0 ${INK};font-weight:700;font-size:19px;line-height:1.2;transition:transform .12s,box-shadow .12s}
.tr-ch.is-on{transform:translateY(-4px);box-shadow:0 9px 0 ${INK},0 0 0 4px #fff,0 0 0 8px ${K.limeUi}}
.tr-ch.is-on::after{content:'';position:absolute;left:50%;bottom:-23px;width:16px;height:12px;margin-left:-8px;background:${INK};clip-path:polygon(50% 0,100% 100%,0 100%)}
.tr-ch.is-tried{background:#f1f1f4;color:#6d6880}
.tr-ch.is-gone{opacity:.35}.tr-ch.is-gone::before{content:'';position:absolute;left:4%;right:4%;top:46%;height:5px;border-radius:3px;background:${K.red};transform:rotate(-3deg)}
.tr-ch.is-right{background:${K.limeHi}}
.tr-ch.is-wob{animation:tr-wob .36s ease-in-out 2}
.tr-keys{display:flex;gap:8px;align-items:center;font-family:'Fjalla One',sans-serif;font-size:14px;color:#5f5f6b}
.tr-keys .s25-key{transform:scale(.85)}
.tr-table{border-collapse:separate;border-spacing:0 4px;font-size:16px}
.tr-table td,.tr-table th{padding:2px 10px;text-align:left}
.tr-table th{font-family:'Fjalla One',sans-serif;font-weight:400;font-size:13px;letter-spacing:.05em;color:#5f5f6b}
.tr-table tr.is-row td{background:#f4fbf6;border-top:2px solid ${INK};border-bottom:2px solid ${INK}}
.tr-table tr.is-row td:first-child{border-left:2px solid ${INK};border-radius:8px 0 0 8px;font-weight:700}
.tr-table tr.is-row td:last-child{border-right:2px solid ${INK};border-radius:0 8px 8px 0}
.tr-table tr.is-new td{animation:tr-in .4s ease-out}
.tr-table tr.is-mine td{background:${K.bananaHi}}
.tr-copies{display:flex;gap:14px;flex-wrap:wrap}
.tr-copy{display:flex;align-items:center;gap:8px;font-family:'Fjalla One',sans-serif;font-size:14px;letter-spacing:.04em}
.tr-pic{display:grid;grid-template-columns:repeat(5,30px);gap:5px;padding:4px;align-self:center}
.tr-pic i{width:30px;height:30px;border-radius:50%;background:${K.gray};border:3px solid ${INK}}
.tr-pic i.is-on{background:${K.banana};box-shadow:0 0 0 3px #fff6a8}
.tr-say{position:absolute;right:14px;top:12px;max-width:min(420px,40%);z-index:3}
.tr-say .s25-bubble{font-size:18px;padding:16px 15px 10px;max-width:none}
.tr-say .s25-bubble__who{background:${K.green};color:#fff}
.tr-say__k{display:inline-block;margin:0 6px 2px 0;padding:0 8px 1px;border-radius:7px;background:${K.bananaHi};border:2px solid ${INK};font-family:'Fjalla One',sans-serif;font-size:13px;letter-spacing:.05em;color:${INK}}
.tr-ssay{position:absolute;right:14px;max-width:min(300px,28%);z-index:3}
.tr-ssay .s25-bubble{font-size:16px;padding:16px 12px 8px;max-width:none}
.tr-ssay .s25-bubble__who{background:${K.purple};color:#fff}
.tr-desk{position:absolute;left:12px;right:12px;bottom:10px;display:flex;flex-direction:column;gap:7px;padding:8px 12px 9px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};z-index:2;box-sizing:border-box}
.tr-chart{display:flex;gap:7px;justify-content:center;align-items:stretch}
.tr-chart__l{flex:none;align-self:center;writing-mode:vertical-rl;transform:rotate(180deg);font-family:'Fjalla One',sans-serif;font-size:12px;letter-spacing:.08em;color:#5f5f6b}
.tr-tile{position:relative;flex:1 1 0;max-width:112px;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;padding:5px 4px 7px;border-radius:12px;background:#fff;border:3px solid ${INK};box-shadow:0 4px 0 ${INK};transition:transform .12s,box-shadow .12s}
.tr-tile b{font-family:'Bungee',sans-serif;font-weight:400;font-size:30px;line-height:1}
.tr-tile.is-lit{transform:translateY(-4px);box-shadow:0 8px 0 ${INK},0 0 0 4px #fff,0 0 0 8px ${K.limeUi}}
.tr-tile.is-lit::after{content:'';position:absolute;left:50%;top:-20px;width:16px;height:12px;margin-left:-8px;background:${INK};clip-path:polygon(0 0,100% 0,50% 100%)}
.tr-tile.is-cover{background:repeating-linear-gradient(-45deg,#ede7ff 0 8px,#ddd2ff 8px 16px);opacity:.55}
.tr-tile.is-flip{animation:tr-flip .42s ease-out}
.tr-tile.is-want{background:${K.bananaHi}}
.tr-tile.is-mixed b{color:${K.purple}}
.tr-tile.is-empty b{color:#c9ccd3}
.tr-tile.is-new{animation:tr-in .4s ease-out}
.tr-tapewrap{position:relative;display:flex;align-items:stretch;gap:6px}
.tr-tlabels{flex:none;width:96px;display:flex;flex-direction:column;justify-content:space-around;font-family:'Fjalla One',sans-serif;font-size:13px;letter-spacing:.05em;color:${INK}}
.tr-tlabels span{display:flex;align-items:center;justify-content:space-between;gap:4px;line-height:1.05}
.tr-tlabels em{font-style:normal;padding:0 6px;border-radius:7px;background:${K.limeHi};border:2px solid ${INK};font-family:'Bungee',sans-serif;font-size:13px}
.tr-tape{flex:1 1 auto;min-width:0;height:64px;border-radius:9px;border:3px solid ${INK};background:${K.paper};display:block}
.tr-bars{display:flex;align-items:center;gap:7px;padding:4px 9px 5px;border-radius:12px;background:#fff;border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};font-family:'Fjalla One',sans-serif;font-size:13px;letter-spacing:.05em;color:${INK};white-space:nowrap}
.tr-bar{position:relative;width:92px;height:16px;border-radius:8px;background:#eef0f3;border:3px solid ${INK};overflow:hidden}
.tr-bar i{position:absolute;left:0;top:0;bottom:0;width:0;background:#fff;border-right:2px solid ${INK}}
.tr-bar.is-long i{background:${K.banana}}
.tr-bar u{position:absolute;top:-2px;bottom:-2px;width:4px;margin-left:-2px;background:${INK};text-decoration:none}
.tr-bar.is-rest i{background:${K.limeHi}}
.tr-bars.is-off{opacity:.45}
.tr-sign{display:flex;flex-direction:column;align-items:center;gap:3px;padding:3px 6px 5px;border-radius:10px;background:#fff;border:3px solid ${INK};box-shadow:2px 3px 0 ${INK}}
.tr-sign>span{font-family:'Fjalla One',sans-serif;font-size:11px;letter-spacing:.07em;line-height:1}
.tr-flaps{display:flex;gap:3px}
.tr-flaps i{display:grid;place-items:center;width:24px;height:28px;border-radius:5px;background:${INK};color:#fff;font-style:normal;font-family:'Bungee',sans-serif;font-size:18px;line-height:1;box-shadow:inset 0 -13px 0 rgba(255,255,255,.08)}
.tr-flaps i.is-flip{animation:tr-flapflip .38s ease-out}
.tr-flaps i.is-q{background:${K.red};animation:tr-wob .36s ease-in-out 3}
.tr-flaps i.is-ok{background:${K.greenShade}}
.tr-sign.is-talk{background:${K.bananaHi}}
.tr-on{padding:1px 8px 2px;border-radius:8px;background:${K.banana};border:3px solid ${INK};font-family:'Bungee',sans-serif;font-size:13px}
.tr-tag{padding:1px 8px 2px;border-radius:999px;background:#fff;border:3px solid ${INK};font-family:'Fjalla One',sans-serif;font-size:13px;letter-spacing:.05em;white-space:nowrap}
.tr-tag--you{background:${K.bananaHi}}
@keyframes tr-pulse{0%,100%{box-shadow:0 0 0 0 ${K.purple}}50%{box-shadow:0 0 0 5px ${K.purple}}}
@keyframes tr-wob{0%,100%{transform:rotate(0)}25%{transform:rotate(-6deg)}75%{transform:rotate(6deg)}}
@keyframes tr-flip{0%{transform:scaleY(1)}40%{transform:scaleY(.1)}100%{transform:scaleY(1)}}
@keyframes tr-flapflip{0%{transform:perspective(80px) rotateX(0)}35%{transform:perspective(80px) rotateX(-88deg)}70%{transform:perspective(80px) rotateX(12deg)}100%{transform:none}}
@keyframes tr-in{0%{transform:scale(1.25);opacity:0}100%{transform:none;opacity:1}}
[data-motion=reduced] .tr-tile,[data-motion=reduced] .tr-flaps i,[data-motion=reduced] .tr-ch,[data-motion=reduced] .tr-wl,[data-motion=reduced] .tr-table tr td{animation:none!important;transition:none}
@media (max-width:1150px){
  .tr-task{width:min(560px,58%)}.tr-task.is-wide{width:min(640px,70%)}.tr-ask{font-size:18px}.tr-story{font-size:15px}.tr-ch{font-size:17px;padding:5px 11px 6px}
  .tr-say{max-width:36%}.tr-say .s25-bubble{font-size:16px}.tr-tile b{font-size:26px}.tr-tlabels{width:78px;font-size:12px}
  .tr-flaps i{width:20px;height:24px;font-size:15px}.tr-sign>span{font-size:10px}.tr-bar{width:70px}.tr-wl b{font-size:22px}.tr-wl{min-width:40px}
}
/* ── lean screen (?ui=lean, docs/design/11 + 12): the goal on the line, balloons on the speakers, keys under the game,
   and everything to read or answer on ONE desk at the bottom (the tower's desk: answers, chart, tape) ── */
.tr-bal{overflow:visible;width:max-content;max-width:280px;padding:10px 16px 11px}
.tr-bal .s25-bubble__who{display:none}
.tr-bal::before,.tr-bal::after{content:'';position:absolute;pointer-events:none}
.tr-bal::before{bottom:-23px;width:26px;height:22px;background:${INK}}
.tr-bal::after{bottom:-15px;width:17px;height:16px;background:#fff}
.tr-bal--side::before{bottom:auto;right:-23px;top:calc(50% + var(--tail,0px));margin-top:-13px;width:22px;height:26px;clip-path:polygon(0 0,100% 50%,0 100%)}
.tr-bal--side::after{bottom:auto;right:-14px;top:calc(50% + var(--tail,0px));margin-top:-8px;width:15px;height:16px;clip-path:polygon(0 0,100% 50%,0 100%)}
.s25--full .tr-desk{left:10px;right:10px;bottom:8px;gap:6px;padding:6px 10px 7px}
.s25--full .tr-task{position:static;display:flex;flex-direction:row;flex-wrap:wrap;justify-content:center;align-items:center;gap:14px;width:auto;min-width:0;max-width:none;
  padding:0;border:none;border-radius:0;box-shadow:none;background:none}
.s25--full .tr-task.is-wide{width:auto}
.s25--full .tr-choices{justify-content:center;padding:2px 0 6px}
.s25--full .tr-ch.is-on::after{display:none}
.s25--full .tr-chart__l{display:none}
.s25--full .tr-tapewrap.is-bare .tr-tlabels{display:none}
.s25--full .tr-bars.is-off{display:none}
.s25--full .tr-sign.is-bare>span:first-child{display:none}
.tr-kpic{flex:none;display:inline-grid;place-items:center;line-height:0}.tr-kpic[hidden]{display:none}
.tr-kpic svg{display:block;width:30px;height:30px;filter:drop-shadow(0 2px 0 rgba(31,26,46,.3))}
.s25--full .tr-rail .s25-tool.is-off{filter:grayscale(.55);border-style:solid;opacity:.5}
.s25--full .tr-rail .s25-tool{transition:opacity .25s}
.s25--full .tr-rail.tr-wait .s25-tool{opacity:.6}
/* the sound caption: one fixed slot, the right end of the instruction line (just under it while a readout is there) */
.mmk.tr-on[data-ui=lean] .mmk-caption{top:21px;right:64px;font-size:16px;max-width:300px;padding:4px 12px 5px;box-shadow:none}
.mmk.tr-on.tr-prog[data-ui=lean] .mmk-caption{top:80px}
@media (max-width:1150px){.tr-bal{max-width:210px;font-size:20px}.tr-kpic svg{width:26px;height:26px}
  .s25--full .tr-rail{gap:6px}.s25--full .tr-rail .s25-tool{min-width:0;gap:6px;padding:4px 11px 4px 5px}.s25--full .tr-rail .s25-tool__glyph{min-width:32px;padding:0 5px}
  .s25--full .tr-rail .s25-tool--hint{margin-left:8px}
  .mmk.tr-on[data-ui=lean] .mmk-caption{right:60px;max-width:240px}}
`;
// Lean pictures on the keys (what each one does)
const KPIC = (body) => `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true">${body}</svg>`;
const KEY_PICS = {
  blink: `<svg viewBox="0 0 36 34" width="34" height="34" aria-hidden="true"><rect x="3" y="25" width="30" height="6" rx="2" fill="#fff" stroke="${INK}" stroke-width="2.5"/><path d="M8 22 L28 15" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><circle cx="28" cy="14" r="5" fill="${K.red}" stroke="${INK}" stroke-width="2.5"/><circle cx="10" cy="22" r="2.6" fill="${INK}"/></svg>`,
  zero: KPIC(`<circle cx="17" cy="17" r="12" fill="#fff" stroke="${INK}" stroke-width="3"/><text x="17" y="23" text-anchor="middle" font-family="Bungee,sans-serif" font-size="16" fill="${INK}">0</text>`),
  one: KPIC(`<circle cx="17" cy="17" r="12" fill="${K.orange}" stroke="${INK}" stroke-width="3"/><text x="17" y="23" text-anchor="middle" font-family="Bungee,sans-serif" font-size="16" fill="${INK}">1</text>`),
  wipe: KPIC(`<rect x="4" y="15" width="26" height="12" rx="2" fill="${K.paper}" stroke="${INK}" stroke-width="2.2"/><rect x="8" y="19" width="10" height="4" rx="1.5" fill="${INK}"/><path d="M14 4l12 0-6 9z" fill="${K.pink}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`),
  pick: KPIC(`<circle cx="17" cy="17" r="13" fill="#35dc8a" stroke="${INK}" stroke-width="2.6"/><path d="M10 17.5l5 5 9-10" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`),
  again: KPIC(`<circle cx="17" cy="17" r="7" fill="${K.banana}" stroke="${INK}" stroke-width="2.6"/><path d="M6 12a12 12 0 1 0 5-6" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M4 3l2 9 8-3" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`),
};
// Lean balloons: lines over 12 words get a short twin (stage25d leanLine); the bot run must leave window.__leanLong empty.
// Keys: the long line as written in sci-07.json (or the game's own LINES), value: ≤ 12 words, same meaning.
const LEAN_SAY = {
  'Only light crossed over. The word was built again at this end, with the chart.': 'Only light crossed. The chart turned it back into a word.',
  'Two kinds of mark. People have sent words this way for more than 150 years.': 'Two kinds of mark. Morse code is over 150 years old!',
  'Four shorts: H. Three longs: O. One long: T. The Greenhouse is too HOT.': 'H, O, T: the Greenhouse is too HOT!',
  'A code is not for hiding. It is for carrying. It works only when both ends share one chart.': 'Codes carry words. Both ends must share one chart.',
  'The Workshop has two lamps: the left one is 0, the right one is 1. Three flashes make a letter.': 'Two lamps: left is 0, right is 1. Three flashes, one letter.',
  '1 1 1: T. 0 0 1: E. 1 0 0: N. TEN lamps are out at the Workshop.': 'T, E, N: TEN lamps are out at the Workshop!',
  'HOT again. The same word, a new pattern. The word never moved. Only patterns did.': 'The same word, a new pattern. Only patterns moved.',
  'Down or up. On or off. Everything else is how the ons and offs are spread out over time.': 'Just on or off. A pattern is ons and offs over time.',
  '2 × 2 × 2 = 8. That is why the chart has eight letters. A fourth tap would make 16.': '2 × 2 × 2 = 8 letters on the chart.',
  'Short-long sends TEN in 4 marks. E and T are used a lot, so Morse code gives them the shortest patterns.': 'Short-long wins: 4 marks. E and T get the shortest patterns.',
  'For AHA the plain count code wins, with 5 marks. No code is best for every word.': 'Count code wins AHA with 5 marks. No code always wins.',
  'Two keys need two lamps and two wires. A limit like that is called a constraint.': 'Two keys need two lamps. A limit like that is a constraint.',
  'Write your pick and your reason in the signal log. Your data backs it up.': 'Write your pick and your reason in the signal log.',
  'Fog rolls across the yard. The Greenhouse sends one word twice. Read the first letter of each copy.': 'Fog! The Greenhouse sends one word twice.',
  'The third copy says HEAT. The fog ate one short flash, and H turned into S.': 'Copy 3 says HEAT. The fog ate a flash: H became S.',
  'Two copies that match can be trusted. The cost: every word takes twice as long. That is a trade.': 'Matching copies can be trusted. But each word takes twice as long.',
  'A count catches a missing letter. It cannot catch H turning into S. Every check has a limit.': 'A count catches a missing letter, not H turning into S.',
  'Ms. Watt tries a check: after each word, blink how many letters it had. HEAT, then 4 blinks.': 'Ms. Watt blinks the letter count after each word.',
  'ON. One word, three patterns. Three station lamps answer the tower, one after another. Spark Works can talk again.': 'One word, three patterns. Spark Works can talk again!',
  'Tell your crew why. Then write your pick and your reason in the signal log.': 'Tell your crew why. Then write it in the signal log.',
  '1s and 0s can carry a picture as well as a word. Row by row, a pattern becomes a plus sign.': '1s and 0s can carry a picture too: a plus sign!',
  'The big tank hides Ms. Watt\'s lamp from the others.': 'The big tank hides Ms. Watt\'s lamp. Only we can see her!',
  'Static looks in the net. Empty! It turns the net inside out.': 'My net is empty! Where did the word go?',
  'Ms. Watt wants a code that arrives correct, is quick to send and is easy to learn.': 'Ms. Watt wants a code that is right, quick and easy.',
  'Static swaps the Greenhouse chart for a mixed-up one.': 'Hee hee! I mixed up the Greenhouse chart!',
  'Three station lamps answer the tower, one after another.': 'Three station lamps answer the tower!',
};
// Lean: the question on the instruction line (≤ 8 words); the rest of a long ask goes to Ohm's balloon
const ASK_SHORT = {
  'What really crossed the yard from the Power Station to the tower?': 'What crossed the yard to the tower?',
  'Every flash arrived just as you sent it. Why did the words come out mixed up?': 'Why did ON IT come out mixed up?',
  'Think about one key by itself. At any moment, how many different things can it say?': 'How many things can one key say?',
  'In the two-key code each tap is a 0 or a 1. How many different letters can 3 taps make?': 'How many letters can 3 taps make?',
  'Count the marks. Which code sends TEN with the fewest?': 'Which code sends TEN in the fewest marks?',
  'Now the word is AHA. Which code sends it with the fewest marks?': 'Which code sends AHA in the fewest marks?',
  'Which code breaks that rule?': 'One lamp, one key: which code breaks it?',
  'Ms. Watt wants a code that arrives correct, is quick to send and is easy to learn. Which code does your crew pick?': 'Right, quick and easy: which code?',
  'One copy says SEAT. The other says HEAT. What should the tower do?': 'SEAT or HEAT? What should the tower do?',
  'Fog may eat one flash of any word. Which plan helps the tower catch a mistake?': 'Which plan catches a fog mistake?',
  'Which mistake would that catch?': 'What would a letter count catch?',
  'Which code do you pick?': 'Pick one code for all of Spark Works.',
  'What picture will light up?': 'What picture will light up?',
};
// Lean: Static's first hint rung is a gesture (the box pulses, the chart is pointed at); his balloon says it in his words
const STATIC_POINT = { read: 'Psst! Look in the box on the tape.', send: 'Psst! Find your letter on the chart.', idea: 'Psst! What did the lamp really send?', compare: 'Psst! Count the bars on each tape.', noise: 'Psst! Where do the two copies differ?' };

// ── sound (docs/design/09-MUSIC-AND-SOUND.md) ──
// Recipes in the doc's style (§3.1): a bright transient + a tuned body in the music's key, varied every play,
// rate-limited, skipped when sound is off. voice(name, minGapSeconds, fn(E), delaySeconds = 0); E: T(tone) N(noise) hz sc.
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
      if (gap > 0 && last[nm] != null && Math.abs(t - last[nm]) < gap) return false;
      last[nm] = t;
      const dest = B.cat.feedback, v = e.rv(0.04);
      fn({ v, rv: e.rv, rand: e.rand, hz, sc: e.sc, pen: e.pen,
        T: (p) => e.tone(dest, t + (p.at || 0), { ...p, g: (p.g || 0) * v }),
        N: (p) => e.noise(dest, t + (p.at || 0), { ...p, g: (p.g || 0) * v }) });
      return true;
    } catch (_) { return false; }
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const REMIX_WORDS = ['HI', 'HOT', 'TEN', 'ON', 'NET', 'SEA', 'EAT', 'HEN', 'TEA', 'SON', 'ANT', 'HAT'];

function drawPigeon(g, W, H, mood) {
  const s = W / 100, X = (u) => u * s, Y = (v) => v * s;
  g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = 5 * s; g.strokeStyle = INK;
  g.save();
  if (mood === 'puzzled') { g.translate(X(50), Y(60)); g.rotate(-0.32); g.translate(-X(50), -Y(60)); }
  g.fillStyle = '#c5c9ce'; g.beginPath(); g.ellipse(X(52), Y(66), X(30), Y(22), -0.2, 0, 7); g.fill(); g.stroke();             // body
  g.fillStyle = '#9ea3a8'; g.beginPath(); g.ellipse(X(60), Y(66), X(17), Y(11), -0.35, 0, 7); g.fill(); g.stroke();             // wing
  g.fillStyle = '#c5c9ce'; g.beginPath(); g.arc(X(30), Y(40), X(14), 0, 7); g.fill(); g.stroke();                               // head
  g.fillStyle = '#35dc8a'; g.beginPath(); g.ellipse(X(36), Y(53), X(9), Y(5), 0.3, 0, 7); g.fill();                             // green neck
  g.fillStyle = K.orange; g.beginPath(); g.moveTo(X(17), Y(40)); g.lineTo(X(6), Y(44)); g.lineTo(X(17), Y(46)); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(X(28), Y(37), X(4.5), 0, 7); g.fill(); g.lineWidth = 2.5 * s; g.stroke();
  g.fillStyle = INK; g.beginPath(); g.arc(X(27), Y(37.5), X(2.2), 0, 7); g.fill();
  g.lineWidth = 4 * s; g.strokeStyle = K.orange; g.beginPath(); g.moveTo(X(46), Y(86)); g.lineTo(X(44), Y(96)); g.moveTo(X(58), Y(86)); g.lineTo(X(58), Y(96)); g.stroke();
  g.restore();
  if (mood === 'puzzled') { g.fillStyle = INK; g.font = `900 ${Y(26)}px Lexend, sans-serif`; g.fillText('?', X(64), Y(30)); }
}
function drawNet(g, W, H) {
  const s = W / 100;
  g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 6 * s; g.beginPath(); g.moveTo(20 * s, 92 * s); g.lineTo(52 * s, 46 * s); g.stroke();
  g.strokeStyle = K.orange; g.lineWidth = 3 * s; g.stroke();
  g.fillStyle = 'rgba(255,255,255,.75)'; g.strokeStyle = INK; g.lineWidth = 4 * s;
  g.beginPath(); g.ellipse(66 * s, 30 * s, 22 * s, 17 * s, -0.5, 0, 7); g.fill(); g.stroke();
  g.lineWidth = 1.6 * s; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo((56 + k * 6) * s, 16 * s); g.lineTo((62 + k * 6) * s, 46 * s); g.stroke(); }
}
function drawEnvelope(g, W, H) {
  const s = W / 100;
  g.lineJoin = 'round'; g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 5 * s;
  g.beginPath(); g.rect(10 * s, 24 * s, 80 * s, 54 * s); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(10 * s, 24 * s); g.lineTo(50 * s, 56 * s); g.lineTo(90 * s, 24 * s); g.stroke();
  g.fillStyle = K.red; g.fillRect(68 * s, 30 * s, 14 * s, 12 * s);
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
  if (!(Array.isArray(C.levels) && C.levels.length && C.levels[0].items)) { C.levels = FALLBACK.levels; C.stars = FALLBACK.stars; }
  const CHART = chartOf(C);
  const TM = timingOf(C);
  const codesCfg = Object.assign({}, FALLBACK.codes, C.codes || {});
  const stationsCfg = Object.assign({}, FALLBACK.stations, C.stations || {});
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, C.captions || {});
  const hintsCfg = C.hints || {};
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const levels = C.levels;
  const isRemix = ctx.mode === 'remix';
  const params = new URLSearchParams(window.location.search);
  const playAll = !!params.get('all');
  const quick = params.get('seed') === 'test';
  const pLongAt = Number(params.get('longAt')) || 0, pRest = Number(params.get('rest')) || 0;
  const rm = () => !!kit.reducedMotion;
  const fewer = () => !!(kit.settings && kit.settings.fewerSounds);
  const sc = () => (kit.settings && kit.settings.slower ? (TM.slower || (kit.settings.timeScale || 1.5)) : 1);   // Slower: × timing.slower
  const longAt = () => (pLongAt || TM.longAt || 0.6) * sc();
  const restT = () => (pRest || TM.letterRest || 1.5) * sc();
  const GRACE = 0.12;                                                       // seconds either side of the line that count toward the wanted mark
  const easy = () => !!(kit.settings && (kit.settings.easyInput || kit.settings.latch || kit.settings.oneSwitch));
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const L = (key, o) => fill(lines[key] || LINES[key] || '', o || {});
  const store = ctx.store || null;
  const sget = (k, fb) => { try { return store ? store.get(k, fb) : fb; } catch (_) { return fb; } };
  const sset = (k, v) => { try { if (store) store.set(k, v); } catch (_) { /* optional */ } };
  const codeLabel = (code) => (code === 'mine' ? 'OUR CODE' : (codesCfg[code] || {}).label || String(code).toUpperCase());
  const codeWord = (code) => codeLabel(code).toLowerCase().replace(/ code$/, ' code');
  const stLabel = (id) => (ST[id] && ST[id].label) || (stationsCfg[id] && stationsCfg[id].label) || 'THE TOWER';
  const stName = (id) => ({ power: 'The Power Station', greenhouse: 'The Greenhouse', workshop: 'The Workshop' })[id] || 'The tower';

  // ── state ──
  const G = {
    phase: 'boot', li: 0, ii: 0, item: null, list: [], log: [], ideas: {}, ideaSlots: 0, trials: [], pick: null, completed: false, startLi: 0,
    toyDone: false, toyT: 0, toyN: 0, firstWrong: false, usedHint: false, rung: 0, rungAt: -99, idle: 0, misses: 0, noHints: false, noHintsNext: false,
    botMiss: {}, tx: null, wait: null, light: 0, cover: null, choice: null, chartCode: null, chartMix: null, mineChart: null, want: null, wordSt: null,
    sight: null, fogK: 0, fogOn: false, moodT: 0, lastSay: '', replaying: false, guide: false, spicyDone: false, afterSpicy: false, rx: null, sentLog: [],
  };
  let run = 0, alive = true;
  const ok = (my) => my === run && alive;
  const it0 = () => G.item || {};
  function waitFor(kind) { return new Promise((res) => { G.wait = { kind, res }; }); }
  function resolveWait(kind, v) { const w = G.wait; if (w && w.kind === kind) { G.wait = null; w.res(v); return true; } return false; }
  const gsec = (sec) => kit.afterExact(Math.max(0, sec) * 1000);         // wait game seconds, never stretched twice

  // ── stage ──
  const KEYGLYPH = `<svg viewBox="0 0 36 34" width="36" height="34" aria-hidden="true"><rect x="3" y="25" width="30" height="6" rx="2" fill="#fff" stroke="${INK}" stroke-width="2.5"/><path d="M8 22 L28 15" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><circle cx="28" cy="14" r="5" fill="${K.red}" stroke="${INK}" stroke-width="2.5"/><circle cx="10" cy="22" r="2.6" fill="${INK}"/></svg>`;
  const LEAN = kit.ui === 'lean';                          // the lean screen (?ui=lean, docs/design/11)
  const S = createStage25d(root, kit, {
    frame: '#00b85c', frameDark: '#00552a', frameInk: INK,          // science = green clip (brand.css --path-sci)
    label: 'Spark Works from the top of the Weather Tower: three toy stations with signal lamps and flap signs across a green circuit lawn, a big water tank, the tower lamp and a paper tape that draws every on and off',
    rail: [{ key: 'space', label: 'KEY', color: K.banana, hold: true }, { key: 'left', label: '0', color: K.white }, { key: 'right', label: '1', color: K.orange }, { key: 'click', label: 'OK', color: K.limeUi }],
    // lean: the one-switch scan walks only the keys that are on the bar and do something right now
    scanKeys: () => (LEAN ? ['left', 'right', 'space', 'click'].filter((k) => { const b = railBtn(k); return b && !b.hidden && !b.classList.contains('is-off'); }) : scanKeys()),
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    hud: [{ id: 'arrived', label: 'ARRIVED', value: '0' }, { id: 'first', label: 'FIRST TRY', value: 0 }],
    district: 'sci',
    // lean: a wider, shorter view with the desk across its bottom: the yard is framed tighter and sits above the desk
    camera: LEAN ? { fov: 24, tilt: 22, target: [0, 2.6, -4.6], fit: [36, 15.6], sway: 0.08 } : { fov: 24, tilt: 20, target: [0, 2.3, -4.2], fit: [37, 17.4], sway: 0.08 },
    sky: ['#39c8ff', '#9be7ff', '#d8f6ff'],
    pressSound: false,                // the KEY is the instrument here (the lamp tone); pads make their own toks
    lean: true,                       // no face on the instruction line: Ohm already stands in the yard (one face, one place)
  });
  const T = S.THREE;
  const voice = makeVoice(sfx);
  S.shell.classList.add('tr-shell');
  if (kit.el) kit.el.classList.add('tr-on');
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  // (lean: the keycap keeps its SPACE word; the key's picture sits beside its verb, see leanKey)
  if (!S.lean) { const b = railBtn('space'), g = b && b.querySelector('.s25-tool__glyph'); if (g) { g.innerHTML = KEYGLYPH; g.classList.remove('is-word'); } }
  const railEl = S.shell.querySelector('.s25-rail');
  if (S.lean && railEl) railEl.classList.add('tr-rail');
  const offLatch = keys.blockLatch ? keys.blockLatch(() => true) : () => {};   // a latched telegraph key would be one endless mark

  // ── the yard ──
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  // (lean: no trees between the stations: the lamps stand against plain hills)
  S.backdrop(S.lean ? { hills: [K.limeHi, '#9be8bb', K.greenHi, K.lime], clouds: 3, trees: false } : { hills: [K.limeHi, '#9be8bb', K.greenHi, K.lime], clouds: 4, trees: [[-21, -15], [-25, -11], [21, -16], [25, -12]] });   // the kit's default count (4)
  // the lawn: the shared quiet board mat (docs/design/13 §9b), with the gray wires between the stations and the tower
  S.mat2d(46, 20, (g, w, h) => {
    quietMat(g, w, h, 26, { base: '#7fdc9c', trace: '#6fc98a', ground: '#cdf5dc', r: 70, seed: 13 });
    g.strokeStyle = K.gray; g.lineWidth = 14; g.lineCap = 'round'; g.lineJoin = 'round';
    const px = (X) => ((X + 23) / 46) * w, pz = (Z) => ((Z + 13.5) / 20) * h;
    for (const id of ['power', 'greenhouse', 'workshop']) { g.beginPath(); g.moveTo(px(TOWER.x), pz(5.5)); g.lineTo(px(TOWER.x), pz(-1)); g.lineTo(px(ST[id].x), pz(-1)); g.lineTo(px(ST[id].x), pz(ST[id].z + 1.6)); g.stroke(); }
    g.fillStyle = K.whiteShade; for (const id of ['power', 'greenhouse', 'workshop']) { g.beginPath(); g.arc(px(ST[id].x), pz(ST[id].z + 1.6), 14, 0, 7); g.fill(); }
  }, { at: [0, 0.03, -3.5], px: 26 });
  // stations: toy buildings in clip colors
  const B = (w, h, d, o) => S.box(w, h, d, { r: 0.12, ...o });
  // Power Station (Ms. Watt): white walls, red door, banana roof, a red stack
  B(5.2, 3.2, 3.4, { color: K.white, at: [ST.power.x, 1.6, ST.power.z] });
  B(5.8, 0.6, 3.9, { color: K.banana, at: [ST.power.x, 3.45, ST.power.z] });
  B(1.3, 2.0, 0.2, { color: K.red, at: [ST.power.x - 0.9, 1.0, ST.power.z + 1.72] });
  S.cyl(0.45, 0.55, 2.6, { color: K.red, at: [ST.power.x + 1.6, 4.9, ST.power.z - 0.6], seg: 10 });
  B(1.2, 0.9, 0.2, { color: K.window, at: [ST.power.x + 1.2, 2.1, ST.power.z + 1.72] });
  // Greenhouse: a glass house with a white frame and a peaked roof
  B(5.6, 2.6, 3.4, { color: '#bff8ff', at: [ST.greenhouse.x, 1.3, ST.greenhouse.z] });
  { const roof = S.box(4.3, 4.3, 3.6, { r: 0.1, color: '#9ff0f6', at: [ST.greenhouse.x, 2.6, ST.greenhouse.z] }); roof.rotation.z = Math.PI / 4; roof.scale.set(0.92, 0.55, 1); roof.position.y = 2.75; }
  for (const dx of [-2.75, -0.9, 0.9, 2.75]) B(0.22, 2.7, 3.5, { color: K.white, at: [ST.greenhouse.x + dx, 1.35, ST.greenhouse.z] });
  B(5.9, 0.3, 3.7, { color: K.white, at: [ST.greenhouse.x, 2.65, ST.greenhouse.z] });
  { const pots = S.instanced(S.geo.sphere(1, 8), S.mat('#ffffff'), 6, { colors: true }); [[-1.8, K.lime], [-0.4, K.greenHi], [1.1, K.lime], [2.2, K.green]].forEach(([dx, c], i) => pots.set(i, ST.greenhouse.x + dx, 0.6, ST.greenhouse.z + 1.9, 0.5, 0.5, 0.5, 0, c)); pots.count(4); pots.commit(); }
  // Workshop: orange roof, gray walls, a big door
  B(5.4, 3.0, 3.4, { color: K.whiteShade, at: [ST.workshop.x, 1.5, ST.workshop.z] });
  B(6.0, 0.7, 3.9, { color: K.orange, at: [ST.workshop.x, 3.35, ST.workshop.z] });
  B(2.0, 2.2, 0.2, { color: K.grayDeep, at: [ST.workshop.x + 0.8, 1.1, ST.workshop.z + 1.72] });
  B(1.0, 0.8, 0.2, { color: K.window, at: [ST.workshop.x - 1.5, 2.0, ST.workshop.z + 1.72] });
  // the water tank: a big round tank on legs between the Power Station and the others
  S.cyl(TANK.r, TANK.r, TANK.h, { color: K.white, at: [TANK.x, 2.0 + TANK.h / 2, TANK.z], seg: 22 });
  S.cyl(TANK.r + 0.08, TANK.r + 0.08, 0.6, { color: K.sky, at: [TANK.x, 2.0 + TANK.h * 0.62, TANK.z], seg: 22 });
  S.cone(TANK.r + 0.3, 1.2, { color: K.sky, at: [TANK.x, 2.0 + TANK.h + 0.6, TANK.z], seg: 22 });
  { const legs = S.instanced(S.geo.box(0.3, 2.2, 0.3), S.mat(K.grayShade), 4); [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]].forEach(([dx, dz], i) => legs.set(i, TANK.x + dx, 1.1, TANK.z + dz)); legs.count(4); legs.commit(); }
  if (!S.lean) S.pin('TANK', V3(TANK.x, 4.4, TANK.z + TANK.r), { cls: 'tr-tag', anchor: 'center' });   // lean: a tank is a tank
  // the tower rail in front (white posts and a banana top bar)
  B(40, 0.5, 0.5, { color: K.white, at: [0, 1.3, 4.4] });
  { const posts = S.instanced(S.geo.box(0.35, 1.3, 0.35, 0.06), S.mat(K.white), 16); for (let i = 0; i < 13; i++) posts.set(i, -18 + i * 3, 0.65, 4.4); posts.count(13); posts.commit(); }
  B(40, 0.9, 1.6, { color: K.greenShade, at: [0, 0.4, 5.2] });

  // ── lamps: round toy bulbs on poles. On = banana + a soft ring + a small glow; off = gray ──
  const matOff = S.mat(K.gray), matOn = new T.MeshBasicMaterial({ color: K.banana });
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,140,.85)'); gr.addColorStop(0.55, 'rgba(255,226,90,.35)'); gr.addColorStop(1, 'rgba(255,220,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  })();
  const glowMat = new T.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false });
  const lamps = {};
  function makeLamp(id, x, y, z, r, rim, pole = true) {
    if (pole) S.cyl(0.13, 0.16, y - 0.2, { color: K.grayDeep, at: [x, (y - 0.2) / 2, z], seg: 6 });
    const bulb = S.sphere(r, { at: [x, y, z], seg: 14 }); bulb.material = matOff;
    const ring = new T.Mesh(new T.TorusGeometry(r * 1.02, r * 0.2, 6, 20), S.mat(rim || K.white)); ring.position.set(x, y, z); S.scene.add(ring);
    const glow = new T.Sprite(glowMat); glow.scale.set(r * 4.2, r * 4.2, 1); glow.position.set(x, y, z + 0.05); glow.visible = false; S.scene.add(glow);
    lamps[id] = { id, bulb, ring, glow, on: false, x, y, z, r };
    return lamps[id];
  }
  makeLamp('power', ST.power.lampX, LAMP_Y, ST.power.z + 1.2, 0.6, K.white);
  makeLamp('greenhouse', ST.greenhouse.lampX, LAMP_Y + 0.5, ST.greenhouse.z + 1.2, 0.6, K.white);
  S.cyl(0.13, 0.16, LAMP_Y, { color: K.grayDeep, at: [ST.workshop.x, LAMP_Y / 2, ST.workshop.z + 1.2], seg: 6 });
  B(2.9, 0.22, 0.3, { color: K.grayDeep, at: [ST.workshop.x, LAMP_Y - 0.35, ST.workshop.z + 1.2] });
  makeLamp('workshop0', ST.workshop.x - 1.25, LAMP_Y, ST.workshop.z + 1.2, 0.5, K.white, false);
  makeLamp('workshop1', ST.workshop.x + 1.25, LAMP_Y, ST.workshop.z + 1.2, 0.5, K.orange, false);
  S.cyl(0.24, 0.32, TOWER.y - 0.6, { color: K.grayDeep, at: [TOWER.x, (TOWER.y - 0.6) / 2 + 0.6, TOWER.z], seg: 8 });
  makeLamp('tower', TOWER.x, TOWER.y + 0.25, TOWER.z, 0.78, K.banana, false);
  makeLamp('pad0', PADL.x0, PADL.y, PADL.z, 0.4, K.white);
  makeLamp('pad1', PADL.x1, PADL.y, PADL.z, 0.4, K.orange);
  const ringMat = matOn;
  function lampSet(id, on) {
    const l = lamps[id]; if (!l || l.on === !!on) return;
    l.on = !!on; l.bulb.material = on ? matOn : matOff; l.glow.visible = !!on && !rm(); l.bulb.scale.setScalar(on && !rm() ? 1.08 : 1);
    void ringMat;
  }
  const lampPos = (id) => { const l = lamps[id]; return V3(l.x, l.y, l.z); };
  const stationLamp = (id, bit) => (id === 'workshop' ? `workshop${bit == null ? 0 : bit}` : id);

  // signs: split-flap boards, four cells
  const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; };
  const signs = {};
  function makeSign(id, label, target, anchor = 'bottom') {
    const el = mk('tr-sign', `<span>${esc(label)}</span><span class="tr-flaps"><i></i><i></i><i></i><i></i></span>`);
    const pin = S.pin(el, target, { anchor });
    signs[id] = { el, pin, cells: Array.from(el.querySelectorAll('.tr-flaps i')), text: '' };
  }
  makeSign('power', 'POWER STATION', V3(ST.power.x + 0.2, 2.6, ST.power.z + 1.9), 'center');
  makeSign('greenhouse', 'GREENHOUSE', V3(ST.greenhouse.x - 0.4, 2.0, ST.greenhouse.z + 1.9), 'center');
  makeSign('workshop', 'WORKSHOP', V3(ST.workshop.x - 0.4, 2.6, ST.workshop.z + 1.9), 'center');
  // (lean: the tower's sign stands on the tower, just over its lamp)
  makeSign('tower', S.lean ? 'TOWER' : 'WEATHER TOWER', S.lean ? V3(TOWER.x, TOWER.y + 1.25, TOWER.z) : V3(TOWER.x - 5.4, 2.9, TOWER.z), S.lean ? 'bottom' : 'center');
  function signSet(id, text, o = {}) {
    const s = signs[id]; if (!s) return;
    const t = String(text || '').slice(0, 4);
    s.cells.forEach((c, k) => {
      const ch = t[k] || '';
      const was = c.textContent;
      c.textContent = ch;
      c.classList.toggle('is-q', ch === '?' || (!!o.doubt && k === t.length - 1) || (o.diff != null && !!ch && o.diff[k] !== ch));
      c.classList.toggle('is-ok', !!o.ok && !!ch);
      if (ch && ch !== was && !rm()) { c.classList.remove('is-flip'); void c.offsetWidth; c.classList.add('is-flip'); }
    });
    s.text = t;
  }
  function signTalk(id) { for (const [k, s] of Object.entries(signs)) s.el.classList.toggle('is-talk', k === id); }
  function signsClear() { for (const id of Object.keys(signs)) signSet(id, ''); signTalk(null); }

  // characters
  // lean: Ohm stands at the rail left of the tower lamp; his balloon opens to his left, over the empty lawn (never a sign)
  const OHM_HERE = S.lean ? [-6.6, 0, 2.2] : OHM_AT;
  const ohm = S.sprite({ cast: 'ohm', mood: 'happy', height: 4.8, at: OHM_HERE });
  ohm.obj.userData.floor = 0; S.blob(ohm.obj, { r: 1.5 });
  const STAT_HERE = S.lean ? [15.4, 0, -2.4] : STATIC_AT;            // lean: a step back, so the desk never hides him
  const stat = S.sprite({ cast: 'static', mood: 'happy', height: 2.2, at: STAT_HERE });
  stat.obj.userData.floor = 0; S.blob(stat.obj, { r: 0.8 });
  const pigeon = S.sprite({ draw: drawPigeon, w: 128, h2: 128, height: 1.2, at: [ST.power.x - 1.9, 3.75, ST.power.z + 1.4], mood: 'happy', bob: 0.03 });
  const net = S.sprite({ draw: drawNet, w: 128, h2: 128, height: 2.0, at: [STAT_HERE[0] - 1.2, 0.6, STAT_HERE[2] + 0.1], bob: 0 });
  net.obj.visible = false;
  const envelope = S.sprite({ draw: drawEnvelope, w: 128, h2: 128, height: 0.9, at: [STAT_HERE[0], 1.4, STAT_HERE[2] + 0.2], bob: 0 });
  envelope.obj.visible = false;
  // lean: no YOU / 0 1 tags (your lamp lights when you squeeze; the key bar names the pads)
  if (!S.lean) { S.pin('YOU', V3(TOWER.x, TOWER.y + 1.45, TOWER.z), { cls: 'tr-tag tr-tag--you', anchor: 'bottom' }); S.pin('0   1', V3((PADL.x0 + PADL.x1) / 2, PADL.y + 0.85, PADL.z), { cls: 'tr-tag', anchor: 'bottom' }); }
  // the hold bar and the rest bar beside the tower lamp
  const barsEl = mk('tr-bars', '<span>HOLD</span><span class="tr-bar tr-bar--hold"><i></i><u></u></span><span>REST</span><span class="tr-bar tr-bar--rest is-rest"><i></i></span>');
  const holdBarEl = barsEl.querySelector('.tr-bar--hold'), holdFill = holdBarEl.querySelector('i'), holdNotch = holdBarEl.querySelector('u'), restFill = barsEl.querySelector('.tr-bar--rest i');
  const BAR_FULL = 1.7;                                                    // the hold bar spans 1.7 × the long point; the notch sits at 1/1.7
  holdNotch.style.left = `${(100 / BAR_FULL).toFixed(1)}%`;
  const barsPin = S.pin(barsEl, V3(PADL.x1 + 0.9, TOWER.y + 0.2, TOWER.z), { anchor: 'left' });
  const onPin = S.pin(mk('tr-on', 'ON'), V3(0, 0, 0), { anchor: 'bottom' }); onPin.show(false);
  // the sight line: a dotted line from the tower lamp to the station that is talking
  const DOTS = 22;
  const dots = S.instanced(S.geo.sphere(0.12, 6), S.mat('#ffffff'), DOTS, { colors: true });
  dots.count(0); dots.commit();
  // fog: a slow white bank
  const FOGN = 9;
  const fogIns = S.instanced(S.geo.sphere(1, 10), new T.MeshToonMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false }), FOGN);
  fogIns.count(0); fogIns.commit();

  // ── DOM ──
  const taskEl = mk('tr-task');
  const sayWrap = mk('tr-say', '<div class="s25-bubble"><span class="s25-bubble__who">OHM</span><span class="tr-say__t"></span></div>');
  const sayT = sayWrap.querySelector('.tr-say__t'), bubble = sayWrap.firstChild;
  const sWrap = mk('tr-ssay', '<div class="s25-bubble"><span class="s25-bubble__who">STATIC</span><span class="tr-ssay__t"></span></div>');
  const sSayT = sWrap.querySelector('.tr-ssay__t');
  const deskEl = mk('tr-desk');
  const chartEl = mk('tr-chart');
  const tapeWrap = mk('tr-tapewrap');
  const tlabels = mk('tr-tlabels');
  const tapeCv = document.createElement('canvas'); tapeCv.className = 'tr-tape';
  tapeWrap.append(tlabels, tapeCv);
  deskEl.append(chartEl, tapeWrap);
  sayWrap.style.display = 'none'; sWrap.style.display = 'none'; taskEl.style.display = 'none';
  // lean: the answers (tiles, the fair-test table, the copies, the picture wall) sit on the desk, above the chart: one
  // fixed place for everything to read or answer; the question is the instruction line, the story is Ohm's balloon
  if (S.lean) { deskEl.prepend(taskEl); S.view.append(deskEl); } else S.view.append(deskEl, taskEl, sayWrap, sWrap);
  const tg = tapeCv.getContext('2d');

  // lean: talk balloons over the speakers' heads, tails down at them (no name tags: the tail says who); one voice at a time
  // both open sideways at head height, into empty lawn: Ohm's to his left, Static's to his left (tails point at them)
  const mkBal = (side) => { const d = mk(`s25-bubble tr-bal tr-bal--${side}`, '<span></span>'); return d; };
  const oBal = mkBal('side'), sBal = mkBal('side');
  const oBalPin = S.lean ? S.pin(oBal, () => V3(ohm.obj.position.x - 1.3, ohm.obj.position.y + 2.4, ohm.obj.position.z), { anchor: 'right', offset: [-20, 0] }) : null;
  const sBalPin = S.lean ? S.pin(sBal, () => V3(stat.obj.position.x - 0.9, stat.obj.position.y + 1.3, stat.obj.position.z), { anchor: 'right', offset: [-20, 0] }) : null;
  if (S.lean) { for (const pn of [oBalPin, sBalPin]) { pn.show(false); pn.el.style.zIndex = '6'; } }   // a balloon is never drawn behind a sign
  /** Lean: keep a side balloon inside the play view, between the instruction line and the desk (it slides up or down;
   *  its tail stays at the speaker's head height as far as it can). */
  function keepInView(pn, inner) {
    if (!pn || !pn.shown) return;
    const v = S.view.getBoundingClientRect(); if (!v.width) return;
    const r = inner.getBoundingClientRect(), off = pn.o.offset;
    const cur = off[1], natT = r.top - cur, natB = r.bottom - cur, top = v.top + 8, bot = deskEl.getBoundingClientRect().top - 8;
    let dy = 0;
    if (natB > bot) dy = bot - natB;
    if (natT + dy < top) dy = top - natT;
    dy = Math.round(dy);
    // (a narrow view: never past the left edge; it may step a little closer to the speaker instead)
    if (pn.baseX == null) pn.baseX = off[0];
    const curX = off[0] - pn.baseX, natL = r.left - curX, dx = Math.max(0, Math.round(v.left + 6 - natL));
    if (dx !== curX) pn.o.offset = [pn.baseX + dx, pn.o.offset[1]];
    if (dy !== cur) { pn.o.offset = [pn.o.offset[0], dy]; inner.style.setProperty('--tail', `${Math.max(-(r.height / 2 - 18), Math.min(r.height / 2 - 18, -dy))}px`); }
  }
  /** How long a lean balloon stays up (game ms): long enough to read it twice. */
  const balMs = (t) => Math.min(6500, 2600 + String(t || '').length * 55);
  /** Lean: a line as balloons of ≤ 12 words (its short twin if it has one, else whole sentences grouped). */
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
  let chainN = 0;
  /** Ohm says a long line: default, one bubble; lean, one balloon after another (each ≤ 12 words). */
  function sayChain(text, mood) {
    if (!S.lean) { say(text, mood); return; }
    const list = leanSplit(String(text || '').trim());
    const my = ++chainN;
    let i = 0;
    const next = () => { if (my !== chainN || i >= list.length) return; const t = list[i++]; say(t, mood, null, true); if (i < list.length) kit.after(balMs(t) * 0.85, next); };
    next();
  }

  function say(text, mood, kicker, chained) {
    if (S.lean) {
      if (!chained) chainN++;
      const t = leanLine(text || '', LEAN_SAY);
      if (mood) setMood(mood);
      if (!t) { S.voice.hide('ohm'); return; }
      S.voice.say('ohm', { on: () => { oBal.firstChild.textContent = t; oBalPin.show(true); oBal.classList.remove('is-new'); void oBal.offsetWidth; oBal.classList.add('is-new');
        if (kit.settings && kit.settings.readAloud) { try { sfx.say(t); } catch (_) { /* no speech */ } } }, off: () => oBalPin.show(false) }, balMs(t));
      hud.describe(t); G.lastSay = t;
      return;
    }
    sayT.innerHTML = (kicker ? `<span class="tr-say__k">${esc(kicker)}</span>` : '') + esc(text || '');
    sayWrap.style.display = text ? '' : 'none';
    if (text && !rm()) { bubble.classList.remove('s25-pop'); void bubble.offsetWidth; bubble.classList.add('s25-pop'); }
    if (mood) setMood(mood);
    if (text) { hud.describe(text); G.lastSay = text; if (kit.settings && kit.settings.readAloud) { try { sfx.say(text); } catch (_) { /* no speech */ } } }
  }
  function setMood(m, hold = 2.4) { ohm.setMood(m); G.moodT = hold; }
  let sSayN = 0;
  function staticSay(text, ms = 3000) {
    if (S.lean) {
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) S.voice.hide('static');
      else { S.voice.say('static', { on: () => { sBal.firstChild.textContent = t; sBalPin.show(true); }, off: () => sBalPin.show(false) }, Math.max(ms, balMs(t))); hud.describe(t); }
      return;
    }
    sSayT.textContent = text || ''; sWrap.style.display = text ? '' : 'none';
    sWrap.style.bottom = `${(deskEl.offsetHeight || 190) + 22}px`;
    if (text) { hud.describe(text); const my = ++sSayN; if (ms > 0) kit.after(ms, () => { if (sSayN === my) sWrap.style.display = 'none'; }); }
  }
  const cap = (() => { const last = {}; return (id, ms = 1100) => { if (!caps[id]) return; const now = kit.time; if (last[id] != null && now - last[id] < 1.2) return; last[id] = now; hud.caption(caps[id], ms); }; })();

  // ── the task panel ──
  const task = { kicker: '', code: '', story: '', ask: '', word: null, choices: null, table: null, pic: null, copies: null, clock: null, keysHtml: '', wide: false };
  function setTask(o) { Object.assign(task, o); renderTask(); }
  function clearTask() { Object.assign(task, { kicker: '', code: '', story: '', ask: '', word: null, choices: null, table: null, pic: null, copies: null, clock: null, keysHtml: '', wide: false }); renderTask(); }
  function patHtml(p, code, o = {}) {
    const s = String(p || '');
    let inner = '';
    if (code === 'twoKey' || /^[01]+$/.test(s) && code !== 'count' && code !== 'shortLong') inner = s.split('').map((b) => `<i class="b${b}">${b}</i>`).join('');
    else inner = s.split('').map((c) => (c === '-' && code !== 'count' ? '<i class="l"></i>' : '<i class="s"></i>')).join('');
    return `<span class="tr-pat${o.gray ? ' is-gray' : ''}">${inner}</span>`;
  }
  function renderTask() {
    const t = task;
    // lean: only what the child reads or answers stays (tiles, the table, the copies, the picture wall); the goal is the
    // instruction line, the story is Ohm's balloon, the word to send is on the chart (its next letter lit) and the signs
    const has = S.lean ? (t.choices || t.table || t.pic || t.copies) : (t.kicker || t.story || t.ask || t.word || t.choices || t.table || t.pic);
    taskEl.style.display = has ? '' : 'none';
    if (!has) return;
    taskEl.classList.toggle('is-wide', !!t.wide);
    let h = '';
    if (S.lean) { /* no kicker, code pill, clock, story, ask or word row */ } else if (t.kicker || t.code || t.clock != null) h += `<div class="tr-head">${t.kicker ? `<span class="tr-kick">${esc(t.kicker)}</span>` : ''}${t.code ? `<span class="tr-code">${esc(t.code)}</span>` : ''}${t.clock != null ? `<span class="tr-clock">${esc(t.clock)}</span>` : ''}</div>`;
    if (t.story && !S.lean) h += `<div class="tr-story">${esc(t.story)}</div>`;
    if (t.ask && !S.lean) h += `<div class="tr-ask">${esc(t.ask)}</div>`;
    if (t.word && !S.lean) {
      const w = t.word;
      h += '<div class="tr-word">' + w.letters.map((x, k) => {
        if (x.gap) return '<span class="tr-wl is-gap"></span>';
        const cls = ['tr-wl', k === w.now ? 'is-now' : '', x.state === 'done' ? 'is-done' : x.state === 'miss' ? 'is-miss' : '', k === w.now && G.guide ? 'is-guide' : ''].join(' ');
        return `<span class="${cls}"><b>${esc(x.letter)}</b>${w.showPat ? patHtml(x.pat, w.code, { gray: true }) : ''}</span>`;
      }).join('') + '</div>';
    }
    if (t.copies) h += `<div class="tr-copies">${t.copies.map((c) => `<span class="tr-copy">${esc(c.label)} <span class="tr-sign"><span class="tr-flaps">${String(c.text).padEnd(4, ' ').slice(0, 4).split('').map((ch) => `<i${ch === '?' ? ' class="is-q"' : ''}>${esc(ch.trim())}</i>`).join('')}</span></span></span>`).join('')}</div>`;
    if (t.pic) h += `<div class="tr-pic">${t.pic.map((on) => `<i class="${on ? 'is-on' : ''}"></i>`).join('')}</div>`;
    if (t.table) {
      h += `<table class="tr-table"><tr><th>CODE</th><th>SECONDS</th><th>LETTERS RIGHT</th></tr>${t.table.map((r) => `<tr class="is-row${r.fresh ? ' is-new' : ''}${r.mine ? ' is-mine' : ''}"><td>${esc(r.label)}</td><td>${esc(r.seconds)}</td><td>${esc(r.right)}</td></tr>`).join('')}</table>`;
      for (const r of t.table) r.fresh = false;                          // a new row writes itself once
    }
    if (t.choices) {
      const c = t.choices;
      h += `<div class="tr-choices">${c.list.map((x, k) => `<span class="tr-ch${k === c.sel ? ' is-on' : ''}${c.tried.has(k) ? ' is-tried' : ''}${c.gone.has(k) ? ' is-gone' : ''}${c.right === k ? ' is-right' : ''}">${esc(x)}</span>`).join('')}</div>`;
      if (!S.lean) h += `<div class="tr-keys"><span class="s25-key">←</span><span class="s25-key">→</span> choose · <span class="s25-key">CLICK</span> OK</div>`;
    } else if (t.keysHtml && !S.lean) h += `<div class="tr-keys">${t.keysHtml}</div>`;
    taskEl.innerHTML = h;
  }

  // ── the chart: eight letter tiles with the code of the moment drawn under each ──
  let chartKey = '';
  function chartPattern(row, code) {
    if (code === 'mine') return (G.mineChart && G.mineChart[row.letter]) || '';
    return patternOf(row, code);
  }
  function renderChart(force) {
    // lean: the chart is on the desk only while it is needed (reading, sending, the mixed-up chart); answers take its place
    if (S.lean) {
      const on = !!G.chartCode && tape.mode === 'live' && (G.phase !== 'choice' || !!G.chartMix);   // (two tapes laid together: the tapes are the chart)
      if (chartEl.hidden === on) { chartEl.hidden = !on; chartEl.style.display = on ? '' : 'none'; }
      const tOn = !(G.phase === 'choice' && tape.mode === 'live'); if (tapeWrap.hidden === tOn) { tapeWrap.hidden = !tOn; tapeWrap.style.display = tOn ? '' : 'none'; }   // a question needs no live tape
    }
    const code = G.chartCode;
    const mineKind = G.mineChart ? G.mineChart.__kind : '';
    const key = [code, G.light, G.cover ? Array.from(G.cover).join() : '', G.chartMix ? G.chartMix.join('') : '', G.want || '', G.mineChart ? JSON.stringify(G.mineChart) : '', G.phase === 'pick' || G.phase === 'rxPattern' ? 'L' : ''].join('|');
    if (!force && key === chartKey) return;
    chartKey = key;
    const showLight = G.phase === 'pick' || G.phase === 'rxPattern';
    chartEl.innerHTML = `<span class="tr-chart__l">${esc(code ? codeLabel(code) : 'CHART')}</span>` + CHART.map((r, k) => {
      const letter = G.chartMix ? G.chartMix[k] : r.letter;
      const p = chartPattern(r, code || 'shortLong');
      const pc = code === 'mine' ? (mineKind === 'pads' ? 'twoKey' : 'shortLong') : (code || 'shortLong');
      const cls = ['tr-tile', showLight && k === G.light ? 'is-lit' : '', G.cover && G.cover.has(k) ? 'is-cover' : '', G.chartMix ? 'is-mixed' : '', G.want === r.letter ? 'is-want' : '', code === 'mine' && !p ? 'is-empty' : ''].join(' ');
      return `<div class="${cls}" data-k="${k}"><b>${esc(letter)}</b>${code ? patHtml(p, pc) : ''}</div>`;
    }).join('');
  }
  function flipTile(k) { const t = chartEl.querySelector(`[data-k="${k}"]`); if (t && !rm()) { t.classList.remove('is-flip'); void t.offsetWidth; t.classList.add('is-flip'); } }

  // ── the tape: a paper band that draws every on and off as it happens ──
  const PPS = 78;                                                          // pixels per second of tape
  const tape = { rows: ['key'], ev: [], boxes: [], mode: 'live', model: null, t: 0, guide: null, hop: null, counts: null, blinkAt: -99 };
  function tapeRows(rows, labels) {
    tape.rows = rows; tape.ev = []; tape.boxes = []; tape.mode = 'live'; tape.model = null; tape.counts = null; tape.hop = null;
    tapeWrap.classList.toggle('is-bare', S.lean);                      // lean: the live tape needs no row names
    tlabels.innerHTML = (labels || rows.map((r) => ({ key: 'KEY', 1: '1 LAMP', 0: '0 LAMP', pads: '0 · 1' })[r] || r)).map((l) => `<span>${esc(l)}</span>`).join('');
    sizeTape();
  }
  function sizeTape() {
    const n = tape.mode === 'live' ? tape.rows.length : (tape.model ? tape.model.rows.length : 1);
    const twoK = tape.mode !== 'live' && tape.model && tape.model.rows.some((r) => r.code === 'twoKey');
    const h = tape.mode === 'live' ? (n > 1 ? 74 : 56) : Math.min(150, 14 + n * (twoK && !S.lean ? 44 : 34));   // (lean: compact rows, the desk stays low)
    const w = Math.max(120, tapeCv.clientWidth || 600);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    tapeCv.style.height = h + 'px';
    if (tapeCv.width !== Math.round(w * dpr) || tapeCv.height !== Math.round(h * dpr)) { tapeCv.width = Math.round(w * dpr); tapeCv.height = Math.round(h * dpr); }
    tape.W = w; tape.H = h; tape.dpr = dpr;
  }
  const addEv = (row, o = {}) => { const e = { row, t0: tape.t, t1: null, kind: o.kind || 'bar', long: !!o.long, ghost: !!o.ghost, src: o.src || 'tower' }; tape.ev.push(e); if (tape.ev.length > 260) tape.ev.splice(0, 60); return e; };
  const endEv = (e) => { if (e && e.t1 == null) e.t1 = tape.t; };
  function boxAround(evs, state = 'ok') {
    const list = (evs || []).filter(Boolean); if (!list.length) return null;
    const b = { t0: Math.min(...list.map((e) => e.t0)) - 0.07, t1: Math.max(...list.map((e) => (e.t1 == null ? tape.t : e.t1))) + 0.07, state, at: kit.time };
    tape.boxes.push(b); if (tape.boxes.length > 40) tape.boxes.shift();
    return b;
  }
  function tapeModel(rows, o = {}) { tapeWrap.classList.remove('is-bare'); tape.mode = o.mode || 'model'; tape.model = { rows, hi: o.hi || null }; tape.blinkAt = kit.time; tape.counts = null; tape.hop = null; tlabels.innerHTML = rows.map((r) => `<span>${esc(r.label)}${r.count != null ? `<em>${r.count}</em>` : ''}</span>`).join(''); sizeTape(); }
  function tapeLabelsRefresh() { if (tape.model) tlabels.innerHTML = tape.model.rows.map((r) => `<span>${esc(r.label)}${r.count != null ? `<em>${r.count}</em>` : ''}</span>`).join(''); }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, Math.max(1, w), h, Math.min(r, w / 2, h / 2)); }
  function drawTape() {
    if (!tape.W) sizeTape();
    if (Math.abs((tapeCv.clientWidth || 0) - tape.W) > 2) sizeTape();
    const g = tg, W = tape.W, H = tape.H;
    g.setTransform(tape.dpr, 0, 0, tape.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = K.paper; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#efe6c4'; g.lineWidth = 1; for (let x = (-(tape.t * PPS) % 26 + 26) % 26; x < W; x += 26) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    if (tape.mode === 'live') return drawLive(g, W, H);
    drawModel(g, W, H);
  }
  const LONGW = () => longAt();
  function drawBar(g, x, y, w, h, long, ghost, hl) {
    if (ghost) {
      g.setLineDash([4, 4]); g.strokeStyle = '#9aa0a8'; g.lineWidth = 2.5; rr(g, x, y, w, h, 5); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#ffffff'; for (const [dx, dy, r] of [[w / 2 - 5, -3, 6], [w / 2 + 3, -5, 7], [w / 2 + 10, -2, 5]]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); g.strokeStyle = '#aeb3bb'; g.lineWidth = 1.5; g.stroke(); }
      return;
    }
    if (hl) { g.fillStyle = K.purple; rr(g, x - 4, y - 4, w + 8, h + 8, 8); g.fill(); }
    g.fillStyle = INK; rr(g, x, y, w, h, 5); g.fill();
    if (long && w > 12) { g.fillStyle = K.banana; rr(g, x + 3, y + 3, w - 6, h - 6, 3); g.fill(); }
  }
  function drawLive(g, W, H) {
    const pen = W - 150, n = tape.rows.length, rowH = (H - 10) / n;
    const X = (t) => pen - (tape.t - t) * PPS;
    const rowY = (r) => 5 + r * rowH + rowH / 2;
    if (n > 1) { g.strokeStyle = '#e4dcbc'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 5 + rowH); g.lineTo(W, 5 + rowH); g.stroke(); }
    for (const b of tape.boxes) {
      const x0 = X(b.t0), x1 = X(b.t1); if (x1 < -10) continue;
      const pulse = b.state === 'pulse' && (kit.time - b.at) < 2.4 && Math.floor((kit.time - b.at) / 0.6) % 2 === 0;
      g.strokeStyle = b.state === 'off' ? K.red : pulse ? K.purple : INK; g.lineWidth = pulse ? 5 : 3;
      if (b.state === 'off') g.setLineDash([6, 4]);
      rr(g, x0, 3, x1 - x0, H - 6, 8); g.stroke(); g.setLineDash([]);
    }
    for (const e of tape.ev) {
      const x0 = X(e.t0), x1 = X(e.t1 == null ? tape.t : e.t1); if (x1 < -4) continue;
      const r = Math.max(0, tape.rows.indexOf(e.row)), y = rowY(r);
      if (e.kind === 'dot') { const s = Math.min(18, rowH - 8); drawBar(g, x0, y - s / 2, Math.max(s, x1 - x0), s, false, e.ghost); g.fillStyle = e.row === '1' || e.bit === '1' ? K.orange : '#ffffff'; if (!e.ghost) { rr(g, x0 + 3, y - s / 2 + 3, Math.max(s, x1 - x0) - 6, s - 6, 3); g.fill(); } continue; }
      const long = e.long || ((e.t1 == null ? tape.t : e.t1) - e.t0) >= LONGW();
      drawBar(g, x0, y - 9, x1 - x0, 18, long, e.ghost);
    }
    // the guide (hint rung 4): the wanted pattern in gray, to squeeze along with
    if (tape.guide) {
      let x = pen + 14; const y = rowY(0);
      g.globalAlpha = 0.45;
      const gw = (c) => (c === '-' ? 1.05 : 0.3) * PPS, gap = 0.2 * PPS;
      const tot = tape.guide.reduce((a2, c) => a2 + gw(c) + gap, -gap), k = Math.min(1, (W - x - 10) / Math.max(1, tot));
      for (const c of tape.guide) { drawBar(g, x, y - 9, gw(c) * k, 18, c === '-', false); x += (gw(c) + gap) * k; }
      g.globalAlpha = 1;
    }
    // the pen that writes the tape
    g.fillStyle = INK; g.beginPath(); g.moveTo(pen + 2, H - 2); g.lineTo(pen + 9, H - 14); g.lineTo(pen - 5, H - 14); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(31,26,46,.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(pen + 2, 2); g.lineTo(pen + 2, H - 14); g.stroke();
  }
  // mark-aligned tapes (laid together, compare, the picture): one row per tape, a box per letter
  const MW = { s: 20, l: 58, b: 18, gap: 9, lgap: 22 };
  function patWidth(p, code) { const s = String(p || ''); if (!s) return 24; let w = 0; for (const c of s) w += (code === 'twoKey' ? MW.b : c === '-' && code !== 'count' ? MW.l : MW.s) + MW.gap; return w - MW.gap + 16; }
  function drawModel(g, W, H) {
    const M = tape.model; if (!M) return;
    const n = M.rows.length, rowH = (H - 8) / n;
    const aligned = tape.mode === 'model';
    const nL = Math.max(...M.rows.map((r) => r.pats.length));
    const widths = [];
    for (let i = 0; i < nL; i++) widths.push(aligned ? Math.max(...M.rows.map((r) => patWidth(r.pats[i], r.code))) : null);
    const blinkOn = !M.hi || (kit.time - tape.blinkAt) > 2.4 * sc() ? true : Math.floor((kit.time - tape.blinkAt) / (0.6 * sc())) % 2 === 0;
    M.rows.forEach((row, r) => {
      const top = 4 + r * rowH, mid = top + rowH / 2;
      let x = 8, k = 0;
      row.pats.forEach((p, i) => {
        const w = aligned ? widths[i] : patWidth(p, row.code);
        g.strokeStyle = INK; g.lineWidth = 2.5; rr(g, x, top + 3, w, rowH - 6, 7); g.stroke();
        let mx = x + 8;
        String(p || '').split('').forEach((c, j) => {
          const hl = M.hi && M.hi.row === r && M.hi.letter === i && M.hi.mark === j && blinkOn;
          const hop = tape.hop && tape.hop.row === r && tape.hop.k === k ? -6 : 0;
          if (row.code === 'twoKey') {
            const s = Math.min(16, rowH / 2 - 5), y = c === '1' ? mid - s - 1 : mid + 1;
            if (hl) { g.fillStyle = K.purple; rr(g, mx - 4, y - 4 + hop, MW.b + 8, s + 8, 7); g.fill(); }
            g.fillStyle = INK; rr(g, mx, y + hop, MW.b, s, 4); g.fill(); g.fillStyle = c === '1' ? K.orange : '#fff'; rr(g, mx + 3, y + 3 + hop, MW.b - 6, s - 6, 2); g.fill();
            mx += MW.b + MW.gap;
          } else {
            const long = c === '-' && row.code !== 'count', w2 = long ? MW.l : MW.s;
            drawBar(g, mx, mid - 8 + hop, w2, 16, long, row.ghost && row.ghost.letter === i && row.ghost.mark === j, hl);
            mx += w2 + MW.gap;
          }
          k++;
        });
        if (M.hi && M.hi.row === r && M.hi.letter === i && M.hi.mark >= String(p || '').length && blinkOn) { g.fillStyle = K.purple; rr(g, mx - 2, mid - 10, 10, 20, 4); g.fill(); }
        x += w + MW.lgap;
      });
    });
  }

  // ── sounds (each with a caption and a visible twin on the tape) ──
  const E = sfx.engine || null;
  const midiOf = (deg) => { let m = E && E.sc ? E.sc(deg) : 69; while (m < 66) m += 12; while (m > 84) m -= 12; return m; };
  // THE LAMP TONE, the signature: the engine's hold voice made clear (triangle + a sine an octave up, 15 ms in, 40 ms
  // out) on la of the bed's key, sounding for exactly as long as the key is down. Past the long point the octave
  // partial opens up over 80 ms (its lowpass slides from below the octave to well above it): "now it is long".
  let hum = null;
  function humStart() {
    humStop(0.02);
    if (!sfx.hold || !E) return;
    const m = midiOf(DEGREE.tower), f0 = 440 * Math.pow(2, (m - 69) / 12);
    const h = sfx.hold({ key: 'space', midi: m, gain: 0.12, attack: 0.015, cat: 'feedback', lp: f0 * 1.3, essential: true, vib: false, caption: false, maxSec: 30,
      layers: [{ type: 'triangle' }, { type: 'sine', mul: 2, g: 0.55, lp: true }] });
    if (!h || !h.on) return;
    hum = h; hum.f0 = f0; hum.long = false;
  }
  function humLong() { if (hum && !hum.long) { hum.long = true; hum.set({ lp: hum.f0 * 5, glide: 0.04 }); } }
  function humStop(rel = 0.04) { if (hum) { hum.stop(rel); hum = null; } }
  // a station lamp: the same voice on that station's own degree, for exactly as long as the lamp is on
  function sLamp(id, dur) {
    const deg = DEGREE[id] == null ? DEGREE.power : DEGREE[id];
    voice('lamp-' + id, 0, (Ev) => {
      const f = Ev.hz(midiOf(deg)), d = Math.max(0.06, dur / Math.max(0.25, kit.speed || 1));
      Ev.T({ type: 'triangle', f, a: 0.015, h: Math.max(0, d - 0.055), d: 0.04, g: 0.11 });
      Ev.T({ f: f * 2, a: 0.015, h: Math.max(0, d - 0.055), d: 0.04, g: 0.035 });
    });
  }
  // the pads: two dry toks a fourth apart (tup, tip), no sustain: taps, not marks
  function sPad(bit) { voice('pad', 0.03, (Ev) => { const f = Ev.hz(midiOf(bit === '1' ? 3 : 0)); Ev.T({ type: 'triangle', f: f * 1.5, f1: f, pt: 0.01, a: 0.001, d: 0.06, g: 0.16 }); Ev.N({ d: 0.008, g: 0.07, filt: { type: 'bp', f: 2400, q: 1.4 } }); }); cap(bit === '1' ? 'one' : 'zero', 700); }
  function sBox() { sfx.play('tick', { gain: 0.7 }); cap('box', 800); }
  function sFlap() { sfx.play('place', { gain: 0.6 }); if (!fewer()) for (let k = 1; k <= 3; k++) kit.after(k * 55, () => sfx.play('tick', { gain: 0.35 })); cap('flap', 900); }
  function sWipe() { voice('wipe', 0.1, (Ev) => { Ev.N({ color: 'pink', a: 0.01, d: 0.18, g: 0.12, filt: { type: 'bp', f: 3000, f1: 900, ft: 0.18, q: 1.2 } }); }); cap('wipe', 800); }
  function sCoo() { voice('coo', 0.5, (Ev) => { for (const at of [0, 0.22]) Ev.T({ at, type: 'sine', f: 420, f1: 330, pt: 0.18, a: 0.03, d: 0.18, g: 0.08, vib: { rate: 18, cents: 40 } }); }); cap('pigeon', 1000); }
  function sFog() { voice('fog', 1, (Ev) => { Ev.N({ color: 'pink', a: 0.5, h: 0.4, d: 0.5, g: 0.06, filt: { type: 'lp', f: 400, f1: 900, ft: 1.2 } }); }); cap('fog', 1400); }
  function sThud() { voice('thud', 0.2, (Ev) => { Ev.T({ type: 'triangle', f: 110, f1: 70, pt: 0.06, a: 0.002, d: 0.12, g: 0.2 }); Ev.N({ color: 'brown', d: 0.08, g: 0.16, filt: { type: 'lp', f: 300 } }); }); }
  function sCrackle() {   // Static's crackle: short · short · long
    if (fewer()) { sfx.play('staticZap', { gain: 0.4 }); return; }
    voice('crackle', 1, (Ev) => { [[0, 0.09], [0.2, 0.09], [0.4, 0.4]].forEach(([at, d]) => { for (let k = 0; k < Math.round(d / 0.03); k++) Ev.N({ at: at + k * 0.03 + Ev.rand() * 0.01, d: 0.012, g: 0.06, filt: { type: 'bp', f: 3000 + Ev.rand() * 2000, q: 2 } }); }); });
    cap('static', 1300);
  }
  // the word's own rhythm replayed once on glock, twice as fast (then `great`)
  function sWordGlock(pats, code) {
    let at = 0;
    voice('glock', 0.4, (Ev) => {
      pats.forEach((p) => { String(p).split('').forEach((c) => { const f = Ev.hz(midiOf(c === '1' ? 7 : c === '-' ? 4 : 2) + 12); Ev.T({ at, f, a: 0.001, d: 0.25, g: 0.07 }); Ev.T({ at, f: f * 2.76, a: 0.001, d: 0.06, g: 0.015 }); at += (code !== 'count' && c === '-' ? 0.26 : 0.13); }); at += 0.18; });
    });
    kit.after(Math.min(2400, at * 1000 + 120), () => sfx.play('great'));
  }
  function sRake() { voice('rake', 1, (Ev) => { Ev.T({ type: 'triangle', f: 300, f1: 180, pt: 0.05, a: 0.001, d: 0.08, g: 0.12 }); Ev.N({ at: 0.06, d: 0.2, g: 0.07, filt: { type: 'bp', f: 900, q: 2 } }); Ev.T({ at: 0.1, type: 'triangle', f: 240, f1: 160, pt: 0.04, a: 0.001, d: 0.06, g: 0.08 }); }); hud.caption('clatter: a rake drops in the Greenhouse', 1100); }

  // Reading mode (the bed only, low) while a lamp blinks a message or the crew is sending: no tick can pass for a mark.
  let readHeld = false;
  function readingHold(on) {
    on = !!on && alive;
    if (on === readHeld || !E || !E.music) return;
    readHeld = on; try { E.music.reading(on); } catch (_) { /* no music */ }
  }
  const READ_PHASES = new Set(['watch', 'pick', 'send', 'marks', 'rxPattern', 'rxSend']);

  // ── lamps playing a plan (a station blinking a message) ──
  let player = null;
  function playPlan(plan, o = {}) {
    return new Promise((resolve) => {
      if (player) player.done();
      const pl = { plan: plan.map((f) => ({ ...f })), t: -0.15, i: 0, on: [], done: null, station: o.station, evs: {}, letterEvs: [], o };
      pl.done = () => { for (const f of pl.plan) { if (f.started && !f.ended) endFlash(pl, f); } if (player === pl) player = null; resolve(pl); };
      player = pl;
      if (rm() && o.station) { onPin.retarget(lampPos(stationLamp(o.station, 0)).add(V3(0, 0.9, 0))); onPin.show(true); }
    });
  }
  function startFlash(pl, f) {
    f.started = true;
    const id = stationLamp(pl.o.station, f.lamp === '1' ? 1 : 0);
    const row = pl.o.code === 'twoKey' ? f.lamp : 'key';
    f.ev = addEv(row, { kind: pl.o.code === 'twoKey' ? 'dot' : 'bar', long: f.long, ghost: f.lost, src: pl.o.station });
    pl.letterEvs.push(f.ev);
    if (f.lost) { sThud(); return; }                                       // the fog ate this flash: nothing reaches the tower
    if (!rm()) lampSet(id, true); else lampSet(id, true);
    sLamp(pl.o.code === 'twoKey' ? `workshop${f.lamp}` : pl.o.station === 'workshop' ? 'workshop0' : pl.o.station, f.off - f.on);
  }
  function endFlash(pl, f) {
    f.ended = true; endEv(f.ev);
    const id = stationLamp(pl.o.station, f.lamp === '1' ? 1 : 0);
    if (!rm()) lampSet(id, false);
    const next = pl.plan[pl.plan.indexOf(f) + 1];
    if ((!next || next.letter !== f.letter) && pl.o.onLetter) { const evs = pl.letterEvs; pl.letterEvs = []; pl.o.onLetter(f.letter, evs); }
  }
  function stepPlayer(dt) {
    const pl = player; if (!pl) return;
    pl.t += dt;
    for (const f of pl.plan) {
      if (!f.started && pl.t >= f.on) startFlash(pl, f);
      if (f.started && !f.ended && pl.t >= f.off) endFlash(pl, f);
    }
    const last = pl.plan[pl.plan.length - 1];
    if (!last || (last.ended && pl.t >= last.off + 0.35)) {
      if (rm()) { for (const id of Object.keys(lamps)) if (id !== 'tower' && id !== 'pad0' && id !== 'pad1') lampSet(id, false); onPin.show(false); }
      pl.done();
    }
  }
  /** A station blinks letters of a word (one letter for a read) with boxes closing round each on the tape. */
  async function blink(my, station, code, word, o = {}) {
    sightTo(station);
    const s = (o.scale || 1) * sc();
    let plan = flashPlan(word, code, { timing: TM, chart: CHART }, s);
    if (o.lost) plan = drop(plan, o.lost);
    G.phase = o.phase || 'watch'; setRail();
    await playPlan(plan, { station, code, onLetter: (li, evs) => { boxAround(evs, 'ok'); sBox(); if (o.onLetter) o.onLetter(li, evs); } });
    return ok(my);
  }

  // ── the sight line ──
  const _a = new T.Vector3(), _b = new T.Vector3();
  function sightTo(station) { G.sight = station || null; signTalk(station); }
  function stepSight() {
    if (!G.sight) { if (dots.mesh.count) { dots.count(0); dots.commit(); } return; }
    _a.copy(lampPos('tower')); _b.copy(lampPos(stationLamp(G.sight, 0)));
    if (G.sight === 'workshop') _b.x = ST.workshop.x;
    const lit = Object.values(lamps).some((l) => l.on && l.id !== 'tower' && l.id !== 'pad0' && l.id !== 'pad1') || lamps.tower.on || lamps.pad0.on || lamps.pad1.on;
    for (let i = 0; i < DOTS; i++) {
      const k = (i + 1) / (DOTS + 1);
      dots.set(i, _a.x + (_b.x - _a.x) * k, _a.y + (_b.y - _a.y) * k, _a.z + (_b.z - _a.z) * k, 1, 1, 1, 0, lit ? K.banana : '#ffffff');
    }
    dots.count(DOTS); dots.commit();
  }
  function stepFog(dt) {
    G.fogK += ((G.fogOn ? 1 : 0) - G.fogK) * Math.min(1, dt * 1.4);
    if (G.fogK < 0.02) { if (fogIns.mesh.count) { fogIns.count(0); fogIns.commit(); } return; }
    const t = S.time;
    for (let i = 0; i < FOGN; i++) {
      const k = i / (FOGN - 1), drift = rm() ? 0 : Math.sin(t * 0.25 + i) * 0.8;
      const x = -2.2 + k * 5.6 + drift, z = -3.2 + Math.sin(i * 1.7) * 0.8, s = (1.0 + (i % 3) * 0.35) * G.fogK;
      fogIns.set(i, x, 2.4 + (i % 2) * 0.7, z, s * 1.7, s * 0.8, s);
    }
    fogIns.count(FOGN); fogIns.commit();
  }

  // ── the keyer: the KEY and the pads turned into marks, taps and letters ──
  // tx = { kind: 'key' | 'bits' | 'toy', code, bitsPer, endOnClick, maxMarks, onMark(kind, dur), onLetter(pattern, evs),
  //        onWipe(), want() → '.' | '-' | null, marks: [], bits: '', cur, upAt, lastUp, evs: [], first: t | null, events: [] }
  function keyerStart(o) {
    keyerStop();
    G.tx = Object.assign({ marks: [], bits: '', cur: null, curEv: null, upAt: null, lastUp: -1, evs: [], first: null, lastMarkT: null, events: [], block: keys.isDown('space') }, o);
  }
  function keyerStop() {
    const tx = G.tx;
    if (tx && tx.cur) { endEv(tx.curEv); lampSet('tower', false); humStop(); }
    G.tx = null;
  }
  const keyerKey = () => G.tx && (G.tx.kind === 'key' || G.tx.kind === 'toy');
  function keyDown() {
    const tx = G.tx; if (!tx || tx.block) return;
    const now = kit.time;
    if (tx.cur && tx.upAt != null && now - tx.upAt < (TM.bounce || 0.06)) {   // a wobble: the same mark goes on
      tx.upAt = null; tx.curEv.t1 = null; lampSet('tower', true); humStart(); return;
    }
    if (tx.maxMarks && tx.marks.length >= tx.maxMarks) { staticSay(L('remixLong'), 2200); sfx.play('notYet', { gain: 0.5 }); tx.block = true; return; }
    tx.cur = { t0: now }; tx.upAt = null;
    if (tx.first == null) tx.first = now;
    tx.events.push({ down: true, t: now });
    tx.curEv = addEv('key'); tx.evs.push(tx.curEv);
    lampSet('tower', true); humStart(); cap('on', 900);
    G.idle = 0;
  }
  function keyUp() {
    const tx = G.tx;
    if (tx && tx.block) { tx.block = false; return; }
    if (!tx || !tx.cur || tx.upAt != null) return;
    tx.upAt = kit.time; tx.events.push({ down: false, t: tx.upAt });
    endEv(tx.curEv); lampSet('tower', false); humStop(); sfx.play('release');
  }
  function heldNow() { const tx = G.tx; return tx && tx.cur && tx.upAt == null ? kit.time - tx.cur.t0 : 0; }
  function markKind(dur, want) {
    const la = longAt(), gr = GRACE * sc();
    if (want === '-' && dur >= la - gr) return 'long';
    if (want === '.' && dur < la + gr) return 'short';
    return dur >= la ? 'long' : 'short';
  }
  function finishMark() {
    const tx = G.tx, dur = tx.upAt - tx.cur.t0;
    const kind = markKind(dur, tx.want ? tx.want() : null);
    tx.marks.push(kind); tx.lastUp = tx.upAt; tx.lastMarkT = tx.upAt; tx.cur = null; tx.upAt = null;
    if (tx.curEv) tx.curEv.long = kind === 'long';
    if (tx.code !== 'count') cap(kind, 900);
    if (tx.onMark) tx.onMark(kind, dur);
  }
  function endLetter() {
    const tx = G.tx; if (!tx) return;
    const p = tx.kind === 'bits' ? tx.bits : tx.marks.map((k) => (k === 'long' ? '-' : '.')).join('');
    const evs = tx.evs.slice();
    tx.marks = []; tx.bits = ''; tx.evs = [];
    if (!p) return;
    if (tx.kind !== 'toy') sBox();
    if (tx.onLetter) tx.onLetter(p, evs); else boxAround(evs, 'ok');
  }
  function wipeLetter() {
    const tx = G.tx; if (!tx) return;
    for (const e of tx.evs) { const i = tape.ev.indexOf(e); if (i >= 0) tape.ev.splice(i, 1); }
    tx.evs = []; tx.marks = []; tx.bits = '';
    sWipe();
    if (tx.onWipe) tx.onWipe();
  }
  // a mark made without holding (Easier controls: 0 = short, 1 = long): drawn and sounded at its proper length
  function easyMark(kind) {
    const tx = G.tx; if (!tx) return;
    if (tx.maxMarks && tx.marks.length >= tx.maxMarks) { staticSay(L('remixLong'), 2200); sfx.play('notYet', { gain: 0.5 }); return; }
    const dur = (kind === 'long' ? (TM.flash || {}).long || 1.05 : (TM.flash || {}).short || 0.35) * Math.min(1, sc());
    if (tx.first == null) tx.first = kit.time;
    const e = addEv('key', { long: kind === 'long' }); e.t1 = tape.t + dur; tx.evs.push(e);
    tape.pushUntil = kit.time + dur + 0.1;
    lampSet('tower', true); sLamp('tower', dur);
    kit.afterExact(dur * 1000, () => { if (alive && !(G.tx && G.tx.cur)) lampSet('tower', false); });
    tx.events.push({ down: true, t: kit.time }, { down: false, t: kit.time + dur });
    tx.marks.push(kind); tx.lastUp = kit.time + dur; tx.lastMarkT = kit.time + dur;
    if (tx.code !== 'count') cap(kind, 900);
    if (tx.onMark) tx.onMark(kind, dur);
    G.idle = 0;
  }
  function bitTap(bit) {
    const tx = G.tx; if (!tx) return;
    if (tx.maxMarks && tx.bits.length >= tx.maxMarks) { staticSay(L('remixLong'), 2200); sfx.play('notYet', { gain: 0.5 }); return; }
    if (tx.first == null) tx.first = kit.time;
    const id = bit === '1' ? 'pad1' : 'pad0';
    const row = tape.rows.includes(bit) ? bit : tape.rows.includes('pads') ? 'pads' : bit;
    const e = addEv(row, { kind: 'dot' }); e.bit = bit; e.t1 = tape.t + 0.3; tx.evs.push(e);
    tape.pushUntil = kit.time + 0.4;
    lampSet(id, true); kit.afterExact(300, () => { if (alive) lampSet(id, false); });
    sPad(bit);
    tx.events.push({ bit, t: kit.time }); tx.lastMarkT = kit.time;
    if (tx.kind === 'toy') { tx.evs = []; return; }
    tx.bits += bit;
    if (tx.onBit) tx.onBit(bit);
    if (tx.bitsPer && tx.bits.length >= tx.bitsPer) { tx.lock = true; kit.afterExact(260, () => { if (G.tx === tx) { tx.lock = false; endLetter(); } }); }
    G.idle = 0;
  }
  function stepKeyer() {
    const tx = G.tx; if (!tx) return;
    if (tx.cur && tx.upAt != null && kit.time - tx.upAt >= (TM.bounce || 0.06)) finishMark();
    const held = heldNow();
    if (held >= longAt() && tx.code !== 'count') humLong();
    if (tx.kind !== 'bits' && !tx.cur && tx.marks.length && !easy() && kit.time - tx.lastUp >= restT()) { if (tx.kind === 'toy') { boxAround(tx.evs, 'ok'); tx.evs = []; tx.marks = []; sfx.play('tick', { gain: 0.35 }); cap('rest', 700); } else endLetter(); }
  }
  function stepBars() {
    const tx = G.tx;
    const live = !!tx && tx.kind !== 'bits' && !easy();
    barsEl.classList.toggle('is-off', !live);
    if (!live) { holdFill.style.width = '0%'; restFill.style.width = '0%'; holdBarEl.classList.remove('is-long'); return; }
    const held = heldNow();
    holdFill.style.width = `${Math.min(100, (held / (longAt() * BAR_FULL)) * 100).toFixed(1)}%`;
    holdBarEl.classList.toggle('is-long', held >= longAt() && tx.code !== 'count');
    const resting = !tx.cur && tx.marks.length;
    restFill.style.width = resting ? `${Math.min(100, ((kit.time - tx.lastUp) / restT()) * 100).toFixed(1)}%` : '0%';
  }

  // ── the rail ──
  function railSet(key, label, off) {
    const b = railBtn(key); if (!b) return;
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    S.rail.off(key, !!off);
  }
  function scanKeys() {
    const ph = G.phase;
    if (ph === 'choice' || ph === 'pick' || ph === 'rxWord') return ['left', 'right', 'click'];
    if (G.tx && G.tx.kind === 'bits') return ['left', 'right', 'click'];
    if (G.tx) return ['left', 'right', 'click', 'space'];
    return ['space', 'click'];
  }
  /** Lean: keycap + small picture + one verb; `hide` takes a key off the bar (it does nothing in this moment). */
  function leanKey(key, label, pic, { off = false, hide = false } = {}) {
    const b = railBtn(key); if (!b) return;
    if (b.hidden !== hide) b.hidden = hide;
    const svg = pic ? KEY_PICS[pic] || '' : '';
    let pe = b.querySelector('.tr-kpic');
    if (!pe && svg) { pe = mk('tr-kpic'); b.insertBefore(pe, b.querySelector('.s25-tool__label')); }
    if (pe && pe.dataset.p !== (pic || '')) { pe.dataset.p = pic || ''; pe.innerHTML = svg; pe.hidden = !svg; }
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    S.rail.off(key, !!off);
  }
  /** Lean: the key bar for this moment. Never the same word twice; keys that do nothing now leave the bar. */
  function leanRail() {
    const ph = G.phase, tx = G.tx;
    const card = S.cardOpen || (kit.cards && kit.cards.open);
    if (railEl) railEl.classList.toggle('tr-wait', !card && (ph === 'watch' || ph === 'busy'));
    const hintable = !!G.item && !isRemix && !G.noHints && ['pick', 'send', 'marks', 'choice'].includes(ph);
    S.hintKey(hintable && !card);
    if (card || ph === 'card' || ph === 'boot' || ph === 'done') {
      // a card has the floor: only its SPACE key stays on the bar, with the card's own word
      for (const k of ['left', 'right', 'click']) leanKey(k, '', null, { hide: true });
      leanKey('space', G.cardWord || 'GO', null, { hide: !card });
      return;
    }
    if (ph === 'choice' || ph === 'rxWord') {
      const many = ph === 'rxWord' || (G.choice && G.choice.list.length > 1);
      leanKey('left', 'BACK', null, { off: !many }); leanKey('right', 'NEXT', null, { off: !many });
      leanKey('space', 'BLINK', 'blink', { hide: true });            // SPACE picks too; the bar shows one PICK
      leanKey('click', 'PICK', 'pick');
      return;
    }
    if (ph === 'pick' || (ph === 'watch' && G.item && !tx && ['read', 'noisy', 'relay'].includes(G.item.type))) {
      // reading: ← → walk the reading light along the chart, SPACE blinks the letter again, CLICK picks the tile
      const live = ph === 'pick';
      leanKey('left', 'BACK', null, { off: !live }); leanKey('right', 'NEXT', null, { off: !live });
      leanKey('space', 'AGAIN', 'again', { off: !live, hide: !G.pickLetter && !live });
      leanKey('click', 'PICK', 'pick', { off: !live });
      return;
    }
    if (tx && tx.kind === 'bits') {
      leanKey('left', '0', 'zero'); leanKey('right', '1', 'one');
      leanKey('space', 'WIPE', 'wipe', { hide: !tx.endOnClick });
      leanKey('click', tx.endOnClick ? 'END LETTER' : 'WIPE', tx.endOnClick ? 'pick' : 'wipe');
      return;
    }
    if (tx && easy() && tx.kind !== 'toy') {
      leanKey('left', 'SHORT', null); leanKey('right', 'LONG', null); leanKey('space', 'WIPE', 'wipe'); leanKey('click', 'END LETTER', 'pick');
      return;
    }
    if (tx && tx.kind === 'toy') { leanKey('left', '0', 'zero'); leanKey('right', '1', 'one'); leanKey('space', 'BLINK', 'blink'); leanKey('click', 'WIPE', 'wipe'); return; }
    if (tx) { leanKey('left', '0', 'zero', { hide: true }); leanKey('right', '1', 'one', { hide: true }); leanKey('space', 'BLINK', 'blink'); leanKey('click', 'WIPE', 'wipe'); return; }
    // between moments (a lamp answering, a balloon): the keys stay where they are and only fade
    for (const k of ['left', 'right', 'space', 'click']) S.rail.off(k, true);
  }
  function setRail() {
    if (S.lean) {
      leanRail();
      for (const k of ['space', 'left', 'right', 'click']) S.rail.glow(k, false);
      if (G.phase === 'toy' && G.toyN < 3) S.rail.glow('space', true);
      if (G.phase === 'marks' && G.toyN < 1) S.rail.glow('space', true);
      return;
    }
    const ph = G.phase, tx = G.tx;
    if (ph === 'pick' || ph === 'rxWord') { railSet('space', ph === 'pick' ? 'AGAIN' : 'KEY', ph !== 'pick'); railSet('left', '◀ 0', false); railSet('right', '1 ▶', false); railSet('click', ph === 'pick' ? 'LOCK' : 'PICK', false); }
    else if (ph === 'choice') { railSet('space', 'CHOOSE', false); railSet('left', '◀ 0', false); railSet('right', '1 ▶', false); railSet('click', 'OK', false); }
    else if (tx && tx.kind === 'bits') { railSet('space', tx.endOnClick ? 'WIPE' : 'KEY', !tx.endOnClick); railSet('left', '0', false); railSet('right', '1', false); railSet('click', tx.endOnClick ? 'END LETTER' : 'WIPE', false); }
    else if (tx && easy() && tx.kind !== 'toy') { railSet('space', 'WIPE', false); railSet('left', 'SHORT', false); railSet('right', 'LONG', false); railSet('click', 'END LETTER', false); }
    else if (tx && tx.kind === 'toy') { railSet('space', 'KEY', false); railSet('left', '0', false); railSet('right', '1', false); railSet('click', 'WIPE TAPE', false); }
    else if (tx) { railSet('space', 'KEY', false); railSet('left', '0', true); railSet('right', '1', true); railSet('click', 'WIPE', false); }
    else { railSet('space', 'KEY', true); railSet('left', '0', true); railSet('right', '1', true); railSet('click', 'OK', true); }
    for (const k of ['space', 'left', 'right', 'click']) S.rail.glow(k, false);
    if (ph === 'toy' && G.toyN < 3) S.rail.glow('space', true);
    if (ph === 'marks' && G.toyN < 1) S.rail.glow('space', true);
  }

  /** Lean: the one instruction line = the goal right now (never the keys: the key bar shows them). */
  function goal(t, keys) { if (!S.lean || t == null) return; G.goal = t; S.instruct(t, { read: () => sfx.say(t), keys: keys || [] }); }
  const prog = (t) => { if (S.lean) { S.progress(t); if (kit.el) kit.el.classList.toggle('tr-prog', !!t); } };
  const towardName = (id) => ({ power: 'Ms. Watt', greenhouse: 'the Greenhouse', workshop: 'the Workshop' })[id] || 'the tower';
  const watchName = (id) => ({ power: 'Watch Ms. Watt\'s lamp.', greenhouse: 'Watch the Greenhouse lamp.', workshop: 'Watch the Workshop\'s two lamps.' })[id] || 'Watch the lamp.';
  /** "Count the marks. Which code …?" → the question (for the line) and the rest (for Ohm's balloon). */
  const sentences = (x) => String(x || '').match(/[^.!?]+[.!?]+/g) || (x ? [String(x)] : []);
  const storyOf = (ask) => sentences(ask).map((x) => x.trim()).filter((x) => !x.endsWith('?')).join(' ');
  const questionOf = (ask) => { const q = sentences(ask).map((x) => x.trim()).filter((x) => x.endsWith('?')); return q.length ? q[q.length - 1] : String(ask || ''); };
  /** A stage card. Lean: the card has the floor: no stale goal or balloon behind it; the key bar shows its SPACE word. */
  function card(o) {
    if (S.lean) { S.instruct(''); prog(null); S.voice.clear(); chainN++; G.cardWord = ((o.keys || []).find((k) => k.key === 'space') || {}).label || 'GO'; }
    const p = S.card(o);
    if (S.lean) leanRail();
    return p.then((k) => { if (S.lean && alive) leanRail(); return k; });
  }
  // ── stars, log ──
  function counters() {
    const msgs = G.log.filter((r) => r.kind === 'message');
    S.hud.set('first', msgs.filter((r) => r.first).length);
    S.hud.set('arrived', isRemix ? '—' : `${msgs.length}/${slots().messages}`);
  }
  function record(first, o = {}) {
    if (isRemix) return;
    G.log.push({ li: G.li, id: o.id || it0().id, first: !!first, kind: o.kind || it0().type });
    counters();
  }
  function playList(lv) { return (lv.items || []).filter((d) => !d.spicy && (playAll || !d.extra)); }
  function slots() {
    let messages = 0, ideas = 0;
    levels.forEach((lv, i) => {
      if (i < G.startLi) return;
      for (const d of playList(lv)) {
        if (['read', 'send', 'noisy'].includes(d.type) && d.scored) messages++;
        if (d.type === 'relay') messages += (d.legs || []).length;
        if (d.type === 'idea' && d.starThree) ideas++;
      }
    });
    return { messages: Math.max(1, messages), ideas };
  }

  // ── level flow ──
  function start() {
    const my = ++run;
    hud.level(0, 0);
    counters();
    if (isRemix) return remixStart(my);
    if (ctx.level > 1) { G.li = Math.min(levels.length - 1, Math.max(0, (ctx.level || 1) - 1)); G.toyDone = true; G.startLi = G.li; }
    counters();
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.li];
    G.list = playList(lv); G.ii = 0;
    resetItemUI();
    const first = G.list[0];
    if (first && first.type === 'toy' && !G.toyDone) {
      hud.level(0, 0); hud.title(`${qTitle} · free play`);
      G.item = { ...first, id: `${G.li + 1}.1` };
      await doToy(my, G.item);
      if (!ok(my)) return;
      G.toyDone = true; G.ii = 1;
    } else {
      hud.level(G.li + 1, levels.length); hud.title(`${qTitle} · ${lv.name}`);
      G.phase = 'card'; setRail();
      await card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || '', lv.goal ? { text: lv.goal, small: true } : null], keys: [{ key: 'space', label: 'GO', primary: true }] });
      if (!ok(my)) return;
      if (first && first.type === 'toy') G.ii = 1;
      if (G.li > 0 && G.li === G.startLi && !G.recapped) { G.recapped = true; await recap(my); if (!ok(my)) return; }
    }
    hud.level(G.li + 1, levels.length); hud.title(`${qTitle} · ${lv.name}`);
    for (; G.ii < G.list.length; G.ii++) {
      await runItem(my, G.list[G.ii]);
      if (!ok(my)) return;
    }
    levelDone(my);
  }
  /** Coming back to a later level (DR-26): the words sent so far replay on the tower lamp, with their beeps, no text. */
  async function recap(my) {
    const sends = levels.slice(0, G.li).flatMap((lv) => playList(lv).filter((d) => d.type === 'send' && d.code !== 'twoKey').map((d) => ({ word: d.word, code: d.code })));
    if (!sends.length) return;
    tapeRows(['key']); G.chartCode = null; renderChart();
    let total = 0;
    for (const s of sends.slice(-3)) {
      const plan = flashPlan(s.word, s.code, { timing: TM, chart: CHART }, 0.55);
      const len = plan.length ? plan[plan.length - 1].off : 0;
      if (total + len > 14) break;
      total += len + 0.4;
      await playPlan(plan, { station: 'tower', code: s.code, onLetter: (li, evs) => boxAround(evs, 'ok') });
      if (!ok(my)) return;
    }
  }
  function resetItemUI() {
    keyerStop();
    clearTask(); say(''); sSayN++; sWrap.style.display = 'none'; if (S.lean) { S.voice.hide('static'); prog(null); }
    G.pickLetter = null; G.cover = null; G.chartMix = null; G.want = null; G.guide = false; tape.guide = null; G.wordSt = null; G.choice = null;
    sightTo(null); G.fogOn = false;
    net.obj.visible = false; envelope.obj.visible = false; pigeon.setMood('happy');
    renderChart(true);
  }
  async function runItem(my, def) {
    const it = Object.assign({}, def, { li: G.li, ii: G.ii, id: def.id || `${G.li + 1}.${G.ii + 1}` });
    G.item = it;
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.misses = 0; G.firstWrong = false; G.usedHint = false;
    G.noHints = !!G.noHintsNext; G.noHintsNext = false;
    resetItemUI();
    let line = it.after;
    const t = it.type;
    if (t === 'toy') { await doToy(my, it); return; }
    if (t === 'marks') await doMarks(my, it);
    else if (t === 'read') { const first = await doRead(my, it, { from: it.from, code: it.code, word: it.word }); if (!ok(my)) return; record(first, { kind: 'message' }); }
    else if (t === 'send') { const first = await doSend(my, it, { to: it.to, code: it.code, word: it.word, show: it.show }); if (!ok(my)) return; record(first, { kind: 'message' }); }
    else if (t === 'idea') await doIdea(my, it);
    else if (t === 'card') await doCard(my, it);
    else if (t === 'compare') await doCompare(my, it);
    else if (t === 'trial') await doTrial(my, it);
    else if (t === 'noisy') await doNoisy(my, it);
    else if (t === 'relay') { await doRelay(my, it); line = null; }
    else if (t === 'picture') await doPicture(my, it);
    if (!ok(my)) return;
    await finishLine(my, line);
  }
  async function finishLine(my, text) {
    keyerStop(); G.phase = 'busy'; setRail();
    if (text) sayChain(text, 'proud');
    await kit.after(rm() || quick ? 900 : Math.min(3600, 1400 + String(text || '').length * 24));
    return ok(my);
  }
  async function levelDone(my) {
    ctx.progress((G.li + 1) / levels.length, `level ${G.li + 1} done`);
    const lv = levels[G.li];
    const rs = G.log.filter((r) => r.li === G.li && r.kind === 'message');
    const firsts = rs.filter((r) => r.first).length;
    const stars = !rs.length ? 3 : firsts === rs.length ? 3 : firsts * 2 >= rs.length ? 2 : 1;
    G.phase = 'card'; resetItemUI(); setRail();
    // the tower lamp blinks one happy flash; confetti in lime and banana (the kit plays the levelClear stinger with the card)
    lampSet('tower', true); kit.afterExact(500, () => lampSet('tower', false));
    ohm.hop(0.5, 320);
    S.burst(lampPos('tower').add(V3(0, 0.8, 0)), { count: 24, up: 7, speed: 6, colors: [K.limeHi, K.banana, K.white, K.bananaHi] });
    await kit.after(rm() ? 200 : 700);
    if (!ok(my)) return;
    if (G.li + 1 < levels.length) {
      await card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: lv.name, stars: [stars, 3],
        // (lean: the counts are on the card's chips; one sentence is enough)
        lines: [lv.newIdea || '', rs.length && !S.lean ? { text: `Messages right on the first try: ${firsts} of ${rs.length}.`, small: true } : null],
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
    const first = G.log.filter((r) => r.kind === 'message' && r.first).length;
    const ideas = Object.values(G.ideas).filter(Boolean).length;
    const stars = starsFor({ relay: true, first, messages: sl.messages, ideas, ideaSlots: sl.ideas }, C.stars || {});
    G.phase = 'done'; resetItemUI(); setRail();
    setMood('proud', 10);
    await kit.after(rm() ? 300 : 600);
    if (!ok(my)) return;
    if (!G.completed) {
      G.completed = true;
      ctx.complete({ stars, score: first, data: { firstTry: first, messages: sl.messages, ideas: Object.assign({}, G.ideas), trials: G.trials.slice(), pick: G.pick, log: G.log.map((r) => ({ id: r.id, first: r.first, kind: r.kind })) } });
    }
    const need = Math.max(1, Math.ceil(((nums((C.stars || {}).two)[0] || 8) / (nums((C.stars || {}).two)[1] || 10)) * sl.messages));
    const next = stars < 2 ? `For more stars: messages that arrive right the first time (${first} of ${sl.messages} today; ${need} for two stars).`
      : stars < 3 ? 'For three stars: both big-idea cards with no hint.' : 'A pattern crossed the yard. One chart at both ends. Tested twice.';
    if (S.lean) { S.instruct(''); prog(null); S.voice.clear(); G.cardWord = 'PLAY AGAIN'; kit.after(60, () => { if (alive) leanRail(); }); }
    await kit.cards.finish({ stars, score: first, title: 'The relay is complete!',
      // (lean: a card says two short things; the long ending stays on the default screen)
      lines: S.lean ? ['Three lamps answer the tower!', stars < 2 ? `Next star: more messages right the first time (${first} today).` : stars < 3 ? 'Next star: both big-idea cards, no hint.' : null].filter(Boolean) : [C.done || FALLBACK.done, next] });
    if (!ok(my)) return;
    const spicy = levels.flatMap((lv, li) => (lv.items || []).map((d) => ({ d, li }))).find((x) => x.d.spicy);
    if (spicy && !G.spicyDone) {
      G.phase = 'card';
      const k = await card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY!', title: 'A picture in 1s and 0s', lines: [spicy.d.story || '', S.lean ? null : { text: '1s and 0s can carry more than words.', small: true }],   // lean: the title says it
        keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'right', label: 'PLAY AGAIN' }] });
      if (!ok(my)) return;
      if (k === 'space') {
        G.spicyDone = true; G.li = spicy.li;
        await runItem(my, spicy.d);
        if (!ok(my)) return;
      }
    }
    restart(my);
  }
  function restart(my) {
    G.li = 0; G.toyDone = true; G.log = []; G.ideas = {}; G.startLi = 0; G.recapped = true;
    signsClear(); counters(); levelStart(my);
  }

  // ── toy: free play, nothing judged ──
  async function doToy(my, it) {
    G.phase = 'toy'; G.toyT = 0; G.toyN = 0;
    tapeRows(['key', 'pads'], ['KEY', '0 · 1']);
    G.chartCode = null; renderChart();
    keyerStart({ kind: 'toy', code: 'free', onMark: () => { G.toyN++; setRail(); } });
    setTask({ kicker: 'FREE PLAY', ask: it.prompt || LINES.toySay });
    say(LINES.toySay, 'happy'); goal('Blink your tower lamp!', ['space']);
    setRail();
    kit.after(6000, () => { if (ok(my) && G.phase === 'toy') say(LINES.toyPads, 'happy'); });
    await waitFor('toyEnd');
    if (!ok(my)) return;
    keyerStop(); G.phase = 'card'; setRail(); say('');
    await card({ kind: 'toyEnd', kicker: S.lean ? null : 'FREE PLAY', title: 'On and off', lines: [it.after || 'The tower lamp is on for as long as you hold.', 'Now read Ms. Watt\'s blinking lamp!'],
      keys: [{ key: 'space', label: 'READ THE LAMPS', primary: true }] });
  }

  // ── marks: guided short and long (unscored) ──
  async function doMarks(my, it) {
    const want = (it.want || ['short', 'long', 'short', 'long']).slice();
    let i = 0;
    G.phase = 'marks'; tapeRows(['key']); G.chartCode = null; renderChart();
    const word = () => ({ code: 'shortLong', now: i, showPat: true, letters: want.map((w, k) => ({ letter: w === 'long' ? 'LONG' : 'SHORT', pat: w === 'long' ? '-' : '.', state: k < i ? 'done' : '' })) });
    setTask({ kicker: 'SHORT AND LONG', ask: it.prompt || '', word: word() });
    say(easy() && !S.lean ? LINES.sendEasy : it.prompt, 'happy');
    goal('Squeeze short, long, short, long.', ['space']); prog(`0 of ${want.length}`); G.marksI = 0;
    keyerStart({ kind: 'key', code: 'shortLong', want: () => (want[i] === 'long' ? '-' : '.'),
      onMark: (kind) => {
        G.toyN++;
        if (kind === want[i]) { i++; G.marksI = i; sfx.play('good', { streak: i }); if (!S.lean) say(L(kind), 'happy'); prog(`${i} of ${want.length}`); setTask({ word: word() }); if (i >= want.length) resolveWait('marks'); }
        else { G.misses++; sfx.play('notYet', { gain: 0.6 }); say(L(want[i] === 'long' ? 'shortForLong' : 'longForShort'), 'puzzled'); }
      },
      onLetter: (p, evs) => boxAround(evs, 'ok') });
    setRail();
    await waitFor('marks');
    if (!ok(my)) return;
    keyerStop();
    say(LINES.marksDone, 'proud');
    await kit.after(quick ? 300 : 1100);
  }

  // ── read: a station blinks; the RECEIVER finds each boxed pattern on the chart ──
  async function doRead(my, it, o) {
    const word = clean(o.word), code = o.code;
    tapeRows(code === 'twoKey' ? ['1', '0'] : ['key']);
    G.chartCode = code; G.light = G.light || 0; renderChart(true);
    signSet('tower', '');
    let first = true;
    const read = [];
    for (let li = 0; li < word.length; li++) {
      if (o.auto && o.auto(li)) {                                          // the tower reads this letter by itself
        G.phase = 'watch'; setTask({ kicker: o.kicker || 'READ', code: codeLabel(code), story: o.story || '', ask: LINES.autoRead }); goal(LINES.autoRead);
        await blink(my, o.from, code, word[li], { lost: o.lost && o.lost.letter === li ? { letter: 0, mark: o.lost.mark } : null, scale: o.scale });
        if (!ok(my)) return false;
        const got = o.arrives ? o.arrives[li] : word[li];
        read.push(got); signSet(o.sign || 'tower', read.join('')); sFlap();
        continue;
      }
      setTask({ kicker: o.kicker || `READ · LETTER ${li + 1} OF ${word.length}`, code: codeLabel(code), story: li === 0 ? (o.story || it.story || '') : '', ask: LINES.watch });
      if (!S.lean) say(li === 0 && !o.quiet ? (it.prompt || '') : '', 'happy');
      else if (li === 0 && !o.quiet) say(it.prompt || it.story || '', 'happy');
      goal(o.copy ? `Watch copy ${o.copy}.` : watchName(o.from));
      const lost = o.lost && o.lost.letter === li ? { letter: 0, mark: o.lost.mark } : null;
      await blink(my, o.from, code, word[li], { lost });
      if (!ok(my)) return false;
      if (lost) say(L('fogged'), 'puzzled');
      const target = o.arrives ? o.arrives[li] : word[li];
      G.want = null; G.pickWant = target; G.pickLetter = { li, from: o.from, code, lost, letter: word[li] };
      G.phase = 'pick'; G.cover = null; renderChart(true); setRail();
      setTask({ ask: LINES.pickAsk, story: '' });
      goal(o.copy ? `Read the first letter of copy ${o.copy}.` : 'Find that pattern on the chart.');
      const missed = await waitFor('lock');
      if (!ok(my)) return false;
      if (missed) first = false;
      read.push(target);
      signSet(o.sign || 'tower', read.join('')); sFlap();
      const tileK = CHART.findIndex((r) => r.letter === target); flipTile(tileK);
      say(L('readRight', { letter: target }), 'happy');
      sfx.play('good', { streak: li + 1 });
      if (kit.settings && kit.settings.readAloud) { try { sfx.say(encode(target, code, CHART)[0].split('').map((c) => (c === '-' ? 'long' : c === '.' ? 'short' : c)).join(', ')); } catch (_) { /* no speech */ } }
      G.cover = null; G.phase = 'watch'; setRail();
      await kit.after(quick ? 250 : 700);
      if (!ok(my)) return false;
    }
    G.pickWant = null;
    return first;
  }
  function onLock() {
    const want = G.pickWant; if (!want) return;
    const tile = CHART[G.light].letter;
    if (tile === want) { resolveWait('lock', G.firstWrong); G.firstWrong = false; return; }
    // the funny answer: the tower's sign spells what was picked with a doubtful ?, the pigeon tilts its head
    G.firstWrong = true; G.misses++;
    const so = signs.tower.text;
    signSet('tower', (so + tile).slice(0, 3) + '?', { doubt: true });
    kit.after(1600, () => { if (G.phase === 'pick') signSet('tower', so); });
    pigeon.setMood('puzzled'); sCoo(); kit.after(1800, () => pigeon.setMood('happy'));
    sfx.play('notYet');
    say(L('readOff'), 'puzzled');
    const lb = tape.boxes[tape.boxes.length - 1]; if (lb) { lb.state = 'pulse'; lb.at = kit.time; }
    if (G.misses >= 2) autoHint();
  }
  async function replayLetter() {
    const p = G.pickLetter; if (!p || G.replaying) return;
    const my = run;
    G.replaying = true;
    say(LINES.again, 'happy');
    const want = G.pickWant;
    await blink(my, p.from, p.code, p.letter || want, { lost: p.lost, phase: 'pick' });
    G.replaying = false;
    if (ok(my) && G.pickWant) { G.phase = 'pick'; setRail(); }
  }

  // ── send: the crew squeezes a word; the far station reads it back with the same chart ──
  async function doSend(my, it, o) {
    const word = clean(o.word), code = o.code, to = o.to;
    G.sentOnce = false;
    const want = encode(word, code, CHART);
    const shown = String(o.show || o.word);
    let first = true;
    G.chartCode = code; renderChart(true);
    for (;;) {
      tapeRows(code === 'twoKey' ? ['1', '0'] : ['key']);
      const sent = [], got = [];
      signSet(to, '');
      sightTo(to);
      const letters = () => { let k = 0; return shown.split('').map((ch) => (ch === ' ' ? { gap: true } : { letter: ch, pat: want[k], state: k < got.length ? (got[k] === word[k] ? 'done' : 'miss') : '', k: k++ })); };
      const wordSt = () => { const ls = letters(); const nowK = ls.findIndex((x) => !x.gap && x.k === got.length); return { code, now: nowK, showPat: true, letters: ls }; };
      G.phase = o.trial ? 'trial' : 'send';
      setTask({ kicker: o.kicker || `SEND TO THE ${stLabel(to)}`, code: codeLabel(code), story: '', ask: o.ask || (code === 'twoKey' ? (it.prompt || LINES.send2) : easy() ? LINES.sendEasy : (it.prompt || LINES.sendAsk)), word: wordSt(), clock: o.trial ? '0.0' : null });
      if (!S.lean) { if (!o.trial) say(o.say || o.story || it.story || '', 'happy'); }
      else if (!o.trial && !G.sentOnce) say(o.say || it.prompt || o.story || it.story || '', 'happy');   // (lean: once, not on every resend)
      G.sentOnce = true; G.sendDone = 0;
      goal(o.trial ? `Send ${shown} in ${codeWord(code)}.` : o.goal || `Send ${shown} to ${towardName(to)}.`, code === 'twoKey' ? ['left', 'right'] : ['space']);
      if (o.trial) prog('CLOCK 0.0');
      G.want = word[0];
      const onLetter = (p, evs) => {
        const L1 = decodeOne(p, code, CHART);
        if (L1 === '?') {
          boxAround(evs, 'off');
          const wp = want[got.length] || '';
          const ranOn = code === 'shortLong' && wp && p.startsWith(wp) && p.length > wp.length;
          say(L(ranOn ? 'restMissed' : 'noLetter'), 'puzzled'); sfx.play('notYet', { gain: 0.6 });
          if (!o.trial) { G.misses++; G.firstWrong = true; if (G.misses >= 2) autoHint(); }
          return;
        }
        boxAround(evs, L1 === word[got.length] ? 'ok' : 'off');
        sent.push(p); got.push(L1);
        if (G.tx) G.tx.lastLetterT = G.tx.lastMarkT;
        signSet(to, got.join(''), { ok: false }); sFlap(); G.sendDone = got.length;
        if (kit.settings && kit.settings.readAloud) { try { sfx.say(L1); } catch (_) { /* no speech */ } }
        G.want = word[got.length] || null; renderChart();
        if (tape.guide) tape.guide = code === 'shortLong' && want[got.length] ? want[got.length].split('') : null;
        setTask({ word: wordSt() });
        if (got.length >= word.length) resolveWait('word');
      };
      keyerStart({ kind: code === 'twoKey' ? 'bits' : 'key', code, bitsPer: code === 'twoKey' ? 3 : 0, want: () => (code === 'shortLong' ? (want[got.length] || '')[G.tx ? G.tx.marks.length : 0] || null : null),
        onLetter, onWipe: () => say(L('wiped'), 'happy') });
      setRail(); renderChart();
      await waitFor('word');
      if (!ok(my)) return false;
      const tx = G.tx;
      const t0 = tx ? tx.first : null, t1 = tx ? (tx.lastLetterT || tx.lastMarkT) : null;
      keyerStop(); G.want = null; renderChart();
      if (o.trial) {
        const secs = t0 != null && t1 != null ? Math.max(0, Math.round((t1 - t0) * 10) / 10) : 0;
        return { seconds: secs, right: got.filter((x, k) => x === word[k]).length, n: word.length, sent: sent.slice() };
      }
      G.phase = 'busy'; setRail();
      const res = judgeSend({ word, code }, sent, code, CHART);
      if (res === 'arrived') {
        signSet(to, word, { ok: true });
        if (!S.lean) say(L('arrived', { station: stName(to), word: shown }), 'proud');
        goal(`${shown} arrived!`);
        const fl = stationLamp(to, 1);
        lampSet(fl, true); kit.afterExact(1300 * sc(), () => lampSet(fl, false));
        sWordGlock(sent, code); cap('arrived', 1300);
        S.burst(lampPos(stationLamp(to, 0)).add(V3(0, 0.6, 0)), { count: 14, up: 6, speed: 5, colors: [K.limeHi, K.banana, K.lime, K.bananaHi] });
        S.hud.flash('arrived');
        await kit.after(quick ? 500 : 1500);
        return ok(my) ? first : false;
      }
      first = false; G.firstWrong = true;
      // the funny answer, then the model: the two tapes laid together, the first mark that differs blinks
      sfx.play('notYet');
      signSet(to, res.got, { diff: word });
      await envelopeGag(my, to);
      if (!ok(my)) return false;
      await layTogether(my, sent, want, code, res, to);
      if (!ok(my)) return false;
      say(LINES.readyAgain, 'happy');
    }
  }
  async function envelopeGag(my, to) {
    // Static stuffs the real word in an envelope and runs to deliver it by paw; the wind blows it straight back (≤ 2.5 s).
    const home = { x: STAT_HERE[0], z: STAT_HERE[2] };
    stat.setMood('happy');
    envelope.obj.visible = true; envelope.obj.position.set(home.x - 0.4, 1.5, home.z + 0.3);
    voice('fwip', 0.2, (Ev) => Ev.N({ color: 'pink', a: 0.01, d: 0.12, g: 0.12, filt: { type: 'bp', f: 1400, f1: 3400, ft: 0.12, q: 1.4 } }));
    if (rm() || quick) {
      await kit.after(quick ? 250 : 700);
      envelope.obj.position.set(home.x - 0.1, 2.0, home.z + 0.4); stat.setMood('surprised'); cap('envelope', 1200);
      await kit.after(quick ? 250 : 900);
    } else {
      const tgt = lampPos(stationLamp(to, 0));
      const st = { k: 0 };
      const go = kit.tween(st, { k: 1 }, 900, 'inOut');
      const tick = S.onFrame(() => {
        const k = st.k * 0.32;
        stat.obj.position.x = home.x + (tgt.x - home.x) * k; stat.obj.position.z = home.z + (tgt.z - home.z) * k;
        envelope.obj.position.set(stat.obj.position.x - 0.4, 1.5 + Math.sin(st.k * 12) * 0.08, stat.obj.position.z + 0.3);
      });
      for (let k = 0; k < 4; k++) kit.after(k * 200, () => sfx.play('step', { surface: 'grass', gain: 0.5 }));
      await go; tick();
      if (!ok(my)) return;
      sfx.play('whooshDown', { dur: 0.3 });
      const e0 = envelope.obj.position.clone(), st2 = { k: 0 };
      const back = kit.tween(st2, { k: 1 }, 500, 'in');
      const tick2 = S.onFrame(() => { envelope.obj.position.set(e0.x + 3 * st2.k, e0.y + 1.6 * Math.sin(st2.k * 3), e0.z + 0.2); envelope.obj.material.rotation = st2.k * 6; });
      await back; tick2();
      envelope.obj.material.rotation = 0; envelope.obj.position.set(stat.obj.position.x - 0.05, 2.0, stat.obj.position.z + 0.4);
      voice('fwap', 0.3, (Ev) => { Ev.N({ color: 'pink', d: 0.06, g: 0.16, filt: { type: 'bp', f: 900, q: 1 } }); Ev.T({ type: 'triangle', f: 160, f1: 110, pt: 0.05, a: 0.001, d: 0.07, g: 0.1 }); });
      stat.setMood('surprised'); stat.squash(0.35); cap('envelope', 1200);
      await kit.after(700);
      const st3 = { k: 0 }, sx = stat.obj.position.x, sz = stat.obj.position.z;
      const ret = kit.tween(st3, { k: 1 }, 400, 'out');
      const tick3 = S.onFrame(() => { stat.obj.position.x = sx + (home.x - sx) * st3.k; stat.obj.position.z = sz + (home.z - sz) * st3.k; });
      await ret; tick3();
    }
    envelope.obj.visible = false; stat.obj.position.x = home.x; stat.obj.position.z = home.z;
    kit.after(1200, () => stat.setMood('happy'));
  }
  async function layTogether(my, sent, want, code, res, to) {
    const fd = res.firstDiff;
    sfx.play('cardOpen');
    tapeModel([{ label: 'YOU SENT', pats: sent.length ? sent : [''], code }, { label: 'THE CHART', pats: want, code }], { hi: { row: 0, letter: fd.letter, mark: fd.mark } });
    for (let k = 0; k < Math.min(8, fd.mark + 1); k++) kit.after(120 + k * 110, () => sfx.play('tick', { gain: 0.4 }));
    kit.after(200 + fd.mark * 110, () => sfx.play('hint', { gain: 0.6 }));
    const nth = ORD[fd.mark] || `${fd.mark + 1}th`;
    const specific = code === 'shortLong' && L(fd.kind) ? L(fd.kind) : code === 'count'
      ? `Open circuit! Count the marks in letter ${fd.letter + 1}. ${fd.kind === 'fewer' ? 'One more?' : 'One too many?'}`
      : code === 'twoKey' ? `Open circuit! Tap ${fd.mark + 1} of letter ${fd.letter + 1}: a 0 or a 1?` : '';
    const ask = code === 'shortLong' && (fd.kind === 'shortForLong' || fd.kind === 'longForShort') ? `Look at the ${nth} mark of letter ${fd.letter + 1}. Short, or long?` : '';
    setTask({ kicker: 'LAY THE TAPES TOGETHER', story: L('arrivedOff', { station: stName(to), got: res.got }), ask: ask || specific, word: null });
    goal('Find the first mark that is different.');
    say(specific || L('arrivedOff', { station: stName(to), got: res.got }), 'puzzled');
    setMood('puzzled', 4);
    await kit.after(quick ? 900 : 4200);
    if (!ok(my)) return;
    tape.mode = 'live'; tape.model = null;
  }

  // ── idea and card: choice cards (no right tile shown before a first try) ──
  async function doChoice(my, o) {
    G.phase = 'choice';
    if (!o.keepSay && !S.lean) say('');
    if (S.lean) {
      // the question on the line; the story part (and the ask's own lead-in) in Ohm's balloon, unless Static just said it
      goal(ASK_SHORT[o.ask] || questionOf(o.ask));
      const lead = (o.twistSaid ? '' : o.story || '') || (ASK_SHORT[o.ask] ? storyOf(o.ask) : '');
      if (lead) sayChain(lead, 'happy'); else if (!o.keepSay) say('');
      prog(null);
    }
    G.choice = { list: o.choices.slice(), sel: 0, tried: new Set(), gone: new Set(), right: -1, answer: o.answer, accept: o.accept, observe: !!o.observe, o };
    setTask({ kicker: o.kicker || 'THINK', code: o.code || '', story: o.story || '', ask: o.ask || '', choices: G.choice, word: null, clock: null, table: o.table || task.table, pic: o.pic || null, copies: o.copies || null, wide: !!o.wide });
    setRail();
    if (kit.settings && kit.settings.readAloud) { try { sfx.say(`${o.ask}. ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`); } catch (_) { /* no speech */ } }
    hud.describe(`${o.ask} ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`);
    let first = true;
    for (;;) {
      const k = await waitFor('choose');
      if (!ok(my)) return { first: false, pick: k };
      const c = G.choice;
      const right = c.observe || (Array.isArray(c.accept) ? c.accept.includes(k) : k === c.answer);
      if (right) {
        c.right = k; renderTask();
        sfx.play(c.observe ? 'place' : 'good');
        G.phase = 'busy'; setRail();
        return { first, pick: k };
      }
      first = false; G.firstWrong = true; G.misses++;
      c.tried.add(k); renderTask();
      sfx.play('notYet');
      const ch = taskEl.querySelectorAll('.tr-ch')[k]; if (ch && !rm()) { ch.classList.remove('is-wob'); void ch.offsetWidth; ch.classList.add('is-wob'); }
      say(o.rejectSay || o.offLine || 'Open circuit! Think about it once more. What does the tape show?', 'puzzled');
      if (G.misses >= 2) autoHint();
    }
  }
  function choiceMove(d) {
    const c = G.choice; if (!c) return;
    const n = c.list.length;
    for (let k = 0; k < n; k++) { c.sel = (c.sel + d + n) % n; if (!c.gone.has(c.sel)) break; }
    sfx.play('menuMove', { i: c.sel });
    renderTask();
    if (kit.settings && kit.settings.readAloud) { try { sfx.say(c.list[c.sel]); } catch (_) { /* no speech */ } }
    G.idle = 0;
  }
  async function doIdea(my, it) {
    G.chartCode = it.twist === 'staticChart' ? 'shortLong' : 'count'; renderChart(true);
    if (it.twist === 'staticNet') {
      // Static swings the butterfly net at the air between the stations as the lamp blinks; the net is empty
      tapeRows(['key']);
      setTask({ kicker: 'WHAT CROSSED?', story: it.story || '' }); goal(watchName('power'));
      net.obj.visible = true; stat.setMood('happy');
      let swing = 0;
      const offSw = S.onFrame((dt) => { swing += dt; if (!rm()) net.obj.material.rotation = Math.sin(swing * 5) * 0.6; });
      sCrackle();
      await blink(my, 'power', 'count', 'HI', { scale: 0.7 });
      offSw(); net.obj.material.rotation = Math.PI * 0.9;
      if (!ok(my)) return;
      stat.setMood('puzzled'); staticSay(LINES.netEmpty, 2600); sfx.play('staticGiggle', { gain: 0.45 });
      await kit.after(quick ? 300 : 1400);
      if (!ok(my)) return;
    } else if (it.twist === 'staticChart') {
      // the Greenhouse's chart is swapped for a mixed-up one: the same patterns, other letters; its sign shows nonsense
      const r = kit.rng(`${C.seed || 707}:mix`);
      const mix = CHART.map((x) => x.letter);
      for (let i = mix.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; }
      if (mix.every((m, k) => m === CHART[k].letter)) mix.reverse();
      G.chartMix = mix; renderChart(true);
      sCrackle(); stat.hop(0.6, 300);
      const nonsense = encode('ONIT', 'shortLong', CHART).map((p) => { const k = CHART.findIndex((x) => x.shortLong === p); return k >= 0 ? mix[k] : '?'; }).join('');
      signSet('greenhouse', nonsense, { doubt: true }); sightTo('greenhouse');
      kit.after(500, sRake);
      setTask({ kicker: 'THE GREENHOUSE CHART', story: it.story || LINES.mixed }); goal('Look at the Greenhouse sign.');
      staticSay(LINES.mixed, 2600);
      await kit.after(quick ? 300 : 1600);
      if (!ok(my)) return;
    }
    const res = await doChoice(my, { kicker: 'BIG IDEA', story: it.story || '', ask: it.ask, choices: it.choices, answer: it.answer, twistSaid: !!it.twist });
    if (!ok(my)) return;
    G.ideas[it.starThree || it.id] = res.first && !G.usedHint;
    record(res.first, { kind: 'idea' });
    net.obj.visible = false; net.obj.material.rotation = 0; stat.setMood('happy');
    if (G.chartMix) { G.chartMix = null; renderChart(true); signSet('greenhouse', 'ONIT', { ok: true }); }
  }
  async function doCard(my, it) {
    G.chartCode = G.li >= 2 ? 'twoKey' : 'shortLong'; renderChart(true);
    const res = await doChoice(my, { kicker: it.extra ? 'EXTRA' : 'THINK', story: it.story || '', ask: it.ask, choices: it.choices, answer: it.answer });
    if (!ok(my)) return;
    record(res.first, { kind: 'card' });
  }
  // ── compare: one word, three tapes; count the marks ──
  async function doCompare(my, it) {
    const word = clean(it.word);
    const rows = ['count', 'shortLong', 'twoKey'].map((code) => ({ label: codeLabel(code).replace(/ CODE$/, ''), code, pats: encode(word, code, CHART) }));
    if (!S.lean) chartEl.style.display = 'none';
    tapeModel(rows, { mode: 'compare' });
    const res = await doChoice(my, { kicker: `${word} THREE WAYS`, story: it.story || '', ask: it.ask, choices: it.choices, answer: it.answer, offLine: L('compareOff') });
    if (!ok(my)) return;
    record(res.first, { kind: 'card' });
    // each tape's bars hop once, left to right, with a counter
    for (let r = 0; r < rows.length; r++) {
      const n = rows[r].pats.reduce((a, p) => a + p.length, 0);
      for (let k = 0; k < n; k++) {
        tape.hop = { row: r, k }; rows[r].count = k + 1; tapeLabelsRefresh();
        sfx.play('count', { i: Math.min(8, k + 1), gain: 0.45 });
        await kit.after(rm() ? 30 : quick ? 25 : 110);
        if (!ok(my)) return;
      }
      tape.hop = null;
      await kit.after(quick ? 60 : 250);
    }
    if (!S.lean) chartEl.style.display = '';
  }
  // ── the fair test: TEN in each code, timed; the clock measures codes, never children ──
  async function doTrial(my, it) {
    const word = clean(it.word);
    G.phase = 'card'; setRail();
    await card({ kind: 'trial', kicker: S.lean ? null : LINES.trialHead, title: 'Which code fits the job?', lines: [it.prompt || '', { text: 'The tower times the code, not you, and checks the letters.', small: true }], keys: [{ key: 'space', label: 'READY', primary: true }] });
    if (!ok(my)) return;
    const table = [];
    const again = {};
    for (let ci = 0; ci < (it.codes || []).length; ci++) {
      const code = it.codes[ci];
      const r = await doSend(my, it, { to: code === 'twoKey' ? 'workshop' : code === 'count' ? 'power' : 'greenhouse', code, word, trial: true, kicker: `${LINES.trialHead} · ${codeLabel(code)}`, ask: fill(LINES.trialGo, { word, code: codeWord(code) }), story: '' });
      if (!ok(my)) return;
      G.trials.push({ code, seconds: r.seconds, right: r.right, n: r.n });
      for (const row of table) row.fresh = false;
      table.push({ label: codeLabel(code), seconds: r.seconds, right: `${r.right} of ${r.n}`, fresh: true });
      for (let k = 1; k <= Math.min(8, Math.ceil(r.seconds)); k++) kit.after(k * 70, () => sfx.play('count', { i: k, gain: 0.4 }));
      kit.after(650, () => sfx.play('place'));
      if (!S.lean) say(L('trialRow', { code: codeLabel(code), seconds: r.seconds, right: r.right, n: r.n }), 'happy');   // (lean: the table says it)
      setTask({ table, word: null, ask: '', story: '' }); prog(null); goal(`${codeLabel(code).replace(/ CODE$/, '').toLowerCase().replace(/^./, (c) => c.toUpperCase())} code: done!`);
      await kit.after(quick ? 400 : 1600);
      if (!ok(my)) return;
      if (!again[code]) {
        const k = await doChoice(my, { kicker: LINES.trialHead, ask: LINES.trialAgain, choices: ['Next code', 'Try again'], observe: true, table, keepSay: true });
        if (!ok(my)) return;
        if (k.pick === 1) { again[code] = true; ci--; }
      }
    }
    sightTo(null);
    const res = await doChoice(my, { kicker: 'MS. WATT\'S RULES', ask: it.ask, choices: it.choices, observe: true, table, wide: true });
    if (!ok(my)) return;
    G.pick = it.choices[res.pick];
    say(L('observed'), 'proud');
    await kit.after(quick ? 300 : 1200);
  }
  // ── fog: one word sent twice; a lost flash turns H into S ──
  async function doNoisy(my, it) {
    const word = clean(it.word), arrives = clean(it.arrives), code = it.code;
    G.fogOn = true; sFog();
    setTask({ kicker: 'FOG', story: it.story || '' });
    say(it.story || '', 'worried'); goal('Fog! Watch the Greenhouse lamp.');
    await kit.after(quick ? 300 : 1400);
    if (!ok(my)) return;
    let first = true;
    const copies = [];
    for (let c = 0; c < 2; c++) {
      const lost = c === 0 ? it.lost : null;
      const f = await doRead(my, it, { from: it.from, code, word, arrives: c === 0 ? arrives : word, lost, auto: (li) => li > 0, kicker: `COPY ${c + 1}`, story: LINES.copyAsk, quiet: true, scale: 0.8, copy: c + 1 });
      if (!ok(my)) return;
      if (!f) first = false;
      copies.push({ label: `COPY ${c + 1}`, text: c === 0 ? arrives : word });

    }
    G.fogOn = false;
    const res = await doChoice(my, { kicker: 'TWO COPIES', ask: it.ask, choices: it.choices, answer: it.answer, copies });
    if (!ok(my)) return;
    if (!res.first) first = false;
    // a third, clean copy, read by the tower
    setTask({ kicker: 'COPY 3', story: '', ask: LINES.autoRead, choices: null, copies }); goal('The tower reads copy 3.');
    tapeRows(['key']);
    let read = '';
    await blink(my, it.from, code, word, { scale: 0.7, onLetter: (li) => { read += word[li]; signSet('tower', read); sFlap(); } });
    if (!ok(my)) return;
    copies.push({ label: 'COPY 3', text: word }); setTask({ copies });
    record(first, { kind: 'message' });
  }
  // ── the relay (finale): read Ms. Watt, pass it on in each station's own code, choose one code ──
  async function doRelay(my, it) {
    const word = clean(it.word);
    say(LINES.tank, 'happy');
    setTask({ kicker: 'TOWER RELAY', story: it.story || '' }); goal('Pass Ms. Watt\'s word around the yard.');
    await kit.after(quick ? 300 : 2000);
    if (!ok(my)) return;
    for (let k = 0; k < (it.legs || []).length; k++) {
      const leg = it.legs[k];
      G.firstWrong = false; G.misses = 0; G.rung = 0; G.usedHint = false;
      let first;
      if (leg.do === 'read') { first = await doRead(my, it, { from: leg.from, code: leg.code, word, kicker: `LEG ${k + 1} · READ`, story: leg.say, quiet: true }); }
      else first = await doSend(my, it, { to: leg.to, code: leg.code, word, kicker: `LEG ${k + 1} · SEND`, story: leg.say, say: leg.say, goal: `Pass ${word} to ${towardName(leg.to)}.` });
      if (!ok(my)) return;
      record(first, { kind: 'message', id: `${it.id}.leg${k + 1}` });
    }
    sightTo(null);
    const pk = it.pick || {};
    G.chartCode = null; renderChart(true);
    const res = await doChoice(my, { kicker: 'ONE CODE FOR SPARK WORKS', story: pk.story || '', ask: pk.ask, choices: pk.choices || [], accept: pk.accept || [0, 1], rejectSay: pk.rejectSay, wide: true });
    if (!ok(my)) return;
    G.pick = (pk.choices || [])[res.pick];
    say(pk.after || '', 'proud');
    await kit.after(quick ? 400 : 2200);
    if (!ok(my)) return;
    // three station lamps answer the tower, one after another (do · mi · sol), then the tower's la; Ms. Watt's long flash
    cap('relay', 2600); goal('Watch the three lamps answer!');
    const order = [['power', 'power'], ['greenhouse', 'greenhouse'], ['workshop0', 'workshop0'], ['tower', 'tower']];
    for (let i = 0; i < order.length; i++) {
      const [lamp, tone] = order[i];
      if (lamp !== 'tower') sightTo(lamp.replace(/\d$/, '')); else sightTo(null);
      lampSet(lamp, true); if (lamp === 'workshop0') lampSet('workshop1', true);
      sLamp(tone, 0.55);
      S.burst(lampPos(lamp).add(V3(0, 0.5, 0)), { count: 8, up: 5, speed: 4 });
      await gsec(0.7 * sc());
      lampSet(lamp, false); if (lamp === 'workshop0') lampSet('workshop1', false);
      if (!ok(my)) return;
    }
    lampSet('power', true); sLamp('power', 1.6); await gsec(1.7 * sc()); lampSet('power', false);
    if (!ok(my)) return;
    sfx.play('great');
    S.burst(lampPos('tower').add(V3(0, 1, 0)), { count: 30, up: 9, speed: 8, colors: [K.limeHi, K.banana, K.white, K.lime, K.bananaHi] });
    sayChain(it.after || L('relayDone'), 'proud');
    await kit.after(quick ? 500 : 3000);
  }
  // ── the spicy picture: five rows of 1s and 0s light a wall of 25 lamps ──
  async function doPicture(my, it) {
    const rows = (it.rows || []).map(String);
    const grid = picture(rows).flat();
    setTask({ kicker: 'SPICY · A PICTURE', story: it.story || LINES.picAsk, pic: grid.map(() => false) });
    goal('Watch the rows arrive.'); if (S.lean) sayChain(it.story || LINES.picAsk, 'happy');
    G.chartCode = null; renderChart(true);
    const shown = [];
    for (const r of rows) {
      shown.push(r);
      tapeModel([{ label: 'MS. WATT', pats: shown.slice(), code: 'twoKey' }], { mode: 'compare' });
      for (let k = 0; k < r.length; k++) kit.after(k * 70, () => sPad(r[k]));
      await kit.after(quick ? 150 : 700);
      if (!ok(my)) return;
    }
    const res = await doChoice(my, { kicker: 'SPICY · A PICTURE', ask: it.ask, choices: it.choices, answer: it.answer, pic: grid.map(() => false), keepSay: true });
    if (!ok(my)) return;
    void res;
    const lit = grid.map(() => false);
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) lit[y * 5 + x] = grid[y * 5 + x];
      setTask({ pic: lit.slice(), choices: null, ask: it.ask });
      sfx.play('count', { i: y + 2, gain: 0.5 });
      await kit.after(quick ? 100 : 380);
      if (!ok(my)) return;
    }
  }

  // ── input ──
  function canAct() { return !S.cardOpen && !kit.cards.open && alive; }
  const offs = [];
  offs.push(keys.on('space', () => {
    if (!canAct()) { if (G.tx) G.tx.block = true; return; }
    const ph = G.phase, tx = G.tx;
    G.idle = 0;
    if (ph === 'choice') { resolveWait('choose', G.choice.sel); return; }
    if (ph === 'pick') { replayLetter(); return; }
    if (ph === 'rxWord') return;
    if (!tx) return;
    if (tx.kind === 'bits') { if (tx.endOnClick) wipeLetter(); else staticSay(LINES.keyFor2, 1800); return; }
    if (easy() && tx.kind !== 'toy') { wipeLetter(); return; }
    keyDown();
  }));
  offs.push(keys.onUp('space', () => { keyUp(); }));
  for (const k of ['left', 'right']) offs.push(keys.on(k, () => {
    if (!canAct()) return;
    const ph = G.phase, tx = G.tx, d = k === 'right' ? 1 : -1;
    G.idle = 0;
    if (ph === 'choice') return choiceMove(d);
    if (ph === 'pick' || ph === 'rxWord') {
      if (ph === 'rxWord') return rxWordMove(d);
      G.light = (G.light + d + CHART.length) % CHART.length;
      if (G.cover && G.cover.has(G.light)) { for (let n = 0; n < CHART.length && G.cover.has(G.light); n++) G.light = (G.light + d + CHART.length) % CHART.length; }
      sfx.play('menuMove', { i: G.light }); renderChart();
      if (kit.settings && kit.settings.readAloud) { try { sfx.say(CHART[G.light].letter); } catch (_) { /* no speech */ } }
      return;
    }
    if (!tx || tx.lock) return;
    if (tx.kind === 'bits' || tx.kind === 'toy') return bitTap(k === 'right' ? '1' : '0');
    if (easy()) return easyMark(k === 'right' ? 'long' : 'short');
  }));
  offs.push(keys.on('click', () => {
    if (!canAct()) return;
    const ph = G.phase, tx = G.tx;
    G.idle = 0;
    if (ph === 'choice') { resolveWait('choose', G.choice.sel); return; }
    if (ph === 'pick') { onLock(); return; }
    if (ph === 'rxWord') { rxWordPick(); return; }
    if (!tx) return;
    if (tx.kind === 'toy') { tape.ev = []; tape.boxes = []; tx.evs = []; tx.marks = []; sWipe(); return; }
    if (tx.kind === 'bits') { if (tx.endOnClick) { if (tx.bits) endLetter(); } else wipeLetter(); return; }
    if (easy()) { if (tx.marks.length) { endLetter(); } return; }
    wipeLetter();
  }));
  offs.push(keys.on('f', () => onHint()));

  // ── hints (F): Static's four rungs; the ladder follows the item ──
  function ladderKey() {
    const it = it0(), t = it.type, ph = G.phase;
    if (ph === 'pick') return 'read';
    if (t === 'noisy') return ph === 'choice' ? 'noise' : 'read';
    if (G.tx || t === 'send' || t === 'marks' || t === 'trial') return 'send';
    if (t === 'idea') return 'idea';
    if (t === 'compare') return 'compare';
    if (t === 'relay') return ph === 'choice' ? 'compare' : 'send';
    const lvId = (levels[G.li] || {}).id;
    if (t === 'card') return lvId === 4 ? 'compare' : lvId === 5 ? 'noise' : 'idea';
    return 'idea';
  }
  function autoHint() { if (G.rung < 1 && !G.noHints && !isRemix) { G.rung = 1; G.rungAt = kit.time; G.usedHint = true; staticPoint(); } }
  function staticPoint() {
    const lad = hintsCfg[ladderKey()] || [];
    const line = S.lean ? STATIC_POINT[ladderKey()] || 'Psst! Look at the tape.' : lad[0] ? lad[0].replace(/[()]/g, '') : 'Psst! Look at the tape.';
    staticSay(line, 3000); sCrackle(); stat.hop(0.6, 260);
    const lb = tape.boxes[tape.boxes.length - 1]; if (lb && (G.phase === 'pick')) { lb.state = 'pulse'; lb.at = kit.time; }
    if (G.tx && it0().type !== 'trial') { G.guide = true; renderTask(); kit.after(3200, () => { G.guide = false; if (alive) renderTask(); }); }
  }
  function onHint() {
    if (!canAct()) return;
    const ph = G.phase;
    if (ph === 'toy') { say('Squeeze the key short, then long. Tap 0 and 1!', 'happy'); return; }
    if (!G.item || isRemix || !['pick', 'send', 'marks', 'choice'].includes(ph)) return;
    if (G.noHints) { staticSay(LINES.noHints, 2000); return; }
    if (G.rung > 0 && kit.time - G.rungAt < 3) { stat.squash(0.3); staticSay(LINES.waitHint, 1200); return; }
    const lad = hintsCfg[ladderKey()] || [];
    G.usedHint = true;
    sfx.play('hint', { gain: 0.6 });
    if (G.rung >= 4) { staticSay((lad[3] || '').replace(/[()]/g, ''), 3500); return; }
    G.rung++; G.rungAt = kit.time;
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(lad[1] || '', 6000);
    else if (G.rung === 3) say(lad[2] || '', 'happy', 'OHM SHOWS YOU');
    else { staticSay(lad[3] || '', 5000); staticNarrows(); }
  }
  function staticNarrows() {
    // rung 4: Static narrows it; the child finishes, and the next item is done alone
    G.noHintsNext = true; stat.hop(1.0);
    const ph = G.phase;
    if (ph === 'pick' && G.pickWant) {
      const want = CHART.findIndex((r) => r.letter === G.pickWant);
      const others = CHART.map((r, k) => k).filter((k) => k !== want);
      const r = kit.rng(`${it0().id}:cover:${G.pickLetter ? G.pickLetter.li : 0}`);
      for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
      G.cover = new Set(others.slice(0, 4));
      if (G.cover.has(G.light)) G.light = CHART.findIndex((x, k) => !G.cover.has(k));
      renderChart(true); sfx.play('whooshDown', { dur: 0.3 });
      return;
    }
    if (G.tx && G.want) { const p = encode(G.want, G.tx.code === 'twoKey' ? 'twoKey' : G.tx.code, CHART)[0]; if (G.tx.code === 'shortLong') tape.guide = p.split(''); G.guide = true; renderTask(); return; }
    if (ph === 'choice' && G.choice) {
      const c = G.choice; const good = Array.isArray(c.accept) ? c.accept : [c.answer];
      if (c.observe) return;
      const bad = c.list.map((x, k) => k).filter((k) => !good.includes(k) && !c.gone.has(k));
      if (bad.length > 1 || (bad.length && c.list.length > 2)) { c.gone.add(bad[0]); if (c.sel === bad[0]) choiceMove(1); renderTask(); sfx.play('whooshDown', { dur: 0.3 }); }
      if (tape.mode === 'compare' && tape.model) { tape.model.rows[0].count = tape.model.rows[0].pats.reduce((a, p) => a + p.length, 0); tapeLabelsRefresh(); }
    }
  }

  // ── remix: Code lab (spec §8) — the crew's own chart, three words, a table beside the tower codes ──
  async function remixStart(my) {
    hud.title(`${qTitle} · ${LINES.remixTitle}`); G.item = null;
    hud.level(1, 1);
    resetItemUI();
    G.phase = 'card'; setRail();
    const saved = sget(remixCfg.saveKey, []);
    const k = await card({ kind: 'remixIntro', kicker: 'REMIX', title: LINES.remixTitle, lines: [remixCfg.ask || 'Invent your own code for the eight letters.', LINES.remixKind,
      { text: Array.isArray(saved) && saved.length ? `Codes made so far: ${saved.length}.` : 'The game compares codes, never people.', small: true }],
    keys: [{ key: 'space', label: 'MARKS ON THE KEY', primary: true }, { key: 'right', label: 'TAPS ON 0 AND 1' }] });
    if (!ok(my)) return;
    const kind = k === 'right' ? 'pads' : 'key';
    G.mineChart = { __kind: kind };
    G.chartCode = 'mine';
    tapeRows(kind === 'pads' ? ['1', '0'] : ['key']);
    for (let i = 0; i < CHART.length; i++) {
      const letter = CHART[i].letter;
      G.light = i; G.phase = 'rxPattern';
      renderChart(true);
      const ask = fill(kind === 'pads' ? LINES.remixMakePads : LINES.remixMake, { letter });
      setTask({ kicker: `OUR CODE · ${i + 1} OF 8`, ask });
      if (!S.lean) say(ask, 'happy');
      else { goal(`Make a pattern for ${letter}.`); prog(`${i + 1} of 8`); if (!i) say(ask.replace(/^[^:]*:\s*/, '').replace(/^./, (c) => c.toUpperCase()), 'happy'); }
      const p = await new Promise((resolve) => {
        keyerStart({ kind: kind === 'pads' ? 'bits' : 'key', code: kind === 'pads' ? 'pads' : 'shortLong', endOnClick: kind === 'pads', maxMarks: 4,
          onLetter: (pat, evs) => {
            const taken = Object.entries(G.mineChart).find(([L2, q]) => L2 !== '__kind' && q === pat);
            if (taken) { boxAround(evs, 'off'); say(L('remixDup'), 'puzzled'); sfx.play('notYet'); return; }
            boxAround(evs, 'ok'); resolve(pat);
          } });
        setRail();
      });
      if (!ok(my)) return;
      keyerStop();
      G.mineChart[letter] = p; sFlap(); renderChart(true);
      const t = chartEl.querySelector(`[data-k="${i}"]`); if (t && !rm()) t.classList.add('is-new');
      await kit.after(quick ? 120 : 500);
      if (!ok(my)) return;
    }
    G.phase = 'card'; setRail();
    await card({ kind: 'remixWall', kicker: S.lean ? null : 'CODE LAB', title: 'Our chart is ready', lines: [LINES.remixWall, { text: 'Copy the chart onto the code card: OUR CODE.', small: true }], keys: [{ key: 'space', label: 'READY', primary: true }] });
    if (!ok(my)) return;
    const mineChart = CHART.map((r) => ({ letter: r.letter, mine: G.mineChart[r.letter] }));
    const table = [];
    const tower = (sget('towerTrials', []) || []).slice(0, 3);
    for (const tr of tower) table.push({ label: codeLabel(tr.code), seconds: tr.seconds, right: `${tr.right} of ${tr.n}` });
    const tests = [];
    for (let w = 0; w < 3; w++) {
      const word = await rxPickWord(my, w);
      if (!ok(my)) return;
      tapeRows(kind === 'pads' ? ['1', '0'] : ['key']);
      G.phase = 'rxSend'; G.rxWord = word; G.want = word[0];
      goal(`Send ${word} with your own chart.`); prog('CLOCK 0.0');
      say(''); setTask({ kicker: `OUR CODE · WORD ${w + 1} OF 3`, ask: `Send ${word} with your own chart.`, choices: null, table: table.length ? table : null, word: { code: kind === 'pads' ? 'twoKey' : 'shortLong', now: 0, showPat: true, letters: word.split('').map((ch) => ({ letter: ch, pat: G.mineChart[ch] })) }, clock: '0.0' });
      const got = [];
      const r = await new Promise((resolve) => {
        keyerStart({ kind: kind === 'pads' ? 'bits' : 'key', code: kind === 'pads' ? 'pads' : 'shortLong', endOnClick: kind === 'pads', maxMarks: 6,
          onLetter: (pat, evs) => {
            const L1 = decodeOne(pat, 'mine', mineChart);
            boxAround(evs, L1 === word[got.length] ? 'ok' : 'off');
            got.push(L1); sFlap(); signSet('tower', got.join('')); G.want = word[got.length] || null; renderChart();
            if (G.tx) G.tx.lastLetterT = G.tx.lastMarkT;
            if (got.length >= word.length) { const tx = G.tx; resolve({ seconds: tx && tx.first != null ? Math.round(((tx.lastLetterT || tx.lastMarkT) - tx.first) * 10) / 10 : 0, right: got.filter((x, k) => x === word[k]).length, n: word.length }); }
          } });
        setRail();
      });
      if (!ok(my)) return;
      keyerStop(); signSet('tower', ''); G.want = null; prog(null);
      tests.push({ word, ...r });
      table.push({ label: `OURS · ${word}`, seconds: r.seconds, right: `${r.right} of ${r.n}`, mine: true, fresh: true });
      sfx.play('place');
      setTask({ table, word: null, ask: L('trialRow', { code: `OUR CODE (${word})`, seconds: r.seconds, right: r.right, n: r.n }) });
      await kit.after(quick ? 300 : 1500);
      if (!ok(my)) return;
    }
    const res = await doChoice(my, { kicker: 'CODE LAB', ask: LINES.remixAsk, choices: ['Faster', 'Fewer mistakes', 'Easier to learn', 'Not yet'], observe: true, table, wide: true });
    if (!ok(my)) return;
    const savedList = (Array.isArray(sget(remixCfg.saveKey, [])) ? sget(remixCfg.saveKey, []) : []).slice();
    savedList.unshift({ kind, chart: Object.fromEntries(CHART.map((r) => [r.letter, G.mineChart[r.letter]])), trials: tests, betterAt: ['faster', 'fewer mistakes', 'easier to learn', 'not yet'][res.pick] });
    sset(remixCfg.saveKey, savedList.slice(0, remixCfg.maxSaved || 5));
    say(LINES.remixSaved, 'proud');
    if (!G.completed) { G.completed = true; ctx.progress(1, 'a code was tested'); ctx.complete({ stars: 3, score: tests.reduce((a, t) => a + t.right, 0), data: { remix: true, kind, trials: tests } }); }
    await kit.after(quick ? 300 : 1500);
    if (!ok(my)) return;
    G.phase = 'card'; setRail();
    await card({ kind: 'remixNext', kicker: 'REMIX', title: 'Code tested!', lines: ['Your chart, your three words, your table.', { text: 'Make it better at one thing, then test again.', small: true }], keys: [{ key: 'space', label: 'AGAIN', primary: true }] });
    if (!ok(my)) return;
    G.mineChart = null;
    remixStart(my);
  }
  let rxSel = 0;
  function rxPickWord(my, w) {
    G.phase = 'rxWord'; rxSel = (w * 4) % REMIX_WORDS.length;
    goal('Choose a word to send.'); prog(`Word ${w + 1} of 3`);
    const show = () => setTask({ kicker: `OUR CODE · WORD ${w + 1} OF 3`, ask: LINES.remixPick, word: { code: 'none', now: -1, showPat: false, letters: [] }, choices: { list: REMIX_WORDS, sel: rxSel, tried: new Set(), gone: new Set(), right: -1 } });
    show(); setRail();
    G.rxShow = show;
    return waitFor('rxWord').then((k) => (ok(my) ? REMIX_WORDS[k] : ''));
  }
  function rxWordMove(d) { rxSel = (rxSel + d + REMIX_WORDS.length) % REMIX_WORDS.length; sfx.play('menuMove', { i: rxSel }); if (G.rxShow) G.rxShow(); }
  function rxWordPick() { sfx.play('place'); resolveWait('rxWord', rxSel); }

  // lean: the desk covers the bottom of the view, so the yard is drawn higher (the sky gives way, the lamps stay in view)
  function leanFrame() {
    const cam = S.camera, r = S.view.getBoundingClientRect();
    const vw = Math.max(2, Math.round(r.width)), vh = Math.max(2, Math.round(r.height));
    // the tower rail's top bar lands just above a desk with the chart and the tape on it (one fixed lift per view size)
    const cur = cam.view && cam.view.enabled ? cam.view.offsetY : 0;
    _lv.set(0, 1.3, 4.4).project(cam);
    // (a short desk, e.g. only the tape in free play: the yard slides down a little to meet it; a tall one never pushes it up)
    const dh = Math.min(LEAN_DESK, Math.max(80, deskEl.offsetHeight || LEAN_DESK));
    const want = vh - dh - 10, at = ((1 - _lv.y) / 2) * vh;
    const goal0 = Math.max(0, cur + (at - want));
    const dy = Math.round(Math.abs(goal0 - cur) < 3 || rm() ? goal0 : cur + (goal0 - cur) * 0.12);
    if (Math.abs(dy - cur) < 2 && cam.view && cam.view.enabled && cam.view.fullWidth === vw && cam.view.fullHeight === vh) return;
    if (!cam.view || !cam.view.enabled || cam.view.offsetY !== dy || cam.view.fullWidth !== vw || cam.view.fullHeight !== vh) cam.setViewOffset(vw, vh, 0, dy, vw, vh);
  }
  const LEAN_DESK = 160, _lv = new T.Vector3();
  // ── per frame ──
  let lastTrialsSaved = 0;
  S.onFrame((dt) => {
    const active = !!player || lamps.tower.on || lamps.pad0.on || lamps.pad1.on || (tape.pushUntil && kit.time < tape.pushUntil) || (G.tx && (G.tx.cur || (G.tx.marks.length && !easy())));
    if (active) tape.t += dt;
    stepPlayer(dt);
    stepKeyer();
    stepBars();
    stepSight();
    stepFog(dt);
    drawTape();
    renderChart();
    if (S.lean) { leanFrame(); keepInView(oBalPin, oBal); keepInView(sBalPin, sBal); }
    readingHold(READ_PHASES.has(G.phase) && !S.cardOpen);
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) ohm.setMood('happy'); }
    // Ohm leans toward whichever lamp is on
    const lit = Object.values(lamps).find((l) => l.on);
    ohm.look && ohm.look(lit ? clamp((lit.x - OHM_HERE[0]) / 20, -1, 1) : 0);
    // the trial clock
    if (G.phase === 'trial' && G.tx && task.clock != null) {
      const t0 = G.tx.first; const v = t0 == null ? '0.0' : (kit.time - t0).toFixed(1);
      if (S.lean && v !== G.clockV) { G.clockV = v; prog(`CLOCK ${v}`); }
      const el = taskEl.querySelector('.tr-clock'); if (el && el.textContent !== v) el.textContent = v;
    }
    if (G.phase === 'rxSend' && G.tx && S.lean) { const v = G.tx.first == null ? '0.0' : (kit.time - G.tx.first).toFixed(1); if (v !== G.clockV) { G.clockV = v; prog(`CLOCK ${v}`); } }
    if (G.phase === 'rxSend' && G.tx) { const t0 = G.tx.first; const el = taskEl.querySelector('.tr-clock'); if (el) el.textContent = t0 == null ? '0.0' : (kit.time - t0).toFixed(1); }
    if (G.trials.length !== lastTrialsSaved) { lastTrialsSaved = G.trials.length; sset('towerTrials', G.trials.slice(-3)); }
    // free play ends when time is up, the key is up and nobody pressed for a moment
    if (G.phase === 'toy') {
      G.toyT += dt / sc();
      const sec = (it0().seconds || 15);
      if (((G.toyT >= sec && G.toyN >= 3) || G.toyT >= sec + 10) && !keys.isDown('space') && (S.settled(1500) || G.toyT > sec + 25)) { G.phase = 'card'; resolveWait('toyEnd'); }
    }
    // idle hint after 20 s on a scored item
    const it = G.item;
    const idleOk = ['pick', 'send', 'choice'].includes(G.phase) && it && it.scored && !G.noHints && !S.cardOpen && !isRemix && !(G.tx && G.tx.cur);
    if (idleOk) { G.idle += dt; if (G.idle > 20 * sc()) { G.idle = 0; autoHint(); } } else G.idle = 0;
  });

  // ── test hooks ──
  const kp = (k, ms) => (keys.pressDirect ? keys.pressDirect(k, ms) : keys.press(k, ms));   // the bot is the switch itself: never re-read by the scanner
  const press = async (k) => { await kp(k, 40); await kit.after(60); };
  /** Hold the KEY for `sec` seconds of game time (keys.press(name, Infinity) + release(name): the bot's keys.hold). */
  async function botHold(sec) {
    if (!keys.isDown('space')) { const p = kp('space', Infinity); const t0 = kit.time; while (alive && kit.time - t0 < sec) await kit.afterExact(16); keys.release('space'); await p; }
  }
  async function botSendPattern(p, code, o = {}) {
    if (code === 'twoKey' || o.bits) { for (const c of p) { await press(c === '1' ? 'right' : 'left'); await gsec(0.25); } if (o.endOnClick) await press('click'); await gsec(0.5); return; }
    if (easy()) { for (const c of p) { await press(code !== 'count' && c === '-' ? 'right' : 'left'); await gsec(code !== 'count' && c === '-' ? 1.2 : 0.5); } await press('click'); await gsec(0.4); return; }
    for (const c of p) { await botHold((code !== 'count' && c === '-' ? 0.9 : 0.25) * sc()); await gsec(0.3 * sc()); }
    await gsec(Math.max(1.7, restT() / sc() + 0.25) * sc());
  }
  const hooks = {
    state() {
      const it = G.item, tx = G.tx;
      return { level: G.li + 1, item: G.ii, id: it && it.id, type: it && it.type, code: tx ? tx.code : G.chartCode, marks: tx ? tx.marks.slice() : [], bits: tx ? tx.bits : '',
        got: signs.tower.text, light: G.light, firstTry: G.log.filter((r) => r.first && r.kind === 'message').length, messages: G.log.filter((r) => r.kind === 'message').length,
        trials: G.trials.slice(), phase: G.phase, want: G.pickWant || G.want || null, ideas: Object.assign({}, G.ideas), completed: G.completed, mode: ctx.mode, played: G.list.length,
        easy: easy(), card: S.cardKind || (kit.cards.open ? kit.cards.current : null), stats: S.stats() };
    },
    get level() { return G.li + 1; },
    win() {
      run++; S.closeCard(); kit.cards.close(); keyerStop(); if (player) player.done();
      const sl = slots(); G.log = [];
      for (let k = 0; k < sl.messages; k++) G.log.push({ li: levels.length - 1, id: 'w' + k, first: true, kind: 'message' });
      G.ideas = { pattern: true, chart: true }; G.completed = false;
      if (isRemix) { G.completed = true; ctx.progress(1, 'win'); ctx.complete({ stars: 3, score: 9, data: { remix: true } }); return; }
      finish();
    },
    /** Plays legitimately with key presses: long and short squeezes on the game clock. bot({ until: (state) => bool }) stops early. */
    async bot(o = {}) {
      let toyK = 0;
      const missDone = {};
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 220, 40); continue; }
        const ph = G.phase, it = it0(), tx = G.tx;
        if (ph === 'toy') {
          if (G.toyN >= 4 && toyK > 6) { await kit.after(200); continue; }
          const step = toyK++ % 6;
          if (step === 0) await botHold(0.25); else if (step === 1) await botHold(0.95); else if (step === 2) await press('left'); else if (step === 3) await press('right'); else await botHold(0.3);
          await gsec(0.5); continue;
        }
        if (ph === 'pick') {
          let target = CHART.findIndex((r) => r.letter === G.pickWant);
          if (G.li === 0 && !G.botMiss[0]) { if (missDone.pick == null) missDone.pick = (target + 1) % CHART.length; target = missDone.pick; }
          if (G.light === target) { await kit.after(200); if (missDone.pick === target) G.botMiss[0] = true; await press('click'); await kit.after(300); continue; }
          const d = ((target - G.light + CHART.length) % CHART.length) <= CHART.length / 2 ? 'right' : 'left';
          await press(d); await kit.after(80); continue;
        }
        if (ph === 'choice') {
          const c = G.choice; if (!c) { await kit.after(80); continue; }
          const want = c.observe ? 0 : Array.isArray(c.accept) ? c.accept[0] : c.answer;
          if (c.sel === want) { await kit.after(250); await press('click'); await kit.after(400); continue; }
          await press('right'); await kit.after(80); continue;
        }
        if (ph === 'rxWord') { await press('click'); await kit.after(300); continue; }
        if ((ph === 'marks') && tx) {
          const want = (it.want || ['short', 'long', 'short', 'long']);
          const st = G.marksI || 0;
          const k = want[st] || 'short';
          if (easy()) await press(k === 'long' ? 'right' : 'left'); else await botHold(k === 'long' ? 0.95 * sc() : 0.25 * sc());
          await gsec(0.6 * sc()); continue;
        }
        if ((ph === 'send' || ph === 'trial') && tx && !tx.cur) {
          const word = clean((G.item && (G.item.type === 'relay' || G.item.type === 'trial')) ? G.item.word : (G.item || {}).word);
          const done = G.sendDone || 0;
          let p = encode(word, tx.code, CHART)[done];
          if (p == null) { await kit.after(120); continue; }
          // one deliberate miss per level: a short for a long (level 2), a swapped bit (level 3)
          if (ph === 'send' && G.li === 1 && tx.code === 'shortLong' && !G.botMiss[1] && p.includes('-') && decodeOne(p.replace('-', '.'), 'shortLong', CHART) !== '?') { G.botMiss[1] = true; p = p.replace('-', '.'); }
          if (ph === 'send' && G.li === 2 && tx.code === 'twoKey' && !G.botMiss[2]) { G.botMiss[2] = true; p = (p[0] === '1' ? '0' : '1') + p.slice(1); }
          await botSendPattern(p, tx.code);
          continue;
        }
        if (ph === 'rxPattern' && tx) {
          const pats = ['.', '-', '..', '.-', '-.', '--', '...', '..-'], bitsP = ['0', '1', '00', '01', '10', '11', '000', '001'];
          const p = tx.kind === 'bits' ? bitsP[G.light] : pats[G.light];
          await botSendPattern(p, tx.kind === 'bits' ? 'twoKey' : 'shortLong', { bits: tx.kind === 'bits', endOnClick: tx.endOnClick });
          continue;
        }
        if (ph === 'rxSend' && tx) {
          const letter = (G.rxWord || '')[signs.tower.text.length] || null;
          if (!letter) { await kit.after(120); continue; }
          await botSendPattern(G.mineChart[letter], tx.kind === 'bits' ? 'twoKey' : 'shortLong', { bits: tx.kind === 'bits', endOnClick: tx.endOnClick });
          continue;
        }
        await kit.after(90);
      }
      return G.completed;
    },
  };

  window.__game = hooks;
  start();

  return {
    destroy() {
      readingHold(false); alive = false; run++;
      humStop();
      for (const off of offs) off();
      offLatch();
      if (kit.el) kit.el.classList.remove('tr-on', 'tr-prog');
      try { glowTex.dispose(); glowMat.dispose(); matOn.dispose(); for (const l of Object.values(lamps)) l.ring.geometry.dispose(); } catch (_) { /* gone */ }
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() { readingHold(false); humStop(); },
    resume() { if (G.lastSay && kit.settings && kit.settings.readAloud && G.phase !== 'done') sfx.say(G.lastSay); },
  };
}
