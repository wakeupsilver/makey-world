// MAKEY MAKEY WORLD — play/games/sound-stage.js  ·  "Sound Stage" (ela-05; W.4.3b, W.4.3d, RL.4.5, L.4.2b)
// Content: web/data/quests/ela-05.json → play.config. Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the
// shared stage (play/kit/stage25d.js), ELA banana from the clip palette (docs/design/08 §5).
//
// The little theater on Story Harbor, Friday night, power out, rain dripping into a bucket. A radio play is about to go
// on air. The script runs on a big prompter over the stage (cast, setting, dialogue, stage directions in parentheses);
// the RECORDER moves its reading light with D / A, the PLAYER reads the parts, the BUILDER plays six real sounds
// (SPACE thunder, ↑ splash, ↓ squelch, ← footsteps, → creak, CLICK clang). In the front row sit six harbor folk with
// their eyes closed. Every sound puts a picture in their thought bubbles: when the words on the lit line set the
// sound up, all six see the SAME picture (and the words that earned it light up lime); when nothing set it up, each
// one sees something different and silly. That is the whole lesson: the words make the picture, the sound only works
// when they set it up. Between performances: quick cards (say it or do it, earn the sound, show a feeling, quotation
// marks), then the full show, then the child's own four-line scene for the gap at the end of the script.
//
// TEACHER SET-UP: 12 keys. Front pads = the six sounds; D, S, A, W, F, G come from the Makey Makey's BACK header
// (jumper wires). meta.setup holds the note; the level-1 card after the toy jam shows it in small print.
//
// Pure, DOM-free exports for Node tests: parseLine, partOf, judgeCue, openCues, closingCue, cuesOf, setupSpan,
// guessSetup, sceneScript, starsFor, levelStars, contentCheck, selfTest
//   node -e "import('./web/play/games/sound-stage.js').then(m=>console.log(m.selfTest(require('./web/data/quests/ela-05.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';

export const meta = {
  id: 'sound-stage', title: 'Sound Stage', pathway: 'ela',
  controls: ['space', 'up', 'down', 'left', 'right', 'click', 'd', 'a', 's', 'w'],
  modes: ['play', 'remix'],
  // Teacher-facing set-up (playtest 3, P2-6): twelve keys, so the Makey Makey's BACK header must be wired too.
  setup: 'For the teacher: this game uses 12 keys. D, S, A, W, F and G are on the BACK of the Makey Makey. Wire them with jumper wires before class.',
};

// ─────────────────────────────────────────── pure logic ───────────────────────────────────────────
export const SOUND_KEYS = ['space', 'up', 'down', 'left', 'right', 'click'];
const DEFAULT_PADS = [
  { key: 'space', id: 'thunder', label: 'THUNDER', picture: 'a storm cloud cracking over the harbor' },
  { key: 'up', id: 'splash', label: 'SPLASH', picture: 'a foot plunging into a bucket' },
  { key: 'down', id: 'squelch', label: 'SQUELCH', picture: 'a soggy shoe' },
  { key: 'left', id: 'footsteps', label: 'FOOTSTEPS', picture: 'small feet crossing wooden boards' },
  { key: 'right', id: 'creak', label: 'CREAK', picture: 'an old door swinging open' },
  { key: 'click', id: 'clang', label: 'CLANG', picture: 'a lantern banging on an iron rail' },
];
// Words that make the picture of each sound (used to light up the set-up words when a line has no `setup` field).
const SETUP_WORDS = {
  thunder: /thunder\w*|rumbl\w*|krakoom|storm/i,
  splash: /(?:foot|feet)[\w ]{0,20}(?:bucket|water)|plung\w*|splash\w*|bucket/i,
  squelch: /squish\w*|squelch\w*|soggy|soak\w*/i,
  footsteps: /(?:small )?feet patter\w*|patter\w*|footsteps?|steps?/i,
  creak: /(?:\b(?:door|stairs)\b[\w ]{0,8})?\bcreak\w*(?: open)?/i,   // word-anchored: 'front door' must not light 'nt door'
  clang: /clang\w*|knock\w*[\w ]{0,20}iron[\w ]*|iron rail\w*|bumps a tin bucket/i,
};

/** One script line as text → { kind: 'dialogue'|'direction'|'setting'|'cast'|'prose', who, dir, say }. */
export function parseLine(text) {
  const t = String(text == null ? '' : text).trim();
  let m = /^SETTING:\s*(.*)$/i.exec(t);
  if (m) return { kind: 'setting', say: m[1] };
  m = /^CAST:\s*(.*)$/i.exec(t);
  if (m) return { kind: 'cast', cast: m[1].split(/\s*,\s*/), say: m[1] };
  m = /^\(([^)]*)\)$/.exec(t);
  if (m) return { kind: 'direction', dir: m[1], say: '' };
  m = /^([A-Z][A-Z' ]{1,24}):\s*(.*)$/.exec(t);
  if (m) {
    const d = /^\(([^)]*)\)\s*(.*)$/.exec(m[2]);
    return { kind: 'dialogue', who: m[1].trim(), dir: d ? d[1] : null, say: d ? d[2] : m[2] };
  }
  return { kind: 'prose', say: t };
}
/** What an actor does with a part: 'say' (dialogue), 'do' (a stage direction), 'where' (setting or cast). */
export function partOf(p) {
  const k = p && p.kind;
  return k === 'direction' ? 'do' : k === 'setting' || k === 'cast' ? 'where' : k === 'dialogue' ? 'say' : 'none';
}
/** Script lines (objects with optional `sets`) whose set-up is still open while line `lit` is lit. */
export function openCues(lines, lit, earned, win = 1) {
  const out = [];
  for (let c = Math.max(0, lit - win); c <= lit; c++) if (lines[c] && lines[c].sets && !(earned && earned.has(c))) out.push(c);
  return out;
}
/** A sound played while `lit` is lit: earned (the earliest open set-up of that sound), tooEarly, or unearned. */
export function judgeCue(lines, lit, sound, earned, win = 1) {
  for (const c of openCues(lines, lit, earned, win)) if (lines[c].sets === sound) return { kind: 'earned', at: c };
  const cur = lines[lit];
  if (cur && cur.tooEarly === sound) return { kind: 'tooEarly', at: lit };
  return { kind: 'unearned', at: lit };
}
/** Moving the reading light on from `lit` closes the set-up `win` lines back: its index if it was never earned, else -1. */
export function closingCue(lines, lit, earned, win = 1) {
  const c = lit - win;
  return c >= 0 && lines[c] && lines[c].sets && !(earned && earned.has(c)) ? c : -1;
}
export const cuesOf = (lines) => (lines || []).map((l, i) => (l && l.sets ? i : -1)).filter((i) => i >= 0);
/** [start, end) of the set-up words inside the spoken line (case-insensitive), or null. */
export function setupSpan(say, setup) {
  if (!say || !setup) return null;
  const s = String(setup).replace(/[.,!?]+$/, '');
  const i = String(say).toLowerCase().indexOf(s.toLowerCase());
  return i < 0 ? null : [i, i + s.length];
}
/** The words in a line that make the picture of `sound` (for lines with no explicit set-up). */
export function guessSetup(say, sound) {
  const re = SETUP_WORDS[sound];
  const m = re && re.exec(String(say || ''));
  return m ? m[0].trim() : null;
}
/** Picked scene lines (text) → script lines for a performance. `sound` goes on the line that sets it up. */
export function sceneScript(texts, sound) {
  return (texts || []).map((t) => {
    const p = parseLine(t);
    const setup = sound ? guessSetup(p.say, sound) : null;
    return setup ? Object.assign(p, { sets: sound, setup }) : p;
  });
}
/** Final stars: 1 = the show went on air; 2 = also 6 of 7 sounds earned on the first press; 3 = also your scene's sound, first press. */
export function starsFor(o) {
  if (!o || !o.onAir) return 1;
  const need = Math.max(1, (o.cues || 7) - 1);
  if ((o.firsts || 0) < need) return 1;
  return o.sceneFirst ? 3 : 2;
}
export const levelStars = (first, total) => (!total ? 3 : first === total ? 3 : first * 2 >= total ? 2 : 1);

/** Content checks on play.config. Returns a list of problems ([] = all good). */
export function contentCheck(config) {
  const f = [];
  const pads = (config && config.pads) || DEFAULT_PADS;
  const ids = new Set(pads.map((p) => p.id));
  if (pads.length !== 6) f.push(`pads: ${pads.length}, want 6`);
  for (const [id, sc] of Object.entries((config && config.scripts) || {})) {
    for (const [i, ln] of (sc.lines || []).entries()) {
      if (ln.sets && !ids.has(ln.sets)) f.push(`${id} line ${i}: sets unknown sound ${ln.sets}`);
      if (ln.sets && !setupSpan(ln.say, ln.setup)) f.push(`${id} line ${i}: set-up "${ln.setup}" is not in the words`);
      if (ln.tooEarly && !ids.has(ln.tooEarly)) f.push(`${id} line ${i}: tooEarly unknown ${ln.tooEarly}`);
    }
  }
  for (const lv of (config && config.levels) || []) {
    for (const [k, it] of (lv.items || []).entries()) {
      const where = `level ${lv.id} item ${k + 1}`;
      if (Array.isArray(it.choices) && !(it.answer >= 0 && it.answer < it.choices.length)) f.push(`${where}: answer out of range`);
      if ((it.type === 'cue' || it.sound) && !ids.has(it.answer && typeof it.answer === 'string' ? it.answer : it.sound)) f.push(`${where}: unknown sound`);
      if (it.type === 'perform' && it.script !== 'yours') {
        const sc = config.scripts && config.scripts[it.script];
        if (!sc) f.push(`${where}: no script ${it.script}`);
        else if (it.cues && cuesOf(sc.lines).length !== it.cues) f.push(`${where}: script has ${cuesOf(sc.lines).length} cues, item says ${it.cues}`);
      }
      if (it.type === 'compose' && it.slot === 'sound' && !guessSetup(parseLine(it.choices[it.answer]).say, it.sound)) f.push(`${where}: the sound line does not set up ${it.sound}`);
    }
  }
  return f;
}
/** Node self-test of the pure functions + the quest content. Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  eq(parseLine('(holding up a flashlight)').kind, 'direction', 'parse direction');
  eq(parseLine('QUILL: Keeper Wren? Are you in here?'), { kind: 'dialogue', who: 'QUILL', dir: null, say: 'Keeper Wren? Are you in here?' }, 'parse dialogue');
  eq(parseLine('WREN: (laughing) You sound like a happy frog.').dir, 'laughing', 'parse dialogue + direction');
  eq(parseLine('SETTING: The little theater.').kind, 'setting', 'parse setting');
  eq(partOf(parseLine('(tiptoeing)')), 'do', 'part do');
  eq(partOf(parseLine('SETTING: The stage.')), 'where', 'part where');
  eq(partOf(parseLine('WREN: Hello?')), 'say', 'part say');
  const L = [{ say: 'a' }, { say: 'The door creaks open.', sets: 'creak', setup: 'door creaks open' }, { say: 'b' }, { say: 'c', tooEarly: 'splash' }, { say: 'd', sets: 'splash', setup: 'd' }];
  eq(judgeCue(L, 1, 'creak', new Set()), { kind: 'earned', at: 1 }, 'earned on the line');
  eq(judgeCue(L, 2, 'creak', new Set()), { kind: 'earned', at: 1 }, 'earned on the line after');
  eq(judgeCue(L, 3, 'creak', new Set()).kind, 'unearned', 'window closed');
  eq(judgeCue(L, 1, 'creak', new Set([1])).kind, 'unearned', 'already earned');
  eq(judgeCue(L, 3, 'splash', new Set()).kind, 'tooEarly', 'too early');
  eq(judgeCue(L, 1, 'clang', new Set()).kind, 'unearned', 'wrong sound');
  eq(closingCue(L, 2, new Set()), 1, 'closing cue');
  eq(closingCue(L, 2, new Set([1])), -1, 'closing cue earned');
  eq(openCues(L, 4, new Set(), 2), [4], 'open cues');
  eq(cuesOf(L), [1, 4], 'cues of');
  eq(setupSpan('The old front door creaks open, slowly.', 'door creaks open'), [14, 30], 'setup span');
  eq(guessSetup('The stairs creaked under Wren\'s boots.', 'creak'), 'stairs creaked', 'guess creak');
  eq(guessSetup('Quill sat very still and listened.', 'thunder'), null, 'guess none');
  eq(sceneScript(['SETTING: The back.', 'ANNOUNCER: Static bumps a tin bucket. It clangs like a bell.'], 'clang')[1].sets, 'clang', 'scene sets');
  eq(starsFor({ onAir: false }), 1, 'stars none'); eq(starsFor({ onAir: true, cues: 7, firsts: 5 }), 1, 'stars 1');
  eq(starsFor({ onAir: true, cues: 7, firsts: 6 }), 2, 'stars 2'); eq(starsFor({ onAir: true, cues: 7, firsts: 7, sceneFirst: true }), 3, 'stars 3');
  eq(levelStars(3, 4), 2, 'level stars');
  if (config) f.push(...contentCheck(config));
  else f.push(...contentCheck(FALLBACK));
  return f;
}

// ─────────────────────────────────────────── content fallback ───────────────────────────────────────────
// A compact copy of the quest's own content, so ?game=sound-stage with no quest still plays all six levels.
const FALLBACK = {
  pads: DEFAULT_PADS,
  scripts: {
    'the-storm-inside': {
      title: 'The Storm Inside',
      cast: ['ANNOUNCER', 'QUILL, a radio host', 'KEEPER WREN, the lighthouse keeper', 'STATIC, who only crackles'],
      setting: 'The little theater on Story Harbor. Ten o\'clock at night. Rain drips through the roof.',
      lines: [
        { who: 'ANNOUNCER', say: 'Story Harbor, ten o\'clock. Thunder rumbles over the water.', sets: 'thunder', setup: 'thunder rumbles over the water' },
        { who: 'ANNOUNCER', say: 'The old front door creaks open, slowly.', sets: 'creak', setup: 'door creaks open' },
        { who: 'QUILL', dir: 'whispering', say: 'Why are we whispering?' },
        { who: 'WREN', say: 'Careful! There\'s a bucket of rainwater by your feet.', tooEarly: 'splash' },
        { who: 'ANNOUNCER', say: 'Too late. Quill\'s foot goes straight into the bucket.', sets: 'splash', setup: 'foot goes straight into the bucket' },
        { who: 'WREN', dir: 'laughing', say: 'You sound like a happy frog.' },
        { who: 'ANNOUNCER', say: 'The thunder sheet shakes all by itself.', sets: 'thunder', setup: 'thunder sheet shakes all by itself', static: true },
        { who: 'STATIC', say: 'Kssh!' },
        { gap: true, say: 'Your scene goes here.' },
      ],
      prose: 'At ten o\'clock, thunder rumbled over Story Harbor. The old front door of the little theater creaked open. "Keeper Wren?" Quill called. "Right here, dear," said Wren.',
    },
  },
  levels: [
    { id: 1, name: 'Sound check', newIdea: 'A sound needs words that set it up, so read the line first.', items: [
      { type: 'toy', seconds: 15, scored: false, prompt: 'Six real sounds! Touch any one. Watch the listeners\' pictures.', after: 'Every sound makes a picture. But which picture? The words decide.' },
      { type: 'cue', guided: true, scored: false, line: 'The old front door creaks open, slowly.', answer: 'creak', prompt: 'Read it out loud. Then play the sound the words set up.', after: '\'Door creaks open\' set it up. Every listener sees the same door.' },
      { type: 'cue', scored: true, line: 'Far out over the water, thunder rolled.', answer: 'thunder', after: '\'Thunder rolled\' earned the thunder sheet.' },
      { type: 'quiet', scored: true, line: 'Quill sat very still and listened.', ask: 'Which sound do these words set up?', choices: ['THUNDER', 'FOOTSTEPS', 'No sound. Nothing is set up.'], answer: 2, after: 'Nothing made a sound in those words. Silence is earned too.' },
    ] },
    { id: 2, name: 'Say it or do it?', newIdea: 'Dialogue is said. Stage directions are done.', items: [
      { type: 'part', scored: true, line: '(holding up a flashlight)', ask: 'What do you do with this part?', choices: ['SAY IT out loud', 'DO IT, don\'t say it', 'It tells WHO and WHERE'], answer: 1, after: 'Parentheses mean a stage direction. The actor does it and says nothing.' },
      { type: 'oops', scored: true, story: 'On air, Static reads: \'Open parenthesis, whispering, close parenthesis. Why are we whispering?\'', ask: 'What went wrong?', choices: ['Static whispered too quietly', 'Static read a stage direction out loud', 'Static skipped a line'], answer: 1, after: '\'Whispering\' is a direction. Static should whisper, not say the word.' },
    ] },
    { id: 3, name: 'Earn the sound', newIdea: 'Concrete words make a picture.', items: [
      { type: 'earn', scored: true, sound: 'splash', ask: 'Which line earns the SPLASH?', choices: ['Something happened.', 'Quill\'s foot plunged into the bucket.', 'It was not good.'], answer: 1, after: '\'Foot plunged into the bucket.\' Now play it.' },
      { type: 'fix', scored: true, sound: 'creak', line: 'The stairs ___ under Wren\'s boots.', ask: 'Which word earns the CREAK?', choices: ['were there', 'existed', 'creaked'], answer: 2, after: 'One exact word does the work.' },
    ] },
    { id: 4, name: 'Show it', newIdea: 'Dialogue and actions can show a feeling without naming it.', items: [
      { type: 'show', scored: true, ask: 'Which line SHOWS that Quill is scared?', choices: ['QUILL: I am scared.', 'QUILL: (backing into the wall) W-w-who\'s there?', 'QUILL: Hello.'], answer: 1, after: '\'I am scared\' tells. Backing up and a shaky voice show it.' },
      { type: 'marks', scored: true, line: 'QUILL: Who did that?', ask: 'Turn the script line into a story sentence.', choices: ['Who did that? "asked Quill."', '"Who did that" asked Quill?', '"Who did that?" asked Quill.'], answer: 2, after: 'The quotation marks hold only what Quill said.' },
    ] },
    { id: 5, name: 'On air', newIdea: 'A performance: read your parts, do the directions, earn every sound.', items: [
      { type: 'perform', scored: true, script: 'the-storm-inside', cues: 4, story: 'The harbor is listening.', partner: { ask: 'Did anyone say a stage direction out loud?', choices: ['No, we did them', 'Yes, once or twice'], answer: 0, observe: true }, after: 'Every sound earned. And the best thunder in the harbor had fur.' },
    ] },
    { id: 6, name: 'Your scene', newIdea: 'Your scene needs a setting, a feeling, a sound set-up and a direction.', items: [
      { type: 'compose', scored: true, slot: 'setting', ask: 'Pick the line that tells WHERE and WHEN.', choices: ['SETTING: The back of the stage, one minute later.', 'WREN: Hello?', '(tiptoeing)'], answer: 0 },
      { type: 'compose', scored: true, slot: 'feeling', ask: 'Pick the line that SHOWS a feeling.', choices: ['QUILL: It is a stage.', 'QUILL: (voice shaking) Is it... a ghost?', 'SETTING: The stage.'], answer: 1 },
      { type: 'compose', scored: true, slot: 'sound', sound: 'clang', ask: 'Pick the line that SETS UP a sound.', choices: ['It was nice.', 'Something was there.', 'ANNOUNCER: Static bumps a tin bucket. It clangs like a bell.'], answer: 2 },
      { type: 'compose', scored: true, slot: 'direction', ask: 'Pick the line an actor DOES, not says.', choices: ['(Wren holds out her hand to Static)', 'WREN: Hand.', 'SETTING: Hands.'], answer: 0 },
      { type: 'perform', scored: true, script: 'yours', cues: 1, finale: true, story: 'Perform your scene. Earn its sound.', after: 'Your scene is on air. Quill keeps it for the big show.' },
    ] },
  ],
  feedbackLines: {
    earned: 'Earned! \'{setup}\' made the picture.', unearned: 'Open circuit! Which words here make a picture of that sound?',
    tooEarly: 'Not yet! Nobody has stepped in it yet. Keep reading.', missed: 'That line set up a sound. What would you hear?',
    quietRight: 'Silence, earned. Nothing in those words made a sound.', partRight: 'Yes! {part}.',
    partWrong: 'Look at the shape: a name and colon? Parentheses? A setting sign?',
    earnWrong: 'True, but can you hear it? Pick words that make a picture.',
    showWrong: 'That one names the feeling. Which line shows it by actions?',
    marksWrong: 'Only the words really spoken go inside the marks.',
    composeWrong: 'That line is a different kind. This slot needs {slot}.',
    staticThunder: 'KRAKOOM! Static\'s crackle joined the thunder sheet. Best thunder in the harbor.',
  },
  hints: {
    cue: ['(Static points at the lit line and cups a paw to its ear.)', 'Read the line again. What would you hear if you were there?', '\'The kettle whistled.\' You\'d hear a whistle. Words first, then sound.', 'Static covers three sounds that don\'t fit. You choose from three.'],
    part: ['(Static draws a circle around the parentheses.)', 'Is there a name and a colon? Parentheses? A setting sign?', 'Watch: \'MOM: (yawning) Bedtime.\' Mom yawns and says only \'Bedtime.\'', 'Static crosses out one choice. You choose from two.'],
    earn: ['(Static closes its eyes and listens.)', 'Close your eyes. Which line makes a picture you can hear?', '\'It was loud\' or \'The bell clanged\'? Only one makes a picture.', 'Static crosses out the vaguest line. You choose.'],
    show: ['(Static backs into a wall, shaking.)', 'Which line says the feeling? Which one shows it with an action?', 'Watch: \'I\'m happy\' tells. \'She spun around and laughed\' shows.', 'Static crosses out the line that just names the feeling. You choose.'],
    marks: ['(Static hugs the words Quill really says.)', 'Which words did the character say out loud? Only those go inside.', 'Watch: "Pass the salt," said Dad. The marks hug \'Pass the salt.\'', 'Static crosses out one choice. You choose from two.'],
    compose: ['(Static points at the empty slot\'s label.)', 'What kind of line does this slot need?', 'Watch: a setting says where and when. A direction sits in parentheses.', 'Static crosses out a line of the wrong kind. You choose.'],
  },
  remix: { mode: 'scene-writer', ask: 'Write your own 6 to 10 line scene with at least two sound set-ups. Perform it while a partner listens with eyes closed.', rule: 'The partner says what picture each sound made. If it matches your words, the sound was earned.', saveKey: 'radioScene', maxSaved: 3 },
  captions: {
    thunder: 'KRAKOOM: thunder rolls', splash: 'sploosh: a splash', squelch: 'squelch: a soggy step', footsteps: 'pat, pat, pat: small footsteps',
    creak: 'creeeak: an old door', clang: 'CLANG: metal on iron', giggle: 'the audience giggles', umbrella: 'fwump: an umbrella opens',
    applause: 'the harbor claps', next: 'tk: the prompter rolls', static: 'kssh: a crackle',
  },
  done: 'The curtain falls, and Static gets a name tag: THUNDER.',
};

// ─────────────────────────────────────────── art ───────────────────────────────────────────
const INK = '#1f1a2e';
const BANANA = '#ffd21a', BANANA_SH = '#e0a400', BANANA_HI = '#ffe566';
// ELA's pathway color comes from the brand tokens (banana), with the clip-palette values as the fallback.
const ELA = 'var(--path-ela, #ffd21a)';
const ELA_DARK = 'var(--path-ela-shade, var(--path-ela-dark, #e0a400))';
const PAD_COL = { thunder: '#e8112d', splash: '#39c8ff', squelch: '#00b85c', footsteps: '#ff6a13', creak: '#9ea3a8', clang: '#ffffff' };   // clip colors (+ water blue)
const SHOUT = { thunder: 'KRAKOOM!', splash: 'SPLOOSH!', squelch: 'SQUELCH!', footsteps: 'PAT PAT PAT', creak: 'CREEEAK!', clang: 'CLANG!' };
const WHO_COL = { QUILL: '#ffd21a', WREN: '#9be7ff', 'KEEPER WREN': '#9be7ff', ANNOUNCER: '#ffffff', STATIC: '#c5c9ce' };

const SV = (body) => `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
const PIC = {
  storm: SV(`<path d="M14 36c-7 0-9-9-2-12 0-9 10-12 15-6 4-9 18-7 19 2 9-1 11 11 3 16z" fill="#39c8ff"/><path d="M33 33l-8 13h7l-5 13 14-18h-7l5-8z" fill="${BANANA}"/><path d="M15 44l-3 6M48 44l-3 7" fill="none" stroke="#35dc8a"/>`),
  bucket: SV(`<path d="M27 2h10v28H27z" fill="#ff5068"/><path d="M15 30h34l-5 27H20z" fill="#9ea3a8"/><ellipse cx="32" cy="30" rx="17" ry="5" fill="#35dc8a"/><circle cx="10" cy="22" r="3.5" fill="#35dc8a"/><circle cx="54" cy="20" r="3.5" fill="#35dc8a"/><circle cx="50" cy="10" r="2.5" fill="#35dc8a"/><circle cx="13" cy="11" r="2.5" fill="#35dc8a"/>`),
  shoe: SV(`<path d="M6 42c0-9 6-18 15-18 3 6 11 6 15 3 9 2 16 7 22 13v7H6z" fill="#ff6a13"/><path d="M6 47h52" fill="none"/><path d="M14 52q3 5 0 9M31 52q3 5 0 9M48 52q3 5 0 9" fill="none" stroke="#00b85c"/><path d="M20 30h8M24 34h8" fill="none" stroke="#fff"/>`),
  feet: SV(`<path d="M2 60h60" fill="none" stroke="#b9733f" stroke-width="4"/><g fill="#ff6a13"><ellipse cx="18" cy="46" rx="6" ry="8.5"/><ellipse cx="42" cy="24" rx="6" ry="8.5"/><circle cx="12.5" cy="34" r="2.6"/><circle cx="18" cy="32.5" r="2.6"/><circle cx="23.5" cy="34" r="2.6"/><circle cx="36.5" cy="12" r="2.6"/><circle cx="42" cy="10.5" r="2.6"/><circle cx="47.5" cy="12" r="2.6"/></g>`),
  door: SV(`<path d="M14 6h34v54H14z" fill="#3f444b"/><path d="M14 6l20 7v42l-20 5z" fill="#b9733f"/><path d="M18 16l12 3M18 30l12 2M18 44l12 1" fill="none" stroke="#8a5328"/><circle cx="29" cy="35" r="2.6" fill="${BANANA}"/><path d="M40 24q6 5 0 10M46 19q9 10 0 20" fill="none"/>`),
  lantern: SV(`<path d="M2 50h60M2 58h60M8 50v8M22 50v8M36 50v8M50 50v8" fill="none" stroke="#6f757c"/><path d="M28 3h8v6h-8z" fill="#6f757c"/><path d="M24 9h16l4 6v20l-4 5H24l-4-5V15z" fill="${BANANA}"/><path d="M28 16v18M36 16v18" fill="none" stroke="${BANANA_SH}"/><path d="M47 38l4-7 1 7 7-1-5 5 4 5-7-1-1 7-3-7z" fill="#fff"/>`),
  gong: SV(`<path d="M8 60V8h48v52" fill="none" stroke="#7a4a2a" stroke-width="5"/><path d="M24 8v6M40 8v6" fill="none"/><circle cx="32" cy="32" r="17" fill="${BANANA_SH}"/><circle cx="32" cy="32" r="7" fill="${BANANA}"/>`),
  umbrella: SV(`<path d="M5 32a27 23 0 0 1 54 0q-4.5-5-9 0-4.5-5-9 0-4.5-5-9 0-4.5-5-9 0-4.5-5-9 0-4.5-5-9 0z" fill="#e8112d"/><path d="M32 32v20q0 7-7 7t-6-6" fill="none"/><path d="M32 6v4" fill="none"/>`),
  duck: SV(`<ellipse cx="28" cy="44" rx="21" ry="13" fill="${BANANA}"/><circle cx="42" cy="24" r="11" fill="${BANANA}"/><path d="M52 23l10 4-10 4z" fill="#ff6a13"/><circle cx="45" cy="21" r="2.2" fill="${INK}" stroke="none"/><path d="M16 42q8 6 16 0" fill="none"/>`),
  frog: SV(`<ellipse cx="32" cy="42" rx="23" ry="16" fill="#8be12a"/><circle cx="19" cy="24" r="8" fill="#8be12a"/><circle cx="45" cy="24" r="8" fill="#8be12a"/><circle cx="19" cy="24" r="3" fill="${INK}"/><circle cx="45" cy="24" r="3" fill="${INK}"/><path d="M21 44q11 9 22 0" fill="none"/>`),
  cat: SV(`<path d="M13 26l4-18 11 11h8l11-11 4 18v14a19 17 0 0 1-38 0z" fill="#9ea3a8"/><circle cx="24" cy="32" r="3" fill="${INK}"/><circle cx="40" cy="32" r="3" fill="${INK}"/><path d="M29 40l3 3 3-3z" fill="#ff5068"/><path d="M4 38l14 2M4 46l14-2M60 38l-14 2M60 46l-14-2" fill="none"/>`),
  boat: SV(`<path d="M30 6v34" fill="none"/><path d="M32 8l20 28H32z" fill="#fff"/><path d="M28 14l-14 22h14z" fill="#ff5068"/><path d="M4 40h56l-8 14H12z" fill="#e8112d"/><path d="M2 60q5-4 10 0t10 0 10 0 10 0 10 0 10 0" fill="none" stroke="#00b85c"/>`),
  drum: SV(`<path d="M12 28v20c0 5 9 9 20 9s20-4 20-9V28" fill="#ff5068"/><ellipse cx="32" cy="28" rx="20" ry="7" fill="#fff"/><path d="M12 40l40 0M20 34v20M44 34v20" fill="none" stroke="${INK}" stroke-width="2"/><path d="M12 4l15 18M52 4L37 22" fill="none" stroke="#b9733f" stroke-width="5"/>`),
  huh: SV(`<circle cx="32" cy="32" r="24" fill="#fff3b8"/><path d="M24 24q0-10 9-10 9 0 9 8 0 6-7 9-3 1-3 6" fill="none" stroke="${INK}" stroke-width="5"/><circle cx="32" cy="48" r="3" fill="${INK}"/>`),
};
const RIGHT_PIC = { thunder: 'storm', splash: 'bucket', squelch: 'shoe', footsteps: 'feet', creak: 'door', clang: 'lantern' };
const SILLY = {
  thunder: ['umbrella', 'drum', 'duck', 'boat', 'cat', 'gong'], splash: ['duck', 'frog', 'boat', 'umbrella', 'cat', 'drum'],
  squelch: ['frog', 'duck', 'cat', 'umbrella', 'drum', 'boat'], footsteps: ['cat', 'drum', 'duck', 'frog', 'boat', 'gong'],
  creak: ['cat', 'boat', 'gong', 'frog', 'duck', 'drum'], clang: ['gong', 'drum', 'umbrella', 'cat', 'boat', 'duck'],
};
const NL = 6;     // listeners in the front row

const GAME_CSS = `
.ss-prompt{position:absolute;left:50%;top:30px;transform:translateX(-50%);width:min(1010px,86%);z-index:1;box-sizing:border-box;padding:20px 20px 10px;border-radius:26px;color:${INK};white-space:normal;
  background:#fff;border:5px solid ${INK};box-shadow:0 0 0 8px ${ELA},0 0 0 12px ${INK},10px 14px 0 9px rgba(31,26,46,.3)}
.ss-head{position:absolute;left:22px;right:22px;top:-26px;display:flex;align-items:center;gap:10px;justify-content:space-between;z-index:1}
.ss-tag{display:inline-flex;align-items:center;gap:8px;padding:3px 14px 4px 4px;border-radius:13px;background:${INK};border:3px solid #fff;box-shadow:3px 3px 0 rgba(0,0,0,.35);
  font-family:'Fjalla One','Arial Narrow',sans-serif;font-size:var(--type-s,20px);letter-spacing:.04em;color:${BANANA}}
.ss-tag b{font-family:'Bungee','Arial Black',sans-serif;font-weight:400;font-size:var(--type-xs,16px);color:${INK};background:${ELA};border:3px solid ${INK};border-radius:9px;padding:1px 8px 2px}
.ss-onair{font-family:'Bungee','Arial Black',sans-serif;font-size:var(--type-xs,16px);padding:4px 12px 5px;border-radius:10px;border:3px solid #9ea3a8;color:#4a4458;background:#e3e6ec;transition:all .2s}
.ss-onair.is-on{background:#e8112d;color:#fff;border-color:#fff;box-shadow:0 0 18px 4px rgba(255,80,104,.75)}
.ss-body{display:flex;flex-direction:column;gap:5px;align-items:stretch}
.ss-ln{font-family:'Lexend','Segoe UI',sans-serif;font-weight:700;font-size:var(--type-l,28px);line-height:1.26;padding:6px 16px 8px;border-radius:18px;border:4px solid transparent;position:relative}
.ss-ln.is-dim{font-size:var(--type-s,20px);font-weight:600;color:#4a4458;padding:0 16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ss-ln.is-lit{background:${BANANA};color:${INK};border-color:${INK};box-shadow:0 5px 0 ${INK},0 0 30px 6px rgba(255,210,26,.35)}
.ss-ln.is-lit::before{content:'';position:absolute;left:-30px;top:50%;margin-top:-13px;border:13px solid transparent;border-left:18px solid ${BANANA};filter:drop-shadow(-2px 0 0 ${INK})}
.ss-ln.is-pop{animation:s25-pop .35s ease-out}
.ss-ln.is-shake{animation:ss-shake .4s ease-out}
.s25[data-motion=reduced] .ss-ln.is-shake,.s25[data-motion=reduced] .ss-ln.is-pop{animation:none}
@keyframes ss-shake{20%{transform:translateX(-8px)}45%{transform:translateX(7px)}70%{transform:translateX(-3px)}}
.ss-who{font-family:'Fjalla One','Arial Narrow',sans-serif;font-weight:400;letter-spacing:var(--track-label,.04em);margin-right:10px}
.ss-dir{font-style:italic;font-weight:500;font-size:.8em;color:#7a5200;margin-right:8px}
.is-lit .ss-dir{color:#3f444b}
.ss-hi{background:#8be12a;color:${INK};border-radius:8px;padding:0 5px;box-shadow:0 0 0 3px ${INK};animation:s25-pop .4s ease-out}
.ss-blank{display:inline-block;min-width:150px;border-bottom:5px dashed currentColor;text-align:center}
.ss-blank.is-filled{border-bottom:0;background:#8be12a;border-radius:8px;padding:0 6px;box-shadow:0 0 0 3px ${INK}}
.ss-shapes .ss-who{display:inline-block;padding:0 10px 1px;border-radius:9px;border:3px solid ${INK};color:${INK};background:var(--wc,#fff);font-size:.8em;vertical-align:2px}
.ss-shapes .ss-say{display:inline;padding:1px 8px 3px;border-radius:14px;background:#fff;color:${INK};box-shadow:0 0 0 3px ${INK};-webkit-box-decoration-break:clone;box-decoration-break:clone}
.ss-shapes .ss-dir{display:inline-block;padding:0 8px;border-radius:12px;border:3px dashed #e0a400}
.ss-shapes .is-lit .ss-dir{border-color:#3f444b}
.ss-set{display:inline-block;padding:0 10px 2px;border-radius:6px;font-family:'Fjalla One',sans-serif;letter-spacing:var(--track-label,.04em);font-size:.8em;margin-right:8px}
.ss-shapes .ss-set{background:#8f5a2b;color:#fff;border:3px solid ${INK};box-shadow:0 3px 0 ${INK}}
.ss-cast{display:inline-flex;flex-wrap:wrap;gap:8px;vertical-align:middle}
.ss-cast i{font-style:normal;font-family:'Fjalla One',sans-serif;font-weight:400;letter-spacing:.04em;font-size:.78em}
.ss-shapes .ss-cast i{padding:0 10px;border-radius:9px;border:3px solid ${INK};background:var(--wc,#fff);color:${INK}}
.ss-gap{border:4px dashed rgba(31,26,46,.4);color:#7a5200;font-style:italic;text-align:center}
.ss-gap.is-lit{border-style:dashed}
.ss-story{font-family:'Lexend',sans-serif;font-weight:700}
.ss-story q{quotes:none}
.ss-qm{color:#e8112d;font-family:'Bungee',sans-serif;font-size:1.25em;line-height:.6;vertical-align:-4px;display:inline-block;animation:s25-pop .5s ease-out}
.ss-hug{background:#8be12a;border-radius:8px;padding:0 4px;box-shadow:0 0 0 3px ${INK}}
.ss-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;font-family:'Fjalla One',sans-serif;font-size:var(--type-xs,16px);letter-spacing:.04em;color:#7a5200}
.ss-foot:empty{display:none}
.ss-keys{display:flex;gap:12px;align-items:center}
.ss-keys .s25-key{height:28px;min-width:30px;font-size:var(--type-xs,16px);margin-right:4px}
.ss-cues{display:flex;gap:6px;align-items:center}
.ss-cue{width:34px;height:34px;border-radius:50%;border:3px dashed rgba(31,26,46,.4);display:grid;place-items:center;background:rgba(31,26,46,.04)}
.ss-cue svg{width:26px;height:26px}
.ss-cue.is-on{border:3px solid ${INK};background:#fff;box-shadow:0 0 0 3px #8be12a;animation:s25-pop .4s ease-out}
.ss-cue.is-late{box-shadow:0 0 0 3px #ff6a13}
.ss-slots{display:grid;grid-template-columns:150px 1fr;gap:6px 12px;align-items:center}
.ss-slot__k{font-family:'Bungee',sans-serif;font-size:var(--type-xs,16px);color:${INK};background:#9be7ff;border:3px solid ${INK};border-radius:9px;padding:3px 8px;text-align:center}
.ss-slot__k.is-cur{background:${BANANA};animation:s25-pop .6s ease-in-out infinite}
.s25[data-motion=reduced] .ss-slot__k.is-cur{animation:none}
.ss-slot__v{font-family:'Lexend',sans-serif;font-weight:700;font-size:var(--type-m,24px);min-height:34px;padding:2px 10px;border-radius:12px;border:3px dashed rgba(31,26,46,.35);color:${INK}}
.ss-slot__v.is-done{border:3px solid ${INK};background:#fff;color:${INK};animation:s25-pop .4s ease-out}
.ss-toy{display:flex;flex-direction:column;align-items:center;gap:6px;padding:4px 0}
.ss-toy__t{font-family:'Bungee','Arial Black',sans-serif;font-size:var(--type-xl,34px);line-height:1;color:${BANANA};-webkit-text-stroke:2px ${INK};paint-order:stroke fill;text-shadow:3px 3px 0 ${INK}}
.ss-toy__say{font-family:'Lexend',sans-serif;font-weight:700;font-size:var(--type-m,24px);color:${INK};text-align:center}
.ss-remix{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
.ss-rl{display:flex;align-items:center;gap:6px;height:46px;padding:0 10px;border-radius:12px;border:3px dashed rgba(31,26,46,.35);font-family:'Bungee',sans-serif;font-size:var(--type-s,20px);color:#4a4458}
.ss-rl.is-cur{background:${BANANA};color:${INK};border:4px solid ${INK};box-shadow:0 4px 0 ${INK}}
.ss-rl.is-done{border-style:solid;color:${INK};background:#fff3b8}
.ss-rl svg{width:30px;height:30px}
.ss-think{position:relative;width:98px;height:88px;border-radius:48% 52% 46% 54%;background:#fff;border:4px solid ${INK};box-shadow:4px 4px 0 rgba(0,0,0,.35);display:grid;place-items:center;animation:ss-thinkin .32s cubic-bezier(.3,1.6,.6,1) both}
.ss-think::before,.ss-think::after{content:'';position:absolute;border-radius:50%;background:#fff;border:3px solid ${INK}}
.ss-think::before{width:18px;height:18px;left:22px;bottom:-22px}
.ss-think::after{width:10px;height:10px;left:14px;bottom:-36px}
.ss-think svg{width:68px;height:68px}
.ss-think.is-ok{box-shadow:0 0 0 5px #8be12a,4px 4px 0 5px rgba(0,0,0,.35)}
.ss-think.is-silly{transform:rotate(var(--rot,0deg))}
.ss-think.is-silly .ss-q{position:absolute;right:-12px;top:-12px;width:30px;height:30px;border-radius:50%;background:#ff6a13;border:3px solid ${INK};font-family:'Bungee',sans-serif;font-size:var(--type-xs,16px);color:${INK};display:grid;place-items:center;-webkit-text-stroke:1px ${INK}}
.s25[data-motion=reduced] .ss-think{animation:none}
.ss-verdict.is-ok.is-all{animation:ss-all .5s cubic-bezier(.3,1.6,.5,1) .4s both}
@keyframes ss-all{0%{transform:translateX(-50%) scale(.7)}100%{transform:translateX(-50%) scale(1)}}
.s25[data-motion=reduced] .ss-verdict.is-ok.is-all{animation:none}
@keyframes ss-thinkin{0%{transform:scale(.2) translateY(30px);opacity:0}100%{transform:scale(1) rotate(var(--rot,0deg));opacity:1}}
.ss-verdict{position:absolute;left:50%;bottom:-54px;transform:translateX(-50%);white-space:nowrap;z-index:2;font-family:'Lexend',sans-serif;font-weight:700;font-size:var(--type-m,24px);padding:5px 16px 7px;border-radius:999px;border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};background:#fff;color:${INK};animation:s25-pop .35s ease-out}
.ss-verdict.is-ok{background:#8be12a}
.ss-verdict.is-silly{background:#ff9450}
.ss-verdict b{font-family:'Bungee',sans-serif;font-weight:400;margin-right:6px}
.ss-quill{max-width:400px;font-size:var(--type-m,24px);line-height:1.28;padding:10px 16px 11px}
.ss-quill .s25-bubble__who{background:#ffd21a;color:${INK}}
.ss-static{max-width:300px;font-size:var(--type-m,24px);padding:10px 14px 12px}
.ss-static .s25-bubble__who{background:#9ea3a8;color:${INK}}
.ss-arrow{font-family:'Bungee',sans-serif;font-size:var(--type-hero,56px);color:${BANANA};-webkit-text-stroke:3px ${INK};paint-order:stroke fill;animation:ss-bob .6s ease-in-out infinite}
@keyframes ss-bob{50%{transform:translateY(-10px)}}
.s25[data-motion=reduced] .ss-arrow{animation:none}
.ss-inset{position:absolute;left:12px;bottom:12px;padding:10px 14px 12px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};
  font-family:'Lexend',sans-serif;font-weight:600;font-size:var(--type-s,20px);line-height:1.3;max-width:360px;animation:s25-pop .3s ease-out;z-index:2}
.ss-inset__k{font-family:'Fjalla One',sans-serif;font-size:var(--type-xs,16px);letter-spacing:var(--track-label,.04em);color:#9a6a00}
.ss-over{position:absolute;inset:0;display:grid;place-items:center;padding:30px 14px 12px;background:rgba(255,255,255,.6);z-index:3}
.ss-box{position:relative;width:min(1000px,96%);box-sizing:border-box;padding:28px 22px 14px;border-radius:24px;background:#fff;color:${INK};text-align:center;
  border:6px solid ${INK};box-shadow:8px 8px 0 ${INK};animation:s25-cardin .35s cubic-bezier(.3,1.5,.6,1) both}
.s25[data-motion=reduced] .ss-box{animation:none}
.ss-box__k{position:absolute;top:-22px;left:24px;padding:6px 18px 7px;background:${ELA};color:${INK};border:4px solid ${INK};border-radius:10px;transform:rotate(-4deg);
  font-family:'Bungee','Arial Black',sans-serif;font-size:var(--type-xs,16px);box-shadow:3px 3px 0 ${INK}}
.ss-box__line{display:inline-block;font-family:'Lexend',sans-serif;font-weight:700;font-size:var(--type-l,28px);line-height:1.3;margin:0 0 8px;padding:6px 16px 8px;border-radius:16px;background:#fff3b8;border:3px solid ${INK}}
.ss-box__line .ss-dir{color:#3f444b;border-color:#9a6a00}
.ss-box__story{font-family:'Lexend',sans-serif;font-weight:600;font-size:var(--type-s,20px);line-height:1.35;margin:0 auto 10px;max-width:820px;padding:8px 14px;border-radius:14px;background:#fff8f6;border:3px solid ${INK};text-align:left}
.ss-box__ask{font-family:'Lexend',sans-serif;font-weight:700;font-size:var(--type-m,24px);line-height:1.3;margin:0 0 12px}
.ss-cmp{display:flex;gap:14px;margin:0 0 12px;text-align:left}
.ss-cmp>div{flex:1;padding:8px 12px 10px;border-radius:14px;border:3px solid ${INK};font-family:'Lexend',sans-serif;font-weight:500;font-size:var(--type-xs,16px);line-height:1.3}
.ss-cmp h4{margin:0 0 4px;font-family:'Bungee',sans-serif;font-weight:400;font-size:var(--type-xs,16px)}
.ss-cmp .is-story{background:#fff8f6}.ss-cmp .is-script{background:#fff3b8}
.ss-cmp .ss-dir{color:#5f5f6b;font-size:1em}
.ss-tiles{display:flex;gap:14px;justify-content:center;align-items:stretch}
.ss-tile{position:relative;flex:1 1 0;min-width:0;max-width:330px;padding:12px 12px 13px;border-radius:20px;border:4px solid ${INK};background:var(--c,#35dc8a);box-shadow:0 6px 0 ${INK};
  font-family:'Lexend',sans-serif;font-weight:700;font-size:var(--type-s,20px);line-height:1.3;color:${INK};display:flex;flex-direction:column;justify-content:center;transition:transform .15s,box-shadow .15s,opacity .15s}
.ss-tile__big{display:block;font-family:'Bungee','Arial Black',sans-serif;font-weight:400;font-size:var(--type-m,24px);line-height:1.05;color:#fff;-webkit-text-stroke:2px ${INK};paint-order:stroke fill;text-shadow:2px 2px 0 ${INK};margin-bottom:3px}
.ss-tile .ss-dir{color:#7a5200;font-size:.92em}
.ss-tile .ss-who{font-size:.9em}
.ss-tile.is-sel{transform:translateY(-8px) scale(1.04);box-shadow:0 0 0 5px #fff,0 0 0 9px ${INK},0 12px 0 ${INK}}
.ss-tile.is-tried{opacity:.5}
.ss-tile.is-crossed::after{content:'';position:absolute;left:8%;right:8%;top:50%;height:7px;margin-top:-3px;background:#e8112d;border-radius:4px;transform:rotate(-8deg);box-shadow:0 0 0 2px ${INK}}
.ss-box__note:empty{display:none}
.ss-box__note{font-family:'Lexend',sans-serif;font-weight:600;font-size:var(--type-s,20px);line-height:1.3;color:#c40e26;margin-top:10px}
.ss-box__keys{display:flex;gap:18px;justify-content:center;margin-top:12px;font-family:'Fjalla One',sans-serif;font-size:var(--type-s,20px);align-items:center}
/* ── lean screen (?ui=lean, docs/design/11 + 12): the goal on the instruction line, the script on the prompter, the
   answers as tiles right under it, one balloon at a time. Shared faces and the kit's type sizes only. ── */
.s25--full .ss-prompt{top:10px;padding:12px 18px 10px;width:min(1040px,92%)}
.s25--full .ss-prompt[hidden],.s25--full .ss-head{display:none}
.s25--full .ss-foot{margin-top:4px;justify-content:flex-end}
.s25--full .ss-over{inset:auto 0 auto 0;top:var(--ss-top,24px);display:flex;justify-content:center;padding:0 14px;background:none;pointer-events:none}
.s25--full .ss-box{width:min(1040px,96%);padding:0;background:none;border:0;box-shadow:none;pointer-events:auto}
.s25--full .ss-tile{max-width:340px}
.s25--full .ss-bal{overflow:visible}
.s25--full .ss-bal .s25-bubble__who{display:none}
.s25--full .ss-bal::before,.s25--full .ss-bal::after{content:'';position:absolute;pointer-events:none}
.s25--full .ss-quill::before{right:-25px;top:calc(50% - 14px);width:22px;height:28px;background:${INK};clip-path:polygon(0 0,0 100%,100% 50%)}
.s25--full .ss-quill::after{right:-15px;top:calc(50% - 9px);width:16px;height:18px;background:#fff;clip-path:polygon(0 0,0 100%,100% 50%)}
.s25--full .ss-quill.is-r::before{right:auto;left:-25px;clip-path:polygon(100% 0,100% 100%,0 50%)}
.s25--full .ss-quill.is-r::after{right:auto;left:-15px;clip-path:polygon(100% 0,100% 100%,0 50%)}
.s25--full .ss-static::before{bottom:-24px;right:20px;width:26px;height:22px;background:${INK};clip-path:polygon(0 0,100% 0,85% 100%)}
.s25--full .ss-static::after{bottom:-15px;right:26px;width:15px;height:15px;background:#fff;clip-path:polygon(0 0,100% 0,85% 100%)}
.s25--full .ss-quill{max-width:290px}
.s25--full .ss-static{max-width:280px}
/* seven keys on air (six sounds + NEXT): the kit's keys, a little tighter so they fit at 1024 wide */
.s25.s25--full .s25-rail{gap:8px}
.s25.s25--full .s25-tool{min-width:0;padding:4px 14px 4px 7px}
/* the sound caption (the sound-off twin of every sound) waits at the right, under the prompter */
.mmk.sst-on[data-ui=lean] .mmk-caption{left:auto;right:44px;bottom:auto;transform:none;max-width:300px;text-align:left}
@media (max-width:1150px){.s25--full .ss-quill{max-width:240px}.s25--full .ss-static{max-width:230px}
  .s25.s25--full .s25-rail{gap:6px}.s25.s25--full .s25-tool{gap:6px;padding:4px 9px 4px 5px}.s25.s25--full .s25-tool .s25-tool__glyph{min-width:34px}}
`;

const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Lean (docs/design/11): the one instruction line for each moment says the goal, never the keys (<= 8 words).
const GOAL = {
  toy: 'Play any sound. Watch the listeners!',
  cue: 'Play the sound these words set up.',
  play: 'Now play the sound it sets up.',
  oops: 'Listen to Static read Quill\'s line.',
  perform: 'Read each line. Earn every sound.',
  remix: 'Read your scene. Play the sounds.',
  remixAsk: 'Partner: did the picture match the words?',
};
// Lean balloons: a line over 12 words gets a short twin here (stage25d leanLine); the bot run must leave window.__leanLong empty.
const LEAN_SAY = {};
const TILE_COL = ['#35dc8a', '#ffd21a', '#ff5068', '#8be12a', '#ff9450', '#9be7ff'];
const SLOT_NAME = { setting: 'a setting: where and when', feeling: 'a feeling, shown', sound: 'a sound set-up', direction: 'a stage direction' };
const PART_RIGHT = { say: 'Dialogue is said out loud', do: 'A stage direction is done, never said', where: 'The setting tells who and where' };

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
  const okCfg = Array.isArray(cfgIn.levels) && cfgIn.levels.length && Array.isArray(cfgIn.levels[0].items) && cfgIn.scripts;
  const C = okCfg ? cfgIn : FALLBACK;
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, C.captions || {});
  const hintsCfg = Object.assign({}, FALLBACK.hints, C.hints || {});
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const pads = (C.pads && C.pads.length === 6 ? C.pads : DEFAULT_PADS);
  const PAD = {}; const PAD_KEY = {};
  for (const p of pads) { PAD[p.id] = p; PAD_KEY[p.key] = p; }
  const levels = C.levels;
  const isRemix = ctx.mode === 'remix';
  const RM = () => kit.reducedMotion;
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const params = new URLSearchParams(window.location.search);
  const forceShapes = params.get('shapes') === '1';
  const WIN = () => (kit.settings && kit.settings.easyInput ? 2 : 1);   // easy input: a set-up stays open one line longer
  const mainScriptId = Object.keys(C.scripts)[0];
  const mainScript = C.scripts[mainScriptId];

  // ── stage ──
  const RAIL = [
    ...['space', 'up', 'down', 'left', 'right', 'click'].map((k) => { const p = PAD_KEY[k]; return { key: k, label: p.id === 'footsteps' ? 'STEPS' : p.label, color: PAD_COL[p.id] || '#35dc8a' }; }),
    { key: 'd', label: 'NEXT', color: BANANA_SH },
    { key: 's', label: 'PICK', color: '#8ec640' },
  ];
  const S = createStage25d(root, kit, {
    frame: ELA, frameDark: ELA_DARK, frameInk: INK, district: 'ela',   // ELA = banana clip: ink words on it
    // lean: the one-switch scan walks only the keys that are on the bar and do something right now
    scanKeys: () => (S && S.lean ? leanScan() : scanKeys()),
    label: 'The little theater on Story Harbor: a small stage with a red curtain, an old microphone, a thunder sheet, a prompter above, and six harbor folk listening with their eyes closed',
    rail: RAIL,
    transport: [{ key: 'a', label: 'BACK' }, { key: 'w', label: 'HEAR' }, { key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    // lean: no counters during play; EARNED and FIRST TRY go on the level-clear card (docs/design/11)
    hud: kit.ui === 'lean' ? [{ id: 'sounds', label: 'EARNED', value: 0 }, { id: 'first', label: 'FIRST TRY', value: null }]
      : [{ id: 'sounds', label: 'EARNED', value: 0 }, { id: 'line', label: 'LINE', value: null }, { id: 'streak', label: 'STREAK', value: null }],
    camera: { fov: 26, tilt: 13, target: [0, 6.9, 0], fit: [27.5, 15.6], sway: 0.18 },
    ground: '#fff3b8',
    pressSound: false,                    // the six sound pads ARE the sounds; no press notes on top of them
    lean: true,                           // no face on the instruction line: Quill already stands on the stage (one face, one place)
  });
  const LEAN = S.lean;
  const RAIL_LABEL = {}; for (const r of RAIL) RAIL_LABEL[r.key] = r.label;
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-rail .s25-tool')).find((x) => (x.getAttribute('aria-label') || '').toLowerCase().endsWith(`(${S.keycap(key)})`.toLowerCase()));
  const T = S.THREE;
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  const STAGE_Y = 1.6, STAGE_Z = -5.6;
  const X = { quill: -8.6, mic: 0.4, wren: 3.6, bucket: 6.0, sheet: 7.6, stat: 8.5, table: -4.4 };

  // ── the theater ──
  // a daytime little theater: banana-tint hall, white plank floor (the play's storm is only painted on the backdrop)
  const floor = new T.Mesh(S.geo.plane(140, 90), S.mat('#fff3b8')); floor.rotation.x = -Math.PI / 2; S.scene.add(floor);
  S.box(70, 30, 1, { color: '#ffe566', at: [0, 15, -13.5] });                              // back wall of the hall
  // painted backdrop: a stormy harbor in the day (gray storm clouds, no moon) (one textured plane)
  S.mat2d(23, 10.6, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9ea3a8'); gr.addColorStop(0.65, '#c5c9ce'); gr.addColorStop(1, '#d8f6ff');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6f757c';
    for (const [cx, cy, s] of [[0.42, 0.18, 1], [0.62, 0.12, 1.3], [0.85, 0.22, 0.9]]) { for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(w * cx + k * 28 * s - 40 * s, h * cy + (k % 2) * 10, 30 * s, 0, 7); g.fill(); } }
    g.strokeStyle = BANANA; g.lineWidth = 9; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(w * 0.64, h * 0.2); g.lineTo(w * 0.6, h * 0.36); g.lineTo(w * 0.65, h * 0.36); g.lineTo(w * 0.6, h * 0.52); g.stroke();
    g.fillStyle = '#39c8ff'; g.fillRect(0, h * 0.62, w, h);
    g.strokeStyle = '#ffffff'; g.lineWidth = 6;
    for (let r = 0; r < 4; r++) { g.beginPath(); for (let x = -20; x < w + 40; x += 40) g.arc(x + (r % 2) * 20, h * (0.66 + r * 0.09), 20, Math.PI, 0); g.stroke(); }
    // lighthouse
    g.fillStyle = '#fff'; g.fillRect(w * 0.82, h * 0.34, w * 0.05, h * 0.3);
    g.fillStyle = '#e8112d'; g.fillRect(w * 0.82, h * 0.41, w * 0.05, h * 0.05); g.fillRect(w * 0.82, h * 0.53, w * 0.05, h * 0.05);
    g.fillStyle = BANANA; g.fillRect(w * 0.815, h * 0.28, w * 0.06, h * 0.06);
    g.fillStyle = 'rgba(255,243,184,.35)'; g.beginPath(); g.moveTo(w * 0.85, h * 0.31); g.lineTo(w * 0.55, h * 0.22); g.lineTo(w * 0.55, h * 0.4); g.closePath(); g.fill();
    g.strokeStyle = INK; g.lineWidth = 14; g.strokeRect(0, 0, w, h);
  }, { at: [0, STAGE_Y + 5.3, -9.4], upright: true, px: 40 });
  // the stage: plank deck, banana apron trim, front step
  S.box(25, STAGE_Y, 8.2, { r: 0.22, color: '#b9733f', at: [0, STAGE_Y / 2, STAGE_Z] });
  S.mat2d(24.4, 7.6, (g, w, h) => {
    g.fillStyle = '#e0a067'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b77840'; g.lineWidth = 5;
    for (let x = 0; x < w; x += 44) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.fillStyle = '#a5683a'; for (let x = 22; x < w; x += 88) for (let y = 30; y < h; y += 120) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  }, { at: [0, STAGE_Y + 0.01, STAGE_Z], px: 30 });
  S.box(25.3, 0.42, 0.5, { r: 0.12, color: BANANA, at: [0, STAGE_Y - 0.05, STAGE_Z + 4.1] });
  S.box(25.3, 0.22, 0.3, { color: BANANA_SH, at: [0, STAGE_Y - 0.4, STAGE_Z + 4.15] });
  // proscenium: red curtain folds (one instanced draw), banana valance trim
  const folds = S.instanced(S.geo.cyl(0.55, 0.62, 1, 10), S.mat('#e8112d'), 24, { colors: true });
  { let n = 0; for (const side of [-1, 1]) for (let k = 0; k < 6; k++) { const x = side * (10.6 + k * 0.85); folds.set(n++, x, 7.1, -2.2 - k * 0.15, 1, 11.2, 1, 0, k % 2 ? '#c40e26' : '#e8112d'); } folds.count(n); folds.commit(); }
  S.box(30, 1.6, 1.4, { r: 0.3, color: '#c40e26', at: [0, 13.2, -2.4] });
  const scallop = S.instanced(S.geo.sphere(0.48, 10), S.mat(BANANA), 26);
  for (let k = 0; k < 26; k++) scallop.set(k, -14 + k * 1.12, 12.35, -1.75, 1, 0.8, 0.6);
  scallop.count(26); scallop.commit();
  // footlights (one instanced draw) + their glow
  const foot = S.instanced(S.geo.sphere(0.24, 8), S.mat(BANANA_HI, { basic: true }), 11);
  for (let k = 0; k < 11; k++) foot.set(k, -10 + k * 2, STAGE_Y + 0.12, STAGE_Z + 3.85);
  foot.count(11); foot.commit();
  // the spotlight: a soft beam that follows whoever speaks
  const beam = new T.Mesh(S.geo.cone(2.4, 12, 18), S.mat('#fff3b8', { basic: true, transparent: true, opacity: 0.18 }));
  beam.position.set(X.mic, STAGE_Y + 6, -3.6); S.scene.add(beam);
  const pool = S.blobs(1);
  // the old microphone on its stand
  const MIC = S.group({ at: [X.mic, STAGE_Y, -2.8] });
  S.cyl(0.8, 0.9, 0.22, { color: INK, parent: MIC, at: [0, 0.11, 0], seg: 14 });
  S.cyl(0.1, 0.1, 3.6, { color: '#5f5f6b', parent: MIC, at: [0, 1.9, 0], seg: 8 });
  const micHead = S.box(1.0, 1.4, 0.8, { r: 0.38, color: '#c5c9ce', parent: MIC, at: [0, 4.2, 0] });
  S.box(1.04, 0.16, 0.84, { color: '#9ea3a8', parent: MIC, at: [0, 4.2, 0] });
  // the thunder sheet: a big metal sheet hanging from a frame at the back right
  const SHEET = S.group({ at: [X.sheet, STAGE_Y + 6.6, -7.4] });
  S.cyl(0.14, 0.14, 7.0, { color: INK, at: [X.sheet - 2.4, STAGE_Y + 3.5, -7.4], seg: 6 });
  S.cyl(0.14, 0.14, 7.0, { color: INK, at: [X.sheet + 2.4, STAGE_Y + 3.5, -7.4], seg: 6 });
  S.box(5.2, 0.22, 0.22, { color: INK, at: [X.sheet, STAGE_Y + 7.0, -7.4] });
  const sheet = S.mat2d(4.0, 5.0, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#d8f6ff'); gr.addColorStop(0.5, '#c5c9ce'); gr.addColorStop(1, '#e3e6ec');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(63,68,75,.55)'; g.lineWidth = 5;
    for (let y = 22; y < h; y += 26) { g.beginPath(); for (let x = 0; x <= w; x += 12) g.lineTo(x, y + Math.sin(x / 14) * 4); g.stroke(); }
    g.fillStyle = '#9ea3a8'; for (const [x, y] of [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]]) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
    g.strokeStyle = INK; g.lineWidth = 8; g.strokeRect(0, 0, w, h);
  }, { parent: SHEET, at: [0, -2.8, 0.08], upright: true, px: 40 });
  S.box(4.0, 0.2, 0.16, { color: '#9ea3a8', parent: SHEET, at: [0, -0.4, 0] });
  // the rain bucket (the leak drips into it) + drips
  const BUCKET = S.group({ at: [X.bucket, STAGE_Y, -2.9] });
  S.cyl(0.72, 0.56, 1.1, { color: '#39c8ff', parent: BUCKET, at: [0, 0.55, 0], seg: 14 });
  S.cyl(0.66, 0.66, 0.06, { color: '#35dc8a', parent: BUCKET, at: [0, 0.98, 0], seg: 14 });
  const drips = S.instanced(S.geo.sphere(0.12, 6), S.mat('#cdf5dc', { basic: true }), 4);
  const dripT = [0, 0.3, 0.55, 0.8];
  // the foley table: water cup, dough, sponge, pencil card, spoon (the build, in the world)
  const TBL = S.group({ at: [X.table, STAGE_Y, -4.4] });
  S.box(5.4, 0.3, 2.0, { r: 0.1, color: '#7a4a2a', parent: TBL, at: [0, 2.05, 0] });
  const legs = S.instanced(S.geo.cyl(0.1, 0.12, 2, 6), S.mat('#5a341c'), 4, { parent: TBL });
  [[-2.4, -0.7], [2.4, -0.7], [-2.4, 0.7], [2.4, 0.7]].forEach(([x, z], i) => legs.set(i, x, 1, z)); legs.count(4); legs.commit();
  const PROP = {};
  PROP.splash = S.group({ parent: TBL, at: [-1.9, 2.2, 0.1] });
  S.cyl(0.38, 0.3, 0.8, { color: '#d8f6ff', parent: PROP.splash, at: [0, 0.4, 0], seg: 12 });
  S.cyl(0.33, 0.33, 0.06, { color: '#35dc8a', parent: PROP.splash, at: [0, 0.6, 0], seg: 12 });
  S.box(0.12, 0.9, 0.05, { color: '#d5dae2', parent: PROP.splash, at: [0.3, 0.55, 0] });
  PROP.footsteps = S.group({ parent: TBL, at: [-0.85, 2.2, 0.1] });
  S.sphere(0.48, { color: '#ff6a13', parent: PROP.footsteps, at: [0, 0.24, 0], sy: 0.55 });
  PROP.squelch = S.group({ parent: TBL, at: [0.2, 2.2, 0.15] });
  S.box(0.9, 0.42, 0.62, { r: 0.12, color: '#ffe566', parent: PROP.squelch, at: [0, 0.21, 0] });
  PROP.creak = S.group({ parent: TBL, at: [1.2, 2.21, 0.1] });
  S.box(0.95, 0.05, 0.7, { color: '#ffffff', parent: PROP.creak, at: [0, 0.03, 0] });
  S.box(0.7, 0.07, 0.08, { color: '#3f444b', parent: PROP.creak, at: [0, 0.07, 0] }).rotation.y = 0.5;
  S.box(0.7, 0.07, 0.08, { color: '#3f444b', parent: PROP.creak, at: [0, 0.07, 0.12] }).rotation.y = -0.5;
  PROP.clang = S.group({ parent: TBL, at: [2.15, 2.22, 0.1] });
  S.cyl(0.06, 0.06, 0.95, { color: '#d5dae2', parent: PROP.clang, at: [0, 0.06, 0], seg: 6 }).rotation.z = Math.PI / 2;
  S.sphere(0.22, { color: '#d5dae2', parent: PROP.clang, at: [0.55, 0.08, 0], sy: 0.5 });
  PROP.thunder = SHEET;
  // string lights along the hall (one instanced draw)
  const strBulbs = S.instanced(S.geo.sphere(0.24, 8), S.mat('#ffffff', { basic: true }), 60, { colors: true });
  const strings = [[[-17, 14.4, -6], [17, 14.4, -6], 1.6, 30], [[-17, 14.6, -6], [-17, 6, 3], 0.8, 12], [[17, 14.6, -6], [17, 6, 3], 0.8, 12]];

  // ── cast on stage ──
  const quill = S.sprite({ cast: 'quill', mood: 'happy', height: 5.2, at: [X.quill, STAGE_Y, -2.4] });
  const wren = S.sprite({ cast: 'wren', mood: 'happy', height: 4.6, at: [X.wren, STAGE_Y, -3.6] });
  const stat = S.sprite({ cast: 'static', mood: 'happy', height: 2.4, at: [X.stat, STAGE_Y, -2.2] });
  const fixedShadows = S.blobs(4);
  [[X.quill, -2.4, 1.4], [X.wren, -3.6, 1.2], [X.stat, -2.2, 0.8], [X.mic, -2.8, 0.9]].forEach(([x, z, r], i) => fixedShadows.set(i, x, z, r, STAGE_Y + 0.03));
  fixedShadows.count(4); fixedShadows.commit();
  const SPEAKER_X = { QUILL: X.quill, WREN: X.wren, 'KEEPER WREN': X.wren, ANNOUNCER: X.mic, STATIC: X.stat };

  // ── the listeners: six harbor folk in the front row, eyes closed ──
  const LXS = [-10.4, -6.25, -2.1, 2.1, 6.25, 10.4];
  const KINDS = [
    { c: '#9be7ff', kind: 'seal' }, { c: '#ff9450', kind: 'crab' }, { c: '#8be12a', kind: 'turtle' },
    { c: '#ff5068', kind: 'fish' }, { c: '#c98a5a', kind: 'otter' }, { c: '#fff8f6', kind: 'gull' },
  ];
  const LZ = 4.6;
  const crowd = LXS.map((x, k) => ({ k, x, z: LZ + (k % 2) * 0.25, r: 1.15, c: KINDS[k].c, kind: KINDS[k].kind, vy: 0, yy: 0, wob: 0, nod: 0, look: 0, smile: 0 }));
  const seats = S.instanced(S.geo.box(2.9, 1, 1, 0.25), S.mat('#c40e26'), NL * 2, { colors: true });
  crowd.forEach((c, k) => { seats.set(k * 2, c.x, 0.55, c.z - 1.1, 1, 2.3, 0.7, 0, '#c40e26'); seats.set(k * 2 + 1, c.x, 0.4, c.z, 1, 0.8, 2.2, 0, '#b80c22'); });
  seats.count(NL * 2); seats.commit();
  const bodies = S.instanced(S.geo.sphere(1, 16), S.mat('#ffffff'), NL * 4, { colors: true });
  const lids = S.instanced(S.geo.sphere(1, 8), S.mat(INK, { basic: true }), NL * 2);
  const cheeks = S.instanced(S.geo.sphere(1, 8), S.mat('#ffd6d0', { basic: true }), NL * 2);
  const crowdShadow = S.blobs(NL);
  const thinks = crowd.map((c) => {
    const el = document.createElement('div'); el.className = 'ss-think';
    const p = S.pin(el, [c.x, 4.7, c.z], { anchor: 'bottom' }); p.show(false);
    return { el, p, t: 0 };
  });

  // ── DOM: prompter, bubbles ──
  const prompt = document.createElement('div'); prompt.className = 'ss-prompt';
  prompt.innerHTML = '<div class="ss-head"><span class="ss-tag"></span><span class="ss-onair">ON AIR</span></div><div class="ss-body"></div><div class="ss-foot"></div>';
  const verdict = document.createElement('div'); verdict.className = 'ss-verdict'; verdict.hidden = true; prompt.appendChild(verdict);
  const verdictPin = { show(on) { verdict.hidden = !on; } };
  const tagEl = prompt.querySelector('.ss-tag'), onAirEl = prompt.querySelector('.ss-onair'), bodyEl = prompt.querySelector('.ss-body'), footEl = prompt.querySelector('.ss-foot');
  S.view.insertBefore(prompt, S.view.querySelector('.s25-fx'));
  const qb = document.createElement('div'); qb.className = 's25-bubble ss-quill' + (LEAN ? ' ss-bal' : '');
  qb.innerHTML = '<span class="s25-bubble__who">QUILL</span><span class="ss-say"></span>';
  const qSay = qb.querySelector('.ss-say');
  // (lean: Quill's balloon sits on her LEFT, over the curtain, so Wren and the mic stay in view; the tail points right at her)
  const qPin = S.pin(qb, LEAN ? [X.quill - 1.5, STAGE_Y + 4.6, -2.4] : [X.quill + 1.7, STAGE_Y + 4.6, -2.4], { anchor: LEAN ? 'right' : 'left', offset: [0, 0] }); qPin.show(false);
  const sb = document.createElement('div'); sb.className = 's25-bubble ss-static' + (LEAN ? ' ss-bal' : '');
  sb.innerHTML = '<span class="s25-bubble__who">STATIC</span><span class="ss-say"></span>';
  const sSay = sb.querySelector('.ss-say');
  const sPin = S.pin(sb, () => new T.Vector3(stat.obj.position.x - (LEAN ? 0.3 : 0.8), stat.obj.position.y + 2.7, stat.obj.position.z), { anchor: 'bottom-right' }); sPin.show(false);
  const arrowPin = S.pin('↓', [0, 0, 0], { cls: 'ss-arrow', anchor: 'bottom' }); arrowPin.show(false);
  const bucketQ = S.pin('?', [X.bucket, STAGE_Y + 2.2, -2.9], { cls: 'ss-arrow', anchor: 'bottom' }); bucketQ.show(false);

  // ── game state ──
  const G = {
    phase: 'boot', li: 0, ii: 0, item: null, results: {}, streak: 0, earnedTotal: 0, completed: false,
    perf: null, perfDone: null, scene: [], sceneFirst: false, busy: false, choose: null, cue: null, toy: null,
    rung: 0, rungAt: -99, hintsUsed: 0, idle: 0, moodT: 0, qSay: 0, sSay: 0, remix: null, inset: null, statPoint: 0,
    sheetK: 0, beamX: X.mic, beamOn: 0, wavesT: 0,
  };
  let run = 0, alive = true;

  // While the thought bubbles + verdict pill are up (G.picOn) the speech bubbles would sit behind them, so they wait,
  // hidden, and come back (with a fresh hold) when the pictures clear. Nothing said is lost.
  /** How long a lean balloon stays up (game ms): long enough to read it twice. */
  const balMs = (t) => Math.min(6500, 2600 + String(t || '').length * 55);
  function say(text, mood, hold) {
    if (LEAN) {
      // lean: one voice at a time (S.voice); the balloon's tail points left at Quill on the stage
      const t = leanLine(text || '', LEAN_SAY);
      if (mood) setMood(mood);
      if (!t) { S.voice.hide('quill'); return; }
      hud.describe(t);
      // (while the listeners' pictures are up the balloon waits hidden, then shows: its time counts from then)
      S.voice.say('quill', { on: () => { qSay.textContent = t; qPin.show(!G.picOn); qb.classList.remove('is-new'); void qb.offsetWidth; qb.classList.add('is-new'); },
        off: () => { qSay.textContent = ''; qPin.show(false); } }, Math.max((hold || 0) * 1000, balMs(t)) + (G.picOn ? 2600 : 0));
      return;
    }
    qSay.textContent = text || '';
    qPin.show(!!text && !G.picOn);
    qb.classList.remove('is-new'); void qb.offsetWidth; qb.classList.add('is-new');
    if (mood) setMood(mood);
    if (text) hud.describe(text);
    const my = ++G.qSay; G.qHold = text && hold ? hold : 0;
    if (G.qHold && !G.picOn) armQHold(my, G.qHold);
  }
  function armQHold(my, hold) { kit.after(hold * 1000, () => { if (G.qSay === my && !G.picOn) { qSay.textContent = ''; qPin.show(false); } }); }
  function setMood(m, hold = 2.6) { quill.setMood(m); G.moodT = hold; }
  /** A line only the default screen shows: in lean the instruction line already says it. */
  function dSay(text, mood, hold) { if (LEAN) { if (mood) setMood(mood); return; } say(text, mood, hold); }
  function staticSay(text, ms = 4000) {
    if (LEAN) {
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) { S.voice.hide('static'); return; }
      S.voice.say('static', { on: () => { sSay.textContent = t; sPin.show(!G.picOn); }, off: () => { sSay.textContent = ''; sPin.show(false); } }, Math.max(ms, balMs(t)) + (G.picOn ? 2600 : 0));
      return;
    }
    sSay.textContent = text || ''; sPin.show(!!text && !G.picOn);
    if (text) { const my = ++G.sSay; kit.after(ms, () => { if (G.sSay === my) { sSay.textContent = ''; sPin.show(false); } }); }
  }
  // The sound words pop low, over the front row: the top half is the prompter, the verdict pill and the thoughts.
  function lowShout(text, o) { S.shout(text, new T.Vector3(0, 2.4, LZ + 0.4), o); }
  // The prompter grows tall on air: slide a speech bubble down until its top clears the prompter's bottom edge.
  function clearPrompter(pinRec, el) {
    if (!pinRec.shown) return;
    let pb = prompt.offsetParent ? prompt.getBoundingClientRect().bottom : 0;
    // (lean: the answer tiles sit under the prompter; the balloon clears them too)
    const box = LEAN && G.chooseWrap && G.chooseWrap.isConnected ? G.chooseWrap.querySelector('.ss-tiles') : null;
    if (box) pb = Math.max(pb, box.getBoundingClientRect().bottom);
    const cur = pinRec.o.offset[1], top = el.getBoundingClientRect().top - cur;
    const need = Math.max(0, Math.round(pb + 24 - top));
    if (Math.abs(need - cur) > 1) pinRec.o.offset = [0, need];
  }
  S.onFrame(() => clearPrompter(qPin, qb));
  // Lean: Quill's balloon sits on her left when the stage is wide; on a narrow stage there is no room there, so it
  // moves to her right (the tail flips with it). Either way her face, Wren's and the mic stay clear.
  if (LEAN) {
    const QL = new T.Vector3(X.quill - 1.5, STAGE_Y + 4.6, -2.4), QR = new T.Vector3(X.quill + 1.7, STAGE_Y + 4.6, -2.4);
    S.onFrame(() => {
      const right = S.view.clientWidth < 1100;
      if (right === qb.classList.contains('is-r')) return;
      qb.classList.toggle('is-r', right);
      qPin.retarget(right ? QR : QL); qPin.o.anchor = right ? 'left' : 'right';
    });
  }
  function picsOn(on) {
    if (LEAN) {
      // lean: the balloon in play waits hidden while the pictures are up, then comes back (one voice at a time)
      G.picOn = on;
      qPin.show(!on && !!qSay.textContent); sPin.show(!on && !!sSay.textContent);
      return;
    }
    G.picOn = on;
    if (on) { qPin.show(false); sPin.show(false); return; }
    if (qSay.textContent) { qPin.show(true); if (G.qHold) armQHold(G.qSay, G.qHold); }
    if (sSay.textContent) sPin.show(true);
  }
  function scanKeys() {
    if (G.choose) return ['d', 's'];
    if (G.phase === 'perform') return [...SOUND_KEYS, 'd'];
    if (G.phase === 'remix') return [...SOUND_KEYS, 'd', 's'];
    if (G.phase === 'cue' || G.phase === 'toy') { const off = G.cue && G.cue.off; return SOUND_KEYS.filter((k) => !(off && off.includes(k))); }
    return null;
  }

  // ── lean (?ui=lean, docs/design/11 + 12): the instruction line, the prompter only when it has a line, the key bar ──
  /** The one instruction line: the goal right now. read() is its speaker icon (default: read the line itself). */
  function ask(text, read) {
    if (!LEAN) return;
    const t = text || '';
    S.instruct(t, { read: read || (() => { try { sfx.say(t); } catch (_) { /* no speech */ } }) });
  }
  /** Lean: the prompter shows only while it holds a script line (not over the toy, the cards, or a question it would repeat). */
  function showPrompt(on) { if (LEAN) prompt.hidden = !on; }
  /** Lean: keycap + one word; `hide` takes a key off the bar (it does nothing right now). */
  function leanKey(key, label, { off = false, hide = false } = {}) {
    const b = railBtn(key); if (!b) return;
    if (b.hidden !== hide) b.hidden = hide;
    const l = b.querySelector('.s25-tool__label');
    if (label && l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    if (b.classList.contains('is-off') !== !!off) S.rail.off(key, !!off);
  }
  const remixReady = () => !!G.remix && G.remix.line + 1 >= 6 && G.remix.earned >= 2;
  function leanRail() {
    const card = S.cardOpen || (kit.cards && kit.cards.open) || G.phase === 'card' || G.phase === 'done';
    if (card) {
      // under a card only its own key does something: SPACE wears the card's word, the rest leave the bar
      for (const k of SOUND_KEYS) if (k !== 'space') leanKey(k, '', { hide: true });
      leanKey('space', G.cardLabel || 'GO', { hide: !G.cardLabel });
      leanKey('d', '', { hide: true }); leanKey('s', '', { hide: true });
      S.hintKey(false);
      return;
    }
    const sounds = !G.choose && ['toy', 'cue', 'perform', 'remix'].includes(G.phase);
    const off = (G.cue && G.cue.off) || [];
    for (const k of SOUND_KEYS) leanKey(k, RAIL_LABEL[k], { hide: !sounds, off: sounds && off.includes(k) });
    leanKey('d', 'NEXT', { hide: !(G.choose || G.phase === 'perform' || G.phase === 'remix') });
    leanKey('s', G.choose ? 'PICK' : 'WRAP', { hide: !(G.choose || G.phase === 'remix'), off: !G.choose && !remixReady() });
    const observe = G.choose && G.chooseO && (G.chooseO.observe || G.chooseO.noHint);
    // (on air the bar is full: F still works, the idle hint still comes, but the F key leaves the bar)
    S.hintKey(!isRemix && !observe && (G.phase === 'toy' || G.phase === 'cue' || !!G.choose));
  }
  function leanScan() {
    return ['left', 'up', 'down', 'right', 'space', 'click', 's', 'd'].filter((k) => { const b = railBtn(k); return b && !b.hidden && !b.classList.contains('is-off'); });
  }
  /** Every stage card goes through here: in lean the line and the balloons clear, and the bar shows the card's key. */
  async function card(o) {
    const pk = (o.keys || []).find((k) => k.primary);
    G.cardLabel = (pk && pk.label) || 'GO';
    if (LEAN) { S.instruct(''); S.voice.clear(); showPrompt(false); }
    const r = await S.card(o);
    G.cardLabel = null;
    return r;
  }
  /** Lean: the answer tiles sit right under the prompter (or at the top when it is hidden): one fixed place. */
  function placeTiles() {
    if (!LEAN || !G.chooseWrap) return;
    const v = S.view.getBoundingClientRect(); if (!v.height) return;
    const top = prompt.hidden ? 20 : Math.round(prompt.getBoundingClientRect().bottom - v.top + 22);
    G.chooseWrap.style.setProperty('--ss-top', `${top}px`);
  }
  const capEl = LEAN && kit.el ? kit.el.querySelector('.mmk-caption') : null;
  if (capEl) kit.el.classList.add('sst-on');
  /** Lean: the caption pill waits at the right, just under the prompter (or under the line when the prompter is away). */
  function placeCaption() {
    if (!capEl) return;
    const r0 = kit.el.getBoundingClientRect(), v = S.view.getBoundingClientRect();
    const y = prompt.hidden ? v.top + 14 : prompt.getBoundingClientRect().bottom + 12;
    const top = `${Math.round(y - r0.top)}px`;
    if (capEl.style.top !== top) capEl.style.top = top;
  }
  if (LEAN) S.onFrame(() => { leanRail(); placeTiles(); placeCaption(); });

  // ── sounds: made from the synth, each with a caption (the loudest thing in the room should be the children) ──
  // These six ARE the lesson: radio-play effects a listener can picture with eyes closed. Own recipes on the engine's
  // world bus (docs/design/09 §3: a bright transient + a body, mostly above 250 Hz so a laptop speaker carries them).
  const V = gameVoices(sfx);
  const E = sfx.engine;
  const SOUND = {
    /** the foil thunder sheet: a crack, its tearing tail, the roll, and the sheet still shivering */
    thunder: ({ N, T }) => {
      N({ d: 0.04, g: 0.34, filt: { type: 'hp', f: 1400 } });
      N({ color: 'pink', a: 0.004, d: 0.3, g: 0.34, filt: { type: 'bp', f: 2000, f1: 520, ft: 0.3, q: 0.8 } });
      N({ color: 'brown', a: 0.06, h: 0.25, d: 1.3, g: 0.55, filt: { type: 'lp', f: 950, f1: 240, ft: 1.3 } });
      N({ color: 'pink', a: 0.05, d: 0.6, g: 0.2, at: 0.34, filt: { type: 'bp', f: 560, f1: 300, ft: 0.6, q: 1 } });
      N({ color: 'pink', a: 0.08, d: 0.7, g: 0.14, at: 0.72, filt: { type: 'bp', f: 420, f1: 260, ft: 0.7, q: 1 } });
      T({ type: 'triangle', f: 92, f1: 58, pt: 1.0, a: 0.04, d: 1.1, g: 0.1, am: { rate: 13, depth: 0.7 } });
    },
    /** something drops into the harbor: the plop, the splash, the slosh, then drops falling back */
    splash: ({ N, T, r }) => {
      T({ f: 640, f1: 190, pt: 0.05, a: 0.001, d: 0.06, g: 0.2 });
      N({ a: 0.004, d: 0.32, g: 0.3, filt: { type: 'bp', f: 2600, f1: 900, ft: 0.3, q: 0.9 } });
      N({ color: 'pink', a: 0.03, d: 0.3, g: 0.14, at: 0.07, filt: { type: 'lp', f: 1300 } });
      for (let k = 0; k < 4; k++) { const f = 1100 + r() * 1100; T({ f, f1: f * 1.6, pt: 0.03, a: 0.001, d: 0.05, g: 0.06, at: 0.16 + k * 0.09 + r() * 0.04 }); }
    },
    /** a boot in mud: a wet suck, a slurp, the pop of letting go (twice) */
    squelch: ({ N, T }) => {
      for (const [at, v] of [[0, 1], [0.26, 0.8]]) {
        T({ type: 'sawtooth', f: 150, f1: 95, pt: 0.17, a: 0.01, d: 0.18, g: 0.13 * v, at, filt: { type: 'bp', f: 520, f1: 1500, ft: 0.15, q: 4 } });
        N({ color: 'pink', a: 0.01, d: 0.15, g: 0.26 * v, at, filt: { type: 'bp', f: 800, f1: 2100, ft: 0.14, q: 3 } });
        T({ f: 320, f1: 760, pt: 0.03, a: 0.001, d: 0.04, g: 0.09 * v, at: at + 0.16 });
      }
    },
    /** boots on the theater's boards: heel, then toe, four steps, left a little lighter than right */
    footsteps: ({ N, T }) => {
      for (let k = 0; k < 4; k++) {
        const at = k * 0.27, v = k % 2 ? 1 : 0.85, p = k % 2 ? 1 : 1.07;
        T({ type: 'triangle', f: 190 * p, f1: 128 * p, pt: 0.04, a: 0.001, d: 0.06, g: 0.26 * v, at });
        N({ d: 0.045, g: 0.3 * v, at, filt: { type: 'bp', f: 950 * p, q: 1.5 } });
        N({ d: 0.02, g: 0.12 * v, at: at + 0.065, filt: { type: 'bp', f: 1800 * p, q: 1.6 } });
      }
    },
    /** a door on an old hinge: stick-slip creak rising, a pause, then falling */
    creak: ({ T }) => {
      T({ type: 'sawtooth', f: 170, f1: 250, pt: 0.45, a: 0.03, h: 0.3, d: 0.16, g: 0.16, filt: { type: 'bp', f: 1150, q: 7 }, am: { rate: 32, depth: 0.9 }, vib: { rate: 3, cents: 70 } });
      T({ type: 'sawtooth', f: 340, f1: 500, pt: 0.45, a: 0.03, h: 0.3, d: 0.16, g: 0.05, filt: { type: 'bp', f: 2300, q: 9 }, am: { rate: 32, depth: 0.9 } });
      T({ type: 'sawtooth', f: 250, f1: 150, pt: 0.4, a: 0.02, h: 0.24, d: 0.2, g: 0.14, at: 0.56, filt: { type: 'bp', f: 980, q: 7 }, am: { rate: 21, depth: 0.9 }, vib: { rate: 2.5, cents: 60 } });
    },
    /** a spoon on a pot: the strike, then the pot's bright, beating, inharmonic ring */
    clang: ({ N, T }) => {
      N({ d: 0.012, g: 0.3, filt: { type: 'hp', f: 3200 } });
      const f = 523;
      for (const [m, d, g] of [[1, 1.1, 0.16], [1.006, 1.0, 0.1], [2.32, 0.6, 0.09], [3.86, 0.35, 0.06], [5.21, 0.16, 0.04]]) T({ f: f * m, a: 0.001, d, g });
      T({ type: 'triangle', f: 330, f1: 260, pt: 0.03, a: 0.001, d: 0.05, g: 0.1 });
    },
  };
  const SOUND_REV = { thunder: 0.3, splash: 0.2, squelch: 0.08, footsteps: 0.25, creak: 0.2, clang: 0.35 };
  const SOUND_GAIN = { thunder: 0.9, splash: 1.45, squelch: 4.6, footsteps: 1.25, creak: 9, clang: 0.85 };   // each about -12 dBFS at its peak
  function playSound(id, big = 1) {
    const fn = SOUND[id];
    if (fn) V.play('world', fn, { gain: (SOUND_GAIN[id] || 1) * big, rev: SOUND_REV[id] || 0.2, len: 4 });
    hud.caption(caps[id] || id, 1300);
  }
  function crackle() { sfx.play('staticZap'); hud.caption(caps.static, 900); }
  function giggle() { sfx.play('staticGiggle'); hud.caption(caps.giggle, 1100); }
  /** The little theater claps: a dozen hands, loosely together, swelling and fading. */
  function applause(g = 1) {
    V.play('world', ({ N, r }) => {
      for (let k = 0; k < 14; k++) { const at = k * 0.075 + r() * 0.05, v = Math.sin(Math.PI * (k + 1) / 15); N({ d: 0.018, g: 0.26 * v, at, filt: { type: 'bp', f: 1100 + r() * 900, q: 1.2 } }); }
      N({ color: 'pink', a: 0.3, h: 0.3, d: 0.5, g: 0.05, filt: { type: 'bp', f: 1600, q: 0.6 } });
    }, { gain: 2.4 * g, rev: 0.3 });
    hud.caption(caps.applause, 1500);
  }
  function rollTick(i = 0) { sfx.play('menuMove', { i }); }
  /** "Everyone pictured it": one rising plink as each listener's picture pops up, all on the music's scale. */
  function bubblePlink(k, ok) {
    const m = E && E.pen ? E.pen(ok ? 5 + k : [7, 4, 8, 3, 6, 5][k % 6]) : 72 + k * 2;
    const f = 440 * Math.pow(2, (m - 69) / 12);
    V.play('feedback', ({ T }) => {
      T({ f, a: 0.001, d: ok ? 0.32 : 0.2, g: 0.13, vib: ok ? undefined : { rate: 9, cents: 35 } });
      T({ f: f * 4, a: 0, d: 0.04, g: 0.04 });
      if (ok) T({ f: f * 2.76, a: 0.001, d: 0.12, g: 0.025 });
    }, { gain: ok ? 1 : 0.7 });
  }
  /** 6 of 6: the six plinks land on a warm chord (do sol do′ mi′), mallets and a glock on top. */
  function allSix() {
    const pen = (n) => (E && E.pen ? E.pen(n) : 72 + n * 2);
    V.play('feedback', ({ T, N }) => {
      N({ d: 0.01, g: 0.1, filt: { type: 'hp', f: 2500 } });
      [pen(0), pen(3), pen(5), pen(7)].forEach((m, i) => { const f = 440 * Math.pow(2, (m - 69) / 12); T({ f, a: 0.002, d: 0.9, g: 0.1, at: i * 0.018 }); T({ f: f * 2.76, a: 0.001, d: 0.3, g: 0.02, at: i * 0.018 }); });
      const top = 440 * Math.pow(2, (pen(10) - 69) / 12); T({ f: top, a: 0.001, d: 1.0, g: 0.06, at: 0.08 });
    }, { rev: 0.35 });
  }
  // Reading mode (the music's bed only, low) while the prompter, a question or the show is up.
  let readHeld = false;
  function readingHold(on) {
    on = !!on && alive;
    if (on === readHeld || !E || !E.music) return;
    readHeld = on; try { E.music.reading(on); } catch (_) { /* no music */ }
  }

  // ── the prop that makes each sound jumps when its pad is pressed ──
  function propJuice(id, big) {
    const p = PROP[id]; if (!p) return;
    if (id === 'thunder') { G.sheetK = big ? 1.6 : 0.8; return; }
    const st = { k: 0 };
    kit.tween(st, { k: 1 }, 380, 'linear');
    const off = S.onFrame(() => { const s = 1 + Math.sin(Math.PI * st.k) * (RM() ? 0.1 : 0.45); p.scale.set(s, 2 - s, s); if (st.k >= 1) { p.scale.set(1, 1, 1); off(); } });
    if (id === 'splash' && !RM()) S.burst(new T.Vector3(X.table - 1.9, STAGE_Y + 3.0, -4.2), { count: 10, up: 4, speed: 2, size: 0.5, colors: ['#35dc8a', '#ffffff'] });
  }

  // ── the listeners' thought bubbles: the whole lesson in one picture row ──
  function pictures(id, ok, o = {}) {
    G.picN = (G.picN || 0) + 1; const my = G.picN;
    const sil = SILLY[id] || SILLY.creak;
    thinks.forEach((th, k) => {
      const pic = o.pic ? o.pic : ok ? RIGHT_PIC[id] : sil[k % sil.length];
      kit.after(RM() ? k * 20 : k * 70, () => {     // with less motion the bubbles appear at once, the plinks still walk up
        if (my !== G.picN) return;
        if (ok && !o.pic && !o.quiet) bubblePlink(k, true);   // silly pictures stay quiet: the sound and Static's giggle carry the joke
        th.el.className = 'ss-think ' + (ok ? 'is-ok' : 'is-silly');
        th.el.style.setProperty('--rot', ok || RM() ? '0deg' : `${(k % 2 ? 1 : -1) * (5 + k)}deg`);
        th.el.innerHTML = (PIC[pic] || PIC.huh) + (ok ? '' : '<span class="ss-q">?</span>');
        th.p.show(true);
        const c = crowd[k];
        if (ok) { c.vy = RM() ? 0 : 5.5; c.smile = 1; } else { c.wob = 1; c.look = k % 2 ? 1 : -1; }
      });
    });
    const pad = PAD[id] || {};
    verdict.className = 'ss-verdict ' + (ok ? 'is-ok' : 'is-silly') + (ok && !o.pic ? ' is-all' : '');
    if (ok && !o.pic && !o.quiet) kit.after(RM() ? 140 : 450, () => { if (my === G.picN) allSix(); });
    verdict.innerHTML = o.verdict || (ok ? `<b>${NL} OF ${NL}</b>pictured ${esc(pad.picture || 'it')}` : `<b>${NL} LISTENERS,</b>${NL} different pictures!`);
    verdictPin.show(!LEAN); picsOn(true);   // lean: the six pictures say it; no pill under the prompter
    kit.after(o.hold || 2600, () => { if (my !== G.picN) return; thinks.forEach((th) => th.p.show(false)); verdictPin.show(false); picsOn(false); for (const c of crowd) { c.wob = 0; c.look = 0; c.smile = 0; } });
  }

  // ── prompter rendering ──
  const shapesOn = () => forceShapes || G.li < 2 || isRemix;
  function head(html, onAir) { tagEl.innerHTML = html || ''; onAirEl.classList.toggle('is-on', !!onAir); }
  function hiSay(say, span) {
    if (!span) return esc(say);
    return esc(say.slice(0, span[0])) + `<mark class="ss-hi">${esc(say.slice(span[0], span[1]))}</mark>` + esc(say.slice(span[1]));
  }
  /** One script line → HTML. ln: { who, dir, say, kind, gap, cast, setting } (parsed or script object). */
  function lineHtml(ln, o = {}) {
    if (!ln) return '';
    if (ln.gap) return esc(ln.say || 'Your scene goes here.');
    const kind = ln.kind || (ln.cast ? 'cast' : ln.setting ? 'setting' : ln.who ? 'dialogue' : ln.dir && !ln.say ? 'direction' : 'prose');
    if (kind === 'cast') return `<span class="ss-set">CAST</span><span class="ss-cast">${(ln.cast || []).map((c) => `<i style="--wc:${WHO_COL[c.split(',')[0].trim().toUpperCase()] || '#fff'}">${esc(c)}</i>`).join('')}</span>`;
    if (kind === 'setting') return `<span class="ss-set">SETTING</span>${esc(ln.setting || ln.say)}`;
    if (kind === 'direction') return `<span class="ss-dir">(${esc(ln.dir)})</span>`;
    const body = o.blank ? esc(ln.say).replace('___', `<span class="ss-blank${o.blankWord ? ' is-filled' : ''}">${esc(o.blankWord || '')}</span>`) : hiSay(ln.say, o.span);
    if (kind === 'prose') return `<span class="ss-say">${body}</span>`;
    const who = String(ln.who || '').toUpperCase();
    return `<span class="ss-who" style="--wc:${WHO_COL[who] || '#fff'}">${esc(who)}${shapesOn() ? '' : ':'}</span>${ln.dir ? `<span class="ss-dir">(${esc(ln.dir)})</span>` : ''}<span class="ss-say">${body}</span>`;
  }
  /** Show one line, lit, in the prompter (cards, cues). */
  function showOne(ln, o = {}) {
    showPrompt(true);
    prompt.classList.toggle('ss-shapes', shapesOn());
    bodyEl.innerHTML = `<div class="ss-ln is-lit${ln && ln.gap ? ' ss-gap' : ''}">${lineHtml(ln, o)}</div>`;
    const el = bodyEl.firstChild; if (!RM()) { el.classList.remove('is-pop'); void el.offsetWidth; el.classList.add('is-pop'); }
  }
  function setFoot(html) { footEl.innerHTML = LEAN ? '' : html || ''; }   // lean: the key bar under the game says the keys
  const keyHtml = (k, label) => `<span><span class="s25-key">${S.keycap(k)}</span>${esc(label)}</span>`;
  function shakeLit() { const el = bodyEl.querySelector('.is-lit'); if (el && !RM()) { el.classList.remove('is-shake'); void el.offsetWidth; el.classList.add('is-shake'); } }
  function highlightLit(span) {
    const el = bodyEl.querySelector('.is-lit .ss-say'); if (!el || !span) return;
    const say = el.textContent; el.innerHTML = hiSay(say, span);
  }
  function hearLine() {
    const ln = G.perf ? G.perf.lines[G.perf.lit] : G.item && G.item.lineObj;
    if (!ln || !ln.say || ln.gap) { sfx.play('bump'); return; }
    // Read aloud reads only what is SAID: the direction is skipped, just like an actor would.
    try { sfx.say(ln.say, { rate: 0.85 }); } catch (_) { /* no speech here */ }
    hud.caption(`read aloud: "${ln.say}"`, 2200);
    const el = bodyEl.querySelector('.is-lit .ss-say'); if (el && !RM()) el.animate && el.animate([{ transform: 'scale(1.04)' }, { transform: 'none' }], { duration: 400 });
  }

  // ── flow ──
  function start() {
    const my = ++run;
    hud.level(0, 0);
    S.hud.set('sounds', 0);
    if (isRemix) return remixStart(my);
    G.li = Math.min(levels.length - 1, Math.max(0, (ctx.level || 1) - 1));
    levelStart(my, G.li === 0);
  }
  const levelName = (li) => { const q = ctx.quest && ctx.quest.play && ctx.quest.play.levels && ctx.quest.play.levels[li]; return (q && q.name) || levels[li].name || `Level ${li + 1}`; };

  async function levelStart(my, toyFirst) {
    const lv = levels[G.li];
    hud.level(G.li + 1, levels.length);
    hud.title(`${qTitle} · ${levelName(G.li)}`);
    G.ii = 0; G.results[G.li] = { first: 0, total: 0 };
    hideHelp(); say('', null); showPrompt(false);
    S.hud.set('line', null);
    // Toy first: level 1 opens straight on the sound board, the card comes after the jam.
    if (!(toyFirst && lv.items[0] && lv.items[0].type === 'toy')) {
      G.phase = 'card';
      head(`<b>LEVEL ${G.li + 1}</b>${esc(levelName(G.li))}`);
      bodyEl.innerHTML = `<div class="ss-toy"><div class="ss-toy__t">${esc(levelName(G.li).toUpperCase())}</div></div>`; setFoot('');
      await card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: levelName(G.li), lines: [lv.newIdea || ''], keys: [{ key: 'space', label: 'PLAY', primary: true }] });
      if (my !== run) return;
      if (lv.items[0] && lv.items[0].type === 'toy') G.ii = 1;
    }
    nextItem(my);
  }
  async function nextItem(my) {
    const lv = levels[G.li];
    if (G.ii >= lv.items.length) return levelDone(my);
    const it = lv.items[G.ii];
    G.item = it; G.rung = 0; G.rungAt = -99; G.idle = 0; G.busy = false; G.cue = null;
    for (const k of SOUND_KEYS) S.rail.off(k, false);
    hideHelp();
    let res = { firstTry: true };
    const fn = ITEM[it.type];
    if (!fn) { G.ii++; return nextItem(my); }
    res = await fn(my, it);
    if (my !== run || !res) return;
    if (it.scored !== false && it.type !== 'perform' && it.type !== 'toy') {
      const R = G.results[G.li]; R.total++; if (res.firstTry) R.first++;
      G.streak = res.firstTry ? G.streak + 1 : 0;
      if (!LEAN) { S.hud.set('streak', G.streak >= 2 ? 'x' + G.streak : null); if (G.streak >= 2) S.hud.flash('streak'); }
    }
    G.ii++;
    nextItem(my);
  }
  async function itemAfter(my, text, ms = 2200) {
    if (!text) return;
    say(text, 'proud');
    await kit.after(ms);
  }

  // ── item: TOY (level 1 opens here) ──
  const ITEM = {};
  ITEM.toy = async (my, it) => {
    G.phase = 'toy'; G.toy = { t: 0, n: 0, ids: new Set(), done: false };
    head('<b>SOUND CHECK</b>The sound board is live', false);
    showPrompt(false); ask(GOAL.toy);     // lean: no prompter over the toy; the line says the goal
    bodyEl.innerHTML = `<div class="ss-toy"><div class="ss-toy__t">SOUND CHECK!</div><div class="ss-toy__say">Six real sounds. Touch any one and watch the listeners.</div></div>`;
    setFoot(`<span class="ss-keys">${SOUND_KEYS.map((k) => keyHtml(k, PAD_KEY[k].label)).join('')}</span>`);
    for (const k of SOUND_KEYS) S.rail.glow(k, true);
    dSay(it.prompt || 'Six real sounds! Touch any one.', 'happy');
    await waitFor(() => (G.toy && G.toy.done) || my !== run);
    for (const k of SOUND_KEYS) S.rail.glow(k, false);
    if (my !== run) return null;
    if (LEAN) {
      // lean: no extra card after the jam; Quill says the point over the stage, then the level card
      G.phase = 'after'; ask('');
      say(it.after || 'Every sound makes a picture. But which picture? The words decide.', 'proud');
      await kit.after(3200);
      if (my !== run) return null;
      G.phase = 'card';
      // (the teacher's wiring note stays, as one short small line: this card comes before D and S are first needed)
      await card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: levelName(G.li), lines: [levels[G.li].newIdea || '', { text: 'Teacher: wire D, S, A and W on the board\'s back.', small: true }], keys: [{ key: 'space', label: 'PLAY', primary: true }] });
      return my === run ? { firstTry: true } : null;
    }
    G.phase = 'card';
    await S.card({ kind: 'toyEnd', kicker: S.lean ? null : 'THE LITTLE THEATER', title: 'Same sound, different pictures!', lines: [it.after || 'Every sound makes a picture. But which picture? The words decide.', { text: 'A sound only works when the words set it up.', small: true }], keys: [{ key: 'space', label: "LET'S GO", primary: true }] });
    if (my !== run) return null;
    G.phase = 'card';
    // the first card before D / S are needed carries the teacher's back-header note (no change to play)
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: levelName(G.li), lines: [levels[G.li].newIdea || '', { text: meta.setup, small: true }], keys: [{ key: 'space', label: 'PLAY', primary: true }] });
    return my === run ? { firstTry: true } : null;
  };
  function toyPad(id) {
    const T0 = G.toy; T0.n++; T0.ids.add(id);
    playSound(id); propJuice(id, true); pictures(id, false, { hold: 1800 });
    lowShout(SHOUT[id], { color: BANANA, size: 44 });
    stat.hop(0.5);
    if (T0.n === 3) say('Hear that? Each listener pictures something different. Nobody agrees!', 'surprised', 0);
    if (T0.ids.size === 6 && !T0.all) { T0.all = true; lowShout('ALL SIX!', { color: '#8be12a', size: 48 }); applause(); }
  }

  // ── item: CUE (play the sound the words set up) ──
  ITEM.cue = async (my, it) => {
    const p = parseLine(it.line);
    const lineObj = Object.assign(p.kind === 'prose' ? { kind: 'prose', say: it.line } : p, { sets: it.answer, setup: it.setup || guessSetup(p.say || it.line, it.answer) });
    G.item.lineObj = lineObj;
    head(`<b>CUE ${G.ii}</b>Read it. Then play it.`);
    showOne(lineObj);
    setFoot(`<span class="ss-keys">${keyHtml('w', 'HEAR IT')}</span><span>Which sound do the words set up?</span>`);
    dSay(it.prompt || 'Read it out loud. Then play the sound the words set up.', 'happy');
    ask(GOAL.cue, hearLine);
    const r = await waitCue(my, it.answer, { guided: !!it.guided, line: lineObj });
    if (!r) return null;
    await itemAfter(my, it.after);
    return my === run ? r : null;
  };
  /** Wait for the right pad. A wrong one is funny (silly pictures), never a fail. */
  function waitCue(my, answer, o = {}) {
    return new Promise((resolve) => {
      G.phase = 'cue';
      G.cue = { answer, guided: !!o.guided, line: o.line, wrong: 0, off: null, resolve: (v) => { G.cue = null; resolve(v); } };
      if (o.guided) S.rail.glow(PAD[answer].key, true);
      const stop = kit.every(200, () => { if (my !== run || !alive) { stop(); resolve(null); } else if (!G.cue) stop(); });
    });
  }
  function cuePad(id) {
    const Q = G.cue; if (!Q || G.busy) return;
    G.idle = 0;
    if (id === Q.answer) {
      S.rail.glow(PAD[Q.answer].key, false);
      for (const k of SOUND_KEYS) S.rail.off(k, false);
      const ln = Q.line;
      earnedFx(id, ln, setupSpan(ln && ln.say, ln && ln.setup));
      G.busy = true;
      kit.after(900, () => { G.busy = false; Q.resolve({ firstTry: Q.wrong === 0 }); });
      return;
    }
    Q.wrong++;
    G.streak = 0; S.hud.set('streak', null);
    unearnedFx(id);
    if (Q.guided) S.notYet(PAD[id].key, { right: PAD[Q.answer].key, shout: false });
    if (Q.wrong >= 2 && G.rung < 1) { G.rung = 1; G.rungAt = kit.time; staticPoint(); }
  }
  function earnedFx(id, ln, span) {
    playSound(id, 1.1); propJuice(id, true);
    kit.after(380, () => pictures(id, true));       // the sound first, then the six pictures and their payoff
    if (span) highlightLit(span);
    G.earnedTotal++; S.hud.set('sounds', G.earnedTotal); S.hud.flash('sounds');
    lowShout(SHOUT[id], { color: BANANA, size: 48 });
    S.hitPause(80); S.bump(4);
    S.burst(new T.Vector3(-8, 11, -3), { count: 20, up: 7 }); S.burst(new T.Vector3(8, 11, -3), { count: 20, up: 7 });
    setMood('proud'); quill.hop(0.8); wren.hop(0.5);
    const setup = ln && (ln.setup || (span && ln.say.slice(span[0], span[1])));
    // (lean: a cue's own `after` line comes right after this, so it alone speaks: one balloon, not two)
    if (!(LEAN && G.item && G.item.type === 'cue' && G.item.after)) say(setup ? fill(lines.earned, { setup }) : 'Earned! The words made the picture.', 'proud', G.perf ? 3.5 : 0);
  }
  function unearnedFx(id) {
    playSound(id, 0.75); propJuice(id, false);
    pictures(id, false);
    shakeLit();
    S.bump(2);
    kit.after(250, () => giggle());
    if (id === 'thunder') kit.after(400, () => { hud.caption(caps.umbrella, 1100); sfx.play('pop', { size: 0.7 }); });
    // (lean: Static's giggle and hop carry the joke; Quill's question is the one balloon)
    stat.setMood('proud'); stat.hop(0.8); if (!LEAN) staticSay({ thunder: 'Hee hee! An umbrella?', clang: 'Hee hee! A gong?', creak: 'Hee hee! A cat?', splash: 'Hee hee! A duck?', squelch: 'Hee hee! A frog?', footsteps: 'Hee hee! A cat?' }[id] || 'Hee hee! A duck?', 1600);
    kit.after(1500, () => stat.setMood('happy'));
    say(lines.unearned, 'puzzled', G.perf ? 4 : 0);
    if (!LEAN) lowShout('???', { color: '#ff6a13', size: 44 });
  }

  // ── item: QUIET (nothing is set up: silence is earned too) ──
  ITEM.quiet = async (my, it) => {
    const lineObj = { kind: 'prose', say: it.line };
    G.item.lineObj = lineObj;
    head(`<b>CUE ${G.ii}</b>Listen to the words`);
    showOne(lineObj); setFoot('');
    dSay('Read it out loud. Close your eyes. What would you hear?', 'happy');
    const r = await askUntil(my, { kicker: 'LISTEN', line: it.line, ask: it.ask, choices: it.choices, answer: it.answer, note: () => 'Read it again. Is there a sound in those words? A door, a splash, a step?' });
    if (!r) return null;
    pictures('creak', true, { pic: 'huh', verdict: '<b>SHHH.</b>No sound, no picture. Silence earned.', hold: 2000 });
    for (const c of crowd) c.smile = 1;
    if (!LEAN) { say(lines.quietRight, 'proud'); await kit.after(1600); }   // lean: the item's after line says it
    await itemAfter(my, it.after);
    return my === run ? r : null;
  };

  // ── item: PART (say it, do it, or who/where?) ──
  ITEM.part = async (my, it) => {
    const p = parseLine(it.line);
    G.item.lineObj = p;
    head(`<b>SCRIPT PART</b>Say it or do it?`);
    showOne(p); setFoot('');
    dSay('Look at the shape of the words. Then decide.', 'happy');
    const r = await askUntil(my, { kicker: 'SAY IT OR DO IT?', lineHtml: lineHtml(p), ask: it.ask, choices: it.choices, answer: it.answer, note: () => lines.partWrong });
    if (!r) return null;
    const part = partOf(p);
    if (part === 'do') { wren.squash(0.3); wren.hop(0.6); if (/flashlight/.test(p.dir || '')) { G.beamOn = 1.5; G.beamX = X.wren; } }
    else if (part === 'say') { G.beamX = SPEAKER_X[p.who] != null ? SPEAKER_X[p.who] : X.mic; quill.hop(0.5); }
    sfx.good();
    if (!LEAN) { say(fill(lines.partRight, { part: PART_RIGHT[part] || 'Right' }), 'proud'); await kit.after(1500); }   // lean: the after line alone
    await itemAfter(my, it.after);
    return my === run ? r : null;
  };
  // ── item: OOPS (Static reads a direction on air) ──
  ITEM.oops = async (my, it) => {
    const ln = { who: 'QUILL', dir: 'whispering', say: 'Why are we whispering?' };
    G.item.lineObj = ln;
    head('<b>ON AIR</b>Static reads Quill\'s line', true);
    showOne(ln); setFoot('');
    say('', null); ask(GOAL.oops);
    // Static hops to the mic and reads EVERYTHING, parentheses and all.
    const p = stat.obj.position;
    G.busy = true;
    if (!RM()) { await kit.tween(p, { x: X.mic + 1.2, z: -2.4 }, 450, 'inOut'); }
    if (my !== run) return null;
    stat.hop(0.8); crackle();
    staticSay('"Open parenthesis, whispering, close parenthesis. Why are we whispering?"', 5200);
    if (LEAN) { await kit.after(2800); if (my !== run) return null; }   // lean: read his line first, then the puzzled pictures
    pictures('creak', false, { pic: 'huh', verdict: '<b>HUH?</b>The listeners heard the word "parenthesis"!', hold: 3200 });
    await kit.after(700); giggle(); for (const c of crowd) c.vy = RM() ? 0 : 4;
    await kit.after(2200);
    if (!RM()) await kit.tween(p, { x: X.stat, z: -2.2 }, 450, 'inOut');
    G.busy = false;
    if (my !== run) return null;
    const r = await askUntil(my, { kicker: 'WHAT WENT WRONG?', story: it.story, ask: it.ask, choices: it.choices, answer: it.answer, note: () => lines.partWrong });
    if (!r) return null;
    staticSay('(whispers) Why are we whispering?', 2400); sfx.good();
    await itemAfter(my, it.after);
    return my === run ? r : null;
  };
  // ── item: COMPARE (the same opening as a story and as a script) ──
  ITEM.compare = async (my, it) => {
    head('<b>STORY OR SCRIPT?</b>Same scene, two ways');
    showOne({ kind: 'prose', say: 'A story and a script can tell the same scene.' }); setFoot('');
    const sc = mainScript;
    const sLines = sc.lines.slice(0, 2).filter((l) => !l.gap);
    const body = `<div class="ss-cmp"><div class="is-story"><h4>STORY</h4>${esc(sc.prose || '')}</div><div class="is-script"><h4>SCRIPT</h4><b>CAST:</b> ${esc((sc.cast || []).map((c) => c.split(',')[0]).join(', '))}<br><b>SETTING:</b> ${esc(sc.setting || '')}<br>${sLines.map((l) => `<b>${esc(l.who)}:</b> ${l.dir ? `<span class="ss-dir">(${esc(l.dir)})</span> ` : ''}${esc(l.say)}`).join('<br>')}</div></div>`;
    if (LEAN) { showPrompt(true); bodyEl.innerHTML = body; }   // lean: the two versions are the prompter's page; tiles under it
    const r = await askUntil(my, { kicker: 'STORY OR SCRIPT?', body: LEAN ? null : body, ask: it.ask, choices: it.choices, answer: it.answer, note: () => 'Look at the script side. What is in it that the story does not have?' });
    if (!r) return null;
    sfx.good();
    await itemAfter(my, it.after, 2600);
    return my === run ? r : null;
  };
  // ── item: EARN (pick the concrete line, then play the sound it earns) ──
  ITEM.earn = async (my, it) => {
    head(`<b>EARN IT</b>${esc(PAD[it.sound].label)}`);
    if (LEAN) showPrompt(false); else showOne({ kind: 'prose', say: '...' });
    setFoot('');
    dSay(`Which words would make a listener picture a ${PAD[it.sound].label.toLowerCase()}?`, 'happy');
    const r = await askUntil(my, { kicker: `EARN THE ${PAD[it.sound].label}`, ask: it.ask, choices: it.choices, answer: it.answer, note: (k) => { pictures(it.sound, false, { pic: 'huh', verdict: '<b>NO PICTURE.</b>Those words don\'t make one.', hold: 1800 }); return lines.earnWrong; } });
    if (!r) return null;
    const p = parseLine(it.choices[it.answer]);
    const lineObj = Object.assign(p, { sets: it.sound, setup: guessSetup(p.say, it.sound) });
    G.item.lineObj = lineObj;
    showOne(lineObj);
    say(it.after || 'Now play it.', 'happy');
    setFoot(`<span class="ss-keys">${keyHtml(PAD[it.sound].key, 'play it!')}</span>`);
    ask(GOAL.play, hearLine);
    const c = await waitCue(my, it.sound, { line: lineObj });
    if (!c) return null;
    await kit.after(1200);
    return my === run ? { firstTry: r.firstTry && c.firstTry } : null;
  };
  // ── item: FIX (one exact word earns the sound) ──
  ITEM.fix = async (my, it) => {
    const base = { kind: 'prose', say: it.line };
    head(`<b>FIX THE LINE</b>${esc(PAD[it.sound].label)}`);
    showOne(base, { blank: true }); setFoot('');
    dSay('One word is missing. Which word makes a picture you can hear?', 'happy');
    const r = await askUntil(my, { kicker: 'ONE EXACT WORD', lineHtml: lineHtml(base, { blank: true }), ask: it.ask, choices: it.choices, answer: it.answer, note: () => lines.earnWrong });
    if (!r) return null;
    const word = it.choices[it.answer];
    showOne(base, { blank: true, blankWord: word });
    await kit.after(700);
    const full = it.line.replace('___', word);
    const lineObj = { kind: 'prose', say: full, sets: it.sound, setup: guessSetup(full, it.sound) };
    G.item.lineObj = lineObj;
    showOne(lineObj);
    say(it.after || 'Now play it.', 'happy');
    setFoot(`<span class="ss-keys">${keyHtml(PAD[it.sound].key, 'play it!')}</span>`);
    ask(GOAL.play, hearLine);
    const c = await waitCue(my, it.sound, { line: lineObj });
    if (!c) return null;
    await kit.after(1200);
    return my === run ? { firstTry: r.firstTry && c.firstTry } : null;
  };
  // ── item: SHOW (dialogue and action that show a feeling) ──
  ITEM.show = async (my, it) => {
    head('<b>SHOW IT</b>Don\'t just name the feeling');
    if (LEAN) showPrompt(false); else showOne({ kind: 'prose', say: it.ask });
    setFoot('');
    dSay('Telling says the feeling. Showing lets you hear it and see it.', 'happy');
    const r = await askUntil(my, { kicker: 'SHOW, DON\'T TELL', ask: it.ask, choices: it.choices, answer: it.answer, script: true, note: () => lines.showWrong });
    if (!r) return null;
    const p = parseLine(it.choices[it.answer]);
    G.item.lineObj = p;
    showOne(p);
    const actor = /WREN/.test(p.who || '') ? wren : quill;
    const scared = /scared|shak|w-w/i.test(it.ask + it.choices[it.answer]);
    actor.setMood(scared ? 'worried' : 'proud'); actor.hop(scared ? 0.3 : 0.9); if (scared) actor.squash(0.4);
    G.beamX = actor === wren ? X.wren : X.quill; G.beamOn = 2.5;
    sfx.good();
    await kit.after(1300);
    await itemAfter(my, it.after);
    actor.setMood('happy');
    return my === run ? r : null;
  };
  // ── item: MARKS (a script line becomes a story sentence) ──
  ITEM.marks = async (my, it) => {
    const p = parseLine(it.line);
    G.item.lineObj = p;
    head('<b>SCRIPT → STORY</b>Where do the marks go?');
    showOne(p); setFoot('');
    dSay('In a story there are no parentheses. Quotation marks hold only the spoken words.', 'happy');
    const r = await askUntil(my, { kicker: 'QUOTATION MARKS', lineHtml: lineHtml(p), ask: it.ask, choices: it.choices, answer: it.answer, quotes: true, note: () => lines.marksWrong });
    if (!r) return null;
    const story = it.choices[it.answer];
    // The marks hug the spoken words: show them big and red, the spoken words in lime.
    const html = esc(story).replace(/&quot;([^&]*?)&quot;/, (m, w) => `<span class="ss-qm">“</span><span class="ss-hug">${w}</span><span class="ss-qm">”</span>`);
    bodyEl.innerHTML = `<div class="ss-ln is-lit"><span class="ss-who">STORY:</span><span class="ss-story">${html}</span></div>`;
    sfx.good(); S.burst(new T.Vector3(0, 12, -3), { count: 24, up: 6 });
    await kit.after(1300);
    await itemAfter(my, it.after, 2600);
    return my === run ? r : null;
  };
  // ── item: COMPOSE (build your scene, one line of each kind) ──
  ITEM.compose = async (my, it) => {
    const slots = ['setting', 'feeling', 'sound', 'direction'];
    const renderSlots = (cur) => {
      showPrompt(true);
      prompt.classList.toggle('ss-shapes', shapesOn());
      bodyEl.innerHTML = `<div class="ss-slots">${slots.map((s, k) => `<span class="ss-slot__k${s === cur ? ' is-cur' : ''}">${s.toUpperCase()}</span><span class="ss-slot__v${G.scene[k] ? ' is-done' : ''}">${G.scene[k] ? lineHtml(parseLine(G.scene[k])) : ''}</span>`).join('')}</div>`;
    };
    head('<b>YOUR SCENE</b>Fill the gap at the end of the script');
    renderSlots(it.slot); setFoot('');
    if (it.slot === 'setting') dSay('The script ends with a gap. Build the scene for it!', 'happy');
    const r = await askUntil(my, { kicker: `SLOT: ${it.slot.toUpperCase()}`, ask: it.ask, choices: it.choices, answer: it.answer, script: true, note: () => fill(lines.composeWrong, { slot: SLOT_NAME[it.slot] || it.slot }) });
    if (!r) return null;
    G.scene[slots.indexOf(it.slot)] = it.choices[it.answer];
    if (it.slot === 'sound') G.sceneSound = it.sound;
    renderSlots(null);
    sfx.good(); S.burst(new T.Vector3(0, 12, -3), { count: 16, up: 5 });
    await kit.after(900);
    return my === run ? r : null;
  };

  // ── item: PERFORM (the show, or your scene) ──
  ITEM.perform = async (my, it) => {
    const yours = it.script === 'yours';
    let L;
    if (yours) {
      const texts = G.scene.filter(Boolean).length === 4 ? G.scene : levels[G.li].items.filter((x) => x.type === 'compose').map((x) => x.choices[x.answer]);
      const snd = G.sceneSound || (levels[G.li].items.find((x) => x.slot === 'sound') || {}).sound || 'clang';
      L = sceneScript(texts, snd);
      try { saveScene(texts, snd); } catch (_) { /* store optional */ }
    } else {
      const sc = C.scripts[it.script] || mainScript;
      L = [{ kind: 'cast', cast: sc.cast || [] }, { kind: 'setting', setting: sc.setting, say: sc.setting }, ...sc.lines.map((l) => Object.assign({}, l))];
    }
    const cues = cuesOf(L);
    G.perf = { lines: L, lit: 0, earned: new Set(), first: new Map(), yours, cues, title: yours ? 'Your scene' : (C.scripts[it.script] || mainScript).title };
    G.phase = 'card';
    // (lean: the key bar says the keys, so the card keeps only the story)
    await card({ kind: 'onAirIntro', kicker: S.lean ? null : (yours ? 'YOUR SCENE' : 'ON AIR'), title: yours ? 'Your scene, on air' : G.perf.title, lines: [it.story || 'Run the prompter, read the parts, play each sound when its words come.', LEAN ? null : { text: 'D: next line · A: line before · W: hear it read. Do the directions, never say them.', small: true }],
      keys: [{ key: 'space', label: 'ON AIR', primary: true }] });
    if (my !== run) return null;
    G.phase = 'perform';
    sfx.play('latchOn'); applause(0.7);
    head(`<b>ON AIR</b>${esc(G.perf.title)}`, true);
    dSay(yours ? 'Your scene! Read each line, earn the sound.' : 'We\'re on air! Recorder, move the light. Builder, play each sound when its words come.', 'happy', 6);
    renderPerf();
    ask(GOAL.perform, hearLine);
    await waitFor(() => !G.perf || G.perf.done || my !== run);
    if (my !== run || !G.perf) return null;
    const P = G.perf;
    G.phase = 'card';
    const firsts = P.cues.filter((c) => P.first.get(c) !== false && P.earned.has(c)).length;
    if (yours) { G.sceneFirst = P.cues.length > 0 && firsts === P.cues.length; }
    else { G.perfDone = { onAir: true, cues: P.cues.length, firsts }; G.results[G.li] = { first: firsts, total: P.cues.length }; }
    head(`<b>OFF AIR</b>${esc(P.title)}`, false);
    applause(); for (const c of crowd) c.vy = RM() ? 0 : 6;
    S.burst(new T.Vector3(0, 12, -3), { count: 50, up: 10, speed: 9 });
    if (it.partner) {
      dSay('Partner, you were listening. Tell the truth!', 'happy');
      const pk = await choose({ kicker: 'PARTNER CHECK', noHint: true, ask: it.partner.ask, choices: it.partner.choices, answer: it.partner.answer || 0 });
      if (my !== run) return null;
      if (pk !== (it.partner.answer || 0)) { say('Thanks for telling! Next time, do the direction and stay quiet.', 'happy'); await kit.after(2200); }
    }
    await itemAfter(my, it.after, 2400);
    G.perf = null;
    return my === run ? { firstTry: firsts === P.cues.length } : null;
  };
  function renderPerf() {
    const P = G.perf; if (!P) return;
    showPrompt(true);
    prompt.classList.toggle('ss-shapes', shapesOn());
    const L = P.lines, k = P.lit;
    const row = (i, cls) => {
      const ln = L[i]; if (!ln) return `<div class="ss-ln is-dim">&nbsp;</div>`;
      const span = P.earned.has(i) ? setupSpan(ln.say, ln.setup) : null;
      return `<div class="ss-ln ${cls}${ln.gap ? ' ss-gap' : ''}">${lineHtml(ln, { span })}</div>`;
    };
    bodyEl.innerHTML = row(k - 1, 'is-dim') + row(k, 'is-lit') + row(k + 1, 'is-dim');
    const dots = P.cues.map((c) => `<span class="ss-cue${P.earned.has(c) ? ' is-on' : ''}${P.earned.has(c) && P.first.get(c) === false ? ' is-late' : ''}">${P.earned.has(c) ? PIC[RIGHT_PIC[L[c].sets]] : ''}</span>`).join('');
    // (lean: the key bar says the keys; the earned-sound dots stay on the prompter as the one readout)
    if (LEAN) footEl.innerHTML = `<span class="ss-cues">${dots}</span>`;
    else setFoot(`<span class="ss-keys">${keyHtml('a', 'BACK')}${keyHtml('d', 'NEXT')}${keyHtml('w', 'HEAR')}</span><span class="ss-cues">${dots}</span>`);
    if (!LEAN) S.hud.set('line', `${k + 1}/${L.length}`);
    const who = String(L[k] && L[k].who || '').toUpperCase();
    G.beamX = SPEAKER_X[who] != null ? SPEAKER_X[who] : X.mic;
    G.beamOn = who ? 99 : 0;
  }
  function perfNext() {
    const P = G.perf; if (!P || G.phase !== 'perform' || G.busy) return;
    G.idle = 0;
    const W = WIN();
    const last = P.lit >= P.lines.length - 1 || (P.lines[P.lit] && P.lines[P.lit].gap);
    // A set-up that is about to scroll out of reach (or the end of the show) with its sound never played: go back.
    const miss = last ? openCues(P.lines, P.lit, P.earned, W)[0] : closingCue(P.lines, P.lit, P.earned, W);
    if (miss != null && miss >= 0) {
      P.first.set(miss, false);
      P.lit = miss; rollTick(miss); renderPerf(); shakeLit();
      say(lines.missed, 'puzzled');
      pictures(P.lines[miss].sets, false, { pic: 'huh', verdict: '<b>SILENCE?</b>The words set up a sound here.', hold: 2000 });
      return;
    }
    if (last) { P.done = true; return; }
    P.lit++;
    rollTick(P.lit); hud.caption(caps.next, 400);
    renderPerf();
    const ln = P.lines[P.lit];
    if (ln && String(ln.who || '').toUpperCase() === 'STATIC') { crackle(); stat.hop(1); staticSay(ln.say, 1600); }
    if (ln && ln.dir && /flashlight/.test(ln.dir)) G.beamOn = 99;
  }
  function perfBack() {
    const P = G.perf; if (!P || G.phase !== 'perform' || G.busy) return;
    if (P.lit <= 0) { sfx.play('bump'); return; }
    P.lit--; sfx.play('menuBack'); renderPerf();
  }
  function perfPad(id) {
    const P = G.perf; if (!P || G.phase !== 'perform' || G.busy) return;
    G.idle = 0;
    const r = judgeCue(P.lines, P.lit, id, P.earned, WIN());
    if (r.kind === 'earned') {
      P.earned.add(r.at);
      if (!P.first.has(r.at)) P.first.set(r.at, true);
      const ln = P.lines[r.at];
      renderPerf();
      if (r.at === P.lit) highlightLit(setupSpan(ln.say, ln.setup));
      earnedFx(id, ln, null);
      if (ln.static) {
        // Static's crackle joins the last thunder: the biggest moment of the show.
        kit.after(250, () => { crackle(); playSound('thunder', 1.3); G.sheetK = 2.2; stat.setMood('proud'); stat.hop(1.6, 500); staticSay('KSSSH!', 1800); S.shout('KRAKOOM!!', new T.Vector3(X.sheet, 9, -6), { color: '#9be7ff', size: 64 }); S.bump(6); });
        kit.after(700, () => say(lines.staticThunder, 'surprised'));
      }
      G.busy = true; kit.after(700, () => { G.busy = false; });
      return;
    }
    for (const c of openCues(P.lines, P.lit, P.earned, WIN())) P.first.set(c, false);
    if (r.kind === 'tooEarly') {
      const next = P.cues.find((c) => c > P.lit && P.lines[c].sets === id);
      if (next != null) P.first.set(next, false);
      playSound(id, 0.6);
      bucketQ.show(true); kit.after(1800, () => bucketQ.show(false));
      BUCKET.scale.set(1.2, 0.8, 1.2); kit.after(200, () => BUCKET.scale.set(1, 1, 1));
      say(lines.tooEarly, 'surprised'); shakeLit(); giggle();
      pictures(id, false, { pic: 'huh', verdict: '<b>NOT YET!</b>Nobody stepped in it yet.', hold: 1800 });
      return;
    }
    unearnedFx(id);
  }
  function saveScene(texts, snd) {
    const key = remixCfg.saveKey || 'radioScene';
    const list = (ctx.store && ctx.store.get(key, [])) || [];
    const arr = Array.isArray(list) ? list : [];
    arr.push({ from: 'level6', lines: texts, sounds: [snd], at: Date.now() });
    ctx.store.set(key, arr.slice(-(remixCfg.maxSaved || 3)));
  }

  // ── the chooser overlay: A / D move, S picks (the RECORDER's laptop keys) ──
  function choose(o) {
    return new Promise((resolve) => {
      const wrap = document.createElement('div'); wrap.className = 'ss-over'; wrap.setAttribute('data-keys-ignore', '');
      let sel = o.start != null ? o.start : 0;
      const tileInner = (txt) => {
        if (o.script) { const p = parseLine(txt); if (p.kind !== 'prose') return `<span>${lineHtml(p)}</span>`; }
        if (o.quotes) return `<span>${esc(txt).replace(/&quot;/g, '<b style="color:#c40e26">"</b>')}</span>`;
        if (/^[A-Z][A-Z' ]+$/.test(txt)) return `<span class="ss-tile__big">${esc(txt)}</span>`;
        const m = /^([A-Z][A-Z' ]*[A-Z])(,?)\s+([^A-Z].*)$/.exec(txt);
        return m ? `<span class="ss-tile__big">${esc(m[1])}</span><span>${esc(m[3])}</span>` : `<span>${esc(txt)}</span>`;
      };
      const ctxHtml = o.body || (o.story ? `<div class="ss-box__story">${esc(o.story)}</div>` : '') + (o.lineHtml || o.line ? `<div class="ss-box__line ss-shapes">${o.lineHtml || esc(o.line)}</div>` : '');
      if (LEAN) {
        // lean: tiles only, right under the prompter; the question is the instruction line, a note is Quill's balloon
        wrap.innerHTML = `<div class="ss-box"><div class="ss-tiles">${o.choices.map((c, k) => `<div class="ss-tile${(o.tried || []).includes(k) ? ' is-tried' : ''}${(o.crossed || []).includes(k) ? ' is-crossed' : ''}" style="--c:${TILE_COL[k % 6]}">${tileInner(c)}</div>`).join('')}</div></div>`;
      } else wrap.innerHTML = `<div class="ss-box">${o.kicker ? `<div class="ss-box__k">${esc(o.kicker)}</div>` : ''}${ctxHtml}
        <p class="ss-box__ask">${esc(o.ask || '')}</p><div class="ss-tiles">${o.choices.map((c, k) => `<div class="ss-tile${(o.tried || []).includes(k) ? ' is-tried' : ''}${(o.crossed || []).includes(k) ? ' is-crossed' : ''}" style="--c:${TILE_COL[k % 6]}">${tileInner(c)}</div>`).join('')}</div>
        <div class="ss-box__note">${esc(o.note || '')}</div>
        <div class="ss-box__keys"><span><span class="s25-key">A</span> <span class="s25-key">D</span> choose</span><span><span class="s25-key">S</span> pick</span><span><span class="s25-key">W</span> hear it</span></div></div>`;
      S.view.appendChild(wrap);
      const tiles = Array.from(wrap.querySelectorAll('.ss-tile'));
      const hearAsk = () => { try { sfx.say(`${o.ask || ''} ${o.choices.map((c, k) => `${k + 1}: ${c}`).join('. ')}`, { rate: 0.9 }); } catch (_) { /* no speech */ } };
      ask(o.lean || o.ask, hearAsk);
      if (LEAN && o.note) say(o.note, 'puzzled');
      const paint = () => tiles.forEach((t, k) => t.classList.toggle('is-sel', k === sel));
      paint();
      tiles.forEach((t, k) => t.addEventListener('click', () => { sel = k; paint(); done(); }));
      const prev = G.phase;
      G.choose = {
        answer: o.answer, get sel() { return sel; }, n: tiles.length, crossed: (o.crossed || []).slice(),
        move(d) { sel = (sel + d + tiles.length) % tiles.length; paint(); sfx.play('menuMove', { i: sel }); },
        pick: () => done(),
        hear() { hearAsk(); hud.caption('read aloud: the question and the choices', 1500); },
        cross() {
          const k = tiles.findIndex((t, i) => i !== o.answer && !t.classList.contains('is-crossed') && !t.classList.contains('is-tried'));
          if (k >= 0) { tiles[k].classList.add('is-crossed'); G.choose.crossed.push(k); if (sel === k) G.choose.move(1); }
        },
      };
      G.chooseO = o;
      function done() {
        if (!G.choose) return;
        G.choose = null;
        G.phase = prev;
        sfx.play('menuSelect');
        const t = tiles[sel]; if (t && !RM()) t.animate([{ transform: 'scale(1.1) rotate(-3deg)' }, { transform: 'none' }], { duration: 240 });
        kit.after(RM() ? 0 : 220, () => { wrap.remove(); resolve(sel); });
      }
      G.chooseWrap = wrap;
      G.phase = 'choose';
      placeTiles();
    });
  }
  /** Ask until the right tile is picked. A wrong pick gets a kind note and the tile dims; it is never a fail. */
  async function askUntil(my, o) {
    const tried = [], crossed = [];
    let note = '', firstTry = true;
    for (;;) {
      const pick = await choose(Object.assign({}, o, { tried, note, crossed, start: 0 }));
      if (my !== run || !alive) return null;
      if (pick === o.answer) { if (firstTry) crowdNod(); return { firstTry }; }
      firstTry = false;
      tried.push(pick);
      G.streak = 0; S.hud.set('streak', null);
      note = typeof o.note === 'function' ? o.note(pick) : o.note || '';
      sfx.miss(); stat.hop(0.6); kit.after(300, giggle);
      for (const c of crowd) c.wob = 0.6;
      kit.after(900, () => { for (const c of crowd) c.wob = 0; });
      if (tried.length >= 2 && G.rung < 1) { G.rung = 1; G.rungAt = kit.time; staticPoint(); }
    }
  }
  function crowdNod() { crowd.forEach((c, k) => kit.after(RM() ? 0 : k * 50, () => { c.vy = RM() ? 0 : 3.5; c.smile = 1; })); kit.after(1400, () => { for (const c of crowd) c.smile = 0; }); }
  const waitFor = async (pred) => { while (alive && !pred()) await kit.after(50); };

  // ── level end, finish ──
  async function levelDone(my) {
    const lv = levels[G.li];
    G.phase = 'card'; hideHelp(); say('', null); showPrompt(false);
    ctx.progress((G.li + 1) / levels.length, `level ${G.li + 1} done`);
    const R = G.results[G.li] || { first: 0, total: 0 };
    const stars = levelStars(R.first, R.total);
    S.burst(new T.Vector3(0, 12, -3), { count: 50, up: 10, speed: 9 }); quill.hop(1.2); wren.hop(0.8);   // the card plays levelClear
    for (const c of crowd) c.vy = RM() ? 0 : 6;
    const isLast = G.li === levels.length - 1;
    const scoreLine = lv.items.some((x) => x.type === 'perform' && x.script !== 'yours')
      ? `Sounds earned on the first press: ${R.first} of ${R.total}.`
      : R.total ? `Right on the first try: ${R.first} of ${R.total}.` : '';
    // lean: the stars and the EARNED / FIRST TRY chips say it; the idea was on the level's first card
    if (LEAN) {
      S.hud.set('first', R.total ? `${R.first}/${R.total}` : null);
      // EARNED only on a level that has sounds to earn
      S.hud.set('sounds', lv.items.some((x) => ['cue', 'earn', 'fix', 'perform'].includes(x.type)) ? G.earnedTotal : null);
    }
    await card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: levelName(G.li), stars: [stars, 3], lines: LEAN ? [] : [lv.newIdea || '', scoreLine ? { text: scoreLine, small: true } : null],
      keys: [{ key: 'space', label: isLast ? 'FINISH' : 'NEXT LEVEL', primary: true }] });
    if (my !== run) return;
    if (G.li + 1 < levels.length) { G.li++; return levelStart(my, false); }
    finish();
  }
  async function finish() {
    const my = run;
    const P = G.perfDone || { onAir: false, cues: 7, firsts: 0 };
    const stars = starsFor({ onAir: P.onAir, cues: P.cues, firsts: P.firsts, sceneFirst: G.sceneFirst });
    G.phase = 'done';
    head('<b>CURTAIN</b>The harbor claps in the dark', false);
    if (LEAN) { showPrompt(false); S.instruct(''); S.voice.clear(); } else showOne({ kind: 'prose', say: C.done || FALLBACK.done });
    setFoot('');
    G.cardLabel = 'PLAY AGAIN';
    S.burst(new T.Vector3(0, 12, -3), { count: 70, up: 11, speed: 10 }); applause();
    for (const c of crowd) c.vy = RM() ? 0 : 7;
    setMood('proud', 10); stat.setMood('proud');
    if (!G.completed) {
      G.completed = true;
      ctx.complete({ stars, score: G.earnedTotal, data: { perf: P, sceneFirst: G.sceneFirst, scene: G.scene.slice() } });
    }
    const starWords = (ctx.quest && ctx.quest.play && ctx.quest.play.starWords) || ['the show went on air', '6 sounds earned first', 'your scene earned its sound'];
    await kit.cards.finish({ stars, score: G.earnedTotal, title: 'That\'s a wrap!', lines: [C.done || FALLBACK.done, stars < 3 ? `Next star: ${starWords[stars] || ''}.` : LEAN ? null : 'The words made the pictures. Every one.'].filter(Boolean) });
    G.cardLabel = null;
    if (my !== run || !alive) return;
    G.li = 0; G.results = {}; G.streak = 0; G.scene = []; G.sceneFirst = false; G.perfDone = null; G.earnedTotal = 0;
    S.hud.set('sounds', 0); S.hud.set('streak', null);
    levelStart(my, false);
  }

  // ── hints (F): Static's four rungs, five seconds apart ──
  const HINT_OF = { cue: 'cue', quiet: 'cue', perform: 'cue', toy: 'cue', part: 'part', oops: 'part', compare: 'part', earn: 'earn', fix: 'earn', show: 'show', marks: 'marks', compose: 'compose' };
  const hintType = () => (G.item && G.item.type === 'earn' && G.phase === 'cue' ? 'cue' : HINT_OF[G.item && G.item.type] || 'cue');
  function onHint() {
    if (G.phase === 'toy') { say('Touch any pad: foil, water, dough, sponge, zigzag or spoon!', 'happy', 4); return; }
    if (!['cue', 'choose', 'perform'].includes(G.phase)) return;
    if (G.rung > 0 && kit.time - G.rungAt < 5) { stat.squash(0.3); staticSay('Wait for it...', 1200); return; }
    const lad = hintsCfg[hintType()] || [];
    if (G.rung >= 4) { staticSay(lad[3] || '', 3500); return; }
    G.rung++; G.rungAt = kit.time; G.hintsUsed++;
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(lad[1], 6000);
    else if (G.rung === 3) { if (LEAN) say(lad[2], 'happy', 6); else showInset(lad[2]); }   // lean: Quill's model is her balloon
    else { staticSay(lad[3], 6000); staticDoes(); }
  }
  async function staticPoint() {
    const lad = hintsCfg[hintType()] || [];
    if (!LEAN) staticSay(lad[0] || '', 4200);     // lean: Static acts the hint out (the walk and the arrow); no words for it
    const my = ++G.statPoint;
    const p = stat.obj.position;
    stat.setMood('surprised'); sfx.play('hint');
    if (!RM()) { await kit.tween(p, { x: X.mic + 2.2, z: -2.2 }, 420, 'inOut'); }
    stat.hop(0.9);
    arrowPin.retarget(new T.Vector3(X.mic + 2.2, STAGE_Y + 9.6, -2.2)).show(G.phase !== 'choose');
    await kit.after(3000);
    if (my !== G.statPoint) return;
    arrowPin.show(false);
    if (!RM()) await kit.tween(p, { x: X.stat, z: -2.2 }, 500, 'inOut');
    stat.setMood('happy');
  }
  function showInset(text) {
    hideHelp();
    const box = document.createElement('div'); box.className = 'ss-inset';
    box.innerHTML = `<div class="ss-inset__k">QUILL SHOWS YOU</div><div>${esc(text || '')}</div>`;
    S.view.appendChild(box);
    G.inset = box;
    kit.after(9000, () => { if (G.inset === box) hideHelp(); });
  }
  function hideHelp() { if (G.inset) { G.inset.remove(); G.inset = null; } arrowPin.show(false); }
  function staticDoes() {
    if (G.choose) { G.choose.cross(); return; }
    if (G.cue) {
      // Static covers three pads that don't fit: the child chooses from three.
      const wrong = SOUND_KEYS.filter((k) => PAD_KEY[k].id !== G.cue.answer);
      const r = kit.rng('ss-hint-' + G.ii);
      const off = r.shuffle(wrong.slice()).slice(0, 3);
      G.cue.off = off; for (const k of off) S.rail.off(k, true);
      return;
    }
    if (G.perf) {
      const c = openCues(G.perf.lines, G.perf.lit, G.perf.earned, WIN())[0];
      if (c != null) { const ln = G.perf.lines[c]; G.perf.lit = c; renderPerf(); highlightLit(setupSpan(ln.say, ln.setup)); }
    }
  }

  // ── REMIX: Scene writer (an empty prompter, the six pads, a partner with eyes closed) ──
  async function remixStart(my) {
    hud.title(`${qTitle} · Scene writer`);
    head('<b>REMIX</b>Scene writer');
    G.phase = 'card';
    bodyEl.innerHTML = '<div class="ss-toy"><div class="ss-toy__t">SCENE WRITER</div></div>'; setFoot('');
    await card({ kind: 'remixIntro', kicker: 'REMIX', title: 'Scene writer', lines: [remixCfg.ask || 'Write your own scene with two sound set-ups.', LEAN ? null : { text: remixCfg.rule || 'Your partner listens with eyes closed and says what each sound made them picture.', small: true }],
      keys: [{ key: 'space', label: 'START', primary: true }] });
    if (my !== run) return;
    G.remix = { line: 0, max: 10, sounds: {}, earned: 0, checks: 0 };
    G.phase = 'remix';
    head('<b>ON AIR</b>Your scene · read from your sheet', true);
    renderRemix();
    say(LEAN ? 'Read line 1 from your sheet.' : 'Read line 1 from your sheet. Play a sound when your words set it up!', 'happy');
    ask(GOAL.remix);
  }
  function renderRemix() {
    const R = G.remix;
    showPrompt(true);
    bodyEl.innerHTML = `<div class="ss-remix">${Array.from({ length: R.max }, (_, i) => `<div class="ss-rl${i === R.line ? ' is-cur' : ''}${i < R.line ? ' is-done' : ''}">${i + 1}${R.sounds[i] ? PIC[RIGHT_PIC[R.sounds[i]]] : ''}</div>`).join('')}</div>`;
    const ready = R.line + 1 >= 6 && R.earned >= 2;
    setFoot(`<span class="ss-keys">${keyHtml('a', 'BACK')}${keyHtml('d', 'NEXT LINE')}${keyHtml('s', ready ? "THAT'S A WRAP" : 'WRAP (6 lines, 2 sounds)')}</span><span>Sounds earned: ${R.earned} of 2</span>`);
    if (LEAN) S.progress(`${R.earned} of 2 sounds`); else S.hud.set('line', `${R.line + 1}/${R.max}`);
  }
  async function remixPad(id) {
    const R = G.remix; if (!R || G.phase !== 'remix' || G.busy) return;
    G.busy = true;
    playSound(id); propJuice(id, true);
    const my = run;
    await kit.after(500);
    if (my !== run) return;
    dSay('Partner: eyes closed. What did you picture?', 'happy');
    const pk = await choose({ kicker: 'PARTNER, EYES CLOSED', lean: GOAL.remixAsk, noHint: true, ask: `You heard: ${PAD[id].label}. Did the picture match the words on line ${R.line + 1}?`, choices: [`Yes! I pictured what the words said`, 'Not yet. I pictured something else'], answer: 0 });
    if (my !== run) return;
    G.busy = false;
    R.checks++;
    if (pk === 0) {
      if (!R.sounds[R.line]) R.earned++;
      R.sounds[R.line] = id;
      pictures(id, true); lowShout(SHOUT[id], { color: BANANA, size: 48 });
      say('Earned! Your words set it up.', 'proud');
    } else {
      pictures(id, false);
      say('Fix the words on your sheet. Then play it again.', 'puzzled');
    }
    renderRemix(); ask(GOAL.remix);
  }
  function remixKey(k) {
    const R = G.remix; if (!R || G.phase !== 'remix' || G.busy) return;
    if (k === 'd') { if (R.line < R.max - 1) { R.line++; rollTick(R.line); renderRemix(); } else sfx.play('bump'); return; }
    if (k === 'a') { if (R.line > 0) { R.line--; sfx.play('menuBack'); renderRemix(); } return; }
    if (k === 's') {
      if (R.line + 1 < 6 || R.earned < 2) { say(R.earned < 2 ? `Your scene needs two earned sounds. You have ${R.earned}.` : 'Keep going: a scene has at least 6 lines.', 'puzzled', 4); sfx.play('bump'); return; }
      remixDone(run);
    }
  }
  async function remixDone(my) {
    const R = G.remix;
    G.phase = 'done';
    head('<b>SAVED</b>for your radio show', true);
    if (LEAN) { showPrompt(false); S.instruct(''); S.progress(null); S.voice.clear(); }
    G.cardLabel = 'PLAY AGAIN';
    const rec = { from: 'remix', lines: R.line + 1, sounds: Object.entries(R.sounds).map(([l, s]) => ({ line: Number(l) + 1, sound: s })), at: Date.now() };
    try { const key = remixCfg.saveKey || 'radioScene'; const arr = ctx.store.get(key, []); const list = Array.isArray(arr) ? arr : []; list.push(rec); ctx.store.set(key, list.slice(-(remixCfg.maxSaved || 3))); } catch (_) { /* optional */ }
    applause(); S.burst(new T.Vector3(0, 12, -3), { count: 60, up: 10 });
    if (!G.completed) { G.completed = true; ctx.progress(1, 'scene performed'); ctx.complete({ stars: 3, score: R.earned, data: { remix: true, scene: rec } }); }
    await kit.cards.finish({ stars: 3, title: 'Your scene is on air!', lines: [`${R.line + 1} lines, ${R.earned} sounds earned by your words.`, remixCfg.banks || 'Saved for your radio show.'] });
    G.cardLabel = null;
    if (my !== run || !alive) return;
    G.completed = false; G.remix = null;
    remixStart(my);
  }

  // ── input routing ──
  function canAct() { return !S.cardOpen && !(kit.cards && kit.cards.open) && alive; }
  function onKey(key) {
    if (!canAct()) return;
    if (G.choose) {
      if (key === 'a') G.choose.move(-1); else if (key === 'd') G.choose.move(1); else if (key === 's') G.choose.pick(); else if (key === 'w') G.choose.hear();
      else if (PAD_KEY[key] && G.phase === 'choose') { const id = PAD_KEY[key].id; playSound(id, 0.6); propJuice(id, false); }
      return;
    }
    const pad = PAD_KEY[key];
    switch (G.phase) {
      case 'toy': if (pad) return toyPad(pad.id); return;
      case 'cue': if (pad) return cuePad(pad.id); if (key === 'w') return hearLine(); if (key === 'd' || key === 's') { say('Play the sound first. Which words set it up?', 'happy', 3); sfx.play('bump'); } return;
      case 'perform': if (pad) return perfPad(pad.id); if (key === 'd') return perfNext(); if (key === 'a') return perfBack(); if (key === 'w') return hearLine(); return;
      case 'remix': if (pad) return remixPad(pad.id); return remixKey(key);
      default: if (pad && G.phase !== 'card' && G.phase !== 'done') { playSound(pad.id, 0.5); propJuice(pad.id, false); }
    }
  }
  const offs = [...SOUND_KEYS, 'd', 'a', 's', 'w'].map((k) => keys.on(k, () => onKey(k)));
  offs.push(keys.on('f', onHint));

  // ── ambience: rain drips into the bucket (alive at idle, very quiet; not while the show is on air) ──
  const stopDrip = kit.every(1500, () => {
    if (S.cardOpen || G.phase === 'done' || G.phase === 'perform') return;
    V.play('world', ({ T, r }) => { const f = 1300 + r() * 500; T({ f, f1: f * 1.6, pt: 0.025, a: 0.001, d: 0.06, g: 0.05 }); }, { extra: true, rev: 0.4 });
  });

  // ── per frame ──
  S.onFrame((dt, t) => {
    readingHold(G.phase === 'cue' || G.phase === 'choose' || G.phase === 'perform' || G.phase === 'remix');
    // toy timer: 15 s (Slower keeps it open longer), ends only when the room has settled
    if (G.phase === 'toy' && G.toy && !G.toy.done) {
      G.toy.t += dt / ((kit.settings && kit.settings.timeScale) || 1);
      if ((G.toy.t > (G.item && G.item.seconds || 15) || (G.toy.n >= 10 && G.toy.t > 8)) && S.settled(1200)) G.toy.done = true;
    }
    // listeners: bob, hop, wobble, nod, little closed eyes
    let bi = 0, li = 0, ci = 0;
    for (const c of crowd) {
      c.vy -= 30 * dt; c.yy += c.vy * dt; if (c.yy <= 0) { c.yy = 0; c.vy = 0; }
      const bob = RM() ? 0 : Math.sin(t * 2 + c.k * 1.3) * 0.06;
      const rz = c.wob && !RM() ? Math.sin(t * 14 + c.k) * 0.22 * c.wob : 0;
      const y = 1.0 + c.r * 0.9 + c.yy + bob, z = c.z + 0.2;
      bodies.set(bi++, c.x, y, z, c.r, c.r * 1.02, c.r * 0.95, 0, c.c, 0, rz);
      if (c.kind === 'crab') { bodies.set(bi++, c.x - c.r * 1.1, y + 0.5 + Math.sin(t * 5 + c.k) * 0.12, z + 0.2, 0.42, 0.42, 0.42, 0, c.c); bodies.set(bi++, c.x + c.r * 1.1, y + 0.5 + Math.cos(t * 5 + c.k) * 0.12, z + 0.2, 0.42, 0.42, 0.42, 0, c.c); }
      else if (c.kind === 'seal' || c.kind === 'otter') bodies.set(bi++, c.x, y - 0.15, z + c.r * 0.85, 0.38, 0.28, 0.3, 0, c.kind === 'seal' ? '#ffffff' : '#ffe3c2');
      else if (c.kind === 'gull') bodies.set(bi++, c.x, y - 0.1, z + c.r * 0.95, 0.34, 0.2, 0.36, 0, BANANA);
      else if (c.kind === 'turtle') bodies.set(bi++, c.x, y + c.r * 0.7, z - 0.1, c.r * 0.9, c.r * 0.5, c.r * 0.9, 0, '#00b85c');
      else if (c.kind === 'fish') bodies.set(bi++, c.x, y + c.r * 0.95, z, 0.2, 0.5, 0.45, 0, '#ff5068');
      // closed eyes: two flat ink dashes, curved into a smile shape when they see the picture
      for (const s of [-1, 1]) {
        const ex = c.x + s * 0.4 * c.r + (c.look * 0.08), ey = y + c.r * 0.32 + (c.smile ? 0.04 : 0), ez = z + c.r * 0.86;
        lids.set(li++, ex, ey, ez, 0.22, c.smile ? 0.09 : 0.05, 0.08, 0, null, 0, s * (c.smile ? -0.35 : 0.15) + rz);
        cheeks.set(ci++, c.x + s * 0.62 * c.r, y + c.r * 0.08, z + c.r * 0.72, 0.17, 0.11, 0.06);
      }
      crowdShadow.set(c.k, c.x, z, 1.1, 1.0);
    }
    bodies.count(bi); bodies.commit(); lids.count(li); lids.commit(); cheeks.count(ci); cheeks.commit();
    crowdShadow.count(NL); crowdShadow.commit();
    // thunder sheet wobble
    G.sheetK = Math.max(0, G.sheetK - dt * 1.1);
    SHEET.rotation.z = RM() ? 0 : Math.sin(t * 22) * 0.07 * G.sheetK;
    SHEET.rotation.x = RM() ? 0 : Math.sin(t * 17) * 0.1 * G.sheetK;
    sheet.scale.setScalar(1 + (RM() ? 0 : 0.04 * G.sheetK * Math.abs(Math.sin(t * 30))));
    // the spotlight follows the speaker
    beam.position.x += (G.beamX - beam.position.x) * Math.min(1, dt * 6);
    G.beamOn = Math.max(0, G.beamOn - dt);
    beam.visible = G.beamOn > 0 || G.phase === 'perform';
    pool.set(0, beam.position.x, -3.4, beam.visible ? 2.4 : 0.001, STAGE_Y + 0.02); pool.count(1); pool.commit();
    // drips into the bucket
    dripT.forEach((d0, k) => { const u = ((t * 0.55 + d0) % 1); drips.set(k, X.bucket + (k - 1.5) * 0.12, 12.5 - u * 10.9, -2.9, 1, 1.4, 1); });
    drips.count(4); drips.commit();
    micHead.scale.setScalar(G.phase === 'perform' ? 1 + (RM() ? 0 : 0.04 * Math.sin(t * 5)) : 1);
    // string lights
    let n = 0;
    strings.forEach(([a, b, sag, N], si) => {
      for (let k = 1; k < N && n < 60; k++) {
        const u = k / N, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u - Math.sin(Math.PI * u) * sag, z = a[2] + (b[2] - a[2]) * u;
        const tw = RM() ? 1 : (k + si + Math.floor(t * 2)) % 4 ? 1 : 0.7;
        strBulbs.set(n++, x, y, z, tw, tw, tw, 0, [BANANA, '#ff5068', '#35dc8a', '#ffffff'][(k + si) % 4]);
      }
    });
    strBulbs.count(n); strBulbs.commit();
    // Quill relaxes back to happy; hint nudge after 22 s idle in a cue
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) quill.setMood('happy'); }
    if ((G.phase === 'cue' || G.phase === 'perform') && !G.busy && !isRemix) { G.idle += dt; if (G.idle > 22) { G.idle = 0; if (G.rung < 1) { G.rung = 1; G.rungAt = kit.time; staticPoint(); } } }
  });

  // ── test hooks ──
  const hooks = {
    state() {
      const P = G.perf, it = G.item;
      return {
        level: G.li + 1, mode: isRemix ? 'remix' : 'play', phase: G.phase, item: it ? it.type : null, ii: G.ii,
        answer: G.cue ? G.cue.answer : null, lit: P ? P.lit : null, lines: P ? P.lines.length : null, earned: P ? P.earned.size : null, cues: P ? P.cues.length : null,
        earnedTotal: G.earnedTotal, completed: G.completed, card: S.cardKind || (kit.cards.open ? kit.cards.current : null), choosing: !!G.choose,
        busy: G.busy, streak: G.streak, scene: G.scene.filter(Boolean).length, remix: G.remix ? { line: G.remix.line, earned: G.remix.earned } : null, stats: S.stats(),
      };
    },
    get level() { return G.li + 1; },
    win() {
      run++; S.closeCard(); kit.cards.close(); if (G.chooseWrap) G.chooseWrap.remove(); G.choose = null; G.cue = null; G.perf = null;
      G.perfDone = { onAir: true, cues: 7, firsts: 7 }; G.sceneFirst = true; G.earnedTotal = Math.max(G.earnedTotal, 8);
      G.completed = false;
      if (isRemix) { G.remix = G.remix || { line: 5, max: 10, sounds: { 1: 'thunder', 3: 'creak' }, earned: 2, checks: 2 }; G.remix.line = Math.max(5, G.remix.line); G.remix.earned = 2; return remixDone(run); }
      finish();
    },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const press = async (k, wait = 120) => { await keys.press(k, 40); await kit.after(wait); };
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 220, 40); continue; }
        if (G.choose) {
          const c = G.choose;
          // lean: the bar has no A (BACK); D NEXT wraps round the tiles, so a bar player walks with D alone
          if (c.sel !== c.answer) { await press(S.lean || ((c.answer - c.sel + c.n) % c.n) <= c.n / 2 ? 'd' : 'a', 260); continue; }
          await kit.after(350); await press('s', 400); continue;
        }
        if (G.busy) { await kit.after(80); continue; }
        switch (G.phase) {
          case 'toy': { const T0 = G.toy; if (T0 && T0.n < 7) await press(SOUND_KEYS[T0.n % 6], 700); else await kit.after(200); continue; }
          case 'cue': if (G.cue) { await kit.after(700); if (G.cue) await press(PAD[G.cue.answer].key, 300); } else await kit.after(80); continue;
          case 'perform': {
            const P = G.perf; if (!P) { await kit.after(80); continue; }
            const ln = P.lines[P.lit];
            await kit.after(Math.min(1400, 450 + ((ln && ln.say) || '').length * 9));
            if (!G.perf || G.phase !== 'perform' || G.busy) continue;
            if (ln && ln.sets && !P.earned.has(P.lit)) { await press(PAD[ln.sets].key, 900); continue; }
            await press('d', 150); continue;
          }
          case 'remix': {
            const R = G.remix;
            if ((R.line === 1 || R.line === 3) && !R.sounds[R.line]) { await kit.after(500); await press(R.line === 1 ? 'space' : 'right', 300); continue; }
            if (R.line < 5) { await kit.after(500); await press('d', 200); continue; }
            await press('s', 400); continue;
          }
          default: await kit.after(80);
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
      if (capEl) { kit.el.classList.remove('sst-on'); capEl.style.top = ''; }
      stopDrip(); V.destroy();
      for (const off of offs) { try { off(); } catch (_) { /* gone */ } }
      try { sfx.stopSpeech && sfx.stopSpeech(); } catch (_) { /* no speech */ }
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() {}, resume() {},
  };
}
