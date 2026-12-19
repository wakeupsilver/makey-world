// MAKEY MAKEY WORLD — play/games/how-to-press.js  ·  "The How-To Press" (ela-07, W.4.2a–e, RI.4.3, W.4.4)
// Spec: docs/curriculum/games/how-to-press.md. Content: web/data/quests/ela-07.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js, in the clip
// palette of docs/design/08 §5 (daylight, ink outlines, a banana ELA bezel). Sound and juice: docs/design/09.
//
// The model (spec §1): the build is the screen. Static's workbench fills the stage: the switch in the middle under a dark
// shop lamp, Static beside it, the parts in a row, Quill at the left end. The bench's front face holds a small press slot
// with one line of a muddled manual, a hole in it, and a groove of type blocks. BACK and NEXT slide a block over the
// hole, so the line can always be read aloud whole. PRESS (the crew's own invented switch) prints the line and Static,
// the test builder, does EXACTLY what the printed words say, at once and big: a right line adds one real part to the
// switch; a fuzzy line is acted out to the letter ("the thing" is a boot, "some foil" is one crumb on a pillow) and stays
// on the bench above the printed line while the fuzzy word wobbles and Quill asks which word the builder could not see.
// Only a whole, right build lights the lamp. Static is never wrong: the words are.
//
// Play length: the standard run is 18 items with 19 scored fixes (the "extra" items play with ?all=1; the spicy
// audience card comes after ctx.complete). Star thresholds ("14 of the 19") scale to the scored fixes actually played.
//
// Pure, DOM-free functions are exported for Node tests: wordsOf, lineWith, judgeOrder, judgeChoice, judgeCut,
// judgeRepair, partOfLine, benchAfter, works, partsOf, countParts, edge, gagOf, starsFor, selfTest
//   node -e "import('./web/play/games/how-to-press.js').then(m=>console.log(m.selfTest(require('./web/data/quests/ela-07.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';
import { drawTo } from '../../shared/cast.js';

export const meta = {
  id: 'how-to-press', title: 'The How-To Press', pathway: 'ela',
  controls: ['left', 'right', 'space'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure core ───────────────────────────────────────────
const SECTION_ORDER = ['what', 'need', 'steps', 'why', 'end'];
const ORDER_WORDS = ['First', 'Next', 'Then', 'After that', 'Last'];
const FUZZY = /\b(thing|things|stuff|it|some|something|there|side|do|fix|lots)\b/i;
const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
const words = (s) => String(s == null ? '' : s).split(/\s+/).filter((x) => /[A-Za-z0-9]/.test(x)).length;
/** Words in a model text (title + headings + lines), or in a string. */
export function wordsOf(text) {
  if (typeof text === 'string') return words(text);
  if (!text) return 0;
  let n = words(text.title);
  for (const s of text.sections || []) { n += words(s.heading); for (const l of s.lines || []) n += words(l.t); }
  return n;
}
/** The line as read aloud with this block over its hole ('Tape ___ inside.' + 'one foil square'). */
export function lineWith(line, block) {
  const b = String(block == null ? '' : block);
  const l = String(line == null ? '' : line);
  if (!l.includes('___')) return b || l;
  let out = l.replace('___', b);
  if (/^___/.test(l) && /^[a-z]/.test(b) && !/^(it|so|but|also|because)\b/.test(b)) out = out.charAt(0).toUpperCase() + out.slice(1);
  return out.replace(/,\s*,/g, ',').replace(/\s+([.,])/g, '$1');
}
/** The text's lines, flat, with their section id. */
export const linesOf = (text) => (text && text.sections || []).flatMap((s) => (s.lines || []).map((l) => ({ ...l, sec: s.id })));
export const stepsOf = (text) => ((text && text.sections || []).find((s) => s.id === 'steps') || { lines: [] }).lines;
/** An order pick: right when it is the next one the builder needs. printed = picks already printed. */
export function judgeOrder(item, printed, pick) {
  const n = Array.isArray(printed) ? printed.length : Number(printed) || 0;
  return (item.answerOrder || [])[n] === pick ? 'right' : 'orderOff';
}
const OFF_FOR = { exact: 'fuzzy', label: 'fuzzy', intro: 'introOff', audience: 'audienceOff', link: 'linkOff', heading: 'headingOff', ending: 'endingOff', why: 'whyOff', logic: 'orderOff', order: 'orderOff', cut: 'cutOff' };
export const offFor = (type) => OFF_FOR[type] || 'fuzzy';
export function judgeChoice(item, pick) { return pick === item.answer ? 'right' : offFor(item.type || item.kind); }
export function judgeCut(item, lit) { return lit === item.answer ? 'right' : 'cutOff'; }
export function judgeRepair(repair, pick) { return pick === repair.answer ? 'right' : offFor(repair.kind); }
/** The bench part a printed line makes Static build (null: the line builds nothing). */
export function partOfLine(t) {
  const s = norm(t);
  if (/tear off a strip/.test(s)) return 'strip';
  if (/wrist/.test(s)) return 'band';
  if (/clip earth to the strip/.test(s)) return 'bandClip';
  if (/slide the foil end|slide your key/.test(s)) return 'slide';
  if (/wrap foil around/.test(s)) return 'stick';
  if (/tape the two foil squares|squares on the cardboard/.test(s)) return 'pads';
  if (/\bfold/.test(s)) return 'fold';
  if (/front cover/.test(s)) return 'foilA';
  if (/back cover/.test(s)) return 'foilB';
  if (/book cover/.test(s)) return 'book';
  if (/clip earth|clip one wire|another wire|a clip needs|clips? to (one|the)/.test(s)) return 'clips';
  if (/\bshut|touch|circuit closes/.test(s)) return 'shut';
  if (/you will need/.test(s)) return 'supplies';
  return null;
}
/** What Static has built after these printed step lines (numbers, in the order printed): only a step whose builder is
 *  ready adds its part; a step printed early is acted out on the bench as it is (a miss). */
export function benchAfter(text, printed) {
  const steps = stepsOf(text).map((l) => l.n);
  const done = [], misses = [], parts = [];
  for (const n of printed || []) {
    const k = steps.indexOf(n);
    if (k === done.length) { done.push(n); const p = partOfLine((stepsOf(text)[k] || {}).t); if (p) parts.push(p); } else misses.push(n);
  }
  return { parts, misses, done };
}
/** True only when every step is printed, in order, and nothing else. */
export function works(text, printed) {
  const steps = stepsOf(text).map((l) => l.n);
  return steps.length > 0 && Array.isArray(printed) && printed.length === steps.length && printed.every((n, i) => n === steps[i]);
}
/** The count-your-parts strip: which of the seven chips are ticked. */
export const PART_IDS = ['title', 'what', 'need', 'steps', 'order', 'why', 'end'];
export function partsOf(st = {}) { return PART_IDS.map((k) => !!st[k]); }
export const countParts = (answers) => (answers || []).filter(Boolean).length;
/** Debounced pulls of a homemade switch: one per closing, 250 ms lock-out. events = [{ t (ms), down }]. */
export function edge(events, lock = 250) {
  const pulls = [];
  let isDown = false, last = -Infinity;
  for (const e of events || []) {
    if (e.down) { if (!isDown && e.t - last >= lock) { pulls.push(e.t); last = e.t; } isDown = true; } else isDown = false;
  }
  return pulls;
}
/** Which gag Static acts out for a "Static does" line. */
export function gagOf(s) {
  const t = norm(s);
  if (!t) return null;
  if (/\bboot\b/.test(t)) return 'boot';
  if (/spoon/.test(t)) return 'spoon';
  if (/bandage/.test(t)) return 'bandage';
  if (/crumb|pillow/.test(t)) return 'crumb';
  if (/ball of foil/.test(t)) return 'ball';
  if (/sofa|whole room/.test(t)) return 'sofa';
  if (/sunglasses/.test(t)) return 'shades';
  if (/\bear\b/.test(t)) return 'ear';
  if (/side of the press/.test(t)) return 'side';
  if (/bites the air|not there yet/.test(t)) return 'air';
  if (/\bbows\b/.test(t)) return 'bow';
  if (/\bdog\b/.test(t)) return 'dog';
  if (/bare stick/.test(t)) return 'bare';
  if (/two clips|looks for foil/.test(t)) return 'hunt';
  if (/no foil|empty card|shuts a card/.test(t)) return 'empty';
  if (/scratch/.test(t)) return 'scratch';
  if (/\bnods\b|no idea/.test(t)) return 'nod';
  if (/\bdo the list|'does'|does' one|tries to do/.test(t)) return 'doList';
  return 'shrug';
}
const nums = (s) => (String(s == null ? '' : s).match(/\d+/g) || []).map(Number);
/** Stars (config.stars): 1 the manual printed; 2 "14 of the 19" first pulls (scaled to the fixes played); 3 also every
 *  exact-word fix with no hint. s = { firstPull, scored, star3, star3Slots }. */
export function starsFor(s = {}, cfg = {}) {
  const n = nums(cfg.two), n2 = n[0] || 14, of = n[1] || 19;
  const need2 = Math.max(1, Math.ceil((n2 / of) * (s.scored || of)));
  if ((s.firstPull || 0) < need2) return 1;
  return (s.star3 || 0) >= (s.star3Slots == null ? 4 : s.star3Slots) ? 3 : 2;
}
export function fill(s, o) { return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m)); }

/** Node self-test of the pure core and the quest content (spec §11). Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  const C = config || {};
  // the core
  eq([lineWith('Tape ___ inside the front cover.', 'one foil square'), lineWith('___, tape it inside.', 'For example'), lineWith('No hole.', 'x')],
    ['Tape one foil square inside the front cover.', 'For example, tape it inside.', 'x'], 'lineWith');
  eq([wordsOf('First, fold the card.'), wordsOf({ title: 'How to', sections: [{ heading: 'STEPS', lines: [{ t: 'Fold it.' }] }] })], [4, 5], 'wordsOf');
  eq([judgeOrder({ answerOrder: [1, 2, 0] }, [], 1), judgeOrder({ answerOrder: [1, 2, 0] }, [1], 0), judgeChoice({ type: 'exact', answer: 2 }, 2), judgeChoice({ type: 'link', answer: 0 }, 1), judgeChoice({ type: 'heading', answer: 0 }, 1)],
    ['right', 'orderOff', 'right', 'linkOff', 'headingOff'], 'judgeOrder / judgeChoice');
  eq([judgeCut({ answer: 1 }, 1), judgeCut({ answer: 1 }, 0), judgeRepair({ kind: 'ending', answer: 1 }, 0)], ['right', 'cutOff', 'endingOff'], 'judgeCut / judgeRepair');
  eq(edge([{ t: 0, down: true }, { t: 30, down: false }, { t: 60, down: true }, { t: 90, down: false }, { t: 400, down: true }, { t: 2000, down: true }, { t: 2100, down: false }, { t: 2500, down: true }]), [0, 400, 2500], 'edge (bounce, chatter, stuck shut)');
  eq([partsOf({ title: true, steps: true }), countParts([true, false, true])], [[true, false, false, true, false, false, false], 2], 'partsOf / countParts');
  eq([gagOf('Static tapes a boot inside the card'), gagOf('Static brings one crumb of foil, on a pillow.'), gagOf('Static clips EARTH to its own ear. Kssh!'), gagOf('')], ['boot', 'crumb', 'ear', null], 'gagOf');
  eq([starsFor({ firstPull: 13, scored: 19, star3: 4 }, C.stars || {}), starsFor({ firstPull: 14, scored: 19, star3: 3 }, C.stars || {}), starsFor({ firstPull: 14, scored: 19, star3: 4 }, C.stars || {})], [1, 2, 3], 'starsFor');
  // the model texts
  const texts = C.texts || {};
  const orderOf = (l) => ORDER_WORDS.find((w) => String(l.t).startsWith(w + ','));
  const modelText = {};
  for (const key of ['flap', 'slide']) {
    const t = texts[key];
    if (!t) { if (C.levels && C.levels.length > 2) f.push(`texts.${key} is missing`); continue; }
    modelText[key] = norm([t.title, ...(t.sections || []).flatMap((s) => [s.heading, ...(s.lines || []).map((l) => l.t)])].join(' '));
    eq((t.sections || []).map((s) => s.id), SECTION_ORDER, `texts.${key} sections`);
    const steps = stepsOf(t);
    if (steps.length < 4) f.push(`texts.${key}: only ${steps.length} steps`);
    const ows = new Set(steps.map((l) => l.order).filter(Boolean));
    if (ows.size < 3) f.push(`texts.${key}: fewer than 3 different order words`);
    for (const l of steps) if (!l.order || !String(l.t).startsWith(l.order)) f.push(`texts.${key} line ${l.n} does not start with its order word "${l.order}"`);
    if (t.words != null && Math.abs(wordsOf(t) - t.words) > 2) f.push(`texts.${key}: words ${t.words} but counts ${wordsOf(t)}`);
    const ns = linesOf(t).map((l) => l.n);
    if (ns.some((n, i) => n !== i + 1)) f.push(`texts.${key}: line numbers are not 1…${ns.length}`);
    // works(): true for the model order, false for every other order of the steps
    const sn = steps.map((l) => l.n);
    if (!works(t, sn)) f.push(`texts.${key}: works() is false for the model order`);
    const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
    for (const p of perms(sn)) if (p.join() !== sn.join() && works(t, p)) { f.push(`texts.${key}: works() is true for ${p}`); break; }
    const b = benchAfter(t, sn);
    if (b.misses.length || b.parts.length !== sn.length) f.push(`texts.${key}: benchAfter(model order) builds ${b.parts.join(',')}`);
  }
  // items
  const choices = (list, ans, id) => {
    if (!Array.isArray(list) || list.length < 2) { f.push(`${id}: needs choices`); return false; }
    if (!(ans >= 0 && ans < list.length)) { f.push(`${id}: answer index ${ans} out of range`); return false; }
    if (new Set(list.map(String)).size !== list.length) f.push(`${id}: repeats a choice`);
    return true;
  };
  const sideList = (arr, n, ans, id, what) => {
    if (arr == null) return;
    if (!Array.isArray(arr) || arr.length !== n) { f.push(`${id}: ${what} has ${Array.isArray(arr) ? arr.length : 'no'} entries for ${n} choices`); return; }
    if (arr[ans]) f.push(`${id}: ${what} is not empty at the answer`);
  };
  const vague = (s) => /\b(thing|things|stuff|some)\b/i.test(String(s)) || /^\s*it\s*$/i.test(String(s));
  const exactCheck = (id, line, chs, ans, textKey) => {
    const m = modelText[textKey || 'flap'];
    if (!m || !line) return;
    const strip = (s) => norm(s).replace(/[.!?]+$/, '').replace(/^(first|next|then|after that|last), /, '');
    const right = strip(lineWith(line, chs[ans]));
    if (!m.includes(right) && !m.includes(norm(chs[ans]))) f.push(`${id}: the right block set in the line is not in the model text`);
    chs.forEach((c, k) => { if (k !== ans && m.includes(strip(lineWith(line, c)))) f.push(`${id}: a wrong block set in the line is in the model text: "${c}"`); });
  };
  let std = 0, star3 = 0, starOnExact = 0, scoredFixes = 0;
  for (const lv of C.levels || []) {
    const answers = [];
    for (const it of lv.items || []) {
      const id = `level ${lv.id} ${it.type} "${String(it.story || it.ask || it.prompt || it.line || '').slice(0, 26)}"`;
      if (!it.extra && !it.spicy) { std++; if (it.scored) scoredFixes += it.type === 'manual' ? (it.repairs || []).length : 1; }
      if (it.starThree) { star3++; if (it.type === 'exact') starOnExact++; }
      if (it.type === 'order') {
        const n = (it.cards || it.lines || []).length;
        const ao = it.answerOrder || [];
        if (ao.length !== n || new Set(ao).size !== n || ao.some((k) => !(k >= 0 && k < n))) f.push(`${id}: answerOrder is not a permutation`);
        else if (it.lines) {
          const t = texts[it.text || 'flap'];
          const got = ao.map((k) => it.lines[k]);
          if (got.some((v, i) => i && v <= got[i - 1])) f.push(`${id}: answerOrder does not put the lines in rising n`);
          if (t) for (const n2 of it.lines) if (!linesOf(t).some((l) => l.n === n2)) f.push(`${id}: no line ${n2}`);
        } else {
          const ow = ao.map((k) => ORDER_WORDS.findIndex((w) => String(it.cards[k]).startsWith(w)));
          if (ow.some((v, i) => v < 0 || (i && v <= ow[i - 1]))) f.push(`${id}: the cards do not run First → Next → Last in answerOrder`);
        }
      }
      if (Array.isArray(it.choices) && it.answer != null) {
        if (choices(it.choices, it.answer, id)) {
          answers.push(it.answer);
          sideList(it.staticDoes, it.choices.length, it.answer, id, 'staticDoes');
          sideList(it.wrongSay, it.choices.length, it.answer, id, 'wrongSay');
          if (vague(it.choices[it.answer])) f.push(`${id}: the right answer is vague: "${it.choices[it.answer]}"`);
          if (it.type === 'exact') exactCheck(id, it.line, it.choices, it.answer, it.text);
        }
      }
      if (it.type === 'link' && Array.isArray(it.choices)) {
        const fits = it.choices.filter((c, k) => k === it.answer).length;
        if (fits !== 1) f.push(`${id}: needs exactly one linking word that fits`);
        if (!Array.isArray(it.parts) || it.parts.length !== 2) f.push(`${id}: needs two parts`);
      }
      if (it.type === 'why') { const t = texts[it.text || 'flap']; for (const n of it.proof || []) if (!t || !linesOf(t).some((l) => l.n === n)) f.push(`${id}: proof line ${n} does not exist`); }
      if (it.type === 'heading' && !(texts[it.text || 'flap'] || { sections: [] }).sections.some((s) => s.id === it.section)) f.push(`${id}: no section "${it.section}"`);
      if (it.type === 'cut') {
        if (choices(it.lines, it.answer, id)) {
          const odd = it.lines.map((l, k) => (ORDER_WORDS.some((w) => String(l).startsWith(w + ',')) ? -1 : k)).filter((k) => k >= 0);
          if (odd.length !== 1 || odd[0] !== it.answer) f.push(`${id}: the cut answer is not the one line without an order word`);
          answers.push(it.answer);
        }
      }
      if (it.type === 'manual') {
        const reps = it.repairs || [];
        if (reps.length !== 5) f.push(`${id}: ${reps.length} repairs, want 5`);
        const kinds = reps.map((r) => r.kind).sort().join();
        if (kinds !== ['ending', 'exact', 'heading', 'link', 'order'].join()) f.push(`${id}: repairs are not one of each kind (${kinds})`);
        reps.forEach((r, k) => {
          const rid = `${id} repair ${k + 1}`;
          if (choices(r.choices, r.answer, rid)) {
            sideList(r.staticDoes, r.choices.length, r.answer, rid, 'staticDoes');
            if (vague(r.choices[r.answer])) f.push(`${rid}: the right answer is vague`);
            if (r.kind === 'exact') exactCheck(rid, r.line, r.choices, r.answer, it.text || 'slide');
            if (r.kind === 'order' && !String(r.choices[r.answer]).startsWith('First')) f.push(`${rid}: the first step does not start with First`);
          }
          if (r.starThree) { star3++; if (r.kind === 'exact') starOnExact++; }
        });
      }
    }
    if (answers.length >= 3 && new Set(answers).size < 2) f.push(`level ${lv.id}: every answer is choice ${answers[0] + 1}`);
  }
  if (C.levels && C.levels.length > 2) {
    if (C.levels.length !== 6) f.push(`expected 6 levels, found ${C.levels.length}`);
    if (std < 18 || std > 22) f.push(`the standard run has ${std} items, want 18–22`);
    if (star3 !== 4 || starOnExact !== 4) f.push(`starThree: ${star3} flags, ${starOnExact} on exact-word picks (want 4 and 4)`);
    const two = nums((C.stars || {}).two);
    if (two[1] && two[1] !== scoredFixes) f.push(`stars.two counts ${two[1]} fixes, the standard run has ${scoredFixes}`);
  }
  // child-facing lines never say "wrong"
  const scan = (x, path) => {
    if (typeof x === 'string') { if (/\bwrong\b/i.test(x)) f.push(`"wrong" in ${path}`); return; }
    if (Array.isArray(x)) x.forEach((v, k) => scan(v, `${path}[${k}]`));
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) scan(v, `${path}.${k}`);
  };
  scan(C.levels, 'levels'); scan(C.feedbackLines, 'feedbackLines'); scan(C.hints, 'hints'); scan(C.texts, 'texts'); scan(LINES, 'built-in lines');
  return f;
}

// ─────────────────────────────────────────── the game ───────────────────────────────────────────
const INK = '#1f1a2e';
// the clip palette (docs/design/08 §5)
const K = {
  lime: '#8be12a', limeUi: '#8ec640', limeHi: '#b6f25c', limeDeep: '#2f6a00', green: '#00b85c', greenHi: '#35dc8a', greenDeep: '#00552a',
  banana: '#ffd21a', bananaHi: '#ffe566', bananaShade: '#e0a400', bananaDeep: '#7a5200', bananaDark: '#9a6a00',
  orange: '#ff6a13', orangeHi: '#ff9450', orangeShade: '#d94a00', red: '#e8112d', redHi: '#ff5068', redDeep: '#7d0718',
  white: '#ffffff', whiteShade: '#e3e6ec', whiteDeep: '#b9bec8', gray: '#9ea3a8', grayHi: '#c5c9ce', grayShade: '#6f757c', grayDeep: '#3f444b', silver: '#d5dae2',
  pink: '#ff5fa2', purple: '#9a47ff', tint: '#fff3b8', trace: '#ffe07a', paper: '#fffdf4', cardboard: '#d9a46a', cardboardShade: '#b9814a', wood: '#c98a4e', woodShade: '#a8703c',
};
const CLIPS = [K.banana, K.white, K.lime, K.orange, K.red, K.green];
// the shop (world units). "The build is the screen": the camera looks at Static's workbench, which fills the stage. The
// switch stands in the middle of the bench under the dark shop lamp; Static stands on the bench beside it; the parts lie
// in a row along the bench's back edge; Quill leans on the bench's left end. The bench's front face is the DOM band at
// the bottom of the stage: a small press slot (the line being written) and a groove of type blocks.
const BENCH = { x: 0, top: 3.0, z: 0, w: 30, d: 5.2 };   // the workbench top, middle
const SW = { x: -1.2, y: 3.0, z: 0.1, s: 1.2 };        // the switch on the bench (the card stands up like an open book)
const R = SW.s / 1.2;                                     // gag offsets were tuned at scale 1.2
const STATIC_AT = [3.7, 3.0, 0.7];                        // Static stands on the bench, right of the switch
const SH = 3.9;                                           // Static's height
const LAMP = { x: -0.7, y: 7.05, z: 0.5 };                // the bulb
const QUILL_AT = [-7.6, 1.7, -2.6];                       // Quill behind the bench's left end, leaning on it
const QUILL_H = 4.2;
const BOARD = { x: 6.6, z: -1.2 };                        // the Makey Makey on the bench
const ROW = { z: -1.4, x0: -8.4 };                       // the row of parts along the bench's back edge
const CW = 1.7, CH = 2.3;                             // one cover of the index card
const NONE = -1;

// Built-in lines (scanned by selfTest like the config).
const LINES = {
  toyAsk: 'Slide a block with BACK and NEXT. Close your switch to print it.',
  toySay: 'Whatever we print, Static builds. Try it!',
  toyHold: 'Static holds up the page: {word}!',
  readIt: 'READ IT OUT LOUD',
  readCoach: 'RECORDER: read the line out loud with that block in it.',
  introOff: 'Open circuit! Does that sentence tell the reader what a flap switch is?',
  audienceOff: 'Open circuit! Would a first grader know all those words? Could they do it?',
  stepOf: 'STEP {n} OF {total}',
  whichNext: 'Which step does the builder need next?',
  repairOf: 'REPAIR {n} OF {total}',
  openPill: 'Open your switch',
  wallAsk: 'Read it out loud, taking turns by section. NEXT moves the reading light.',
  wallDone: 'All read? Pull the lever for the question.',
  proof: 'The page says so:',
  recap: 'Here is our manual so far. Static builds it again from the pages.',
  titleFixed: '"Flap Thing" is now "How to Build a Flap Switch". Even the title has exact words.',
  dogKept: 'Static keeps the Biscuit page. It draws a very good dog.',
  skipSetup: 'Static skips line 11, the clip step, and shuts the flap anyway…',
  tossed: 'Tossed! The steps are only steps now.',
  stays: 'That line stays.',
  lampOn: 'The shop lamp is on!',
  printAll: 'Ka-chunk! The whole manual prints.',
  noHints: 'This one is all yours!',
  waitHint: 'Wait for it…',
  remixTitle: 'Reader test',
  remixPart: 'Does your paper manual have {part}?',
  remixRead: 'Find it on the paper. Read it out loud. NEXT: we have it. BACK: not yet.',
  remixLater: 'Write it now. Then come back.',
  remixNotYet: 'not yet', remixHave: 'we have it', remixClosed: 'your switch closed: it works!', remixStuckKey: 'we are stuck',
  remixReady: 'Every part is there. READY FOR A READER!',
  remixBuild: 'Build from the words. When it is built, close it.',
  remixBuildSay: 'Trade manuals. No talking! Build the other crew\'s switch from the words alone.',
  remixStuck: 'Stuck? Pick the step that stopped you.',
  remixWorks: 'THIS MANUAL WORKS',
  remixWorksSay: 'It closed! Stamp the READER\'S TEST box. Copy the title onto the certificate.',
  remixOpen: 'OPEN CIRCUIT AT STEP {n}',
  remixOpenSay: 'Copy it onto the manual. Writers: fix step {n} with exact words, then trade again.',
};

const FALLBACK = {
  seed: 707,
  texts: {
    flap: { title: 'How to Build a Flap Switch', sections: [
      { id: 'what', heading: 'WHAT IT IS', lines: [{ n: 1, t: 'A flap switch is a paper door that opens and closes a circuit.' }] },
      { id: 'need', heading: 'YOU WILL NEED', list: true, lines: [{ n: 2, t: '1 index card' }, { n: 3, t: '2 foil squares' }, { n: 4, t: '2 alligator clips' }] },
      { id: 'steps', heading: 'STEPS', lines: [
        { n: 5, t: 'First, fold the index card in half like a book.', order: 'First' },
        { n: 6, t: 'Next, tape one foil square inside the front cover.', order: 'Next' },
        { n: 7, t: 'Then, tape the other square inside the back cover.', order: 'Then' },
        { n: 8, t: 'After that, clip EARTH to one foil corner and SPACE to the other.', order: 'After that' },
        { n: 9, t: 'Last, shut the card so that the two foil squares touch.', order: 'Last' }] },
      { id: 'why', heading: 'WHY IT WORKS', lines: [{ n: 10, t: 'The shut card is a bridge: foil touches foil, and the circuit closes.' }] },
      { id: 'end', heading: 'ONE LAST TIP', lines: [{ n: 11, t: 'Now your flap switch is ready.' }] }] },
  },
  levels: [
    { id: 1, name: 'Step by step', newIdea: 'Order words tell the builder when.', items: [
      { type: 'toy', seconds: 8, scored: false, prompt: 'A printing press! BACK and NEXT slide the type. Close your switch to print.', after: 'Whatever you print, Static will build.' },
      { type: 'order', guided: true, scored: false, title: 'How to Wear EARTH', cards: ['Last, clip EARTH to the strip.', 'First, tear off a strip of foil as long as your hand.', 'Next, wrap the strip around your wrist.'], answerOrder: [1, 2, 0],
        prompt: 'Which step goes first? Slide it over the hole. Pull the PRESS.', wrongDoes: 'Static clips EARTH to a strip that is not there yet. The clip bites the air.', after: 'First, next, last.' },
      { type: 'exact', scored: true, starThree: true, line: 'First, ___ the index card in half like a book.', choices: ['do', 'fix', 'fold'], answer: 2,
        staticDoes: ['Static stares at the card. Then it bows to the card.', 'Static puts a bandage on the card.', null], after: '"Fold" is an action a builder can do.' }] },
    { id: 2, name: 'Join them up', newIdea: 'Linking words tie ideas together.', items: [
      { type: 'link', scored: true, parts: ['The foil squares touch.', 'The circuit closes.'], line: 'The foil squares touch, ___ the circuit closes.', choices: ['so', 'but', 'for example'], answer: 0,
        wrongSay: ['', '"But" says something got in the way.', '"For example" brings an example.'], after: '"So" brings what happens because of it.' },
      { type: 'ending', scored: true, ask: 'The manual just stops. Which ending fits it?', choices: ['The end.', 'Now your flap switch is ready: shut it to press the key, open it to let go.'], answer: 1,
        after: 'A good ending tells the reader what they have now.' }] },
  ],
  model: { parts: 'TITLE, WHAT IT IS, YOU WILL NEED, STEPS, ORDER WORDS, WHY IT WORKS, ENDING' },
  stars: { one: 'the manual printed', two: '2 or more of the 3 fixes right on the first pull', three: 'and the exact word with no hint' },
  feedbackLines: {
    printed: 'Printed! Static reads it and gets to work.', built: 'Static built it, just as the page says.',
    orderOff: 'Open circuit! Static did that step. But was the builder ready for it yet?', fuzzy: 'Open circuit! Which word could Static not see?',
    linkOff: 'Open circuit! Read it out loud again. What job should the linking word do?', headingOff: 'Open circuit! Is this part things to gather, things to do, or reasons?',
    cutOff: 'That line helps the builder. Which line is about something else?', endingOff: 'Open circuit! Does that ending tell the reader what they have now?',
    whyOff: 'Open circuit! Find the line that says so. Read it out loud.', repair: 'Repair {n} of 5.', lamp: 'The shop lamp is on. The manual works!',
  },
  hints: {},
  captions: {
    slide: 'shick: a type block slides', set: 'tok: the block drops into the line', press: 'ka-CHUNK: the press comes down', page: 'fwip: a page slides out',
    build: 'tap tap: Static builds', boot: 'flomp: a boot', crumb: 'tink: one crumb of foil', bump: 'bonk: two sentences bump', wobble: 'wub-wub: the fuzzy word wobbles',
    biscuit: 'woof: a dog named Biscuit', stamp: 'thump: OPEN CIRCUIT', lamp: 'ding: the shop lamp lights', print: 'ka-chunk ka-chunk: the manual prints', static: 'kssh: Static adjusts its goggles',
  },
  remix: { parts: ['a title', 'a sentence that says what it is', 'a list: YOU WILL NEED', '4 or more steps', '3 or more order words', "no 'thing' or 'stuff'", 'a picture with labels', 'an ending'], saveKey: 'myManuals', maxSaved: 5 },
  done: 'The manual hangs on the string to dry. Nobody had to see inside Quill\'s head.',
};

// Lean screen (?ui=lean, docs/design/11): short lines for the one bubble (≤ 12 words, same meaning, grade 4), keyed by the
// long line or its {template}: the built-in lines and the config's (ela-07). Others keep whole sentences up to 12 words.
const LEAN_SAY = {
  'Open circuit! Does that sentence tell the reader what a flap switch is?': 'Open circuit! Does it tell the reader what a flap switch is?',
  'Open circuit! Would a first grader know all those words? Could they do it?': 'Open circuit! Would a first grader know all those words?',
  'Read it out loud, taking turns by section. NEXT moves the reading light.': 'Take turns: read each section out loud.',
  'Here is our manual so far. Static builds it again from the pages.': 'Here is our manual so far. Static builds it again.',
  '"Flap Thing" is now "How to Build a Flap Switch". Even the title has exact words.': 'The title has exact words now: How to Build a Flap Switch.',
  'Trade manuals. No talking! Build the other crew\'s switch from the words alone.': 'Trade manuals. No talking! Build their switch from the words alone.',
  'It closed! Stamp the READER\'S TEST box. Copy the title onto the certificate.': 'It closed! Stamp the READER\'S TEST box. Copy the title.',
  'Copy it onto the manual. Writers: fix step {n} with exact words, then trade again.': 'Writers: fix step {n} with exact words. Then trade again.',
  'Static reads the list as another kind of part and scratches its head.': 'Static reads the list as a different part. It scratches its head.',
  'Static shuts a card with no foil in it. Then it waits for a key press. And waits.': 'Static shuts a card with no foil in it. Then it waits.',
  'Static clips EARTH to a strip that is not there yet. The clip bites the air.': 'Static clips EARTH to a strip that is not there yet.',
  'Static holds two clips and looks for foil that is not there yet.': 'Static holds two clips. There is no foil to clip yet.',
  'Static tapes a foil square to a flat card. Which cover? There is no fold yet, so no cover.': 'Static tapes foil to a flat card. There is no fold yet.',
  'Open circuit! Static did that step. But was the builder ready for it yet?': 'Open circuit! Static did that step. Was the builder ready yet?',
  'Open circuit! Read it out loud again. What job should the linking word do?': 'Open circuit! Read it out loud. What job should that word do?',
  'Open circuit! Is this part things to gather, things to do, or reasons?': 'Open circuit! Is this part things to gather, to do, or reasons?',
  'Open circuit! Does that ending tell the reader what they have now?': 'Open circuit! Does that ending say what the reader has now?',
  'What must the builder have in hand before they can do this step?': 'What must the builder have before this step?',
  'Watch Quill: socks, then shoes. \'First, put on socks. Next, put on shoes.\'': 'Socks, then shoes: \'First, put on socks. Next, put on shoes.\'',
  'Watch Quill: \'Get the stuff.\' Or: \'Get two eggs and a bowl.\' Which one can you do?': '\'Get the stuff\' or \'Get two eggs\'? Which one can you do?',
  'Is the second part a reason, a result, an example, or one more thing?': 'Is the second part a reason, a result, or an example?',
  'Watch Quill: \'I wore a coat because it was cold.\' \'It was cold, so I wore a coat.\'': '\'I wore a coat because it was cold.\' Because brings the reason.',
  'What is this part for? What would a reader look for it under?': 'What is this part for? Where would a reader look for it?',
  'Watch Quill: a recipe. INGREDIENTS on top, then STEPS. You gather, then you cook.': 'A recipe: INGREDIENTS first, then STEPS. Gather, then cook.',
  'Which line of the manual is about this? What does it say happens?': 'Which line is about this? What does it say happens?',
  'Watch Quill: \'Shake the bottle so that the paint mixes.\' Why shake? So that it mixes.': '\'Shake the bottle so that the paint mixes.\' So that tells why.',
  'Static lights the two lines that hold the answer. You read them and choose.': 'Static lights the two lines with the answer. Read, then choose.',
  'First, next, then, after that, last. Five steps, and a builder can follow every one.': 'First, next, then, after that, last. A builder can follow every step.',
  'The order comes from what the builder needs. The order words just make it easy to see.': 'The order comes from what the builder needs first.',
  '\'It\' and \'the side\' point at something only the writer can see. \'One foil corner\' is on the page.': 'Only the writer can see \'it\'. \'One foil corner\' is on the page.',
  '\'For example\' brings an example. Is the second part an example of the first?': '\'For example\' brings an example. Is the second part one?',
  '\'Also\' adds one more thing to do. Is the second part a thing to do, or a reason?': '\'Also\' adds one more thing to do. Is the second part a reason?',
  'A book cover is one way to hide it. \'For example\' shows the reader one.': '\'For example\' shows the reader one way, like a book cover.',
  '\'Because\' needs a reason after it. Is a book cover a reason, or one way to do it?': '\'Because\' needs a reason after it. Is a book cover a reason?',
  '\'So that\' needs what you want to happen. Is that what comes next?': '\'So that\' needs what you want to happen.',
  'Is the second wire an example of the first one, or one more thing to do?': 'Is the second wire an example, or one more thing to do?',
  'It tells what the thing is and what it does. That is a definition.': 'It says what the thing is and does. That is a definition.',
  'A list of things to gather goes under YOU WILL NEED. Now the builder can check it before starting.': 'Things to gather go under YOU WILL NEED.',
  'Static tries to DO the list. It \'does\' one index card. Nothing happens.': 'Static tries to DO the list. Nothing happens.',
  'Biscuit is a good dog. But every line of a how-to has to help the builder build.': 'Biscuit is a good dog. But every line must help the builder.',
  'A good ending tells the reader what they have now, and how to use it.': 'A good ending tells the reader what they have now.',
  'The label uses the same exact words as the steps: foil corner. Now the picture and the words agree.': 'The label uses the exact words from the steps: foil corner.',
  'Line 10 says they face each other. Line 12 says why: so that they touch when the card shuts.': 'Line 12 says why: so that they touch when the card shuts.',
  'A circuit needs the whole path. Line 11 is the step that puts the board in the loop.': 'A circuit needs the whole path. Line 11 puts the board in.',
  '\'Check that foil is touching foil, not tape.\' Headings help a reader find the right part fast.': 'Headings help a reader find the right part fast.',
  'Static slides the stick across the gap. The shop lamp lights. The press prints the whole manual, and it works.': 'The shop lamp lights. The whole manual prints, and it works!',
  'Short, exact and friendly. A good writer thinks about who will read the page.': 'Short, exact and friendly. A good writer thinks about the reader.',
};
// Lean: the one instruction line for each kind of moment (≤ 8 words). It says the goal in plain words; the key bar
// under the stage already says what each key does, so the line never names keys (doc 11 "Words on screen"). The keys
// that matter pulse once when the line changes.
const LEAN_ASK = {
  toy: 'Pick a word. Print it for Static.', orderFirst: 'Print the step Static needs first.', order: 'Print the step Static needs next.',
  logic: 'Pick the step that must come first.', exact: 'Pick the exact words. Print the line.', link: 'Pick the linking word that fits.',
  heading: 'Pick the heading for this list.', cut: 'Toss out the line that does not belong.', label: 'Pick the label for the arrow.',
  intro: 'Pick the best first sentence.', ending: 'Pick the ending that fits.', why: 'Pick the answer the manual gives.',
  audience: 'Pick the step a first grader can follow.', wall: 'Read each line out loud.', remix1: 'Find this part in your paper manual.',
  remix2: 'Build their switch from the words alone.', remixNum: 'Pick the step that stopped you.',
};
const LEAN_KEYS = { wall: ['right'], remix1: ['right', 'left'], remix2: ['space'], cut: ['right', 'space'] };
// Lean: kinds whose own question is content (it stays on the paper, above the line).
const LEAN_KEEP_ASK = new Set(['why', 'intro', 'label', 'logic', 'audience']);

const GAME_CSS = `
.hp-shell .s25-count{background:#fff;border:3px solid ${INK};box-shadow:0 3px 0 ${INK};color:${INK}}
.hp-shell .s25-count__l{color:${K.bananaDeep}}.hp-shell .s25-count__v{color:${INK}}
.hp-shell .s25-view{background:#9be7ff}
.mmk.hp-on .mmk-caption{left:auto;right:40px;top:146px;bottom:auto;transform:none;max-width:min(320px,26%);font-family:var(--font-read);font-size:var(--type-s);padding:3px 12px 4px;background:#fff;color:${INK};border:3px solid ${INK};box-shadow:3px 3px 0 ${INK}}
.hp-parts{position:absolute;left:12px;top:9px;display:flex;flex-wrap:wrap;gap:5px;max-width:calc(70% - 12px);z-index:3;pointer-events:none}
.hp-chip{display:flex;align-items:center;gap:4px;padding:1px 7px 2px;border-radius:10px;background:#fff;border:3px solid ${INK};box-shadow:0 3px 0 ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${INK};white-space:nowrap}
.hp-chip i{display:grid;place-items:center;width:15px;height:15px;border-radius:50%;border:2px solid ${INK};font-style:normal;font-family:var(--font-read);font-weight:800;font-size:10px;background:#fff;color:transparent}
.hp-chip.is-on{background:${K.limeHi}}.hp-chip.is-on i{color:${INK}}
.hp-chip.is-new{animation:hp-stamp .45s ease-out}
.hp-chip.is-ask{background:${K.bananaHi};transform:translateY(-2px)}
/* the key bar while Static acts: keys still work (any key skips a gag), so they only rest a little; never grey + dashed */
.hp-shell .s25-tool.hp-wait{filter:saturate(.7);opacity:.62;border-style:solid}

/* ── THE BENCH FRONT (the bottom of the stage): the front face of Static's workbench, in wood planks. A small banana
   press slot holds the line being written (paper, a hole, a type block in it, a roller on the left, a short lever on
   the right); under it, a groove in the wood holds the type blocks. Nothing else is DOM over the scene except the
   talk balloons and a few tags that hang on things. ── */
.hp-press{position:absolute;left:10px;right:10px;bottom:6px;z-index:2;pointer-events:none;display:flex;flex-direction:column;gap:5px;
  padding:6px 10px 6px;border:4px solid ${INK};border-radius:12px 12px 10px 10px;font-family:var(--font-read);color:${INK};
  background:repeating-linear-gradient(90deg,${K.wood} 0 150px,#b97a40 150px 154px);box-shadow:inset 0 7px 0 #e0a86c,inset 0 -6px 0 ${K.woodShade},0 4px 0 rgba(31,26,46,.35)}
.hp-press.is-hop{animation:hp-hop .45s ease-out}
.hp-pr-bed{position:relative;display:flex;flex-direction:column;gap:5px;min-height:0;padding:5px 58px 5px 48px;border:4px solid ${INK};border-radius:11px;
  background:linear-gradient(${K.bananaHi},${K.banana} 50%,${K.bananaShade});box-shadow:0 4px 0 ${K.bananaDark}}
.hp-pr-roller{position:absolute;z-index:4;left:10px;top:7px;bottom:7px;width:30px;border:4px solid ${INK};border-radius:14px;
  background:linear-gradient(90deg,#120e18,#3b3549 30%,#8c86a3 42%,#3b3549 55%,#120e18)}
.hp-press.is-roll .hp-pr-roller{animation:hp-roll .62s cubic-bezier(.45,.05,.4,1)}
@keyframes hp-roll{0%{transform:none}50%{transform:translateX(var(--roll,500px))}100%{transform:none}}
.hp-paper{position:relative;min-height:46px;overflow:hidden;padding:2px 16px 4px;border-radius:3px;background:${K.paper};border:3px solid ${INK};box-shadow:inset 0 -4px 0 #f3e7b6}
.hp-paper__in{display:flex;flex-direction:column;gap:4px}
.hp-pr-ink{position:absolute;inset:0;pointer-events:none;opacity:0;transform:scaleX(0);transform-origin:0 50%;
  background:linear-gradient(90deg,rgba(31,26,46,.04),rgba(31,26,46,.2) 80%,rgba(31,26,46,.5))}
.hp-press.is-roll .hp-pr-ink{animation:hp-ink .62s ease-out}
@keyframes hp-ink{0%{transform:scaleX(0);opacity:1}50%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}
/* Static reads the printed line word by word: a lime bar runs under it */
.hp-pr-readbar{position:absolute;left:16px;bottom:4px;height:6px;width:calc(100% - 32px);border-radius:3px;background:${K.limeUi};transform:scaleX(0);transform-origin:0 50%;opacity:0;pointer-events:none}
.hp-paper.is-read .hp-pr-readbar{animation:hp-readbar var(--rd,.6s) linear forwards}
@keyframes hp-readbar{0%{transform:scaleX(0);opacity:1}90%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:.0}}
.hp-pr-lever{position:absolute;z-index:4;right:12px;top:50%;width:34px;height:34px;margin-top:-6px}
.hp-pr-hub{position:absolute;inset:0;z-index:2;border-radius:50%;border:4px solid ${INK};background:radial-gradient(circle at 38% 35%,${K.bananaHi},${K.banana} 55%,${K.bananaShade})}
.hp-pr-arm{position:absolute;left:50%;bottom:50%;width:12px;height:var(--arm,40px);margin-left:-6px;border:3px solid ${INK};border-radius:7px;
  background:linear-gradient(90deg,${K.grayDeep},${K.gray} 50%,${K.grayDeep});transform-origin:50% 100%;transform:rotate(var(--lev,28deg))}
.hp-pr-knob{position:absolute;left:50%;top:-20px;width:28px;height:28px;margin-left:-14px;border-radius:50%;border:3px solid ${INK};
  background:radial-gradient(circle at 34% 30%,#ff9aa8,${K.red} 52%,${K.redDeep})}
.hp-pr-knob .hp-pill{position:absolute;right:calc(100% + 6px);bottom:0;transform:rotate(calc(-1 * var(--lev,28deg)))}
.hp-pr-clip{position:absolute;z-index:5;left:-10px;top:-14px;width:54px;height:40px;display:none;transform:rotate(-18deg)}
.hp-press.is-sideclip .hp-pr-clip{display:block;animation:hp-stamp .4s ease-out}
/* the groove of type blocks */
.hp-tray{position:relative;z-index:3;flex:none;display:flex;flex-wrap:wrap;gap:12px 14px;justify-content:center;align-items:flex-end;min-height:30px;padding:7px 12px 4px;
  border-radius:10px;background:linear-gradient(#6f4422,#8a5a2e);box-shadow:inset 0 6px 0 rgba(0,0,0,.28),0 2px 0 #e0a86c}
.hp-tray.is-col{display:grid;grid-template-columns:repeat(var(--cols,3),minmax(0,1fr));gap:10px 12px;align-items:stretch;padding:10px 12px 11px}
.hp-tray.is-empty{display:none}
/* a type block: a paper face on a wooden body, with an ink outline round both */
.hp-tb{position:relative;display:flex;align-items:center;gap:8px;padding:4px 16px 5px;border-radius:8px;background:${K.paper};border:3px solid ${INK};
  box-shadow:0 6px 0 ${K.cardboard},0 6px 0 3px ${INK};font-weight:700;font-size:23px;line-height:1.2;color:${INK};transition:transform .14s,box-shadow .14s;margin-bottom:6px}
.hp-tb::before{content:'';position:absolute;right:6px;top:5px;width:5px;height:5px;border-radius:50%;background:#d9cfa8}
.hp-tray.is-col .hp-tb{align-items:flex-start;font-weight:600;font-size:17px;line-height:1.22;padding:4px 10px 5px;min-width:0}
.hp-tray.is-col .hp-tb > span:last-child{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.hp-tray.is-col.is-one .hp-tb > span:last-child{-webkit-line-clamp:1}
.hp-tb .hp-n{flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:${K.bananaHi};border:2px solid ${INK};font-family:var(--font-key);font-size:11px}
.hp-tb.is-on{transform:translateY(-7px);background:#fff;box-shadow:0 13px 0 ${K.cardboard},0 13px 0 3px ${INK},0 0 0 3px #fff,0 0 0 7px ${K.limeUi}}
.hp-tb.is-on::after{content:'';position:absolute;left:50%;top:-22px;width:18px;height:12px;margin-left:-9px;background:#fff;clip-path:polygon(50% 100%,100% 0,0 0);filter:drop-shadow(0 0 0 ${INK})}
.hp-tray.is-col .hp-tb.is-on::after{display:none}
.hp-tb.is-gone{opacity:.35}
.hp-tb.is-gone::before{content:'';position:absolute;left:4%;right:4%;top:46%;width:auto;height:5px;border-radius:3px;background:${K.red};transform:rotate(-3deg)}
.hp-tb .hp-fw{background:${K.bananaHi};border-radius:5px;padding:0 3px;box-shadow:0 0 0 2px ${INK}}
.hp-tb.is-wob{animation:hp-wobx .36s ease-in-out 3}
.hp-keys{display:flex;gap:8px;align-items:center;justify-content:center;width:max-content;margin:0 auto;padding:1px 12px;border-radius:9px;background:#fff3c4;border:3px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${INK}}
.hp-keys .s25-key{transform:scale(.8);margin:-3px 0}
.hp-pr-keys:empty{display:none}
/* the default shell's kicker + question: a cream label on the press slot, above the paper */
.hp-pr-head:empty{display:none}
.hp-bed__head{display:flex;align-items:center;gap:10px;min-height:26px;padding:1px 8px;border-radius:6px;background:#fff3c4;border:3px solid ${INK}}
.hp-kick{flex:none;padding:0 9px 1px;border-radius:8px;background:${K.banana};border:3px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${INK}}
.hp-ask{flex:1 1 auto;font-weight:700;font-size:var(--type-s);line-height:1.2}
.hp-read{flex:none;display:flex;align-items:center;gap:5px;padding:1px 8px 2px;border-radius:9px;background:#fff;border:2px dashed ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${INK}}
.hp-read svg{width:16px;height:16px}
/* the words on the paper */
.hp-line{font-weight:600;font-size:30px;line-height:1.42;color:${INK}}
.hp-line.is-mid{font-size:29px}.hp-line.is-long{font-size:28px;line-height:1.38}
.hp-hole{display:inline-block;padding:1px 6px 3px;border-radius:12px;background:#e9e4d4;box-shadow:inset 0 4px 0 rgba(31,26,46,.22);line-height:1.15}
.hp-blk{display:inline-block;padding:0 12px 2px;border-radius:8px;background:#fff;border:3px solid ${INK};box-shadow:0 4px 0 ${K.cardboard},0 4px 0 3px ${INK},0 0 0 3px #fff,0 0 0 6px ${K.limeUi};line-height:1.2}
.hp-blk.is-in{animation:hp-drop .18s ease-out}
.hp-blk.is-inl{animation:hp-inl .2s ease-out}.hp-blk.is-inr{animation:hp-inr .2s ease-out}
.hp-blk.is-wob{animation:hp-wob .36s ease-in-out 4;border-color:${K.red};background:#fff0f2;box-shadow:0 4px 0 ${INK}}
.hp-blk.is-wobx{animation:hp-wobx .36s ease-in-out 4;border-color:${K.red};background:#fff0f2;box-shadow:0 4px 0 ${INK}}
.hp-blk.is-exact{background:${K.limeHi};box-shadow:0 4px 0 ${INK}}
.hp-blk.is-blank{min-width:140px;color:transparent;box-shadow:0 4px 0 ${INK}}
.hp-hole.is-wrap{display:inline;padding:0;background:none;box-shadow:none}
.hp-hole.is-wrap .hp-blk{display:inline;padding:0 6px 1px;border:none;border-radius:4px;-webkit-box-decoration-break:clone;box-decoration-break:clone;line-height:1.4;
  background:#ecffd2;box-shadow:inset 0 -4px 0 ${K.limeUi}}
.hp-hole.is-wrap .hp-blk.is-wob,.hp-hole.is-wrap .hp-blk.is-wobx{background:#ffe3e8;box-shadow:inset 0 -4px 0 ${K.red};text-decoration:underline wavy ${K.red} 2px;text-underline-offset:5px}
.hp-hole.is-wrap .hp-blk.is-in,.hp-hole.is-wrap .hp-blk.is-inl,.hp-hole.is-wrap .hp-blk.is-inr{animation:none}
.hp-wob{display:inline-block;animation:hp-wob .36s ease-in-out 3;text-decoration:underline wavy ${K.red} 2px;text-underline-offset:6px}
[data-motion=reduced] .hp-blk.is-wob,[data-motion=reduced] .hp-blk.is-wobx,[data-motion=reduced] .hp-wob{animation:none;text-decoration:underline wavy ${K.red} 3px;text-underline-offset:6px}
.hp-pic{display:inline-block;width:.86em;height:.86em;margin:0 2px 0 5px;vertical-align:-.08em}
.hp-steptag{display:inline-block;margin-right:10px;padding:0 9px 1px;border-radius:8px;background:${K.banana};border:3px solid ${INK};font-family:var(--font-shout);font-size:14px;line-height:1.5;vertical-align:.3em}
.hp-title{font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label);color:${K.bananaDeep}}
.hp-trow{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.hp-story{font-weight:600;font-size:var(--type-s);line-height:1.3;color:#3d3654;margin-bottom:3px}
/* link: the two halves of the sentence are two carts on the paper; the linking word sits in the hole between them */
.hp-half{display:inline;transition:none}
.hp-line.is-join .hp-half,.hp-line.is-bump .hp-half{display:inline-block}
.hp-line.is-join .hp-half.is-a{animation:hp-joinL .4s ease-out}.hp-line.is-join .hp-half.is-b{animation:hp-joinR .4s ease-out}
.hp-line.is-bump .hp-half.is-a{animation:hp-bumpL .5s ease-in-out 2}.hp-line.is-bump .hp-half.is-b{animation:hp-bumpR .5s ease-in-out 2}
[data-motion=reduced] .hp-half{animation:none!important}
.hp-list{display:flex;flex-direction:column;gap:2px;padding-left:22px}
.hp-list.is-cols{display:grid;grid-template-columns:1fr 1fr;column-gap:22px}.hp-list.is-cols .hp-row.is-lit{grid-column:1/-1}.hp-list.is-cols3{display:grid;grid-template-columns:1fr 1fr 1fr;column-gap:18px}
.hp-row{position:relative;display:flex;align-items:baseline;gap:10px;padding:1px 10px 2px;border-radius:9px;font-weight:600;font-size:22px;line-height:1.3;transition:transform .25s,opacity .25s;min-width:0}
.hp-row > span:last-child{min-width:0}
.hp-row .hp-ln{flex:none;display:grid;place-items:center;min-width:28px;height:26px;padding:0 4px;border-radius:8px;background:#fff;border:2px solid ${INK};font-family:var(--font-key);font-size:13px}
.hp-row.is-lit{background:${K.limeHi};box-shadow:0 0 0 3px ${INK}}
.hp-row.is-lit::before{content:'';position:absolute;left:-22px;top:50%;margin-top:-8px;width:13px;height:16px;background:${INK};clip-path:polygon(0 0,100% 50%,0 100%)}
.hp-row.is-proof{background:${K.bananaHi};box-shadow:0 0 0 3px ${INK}}
.hp-row.is-toss{animation:hp-toss .7s ease-in forwards}
.hp-row.is-kept .hp-ln{background:${K.limeHi}}
.hp-row.is-small{font-size:18px}
.hp-row.is-dim{font-size:17px;color:#6b6585}.hp-row.is-dim > span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hp-row.is-big{font-size:27px}
[data-motion=reduced] .hp-row.is-toss{animation:none;opacity:.2;text-decoration:line-through}
.hp-bar{display:flex;align-items:center;gap:8px;align-self:flex-start;min-width:260px;padding:2px 12px;border-radius:8px;background:${K.banana};border:3px solid ${INK};font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label)}
.hp-bar.is-stamp{animation:hp-stampin .4s ease-out}
.hp-bar .hp-blk{font-family:var(--font-label);letter-spacing:var(--track-label);font-size:var(--type-s)}
.hp-sec{display:flex;gap:6px;flex-wrap:wrap}
.hp-sec span{padding:0 8px 1px;border-radius:8px;border:2px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);background:#fff}
.hp-sec span.is-on{background:${K.banana}}.hp-sec span.is-read{background:${K.limeHi}}
.hp-label{display:flex;align-items:center;gap:16px}
.hp-label svg{flex:none;width:130px;height:auto}
/* talk balloons: beside the speaker's head, a tail pointing at them, never over the bench front */
.hp-bal{position:absolute;left:0;top:0;z-index:5;width:max-content;max-width:var(--bw,320px);padding:9px 15px 10px;border-radius:20px;background:#fff;border:4px solid ${INK};
  box-shadow:4px 4px 0 ${INK};font-family:var(--font-read);font-weight:600;font-size:var(--type-m);line-height:1.25;color:${INK};pointer-events:none}
.hp-bal__tail{position:absolute;left:-4px;top:-4px;overflow:visible;pointer-events:none}
.hp-bal__tail path{fill:#fff;stroke:${INK};stroke-width:4;stroke-linejoin:round}
.hp-bal.is-in{animation:hp-balin .22s ease-out}
.hp-bal .hp-say__k{display:inline-block;margin:0 6px 2px 0;padding:0 8px 1px;border-radius:7px;background:${K.banana};border:2px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label)}
@keyframes hp-balin{0%{transform:scale(.85)}100%{transform:none}}
/* things that hang on things in the scene: the tag on the lamp, YOU WILL NEED on the parts, the page Static holds up */
.hp-lamptag{position:relative;padding:2px 10px 3px;border-radius:6px;background:#fff;border:3px solid ${K.red};color:${K.red};font-family:var(--font-shout);font-size:var(--type-xs);line-height:1.3;white-space:nowrap;transform:rotate(-6deg);box-shadow:2px 2px 0 ${INK}}
.hp-lamptag::before{content:'';position:absolute;left:50%;top:-14px;width:3px;height:12px;background:${INK}}
.hp-lamptag.is-on{border-color:${K.greenDeep};color:${K.greenDeep};background:${K.limeHi};transform:rotate(4deg)}
.hp-lamptag.is-in{animation:hp-swingin .5s ease-out}
.hp-needtag{padding:1px 9px 2px;border-radius:5px;background:${K.banana};border:3px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${INK};white-space:nowrap;box-shadow:2px 2px 0 ${INK}}
.hp-needtag.is-in{animation:hp-stamp .45s ease-out}
.hp-pill{padding:2px 10px 3px;border-radius:999px;background:#fff;border:3px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${INK};white-space:nowrap}
.hp-held{padding:3px 12px 4px;border-radius:4px;background:#fff;border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};font-family:var(--font-shout);font-size:24px;color:${INK};transform:rotate(-4deg)}
.hp-held.is-in{animation:hp-stamp .4s ease-out}
.hp-fly{position:absolute;z-index:4;padding:5px 10px;border-radius:3px;background:${K.paper};border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};font-family:var(--font-read);font-weight:600;font-size:15px;color:${INK};
  pointer-events:none;transform-origin:0 0;transition:transform .45s cubic-bezier(.4,.1,.5,1),opacity .45s;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hp-cert{display:flex;flex-direction:column;align-items:center;gap:4px;padding:2px 0}
.hp-cert__t{padding:2px 18px 4px;border-radius:12px;border:5px solid ${K.greenDeep};color:${K.greenDeep};background:${K.limeHi};font-family:var(--font-shout);font-size:30px;transform:rotate(-2deg);animation:hp-stampin .45s ease-out}
.hp-cert__t.is-open{border-color:${K.red};color:${K.red};background:#fff0f2;transform:rotate(3deg)}
.hp-cert__l{font-weight:600;font-size:var(--type-s);color:#3d3654;text-align:center}
.hp-cert__line{width:min(420px,80%);height:0;border-bottom:3px dashed ${INK};margin:6px 0}
@keyframes hp-stamp{0%{transform:scale(1.5) rotate(-8deg)}60%{transform:scale(.93) rotate(2deg)}100%{transform:none}}
@keyframes hp-stampin{0%{transform:scale(1.7) rotate(-10deg);opacity:0}60%{transform:scale(.94) rotate(-3deg);opacity:1}100%{transform:rotate(-4deg)}}
@keyframes hp-swingin{0%{transform:rotate(-30deg) translateY(-12px);opacity:0}50%{transform:rotate(8deg);opacity:1}75%{transform:rotate(-10deg)}100%{transform:rotate(-6deg)}}
@keyframes hp-drop{0%{transform:translateY(-14px)}70%{transform:translateY(2px)}100%{transform:none}}
@keyframes hp-inl{0%{transform:translateX(-40px);opacity:.2}75%{transform:translateX(3px);opacity:1}100%{transform:none}}
@keyframes hp-inr{0%{transform:translateX(40px);opacity:.2}75%{transform:translateX(-3px);opacity:1}100%{transform:none}}
@keyframes hp-wob{0%,100%{transform:rotate(0)}25%{transform:rotate(-6deg)}75%{transform:rotate(6deg)}}
@keyframes hp-wobx{0%,100%{transform:none}25%{transform:translateX(-6px) rotate(-1deg)}75%{transform:translateX(6px) rotate(1deg)}}
@keyframes hp-hop{0%,100%{transform:none}40%{transform:translateY(-8px)}70%{transform:translateY(2px)}}
@keyframes hp-joinL{0%{transform:translateX(-26px)}80%{transform:translateX(3px)}100%{transform:none}}
@keyframes hp-joinR{0%{transform:translateX(26px)}80%{transform:translateX(-3px)}100%{transform:none}}
@keyframes hp-bumpL{0%,100%{transform:none}45%{transform:translateX(16px) rotate(2deg)}60%{transform:translateX(-10px)}}
@keyframes hp-bumpR{0%,100%{transform:none}45%{transform:translateX(-16px) rotate(-2deg)}60%{transform:translateX(10px)}}
@keyframes hp-toss{0%{transform:none;opacity:1}30%{transform:translate(30px,-8px) rotate(6deg)}100%{transform:translate(160px,120px) rotate(28deg);opacity:0}}
[data-motion=reduced] .hp-press,[data-motion=reduced] .hp-press *{animation:none!important}
/* lean (docs/design/11): bigger words */
.hp-lean .hp-line,.hp-lean .hp-line.is-mid,.hp-lean .hp-line.is-long{font-size:var(--type-l);line-height:1.35}
.hp-lean .hp-tb{font-size:var(--type-m)}
.hp-lean .hp-tray.is-col .hp-tb{font-size:18px}
.hp-lean .hp-tb .hp-n{display:none}
.hp-lean .hp-bal{font-size:var(--type-s)}   /* tight: the balloon sits over the shop, beside the lamp */   /* show less: the block is picked by its words, not a number */
/* too tall for the bench front: the story, the blocks and the rows give way first; the line keeps ≥ 28 px */
.hp-press.is-tight .hp-story{font-size:17px}.hp-press.is-tight .hp-tray.is-col .hp-tb{font-size:16px;padding:3px 9px 4px}
.hp-press.is-tight .hp-row{font-size:19px}.hp-press.is-tight .hp-row.is-big{font-size:24px}.hp-press.is-tight .hp-row.is-dim{font-size:15px}
.hp-press.is-tight .hp-tb{font-size:21px}.hp-press.is-tight .hp-tray{padding-top:7px;padding-bottom:8px}
.hp-press.is-tighter .hp-line,.hp-lean .hp-press.is-tighter .hp-line{font-size:28px;line-height:1.3}
.hp-press.is-tighter .hp-tray.is-col:not(.is-one) .hp-tb > span:last-child{-webkit-line-clamp:2}.hp-press.is-tighter .hp-row{font-size:17px}
.hp-press.is-tighter .hp-row.is-big{font-size:22px}.hp-press.is-tighter .hp-story{font-size:16px;line-height:1.2}
.hp-press.is-tighter{gap:5px;padding-top:6px;padding-bottom:6px}
@media (max-width:1150px){
  .hp-parts{max-width:calc(68% - 12px);gap:4px}.hp-chip{font-size:12px;padding:1px 5px 2px;letter-spacing:var(--track-label);border-width:2px}
  .hp-chip i{display:none}.hp-chip.is-on::before{content:'✓';font-family:var(--font-read);font-weight:800;font-size:11px}
  .hp-line,.hp-lean .hp-line{font-size:29px}.hp-line.is-mid,.hp-lean .hp-line.is-mid{font-size:28px}.hp-line.is-long,.hp-lean .hp-line.is-long{font-size:28px}
  .hp-ask{font-size:var(--type-xs)}.hp-read{display:none}.hp-tb,.hp-lean .hp-tb{font-size:21px}.hp-tray.is-col .hp-tb,.hp-lean .hp-tray.is-col .hp-tb{font-size:16px}
  .hp-row{font-size:19px}.hp-story{font-size:17px}.hp-bal{font-size:var(--type-s)}
}
`;


// little pictures for exact words (spec §6: words that are exact each carry a small picture of what they name)
const PIC = {
  foil: `<svg class="hp-pic" viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="14" height="14" rx="2" fill="${K.silver}" stroke="${INK}" stroke-width="2.4"/><path d="M6 7l4-2M7 12l6-4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  card: `<svg class="hp-pic" viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="4" width="16" height="12" rx="1.5" fill="#fff" stroke="${INK}" stroke-width="2.4"/><path d="M10 4v12" stroke="${INK}" stroke-width="1.6" stroke-dasharray="2 2"/></svg>`,
  corner: `<svg class="hp-pic" viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="11" height="16" fill="#fff" stroke="${INK}" stroke-width="2.2"/><rect x="8" y="10" width="10" height="8" fill="${K.silver}" stroke="${INK}" stroke-width="2.2"/></svg>`,
  clip: `<svg class="hp-pic" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 12l9-7 7 3-8 9z" fill="${K.red}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/></svg>`,
  fold: `<svg class="hp-pic" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 15l7-3 7 3V5l-7-3-7 3z" fill="#fff" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path d="M10 2v10" stroke="${INK}" stroke-width="2"/></svg>`,
  gap: `<svg class="hp-pic" viewBox="0 0 20 20" aria-hidden="true"><rect x="1" y="6" width="6" height="8" fill="${K.silver}" stroke="${INK}" stroke-width="2"/><rect x="13" y="6" width="6" height="8" fill="${K.silver}" stroke="${INK}" stroke-width="2"/><path d="M8 10h4" stroke="${INK}" stroke-width="2"/></svg>`,
};
const PIC_WORDS = [[/\b(one foil corner|foil corners?)\b/i, 'corner'], [/\b(\d|one|two|the other) foil squares?\b|\bfoil squares?\b/i, 'foil'], [/\bindex card\b/i, 'card'], [/\bfold\b/i, 'fold'],
  [/\balligator clips?\b|\bclips?\b(?= EARTH)/i, 'clip'], [/\ba gap as wide as your finger\b/i, 'gap']];

const SPEAKER = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8h3l4-4v12l-4-4H3z" fill="${INK}"/><path d="M13 7q2 3 0 6M15.5 5q4 5 0 10" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/></svg>`;

// ── sound (docs/design/09-MUSIC-AND-SOUND.md) ──
// The kit plays the rail press notes (BACK and NEXT only: mi and la, a little two-note rock as the type slides), the card
// stingers and the focus bed (game0…game4 by level). PRESS has its own sound, the signature ka-CHUNK. Recipes in the
// doc's style (§3.1): a bright transient + a tuned body in the music's key, varied every play, rate-limited, skipped
// when sound is off. voice(name, minGapSeconds, fn(E), delaySeconds = 0); E: T(tone) N(noise) hz(midi) sc pen rv.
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
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);

export function mount(root, ctx) {
  const { kit } = ctx;
  const { keys, sfx, hud } = kit;
  const C = Object.assign({}, FALLBACK, ctx.config || {});
  if (!(Array.isArray(C.levels) && C.levels.length && C.levels[0].items)) C.levels = FALLBACK.levels;
  if (C.levels === FALLBACK.levels) { C.texts = FALLBACK.texts; C.stars = FALLBACK.stars; }
  const texts = Object.assign({}, FALLBACK.texts, C.texts || {});
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, C.captions || {});
  const hintsCfg = C.hints || {};
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const levels = C.levels;
  const isRemix = ctx.mode === 'remix';
  const params = new URLSearchParams(window.location.search);
  const playAll = !!params.get('all');
  const seedBase = params.get('seed') || C.seed || 707;
  const quick = params.get('seed') === 'test';          // tests: the gags still run, shorter
  const rm = () => !!kit.reducedMotion;
  const ts = () => (kit.settings && kit.settings.timeScale) || 1;
  const fewer = () => !!(kit.settings && kit.settings.fewerSounds);
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const LEAN = kit.ui === 'lean';                       // the lean screen (?ui=lean, docs/design/11)
  // both screens (doc 12): balloons use the short hand-written lines (≤ 12 words, same meaning)
  const lean = (t) => leanLine(t, LEAN_SAY);
  const L = (key, o) => fill(lean(lines[key] || LINES[key] || ''), o || {});
  const store = ctx.store || null;
  const sget = (k, fb) => { try { return store ? store.get(k, fb) : fb; } catch (_) { return fb; } };
  const sset = (k, v) => { try { if (store) store.set(k, v); } catch (_) { /* optional */ } };
  let partLabels = ['TITLE', 'WHAT IT IS', 'YOU WILL NEED', 'STEPS', 'ORDER WORDS', 'WHY IT WORKS', 'ENDING'];
  { const m = /([A-Z][A-Z ,]+[A-Z])\.?\s*$/.exec(String((C.model && C.model.parts) || '')); const p = m ? m[1].split(/,\s*/) : []; if (p.length === 7) partLabels = p; }

  // ── state ──
  const G = {
    phase: 'boot', li: 0, ii: 0, item: null, list: [], busy: false, queue: [], log: [], completed: false, startLi: 0, recapped: false,
    toyDone: false, toyT: 0, toyPresses: 0, spec: null, sel: 0, gone: new Set(), printed: [], repair: 0,
    firstWrong: false, misses: 0, rung: 0, rungAt: -99, idle: 0, usedHint: false, noHints: false, noHintsNext: false,
    parts: {}, bench: new Set(), benchKind: 'flap', lampOn: false, lampK: 0, lampSwing: -9, frontA: 0, stickK: 0, pops: {}, gag: null, cardTemp: false, shutTemp: null,
    pages: [], wallI: 0, wallMax: 0, wallRows: [], skip: false, botMiss: {}, lastSpaceMs: -1e9, spaceHeld: 0, moodT: 0, lastSay: '',
    spicyDone: false, afterSpicy: false, rx: null,
  };
  let run = 0, alive = true;
  const ok = (my) => my === run && alive;
  const it0 = () => G.item || {};
  const textOf = (it) => texts[(it && it.text) || (G.benchKind === 'slide' ? 'slide' : 'flap')] || texts.flap;

  // ── stage ──
  const RAIL = [{ key: 'left', label: '◀ BACK', color: K.white }, { key: 'right', label: 'NEXT ▶', color: K.white }, { key: 'space', label: 'PRESS', color: K.limeUi }];
  const S = createStage25d(root, kit, {
    frame: K.banana, frameDark: K.bananaDark, frameInk: INK,     // ELA = banana clip (brand.css --path-ela): light frame, dark ink
    label: 'Static\'s workbench in the print shop at Story Harbor: Static, in safety goggles, builds a switch in the middle of the bench under a dark shop lamp, the parts in a row behind it, Quill leaning on the left end; on the bench\'s front, a small press slot holds the line being written and a groove holds the type blocks',
    rail: RAIL, pressSound: ['left', 'right'],                    // BACK and NEXT rock on mi and la; PRESS is the ka-CHUNK
    scanKeys: () => ['left', 'right', 'space'],
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    hud: [{ id: 'parts', label: 'PARTS', value: '0/7' }, { id: 'first', label: 'FIRST PULL', value: 0 }],
    district: 'ela',
    // the workbench fills the stage: the bench top sits ~62% down, the build and the lamp in the middle, the bench's front
    // face (the DOM band: press slot + type blocks) covers the bottom third
    // lean: the bench front is short now (≤ 40%), so the camera sits a little higher and the lamp hangs whole in view
    camera: LEAN ? { fov: 22, tilt: 24, target: [0.0, 3.8, 0], fit: [18.8, 10.4], sway: 0.05 } : { fov: 22, tilt: 24, target: [0.0, 3.35, 0], fit: [18.8, 9.7], sway: 0.05 },
    sky: ['#39c8ff', '#9be7ff', '#d8f6ff'],
    say: (t) => say(t, 'puzzled'),
    lean: true,                                   // lean: no host face on the strip ("one face, one place": Quill stands in the scene)
  });
  const T = S.THREE;
  // Juice limits (docs/design/09 §4): shake ≤ 4 px, at most once per 500 ms, never on a wrong answer; hit-stop 40–80 ms on
  // successes only, off with "Less motion" and "Slower".
  let lastShake = -9;
  const shake = (px) => { if (S.time - lastShake < 0.5) return; lastShake = S.time; S.bump(Math.min(4, px)); };
  const hitStop = (ms) => { if (!S.reducedMotion && !(kit.settings && kit.settings.slower)) S.hitPause(Math.max(40, Math.min(80, ms))); };
  const voice = makeVoice(sfx);
  S.shell.classList.add('hp-shell');
  if (kit.el) kit.el.classList.add('hp-on');
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  const lights = { hemi: null, dir: null };
  for (const L2 of S.scene.children) {   // the sky light warms with the shop lamp (lampGlow); the sun stays the kit's
    if (L2.isHemisphereLight) { L2.intensity = 1.85; L2.groundColor.set('#fff0d0'); lights.hemi = L2; }
    else if (L2.isDirectionalLight) lights.dir = L2;
  }
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  const GLYPH = {
    left: `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true"><rect x="13" y="9" width="17" height="16" rx="3" fill="#fff" stroke="${INK}" stroke-width="3"/><path d="M11 17H3M7 12l-5 5 5 5" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    right: `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true"><rect x="4" y="9" width="17" height="16" rx="3" fill="#fff" stroke="${INK}" stroke-width="3"/><path d="M23 17h8M27 12l5 5-5 5" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    space: `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true"><path d="M21 4l8 11" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><circle cx="20" cy="4" r="3.5" fill="${K.red}" stroke="${INK}" stroke-width="2"/><rect x="4" y="15" width="24" height="8" rx="3" fill="${K.banana}" stroke="${INK}" stroke-width="3"/><rect x="3" y="26" width="26" height="5" rx="2" fill="#fff" stroke="${INK}" stroke-width="2.5"/></svg>`,
  };
  if (!S.lean) for (const k of ['left', 'right', 'space']) { const b = railBtn(k); const g = b && b.querySelector('.s25-tool__glyph'); if (g) { g.innerHTML = GLYPH[k]; g.classList.remove('is-word'); } }
  if (S.lean) S.shell.classList.add('hp-lean');

  // ── the print shop by day: a back wall with a harbor window, the drying string, the workbench, the lamp ──
  S.backdrop({ hills: [K.lime, K.green, K.limeHi, K.greenHi], clouds: 3, trees: false });
  S.box(64, 16, 0.6, { color: '#fff6dc', at: [0, 8, -7.2] });
  S.box(64, 0.7, 0.8, { color: K.bananaShade, at: [0, 0.35, -6.8] });
  const winTex = (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.62); sky.addColorStop(0, '#39c8ff'); sky.addColorStop(1, '#bff1ff');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2ee6e6'; g.fillRect(0, h * 0.62, w, h * 0.38);
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.lineCap = 'round';
    for (let k = 0; k < 6; k++) { const y = h * 0.7 + k * h * 0.05, x = (k * 173) % (w * 0.8); g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.12, y); g.stroke(); }
    g.fillStyle = '#ffffff'; for (const [cx, cy, r] of [[w * 0.2, h * 0.2, 34], [w * 0.27, h * 0.18, 44], [w * 0.7, h * 0.28, 30], [w * 0.76, h * 0.25, 40]]) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); }
    // a little lighthouse on the far point and a sailboat (Story Harbor)
    g.lineWidth = 5; g.strokeStyle = INK;
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(w * 0.83, h * 0.62); g.lineTo(w * 0.86, h * 0.32); g.lineTo(w * 0.9, h * 0.32); g.lineTo(w * 0.93, h * 0.62); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = K.red; g.fillRect(w * 0.855, h * 0.42, w * 0.05, h * 0.05); g.strokeRect(w * 0.855, h * 0.42, w * 0.05, h * 0.05);
    g.fillStyle = K.banana; g.beginPath(); g.arc(w * 0.88, h * 0.3, 14, 0, 7); g.fill(); g.stroke();
    g.fillStyle = K.red; g.beginPath(); g.moveTo(w * 0.3, h * 0.7); g.lineTo(w * 0.46, h * 0.7); g.lineTo(w * 0.43, h * 0.76); g.lineTo(w * 0.33, h * 0.76); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(w * 0.38, h * 0.68); g.lineTo(w * 0.38, h * 0.42); g.lineTo(w * 0.45, h * 0.66); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 18; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.lineWidth = 10; g.stroke();
    g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  };
  S.mat2d(7.4, 5.2, winTex, { upright: true, at: [-6.4, 8.2, -6.85], px: 46 });
  const LV = { a: 0, v: 0 };           // the press slot's short lever: swings down on a pull, springs back
  // the workbench (its front face is the DOM band) and the Makey Makey on it
  S.box(BENCH.w, 0.5, BENCH.d, { color: K.wood, at: [BENCH.x, BENCH.top - 0.25, BENCH.z], r: 0.08 });
  S.box(BENCH.w, 2.6, 0.3, { color: K.woodShade, at: [BENCH.x, BENCH.top - 1.8, BENCH.z + BENCH.d / 2 - 0.2] });
  const board = S.box(2.0, 0.26, 1.3, { color: K.red, at: [BOARD.x, BENCH.top + 0.13, BOARD.z], r: 0.06 });
  S.box(1.4, 0.06, 0.24, { color: K.white, at: [BOARD.x, BENCH.top + 0.28, BOARD.z + 0.2] });
  void board;
  // the shop lamp right over the switch: a cord, an orange shade, a bulb that lights, a cone of light, a halo and a warm pool
  const LAMP_TOP = 15, LAMP_LIFT = LEAN ? 0.55 : 0;   // lean: it hangs a little higher, clear of the card
  const lampG = S.group({ at: [LAMP.x, LAMP_TOP, LAMP.z] });
  S.cyl(0.06, 0.06, LAMP_TOP - LAMP.y - 0.9, { color: K.grayDeep, parent: lampG, at: [0, -(LAMP_TOP - LAMP.y - 0.9) / 2, 0], seg: 5 }).userData.noShadow = true;   // no streak on the back wall
  const shade = S.cone(1.05, 0.85, { color: K.orange, parent: lampG, at: [0, -(LAMP_TOP - LAMP.y) + 0.45, 0], seg: 16 });
  const bulbOff = S.mat(LEAN ? '#5a5470' : '#d8d2c0'), bulbOn = new T.MeshBasicMaterial({ color: '#fff6a0' });
  const bulb = S.sphere(0.38, { parent: lampG, at: [0, -(LAMP_TOP - LAMP.y), 0], seg: 12, mat: bulbOff });
  shade.userData.noShadow = true; bulb.userData.noShadow = true;   // the hanging lamp leaves no smudge on the back wall
  // lean: the lamp is the goal, so it reads at a glance: a bigger shade and a big dark bulb hanging under it
  if (LEAN) { shade.scale.setScalar(1.2); bulb.scale.setScalar(1.4); bulb.position.y -= 0.12; lampG.position.y += LAMP_LIFT; }
  const glow = new T.Mesh(new T.CircleGeometry(1, 28), new T.MeshBasicMaterial({ color: '#fff27a', transparent: true, opacity: 0, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.set(LAMP.x, BENCH.top + 0.03, SW.z + 0.3); glow.scale.set(4.2, 2.8, 1); glow.visible = false; S.scene.add(glow);
  const coneH = LAMP.y - 0.2 - BENCH.top;
  const beam = new T.Mesh(new T.ConeGeometry(3.4, coneH, 28, 1, true), new T.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide }));
  beam.position.set(LAMP.x, BENCH.top + coneH / 2, LAMP.z); beam.visible = false; S.scene.add(beam);
  const haloTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(255,250,200,1)'); r.addColorStop(0.35, 'rgba(255,236,120,.65)'); r.addColorStop(1, 'rgba(255,220,80,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
  const halo = new T.Sprite(new T.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, opacity: 0 }));
  halo.position.set(LAMP.x, LAMP.y + LAMP_LIFT, LAMP.z + 0.3); halo.scale.set(4, 4, 1); halo.visible = false; S.scene.add(halo);
  // the drying string and its pages, across the back wall on the right (instanced: pages, pegs, heading bars, text rows)
  const STR = { x0: 4.2, x1: 12.4, y: 10.4, z: -6.2 };
  S.box(STR.x1 - STR.x0, 0.05, 0.05, { color: K.grayDeep, at: [(STR.x0 + STR.x1) / 2, STR.y, STR.z] }).userData.noShadow = true;
  const pgM = S.instanced(S.geo.box(0.72, 0.96, 0.03), S.mat('#ffffff'), 24, { colors: true });
  const pegM = S.instanced(S.geo.box(0.12, 0.3, 0.08), S.mat('#ffffff'), 24, { colors: true });
  const barM = S.instanced(S.geo.box(0.56, 0.12, 0.02), S.mat('#ffffff'), 24, { colors: true });
  const rowM = S.instanced(S.geo.box(0.5, 0.05, 0.02), S.mat('#ffffff'), 72, { colors: true });
  for (const m of [pgM, pegM, barM, rowM]) m.mesh.userData.noShadow = true;   // a metre off the wall their sun shadow read as a smudge
  // characters
  function drawStatic(g, W, H, mood) {
    drawTo(g, 'static', mood, W / 2, H / 2, W * 0.98);
    const s = (W * 0.98) / 100, X = (u) => W / 2 + (u - 50) * s, Y = (v) => H / 2 + (v - 50) * s;
    // safety goggles pushed up on the fuzz: a strap, two cyan lenses with ink rims
    g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 6 * s;
    g.beginPath(); g.moveTo(X(18), Y(43)); g.quadraticCurveTo(X(50), Y(36), X(82), Y(43)); g.stroke();
    g.strokeStyle = K.orange; g.lineWidth = 3 * s; g.stroke();
    for (const u of [39, 61]) { g.fillStyle = '#bff8ff'; g.beginPath(); g.ellipse(X(u), Y(40.5), 8 * s, 6.5 * s, 0, 0, 7); g.fill(); g.lineWidth = 3 * s; g.strokeStyle = INK; g.stroke(); g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(X(u - 3), Y(38.5), 2.2 * s, 1.6 * s, 0, 0, 7); g.fill(); }
  }
  const stat = S.sprite({ w: 256, h2: 256, height: SH, mood: 'happy', at: [STATIC_AT[0], STATIC_AT[1], STATIC_AT[2]], draw: drawStatic });
  S.blob(stat.obj, { r: 1.1 });
  const SP = { x: STATIC_AT[0], y: STATIC_AT[1], z: STATIC_AT[2], home: STATIC_AT.slice(), busy: false, bow: 0, nod: 0, tilt: 0 };
  const quill = S.sprite({ cast: 'quill', mood: 'happy', height: QUILL_H, at: QUILL_AT });

  // ── the switch on the bench (built from the printed words) ──
  const sw = S.group({ at: [SW.x, SW.y, SW.z] }); sw.scale.setScalar(SW.s);
  S.box(2 * CW + 0.6, 0.24, 0.9, { color: K.woodShade, parent: sw, at: [0, 0.12, -0.15], r: 0.05 });          // a little stand
  const cardG = S.group({ parent: sw, at: [0, 0.24, 0] }); cardG.rotation.y = 0.35;   // turned a little: both pages show
  S.box(CW, CH, 0.07, { color: K.white, parent: cardG, at: [CW / 2, CH / 2, 0] });
  const frontPivot = S.group({ parent: cardG, at: [0, 0, 0] });
  S.box(CW, CH, 0.07, { color: K.whiteShade, parent: frontPivot, at: [-CW / 2, CH / 2, -0.06] });
  const foilB = S.group({ parent: cardG });
  S.box(1.05, 1.05, 0.05, { color: K.silver, parent: foilB, at: [CW * 0.52, 1.05, 0.06] });
  S.box(0.42, 0.34, 0.05, { color: K.silver, parent: foilB, at: [CW + 0.12, 0.62, 0.06] });
  const foilA = S.group({ parent: frontPivot });
  S.box(1.05, 1.05, 0.05, { color: K.silver, parent: foilA, at: [-CW * 0.52, 1.05, -0.0] });
  S.box(0.42, 0.34, 0.05, { color: K.silver, parent: foilA, at: [-CW - 0.12, 1.55, -0.0] });
  const clipB = S.box(0.5, 0.22, 0.3, { color: K.red, parent: cardG, at: [CW + 0.42, 0.62, 0.06], r: 0.05 });
  const clipA = S.box(0.5, 0.22, 0.3, { color: K.green, parent: frontPivot, at: [-CW - 0.42, 1.55, 0], r: 0.05 });
  const wireGeo = S.geo.cyl(0.05, 0.05, 1, 5);
  const wireB = new T.Mesh(wireGeo, S.mat(K.red)); const wireA = new T.Mesh(wireGeo, S.mat(K.green));
  S.scene.add(wireB, wireA);
  // the slide switch (finale)
  const slideG = S.group({ parent: sw, at: [0, 0.24, 0] });
  S.box(3.6, 2.3, 0.12, { color: K.cardboard, parent: slideG, at: [0, 1.15, 0] });
  const pads = S.group({ parent: slideG });
  S.box(1.1, 1.1, 0.05, { color: K.silver, parent: pads, at: [-0.95, 1.2, 0.09] });
  S.box(1.1, 1.1, 0.05, { color: K.silver, parent: pads, at: [0.95, 1.2, 0.09] });
  const stick = S.group({ parent: slideG, at: [0, 0, 0.3] });
  S.box(3.0, 0.32, 0.1, { color: '#e8c27a', parent: stick, at: [0, 0, 0] });
  S.box(0.7, 0.38, 0.14, { color: K.silver, parent: stick, at: [1.15, 0, 0] });
  const sClipL = S.box(0.5, 0.22, 0.3, { color: K.red, parent: slideG, at: [-1.75, 0.5, 0.12], r: 0.05 });
  const sClipR = S.box(0.5, 0.22, 0.3, { color: K.green, parent: slideG, at: [1.75, 0.5, 0.12], r: 0.05 });
  // a book (the "hide it in a book" link) and Static's EARTH band
  const book = S.box(1.6, 2.2, 0.45, { color: K.green, at: [SW.x - 4.0, BENCH.top + 1.1, SW.z - 0.4], r: 0.06 });
  const band = new T.Mesh(new T.TorusGeometry(0.5, 0.13, 6, 18), S.mat(K.silver)); band.rotation.x = Math.PI / 2 - 0.25; S.scene.add(band);
  const bandClip = S.box(0.5, 0.24, 0.3, { color: K.red, at: [0, 0, 0], r: 0.05 });
  const dogTex = (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = INK; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round';
    g.fillStyle = '#c98a4e'; g.beginPath(); g.ellipse(w * 0.5, h * 0.6, w * 0.25, h * 0.16, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.arc(w * 0.75, h * 0.38, w * 0.13, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(w * 0.3, h * 0.72); g.lineTo(w * 0.3, h * 0.9); g.moveTo(w * 0.42, h * 0.74); g.lineTo(w * 0.42, h * 0.9); g.moveTo(w * 0.6, h * 0.74); g.lineTo(w * 0.6, h * 0.9); g.moveTo(w * 0.68, h * 0.72); g.lineTo(w * 0.68, h * 0.9); g.moveTo(w * 0.25, h * 0.55); g.lineTo(w * 0.12, h * 0.4); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(w * 0.79, h * 0.35, 6, 0, 7); g.fill(); g.beginPath(); g.ellipse(w * 0.7, h * 0.3, 10, 18, -0.5, 0, 7); g.fill();
  };
  const dogPic = S.mat2d(1.3, 1.0, dogTex, { upright: true, transparent: true, parent: cardG, at: [CW / 2, CH - 0.55, 0.06], px: 120 });
  if (dogPic.material) { dogPic.material.alphaTest = 0.1; dogPic.material.needsUpdate = true; }

  // ── the parts, in a row along the bench's back edge. A part flies from the row into the build when Static uses it. ──
  const SUP = {};
  const supAt = {};
  function supply(id, x, make) {
    const g = S.group({ at: [x, BENCH.top, ROW.z] });
    make(g); SUP[id] = g; supAt[id] = [x, BENCH.top, ROW.z];
  }
  const SB = (g, w, hh, d, o) => S.box(w, hh, d, { parent: g, r: 0.05, ...o });
  let rx0 = ROW.x0;
  supply('card', rx0, (g) => { SB(g, 1.5, 0.08, 1.1, { color: K.white, at: [0, 0.04, 0] }); SB(g, 0.05, 0.02, 1.1, { color: K.whiteDeep, at: [0, 0.09, 0] }); });
  supply('cardboard', rx0, (g) => SB(g, 1.9, 0.1, 1.3, { color: K.cardboard, at: [0, 0.05, 0] }));
  supply('foil1', rx0 + 1.35, (g) => SB(g, 0.85, 0.05, 0.85, { color: K.silver, at: [0, 0.03, 0] }));
  supply('foil2', rx0 + 2.3, (g) => SB(g, 0.85, 0.05, 0.85, { color: K.silver, at: [0, 0.03, 0] }));
  supply('strip', rx0 + 1.9, (g) => SB(g, 1.7, 0.05, 0.36, { color: K.silver, at: [0, 0.03, 0.7] }));
  supply('stick', rx0 + 1.9, (g) => { SB(g, 2.0, 0.14, 0.28, { color: '#e8c27a', at: [0, 0.07, 0.75] }); });
  supply('tape', rx0 + 3.25, (g) => { S.cyl(0.36, 0.36, 0.26, { color: K.bananaHi, parent: g, at: [0, 0.13, 0], seg: 12 }); S.cyl(0.18, 0.18, 0.28, { color: K.wood, parent: g, at: [0, 0.14, 0], seg: 8 }); });
  supply('clipR', rx0 + 4.0, (g) => SB(g, 0.55, 0.24, 0.32, { color: K.red, at: [0, 0.12, 0] }));
  supply('clipG', rx0 + 4.7, (g) => SB(g, 0.55, 0.24, 0.32, { color: K.green, at: [0, 0.12, 0] }));
  supply('clipE', rx0 + 4.35, (g) => SB(g, 0.5, 0.22, 0.3, { color: K.red, at: [0, 0.11, 0.65] }));
  // which row parts each bench part uses up
  const USES = { fold: ['card'], foilA: ['foil1'], foilB: ['foil2'], clips: ['clipR', 'clipG'], strip: ['strip'], band: ['strip'], bandClip: ['clipE'], pads: ['foil1', 'foil2'], stick: ['stick'] };
  const ROW_FLAP = ['card', 'foil1', 'foil2', 'tape', 'clipR', 'clipG'], ROW_SLIDE = ['foil1', 'foil2', 'stick', 'tape', 'clipR', 'clipG'];
  const flying = {};   // supply id → { from, to, t0, dur }
  function usedUp(id) { for (const [p, ids] of Object.entries(USES)) if (ids.includes(id) && G.bench.has(p)) return true; return false; }
  // from level 2 the build starts as a blank index card on the stand (the bench is never an empty plank)
  const blankCard = () => G.benchKind === 'flap' && G.li >= 1 && !isRemix;
  function rowHas(id) {
    if (id === 'card' && blankCard()) return false;
    if (G.benchKind === 'slide') return ROW_SLIDE.includes(id);
    if (id === 'strip' || id === 'clipE') return G.li === 0 && !G.bench.has('band');
    return ROW_FLAP.includes(id);
  }
  function writeRow(t) {
    for (const [id, g] of Object.entries(SUP)) {
      const f = flying[id];
      if (f) {
        const k = clamp((t - f.t0) / f.dur, 0, 1), e = ease(k);
        g.visible = k < 1;
        g.position.set(f.from[0] + (f.to[0] - f.from[0]) * e, f.from[1] + (f.to[1] - f.from[1]) * e + Math.sin(k * Math.PI) * 2.2, f.from[2] + (f.to[2] - f.from[2]) * e);
        g.rotation.z = rm() ? 0 : k * 3.2;
        if (k >= 1) { delete flying[id]; g.position.set(...supAt[id]); g.rotation.z = 0; }
        continue;
      }
      g.visible = rowHas(id) && !usedUp(id);
      if (G.pops['row:' + id] != null) g.scale.setScalar(popScale(G.pops['row:' + id]));
    }
  }
  function flyParts(part, to, dur) {
    for (const id of USES[part] || []) if (SUP[id] && rowHas(id) && !usedUp(id)) flying[id] = { from: supAt[id].slice(), to, t0: S.time, dur };
  }
  // gag props (made once, shown only while a gag plays: a hidden mesh costs no draw call)
  const props = {};
  function prop(id) {
    if (props[id]) return props[id];
    const g = S.group({ at: [0, 0, 0] });
    const B = (w, h, d, o) => S.box(w, h, d, { parent: g, r: 0.06, ...o });
    if (id === 'boot') { B(0.8, 1.3, 0.8, { color: '#7a4a2a', at: [0, 0.85, 0] }); B(1.4, 0.55, 0.85, { color: '#7a4a2a', at: [0.35, 0.28, 0] }); B(1.5, 0.14, 0.9, { color: INK, at: [0.35, 0.02, 0] }); B(0.86, 0.16, 0.86, { color: '#a8703c', at: [0, 1.5, 0] }); }
    else if (id === 'spoon') { S.sphere(0.36, { color: K.silver, parent: g, at: [0, 1.6, 0.05], sy: 1.4 }); B(0.14, 1.3, 0.08, { color: K.silver, at: [0, 0.75, 0.05] }); }
    else if (id === 'bandage') { B(1.6, 0.42, 0.06, { color: '#f2c9a0', at: [0, 0, 0] }); B(0.5, 0.36, 0.08, { color: '#ffb3c6', at: [0, 0, 0.01] }); }
    else if (id === 'crumb') { B(1.5, 0.4, 1.0, { color: '#ffffff', at: [0, 0.2, 0], r: 0.18 }); S.sphere(0.08, { color: K.silver, parent: g, at: [0, 0.48, 0], seg: 6 }); }
    else if (id === 'ball') { S.sphere(1.25, { color: K.silver, parent: g, at: [0, 1.25, 0], seg: 14 }); }
    else if (id === 'sofa') { B(2.4, 0.55, 1.0, { color: K.red, at: [0, 0.5, 0] }); B(2.4, 1.0, 0.3, { color: K.red, at: [0, 1.0, -0.4] }); B(0.3, 0.8, 1.0, { color: K.redDeep, at: [-1.25, 0.6, 0] }); B(0.3, 0.8, 1.0, { color: K.redDeep, at: [1.25, 0.6, 0] }); }
    else if (id === 'shades') { B(0.55, 0.35, 0.06, { color: INK, at: [-0.35, 0, 0] }); B(0.55, 0.35, 0.06, { color: INK, at: [0.35, 0, 0] }); B(0.3, 0.07, 0.06, { color: INK, at: [0, 0.08, 0] }); }
    else if (id === 'clip' || id === 'clip2') { B(0.55, 0.24, 0.32, { color: id === 'clip' ? K.red : K.green, at: [0, 0, 0] }); }
    g.visible = false;
    props[id] = g;
    return g;
  }
  const showProp = (id, x, y, z, o = {}) => { const g = prop(id); g.position.set(x, y, z); g.rotation.set(0, o.ry || 0, o.rz || 0); g.scale.setScalar(o.s || 1); g.visible = true; G.pops['prop:' + id] = S.time; return g; };
  const hideProps = () => { for (const g of Object.values(props)) g.visible = false; pressEl.classList.remove('is-sideclip'); };

  // ── DOM: the bench front (press slot + type blocks), two talk balloons, tags that hang on things ──
  const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; };
  const CLIP_SVG = `<svg class="hp-pr-clip" viewBox="0 0 54 40" aria-hidden="true"><path d="M3 22l30-18 18 8-26 24z" fill="${K.red}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M14 22l18-11" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>`;
  const partsEl = mk('hp-parts');
  const pressEl = mk('hp-press', `<div class="hp-pr-bed"><div class="hp-pr-roller"></div>${CLIP_SVG}
      <div class="hp-pr-head"></div><div class="hp-paper"><div class="hp-paper__in"></div><div class="hp-pr-ink"></div><i class="hp-pr-readbar"></i></div>
      <div class="hp-pr-lever"><div class="hp-pr-arm"><div class="hp-pr-knob"></div></div><div class="hp-pr-hub"></div></div></div>
    <div class="hp-tray is-empty"></div><div class="hp-pr-keys"></div>`);
  const bedEl = pressEl;
  const paperEl = pressEl.querySelector('.hp-paper'), paperIn = pressEl.querySelector('.hp-paper__in');
  const trayEl = pressEl.querySelector('.hp-tray'), headEl = pressEl.querySelector('.hp-pr-head'), keysEl = pressEl.querySelector('.hp-pr-keys');
  const bedBox = pressEl.querySelector('.hp-pr-bed'), knobEl = pressEl.querySelector('.hp-pr-knob');
  const TAIL = '<svg class="hp-bal__tail" aria-hidden="true"><path d=""/></svg>';
  const sayWrap = mk('hp-bal is-quill', `<span class="hp-say__t"></span>${TAIL}`);
  const sayT = sayWrap.querySelector('.hp-say__t');
  const sWrap = mk('hp-bal is-static', `<span class="hp-ssay__t"></span>${TAIL}`);
  const sSayT = sWrap.querySelector('.hp-ssay__t');
  sayWrap.style.display = 'none'; sWrap.style.display = 'none';
  if (LEAN) partsEl.style.display = 'none';            // lean: the parts count is on the level-clear card (PARTS chip)
  S.view.append(pressEl, partsEl, sayWrap, sWrap);
  const _v = new T.Vector3();
  const heldPin = S.pin(mk('hp-held'), () => _v.set(SP.x, SP.y + SH + 0.15, SP.z), { anchor: 'bottom' }); heldPin.show(false);
  // "open your switch" hangs on the lever's knob
  const pillEl = mk('hp-pill', esc(LINES.openPill)); pillEl.style.display = 'none'; knobEl.appendChild(pillEl);
  const pillPin = { shown: false, show(on) { pillPin.shown = !!on; pillEl.style.display = on ? '' : 'none'; } };
  // OPEN CIRCUIT is a red tag that swings on the dark shop lamp; when the circuit closes it turns green: IT WORKS!
  const lampTag = S.pin(mk('hp-lamptag', 'OPEN CIRCUIT'), () => _v.set(LAMP.x + 2.4, LAMP.y + LAMP_LIFT - 0.35, LAMP.z), { anchor: 'top' }); lampTag.show(false);
  // YOU WILL NEED: a little sign stuck by the row of parts once the manual has its list
  const needTag = S.pin(mk('hp-needtag', 'YOU WILL NEED'), () => _v.set(ROW.x0 + 2.4, BENCH.top + 0.05, ROW.z + 1.3), { anchor: 'center' }); needTag.show(false);

  /** A talk balloon beside its speaker's head (to the right, or to the left if there is no room), in the air above the bench
   *  front, its tail drawn to the head. One place per speaker: it never jumps around the scene. */
  function placeBalloon(el, head) {
    if (el.style.display === 'none') return;
    const vw = S.view.clientWidth, p = S.project(head);
    const maxW = Math.round(el === sayWrap ? clamp(vw * 0.32, 260, 390) : clamp(vw * 0.28, 230, 330));
    if (el._bw !== maxW) { el._bw = maxW; el.style.setProperty('--bw', `${maxW}px`); }
    const bw = el.offsetWidth, bh = el.offsetHeight;
    const floor = pressEl.offsetTop - 10;
    let left, top;
    if (el === sayWrap) {
      // Quill's balloon sits above her head, in the top-left air (clear of the lamp in the middle)
      left = Math.round(clamp(p.x - bw * 0.3, 8, vw - bw - 8));
      top = Math.round(clamp(p.y - bh - 18, 6, Math.max(6, floor - bh)));
    } else {
      // Static's sits to his right (or left, when there is no room), at head height
      left = p.x + 44;
      if (left + bw > vw - 8) left = p.x - 44 - bw;
      left = Math.round(clamp(left, 8, vw - bw - 8));
      top = Math.round(clamp(p.y - bh - 4, 6, Math.max(6, floor - bh)));
    }
    const tx = Math.round(p.x - left), ty = Math.round(p.y - top);
    const key = `${left},${top},${tx},${ty},${bw},${bh}`;
    if (el._k === key) return;
    el._k = key;
    el.style.left = `${left}px`; el.style.top = `${top}px`;
    let d;
    if (tx < 14) { const by = clamp(ty, 22, bh - 16); d = `M8 ${by - 16}L${tx} ${ty}L8 ${by + 2}`; }
    else if (tx > bw - 14) { const by = clamp(ty, 22, bh - 16); d = `M${bw - 8} ${by - 16}L${tx} ${ty}L${bw - 8} ${by + 2}`; }
    else { const bx = clamp(tx, 26, bw - 26); d = `M${bx - 12} ${bh - 6}L${tx} ${Math.max(bh + 10, ty)}L${bx + 12} ${bh - 6}`; }
    const svg = el.querySelector('.hp-bal__tail');
    if (svg) { svg.setAttribute('width', Math.max(bw, tx + 4)); svg.setAttribute('height', Math.max(bh + 4, ty + 6)); svg.firstChild.setAttribute('d', d); }
  }
  const popBal = (el) => { if (rm()) return; el.classList.remove('is-in'); void el.offsetWidth; el.classList.add('is-in'); };
  const QHEAD = [QUILL_AT[0] + 0.2, QUILL_AT[1] + QUILL_H * 0.86, QUILL_AT[2]];
  function say(text, mood, kicker) {
    if (S.lean) {
      // one voice at a time (stage25d S.voice): Quill waits for Static's line to be readable, and the other way round
      const t = lean(text);
      if (!t) S.voice.hide('quill');
      else S.voice.say('quill', { on: () => { sayT.textContent = t; sayWrap.style.display = ''; sayWrap._k = null; placeBalloon(sayWrap, QHEAD); popBal(sayWrap); }, off: () => { sayWrap.style.display = 'none'; } });
      if (mood) setMood(mood);
      if (text) { hud.describe(text); G.lastSay = text; }
      return;
    }
    sayT.innerHTML = (kicker ? `<span class="hp-say__k">${esc(kicker)}</span>` : '') + esc(lean(text || ''));
    sayWrap._k = null;
    sayWrap.style.display = text ? '' : 'none';
    if (text) { placeBalloon(sayWrap, QHEAD); popBal(sayWrap); }
    if (mood) setMood(mood);
    if (text) { hud.describe(text); G.lastSay = text; }
  }
  function setMood(m, hold = 2.2) { quill.setMood(m); G.moodT = hold; }
  let sSayN = 0;
  const SHEAD = () => [SP.x + 0.4, SP.y + SH * 0.78, SP.z];
  function staticSay(text, ms = 3000) {
    if (S.lean) {
      const t = lean(text);
      if (!t) S.voice.hide('static');
      else { S.voice.say('static', { on: () => { sSayT.textContent = t; sWrap.style.display = ''; sWrap._k = null; placeBalloon(sWrap, SHEAD()); popBal(sWrap); }, off: () => { sWrap.style.display = 'none'; } }, ms); hud.describe(text); }
      return;
    }
    // default shell: one balloon at a time too (Static's line hides Quill's)
    sSayT.textContent = lean(text || ''); sWrap.style.display = text ? '' : 'none'; sWrap._k = null;
    if (text) { sayWrap.style.display = 'none'; placeBalloon(sWrap, SHEAD()); popBal(sWrap); }
    if (text) { hud.describe(text); const my = ++sSayN; if (ms > 0) kit.after(ms, () => { if (sSayN === my) sWrap.style.display = 'none'; }); }
  }
  const cap = (() => { const last = {}; return (id, ms = 1100) => { if (!caps[id]) return; const now = kit.time; if (last[id] != null && now - last[id] < 1.4) return; last[id] = now; hud.caption(caps[id], ms); }; })();

  // ── the count-your-parts strip (default shell only) ──
  function renderParts(fresh) {
    if (G.rx) {
      partsEl.innerHTML = G.rx.labels.map((p, k) => `<div class="hp-chip${G.rx.ticks[k] ? ' is-on' : ''}${k === G.rx.at && G.phase === 'remix1' ? ' is-ask' : ''}${fresh === k ? ' is-new' : ''}"><i>✓</i>${esc(p)}</div>`).join('');
      S.hud.set('parts', `${G.rx.ticks.filter(Boolean).length}/${G.rx.labels.length}`);
      return;
    }
    const on = partsOf(G.parts);
    partsEl.innerHTML = partLabels.map((p, k) => `<div class="hp-chip${on[k] ? ' is-on' : ''}${fresh && fresh.includes(PART_IDS[k]) ? ' is-new' : ''}"><i>✓</i>${esc(p)}</div>`).join('');
    S.hud.set('parts', `${countParts(on)}/7`);
  }
  function tick(ids) {
    const fresh = (ids || []).filter((k) => !G.parts[k]);
    for (const k of fresh) G.parts[k] = true;
    if (fresh.length) { renderParts(fresh); S.hud.flash('parts'); sfx.play('pop', { size: 1.3, gain: 0.6 }); }
  }
  function counters() { S.hud.set('first', G.log.filter((r) => r.first).length); }

  // ── sounds (each with a caption and a visible twin) ──
  // shick: a type block slides (pink noise swept 900 → 2200 Hz, 60 ms), then a soft tok as it drops into the hole
  function sShick() {
    voice('shick', 0.04, (E) => { E.N({ color: 'pink', a: 0.004, d: 0.06, g: 0.2, filt: { type: 'bp', f: 900 * E.rv(0.08), f1: 2200 * E.rv(0.08), ft: 0.06, q: 2 } }); });
    voice('tok', 0.04, (E) => { E.T({ type: 'triangle', f: 640 * E.rv(0.05), f1: 420, pt: 0.02, a: 0.001, d: 0.05, g: 0.12 }); E.N({ d: 0.006, g: 0.08, filt: { type: 'bp', f: 1900, q: 1.5 } }); }, 0.065);
    cap('slide', 800);
  }
  // ka-CHUNK, the signature: a lever creak (sawtooth 210 → 250 Hz through a 950 Hz band), a heavy low do with a brown-noise box
  // thunk (the SPACE note of the motif, made heavy), then 90 ms later the roller's swish. delay lets the finale land it on the grid.
  function sChunk(delay = 0, nm = 'chunk') {
    voice(nm, 0.12, (E) => {
      E.T({ type: 'sawtooth', f: 210 * E.rv(0.03), f1: 250, pt: 0.08, a: 0.01, d: 0.08, g: 0.3, filt: { type: 'bp', f: 950, q: 6 } });
      const lo = E.hz(E.sc(0, -1));
      E.T({ at: 0.08, type: 'triangle', f: lo * 1.06, f1: lo, pt: 0.03, a: 0.002, d: 0.3, g: 0.34 });
      E.T({ at: 0.08, f: lo * 2, a: 0.002, d: 0.12, g: 0.08 });
      E.N({ at: 0.08, color: 'brown', a: 0.002, d: 0.1, g: 0.34, filt: { type: 'lp', f: 620 } });
      E.N({ at: 0.08, d: 0.012, g: 0.14, filt: { type: 'bp', f: 1800, q: 1.2 } });
      E.N({ at: 0.17, color: 'pink', a: 0.03, d: 0.16, g: 0.1, filt: { type: 'bp', f: 1400, f1: 2600, ft: 0.16, q: 1.1 } });
    }, delay);
    cap('press', 1000);
  }
  function sFwip() { if (!fewer()) voice('fwip', 0.1, (E) => { E.N({ color: 'pink', a: 0.012, d: 0.13, g: 0.13, filt: { type: 'bp', f: 1200, f1: 3200, ft: 0.13, q: 1.4 } }); }); cap('page', 800); }
  function sBuild() {
    if (!fewer()) { sfx.play('tick', { gain: 0.6 }); kit.after(110, () => sfx.play('tick', { gain: 0.6 })); }
    kit.after(230, () => sfx.play('snap'));
    cap('build', 1000);
  }
  function sFlomp() { voice('flomp', 0.3, (E) => { E.T({ type: 'triangle', f: 120, f1: 70, pt: 0.08, a: 0.002, d: 0.16, g: 0.36 }); E.N({ color: 'brown', d: 0.1, g: 0.3, filt: { type: 'lp', f: 500 } }); E.T({ at: 0.05, type: 'triangle', f: 180, a: 0.01, d: 0.28, g: 0.12, vib: { rate: 13, cents: 120, decay: 0.3 } }); }); cap('boot'); }
  function sTink() { voice('tink', 0.2, (E) => { const f0 = E.hz(E.pen(7, 1)); E.T({ f: f0, a: 0.001, d: 0.5, g: 0.12 }); E.T({ f: f0 * 2.76, a: 0.001, d: 0.12, g: 0.03 }); }); cap('crumb'); }
  function sRumble() { voice('rumble', 0.6, (E) => { for (let k = 0; k < 6; k++) E.N({ at: k * 0.12, color: 'brown', a: 0.03, d: 0.16, g: 0.16, filt: { type: 'lp', f: 300 + k * 25 } }); }); hud.caption('rumble: a ball of foil rolls in', 1100); }
  function sBumpCarts() { sfx.play('bump'); kit.after(500, () => sfx.play('bump', { gain: 0.7 })); cap('bump'); }
  function sJoin() { sfx.play('snap'); voice('join', 0.2, (E) => { [E.sc(4, 0), E.sc(0, 1)].forEach((m, i) => E.T({ at: 0.06 + i * 0.11, f: E.hz(m), a: 0.001, d: 0.32, g: 0.11 })); }); }
  function sStamp() { sfx.play('place'); voice('stamp', 0.2, (E) => { E.T({ type: 'triangle', f: 180, f1: 120, pt: 0.08, a: 0.002, d: 0.08, g: 0.34 }); E.N({ color: 'brown', d: 0.05, g: 0.14, filt: { type: 'lp', f: 700 } }); }); cap('stamp', 900); }
  function sToss() { voice('flutter', 0.3, (E) => { for (let k = 0; k < 3; k++) E.N({ at: k * 0.09, color: 'pink', a: 0.01, d: 0.07, g: 0.1, filt: { type: 'bp', f: 2600 - k * 500, q: 2 } }); }); kit.after(330, () => sfx.play('pop')); }
  function sWoof() { voice('woof', 0.4, (E) => { for (const at of [0, 0.17]) { E.T({ at, type: 'sawtooth', f: 330, f1: 220, pt: 0.09, a: 0.005, d: 0.1, g: 0.1, filt: { type: 'bp', f: 700, q: 3 } }); E.T({ at, type: 'sawtooth', f: 330, f1: 220, pt: 0.09, a: 0.005, d: 0.1, g: 0.06, filt: { type: 'bp', f: 1500, q: 4 } }); } }); cap('biscuit'); }
  function sLamp() { sfx.play('bell'); kit.after(140, () => sfx.play('great')); cap('lamp', 1300); }
  function sOpenMotif() { voice('open', 0.4, (E) => { [E.sc(0, 1), E.sc(2, 1), E.sc(1, 1)].forEach((m, i) => { E.T({ at: 0.18 + i * 0.16, f: E.hz(m), a: 0.002, d: i === 2 ? 0.6 : 0.2, g: 0.11 }); E.T({ at: 0.18 + i * 0.16, f: E.hz(m) * 2, a: 0.001, d: 0.06, g: 0.025 }); }); }); }

  // Reading mode (the bed only, low) while a line waits to be read aloud, during the wall, and in the reader test.
  const E = sfx.engine || null;
  let readHeld = false;
  function readingHold(on) {
    on = !!on && alive;
    if (on === readHeld || !E || !E.music) return;
    readHeld = on; try { E.music.reading(on); } catch (_) { /* no music */ }
  }
  const READ_PHASES = new Set(['set', 'wall', 'remix1', 'remix2', 'remixNum']);

  // ── the bed: one line on the press, a hole, the tray of type blocks ──
  const blockAt = () => (G.spec && G.spec.blocks[G.sel]) || null;
  function picify(html) {
    let out = html;
    for (const [re, id] of PIC_WORDS) out = out.replace(new RegExp(re.source, 'i'), (m) => `${m}${PIC[id]}`);
    return out;
  }
  function holeHtml(b, o = {}) {
    if (!b) return `<span class="hp-hole"><span class="hp-blk is-blank">___</span></span>`;
    const wob = o.wob ? (b.text.length > 14 ? ' is-wobx' : ' is-wob') : '';   // a long block shakes sideways: a tilt would cover the title
    const cls = `hp-blk${o.anim ? (o.dir < 0 ? ' is-inl' : o.dir > 0 ? ' is-inr' : ' is-in') : ''}${wob}${o.exact ? ' is-exact' : ''}`;
    return `<span class="hp-hole${b.text.length > 26 && G.spec && (!G.spec.col || G.spec.mode === 'order') ? ' is-wrap' : ''}"><span class="${cls}">${o.pics ? picify(esc(b.text)) : esc(b.text)}</span></span>`;
  }
  function lineHtml(o = {}) {
    const sp = G.spec, b = o.block !== undefined ? o.block : blockAt();
    const line = sp.line || '___';
    const [pre, post] = line.includes('___') ? line.split('___') : ['', ''];
    const fx = (s) => (o.pics ? picify(esc(s)) : esc(s));
    // a link's two halves are two carts around the hole: they click together, or bump apart
    const half = (s, k) => (sp.mode === 'link' && s.trim() ? `<span class="hp-half is-${k}">${fx(s)}</span>` : fx(s));
    let html = `${half(pre, 'a')}${holeHtml(b, o)}${half(post, 'b')}`;
    if (sp.step) html = `<span class="hp-steptag">${esc(sp.step)}</span>${html}`;
    return html;
  }
  function lineClass(b) {
    const n = lineWith(G.spec.line || '___', b ? b.text : '').length + (G.spec.step ? 8 : 0);
    return n > 92 ? ' is-long' : n > 60 ? ' is-mid' : '';
  }
  const keysRow = (txt) => `<div class="hp-keys"><span class="s25-key">←</span><span class="s25-key">→</span> ${esc(txt[0])} · <span class="s25-key">SPACE</span> ${esc(txt[1])}</div>`;
  /** Lean: the instruction line (≤ 8 words, the goal only: the key bar says the keys) and one progress readout. */
  function leanHead(sp) {
    if (!S.lean) return;
    const ph = G.phase;
    const key = !sp || sp.mode === 'none' || sp.mode === 'cert' || sp.mode === 'proof' ? null
      : ph === 'remix1' || ph === 'remix2' || ph === 'remixNum' ? ph : sp.mode === 'wall' ? 'wall' : ph === 'toy' ? 'toy' : sp.kind || null;
    const text = key === 'order' && !G.printed.length ? LEAN_ASK.orderFirst : (key && LEAN_ASK[key]) || '';
    S.instruct(text, { read: () => { if (blockAt() && ph !== 'wall') readLine(); else sfx.say(text); }, keys: LEAN_KEYS[key] || (key ? ['right', 'space'] : []) });
    let n = null;
    if (sp && sp.rep) n = `Repair ${G.repair + 1} of ${(it0().repairs || []).length}`;
    else if (ph === 'remix1' && G.rx) n = `${G.rx.ticks.filter(Boolean).length} of ${G.rx.labels.length} parts`;
    S.progress(n);
  }
  /** Lean: what stays on the paper above the line (content only; the "what to do" is the instruction line). */
  function leanStory(sp) {
    if (sp.mode === 'order') return '';
    if (LEAN_KEEP_ASK.has(sp.kind)) return [sp.story, sp.ask].filter(Boolean).join(' ');
    if (sp.kind === 'cut' || sp.kind === 'heading' || sp.kind === 'ending' || sp.kind === 'link' || sp.kind === 'exact') return sp.rep || sp.kind === 'exact' ? sp.story : '';
    return sp.story;
  }
  function renderBed(o = {}) {
    const sp = G.spec;
    if (!sp) { headEl.innerHTML = ''; paperIn.innerHTML = ''; trayEl.innerHTML = ''; trayEl.className = 'hp-tray is-empty'; keysEl.innerHTML = ''; leanHead(null); fitBed(); return; }
    const read = sp.mode !== 'wall' && sp.mode !== 'cert' ? `<span class="hp-read">${SPEAKER}${esc(LINES.readIt)}</span>` : '';
    // default shell: the kicker and question are a cream label on the slot, above the paper (lean: the instruction line says it)
    headEl.innerHTML = S.lean || sp.mode === 'none' ? '' : `<div class="hp-bed__head">${sp.kicker ? `<span class="hp-kick">${esc(sp.kicker)}</span>` : ''}<span class="hp-ask">${esc(sp.ask || '')}</span>${read}</div>`;
    leanHead(sp);
    let paper = '';
    const story = S.lean ? leanStory(sp) : sp.story;
    if (sp.mode === 'order') {
      // the manual's title (guided) or STEPS, a tick for each step already printed (its part is on the bench), then the line
      const title = sp.orderItem && sp.orderItem.guided ? sp.story : 'STEPS';
      const done = G.printed.map((k, i) => `<span class="hp-kick" style="background:${K.limeHi}">✓ ${esc(sp.stepWord || 'STEP')} ${i + 1}</span>`).join('');
      if (!S.lean) paper += `<div class="hp-trow"><span class="hp-title">${esc(title)}</span>${done}</div>`;
      if (!S.lean && sp.story && title !== sp.story) paper += `<div class="hp-story">${esc(sp.story)}</div>`;
    } else if (story) paper += `<div class="hp-story">${esc(story)}</div>`;
    if (sp.mode === 'heading') {
      const b = blockAt();
      paper += `<div class="hp-bar${o.stamped ? ' is-stamp' : ''}">${o.stamped ? esc(b.text) : `<span class="hp-hole"><span class="hp-blk${o.wob ? ' is-wob' : ''}">${esc(b ? b.text : '')}</span></span>`}</div>`;
      paper += `<div class="hp-list${sp.rows.length > 4 ? ' is-cols3' : sp.rows.length > 3 ? ' is-cols' : ''}">${sp.rows.map((r) => `<div class="hp-row is-small"><span class="hp-ln">${r.n}</span><span>${esc(r.t)}</span></div>`).join('')}</div>`;
    } else if (sp.mode === 'cut') {
      paper += `<div class="hp-list">${sp.rows.map((r, k) => `<div class="hp-row${k === G.sel ? ' is-lit' : ''}${r.gone ? ' is-toss' : ''}${r.kept ? ' is-kept' : ''}" data-k="${k}"><span class="hp-ln">${k + 1}</span><span>${esc(r.t)}</span></div>`).join('')}</div>`;
    } else if (sp.mode === 'wall') {
      const sec = sp.wall[G.wallSec] || sp.wall[0];
      if (S.lean) {   // show less (doc 12): the section's heading and the one line being read; the others wait their turn
        const l = sec.lines.find((x) => x.i === G.wallI) || sec.lines[0];
        paper += `<div class="hp-trow"><span class="hp-bar">${esc(sec.heading)}</span></div><div class="hp-list"><div class="hp-row is-lit is-big"><span class="hp-ln">${l.n}</span><span>${esc(l.t)}</span></div></div>`;
      } else {
      paper += `<div class="hp-trow"><span class="hp-bar">${esc(sec.heading)}</span><span class="hp-sec">${sp.wall.map((s2, k) => `<span class="${k === G.wallSec ? 'is-on' : k < G.wallSec ? 'is-read' : ''}">${esc(s2.heading)}</span>`).join('')}</span></div>`;
      paper += `<div class="hp-list${sec.lines.length > 3 && sec.lines.every((l) => l.t.length < 44) ? ' is-cols' : ''}">${sec.lines.map((l) => `<div class="hp-row${l.i === G.wallI ? ' is-lit is-big' : sec.lines.length > 3 ? ' is-dim' : ''}"><span class="hp-ln">${l.n}</span><span>${esc(l.t)}</span></div>`).join('')}</div>`;
      }
    } else if (sp.mode === 'proof') {
      paper += `<div class="hp-list">${sp.rows.map((r) => `<div class="hp-row is-proof"><span class="hp-ln">${r.n}</span><span>${esc(r.t)}</span></div>`).join('')}</div>`;
    } else if (sp.mode === 'label') {
      const b = blockAt();
      paper += `<div class="hp-label"><svg viewBox="0 0 220 150" aria-hidden="true"><rect x="20" y="20" width="110" height="110" rx="4" fill="#fff" stroke="${INK}" stroke-width="5"/><rect x="60" y="62" width="62" height="58" fill="${K.silver}" stroke="${INK}" stroke-width="4"/><rect x="118" y="96" width="34" height="24" fill="${K.silver}" stroke="${INK}" stroke-width="4"/><path d="M200 30 Q190 80 160 104" fill="none" stroke="${INK}" stroke-width="5"/><path d="M152 96l10 12 6-14z" fill="${INK}"/></svg><div class="hp-line">${holeHtml(b, { anim: o.anim, wob: o.wob, exact: o.exact })}</div></div>`;
    } else if (sp.mode === 'cert') {
      paper += sp.html;
    } else if (sp.mode === 'none') {
      if (sp.ask) paper += `<div class="hp-line">${esc(sp.ask)}</div>`;   // the level's name on the hopping bench front
    } else {
      const b = blockAt();
      paper += `<div class="hp-line${lineClass(b)}${o.join ? ' is-join' : ''}${o.bump ? ' is-bump' : ''}">${lineHtml({ anim: o.anim, wob: o.wob, exact: o.exact, pics: o.pics })}</div>`;
    }
    paperIn.innerHTML = paper;
    const hasTray = sp.blocks && sp.blocks.length && !sp.noTray && sp.mode !== 'cut' && sp.mode !== 'wall' && sp.mode !== 'proof' && sp.mode !== 'cert';
    const n = hasTray ? sp.blocks.length : 0;
    trayEl.className = `hp-tray${hasTray ? '' : ' is-empty'}${hasTray && sp.col ? ' is-col' : ''}${hasTray && sp.col && (n > 3 || (sp.mode === 'order' && n > 2) || (S.lean && sp.mode === 'order')) ? ' is-one' : ''}`;
    trayEl.style.setProperty('--cols', String(Math.min(S.lean ? 5 : 3, Math.max(1, n))));   // lean: one row of blocks
    trayEl.innerHTML = hasTray ? sp.blocks.map((b, k) => `<div class="hp-tb${k === G.sel ? ' is-on' : ''}${G.gone.has(k) ? ' is-gone' : ''}" data-k="${k}">${sp.col ? `<span class="hp-n">${k + 1}</span>` : ''}<span>${G.showFirst ? firstWordMark(b.text) : esc(b.text)}</span></div>`).join('') : '';
    keysEl.innerHTML = S.lean ? '' : sp.keysHtml || (sp.keys ? keysRow(sp.keys) : '');   // lean: the key bar under the stage says it
    fitBed();
  }
  /** The bench front sits at the bottom of the stage and grows with its words; when a moment's words are too tall, the
   *  story, the blocks and the rows give way first (is-tight, is-tighter) so the line keeps ≥ 28 px and Static stays in view. */
  function fitBed() {
    pressEl.classList.remove('is-tight', 'is-tighter');
    const vh = S.view.clientHeight || 500;
    const max = vh * (G.spec && G.spec.mode === 'wall' && !S.lean ? 0.66 : S.lean ? 0.4 : 0.47);   // lean: Static and the switch stay the main thing
    if (pressEl.offsetHeight > max) { pressEl.classList.add('is-tight'); if (pressEl.offsetHeight > max) pressEl.classList.add('is-tighter'); }
    pressEl.style.setProperty('--roll', `${Math.max(60, paperEl.offsetWidth - 10)}px`);
    sayWrap._k = null; sWrap._k = null;
  }
  const firstWordMark = (t) => { const m = /^(After that|First|Next|Then|Last)(,?)/.exec(t); return m ? `<span class="hp-fw">${esc(m[1])}</span>${esc(t.slice(m[1].length))}` : esc(t); };
  /** Only the parts that change when a block slides (the slot keeps its place; the new block slides into the hole). */
  function updateSel(anim, dir = 0) {
    const sp = G.spec; if (!sp) return;
    trayEl.querySelectorAll('.hp-tb').forEach((t, k) => { t.classList.toggle('is-on', k === G.sel); t.classList.toggle('is-gone', G.gone.has(k)); });
    if (sp.mode === 'cut') { paperIn.querySelectorAll('.hp-row').forEach((r, k) => r.classList.toggle('is-lit', k === G.sel)); return; }
    if (sp.mode === 'wall') { renderBed(); return; }
    if (sp.mode === 'heading') { const h = paperIn.querySelector('.hp-bar .hp-blk'); if (h) { h.textContent = blockAt() ? blockAt().text : ''; if (anim && !rm()) { h.className = 'hp-blk'; void h.offsetWidth; h.classList.add(dir < 0 ? 'is-inl' : dir > 0 ? 'is-inr' : 'is-in'); } } return; }
    if (sp.mode === 'label') { const h = paperIn.querySelector('.hp-label .hp-line'); if (h) h.innerHTML = holeHtml(blockAt(), { anim: anim && !rm(), dir }); return; }
    const l = paperIn.querySelector('.hp-line');
    if (l) { l.className = `hp-line${lineClass(blockAt())}`; l.innerHTML = lineHtml({ anim: anim && !rm(), dir }); }
    fitBed();
  }
  /** PRESS: the short lever swings down (LV, per frame), the roller rolls across the paper and back with a quick ink flash. */
  function pressAnim() {
    if (rm()) return;
    pressEl.classList.remove('is-roll'); void pressEl.offsetWidth; pressEl.classList.add('is-roll');
    kit.after(660, () => pressEl.classList.remove('is-roll'));
  }
  /** Static reads the printed line: a lime bar runs under it, word by word. */
  function readSweep(ms) {
    if (rm()) return;
    paperEl.style.setProperty('--rd', `${ms / 1000}s`);
    paperEl.classList.remove('is-read'); void paperEl.offsetWidth; paperEl.classList.add('is-read');
    kit.after(ms + 120, () => paperEl.classList.remove('is-read'));
  }
  /** A copy of the printed line zips up out of the slot into Static's paws. */
  function flyPage(text) {
    const vr = S.view.getBoundingClientRect(), r = paperEl.getBoundingClientRect();
    const el = mk('hp-fly'); el.textContent = text;
    const w = Math.min(320, Math.round(r.width * 0.5));
    const x0 = Math.round(r.left - vr.left + (r.width - w) / 2), y0 = Math.round(r.top - vr.top + 4);
    el.style.left = `${x0}px`; el.style.top = `${y0}px`; el.style.width = `${w}px`;
    S.view.appendChild(el);
    const p = S.project([SP.x - 0.6, SP.y + SH * 0.45, SP.z + 0.4]);
    if (rm()) { el.style.transition = 'opacity .4s'; requestAnimationFrame(() => { el.style.opacity = '0'; }); }
    else requestAnimationFrame(() => { el.style.transform = `translate(${Math.round(p.x - x0 - w * 0.15)}px,${Math.round(p.y - y0)}px) scale(.3) rotate(-8deg)`; el.style.opacity = '0.4'; });
    window.setTimeout(() => el.remove(), rm() ? 420 : 480);
    sFwip();
  }
  /** After a line is done, its page goes up on the drying string (a fuzzy one does not). */
  function benchPageAway(toString) {
    const kind = G.bpKind; G.bpKind = null;
    if (toString && kind) kit.after(rm() ? 0 : 200, () => { if (alive) addPage(kind); });
  }

  /** OPEN CIRCUIT, in the scene: the shop lamp over the switch flickers once and stays dark, a red tag swings on it. */
  function openCircuit(on) {
    if (on) { G.flicker = S.time; lampTag.inner.textContent = 'OPEN CIRCUIT'; lampTag.inner.classList.remove('is-on'); lampTag.show(true); if (!rm()) { lampTag.inner.classList.remove('is-in'); void lampTag.inner.offsetWidth; lampTag.inner.classList.add('is-in'); } }
    else { lampTag.show(false); G.flicker = -9; }
  }

  // ── the bench: what the printed words built ──
  function benchReset(kind, list) { G.benchKind = kind; G.bench = new Set(list || []); G.lampOn = false; G.cardTemp = false; G.shutTemp = null; G.pops = {}; for (const k of Object.keys(flying)) delete flying[k]; hideProps(); }
  const FLAP_ALL = ['fold', 'foilA', 'foilB', 'clips'];
  const flapDone = () => FLAP_ALL.every((p) => G.bench.has(p));
  const slideDone = () => ['pads', 'stick', 'clips', 'slide'].every((p) => G.bench.has(p));
  const CARD_MID = () => [SW.x, SW.y + 0.4 + CH * SW.s * 0.5, SW.z + 0.5];
  function partPos(part) {
    if (part === 'supplies') return [ROW.x0 + 2.6, BENCH.top + 0.5, ROW.z];
    if (part === 'book') return [SW.x - 4.0, BENCH.top + 1.2, SW.z - 0.4];
    if (part === 'band' || part === 'bandClip' || part === 'strip') return [SP.x, SP.y + SH * 0.3, SP.z + 0.3];
    return CARD_MID();
  }
  const PART_COL = { foilA: K.silver, foilB: K.silver, pads: K.silver, stick: K.banana, clips: K.red, fold: K.white, supplies: K.banana, book: K.green, slide: K.banana, shut: K.limeHi, strip: K.silver, band: K.silver, bandClip: K.red, dog: K.wood };
  /** Static walks over to the switch, takes the part from the row (it flies over in an arc), two taps and a snap, and the
   *  part pops in (120% → 94% → 100%) with sparks. Big and in the middle: this is the screen. */
  async function staticBuild(my, part) {
    if (!part) return;
    SP.busy = true; stat.setMood('happy');
    G.act = 'build:' + part;
    const self = part === 'band' || part === 'bandClip' || part === 'strip';
    const to = self || part === 'supplies' ? null : [SW.x + (G.benchKind === 'slide' ? 1.9 : CW) * SW.s + 1.6, SP.home[1], SW.z + 0.7];
    if (to) await kit.tween(SP, { x: to[0], y: to[1], z: to[2] }, rm() ? 60 : 280, 'out');
    if (!ok(my)) return;
    const flyMs = rm() ? 60 : 380;
    flyParts(part, partPos(part), flyMs / 1000);
    if (part === 'supplies') { for (const id of ROW_FLAP) G.pops['row:' + id] = S.time + Math.random() * 0.2; }
    stat.squash(-0.25);
    await kit.after(flyMs);
    if (!ok(my)) return;
    sBuild(); stat.hop(0.55, 240);
    if (part === 'shut') {
      if (G.benchKind === 'slide') G.bench.add('slide'); else G.shutTemp = true;
    } else G.bench.add(part);
    if (part === 'strip' && G.bench.has('band')) G.bench.delete('strip');
    if (part === 'band') G.bench.delete('strip');
    if (part === 'supplies') { needTag.show(true); if (!rm()) { needTag.inner.classList.remove('is-in'); void needTag.inner.offsetWidth; needTag.inner.classList.add('is-in'); } }
    G.pops[part] = S.time;
    S.burst(partPos(part), { count: 10, up: 3, speed: 3.2, size: 0.75, life: 0.55, colors: [PART_COL[part] || K.banana, K.white, K.limeHi] });
    hitStop(40);
    await kit.after(rm() ? 150 : 300);
    if (!ok(my)) return;
    stat.setMood('proud');
    sfx.good({ streak: Math.min(5, G.log.filter((r) => r.first).length) });
    G.act = null;
    kit.tween(SP, { x: SP.home[0], y: SP.home[1], z: SP.home[2] }, rm() ? 60 : 320, 'inOut').then(() => { SP.busy = false; if (alive) stat.setMood('happy'); });
  }
  /** The lamp: it lights only when the switch on the bench is whole and shut (guard 5: no step skipped by the animation).
   *  The payoff: the bulb, a halo and a cone of warm light over the build, the tag on the lamp turns green (IT WORKS!), the
   *  shop warms up, confetti, the bell, Static jumps. It stays lit until the next item. */
  async function lampTry(my) {
    const whole = G.benchKind === 'slide' ? slideDone() : flapDone();
    if (!whole) return false;
    G.lampOn = true; G.lampSwing = S.time; G.act = 'lamp'; sLamp();
    lampTag.inner.textContent = 'IT WORKS!'; lampTag.inner.classList.add('is-on'); lampTag.show(true);
    if (!rm()) { lampTag.inner.classList.remove('is-in'); void lampTag.inner.offsetWidth; lampTag.inner.classList.add('is-in'); }
    S.burst([LAMP.x, BENCH.top + 2.5, SW.z + 0.8], { count: 24, up: 6, speed: 5, size: 0.8, colors: [K.banana, K.white, K.limeHi, K.bananaHi] });
    stat.setMood('proud'); stat.hop(1.1, 420); setMood('proud', 3);
    kit.after(450, () => { if (ok(my)) stat.hop(0.7, 320); });
    hitStop(60); shake(2);
    await kit.after(rm() ? 700 : 1300);
    if (!ok(my)) return true;
    G.act = null;
    return true;
  }
  function lampOff() { G.lampOn = false; if (lampTag.inner.classList.contains('is-on')) lampTag.show(false); }
  // the gags (spec §6): funny, big, ≤ 2.5 s, skippable with any key after 1 s; Static never makes the mistake, the words do.
  // With o.keep the prop stays on the bench for the model that follows (cleared by gagClear()).
  async function gag(my, text, o = {}) {
    const g = gagOf(text) || 'shrug';
    G.gag = g; G.skip = false; G.act = 'gag:' + g;
    staticSay(text, 0);
    stat.setMood('happy'); SP.busy = true;
    const [mx, my2, mz] = CARD_MID();
    const cx = SW.x + 1.2 * R, cy = SW.y + 0.35 * R, cz = SW.z + 0.7 * R, s = SW.s;
    if (G.benchKind === 'flap' && !G.bench.size && ['boot', 'spoon', 'bandage', 'shades', 'empty', 'dog', 'doList', 'nod', 'bow', 'scratch'].includes(g)) G.cardTemp = true;
    // Static walks to the switch first, so every gag happens in the middle of the bench
    if (!['ear', 'air', 'hunt', 'nod', 'scratch', 'shrug'].includes(g)) { await kit.tween(SP, { x: SW.x + (G.benchKind === 'slide' ? 1.9 : CW) * SW.s + 1.6, z: SW.z + 0.7 }, rm() ? 40 : 240, 'out'); if (!ok(my)) return; }
    if (g === 'boot') { if (G.benchKind === 'slide') showProp('boot', SW.x - 0.3, BENCH.top + 0.4, SW.z + 0.8, { s: 1.05 * s }); else showProp('boot', cx, cy + 0.1, cz + 0.1, { s: 1.2 * s }); sFlomp(); stat.hop(0.8, 300); shakeProp('boot'); }
    else if (g === 'spoon') { showProp('spoon', cx, cy, cz + 0.1, { rz: -0.3, s: 1.3 * s }); sTink(); }
    else if (g === 'bandage') { showProp('bandage', SW.x + CW * 0.5 * s, cy + 1.6 * s, SW.z + 0.5, { rz: 0.5, s: 1.3 * s }); sfx.play('place'); }
    else if (g === 'crumb') { showProp('crumb', mx + 0.2, BENCH.top, SW.z + 1.3, { s: 1.6 }); sTink(); }
    else if (g === 'ball') { const b = showProp('ball', 16, BENCH.top, SW.z + 1.0, { s: 1.9 }); sRumble(); kit.tween(b.position, { x: SW.x + 1.6 }, rm() ? 10 : 900, 'out'); }
    else if (g === 'sofa') { showProp('sofa', SW.x, BENCH.top + 0.3, SW.z + 1.2, { s: 1.5 }); sFlomp(); stat.hop(0.7, 300); }
    else if (g === 'shades') { showProp('shades', SW.x + CW * 0.5 * s, cy + CH * 0.75 * s, SW.z + 0.5, { s: 1.4 * s }); sfx.play('pop'); }
    else if (g === 'ear') { showProp('clip', SP.x - SH * 0.3, SP.y + SH * 0.7, SP.z + 0.3, { rz: 0.6, s: 1.6 }); sfx.play('snap'); stat.setMood('surprised'); stat.squash(0.35); }
    else if (g === 'side') { pressEl.classList.add('is-sideclip'); sfx.play('snap'); }
    else if (g === 'air') { const c = showProp('clip', SP.x - SH * 0.42, SP.y + SH * 0.45, SP.z + 0.4, { s: 1.6 }); sfx.play('snap'); kit.after(300, () => sfx.play('snap', { gain: 0.6 })); if (!rm()) kit.tween(c.rotation, { z: 0.6 }, 300, 'out'); }
    else if (g === 'hunt') { showProp('clip', SP.x - SH * 0.3, SP.y + SH * 0.4, SP.z + 0.4, { s: 1.6 }); showProp('clip2', SP.x + SH * 0.3, SP.y + SH * 0.4, SP.z + 0.4, { s: 1.6 }); SP.tilt = 1; sfx.play('menuMove', { i: 2 }); }
    else if (g === 'empty') { G.cardTemp = true; G.shutTemp = true; sfx.play('place'); stat.setMood('happy'); kit.after(700, () => { if (ok(my)) SP.nod = 1; }); }
    else if (g === 'bow') { SP.bow = 1; sfx.play('staticGiggle', { gain: 0.5 }); }
    else if (g === 'nod') { SP.nod = 1; stat.setMood('puzzled'); }
    else if (g === 'scratch' || g === 'shrug') { SP.tilt = 1; stat.setMood('puzzled'); stat.squash(0.2); }
    else if (g === 'dog') { G.bench.add('dog'); G.pops.dog = S.time; sWoof(); }
    else if (g === 'doList') { stat.hop(0.8, 280); kit.after(400, () => stat.hop(0.5, 220)); sfx.play('tick'); }
    else if (g === 'bare') { G.stickTemp = true; sfx.play('whooshDown', { dur: 0.3, gain: 0.5 }); }
    if (g !== 'dog' && g !== 'ear' && g !== 'nod' && g !== 'scratch' && g !== 'shrug') kit.after(rm() ? 300 : 650, () => { if (ok(my)) { sfx.play('staticGiggle', { gain: 0.4 }); stat.setMood('proud'); } });
    cap('static', 900);
    void mx; void my2; void mz;
    const long = o.ms || (quick ? 900 : 2400);
    const t0 = kit.time;
    while (ok(my) && kit.time - t0 < long / 1000 * ts()) { if (G.skip && kit.time - t0 > (quick ? 0.4 : 1.0)) break; await kit.after(60); }
    if (!ok(my)) return;
    SP.bow = 0; SP.nod = 0; SP.tilt = 0; G.gag = null; G.act = o.keep ? 'model' : null;
    kit.tween(SP, { x: SP.home[0], z: SP.home[2] }, rm() ? 40 : 260, 'inOut').then(() => { SP.busy = false; });
    stat.setMood(o.keep ? 'puzzled' : 'happy');
    if (!o.keep) gagClear();
  }
  function gagClear() { hideProps(); G.cardTemp = false; G.shutTemp = null; G.stickTemp = false; SP.bow = 0; SP.nod = 0; SP.tilt = 0; G.act = null; stat.setMood('happy'); }
  function shakeProp(id) { if (rm() || !props[id]) return; const g = props[id], r0 = g.rotation.z; kit.tween(g.rotation, { z: r0 + 0.25 }, 120, 'out').then(() => kit.tween(g.rotation, { z: r0 - 0.15 }, 140, 'inOut')).then(() => kit.tween(g.rotation, { z: r0 }, 120, 'out')); }

  // ── the drying string ──
  function addPage(kind) { if (G.pages.length < 22) G.pages.push({ kind: kind || 'line', t0: S.time }); }
  function writeString(t) {
    const n = G.pages.length;
    const span = STR.x1 - STR.x0 - 0.6, gap = n > 1 ? Math.min(0.9, span / (n - 1)) : 0;
    let r = 0;
    for (let i = 0; i < n; i++) {
      const p = G.pages[i], x = STR.x0 + 0.4 + i * gap, a = clamp((t - p.t0) / 0.45, 0, 1);
      const y = STR.y - 0.55 + (1 - ease(a)) * -1.2, sw2 = rm() ? 0 : Math.sin(t * 1.3 + i * 0.9) * 0.05;
      pgM.set(i, x, y, STR.z + 0.04 + i * 0.003, 1, 1, 1, sw2, p.kind === 'head' ? K.bananaHi : K.white);
      pegM.set(i, x, STR.y, STR.z + 0.08, 1, 1, 1, 0, K.orange);
      barM.set(i, x, y + 0.34, STR.z + 0.07 + i * 0.003, 1, 1, 1, sw2, p.kind === 'head' ? K.bananaShade : K.banana);
      for (let k = 0; k < 3 && r < 72; k++) rowM.set(r++, x, y + 0.12 - k * 0.17, STR.z + 0.07 + i * 0.003, k === 2 ? 0.6 : 1, 1, 1, sw2, K.grayHi);
    }
    pgM.count(n); pegM.count(n); barM.count(n); rowM.count(r);
    pgM.commit(); pegM.commit(); barM.commit(); rowM.commit();
  }

  // ── per frame: the bench, the parts row, the lamp, the lever, Static, Quill ──
  const _q = new T.Quaternion(), _up = new T.Vector3(0, 1, 0), _a = new T.Vector3(), _b = new T.Vector3(), _d = new T.Vector3();
  const boardPt = new T.Vector3(BOARD.x - 0.6, BENCH.top + 0.26, BOARD.z + 0.3);
  function wire(m, from, on) {
    m.visible = on; if (!on) return;
    from.getWorldPosition(_a); _b.copy(boardPt);
    _d.subVectors(_a, _b); const len = _d.length();
    m.position.copy(_b).addScaledVector(_d, 0.5); m.scale.set(1, Math.max(0.01, len), 1);
    _q.setFromUnitVectors(_up, _d.normalize()); m.quaternion.copy(_q);
  }
  const popScale = (k) => (k == null ? 1 : (() => { const p = S.time - k; if (rm() || p > 0.3) return 1; if (p < 0) return 1; return p < 0.1 ? 0.5 + p * 7 : p < 0.2 ? 1.2 - (p - 0.1) * 2.6 : 0.94 + (p - 0.2) * 0.6; })());
  const WARM = new T.Color('#fff0c0'), COOL = new T.Color('#ffffff');
  function writeBench(dt, t) {
    const flap = G.benchKind === 'flap', B = G.bench;
    const anyCard = flap && (G.cardTemp || blankCard() || ['fold', 'foilA', 'foilB', 'clips', 'dog'].some((p) => B.has(p)));
    cardG.visible = anyCard; slideG.visible = !flap;
    const want = flap ? ((G.shutTemp || (G.lampOn && flapDone())) ? 3.1 : (B.has('fold') || G.cardTemp) ? -0.7 : 0) : 0;
    G.frontA += (want - G.frontA) * Math.min(1, dt * (rm() ? 60 : 7));
    frontPivot.rotation.y = G.frontA;
    foilA.visible = B.has('foilA'); foilB.visible = B.has('foilB');
    foilA.scale.setScalar(popScale(G.pops.foilA)); foilB.scale.setScalar(popScale(G.pops.foilB));
    clipA.visible = clipB.visible = flap && B.has('clips');
    dogPic.visible = flap && B.has('dog'); dogPic.scale.setScalar(popScale(G.pops.dog));
    cardG.scale.setScalar(popScale(G.pops.fold));
    pads.visible = !flap && B.has('pads'); pads.scale.setScalar(popScale(G.pops.pads));
    stick.visible = !flap && (B.has('stick') || G.stickTemp);
    const sk = !flap && (B.has('slide') || G.stickTemp) ? 1 : 0;
    G.stickK += (sk - G.stickK) * Math.min(1, dt * (rm() ? 60 : 5));
    stick.position.set(-0.2 - (1 - G.stickK) * 0.2, 0.25 + G.stickK * 0.95, 0.3);
    sClipL.visible = sClipR.visible = !flap && B.has('clips');
    wire(wireB, flap ? clipB : sClipL, (flap ? clipB.visible && cardG.visible : sClipL.visible));
    wire(wireA, flap ? clipA : sClipR, (flap ? clipA.visible && cardG.visible : sClipR.visible));
    book.visible = B.has('book'); book.scale.setScalar(popScale(G.pops.book));
    band.visible = B.has('band'); bandClip.visible = B.has('bandClip');
    band.scale.setScalar(1.3); band.position.set(SP.x - SH * 0.32, SP.y + SH * 0.3, SP.z + 0.3); bandClip.position.set(SP.x - SH * 0.42, SP.y + SH * 0.36, SP.z + 0.5);
    if (needTag.shown !== (B.has('supplies') && flap)) needTag.show(B.has('supplies') && flap);
    writeRow(t);
    // the lamp: bulb, halo, a cone of warm light, a warm pool on the bench, one swing of the shade; the shop warms up
    G.lampK += ((G.lampOn ? 1 : 0) - G.lampK) * Math.min(1, dt * 7);
    const fl = t - (G.flicker == null ? -9 : G.flicker), flick = fl >= 0 && fl < 0.7 && !rm() && Math.sin(fl * 46) > 0.2;   // the open-circuit flicker
    bulb.material = G.lampK > 0.5 || flick ? bulbOn : bulbOff;
    const lk = G.lampK, pulse = rm() ? 1 : 1 + Math.sin(t * 5) * 0.06;
    glow.visible = lk > 0.02; glow.material.opacity = 0.55 * lk;
    beam.visible = lk > 0.02; beam.material.opacity = 0.26 * lk;
    halo.visible = lk > 0.02; halo.material.opacity = lk; halo.scale.set(4.6 * pulse, 4.6 * pulse, 1);
    if (lights.hemi) { lights.hemi.intensity = 1.85 + 0.25 * lk; lights.hemi.color.copy(COOL).lerp(WARM, lk); }
    const sw2 = t - G.lampSwing;
    lampG.rotation.z = !rm() && sw2 < 1.6 ? Math.sin(sw2 * 7) * 0.08 * (1 - sw2 / 1.6) : 0;
    void shade;
    // the slot's lever: swings down on a pull, springs back
    LV.v += (-LV.a * 90 - LV.v * 12) * dt; LV.a += LV.v * dt;
    const lev = rm() ? 28 : Math.round((28 - LV.a * 150) * 10) / 10;
    if (lev !== G.levDeg) { G.levDeg = lev; pressEl.style.setProperty('--lev', `${lev}deg`); }
    // Static: hops, bows, nods; Quill reads along
    const bow = SP.bow ? Math.sin(t * 6) * 0.25 : 0, nod = SP.nod ? Math.sin(t * 9) * 0.12 : 0, tilt = SP.tilt ? Math.sin(t * 3) * 0.18 : 0;
    stat.obj.position.x = SP.x; stat.obj.position.z = SP.z; stat.y0 = SP.y - Math.abs(bow) * 0.6 + (SP.busy || rm() ? 0 : Math.max(0, Math.sin(t * 1.3)) * 0.12);
    stat.obj.material.rotation = rm() ? 0 : bow + nod + tilt;
    quill.obj.material.rotation = rm() ? 0 : Math.sin(t * 1.4) * 0.025;
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) quill.setMood('happy'); }
  }


  // ── flow ──
  function playList(lv) { return lv.items.filter((d) => !d.spicy && (playAll || !d.extra)); }
  function slots() {
    let scored = 0, star3 = 0;
    levels.forEach((lv, i) => {
      if (i < G.startLi) return;
      for (const d of playList(lv)) {
        if (!d.scored) continue;
        if (d.type === 'manual') { scored += (d.repairs || []).length; star3 += (d.repairs || []).filter((r) => r.starThree).length; } else { scored++; if (d.starThree) star3++; }
      }
    });
    return { scored: Math.max(1, scored), star3 };
  }
  const isSlideLevel = (lv) => (lv.items || []).some((d) => d.type === 'manual' || d.text === 'slide');
  function benchForLevel(li) {
    const lv = levels[li];
    if (isSlideLevel(lv)) return benchReset('slide', []);
    benchReset('flap', li <= 1 ? [] : FLAP_ALL.slice());
  }
  function ticksFor(def, k) {
    const t = def.type, kind = k || t, s = String(def.line || '');
    if (t === 'order' && !def.guided) return ['steps', 'order'];
    if (t === 'logic') return ['order'];
    if (kind === 'exact' && /you will need/i.test(s)) return ['need'];
    if (kind === 'link' && /closes/i.test(s)) return ['why'];
    if (kind === 'intro') return ['what'];
    if (kind === 'heading') return ['need'];
    if (kind === 'ending') return ['end'];
    if (kind === 'order') return ['steps', 'order'];
    return [];
  }
  function partsAt(li) {
    const st = {};
    for (let i = 0; i < li; i++) {
      const lv = levels[i];
      for (const d of playList(lv)) for (const p of ticksFor(d)) st[p] = true;
      if (playList(lv).some((d) => d.type === 'exact')) st.title = true;
    }
    return st;
  }
  function start() {
    const my = ++run;
    hud.level(0, 0);
    if (isRemix) return remixStart(my);
    if (ctx.level > 1) { G.li = Math.min(levels.length - 1, Math.max(0, (ctx.level || 1) - 1)); G.toyDone = true; G.startLi = G.li; }
    G.recapped = G.li === 0;
    renderParts(); counters();
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.li];
    G.ii = 0; G.list = playList(lv);
    hud.title(`${qTitle} · ${lv.name}`);
    const first = G.list[0];
    benchForLevel(G.li);
    if (isSlideLevel(lv)) { G.parts = { title: true, what: true }; G.pages = []; renderParts(); }
    if (first && first.type === 'toy' && !G.toyDone) { hud.level(0, 0); return itemStart(my); }
    hud.level(G.li + 1, levels.length);
    G.phase = 'card'; setRail(); resetItemUI();
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || lv.goal || '', lv.goal ? { text: lv.goal, small: true } : null],
      keys: [{ key: 'space', label: 'PRINT', primary: true }] });
    if (!ok(my)) return;
    if (G.list[0] && G.list[0].type === 'toy') G.ii = 1;
    if (!G.recapped && G.li > 0) {
      // coming back to a later level (DR-26): the pages go back on the string one by one, and Static's build replays
      G.recapped = true;
      if (!isSlideLevel(lv)) { G.parts = partsAt(G.li); renderParts(); }
      const n = isSlideLevel(lv) ? 0 : Math.min(14, levels.slice(0, G.li).reduce((a, l2) => a + playList(l2).filter((d) => d.scored).length, 0) + 2);
      if (!isSlideLevel(lv)) say(LINES.recap, 'happy');
      const keep = Array.from(G.bench); G.bench = new Set();
      for (let i = 0; i < n; i++) kit.after(i * 120, () => { if (!ok(my)) return; addPage(i % 4 ? 'line' : 'head'); sfx.play('count', { i: (i % 8) + 1, gain: 0.5 }); });
      keep.forEach((p, i) => kit.after(300 + i * 260, () => { if (!ok(my)) return; G.bench.add(p); G.pops[p] = S.time; sfx.play('snap', { gain: 0.5 }); }));
      await kit.after(rm() ? 400 : Math.max(n * 120, 300 + keep.length * 260) + 700);
      if (!ok(my)) return;
    }
    itemStart(my);
  }
  function resetItemUI() {
    G.spec = null; G.sel = 0; G.gone = new Set(); G.printed = []; G.showFirst = false; G.repair = 0;
    if (S.lean) S.voice.clear();
    sSayN++; sWrap.style.display = 'none'; heldPin.show(false); say(''); openCircuit(false); benchPageAway(true);
    gagClear(); lampOff(); if (G.benchKind === 'flap') G.shutTemp = null;
    renderBed();
  }
  /** A stable, seeded shuffle of an item's blocks: position is never a clue (spec §6). */
  function shuffled(list, id) {
    const r = kit.rng(`${seedBase}:${id}`), a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const blocksOf = (chs, id, keep) => { const b = chs.map((text, k) => ({ text: String(text), k })); return keep ? b : shuffled(b, id); };
  async function itemStart(my, o = {}) {
    const def = o.def || G.list[G.ii];
    if (!def) return levelDone(my);
    const it = Object.assign({}, def, { li: G.li, ii: G.ii, id: def.id || `${G.li + 1}.${G.ii + 1}` });
    G.item = it;
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.misses = 0; G.queue = []; G.busy = false; G.firstWrong = false; G.usedHint = false;
    G.noHints = !!G.noHintsNext; G.noHintsNext = false;
    S.notYet.reset();
    resetItemUI();
    if (it.type === 'toy') return toyStart(my);
    if (it.type === 'manual') { G.repair = 0; return repairStart(my); }
    setSpec(it);
    if (it.type === 'why' && it.readFirst) return wallStart(my);
    if (it.twist === 'staticSkips') await skipSetup(my);
    if (!ok(my)) return;
    goSet();
  }
  /** The bed for an item (or one repair of the finale). */
  function setSpec(it, rep) {
    const d = rep || it, kind = rep ? rep.kind : it.type, id = rep ? `${it.id}.r${G.repair}` : it.id;
    const t = textOf(it);
    const sp = { mode: 'line', kicker: '', ask: '', story: '', line: '___', blocks: [], answer: d.answer, col: false, keys: ['slide', 'PRESS prints'] };
    if (kind === 'order' && !rep) {
      const cards = it.cards || (it.lines || []).map((n) => (linesOf(t).find((l) => l.n === n) || {}).t || '');
      Object.assign(sp, { mode: 'order', cards, col: true, stepWord: 'STEP', orderItem: it });
      sp.blocks = cards.map((text, k) => ({ text, k }));
      sp.ask = it.guided ? (it.prompt || L('whichNext')) : L('whichNext');
      sp.story = it.guided ? it.title || '' : it.story || '';
      sp.kicker = fill(LINES.stepOf, { n: 1, total: cards.length });
      sp.step = 'STEP 1';
    } else if (kind === 'exact') {
      Object.assign(sp, { line: d.line, blocks: blocksOf(d.choices, id), ask: d.prompt || d.ask || 'Which words can a builder follow? Slide them over the hole.', story: d.story || '' });
      sp.kicker = 'EXACT WORDS';
    } else if (kind === 'link') {
      Object.assign(sp, { mode: d.parts ? 'link' : 'line', parts: d.parts, line: d.line, blocks: blocksOf(d.choices, id), ask: d.ask || 'Which linking word does the right job?', story: d.story || '' });
      sp.kicker = 'JOIN THEM UP';
    } else if (kind === 'heading') {
      const sec = (t.sections || []).find((s) => s.id === d.section) || { lines: [] };
      Object.assign(sp, { mode: 'heading', rows: sec.lines, blocks: blocksOf(d.choices, id), ask: d.ask || 'Which heading goes over this group?' });
      sp.kicker = 'HEADING';
    } else if (kind === 'cut') {
      Object.assign(sp, { mode: 'cut', rows: d.lines.map((x) => ({ t: x })), blocks: d.lines.map((x, k) => ({ text: x, k })), ask: d.story || 'Which line does not belong?', keys: ['reading light', 'PRESS tosses the line'] });
      sp.kicker = 'STEPS';
    } else if (kind === 'label') {
      Object.assign(sp, { mode: 'label', blocks: blocksOf(d.choices, id), ask: d.ask });
      sp.kicker = 'LABEL';
    } else {
      // logic, intro, ending, why, audience and the finale's order pick: whole lines as blocks
      Object.assign(sp, { mode: 'line', line: rep && kind === 'order' ? '___' : '___', blocks: blocksOf(d.choices, id), ask: d.ask || '', story: d.story || '', col: true });
      sp.kicker = { logic: 'ORDER', intro: 'FIRST SENTENCE', ending: 'ENDING', why: 'WHY IT WORKS', audience: 'SPICY · A NEW READER', order: 'STEP 1' }[kind] || 'PRESS';
      if (kind === 'order') { sp.step = 'STEP 1'; sp.ask = d.ask; }
    }
    if (rep) sp.kicker = `${fill(LINES.repairOf, { n: G.repair + 1, total: (it.repairs || []).length })} · ${sp.kicker}`;
    if (it.guided && !rep && kind !== 'order' && it.prompt && sp.ask !== it.prompt && !S.lean) sp.story = [sp.story, it.prompt].filter(Boolean).join(' ');
    sp.kind = kind; sp.rep = rep || null;
    G.spec = sp; G.sel = 0; G.gone = new Set();
    renderBed();
  }
  function goSet() {
    benchPageAway(true);
    G.phase = 'set'; G.busy = false; setRail(); renderBed();
    const it = it0(), sp = G.spec;
    G.slid = false;
    if (!S.lean) say(it.guided && G.ii <= 2 && G.li === 0 ? LINES.readCoach : '', 'happy'); else S.voice.hide('quill');
    hud.describe(`${sp.ask || ''} ${sp.blocks.map((b, k) => `${k + 1}: ${b.text}`).join('. ')}`);
    if (kit.settings && kit.settings.readAloud) readLine(true);   // after the instruction line, which the stage reads once
    flushQueue();
  }
  function readLine(after) {
    const sp = G.spec, b = blockAt(); if (!sp || !b) return;
    try { sfx.say(sp.mode === 'cut' ? b.text : lineWith(sp.line || '___', b.text), after ? { interrupt: false } : undefined); } catch (_) { /* no speech */ }
  }
  function record(first, o = {}) {
    const it = it0();
    if (isRemix || !it.scored) return;
    const star = o.star3 != null ? o.star3 : it.starThree;
    G.log.push({ li: G.li, id: o.id || it.id, first: !!first, star3: star ? !!(first && !G.usedHint) : null });
    counters();
  }
  async function finishItem(my, text) {
    const it = it0();
    G.phase = 'won'; G.busy = true; setRail();
    setMood('proud', 3); stat.setMood('happy');
    const line = text || it.after;
    if (line) say(line, 'proud');
    // the lesson line stays long enough to read; any key moves on after 0.8 s (the child acts sooner)
    const long = rm() ? 900 : quick ? 900 : Math.min(3000, 1200 + String(line || '').length * 20);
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
    G.phase = 'card'; setRail(); resetItemUI();
    if (!isSlideLevel(lv) && playList(lv).some((d) => d.type === 'exact') && !G.parts.title) { tick(['title']); say(LINES.titleFixed, 'proud'); await kit.after(rm() ? 800 : quick ? 800 : 2200); if (!ok(my)) return; say(''); }
    // the bench front does one happy hop, Static jumps; confetti in banana, white and lime (the kit plays the levelClear stinger with the card)
    if (!rm()) { G.spec = { mode: 'none', kicker: `LEVEL ${G.li + 1}`, ask: lv.name, blocks: [] }; renderBed(); pressEl.classList.remove('is-hop'); void pressEl.offsetWidth; pressEl.classList.add('is-hop'); }
    shake(3); stat.hop(1.0, 400); stat.setMood('proud');
    S.burst([SW.x + 1, BENCH.top + 4, SW.z], { count: 30, up: 8, speed: 8, colors: [K.banana, K.white, K.limeHi, K.bananaHi] });
    await kit.after(rm() ? 200 : 700);
    if (!ok(my)) return;
    pressEl.classList.remove('is-hop'); G.spec = null; renderBed();
    if (G.li + 1 < levels.length) {
      await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: lv.name, stars: [stars, 3],
        lines: [lv.newIdea || '', rs.length ? { text: `Right on the first pull: ${firsts} of ${rs.length}.`, small: true } : null],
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
    const firstPull = G.log.filter((r) => r.first).length;
    const star3 = G.log.filter((r) => r.star3).length;
    const stars = starsFor({ firstPull, scored: sl.scored, star3, star3Slots: sl.star3 }, C.stars || {});
    G.phase = 'done'; setRail(); resetItemUI();
    setMood('proud', 10);
    await kit.after(rm() ? 300 : 700);
    if (!ok(my)) return;
    if (!G.completed) {
      G.completed = true;
      ctx.complete({ stars, score: firstPull, data: { firstPull, scored: sl.scored, exact: star3, log: G.log.map((r) => ({ id: r.id, first: r.first })) } });
    }
    const n2 = Math.max(1, Math.ceil((((nums((C.stars || {}).two)[0]) || 14) / ((nums((C.stars || {}).two)[1]) || 19)) * sl.scored));
    const next = stars < 2 ? `For more stars: fixes right on the first pull (${firstPull} of ${sl.scored} today; ${n2} for two stars).`
      : stars < 3 ? 'For three stars: choose every exact word with no hint.' : 'Steps in order, exact words, linking words: a stranger can build it.';
    // lean: a card says at most two short things (docs/design/12): one story beat, then the next star
    const leanNext = stars < 2 ? `Next star: ${n2} fixes right on the first pull.` : stars < 3 ? 'Next star: every exact word, no hint.' : null;
    await kit.cards.finish({ stars, score: firstPull, title: 'The manual printed!', lines: S.lean ? [C.doneShort || 'The manual hangs on the string to dry.', leanNext].filter(Boolean) : [C.done || FALLBACK.done, next] });
    if (!ok(my)) return;
    const spicy = levels.flatMap((lv, li) => lv.items.map((d) => ({ d, li }))).find((x) => x.d.spicy);
    if (spicy && !G.spicyDone) {
      G.phase = 'card';
      const k = await S.card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY!', title: 'A new reader', lines: [spicy.d.story || '', { text: 'Who reads the page changes how you write it.', small: true }],
        keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'right', label: 'PLAY AGAIN' }] });
      if (!ok(my)) return;
      if (k === 'space') { G.spicyDone = true; G.li = spicy.li; G.list = [spicy.d]; G.ii = 0; G.afterSpicy = true; benchReset('slide', ['pads', 'stick', 'clips']); return itemStart(my); }
    }
    restart(my);
  }
  function restart(my) {
    G.li = 0; G.toyDone = true; G.log = []; G.startLi = 0; G.recapped = true; G.parts = {}; G.pages = [];
    counters(); renderParts(); levelStart(my);
  }

  // ── toy: three joke blocks, nothing judged ──
  function toyStart(my) {
    G.phase = 'toy'; G.toyT = 0; G.toyPresses = 0;
    hud.title(`${qTitle} · free play`);
    const it = it0();
    G.spec = { mode: 'line', kicker: 'FREE PLAY', ask: it.prompt || LINES.toyAsk, line: '___!', blocks: ['TEST', 'HELLO', 'KSSH'].map((text, k) => ({ text, k })), keys: ['slide', 'PRESS prints'] };
    G.sel = 0;
    renderBed(); setRail();
    say(LINES.toySay, 'happy');
    void my;
  }
  async function toyPrint(my) {
    const b = blockAt(); if (!b) return;
    G.toyPresses++; G.busy = true;
    pressFx(true);
    await kit.after(rm() ? 100 : 260);
    if (!ok(my)) return;
    flyPage(`${b.text}!`, true);
    await kit.after(rm() ? 150 : 450);
    if (!ok(my)) return;
    heldPin.inner.textContent = `${b.text}!`; heldPin.show(true); stat.hop(0.8, 300); G.act = 'hold';
    if (!rm()) { heldPin.inner.classList.remove('is-in'); void heldPin.inner.offsetWidth; heldPin.inner.classList.add('is-in'); }
    if (b.text === 'KSSH') { sfx.play('staticZap', { gain: 0.5 }); stat.setMood('surprised'); } else sfx.play('staticGiggle', { gain: 0.45 });
    addPage('line');
    kit.after(1400, () => { if (ok(my) && G.phase === 'toy') { heldPin.show(false); stat.setMood('happy'); } });
    G.busy = false; flushQueue();
  }
  async function endToy() {
    const my = run;
    G.phase = 'card'; G.toyDone = true; setRail(); heldPin.show(false);
    say('');
    G.pages = [];
    await S.card({ kind: 'toyEnd', kicker: S.lean ? null : 'THE HOW-TO PRESS', title: 'Print it, build it', lines: [it0().after || 'Whatever you print, Static will build.', S.lean ? null : { text: 'Static builds every line just as it is printed.', small: true }],   // lean: the line above says it
      keys: [{ key: 'space', label: "LET'S PRINT", primary: true }] });
    if (!ok(my)) return;
    if (levels[G.li]) { hud.title(`${qTitle} · ${levels[G.li].name}`); hud.level(G.li + 1, levels.length); }
    G.ii++;
    itemStart(my);
  }

  // ── the press: every pull ──
  function pressFx(good) {
    sChunk();
    LV.v = rm() ? 0 : -6.5;
    pressAnim();
    if (good) kit.after(80, () => { hitStop(40); shake(2); });
  }
  /** One pull of the press on a set line. */
  async function pull(my) {
    const sp = G.spec, it = it0(), b = blockAt();
    if (!sp || !b) return;
    if (G.gone.has(G.sel)) { S.notYet('space', { shout: false }); return; }
    if (sp.mode === 'cut') return cutPull(my);
    const rep = sp.rep;
    let right;
    if (sp.mode === 'order') right = judgeOrder(sp.orderItem, G.printed, b.k) === 'right';
    else right = (rep ? judgeRepair(rep, b.k) : judgeChoice(Object.assign({}, it, { type: sp.kind }), b.k)) === 'right';
    const text = sp.mode === 'heading' ? b.text : lineWith(sp.line || '___', b.text);
    G.busy = true; G.phase = 'print'; setRail();
    if (S.lean) S.voice.hide('quill'); else sayWrap.style.display = 'none';   // Quill's question has done its job
    pressFx(right);
    await kit.after(rm() ? 120 : 300);
    if (!ok(my)) return;
    flyPage(text);
    // Static reads the printed line word for word (a bar runs under the words), then acts it out at once
    const readMs = rm() ? 120 : quick ? 260 : Math.min(900, 260 + text.split(/\s+/).length * 55);
    readSweep(readMs); SP.tilt = 1; stat.setMood('puzzled'); G.act = 'read';
    await kit.after(readMs);
    SP.tilt = 0; stat.setMood('happy'); G.act = null;
    if (!ok(my)) return;
    if (right) return rightPrint(my, b, text);
    return missPrint(my, b, text);
  }
  async function rightPrint(my, b, text) {
    const sp = G.spec, it = it0(), rep = sp.rep;
    const kind = sp.kind;
    // the line on the bed keeps its exact words, each with a small picture of what it names
    if (sp.mode === 'heading') { renderBed({ stamped: true }); sStamp(); }
    else if (sp.mode === 'link') { renderBed({ join: true, exact: true }); sJoin(); hitStop(40); }
    else if (sp.mode === 'label') renderBed({ exact: true });
    else if (sp.mode !== 'order') renderBed({ exact: true, pics: kind === 'exact' });
    G.bpKind = kind === 'heading' ? 'head' : 'line';    // it goes up on the string when it leaves the bench
    if (sp.mode === 'order') {
      G.printed.push(b.k);
      const total = sp.cards.length;
      await staticBuild(my, partOfLine(text));
      if (!ok(my)) return;
      if (G.printed.length < total) {
        sp.blocks = sp.blocks.filter((x) => x.k !== b.k);
        sp.kicker = fill(LINES.stepOf, { n: G.printed.length + 1, total }); sp.step = `STEP ${G.printed.length + 1}`;
        if (it.guided) sp.ask = L('whichNext');
        G.sel = 0;
        benchPageAway(true);
        G.busy = false; G.phase = 'set'; setRail(); renderBed(); flushQueue();
        return;
      }
      record(!G.firstWrong);
      if (!it.guided) tick(ticksFor(it));
      sp.blocks = [b]; sp.noTray = true; G.sel = 0; sp.step = `STEP ${total}`; renderBed({ exact: true });
      if (!it.guided && G.benchKind === 'flap') { await staticBuild(my, 'shut'); if (!ok(my)) return; await lampTry(my); if (!ok(my)) return; }
      return finishItem(my, it.after);
    }
    // choices, exact words, links, headings, labels, endings, whys
    if (rep) record(!G.firstWrong, { id: `${it.id}.r${G.repair + 1}`, star3: !!rep.starThree }); else record(!G.firstWrong);
    if (rep) tick(ticksFor({ type: 'manual', line: rep.line }, kind)); else tick(ticksFor(it, kind));
    if (rep) {
      const part = ['pads', 'gap', 'stick', 'clips', 'slide'][G.repair];
      if (part !== 'gap') await staticBuild(my, part === 'slide' ? null : part);
      else { sfx.good({ streak: 3 }); stat.hop(0.4, 220); }
      if (!ok(my)) return;
      G.repair++;
      if (G.repair < (it.repairs || []).length) {
        await kit.after(rm() ? 300 : quick ? 300 : 500);
        if (!ok(my)) return;
        return repairStart(my);
      }
      return finale(my);
    }
    let part = null;
    if (kind === 'why') part = partOfLine(b.text) === 'shut' ? 'shut' : null;
    else if (kind === 'intro' || kind === 'logic' || kind === 'audience' || kind === 'label') part = null;
    else if (kind === 'heading') part = sp.rows && /need/i.test(b.text) ? 'supplies' : null;
    else part = partOfLine(text);
    if (part === 'shut') { await staticBuild(my, 'shut'); if (!ok(my)) return; await lampTry(my); }
    else if (part) await staticBuild(my, part);
    else if (kind !== 'why') { stat.hop(0.4, 220); sfx.good({ streak: 2 }); }
    if (!ok(my)) return;
    if (kind === 'why') {
      if (it.twist === 'staticSkips') { await staticBuild(my, 'clips'); if (!ok(my)) return; await staticBuild(my, 'shut'); if (!ok(my)) return; await lampTry(my); if (!ok(my)) return; }
      sfx.good({ streak: 3 });
      return proofShow(my, it.after);
    }
    return finishItem(my, it.after);
  }
  async function missPrint(my, b, text) {
    const sp = G.spec, it = it0(), rep = sp.rep, kind = sp.kind;
    G.firstWrong = true; G.misses++;
    // 1. funny: Static does exactly what the page says
    const src = rep ? rep.staticDoes : it.staticDoes;
    let doesTxt = Array.isArray(src) ? src[b.k] : null;
    if (sp.mode === 'order') doesTxt = orderGag(text, it);
    if (kind === 'link') { renderBed({ bump: true, wob: true }); sBumpCarts(); }
    if (doesTxt) await gag(my, doesTxt, { keep: true });
    else if (kind !== 'link') await gag(my, kind === 'heading' ? 'Static reads the list as another kind of part and scratches its head.' : 'Static reads the page, tries it, and scratches its head.', { ms: quick ? 600 : 1500, keep: true });
    else await kit.after(rm() ? 300 : 1000);
    if (!ok(my)) return;
    // 2. then the model: the printed line beside what Static built; the word the builder could not see wobbles
    G.phase = 'side';
    renderBed({ wob: true, pics: kind === 'exact' });
    openCircuit(true);                                   // the lamp over the bench flickers and stays dark; its tag says OPEN CIRCUIT
    sfx.miss(); cap('wobble', 1000); sStamp();
    const off = sp.mode === 'order' ? 'orderOff' : offFor(kind);
    const ws = (rep ? rep.wrongSay : it.wrongSay) || [];
    // both screens (doc 12): one line, the specific one if the item has it (OPEN CIRCUIT is already on the lamp)
    if (!S.lean) sWrap.style.display = 'none';
    say(ws[b.k] ? ws[b.k] : L(off), 'puzzled');
    G.skip = false;
    const t0 = kit.time;
    while (ok(my) && kit.time - t0 < (quick ? 1.0 : 2.3) * ts()) { if (G.skip && kit.time - t0 > 0.6) break; await kit.after(60); }
    if (!ok(my)) return;
    // 3. the bed slides back out with the same blocks in the tray
    if (S.lean) S.voice.hide('static'); else sWrap.style.display = 'none';
    openCircuit(false); benchPageAway(false); gagClear();
    G.busy = false; G.phase = 'set'; setRail(); renderBed({ anim: true });
    if (G.misses >= 2 && !G.noHints) autoHint();
    flushQueue();
  }
  function orderGag(text, it) {
    const p = partOfLine(text);
    if (p === 'shut') return it.wrongDoes && /shut/i.test(it.wrongDoes) ? it.wrongDoes : 'Static shuts a card with no foil in it. Then it waits for a key press. And waits.';
    if (p === 'bandClip') return it.wrongDoes || 'Static clips EARTH to a strip that is not there yet. The clip bites the air.';
    if (p === 'clips') return 'Static holds two clips and looks for foil that is not there yet.';
    if (p === 'foilA' || p === 'foilB') return 'Static tapes a foil square to a flat card. Which cover? There is no fold yet, so no cover.';
    if (p === 'band') return 'Static wraps… nothing around its wrist. There is no strip yet.';
    return it.wrongDoes || 'Static tries that step. The bench is not ready for it yet.';
  }
  // ── cut: a reading light walks the list, PRESS tosses the lit line ──
  async function cutPull(my) {
    const sp = G.spec, it = it0();
    const r = judgeCut(it, G.sel);
    G.busy = true; G.phase = 'print'; setRail();
    if (r === 'right') {
      record(!G.firstWrong);
      sp.rows[G.sel].gone = true; renderBed(); sToss(); cap('biscuit', 900);
      await kit.after(rm() ? 400 : 800);
      if (!ok(my)) return;
      if (/biscuit|dog/i.test(sp.rows[G.sel].t)) { sWoof(); await gag(my, it.staticDoes || LINES.dogKept, { ms: quick ? 900 : 2200 }); if (!ok(my)) return; G.bench.add('dog'); G.pops.dog = S.time; }
      return finishItem(my, it.after);
    }
    G.firstWrong = true; G.misses++;
    sp.rows[G.sel].kept = true; renderBed();
    sfx.miss();
    say(L('cutOff'), 'puzzled');
    await kit.after(rm() ? 500 : 1200);
    if (!ok(my)) return;
    G.busy = false; G.phase = 'set'; setRail();
    if (G.misses >= 2 && !G.noHints) autoHint();
    flushQueue();
  }
  // ── why: the wall, the question, the proof lines ──
  async function wallStart(my) {
    const it = it0(), t = textOf(it);
    let i = 0;
    const wall = (t.sections || []).map((s) => ({ heading: s.heading, lines: (s.lines || []).map((l) => ({ ...l, i: i++ })) }));
    G.wallI = 0; G.wallMax = i - 1; G.wallSec = 0;
    G.spec = { mode: 'wall', kicker: 'THE WALL', ask: it.prompt || LINES.wallAsk, wall, blocks: [], keys: ['reading light', 'the question, at the end'] };
    G.phase = 'wall'; setRail(); renderBed();
    say(LINES.wallAsk, 'happy');
    // the manual comes off the string to fill the wall: pages flutter down
    sfx.play('whooshDown', { dur: 0.3, gain: 0.4 });
    void my;
  }
  function wallMove(dir) {
    const sp = G.spec, n = G.wallI + dir;
    if (n < 0) { sfx.play('bump', { gain: 0.5 }); return; }
    if (n > G.wallMax) { wallDone(); return; }
    G.wallI = n;
    G.wallSec = sp.wall.findIndex((s) => s.lines.some((l) => l.i === n));
    sfx.play('menuMove', { i: n % 6, gain: 0.45 });
    renderBed();
    const l = sp.wall[G.wallSec].lines.find((x) => x.i === n);
    if (l) { hud.describe(`Line ${l.n}: ${l.t}`); if (kit.settings && kit.settings.readAloud) { try { sfx.say(l.t); } catch (_) { /* no speech */ } } }
    if (n === G.wallMax) say(LINES.wallDone, 'happy');
  }
  function wallDone() {
    if (G.wallI < G.wallMax) { wallMove(1); return; }
    const it = it0();
    sfx.play('menuSelect');
    setSpec(it);
    goSet();
  }
  async function skipSetup(my) {
    // spec §5: Static skips line 11, the clip step, and shuts the flap anyway
    say(LINES.skipSetup, 'surprised');
    G.bench.delete('clips'); G.shutTemp = true; sfx.play('place');
    await kit.after(rm() ? 600 : quick ? 600 : 1500);
    if (!ok(my)) return;
  }
  async function proofShow(my, after) {
    const it = it0(), t = textOf(it);
    const rows = (it.proof || []).map((n) => linesOf(t).find((l) => l.n === n)).filter(Boolean);
    if (rows.length) {
      G.spec = Object.assign({}, G.spec, { mode: 'proof', rows, ask: it.ask, blocks: [], keys: null });
      renderBed(); sfx.play('spark', { gain: 0.5 });
    }
    return finishItem(my, after);
  }
  // ── the finale: five repairs to a new manual, then Static builds it and the press prints ──
  function repairStart(my) {
    const it = it0(), rep = (it.repairs || [])[G.repair];
    if (!rep) return finale(my);
    G.firstWrong = false; G.usedHint = false; G.misses = 0; G.rung = 0; G.idle = 0;
    setSpec(it, rep);
    if (G.repair === 0 && it.story) G.spec.story = it.story;
    goSet();
    void my;
  }
  async function finale(my) {
    const it = it0();
    G.phase = 'won'; G.busy = true; setRail();
    // Static slides the stick across the gap: the lamp lights
    await staticBuild(my, 'slide');
    if (!ok(my)) return;
    await lampTry(my);
    if (!ok(my)) return;
    say(L('lamp'), 'proud');
    await kit.after(rm() ? 600 : quick ? 600 : 1300);
    if (!ok(my)) return;
    // the whole manual prints: three ka-CHUNKs on the beat of the bed (music.nextGrid, never a timer), one page each
    say(LINES.printAll, 'proud'); cap('print', 1600);
    const now = E && E.ready && E.ready() ? E.now : 0;
    let times = [0, 0.5, 1.0];
    try { if (E && E.music && E.music.running) { const t1 = E.music.nextGrid(2), t2 = E.music.nextGrid(2, t1 + 0.02), t3 = E.music.nextGrid(2, t2 + 0.02); times = [t1 - now, t2 - now, t3 - now].map((x) => Math.max(0, x)); } } catch (_) { /* no grid */ }
    times.forEach((d, k) => {
      sChunk(d, 'chunk' + k);
      window.setTimeout(() => { if (!ok(my)) return; LV.v = rm() ? 0 : -6.5; pressAnim(); addPage(k === 0 ? 'head' : 'line'); S.burst([STR.x0 + 2 + k * 2, STR.y - 1, STR.z + 0.5], { count: 10, up: 4, speed: 4, colors: [K.banana, K.white, K.limeHi] }); }, d * 1000);
    });
    await kit.after(Math.max(...times) * 1000 / Math.max(1, (kit.speed || 1)) + (rm() ? 400 : 900));
    if (!ok(my)) return;
    S.burst([0, 9, 2], { count: 30, up: 10, speed: 9, colors: [K.banana, K.white, K.lime] });
    G.busy = false;
    return finishItem(my, it.after);
  }

  // ── input ──
  function canAct() { return !S.cardOpen && !kit.cards.open && alive; }
  const LIVE = new Set(['toy', 'set', 'wall', 'remix1', 'remix2', 'remixNum']);
  function onKey(key) {
    if (!canAct()) return;
    if (key === 'space') {
      // edge-triggered with a 250 ms lock-out: one closing of a homemade switch is one pull
      const now = performance.now();
      if (now - G.lastSpaceMs < 250) return;
      G.lastSpaceMs = now;
    }
    if (G.busy || !LIVE.has(G.phase)) {
      G.skip = true;
      if (key !== 'space' && G.busy && G.queue.length < 2) G.queue.push(key);
      return;
    }
    G.idle = 0;
    const ph = G.phase, my = run;
    if (ph === 'wall') { if (key === 'space') wallDone(); else wallMove(key === 'right' ? 1 : -1); return; }
    if (ph === 'remix1' || ph === 'remix2' || ph === 'remixNum') return remixKey(my, key);
    if (key === 'left' || key === 'right') return slide(key === 'right' ? 1 : -1);
    if (key === 'space') return ph === 'toy' ? toyPrint(my) : pull(my);
  }
  function slide(dir) {
    const sp = G.spec; if (!sp || !sp.blocks.length) return;
    const n = sp.blocks.length;
    if (G.phase === 'toy') G.toyPresses++;
    for (let k = 0; k < n; k++) { G.sel = (G.sel + dir + n) % n; if (!G.gone.has(G.sel) || sp.mode === 'cut') break; }
    G.slid = true;
    sShick(); updateSel(true, dir);
    const b = blockAt();
    hud.describe(sp.mode === 'cut' ? b.text : lineWith(sp.line || '___', b.text));
    if (kit.settings && kit.settings.readAloud) readLine();
    guideGlow(); flushQueue();
  }
  function flushQueue() {
    if (G.busy || !G.queue.length) return;
    const k = G.queue.shift();
    kit.after(30, () => onKey(k));
  }
  const offs = [];
  for (const k of ['left', 'right', 'space']) offs.push(keys.on(k, () => onKey(k)));
  offs.push(keys.on('f', () => onHint()));
  // finish nudge: the reading light has reached the wall's last line; SPACE (ANSWER) goes on to the question
  offs.push(S.rail.nudge('space', () => G.phase === 'wall' && !G.busy && G.wallI >= G.wallMax));
  for (const k of ['up', 'down', 'click']) offs.push(keys.on(k, () => { if (canAct()) sfx.play('tick', { gain: 0.4 }); }));

  const LEAN_VERB = { '◀ BACK': 'BACK', 'NEXT ▶': 'NEXT', '◀ UP': 'UP', 'DOWN ▶': 'DOWN', QUESTION: 'ANSWER', 'NOT YET': 'NOT YET', 'HAVE IT': 'HAVE IT' };
  function railSet(key, label, off) {
    const b = railBtn(key); if (!b) return;
    if (S.lean) label = LEAN_VERB[label] || label;
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    // off = this key does nothing here (greyed); while Static acts the keys only rest (any key skips a gag): a subtle wait
    const wait = off === 'wait';
    S.rail.off(key, !!off && !wait);
    b.classList.toggle('hp-wait', wait);
  }
  function setRail() {
    const ph = G.phase, live = LIVE.has(ph) && !G.busy, w = live ? false : 'wait';
    if (ph === 'wall') { railSet('left', '◀ UP', w); railSet('right', 'DOWN ▶', w); railSet('space', 'QUESTION', w); }
    else if (ph === 'remix1') { railSet('left', 'NOT YET', w); railSet('right', 'HAVE IT', w); railSet('space', 'PRESS', true); }
    else if (ph === 'remix2') { railSet('left', 'STUCK', w); railSet('right', 'NEXT ▶', true); railSet('space', S.lean ? 'IT WORKS' : 'PRESS', w); }
    else if (ph === 'remixNum') { railSet('left', '◀ BACK', w); railSet('right', 'NEXT ▶', w); railSet('space', 'PICK', w); }
    else if (G.spec && G.spec.mode === 'cut') { railSet('left', '◀ UP', w); railSet('right', 'DOWN ▶', w); railSet('space', 'TOSS', w); }
    else { railSet('left', '◀ BACK', w); railSet('right', 'NEXT ▶', w); railSet('space', 'PRESS', w); }
    // lean: the F HINT key shows only while F has something to say
    S.hintKey(live && !isRemix && !(ph === 'set' && G.noHints));
    guideGlow();
  }
  function guideGlow() {
    for (const k of ['left', 'right', 'space']) S.rail.glow(k, false);
    if (G.phase === 'toy') { S.rail.glow(G.toyPresses < 3 ? 'right' : 'space', G.toyPresses < 6); return; }
    const it = it0();
    if (it.guided && G.phase === 'set' && !G.busy) S.rail.glow(G.slid ? 'space' : 'right', true);   // never marks the right block
    if (G.rung >= 4 && G.phase === 'set' && G.spec && G.spec.mode === 'order') S.rail.glow('space', true);
  }

  // ── hints (F): Static's four rungs; the ladder follows the item ──
  function ladderKey() {
    const sp = G.spec, kind = sp ? sp.kind : it0().type;
    return ({ order: 'order', logic: 'order', exact: 'exact', label: 'exact', link: 'link', intro: 'section', heading: 'section', cut: 'section', ending: 'section', audience: 'section', why: 'why' })[kind] || 'section';
  }
  function autoHint() { if (G.rung < 1) { G.rung = 1; G.rungAt = kit.time; G.usedHint = true; staticPoint(); } }
  function staticPoint() {
    const lad = hintsCfg[ladderKey()] || [];
    if (lad[0]) hud.caption(lad[0].replace(/[()]/g, ''), 3000);
    sfx.play('staticZap', { gain: 0.5 }); stat.hop(0.6, 260); cap('static', 900);
    const sp = G.spec; if (!sp) return;
    const key = ladderKey();
    if (key === 'order') { G.showFirst = true; renderBed(); kit.after(3200, () => { if (G.showFirst) { G.showFirst = false; if (G.phase === 'set') renderBed(); } }); }
    else if (key === 'exact') { bedEl.querySelectorAll('.hp-tb').forEach((t, k) => { if (FUZZY.test(sp.blocks[k].text) && k !== indexOfK(sp.answer)) { t.classList.remove('is-wob'); void t.offsetWidth; t.classList.add('is-wob'); } }); SP.tilt = 1; kit.after(1500, () => { SP.tilt = 0; }); }
    else if (key === 'link') { const pg = bedEl.querySelector('.hp-pages'); if (pg && !rm()) { pg.classList.add('is-join'); kit.after(800, () => pg.classList.remove('is-join')); } }
    staticSay(lad[0] ? lad[0].replace(/[()]/g, '') : 'Psst! Look here!', 2600);
  }
  const indexOfK = (k) => (G.spec ? G.spec.blocks.findIndex((b) => b.k === k) : -1);
  function onHint() {
    if (!canAct()) return;
    const ph = G.phase;
    if (ph === 'toy') { say('Try every pad: BACK, NEXT and your switch!', 'happy'); return; }
    if (ph === 'wall') { staticSay('Read each line out loud. Then NEXT.', 2200); return; }
    if (!G.item || ph !== 'set' || isRemix) return;
    if (G.noHints) { staticSay(LINES.noHints, 2000); return; }
    if (G.rung > 0 && kit.time - G.rungAt < 3) { stat.squash(0.3); staticSay(LINES.waitHint, 1200); return; }
    const lad = hintsCfg[ladderKey()] || [];
    G.usedHint = true;
    sfx.play('hint', { gain: 0.6 });
    if (G.rung >= 4) { staticSay(lad[3] || '', 3500); return; }
    G.rung++; G.rungAt = kit.time;
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(lad[1] || '', 6000);
    else if (G.rung === 3) say(lad[2] || '', 'happy', S.lean ? null : 'QUILL SHOWS YOU');
    else { staticSay(lad[3] || '', 5000); staticNarrows(); }
  }
  function staticNarrows() {
    // rung 4: Static narrows it; the child finishes, and the next item is done alone
    const sp = G.spec; if (!sp) return;
    G.noHintsNext = true;
    stat.hop(1.0);
    if (sp.mode === 'order') { const want = sp.orderItem.answerOrder[G.printed.length]; const k = indexOfK(want); if (k >= 0) { G.sel = k; updateSel(true); sShick(); } guideGlow(); return; }
    if (sp.mode === 'cut') { const k = it0().answer; if (k !== G.sel) { G.sel = k; updateSel(true); } return; }
    const ans = indexOfK(sp.answer);
    const wrongs = sp.blocks.map((b, k) => k).filter((k) => k !== ans && !G.gone.has(k));
    if (wrongs.length > 1 || (wrongs.length && sp.blocks.length > 2)) {
      const x = wrongs[0]; G.gone.add(x);
      if (G.sel === x) G.sel = sp.blocks.findIndex((b, k) => !G.gone.has(k));
      updateSel(false); sfx.play('whooshDown', { dur: 0.3 }); sfx.play('staticGiggle', { gain: 0.5 });
    }
  }

  // ── remix: the reader test (spec §8). The game counts parts; it never reads or judges the writing. ──
  async function remixStart(my) {
    hud.title(`${qTitle} · ${LINES.remixTitle}`);
    hud.level(1, 1);
    benchReset('flap', []);
    G.rx = { labels: (remixCfg.parts || FALLBACK.remix.parts).slice(0, 10), ticks: [], at: 0, n: null };
    G.rx.ticks = G.rx.labels.map(() => false);
    renderParts();
    G.phase = 'card'; setRail();
    const saved = sget(remixCfg.saveKey, []);
    await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: LINES.remixTitle, lines: [remixCfg.ask || 'Count the parts of your own manual. Then trade.',
      { text: Array.isArray(saved) && saved.length ? `Manuals tested so far: ${saved.length}. The game saves counts, never your words.` : 'The game saves counts, never your words.', small: true }],
    keys: [{ key: 'space', label: 'COUNT OUR PARTS', primary: true }] });
    if (!ok(my)) return;
    remixAsk();
  }
  function remixAsk(fresh) {
    const rx = G.rx;
    G.phase = 'remix1'; G.busy = false;
    G.spec = { mode: 'line', kicker: `PART 1 · THE WRITERS · ${rx.ticks.filter(Boolean).length} OF ${rx.labels.length}`, ask: LINES.remixRead, line: fill(LINES.remixPart, { part: '___' }), blocks: [{ text: rx.labels[rx.at], k: 0 }],
      noTray: true, keysHtml: `<div class="hp-keys"><span class="s25-key">←</span> ${esc(LINES.remixNotYet)} · <span class="s25-key">→</span> ${esc(LINES.remixHave)}</div>` };
    renderParts(fresh); renderBed(); setRail();
    hud.describe(fill(LINES.remixPart, { part: rx.labels[rx.at] }));
    if (kit.settings && kit.settings.readAloud) { try { sfx.say(fill(LINES.remixPart, { part: rx.labels[rx.at] })); } catch (_) { /* no speech */ } }
  }
  const nextOpen = (from) => { const rx = G.rx, n = rx.labels.length; for (let d = 1; d <= n; d++) { const k = (from + d) % n; if (!rx.ticks[k]) return k; } return -1; };
  async function remixKey(my, key) {
    const rx = G.rx;
    if (G.phase === 'remix1') {
      if (key === 'right') {
        rx.ticks[rx.at] = true; sStamp(); sfx.play('snap', { gain: 0.6 });
        const k = nextOpen(rx.at);
        if (k < 0) return remixReady(my);
        const was = rx.at; rx.at = k; say('', null); remixAsk(was);
      } else if (key === 'left') {
        say(LINES.remixLater, 'kind'); sfx.play('menuBack');
        const k = nextOpen(rx.at); if (k >= 0 && k !== rx.at) { rx.at = k; remixAsk(); }
      } else sfx.play('tick', { gain: 0.5 });
      return;
    }
    if (G.phase === 'remix2') {
      if (key === 'space') return remixWorks(my);
      if (key === 'left') {
        G.phase = 'remixNum';
        G.spec = { mode: 'line', kicker: 'PART 2 · STUCK', ask: LINES.remixStuck, line: 'OPEN CIRCUIT AT STEP ___', blocks: [1, 2, 3, 4, 5, 6, 7, 8].map((n, k) => ({ text: String(n), k })), keys: ['choose the step', 'PICK'] };
        G.sel = 0; renderBed(); setRail(); sfx.play('menuMove');
      }
      return;
    }
    if (G.phase === 'remixNum') {
      if (key === 'left' || key === 'right') return slide(key === 'right' ? 1 : -1);
      if (key === 'space') return remixStuck(my, G.sel + 1);
    }
  }
  async function remixReady(my) {
    G.phase = 'print'; G.busy = true; setRail(); renderParts();
    pressFx(true);
    say(LINES.remixReady, 'proud');
    await kit.after(rm() ? 600 : 1600);
    if (!ok(my)) return;
    G.phase = 'remix2'; G.busy = false;
    G.spec = { mode: 'line', kicker: 'PART 2 · THE READERS', ask: LINES.remixBuildSay, line: '___', blocks: [{ text: LINES.remixBuild, k: 0 }], noTray: true,
      keysHtml: `<div class="hp-keys"><span class="s25-key">SPACE</span> ${esc(LINES.remixClosed)} · <span class="s25-key">←</span> ${esc(LINES.remixStuckKey)}</div>` };
    G.sel = 0; renderBed(); setRail();
    say(LINES.remixBuildSay, 'happy');
  }
  async function remixWorks(my) {
    G.phase = 'print'; G.busy = true; setRail();
    pressFx(true);
    await kit.after(rm() ? 200 : 400);
    if (!ok(my)) return;
    G.spec = { mode: 'cert', kicker: 'READER\'S TEST', ask: LINES.remixWorksSay, blocks: [], html: `<div class="hp-cert"><div class="hp-cert__t">${esc(LINES.remixWorks)}</div><div class="hp-cert__line"></div><div class="hp-cert__l">the manual's title</div></div>` };
    renderBed();
    benchReset('flap', FLAP_ALL.slice()); G.shutTemp = true; await lampTry(my);
    say(LINES.remixWorksSay, 'proud');
    return remixDone(my, { parts: G.rx.ticks.filter(Boolean).length, tested: true, stuckAt: null });
  }
  async function remixStuck(my, n) {
    G.phase = 'print'; G.busy = true; setRail();
    sStamp(); sOpenMotif();
    G.spec = { mode: 'cert', kicker: 'READER\'S TEST', ask: fill(LINES.remixOpenSay, { n }), blocks: [], html: `<div class="hp-cert"><div class="hp-cert__t is-open">${esc(fill(LINES.remixOpen, { n }))}</div><div class="hp-cert__l">${esc(fill(LINES.remixOpenSay, { n }))}</div></div>` };
    renderBed();
    say(fill(LINES.remixOpenSay, { n }), 'kind');
    return remixDone(my, { parts: G.rx.ticks.filter(Boolean).length, tested: false, stuckAt: n });
  }
  async function remixDone(my, rec) {
    const saved = (Array.isArray(sget(remixCfg.saveKey, [])) ? sget(remixCfg.saveKey, []) : []).slice();
    saved.unshift(rec);
    sset(remixCfg.saveKey, saved.slice(0, remixCfg.maxSaved || 5));
    await kit.after(rm() ? 900 : quick ? 900 : 2600);
    if (!ok(my)) return;
    if (!G.completed) { G.completed = true; ctx.progress(1, 'a reader test was saved'); ctx.complete({ stars: 3, score: rec.parts, data: { remix: true, ...rec } }); }
    G.phase = 'card'; setRail();
    await S.card({ kind: 'remixNext', kicker: 'REMIX', title: rec.tested ? 'It closed!' : 'Fix that step', lines: [rec.tested ? 'Another crew built your switch from your words alone.' : `Write step ${rec.stuckAt} again with exact words. Then trade again.`, { text: 'Swap jobs and test another manual.', small: true }],
      keys: [{ key: 'space', label: 'AGAIN', primary: true }] });
    if (!ok(my)) return;
    remixStart(my);
  }

  // ── per frame ──
  S.onFrame((dt, t) => {
    writeBench(dt, t);
    placeBalloon(sayWrap, QHEAD); placeBalloon(sWrap, SHEAD());
    writeString(t);
    readingHold(READ_PHASES.has(G.phase) && !G.busy && !S.cardOpen);
    // a switch left shut does nothing more; after 4 s the lever shows a small "open your switch" pill (no penalty)
    if (keys.isDown('space') && canAct()) G.spaceHeld += dt / ts(); else G.spaceHeld = 0;
    const pill = G.spaceHeld > 4;
    if (pillPin.shown !== pill) pillPin.show(pill);
    const it = G.item;
    const idleOk = G.phase === 'set' && it && !it.guided && !G.noHints && !S.cardOpen && !G.busy && !isRemix && it.type !== 'toy';
    if (idleOk) { G.idle += dt; if (G.idle > 20 * ts()) { G.idle = 0; autoHint(); } }
    if (G.phase === 'toy') {
      G.toyT += dt / ts();
      const sec = (it && it.seconds) || 15;
      if (!G.busy && ((G.toyT >= sec && G.toyPresses >= 4) || G.toyT >= sec + 10) && (S.settled(1500) || G.toyT > sec + 25)) { G.phase = 'card'; endToy(); }
    }
  });

  // ── test hooks ──
  const DECOY = /\b(thing|but|STEPS|neat|some room)\b/;
  function botTarget(noMiss) {
    const sp = G.spec, it = it0();
    if (!sp || !sp.blocks.length) return 0;
    let want;
    if (sp.mode === 'order') want = sp.orderItem.answerOrder[G.printed.length];
    else if (sp.mode === 'cut') return it.answer;
    else want = sp.answer;
    if (!noMiss && !G.botMiss[G.li] && !G.firstWrong) {
      const decoy = sp.blocks.findIndex((b, k) => b.k !== want && !G.gone.has(k) && (DECOY.test(b.text) || (sp.mode === 'order' && /^Last,/.test(b.text) && G.printed.length === 0)));
      if (decoy >= 0) return decoy;
    }
    const k = indexOfK(want);
    return k < 0 ? 0 : k;
  }
  const hooks = {
    state() {
      const it = G.item, sp = G.spec, b = blockAt();
      return { level: G.li + 1, item: G.ii, id: it && it.id, type: it && it.type, phase: G.phase, busy: G.busy, sel: G.sel, repair: G.repair,
        line: sp && b ? lineWith(sp.line || '___', b.text) : null, block: b ? b.text : null, bench: Array.from(G.bench), lamp: G.lampOn, gag: G.gag, act: G.act || null, wallI: G.wallI, printed: G.printed.length, parts: Object.assign({}, G.parts),
        pages: G.pages.length, firstPull: G.log.filter((r) => r.first).length, completed: G.completed, mode: ctx.mode, played: G.list.length,
        card: S.cardKind || (kit.cards.open ? kit.cards.current : null), stats: S.stats() };
    },
    get level() { return G.li + 1; },
    /** layout probe for the screenshot checks: where the bench front's top edge, the bench and the heads land */
    probe() { const p = (v) => Math.round(S.project(v).y); return { band: pressEl.offsetTop, vh: S.view.clientHeight, benchBack: p([0, BENCH.top, BENCH.z - BENCH.d / 2]), benchFront: p([0, BENCH.top, BENCH.z + BENCH.d / 2]), staticTop: p([SP.x, SP.y + SH, SP.z]), quillTop: p([QUILL_AT[0], QUILL_AT[1] + QUILL_H, QUILL_AT[2]]), lamp: p([LAMP.x, LAMP.y, LAMP.z]), row: p([ROW.x0, BENCH.top, ROW.z]) }; },
    win() {
      run++; S.closeCard(); kit.cards.close();
      const sl = slots(); G.log = [];
      for (let k = 0; k < sl.scored; k++) G.log.push({ li: levels.length - 1, id: 'w' + k, first: true, star3: k < sl.star3 });
      G.completed = false; G.busy = false;
      if (isRemix) { G.completed = true; ctx.progress(1, 'win'); ctx.complete({ stars: 3, score: 8, data: { remix: true } }); return; }
      finish();
    },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const press = async (k) => { await keys.press(k, 40); await kit.after(50); };
      let toyK = 0, remixLeft = false;
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 200, 40); continue; }
        if (G.phase === 'toy') { if (G.toyPresses >= 7 || G.busy) { await kit.after(150); continue; } await press(['right', 'right', 'space', 'left', 'space', 'right', 'space'][toyK++ % 7]); await kit.after(240); continue; }
        if (G.busy || !LIVE.has(G.phase)) { await kit.after(70); continue; }
        if (G.phase === 'wall') { await press(G.wallI < G.wallMax ? 'right' : 'space'); await kit.after(90); continue; }
        if (G.phase === 'remix1') { if (!remixLeft) { remixLeft = true; await press('left'); } else await press('right'); await kit.after(120); continue; }
        if (G.phase === 'remix2') { await press('space'); await kit.after(300); continue; }
        const t = botTarget();
        if (G.sel === t) {
          const sp = G.spec, b = blockAt();
          const want = sp.mode === 'order' ? sp.orderItem.answerOrder[G.printed.length] : sp.mode === 'cut' ? null : sp.answer;
          if (b && want != null && b.k !== want) G.botMiss[G.li] = true;
          await kit.after(260);
          await press('space');
          await kit.after(320);
        } else await press('right');
      }
      return G.completed;
    },
  };

  window.__game = hooks;
  start();

  return {
    destroy() {
      readingHold(false); alive = false; run++;
      for (const off of offs) off();
      if (kit.el) { kit.el.classList.remove('hp-on'); const c = kit.el.querySelector('.mmk-caption'); if (c) c.style.top = ''; }
      try { glow.geometry.dispose(); glow.material.dispose(); band.geometry.dispose(); bulbOn.dispose(); beam.geometry.dispose(); beam.material.dispose(); haloTex.dispose(); halo.material.dispose(); } catch (_) { /* gone */ }
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() { readingHold(false); },
    resume() { if (G.lastSay && kit.settings && kit.settings.readAloud && G.phase !== 'done') sfx.say(G.lastSay); },
  };
}
