// MAKEY MAKEY WORLD — play/games/mic-check.js  ·  "Mic Check" (ela-01, RF.4.4b, RL.4.5)
// Spec: docs/curriculum/games/mic-check.md. Content: web/data/quests/ela-01.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js.
//
// Story Harbor on a sunny day: a bright dock stage under string lights. The poem line runs on a big karaoke
// marquee, one chip per syllable. The player holds the foil mic (EARTH), reads the line OUT LOUD and taps
// its beats: SPACE = a STRONG beat, → = a soft one. A row of beat critters stands under the marquee, one
// per syllable: tap STRONG and that critter wakes up big and jumps, tap soft and it wakes up small. Your
// pattern is drawn under the poem's own pattern. A matched line switches on one of the twelve harbor lights.
// No microphone, no speech recognition, nothing recorded but tap times. Speed is never shown or scored.
//
// Pure, DOM-free functions are exported for Node tests: compareMarks, wordOfSyllable, gapsOf, steady,
// judgePulse, pulseLineDone, rhymes, splitTile, fitsMeter, starsFor, contentCheck, selfTest
//   node -e "import('./web/play/games/mic-check.js').then(m=>console.log(m.selfTest()))"

import { createStage25d, leanLine } from '../kit/stage25d.js';

export const meta = {
  id: 'mic-check', title: 'Mic Check', pathway: 'ela',
  controls: ['space', 'right', 'left', 'click'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure logic ───────────────────────────────────────────
const PUNCT = /[.,!?:;]+$/;

/** Indexes where the player's marks ('0'/'1' string or array, gaps = null) differ from `beat`. */
export function compareMarks(player, beat) {
  const p = Array.isArray(player) ? player : String(player || '').split('');
  const out = [];
  for (let i = 0; i < beat.length; i++) if (String(p[i]) !== beat[i]) out.push(i);
  return out;
}
/** The whole word that syllable i belongs to ('har-' + 'bor' → 'harbor') and its syllable range. */
export function wordOfSyllable(syl, i) {
  let start = i, end = i;
  while (start > 0 && /-$/.test(syl[start - 1])) start--;
  while (end < syl.length - 1 && /-$/.test(syl[end])) end++;
  const word = syl.slice(start, end + 1).map((s) => s.replace(/-$/, '')).join('').replace(PUNCT, '');
  return { word, start, end };
}
/** Gaps between consecutive tap times. */
export const gapsOf = (times) => times.slice(1).map((t, k) => t - times[k]);
/** A line is steady when its longest gap is no more than maxRatio × its shortest (spec §4.4). */
export function steady(gaps, maxRatio = 1.6) {
  if (!gaps || !gaps.length) return false;
  const lo = Math.min(...gaps), hi = Math.max(...gaps);
  return lo > 0 && hi / lo <= maxRatio;
}
/** Pulse level: each beat is hit by at most one tap within `win` of it. Times and window in one unit. */
export function judgePulse(tapTimes, beatTimes, win) {
  const used = new Set();
  let hits = 0;
  const hitBeats = [];
  for (let b = 0; b < beatTimes.length; b++) {
    let best = -1, bestD = Infinity;
    tapTimes.forEach((t, k) => { const d = Math.abs(t - beatTimes[b]); if (!used.has(k) && d <= win && d < bestD) { best = k; bestD = d; } });
    if (best >= 0) { used.add(best); hits++; hitBeats.push(b); }
  }
  const offBeat = tapTimes.map((t, k) => !used.has(k));
  return { hits, taps: tapTimes.length, hitBeats, offBeat };
}
export const pulseLineDone = (r, need = 3, maxTaps = 6) => r.hits >= need && r.taps <= maxTaps;
/** Remix: two line endings rhyme when they share a rhyme tag and are not the same tile. */
export function rhymes(a, b) {
  if (!a || !b) return false;
  return !!a.rhyme && a.rhyme === b.rhyme && a.text !== b.text;
}
const TWO = { above: ['a-', 'bove'], beside: ['be-', 'side'], tonight: ['to-', 'night'], below: ['be-', 'low'], across: ['a-', 'cross'], away: ['a-', 'way'], upon: ['up-', 'on'] };
/** A remix tile ("The gulls", "above") → its two syllables (soft, STRONG). */
export function splitTile(text) {
  const t = String(text || '').trim();
  const words = t.split(/\s+/);
  if (words.length >= 2) return [words.slice(0, -1).join(' '), words[words.length - 1]];
  const bare = t.replace(PUNCT, '').toLowerCase();
  if (TWO[bare]) return [TWO[bare][0], TWO[bare][1] + (t.match(PUNCT) || [''])[0]];
  const h = Math.ceil(t.length / 2);
  return [t.slice(0, h) + '-', t.slice(h)];
}
/** Own-words line: four STRONG beats, each next to soft ones (no two STRONG or two soft in a row). */
export function fitsMeter(marks) {
  const s = (Array.isArray(marks) ? marks.join('') : String(marks || ''));
  return /^[01]+$/.test(s) && (s.match(/1/g) || []).length === 4 && !/11/.test(s) && !/00/.test(s);
}
/** Final stars (spec §5): 1 = levels done; 2 = three takes; 3 = the last take steadier than the first, or ≥ 10/12 steady. */
export function starsFor(takes, nLines = 12) {
  const t = (takes || []).filter(Boolean);
  if (t.length < 3) return 1;
  const first = t[0].steadyLines.length, last = t[t.length - 1].steadyLines.length;
  return last > first || last >= Math.ceil(nLines * 10 / 12) ? 3 : 2;
}
/** Content checks (spec §11) on play.config. Returns a list of problems ([] = all good). */
export function contentCheck(config) {
  const f = [];
  for (const [id, poem] of Object.entries((config && config.poems) || {})) {
    for (const ln of poem.lines || []) {
      if (ln.beat.length !== ln.syl.length) f.push(`${id} ${ln.n}: beat has ${ln.beat.length}, syl has ${ln.syl.length}`);
      if (poem.pattern && ln.beat !== poem.pattern) f.push(`${id} ${ln.n}: beat ${ln.beat} is not the poem pattern ${poem.pattern}`);
      const joined = ln.syl.map((s, i) => (/-$/.test(s) ? s.slice(0, -1) : s + (i < ln.syl.length - 1 ? ' ' : ''))).join('');
      if (joined !== ln.text) f.push(`${id} ${ln.n}: syllables make "${joined}", text is "${ln.text}"`);
    }
    for (const st of poem.stanzas || []) {
      const tags = {};
      for (const n of st) { const ln = poem.lines.find((l) => l.n === n); if (ln && ln.rhyme) tags[ln.rhyme] = (tags[ln.rhyme] || 0) + 1; }
      for (const [r, c] of Object.entries(tags)) if (c !== 2) f.push(`${id} stanza ${st.join(',')}: rhyme ${r} is on ${c} lines`);
    }
  }
  return f;
}
/** Node self-test of the pure functions + the quest content. Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  eq(compareMarks('01010101', '01010101'), [], 'compare match');
  eq(compareMarks('0110', '0101'), [2, 3], 'compare differ');
  eq(compareMarks(['0', '1', null], '010'), [2], 'compare gap');
  eq(wordOfSyllable(['The', 'har-', 'bor', 'sleeps,'], 2), { word: 'harbor', start: 1, end: 2 }, 'word of bor');
  eq(wordOfSyllable(['The', 'har-', 'bor', 'sleeps,'], 3).word, 'sleeps', 'word strips punctuation');
  eq(steady([600, 700, 800], 1.6), true, 'steady');
  eq(steady([400, 900, 700], 1.6), false, 'not steady');
  eq(judgePulse([1.0, 2.02, 3.5], [1, 2, 3, 4], 0.35).hits, 2, 'pulse hits');
  eq(pulseLineDone({ hits: 3, taps: 7 }), false, 'pulse too many taps');
  eq(rhymes({ text: 'the sea.', rhyme: 'ee' }, { text: 'with me.', rhyme: 'ee' }), true, 'rhymes');
  eq(rhymes({ text: 'the sea.', rhyme: 'ee' }, { text: 'the sea.', rhyme: 'ee' }), false, 'same tile');
  eq(splitTile('above'), ['a-', 'bove'], 'split above');
  eq(splitTile('the sea.'), ['the', 'sea.'], 'split the sea');
  eq(fitsMeter('01010101'), true, 'fits'); eq(fitsMeter('0101011'), false, 'two strong');
  eq(starsFor([{ steadyLines: [1] }, { steadyLines: [1, 2] }, { steadyLines: [1, 2, 3] }]), 3, 'stars steadier');
  eq(starsFor([{ steadyLines: [1, 2] }, { steadyLines: [1] }, { steadyLines: [1, 2] }]), 2, 'stars same');
  if (config) f.push(...contentCheck(config));
  return f;
}

// ─────────────────────────────────────────── the game ───────────────────────────────────────────
const INK = '#1f1a2e';
const CRIT = ['#ff5068', '#35dc8a', '#ffd21a', '#8ec640', '#ff6a13', '#39c8ff', '#ff5068', '#35dc8a', '#ffd21a', '#8ec640'];
const DOCK_Y = 1.2, RISER_Y = 1.75, CRIT_Z = 1.3, LAMP_Z = -2.2, SIGN_Z = -4.2;
const QUILL_X = 14.2, STATIC_X = -14.6, MIC_X = -11.9;
const NMAX = 10;

const GAME_CSS = `
.mc-lean.s25--full .s25-tool.is-off{filter:grayscale(.5);border-style:solid}   /* lean: a key that waits is dimmed, never dashed */
.mc-marq{position:relative;box-sizing:border-box;padding:24px 22px 10px;border-radius:28px;color:${INK};white-space:normal;
  background:#fff;border:5px solid ${INK};box-shadow:0 0 0 9px #e8112d,0 0 0 13px ${INK},10px 14px 0 9px rgba(31,26,46,.3)}
.mc-marq::after{content:'';position:absolute;inset:-12px;border-radius:38px;border:4px dotted #fff3b8;pointer-events:none;animation:mc-bulbs 1.4s steps(2) infinite}
.s25[data-motion=reduced] .mc-marq::after{animation:none}
@keyframes mc-bulbs{50%{border-color:#ffd6d0}}
.mc-head{position:absolute;left:26px;right:26px;top:-27px;display:flex;align-items:center;gap:12px;justify-content:space-between;font-family:'Fjalla One','Arial Narrow',sans-serif;font-size:20px;letter-spacing:.05em;color:#ffd21a;z-index:1}
.mc-where,.mc-mid:not(:empty){display:inline-flex;align-items:center;padding:3px 14px 4px 4px;border-radius:13px;background:${INK};border:3px solid #fff;box-shadow:3px 3px 0 rgba(0,0,0,.35)}
.mc-mid:not(:empty){padding:3px 12px}
.mc-head b{font-family:'Bungee','Arial Black',sans-serif;font-weight:400;font-size:18px;color:#fff;background:#e8112d;border:3px solid ${INK};border-radius:9px;padding:1px 8px 2px;margin-right:8px}
.mc-onair{font-family:'Bungee','Arial Black',sans-serif;font-size:17px;padding:4px 12px 5px;border-radius:10px;border:3px solid #9ea3a8;color:#4a4458;background:#e3e6ec;letter-spacing:.02em;transition:all .2s}
.mc-onair.is-on{background:#e8112d;color:#fff;border-color:#fff;box-shadow:0 0 18px 4px rgba(255,80,104,.75)}
.mc-lantern{width:50px;height:50px;border-radius:50%;border:4px solid ${INK};background:#e3e6ec;box-shadow:inset 0 0 0 4px #c5c9ce;transition:background .08s}
.mc-lantern.is-on{background:#ffd21a;box-shadow:0 0 26px 8px rgba(255,210,26,.9),inset 0 0 0 4px #fff3b8;transform:scale(1.18)}
.s25[data-motion=reduced] .mc-lantern.is-on{transform:none}
.mc-count{font-family:'Bungee','Arial Black',sans-serif;font-size:26px;color:${INK};min-width:110px;text-align:center}
.mc-line{display:flex;align-items:flex-start;justify-content:center}
.mc-lab{display:flex;flex-direction:column;align-items:flex-end;gap:4px;margin-right:12px}
.mc-lab span{height:34px;display:flex;align-items:center;font-family:'Fjalla One',sans-serif;font-size:18px;letter-spacing:.05em;color:#7a5200}
.mc-lab .mc-lab__chip{height:calc(var(--fs,36px) * 1.15 + 16px)}
.mc-col{display:flex;flex-direction:column;align-items:center;gap:4px;margin-right:8px}
.mc-col.is-join{margin-right:0}
.mc-chip{font-family:'Lexend','Segoe UI',sans-serif;font-weight:700;font-size:var(--fs,36px);line-height:1.15;padding:5px 9px 8px;border-radius:14px;
  color:${INK};background:rgba(31,26,46,.05);border:3px solid transparent;transition:background .15s,color .15s,transform .15s;position:relative}
.mc-col.is-join .mc-chip{border-top-right-radius:3px;border-bottom-right-radius:3px;border-right:3px dashed rgba(31,26,46,.3)}
.mc-col.is-join + .mc-col .mc-chip{border-top-left-radius:3px;border-bottom-left-radius:3px}
.mc-col.is-later .mc-chip{color:#6f757c}
.mc-col.is-cur .mc-chip{background:#ffd21a;color:${INK};border-color:${INK};box-shadow:0 4px 0 ${INK};transform:translateY(-5px)}
.mc-col.is-beat .mc-chip{background:#fff;color:${INK};border-color:${INK};transform:translateY(-7px) scale(1.08)}
.mc-col.is-half .mc-chip{background:#fff3b8;color:${INK}}
.mc-col.is-strongw .mc-chip{text-decoration:underline 4px #ffd21a;text-underline-offset:6px}
.mc-col.is-bounce .mc-chip{animation:mc-bounce .34s ease-out}
.mc-col.is-bounce-big .mc-chip{animation:mc-bounce-big .42s ease-out}
.s25[data-motion=reduced] .mc-col.is-bounce .mc-chip,.s25[data-motion=reduced] .mc-col.is-bounce-big .mc-chip{animation:none;font-weight:900}
@keyframes mc-bounce{40%{transform:translateY(-8px)}}
@keyframes mc-bounce-big{35%{transform:translateY(-20px) scale(1.14)}}
.mc-punct.is-big{display:inline-block;color:#e8112d;transform:scale(1.9);margin-left:6px;transition:transform .3s}
.mc-dot{width:34px;height:34px;display:grid;place-items:center}
.mc-dot i{display:block;border-radius:50%;width:12px;height:12px;background:${INK};transition:all .15s}
.mc-dot.is-strong i{width:28px;height:28px;border:3px solid ${INK};background:#ffd21a;box-shadow:0 2px 0 ${INK}}
.mc-dot.is-none i{background:transparent;border:2px dashed rgba(31,26,46,.45)}
.mc-dot.is-q i{background:transparent;border:2px dashed rgba(31,26,46,.3);width:8px;height:8px}
.mc-dot--you i{background:#ff5068}
.mc-dot--you.is-strong i{background:#ff5068}
.mc-dot.is-given i{opacity:.5}
.mc-dot.is-wob i{outline:3px dashed #ff6a13;outline-offset:3px;animation:mc-wob .32s ease-in-out 4}
.s25[data-motion=reduced] .mc-dot.is-wob i{animation:none}
@keyframes mc-wob{25%{transform:rotate(-14deg) translateX(-4px)}75%{transform:rotate(14deg) translateX(4px)}}
.mc-line.is-match .mc-dot i{background:#8ec640;animation:s25-pop .5s ease-out}
.mc-line .mc-dot.is-echo i{animation:mc-echo .55s ease-out}
.s25[data-motion=reduced] .mc-line .mc-dot.is-echo i{animation:none;outline:3px solid #ffd21a;outline-offset:2px}
@keyframes mc-echo{0%{box-shadow:0 0 0 0 rgba(255,210,26,.95)}100%{box-shadow:0 0 0 14px rgba(255,210,26,0)}}
.mc-rrow{display:flex;align-items:center;margin-top:8px}
.mc-rrow .mc-lab1{font-family:'Fjalla One',sans-serif;font-size:18px;letter-spacing:.05em;color:#7a5200;margin-right:12px}
.mc-ruler{position:relative;flex:1;height:40px;border-radius:12px;background:rgba(31,26,46,.05);border:2px solid rgba(31,26,46,.25)}
.mc-ruler__beat{position:absolute;top:4px;bottom:4px;width:6px;margin-left:-3px;border-radius:3px;background:#ffd21a}
.mc-ruler__tap{position:absolute;top:-4px;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:#8ec640;border:3px solid ${INK}}
.mc-ruler__tap.is-off{background:#ff6a13;top:22px}
.mc-ruler__lab{position:absolute;left:10px;top:7px;font-family:'Fjalla One',sans-serif;font-size:18px;color:#7a5200}
.mc-rings{display:flex;gap:18px;justify-content:center;margin-top:10px}
.mc-ring{width:40px;height:40px;border-radius:50%;border:5px solid #c5c9ce;transition:all .12s}
.mc-ring.is-on{background:#ffd21a;border-color:${INK};box-shadow:0 0 18px rgba(255,210,26,.8);transform:scale(1.1)}
.mc-jam{display:flex;flex-direction:column;align-items:center;gap:6px}
.mc-jam__t{font-family:'Bungee','Arial Black',sans-serif;font-size:44px;line-height:1;color:#ffd21a;-webkit-text-stroke:2px ${INK};paint-order:stroke fill;text-shadow:3px 3px 0 ${INK}}
.mc-jam__say{font-family:'Lexend',sans-serif;font-weight:700;font-size:28px;color:${INK}}
.mc-jam__say .s25-key{vertical-align:3px;margin:0 2px}
.mc-tick{display:flex;align-items:center;gap:10px;height:40px;min-width:560px;justify-content:flex-end;overflow:hidden;padding:0 10px;border-radius:12px;background:rgba(31,26,46,.05)}
.mc-tick i{flex:none;display:block;border-radius:50%;width:12px;height:12px;background:${INK};animation:s25-pop .25s ease-out}
.mc-tick i.is-strong{width:30px;height:30px;background:#ff5068;border:3px solid ${INK};box-shadow:0 2px 0 ${INK}}
.mc-tick i.is-other{width:18px;height:18px;background:#35dc8a;border-radius:5px}
.mc-slots{display:flex;flex-direction:column;gap:6px;align-items:center}
.mc-slotrow{display:flex;gap:10px;align-items:flex-start}
.mc-slotrow__n{font-family:'Fjalla One',sans-serif;font-size:19px;color:#7a5200;padding-top:9px;width:56px;text-align:right}
.mc-slot{display:flex;flex-direction:column;align-items:center;gap:0;padding:2px 10px 3px;border-radius:14px;background:rgba(31,26,46,.05);border:3px solid transparent;min-width:120px}
.mc-slot b{font-family:'Lexend',sans-serif;font-weight:700;font-size:30px;line-height:1.15;white-space:nowrap}
.mc-slot.is-cur{background:#ffd21a;color:${INK};border-color:${INK};box-shadow:0 4px 0 ${INK};transform:translateY(-3px)}
.mc-slot.is-end b{text-decoration:underline 4px #35dc8a;text-underline-offset:6px}
.mc-slot.is-nor b{text-decoration:underline 4px wavy #ff6a13}
.mc-slot__dots{display:flex;gap:16px;align-items:center;height:22px}
.mc-slot__dots i{display:block;border-radius:50%;width:10px;height:10px;background:${INK}}
.mc-slot__dots i.is-strong{width:18px;height:18px;border:3px solid ${INK};background:#ffd21a}
.mc-slot.is-cur .mc-slot__dots i{background:${INK}}
.mc-legend{display:flex;gap:12px;align-items:center}
.mc-legend .s25-pill{font-size:22px;padding:3px 14px 4px 6px}
.mc-legend .s25-pill .s25-key{height:30px;font-size:15px}
.mc-legend .s25-pill.is-glow{background:#ffd21a;animation:s25-pop .6s ease-in-out infinite}
.s25[data-motion=reduced] .mc-legend .s25-pill.is-glow{animation:none}
.mc-legend em{font-style:normal;display:inline-block;border-radius:50%;background:${INK}}
.mc-legend em.big{width:22px;height:22px}.mc-legend em.small{width:10px;height:10px}
.mc-quill{max-width:440px;font-size:22px;line-height:1.28;padding:10px 16px 11px}
.mc-quill .s25-bubble__who{background:#ffd21a;color:${INK}}
.mc-static{max-width:260px;font-size:22px;padding:10px 14px 12px}
.mc-static .s25-bubble__who{background:#9ea3a8;color:${INK}}
.mc-arrow{font-family:'Bungee',sans-serif;font-size:56px;color:#7a5200;-webkit-text-stroke:3px ${INK};paint-order:stroke fill;animation:tb-bob2 .6s ease-in-out infinite}
@keyframes tb-bob2{50%{transform:translateY(-10px)}}
.s25[data-motion=reduced] .mc-arrow{animation:none}
.mc-micpill{font-size:19px;padding:2px 10px 3px}
.mc-inset{position:absolute;left:12px;bottom:112px;padding:10px 14px 12px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};
  font-family:'Lexend',sans-serif;font-weight:600;font-size:20px;line-height:1.3;max-width:300px;animation:s25-pop .3s ease-out;z-index:2}
.mc-inset__k{font-family:'Fjalla One',sans-serif;font-size:18px;letter-spacing:.05em;color:#7a5200}
.mc-inset__row{display:flex;gap:10px;margin-top:8px;align-items:flex-end}
.mc-inset__c{display:flex;flex-direction:column;align-items:center;gap:4px;font-family:'Lexend',sans-serif;font-weight:700;font-size:30px;padding:2px 10px;border-radius:12px;background:#fff8f6}
.mc-inset__c i{display:block;border-radius:50%;background:${INK};width:10px;height:10px}
.mc-inset__c.is-s i{width:24px;height:24px}
.mc-inset__c.is-on{background:#ffd21a}
.mc-over{position:absolute;inset:0;display:grid;place-items:center;padding:34px 14px 12px;background:rgba(255,255,255,.6);z-index:3}
.mc-box{position:relative;width:min(940px,96%);box-sizing:border-box;padding:28px 24px 14px;border-radius:24px;background:#fff;color:${INK};text-align:center;
  border:6px solid ${INK};box-shadow:8px 8px 0 ${INK};animation:s25-cardin .35s cubic-bezier(.3,1.5,.6,1) both}
.s25[data-motion=reduced] .mc-box{animation:none}
.mc-box__k{position:absolute;top:-22px;left:24px;padding:6px 18px 7px;background:#e8112d;color:#fff;border:4px solid ${INK};border-radius:10px;transform:rotate(-4deg);
  font-family:'Bungee','Arial Black',sans-serif;font-size:18px;box-shadow:3px 3px 0 ${INK}}
.mc-box__line{font-family:'Lexend',sans-serif;font-weight:700;font-size:30px;margin:0 0 4px}
.mc-box__ask{font-family:'Lexend',sans-serif;font-weight:600;font-size:22px;line-height:1.3;margin:0 0 12px}
.mc-tiles{display:flex;gap:14px;justify-content:center;align-items:stretch}
.mc-tile{flex:1 1 0;min-width:0;max-width:210px;padding:12px 10px 12px;border-radius:20px;border:4px solid ${INK};background:var(--c,#35dc8a);box-shadow:0 6px 0 ${INK};transition:transform .15s,box-shadow .15s,opacity .15s}
.mc-tile__icon{display:block;font-family:'Bungee','Arial Black',sans-serif;font-size:36px;line-height:1.05;color:#fff;-webkit-text-stroke:2px ${INK};paint-order:stroke fill;text-shadow:3px 3px 0 ${INK}}
.mc-tile__label{display:block;font-family:'Lexend',sans-serif;font-weight:700;font-size:22px;line-height:1.2;color:${INK};margin-top:4px}
.mc-tile.is-sel{transform:translateY(-8px) scale(1.05);box-shadow:0 0 0 5px #fff,0 0 0 9px ${INK},0 12px 0 ${INK}}
.mc-tile.is-fit{outline:5px dashed #5fae12;outline-offset:4px}
.mc-tile.is-tried{opacity:.55}
.mc-box__note:empty{display:none}
.mc-box__note{font-family:'Lexend',sans-serif;font-weight:600;font-size:21px;line-height:1.3;color:#c40e26;min-height:8px;margin-top:10px}
.mc-box__keys{display:flex;gap:18px;justify-content:center;margin-top:10px;font-family:'Fjalla One',sans-serif;font-size:20px;align-items:center}
.mc-take__cols{display:flex;gap:30px;justify-content:center}
.mc-take__col h3{margin:0 0 6px;font-family:'Bungee','Arial Black',sans-serif;font-weight:400;font-size:22px;color:#e8112d}
.mc-take__row{display:flex;align-items:center;gap:8px;height:23px}
.mc-take__n{font-family:'Fjalla One',sans-serif;font-size:18px;width:26px;text-align:right}
.mc-take__track{position:relative;width:230px;height:19px;border-radius:10px;background:#fff8f6}
.mc-take__track.is-steady{background:#eaffd0;box-shadow:0 0 0 3px #5fae12}
.mc-take__dot{position:absolute;top:3px;width:13px;height:13px;margin-left:-6px;border-radius:50%;background:${INK}}
.mc-take__gap{position:absolute;top:-5px;height:27px;border:3px dashed #e8112d;border-radius:14px}
.mc-take__sum{font-family:'Lexend',sans-serif;font-weight:700;font-size:20px;margin-top:6px}
.mc-take__say{font-family:'Lexend',sans-serif;font-weight:600;font-size:22px;margin:10px 0 2px}
/* ── lean screen (?ui=lean, docs/design/11 + 12): the goal on the line, keys under the game, the rest on the sign ──
   Shared faces and the kit's type sizes only (brand.css --type-*). */
.mc-lean .mc-marq{padding:16px 20px 8px}
.mc-lean .mc-head{justify-content:center;top:-24px}
.mc-lean .mc-where{display:none}
.mc-lean .mc-onair{position:absolute;right:0;top:0;font-size:var(--type-xs,16px)}
.mc-lean .mc-onair:not(.is-on){display:none}
.mc-lean .mc-count{font-size:var(--type-m,24px);color:#fff}
.mc-lean .mc-lab span{font-size:var(--type-xs,16px);letter-spacing:.04em;height:30px}
.mc-lean .mc-dot{height:30px}
.mc-lean .mc-chip{padding:5px 6px 8px;white-space:nowrap}
.mc-lean .mc-col{margin-right:5px}
.mc-lean .mc-lab{margin-right:8px}
.mc-lean .mc-rrow .mc-lab1{display:none}
.mc-lean .mc-jam{gap:0}
.mc-lean .mc-tick{height:64px;min-width:0;width:100%}
.mc-lean .mc-tick i{width:16px;height:16px}.mc-lean .mc-tick i.is-strong{width:40px;height:40px}.mc-lean .mc-tick i.is-other{width:22px;height:22px}
.mc-lean .mc-jam__t{font-size:var(--type-xl,34px)}
.mc-lean .mc-slotrow__n{display:none}
.mc-lean .mc-slot b{font-size:var(--type-l,28px)}
.mc-bal{position:relative;overflow:visible;max-width:330px}
.mc-bal::before,.mc-bal::after{content:'';position:absolute;pointer-events:none}
.mc-bal::before{bottom:-23px;left:calc(50% - 13px + var(--tail,0px));width:26px;height:22px;background:${INK};clip-path:polygon(0 0,100% 0,50% 100%)}
.mc-bal::after{bottom:-15px;left:calc(50% - 8px + var(--tail,0px));width:16px;height:16px;background:#fff;clip-path:polygon(0 0,100% 0,50% 100%)}
.mc-bal.is-s{max-width:280px}
.mc-ltiles{position:absolute;left:0;right:0;bottom:14px;display:flex;justify-content:center;pointer-events:none;z-index:3;animation:s25-pop .3s ease-out}
.mc-ltiles .mc-tiles{pointer-events:auto;gap:14px}
.mc-ltiles .mc-tile{max-width:250px;min-width:170px;padding:8px 12px 10px}
.mc-ltiles .mc-tile__icon{font-size:var(--type-l,28px)}
.mc-ltiles .mc-tile__label{font-size:var(--type-s,20px)}
.mc-lean .mc-take__cols h3{font-size:var(--type-s,20px)}
.mc-lean .mc-take__n{font-size:var(--type-xs,16px)}
.mc-lean .mc-take__row{height:19px}
.mc-lean .mc-take__sum{font-size:var(--type-xs,16px)}
.mc-kpic{flex:none;display:inline-grid;place-items:center;width:26px;height:26px}
.mc-kpic i{display:block;border-radius:50%;background:${INK}}
.mc-kpic.is-big i{width:24px;height:24px;background:#ffd21a;border:3px solid ${INK};box-sizing:border-box}
.mc-kpic.is-small i{width:11px;height:11px}
.mc-kpic[hidden]{display:none}
.mmk.mc-on[data-ui=lean] .mmk-caption{bottom:94px;font-size:var(--type-s,20px)}
@media (max-width:1150px){.mc-bal{max-width:260px}.mc-ltiles .mc-tile{max-width:200px}}
`;
// Lean balloons: lines over 12 words get a short twin here (stage25d leanLine); the bot run must leave window.__leanLong empty.
const LEAN_SAY = {   // lean: the instruction line says "make some noise" (one place)
  'Mic check! Hold the foil mic and make some noise.': 'Mic check! Hold the foil mic.',
};
// Lean: the one instruction line for each moment (the goal, never the keys; <= 8 words).
const GOAL = {
  jam: 'Jam! Make some noise with the pads.',
  listen: 'Listen to Quill read the line.',
  guided: 'Read it out loud and tap along.',
  scan: 'Read it out loud. Tap every beat.',
  miss: 'Which part of "{word}" is stronger?',
  missOne: 'Is "{word}" soft or STRONG?',
  voice: 'How should your voice end this line?',
  readIt: 'Read it that way to your Listener.',
  pulse: 'Read along. Tap when the lantern flashes.',
  goal: 'Pick one goal for this take.',
  ready: 'Hold your mic. Then go on air.',
  take: 'Read the poem. Tap the STRONG beats.',
  maker: 'Make two lines that rhyme.',
  mine: 'Read your line. Tap every beat.',
  own: 'Say your line. Tap every beat.',
};

const FALLBACK_POEM = {
  title: 'Harbor Lights', pattern: '01010101', stanzas: [[1, 2, 3, 4]],
  lines: [
    { n: 1, text: 'The harbor sleeps, the boats are still,', syl: ['The', 'har-', 'bor', 'sleeps,', 'the', 'boats', 'are', 'still,'], beat: '01010101', rhyme: 'A' },
    { n: 2, text: 'The moon is up behind the hill.', syl: ['The', 'moon', 'is', 'up', 'be-', 'hind', 'the', 'hill.'], beat: '01010101', rhyme: 'A' },
    { n: 3, text: 'A light comes on across the bay,', syl: ['A', 'light', 'comes', 'on', 'a-', 'cross', 'the', 'bay,'], beat: '01010101', rhyme: 'B' },
    { n: 4, text: 'To show the ships the safest way.', syl: ['To', 'show', 'the', 'ships', 'the', 'saf-', 'est', 'way.'], beat: '01010101', rhyme: 'B' },
  ],
};
const FALLBACK = {
  poems: { 'harbor-lights': FALLBACK_POEM },
  levels: [
    { id: 1, mode: 'scan', poem: 'harbor-lights', lines: [1], marks: 'shown', model: true, guided: true, newIdea: 'A line has soft and STRONG beats. Tap them as you say them.' },
    { id: 2, mode: 'scan', poem: 'harbor-lights', lines: [2], marks: 'hidden', model: 'on-request', newIdea: 'You can find the beat yourself by saying the words.' },
    { id: 3, mode: 'pulse', poem: 'harbor-lights', lines: [3, 4], bpm: 66, slowBpm: 54, windowMs: 350, needPerLine: 3, slowAfterTries: 2, newIdea: 'A steady beat helps your voice go smoothly.' },
    { id: 4, mode: 'takes', poem: 'harbor-lights', lines: 'all', takes: 3, newIdea: 'Every take gets a little smoother.',
      goalCards: [{ id: 'steady', label: 'Keep the beat steady, like a slow walk', listenerAsk: 'Did the beat stay steady?' }, { id: 'commas', label: 'Take a tiny pause at each comma', listenerAsk: 'Did you hear the tiny pauses?' }],
      steady: { maxRatio: 1.6, tapsPerLine: 4 } },
  ],
  feedbackLines: {
    mismatch: "Listen to '{word}' again. Which part is stronger?", match: 'Your beat matches the line. Soft, STRONG, four times.',
    countOff: 'This line has {n} syllables. You tapped {m}. Try it again.', pulseMiss: 'So close! Listen for one more round.',
    pulseSlow: "Let's slow the lantern down a little.", takeBetter: 'Lines {list} got steadier in this take.',
    takeSame: 'Takes {a} and {b} look alike. Smooth out one line.', listenerNotYet: 'Your Listener did not hear it yet. Try that line once more.',
  },
  hints: {
    scan: ['(Static hops onto the syllable to look at.)', 'Say the word slowly. Clap it. Which part is louder?', 'Listen: be-HIND. Small dot, then big dot.', 'Static taps this word. You finish the line.'],
    pulse: ['(Static bounces in time with the lantern.)', 'Whisper the line first. Tap only on the big words.', 'In line 1 the big words are har, sleeps, boats, still.', 'The lantern slows down. Static taps two beats.'],
    takes: ['(Static points at the widest gap in your last take.)', 'Pick one line that felt bumpy. Read just that line three times.', 'Take a tiny breath at each comma.', 'Listen to the line. Say it back. Then try again.'],
  },
  remix: {
    ask: 'Make two new lines for the sign-off. They must fit the beat and rhyme.',
    slots: [['The gulls', 'A bell', 'My boat'], ['are loud', 'will ring', 'is small'], ['above', 'tonight', 'below'],
      [{ text: 'the sea.', rhyme: 'ee' }, { text: 'with me.', rhyme: 'ee' }, { text: 'the bay.', rhyme: 'ay' }, { text: 'to stay.', rhyme: 'ay' }]],
    saveKey: 'signOffLines',
  },
  captions: { strong: 'BOOM (strong beat)', soft: 'tik (soft beat)', pulse: 'lantern pulse', onAir: 'ON AIR light comes on', lineLit: 'one harbor light comes on', stanzaDone: 'the lighthouse blinks once' },
};
const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICON = { lift: '↗', jump: '!', pause: ',', drop: '↘' };
const TILE_COL = ['#35dc8a', '#ffd21a', '#ff5068', '#8ec640', '#ff6a13', '#39c8ff'];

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
  const okCfg = cfgIn.poems && Array.isArray(cfgIn.levels) && cfgIn.levels.length && cfgIn.levels[0].mode;
  const C = okCfg ? cfgIn : FALLBACK;
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, C.captions || {});
  const hintsCfg = Object.assign({}, FALLBACK.hints, C.hints || {});
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const levels = C.levels;
  const coreLevels = levels.filter((l) => !l.optional);
  const isRemix = ctx.mode === 'remix';
  const RM = kit.reducedMotion;
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const readAloud = !!(kit.settings && kit.settings.readAloud);
  // easier controls: Slower stretches the lantern (bpm ÷ timeScale) and the tap window (× timeScale)
  const TS = () => (kit.settings && kit.settings.timeScale) || 1;
  const bpmOf = (lv) => (lv.bpm || 66) / TS(), slowBpmOf = (lv) => (lv.slowBpm || 54) / TS(), winOf = (lv) => ((lv.windowMs || 350) / 1000) * TS();
  const poemOf = (id) => C.poems[id] || Object.values(C.poems)[0];
  const lineOf = (poemId, n) => poemOf(poemId).lines.find((l) => l.n === n);
  const mainPoemId = Object.keys(C.poems)[0];
  const NLIGHTS = poemOf(mainPoemId).lines.length;

  // ── stage ──
  const LEAN = kit.ui === 'lean';                     // the lean screen (?ui=lean, docs/design/11 + 12)
  const S = createStage25d(root, kit, {
    frame: '#ffd21a', frameDark: '#9a6a00', frameInk: '#1f1a2e',   // ELA = banana clip (brand.css --path-ela)
    // one switch: tap-in-time and ON AIR moments scan a single key, so the switch is that key (timing stays exact);
    // lean: otherwise only the keys that are on the bar and do something right now
    scanKeys: () => (G.phase === 'pulse' || G.phase === 'take' ? ['space'] : G.phase === 'onairWait' || G.phase === 'takeReady' ? ['click']
      : LEAN ? ['left', 'right', 'space', 'click'].filter((k) => { const b = railBtn(k); return b && !b.hidden && !b.classList.contains('is-off'); }) : null),
    lean: true,                 // no face on the instruction line: Quill already stands on the radio boat (one face, one place)
    label: 'Story Harbor on a sunny day: a dock stage under string lights, a poem marquee, beat critters, Quill on the radio boat',
    rail: [
      { key: 'space', label: 'STRONG', color: '#e8112d' }, { key: 'right', label: 'SOFT', color: '#ffd21a' },
      { key: 'left', label: 'BACK', color: '#ffffff' }, { key: 'click', label: 'ON AIR', color: '#8ec640' },
    ],
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    pressSound: false,                    // the drum is the instrument here: no rail press notes on top of the beats
    hud: [{ id: 'lights', label: 'LIGHTS', value: `0/${NLIGHTS}` }, { id: 'streak', label: 'STREAK', value: null }, { id: 'take', label: 'TAKE', value: null }],
    camera: { fov: 26, tilt: 17, target: [0, 5.4, 0], fit: [33, 17.4], sway: 0.25 },
    ground: '#35dc8a',                    // the harbor water (docs/design/08 §6: a cyan water inlay)
  });
  const T = S.THREE;
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  if (S.lean) S.shell.classList.add('mc-lean');
  if (kit.el) kit.el.classList.add('mc-on');
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  // lean: STRONG and SOFT carry the dot they draw (big / small), so the key bar and the sign speak the same picture
  if (S.lean) for (const [k, cls] of [['space', 'is-big'], ['right', 'is-small']]) {
    const b = railBtn(k); if (!b) continue;
    const pe = document.createElement('span'); pe.className = 'mc-kpic ' + cls; pe.innerHTML = '<i></i>';
    b.insertBefore(pe, b.querySelector('.s25-tool__label'));
  }

  // ── the harbor diorama ──
  S.backdrop({ trees: false, clouds: 4 });
  // (daylight now, like the world: the old night stars stay built but hidden, and there is no moon)
  const stars = S.instanced(S.geo.sphere(0.22, 6), S.mat('#ffffff', { basic: true }), 70, { colors: true });
  stars.mesh.visible = false;
  const starPos = [];
  { const r = kit.rng('mic-stars'); for (let i = 0; i < 70; i++) starPos.push([r.range(-75, 75), r.range(18, 46), r.range(-70, -58), r.range(0.6, 1.4), r.range(0, 6)]); }

  // far shore: little houses with lit windows (two instanced draws)
  const houses = S.instanced(S.geo.box(1, 1, 1), S.mat('#ffffff'), 22, { colors: true });
  const windows = S.instanced(S.geo.box(0.7, 0.8, 0.1), S.mat('#ffe566', { basic: true }), 44);
  {
    const r = kit.rng('mic-town'); let w = 0;
    for (let i = 0; i < 22; i++) {
      const x = -44 + i * 4.1 + r.range(-0.6, 0.6), hh = r.range(2.2, 6.5), z = -27 - (i % 3) * 2.5, ww = r.range(2.4, 3.6);
      houses.set(i, x, hh / 2 - 0.4, z, ww, hh, 2.4, 0, ['#ffd21a', '#ffffff', '#ff6a13', '#e8112d', '#00b85c'][i % 5]);
      if (i % 2 === 0 || hh > 4.5) { windows.set(w++, x - ww * 0.22, hh * 0.62, z + 1.25); if (w < 44) windows.set(w++, x + ww * 0.22, hh * 0.35, z + 1.25); }
    }
    houses.count(22); houses.commit(); windows.count(w); windows.commit();
  }
  // lighthouse (right, far) with a sweeping beam
  const LH = S.group({ at: [-21, 0, -13] });
  S.cyl(1.6, 2.1, 2.4, { color: '#ffffff', parent: LH, at: [0, 1.2, 0] });
  S.cyl(1.35, 1.6, 2.4, { color: '#e8112d', parent: LH, at: [0, 3.6, 0] });
  S.cyl(1.15, 1.35, 2.4, { color: '#ffffff', parent: LH, at: [0, 6.0, 0] });
  S.cyl(1.0, 1.15, 2.2, { color: '#e8112d', parent: LH, at: [0, 8.3, 0] });
  const lhLamp = S.sphere(1.0, { parent: LH, at: [0, 10.0, 0], mat: S.mat('#fff3b8', { basic: true }) });
  S.cone(1.4, 1.3, { color: INK, parent: LH, at: [0, 11.4, 0], seg: 8 });
  const beam = new T.Mesh(S.geo.cone(3.6, 26, 12), S.mat('#fff3b8', { basic: true, transparent: true, opacity: 0.22 }));
  const beamPivot = S.group({ parent: LH, at: [0, 10, 0] });
  beam.rotation.z = -Math.PI / 2; beam.position.x = -13; beamPivot.add(beam);

  // moored boats out in the harbor, bobbing, with mast lights (three instanced draws)
  const MOOR = [[-12.5, -17, '#ff5068'], [-6, -20, '#35dc8a'], [1.5, -18, '#ffd21a'], [8.5, -21, '#8ec640'], [14, -16.5, '#ff6a13']];
  const hulls = S.instanced(S.geo.box(3.4, 1.0, 1.4, 0.4), S.mat('#ffffff'), MOOR.length, { colors: true });
  const sails = S.instanced(S.geo.cone(1.25, 3.4, 3), S.mat('#fff8f6'), MOOR.length);
  const masts = S.instanced(S.geo.cyl(0.08, 0.08, 4.2, 5), S.mat(INK), MOOR.length);
  const mastLights = S.instanced(S.geo.sphere(0.3, 8), S.mat('#ffffff', { basic: true }), MOOR.length, { colors: true });
  // the dock: a wide plank stage on pilings
  S.box(31, DOCK_Y, 9.4, { r: 0.25, color: '#b9733f', at: [0, DOCK_Y / 2, 0.6] });
  S.mat2d(30.4, 8.8, (g, w, hh) => {
    g.fillStyle = '#e0a067'; g.fillRect(0, 0, w, hh);
    g.strokeStyle = '#b77840'; g.lineWidth = 6;
    for (let y = 0; y < hh; y += 46) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = '#a5683a';
    for (let y = 23, k = 0; y < hh; y += 46, k++) for (let x = (k % 2) * 90 + 40; x < w; x += 180) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
    g.strokeStyle = '#e8112d'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, hh - 10);
  }, { at: [0, DOCK_Y + 0.01, 0.6], px: 40 });
  const pilings = S.instanced(S.geo.cyl(0.42, 0.42, 3.2, 10), S.mat('#7a4a2a'), 12);
  [-15.2, -10, -5, 0, 5, 10, 15.2].forEach((x, i) => pilings.set(i, x, 0.7, 5.3, 1, 1, 1));
  pilings.set(7, STATIC_X, 0.9, 2.1, 1.25, 1.15, 1.25);
  pilings.count(8); pilings.commit();
  // the riser the beat critters stand on (red, banana lip)
  S.box(24, RISER_Y - DOCK_Y, 3.4, { r: 0.18, color: '#e8112d', at: [0, (RISER_Y + DOCK_Y) / 2, CRIT_Z] });
  S.box(24.2, 0.16, 0.25, { color: '#ffd21a', at: [0, RISER_Y - 0.08, CRIT_Z + 1.72] });
  // harbor lights: twelve lamp posts along the back of the dock (the progress bar)
  const lampXs = Array.from({ length: NLIGHTS }, (_, k) => -12.1 + (24.2 / Math.max(1, NLIGHTS - 1)) * k);
  const posts = S.instanced(S.geo.cyl(0.13, 0.17, 2.6, 6), S.mat('#6f757c'), NLIGHTS);
  const bulbs = S.instanced(S.geo.sphere(0.44, 12), S.mat('#ffffff', { basic: true }), NLIGHTS, { colors: true });
  const halos = S.instanced(S.geo.sphere(0.8, 10), S.mat('#ffe566', { basic: true, transparent: true, opacity: 0.28 }), NLIGHTS);
  lampXs.forEach((x, k) => posts.set(k, x, DOCK_Y + 1.3, LAMP_Z));
  posts.count(NLIGHTS); posts.commit();
  // the sign's posts (sized to the DOM marquee in fitSign)
  const signPostL = S.box(0.55, 1, 0.55, { color: INK, at: [-9, 5, SIGN_Z] });
  const signPostR = S.box(0.55, 1, 0.55, { color: INK, at: [9, 5, SIGN_Z] });
  // string lights: poles at the ends, catenaries to the sign's top corners (one instanced draw)
  S.cyl(0.22, 0.26, 10.5, { color: INK, at: [-16.4, 5.2, -1.2] });
  S.cyl(0.22, 0.26, 10.5, { color: INK, at: [16.4, 5.2, -1.2] });
  const strBulbs = S.instanced(S.geo.sphere(0.26, 8), S.mat('#ffffff', { basic: true }), 110, { colors: true });
  let strings = [];
  // radio boat + Quill (right)
  const BOAT = S.group({ at: [QUILL_X + 0.6, 0, 1.6] });
  S.box(7.2, 1.5, 3.4, { r: 0.6, color: '#e8112d', parent: BOAT, at: [0, 0.55, 0] });
  S.box(7.4, 0.3, 3.5, { r: 0.12, color: '#ffffff', parent: BOAT, at: [0, 1.35, 0] });
  S.box(2.6, 2.0, 2.2, { r: 0.3, color: '#ffffff', parent: BOAT, at: [2.2, 2.45, -0.4] });
  S.box(1.6, 0.6, 0.12, { color: '#35dc8a', parent: BOAT, at: [2.2, 2.7, 0.72] });
  S.cyl(0.09, 0.09, 4.4, { color: INK, parent: BOAT, at: [2.6, 5.4, -0.6], seg: 6 });
  const antBall = S.sphere(0.32, { parent: BOAT, at: [2.6, 7.7, -0.6], mat: S.mat('#ff5068', { basic: true }) });
  const quill = S.sprite({ cast: 'quill', mood: 'happy', height: 4.9, at: [QUILL_X - 0.4, 1.45, 2.2] });
  // Static on his piling (left) + his kazoo
  const SH = { x: STATIC_X, y: 2.5, z: 2.3 };   // Static's home: his piling
  const stat = S.sprite({ cast: 'static', mood: 'happy', height: 2.3, at: [SH.x, SH.y, SH.z] });
  const kazoo = S.group({ at: [SH.x + 0.95, SH.y + 0.9, SH.z + 0.3] });
  S.cyl(0.16, 0.24, 1.1, { color: '#ffd21a', parent: kazoo, at: [0, 0, 0], seg: 10 }).rotation.z = Math.PI / 2;
  S.cyl(0.14, 0.14, 0.3, { color: '#ff5068', parent: kazoo, at: [0.05, 0.22, 0], seg: 8 });
  kazoo.visible = false;
  // the foil mic on its stand (the player's EARTH, in the world)
  const MIC = S.group({ at: [MIC_X, DOCK_Y, 2.9] });
  S.cyl(0.9, 1.0, 0.25, { color: INK, parent: MIC, at: [0, 0.12, 0], seg: 14 });
  S.cyl(0.11, 0.11, 2.8, { color: '#5f5f6b', parent: MIC, at: [0, 1.5, 0], seg: 8 });
  const micBodyMat = S.mat('#c5c9ce').clone();
  const micHead = new T.Mesh(S.geo.sphere(0.72, 14), micBodyMat); micHead.position.set(0, 3.45, 0); MIC.add(micHead);
  S.cyl(0.36, 0.46, 1.0, { color: '#e3e6ec', parent: MIC, at: [0, 2.75, 0], seg: 10 });
  S.box(1.62, 0.12, 1.62, { color: '#9ea3a8', parent: MIC, at: [0, 3.45, 0] }).rotation.y = Math.PI / 4;
  const micPill = S.pin('FOIL MIC = EARTH', [MIC_X - 0.6, DOCK_Y, 4.6], { cls: 's25-pill s25-pill--ink mc-micpill', anchor: 'center' });
  if (S.lean) micPill.show(false);        // lean: the mic is plain to see; the jam's first balloon says to hold it
  // a gull (billboard sprite, open beak to squawk) that drops in when the beat goes off
  const gull = S.sprite({ w: 256, h2: 256, height: 2.4, bob: 0.03, at: [26, 14, 1], draw: drawGull });
  gull.setMood('shut');
  const lantern = { k: 0 };

  // ── beat critters (instanced bodies + shared eyes) and the harbor crowd ──
  const crit = [];
  for (let i = 0; i < NMAX; i++) crit.push({ i, x: -10 + i * 2.2, tx: -10 + i * 2.2, y: 0, vy: 0, sq: 0, sv: 0, size: 0.9, ts: 0.9, mark: null, awake: false, shown: i < 8, blink: 1 + Math.random() * 4, bl: 0, wob: 0, col: CRIT[i] });
  const CROWD = [
    { x: -7.2, y: -0.2, z: -5.6, r: 1.0, c: '#39c8ff', sy: 1.3, kind: 'seal' }, { x: 3.4, y: -0.2, z: -5.8, r: 0.9, c: '#9be7ff', sy: 1.25, kind: 'seal' },
    { x: -7.4, y: DOCK_Y, z: 3.9, r: 0.62, c: '#ff9450', sy: 0.7, kind: 'crab' }, { x: 8.2, y: DOCK_Y, z: 3.9, r: 0.62, c: '#ff6a13', sy: 0.7, kind: 'crab' },
    { x: 9.8, y: -0.2, z: -5.4, r: 1.0, c: '#9be7ff', sy: 1.3, kind: 'seal' }, { x: -15.6, y: 0.15, z: 6.8, r: 0.85, c: '#39c8ff', sy: 1.25, kind: 'seal' },
    { x: -2.2, y: -0.2, z: -5.2, r: 0.62, c: '#ff5068', sy: 1.0, kind: 'fish' }, { x: 15.8, y: 0.15, z: 6.9, r: 0.75, c: '#ffd21a', sy: 1.0, kind: 'fish' },
  ].filter((c) => !S.lean || c.z < 0).map((c, k) => Object.assign(c, { k, hop: 0, vy: 0, yy: 0, bl: 0, blink: 1 + k * 0.7 }));
  const bodies = S.instanced(S.geo.sphere(0.62, 16), S.mat('#ffffff'), NMAX + CROWD.length * 3, { colors: true });
  const whites = S.instanced(S.geo.sphere(0.15, 8), S.mat('#ffffff', { basic: true }), (NMAX + CROWD.length) * 2);
  const pupils = S.instanced(S.geo.sphere(0.085, 6), S.mat(INK, { basic: true }), (NMAX + CROWD.length) * 2);
  const shadows = S.blobs(NMAX + 4);
  const ripples = S.instanced(S.geo.cyl(1, 1, 0.04, 20), S.mat('#ffffff', { basic: true, transparent: true, opacity: 0.4 }), 16, { colors: true });
  const glints = [];
  { const r = kit.rng('mic-glint'); for (let i = 0; i < 16; i++) glints.push({ x: r.range(-30, 30), z: i % 2 ? r.range(5.8, 12) : r.range(-22, -7), s: r.range(0.8, 2.2), v: r.range(0.3, 0.9), p: r.range(0, 6) }); }

  // ── DOM: marquee, bubbles, legend ──
  const marq = document.createElement('div'); marq.className = 'mc-marq';
  marq.innerHTML = '<div class="mc-head"><span class="mc-where"></span><span class="mc-mid"></span><span class="mc-onair">ON AIR</span></div><div class="mc-body"></div>';
  const whereEl = marq.querySelector('.mc-where'), midEl = marq.querySelector('.mc-mid'), onAirEl = marq.querySelector('.mc-onair'), bodyEl = marq.querySelector('.mc-body');
  const SIGN_POS = new T.Vector3(0, 12.85, SIGN_Z);
  const marqPin = S.pin(marq, SIGN_POS, { anchor: 'top' });
  const qb = document.createElement('div'); qb.className = 's25-bubble mc-quill';
  qb.innerHTML = '<span class="s25-bubble__who">QUILL</span><span class="mc-say"></span>';
  const qSay = qb.querySelector('.mc-say');
  const qOpts = { anchor: 'bottom', offset: [0, 0] };
  const QB_AT = [QUILL_X - 0.4, 6.05, 2.2];
  const qPin = S.pin(qb, QB_AT, qOpts);
  const sb = document.createElement('div'); sb.className = 's25-bubble mc-static';
  sb.innerHTML = '<span class="s25-bubble__who">STATIC</span><span class="mc-say"></span>';
  const sSay = sb.querySelector('.mc-say');
  const sPin = S.pin(sb, () => new T.Vector3(stat.obj.position.x + 1.6, 5.2, stat.obj.position.z), { anchor: 'bottom' }); sPin.show(false);
  const legend = document.createElement('div'); legend.className = 'mc-legend';
  const legendPin = S.pin(legend, [0, DOCK_Y, 5.6], { anchor: 'center' });
  const arrowPin = S.pin('↓', [0, 0, 0], { cls: 'mc-arrow', anchor: 'bottom' }); arrowPin.show(false);
  // lean: no key legend on the dock (the key bar says it); ONE talk balloon, with its tail on Quill, in the free column
  // right of the sign. Static's hint lines go there too (one voice, one place); Static acts them out in the scene.
  const qbal = document.createElement('div'); qbal.className = 's25-bubble mc-bal'; qbal.innerHTML = '<span></span>';
  const qBalT = qbal.firstChild;
  const qBalPin = S.pin(qbal, () => new T.Vector3(QUILL_X - 0.4, 6.0, 2.2), { anchor: 'bottom', offset: [-40, -20] });
  qBalPin.baseX = -40;
  // (the pin stays placed every frame; only the balloon hides, so it never flashes at a stale spot when it comes back)
  for (const pn of [qBalPin]) { pn.show = (on = true) => { pn.inner.style.display = on ? '' : 'none'; pn.tagOn = !!on; return pn; }; pn.show(false); pn.el.style.zIndex = '6'; }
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
    if (dx !== cur || !pn.tailSet) {
      pn.o.offset = [pn.baseX + dx, off[1]]; pn.tailSet = true;
      inner.style.setProperty('--tail', `${Math.max(-(r.width / 2 - 24), Math.min(r.width / 2 - 24, -(pn.baseX + dx)))}px`);
    }
  }
  if (S.lean) { legendPin.show(false); qPin.show(false); sPin.show(false); S.onFrame(() => keepInView(qBalPin, qbal)); }

  // ── game state ──
  const G = {
    phase: 'boot', li: 0, k: 0, L: null, lit: new Set(), streak: 0, completed: false, level6: false, results: {}, takes: [],
    jamT: 0, jamTaps: 0, jamDone: false, rung: 0, rungAt: -99, hintsUsed: 0, idle: 0, busy: false, choose: null, pulse: null, take: null,
    sSay: 0, qSay: 0, moodT: 0, layer: 0, twistN: 0, inset: null, remix: null, own: null, statPoint: 0,
  };
  let run = 0, alive = true;

  /** How long a lean balloon stays up (game ms): long enough to read it twice. */
  const balMs = (t) => Math.min(6500, 2600 + String(t || '').length * 55);
  function say(text, mood, hold) {
    if (S.lean) {
      const t = leanLine(text || '', LEAN_SAY);
      if (mood) setMood(mood, hold);
      if (!t) { S.voice.hide('quill'); return; }
      S.voice.say('quill', { on: () => { qBalT.textContent = t; qBalPin.show(true); qbal.classList.remove('is-new'); void qbal.offsetWidth; qbal.classList.add('is-new'); },
        off: () => qBalPin.show(false) }, hold ? Math.max(hold * 1000, balMs(t)) : balMs(t));
      hud.describe(t);
      return;
    }
    qSay.textContent = text || '';
    qPin.show(!!text);
    qb.classList.remove('is-new'); void qb.offsetWidth; qb.classList.add('is-new');
    if (mood) setMood(mood, hold);
    if (text) hud.describe(text);
    const my = ++G.qSay;
    if (text && hold) kit.after(hold * 1000, () => { if (G.qSay === my) qPin.show(false); });
  }
  function setMood(m, hold = 2.4) { quill.setMood(m); G.moodT = hold; }
  function staticSay(text, ms = 4000) {
    if (S.lean) { if (text) say(text); return; }   // lean: one balloon (Quill's); Static acts it out
    sSay.textContent = text || ''; sPin.show(!!text);
    if (text) { const my = ++G.sSay; kit.after(ms, () => { if (G.sSay === my) sPin.show(false); }); }
  }
  /** A line only the default screen shows: in lean the instruction line already says it. */
  function dSay(text, mood, hold) { if (S.lean) { if (mood) setMood(mood, hold); return; } say(text, mood, hold); }
  /** Lean: the goal right now on the instruction line (never the keys). */
  function ask(key, o = {}) {
    if (!S.lean) return;
    const t = GOAL[key] != null ? fill(GOAL[key], o) : key;
    S.instruct(t, { read: () => sfx.say(t) });
  }
  // ── lean key bar: keycap + one verb; keys that do nothing right now leave the bar ──
  function leanKey(key, label, { hide = false, off = false } = {}) {
    const b = railBtn(key); if (!b) return;
    if (b.hidden !== hide) b.hidden = hide;
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    const pe = b.querySelector('.mc-kpic'); if (pe) pe.hidden = !(label === 'STRONG' || label === 'SOFT');
    S.rail.off(key, !!off);
  }
  function leanRail() {
    if (!S.lean) return;
    const ph = G.phase, lv = levels[G.li] || {};
    const set = (l, r, sp, ck, hint) => {
      leanKey('left', l || '', { hide: !l }); leanKey('right', r || '', { hide: !r });
      leanKey('space', sp || '', { hide: !sp, off: G.busy && (ph === 'scan' || ph === 'take') }); leanKey('click', ck || '', { hide: !ck });
      S.hintKey(!!hint);
    };
    if (S.cardOpen || (kit.cards && kit.cards.open) || ph === 'card' || ph === 'done' || ph === 'boot') return set(null, G.cardRight, G.cardLabel, null, false);
    if (G.choose) return set(G.choose.n > 1 ? 'BACK' : null, G.choose.n > 1 ? 'NEXT' : null, 'PICK', null, false);
    switch (ph) {
      case 'jam': return set(null, 'SOFT', 'STRONG', 'MIC', true);
      case 'model': case 'judge': case 'won': return set('BACK', 'SOFT', 'STRONG', null, false);
      case 'scan': return set('BACK', 'SOFT', 'STRONG', lv.model === 'on-request' && !G.remix ? 'HEAR IT' : null, !G.remix);
      case 'pulse': return set('AGAIN', null, 'TAP', null, true);
      case 'onairWait': return set(null, null, null, 'I READ IT', false);
      case 'takeReady': return set(null, null, null, 'ON AIR', true);
      case 'take': return set('AGAIN', null, 'TAP', null, true);
      case 'maker': return set('BACK', 'NEXT', 'CHANGE', 'CHECK', false);
      case 'own': return set('BACK', 'SOFT', 'STRONG', 'DONE', false);
      default: return set(null, null, null, null, false);
    }
  }
  /** Lean: a card is about to take the floor: no stale goal or balloon; the bar shows the card's own keys. */
  function leanCard(label, right) {
    if (!S.lean) return;
    S.instruct(''); S.progress(null); S.voice.clear();
    G.cardLabel = label; G.cardRight = right || null;
    leanRail();
  }
  function setLegend(items) {
    if (S.lean) { leanRail(); return; }
    legend.innerHTML = items.map((it) => `<span class="s25-pill${it.glow ? ' is-glow' : ''}" data-k="${it.key}"><span class="s25-key">${S.keycap(it.key)}</span>${esc(it.label)}${it.dot ? ` <em class="${it.dot}"></em>` : ''}</span>`).join('');
  }
  function glowLegend(key) { for (const p of legend.querySelectorAll('.s25-pill')) p.classList.toggle('is-glow', p.dataset.k === key); for (const k of ['space', 'right', 'left', 'click']) S.rail.glow(k, k === key); }
  const SCAN_LEGEND = [{ key: 'space', label: 'STRONG', dot: 'big' }, { key: 'right', label: 'soft', dot: 'small' }, { key: 'left', label: 'BACK' }];

  // ── sounds (quiet: the loudest thing in the room should be children reading) ──
  // The beat is a little hand drum, and its two voices teach the meter by ear: STRONG is the drum's head struck in
  // the middle (low, round, long, ~12 dB louder, a slap on top), soft is a tap on its wooden rim (high, dry, short).
  // o.at schedules on the audio clock (the lantern); o.echo is the harbor's echo (no click, duller, more room).
  const V = gameVoices(sfx);
  function boomV(g = 1, o = {}) {
    V.play('drum', ({ T, N }) => {
      T({ f: 196, f1: 118, pt: 0.07, a: 0.001, d: o.echo ? 0.26 : 0.34, g: 0.27 });                   // the head
      T({ type: 'triangle', f: 392, f1: 250, pt: 0.05, a: 0.001, d: 0.14, g: o.echo ? 0.16 : 0.26 });    // shell: carries on a laptop
      N({ color: 'pink', d: 0.07, g: o.echo ? 0.18 : 0.36, filt: { type: 'bp', f: o.echo ? 750 : 1000, q: 1.1 } });   // the hand
      if (!o.echo) N({ d: 0.008, g: 0.2, filt: { type: 'hp', f: 2800 } });                              // the skin's snap
    }, { gain: g, at: o.at, rev: o.echo ? 0.5 : 0.12 });
  }
  function tikV(g = 1, o = {}) {
    V.play('drum', ({ T, N }) => {
      T({ f: 1180, a: 0, d: 0.045, g: 0.11 });
      T({ f: 1770, a: 0, d: 0.025, g: o.echo ? 0.02 : 0.045 });
      N({ d: 0.009, g: o.echo ? 0.06 : 0.13, filt: { type: 'bp', f: 2900, q: 1.5 } });
    }, { gain: g, at: o.at, rev: o.echo ? 0.5 : 0.05 });
  }
  // (lean: no caption per tap: the critter's jump and the dot already show every beat)
  function boom(g = 1, o) { boomV(g, o); if (!S.lean) hud.caption(caps.strong, 600); }
  function tik(g = 1, o) { tikV(g, o); if (!S.lean) hud.caption(caps.soft, 500); }
  /** The harbor echoes a matched line back: the same STRONG / soft pattern, softer, the critters hopping with it. */
  function echoLine(L) {
    const beat = String(L.beat || ''), gap = Math.min(0.15, 0.95 / Math.max(1, beat.length));
    beat.split('').forEach((b, i) => {           // one voice at a time (scheduling them all at once would crowd the voice budget)
      kit.after(300 + i * gap * 1000, () => {
        if (G.L !== L) return;
        if (b === '1') boomV(0.42, { echo: true }); else tikV(0.55, { echo: true });
        critHop(i, b === '1'); bounceCol(i, b === '1'); dotEcho(i);
      });
    });
    hud.caption('the harbor echoes your beat: BOOM tik tik BOOM', 1500);
  }
  function squawk() {
    V.play('world', ({ T, N }) => {
      for (const [at, f] of [[0, 1260], [0.16, 1180]]) {                                               // "kyow-kyow"
        T({ type: 'sawtooth', f, f1: f * 0.66, pt: 0.13, a: 0.008, d: 0.12, g: 0.11, at, filt: { type: 'bp', f: 1750, q: 2.6 }, vib: { rate: 26, cents: 55 } });
        T({ f: f * 2, f1: f * 1.3, pt: 0.12, a: 0.006, d: 0.08, g: 0.03, at });
        N({ d: 0.03, g: 0.05, at, filt: { type: 'bp', f: 3200, q: 1.4 } });
      }
    }, { extra: true, gain: 2.6 });
    hud.caption('SQUAWK! (a gull)', 900);
  }
  function kazooWah() {
    V.play('world', ({ T }) => {
      T({ type: 'sawtooth', f: 330, f1: 311, pt: 0.24, a: 0.02, h: 0.1, d: 0.14, g: 0.11, filt: { type: 'bp', f: 700, f1: 1500, ft: 0.1, q: 2.2 }, vib: { rate: 6, cents: 22 } });
      T({ type: 'sawtooth', f: 300, f1: 208, pt: 0.46, a: 0.02, h: 0.18, d: 0.3, g: 0.11, at: 0.28, filt: { type: 'bp', f: 1500, f1: 600, ft: 0.4, q: 2.2 }, vib: { rate: 5, cents: 40 } });
    }, { gain: 2.4 });
    hud.caption("wah-wah (Static's kazoo)", 1100);
  }
  /** The radio boat's horn: two reeds a fifth apart, a slow breath in (docs/design/09 §3.3 "foghorn"). */
  function horn() {
    V.play('world', ({ S, N }) => {
      S({ type: 'sawtooth', f: 131, a: 0.07, s: 0.42, r: 0.22, g: 0.075, filt: { type: 'lp', f: 760, q: 0.8 }, vib: { rate: 4.5, cents: 6, delay: 0.1 } });
      S({ type: 'sawtooth', f: 196, a: 0.09, s: 0.4, r: 0.22, g: 0.05, filt: { type: 'lp', f: 900, q: 0.8 } });
      N({ color: 'pink', a: 0.06, h: 0.32, d: 0.2, g: 0.05, filt: { type: 'bp', f: 520, q: 0.9 } });
    }, { extra: true, rev: 0.25 });
    hud.caption('the boat horn toots', 900);
  }
  /** Mic check: two finger taps on the foil mic, each answered by the harbor PA's echo (no squeal). */
  function micThump() {
    V.play('feedback', ({ T, N }) => {
      for (const at of [0, 0.3]) {
        T({ f: 170, f1: 100, pt: 0.05, a: 0.001, d: 0.08, g: 0.2, at });
        T({ type: 'triangle', f: 420, f1: 280, pt: 0.03, a: 0.001, d: 0.05, g: 0.16, at });
        N({ d: 0.03, g: 0.26, at, filt: { type: 'bp', f: 1100, q: 0.8 } });
        for (let k = 1; k <= 3; k++) {                                                                    // the echo across the water
          const e = at + k * 0.16, v = Math.pow(0.42, k);
          N({ d: 0.035, g: 0.2 * v, at: e, filt: { type: 'bp', f: 700, q: 1.2 } });
        }
      }
      T({ f: 1320, f1: 1400, pt: 0.6, a: 0.12, d: 0.45, g: 0.02, at: 0.35, vib: { rate: 5, cents: 12 } });  // a soft ring, never a squeal
    }, { rev: 0.35 });
  }
  /** Jam ← : a little record scratch (back and forth), not a siren. */
  function scratch() {
    V.play('world', ({ N, T }) => {
      N({ d: 0.09, g: 0.16, filt: { type: 'bp', f: 2600, f1: 900, ft: 0.09, q: 2 } });
      N({ d: 0.1, g: 0.13, at: 0.1, filt: { type: 'bp', f: 800, f1: 2200, ft: 0.1, q: 2 } });
      T({ type: 'triangle', f: 620, f1: 240, pt: 0.09, d: 0.09, g: 0.07 });
      T({ type: 'triangle', f: 240, f1: 520, pt: 0.1, d: 0.1, g: 0.06, at: 0.1 });
    }, { gain: 1.5 });
  }
  /** Scenery for the twists: a few soft firework pops far over the water. */
  function fireworks() {
    V.play('world', ({ N, T, r }) => {
      for (let k = 0; k < 3; k++) {
        const at = k * 0.2 + r() * 0.06;
        N({ d: 0.05, g: 0.16, at, filt: { type: 'bp', f: 900 + r() * 500, q: 0.9 } });
        T({ f: 220, f1: 130, pt: 0.05, d: 0.06, g: 0.08, at });
        N({ color: 'pink', a: 0.02, d: 0.12, g: 0.05, at: at + 0.05, filt: { type: 'hp', f: 3800 } });   // the crackle after
      }
    }, { extra: true, rev: 0.4 });
    hud.caption('fireworks pop', 800);
  }
  // Reading mode (music bed only, low) while the child reads the poem; the lantern and takes keep their own drum.
  let readHeld = false;
  function readingHold(on) {
    const E = sfx.engine; on = !!on && alive;
    if (on === readHeld || !E || !E.music) return;
    readHeld = on; try { E.music.reading(on); } catch (_) { /* no music */ }
  }
  const READ_PHASES = new Set(['model', 'scan', 'judge', 'won', 'choose', 'onairWait', 'pulse', 'takeReady', 'take', 'takeCard', 'own', 'maker']);
  /** The focus bed's beat drives the string lights and the crowd (no home-made drum loop on top of the music). */
  function onMusicBeat(fn) {
    const E = sfx.engine; if (!E || !E.music || !E.music.onStep) return () => {};
    return E.music.onStep((s) => {
      const spb = Math.max(1, Math.round(60 / Math.max(1, E.music.bpm || 60) / Math.max(0.01, s.stepDur || 0.1)));
      if (s.step % spb) return;
      setTimeout(() => { if (alive) fn(s.step === 0); }, Math.max(0, (s.time - E.now) * 1000));
    });
  }

  // ── marquee rendering ──
  let fs = 36;
  function head(left, onAir) { whereEl.innerHTML = left || ''; onAirEl.classList.toggle('is-on', !!onAir); }
  function setMid(html) { midEl.innerHTML = html || ''; }
  /** Build a line of syllable columns. opts: { poemRow, youRow, ruler, rings } */
  function renderLine(L, o = {}) {
    L.o = o;
    const rows = [];
    const lab = `<div class="mc-lab"><span class="mc-lab__chip"></span>${o.poemRow ? '<span>POEM</span>' : ''}${o.youRow ? '<span>YOU</span>' : ''}</div>`;
    const cols = L.syl.map((s, i) => {
      let txt = esc(s.replace(/-$/, ''));
      if (i === L.syl.length - 1) txt = txt.replace(/([.,!?:;]+)$/, '<span class="mc-punct">$1</span>');
      return `<div class="mc-col${/-$/.test(s) ? ' is-join' : ''}" data-i="${i}"><div class="mc-chip">${txt}</div>${o.poemRow ? '<div class="mc-dot mc-dot--poem"><i></i></div>' : ''}${o.youRow ? '<div class="mc-dot mc-dot--you"><i></i></div>' : ''}</div>`;
    }).join('');
    // (lean: the row labels only when there are two rows to tell apart)
    rows.push(`<div class="mc-line" style="--fs:${fs}px">${(S.lean ? o.poemRow && o.youRow : o.poemRow || o.youRow) ? lab : ''}${cols}</div>`);
    if (o.ruler) rows.push('<div class="mc-rrow"><span class="mc-lab1">TAPS</span><div class="mc-ruler"></div></div>');
    if (o.rings) rows.push(`<div class="mc-rings">${'<div class="mc-ring"></div>'.repeat(o.rings)}</div>`);
    bodyEl.innerHTML = rows.join('');
    if (!RM && o.slide !== false) bodyEl.animate && bodyEl.animate([{ transform: 'translateX(70px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'ease-out' });
    L.cols = Array.from(bodyEl.querySelectorAll('.mc-col'));
    L.lineEl = bodyEl.querySelector('.mc-line');
    // fit: shrink the reading size only as far as 28 px
    sizeSign();
    const maxW = Math.max(400, marqW - 60);
    let f = 46;
    L.lineEl.style.setProperty('--fs', f + 'px');
    const fMin = S.lean ? 24 : 28;                // lean: the sign is narrower (Quill's column is beside it)
    while (L.lineEl.scrollWidth > maxW && f > fMin) { f -= 2; L.lineEl.style.setProperty('--fs', f + 'px'); }
    fs = f;
    for (let i = 0; i < NMAX; i++) { const c = crit[i]; c.shown = i < L.syl.length; }
    alignSoon = 2;
    updateLine();
  }
  function updateLine() {
    const L = G.L; if (!L || !L.cols) return;
    L.cols.forEach((col, i) => {
      const cur = G.phase === 'scan' && i === L.cursor;
      col.classList.toggle('is-cur', cur);
      col.classList.toggle('is-later', i > L.cursor && G.phase === 'scan');
      const pd = col.querySelector('.mc-dot--poem'), yd = col.querySelector('.mc-dot--you');
      if (pd) {
        const show = L.poemShow ? L.poemShow[i] : true;
        pd.className = 'mc-dot mc-dot--poem' + (show ? (L.beat[i] === '1' ? ' is-strong' : '') : ' is-q');
      }
      if (yd) {
        const m = L.marks[i];
        yd.className = 'mc-dot mc-dot--you' + (m == null ? ' is-none' : m === '1' ? ' is-strong' : '') + (L.given && L.given[i] ? ' is-given' : '');
      }
    });
  }
  function bounceCol(i, big) {
    const L = G.L; if (!L || !L.cols || !L.cols[i]) return;
    const c = L.cols[i];
    c.classList.remove('is-bounce', 'is-bounce-big'); void c.offsetWidth; c.classList.add(big ? 'is-bounce-big' : 'is-bounce');
  }
  /** The echo's picture: a soft banana ring breathes out of the syllable's beat dot (an outline with less motion). */
  function dotEcho(i) {
    const L = G.L, c = L && L.cols && L.cols[i];
    const d = c && (c.querySelector('.mc-dot--poem') || c.querySelector('.mc-dot--you'));
    if (!d) return;
    d.classList.remove('is-echo'); void d.offsetWidth; d.classList.add('is-echo');
    kit.after(600, () => d.classList.remove('is-echo'));
  }

  // ── sizing: the marquee, the sign posts, the string lights, critters under their syllables ──
  let marqW = 900, alignSoon = 0;
  function screenToWorld(px, py, z) {
    const v = new T.Vector3(px / vwPx() * 2 - 1, -(py / vhPx()) * 2 + 1, 0.5).unproject(S.camera);
    const o = S.camera.position, d = v.sub(o), t = (z - o.z) / d.z;
    return new T.Vector3(o.x + d.x * t, o.y + d.y * t, z);
  }
  const vwPx = () => S.view.clientWidth || 1, vhPx = () => S.view.clientHeight || 1;
  /** The sign's width (and, in lean, its place left of Quill's column). renderLine calls it first, so the poem fits. */
  function sizeSign() {
    let offX = 0;
    if (S.lean) {
      // lean: the sign stands left of the column over Quill (her and Static's balloons live there), so a balloon never
      // covers the poem; it keeps a small margin on the left
      const head = S.project([QUILL_X - 0.4, 6.0, 2.2]).x, balW = (window.innerWidth || 1280) <= 1150 ? 260 : 330;   // = .mc-bal max-width
      const balL = Math.min(head - 40 - balW / 2, vwPx() - 10 - balW), right = balL - 26, left = 22;   // 26: the sign's bulb ring
      marqW = Math.round(Math.max(520, Math.min(980, right - left)));
      offX = Math.round(left + marqW / 2 - S.project(SIGN_POS).x);
      marqPin.o.offset = [offX, 0];
    } else marqW = Math.round(Math.min(980, vwPx() * 0.8));
    marq.style.width = marqW + 'px';
    return offX;
  }
  function fitSign() {
    const offX = sizeSign();
    const top = S.project(SIGN_POS); top.x += offX;
    const bl = screenToWorld(top.x - marqW / 2 + 40, top.y + marq.offsetHeight, SIGN_Z);
    const br = screenToWorld(top.x + marqW / 2 - 40, top.y + marq.offsetHeight, SIGN_Z);
    const tr = screenToWorld(top.x + marqW / 2, top.y, SIGN_Z), tl = screenToWorld(top.x - marqW / 2, top.y, SIGN_Z);
    const hgt = Math.max(1, bl.y - DOCK_Y + 0.3);
    for (const [p, x] of [[signPostL, bl.x], [signPostR, br.x]]) { p.geometry = S.geo.box(0.55, hgt, 0.55); p.position.set(x, DOCK_Y + hgt / 2 - 0.3, SIGN_Z); }
    strings = [[[-16.4, 10.3, -1.2], [tl.x + 0.6, tl.y - 0.2, SIGN_Z], 1.6], [[tr.x - 0.6, tr.y - 0.2, SIGN_Z], [16.4, 10.3, -1.2], 1.6],
      [[-16.4, 10.0, -1.2], [-26, 6, -6], 1.2], [[16.4, 10.0, -1.2], [QUILL_X + 3.2, 7.6, 1.0], 1.4], [[-16.4, 10.1, -1.2], [16.4, 10.1, -1.2], 3.3, 30]];
  }
  function alignCritters() {
    const L = G.L;
    const n = L ? L.syl.length : 8;
    const rowY = S.project([0, RISER_Y + 0.6, CRIT_Z]).y;
    if (S.lean && L && L.cols && L.cols.length && G.phase !== 'jam') {
      // lean: the sign stands left of Quill's column, so the critters keep the chips' order and spacing across the riser
      const cx = L.cols.map((col) => { const r = col.querySelector('.mc-chip').getBoundingClientRect(); return r.left + r.width / 2; });
      const c0 = cx[0], cN = cx[cx.length - 1];
      if (cN > c0) cx.forEach((c, i) => { crit[i].tx = -10.2 + 20.4 * (c - c0) / (cN - c0); });
    } else if (L && L.cols && L.cols.length && G.phase !== 'jam') {
      const vr = S.view.getBoundingClientRect();
      L.cols.forEach((col, i) => {
        const r = col.querySelector('.mc-chip').getBoundingClientRect();
        if (!r.width) return;
        crit[i].tx = Math.max(-11.2, Math.min(11.2, screenToWorld(r.left + r.width / 2 - vr.left, rowY, CRIT_Z).x));
      });
    } else for (let i = 0; i < n; i++) crit[i].tx = -9.1 + (18.2 / Math.max(1, n - 1)) * i;
  }

  // ── critters ──
  function critSet(i, mark, { hop = true, quiet = false } = {}) {
    const c = crit[i]; if (!c) return;
    c.mark = mark; c.awake = mark != null;
    c.ts = mark === '1' ? 1.28 : mark === '0' ? 0.66 : 0.9;
    if (hop && mark != null) critHop(i, mark === '1');
    if (!quiet && mark === '1') boom(); else if (!quiet && mark === '0') tik();
  }
  function critHop(i, big) {
    const c = crit[i]; if (!c) return;
    if (RM) { c.sv += big ? 4 : 2; return; }
    c.vy = big ? 9.5 : 5; c.sv -= big ? 7 : 4;
    if (big) S.burst(new T.Vector3(c.x, RISER_Y + 0.4, CRIT_Z + 0.6), { count: 8, up: 4, speed: 3, size: 0.7, colors: [c.col, '#ffffff'] });
  }
  function critsReset() { for (const c of crit) { c.mark = null; c.awake = false; c.ts = 0.9; c.wob = 0; } }
  function crowdCheer(big = 1) { CROWD.forEach((c, k) => kit.after(RM ? 0 : k * 40, () => { c.vy = RM ? 0 : 5 * big + (k % 3); c.bl = 0; })); }
  function crowdBop() { if (RM) return; for (const c of CROWD) c.vy = Math.max(c.vy, 1.6); }

  // ── the harbor lights ──
  function lightLamp(n, poemId) {
    if (poemId !== mainPoemId || G.lit.has(n)) return;
    G.lit.add(n);
    const x = lampXs[n - 1];
    S.burst(new T.Vector3(x, DOCK_Y + 2.8, LAMP_Z + 0.4), { count: 22, up: 6, colors: ['#ffe566', '#ffffff', '#ffd6d0'] });
    hud.caption(caps.lineLit, 1400);
    S.hud.set('lights', `${G.lit.size}/${NLIGHTS}`); S.hud.flash('lights');
  }
  function stanzaCheck(poemId, n) {
    const P = poemOf(poemId);
    const st = (P.stanzas || []).find((s) => s.includes(n));
    if (!st || poemId !== mainPoemId || !st.every((m) => G.lit.has(m)) || G.stanzasDone.has(st[0])) return false;
    G.stanzasDone.add(st[0]);
    kit.after(1150, () => sfx.play('bell'));                       // as the line's echo ends: the lighthouse bell, once
    hud.caption(caps.stanzaDone, 1600);
    G.lhBlink = 1.4;
    return true;
  }
  G.stanzasDone = new Set();

  // ── flow ──
  function start() {
    const my = ++run;
    hud.level(0, 0);
    if (isRemix) return remixStart(my);
    if (ctx.level > 1 || G.jamDone) { G.li = Math.min(levels.length - 1, Math.max(0, (ctx.level || 1) - 1)); preLight(G.li); return levelStart(my); }
    jam();
  }
  /** Starting on a later level (?level=): the lines of the earlier levels are already lit. */
  function preLight(li) {
    for (let k = 0; k < li; k++) { const lv = levels[k]; if (Array.isArray(lv.lines) && lv.poem === mainPoemId) lv.lines.forEach((n) => G.lit.add(n)); }
    S.hud.set('lights', `${G.lit.size}/${NLIGHTS}`);
  }

  // Toy first (v2): a free jam. Every key makes the stage do something.
  function jam() {
    G.phase = 'jam'; G.jamT = 0; G.jamTaps = 0; G.L = null;
    hud.title(`${qTitle} · free jam`);
    head('<b>FREE JAM</b>Story Harbor Radio');
    setMid('');
    // lean: only the beat tape on the sign (the key bar says which key does what; the top bar says the name)
    bodyEl.innerHTML = S.lean ? '<div class="mc-jam"><div class="mc-tick"></div></div>'
      : '<div class="mc-jam"><div class="mc-jam__t">MIC CHECK!</div><div class="mc-jam__say"><span class="s25-key">SPACE</span> = BOOM &nbsp; <span class="s25-key">→</span> = tik &nbsp; any key = noise!</div><div class="mc-tick"></div></div>';
    for (let i = 0; i < NMAX; i++) crit[i].shown = i < 8;
    critsReset(); alignSoon = 2;
    setLegend([{ key: 'space', label: 'BOOM', dot: 'big' }, { key: 'right', label: 'tik', dot: 'small' }, { key: 'click', label: 'MIC CHECK' }]);
    glowLegend('space');
    ask('jam');
    say('Mic check! Hold the foil mic and make some noise.', 'happy');
  }
  function jamTap(key) {
    G.jamTaps++; G.idle = 0;
    const tick = bodyEl.querySelector('.mc-tick');
    const i = (G.jamTaps * 3 + (key === 'space' ? 1 : 0)) % 8;
    const dot = document.createElement('i');
    if (key === 'space') { critSet(i, '1'); dot.className = 'is-strong'; crowdBop(); quill.hop(0.5); }
    else if (key === 'right') { critSet(i, '0'); }
    else if (key === 'click') { micCheck(); dot.className = 'is-other'; }
    else if (key === 'left') { scratch(); hud.caption('record scratch', 700); for (const c of crit) c.wob = 0.6; dot.className = 'is-other'; }
    else { const k = ['up', 'down', 'w', 'a', 's', 'd'].indexOf(key); if (k === 0 || k === 2) { sfx.play('drumClap', { gain: 0.7 }); hud.caption('clap', 500); } else if (k === 1 || k === 4) { horn(); } else { squawk(); gullVisit(crit[i].x, 0.9); } dot.className = 'is-other'; }
    if (tick) { tick.appendChild(dot); while (tick.children.length > 18) tick.firstChild.remove(); }
    if (G.jamTaps === 6) { if (!S.lean) S.shout('GROOVE!', null, { color: '#ffd21a', size: 52 }); crowdCheer(); }
    if (G.jamTaps === 4) say('Hear that? BOOM is a STRONG beat. tik is a soft one.', 'proud');
  }
  function micCheck() {
    G.micGlow = 1.2;
    micThump(); hud.caption('tap, tap: mic check, one, two! (the harbor echoes it)', 1400);
    setMood('surprised', 1.4); quill.squash(0.35);
    if (!S.lean) S.shout('CHECK 1, 2!', new T.Vector3(MIC_X, DOCK_Y + 5, 2.9), { color: '#35dc8a', size: 40 });   // lean: the mic glows, the PA echoes
  }
  async function endJam() {
    const my = run;
    G.phase = 'card'; G.jamDone = true;
    leanCard("LET'S GO");
    await S.card({ kind: 'jamEnd', kicker: S.lean ? null : 'STORY HARBOR', title: 'The harbor needs a poem!', lines: ['Story Harbor is waiting for its good-night poem.', 'Read each line out loud and tap its beats.'],
      keys: [{ key: 'space', label: "LET'S GO", primary: true }] });
    if (my !== run) return;
    G.li = 0;
    levelStart(my);
  }

  async function levelStart(my) {
    const lv = levels[G.li];
    hud.level(Math.min(G.li + 1, coreLevels.length), coreLevels.length);
    hud.title(`${qTitle} · ${levelName(G.li)}`);
    G.phase = 'card'; G.k = 0; G.results[G.li] = { first: 0, total: 0 };
    hideHelp(); say('', null);
    if (lv.optional) {
      leanCard('TRY IT', 'SKIP');
      const k = await S.card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY BONUS', title: lv.name || 'A new beat', lines: [lv.goal || 'A new poem with a new rhythm.', { text: 'This one is extra: skip it if you like.', small: true }],
        keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'right', label: 'SKIP' }] });
      if (my !== run) return;
      if (k === 'right') return finish();
    } else {
      const quest = (ctx.quest && ctx.quest.play && ctx.quest.play.levels && ctx.quest.play.levels[G.li]) || {};
      leanCard('PLAY');
      await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${coreLevels.length}`, title: quest.name || lv.name || 'Mic Check', lines: [lv.newIdea || '', lv.intro && !S.lean ? { text: lv.intro, small: true } : null],   // lean: the new idea alone
        keys: [{ key: 'space', label: 'PLAY', primary: true }] });
    }
    if (my !== run) return;
    if (lv.mode === 'pulse') return pulseLine(my);
    if (lv.mode === 'takes') return takesStart(my);
    lineStart(my);
  }
  function levelName(li) { const q = ctx.quest && ctx.quest.play && ctx.quest.play.levels && ctx.quest.play.levels[li]; return (q && q.name) || levels[li].name || `Level ${li + 1}`; }
  const levelLines = (lv) => (Array.isArray(lv.lines) ? lv.lines : poemOf(lv.poem).lines.map((l) => l.n));

  // ── SCAN (levels 1, 2, 3, 6): mark each syllable ──
  function makeL(ln, poemId, marksRule) {
    const L = { n: ln.n, poemId, text: ln.text, syl: ln.syl.slice(), beat: ln.beat, line: ln, marks: ln.syl.map(() => null), given: ln.syl.map(() => false), cursor: 0, tries: 0, poemShow: ln.syl.map(() => true) };
    const m = /^first-(\d+)$/.exec(marksRule || '');
    if (marksRule === 'hidden') L.poemShow = ln.syl.map(() => false);
    else if (m) {
      const n = Number(m[1]);
      L.poemShow = ln.syl.map((_, i) => i < n);
      for (let i = 0; i < n; i++) { L.marks[i] = ln.beat[i]; L.given[i] = true; }
      L.cursor = n;
    }
    return L;
  }
  async function lineStart(my) {
    const lv = levels[G.li];
    const ns = levelLines(lv);
    const n = ns[G.k];
    const ln = lineOf(lv.poem, n);
    const marksRule = Array.isArray(lv.marks) ? lv.marks[G.k] || lv.marks[lv.marks.length - 1] : lv.marks || 'hidden';
    G.L = makeL(ln, lv.poem, marksRule);
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.busy = false;
    hideHelp();
    const P = poemOf(lv.poem);
    const st = (P.stanzas || []).findIndex((s) => s.includes(n));
    head(`<b>LINE ${n}</b>${esc(P.title || '')}${st >= 0 ? ` · stanza ${st + 1}` : ''}`);
    setMid('');
    G.phase = 'model';
    critsReset();
    G.L.marks.forEach((m, i) => { if (m != null) critSet(i, m, { hop: false, quiet: true }); });
    renderLine(G.L, { poemRow: true, youRow: true });
    setLegend(lv.model === 'on-request' ? SCAN_LEGEND.concat([{ key: 'click', label: 'HEAR IT' }]) : SCAN_LEGEND);
    twist();
    await kit.after(450);
    if (my !== run) return;
    if (lv.model === true || (lv.guided && G.k === 0)) {
      ask('listen');
      say('Small hop = soft. BIG hop = STRONG.', 'happy');
      await modelLine(my, 0, G.L.syl.length, true);
      if (my !== run) return;
    }
    G.phase = 'scan';
    updateLine();
    ask(lv.guided ? 'guided' : 'scan');
    if (lv.guided) say('Now you!', 'happy');
    else if (G.k === 0) dSay(lv.model === 'on-request' ? 'Read it out loud and tap each beat. Need help? I can read it.' : 'Read it out loud. Tap soft or STRONG for every syllable.', 'happy');
    else say('', null);
    leanRail(); guideGlow();
  }
  /** Quill's model: the chips bounce in order, drums on each syllable (speech only with read-aloud on). */
  async function modelLine(my, from, to, speak) {
    const L = G.L;
    const was = G.phase;
    G.phase = 'model'; G.modelOn = true;
    setMood('happy');
    if (speak && readAloud) sfx.say(from === 0 && to === L.syl.length ? L.text : wordOfSyllable(L.syl, from).word, { rate: 0.8 });
    for (let i = from; i < to; i++) {
      if (my !== run || !alive) return;
      const big = L.beat[i] === '1';
      bounceCol(i, big);
      critHop(i, big);
      if (big) { boom(0.8); quill.squash(0.18); } else tik(0.8);
      if (big && L.cols[i]) L.cols[i].classList.add('is-strongw');
      await kit.after(big ? 520 : 400);
    }
    for (const c of L.cols || []) c.classList.remove('is-strongw');
    G.modelOn = false;
    if (was !== 'model') G.phase = was;
  }
  function onMark(mark) {
    const L = G.L; if (!L || G.phase !== 'scan' || G.busy) return;
    G.idle = 0;
    const lv = levels[G.li] || {};
    if (L.cursor >= L.syl.length) return;
    const i = L.cursor;
    let m = mark;
    if (lv.guided && !G.remix && mark !== L.beat[i]) {
      // Level 1 cannot be failed: the right beat is written and the matching pad lights up.
      m = L.beat[i];
      const key = m === '1' ? 'space' : 'right';
      S.rail.flash(key);
      S.shout(m === '1' ? 'STRONG!' : 'soft!', new T.Vector3(crit[i].x, RISER_Y + 3.6, CRIT_Z), S.lean ? { color: m === '1' ? '#ff5068' : '#35dc8a' } : { color: m === '1' ? '#ff5068' : '#35dc8a', size: m === '1' ? 40 : 32 });
    }
    L.marks[i] = m;
    critSet(i, m);
    bounceCol(i, m === '1');
    L.cursor++;
    updateLine();
    guideGlow();
    if (L.cursor >= L.syl.length) { G.busy = true; leanRail(); kit.after(260, () => { G.busy = false; judgeLine(); }); }
  }
  function onBack() {
    const L = G.L; if (!L || G.phase !== 'scan' || G.busy) return;
    G.idle = 0;
    const first = L.given.lastIndexOf(true) + 1;
    if (L.cursor <= first) { sfx.play('bump'); return; }
    L.cursor--;
    L.marks[L.cursor] = null;
    critSet(L.cursor, null, { hop: false });
    sfx.play('menuBack');
    if (!S.lean) hud.caption('pop, one beat taken back', 600);
    updateLine(); guideGlow();
  }
  async function judgeLine() {
    const L = G.L, my = run;
    if (!L || G.phase !== 'scan') return;
    const diff = compareMarks(L.marks, L.beat);
    if (!diff.length) return lineMatched(my);
    // Wrong is funny, then the model shows why.
    L.tries++; G.streak = 0; S.hud.set('streak', null);
    G.phase = 'judge';
    const first = diff[0];
    const { word, start, end } = wordOfSyllable(L.syl, first);
    for (const i of diff) { const yd = L.cols[i].querySelector('.mc-dot--you'); if (yd) yd.classList.add('is-wob'); crit[i].wob = 1; }
    for (let i = start; i <= end; i++) L.poemShow[i] = true;
    updateLine();
    for (const i of diff) { const yd = L.cols[i].querySelector('.mc-dot--you'), pd = L.cols[i].querySelector('.mc-dot--poem'); if (yd) yd.classList.add('is-wob'); if (pd && L.poemShow[i]) pd.classList.add('is-wob'); }
    funnyOff(crit[first].x);
    leanRail();
    // (a one-syllable word has no "part": ask soft or STRONG instead)
    if (S.lean) { ask(start === end ? 'missOne' : 'miss', { word }); setMood('puzzled'); }   // lean: the question is the line
    else say(start === end ? `Listen to '${word}' again. Is it soft or STRONG?` : fill(lines.mismatch, { word }), 'puzzled');
    await kit.after(1100);
    if (my !== run) return;
    await modelLine(my, start, end + 1, true);
    if (my !== run) return;
    for (let i = first; i < L.syl.length; i++) { if (!L.given[i]) { L.marks[i] = null; critSet(i, null, { hop: false, quiet: true }); } }
    for (const c of crit) c.wob = 0;
    L.cursor = first;
    G.phase = 'scan';
    updateLine(); leanRail();
    if (L.tries >= 2 && G.rung < 1) { G.rung = 1; G.rungAt = kit.time; staticPoint(); }
    guideGlow();
  }
  /** The comic beat for an off line: a gull squawks onto the stage, Static's kazoo goes wah-wah. */
  function funnyOff(x) {
    squawk();
    gullVisit(x, 1.4);
    kit.after(350, () => { kazoo.visible = true; stat.setMood('proud'); stat.hop(0.8); kazooWah(); if (!S.lean) staticSay('Wah-wah! Hee hee.', 1600); });   // lean: the kazoo says it
    kit.after(1500, () => { kazoo.visible = false; stat.setMood('happy'); });
    for (const c of CROWD) c.vy = RM ? 0 : 2.5;
    S.bump(3);
    if (!S.lean) S.shout(['SQUAWK!', 'WAH-WAH!', 'HONK?'][G.twistN % 3], new T.Vector3(Math.max(-7, Math.min(6, x)), RISER_Y + 4.2, CRIT_Z), { color: '#ff6a13', size: 42 });   // lean: the gull says it
  }
  async function gullVisit(x, stay = 1.2) {
    const g = gull.obj.position;
    G.gullN = (G.gullN || 0) + 1; const my = G.gullN;
    gull.setMood('squawk');
    if (RM) { g.set(x, RISER_Y + 0.2, CRIT_Z + 1.4); gull.setBase(RISER_Y + 0.2); }
    else {
      g.set(x + 12, 14, CRIT_Z + 1.4); gull.setBase(14);
      const s = { y: 14, x: x + 12 };
      const off = S.onFrame(() => { g.x = s.x; gull.setBase(s.y); });
      await kit.tween(s, { x, y: RISER_Y + 0.2 }, 380, 'out');
      off(); gull.squash(0.35);
    }
    await kit.after(stay * 1000);
    if (my !== G.gullN) return;
    gull.setMood('shut');
    const s = { y: g.y, x: g.x };
    const off = S.onFrame(() => { g.x = s.x; gull.setBase(s.y); });
    await kit.tween(s, { x: s.x - 18, y: 15 }, RM ? 10 : 600, 'in');
    off();
  }
  async function lineMatched(my) {
    const L = G.L, lv = levels[G.li];
    G.phase = 'won';
    const firstTry = L.tries === 0;
    const R = G.results[G.li]; R.total++; if (firstTry) R.first++;
    G.streak = firstTry ? G.streak + 1 : 0;
    S.hud.set('streak', G.streak >= 2 ? 'x' + G.streak : null); if (G.streak >= 2) S.hud.flash('streak');
    L.poemShow = L.syl.map(() => true);
    updateLine();
    L.lineEl.classList.add('is-match');
    lightLamp(L.n, L.poemId);
    sfx.good({ streak: Math.min(5, G.streak) });
    crowdCheer(); quill.hop(1.0, 420); setMood('proud', 3);
    echoLine(L);                                                  // the harbor echoes the line's beat; the critters hop with it
    S.hitPause(90); S.bump(4);
    S.shout(['ON THE BEAT!', 'NAILED IT!', 'BOOM!', 'LIGHTS ON!'][(G.li + G.k) % 4], new T.Vector3(0, 7.2, CRIT_Z), { color: '#ffd21a', size: 56 });
    S.burst(new T.Vector3(-6, 9, SIGN_Z + 1), { count: 26, up: 8 }); S.burst(new T.Vector3(6, 9, SIGN_Z + 1), { count: 26, up: 8 });
    leanRail();
    if (G.k === 0 && G.li === 0) say(lines.match, 'proud'); else dSay(G.k === 0 ? lines.match : `Light ${L.n} is on.`, 'proud');   // lean: the lamp lighting says it
    const stanza = stanzaCheck(L.poemId, L.n);
    await kit.after(1300);
    if (my !== run) return;
    if (lv.mode === 'scan+voice' && L.line.voice && lv.voiceCards) { await voiceStep(my); if (my !== run) return; }
    if (stanza) await stanzaShow(my, L);
    if (my !== run) return;
    if (G.remix) return remixLineDone(my);
    G.k++;
    if (G.k < levelLines(lv).length) return lineStart(my);
    levelDone(my);
  }
  async function stanzaShow(my, L) {
    const P = poemOf(L.poemId);
    const st = (P.stanzas || []).find((s) => s.includes(L.n));
    if (!st) return;
    const ls = st.map((n) => lineOf(L.poemId, n));
    const pairs = {};
    for (const ln of ls) (pairs[ln.rhyme] = pairs[ln.rhyme] || []).push(ln);
    const ends = (ln) => wordOfSyllable(ln.syl, ln.syl.length - 1).word;
    const rhymeLines = Object.values(pairs).filter((p) => p.length === 2).map((p) => `${ends(p[0])} and ${ends(p[1])} rhyme.`);
    if (S.lean) {
      // lean: no mid-level card: the lighthouse blinks (stanzaCheck) and Quill says the rhymes
      const t = ['A stanza!', ...rhymeLines].join(' ');
      say(t.replace(/^(A stanza! )(\w)/, (m, a, c) => a + c.toUpperCase()), 'proud');
      await kit.after(Math.min(3200, balMs(t) - 800));
      return;
    }
    G.phase = 'card';
    await S.card({ kind: 'stanza', kicker: S.lean ? null : 'STANZA DONE!', title: 'The lighthouse blinks', lines: [`Four lines make a stanza.`, ...rhymeLines, levels[G.li].after && G.k === levelLines(levels[G.li]).length - 1 ? { text: levels[G.li].after, small: true } : null].filter(Boolean),
      keys: [{ key: 'space', label: 'NEXT', primary: true }] });
  }

  // ── VOICE CARDS (level 3): punctuation tells your voice what to do ──
  async function voiceStep(my) {
    const lv = levels[G.li], L = G.L;
    const cardsV = lv.voiceCards;
    const fit = cardsV.findIndex((c) => c.id === L.line.voice);
    let note = '', tried = [];
    for (;;) {
      ask('voice');
      const pick = await choose({ kicker: 'YOUR VOICE', line: L.text, ask: lv.voiceAsk || 'How should your voice end this line?', note, tried, bigPunct: !!note,
        options: cardsV.map((c, k) => ({ icon: ICON[c.id] || '•', label: c.label, color: TILE_COL[k % 6], fit: note && k === fit })), answer: fit });
      if (my !== run) return;
      if (pick === fit) break;
      tried.push(pick);
      const p = cardsV[pick], f = cardsV[fit];
      const mark = (L.text.match(/[.,!?:;]+$/) || [''])[0];
      const markName = mark === '?' ? 'question mark' : mark === '!' ? 'exclamation mark' : mark === ',' ? 'comma' : mark === ':' ? 'colon' : 'period';
      note = `"${p.label}" is for ${p.for}. This line is ${f.for}${mark ? ` (look at the ${markName})` : ''}.`;
      sfx.miss(); stat.hop(0.6);
      if (S.lean) {
        // lean: the model is on the sign: the end mark grows big; Quill names it in one short line
        const pu = L.lineEl && L.lineEl.querySelector('.mc-punct'); if (pu) pu.classList.add('is-big');
        say(mark ? `Look at the end: ${/^e/.test(markName) ? 'an' : 'a'} ${markName}. That is ${f.for}.` : `This line is ${f.for}.`, 'puzzled');
      }
    }
    sfx.good(); crowdCheer(0.7);
    S.burst(new T.Vector3(0, 6, 2), { count: 20, up: 6 });
    G.phase = 'onairWait';
    setLegend([{ key: 'click', label: 'ON AIR: I read it!', glow: true }]); glowLegend('click');
    ask('readIt');
    dSay('Read it that way to your Listener. Then go on air.', 'happy');
    await waitFor(() => G.onAirPressed || my !== run);
    G.onAirPressed = false;
    if (my !== run) return;
    onAirFlash();
    await kit.after(700);
  }
  function onAirFlash() {
    head(whereEl.innerHTML, true);
    sfx.play('latchOn'); hud.caption(caps.onAir, 1200);
    G.antGlow = 1.5; crowdCheer(0.6);
    kit.after(1400, () => { if (!(G.take && G.take.onAir)) head(whereEl.innerHTML, false); });
  }
  const waitFor = async (pred) => { while (alive && !pred()) await kit.after(50); };

  // ── a chooser overlay (voice cards, goal cards, the Listener, the compare question) ──
  function choose(o) {
    return new Promise((resolve) => {
      const wrap = document.createElement('div'); wrap.className = S.lean ? 'mc-ltiles' : 'mc-over'; wrap.setAttribute('data-keys-ignore', '');
      let sel = o.start != null ? o.start : 0;
      const tilesHtml = `<div class="mc-tiles">${o.options.map((op, k) => `<div class="mc-tile${(o.tried || []).includes(k) ? ' is-tried' : ''}${op.fit ? ' is-fit' : ''}" style="--c:${op.color || TILE_COL[k % 6]}">${op.icon ? `<span class="mc-tile__icon">${esc(op.icon)}</span>` : ''}<span class="mc-tile__label">${esc(op.label)}</span></div>`).join('')}</div>`;
      if (S.lean) {
        // lean: only the tiles, in one fixed place (the dock's front edge); the question is the instruction line, the
        // line itself is already on the sign, a body (the take chart) goes on the sign, the note is Quill's balloon
        if (o.body) { bodyEl.innerHTML = o.body; setMid(''); }
        wrap.innerHTML = tilesHtml;
      } else {
        const lineHtml = o.line ? `<div class="mc-box__line">${esc(o.line).replace(/([.,!?:;]+)$/, `<span class="mc-punct${o.bigPunct ? ' is-big' : ''}">$1</span>`)}</div>` : '';
        wrap.innerHTML = `<div class="mc-box">${o.kicker ? `<div class="mc-box__k">${esc(o.kicker)}</div>` : ''}${o.title ? `<div class="s25-card__title">${esc(o.title)}</div>` : ''}${o.body || ''}${lineHtml}
        <p class="mc-box__ask">${esc(o.ask || '')}</p>${tilesHtml}
        <div class="mc-box__note">${esc(o.note || '')}</div>
        <div class="mc-box__keys"><span><span class="s25-key">←</span> <span class="s25-key">→</span> choose</span><span><span class="s25-key">SPACE</span> pick</span></div></div>`;
      }
      S.view.appendChild(wrap);
      const tiles = Array.from(wrap.querySelectorAll('.mc-tile'));
      const paint = () => tiles.forEach((t, k) => t.classList.toggle('is-sel', k === sel));
      paint();
      tiles.forEach((t, k) => t.addEventListener('click', () => { sel = k; paint(); done(); }));
      const prev = G.phase;
      G.phase = 'choose';
      G.choose = {
        answer: o.answer, get sel() { return sel; }, n: tiles.length,
        move(d) { sel = (sel + d + tiles.length) % tiles.length; paint(); sfx.play('menuMove', { i: sel }); },
        pick: () => done(),
      };
      leanRail();
      function done() {
        if (!G.choose) return;
        G.choose = null;
        G.phase = prev === 'choose' ? 'card' : prev;
        sfx.play('menuSelect');
        const t = tiles[sel]; if (t && !RM) t.animate([{ transform: 'scale(1.12) rotate(-3deg)' }, { transform: 'none' }], { duration: 260 });
        kit.after(RM ? 0 : 220, () => { wrap.remove(); leanRail(); resolve(sel); });
      }
      G.chooseWrap = wrap;
    });
  }

  // ── PULSE (level 4): read along with the lantern, tap the STRONG beats ──
  async function pulseLine(my) {
    const lv = levels[G.li];
    const ns = levelLines(lv);
    const ln = lineOf(lv.poem, ns[G.k]);
    G.L = makeL(ln, lv.poem, 'shown');
    G.pulse = { bpm: G.pulse && G.pulse.keepSlow ? slowBpmOf(lv) : bpmOf(lv), tries: 0, ev: [], beats: [], taps: [], round: 0, keepSlow: G.pulse && G.pulse.keepSlow };
    const P = poemOf(lv.poem);
    const st = (P.stanzas || []).findIndex((s) => s.includes(ln.n));
    head(`<b>LINE ${ln.n}</b>${esc(P.title || '')}${st >= 0 ? ` · stanza ${st + 1}` : ''}`);
    critsReset();
    G.L.beat.split('').forEach((b, i) => critSet(i, b, { hop: false, quiet: true }));
    G.phase = 'pulse';
    renderLine(G.L, { poemRow: true, ruler: true });
    setLegend([{ key: 'space', label: 'TAP on the lantern', dot: 'big' }, { key: 'left', label: 'START LINE AGAIN' }]);
    glowLegend('space');
    G.rung = 0; G.rungAt = -99;
    twist();
    ask('pulse');
    if (G.k === 0) dSay('Read along. Tap when the lantern flashes.', 'happy');
    pulseRound(my);
  }
  function pulseRound(my) {
    const P = G.pulse, L = G.L;
    if (!P || my !== run) return;
    P.round++;
    const Tb = 60 / P.bpm;
    const t0 = kit.time + 0.6;
    const strong = []; L.beat.split('').forEach((b, i) => { if (b === '1') strong.push(i); });
    P.ev = []; P.beats = []; P.taps = []; P.Tb = Tb; P.t0 = t0; P.judged = false;
    ['ONE', 'TWO', 'READY', 'READ!'].forEach((w, c) => P.ev.push({ t: t0 + c * Tb, kind: 'count', w }));
    strong.slice(0, 4).forEach((si, b) => {
      const tb = t0 + (4 + b) * Tb;
      P.beats.push(tb);
      const prev = b ? strong[b - 1] : -1;
      const softs = []; for (let i = prev + 1; i < si; i++) softs.push(i);
      softs.forEach((i, s) => P.ev.push({ t: tb - Tb / 2 + (s - (softs.length - 1)) * (Tb / 2 / Math.max(1, softs.length)), kind: 'soft', i }));
      P.ev.push({ t: tb, kind: 'strong', i: si, b });
      if (b === strong.slice(0, 4).length - 1) for (let i = si + 1; i < L.syl.length; i++) P.ev.push({ t: tb + (i - si) * Tb / 2, kind: 'soft', i });
    });
    P.ev.push({ t: t0 + 8 * Tb, kind: 'rest' });
    P.ev.sort((a, b) => a.t - b.t);
    P.tapFrom = t0 + 3 * Tb;
    const ruler = bodyEl.querySelector('.mc-ruler');
    if (ruler) {
      ruler.querySelectorAll('.mc-ruler__beat,.mc-ruler__tap').forEach((x) => x.remove());
      // the ruler is a karaoke timeline: each beat sits right under its STRONG syllable
      const rr = ruler.getBoundingClientRect();
      P.cx = strong.slice(0, 4).map((si, b) => { const c = L.cols[si] && L.cols[si].querySelector('.mc-chip').getBoundingClientRect(); return c && rr.width ? ((c.left + c.width / 2 - rr.left) / rr.width) * 100 : 12 + b * 25; });
      for (let b = 0; b < P.beats.length; b++) { const m = document.createElement('div'); m.className = 'mc-ruler__beat'; m.style.left = rulerX(P.beats[b]) + '%'; ruler.appendChild(m); }
    }
  }
  function rulerX(t) {
    const P = G.pulse, cx = P.cx || [12, 37, 62, 87], u = (t - P.beats[0]) / P.Tb;
    const k = Math.max(0, Math.min(cx.length - 2, Math.floor(u)));
    return Math.max(1, Math.min(99, cx[k] + (cx[k + 1] - cx[k]) * (u - k)));
  }
  /**
   * The lantern's voice, scheduled ~120 ms ahead on the audio clock so it lands exactly on its beat (the picture still
   * moves on the frame): a rising count-in, then the line's whole meter, the STRONG beats as a distant drum and the
   * soft syllables as rim taps, under the child's own (louder) taps.
   */
  function pulseSounds() {
    const P = G.pulse; if (!P || G.phase !== 'pulse' || !V.live) return;
    const now = kit.time, aNow = V.now, sp = Math.max(0.1, kit.speed || 1);
    for (const e of P.ev) {
      if (e.t > now + 0.12) break;
      if (e.snd) continue;
      e.snd = true;
      const at = aNow + Math.max(0, e.t - now) / sp;
      if (e.kind === 'count') sfx.play('count', { i: ['ONE', 'TWO', 'READY', 'READ!'].indexOf(e.w) + 1, at });
      else if (e.kind === 'strong') boomV(0.5, { echo: true, at });
      else if (e.kind === 'soft') tikV(0.4, { echo: true, at });
    }
  }
  function pulseStep() {
    const P = G.pulse; if (!P || G.phase !== 'pulse') return;
    pulseSounds();
    const now = kit.time;
    while (P.ev.length && P.ev[0].t <= now) {
      const e = P.ev.shift();
      const L = G.L;
      if (e.kind === 'count') { setMid(`<span class="mc-count">${e.w}</span>`); lanternFlash(e.w === 'READ!' ? 1 : 0.7); if (!S.lean) hud.caption(`${caps.pulse}: ${e.w.toLowerCase()}`, 500); }
      else if (e.kind === 'soft') { if (L.cols[e.i]) { L.cols[e.i].classList.add('is-half'); kit.after(220, () => L.cols[e.i] && L.cols[e.i].classList.remove('is-half')); } critHop(e.i, false); }
      else if (e.kind === 'strong') {
        setMid('<span class="mc-lantern"></span>');
        lanternFlash(1); if (!S.lean) hud.caption(caps.pulse, 400);   // lean: the lantern on the sign shows it
        if (L.cols[e.i]) { L.cols[e.i].classList.add('is-beat'); kit.after(300, () => L.cols[e.i] && L.cols[e.i].classList.remove('is-beat')); }
        critHop(e.i, true);
        if (G.statPulse) stat.hop(0.7, 260);
        crowdBop();
      } else if (e.kind === 'rest') { setMid('<span class="mc-count">breathe</span>'); pulseJudge(); }
    }
  }
  function lanternFlash(k) {
    G.lanternK = k;
    const el = midEl.querySelector('.mc-lantern');
    if (el) { el.classList.add('is-on'); kit.after(160, () => el.classList.remove('is-on')); }
    G.lightsBeat = 1;
  }
  function onPulseTap() {
    const P = G.pulse; if (!P || G.phase !== 'pulse') return;
    const t = kit.time;
    if (t < P.tapFrom || P.judged) { tikV(0.5); return; }
    G.idle = 0;
    P.taps.push(t);
    const near = P.beats.reduce((best, b) => Math.min(best, Math.abs(b - t)), Infinity);
    const hit = near <= winOf(levels[G.li]);
    const ruler = bodyEl.querySelector('.mc-ruler');
    if (ruler) { const m = document.createElement('div'); m.className = 'mc-ruler__tap' + (hit ? '' : ' is-off'); m.style.left = rulerX(t) + '%'; ruler.appendChild(m); }
    if (hit) { boom(0.9); const b = P.beats.findIndex((x) => Math.abs(x - t) === near); const si = G.L.beat.split('').map((c, i) => (c === '1' ? i : -1)).filter((i) => i >= 0)[b]; if (si != null) { critHop(si, true); bounceCol(si, true); } micPulse(); }
    else { sfx.play('bump', { gain: 0.6 }); if (P.taps.filter((x) => !P.beats.some((b) => Math.abs(b - x) <= 0.35)).length === 1) { squawk(); gullVisit(-4 + Math.random() * 8, 0.5); } }
  }
  function micPulse() { G.micGlow = Math.max(G.micGlow || 0, 0.5); }
  async function pulseJudge() {
    const P = G.pulse, lv = levels[G.li], my = run;
    if (!P || P.judged) return;
    P.judged = true;
    await kit.after(250);
    if (my !== run) return;
    const r = judgePulse(P.taps, P.beats, winOf(lv));
    if (pulseLineDone(r, lv.needPerLine || 3, 6)) {
      const R = G.results[G.li]; R.total++; if (P.round === 1) R.first++;
      G.streak = P.round === 1 ? G.streak + 1 : 0; S.hud.set('streak', G.streak >= 2 ? 'x' + G.streak : null);
      G.phase = 'won';
      lightLamp(G.L.n, G.L.poemId);
      G.L.lineEl.classList.add('is-match');
      sfx.good({ streak: Math.min(5, G.streak) }); crowdCheer(); quill.hop(1); setMood('proud', 3);
      S.shout(['IN THE GROOVE!', 'RIDING IT!', 'SMOOTH!', 'LIT!'][G.k % 4], new T.Vector3(0, 7.2, CRIT_Z), { color: '#ffd21a', size: 54 });
      S.burst(new T.Vector3(lampXs[G.L.n - 1] || 0, DOCK_Y + 3, LAMP_Z), { count: 30, up: 8 });
      leanRail();
      say(S.lean ? `${r.hits} of 4 beats with the lantern!` : `${r.hits} of 4 beats with the lantern. Light ${G.L.n} is on.`, 'proud');
      const stanza = stanzaCheck(G.L.poemId, G.L.n);
      await kit.after(1400);
      if (my !== run) return;
      if (stanza) await stanzaShow(my, G.L);
      if (my !== run) return;
      G.k++;
      if (G.k < levelLines(lv).length) return pulseLine(my);
      return levelDone(my);
    }
    P.tries++;
    let msg = lines.pulseMiss;
    if (P.tries >= (lv.slowAfterTries || 2) && P.bpm !== slowBpmOf(lv)) { P.bpm = slowBpmOf(lv); P.keepSlow = true; msg = lines.pulseSlow; }
    say(msg, 'happy');
    await kit.after(900);
    if (my !== run || G.phase !== 'pulse') return;
    pulseRound(my);
  }
  function onPulseBack() {
    const my = run;
    if (G.phase !== 'pulse' || !G.pulse || G.pulse.judged) return;
    sfx.play('whooshDown', { dur: 0.25 });
    dSay('Fresh start. Same line.', 'happy', 2);
    pulseRound(my);
  }

  // ── TAKES (level 5): three takes of the whole poem at your own pace ──
  async function takesStart(my) {
    G.takeN = 0; G.takes = [];
    S.hud.set('take', `0/${levels[G.li].takes || 3}`);
    nextTake(my);
  }
  async function nextTake(my) {
    const lv = levels[G.li];
    const goals = lv.goalCards || FALLBACK.levels[3].goalCards;
    const prevGoal = G.takes.length ? goals.findIndex((g) => g.id === G.takes[G.takes.length - 1].goal) : 0;
    ask('goal'); S.progress(`Take ${G.takeN + 1} of ${lv.takes || 3}`);
    // lean: before the first take the sign shows the poem's name (after a take it keeps that take's chart)
    if (S.lean && !G.takeN) { setMid(''); G.L = null; bodyEl.innerHTML = `<div class="mc-jam"><div class="mc-jam__t">${esc(poemOf(lv.poem || mainPoemId).title || '')}</div></div>`; }
    if (G.takeN) say('Same goal, or a new one?', 'happy'); else dSay('Pick one goal for this take.', 'happy');
    const g = await choose({ kicker: `TAKE ${G.takeN + 1} OF ${lv.takes || 3}`, title: 'Pick a goal', ask: 'What will you work on in this take?', start: Math.max(0, prevGoal),
      options: goals.map((c, k) => ({ icon: ['…', '?', '!', '♪'][k % 4], label: c.label, color: TILE_COL[(k + 2) % 6] })), answer: Math.max(0, prevGoal) });
    if (my !== run) return;
    const poemId = lv.poem || mainPoemId;
    const ns = levelLines(lv);
    G.take = { goal: goals[g].id, goalIdx: g, ask: goals[g].listenerAsk, poemId, ns, li: 0, times: ns.map(() => []), onAir: false };
    G.phase = 'takeReady';
    S.hud.set('take', `${G.takeN + 1}/${lv.takes || 3}`);
    head(`<b>TAKE ${G.takeN + 1}</b>${esc(goals[g].label)}`);
    setMid('');
    G.L = null;
    critsReset(); for (const c of crit) c.shown = c.i < 8; alignSoon = 2;
    // lean: the sign shows the goal you picked (the instruction line says what to do now)
    bodyEl.innerHTML = S.lean ? `<div class="mc-jam"><div class="mc-jam__t">READY?</div><div class="mc-jam__say">${esc(goals[g].label)}</div></div>`
      : '<div class="mc-jam"><div class="mc-jam__t">READY?</div><div class="mc-jam__say">Hold your mic. Press <span class="s25-key">CLICK</span> ON AIR.</div></div>';
    setLegend([{ key: 'click', label: 'ON AIR', glow: true }]); glowLegend('click');
    ask('ready');
    dSay('Hold your mic. Go on air. Read at your own pace.', 'happy');
  }
  function takeOnAir() {
    const tk = G.take; if (!tk || G.phase !== 'takeReady') return;
    tk.onAir = true; tk.li = 0;
    G.phase = 'take';
    onAirFlash(); head(whereEl.innerHTML, true);
    say('', null);
    setLegend([{ key: 'space', label: 'TAP the STRONG beats', dot: 'big' }, { key: 'left', label: 'START LINE AGAIN' }]); glowLegend('space');
    ask('take');
    takeLine();
  }
  function takeLine() {
    const tk = G.take;
    const ln = lineOf(tk.poemId, tk.ns[tk.li]);
    G.L = makeL(ln, tk.poemId, 'shown');
    G.L.tapK = 0;
    critsReset();
    G.L.beat.split('').forEach((b, i) => critSet(i, b, { hop: false, quiet: true }));
    renderLine(G.L, { rings: (levels[G.li].steady && levels[G.li].steady.tapsPerLine) || 4 });
    if (S.lean) { setMid(''); S.progress(`Line ${tk.li + 1} of ${tk.ns.length}`); }   // lean: one readout, at the end of the line
    else setMid(`<span class="mc-count">${tk.li + 1} / ${tk.ns.length}</span>`);
    tk.times[tk.li] = [];
  }
  function onTakeTap() {
    const tk = G.take; if (!tk || G.phase !== 'take' || G.busy) return;
    G.idle = 0;
    const need = (levels[G.li].steady && levels[G.li].steady.tapsPerLine) || 4;
    const ts = tk.times[tk.li];
    if (ts.length >= need) return;
    ts.push(kit.time * 1000);
    const rings = bodyEl.querySelectorAll('.mc-ring');
    if (rings[ts.length - 1]) rings[ts.length - 1].classList.add('is-on');
    const strong = G.L.beat.split('').map((c, i) => (c === '1' ? i : -1)).filter((i) => i >= 0);
    const si = strong[ts.length - 1];
    if (si != null) { critHop(si, true); bounceCol(si, true); G.L.cols[si] && G.L.cols[si].classList.add('is-beat'); }
    boom(0.8); micPulse(); G.lightsBeat = 0.7;
    if (lampXs[tk.ns[tk.li] - 1] != null) G.lampFlash = { k: tk.ns[tk.li] - 1, t: 0.4 };
    if (ts.length >= need) {
      G.busy = true; leanRail();
      kit.after(400, () => {
        G.busy = false; leanRail();
        if (!G.take || G.phase !== 'take') return;
        tk.li++;
        if (tk.li < tk.ns.length) takeLine(); else takeDone();
      });
    }
  }
  function onTakeBack() {
    const tk = G.take; if (!tk || G.phase !== 'take' || G.busy) return;
    tk.times[tk.li] = [];
    sfx.play('whooshDown', { dur: 0.25 });
    takeLine();
  }
  async function takeDone() {
    const my = run, tk = G.take, lv = levels[G.li];
    const maxRatio = (lv.steady && lv.steady.maxRatio) || 1.6;
    tk.onAir = false; head(whereEl.innerHTML, false);
    G.phase = 'takeCard';
    tk.steadyLines = tk.times.map((ts, k) => (steady(gapsOf(ts), maxRatio) ? tk.ns[k] : null)).filter((n) => n != null);
    sfx.play('great'); crowdCheer(0.8);
    const prev = G.takes[G.takes.length - 1];
    let note = '';
    if (prev) {
      const better = tk.steadyLines.filter((n) => !prev.steadyLines.includes(n));
      note = better.length && tk.steadyLines.length >= prev.steadyLines.length ? fill(lines.takeBetter, { list: better.join(', ') }) : fill(lines.takeSame, { a: G.takeN, b: G.takeN + 1 });
    }
    const yes = await takeCard(tk, prev, note, maxRatio);
    if (my !== run) return;
    const rec = { goal: tk.goal, steadyLines: tk.steadyLines, listenerYes: yes === 1 };
    G.takes.push(rec);
    try { ctx.store.set('takes', G.takes.slice()); } catch (_) { /* store is optional */ }
    if (yes !== 1) { say(lines.listenerNotYet, 'happy', 4); await kit.after(1200); if (my !== run) return; }
    else { sfx.good(); say('Your Listener heard it!', 'proud', 3); crowdCheer(); }
    G.takeN++;
    if (G.takeN < (lv.takes || 3)) return nextTake(my);
    G.take = null;
    levelDone(my);
  }
  /** The take card: one row of dots per line, spaced the way they were tapped (each row the same width). */
  function takeCard(tk, prev, note, maxRatio) {
    const colHtml = (t, label, mark) => {
      const rows = t.times.map((ts, k) => {
        const total = ts.length > 1 ? ts[ts.length - 1] - ts[0] : 1;
        const st = steady(gapsOf(ts), maxRatio);
        const dots = ts.map((x) => `<span class="mc-take__dot" style="left:${(4 + 92 * (x - ts[0]) / total).toFixed(1)}%"></span>`).join('');
        let gap = '';
        if (mark && k === mark.k) { const gs = gapsOf(ts); const gi = gs.indexOf(Math.max(...gs)); gap = `<span class="mc-take__gap" style="left:${(4 + 92 * (ts[gi] - ts[0]) / total - 3).toFixed(1)}%;width:${(92 * gs[gi] / total + 6).toFixed(1)}%"></span>`; }
        return `<div class="mc-take__row"><span class="mc-take__n">${t.ns[k]}</span><span class="mc-take__track${st ? ' is-steady' : ''}">${dots}${gap}</span></div>`;
      }).join('');
      return `<div class="mc-take__col"><h3>${label}</h3>${rows}<div class="mc-take__sum">Steady: ${t.steadyLines.length} of ${t.ns.length}</div></div>`;
    };
    let mark = null;
    if (prev && tk.steadyLines.length <= prev.steadyLines.length) {
      let worst = -1, wr = 0;
      tk.times.forEach((ts, k) => { const gs = gapsOf(ts); if (gs.length) { const r = Math.max(...gs) / Math.max(1, Math.min(...gs)); if (r > wr) { wr = r; worst = k; } } });
      if (worst >= 0 && wr > maxRatio) mark = { k: worst };
    }
    const prevT = prev && G.prevTake;
    G.prevTake = tk;
    const body = `<div class="mc-take__cols">${prevT ? colHtml(prevT, `TAKE ${G.takeN}`) : ''}${colHtml(tk, `TAKE ${G.takeN + 1}`, mark)}</div>${note && !S.lean ? `<div class="mc-take__say">${esc(note)}</div>` : ''}`;
    say(S.lean && note ? note : 'Each row is one line. Even dots = a steady beat.', 'happy', 5);   // lean: the note is Quill's
    if (S.lean) { S.instruct(tk.ask || 'Did it sound the way you planned?', { read: () => sfx.say(`Listener: ${tk.ask}`) }); S.progress(null); }
    return choose({ kicker: `TAKE ${G.takeN + 1} DONE`, body, ask: `Listener: ${tk.ask || 'Did it sound the way you planned?'}`, start: 1,
      options: [{ icon: '←', label: 'Not yet', color: '#ff6a13' }, { icon: '→', label: 'Yes!', color: '#8ec640' }], answer: 1 });
  }

  // ── level end, compare (level 6), finish ──
  async function levelDone(my) {
    const lv = levels[G.li];
    G.phase = 'card'; hideHelp(); say('', null);
    S.hud.set('take', null);
    if (lv.compareAsk && lv.compareChoices) { await compareStep(my); if (my !== run) return; G.level6 = true; }
    const coreIdx = coreLevels.indexOf(lv);
    if (coreIdx >= 0) ctx.progress((coreIdx + 1) / coreLevels.length, `level ${G.li + 1} done`);
    const R = G.results[G.li] || { first: 0, total: 0 };
    const stars = lv.guided ? 3 : lv.mode === 'takes' ? starsFor(G.takes, NLIGHTS) : !R.total ? 3 : R.first === R.total ? 3 : R.first * 2 >= R.total ? 2 : 1;
    S.burst(new T.Vector3(0, 9, SIGN_Z + 1), { count: 50, up: 10, speed: 9 }); crowdCheer(1.4); quill.hop(1.3);   // the card plays levelClear
    const isLastCore = coreIdx === coreLevels.length - 1;
    const linesOut = lv.mode === 'takes'
      ? [lv.newIdea || '', { text: `Steady lines: ${G.takes.map((t) => t.steadyLines.length).join(' → ')} (of ${NLIGHTS}).`, small: true }]
      : [lv.newIdea || '', R.total && !S.lean ? { text: `Lines on the beat the first time: ${R.first} of ${R.total}.`, small: true } : null];   // lean: the stars say it
    leanCard(isLastCore || lv.optional ? 'FINISH' : 'NEXT LEVEL');
    await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: (ctx.quest && ctx.quest.play && ctx.quest.play.levels && ctx.quest.play.levels[G.li] && ctx.quest.play.levels[G.li].name) || lv.name || 'Level done', stars: [stars, 3], lines: linesOut,
      keys: [{ key: 'space', label: isLastCore || lv.optional ? 'FINISH' : 'NEXT LEVEL', primary: true }] });
    if (my !== run) return;
    if (G.li + 1 < levels.length) { G.li++; return levelStart(my); }
    finish();
  }
  async function compareStep(my) {
    const lv = levels[G.li];
    // lean: the story half of the question is Quill's balloon, the question itself is the line
    const cq = String(lv.compareAsk || ''), cut = cq.search(/[^.!?]*\?\s*$/);
    for (;;) {
      if (S.lean) { S.instruct(cut > 0 ? cq.slice(cut).trim() : cq, { read: () => sfx.say(cq) }); if (cut > 0) say(cq.slice(0, cut).trim(), 'happy'); }
      const pick = await choose({ kicker: 'HOW DOES IT MOVE?', ask: lv.compareAsk, options: lv.compareChoices.map((c, k) => ({ icon: ['♪♪♫', '♫♫', '–'][k] || '•', label: c, color: TILE_COL[k % 6] })), answer: lv.compareAnswer || 0 });
      if (my !== run) return;
      if (pick === (lv.compareAnswer || 0)) { sfx.good(); crowdCheer(); return; }
      // Replay one line of each poem with the drums only, then ask again.
      if (S.lean) S.instruct('Listen to both. Watch the big hops.');
      else say('Listen to both. Watch the big hops.', 'puzzled');
      for (const [pid, n] of [[mainPoemId, 1], [lv.poem, 1]]) {
        G.L = makeL(lineOf(pid, n), pid, 'shown');
        critsReset();
        renderLine(G.L, { poemRow: true });
        head(`<b>${esc(poemOf(pid).title || '')}</b>`);
        await kit.after(300);
        await modelLine(my, 0, G.L.syl.length, false);
        if (my !== run) return;
        await kit.after(400);
      }
    }
  }
  async function finish() {
    const my = run;
    const stars = starsFor(G.takes, NLIGHTS);
    G.phase = 'done';
    S.burst(new T.Vector3(0, 10, SIGN_Z + 1), { count: 70, up: 11, speed: 10 }); crowdCheer(1.6); G.lhBlink = 3;
    setMood('proud', 10);
    if (!G.completed) {
      G.completed = true;
      ctx.complete({ stars, score: G.lit.size, data: { takes: G.takes, level6: G.level6 } });
    }
    leanCard('PLAY AGAIN');
    await kit.cards.finish({ stars, score: G.lit.size, title: 'The harbor is lit!', lines: ['Story Harbor heard its good-night poem.', stars < 3 ? 'For a third star, make a take steadier than your first.' : S.lean ? 'Your beat got steady!' : 'Your beat got steady. That is rehearsal!'] });
    if (my !== run || !alive) return;
    G.li = 0; G.jamDone = true; G.results = {}; G.streak = 0; G.takes = []; G.lit.clear(); G.stanzasDone.clear();
    S.hud.set('lights', `0/${NLIGHTS}`); S.hud.set('streak', null);
    levelStart(my);
  }

  // ── a twist at the start of each line (v2: bursts with twists) ──
  function twist() {
    const n = G.twistN++ % 4;
    if (n === 0) staticPhotobomb();
    else if (n === 1) { horn(); G.lhBlink = 1.2; if (!RM) CROWD.forEach((c, k) => kit.after(k * 90, () => { c.vy = 4; })); }
    else if (n === 2) { if (!RM) { S.burst(new T.Vector3(-13, 9, -9), { count: 24, up: 4, speed: 7, colors: ['#ff5068', '#ffd21a', '#ffffff'] }); S.burst(new T.Vector3(12, 9.5, -9), { count: 24, up: 4, speed: 7, colors: ['#35dc8a', '#8ec640', '#ffffff'] }); } fireworks(); }
    else { quill.hop(0.9); if (!S.lean) S.shout('NEXT LINE!', new T.Vector3(QUILL_X - 1, 6.5, 2), { color: '#ff5068', size: 36 }); G.antGlow = 1; }
  }
  async function staticPhotobomb() {
    if (RM || S.lean) { stat.hop(S.lean ? 1.0 : 0.5); if (S.lean) sfx.play('staticGiggle'); return; }   // lean: a hop on his piling (the riser trip ended behind the mic)
    const p = stat.obj.position;
    stat.setMood('proud'); stat.hop(1.6, 420);
    sfx.play('staticGiggle');
    await kit.tween(p, { x: STATIC_X + 3.2, y: RISER_Y + 0.1, z: 3.4 }, 320, 'out');
    stat.setBase(RISER_Y + 0.1);
    stat.hop(0.9); if (!S.lean) staticSay('Hi, Voice! Hee hee.', 1500);   // lean: the hop is the hello
    await kit.after(500);
    await kit.tween(p, { x: STATIC_X, z: 2.3 }, 320, 'inOut');
    stat.setBase(SH.y);
    stat.setMood('happy');
  }

  // ── hints (F): Static's four rungs, five seconds apart ──
  const hintType = () => (G.phase === 'pulse' ? 'pulse' : G.take || (levels[G.li] && levels[G.li].mode === 'takes') ? 'takes' : 'scan');
  function onHint() {
    if (G.phase === 'jam') { say('Tap the STRONG pad for BOOM, the soft pad for tik.', 'happy', 3); return; }
    if (!['scan', 'pulse', 'take', 'takeReady'].includes(G.phase)) return;
    if (G.rung > 0 && kit.time - G.rungAt < 5) { stat.squash(0.3); staticSay('Wait for it…', 1200); return; }
    const lad = hintsCfg[hintType()] || [];
    if (G.rung >= 4) { staticSay(lad[3] || '', 3500); return; }
    G.rung++; G.rungAt = kit.time; G.hintsUsed++;
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(lad[1], 6000);
    else if (G.rung === 3) { if (S.lean) leanInset(hintType(), lad[2]); else showInset(hintType(), lad[2]); }
    else { staticSay(lad[3], 6000); staticDoes(); }
  }
  async function staticPoint() {
    const type = hintType();
    let x = 0;
    if (type === 'scan' && G.L) x = crit[Math.min(G.L.cursor, G.L.syl.length - 1)].x;
    else if (type === 'pulse') { G.statPulse = true; kit.after(8000, () => { G.statPulse = false; }); x = 0; }
    else if (type === 'takes') {
      const last = G.prevTake;
      let worst = -1, wr = 0;
      if (last) last.times.forEach((ts, k) => { const gs = gapsOf(ts); if (gs.length) { const r = Math.max(...gs) / Math.max(1, Math.min(...gs)); if (r > wr) { wr = r; worst = k; } } });
      staticSay(worst >= 0 && wr > 1.2 ? `Line ${last.ns[worst]} had your widest gap last time. Smooth that one!` : 'Tap like a slow walk: step, step, step, step.', 4500);
    }
    const my = ++G.statPoint;
    const p = stat.obj.position;
    stat.setMood('surprised'); sfx.play('hint');
    if (!RM) { await kit.tween(p, { x: Math.max(-11, x - 1.1), y: RISER_Y + 0.1, z: CRIT_Z + 1.5 }, 420, 'inOut'); stat.setBase(RISER_Y + 0.1); }
    stat.hop(0.9);
    if (type === 'scan') arrowPin.retarget(new T.Vector3(x, RISER_Y + 3.2, CRIT_Z)).show(true);
    await kit.after(type === 'pulse' ? 7000 : 2800);
    if (my !== G.statPoint) return;
    arrowPin.show(false);
    if (!RM) { await kit.tween(p, { x: STATIC_X, z: 2.3 }, 500, 'inOut'); }
    stat.setBase(SH.y); p.y = SH.y;
    stat.setMood('happy');
  }
  function showInset(type, text) {
    hideHelp();
    const box = document.createElement('div'); box.className = 'mc-inset';
    const ex = type === 'scan' ? [['be', 0], ['HIND', 1]] : type === 'pulse' ? [['har', 1], ['sleeps', 1], ['boats', 1], ['still', 1]] : [['hold', 1], ['on', 0], ['tight,', 1], ['…', 0]];
    box.innerHTML = `<div class="mc-inset__k">QUILL SHOWS YOU</div><div class="mc-inset__t">${esc(text || '')}</div><div class="mc-inset__row">${ex.map(([w, s]) => `<div class="mc-inset__c${s ? ' is-s' : ''}">${esc(w)}<i></i></div>`).join('')}</div>`;
    S.view.appendChild(box);
    G.inset = box;
    const cs = Array.from(box.querySelectorAll('.mc-inset__c'));
    let k = 0;
    const stop = kit.every(600, () => {
      if (G.inset !== box) { stop(); return; }
      cs.forEach((c, j) => c.classList.toggle('is-on', j === k % cs.length));
      const s = ex[k % ex.length][1]; if (s) boom(0.5); else tik(0.5);
      k++;
      if (k > ex.length * 3) { stop(); kit.after(2500, () => { if (G.inset === box) hideHelp(); }); }
    });
  }
  /** Lean rung 3: no hint box: on a scan Quill models the word you are on (the chips bounce, the critters hop) and says
   *  one short line; in the lantern or a take Quill says the hint in her balloon. */
  function leanInset(type, text) {
    if (type === 'scan' && G.L && G.phase === 'scan') {
      const L = G.L, { start, end } = wordOfSyllable(L.syl, Math.min(L.cursor, L.syl.length - 1));
      say('Listen to this word. Small hop or big hop?', 'happy');
      modelLine(run, start, end + 1, true);
      return;
    }
    say(text, 'happy');
  }
  function hideHelp() { if (G.inset) { G.inset.remove(); G.inset = null; } arrowPin.show(false); }
  async function staticDoes() {
    const my = run;
    await kit.after(500);
    if (my !== run) return;
    if (G.phase === 'scan' && G.L) {
      const L = G.L; const { end } = wordOfSyllable(L.syl, Math.min(L.cursor, L.syl.length - 1));
      while (G.phase === 'scan' && L.cursor <= end && L.cursor < L.syl.length && my === run) { onMark(L.beat[L.cursor]); await kit.after(380); }
    } else if (G.phase === 'pulse' && G.pulse) {
      const P = G.pulse; P.bpm = slowBpmOf(levels[G.li]); P.keepSlow = true; G.statAuto = 2;
    } else if (G.L) await modelLine(my, 0, G.L.syl.length, true);
  }

  // ── REMIX: Line Maker ──
  async function remixStart(my) {
    hud.title(`${qTitle} · Line Maker`);
    head('<b>REMIX</b>Line Maker');
    G.phase = 'card';
    leanCard('BUILD LINES', 'MY OWN');
    const k = await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: 'Line Maker', lines: [remixCfg.ask || 'Make two new lines that fit the beat and rhyme.', { text: 'Silly lines are welcome!', small: true }],
      keys: [{ key: 'space', label: 'BUILD LINES', primary: true }, { key: 'right', label: 'MY OWN WORDS' }] });
    if (my !== run) return;
    if (k === 'right') return ownStart(my);
    maker();
  }
  function maker() {
    const slots = remixCfg.slots;
    const n4 = slots[3].length;
    G.remix = { pick: [[0, 0, 0, 0], [1, 1, 1, Math.min(2, n4 - 1)]], cur: 0, tapped: 0 };
    G.phase = 'maker'; G.L = null;
    critsReset(); for (const c of crit) c.shown = c.i < 8; alignSoon = 2;
    setMid('');
    setLegend([{ key: 'left', label: 'SLOT' }, { key: 'right', label: 'SLOT' }, { key: 'space', label: 'NEXT TILE' }, { key: 'click', label: 'READ IT ON AIR' }]);
    glowLegend('space');
    renderMaker();
    ask('maker');
    say('Every tile is soft, STRONG. Do the two endings rhyme?', 'happy');
  }
  const tileText = (s, k) => { const t = remixCfg.slots[s][k]; return typeof t === 'string' ? t : t.text; };
  const tileObj = (s, k) => { const t = remixCfg.slots[s][k]; return typeof t === 'string' ? { text: t } : t; };
  function makerLine(r) { return G.remix.pick[r].map((k, s) => tileText(s, k)).join(' ').replace(/^./, (c) => c.toUpperCase()); }
  function renderMaker(noRhyme) {
    const R = G.remix;
    bodyEl.innerHTML = `<div class="mc-slots">${[0, 1].map((r) => `<div class="mc-slotrow"><span class="mc-slotrow__n">LINE ${r + 1}</span>${R.pick[r].map((k, s) => {
      const idx = r * 4 + s;
      const t = tileText(s, k);
      return `<div class="mc-slot${idx === R.cur ? ' is-cur' : ''}${s === 3 ? (noRhyme ? ' is-nor' : ' is-end') : ''}"><b>${esc(r === 0 && s === 0 || r === 1 && s === 0 ? t.replace(/^./, (c) => c.toUpperCase()) : t)}</b><span class="mc-slot__dots"><i></i><i class="is-strong"></i></span></div>`;
    }).join('')}</div>`).join('')}</div>`;
    const cur = R.cur % 4;
    for (let i = 0; i < 8; i++) { crit[i].mark = null; crit[i].awake = Math.floor(i / 2) === cur; crit[i].ts = i % 2 ? 1.2 : 0.7; }
  }
  function onMaker(key) {
    const R = G.remix; if (!R || G.phase !== 'maker') return;
    G.idle = 0;
    if (key === 'left' || key === 'right') { R.cur = (R.cur + (key === 'right' ? 1 : 7)) % 8; sfx.play('menuMove', { i: R.cur % 4 }); renderMaker(); return; }
    if (key === 'space') {
      const r = Math.floor(R.cur / 4), s = R.cur % 4;
      R.pick[r][s] = (R.pick[r][s] + 1) % remixCfg.slots[s].length;
      tik(0.7); kit.after(120, () => boom(0.6));
      critHop(s * 2, false); kit.after(140, () => critHop(s * 2 + 1, true));
      renderMaker(); return;
    }
    if (key === 'click') {
      const a = tileObj(3, R.pick[0][3]), b = tileObj(3, R.pick[1][3]);
      if (!rhymes(a, b)) {
        renderMaker(true);
        funnyOff(crit[7].x);
        say(a.text === b.text ? 'Both lines end with the same words. Pick a different ending that rhymes.' : 'Listen to the two endings. Do they match?', 'puzzled');
        return;
      }
      // It rhymes: read the couplet aloud and tap it through once (scan mode).
      const mk = (r) => { const syl = []; R.pick[r].forEach((k, s) => syl.push(...splitTile(tileText(s, k)))); syl[0] = syl[0].replace(/^./, (c) => c.toUpperCase()); return { n: r + 1, text: makerLine(r), syl, beat: '01'.repeat(syl.length / 2) }; };
      R.couplet = [mk(0), mk(1)]; R.tapped = 0;
      sfx.play('great'); crowdCheer(); S.shout('IT RHYMES!', new T.Vector3(0, 7.2, CRIT_Z), S.lean ? { color: '#8ec640' } : { color: '#8ec640', size: 52 });
      remixScan(run);
    }
  }
  async function remixScan(my) {
    const R = G.remix;
    const ln = R.couplet[R.tapped];
    G.L = makeL(ln, 'remix', 'shown');
    G.L.tries = 0;
    G.results[G.li] = G.results[G.li] || { first: 0, total: 0 };
    head(`<b>ON AIR</b>Your line ${R.tapped + 1} of 2`, true);
    critsReset();
    G.phase = 'scan';
    renderLine(G.L, { poemRow: true, youRow: true });
    setLegend(SCAN_LEGEND); guideGlow();
    ask('mine'); S.progress(`Line ${R.tapped + 1} of 2`);
    dSay('Read your line out loud and tap its beats.', 'happy');
  }
  async function remixLineDone(my) {
    const R = G.remix;
    R.tapped++;
    if (R.tapped < 2) return remixScan(my);
    const saved = R.couplet.map((l) => l.text);
    try { ctx.store.set(remixCfg.saveKey || 'signOffLines', saved); } catch (_) { /* optional */ }
    return remixDone(my, saved);
  }
  async function remixDone(my, saved) {
    G.phase = 'done';
    head('<b>SAVED</b>for the final show', true);
    leanCard('PLAY AGAIN');
    S.burst(new T.Vector3(0, 10, SIGN_Z + 1), { count: 60, up: 10 }); crowdCheer(1.5); G.lhBlink = 2;
    if (!G.completed) { G.completed = true; ctx.progress(1, 'sign-off lines made'); ctx.complete({ stars: 3, score: 1, data: { remix: true, signOffLines: saved } }); }
    await kit.cards.finish({ stars: 3, title: 'Your sign-off!', lines: saved.concat([{ text: 'Saved for the final show.', small: true }]).map((l) => (typeof l === 'string' ? l : l.text)) });
    if (my !== run || !alive) return;
    G.completed = false;
    G.remix = null; G.own = null;
    remixStart(my);
  }
  // own words: a blank row of up to 10 beats
  function ownStart(my) {
    G.own = { marks: [] };
    G.phase = 'own'; G.L = null;
    critsReset(); for (const c of crit) c.shown = c.i < NMAX; alignSoon = 2;
    head('<b>MY OWN WORDS</b>Say your line, tap its beats');
    setLegend(SCAN_LEGEND.concat([{ key: 'click', label: 'DONE' }])); glowLegend('space');
    renderOwn();
    ask('own');
    say('Write a line on paper. Say it and tap each beat.', 'happy');
  }
  function renderOwn(cmp) {
    const m = G.own.marks;
    const row = (arr, lab) => `<div class="mc-line"><div class="mc-lab"><span>${lab}</span></div>${Array.from({ length: Math.max(arr.length, lab === 'YOU' ? NMAX : arr.length) }, (_, i) => `<div class="mc-col"><div class="mc-dot mc-dot--${lab === 'YOU' ? 'you' : 'poem'}${arr[i] == null ? ' is-none' : arr[i] === '1' ? ' is-strong' : ''}"><i></i></div></div>`).join('')}</div>`;
    bodyEl.innerHTML = (cmp ? row(poemOf(mainPoemId).lines[0].beat.split(''), 'POEM') : '') + row(m, 'YOU');
  }
  function onOwn(key) {
    const O = G.own; if (!O || G.phase !== 'own') return;
    if (key === 'space' || key === 'right') { if (O.marks.length >= NMAX) { sfx.play('bump'); return; } const mk = key === 'space' ? '1' : '0'; O.marks.push(mk); critSet(O.marks.length - 1, mk); renderOwn(); return; }
    if (key === 'left') { if (!O.marks.length) return; O.marks.pop(); critSet(O.marks.length, null, { hop: false }); renderOwn(); return; }
    if (key === 'click') {
      if (fitsMeter(O.marks)) {
        sfx.good(); crowdCheer(); say('Four strong beats. It fits the poem.', 'proud');
        const saved = [`(my own line: ${O.marks.join('')})`];
        try { ctx.store.set(remixCfg.saveKey || 'signOffLines', saved); } catch (_) { /* optional */ }
        remixDone(run, ['Your own line fits the beat!']);
      } else {
        renderOwn(true);
        const n = O.marks.filter((x) => x === '1').length;
        say(`You tapped ${n} STRONG ${n === 1 ? 'beat' : 'beats'}. The poem has 4. Where could a word change?`, 'puzzled');
        sfx.miss();
      }
    }
  }

  // ── input routing ──
  function canAct() { return !S.cardOpen && !(kit.cards && kit.cards.open) && alive; }
  function onKey(key) {
    if (!canAct()) return;
    if (G.choose) { if (key === 'left') G.choose.move(-1); else if (key === 'right') G.choose.move(1); else if (key === 'space' || key === 'click') G.choose.pick(); return; }
    switch (G.phase) {
      case 'jam': return jamTap(key);
      case 'scan':
        if (key === 'space') return onMark('1');
        if (key === 'right') return onMark('0');
        if (key === 'left') return onBack();
        if (key === 'click') { const lv = levels[G.li] || {}; if (lv.model === 'on-request' && G.L && !G.busy) { const my = run; G.idle = 0; return modelLine(my, 0, G.L.syl.length, true); } sfx.play('bump', { gain: 0.6 }); }
        return;
      case 'pulse': if (key === 'space') return onPulseTap(); if (key === 'left') return onPulseBack(); return;
      case 'onairWait': if (key === 'click') { G.onAirPressed = true; } else sfx.play('bump', { gain: 0.6 }); return;
      case 'takeReady': if (key === 'click') return takeOnAir(); sfx.play('bump', { gain: 0.6 }); return;
      case 'take': if (key === 'space') return onTakeTap(); if (key === 'left') return onTakeBack(); return;
      case 'maker': return onMaker(key);
      case 'own': return onOwn(key);
      default: return;
    }
  }
  const offs = ['space', 'right', 'left', 'click', 'up', 'down', 'w', 'a', 's', 'd'].map((k) => keys.on(k, () => onKey(k)));
  offs.push(keys.on('f', onHint));
  // Pausing during a take throws the take away, with no penalty (spec §2).
  offs.push(kit.onPause((p) => { if (p && G.phase === 'take' && G.take) { G.take.onAir = false; G.phase = 'takeReady'; G.L = null; } else if (!p && G.phase === 'takeReady' && G.take) { G.take.times = G.take.ns.map(() => []); bodyEl.innerHTML = S.lean ? '<div class="mc-jam"><div class="mc-jam__t">FRESH TAKE</div></div>' : '<div class="mc-jam"><div class="mc-jam__t">FRESH TAKE</div><div class="mc-jam__say">Press <span class="s25-key">CLICK</span> ON AIR when ready.</div></div>'; head(whereEl.innerHTML, false); setLegend([{ key: 'click', label: 'ON AIR', glow: true }]); ask('ready'); S.progress(null); } }));

  function guideGlow() {
    const L = G.L, lv = levels[G.li] || {};
    if (G.phase !== 'scan' || !L) return;
    if ((lv.guided || G.remix) && L.cursor < L.syl.length) glowLegend(L.beat[L.cursor] === '1' ? 'space' : 'right');
    else glowLegend(null);
  }

  // ── the beat: the focus bed's own pulse lights the string lights and bops the crowd (the kit sets the music's layers
  // by level; no home-made drum loop on top). It steps aside for the lantern and the takes, and the music goes to
  // reading mode whenever there is a line to read. ──
  const stopBeat = onMusicBeat((bar) => {
    if (S.cardOpen || G.phase === 'done' || G.phase === 'pulse' || G.phase === 'take' || G.modelOn) return;
    G.lightsBeat = bar ? 0.6 : 0.35; if (bar) crowdBop();
  });

  // ── per frame ──
  const tmpV = new T.Vector3();
  let alignT = 0;
  S.onFrame((dt, t) => {
    readingHold(READ_PHASES.has(G.phase) || !!G.choose);
    // sizing passes
    if (alignSoon > 0) { alignSoon--; if (alignSoon === 0) { fitSign(); alignCritters(); } }
    alignT += dt; if (alignT > 0.5) { alignT = 0; alignCritters(); }
    pulseStep();
    // bot helper in the pulse level: Static taps the first beats on rung 4
    if (G.statAuto && G.phase === 'pulse' && G.pulse && G.pulse.beats.length) {
      const P = G.pulse; const b = P.beats.find((x) => x <= kit.time && !P.taps.some((y) => Math.abs(y - x) < 0.2));
      if (b != null && P.beats.indexOf(b) < 2 && kit.time - b < 0.05) { onPulseTap(); if (P.beats.indexOf(b) === 1) G.statAuto = 0; stat.hop(0.8); }
    }
    // critters
    let bi = 0, ei = 0, si = 0;
    for (const c of crit) {
      if (!c.shown) continue;
      c.x += (c.tx - c.x) * Math.min(1, dt * 10);
      c.vy -= 32 * dt; c.y += c.vy * dt; if (c.y <= 0) { if (c.vy < -4) c.sv += 5; c.y = 0; c.vy = 0; }
      c.size += (c.ts - c.size) * Math.min(1, dt * 12);
      c.sv += (-170 * c.sq - 12 * c.sv) * dt; c.sq += c.sv * dt;
      c.blink -= dt; if (c.blink < 0) { c.bl = 0.14; c.blink = 2 + Math.random() * 4; } if (c.bl > 0) c.bl -= dt;
      const q = Math.max(-0.4, Math.min(0.4, c.sq)) * (RM ? 0.3 : 1);
      const s = c.size;
      const bob = RM ? 0 : Math.sin(t * 3 + c.i * 0.8) * 0.04;
      const by = RISER_Y + 0.62 * s * (1 - q) + c.y + bob;
      const col = c.awake ? c.col : '#39c8ff';
      const rz = c.wob ? Math.sin(t * 16 + c.i) * 0.3 * c.wob : 0;
      bodies.set(bi++, c.x, by, CRIT_Z, s * (1 + q * 0.5), s * (1 - q), s * (1 + q * 0.5), 0, col, 0, rz);
      const sleepy = !c.awake;
      const eyS = sleepy ? 0.15 : c.bl > 0 ? 0.12 : 1;
      for (const k of [-1, 1]) {
        const ex = c.x + k * 0.22 * s, ey = by + 0.1 * s * (1 - q), ez = CRIT_Z + 0.55 * s;
        whites.set(ei, ex, ey, ez, s, s * eyS, s * 0.5);
        pupils.set(ei, ex + (c.wob ? Math.cos(t * 9) * 0.04 : 0), ey - 0.01, ez + 0.08 * s, s, s * eyS, s * 0.6);
        ei++;
      }
      shadows.set(si++, c.x, CRIT_Z, 0.62 * s * Math.max(0.4, 1 - c.y * 0.15), RISER_Y + 0.02);
    }
    // crowd: bob, hop, blink
    for (const c of CROWD) {
      c.vy -= 30 * dt; c.yy += c.vy * dt; if (c.yy <= 0) { c.yy = 0; c.vy = 0; }
      c.blink -= dt; if (c.blink < 0) { c.bl = 0.14; c.blink = 2 + Math.random() * 4; } if (c.bl > 0) c.bl -= dt;
      const bob = RM ? 0 : Math.sin(t * 2.2 + c.k) * (c.kind === 'seal' ? 0.12 : 0.05);
      const y = c.y + c.r * c.sy * 0.8 + c.yy + bob;
      bodies.set(bi++, c.x, y, c.z, c.r, c.r * c.sy, c.r, 0, c.c);
      if (c.kind === 'crab') { bodies.set(bi++, c.x - c.r * 0.95, y + 0.15 + Math.sin(t * 5 + c.k) * 0.1, c.z + 0.1, c.r * 0.42, c.r * 0.42, c.r * 0.42, 0, c.c); bodies.set(bi++, c.x + c.r * 0.95, y + 0.15 + Math.cos(t * 5 + c.k) * 0.1, c.z + 0.1, c.r * 0.42, c.r * 0.42, c.r * 0.42, 0, c.c); }
      if (c.kind === 'seal') bodies.set(bi++, c.x, y + c.r * c.sy * 0.15, c.z + c.r * 0.7, c.r * 0.35, c.r * 0.28, c.r * 0.3, 0, '#ffffff');
      const eyS = c.bl > 0 ? 0.12 : 1;
      for (const k of [-1, 1]) {
        const ex = c.x + k * 0.3 * c.r, ey = y + c.r * c.sy * 0.35, ez = c.z + c.r * 0.82;
        whites.set(ei, ex, ey, ez, c.r * 1.3, c.r * 1.3 * eyS, c.r * 0.6);
        pupils.set(ei, ex, ey, ez + 0.1 * c.r, c.r * 1.3, c.r * 1.3 * eyS, c.r * 0.6);
        ei++;
      }
    }
    bodies.count(bi); bodies.commit(); whites.count(ei); pupils.count(ei); whites.commit(); pupils.commit();
    shadows.count(si); shadows.commit();
    // harbor lights + string lights (pulse on the beat, twinkle at idle)
    G.lightsBeat = Math.max(0, (G.lightsBeat || 0) - dt * 2.5);
    if (G.lampFlash) { G.lampFlash.t -= dt; if (G.lampFlash.t <= 0) G.lampFlash = null; }
    lampXs.forEach((x, k) => {
      const on = G.lit.has(k + 1);
      const fl = G.lampFlash && G.lampFlash.k === k;
      bulbs.set(k, x, DOCK_Y + 2.75, LAMP_Z, 1, 1, 1, 0, on || fl ? (fl ? '#ffffff' : '#ffe566') : '#c5c9ce');
      const hs = on || fl ? 1 + (RM ? 0 : Math.sin(t * 3 + k) * 0.08) + G.lightsBeat * 0.25 + (fl ? 0.4 : 0) : 0.001;
      halos.set(k, x, DOCK_Y + 2.75, LAMP_Z, hs);
    });
    bulbs.count(NLIGHTS); bulbs.commit(); halos.count(NLIGHTS); halos.commit();
    let n = 0;
    strings.forEach(([a, b, sag, NN], si2) => {
      const N = NN || 14;
      for (let k = 1; k < N && n < 110; k++) {
        const u = k / N, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u - Math.sin(Math.PI * u) * sag, z = a[2] + (b[2] - a[2]) * u;
        const tw = RM ? 1 : (k + si2 + Math.floor(t * 2)) % 4 ? 1 : 0.75;
        const s = tw + G.lightsBeat * 0.35;
        strBulbs.set(n++, x, y - 0.2, z, s, s, s, 0, S.colors[(k + si2) % 6]);
      }
    });
    strBulbs.count(n); strBulbs.commit();
    // stars twinkle
    starPos.forEach(([x, y, z, s, p], k) => stars.set(k, x, y, z, s * (RM ? 1 : 0.75 + 0.35 * Math.sin(t * 1.7 + p)), undefined, undefined, 0, k % 9 === 0 ? '#ffd21a' : '#ffffff'));
    stars.count(starPos.length); stars.commit();
    // water: ripples drift, boat bobs
    glints.forEach((gq, k) => { gq.x += gq.v * dt * (RM ? 0.3 : 1); if (gq.x > 32) gq.x = -32; ripples.set(k, gq.x, 0.03, gq.z, gq.s * (1 + 0.2 * Math.sin(t + gq.p)), 1, gq.s * 0.3, 0, ['#ffd6d0', '#ffe566', '#cdf5dc', '#ffffff'][k % 4]); });
    ripples.count(glints.length); ripples.commit();
    MOOR.forEach(([x, z, c], k) => { const y = 0.35 + (RM ? 0 : Math.sin(t * 1.2 + k * 1.7) * 0.15), rz = RM ? 0 : Math.sin(t * 1.0 + k) * 0.05;
      hulls.set(k, x, y, z, 1, 1, 1, 0, c, 0, rz); masts.set(k, x - 0.4, y + 2.4, z, 1, 1, 1, 0, null, 0, rz); sails.set(k, x + 0.25 - rz * 2.4, y + 2.35, z, 1, 1, 0.14, 0, null, 0, rz); mastLights.set(k, x - 0.4 - rz * 4.5, y + 4.6, z, 1 + G.lightsBeat * 0.4, undefined, undefined, 0, ['#ffe566', '#ffd6d0', '#cdf5dc'][k % 3]); });
    hulls.count(MOOR.length); sails.count(MOOR.length); sails.commit(); masts.count(MOOR.length); mastLights.count(MOOR.length); hulls.commit(); masts.commit(); mastLights.commit();
    BOAT.position.y = RM ? 0 : Math.sin(t * 1.3) * 0.12; BOAT.rotation.z = RM ? 0 : Math.sin(t * 1.1) * 0.02;
    G.antGlow = Math.max(0, (G.antGlow || 0) - dt);
    antBall.scale.setScalar(1 + (G.antGlow > 0 ? 0.5 * Math.abs(Math.sin(t * 8)) : 0.15 * Math.sin(t * 3)));
    // lighthouse: the beam sweeps; on a stanza it blinks
    beamPivot.rotation.y = RM ? 0.6 : t * 0.6;
    G.lhBlink = Math.max(0, (G.lhBlink || 0) - dt);
    lhLamp.scale.setScalar(G.lhBlink > 0 ? 1 + 0.6 * Math.abs(Math.sin(t * 6)) : 1);
    beam.visible = !(G.lhBlink > 0 && Math.sin(t * 6) < 0);
    // the mic glows on a tap and when ON AIR
    G.micGlow = Math.max(0, (G.micGlow || 0) - dt * 1.6);
    const mg = Math.max(G.micGlow, G.take && G.take.onAir ? 0.35 + 0.15 * Math.sin(t * 4) : 0);
    micBodyMat.emissive.setRGB(mg * 0.9, mg * 0.25, mg * 0.45);
    if (qPin.shown) { const p = S.project(QB_AT); const w = qb.offsetWidth || 300; qOpts.offset[0] = Math.min(0, vwPx() - 14 - (p.x + w / 2)); }
    // Quill relaxes back to happy; Static's gull stays put
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) quill.setMood('happy'); }
    quill.look = 0;
    // idle nudge in scan levels (rung 1 by itself after 20 s)
    if (G.phase === 'scan' && !G.busy && !isRemix) { G.idle += dt; if (G.idle > 20) { G.idle = 0; G.rung = Math.max(G.rung, 1); G.rungAt = kit.time; staticPoint(); } }
    if (G.phase === 'jam') {
      G.jamT += dt / (kit.settings.timeScale || 1);   // easier controls: Slower keeps the jam open longer
      if (G.jamT > 15 || (G.jamTaps >= 12 && G.jamT > 9)) { G.phase = 'card'; endJam(); }
    }
    tmpV.set(0, 0, 0);
  });
  // contact shadows for fixed props
  const fixed = S.blobs(4);
  [[QUILL_X + 0.6, 1.8, 3.8], [MIC_X, 2.9, 1.1], [STATIC_X, 2.1, 1.2]].forEach(([x, z, r], i) => fixed.set(i, x, z, r, i === 0 ? 0.05 : DOCK_Y + 0.03));
  fixed.count(3); fixed.commit();

  // ── test hooks ──
  const hooks = {
    state() {
      const L = G.L, P = G.pulse;
      return {
        level: G.li + 1, mode: isRemix ? 'remix' : (levels[G.li] || {}).mode, phase: G.phase, line: L ? L.n : null, k: G.k, cursor: L ? L.cursor : null,
        marks: L ? L.marks.map((m) => (m == null ? '_' : m)).join('') : null, beat: L ? L.beat : null, lit: G.lit.size, bpm: P ? P.bpm : null,
        take: G.take ? G.takeN + 1 : null, takes: G.takes.map((t) => t.steadyLines.length), completed: G.completed, card: S.cardKind || (kit.cards.open ? kit.cards.current : null),
        choosing: !!G.choose, busy: G.busy, streak: G.streak, stats: S.stats(),
      };
    },
    get level() { return G.li + 1; },
    win() {
      run++; S.closeCard(); kit.cards.close(); if (G.chooseWrap) G.chooseWrap.remove(); G.choose = null;
      for (let n = 1; n <= NLIGHTS; n++) G.lit.add(n);
      const all = Array.from({ length: NLIGHTS }, (_, k) => k + 1);
      G.takes = [{ goal: 'steady', steadyLines: all.slice(0, 8), listenerYes: true }, { goal: 'steady', steadyLines: all.slice(0, 10), listenerYes: true }, { goal: 'steady', steadyLines: all, listenerYes: true }];
      G.completed = false; finish();
    },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const press = async (k, wait = 60) => { await keys.press(k, 40); await kit.after(wait); };
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap(S.cardKind === 'spicy' && o.skipSpicy ? 'right' : 'space', 200, 40); continue; }
        if (G.choose) {
          const c = G.choose;
          if (c.sel !== c.answer) { await press(((c.answer - c.sel + c.n) % c.n) <= c.n / 2 ? 'right' : 'left', 120); continue; }
          await press('space', 300); continue;
        }
        switch (G.phase) {
          case 'jam': await press(G.jamTaps % 3 === 2 ? 'right' : 'space', 260); continue;
          case 'scan': if (G.busy) { await kit.after(60); continue; } await press(G.L.beat[G.L.cursor] === '1' ? 'space' : 'right', 160); continue;
          case 'onairWait': case 'takeReady': await press('click', 300); continue;
          case 'take': if (G.busy) { await kit.after(50); continue; } await press('space', 700); continue;
          case 'pulse': {
            const P = G.pulse;
            const next = P && !P.judged ? P.beats.find((b) => b > kit.time - 0.15 && !P.taps.some((x) => Math.abs(x - b) < 0.25)) : null;
            if (next == null) { await kit.after(40); continue; }
            const wait = (next - kit.time) * 1000;
            if (wait > 30 * Math.max(1, kit.speed)) { await (kit.afterExact || kit.after)(Math.max(0, wait - 25 * Math.max(1, kit.speed))); continue; }   // a beat: never stretched by Slower
            await press('space', 40); continue;
          }
          case 'maker': {
            const R = G.remix;
            if (!R.triedOnce) { R.triedOnce = true; await press('click', 1600); continue; }
            const a = tileObj(3, R.pick[0][3]), b = tileObj(3, R.pick[1][3]);
            if (rhymes(a, b)) { await press('click', 400); continue; }
            if (R.cur !== 7) { await press('left', 90); continue; }
            await press('space', 150); continue;
          }
          case 'own': if (G.own.marks.length < 8) await press(G.own.marks.length % 2 ? 'space' : 'right', 150); else await press('click', 400); continue;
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
      stopBeat(); V.destroy();
      for (const off of offs) { try { off(); } catch (_) { /* gone */ } }
      try { sfx.stopSpeech && sfx.stopSpeech(); } catch (_) { /* no speech */ }
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() {}, resume() {},
  };
}

/** The gull: a white billboard bird with a big eye; mood 'squawk' opens the beak. */
function drawGull(g, w, h, mood) {
  const s = w / 256;
  g.save(); g.scale(s, s); g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = INK;
  // legs
  g.strokeStyle = '#ff6a13'; g.lineWidth = 8;
  g.beginPath(); g.moveTo(110, 200); g.lineTo(104, 244); g.moveTo(142, 200); g.lineTo(150, 244); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 7;
  // body
  g.fillStyle = '#ffffff';
  g.beginPath(); g.ellipse(126, 160, 78, 56, -0.1, 0, Math.PI * 2); g.fill(); g.stroke();
  // wing
  g.fillStyle = '#c5c9ce';
  g.beginPath(); g.moveTo(70, 140); g.quadraticCurveTo(120, 120, 176, 150); g.quadraticCurveTo(140, 196, 64, 176); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#5f5f6b'; g.beginPath(); g.moveTo(64, 176); g.lineTo(40, 168); g.lineTo(70, 160); g.closePath(); g.fill(); g.stroke();
  // head
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(176, 96, 46, 0, Math.PI * 2); g.fill(); g.stroke();
  // beak
  g.fillStyle = '#ffd21a';
  if (mood === 'squawk') {
    g.beginPath(); g.moveTo(208, 88); g.lineTo(252, 70); g.lineTo(214, 100); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(208, 106); g.lineTo(250, 124); g.lineTo(212, 116); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#e8112d'; g.beginPath(); g.moveTo(212, 100); g.lineTo(238, 98); g.lineTo(212, 108); g.closePath(); g.fill();
  } else { g.beginPath(); g.moveTo(208, 92); g.lineTo(250, 104); g.lineTo(208, 112); g.closePath(); g.fill(); g.stroke(); }
  // eye + brow
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(184, 86, 17, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = INK; g.beginPath(); g.arc(189, 88, 8, 0, Math.PI * 2); g.fill();
  if (mood === 'squawk') { g.lineWidth = 8; g.beginPath(); g.moveTo(164, 62); g.lineTo(200, 70); g.stroke(); }
  g.restore();
}
