// MAKEY MAKEY WORLD — play/games/evidence-beam.js  ·  "Evidence Beam" (ela-06, RI.4.1 + RI.4.2 + RI.4.5)
// Spec: docs/curriculum/games/evidence-beam.md. Content: web/data/quests/ela-06.json → play.config (both texts too).
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js, in the clip
// palette of docs/design/08 §5 (daylight, ink outlines, banana ELA bezel, no navy).
//
// The model (spec §1): Story Harbor from the lamp room. The toy lighthouse stands on its rock at the left; across the
// middle Keeper Wren's FILE is posted on the white harbor wall, one numbered sentence per line, one paragraph at a
// time. Claim boats wait in the fog with a claim on the sail. BACK and NEXT sweep the beam from sentence to sentence
// (a flat banana wedge from the lamp to the lit line); the LAMP locks it. Lock the sentence that says the same idea
// as the claim and the boat rides the beam home and the sentence is stamped PROOF. Lock a sentence that is only true
// and the boat bonks a buoy and paddles back out with a seagull on its sail; then the words that match glow in the
// claim and in the sentence, and Wren asks: does this sentence say that? Past the last sentence sits the dark NO
// PROOF buoy, for the claims the file never says. Later: signal words and how a paragraph is built, word crates for
// a ten-word gist, two beams for an inference, and filing the second text with a summary for Quill's show.
//
// Play length (spec §5: 26 items is tight for an 18-minute play beat). By default the game plays 21 of the 26 config
// items (TRIM below drops one repeat per level: the chart claim in level 1, the flash-pattern decoy claim in level 2,
// the "because" signal in level 3, the second gist in level 4 and the one-sentence inference in level 5; every tool
// is still met, all three NO PROOF bottles stay). ?all=1 plays every item. The star threshold ("12 of 16 beams")
// scales to the beams actually played.
//
// Pure, DOM-free functions are exported for Node tests: sentences, stops, step, judgeLock, judgeSignal, gistOf,
// judgeGist, orderOk, starsFor, matchWords, stem, selfTest
//   node -e "import('./web/play/games/evidence-beam.js').then(m=>console.log(m.selfTest(require('./web/data/quests/ela-06.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';
import { portrait } from '../../shared/cast.js';

export const meta = {
  id: 'evidence-beam', title: 'Evidence Beam', pathway: 'ela',
  controls: ['left', 'right', 'space'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure logic ───────────────────────────────────────────
export const NONE = 'none';
const wordsIn = (s) => String(s == null ? '' : s).split(/\s+/).filter(Boolean).length;
/** The flat, numbered sentence list of a text: [{ n, t, p (paragraph, 1-based), signal, shiny, structure }]. */
export function sentences(text) {
  const out = [];
  ((text && text.paragraphs) || []).forEach((p, pi) => (p.sentences || []).forEach((s) => out.push({ n: s.n, t: s.t, p: pi + 1, signal: s.signal || null, shiny: !!s.shiny, structure: p.structure })));
  return out;
}
/** The beam's stops in order: the sentences of the shown paragraphs (all when `shown` is empty), then NO PROOF. */
export function stops(text, shown, withNone = true) {
  const list = sentences(text).filter((s) => !shown || !shown.length || shown.includes(s.p)).map((s) => s.n);
  if (withNone) list.push(NONE);
  return list;
}
/** One BACK (-1) or NEXT (+1). The beam does not wrap: at an end it stays (the caller bumps). */
export function step(beam, dir, list) {
  const i = list.indexOf(beam);
  if (i < 0) return list[0];
  return list[Math.max(0, Math.min(list.length - 1, i + dir))];
}
/** Judge the newest lock (the last of `locked`). `sents` (sentences(text)) tells notThere from trueNotProof. */
export function judgeLock(item, locked, sents) {
  const last = locked[locked.length - 1];
  if (item.type === 'noProof') return last === NONE ? 'noProofRight' : 'shouldBeNoProof';
  if (last === NONE) return 'noProofWrong';
  if (item.mainIdeaSentence != null && last === item.mainIdeaSentence) return 'isMainIdea';
  const need = item.need || 1;
  const pool = item.acceptAll || item.acceptAny || item.accept || [];
  if (pool.includes(last)) {
    if (need < 2) return 'proof';
    const done = item.acceptAll ? item.acceptAll.every((n) => locked.includes(n)) : new Set(locked.filter((n) => pool.includes(n))).size >= need;
    return done ? 'proofTwo' : 'oneMore';
  }
  if ((item.decoys || []).includes(last)) return 'decoy';
  if (sents && pool.length) {
    const pOf = (n) => (sents.find((s) => s.n === n) || {}).p;
    if (!pool.some((n) => pOf(n) === pOf(last))) return 'notThere';
  }
  return 'trueNotProof';
}
export const judgeSignal = (item, n) => (n !== NONE && (item.accept || []).includes(n) ? 'signalRight' : 'signalWrong');
/** kept: one boolean per tile. → { text, words, holes (tile indexes), extras (tile indexes) } */
export function gistOf(tiles, kept) {
  const k = tiles.filter((t, i) => kept[i]);
  let text = k.map((t) => t.t).join(' ');
  if (text) text = text[0].toUpperCase() + text.slice(1) + '.';
  return {
    text, words: k.reduce((a, t) => a + wordsIn(t.t), 0),
    holes: tiles.map((t, i) => (t.keep && !kept[i] ? i : -1)).filter((i) => i >= 0),
    extras: tiles.map((t, i) => (!t.keep && kept[i] ? i : -1)).filter((i) => i >= 0),
  };
}
export function judgeGist(item, kept) {
  const g = gistOf(item.tiles, kept);
  if (g.words > (item.maxWords || 10)) return 'gistOver';
  if (g.holes.length) return 'gistHole';
  return g.extras.length ? 'gistOver' : 'gistRight';
}
export const orderOk = (item, picks) => Array.isArray(picks) && picks.length === item.answerOrder.length && picks.every((x, k) => x === item.answerOrder[k]);
const firstNum = (s, d) => { const m = /\d+/.exec(String(s == null ? '' : s)); return m ? Number(m[0]) : d; };
/** Stars (config.stars): 1 = every file proved; 2 = 12 of 16 beams right on the first lock (scaled to the beams
 *  played); 3 = also every NO PROOF claim caught with no hint. */
export function starsFor(s = {}, cfg = {}) {
  const full = s.beamsFull || 16;
  const need2 = Math.max(1, Math.ceil((firstNum(cfg.two, 12) / full) * (s.beams || full)));
  if ((s.firstLocks || 0) < need2) return 1;
  return (s.noProofCaught || 0) >= (s.noProofSlots == null ? 3 : s.noProofSlots) ? 3 : 2;
}
// "The match" (spec §6.5): words and ideas that say the same thing glow in the claim and in the sentence.
const STOPW = new Set('a an the and or of to in on at by for from with is was were be been are it its this that as so do does did had has have could can would will their his her they he she one each every all very more than into up out who what about then now not no only most many our own just like'.split(' '));
const KEEP_S = new Set(['news', 'glass', 'was', 'is', 'this', 'always', 'across', 'its', 'his', 'gas', 'bus']);
export function stem(w) {
  let s = String(w).toLowerCase().replace(/[’']s$/, '').replace(/[^a-z0-9]/g, '');
  if (KEEP_S.has(s)) return s;
  if (s.length > 5 && s.endsWith('ing')) s = s.slice(0, -3);
  else if (s.length > 4 && s.endsWith('ied')) s = s.slice(0, -3) + 'y';
  else if (s.length > 4 && s.endsWith('ed')) s = s.slice(0, -2);
  else if (/(sh|ch|x)es$/.test(s)) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith('s') && !s.endsWith('ss')) s = s.slice(0, -1);
  return s;
}
const IDEAS = [
  ['far', 'away', 'mile', 'twenty', 'reach', 'farther', 'distance'], ['see', 'seen', 'saw'], ['hidden', 'hid', 'hide'],
  ['dark', 'night'], ['fire', 'flame', 'dim', 'enough'], ['where', 'shore', 'near'], ['glass', 'len', 'lens'],
  ['pull', 'together', 'bent', 'bend', 'scatter'], ['flash', 'pattern', 'differ', 'different', 'same', 'way', 'another'],
  ['telegraph', 'click', 'code', 'dot', 'dash', 'learn', 'train', 'worker'], ['telephone', 'talk', 'voice', 'spoke', 'heard'],
  ['easier', 'easy', 'anyone'], ['radio', 'air', 'signal'], ['wire', 'needed'], ['slow', 'slowly', 'horse', 'fast', 'faster', 'once'],
  ['news', 'message', 'letter', 'travel'], ['chart'], ['rock'], ['sailor'], ['fresnel', 'augustin'], ['morse', 'samuel'], ['place', 'sea', 'ship'],
];
const ideaOf = (st) => { for (let i = 0; i < IDEAS.length; i++) if (IDEAS[i].includes(st)) return 'i' + i; return st; };
const contentWords = (s) => String(s || '').split(/\s+/).map((w, i) => ({ i, st: stem(w) })).filter((x) => x.st && !STOPW.has(x.st) && !/^\d+$/.test(x.st));
/** → { a: Set of claim word indexes, b: Set of sentence word indexes } that share an idea. */
export function matchWords(claim, sentence) {
  const A = contentWords(claim), B = contentWords(sentence);
  const ia = new Set(A.map((x) => ideaOf(x.st))), ib = new Set(B.map((x) => ideaOf(x.st)));
  return { a: new Set(A.filter((x) => ib.has(ideaOf(x.st))).map((x) => x.i)), b: new Set(B.filter((x) => ia.has(ideaOf(x.st))).map((x) => x.i)) };
}
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
const shares4 = (a, b) => { const x = norm(a), y = ' ' + norm(b).join(' ') + ' '; for (let i = 0; i + 4 <= x.length; i++) if (y.includes(' ' + x.slice(i, i + 4).join(' ') + ' ')) return true; return false; };
export function fill(s, o) { return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m)); }

// Built-in lines (scanned by selfTest for "wrong", like the config).
const LINES = {
  toyGo: 'A lighthouse beam! Tap NEXT and BACK to sweep it. Tap the LAMP pad.',
  toyRead: 'Now read the whole file out loud. Light up every sentence.',
  toyWren: 'Every file up here is true. I checked. Try the beam!',
  toyWren2: 'Take turns: one sentence each, out loud. The beam waits for you.',
  readNew: 'A new file part! Take turns: one sentence each, out loud.',
  readDone: 'Every sentence read! Here it comes.',
  readFirst: 'Read first! Light up every sentence. Then you can lock.',
  claimGo: ['Read the claim out loud. Sweep the beam. Lock the sentence that proves it.', 'Which sentence says so? Sweep, read, lock.', 'Read the claim, then each lit sentence. The same idea? Lock it!'],
  bottleGo: 'Is there proof in the file? Lock it, or point the beam at NO PROOF.',
  twoGo: 'This claim needs two beams: two sentences that prove it together.',
  guidedLamp: 'Does the lit sentence say the same idea? Keep sweeping.',
  wrenAsk: 'What does the claim say? Does this sentence say that?',
  scratch: 'The bottle bobs over, reads the sentence and wobbles: hmm?',
  cough: 'The dark buoy coughs up a sentence like a fish!',
  unlocked: 'Beam unlocked.',
  signalAsk: 'Now say it out loud: what job does that word do?',
  gistGo: 'Keep who or what, and the big point. Toss the rest.',
  gistRound: 'The kept crates come round again. Toss one small detail.',
  gistBack: 'The tossed crates float back. Keep the one the gist needs.',
  recorder: 'RECORDER: copy the gist onto the passage sheet.',
  mainOff: 'Open circuit! Which choice covers the whole file, not just one part?',
  supportOff: 'Open circuit! Does that detail hold up the main idea?',
  spicyOff: 'Open circuit! Read the signal words in each file again.',
  sumGo: 'Lock the card that comes first in the file. Then second, then third.',
  filed: 'FILED! Quill reads the summary on air.',
  remixAsk: 'Say a claim about the file. Your partner locks the proof.',
  remixJudge: 'Claim maker: is that the proof you meant? Tap YES or NOT IT.',
  remixTalk: 'Talk it over: what does your claim say? Sweep again.',
  remixYes: 'Proved! Now say why, out loud.',
  hintWait: 'Wait for it…',
  allYours: 'This one is all yours!',
};
// Lean (?ui=lean, docs/design/11 + 12): the ONE instruction line says the goal, never the keys (the key bar does).
const GOAL = {
  toy: 'Sweep the beam. Tap the LAMP to lock a sentence.',   // the key (and the foil pad) is the LAMP
  read: 'Read every sentence out loud.',
  prove: 'Prove it: ', noProof: 'Is there proof? ', two: 'Find two proofs: ',
  gist: 'Keep or toss words for a ten-word gist.',
  summary: 'Tap the LAMP on each gist, in the file\'s order.',
  remix: 'Say a claim. Your partner finds proof.',
  judge: 'Is that the proof you meant?',
};
// Lean balloons: a line over 12 words gets a short twin here (leanLine); a full bot run must leave window.__leanLong empty.
const LEAN_SAY = {   // lean: the instruction line already says "Read every sentence out loud." (one place)
  'A new file part! Take turns: one sentence each, out loud.': 'A new file part! Take turns.',
  'Take turns: one sentence each, out loud. The beam waits for you.': 'Take turns. The beam waits for you.',
};
const TRIM = { 1: [4], 2: [1], 3: [1], 4: [1], 5: [0] };   // level id → item indexes (0-based) skipped by default

/** Node self-test of the pure functions and the quest content (spec §11). Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  const C = config || {};
  // pure functions
  const tx = { paragraphs: [{ structure: 'time', sentences: [{ n: 1, t: 'One a.' }, { n: 2, t: 'Two b.', signal: 'Two' }] }, { structure: 'cause', sentences: [{ n: 3, t: 'Three c.' }] }] };
  eq(stops(tx, null), [1, 2, 3, NONE], 'stops'); eq(stops(tx, [2], false), [3], 'stops shown');
  eq([step(1, -1, [1, 2, NONE]), step(2, 1, [1, 2, NONE]), step(NONE, 1, [1, 2, NONE])], [1, NONE, NONE], 'step');
  const sx = sentences(tx);
  eq([judgeLock({ type: 'prove', accept: [2] }, [2], sx), judgeLock({ type: 'prove', accept: [2], decoys: [1] }, [1], sx), judgeLock({ type: 'prove', accept: [2] }, [3], sx),
    judgeLock({ type: 'prove', accept: [2] }, [1], sx), judgeLock({ type: 'prove', accept: [2] }, [NONE], sx), judgeLock({ type: 'noProof' }, [NONE], sx), judgeLock({ type: 'noProof' }, [1], sx)],
  ['proof', 'decoy', 'notThere', 'trueNotProof', 'noProofWrong', 'noProofRight', 'shouldBeNoProof'], 'judgeLock');
  eq([judgeLock({ type: 'prove', need: 2, acceptAll: [1, 3] }, [1], sx), judgeLock({ type: 'prove', need: 2, acceptAll: [1, 3] }, [1, 3], sx),
    judgeLock({ type: 'prove', need: 2, acceptAny: [1, 2, 3], mainIdeaSentence: 9 }, [9], sx), judgeLock({ type: 'prove', need: 2, acceptAny: [1, 2, 3] }, [3, 1], sx)],
  ['oneMore', 'proofTwo', 'isMainIdea', 'proofTwo'], 'judgeLock two beams');
  eq([judgeSignal({ accept: [2] }, 2), judgeSignal({ accept: [2] }, 1), judgeSignal({ accept: [2] }, NONE)], ['signalRight', 'signalWrong', 'signalWrong'], 'judgeSignal');
  const gt = { maxWords: 4, tiles: [{ t: 'big dog', keep: true }, { t: 'a red one', keep: false }, { t: 'ran home', keep: true }] };
  eq(gistOf(gt.tiles, [true, false, true]), { text: 'Big dog ran home.', words: 4, holes: [], extras: [] }, 'gistOf');
  eq([judgeGist(gt, [true, false, true]), judgeGist(gt, [true, true, true]), judgeGist(gt, [true, false, false])], ['gistRight', 'gistOver', 'gistHole'], 'judgeGist');
  eq([orderOk({ answerOrder: [1, 2, 0] }, [1, 2, 0]), orderOk({ answerOrder: [1, 2, 0] }, [0, 1, 2])], [true, false], 'orderOk');
  const st = C.stars || {};
  eq([starsFor({ firstLocks: 11, beams: 16, noProofCaught: 3 }, st), starsFor({ firstLocks: 12, beams: 16, noProofCaught: 2 }, st), starsFor({ firstLocks: 9, beams: 12, noProofCaught: 3 }, st)], [1, 2, 3], 'starsFor');
  const m = matchWords("Fresnel's beam could be seen from very far away.", 'Because the beam was so strong, sailors could see it from more than twenty miles away.');
  if (!m.a.size || !m.b.size) f.push('matchWords finds nothing in the model pair');
  // content
  const texts = C.texts || {};
  const S = {};
  for (const [key, t] of Object.entries(texts)) {
    const ss = sentences(t); S[key] = ss;
    ss.forEach((s, i) => { if (s.n !== i + 1) f.push(`${key}: sentence ${i + 1} is numbered ${s.n}`); if (wordsIn(s.t) > 22) f.push(`${key} ${s.n}: over 22 words`); if (s.signal && !s.t.includes(s.signal)) f.push(`${key} ${s.n}: signal "${s.signal}" is not in the sentence`); });
    const w = ss.reduce((a, s) => a + wordsIn(s.t), 0);
    if (w < 150 || w > 250) f.push(`${key}: ${w} words, want 150–250`);
    if (t.words != null && w !== t.words) f.push(`${key}: counts ${w} words, config says ${t.words}`);
  }
  const structIds = (C.structures || []).map((x) => x.id);
  let noProofs = 0;
  const scan = (x, path) => {
    if (typeof x === 'string') { if (/\bwrong\b/i.test(x)) f.push(`"wrong" in ${path}`); return; }
    if (Array.isArray(x)) x.forEach((v, k) => scan(v, `${path}[${k}]`));
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) scan(v, `${path}.${k}`);
  };
  for (const lv of C.levels || []) {
    const answers = [];
    for (const it of lv.items || []) {
      const id = `level ${lv.id} ${it.type} "${String(it.claim || it.ask || it.prompt || '').slice(0, 30)}"`;
      const ss = S[it.text] || [];
      const has = (n) => ss.some((s) => s.n === n);
      for (const k of ['accept', 'acceptAll', 'acceptAny', 'decoys']) for (const n of it[k] || []) if (!has(n)) f.push(`${id}: ${k} ${n} is not in ${it.text}`);
      const ok = (it.accept || []).concat(it.acceptAll || [], it.acceptAny || []);
      for (const n of it.decoys || []) {
        if (ok.includes(n)) f.push(`${id}: decoy ${n} is also accepted`);
        const say = (it.decoySay || {})[n];
        if (!say || !/^True/.test(say)) f.push(`${id}: decoy ${n} needs a decoySay line that starts "True"`);
      }
      if (it.mainIdeaSentence != null && ok.includes(it.mainIdeaSentence)) f.push(`${id}: mainIdeaSentence is in an accept list`);
      if (it.claim && ss.some((s) => shares4(it.claim, s.t))) f.push(`${id}: the claim copies four words in a row from the text`);
      if (it.type === 'noProof') { noProofs++; if (ok.length) f.push(`${id}: a NO PROOF claim has an accept list`); }
      if (it.type === 'signal') {
        for (const n of it.accept || []) { const s = ss.find((x) => x.n === n); if (!s || !s.signal) f.push(`${id}: accepted ${n} has no signal word`); }
        const para = (texts[it.text].paragraphs || [])[(it.paragraph || 1) - 1] || {};
        if (it.card) { answers.push(it.card.answer); if (structIds[it.card.answer] !== para.structure) f.push(`${id}: card answer is not the paragraph's structure (${para.structure})`); }
      }
      if (it.type === 'structure' && !it.spicy) { if (structIds[it.answer] !== (texts[it.text] || {}).structure) f.push(`${id}: answer is not the text's structure`); }
      if (it.type === 'gist') {
        const g = gistOf(it.tiles, it.tiles.map((x) => x.keep));
        if (g.text !== it.gist) f.push(`${id}: kept tiles make "${g.text}", config gist "${it.gist}"`);
        if (g.words > it.maxWords) f.push(`${id}: the gist is ${g.words} words, max ${it.maxWords}`);
        for (const t of it.tiles) if (!t.keep && g.words + wordsIn(t.t) <= it.maxWords) f.push(`${id}: keeping "${t.t}" would still fit`);
      }
      if (it.type === 'mainIdea') {
        const pick = norm(it.choices[it.answer]).join(' ');
        if (ss.some((s) => (s.n === 1 || s.shiny) && norm(s.t).join(' ') === pick)) f.push(`${id}: the main idea answer is sentence 1 or a shiny sentence`);
      }
      if (it.type === 'summary') {
        const pos = it.cards.map((c) => { const cw = new Set(contentWords(c).map((x) => x.st)); let best = 0, at = 99; ss.forEach((s) => { const k = contentWords(s.t).filter((x) => cw.has(x.st)).length; if (k > best) { best = k; at = s.n; } }); return at; });
        const ord = it.answerOrder.map((k) => pos[k]);
        if (!ord.every((v, k) => !k || v > ord[k - 1])) f.push(`${id}: answerOrder does not follow the text (${ord.join(', ')})`);
      }
      const ch = it.choices || (it.card && it.card.choices);
      const an = it.choices ? it.answer : it.card ? it.card.answer : null;
      if (ch) { if (!(an >= 0 && an < ch.length)) f.push(`${id}: answer index ${an} out of range`); if (it.choices && it.type !== 'signal') answers.push(an); }
    }
    if (answers.length >= 2 && new Set(answers).size < 2) f.push(`level ${lv.id}: every card answer is choice ${answers[0] + 1}`);
  }
  if (C.levels && C.levels.length) {
    if (noProofs !== 3) f.push(`expected 3 NO PROOF claims, found ${noProofs}`);
    if (C.levels.length !== 6) f.push(`expected 6 levels, found ${C.levels.length}`);
  }
  scan(C.levels, 'levels'); scan(C.feedbackLines, 'feedbackLines'); scan(C.hints, 'hints'); scan(LINES, 'built-in lines');
  return f;
}

// ─────────────────────────────────────────── the game ───────────────────────────────────────────
const INK = '#1f1a2e';
// the clip palette (docs/design/08 §5)
const K = {
  lime: '#8be12a', limeUi: '#8ec640', limeHi: '#b6f25c', limeDeep: '#2f6a00', green: '#00b85c', greenHi: '#35dc8a', greenShade: '#00873f', greenDeep: '#00552a',
  banana: '#ffd21a', bananaHi: '#ffe566', bananaShade: '#e0a400', bananaDeep: '#7a5200', orange: '#ff6a13', orangeHi: '#ff9450', orangeShade: '#d94a00', orangeDeep: '#8f2f00',
  red: '#e8112d', redHi: '#ff5068', redShade: '#b80c22', redDeep: '#7d0718', white: '#ffffff', whiteShade: '#e3e6ec', whiteDeep: '#b9bec8',
  gray: '#9ea3a8', grayHi: '#c5c9ce', grayShade: '#6f757c', grayDeep: '#3f444b', silver: '#d5dae2', window: '#2ee6e6', trunk: '#b9793f', tint: '#fff3b8', trace: '#ffe07a',
};
const CLIPS = [K.red, K.orange, K.banana, K.lime, K.green, K.white];
const LH = { x: -16.4, z: -1.2 };          // the lighthouse
const LAMP_Y = 10.35;
const BOAT_HOME = [-14.6, 0, 9.0];         // the claim boat waits in front of the rock
const BOAT_DOCK = [-14.8, 0, 3.2];         // …and rides the beam home to the lighthouse dock
const BONK_BUOY = [-11.0, 0, 8.4];
const NP_BUOY = [-9.8, 0, 12.6];            // the dark NO PROOF buoy (under its chip)
const STATIC_AT = [13.7, 0, 13.0];
const QUILL_AT = [16.4, 0, 9.0];
const BOAT_LOOKS = [{ hull: K.red, trim: K.white, kind: 'dory' }, { hull: K.orange, trim: K.white, kind: 'tub' }, { hull: K.green, trim: K.white, kind: 'tug' }, { hull: K.white, trim: K.red, kind: 'dory' }];

const FALLBACK = {
  structures: [{ id: 'time', label: 'TIME ORDER' }, { id: 'problem', label: 'PROBLEM → SOLUTION' }, { id: 'cause', label: 'CAUSE → EFFECT' }, { id: 'compare', label: 'COMPARE' }],
  texts: { lighthouse: { title: 'How a Lighthouse Talks to Ships', structure: 'problem', paragraphs: [{ structure: 'problem', sentences: [
    { n: 1, t: 'Long ago, sailing near land at night was dangerous.' }, { n: 2, t: 'Sailors could not see the rocks hiding under the dark water.' },
    { n: 3, t: 'Many ships crashed and sank.' }, { n: 4, t: 'So people built tall towers on the shore and lit fires on top.', signal: 'So' }] }] } },
  levels: [{ id: 1, name: 'Sweep and lock', newIdea: 'If you say something about a text, point to the sentence that says so.', items: [
    { type: 'prove', scored: true, text: 'lighthouse', claim: 'In the dark, the rocks were hidden from sailors.', accept: [2], after: 'Sentence 2 says it in other words.' }] }],
  feedbackLines: {
    proof: 'Proof! Sentence {n} says it.', proofTwo: 'Proof! Sentences {a} and {b} prove it together.', oneMore: 'One beam is locked. This claim needs one more.',
    trueNotProof: 'Open circuit! That sentence is true. But does it say what the claim says?', notThere: 'Open circuit! Read the claim again. Which sentence says the same idea?',
    noProofRight: 'No proof! The file never says that, so the lamp stays dark.', noProofWrong: 'The proof is in there. Sweep the beam and read each sentence again.',
    shouldBeNoProof: 'Open circuit! Does that sentence really say it? Or does the file never say it at all?', signalRight: "Signal word: '{word}'.",
    signalWrong: 'That sentence has no signal word. Look for a small word that ties ideas together.', structureWrong: 'Open circuit! Read the signal word again. What job does it do?',
    gistOver: '{n} words! The gist boat is riding low. Toss a detail.', gistHole: "The gist has a hole in it: '{gist}'. What is missing?", gistRight: '{n} words. Who or what, and the big point.',
    mainFirst: 'That is the first sentence. Does it cover all three paragraphs?', mainShiny: 'That is the coolest detail. Is the whole file about it?', orderOff: 'Open circuit! Which of these happened first in the file?',
  },
  hints: {},
  captions: { sweep: 'whum: the beam moves on', lock: 'clunk: the lamp locks', proof: 'ding-ding: proof', bonk: 'honk: the boat bumps a buoy', gull: 'awk: a seagull rides the sail',
    beehive: 'bzz: a tiny glass beehive floats by', bottle: 'plip: a bottle bobs up', dark: 'the lamp stays dark', keep: 'thunk: a crate on board', toss: 'splash: a crate overboard',
    low: 'glug: the gist boat rides low', stamp: 'thump: FILED', static: 'kssh: a crackle' },
  remix: { saveKey: 'myClaims', maxSaved: 5 },
  stars: { two: '12 or more beams locked right the first time' },
  done: 'Two files, stamped FILED.',
};

const GAME_CSS = `
.eb-shell .s25-view{background:#9be7ff}
.eb-shell .s25-count{background:#fff;border:3px solid ${INK};box-shadow:0 3px 0 ${INK};color:${INK}}
.eb-shell .s25-count__l{color:${K.bananaDeep}}
.eb-shell .s25-tool__glyph svg{display:block;filter:drop-shadow(0 2px 0 ${INK})}
.mmk.eb-on .mmk-caption{left:132px;right:auto;bottom:30px;transform:none;max-width:min(236px,17vw);font-family:var(--font-read);font-size:var(--type-xs);line-height:1.25;background:#fff;color:${INK};border:3px solid ${INK};border-radius:12px;box-shadow:3px 3px 0 ${INK};text-align:left}
.eb-beam{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.eb-ui{position:absolute;inset:0;display:grid;grid-template-columns:var(--lhw,23%) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto;gap:10px 0;padding:12px 16px 12px 0;pointer-events:none;
  font-family:var(--font-read);color:${INK}}
.eb-top{grid-column:2;grid-row:1;display:flex;align-items:flex-start;min-width:0}
.eb-top:empty{display:none}
.eb-mid{grid-column:2;grid-row:2;min-height:0;display:flex;flex-direction:column}
.eb-bot{grid-column:2;grid-row:3;display:flex;align-items:flex-end;gap:12px;min-height:74px;padding-right:12%;min-width:0}
.eb-sail{position:relative;display:flex;align-items:center;gap:14px;max-width:100%;padding:8px 20px 10px 10px;background:#fff;border:5px solid ${INK};border-radius:22px 22px 22px 8px;box-shadow:6px 6px 0 ${INK}}
.eb-sail.is-new{animation:eb-sail .5s cubic-bezier(.3,1.4,.6,1)}
.eb-sail.is-home{animation:eb-home .5s ease-in forwards}
@keyframes eb-sail{0%{transform:translateX(120px) rotate(4deg);opacity:0}100%{transform:none;opacity:1}}
@keyframes eb-home{100%{transform:translateX(-80px) scale(.85);opacity:0}}
.eb-sail__boat{flex:none;width:58px;height:54px}
.eb-sail__k{position:absolute;top:-15px;left:74px;padding:1px 11px 2px;border-radius:9px;background:${K.banana};border:3px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);line-height:1.25;white-space:nowrap}
.eb-sail__k.is-bottle{background:${K.grayHi}}.eb-sail__k.is-two{background:${K.limeHi}}.eb-sail__k.is-task{background:#fff}
.eb-sail__t{font-weight:700;font-size:var(--type-m);line-height:1.28;min-width:0}
.eb-sail__t.is-task{font-weight:600;font-size:var(--type-s)}
.eb-sail__n{flex:none;font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label);padding:2px 10px;border-radius:10px;background:${K.bananaHi};border:3px solid ${INK};white-space:nowrap}
.eb-ui mark.eb-m,.s25-ask__t mark.eb-m{background:${K.limeHi};color:${INK};border-radius:6px;box-shadow:0 0 0 2px ${K.limeHi},0 3px 0 0 ${K.limeDeep};animation:eb-glow .6s ease-out}
@keyframes eb-glow{0%{box-shadow:0 0 0 7px ${K.lime},0 3px 0 0 ${K.limeDeep}}100%{box-shadow:0 0 0 2px ${K.limeHi},0 3px 0 0 ${K.limeDeep}}}
.eb-wall{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;background:#fff;border:5px solid ${INK};border-radius:20px;box-shadow:6px 6px 0 ${INK};overflow:hidden}
.eb-wall.is-flip .eb-lines{animation:eb-flip .25s ease-out}
@keyframes eb-flip{0%{transform:perspective(800px) rotateX(70deg);opacity:.2}100%{transform:none;opacity:1}}
.eb-wall__head{flex:none;display:flex;align-items:center;gap:10px;padding:6px 12px 7px 12px;background:${K.bananaHi};border-bottom:4px solid ${INK};min-width:0}
.eb-wall__head:empty{display:none}
.eb-file{flex:none;padding:1px 9px 2px;border-radius:8px;background:#fff;border:3px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);line-height:1.3}
.eb-title{flex:1;min-width:0;font-weight:700;font-size:var(--type-s);line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.eb-tabs{flex:none;display:flex;gap:5px}
.eb-tab{padding:1px 9px 2px;border-radius:9px;background:#fff;border:3px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);line-height:1.2}
.eb-tab.is-cur{background:${K.banana};box-shadow:0 3px 0 ${INK};transform:translateY(-2px)}.eb-tab.is-off{border-style:dashed;color:${K.grayShade}}
.eb-count{flex:none;font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);padding:1px 9px 2px;border-radius:9px;background:${INK};color:#fff}
.eb-shelf{flex:none;display:flex;gap:5px}
.eb-chip{padding:0 9px 2px;border-radius:9px;background:${K.limeHi};border:3px solid ${INK};font-weight:700;font-size:var(--type-xs);line-height:1.3;white-space:nowrap}
.eb-chip.is-pop{animation:eb-pop .5s cubic-bezier(.3,1.6,.6,1)}.eb-chip.is-wob{animation:eb-wob .5s ease-out}
@keyframes eb-pop{0%{transform:translateY(60px) scale(.4)}100%{transform:none}}
@keyframes eb-wob{20%{transform:rotate(-10deg)}45%{transform:rotate(8deg)}70%{transform:rotate(-4deg)}100%{transform:none}}
.eb-lines{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:flex-start;gap:3px;padding:6px 8px 6px 6px;overflow:hidden}
.eb-lines>:first-child{margin-top:auto}.eb-lines>:last-child{margin-bottom:auto}
.eb-line{position:relative;display:grid;grid-template-columns:22px 38px minmax(0,1fr) 84px;align-items:center;column-gap:8px;padding:4px 4px 4px 2px;border-radius:12px;
  font-weight:500;font-size:var(--fs,24px);line-height:1.3;transition:background .15s,transform .15s}
.eb-line__mk{font-size:var(--type-s);color:transparent;text-align:center}
.eb-line__n{position:relative;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:#fff;border:3px solid ${INK};font-family:var(--font-shout);font-size:var(--type-xs);line-height:1}
.eb-line__n::after{content:'';position:absolute;top:-6px;right:-7px;width:13px;height:13px;border-radius:50%;background:${K.whiteShade};border:2.5px solid ${INK};transition:background .2s}
.eb-line.is-read .eb-line__n::after{background:${K.banana};animation:eb-dot .35s ease-out}
@keyframes eb-dot{0%{transform:scale(1.9)}100%{transform:none}}
.eb-line__t{min-width:0}
.eb-line__g{display:flex;justify-content:flex-end;align-items:center}
.eb-line.is-lit{background:#fff1a6;box-shadow:inset 0 0 0 3px ${INK}}
.eb-line.is-lit .eb-line__mk{color:${INK}}
.eb-line.is-locked{background:${K.banana};box-shadow:inset 0 0 0 4px ${INK}}
.eb-line.is-locked .eb-line__mk{color:${INK}}
.eb-line.is-proof{background:#e6fbc6}
.eb-line.is-covered{background:repeating-linear-gradient(135deg,#f1f2f5 0 10px,#fff 10px 20px);color:${K.grayShade}}
.eb-line.is-near{box-shadow:inset 0 0 0 3px ${K.grayShade},inset 0 0 0 6px #fff}
.eb-line.is-bump{animation:eb-bump .3s ease-out}
@keyframes eb-bump{30%{transform:translateY(-5px)}60%{transform:translateY(3px)}100%{transform:none}}
.eb-sig{border-bottom:4px solid ${K.bananaShade}}
.eb-sig.is-found{background:${K.limeHi};border-radius:6px;border-bottom-color:${K.limeDeep}}
.eb-glowsig .eb-sigq{border-bottom:3px dotted ${K.bananaShade}}
.eb-stamp{display:inline-block;padding:1px 8px 2px;border-radius:8px;background:${K.limeUi};border:3px solid ${INK};box-shadow:2px 2px 0 ${INK};font-family:var(--font-shout);font-size:var(--type-xs);line-height:1.3;color:#173300;transform:rotate(-8deg)}
.eb-stamp.is-new{animation:eb-stamp .45s ease-out}
@keyframes eb-stamp{0%{transform:scale(2.2) rotate(-20deg);opacity:0}60%{transform:scale(.9) rotate(-4deg);opacity:1}100%{transform:rotate(-8deg)}}
.eb-lampi{display:inline-flex;align-items:center;gap:3px;padding:1px 7px 2px 3px;border-radius:9px;background:#fff;border:3px solid ${INK};font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label)}
.eb-lampi svg{display:block}
.eb-pick{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:${K.banana};border:3px solid ${INK};font-family:var(--font-shout);font-size:var(--type-s);box-shadow:0 3px 0 ${INK}}
.eb-line.is-card{font-weight:600}.eb-line.is-card .eb-line__n::after{display:none}
.eb-mid>.eb-choice{margin:auto 0}
.eb-np{flex:none;position:relative;display:flex;align-items:center;gap:8px;padding:6px 14px 7px 8px;border-radius:18px;background:${K.grayDeep};color:#fff;border:4px solid ${INK};box-shadow:0 5px 0 ${INK};
  background-image:repeating-linear-gradient(135deg,rgba(255,255,255,.13) 0 8px,transparent 8px 16px);font-family:var(--font-shout);font-size:var(--type-s);line-height:1.1;transition:transform .15s}
.eb-np small{display:block;font-family:var(--font-read);font-weight:600;font-size:var(--type-xs);letter-spacing:0}
.eb-np.is-lit{background-color:${K.grayShade};box-shadow:0 5px 0 ${INK},0 0 0 5px ${K.bananaHi},0 0 0 8px ${INK};transform:translateY(-3px)}
.eb-np.is-locked{box-shadow:0 5px 0 ${INK},0 0 0 5px ${K.banana},0 0 0 8px ${INK}}
.eb-np.is-right{box-shadow:0 5px 0 ${INK},0 0 0 5px ${K.limeHi},0 0 0 8px ${INK}}
.eb-np.is-cough{animation:eb-wob .5s ease-out}
.eb-np.is-bell svg{animation:eb-bell 1s ease-in-out;transform-origin:50% 90%}
@keyframes eb-bell{18%{transform:rotate(-13deg)}42%{transform:rotate(10deg)}66%{transform:rotate(-6deg)}86%{transform:rotate(3deg)}}
.s25[data-motion=reduced] .eb-np.is-bell svg{animation:none}
.eb-line.is-ring::after{content:'';position:absolute;inset:-4px;border-radius:14px;border:4px solid #fff;pointer-events:none;animation:eb-ring .55s ease-out forwards}
@keyframes eb-ring{0%{opacity:1;transform:scale(.98)}100%{opacity:0;transform:scale(1.035)}}
.s25[data-motion=reduced] .eb-line.is-ring::after{animation:eb-ringfade .55s ease-out forwards}
@keyframes eb-ringfade{0%{opacity:1}100%{opacity:0}}
.eb-say{display:flex;align-items:flex-end;gap:8px;min-width:0;max-width:min(100%,680px)}
.eb-say__face{flex:none;width:62px;height:62px;border-radius:50%;overflow:hidden;border:3px solid ${INK};background:#fff;box-shadow:2px 3px 0 ${INK}}
.eb-say__face svg{display:block;width:100%;height:100%}
.eb-say .s25-bubble{max-width:none;font-family:var(--font-read);font-size:var(--type-m);line-height:1.3;padding:16px 16px 11px;border-radius:20px 20px 20px 6px}
.eb-say.is-static .s25-bubble__who{background:${K.grayHi}}.eb-say.is-quill .s25-bubble__who{background:${K.red};color:#fff}.eb-say.is-wren .s25-bubble__who{background:${K.banana}}
.eb-say.is-model .s25-bubble{background:#fffbe0}
.eb-crate{flex:none;position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;min-width:200px;max-width:330px;padding:9px 16px 8px;border-radius:10px;background:${K.orangeHi};border:5px solid ${INK};box-shadow:0 6px 0 ${INK};
  background-image:linear-gradient(${K.orange} 4px,transparent 4px),linear-gradient(90deg,transparent 18px,${K.orange} 18px,${K.orange} 22px,transparent 22px,transparent calc(100% - 22px),${K.orange} calc(100% - 22px),${K.orange} calc(100% - 18px),transparent calc(100% - 18px));background-size:100% 26px,100% 100%}
.eb-crate.is-new{animation:eb-bob .45s cubic-bezier(.3,1.5,.6,1)}
@keyframes eb-bob{0%{transform:translateX(120px) rotate(6deg);opacity:0}100%{transform:none;opacity:1}}
.eb-crate__t{padding:2px 10px 3px;border-radius:8px;background:#fff;border:3px solid ${INK};font-weight:700;font-size:var(--type-m);line-height:1.2;text-align:center}
.eb-crate__k{display:flex;gap:10px;font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label)}
.eb-crate__k span{padding:0 8px 1px;border-radius:7px;background:#fff;border:2px solid ${INK}}
.eb-crate__n{position:absolute;top:-14px;right:-10px;padding:0 8px 1px;border-radius:8px;background:${INK};color:#fff;font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label)}
.eb-gist{display:flex;align-items:center;gap:12px;max-width:100%;padding:8px 14px 10px 10px;background:#fff;border:5px solid ${INK};border-radius:20px;box-shadow:6px 6px 0 ${INK}}
.eb-gist__boat{flex:none;width:84px;height:56px;transition:transform .5s}
.eb-gist.is-low .eb-gist__boat{transform:translateY(8px) rotate(-6deg)}
.eb-gist__kept{flex:1;min-width:0;display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-height:36px}
.eb-gist__kept:empty::before{content:'Kept crates stack here.';font-weight:500;font-size:var(--type-s);color:${K.grayShade}}
.eb-gc{padding:2px 10px 3px;border-radius:9px;background:${K.orangeHi};border:3px solid ${INK};font-weight:700;font-size:var(--type-s);line-height:1.2;white-space:nowrap;animation:eb-pop .35s ease-out}
.eb-gc.is-hole{background:#fff;border-style:dashed;color:${K.grayShade}}
.eb-gist__n{flex:none;text-align:center;font-family:var(--font-shout);font-size:var(--type-l);line-height:1}
.eb-gist__n small{display:block;font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${INK}}
.eb-gist.is-low .eb-gist__n{color:${K.redShade}}
.eb-choice{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px 16px 10px;border-radius:22px;background:#fff;border:5px solid ${INK};box-shadow:7px 7px 0 ${INK};animation:s25-pop .3s ease-out;width:100%}
.eb-choice__kick{position:absolute;top:-17px;left:22px;padding:2px 12px 3px;border-radius:9px;background:${K.banana};border:3px solid ${INK};transform:rotate(-3deg);font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label)}
.eb-choice__ask{font-weight:700;font-size:var(--type-m);text-align:center;line-height:1.25}
.eb-choice__tiles{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;width:100%}
.eb-choice.is-col .eb-choice__tiles{flex-direction:column;align-items:stretch}
.eb-tile{position:relative;display:flex;align-items:center;gap:10px;padding:6px 14px;border-radius:16px;background:var(--c,#fff);border:4px solid ${INK};box-shadow:0 5px 0 ${INK};font-weight:700;font-size:var(--type-s);line-height:1.25;transition:transform .12s}
.eb-choice.is-col .eb-tile{font-weight:600}
.eb-tile.is-on{transform:translateY(-3px);box-shadow:0 8px 0 ${INK},0 0 0 4px #fff,0 0 0 8px ${INK}}
.eb-tile.is-off{animation:eb-wob .35s ease-out}
.eb-tile.is-gone{opacity:.4}.eb-tile.is-gone::after{content:'';position:absolute;left:3%;right:3%;top:46%;height:5px;border-radius:3px;background:${K.red};transform:rotate(-2deg)}
.eb-tile__n{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#fff;border:3px solid ${INK};font-family:var(--font-shout);font-size:var(--type-xs)}
.eb-choice__keys{display:flex;gap:8px;align-items:center;font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#4a4458}
.eb-filed{display:flex;align-items:center;gap:14px;padding:8px 18px;border-radius:16px;background:#fff;border:5px solid ${INK};box-shadow:6px 6px 0 ${INK}}
.eb-filed b{font-family:var(--font-shout);font-size:var(--type-xl);color:${K.red};transform:rotate(-6deg);border:4px solid ${K.red};border-radius:10px;padding:0 10px;animation:eb-stamp .45s ease-out}
.eb-filed span{font-weight:600;font-size:var(--type-s)}
@media (max-width:1150px){
  .eb-say .s25-bubble{font-size:var(--type-s)}.eb-choice__ask{font-size:var(--type-s)}
  .eb-title{font-size:var(--type-xs)}.eb-crate__t{font-size:var(--type-s)}.eb-gc{font-size:var(--type-xs)}.eb-np small{display:none}.eb-np{font-size:var(--type-xs)}
  .eb-say__face{width:50px;height:50px}.eb-crate{min-width:170px}.eb-bot{padding-right:3%}
}
/* ── lean screen (?ui=lean, docs/design/11 + 12): the claim on the line, keys under the game, talk in balloons ──
   Shared faces and the kit's sizes only (brand.css --font-* / --type-*). */
.s25--full .eb-ui{--lhw:var(--eb-lhw,27%)}
.s25--full .eb-bot{padding-right:var(--eb-pr,30%)}
.s25--full .eb-say{max-width:min(100%,620px)}
.s25--full .eb-say.is-right{margin-left:auto}
.s25--full .eb-say .s25-bubble{padding:11px 18px 12px;border-radius:20px;overflow:visible}
.s25--full .eb-say .s25-bubble::before,.s25--full .eb-say .s25-bubble::after{content:'';position:absolute;bottom:14px;pointer-events:none}
.s25--full .eb-say.is-left .s25-bubble::before{left:-26px;top:8px;bottom:auto;width:30px;height:28px;background:${INK};clip-path:polygon(0 0,100% 30%,100% 100%)}
.s25--full .eb-say.is-left .s25-bubble::after{left:-15px;top:13px;bottom:auto;width:20px;height:17px;background:#fff;clip-path:polygon(0 0,100% 30%,100% 100%)}
.s25--full .eb-say.is-right .s25-bubble::before{right:-25px;width:24px;height:26px;background:${INK};clip-path:polygon(0 0,100% 100%,0 100%)}
.s25--full .eb-say.is-right .s25-bubble::after{right:-14px;bottom:17px;width:16px;height:17px;background:#fff;clip-path:polygon(0 0,100% 100%,0 100%)}
.s25--full .eb-say.is-model .s25-bubble::after{background:#fffbe0}
.s25--full .eb-np{padding:4px 12px 5px 6px;font-size:var(--type-xs)}
.s25--full .eb-np svg{width:24px;height:28px}
.s25--full .eb-wall.is-dock{flex:none;margin:auto 0}
.s25--full .eb-top{gap:14px;align-items:center}
.s25--full .eb-line{grid-template-columns:22px 38px minmax(0,1fr) 62px;padding:3px 4px 3px 2px}
.s25--full .eb-lines{gap:2px;padding:4px 8px 4px 6px}
.s25--full .eb-gist{padding:4px 14px 6px 10px}.s25--full .eb-crate{padding:6px 14px 6px}
.s25--full .eb-top>.eb-crate{order:-1}
.eb-kpic{flex:none;display:inline-grid;place-items:center;line-height:0}.eb-kpic[hidden]{display:none}
.eb-kpic svg{display:block;width:30px;height:30px}
.s25--full .s25-tool.is-off{filter:grayscale(.5);border-style:solid}
.mmk.eb-on[data-ui=lean] .mmk-caption{left:auto;right:30px;bottom:auto;top:150px}
`;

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
  const C = Object.assign({}, FALLBACK, ctx.config || {});
  if (!(Array.isArray(C.levels) && C.levels.length && C.levels[0].items)) C.levels = FALLBACK.levels;
  if (!C.texts || !Object.keys(C.texts).length) C.texts = FALLBACK.texts;
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, C.captions || {});
  const hintsCfg = C.hints || {};
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const structs = (C.structures && C.structures.length ? C.structures : FALLBACK.structures);
  const levels = C.levels;
  const isRemix = ctx.mode === 'remix';
  const params = new URLSearchParams(window.location.search);
  const useTrim = !params.get('all') && C.levels !== FALLBACK.levels;
  const signalGlow = params.get('glow') === '1';
  const rm = () => !!kit.reducedMotion;
  const ts = () => (kit.settings && kit.settings.timeScale) || 1;
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const L = (key, o) => fill(lines[key] || LINES[key] || '', o || {});
  const rng = kit.rng ? kit.rng() : Math.random;
  const pickOf = (arr) => arr[Math.floor((typeof rng === 'function' ? rng() : Math.random()) * arr.length) % arr.length];
  const TEXT_KEYS = Object.keys(C.texts);
  const fileNo = (key) => Math.max(1, TEXT_KEYS.indexOf(key) + 1);
  const SENTS = {};
  for (const k of TEXT_KEYS) SENTS[k] = sentences(C.texts[k]);

  // ── stage ──
  const LEAN = kit.ui === 'lean';                     // the lean screen (?ui=lean, docs/design/11 + 12)
  const S = createStage25d(root, kit, {
    frame: K.banana, frameDark: '#9a6a00', frameInk: INK,     // ELA = banana clip (brand.css --path-ela)
    label: 'Story Harbor from the lamp room: a toy lighthouse on a rock at the left, a white harbor wall with a file posted on it, claim boats in the fog, buoys, and Quill\'s radio boat',
    rail: [{ key: 'left', label: '◀ BACK', color: K.white }, { key: 'right', label: 'NEXT ▶', color: K.white }, { key: 'space', label: 'LAMP', color: K.limeUi }],
    pressSound: false,                    // the lighthouse is the instrument: its sweep hum and the lamp's clunk answer every press
    scanKeys: () => scanKeys(),
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    // lean: no counters during play; the level-clear card shows one (first tries this level)
    hud: LEAN ? [{ id: 'first', label: 'FIRST TRY', value: null }]
      : [{ id: 'proved', label: 'PROVED', value: 0 }, { id: 'first', label: 'FIRST LOCK', value: 0 }, { id: 'file', label: 'FILE', value: '1/2' }],
    camera: { fov: 22, tilt: 22, target: [0, 4.4, 1.5], fit: [37, 20.5], sway: 0.12 },
    lean: true,                           // no face on the instruction line: Wren already stands at the lighthouse (one face, one place)
    ground: K.window,
    say: (t) => say(t, 'wren', 'puzzled'),
  });
  const T = S.THREE;
  // lean: the dark buoy floats left, under the claim boat, so its NO PROOF sign stays clear of the wall and the balloon
  // (its x follows the view's shape: the wider the view, the further left the camera's frame reaches)
  const NPB_AT = S.lean ? [-14.2, 0, 12.8] : NP_BUOY;
  const placeNpBuoy = () => { if (!S.lean) return; const w = S.view.clientWidth, hh = S.view.clientHeight; if (w && hh) NPB_AT[0] = Math.max(-18, Math.min(-10.5, -11.5 - (w / hh - 1.8) * 6.3)); };
  S.shell.classList.add('eb-shell');
  if (kit.el) kit.el.classList.add('eb-on');
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  const lampSvg = (s = 36, lit = true) => `<svg viewBox="0 0 36 36" width="${s}" height="${s}" aria-hidden="true"><path d="M5 30 Q18 22 31 30 L29 34 L7 34Z" fill="${K.silver}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M8 27 Q8 9 18 8 Q28 9 28 27Z" fill="${lit ? K.banana : K.grayHi}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M13 22 Q13 14 18 13" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><path d="M18 2v3M5 9l2.5 2M31 9l-2.5 2" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/></svg>`;
  { const b = railBtn('space'); const g = b && b.querySelector('.s25-tool__glyph');
    // lean: the keycap keeps its word (SPACE); a small lamp picture sits beside the verb instead
    if (S.lean && b) { const pe = document.createElement('span'); pe.className = 'eb-kpic'; pe.innerHTML = lampSvg(30); b.insertBefore(pe, b.querySelector('.s25-tool__label')); }
    else if (g) { g.innerHTML = lampSvg(38); g.classList.remove('is-word'); } }

  // ── Story Harbor: sea, far town, fog, the harbor wall's stone base ──
  S.backdrop({ hills: [K.lime, K.green, K.limeHi, K.greenHi], clouds: 4, trees: false });
  S.mat2d(110, 60, (g, w, hh) => {
    g.clearRect(0, 0, w, hh);
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const x = (i * 197) % w, y = (i * 83) % hh, r = 10 + (i % 4) * 4;
      g.beginPath(); g.arc(x, y, r, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
      g.beginPath(); g.arc(x + r * 1.6, y, r, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    }
  }, { at: [0, 0.03, -6], px: 10, transparent: true });
  // the far quay and the town of Story Harbor (clip-color houses)
  S.box(170, 0.8, 4, { color: K.tint, at: [0, 0.4, -58] });
  {
    const n = 16;
    const walls = S.instanced(S.geo.box(1, 1, 1, 0.08), S.mat('#ffffff'), n, { colors: true });
    const roofs = S.instanced(S.geo.cone(0.8, 1, 4), S.mat('#ffffff'), n, { colors: true });
    const wc = [K.white, K.bananaHi, K.white, K.orangeHi, K.white, K.limeHi], rc = [K.red, K.banana, K.orange, K.green, K.banana, K.red];
    for (let i = 0; i < n; i++) {
      const x = -14 + i * 4.4 + (i % 3) * 0.8, w = 2.6 + (i % 3) * 0.5, hh = 1.8 + ((i * 5) % 4) * 0.5, z = -59 - (i % 2) * 1.5;
      walls.set(i, x, 0.8 + hh / 2, z, w, hh, 2.4, 0, wc[i % wc.length]);
      roofs.set(i, x, 0.8 + hh + 0.7, z, w * 0.95, 1.4, 2.2, Math.PI / 4, rc[i % rc.length]);
    }
    walls.count(n); roofs.count(n); walls.commit(); roofs.commit();
  }
  // the harbor wall's stone base (the file is posted above it)
  S.box(30, 1.1, 1.6, { color: K.white, at: [3, 0.55, -8.5], r: 0.2 });
  S.box(30, 0.12, 0.1, { color: K.gray, at: [3, 0.85, -7.68] });
  const fogN = S.tier === 'low' ? 10 : 18;
  const fog = S.instanced(S.geo.sphere(1, 9), S.mat('#ffffff'), fogN);
  const fogPts = Array.from({ length: fogN }, (_, i) => ({ x: -16 + i * (40 / fogN) + (i % 3), y: 0.4 + (i % 3) * 0.3, z: -12.5 - (i % 2) * 1.6, s: 1.6 + (i % 4) * 0.45, v: 0.15 + (i % 3) * 0.06 }));

  // ── the lighthouse on its rock ──
  {
    const rocks = S.instanced(S.geo.sphere(1, 8), S.mat('#ffffff'), 9, { colors: true });
    [[0, 0.2, 0, 3.4, 1.2], [2.2, 0.1, 1.6, 2.2, 0.9], [-2.2, 0.1, 1.2, 2.0, 0.9], [1.4, 0.1, -1.8, 2.2, 0.9], [-1.6, 0.1, -1.6, 1.8, 0.8], [3.2, 0, 3.0, 1.1, 0.6], [-3.2, 0, 2.6, 1.0, 0.55], [0.6, 0, 3.2, 1.4, 0.6], [-0.2, 0.9, 0.2, 2.6, 0.6]]
      .forEach(([x, y, z, s, sy], i) => rocks.set(i, LH.x + x, y, LH.z + z, s, s * sy, s, i * 0.7, i === 8 ? K.lime : i % 2 ? K.gray : K.grayHi));
    rocks.count(9); rocks.commit();
  }
  const lhG = S.group({ at: [LH.x, 0, LH.z] });
  S.cyl(1.25, 1.75, 7.2, { color: K.white, parent: lhG, at: [0, 1.4 + 3.6, 0], seg: 20 });
  for (const y of [3.1, 6.1]) S.cyl(1.42 - (y - 3) * 0.06, 1.6 - (y - 3) * 0.06, 1.0, { color: K.banana, parent: lhG, at: [0, y, 0], seg: 20 });
  S.box(1.0, 1.7, 0.4, { color: INK, parent: lhG, at: [0.35, 2.2, 1.55], r: 0.12 });
  S.box(1.3, 0.22, 0.5, { color: K.banana, parent: lhG, at: [0.35, 3.15, 1.6] });
  S.cyl(0.32, 0.32, 0.12, { color: K.window, parent: lhG, at: [-0.5, 5.0, 1.38], seg: 10 }).rotation.x = Math.PI / 2;
  S.cyl(2.05, 2.05, 0.32, { color: K.red, parent: lhG, at: [0, 8.75, 0], seg: 22 });
  S.cyl(2.08, 2.08, 0.1, { color: INK, parent: lhG, at: [0, 9.6, 0], seg: 22 });
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; S.box(0.1, 0.75, 0.1, { color: INK, parent: lhG, at: [Math.cos(a) * 1.98, 9.25, Math.sin(a) * 1.98] }); }
  S.cyl(1.15, 1.15, 0.4, { color: K.red, parent: lhG, at: [0, 9.1, 0], seg: 18 });
  S.cyl(1.05, 1.05, 1.35, { color: K.window, parent: lhG, at: [0, 9.95, 0], seg: 18 });
  S.cone(1.45, 1.2, { color: K.red, parent: lhG, at: [0, 11.25, 0], seg: 18 });
  S.sphere(0.28, { color: INK, parent: lhG, at: [0, 12.0, 0] });
  const lampBall = S.sphere(0.62, { color: K.banana, parent: lhG, at: [0, LAMP_Y, 0.75], seg: 16 });
  const lens = S.group({ parent: lhG, at: [0, LAMP_Y, 0.75] });
  S.box(1.7, 0.12, 0.14, { color: K.bananaShade, parent: lens }); S.box(0.14, 0.12, 1.7, { color: K.bananaShade, parent: lens });
  const LAMP_POS = new T.Vector3(LH.x, LAMP_Y, LH.z + 1.4);
  // the dock by the door
  S.box(3.4, 0.3, 1.8, { color: K.tint, at: [LH.x + 2.2, 0.55, LH.z + 4.3], r: 0.06 });
  for (const [dx, dz] of [[0.8, 3.6], [3.6, 3.6], [0.8, 5.0], [3.6, 5.0]]) S.cyl(0.16, 0.16, 1.3, { color: K.trunk, at: [LH.x + dx, 0.3, LH.z + dz], seg: 6 });

  // ── buoys (red and green, bobbing) and the dark NO PROOF buoy ──
  const BUOYS = [[-11.0, 8.4, K.red], [-5.6, 8.0, K.green], [-1.4, 9.2, K.red], [3.4, 9.4, K.green], [7.4, 8.6, K.red], [13.2, 12.6, K.green], [19.6, 12.2, K.red]];
  const buoyBody = S.instanced(S.geo.cyl(0.42, 0.55, 1.0, 10), S.mat('#ffffff'), BUOYS.length + 2, { colors: true });
  const buoyTop = S.instanced(S.geo.cone(0.4, 0.8, 8), S.mat('#ffffff'), BUOYS.length + 2, { colors: true });
  const buoyBand = S.instanced(S.geo.cyl(0.5, 0.5, 0.18, 10), S.mat('#ffffff'), BUOYS.length + 2, { colors: true });
  const NPB = { bob: 0, cough: 0, lit: 0 };
  // Static's buoy (banana) with the tiny glass beehive
  const stat = S.sprite({ cast: 'static', mood: 'happy', height: 1.7, at: [STATIC_AT[0], 1.1, STATIC_AT[2]] });
  const hiveG = S.group({ at: [STATIC_AT[0] + 1.0, 1.0, STATIC_AT[2] + 0.2] });
  [[0, 0.62], [0.3, 0.5], [0.58, 0.36]].forEach(([y, r]) => S.sphere(r, { color: '#bff6f6', parent: hiveG, at: [0, y, 0], sy: 0.62, seg: 12 }));
  const bee = S.sphere(0.14, { color: K.banana, parent: hiveG, at: [0.6, 0.9, 0.3], seg: 8 });
  const HIVE = { x: hiveG.position.x, y: 1.0, z: hiveG.position.z, float: 0 };
  // a bottle from Static
  const bottleG = S.group({ at: [STATIC_AT[0] - 0.8, 0.4, STATIC_AT[2] + 0.6] });
  S.cyl(0.26, 0.3, 0.9, { color: '#bff6f6', parent: bottleG, at: [0, 0.45, 0], seg: 10 });
  S.cyl(0.13, 0.13, 0.3, { color: '#bff6f6', parent: bottleG, at: [0, 1.05, 0], seg: 8 });
  const cork = S.cyl(0.14, 0.12, 0.2, { color: K.trunk, parent: bottleG, at: [0, 1.28, 0], seg: 8 });
  S.box(0.3, 0.5, 0.05, { color: K.white, parent: bottleG, at: [0, 0.5, 0.2] });
  bottleG.rotation.z = 0.5; bottleG.visible = false;
  const BOT = { on: false, x: bottleG.position.x, z: bottleG.position.z, t: 0 };

  // ── boats: the claim boat (hull variants, white sail), waiting boats in the fog, Quill's radio boat ──
  function makeBoat(look, scale = 1) {
    const g = S.group();
    const kind = look.kind;
    S.box(kind === 'tub' ? 2.4 : 2.9, 0.75, 1.25, { color: look.hull, parent: g, at: [0, 0.38, 0], r: kind === 'tub' ? 0.34 : 0.22 });
    S.box(kind === 'tub' ? 2.5 : 3.0, 0.16, 1.36, { color: look.trim, parent: g, at: [0, 0.82, 0], r: 0.06 });
    if (kind === 'dory') { const bow = S.cone(0.62, 1.1, { color: look.hull, parent: g, at: [1.85, 0.42, 0], seg: 4 }); bow.rotation.z = -Math.PI / 2; bow.scale.set(1, 1, 1.0); }
    if (kind === 'tug') S.box(0.9, 0.7, 0.9, { color: K.bananaHi, parent: g, at: [-0.7, 1.2, 0], r: 0.12 });
    S.cyl(0.07, 0.07, 3.0, { color: INK, parent: g, at: [0.25, 2.3, 0], seg: 6 });
    const sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(1.8, 0); sh.lineTo(0, 2.5); sh.lineTo(0, 0);
    const sg = new T.ShapeGeometry(sh);
    const sail = new T.Mesh(sg, S.mat(K.white, { side: T.DoubleSide })); sail.position.set(0.32, 1.0, 0.02); g.add(sail);
    const edge = new T.Mesh(new T.ShapeGeometry((() => { const e = new T.Shape(); e.moveTo(-0.08, -0.08); e.lineTo(1.98, -0.08); e.lineTo(-0.08, 2.72); e.lineTo(-0.08, -0.08); return e; })()), S.mat(INK, { side: T.DoubleSide }));
    edge.position.set(0.32, 1.0, -0.01); g.add(edge);
    S.box(0.5, 0.28, 0.04, { color: K.banana, parent: g, at: [0.5, 3.6, 0] });
    g.scale.setScalar(scale);
    return { g, sail };
  }
  const claimBoats = BOAT_LOOKS.slice(0, 3).map((look) => { const b = makeBoat(look); b.g.visible = false; return b; });
  const BOAT = { k: 0, x: BOAT_HOME[0], z: BOAT_HOME[2], ry: 0, roll: 0, scratch: 0, on: false };
  const waitBoats = [makeBoat(BOAT_LOOKS[3], 0.7), makeBoat(BOAT_LOOKS[1], 0.65)];
  waitBoats[0].g.position.set(13.5, 0, -11.2); waitBoats[1].g.position.set(17.5, 0, -12.6);
  // the gull that rides a sail after a bonk
  const drawGull = (g, W, H) => {
    g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 6;
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(W * 0.5, H * 0.62, W * 0.26, H * 0.2, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(W * 0.72, H * 0.42, W * 0.13, H * 0.14, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = K.orange; g.beginPath(); g.moveTo(W * 0.83, H * 0.42); g.lineTo(W * 0.97, H * 0.47); g.lineTo(W * 0.83, H * 0.5); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(W * 0.75, H * 0.39, 4, 0, 7); g.fill();
    g.fillStyle = K.whiteShade; g.beginPath(); g.moveTo(W * 0.32, H * 0.58); g.lineTo(W * 0.5, H * 0.2); g.lineTo(W * 0.56, H * 0.6); g.closePath(); g.fill(); g.stroke();
  };
  const gull = S.sprite({ w: 128, h2: 96, height: 1.5, draw: drawGull, at: [0, -5, 0] });
  gull.obj.visible = false;
  const flyGulls = S.tier === 'low' ? [] : [0, 1].map((i) => { const s = S.sprite({ w: 128, h2: 96, height: 0.8, draw: drawGull, at: [0, 9, -14] }); return { s, a: i * 3, r: 5 + i * 2.5, cx: 2 + i * 6 }; });
  // Quill's radio boat
  // lean: the radio boat comes nearer (lower on screen), so a tall wall never covers Quill's face
  const QAT = S.lean ? [16.6, 0, 11.4] : QUILL_AT;
  const qb = S.group({ at: QAT });
  S.box(4.4, 0.95, 1.9, { color: K.white, parent: qb, at: [0, 0.48, 0], r: 0.3 });
  S.box(4.5, 0.22, 2.0, { color: K.red, parent: qb, at: [0, 0.95, 0], r: 0.08 });
  S.box(1.5, 1.2, 1.3, { color: K.banana, parent: qb, at: [1.0, 1.65, -0.1], r: 0.14 });
  S.box(0.9, 0.4, 0.06, { color: K.window, parent: qb, at: [1.0, 1.8, 0.56] });
  S.cyl(0.05, 0.05, 2.0, { color: INK, parent: qb, at: [1.4, 3.1, -0.2], seg: 6 });
  S.sphere(0.2, { color: K.red, parent: qb, at: [1.4, 4.15, -0.2] });
  const quill = S.sprite({ cast: 'quill', mood: 'happy', height: 2.6, at: [QAT[0] - 1.0, 1.05, QAT[2] + 0.3] });
  // lean: Wren a step left, by the door, so the wall (now nearer the lighthouse) never covers her face
  const wren = S.sprite({ cast: 'wren', mood: 'happy', height: 3.1, at: S.lean ? [LH.x + 1.2, 0.7, LH.z + 4.1] : [LH.x + 2.4, 0.7, LH.z + 3.9] });
  S.blob(wren.obj, { r: 0.7 });
  // gist crates bobbing past in the water
  const crateIns = S.instanced(S.geo.box(1.05, 0.8, 0.9, 0.12), S.mat('#ffffff'), 10, { colors: true });
  const CR = [];   // { x, z, y, tx, tz, sink, fly, on, col }

  // ── DOM: the beam (SVG), then the UI grid (top: sail / gist boat · middle: the wall · bottom: buoy, bubble, crate, cards) ──
  const NS = 'http://www.w3.org/2000/svg';
  const beamSvg = document.createElementNS(NS, 'svg'); beamSvg.setAttribute('class', 'eb-beam'); beamSvg.setAttribute('aria-hidden', 'true');
  const wedges = [0, 1, 2].map(() => { const p = document.createElementNS(NS, 'polygon'); p.setAttribute('stroke', INK); p.setAttribute('stroke-width', '3'); p.setAttribute('stroke-linejoin', 'round'); beamSvg.appendChild(p); return p; });
  const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; };
  const ui = mk('eb-ui');
  const topEl = mk('eb-top'), midEl = mk('eb-mid'), botEl = mk('eb-bot');
  const wallEl = mk('eb-wall', '<div class="eb-wall__head"></div><div class="eb-lines"></div>');
  const wallHead = wallEl.children[0], linesEl = wallEl.children[1];
  midEl.appendChild(wallEl);
  const npEl = mk('eb-np', `${buoySvg()}<span>NO PROOF${S.lean ? '' : '<small>The file never says it.</small>'}</span>`);
  const sayEl = mk('eb-say is-wren', '<div class="eb-say__face"></div><div class="s25-bubble"><span class="s25-bubble__who">WREN</span><span class="eb-say__t"></span></div>');
  const sayFace = sayEl.children[0], sayBub = sayEl.children[1], sayWho = sayBub.children[0], sayT = sayBub.children[1];
  const crateEl = mk('eb-crate', '<span class="eb-crate__n"></span><span class="eb-crate__t"></span><span class="eb-crate__k"><span>◀ TOSS</span><span>KEEP ▶</span></span>');
  // lean: the NO PROOF sign stands on the dark buoy itself (information on the object), so the wall keeps its height
  if (S.lean) { const npV = new T.Vector3(); S.pin(npEl, () => npV.set(NPB_AT[0], 1.9, NPB_AT[2]), { anchor: 'bottom' }); botEl.append(sayEl); sayFace.style.display = 'none'; sayWho.style.display = 'none'; }
  else botEl.append(npEl, crateEl, sayEl);
  if (S.lean) { crateEl.querySelector('.eb-crate__k').remove(); crateEl.querySelector('.eb-crate__n').remove(); }
  ui.append(topEl, midEl, botEl);
  S.view.append(beamSvg, ui);
  npEl.style.display = 'none'; crateEl.style.display = 'none'; sayEl.style.display = 'none';
  function buoySvg() { return `<svg viewBox="0 0 34 40" width="30" height="36" aria-hidden="true"><path d="M17 3 L26 17 H8Z" fill="${K.grayShade}" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><rect x="7" y="17" width="20" height="15" rx="4" fill="${K.grayShade}" stroke="#fff" stroke-width="2.5"/><path d="M3 36 Q9 32 15 36 T27 36 T33 35" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></svg>`; }
  const boatSvg = (hull = K.red) => `<svg class="eb-sail__boat" viewBox="0 0 58 54" aria-hidden="true"><path d="M27 4 L27 36 L6 36Z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M31 10 L31 36 L48 36Z" fill="${K.bananaHi}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M4 39 H54 L47 49 H11Z" fill="${hull}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></svg>`;
  const bottleSvg = () => `<svg class="eb-sail__boat" viewBox="0 0 58 54" aria-hidden="true"><g transform="rotate(-28 29 27)"><rect x="18" y="16" width="22" height="30" rx="7" fill="#bff6f6" stroke="${INK}" stroke-width="3"/><rect x="24" y="8" width="10" height="10" fill="#bff6f6" stroke="${INK}" stroke-width="3"/><rect x="24" y="3" width="10" height="6" rx="2" fill="${K.trunk}" stroke="${INK}" stroke-width="3"/><rect x="23" y="24" width="12" height="14" fill="#fff" stroke="${INK}" stroke-width="2"/></g></svg>`;
  const gistBoatSvg = () => `<svg class="eb-gist__boat" viewBox="0 0 84 56" aria-hidden="true"><path d="M2 46 Q12 42 22 46 T42 46 T62 46 T82 46" fill="none" stroke="${K.window}" stroke-width="4" stroke-linecap="round"/><rect x="18" y="10" width="16" height="14" fill="${K.orangeHi}" stroke="${INK}" stroke-width="2.5"/><rect x="36" y="14" width="14" height="10" fill="${K.orangeHi}" stroke="${INK}" stroke-width="2.5"/><path d="M6 26 H78 L68 42 H16Z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M10 33 H74" stroke="${K.red}" stroke-width="3" stroke-dasharray="5 4"/></svg>`;

  // ── state ──
  const G = {
    phase: 'boot', li: 0, ii: 0, item: null, list: [], busy: false, queue: [], log: [], completed: false,
    text: TEXT_KEYS[0], shown: null, stopsL: [], beam: 1, page: 1, locked: [], covered: new Set(), near: new Set(), match: null, sigFound: [],
    read: {}, stamps: {}, restT: 0, spoken: false, readRes: null,
    toyT: 0, toyPresses: 0, toyLamp: 0, toyDone: false,
    rung: 0, rungAt: -99, idle: 0, misses: 0, firstOk: true, usedHint: false, noHints: false, noHintsNext: false,
    choice: null, gist: null, sum: null, remix: null, proved: 0, botWrong: {}, wallMode: 'text', sayMs: 0, lastSay: '',
  };
  for (const k of TEXT_KEYS) { G.read[k] = new Set(); G.stamps[k] = new Set(); }
  let run = 0, alive = true;
  const ok = (my) => my === run && alive;
  const it0 = () => G.item || {};
  const sentOf = (n, key = G.text) => (SENTS[key] || []).find((s) => s.n === n);

  // ── speech bubble (Wren, Quill or Static) ──
  const WHO = { wren: 'WREN', quill: 'QUILL', static: 'STATIC' };
  /** How long a lean balloon stays up (game ms): long enough to read it twice. */
  const balMs = (t) => Math.min(6500, 2600 + String(t || '').length * 55);
  function say(text, who = 'wren', mood = 'happy', o = {}) {
    if (S.lean) return leanSay(text, who, mood, o);
    G.lastSay = text || '';
    if (!text) { sayEl.style.display = 'none'; return; }
    sayEl.className = `eb-say is-${who}${o.model ? ' is-model' : ''}`;
    sayWho.textContent = WHO[who] || 'WREN';
    sayFace.innerHTML = portrait(who, mood, { size: 62 });
    sayT.innerHTML = o.html ? text : esc(text);
    sayEl.style.display = G.choice && !G.choice.mid ? 'none' : '';
    sayBub.classList.remove('is-new'); void sayBub.offsetWidth; sayBub.classList.add('is-new');
    hud.describe(o.html ? sayT.textContent : text);
    if (who === 'wren') wren.setMood(mood); else if (who === 'quill') quill.setMood(mood); else stat.setMood(mood);
    if (kit.settings.readAloud && !o.quiet) { try { sfx.say(o.html ? sayT.textContent : text, { rate: who === 'wren' ? 0.82 : who === 'quill' ? 1.05 : 1 }); } catch (_) { /* no speech */ } }
  }
  /** Lean: one balloon at a time (S.voice), no face and no name tag; its tail points at the speaker (Wren at the
   *  lighthouse on the left; Static and Quill out on the water to the right). */
  function leanSay(text, who, mood, o) {
    const t = o.html ? String(text || '') : leanLine(text || '', LEAN_SAY);
    G.lastSay = o.html ? String(text || '').replace(/<[^>]+>/g, '') : t;
    if (who === 'wren') wren.setMood(mood); else if (who === 'quill') quill.setMood(mood); else stat.setMood(mood);
    if (!t) { S.voice.clear(); return; }
    const side = who === 'wren' ? 'is-left' : 'is-right';
    S.voice.say('say', { on: () => {
      sayEl.className = `eb-say is-${who} ${side}${o.model ? ' is-model' : ''}`;
      if (o.html) sayT.innerHTML = t; else sayT.textContent = t;
      sayEl.style.display = G.choice && !G.choice.mid ? 'none' : '';
      sayBub.classList.remove('is-new'); void sayBub.offsetWidth; sayBub.classList.add('is-new');
    }, off: () => { sayEl.style.display = 'none'; } }, o.keep ? 0 : Math.max(o.ms || 0, balMs(G.lastSay)));
    hud.describe(G.lastSay);
    if (kit.settings.readAloud && !o.quiet) { try { sfx.say(G.lastSay, { rate: who === 'wren' ? 0.82 : who === 'quill' ? 1.05 : 1 }); } catch (_) { /* no speech */ } }
  }
  /** A line only the default screen says: in lean the instruction line already says it (doc 12: say it once). */
  function dSay(text, who, mood, o) { if (S.lean) { if (who === 'wren') wren.setMood(mood || 'happy'); return; } say(text, who, mood, o); }
  /** Lean: the ONE instruction line (the goal, never the keys). */
  function leanAsk(text, o = {}) {
    if (!S.lean) return;
    const plain = o.readText || String(text || '').replace(/<[^>]+>/g, '');
    S.instruct(text || '', { html: !!o.html, speak: o.speak, read: () => { try { sfx.say(plain, { rate: 0.85 }); } catch (_) { /* no speech */ } } });
  }
  /** Lean: the claim IS the instruction line ("Prove it: …"); the match model lights its words right there. */
  function claimLine(marks, o = {}) {
    const it = it0();
    if (!S.lean || !it.claim) return;
    const lead = isRemix ? '' : it.type === 'noProof' ? GOAL.noProof : (it.need || 1) > 1 ? GOAL.two : GOAL.prove;
    leanAsk(`${esc(lead)}“${claimHtml(it.claim, marks)}”`, { html: true, readText: it.claim, speak: o.speak });
  }
  const readMs = (s) => (rm() ? 900 : Math.min(4200, 1300 + String(s || '').length * 26));

  // ── the top row: the claim sail, a task card, the gist boat, FILED ──
  function setTop(o) {
    topEl.innerHTML = '';
    if (!o) return;
    if (o.kind === 'gist') {
      topEl.appendChild(mk('eb-gist', `${gistBoatSvg()}<div class="eb-gist__kept"></div><div class="eb-gist__n"><span>0</span><small>OF ${o.max} WORDS</small></div>`));
      if (S.lean) topEl.appendChild(crateEl);      // lean: the crate floats up beside the gist boat it may go on
      return;
    }
    // lean: the claim and the task are the instruction line; FILED is Quill's line (doc 12: no second box)
    if (S.lean) return;
    if (o.kind === 'filed') { topEl.appendChild(mk('eb-filed', `<b>FILED</b><span>${esc(o.text)}</span>`)); return; }
    const kcls = o.kind === 'bottle' ? ' is-bottle' : o.kind === 'two' ? ' is-two' : o.kind === 'task' ? ' is-task' : '';
    const el = mk('eb-sail' + (o.fresh && !rm() ? ' is-new' : ''), `${o.kind === 'bottle' ? bottleSvg() : boatSvg(o.hull)}<span class="eb-sail__k${kcls}">${esc(o.kicker)}</span><span class="eb-sail__t${o.kind === 'task' ? ' is-task' : ''}">${o.html || esc(o.text)}</span>${o.count ? `<span class="eb-sail__n">${esc(o.count)}</span>` : ''}`);
    topEl.appendChild(el);
  }
  const sailText = () => topEl.querySelector('.eb-sail__t');
  const sailCount = () => topEl.querySelector('.eb-sail__n');
  function claimHtml(claim, marks) {
    let i = -1;
    return String(claim).split(/(\s+)/).map((tok) => { if (/^\s+$/.test(tok) || !tok) return tok; i++; return marks && marks.has(i) ? `<mark class="eb-m">${esc(tok)}</mark>` : esc(tok); }).join('');
  }

  // ── the wall ──
  function sentenceHtml(s, marks) {
    const t = s.t;
    let a = -1, b = -1;
    const found = G.sigFound.some((x) => x.text === G.text && x.n === s.n);
    if (s.signal && (found || signalGlow)) { a = t.indexOf(s.signal); b = a + s.signal.length; }
    let pos = 0, wi = -1;
    return t.split(/(\s+)/).map((tok) => {
      const at = pos; pos += tok.length;
      if (!tok || /^\s+$/.test(tok)) return tok;
      wi++;
      let h = esc(tok);
      if (marks && marks.has(wi)) h = `<mark class="eb-m">${h}</mark>`;
      if (a >= 0 && at < b && at + tok.length > a) h = `<span class="eb-sig${found ? ' is-found' : ' eb-sigq'}">${h}</span>`;
      return h;
    }).join('');
  }
  const pageOf = (n) => (n === NONE ? G.page : typeof n === 'string' ? 1 : (sentOf(n) || {}).p || 1);
  function renderWall(flip) {
    if (G.wallMode === 'off') { wallEl.style.display = 'none'; return; }
    wallEl.style.display = '';
    wallEl.classList.toggle('is-dock', G.wallMode === 'dock');
    if (G.wallMode === 'dock') {
      const sm = G.sum;
      wallHead.innerHTML = S.lean ? '' : `<span class="eb-file">FOR THE SHOW</span><span class="eb-title">Three gists for the summary</span><span class="eb-count">${sm.picks.length} OF 3 IN ORDER</span>`;
      linesEl.innerHTML = it0().cards.map((c, k) => `<div class="eb-line is-card" data-s="c${k}"><span class="eb-line__mk">▶</span><span class="eb-line__n">${'ABC'[k]}</span><span class="eb-line__t">${esc(c)}</span><span class="eb-line__g"></span></div>`).join('');
    } else {
      const tx = C.texts[G.text];
      const paras = tx.paragraphs || [];
      const shownSet = G.shown && G.shown.length ? G.shown : paras.map((p, i) => i + 1);
      // lean: a gist shows one paragraph and no beam, so the wall needs no head (doc 12: show less)
      const noHead = S.lean && it0().type === 'gist';
      const shelf = S.lean ? '' : G.sigFound.filter((x) => x.text === G.text).map((x) => `<span class="eb-chip${x.fresh ? ' is-pop' : ''}${x.wob ? ' is-wob' : ''}">${esc(x.word)}</span>`).join('');
      G.sigFound.forEach((x) => { x.fresh = false; x.wob = false; });
      wallHead.innerHTML = noHead ? '' : `${S.lean ? '' : `<span class="eb-file">FILE ${fileNo(G.text)}</span>`}<span class="eb-title">${esc(tx.title || '')}</span>${shelf ? `<span class="eb-shelf">${shelf}</span>` : ''}<span class="eb-tabs">${paras.map((p, i) => `<span class="eb-tab${i + 1 === G.page ? ' is-cur' : ''}${shownSet.includes(i + 1) ? '' : ' is-off'}">¶${i + 1}</span>`).join('')}</span>`;
      const ss = (SENTS[G.text] || []).filter((s) => s.p === G.page);
      linesEl.innerHTML = ss.map((s) => `<div class="eb-line" data-s="${s.n}"><span class="eb-line__mk">▶</span><span class="eb-line__n">${s.n}</span><span class="eb-line__t">${sentenceHtml(s, G.match && G.match.n === s.n ? G.match.b : null)}</span><span class="eb-line__g"></span></div>`).join('');
    }
    if (flip && !rm()) { wallEl.classList.remove('is-flip'); void wallEl.offsetWidth; wallEl.classList.add('is-flip'); }
    G.rows = new Map(Array.from(linesEl.children).map((el) => [el.dataset.s.startsWith('c') ? el.dataset.s : Number(el.dataset.s), el]));
    updateWall();
    fitWall();
  }
  function updateWall() {
    const live = ['toy', 'read', 'sweep', 'judge'].includes(G.phase) || (G.busy && G.locked.length);
    for (const [n, el] of G.rows || []) {
      const lit = live && G.beam === n;
      const locked = G.locked.includes(n);
      el.classList.toggle('is-lit', lit && !locked);
      el.classList.toggle('is-locked', locked);
      el.classList.toggle('is-read', typeof n === 'number' && G.read[G.text].has(n));
      el.classList.toggle('is-covered', G.covered.has(n) && !lit);
      el.classList.toggle('is-near', G.near.has(n) && !lit && !locked);
      const stamped = typeof n === 'number' && G.stamps[G.text].has(n);
      el.classList.toggle('is-proof', stamped && !locked);
      const g = el.querySelector('.eb-line__g');
      let html = '';
      if (G.wallMode === 'dock') { const k = G.sum.picks.indexOf(Number(String(n).slice(1))); if (k >= 0) html = `<span class="eb-pick">${k + 1}</span>`; }
      else if (stamped && !locked) html = `<span class="eb-stamp${G.newStamp === n ? ' is-new' : ''}">PROOF</span>`;
      else if (locked) html = `<span class="eb-lampi">${lampSvg(20)}${S.lean ? '' : (it0().need || 1) > 1 ? `BEAM ${G.locked.indexOf(n) + 1}` : 'LOCKED'}</span>`;
      if (g.dataset.h !== html) { g.innerHTML = html; g.dataset.h = html; }
    }
    G.newStamp = null;
    const npOn = G.stopsL.includes(NONE) && ['sweep', 'judge'].includes(G.phase) || (G.busy && G.locked.includes(NONE));
    npEl.style.display = G.stopsL.includes(NONE) && G.wallMode === 'text' && !G.choice ? '' : 'none';
    npEl.classList.toggle('is-lit', npOn && G.beam === NONE && !G.locked.includes(NONE));
    npEl.classList.toggle('is-locked', G.locked.includes(NONE));
  }
  // Keep the whole paragraph on the wall: step the font down (24 → 19 px) only when it would not fit.
  const contentH = () => { let h = 12; for (const c of linesEl.children) h += c.offsetHeight + 3; return h - 3; };
  let fitH = -1;
  function fitWall() {
    if (wallEl.style.display === 'none') return;
    let fs = S.view.clientWidth < 900 ? 23 : 24;
    linesEl.style.setProperty('--fs', fs + 'px');
    let guard = 0;
    while (contentH() > linesEl.clientHeight && fs > (S.lean ? 18 : 19) && guard++ < 8) { fs--; linesEl.style.setProperty('--fs', fs + 'px'); }
    fitH = linesEl.clientHeight;
  }
  // the wall's box changes when the bubble, a card or the sail grows: fit again (checked every frame, cheap)
  const checkFit = () => { if (wallEl.style.display !== 'none' && (linesEl.clientHeight !== fitH || contentH() > fitH + 1)) fitWall(); };
  const ro = null;
  function setBeam(n, o = {}) {
    const p0 = G.page;
    G.beam = n; G.restT = 0; G.spoken = false;
    if (G.wallMode === 'text' && n !== NONE && typeof n === 'number') G.page = pageOf(n);
    if (G.page !== p0) renderWall(true);
    else updateWall();
    if (!o.quiet) { G.match = null; clearMarks(); }
  }
  function clearMarks() {
    if (topEl.querySelector('mark')) { const t = sailText(); if (t && it0().claim) t.innerHTML = claimHtml(it0().claim, null); }
    if (S.lean && G.lineMarks) { G.lineMarks = false; claimLine(null, { speak: false }); }
    if (linesEl.querySelector('mark')) for (const [n, el] of G.rows || []) { const s = typeof n === 'number' && sentOf(n); if (s) el.querySelector('.eb-line__t').innerHTML = sentenceHtml(s, null); }
  }
  /** The match: Wren sets the claim and the locked sentence(s) side by side; words that say the same idea glow in both. */
  function showMatch(ns, nothing) {
    const it = it0();
    if (!it.claim) return 0;
    const a = new Set();
    for (const n of [].concat(ns)) {
      const s = sentOf(n); if (!s) continue;
      const m = nothing ? { a: new Set(), b: new Set() } : matchWords(it.claim, s.t);
      m.a.forEach((x) => a.add(x));
      G.match = { n, b: m.b };
      const row = G.rows && G.rows.get(n);
      if (row) row.querySelector('.eb-line__t').innerHTML = sentenceHtml(s, m.b);
    }
    const t = sailText(); if (t) t.innerHTML = claimHtml(it.claim, a);
    claimLine(a, { speak: false }); G.lineMarks = a.size > 0;
    return a.size;
  }

  // ── the beam wedges (flat banana, ink outline: no glow) ──
  const _lp = { x: 0, y: 0 };
  function stepBeamSvg() {
    const targets = [];
    const live = ['toy', 'read', 'sweep', 'judge'].includes(G.phase) || G.busy;
    if (live && G.beam != null && G.wallMode !== 'off' && !G.hideBeam) {
      for (const n of G.locked) targets.push({ n, solid: true });
      if (!G.locked.includes(G.beam) && !G.busy) targets.push({ n: G.beam, solid: false });
    }
    const vr = S.view.getBoundingClientRect();
    S.project(LAMP_POS, _lp);
    let k = 0;
    for (const tg of targets) {
      if (k >= wedges.length) break;
      const el = tg.n === NONE ? npEl : G.rows && G.rows.get(tg.n);
      if (!el || !el.isConnected || el.offsetParent === null) continue;
      const r = el.getBoundingClientRect();
      const x = r.left - vr.left + 2, y0 = r.top - vr.top + 4, y1 = r.bottom - vr.top - 4;
      if (S.lean && tg.n === NONE) {
        // lean: the NO PROOF sign stands on its buoy below the lamp: the beam comes down onto the sign's top edge
        const p = wedges[k++], yt = r.top - vr.top + 3;
        p.setAttribute('points', `${(_lp.x - 6).toFixed(1)},${_lp.y.toFixed(1)} ${(r.left - vr.left + 6).toFixed(1)},${yt.toFixed(1)} ${(r.right - vr.left - 6).toFixed(1)},${yt.toFixed(1)} ${(_lp.x + 6).toFixed(1)},${_lp.y.toFixed(1)}`);
        p.setAttribute('fill', tg.solid ? K.banana : K.bananaHi); p.setAttribute('fill-opacity', tg.solid ? '0.6' : '0.45'); p.style.display = '';   // see-through: Wren stands under the lamp
        continue;
      }
      if (x < _lp.x + 20) continue;
      const p = wedges[k++];
      p.setAttribute('points', `${_lp.x.toFixed(1)},${(_lp.y - 6).toFixed(1)} ${x.toFixed(1)},${y0.toFixed(1)} ${x.toFixed(1)},${y1.toFixed(1)} ${_lp.x.toFixed(1)},${(_lp.y + 6).toFixed(1)}`);
      p.setAttribute('fill', tg.solid ? K.banana : K.bananaHi);
      p.setAttribute('fill-opacity', tg.solid ? '0.95' : '0.86');
      p.style.display = '';
    }
    for (; k < wedges.length; k++) wedges[k].style.display = 'none';
    const lm = G.dark ? K.grayShade : targets.some((t) => t.solid) ? K.bananaHi : K.banana;
    if (lampBall.userData.c !== lm) { lampBall.userData.c = lm; lampBall.material = S.mat(lm); }
  }

  // ── rail labels per phase ──
  function railSet(key, label, off) {
    const b = railBtn(key); if (!b) return;
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    S.rail.off(key, !!off);
  }
  /** Lean: keycap + one word (+ the lamp picture on LAMP); `hide` takes a key off the bar when it has no job now. */
  function leanKey(key, label, { off = false, hide = false, pic = false } = {}) {
    const b = railBtn(key); if (!b) return;
    if (b.hidden !== hide) b.hidden = hide;
    const pe = b.querySelector('.eb-kpic'); if (pe) pe.hidden = !pic;
    railSet(key, label, off);
  }
  function leanRail() {
    const ph = G.phase, it = G.item;
    if (ph === 'card' || ph === 'done' || ph === 'boot') {
      // under a card only its own button works: the keys leave the bar
      for (const k of ['left', 'right', 'space']) leanKey(k, '', { hide: true });
      S.hintKey(false);
    } else if (G.choice) {
      leanKey('left', 'BACK'); leanKey('right', 'NEXT'); leanKey('space', 'PICK');
    } else if (ph === 'gist') {
      leanKey('left', 'TOSS'); leanKey('right', 'KEEP'); leanKey('space', '', { hide: true });
    } else if (ph === 'judge') {
      leanKey('left', 'NOT IT'); leanKey('right', 'YES'); leanKey('space', 'ADD BEAM', { off: G.locked.length >= 2 || G.locked.includes(NONE) });
    } else {
      // sweeping (and the short beats in between: presses queue, so the keys stay awake)
      leanKey('left', 'BACK'); leanKey('right', 'NEXT'); leanKey('space', 'LAMP', { pic: true });
    }
    if (ph !== 'card' && ph !== 'done' && ph !== 'boot') S.hintKey(!!it && !isRemix && !G.noHints && it.type !== 'toy' && ph !== 'read');
    guideGlow();
  }
  function setRail() {
    if (S.lean) return leanRail();
    const ph = G.phase;
    if (G.choice) { railSet('left', '◀ CHOICE', false); railSet('right', 'CHOICE ▶', false); railSet('space', 'CHOOSE', false); }
    else if (ph === 'gist') { railSet('left', '◀ TOSS', false); railSet('right', 'KEEP ▶', false); railSet('space', 'LAMP', true); }
    else if (ph === 'judge') { railSet('left', '◀ NOT IT', false); railSet('right', 'YES ▶', false); railSet('space', '+ BEAM', G.locked.length >= 2 || G.locked.includes(NONE)); }
    else {
      const live = ph === 'toy' || ph === 'read' || ph === 'sweep';
      railSet('left', '◀ BACK', !live); railSet('right', 'NEXT ▶', !live); railSet('space', 'LAMP', !live);
    }
    guideGlow();
  }
  function scanKeys() {
    if (G.choice) return ['left', 'right', 'space'];
    if (G.phase === 'gist') return ['left', 'right'];
    if (S.lean && (G.phase === 'card' || G.phase === 'done')) return ['space'];
    return ['left', 'right', 'space'];
  }
  function guideGlow() {
    for (const k of ['left', 'right', 'space']) S.rail.glow(k, false);
    // taught one at a time (spec §2): NEXT, then BACK in the toy; the LAMP in the first guided claim
    if (G.phase === 'toy') { const k = G.toyPresses < 2 ? 'right' : G.toyPresses < 4 ? 'left' : !G.toyLamp ? 'space' : null; if (k) S.rail.glow(k, true); }
  }

  // ── sounds (each with a caption and a visible twin) ──
  // The lighthouse is the instrument: BACK / NEXT turn the lamp with a soft motor hum (its pitch rises sweeping on and
  // falls sweeping back), the LAMP locks with a ka-CHUNK and the lens rings, proof is the ship's bell, a true-but-not-
  // proof sentence sends the boat bonking into a buoy (and a gull), and NO PROOF is the harbor buoy's bell.
  // Own recipes on the engine's buses (docs/design/09 §3); captions as before.
  const V = gameVoices(sfx);
  const E = sfx.engine;
  const pen = (n) => (E && E.pen ? E.pen(n) : 60 + n * 2);
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function cap(id, ms = 1100) { if (caps[id]) hud.caption(caps[id], ms); }
  let sweepN = 0;
  function sWhum(dir) {
    const f = hz(pen(dir > 0 ? 2 : 1) - 12);
    V.play('ui', ({ T, N }) => {
      T({ type: 'sawtooth', f: f * (dir > 0 ? 0.94 : 1.06), f1: f, pt: 0.12, a: 0.025, h: 0.05, d: 0.16, g: 0.07, filt: { type: 'lp', f: 900, q: 1 } });   // the motor
      T({ f: f * 2, a: 0.02, h: 0.05, d: 0.14, g: 0.08 });
      N({ color: 'pink', a: 0.05, d: 0.16, g: 0.12, filt: { type: 'bp', f: dir > 0 ? 600 : 1500, f1: dir > 0 ? 1500 : 600, ft: 0.18, q: 1.2 } });   // the beam moving through the fog
      N({ d: 0.005, g: 0.08, filt: { type: 'hp', f: 3000 } });
    }, { gain: 1.4 });
    if (sweepN++ < 6) cap('sweep', 700);
  }
  function sBump() { sfx.play('bump'); }
  /** LAMP: the shutter's ka-CHUNK, then the lens rings (sol′ with a glass partial, a slow shimmer). */
  function sClunk() {
    const f = hz(pen(7));
    V.play('feedback', ({ T, N }) => {
      N({ d: 0.008, g: 0.24, filt: { type: 'hp', f: 2400 } });
      T({ type: 'triangle', f: 270, f1: 175, pt: 0.04, a: 0.001, d: 0.08, g: 0.28, at: 0.035 });
      N({ color: 'pink', d: 0.07, g: 0.22, at: 0.035, filt: { type: 'bp', f: 800, q: 1 } });
      T({ f, a: 0.004, d: 0.9, g: 0.09, at: 0.06, vib: { rate: 5.5, cents: 8, delay: 0.2 } });
      T({ f: f * 2.76, a: 0.002, d: 0.35, g: 0.025, at: 0.06 });
      T({ f: f * 0.5, f1: f * 0.5 * 1.012, pt: 0.6, a: 0.05, d: 0.6, g: 0.04, at: 0.06 });   // the light coming up
    }, { rev: 0.25 });
    cap('lock', 900);
  }
  /** Proof: the ship's bell, struck once (twice for a two-beam proof). */
  function sDing(twice) {
    V.play('feedback', ({ T, N }) => {
      for (const at of twice ? [0, 0.17, 0.48, 0.65] : [0, 0.17]) {
        const f = hz(pen(at > 0.3 ? 10 : 8));                                        // sol′ sol′ (do″ do″)
        N({ d: 0.006, g: 0.1, at, filt: { type: 'hp', f: 3200 } });
        T({ f, a: 0.001, d: 1.0, g: 0.13, at }); T({ f: f * 2.0, a: 0.001, d: 0.5, g: 0.04, at }); T({ f: f * 2.76, a: 0.001, d: 0.22, g: 0.03, at });
      }
    }, { rev: 0.35, gain: 1.6 });
    cap('proof', 1200);
  }
  /** The boat bonks a buoy: a hollow rubber BONK and a sheepish little honk. */
  function sHonk() {
    V.play('feedback', ({ T, N }) => {
      T({ type: 'triangle', f: 280, f1: 150, pt: 0.06, a: 0.001, d: 0.14, g: 0.3 });
      T({ f: 560, f1: 330, pt: 0.05, a: 0.001, d: 0.08, g: 0.1 });
      N({ color: 'pink', d: 0.06, g: 0.2, filt: { type: 'bp', f: 520, q: 1.4 } });
    });
    sfx.play('horn', { at: V.now + 0.22, gain: 0.8 });
    cap('bonk', 1200);
  }
  function sGull() {
    V.play('world', ({ T, N }) => {
      for (const [at, f] of [[0, 1260], [0.2, 1180], [0.34, 1300]]) {
        T({ type: 'sawtooth', f, f1: f * 0.66, pt: 0.12, a: 0.008, d: 0.11, g: 0.11, at, filt: { type: 'bp', f: 1750, q: 2.6 }, vib: { rate: 26, cents: 55 } });
        T({ f: f * 2, f1: f * 1.3, pt: 0.11, a: 0.006, d: 0.07, g: 0.03, at });
        N({ d: 0.025, g: 0.05, at, filt: { type: 'bp', f: 3200, q: 1.4 } });
      }
    }, { gain: 2.4, extra: true });
    cap('gull', 1300);
  }
  function sBzz() {
    V.play('world', ({ T }) => {
      T({ type: 'sawtooth', f: 230, f1: 260, pt: 0.9, a: 0.08, h: 0.6, d: 0.3, g: 0.08, filt: { type: 'bp', f: 1000, q: 3 }, vib: { rate: 7, cents: 90 }, am: { rate: 38, depth: 0.5 } });
    }, { gain: 5 });
    cap('beehive', 1500);
  }
  function sPlip() {
    V.play('world', ({ T }) => { T({ f: 700, f1: 1400, pt: 0.04, a: 0.001, d: 0.07, g: 0.14 }); T({ f: 900, f1: 1800, pt: 0.04, a: 0.001, d: 0.06, g: 0.09, at: 0.09 }); }, { rev: 0.3, gain: 1.6 });
    cap('bottle', 1100);
  }
  /** NO PROOF: the harbor buoy's bell tolls (a soft one when the beam only rests on the buoy). */
  function buoyToll(big) {
    sfx.play('buoyBell', { gain: big ? 1 : 0.4 });
    if (big) kit.after(1000, () => sfx.play('buoyBell', { gain: 0.6 }));
    if (!rm() || big) { npEl.classList.remove('is-bell'); void npEl.offsetWidth; npEl.classList.add('is-bell'); kit.after(1050, () => npEl.classList.remove('is-bell')); }
  }
  function sDark() { buoyToll(true); cap('dark', 1400); }
  function sThunk() {
    V.play('feedback', ({ T, N }) => { T({ type: 'triangle', f: 230, f1: 150, pt: 0.04, a: 0.001, d: 0.08, g: 0.26 }); N({ color: 'pink', d: 0.05, g: 0.2, filt: { type: 'bp', f: 750, q: 1 } }); N({ d: 0.006, g: 0.12, filt: { type: 'hp', f: 2600 } }); });
    cap('keep', 900);
  }
  function sSplash() {
    V.play('world', ({ T, N, r }) => {
      T({ f: 600, f1: 190, pt: 0.05, a: 0.001, d: 0.06, g: 0.18 });
      N({ a: 0.004, d: 0.28, g: 0.26, filt: { type: 'bp', f: 2500, f1: 900, ft: 0.26, q: 0.9 } });
      for (let k = 0; k < 3; k++) { const f = 1100 + r() * 900; T({ f, f1: f * 1.6, pt: 0.03, a: 0.001, d: 0.05, g: 0.05, at: 0.15 + k * 0.09 }); }
    }, { rev: 0.2 });
    cap('toss', 900);
  }
  function sGlug() {
    V.play('world', ({ T }) => { for (const [at, f] of [[0, 330], [0.22, 280], [0.42, 240]]) T({ type: 'triangle', f, f1: f * 0.6, pt: 0.12, a: 0.004, d: 0.14, g: 0.2, at }); });
    cap('low', 1300);
  }
  function sStamp() {
    V.play('feedback', ({ T, N }) => {
      T({ type: 'triangle', f: 240, f1: 140, pt: 0.05, a: 0.001, d: 0.1, g: 0.3 });
      N({ color: 'pink', d: 0.06, g: 0.3, filt: { type: 'bp', f: 1100, q: 0.9 } });
      N({ d: 0.008, g: 0.18, filt: { type: 'hp', f: 2600 } });
    });
    kit.after(120, () => sfx.play('great'));
    cap('stamp', 1300);
  }
  function sStatic() { sfx.play('staticZap'); cap('static', 900); }
  /** The dark buoy coughs a sentence up like a fish: two little hollow coughs. */
  function sCough() {
    V.play('feedback', ({ T, N }) => { for (const at of [0, 0.16]) { N({ color: 'pink', a: 0.005, d: 0.08, g: 0.26, at, filt: { type: 'bp', f: 900, q: 1.6 } }); T({ type: 'triangle', f: 300, f1: 220, pt: 0.05, a: 0.003, d: 0.07, g: 0.12, at }); } });
  }
  /** The gist with a hole in it: a soft hum where the missing words go. */
  function sHum() {
    V.play('world', ({ S }) => { S({ type: 'triangle', f: hz(pen(0)), a: 0.08, s: 0.45, r: 0.2, g: 0.08, vib: { rate: 5, cents: 15, delay: 0.1 } }); }, { at: V.now + 0.3, gain: 2 });
  }
  /** The locked sentence rings white for a moment, in time with the lens (a fade with less motion). */
  function ringRow(n) {
    const row = n === NONE ? null : G.rows && G.rows.get(n); if (!row) return;
    row.classList.remove('is-ring'); void row.offsetWidth; row.classList.add('is-ring');
    kit.after(600, () => row.classList.remove('is-ring'));
  }
  // Reading mode (the music's bed only, low) while the file, a claim or a question is up.
  let readHeld = false;
  function readingHold(on) {
    on = !!on && alive;
    if (on === readHeld || !E || !E.music) return;
    readHeld = on; try { E.music.reading(on); } catch (_) { /* no music */ }
  }
  const READ_PHASES = new Set(['read', 'sweep', 'busy', 'gist', 'judge', 'won']);

  // ── the claim boat ──
  function boatIn(my, look) {
    G.boatK = (G.boatK == null ? 0 : G.boatK + 1) % claimBoats.length;
    claimBoats.forEach((b, i) => { b.g.visible = i === G.boatK; });
    BOAT.on = true; BOAT.x = BOAT_HOME[0] + 9; BOAT.z = BOAT_HOME[2] + 1.5; BOAT.ry = 0; BOAT.roll = 0; BOAT.scratch = 0;
    gull.obj.visible = false; G.gullOn = false;
    void look;
    if (rm()) { BOAT.x = BOAT_HOME[0]; BOAT.z = BOAT_HOME[2]; return Promise.resolve(); }
    return kit.tween(BOAT, { x: BOAT_HOME[0], z: BOAT_HOME[2] }, 900, 'out').then(() => void my);
  }
  async function boatHome(my) {
    if (rm()) { BOAT.on = false; claimBoats.forEach((b) => { b.g.visible = false; }); return; }
    await kit.tween(BOAT, { x: BOAT_DOCK[0] + 1.6, z: BOAT_DOCK[2] + 0.6 }, 900, 'inOut');
    if (!ok(my)) return;
    S.burst([BOAT_DOCK[0] + 1.6, 1.2, BOAT_DOCK[2] + 0.6], { count: 22, up: 6, speed: 5, colors: [K.banana, K.bananaHi, K.lime, K.white] });
    wren.hop(0.8);
  }
  async function boatBonk(my) {
    if (rm()) { sHonk(); return; }
    await kit.tween(BOAT, { x: BONK_BUOY[0] - 1.6, z: BONK_BUOY[2] + 0.4 }, 650, 'in');
    if (!ok(my)) return;
    sHonk(); S.bump(3); S.hitPause(80); BOAT.roll = 1;
    G.bonkT = 1;
    S.burst([BONK_BUOY[0] - 0.6, 1.0, BONK_BUOY[2]], { count: 10, up: 4, speed: 3, colors: [K.white, K.window] });
    await kit.after(250);
    if (!ok(my)) return;
    G.gullOn = true; gull.obj.visible = true; sGull();
    await kit.tween(BOAT, { x: BOAT_HOME[0], z: BOAT_HOME[2] }, 900, 'inOut');
  }

  // ── flow ──
  function playList(lv) {
    const skip = (C.trim && C.trim[lv.id]) || (useTrim ? TRIM[lv.id] : null) || [];
    return lv.items.filter((d, i) => !d.spicy && !skip.includes(i));
  }
  const BEAM_TYPES = new Set(['prove', 'noProof', 'signal']);
  function slots() {
    let beams = 0, np = 0, beamsFull = 0;
    levels.forEach((lv) => { for (const d of lv.items) if (d.scored !== false && BEAM_TYPES.has(d.type)) beamsFull++; for (const d of playList(lv)) { if (d.scored === false) continue; if (BEAM_TYPES.has(d.type)) beams++; if (d.type === 'noProof') np++; } });
    return { beams: Math.max(1, beams), noProof: np, beamsFull: Math.max(1, beamsFull) };
  }
  function start() {
    const my = ++run;
    hud.level(0, 0);
    if (isRemix) return remixStart(my);
    if (ctx.level > 1) {
      G.li = Math.min(levels.length - 1, Math.max(0, (ctx.level || 1) - 1)); G.toyDone = true;
      // the crew read these files in earlier levels: their dots stay lit
      const used = new Set(); levels.slice(0, G.li).forEach((lv) => lv.items.forEach((d) => { if (d.text) used.add(d.text); }));
      for (const k of used) for (const s of SENTS[k] || []) G.read[k].add(s.n);
    }
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.li];
    G.ii = 0; G.list = playList(lv);
    hud.level(G.li + 1, levels.length);
    hud.title(`${qTitle} · ${lv.name}`);
    const first = G.list[0];
    if (first && first.type === 'toy' && !G.toyDone) return itemStart(my);
    G.phase = 'card'; setRail();
    if (S.lean && !(G.rows && G.rows.size)) wallEl.style.display = 'none';   // no empty wall behind the first card
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || lv.goal || '', lv.goal && lv.goal !== lv.newIdea ? { text: lv.goal, small: true } : null],
      keys: [{ key: 'space', label: 'PLAY', primary: true }] });
    if (!ok(my)) return;
    if (G.list[0] && G.list[0].type === 'toy') G.ii = 1;
    itemStart(my);
  }
  function resetItemUI() {
    G.locked = []; G.covered = new Set(); G.near = new Set(); G.match = null; G.dark = false; G.hideBeam = false;
    closeChoice(); crateEl.style.display = 'none'; G.gist = null; G.sum = null;
    G.wallMode = 'text'; gull.obj.visible = false; G.gullOn = false;
    BOT.on = false; bottleG.visible = false;
    BOAT.on = false; claimBoats.forEach((b) => { b.g.visible = false; });
  }
  async function itemStart(my, o = {}) {
    const def = o.def || G.list[G.ii];
    if (!def) return levelDone(my);
    const it = Object.assign({}, def, { li: G.li, ii: G.ii, id: def.id || `${G.li + 1}.${G.ii + 1}` });
    G.item = it;
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.misses = 0; G.queue = []; G.busy = false; G.firstOk = true; G.usedHint = false;
    G.noHints = !!G.noHintsNext; G.noHintsNext = false; G.nopes = 0;
    S.notYet.reset();
    resetItemUI();
    if (it.text) setText(it.text);
    G.phase = 'busy'; setRail();
    const handler = { toy: toyStart, prove: claimStart, noProof: claimStart, signal: signalStart, gist: gistStart, mainIdea: cardItem, support: cardItem, structure: cardItem, summary: summaryStart }[it.type];
    if (!handler) { G.ii++; return itemStart(my); }
    return handler(my);
  }
  function setText(key) {
    G.text = C.texts[key] ? key : TEXT_KEYS[0];
    S.hud.set('file', `${fileNo(G.text)}/${TEXT_KEYS.length}`);
  }
  function record(o = {}) {
    const it = it0();
    if (isRemix || it.scored === false) return;
    G.log.push({ li: G.li, id: it.id, beam: BEAM_TYPES.has(it.type), first: !!o.first, noProof: it.type === 'noProof', caught: !!o.caught });
    counters();
  }
  function counters() {
    if (S.lean) return;                 // lean: no counters during play (the level card shows FIRST TRY)
    S.hud.set('proved', G.proved);
    S.hud.set('first', G.log.filter((r) => r.beam && r.first).length);
  }
  async function finishItem(my, text, who = 'wren') {
    const it = it0();
    G.phase = 'won'; G.busy = true; setRail();
    sfx.good(); S.bump(2);
    S.burst([LH.x + 1, 6, LH.z + 2], { count: 26, up: 8, speed: 6, colors: CLIPS });
    wren.setMood('proud'); stat.hop(0.5);
    counters();
    const line = text != null ? text : it.after;
    if (line) say(line, who, 'proud');
    await kit.after(readMs(line));
    if (!ok(my)) return;
    G.busy = false;
    nextItem(my);
  }
  function nextItem(my) {
    if (isRemix) return remixAgain(my);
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
    G.phase = 'card'; resetItemUI(); setRail(); say(''); setTop(null); renderWall();
    if (G.li + 1 < levels.length) {   // the card plays levelClear
      if (S.lean) S.hud.set('first', rs.length ? `${firsts}/${rs.length}` : null);   // the one count, on the card
      await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: levels[G.li].name, stars: [stars, 3],
        lines: [levels[G.li].newIdea || '', rs.length && !S.lean ? { text: `Right on the first try: ${firsts} of ${rs.length}.`, small: true } : null],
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
    const firstLocks = G.log.filter((r) => r.beam && r.first).length;
    const noProofCaught = G.log.filter((r) => r.noProof && r.caught).length;
    const stars = starsFor({ firstLocks, beams: sl.beams, beamsFull: sl.beamsFull, noProofCaught, noProofSlots: sl.noProof }, C.stars || {});
    G.phase = 'done'; setRail();
    S.burst([LH.x, 9, LH.z], { count: 60, up: 10, speed: 9, colors: CLIPS });
    wren.setMood('proud'); quill.hop(1); stat.hop(1);
    if (!G.completed) { G.completed = true; ctx.complete({ stars, score: firstLocks, data: { firstLocks, noProofCaught, gists: (G.gists || []).slice() } }); }
    const need2 = Math.max(1, Math.ceil((firstNum((C.stars || {}).two, 12) / sl.beamsFull) * sl.beams));
    const next = stars < 2 ? `For more stars: lock the proof on the first try (${firstLocks} of ${sl.beams} today, ${need2} for two stars).` : stars < 3 ? `For three stars: catch every NO PROOF claim with no hint (${noProofCaught} of ${sl.noProof} today).` : 'Every beam pointed at real proof!';
    await kit.cards.finish({ stars, score: firstLocks, title: 'Both files are FILED!', lines: S.lean ? [stars < 3 ? next : (C.done || FALLBACK.done)] : [C.done || FALLBACK.done, next] });
    if (!ok(my)) return;
    const spicy = levels.flatMap((lv, li) => lv.items.map((d) => ({ d, li }))).find((x) => x.d.spicy);
    if (spicy && !G.spicyDone) {
      G.phase = 'card';
      const k = await S.card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY!', title: 'Two files, two shapes', lines: [spicy.d.ask || '', { text: 'A bonus card: think about the signal words in each file.', small: true }],
        keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'right', label: 'PLAY AGAIN' }] });
      if (!ok(my)) return;
      if (k === 'space') { G.spicyDone = true; G.li = spicy.li; G.list = [spicy.d]; G.ii = 0; G.afterSpicy = true; return itemStart(my); }
    }
    restart(my);
  }
  function restart(my) { G.li = 0; G.toyDone = true; G.log = []; G.proved = 0; counters(); levelStart(my); }

  // ── first read: the beam must rest on every sentence once (spec §3) ──
  const unread = () => G.stopsL.filter((n) => typeof n === 'number' && !G.read[G.text].has(n));
  async function readGate(my, line) {
    if (!unread().length) return true;
    G.phase = 'read'; setRail();
    const nAll = G.stopsL.filter((n) => typeof n === 'number').length;
    setTop({ kind: 'task', kicker: 'FIRST READ', text: 'Read the file out loud, one sentence each. Rest the beam on every sentence.', fresh: true, count: `${nAll - unread().length} / ${nAll}` });
    leanAsk(GOAL.read); readCount();
    say(line || LINES.readNew, 'wren', 'happy');
    renderWall();
    await new Promise((res) => { G.readRes = res; });
    if (!ok(my)) return false;
    G.phase = 'busy'; setRail();
    if (S.lean) S.progress(null);
    sfx.play('great');
    say(LINES.readDone, 'wren', 'proud');
    await kit.after(rm() ? 500 : 1100);
    return ok(my);
  }
  function markRead(n) {
    if (typeof n !== 'number' || G.read[G.text].has(n) || G.wallMode !== 'text') return;
    G.read[G.text].add(n);
    sfx.play('count', { i: Math.min(9, G.read[G.text].size), gain: 0.55 });   // each read sentence ticks one step up the scale
    updateWall();
    if (G.phase === 'read' && !unread().length && G.readRes) { const r = G.readRes; G.readRes = null; r(); }
    if (G.phase === 'toy' && !unread().length) { setTop({ kind: 'task', kicker: 'FILE READ', text: 'Every sentence read! Sweep and lock some more, or wait a moment.' }); if (S.lean) { S.progress(null); leanAsk(GOAL.toy); } }
    else if (G.phase === 'toy' || G.phase === 'read') { const c = sailCount(); if (c) c.textContent = `${G.stopsL.filter((x) => typeof x === 'number').length - unread().length} / ${G.stopsL.filter((x) => typeof x === 'number').length}`; if (G.phase === 'read' || G.toyRead) readCount(); }
  }
  /** Lean: the one readout during a first read, at the end of the instruction line ("4 of 15 read"). */
  function readCount() {
    if (!S.lean) return;
    const nAll = G.stopsL.filter((x) => typeof x === 'number').length;
    S.progress(`${nAll - unread().length} of ${nAll} read`);
  }

  // ── L1 toy: free sweep on the lighthouse file, then the first read ──
  function toyStart(my) {
    const it = it0();
    setText(it.text || TEXT_KEYS[0]);
    G.shown = null; G.stopsL = stops(C.texts[G.text], null, false); G.page = 1; G.beam = G.stopsL[0];
    G.phase = 'toy'; G.toyT = 0; G.toyPresses = 0; G.toyLamp = 0;
    hud.title(`${qTitle} · free play`);
    setTop({ kind: 'task', kicker: 'FREE PLAY', text: it.prompt || LINES.toyGo, fresh: true });
    leanAsk(GOAL.toy);
    say(LINES.toyWren, 'wren', 'happy');
    renderWall(); setRail();
    void my;
  }
  async function endToy() {
    const my = run;
    G.phase = 'card'; G.toyDone = true; setRail();
    say(it0().after || '', 'wren', 'proud');
    if (!S.lean) S.shout('LIGHTS ON!', [LH.x, LAMP_Y + 2.4, LH.z], { color: K.banana, size: 44 });
    await kit.after(rm() ? 400 : 1000);
    if (!ok(my)) return;
    await S.card({ kind: 'toyEnd', kicker: S.lean ? null : 'THE LIGHTHOUSE FILES', title: 'Evidence Beam!', lines: S.lean ? ['Now the claim boats come in. Only proof brings a boat home.'] : [it0().after || 'The beam reads one sentence at a time. The lamp locks it.', 'Now the claim boats come in. Only proof brings a boat home.'],
      keys: [{ key: 'space', label: "LET'S GO", primary: true }] });
    if (!ok(my)) return;
    if (levels[G.li]) hud.title(`${qTitle} · ${levels[G.li].name}`);
    G.ii++;
    itemStart(my);
  }

  // ── prove / noProof: a claim boat (or Static's bottle) ──
  const withNone = (it) => isRemix || it.type === 'noProof' || G.li >= 1;
  async function claimStart(my) {
    const it = it0();
    G.shown = null; G.stopsL = stops(C.texts[G.text], null, withNone(it)); G.beam = G.stopsL[0]; G.page = 1;
    setTop(null); renderWall();
    if (!(await readGate(my))) return;
    G.beam = G.stopsL[0]; G.page = 1; renderWall();
    const bottle = it.type === 'noProof';
    if (bottle) {
      BOT.on = true; BOT.t = 1; bottleG.visible = true; sPlip(); stat.hop(0.9); sStatic();
      if (!rm()) kit.tween(BOT, { t: 0 }, 1300, 'inOut'); else BOT.t = 0;
      dSay(it.story || 'A bottle bobs up from Static with a claim inside.', 'static', 'happy', { quiet: true });
      await kit.after(rm() ? 400 : 1000);
      if (!ok(my)) return;
    }
    const kicker = bottle ? 'BOTTLE FROM STATIC' : (it.need || 1) > 1 ? (it.mainIdea ? 'MAIN IDEA · TWO BEAMS' : 'CLAIM · TWO BEAMS') : 'CLAIM';
    setTop({ kind: bottle ? 'bottle' : (it.need || 1) > 1 ? 'two' : 'claim', kicker, text: it.claim, fresh: true, hull: BOAT_LOOKS[(G.ii + G.li) % 3].hull });
    G.lineMarks = false; claimLine(null, { speak: false });
    if (!bottle) await boatIn(my);
    if (!ok(my)) return;
    if (kit.settings.readAloud) { try { sfx.say(`Claim: ${it.claim}`, { rate: 0.85 }); } catch (_) { /* no speech */ } }
    const line = it.prompt || (bottle ? LINES.bottleGo : (it.need || 1) > 1 ? LINES.twoGo : LINES.claimGo[(G.li + G.ii) % LINES.claimGo.length]);
    // lean: the claim on the line says the goal; Wren only speaks when she teaches something new (a guided step)
    if (S.lean && !it.prompt) dSay(line, 'wren', 'happy');
    else say(line, 'wren', 'happy', { quiet: !!kit.settings.readAloud });
    G.phase = 'sweep'; setRail(); updateWall();
  }
  async function judgeClaim(my) {
    const it = it0();
    const res = judgeLock(it, G.locked, SENTS[G.text]);
    const n = G.locked[G.locked.length - 1];
    G.busy = true; G.phase = 'busy'; setRail(); updateWall();
    if (res === 'oneMore') {
      sfx.play('spark'); cap('proof', 900);
      say(L('oneMore'), 'wren', 'happy');
      G.busy = false; G.phase = 'sweep'; setRail(); updateWall();
      return;
    }
    if (res === 'proof' || res === 'proofTwo') {
      const ns = res === 'proof' ? [n] : G.locked.filter((x) => typeof x === 'number');
      sDing(res === 'proofTwo');
      for (const x of ns) { G.stamps[G.text].add(x); G.newStamp = x; }
      showMatch(ns);
      updateWall();
      G.proved++;
      record({ first: G.firstOk, caught: false });
      say(res === 'proof' ? L('proof', { n }) : L('proofTwo', { a: ns[0], b: ns[1] }), 'wren', 'proud');
      await kit.after(rm() ? 500 : 900);
      if (!ok(my)) return;
      const sail = topEl.querySelector('.eb-sail'); if (sail && !rm()) sail.classList.add('is-home');
      await boatHome(my);
      if (!ok(my)) return;
      G.locked = []; updateWall();
      return finishItem(my);
    }
    if (res === 'noProofRight') {
      G.dark = true; sDark();
      record({ first: G.firstOk, caught: G.firstOk && !G.usedHint });
      G.proved++;
      npEl.classList.add('is-right');
      say(L('noProofRight'), 'wren', 'proud');
      // the bottle is corked and floats back to Static, who shrugs
      if (!rm()) { await kit.tween(BOT, { t: 1 }, 900, 'inOut'); } else BOT.t = 1;
      if (!ok(my)) return;
      stat.setMood('surprised'); stat.squash(0.3); sPlip();
      await kit.after(rm() ? 400 : 700);
      if (!ok(my)) return;
      npEl.classList.remove('is-right');
      G.locked = []; G.dark = false; updateWall();
      return finishItem(my);
    }
    if (res === 'isMainIdea') {
      sfx.play('spark', { combo: 2 });
      say(it.mainIdeaSay || L('oneMore'), 'wren', 'surprised');
      await kit.after(readMs(it.mainIdeaSay));
      if (!ok(my)) return;
      return unlockLast(my);
    }
    // the misses: funny first, then the match model
    G.firstOk = false; G.misses++;
    let line;
    if (res === 'noProofWrong') {
      npEl.classList.add('is-cough'); NPB.cough = 1; sCough();
      hud.caption(LINES.cough, 1600);
      S.burst([NPB_AT[0], 1.4, NPB_AT[2]], { count: 12, up: 6, speed: 3, colors: [K.white, K.whiteShade] });
      line = L('noProofWrong');
      await kit.after(rm() ? 300 : 700);
      npEl.classList.remove('is-cough');
    } else if (res === 'shouldBeNoProof') {
      BOAT.scratch = 1; BOT.wob = 1; hud.caption(LINES.scratch, 1600); sfx.play('hint');
      showMatch(n, true);
      line = L('shouldBeNoProof');
      await kit.after(rm() ? 300 : 900);
    } else {
      const s = sentOf(n);
      if (s && s.shiny && (it.twist === 'staticBeehive' || it.decoys)) {
        // Static's favorite sentence: Static claps its paws, a tiny glass beehive floats by with one bee
        stat.setMood('proud'); stat.hop(1.2); sStatic();
        HIVE.float = 0.0001; sBzz();
      }
      await boatBonk(my);
      if (!ok(my)) return;
      showMatch(n);
      line = res === 'decoy' ? ((it.decoySay || {})[n] || L('trueNotProof')) : L(res);
    }
    if (!ok(my)) return;
    say(line, 'wren', 'puzzled', { model: true });
    await kit.after(readMs(line) + 600);
    if (!ok(my)) return;
    unlockLast(my, true);
  }
  function unlockLast(my, miss) {
    G.locked.pop();
    G.busy = false; G.phase = 'sweep'; setRail(); updateWall();
    if (miss && G.misses >= 2 && !G.noHints) autoHint();
    void my;
  }

  // ── signal: lock a sentence with a signal word, then say how the paragraph is built ──
  async function signalStart(my) {
    const it = it0();
    G.shown = it.showParagraphs || [it.paragraph || 1];
    G.stopsL = stops(C.texts[G.text], G.shown, false); G.beam = G.stopsL[0]; G.page = G.shown[0];
    setTop(null); renderWall();
    if (!(await readGate(my))) return;
    G.beam = G.stopsL[0]; G.page = G.shown[0]; renderWall();
    setTop({ kind: 'task', kicker: 'SIGNAL WORDS', text: it.ask, fresh: true });
    leanAsk(it.ask, { speak: false });
    say('Find the small word that ties ideas together. Lock its sentence.', 'wren', 'happy', { quiet: true });
    if (kit.settings.readAloud) { try { sfx.say(it.ask, { rate: 0.85 }); } catch (_) { /* no speech */ } }
    G.phase = 'sweep'; setRail(); updateWall();
  }
  async function judgeSig(my) {
    const it = it0();
    const n = G.locked[G.locked.length - 1];
    const res = judgeSignal(it, n);
    G.busy = true; G.phase = 'busy'; setRail(); updateWall();
    if (res === 'signalWrong') {
      G.firstOk = false; G.misses++;
      sfx.miss(); S.bump(2);
      const row = G.rows.get(n); if (row) { row.classList.remove('is-bump'); void row.offsetWidth; row.classList.add('is-bump'); }
      say(L('signalWrong'), 'wren', 'puzzled');
      await kit.after(readMs(L('signalWrong')));
      if (!ok(my)) return;
      return unlockLast(my, true);
    }
    const s = sentOf(n);
    sDing(false);
    G.sigFound.push({ text: G.text, n, word: s.signal, fresh: true });
    G.proved++;
    record({ first: G.firstOk });
    renderWall();
    say(`${L('signalRight', { word: s.signal })} ${S.lean ? 'What job does it do?' : LINES.signalAsk}`, 'wren', 'proud');
    await kit.after(rm() ? 800 : 1900);
    if (!ok(my)) return;
    G.locked = []; updateWall();
    if (it.card) {
      const first = await cardLoop(my, { kicker: 'HOW IS IT BUILT?', ask: it.card.ask, choices: it.card.choices, answer: it.card.answer, kind: 'signal', keepWall: true }, async () => {
        const f = G.sigFound[G.sigFound.length - 1]; if (f) { f.wob = true; renderWall(); }
        say(L('structureWrong'), 'wren', 'puzzled');
        await kit.after(readMs(L('structureWrong')));
      });
      if (first == null) return;
    }
    finishItem(my);
  }

  // ── choice cards (main idea, key detail, structure) ──
  function closeChoice() { if (G.choice) { G.choice.box.remove(); G.choice = null; } }
  function choose(o) {
    return new Promise((resolve) => {
      closeChoice();
      const gone = o.gone || new Set();
      const col = o.choices.some((c) => String(c).length > 26);
      const mid = col && !o.keepWall;
      const cols = [K.bananaHi, K.limeHi, '#ffd3b5', '#ffffff'];
      const tilesHtml = `<div class="eb-choice__tiles">${o.choices.map((c, k) => `<div class="eb-tile${gone.has(k) ? ' is-gone' : ''}" style="--c:${cols[k % 4]}">${col ? `<span class="eb-tile__n">${k + 1}</span>` : ''}<span>${esc(c)}</span></div>`).join('')}</div>`;
      // lean: tiles only; the question is the instruction line and the key bar says BACK / NEXT / PICK
      const box = mk('eb-choice' + (col ? ' is-col' : ''), S.lean ? tilesHtml : `<div class="eb-choice__kick">${esc(o.kicker || 'CHOOSE')}</div><div class="eb-choice__ask">${esc(o.ask)}</div>
        ${tilesHtml}
        <div class="eb-choice__keys"><span class="s25-key">←</span><span class="s25-key">→</span> choose · <span class="s25-key">SPACE</span> LAMP picks</div>`);
      leanAsk(o.ask, { speak: false });
      if (mid) { G.wallMode = 'off'; renderWall(); midEl.appendChild(box); }
      else { botEl.appendChild(box); }
      sayEl.style.display = 'none'; npEl.style.display = 'none';
      if (S.lean) S.voice.clear();
      if (!o.keepTop) setTop(null);
      let sel = 0; while (gone.has(sel) && sel < o.choices.length - 1) sel++;
      G.choice = { box, sel, n: o.choices.length, answer: o.answer, kind: o.kind || 'card', gone, mid,
        done: (k) => { box.remove(); G.choice = null; if (mid) { G.wallMode = 'text'; renderWall(); } if (!S.lean) sayEl.style.display = G.lastSay ? '' : 'none'; else if (S.voice.current) sayEl.style.display = ''; setRail(); resolve(k); } };
      box.querySelectorAll('.eb-tile').forEach((t, k) => t.classList.toggle('is-on', k === sel));
      if (kit.settings.readAloud) { try { sfx.say(`${o.ask} ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`, { rate: 0.9 }); } catch (_) { /* no speech */ } }
      hud.describe(`${o.ask} ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`);
      setRail(); fitWall();
    });
  }
  function choiceKey(key) {
    const P = G.choice; if (!P) return;
    G.idle = 0;
    const tiles = P.box.querySelectorAll('.eb-tile');
    if (key === 'left' || key === 'right') {
      const dir = key === 'right' ? 1 : -1;
      for (let k = 0; k < P.n; k++) { P.sel = (P.sel + dir + P.n) % P.n; if (!P.gone.has(P.sel)) break; }
      tiles.forEach((t, k) => t.classList.toggle('is-on', k === P.sel));
      sfx.play('menuMove', { i: P.sel });
    } else if (key === 'space') {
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
  async function cardItem(my) {
    const it = it0();
    const texts = it.texts || [it.text];
    setText(texts[texts.length - 1]);
    G.shown = null; G.stopsL = []; G.beam = null; G.page = 1; G.wallMode = 'text';
    setTop(null); renderWall();
    const kicker = it.spicy ? 'SPICY!' : it.type === 'mainIdea' ? 'MAIN IDEA' : it.type === 'support' ? 'KEY DETAIL' : 'HOW IS IT BUILT?';
    dSay(it.ask, 'wren', 'happy', { quiet: true });
    await kit.after(rm() ? 200 : 500);
    if (!ok(my)) return;
    const ss = SENTS[G.text] || [];
    const first = await cardLoop(my, { kicker, ask: it.ask, choices: it.choices, answer: it.answer, kind: it.type }, async (k) => {
      const pick = norm(it.choices[k]).join(' ');
      let line = it.spicy ? LINES.spicyOff : it.type === 'support' ? LINES.supportOff : it.type === 'structure' ? L('structureWrong') : LINES.mainOff;
      if (it.type === 'mainIdea') {
        const s1 = ss.find((s) => s.n === 1), shiny = ss.find((s) => s.shiny);
        const near = (s) => s && (norm(s.t).join(' ').includes(pick) || pick.includes(norm(s.t).slice(-5).join(' ')));
        if (near(s1) || k === 0) line = L('mainFirst');
        if (near(shiny) || /beehive/i.test(it.choices[k])) { line = L('mainShiny'); stat.setMood('proud'); stat.hop(1.1); sStatic(); }
      }
      if (it.type === 'support' && /beehive/i.test(it.choices[k])) { stat.setMood('proud'); stat.hop(1.1); sStatic(); }
      say(line, 'wren', 'puzzled');
      await kit.after(readMs(line));
    });
    if (first == null) return;
    record({ first });
    finishItem(my);
  }

  // ── gist: word crates float past; NEXT keeps, BACK tosses; about ten words must be left ──
  function gistStart(my) {
    const it = it0();
    G.shown = [it.paragraph || 1]; G.stopsL = []; G.beam = null; G.page = it.paragraph || 1;
    renderWall();
    setTop({ kind: 'gist', max: it.maxWords || 10 });
    G.gist = { kept: it.tiles.map(() => false), seen: it.tiles.map(() => false), queue: it.tiles.map((t, i) => i), at: 0, firstPass: true, pass: 0, guidedLeft: it.guided ? 2 : 0 };
    for (let i = 0; i < CR.length; i++) CR[i].on = false;
    G.phase = 'gist'; setRail();
    renderGist();
    showCrate(true);
    leanAsk(GOAL.gist);
    if (!S.lean || it.guided) say(it.prompt || LINES.gistGo, 'wren', 'happy');
    void my;
  }
  function renderGist() {
    const g = G.gist, it = it0();
    const box = topEl.querySelector('.eb-gist'); if (!box) return;
    const kept = it.tiles.map((t, i) => ({ t, i })).filter((x) => g.kept[x.i]);
    box.querySelector('.eb-gist__kept').innerHTML = kept.map((x) => `<span class="eb-gc">${esc(x.t.t)}</span>`).join('');
    const w = kept.reduce((a, x) => a + wordsIn(x.t.t), 0);
    box.querySelector('.eb-gist__n span').textContent = w;
    box.classList.toggle('is-low', w > (it.maxWords || 10));
  }
  function showCrate(fresh) {
    const g = G.gist, it = it0();
    const i = g.queue[g.at];
    if (i == null) { crateEl.style.display = 'none'; return; }
    crateEl.style.display = '';
    crateEl.querySelector('.eb-crate__t').textContent = it.tiles[i].t;
    const cn = crateEl.querySelector('.eb-crate__n'); if (cn) cn.textContent = `CRATE ${g.at + 1} OF ${g.queue.length}`;
    crateEl.classList.remove('is-new'); void crateEl.offsetWidth; if (fresh !== false && !rm()) crateEl.classList.add('is-new');
    // the 3D crate bobs in front of the rock
    const c = CR[g.at % 3] || (CR[g.at % 3] = { x: 0, z: 0, y: 0, sink: 0, fly: 0, on: false, col: K.orangeHi });
    Object.assign(c, { x: BOAT_HOME[0] + 6, z: BOAT_HOME[2] + 0.8, y: 0, sink: 0, fly: 0, on: true, col: [K.orangeHi, K.orange, K.bananaHi][i % 3] });
    if (!rm()) kit.tween(c, { x: BOAT_HOME[0] + 0.5 }, 500, 'out'); else c.x = BOAT_HOME[0] + 0.5;
    c.cur = true;
    for (const o of CR) if (o !== c) o.cur = false;
    if (kit.settings.readAloud) { try { sfx.say(it.tiles[i].t, { rate: 0.9 }); } catch (_) { /* no speech */ } }
  }
  async function gistKey(key) {
    const g = G.gist, it = it0();
    const i = g.queue[g.at];
    if (i == null) return;
    const keep = key === 'right';
    g.kept[i] = keep; g.seen[i] = true;
    const c = CR.find((o) => o.cur);
    if (keep) { sThunk(); if (c) { c.fly = 0.0001; c.cur = false; } }
    else { sSplash(); if (c) { c.sink = 0.0001; c.cur = false; } S.burst([BOAT_HOME[0] + 0.5, 0.4, BOAT_HOME[2] + 0.8], { count: 10, up: 4, speed: 3, colors: [K.white, K.window] }); }
    renderGist();
    g.at++;
    if (g.guidedLeft > 0) { g.guidedLeft--; if (g.guidedLeft > 0) say(it.prompt || LINES.gistGo, 'wren', 'happy', { quiet: true }); }
    if (g.at < g.queue.length) { showCrate(); return; }
    // every crate has passed: read the kept words as a sentence
    crateEl.style.display = 'none';
    const my = run;
    G.busy = true; G.phase = 'busy'; setRail();
    const res = judgeGist(it, g.kept);
    const gg = gistOf(it.tiles, g.kept);
    await kit.after(rm() ? 200 : 450);
    if (!ok(my)) return;
    if (res === 'gistRight') {
      sDing(false); G.proved += 0;
      record({ first: g.firstPass });
      G.gists = (G.gists || []).concat([gg.text]);
      say(S.lean ? `${gg.words} words! Copy the gist onto your sheet.` : `“${gg.text}” ${L('gistRight', { n: gg.words })} ${LINES.recorder}`, 'wren', 'proud');
      if (kit.settings.readAloud) { try { sfx.say(gg.text, { rate: 0.85 }); } catch (_) { /* no speech */ } }
      await kit.after(rm() ? 1200 : 3200);
      if (!ok(my)) return;
      return finishItem(my);
    }
    g.firstPass = false; G.misses++;
    if (res === 'gistOver') {
      sGlug();
      say(L('gistOver', { n: gg.words }), 'wren', 'surprised');
      await kit.after(readMs(L('gistOver', { n: gg.words })));
      if (!ok(my)) return;
      g.queue = it.tiles.map((t, k) => k).filter((k) => g.kept[k]);
      say(LINES.gistRound, 'wren', 'happy');
    } else {
      // the gist is read aloud with a hum where the missing words go
      const holeText = it.tiles.map((t, k) => (g.kept[k] ? t.t : t.keep ? '___' : null)).filter(Boolean).join(' ');
      const box = topEl.querySelector('.eb-gist__kept');
      if (box) box.innerHTML = it.tiles.map((t, k) => (g.kept[k] ? `<span class="eb-gc">${esc(t.t)}</span>` : t.keep ? '<span class="eb-gc is-hole">? ? ?</span>' : '')).join('');
      sHum();
      say(S.lean ? 'The gist has a hole in it. What is missing?' : L('gistHole', { gist: holeText }), 'wren', 'puzzled');
      await kit.after(readMs(holeText) + 600);
      if (!ok(my)) return;
      g.queue = it.tiles.map((t, k) => k).filter((k) => !g.kept[k]);
      renderGist();
      say(LINES.gistBack, 'wren', 'happy');
    }
    g.at = 0; g.pass++;
    G.busy = false; G.phase = 'gist'; setRail();
    showCrate();
    if (G.misses >= 2 && !G.noHints) autoHint();
  }

  // ── summary (finale): lock three gist cards in the order of the file ──
  function summaryStart(my) {
    const it = it0();
    G.sum = { picks: [] };
    G.wallMode = 'dock'; G.shown = null;
    G.stopsL = it.cards.map((c, k) => `c${k}`); G.beam = G.stopsL[0];
    setTop({ kind: 'task', kicker: "QUILL'S SHOW", text: it.story || LINES.sumGo, fresh: true });
    renderWall();
    leanAsk(GOAL.summary);
    dSay(LINES.sumGo, 'quill', 'happy');
    G.phase = 'sweep'; setRail(); updateWall();
    void my;
  }
  async function summaryLock(my) {
    const it = it0(), sm = G.sum;
    const k = Number(String(G.beam).slice(1));
    const at = sm.picks.indexOf(k);
    if (at >= 0) { sm.picks.splice(at, 1); sfx.play('menuBack'); renderWall(); return; }
    sm.picks.push(k); sClunk();
    renderWall();
    if (sm.picks.length < it.cards.length) {
      const nx = G.stopsL.find((s) => !sm.picks.includes(Number(s.slice(1))));
      if (nx) setBeam(nx, { quiet: true });
      return;
    }
    G.busy = true; G.phase = 'busy'; setRail();
    await kit.after(rm() ? 200 : 500);
    if (!ok(my)) return;
    if (orderOk(it, sm.picks)) {
      const summary = sm.picks.map((x) => it.cards[x]).join(' ');
      sStamp(); S.bump(4);
      setTop({ kind: 'filed', text: LINES.filed });
      record({ first: G.firstOk });
      try { ctx.store.set('lighthouseFacts', { gists: (G.gists || []).slice(), summary, at: Date.now() }); } catch (_) { /* optional */ }
      if (S.lean) say('Filed! That is my summary for the show.', 'quill', 'proud', { quiet: true }); else say(summary, 'quill', 'proud');
      quill.hop(1.2);
      if (kit.settings.readAloud) { try { sfx.say(summary, { rate: 1.05 }); } catch (_) { /* no speech */ } }
      await kit.after(rm() ? 1600 : 4200);
      if (!ok(my)) return;
      return finishItem(my);
    }
    G.firstOk = false; G.misses++;
    sfx.miss();
    say(L('orderOff'), 'wren', 'puzzled');
    await kit.after(readMs(L('orderOff')));
    if (!ok(my)) return;
    sm.picks = []; renderWall();       // the cards slide back
    G.beam = G.stopsL[0];
    G.busy = false; G.phase = 'sweep'; setRail(); updateWall();
    if (G.misses >= 2 && !G.noHints) autoHint();
  }

  // ── input ──
  const LIVE = new Set(['toy', 'read', 'sweep', 'gist', 'judge']);
  function canAct() { return !S.cardOpen && !kit.cards.open && alive; }
  function onKey(key) {
    if (!canAct()) return;
    if (G.choice) { choiceKey(key); return; }
    const ph = G.phase;
    // presses during an animation queue (max 3); only BACK and NEXT, so a mashed LAMP never locks twice
    if (!LIVE.has(ph) || G.busy) { if (G.busy && key !== 'space' && G.queue.length < 3) G.queue.push(key); else sfx.tick(); return; }
    G.idle = 0;
    const my = run;
    if (ph === 'gist') { if (key === 'space') return nope('space', 'Crates: ◀ TOSS or KEEP ▶.'); return gistKey(key); }
    if (ph === 'judge') return remixJudge(my, key);
    if (ph === 'toy') G.toyPresses++;
    if (key === 'left' || key === 'right') {
      const dir = key === 'right' ? 1 : -1;
      const nb = step(G.beam, dir, G.stopsL);
      if (nb === G.beam) { sBump(); const row = G.beam === NONE ? npEl : G.rows && G.rows.get(G.beam); if (row) { row.classList.remove('is-bump'); void row.offsetWidth; row.classList.add('is-bump'); } guideGlow(); return; }
      sWhum(dir); if (nb === NONE) buoyToll(false); setBeam(nb);
      quill.squash(0.08); wren.squash(-0.05);
      guideGlow();
      return;
    }
    if (key === 'space') return lampKey(my);
  }
  function lampKey(my) {
    const it = it0(), ph = G.phase;
    if (ph === 'toy') {
      // a lock in free play: the lamp flashes, nothing is judged
      G.toyLamp++; sClunk(); G.locked = [G.beam]; updateWall(); ringRow(G.beam); lens.userData.spin = 3;
      if (!S.lean) S.shout('CLUNK!', [LH.x, LAMP_Y + 2.2, LH.z], { color: K.banana, size: 36 });
      kit.after(650, () => { if (G.phase === 'toy') { G.locked = []; updateWall(); } });
      guideGlow();
      return;
    }
    if (ph === 'read') { sfx.play('bump'); say(LINES.readFirst, 'wren', 'happy'); return; }
    if (G.wallMode === 'dock') return summaryLock(my);
    if (G.locked.includes(G.beam)) { G.locked.splice(G.locked.indexOf(G.beam), 1); sfx.play('latchOff'); hud.caption(LINES.unlocked, 800); updateWall(); return; }
    if (isRemix) { G.locked.push(G.beam); sClunk(); ringRow(G.beam); return remixLocked(my); }
    // the first guided claim teaches the LAMP: a lock on a sentence that is not the proof is not judged (right: null)
    if (it.guided && G.li === 0 && it.type === 'prove' && !(it.accept || []).includes(G.beam)) { nope('space', LINES.guidedLamp); return; }
    G.locked.push(G.beam); sClunk(); ringRow(G.beam); lens.userData.spin = 3;
    if (it.type === 'signal') return judgeSig(my);
    return judgeClaim(my);
  }
  function nope(key, text) {
    S.notYet(key, { right: null, shout: false });
    if (!S.lean) S.shout('NOT YET!', [LH.x + 1, LAMP_Y - 1.5, LH.z + 2], { color: K.redHi, size: 34 });
    wren.squash(0.15);
    if (text) say(text, 'wren', 'puzzled');
  }
  function flushQueue() {
    if (G.busy || !G.queue.length || !LIVE.has(G.phase)) return;
    const k = G.queue.shift();
    kit.after(30, () => onKey(k));
  }
  const offs = [];
  for (const k of ['left', 'right', 'space']) offs.push(keys.on(k, () => onKey(k)));
  offs.push(keys.on('f', () => onHint()));

  // ── hints (F): Static's four rungs, the ladder fits the step on screen ──
  const ladderKey = () => {
    const it = it0();
    return ({ prove: 'prove', noProof: 'noProof', signal: 'signal', gist: 'gist', mainIdea: 'main', support: 'main', structure: 'signal', summary: 'summary' })[it.type] || 'prove';
  };
  function autoHint() { if (G.rung < 1) { G.rung = 1; G.rungAt = kit.time; G.usedHint = true; staticPoint(); } }
  async function staticPoint() {
    const lad = hintsCfg[ladderKey()] || [];
    if (lad[0]) hud.caption(lad[0].replace(/[()]/g, ''), 3000);
    G.usedHint = true;
    stat.setMood('surprised'); sStatic();
    for (let k = 0; k < 3; k++) { stat.hop(0.8, 260); await kit.after(330); if (!alive) return; }
    stat.setMood('happy');
    if (kit.settings.readAloud && G.lastSay) { try { sfx.say(G.lastSay); } catch (_) { /* no speech */ } }
  }
  function onHint() {
    if (!canAct()) return;
    const ph = G.phase;
    if (ph === 'toy') { say('Try every pad: NEXT, BACK and the LAMP!', 'wren', 'happy'); return; }
    if (ph === 'read') { say(LINES.readFirst, 'wren', 'happy'); return; }
    if (isRemix) { say(LINES.remixAsk, 'wren', 'happy'); return; }
    if (!G.item || !(LIVE.has(ph) || G.choice)) return;
    if (G.noHints) { say(LINES.allYours, 'static', 'happy'); return; }
    if (G.rung > 0 && kit.time - G.rungAt < 3) { stat.squash(0.3); say(LINES.hintWait, 'static', 'happy'); return; }
    const lad = hintsCfg[ladderKey()] || [];
    G.usedHint = true;
    if (G.rung >= 4) { say(lad[3] || '', 'static', 'happy'); return; }
    G.rung++; G.rungAt = kit.time;
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) say(lad[1] || '', 'static', 'happy');
    else if (G.rung === 3) say(lad[2] || '', 'wren', 'happy', { model: true });
    else { say(lad[3] || '', 'static', 'proud'); staticNarrows(); }
  }
  function staticNarrows() {
    // rung 4: Static does one step and you finish; the next item is done alone
    const it = it0();
    G.noHintsNext = true;
    stat.hop(1.0);
    const P = G.choice;
    if (P) {
      const wrongs = Array.from({ length: P.n }, (_, k) => k).filter((k) => k !== P.answer && !P.gone.has(k));
      for (const x of wrongs.slice(0, it.type === 'signal' || it.type === 'structure' || it.type === 'mainIdea' ? 2 : 1)) { P.gone.add(x); P.box.querySelectorAll('.eb-tile')[x].classList.add('is-gone'); }
      if (P.gone.has(P.sel)) choiceKey('right');
      sfx.play('whooshDown', { dur: 0.3 });
      return;
    }
    if (G.phase === 'gist' && G.gist) {
      // Static tosses one detail for you
      const g = G.gist, i = g.queue[g.at];
      if (i != null && !it.tiles[i].keep) { gistKey('left'); return; }
      const later = g.queue.slice(g.at + 1).find((k) => !it.tiles[k].keep);
      if (later != null) { g.queue = g.queue.filter((k) => k !== later); g.kept[later] = false; sSplash(); showCrate(false); }
      return;
    }
    if (G.wallMode === 'dock' && G.sum && !G.sum.picks.length) { G.sum.picks.push(it.answerOrder[0]); renderWall(); return; }
    const nums = G.stopsL.filter((n) => typeof n === 'number');
    if (it.type === 'noProof') {
      // Static lights the two closest sentences: is either one proof, or is there none?
      const sc = nums.map((n) => ({ n, k: matchWords(it.claim, sentOf(n).t).b.size })).sort((a, b) => b.k - a.k || a.n - b.n).slice(0, 2);
      G.near = new Set(sc.map((x) => x.n));
    } else {
      const keep = new Set((it.accept || []).concat(it.acceptAll || [], it.acceptAny || []));
      const cand = nums.filter((n) => !keep.has(n) && (it.type !== 'signal' || !sentOf(n).signal));
      G.covered = new Set(cand.filter((n, k) => k % 2 === 0));
    }
    updateWall();
  }

  // ── remix: Claim maker ──
  async function remixStart(my) {
    hud.title(`${qTitle} · Claim maker`);
    hud.level(1, 1);
    const saved = (ctx.store && ctx.store.get(remixCfg.saveKey, [])) || [];
    G.phase = 'card'; setRail();
    const k = await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: 'Claim maker', lines: [remixCfg.ask || LINES.remixAsk, { text: remixCfg.rule || 'The game counts claims proved. It never judges a claim.', small: true },
      saved.length ? { text: `Claims proved so far: ${saved.length}.`, small: true } : null],
    keys: [{ key: 'space', label: (C.texts[TEXT_KEYS[0]].title || 'FILE 1').toUpperCase().slice(0, 18), primary: true }].concat(TEXT_KEYS[1] ? [{ key: 'right', label: 'FILE 2' }] : []) });
    if (!ok(my)) return;
    G.remix = { text: k === 'right' && TEXT_KEYS[1] ? TEXT_KEYS[1] : TEXT_KEYS[0], proved: saved.length };
    remixRound(my);
  }
  function remixRound(my) {
    resetItemUI();
    G.item = { type: 'prove', id: 'remix', text: G.remix.text, scored: false, need: 2 };
    setText(G.remix.text);
    G.shown = null; G.stopsL = stops(C.texts[G.text], null, true); G.beam = G.stopsL[0]; G.page = 1;
    renderWall();
    setTop({ kind: 'claim', kicker: 'YOUR CLAIM', text: 'Claim maker: say your claim out loud. Partner: sweep the beam and lock the proof.', fresh: true, hull: K.green });
    boatIn(my);
    leanAsk(GOAL.remix);
    dSay(LINES.remixAsk, 'wren', 'happy');
    G.phase = 'sweep'; setRail(); updateWall();
  }
  function remixLocked(my) {
    G.phase = 'judge'; setRail(); updateWall();
    leanAsk(GOAL.judge);
    dSay(LINES.remixJudge, 'wren', 'happy');
    void my;
  }
  async function remixJudge(my, key) {
    if (key === 'space') {
      if (G.locked.length >= 2 || G.locked.includes(NONE)) { nope('space'); return; }
      G.phase = 'sweep'; setRail(); updateWall();
      leanAsk(GOAL.remix);
      say('Partner: sweep to the second sentence and tap the LAMP.', 'wren', 'happy');
      return;
    }
    if (key === 'left') {
      sfx.play('menuBack');
      G.locked = []; G.phase = 'sweep'; setRail(); updateWall();
      leanAsk(GOAL.remix);
      say(LINES.remixTalk, 'wren', 'puzzled');
      return;
    }
    // NEXT: that is the proof the claim maker meant
    G.busy = true; G.phase = 'busy'; setRail();
    const ns = G.locked.slice();
    sDing(ns.length > 1);
    for (const x of ns) if (typeof x === 'number') { G.stamps[G.text].add(x); G.newStamp = x; }
    updateWall();
    G.remix.proved++;
    const rec = { text: G.remix.text, locks: ns, at: Date.now() };
    try { const arr = ctx.store.get(remixCfg.saveKey, []); const list = Array.isArray(arr) ? arr : []; list.unshift(rec); ctx.store.set(remixCfg.saveKey, list.slice(0, remixCfg.maxSaved || 5)); } catch (_) { /* optional */ }
    say(ns.includes(NONE) ? 'No proof in the file! Now say why, out loud.' : LINES.remixYes, 'wren', 'proud');
    S.hud.set('proved', G.remix.proved);
    if (!ns.includes(NONE)) await boatHome(my);
    await kit.after(rm() ? 800 : 1800);
    if (!ok(my)) return;
    G.busy = false;
    remixAgain(my);
  }
  async function remixAgain(my) {
    if (!G.completed) { G.completed = true; ctx.progress(1, 'a claim was proved'); ctx.complete({ stars: 3, score: G.remix ? G.remix.proved : 1, data: { remix: true } }); }
    G.phase = 'card'; setRail();
    const k = await S.card({ kind: 'remixNext', kicker: 'REMIX', title: 'Another claim?', lines: ['Swap jobs: the partner makes the next claim.', { text: `Claims proved: ${G.remix ? G.remix.proved : 1}.`, small: true }],
      keys: [{ key: 'space', label: 'NEW CLAIM', primary: true }, { key: 'right', label: 'OTHER FILE' }] });
    if (!ok(my)) return;
    if (k === 'right' && TEXT_KEYS[1]) G.remix.text = G.remix.text === TEXT_KEYS[0] ? TEXT_KEYS[1] : TEXT_KEYS[0];
    remixRound(my);
  }

  // ── per frame ──
  S.onFrame((dt, t) => {
    readingHold(READ_PHASES.has(G.phase) || !!G.choice);
    // the beam rests on a sentence: the read dot lights, and Read to me says it after 1.5 s
    if (typeof G.beam === 'number' && LIVE.has(G.phase) && !G.busy) {
      G.restT += dt / ts();
      const dwell = kit.settings.easyInput ? 0.15 : 0.7;
      if (G.restT >= dwell) markRead(G.beam);
      if (kit.settings.readAloud && !G.spoken && G.restT >= 1.5) { G.spoken = true; const s = sentOf(G.beam); if (s) { try { sfx.say(s.t, { rate: 0.85 }); } catch (_) { /* no speech */ } } }
    }
    checkFit();
    placeNpBuoy();
    stepBeamSvg();
    // lighthouse: the lens turns, faster after a lock
    lens.userData.spin = Math.max(0.6, (lens.userData.spin || 0.6) - dt * 2);
    if (!rm()) lens.rotation.y += dt * lens.userData.spin;
    // buoys bob; the dark NO PROOF buoy coughs
    let nb = 0;
    const all = BUOYS.concat([[NPB_AT[0], NPB_AT[2], K.grayDeep], [STATIC_AT[0], STATIC_AT[2], K.banana]]);
    NPB.cough = Math.max(0, NPB.cough - dt * 2.2);
    all.forEach(([x, z, col], i) => {
      const isNp = i === BUOYS.length, isSt = i === BUOYS.length + 1;
      const big = isSt ? 1.5 : isNp ? 1.25 : 1;
      let y = rm() ? 0 : Math.sin(t * 1.4 + i * 1.7) * 0.12;
      if (isNp) y += Math.sin(NPB.cough * Math.PI) * 0.8;
      if (i === 0 && G.bonkT > 0) y += Math.sin(G.bonkT * Math.PI * 3) * 0.25 * G.bonkT;
      const rz = rm() ? 0 : Math.sin(t * 1.1 + i) * 0.08;
      buoyBody.set(nb, x, 0.35 + y, z, big, big, big, 0, col, 0, rz);
      buoyBand.set(nb, x, 0.5 + y, z, big, big, big, 0, isNp ? K.banana : K.white, 0, rz);
      buoyTop.set(nb, x, isSt ? -3 : 1.25 * big + y, z, big, big, big, 0, col, 0, rz);
      nb++;
    });
    G.bonkT = Math.max(0, (G.bonkT || 0) - dt * 1.5);
    buoyBody.count(nb); buoyBand.count(nb); buoyTop.count(nb); buoyBody.commit(); buoyBand.commit(); buoyTop.commit();
    // the claim boat rocks; after a bonk a gull rides the sail; for a NO PROOF claim it scratches its mast
    BOAT.roll = Math.max(0, BOAT.roll - dt * 1.4); BOAT.scratch = Math.max(0, BOAT.scratch - dt * 0.9);
    claimBoats.forEach((b) => {
      if (!b.g.visible) return;
      b.g.position.set(BOAT.x, rm() ? 0 : Math.sin(t * 1.6) * 0.08, BOAT.z);
      b.g.rotation.x = rm() ? 0 : Math.sin(t * 1.3) * 0.05;
      b.g.rotation.z = rm() ? 0 : Math.sin(t * 1.1) * 0.05 + Math.sin(BOAT.roll * 12) * BOAT.roll * 0.25 + Math.sin(BOAT.scratch * 30) * BOAT.scratch * 0.12;
    });
    if (G.gullOn) { gull.obj.visible = true; gull.obj.position.x = BOAT.x + 0.45; gull.obj.position.z = BOAT.z + 0.15; gull.y0 = 3.4; }
    waitBoats.forEach((b, i) => { b.g.position.y = rm() ? 0 : Math.sin(t * 1.2 + i * 2) * 0.08; b.g.rotation.z = rm() ? 0 : Math.sin(t + i) * 0.05; });
    // fog drifts; gulls circle far out
    fogPts.forEach((p, i) => { p.x += p.v * dt * (rm() ? 0.2 : 1); if (p.x > 26) p.x = -26; fog.set(i, p.x, p.y, p.z, p.s * 1.7, p.s * 0.55, p.s); });
    fog.count(fogN); fog.commit();
    for (const fg of flyGulls) { fg.a += dt * 0.35; fg.s.obj.position.x = fg.cx + Math.cos(fg.a) * fg.r; fg.s.obj.position.z = -15 + Math.sin(fg.a) * 2.5; fg.s.y0 = 9.5 + Math.sin(fg.a * 2) * 0.6; }
    // Static's beehive floats by with one bee after the beehive decoy
    if (HIVE.float > 0) { HIVE.float += dt * 0.25; const k = HIVE.float; hiveG.position.set(HIVE.x - k * 14, 0.6 + Math.sin(k * 9) * 0.15, HIVE.z + Math.sin(k * 3) * 1.4); if (k >= 1) { HIVE.float = 0; hiveG.position.set(HIVE.x, HIVE.y, HIVE.z); } }
    bee.position.set(0.6 + Math.cos(t * 5) * 0.35, 0.9 + Math.sin(t * 7) * 0.15, 0.3 + Math.sin(t * 5) * 0.35);
    // Static's bottle bobs up, then floats back
    if (BOT.on) {
      // the bottle travels between Static (t = 1) and the lighthouse (t = 0), bobbing
      const u = BOT.t, x0 = BOAT_HOME[0] + 1.2, z0 = BOAT_HOME[2] + 0.4, x1 = STATIC_AT[0] - 1.2, z1 = STATIC_AT[2] + 0.6;
      bottleG.position.set(x0 + (x1 - x0) * u, 0.35 + Math.sin(u * Math.PI) * 1.2 + (rm() ? 0 : Math.sin(t * 2) * 0.1), z0 + (z1 - z0) * u);
      BOT.wob = Math.max(0, (BOT.wob || 0) - dt * 0.8);
      cork.visible = !!G.dark || G.phase === 'won'; bottleG.rotation.z = 0.5 + (rm() ? 0 : Math.sin(t * 1.7) * 0.15 + Math.sin(t * 26) * BOT.wob * 0.35);
    }
    // gist crates: the current one bobs, a kept one hops toward the gist boat, a tossed one sinks
    let nc = 0;
    for (const c of CR) {
      if (!c.on) continue;
      let y = 0.35 + (rm() ? 0 : Math.sin(t * 2 + c.x) * 0.08), x = c.x, z = c.z, s = 1;
      if (c.fly > 0) { c.fly += dt * 1.6; y += Math.sin(Math.min(1, c.fly) * Math.PI) * 3; x += c.fly * 6; z -= c.fly * 4; if (c.fly >= 1) c.on = false; }
      if (c.sink > 0) { c.sink += dt * 1.4; y -= c.sink * 1.4; s = Math.max(0.1, 1 - c.sink * 0.6); if (c.sink >= 1) c.on = false; }
      if (c.on || c.fly || c.sink) crateIns.set(nc++, x, y, z, s, s, s, Math.sin(t + c.x) * 0.2, c.col);
    }
    crateIns.count(nc); crateIns.commit();
    // characters alive at idle: Wren polishes, Quill mouths the lit sentence, Static bobs on its buoy
    wren.obj.material.rotation = rm() ? 0 : Math.sin(t * 1.4) * 0.04;
    quill.obj.material.rotation = rm() ? 0 : Math.sin(t * 2.1) * 0.05;
    stat.y0 = 1.12 + (rm() ? 0 : Math.sin(t * 1.4 + 4.2) * 0.12);
    // idle: Static points by itself after 30 s (reading takes time)
    const it = G.item;
    if ((G.phase === 'sweep' || G.phase === 'gist' || G.choice) && it && !it.guided && !G.noHints && !S.cardOpen && !G.busy && !isRemix) {
      G.idle += dt;
      if (G.idle > 30 * ts()) { G.idle = 0; autoHint(); }
    }
    if (G.phase === 'toy') {
      G.toyT += dt / ts();
      const sec = (it && it.seconds) || 15;
      if (G.toyT >= sec && !G.toyRead) { G.toyRead = true; if (unread().length) { setTop({ kind: 'task', kicker: 'FIRST READ', text: LINES.toyRead, count: `${G.stopsL.length - unread().length} / ${G.stopsL.length}` }); leanAsk(GOAL.read); readCount(); say(LINES.toyWren2, 'wren', 'happy'); } }
      if (!G.busy && G.toyT >= sec && !unread().length && S.settled(2000)) { G.phase = 'card'; endToy(); }
    }
    flushQueue();
  });

  // ── test hooks ──
  const hooks = {
    state() {
      const it = G.item;
      return { level: G.li + 1, item: G.ii, id: it && it.id, type: it && it.type, text: G.text, paragraph: G.page, beam: G.beam, locked: G.locked.slice(),
        kept: G.gist ? G.gist.kept.slice() : null, phase: G.phase, busy: G.busy, firstLocks: G.log.filter((r) => r.beam && r.first).length,
        noProofCaught: G.log.filter((r) => r.noProof && r.caught).length, read: G.read[G.text] ? G.read[G.text].size : 0, choice: G.choice ? { kind: G.choice.kind, sel: G.choice.sel, answer: G.choice.answer } : null,
        completed: G.completed, mode: ctx.mode, card: S.cardKind || (kit.cards.open ? kit.cards.current : null), played: G.list.length, stats: S.stats() };
    },
    get level() { return G.li + 1; },
    win() {
      run++; S.closeCard(); kit.cards.close(); if (G.choice) G.choice.done(0);
      const sl = slots(); G.log = [];
      for (let k = 0; k < sl.beams; k++) G.log.push({ li: 5, id: 'w' + k, beam: true, first: true, noProof: k < sl.noProof, caught: k < sl.noProof });
      G.completed = false; G.busy = false; finish();
    },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const press = async (k) => { await keys.press(k, 40); await kit.after(50); };
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 200, 40); continue; }
        if (G.choice) { const P = G.choice; const want = P.answer; await press(P.sel === want ? 'space' : want > P.sel ? 'right' : 'left'); continue; }
        if (G.busy || !LIVE.has(G.phase)) { await kit.after(60); continue; }
        const k = botKey();
        if (!k || k === 'wait') { await kit.after(90); continue; }
        await press(k);
        await kit.after(70);
      }
      return G.completed;
    },
  };
  function botKey() {
    const it = it0(), ph = G.phase;
    if (ph === 'judge') return 'right';
    if (ph === 'gist') {
      const g = G.gist, i = g.queue[g.at];
      if (i == null) return 'wait';
      // one over-full gist in level 4, so the "rides low" path runs
      if (G.li === 3 && g.firstPass && !G.botWrong.gist && !it.tiles[i].keep) { G.botWrong.gist = true; return 'right'; }
      return it.tiles[i].keep ? 'right' : 'left';
    }
    if (ph === 'toy' || ph === 'read') {
      if (typeof G.beam === 'number' && !G.read[G.text].has(G.beam)) return 'wait';
      if (ph === 'toy' && !G.toyLamp && G.toyPresses >= 2) return 'space';
      const un = unread();
      if (!un.length) return 'wait';
      const at = G.stopsL.indexOf(G.beam);
      const after = un.find((n) => G.stopsL.indexOf(n) > at);
      return after != null ? 'right' : 'left';
    }
    if (ph !== 'sweep') return 'wait';
    let target;
    if (G.wallMode === 'dock') target = `c${it.answerOrder[G.sum.picks.length]}`;
    else if (isRemix) target = G.locked.length ? null : G.stopsL[1];
    else if (it.type === 'noProof') target = NONE;
    else if (it.type === 'signal') { const a = it.accept.slice().sort((x, y) => Math.abs(G.stopsL.indexOf(x) - G.stopsL.indexOf(G.beam)) - Math.abs(G.stopsL.indexOf(y) - G.stopsL.indexOf(G.beam))); target = a[0]; }
    else {
      // one deliberate decoy lock in levels 2 and 5 (true, but not proof), so the bonk and the match model run
      if ((G.li === 1 || G.li === 4) && it.decoys && it.decoys.length && !it.guided && !G.botWrong[G.li]) target = it.decoys[0];
      else {
        const pool = it.acceptAll || it.acceptAny || it.accept || [];
        target = pool.find((n) => !G.locked.includes(n));
      }
    }
    if (target == null) return 'wait';
    if (target === G.beam) { if (!(G.li === 1 || G.li === 4) || !(it.decoys || []).includes(target)) return 'space'; G.botWrong[G.li] = true; return 'space'; }
    return G.stopsL.indexOf(target) > G.stopsL.indexOf(G.beam) ? 'right' : 'left';
  }

  window.__game = hooks;
  start();

  return {
    destroy() {
      readingHold(false); alive = false; run++;
      V.destroy();
      for (const off of offs) off();
      if (ro) ro.disconnect();
      closeChoice();
      if (kit.el) kit.el.classList.remove('eb-on');
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() {},
    resume() { if (G.lastSay && kit.settings.readAloud && G.phase !== 'done') { try { sfx.say(G.lastSay); } catch (_) { /* no speech */ } } },
  };
}
