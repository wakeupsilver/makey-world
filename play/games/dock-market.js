// MAKEY MAKEY WORLD — play/games/dock-market.js  ·  "In a Pickle" (ela-08, L.4.5a, L.4.5b, RL.4.4)
// Spec: docs/curriculum/games/dock-market.md. Content: web/data/quests/ela-08.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage (play/kit/stage25d.js), clip palette of
// docs/design/08 §5, the lean screen of docs/design/11 and the type rules of docs/design/12. Sound: docs/design/09.
//
// The model (spec §1): a saying stall on the Story Harbor dock. Six real things sit on the counter in the same order as the
// key bar under the game (pickle, cucumber, apple, banana, potato, cup of water). A story card hangs over the stall with
// one gap. Three things are for sale in each story: they sit up on crates and their price tags hang in the one row of
// three cards. Touch a thing: its words drop into the gap, so the story can be read whole. Touch it again: Static, who
// does exactly what words say, acts the saying out word for word on its fish-box stage (a pickle jar, a rain of bananas,
// a potato on a tiny sofa). If the saying fits, three meaning cards take the tags' place; one of them is always Static's
// silly picture. Pick the real meaning and the saying is SOLD: its card flies up to the string over the stall.
// A saying that does not fit is acted out anyway, in the story (calm Wren in a rain of bananas): the wrong answer is a gag
// on the stage, not a popup.
//
// Pure, DOM-free functions are exported for Node tests: fill, subject, openThings, closed, touch, judgeFit, judgeMeans,
// judgeCard, judgeProof, windowLines, cardFor, tones, gagOf, starsFor, selfTest
//   node -e "import('./web/play/games/dock-market.js').then(m=>console.log(m.selfTest(require('./web/data/quests/ela-08.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';

export const meta = {
  id: 'dock-market', title: 'In a Pickle', pathway: 'ela',
  controls: ['left', 'up', 'down', 'right', 'space', 'click'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure core ───────────────────────────────────────────
export const THINGS = ['pickle', 'cucumber', 'apple', 'banana', 'potato', 'water'];
const PADS = { pickle: 'left', cucumber: 'up', apple: 'down', banana: 'right', potato: 'space', water: 'click' };
const NAMES = { pickle: 'pickle', cucumber: 'cucumber', apple: 'apple', banana: 'banana', potato: 'potato', water: 'cup of water' };
const LABELS = { pickle: 'PICKLE', cucumber: 'CUCUMBER', apple: 'APPLE', banana: 'BANANA', potato: 'POTATO', water: 'WATER' };
const CAST_NAMES = ['Quill', 'Static', 'Wren', 'Mo', 'Bo', 'Tally', 'Ohm', 'Memo'];
const STOP = new Set(['The', 'A', 'An', 'When', 'It', 'On', 'This', 'That', 'She', 'He', 'Our', 'But', 'Every', 'Sundays', 'Sunday', 'I', 'Oh', 'In', 'With', 'Only', 'All', 'Thank', 'You', 'No', 'Who', 'Line']);

/** The story with its one gap filled (or left as ___ when words is null). */
export function fill(story, words) { return String(story == null ? '' : story).replace('___', words == null ? '___' : String(words)); }
/** {who} for fitOff: the last name before the gap (a cast name first, then any capitalised word that is not a stop word), else "them". */
export function subject(story) {
  const s = String(story == null ? '' : story), i = s.indexOf('___'), before = i < 0 ? s : s.slice(0, i);
  const caps = (before.match(/\b[A-Z][a-z]+\b/g) || []);
  const cast = caps.filter((w) => CAST_NAMES.includes(w));
  if (cast.length) return cast[cast.length - 1];
  const other = caps.filter((w) => !STOP.has(w));
  return other.length ? other[other.length - 1] : 'them';
}
/** The three things for sale in this item (or repair), in counter order; closed() is the other three. */
export const openThings = (item) => THINGS.filter((t) => item && item.open && item.open[t] != null);
export const closed = (item) => THINGS.filter((t) => !(item && item.open && item.open[t] != null));
/** Try-then-choose (spec §2): the first touch of an open thing tries it, the same thing again chooses it; keys are deaf
 *  for 400 ms after a change of phase. state: { phase, tried, chosen, phaseAt }, now in ms. */
export function touch(state, thing, item, now = 0) {
  const st = Object.assign({ phase: 'counter', tried: null, chosen: null, phaseAt: -1e9 }, state || {});
  if (now - st.phaseAt < 400) return Object.assign({}, st, { result: 'deaf' });
  if (st.phase !== 'counter' && st.phase !== 'tried') return Object.assign({}, st, { result: 'deaf' });
  if (!(item && item.open && item.open[thing] != null)) return Object.assign({}, st, { result: 'closed' });
  if (st.phase === 'tried' && st.tried === thing) return { phase: 'act', tried: thing, chosen: thing, phaseAt: now, result: 'chosen' };
  return { phase: 'tried', tried: thing, chosen: null, phaseAt: st.phaseAt, result: 'tried' };
}
export const judgeFit = (item, thing) => (thing === item.answer ? 'right' : 'off');
export function judgeMeans(item, index) {
  const m = item.means || {};
  return index === m.answer ? 'right' : index === m.silly ? 'silly' : 'off';
}
export const judgeCard = (item, index) => (index === item.answer ? 'right' : 'off');
export const judgeProof = (item, n) => (item.proof && n === item.proof.answer ? 'right' : 'off');
/** The five lines of a story window: the asked line and two each side (fewer at the ends). */
export function windowLines(text, line) {
  const ls = (text && text.lines) || [];
  return ls.filter((l) => l.n >= line - 2 && l.n <= line + 2);
}
export function cardFor(id, cfg) {
  const s = ((cfg && cfg.sayings) || {})[id] || {};
  return { picture: s.picture || '', means: s.means || '', when: s.when || '' };
}
/** Each thing's pentatonic degree (spec §9): the tray is a small instrument. */
export const tones = (thing) => ({ pickle: 0, cucumber: 1, apple: 2, banana: 3, potato: 4, water: 5 })[thing];
/** Which props Static's stage builds for an act line (keywords in the line; spec §3 "gag props"). */
export function gagOf(text) {
  const s = String(text || '').toLowerCase();
  const p = [];
  if (/jar|pickle/.test(s)) p.push('jar');
  if (/banana/.test(s)) p.push('bananas');
  if (/cucumber/.test(s)) p.push('cucumber');
  if (/barrel|brown apple/.test(s)) p.push('barrel');
  else if (/apple/.test(s)) p.push('apple');
  if (/sofa|slippers|couch/.test(s)) p.push('sofa');
  if (/lamp/.test(s)) p.push('lamp');
  else if (/fish/.test(s)) p.push('fish');
  if (/teacup|tub|steaming|hot bath/.test(s)) p.push('tub');
  if (/horse/.test(s)) p.push('horse');
  if (/mouth/.test(s)) p.push('mouth');
  if (/mirror/.test(s)) p.push('mirror');
  if (/fog|blanket|tucks/.test(s)) p.push('blanket');
  if (/map/.test(s)) p.push('map');
  if (/hen|chicken|egg/.test(s)) p.push('eggs');
  if (/potato/.test(s) && !p.includes('sofa') && !p.includes('mouth')) p.push('potato');
  const who = /\bwren\b/.test(s) ? 'wren' : /\bquill\b/.test(s) ? 'quill' : null;
  return { props: p.slice(0, 3), who };
}
/** Stars (config.stars): 1 = the script is ready; 2 = 15 of 20 first try (scaled to the scored answers played);
 *  3 = also both level-4 clue items first try with no hint. */
export function starsFor(s = {}, cfg = {}) {
  const scored = Math.max(1, s.scored || 20);
  const need = Math.ceil((15 / 20) * scored);
  if ((s.firstTry || 0) < need) return 1;
  if ((s.clueSlots || 0) > 0 && (s.clueClean || 0) < s.clueSlots) return 2;
  void cfg;
  return 3;
}

export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  const C = config || {};
  eq([fill('Quill is ___.', 'in a pickle'), fill('No gap.', 'x')], ['Quill is in a pickle.', 'No gap.'], 'fill');
  eq([subject('A wave soaks the script. Wren is ___.'), subject('When the drum starts, Static ___.'), subject('On Sundays, Mo is ___.'), subject('That lamp is ___.')], ['Wren', 'Static', 'Mo', 'them'], 'subject');
  const it = { open: { pickle: 'a', banana: 'b', water: 'c' }, answer: 'banana', means: { answer: 2, silly: 0 } };
  eq([openThings(it), closed(it)], [['pickle', 'banana', 'water'], ['cucumber', 'apple', 'potato']], 'openThings / closed');
  eq([touch({ phase: 'counter' }, 'pickle', it, 1000).result, touch({ phase: 'tried', tried: 'pickle' }, 'pickle', it, 1000).result,
    touch({ phase: 'counter' }, 'apple', it, 1000).result, touch({ phase: 'counter', phaseAt: 900 }, 'pickle', it, 1000).result],
  ['tried', 'chosen', 'closed', 'deaf'], 'touch');
  eq([judgeFit(it, 'banana'), judgeFit(it, 'water'), judgeMeans(it, 2), judgeMeans(it, 0), judgeMeans(it, 1)], ['right', 'off', 'right', 'silly', 'off'], 'judge');
  eq(windowLines({ lines: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ n })) }, 6).map((l) => l.n), [4, 5, 6, 7, 8], 'windowLines');
  eq([starsFor({ firstTry: 15, scored: 20, clueClean: 2, clueSlots: 2 }), starsFor({ firstTry: 14, scored: 20 }), starsFor({ firstTry: 20, scored: 20, clueClean: 1, clueSlots: 2 })], [3, 1, 2], 'starsFor');
  if (!C.levels || !C.levels.length) return f;
  // pads and things
  const pads = C.pads || {};
  const keysUsed = THINGS.map((t) => pads[t]);
  if (new Set(keysUsed).size !== 6 || keysUsed.some((k) => !k)) f.push('pads must map the six things to six different keys');
  for (const t of (C.things || [])) if (pads[t.id] !== t.key) f.push(`things: ${t.id} key ${t.key} does not match pads`);
  const say = C.sayings || {};
  const fitCheck = (d, where, needAct) => {
    const o = openThings(d);
    if (o.length !== 3) f.push(`${where}: ${o.length} open things, want 3`);
    if (!o.includes(d.answer)) f.push(`${where}: answer ${d.answer} is not open`);
    const s = d.story || d.line || '';
    if ((s.match(/___/g) || []).length !== 1) f.push(`${where}: needs exactly one ___`);
    if (!say[d.saying] || say[d.saying].thing !== d.answer) f.push(`${where}: saying ${d.saying} missing or not the answer's`);
    if (needAct) for (const t of o) if (!(d.staticDoes || {})[t]) f.push(`${where}: no staticDoes for ${t}`);
    if (d.means) means(d.means, where);
    if ((d.story || '').length > 125) f.push(`${where}: story over 125 chars`);
    for (const t of o) { if (String(d.open[t]).length > 60) f.push(`${where}: open words over 60`); if (s.length - 3 + String(d.open[t]).length > 185) f.push(`${where}: filled story over 185`); }
    for (const v of Object.values(d.staticDoes || {})) if (String(v).length > 76) f.push(`${where}: staticDoes over 76`);
    if (d.sayIt && d.sayIt.length > 64) f.push(`${where}: sayIt over 64`);
  };
  const means = (m, where) => {
    if (!m || !Array.isArray(m.choices) || m.choices.length !== 3) { f.push(`${where}: means needs three choices`); return; }
    if (!(m.answer >= 0 && m.answer < 3) || !(m.silly >= 0 && m.silly < 3) || m.answer === m.silly) f.push(`${where}: means answer / silly`);
    for (const c of m.choices) if (String(c).length > 63) f.push(`${where}: choice over 63`);
  };
  const three = (d, where) => {
    if (!Array.isArray(d.choices) || d.choices.length !== 3) f.push(`${where}: needs three choices`);
    else { if (!(d.answer >= 0 && d.answer < 3)) f.push(`${where}: answer out of range`); for (const c of d.choices) if (String(c).length > 63) f.push(`${where}: choice over 63`); }
    if (d.ask && d.ask.length > 75) f.push(`${where}: ask over 75`);
  };
  const texts = C.texts || {};
  const thingWord = { pickle: /pickle/i, cucumber: /cucumber/i, apple: /apple/i, banana: /banana/i, potato: /potato/i, water: /water/i };
  const mic = texts.mic;
  if (mic) {
    if (mic.lines.length > 12) f.push('texts.mic: over 12 lines');
    for (const l of mic.lines) { if (l.t.length > 63) f.push(`texts.mic line ${l.n}: over 63 chars`); if (l.saying && !thingWord[(say[l.saying] || {}).thing].test(l.t)) f.push(`texts.mic line ${l.n}: no thing word`); }
  }
  const answers = new Set();
  let scored = 0, items = 0;
  C.levels.forEach((lv, li) => {
    const idx = [];
    for (const [k, d] of (lv.items || []).entries()) {
      const where = `level ${li + 1} item ${k + 1} (${d.type})`;
      const std = !d.extra && !d.spicy;
      if (std) items++;
      if (d.type === 'fit') { fitCheck(d, where, true); if (std) { answers.add(d.answer); if (d.scored) scored++; idx.push(d.means.answer); } }
      else if (d.type === 'card' || d.type === 'adage') { three(d, where); if (d.text && d.text.length > 80) f.push(`${where}: text over 80`); if (d.type === 'adage' && d.saying.length > 44) f.push(`${where}: adage over 44`); if (std && d.scored) { scored++; idx.push(d.answer); } }
      else if (d.type === 'clue') {
        three(d, where);
        const t = texts[d.text]; const ln = t && t.lines.find((l) => l.n === d.line);
        if (!ln) f.push(`${where}: line ${d.line} not in text`);
        else if (!ln.saying) f.push(`${where}: the asked line has no saying`);
        if (d.proof) { for (const n of d.proof.lines) if (!t.lines.find((l) => l.n === n)) f.push(`${where}: proof line ${n} missing`); if (!d.proof.lines.includes(d.proof.answer)) f.push(`${where}: proof answer not a proof line`); }
        if (std && d.scored) { scored++; idx.push(d.answer); }
      } else if (d.type === 'script') {
        (d.repairs || []).forEach((r, j) => { fitCheck(r, `${where} gap ${j + 1}`, false); if (std) { answers.add(r.answer); scored++; } });
        const sl = (texts.script || {}).lines || [];
        eq(sl, (d.repairs || []).map((r) => r.line), `${where}: texts.script.lines`);
      }
    }
    if (idx.length >= 2 && new Set(idx).size < 2) f.push(`level ${li + 1}: the answer index never changes`);
  });
  for (const t of THINGS) if (!answers.has(t)) f.push(`${t} is never the answer in the standard run`);
  if (items < 17 || items > 21) f.push(`standard run has ${items} items, want 17–21`);
  if (scored !== 20) f.push(`standard run has ${scored} scored answers, want 20`);
  for (const [id, s] of Object.entries(say)) if (!s.means || !s.picture || !s.when) f.push(`saying ${id}: needs means, picture, when`);
  for (const [k, v] of Object.entries(C.feedbackLines || {})) if (String(v).length > 80) f.push(`feedbackLines.${k}: over 80`);
  for (const [k, v] of Object.entries(C.hints || {})) v.forEach((h, j) => { if (String(h).length > 103) f.push(`hints.${k}[${j}]: over 103`); });
  const scan = (x, path) => {
    if (typeof x === 'string') {
      if (/\bwrong\b|should know|secret meaning/i.test(x)) f.push(`forbidden words in ${path}`);
      if (/\bpowers?\b|has electricity/i.test(x)) f.push(`a food "powers" something in ${path}`);
      return;
    }
    if (Array.isArray(x)) x.forEach((v, k) => scan(v, `${path}[${k}]`));
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) scan(v, `${path}.${k}`);
  };
  scan(C.levels, 'levels'); scan(C.feedbackLines, 'feedbackLines'); scan(C.hints, 'hints'); scan(C.texts, 'texts'); scan(LINES, 'built-in lines');
  return f;
}

// ─────────────────────────────────────────── words ───────────────────────────────────────────
const INK = '#1f1a2e';
const K = {
  banana: '#ffd21a', bananaDark: '#7a5200', bananaHi: '#ffe566', bananaShade: '#e0a400', lime: '#8be12a', limeUi: '#8ec640', limeHi: '#b6f25c',
  green: '#00b85c', greenDeep: '#00552a', red: '#e8112d', orange: '#ff6a13', brown: '#bf590e', cyan: '#2ee6e6', white: '#ffffff', gray: '#9ea3a8', plank: '#c8a26a',
};
const COLOR = { pickle: '#8ec640', cucumber: '#00b85c', apple: '#e8112d', banana: '#ffd21a', potato: '#bf590e', water: '#2ee6e6' };

// Built-in lines (the config's feedbackLines win). Every balloon line is ≤ 12 words (docs/design/11).
const LINES = {
  toyAsk: 'Touch each real thing. Read its tag.',
  fitAsk: 'Find the saying that fits the story.',
  scriptAsk: 'Find the saying that fits the script.',
  triedAsk: 'Fits? Touch the {name} again to choose.',
  actAsk: 'Watch Static act it out.',
  meansAsk: 'What does "{s}" mean?',
  meansAskLong: 'What does the saying really mean?',
  adageAskLong: 'What does the old saying really mean?',
  sayItAsk: 'Tell your crew. Then touch the potato.',
  wallAsk: 'Read the story out loud, three lines each.',
  onAirAsk: 'Quill reads the script on the air!',
  toyEnd: 'Static acts out just what the words say: the silly picture.',
  staticRight: 'Reading word for word was right for a manual. Not for sayings!',
  closed: 'That tag is turned over. Not for sale in this story.',
  noHints: 'Static is busy. You can do this one!',
  waitHint: 'Read it once more first.',
  toyHint: 'Touch any real thing on the counter!',
  wallHint: 'Read three lines out loud. Then touch the banana.',
  sayItHint: 'Say it to your crew, then touch the potato.',
  remixTitle: 'Saying stand',
  remixAsk: 'Do you have {part}?',
  remixListen: 'Read your saying to another crew. Did they get it?',
  remixClue: 'Add a clue sentence and read it again.',
  remixDone: 'Your saying card is on the stall!',
  literalOff: 'Open circuit! Could that really happen, word for word?',
};

// The tiny built-in config, only when the page is opened without a quest and the quest file cannot be fetched.
const FALLBACK = {
  pads: PADS,
  sayings: { inPickle: { thing: 'pickle', text: 'in a pickle', means: 'stuck in a tricky spot', picture: 'sitting inside a giant pickle', when: 'when you have a problem' },
    goBananas: { thing: 'banana', text: 'go bananas', means: 'get wild with excitement', picture: 'turn into bananas', when: 'when a crowd cheers' } },
  texts: {},
  feedbackLines: { fitOff: 'Open circuit! Read the story once more. What is happening to {who}?', meansSilly: 'Open circuit! That is the silly picture. Is a real {thing} here?', meansOff: 'Open circuit! Which words in the story are the clue?', cardOff: 'Open circuit! Read the sentence after it. What does it tell you?', sayIt: 'Tell your crew. Then touch the potato.' },
  hints: {},
  captions: {},
  levels: [{ id: 1, name: 'Not what it says', newIdea: 'A saying has a silly picture and a real meaning.', items: [
    { type: 'toy', seconds: 12, prompt: 'Touch each real thing. Read its tag.' },
    { type: 'fit', scored: true, saying: 'inPickle', story: 'The show starts in one minute, and the mic is missing. Quill is ___.',
      open: { pickle: 'in a pickle', banana: 'going bananas', water: 'in hot water' }, answer: 'pickle',
      staticDoes: { pickle: 'Static squeezes Quill into a pickle jar. Only the hat fits.', banana: 'A worried Quill stands in a rain of bananas.', water: 'Static rolls a tub of steaming water under Quill.' },
      means: { choices: ['sitting inside a giant pickle', 'stuck in a tricky spot', 'hungry for a snack'], answer: 1, silly: 0 },
      after: 'In a pickle: stuck in a tricky spot. No real pickle here.' },
    { type: 'fit', scored: true, saying: 'goBananas', story: 'The band plays Static\'s favorite song. When the drum starts, Static ___.',
      open: { banana: 'goes bananas', pickle: 'is in a pickle', water: 'is in hot water' }, answer: 'banana',
      staticDoes: { banana: 'Static turns into a bunch of bananas. One of them crackles.', pickle: 'Static climbs into the pickle jar and shuts the lid.', water: 'Static sits in a steaming teacup, dancing.' },
      means: { choices: ['gets very hungry', 'gets wild with excitement', 'turns into a bunch of bananas'], answer: 1, silly: 2 },
      after: 'Go bananas: get wild with excitement.' },
  ] }],
  done: 'Quill is on the air. Static leaves the pickle jar alone, at last.',
};


const GAME_CSS = `
.dm-top{position:absolute;left:0;right:0;top:6px;z-index:3;display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none}
.dm-string{position:relative;display:flex;justify-content:center;gap:6px;height:28px;width:min(96%,1000px);align-items:flex-start}
.dm-string::before{content:'';position:absolute;left:0;right:0;top:3px;border-top:2px solid ${INK};border-radius:50%}
.dm-string.is-empty{height:6px}
.dm-flag{position:relative;margin-top:3px;padding:2px 8px 3px;background:#fff;border:2px solid ${INK};border-radius:0 0 8px 8px;font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);text-transform:uppercase;white-space:nowrap;color:${INK};box-shadow:0 2px 0 ${INK}}
.dm-flag.is-dot{width:26px;height:22px;padding:0;display:grid;place-items:center}
.dm-flag.is-dot i{width:12px;height:12px;border-radius:50%;background:var(--c);border:2px solid ${INK}}
.dm-flag.is-chip{min-width:30px;text-align:center;font-family:var(--font-shout);background:#f3f3f3;color:#9aa}
.dm-flag.is-chip.is-on{background:${K.limeHi};color:${INK}}
.dm-flag.is-in{animation:dm-flagin .5s cubic-bezier(.3,1.6,.5,1)}
@keyframes dm-flagin{0%{transform:translateY(40px) scale(1.6)}100%{transform:none}}
.dm-story{position:relative;max-width:min(92%,920px);padding:12px 22px 14px;background:#fff;border:4px solid ${INK};border-radius:14px;box-shadow:0 5px 0 ${INK};
  font-family:var(--font-read);font-weight:600;font-size:26px;line-height:1.32;color:${INK};text-align:left}
.dm-story::before,.dm-story::after{content:'';position:absolute;top:-14px;width:12px;height:24px;border-radius:4px;background:${K.orange};border:3px solid ${INK}}
.dm-story::before{left:18%}.dm-story::after{right:18%}
.dm-story[hidden]{display:none}
.dm-story.is-in{animation:dm-swing .45s ease-out}
@keyframes dm-swing{0%{transform:rotate(-2.5deg) translateY(-10px)}60%{transform:rotate(1deg)}100%{transform:none}}
.dm-story.is-after{background:#f4ffe6}
.dm-story.is-sign{font-family:var(--font-shout);font-weight:400;font-size:28px;line-height:1.2;text-align:center;background:#e9c48d;padding:14px 26px}
.dm-story.is-sign.is-flip{animation:dm-flip .5s ease-in-out}
@keyframes dm-flip{0%{transform:none}50%{transform:scaleY(0)}100%{transform:none}}
.dm-story.is-window{font-size:22px;line-height:1.35;padding:10px 20px 12px}
.dm-wl{display:flex;gap:10px;border-radius:8px;padding:0 6px}
.dm-wl b{flex:none;width:26px;font-family:var(--font-label);font-weight:400;color:#8a8494;text-align:right}
.dm-wl.is-ask{background:#fff7c2}
.dm-wl.is-glow{background:${K.limeHi};transition:background .3s}
.dm-u{text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:4px;text-decoration-color:${K.orange}}
.dm-gap{display:inline-block;min-width:150px;height:1.05em;margin:0 3px;vertical-align:-0.12em;border-radius:7px;background:#ecebf0;border:3px dashed #a39fb0}
.dm-gap.is-full{min-width:0;height:auto;padding:0 8px 1px;background:${K.banana};border:3px solid ${INK};vertical-align:baseline}
.dm-gap.is-full.is-in{animation:dm-drop .3s cubic-bezier(.3,1.6,.5,1)}
@keyframes dm-drop{0%{transform:translateY(-24px);opacity:.2}100%{transform:none;opacity:1}}
.dm-glowword{background:${K.limeHi};border-radius:5px;transition:background .3s}
.dm-row{display:flex;gap:14px;width:min(96%,980px);justify-content:center}
.dm-row:empty{display:none}
.dm-card{position:relative;flex:1 1 0;min-width:0;max-width:330px;padding:9px 14px 11px;background:#fff;border:3px solid ${INK};border-radius:14px;box-shadow:0 4px 0 ${INK};
  font-family:var(--font-read);font-weight:600;font-size:21px;line-height:1.25;color:${INK};transition:transform .12s,box-shadow .12s,opacity .2s}
.dm-card.is-in{animation:dm-tagin .38s cubic-bezier(.3,1.5,.5,1) both}
@keyframes dm-tagin{0%{transform:translateY(-30px) rotate(-4deg);opacity:0}100%{transform:none;opacity:1}}
.dm-card[data-thing]{border-top:12px solid var(--c);padding-top:7px}
.dm-shell.dm-lean .s25-tool.is-off.dm-wait,.dm-shell .s25-tool.is-off.dm-wait{filter:saturate(.75);opacity:.72;border-style:solid}
.dm-card.is-lit{background:#fff7c2;transform:translateY(-4px);box-shadow:0 8px 0 ${INK}}
.dm-card.is-sel{outline:6px solid ${K.lime};outline-offset:3px;transform:translateY(-4px);box-shadow:0 8px 0 ${INK}}
.dm-card.is-sel::after{content:'';position:absolute;left:50%;bottom:-22px;margin-left:-11px;border:11px solid transparent;border-top-color:${K.lime};border-bottom:0}
.dm-card.is-off{opacity:.28;filter:grayscale(1)}
.dm-card.is-wob{animation:dm-wob .5s ease-in-out}
@keyframes dm-wob{0%,100%{transform:none}20%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}80%{transform:rotate(-3deg)}}
.dm-card.is-right{background:${K.limeHi}}
.dm-card.is-sold{animation:dm-sold .7s ease-in forwards}
@keyframes dm-sold{0%{transform:none}35%{transform:translateY(-10px) scale(1.06)}100%{transform:translateY(-260px) scale(.4);opacity:0}}
.dm-card.is-line b{font-family:var(--font-label);font-weight:400;color:#6d6879;margin-right:6px}
.dm-stamp{position:absolute;right:-10px;top:-16px;padding:2px 10px;background:${K.lime};border:3px solid ${INK};border-radius:8px;transform:rotate(8deg);font-family:var(--font-shout);font-size:20px;color:${INK}}
.dm-wall{position:absolute;left:50%;top:6px;bottom:6px;z-index:4;transform:translateX(-50%);width:min(94%,980px);padding:12px 22px;background:#fff;border:4px solid ${INK};border-radius:16px;box-shadow:0 6px 0 ${INK};
  display:flex;flex-direction:column;justify-content:center;font-family:var(--font-read);font-weight:600;font-size:22px;line-height:1.28;color:${INK}}
.dm-wall[hidden]{display:none}
.dm-wall h3{margin:0 0 6px;font-family:var(--font-shout);font-weight:400;font-size:26px;text-align:center;color:${INK};opacity:1}
.dm-wall .dm-wl{padding:1px 8px}
.dm-wall .dm-wl.is-lit{background:#fff1a8;box-shadow:inset 6px 0 0 ${K.lime}}
.dm-ask{position:absolute;left:50%;top:0;z-index:3;transform:translateX(-50%);max-width:92%;padding:4px 16px;background:#fff;border:3px solid ${INK};border-radius:12px;font-family:var(--font-read);font-weight:700;font-size:22px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dm-ask[hidden]{display:none}
.dm-shell:not(.dm-lean) .dm-top{top:46px}
.dm-bal{position:absolute;left:0;top:0;z-index:6;width:max-content;max-width:var(--bw,320px);padding:9px 15px 10px;border-radius:20px;background:#fff;border:4px solid ${INK};
  font-family:var(--font-read);font-weight:600;font-size:var(--type-s);line-height:1.25;color:${INK};box-shadow:0 4px 0 ${INK}}
.dm-bal__tail{position:absolute;left:-4px;top:-4px;overflow:visible;pointer-events:none}
.dm-bal__tail path{fill:#fff;stroke:${INK};stroke-width:4;stroke-linejoin:round}
.dm-bal.is-in{animation:dm-balin .22s ease-out}
@keyframes dm-balin{0%{transform:scale(.85)}100%{transform:none}}
.dm-onair{padding:2px 10px;border:3px solid ${INK};border-radius:8px;background:#5a5566;color:#bbb;font-family:var(--font-shout);font-size:16px}
.dm-onair.is-on{background:${K.red};color:#fff;box-shadow:0 0 18px 6px rgba(232,17,45,.6)}
.mmk.dm-on .mmk-caption{font-family:var(--font-read);font-weight:600;font-size:var(--type-s);max-width:min(640px,70%);text-align:center}
.mmk.dm-on[data-ui=lean] .mmk-caption{bottom:100px;left:42%;max-width:min(560px,60%)}
.dm-narrow .dm-story{font-size:24px}
.dm-narrow .dm-card{font-size:19px;padding:8px 11px 10px}
.dm-narrow .dm-wall{font-size:20px}
.dm-short .dm-story{font-size:22px;padding:8px 18px 10px}
.dm-short .dm-card{font-size:18px;padding:6px 10px 8px}
.dm-short .dm-wall{font-size:18px;line-height:1.2}
.dm-short .dm-wall h3{font-size:22px;margin-bottom:2px}
.s25[data-motion=reduced] .dm-card,.s25[data-motion=reduced] .dm-story,.s25[data-motion=reduced] .dm-flag,.s25[data-motion=reduced] .dm-gap,.s25[data-motion=reduced] .dm-bal{animation:none!important}
`;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const fillT = (s, o) => String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] != null ? o[k] : m));
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Underline a saying inside a line: the exact words, or the same words after a changed first word ("went bananas"). */
function underline(html, sayingText) {
  const w = String(sayingText || '').replace(/[.!?]$/, '').split(/\s+/).filter(Boolean);
  if (!w.length) return html;
  const tries = [w.map(reEsc).join('\\s+'), ['\\w+'].concat(w.slice(1).map(reEsc)).join('\\s+')];
  for (const p of tries) { const re = new RegExp(`\\b(${p})\\b`, 'i'); if (re.test(html)) return html.replace(re, '<span class="dm-u">$1</span>'); }
  return html;
}
/** The figure of speech in a card's text: like / as … as / is (was) a … */
function figure(html, kind) {
  if (kind === 'simile') return html.replace(/\b(like a [^.,]+|as \w+ as [^.,]+)/i, '<span class="dm-u">$1</span>');
  if (kind === 'metaphor') return html.replace(/\b((?:is|was) a \w+)/i, '<span class="dm-u">$1</span>');
  if (kind === 'personification') return html.replace(/\b(cleared its throat and grumbled)/i, '<span class="dm-u">$1</span>');
  return html;
}

// ─────────────────────────────────────────── the game ───────────────────────────────────────────
export function mount(root, ctx) {
  const { kit } = ctx;
  const { keys, sfx, hud } = kit;
  let C = null, levels = [], lines = Object.assign({}, LINES), caps = {}, hintsCfg = {}, texts = {}, sayings = {}, pads = PADS;
  const isRemix = ctx.mode === 'remix';
  const params = new URLSearchParams(window.location.search);
  const playAll = !!params.get('all');
  const quick = params.get('seed') === 'test';            // tests: every beat still runs, shorter
  const rm = () => !!kit.reducedMotion;
  const ts = () => (kit.settings && kit.settings.timeScale) || 1;
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const lean = (t) => leanLine(t, null);
  const L = (key, o) => fillT(lean(lines[key] || LINES[key] || ''), o || {});
  const store = ctx.store || null;
  const sget = (k, fb) => { try { return store ? store.get(k, fb) : fb; } catch (_) { return fb; } };
  const sset = (k, v) => { try { if (store) store.set(k, v); } catch (_) { /* optional */ } };
  const readAloud = (t) => { if (t && kit.settings && kit.settings.readAloud) { try { sfx.say(String(t).replace(/___/g, 'blank'), { interrupt: false }); } catch (_) { /* no speech */ } } };

  const G = {
    phase: 'boot', li: 0, ii: 0, item: null, rep: null, list: [], busy: false, queue: [], log: [], completed: false, startLi: 0,
    toyDone: false, toyT: 0, toyPresses: 0, tried: null, phaseAt: -1e9, cards: [], light: 0, cardKind: null, gone: new Set(),
    firstWrong: false, misses: 0, rung: 0, rungAt: -99, idle: 0, usedHint: false, noHints: false, noHintsNext: false,
    sold: [], repair: 0, wallI: 0, skip: false, botMiss: {}, closedSaid: false, open: {}, gapWords: null, chips: 0,
    spicyDone: false, afterSpicy: false, rx: null, lastSay: '', act: null, onAir: false,
  };
  let run = 0, alive = true;
  const ok = (my) => my === run && alive;
  const it0 = () => G.item || {};
  const dOf = () => G.rep || G.item || {};
  const wait = (ms) => kit.after(rm() ? Math.min(ms, 500) : quick ? Math.min(ms, Math.max(250, ms * 0.4)) : ms);

  // ── stage ──
  const RAIL = THINGS.map((t) => ({ key: PADS[t], label: LABELS[t], color: COLOR[t] }));
  const S = createStage25d(root, kit, {
    frame: K.banana, frameDark: K.bananaDark, frameInk: INK,
    label: 'A saying stall on the Story Harbor dock: a story card on a clothesline, three price tags, and six real things on a wooden counter: a pickle, a cucumber, an apple, a banana, a potato and a cup of water. Quill stands at the left; Static stands at the right beside a small stage made from an upturned fish box.',
    rail: RAIL,
    scanKeys: () => scanKeys(),
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    hud: [{ id: 'sold', label: 'SOLD', value: '0' }, { id: 'first', label: 'FIRST TRY', value: 0 }],
    district: 'ela',
    camera: { fov: 24, tilt: 14, target: [-0.3, 3.2, 0], fit: [28.4, 9], sway: 0 },
    sky: ['#39c8ff', '#9be7ff', '#d8f6ff'],
    say: (t) => say(t, 'puzzled'),
    lean: true,                     // full lean shell; no host face on the strip: Quill stands in the scene (one face, one place)
  });
  const T = S.THREE;
  const LEAN = S.lean;
  S.shell.classList.add('dm-shell');
  if (LEAN) S.shell.classList.add('dm-lean');
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  if (kit.el) kit.el.classList.add('dm-on');
  for (const L2 of S.scene.children) {
    if (L2.isHemisphereLight) { L2.intensity = 1.85; L2.groundColor.set('#fff0d0'); }
    else if (L2.isDirectionalLight) { L2.intensity = 1.5; L2.position.set(-6, 18, 14); }
  }
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));

  // ── the dock: sea, the radio boat, the counter, six things, Quill, Static and the fish-box stage ──
  S.backdrop({ hills: [K.lime, K.green, K.limeHi, '#35dc8a'], clouds: 3, trees: false });
  S.box(90, 0.2, 14, { color: '#39b4e8', at: [0, 0.05, -14] });                       // the harbor water
  S.box(90, 0.25, 0.6, { color: '#8a6a3c', at: [0, 0.2, -6.9] });                       // the dock edge
  // the radio boat, rocking behind the stall (its ON AIR sign lights in the finale)
  const boat = S.group({ at: [12.5, 0.2, -17] });
  S.box(9, 1.6, 3, { r: 0.4, color: '#ffffff', parent: boat, at: [0, 0.6, 0] });
  S.box(9.2, 0.5, 3.2, { r: 0.2, color: K.red, parent: boat, at: [0, 0.05, 0] });
  S.box(3.6, 1.8, 2.2, { r: 0.25, color: K.cyan, parent: boat, at: [-0.8, 2.3, 0] });
  S.cyl(0.08, 0.08, 4.2, { color: INK, parent: boat, at: [2.2, 3.4, 0] });
  const _v = new T.Vector3();
  const onAirEl = document.createElement('div'); onAirEl.className = 'dm-onair'; onAirEl.textContent = 'ON AIR';
  const onAirPin = S.pin(onAirEl, () => _v.set(boat.position.x - 0.8, boat.position.y + 3.6, boat.position.z), { anchor: 'bottom' });
  onAirPin.show(false); boat.visible = false;        // the boat and its sign come in only for the finale (show less)

  // the counter: wood with a banana skirt
  const COUNTER = { y: 2.0, z: 0, w: 14.6, d: 3.4, x: -2.75 };
  S.box(COUNTER.w, COUNTER.y, COUNTER.d, { r: 0.12, color: '#d9a55f', at: [COUNTER.x, COUNTER.y / 2, COUNTER.z] });
  S.box(COUNTER.w + 0.4, 0.35, COUNTER.d + 0.4, { r: 0.1, color: '#a8743a', at: [COUNTER.x, COUNTER.y + 0.12, COUNTER.z] });
  for (let k = 0; k < 7; k++) S.box(COUNTER.w / 7 - 0.12, 1.2, 0.12, { color: k % 2 ? K.white : K.banana, at: [COUNTER.x - COUNTER.w / 2 + (k + 0.5) * (COUNTER.w / 7), 1.15, COUNTER.d / 2 + 0.05] });
  const TOP = COUNTER.y + 0.3;
  const SLOT = THINGS.map((t, k) => ({ thing: t, x: -8.4 + k * 2.26, z: 0.25 }));
  const things = {};
  function makeThing(t) {
    const g = S.group({ at: [SLOT[THINGS.indexOf(t)].x, TOP, 0.25] }); g.scale.setScalar(1.18);   // bigger things: less empty sky
    const body = S.group({ parent: g });
    const crate = S.box(1.8, 0.7, 1.6, { r: 0.08, color: K.orange, parent: g, at: [0, 0.35, 0] });
    crate.visible = false;
    if (t === 'pickle') {
      S.cyl(0.95, 0.9, 0.18, { color: '#ffffff', parent: body, at: [0, 0.09, 0] });
      const p = S.group({ parent: body, at: [0, 1.05, 0] }); p.rotation.z = 0.25;
      S.cyl(0.42, 0.42, 1.3, { color: '#6aa82c', parent: p });
      S.sphere(0.42, { color: '#6aa82c', parent: p, at: [0, 0.65, 0] }); S.sphere(0.42, { color: '#6aa82c', parent: p, at: [0, -0.65, 0] });
      for (let k = 0; k < 6; k++) S.sphere(0.09, { color: '#9fd45a', parent: p, at: [Math.cos(k * 2.1) * 0.4, -0.5 + k * 0.2, Math.sin(k * 2.1) * 0.4 + 0.05] });
    } else if (t === 'cucumber') {
      const c = S.group({ parent: body, at: [0, 0.5, 0] }); c.rotation.z = Math.PI / 2; c.rotation.y = 0.35;
      S.cyl(0.45, 0.45, 2.0, { color: '#1f7a3a', parent: c });
      S.cyl(0.4, 0.4, 0.04, { color: '#c8f0b0', parent: c, at: [0, 1.01, 0] });
      S.sphere(0.45, { color: '#1f7a3a', parent: c, at: [0, -1.0, 0] });
    } else if (t === 'apple') {
      S.sphere(0.72, { color: K.red, parent: body, at: [0, 0.72, 0], sy: 0.92 });
      S.cyl(0.05, 0.06, 0.4, { color: '#6b3d12', parent: body, at: [0, 1.5, 0] });
      const lf = S.sphere(0.2, { color: K.green, parent: body, at: [0.25, 1.55, 0] }); lf.scale.set(1.6, 0.45, 0.9);
    } else if (t === 'banana') {
      const tor = new T.Mesh(new T.TorusGeometry(0.95, 0.27, 8, 18, 2.3), S.mat(K.banana));
      tor.rotation.z = Math.PI * 1.12; tor.position.set(0, 1.25, 0); body.add(tor);
      S.cyl(0.08, 0.1, 0.3, { color: '#6b4a12', parent: body, at: [-0.88, 0.95, 0] });
    } else if (t === 'potato') {
      const s = S.sphere(0.72, { color: '#c08a4a', parent: body, at: [0, 0.55, 0] }); s.scale.set(1.3, 0.72, 0.95);
      S.sphere(0.08, { color: '#6b4a22', parent: body, at: [-0.35, 0.75, 0.6] }); S.sphere(0.07, { color: '#6b4a22', parent: body, at: [0.35, 0.65, 0.62] });
    } else if (t === 'water') {
      S.cyl(0.62, 0.5, 1.5, { parent: body, at: [0, 0.75, 0], mat: S.mat('#e8fbff', { transparent: true, opacity: 0.45 }) });
      S.cyl(0.56, 0.5, 1.0, { color: '#36b6f0', parent: body, at: [0, 0.52, 0] });
      S.cyl(0.57, 0.57, 0.05, { color: '#8fe0ff', parent: body, at: [0, 1.03, 0] });
    }
    // a red alligator clip and a wire running off the back of the counter
    S.box(0.5, 0.22, 0.22, { color: K.red, parent: body, at: [0.55, 0.35, -0.55] });
    const wire = S.box(0.08, 0.08, 1.4, { color: INK, parent: g, at: [0.55, 0.12, -1.25] }); void wire;
    const rec = { t, g, body, crate, open: true, dimK: 0, hopK: 0, baseY: TOP, mats: [] };
    body.traverse((m) => { if (m.isMesh) rec.mats.push({ m, mat: m.material }); });
    things[t] = rec;
    return rec;
  }
  THINGS.forEach(makeThing);
  const greyMat = S.mat('#b9bec8');
  function setOpen(t, open, raised) {
    const r = things[t]; if (!r) return;
    r.open = !!open;
    r.crate.visible = !!(open && raised);
    for (const x of r.mats) x.m.material = open ? x.mat : (x.mat.transparent ? x.mat : greyMat);
  }
  function hopThing(t) { const r = things[t]; if (r) r.hopK = 1; }

  // the people: Quill at the left, Static at the right beside the fish-box stage
  const QUILL_AT = [-11.7, 0, 1.0], QUILL_H = 5.0;
  const quill = S.sprite({ cast: 'quill', mood: 'happy', h: QUILL_H, at: QUILL_AT });
  S.blob(quill.obj, { r: 1.2 });
  const FB = { x: 7.0, y: 1.8, z: 0.6 };                           // the fish box (Static's stage)
  S.box(4.6, FB.y, 2.4, { r: 0.1, color: '#9ea3a8', at: [FB.x, FB.y / 2, FB.z] });
  S.box(4.7, 0.18, 2.5, { r: 0.05, color: '#6f757c', at: [FB.x, FB.y, FB.z] });
  for (const dx of [-1.4, 0, 1.4]) S.box(0.8, 0.3, 0.05, { color: '#c5c9ce', at: [FB.x + dx, FB.y * 0.5, FB.z + 1.22] });
  const ST = { x: 11.2, y: 0, z: 1.0, h: 4.2 };
  const stat = S.sprite({ cast: 'static', mood: 'happy', h: ST.h, at: [ST.x, ST.y, ST.z] });
  S.blob(stat.obj, { r: 1.0 });
  const wren = S.sprite({ cast: 'wren', mood: 'happy', h: 3.0, at: [FB.x, FB.y + 0.1, FB.z] });
  wren.obj.visible = false;

  // camera: the counter's foot sits near the bottom of the view whatever its shape (the cards own the top of the view)
  let offY = 0, lastVH = 0, lastVW = 0, zoom = 1, lastZoom = 1, based = false;
  const stageAt = { x: 0, y: 0 };
  function frameCamera() {
    const vh = S.view.clientHeight, vw = S.view.clientWidth;
    if (vh < 10) return;
    if (vh !== lastVH || vw !== lastVW) { lastVH = vh; lastVW = vw; offY = 0; zoom = 1; lastZoom = 1; based = false; S.camera.clearViewOffset(); }
    const p = S.project([0, 0, 1.4]).y;
    const want = vh - Math.round(vh * 0.03);
    const d = p - want;
    // a short push toward the fish-box stage while Static acts (spec §3); none with less motion
    // no push: the stage is big and centre-right now, and a push would crop the counter and Quill
    const goal = 1;
    zoom += (goal - zoom) * Math.min(1, 0.12 * (60 * (1 / 60)));
    if (Math.abs(goal - zoom) < 0.004) zoom = goal;
    if (Math.abs(d) > 0.6 || zoom !== lastZoom) {
      if (Math.abs(d) > 0.6 && lastZoom === 1 && zoom === 1) offY += d;
      else if (zoom === 1 && lastZoom === 1) based = true;
      lastZoom = zoom;
      if (zoom === 1) S.camera.setViewOffset(vw, vh, 0, offY, vw, vh);
      else {
        const fx = Math.min(vw - 6, stageAt.x + vw * 0.12), fy = stageAt.y;   // grow around the stage, Static stays in view
        S.camera.setViewOffset(vw, vh, fx - fx / zoom, offY + fy - fy / zoom, vw / zoom, vh / zoom);
      }
    }
    if (zoom === 1 && Math.abs(d) <= 0.6) { based = true; const q = S.project([FB.x + 1.2, FB.y, FB.z]); stageAt.x = q.x; stageAt.y = q.y; }
    S.shell.classList.toggle('dm-narrow', vw < 1080);
    S.shell.classList.toggle('dm-short', vh < 470);
  }

  // ── gag props on the fish-box stage (spec §3: four or five boxes each) ──
  const props = {};
  const PS = 1.5;                                                   // props are big: the gag is the payoff
  const SB = (g, w, h, d, o) => S.box(w, h, d, { parent: g, r: 0.06, ...o });
  function prop(id) {
    if (props[id]) return props[id];
    const g = S.group({ at: [FB.x, FB.y + 0.1, FB.z] }); g.visible = false; g.scale.setScalar(PS);
    const parts = {};
    if (id === 'jar') {
      S.cyl(1.05, 1.05, 2.4, { parent: g, at: [0, 1.2, 0], mat: S.mat('#d9ffd0', { transparent: true, opacity: 0.38 }) });
      S.cyl(1.1, 1.1, 0.35, { color: K.green, parent: g, at: [0, 2.55, 0] });
      parts.hat = S.group({ parent: g, at: [0, 0.4, 0] });
      S.cyl(0.55, 0.55, 0.08, { color: INK, parent: parts.hat }); S.cyl(0.35, 0.38, 0.6, { color: INK, parent: parts.hat, at: [0, 0.3, 0] });
      S.cyl(0.36, 0.36, 0.12, { color: K.red, parent: parts.hat, at: [0, 0.12, 0] });
    } else if (id === 'bananas') {
      parts.b = [];
      for (let k = 0; k < 7; k++) { const m = new T.Mesh(new T.TorusGeometry(0.42, 0.13, 6, 12, 2.3), S.mat(K.banana)); g.add(m); parts.b.push(m); }
    } else if (id === 'cucumber') {
      const c = S.group({ parent: g, at: [-0.4, 1.4, 0.3] }); c.rotation.z = 0.4;
      S.cyl(0.42, 0.42, 2.2, { color: '#1f7a3a', parent: c }); S.cyl(0.38, 0.38, 0.04, { color: '#c8f0b0', parent: c, at: [0, 1.11, 0] });
      parts.frost = [0, 1, 2, 3].map((k) => S.sphere(0.12, { color: '#d8f6ff', parent: g, at: [-1 + k * 0.6, 2.6, 0.5] }));
    } else if (id === 'apple') {
      parts.a = S.group({ parent: g, at: [0.6, 2.4, 0.4] });
      S.sphere(0.5, { color: K.red, parent: parts.a }); S.cyl(0.04, 0.05, 0.3, { color: '#6b3d12', parent: parts.a, at: [0, 0.55, 0] });
    } else if (id === 'barrel') {
      S.cyl(0.95, 0.85, 1.7, { color: '#8a5a2a', parent: g, at: [0, 0.85, 0] });
      for (const y of [0.3, 1.4]) S.cyl(0.98, 0.98, 0.12, { color: '#4a4a4a', parent: g, at: [0, y, 0] });
      parts.a = S.sphere(0.32, { color: '#7a4a1a', parent: g, at: [0, 3, 0] });
    } else if (id === 'sofa') {
      SB(g, 2.6, 0.6, 1.1, { color: '#e8112d', at: [0, 0.45, 0] }); SB(g, 2.6, 1.0, 0.3, { color: '#b80c22', at: [0, 0.9, -0.45] });
      SB(g, 0.3, 0.8, 1.1, { color: '#b80c22', at: [-1.3, 0.6, 0] }); SB(g, 0.3, 0.8, 1.1, { color: '#b80c22', at: [1.3, 0.6, 0] });
      parts.p = S.sphere(0.5, { color: '#c08a4a', parent: g, at: [-0.2, 1.15, 0.1] }); parts.p.scale.set(1.3, 0.75, 0.9);
      SB(g, 0.35, 0.18, 0.5, { color: '#ff6caf', at: [-0.5, 0.86, 0.5] }); SB(g, 0.35, 0.18, 0.5, { color: '#ff6caf', at: [0.1, 0.86, 0.5] });
      SB(g, 0.55, 0.4, 0.3, { color: '#2ee6e6', at: [0.85, 1.0, 0.1] });
    } else if (id === 'fish') {
      parts.f = S.group({ parent: g, at: [0, 0.6, 0.3] });
      const b = S.sphere(0.5, { color: K.orange, parent: parts.f }); b.scale.set(1.6, 0.9, 0.6);
      const tl = S.cone(0.4, 0.6, { color: K.orange, parent: parts.f, at: [-0.95, 0, 0] }); tl.rotation.z = Math.PI / 2;
      S.sphere(0.08, { color: INK, parent: parts.f, at: [0.5, 0.12, 0.3] });
      const b1 = S.cone(0.16, 0.3, { color: K.red, parent: parts.f, at: [0.15, -0.35, 0.3] }); b1.rotation.z = Math.PI / 2;
      const b2 = S.cone(0.16, 0.3, { color: K.red, parent: parts.f, at: [-0.15, -0.35, 0.3] }); b2.rotation.z = -Math.PI / 2;
    } else if (id === 'tub') {
      S.cyl(1.15, 0.9, 1.0, { color: '#ffffff', parent: g, at: [0, 0.5, 0] });
      S.cyl(1.05, 1.05, 0.06, { color: '#6fd0ff', parent: g, at: [0, 0.95, 0] });
      parts.steam = [0, 1, 2, 3].map((k) => S.sphere(0.28, { color: '#ffffff', parent: g, at: [-0.6 + k * 0.4, 1.3, 0] }));
    } else if (id === 'horse') {
      parts.h = S.group({ parent: g, at: [-0.6, 0, 0] });
      SB(parts.h, 1.6, 0.6, 0.6, { color: '#9a6a3a', at: [0, 1.0, 0] });
      SB(parts.h, 0.4, 0.9, 0.4, { color: '#9a6a3a', at: [0.7, 1.55, 0] }); SB(parts.h, 0.7, 0.35, 0.35, { color: '#9a6a3a', at: [0.95, 1.95, 0] });
      for (const [x, z] of [[-0.6, -0.2], [-0.6, 0.2], [0.6, -0.2], [0.6, 0.2]]) SB(parts.h, 0.18, 0.7, 0.18, { color: '#6b4a22', at: [x, 0.35, z] });
      S.cyl(0.45, 0.38, 0.8, { parent: g, at: [1.1, 0.4, 0.2], mat: S.mat('#e8fbff', { transparent: true, opacity: 0.5 }) });
      S.cyl(0.4, 0.36, 0.5, { color: '#36b6f0', parent: g, at: [1.1, 0.27, 0.2] });
    } else if (id === 'mouth') {
      parts.p = S.sphere(0.6, { color: '#c08a4a', parent: g, at: [2.6, 2.4, 0.6] }); parts.p.scale.set(1.3, 0.75, 0.9);
    } else if (id === 'mirror') {
      parts.m = S.cyl(1.5, 1.5, 0.06, { color: '#bff1ff', parent: g, at: [0, 0.05, 0.4] });
    } else if (id === 'blanket') {
      parts.b = SB(g, 3.6, 0.25, 2.4, { color: '#9aa0aa', at: [2.4, 4, 0.4] });
    } else if (id === 'lamp') {
      parts.l = S.group({ parent: g, at: [0, 1.0, 0.2] });
      S.sphere(0.55, { color: '#fff3a0', parent: parts.l, mat: S.mat('#fff3a0', { emissive: '#ffd21a' }) });
      S.cyl(0.4, 0.5, 0.4, { color: K.red, parent: parts.l, at: [0, -0.6, 0] });
    } else if (id === 'map') {
      parts.m = S.group({ parent: g, at: [0, 1.6, 0.3] });
      SB(parts.m, 2.0, 1.4, 0.06, { color: '#f3e3b8' });
      S.cyl(0.25, 0.25, 0.08, { color: '#5a4a2a', parent: parts.m, at: [0.3, 0.1, 0.03] }).rotation.x = Math.PI / 2;
    } else if (id === 'eggs') {
      parts.e = [-0.7, 0, 0.7].map((x) => { const e = S.sphere(0.3, { color: '#ffffff', parent: g, at: [x, 0.38, 0.2] }); e.scale.y = 1.3; return e; });
    } else if (id === 'potato') {
      parts.p = S.sphere(0.6, { color: '#c08a4a', parent: g, at: [0, 0.6, 0.2] }); parts.p.scale.set(1.3, 0.75, 0.9);
    }
    props[id] = { g, parts, id };
    return props[id];
  }
  const GAG_SOUND = { jar: 'duck', bananas: 'pop', sofa: 'jackInBox', fish: 'splash', mirror: 'splash', horse: 'whooshDown', tub: 'splash', blanket: 'whooshDown', barrel: 'bump', lamp: 'spark', apple: 'pop', cucumber: 'spark', map: 'place', eggs: 'duck', mouth: 'pop', potato: 'pop' };
  /** Static acts a line out word for word on the fish-box stage (≤ 3 s; any key skips). */
  /** Put an act on the stage (props, who, Static's pose); act() waits for it, preview() does not. */
  function stage(my, text, o = {}) {
    const gag = gagOf(text);
    hideProps(); wren.obj.visible = false;
    G.act = { text, props: gag.props, who: gag.who, t0: S.time, dur: o.dur || 2.6, preview: !!o.preview,
      // "Static climbs into the pickle jar", "Static sits in a steaming teacup": Static itself goes in
      staticIn: !gag.who && /\bstatic (climbs|sits|lies)\b/i.test(String(text)) && (gag.props.includes('jar') || gag.props.includes('tub')) };
    if (G.act.staticIn && props.jar && props.jar.parts.hat) props.jar.parts.hat.visible = false;
    if (gag.who === 'wren') { wren.obj.visible = true; wren.setMood(o.mood || 'happy'); }
    for (const id of gag.props) { const p = prop(id); p.g.visible = true; p.g.position.set(FB.x + (gag.who === 'wren' && id !== 'bananas' ? 1.5 : 0), FB.y + 0.1, FB.z); }
    if (gag.props.includes('jar') && !G.act.staticIn) { quill.setMood('surprised'); }
    if (gag.props.includes('jar') && props.jar.parts.hat) props.jar.parts.hat.visible = !G.act.staticIn;
    stat.hop(0.8, 320); stat.setMood('proud');
    sfx.play('staticGiggle', { gain: 0.4 });
    for (const id of gag.props) {
      const s = GAG_SOUND[id];
      if (id === 'bananas') for (let k = 0; k < 5; k++) kit.after(150 + k * 180, () => { if (ok(my)) sfx.play('pop', { gain: 0.5 }); });
      else if (s) kit.after(220, () => { if (ok(my)) sfx.play(s, { gain: 0.6 }); });
    }
    return gag;
  }
  async function act(my, text, o = {}) {
    stage(my, text, o);
    readAloud(text);
    hud.describe(text);
    // the act's words go in the caption slot under the stage (spec §3: the stage itself is wordless)
    if (text && !o.noCaption) hud.caption(text, Math.round((o.dur || 2.6) * 1000 * ts()));
    else hud.caption('', 0);
    G.skip = false;
    const t0 = kit.time, dur = rm() ? 1.4 : quick ? 1.0 : (o.dur || 2.6);
    while (ok(my) && kit.time - t0 < dur * ts()) { if (G.skip && kit.time - t0 > 0.5) break; await kit.after(50); }
    if (!ok(my)) return;
    if (!o.keep) endAct();
  }
  /** The highlighted meaning card that is Static's silly picture acts itself out on the stage (no wait, no caption):
   *  the child compares the words with the picture by watching. Only the silly card acts: a moving card is never the
   *  real meaning, and the real meaning is never singled out by stillness alone (the near miss stays still too). */
  function previewCard() {
    const d = dOf();
    if (G.phase !== 'pick' || G.cardKind !== 'means' || !d.means) { if (G.act && G.act.preview) endAct(); return; }
    if (G.light === d.means.silly && !G.gone.has(G.light)) stage(run, (d.staticDoes || {})[d.answer] || fallbackAct(d.answer, d), { preview: true, dur: 2.4 });
    else if (G.act && G.act.preview) endAct();
  }
  function endAct() { hideProps(); wren.obj.visible = false; G.act = null; stat.setMood('happy'); quill.setMood('happy'); }
  function hideProps() { for (const p of Object.values(props)) p.g.visible = false; }
  function stepAct(t) {
    const a = G.act; if (!a) return;
    const k = t - a.t0;
    const still = rm();
    for (const id of a.props) {
      const p = props[id]; if (!p) continue; const P = p.parts;
      if (id === 'jar' && P.hat) P.hat.rotation.z = still ? 0 : Math.sin(k * 9) * 0.25;
      if (id === 'bananas') P.b.forEach((m, j) => { const ph = (k * 1.1 + j * 0.37) % 1; m.position.set(-1.4 + (j % 4) * 0.95 + (j > 3 ? 0.45 : 0), still ? 0.3 + j * 0.2 : 5 - ph * 4.6, 0.3 + (j % 2) * 0.4); m.rotation.z = j + k * 3; });
      if (id === 'cucumber') P.frost.forEach((s, j) => { s.position.y = 2.2 + Math.sin(k * 4 + j) * 0.3; });
      if (id === 'apple' && P.a) P.a.position.y = 2.4 + (still ? 0 : Math.abs(Math.sin(k * 5)) * 0.5);
      if (id === 'barrel' && P.a) P.a.position.y = Math.max(1.6, 3.4 - k * 2.4);
      if (id === 'sofa' && P.p) P.p.position.y = 1.15 + (still ? 0 : Math.max(0, Math.sin(k * 6)) * 0.15);
      if (id === 'fish' && P.f) { P.f.rotation.z = still ? 0 : Math.sin(k * 10) * 0.6; P.f.position.y = 0.6 + (still ? 0 : Math.abs(Math.sin(k * 5)) * 0.8); }
      if (id === 'tub') P.steam.forEach((s, j) => { const ph = (k * 0.8 + j * 0.25) % 1; s.position.y = 1.2 + ph * 1.6; s.scale.setScalar(0.6 + ph); });
      if (id === 'horse' && P.h) P.h.rotation.y = Math.min(Math.PI, Math.max(0, (k - 0.8) * 3));
      if (id === 'mouth' && P.p) P.p.scale.set(1.3 * (1 + Math.min(1, k) * 0.6), 0.75 * (1 + Math.min(1, k) * 0.6), 0.9);
      if (id === 'blanket' && P.b) { P.b.position.y = Math.max((ST.h * 0.55 - FB.y) / PS, 4 - k * 4); P.b.position.x = (ST.x - FB.x) / PS; P.b.rotation.z = still ? 0 : Math.sin(k * 30) * 0.03; }
      if (id === 'lamp' && P.l) { P.l.position.x = still ? 0 : Math.sin(k * 5) * 1.0; P.l.position.y = 1.0 + (still ? 0 : Math.abs(Math.cos(k * 5)) * 1.2); }
      if (id === 'map' && P.m) P.m.rotation.y = still ? 0 : Math.sin(k * 2) * 0.4;
      if (id === 'eggs') P.e.forEach((e, j) => { e.rotation.z = still ? 0 : Math.sin(k * 12 + j) * 0.35; });
      if (id === 'potato' && P.p) P.p.position.y = 0.6 + (still ? 0 : Math.abs(Math.sin(k * 7)) * 0.9);
    }
    // the mirror: Static leans over and falls in (a splash)
    if (a.props.includes('mirror')) {
      if (k > 1.0 && !a.splashed) { a.splashed = true; S.burst([FB.x, 0.6, FB.z + 0.4], { count: 18, up: 6, speed: 5, colors: ['#bff1ff', '#39c8ff', '#ffffff'] }); }
    }
  }

  // ── DOM: the story card on the line, the string of sold cards, the row of three cards, the wall, two balloons ──
  const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; };
  const top = mk('dm-top');
  const stringEl = mk('dm-string is-empty');
  const storyEl = mk('dm-story'); storyEl.hidden = true;
  const rowEl = mk('dm-row');
  top.append(stringEl, storyEl, rowEl);
  const wallEl = mk('dm-wall'); wallEl.hidden = true;
  const askEl = mk('dm-ask'); askEl.hidden = true;
  const TAIL = '<svg class="dm-bal__tail" aria-hidden="true"><path d=""/></svg>';
  const qBal = mk('dm-bal is-quill', `<span class="dm-bal__t"></span>${TAIL}`);
  const sBal = mk('dm-bal is-static', `<span class="dm-bal__t"></span>${TAIL}`);
  qBal.style.display = 'none'; sBal.style.display = 'none';
  S.view.append(top, wallEl, askEl, qBal, sBal);
  const QHEAD = () => [QUILL_AT[0] + 0.3, QUILL_AT[1] + QUILL_H * 0.82, QUILL_AT[2]];
  const SHEAD = () => [stat.obj.position.x - 0.3, ST.y + ST.h * 0.8, ST.z];
  /** A talk balloon beside its speaker's head, in the air over the counter, below the card row; its tail is drawn to the head. */
  function placeBalloon(el, head) {
    if (el.style.display === 'none') return;
    const vw = S.view.clientWidth, vh = S.view.clientHeight, p = S.project(head);
    const maxW = Math.round(clamp(vw * 0.3, 250, 380));
    if (el._bw !== maxW) { el._bw = maxW; el.style.setProperty('--bw', `${maxW}px`); }
    const bw = el.offsetWidth, bh = el.offsetHeight;
    const floor = top.offsetTop + top.offsetHeight + 12;
    let left = el === qBal ? p.x + 40 : p.x - 40 - bw;
    left = Math.round(clamp(left, 8, vw - bw - 8));
    const tp = Math.round(clamp(Math.max(floor, p.y - bh * 0.75), 6, vh - bh - 6));
    const tx = Math.round(p.x - left), ty = Math.round(p.y - tp);
    const key = `${left},${tp},${tx},${ty},${bw},${bh}`;
    if (el._k === key) return;
    el._k = key;
    el.style.left = `${left}px`; el.style.top = `${tp}px`;
    let d;
    if (tx < 14) { const by = clamp(ty, 22, bh - 16); d = `M8 ${by - 16}L${tx} ${ty}L8 ${by + 2}`; }
    else if (tx > bw - 14) { const by = clamp(ty, 22, bh - 16); d = `M${bw - 8} ${by - 16}L${tx} ${ty}L${bw - 8} ${by + 2}`; }
    else { const bx = clamp(tx, 26, bw - 26); d = ty > bh ? `M${bx - 12} ${bh - 6}L${tx} ${ty}L${bx + 12} ${bh - 6}` : `M${bx - 12} 6L${tx} ${Math.min(-10, ty)}L${bx + 12} 6`; }
    const svg = el.querySelector('.dm-bal__tail');
    if (svg) { svg.setAttribute('width', Math.max(bw, tx + 4)); svg.setAttribute('height', Math.max(bh + 4, ty + 6)); svg.firstChild.setAttribute('d', d); }
  }
  const popBal = (el) => { if (rm()) return; el.classList.remove('is-in'); void el.offsetWidth; el.classList.add('is-in'); };
  function balloon(who, text, ms = 0, hold = false) {
    const el = who === 'quill' ? qBal : sBal, head = who === 'quill' ? QHEAD : SHEAD;
    const t = lean(text);
    if (!t) { S.voice.hide(who); if (!LEAN) el.style.display = 'none'; return; }
    const rec = { on: () => { el.querySelector('.dm-bal__t').textContent = t; el.style.display = ''; el._k = null; placeBalloon(el, head()); popBal(el); }, off: () => { el.style.display = 'none'; }, hold };
    if (!LEAN) { (who === 'quill' ? sBal : qBal).style.display = 'none'; }
    S.voice.say(who, rec, ms);
    hud.describe(text); G.lastSay = text;
    readAloud(text);
  }
  function say(text, mood, ms = 0, hold = false) { balloon('quill', text, ms, hold); if (mood) quill.setMood(mood); }
  const staticSay = (text, ms = 3200) => balloon('static', text, ms);
  const quiet = () => { S.voice.clear(); qBal.style.display = 'none'; sBal.style.display = 'none'; };
  const cap = (id, ms = 1100) => { if (caps[id]) hud.caption(caps[id], ms); };
  function ask(text) {
    if (LEAN) S.instruct(text || '', { read: () => readAloud(storyEl.hidden ? text : storyEl.textContent) });
    else { askEl.textContent = text || ''; askEl.hidden = !text; }
  }

  // story card
  function storyHtml(d, wordsIn, fresh) {
    const s = esc(d.story || d.line || '');
    const gap = wordsIn == null ? '<span class="dm-gap"></span>' : `<span class="dm-gap is-full${fresh ? ' is-in' : ''}">${esc(wordsIn)}</span>`;
    return s.replace('___', gap);
  }
  function setStory(html, o = {}) {
    if (html == null) { storyEl.hidden = true; storyEl.innerHTML = ''; return; }
    storyEl.className = 'dm-story' + (o.cls ? ' ' + o.cls : '');
    storyEl.innerHTML = html;
    storyEl.hidden = false;
    if (o.swing && !rm()) { void storyEl.offsetWidth; storyEl.classList.add('is-in'); }
  }
  // the row of three cards (tags, meanings, choices, proof lines); the only place choices ever appear
  function setRow(list, o = {}) {
    G.cards = list.map((c) => (typeof c === 'string' ? { text: c } : c));
    rowEl.innerHTML = '';
    G.cards.forEach((c, k) => {
      const el = mk('dm-card' + (o.cls ? ' ' + o.cls : ''));
      if (c.thing) { el.dataset.thing = c.thing; el.style.setProperty('--c', COLOR[c.thing]); el.textContent = c.text; el.setAttribute('aria-label', `${NAMES[c.thing]}: ${c.text}`); }
      else if (c.n) el.innerHTML = `<b>LINE ${c.n}</b>${esc(c.text)}`;
      else el.textContent = c.text;
      if (o.drop && !rm()) { el.classList.add('is-in'); el.style.animationDelay = `${k * 0.12}s`; }
      rowEl.appendChild(el);
    });
  }
  const cardEl = (k) => rowEl.children[k] || null;
  function markLight() {
    for (let k = 0; k < rowEl.children.length; k++) rowEl.children[k].classList.toggle('is-sel', G.phase === 'pick' && k === G.light);
  }
  function wob(k) { const el = cardEl(k); if (!el || rm()) return; el.classList.remove('is-wob'); void el.offsetWidth; el.classList.add('is-wob'); }
  // string of sold cards (and the finale's five gap chips)
  function renderString(fresh) {
    stringEl.innerHTML = '';
    const script = G.phase !== 'boot' && it0().type === 'script';
    if (script) for (let k = 0; k < 5; k++) { const c = mk('dm-flag is-chip' + (k < G.chips ? ' is-on' : '')); c.textContent = String(k + 1); if (fresh && k === G.chips - 1 && !rm()) c.classList.add('is-in'); stringEl.appendChild(c); }
    else {
      // each sold saying is a small paper card on the string with its thing's dot (the words are on the cards it came from)
      const sold = G.sold.slice(-12);
      for (const [k, id] of sold.entries()) {
        const s = sayings[id] || {};
        const f = mk('dm-flag is-dot'); f.style.setProperty('--c', COLOR[s.thing] || K.banana); f.title = s.text || id; f.setAttribute('aria-label', s.text || id);
        f.innerHTML = '<i></i>';
        if (fresh && k === sold.length - 1 && !rm()) f.classList.add('is-in');
        stringEl.appendChild(f);
      }
    }
    stringEl.classList.toggle('is-empty', !stringEl.children.length);
  }

  // ── sound helpers ──
  const sPlace = () => { for (let k = 0; k < 3; k++) kit.after(k * 120, () => { if (alive) sfx.play('place', { gain: 0.5 }); }); };

  // ── flow ──
  const playList = (lv) => lv.items.filter((d) => !d.spicy && (playAll || !d.extra));
  function slots() {
    let scored = 0, clue = 0;
    levels.forEach((lv, i) => {
      if (i < G.startLi) return;
      for (const d of playList(lv)) {
        if (!d.scored) continue;
        if (d.type === 'script') scored += (d.repairs || []).length; else scored++;
        if (d.starThree) clue++;
      }
    });
    return { scored: Math.max(1, scored), clue };
  }
  function counters() {
    S.hud.set('sold', String(G.sold.length));
    S.hud.set('first', G.log.filter((r) => r.first).length);
  }
  function start() {
    const my = ++run;
    hud.level(0, 0);
    if (isRemix) return remixStart(my);
    if (ctx.level > 1) {
      G.li = Math.min(levels.length - 1, Math.max(0, (ctx.level || 1) - 1)); G.toyDone = true; G.startLi = G.li;
      const saved = sget('mySayings', []);
      if (Array.isArray(saved)) G.sold = saved.filter((x) => sayings[x]).slice(-12);      // DR-26: the string is restored
    }
    renderString(); counters();
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.li];
    G.ii = 0; G.list = playList(lv);
    hud.title(`${qTitle} · ${lv.name}`);
    const first = G.list[0];
    if (first && first.type === 'toy' && !G.toyDone) { hud.level(0, 0); return itemStart(my); }
    hud.level(G.li + 1, levels.length);
    G.phase = 'card'; setRail(); resetUI();
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || ''],
      keys: [{ key: 'space', label: 'GO', primary: true }] });
    if (!ok(my)) return;
    if (G.list[0] && G.list[0].type === 'toy') G.ii = 1;
    itemStart(my);
  }
  function resetUI() {
    quiet(); endAct(); setRow([]); G.gapWords = null; G.tried = null; G.gone = new Set();
    for (const t of THINGS) setOpen(t, true, false);
    wallEl.hidden = true; top.style.visibility = '';
    if (LEAN) S.progress(null);
  }
  async function itemStart(my) {
    const def = G.list[G.ii];
    if (!def) return levelDone(my);
    const it = Object.assign({}, def, { li: G.li, ii: G.ii, id: def.id || `${G.li + 1}.${G.ii + 1}` });
    G.item = it; G.rep = null;
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.misses = 0; G.queue = []; G.busy = false; G.firstWrong = false; G.usedHint = false; G.closedSaid = false;
    G.noHints = !!G.noHintsNext; G.noHintsNext = false;
    S.notYet.reset();
    resetUI();
    if (it.type === 'toy') return toyStart(my);
    if (it.type === 'fit') return fitStart(my, it);
    if (it.type === 'script') { G.repair = 0; G.chips = 0; renderString(); return repairStart(my); }
    if (it.type === 'clue' && it.readFirst) return wallStart(my);
    return choiceItem(my);
  }

  // ── fit: read, try, choose, watch, mean, sell ──
  async function fitStart(my, d) {
    G.cardKind = null;
    G.phase = 'read'; G.busy = true; G.open = Object.assign({}, d.open || {}); G.tried = null; G.gapWords = null;
    setStory(storyHtml(d, null), { swing: true }); sfx.play('cardOpen', { gain: 0.6 });
    setRow([]);
    for (const t of THINGS) setOpen(t, d.open && d.open[t] != null, true);
    ask(it0().type === 'script' ? L('scriptAsk') : L('fitAsk'));
    if (LEAN && it0().type === 'script') S.progress(`Gap ${G.repair + 1} of 5`);
    if (it0().guided && it0().prompt && G.rep == null) say(it0().prompt, 'happy', 5000);
    hud.describe(fill(d.story || d.line, '___'));
    readAloud(fill(d.story || d.line, '___'));
    setRail();
    await wait(1500);
    if (!ok(my)) return;
    setRow(openThings(d).map((t) => ({ thing: t, text: d.open[t] })), { drop: true });
    sPlace(); cap('touch', 900);
    G.phase = 'counter'; G.phaseAt = performance.now(); G.busy = false; G.idle = 0;
    setRail(); flushQueue();
  }
  function onThing(my, t) {
    const d = dOf();
    const st = touch({ phase: G.phase, tried: G.tried, phaseAt: G.phaseAt }, t, d, performance.now());
    if (st.result === 'deaf') return;
    if (st.result === 'closed') {
      sfx.play('bump', { gain: 0.6 }); cap('closed', 900);
      const r = things[t]; if (r && !rm()) { r.wob = 1; }
      if (!G.closedSaid) { G.closedSaid = true; say(L('closed'), 'puzzled', 3000); }
      return;
    }
    if (st.result === 'tried') {
      G.tried = t; G.phase = 'tried'; G.gapWords = d.open[t];
      setStory(storyHtml(d, d.open[t], true));
      for (const el of rowEl.children) el.classList.toggle('is-lit', el.dataset.thing === t);
      hopThing(t); sfx.play('snap', { gain: 0.7 }); cap('tried', 900);
      ask(L('triedAsk', { name: NAMES[t] }));
      readAloud(fill(d.story || d.line, d.open[t]));
      hud.describe(fill(d.story || d.line, d.open[t]));
      setRail();
      return;
    }
    if (st.result === 'chosen') return chosen(my, t);
  }
  async function chosen(my, t) {
    const d = dOf(), it = it0();
    G.phase = 'act'; G.busy = true; G.phaseAt = performance.now(); setRail(); quiet();
    sfx.play('menuSelect', { gain: 0.6 }); cap('chosen', 900); hopThing(t);
    for (const el of rowEl.children) { el.classList.toggle('is-lit', el.dataset.thing === t); if (el.dataset.thing === t) el.classList.add('is-right'); }
    ask(L('actAsk'));
    const line = (d.staticDoes || {})[t] || ((sayings[d.saying] || {}).thing === t ? `Static acts it out: ${(sayings[d.saying] || {}).picture || ''}.` : '');
    const right = judgeFit(d, t) === 'right';
    await act(my, line || fallbackAct(t, d), { mood: right ? 'happy' : 'happy' });
    if (!ok(my)) return;
    if (right) {
      if (d.means) return meansStart(my);
      return sold(my);
    }
    // the saying is acted out anyway, inside the story: then the story's subject is asked about
    G.firstWrong = true; G.misses++;
    sfx.play('notYet', { gain: 0.6 }); quill.setMood('puzzled');
    const who = subject(d.story || d.line || '');
    say(L('fitOff', { who }), 'puzzled', 4500);
    G.tried = null; G.gapWords = null;
    setStory(storyHtml(d, null));
    for (const el of rowEl.children) el.classList.remove('is-lit', 'is-right');
    G.phase = 'counter'; G.phaseAt = performance.now(); G.busy = false; G.idle = 0;
    ask(it.type === 'script' ? L('scriptAsk') : L('fitAsk'));
    if (G.misses >= 2) autoHint();
    setRail(); flushQueue();
  }
  /** A script gap has no staticDoes: Static acts the words of the chosen saying. */
  function fallbackAct(t, d) {
    const w = String((d.open || {})[t] || '');
    const id = Object.keys(sayings).find((k) => sayings[k].thing === t && w.toLowerCase().includes(String(sayings[k].text).toLowerCase().replace(/[.!]$/, '').split(' ').slice(-2).join(' ')));
    const pic = id ? sayings[id].picture : NAMES[t];
    return `Static acts it out, word for word: ${pic}.`;
  }
  function meansStart(my) {
    const d = dOf();
    G.phase = 'pick'; G.cardKind = 'means'; G.light = 0; G.gone = new Set();
    setRow(d.means.choices, { drop: true }); sfx.play('cardOpen', { gain: 0.5 });
    const s = String((sayings[d.saying] || {}).text || d.open[d.answer] || '').replace(/[.!]$/, '');
    ask(words(s) <= 5 ? L('meansAsk', { s }) : (sayings[d.saying] || {}).kind === 'adage' ? L('adageAskLong') : L('meansAskLong'));
    hud.caption('', 0);
    G.phaseAt = performance.now(); G.busy = false; G.idle = 0; G.rung = Math.min(G.rung, 0);
    markLight(); setRail(); readCard(); previewCard();
    void my;
    flushQueue();
  }

  // ── choice items: card, clue, adage, proof ──
  function choiceItem(my) {
    const it = it0();
    G.cardKind = it.type;
    if (it.type === 'adage') {
      setStory(esc(it.saying), { cls: 'is-sign', swing: true }); sfx.play('cardOpen', { gain: 0.6 });
    } else if (it.type === 'clue') {
      const t = texts[it.text] || { lines: [] };
      setStory(windowLines(t, it.line).map((l) => `<div class="dm-wl${l.n === it.line ? ' is-ask' : ''}" data-n="${l.n}"><b>${l.n}</b><span>${l.n === it.line && l.saying ? underline(esc(l.t), (sayings[l.saying] || {}).text) : esc(l.t)}</span></div>`).join(''), { cls: 'is-window', swing: true });
    } else if (it.text) {
      setStory(figure(esc(it.text), it.kind), { swing: true }); sfx.play('cardOpen', { gain: 0.6 });
    } else setStory(null);
    ask(it.ask || '');
    readAloud(it.text ? `${it.text} ${it.ask || ''}` : it.ask);
    hud.describe(`${it.text || it.saying || ''} ${it.ask || ''}`);
    if (it.staticDoes) return actThenCards(my, it);
    return cardsUp(my, it.choices);
  }
  async function actThenCards(my, it) {
    G.phase = 'act'; G.busy = true; setRail();
    await wait(900);
    if (!ok(my)) return;
    await act(my, it.staticDoes, { dur: 2.6 });
    if (!ok(my)) return;
    cardsUp(my, it.choices);
  }
  function cardsUp(my, list, o = {}) {
    G.phase = 'pick'; G.light = 0; G.gone = new Set();
    setRow(list, { drop: true, cls: o.cls });
    sPlace();
    G.phaseAt = performance.now(); G.busy = false; G.idle = 0;
    markLight(); setRail(); readCard();
    void my;
    flushQueue();
  }
  function readCard() { const c = G.cards[G.light]; if (c) { hud.describe(c.text); readAloud(c.n ? `Line ${c.n}. ${c.text}` : c.text); } }
  function moveLight(dir) {
    const n = G.cards.length; if (!n) return;
    for (let k = 0; k < n; k++) { G.light = (G.light + dir + n) % n; if (!G.gone.has(G.light)) break; }
    sfx.play('menuMove', { i: G.light + 1 });
    markLight(); readCard(); previewCard();
  }
  async function pick(my) {
    const it = it0(), d = dOf(), k = G.light;
    if (G.gone.has(k)) return;
    if (performance.now() - G.phaseAt < 400) return;
    G.busy = true; setRail();
    const kind = G.cardKind;
    let res;
    if (kind === 'means') res = judgeMeans(d, k);
    else if (kind === 'proof') res = judgeProof(it, G.cards[k].n);
    else res = judgeCard(it, k);
    if (res === 'right') {
      sfx.play('good'); const el = cardEl(k); if (el) el.classList.add('is-right');
      if (kind === 'means') return sold(my, k);
      if (kind === 'proof') { cap('glow', 900); return finishItem(my, it.after); }
      if (it.type === 'clue' && it.proof) {
        G.cardKind = 'proof'; await wait(700); if (!ok(my)) return;
        const t = texts[it.text] || { lines: [] };
        ask(it.proof.ask);
        return cardsUp(my, it.proof.lines.map((n) => ({ n, text: (t.lines.find((l) => l.n === n) || {}).t || '' })), { cls: 'is-line' });
      }
      if (it.type === 'adage' && it.means) {
        sfx.play('seesaw', { gain: 0.6 }); kit.after(250, () => { if (ok(my)) sfx.play('place'); });
        storyEl.classList.remove('is-flip'); void storyEl.offsetWidth; if (!rm()) storyEl.classList.add('is-flip');
        kit.after(rm() ? 0 : 250, () => { if (ok(my)) storyEl.textContent = it.means; });
      }
      return finishItem(my, it.after);
    }
    // not yet: the world reacts, then one balloon; the cards stay
    G.firstWrong = true; G.misses++;
    sfx.play('notYet', { gain: 0.6 }); wob(k); quill.setMood('puzzled');
    S.hintKey(true);
    const chosenText = (G.cards[k] || {}).text || '';
    let line, gagText = null;
    if (kind === 'means') {
      if (res === 'silly') { gagText = (d.staticDoes || {})[d.answer] || fallbackAct(d.answer, d); line = L('meansSilly', { thing: NAMES[(sayings[d.saying] || {}).thing || d.answer] }); }
      else { line = L('meansOff'); glowStory(); }
    } else if (kind === 'proof') line = L('proofOff');
    else if (it.type === 'clue') { line = L('clueOff'); glowLines([it.line - 1, it.line + 1]); }
    else if (it.type === 'adage') { line = L('adageOff'); gagText = chosenText; }
    else if (it.kind === 'which') { line = L('kindOff'); gagText = chosenText; }
    else if (it.text) { line = L('cardOff'); gagText = chosenText; }
    else { line = L('literalOff'); gagText = chosenText; }
    if (gagText && (res === 'silly' || gagOf(gagText).props.length)) {
      // the world acts the choice out, word for word (the silly picture is brought to life once more)
      G.phase = 'act'; setRail();
      await act(my, gagText, { dur: res === 'silly' ? 2.0 : 1.8 });
      if (!ok(my)) return;
    }
    say(line, 'puzzled', 4500);
    G.phase = 'pick'; G.busy = false; G.phaseAt = performance.now(); G.idle = 0;
    markLight(); setRail();
    if (G.misses >= 2) autoHint();
    flushQueue();
  }
  function glowStory() {
    const d = dOf();
    const s = (sayings[d.saying] || {});
    void s;
    // the words around the gap glow one after another (spec §6.3)
    const html = storyEl.innerHTML;
    const parts = html.split(/(<span class="dm-gap[^>]*>.*?<\/span>)/);
    if (parts.length < 2) return;
    const glowIt = (t) => t.replace(/\b([A-Za-z']{4,})\b/g, '<span class="dm-glowword">$1</span>');
    storyEl.innerHTML = glowIt(parts[0]) + parts.slice(1, -1).join('') + parts[parts.length - 1];
    sfx.play('spark', { gain: 0.4 }); kit.after(200, () => sfx.play('spark', { gain: 0.4 })); kit.after(400, () => sfx.play('spark', { gain: 0.4 }));
    cap('glow', 900);
    kit.after(2600, () => { if (alive && storyEl.innerHTML.includes('dm-glowword')) storyEl.querySelectorAll('.dm-glowword').forEach((e) => e.replaceWith(e.textContent)); });
  }
  function glowLines(ns) {
    for (const el of storyEl.querySelectorAll('.dm-wl')) el.classList.toggle('is-glow', ns.includes(Number(el.dataset.n)));
    cap('glow', 900); sfx.play('spark', { gain: 0.4 });
    kit.after(3000, () => { if (alive) storyEl.querySelectorAll('.dm-wl.is-glow').forEach((e) => e.classList.remove('is-glow')); });
  }

  // ── sold: the card flies up to the string ──
  async function sold(my, k = -1) {
    const it = it0(), d = dOf();
    G.phase = 'won'; G.busy = true; setRail();
    record(!G.firstWrong);
    const el = k >= 0 ? cardEl(k) : null;
    if (el) { const st = mk('dm-stamp', 'SOLD'); el.appendChild(st); }
    sfx.play('bell'); kit.after(300, () => { if (ok(my)) sfx.play('whooshUp', { gain: 0.6 }); }); cap('sold', 1000);
    stat.hop(1.0, 380); quill.setMood('proud');
    S.burst([FB.x - 2, 5, 1], { count: 16, up: 7, speed: 6, colors: [K.banana, K.white, K.limeHi] });
    // the gap keeps the right saying; the story card now reads whole
    setStory(storyHtml(d, d.open[d.answer]));
    await wait(650);
    if (!ok(my)) return;
    if (el && !rm()) el.classList.add('is-sold');
    if (d.saying && !G.sold.includes(d.saying)) G.sold.push(d.saying); else if (d.saying) { G.sold = G.sold.filter((x) => x !== d.saying).concat(d.saying); }
    if (!isRemix) sset('mySayings', G.sold.slice(-12));
    if (it.type === 'script') G.chips = G.repair + 1;
    renderString(true); counters(); cap('card', 900);
    await wait(500);
    if (!ok(my)) return;
    if (it.type === 'script') return repairDone(my);
    if (d.sayIt) return sayItStart(my, d);
    return finishItem(my, it.after, false);
  }
  function sayItStart(my, d) {
    const it = it0();
    setStory(esc(it.after || ''), { cls: 'is-after' });
    setRow([]);
    G.phase = 'sayIt'; G.busy = false; G.phaseAt = performance.now(); G.idle = 0;
    say(d.sayIt, 'happy', 0, true);
    ask(L('sayItAsk'));
    setRail();
    void my;
  }
  function record(first, o = {}) {
    const it = it0();
    if (isRemix || !it.scored) return;
    const star = o.star3 != null ? o.star3 : it.starThree;
    G.log.push({ li: G.li, id: o.id || (G.rep ? `${it.id}.g${G.repair + 1}` : it.id), first: !!first, star3: star ? !!(first && !G.usedHint) : null });
    counters();
  }
  async function finishItem(my, text, rec = true) {
    if (rec) record(!G.firstWrong);
    G.phase = 'won'; G.busy = true; setRail();
    quill.setMood('proud'); stat.setMood('happy');
    if (rec) { sfx.play('bell', { gain: 0.6 }); cap('sold', 900); S.burst([0, 5, 1], { count: 12, up: 6, speed: 5, colors: [K.banana, K.white, K.limeHi] }); }
    quiet();
    // the lesson line goes on the story card; only the right card stays in the row
    for (const el of Array.from(rowEl.children)) if (!el.classList.contains('is-right')) el.remove();
    if (text) { setStory(esc(text), { cls: 'is-after' }); hud.describe(text); readAloud(text); }
    const long = rm() || quick ? 900 : Math.min(3600, 1400 + String(text || '').length * 22);
    G.skip = false;
    const t0 = kit.time;
    while (ok(my) && kit.time - t0 < long / 1000 * ts()) { if (G.skip && kit.time - t0 > 0.8) break; await kit.after(60); }
    if (!ok(my)) return;
    G.busy = false;
    nextItem(my);
  }
  function nextItem(my) {
    G.ii++;
    if (G.afterSpicy) { G.afterSpicy = false; return restart(my); }
    if (G.ii < G.list.length) return itemStart(my);
    return levelDone(my);
  }
  async function levelDone(my) {
    ctx.progress((G.li + 1) / levels.length, `level ${G.li + 1} done`);
    const lv = levels[G.li];
    const rs = G.log.filter((r) => r.li === G.li);
    const firsts = rs.filter((r) => r.first).length;
    const stars = !rs.length ? 3 : firsts === rs.length ? 3 : firsts * 2 >= rs.length ? 2 : 1;
    G.phase = 'card'; setRail(); resetUI(); setStory(null); ask('');
    S.bump(3); stat.hop(1.0, 400); stat.setMood('proud');
    S.burst([0, 6, 1], { count: 30, up: 9, speed: 8, colors: [K.banana, K.white, K.limeHi, K.bananaHi] });
    await kit.after(rm() ? 200 : 600);
    if (!ok(my)) return;
    if (G.li + 1 < levels.length) {
      await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: lv.name, stars: [stars, 3],
        lines: [!LEAN && rs.length ? { text: `First try: ${firsts} of ${rs.length}.`, small: true } : null],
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
    const clueClean = G.log.filter((r) => r.star3).length;
    const stars = starsFor({ firstTry, scored: sl.scored, clueClean, clueSlots: sl.clue }, C.stars || {});
    G.phase = 'done'; setRail(); resetUI();
    quill.setMood('proud');
    await kit.after(rm() ? 300 : 600);
    if (!ok(my)) return;
    if (!G.completed) {
      G.completed = true;
      sset('mySayings', G.sold.slice(-12));
      ctx.complete({ stars, score: firstTry, data: { sold: G.sold.slice(), firstTry, clues: clueClean, log: G.log.map((r) => ({ id: r.id, first: r.first })) } });
    }
    const need = Math.ceil((15 / 20) * sl.scored);
    const next = stars < 2 ? `More stars: ${need} first tries (you had ${firstTry}).` : stars < 3 ? 'Three stars: both story clues with no hint.' : 'Silly picture, real meaning, when to say it.';
    // lean: a card says at most two short things (docs/design/12): one story beat, then the next star
    const leanNext = stars < 2 ? `Next star: ${need} first tries.` : stars < 3 ? 'Next star: both story clues, no hint.' : null;
    await kit.cards.finish({ stars, score: firstTry, title: 'On the air!', lines: LEAN ? [C.doneShort || 'Static leaves the pickle jar alone, at last.', leanNext].filter(Boolean) : [C.done || FALLBACK.done, next] });
    if (!ok(my)) return;
    const spicy = levels.flatMap((lv, li) => lv.items.map((d) => ({ d, li }))).find((x) => x.d.spicy);
    if (spicy && !G.spicyDone) {
      G.phase = 'card';
      const k = await S.card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY!', title: 'One more picture', lines: [spicy.d.story || ''],
        keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'right', label: 'PLAY AGAIN' }] });
      if (!ok(my)) return;
      if (k === 'space') { G.spicyDone = true; G.li = spicy.li; G.list = [spicy.d]; G.ii = 0; G.afterSpicy = true; return itemStart(my); }
    }
    restart(my);
  }
  function restart(my) {
    G.li = 0; G.toyDone = true; G.log = []; G.startLi = 0; G.sold = []; G.onAir = false; onAirEl.classList.remove('is-on'); onAirPin.show(false); boat.visible = false;
    counters(); renderString(); levelStart(my);
  }

  // ── toy: all six things are for sale; nothing is judged ──
  function toyStart(my) {
    G.phase = 'toy'; G.toyT = 0; G.toyPresses = 0; G.toySeen = new Set();
    hud.title(`${qTitle} · free play`);
    setStory(null); setRow([]);
    for (const t of THINGS) setOpen(t, true, true);
    ask(L('toyAsk'));
    setRail();
    void my;
  }
  const firstSaying = (t) => Object.keys(sayings).find((k) => sayings[k].thing === t);
  /** Free play: each thing's silly picture is the word-for-word act of the first story where it is the answer. */
  function toyAct(t) {
    for (const lv of levels) for (const d of lv.items || []) if (d.type === 'fit' && d.answer === t && d.staticDoes && d.staticDoes[t]) return d.staticDoes[t];
    const s = sayings[firstSaying(t)] || {};
    return s.picture || NAMES[t];
  }
  async function toyTouch(my, t) {
    if (G.busy) return;
    G.toyPresses++; G.toySeen.add(t); G.busy = true; setRail();
    const id = firstSaying(t), s = sayings[id] || {};
    hopThing(t); sfx.play('snap', { gain: 0.6 }); cap('touch', 800);
    setRow([{ thing: t, text: String(s.text || NAMES[t]).replace(/\.$/, '') }], { drop: true });
    readAloud(s.text);
    await act(my, toyAct(t), { dur: 2.2, noCaption: true });
    if (!ok(my)) return;
    G.busy = false; setRail(); flushQueue();
  }
  async function endToy() {
    const my = run;
    G.phase = 'card'; G.toyDone = true; G.busy = true; setRail();
    setRow([]);
    say(it0().after || L('toyEnd'), 'proud', 0);
    await wait(2600);
    if (!ok(my)) return;
    quiet(); G.busy = false;
    hud.title(`${qTitle} · ${levels[G.li].name}`); hud.level(G.li + 1, levels.length);
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: levels[G.li].name, lines: [levels[G.li].newIdea || ''],
      keys: [{ key: 'space', label: 'GO', primary: true }] });
    if (!ok(my)) return;
    G.ii++;
    itemStart(my);
  }

  // ── level 4's story wall: read it out loud, three lines at a time ──
  function wallStart(my) {
    const it = it0(), t = texts[it.text] || { title: '', lines: [] };
    G.phase = 'wall'; G.wallI = 0;
    top.style.visibility = 'hidden';
    wallEl.innerHTML = `<h3>${esc(t.title || '')}</h3>` + t.lines.map((l) => `<div class="dm-wl" data-n="${l.n}"><b>${l.n}</b><span>${esc(l.t)}</span></div>`).join('');
    wallEl.hidden = false;
    G.wallMax = Math.max(0, Math.ceil(t.lines.length / 3) - 1);
    wallLight();
    ask(L('wallAsk'));
    setRail();
    void my;
  }
  function wallLight() {
    const els = wallEl.querySelectorAll('.dm-wl');
    els.forEach((el, k) => el.classList.toggle('is-lit', Math.floor(k / 3) === G.wallI));
    const t = Array.from(els).filter((el, k) => Math.floor(k / 3) === G.wallI).map((el) => el.querySelector('span').textContent).join(' ');
    hud.describe(t);
  }
  function wallMove(dir) {
    const n = Math.max(0, Math.min(G.wallMax, G.wallI + dir));
    if (n === G.wallI) { sfx.play('bump', { gain: 0.4 }); return; }
    G.wallI = n; sfx.play('tick'); wallLight(); setRail();
    if (kit.settings && kit.settings.readAloud) readAloud(wallEl.querySelectorAll('.dm-wl.is-lit').length ? Array.from(wallEl.querySelectorAll('.dm-wl.is-lit span')).map((e) => e.textContent).join(' ') : '');
  }
  function wallDone() {
    if (G.wallI < G.wallMax) { sfx.play('bump', { gain: 0.4 }); return; }
    const my = run;
    wallEl.hidden = true; top.style.visibility = '';
    quiet(); sfx.play('cardClose', { gain: 0.5 });
    choiceItem(my);
  }

  // ── finale: five gaps in Quill's script, then on the air ──
  function repairStart(my) {
    const it = it0(), rep = (it.repairs || [])[G.repair];
    if (!rep) return onAir(my);
    G.rep = Object.assign({}, rep, { story: rep.line });
    G.firstWrong = false; G.misses = 0; G.rung = 0; G.usedHint = false; G.closedSaid = false;
    sfx.play('count', { i: G.repair + 1, gain: 0.5 });
    renderString();
    fitStart(my, G.rep);
  }
  async function repairDone(my) {
    await wait(700);
    if (!ok(my)) return;
    G.repair++;
    setRow([]);
    repairStart(my);
  }
  async function onAir(my) {
    const it = it0();
    G.phase = 'onair'; G.busy = true; setRail(); setRow([]); G.rep = null;
    ask(L('onAirAsk'));
    if (LEAN) S.progress(null);
    boat.visible = true; onAirPin.show(true); onAirEl.classList.add('is-on'); G.onAir = true; sfx.play('win'); cap('onAir', 1400);
    S.burst([boat.position.x, 4, boat.position.z + 2], { count: 30, up: 10, speed: 9, colors: [K.banana, K.white, K.lime] });
    for (const [k, rep] of (it.repairs || []).entries()) {
      if (!ok(my)) return;
      setStory(storyHtml({ story: rep.line }, rep.open[rep.answer]), { swing: true });
      sfx.play('type', { gain: 0.4 }); kit.after(900, () => { if (ok(my)) sfx.play('bell', { gain: 0.35 }); });
      readAloud(fill(rep.line, rep.open[rep.answer]));
      const s = sayings[rep.saying] || {};
      const pic = k === 0 ? 'Static picks up the pickle jar, and puts it down again.' : `Static acts it: ${s.picture || ''}.`;
      await act(my, pic, { dur: 1.7 });
    }
    if (!ok(my)) return;
    G.busy = false;
    return finishItem(my, it.after || L('onAirAsk'), false);
  }

  // ── input ──
  function canAct() { return !S.cardOpen && !kit.cards.open && alive && C; }
  const LIVE = new Set(['toy', 'counter', 'tried', 'pick', 'sayIt', 'wall', 'remix1', 'remix2']);
  const THING_OF = () => { const o = {}; for (const t of THINGS) o[pads[t] || PADS[t]] = t; return o; };
  let thingOf = THING_OF();
  function onKey(key) {
    if (!canAct()) return;
    if (G.busy || !LIVE.has(G.phase)) {
      G.skip = true;
      if (G.busy && G.queue.length < 2 && (G.phase === 'act' || G.phase === 'read')) G.queue.push(key);
      return;
    }
    G.idle = 0;
    const ph = G.phase, my = run;
    if (ph === 'remix1' || ph === 'remix2') return remixKey(my, key);
    if (ph === 'wall') { if (key === 'space') wallDone(); else if (key === 'left' || key === 'right') wallMove(key === 'right' ? 1 : -1); return; }
    if (ph === 'sayIt') {
      if (key !== 'space') return;
      if (performance.now() - G.phaseAt < 400) return;
      sfx.play('menuSelect', { gain: 0.5 }); quiet();
      G.phase = 'won'; G.busy = false; setRail();
      return nextItem(my);
    }
    if (ph === 'pick') {
      if (key === 'left' || key === 'right') return moveLight(key === 'right' ? 1 : -1);
      if (key === 'space') return pick(my);
      return;
    }
    const t = thingOf[key]; if (!t) return;
    if (ph === 'toy') return toyTouch(my, t);
    return onThing(my, t);
  }
  function flushQueue() {
    if (G.busy || !G.queue.length) return;
    const k = G.queue.shift();
    kit.after(30, () => onKey(k));
  }
  const offs = [];
  for (const t of THINGS) { const k = PADS[t]; offs.push(keys.on(k, () => onKey(k))); }
  offs.push(keys.on('f', () => onHint()));

  const VERB = {};
  /** state: 'on' (it works now), 'wait' (it will work when the scene stops acting: dims a little), 'gone' (no job here: it
   *  leaves the lean bar; in the default rail it greys) */
  function railSet(key, label, state) {
    const b = railBtn(key); if (!b) return;
    label = VERB[label] || label;
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    S.rail.off(key, state !== 'on');
    b.classList.toggle('dm-wait', state === 'wait');
    b.style.display = state === 'gone' && LEAN ? 'none' : '';
  }
  function scanKeys() {
    const ph = G.phase;
    if (ph === 'pick') return ['left', 'right', 'space'];
    if (ph === 'wall') return G.wallI < G.wallMax ? (G.wallI ? ['left', 'right'] : ['right']) : ['left', 'space'];
    if (ph === 'sayIt') return ['space'];
    if (ph === 'remix1') return ['left', 'right'];
    if (ph === 'remix2') return ['left', 'space'];
    const d = dOf();
    if (ph === 'toy') return THINGS.map((t) => PADS[t]);
    return openThings(d).filter((t) => !G.gone.has(t)).map((t) => PADS[t]);
  }
  const PICKY = new Set(['pick', 'wall', 'remix1', 'remix2', 'sayIt']);
  let railMode = 'things';
  function setRail() {
    const ph = G.phase, live = LIVE.has(ph) && !G.busy;
    if (PICKY.has(ph)) railMode = ph;
    else if (ph === 'toy' || ph === 'counter' || ph === 'tried' || ph === 'read') railMode = ph === 'toy' ? 'toy' : 'things';
    else if (ph === 'act' && G.cardKind && G.item && G.item.type !== 'fit' && G.item.type !== 'script') railMode = 'pick';
    else if (ph === 'act' && G.item && (G.item.type === 'fit' || G.item.type === 'script') && G.cardKind !== 'means') railMode = 'things';
    const idle = ph === 'onair' || ph === 'done';                   // nothing to press: the bar empties
    const st = (use, now) => (!use || idle ? 'gone' : live && now ? 'on' : 'wait');
    const m = railMode;
    if (m === 'pick' || m === 'wall' || m === 'remix1' || m === 'remix2' || m === 'sayIt') {
      const lab = m === 'remix1' ? { left: 'NOT YET', right: 'HAVE IT', space: 'PICK' } : m === 'remix2' ? { left: 'NOT YET', right: 'NEXT', space: 'THEY GOT IT' } : m === 'sayIt' ? { left: 'BACK', right: 'NEXT', space: 'SAID IT' } : m === 'wall' ? { left: 'BACK', right: 'NEXT', space: 'DONE' } : { left: 'BACK', right: 'NEXT', space: 'PICK' };
      railSet('left', lab.left, st(m !== 'sayIt' && !(m === 'wall' && G.wallI === 0), true));
      railSet('right', lab.right, st(m !== 'sayIt' && m !== 'remix2' && !(m === 'wall' && G.wallI >= G.wallMax), true));
      railSet('space', lab.space, st(m !== 'remix1' && !(m === 'wall' && G.wallI < G.wallMax), true));
      for (const t of ['cucumber', 'apple', 'water']) railSet(PADS[t], LABELS[t], 'gone');
    } else {
      const d = dOf();
      for (const t of THINGS) {
        const use = m === 'toy' || (d.open && d.open[t] != null && !G.gone.has(t));
        railSet(PADS[t], LABELS[t], st(use, ph !== 'read'));
      }
    }
    S.hintKey(live && !isRemix && !G.noHints && ph !== 'toy');
    guideGlow();
  }
  function guideGlow() {
    for (const t of THINGS) S.rail.glow(PADS[t], false);
    if (G.phase === 'toy' && G.toyPresses < 2) for (const t of THINGS) S.rail.glow(PADS[t], true);
    if (G.phase === 'tried' && it0().guided && G.tried) S.rail.glow(PADS[G.tried], true);   // never marks the right thing
    if (G.phase === 'sayIt') S.rail.glow('space', true);
    if (G.phase === 'wall' && G.wallI >= G.wallMax) S.rail.glow('space', true);
  }

  // ── hints (F): Static's four rungs; the ladder follows the item and phase (spec §7) ──
  function ladderKey() {
    const it = it0();
    if (G.phase === 'counter' || G.phase === 'tried') return 'fit';
    if (G.cardKind === 'means') return 'means';
    if (it.type === 'clue') return 'clue';
    if (it.type === 'adage') return 'adage';
    if (it.type === 'card' && (it.kind === 'simile' || it.kind === 'metaphor' || it.kind === 'personification')) return 'picture';
    return 'means';
  }
  const unparen = (s) => String(s || '').replace(/^\(|\)$/g, '');
  function autoHint() { if (G.rung < 1 && !G.noHints) { G.rung = 1; G.rungAt = kit.time; G.usedHint = true; staticPoint(); } }
  function staticPoint() {
    const lad = hintsCfg[ladderKey()] || [];
    stat.hop(0.6, 260); stat.setMood('puzzled'); sfx.play('staticZap', { gain: 0.4 }); cap('static', 900);
    if (lad[0]) hud.caption(unparen(lad[0]), 3200);
    // Static's paw: the story card or the lit card bobs once
    if (!rm()) { storyEl.classList.remove('is-in'); void storyEl.offsetWidth; storyEl.classList.add('is-in'); }
  }
  function onHint() {
    if (!canAct()) return;
    const ph = G.phase;
    if (ph === 'toy') { say(L('toyHint'), 'happy', 2500); return; }
    if (ph === 'wall') { staticSay(L('wallHint'), 2600); return; }
    if (ph === 'sayIt') { staticSay(L('sayItHint'), 2400); return; }
    if (!(ph === 'counter' || ph === 'tried' || ph === 'pick') || isRemix || G.busy) return;
    if (G.noHints) { staticSay(L('noHints'), 2000); return; }
    if (G.rung > 0 && kit.time - G.rungAt < 3) { stat.squash(0.3); staticSay(L('waitHint'), 1400); return; }
    const lad = hintsCfg[ladderKey()] || [];
    G.usedHint = true;
    sfx.play('hint', { gain: 0.6 });
    if (G.rung >= 4) { staticSay(lad[3] || '', 3500); return; }
    G.rung++; G.rungAt = kit.time;
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(lad[1] || '', 6000);
    else if (G.rung === 3) say(lad[2] || '', 'happy', 7000);
    else { staticSay(lad[3] || '', 5000); narrow(); }
  }
  function narrow() {
    // rung 4: Static narrows it; the child finishes, and the next item is done alone
    G.noHintsNext = true;
    stat.hop(1.0);
    const d = dOf(), key = ladderKey();
    if (key === 'fit') {
      const x = openThings(d).find((t) => t !== d.answer && t !== G.tried && !G.gone.has(t));
      if (x) { G.gone.add(x); setOpen(x, false, false); const el = rowEl.querySelector(`[data-thing="${x}"]`); if (el) el.classList.add('is-off'); sfx.play('whooshDown', { dur: 0.3 }); }
      setRail(); return;
    }
    if (G.phase !== 'pick') return;
    const ans = G.cardKind === 'means' ? d.means.answer : G.cardKind === 'proof' ? G.cards.findIndex((c) => c.n === it0().proof.answer) : it0().answer;
    let x = G.cardKind === 'means' ? d.means.silly : G.cards.findIndex((c, k) => k !== ans && !G.gone.has(k));
    if (key === 'clue') glowLines([it0().line - 1, it0().line + 1]);
    if (key === 'picture') glowStory();
    if (x >= 0 && x !== ans && !G.gone.has(x)) {
      G.gone.add(x); const el = cardEl(x); if (el) el.classList.add('is-off');
      if (G.light === x) { G.light = G.cards.findIndex((c, k) => !G.gone.has(k)); markLight(); }
      sfx.play('whooshDown', { dur: 0.3 }); sfx.play('staticGiggle', { gain: 0.5 });
    }
  }

  // ── remix: the saying stand (spec §8). The game counts parts; it never reads or judges the writing. ──
  async function remixStart(my) {
    const rx = C.remix || {};
    hud.title(`${qTitle} · ${L('remixTitle')}`);
    G.rx = { parts: (rx.parts || []).slice(0, 6), i: 0, have: [], heard: false, tries: 0 };
    for (const t of THINGS) setOpen(t, ['pickle', 'banana', 'potato'].includes(t), true);
    setStory(`<b>${esc(L('remixTitle'))}</b>: ${esc((rx.list || []).join(' · '))}`);
    say(lean(rx.ask || ''), 'happy', 6000);
    await wait(800);
    if (!ok(my)) return;
    remixAsk();
  }
  function remixAsk() {
    const rx = G.rx;
    if (rx.i >= rx.parts.length) { G.phase = 'remix2'; setRow([]); ask(L('remixListen')); setStory(null); setRail(); return; }
    G.phase = 'remix1';
    ask(L('remixAsk', { part: rx.parts[rx.i] }));
    setRow(rx.parts.map((p, k) => ({ text: (k < rx.have.length ? (rx.have[k] ? '✓ ' : '… ') : '') + p })));
    for (let k = 0; k < rowEl.children.length; k++) rowEl.children[k].classList.toggle('is-sel', k === rx.i);
    rowEl.style.flexWrap = 'wrap';
    setRail();
  }
  async function remixKey(my, key) {
    const rx = G.rx;
    if (G.phase === 'remix1') {
      if (key !== 'left' && key !== 'right') return;
      rx.have.push(key === 'right'); sfx.play(key === 'right' ? 'good' : 'tick');
      rx.i++; remixAsk(); return;
    }
    if (G.phase === 'remix2') {
      if (key === 'space') { rx.heard = true; sfx.play('bell'); return remixDone(my); }
      if (key === 'left') { rx.tries++; sfx.play('notYet', { gain: 0.5 }); say(L('remixClue'), 'happy', 3000); if (rx.tries >= 3) return remixDone(my); }
    }
  }
  async function remixDone(my) {
    const rx = G.rx;
    G.phase = 'done'; setRail();
    const rec = { saying: 'my saying', parts: rx.have.slice(), heard: rx.heard };
    const prev = sget((C.remix || {}).saveKey || 'myLines', []);
    sset((C.remix || {}).saveKey || 'myLines', (Array.isArray(prev) ? prev : []).concat([rec]).slice(-((C.remix || {}).maxSaved || 5)));
    say(L('remixDone'), 'proud', 3000);
    S.burst([0, 6, 1], { count: 24, up: 9, speed: 8, colors: [K.banana, K.white, K.lime] });
    await wait(1200);
    if (!ok(my)) return;
    if (!G.completed) {
      G.completed = true; ctx.progress(1, 'remix');
      const n = rx.have.filter(Boolean).length;
      ctx.complete({ stars: n >= 6 && rx.heard ? 3 : n >= 4 ? 2 : 1, score: n, data: { remix: true, parts: rx.have, heard: rx.heard } });
    }
  }

  // ── every frame ──
  S.onFrame((dt, t) => {
    frameCamera();
    for (const r of Object.values(things)) {
      const lift = r.crate.visible ? 0.7 : 0;
      r.hopK = Math.max(0, r.hopK - dt * 2.6);
      const hop = rm() ? 0 : Math.sin(r.hopK * Math.PI) * 0.6;
      const bob = r.open && r.crate.visible && !rm() ? Math.sin(t * 2 + THINGS.indexOf(r.t)) * 0.05 : 0;
      r.body.position.y = lift + hop + bob;
      if (r.wob) { r.wob = Math.max(0, r.wob - dt * 2.5); r.body.rotation.z = Math.sin(r.wob * 18) * 0.2 * r.wob; }
    }
    boat.position.y = 0.2 + (rm() ? 0 : Math.sin(t * 0.9) * 0.12);
    boat.rotation.z = rm() ? 0 : Math.sin(t * 0.7) * 0.02;
    stepAct(t);
    // the mirror gag: Static leans and drops in; the blanket gag: Static shivers
    let sx = ST.x, sy = ST.y;
    if (G.act && G.act.props.includes('mirror')) { const k = t - G.act.t0; sx = ST.x - Math.min(1, k) * 2.4; sy = k > 1.0 ? -Math.min(2.2, (k - 1.0) * 5) : 0; }
    if (G.act && G.act.props.includes('blanket') && !rm()) sx = ST.x + Math.sin(t * 40) * 0.05;
    if (G.act && G.act.staticIn) { const k = Math.min(1, (t - G.act.t0) * 2.5); sx = ST.x + (FB.x - ST.x) * k; sy = FB.y * k + (rm() ? 0 : Math.sin(k * Math.PI) * 1.2); }
    stat.obj.position.x = sx; stat.setBase(sy);
    quill.obj.material.rotation = rm() ? 0 : Math.sin(t * 1.4) * 0.025;
    if (qBal.style.display !== 'none') placeBalloon(qBal, QHEAD());
    if (sBal.style.display !== 'none') placeBalloon(sBal, SHEAD());
    if (!C || !canAct()) return;
    if (G.phase === 'counter' || G.phase === 'tried' || G.phase === 'pick') {
      G.idle += dt / ts();
      if (G.idle > 25 && G.rung < 1) autoHint();
    }
    if (G.phase === 'toy') {
      G.toyT += dt / ts();
      const sec = (it0().seconds) || 15;
      const enough = G.toyPresses >= 3 || G.toyT >= sec + 10;
      if (!G.busy && G.toyT >= (quick ? Math.min(sec, 6) : sec) && enough && (S.settled(1500) || G.toyT > sec + 25)) { G.phase = 'card'; endToy(); }
    }
  });

  // ── test hooks ──
  const hooks = {
    state() {
      const it = G.item, d = dOf();
      return { level: G.li + 1, item: G.ii, id: it && it.id, type: it && it.type, phase: G.phase, busy: G.busy,
        open: Object.assign({}, d && d.open || {}), tried: G.tried, chosen: G.phase === 'act' ? G.tried : null, gapWords: G.gapWords,
        kind: G.cardKind, light: G.light, cards: G.cards.map((c) => c.text), repair: G.repair, wallLine: G.wallI * 3 + 1, sold: G.sold.slice(),
        firstTry: G.log.filter((r) => r.first).length, missed: G.log.filter((r) => !r.first).map((r) => r.id), logN: G.log.length, hintsUsed: G.rung, stars: G.completed ? null : null, completed: G.completed,
        act: G.act ? G.act.text : null, mode: ctx.mode, card: S.cardKind || (kit.cards.open ? kit.cards.current : null), stats: S.stats() };
    },
    get level() { return G.li + 1; },
    win() {
      run++; S.closeCard(); kit.cards.close();
      if (!C) return;
      const sl = slots(); G.log = [];
      for (let k = 0; k < sl.scored; k++) G.log.push({ li: levels.length - 1, id: 'w' + k, first: true, star3: k < sl.clue });
      G.completed = false; G.busy = false;
      if (isRemix) { G.completed = true; ctx.progress(1, 'win'); ctx.complete({ stars: 3, score: 6, data: { remix: true } }); return; }
      finish();
    },
    /** Plays legitimately with key presses (spec §11). bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const press = async (k) => { await keys.press(k, 40); await kit.after(60); };
      while (alive && !C) await kit.after(100);
      let toyK = 0, remixK = 0;
      const MISS = { 1: 'fit', 2: 'silly', 3: 'kind', 4: 'proof', 5: 'adage', 6: 'gap3' };
      const missed = G.botMiss;
      let plan = G.botPlan || { key: null }, pickPlan = G.botPick || { key: null };   // kept on G: bot({ until }) may stop mid-walk
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.after(250); await kit.tap('space', 200, 40); continue; }
        if (G.phase === 'toy') { if (G.busy) { await kit.after(120); continue; } if (toyK < 4) { await press(PADS[['pickle', 'banana', 'potato', 'water'][toyK++]]); } else await kit.after(300); continue; }
        if (G.busy || !LIVE.has(G.phase)) { await kit.after(80); continue; }
        await kit.after(quick ? 200 : 500);
        if (G.busy || !LIVE.has(G.phase)) continue;
        if (G.phaseAt && performance.now() - G.phaseAt < 420) { await kit.after(420); continue; }
        const ph = G.phase, it = it0(), d = dOf(), lvl = G.li + 1;
        if (ph === 'remix1') { await press(remixK++ === 1 ? 'left' : 'right'); continue; }
        if (ph === 'remix2') { await press(remixK++ === 7 ? 'left' : 'space'); continue; }
        if (ph === 'wall') { await press(G.wallI < G.wallMax ? 'right' : 'space'); continue; }
        if (ph === 'sayIt') { await press('space'); continue; }
        if (ph === 'counter' || ph === 'tried') {
          let want = d.answer;
          // one deliberate miss per level (spec §11): level 1 a closed thing then a wrong open thing; level 6 a wrong thing in gap 3
          const pk = `${it.id}:${G.repair}`;
          if (plan.key !== pk) G.botPlan = plan = { key: pk, miss: !missed[lvl] && ((lvl === 1 && it.type === 'fit' && !it.guided) || (lvl === 6 && G.repair === 2)), closedDone: false };
          if (plan.miss && !G.firstWrong) {
            missed[lvl] = true;
            if (lvl === 1 && !plan.closedDone) { plan.closedDone = true; await press(PADS[closed(d)[0]]); continue; }
            want = openThings(d).find((t) => t !== d.answer);
          }
          await press(PADS[want]);
          continue;
        }
        if (ph === 'pick') {
          let target;
          const pk2 = `${it.id}:${G.repair}:${G.cardKind}`;
          if (pickPlan.key === pk2 && !G.firstWrong) { target = pickPlan.target; if (G.light !== target) { await press(target > G.light ? 'right' : 'left'); continue; } await press('space'); continue; }
          if (G.cardKind === 'means') target = d.means.answer;
          else if (G.cardKind === 'proof') target = G.cards.findIndex((c) => c.n === it.proof.answer);
          else target = it.answer;
          if (!missed[lvl] && !G.firstWrong) {
            const m = MISS[lvl];
            if (m === 'silly' && G.cardKind === 'means') { target = d.means.silly; missed[lvl] = true; }
            else if (m === 'kind' && it.kind === 'which') { target = 0; missed[lvl] = true; }
            else if (m === 'proof' && G.cardKind === 'proof') { target = G.cards.findIndex((c) => c.n !== it.proof.answer); missed[lvl] = true; }
            else if (m === 'adage' && it.type === 'adage' && /hens|chicken/i.test((it.choices || []).join(' '))) { target = it.choices.findIndex((c) => /hens/i.test(c)); missed[lvl] = true; }
          }
          // bot({ everyPath: true }): one more miss on each remaining feedback path (literalOff, cardOff, meansOff, clueOff)
          const xk = `x${pk2}`;
          if (o.everyPath && !missed[xk] && !G.firstWrong && pickPlan.key !== pk2) {
            const ans = G.cardKind === 'means' ? d.means.answer : it.answer;
            if ((it.type === 'card' && !it.kind && lvl === 1) || (it.type === 'card' && it.kind === 'simile' && lvl === 2) || (it.type === 'clue' && !it.proof)) { target = (ans + 1) % 3; missed[xk] = true; missed[lvl] = true; }
            else if (G.cardKind === 'means' && lvl === 3 && it.saying === 'appleEye') { target = [0, 1, 2].find((k) => k !== ans && k !== d.means.silly); missed[xk] = true; missed[lvl] = true; }
          }
          if (missed[lvl] && pickPlan.key !== pk2 && target !== (G.cardKind === 'means' ? d.means.answer : G.cardKind === 'proof' ? G.cards.findIndex((c) => c.n === it.proof.answer) : it.answer)) pickPlan = { key: pk2, target }
          G.botPick = pickPlan;
          if (G.light !== target) { await press(target > G.light ? 'right' : 'left'); continue; }
          await press('space');
          continue;
        }
        await kit.after(100);
      }
      return G.completed;
    },
  };
  window.__game = hooks;

  // ── config: the quest's, else the quest file itself, else the small built-in one ──
  function useConfig(cfg) {
    C = Object.assign({}, cfg);
    if (!(Array.isArray(C.levels) && C.levels.length && C.levels[0].items)) C = Object.assign({}, FALLBACK);
    levels = C.levels;
    lines = Object.assign({}, LINES, C.feedbackLines || {});
    caps = Object.assign({}, C.captions || {});
    hintsCfg = C.hints || {};
    texts = C.texts || {};
    sayings = C.sayings || {};
    pads = Object.assign({}, PADS, C.pads || {});
    thingOf = THING_OF();
    start();
  }
  if (ctx.config && Array.isArray(ctx.config.levels) && ctx.config.levels.length) useConfig(ctx.config);
  else {
    fetch(new URL('../../data/quests/ela-08.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((q) => { if (alive) useConfig((q && q.play && q.play.config) || FALLBACK); });
  }

  return {
    destroy() {
      alive = false; run++;
      for (const off of offs) off();
      try { S.camera.clearViewOffset(); } catch (_) { /* gone */ }
      if (kit.el) kit.el.classList.remove('dm-on');
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() {},
    resume() { if (G.lastSay && kit.settings && kit.settings.readAloud && G.phase !== 'done') readAloud(G.lastSay); },
  };
}
