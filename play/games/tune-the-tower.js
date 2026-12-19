// MAKEY MAKEY WORLD — play/games/tune-the-tower.js  ·  "Tune the Tower" (sci-06 Make Waves, 4-PS4-1; connects 4-PS3-2)
// Spec: docs/curriculum/games/tune-the-tower.md. Content: web/data/quests/sci-06.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js, in the clip
// palette of docs/design/08 §5 (daylight, ink outlines, light toy chips), inside the green science bezel.
//
// The model (spec §1): the tower pond at Spark Works, a long narrow toy pond seen from the side through a glass wall.
// A paddle at the left rolls waves to the right, under a buoy with a bell, to the white Weather Tower. TALL / SHORT
// change only the height (rest line to crest); STRETCH / SQUEEZE change only the spacing (crest to crest: 2, 3 or 5
// crests between the paddle and the tower). Every wave rolls at one speed. SEND plays the wave as a hum (taller is
// louder, squeezed is higher) and sends it to the tower; a lime front rides the wave there and the tower judges it
// against the bent wire on its long white sign (drawn at the pond's own scale, right above it, so the two can be
// laid one over the other). The buoy bobs up and down and never leaves its mark; its bell rings only for a tall wave.
//
// Play length (spec author's note: 27 items is tight for an 18-minute play beat). The game plays 22 of the 26 core
// items by default (TRIM below drops one repeat per level: the third match of level 2 (tall, squeezed → medium), the
// third match of level 3 (short, squeezed → medium), the "which wave is loud and low" pick of level 4, and the
// "which wave bobs the buoy more often" card of level 5; every tool and both rule cards stay). ?all=1 plays every
// item. The star threshold ("10 of 14 waves on the first SEND") scales to the waves actually played.
//
// Pure, DOM-free functions are exported for Node tests: same, step, judgeSend, presses, soundOf, describe, kOf,
// surface, crests, buoy, bellRings, starsFor, parseWave, selfTest
//   node -e "import('./web/play/games/tune-the-tower.js').then(m=>console.log(m.selfTest(require('./web/data/quests/sci-06.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';
import { drawTo as drawCast } from '../../shared/cast.js';

export const meta = {
  id: 'tune-the-tower', title: 'Tune the Tower', pathway: 'sci',
  controls: ['up', 'down', 'left', 'right', 'space'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure core ───────────────────────────────────────────
export const HEIGHTS = ['short', 'medium', 'tall'];
export const SPACINGS = ['stretched', 'medium', 'squeezed'];
const hIx = (w) => HEIGHTS.indexOf(w && w.height);
const sIx = (w) => SPACINGS.indexOf(w && w.spacing);
/** The world's pond, in stage units (the pure core uses the same numbers as the picture). */
export const GEOM = Object.freeze({
  x0: -12, L: 24, v: 8, buoyX: 0, bell: 1.55,
  amp: Object.freeze({ short: 0.6, medium: 1.2, tall: 1.9 }),
  crests: Object.freeze({ stretched: 2, medium: 3, squeezed: 5 }),
});
export const same = (a, b) => !!a && !!b && a.height === b.height && a.spacing === b.spacing;
const KEY_DID = { up: 'taller', down: 'shorter', right: 'squeezed', left: 'stretched' };
/** One pad press. Returns the next wave with `did`: taller | shorter | squeezed | stretched | edge | locked | none. */
export function step(wave, key, lock) {
  const w = { height: wave.height, spacing: wave.spacing };
  const did = KEY_DID[key];
  if (!did) return { ...w, did: 'none' };
  const isH = key === 'up' || key === 'down';
  if ((isH && lock === 'height') || (!isH && lock === 'spacing')) return { ...w, did: 'locked' };
  const d = key === 'up' || key === 'right' ? 1 : -1;
  if (isH) { const i = hIx(w) + d; if (i < 0 || i > 2) return { ...w, did: 'edge' }; w.height = HEIGHTS[i]; }
  else { const i = sIx(w) + d; if (i < 0 || i > 2) return { ...w, did: 'edge' }; w.spacing = SPACINGS[i]; }
  return { ...w, did };
}
/** 'match' | 'heightOff' | 'spacingOff' | 'bothOff' (heightOff: only the height is off). */
export function judgeSend(wave, target) {
  const h = wave.height === target.height, s = wave.spacing === target.spacing;
  return h && s ? 'match' : s ? 'heightOff' : h ? 'spacingOff' : 'bothOff';
}
/** The fewest pad presses from one wave to another. */
export const presses = (a, b) => Math.abs(hIx(a) - hIx(b)) + Math.abs(sIx(a) - sIx(b));
const SOUND = {
  loudness: { short: 'quiet', medium: 'medium', tall: 'loud' }, pitch: { stretched: 'low', medium: 'middle', squeezed: 'high' },
  hz: { stretched: 90, medium: 135, squeezed: 180 }, gain: { short: 0.25, medium: 0.55, tall: 1 }, sendSeconds: 1.5,
};
/** { loud, pitch, hz, gain }: height alone sets loud and gain; spacing alone sets pitch and hz. */
export function soundOf(wave, cfg) {
  const s = Object.assign({}, SOUND, (cfg && cfg.sound) || {});
  return { loud: s.loudness[wave.height], pitch: s.pitch[wave.spacing], hz: s.hz[wave.spacing], gain: s.gain[wave.height] };
}
/** "a loud, low hum". */
export function describe(wave, cfg) { const s = soundOf(wave, cfg); return `a ${s.loud}, ${s.pitch} hum`; }
/** Wave number (radians per stage unit) of a spacing: L / crests is the wavelength. */
export const kOf = (spacing, geom = GEOM) => (2 * Math.PI * geom.crests[spacing]) / geom.L;
/** The water's height above the rest line at x and time t (every wave rolls at geom.v). */
export function surface(x, t, wave, geom = GEOM) {
  const k = kOf(wave.spacing, geom);
  return geom.amp[wave.height] * Math.sin(k * (x - geom.x0) - k * geom.v * t);
}
/** How many crests show between the paddle and the tower. */
export const crests = (wave, geom = GEOM) => geom.crests[wave.spacing];
/** The buoy: x never changes; y rides the water. */
export const buoy = (t, wave, geom = GEOM) => ({ x: geom.buoyX, y: surface(geom.buoyX, t, wave, geom) });
/** The bell rings only when a crest lifts the buoy over its bell line: tall only. */
export const bellRings = (wave, geom = GEOM) => geom.amp[wave.height] > geom.bell;
const nums = (s) => (String(s == null ? '' : s).match(/\d+/g) || []).map(Number);
/** Stars (config.stars): 1 the tower woke; 2 ≥ 10 of 14 waves on the first SEND (scaled to the waves played);
 *  3 also both rule cards right with no hint. s = { firstSends, waves, rules }. */
export function starsFor(s = {}, cfg = {}) {
  const n2 = nums(cfg.two)[0] || 10;
  const need = Math.max(1, Math.ceil((n2 / 14) * (s.waves || 14)));
  if ((s.firstSends || 0) < need) return 1;
  return (s.rules || 0) >= 2 ? 3 : 2;
}
/** "tall and stretched" → { height, spacing } (or null). */
export function parseWave(text) {
  const m = /\b(short|medium|tall)\b[^a-z]+(?:and\s+)?\b(stretched|medium|squeezed)\b/i.exec(String(text || ''));
  return m ? { height: m[1].toLowerCase(), spacing: m[2].toLowerCase() } : null;
}
export function fill(s, o) { return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m)); }

/** Node self-test of the pure core and the quest content (spec §11). Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  const C = config || {};
  const W = (h, s) => ({ height: h, spacing: s });
  const isWave = (w) => w && HEIGHTS.includes(w.height) && SPACINGS.includes(w.spacing);
  // step / judge / presses
  eq(step(W('medium', 'medium'), 'up').did, 'taller', 'step up');
  eq(step(W('tall', 'medium'), 'up').did, 'edge', 'step past tall');
  eq(step(W('medium', 'squeezed'), 'right').did, 'edge', 'step past squeezed');
  eq(step(W('medium', 'medium'), 'left', 'spacing').did, 'locked', 'locked spacing');
  eq(step(W('medium', 'medium'), 'down', 'height').did, 'locked', 'locked height');
  for (const k of ['up', 'down', 'left', 'right']) {
    const a = W('medium', 'medium'), b = step(a, k);
    if ((k === 'up' || k === 'down') && b.spacing !== a.spacing) f.push(`${k} changed the spacing`);
    if ((k === 'left' || k === 'right') && b.height !== a.height) f.push(`${k} changed the height`);
  }
  eq([judgeSend(W('tall', 'medium'), W('tall', 'medium')), judgeSend(W('short', 'medium'), W('tall', 'medium')), judgeSend(W('tall', 'squeezed'), W('tall', 'medium')), judgeSend(W('short', 'squeezed'), W('tall', 'medium'))],
    ['match', 'heightOff', 'spacingOff', 'bothOff'], 'judgeSend');
  eq(presses(W('short', 'stretched'), W('tall', 'squeezed')), 4, 'presses');
  // every wave reachable from the start
  const start = (C.wave && C.wave.start) || W('medium', 'medium');
  const seen = new Set([JSON.stringify(W(start.height, start.spacing))]); const todo = [W(start.height, start.spacing)];
  while (todo.length) { const w = todo.pop(); for (const k of ['up', 'down', 'left', 'right']) { const n = step(w, k); const key = JSON.stringify(W(n.height, n.spacing)); if (!seen.has(key)) { seen.add(key); todo.push(W(n.height, n.spacing)); } } }
  if (seen.size !== 9) f.push(`only ${seen.size} of 9 waves reachable from the start`);
  // the independence guard in code: soundOf is monotonic in each part and blind to the other
  for (const s of SPACINGS) for (let i = 1; i < 3; i++) { const a = soundOf(W(HEIGHTS[i - 1], s), C), b = soundOf(W(HEIGHTS[i], s), C); if (!(b.gain > a.gain) || b.hz !== a.hz) f.push(`taller is not just louder at ${s}`); }
  for (const h of HEIGHTS) for (let i = 1; i < 3; i++) { const a = soundOf(W(h, SPACINGS[i - 1]), C), b = soundOf(W(h, SPACINGS[i]), C); if (!(b.hz > a.hz) || b.gain !== a.gain) f.push(`squeezed is not just higher at ${h}`); }
  eq(describe(W('tall', 'stretched'), C), 'a loud, low hum', 'describe');
  // the buoy stays: same x always, mean height = the rest line
  for (const h of HEIGHTS) for (const s of SPACINGS) {
    const w = W(h, s); const T = GEOM.L / crests(w) / GEOM.v; let sum = 0; const N = 400;
    for (let i = 0; i < N; i++) { const b = buoy((i / N) * T, w); if (b.x !== GEOM.buoyX) f.push('the buoy moved sideways'); sum += b.y; }
    if (Math.abs(sum / N) > 1e-6) f.push(`the buoy's mean height is not the rest line (${h}, ${s})`);
  }
  eq(HEIGHTS.map((h) => bellRings(W(h, 'medium'))), [false, false, true], 'bellRings: tall only');
  eq(new Set(SPACINGS.map((s) => crests(W('medium', s)))).size, 3, 'three different crest counts');
  eq([starsFor({ firstSends: 9, waves: 14, rules: 2 }, C.stars), starsFor({ firstSends: 10, waves: 14, rules: 1 }, C.stars), starsFor({ firstSends: 9, waves: 12, rules: 2 }, C.stars)], [1, 2, 3], 'stars');
  eq(parseWave('tall and stretched'), W('tall', 'stretched'), 'parseWave');
  // content
  let count = 0, rules = 0;
  const ruleWords = { height: /louder/i, spacing: /higher/i };
  for (const lv of C.levels || []) {
    const answers = [];
    for (const it of lv.items || []) {
      count++;
      const id = `level ${lv.id} ${it.type}`;
      for (const k of ['start', 'target', 'wave']) if (it[k] && !isWave(it[k])) f.push(`${id}: ${k} is not a named wave`);
      if (it.goal && !HEIGHTS.includes(it.goal.height)) f.push(`${id}: goal height`);
      for (const w of it.waves || []) if (!isWave(w)) f.push(`${id}: drum wave`);
      if (it.type === 'match') {
        if (same(it.start, it.target)) f.push(`${id}: starts on its target`);
        if (it.lock === 'spacing' && it.start.spacing !== it.target.spacing) f.push(`${id}: spacing rests but does not match`);
        if (it.lock === 'height' && it.start.height !== it.target.height) f.push(`${id}: height rests but does not match`);
      }
      if (it.type === 'ring' && !(it.goal && bellRings(W(it.goal.height, 'medium')) && !bellRings(W(it.start.height, 'medium')))) f.push(`${id}: the ring goal is not the only way to ring`);
      if (it.type === 'call') {
        const corners = new Set((it.targets || []).map((t) => `${t.height}|${t.spacing}`));
        const want = ['tall|stretched', 'short|squeezed', 'tall|squeezed', 'short|stretched'];
        if (corners.size !== 4 || !want.every((x) => corners.has(x))) f.push(`${id}: the call is not the four corners`);
        for (const t of it.targets || []) {
          const s = t.say.toLowerCase();
          if (!(s.includes(t.height === 'tall' ? 'loud' : 'quiet') && s.includes(t.spacing === 'squeezed' ? 'high' : 'low'))) f.push(`${id}: "${t.say}" does not match its wave`);
        }
      }
      if (it.choices) {
        if (it.observe) { if (it.answer != null) f.push(`${id}: an observe card has an answer`); }
        else {
          if (!(it.answer >= 0 && it.answer < it.choices.length)) f.push(`${id}: answer index out of range`);
          answers.push(it.answer);
        }
        if (new Set(it.choices).size !== it.choices.length) f.push(`${id}: repeats a choice`);
      }
      if (it.type === 'rule') { rules++; if (!ruleWords[it.rule] || !ruleWords[it.rule].test(it.choices[it.answer])) f.push(`${id}: rule ${it.rule} answer is not "${it.rule === 'height' ? 'louder' : 'higher'}"`); }
      if (it.type === 'pick') { const w = parseWave(it.choices[it.answer]); if (!w || !/loud/i.test(it.ask) !== (w.height !== 'tall')) f.push(`${id}: pick answer`); }
      if (it.type === 'name') { const want = soundOf(it.wave, C); const a = String(it.choices[it.answer]).toLowerCase(); if (!a.includes(want.loud) || !a.includes(want.pitch)) f.push(`${id}: name answer is not ${want.loud} and ${want.pitch}`); }
    }
    if (answers.length >= 3 && new Set(answers).size < 2) f.push(`level ${lv.id}: every card answer is choice ${answers[0] + 1}`);
  }
  if (C.levels && C.levels.length) {
    if (C.levels.length !== 6) f.push(`expected 6 levels, found ${C.levels.length}`);
    if (count !== 27) f.push(`expected 27 items, found ${count}`);
    if (rules !== 2) f.push(`expected 2 rule cards, found ${rules}`);
  }
  // child-facing words: no "wrong", no radio words, no numbers for height or spacing
  const bad = /\b(wrong|radio|antenna|signal)\b/i;
  const scan = (x, path) => {
    if (typeof x === 'string') {
      if (bad.test(x)) f.push(`a banned word in ${path}: "${x.slice(0, 40)}"`);
      if (/\d/.test(x) || /\b(cm|mm|meters?|hz|hertz|inch(es)?)\b/i.test(x)) f.push(`a number or unit in ${path}: "${x.slice(0, 40)}"`);
      return;
    }
    if (Array.isArray(x)) x.forEach((v, k) => scan(v, `${path}[${k}]`));
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) if (!['id', 'type', 'lock', 'by', 'twist', 'rule', 'then', 'seconds', 'rings', 'answer', 'scored', 'guided', 'observe', 'finale', 'spicy'].includes(k)) scan(v, `${path}.${k}`);
  };
  scan(C.levels, 'levels'); scan(C.feedbackLines, 'feedbackLines'); scan(C.hints, 'hints'); scan(C.captions, 'captions'); scan(LINES, 'built-in lines');
  return f;
}

// ─────────────────────────────────────────── the game ───────────────────────────────────────────
const INK = '#1f1a2e';
const K = {   // the clip palette (docs/design/08 §5)
  lime: '#8be12a', limeUi: '#8ec640', limeHi: '#b6f25c', limeShade: '#5fae12', limeDeep: '#2f6a00', green: '#00b85c', greenHi: '#35dc8a', greenShade: '#00873f', greenDeep: '#00552a',
  banana: '#ffd21a', bananaHi: '#ffe566', bananaShade: '#e0a400', bananaDeep: '#7a5200', orange: '#ff6a13', orangeHi: '#ff9450', orangeShade: '#d94a00', orangeDeep: '#8f2f00',
  red: '#e8112d', redHi: '#ff5068', redShade: '#b80c22', white: '#ffffff', whiteShade: '#e3e6ec', whiteDeep: '#b9bec8', gray: '#9ea3a8', grayHi: '#c5c9ce', grayShade: '#6f757c', grayDeep: '#3f444b',
  silver: '#d5dae2', window: '#2ee6e6', tint: '#cdf5dc', trace: '#9be8bb',
};
const CLIPS = [K.red, K.orange, K.banana, K.lime, K.green, K.white];
const X0 = GEOM.x0, X1 = GEOM.x0 + GEOM.L, L = GEOM.L, V = GEOM.v, BX = GEOM.buoyX, BELL = GEOM.bell;
const REST = 3.0;                 // the rest line
const FLOOR = 0.3;                // the pond floor
const RIM = 5.5;                  // the glass top
const ZF = 1.35;                  // the water's front face (behind the glass)
const SIGN_Y = 9.8;               // the wire's rest line on the tower's long sign
const BANK = 2.4;                 // the bank top (Ohm, the rice drum)
const TX = 15.6;                  // the tower
const RING_Y = [1.4, 4.0, 6.6, 9.2];
const OHM_AT = [-17.4, BANK + 0.1, 1.2];
const STATIC_HOME = [-13.3, 6.55, 0.6];
const DRUM_AT = [-14.3, BANK, 2.4];
const BUOY2X = 9;
const TRIM = { 2: [3], 3: [4], 4: [4], 5: [4] };   // level id → item indexes (0-based) skipped by default (see the header)

// Built-in lines (scanned by selfTest like the config).
const LINES = {
  sendShape: 'Match the wave on the sign. Then touch SEND.',
  nowShort: 'Now the short, stretched one. Watch the rice.',
  toyHint: 'Try every pad: TALL, SHORT, STRETCH, SQUEEZE. Then touch SEND!',
  heightQ: 'Taller, or shorter?',
  spacingQ: 'Closer together, or farther apart?',
  bothQ: 'Which one will you fix first?',
  earQ: 'Louder or quieter? Higher or lower?',
  louder: 'Kssh! LOUDER!',
  noLouder: 'Eeee! ...no louder at all.',
  stillHere: 'Kssh? Still by the mark.',
  ride: 'All aboard for the tower!',
  callNext: 'The tower calls the next wave.',
  composeAsk: 'Shape a wave and send it. The pond will remember it.',
  composeDone: 'Four waves! The pond hides them in fog.',
  buildAsk: 'Build wave {n} of the call from the recipe. Then send it.',
  waveSaid: 'Wave {n} of four',
  goOn: 'SPACE: go on',
  wait: 'Wait for it...',
  yours: 'This one is all yours!',
};
const FALLBACK = {
  wave: { start: { height: 'medium', spacing: 'medium' } },
  sound: SOUND,
  levels: [
    { id: 1, name: 'Make a wave', newIdea: 'A wave has a height and a spacing.', items: [
      { type: 'toy', seconds: 15, scored: false, prompt: 'A pond of waves! Touch TALL, SHORT, STRETCH and SQUEEZE. Then SEND.', after: 'Four pads change the wave, and the SEND pad lets you hear it.' },
      { type: 'match', scored: true, start: { height: 'short', spacing: 'medium' }, target: { height: 'tall', spacing: 'squeezed' }, after: 'A match. Loud and high.' }] },
    { id: 2, name: 'Tune the tower', newIdea: 'Loud or quiet is height. High or low is spacing.', items: [
      { type: 'call', scored: true, finale: true, targets: [{ say: 'LOUD and LOW', height: 'tall', spacing: 'stretched' }, { say: 'QUIET and HIGH', height: 'short', spacing: 'squeezed' }],
        story: 'Build each wave from its words.', after: 'The Weather Tower hums again.' }] },
  ],
  feedbackLines: {
    taller: 'Taller. The hum will be louder.', shorter: 'Shorter. The hum will be quieter.', squeezed: 'Squeezed. The hum will be higher.', stretched: 'Stretched. The hum will be lower.',
    edge: 'That is as far as it goes.', locked: 'That pad is resting in this level. Change the other thing.', sent: '{loud}, {pitch} hum.', match: 'A match! A {loud}, {pitch} hum, and a ring of the tower lights.',
    heightOff: 'Open circuit! The spacing matches. Look at the height arrow.', spacingOff: 'Open circuit! The height matches. Look at the spacing arrow.',
    bothOff: 'Open circuit! Look at one arrow at a time. Start with the height.', earOff: 'Open circuit! Listen again. Is the tower\'s hum louder or quieter? Higher or lower?',
    bell: 'Ding! The wave lifted the buoy.', noBell: 'The buoy bobbed, but not high enough to ring. What makes a wave lift more?', buoyHome: 'The buoy is back at its mark.',
    predictRight: 'You predicted it. What made you think so?', predictSurprise: 'A surprise! That is the good part. Watch the buoy once more.', observed: 'Thank you. That goes in the wave log.',
  },
  hints: {},
  captions: { tall: 'whoomp: the crests rise', short: 'fwip: the crests sink', squeeze: 'zip: the crests slide together', stretch: 'zooop: the crests slide apart', send: 'hmmmm: the pond hums',
    match: 'bong: a ring of the tower lights', flap: 'flap-flap: the wire flaps like a flag', squeak: 'eeee: the tower squeaks, and birds fly off', bob: 'blup: the buoy bobs', bell: 'ding: the buoy\'s bell',
    rice: 'tss: rice jumps on the drum', tower: 'the Weather Tower hums', static: 'kssh: Static checks its map' },
  model: { likeNotLike: 'Like sound: taller is louder, squeezed is higher, and the wave carries energy across without carrying the stuff. Not like sound: in air nothing goes up and down. The air is squeezed and let go, squeezed and let go, and the wavy line is a picture of that pushing and pulling.' },
  remix: { ask: 'Compose a weather call of four waves and write its recipe in words. Your partner builds it from the recipe alone.', saveKey: 'myCalls', maxSaved: 5 },
  stars: { two: '10 or more waves matched on the first SEND' },
  done: 'All four rings glow and the Weather Tower hums, low and steady.',
};
const EXTRA_CAPS = { yawn: 'hoooaaah: the tower yawns, long and low', lean: 'hmm?: the tower leans down to listen', edge: 'bonk: as far as it goes', ears: 'eek: Static covers its ears' };

const GAME_CSS = `
.s25.tt-shell .s25-view{background:#9be7ff}
.tt-shell .s25-count{background:#fff;border:3px solid ${INK};box-shadow:0 3px 0 ${INK};color:${INK}}
.tt-shell .s25-count__l{color:${K.greenDeep}}.tt-shell .s25-count__v{color:${INK}}
.tt-shell .s25-tool__label{font-size:16px}
.tt-shell .s25-tool__glyph svg{display:block}
.mmk.tt-on .mmk-caption{bottom:30px;left:auto;right:44px;transform:none;max-width:min(330px,28%);font-size:17px;background:#fff;color:${INK};border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};white-space:normal}
.tt-task{position:absolute;left:12px;top:12px;max-width:min(470px,38%);padding:9px 16px 11px;border-radius:20px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};
  font-family:'Lexend','Segoe UI',sans-serif;font-weight:600;font-size:19px;line-height:1.28;color:${INK};z-index:2}
.tt-task.is-new{animation:tt-drop .45s cubic-bezier(.3,1.5,.6,1)}
@keyframes tt-drop{0%{transform:translateY(-70px)}100%{transform:none}}
.tt-task__k{display:inline-block;margin:0 8px 3px 0;padding:1px 10px 2px;border-radius:8px;background:${K.green};border:2px solid ${INK};font-family:'Fjalla One',sans-serif;font-size:15px;letter-spacing:.06em;color:${INK};vertical-align:2px}
.tt-task__k.is-ear{background:${K.banana}}.tt-task__k.is-call{background:${K.lime}}
.tt-task b{color:${K.greenDeep}}
.tt-say{position:absolute;right:15%;top:16px;max-width:min(420px,36%);z-index:2}
.tt-say .s25-bubble{font-size:20px;padding:16px 16px 11px;max-width:none}
.tt-say .s25-bubble__who{background:${K.green}}
.tt-static{max-width:250px;font-size:18px;padding:16px 12px 8px}.tt-static .s25-bubble__who{background:${K.gray};color:${INK}}
.tt-wave{position:absolute;left:12px;bottom:10px;display:flex;flex-direction:column;gap:6px;padding:8px 12px 9px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};z-index:2}
.tt-wave__row{display:flex;gap:8px;align-items:center}
.tt-chip{display:inline-flex;align-items:center;gap:6px;padding:2px 10px 3px 6px;border-radius:12px;border:3px solid ${INK};font-family:'Lexend',sans-serif;font-weight:800;font-size:22px;line-height:1.1;color:${INK};transition:transform .15s}
.tt-chip.is-h{background:${K.bananaHi}}.tt-chip.is-s{background:#ffc49e}
.tt-chip small{font-family:'Fjalla One',sans-serif;font-weight:400;font-size:13px;letter-spacing:.06em;color:${K.grayDeep};display:block;line-height:1}
.tt-chip.is-rest{background:${K.whiteShade};border-style:dashed}
.tt-chip.is-pop{animation:tt-pop .35s ease-out}
@keyframes tt-pop{0%{transform:scale(1.25)}100%{transform:none}}
.tt-hum{display:flex;align-items:center;gap:8px;font-family:'Lexend',sans-serif;font-weight:700;font-size:22px;color:${INK};white-space:nowrap}
.tt-hum i{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:${K.lime};border:3px solid ${INK};font-style:normal;font-size:16px}
.tt-hum.is-new{animation:tt-pop .4s ease-out}
.tt-hum.is-ear i{background:${K.banana}}
.tt-restlab{padding:0 7px 1px;border-radius:7px;background:#fff;border:2px solid ${INK};font-family:'Fjalla One',sans-serif;font-size:13px;letter-spacing:.08em;color:${INK}}
.tt-signlab{padding:1px 10px 2px;border-radius:9px;background:${K.white};border:3px solid ${INK};font-family:'Fjalla One',sans-serif;font-size:15px;letter-spacing:.06em;color:${K.greenDeep}}
.tt-words{padding:4px 20px 6px;border-radius:16px;background:#fff;border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};font-family:'Bungee','Arial Black',sans-serif;font-size:32px;line-height:1.1;color:${INK};text-align:center}
.tt-words small{display:block;font-family:'Fjalla One',sans-serif;font-size:15px;letter-spacing:.08em;color:${K.greenDeep}}
.tt-words.is-ear{font-family:'Lexend',sans-serif;font-weight:800;font-size:26px}
.tt-words.is-new{animation:s25-pop .4s ease-out}
.tt-pips{display:flex;gap:6px;padding:4px 8px;border-radius:14px;background:#fff;border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};align-items:center;font-family:'Fjalla One',sans-serif;font-size:15px;letter-spacing:.05em}
.tt-pips span{width:18px;height:18px;border-radius:50%;border:3px solid ${INK};background:#fff}
.tt-pips span.is-on{background:${K.banana};animation:tt-pop .3s ease-out}
.tt-pips.is-ride span{width:13px;height:13px;border-width:2px}.tt-pips.is-ride span.is-on{background:${K.window}}
.tt-arrows{position:absolute;inset:0;pointer-events:none;z-index:1}
.tt-arrows svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.tt-alab{position:absolute;left:0;top:0;padding:1px 9px 2px;border-radius:10px;border:3px solid ${INK};font-family:'Fjalla One',sans-serif;font-size:17px;letter-spacing:.04em;color:${INK};white-space:nowrap;box-shadow:2px 2px 0 ${INK}}
.tt-alab.is-amp{background:${K.bananaHi}}.tt-alab.is-len{background:#ffc49e}.tt-alab.is-span{background:${K.whiteShade}}
.tt-alab.is-n{font-family:'Bungee',sans-serif;font-size:18px;border-radius:50%;width:34px;height:34px;display:grid;place-items:center;padding:0}
.tt-blink{animation:tt-blink .55s ease-in-out infinite alternate}
@keyframes tt-blink{0%{opacity:1}100%{opacity:.18}}
.tt-choice{position:absolute;left:12px;right:12px;top:12px;margin:0 auto;width:max-content;max-width:calc(100% - 24px);display:flex;flex-direction:column;align-items:center;gap:7px;padding:10px 18px 9px;
  border-radius:24px;background:#fff;border:5px solid ${INK};box-shadow:7px 7px 0 ${INK};animation:s25-pop .3s ease-out;z-index:3}
.tt-choice__kick{position:absolute;top:-4px;left:22px;transform:translateY(-60%) rotate(-3deg);padding:2px 12px 3px;border-radius:9px;background:${K.green};color:${INK};border:3px solid ${INK};font-family:'Bungee',sans-serif;font-size:15px}
.tt-choice__story{font-family:'Lexend',sans-serif;font-weight:500;font-size:19px;color:#3d3654;text-align:center;max-width:780px;margin-top:6px}
.tt-choice__ask{font-family:'Lexend',sans-serif;font-weight:700;font-size:23px;color:${INK};text-align:center;max-width:780px}
.tt-choice__tiles{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
.tt-choice.is-col .tt-choice__tiles{flex-direction:column;align-items:stretch;width:100%}
.tt-tile{position:relative;display:flex;align-items:center;justify-content:center;gap:10px;min-width:120px;padding:6px 16px;border-radius:18px;background:var(--c,#fff);border:4px solid ${INK};box-shadow:0 5px 0 ${INK};
  font-family:'Lexend',sans-serif;font-weight:700;font-size:21px;color:${INK};text-align:center;transition:transform .12s}
.tt-choice.is-col .tt-tile{justify-content:flex-start;text-align:left;font-size:19px;padding:4px 14px}
.tt-tile.is-on{transform:translateY(-4px) scale(1.03);box-shadow:0 9px 0 ${INK},0 0 0 4px #fff,0 0 0 8px ${INK}}
.tt-tile.is-gone{opacity:.35}
.tt-tile.is-gone::after{content:'';position:absolute;left:4%;right:4%;top:46%;height:6px;border-radius:3px;background:${K.red};transform:rotate(-4deg)}
.tt-tile__n{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#fff;border:3px solid ${INK};font-family:'Bungee',sans-serif;font-size:14px}
.tt-tile svg{flex:none;display:block}
.tt-choice__keys{display:flex;gap:8px;align-items:center;font-family:'Fjalla One',sans-serif;font-size:17px;color:#5f5f6b}
.tt-panel{position:absolute;left:12px;top:12px;width:min(470px,40%);padding:11px 16px 13px;border-radius:20px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};
  font-family:'Lexend',sans-serif;font-weight:600;font-size:18px;line-height:1.3;color:${INK};animation:s25-pop .3s ease-out;z-index:2}
.tt-panel__k{display:inline-block;padding:1px 10px 2px;margin-bottom:5px;border-radius:8px;background:${K.green};border:2px solid ${INK};font-family:'Fjalla One',sans-serif;font-size:15px;letter-spacing:.06em}
.tt-panel p{margin:3px 0}.tt-panel p.is-new{animation:s25-pop .35s ease-out;background:${K.bananaHi};border-radius:8px}
.tt-panel svg{display:block;width:100%;height:auto;margin:4px 0}
.tt-panel__go{margin-top:6px;font-family:'Fjalla One',sans-serif;font-size:16px;color:#5f5f6b}
.tt-panel .is-like{color:${K.greenDeep}}.tt-panel .is-not{color:${K.orangeDeep}}
@media (max-width:1150px){
  .tt-say .s25-bubble{font-size:18px}.tt-task{font-size:17px}.tt-chip{font-size:19px}.tt-hum{font-size:19px}.tt-words{font-size:26px}
  .tt-choice__ask{font-size:21px}.tt-tile{font-size:19px}.tt-panel{font-size:16px}
}
/* ── lean screen (?ui=lean, docs/design/11): the goal on the line, keys under the game, the rest on the pond ──
   Shared fonts and the kit's type sizes only (brand.css --type-*). */
.tt-bal{position:relative;overflow:visible;max-width:280px}
.tt-bal .s25-bubble__who{display:none}
.tt-bal::before,.tt-bal::after{content:'';position:absolute;pointer-events:none}
.tt-bal::before{bottom:-23px;left:calc(50% - 13px + var(--tail,0px));width:26px;height:22px;background:${INK};clip-path:polygon(0 0,100% 0,50% 100%)}
.tt-bal::after{bottom:-15px;left:calc(50% - 8px + var(--tail,0px));width:16px;height:16px;background:#fff;clip-path:polygon(0 0,100% 0,50% 100%)}
.tt-bal.is-s{max-width:250px}
.tt-kpic{flex:none;display:inline-grid;place-items:center;line-height:0}.tt-kpic[hidden]{display:none}
.tt-kpic svg{display:block;width:44px;height:28px}
.s25--full .s25-tool.is-off{filter:grayscale(.5);border-style:solid}
.tt-humtag{padding:4px 14px 5px 6px;border-radius:16px;background:#fff;border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};font-size:var(--type-s,20px)}
.tt-humtag i{width:26px;height:26px;font-size:var(--type-xs,16px)}
.s25--full .tt-choice{top:8px;padding:0;background:none;border:0;box-shadow:none;animation:s25-pop .3s ease-out}
.s25--full .tt-choice__tiles{gap:14px}
.s25--full .tt-tile{font-size:var(--type-m,24px);min-width:150px;padding:8px 18px}
.s25--full .tt-choice.is-col .tt-tile{font-size:var(--type-s,20px);padding:6px 16px}
.s25--full .tt-words{font-size:var(--type-xl,34px);padding:4px 22px 6px}
.s25--full .tt-words.is-ear{font-size:var(--type-l,28px)}
.s25--full .tt-alab{font-size:var(--type-s,20px)}
.s25--full .tt-alab.is-n{font-size:var(--type-s,20px);width:38px;height:38px}
.s25--full .tt-restlab{font-size:var(--type-xs,16px)}
.s25--full .tt-pips{padding:5px 8px}
.s25--full .tt-panel{left:0;right:0;top:8px;margin:0 auto;width:min(560px,52%);font-size:var(--type-s,20px)}
.s25--full .tt-panel__k{font-size:var(--type-xs,16px)}
.mmk.tt-on[data-ui=lean] .mmk-caption{bottom:auto;top:150px;right:30px;font-size:var(--type-s,20px)}
@media (max-width:1150px){
  .s25--full .tt-tile{font-size:var(--type-s,20px);min-width:120px}
  .s25--full .tt-panel{width:min(520px,60%)}
  .tt-bal{max-width:260px}.tt-bal.is-s{max-width:220px}
  .tt-kpic svg{width:36px;height:24px}
}
`;
// Lean pictures on the keys: the arrow keycap stays, the small wave picture says what the key does to the wave.
// Lean balloons: lines over 12 words get a short twin here (stage25d leanLine); the bot run must leave window.__leanLong empty.
const LEAN_SAY = {   // lean: the instruction line says "Build the wave the words say." (one place)
  'No wire this time. Read the words. Picture the wave. Build it.': 'No wire this time!',
  'Four pads change the wave, and the SEND pad lets you hear it.': 'Four pads change the wave. SEND lets you hear it.',
};
// The like / not-like model (config.model.likeNotLike), shorter for the lean board.
const MODEL_LEAN = [
  'Like sound: taller is louder, squeezed is higher. The wave carries energy, not the water.',
  'Not like sound: air does not bob up and down. It is squeezed and let go, again and again.',
];
// Lean: the one instruction line for each moment (the goal, never the keys).
const GOAL = {
  toy: 'Play with the waves. Make them hum!',
  shape: 'Make your wave match the sign.',
  drum: 'Match the sign. Watch your real rice!',
  matchSpacing: 'Make the height match the sign.',
  matchHeight: 'Make the spacing match the sign.',
  match: 'Match the sign, one change at a time.',
  ear: 'Build the wave you hear.',
  ring: 'Ring the buoy\'s bell three times.',
  call: 'Build the wave the words say.',
  compose: 'Make wave {n} of four for the pond.',
  build: 'Build wave {n} from the recipe.',
};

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
  const C = Object.assign({}, FALLBACK, ctx.config || {});
  if (!(Array.isArray(C.levels) && C.levels.length && C.levels[0].items)) C.levels = FALLBACK.levels;
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, EXTRA_CAPS, C.captions || {});
  const hintsCfg = C.hints || {};
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const modelCfg = Object.assign({}, FALLBACK.model, C.model || {});
  const START = Object.assign({ height: 'medium', spacing: 'medium' }, (C.wave && C.wave.start) || {});
  const levels = C.levels;
  const isRemix = ctx.mode === 'remix';
  const params = new URLSearchParams(window.location.search);
  const useTrim = !params.get('all') && C.levels !== FALLBACK.levels;
  const arrowsOn = !!params.get('arrows');
  const rm = () => !!kit.reducedMotion;
  const ts = () => (kit.settings && kit.settings.timeScale) || 1;
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const qLevels = (ctx.quest && ctx.quest.play && ctx.quest.play.levels) || [];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const L_ = (key, o) => fill(lines[key] || LINES[key] || '', o || {});
  const cap1 = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
  const sentLine = (w) => { const s = soundOf(w, C); const t = L_('sent', { loud: s.loud, pitch: s.pitch }); return /^[a-z]/.test(t) ? `A ${t}` : t; };
  const wordsOf = (w) => `${w.height} · ${w.spacing}`;

  // ── stage ──
  const glyph = (kind) => {
    const P = (d, sw = 3.2, col = INK) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const sine = (amp, n, x0 = 3, w = 38, y = 17) => { let d = ''; for (let i = 0; i <= 40; i++) { const x = x0 + (w * i) / 40; d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${(y - amp * Math.sin((i / 40) * n * 2 * Math.PI)).toFixed(1)}`; } return d; };
    const tri = (pts, col = '#fff') => `<path d="M${pts}Z" fill="${col}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`;
    const body = {
      up: P(sine(8, 1.5, 3, 30), 3.4) + tri('35 13 41 4 47 13') + P('M41 13V24', 3),
      down: P(sine(2.5, 1.5, 3, 30), 3.4) + tri('35 15 41 24 47 15') + P('M41 4V15', 3),
      left: P(sine(6, 0.9, 9, 32), 3.4) + tri('8 17 2 12 2 22') + tri('42 17 48 12 48 22'),
      right: P(sine(6, 2.6, 9, 32), 3.4) + tri('2 17 8 12 8 22') + tri('48 17 42 12 42 22'),
      space: `<path d="M6 12h6l8-7v24l-8-7H6z" fill="#fff" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>` + P('M26 11q5 6 0 12', 3) + P('M32 7q9 10 0 20', 3) + P('M38 3q12 14 0 28', 3),
    }[kind];
    return `<svg viewBox="0 0 50 32" width="50" height="32" aria-hidden="true">${body}</svg>`;
  };
  const RAIL = [
    { key: 'up', label: 'TALL', color: K.banana }, { key: 'down', label: 'SHORT', color: K.banana },
    { key: 'left', label: 'STRETCH', color: K.orange }, { key: 'right', label: 'SQUEEZE', color: K.orange },
    { key: 'space', label: 'SEND', color: K.limeUi },
  ];
  const LEAN = kit.ui === 'lean';                     // the lean screen (?ui=lean, docs/design/11)
  const S = createStage25d(root, kit, {
    frame: K.green, frameDark: K.greenDeep, frameInk: INK,      // science = green clip (brand.css --path-sci)
    label: 'The tower pond at Spark Works, seen from the side through glass: a paddle at the left makes waves that roll under a red buoy with a bell to the white Weather Tower; a long white sign above the pond carries the tower\'s bent wire',
    rail: RAIL,
    // lean: the one-switch scan only walks the keys that are on the bar and do something right now
    scanKeys: () => (LEAN ? ['left', 'up', 'down', 'right', 'space'].filter((k) => { const b = railBtn(k); return b && !b.hidden && !b.classList.contains('is-off'); }) : scanKeys()),
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    hud: [{ id: 'rings', label: 'RINGS', value: '0/4' }, { id: 'first', label: 'FIRST TRY', value: 0 }],
    // lean: the 3D view is wider and shorter; the camera looks a little lower, so the pond's floor arrow stays in view
    camera: LEAN ? { fov: 24, tilt: 12, target: [-2.2, 6.5, 0], fit: [42, 15], sway: 0.08 } : { fov: 24, tilt: 12, target: [-2.2, 7.3, 0], fit: [42, 15], sway: 0.08 },
    sky: ['#39c8ff', '#9be7ff', '#d8f6ff'],
    pressSound: false,          // the wave is the instrument: each pad's own shaping sound, and the hum on SEND
    lean: true,                 // no face on the instruction line: Ohm already stands on the bank (owner, Dec 4: one face, one place)
  });
  const T = S.THREE;
  S.shell.classList.add('tt-shell');
  if (kit.el) kit.el.classList.add('tt-on');
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  // default: the wave picture in place of the keycap; lean: the arrow keycap stays and the picture sits beside it
  for (const r of RAIL) {
    const b = railBtn(r.key); if (!b) continue;
    if (S.lean) { const pe = document.createElement('span'); pe.className = 'tt-kpic'; pe.innerHTML = glyph(r.key); b.insertBefore(pe, b.querySelector('.s25-tool__label')); continue; }
    const g = b.querySelector('.s25-tool__glyph'); if (g) { g.innerHTML = glyph(r.key); g.classList.remove('is-word'); }
  }
  const low = S.tier === 'low';
  const mine = [];   // our own geometries and materials (S.destroy also sweeps the scene)
  const own = (x) => { mine.push(x); return x; };

  // ── Spark Works at noon: hills, clouds, a few clip trees behind the pond ──
  S.backdrop({ hills: [K.lime, K.green, K.limeHi, K.greenHi], clouds: low ? 2 : 4, trees: [[-26, -12], [-30, -7], [22, -13], [32, -15]] });   // the kit's default count (4)

  // ── the bank (left), the tank, the tower (right) ──
  S.box(9.6, BANK, 6, { color: K.green, at: [-17.4, BANK / 2, 0.2] });
  S.box(9.8, 0.24, 6.2, { color: K.white, at: [-17.4, BANK + 0.02, 0.2], r: 0.08 });
  // tank: floor, back wall, frame
  S.box(L + 1.4, FLOOR + 0.05, 3.4, { color: K.grayShade, at: [0, (FLOOR + 0.05) / 2, 0] });
  S.box(L + 0.4, 0.3, 3.0, { color: '#ffe9a8', at: [0, FLOOR, 0] });
  S.box(L + 0.6, RIM - FLOOR + 0.3, 0.3, { color: K.white, at: [0, (RIM + FLOOR) / 2, -1.68] });
  S.mat2d(L + 0.4, RIM - FLOOR, (g, w, hh) => {
    g.fillStyle = '#f4fbff'; g.fillRect(0, 0, w, hh);
    g.strokeStyle = '#cfe6f0'; g.lineWidth = 3;
    const t = 36;
    for (let y = 0; y < hh; y += t) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let x = 0; x < w; x += t) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, hh); g.stroke(); }
  }, { at: [0, (RIM + FLOOR) / 2, -1.52], upright: true, px: 36 });
  {
    const peb = S.instanced(S.geo.sphere(0.22, 7), S.mat('#ffffff'), 26, { colors: true });
    for (let i = 0; i < 26; i++) { const x = X0 + 0.4 + ((i * 7.31) % (L - 0.8)), z = -1.2 + ((i * 3.7) % 2.4); peb.set(i, x, FLOOR + 0.16, z, 1 + (i % 3) * 0.35, 0.55, 1 + (i % 2) * 0.3, i, [K.grayHi, K.white, K.bananaHi, K.gray][i % 4]); }
    peb.count(26); peb.commit();
    const weed = S.instanced(S.geo.cone(0.28, 1.6, 5), S.mat('#ffffff'), 9, { colors: true });
    for (let i = 0; i < 9; i++) weed.set(i, X0 + 1.5 + i * 2.6 + (i % 2) * 0.7, FLOOR + 0.9, -1.25, 1, 0.8 + (i % 3) * 0.3, 1, 0, i % 2 ? K.green : K.greenShade);
    weed.count(9); weed.commit();
  }
  // the buoy's mark on the back wall: a red post with a white home bar, and the bell line (banana)
  S.box(0.32, RIM - REST + 1.6, 0.06, { color: K.red, at: [BX, (RIM + REST - 1.6) / 2, -1.48] });
  S.box(1.3, 0.16, 0.07, { color: K.white, at: [BX, REST, -1.46] });
  S.box(1.2, 0.12, 0.07, { color: K.banana, at: [BX, REST + BELL, -1.46] });
  // the frame: ink posts and rails on the glass side, a white rim
  for (const x of [X0 - 0.45, X1 + 0.45]) S.box(0.42, RIM - FLOOR + 0.5, 0.42, { color: INK, at: [x, (RIM + FLOOR) / 2, 1.7] });
  S.box(L + 1.3, 0.34, 0.42, { color: INK, at: [0, FLOOR - 0.02, 1.7] });
  S.box(L + 1.3, 0.3, 0.5, { color: K.white, at: [0, RIM + 0.12, 1.72], r: 0.08 });
  S.box(L + 1.32, 0.1, 0.54, { color: INK, at: [0, RIM - 0.06, 1.72] });
  S.box(L + 1.3, 0.3, 0.4, { color: K.white, at: [0, RIM + 0.12, -1.65], r: 0.08 });
  const glass = new T.Mesh(own(new T.PlaneGeometry(L + 0.5, RIM - FLOOR)), own(new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, depthWrite: false })));
  glass.position.set(0, (RIM + FLOOR) / 2, 1.62); glass.renderOrder = 3; S.scene.add(glass);
  const streaks = S.instanced(S.geo.box(0.22, 3.4, 0.02), S.mat('#ffffff', { transparent: true, opacity: 0.45 }), 3);
  [[-9.5, 0.45], [-8.7, 0.45], [7.8, 0.45]].forEach(([x, rz], i) => streaks.set(i, x, (RIM + FLOOR) / 2 + 0.3, 1.66, i === 1 ? 0.5 : 1, i === 1 ? 0.6 : 1, 1, 0, undefined, 0, rz));
  streaks.count(3); streaks.commit();
  // the dashed rest line on the glass (always there)
  const nDash = 28;
  const dashes = S.instanced(S.geo.box(0.5, 0.1, 0.03), S.mat(INK), nDash);
  for (let i = 0; i < nDash; i++) dashes.set(i, X0 + 0.25 + i * (L / nDash), REST, 1.64);
  dashes.count(nDash); dashes.commit();

  // ── the water: a ribbon mesh whose top edge is the wave (spec §3) ──
  const NSEG = low ? 48 : 96;
  const NP = NSEG + 1;
  const xs = new Float32Array(NP), ys = new Float32Array(NP), nxs = new Float32Array(NP), nys = new Float32Array(NP);
  for (let i = 0; i < NP; i++) xs[i] = X0 + (L * i) / NSEG;
  function ribbon(mat, z, colorsFn) {
    const g = own(new T.BufferGeometry());
    const pos = new Float32Array(NP * 2 * 3);
    g.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage));
    let col = null;
    if (colorsFn) { col = new Float32Array(NP * 2 * 3); g.setAttribute('color', new T.BufferAttribute(col, 3).setUsage(T.DynamicDrawUsage)); }
    const idx = [];
    for (let i = 0; i < NSEG; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, b, d, c); }
    g.setIndex(idx);
    g.boundingSphere = new T.Sphere(new T.Vector3(0, REST, 0), 30);
    const m = new T.Mesh(g, mat); m.frustumCulled = false; S.scene.add(m);
    if (col && colorsFn) colorsFn(col);
    return { m, g, pos, col, z };
  }
  const cTop = new T.Color(K.window), cBot = new T.Color('#1597c4'), cBack = new T.Color('#7fe7ee'), cFront = new T.Color('#c4f8f6');
  const waterFront = ribbon(own(new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false })), ZF, (col) => {
    for (let i = 0; i < NP; i++) { col.set([cTop.r, cTop.g, cTop.b], i * 6); col.set([cBot.r, cBot.g, cBot.b], i * 6 + 3); }
  });
  waterFront.m.renderOrder = 2;
  const waterTop = ribbon(own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })), 0, (col) => {
    for (let i = 0; i < NP; i++) { col.set([cBack.r, cBack.g, cBack.b], i * 6); col.set([cFront.r, cFront.g, cFront.b], i * 6 + 3); }
  });
  const edgeInk = ribbon(own(new T.MeshBasicMaterial({ color: INK, side: T.DoubleSide })), ZF + 0.06);
  const edgeWhite = ribbon(own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })), ZF + 0.1, (col) => col.fill(1));
  const cWhite = new T.Color('#ffffff'), cLime = new T.Color(K.lime);
  // leaf flecks on the surface: they bob in place and never drift (accuracy guard 3)
  const NFL = low ? 6 : 11;
  const flecks = S.instanced(S.geo.sphere(0.2, 6), S.mat('#ffffff'), NFL, { colors: true });
  const FL = Array.from({ length: NFL }, (_, i) => ({ x: X0 + 1.2 + (i * (L - 2.4)) / (NFL - 1) + ((i * 37) % 5) * 0.13, z: -0.9 + ((i * 53) % 9) * 0.2, c: i % 3 ? K.lime : K.greenHi }));
  // the reduced-motion marker dot
  const dot = new T.Mesh(S.geo.sphere(0.26, 10), S.mat(K.limeHi)); dot.visible = false; S.scene.add(dot);

  // ── the paddle (left end): rocks with the wave; swing = height, rhythm = spacing ──
  S.box(0.24, 3.4, 0.24, { color: K.grayShade, at: [X0 - 0.9, RIM + 1.6, -0.9] });
  S.box(0.24, 3.4, 0.24, { color: K.grayShade, at: [X0 - 0.9, RIM + 1.6, 0.9] });
  S.box(0.34, 0.34, 2.3, { color: K.gray, at: [X0 - 0.9, RIM + 3.25, 0], r: 0.08 });
  const paddle = S.group({ at: [X0 - 0.6, RIM + 3.1, 0] });
  S.box(0.62, 4.6, 2.0, { color: K.orange, parent: paddle, at: [0.15, -3.2, 0], r: 0.22 });
  S.box(0.66, 0.34, 2.05, { color: K.banana, parent: paddle, at: [0.15, -2.2, 0] });
  S.box(0.66, 0.34, 2.05, { color: K.banana, parent: paddle, at: [0.15, -3.4, 0] });
  S.cyl(0.13, 0.13, 1.2, { color: K.orangeShade, parent: paddle, at: [0.15, -0.6, 0], seg: 8 });
  S.sphere(0.3, { color: K.banana, parent: paddle, at: [0.15, 0.05, 0] });

  // ── the buoy: red and white, a banana bell, a slack line to the floor ──
  function makeBuoy(x) {
    const g = S.group({ at: [x, REST, 0] });
    S.sphere(0.72, { color: K.red, parent: g, sy: 0.8 });
    S.cyl(0.74, 0.74, 0.3, { color: K.white, parent: g, at: [0, 0.12, 0], seg: 16 });
    S.cyl(0.08, 0.08, 1.2, { color: K.grayShade, parent: g, at: [0, 0.9, 0], seg: 6 });
    S.box(0.9, 0.12, 0.12, { color: K.grayShade, parent: g, at: [0, 1.5, 0] });
    const bell = S.group({ parent: g, at: [0, 1.46, 0] });
    S.cone(0.34, 0.5, { color: K.banana, parent: bell, at: [0, -0.3, 0], seg: 12 });
    S.sphere(0.1, { color: K.bananaShade, parent: bell, at: [0, -0.6, 0], seg: 8 });
    const line = new T.Mesh(S.geo.cyl(0.04, 0.04, 1, 5), S.mat(INK)); S.scene.add(line);
    return { g, bell, line, x, swing: 0, y: REST, tilt: 0 };
  }
  const B = makeBuoy(BX);
  const B2 = makeBuoy(BUOY2X); B2.g.visible = false; B2.line.visible = false;
  const ghostMat = S.mat(K.red, { transparent: true, opacity: 0.28 });
  const ghosts = S.instanced(S.geo.sphere(0.72, 12), ghostMat, 2);

  // ── the rice drum by the paddle: the hum's visible twin (it mirrors loudness only) ──
  S.cyl(0.85, 0.85, 0.8, { color: K.red, at: [DRUM_AT[0], BANK + 0.4, DRUM_AT[2]], seg: 18 });
  S.cyl(0.88, 0.88, 0.08, { color: '#bfe9f5', at: [DRUM_AT[0], BANK + 0.82, DRUM_AT[2]], seg: 18 });
  S.cyl(0.9, 0.9, 0.12, { color: K.white, at: [DRUM_AT[0], BANK + 0.66, DRUM_AT[2]], seg: 18 });
  const rice = S.instanced(S.geo.box(0.2, 0.1, 0.1), S.mat('#ffffff'), 14);
  const RICE = Array.from({ length: 14 }, (_, i) => ({ dx: Math.cos(i * 2.4) * 0.55 * ((i % 4) + 1) / 4, dz: Math.sin(i * 2.4) * 0.5 * ((i % 4) + 1) / 4, y: 0, vy: 0, r: i }));

  // ── the Weather Tower: white legs, four rings, a cap with spinning cups, three birds ──
  const tower = S.group({ at: [TX, 0, -0.2] });
  const legs = S.instanced(S.geo.box(0.42, 12.2, 0.42, 0.08), S.mat(K.white), 4, { parent: tower });
  [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]].forEach(([x, z], i) => legs.set(i, x, 6.1, z));
  legs.count(4); legs.commit();
  const braces = S.instanced(S.geo.box(0.16, 3.3, 0.16), S.mat(K.gray), 8, { parent: tower });
  for (let k = 0; k < 4; k++) { braces.set(k * 2, 0, 1.3 + k * 2.6 + 1.3, 1.25, 1, 1, 1, 0, undefined, 0, 0.68); braces.set(k * 2 + 1, 0, 1.3 + k * 2.6 + 1.3, 1.25, 1, 1, 1, 0, undefined, 0, -0.68); }
  braces.count(8); braces.commit();
  S.box(3.4, 0.5, 3.4, { color: K.grayShade, parent: tower, at: [0, 0.25, 0] });
  const ringG = own(new T.TorusGeometry(1.85, 0.28, 8, 28));
  const rings = S.instanced(ringG, S.mat('#ffffff'), 4, { parent: tower, colors: true });
  const halo = S.instanced(own(new T.TorusGeometry(1.9, 0.48, 8, 28)), S.mat(K.limeHi, { transparent: true, opacity: 0.3 }), 4, { parent: tower });
  const capG = S.group({ parent: tower, at: [0, 12.2, 0] });
  S.box(3.2, 0.42, 3.2, { color: K.white, parent: capG, r: 0.1 });
  S.box(3.26, 0.14, 3.26, { color: K.green, parent: capG, at: [0, -0.18, 0] });
  S.cyl(0.1, 0.1, 1.4, { color: K.grayShade, parent: capG, at: [0, 0.9, 0], seg: 6 });
  const cups = S.group({ parent: capG, at: [0, 1.55, 0] });
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3;
    const arm = S.box(1.0, 0.08, 0.08, { color: K.grayShade, parent: cups, at: [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5] }); arm.rotation.y = -a;
    S.sphere(0.24, { color: k ? K.banana : K.red, parent: cups, at: [Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0], seg: 10 });
  }
  // the gantry and the long white sign: the tower's bent wire, at the pond's own scale, right above the pond
  S.box(TX - 1.3 - (X0 - 1.6), 0.4, 0.4, { color: K.white, at: [((TX - 1.3) + (X0 - 1.6)) / 2, SIGN_Y + 2.95, -1.0], r: 0.08 });
  S.box(TX - 1.3 - (X0 - 1.6), 0.1, 0.42, { color: K.green, at: [((TX - 1.3) + (X0 - 1.6)) / 2, SIGN_Y + 2.78, -1.0] });
  const signG = S.group({ at: [0, SIGN_Y, -1.0] });
  S.box(L + 1.9, 5.0, 0.18, { color: INK, parent: signG, at: [0, 0, -0.06], r: 0.05 });
  S.box(L + 1.5, 4.62, 0.22, { color: K.white, parent: signG, r: 0.06 });
  const cables = S.instanced(S.geo.box(0.08, 0.6, 0.08), S.mat(K.grayShade), 2, { parent: signG });
  cables.set(0, -9, 2.75, 0); cables.set(1, 9, 2.75, 0); cables.count(2); cables.commit();
  const signDash = S.instanced(S.geo.box(0.42, 0.07, 0.02), S.mat(K.grayHi), 26, { parent: signG });
  for (let i = 0; i < 26; i++) signDash.set(i, X0 + 0.3 + i * (L / 26), 0, 0.13);
  signDash.count(26); signDash.commit();
  // the wire: a thick ink tube with a gray highlight, rebuilt when the target changes
  const wireG = S.group({ at: [0, SIGN_Y, -0.82] });
  const wireInk = new T.Mesh(S.geo.box(1, 1, 1), S.mat(INK)); wireG.add(wireInk);
  const wireHi = new T.Mesh(S.geo.box(1, 1, 1), S.mat(K.grayHi)); wireG.add(wireHi);
  let wireGeos = [];
  function buildWire(w) {
    for (const g of wireGeos) g.dispose();
    wireGeos = [];
    if (!w) { wireG.visible = false; return; }
    const A = GEOM.amp[w.height], k = kOf(w.spacing);
    const pts = [], pts2 = [];
    for (let i = 0; i <= 140; i++) { const x = X0 + (L * i) / 140, y = A * Math.sin(k * (x - X0)); pts.push(new T.Vector3(x, y, 0)); pts2.push(new T.Vector3(x, y + 0.05, 0.1)); }
    const g1 = new T.TubeGeometry(new T.CatmullRomCurve3(pts), low ? 140 : 280, 0.13, 6, false);
    const g2 = new T.TubeGeometry(new T.CatmullRomCurve3(pts2), low ? 140 : 280, 0.045, 4, false);
    wireGeos = [g1, g2];
    wireInk.geometry = g1; wireHi.geometry = g2;
    wireG.visible = true;
  }
  // fog over the sign (the ear item, the finale's words, the remix)
  const NFOG = 14;
  const fog = S.instanced(S.geo.sphere(1, 10), S.mat('#ffffff'), NFOG);
  const FOG = Array.from({ length: NFOG }, (_, i) => ({ x: X0 + 0.6 + (i * (L - 1.2)) / (NFOG - 1), y: SIGN_Y + (i % 2 ? 0.9 : -0.7), s: 1.6 + (i % 3) * 0.35 }));

  // ── cast: Ohm with his notebook on the bank, Static on the paddle frame, three birds on the tower ──
  function drawOhm(g, w, h, mood) {
    if (drawCast(g, 'ohm', w / 2, h / 2, Math.min(w, h) * 0.98, mood) === false) { g.fillStyle = K.limeUi; g.beginPath(); g.arc(w / 2, h / 2, w * 0.4, 0, 7); g.fill(); }
    g.save(); g.translate(w * 0.72, h * 0.7); g.rotate(-0.18); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 5;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-30, -22, 60, 42, 6); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0, -22); g.lineTo(0, 20); g.stroke();
    g.lineWidth = 3; g.strokeStyle = K.green;
    g.beginPath(); for (let i = 0; i <= 10; i++) { const x = -26 + i * 2.2, y = -4 - 6 * Math.sin(i * 0.9); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    g.beginPath(); for (let i = 0; i <= 10; i++) { const x = 4 + i * 2.2, y = -4 - 3 * Math.sin(i * 1.8); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    g.restore();
  }
  function drawStatic(g, w, h, moodKey) {
    const [mood, prop] = String(moodKey || 'happy').split('+');
    if (drawCast(g, 'static', w / 2, h / 2, Math.min(w, h) * 0.98, mood) === false) { g.fillStyle = K.gray; g.beginPath(); g.arc(w / 2, h / 2, w * 0.4, 0, 7); g.fill(); }
    g.save(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 5;
    if (prop === 'case') {
      g.translate(w * 0.76, h * 0.74);
      g.fillStyle = K.orange; g.beginPath(); g.roundRect(-26, -18, 52, 38, 6); g.fill(); g.stroke();
      g.beginPath(); g.roundRect(-10, -30, 20, 14, 5); g.stroke();
      g.fillStyle = K.banana; g.fillRect(-24, -2, 48, 6); g.strokeRect(-24, -2, 48, 6);
    } else if (prop === 'map') {
      g.translate(w * 0.5, h * 0.66);
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-50, -30); g.lineTo(50, -36); g.lineTo(54, 22); g.lineTo(-46, 28); g.closePath(); g.fill(); g.stroke();
      g.lineWidth = 3; g.strokeStyle = K.green; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(-36, 14); g.quadraticCurveTo(0, -24, 34, 0); g.stroke(); g.setLineDash([]);
      g.strokeStyle = K.red; g.lineWidth = 5; g.beginPath(); g.moveTo(28, -6); g.lineTo(40, 6); g.moveTo(40, -6); g.lineTo(28, 6); g.stroke();
    } else if (prop === 'ears') {
      g.fillStyle = '#ffffff';
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + s * w * 0.36, h * 0.42, 22, 30, 0, 0, 7); g.fill(); g.stroke(); }
    }
    g.restore();
  }
  function drawBird(g, w, h, mood) {
    g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 5;
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(w * 0.5, h * 0.6, w * 0.3, h * 0.22, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.arc(w * 0.72, h * 0.42, w * 0.15, 0, 7); g.fill(); g.stroke();
    g.fillStyle = K.orange; g.beginPath(); g.moveTo(w * 0.85, h * 0.4); g.lineTo(w * 0.98, h * 0.46); g.lineTo(w * 0.85, h * 0.5); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(w * 0.75, h * 0.4, 4, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath();
    if (mood === 'fly') { g.moveTo(w * 0.4, h * 0.55); g.lineTo(w * 0.2, h * 0.12); g.lineTo(w * 0.6, h * 0.5); }
    else { g.moveTo(w * 0.32, h * 0.58); g.lineTo(w * 0.12, h * 0.72); g.lineTo(w * 0.56, h * 0.66); }
    g.closePath(); g.fill(); g.stroke();
  }
  const ohm = S.sprite({ draw: drawOhm, w: 256, h2: 256, height: 4.5, at: OHM_AT });
  ohm.obj.userData.floor = BANK; S.blob(ohm.obj, { r: 1.3 });
  // lean: Static waits on the bank left of Ohm (on the paddle frame it hid behind the paddle and Ohm's balloon)
  const SHOME = S.lean ? [-21.0, BANK + 0.05, 1.6] : STATIC_HOME;
  const stat = S.sprite({ draw: drawStatic, w: 256, h2: 256, height: 1.9, at: SHOME });
  const SP = { x: SHOME[0], y: SHOME[1], z: SHOME[2], ride: 0, busy: false };
  const birds = [0, 1, 2].map((k) => {
    const spr = S.sprite({ draw: drawBird, w: 128, h2: 96, height: 0.75, at: [TX - 0.9 + k * 0.9, 12.62, 0.4] });
    return { spr, hx: TX - 0.9 + k * 0.9, hy: 12.62, x: TX - 0.9 + k * 0.9, y: 12.62, away: 0 };
  });

  // ── DOM ──
  const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; };
  const taskEl = mk('tt-task'); taskEl.style.display = 'none';
  const sayWrap = mk('tt-say', '<div class="s25-bubble"><span class="s25-bubble__who">OHM</span><span class="tt-say__t"></span></div>');
  const bubble = sayWrap.firstChild, sayT = sayWrap.querySelector('.tt-say__t'); sayWrap.style.display = 'none';
  const waveEl = mk('tt-wave', '<div class="tt-wave__row"></div><div class="tt-hum"></div>');
  const waveRow = waveEl.firstChild, humEl = waveEl.lastChild; humEl.style.display = 'none';
  const arrowsEl = mk('tt-arrows', '<svg aria-hidden="true"></svg>');
  const arrowSvg = arrowsEl.firstChild;
  S.view.append(arrowsEl, taskEl, sayWrap, waveEl);
  const _v = new T.Vector3();
  const V3 = (x, y, z) => _v.set(x, y, z);
  const signLab = S.pin(mk('tt-signlab', 'THE TOWER\'S WIRE'), () => V3(X1 + 0.4, SIGN_Y - 2.4, -0.8), { anchor: 'right', offset: [0, 18] });
  const restPin = S.pin(mk('tt-restlab', 'REST LINE'), () => V3(X1 - 0.2, REST, 1.7), { anchor: 'right', offset: [0, -14] });
  if (S.lean) restPin.show(false);        // lean: the name shows only while Ohm explains with the arrows
  const wordsPin = S.pin(mk('tt-words'), () => V3(0, SIGN_Y, -0.6), { anchor: 'center' }); wordsPin.show(false);
  const pipsPin = S.pin(mk('tt-pips'), () => V3(BX - 1.1, RIM + 0.9, 1.7), { anchor: 'bottom-right' }); pipsPin.show(false);
  const sbub = mk('s25-bubble tt-static', '<span class="s25-bubble__who">STATIC</span><span></span>');
  const sSayT = sbub.lastChild;
  const sBubblePin = S.pin(sbub, () => V3(SP.x + 0.8, SP.y + 1.5, SP.z), { anchor: 'bottom-left', offset: [6, 0] }); sBubblePin.show(false);
  // lean: talk balloons over the speakers' heads (tails down at them), one voice at a time (S.voice); the hum in words
  // is a tag on the bank's front, under the rice drum (its visible twin)
  const mkBal = (cls) => mk('s25-bubble tt-bal ' + cls, '<span></span>');
  const obal = mkBal(''), oBalT = obal.firstChild;
  const sbal = mkBal('is-s'), sBalT = sbal.firstChild;
  // (Ohm's balloon leans left of his head, so Static on the paddle frame stays in view; the tail still points at Ohm)
  const oBalPin = S.pin(obal, () => V3(OHM_AT[0] + 0.3, OHM_AT[1] + 4.6, OHM_AT[2]), { anchor: 'bottom', offset: [-50, -22] });
  const sBalPin = S.pin(sbal, () => V3(SP.x, SP.y + 1.3, SP.z), { anchor: 'bottom', offset: [0, -22] });
  // (the pins stay placed every frame; only the balloon hides, so it never flashes at a stale spot when it comes back)
  for (const pn of [oBalPin, sBalPin]) { pn.show = (on = true) => { pn.inner.style.display = on ? '' : 'none'; pn.tagOn = !!on; return pn; }; pn.show(false); }
  oBalPin.el.style.zIndex = '6'; sBalPin.el.style.zIndex = '6';
  const humPin = S.pin(mk('tt-hum tt-humtag'), () => V3(X0 - 9.0, BANK * 0.45, 3.3), { anchor: 'left', offset: [6, 0] });
  // (the pin stays placed every frame; only its tag hides, so it never flashes at a stale spot when it comes back)
  humPin.show = (on = true) => { humPin.inner.style.display = on ? '' : 'none'; humPin.tagOn = !!on; return humPin; }; humPin.show(false);
  oBalPin.baseX = -50; sBalPin.baseX = 0;
  /** Keep a balloon inside the play view; its tail slides back the other way, so it still points at the speaker. */
  function keepInView(pn, inner) {
    if (!pn.tagOn) return;
    const v = S.view.getBoundingClientRect(); if (!v.width) return;
    const r = pn.el.getBoundingClientRect(), off = pn.o.offset;
    const cur = off[0] - pn.baseX, natL = r.left - cur, natR = r.right - cur, pad = 10;
    let dx = 0;
    if (natR > v.right - pad) dx = v.right - pad - natR;
    if (natL + dx < v.left + pad) dx = v.left + pad - natL;
    dx = Math.round(dx);
    if (pn.baseY == null) pn.baseY = off[1];
    const natT = r.top - (off[1] - pn.baseY), dy = Math.round(Math.min(160, Math.max(0, v.top + 6 - natT)));
    if (pn.baseY + dy !== off[1]) pn.o.offset = [off[0], pn.baseY + dy];
    if (dx !== cur || !pn.tailSet) {
      pn.o.offset = [pn.baseX + dx, pn.o.offset[1]]; pn.tailSet = true;
      inner.style.setProperty('--tail', `${Math.max(-(r.width / 2 - 24), Math.min(r.width / 2 - 24, -(pn.baseX + dx)))}px`);
    }
  }
  if (S.lean) {
    waveEl.style.display = 'none'; signLab.show(false);
    S.onFrame(() => { keepInView(oBalPin, obal); keepInView(sBalPin, sbal); });
  }

  // ── state ──
  const G = {
    phase: 'boot', li: 0, ii: 0, item: null, list: [], busy: false, queue: [], log: [], completed: false,
    wave: { ...START }, lock: null, target: null, sign: 'blank', rings: 0, lit: [0, 0, 0, 0], ringFlash: [0, 0, 0, 0],
    toyT: 0, toyPresses: 0, toyDone: false, rung: 0, rungAt: -99, idle: 0, misses: 0, noHints: false, noHintsNext: false, usedHint: false,
    choice: null, panel: null, firstSend: true, sends: 0, send: null, freeze: false, warp: 1, overlay: 0, arrows: null,
    flap: 0, lean: 0, sag: 0, roll: 0, cupDir: 1, cupSpin: 0, humming: 0, rice: 0, kick: 0, sSay: 0, moodT: 0,
    drumK: 0, callK: 0, ringCount: 0, botWrong: {}, spicyDone: false, afterSpicy: false, waitKey: null, ear: false, compose: [], remixK: 0,
  };
  const P = { A: GEOM.amp[START.height], K: kOf(START.spacing), phi: 0 };
  let run = 0, alive = true;
  const ok = (my) => my === run && alive;
  const it0 = () => G.item || {};
  const waiters = [];
  /** Resolves on the first frame where pred() is true (or when the game goes away). */
  const until = (pred) => new Promise((res) => waiters.push({ pred, res }));

  /** How long a lean balloon stays up (game ms): long enough to read it twice. */
  const balMs = (t) => Math.min(6500, 2600 + String(t || '').length * 55);
  function say(text, mood) {
    if (S.lean) {
      // lean: one voice at a time (S.voice); the balloon's tail points down at Ohm on the bank
      const t = leanLine(text || '', LEAN_SAY);
      if (mood) setMood(mood);
      if (!t) { S.voice.hide('ohm'); return; }
      S.voice.say('ohm', { on: () => { oBalT.textContent = t; oBalPin.show(true); obal.classList.remove('is-new'); void obal.offsetWidth; obal.classList.add('is-new'); },
        off: () => oBalPin.show(false) }, balMs(t));
      hud.describe(t); G.lastSay = t;
      return;
    }
    sayT.textContent = text || '';
    sayWrap.style.display = text && !G.choice ? '' : 'none';
    bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new');
    if (mood) setMood(mood);
    if (text) { hud.describe(text); G.lastSay = text; }
  }
  function setMood(m, hold = 2.4) { ohm.setMood(m); G.moodT = hold; }
  /** A line only the default screen shows: in lean the instruction line already says it. */
  function dSay(text, mood) { if (S.lean) { if (mood) setMood(mood); return; } say(text, mood); }
  const nth = (k) => ['one', 'two', 'three', 'four'][k] || 'four';
  /** Lean: the goal right now, in plain words (never the keys); null keeps the line as it is. */
  function goalNow() {
    const it = it0();
    if (isRemix) return G.remixStage === 'compose' ? fill(GOAL.compose, { n: nth(G.compose.length) }) : fill(GOAL.build, { n: nth(G.remixK) });
    if (G.phase === 'toy') return GOAL.toy;
    if (it.type === 'match') return it.by === 'ear' ? GOAL.ear : it.lock === 'spacing' ? GOAL.matchSpacing : it.lock === 'height' ? GOAL.matchHeight : GOAL.match;
    return GOAL[it.type] || null;
  }
  function leanAsk(text) {
    if (!S.lean) return;
    const t = text != null ? text : goalNow();
    if (t == null) return;
    S.instruct(t, { read: () => sfx.say(t) });
  }
  function staticSay(text, ms = 2600) {
    if (S.lean) {
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) S.voice.hide('static');
      else S.voice.say('static', { on: () => { sBalT.textContent = t; sBalPin.show(true); }, off: () => sBalPin.show(false) }, Math.max(ms, balMs(t)));
      return;
    }
    sSayT.textContent = text || ''; sBubblePin.show(!!text && !G.choice);
    if (text) { const my = ++G.sSay; kit.after(ms, () => { if (G.sSay === my) sBubblePin.show(false); }); }
  }
  function setTask(kicker, html, cls = '') {
    if (S.lean) { G.taskOn = false; return; }              // lean: the instruction line says the goal (leanAsk)
    if (!html) { taskEl.style.display = 'none'; G.taskOn = false; return; }
    taskEl.innerHTML = `${kicker ? `<span class="tt-task__k ${cls}">${esc(kicker)}</span>` : ''}${html}`;
    G.taskOn = true;
    taskEl.style.display = G.choice || G.panel ? 'none' : '';
    taskEl.classList.remove('is-new'); void taskEl.offsetWidth; if (!rm()) taskEl.classList.add('is-new');
  }
  function renderWave(pop) {
    const w = G.wave;
    const hRest = G.lock === 'height', sRest = G.lock === 'spacing';
    waveRow.innerHTML = `<span class="tt-chip is-h${hRest ? ' is-rest' : ''}${pop === 'h' ? ' is-pop' : ''}"><span><small>HEIGHT${hRest ? ' · RESTING' : ''}</small>${esc(w.height)}</span></span>`
      + `<span class="tt-chip is-s${sRest ? ' is-rest' : ''}${pop === 's' ? ' is-pop' : ''}"><span><small>SPACING${sRest ? ' · RESTING' : ''}</small>${esc(w.spacing)}</span></span>`;
    showWaveBox();
  }
  function showWaveBox() { waveEl.style.display = S.lean || G.choice || G.hideWave ? 'none' : ''; }
  function setHum(text, cls = '') {
    if (S.lean) {
      // lean: the hum in words is a tag on the bank, under the rice drum (the sound-off twin of the hum)
      if (!text) { humPin.show(false); return; }
      humPin.inner.className = 'tt-hum tt-humtag ' + cls; humPin.inner.innerHTML = `<i>♪</i><span>${esc(text)}</span>`; humPin.show(true);
      void humPin.inner.offsetWidth; humPin.inner.classList.add('is-new');
      return;
    }
    if (!text) { humEl.style.display = 'none'; return; }
    humEl.className = 'tt-hum ' + cls; humEl.innerHTML = `<i>♪</i><span>${esc(text)}</span>`;
    humEl.style.display = '';
    void humEl.offsetWidth; humEl.classList.add('is-new');
  }
  function setWords(html, cls = '') {
    if (!html) { wordsPin.show(false); G.wordsOn = false; return; }
    if (S.lean) html = html.replace(/<small>[\s\S]*?<\/small>/, '');   // lean: the words alone (the tower's rings count)
    wordsPin.inner.className = 'tt-words ' + cls; wordsPin.inner.innerHTML = html; G.wordsOn = true;
    wordsPin.inner.classList.remove('is-new'); void wordsPin.inner.offsetWidth; wordsPin.inner.classList.add('is-new');
    wordsPin.show(!G.choice);
  }
  /** What the sign shows: 'wire' (G.target), 'fog', or 'blank'. */
  function setSign(mode, w) {
    G.sign = mode;
    kit.tween(G, { roll: mode === 'blank' ? 0 : 1 }, rm() ? 60 : 520, mode === 'blank' ? 'in' : 'out');
    buildWire(mode === 'wire' ? (w || G.target) : null);
    signLab.show(!S.lean && mode === 'wire' && !G.choice);
  }
  function setWave(w, o = {}) {
    G.wave = { height: w.height, spacing: w.spacing };
    if (o.snap) { P.A = GEOM.amp[w.height]; P.K = kOf(w.spacing); }
    renderWave();
  }
  function setPips(n, on, cls = '', label = '') {
    if (!n) { pipsPin.show(false); return; }
    pipsPin.inner.className = 'tt-pips ' + cls;
    pipsPin.inner.innerHTML = (label && !S.lean ? `<b>${esc(label)}</b>` : '') + Array.from({ length: n }, (_, k) => `<span class="${k < on ? 'is-on' : ''}"></span>`).join('');
    pipsPin.show(!G.choice);
  }
  function hud2() { S.hud.set('rings', `${G.rings}/4`); S.hud.set('first', G.log.filter((r) => r.kind === 'wave' && r.first).length); }

  // ── sounds (each with a caption and a visible twin) ──
  function cap(id, ms = 1300) { if (caps[id]) hud.caption(caps[id], ms); }
  const humNodes = new Set();
  /** The hum (spec §9): a sine plus a little second harmonic, 80 ms ramps; only on SEND, never continuous. */
  function hum(w, sec, delay = 0) {
    const snd = soundOf(w, C);
    const dur = sec || (C.sound && C.sound.sendSeconds) || 1.5;
    G.humming = Math.max(G.humming, dur + delay);
    const ac = sfx.context, eng = sfx.engine, B = eng && eng.buses, out = B && B.cat ? B.cat.feedback : sfx.output;
    if (!ac || !out || kit.muted || sfx.muted || ac.state !== 'running') return;
    try {
      // pitch: the spacing's hz as a ratio of the stretched one (2 : 3 : 4 = do, sol, do′), played on the music's do
      const base = eng && eng.sc ? 440 * Math.pow(2, (eng.sc(0) - 69) / 12) : 262;
      const hz = base * (snd.hz / (SOUND.hz.stretched || 90));
      const t0 = ac.currentTime + delay, peak = 0.025 + 0.12 * snd.gain;    // short ≈ -8 dB under tall: taller is louder
      const g = ac.createGain(); g.connect(out);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + 0.08); g.gain.setValueAtTime(peak, t0 + dur - 0.08); g.gain.linearRampToValueAtTime(0, t0 + dur);
      const o1 = ac.createOscillator(); o1.type = 'sine'; o1.frequency.value = hz; o1.connect(g);
      const g2 = ac.createGain(); g2.gain.value = 0.25; g2.connect(g);
      const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = hz * 2; o2.connect(g2);
      const rec = { o1, o2, g, g2 };
      humNodes.add(rec);
      o1.start(t0); o2.start(t0); o1.stop(t0 + dur + 0.02); o2.stop(t0 + dur + 0.02);
      o1.onended = () => { humNodes.delete(rec); try { o1.disconnect(); o2.disconnect(); g.disconnect(); g2.disconnect(); } catch (_) { /* gone */ } };
    } catch (_) { /* never throw from a sound */ }
  }
  function humStopAll() { for (const r of humNodes) { try { r.o1.stop(); r.o2.stop(); r.g.disconnect(); } catch (_) { /* gone */ } } humNodes.clear(); G.humming = 0; }
  // ── the shaping sounds: water you can hear. Taller is a bigger, louder whoomp; shorter a small fwip; squeezed
  //    slides UP (a zip), stretched slides DOWN (a zooop), so even the knobs say louder / higher (docs/design/09) ──
  const voice = makeVoice(sfx);
  const water = (E, at, lo, hi, len, g) => E.N({ at, color: 'pink', a: len * 0.3, d: len * 0.7, g, filt: { type: 'bp', f: lo, f1: hi, ft: len * 0.9, q: 1.2 } });
  const sTall = () => { voice('shape', 0.05, (E) => { water(E, 0, 500, 1300, 0.2, 0.16); E.T({ type: 'triangle', f: E.hz(E.sc(0)), f1: E.hz(E.sc(4)), pt: 0.14, a: 0.01, d: 0.18, g: 0.12 }); E.N({ d: 0.006, g: 0.06, filt: { type: 'hp', f: 3000 } }); }); cap('tall', 900); };
  const sShort = () => { voice('shape', 0.05, (E) => { water(E, 0, 1200, 700, 0.12, 0.07); E.T({ type: 'triangle', f: E.hz(E.sc(4)), f1: E.hz(E.sc(2)), pt: 0.1, a: 0.005, d: 0.12, g: 0.05 }); }); cap('short', 900); };
  const sSqueeze = () => { voice('shape', 0.05, (E) => { E.T({ type: 'triangle', f: E.hz(E.sc(4) + 12), f1: E.hz(E.sc(7) + 12), pt: 0.08, a: 0.004, d: 0.1, g: 0.06 }); E.N({ a: 0.01, d: 0.07, g: 0.05, filt: { type: 'bp', f: 3000, f1: 5000, ft: 0.07, q: 1.5 } }); }); cap('squeeze', 900); };
  const sStretch = () => { voice('shape', 0.05, (E) => { E.T({ f: E.hz(E.sc(4) + 12), f1: E.hz(E.sc(0) + 12), pt: 0.2, a: 0.01, d: 0.22, g: 0.07 }); water(E, 0, 1600, 700, 0.22, 0.05); }); cap('stretch', 900); };
  const sEdge = () => { sfx.play('bump'); cap('edge', 800); };
  // the buoy bell (it only swings on a TALL wave's crests); twoBuoys rings two bells on their own notes
  const sDing = (deg) => { if (deg == null) sfx.play('buoyBell', { gain: 0.75 }); else voice('ding' + deg, 0.2, (E) => { const f = E.hz(E.sc(deg)); E.T({ f, a: 0.001, d: 1.1, g: 0.11 }); E.T({ f: f * 2.76, a: 0.001, d: 0.3, g: 0.03 }); E.T({ f: f / 2, a: 0.01, d: 0.8, g: 0.04 }); }); cap('bell', 900); };
  // the match chord: the tower's ring lights with an open, bright chord on the music's do (glock + a low do)
  const sBong = () => { voice('bong', 0.3, (E) => { [E.sc(0), E.sc(4), E.sc(7), E.sc(9)].forEach((m, i) => { const f = E.hz(m + 12), at = i * 0.04; E.T({ at, f, a: 0.001, d: 1.2, g: 0.09 }); E.T({ at, f: f * 2.76, a: 0.001, d: 0.3, g: 0.02 }); }); E.T({ f: E.hz(E.sc(0)), a: 0.01, d: 1.0, g: 0.08 }); E.N({ d: 0.006, g: 0.08, filt: { type: 'hp', f: 3000 } }); }); cap('match', 1400); };
  // a short wave only bobs the buoy: a little blup
  const sBlup = () => { voice('blup', 0.2, (E) => { E.T({ f: 330, f1: 620, pt: 0.05, a: 0.002, d: 0.08, g: 0.08 }); E.N({ d: 0.004, g: 0.03, filt: { type: 'hp', f: 3000 } }); }); cap('bob', 900); };
  const sStatic = () => { sfx.play('staticZap', { gain: 0.8 }); };
  // SEND: the paddle pushes the water out, a long low-to-mid whoosh under the hum
  const sSend = () => voice('send', 0.3, (E) => { water(E, 0, 300, 1400, 0.55, 0.12); E.T({ type: 'triangle', f: 300, f1: 200, pt: 0.05, a: 0.002, d: 0.07, g: 0.08 }); });
  // Juice limits (docs §4): shake ≤ 4 px, at most once per 500 ms, never on a wrong answer; hit-stop 40–80 ms on
  // successes only, off with "Less motion" and "Slower".
  let lastShake = -9;
  const shake = (px) => { if (S.time - lastShake < 0.5) return; lastShake = S.time; S.bump(Math.min(4, px)); };
  const hitStop = (ms) => { if (!rm() && !(kit.settings && kit.settings.slower)) S.hitPause(Math.max(40, Math.min(80, ms))); };

  // ── rails ──
  function railSet(key, label, color, off) {
    const b = railBtn(key); if (!b) return;
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    if (color) b.style.setProperty('--c', color);
    S.rail.off(key, !!off);
  }
  const LIVE = new Set(['toy', 'shape']);
  /** Lean: keycap + small picture + one word; `hide` takes a key off the bar (it does nothing in this moment). */
  function leanKey(key, label, { off = false, hide = false, pic = true } = {}) {
    const b = railBtn(key); if (!b) return;
    if (b.hidden !== hide) b.hidden = hide;
    const pe = b.querySelector('.tt-kpic'); if (pe) pe.hidden = !pic;
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    S.rail.off(key, !!off);
  }
  function leanRail() {
    const card = S.cardOpen || (kit.cards && kit.cards.open) || G.phase === 'card' || G.phase === 'done';
    if (card) {
      // under a card only its keys do something; the rest leave the bar
      for (const k of ['left', 'up', 'down']) leanKey(k, '', { hide: true });
      leanKey('right', G.cardRight || '', { hide: !G.cardRight, pic: false });
      leanKey('space', G.cardLabel || 'GO', { hide: !G.cardLabel, pic: false });
      S.hintKey(false);
      return;
    }
    if (G.choice || G.waitKey) {
      const many = G.choice && G.choice.n > 1;
      leanKey('left', 'BACK', { hide: !many, pic: false }); leanKey('right', 'NEXT', { hide: !many, pic: false });
      leanKey('up', '', { hide: true }); leanKey('down', '', { hide: true });
      leanKey('space', G.choice ? 'PICK' : 'NEXT', { pic: false });
      S.hintKey(!!G.choice && !G.choice.observe && !G.noHints);
      return;
    }
    // shaping: the pads that rest in this level leave the bar (only one thing can change)
    const live = LIVE.has(G.phase);
    leanKey('up', 'TALL', { off: !live, hide: G.lock === 'height' }); leanKey('down', 'SHORT', { off: !live, hide: G.lock === 'height' });
    leanKey('left', 'STRETCH', { off: !live, hide: G.lock === 'spacing' }); leanKey('right', 'SQUEEZE', { off: !live, hide: G.lock === 'spacing' });
    leanKey('space', 'SEND', { off: !live });
    S.hintKey(G.phase === 'toy' || (G.phase === 'shape' && !isRemix && !G.noHints));
  }
  /** Lean: a card is about to take the floor: no stale goal, balloon or hum tag; the bar shows the card's own key. */
  function leanCard(label, right) {
    if (!S.lean) return;
    S.instruct(''); S.voice.clear(); humPin.show(false);
    G.cardLabel = label; G.cardRight = right || null;
    leanRail();
  }
  function setRail() {
    if (S.lean) { leanRail(); guideGlow(); return; }
    if (G.choice || G.waitKey) {
      railSet('up', '—', K.banana, true); railSet('down', '—', K.banana, true);
      railSet('left', G.choice ? '◀ CHOICE' : '—', K.bananaHi, !G.choice); railSet('right', G.choice ? 'CHOICE ▶' : '—', K.bananaHi, !G.choice);
      railSet('space', G.choice ? 'CHOOSE' : 'NEXT', K.limeUi, false);
    } else {
      const live = LIVE.has(G.phase);
      railSet('up', 'TALL', K.banana, !live || G.lock === 'height'); railSet('down', 'SHORT', K.banana, !live || G.lock === 'height');
      railSet('left', 'STRETCH', K.orange, !live || G.lock === 'spacing'); railSet('right', 'SQUEEZE', K.orange, !live || G.lock === 'spacing');
      railSet('space', 'SEND', K.limeUi, !live);
    }
    guideGlow();
  }
  function scanKeys() {
    if (G.choice) return ['left', 'right', 'space'];
    if (G.waitKey) return ['space'];
    const k = [];
    if (G.lock !== 'height') k.push('up', 'down');
    if (G.lock !== 'spacing') k.push('left', 'right');
    k.push('space');
    return k;
  }
  function guideGlow() {
    for (const k of ['up', 'down', 'left', 'right', 'space']) S.rail.glow(k, false);
    if (G.phase === 'toy') { S.rail.glow(['up', 'down', 'right', 'left', 'space'][Math.min(4, G.toyPresses % 6)], G.toyPresses < 7); return; }
    const it = it0();
    if (it.guided && !G.busy && !G.choice && G.phase === 'shape') { const k = wantKey(); if (k) S.rail.glow(k, true); }
  }

  // ── flow ──
  function playList(lv) {
    const skip = (C.trim && C.trim[lv.id]) || (useTrim ? TRIM[lv.id] : null) || [];
    return lv.items.filter((d, i) => !d.spicy && !skip.includes(i));
  }
  function waveSlots() {
    let n = 0;
    for (const lv of levels) for (const d of playList(lv)) { if (d.scored === false) continue; if (d.type === 'match' || d.type === 'ring') n++; if (d.type === 'call') n += (d.targets || []).length; }
    return Math.max(1, n);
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
    G.ii = 0; G.list = playList(lv);
    const first0 = G.list[0];
    const toyNow = !!(first0 && first0.type === 'toy' && !G.toyDone);
    hud.level(toyNow ? 0 : G.li + 1, toyNow ? 0 : levels.length);     // free play runs at the game0 bed (endToy shows the pips)
    hud.title(`${qTitle} · ${lv.name}`);
    if (G.li < levels.length - 1 || !G.keepRings) { G.rings = 0; G.lit = [0, 0, 0, 0]; }
    hud2();
    const first = G.list[0];
    if (first && first.type === 'toy' && !G.toyDone) return itemStart(my);
    G.phase = 'card'; setRail();
    const goal = (qLevels[G.li] && qLevels[G.li].goal) || '';
    leanCard('PLAY');
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || goal || '', goal && !S.lean ? { text: goal, small: true } : null],   // lean: the new idea alone
      keys: [{ key: 'space', label: 'PLAY', primary: true }] });
    if (!ok(my)) return;
    if (G.list[0] && G.list[0].type === 'toy') G.ii = 1;
    itemStart(my);
  }
  function resetItemUI() {
    G.sSay++; sBubblePin.show(false); hidePanel(); setTask(null); setWords(null); setPips(0); setHum(null); clearArrows();
    G.freeze = false; G.warp = 1; G.overlay = 0; G.ear = false; G.hideWave = false; SP.ride = 0; SP.busy = false;
    SP.x = SHOME[0]; SP.y = SHOME[1]; SP.z = SHOME[2];
    B2.g.visible = false; B2.line.visible = false;
    stat.setMood('happy'); renderWave();
  }
  async function itemStart(my, o = {}) {
    const def = o.def || G.list[G.ii];
    if (!def) return levelDone(my);
    const it = Object.assign({}, def, { li: G.li, ii: G.ii, id: def.id || `${G.li + 1}.${G.ii + 1}` });
    G.item = it;
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.misses = 0; G.queue = []; G.busy = false; G.firstSend = true; G.shaped = false; G.usedHint = false; G.nopes = 0;
    G.noHints = !!G.noHintsNext; G.noHintsNext = false; G.lock = it.lock || null; G.target = null;
    S.notYet.reset();
    resetItemUI();
    G.phase = 'busy'; setRail();
    const handler = {
      toy: toyStart, shape: shapeStart, drum: drumStart, match: matchStart, ring: ringStart, call: callStart, rope: ropeItem,
      predict: predictItem, rule: cardItem, label: cardItem, name: cardItem, pick: cardItem, card: cardItem,
    }[it.type];
    if (!handler) { G.ii++; return itemStart(my); }
    return handler(my);
  }
  function record(kind, first, o = {}) {
    const it = it0();
    if (isRemix || it.scored === false) return;
    G.log.push({ li: G.li, id: it.id, kind, first: !!first, rule: o.rule || null, hint: !!G.usedHint });
    hud2();
  }
  async function finishItem(my, text) {
    const it = it0();
    G.phase = 'won'; G.busy = true; setRail(); clearArrows();
    sfx.play('great'); shake(2);
    setMood('proud', 3); stat.setMood('proud');
    const line = text || it.after;
    if (S.lean) { const w = { match: 'A match!', call: 'The tower is awake!', ring: 'The bell rang!', shape: 'Nice wave!', drum: 'Into the wave log!', rope: 'Into the wave log!', rule: 'Right!', label: 'Right!', name: 'Right!', pick: 'Right!', card: 'Right!' }[it.type]; if (w) leanAsk(w); }
    if (line) say(line, 'proud');
    await kit.after(rm() ? 900 : Math.min(3400, 1500 + String(line || '').length * 24));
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
    const rs = G.log.filter((r) => r.li === G.li);
    const firsts = rs.filter((r) => r.first).length;
    const stars = !rs.length ? 3 : firsts === rs.length ? 3 : firsts * 2 >= rs.length ? 2 : 1;
    G.phase = 'card'; setRail(); resetItemUI(); sayWrap.style.display = 'none';
    if (G.li + 1 < levels.length) {
      leanCard('NEXT LEVEL');
      await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: levels[G.li].name, stars: [stars, 3],
        lines: [levels[G.li].newIdea || '', rs.length && !S.lean ? { text: `Right on the first try: ${firsts} of ${rs.length}.`, small: true } : null],   // lean: the chips count
        keys: [{ key: 'space', label: 'NEXT LEVEL', primary: true }] });
      if (!ok(my)) return;
      G.li++;
      return levelStart(my);
    }
    finish();
  }
  function tally() {
    const waves = waveSlots();
    const firstSends = G.log.filter((r) => r.kind === 'wave' && r.first).length;
    const rules = G.log.filter((r) => r.kind === 'rule' && r.first && !r.hint).length;
    return { waves, firstSends, rules };
  }
  async function finish() {
    const my = run;
    const t = tally();
    const stars = starsFor(t, C.stars || {});
    G.phase = 'done'; setRail();
    S.burst([TX, 12, 0], { count: 60, up: 10, speed: 9, colors: CLIPS });
    setMood('proud', 10);
    if (!G.completed) { G.completed = true; ctx.complete({ stars, score: t.firstSends, data: { firstSends: t.firstSends, waves: t.waves, rules: t.rules, log: G.log.slice() } }); }
    const need = Math.max(1, Math.ceil((10 / 14) * t.waves));
    const next = stars < 2 ? `For more stars: match a wave on your first try (${t.firstSends} of ${t.waves} today, ${need} for two stars).`
      : stars < 3 ? 'For three stars: get both rule cards right with no hint: taller is louder, squeezed is higher.' : 'Taller, louder. Squeezed, higher. Tested twice!';
    leanCard('PLAY AGAIN');
    // lean: a card says at most two short things (docs/design/12): one story beat, then the next star
    const leanNext = stars < 2 ? `Next star: ${need} waves matched on the first try.` : stars < 3 ? 'Next star: both rule cards, no hint.' : null;
    await kit.cards.finish({ stars, score: t.firstSends, title: 'The tower woke up!', lines: S.lean ? [C.doneShort || 'Ohm writes it down: taller, louder; squeezed, higher.', leanNext].filter(Boolean) : [C.done || FALLBACK.done, next] });
    if (!ok(my)) return;
    const spicy = levels.flatMap((lv, li) => lv.items.map((d) => ({ d, li }))).find((x) => x.d.spicy);
    if (spicy && !G.spicyDone) {
      G.phase = 'card';
      leanCard('TRY IT', 'PLAY AGAIN');
      const k = await S.card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY!', title: 'Two buoys', lines: [spicy.d.story || '', { text: 'A bonus: which bell rings first?', small: true }],
        keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'right', label: 'PLAY AGAIN' }] });
      if (!ok(my)) return;
      if (k === 'space') { G.spicyDone = true; G.li = spicy.li; G.list = [spicy.d]; G.ii = 0; G.afterSpicy = true; G.keepRings = true; return itemStart(my); }
    }
    restart(my);
  }
  function restart(my) { G.li = 0; G.toyDone = true; G.log = []; G.keepRings = false; G.rings = 0; G.lit = [0, 0, 0, 0]; hud2(); levelStart(my); }

  // ── choice cards ──
  function waveSvg(w, W = 96, H = 40) {
    const A = (GEOM.amp[w.height] / 1.9) * (H / 2 - 5), n = GEOM.crests[w.spacing];
    let d = '';
    for (let i = 0; i <= 60; i++) { const x = 3 + ((W - 6) * i) / 60; d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${(H / 2 - A * Math.sin((i / 60) * n * 2 * Math.PI)).toFixed(1)}`; }
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><line x1="3" y1="${H / 2}" x2="${W - 3}" y2="${H / 2}" stroke="${K.gray}" stroke-width="2" stroke-dasharray="4 4"/><path d="${d}" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }
  function choose(o) {
    return new Promise((resolve) => {
      const gone = o.gone || new Set();
      const col = o.choices.some((c) => String(c).length > 20);
      const cols = [K.bananaHi, K.limeHi, '#ffc49e', '#ffffff'];
      const tile = (c, k) => { const w = o.pictures ? parseWave(c) : null; return `<div class="tt-tile${gone.has(k) ? ' is-gone' : ''}" style="--c:${cols[k % 4]}">${col || o.numbers ? `<span class="tt-tile__n">${k + 1}</span>` : ''}${w ? waveSvg(w) : ''}<span>${esc(c)}</span></div>`; };
      const box = S.lean
        // lean: only the tiles, in one fixed place (top centre); the question is the instruction line, the story Ohm's balloon
        ? mk('tt-choice' + (col ? ' is-col' : ''), `<div class="tt-choice__tiles">${o.choices.map(tile).join('')}</div>`)
        : mk('tt-choice' + (col ? ' is-col' : ''), `${o.kicker ? `<div class="tt-choice__kick">${esc(o.kicker)}</div>` : ''}${o.story ? `<div class="tt-choice__story">${esc(o.story)}</div>` : ''}<div class="tt-choice__ask">${esc(o.ask)}</div>
        <div class="tt-choice__tiles">${o.choices.map(tile).join('')}</div>
        <div class="tt-choice__keys"><span class="s25-key">←</span><span class="s25-key">→</span> choose · <span class="s25-key">SPACE</span> pick</div>`);
      S.view.appendChild(box);
      let sel = 0; while (gone.has(sel) && sel < o.choices.length - 1) sel++;
      G.choice = { box, sel, n: o.choices.length, answer: o.answer, kind: o.kind || 'card', observe: !!o.observe, gone,
        done: (k) => { box.remove(); G.choice = null; sayWrap.style.display = sayT.textContent && !S.lean ? '' : 'none'; taskEl.style.display = G.taskOn && !G.panel ? '' : 'none'; showWaveBox(); wordsPin.show(!!G.wordsOn); signLab.show(!S.lean && G.sign === 'wire'); if (G.pipsOn) pipsPin.show(true); setRail(); resolve(k); } };
      box.querySelectorAll('.tt-tile').forEach((t, k) => t.classList.toggle('is-on', k === sel));
      sayWrap.style.display = 'none'; taskEl.style.display = 'none'; waveEl.style.display = 'none'; wordsPin.show(false); signLab.show(false); sBubblePin.show(false);
      G.pipsOn = pipsPin.shown; pipsPin.show(false);
      if (S.lean) { S.instruct(o.ask, { read: () => sfx.say(`${o.ask} ${o.choices.join('. ')}`), speak: false }); humPin.show(false); }
      if (kit.settings.readAloud) { try { sfx.say(`${o.ask}. ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`); } catch (_) { /* no speech */ } }
      hud.describe(`${o.ask} ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`);
      setRail();
    });
  }
  function choiceKey(key) {
    const Pc = G.choice; if (!Pc) return;
    G.idle = 0;
    const tiles = Pc.box.querySelectorAll('.tt-tile');
    if (key === 'left' || key === 'right') {
      const dir = key === 'right' ? 1 : -1;
      for (let k = 0; k < Pc.n; k++) { Pc.sel = (Pc.sel + dir + Pc.n) % Pc.n; if (!Pc.gone.has(Pc.sel)) break; }
      tiles.forEach((t, k) => t.classList.toggle('is-on', k === Pc.sel));
      sfx.play('menuMove', { i: Pc.sel * 2 + 1 });
    } else if (key === 'space') {
      if (Pc.gone.has(Pc.sel)) { S.notYet(key, { shout: false }); return; }
      sfx.play('menuSelect'); Pc.done(Pc.sel);
    } else sfx.play('tick');
  }
  /** A card that comes back with a choice struck out after each miss. Resolves true when right on the first pick. */
  async function cardLoop(my, o, onMiss) {
    const gone = new Set(); let first = true;
    for (;;) {
      const k = await choose(Object.assign({}, o, { gone }));
      if (!ok(my)) return null;
      if (k === o.answer) return first;
      first = false; gone.add(k); G.misses++;
      sfx.miss();
      if (onMiss) await onMiss(k);
      else { say('Open circuit! Think about the pond. Try another.', 'thinking'); await kit.after(rm() ? 500 : 1100); }
      if (!ok(my)) return null;
      if (G.misses >= 2 && !G.noHints) autoHint();
    }
  }

  // ── the panel (Ohm models, likeNotLike) ──
  function showPanel(html) {
    hidePanel();
    const box = mk('tt-panel', html);
    S.view.appendChild(box); G.panel = box; taskEl.style.display = 'none';
    return box;
  }
  function hidePanel() { if (G.panel) { G.panel.remove(); G.panel = null; G.air = null; if (G.taskOn && !G.choice) taskEl.style.display = ''; } }
  function waitSpace(ms) {
    return new Promise((resolve) => {
      let done = false;
      const end = () => { if (done) return; done = true; G.waitKey = null; setRail(); resolve(); };
      G.waitKey = end; setRail();
      if (ms) kit.after(ms, end);
    });
  }

  // ── arrows (spec §3: DOM-pinned, only when Ohm explains, in `label`, or with ?arrows=1) ──
  const _p = { x: 0, y: 0 };
  const scr = (x, y, z = 1.75) => { const p = S.project([x, y, z], _p); return [p.x, p.y]; };
  const alabs = [];
  function clearArrows() { G.arrows = null; arrowSvg.innerHTML = ''; for (const l of alabs) l.remove(); alabs.length = 0; if (S.lean) restPin.show(false); }
  function setArrows(list) {
    clearArrows();
    G.arrows = list;
    if (S.lean) restPin.show(true);
    for (const a of list) { const l = mk(`tt-alab is-${a.kind}${a.n ? ' is-n' : ''}${a.blink ? ' tt-blink' : ''}`, esc(a.n || a.text || '')); arrowsEl.appendChild(l); alabs.push(l); a.el = l; }
  }
  function firstCrestX() {
    // crests where K(x - X0) - phi = π/2 + 2πn; the first one at least a little right of the paddle
    const lam = (2 * Math.PI) / P.K;
    let x = X0 + (Math.PI / 2 + P.phi) / P.K;
    x = X0 + (((x - X0) % lam) + lam) % lam;
    if (x < X0 + 0.4) x += lam;
    while (x + lam < -3.5 && x + 2 * lam <= X1) x += lam;
    return x;
  }
  function arrowPath(a, b, col, heads) {
    const [x1, y1] = a, [x2, y2] = b;
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const head = (x, y, sx, sy) => `M${(x - sx * 13 - sy * 8).toFixed(1)} ${(y - sy * 13 + sx * 8).toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}L${(x - sx * 13 + sy * 8).toFixed(1)} ${(y - sy * 13 - sx * 8).toFixed(1)}`;
    let d = `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
    if (heads.includes('b')) d += head(x2, y2, ux, uy);
    if (heads.includes('a')) d += head(x1, y1, -ux, -uy);
    if (heads.includes('t')) d += `M${(x1 - uy * 10).toFixed(1)} ${(y1 + ux * 10).toFixed(1)}L${(x1 + uy * 10).toFixed(1)} ${(y1 - ux * 10).toFixed(1)}`;
    return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  function drawArrows() {
    const list = G.arrows; if (!list) return;
    const cx = firstCrestX(), lam = (2 * Math.PI) / P.K, A = P.A;
    let html = '';
    for (const a of list) {
      let p, q, lab;
      if (a.kind === 'amp') { p = scr(cx, REST); q = scr(cx, REST + A); html += arrowPath(p, q, K.banana, 'tb'); lab = [p[0], p[1] + 12, 'down']; }
      else if (a.kind === 'len') {
        const y = REST + A + 0.75; p = scr(cx, y); q = scr(cx + lam, y);
        const d1 = scr(cx, REST + A + 0.12), d2 = scr(cx + lam, REST + A + 0.12);
        html += `<path d="M${p[0]} ${p[1]}L${d1[0]} ${d1[1]}M${q[0]} ${q[1]}L${d2[0]} ${d2[1]}" stroke="${INK}" stroke-width="3" stroke-dasharray="5 5"/>`;
        html += arrowPath(p, q, K.orange, 'ab'); lab = [(p[0] + q[0]) / 2, p[1] - 6, 'up'];
      } else { const y = FLOOR - 0.75; p = scr(X0, y); q = scr(X1, y); html += arrowPath(p, q, K.grayHi, 'ab'); lab = [(p[0] + q[0]) / 2, p[1] + 6, 'down']; }
      if (a.el) {
        const tr = lab[2] === 'right' ? 'translate(-100%,-50%)' : lab[2] === 'up' ? 'translate(-50%,-100%)' : 'translate(-50%,0)';
        a.el.style.transform = `translate(${Math.round(lab[0])}px,${Math.round(lab[1])}px) ${tr}`;
      }
      if (a.blink) html = `<g class="tt-blink">${html}</g>`;
    }
    arrowSvg.innerHTML = html;
  }

  // ── SEND: the hum, the rice, the paddle's push, and a lime front that rides the wave to the tower ──
  async function doSend(my, o = {}) {
    const w = { ...G.wave };
    G.busy = true; setRail(); G.shaped = false;
    G.sends++;
    if (G.phase === 'toy') G.toyPresses++;
    sSend(); hum(w);
    G.kick = 1; G.rice = soundOf(w, C).gain; cap('send', 1500);
    kit.after(260, () => { if (alive) cap('rice', 1100); });
    setHum(sentLine(w));
    ohm.squash(-0.12); setMood('curious', 2);
    G.send = { x: X0, w, A: GEOM.amp[w.height], dings: 0, crests: 0, passed: false, lastY: null, lastDy: 0, psi: 0, done: false, slow: !!o.slow };
    await until(() => !G.send || G.send.x >= X1);
    if (!ok(my)) return w;
    if (G.send) G.send.arrived = true;
    return w;
  }
  /** After the front passes the buoy: wait for its next three crests (dings for a tall wave). */
  const sendSettled = () => until(() => !G.send || G.send.crests >= 3);

  // ── the tower's funny answers (spec §6), then the model ──
  async function funny(res, w, target, my) {
    const hd = Math.sign(HEIGHTS.indexOf(w.height) - HEIGHTS.indexOf(target.height));
    const sd = Math.sign(SPACINGS.indexOf(w.spacing) - SPACINGS.indexOf(target.spacing));
    if (res === 'heightOff' || res === 'bothOff') {
      if (hd > 0) { G.flap = 1; G.cupDir = -2.5; cap('flap', 1400); voice('flap', 0.5, (E) => { for (let k = 0; k < 4; k++) E.N({ at: k * 0.11, color: 'pink', a: 0.01, d: 0.06, g: 0.1, filt: { type: 'bp', f: 1500 * E.rv(0.1), q: 1 } }); }); }
      else { G.lean = 1; cap('lean', 1400); voice('lean', 0.5, (E) => E.T({ type: 'triangle', f: 300, f1: 420, pt: 0.25, a: 0.02, d: 0.25, g: 0.06 })); }
      await kit.after(rm() ? 500 : 1200);
      if (!ok(my)) return;
    }
    if (res === 'spacingOff' || res === 'bothOff') {
      if (sd > 0) { voice('squeak', 0.5, (E) => { E.T({ type: 'triangle', f: 1700, f1: 2600, pt: 0.3, a: 0.01, d: 0.3, g: 0.04, filt: { type: 'bp', f: 2200, q: 2 } }); E.T({ at: 0.3, type: 'triangle', f: 2200, f1: 3000, pt: 0.18, a: 0.01, d: 0.2, g: 0.03, filt: { type: 'bp', f: 2600, q: 2 } }); }); cap('squeak', 1500); birdsFly(); }
      else { G.sag = 1; voice('yawn', 1, (E) => { E.T({ type: 'triangle', f: 330, f1: 190, pt: 0.8, a: 0.08, d: 0.8, g: 0.08, vib: { rate: 5, cents: 30, delay: 0.15 } }); E.N({ color: 'pink', a: 0.1, d: 0.6, g: 0.04, filt: { type: 'bp', f: 900, q: 0.8 } }); }); cap('yawn', 1500); }
      await kit.after(rm() ? 500 : 1200);
    }
  }
  function birdsFly() { birds.forEach((b, k) => { b.away = 1; b.spr.setMood('fly'); b.vx = -2.5 - k * 0.9; b.vy = 2.6 + k * 0.5; }); }
  /** The model (always): the wire floats down over the pond's wave; the arrow that does not match blinks. */
  async function showModel(res, my, o = {}) {
    const blinkH = res === 'heightOff' || res === 'bothOff', blinkS = res === 'spacingOff' || res === 'bothOff';
    const showWire = G.sign === 'wire' && !o.noWire;
    G.freeze = true;
    if (showWire) kit.tween(G, { overlay: 1 }, rm() ? 60 : 650, 'inOut');
    setArrows([{ kind: 'amp', text: 'amplitude: height', blink: blinkH }, { kind: 'len', text: 'wavelength: spacing', blink: blinkS }]);
    const q = o.ear ? LINES.earQ : res === 'heightOff' ? LINES.heightQ : res === 'spacingOff' ? LINES.spacingQ : LINES.bothQ;
    if (S.lean) { leanAsk(q); say(L_(o.ear ? 'earOff' : res), 'thinking'); }   // lean: the question on the line, the why in Ohm's balloon
    else say(`${L_(o.ear ? 'earOff' : res)} ${q}`.trim(), 'thinking');
    await kit.after(rm() ? 1800 : 3600);
    if (!ok(my)) return;
    if (showWire) await kit.tween(G, { overlay: 0 }, rm() ? 60 : 550, 'inOut');
    G.freeze = false;
    if (!arrowsOn) clearArrows();
  }
  async function lightRing(my, k) {
    const i = Math.max(0, Math.min(3, k));
    G.lit[i] = 1; G.ringFlash[i] = 1; G.rings = Math.max(G.rings, i + 1); hud2(); S.hud.flash('rings');
    sBong(); shake(3); hitStop(60); G.cupDir = 3;
    S.burst([TX, RING_Y[i] + 0.4, 0.6], { count: 22, up: 6, speed: 6, colors: [K.lime, K.limeHi, K.white, K.banana] });
    if (!S.lean) S.shout('BONG!', [TX - 2.5, RING_Y[i] + 1.2, 0], { color: K.lime, size: 44 });   // lean: the ring lights, the bong sounds
    void my;
  }

  // ── items ──
  function toyStart(my) {
    setWave(START); setSign('blank');
    G.phase = 'toy'; G.toyT = 0; G.toyPresses = 0;
    hud.title(`${qTitle} · free play`);
    setTask('THE TOWER POND', esc(it0().prompt || LINES.toyHint));
    leanAsk();
    say('A wave! Bumps with a height, and a space between them.', 'curious');
    setRail();
    void my;
  }
  async function endToy() {
    const my = run;
    G.phase = 'card'; G.toyDone = true; setRail();
    say(it0().after || '', 'proud');
    await kit.after(rm() ? 300 : 800);
    if (!ok(my)) return;
    leanCard("LET'S GO");
    await S.card({ kind: 'toyEnd', kicker: S.lean ? null : 'THE TOWER POND', title: 'Make Waves!', lines: [it0().after || 'Four pads change the wave, and the SEND pad lets you hear it.', 'Shape a wave and SEND it to wake the tower.'],
      keys: [{ key: 'space', label: "LET'S GO", primary: true }] });
    if (!ok(my)) return;
    if (levels[G.li]) { hud.title(`${qTitle} · ${levels[G.li].name}`); hud.level(G.li + 1, levels.length); }   // the bed adds level 1's layer
    G.ii++;
    itemStart(my);
  }
  function shapeStart(my) {
    const it = it0();
    if (it.start) setWave(it.start);
    else if (!G.shapeSeen) setWave(START);
    G.shapeSeen = true;
    G.target = it.target; setSign('wire');
    G.phase = 'shape';
    setTask('SHAPE IT', esc(it.prompt || LINES.sendShape));
    leanAsk();
    dSay(it.prompt || LINES.sendShape, 'curious');
    setRail();
    void my;
  }
  function drumStart(my) {
    const it = it0();
    G.drumK = 0; G.target = it.waves[0]; setSign('wire');
    G.phase = 'shape';
    setTask('YOUR REAL RICE DRUM', esc(it.prompt || ''), 'is-ear');
    leanAsk();
    say('Speaker at half volume. Everyone: watch the real rice!', 'curious');
    setRail();
    void my;
  }
  function matchStart(my) {
    const it = it0();
    setWave(it.start || G.wave);
    G.target = it.target;
    if (it.by === 'ear') {
      G.ear = true; setSign('fog');
      setTask('BY EAR', esc(it.story || 'The tower plays its wave. Build it from the sound.'), 'is-ear');
      setWords(`<small>THE TOWER HUMS</small>${esc(cap1(describe(it.target, C)))}`, 'is-ear');
      kit.after(rm() ? 300 : 900, () => { if (G.item === it) towerHum(); });
    } else {
      setSign('wire');
      setTask('MATCH THE WIRE', it.lock ? `Only the <b>${it.lock === 'spacing' ? 'height' : 'spacing'}</b> can change. Match the wire, then SEND.` : 'Match the wire, one thing at a time. Then SEND.');
    }
    G.phase = 'shape';
    leanAsk();
    if (it.by === 'ear') say('Listen! Loud or quiet is height. High or low is spacing.', 'curious');
    else dSay(it.lock === 'spacing' ? 'Height only. The spacing pads are resting.' : it.lock === 'height' ? 'Spacing only. The height pads are resting.' : 'Height and spacing. Change one thing at a time.', 'calm');
    renderWave(); setRail();
    void my;
  }
  function towerHum() {
    const w = G.target; if (!w) return;
    hum(w); cap('tower', 1500); G.ringFlash = G.ringFlash.map((x) => Math.max(x, 0.5)); G.cupDir = 2;
    setHum(`${S.lean ? 'Tower' : 'The tower'}: ${describe(w, C)}`, 'is-ear');
  }
  function ringStart(my) {
    const it = it0();
    setWave(it.start || G.wave);
    G.ringCount = 0; G.target = null; setSign('blank');
    setTask('RING THE BELL', esc(it.story || ''));
    setPips(it.rings || 3, 0, '', 'DING ');
    G.phase = 'shape';
    leanAsk();
    say('The paddle is over here. The bell is way over there.', 'curious');
    setRail();
    void my;
  }
  function callStart(my) {
    const it = it0();
    G.callK = 0; G.keepRings = true; G.rings = 0; G.lit = [0, 0, 0, 0]; hud2();
    G.target = it.targets[0]; setSign('fog');
    setTask('THE TOWER\'S CALL', esc(it.story || ''), 'is-call');
    callWords();
    G.phase = 'shape';
    leanAsk();
    say('No wire this time. Read the words. Picture the wave. Build it.', 'calm');
    setRail();
    void my;
  }
  function callWords() {
    const it = it0(); const t = it.targets[G.callK];
    setWords(`<small>WAVE ${['ONE', 'TWO', 'THREE', 'FOUR'][G.callK] || ''} OF FOUR</small>${esc(t.say)}`);
  }

  async function onSend(my) {
    const it = it0();
    const w = await doSend(my);
    if (!ok(my)) return;
    const ph = G.phase;
    if (ph === 'toy') { G.busy = false; afterMove(); return; }
    if (isRemix) return remixSent(my, w);
    if (it.type === 'shape') {
      if (same(w, it.target)) { await kit.after(rm() ? 200 : 500); if (!ok(my)) return; return finishItem(my); }
      dSay(it.prompt || LINES.sendShape, 'curious');
      G.busy = false; afterMove(); return;
    }
    if (it.type === 'drum') {
      if (same(w, it.waves[G.drumK])) {
        G.drumK++;
        if (G.drumK < it.waves.length) { G.target = it.waves[G.drumK]; setSign('wire'); say(LINES.nowShort, 'curious'); G.busy = false; afterMove(); return; }
        await kit.after(rm() ? 300 : 900);
        if (!ok(my)) return;
        G.busy = true; G.phase = 'busy';
        await choose({ kicker: 'YOUR RICE DRUM', ask: it.ask, choices: it.choices, observe: true, kind: 'observe' });
        if (!ok(my)) return;
        say(L_('observed'), 'proud');
        await kit.after(rm() ? 700 : 1500);
        if (!ok(my)) return;
        return finishItem(my);
      }
      dSay(LINES.sendShape, 'curious'); G.busy = false; afterMove(); return;
    }
    if (it.type === 'ring') {
      await sendSettled();
      if (!ok(my)) return;
      const rang = bellRings(w);
      if (G.firstSend) record('wave', rang);
      if (rang) { say(L_('bell'), 'proud'); await kit.after(rm() ? 500 : 1100); if (!ok(my)) return; return finishItem(my); }
      G.firstSend = false; G.misses++;
      say(L_('noBell'), 'thinking');
      G.busy = false; afterMove();
      if (G.misses >= 2 && !G.noHints) autoHint();
      return;
    }
    if (it.type === 'match' || it.type === 'call') return judgeAt(my, w);
    G.busy = false; afterMove();
  }
  async function judgeAt(my, w) {
    const it = it0();
    const target = G.target;
    const res = judgeSend(w, target);
    if (res === 'match') {
      record('wave', G.firstSend);
      const s = soundOf(w, C);
      say(L_('match', { loud: s.loud, pitch: s.pitch }), 'proud');
      if (it.type === 'call') {
        lightRing(my, G.callK);
        G.callK++;
        if (G.callK < it.targets.length) leanAsk('A match!');
        if (G.callK < it.targets.length) {
          await kit.after(rm() ? 900 : 2000);
          if (!ok(my)) return;
          G.target = it.targets[G.callK]; G.firstSend = true; G.misses = 0; G.rung = 0; G.usedHint = false;
          callWords(); say(LINES.callNext, 'calm'); leanAsk();
          G.busy = false; afterMove(); return;
        }
        await kit.after(rm() ? 600 : 1200);
        if (!ok(my)) return;
        it.targets.forEach((tg, k) => hum(tg, 0.6, k * 0.62));
        cap('tower', 2600); G.cupDir = 4;
        await kit.after(rm() ? 900 : 2600);
        if (!ok(my)) return;
        return finishItem(my);
      }
      lightRing(my, G.rings);
      await kit.after(rm() ? 500 : 1300);
      if (!ok(my)) return;
      return finishItem(my);
    }
    if (G.firstSend) record('wave', false);
    G.firstSend = false; G.misses++;
    ohm.setMood('puzzled');
    await funny(res, w, target, my);
    if (!ok(my)) return;
    if (G.ear) { towerHum(); }
    if (it.type === 'call') { callWords(); }
    await showModel(res, my, { ear: G.ear, noWire: it.type === 'call' || G.ear });
    if (!ok(my)) return;
    if (it.type === 'call') say(`Read it again: ${it.targets[G.callK].say}.`, 'calm');
    leanAsk();
    G.busy = false; afterMove();
    if (G.misses >= 2 && !G.noHints) autoHint();
  }

  // L2 / L3 / L5 / spicy — predict: one pick, then the pond shows what happens
  async function predictItem(my) {
    const it = it0();
    setSign('blank');
    if (it.twist === 'staticSqueeze') {
      setWave({ height: G.wave.height, spacing: 'medium' });
      SP.busy = true; await kit.tween(SP, { x: X0 + 1.5, y: RIM + 0.4, z: 1.2 }, rm() ? 80 : 520, 'inOut');
      if (!ok(my)) return;
      stat.setMood('proud'); stat.hop(0.8); staticSay(LINES.louder, 2400); sStatic();
    } else if (it.twist === 'staticRide') {
      setWave({ height: 'medium', spacing: 'medium' });
      SP.busy = true; stat.setMood('happy+case'); staticSay(LINES.ride, 2400); sStatic();
      await kit.tween(SP, { x: BX, y: REST + 2.2, z: 0.3 }, rm() ? 80 : 700, 'inOut');
      if (!ok(my)) return;
      SP.ride = 1;
    } else if (it.twist === 'twoBuoys') {
      setWave({ height: 'tall', spacing: 'medium' });
      B2.g.visible = true; B2.line.visible = true;
      S.burst([BUOY2X, REST + 1, 0], { count: 14, up: 4, colors: [K.red, K.white, K.banana] });
    }
    if (S.lean) { if (it.story) say(it.story, 'curious'); } else say(it.story || it.ask, 'curious');
    await kit.after(rm() ? 300 : 1100);
    if (!ok(my)) return;
    const k = await choose({ kicker: it.spicy ? 'SPICY! PREDICT' : 'PREDICT', story: it.story, ask: it.ask, choices: it.choices, answer: it.answer, kind: 'predict' });
    if (!ok(my)) return;
    const right = k === it.answer;
    record('card', right);
    G.busy = true;
    leanAsk(it.twist === 'staticRide' ? null : it.twist === 'twoBuoys' ? 'Watch the two bells.' : 'Listen to the hum.');
    if (it.twist === 'staticSqueeze' || (!it.twist && /squeeze/i.test(it.ask))) await squeezeDemo(my, it.twist === 'staticSqueeze');
    else if (it.twist === 'staticRide') await rideDemo(my);
    else if (it.twist === 'twoBuoys') await twoBuoyDemo(my);
    if (!ok(my)) return;
    say(right ? L_('predictRight') : L_('predictSurprise'), right ? 'proud' : 'surprised');
    await kit.after(rm() ? 700 : 1700);
    if (!ok(my)) return;
    finishItem(my);
  }
  async function squeezeDemo(my, isStatic) {
    // the same height, squeezed: the hum goes up and gets no louder
    const h = G.wave.height;
    setWave({ height: h, spacing: 'medium' });
    hum(G.wave, 1.0); setHum(sentLine(G.wave)); G.rice = soundOf(G.wave, C).gain; G.kick = 1;
    await kit.after(rm() ? 700 : 1300);
    if (!ok(my)) return;
    if (isStatic) { stat.hop(0.5); sStatic(); }
    setWave({ height: h, spacing: 'squeezed' }); renderWave('s'); sSqueeze();
    await kit.after(rm() ? 300 : 600);
    if (!ok(my)) return;
    hum(G.wave, 1.0); setHum(sentLine(G.wave)); G.rice = soundOf(G.wave, C).gain; G.kick = 1;
    if (isStatic) { stat.setMood('surprised+ears'); cap('ears', 1200); await kit.after(rm() ? 500 : 1000); if (!ok(my)) return; stat.setMood('puzzled'); staticSay(LINES.noLouder, 2600); stat.squash(0.3); }
    await kit.after(rm() ? 600 : 1400);
    if (!ok(my)) return;
    if (isStatic) { await kit.tween(SP, { x: SHOME[0], y: SHOME[1], z: SHOME[2] }, rm() ? 80 : 520, 'inOut'); SP.busy = false; stat.setMood('happy'); }
  }
  async function rideDemo(my) {
    // ten waves roll under the buoy (fast forward); it bobs and stays by its mark
    setPips(10, 0, 'is-ride', 'WAVES ');
    G.warp = rm() ? 1 : 3; G.rideCount = 0; G.counting = true;
    leanAsk('Watch the buoy and the mark behind it.');
    dSay('Watch the buoy and the mark on the wall.', 'curious');
    await until(() => G.rideCount >= 10 || !alive);
    if (!ok(my)) return;
    G.counting = false; G.warp = 1;
    stat.setMood('puzzled+map'); sStatic(); cap('static', 1500); staticSay(LINES.stillHere, 2600);
    if (!S.lean) S.shout('STILL HERE!', [BX, RIM + 1.2, 0], { color: K.white, size: 34 });   // lean: Static's balloon says it
    await kit.after(rm() ? 900 : 2200);
    if (!ok(my)) return;
    say(L_('buoyHome'), 'calm');
    stat.setMood('happy+case');
    await kit.after(rm() ? 500 : 1000);
  }
  async function twoBuoyDemo(my) {
    // one tall wave in slow motion: it lifts the near buoy first, the far one a moment later
    G.warp = 0.5;
    G.twoBells = [0, 0];
    await doSend(my, { slow: true });
    if (!ok(my)) return;
    await until(() => (G.twoBells[0] && G.twoBells[1]) || !alive);
    G.warp = 1;
    await kit.after(rm() ? 300 : 700);
  }
  // rule / label / name / pick / card: choice cards that strike out a miss
  async function cardItem(my) {
    const it = it0();
    setSign('blank');
    if (it.type === 'label') { setWave(G.wave); G.freeze = true; }
    if (it.type === 'name') { setWave(it.wave); G.hideWave = true; }
    if (it.type === 'pick') setSign('fog');
    const labelArrows = () => {
      const kinds = it.choices.map((c) => (/next crest/i.test(c) ? 'len' : /rest line/i.test(c) ? 'amp' : 'span'));
      setArrows(kinds.map((kind, k) => ({ kind, n: String(k + 1) })));
    };
    if (S.lean && it.story) say(it.story, 'curious');
    if (it.type === 'label') { await kit.after(rm() ? 200 : 700); if (!ok(my)) return; labelArrows(); }
    else await kit.after(rm() ? 200 : 500);
    if (!ok(my)) return;
    const kick = { rule: 'THE RULE', label: 'THE MODEL', name: 'LOOK, THEN LISTEN', pick: 'WHICH WAVE?', card: 'THINK ABOUT IT' }[it.type];
    const first = await cardLoop(my, { kicker: kick, story: it.story, ask: it.ask, choices: it.choices, answer: it.answer, kind: it.type, numbers: it.type === 'label', pictures: it.type === 'pick' });
    if (first == null) return;
    record(it.type === 'rule' ? 'rule' : 'card', first, { rule: it.rule });
    G.busy = true;
    if (it.type === 'label') { setArrows([{ kind: 'amp', text: 'amplitude' }, { kind: 'len', text: 'wavelength' }]); }
    if (it.type === 'name') { G.hideWave = false; renderWave(); hum(G.wave); setHum(sentLine(G.wave)); G.rice = soundOf(G.wave, C).gain; G.kick = 1; }
    if (it.type === 'pick') { const w = parseWave(it.choices[it.answer]); if (w) { setWave(w); hum(w); setHum(sentLine(w)); G.kick = 1; G.rice = soundOf(w, C).gain; } }
    if (it.type === 'rule') { hum(G.wave, 0.8); }
    if (it.then === 'likeNotLike') {
      say(it.after || '', 'proud');
      await kit.after(rm() ? 900 : 2400);
      if (!ok(my)) return;
      await likeNotLike(my, it.thenSay);
      if (!ok(my)) return;
      G.freeze = false;
      return finishItem(my, it.thenSay);
    }
    G.freeze = false;
    finishItem(my);
  }
  async function likeNotLike(my, line) {
    const txt = String(modelCfg.likeNotLike || '');
    const cut = txt.indexOf('Not like sound');
    const like = cut > 0 ? txt.slice(0, cut).trim() : txt, not = cut > 0 ? txt.slice(cut).trim() : '';
    if (S.lean) {
      // lean: the model board keeps one fixed place (top centre) and holds the floor; shorter words, no key row (the bar
      // says NEXT); Ohm's line comes after it
      const box = showPanel(`<div class="tt-panel__k">THE POND IS A MODEL</div><p class="is-like">${esc(MODEL_LEAN[0])}</p><svg viewBox="0 0 300 44" aria-hidden="true"></svg><p class="is-not">${esc(MODEL_LEAN[1])}</p>`);
      G.air = box.querySelector('svg');
      S.voice.say('model', { on: () => {}, off: () => {}, hold: true });
      leanAsk('How is the pond like sound?');
      await waitSpace(rm() ? 9000 : 14000);
      S.voice.hide('model');
      if (!ok(my)) return;
      hidePanel();
      return;
    }
    const box = showPanel(`<div class="tt-panel__k">THE POND IS A MODEL</div><p class="is-like">${esc(like)}</p><svg viewBox="0 0 300 44" aria-hidden="true"></svg><p class="is-not">${esc(not)}</p><div class="tt-panel__go"><span class="s25-key">SPACE</span> go on</div>`);
    G.air = box.querySelector('svg');
    say(line || '', 'calm');
    await waitSpace(rm() ? 9000 : 14000);
    if (!ok(my)) return;
    hidePanel();
  }
  function drawAir(t) {
    if (!G.air) return;
    let h = `<rect x="1" y="1" width="298" height="42" rx="10" fill="#fff" stroke="${INK}" stroke-width="2"/>`;
    for (let i = 0; i < 26; i++) {
      const x0 = 14 + i * 10.8, x = x0 + (rm() ? 0 : 4.2 * Math.sin(i * 0.7 - t * 3.2));
      for (let r = 0; r < 3; r++) h += `<circle cx="${x.toFixed(1)}" cy="${11 + r * 11}" r="3.2" fill="${K.greenShade}"/>`;
    }
    G.air.innerHTML = h;
  }
  async function ropeItem(my) {
    const it = it0();
    setSign('blank'); G.phase = 'card'; setRail();
    leanCard('WE WATCHED');
    await S.card({ kind: 'rope', kicker: S.lean ? null : 'YOUR REAL ROPE', title: 'Flick the rope!', lines: [it.prompt || '', { text: 'Everyone watches the tape flag.', small: true }],
      keys: [{ key: 'space', label: 'WE WATCHED', primary: true }] });
    if (!ok(my)) return;
    await choose({ kicker: 'THE TAPE FLAG', ask: it.ask, choices: it.choices, observe: true, kind: 'observe' });
    if (!ok(my)) return;
    say(L_('observed'), 'proud');
    await kit.after(rm() ? 600 : 1400);
    if (!ok(my)) return;
    finishItem(my);
  }

  // ── input ──
  function canAct() { return !S.cardOpen && !kit.cards.open && alive; }
  function onKey(key) {
    if (!canAct()) return;
    if (G.choice) { choiceKey(key); return; }
    if (G.waitKey) { if (key === 'space') { sfx.play('menuSelect'); G.waitKey(); } return; }
    const ph = G.phase;
    if (!LIVE.has(ph) || G.busy) { if (G.busy && LIVE.has(ph) && G.queue.length < 3) G.queue.push(key); else if (!LIVE.has(ph)) sfx.play('tick'); return; }
    G.idle = 0;
    const my = run;
    if (key === 'space') {
      if (isRemix && G.phase === 'shape' && G.remixStage === 'build' && !G.target) return;
      return onSend(my);
    }
    const n = step(G.wave, key, G.lock);
    if (ph === 'toy') G.toyPresses++;
    if (n.did === 'locked') { sEdge(); S.notYet(key, { right: G.lock === 'height' ? ['left', 'right'] : ['up', 'down'] }); say(L_('locked'), 'calm'); return; }
    if (n.did === 'edge') { sEdge(); G.kick = 0.4; S.rail.flash(key); say(L_('edge'), 'calm'); guideGlow(); return; }
    G.wave = { height: n.height, spacing: n.spacing }; G.shaped = true;
    if (n.did === 'taller') sTall(); else if (n.did === 'shorter') sShort(); else if (n.did === 'squeezed') sSqueeze(); else sStretch();
    renderWave(n.did === 'taller' || n.did === 'shorter' ? 'h' : 's');
    setHum(null);
    say(L_(n.did), 'curious');
    if (kit.settings.readAloud) { try { sfx.say(wordsOf(G.wave).replace('·', ',')); } catch (_) { /* no speech */ } }
    guideGlow();
  }
  function afterMove() { setRail(); flushQueue(); }
  function flushQueue() {
    if (G.busy || !G.queue.length) return;
    const k = G.queue.shift();
    kit.after(30, () => onKey(k));
  }
  const offs = [];
  for (const k of ['up', 'down', 'left', 'right', 'space']) offs.push(keys.on(k, () => onKey(k)));
  // finish nudge: a reshaped wave waits to be SENT (never says whether it matches)
  offs.push(S.rail.nudge('space', () => G.phase === 'shape' && G.shaped && !G.busy && !G.choice && !G.waitKey && !(isRemix && G.remixStage === 'build' && !G.target)));
  offs.push(keys.on('f', () => onHint()));

  // ── the next right key (guided glow, Static's narrowing, the bot) ──
  function currentGoal() {
    const it = it0();
    if (it.type === 'drum') return it.waves[G.drumK];
    if (it.type === 'ring') return { height: it.goal.height, spacing: G.wave.spacing };
    return G.target;
  }
  function keyToward(goal) {
    if (!goal) return null;
    const w = G.wave;
    const dh = HEIGHTS.indexOf(goal.height) - HEIGHTS.indexOf(w.height), ds = SPACINGS.indexOf(goal.spacing) - SPACINGS.indexOf(w.spacing);
    if (dh && G.lock !== 'height') return dh > 0 ? 'up' : 'down';
    if (ds && G.lock !== 'spacing') return ds > 0 ? 'right' : 'left';
    return 'space';
  }
  function wantKey() { return G.phase === 'shape' ? keyToward(currentGoal()) : null; }

  // ── hints (F): Static's four rungs (spec §7) ──
  const ladderKey = () => {
    const it = it0();
    if (it.by === 'ear') return 'ear';
    if (it.type === 'ring' || it.lock === 'spacing' || it.type === 'shape' || it.type === 'drum') return 'height';
    if (it.lock === 'height') return 'spacing';
    if (it.type === 'match' || it.type === 'call') return 'both';
    if (G.li === 4 || it.twist === 'staticRide' || it.twist === 'twoBuoys') return 'buoy';
    return 'rule';
  };
  function autoHint() { if (G.rung < 1) { G.rung = 1; G.rungAt = kit.time; G.usedHint = true; staticPoint(); } }
  async function staticPoint() {
    const it = it0(); if (!it || SP.busy) return;
    const key = ladderKey(), lad = hintsCfg[key] || [];
    if (lad[0]) hud.caption(lad[0].replace(/[()]/g, ''), 3000);
    if (kit.settings.readAloud && G.lastSay) sfx.say(G.lastSay);
    if (key === 'ear') towerHum();
    SP.busy = true; G.usedHint = true;
    stat.setMood('surprised'); sStatic();
    staticSay(['Psst! Look!', 'Watch me!', 'Over here!'][G.rung % 3], 2200);
    if (rm()) { stat.squash(0.2); SP.busy = false; return; }
    // tiptoe and crouch (height), squeeze and stretch (spacing), a hop for the rest
    for (let k = 0; k < 3; k++) {
      if (key === 'height' || key === 'both') { stat.squash(-0.35); await kit.after(260); stat.squash(0.35); await kit.after(260); }
      else if (key === 'spacing') { stat.squash(0.3); await kit.after(220); stat.squash(-0.25); await kit.after(220); }
      else { stat.hop(0.7, 260); await kit.after(320); }
      if (!alive) return;
    }
    SP.busy = false; stat.setMood('happy');
  }
  function onHint() {
    if (!canAct()) return;
    const ph = G.phase;
    if (ph === 'toy') { say(S.lean ? 'Try every pad. Then hear your wave!' : LINES.toyHint, 'happy'); return; }
    if (!G.item || !(LIVE.has(ph) || G.choice)) return;
    if (G.noHints) { staticSay(LINES.yours, 2000); return; }
    if (G.rung > 0 && kit.time - G.rungAt < 3) { stat.squash(0.3); staticSay(LINES.wait, 1200); return; }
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
    if (G.choice || S.lean) { say(text, 'calm'); return; }   // lean: Ohm says it in his own balloon
    const box = showPanel(`<div class="tt-panel__k">OHM SHOWS YOU</div><p class="is-new">${esc(text)}</p>`);
    kit.after(rm() ? 6000 : 7000, () => { if (G.panel === box) hidePanel(); });
  }
  async function staticNarrows() {
    // rung 4: Static does one step and you finish; the next item is done alone
    const it = it0(), my = run;
    G.noHintsNext = true;
    await kit.after(600);
    if (!ok(my) || G.item !== it) return;
    stat.hop(1.0); sStatic();
    const Pc = G.choice;
    if (Pc) {
      const wrongs = Array.from({ length: Pc.n }, (_, k) => k).filter((k) => k !== Pc.answer && !Pc.gone.has(k));
      if (wrongs.length && Pc.answer != null) { const x = wrongs[0]; Pc.gone.add(x); Pc.box.querySelectorAll('.tt-tile')[x].classList.add('is-gone'); if (Pc.sel === x) choiceKey('right'); sfx.play('whooshDown', { dur: 0.3 }); sfx.play('staticGiggle', { gain: 0.6 }); }
      return;
    }
    if (G.phase !== 'shape' || G.busy) return;
    const key = ladderKey(), goal = currentGoal();
    if (key === 'ear') { setSign('wire'); kit.after(3000, () => { if (G.item === it && G.ear) setSign('fog'); }); return; }
    if (!goal) return;
    if (key === 'both' || key === 'height') {
      // Static sets the height (one step the right way for the height ladder; all of it for "both")
      for (let n = 0; n < 2; n++) {
        const dh = HEIGHTS.indexOf(goal.height) - HEIGHTS.indexOf(G.wave.height);
        if (!dh) break;
        G.wave = { ...G.wave, height: HEIGHTS[HEIGHTS.indexOf(G.wave.height) + Math.sign(dh)] }; renderWave('h'); sTall();
        if (key === 'height') break;
        await kit.after(400);
      }
    } else if (key === 'spacing') {
      const ds = SPACINGS.indexOf(goal.spacing) - SPACINGS.indexOf(G.wave.spacing);
      if (ds) { G.wave = { ...G.wave, spacing: SPACINGS[SPACINGS.indexOf(G.wave.spacing) + Math.sign(ds)] }; renderWave('s'); sSqueeze(); }
    }
    guideGlow();
  }

  // ── remix: a weather call (spec §8) ──
  async function remixStart(my) {
    hud.title(`${qTitle} · Weather call`);
    hud.level(1, 1);
    G.keepRings = true; G.rings = 0; G.lit = [0, 0, 0, 0]; hud2();
    const saved = (ctx.store && ctx.store.get(remixCfg.saveKey, [])) || [];
    G.phase = 'card'; setRail();
    const keys2 = [{ key: 'space', label: 'COMPOSE A CALL', primary: true }];
    if (saved.length) keys2.push({ key: 'right', label: 'BUILD A SAVED CALL' });
    leanCard('COMPOSE', saved.length ? 'SAVED CALL' : null);
    const k = await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: 'Weather call', lines: [remixCfg.ask || '', { text: 'COMPOSER: shape four waves and SEND each. Then write the recipe in words.', small: true }], keys: keys2 });
    if (!ok(my)) return;
    if (k === 'right' && saved.length) { G.compose = saved[0].waves.map((w) => ({ height: w.height, spacing: w.spacing })); return remixBuild(my); }
    remixCompose(my);
  }
  function remixCompose(my) {
    G.item = { type: 'remix', scored: false, id: 'remix' };
    G.compose = []; G.remixStage = 'compose'; G.target = null; G.lock = null;
    G.rings = 0; G.lit = [0, 0, 0, 0]; hud2();
    resetItemUI(); setWave(START); setSign('fog');
    setTask('COMPOSE', esc(LINES.composeAsk));
    setWords(`<small>THE CALL</small>${esc(fill(LINES.waveSaid, { n: 'one' }))}`);
    say(LINES.composeAsk, 'curious');
    G.phase = 'shape'; G.busy = false; setRail(); leanAsk();
    void my;
  }
  async function remixSent(my, w) {
    if (G.remixStage === 'compose') {
      G.compose.push(w);
      G.lit[G.compose.length - 1] = 1; G.ringFlash[G.compose.length - 1] = 1; G.rings = G.compose.length; hud2(); sfx.play('bell');
      if (G.compose.length < 4) {
        setWords(`<small>THE CALL</small>${esc(fill(LINES.waveSaid, { n: ['one', 'two', 'three', 'four'][G.compose.length] }))}`);
        leanAsk();
        G.busy = false; afterMove(); return;
      }
      say(LINES.composeDone, 'proud');
      try {
        const saved = ((ctx.store && ctx.store.get(remixCfg.saveKey, [])) || []).filter((x) => x && Array.isArray(x.waves));
        saved.unshift({ waves: G.compose.map((x) => ({ height: x.height, spacing: x.spacing })) });
        ctx.store.set(remixCfg.saveKey, saved.slice(0, remixCfg.maxSaved || 5));
      } catch (_) { /* optional */ }
      await kit.after(rm() ? 600 : 1400);
      if (!ok(my)) return;
      G.phase = 'card'; setRail();
      leanCard('PARTNER: GO');
      await S.card({ kind: 'recipe', kicker: S.lean ? null : 'THE RECIPE', title: 'Write it in words', lines: ['Write the four waves on paper, in order: tall or short or medium, stretched or squeezed or medium.', { text: 'Then hand the pads to your partner. No peeking at the pond!', small: true }],
        keys: [{ key: 'space', label: 'PARTNER: GO', primary: true }] });
      if (!ok(my)) return;
      return remixBuild(my);
    }
    // build: judged like a match, with no wire
    const t = G.compose[G.remixK];
    const res = judgeSend(w, t);
    if (res === 'match') {
      lightRing(my, G.remixK); say(L_('match', soundOf(w, C)), 'proud');
      G.remixK++;
      if (G.remixK < 4) {
        await kit.after(rm() ? 700 : 1500);
        if (!ok(my)) return;
        G.target = G.compose[G.remixK]; remixBuildWords(); G.busy = false; afterMove(); return;
      }
      await kit.after(rm() ? 500 : 1100);
      if (!ok(my)) return;
      G.compose.forEach((tg, k) => hum(tg, 0.6, k * 0.62));
      cap('tower', 2600); G.cupDir = 4;
      await kit.after(rm() ? 900 : 2700);
      if (!ok(my)) return;
      if (!G.completed) { G.completed = true; ctx.progress(1, 'a weather call was built'); ctx.complete({ stars: 3, score: 4, data: { remix: true } }); }
      G.phase = 'card'; setRail();
      leanCard('NEW CALL', 'AGAIN');
      const k = await S.card({ kind: 'remixNext', kicker: 'REMIX', title: 'The tower answered!', lines: ['Four waves from a recipe of words. Swap jobs and compose the next call.'],
        keys: [{ key: 'space', label: 'NEW CALL', primary: true }, { key: 'right', label: 'BUILD IT AGAIN' }] });
      if (!ok(my)) return;
      if (k === 'right') return remixBuild(my);
      return remixCompose(my);
    }
    await funny(res, w, t, my);
    if (!ok(my)) return;
    await showModel(res, my, { noWire: true });
    if (!ok(my)) return;
    remixBuildWords();
    G.busy = false; afterMove();
  }
  function remixBuild(my) {
    G.item = { type: 'remix', scored: false, id: 'remix' };
    resetItemUI();
    G.remixStage = 'build'; G.remixK = 0; G.target = G.compose[0]; G.lock = null;
    G.rings = 0; G.lit = [0, 0, 0, 0]; hud2();
    setWave(START); setSign('fog');
    remixBuildWords();
    say('Partner: read the recipe. Build each wave and send it.', 'curious');
    G.phase = 'shape'; G.busy = false; setRail();
    void my;
  }
  function remixBuildWords() {
    const n = ['one', 'two', 'three', 'four'][G.remixK];
    setTask('BUILD THE CALL', esc(fill(LINES.buildAsk, { n })), 'is-call');
    setWords(`<small>FROM THE RECIPE</small>${esc(fill(LINES.waveSaid, { n: cap1(n) }))}`);
    leanAsk();
  }

  // (the home-made water loop is gone: the kit's focus bed plays under the game, game0 … game4 by level)

  // ── per frame ──
  const yAt = (x) => REST + P.A * Math.sin(P.K * (x - X0) - P.phi);
  const slopeAt = (x) => P.A * P.K * Math.cos(P.K * (x - X0) - P.phi);
  function writeWater() {
    for (let i = 0; i < NP; i++) {
      const x = xs[i]; ys[i] = yAt(x);
      const s = slopeAt(x), n = Math.hypot(s, 1);
      nxs[i] = -s / n; nys[i] = 1 / n;
    }
    const fp = waterFront.pos, tp = waterTop.pos, ip = edgeInk.pos, wp = edgeWhite.pos, wc = edgeWhite.col;
    const front = G.send ? G.send.x : -1e9, fade = G.send ? (G.send.fadeK == null ? 1 : G.send.fadeK) : 0;
    for (let i = 0; i < NP; i++) {
      const x = xs[i], y = ys[i], j = i * 6;
      fp[j] = x; fp[j + 1] = y; fp[j + 2] = ZF; fp[j + 3] = x; fp[j + 4] = FLOOR; fp[j + 5] = ZF;
      tp[j] = x; tp[j + 1] = y; tp[j + 2] = -0.5; tp[j + 3] = x; tp[j + 4] = y; tp[j + 5] = ZF;
      const nx = nxs[i], ny = nys[i];
      ip[j] = x + nx * -0.1; ip[j + 1] = y + ny * -0.1; ip[j + 2] = edgeInk.z; ip[j + 3] = x + nx * 0.21; ip[j + 4] = y + ny * 0.21; ip[j + 5] = edgeInk.z;
      wp[j] = x + nx * -0.04; wp[j + 1] = y + ny * -0.04; wp[j + 2] = edgeWhite.z; wp[j + 3] = x + nx * 0.12; wp[j + 4] = y + ny * 0.12; wp[j + 5] = edgeWhite.z;
      const lit = x <= front ? fade * Math.min(1, (front - x) / 1.2 + 0.4) : 0;
      const r = cWhite.r + (cLime.r - cWhite.r) * lit, g = cWhite.g + (cLime.g - cWhite.g) * lit, b = cWhite.b + (cLime.b - cWhite.b) * lit;
      wc[j] = r; wc[j + 1] = g; wc[j + 2] = b; wc[j + 3] = r; wc[j + 4] = g; wc[j + 5] = b;
    }
    for (const rb of [waterFront, waterTop, edgeInk, edgeWhite]) { rb.g.attributes.position.needsUpdate = true; }
    edgeWhite.g.attributes.color.needsUpdate = true;
    for (let i = 0; i < NFL; i++) { const f = FL[i]; flecks.set(i, f.x, yAt(f.x) + 0.06, f.z, 1.2, 0.35, 0.8, i * 1.3, f.c); }
    flecks.count(NFL); flecks.commit();
  }
  function writeBuoy(b, dt, t) {
    b.y = yAt(b.x) - 0.12;
    b.tilt = Math.atan(slopeAt(b.x)) * 0.5;
    b.g.position.set(b.x, b.y, 0);                 // x never changes (accuracy guard 3)
    b.g.rotation.z = rm() ? 0 : b.tilt;
    b.swing = Math.max(0, b.swing - dt * 1.6);
    b.bell.rotation.z = rm() ? 0 : Math.sin(t * 22) * b.swing * 0.6;
    const top = b.y - 0.5, len = Math.max(0.2, top - (FLOOR + 0.15));
    b.line.position.set(b.x + 0.15, FLOOR + 0.15 + len / 2, -0.15); b.line.scale.set(1, len, 1);
    b.line.rotation.z = -0.05;
  }
  function writeTower(dt, t) {
    G.flap = Math.max(0, G.flap - dt * 0.55); G.lean = Math.max(0, G.lean - dt * 0.6); G.sag = Math.max(0, G.sag - dt * 0.6);
    const m = rm() ? 0 : 1;
    tower.rotation.z = m * Math.sin(Math.min(1, G.lean * 2) * Math.PI / 2) * G.lean * 0.12;
    signG.rotation.z = m * Math.sin(t * 14) * G.flap * 0.04 - G.sag * 0.025 * m;
    const ry = 0.07 + 0.93 * G.roll;
    signG.scale.y = ry;
    signG.position.y = SIGN_Y + 2.5 * (1 - ry) - G.sag * 0.35 * m;
    G.cupDir += (1 - G.cupDir) * Math.min(1, dt * 0.5);
    if (!rm()) G.cupSpin += dt * 2.2 * G.cupDir;
    cups.rotation.y = G.cupSpin;
    for (let k = 0; k < 4; k++) {
      G.ringFlash[k] = Math.max(0, G.ringFlash[k] - dt * 1.2);
      const lit = G.lit[k];
      const col = lit ? (G.ringFlash[k] > 0.3 && Math.sin(t * 20) > 0 ? K.white : K.lime) : G.ringFlash[k] > 0.2 ? K.greenHi : K.greenShade;
      const s = 1 + G.ringFlash[k] * 0.25 * m;
      rings.set(k, 0, RING_Y[k], 0, s, s, s, 0, col, Math.PI / 2);
      const hs = s * (1 + (m ? Math.sin(t * 3 + k) * 0.04 : 0));
      halo.set(k, 0, lit ? RING_Y[k] : -50, 0, hs, hs, hs, 0, undefined, Math.PI / 2);
    }
    rings.count(4); rings.commit(); halo.count(4); halo.commit();
    // birds: away on a squeak, back after a while
    for (const b of birds) {
      if (b.away > 0) {
        b.x += (b.vx || -2) * dt; b.y += (b.vy || 2) * dt; b.away -= dt * 0.22;
        if (b.away <= 0) { b.x = b.hx; b.y = b.hy; b.spr.setMood('happy'); }
      }
      b.spr.obj.position.x = b.x; b.spr.y0 = b.y + (b.away > 0 || rm() ? 0 : Math.max(0, Math.sin(t * 2 + b.hx)) * 0.06);
      b.spr.obj.visible = !(b.away > 0 && rm());
    }
  }
  function writeRice(dt) {
    if (G.rice > 0) {
      for (const r of RICE) r.vy = 2.2 + G.rice * 5.5 * (0.6 + ((r.r * 37) % 10) / 25);
      G.riceT = 1.4; G.rice = 0;
    }
    G.riceT = Math.max(0, (G.riceT || 0) - dt);
    RICE.forEach((r, i) => {
      if (G.riceT > 0 && r.y <= 0 && r.vy <= 0) r.vy = 1.2 + Math.random() * 1.5 * (G.riceT);
      r.vy -= 22 * dt; r.y = Math.max(0, r.y + r.vy * dt); if (r.y === 0 && r.vy < 0) r.vy = 0;
      rice.set(i, DRUM_AT[0] + r.dx, BANK + 0.9 + (rm() ? Math.min(0.2, r.y) : r.y), DRUM_AT[2] + r.dz, 1, 1, 1, i * 0.8);
    });
    rice.count(RICE.length); rice.commit();
  }
  function stepSend(dt) {
    const sd = G.send; if (!sd) return;
    const v = V * (G.warp || 1);
    if (!sd.arrived) sd.x += v * dt;
    if (sd.arrived) { sd.fadeK = Math.max(0, (sd.fadeK == null ? 1 : sd.fadeK) - dt * 0.9); }
    // crests at the buoy after the front passes it: dings for a tall wave
    if (!sd.passed && sd.x >= BX) { sd.passed = true; sd.lastY = null; }
    if (sd.passed && sd.crests < 3) {
      const y = yAt(BX);
      if (rm()) { sd.psi += P.K * v * dt; if (sd.psi >= Math.PI / 2 + sd.crests * 2 * Math.PI) crestAtBuoy(sd, B); }
      else if (sd.lastY != null) { const dy = y - sd.lastY; if (sd.lastDy > 0 && dy <= 0) crestAtBuoy(sd, B); sd.lastDy = dy; }
      sd.lastY = y;
    }
    if (G.twoBells && G.item && G.item.twist === 'twoBuoys') {
      if (!G.twoBells[0] && sd.x >= BX + 0.5) { G.twoBells[0] = 1; B.swing = 1; sDing(11); S.shout('DING!', [BX, REST + 3.2, 0], S.lean ? { color: K.banana } : { color: K.banana, size: 36 }); }
      if (!G.twoBells[1] && sd.x >= BUOY2X + 0.5) { G.twoBells[1] = 1; B2.swing = 1; sDing(9); S.shout('DING!', [BUOY2X, REST + 3.2, 0], S.lean ? { color: K.banana } : { color: K.banana, size: 36 }); }
    }
    if (sd.arrived && sd.fadeK <= 0 && sd.crests >= 3) G.send = null;
  }
  function crestAtBuoy(sd, b) {
    sd.crests++;
    if (G.item && G.item.twist === 'twoBuoys') return;
    if (sd.A > BELL) {
      sd.dings++; b.swing = 1; sDing(); if (!S.lean) S.shout('DING!', [b.x, REST + 3.4, 0], { color: K.banana, size: 34 });   // lean: the bell swings, the pips fill
      if (G.item && G.item.type === 'ring') { G.ringCount = Math.min(3, sd.dings); setPips(it0().rings || 3, G.ringCount, '', 'DING '); }
    } else if (sd.crests === 1) sBlup();
  }
  S.onFrame((dt, t) => {
    // waiters (until)
    for (let i = waiters.length - 1; i >= 0; i--) { let d = false; try { d = waiters[i].pred(); } catch (_) { d = true; } if (d) { const w = waiters.splice(i, 1)[0]; w.res(); } }
    const At = GEOM.amp[G.wave.height], Kt = kOf(G.wave.spacing);
    const k = Math.min(1, dt * 9);
    P.A += (At - P.A) * k; P.K += (Kt - P.K) * k;
    if (rm()) P.phi = 0;
    else if (G.freeze) { const tgt = Math.ceil(P.phi / (2 * Math.PI)) * 2 * Math.PI; P.phi += (tgt - P.phi) * Math.min(1, dt * 5); }
    else P.phi += P.K * V * dt * (G.warp || 1);
    // ten waves for Static's ride: count crests at the buoy
    if (G.counting) {
      if (rm()) { G.rideAcc = (G.rideAcc || 0) + dt * 2; if (G.rideAcc > 1) { G.rideAcc = 0; G.rideCount++; setPips(10, G.rideCount, 'is-ride', 'WAVES '); sBlup(); } }
      else { const y = yAt(BX); if (G.rideLast != null && G.rideDy > 0 && y - G.rideLast <= 0) { G.rideCount++; setPips(10, G.rideCount, 'is-ride', 'WAVES '); if (G.rideCount % 3 === 1) sBlup(); } G.rideDy = y - (G.rideLast == null ? y : G.rideLast); G.rideLast = y; }
    }
    writeWater();
    stepSend(dt);
    writeBuoy(B, dt, t); if (B2.g.visible) writeBuoy(B2, dt, t);
    // reduced motion: a frozen profile, a slow marker dot, and the buoy's two ghost positions at the same x
    dot.visible = rm();
    if (rm()) { G.dotX = ((G.dotX == null ? X0 : G.dotX) + V * 0.35 * dt); if (G.dotX > X1) G.dotX = X0; dot.position.set(G.dotX, yAt(G.dotX) + 0.15, ZF + 0.2); ghosts.set(0, BX, REST + P.A - 0.12, 0, 1, 0.8, 1); ghosts.set(1, BX, REST - P.A - 0.12, 0, 1, 0.8, 1); ghosts.count(2); }
    else ghosts.count(0);
    ghosts.commit();
    // the paddle rocks with the wave: its swing is the height, its rhythm the spacing
    G.kick = Math.max(0, G.kick - dt * 2.2);
    paddle.rotation.z = rm() ? 0 : -(P.A / 1.9) * 0.22 * Math.cos(-P.phi) - G.kick * 0.25;
    writeRice(dt);
    writeTower(dt, t);
    // the wire on the sign, or laid over the pond's wave (the model)
    const ov = G.overlay;
    wireG.visible = !!wireGeos.length && (G.roll > 0.96 || ov > 0);
    wireG.position.set(0, SIGN_Y + (REST - SIGN_Y) * ov - G.sag * 0.35 * (rm() ? 0 : 1) * (1 - ov), -0.82 + (ZF + 0.32 + 0.82) * ov);
    wireG.rotation.z = (rm() ? 0 : Math.sin(t * 14) * G.flap * 0.04) * (1 - ov);
    // fog over the sign
    const fogOn = G.sign === 'fog';
    for (let i = 0; i < NFOG; i++) { const f = FOG[i]; fog.set(i, f.x, f.y + (rm() ? 0 : Math.sin(t * 0.8 + i) * 0.15), -0.55, fogOn ? f.s : 0.001, fogOn ? f.s * 0.8 : 0.001, 0.6); }
    fog.count(fogOn ? NFOG : 0); fog.commit();
    // Static: home, riding the buoy, or at work
    if (SP.ride) { SP.x = B.x; SP.y = B.y + 0.85; SP.z = 0.4; }
    stat.obj.position.x = SP.x; stat.obj.position.z = SP.z;
    stat.y0 = SP.y + (SP.busy || SP.ride || rm() ? 0 : Math.max(0, Math.sin(t * 1.1)) * 0.2);
    stat.obj.userData.floor = SP.y;
    // Ohm: his chest fern sways; he leans in to listen while the hum plays
    G.humming = Math.max(0, G.humming - dt);
    ohm.obj.material.rotation = rm() ? 0 : Math.sin(t * 1.2) * 0.025 + (G.humming > 0 ? -0.06 : 0);
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) ohm.setMood('happy'); }
    drawArrows();
    drawAir(t);
    // idle: Static points by itself after 20 s (rung 1)
    const it = G.item;
    if ((G.phase === 'shape' || G.choice) && it && !it.guided && !G.noHints && !S.cardOpen && !G.busy && !isRemix && !G.choice?.observe) {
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
      return { level: G.li + 1, item: G.ii, id: it && it.id, type: it && it.type, phase: G.phase, busy: G.busy, wave: { ...G.wave }, target: G.target ? { height: G.target.height, spacing: G.target.spacing } : null,
        lock: G.lock, rings: G.rings, firstSends: G.log.filter((r) => r.kind === 'wave' && r.first).length, sends: G.sends, buoyX: B.g.position.x,
        choice: G.choice ? { kind: G.choice.kind, sel: G.choice.sel, answer: G.choice.answer } : null, completed: G.completed, mode: ctx.mode,
        card: S.cardKind || (kit.cards.open ? kit.cards.current : null), played: G.list.length, stats: S.stats() };
    },
    get level() { return G.li + 1; },
    win() {
      run++; S.closeCard(); kit.cards.close(); if (G.choice) G.choice.done(0); if (G.waitKey) G.waitKey();
      const n = waveSlots(); G.log = [];
      for (let k = 0; k < n; k++) G.log.push({ li: 5, id: 'w' + k, kind: 'wave', first: true });
      G.log.push({ li: 1, id: 'r1', kind: 'rule', first: true, hint: false }, { li: 2, id: 'r2', kind: 'rule', first: true, hint: false });
      G.rings = 4; G.lit = [1, 1, 1, 1]; hud2();
      G.completed = false; G.busy = false;
      if (isRemix) { G.completed = true; ctx.progress(1, 'win'); ctx.complete({ stars: 3, score: 4, data: { remix: true } }); return; }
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
        if (G.waitKey) { await kit.after(500); if (G.waitKey) await press('space'); continue; }
        if (G.phase === 'toy') { if (G.toyPresses >= 7) { await kit.after(200); continue; } if (G.busy) { await kit.after(60); continue; } await press(['up', 'right', 'down', 'left', 'up', 'left', 'space'][toyK++ % 7]); await kit.after(380); continue; }
        if (G.busy || !LIVE.has(G.phase)) { await kit.after(60); continue; }
        const k = botKey();
        if (!k) { await kit.after(80); continue; }
        await press(k);
        await kit.after(60);
      }
      return G.completed;
    },
  };
  function botChoice(Pc) {
    if (Pc.observe || Pc.answer == null) return 0;
    return Pc.answer;
  }
  function botKey() {
    const it = it0();
    if (isRemix && G.remixStage === 'compose') {
      const plan = [{ height: 'tall', spacing: 'squeezed' }, { height: 'short', spacing: 'stretched' }, { height: 'medium', spacing: 'squeezed' }, { height: 'tall', spacing: 'stretched' }][G.compose.length] || START;
      return keyToward(plan);
    }
    // one deliberate off-by-one SEND per level (height in level 2, spacing in level 3, both in level 4)
    const kind = { 1: 'h', 2: 's', 3: 'b' }[G.li];
    if (!isRemix && it.type === 'match' && kind && !G.botWrong[G.li] && G.firstSend && G.target) {
      const t = G.target, nb = (arr, v, cur) => { const i = arr.indexOf(v); const j = i === 0 ? 1 : i === 2 ? 1 : (arr.indexOf(cur) > i ? 2 : 0); return arr[j]; };
      const wrong = { height: kind !== 's' ? nb(HEIGHTS, t.height, G.wave.height) : t.height, spacing: kind !== 'h' ? nb(SPACINGS, t.spacing, G.wave.spacing) : t.spacing };
      if ((kind === 'h' && G.lock === 'height') || (kind === 's' && G.lock === 'spacing')) return keyToward(currentGoal());
      const kk = keyToward(wrong);
      if (kk === 'space') G.botWrong[G.li] = true;
      return kk;
    }
    return wantKey();
  }

  window.__game = hooks;
  start();

  const offPause = kit.onPause ? kit.onPause((p) => { if (p) humStopAll(); }) : () => {};
  return {
    destroy() {
      alive = false; run++;
      offPause(); humStopAll();
      for (const off of offs) off();
      for (const w of waiters.splice(0)) { try { w.res(); } catch (_) { /* gone */ } }
      hidePanel(); clearArrows();
      if (kit.el) kit.el.classList.remove('tt-on');
      try { for (const g of wireGeos) g.dispose(); for (const x of mine) x.dispose(); } catch (_) { /* gone */ }
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() { humStopAll(); },
    resume() { if (G.lastSay && kit.settings.readAloud && G.phase !== 'done') sfx.say(G.lastSay); },
  };
}
