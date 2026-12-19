// MAKEY MAKEY WORLD — play/kit/kit.js
// The mini-game kit. Every portal mini-game is a client of this file: it gives a game its
// input, sound, canvas loop, HUD, cards, hints, drawing helpers, palette, timers and wording,
// so that thirty games made by different people feel like one world.
//
// A game never builds the kit itself. The host (play/host.js) does:
//
//     const kit = createKit({ root, quest, mode, settings, meta });
//     game.mount(kit.playRoot, { kit, … });
//
// Read web/play/README.md for the guided tour and web/play/games/_demo.js for a full example.
//
// Units used everywhere in the kit (worth memorising):
//   - positions and sizes on a stage are LOGICAL pixels (960 × 540 by default), never CSS pixels;
//   - `dt` and `t` given to onFrame are SECONDS of game time;
//   - durations you pass in (tween, after, every, hud.message) are MILLISECONDS of game time.
// Game time stops while the game is paused or the tab is hidden, so pausing "just works".
//
// Easier controls (README "Easier controls"): kit.settings.latch / easyInput / oneSwitch / slower / timeScale and
// a live kit.reducedMotion. Tap to latch and one-switch scanning happen inside kit.keys, Slower inside kit.after,
// so most games need nothing; G (or the pause button) opens the keys-only pause menu where players switch them.

import { createKeys, KEY_NAMES, KEY_LABELS, KEY_SIDE } from '../../shared/keys.js';
import { createSfx } from '../../shared/sfx.js';
import { SOUND_ROWS } from '../../shared/audio-engine.js';

export const KIT_VERSION = 1;

// ─────────────────────────────────────────── sound (docs/design/09) ───────────────────────────────────────────
/** The focus bed each pathway's lessons and games play under (docs/design/09 §2.5). */
export const FOCUS_BEDS = Object.freeze({ start: 'focus-start', math: 'focus-math', ela: 'focus-ela', sci: 'focus-sci', finale: 'focus-start' });
export const focusBed = (pathway) => FOCUS_BEDS[pathway] || FOCUS_BEDS.start;
export { SOUND_ROWS };
/** A Sound row's value as a word: 0–10 for the sliders, ON / OFF for the switches. */
export function soundWord(row, value) {
  if (row.values[0] === false) return value ? 'ON' : 'OFF';
  return String(Math.round((Number(value) || 0) * 10));
}
/** The next value of a Sound row: dir +1 / -1 steps a slider (stops at the ends); a switch flips. SPACE uses wrap. */
export function nextSoundValue(row, value, dir = 1, wrap = false) {
  const vals = row.values;
  if (vals[0] === false) return !value;
  let i = vals.findIndex((v) => Math.abs(v - (Number(value) || 0)) < 0.051);
  if (i < 0) i = 0;
  i += dir;
  if (wrap) i = (i + vals.length) % vals.length; else i = Math.max(0, Math.min(vals.length - 1, i));
  return vals[i];
}
/**
 * Game level → music state: free play game0, level 1 game1, level 2 game2, level 3 game3, level 4 game3b, level 5
 * game3c, the last level game4 (docs §2.5; playtest 4 P2-4: levels 4 and 5 each get their own step, so every level of
 * a six-level game is a different state. The engine plays those two steps on the LOW tier; on high they sound as game3).
 */
export function levelState(i, n) {
  if (!n || !i) return 'game0';
  if (n >= 4 && i >= n) return 'game4';
  const l = Math.max(1, Math.floor(i));
  return l <= 3 ? 'game' + l : l === 4 ? 'game3b' : 'game3c';
}

// ─────────────────────────────────────────── palette ───────────────────────────────────────────

const DISTRICT = Object.freeze({
  // a = the district's clip color (the bezel), b = its second clip color (docs/design/08 §5–6)
  start:  Object.freeze({ a: '#e8112d', b: '#ffd21a', name: 'The Lot', guide: 'memo' }),
  math:   Object.freeze({ a: '#ff6a13', b: '#e8112d', name: 'Angle Park', guide: 'tally' }),
  ela:    Object.freeze({ a: '#ffd21a', b: '#ff6a13', name: 'Story Harbor', guide: 'quill' }),
  sci:    Object.freeze({ a: '#00b85c', b: '#8be12a', name: 'Spark Works', guide: 'ohm' }),
  finale: Object.freeze({ a: '#e8112d', b: '#8be12a', name: 'The Ground Floor', guide: 'memo' }),
});

/** The JOYWAVE palette as hex strings (same values as the CSS variables in shared/base.css). */
export const PALETTE = Object.freeze({
  red: '#e8112d', plum: '#340678', purple: '#480e9e', indigo: '#25258c', lime: '#a6ee70',
  magenta: '#c442dc', pink: '#ff6caf', amber: '#ffbf00', aqua: '#3fd0c9', orange: '#ff8000',
  ink: '#0d0420', paper: '#fff3e0', cream: '#fff3e0', void: '#0d0420', night: '#1a0838', white: '#ffffff',
  district: DISTRICT,
});

// Fallback look for draw.character when shared/cast.js is not there (or does not know the name).
const CAST_FALLBACK = {
  you: ['#ff6caf', 'You'], memo: ['#ffbf00', 'Memo'], static: ['#3fd0c9', 'Static'],
  tally: ['#e8112d', 'Tally'], quill: ['#3fd0c9', 'Quill'], ohm: ['#a6ee70', 'Ohm'],
};

// Canvas font stacks. The display faces are for titles, numbers and short labels only.
const FONT_STACK = {
  display: '"Bungee", "Fjalla One", "Arial Black", system-ui, sans-serif',
  shade: '"Bungee Shade", "Bungee", "Arial Black", system-ui, sans-serif',
  head: '"Fjalla One", "Arial Narrow", system-ui, sans-serif',
  body: '"Lexend", "Segoe UI", Roboto, Arial, sans-serif',   // = --font-read (docs/design/12): never system-ui by accident
  mono: '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace',
};

// ─────────────────────────────────────────── wording ───────────────────────────────────────────
// Short, kind, growth-mindset lines in the world's voice. Grade 3 reading level.
// A miss is an "open circuit" to debug, never a failure. Nothing here says "wrong".

const PRAISE = [
  'Circuit complete!', 'You closed the loop!', 'That is a connection!', 'Bright idea!', 'It lights up!',
  'Nice wiring!', 'You found the path!', 'Spark on!', 'Yes! Everything is a key.', 'Órale! You got it.',
  'Smooth landing!', 'Your thinking made that work.',
];
const NUDGE = [
  'Open circuit! Try another path.', 'So close. Check the model.', 'Not yet. Look again.',
  'Loose wire. Give it one more try.', 'Hmm. What do you notice?', 'Almost. Test it one more time.',
  'Good try. Debug it!', 'That path is open. Find another.', 'Not connected yet. You can fix it.',
  'Every inventor debugs. Try again.',
];
const LEVEL_LINES = [
  'You kept going. That is how inventors work.', 'One more part of the Loop is glowing.',
  'Your circuit is getting stronger.', 'You tested, you fixed, you did it.',
];

// ─────────────────────────────────────────── easier controls ───────────────────────────────────
// Classroom accessibility settings (README "Easier controls"). They live on kit.settings, change live from the
// pause menu (G) or the Quest Runner's menu, and persist per device in localStorage (shared/save.js keeps only
// volume / motion / quality / readAloud per profile; `motion` is mirrored there by the host).

export const A11Y_STORE_KEY = 'makeyworld.a11y.v1';
export const A11Y_DEFAULTS = Object.freeze({ latch: false, easyInput: false, oneSwitch: false, slower: false, motion: 'full' });
/** One-switch scanning: how long each rail button stays lit, in ms of game time. */
export const SCAN_MS = Object.freeze({ slow: 3000, medium: 2000, fast: 1250 });
/** "Slower" multiplies timing windows and auto-advances by this (kit.settings.timeScale). */
export const SLOWER_SCALE = 1.5;
/** The rows of the "Easier controls" menu, in order. values[0] is OFF. */
export const A11Y_ROWS = Object.freeze([
  Object.freeze({ key: 'latch', label: 'Tap to latch', help: 'Tap a key once to hold it down. Tap it again to let go.', values: Object.freeze([false, true]) }),
  Object.freeze({ key: 'easyInput', label: 'Easy input', help: 'Fewer steps for each move.', values: Object.freeze([false, true]) }),
  Object.freeze({ key: 'oneSwitch', label: 'One switch', help: 'The buttons light up one at a time. Press SPACE or CLICK to pick one.', values: Object.freeze([false, 'slow', 'medium', 'fast']) }),
  Object.freeze({ key: 'slower', label: 'Slower', help: 'More time to answer. Things wait longer.', values: Object.freeze([false, true]) }),
  Object.freeze({ key: 'motion', label: 'Less motion', help: 'No shaking, swinging or flying things.', values: Object.freeze(['full', 'reduced']) }),
]);

/** Clean any object into { latch, easyInput, oneSwitch: false|'slow'|'medium'|'fast', slower, motion }. */
export function normalizeA11y(o) {
  const s = o && typeof o === 'object' ? o : {};
  const yes = (v) => v === true || v === 1 || v === '1' || v === 'on' || v === 'true' || v === 'yes';
  let os = s.oneSwitch;
  if (os === true || os === 1 || os === '1' || os === 'on' || os === 'true') os = 'medium';
  return {
    latch: yes(s.latch),
    easyInput: yes(s.easyInput),
    oneSwitch: Object.prototype.hasOwnProperty.call(SCAN_MS, os) ? os : false,
    slower: yes(s.slower),
    motion: s.motion === 'reduced' ? 'reduced' : 'full',
  };
}

/** The saved settings for this device (defaults when storage is blocked or empty). Never throws. */
export function loadA11y(storage) {
  try {
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const raw = st ? st.getItem(A11Y_STORE_KEY) : null;
    return normalizeA11y(raw ? JSON.parse(raw) : A11Y_DEFAULTS);
  } catch (_) { return normalizeA11y(A11Y_DEFAULTS); }
}

/** Merge `patch` into the saved settings. Returns the new settings. Never throws (private mode just forgets). */
export function saveA11y(patch, storage) {
  const next = normalizeA11y({ ...loadA11y(storage), ...(patch || {}) });
  try {
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (st) st.setItem(A11Y_STORE_KEY, JSON.stringify(next));
  } catch (_) { /* storage blocked: the setting still applies until the page closes */ }
  return next;
}

/** The value after `value` in a row's cycle (OFF → ON → OFF, or OFF → SLOW → MEDIUM → FAST → OFF). */
export function nextA11yValue(key, value) {
  const row = A11Y_ROWS.find((r) => r.key === key);
  if (!row) return value;
  const i = row.values.indexOf(value);
  return row.values[(i + 1) % row.values.length];
}

/** The word a menu shows for a value: OFF / ON / SLOW / MEDIUM / FAST. */
export function a11yWord(key, value) {
  if (key === 'motion') return value === 'reduced' ? 'ON' : 'OFF';
  if (value === false || value === undefined || value === null) return 'OFF';
  if (value === true) return 'ON';
  return String(value).toUpperCase();
}

// ─────────────────────────────────────────── small utilities ───────────────────────────────────

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

const EASE = {
  linear: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  back: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  bounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
  elastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
};

function hashSeed(seed) {
  const s = String(seed);
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

/**
 * Seeded random numbers. const r = rng('math-03'); r() → 0..1
 * r.range(lo, hi) float, r.int(lo, hi) whole number (both ends included), r.pick(array),
 * r.shuffle(array) → a shuffled COPY, r.chance(p) → true p of the time.
 */
export function makeRng(seed) {
  let a = hashSeed(seed === undefined || seed === null ? Math.random() : seed);
  const r = function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo = 0, hi = 1) => lo + r() * (hi - lo);
  r.int = (lo, hi) => Math.floor(lo + r() * (hi - lo + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p = 0.5) => r() < p;
  r.shuffle = (arr) => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const tmp = out[i]; out[i] = out[j]; out[j] = tmp; }
    return out;
  };
  return r;
}

function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a || 1; }

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
}

const ICON = {
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  keys: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 10h1.5M10 10h1.5M14 10h1.5M18 10h.5M7.5 14h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.2" fill="currentColor"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.2" fill="currentColor"/></svg>',
};

// ─────────────────────────────────────────── createKit ─────────────────────────────────────────

/**
 * Build the kit (HUD, play area, touch buttons, cards) inside `root`.
 * @param {object} o
 * @param {HTMLElement} o.root      an empty element; the kit fills it. The game gets kit.playRoot.
 * @param {object} [o.quest]        the quest object (for title, pathway colors, controls wording)
 * @param {'play'|'remix'} [o.mode]
 * @param {object} [o.settings]     { volume 0..1, motion 'full'|'reduced', muted, touch, speed, seed, readAloud,
 *                                    latch, easyInput, oneSwitch false|'slow'|'medium'|'fast', slower }  (README "Easier controls")
 * @param {object} [o.meta]         the game's `meta` export (controls drive the touch buttons and legend; holds: keys a game holds)
 * @param {function} [o.onError]    called with an Error when a game callback throws
 * @param {function} [o.persist]    called with { key: value } when the player changes an easier-controls setting
 *                                  (default: saveA11y into localStorage)
 * @param {boolean} [o.menuKey=true] G opens the pause menu. The Quest Runner passes false (its own G menu is on top).
 * @param {string} [o.ui]           The lean game screen (docs/design/11) is the DEFAULT: the top bar is title + level dots +
 *                                  ONE G MENU button; on-screen keys and pause live in the menu; stage25d reads kit.ui and
 *                                  puts the key bar under the play area. 'classic' (?ui=classic, or settings.ui) opts out
 *                                  to the old screen (icon buttons, left rail, counter chips). Anything else: lean.
 * @param {function} [o.onExit]     lean menu only: adds "Close the quest" (the host passes it when it can close the game).
 */
export function createKit({ root, quest = null, mode = 'play', settings = {}, meta = null, onError = null, persist = null, menuKey = true, music = true, ui = null, onExit = null } = {}) {
  if (!root || root.nodeType !== 1) throw new TypeError('createKit: `root` must be an element');
  const doc = root.ownerDocument;
  const win = doc.defaultView || window;

  const pathway = (quest && quest.pathway) || (meta && meta.pathway) || 'start';
  const district = DISTRICT[pathway] || DISTRICT.start;
  const palette = Object.freeze({ ...PALETTE, accent: district.a, accent2: district.b });
  const controls = (meta && Array.isArray(meta.controls) ? meta.controls : []).filter((n) => KEY_NAMES.includes(n));
  const controlWords = (quest && quest.play && quest.play.controls) || null;   // { left: 'roll left', … }
  const speed = clamp(Number(settings.speed) || 1, 0.25, 8);                    // test/bot fast-forward
  const mqMotion = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
  // The live settings: a frozen snapshot, replaced (never mutated) when an easier-controls setting changes.
  const withScale = (s) => Object.freeze({ ...s, timeScale: s.slower ? SLOWER_SCALE : 1 });
  let liveSettings = withScale({ ...settings, ...normalizeA11y(settings) });
  const osReduced = () => !!(mqMotion && mqMotion.matches);
  let reducedMotion = liveSettings.motion === 'reduced' || osReduced();
  const timeScale = () => liveSettings.timeScale;

  let destroyed = false;
  let lowPower = false;          // set when frames are slow: effects thin themselves out
  const disposers = [];          // everything to undo in destroy()
  const errors = [];

  function fail(err, where) {
    const e = err instanceof Error ? err : new Error(String(err));
    errors.push(e);
    console.error(`[kit] error in ${where}:`, e);
    if (typeof onError === 'function') { try { onError(e, where); } catch (_) { /* host is broken too */ } }
  }

  function listen(target, type, fn, opts) {
    if (!target || !target.addEventListener) return;
    target.addEventListener(type, fn, opts);
    disposers.push(() => target.removeEventListener(type, fn, opts));
  }

  // ───────────── DOM skeleton ─────────────
  // .mmk (column)
  //   .mmk-hud    top bar: title · level pips · score · stars · buttons   (never covers the canvas)
  //   .mmk-body   everything below the bar; a click/tap here is the "click" key
  //     .mmk-play     ← the game's root. kit.stage() letterboxes a canvas into it
  //     .mmk-toast    hud.message()      (top-centre, over the canvas, brief)
  //     .mmk-caption  hud.caption()      (bottom-centre, over the canvas, only while shown)
  //     .mmk-hintbox  hint ladder bubble (top-right)
  //     .mmk-cards    intro / level / finish cards
  //     .mmk-veil     pause screen
  //   .mmk-touch  on-screen keys (only on touch devices or when switched on)

  root.textContent = '';
  const lean = (ui || settings.ui) !== 'classic';   // lean is the default; 'classic' opts out (docs/design/11)
  const elKit = el('div', 'mmk mm');
  elKit.dataset.pathway = pathway;
  elKit.dataset.mode = mode;
  if (lean) elKit.dataset.ui = 'lean';
  elKit.tabIndex = -1;
  if (reducedMotion) elKit.dataset.motion = 'reduced';

  const elHud = el('header', 'mmk-hud');
  const elTitle = el('div', 'mmk-hud__title', (quest && quest.title) || (meta && meta.title) || '');
  const elLevel = el('div', 'mmk-hud__level'); elLevel.hidden = true;
  const elGrow = el('div', 'mmk-hud__grow');
  const elScore = el('div', 'mmk-hud__score'); elScore.hidden = true;
  const elStars = el('div', 'mmk-hud__stars stars'); elStars.hidden = true;
  const elBtns = el('div', 'mmk-hud__btns');
  elHud.append(elTitle, elLevel, elGrow, elScore, elStars, elBtns);

  function hudButton(cls, label, html) {
    const b = el('button', 'mmk-iconbtn ' + cls);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.title = label;
    b.innerHTML = html;
    elBtns.appendChild(b);
    return b;
  }
  const btnHint = hudButton('mmk-iconbtn--hint', 'Hint', '<span aria-hidden="true">?</span>'); btnHint.hidden = true;
  const btnKeys = hudButton('mmk-iconbtn--keys', 'On-screen keys', ICON.keys);
  const btnSound = hudButton('mmk-iconbtn--sound', 'Sound', ICON.sound);
  const btnPause = hudButton('mmk-iconbtn--pause', 'Pause', ICON.pause);
  // Lean (docs/design/11): one MENU button in the top bar. Hint, keys, sound and pause are inside the menu (or the F key).
  const btnMenu = el('button', 'mmk-menubtn');
  btnMenu.type = 'button';
  btnMenu.setAttribute('aria-label', 'Menu (G)');
  btnMenu.innerHTML = '<kbd class="keycap" aria-hidden="true">G</kbd><span>MENU</span>';
  btnMenu.hidden = true;
  elBtns.appendChild(btnMenu);
  if (lean) { btnHint.hidden = true; btnKeys.hidden = true; btnPause.hidden = true; btnMenu.hidden = !menuKey; }   // the sound button stays in lean: owner, Dec 4: "a mute button should always be available"

  const elBody = el('div', 'mmk-body');
  const elPlay = el('div', 'mmk-play');
  const elToast = el('div', 'mmk-toast'); elToast.setAttribute('role', 'status'); elToast.setAttribute('aria-live', 'polite');
  const elCaption = el('div', 'mmk-caption'); elCaption.setAttribute('aria-live', 'polite');
  const elHintBox = el('div', 'mmk-hintbox'); elHintBox.hidden = true; elHintBox.setAttribute('data-keys-ignore', ''); elHintBox.setAttribute('role', 'status');
  const elCards = el('div', 'mmk-cards'); elCards.hidden = true;
  const elVeil = el('div', 'mmk-veil'); elVeil.hidden = true;
  const elSr = el('div', 'sr-only'); elSr.setAttribute('aria-live', 'polite');
  elBody.append(elPlay, elToast, elCaption, elHintBox, elCards, elVeil, elSr);

  const elTouch = el('div', 'mmk-touch'); elTouch.hidden = true;
  elKit.append(elHud, elBody, elTouch);
  root.appendChild(elKit);
  disposers.push(() => elKit.remove());

  // ───────────── input + sound ─────────────

  const rawKeys = createKeys(win, { clickTarget: elBody });
  disposers.push(() => rawKeys.destroy());

  // kit.keys is shared/keys.js plus the easier controls. Every game listener goes through this layer, which
  // turns the PHYSICAL key stream into the one the game hears:
  //   - Tap to latch: a key the game holds (meta.holds, or a stage25d rail button with hold: true) toggles on
  //     each tap: tap = held down, tap again = let go. A timed press(name, ms) of it does tap, wait, tap.
  //   - One switch: SPACE or CLICK picks the lit rail button (see `scan` below); a held button latches.
  // With both settings off it passes every event straight through, in the same order shared/keys.js gives them.
  const L = { down: Object.create(null), up: Object.create(null), any: new Set() };
  for (const n of KEY_NAMES) { L.down[n] = new Set(); L.up[n] = new Set(); }
  const virt = Object.create(null);          // name → true while the game hears it down
  const latched = new Set();                 // names held down by a latch (tap to latch, or a one-switch hold)
  const passUp = Object.create(null);        // physical name → the name its "up" releases ('' = swallow it)
  const direct = Object.create(null);        // pressDirect(): this press skips the one-switch scanner
  const holdKeys = new Map();                // name → how many declarations (meta.holds, rail hold buttons)
  const latchBlockers = new Set();
  const latchListeners = new Set();
  const realTimers = new Set();
  let captureDepth = 0;
  for (const n of (meta && Array.isArray(meta.holds) ? meta.holds : [])) if (KEY_NAMES.includes(n)) holdKeys.set(n, 1);

  function keyCall(fn, a, b, c) {
    try { fn(a, b, c); } catch (err) { console.error('[keys] handler error', err); }
  }
  function realWait(ms) {
    return new Promise((resolve) => {
      if (destroyed) { resolve(); return; }
      const id = win.setTimeout(() => { realTimers.delete(id); resolve(); }, Math.max(0, ms));
      realTimers.add(id);
    });
  }
  disposers.push(() => { for (const id of realTimers) win.clearTimeout(id); realTimers.clear(); });

  function emit(name, type, evt) {
    const isDown = type === 'down';
    if (!!virt[name] === isDown) return;                 // never two downs (or two ups) in a row
    virt[name] = isDown;
    // Test hook (tools/test-game.mjs "bar truth"): sees each press BEFORE any game handler runs, so the key bar it
    // reads is the bar the player saw when they pressed. Never set in normal play.
    if (isDown && typeof win.__keyProbe === 'function') { try { win.__keyProbe(name); } catch (_) { /* a test's problem */ } }
    if (!isDown && latched.delete(name)) {
      notifyLatch(name, false);
      try { baseSfx.holdStop(name); } catch (_) { /* a hum started for this latched key lets go with it */ }
    }
    for (const fn of Array.from((isDown ? L.down : L.up)[name])) keyCall(fn, name, evt);
    for (const fn of Array.from(L.any)) keyCall(fn, name, type, evt);
  }
  function notifyLatch(name, on) {
    for (const fn of Array.from(latchListeners)) keyCall(fn, name, on);
  }
  function latchBlocked() {
    for (const fn of latchBlockers) { try { if (fn()) return true; } catch (_) { /* ignore a broken blocker */ } }
    return false;
  }
  const isHoldKey = (name) => (holdKeys.get(name) || 0) > 0;
  const latchApplies = (name) => !!liveSettings.latch && isHoldKey(name) && !latchBlocked();
  function toggleLatch(name, evt) {
    if (virt[name]) { if (latched.has(name)) baseSfx.play('latchOff'); emit(name, 'up', evt); return; }
    latched.add(name);
    emit(name, 'down', evt);
    if (latched.has(name)) {
      baseSfx.play('latchOn');                 // ka-chunk instead of the press note (docs §5.6)
      notifyLatch(name, true);
      hud.caption(`${KEY_LABELS[name] || name} stays down. Tap it again to let go.`, 2600);
    }
  }
  function unlatch(name) {
    for (const n of (name === undefined ? Array.from(latched) : [name])) if (latched.has(n)) emit(n, 'up');
  }

  function route(name, type, evt) {
    if (type === 'up') {
      if (name in passUp) { const v = passUp[name]; delete passUp[name]; if (v) emit(v, 'up', evt); return; }
      emit(name, 'up', evt);
      return;
    }
    const viaRail = !!direct[name];
    delete direct[name];
    if (!viaRail && (name === 'space' || name === 'click') && scanActive()) {
      const it = scanCurrent();
      if (it) {
        if (it.hold || latchApplies(it.key)) { passUp[name] = ''; toggleLatch(it.key, evt); }   // one switch cannot hold: holds latch
        else { passUp[name] = it.key; emit(it.key, 'down', evt); }
        scanPicked(it);
        return;
      }
    }
    if (latchApplies(name)) { passUp[name] = ''; toggleLatch(name, evt); return; }
    delete passUp[name];
    emit(name, 'down', evt);
  }
  rawKeys.any(route);

  function addTo(table, names, fn, where) {
    if (typeof fn !== 'function') throw new TypeError(`keys.${where}: handler must be a function`);
    const list = Array.isArray(names) ? names : [names];
    for (const n of list) { if (!KEY_NAMES.includes(n)) throw new TypeError(`keys.${where}: unknown key name "${n}"`); table[n].add(fn); }
    return () => { for (const n of list) table[n].delete(fn); };
  }

  const keys = {
    /** Call fn(name, event?) once when the key goes down. `name` may be one name or an array. Returns off(). */
    on(name, fn) { return addTo(L.down, name, fn, 'on'); },
    /** Call fn(name, event?) when the key is let go. Returns off(). */
    onUp(name, fn) { return addTo(L.up, name, fn, 'onUp'); },
    /** Call fn(name, type) for every key, type = 'down' | 'up'. Returns off(). */
    any(fn) {
      if (typeof fn !== 'function') throw new TypeError('keys.any: handler must be a function');
      L.any.add(fn);
      return () => L.any.delete(fn);
    },
    /** Is the key held right now (as the game hears it: a latched key is down)? False while a card owns the keys. */
    isDown(name) {
      if (!KEY_NAMES.includes(name)) throw new TypeError(`keys.isDown: unknown key name "${name}"`);
      return !!virt[name] && captureDepth === 0;
    },
    /**
     * Synthetic press: down now, up after holdMs (Infinity: until release(name)). For bots, tests, on-screen buttons.
     * With Tap to latch on, a timed press of a hold key is what a latching player does: tap, wait holdMs, tap again.
     */
    press(name, holdMs = 80) {
      if (!KEY_NAMES.includes(name)) throw new TypeError(`keys.press: unknown key name "${name}"`);
      if (destroyed) return Promise.resolve();
      if (holdMs < Infinity && latchApplies(name) && !scanActive()) {
        return (async () => {
          if (!virt[name]) await rawKeys.press(name, 40);
          await realWait(Math.max(0, holdMs - 40));
          if (latched.has(name) && !destroyed) await rawKeys.press(name, 40);
        })();
      }
      return rawKeys.press(name, holdMs);
    },
    /** Like press(), but never re-read by the one-switch scanner (the rail's own buttons use it). */
    pressDirect(name, holdMs = 80) {
      if (!KEY_NAMES.includes(name)) throw new TypeError(`keys.pressDirect: unknown key name "${name}"`);
      direct[name] = true;
      const p = rawKeys.press(name, holdMs);
      delete direct[name];
      return p;
    },
    /** Let go of a synthetic press early (no name: every synthetic press). A latched key stays latched: see unlatch(). */
    release(name) { return rawKeys.release(name); },
    /** Modal capture (cards, pause): only handler(name, type) hears keys until release(). Latches let go first. */
    capture(handler) {
      unlatch();
      const rel = rawKeys.capture(handler);
      captureDepth++;
      let done = false;
      return function release() { if (done) return; done = true; captureDepth--; rel(); };
    },
    /** Declare keys this game HOLDS (so Tap to latch toggles them). Returns off(). The rail's hold: true buttons call it. */
    holds(names) {
      const list = (Array.isArray(names) ? names : [names]).filter((n) => KEY_NAMES.includes(n));
      for (const n of list) holdKeys.set(n, (holdKeys.get(n) || 0) + 1);
      return () => { for (const n of list) { holdKeys.set(n, Math.max(0, (holdKeys.get(n) || 0) - 1)); if (!isHoldKey(n)) unlatch(n); } };
    },
    /** Names held down by a latch right now. */
    latched() { return Array.from(latched); },
    /** Let go of a latched key (no name: all of them), as if it was tapped again. */
    unlatch,
    /** fn(name, on) when a key latches or lets go. Returns off(). */
    onLatch(fn) { latchListeners.add(fn); return () => latchListeners.delete(fn); },
    /** While fn() is true, taps do not latch (a stage card is up: SPACE should just close it). Returns off(). */
    blockLatch(fn) { latchBlockers.add(fn); return () => latchBlockers.delete(fn); },
    /** The physical keys underneath (tests: kit.keys.raw.down() is what is really pressed). */
    raw: rawKeys,
    enable() { rawKeys.enable(); },
    disable() { unlatch(); rawKeys.disable(); },
    get enabled() { return rawKeys.enabled; },
    down() { return KEY_NAMES.filter((n) => virt[n]); },
    legend(el, controlsMap, o) { return rawKeys.legend(el, controlsMap, o); },
    touchButtons(el, names, o) { return rawKeys.touchButtons(el, names, o); },
    destroy() { rawKeys.destroy(); },
  };

  const baseSfx = createSfx({ volume: settings.volume === undefined ? 0.8 : settings.volume, muted: !!settings.muted });
  disposers.push(() => baseSfx.destroy());
  // The kit's sfx is the shared one, plus: say() also shows the words as a caption.
  const sfx = Object.create(baseSfx);
  sfx.say = (text, opts) => { hud.caption(String(text == null ? '' : text)); return baseSfx.say(text, opts); };

  // ───────────── the shared audio engine (docs/design/09): settings, music states, stingers, juice sounds ─────────────
  // One engine per tab (inside the Quest Runner it is the runner's, inside the world the world's). The sound button
  // and the pause menu's Sound rows change the SHARED settings (makeyworld.sound.v1), so "Mute all" mutes the tab.
  // ?muted (tests) still mutes only this game's facade, never the saved setting.
  const audio = baseSfx.engine || null;
  const isSilent = () => baseSfx.muted || !!(audio && audio.muted);
  function syncSoundButton() {
    const m = isSilent();
    btnSound.innerHTML = m ? ICON.muted : ICON.sound;
    btnSound.setAttribute('aria-pressed', m ? 'true' : 'false');
    btnSound.setAttribute('aria-label', m ? 'Sound is off' : 'Sound is on');
    btnSound.title = m ? 'Sound is off' : 'Sound is on';
  }
  syncSoundButton();
  function setMuted(m) {
    if (baseSfx.muted && !m) baseSfx.mute(false);
    if (audio) { try { audio.set({ muted: !!m }); } catch (err) { fail(err, 'sound settings'); } } else baseSfx.mute(!!m);
    syncSoundButton();
  }
  listen(btnSound, 'click', () => { setMuted(!isSilent()); if (!isSilent()) baseSfx.play('menuSelect'); refocus(); });
  if (audio && audio.onChange) disposers.push(audio.onChange(() => { if (!destroyed) { syncSoundButton(); if (menu.view === 'sound' && pauseReasons.has('user')) { const s = menu.sel; renderMenu(); menuSelect(s); } } }));

  // Music: the kit only sets the game state (game0 … game4 by level, docs §2.5); WHICH bed plays is the host's call
  // (play/host.js by quest pathway), or the Quest Runner's when the game runs inside it.
  const musicStates = music !== false && !!audio;
  let musicLevel = 'game0';
  function musicState(name) {
    musicLevel = name;
    if (!musicStates || destroyed) return;
    try { audio.music.setState(name); } catch (err) { fail(err, 'music state'); }
  }
  // Reading mode while a card with sentences (or the pause menu) is up. The engine refcounts; the kit holds at most
  // one count, for as long as any of its readers ('card', 'menu') wants it.
  const readers = new Set();
  let readingHeld = false;
  function readingMode(who, on) {
    if (on) readers.add(who); else readers.delete(who);
    const want = readers.size > 0 && !destroyed;
    if (!audio || want === readingHeld) return;
    readingHeld = want;
    try { audio.music.reading(want); } catch (err) { fail(err, 'reading mode'); }
  }
  disposers.push(() => { readers.clear(); readingMode('', false); });
  let firstCard = true, cardReaders = 0;
  // Star counts: one rising `count` tick per lit star, in time with the stars' stamp animation; the last of a full
  // set is a `star` ting. delayMs = when the first star lands, stepMs = the gap between stars.
  function starCount(n, max = 3, delayMs = 150, stepMs = 150) {
    const k = Math.max(0, Math.min(max, Math.round(Number(n) || 0)));
    if (!k || !audio || !audio.ctx) return;
    const t0 = audio.now + delayMs / 1000;
    starTicks(k, max, Array.from({ length: k }, (_, i) => t0 + (i * stepMs) / 1000));
  }
  function starTicks(k, max, times) {
    for (let i = 0; i < k && i < times.length; i++) {
      const o = { at: times[i], priority: 'high' };                // never dropped as "low priority" on a busy moment
      if (i === k - 1 && k === max) baseSfx.play('star', o);
      else baseSfx.play('count', { ...o, i: i + 2 });
    }
  }
  // The level-clear moment (docs §2.6, §5.3): the `levelClear` stinger first, then the star ticks on the music's
  // eighth-note grid AFTER the stinger's downbeat (its closing chord), the bloom fading in from that downbeat. All at
  // once they hit the voice cap (stinger + ticks + bloom: 38–91 voices dropped per game before). The stars' stamp
  // animation follows the same plan, so picture and sound still land together. One plan per card: cardSound() and
  // starBurst() (stage25d calls starBurst first) share it for a moment, whoever asks first makes it.
  const STAR_LAND_MS = 300;                    // the stamp animation (host.css mmk-stamp / stage25d s25-stamp) lands at its end
  let plan = null;
  function celebrationPlan() {
    const nowMs = win.performance.now();
    if (plan && nowMs - plan.made < 200) return plan;
    const p = { made: nowMs, sting: null, ticks: null, landMs: [330, 480, 630] };
    try {
      const st = audio && audio.ctx && audio.unlocked && !isSilent() ? audio.stingerTime('levelClear') : null;
      if (st) {
        const m = audio.music, grid = (x) => (m.running ? m.nextGrid(2, x) : x), now = audio.now;
        const ticks = [grid(st.down + 0.2)];
        for (let i = 1; i < 3; i++) ticks.push(grid(ticks[i - 1] + 0.13));
        p.sting = st; p.ticks = ticks;
        p.landMs = ticks.map((t) => Math.round((t - now) * 1000));
      }
    } catch (err) { fail(err, 'celebration'); }
    return (plan = p);
  }
  /**
   * The sound side of a card (kit cards and stage25d cards share it): returns close(key?) for when it goes.
   *   intro / the game's first card → `lessonStart` stinger · levelDone → `levelClear` stinger + bloom + star count ·
   *   finish → `levelClear` + star count · any other card → `cardOpen`, and reading mode while it is up.
   */
  function cardSound(kind, o = {}) {
    if (destroyed) return () => {};
    const celebrate = kind === 'levelDone' || kind === 'finish';
    const first = firstCard; firstCard = false;
    try {
      if (celebrate) {
        const p = celebrationPlan();
        baseSfx.stinger('levelClear', p.sting ? { bloom: true, at: p.sting.at } : { bloom: true });
        const max = o.max || 3, k = Math.max(0, Math.min(max, Math.round(Number(o.stars) || 0)));
        if (o.stars != null && k && audio && audio.ctx) starTicks(k, max, p.ticks || p.landMs.map((ms) => audio.now + ms / 1000));
      } else if (kind === 'intro' || first) baseSfx.stinger('lessonStart');
      else baseSfx.play('cardOpen');
    } catch (err) { fail(err, 'card sound'); }
    // Each card is its own reader, let go 450 ms after it closes: a card that follows at once (or after stage25d's
    // short beat between cards) keeps the music down instead of letting it swell for a moment in between.
    const reader = 'card' + (++cardReaders);
    if (!celebrate) readingMode(reader, true);
    let done = false;
    return (key) => {
      if (done) return; done = true;
      if (!celebrate) win.setTimeout(() => readingMode(reader, false), 450);
      if (key !== null && !destroyed) baseSfx.play('cardClose');
    };
  }
  /**
   * Star burst (docs §4 "Star earned"): six small square sparks fly off each lit star as it stamps down, in time with
   * starCount(). At most 18 sparks, CSS only, gone in half a second; none with less motion (the stamp stays a colour).
   */
  function starBurst(node, { sel = '.star.is-on, .on', delayMs, stepMs = 150 } = {}) {
    if (!node) return;
    // Explicit timing (delayMs) keeps the old fixed schedule; otherwise the stars land on the celebration plan.
    const land = delayMs != null ? [0, 1, 2].map((i) => delayMs + i * stepMs) : celebrationPlan().landMs;
    Array.from(node.querySelectorAll(sel)).slice(0, 3).forEach((st, i) => {
      st.style.animationDelay = `${Math.max(0, land[i] - STAR_LAND_MS) / 1000}s`;   // the stamp lands with its tick
      if (reducedMotion) return;
      const b = doc.createElement('span');
      b.className = 'mmk-sparks';
      b.setAttribute('aria-hidden', 'true');
      b.style.setProperty('--d', `${land[i] / 1000}s`);
      for (let k = 0; k < 6; k++) { const p = doc.createElement('i'); p.style.setProperty('--a', `${k * 60 + (i % 2) * 30}deg`); b.appendChild(p); }
      st.classList.add('has-sparks');
      st.appendChild(b);
    });
  }
  /** A pad press: the key's note of the world tune (bank `press`), unless the key is latched (latchOn played). */
  function pressSound(key, o) {
    if (destroyed || latched.has(key)) return;
    baseSfx.press(key, o);
  }
  musicState('game0');                         // toy-first free play until the game shows its level pips

  // Touch buttons: one big button per declared control.
  let touchOn = false;
  if (controls.length) keys.touchButtons(elTouch, controls);
  else btnKeys.hidden = true;
  function setTouch(on) {
    touchOn = !!on && controls.length > 0;
    elTouch.hidden = !touchOn;
    btnKeys.setAttribute('aria-pressed', touchOn ? 'true' : 'false');
  }
  const coarse = win.matchMedia ? win.matchMedia('(pointer: coarse)').matches : false;
  setTouch(settings.touch === true || (settings.touch !== false && coarse));
  listen(btnKeys, 'click', () => { setTouch(!touchOn); refocus(); });
  // A touchscreen laptop reports a fine pointer; show the buttons the first time a finger lands.
  if (settings.touch !== false) {
    const firstTouch = (evt) => {
      if (evt.pointerType !== 'touch') return;
      win.removeEventListener('pointerdown', firstTouch, true);
      if (!touchOn) setTouch(true);
    };
    listen(win, 'pointerdown', firstTouch, true);
  }

  // Keyboard focus must live in the game (inside an iframe especially), or the keys go nowhere.
  function refocus() {
    try { if (doc.activeElement && doc.activeElement !== elKit && doc.activeElement.blur && elKit.contains(doc.activeElement)) doc.activeElement.blur(); } catch (_) { /* ignore */ }
    try { win.focus(); elKit.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
  }
  listen(elBody, 'pointerdown', () => { if (doc.activeElement !== elKit) refocus(); });

  // ───────────── the game clock: timers and tweens ─────────────

  let clockT = 0;                 // seconds of game time
  const pauseReasons = new Set();
  let pauseRelease = null;        // keys.capture release while paused
  const pauseListeners = new Set();
  const timers = [];              // { at, fn, every, dead }
  const tweens = [];              // { obj, keys, from, to, dur, t, ease, done, dead }

  function stepClock(dt) {
    clockT += dt;
    scanTick(dt);
    for (let i = 0; i < timers.length; i++) {
      const tm = timers[i];
      if (tm.dead || tm.at > clockT) continue;
      if (tm.every > 0) tm.at += tm.every; else tm.dead = true;
      try { tm.fn(); } catch (err) { tm.dead = true; fail(err, 'a timer'); }
    }
    for (let i = timers.length - 1; i >= 0; i--) if (timers[i].dead) timers.splice(i, 1);

    for (let i = 0; i < tweens.length; i++) {
      const tw = tweens[i];
      if (tw.dead) continue;
      tw.t += dt;
      const k = tw.dur <= 0 ? 1 : clamp(tw.t / tw.dur, 0, 1);
      const e = tw.ease(k);
      for (let j = 0; j < tw.keys.length; j++) { const key = tw.keys[j]; tw.obj[key] = lerp(tw.from[key], tw.to[key], e); }
      if (k >= 1) { tw.dead = true; tw.done(true); }
    }
    for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].dead) tweens.splice(i, 1);
  }

  /**
   * Animate number properties: await tween(skater, { x: 300, y: 80 }, 400, 'out').
   * ease: 'linear' | 'in' | 'out' | 'inOut' | 'back' | 'bounce' | 'elastic' | (t) => t.
   * Returns a Promise (resolves true at the end, false if cancelled) with .cancel() and .finish().
   * A newer tween on the same property takes over from an older one.
   */
  function tween(obj, props, ms = 300, ease = 'out') {
    const names = Object.keys(props || {});
    const fn = typeof ease === 'function' ? ease : (EASE[ease] || EASE.out);
    for (const other of tweens) {
      if (other.dead || other.obj !== obj) continue;
      other.keys = other.keys.filter((k) => !names.includes(k));
    }
    const from = {};
    for (const k of names) from[k] = Number(obj[k]) || 0;
    let tw = null;
    const p = new Promise((resolve) => {
      tw = { obj, keys: names, from, to: props, dur: Math.max(0, ms) / 1000, t: 0, ease: fn, done: resolve, dead: false };
    });
    if (tw.dur <= 0 || destroyed) {
      for (const k of names) obj[k] = props[k];
      tw.dead = true; tw.done(true);
    } else {
      tweens.push(tw);
    }
    p.cancel = () => { if (!tw.dead) { tw.dead = true; tw.done(false); } };
    p.finish = () => { if (!tw.dead) { for (const k of tw.keys) obj[k] = props[k]; tw.dead = true; tw.done(true); } };
    return p;
  }

  /**
   * Wait on the game clock: await after(600), or after(600, fn). Returns a Promise with .cancel().
   * Unlike setTimeout it stops while the game is paused or hidden.
   * With "Slower" on, the wait is ms × kit.settings.timeScale (1.5): scripted pauses and auto-advances wait longer.
   * (tween and every are never stretched: animations and beat loops keep their speed.)
   */
  function after(ms, fn) {
    let tm = null;
    const p = new Promise((resolve) => {
      tm = { at: clockT + (Math.max(0, ms) * timeScale()) / 1000, every: 0, dead: false, fn: () => { if (typeof fn === 'function') fn(); resolve(true); } };
      tm.cancelResolve = resolve;
    });
    if (!destroyed) timers.push(tm);
    p.cancel = () => { if (!tm.dead) { tm.dead = true; tm.cancelResolve(false); } };
    return p;
  }

  /** Like after(), but never stretched by Slower: use it to land on a kit.time moment (a beat, a deadline). */
  function afterExact(ms, fn) { return after((Math.max(0, ms)) / timeScale(), fn); }

  /** Call fn every ms of game time. Returns stop(). */
  function every(ms, fn) {
    const step = Math.max(16, ms) / 1000;
    const tm = { at: clockT + step, every: step, dead: false, fn };
    if (!destroyed) timers.push(tm);
    return () => { tm.dead = true; };
  }

  // ───────────── the frame loop + stages ─────────────

  const stages = [];
  let raf = 0;
  let lastNow = 0;
  let ema = 16.7, samples = 0, lowDpr = false;
  let curScale = 1;               // device pixels per logical pixel of the stage being drawn (for shadows)

  function frame(now) {
    raf = win.requestAnimationFrame(frame);
    const rawMs = lastNow ? now - lastNow : 16.7;
    lastNow = now;

    // Watch real frame times. If the machine is struggling, give up sharpness before smoothness.
    if (rawMs < 200 && stages.length) {
      ema = ema * 0.95 + rawMs * 0.05;
      if (++samples >= 90) {
        samples = 0;
        if (ema > 30) {
          lowPower = true;
          if (!lowDpr && stages.some((s) => s.dpr > 1.01)) { lowDpr = true; ema = 16.7; for (const s of stages) s.layout(); }
        }
      }
    }

    if (pauseReasons.size) {
      // Paused: time stands still, but a resize must still repaint or the canvas would go blank.
      for (const s of stages) if (s.dirty) s.render(0, clockT);
      return;
    }
    const total = (Math.min(rawMs, 50) / 1000) * speed;
    const steps = Math.max(1, Math.round(speed));
    for (let i = 0; i < steps; i++) {
      const dt = total / steps;
      stepClock(dt);
      for (let j = 0; j < stages.length; j++) stages[j].render(dt, clockT);
    }
  }
  raf = win.requestAnimationFrame(frame);
  disposers.push(() => win.cancelAnimationFrame(raf));
  // Coming back from a hidden tab: do not count the time away as one giant frame.
  listen(doc, 'visibilitychange', () => { lastNow = 0; });

  /**
   * Make the game canvas. It keeps a fixed LOGICAL size (w × h) and is letterboxed into `rootEl`,
   * so you always draw in 0..W × 0..H no matter how big the window is.
   *   const st = kit.stage(root, { w: 960, h: 540, bg: kit.palette.void });
   *   st.onFrame((dt, t) => { st.ctx2d.fillRect(…) });    // dt, t in seconds of game time
   * bg: a color, null (transparent) or a function (ctx, W, H, t) that paints the background.
   * Returns { canvas, ctx2d, W, H, onFrame(fn) → off, toStage(evt) → {x, y, inside}, scale, dpr, destroy() }.
   */
  function stage(rootEl = elPlay, { w = 960, h = 540, bg = PALETTE.void, maxPixelRatio = 1.5, label = '' } = {}) {
    if (rootEl && rootEl.nodeType !== 1) throw new TypeError('kit.stage: first argument must be an element (use the root your mount() was given)');
    const wrap = el('div', 'mmk-stage');
    const canvas = el('canvas', 'mmk-canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label || (meta && meta.title) || 'Game');
    wrap.appendChild(canvas);
    rootEl.appendChild(wrap);
    const ctx2d = canvas.getContext('2d', { alpha: bg === null });
    const fns = [];
    let alive = true;

    const st = {
      canvas, ctx2d, W: w, H: h,
      scale: 1,          // device pixels per logical pixel
      dpr: 1,
      dirty: true,
      get lowPower() { return lowPower; },

      /** Run fn(dt, t) every frame, after the background is painted. Returns off(). */
      onFrame(fn) {
        if (typeof fn !== 'function') throw new TypeError('stage.onFrame: needs a function');
        const rec = { fn, dead: false };
        fns.push(rec);
        return () => { rec.dead = true; };
      },

      /** Map a mouse / pointer / touch event to stage coordinates. inside = false in the letterbox bars. */
      toStage(evt) {
        const p = (evt && evt.touches && evt.touches[0]) || (evt && evt.changedTouches && evt.changedTouches[0]) || evt || {};
        const r = canvas.getBoundingClientRect();
        const x = r.width ? ((p.clientX - r.left) / r.width) * w : 0;
        const y = r.height ? ((p.clientY - r.top) / r.height) * h : 0;
        return { x, y, inside: x >= 0 && y >= 0 && x <= w && y <= h };
      },

      layout() {
        if (!alive) return;
        const cw = rootEl.clientWidth, ch = rootEl.clientHeight;
        if (cw < 2 || ch < 2) return;                      // not on screen yet
        const s = Math.min(cw / w, ch / h);
        const cssW = Math.max(1, Math.floor(w * s)), cssH = Math.max(1, Math.floor(h * s));
        let pr = Math.min(win.devicePixelRatio || 1, lowDpr ? 1 : maxPixelRatio);
        const MAX_PIXELS = 2.8e6;                          // huge canvases are the #1 Chromebook frame killer
        if (cssW * cssH * pr * pr > MAX_PIXELS) pr = Math.max(0.75, Math.sqrt(MAX_PIXELS / (cssW * cssH)));
        const bw = Math.max(1, Math.round(cssW * pr)), bh = Math.max(1, Math.round(cssH * pr));
        if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
        canvas.style.width = cssW + 'px';
        canvas.style.height = cssH + 'px';
        st.scale = bw / w;
        st.dpr = pr;
        st.dirty = true;
      },

      render(dt, t) {
        if (!alive || canvas.width < 2) return;
        st.dirty = false;
        curScale = st.scale;
        ctx2d.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
        if (typeof bg === 'function') {
          ctx2d.save();
          try { bg(ctx2d, w, h, t); } catch (err) { bg = PALETTE.void; fail(err, 'the stage background'); }
          ctx2d.restore();
        } else if (bg) {
          ctx2d.fillStyle = bg; ctx2d.fillRect(0, 0, w, h);
        } else {
          ctx2d.clearRect(0, 0, w, h);
        }
        for (let i = 0; i < fns.length; i++) {
          const rec = fns[i];
          if (rec.dead) continue;
          ctx2d.save();
          try { rec.fn(dt, t); } catch (err) { rec.dead = true; fail(err, 'onFrame'); }
          ctx2d.restore();
        }
        for (let i = fns.length - 1; i >= 0; i--) if (fns[i].dead) fns.splice(i, 1);
        if (stages[stages.length - 1] === st) drawFx(ctx2d, dt);   // confetti and pop text ride on top
        curScale = 1;
      },

      destroy() {
        if (!alive) return;
        alive = false;
        fns.length = 0;
        if (ro) ro.disconnect();
        win.removeEventListener('resize', st.layout);
        const i = stages.indexOf(st);
        if (i >= 0) stages.splice(i, 1);
        wrap.remove();
      },
    };

    const ro = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(() => st.layout()) : null;
    if (ro) ro.observe(rootEl);
    win.addEventListener('resize', st.layout);
    st.layout();
    stages.push(st);
    return st;
  }
  disposers.push(() => { for (const s of stages.slice()) s.destroy(); });

  // ───────────── pause ─────────────

  function setPaused(reason, on) {
    const was = pauseReasons.size > 0;
    if (on) pauseReasons.add(reason); else pauseReasons.delete(reason);
    const now = pauseReasons.size > 0;
    if (now === was) { syncVeil(); return; }
    if (now) {
      // While paused by the player, the pause screen is a small menu: arrows move, SPACE / CLICK picks, G closes.
      // "Keep going" is highlighted first, so SPACE still means "keep going".
      pauseRelease = keys.capture((name, type) => {
        if (type !== 'down' || !pauseReasons.has('user')) return;
        if (name === 'g') { setPaused('user', false); return; }
        const cur = menu.view === 'sound' ? menuItems()[menu.sel] : null;
        if (cur && cur.srow && cur.srow.values[0] !== false && (name === 'left' || name === 'right')) { changeSound(cur.srow, name === 'right' ? 1 : -1, false); return; }
        if (name === 'up' || name === 'left' || name === 'w' || name === 'a') menuMove(-1);
        else if (name === 'down' || name === 'right' || name === 's' || name === 'd') menuMove(1);
        else if (name === 'space' || name === 'click') menuPick(menu.sel);
      });
      baseSfx.stopSpeech();
      scanMark(null);                          // the scan light sleeps while paused
    } else if (pauseRelease) {
      pauseRelease(); pauseRelease = null;
      lastNow = 0;
      menu.view = 'main'; menu.sel = 0;
    }
    syncVeil();
    for (const fn of Array.from(pauseListeners)) { try { fn(now); } catch (err) { fail(err, 'onPause'); } }
  }
  function syncVeil() {
    const user = pauseReasons.has('user');
    readingMode('menu', user);                 // the pause menu is a card to read (docs §2.1: the G menu)
    const was = !elVeil.hidden;
    elVeil.hidden = !user;
    btnPause.setAttribute('aria-pressed', user ? 'true' : 'false');
    btnMenu.setAttribute('aria-pressed', user ? 'true' : 'false');
    if (user && (!was || !elVeil.firstChild)) renderMenu();
    if (!user) elVeil.textContent = '';
  }
  listen(btnPause, 'click', () => { setPaused('user', !pauseReasons.has('user')); refocus(); });
  listen(btnMenu, 'click', () => { setPaused('user', !pauseReasons.has('user')); refocus(); });

  // ───────────── the pause menu: Keep going · Easier controls ─────────────

  const menu = { view: 'main', sel: 0, btns: [] };
  function menuItems() {
    if (menu.view === 'main') {
      return [
        { label: 'Keep playing', primary: true, run: () => setPaused('user', false) },   // the ONE main button (docs/design/12)
        { label: 'Easier controls', run: () => { menu.view = 'easy'; menu.sel = 0; renderMenu(); } },
      ].concat(audio ? [{ label: 'Sound', run: () => { menu.view = 'sound'; menu.sel = 0; renderMenu(); } }] : [])
        // Lean: what the top-bar icons did lives here (docs/design/11): the on-screen keys, closing. Sound on/off is the
        // mute button in the top bar and "Mute all" under Sound: a third switch here was cut (docs/design/12).
        .concat(lean && controls.length ? [{ label: `Keys on screen: ${touchOn ? 'ON' : 'OFF'}`, run: () => { setTouch(!touchOn); const s = menu.sel; renderMenu(); menuSelect(s); } }] : [])
        .concat(lean && typeof onExit === 'function' ? [{ label: 'Close the quest', run: () => { setPaused('user', false); try { onExit(); } catch (err) { fail(err, 'onExit'); } } }] : []);
    }
    if (menu.view === 'sound') {
      // The shared Sound rows (docs §5.5): SPACE steps a slider up (10 wraps to 0) or flips a switch; ← → step a slider.
      return SOUND_ROWS.map((srow) => ({ srow, run: () => changeSound(srow, 1, true) }))
        .concat([{ label: 'Done', run: () => { menu.view = 'main'; menu.sel = 2; renderMenu(); } }]);
    }
    return A11Y_ROWS.map((row) => ({ row, run: () => cycleSetting(row.key) }))
      .concat([{ label: 'Done', run: () => { menu.view = 'main'; menu.sel = 1; renderMenu(); } }]);
  }
  function rowValue(key) { return key === 'motion' ? (reducedMotion ? 'reduced' : 'full') : liveSettings[key]; }
  function renderMenu() {
    const items = menuItems();
    menu.sel = clamp(menu.sel, 0, items.length - 1);
    elVeil.textContent = '';
    const sub = menu.view === 'easy' ? 'Easier controls' : menu.view === 'sound' ? 'Sound' : '';
    const box = el('div', 'mmk-veil__box mmk-menu' + (sub ? ' mmk-menu--easy' : ''));
    box.setAttribute('data-keys-ignore', '');
    box.setAttribute('role', 'dialog');
    const top = lean ? 'Menu' : 'Paused';
    box.setAttribute('aria-label', sub || top);
    if (sub) box.appendChild(el('div', 'mmk-menu__kicker', top.toUpperCase()));
    box.appendChild(el('div', 'mmk-veil__title', sub || top));
    const list = el('div', 'mmk-menu__list');
    list.setAttribute('role', 'menu');
    menu.btns = items.map((it, i) => {
      const b = el('button', 'mmk-menu__item');
      b.type = 'button';
      if (it.row) {
        const v = rowValue(it.row.key);
        const word = a11yWord(it.row.key, v);
        const forced = it.row.key === 'motion' && osReduced();
        b.classList.add('mmk-menu__item--set');
        b.setAttribute('role', 'menuitem');
        b.setAttribute('aria-label', `${it.row.label}: ${word}${forced ? ', set by this computer' : ''}. ${it.row.help}`);
        const val = el('span', 'mmk-menu__val' + (word === 'OFF' ? '' : ' is-on'), word);
        const head = el('span', 'mmk-menu__row');
        head.append(el('span', 'mmk-menu__label', it.row.label), val);
        b.append(head, el('span', 'mmk-menu__help', forced ? 'This computer asks for less motion.' : it.row.help));
      } else if (it.srow) {
        const word = soundWord(it.srow, audio ? audio.settings[it.srow.key] : 0);
        b.classList.add('mmk-menu__item--set');
        b.setAttribute('role', 'menuitem');
        b.setAttribute('aria-label', `${it.srow.label}: ${word}. ${it.srow.help}`);
        const head = el('span', 'mmk-menu__row');
        head.append(el('span', 'mmk-menu__label', it.srow.label), el('span', 'mmk-menu__val' + (word === 'OFF' || word === '0' ? '' : ' is-on'), word));
        b.append(head, el('span', 'mmk-menu__help', it.srow.help));
      } else {
        b.setAttribute('role', 'menuitem');
        b.textContent = it.label;
        if (it.primary) { b.classList.add('mmk-menu__item--go'); b.setAttribute('aria-label', it.label); b.prepend(el('span', 'mmk-menu__play', '▶ ')); }
      }
      b.addEventListener('click', () => { menu.sel = i; menuPick(i); refocus(); });
      b.addEventListener('pointerenter', () => menuSelect(i));
      list.appendChild(b);
      return b;
    });
    box.appendChild(list);
    const p = el('div', 'mmk-prompt mmk-menu__keys');
    p.append(el('kbd', 'keycap', '↑'), el('kbd', 'keycap', '↓'), ' choose', el('i', 'mmk-menu__dot', '·'), ...(menu.view === 'sound' ? [el('kbd', 'keycap', '←'), el('kbd', 'keycap', '→'), ' change', el('i', 'mmk-menu__dot', '·')] : []), el('kbd', 'keycap keycap--wide', KEY_LABELS.space), ' pick', el('i', 'mmk-menu__dot', '·'), el('kbd', 'keycap', 'G'), ' close');
    box.appendChild(p);
    elVeil.appendChild(box);
    menuSelect(menu.sel);
  }
  function menuSelect(i) {
    menu.sel = i;
    menu.btns.forEach((b, k) => { b.classList.toggle('is-sel', k === i); b.setAttribute('aria-current', k === i ? 'true' : 'false'); });
    const b = menu.btns[i];
    if (b) elSr.textContent = b.getAttribute('aria-label') || b.textContent;
  }
  function menuMove(d) {
    const n = menu.btns.length;
    if (!n) return;
    menuSelect((menu.sel + d + n) % n);
    baseSfx.play('menuMove', { i: menu.sel });
  }
  function menuPick(i) {
    const it = menuItems()[i];
    if (it) it.run();
  }
  /** Change one shared Sound row by dir (wrap: SPACE cycles). Plays the row's own preview, after the change. */
  function changeSound(srow, dir, wrap) {
    if (!audio) return;
    const v = nextSoundValue(srow, audio.settings[srow.key], dir, wrap);
    try { audio.set({ [srow.key]: v }); } catch (err) { fail(err, 'sound settings'); }
    syncSoundButton();
    if (!audio.muted) baseSfx.play(srow.preview || 'menuSelect', srow.preview === 'press' ? { key: 'up' } : undefined);
    const sel = menu.sel;
    renderMenu();
    menuSelect(sel);
  }
  function cycleSetting(key) {
    const v = key === 'motion' ? (reducedMotion ? 'full' : 'reduced') : nextA11yValue(key, liveSettings[key]);
    setSetting(key, v);
    baseSfx.play('menuSelect');
    const sel = menu.sel;
    renderMenu();
    menuSelect(sel);
  }

  // ───────────── easier controls: change a setting live ─────────────

  const settingsListeners = new Set();
  function setSetting(key, value, { persist: save = true } = {}) {
    if (!A11Y_ROWS.some((r) => r.key === key)) throw new TypeError(`kit.setSetting: unknown setting "${key}"`);
    const clean = normalizeA11y({ ...liveSettings, [key]: value })[key];
    if (liveSettings[key] === clean && key !== 'motion') return clean;
    liveSettings = withScale({ ...liveSettings, [key]: clean });
    if (key === 'latch' && !clean) unlatch();
    if (key === 'oneSwitch') {
      scanState.idx = 0; scanState.acc = 0;
      if (!clean) { scanMark(null); unlatch(); }
      else if (!scanState.provider && controls.length && !touchOn) { setTouch(true); touchByScan = true; }   // the touch row is the scan rail
    }
    if (key === 'motion') syncMotion();
    if (save) {
      try { (typeof persist === 'function' ? persist : saveA11y)({ [key]: clean }); } catch (err) { console.warn('[kit] could not save a setting', err); }
    }
    for (const fn of Array.from(settingsListeners)) { try { fn(liveSettings, key); } catch (err) { fail(err, 'onSettings'); } }
    return clean;
  }
  function syncMotion() {
    reducedMotion = liveSettings.motion === 'reduced' || osReduced();
    if (reducedMotion) elKit.dataset.motion = 'reduced'; else delete elKit.dataset.motion;
  }
  if (mqMotion && mqMotion.addEventListener) {
    const onOs = () => { syncMotion(); for (const fn of Array.from(settingsListeners)) { try { fn(liveSettings, 'motion'); } catch (err) { fail(err, 'onSettings'); } } };
    listen(mqMotion, 'change', onOs);
  }
  if (menuKey) keys.on('g', () => { if (!cardNow) setPaused('user', true); });

  // ───────────── one switch: the scanner ─────────────
  // With oneSwitch on, the actions light up one at a time (every SCAN_MS[speed] of game time) and SPACE or CLICK
  // picks the lit one. The stage25d rail registers its buttons with scan.use(); without a rail, the kit's touch
  // buttons are the rail. A held action (hold: true) latches: pick it to press it, pick it again to let go (the
  // light waits on it meanwhile). While a card is up the scanner sleeps, so SPACE just closes the card.

  const scanState = { provider: null, idx: 0, acc: 0, el: null, key: null };
  let touchByScan = false;          // the touch row was switched on only to be the scan rail
  if (liveSettings.oneSwitch && controls.length && !touchOn) { setTouch(true); touchByScan = true; }
  function scanItems() {
    const p = scanState.provider;
    let items;
    if (p) { try { items = p.items() || []; } catch (err) { fail(err, 'the scan rail'); items = []; } }
    else items = touchOn ? Array.from(elTouch.querySelectorAll('[data-key]')).map((b) => ({ key: b.dataset.key, el: b })) : [];
    return items.filter((it) => it && KEY_NAMES.includes(it.key) && !(it.el && (it.el.hidden || it.el.classList.contains('is-off'))))
      .map((it) => ({ ...it, hold: !!it.hold || isHoldKey(it.key) }));
  }
  function scanActive() {
    if (!liveSettings.oneSwitch || destroyed || pauseReasons.size || cardNow) return false;
    const p = scanState.provider;
    if (p && typeof p.active === 'function') { try { if (!p.active()) return false; } catch (_) { return false; } }
    return scanItems().length > 0;
  }
  function scanCurrent() {
    const items = scanItems();
    if (!items.length) return null;
    const keep = items.findIndex((it) => it.key === scanState.key);     // the list can change under us
    if (keep >= 0) scanState.idx = keep;
    return items[scanState.idx % items.length];
  }
  function scanMark(it) {
    const elNow = it ? it.el || null : null;
    if (scanState.el && scanState.el !== elNow) scanState.el.classList.remove('is-scan');
    if (elNow) elNow.classList.add('is-scan');
    scanState.el = elNow;
    scanState.key = it ? it.key : null;
  }
  function scanPicked(it) {
    scanState.acc = 0;
    const label = it.el ? (it.el.getAttribute('aria-label') || it.el.textContent) : (KEY_LABELS[it.key] || it.key);
    elSr.textContent = label;
  }
  function scanTick(dt) {
    if (!liveSettings.oneSwitch) { if (scanState.key) scanMark(null); return; }
    if (!scanActive()) { if (scanState.key) scanMark(null); return; }
    const items = scanItems();
    let cur = scanCurrent();
    if (cur && latched.has(cur.key)) { scanState.acc = 0; scanMark(cur); return; }   // wait on a held action
    if (scanState.key) {
      scanState.acc += dt * 1000;
      const every = SCAN_MS[liveSettings.oneSwitch] || SCAN_MS.medium;
      if (scanState.acc >= every && items.length > 1) {
        scanState.acc = 0;
        scanState.idx = (scanState.idx + 1) % items.length;
        cur = items[scanState.idx];
        baseSfx.play('menuMove', { i: scanState.idx });     // position is audible (docs §5.6)
      }
    }
    scanMark(cur);
  }
  disposers.push(() => scanMark(null));

  const scan = {
    /**
     * Give the scanner its rail: { items() → [{ key, el?, hold? }], active?() → false to sleep }. Returns off().
     * stage25d does this for its rail; a game with its own buttons can do it too.
     */
    use(provider) {
      scanState.provider = provider; scanState.idx = 0; scanState.acc = 0;
      if (touchByScan) { touchByScan = false; setTouch(false); }
      return () => { if (scanState.provider === provider) { scanMark(null); scanState.provider = null; } };
    },
    /** True while scanning is running (oneSwitch on, nothing paused, no card, a rail to scan). */
    get on() { return scanActive(); },
    /** The key name of the lit action, or null. */
    get current() { return scanActive() ? (scanCurrent() || {}).key || null : null; },
    /** The actions being scanned, in order. */
    items() { return scanItems().map((it) => it.key); },
    /**
     * Bot / test helper: do what a one-switch player does to press `name`: wait for its light, then press SPACE
     * (twice, holdMs apart, for a held action). Keys that are not on the rail are pressed directly.
     */
    async via(name, holdMs = 80) {
      if (!scanActive() || !scanItems().some((it) => it.key === name)) return keys.pressDirect(name, holdMs);
      const waitLit = async () => { while (!destroyed && scanActive() && (scanCurrent() || {}).key !== name) await after(16); };
      await waitLit();
      if (!scanActive()) return keys.pressDirect(name, holdMs);
      const it = scanCurrent();
      if (it && (it.hold || latchApplies(name))) {
        if (!virt[name]) await rawKeys.press('space', 40);
        if (holdMs < Infinity) {
          await realWait(Math.max(0, holdMs - 40));
          if (latched.has(name) && !destroyed) { await waitLit(); if (scanActive()) await rawKeys.press('space', 40); else unlatch(name); }
        }
        return undefined;
      }
      return rawKeys.press('space', holdMs);
    },
  };

  // ───────────── HUD ─────────────

  let toastTimer = 0, captionTimer = 0;
  // Sound captions from the engine (engine.onCaption: only stingers, speech and the learning sounds, rate-limited)
  // go on the same caption line, in brackets, unless the game's own caption is up (it wins for 1.5 s, or for as long
  // as a caption it pinned). say() already shows its words, so speech captions are skipped here.
  let capAuto = false, capManual = { at: -1e9, sticky: false };
  function soundCaption(text, name, info) {
    if (destroyed || !text || (info && info.kind === 'speech')) return;
    const busy = elCaption.classList.contains('is-on') && (capManual.sticky || win.performance.now() - capManual.at < 1500);
    if (busy) return;
    capAuto = true;
    try { hud.caption(`[${text}]`, info && info.kind === 'stinger' ? 1800 : 1200); } finally { capAuto = false; }
  }
  if (audio && audio.onCaption) disposers.push(audio.onCaption(soundCaption));
  const hud = {
    el: elHud,

    /** The game's name in the top bar. (The host sets it from the quest; change it if you must.) */
    title(text) {
      let t = text == null ? '' : String(text);
      if (lean) t = t.split(' · ')[0];             // lean: the short title only (the level dots say which level)
      elTitle.textContent = t;
    },

    /** "Level i of n" pips. i starts at 1. level(0, 0) hides them. */
    level(i, n) {
      musicState(levelState(i, n));
      if (!n) { elLevel.hidden = true; return; }
      elLevel.hidden = false;
      elLevel.textContent = '';
      elLevel.setAttribute('aria-label', `Level ${i} of ${n}`);
      elLevel.appendChild(el('span', 'mmk-hud__label', 'LEVEL'));
      for (let k = 1; k <= n; k++) {
        const pip = el('span', 'mmk-pip' + (k < i ? ' is-done' : k === i ? ' is-current' : ''), String(k));
        pip.setAttribute('aria-hidden', 'true');
        elLevel.appendChild(pip);
      }
    },

    /** Score in the top bar. score(null) hides it. */
    score(n, label = 'SCORE') {
      if (n === null || n === undefined) { elScore.hidden = true; return; }
      elScore.hidden = false;
      elScore.textContent = '';
      elScore.append(el('span', 'mmk-hud__label', label), el('span', 'mmk-hud__num', String(n)));
    },

    /** Stars earned so far in the top bar (n of max). stars(null) hides them. */
    stars(n, max = 3) {
      if (n === null || n === undefined) { elStars.hidden = true; return; }
      elStars.hidden = false;
      fillStars(elStars, n, max);
    },

    /** A short toast near the top of the play area: hud.message('Circuit complete!', 1800). */
    message(text, ms = 1800) {
      win.clearTimeout(toastTimer);
      const str = text == null ? '' : String(text);
      elToast.textContent = str;
      elToast.classList.toggle('is-on', !!str);
      if (str && ms > 0 && ms < Infinity) toastTimer = win.setTimeout(() => elToast.classList.remove('is-on'), (ms * timeScale()) / speed);
    },

    /**
     * The caption line (bottom of the play area) for SOUND: spoken words, "[drum roll]", "[buzz]".
     * Every sound that matters needs a caption or a visual cue. ms defaults to a reading time.
     */
    caption(text, ms) {
      win.clearTimeout(captionTimer);
      const str = text == null ? '' : String(text);
      elCaption.textContent = str;
      elCaption.classList.toggle('is-on', !!str);
      const hold = ms === undefined ? 1800 + str.length * 55 : ms;
      if (!capAuto) capManual = { at: win.performance.now(), sticky: !!str && !(hold > 0 && hold < Infinity) };
      if (str && hold > 0 && hold < Infinity) captionTimer = win.setTimeout(() => elCaption.classList.remove('is-on'), (hold * timeScale()) / speed);
    },

    /** Words for screen readers only: say what just changed on the canvas ("Skater is on one half"). */
    describe(text) { elSr.textContent = text == null ? '' : String(text); },
  };
  disposers.push(() => { win.clearTimeout(toastTimer); win.clearTimeout(captionTimer); });

  function fillStars(node, n, max = 3) {
    node.textContent = '';
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', `${n} of ${max} stars`);
    for (let k = 1; k <= max; k++) {
      const s = el('span', 'star' + (k <= n ? ' is-on' : ''), '★');
      s.setAttribute('aria-hidden', 'true');
      s.style.setProperty('--i', String(k - 1));
      node.appendChild(s);
    }
  }

  function promptLine(verb) {
    const p = el('div', 'mmk-prompt');
    const k1 = el('kbd', 'keycap keycap--wide', KEY_LABELS.space);
    // docs/design/12: the card's ONE next action, drawn as the main button with the key that presses it (CLICK works too)
    p.setAttribute('aria-label', `Press SPACE or CLICK to ${verb}`);
    p.append(k1, el('span', 'mmk-prompt__verb', verb));
    return p;
  }

  // ───────────── cards ─────────────
  // A card covers the play area, owns the keyboard while it is up, and goes away on SPACE or CLICK.
  // Each one returns a Promise, so game flow reads top to bottom:
  //     await kit.cards.intro({ lines: ['Roll to the right spot.'] });
  //     …play level 1…
  //     await kit.cards.levelDone({ stars: 3 });

  const CARD_GUARD_MS = 450;      // ignore presses this soon after a card appears (mashing kids, held pads)
  let cardChain = Promise.resolve();
  let cardNow = null;             // { kind, close }
  let cardSeq = 0;
  let lastLevelLine = -1;

  function presentCard(o) {
    return new Promise((resolve) => {
      if (destroyed) return;      // never resolves: the game is gone
      const kind = o.kind || 'card';
      const box = el('div', 'mmk-card mmk-card--' + kind);
      const titleId = 'mmk-card-title-' + (++cardSeq);
      if (o.kicker) box.appendChild(el('div', 'mmk-card__kicker', o.kicker));
      if (o.title) { const h = el('h2', 'mmk-card__title', o.title); h.id = titleId; box.appendChild(h); }
      if (o.stars !== undefined && o.stars !== null) {
        const s = el('div', 'mmk-card__stars stars');
        fillStars(s, clamp(Math.round(o.stars), 0, o.maxStars || 3), o.maxStars || 3);
        box.appendChild(s);
      }
      if (o.score !== undefined && o.score !== null) {
        const sc = el('div', 'mmk-card__score');
        sc.append(el('span', 'mmk-hud__label', 'SCORE'), el('span', 'mmk-hud__num', String(o.score)));
        box.appendChild(sc);
      }
      const lines = (Array.isArray(o.lines) ? o.lines : (o.lines ? [o.lines] : [])).filter((l) => l !== null && l !== undefined && l !== '');
      if (lines.length) {
        const wrap = el('div', 'mmk-card__lines');
        for (const l of lines) wrap.appendChild(el('p', '', String(l)));
        box.appendChild(wrap);
      }
      if (o.controls && (Array.isArray(o.controls) ? o.controls.length : Object.keys(o.controls).length)) {
        const lg = el('div', 'mmk-card__legend');
        keys.legend(lg, o.controls);
        box.appendChild(lg);
      }
      box.appendChild(promptLine(o.prompt || 'go on'));

      elCards.textContent = '';
      elCards.appendChild(box);
      elCards.setAttribute('role', 'dialog');
      elCards.setAttribute('aria-modal', 'true');
      if (o.title) elCards.setAttribute('aria-labelledby', titleId);
      elCards.hidden = false;
      elSr.textContent = [o.title].concat(lines).filter(Boolean).join('. ');

      const shownAt = win.performance.now();
      let closed = false;
      const release = keys.capture((name, type) => {
        if (type !== 'down' || (name !== 'space' && name !== 'click')) return;
        if (win.performance.now() - shownAt < CARD_GUARD_MS / speed) return;
        quiet('space');
        close();
      });
      function close() {
        if (closed) return;
        closed = true;
        release();
        elCards.hidden = true;
        elCards.textContent = '';
        cardNow = null;
        quiet(null);
        resolve();
      }
      const quiet = cardSound(kind, { stars: o.stars, max: o.maxStars || 3 });
      if (o.stars != null) starBurst(box.querySelector('.mmk-card__stars'));
      cardNow = { kind, close: () => { quiet(); close(); } };
    });
  }

  function queueCard(o) {
    const p = cardChain.then(() => presentCard(o));
    cardChain = p.catch(() => {});
    return p;
  }

  const cards = {
    /** True while any card is on screen (bots: press space until this is false). */
    get open() { return !!cardNow; },
    /** 'intro' | 'levelDone' | 'finish' | 'card' | null */
    get current() { return cardNow ? cardNow.kind : null; },

    /**
     * The first thing a player sees. Everything is optional:
     * title (default: quest title), lines (default: the quest's pitch), controls (default: the
     * quest's control wording, e.g. { left: 'roll left' }, or the game's meta.controls).
     */
    intro({ title, lines, controls, kicker, prompt } = {}) {
      return queueCard({
        kind: 'intro',
        // lean (docs/design/12): no district line over the title; a remix still says so
        kicker: kicker !== undefined ? kicker : lean ? (mode === 'remix' ? 'REMIX' : '') : (mode === 'remix' ? 'REMIX · ' : '') + district.name.toUpperCase(),
        title: title || (quest && quest.title) || (meta && meta.title) || 'Ready?',
        lines: lines || (quest && quest.play && quest.play.pitch ? [quest.play.pitch] : []),
        controls: controls !== undefined ? controls : (controlWords || controls_()),
        prompt: prompt || 'start',
      });
    },

    /** Between levels: stars (1..3) and one or two kind lines. Plays the "good" chime. */
    levelDone({ stars, lines, title, kicker, prompt } = {}) {
      return queueCard({
        kind: 'levelDone', kicker: kicker !== undefined ? kicker : lean ? '' : 'LEVEL COMPLETE',   // lean: the title and stars say it
        title: title || praise(), stars,
        lines: lines || [levelLine()],
        prompt: prompt || 'keep going',
        _sound: 'good',
      });
    },

    /**
     * The end of the game: stars, optional score, lines. Plays the win fanfare and confetti.
     * Resolves when the player asks to play again (SPACE / CLICK), so `await` it and then restart.
     */
    finish({ stars, score, lines, title, kicker, prompt } = {}) {
      return queueCard({
        kind: 'finish', kicker: kicker !== undefined ? kicker : lean ? '' : 'YOU DID IT',   // lean: the title and stars say it (docs/design/12)
        title: title || 'Circuit complete!', stars, score,
        lines: lines || ['You finished every level.'],
        prompt: prompt || 'play again',
        _sound: 'win',
      });
    },

    /** Any other card: { kicker, title, lines, stars, score, controls, prompt }. */
    show(o = {}) { return queueCard({ kind: 'card', ...o }); },

    /** Close the card that is up right now (as if SPACE was pressed). */
    close() { if (cardNow) cardNow.close(); },
  };

  // Confetti for the finish card happens when it actually appears (cards can queue up). Its sound (and every
  // card's) comes from cardSound() inside presentCard: stingers, star counts, reading mode.
  const presentCardRaw = presentCard;
  presentCard = function (o) {   // eslint-disable-line no-func-assign
    const p = presentCardRaw(o);
    if (!destroyed && cardNow) {
      if (o._sound === 'win') {
        const st = stages[stages.length - 1];
        if (st) { draw.confetti(st.W * 0.3, st.H * 0.4, { count: 40 }); draw.confetti(st.W * 0.7, st.H * 0.4, { count: 40 }); }
      }
    }
    return p;
  };

  function controls_() {
    return controls.length ? controls : null;
  }
  function levelLine() {
    let i = Math.floor(Math.random() * LEVEL_LINES.length);
    if (i === lastLevelLine) i = (i + 1) % LEVEL_LINES.length;
    lastLevelLine = i;
    return LEVEL_LINES[i];
  }

  // ───────────── hint ladder ─────────────

  const hintState = { ladder: [], shown: 0, timer: 0 };
  function renderHint() {
    win.clearTimeout(hintState.timer);
    elHintBox.textContent = '';
    if (!hintState.shown) { elHintBox.hidden = true; return; }
    elHintBox.appendChild(el('div', 'mmk-hintbox__kicker', `HINT ${hintState.shown} OF ${hintState.ladder.length}`));
    elHintBox.appendChild(el('p', '', hintState.ladder[hintState.shown - 1]));
    elHintBox.hidden = false;
    hintState.timer = win.setTimeout(() => { elHintBox.hidden = true; }, 9000 * timeScale());
  }
  listen(btnHint, 'click', () => { hintApi.next(); refocus(); });
  disposers.push(() => win.clearTimeout(hintState.timer));

  const hintApi = {
    /** Replace the ladder (for example at the start of each level). */
    set(ladder) {
      hintState.ladder = (Array.isArray(ladder) ? ladder : []).filter(Boolean).map(String);
      hintState.shown = 0;
      btnHint.hidden = lean || hintState.ladder.length === 0;
      btnHint.classList.remove('is-used');
      renderHint();
      return hintApi;
    },
    /** Show the next hint (what the "?" button does). After the last one it shows the last again. */
    next() {
      if (!hintState.ladder.length) return null;
      hintState.shown = Math.min(hintState.ladder.length, hintState.shown + 1);
      btnHint.classList.add('is-used');
      baseSfx.play('hint');
      renderHint();
      return hintState.ladder[hintState.shown - 1];
    },
    /** Hide the bubble and start the ladder from the first hint again. */
    reset() { hintState.shown = 0; btnHint.classList.remove('is-used'); renderHint(); return hintApi; },
    /** How many hints the player has opened (use it when you work out stars, if you like). */
    get used() { return hintState.shown; },
    get total() { return hintState.ladder.length; },
  };

  /**
   * Give the player a "?" button with a ladder of hints, gentlest first. Never put the answer first:
   *   kit.hint(['Look at the bottom number.', 'Fourths are two eighths each.', '2/4 lands on the 1/2 spot.']);
   * Returns { set(ladder), next(), reset(), used, total }.
   */
  function hint(ladder) { return hintApi.set(ladder); }

  // ───────────── wording ─────────────

  let lastPraise = -1, lastNudge = -1;
  /** A short "you did it" line in the world's voice. Never the same one twice in a row. */
  function praise() {
    let i = Math.floor(Math.random() * PRAISE.length);
    if (i === lastPraise) i = (i + 1) % PRAISE.length;
    lastPraise = i;
    return PRAISE[i];
  }
  /** A short, kind "not yet" line. A miss is an open circuit to debug. Never says "wrong". */
  function nudge() {
    let i = Math.floor(Math.random() * NUDGE.length);
    if (i === lastNudge) i = (i + 1) % NUDGE.length;
    lastNudge = i;
    return NUDGE[i];
  }
  /** The usual star rule: few misses = 3 stars. rate(misses, 1, 4) → 3 if ≤1, 2 if ≤4, else 1. */
  function rate(misses, three = 1, two = 4) { return misses <= three ? 3 : misses <= two ? 2 : 1; }

  // ───────────── drawing helpers ─────────────

  let castMod = null;       // shared/cast.js, if it exists (loaded below, never required)
  const fontCache = new Map();
  const wrapCache = new Map();
  const alphaCache = new Map();
  const particles = [];     // confetti + sparkles (drawn on top of the newest stage)
  const pops = [];          // floating "+100" texts
  const MAX_PARTICLES = 220;

  function font(kind = 'body', px = 20, weight) {
    const key = kind + '|' + px + '|' + (weight || '');
    let f = fontCache.get(key);
    if (!f) {
      const wgt = weight || (kind === 'mono' ? 800 : kind === 'body' ? 600 : 400);
      f = `${wgt} ${px}px ${FONT_STACK[kind] || FONT_STACK.body}`;
      fontCache.set(key, f);
    }
    return f;
  }

  function alpha(hex, a) {
    const key = hex + '|' + a;
    let v = alphaCache.get(key);
    if (v) return v;
    let h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    v = Number.isFinite(n) && h.length === 6 ? `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})` : hex;
    if (alphaCache.size > 400) alphaCache.clear();
    alphaCache.set(key, v);
    return v;
  }

  function wrapLines(ctx, text, maxW) {
    const key = ctx.font + '|' + maxW + '|' + text;
    let lines = wrapCache.get(key);
    if (lines) return lines;
    lines = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/)) {
        const tryLine = line ? line + ' ' + word : word;
        if (line && ctx.measureText(tryLine).width > maxW) { lines.push(line); line = word; } else line = tryLine;
      }
      lines.push(line);
    }
    if (wrapCache.size > 300) wrapCache.clear();
    wrapCache.set(key, lines);
    return lines;
  }

  function pathRoundRect(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function pathStar(ctx, x, y, r, points = 5, inner = 0.5, rot = -Math.PI / 2) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const rad = i % 2 === 0 ? r : r * inner;
      const a = rot + (i * Math.PI) / points;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); else ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath();
  }

  const isoCfg = { ox: 480, oy: 150, tw: 64, th: 32, zh: 32 };
  const ptX = (p) => (Array.isArray(p) ? p[0] : p.x);
  const ptY = (p) => (Array.isArray(p) ? p[1] : p.y);

  const draw = {
    /** Canvas font string: ctx.font = draw.font('display', 28). kinds: display | shade | head | body | mono. */
    font,

    /** '#ffbf00' + 0.5 → 'rgba(255,191,0,0.5)' (cached, safe to call every frame). */
    alpha,

    /**
     * A rounded rectangle. With no style it only makes the path (then you fill()/stroke()).
     * style: { fill, stroke, lineWidth = 3, glow (color) }.
     */
    roundRect(ctx, x, y, w, h, r = 10, style) {
      pathRoundRect(ctx, x, y, w, h, r);
      if (!style) return;
      if (style.glow && !lowPower) { ctx.save(); ctx.shadowColor = style.glow; ctx.shadowBlur = (style.blur || 16) * curScale; }
      if (style.fill) { ctx.fillStyle = style.fill; ctx.fill(); }
      if (style.glow && !lowPower) ctx.restore();
      if (style.stroke) { ctx.lineWidth = style.lineWidth || 3; ctx.strokeStyle = style.stroke; ctx.stroke(); }
    },

    /**
     * Neon text. (x, y) is the anchor set by align/baseline (centre/middle by default).
     * opts: { size = 28, font = 'display', color, glow (color | false), blur = 14, align, baseline, outline (color), outlineWidth, maxWidth }
     */
    glowText(ctx, text, x, y, { size = 28, font: kind = 'display', color = PALETTE.cream, glow = palette.accent2, blur = 14, align = 'center', baseline = 'middle', outline = null, outlineWidth = 5, maxWidth } = {}) {
      ctx.save();
      ctx.font = font(kind, size);
      ctx.textAlign = align;
      ctx.textBaseline = baseline;
      ctx.lineJoin = 'round';
      if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = outlineWidth; ctx.strokeText(text, x, y, maxWidth); }
      if (glow && !lowPower) { ctx.shadowColor = glow; ctx.shadowBlur = blur * curScale; }
      ctx.fillStyle = color;
      ctx.fillText(text, x, y, maxWidth);
      ctx.restore();
    },

    /**
     * Plain readable text with word wrap. Returns the height used.
     * opts: { size = 20, font = 'body', color, align = 'left', maxW = 400, lineH = size * 1.3 }. (x, y) is the top of the first line.
     */
    text(ctx, text, x, y, { size = 20, font: kind = 'body', color = PALETTE.cream, align = 'left', maxW = 400, lineH } = {}) {
      ctx.save();
      ctx.font = font(kind, size);
      ctx.textAlign = align;
      ctx.textBaseline = 'top';
      ctx.fillStyle = color;
      const lh = lineH || Math.round(size * 1.3);
      const lines = wrapLines(ctx, text, maxW);
      for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], x, y + i * lh);
      ctx.restore();
      return lines.length * lh;
    },

    /** Word-wrap `text` to maxW with the font currently set on ctx. Returns an array of lines (cached). */
    wrap: wrapLines,

    /**
     * Run fn(ctx) with a soft drop shadow. The world's light comes from the TOP-LEFT, so shadows
     * fall down and to the right. opts: { color, blur = 12, dx = 4, dy = 6 }.
     */
    shadowed(ctx, fn, { color = 'rgba(5, 1, 14, 0.55)', blur = 12, dx = 4, dy = 6 } = {}) {
      ctx.save();
      if (!lowPower) {
        ctx.shadowColor = color;
        ctx.shadowBlur = blur * curScale;
        ctx.shadowOffsetX = dx * curScale;
        ctx.shadowOffsetY = dy * curScale;
      }
      try { fn(ctx); } finally { ctx.restore(); }
    },

    /** The cheap contact shadow under anything standing on the floor (an ellipse, no blur). */
    groundShadow(ctx, x, y, rx = 30, ry = 9, a = 0.38) {
      ctx.save();
      ctx.fillStyle = `rgba(5, 1, 14, ${a})`;
      ctx.beginPath(); ctx.ellipse(x + rx * 0.12, y, rx, ry, 0, 0, TAU); ctx.fill();
      ctx.restore();
    },

    // -- 2.5D: isometric helpers --------------------------------------------------------------

    /** Change the iso camera: draw.isoSetup({ ox, oy, tw, th, zh }). ox/oy = where grid (0,0,0) lands on stage. */
    isoSetup(cfg) { Object.assign(isoCfg, cfg || {}); return isoCfg; },

    /**
     * Grid → stage. x runs down-right, y runs down-left, z is up. One grid unit = one tile.
     * Pass `out` to reuse an object in hot loops: draw.iso(3, 2, 0, tmp).
     */
    iso(x, y, z = 0, out) {
      const o = out || { x: 0, y: 0 };
      o.x = isoCfg.ox + (x - y) * (isoCfg.tw / 2);
      o.y = isoCfg.oy + (x + y) * (isoCfg.th / 2) - z * isoCfg.zh;
      return o;
    },

    /** Stage → grid (on the floor, z = 0). For mapping a pointer to a tile. */
    isoInverse(sx, sy, out) {
      const o = out || { x: 0, y: 0 };
      const a = (sx - isoCfg.ox) / (isoCfg.tw / 2), b = (sy - isoCfg.oy) / (isoCfg.th / 2);
      o.x = (a + b) / 2; o.y = (b - a) / 2;
      return o;
    },

    /** One flat iso tile at grid (x, y), height z. style: { fill, stroke, lineWidth }. */
    isoTile(ctx, x, y, z = 0, style = {}) {
      const hw = isoCfg.tw / 2, hh = isoCfg.th / 2;
      const cx = isoCfg.ox + (x - y) * hw, cy = isoCfg.oy + (x + y) * hh - z * isoCfg.zh;
      ctx.beginPath();
      ctx.moveTo(cx, cy); ctx.lineTo(cx + hw, cy + hh); ctx.lineTo(cx, cy + 2 * hh); ctx.lineTo(cx - hw, cy + hh); ctx.closePath();
      if (style.fill) { ctx.fillStyle = style.fill; ctx.fill(); }
      if (style.stroke) { ctx.strokeStyle = style.stroke; ctx.lineWidth = style.lineWidth || 2; ctx.stroke(); }
    },

    /**
     * An iso box sitting on grid cell (x, y) with footprint w × d tiles and height h (in z units).
     * Lit from the top-left: the top is brightest, the left face mid, the right face darkest.
     * colors: { top, left, right, stroke }.
     */
    isoBox(ctx, x, y, w = 1, d = 1, h = 1, colors = {}) {
      const hw = isoCfg.tw / 2, hh = isoCfg.th / 2, zh = isoCfg.zh * h;
      const px = (gx, gy) => isoCfg.ox + (gx - gy) * hw;
      const py = (gx, gy) => isoCfg.oy + (gx + gy) * hh;
      const ax = px(x, y), ay = py(x, y) - zh;                 // back corner (top face)
      const bx = px(x + w, y), by = py(x + w, y) - zh;         // right corner
      const cx = px(x + w, y + d), cy = py(x + w, y + d) - zh; // front corner
      const dx = px(x, y + d), dy = py(x, y + d) - zh;         // left corner
      ctx.lineJoin = 'round';
      ctx.fillStyle = colors.left || PALETTE.purple;           // left face (faces down-left)
      ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + zh); ctx.lineTo(dx, dy + zh); ctx.closePath(); ctx.fill();
      ctx.fillStyle = colors.right || PALETTE.plum;            // right face (faces down-right, in shade)
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(bx, by); ctx.lineTo(bx, by + zh); ctx.lineTo(cx, cy + zh); ctx.closePath(); ctx.fill();
      ctx.fillStyle = colors.top || PALETTE.magenta;           // top
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.lineTo(dx, dy); ctx.closePath(); ctx.fill();
      if (colors.stroke) {
        ctx.strokeStyle = colors.stroke; ctx.lineWidth = colors.lineWidth || 2;
        ctx.beginPath();
        ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(bx, by + zh); ctx.lineTo(cx, cy + zh); ctx.lineTo(dx, dy + zh); ctx.lineTo(dx, dy); ctx.closePath();
        ctx.moveTo(dx, dy); ctx.lineTo(cx, cy); ctx.lineTo(bx, by); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + zh);
        ctx.stroke();
      }
    },

    /**
     * A glowing floor grid.
     * Iso (default):    floorGrid(ctx, { cols: 8, rows: 6, color })  uses the iso camera.
     * Perspective:      floorGrid(ctx, { horizon: true, x, y, w, h, color, t }) a neon floor running
     *                   to a vanishing point: (x, y) is the top-left of the floor area. `t` scrolls it.
     */
    floorGrid(ctx, { cols = 8, rows = 6, color = palette.accent2, lineWidth = 1.5, a = 0.5, horizon = false, x = 0, y = 380, w = 960, h = 160, t = 0, lines = 14 } = {}) {
      ctx.save();
      ctx.strokeStyle = alpha(color, a);
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      if (horizon) {
        const cx = x + w / 2;
        for (let i = -lines; i <= lines; i++) {           // fan of lines to the vanishing point
          ctx.moveTo(cx + (i / lines) * w * 0.16, y);
          ctx.lineTo(cx + (i / lines) * w * 1.4, y + h);
        }
        const scroll = reducedMotion ? 0 : (t * 0.25) % 1;
        for (let i = 0; i < 9; i++) {                      // cross lines, bunched toward the horizon
          const k = (i + scroll) / 9;
          const yy = y + h * k * k;
          ctx.moveTo(x, yy); ctx.lineTo(x + w, yy);
        }
      } else {
        const p = { x: 0, y: 0 }, q = { x: 0, y: 0 };
        for (let i = 0; i <= cols; i++) { draw.iso(i, 0, 0, p); draw.iso(i, rows, 0, q); ctx.moveTo(p.x, p.y + isoCfg.th / 2); ctx.lineTo(q.x, q.y + isoCfg.th / 2); }
        for (let j = 0; j <= rows; j++) { draw.iso(0, j, 0, p); draw.iso(cols, j, 0, q); ctx.moveTo(p.x, p.y + isoCfg.th / 2); ctx.lineTo(q.x, q.y + isoCfg.th / 2); }
      }
      ctx.stroke();
      ctx.restore();
    },

    /**
     * The sky a canvas game sits under: by default the 3D world's daytime candy sky (#39c8ff → #9be7ff → #ffe3f1,
     * docs/design/08 §5) with a soft district glow; { night: true } gives the old deep night gradient with stars.
     * Use it as your stage background:  kit.stage(root, { bg: (c, W, H, t) => kit.draw.backdrop(c, W, H, { t }) })
     */
    backdrop(ctx, W, H, { t = 0, glow = palette.accent2, stars: starsOpt, horizon = 0.72, night = false } = {}) {
      const stars = night ? (starsOpt == null ? 46 : starsOpt) : 0;
      let g = draw._sky;
      if (!g || draw._skyH !== H || draw._skyNight !== night) {
        g = ctx.createLinearGradient(0, 0, 0, H);
        if (night) { g.addColorStop(0, '#0d0420'); g.addColorStop(0.55, '#1f0a48'); g.addColorStop(1, '#340678'); }
        else { g.addColorStop(0, '#39c8ff'); g.addColorStop(0.62, '#9be7ff'); g.addColorStop(1, '#ffe3f1'); }
        draw._sky = g; draw._skyH = H; draw._skyNight = night;
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const rg = ctx.createRadialGradient(W / 2, H * horizon, 10, W / 2, H * horizon, W * 0.6);
      rg.addColorStop(0, alpha(glow, 0.22)); rg.addColorStop(1, alpha(glow, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
      // Stars from a fixed seed: same sky every frame, no allocation. A few twinkle slowly.
      let s = 12345;
      for (let i = 0; i < stars; i++) {
        s = (s * 1103515245 + 12345) & 0x7fffffff; const sx = (s % 1000) / 1000 * W;
        s = (s * 1103515245 + 12345) & 0x7fffffff; const sy = (s % 1000) / 1000 * H * horizon * 0.9;
        s = (s * 1103515245 + 12345) & 0x7fffffff; const r = 0.6 + (s % 100) / 100 * 1.3;
        const tw = reducedMotion ? 0.7 : 0.55 + 0.35 * Math.sin(t * 0.9 + i * 1.7);
        ctx.fillStyle = `rgba(255, 243, 224, ${tw})`;
        ctx.fillRect(sx, sy, r, r);
      }
    },

    // -- the cast -----------------------------------------------------------------------------------

    /**
     * Draw a cast member: who = 'you' | 'memo' | 'static' | 'tally' | 'quill' | 'ohm'.
     * (x, y) is the CENTRE, s is the size (height) in stage pixels, mood is a hint like
     * 'happy' | 'puzzled' | 'cheer'. Uses the real portraits from shared/cast.js when that
     * module is present; otherwise draws a colored badge with the character's initial.
     */
    character(ctx, who = 'you', x = 0, y = 0, s = 96, mood = 'happy') {
      if (castMod && typeof castMod.drawTo === 'function') {
        ctx.save();
        try {
          const ok = castMod.drawTo(ctx, who, x, y, s, mood);
          ctx.restore();
          if (ok !== false) return;
        } catch (err) {
          ctx.restore();
          console.warn('[kit] cast.drawTo failed; using the fallback badge', err);
          castMod = null;
        }
      }
      const info = CAST_FALLBACK[who] || ['#c442dc', String(who || '?')];
      const r = s / 2;
      ctx.save();
      draw.groundShadow(ctx, x, y + r * 1.02, r * 0.8, r * 0.18);
      ctx.fillStyle = info[0];
      ctx.beginPath(); ctx.arc(x, y, r * 0.92, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';                  // top-left light
      ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.3, r * 0.48, 0, TAU); ctx.fill();
      ctx.lineWidth = Math.max(2, s * 0.05); ctx.strokeStyle = PALETTE.ink;
      ctx.beginPath(); ctx.arc(x, y, r * 0.92, 0, TAU); ctx.stroke();
      ctx.font = font('display', Math.round(s * 0.5));
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.ink;
      ctx.fillText(info[1].charAt(0).toUpperCase(), x, y + s * 0.03);
      ctx.restore();
    },

    // -- Makey Makey things -------------------------------------------------------------------------

    /**
     * A keycap. key = a key name ('left', 'space', …) or any short label ('½', 'GO').
     * (x, y) is the CENTRE, s the height. lit = pressed + glowing. Returns the width drawn.
     */
    keycap(ctx, key, x, y, s = 36, lit = false) {
      const label = KEY_LABELS[key] || String(key);
      const wide = label.length > 1;
      ctx.save();
      ctx.font = font('mono', Math.round(s * (wide ? 0.4 : 0.56)), 800);
      const w = wide ? Math.max(s * 1.5, ctx.measureText(label).width + s * 0.7) : s;
      const depth = s * 0.16, sink = lit ? depth * 0.7 : 0;
      const left = x - w / 2, top = y - s / 2 + sink - depth / 2;
      const r = s * 0.24;
      // side (the thickness of the key), then the top face
      pathRoundRect(ctx, left, top + depth - sink, w, s, r);
      ctx.fillStyle = lit ? '#a35400' : '#6b4a8f'; ctx.fill();
      ctx.lineWidth = Math.max(2, s * 0.07); ctx.strokeStyle = PALETTE.ink; ctx.stroke();
      if (lit && !lowPower) { ctx.shadowColor = PALETTE.amber; ctx.shadowBlur = 16 * curScale; }
      pathRoundRect(ctx, left, top, w, s, r);
      ctx.fillStyle = lit ? PALETTE.amber : (KEY_SIDE[key] === 'back' ? '#c9f5b0' : PALETTE.cream);
      ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';                  // top-left shine
      pathRoundRect(ctx, left + s * 0.1, top + s * 0.08, w - s * 0.2, s * 0.22, r * 0.6); ctx.fill();
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, x, top + s * 0.54);
      ctx.restore();
      return w;
    },

    /**
     * A wire (or circuit trace) through points [[x, y], …] or [{x, y}, …].
     * lit = false: dim, "open". lit = true: glowing. opts: { width = 6, pulse (0..1 along the wire,
     * draws a travelling dot), t (seconds: animates the pulse for you), dash }.
     */
    wire(ctx, pts, color = palette.accent, lit = false, { width = 6, pulse = null, t = null, dash = null } = {}) {
      if (!pts || pts.length < 2) return;
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const trace = () => { ctx.beginPath(); ctx.moveTo(ptX(pts[0]), ptY(pts[0])); for (let i = 1; i < pts.length; i++) ctx.lineTo(ptX(pts[i]), ptY(pts[i])); };
      trace(); ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = width + 4; ctx.stroke();             // casing
      if (dash) ctx.setLineDash(dash);
      trace();
      if (lit && !lowPower) { ctx.shadowColor = color; ctx.shadowBlur = 14 * curScale; }
      ctx.strokeStyle = lit ? color : alpha(color, 0.38); ctx.lineWidth = width; ctx.stroke();
      ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
      if (lit) { trace(); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1, width * 0.28); ctx.stroke(); }  // hot core
      ctx.setLineDash([]);
      let k = pulse;
      if (k === null && t !== null && lit) k = reducedMotion ? null : (t * 0.6) % 1;
      if (k !== null && k !== undefined) {
        let total = 0;
        for (let i = 1; i < pts.length; i++) total += Math.hypot(ptX(pts[i]) - ptX(pts[i - 1]), ptY(pts[i]) - ptY(pts[i - 1]));
        let want = clamp(k, 0, 1) * total;
        for (let i = 1; i < pts.length; i++) {
          const seg = Math.hypot(ptX(pts[i]) - ptX(pts[i - 1]), ptY(pts[i]) - ptY(pts[i - 1]));
          if (want <= seg || i === pts.length - 1) {
            const f = seg ? clamp(want / seg, 0, 1) : 0;
            const px = lerp(ptX(pts[i - 1]), ptX(pts[i]), f), py = lerp(ptY(pts[i - 1]), ptY(pts[i]), f);
            if (!lowPower) { ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 16 * curScale; }
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(px, py, width * 0.85, 0, TAU); ctx.fill();
            break;
          }
          want -= seg;
        }
      }
      ctx.restore();
    },

    /** A twinkling four-point spark at (x, y). Pass the frame time `t` to make it flicker. */
    spark(ctx, x, y, t = 0, { size = 14, color = PALETTE.amber } = {}) {
      const flick = reducedMotion ? 1 : 0.75 + 0.25 * Math.sin(t * 9 + x * 0.05);
      const r = size * flick;
      ctx.save();
      ctx.translate(x, y);
      if (!reducedMotion) ctx.rotate(t * 0.8);
      if (!lowPower) { ctx.shadowColor = color; ctx.shadowBlur = 12 * curScale; }
      ctx.fillStyle = color;
      pathStar(ctx, 0, 0, r, 4, 0.28, 0); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, TAU); ctx.fill();
      ctx.restore();
    },

    /** A comic-book burst shape (behind a "YES!" or a score). opts: { points = 12, inner = 0.62, color, stroke, rot }. */
    starburst(ctx, x, y, r, { points = 12, inner = 0.62, color = PALETTE.amber, stroke = PALETTE.ink, lineWidth = 3, rot = 0 } = {}) {
      ctx.save();
      ctx.lineJoin = 'round';
      pathStar(ctx, x, y, r, points, inner, rot);
      ctx.fillStyle = color; ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
      ctx.restore();
    },

    /** One five-point star: filled amber when `on`, an outline when not (shape, not only color). */
    star(ctx, x, y, r = 14, on = true, color = PALETTE.amber) {
      ctx.save();
      ctx.lineJoin = 'round';
      pathStar(ctx, x, y, r, 5, 0.48);
      ctx.fillStyle = on ? color : 'rgba(255,243,224,0.12)'; ctx.fill();
      ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.strokeStyle = on ? '#7a4a00' : 'rgba(255,243,224,0.55)'; ctx.stroke();
      ctx.restore();
    },

    // -- effects that draw themselves (no ctx): they ride on top of your frame ----------------------

    /**
     * Throw confetti from (x, y) in stage coordinates. opts: { count = 28, colors, power = 1 }.
     * With reduced motion it becomes a still ring of dots that fades (no flying, no spinning).
     */
    confetti(x, y, { count = 28, colors = null, power = 1 } = {}) {
      const cols = colors || [PALETTE.amber, PALETTE.pink, PALETTE.lime, PALETTE.aqua, PALETTE.magenta, PALETTE.cream];
      let n = lowPower ? Math.ceil(count / 2) : count;
      if (reducedMotion) n = Math.min(n, 10);
      for (let i = 0; i < n && particles.length < MAX_PARTICLES; i++) {
        const a = reducedMotion ? (i / n) * TAU : -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
        const sp = reducedMotion ? 0 : (160 + Math.random() * 260) * power;
        const ring = reducedMotion ? 34 + (i % 2) * 14 : 0;
        particles.push({
          x: x + Math.cos(a) * ring, y: y + Math.sin(a) * ring,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          rot: Math.random() * TAU, vr: reducedMotion ? 0 : (Math.random() - 0.5) * 12,
          life: 0, max: reducedMotion ? 0.9 : 1.1 + Math.random() * 0.8,
          size: 5 + Math.random() * 5, color: cols[i % cols.length], shape: i % 3,
        });
      }
    },

    /** Floating text that rises and fades: draw.popText(x, y, '+100'). opts: { color, size = 30, ms = 900 }. */
    popText(x, y, text, { color = PALETTE.amber, size = 30, ms = 900 } = {}) {
      if (pops.length > 12) pops.shift();
      pops.push({ x, y, text: String(text), color, size, life: 0, max: ms / 1000 });
    },

    // -- words and numbers --------------------------------------------------------------------------

    /**
     * A speech bubble with wrapped text. (x, y) is the TOP-LEFT of the bubble.
     * opts: { maxW = 320, size = 20, tail: {x, y} (where it points) | null, fill, color, pad = 14, name }.
     * Returns { x, y, w, h } so you can place things around it. Keep lines under ~25 words.
     */
    speechBubble(ctx, text, x, y, { maxW = 320, size = 20, tail = null, fill = PALETTE.paper, color = PALETTE.ink, pad = 14, name = null, nameColor = palette.accent2 } = {}) {
      ctx.save();
      ctx.font = font('body', size);
      const lines = wrapLines(ctx, text, maxW - pad * 2);
      const lh = Math.round(size * 1.3);
      let tw = 0;
      for (let i = 0; i < lines.length; i++) tw = Math.max(tw, ctx.measureText(lines[i]).width);
      const nameH = name ? Math.round(size * 0.95) : 0;
      const w = Math.min(maxW, Math.ceil(tw) + pad * 2), h = lines.length * lh + pad * 2 - (lh - size) + nameH;
      ctx.lineJoin = 'round';
      ctx.fillStyle = 'rgba(5,1,14,0.4)';                      // drop shadow, down-right
      pathRoundRect(ctx, x + 4, y + 6, w, h, 16); ctx.fill();
      if (tail) {
        const bx = clamp(tail.x, x + 22, x + w - 22);
        const fromBottom = tail.y > y + h / 2;
        const by = fromBottom ? y + h - 2 : y + 2;
        ctx.beginPath(); ctx.moveTo(bx - 12, by); ctx.lineTo(tail.x, tail.y); ctx.lineTo(bx + 12, by); ctx.closePath();
        ctx.fillStyle = fill; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = PALETTE.ink; ctx.stroke();
      }
      pathRoundRect(ctx, x, y, w, h, 16);
      ctx.fillStyle = fill; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = PALETTE.ink; ctx.stroke();
      if (tail) {                                                // hide the outline where the tail joins
        const bx = clamp(tail.x, x + 22, x + w - 22);
        const by = tail.y > y + h / 2 ? y + h - 3 : y + 3;
        ctx.fillStyle = fill; ctx.fillRect(bx - 10.5, by - 2.5, 21, 5);
      }
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      if (name) { ctx.font = font('display', Math.round(size * 0.68)); ctx.fillStyle = nameColor; ctx.fillText(String(name).toUpperCase(), x + pad, y + pad - 2); ctx.font = font('body', size); }
      ctx.fillStyle = color;
      for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], x + pad, y + pad + nameH + i * lh);
      ctx.restore();
      return { x, y, w, h };
    },

    /** A progress bar. frac 0..1. opts: { color, bg, segments (draws dividers), r, stroke }. */
    progressBar(ctx, x, y, w, h, frac, { color = palette.accent, bg = 'rgba(255,243,224,0.14)', segments = 0, r = h / 2, stroke = PALETTE.ink } = {}) {
      const f = clamp(frac || 0, 0, 1);
      ctx.save();
      pathRoundRect(ctx, x, y, w, h, r); ctx.fillStyle = bg; ctx.fill();
      if (f > 0) {
        ctx.save();
        pathRoundRect(ctx, x, y, w, h, r); ctx.clip();
        ctx.fillStyle = color; ctx.fillRect(x, y, w * f, h);
        ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x, y, w * f, h * 0.35);
        ctx.restore();
      }
      if (segments > 1) {
        ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.beginPath();
        for (let i = 1; i < segments; i++) { const sx = x + (w * i) / segments; ctx.moveTo(sx, y); ctx.lineTo(sx, y + h); }
        ctx.stroke();
      }
      if (stroke) { pathRoundRect(ctx, x, y, w, h, r); ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke(); }
      ctx.restore();
    },

    /**
     * A fraction as stacked numerals (numerator over denominator with a bar), never "1/2" on one line.
     * (x, y) is the centre of the bar. opts: { size = 28, color, font = 'display', align = 'center', whole }.
     * d = 1 draws just the whole number. Returns { w, h }.
     */
    fractionText(ctx, n, d, x, y, { size = 28, color = PALETTE.cream, font: kind = 'display', align = 'center', whole = null, glow = null } = {}) {
      ctx.save();
      ctx.font = font(kind, size);
      ctx.fillStyle = color; ctx.strokeStyle = color;
      ctx.textBaseline = 'middle';
      if (glow && !lowPower) { ctx.shadowColor = glow; ctx.shadowBlur = 10 * curScale; }
      const sn = String(n), sd = String(d);
      const plain = d === 1 || d === undefined || d === null;
      const wn = ctx.measureText(sn).width, wd = plain ? 0 : ctx.measureText(sd).width;
      const fw = plain ? wn : Math.max(wn, wd) + size * 0.3;
      const ww = whole !== null && whole !== undefined ? ctx.measureText(String(whole)).width + size * 0.2 : 0;
      const total = ww + fw;
      let left = x - total / 2;
      if (align === 'left') left = x; else if (align === 'right') left = x - total;
      ctx.textAlign = 'center';
      if (ww) ctx.fillText(String(whole), left + (ww - size * 0.2) / 2, y);
      const cx = left + ww + fw / 2;
      if (plain) {
        ctx.fillText(sn, cx, y);
      } else {
        ctx.fillText(sn, cx, y - size * 0.58);
        ctx.fillText(sd, cx, y + size * 0.66);
        ctx.lineWidth = Math.max(2, size * 0.11); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx - fw / 2 + 1, y); ctx.lineTo(cx + fw / 2 - 1, y); ctx.stroke();
      }
      ctx.restore();
      return { w: total, h: plain ? size : size * 2.3 };
    },

    /**
     * A fraction as a BAR model: d equal parts, n of them filled. The go-to "show the model" picture.
     * opts: { color, bg, stroke, r, label (draws the stacked fraction at the end of the filled part), size }.
     */
    fractionBar(ctx, n, d, x, y, w, h, { color = palette.accent, bg = 'rgba(255,243,224,0.10)', stroke = PALETTE.cream, r = 6, label = false, size = 20 } = {}) {
      const parts = Math.max(1, d | 0);
      ctx.save();
      pathRoundRect(ctx, x, y, w, h, r); ctx.fillStyle = bg; ctx.fill();
      ctx.save();
      pathRoundRect(ctx, x, y, w, h, r); ctx.clip();
      const fw = w * clamp(n / parts, 0, 1);
      ctx.fillStyle = color; ctx.fillRect(x, y, fw, h);
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(x, y, fw, h * 0.32);
      ctx.restore();
      ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 1; i < parts; i++) { const sx = Math.round(x + (w * i) / parts) + 0.5; ctx.moveTo(sx, y); ctx.lineTo(sx, y + h); }
      ctx.stroke();
      pathRoundRect(ctx, x, y, w, h, r); ctx.lineWidth = 2.5; ctx.stroke();
      ctx.restore();
      if (label) draw.fractionText(ctx, n, d, x + fw + size * 0.9, y + h / 2, { size, color: stroke });
    },

    /**
     * A number line from min to max with a tick every 1/den.
     *   const nl = draw.numberLine(ctx, { x: 120, y: 400, w: 720, min: 0, max: 1, den: 4 });
     *   nl.xOf(0.75)  → stage x of three fourths
     * opts: labels 'all' | 'ends' | 'none' | (k, den) => string | [n, d] | null ;  simplify (2/4 shows as 1/2);
     *       size, color, tickH, mark (a tick index to highlight), markColor, lineWidth.
     * Fractions are drawn as stacked numerals. Returns { xOf(v), kOf(x), step, count }.
     */
    numberLine(ctx, { x = 120, y = 400, w = 720, min = 0, max = 1, den = 4, labels = 'all', simplify = false, size = 22, color = PALETTE.cream, tickH = 16, mark = null, markColor = palette.accent, lineWidth = 4 } = {}) {
      const count = Math.round((max - min) * den);
      const step = w / Math.max(1, count);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = color; ctx.lineWidth = lineWidth;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y);
      for (let k = 0; k <= count; k++) {
        const tx = x + k * step;
        const whole = (min * den + k) % den === 0;
        ctx.moveTo(tx, y - (whole ? tickH : tickH * 0.65)); ctx.lineTo(tx, y + (whole ? tickH : tickH * 0.65));
      }
      ctx.stroke();
      if (mark !== null && mark !== undefined) {
        const mx = x + mark * step;
        ctx.fillStyle = markColor;
        if (!lowPower) { ctx.shadowColor = markColor; ctx.shadowBlur = 14 * curScale; }
        ctx.beginPath(); ctx.arc(mx, y, tickH * 0.55, 0, TAU); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 2.5; ctx.strokeStyle = PALETTE.ink; ctx.stroke();
      }
      ctx.restore();
      if (labels !== 'none') {
        for (let k = 0; k <= count; k++) {
          const num = Math.round(min * den) + k;
          const isEnd = k === 0 || k === count;
          let lab;
          if (typeof labels === 'function') lab = labels(k, den);
          else if (labels === 'ends' && !isEnd) lab = null;
          else lab = [num, den];
          if (lab === null || lab === undefined) continue;
          const ly = y + tickH + size * 1.25;
          const tx = x + k * step;
          if (Array.isArray(lab)) {
            let [n, d] = lab;
            if (n % d === 0) { draw.fractionText(ctx, n / d, 1, tx, ly, { size, color }); continue; }
            if (simplify) { const g = gcd(n, d); n /= g; d /= g; }
            draw.fractionText(ctx, n, d, tx, ly, { size, color });
          } else {
            draw.fractionText(ctx, String(lab), 1, tx, ly, { size, color });
          }
        }
      }
      return { xOf: (v) => x + ((v - min) / (max - min)) * w, kOf: (sx) => Math.round((sx - x) / step), step, count };
    },
  };

  function drawFx(ctx, dt) {
    if (particles.length) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.max) { particles[i] = particles[particles.length - 1]; particles.pop(); continue; }
        p.vy += 520 * dt * (reducedMotion ? 0 : 1);
        p.vx *= 1 - 1.2 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        const a = clamp(1 - (p.life / p.max - 0.6) / 0.4, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 0) ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        else if (p.shape === 1) { ctx.beginPath(); ctx.arc(0, 0, p.size / 2.2, 0, TAU); ctx.fill(); }
        else { ctx.beginPath(); ctx.moveTo(0, -p.size / 2); ctx.lineTo(p.size / 2, p.size / 2); ctx.lineTo(-p.size / 2, p.size / 2); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
    }
    if (pops.length) {
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i];
        p.life += dt;
        if (p.life >= p.max) { pops.splice(i, 1); continue; }
        const k = p.life / p.max;
        const rise = reducedMotion ? 0 : 46 * EASE.out(k);
        ctx.save();
        ctx.globalAlpha = clamp((1 - k) / 0.35, 0, 1);
        draw.glowText(ctx, p.text, p.x, p.y - rise, { size: p.size, color: p.color, outline: PALETTE.ink, outlineWidth: 6, glow: false });
        ctx.restore();
      }
    }
  }

  // The real character portraits live in shared/cast.js. It may not exist (or may load late):
  // games must not care, so this is a soft dependency with a drawn fallback.
  import('../../shared/cast.js').then((m) => { if (!destroyed) castMod = m; }).catch(() => { castMod = null; });

  // ───────────── the kit object ─────────────

  const kit = {
    version: KIT_VERSION,
    /** The element the game mounts into (the same thing mount() receives as `root`). */
    playRoot: elPlay,
    /** The kit's outer element (HUD + play area + touch keys). */
    el: elKit,
    mode,
    pathway,
    /** 'lean' (the default, docs/design/11: the decluttered game screen) or 'classic' (?ui=classic). stage25d reads it. */
    ui: lean ? 'lean' : 'classic',
    /**
     * The settings (frozen snapshot; read kit.settings.x when you need it, do not keep the object): volume, motion,
     * readAloud, seed… and the easier controls: latch, easyInput, oneSwitch (false|'slow'|'medium'|'fast'), slower,
     * timeScale (1, or 1.5 with slower: multiply your own timing windows by it). They can change while the game runs.
     */
    get settings() { return liveSettings; },
    /** Change one easier-controls setting (latch | easyInput | oneSwitch | slower | motion). Saved unless { persist: false }. */
    setSetting,
    /** fn(settings, key) after a setting changes (pause menu, Quest Runner menu, OS reduced motion). Returns off(). */
    onSettings(fn) { settingsListeners.add(fn); return () => settingsListeners.delete(fn); },
    /** Pause and open the pause menu on "Easier controls" (keys-only: arrows, SPACE, G). */
    openSettings() { if (destroyed) return; menu.view = 'easy'; menu.sel = 0; if (pauseReasons.has('user')) renderMenu(); else setPaused('user', true); },
    /** One-switch scanning: { use(provider), on, current, items(), via(name, ms) }. */
    scan,

    keys, sfx, stage, hud, cards, hint, draw, palette,
    /**
     * The shared sound engine's game side (docs/design/09): { engine, press(key), card(kind, { stars, max }) → close,
     * stars(n, max, delayMs, stepMs), starBurst(el), state(name), get level }. stage25d uses it for the rail and cards;
     * games may call kit.audio.press(key) for a pad that has no rail button. engine is null with no Web Audio.
     */
    audio: Object.freeze({
      engine: audio, press: pressSound, card: cardSound, stars: starCount, starBurst, state: musicState,
      get level() { return musicLevel; },
      setMuted,
    }),
    tween, after, afterExact, every, praise, nudge, rate,
    ease: EASE,

    /** Seeded random: const r = kit.rng('level-2'). With no seed it uses ?seed= if given, else a fresh one. */
    rng(seed) { return makeRng(seed === undefined ? (settings.seed !== undefined && settings.seed !== null ? settings.seed : undefined) : seed); },

    /** True when the player (or the device) asked for less motion. Skip shakes, spins and flying things. Live. */
    get reducedMotion() { return reducedMotion; },
    /** True when sound is off. Then the caption / visual cue is all the player gets. */
    get muted() { return baseSfx.muted; },
    /** True when the machine is slow: draw fewer particles, skip optional glows. */
    get lowPower() { return lowPower; },
    /** Seconds of game time so far (stops while paused). */
    get time() { return clockT; },
    /** Test / bot fast-forward factor (from ?speed=). 1 for players. */
    speed,
    get errors() { return errors.slice(); },

    /** Freeze game time, the frame loop and the keys. `reason` lets several things pause at once. */
    pause(reason = 'game') { if (!destroyed) setPaused(String(reason), true); },
    resume(reason = 'game') { if (!destroyed) setPaused(String(reason), false); },
    get paused() { return pauseReasons.size > 0; },
    /** fn(paused) whenever the kit pauses or resumes (the HUD pause button, the host, a hidden frame). Returns off(). */
    onPause(fn) { pauseListeners.add(fn); return () => pauseListeners.delete(fn); },

    /** Put keyboard focus on the game (the host does this at mount and on every click). */
    focus: refocus,

    /** Show or hide the on-screen touch keys. */
    touch(on) { setTouch(on === undefined ? !touchOn : on); return touchOn; },

    /** Bot helper: press a key, then wait a beat of game time. `await kit.tap('left')`. */
    async tap(name, waitMs = 220, holdMs = 60) {
      await keys.press(name, holdMs);
      if (waitMs > 0) await after(waitMs);
    },

    /** Tear everything down: DOM, listeners, the frame loop, timers, audio. Safe to call twice. */
    destroy() {
      if (destroyed) return;
      destroyed = true;
      pauseListeners.clear();
      settingsListeners.clear();
      latchListeners.clear();
      latchBlockers.clear();
      timers.length = 0;
      for (const tw of tweens) tw.dead = true;
      tweens.length = 0;
      particles.length = 0; pops.length = 0;
      for (const fn of disposers.splice(0).reverse()) { try { fn(); } catch (err) { console.warn('[kit] cleanup', err); } }
    },
    get destroyed() { return destroyed; },
  };

  return kit;
}
