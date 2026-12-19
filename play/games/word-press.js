// MAKEY MAKEY WORLD — play/games/word-press.js  ·  "Word Press" (ela-03 The Word Works; L.4.4b, L.4.4a, RF.4.3a)
// Spec: docs/curriculum/games/word-press.md. Content: web/data/quests/ela-03.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js.
//
// Story Harbor at night, the print shop on the dock. The type drawers spilled, and the type broke into chunks that
// carry meaning. Five drawers sit across the front of the desk, one over each pad of the child's tray: two PREFIX,
// two ROOT, one SUFFIX. Touch pads in reading order: each piece clacks into the composing stick. Pull PRINT (click):
// the right word prints a sheet with a sentence to read aloud; a real word with another meaning prints with a gag
// picture; parts that make no word print a blank stamped NOT A WORD YET, which Static wears as a cape. Later: chop
// words from the passage "How a Voice Travels", hunt context clues, print Static a name tag and name an invention.
//
// Pure, DOM-free exports for Node tests: stickWord, judgePrint, partMeanings, drawerAt, cycleDrawer, inventOk,
// clueJudge, starsFor, kidSafe, printables, sentenceIn, selfTest
//   node -e "import('./web/play/games/word-press.js').then(m=>console.log(m.selfTest(require('./web/data/quests/ela-03.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';

export const meta = {
  id: 'word-press', title: 'Word Press', pathway: 'ela',
  controls: ['left', 'up', 'down', 'right', 'space', 'click'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure logic ───────────────────────────────────────────
export const PAD_KEYS = ['left', 'up', 'down', 'right', 'space'];
const DEFAULT_PADS = [
  { key: 'left', zone: 'prefix', slot: 1 }, { key: 'up', zone: 'prefix', slot: 2 },
  { key: 'down', zone: 'root', slot: 1 }, { key: 'right', zone: 'root', slot: 2 }, { key: 'space', zone: 'suffix', slot: 1 },
];
const ZONE_RANK = { prefix: 0, root: 1, suffix: 2 };
const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
const padInfo = (key, pads = DEFAULT_PADS) => (pads || DEFAULT_PADS).find((p) => p.key === key) || null;

/** The word a stick prints: its parts joined in touch order. */
export const stickWord = (stick) => (stick || []).filter(Boolean).map(String).join('');

const sameBag = (a, b) => a.length === b.length && a.slice().sort().join('|') === b.slice().sort().join('|');
/** 'match' | 'outOfOrder' | 'realWrong' | 'notYet' | 'empty' (spec §4.2). */
export function judgePrint(item, stick, dict) {
  const s = (stick || []).filter(Boolean);
  if (!s.length) return 'empty';
  const word = stickWord(s).toLowerCase();
  const target = String((item && item.word) || '').toLowerCase();
  if (target && word === target) return 'match';
  const ans = (item && item.answer) || [];
  if (ans.length && sameBag(ans, s)) return 'outOfOrder';
  if (own(dict, word)) return 'realWrong';
  return 'notYet';
}
/** What each piece in the stick means (["far", "look"]); never a made-up definition. */
export const partMeanings = (stick, parts) => (stick || []).filter(Boolean).map((p) => (own(parts, p) ? parts[p].means : p));

const cleanList = (l) => (Array.isArray(l) ? l : l == null ? [] : [l]).filter((x) => x != null && x !== '');
/** The list a pad cycles through in an `invent` item (P1 prefix, P2 prefix2, R1 root, R2 root2, S suffix). */
export function inventList(item, key, pads = DEFAULT_PADS) {
  const p = padInfo(key, pads);
  if (!p || !item || !item.drawers) return [];
  const d = item.drawers;
  const name = p.zone + (p.slot > 1 ? String(p.slot) : '');
  return cleanList(own(d, name) ? d[name] : p.slot > 1 ? [] : d[p.zone]);
}
/** The piece of type above a pad. In an `invent` item, `n` is the cycle index (0 = empty). '' = empty drawer. */
export function drawerAt(item, key, n = 0, pads = DEFAULT_PADS) {
  if (!item || !item.drawers) return '';
  if (item.type === 'invent' || item.cycle) { const l = inventList(item, key, pads); return n > 0 ? l[n - 1] || '' : ''; }
  const p = padInfo(key, pads);
  if (!p) return '';
  const l = cleanList(item.drawers[p.zone]);
  return l[p.slot - 1] || '';
}
/** Invent: the next cycle index for a pad (… → last → empty → first …). */
export function cycleDrawer(item, key, n = 0, pads = DEFAULT_PADS) {
  const len = inventList(item, key, pads).length;
  return len ? (n + 1) % (len + 1) : 0;
}

// Kid-safe: anything the press can print is checked against two lists. STRONG words are caught anywhere inside a
// printed word; SHORT ones only as the whole word (so "scope" + "er" = "scopeer" is fine, a printed "pee" is not).
const BLOCK_STRONG = ['fuck', 'shit', 'cunt', 'cock', 'dick', 'piss', 'slut', 'whore', 'bitch', 'porn', 'nazi', 'rape', 'fag', 'wank', 'twat',
  'boob', 'butt', 'fart', 'poop', 'turd', 'pube', 'penis', 'vagina', 'pussy', 'bastard', 'bollock', 'retard', 'anus', 'sex', 'homo', 'kkk',
  'coon', 'spic', 'chink', 'gook', 'nigg', 'nude', 'kill', 'crap', 'damn', 'suck', 'ass', 'stupid', 'idiot', 'loser', 'balls', 'bugger'];
const BLOCK_WHOLE = ['pee', 'die', 'dead', 'hate', 'dumb', 'bum', 'tit', 'tits', 'cum', 'hell', 'ugly', 'jerk', 'anal', 'dong', 'puke', 'arse', 'kys', 'tard', 'fuk', 'nig'];
/** True when a printed word is safe to show: no strong word inside it, and not a short rude word by itself. */
export function kidSafe(word) {
  const w = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
  return !BLOCK_STRONG.some((b) => w.includes(b)) && !BLOCK_WHOLE.includes(w);
}
/** What the press shows for a stick: the joined word, or (if that is not kid-safe) its parts with dots between. */
export function printedForm(stick) {
  const s = (stick || []).filter(Boolean);
  const w = stickWord(s);
  return kidSafe(w) ? w : s.join(' · ');
}

/** Invent rule (config: two or three pieces from at least two zones; a dictionary word already exists). */
export function inventOk(stick, dict, rule, parts) {
  const r = Object.assign({ min: 2, max: 3, zones: 2 }, rule && typeof rule === 'object' ? rule : {});
  const s = (stick || []).filter(Boolean);
  if (s.length < r.min) return 'tooFew';
  if (s.length > r.max) return 'tooMany';
  const zones = new Set(s.map((p) => (own(parts, p) ? parts[p].zone : p)));
  if (zones.size < r.zones) return 'oneZone';
  const word = stickWord(s).toLowerCase();
  if (own(dict, word)) return 'exists';
  if (!kidSafe(word)) return 'blocked';
  return 'ok';
}
export const clueJudge = (item, i) => !!item && Number(i) === Number(item.clue);
/** Final stars (spec + config.stars): 1 = done and invention named; 2 = ≥ 10 orders first pull; 3 = also every clue alone. */
export function starsFor(firstPulls, cluesNoHint, cfg = {}) {
  const needPulls = cfg.firstPulls == null ? 10 : cfg.firstPulls, needClues = cfg.clues == null ? 4 : cfg.clues;
  if ((firstPulls || 0) < needPulls) return 1;
  return (cluesNoHint || 0) >= needClues ? 3 : 2;
}

/** Every word an item's drawers can print: ordered picks of 1–3 different pads (or, for invent, filled drawers in pad order). */
export function printables(item, pads = DEFAULT_PADS, shown = false) {
  const out = new Set();
  const add = (arr) => out.add(shown ? printedForm(arr) : arr.join(''));
  if (!item || !item.drawers) return out;
  if (item.type === 'invent' || item.cycle) {
    const lists = PAD_KEYS.map((k) => ['', ...inventList(item, k, pads)]);
    const rec = (i, acc) => {
      if (acc.length > 3) return;
      if (i === lists.length) { if (acc.length) add(acc); return; }
      for (const p of lists[i]) rec(i + 1, p ? acc.concat(p) : acc);
    };
    rec(0, []);
    return out;
  }
  const keys = PAD_KEYS.filter((k) => drawerAt(item, k, 0, pads));
  const rec = (acc) => {
    if (acc.length) add(acc.map((k) => drawerAt(item, k, 0, pads)));
    if (acc.length === 3) return;
    for (const k of keys) if (!acc.includes(k)) rec(acc.concat(k));
  };
  rec([]);
  return out;
}
/** All picks (as pad-key arrays) that print `word` from an item's drawers. */
function picksFor(item, word, pads) {
  const keys = PAD_KEYS.filter((k) => drawerAt(item, k, 0, pads));
  const res = [];
  const rec = (acc) => {
    if (acc.length && acc.map((k) => drawerAt(item, k, 0, pads)).join('') === word) res.push(acc);
    if (acc.length === 3) return;
    for (const k of keys) if (!acc.includes(k)) rec(acc.concat(k));
  };
  rec([]);
  return res;
}

const normWords = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
/** Does `sentence` appear in `text`? Its words in order, inside a window at most `slack` words longer. */
export function sentenceIn(sentence, text, slack = 3) {
  const w = normWords(sentence), p = normWords(text);
  if (!w.length) return false;
  for (let i = 0; i < p.length; i++) {
    if (p[i] !== w[0]) continue;
    let j = 1, k = i + 1;
    while (j < w.length && k < p.length && k - i < w.length + slack) { if (p[k] === w[j]) j++; k++; }
    if (j === w.length) return true;
  }
  return false;
}
const splitSentences = (para) => String(para || '').split(/(?<=[.!?])\s+/).filter(Boolean);
/** The passage sentence for an item: the first one with its word that matches the item's sentence (or just has the word). */
function findSentence(passage, word, hint) {
  const paras = (passage && passage.paragraphs) || [];
  const re = new RegExp(`\\b${String(word || '').replace(/[^a-z]/gi, '')}\\b`, 'i');
  let first = null;
  for (let pi = 0; pi < paras.length; pi++) {
    const ss = splitSentences(paras[pi]);
    for (let si = 0; si < ss.length; si++) {
      if (!re.test(ss[si])) continue;
      if (!first) first = { pi, si };
      if (hint && (sentenceIn(hint, ss[si], 3) || sentenceIn(ss[si], hint, 3))) return { pi, si };
    }
  }
  return first;
}

/** Node self-test of the pure functions + the quest content. Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  const D = { telescope: { parts: ['tele', 'scope'] }, microscope: { parts: ['micro', 'scope'] } };
  const P = { tele: { zone: 'prefix', means: 'far' }, micro: { zone: 'prefix', means: 'small' }, scope: { zone: 'root', means: 'look' }, er: { zone: 'suffix', means: 'a person' } };
  const it = { type: 'order', word: 'telescope', answer: ['tele', 'scope'], drawers: { prefix: ['tele', 'micro'], root: ['scope', 'phone'], suffix: 'er' } };
  eq(stickWord(['tele', 'scope']), 'telescope', 'stickWord');
  eq(judgePrint(it, [], D), 'empty', 'judge empty');
  eq(judgePrint(it, ['tele', 'scope'], D), 'match', 'judge match');
  eq(judgePrint(it, ['scope', 'tele'], D), 'outOfOrder', 'judge out of order');
  eq(judgePrint(it, ['micro', 'scope'], D), 'realWrong', 'judge real word');
  eq(judgePrint(it, ['tele', 'micro'], D), 'notYet', 'judge not yet');
  eq(partMeanings(['tele', 'micro'], P), ['far', 'small'], 'partMeanings');
  eq([drawerAt(it, 'left'), drawerAt(it, 'up'), drawerAt(it, 'down'), drawerAt(it, 'right'), drawerAt(it, 'space')], ['tele', 'micro', 'scope', 'phone', 'er'], 'drawerAt');
  const inv = { type: 'invent', drawers: { prefix: ['tele', 'micro'], prefix2: ['re'], root: ['scope'], root2: [], suffix: ['er', ''] } };
  eq([cycleDrawer(inv, 'left', 0), cycleDrawer(inv, 'left', 1), cycleDrawer(inv, 'left', 2)], [1, 2, 0], 'cycleDrawer wraps through empty');
  eq(drawerAt(inv, 'left', 2), 'micro', 'drawerAt invent');
  eq(drawerAt(inv, 'space', 2), '', 'invent drops empty entries');
  eq(inventOk(['tele'], D, null, P), 'tooFew', 'invent too few');
  eq(inventOk(['tele', 'micro'], D, null, P), 'oneZone', 'invent one zone');
  eq(inventOk(['tele', 'scope'], D, null, P), 'exists', 'invent exists');
  eq(inventOk(['micro', 'scope', 'er'], D, null, P), 'ok', 'invent ok');
  eq(inventOk(['tele', 'micro', 'scope', 'er'], D, null, P), 'tooMany', 'invent too many');
  eq(clueJudge({ clue: 1 }, 1), true, 'clue right'); eq(clueJudge({ clue: 1 }, 2), false, 'clue off');
  eq([starsFor(9, 4), starsFor(10, 3), starsFor(12, 4)], [1, 2, 3], 'starsFor');
  eq([kidSafe('telescope'), kidSafe('scopeer'), kidSafe('pee'), kidSafe('bigbutt')], [true, true, false, false], 'kidSafe');
  eq(printedForm(['pe', 'e']), 'pe · e', 'printedForm dots an unsafe join');
  eq(sentenceIn('a ship can still hear the radio', 'On a murky night a ship can still hear the harbor radio.'), true, 'sentenceIn slack');
  eq(sentenceIn('the dog barks', 'The cat sleeps.'), false, 'sentenceIn miss');
  eq(printables(it).size, 85, 'printables count');
  f.push(...contentCheck(config || FALLBACK));
  return f;
}

/** Content checks (spec §11) on play.config. Returns a list of problems ([] = all good). */
export function contentCheck(config) {
  const f = [];
  const C = config || {};
  const parts = C.parts || {}, dict = C.dictionary || {}, pads = C.pads || DEFAULT_PADS;
  for (const [w, e] of Object.entries(dict)) {
    if (!Array.isArray(e.parts) || e.parts.join('') !== w) f.push(`dictionary ${w}: parts ${JSON.stringify(e.parts)} do not join to it`);
    let last = -1;
    for (const p of e.parts || []) {
      if (!own(parts, p)) { f.push(`dictionary ${w}: part "${p}" is not in parts`); continue; }
      const r = ZONE_RANK[parts[p].zone];
      if (r == null) f.push(`part ${p}: unknown zone ${parts[p].zone}`);
      else if (r < last) f.push(`dictionary ${w}: ${p} (${parts[p].zone}) is out of reading order`);
      else last = r;
    }
    if (!kidSafe(w)) f.push(`dictionary ${w}: not kid-safe`);
  }
  const passText = ((C.passage && C.passage.paragraphs) || []).join(' ');
  if (C.passage && C.passage.words != null) {
    const n = passText.split(/\s+/).filter(Boolean).length;
    if (Math.abs(n - C.passage.words) > 5) f.push(`passage has ${n} words, config says ${C.passage.words}`);
  }
  const unsafe = new Set();
  const nCards = (C.cardPads || ['left', 'down', 'space']).length;
  (C.levels || []).forEach((lv, li) => (lv.items || []).forEach((item, ii) => {
    const tag = `level ${lv.id || li + 1} item ${ii + 1} (${item.type}${item.word ? ' ' + item.word : ''})`;
    if (item.type === 'order' || item.type === 'chop') {
      const ans = item.answer || [];
      if (ans.join('') !== item.word) f.push(`${tag}: answer ${JSON.stringify(ans)} does not join to ${item.word}`);
      if (!own(dict, item.word)) f.push(`${tag}: ${item.word} is not in the dictionary`);
      for (const p of ans) {
        const z = own(parts, p) ? parts[p].zone : null;
        const inZone = z && cleanList((item.drawers || {})[z]).includes(p);
        if (!inZone) f.push(`${tag}: answer part ${p} is not in its ${z || '?'} drawer`);
      }
      const picks = picksFor(item, item.word, pads);
      if (picks.length !== 1) f.push(`${tag}: ${picks.length} drawer picks print ${item.word} (want exactly 1)`);
    }
    if (item.type === 'clue') {
      if (!Array.isArray(item.chunks) || item.chunks.length > nCards) f.push(`${tag}: needs up to ${nCards} chunks`);
      else if (!(item.clue >= 0 && item.clue < item.chunks.length)) f.push(`${tag}: clue ${item.clue} is not a chunk`);
      if (C.passage && !sentenceIn((item.chunks || []).join(' '), passText, 3)) f.push(`${tag}: its sentence is not in the passage`);
    }
    if (item.type === 'chop' && C.passage && !sentenceIn(item.sentence, passText, 3)) f.push(`${tag}: sentence is not in the passage`);
    if (item.type === 'chop' || item.type === 'clue') {
      if (!Array.isArray(item.meanings) || item.meanings.length > nCards) f.push(`${tag}: needs up to ${nCards} meanings`);
      else if (!(item.meaning >= 0 && item.meaning < item.meanings.length)) f.push(`${tag}: meaning ${item.meaning} out of range`);
    }
    if (item.word && !kidSafe(item.word)) unsafe.add(item.word);
    // every stick the drawers can make, as the press would show it (joined, or dotted when the join is not kid-safe)
    for (const w of printables(item, pads, true)) if (!w.split(' · ').every(kidSafe)) unsafe.add(w);
  }));
  for (const p of Object.keys(parts)) if (!kidSafe(p) || !kidSafe(parts[p].means)) unsafe.add(p);
  for (const w of unsafe) f.push(`the press could show "${w}", which is on the blocklist`);
  return f;
}

// ─────────────────────────────────────────── fallback content (standalone, no quest) ───────────────────────────────────────────
const FALLBACK = {
  pads: DEFAULT_PADS, printKey: 'click', cardPads: ['left', 'down', 'space'],
  parts: {
    tele: { zone: 'prefix', means: 'far' }, micro: { zone: 'prefix', means: 'small' }, photo: { zone: 'prefix', means: 'light' },
    auto: { zone: 'prefix', means: 'self' }, re: { zone: 'prefix', means: 'again, or back' }, un: { zone: 'prefix', means: 'not, or undo' },
    sub: { zone: 'prefix', means: 'under' }, graph: { zone: 'root', means: 'write or draw' }, phone: { zone: 'root', means: 'sound' },
    scope: { zone: 'root', means: 'look' }, port: { zone: 'root', means: 'carry' }, print: { zone: 'root', means: 'press words onto paper' },
    er: { zone: 'suffix', means: 'a person or thing that does it' }, able: { zone: 'suffix', means: 'can be done' },
  },
  dictionary: {
    telescope: { parts: ['tele', 'scope'], means: 'a tool for seeing far away', sentence: 'Keeper Wren watches the boats through her telescope.' },
    telephone: { parts: ['tele', 'phone'], means: 'a machine that carries your voice far away', sentence: "Tally's telephone rang in the middle of her best trick." },
    telegraph: { parts: ['tele', 'graph'], means: 'a machine that writes far away with clicks', sentence: 'The telegraph clicked a message across the whole country.' },
    microphone: { parts: ['micro', 'phone'], means: 'a part that catches small sounds', sentence: 'Quill leaned in close to the microphone and said good night.' },
    microscope: { parts: ['micro', 'scope'], means: 'a tool for seeing tiny things', sentence: 'Under the microscope, one grain of sand looked like a boulder.' },
    photograph: { parts: ['photo', 'graph'], means: 'a picture made with light', sentence: 'Ohm keeps a photograph of the first sprout.' },
    autograph: { parts: ['auto', 'graph'], means: 'your own name, written by you', sentence: "Pip signed an autograph on Tally's helmet." },
    report: { parts: ['re', 'port'], means: 'news you carry back to tell others', sentence: 'Quill read the weather report on the radio.' },
    portable: { parts: ['port', 'able'], means: 'easy to carry', sentence: "Quill's portable radio fits in one hand." },
    reprint: { parts: ['re', 'print'], means: 'to print again', sentence: 'The ink smeared, so Quill had to reprint the poster.' },
    printer: { parts: ['print', 'er'], means: 'a machine or person that prints', sentence: 'The printer hummed and pushed out a warm page.' },
  },
  levels: [
    { id: 1, name: 'Pull the press', newIdea: 'Tap the parts in order, then pull PRINT.', items: [
      { type: 'toy', seconds: 15, scored: false, drawers: { prefix: ['tele', 'micro'], root: ['scope', 'phone'], suffix: 'er' }, say: 'A toy press! Touch any type. Pull PRINT. See what comes out.' },
      { type: 'order', guided: true, scored: false, order: 'a tool for seeing far away', drawers: { prefix: ['tele', 'micro'], root: ['scope', 'phone'], suffix: 'er' },
        answer: ['tele', 'scope'], word: 'telescope', script: [{ say: 'Far comes first. Touch TELE.', wait: 'tele' }, { say: 'Scope means look. Touch SCOPE.', wait: 'scope' }, { say: 'Now pull the PRINT lever!', wait: 'print' }],
        after: 'Tele, scope. Far, look. You built it in reading order.' }] },
    { id: 2, name: 'Far, small, light', newIdea: 'Each part carries a piece of the meaning.', items: [
      { type: 'order', scored: true, order: 'a machine that carries your voice far away', drawers: { prefix: ['micro', 'tele'], root: ['phone', 'graph'], suffix: 'er' }, answer: ['tele', 'phone'], word: 'telephone', after: 'Tele, phone. Far, sound.' },
      { type: 'order', scored: true, order: 'a picture made with light', drawers: { prefix: ['photo', 'auto'], root: ['scope', 'graph'], suffix: 'er' }, answer: ['photo', 'graph'], word: 'photograph', after: 'Photo, graph. Light, draw.' }] },
    { id: 3, name: 'Name your invention', newIdea: 'Real parts can build a brand-new word.', items: [
      { type: 'invent', scored: false, cycle: true, drawers: { prefix: ['tele', 'micro', 'photo', 'auto', 'sub'], prefix2: ['un', 're'], root: ['graph', 'phone', 'scope'], root2: ['port', 'print'], suffix: ['er', 'able'] },
        say: 'Each pad flips its drawer. Use two or three pieces.', saveKey: 'inventionName', after: 'A NEW WORD. It goes in your radio show.' }] },
  ],
};
const DEFAULT_LINES = {
  printed: 'Printed! {word}: {meanings}. Read it out loud.', realWrong: '{word} is a real word! It means {means}. Not this order, though.',
  notYet: '{word}? Not a word yet. Its parts say: {meanings}.', outOfOrder: 'Right parts! Read them left to right. Which comes first?',
  empty: 'Nothing to print yet. Touch some type first.', stickFull: 'The press holds three pieces. Touch one to take it out.',
  readIt: 'Read the sentence out loud. Then pull the lever again.', chopped: '{chunks}. You read it in parts.',
  meaningFits: 'That meaning fits the sentence.', meaningOff: 'Try that meaning in the sentence. Does it make sense there?',
  clueFound: 'That is the clue. It is {clueType}.', notClue: 'That does not explain the word. Which words tell its meaning?',
  newWord: 'A NEW WORD! Nobody has printed it before.', exists: '{word} already exists! Invent a brand-new one.',
};
const DEFAULT_HINTS = {
  order: ['(Static sits on the most important word.)', 'Which piece of type means each idea in the order?', "Watch Quill do another: 'a tool for measuring heat' is thermo, then meter.", "I'll light two pieces. One is right. You choose!"],
  chop: ['(Static taps the word once for each part.)', 'Do you see a part you know at the start? At the end?', "Watch: 'telescope' is tele, then scope. Far, then look.", "I'll touch the first part. You do the rest!"],
  clue: ['(Static points at the commas.)', "Look for 'called', 'for example', or words that say it again.", "Watch: 'The pup was ravenous, so hungry it ate the bowl.' The clue says it again.", "I'll cover a chunk that is not the clue. Pick from two!"],
  invent: ['(Static spins the drawers.)', 'What will your machine do? Find a part for each idea.', "Watch Quill invent one: 'photoporter', a thing that carries light.", "I'll pick a root. You add a prefix or a suffix!"],
};
const DEFAULT_CAPS = { type: 'clack: type drops into the stick', takeBack: 'tick: type hops out', print: 'ka-CHUNK: the press prints', notYet: 'fwip: a blank sheet',
  realWrong: 'ding-ding: a real word, a different one', stamp: 'thump: a stamp', drawers: 'rattle: the drawers refill', newWord: 'ta-da: a brand-new word' };
// Lean (?ui=lean, docs/design/11): the ONE instruction line for each moment says the goal, never the keys.
const GOAL = {
  toy: 'Build any word and print it!',
  order: 'Print the word for “{order}”',
  orderPull: 'Build the word for “{order}”',   // when a PRINT piece of type is on a key (the lever's key then says PULL)
  read: 'Read the sentence out loud.',
  tag: 'Read your name tag out loud.',
  chop: 'Chop the glowing word into parts.',
  friend: 'Chop your friend\'s word into parts.',
  meaning: 'What does {word} mean here?',
  clue: 'Find the clue that explains {word}.',
  clueMeaning: 'So what does {word} mean?',
  nameTag: 'Print a name tag for Static.',
  invent: 'Invent a word for a new machine.',
  remix: 'Invent a word for a friend.',
  frames: 'What kind of thing is {word}?',
};
// Lean balloons: a line over 12 words gets a short twin here (stage25d leanLine); the bot run must leave window.__leanLong empty.
const LEAN_SAY = {
  'Read the order. Which pieces say that? Touch them in reading order.': 'Which pieces say that? Touch them in reading order.',
};

// ─────────────────────────────────────────── the game ───────────────────────────────────────────
const INK = '#1f1a2e';
const ZCOL = { prefix: '#ff5068', root: '#ffd21a', suffix: '#35dc8a', tag: '#39c8ff' };
const ZDARK = { prefix: '#b80c22', root: '#7a5200', suffix: '#00873f', tag: '#1a9fd6' };
const DOCK_Y = 1.2, DESK_Z = 4.6, DESK_TOP = 2.4, WALL_Z = -6.4;
const DX = { left: -13.0, up: -8.6, down: -2.7, right: 1.7, space: 7.6 };
const STICK = { x: -4.6, y: 3.9, z: 0.7 }, SLOT_DX = 3.9;
const PX = 6.4, PZ = -2.6;
const QX0 = 13.4, QZ = -0.2;
const STAT_HOME = [-15.0, DESK_TOP, DESK_Z - 0.5];
const CLUE_NAMES = { definition: 'DEFINITION', example: 'EXAMPLE', restatement: 'RESTATEMENT' };
const CLUE_ICON = { definition: '=', example: 'e.g.', restatement: '↻' };

const GAME_CSS = `
.wp-say{appearance:none;flex:none;display:inline-grid;place-items:center;width:46px;height:46px;padding:0;border-radius:50%;border:4px solid ${INK};background:#ffd21a;color:${INK};
  box-shadow:0 3px 0 ${INK};cursor:pointer;pointer-events:auto}
.wp-say svg{width:24px;height:24px}
.wp-say:active{transform:translateY(2px);box-shadow:0 1px 0 ${INK}}
.s25-view{isolation:isolate}
.wp-order{position:absolute;left:18px;top:22px;width:min(720px,58%);box-sizing:border-box;padding:26px 18px 12px 24px;border-radius:24px;
  background:#fff;color:${INK};border:5px solid ${INK};box-shadow:7px 7px 0 ${INK};z-index:2;display:flex;flex-direction:column;gap:6px;transition:opacity .2s}
.wp-order.is-hide{display:none}
.wp-order__k,.wp-pass__k{position:absolute;top:-21px;left:22px;padding:4px 14px 5px;background:#ffd21a;color:#1f1a2e;border:4px solid ${INK};border-radius:10px;transform:rotate(-3deg);
  font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label);box-shadow:3px 3px 0 ${INK};white-space:nowrap}
.wp-order__row{display:flex;align-items:center;gap:14px}
.wp-order__t{flex:1;font-family:var(--font-read);font-weight:700;font-size:32px;line-height:1.2}
.wp-order__t mark{background:#ffd21a;color:${INK};border-radius:8px;padding:0 5px;box-shadow:0 0 0 3px ${INK}}
.wp-order__t u{text-decoration:underline 5px #35dc8a;text-underline-offset:6px}
.wp-model{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-family:var(--font-read);font-weight:600;font-size:var(--type-m);color:#7a5200;border-top:3px dashed #e3e6ec;padding-top:6px}
.wp-model:empty{display:none}
.wp-model b{font-weight:800;color:${INK};background:#fff3b8;border-radius:8px;padding:0 6px}
.wp-type{display:flex;flex-direction:column;align-items:center;min-width:min(128px,var(--pw,250px));max-width:var(--pw,250px);padding:5px 16px 8px;background:#fff;color:${INK};border:4px solid ${INK};
  box-shadow:4px 4px 0 ${INK};transition:transform .15s,opacity .2s,filter .2s;white-space:nowrap}
.wp-type b{font-family:var(--font-read);font-weight:800;font-size:31px;line-height:1.1}
.wp-type i{font-style:normal;font-family:var(--font-read);font-weight:500;font-size:var(--type-s);line-height:1.2;color:#3f444b;white-space:normal;text-align:center}
.wp-type.is-prefix{border-radius:999px 16px 16px 999px;background:#ffd6d0;padding-left:22px}
.wp-type.is-root{border-radius:16px;background:#fff3b8}
.wp-type.is-suffix{border-radius:16px 999px 999px 16px;background:#cdf5dc;padding-right:22px;max-width:min(calc(var(--pw,250px) * 1.5),var(--xw,999px))}
.wp-type.is-out{opacity:.5;border-style:dashed;transform:scale(.92)}
.wp-type.is-empty{background:#d8f6ff;border-style:dashed;min-width:110px}
.wp-type.is-empty b{color:#3f444b}
.wp-type.is-dim{opacity:.35;filter:grayscale(.8)}
.wp-type.is-glow{animation:wp-glow 1s ease-in-out infinite}
.wp-type.is-hop{animation:wp-hop .3s ease-out}
.wp-type.is-shake{animation:wp-shake .36s ease-in-out}
.s25[data-motion=reduced] .wp-type.is-glow,.s25[data-motion=reduced] .wp-type.is-hop,.s25[data-motion=reduced] .wp-type.is-shake{animation:none}
.s25[data-motion=reduced] .wp-type.is-glow{box-shadow:0 0 0 6px #ffd21a,4px 4px 0 ${INK}}
@keyframes wp-glow{50%{box-shadow:0 0 0 6px #ffd21a,0 0 26px 8px #ffd21a,4px 4px 0 ${INK};transform:translateY(-4px)}}
@keyframes wp-hop{40%{transform:translateY(-12px) scale(1.06)}}
@keyframes wp-shake{20%{transform:translateX(-8px) rotate(-4deg)}60%{transform:translateX(8px) rotate(4deg)}}
.wp-slot{display:flex;align-items:center;justify-content:center;min-width:min(112px,var(--sw,140px));max-width:var(--sw,200px);height:56px;padding:0 10px;border-radius:14px;border:4px dashed rgba(255,255,255,.75);
  background:rgba(20,10,50,.45);font-family:var(--font-read);font-weight:800;font-size:31px;color:#fff;white-space:nowrap;transition:transform .15s}
.wp-slot.is-full{border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};color:${INK}}
.wp-slot.is-prefix{background:#ffd6d0}.wp-slot.is-root{background:#fff3b8}.wp-slot.is-suffix{background:#cdf5dc}.wp-slot.is-tag{background:#d8f6ff;letter-spacing:.08em}
.wp-slot.is-lit{background:#8ec640;transform:translateY(-8px) scale(1.12)}
.wp-slot.is-faded{opacity:.5}
.wp-zone{display:inline-flex;align-items:center;gap:8px;padding:3px 16px 4px;font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label);color:#fff;
  background:${INK};border:3px solid #fff;box-shadow:3px 3px 0 rgba(0,0,0,.4)}
.wp-zone.is-prefix{border-radius:999px 8px 8px 999px}.wp-zone.is-root{border-radius:8px}.wp-zone.is-suffix{border-radius:8px 999px 999px 8px}
.wp-zone i{display:inline-block;width:14px;height:14px;border-radius:50%;border:2px solid #fff}
.wp-pkey{display:inline-grid;place-items:center;min-width:40px;height:34px;padding:0 8px;border-radius:9px;background:#fff;color:${INK};border:3px solid ${INK};box-shadow:0 3px 0 ${INK};
  font-family:var(--font-key);font-size:var(--type-xs);line-height:1}
.wp-print{display:inline-flex;align-items:center;gap:8px;padding:5px 14px 6px 6px;border-radius:14px;background:#8ec640;color:#173300;border:4px solid ${INK};box-shadow:0 4px 0 ${INK};
  font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label)}
.wp-print.is-glow{animation:wp-glow 1s ease-in-out infinite}
.s25[data-motion=reduced] .wp-print.is-glow{animation:none;box-shadow:0 0 0 6px #ffd21a}
.wp-card{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;width:var(--cw,292px);white-space:normal;padding:22px 14px 12px;border-radius:20px;background:#fff;color:${INK};
  border:5px solid ${INK};box-shadow:6px 6px 0 ${INK};font-family:var(--font-read);font-weight:600;font-size:var(--type-m);line-height:1.28;text-align:center;transition:opacity .2s,transform .2s}
.wp-card .wp-pkey{position:absolute;top:-20px;left:50%;transform:translateX(-50%)}
.wp-card__t{min-height:62px;display:flex;align-items:center;justify-content:center}
.wp-card .wp-say{width:40px;height:40px}.wp-card .wp-say svg{width:20px;height:20px}
.wp-card.is-in{animation:wp-cardin .35s cubic-bezier(.3,1.5,.6,1) both}
.s25[data-motion=reduced] .wp-card.is-in{animation:none}
@keyframes wp-cardin{0%{transform:translateY(40px) scale(.6);opacity:0}100%{transform:none;opacity:1}}
.wp-card.is-tried{opacity:.45;filter:grayscale(.7)}
.wp-card.is-covered{opacity:.25;filter:grayscale(1)}
.wp-card.is-right{background:#eaffd0;box-shadow:0 0 0 6px #8ec640,6px 6px 0 ${INK}}
.wp-card .wp-comma{color:#e8112d;font-weight:900;font-size:34px;line-height:.8}
.wp-card__stamp{position:absolute;right:-14px;top:-26px;padding:4px 10px 5px;border:5px solid #c40e26;border-radius:10px;background:#fff;color:#c40e26;transform:rotate(8deg);
  font-family:var(--font-shout);font-size:var(--type-s);box-shadow:3px 3px 0 ${INK};animation:wp-stamp .3s ease-out both}
@keyframes wp-stamp{0%{transform:scale(2.4) rotate(8deg);opacity:0}100%{transform:rotate(8deg);opacity:1}}
.wp-pass{position:absolute;left:18px;top:22px;width:min(760px,60%);box-sizing:border-box;padding:16px 18px 10px 22px;border-radius:22px;background:#fff;color:${INK};
  border:5px solid ${INK};box-shadow:7px 7px 0 ${INK};z-index:2;animation:wp-slidein .4s ease-out both}
.s25[data-motion=reduced] .wp-pass{animation:none}
@keyframes wp-slidein{0%{transform:translateX(-110%)}100%{transform:none}}
.wp-pass__head{display:flex;align-items:center;gap:12px;margin-bottom:2px}
.wp-pass__head .wp-say{width:40px;height:40px}
.wp-pass__ask{flex:1;font-family:var(--font-read);font-weight:700;font-size:var(--type-m);line-height:1.25;color:#7a5200}
.s25.is-narrow .wp-type{padding:4px 9px 7px}
.s25.is-narrow .wp-type.is-prefix{padding-left:14px}.s25.is-narrow .wp-type.is-suffix{padding-right:14px}
.s25.is-narrow .wp-type b,.s25.is-narrow .wp-slot{font-size:28px}
.s25.is-narrow .wp-pass{width:64%}
.s25.is-narrow .wp-bubble-q{max-width:31%}
.s25.is-narrow .wp-order{width:62%}
.s25.is-narrow .wp-order__t{font-size:30px}
/* playtest 2: at 1024×768 the type cards overlapped and -er covered Quill. Tight = smaller cards that fit the drawer gap. */
.s25.is-tight .wp-type{padding:3px 6px 5px;border-width:3px;min-width:0;max-width:calc(var(--pw,250px) - 18px)}
.s25.is-tight .wp-type.is-prefix{padding-left:10px}.s25.is-tight .wp-type.is-suffix{padding-right:10px;max-width:min(calc(var(--pw,250px) * 1.15),var(--xw,999px))}
.s25.is-tight .wp-type b,.s25.is-tight .wp-slot{font-size:23px}
.s25.is-tight .wp-type i{font-size:var(--type-xs);line-height:1.1}
.wp-pass__p{font-family:var(--font-read);font-weight:500;font-size:var(--type-m);line-height:1.34;color:#3f444b;margin:0}
.wp-pass__p .wp-cur{color:${INK};font-weight:700;background:#fff3b8;border-radius:6px;box-decoration-break:clone;-webkit-box-decoration-break:clone;padding:0 3px}
.wp-pass__p .wp-cur.is-fit{background:#eaffd0}
.wp-word{display:inline-block;padding:0 7px;border-radius:9px;background:#e8112d;color:#fff;border:3px solid ${INK};animation:wp-wordglow 1.3s ease-in-out infinite;line-height:1.2}
.wp-word.is-hidden{letter-spacing:.06em}
.wp-word.is-tap{animation:wp-hop .3s ease-out}
.wp-word.is-swap{background:#ff6a13;animation:none}
.wp-word.is-fit{background:#8ec640;color:#173300;animation:none}
.s25[data-motion=reduced] .wp-word{animation:none}
@keyframes wp-wordglow{50%{box-shadow:0 0 0 4px #ffd21a,0 0 18px 6px rgba(255,80,104,.8)}}
.wp-sheet{position:absolute;left:50%;top:50%;z-index:4;box-sizing:border-box;width:min(820px,82%);padding:28px 32px 18px;border-radius:20px;background:#fff8f6;color:${INK};
  border:6px solid ${INK};box-shadow:10px 10px 0 ${INK};text-align:center;transform:translate(-50%,-50%) rotate(-1deg);animation:wp-sheetin .45s cubic-bezier(.3,1.4,.6,1) both}
.wp-sheet.is-mini{width:min(560px,60%);padding:22px 24px 14px}
.s25[data-motion=reduced] .wp-sheet{animation:none}
@keyframes wp-sheetin{0%{transform:translate(calc(-50% + var(--fx,0px)),calc(-50% + var(--fy,0px))) scale(.12) rotate(-10deg)}100%{transform:translate(-50%,-50%) rotate(-1deg)}}
/* playtest 3: the sheet is solid from its first frame to its last (no half-clear card over the type cards) */
.wp-sheet.is-fly{transition:transform .5s ease-in;transform:translate(calc(-50% + var(--tx,0px)),calc(-50% + var(--ty,0px))) scale(.1) rotate(30deg)}
.wp-sheet__k{position:absolute;top:-22px;left:26px;padding:6px 16px 7px;background:#8ec640;color:#173300;border:4px solid ${INK};border-radius:10px;transform:rotate(-4deg);
  font-family:var(--font-shout);font-size:var(--type-s);box-shadow:3px 3px 0 ${INK}}
.wp-sheet__k.is-ding{animation:wp-ding .5s cubic-bezier(.3,1.6,.5,1) .1s both}
@keyframes wp-ding{0%{transform:rotate(-4deg) scale(1.45)}100%{transform:rotate(-4deg) scale(1)}}
.s25[data-motion=reduced] .wp-sheet__k.is-ding{animation:none}
.wp-slot.is-snap{animation:wp-snap .24s ease-out;outline:4px solid #fff;outline-offset:2px}
@keyframes wp-snap{0%{transform:scale(1.16)}55%{transform:scale(.95)}100%{transform:none}}
.s25[data-motion=reduced] .wp-slot.is-snap{animation:none}
.wp-sheet__k.is-real{background:#ff6a13;color:${INK}}.wp-sheet__k.is-blank{background:#e3e6ec;color:${INK}}.wp-sheet__k.is-new{background:#ffd21a}
.wp-sheet__top{display:flex;align-items:center;justify-content:center;gap:20px}
.wp-sheet__word{font-family:var(--font-shout);font-size:58px;line-height:1.05;color:#7a5200;text-transform:uppercase;word-break:break-word}
.wp-sheet.is-mini .wp-sheet__word{font-size:44px}
.wp-sheet__word.is-grey{color:#3f444b}
.wp-sheet__word.is-flip{display:inline-block;transform:scaleX(-1);color:#3f444b}
.wp-sheet__means{font-family:var(--font-read);font-weight:600;font-size:var(--type-m);line-height:1.3;margin-top:4px}
.wp-gag{flex:none;width:190px;height:142px;border-radius:14px;border:4px solid ${INK};background:#fff8f6}
.wp-parts{display:flex;justify-content:center;align-items:flex-start;gap:8px;margin:12px 0 4px;flex-wrap:wrap}
.wp-pt{display:inline-flex;flex-direction:column;align-items:center;gap:2px}
.wp-pt b{font-family:var(--font-read);font-weight:800;font-size:31px;line-height:1.1;text-decoration:underline 7px var(--zc,#ffd21a);text-underline-offset:7px}
.wp-pt i{font-style:normal;font-family:var(--font-read);font-weight:500;font-size:var(--type-s);color:#3f444b;margin-top:6px}
.wp-pt.is-faded{opacity:.55}
.wp-plus{font-family:var(--font-shout);font-size:28px;color:#3f444b;padding-top:2px}
.wp-sheet__sent{font-family:var(--font-read);font-weight:600;font-size:30px;line-height:1.32;margin:12px 6px 6px}
.wp-sheet__sent mark{background:#ffd21a;color:${INK};border-radius:8px;padding:0 5px}
.wp-sheet__foot{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:10px;font-family:var(--font-read);font-weight:600;font-size:var(--type-m);color:#3f444b}
.wp-sheet__foot .s25-key{vertical-align:2px}
.wp-stamp{display:inline-block;margin:6px 0 4px;padding:6px 18px 7px;border:7px solid #e8112d;border-radius:14px;color:#e8112d;transform:rotate(-8deg);
  font-family:var(--font-shout);font-size:42px;line-height:1;animation:wp-stamp .35s ease-out both;background:rgba(255,255,255,.85)}
.wp-stamp.is-new{border-color:#5fae12;color:#2f6a00}
.wp-stamp.is-x{position:relative}
.wp-stamp.is-x::after{content:'';position:absolute;left:-8px;right:-8px;top:50%;height:7px;background:${INK};transform:rotate(-6deg)}
.wp-cert{display:flex;flex-direction:column;gap:8px;margin-top:6px;text-align:left}
.wp-cert__w{font-family:var(--font-shout);font-size:48px;color:#7a5200;text-align:center;line-height:1.05}
.wp-cert__line{font-family:var(--font-read);font-weight:600;font-size:var(--type-s);border-bottom:3px dashed #c5c9ce;padding:8px 2px 6px;color:#5f5f6b}
.wp-bubble-q{position:absolute;right:16px;top:30px;z-index:3;width:max-content;max-width:min(420px,35%);font-size:var(--type-m);line-height:1.28;padding:10px 16px 11px}
.wp-bubble-q::after{content:'';position:absolute;right:58px;bottom:-22px;border:12px solid transparent;border-top:14px solid ${INK};border-bottom:0}
.wp-bubble-q.is-hide{display:none}
.wp-bubble-q .s25-bubble__who{background:#ffd21a;color:#1f1a2e}
.wp-bubble-s{max-width:280px;font-size:var(--type-s);padding:10px 14px 12px}
.wp-bubble-s .s25-bubble__who{background:#9ea3a8;color:#1f1a2e}
.wp-cape{font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label);padding:2px 10px 3px;border:3px solid #e8112d;border-radius:8px;background:#fff;color:#c40e26;transform:rotate(-6deg)}
.wp-tag{font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label);padding:2px 10px 3px;border:3px solid ${INK};border-radius:8px;background:#fff;color:#7a5200;box-shadow:2px 2px 0 ${INK}}
.wp-inset{position:absolute;right:16px;bottom:96px;z-index:3;padding:10px 16px 12px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};max-width:400px;
  font-family:var(--font-read);font-weight:600;font-size:var(--type-s);line-height:1.3;color:${INK};animation:s25-pop .3s ease-out}
.wp-inset__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#7a5200}
.wp-inset__row{display:flex;gap:8px;margin-top:8px;align-items:center}
.wp-inset .wp-type{min-width:0;box-shadow:3px 3px 0 ${INK};padding:3px 12px 5px}
.wp-inset .wp-type b{font-size:26px}
.wp-arrow{font-family:var(--font-shout);font-size:54px;color:#7a5200;-webkit-text-stroke:3px ${INK};paint-order:stroke fill;animation:wp-bob .6s ease-in-out infinite}
@keyframes wp-bob{50%{transform:translateY(-10px)}}
.s25[data-motion=reduced] .wp-arrow{animation:none}
/* ── lean screen (?ui=lean, docs/design/11 + 12): the order on the line, keys under the game, talk in balloons ──
   Shared faces and the kit's sizes only (brand.css --font-* / --type-*). */
.wp-bal{position:relative;overflow:visible;max-width:300px}
.wp-bal.is-s{max-width:250px}
.wp-bal::before,.wp-bal::after{content:'';position:absolute;pointer-events:none}
.wp-bal::before{bottom:-23px;left:calc(var(--tx,30px) - 13px);width:26px;height:22px;background:${INK};clip-path:polygon(0 0,100% 0,50% 100%)}
.wp-bal::after{bottom:-15px;left:calc(var(--tx,30px) - 8px);width:16px;height:16px;background:#fff;clip-path:polygon(0 0,100% 0,50% 100%)}
/* beside the speaker's head instead of over it (besidePassage): the tail points sideways at the speaker */
.wp-bal.is-side-l::before,.wp-bal.is-side-l::after,.wp-bal.is-side-r::before,.wp-bal.is-side-r::after{bottom:auto}
.wp-bal.is-side-l::before{left:-23px;top:calc(50% - 13px);width:22px;height:26px;clip-path:polygon(100% 0,100% 100%,0 50%)}
.wp-bal.is-side-l::after{left:-15px;top:calc(50% - 8px);width:16px;height:16px;clip-path:polygon(100% 0,100% 100%,0 50%)}
.wp-bal.is-side-r::before{left:calc(100% + 1px);top:calc(50% - 13px);width:22px;height:26px;clip-path:polygon(0 0,0 100%,100% 50%)}
.wp-bal.is-side-r::after{left:calc(100% - 1px);top:calc(50% - 8px);width:16px;height:16px;clip-path:polygon(0 0,0 100%,100% 50%)}
.s25--full .s25-tool.is-off{filter:grayscale(.5);border-style:solid}
.s25--full .s25-ask__t mark{background:#ffd21a;color:${INK};border-radius:6px;padding:0 4px}
.s25--full .s25-ask__t u{text-decoration:underline 4px #35dc8a;text-underline-offset:5px}
.s25--full .wp-pass{left:12px;top:10px;width:min(820px,calc(100% - 420px));padding:10px 14px 10px 20px;display:flex;align-items:center;gap:12px}
.s25--full .wp-pass .wp-say{width:40px;height:40px}
.s25--full .wp-pass__p{flex:1}
.s25--full .wp-sheet__foot{margin-top:4px}
.s25--full .wp-inset{bottom:16px}
.mmk.wp-on[data-ui=lean] .mmk-caption{bottom:auto;top:140px;left:auto;right:30px;transform:none;font-family:var(--font-read);font-size:var(--type-s)}
.s25--full .wp-sheet{left:46%;width:min(780px,70%)}
.s25--full .wp-sheet.is-mini{width:min(560px,56%)}
`;

const SPEAK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cap1 = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase());

// ── this game's own voices (docs/design/09 §3): recipes played straight onto the shared engine's category buses, like
// the bank (no legacy limiter, so the transients stay crisp). One gain per bus belongs to this game, so a muted facade
// (?muted, the sound button) and destroy() silence them. `extra` sounds (scenery) step aside for "Fewer sounds".
// Never throws; with no audio device it is a quiet no-op. ──
function gameVoices(sfx) {
  const E = sfx && sfx.engine;
  const outs = new Map();
  let dead = false;
  const live = () => !dead && !!E && !sfx.muted && !E.muted;
  function bus(cat) {
    if (!live()) return null;
    let c = null; try { c = E.ready(); } catch (_) { c = null; }
    const B = E.buses;
    if (!c || !B || !B.cat || !B.cat[cat]) return null;
    let o = outs.get(cat);
    if (!o || o.context !== c) { o = c.createGain(); o.connect(B.cat[cat]); outs.set(cat, o); }
    return o;
  }
  return {
    get live() { return live() && !!(E.ctx && E.unlocked); },
    get now() { return E && E.ctx ? E.now : 0; },
    /** play(cat, fn({ t, T, N, S, r }), { gain, at, delay, rev, extra, len }) → start time on the audio clock (0 = skipped). */
    play(cat, fn, o = {}) {
      if (o.extra && E && E.settings && E.settings.fewerSounds) return 0;
      const d = bus(cat); if (!d) return 0;
      try {
        const c = E.ctx, now = c.currentTime;
        const t = o.at != null ? Math.max(now + 0.001, o.at) : now + 0.002 + Math.max(0, o.delay || 0);
        const g = c.createGain(); g.gain.value = Math.max(0, o.gain == null ? 1 : o.gain) * (0.95 + Math.random() * 0.1); g.connect(d);
        const tmp = [g];
        if (o.rev && E.buses.revOn && E.buses.revIn) { const s = c.createGain(); s.gain.value = o.rev; g.connect(s); s.connect(E.buses.revIn); tmp.push(s); }
        fn({ t, r: Math.random, T: (p) => E.tone(g, t + (p.at || 0), p), N: (p) => E.noise(g, t + (p.at || 0), p), S: (p) => E.sus(g, t + (p.at || 0), p) });
        setTimeout(() => { for (const n of tmp) { try { n.disconnect(); } catch (_) { /* gone */ } } }, (t - now + (o.len || 3)) * 1000);
        return t;
      } catch (err) { try { console.error('[voices]', err); } catch (_) { /* ignore */ } return 0; }
    },
    destroy() { dead = true; for (const o of outs.values()) { try { o.disconnect(); } catch (_) { /* gone */ } } outs.clear(); },
  };
}

export function mount(root, ctx) {
  const { kit } = ctx;
  const { keys, sfx, hud } = kit;
  const cfgIn = ctx.config || {};
  const okCfg = cfgIn.parts && cfgIn.dictionary && Array.isArray(cfgIn.levels) && cfgIn.levels.length && Array.isArray(cfgIn.levels[0].items);
  const C = okCfg ? cfgIn : FALLBACK;
  const PARTS = C.parts, DICT = C.dictionary;
  const pads = C.pads || DEFAULT_PADS;
  const cardPads = (C.cardPads || ['left', 'down', 'space']).slice(0, 3);
  const lines = Object.assign({}, DEFAULT_LINES, C.feedbackLines || {});
  const caps = Object.assign({}, DEFAULT_CAPS, C.captions || {});
  const hintsCfg = Object.assign({}, DEFAULT_HINTS, C.hints || {});
  const remixCfg = Object.assign({ saveKey: 'myWords', maxSaved: 5 }, C.remix || {});
  const levels = C.levels;
  const isRemix = ctx.mode === 'remix';
  const RM = kit.reducedMotion;
  const qTitle = (ctx.quest && ctx.quest.title) || 'The Word Works';
  const zoneOf = (p) => (own(PARTS, p) ? PARTS[p].zone : 'root');
  const meansOf = (p) => (own(PARTS, p) ? PARTS[p].means : '');
  const fmtPart = (p) => (!p ? '—' : zoneOf(p) === 'prefix' ? p + '-' : zoneOf(p) === 'suffix' ? '-' + p : p);
  const scoredOf = (lv) => (lv.items || []).filter((it) => it.type !== 'toy');
  const inventItem = levels.flatMap((l) => l.items || []).find((it) => it.type === 'invent') || FALLBACK.levels[2].items[0];
  const clueCount = levels.flatMap((l) => l.items || []).filter((it) => it.type === 'clue').length;

  // ── stage ──
  const LEAN = kit.ui === 'lean';                     // the lean screen (?ui=lean, docs/design/11)
  const S = createStage25d(root, kit, {
    frame: '#ffd21a', frameDark: '#9a6a00', frameInk: '#1f1a2e',   // ELA = banana clip (brand.css --path-ela)
    label: 'The Word Works: a toy print shop on the Story Harbor dock on a sunny day, five type drawers, a composing stick, a big press, Quill and Static',
    rail: [
      { key: 'left', label: 'P1', color: '#ff5068' }, { key: 'up', label: 'P2', color: '#ff5068' },
      { key: 'down', label: 'R1', color: '#e0a400' }, { key: 'right', label: 'R2', color: '#e0a400' },
      { key: 'space', label: 'S', color: '#00b85c' }, { key: 'click', label: 'PRINT', color: '#5fae12' },
    ],
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    pressSound: ['left', 'up', 'down', 'right', 'space'],
    // lean: the one-switch scan only walks the keys that are on the bar and do something right now
    ...(LEAN ? { scanKeys: () => ['left', 'up', 'down', 'right', 'space', 'click'].filter((k) => { const b = railBtn(k); return b.classList && !b.hidden && !b.classList.contains('is-off'); }) } : {}),   // the pads pick type up with their note; PRINT is the press's THUNK
    // lean: no counters during play; the level-clear card shows one (first tries this level)
    hud: LEAN ? [{ id: 'first', label: 'FIRST TRY', value: null }]
      : [{ id: 'order', label: 'ORDER', value: 'TOY' }, { id: 'printed', label: 'PRINTED', value: 0 }, { id: 'streak', label: 'STREAK', value: null }],
    // lean: the view is wider and shorter; look a little lower and steeper so the stick sits clear above the drawers
    camera: LEAN ? { fov: 26, tilt: 33, target: [-0.3, 4.0, 0.6], fit: [35, 15.5], sway: 0.22 } : { fov: 26, tilt: 29, target: [0, 4.7, -0.5], fit: [34.4, 18.6], sway: 0.22 },
    ground: '#35dc8a',                    // the harbor water (docs/design/08 §6)
    lean: true,                           // no face on the instruction line: Quill already stands at the press (one face, one place)
  });
  const T = S.THREE;
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  if (kit.el) kit.el.classList.add('wp-on');
  const railLabels = {};
  const railBtn = (key) => (railLabels[key] && railLabels[key].closest('.s25-tool')) || { hidden: false };
  S.shell.querySelectorAll('.s25-tool').forEach((b, i) => { const k = ['left', 'up', 'down', 'right', 'space', 'click'][i]; railLabels[k] = b.querySelector('.s25-tool__label'); });

  // ── the harbor in daylight (same district look as Mic Check; no stars, no moon) ──
  S.backdrop({ trees: false, clouds: 4 });
  const stars = S.instanced(S.geo.sphere(0.22, 6), S.mat('#ffffff', { basic: true }), 60, { colors: true });
  stars.mesh.visible = false;
  const starPos = [];
  { const r = kit.rng('wp-stars'); for (let i = 0; i < 60; i++) starPos.push([r.range(-75, 75), r.range(18, 46), r.range(-70, -58), r.range(0.6, 1.4), r.range(0, 6)]); }

  // far shore: a thin row of soft toy houses (docs/design/13 §9b: rounded, fewer, no window dots), one instanced draw
  const houses = S.instanced(S.geo.box(1, 1, 1, 0.16), S.mat('#ffffff'), 11, { colors: true });
  {
    const r = kit.rng('wp-town');
    for (let i = 0; i < 11; i++) {
      const x = -42 + i * 8.2 + r.range(-0.8, 0.8), hh = r.range(2.6, 7.5) * 0.8, z = -27 - (i % 2) * 2.5, ww = r.range(2.8, 3.8);
      houses.set(i, x, hh / 2 - 0.4, z, ww, hh, 2.4, 0, ['#ffd21a', '#ffffff', '#ff6a13', '#e8112d', '#00b85c'][i % 5]);
    }
    houses.count(11); houses.commit();
  }
  if (LEAN) houses.mesh.visible = false;   // lean: the far shore sat half-cut by the bezel's top edge (show less)
  const LH = S.group({ at: [-22, 0, -14] });
  S.cyl(1.6, 2.1, 2.4, { color: '#ffffff', parent: LH, at: [0, 1.2, 0] });
  S.cyl(1.35, 1.6, 2.4, { color: '#e8112d', parent: LH, at: [0, 3.6, 0] });
  S.cyl(1.15, 1.35, 2.4, { color: '#ffffff', parent: LH, at: [0, 6.0, 0] });
  S.cyl(1.0, 1.15, 2.2, { color: '#e8112d', parent: LH, at: [0, 8.3, 0] });
  const lhLamp = S.sphere(1.0, { parent: LH, at: [0, 10.0, 0], mat: S.mat('#fff3b8', { basic: true }) });
  S.sphere(1.3, { color: '#e8112d', parent: LH, at: [0, 11.4, 0], sy: 0.55 });   // a soft red dome cap (was a sharp ink cone)
  const beam = new T.Mesh(S.geo.cone(3.6, 26, 12), S.mat('#fff3b8', { basic: true, transparent: true, opacity: 0.2 }));
  const beamPivot = S.group({ parent: LH, at: [0, 10, 0] });
  beam.rotation.z = -Math.PI / 2; beam.position.x = -13; beamPivot.add(beam);
  const MOOR = [[-15, -18, '#ff5068'], [-4, -21, '#35dc8a'], [5, -19, '#ffd21a'], [16, -20, '#8ec640']];
  const hulls = S.instanced(S.geo.box(3.4, 1.0, 1.4, 0.4), S.mat('#ffffff'), MOOR.length, { colors: true });
  const sails = S.instanced(S.geo.cone(1.25, 3.4, 16), S.mat('#fff8f6'), MOOR.length);   // a smooth sail (flattened below), not a 3-sided spike
  const mastLights = S.instanced(S.geo.sphere(0.3, 8), S.mat('#ffffff', { basic: true }), MOOR.length, { colors: true });
  if (LEAN) for (const m of [hulls, sails, mastLights]) m.mesh.visible = false;   // lean: the moored boats sat half-cut by the bezel's top edge (show less)

  // ── the dock + the print shop ──
  S.box(33, DOCK_Y, 12.4, { r: 0.25, color: '#b9733f', at: [0, DOCK_Y / 2, -0.4] });
  S.mat2d(32.4, 11.8, (g, w, hh) => {
    g.fillStyle = '#e0a067'; g.fillRect(0, 0, w, hh);
    g.strokeStyle = '#b77840'; g.lineWidth = 6;
    for (let y = 0; y < hh; y += 46) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = '#a5683a';
    for (let y = 23, k = 0; y < hh; y += 46, k++) for (let x = (k % 2) * 90 + 40; x < w; x += 180) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
    g.strokeStyle = '#39c8ff'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, hh - 10);
  }, { at: [0, DOCK_Y + 0.01, -0.4], px: 36 });
  const pilings = S.instanced(S.geo.cyl(0.42, 0.42, 3.2, 10), S.mat('#7a4a2a'), 7);
  [-16.2, -10.8, -5.4, 0, 5.4, 10.8, 16.2].forEach((x, i) => pilings.set(i, x, 0.6, 5.7, 1, 1, 1));
  pilings.count(7); pilings.commit();
  // back wall: a low shop wall, so the harbor shows over it
  S.box(34, 5.4, 0.8, { r: 0.2, color: '#e8112d', at: [0, DOCK_Y + 2.7, WALL_Z] });
  S.box(34.6, 0.45, 1.2, { r: 0.12, color: '#ffd21a', at: [0, DOCK_Y + 5.5, WALL_Z] });
  // type cases on the wall (frames + a grid of colored type, two instanced draws)
  const CASES = [-14.2, -10.2, 14.8];
  const caseIns = S.instanced(S.geo.box(3.6, 2.6, 0.5, 0.12), S.mat('#a0663d'), CASES.length);
  const typeIns = S.instanced(S.geo.box(0.46, 0.46, 0.3), S.mat('#ffffff'), CASES.length * 15, { colors: true });
  { let n = 0; CASES.forEach((x, c) => { caseIns.set(c, x, DOCK_Y + 3.2, WALL_Z + 0.55); for (let r = 0; r < 3; r++) for (let q = 0; q < 5; q++) typeIns.set(n++, x - 1.3 + q * 0.65, DOCK_Y + 2.45 + r * 0.72, WALL_Z + 0.8, 1, 1, 1, 0, S.colors[(n * 7 + r) % 6]); });
    caseIns.count(CASES.length); caseIns.commit(); typeIns.count(n); typeIns.commit(); }
  // string lights over the shop
  S.cyl(0.22, 0.26, 10.5, { color: INK, at: [-16.6, 5.2, 1.2] });
  S.cyl(0.22, 0.26, 10.5, { color: INK, at: [16.6, 5.2, 1.2] });
  const strBulbs = S.instanced(S.geo.sphere(0.26, 12), S.mat('#ffffff', { basic: true }), 70, { colors: true });
  const strings = [[[-16.6, 10.3, 1.2], [16.6, 10.3, 1.2], 2.4, 18]];   // one string over the shop, thinly lit (docs/design/13 §9b: was 3 strings, 56 bulbs)

  // the desk + five drawers (type trays) across the front, one per pad
  S.box(31.4, DESK_TOP - DOCK_Y, 3.4, { r: 0.25, color: '#39c8ff', at: [0, (DESK_TOP + DOCK_Y) / 2, DESK_Z] });
  S.box(31.6, 0.18, 0.28, { color: '#8ec640', at: [0, DESK_TOP - 0.09, DESK_Z + 1.72] });
  const trayOut = S.instanced(S.geo.box(3.4, 0.8, 2.4, 0.12), S.mat('#7a4a2a'), 5);
  const trayIn = S.instanced(S.geo.box(3.0, 0.84, 2.0), S.mat('#3f444b'), 5);
  const trayStrip = S.instanced(S.geo.box(3.3, 0.28, 0.12), S.mat('#ffffff'), 5, { colors: true });
  PAD_KEYS.forEach((k, i) => {
    trayOut.set(i, DX[k], DESK_TOP + 0.4, DESK_Z, 1); trayIn.set(i, DX[k], DESK_TOP + 0.43, DESK_Z, 1);
    trayStrip.set(i, DX[k], DESK_TOP + 0.25, DESK_Z + 1.22, 1, 1, 1, 0, ZCOL[(padInfo(k, pads) || {}).zone || 'root']);
  });
  trayOut.count(5); trayIn.count(5); trayStrip.count(5); trayOut.commit(); trayIn.commit(); trayStrip.commit();

  // the composing-stick table (center) and the stick
  S.box(13.4, 0.4, 2.6, { r: 0.12, color: '#8a5a34', at: [STICK.x, STICK.y - 0.55, STICK.z] });
  const legs = S.instanced(S.geo.box(0.4, 1, 0.4), S.mat('#5a3a20'), 4);
  [[-6.2, -0.9], [6.2, -0.9], [-6.2, 0.9], [6.2, 0.9]].forEach(([dx, dz], i) => { const hgt = STICK.y - 0.75 - DOCK_Y; legs.set(i, STICK.x + dx, DOCK_Y + hgt / 2, STICK.z + dz, 1, hgt, 1); });
  legs.count(4); legs.commit();
  S.box(12.4, 0.32, 1.7, { r: 0.08, color: '#c5c9ce', at: [STICK.x, STICK.y - 0.2, STICK.z] });
  S.box(12.4, 0.95, 0.24, { color: '#9ea3a8', at: [STICK.x, STICK.y + 0.1, STICK.z - 0.85] });
  S.box(0.3, 0.95, 1.7, { color: '#9ea3a8', at: [STICK.x - 6.2, STICK.y + 0.1, STICK.z] });
  S.box(2.2, 0.24, 1.0, { color: '#9ea3a8', at: [(STICK.x + 6.2 + PX - 3.1) / 2, STICK.y - 0.3, (STICK.z + PZ) / 2 + 0.3] }).rotation.y = -0.3;

  // THE PRESS (center right): red base, two columns, purple crossbar, a yellow platen that slams, a lime lever
  const PRESS = S.group({ at: [PX, DOCK_Y, PZ] });
  S.box(6.2, 1.9, 4.2, { r: 0.35, color: '#e8112d', parent: PRESS, at: [0, 0.95, 0] });
  S.box(6.8, 0.45, 4.6, { r: 0.12, color: '#3f444b', parent: PRESS, at: [0, 2.1, 0] });
  S.box(0.9, 4.4, 1.0, { r: 0.2, color: '#e8112d', parent: PRESS, at: [-2.75, 4.3, -0.6] });
  S.box(0.9, 4.4, 1.0, { r: 0.2, color: '#e8112d', parent: PRESS, at: [2.75, 4.3, -0.6] });
  S.box(6.9, 1.4, 1.6, { r: 0.35, color: '#39c8ff', parent: PRESS, at: [0, 6.9, -0.6] });
  S.box(2.2, 0.5, 0.2, { color: '#ffd21a', parent: PRESS, at: [0, 6.9, 0.25] });
  const screw = S.cyl(0.32, 0.32, 1, { color: '#c5c9ce', parent: PRESS, at: [0, 5.6, -0.3], seg: 10 });
  const platen = S.box(4.8, 0.85, 3.0, { r: 0.18, color: '#ffd21a', parent: PRESS, at: [0, 4.6, -0.1] });
  const rollers = S.instanced(S.geo.cyl(0.36, 0.36, 4.0, 12), S.mat('#3f444b'), 2, {});
  const leverPivot = S.group({ parent: PRESS, at: [3.4, 4.2, 0.2] });
  S.cyl(0.18, 0.18, 3.6, { color: '#c5c9ce', parent: leverPivot, at: [0, 1.7, 0], seg: 8 });
  const leverBall = S.sphere(0.78, { parent: leverPivot, at: [0, 3.6, 0], seg: 16, mat: S.mat('#8ec640', { emissive: '#1f3a00' }) });
  S.cyl(0.55, 0.55, 0.5, { color: INK, parent: PRESS, at: [3.4, 4.2, 0.2], seg: 12 }).rotation.z = Math.PI / 2;
  const wheel = S.group({ parent: PRESS, at: [-3.55, 3.2, 0.4] });
  S.cyl(1.7, 1.7, 0.3, { color: '#ff5068', parent: wheel, seg: 20 }).rotation.z = Math.PI / 2;
  for (let k = 0; k < 3; k++) S.box(0.36, 3.1, 0.24, { color: INK, parent: wheel, at: [-0.2, 0, 0] }).rotation.x = (k * Math.PI) / 3;
  S.sphere(0.4, { color: '#ffd21a', parent: wheel, at: [-0.3, 0, 0] });
  const sheet3d = S.box(3.2, 0.08, 2.2, { color: '#fff8f6', parent: PRESS, at: [0, 2.4, 0.6] });
  sheet3d.visible = false;
  const printOpts = { cls: 'wp-print', html: true, anchor: 'left', offset: [0, 0] };
  const printPill = S.pin('<span class="s25-key">CLICK</span>PRINT', () => new T.Vector3(PX + 4.3, DOCK_Y + 5.4, PZ + 0.2), printOpts);
  if (S.lean) printPill.show(false);     // lean: the key bar says CLICK PRINT; the lever ball still pulses when it is time
  const PR = { plat: 0, lev: 0, sheet: 0, wheelV: 0.4, wheelA: 0, squash: 0, sv: 0 };

  // characters
  // lean: Quill a step further right (the -er type covered her face) and Static waits on the dock left of the desk
  // (on the desk he stood in front of the tele- type); he only crosses the desk when he has a job there
  const QX = S.lean ? 14.8 : QX0;
  const SHOME = S.lean ? [-15.6, DOCK_Y, -4.2] : STAT_HOME, SBASE = S.lean ? DOCK_Y : DESK_TOP;
  const quill = S.sprite({ cast: 'quill', mood: 'happy', height: 4.8, at: [QX, DOCK_Y, QZ] });
  const stat = S.sprite({ cast: 'static', mood: 'happy', height: 2.8, at: SHOME.slice() });
  S.blob(quill.obj, { r: 1.5 }); S.blob(stat.obj, { r: 0.9 });
  stat.obj.userData.floor = SBASE;
  const cape = S.box(2.3, 1.25, 0.06, { color: '#fff8f6', at: [0, 0, 0] });
  cape.visible = false;
  const capePin = S.pin('NOT A WORD YET', () => new T.Vector3(stat.obj.position.x, stat.obj.position.y + 2.5, stat.obj.position.z + 0.3), { cls: 'wp-cape', anchor: 'bottom' }); capePin.show(false);
  const tagPin = S.pin('STATIC', () => new T.Vector3(stat.obj.position.x, stat.obj.position.y + 0.55, stat.obj.position.z + 0.4), { cls: 'wp-tag', anchor: 'center' }); tagPin.show(false);
  const testMic = S.group({ at: [QX - 2.4, DOCK_Y, QZ + 0.8] });
  S.cyl(0.7, 0.8, 0.22, { color: INK, parent: testMic, at: [0, 0.11, 0], seg: 12 });
  S.cyl(0.1, 0.1, 2.6, { color: '#5f5f6b', parent: testMic, at: [0, 1.4, 0], seg: 8 });
  S.sphere(0.62, { color: '#c5c9ce', parent: testMic, at: [0, 3.0, 0], seg: 14 });
  testMic.visible = false;

  // type pieces: chunky wooden blocks in zone colors (one instanced draw for every piece in the shop)
  const pieceIns = S.instanced(S.geo.box(2.6, 0.9, 1.3, 0.24), S.mat('#ffffff'), 12, { colors: true });
  const nickIns = S.instanced(S.geo.box(0.5, 0.22, 1.36), S.mat('#6b4a2a'), 12);
  const mkRec = () => ({ part: '', zone: 'root', x: 0, y: -5, z: 0, f: null, show: false, sq: 0, sv: 0, w: 1, key: null, onLand: null, busy: false });
  const drawerRec = {}; PAD_KEYS.forEach((k) => { drawerRec[k] = Object.assign(mkRec(), { key: k, x: DX[k], y: DESK_TOP + 0.9, z: DESK_Z }); });
  const pool = [mkRec(), mkRec(), mkRec(), mkRec(), mkRec(), mkRec()];
  const drawerPos = (k) => [DX[k], DESK_TOP + 0.9, DESK_Z];
  const slotPos = (i, n = 3) => [STICK.x + (i - (n - 1) / 2) * SLOT_DX, STICK.y + 0.42, STICK.z];
  function fly(rec, to, ms = 300, arc = 2.2) { rec.f = { x0: rec.x, y0: rec.y, z0: rec.z, x1: to[0], y1: to[1], z1: to[2], t: 0, ms: RM ? 1 : ms, arc: RM ? 0 : arc }; }
  function freeRec() { const r = pool.find((p) => !p.busy) || pool[0]; Object.assign(r, mkRec(), { busy: true }); return r; }

  // ── DOM: drawer pills, keycaps, zone labels, stick slots, order card, bubbles ──
  const typeEl = {}, typePin = {};
  PAD_KEYS.forEach((k) => {
    const el = document.createElement('div'); el.className = 'wp-type';
    el.innerHTML = '<b></b><i></i>';
    typeEl[k] = el;
    typePin[k] = S.pin(el, [DX[k], DESK_TOP + 1.25, DESK_Z + 0.35], { anchor: 'bottom' });
    if (!S.lean) S.pin(`${S.keycap(k)}`, [DX[k], DESK_TOP + 0.25, DESK_Z + 1.35], { cls: 'wp-pkey', anchor: 'top' });   // lean: the key bar under the game
  });
  const zoneX = (z) => { const ks = PAD_KEYS.filter((k) => (padInfo(k, pads) || {}).zone === z); return ks.reduce((s, k) => s + DX[k], 0) / Math.max(1, ks.length); };
  for (const z of ['prefix', 'root', 'suffix']) S.pin(`<i style="background:${ZCOL[z]}"></i>${z.toUpperCase()}`, [zoneX(z), DESK_TOP - 0.6, DESK_Z + 1.75], { cls: `wp-zone is-${z}`, html: true, anchor: 'top' });
  const slotEl = [], slotPin = [];
  for (let i = 0; i < 3; i++) { const el = document.createElement('div'); el.className = 'wp-slot'; slotEl.push(el); slotPin.push(S.pin(el, slotPos(i).map((v, j) => (j === 1 ? v + 0.55 : v)), { anchor: 'center' })); }
  const orderEl = document.createElement('div'); orderEl.className = 'wp-order is-hide';
  orderEl.innerHTML = `<div class="wp-order__k"></div><div class="wp-order__row"><div class="wp-order__t"></div><button type="button" class="wp-say" aria-label="Read the order out loud">${SPEAK_SVG}</button></div><div class="wp-model"></div>`;
  S.view.appendChild(orderEl);
  const orderK = orderEl.querySelector('.wp-order__k'), orderT = orderEl.querySelector('.wp-order__t'), modelEl = orderEl.querySelector('.wp-model');
  orderEl.querySelector('.wp-say').addEventListener('click', () => { speak(orderT.textContent); kit.focus && kit.focus(); });
  let passEl = null;
  const qb = document.createElement('div'); qb.className = 's25-bubble wp-bubble-q';
  qb.innerHTML = '<span class="s25-bubble__who">QUILL</span><span class="wp-say-t"></span>';
  const qSay = qb.querySelector('.wp-say-t');
  S.view.appendChild(qb);
  const qPin = { shown: false, show(on) { qPin.shown = !!on; qb.classList.toggle('is-hide', !on); } };
  qPin.show(false);
  const sb = document.createElement('div'); sb.className = 's25-bubble wp-bubble-s';
  sb.innerHTML = '<span class="s25-bubble__who">STATIC</span><span class="wp-say-t"></span>';
  const sSay = sb.querySelector('.wp-say-t');
  const sPin = S.pin(sb, () => new T.Vector3(stat.obj.position.x + 0.8, stat.obj.position.y + 2.6, stat.obj.position.z), { anchor: 'bottom-left' }); sPin.show(false);
  const arrowPin = S.pin('↓', [0, 0, 0], { cls: 'wp-arrow', anchor: 'bottom' }); arrowPin.show(false);
  // lean: talk balloons over the speakers' heads (tails down at them), one voice at a time (S.voice); no name tags
  const mkBal = (cls) => { const el = document.createElement('div'); el.className = 's25-bubble wp-bal ' + cls; el.innerHTML = '<span></span>'; return el; };
  const qBal = mkBal(''), sBal = mkBal('is-s');
  // Quill stands at the right end: the balloon grows to her left, its tail near its right end points down at her head
  const qBalPin = S.pin(qBal, () => new T.Vector3(QX + 0.2, DOCK_Y + 5.3, QZ), { anchor: 'bottom-right', offset: [46, -20] });
  const sBalPin = S.pin(sBal, () => new T.Vector3(stat.obj.position.x, stat.obj.position.y + 2.9, stat.obj.position.z), { anchor: 'bottom-left', offset: [-34, -20] });
  qBal.style.setProperty('--tx', 'calc(100% - 46px)'); sBal.style.setProperty('--tx', '34px');
  // (the pins stay placed every frame; only the balloon hides, so it never flashes at a stale spot when it comes back)
  for (const pn of [qBalPin, sBalPin]) { pn.show = (on = true) => { pn.inner.style.display = on ? '' : 'none'; pn.tagOn = !!on; return pn; }; pn.show(false); pn.el.style.zIndex = '6'; }
  /** A balloon never covers the passage (Static stands right under it: "Tap, tap! Kssh!" sat on "telegraph"). One that
   *  would sits beside its speaker's head instead, just under the passage, tail pointing sideways at the speaker. Decided
   *  from where it would stand over the head; it keeps its place until its next line (`fresh`), so it never flip-flops. */
  const BAL_HOME = new Map([[qBalPin, { anchor: 'bottom-right', offset: [46, -20], tail: 'calc(100% - 46px)', side: 'r' }], [sBalPin, { anchor: 'bottom-left', offset: [-34, -20], tail: '34px', side: 'l' }]]);
  function besidePassage(pn, el, fresh) {
    const home = BAL_HOME.get(pn);
    if (fresh && pn.side) { pn.side = false; pn.o.anchor = home.anchor; pn.o.offset = home.offset.slice(); el.style.setProperty('--tx', home.tail); el.classList.remove('is-side-' + home.side); }
    if (!pn.tagOn || !passEl) return;
    const o = pn.el.parentNode.getBoundingClientRect(), p = passEl.getBoundingClientRect();
    const x = o.left + pn.pt.x, y = o.top + pn.pt.y, w = el.offsetWidth, h = el.offsetHeight;   // the speaker's head
    const dy = Math.round(Math.max(0, p.bottom + 10 - (y - h / 2)));                              // beside it, under the passage
    if (pn.side) { if (dy !== pn.o.offset[1]) pn.o.offset = [pn.o.offset[0], dy]; return; }      // (a hop never lifts it back on)
    const l = home.side === 'l' ? x + home.offset[0] : x + home.offset[0] - w, b = y + home.offset[1];
    if (!w || l >= p.right || l + w <= p.left || b - h >= p.bottom || b <= p.top) return;
    pn.side = true;
    pn.o.anchor = home.side === 'l' ? 'left' : 'right';
    pn.o.offset = [home.side === 'l' ? 56 : -56, dy];
    el.classList.add('is-side-' + home.side);
  }
  /** Keep a balloon inside the play view; its tail slides back the other way, so it still points at the speaker. */
  function keepInView(pn, el, baseX, tail) {
    if (!pn.tagOn || pn.side) return;
    const v = S.view.getBoundingClientRect(), r = pn.el.getBoundingClientRect();
    if (!v.width || !r.width) return;
    const cur = pn.o.offset[0] - baseX, natL = r.left - cur, natR = r.right - cur, pad = 10;
    let dx = 0;
    if (natR > v.right - pad) dx = v.right - pad - natR;
    if (natL + dx < v.left + pad) dx = v.left + pad - natL;
    dx = Math.round(dx);
    if (dx !== cur) { pn.o.offset = [baseX + dx, pn.o.offset[1]]; el.style.setProperty('--tx', `calc(${tail} - ${dx}px)`); }
  }

  // ── game state ──
  const G = {
    phase: 'boot', li: 0, k: 0, item: null, drawers: {}, inv: {}, stick: [], stickPads: [], sv: [], pulls: 0, offPulls: 0,
    firstPulls: 0, cluesNoHint: 0, printed: 0, streak: 0, results: {}, rung: 0, rungAt: -99, idle: 0, itemHints: 0, busy: false, queue: [],
    sheet: null, sheetKind: null, sheetAt: 0, cards: null, toyT: 0, toyPulls: 0, toyDone: false, completed: false, invention: null,
    nameTag: false, twistN: 0, capeT: 0, statIdle: 3, statBusy: false, moodT: 0, mouthT: 0, inset: null, remix: null, script: 0, clueTries: 0,
    botOff: {}, botMeaning: {}, coverIdx: -1, glowKeys: null,
  };
  try { G.nameTag = !!ctx.store.get('staticNameTag', false); } catch (_) { G.nameTag = false; }
  let run = 0, alive = true;

  /** How long a lean balloon stays up (game ms): long enough to read it twice. */
  const balMs = (t) => Math.min(6500, 2600 + String(t || '').length * 55);
  function say(text, mood, hold) {
    if (S.lean) {
      // lean: one voice at a time (S.voice); the balloon's tail points down at Quill
      const t = leanLine(text || '', LEAN_SAY);
      if (mood) setMood(mood, hold || 2.4);
      if (!t) { S.voice.hide('quill'); return; }
      S.voice.say('quill', { on: () => { qBal.firstChild.textContent = t; qBalPin.show(true); besidePassage(qBalPin, qBal, true); qBal.classList.remove('is-new'); void qBal.offsetWidth; qBal.classList.add('is-new'); },
        off: () => qBalPin.show(false) }, hold ? Math.max(hold * 1000, balMs(t)) : balMs(t));
      hud.describe(t);
      return;
    }
    qSay.textContent = text || '';
    qPin.show(!!text);
    qb.classList.remove('is-new'); void qb.offsetWidth; qb.classList.add('is-new');
    if (mood) setMood(mood, hold || 2.4);
    if (text) hud.describe(text);
    const my = (G.qN = (G.qN || 0) + 1);
    if (text && hold) kit.after(hold * 1000, () => { if (G.qN === my) qPin.show(false); });
  }
  function setMood(m, hold = 2.4) { quill.setMood(m); G.moodT = hold; }
  /** A line only the default screen shows: in lean the instruction line already says it. */
  function dSay(text, mood, hold) { if (S.lean) { if (mood) setMood(mood, hold || 2.4); return; } say(text, mood, hold); }
  /** Lean: the one instruction line (the goal, never the keys). html: the order with its marks. */
  function leanAsk(text, html, readText) {
    if (!S.lean) return;
    const plain = readText || String(text || '').replace(/<[^>]+>/g, '');
    S.instruct(text || '', { html: !!html, read: () => speak(plain) });
  }
  /** Lean: the order on the instruction line (marks from the hint, the suffix words underlined). */
  function orderLine(inner) {
    // a PRINT piece of type on a pad key: "Print the word…" would point at that piece, not at the PULL lever
    const dup = PAD_KEYS.some((k) => railLabels[k] && railLabels[k].textContent === 'PRINT');
    leanAsk(fill(dup ? GOAL.orderPull : GOAL.order, { order: inner }), true);
  }
  /** The PRINT lever is the next thing to touch: the lever ball pulses (and, in lean, the CLICK key glows). */
  function printGlow(on) { printPill.inner.classList.toggle('is-glow', !!on); if (S.lean) S.rail.glow('click', !!on); }
  /** Static's chatter: a second balloon the lean screen leaves out (doc 12: show less); his hop says it. */
  function sChat(text, ms) { if (!S.lean) staticSay(text, ms); }
  function staticSay(text, ms = 3500) {
    if (S.lean) {
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) S.voice.hide('static');
      else S.voice.say('static', { on: () => { sBal.firstChild.textContent = t; sBalPin.show(true); besidePassage(sBalPin, sBal, true); }, off: () => sBalPin.show(false) }, Math.max(ms, balMs(t)));
      return;
    }
    sSay.textContent = text || ''; sPin.show(!!text);
    if (text) { const my = (G.sN = (G.sN || 0) + 1); kit.after(ms, () => { if (G.sN === my) sPin.show(false); }); }
  }
  function speak(text) { try { sfx.say(String(text || ''), { rate: 0.85 }); } catch (_) { /* no speech */ } }
  const sayBtn = (label) => `<button type="button" class="wp-say" aria-label="${esc(label)}">${SPEAK_SVG}</button>`;
  function wireSay(el, text) { const b = el.querySelector('.wp-say'); if (b) b.addEventListener('click', () => { speak(text); kit.focus && kit.focus(); }); }

  // ── sounds (quiet; the loudest thing in the room should be children reading) ──
  // The print shop's own voices: metal type slugs clack into the wooden composing stick, each zone snapping on its own
  // note of the music's key (prefix high, root middle, suffix low), the press comes down with a THUNK, and a printed
  // word rings the shop's little bell. Own recipes on the engine's buses (docs/design/09 §3), captions as before.
  const V = gameVoices(sfx);
  const E = sfx.engine;
  const zoneMidi = (zone) => { const deg = { prefix: 7, root: 5, suffix: 2, tag: 4 }[zone]; try { return E && E.pen ? E.pen(deg == null ? 5 : deg) : 72; } catch (_) { return 72; } };
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function slugClack(zone, g = 1) {
    const f = mtof(zoneMidi(zone));
    V.play('feedback', ({ T, N, r }) => {
      N({ d: 0.006, g: 0.3, filt: { type: 'hp', f: 3000 + r() * 900 } });                                  // metal on wood: the tick
      T({ f: 2150 + r() * 200, a: 0, d: 0.03, g: 0.05 }); T({ f: 3310, a: 0, d: 0.02, g: 0.03 });           // the slug rings, briefly
      T({ type: 'triangle', f: 430, f1: 300, pt: 0.03, a: 0.001, d: 0.045, g: 0.2 });                     // the stick's knock
      N({ color: 'brown', d: 0.04, g: 0.12, filt: { type: 'lp', f: 900 } });
      T({ f, a: 0.001, d: 0.16, g: 0.16, at: 0.012 }); T({ f: f * 4, a: 0, d: 0.04, g: 0.05, at: 0.012 }); // the zone's snap note
    }, { gain: g });
  }
  function clack(zone) { slugClack(zone); hud.caption(caps.type, 700); }
  function tickBack() {
    V.play('feedback', ({ T, N }) => {
      N({ d: 0.006, g: 0.2, filt: { type: 'hp', f: 3200 } });
      T({ f: 1300, f1: 900, pt: 0.03, a: 0, d: 0.035, g: 0.08 });
      T({ type: 'triangle', f: 360, f1: 420, pt: 0.04, a: 0.002, d: 0.05, g: 0.1 });
    });
    hud.caption(caps.takeBack, 600);
  }
  function rattle() {
    V.play('world', ({ N, T, r }) => { for (let i = 0; i < 4; i++) { const at = i * 0.055 + r() * 0.015; N({ d: 0.012, g: 0.3, at, filt: { type: 'bp', f: 1900 + r() * 900, q: 1.4 } }); T({ type: 'triangle', f: 520 + r() * 120, d: 0.03, g: 0.12, at }); } }, { extra: true });
    hud.caption(caps.drawers, 800);
  }
  /** THUNK: the lever creaks, the platen comes down on the type (wood, iron, paper), the frame rings once. */
  function thunk() {
    V.play('feedback', ({ T, N }) => {
      T({ type: 'sawtooth', f: 210, f1: 250, pt: 0.1, a: 0.01, d: 0.09, g: 0.035, filt: { type: 'bp', f: 950, q: 6 }, vib: { rate: 9, cents: 30 } });   // lever creak
      const at = 0.12;
      N({ d: 0.01, g: 0.3, at, filt: { type: 'hp', f: 1800 } });
      T({ f: 150, f1: 86, pt: 0.08, a: 0.001, d: 0.2, g: 0.2, at });                                        // the THUNK
      T({ type: 'triangle', f: 340, f1: 200, pt: 0.06, a: 0.001, d: 0.12, g: 0.26, at });                   // wood: what a laptop speaker hears
      N({ color: 'pink', d: 0.09, g: 0.26, at, filt: { type: 'bp', f: 700, q: 0.9 } });
      N({ color: 'brown', d: 0.1, g: 0.12, at, filt: { type: 'lp', f: 600 } });
      T({ f: 910, a: 0, d: 0.14, g: 0.035, at }); T({ f: 1370, a: 0, d: 0.1, g: 0.025, at });                 // iron frame
      N({ color: 'pink', a: 0.01, d: 0.06, g: 0.1, at: at + 0.09, filt: { type: 'bp', f: 2200, q: 0.8 } });    // paper peels off
    }, { rev: 0.12 });
    hud.caption(caps.print, 900);
  }
  /** "Printed!": the shop's bell, two bright strikes up a fourth, tuned to the music. o.real = the quieter "a real word?" ding. */
  function printedDing(o = {}) {
    const m = zoneMidi('root') + 12;
    V.play('feedback', ({ T, N }) => {
      N({ d: 0.008, g: 0.14, filt: { type: 'hp', f: 3500 } });
      for (const [at, mm] of o.real ? [[0, m - 3], [0.12, m]] : [[0, m], [0.11, m + 5]]) {
        const f = mtof(mm);
        T({ f, a: 0.001, d: 0.9, g: 0.15, at }); T({ f: f * 2.76, a: 0.001, d: 0.3, g: 0.04, at }); T({ f: f * 5.4, a: 0.001, d: 0.07, g: 0.02, at });
      }
    }, { gain: o.real ? 0.85 : 1.3, rev: 0.3 });
  }
  function fwip() {
    V.play('feedback', ({ T, N }) => {
      N({ color: 'pink', a: 0.02, d: 0.14, g: 0.3, filt: { type: 'bp', f: 3600, f1: 900, ft: 0.14, q: 1 } });
      T({ f: 900, f1: 420, pt: 0.14, a: 0.005, d: 0.13, g: 0.07 });
    });
    hud.caption(caps.notYet, 900);
  }
  function dingding() { printedDing({ real: true }); hud.caption(caps.realWrong, 1000); }
  function stampSnd() {
    V.play('feedback', ({ T, N }) => {
      T({ type: 'triangle', f: 240, f1: 150, pt: 0.05, a: 0.001, d: 0.07, g: 0.26 });
      N({ color: 'pink', d: 0.05, g: 0.26, filt: { type: 'bp', f: 1200, q: 0.9 } });
      N({ d: 0.006, g: 0.16, filt: { type: 'hp', f: 2600 } });
    });
    hud.caption(caps.stamp, 700);
  }
  function boing() {
    V.play('feedback', ({ T, N }) => {
      N({ d: 0.01, g: 0.12, filt: { type: 'hp', f: 2400 } });
      T({ type: 'triangle', f: 200, f1: 430, pt: 0.1, a: 0.002, d: 0.38, g: 0.16, vib: { rate: 22, cents: 120, decay: 0.3 } });
    });
  }
  function crackle() { sfx.play('staticZap'); hud.caption('kssh: Static crackles', 800); }
  /** The radio boat's horn: two reeds a fifth apart, a slow breath in (docs/design/09 §3.3 "foghorn"). */
  function horn() {
    V.play('world', ({ S, N }) => {
      S({ type: 'sawtooth', f: 131, a: 0.07, s: 0.42, r: 0.22, g: 0.075, filt: { type: 'lp', f: 760, q: 0.8 }, vib: { rate: 4.5, cents: 6, delay: 0.1 } });
      S({ type: 'sawtooth', f: 196, a: 0.09, s: 0.4, r: 0.22, g: 0.05, filt: { type: 'lp', f: 900, q: 0.8 } });
      N({ color: 'pink', a: 0.06, h: 0.32, d: 0.2, g: 0.05, filt: { type: 'bp', f: 520, q: 0.9 } });
    }, { extra: true, rev: 0.25 });
    hud.caption('a boat horn toots', 900);
  }
  function fireworks() {
    V.play('world', ({ N, T, r }) => {
      for (let k = 0; k < 3; k++) {
        const at = k * 0.2 + r() * 0.06;
        N({ d: 0.05, g: 0.16, at, filt: { type: 'bp', f: 900 + r() * 500, q: 0.9 } });
        T({ f: 220, f1: 130, pt: 0.05, d: 0.06, g: 0.08, at });
        N({ color: 'pink', a: 0.02, d: 0.12, g: 0.05, at: at + 0.05, filt: { type: 'hp', f: 3800 } });
      }
    }, { extra: true, rev: 0.4 });
    hud.caption('fireworks pop', 800);
  }
  function micTaps() {
    V.play('feedback', ({ T, N }) => { for (const at of [0, 0.32]) { T({ f: 170, f1: 100, pt: 0.05, a: 0.001, d: 0.08, g: 0.2, at }); T({ type: 'triangle', f: 420, f1: 280, pt: 0.03, a: 0.001, d: 0.05, g: 0.14, at }); N({ d: 0.03, g: 0.24, at, filt: { type: 'bp', f: 1100, q: 0.8 } }); N({ d: 0.035, g: 0.08, at: at + 0.16, filt: { type: 'bp', f: 700, q: 1.2 } }); } }, { rev: 0.3 });
  }
  // Reading mode (the music's bed only, low) while there is an order, a passage, a sheet or cards to read.
  let readHeld = false;
  function readingHold(on) {
    on = !!on && alive;
    if (on === readHeld || !E || !E.music) return;
    readHeld = on; try { E.music.reading(on); } catch (_) { /* no music */ }
  }
  const READ_PHASES = new Set(['build', 'chop', 'chopping', 'cards', 'meaningDone', 'readIt', 'clue', 'clueFound', 'sheet', 'frames', 'nameTag', 'after']);
  /** The focus bed's beat drives the mast lights (no home-made loop on top of the music). */
  function onMusicBeat(fn) {
    if (!E || !E.music || !E.music.onStep) return () => {};
    return E.music.onStep((st) => {
      const spb = Math.max(1, Math.round(60 / Math.max(1, E.music.bpm || 60) / Math.max(0.01, st.stepDur || 0.1)));
      if (st.step % spb) return;
      setTimeout(() => { if (alive) fn(st.step === 0); }, Math.max(0, (st.time - E.now) * 1000));
    });
  }

  // ── drawers, stick ──
  const isInvent = () => G.phase === 'invent' || G.phase === 'remixInvent';
  /** The one key a guided order's script step takes (onPad / onPrint turn every other key back), else null. */
  function guidedWant() {
    const it = G.item || {};
    if (!(it.guided && it.script) || G.phase !== 'build') return null;
    const st = it.script[G.script];
    if (!st) return null;
    return st.wait === 'print' ? 'click' : PAD_KEYS.find((k) => G.drawers[k] === st.wait) || null;
  }
  function renderDrawers() {
    const showMean = true;
    // a guided step: the keys it turns back grey out in place, the glowing one stays (playtest 2026-12-19 #1)
    const gw = guidedWant();
    PAD_KEYS.forEach((k) => {
      const p = G.drawers[k] || '';
      const el = typeEl[k];
      const z = p ? zoneOf(p) : (padInfo(k, pads) || {}).zone;
      el.className = `wp-type is-${z}${p ? '' : ' is-empty'}${G.stickPads.includes(k) ? ' is-out' : ''}${G.glowKeys && G.glowKeys.includes(k) ? ' is-glow' : ''}`;
      el.querySelector('b').textContent = fmtPart(p);
      el.querySelector('i').textContent = p && showMean ? meansOf(p) : isInvent() && !S.lean ? 'touch to flip' : '';
      el.querySelector('i').style.display = el.querySelector('i').textContent ? '' : 'none';
      // lean: an empty drawer shows only while you can flip it (invent); otherwise it is just not there
      typePin[k].show(!G.cards && (!S.lean || !!p || isInvent()));
      const r = drawerRec[k];
      r.part = p; r.zone = zoneOf(p); r.show = !!p && !G.stickPads.includes(k) && !G.cards;
      if (!railLabels[k]) return;
      if (!S.lean) { railLabels[k].textContent = G.cards ? 'CARD' : p ? p.toUpperCase() : '—'; if (!G.cards) S.rail.off(k, !!gw && k !== gw); return; }
      // lean: the key says the piece it takes; over the cards it says which card (never the same word twice)
      const ci = G.cards ? cardPads.indexOf(k) : -1;
      railLabels[k].textContent = G.cards ? (ci >= 0 && ci < G.cards.texts.length ? CARD_WORD[ci] : '') : p ? p.toUpperCase() : '';
      if (!G.cards) S.rail.off(k, (!p && !isInvent()) || (!!gw && k !== gw));
      // a key with no job right now leaves the bar (doc 12: show less), it comes back when it has one
      railBtn(k).hidden = !railLabels[k].textContent && !isInvent();
    });
    if (railLabels.click && !S.lean) railLabels.click.textContent = 'PRINT';
    if (!S.lean) S.rail.off('click', !!gw && gw !== 'click');
  }
  // lean: the three card keys say where their card is (doc 11: no two keys with the same word)
  const CARD_WORD = ['LEFT', 'MIDDLE', 'RIGHT'];
  /** Lean: the CLICK key's word and whether it does anything now; F HINT only while a hint exists. Cheap, per frame. */
  let barSig = '';
  function syncBar() {
    if (!S.lean) return;
    const ph = G.phase;
    const next = ph === 'sheet' || ph === 'readIt';
    const clickOn = ['toy', 'build', 'chop', 'sheet', 'readIt', 'nameTag', 'invent', 'remixInvent'].includes(ph);
    const hint = ['build', 'chop', 'clue', 'cards', 'invent', 'remixInvent'].includes(ph) && !(G.item && G.item.friend);
    // the "print" piece of type says PRINT on its key: then the lever's key says PULL (never the same word twice)
    const dup = PAD_KEYS.some((k) => railLabels[k] && railLabels[k].textContent === 'PRINT');
    const gw = guidedWant();
    const sig = `${next}|${clickOn}|${hint}|${dup}|${gw}`;
    if (sig === barSig) return;
    barSig = sig;
    if (railLabels.click) railLabels.click.textContent = next ? 'NEXT' : dup ? 'PULL' : 'PRINT';
    S.rail.off('click', !clickOn || (!!gw && gw !== 'click'));
    if (railBtn('click')) railBtn('click').hidden = !clickOn;
    S.hintKey(hint);
  }
  function renderStick() {
    const n = 3;
    for (let i = 0; i < n; i++) {
      const p = G.stick[i];
      const el = slotEl[i];
      if (G.tagMode) { el.className = i === 1 ? 'wp-slot is-full is-tag' : 'wp-slot'; el.textContent = i === 1 ? 'STATIC' : ''; slotPin[i].show(i === 1); continue; }
      slotPin[i].show(!(G.cards && G.cards.kind === 'clue') && G.phase !== 'clue');
      el.className = 'wp-slot' + (p ? ` is-full is-${zoneOf(p)}` : '');
      el.textContent = p || '';
    }
  }
  function setDrawers(item, quiet) {
    G.drawers = {}; G.inv = {};
    PAD_KEYS.forEach((k) => { G.drawers[k] = item && item.type !== 'invent' && !item.cycle ? drawerAt(item, k, 0, pads) : ''; G.inv[k] = 0; });
    for (const k of PAD_KEYS) { const r = drawerRec[k]; r.x = DX[k]; r.z = DESK_Z; r.y = DESK_TOP + 0.9 + (quiet || RM ? 0 : 1.6 + Math.random()); r.f = null; if (!quiet && !RM) fly(r, drawerPos(k), 380, 0.3); }
    if (!quiet) rattle();
    renderDrawers();
  }
  function clearStick(home = true) {
    for (const rec of G.sv) {
      const k = rec.key;
      if (home && k && G.drawers[k]) { fly(rec, drawerPos(k), 340, 2); rec.onLand = () => { rec.show = false; rec.busy = false; drawerRec[k].sq = 0.3; }; }
      else { rec.show = false; rec.busy = false; }
    }
    G.sv = []; G.stick = []; G.stickPads = [];
    renderStick(); renderDrawers();
  }
  function relayStick() { G.sv.forEach((rec, i) => fly(rec, slotPos(i), 220, 0.5)); }

  // ── the order card / the passage panel ──
  function showOrder(kicker, html, plain) {
    if (passEl) { passEl.remove(); passEl = null; }
    if (!S.lean) orderEl.classList.remove('is-hide');     // lean: the instruction line carries it (the card stays hidden)
    orderK.textContent = kicker; orderT.innerHTML = html; orderT.dataset.plain = plain || orderT.textContent; modelEl.innerHTML = '';
  }
  function hideOrder() { orderEl.classList.add('is-hide'); }
  function orderHtml(text, item) {
    let h = esc(text);
    if (item && (item.answer || []).some((p) => zoneOf(p) === 'suffix')) h = h.replace(/\b(a (?:person|machine|thing) (?:who|that))\b/i, '<u>$1</u>');
    return h;
  }
  function showModel(stick, kind) {
    const ms = partMeanings(stick, PARTS);
    const target = G.item && G.item.answer ? partMeanings(G.item.answer, PARTS) : null;
    if (!ms.length) { modelEl.innerHTML = ''; return; }
    const lab = kind === 'outOfOrder' ? 'Your pieces, in your order:' : 'Your pieces say:';
    modelEl.innerHTML = `${lab} ${ms.map((m) => `<b>${esc(m)}</b>`).join(' + ')}`;
    if (target && G.item.guided) modelEl.innerHTML += ` &nbsp;·&nbsp; The order needs: ${target.map((m) => `<b>${esc(m)}</b>`).join(' + ')}`;
  }
  /** The passage panel (levels 4–5): the paragraph with the item's sentence lit and its word glowing. */
  function showPassage(item, ask) {
    hideOrder();
    if (passEl) passEl.remove();
    const P = C.passage || { title: 'How a Voice Travels', paragraphs: [item.sentence || (item.chunks || []).join(' ')] };
    const hint = item.sentence || (item.chunks || []).join(' ');
    const at = findSentence(P, item.word, hint) || { pi: 0, si: 0 };
    const ss = splitSentences(P.paragraphs[at.pi]);
    const re = new RegExp(`\\b(${item.word})\\b`, 'i');
    // the item's sentence with one sentence of context on each side (the rest of the paragraph stays on paper)
    const lo = Math.max(0, at.si - 1), hi = Math.min(ss.length - 1, at.si + 1);
    const html = (lo > 0 ? '… ' : '') + ss.slice(lo, hi + 1).map((s, j) => (lo + j === at.si ? `<span class="wp-cur">${esc(s).replace(re, '<span class="wp-word">$1</span>')}</span>` : esc(s))).join(' ') + (hi < ss.length - 1 ? ' …' : '');
    passEl = document.createElement('div'); passEl.className = 'wp-pass';
    // lean: only the passage and its speaker; the ask is on the instruction line, the title is on the level card
    passEl.innerHTML = S.lean ? `<p class="wp-pass__p">${html}</p>${sayBtn('Read the sentence out loud')}`
      : `<div class="wp-pass__k">${esc((P.title || 'THE PASSAGE').toUpperCase())}</div><div class="wp-pass__head"><div class="wp-pass__ask">${ask}</div>${sayBtn('Read the sentence out loud')}</div><p class="wp-pass__p">${html}</p>`;
    S.view.appendChild(passEl);
    wireSay(passEl, ss[at.si]);
    G.pass = { cur: passEl.querySelector('.wp-cur'), word: passEl.querySelector('.wp-word'), text: ss[at.si] };
  }
  function showFriendWord(word) {
    hideOrder();
    if (passEl) passEl.remove();
    passEl = document.createElement('div'); passEl.className = 'wp-pass';
    passEl.innerHTML = S.lean ? `<p class="wp-pass__p"><span class="wp-cur">Your friend invented: <span class="wp-word is-hidden">${esc(word.toUpperCase())}</span></span></p>${sayBtn('Read the word out loud')}`
      : `<div class="wp-pass__k">A FRIEND'S WORD</div><div class="wp-pass__head"><div class="wp-pass__ask">Chop it: touch its parts in reading order, then pull PRINT.</div>${sayBtn('Read the word out loud')}</div><p class="wp-pass__p"><span class="wp-cur">Your friend invented: <span class="wp-word is-hidden">${esc(word.toUpperCase())}</span></span></p>`;
    S.view.appendChild(passEl);
    wireSay(passEl, word);
    G.pass = { cur: passEl.querySelector('.wp-cur'), word: passEl.querySelector('.wp-word'), text: word };
  }
  function hidePassage() { if (passEl) { passEl.remove(); passEl = null; } G.pass = null; }

  // ── meaning cards / clue chunks over LEFT, DOWN, SPACE ──
  // lean: the three cards stand on the desk's front edge; the right one a little in, so Quill's face stays clear
  const LEAN_CX = { left: -10.6, down: -2.7, space: 5.2 };
  function showCards(texts, o = {}) {
    hideCards();
    G.cards = { els: [], pins: [], tried: new Set(), texts, answer: o.answer, kind: o.kind || 'meaning' };
    G.fitW = 0;                                   // re-measure the card width for this view
    renderDrawers();
    texts.forEach((t, i) => {
      const k = cardPads[i];
      if (!k) return;
      const el = document.createElement('div'); el.className = 'wp-card is-in';
      el.style.animationDelay = `${i * 0.08}s`;
      const body = o.html ? o.html(t, i) : esc(t);
      el.innerHTML = `<span class="wp-pkey">${S.keycap(k)}</span><div class="wp-card__t">${body}</div>${sayBtn('Read this card out loud')}`;
      wireSay(el, t);
      G.cards.els.push(el);
      const cx = S.lean && LEAN_CX[k] != null ? LEAN_CX[k] : k === 'left' ? (DX.left + DX.up) / 2 - 0.4 : k === 'up' ? DX.up + 1 : DX[k];
      // lean: the cards stand on the desk's front edge (their bottoms in one line), so a tall one never runs off the view
      G.cards.pins.push(S.lean ? S.pin(el, [cx, DESK_TOP + 0.3, DESK_Z + 1.7], { anchor: 'bottom', offset: [0, -6] }) : S.pin(el, [cx, DESK_TOP + 2.3, DESK_Z + 0.35], { anchor: 'top' }));
      G.cards.cx = (G.cards.cx || []).concat(cx);
    });
    for (const k of PAD_KEYS) S.rail.off(k, !cardPads.slice(0, texts.length).includes(k));
    renderDrawers(); renderStick();
  }
  function hideCards() {
    if (!G.cards) return;
    for (const p of G.cards.pins) p.remove();
    G.cards = null;
    for (const k of PAD_KEYS) S.rail.off(k, false);
    renderDrawers(); renderStick();
  }

  // ── sheets ──
  function pressScreen() { const p = S.project([PX, DOCK_Y + 2.6, PZ + 1.2]); return { x: p.x - S.view.clientWidth / 2, y: p.y - S.view.clientHeight / 2 }; }
  function partsRow(stick, faded) {
    return `<div class="wp-parts">${stick.map((p, i) => `${i ? '<span class="wp-plus">+</span>' : ''}<span class="wp-pt${faded ? ' is-faded' : ''}" style="--zc:${ZCOL[zoneOf(p)]}"><b>${esc(p)}</b><i>${esc(meansOf(p))}</i></span>`).join('')}</div>`;
  }
  function openSheet(kind, inner, o = {}) {
    closeSheet();
    const el = document.createElement('div'); el.className = 'wp-sheet' + (o.mini ? ' is-mini' : '');
    const ps = pressScreen(); el.style.setProperty('--fx', ps.x + 'px'); el.style.setProperty('--fy', ps.y + 'px');
    el.innerHTML = inner;
    S.view.appendChild(el);
    G.sheet = el; G.sheetKind = kind; G.sheetAt = kit.time; G.sheetDismiss = !!o.dismiss;
    if (S.lean) S.voice.hide('static');      // lean: the sheet and Quill's one line have the floor
    return el;
  }
  /** The sheet's label stamps in on the bell (no motion with less motion: the colour is the cue). */
  function dingLabel(el) { const k = el && el.querySelector('.wp-sheet__k'); if (k) k.classList.add('is-ding'); }
  /** A slug lands: its slot pops and rings white for a moment, in time with the zone's snap. */
  function snapSlot(i) {
    const el = slotEl[i]; if (!el) return;
    el.classList.remove('is-snap'); void el.offsetWidth; el.classList.add('is-snap');
    kit.after(260, () => el.classList.remove('is-snap'));
  }
  function closeSheet() { if (G.sheet) { G.sheet.remove(); G.sheet = null; G.sheetKind = null; G.sheetDismiss = false; } }
  function sheetHtmlMatch(word, stick) {
    const d = DICT[word] || {};
    const sent = esc(d.sentence || '').replace(new RegExp(`\\b(${word})\\b`, 'i'), '<mark>$1</mark>');
    return `<div class="wp-sheet__k">PRINTED!</div><div class="wp-sheet__word">${esc(word)}</div>${partsRow(stick)}` +
      `<div class="wp-sheet__sent">${sent}</div>` + (S.lean ? ''      // lean: the line says "read it out loud" and its speaker reads the sentence
        : `<div class="wp-sheet__foot">${sayBtn('Read the sentence out loud')}<span>Read it out loud. Then <span class="s25-key">CLICK</span> for the next order.</span></div>`);
  }
  function gagCanvas(el, word, stick) {
    const cv = el.querySelector('canvas.wp-gag'); if (!cv) return;
    cv.width = 380; cv.height = 284;
    try { drawGag(cv.getContext('2d'), cv.width, cv.height, stick, PARTS); } catch (_) { /* a picture is a bonus */ }
  }

  // ── flow ──
  function start() {
    const my = ++run;
    hud.level(0, 0);
    if (G.nameTag) tagPin.show(true);
    if (isRemix) return remixStart(my);
    const L0 = Math.max(0, Math.min(levels.length - 1, (ctx.level || 1) - 1));
    G.li = L0;
    const first = levels[0].items[0];
    if (L0 === 0 && first && first.type === 'toy' && !G.toyDone) { G.k = 0; return toyStart(my); }
    levelStart(my);
  }
  async function levelStart(my, lead) {
    const lv = levels[G.li];
    hud.level(G.li + 1, levels.length);
    hud.title(`${qTitle} · ${levelName(G.li)}`);
    G.phase = 'card'; G.results[G.li] = { first: 0, total: 0, clueFirst: 0, clues: 0 };
    hideHelp(); say('', null); closeSheet(); hideCards(); hidePassage(); clearStick(false); leanAsk('');
    const q = questLevel(G.li);
    // lean: at most two short lines (doc 12 word budget): the lead's first line and the level's new idea
    const cardLines = S.lean ? [(lead || [])[0] || null, lv.newIdea || ''] : [...(lead || []), lv.newIdea || '', q.goal ? { text: q.goal, small: true } : null];
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: q.name || lv.name || 'Word Press', lines: cardLines,
      keys: [{ key: 'space', label: lead ? "LET'S PRINT" : 'PLAY', primary: true }] });
    if (my !== run) return;
    G.k = 0;
    while (G.k < lv.items.length && lv.items[G.k].type === 'toy' && G.toyDone) G.k++;
    itemStart(my);
  }
  const questLevel = (li) => (ctx.quest && ctx.quest.play && ctx.quest.play.levels && ctx.quest.play.levels[li]) || {};
  const levelName = (li) => questLevel(li).name || levels[li].name || `Level ${li + 1}`;
  function itemStart(my) {
    G.dirty = false;
    const lv = levels[G.li];
    const item = lv.items[G.k];
    if (!item) return levelDone(my);
    G.item = item; G.pulls = 0; G.offPulls = 0; G.rung = 0; G.rungAt = -99; G.idle = 0; G.itemHints = 0; G.clueTries = 0; G.script = 0; G.coverIdx = -1; G.glowKeys = null; G.nopes = 0;
    G.tagMode = false;
    hideHelp(); closeSheet(); hideCards(); clearStick(false); testMic.visible = false;
    if (G.statAway && !G.caped) statHome();
    const sc = scoredOf(lv), idx = sc.indexOf(item);
    S.hud.set('order', idx >= 0 ? `${idx + 1}/${sc.length}` : 'TOY');
    switch (item.type) {
      case 'toy': return toyStart(my);
      case 'order': return orderStart(my);
      case 'chop': return chopStart(my);
      case 'clue': return clueStart(my);
      case 'nameTag': return nameTagStart(my);
      case 'invent': return inventStart(my);
      default: G.k++; return itemStart(my);
    }
  }
  function nextItem(my) { G.k++; itemStart(my); }

  // TOY FIRST: free play, every pull prints something
  function toyStart(my) {
    const item = levels[0].items[0];
    G.item = item; G.phase = 'toy'; G.toyT = 0; G.toyPulls = 0;
    hud.title(`${qTitle} · toy press`);
    S.hud.set('order', 'TOY');
    showOrder('TOY PRESS', 'Touch any type. Pull the <b>PRINT</b> lever. See what comes out!', 'Touch any type. Pull the PRINT lever. See what comes out!');
    leanAsk(GOAL.toy);
    setDrawers(item);
    renderStick();
    // playtest 2: the order panel already says "Touch any type. Pull PRINT." — Quill adds, never repeats
    say('Any type you like! Silly words are welcome here.', 'happy');
    printGlow(true);
    void my;
  }
  async function endToy() {
    const my = run;
    G.phase = 'card'; G.toyDone = true; closeSheet(); clearStick(); printGlow(false);
    // playtest 2: one card, not two back to back ("Orders are coming in!" is merged into the Level 1 card)
    if (my !== run) return;
    G.li = 0; levelStart(my, ['Each order asks for a meaning.', 'Tap the parts in order, then pull PRINT.']);
  }

  // ORDER: build the word the meaning asks for
  function orderStart(my) {
    const item = G.item;
    G.phase = 'build';
    showOrder(item.guided ? 'FIRST ORDER' : `ORDER ${orderNo()}`, orderHtml(item.order, item), item.order);
    setDrawers(item);
    orderLine(orderHtml(item.order, item));   // after the drawers: the line's verb depends on the keys' type
    renderStick();
    twist(item);
    if (item.guided && item.script) { G.script = 0; guidedStep(); }
    else say(G.k <= 1 && G.li === 1 ? 'Read the order. Which pieces say that? Touch them in reading order.' : '', G.k <= 1 ? 'happy' : null);
    void my;
  }
  const orderNo = () => { const sc = scoredOf(levels[G.li]); return `${sc.indexOf(G.item) + 1}/${sc.length}`; };
  function guidedStep() {
    const item = G.item, st = item.script[G.script];
    if (!st) return;
    say(st.say, 'happy');
    const key = st.wait === 'print' ? 'click' : PAD_KEYS.find((k) => G.drawers[k] === st.wait);
    G.glowKeys = key && key !== 'click' ? [key] : [];
    for (const k of PAD_KEYS) S.rail.glow(k, k === key);
    S.rail.glow('click', key === 'click');
    printPill.inner.classList.toggle('is-glow', key === 'click');
    renderDrawers();
  }

  // A wrong press in a guided order still answers (playtest 2): boing + wobble, "Not yet!" + the step's own
  // line pointing at the right type, and after 2 misses the first hint rung (the meaning lights up).
  function notYetPress(key, st) {
    const want = st.wait === 'print' ? 'click' : PAD_KEYS.find((k) => G.drawers[k] === st.wait);
    S.notYet(key, { right: want });
    if (want && typeEl[want]) { typeEl[want].classList.remove('is-hop'); void typeEl[want].offsetWidth; typeEl[want].classList.add('is-hop'); }
    say(`Not yet! ${st.say || ''}`.trim(), 'puzzled');
    G.nopes = (G.nopes || 0) + 1;
    if (G.nopes >= 2 && G.rung < 1) { G.rung = 1; G.rungAt = kit.time; G.itemHints++; hintPoint(); }
  }
  function onPad(key) {
    G.idle = 0;
    const part = G.drawers[key];
    if (!part) { sfx.play('bump'); typeEl[key].classList.remove('is-shake'); void typeEl[key].offsetWidth; typeEl[key].classList.add('is-shake'); return; }
    const item = G.item || {};
    const at = G.stickPads.indexOf(key);
    if (item.guided && item.script) {
      const st = item.script[G.script] || {};
      if (at >= 0 || st.wait !== part) {
        typeEl[key].classList.remove('is-shake'); void typeEl[key].offsetWidth; typeEl[key].classList.add('is-shake');
        notYetPress(key, st);
        return;
      }
    }
    if (at >= 0) {
      const rec = G.sv[at];
      G.sv.splice(at, 1); G.stick.splice(at, 1); G.stickPads.splice(at, 1);
      fly(rec, drawerPos(key), 260, 1.4); rec.onLand = () => { rec.show = false; rec.busy = false; drawerRec[key].sq = 0.35; };
      relayStick(); tickBack();
      renderStick(); renderDrawers();
      return;
    }
    if (G.stick.length >= 3) {
      say(lines.stickFull, 'puzzled', 3); sfx.play('bump');
      slotEl.forEach((el) => { el.classList.remove('is-faded'); });
      peekStick();
      return;
    }
    const rec = freeRec();
    const dr = drawerRec[key];
    Object.assign(rec, { part, zone: zoneOf(part), key, x: dr.x, y: dr.y, z: dr.z, show: true, w: 1 });
    G.sv.push(rec); G.stick.push(part); G.stickPads.push(key);
    fly(rec, slotPos(G.sv.length - 1), 320, 2.4);
    const slot = G.sv.length - 1;
    rec.onLand = () => { rec.sq = 0.45; clack(rec.zone); snapSlot(slot); if (!RM) S.burst(new T.Vector3(rec.x, rec.y + 0.4, rec.z + 0.4), { count: 6, up: 3, speed: 2.5, size: 0.6, colors: [ZCOL[rec.zone], '#ffffff'] }); };
    typeEl[key].classList.remove('is-hop'); void typeEl[key].offsetWidth; typeEl[key].classList.add('is-hop');
    if (G.statPeek == null && Math.random() < 0.25) peekStick();
    renderStick(); renderDrawers();
    if (item.guided && item.script) { G.script++; guidedStep(); }
  }

  // PRINT: the press thunks, then a sheet
  async function pressAnim() {
    thunk();
    PR.wheelV = 9;
    await kit.tween(PR, { lev: 1 }, 130, 'in');
    await kit.tween(PR, { plat: 1 }, 140, 'in');
    S.bump(3); S.hitPause(70); PR.sv -= 8;
    if (!RM) S.burst(new T.Vector3(PX, DOCK_Y + 2.6, PZ + 1.6), { count: 14, up: 4, speed: 4, size: 0.7, colors: ['#1f1a2e', '#1a9fd6', '#ff5068'] });
    quill.squash(0.3); stat.squash(0.3);
    await kit.after(120);
    kit.tween(PR, { plat: 0 }, 260, 'out'); kit.tween(PR, { lev: 0 }, 300, 'out');
    sheet3d.visible = true; PR.sheet = 0;
    await kit.tween(PR, { sheet: 1 }, RM ? 1 : 260, 'out');
    sheet3d.visible = false;
  }
  async function onPrint() {
    G.idle = 0;
    const item = G.item || {};
    if (item.guided && item.script) {
      const st = item.script[G.script] || {};
      if (st.wait !== 'print') { notYetPress('click', st); return; }
    }
    if (!G.stick.length) { say(lines.empty, 'puzzled', 3); sfx.play('bump'); PR.sv -= 3; return; }
    const my = run;
    G.busy = true;
    const stick = G.stick.slice();
    G.pulls++;
    if (item.guided) { for (const k of PAD_KEYS) S.rail.glow(k, false); S.rail.glow('click', false); printGlow(false); G.glowKeys = null; }
    await pressAnim();
    if (my !== run) return;
    G.busy = false;
    if (G.phase === 'toy') return toyPrint(stick);
    const kind = judgePrint(item, stick, DICT);
    if (kind === 'match') return printedMatch(my, stick);
    printedOff(my, kind, stick);
  }
  function toyPrint(stick) {
    G.toyPulls++;
    const word = stickWord(stick);
    if (own(DICT, word)) {
      const el = openSheet('toy', `<div class="wp-sheet__k is-real">A REAL WORD!</div><div class="wp-sheet__top"><canvas class="wp-gag"></canvas><div><div class="wp-sheet__word">${esc(word)}</div><div class="wp-sheet__means">${esc(cap1(DICT[word].means))}</div></div></div>${partsRow(stick)}`, { mini: true, dismiss: true });
      gagCanvas(el, word, stick); dingding(); setMood('surprised', 2); quill.hop(0.6);
      S.burst(new T.Vector3(PX, DOCK_Y + 5, PZ + 2), { count: 20, up: 6 });
    } else {
      const shown = printedForm(stick);
      openSheet('toy', `<div class="wp-sheet__k is-blank">FWIP!</div><div class="wp-sheet__word is-grey">${esc(shown)}?</div><div class="wp-stamp">NOT A WORD YET</div>${partsRow(stick)}`, { mini: true, dismiss: true });
      fwip(); kit.after(300, stampSnd);
      say(`${cap1(shown)}? Not a word yet! Hee hee.`, 'happy', 3); quill.hop(0.4);
      kit.after(1400, () => capeOn());
    }
    G.printed++; S.hud.set('printed', G.printed); S.hud.flash('printed');
    clearStick();
    const my = run;
    kit.after(2600, () => { if (my === run && G.sheetKind === 'toy') closeSheet(); });
  }
  async function printedMatch(my, stick) {
    const item = G.item;
    const first = G.pulls === 1;
    G.printed++; S.hud.set('printed', G.printed); S.hud.flash('printed');
    if (item.scored) { const R = G.results[G.li]; R.total++; if (first) { R.first++; G.firstPulls++; } }
    G.streak = first && item.scored ? G.streak + 1 : item.scored ? 0 : G.streak;
    S.hud.set('streak', G.streak >= 2 ? 'x' + G.streak : null); if (G.streak >= 2) S.hud.flash('streak');
    printedDing(); if (G.streak >= 2) sfx.play('spark', { combo: Math.min(5, G.streak - 1), at: V.now + 0.25 });
    S.burst(new T.Vector3(PX - 2, DOCK_Y + 6, PZ + 2), { count: 36, up: 8, speed: 7 });
    if (!S.lean) S.shout(first ? 'PRINTED!' : 'GOT IT!', new T.Vector3(PX - 3, DOCK_Y + 8.5, PZ + 1), { color: '#8ec640', size: 50 });   // lean: the sheet says PRINTED!
    stat.setMood('proud'); stat.hop(0.8); kit.after(900, () => stat.setMood('happy'));
    if (item.type === 'chop' || item.friend) return chopMatch(my, stick);
    const el = openSheet('match', sheetHtmlMatch(item.word, stick));
    dingLabel(el);
    wireSay(el, (DICT[item.word] || {}).sentence || item.word);
    modelEl.innerHTML = '';
    G.phase = 'sheet';
    setMood('proud', 4); quill.hop(1.0);
    G.mouthT = 3;
    dSay(fill(lines.printed, { word: cap1(item.word), meanings: partMeanings(stick, PARTS).join(' + ') }), null);   // lean: the sheet shows it all
    leanAsk(GOAL.read, false, (DICT[item.word] || {}).sentence || item.word);
    printGlow(true);
  }
  async function sheetNext() {
    const my = run;
    const item = G.item;
    closeSheet(); printGlow(false);
    G.phase = 'after';
    clearStick();
    if (item && item.twist === 'quillTestsMic') await quillTestsMic(my);
    if (my !== run) return;
    if (item && item.after) say(item.after, 'happy', 4);
    G.mouthT = 0;
    await kit.after(700);
    if (my !== run) return;
    nextItem(my);
  }
  async function quillTestsMic(my) {
    testMic.visible = true; testMic.scale.setScalar(0.01);
    await kit.tween(testMic.scale, { x: 1, y: 1, z: 1 }, 260, 'back');
    if (my !== run) return;
    micTaps(); hud.caption('tap, tap: Quill taps the printed mic', 900);
    for (let i = 0; i < 2; i++) { quill.squash(0.25); await kit.after(320); }
    sfx.good();
    S.shout('IT WORKS!', new T.Vector3(QX - 2.5, DOCK_Y + 6.5, QZ), { color: '#35dc8a', size: 44 });
    setMood('surprised', 2); quill.hop(0.9);
    await kit.after(900);
    testMic.visible = false;
  }
  function printedOff(my, kind, stick) {
    const item = G.item;
    G.offPulls++;
    if (item.scored) { G.streak = 0; S.hud.set('streak', null); }
    const word = stickWord(stick);
    const shown = printedForm(stick);
    G.printed++; S.hud.set('printed', G.printed);
    showModel(stick, kind);
    if (kind === 'realWrong') {
      const el = openSheet('off', `<div class="wp-sheet__k is-real">A REAL WORD!</div><div class="wp-sheet__top"><canvas class="wp-gag"></canvas><div><div class="wp-sheet__word">${esc(word)}</div><div class="wp-sheet__means">${esc(cap1(DICT[word].means))}</div></div></div>${partsRow(stick)}${S.lean ? '' : '<div class="wp-sheet__foot"><span>A real word! Not this order. Touch the type to try again.</span></div>'}`, { dismiss: true });
      gagCanvas(el, word, stick);
      dingding(); setMood('surprised', 3); quill.hop(0.7);
      say(DICT[word].means.length > 34 || S.lean ? `${cap1(word)} is a real word! Not this order, though.` : fill(lines.realWrong, { word: cap1(word), means: DICT[word].means }), null);
    } else if (kind === 'outOfOrder') {
      openSheet('off', `<div class="wp-sheet__k is-blank">HMM?</div><div class="wp-sheet__word is-flip">${esc(shown)}</div>${partsRow(stick, true)}${S.lean ? '' : '<div class="wp-sheet__foot"><span>Same parts. Read them left to right.</span></div>'}`, { dismiss: true });
      boing(); hud.caption('boing: the word looks backwards', 900);
      setMood('puzzled', 3); G.tilt = 2.2;
      say(lines.outOfOrder, null);
    } else {
      openSheet('off', `<div class="wp-sheet__k is-blank">FWIP!</div><div class="wp-sheet__word is-grey">${esc(shown)}?</div><div class="wp-stamp">NOT A WORD YET</div>${partsRow(stick)}`, { dismiss: true });
      fwip(); kit.after(300, stampSnd);
      setMood('happy', 3);
      // lean: the sheet already lists what the parts say
      say(S.lean ? `${cap1(shown)}? Not a word yet!` : fill(lines.notYet, { word: cap1(shown), meanings: partMeanings(stick, PARTS).join(' + ') }), null);
      kit.after(1700, () => { if (my === run && G.sheetKind === 'off') { flySheetToStatic(); } });
    }
    clearStick();
    if (G.offPulls >= 2 && G.rung < 1) { G.rung = 1; G.rungAt = kit.time; G.itemHints++; hintPoint(); }
  }
  function flySheetToStatic() {
    const el = G.sheet; if (!el) return;
    if (RM) { closeSheet(); capeOn(); return; }
    const p = S.project(stat.obj.position);
    el.style.setProperty('--tx', (p.x - S.view.clientWidth / 2) + 'px'); el.style.setProperty('--ty', (p.y - S.view.clientHeight / 2) + 'px');
    el.classList.add('is-fly');
    G.sheet = null; G.sheetKind = null;
    kit.after(520, () => { el.remove(); capeOn(); });
  }
  /** Static catches the blank sheet, wears it as a cape, swooshes once around the press and shows it off by the press. */
  async function capeOn() {
    G.capeT = 6; cape.visible = true; capePin.show(true);
    sChat('Kssh! A cape!', 1800);
    const spot = [STICK.x + 7.0, STICK.y + 0.2, STICK.z + 0.3];
    if (G.statBusy && !G.caped) { G.capeT = 4; return; }
    G.statBusy = true; G.caped = true;
    const p = stat.obj.position;
    if (RM) { p.set(spot[0], spot[1], spot[2]); stat.setBase(spot[1]); stat.squash(0.3); return; }
    const s = { a: 0 };
    const off = S.onFrame(() => {
      const a = s.a * Math.PI * 2;
      p.x = PX - 1 + Math.cos(a + Math.PI) * 6.5; p.z = PZ + 2 + Math.sin(a + Math.PI) * 3.2; stat.setBase(DESK_TOP + 2.2 + Math.sin(s.a * Math.PI) * 2.4);
    });
    sfx.play('whooshUp', { dur: 0.5 }); hud.caption('swoosh: Static swoops around the press', 900);
    await kit.tween(s, { a: 1 }, 1300, 'inOut');
    off();
    await kit.tween(p, { x: spot[0], z: spot[2] }, 300, 'out');
    stat.setBase(spot[1]); stat.setMood('proud'); stat.hop(0.6);
  }
  async function capeOff() {
    cape.visible = false; capePin.show(false);
    if (!G.caped) return;
    G.caped = false;
    const p = stat.obj.position;
    stat.setMood('happy');
    if (!RM) { stat.hop(0.9, 380); await kit.tween(p, { x: SHOME[0], z: SHOME[2] }, 420, 'inOut'); } else p.set(SHOME[0], SBASE, SHOME[2]);
    stat.setBase(SBASE);
    G.statBusy = false;
  }

  // CHOP (level 4): the passage word; build it, then each chunk is read, then the meaning cards
  function chopStart(my) {
    const item = G.item;
    G.phase = 'chop';
    showPassage(item, 'Chop the glowing word. Then pull PRINT.');
    leanAsk(GOAL.chop);
    setDrawers(item);
    renderStick();
    twist(item);
    if (item.twist === 'twoMeanings') kit.after(600, () => { horn(); G.lhBlink = 1.4; say('Port? Like the harbor port? Hmm. Read the sentence.', 'puzzled', 4); });
    else if (G.k === 0) dSay('Find the glowing word. Touch its parts in reading order.', 'happy', 4);
    void my;
  }
  async function chopMatch(my, stick) {
    const item = G.item;
    G.phase = 'chopping';
    modelEl.innerHTML = '';
    setMood('happy');
    for (let i = 0; i < stick.length; i++) {
      slotEl.forEach((el, j) => el.classList.toggle('is-lit', j === i));
      if (G.sv[i]) G.sv[i].sq = 0.4;
      clack(zoneOf(stick[i]));
      speak(stick[i]);
      quill.squash(0.15);
      await kit.after(750);
      if (my !== run) return;
    }
    slotEl.forEach((el) => el.classList.add('is-lit'));
    speak(item.word);
    if (G.pass && G.pass.word) { G.pass.word.classList.remove('is-tap'); void G.pass.word.offsetWidth; G.pass.word.classList.add('is-tap'); }
    say(fill(lines.chopped, { chunks: stick.map(cap1).join('... ') + '... ' + cap1(item.word) }), 'proud', 4);
    await kit.after(1200);
    if (my !== run) return;
    slotEl.forEach((el) => el.classList.remove('is-lit'));
    G.phase = 'cards';
    showCards(item.meanings, { answer: item.meaning, kind: 'meaning' });
    leanAsk(item.friend ? fill(GOAL.frames, { word: item.word.toUpperCase() }) : fill(GOAL.meaning, { word: item.word }));
    if (S.lean) { if (item.friend) say('Every card fits the parts. Pick the one you think.', 'happy'); }
    else say(item.friend ? 'What kind of thing is it? Every card fits the parts. Pick the one you think.' : 'What does it mean here? Touch the pad under a card.', 'happy');
  }
  async function pickCard(i) {
    const Cd = G.cards; if (!Cd || i >= Cd.texts.length || Cd.tried.has(i)) { sfx.play('bump'); return; }
    G.idle = 0;
    const my = run, item = G.item;
    const el = Cd.els[i];
    if (Cd.kind === 'frame') return pickFrame(my, i);
    if (item.friend || i === Cd.answer) {
      el.classList.add('is-right');
      sfx.good(); S.burst(new T.Vector3(DX[cardPads[i]], DESK_TOP + 3, DESK_Z), { count: 26, up: 7 });
      if (G.pass && G.pass.cur) { G.pass.cur.classList.add('is-fit'); if (G.pass.word) { G.pass.word.classList.add('is-fit'); G.pass.word.textContent = item.word; } }
      G.phase = 'meaningDone';
      if (item.friend) { say(S.lean ? `The parts say: ${partMeanings(item.answer, PARTS).join(' + ')}.` : `The parts say: ${partMeanings(item.answer, PARTS).join(' + ')}. Your friend picked: ${Cd.texts[item.meaning]}.`, 'proud', 5); await kit.after(1800); if (my !== run) return; return remixDone(my, null); }
      say(lines.meaningFits, 'proud');
      await kit.after(1100);
      if (my !== run) return;
      hideCards();
      dSay(lines.readIt, 'happy');          // lean: the line says it, and its speaker reads the sentence
      leanAsk(GOAL.read, false, (G.pass && G.pass.text) || item.word);
      G.phase = 'readIt';
      printGlow(true);
      return;
    }
    Cd.tried.add(i); el.classList.add('is-tried');
    sfx.miss();
    if (G.pass && G.pass.word) { G.pass.word.classList.add('is-swap'); G.pass.word.textContent = Cd.texts[i]; kit.after(2600, () => { if (G.pass && G.pass.word && G.phase === 'cards') { G.pass.word.classList.remove('is-swap'); G.pass.word.textContent = item.word; } }); }
    setMood('puzzled', 2.5); stat.hop(0.6); sChat('Kssh? That sounds funny.', 2000);
    say(lines.meaningOff, null);
  }
  async function readItNext() {
    const my = run, item = G.item;
    printGlow(false);
    G.phase = 'after';
    clearStick();
    if (item.after) say(item.after, 'happy', 4);
    await kit.after(900);
    if (my !== run) return;
    nextItem(my);
  }

  // CLUE (level 5): the clue chunk in the sentence, then the meaning
  function clueStart(my) {
    const item = G.item;
    G.phase = 'clue';
    showPassage(item, `What does <b>${esc(item.word)}</b> mean? Find the clue.`);
    leanAsk(fill(GOAL.clue, { word: item.word }));
    setDrawers(null, true);
    G.clueTries = 0;
    renderStick();
    showCards(item.chunks, { kind: 'clue', html: (t) => esc(t).replace(/,/g, '<span class="wp-comma">,</span>') });
    for (const el of G.cards.els) el.querySelector('.wp-card__t').innerHTML = el.querySelector('.wp-card__t').innerHTML.replace(/<span class="wp-comma">,<\/span>/g, ',');
    twist(item);
    if (item.twist === 'staticCovers') staticCovers();
    dSay(G.k === 0 ? 'Touch the chunk that explains the word.' : '', 'happy');
    void my;
  }
  async function staticCovers() {
    const item = G.item;
    const i = [0, 1, 2].find((j) => j !== item.clue && j < item.chunks.length);
    if (i == null || !G.cards) return;
    const k = cardPads[i];
    crackle();
    if (!RM) { G.statBusy = true; if (S.lean) { stat.hop(1.2, 400); kit.after(180, () => stat.setBase(DESK_TOP)); } await kit.tween(stat.obj.position, { x: DX[k] + 1.6, z: DESK_Z + 0.8 }, 400, 'inOut'); G.statBusy = false; G.statAway = true; }
    stat.setMood('proud'); stat.hop(0.6);
    staticSay('Kssh! Pick me! Kssh!', 3500);
    G.statOn = i;
    kit.after(4000, () => { if (G.statOn === i) G.statOn = null; });
  }
  async function pickClue(i) {
    const Cd = G.cards; if (!Cd || Cd.kind !== 'clue' || i >= Cd.texts.length || Cd.tried.has(i)) { sfx.play('bump'); return; }
    G.idle = 0;
    const my = run, item = G.item;
    const el = Cd.els[i];
    if (clueJudge(item, i)) {
      const first = G.clueTries === 0 && G.itemHints === 0;
      const R = G.results[G.li]; R.clues++; if (first) { R.clueFirst++; G.cluesNoHint++; }
      el.classList.add('is-right');
      const st = document.createElement('div'); st.className = 'wp-card__stamp';
      st.textContent = `${CLUE_ICON[item.clueType] || '!'} ${CLUE_NAMES[item.clueType] || String(item.clueType || 'CLUE').toUpperCase()}`;
      el.appendChild(st);
      stampSnd(); sfx.good({ at: V.now + 0.08 }); S.bump(3);
      S.burst(new T.Vector3(DX[cardPads[i]], DESK_TOP + 3, DESK_Z), { count: 26, up: 7 });
      say(fill(lines.clueFound, { clueType: `a${/^[aeiou]/i.test(item.clueType || '') ? 'n' : ''} ${item.clueType}` }), 'proud');
      G.phase = 'clueFound';
      await kit.after(1800);
      if (my !== run) return;
      G.phase = 'cards';
      showCards(item.meanings, { answer: item.meaning, kind: 'meaning' });
      leanAsk(fill(GOAL.clueMeaning, { word: item.word }));
      dSay(`So what does ${item.word} mean? Touch a card.`, 'happy');
      return;
    }
    G.clueTries++;
    Cd.tried.add(i); el.classList.add('is-tried');
    sfx.miss();
    if (G.statOn === i) { staticSay('Hee hee! Kssh! I was just noise.', 2400); stat.hop(0.8); }
    setMood('puzzled', 2.5);
    say(lines.notClue, null);
    if (G.clueTries >= 2 && G.rung < 1) { G.rung = 1; G.rungAt = kit.time; G.itemHints++; hintPoint(); }
  }

  // NAME TAG (level 6): the stick arrives set with STATIC
  function nameTagStart(my) {
    const item = G.item;
    G.phase = 'nameTag';
    hidePassage();
    showOrder('ONE MORE ORDER', 'A name tag for Static', 'A name tag for Static');
    leanAsk(GOAL.nameTag);
    setDrawers(null, true);
    G.tagMode = true;
    const rec = freeRec();
    Object.assign(rec, { part: 'STATIC', zone: 'tag', key: null, x: STICK.x, y: STICK.y + 4, z: STICK.z, show: true, w: 2.6 });
    G.sv = [rec]; fly(rec, slotPos(1), 420, 0.2); rec.onLand = () => { rec.sq = 0.5; clack('tag'); };
    renderStick();
    dSay(item.say || 'One more order: a name tag for Static. Pull the PRINT lever!', 'happy');
    printGlow(true);
    sChat('Kssh? For me?', 3000); stat.hop(0.9);
    void my;
  }
  async function printNameTag() {
    const my = run, item = G.item;
    G.busy = true; printGlow(false);
    await pressAnim();
    if (my !== run) return;
    G.busy = false;
    for (const r of G.sv) { r.show = false; r.busy = false; }
    G.sv = []; G.tagMode = false; renderStick();
    const el = openSheet('tag', `<div class="wp-sheet__k is-new">NAME TAG</div><div class="wp-sheet__means">HELLO, MY NAME IS</div><div class="wp-sheet__word">STATIC</div>${S.lean ? '' : `<div class="wp-sheet__foot">${sayBtn('Read it out loud')}<span>Static can wear it now. <span class="s25-key">CLICK</span> next.</span></div>`}`);
    leanAsk(GOAL.tag, false, 'Hello, my name is Static');
    wireSay(el, 'Hello, my name is Static');
    dingLabel(el); printedDing(); kit.after(350, () => sfx.play('great')); S.burst(new T.Vector3(PX - 2, DOCK_Y + 6, PZ + 2), { count: 40, up: 8 });
    G.nameTag = true; tagPin.show(true);
    G.printed++; S.hud.set('printed', G.printed); S.hud.flash('printed');
    try { ctx.store.set('staticNameTag', true); } catch (_) { /* optional */ }
    stat.setMood('proud'); stat.hop(1.4); staticSay('KSSH! STATIC! That is me!', 3000);
    say(item.after || 'Static wears it proudly.', 'proud', 5);
    G.phase = 'sheet';
  }

  // INVENT (level 6) and Word Birth (remix): each pad flips its drawer; PRINT prints the filled drawers in order
  function inventStart(my, remix) {
    const item = remix ? G.remix.item : G.item;
    G.item = item;
    G.phase = remix ? 'remixInvent' : 'invent';
    hidePassage();
    showOrder(remix ? 'WORD BIRTH' : 'YOUR INVENTION', remix ? 'Invent a word for a friend to read.' : 'Name a machine nobody has built yet.', '');
    modelEl.innerHTML = 'Two or three pieces, from two zones.';
    leanAsk(remix ? GOAL.remix : GOAL.invent);
    setDrawers(item, true);
    PAD_KEYS.forEach((k) => { G.inv[k] = 0; G.drawers[k] = ''; });
    renderDrawers(); renderStick();
    say(item.say || 'Invent a word. Each pad flips through its drawer.', 'happy');
    void my;
  }
  function onCycle(key) {
    G.idle = 0;
    const item = G.item;
    const filled = PAD_KEYS.filter((k) => G.drawers[k]);
    const next = cycleDrawer(item, key, G.inv[key], pads);
    if (!G.drawers[key] && next > 0 && filled.length >= 3) { say(lines.stickFull.replace('Touch one to take it out.', 'Flip one drawer back to empty.'), 'puzzled', 3); sfx.play('bump'); typeEl[key].classList.add('is-shake'); kit.after(400, () => typeEl[key].classList.remove('is-shake')); return; }
    G.inv[key] = next;
    G.drawers[key] = drawerAt(item, key, next, pads);
    const r = drawerRec[key];
    r.sq = 0.5; r.y = DESK_TOP + 1.5; fly(r, drawerPos(key), 200, 0.3);
    if (G.drawers[key]) clack(zoneOf(G.drawers[key])); else tickBack();
    typeEl[key].classList.remove('is-hop'); void typeEl[key].offsetWidth; typeEl[key].classList.add('is-hop');
    mirrorStick();
  }
  function mirrorStick() {
    const filled = PAD_KEYS.filter((k) => G.drawers[k]);
    for (const rec of G.sv) { rec.show = false; rec.busy = false; }
    G.sv = []; G.stick = filled.map((k) => G.drawers[k]); G.stickPads = [];
    G.stick.forEach((p, i) => { const rec = freeRec(); Object.assign(rec, { part: p, zone: zoneOf(p), key: null, show: true, w: 1 }); [rec.x, rec.y, rec.z] = slotPos(i); rec.sq = 0.3; G.sv.push(rec); });
    renderStick(); renderDrawers();
  }
  async function printInvent() {
    const my = run;
    const stick = G.stick.slice();
    if (!stick.length) { say(lines.empty.replace('Touch some type first.', 'Flip some drawers first.'), 'puzzled', 3); return; }
    const res = inventOk(stick, DICT, null, PARTS);
    G.busy = true;
    await pressAnim();
    if (my !== run) return;
    G.busy = false;
    const word = stickWord(stick);
    if (res === 'ok') return inventBorn(my, word, stick);
    if (res === 'exists') {
      const el = openSheet('off', `<div class="wp-sheet__k is-real">IT EXISTS!</div><div class="wp-sheet__top"><canvas class="wp-gag"></canvas><div><div class="wp-sheet__word">${esc(word)}</div><div class="wp-sheet__means">${esc(cap1(DICT[word].means))}</div></div></div><div class="wp-sheet__foot"><span>Flip a drawer and invent a brand-new one.</span></div>`, { dismiss: true });
      gagCanvas(el, word, stick); dingding(); setMood('surprised', 2);
      say(fill(lines.exists, { word: cap1(word) }), null);
      return;
    }
    sfx.miss(); setMood('puzzled', 2.5);
    const why = { tooFew: 'Use two or three pieces. Flip one more drawer.', tooMany: lines.stickFull, oneZone: 'Use two zones: a prefix and a root, or a root and a suffix.', blocked: 'Hmm, let\'s pick different pieces for that one.' }[res] || '';
    say(why, null, 4);
    showModel(stick, 'invent');
  }
  async function inventBorn(my, word, stick) {
    G.phase = 'born';
    G.printed++; S.hud.set('printed', G.printed); S.hud.flash('printed');
    const el = openSheet('new', `<div class="wp-sheet__k is-new">A NEW WORD!</div><div class="wp-sheet__word">${esc(word)}</div><div><span class="wp-stamp is-x">NOT A WORD YET</span></div><div class="wp-stamp is-new">A NEW WORD</div>${partsRow(stick)}`);
    void el;
    stampSnd(); kit.after(400, () => { printedDing(); sfx.play('great', { at: V.now + 0.3 }); hud.caption(caps.newWord, 1400); });
    S.burst(new T.Vector3(PX - 2, DOCK_Y + 6, PZ + 2), { count: 60, up: 10, speed: 9 }); S.bump(4);
    setMood('proud', 4); quill.hop(1.3); stat.setMood('proud'); stat.hop(1.2);
    say(lines.newWord, null);
    await kit.after(2200);
    if (my !== run) return;
    closeSheet();
    if (G.remix) return remixFrames(my, word, stick);
    // Word Birth Certificate
    const body = document.createElement('div'); body.className = 'wp-cert';
    body.innerHTML = `<div class="wp-cert__w">${esc(word)}</div>${partsRow(stick)}<div class="wp-cert__line">What it does: </div><div class="wp-cert__line">A sentence that uses it: </div>`;
    G.phase = 'card';
    await S.card({ kind: 'certificate', kicker: 'WORD BIRTH CERTIFICATE', title: '', lines: [{ text: 'Copy it onto your paper certificate. Fill in the two lines.', small: true }], body, keys: [{ key: 'space', label: 'SAVE MY WORD', primary: true }] });
    if (my !== run) return;
    G.invention = word;
    try { ctx.store.set((G.item && G.item.saveKey) || 'inventionName', word); } catch (_) { /* optional */ }
    clearStick(false);
    if (G.item.after) say(G.item.after, 'proud', 4);
    G.k++;
    if (G.k < levels[G.li].items.length) return itemStart(my);
    levelDone(my);
  }

  // ── level end, finish ──
  async function levelDone(my) {
    G.phase = 'card'; hideHelp(); closeSheet(); hideCards(); hidePassage(); hideOrder(); say('', null); leanAsk('');
    const lv = levels[G.li];
    ctx.progress((G.li + 1) / levels.length, `level ${G.li + 1} done`);
    const R = G.results[G.li] || { first: 0, total: 0, clueFirst: 0, clues: 0 };
    const rate = (a, b) => (!b ? 3 : a === b ? 3 : a * 2 >= b ? 2 : 1);
    const stars = R.clues ? rate(R.clueFirst, R.clues) : rate(R.first, R.total);
    S.burst(new T.Vector3(PX - 3, DOCK_Y + 8, PZ + 1), { count: 50, up: 10, speed: 9 }); quill.hop(1.3); stat.hop(1);   // the card plays levelClear
    const isLast = G.li === levels.length - 1;
    const note = R.clues ? `Clues found on the first try: ${R.clueFirst} of ${R.clues}.` : R.total ? `Words printed on the first pull: ${R.first} of ${R.total}.` : null;
    // lean: the one count is a chip on the card (FIRST TRY 4/5); no lines repeat the level's idea
    S.hud.set('first', R.clues ? `${R.clueFirst}/${R.clues}` : R.total ? `${R.first}/${R.total}` : null);
    await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: levelName(G.li), stars: [stars, 3], lines: S.lean ? [] : [lv.newIdea || '', note ? { text: note, small: true } : null],
      keys: [{ key: 'space', label: isLast ? 'FINISH' : 'NEXT LEVEL', primary: true }] });
    if (my !== run) return;
    if (!isLast) { G.li++; return levelStart(my); }
    finish();
  }
  async function finish() {
    const my = run;
    const stars = starsFor(G.firstPulls, G.cluesNoHint, { firstPulls: Math.min(10, totalScoredPrints()), clues: clueCount });
    G.phase = 'done';
    S.burst(new T.Vector3(PX - 3, DOCK_Y + 9, PZ + 1), { count: 70, up: 11, speed: 10 }); G.lhBlink = 3;
    setMood('proud', 10);
    if (!G.completed) { G.completed = true; ctx.complete({ stars, score: G.printed, data: { firstPull: G.firstPulls, inventionName: G.invention } }); }
    await kit.cards.finish({ stars, score: G.printed, title: 'The presses are rolling!', lines: [
      G.invention ? (S.lean ? `Your word ${G.invention.toUpperCase()} goes in the radio show.` : `Your invention: ${G.invention.toUpperCase()}. It goes in the radio show.`) : 'The radio show has its words.',
      stars < 2 ? 'For the next star, print 10 orders on the first pull.' : stars < 3 ? 'For the third star, find every clue with no hint.' : 'Small parts, big words. You read them all.'] });
    if (my !== run || !alive) return;
    G.li = 0; G.results = {}; G.streak = 0; G.firstPulls = 0; G.cluesNoHint = 0; G.completed = false;
    S.hud.set('streak', null);
    levelStart(my);
  }
  const totalScoredPrints = () => levels.flatMap((l) => l.items || []).filter((it) => it.scored && (it.type === 'order' || it.type === 'chop')).length;

  // ── a twist at the start of each order (bursts with twists) ──
  function twist(item) {
    if (item && item.twist === 'threePieces') { S.shout('THREE PIECES!', new T.Vector3(STICK.x, STICK.y + 3.5, STICK.z), { color: '#ffd21a', size: 46 }); slotEl.forEach((el) => { el.classList.add('is-lit'); kit.after(700, () => el.classList.remove('is-lit')); }); [0, 1, 2].forEach((k) => slugClack(['prefix', 'root', 'suffix'][k], 0.6 + k * 0.1)); return; }
    const n = G.twistN++ % 4;
    if (n === 0) staticHopIn();
    else if (n === 1) { horn(); G.lhBlink = 1.2; }
    else if (n === 2) { if (!RM) { S.burst(new T.Vector3(-14, 10, -9), { count: 22, up: 4, speed: 7, colors: ['#ff5068', '#ffd21a', '#ffffff'] }); S.burst(new T.Vector3(13, 10.5, -9), { count: 22, up: 4, speed: 7, colors: ['#35dc8a', '#8ec640', '#ffffff'] }); } fireworks(); }
    else { quill.hop(0.9); if (!S.lean) S.shout('NEW ORDER!', new T.Vector3(QX - 2, DOCK_Y + 7, QZ), { color: '#ff5068', size: 36 }); }
  }
  async function staticHopIn() {
    if (RM || G.statBusy || S.lean) { stat.hop(0.5); return; }      // lean: a hop at home, not a trip across the type
    G.statBusy = true;
    const p = stat.obj.position;
    const k = PAD_KEYS[(G.twistN * 3) % 5];
    stat.hop(1.4, 420); sfx.play('staticGiggle');
    await kit.tween(p, { x: DX[k], z: DESK_Z }, 360, 'out');
    drawerRec[k].sq = 0.6; rattle(); sChat('Kssh! Nice type!', 1400);
    await kit.after(500);
    stat.hop(0.8);
    await kit.tween(p, { x: SHOME[0], z: SHOME[2] }, 420, 'inOut');
    G.statBusy = false;
  }
  /** Static hops back to his spot (after covering a clue card). */
  async function statHome() {
    G.statAway = false; G.statBusy = true;
    stat.hop(0.9, 380); kit.after(200, () => stat.setBase(SBASE));
    await kit.tween(stat.obj.position, { x: SHOME[0], z: SHOME[2] }, 420, 'inOut');
    G.statBusy = false;
  }
  async function peekStick() {
    if (RM || G.statBusy || S.lean) return;
    G.statBusy = true; G.statPeek = 1;
    const p = stat.obj.position, home = [p.x, p.z];
    stat.setMood('surprised'); stat.hop(1.2, 400);
    await kit.tween(p, { x: STICK.x - 5.6, z: STICK.z + 0.6 }, 420, 'inOut');
    stat.setBase(STICK.y - 0.35);
    sChat('Kssh! Peek!', 1200);
    await kit.after(900);
    stat.hop(0.8);
    await kit.tween(p, { x: home[0], z: home[1] }, 420, 'inOut');
    stat.setBase(DESK_TOP); stat.setMood('happy');
    G.statBusy = false; G.statPeek = null;
  }

  // ── hints (F): Static's four rungs ──
  const hintType = () => (G.phase === 'clue' || (G.item && G.item.type === 'clue') ? 'clue' : G.item && G.item.type === 'chop' ? 'chop' : isInvent() ? 'invent' : 'order');
  function onHint() {
    if (G.phase === 'toy') { say('Touch any type, then pull the PRINT lever. Anything goes!', 'happy', 3); return; }
    if (!['build', 'chop', 'clue', 'cards', 'invent', 'remixInvent'].includes(G.phase)) return;
    if (G.rung > 0 && kit.time - G.rungAt < 5) { stat.squash(0.3); staticSay('Kssh… wait for it…', 1200); return; }
    const lad = hintsCfg[hintType()] || [];
    if (G.rung >= 4) { staticSay(lad[3] || '', 3500); return; }
    G.rung++; G.rungAt = kit.time; G.itemHints++;
    if (G.rung === 1) hintPoint();
    else if (G.rung === 2) staticSay(lad[1], 6000);
    else if (G.rung === 3) showInset(hintType(), lad[2]);
    else { staticSay(lad[3], 6000); hintDoes(); }
  }
  function hintPoint() {
    const type = hintType();
    stat.setMood('surprised'); stat.hop(1); sfx.play('hint');
    if (type === 'order' && G.item && G.item.answer) {
      const words = orderT.dataset.plain || orderT.textContent;
      const keys2 = new Set();
      for (const p of G.item.answer) for (const w of normWords(meansOf(p))) if (w.length >= 3 && !['the', 'and', 'can', 'that', 'who', 'does'].includes(w)) keys2.add(w.slice(0, 4));
      let html = esc(words).replace(/[A-Za-z]+/g, (w) => (keys2.has(w.toLowerCase().slice(0, 4)) ? `<mark>${w}</mark>` : w));
      if (!/<mark>/.test(html)) { const longest = words.split(/\s+/).sort((a, b) => b.length - a.length)[0]; html = esc(words).replace(longest, `<mark>${esc(longest)}</mark>`); }
      orderT.innerHTML = html;
      if (S.lean) orderLine(html);        // lean: the order is the instruction line
      staticSay('Kssh! Look at the lit words!', 3000);
    } else if (type === 'chop' && G.pass && G.pass.word) {
      const n = (G.item.answer || []).length || 2;
      for (let i = 0; i < n; i++) kit.after(i * 450, () => { if (!G.pass || !G.pass.word) return; G.pass.word.classList.remove('is-tap'); void G.pass.word.offsetWidth; G.pass.word.classList.add('is-tap'); sfx.play('count', { i: i + 1 }); });
      staticSay(`Tap${', tap'.repeat(n - 1)}! Kssh!`, 2500);
    } else if (type === 'clue' && G.cards) {
      for (const el of G.cards.els) { const t = el.querySelector('.wp-card__t'); t.innerHTML = t.innerHTML.replace(/,/g, '<span class="wp-comma">,</span>'); }
      staticSay('Kssh! See the commas?', 3000);
    } else if (type === 'invent') {
      PAD_KEYS.forEach((k, i) => kit.after(i * 220, () => { typeEl[k].classList.remove('is-hop'); void typeEl[k].offsetWidth; typeEl[k].classList.add('is-hop'); rattle(); }));
      staticSay('Kssh! Spin them all!', 2500);
    }
  }
  function showInset(type, text) {
    hideHelp();
    const ex = { order: [['thermo', 'prefix', 'heat'], ['meter', 'root', 'measure']], chop: [['tele', 'prefix', 'far'], ['scope', 'root', 'look']], invent: [['photo', 'prefix', 'light'], ['port', 'root', 'carry'], ['er', 'suffix', 'a thing that does it']] }[type] || [];
    const box = document.createElement('div'); box.className = 'wp-inset';
    box.innerHTML = `${S.lean ? '' : '<div class="wp-inset__k">QUILL SHOWS YOU</div>'}<div>${esc(text || '')}</div>${ex.length ? `<div class="wp-inset__row">${ex.map(([p, z, m]) => `<div class="wp-type is-${z}"><b>${esc(p)}</b><i>${esc(m)}</i></div>`).join('<span class="wp-plus">+</span>')}</div>` : ''}`;
    S.view.appendChild(box);
    G.inset = box;
    kit.after(9000, () => { if (G.inset === box) hideHelp(); });
  }
  function hideHelp() { if (G.inset) { G.inset.remove(); G.inset = null; } arrowPin.show(false); }
  async function hintDoes() {
    const my = run, type = hintType(), item = G.item;
    await kit.after(500);
    if (my !== run) return;
    if (type === 'order' && item.answer) {
      const need = item.answer[G.stick.length] || item.answer[0];
      const k1 = PAD_KEYS.find((k) => G.drawers[k] === need);
      const z = zoneOf(need);
      const k2 = PAD_KEYS.find((k) => k !== k1 && (padInfo(k, pads) || {}).zone === z && G.drawers[k]);
      G.glowKeys = [k1, k2].filter(Boolean); renderDrawers();
    } else if (type === 'chop' && item.answer) {
      if (G.stick.length) clearStick();
      const k = PAD_KEYS.find((q) => G.drawers[q] === item.answer[0]);
      if (k) { stat.hop(1); onPad(k); }
    } else if (type === 'clue' && G.cards) {
      const i = [0, 1, 2].find((j) => j !== item.clue && !G.cards.tried.has(j) && j < G.cards.texts.length);
      if (i != null) { G.cards.tried.add(i); G.cards.els[i].classList.add('is-covered'); crackle(); }
    } else if (type === 'invent') {
      const k = PAD_KEYS.find((q) => (padInfo(q, pads) || {}).zone === 'root' && inventList(item, q, pads).length);
      if (k && !G.drawers[k]) onCycle(k);
    }
  }

  // ── REMIX: Word birth ──
  function savedWords() { try { const v = ctx.store.get(remixCfg.saveKey || 'myWords', []); return Array.isArray(v) ? v.filter((w) => w && w.word && Array.isArray(w.parts) && kidSafe(w.word)) : []; } catch (_) { return []; } }
  async function remixStart(my) {
    hud.title(`${qTitle} · Word birth`);
    G.phase = 'card';
    hidePassage(); closeSheet(); hideCards(); clearStick(false);
    S.hud.set('order', 'REMIX');
    const k = await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: 'Word birth', lines: S.lean ? ['Invent a word for a friend, or read theirs.'] : [remixCfg.ask || 'Invent a word for a friend.', { text: "Or pick A FRIEND'S WORD and chop a word your friend made.", small: true }],
      keys: [{ key: 'space', label: 'INVENT A WORD', primary: true }, { key: 'right', label: "A FRIEND'S WORD" }] });
    if (my !== run) return;
    if (k === 'right') return friendStart(my);
    G.remix = { item: Object.assign({}, inventItem, { type: 'invent', saveKey: remixCfg.saveKey }) };
    inventStart(my, true);
  }
  const FRAMES = [['MACHINE', 'a machine'], ['PERSON', 'a person'], ['PLACE', 'a place']];
  function framesFor(stick) {
    const ms = partMeanings(stick.filter((p) => zoneOf(p) !== 'suffix'), PARTS).join(' + ');
    return FRAMES.map(([, a]) => `${cap1(a)} that has to do with: ${ms}`);
  }
  function remixFrames(my, word, stick) {
    G.phase = 'frames';
    G.remix.word = word; G.remix.stick = stick;
    showOrder('WHAT DOES IT MEAN?', `Your word: <b>${esc(word.toUpperCase())}</b>. What kind of thing is it?`, `Your word: ${word}. What kind of thing is it?`);
    modelEl.innerHTML = `Its parts say: ${partMeanings(stick, PARTS).map((m) => `<b>${esc(m)}</b>`).join(' + ')}`;
    clearStick(false); for (const k of PAD_KEYS) G.drawers[k] = '';
    showCards(framesFor(stick), { kind: 'frame' });
    leanAsk(fill(GOAL.frames, { word: word.toUpperCase() }));
    say(S.lean ? 'You decide! Pick the meaning you want.' : 'You decide! Touch the pad under the meaning you want.', 'happy');
  }
  function pickFrame(my, i) {
    const R = G.remix;
    const words = savedWords().filter((w) => w.word !== R.word);
    const entry = { word: R.word, parts: R.stick, frame: i };
    words.push(entry);
    while (words.length > (remixCfg.maxSaved || 5)) words.shift();
    try { ctx.store.set(remixCfg.saveKey || 'myWords', words); } catch (_) { /* optional */ }
    G.cards.els[i].classList.add('is-right'); sfx.good();
    return remixDone(my, entry);
  }
  function friendStart(my) {
    const list = savedWords();
    const w = list[list.length - 1] || { word: 'subporter', parts: ['sub', 'port', 'er'].filter((p) => own(PARTS, p)), frame: 0 };
    if (w.parts.join('') !== w.word) { w.word = w.parts.join(''); }
    const byZone = { prefix: [], root: [], suffix: [] };
    for (const p of w.parts) byZone[zoneOf(p)].push(p);
    const pool2 = (z, n) => Object.keys(PARTS).filter((p) => zoneOf(p) === z && !w.parts.includes(p) && !PARTS[p].base).slice(0, n);
    const prefixes = byZone.prefix.concat(pool2('prefix', 2)).slice(0, 2);
    const roots = byZone.root.concat(pool2('root', 2)).slice(0, 2);
    const suffix = byZone.suffix[0] || pool2('suffix', 1)[0] || 'er';
    const item = { type: 'chop', friend: true, scored: false, word: w.word, answer: w.parts, drawers: { prefix: prefixes, root: roots, suffix }, meanings: framesFor(w.parts), meaning: w.frame || 0 };
    G.item = item; G.pulls = 0; G.offPulls = 0; G.rung = 0;
    G.phase = 'chop';
    showFriendWord(w.word);
    leanAsk(GOAL.friend);
    setDrawers(item);
    renderStick();
    say('Read the word. Which parts do you see? Touch them in reading order.', 'happy');
    void my;
  }
  async function remixDone(my, entry) {
    G.phase = 'done';
    hideCards();
    S.burst(new T.Vector3(PX - 3, DOCK_Y + 8, PZ + 1), { count: 60, up: 10 }); quill.hop(1.2); stat.hop(1);
    const saved = savedWords();
    if (!G.completed) { G.completed = true; ctx.progress(1, 'a word was born'); ctx.complete({ stars: 3, score: 1, data: { remix: true, myWords: saved } }); }
    const linesOut = entry ? [`${entry.word.toUpperCase()}: ${framesFor(entry.parts)[entry.frame]}.`, { text: 'Saved. A friend can chop it in "A friend\'s word".', small: true }] : ['You chopped your friend\'s word and read its parts.', { text: 'Now invent one back!', small: true }];
    await kit.cards.finish({ stars: 3, title: entry ? 'A word is born!' : 'Word read!', lines: linesOut.map((l) => (typeof l === 'string' ? l : l.text)) });
    if (my !== run || !alive) return;
    G.completed = false; G.remix = null;
    remixStart(my);
  }

  // ── input routing ──
  function canAct() { return alive && !S.cardOpen && !(kit.cards && kit.cards.open); }
  function onKey(key) {
    if (!canAct()) return;
    if (G.busy) { if (G.queue.length < 2) G.queue.push(key); return; }
    if (G.sheet && G.sheetDismiss) {
      if (kit.time - G.sheetAt < 0.5) return;
      const kind = G.sheetKind;
      if (kind === 'off' && G.sheet.querySelector('.wp-stamp')) flySheetToStatic(); else closeSheet();
      if (key === 'click') return;
    }
    const cardIdx = cardPads.indexOf(key);
    switch (G.phase) {
      case 'toy': case 'build': case 'chop':
        if (key === 'click') { G.dirty = false; return onPrint(); }
        if (PAD_KEYS.includes(key)) return touched(() => onPad(key));      // the finish nudge: the stick changed
        return;
      // (lean: a wrong key only nudges the NEXT key; the line already says "read it out loud")
      case 'sheet': if (key === 'click') return G.item && G.item.type === 'nameTag' ? nameTagNext() : sheetNext(); if (S.lean) S.notYet(key, { right: 'click', shout: false }); else say(lines.readIt, 'happy', 3); printGlow(true); return;
      case 'readIt': if (key === 'click') return readItNext(); if (S.lean) S.notYet(key, { right: 'click', shout: false }); else say(lines.readIt, 'happy', 3); return;
      case 'cards': case 'frames': if (cardIdx >= 0) return pickCard(cardIdx); sfx.play('bump'); return;
      case 'clue': if (cardIdx >= 0) return pickClue(cardIdx); sfx.play('bump'); return;
      case 'nameTag': if (key === 'click') return printNameTag(); return;
      case 'invent': case 'remixInvent': if (key === 'click') { G.dirty = false; return printInvent(); } if (PAD_KEYS.includes(key)) return touched(() => onCycle(key)); return;
      default: return;
    }
  }
  async function nameTagNext() {
    const my = run;
    closeSheet(); G.phase = 'after';
    await kit.after(500);
    if (my !== run) return;
    nextItem(my);
  }
  /** The finish nudge: only a pad press that really changed the stick (not a bumped, full or not-yet one) marks it changed. */
  function touched(fn) {
    const before = G.stick.slice();
    const r = fn();
    if (G.stick.length !== before.length || G.stick.some((p, i) => p !== before[i])) G.dirty = true;
    return r;
  }
  const offs = ['left', 'up', 'down', 'right', 'space', 'click'].map((k) => keys.on(k, () => onKey(k)));
  offs.push(keys.on('f', onHint));
  // finish nudge: a changed, non-empty stick of type waits for PRINT (never says whether the word is right);
  // not while a guided step still waits for a piece (PRINT is turned back then)
  const printWait = () => { const it = G.item || {}; return !(it.guided && it.script && (it.script[G.script] || {}).wait !== 'print'); };
  offs.push(S.rail.nudge('click', () => G.dirty && !G.busy && !G.sheet && G.stick.length > 0
    && (['build', 'chop'].includes(G.phase) ? printWait() : ['invent', 'remixInvent'].includes(G.phase))));

  // ── the beat: the focus bed's pulse lights the masts (the kit sets the music's layers by level; no home-made loop) ──
  const stopBeat = onMusicBeat((bar) => { if (!S.cardOpen && G.phase !== 'done') G.lightsBeat = bar ? 0.6 : 0.3; });

  // ── per frame ──
  S.onFrame((dt, t) => {
    readingHold(READ_PHASES.has(G.phase));
    // pieces: flights with an arc, squash on landing
    let n = 0, nn = 0;
    const drawRec = (r) => {
      if (r.f) {
        r.f.t += (dt * 1000) / r.f.ms;
        const u = Math.min(1, r.f.t), e = 1 - (1 - u) * (1 - u);
        r.x = r.f.x0 + (r.f.x1 - r.f.x0) * e; r.z = r.f.z0 + (r.f.z1 - r.f.z0) * e;
        r.y = r.f.y0 + (r.f.y1 - r.f.y0) * e + Math.sin(Math.PI * u) * r.f.arc;
        if (u >= 1) { r.f = null; const cb = r.onLand; r.onLand = null; r.sq = Math.max(r.sq, 0.3); if (cb) cb(); }
      }
      r.sv += (-160 * r.sq - 11 * r.sv) * dt; r.sq += r.sv * dt;
      if (!r.show) return;
      const q = Math.max(-0.4, Math.min(0.4, r.sq)) * (RM ? 0.3 : 1);
      const bob = r.key && !r.f && G.glowKeys && G.glowKeys.includes(r.key) && !RM ? Math.abs(Math.sin(t * 5)) * 0.35 : 0;
      pieceIns.set(n++, r.x, r.y + bob, r.z, r.w * (1 + q * 0.5), 1 - q, 1 + q * 0.4, 0, ZCOL[r.zone] || '#ffd21a');
      if (r.w === 1) nickIns.set(nn++, r.x, r.y + bob + 0.36 * (1 - q), r.z, 1, 1, 1);
    };
    for (const k of PAD_KEYS) drawRec(drawerRec[k]);
    for (const r of pool) if (r.busy || r.f) drawRec(r);
    pieceIns.count(n); pieceIns.commit(); nickIns.count(nn); nickIns.commit();
    // the press
    PR.sv += (-140 * PR.squash - 10 * PR.sv) * dt; PR.squash += PR.sv * dt;
    const pq = Math.max(-0.25, Math.min(0.25, PR.squash)) * (RM ? 0.3 : 1);
    PRESS.scale.set(1 + pq * 0.25, 1 - pq * 0.3, 1 + pq * 0.25);
    platen.position.y = 4.6 - PR.plat * 1.95;
    screw.position.y = 5.6 - PR.plat * 0.95; screw.scale.y = 1 + PR.plat * 1.9;
    leverPivot.rotation.z = -0.35 - PR.lev * 1.15 + (RM ? 0 : Math.sin(t * 2) * 0.03);
    sheet3d.position.set(0, 2.4 + PR.sheet * 1.2, 0.6 + PR.sheet * 3.2);
    PR.wheelV += (0.4 - PR.wheelV) * Math.min(1, dt * 1.5); PR.wheelA += PR.wheelV * dt * (RM ? 0.2 : 1);
    wheel.rotation.x = PR.wheelA;
    rollers.set(0, PX - 1.6, DOCK_Y + 2.55, PZ + 1.7, 1, 1, 1, 0, null, PR.wheelA, Math.PI / 2);
    rollers.set(1, PX + 1.6, DOCK_Y + 2.55, PZ + 1.7, 1, 1, 1, 0, null, -PR.wheelA, Math.PI / 2);
    rollers.count(2); rollers.commit();
    leverBall.scale.setScalar(1 + (printPill.inner.classList.contains('is-glow') && !RM ? 0.15 * Math.abs(Math.sin(t * 4)) : 0));
    // string lights, stars, water, boats, lighthouse
    G.lightsBeat = Math.max(0, (G.lightsBeat || 0) - dt * 2.5);
    let sN = 0;
    strings.forEach(([a, b, sag, N], si) => {
      for (let k = 1; k < N && sN < 70; k++) {
        const u = k / N, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u - Math.sin(Math.PI * u) * sag, z = a[2] + (b[2] - a[2]) * u;
        const tw = RM ? 1 : (k + si + Math.floor(t * 2)) % 4 ? 1 : 0.75;
        const s = tw + G.lightsBeat * 0.35;
        strBulbs.set(sN++, x, y - 0.2, z, s, s, s, 0, S.colors[(k + si) % 6]);
      }
    });
    strBulbs.count(sN); strBulbs.commit();
    starPos.forEach(([x, y, z, s, p], k) => stars.set(k, x, y, z, s * (RM ? 1 : 0.75 + 0.35 * Math.sin(t * 1.7 + p)), undefined, undefined, 0, k % 9 === 0 ? '#ffd21a' : '#ffffff'));
    stars.count(starPos.length); stars.commit();
    MOOR.forEach(([x, z, c], k) => { const y = 0.35 + (RM ? 0 : Math.sin(t * 1.2 + k * 1.7) * 0.15), rz = RM ? 0 : Math.sin(t + k) * 0.05;
      hulls.set(k, x, y, z, 1, 1, 1, 0, c, 0, rz); sails.set(k, x + 0.25 - rz * 2.4, y + 2.35, z, 1, 1, 0.14, 0, null, 0, rz); mastLights.set(k, x - 0.4 - rz * 4.5, y + 4.4, z, 1 + G.lightsBeat * 0.4, undefined, undefined, 0, ['#ffe566', '#ffd6d0', '#cdf5dc'][k % 3]); });
    hulls.count(MOOR.length); sails.count(MOOR.length); mastLights.count(MOOR.length); hulls.commit(); sails.commit(); mastLights.commit();
    beamPivot.rotation.y = RM ? 0.6 : t * 0.6;
    G.lhBlink = Math.max(0, (G.lhBlink || 0) - dt);
    lhLamp.scale.setScalar(G.lhBlink > 0 ? 1 + 0.6 * Math.abs(Math.sin(t * 6)) : 1);
    beam.visible = !(G.lhBlink > 0 && Math.sin(t * 6) < 0);
    // Static: the cape, idle hops between the drawers
    if (G.capeT > 0) { G.capeT -= dt; if (G.capeT <= 0) capeOff(); }
    if (cape.visible) { const p = stat.obj.position; cape.position.set(p.x - 0.1, p.y + 0.7, p.z - 0.4); cape.rotation.set(0.2, 0, RM ? 0 : Math.sin(t * 6) * 0.14); }
    if (!G.statBusy && !RM && !G.cards && G.phase !== 'card') {
      G.statIdle -= dt;
      if (G.statIdle <= 0) {
        G.statIdle = 3.5 + Math.random() * 3;
        const spots = S.lean ? [SHOME[0]] : [STAT_HOME[0], -5.4, 4.5, STAT_HOME[0]];
        const x = spots[(Math.random() * spots.length) | 0];
        G.statBusy = true; stat.hop(0.9, 380);
        kit.tween(stat.obj.position, { x }, 380, 'inOut').then(() => { G.statBusy = false; });
      }
    }
    // Quill: relaxes to happy; tilts at an out-of-order print; mouths along while a sheet is up
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) quill.setMood('happy'); }
    G.tilt = Math.max(0, (G.tilt || 0) - dt);
    quill.obj.material.rotation = G.tilt > 0 && !RM ? 0.18 * Math.min(1, G.tilt) : 0;
    if (G.mouthT > 0 && G.phase === 'sheet') { G.mouthT -= dt; const m = Math.floor(t * 3) % 2 ? 'happy' : 'surprised'; if (quill.mood !== m && G.mouthT > 0) quill.setMood(m); if (G.mouthT <= 0) quill.setMood('proud'); }
    // fit the DOM to the view: pill widths from the drawer spacing, card widths from the card spacing, PRINT inside
    const vwNow = S.view.clientWidth;
    if (vwNow !== G.fitW) {
      G.fitW = vwNow;
      const px = (x, y = DESK_TOP + 1, z = DESK_Z) => S.project([x, y, z]).x;
      const cpx = S.lean ? (x) => px(x, DESK_TOP + 0.3, DESK_Z + 1.7) : (x) => px(x, DESK_TOP + 2.3, DESK_Z + 0.35);
      const gap = Math.min(px(DX.up) - px(DX.left), px(DX.right) - px(DX.down));
      S.shell.style.setProperty('--pw', Math.round(Math.min(250, gap - 8)) + 'px');
      const cxs = S.lean ? [LEAN_CX.left, LEAN_CX.down, LEAN_CX.space] : [(DX.left + DX.up) / 2 - 0.4, DX.down, DX.space];
      S.shell.style.setProperty('--cw', Math.round(Math.min(292, cpx(cxs[1]) - cpx(cxs[0]) - 18, cpx(cxs[2]) - cpx(cxs[1]) - 18)) + 'px');
      S.shell.classList.toggle('is-narrow', gap < 150);
      S.shell.classList.toggle('is-tight', gap < 160);   // 1024×768 measures ~144
      S.shell.style.setProperty('--sw', Math.round(S.project(slotPos(1)).x - S.project(slotPos(0)).x - 6) + 'px');
    }
    { const r = printPill.el.getBoundingClientRect(), v = S.view.getBoundingClientRect(); const over = r.right - printOpts.offset[0] - (v.right - 10); printOpts.offset[0] = over > 0 ? -Math.round(over) : 0; }
    // The suffix pill may grow wider than the rest, but never onto the root pill beside it (playtest 12-19 #11: "-er" sat
    // on "phone" at 1366×768). Both pills are centered on their drawers: half the suffix + the root's half + a margin.
    { const at = (k) => S.project([DX[k], DESK_TOP + 1.25, DESK_Z + 0.35]).x;
      const xw = Math.max(120, Math.round(2 * (at('space') - at('right')) - typeEl.right.offsetWidth - 20));
      if (xw !== G.xw) { G.xw = xw; S.shell.style.setProperty('--xw', xw + 'px'); } }
    if (S.lean) { syncBar(); keepInView(qBalPin, qBal, 46, 'calc(100% - 46px)'); keepInView(sBalPin, sBal, -34, '34px'); besidePassage(qBalPin, qBal); besidePassage(sBalPin, sBal); }
    // toy timer + idle hint
    if (G.phase === 'toy') {
      G.toyT += dt / (kit.settings.timeScale || 1);
      // free play ends only once the last print has been seen (2.5 s of quiet after a press), never mid-print
      const quiet = !G.busy && (S.settled(2500) || G.toyT > 45);
      if (((G.toyT >= ((G.item && G.item.seconds) || 15) && G.toyPulls >= 4) || G.toyT >= 25) && quiet) { G.phase = 'card'; endToy(); }
    }
    if (['build', 'chop', 'clue', 'cards', 'invent'].includes(G.phase) && !G.busy && !isRemix) { G.idle += dt; if (G.idle > 25) { G.idle = 0; if (G.rung < 1) { G.rung = 1; G.rungAt = kit.time; G.itemHints++; hintPoint(); } } }
    // drain presses queued during a print
    if (!G.busy && G.queue.length && !S.cardOpen) { const k = G.queue.shift(); onKey(k); }
  });
  const fixed = S.blobs(2);
  fixed.set(0, PX, PZ, 4.2, DOCK_Y + 0.03); fixed.set(1, STICK.x, STICK.z, 4.6, DOCK_Y + 0.03); fixed.count(2); fixed.commit();

  // ── test hooks ──
  const hooks = {
    state() {
      const it = G.item || {};
      return {
        level: G.li + 1, item: G.k + 1, type: isRemix ? 'remix' : it.type || null, phase: G.phase, drawers: PAD_KEYS.map((k) => G.drawers[k] || ''), stick: G.stick.slice(),
        pulls: G.pulls, word: it.word || null, firstPulls: G.firstPulls, cluesNoHint: G.cluesNoHint, printed: G.printed, invention: G.invention, sheet: G.sheetKind,
        cards: G.cards ? G.cards.kind : null, busy: G.busy, completed: G.completed, card: S.cardKind || (kit.cards.open ? kit.cards.current : null), stats: S.stats(),
      };
    },
    get level() { return G.li + 1; },
    win() {
      run++; S.closeCard(); kit.cards.close(); closeSheet(); hideCards();
      G.firstPulls = totalScoredPrints(); G.cluesNoHint = clueCount; G.invention = G.invention || 'subporter';
      if (isRemix) { G.completed = false; return remixDone(run, null); }
      G.completed = false; G.li = levels.length - 1; finish();
    },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const press = async (k, wait = 140) => { await keys.press(k, 40); await kit.after(wait); };
      const keyOf = (part) => PAD_KEYS.find((k) => G.drawers[k] === part);
      const realWrongFor = (item) => { for (const w of printables(item, pads)) if (w !== item.word && own(DICT, w)) { const pk = picksFor(item, w, pads)[0]; if (pk) return pk.map((k) => G.drawers[k]); } return null; };
      const target = () => {
        const it = G.item;
        if (!it || !it.answer) return [];
        if (it.scored && !it.guided && !it.friend) {
          const lvKey = G.li;
          if (G.botOff[lvKey] == null) G.botOff[lvKey] = it;
          if (G.botOff[lvKey] === it) { if (G.pulls === 0) return it.answer.slice().reverse(); if (G.pulls === 1) return realWrongFor(it) || it.answer; }
        }
        return it.answer;
      };
      let toyI = 0;
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 220, 40); continue; }
        if (G.busy || G.queue.length) { await kit.after(80); continue; }
        if (G.sheet && G.sheetDismiss) { await kit.after(500); await press('click', 200); continue; }
        switch (G.phase) {
          case 'toy': {
            if (G.toyPulls >= 4) { await kit.after(200); continue; }
            if (G.stick.length < 2) { await press(['left', 'right', 'up', 'down', 'space'][toyI++ % 5], 200); continue; }
            await press('click', 500); continue;
          }
          case 'build': case 'chop': {
            const want = target();
            const ok = G.stick.every((p, i) => p === want[i]);
            if (!ok) { await press(G.stickPads[G.stickPads.length - 1], 200); continue; }
            if (G.stick.length < want.length) { const k = keyOf(want[G.stick.length]); if (!k) { await kit.after(100); continue; } await press(k, 220); continue; }
            await press('click', 500); continue;
          }
          case 'sheet': case 'readIt': await kit.after(400); await press('click', 400); continue;
          case 'cards': {
            const Cd = G.cards; if (!Cd) { await kit.after(80); continue; }
            let i = Cd.answer == null ? 0 : Cd.answer;
            if (G.item && G.item.type === 'clue' && !G.botMeaning[G.li]) { G.botMeaning[G.li] = true; i = (Cd.answer + 1) % Cd.texts.length; }
            await press(cardPads[i], 500); continue;
          }
          case 'frames': await press(cardPads[0], 500); continue;
          case 'clue': await kit.after(300); await press(cardPads[G.item.clue], 500); continue;
          case 'nameTag': await press('click', 500); continue;
          case 'invent': case 'remixInvent': {
            const want = { left: 'sub', right: 'port', space: 'er' };
            const alt = { left: 'tele', right: 'port', space: 'er' };
            const goal = PAD_KEYS.every((k) => !want[k] || inventList(G.item, k, pads).includes(want[k])) ? want : alt;
            const k = PAD_KEYS.find((q) => (G.drawers[q] || '') !== (goal[q] || ''));
            if (k) { await press(k, 160); continue; }
            await press('click', 600); continue;
          }
          default: await kit.after(100);
        }
      }
      return G.completed;
    },
  };
  window.__game = hooks;
  start();

  return {
    destroy() {
      readingHold(false); alive = false; run++;
      stopBeat(); V.destroy();
      for (const off of offs) { try { off(); } catch (_) { /* gone */ } }
      try { sfx.stopSpeech && sfx.stopSpeech(); } catch (_) { /* no speech */ }
      orderEl.remove(); qb.remove(); hidePassage(); closeSheet(); hideHelp();
      if (kit.el) kit.el.classList.remove('wp-on');
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() {}, resume() {},
  };
}

// ─────────────────────────────────────────── gag pictures (canvas, no words) ───────────────────────────────────────────
/** A funny picture of what a real word means: the root's object with googly eyes, plus a gag for its prefix and suffix. */
function drawGag(g, W, H, stick, parts) {
  const zone = (p) => (parts && parts[p] ? parts[p].zone : 'root');
  const pre = stick.find((p) => zone(p) === 'prefix'), root = stick.find((p) => zone(p) === 'root'), suf = stick.find((p) => zone(p) === 'suffix');
  g.fillStyle = '#fff8f6'; g.fillRect(0, 0, W, H);
  g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = 7; g.strokeStyle = INK;
  const cx = W * 0.42, cy = H * 0.56, s = H * 0.3;
  const blob = (x, y, rx, ry, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); g.stroke(); };
  const rect = (x, y, w, h, col, r = 10) => { g.fillStyle = col; g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); g.stroke(); };
  // prefix gags behind the object
  if (pre === 'photo') { g.fillStyle = '#ffd21a'; for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; g.beginPath(); g.moveTo(W * 0.84, H * 0.2); g.lineTo(W * 0.84 + Math.cos(a) * 46, H * 0.2 + Math.sin(a) * 46); g.stroke(); } blob(W * 0.84, H * 0.2, 26, 26, '#ffd21a'); }
  if (pre === 'tele') { g.setLineDash([6, 12]); g.beginPath(); g.moveTo(cx + s, cy - s * 0.3); g.lineTo(W * 0.92, H * 0.15); g.stroke(); g.setLineDash([]); star(g, W * 0.9, H * 0.14, 14); }
  if (pre === 'sub') { g.strokeStyle = '#1a9fd6'; g.beginPath(); for (let x = 0; x <= W; x += 10) g.lineTo(x, H * 0.22 + Math.sin(x / 18) * 8); g.stroke(); g.strokeStyle = INK; }
  if (pre === 're') { g.beginPath(); g.arc(cx, cy, s * 1.45, -2.6, 1.9); g.stroke(); g.beginPath(); g.moveTo(cx + Math.cos(1.9) * s * 1.45 - 14, cy + Math.sin(1.9) * s * 1.45); g.lineTo(cx + Math.cos(1.9) * s * 1.45, cy + Math.sin(1.9) * s * 1.45); g.lineTo(cx + Math.cos(1.9) * s * 1.45 + 4, cy + Math.sin(1.9) * s * 1.45 - 14); g.stroke(); }
  if (pre === 'mis') { g.strokeStyle = '#ff6a13'; for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = 20; x < 110; x += 8) g.lineTo(x, 30 + k * 18 + Math.sin(x / 6) * 5); g.stroke(); } g.strokeStyle = INK; }
  // the root's object
  const sz = pre === 'micro' ? 0.7 : 1;
  const ox = pre === 'micro' ? cx - s * 0.7 : cx, oy = cy;
  const S2 = s * sz;
  switch (root) {
    case 'scope': g.save(); g.translate(ox, oy); g.rotate(pre === 'micro' ? -1.2 : -0.35); rect(-S2 * 1.3, -S2 * 0.32, S2 * 2.6, S2 * 0.64, '#39c8ff', 12); rect(S2 * 1.1, -S2 * 0.45, S2 * 0.5, S2 * 0.9, '#35dc8a', 8); g.restore(); break;
    case 'phone': if (pre === 'micro') { g.save(); g.translate(ox + S2 * 0.4, oy); g.rotate(-0.5); rect(-S2 * 0.18, S2 * 0.2, S2 * 0.36, S2 * 1.4, '#5f5f6b', 8); blob(0, -S2 * 0.15, S2 * 0.62, S2 * 0.62, '#c5c9ce'); g.restore(); break; }
      rect(ox - S2 * 1.2, oy - S2 * 0.35, S2 * 2.4, S2 * 0.7, '#e8112d', 20); blob(ox - S2 * 1.1, oy + S2 * 0.2, S2 * 0.42, S2 * 0.3, '#e8112d'); blob(ox + S2 * 1.1, oy + S2 * 0.2, S2 * 0.42, S2 * 0.3, '#e8112d'); break;
    case 'graph': g.save(); g.translate(ox, oy); g.rotate(0.6); rect(-S2 * 0.25, -S2 * 1.2, S2 * 0.5, S2 * 2.0, '#ffd21a', 6); rect(-S2 * 0.25, -S2 * 1.5, S2 * 0.5, S2 * 0.35, '#ff5068', 6); g.fillStyle = '#e0a067'; g.beginPath(); g.moveTo(-S2 * 0.25, S2 * 0.8); g.lineTo(S2 * 0.25, S2 * 0.8); g.lineTo(0, S2 * 1.3); g.closePath(); g.fill(); g.stroke(); g.restore();
      g.beginPath(); for (let x = 0; x < 80; x += 6) g.lineTo(ox - 60 + x, oy + S2 * 1.25 + Math.sin(x / 5) * 8); g.stroke(); break;
    case 'meter': rect(ox - S2 * 1.5, oy - S2 * 0.3, S2 * 3, S2 * 0.6, '#ffd21a', 6); for (let k = 1; k < 10; k++) { g.beginPath(); g.moveTo(ox - S2 * 1.5 + k * S2 * 0.3, oy - S2 * 0.3); g.lineTo(ox - S2 * 1.5 + k * S2 * 0.3, oy - S2 * (k % 2 ? 0.1 : 0)); g.stroke(); } break;
    case 'port': rect(ox - S2 * 1.1, oy - S2 * 0.7, S2 * 2.2, S2 * 1.4, '#d94a00', 14); g.beginPath(); g.arc(ox, oy - S2 * 0.7, S2 * 0.4, Math.PI, 0); g.stroke(); break;
    case 'marine': g.strokeStyle = '#1a9fd6'; g.beginPath(); for (let x = 0; x <= W; x += 10) g.lineTo(x, oy + S2 * 0.9 + Math.sin(x / 15) * 8); g.stroke(); g.strokeStyle = INK; blob(ox, oy, S2 * 1.3, S2 * 0.6, '#ffd21a'); rect(ox - S2 * 0.15, oy - S2 * 1.1, S2 * 0.3, S2 * 0.55, '#ffd21a', 4); break;
    case 'print': rect(ox - S2 * 0.9, oy - S2 * 1.1, S2 * 1.8, S2 * 2.2, '#ffffff', 6); g.lineWidth = 5; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(ox - S2 * 0.6, oy + S2 * (0.2 + k * 0.3)); g.lineTo(ox + S2 * 0.6, oy + S2 * (0.2 + k * 0.3)); g.stroke(); } g.lineWidth = 7; break;
    case 'plug': rect(ox - S2 * 0.8, oy - S2 * 0.6, S2 * 1.6, S2 * 1.2, '#c5c9ce', 12); g.beginPath(); g.moveTo(ox - S2 * 0.35, oy - S2 * 0.6); g.lineTo(ox - S2 * 0.35, oy - S2 * 1.1); g.moveTo(ox + S2 * 0.35, oy - S2 * 0.6); g.lineTo(ox + S2 * 0.35, oy - S2 * 1.1); g.stroke(); g.beginPath(); g.moveTo(ox, oy + S2 * 0.6); g.quadraticCurveTo(ox, oy + S2 * 1.3, ox + S2 * 1.4, oy + S2 * 1.1); g.stroke(); break;
    case 'lock': g.beginPath(); g.arc(ox, oy - S2 * 0.4, S2 * 0.55, Math.PI, 0); g.stroke(); rect(ox - S2 * 0.85, oy - S2 * 0.4, S2 * 1.7, S2 * 1.3, '#ffd21a', 10); break;
    case 'play': blob(ox, oy, S2, S2, '#ff5068'); g.beginPath(); g.moveTo(ox - S2, oy); g.quadraticCurveTo(ox, oy - S2 * 0.5, ox + S2, oy); g.stroke(); break;
    default: star(g, ox, oy, S2);
  }
  // googly eyes + a big smile on the object (that is the joke)
  const ey = root === 'graph' ? oy - S2 * 0.4 : oy - S2 * 0.05;
  for (const dx of [-0.32, 0.32]) { blob(ox + dx * S2, ey, S2 * 0.24, S2 * 0.24, '#ffffff'); g.fillStyle = INK; g.beginPath(); g.arc(ox + dx * S2 + S2 * 0.08, ey + S2 * 0.06, S2 * 0.1, 0, 7); g.fill(); }
  g.beginPath(); g.arc(ox, ey + S2 * 0.18, S2 * 0.28, 0.2, Math.PI - 0.2); g.stroke();
  if (pre === 'micro') {
    // a flea the size of a dog
    const fx = W * 0.72, fy = H * 0.55;
    g.lineWidth = 5; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(fx - 20 + k * 20, fy + 20); g.lineTo(fx - 34 + k * 26, fy + 58); g.stroke(); }
    g.lineWidth = 7; blob(fx, fy, 50, 34, '#a0663d'); blob(fx + 46, fy - 16, 20, 18, '#a0663d');
    g.fillStyle = '#fff'; g.beginPath(); g.arc(fx + 52, fy - 20, 7, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(fx + 54, fy - 19, 3.5, 0, 7); g.fill();
  }
  if (pre === 'auto') { blob(W * 0.8, H * 0.32, 22, 22, '#ffe3c2'); g.beginPath(); g.arc(W * 0.8, H * 0.35, 9, 0.2, Math.PI - 0.2); g.stroke(); g.beginPath(); g.moveTo(W * 0.78, H * 0.55); g.lineTo(W * 0.7, H * 0.68); g.stroke(); }
  if (pre === 'un') { g.strokeStyle = '#e8112d'; g.lineWidth = 9; for (const a of [0.5, -0.5]) { g.beginPath(); g.moveTo(W * 0.8 - 20, H * 0.3 - a * 40); g.lineTo(W * 0.8 + 20, H * 0.3 + a * 40); g.stroke(); } g.strokeStyle = INK; g.lineWidth = 7; }
  if (suf === 'er') { const px = W * 0.86, py = H * 0.66; blob(px, py - 34, 14, 14, '#ffe3c2'); g.beginPath(); g.moveTo(px, py - 20); g.lineTo(px, py + 16); g.moveTo(px - 16, py - 6); g.lineTo(px + 16, py - 10); g.moveTo(px, py + 16); g.lineTo(px - 12, py + 38); g.moveTo(px, py + 16); g.lineTo(px + 12, py + 38); g.stroke(); }
  if (suf === 'able') { g.strokeStyle = '#5fae12'; g.lineWidth = 11; g.beginPath(); g.moveTo(W * 0.76, H * 0.78); g.lineTo(W * 0.82, H * 0.88); g.lineTo(W * 0.94, H * 0.66); g.stroke(); g.strokeStyle = INK; g.lineWidth = 7; }
}
function star(g, x, y, r) {
  g.fillStyle = '#ffd21a'; g.beginPath();
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill(); g.stroke();
}
