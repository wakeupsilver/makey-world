// MAKEY MAKEY WORLD — play/games/tally-board.js  ·  "Light Up the Scoreboard" (math-01, 4.NBT.A.1–2)
// Spec: docs/curriculum/games/tally-board.md. Content: web/data/quests/math-01.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js.
//
// The model (spec §1): four place pads, one per seat. Every tap adds ONE unit of that place: a little
// critter token drops into that seat's bin. Ten critters in a bin snap together into one critter of the
// next shape and hop one seat left. No questions, no answer buttons: the big Angle Park scoreboard shows
// the target and lights up the moment your bins match it.
//
// Pure, DOM-free functions are exported for Node tests: applyTap, applyLever, undo, par, sign,
// decidingPlace, toWords, solve, selfTest (node -e "import('./web/play/games/tally-board.js').then(m=>console.log(m.selfTest()))").

import { createStage25d, leanLine } from '../kit/stage25d.js';

export const meta = {
  id: 'tally-board', title: 'Light Up the Scoreboard', pathway: 'math',
  controls: ['right', 'up', 'left', 'space', 'down', 'click'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure logic ───────────────────────────────────────────
export const PLACE_IDS = ['ones', 'tens', 'hundreds', 'thousands', 'tenThousands', 'hundredThousands'];
export const POW = [1, 10, 100, 1000, 10000, 100000];
const KEY_OF = ['right', 'up', 'left', 'space', null, null];
const NAME1 = ['one', 'ten', 'hundred', 'thousand', 'ten thousand', 'hundred thousand'];
const LABEL = ['ONES', 'TENS', 'HUNDREDS', 'THOUSANDS', 'TEN THOUSANDS', 'HUNDRED THOUSANDS'];
const plural = (i) => NAME1[i] + 's';
const idx = (id) => PLACE_IDS.indexOf(id);

export const digitsOf = (v) => POW.map((p) => Math.floor(v / p) % 10);
export const valueOf = (count) => count.reduce((s, c, i) => s + c * POW[i], 0);
export const fmt = (n) => Number(n).toLocaleString('en-US');

/** One tap on `place` (0 = ones). Bundling: ten in a seat snap into one of the next seat (cascades). */
export function applyTap(state, place, { bundle = true, maxValue = 999999, maxPerPlace = 19 } = {}) {
  const count = state.count.slice();
  if (!bundle) {
    if (count[place] >= maxPerPlace) return { state, ok: false, snaps: [] };
    count[place] += 1;
    return { state: { count, value: valueOf(count) }, ok: true, snaps: [] };
  }
  if (valueOf(count) + POW[place] > maxValue) return { state, ok: false, snaps: [] };
  count[place] += 1;
  const snaps = [];
  for (let i = place; i < 5 && count[i] >= 10; i++) { count[i] -= 10; count[i + 1] += 1; snaps.push({ from: i, to: i + 1 }); }
  return { state: { count, value: valueOf(count) }, ok: true, snaps };
}
/** The ×10 lever: every digit slides one seat left; a 0 fills the ones seat. */
export function applyLever(state, maxValue = 999999) {
  if (state.value * 10 > maxValue || state.count[5] > 0) return { state, ok: false };
  const count = [0, ...state.count.slice(0, 5)];
  return { state: { count, value: valueOf(count) }, ok: true };
}
/** Take back: pop the last snapshot. game = { count, value, actions: [snapshots], actionCount }. */
export function undo(game) {
  if (!game.actions.length) return { game, ok: false };
  const actions = game.actions.slice();
  const snap = actions.pop();
  return { game: { ...game, count: snap.count.slice(), value: snap.value, actions, actionCount: Math.max(0, game.actionCount - 1) }, ok: true };
}
/** Fewest taps to build `target` from 0 with the enabled pads (a dark seat's need moves right ×10). */
export function par(target, disabledPads = [], enabled = ['ones', 'tens', 'hundreds', 'thousands']) {
  const d = digitsOf(target);
  let taps = 0, carry = 0;
  for (let i = 5; i >= 0; i--) {
    const need = d[i] + carry * 10;
    const on = enabled.includes(PLACE_IDS[i]) && !disabledPads.includes(PLACE_IDS[i]);
    if (on) { taps += need; carry = 0; } else carry = need;
  }
  return carry ? Infinity : taps;
}
/** The next pad to press (place index) to build `diff` more, biggest first. */
function nextPlace(diff, enabledIdx) {
  const d = digitsOf(diff);
  let carry = 0;
  for (let i = 5; i >= 0; i--) {
    const need = d[i] + carry * 10;
    if (enabledIdx.includes(i)) { if (need > 0) return i; carry = 0; } else carry = need;
  }
  return -1;
}
export const sign = (a, b) => (a > b ? '>' : a < b ? '<' : '=');
export function decidingPlace(a, b) {
  const da = digitsOf(a), db = digitsOf(b);
  for (let i = 5; i >= 0; i--) if (da[i] !== db[i]) return PLACE_IDS[i];
  return null;
}
const ONES_W = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS_W = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const w99 = (n) => (n < 20 ? ONES_W[n] : TENS_W[Math.floor(n / 10)] + (n % 10 ? '-' + ONES_W[n % 10] : ''));
const w999 = (n) => [Math.floor(n / 100) ? ONES_W[Math.floor(n / 100)] + ' hundred' : '', n % 100 ? w99(n % 100) : ''].filter(Boolean).join(' ');
/** 0–999,999 in words: "three thousand, four hundred five" (comma after thousands only before hundreds). */
export function toWords(n) {
  n = Math.max(0, Math.floor(n));
  if (!n) return 'zero';
  const th = Math.floor(n / 1000), r = n % 1000;
  if (!th) return w999(r);
  const head = w999(th) + ' thousand';
  return r ? head + (r >= 100 ? ', ' : ' ') + w999(r) : head;
}
/** Breadth-first search over {taps on pads, lever}: the shortest action list from `start` to a goal value. */
export function solve(start, isGoal, { pads = [0, 1, 2, 3], lever = false, maxDepth = 20, maxValue = 999999 } = {}) {
  if (isGoal(start)) return [];
  const prev = new Map([[start, null]]);
  let frontier = [start];
  for (let d = 0; d < maxDepth && frontier.length; d++) {
    const next = [];
    for (const v of frontier) {
      const moves = pads.map((p) => ['t' + p, v + POW[p]]);
      if (lever) moves.push(['L', v * 10]);
      for (const [a, nv] of moves) {
        if (nv > maxValue || prev.has(nv)) continue;
        prev.set(nv, [v, a]);
        if (isGoal(nv)) {
          const path = [];
          for (let x = nv; prev.get(x); x = prev.get(x)[0]) path.unshift(prev.get(x)[1]);
          return path;
        }
        next.push(nv);
      }
    }
    frontier = next;
  }
  return null;
}
/** Node self-test of the pure functions (spec §11). Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  const st = (v) => ({ count: digitsOf(v), value: v });
  let r = applyTap(st(9), 0); eq([r.state.value, r.snaps.length], [10, 1], '9 + 1 one');
  r = applyTap(st(99), 0); eq([r.state.value, r.snaps.length], [100, 2], '99 + 1');
  r = applyTap(st(9999), 0); eq([r.state.value, r.snaps.length], [10000, 4], '9,999 + 1');
  eq(applyLever(st(34)).state.value, 340, 'lever 34');
  eq(par(130, ['hundreds']), 13, 'par(130, no hundreds)');
  eq(par(1050, ['thousands']), 15, 'par(1050, no thousands)');
  eq(par(3405), 12, 'par(3405)');
  eq(decidingPlace(4270, 4720), 'hundreds', 'decidingPlace(4270, 4720)');
  eq(toWords(3405), 'three thousand, four hundred five', 'toWords 3405');
  eq(toWords(2020), 'two thousand twenty', 'toWords 2020');
  eq(toWords(1960), 'one thousand, nine hundred sixty', 'toWords 1960');
  eq(sign(4000, 3899), '>', 'sign');
  const u = undo({ count: digitsOf(10), value: 10, actions: [st(9)], actionCount: 1 });
  eq([u.game.value, u.game.actionCount], [9, 0], 'undo');
  for (const lv of (config && config.levels) || []) {
    for (const it of lv.items || []) {
      const pads = (it.pads || lv.pads || []).map(idx).filter((i) => !(it.disabledPads || []).includes(PLACE_IDS[i]));
      const limit = it.par != null ? it.par : it.budget;
      const goal = it.type === 'compare' ? (v) => sign(v, it.rival) === it.goal : (v) => v === it.target;
      const path = solve(it.start || 0, goal, { pads, lever: it.type === 'lever', maxDepth: limit });
      if (!path) f.push(`level ${lv.id} item ${it.target || it.rival}: not reachable in ${limit}`);
      else if (path.length !== limit && it.type !== 'compare') f.push(`level ${lv.id} item ${it.target}: par ${limit} but best is ${path.length}`);
    }
  }
  return f;
}

// ─────────────────────────────────────────── the game ───────────────────────────────────────────
// Place colors = the clip palette (docs/design/08 §5): ones banana, tens orange, hundreds green, thousands red, then lime, sky.
const COL = ['#ffd21a', '#ff6a13', '#00b85c', '#e8112d', '#8be12a', '#39c8ff'];
const COL_DARK = ['#e0a400', '#d94a00', '#00873f', '#b80c22', '#5fae12', '#1a9fd6'];
const SP = 3.3, BOARD_X = -2.8, FLOOR = 1.0, SB_Z = -3.4, SB_Y = 9.5;
// Shouts (SNAP!, OOPS!) pop inside the bins, below the YOU digits and above the pad labels (QA: never over words).
const SHOUT_Y = FLOOR + 2.9;
// After a card closes, its keys (SPACE is also the THOUSANDS pad) stay deaf to the pads while they are mashed (QA #7).
const CARD_KEY_LOCK = 400, CARD_KEY_LOCK_MAX = 1000;
const TALLY_X = 8.0, LEFT_X = -12.2;

const GAME_CSS = `
.tb-you{display:grid;place-items:center;width:70px;height:78px;border-radius:14px;background:#fff;color:#1f1a2e;border:4px solid #1f1a2e;
  box-shadow:0 5px 0 #1f1a2e;font-family:var(--font-shout);font-size:52px;line-height:1;transition:transform .12s}
.tb-you.is-bump{animation:s25-pop .3s ease-out}
.s25-digit.is-over,.tb-you.is-over{outline:5px dashed #e8112d;outline-offset:4px;animation:tb-wob .5s ease-in-out infinite}
.s25[data-motion=reduced] .is-over{animation:none}
@keyframes tb-wob{25%{transform:rotate(-5deg)}75%{transform:rotate(5deg)}}
.s25-digit.is-q{color:#ffd21a;opacity:.75}
.tb-dark{background:#6f757c;color:#fff;border-color:#1f1a2e}
.tb-dim{opacity:.55}
.tb-pad{display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 12px 4px;border-radius:16px;font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label)}
.tb-pad span{text-align:center;line-height:1.05}
.tb-pad .s25-key{height:28px;font-family:var(--font-key);font-size:var(--type-xs);min-width:30px}
.tb-top{display:flex;align-items:center;gap:10px;max-width:640px;white-space:normal;text-align:center;font-family:var(--font-read)}
.tb-top b{font-family:var(--font-shout);font-weight:400;font-size:var(--type-xs);color:#fff;background:#e8112d;border:3px solid #1f1a2e;border-radius:9px;padding:2px 8px 3px}
.tb-cmp{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 14px 12px;border-radius:20px;background:#fff;border:4px solid #1f1a2e;box-shadow:5px 5px 0 #1f1a2e;white-space:nowrap}
.tb-cmp__row{display:flex;align-items:baseline;gap:8px;font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label)}
.tb-cmp__row b{font-family:var(--font-shout);font-weight:400;font-size:var(--type-m);letter-spacing:0}
.tb-cmp__sign{font-family:var(--font-shout);font-size:72px;line-height:.9;color:#e8112d;transition:transform .2s}
.tb-cmp__sign.is-goal{color:#2f6a00}
.tb-cmp__words{font-family:var(--font-read);font-weight:700;font-size:var(--type-s)}
.tb-lever{font-family:var(--font-shout)}
.tb-inset{position:absolute;left:16px;top:14px;padding:12px 16px 14px;border-radius:18px;background:#fff;border:4px solid #1f1a2e;box-shadow:5px 5px 0 #1f1a2e;
  font-family:var(--font-read);font-weight:600;font-size:var(--type-s);max-width:360px;animation:s25-pop .3s ease-out}
.tb-inset__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#8f2f00}
.tb-inset__seats{display:flex;gap:6px;margin-top:8px}
.tb-inset__seat{display:grid;place-items:center;width:52px;height:58px;border-radius:10px;background:#fff;color:#1f1a2e;font-family:var(--font-shout);font-size:var(--type-xl);border:3px solid #1f1a2e}
.tb-inset__seat.is-hl{outline:4px dashed #e8112d;outline-offset:2px}
.tb-inset__names{display:flex;gap:6px;font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label)}
.tb-inset__names span{width:52px;text-align:center}
.tb-arrow{font-family:var(--font-shout);font-size:var(--type-hero);color:#e8112d;-webkit-text-stroke:3px #1f1a2e;paint-order:stroke fill;animation:tb-bob .6s ease-in-out infinite}
@keyframes tb-bob{50%{transform:translateY(-10px)}}
.tb-static{max-width:250px;font-size:var(--type-s);padding:10px 14px 12px}
.tb-static .s25-bubble__who{background:#9ea3a8;color:#1f1a2e}
/* ── lean screen (?ui=lean, docs/design/11 + 12): goal on the line, keys under the game, information on the objects ── */
/* talk balloons with a tail on whoever speaks (no name tags: the tail says who); --tail keeps it on the speaker */
.tb-bal{overflow:visible;max-width:300px;font-size:var(--type-m);line-height:1.25;padding:11px 16px 12px}
.tb-bal .s25-bubble__who{display:none}
.tb-bal::before,.tb-bal::after{content:'';position:absolute;pointer-events:none}
.tb-bal::before{bottom:-23px;width:26px;height:22px;background:#1f1a2e}
.tb-bal::after{bottom:-15px;width:17px;height:16px;background:#fff}
.tb-bal--bl::before{left:calc(20px + var(--tail,0px));clip-path:polygon(0 0,100% 0,0 100%)}
.tb-bal--bl::after{left:calc(24px + var(--tail,0px));clip-path:polygon(0 0,100% 0,0 100%)}
.tb-bal--b::before{left:calc(50% - 13px + var(--tail,0px));clip-path:polygon(0 0,100% 0,50% 100%)}
.tb-bal--b::after{left:calc(50% - 8px + var(--tail,0px));clip-path:polygon(0 0,100% 0,50% 100%)}
.tb-bal.tb-static{max-width:260px;font-size:var(--type-s)}
/* the one counter: your taps out of Tally's, beside your digits (only while a score counts taps) */
.tb-taps{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);text-transform:uppercase}
.tb-taps.is-par{background:#ffd21a;color:#1f1a2e}
.tb-taps.is-over{background:#fff;color:#c40e26}
.s25--full .tb-pad{font-size:var(--type-xs);padding:2px 9px 3px}
/* the < = > sign hangs on the scoreboard's left side, between the rival's row and yours */
.tb-cmp.is-lean{gap:2px;padding:6px 10px 8px;border-radius:16px;box-shadow:4px 4px 0 #1f1a2e}
.tb-cmp.is-lean .tb-cmp__row{display:none}
.tb-cmp.is-lean .tb-cmp__sign{font-size:60px}
/* keys: keycap + a small picture of what each one does; a pad key is the critter it drops (the pad's name is on the
   pad in the scene, said once); keys that do nothing right now leave the bar */
.tb-kpic{flex:none;display:inline-grid;place-items:center;line-height:0}.tb-kpic[hidden]{display:none}
.tb-kpic svg{display:block;width:30px;height:30px;filter:drop-shadow(0 2px 0 rgba(31,26,46,.35))}
.s25--lean .tb-rail .s25-tool.tb-bare{min-width:0;padding:4px 14px 4px 8px}
.tb-rail .s25-tool.tb-bare .s25-tool__label{display:none}
.s25--full .tb-inset{top:10px;left:auto;right:10px;max-width:300px}
.s25--full .tb-inset__k{display:none}
@media (max-width:1150px){.tb-kpic svg{width:24px;height:24px}.tb-bal{font-size:var(--type-s);max-width:240px}.tb-bal.tb-static{max-width:220px}
  .s25--full .tb-inset{max-width:270px}}
`;
// Lean pictures on the keys (what each one does): each pad drops its own critter (the token shapes in the bins),
// BACK takes one back, ×10 is the lever, NEXT and AGAIN after a lit board, CLUE makes the mystery card.
const KPIC = (body) => `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true">${body}</svg>`;
const EYES = (x, y) => `<circle cx="${x - 4}" cy="${y}" r="3" fill="#fff"/><circle cx="${x + 4}" cy="${y}" r="3" fill="#fff"/><circle cx="${x - 4}" cy="${y + 0.6}" r="1.4" fill="#1f1a2e"/><circle cx="${x + 4}" cy="${y + 0.6}" r="1.4" fill="#1f1a2e"/>`;
const KEY_PICS = {
  ones: KPIC(`<circle cx="17" cy="18" r="11" fill="#ffd21a" stroke="#1f1a2e" stroke-width="3"/>${EYES(17, 17)}`),
  tens: KPIC(`<rect x="10" y="3" width="14" height="28" rx="4" fill="#ff6a13" stroke="#1f1a2e" stroke-width="3"/>${EYES(17, 12)}`),
  hundreds: KPIC(`<rect x="4" y="5" width="26" height="24" rx="4" fill="#00b85c" stroke="#1f1a2e" stroke-width="3"/>${EYES(17, 14)}`),
  thousands: KPIC(`<path d="M5 11l8-6h16v18l-8 6H5z" fill="#b80c22" stroke="#1f1a2e" stroke-width="3" stroke-linejoin="round"/><rect x="5" y="11" width="16" height="18" fill="#e8112d" stroke="#1f1a2e" stroke-width="3"/>${EYES(13, 18)}`),
  back: KPIC(`<path d="M11 9h11a8 8 0 0 1 0 16H9" fill="none" stroke="#1f1a2e" stroke-width="4" stroke-linecap="round"/><path d="M14 3l-7 6 7 6" fill="none" stroke="#1f1a2e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`),
  lever: KPIC(`<rect x="5" y="23" width="24" height="8" rx="3" fill="#1f1a2e"/><path d="M17 24L24 8" stroke="#1f1a2e" stroke-width="4" stroke-linecap="round"/><circle cx="24.5" cy="7.5" r="5" fill="#e8112d" stroke="#1f1a2e" stroke-width="2.5"/>`),
  next: KPIC(`<path d="M5 17h20" stroke="#1f1a2e" stroke-width="4.5" stroke-linecap="round"/><path d="M18 8l9 9-9 9" fill="none" stroke="#1f1a2e" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`),
  again: KPIC(`<path d="M27 17a10 10 0 1 1-4-8" fill="none" stroke="#1f1a2e" stroke-width="4" stroke-linecap="round"/><path d="M25 3v7h-7" fill="none" stroke="#1f1a2e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`),
  clue: KPIC(`<rect x="5" y="6" width="24" height="22" rx="3" fill="#fff" stroke="#1f1a2e" stroke-width="3"/><path d="M14 13q0-4 3.5-4t3.5 3.5q0 2.5-3.5 3.5v2" fill="none" stroke="#1f1a2e" stroke-width="2.8" stroke-linecap="round"/><circle cx="17.5" cy="23" r="1.7" fill="#1f1a2e"/>`),
};
const PAD_PIC = ['ones', 'tens', 'hundreds', 'thousands'];
// Lean: Tally's balloon at an item's start tells the story; the instruction line already says the goal, so a prompt
// that is only the goal gets no balloon (''), and a prompt with both keeps only the story. Prompts not listed are
// shown whole (all are ≤ 12 words after the Dec 5 wording pass).
const LEAN_STORY = {
  'New: a TENS pad! Make 34.': 'New: a TENS pad!',
  'Make 12.': '', 'Make 50.': '', 'Make 250.': '', 'Make 406.': '', 'Make two thousand twenty.': '', 'Make 7,000 + 1.': '',
  'Make one thousand, nine hundred sixty.': '', 'The score is 190. Make it two hundred.': 'The score is 190.',
  "Pip's trick: 3,405. Tally did it in 12 taps.": "Pip's trick! I did it in 12 taps.",
  'Static took the HUNDREDS clip. Make 130 anyway.': 'Static took the HUNDREDS clip!',
  'Now the THOUSANDS clip is gone. Make 1,400.': 'Now the THOUSANDS clip is gone!',
  'Still no THOUSANDS pad. Make 1,050.': '', "All the pads are back. Build Tally's clue.": 'All the pads are back!',
  'Get from 34 to 3,400.': '', 'Get from 6 to 6,000.': '', 'Get from 405 to 4,050.': '',
  'Get from 52 to 5,230. Use the lever and some taps.': 'Use the lever and some taps.',
  'Rival score: 3,899. Make the sign say > in 4 taps.': 'Watch the sign. Make it say >.',
  'Tie this score. Make the sign say =.': 'Make the sign say =.',
  'Rival score: 9,987. Beat it in 10 taps.': '', 'Build this mystery score.': '',
};
// Balloon lines over 12 words get a short twin here (stage25d leanLine); the bot run must leave window.__leanLong empty.
const LEAN_SAY = {};

const FALLBACK = {
  maxValue: 999999,
  levels: [{ id: 1, name: 'Ones and tens', pads: ['ones', 'tens'], items: [{ type: 'build', show: 'numeral', target: 12, par: 3, scored: true, prompt: 'Make 12.', after: '1 ten and 2 ones.' }] }],
  feedbackLines: { over: 'Open circuit! {n} too many in the {place} bin. Take some back.', under: 'Not yet. Look at the {place} bin.',
    bundle: 'Snap! Ten {from} made one {to}.', disabledPad: 'That pad has no clip! What else makes one {name}?',
    overBudget: 'It works! Tally did it in {par} taps. Can you?', atPar: 'Big pads first! {par} taps, just like Tally.',
    leverSlide: 'Whirr! Every digit slid one bin to the left.', compare: '{a} is {word} {b}. The {place} bin decides.' },
  hints: { build: ['', 'Start with the biggest bin. How many do you need?', 'Watch Tally make 230: 2 taps on hundreds, 3 on tens.', 'I tapped the first pad for you. Now you finish!'] },
  captions: { tap: 'tick', bundle: 'snap! ten made one', lever: 'whirr, every digit slides left', match: 'ding! the boards match', undo: 'pop, one taken back' },
  remix: { bundling: false, maxPerPlace: 19, saveKey: 'mysteryScores', maxSaved: 5, clueTemplate: '{th} thousands, {h} hundreds, {t} tens, {o} ones' },
};
const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));

// ── sound (docs/design/09-MUSIC-AND-SOUND.md) ──
// The kit already plays each rail key's note, the card stingers and the focus bed (game0…game4 by level). The game
// adds bank sounds (sfx.play) and its own signature recipes, built in the doc's style (§3.1): a bright transient + a
// tuned body in the music's key, varied every play, rate-limited (never queued), skipped when sound is off. They go to
// the shared engine's feedback bus, so they sit in the same mix as the bank (no limiter on their transients).
function makeVoice(sfx) {
  const last = {};
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  return (name, gap, fn) => {
    try {
      const e = sfx.engine;
      if (!e || sfx.muted || e.muted) return false;
      const c = e.ready(), B = c && e.buses;
      if (!B || !B.cat) return false;
      const t = c.currentTime + 0.002;
      if (last[name] != null && t - last[name] < gap) return false;
      last[name] = t;
      const dest = B.cat.feedback, v = e.rv(0.06);
      fn({ v, rv: e.rv, rand: e.rand, hz, sc: e.sc, pen: e.pen,
        T: (p) => e.tone(dest, t + (p.at || 0), { ...p, g: (p.g || 0) * v }),
        N: (p) => e.noise(dest, t + (p.at || 0), { ...p, g: (p.g || 0) * v }) });
      return true;
    } catch (_) { return false; }
  };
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
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, C.captions || {});
  const hintsCfg = C.hints || FALLBACK.hints;
  const levels = (Array.isArray(C.levels) && C.levels.length && C.levels[0].items ? C.levels : FALLBACK.levels);
  const MAXV = C.maxValue || 999999;
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const isRemix = ctx.mode === 'remix';
  const RM = kit.reducedMotion;
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;

  // ── stage ──
  const LEAN = kit.ui === 'lean';                     // the lean screen (?ui=lean, docs/design/11)
  // lean: Tally steps right, clear of the scoreboard, so her balloon has the open air above her booth
  const TX = LEAN ? TALLY_X + 1.5 : TALLY_X;
  const S = createStage25d(root, kit, {
    frame: '#ff6a13', frameDark: '#8f2f00', frameInk: '#1f1a2e',   // math = orange clip (brand.css --path-math)
    label: 'Angle Park: a toy scoreboard with four place-value bins full of critter tokens',
    rail: [
      { key: 'space', label: LEAN ? 'THOUSANDS' : '1000s', color: COL[3] }, { key: 'left', label: LEAN ? 'HUNDREDS' : '100s', color: COL[2] },
      { key: 'up', label: LEAN ? 'TENS' : '10s', color: COL[1] }, { key: 'right', label: LEAN ? 'ONES' : '1s', color: COL[0] },
      { key: 'down', label: 'BACK', color: '#ffffff' }, { key: 'click', label: '×10', color: '#8ec640' },
    ],
    transport: [{ key: 'down', label: 'TAKE BACK' }, { key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    hud: [{ id: 'taps', label: 'TAPS', value: 0 }, { id: 'par', label: 'TALLY', value: null }, { id: 'combo', label: 'COMBO', value: null }, { id: 'lit', label: 'LIT', value: '★0' }],
    // lean: the 3D view is wider and shorter; it pulls in on the board and Tally (less empty floor on the left)
    camera: LEAN ? { fov: 26, tilt: 22, target: [-1.2, 5.6, 0.4], fit: [26.5, 15.4], sway: 0.3 }
      : { fov: 26, tilt: 22, target: [-2.4, 5.5, 0.4], fit: [27.5, 16.2], sway: 0.3 },
    // one-switch scan only walks the keys that are on the bar right now
    scanKeys: () => (LEAN ? ['left', 'up', 'down', 'right', 'space', 'click'].filter((k) => { const b = railBtn(k); return b && !b.hidden; }) : null),
    lean: true,                     // no face on the instruction line: Tally already stands in the scene (owner, Dec 4: one face, one place)
  });
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  const railEl = S.shell.querySelector('.s25-rail');
  if (S.lean && railEl) railEl.classList.add('tb-rail');
  /** Lean: keycap + small picture + one word; `hide` takes a key off the bar (a pad not taught yet). */
  function railSet(key, label, pic, { off = false, hide = false, name = '' } = {}) {
    const b = railBtn(key); if (!b) return;
    // a pad key is bare: keycap + the critter it drops (its name is on the pad in the scene); `name` is its spoken name
    b.classList.toggle('tb-bare', !label);
    if (b.hidden !== hide) b.hidden = hide;
    const svg = pic ? KEY_PICS[pic] || '' : '';
    let pe = b.querySelector('.tb-kpic');
    if (!pe && svg) { pe = document.createElement('span'); pe.className = 'tb-kpic'; b.insertBefore(pe, b.querySelector('.s25-tool__label')); }
    if (pe && pe.dataset.k !== (svg ? pic : '')) { pe.dataset.k = svg ? pic : ''; pe.innerHTML = svg; pe.hidden = !svg; }
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label || name} (${S.keycap(key)})`); }
    S.rail.off(key, !!off);
  }
  const T = S.THREE;
  // Juice limits (docs §4 classroom-calm rules): shake ≤ 4 px, at most once per 500 ms, never on a wrong answer;
  // hit-stop 40–80 ms on successes only, off with "Less motion" and "Slower".
  let lastShake = -9;
  const shake = (px) => { if (S.time - lastShake < 0.5) return; lastShake = S.time; S.bump(Math.min(4, px)); };
  const hitStop = (ms) => { if (!S.reducedMotion && !(kit.settings && kit.settings.slower)) S.hitPause(Math.max(40, Math.min(80, ms))); };
  // ── this game's sounds ──
  const voice = makeVoice(sfx);
  // A token lands in its seat: a soft tok that climbs the scale as the seat fills toward ten.
  const sndLand = (slot) => sfx.play('count', { i: Math.min(10, slot), gain: 0.42 });
  // Ten tokens snap into one of the next place: the clip bite, the ten clacking together, then a two-note bloom that
  // rises with the place it makes (tens < hundreds < thousands) and with each step of a cascade.
  function sndPlaceSnap(to, s) {
    sfx.play('snap');
    voice('placeSnap', 0.05, (E) => {
      const a = E.hz(E.pen(2 + to + s, 1)), b = E.hz(E.pen(4 + to + s, 1)), r = E.rv(0.08);
      E.N({ d: 0.012, g: 0.2, filt: { type: 'bp', f: 2600 * r, q: 1.4 } });
      E.N({ at: 0.016, d: 0.01, g: 0.15, filt: { type: 'bp', f: 3400 * r, q: 1.4 } });
      E.T({ at: 0.02, type: 'triangle', f: 330 * r, f1: 225 * r, pt: 0.03, a: 0.001, d: 0.06, g: 0.13 });
      E.T({ at: 0.03, f: a, a: 0.001, d: 0.2, g: 0.13 }); E.T({ at: 0.03, f: a * 4, a: 0, d: 0.04, g: 0.05 });
      E.T({ at: 0.1, f: b, a: 0.001, d: 0.45, g: 0.16 }); E.T({ at: 0.1, f: b * 2.76, a: 0.001, d: 0.14, g: 0.035 });
    });
  }
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  // The kit's sound caption sits bottom-centre, right over the pad labels (QA: 'tick' covered HUNDREDS).
  // Here it lives in the top-left sky of the play view instead, where no label or digit ever goes.
  const capEl = root.parentElement && root.parentElement.querySelector(':scope > .mmk-caption');
  const capCss = capEl ? capEl.style.cssText : '';
  function placeCaption() {
    if (!capEl || !alive) return;
    const b = root.parentElement.getBoundingClientRect(), v = S.view.getBoundingClientRect();
    if (!v.width) return;
    Object.assign(capEl.style, { left: Math.round(v.left - b.left + 18) + 'px', top: Math.round(v.top - b.top + 16) + 'px', bottom: 'auto',
      transform: 'none', maxWidth: Math.round(Math.min(300, v.width * 0.24)) + 'px', textAlign: 'left' });
  }
  requestAnimationFrame(placeCaption);
  window.addEventListener('resize', placeCaption);

  // lean (doc 12): a plain sky behind the scoreboard; no trees, ramps, bunting or balloons
  if (LEAN) S.backdrop({ trees: false, clouds: 0 });
  else S.backdrop({
    ramps: [{ x: -21, z: -11, ry: 0.35, color: '#ff6a13', h: 3.4, w: 7 }, { x: 15, z: -13, ry: Math.PI - 0.3, color: '#ffd21a', h: 4, w: 7 }, { x: 22, z: -6, ry: Math.PI + 0.2, color: '#ff6a13', h: 2.6, w: 5 }],
    trees: [[-18, -16], [-26, -12], [24, -18], [29, -11]],   // the kit's default count (4): show less
  });
  // The play mat under the bins: the shared quiet board mat (docs/design/13 §9b) with an orange rim.
  S.mat2d(26, 8.6, (g, w, hh) => quietMat(g, w, hh, 48, { base: '#ffffff', trace: '#ffc890', ground: '#ffe3c2', r: 60, rim: '#ff6a13', rimW: 14, seed: 11 }),
    { at: [BOARD_X, 0.03, 1.6], px: 48 });

  // ── scoreboard ──
  const SB = S.group({ at: [BOARD_X, 0, SB_Z] });
  const sbFrame = S.box(1, 4.9, 0.7, { r: 0.3, color: '#e8112d', parent: SB, at: [0, SB_Y, 0] });
  const sbPanel = S.box(1, 4.1, 0.3, { r: 0.12, color: '#ffffff', parent: SB, at: [0, SB_Y - 0.05, 0.3] });
  const postL = S.box(0.5, SB_Y - 2.4, 0.5, { color: '#1f1a2e', parent: SB, at: [0, (SB_Y - 2.4) / 2, -0.1] });
  const postR = S.box(0.5, SB_Y - 2.4, 0.5, { color: '#1f1a2e', parent: SB, at: [0, (SB_Y - 2.4) / 2, -0.1] });
  const bulbs = S.instanced(S.geo.sphere(0.16, 8), S.mat('#ffffff', { basic: true }), 80, { colors: true, parent: SB });
  let sbW = 0, bulbList = [];
  function layoutBoard(n) {
    sbW = n * SP + 1.4;
    sbFrame.geometry = S.geo.box(sbW, 4.9, 0.7, 0.3); sbPanel.geometry = S.geo.box(sbW - 0.7, 4.1, 0.3, 0.12);
    postL.position.x = -sbW / 2 + 1.2; postR.position.x = sbW / 2 - 1.2;
    bulbList = [];
    const top = SB_Y + 2.2, bot = SB_Y - 2.3, xl = -sbW / 2 + 0.25, xr = sbW / 2 - 0.25;
    for (let x = xl; x <= xr + 0.01; x += (xr - xl) / Math.round((xr - xl) / 0.75)) { bulbList.push([x, top]); bulbList.push([x, bot]); }
    for (let y = bot + 0.75; y < top - 0.3; y += 0.75) { bulbList.push([xl, y]); bulbList.push([xr, y]); }
    bulbs.count(bulbList.length);
    hangBunting();
  }

  // ── party decor: bunting from the scoreboard, bobbing balloons (alive at idle, fills the sky) ──
  const flags = S.instanced(S.geo.cone(0.42, 0.9, 3), S.mat('#ffffff'), 60, { colors: true });
  const strings = [];
  function hangBunting() {
    strings.length = 0;
    const l = BOARD_X - sbW / 2, r = BOARD_X + sbW / 2, y = SB_Y + 2.2;
    strings.push([[l, y, SB_Z], [-17, 10.5, -7]], [[r, y, SB_Z], [15, 11.5, -7]], [[l, y + 0.1, SB_Z], [r, y + 0.1, SB_Z], 1.2]);
  }
  function stepBunting(t) {
    let n = 0;
    strings.forEach(([a, b, sag = 2.2], si) => {
      const N = si === 2 ? 0 : 12;
      for (let k = 1; k < N; k++) {
        const u = k / N, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u - Math.sin(Math.PI * u) * sag, z = a[2] + (b[2] - a[2]) * u;
        flags.set(n, x, y - 0.45, z, 1, 1, 0.25, RM ? 0 : Math.sin(t * 2.4 + k) * 0.25, S.colors[(k + si) % 6], Math.PI, 0);
        n++;
      }
    });
    flags.count(n); flags.commit();
  }
  const balloons = S.instanced(S.geo.sphere(0.9, 12), S.mat('#ffffff'), 4, { colors: true });
  const BAL = [[-15.5, 8.4, -4, '#e8112d'], [-13.6, 7.4, -6, '#ffd21a'], [12.8, 8.8, -6, '#00b85c'], [14.9, 7.8, -4, '#ff6a13']];
  function stepBalloons(t) {
    BAL.forEach(([x, y, z, c], k) => balloons.set(k, x + (RM ? 0 : Math.sin(t * 0.7 + k) * 0.3), y + (RM ? 0 : Math.sin(t * 1.3 + k * 2) * 0.35), z, 1, 1.2, 1, 0, c));
    balloons.count(BAL.length); balloons.commit();
  }

  // ── columns: pad + bin + pins, six of them (only the needed ones are shown) ──
  const cols = [];
  const padGeoBase = S.geo.cyl(1.0, 1.08, 0.36, 24), padGeoTop = S.geo.cyl(0.82, 0.86, 0.34, 24);
  for (let i = 0; i < 6; i++) {
    const g = S.group({ at: [0, 0, 0] });
    S.box(2.8, FLOOR, 1.9, { r: 0.22, color: '#ffffff', parent: g, at: [0, FLOOR / 2, -0.05] });
    S.box(2.5, 5.2, 0.25, { r: 0.1, color: '#fff8f6', parent: g, at: [0, FLOOR + 2.6, -0.72] });
    S.box(0.3, 5.3, 1.2, { r: 0.12, color: COL[i], parent: g, at: [-1.22, FLOOR + 2.6, -0.2] });
    S.box(0.3, 5.3, 1.2, { r: 0.12, color: COL[i], parent: g, at: [1.22, FLOOR + 2.6, -0.2] });
    S.box(2.85, 0.4, 1.3, { r: 0.16, color: COL_DARK[i], parent: g, at: [0, FLOOR + 5.35, -0.2] });
    const base = new T.Mesh(padGeoBase, S.mat('#1f1a2e')); base.position.set(0, 0.18, 1.95); g.add(base);
    const topMat = S.mat(COL[i]).clone();
    const top = new T.Mesh(padGeoTop, topMat); top.position.set(0, 0.5, 1.95); g.add(top);
    // a dangling clip for "Static took a clip" (hidden unless the pad is dark)
    const clip = S.group({ parent: g, at: [1.35, FLOOR + 5.2, 0.6] });
    S.cyl(0.07, 0.07, 1.6, { color: '#1f1a2e', parent: clip, at: [0, -0.8, 0], seg: 6 });
    S.box(0.5, 0.95, 0.34, { r: 0.1, color: '#e8112d', parent: clip, at: [0, -2.0, 0] });
    S.cone(0.26, 0.5, { color: '#c5c9ce', parent: clip, at: [0, -2.7, 0], seg: 4 }).rotation.x = Math.PI;
    clip.visible = false;
    const you = document.createElement('div'); you.className = 'tb-you'; you.textContent = '0';
    const youPin = S.pin(you, [0, 0, 0]);
    const tgt = document.createElement('div'); tgt.className = 's25-digit'; tgt.textContent = '0';
    const tgtPin = S.pin(tgt, [0, 0, 0]);
    const lab = document.createElement('div'); lab.className = 's25-pill tb-pad';
    const labPin = S.pin(lab, [0, 0, 0], { anchor: 'top' });
    cols.push({ i, g, top, topMat, clip, you, youPin, tgt, tgtPin, lab, labPin, x: 0, press: 0, glow: 0, state: 'on', shown: false, pulse: 0 });
  }
  let nShown = 0, boardShift = { x: 0 };
  const colX = (i) => BOARD_X + boardShift.x + ((nShown - 1) / 2 - i) * SP;
  function showCols(n, animate) {
    n = Math.max(4, Math.min(6, n));
    if (n === nShown) return;
    const was = nShown;
    nShown = n;
    layoutBoard(n);
    if (animate && was && !RM) { boardShift.x = ((was - n) / 2) * SP; kit.tween(boardShift, { x: 0 }, 450, 'back'); }
    for (const c of cols) { c.shown = c.i < n; c.g.visible = c.shown; c.youPin.show(c.shown); c.tgtPin.show(c.shown); c.labPin.show(c.shown && !(LEAN && c.state === 'off')); }
  }
  // lean: the YOU sign (now with your tap count) hangs just left of your digits, never over them
  // lean: no YOU sign; the one tap counter hangs just left of your digits, never over them (renderTaps)
  const youLabel = LEAN ? S.pin('', () => new T.Vector3(colX(nShown - 1) - 1.3, FLOOR + 5.9, 0.1), { cls: 's25-pill s25-pill--ink tb-taps', anchor: 'right' })
    : S.pin('YOU', () => new T.Vector3(colX(nShown - 1) - 2.2, FLOOR + 5.8, 0), { cls: 's25-pill s25-pill--ink', html: true });
  const topPill = S.pin('', () => new T.Vector3(BOARD_X, SB_Y + 2.45, SB_Z + 0.4), { cls: 's25-pill s25-pill--big s25-pill--read tb-top', html: true });
  /** The pill over the scoreboard; it is gone while it has nothing to say. */
  const setTop = (html) => { topPill.set(html); topPill.show(!!html); };

  // ── Tally's booth + Tally, Static's corner, the lever ──
  S.box(3.4, 2.0, 1.7, { r: 0.25, color: '#e8112d', at: [TX, 1.0, 1.0] });
  S.box(3.7, 0.3, 1.9, { r: 0.12, color: '#ffffff', at: [TX, 2.1, 1.0] });
  S.box(2.8, 0.45, 0.1, { color: '#ffd21a', at: [TX, 1.2, 1.88] });
  const tally = S.sprite({ cast: 'tally', mood: 'happy', height: 4.6, at: [TX, 1.3, 0.2] });
  const stat = S.sprite({ cast: 'static', mood: 'happy', height: 2.0, at: [LEFT_X, 0, 1.8] });
  stat.obj.userData.floor = 0;
  S.blob(stat.obj, { r: 0.8 });
  const blobs = S.blobs(12);
  const lever = S.group({ at: [LEFT_X + 0.2, 0, 0.6] });
  S.box(2.2, 0.9, 1.6, { r: 0.25, color: '#1f1a2e', parent: lever, at: [0, 0.45, 0] });
  S.box(1.6, 0.2, 0.5, { color: '#5fae12', parent: lever, at: [0, 0.95, 0] });
  const stick = S.group({ parent: lever, at: [0, 0.95, 0] });
  S.cyl(0.13, 0.13, 3.0, { color: '#e3e6ec', parent: stick, at: [0, 1.5, 0] });
  S.sphere(0.48, { color: '#e8112d', parent: stick, at: [0, 3.1, 0], seg: 14 });
  stick.rotation.z = 0.45;
  lever.visible = false;
  // lean: no tag on the lever (×10 is on its key, with the lever's picture)
  const leverPin = S.pin('<span class="tb-lever">×10</span><span class="s25-key">CLICK</span>', () => new T.Vector3(lever.position.x, 0, 1.6), { cls: 's25-pill tb-pad', html: true, anchor: 'top' });
  leverPin.show(false);
  const showLeverPin = (on) => leverPin.show(on && !LEAN);
  const leverS = { pull: 0, y: 0 };

  const bubble = document.createElement('div'); bubble.className = 's25-bubble';
  bubble.innerHTML = '<span class="s25-bubble__who">TALLY</span><span class="tb-say"></span>';
  const sayEl = bubble.querySelector('.tb-say');
  // lean: a balloon over Tally's head, its tail down at her and the balloon reaching right into the open air
  const bubblePin = LEAN ? S.pin(bubble, () => new T.Vector3(TX - 0.2, 6.3, 0.2), { anchor: 'bottom-left', offset: [-30, 0] })
    : S.pin(bubble, () => new T.Vector3(TALLY_X + 0.3, 6.1, 0.2), { anchor: 'bottom', offset: [0, 0] });
  const sbub = document.createElement('div'); sbub.className = 's25-bubble tb-static';
  sbub.innerHTML = '<span class="s25-bubble__who">STATIC</span><span class="tb-say"></span>';
  const sSayEl = sbub.querySelector('.tb-say');
  const sBubblePin = S.pin(sbub, () => new T.Vector3(stat.obj.position.x, LEAN ? 2.3 : 2.4, stat.obj.position.z), { anchor: 'bottom', offset: [0, LEAN ? -20 : -4] });
  sBubblePin.show(false);
  if (LEAN) { bubble.classList.add('tb-bal', 'tb-bal--bl'); sbub.classList.add('tb-bal', 'tb-bal--b'); bubblePin.show(false); }
  // Keep both speech bubbles inside the play view at every size (QA: at 1024×768 Tally's bubble was cut off at
  // the right edge). The pins keep their 3D anchor; only a sideways nudge is added, and narrow views get
  // narrower bubbles. Lean: the tail slides back the other way, so it still points at the speaker.
  for (const p of [bubblePin, sBubblePin]) p.baseX = (p.o.offset || [0, 0])[0];
  function keepInView(pn, inner) {
    if (!pn.shown || pn.el.style.display === 'none') return;
    const v = S.view.getBoundingClientRect(); if (!v.width) return;
    if (!LEAN) { const mw = Math.round(Math.max(220, Math.min(340, v.width * 0.28))) + 'px'; if (inner.style.maxWidth !== mw) inner.style.maxWidth = mw; }
    const r = pn.el.getBoundingClientRect(), off = pn.o.offset || (pn.o.offset = [0, 0]);
    const cur = off[0] - pn.baseX, natL = r.left - cur, natR = r.right - cur, pad = 10;
    let dx = 0;
    if (natR > v.right - pad) dx = v.right - pad - natR;
    if (natL + dx < v.left + pad) dx = v.left + pad - natL;
    dx = Math.round(dx);
    if (dx !== cur) {
      pn.o.offset = [pn.baseX + dx, off[1]];
      if (LEAN) inner.style.setProperty('--tail', `${Math.max(-(r.width / 2 - 30), Math.min(r.width - 60, -dx))}px`);
    }
  }
  S.onFrame(() => { keepInView(bubblePin, bubble); keepInView(sBubblePin, sbub); });
  const arrowPin = S.pin('↓', [0, 0, 0], { cls: 'tb-arrow', anchor: 'bottom' }); arrowPin.show(false);
  const cmpEl = document.createElement('div'); cmpEl.className = 'tb-cmp' + (LEAN ? ' is-lean' : '');
  cmpEl.innerHTML = '<div class="tb-cmp__row">YOU <b class="tb-a">0</b></div><div class="tb-cmp__sign">&lt;</div><div class="tb-cmp__words">is less than</div><div class="tb-cmp__row">RIVAL <b class="tb-b">0</b></div>';
  // lean: the sign is part of the scoreboard (its left side, between the rival's row and yours), not a card over Static
  const cmpPin = LEAN ? S.pin(cmpEl, () => new T.Vector3(BOARD_X + boardShift.x - sbW / 2 - 0.1, SB_Y - 0.2, SB_Z + 0.6), { anchor: 'right' })
    : S.pin(cmpEl, () => new T.Vector3(LEFT_X - 0.4, 4.3, 0.5));
  cmpPin.show(false);

  // ── tokens: critters with eyes, all instanced (6 body draws + 2 eye draws) ──
  const SHAPE = [
    { g: S.geo.sphere(0.4, 14), fz: 0.36, ey: 0.08, gap: 0.14 },
    { g: S.geo.box(0.46, 0.86, 0.46, 0.14), fz: 0.24, ey: 0.2, gap: 0.11 },
    { g: S.geo.box(0.82, 0.82, 0.26, 0.08), fz: 0.14, ey: 0.1, gap: 0.16 },
    { g: S.geo.box(0.78, 0.78, 0.78, 0.14), fz: 0.4, ey: 0.1, gap: 0.16 },
    { g: S.geo.box(0.86, 0.4, 0.4, 0.12), fz: 0.21, ey: 0.0, gap: 0.16 },
    { g: S.geo.box(0.86, 0.86, 0.5, 0.14), fz: 0.26, ey: 0.12, gap: 0.17 },
  ];
  const MAXT = 140;
  const bodies = SHAPE.map((sh, i) => S.instanced(sh.g, S.mat(COL[i]), MAXT));
  const whites = S.instanced(S.geo.sphere(0.12, 8), S.mat('#ffffff', { basic: true }), MAXT * 2);
  const pupils = S.instanced(S.geo.sphere(0.07, 6), S.mat('#1f1a2e', { basic: true }), MAXT * 2);
  let tokens = [];
  const slotGrid = () => (isRemix && G.phase === 'maker' ? { w: 3, s: 0.68, k: 0.72 } : { w: 2, s: 1.0, k: 1.1 });
  function slotPos(col, k) {
    const sg = slotGrid();
    const cx = (k % sg.w - (sg.w - 1) / 2) * sg.s;
    return [colX(col) + cx, FLOOR + sg.s / 2 + Math.floor(k / sg.w) * sg.s, 0.05];
  }
  function newToken(place, col, slot, o = {}) {
    const [x, y, z] = slotPos(col, slot);
    const t = { place, col, slot, x: o.x != null ? o.x : x, y: o.y != null ? o.y : y + (RM ? 0 : 5 + Math.random()), z: o.z != null ? o.z : z, vy: 0, s: o.s != null ? o.s : 1,
      sq: 0, sv: 0, wob: 0, blink: 1 + Math.random() * 4, bl: 0, look: 0, scripted: false, dying: false, k: slotGrid().k, spin: 0 };
    tokens.push(t);
    return t;
  }
  function colTokens(col) { return tokens.filter((t) => t.col === col && !t.dying && !t.scripted).sort((a, b) => a.slot - b.slot); }
  function killToken(t, how = 'pop') {
    t.dying = true;
    if (how === 'now' || RM) { tokens = tokens.filter((x) => x !== t); return; }
    t.scripted = true;
    kit.tween(t, { s: 0, y: t.y + 1.2 }, 220, 'in').then(() => { tokens = tokens.filter((x) => x !== t); });
  }
  /** Make the bins show `count` (adds drop-ins, pops extras). */
  function syncTokens(count, { stagger = 0 } = {}) {
    let d = 0;
    for (let c = 0; c < 6; c++) {
      const have = colTokens(c);
      for (const t of have) if (t.place !== c) { t.place = c; }
      for (let k = have.length - 1; k >= count[c]; k--) killToken(have[k]);
      for (let k = have.length; k < count[c]; k++) {
        const t = newToken(c, c, k);
        if (stagger) { t.y += d * 0.8; d++; }
      }
      // re-slot (after kills or lever slides)
      colTokens(c).forEach((t, k) => { t.slot = k; });
    }
  }
  const tmpE = { t: 0 };
  function stepTokens(dt, t) {
    tmpE.t = t;
    const n = SHAPE.map(() => 0);
    let e = 0;
    for (const tk of tokens) {
      if (!tk.scripted) {
        const [x, y, z] = slotPos(tk.col, tk.slot);
        tk.x += (x - tk.x) * Math.min(1, dt * 14); tk.z += (z - tk.z) * Math.min(1, dt * 14);
        if (tk.y > y + 0.001) { tk.vy -= 40 * dt; tk.y += tk.vy * dt; if (tk.y <= y) { tk.y = y; if (tk.vy < -3) { tk.sv += 7; landTick(tk); } tk.vy = 0; } }
        else { tk.y = y; tk.vy = 0; }
      }
      tk.sv += (-160 * tk.sq - 11 * tk.sv) * dt; tk.sq += tk.sv * dt;
      tk.blink -= dt; if (tk.blink < 0) { tk.bl = 0.14; tk.blink = 2 + Math.random() * 4; }
      if (tk.bl > 0) tk.bl -= dt;
      const sh = SHAPE[tk.place];
      const q = Math.max(-0.4, Math.min(0.4, tk.sq)) * (RM ? 0.3 : 1);
      const sc = tk.s * tk.k;
      const bobY = RM || tk.scripted ? 0 : Math.sin(t * 3 + tk.slot * 0.9 + tk.col) * 0.025;
      const rz = tk.wob ? Math.sin(t * 14 + tk.slot) * 0.28 * tk.wob : 0;
      const yy = tk.y + bobY - q * 0.25 * sc;
      bodies[tk.place].set(n[tk.place]++, tk.x, yy, tk.z, sc * (1 + q * 0.5), sc * (1 - q), sc * (1 + q * 0.5), tk.spin, null, 0, rz);
      const ex = sh.gap * sc, ey = yy + sh.ey * sc * (1 - q), ez = tk.z + sh.fz * sc + 0.03;
      const eyS = sc * (tk.bl > 0 ? 0.12 : 1);
      const lx = tk.wob ? Math.cos(t * 9 + tk.slot) * 0.04 : tk.look * 0.035, ly = tk.wob ? Math.sin(t * 9 + tk.slot) * 0.04 : -0.01;
      for (const s of [-1, 1]) {
        const ox = s * ex * Math.cos(tk.spin);
        whites.set(e, tk.x + ox, ey, ez, sc * 1.0, eyS, sc * 0.5);
        pupils.set(e, tk.x + ox + lx * sc, ey + ly * sc, ez + 0.07 * sc, sc, tk.bl > 0 ? 0.1 * sc : sc, sc * 0.6);
        e++;
      }
    }
    bodies.forEach((b, i) => { b.count(n[i]); b.mesh.visible = n[i] > 0; b.commit(); });
    whites.count(e); pupils.count(e); whites.commit(); pupils.commit();
  }
  let lastLand = 0;
  function landTick(tk) { if (S.time - lastLand > 0.05) { lastLand = S.time; sndLand(tk.slot); } }

  // ── game state ──
  const G = {
    phase: 'boot', li: 0, ii: 0, item: null, board: { count: [0, 0, 0, 0, 0, 0], value: 0 }, actions: [], actionCount: 0,
    busy: false, queue: [], results: {}, streak: 0, completed: false, toyT: 0, toySnaps: 0, rung: 0, rungAt: -99, hintsUsed: 0,
    idle: 0, backs: 0, over: -1, levelItems: [], introduced: new Set(), mood: 'happy', moodT: 0, inset: null,
  };
  let run = 0, alive = true;
  const B = () => G.board;

  /** How long a lean balloon stays up (game ms): long enough to read it twice. */
  const balMs = (t) => Math.min(6500, 2600 + String(t || '').length * 55);
  function say(text, mood) {
    if (S.lean) {
      // lean: one voice at a time (S.voice); the balloon's tail points down at Tally
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) S.voice.hide('tally');
      else S.voice.say('tally', { on: () => { sayEl.textContent = t; bubblePin.show(true); bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new'); },
        off: () => bubblePin.show(false) }, balMs(t));
      if (mood) setMood(mood);
      if (text) hud.describe(text);
      return;
    }
    sayEl.textContent = text || '';
    bubblePin.show(!!text);
    bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new');
    if (mood) setMood(mood);
    if (text) hud.describe(text);
  }
  function setMood(m, hold = 2.2) { tally.setMood(m); G.moodT = hold; }
  function staticSay(text, ms = 4000) {
    if (S.lean) {
      const t = leanLine(text || '', LEAN_SAY);
      if (!t) S.voice.hide('static');
      else S.voice.say('static', { on: () => { sSayEl.textContent = t; sBubblePin.show(true); }, off: () => sBubblePin.show(false) }, Math.max(ms, balMs(t)));
      return;
    }
    sSayEl.textContent = text || ''; sBubblePin.show(!!text);
    if (text) { const my = ++G.sSay; kit.after(ms, () => { if (G.sSay === my) sBubblePin.show(false); }); }
  }
  G.sSay = 0;
  /** Lean: the one instruction line says the goal (never the keys); `keys` pulse once in the key bar. */
  function ask(text, keys = []) {
    if (!S.lean) return;
    G.askText = text || '';
    S.instruct(G.askText, { read: () => sfx.say(G.askText), keys });
  }
  /** The goal of an item in plain words, for the instruction line. */
  function goalText(it) {
    if (it.type === 'compare') {
      const r = it.def.rivalShow === 'clue' ? 'the rival' : fmt(it.rival);
      const inN = it.budget === 1 ? ' with one tap' : it.budget != null ? ` in ${it.budget} taps` : '';
      return it.goal === '=' ? `Tie ${r}${inN}.` : it.goal === '<' ? `Stay under ${r}${inN}.` : `Beat ${r}${inN}.`;
    }
    if (it.type === 'lever') return `Turn ${fmt(it.start)} into ${fmt(it.target)}.`;
    if (it.show === 'clue') return 'Build the clue on the scoreboard.';
    const what = it.show === 'numeral' ? fmt(it.target) : it.text || toWords(it.target);
    if (it.disabled.length) return `Make ${what} with no ${LABEL[it.disabled[0]]} pad.`;
    return `Make ${what}.`;
  }
  /** Lean: the story part of an item's prompt for Tally's balloon ('' when the prompt only repeats the goal). */
  function storyOf(def) {
    if (def.parallel) return 'One more like it, all on your own!';
    const p = def.prompt || '';
    return Object.prototype.hasOwnProperty.call(LEAN_STORY, p) ? LEAN_STORY[p] : p;
  }

  // ── items ──
  function buildItem(def, li) {
    const lv = levels[li] || {};
    const enabledIds = (def.pads || lv.pads || ['ones', 'tens', 'hundreds', 'thousands']).filter((p) => !(def.disabledPads || []).includes(p));
    const it = {
      def, li, type: def.type || 'build', start: def.start || 0, target: def.target, rival: def.rival, goal: def.goal || '>',
      budget: def.budget, par: def.par != null ? def.par : def.budget, show: def.show || 'numeral', text: def.text,
      guided: !!def.guided, scored: !!def.scored, spicy: !!def.spicy, enabled: enabledIds.map(idx), disabled: (def.disabledPads || []).map(idx),
      lever: def.type === 'lever', parallel: !!def.parallel, noHints: !!def.noHints,
    };
    it.id = def.id || `${li + 1}.${G.ii + 1}${it.parallel ? 'p' : ''}`;
    return it;
  }
  const hintType = (it) => (it.type === 'compare' ? 'compare' : it.type === 'lever' ? 'lever' : it.disabled.length ? 'disabledPad' : 'build');

  function setPads(it) {
    for (const c of cols) {
      let st = 'off';
      if (c.i > 3) st = 'none';
      else if (it.disabled.includes(c.i)) st = 'dark';
      else if (it.enabled.includes(c.i)) st = 'on';
      else st = 'off';
      c.state = st;
      c.clip.visible = st === 'dark';
      c.topMat.color.set(st === 'on' ? COL[c.i] : st === 'dark' ? '#3f444b' : '#c5c9ce');
      const key = KEY_OF[c.i];
      c.lab.className = 's25-pill tb-pad' + (st === 'dark' ? ' tb-dark' : st === 'off' ? ' tb-dim' : '');
      // lean: the pad's name only (the key bar under the game shows which key is which pad, same colour and critter)
      c.lab.innerHTML = st === 'none' ? `<span>${LABEL[c.i].replace(' ', '<br>')}</span>` : st === 'dark' ? `<span class="s25-key">✂</span><span>NO CLIP!</span>`
        : S.lean ? `<span>${LABEL[c.i]}</span>` : `<span class="s25-key">${S.keycap(key)}</span><span>${LABEL[c.i]}</span>`;
      if (S.lean && st === 'dark') c.lab.innerHTML = `<span>${LABEL[c.i]}</span>`;   // the grey pad and the dangling clip say it
      if (S.lean) c.labPin.show(c.shown && st !== 'off');   // lean: a pad this score does not use is a grey pad, no faded tag
      if (key) S.rail.off(key, st !== 'on');
    }
    S.rail.off('click', !it.lever && !(isRemix && G.phase === 'maker'));
    leanRail(it);
  }
  /** Lean: the key bar for this moment. Only keys that work now are on it (doc 12): the pads this item uses (keycap +
   *  critter), BACK once there is something to take back, ×10 only on a lever item (or CLUE in the remix maker). */
  function leanRail(it) {
    if (!S.lean) return;
    const maker = isRemix && G.phase === 'maker';
    for (let i = 0; i < 4; i++) railSet(KEY_OF[i], '', PAD_PIC[i], { name: LABEL[i], hide: !it.enabled.includes(i) });
    leanBack();
    if (maker) railSet('click', 'CLUE', 'clue');
    else railSet('click', '×10', 'lever', { hide: !it.lever });
    S.hintKey(G.phase === 'toy' || (G.phase === 'input' && !!G.item && !G.item.noHints));
  }
  /** Lean: BACK is on the bar only while there is a tap to take back (never during the after beat, where ↓ is AGAIN). */
  function leanBack() {
    if (!S.lean || G.afterWait) return;
    railSet('down', 'BACK', 'back', { hide: !G.actions.length || !(G.phase === 'input' || G.phase === 'toy' || G.phase === 'maker') });
  }
  /** Lean: after a lit board, SPACE and ↓ choose what comes next; the pads leave the bar. */
  function leanRailAfter(over) {
    for (let i = 0; i < 4; i++) if (KEY_OF[i] !== 'space') railSet(KEY_OF[i], '', PAD_PIC[i], { name: LABEL[i], hide: true });
    railSet('click', '×10', 'lever', { hide: true });
    railSet('space', 'NEXT', 'next');
    railSet('down', over ? 'TRY AGAIN' : 'AGAIN', 'again');
    S.hintKey(false);
  }
  /** Lean: the one counter, beside your digits: your taps out of Tally's (or out of the budget on a compare). No YOU
   *  word and no booth sign (doc 12); it is only up while a score counts taps. */
  function renderTaps() {
    if (!S.lean) return;
    leanBack();
    const it = G.item;
    let n = '', cls = '';
    if (it && G.phase !== 'toy' && G.phase !== 'maker' && G.phase !== 'card') {
      const c = G.actionCount, lim = it.type === 'compare' ? it.budget : it.scored ? it.par : null;
      if (lim != null) {
        n = `${c} of ${lim} ${lim === 1 ? 'tap' : 'taps'}`;
        if (c > lim) cls = ' is-over';
        else if (G.afterWait && it.type !== 'compare') { n = '★ ' + n; cls = ' is-par'; }
      }
    }
    youLabel.inner.classList.toggle('is-par', cls === ' is-par'); youLabel.inner.classList.toggle('is-over', cls === ' is-over');
    if (youLabel.inner.textContent !== n) youLabel.set(n);
    if (youLabel.shown !== !!n) youLabel.show(!!n);
  }

  function renderBoards() {
    const d = B().count;
    const it = G.item;
    const tgtD = it && it.type !== 'compare' && it.target != null ? digitsOf(it.target) : it && it.type === 'compare' ? digitsOf(it.rival) : null;
    const hide = it && (it.type === 'compare' ? (it.def.rivalShow === 'clue') : it.show !== 'numeral' && G.phase !== 'won');
    const need = Math.max(4, ...[B().value, it ? (it.target || 0) : 0, it ? (it.rival || 0) : 0].map((v) => String(Math.floor(v)).length));
    showCols(need, true);
    for (const c of cols) {
      if (!c.shown) continue;
      const v = String(d[c.i]);
      if (c.you.textContent !== v) { c.you.textContent = v; c.you.classList.remove('is-bump'); void c.you.offsetWidth; c.you.classList.add('is-bump'); }
      let tv, lit = false, q = false;
      if (G.phase === 'toy' || !tgtD) { tv = String(d[c.i]); lit = d[c.i] > 0 || B().value > 0; }
      else if (hide) { tv = '?'; q = true; }
      else { tv = String(tgtD[c.i]); lit = it.type === 'compare' ? true : d[c.i] === tgtD[c.i]; }
      c.tgt.textContent = tv;
      c.tgt.classList.toggle('is-lit', lit); c.tgt.classList.toggle('is-q', q);
      const over = G.over === c.i;
      c.tgt.classList.toggle('is-over', over && !hide); c.you.classList.toggle('is-over', over);
    }
    if (it && it.type === 'compare') updateCompare();
    S.hud.set('taps', G.actionCount);
    renderTaps();
    hud.describe(it ? `Your score: ${fmt(B().value)}. ${it.type === 'compare' ? 'Rival' : 'Target'}: ${fmt(it.type === 'compare' ? it.rival : it.target)}.` : `Your score: ${fmt(B().value)}.`);
  }
  const WORD = { '>': 'is greater than', '<': 'is less than', '=': 'is equal to' };
  function updateCompare() {
    const it = G.item, s = sign(B().value, it.rival);
    cmpEl.querySelector('.tb-a').textContent = fmt(B().value);
    cmpEl.querySelector('.tb-b').textContent = it.def.rivalShow === 'clue' ? it.def.rivalText || fmt(it.rival) : fmt(it.rival);
    const sg = cmpEl.querySelector('.tb-cmp__sign');
    if (sg.textContent !== s) { sg.textContent = s; sg.animate && !RM && sg.animate([{ transform: 'scale(1.5) rotate(-10deg)' }, { transform: 'none' }], { duration: 260 }); }
    sg.classList.toggle('is-goal', s === it.goal);
    cmpEl.querySelector('.tb-cmp__words').textContent = WORD[s];
  }
  function topText(it) {
    if (S.lean) {
      // lean (doc 12): the scoreboard's digits are the target and the instruction line says it; a pill is left only
      // where the target is a clue card (the board shows ?), and then it is the clue alone, no TARGET / RIVAL tag
      if (it && it.type === 'compare' && it.def.rivalShow === 'clue') return esc(it.def.rivalText || '');
      if (it && it.type !== 'compare' && it.show === 'clue') return esc(it.text || '');
      return '';
    }
    if (!it) return '<b>FREE PLAY</b> Tap any pad!';
    if (it.type === 'compare') return `<b>RIVAL</b> ${esc(it.def.rivalShow === 'clue' ? it.def.rivalText : fmt(it.rival))}`;
    if (it.show === 'numeral') return `<b>TARGET</b> ${fmt(it.target)}`;
    return `<b>TARGET</b> ${esc(it.text || toWords(it.target))}`;
  }
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

  // ── flow ──
  async function start() {
    const my = ++run;
    hud.level(0, 0);
    if (isRemix) return remixStart(my);
    if (ctx.level > 1 || G.toyDone) { G.li = Math.min(levels.length - 1, Math.max(0, (ctx.level || 1) - 1)); return levelStart(my); }
    toy();
  }
  // Toy first (v2): 15 s of free play. Every pad works, the scoreboard mirrors whatever you build.
  function toy() {
    G.phase = 'toy'; G.toyT = 0; G.toySnaps = 0; G.item = null;
    hud.title(`${qTitle} · free play`);
    setPads({ enabled: [0, 1, 2, 3], disabled: [], lever: false });
    setTop(topText(null));
    S.hud.set('par', null);
    say(S.lean ? 'Hi! Tap the pads and count the critters.' : 'Hi! Tap any pad. What happens at ten?', 'happy');
    ask('Find out what happens at ten.');
    renderBoards();
  }
  async function endToy() {
    const my = run;
    G.phase = 'card'; G.toyDone = true;
    clearBoard(); say('');
    setTop(S.lean ? '' : '<b>LEVEL 1</b> Get ready!');
    await card({ kind: 'toyEnd', kicker: S.lean ? '' : 'ANGLE PARK', title: 'Light up the board!', lines: ['The big scoreboard went dark.', 'Match its number with your pads.'], keys: [{ key: 'space', label: 'LET\'S GO', primary: true }] });
    if (my !== run) return;
    G.li = 0;
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.li];
    G.ii = 0; G.levelItems = lv.items.slice();
    hud.level(G.li + 1, levels.length);
    hud.title(`${qTitle} · ${lv.name}`);
    G.phase = 'card';
    if (G.item || B().value) { G.item = null; clearBoard(); }
    setTop(S.lean ? '' : `<b>LEVEL ${G.li + 1}</b> ${esc(lv.name)}`);
    stat.obj.position.x = lv.lever ? LEFT_X - 1.9 : LEFT_X;
    leanRail({ enabled: (lv.pads || PLACE_IDS.slice(0, 4)).map(idx), disabled: [], lever: !!lv.lever });   // lean: this level's keys under the card
    const newPad = { 1: 'TENS', 2: 'HUNDREDS', 3: 'THOUSANDS', 5: 'the ×10 LEVER' }[lv.id];
    await card({ kind: 'levelIntro', kicker: S.lean ? '' : `LEVEL ${G.li + 1} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || lv.goal || '', newPad && lv.id !== 1 && !S.lean ? { text: `New: ${newPad}!`, small: true } : null],
      keys: [{ key: 'space', label: 'PLAY', primary: true }] });
    if (my !== run) return;
    if (lv.lever) await leverArrives();
    if (my !== run) return;
    itemStart(my);
  }
  async function itemStart(my, retry = false) {
    const def = G.levelItems[G.ii];
    const it = buildItem(def, G.li);
    if (it.spicy && !retry) {
      G.phase = 'card';
      const k = await card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY!', title: 'Bonus round', lines: [def.prompt, { text: 'This one is extra: skip it if you like.', small: true }],
        keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'down', label: 'SKIP' }] });
      if (my !== run) return;
      if (k === 'down') return nextItem(my);
    }
    G.item = it; G.afterWait = false; G.afterResolve = null;
    G.over = -1; G.rung = 0; G.rungAt = -99; G.hintsUsed = 0; G.idle = 0; G.backs = 0; G.queue = [];
    hideHelp();
    const startCount = digitsOf(it.start);
    // clear the old board, then pour in the start
    for (const t of tokens.slice()) killToken(t);
    G.board = { count: startCount, value: it.start }; G.actions = []; G.actionCount = 0;
    setPads(it);
    lever.visible = it.lever || (G.li < levels.length && levels[G.li].lever);
    showLeverPin(lever.visible);
    cmpPin.show(it.type === 'compare');
    if (!S.lean) youLabel.show(it.type !== 'compare');   // lean: renderTaps shows the counter
    setTop(topText(it));
    S.hud.set('par', it.par != null && it.scored ? it.par : null);
    S.hud.mark('taps', false);
    renderBoards();
    await kit.after(retry ? 120 : 260);
    if (my !== run) return;
    syncTokens(G.board.count, { stagger: true });
    G.phase = 'input';
    for (const c of cols) c.pulse = 0;
    if (S.lean) { ask(goalText(it), it.guided ? [] : undefined); S.hintKey(!it.noHints); say(storyOf(def), 'happy'); }
    else say(def.prompt || '', 'happy');
    if (def.say && kit.settings.readAloud) sfx.say(def.say);
    twist(it);
    guideGlow();
  }
  // A little surprise at the start of each burst (v2: bursts with twists).
  function twist(it) {
    if (RM) return;
    if (it.disabled.length && G.ii === 0 && it.li === 3) return staticStealsClip(it.disabled[0]);
    const n = (G.li * 7 + G.ii * 3) % 4;
    if (n === 0) { for (const t of tokens) t.sv -= 6; tally.hop(0.8); if (!S.lean) S.shout('GO!', new T.Vector3(BOARD_X, SHOUT_Y, 0.9), { color: '#8ec640', size: 44 }); }   // GO! pops in the bins, not under Tally's bubble
    else if (n === 1) staticPhotobomb();
    else if (n === 2) { G.chase = 1.6; tally.squash(0.3); }
    else { S.burst(new T.Vector3(BOARD_X, SB_Y + 2.4, SB_Z + 1), { count: 18, up: 7 }); }
  }
  async function staticPhotobomb() {
    const p = stat.obj.position, home = p.x;
    stat.setMood('proud'); stat.hop(1.4, 420);
    sfx.play('staticGiggle', { gain: 0.8 });
    await kit.tween(p, { x: home + 2.5 }, 300, 'out');
    await kit.after(200);
    await kit.tween(p, { x: home }, 300, 'inOut');
    stat.setMood('happy');
  }
  async function staticStealsClip(ci) {
    const c = cols[ci];
    c.clip.visible = false;
    stat.setMood('proud');
    if (!S.lean) staticSay('Mine! Hee hee.', 2400);     // lean: no echo; Tally's balloon already says he took it
    const p = stat.obj.position;
    const home = { x: p.x, z: p.z };
    await kit.tween(p, { x: colX(ci) + 1.65, z: 3.6 }, 520, 'inOut');
    stat.hop(1.2, 360); sfx.play('staticZap');
    c.clip.visible = true; S.burst(new T.Vector3(colX(ci) + 1.3, FLOOR + 3.6, 0.6), { count: 12, colors: ['#ffd21a', '#ffffff', '#e8112d'] });
    shake(2);
    await kit.after(300);
    await kit.tween(p, { x: home.x, z: home.z }, 520, 'inOut');
    stat.setMood('happy');
    setMood('surprised');
  }
  async function leverArrives() {
    lever.visible = true; showLeverPin(true);
    if (RM) return;
    lever.position.y = 12;
    sfx.play('whooshDown', { dur: 0.42 });
    await kit.tween(lever.position, { y: 0 }, 500, 'bounce');
    shake(4); S.burst(new T.Vector3(lever.position.x, 0.5, 1), { count: 16, up: 4, colors: ['#8ec640', '#ffffff', '#ffd21a'] });
    sfx.play('drumKick', { v: 0.8 }); sfx.play('place');
    if (!S.lean) S.shout('×10 LEVER!', new T.Vector3(lever.position.x + 2, 5, 0.5), { color: '#8ec640', size: 40 });
  }
  function guideGlow() {
    const it = G.item;
    for (const k of ['right', 'up', 'left', 'space', 'click', 'down']) S.rail.glow(k, false);
    if (!it || G.phase !== 'input') return;
    if (it.guided) {
      if (it.type === 'lever') { S.rail.glow('click', true); return; }
      const p = nextPlace(Math.max(0, it.target - B().value), it.enabled);
      if (p >= 0) { S.rail.glow(KEY_OF[p], true); cols[p].pulse = 1; }
    }
    if (G.over >= 0 && (it.type !== 'compare' || (it.budget != null && G.actionCount > it.budget))) S.rail.glow('down', true);
  }

  // ── input ──
  function canAct() { return (G.phase === 'input' || G.phase === 'toy' || G.phase === 'maker') && !S.cardOpen; }
  // Every card goes through here. While it is up the pads are dead (canAct); once it closes, the keys it
  // listened to stay deaf to the pads for CARD_KEY_LOCK ms, and each further press of them (a kid mashing
  // SPACE to "continue") restarts that wait, up to CARD_KEY_LOCK_MAX ms after the close.
  const padLock = { keys: new Set(), until: 0, hardUntil: 0 };
  function card(o) {
    G.queue = [];
    if (S.lean) { S.instruct(''); S.voice.clear(); S.hintKey(false); }   // a card has the floor: no stale goal or balloon
    return S.card(o).then((k) => {
      const now = performance.now(), sp = Math.max(1, kit.speed || 1);
      padLock.keys = new Set((o.keys || [{ key: 'space' }]).flatMap((x) => (x.key === 'space' ? ['space', 'click'] : [x.key])));
      padLock.until = now + CARD_KEY_LOCK / sp; padLock.hardUntil = now + CARD_KEY_LOCK_MAX / sp;
      return k;
    });
  }
  function padLocked(key) {
    if (!padLock.keys.has(key)) return false;
    const now = performance.now();
    if (now >= padLock.until || now >= padLock.hardUntil) return false;
    padLock.until = Math.min(padLock.hardUntil, now + CARD_KEY_LOCK / Math.max(1, kit.speed || 1));
    return true;
  }
  // Wipe the board to 0 (free-play numbers must not sit behind the Level 1 card).
  function clearBoard() {
    G.queue = [];
    for (const t of tokens.slice()) killToken(t);
    G.board = { count: digitsOf(0), value: 0 }; G.actions = []; G.actionCount = 0;
    renderBoards();
  }
  function onPad(place) {
    if (!canAct()) return;
    if (G.busy) { if (G.queue.length < 3) G.queue.push(['tap', place]); return; }
    tap(place);
  }
  function enabledNow() {
    if (G.phase === 'toy' || G.phase === 'maker') return [0, 1, 2, 3];
    return G.item ? G.item.enabled : [];
  }
  function tap(place) {
    G.idle = 0;
    const c = cols[place];
    pressPad(c);
    if (!enabledNow().includes(place)) {
      if (G.item && G.item.disabled.includes(place)) {
        c.clipSwing = 1.2; sfx.play('bump'); sfx.play('staticGiggle', { gain: 0.7 });
        say(fill(lines.disabledPad, { place: LABEL[place], name: NAME1[place] }), 'puzzled');
        if (place > 0) cols[place - 1].pulse = 1.2;
        stat.hop(0.8); if (!S.lean) staticSay('Hee hee!', 1200);   // lean: one voice, Tally's line says it
      } else { sfx.play('bump'); c.nope = 0.5; S.hud.flash('taps'); }
      return;
    }
    const bundle = !(G.phase === 'maker');
    const r = applyTap(B(), place, { bundle, maxValue: MAXV, maxPerPlace: remixCfg.maxPerPlace || 19 });
    if (!r.ok) { sfx.play('bump'); c.nope = 0.5; return; }
    G.actions.push({ count: B().count.slice(), value: B().value });
    if (G.phase !== 'toy') G.actionCount++;
    G.backs = 0;
    const before = B().count.slice();
    G.board = r.state;
    hud.caption(caps.tap, 500);                         // the pad's note is the kit's (rail press)
    tally.look = place;
    if (!r.snaps.length) {
      newToken(place, place, before[place]);
      renderBoards(); settle(); return;
    }
    // the 10th token drops in, then the snap (cascade = several snaps, one tap)
    if (G.phase === 'toy') { G.toySnaps++; G.toySnapAt = G.toyT; }
    newToken(place, place, before[place]);
    G.busy = true;
    renderBoards();
    runSnaps(r.snaps, before).then(() => { G.busy = false; syncTokens(B().count); renderBoards(); settle(); drainQueue(); });
  }
  async function runSnaps(snaps, before) {
    const my = run;
    await kit.after(RM ? 60 : 190);
    const cnt = before.slice();
    for (let s = 0; s < snaps.length; s++) {
      if (my !== run) return;
      const { from, to } = snaps[s];
      cnt[from] = 0;
      const toSlot = cnt[to]; cnt[to] += 1;
      const ten = tokens.filter((t) => t.col === from && !t.dying);
      const cx = colX(from), cy = FLOOR + 2.4, cz = 0.9;
      if (RM) {
        for (const t of ten) killToken(t, 'now');
        newToken(to, to, toSlot, { s: 1 });
      } else {
        for (const t of ten) { t.scripted = true; t.look = 0; kit.tween(t, { x: cx, y: cy, z: cz, s: 0.55 }, 200, 'in'); }
        await kit.after(200);
        if (my !== run) return;
        for (const t of ten) { tokens = tokens.filter((x) => x !== t); }
        const nt = newToken(to, to, toSlot, { x: cx, y: cy, z: cz, s: 0.2 });
        nt.scripted = true;
        S.burst(new T.Vector3(cx, cy, cz), { count: 16, size: 1.3, speed: 7, up: 6, colors: [COL[from], COL[to], '#ffffff', '#ffd21a'] });
        if (!S.lean) S.shout(snaps.length > 1 ? ['SNAP!', 'DOUBLE SNAP!', 'TRIPLE SNAP!', 'MEGA SNAP!', 'ULTRA SNAP!'][s] : 'SNAP!', new T.Vector3(cx, SHOUT_Y, 0.9), { color: COL[to], size: 50 + s * 6 });
        hitStop(50 + s * 10); shake(2 + s);
        sndPlaceSnap(to, s);
        await kit.tween(nt, { s: 1.9 }, 110, 'back');
        const [tx, ty, tz] = slotPos(to, toSlot);
        const arc = { k: 0 }, x0 = nt.x, y0 = nt.y, z0 = nt.z;
        const tw = kit.tween(arc, { k: 1 }, 260, 'inOut');
        const off = S.onFrame(() => { const k = arc.k; nt.x = x0 + (tx - x0) * k; nt.z = z0 + (tz - z0) * k; nt.y = y0 + (ty - y0) * k + Math.sin(Math.PI * k) * 2.4; nt.s = 1.9 - 0.9 * k; nt.spin = k * Math.PI * 2; });
        await tw; off();
        nt.spin = 0; nt.scripted = false; nt.y = ty; nt.sv += 9;
      }
      if (RM) sndPlaceSnap(to, s);
      if (RM && !S.lean) S.shout(snaps.length > 1 ? ['SNAP!', 'DOUBLE SNAP!', 'TRIPLE SNAP!', 'MEGA SNAP!', 'ULTRA SNAP!'][s] : 'SNAP!', new T.Vector3(cx, SHOUT_Y, 0.9), { color: COL[to], size: 50 });
      // Tally names it
      say(fill(lines.bundle, { from: plural(from), to: NAME1[to] }), 'surprised');
      hud.caption(caps.bundle, 1400);
      tally.hop(0.7);
    }
    setMood('proud');
  }
  function drainQueue() {
    while (!G.busy && G.queue.length && canAct()) {
      const [kind, arg] = G.queue.shift();
      if (kind === 'tap') tap(arg); else if (kind === 'back') takeBack(); else if (kind === 'lever') pullLever();
    }
  }
  function pressPad(c) { c.press = 1; S.burst(new T.Vector3(colX(c.i), 0.8, 2.2), { count: 6, up: 3, speed: 3, size: 0.6, colors: [COL[c.i], '#ffffff'] }); }

  function onBack() {
    if (!canAct()) return;
    if (G.busy) { if (G.queue.length < 3) G.queue.push(['back']); return; }
    takeBack();
  }
  function takeBack(auto) {
    G.idle = 0;
    const u = undo({ count: B().count, value: B().value, actions: G.actions, actionCount: G.actionCount });
    if (!u.ok) { sfx.play('bump'); return; }
    G.actions = u.game.actions; G.board = { count: u.game.count, value: u.game.value };
    if (G.phase !== 'toy') G.actionCount = u.game.actionCount;
    sfx.play('menuBack');
    hud.caption(caps.undo, 700);
    syncTokens(B().count);
    if (!auto) { G.backs++; if (G.backs >= 2 && G.item && !G.item.noHints) { G.backs = 0; staticPoint(); } }
    renderBoards();
    settle(true);
  }
  function onClick() {
    if (!canAct()) return;
    if (G.phase === 'maker') return makeCard();
    if (!G.item || !G.item.lever) { sfx.play('bump'); S.hud.flash('taps'); return; }
    if (G.busy) { if (G.queue.length < 3) G.queue.push(['lever']); return; }
    pullLever();
  }
  async function pullLever() {
    G.idle = 0;
    const r = applyLever(B(), MAXV);
    if (!r.ok) { leverS.shake = 0.6; sfx.play('bump'); return; }
    G.actions.push({ count: B().count.slice(), value: B().value });
    G.actionCount++;
    G.board = r.state;
    G.busy = true;
    sfx.play('latchOn'); sfx.play('whooshUp', { dur: 0.45 });   // ka-chunk, then every digit swoops one seat left
    hud.caption(caps.lever, 1500);
    kit.tween(leverS, { pull: 1 }, 160, 'out').then(() => kit.tween(leverS, { pull: 0 }, 400, 'elastic'));
    renderBoards();
    // every token slides one seat left; it changes shape on the way
    const moving = tokens.filter((t) => !t.dying).sort((a, b) => b.col - a.col);
    const my = run;
    if (!RM) {
      await Promise.all(moving.map((t, k) => {
        t.scripted = true;
        const [tx, ty, tz] = slotPos(t.col + 1, t.slot);
        const a = { k: 0 }, x0 = t.x, y0 = t.y;
        let swapped = false;
        const off = S.onFrame(() => { t.x = x0 + (tx - x0) * a.k; t.y = y0 + (ty - y0) * a.k + Math.sin(Math.PI * a.k) * 1.6; if (!swapped && a.k > 0.5) { swapped = true; t.place = t.col + 1; t.sv -= 5; } });
        return kit.after(k * 15).then(() => kit.tween(a, { k: 1 }, 400, 'inOut')).then(() => { off(); t.col += 1; t.place = t.col; t.scripted = false; t.sv += 6; });
      }));
    } else for (const t of moving) { t.col += 1; t.place = t.col; }
    if (my !== run) return;
    shake(3); sfx.play('place');
    if (!S.lean) S.shout('×10!', new T.Vector3(lever.position.x + 1.5, 5.5, 0.6), { color: '#8ec640' });
    say(lines.leverSlide, 'surprised');
    G.busy = false;
    syncTokens(B().count);
    renderBoards(); settle(); drainQueue();
  }

  // ── checking ──
  function settle(fromBack) {
    const it = G.item;
    if (G.phase === 'toy') { renderBoards(); return; }
    if (!it || G.phase !== 'input') { guideGlow(); return; }
    const v = B().value;
    let prevOver = G.over;
    G.over = -1;
    for (const t of tokens) t.wob = 0;
    if (it.type === 'compare') {
      const s = sign(v, it.rival);
      if (s === it.goal) return success();
      const dp = decidingPlace(v, it.rival);
      const over = it.budget != null && G.actionCount > it.budget;
      S.hud.mark('taps', over);
      if (G.actionCount > 0) {
        const pi = dp ? idx(dp) : -1;
        G.over = pi;
        if (over) say(fill(lines.under, { place: dp ? plural(pi) : 'first' }), 'puzzled');
        else say(fill(lines.compare, { a: fmt(v), word: WORD[s].replace('is ', ''), b: fmt(it.rival), place: dp ? plural(pi) : '' }).replace(' The  seat decided.', ''), s === '<' ? 'worried' : 'puzzled');
      }
    } else {
      if (v === it.target) return success();
      if (v > it.target) {
        const d = digitsOf(it.target);
        let p = 5; while (p > 0 && B().count[p] === d[p]) p--;
        G.over = p;
        const extra = colTokens(p).slice(d[p]);
        for (const t of extra) t.wob = 1;
        if (!fromBack) funnyOops(p, B().count[p] - d[p]);
        if (it.guided && !fromBack) {
          G.busy = true;
          kit.after(650, () => { G.busy = false; if (G.item === it && G.phase === 'input') { say('One too many! I took it back.', 'happy'); takeBack(true); } });
        }
      } else if (prevOver >= 0) { say('Better. Keep going!', 'happy'); }
    }
    renderBoards();
    guideGlow();
  }
  function funnyOops(place, n) {
    const it = G.item;
    say(fill(lines.over, { place: plural(place), n }), 'surprised');
    setMood('worried', 3);
    sfx.miss();                                          // notYet: soft, rubbery, never a buzzer
    tally.squash(-0.3);
    if (!S.lean) S.shout(['OOPS!', 'UH-OH!', 'WHOA!'][(G.actionCount + place) % 3], new T.Vector3(colX(place), SHOUT_Y, 0.9), { color: '#ff6a13', size: 42 });
    stat.hop(0.6);
    if (it && !it.guided && !S.lean) staticSay('Too many! Hee hee!', 1600);   // lean: one voice, Tally's line says it
  }

  async function success() {
    const it = G.item, my = run;
    G.phase = 'won';
    for (const t of tokens) t.wob = 0;
    const atPar = it.par == null ? true : G.actionCount <= it.par;
    const prev = G.results[it.id];
    const rec = { id: it.id, li: it.li, actions: G.actionCount, par: it.par, atPar, hintsUsed: G.hintsUsed, scored: it.scored };
    if (!prev || (rec.atPar && !prev.atPar) || rec.actions < prev.actions) G.results[it.id] = rec;
    G.streak = atPar ? G.streak + 1 : 0;
    S.hud.set('combo', G.streak >= 2 ? 'x' + G.streak : null);
    if (G.streak >= 2) S.hud.flash('combo');
    const lit = Object.values(G.results).filter((r) => r.scored && r.atPar).length;
    S.hud.set('lit', '★' + lit); S.hud.flash('lit');
    renderBoards();
    for (const c of cols) if (c.shown) c.tgt.classList.add('is-lit');
    hud.caption(caps.match, 1400);
    // the board lights: a sparkly strum (a comparison proven: the sign clicks shut first); a streak climbs a ting
    if (it.type === 'compare') sfx.play('snap');
    sfx.play('great');
    if (G.streak >= 2) sfx.play('spark', { combo: Math.min(7, G.streak), at: (sfx.engine ? sfx.engine.now : 0) + 0.32 });
    G.chase = 2.2;
    setMood('proud', 4); tally.hop(1.1, 450);
    hitStop(80); shake(4);
    if (!S.lean) S.shout(['LIT!', 'SCORE!', 'MATCH!', 'BOOM!'][G.ii % 4], new T.Vector3(BOARD_X, SB_Y, SB_Z + 1), { color: '#ffd21a', size: 72 });
    S.burst(new T.Vector3(BOARD_X - 3, SB_Y, SB_Z + 1), { count: 16, up: 8 });
    S.burst(new T.Vector3(BOARD_X + 3, SB_Y, SB_Z + 1), { count: 16, up: 8 });
    for (const t of tokens) { t.sv -= 8; t.look = 0; }
    if (!S.lean) say(it.scored && atPar ? fill(lines.atPar, { par: it.par }) : 'The boards match!', 'proud');
    else S.voice.clear();
    await kit.after(S.lean ? 700 : 1100);
    if (my !== run) return;
    if (G.rung >= 4 && !it.parallel && !it.noHints) G.levelItems.splice(G.ii + 1, 0, parallelItem(it));
    if (S.lean) {
      // lean (docs/design/11: no modal mid-level): the lit board stays on screen, Tally says the after line in her
      // balloon, your taps and hers sit on the YOU sign and her booth, and the key bar asks NEXT or AGAIN
      const k = await afterBeat(it, atPar);
      if (my !== run) return;
      if (k === 'down') return itemStart(my, true);
      return nextItem(my);
    }
    const L = [it.def.after || ''];
    if (it.scored && it.par != null) {
      L.push({ text: `You: ${G.actionCount} ${G.actionCount === 1 ? 'tap' : 'taps'}. Tally: ${it.par}.`, small: true });
      if (!atPar) L.push({ text: fill(lines.overBudget, { par: it.par }), small: true });
    }
    G.phase = 'card';
    const k = await card({ kind: 'after', kicker: `${it.spicy && !S.lean ? 'SPICY · ' : ''}SCORE ${G.ii + 1} OF ${G.levelItems.length}`, title: atPar ? ['Lit up!', 'Board lit!', 'Score!'][G.ii % 3] : 'It works!',
      stars: it.scored ? [atPar ? 1 : 0, 1] : null, lines: L,
      keys: [{ key: 'space', label: 'NEXT', primary: true }, { key: 'down', label: atPar ? 'PLAY AGAIN' : 'TRY FEWER' }] });
    if (my !== run) return;
    if (k === 'down') return itemStart(my, true);
    nextItem(my);
  }
  /** Lean: the beat after a lit board. Resolves 'space' (next) or 'down' (again) from the keys under the game. */
  function afterBeat(it, atPar) {
    const scoredPar = it.scored && it.par != null;
    const over = scoredPar && !atPar;
    const line = over ? `It works! Can you do it in ${it.par} ${it.par === 1 ? 'tap' : 'taps'}?`
      : it.type === 'compare' ? (it.goal === '=' ? 'A perfect tie!' : 'You beat the rival!')
        : scoredPar ? `${it.par} ${it.par === 1 ? 'tap' : 'taps'}, just like Tally!` : 'The board is lit!';
    G.afterWait = true; G.afterAt = kit.time; G.queue = [];
    leanRailAfter(over);
    renderTaps();
    ask(line, over ? ['down', 'space'] : ['space']);
    say(it.def.after || '', 'proud');
    return new Promise((resolve) => { G.afterResolve = resolve; });
  }
  /** Lean: keys during the after beat. SPACE / CLICK = next, ↓ = again; the pads rest. Swallows every key. */
  function afterKey(key) {
    if (!G.afterWait) return false;
    if (kit.time - G.afterAt < 0.6) return true;   // a pad mashed at the match does not skip it
    const k = key === 'down' ? 'down' : key === 'space' || key === 'click' ? 'space' : null;
    if (!k) return true;
    G.afterWait = false;
    const r = G.afterResolve; G.afterResolve = null;
    // the key that chose stays deaf to the pads for a moment (as after a card)
    const now = performance.now(), sp = Math.max(1, kit.speed || 1);
    padLock.keys = new Set(['space', 'click', 'down']); padLock.until = now + CARD_KEY_LOCK / sp; padLock.hardUntil = now + CARD_KEY_LOCK_MAX / sp;
    S.voice.clear();
    if (G.item) setPads(G.item);          // the key bar goes back to the pads (a level card may come first)
    if (r) r(k);
    return true;
  }
  async function nextItem(my) {
    if (isRemix) return remixSolved();
    G.ii++;
    if (G.ii < G.levelItems.length) return itemStart(my);
    // level done
    ctx.progress((G.li + 1) / levels.length, `level ${G.li + 1} done`);
    const ids = Object.values(G.results).filter((r) => r.li === G.li && r.scored);
    const atPar = ids.filter((r) => r.atPar).length;
    const stars = !ids.length ? 3 : atPar === ids.length ? 3 : atPar * 2 >= ids.length ? 2 : 1;
    G.phase = 'card';
    if (G.li + 1 < levels.length) {
      // lean: the chips ride on this card; only the ones that mean something for the whole level (stars lit so far)
      if (S.lean) { S.hud.set('taps', null); S.hud.set('par', null); S.hud.set('combo', null); }
      await card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: levels[G.li].name, stars: [stars, 3], lines: [levels[G.li].newIdea || '', ids.length ? { text: `Tally's tap count matched: ${atPar} of ${ids.length}.`, small: true } : null],
        keys: [{ key: 'space', label: 'NEXT LEVEL', primary: true }] });
      if (my !== run) return;
      G.li++;
      return levelStart(my);
    }
    finish();
  }
  function finalStars() {
    const lit = Object.values(G.results).filter((r) => r.scored && r.atPar).length;
    return { lit, stars: 1 + (lit >= 6 ? 1 : 0) + (lit >= 12 ? 1 : 0) };
  }
  async function finish() {
    const my = run;
    const { lit, stars } = finalStars();
    G.phase = 'done';
    for (const t of tokens.slice()) killToken(t);
    G.board = { count: digitsOf(0), value: 0 };
    S.burst(new T.Vector3(BOARD_X, SB_Y, SB_Z + 1), { count: 30, up: 10, speed: 9 });
    G.chase = 6;
    setMood('proud', 10);
    if (!G.completed) {
      G.completed = true;
      const perItem = Object.values(G.results).map(({ id, actions, par: p, atPar, hintsUsed }) => ({ id, actions, par: p, atPar, hintsUsed }));
      ctx.complete({ stars, score: lit, data: { perItem } });
    }
    await kit.cards.finish({ stars, score: lit, title: 'The board is lit!', lines: ['Angle Park has its scoreboard back.', stars < 3 ? 'For more stars, match Tally\'s tap count.' : 'You matched Tally again and again!'] });
    if (my !== run || !alive) return;
    G.li = 0; G.toyDone = true; G.results = {}; G.streak = 0; S.hud.set('lit', '★0'); S.hud.set('combo', null);
    levelStart(my);
  }

  // ── hints (F): Static's four rungs, five seconds apart ──
  function seatToLook() {
    const it = G.item; if (!it) return 0;
    if (it.type === 'compare') { const dp = decidingPlace(B().value, it.rival); return dp ? idx(dp) : Math.min(nShown - 1, String(it.rival).length - 1); }
    if (it.type === 'lever') return 'lever';
    if (it.disabled.length) return Math.max(0, it.disabled[0] - 1);
    const d = digitsOf(it.target);
    for (let i = 5; i >= 0; i--) if (d[i] !== B().count[i]) return i;
    return 0;
  }
  async function staticPoint() {
    const s = seatToLook();
    const x = s === 'lever' ? lever.position.x + 1.6 : colX(s);
    const p = stat.obj.position;
    G.pointing = (G.pointing || 0) + 1;
    const my = G.pointing;
    stat.setMood('surprised');
    sfx.play('hint');
    await kit.tween(p, { x: x + (s === 'lever' ? 0 : 1.4), z: 2.9 }, 420, 'inOut');
    stat.hop(0.9);
    arrowPin.retarget(s === 'lever' ? new T.Vector3(lever.position.x, 4.6, 0.6) : new T.Vector3(x, FLOOR + 6.9, 0.2)).show(true);
    if (s !== 'lever') cols[s].pulse = 1.5;
    await kit.after(2600);
    if (my !== G.pointing) return;
    arrowPin.show(false);
    await kit.tween(p, { x: homeX(), z: 1.8 }, 500, 'inOut');
    stat.setMood('happy');
  }
  const homeX = () => (G.item && G.item.lever ? LEFT_X - 1.9 : LEFT_X);
  function onHint() {
    if (G.phase === 'toy') { say('Tap a pad ten times. Watch!', 'happy'); return; }
    if (!canAct() || !G.item) return;
    const it = G.item;
    if (it.noHints) { staticSay('This one is all yours!', 2000); return; }
    if (G.rung > 0 && kit.time - G.rungAt < 5) { stat.squash(0.3); staticSay('Wait for it…', 1200); return; }
    if (G.rung >= 4) { staticSay((hintsCfg[hintType(it)] || [])[3] || '', 3500); return; }
    G.rung++; G.rungAt = kit.time; G.hintsUsed++;
    const lad = hintsCfg[hintType(it)] || hintsCfg.build || [];
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(lad[1], 6000);
    else if (G.rung === 3) showInset(hintType(it), lad[2]);
    else { staticSay(lad[3], 6000); staticFirstStep(); }
  }
  async function staticFirstStep() {
    const it = G.item, my = run;
    await kit.after(500);
    if (my !== run || G.item !== it) return;
    if (it.type === 'lever') return pullLever();
    if (it.type === 'compare') { G.over = seatToLook(); renderBoards(); return; }
    if (it.disabled.length) { const p = it.disabled[0] - 1; for (let k = 0; k < 10 && G.item === it && G.phase === 'input'; k++) { await waitIdle(); tap(p); await kit.after(140); } return; }
    const p = nextPlace(Math.max(0, it.target - B().value), it.enabled);
    if (p >= 0) tap(p);
  }
  async function waitIdle() { while (G.busy && alive) await kit.after(40); }
  function showInset(type, text) {
    hideHelp();
    const box = document.createElement('div'); box.className = 'tb-inset';
    box.innerHTML = '<div class="tb-inset__k">TALLY SHOWS YOU</div><div class="tb-inset__t"></div><div class="tb-inset__seats"></div><div class="tb-inset__names"><span>TH</span><span>H</span><span>T</span><span>O</span></div>';
    box.querySelector('.tb-inset__t').textContent = text || '';
    const seats = box.querySelector('.tb-inset__seats');
    const cells = [0, 1, 2, 3].map(() => { const d = document.createElement('div'); d.className = 'tb-inset__seat'; d.textContent = '0'; seats.appendChild(d); return d; });
    S.view.appendChild(box);
    G.inset = box;
    // lean: the worked example is the one box that holds the floor (one fixed slot, top left); balloons wait for it
    if (S.lean) S.voice.say('inset', { hold: true, on: () => { box.style.display = ''; }, off: () => { box.style.display = 'none'; } });
    const steps = {
      build: [[0, 0, 0, 0], [0, 1, 0, 0], [0, 2, 0, 0], [0, 2, 1, 0], [0, 2, 2, 0], [0, 2, 3, 0]],
      disabledPad: [[0, 0, 0, 0], ...Array.from({ length: 9 }, (_, k) => [0, 0, k + 1, 0]), [0, 1, 0, 0], [0, 1, 1, 0], [0, 1, 2, 0]],
      lever: [[0, 0, 0, 7], [0, 0, 7, 0], [0, 7, 0, 0]],
      compare: [[2, 0, 0, 0], [1, 9, 9, 9], [2, 0, 0, 0], [1, 9, 9, 9]],
    }[type] || [];
    let k = 0;
    const stop = kit.every(type === 'disabledPad' ? 380 : 650, () => {
      if (!G.inset || G.inset !== box) { stop(); return; }
      const d = steps[Math.min(k, steps.length - 1)];
      cells.forEach((c, j) => { c.textContent = d[j]; c.classList.toggle('is-hl', type === 'compare' && j === 0); });
      if (k < steps.length) sfx.play('menuMove', { i: k % 5, gain: 0.45 });
      k++;
      if (k > steps.length + 6) { stop(); hideHelp(); }
    });
  }
  function hideHelp() { if (G.inset) { G.inset.remove(); G.inset = null; if (S.lean) S.voice.hide('inset'); } arrowPin.show(false); }
  function parallelItem(it) {
    const r = kit.rng(String((C.seed || 405) + G.li * 10 + G.ii));
    const def = { ...it.def, parallel: true, noHints: true, scored: false, guided: false, id: it.id + 'p' };
    if (it.type === 'build') {
      const n = String(it.target).length;
      let t = it.target;
      for (let k = 0; k < 20 && t === it.target; k++) t = r.int(Math.pow(10, n - 1), Math.pow(10, n) - 1);
      def.target = t; def.show = 'numeral'; def.par = par(t, def.disabledPads || [], it.enabled.map((i) => PLACE_IDS[i]).concat(def.disabledPads || []));
      def.prompt = `One more like it: make ${fmt(t)}.`; def.after = `${fmt(t)}. You did it on your own.`;
    } else if (it.type === 'lever') {
      const s = r.int(2, 9), k = Math.max(1, Math.round(Math.log10(it.target / Math.max(1, it.start))));
      def.start = s; def.target = s * Math.pow(10, k); def.par = k; def.prompt = `One more: get from ${s} to ${fmt(def.target)}.`; def.after = `${k} ${k > 1 ? 'pulls' : 'pull'}, ${k} ${k > 1 ? 'seats' : 'seat'} left.`;
    } else {
      const rv = r.int(1000, 8999); def.rival = rv; def.rivalShow = 'numeral'; def.start = 0;
      const path = solve(0, (v) => sign(v, rv) === it.goal, { pads: it.enabled, maxDepth: 40 });
      def.budget = path ? path.length : 40; def.prompt = `One more: rival ${fmt(rv)}. Make the sign say ${it.goal}.`; def.after = `You read the seats from the left.`;
    }
    return def;
  }

  // ── remix: Mystery Score maker (bundling off) ──
  async function remixStart(my) {
    hud.title(`${qTitle} · Mystery Score maker`);
    const saved = ctx.store.get(remixCfg.saveKey, []) || [];
    G.phase = 'card';
    const k = await card({ kicker: 'REMIX', title: 'Mystery Score maker', lines: ['Fill the bins. No snapping this time!', 'Put 10 or more in one bin. Then make a clue card.',
      saved.length ? { text: `Saved clue cards: ${saved.length}.`, small: true } : null],
    keys: [{ key: 'space', label: 'MAKE ONE', primary: true }].concat(saved.length ? [{ key: 'down', label: 'PLAY NEWEST' }] : []) });
    if (my !== run) return;
    if (k === 'down' && saved.length) return playClue(my, saved[0]);
    maker();
  }
  function maker() {
    for (const t of tokens.slice()) killToken(t, 'now');
    G.phase = 'maker'; G.item = null; G.board = { count: digitsOf(0), value: 0 }; G.actions = []; G.actionCount = 0;
    setPads({ enabled: [0, 1, 2, 3], disabled: [], lever: false });
    setTop(S.lean ? '' : '<b>MYSTERY</b> Fill the bins, then CLICK');
    S.hud.set('par', null);
    ask('Make a mystery score for a friend.');
    say('Make a tricky one. 13 tens is allowed!', 'happy');
    renderBoards();
  }
  async function makeCard() {
    const c = B().count;
    if (!c.some((n) => n >= 10)) { say('Put 10 or more in one bin first.', 'puzzled'); sfx.miss(); return; }
    const clue = fill(remixCfg.clueTemplate, { th: c[3], h: c[2], t: c[1], o: c[0] });
    const value = valueOf(c);
    const saved = (ctx.store.get(remixCfg.saveKey, []) || []).filter((x) => x && x.clue !== clue);
    saved.unshift({ clue, value });
    ctx.store.set(remixCfg.saveKey, saved.slice(0, remixCfg.maxSaved || 5));
    S.burst(new T.Vector3(BOARD_X, SB_Y, SB_Z + 1), { count: 20 });   // the card that follows has its sound
    const my = run;
    G.phase = 'card';
    const k = await card({ kicker: S.lean ? null : 'CLUE CARD SAVED', title: 'Mystery score', lines: [clue, { text: 'A friend builds it, and this time the bins snap.', small: true }],
      keys: [{ key: 'space', label: 'PLAY IT', primary: true }, { key: 'down', label: 'MAKE ANOTHER' }] });
    if (my !== run) return;
    if (k === 'down') return maker();
    playClue(my, { clue, value });
  }
  async function playClue(my, clueCard) {
    for (const t of tokens.slice()) killToken(t, 'now');
    G.phase = 'input';
    G.levelItems = [{ type: 'build', show: 'clue', text: clueCard.clue, target: clueCard.value, par: par(clueCard.value), scored: false, prompt: 'Build this mystery score.', after: `The mystery score is ${fmt(clueCard.value)}.` }];
    G.ii = 0;
    G.remixPlaying = true;
    itemStart(my);
  }

  // In remix, a solved clue completes the beat and goes back to the maker.
  function remixSolved() {
    if (!G.completed) { G.completed = true; ctx.progress(1, 'mystery score built'); ctx.complete({ stars: 3, score: 1, data: { remix: true } }); }
    G.remixPlaying = false;
    maker();
  }

  // ── per-frame visuals ──
  const _v = new T.Vector3();
  S.onFrame((dt, t) => {
    // columns: pad springs, pulses, positions, pins
    for (const c of cols) {
      if (!c.shown) continue;
      const x = colX(c.i);
      c.g.position.x = x;
      c.press = Math.max(0, c.press - dt * 6);
      const pr = Math.sin(Math.min(1, c.press) * Math.PI) * (RM ? 0.5 : 1);
      c.top.position.y = 0.5 - 0.18 * pr; c.top.scale.set(1 + 0.12 * pr, 1 - 0.3 * pr, 1 + 0.12 * pr);
      c.pulse = Math.max(0, c.pulse - dt * 0.35);
      const glow = c.pulse > 0 ? (0.25 + 0.25 * Math.sin(t * 8)) * Math.min(1, c.pulse) : 0;
      c.topMat.emissive.setRGB(glow, glow, glow * 0.6);
      if (c.clip.visible) { c.clipSwing = Math.max(0, (c.clipSwing || 0) - dt); c.clip.rotation.z = Math.sin(t * (2 + c.clipSwing * 8)) * (0.12 + c.clipSwing * 0.4); }
      if (c.nope) { c.nope = Math.max(0, c.nope - dt); c.g.rotation.z = RM ? 0 : Math.sin(c.nope * 40) * 0.03 * c.nope; } else c.g.rotation.z = 0;
      c.youPin.retarget(_vec(x, FLOOR + 6.0, 0.1, c.youV || (c.youV = new T.Vector3())));
      c.tgtPin.retarget(_vec(x, SB_Y - 0.1, SB_Z + 0.5, c.tgtV || (c.tgtV = new T.Vector3())));
      c.labPin.retarget(_vec(x, 0.05, LEAN ? 2.95 : 3.1, c.labV || (c.labV = new T.Vector3())));
    }
    // scoreboard bulbs: idle twinkle, chase on success
    G.chase = Math.max(0, (G.chase || 0) - dt);
    bulbList.forEach(([bx, by], k) => {
      // the chase walks at 6 steps a second: each bulb blinks twice a second at most (no flashing, docs §4)
      const on = G.chase > 0 ? ((k + Math.floor(t * 6)) % 3 === 0) : ((k + Math.floor(t * 2)) % 5 !== 0);
      const col = G.chase > 0 ? S.colors[(k + Math.floor(t * 2)) % 6] : on ? '#fff3b8' : '#6f757c';
      bulbs.set(k, bx, by, 0.4, on ? 1.15 : 0.9, on ? 1.15 : 0.9, 0.9, 0, col);
    });
    bulbs.commit();
    SB.position.x = BOARD_X + boardShift.x;
    // lever
    if (lever.visible) {
      leverS.shake = Math.max(0, (leverS.shake || 0) - dt);
      stick.rotation.z = 0.45 - leverS.pull * 0.9 + (leverS.shake ? Math.sin(t * 50) * 0.08 : 0);
    }
    // Tally reacts; moods relax back to happy
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) tally.setMood('happy'); }
    // idle: nudge after 20 s (rung 1 by itself)
    if (G.phase === 'input' && G.item && !G.item.noHints && !G.busy) {
      G.idle += dt;
      if (G.idle > 20) { G.idle = 0; G.rung = Math.max(G.rung, 1); staticPoint(); }
    }
    if (G.phase === 'toy') {
      G.toyT += dt / (kit.settings.timeScale || 1);   // easier controls: Slower keeps free play open longer
      if (G.toyT > 15 || (G.toySnaps > 0 && G.toyT > G.toySnapAt + 4)) { G.phase = 'card'; endToy(); }
    }
    stepTokens(dt, t);
    if (!LEAN) { stepBunting(t); stepBalloons(t); }
  });
  function _vec(x, y, z, v) { return v.set(x, y, z); }
  // contact shadows for the fixed props
  const shadowSpots = [[TX, 0.9, 2.4], [LEFT_X + 0.2, 0.6, 1.4]];
  shadowSpots.forEach(([x, z, r], i) => blobs.set(i, x, z, r));
  blobs.count(shadowSpots.length); blobs.commit();

  // ── keys ──
  const offs = [
    keys.on('right', () => afterKey('right') || padLocked('right') || onPad(0)), keys.on('up', () => afterKey('up') || padLocked('up') || onPad(1)),
    keys.on('left', () => afterKey('left') || padLocked('left') || onPad(2)), keys.on('space', () => afterKey('space') || padLocked('space') || onPad(3)),
    keys.on('down', () => afterKey('down') || padLocked('down') || onBack()), keys.on('click', () => afterKey('click') || padLocked('click') || onClick()), keys.on('f', onHint),
  ];

  // ── test hooks ──
  const hooks = {
    state() {
      const it = G.item;
      return { level: G.li + 1, itemIndex: G.ii, value: B().value, count: Object.fromEntries(PLACE_IDS.map((p, i) => [p, B().count[i]])), actionCount: G.actionCount,
        target: it ? (it.type === 'compare' ? null : it.target) : null, rival: it && it.rival, sign: it && it.type === 'compare' ? sign(B().value, it.rival) : null,
        enabledPads: it ? it.enabled.map((i) => PLACE_IDS[i]) : [], mode: ctx.mode, phase: G.phase, busy: G.busy, type: it && it.type,
        atPar: Object.values(G.results).filter((r) => r.scored && r.atPar).length, completed: G.completed, card: S.cardKind || (kit.cards.open ? kit.cards.current : null) || (G.afterWait ? 'after' : null), over: G.over >= 0 ? PLACE_IDS[G.over] : null, stats: S.stats() };
    },
    get level() { return G.li + 1; },
    win() { run++; G.afterWait = false; G.afterResolve = null; S.closeCard(); kit.cards.close(); G.results = {}; for (let k = 0; k < 12; k++) G.results['w' + k] = { id: 'w' + k, scored: true, atPar: true, actions: 0, par: 0, hintsUsed: 0 }; G.completed = false; finish(); },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const press = async (k) => { await keys.press(k, 40); await kit.after(30); while (G.busy && alive) await kit.after(30); };
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 200, 40); continue; }
        if (G.afterWait) { if (kit.time - G.afterAt < 0.7) await kit.after(100); else await press('space'); continue; }   // lean: NEXT on the key bar
        if (G.phase === 'toy') { if (!G.toySnaps) await press('right'); else await kit.after(200); continue; }
        if (G.phase === 'maker') {
          const c = B().count;
          if (c[1] < 13) await press('up'); else if (c[0] < 5) await press('right'); else await press('click');
          continue;
        }
        if (G.phase !== 'input' || G.busy) { await kit.after(50); continue; }
        const a = botAction();
        if (!a) { await kit.after(80); continue; }
        await press(a);
      }
      return G.completed;
    },
  };
  function botAction() {
    const it = G.item; if (!it) return null;
    const v = B().value;
    if (it.type === 'build') {
      if (v > it.target) return 'down';
      const p = nextPlace(it.target - v, it.enabled);
      return p >= 0 ? KEY_OF[p] : null;
    }
    const goal = it.type === 'compare' ? (x) => sign(x, it.rival) === it.goal : (x) => x === it.target;
    const path = solve(v, goal, { pads: it.enabled, lever: it.lever, maxDepth: 24, maxValue: MAXV });
    if (!path || !path.length) return G.actionCount ? 'down' : null;
    return path[0] === 'L' ? 'click' : KEY_OF[Number(path[0].slice(1))];
  }

  window.__game = hooks;
  start();

  return {
    destroy() {
      alive = false; run++;
      window.removeEventListener('resize', placeCaption);
      if (capEl) capEl.style.cssText = capCss;
      for (const off of offs) off();
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() {}, resume() {},
  };
}
