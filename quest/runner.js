// MAKEY MAKEY WORLD — quest/runner.js
// The Quest Runner (Architecture §5, Interaction Language §"same five-beat stepper").
// One page, five beats: SCENE · BUILD · (pit stop) · PLAY · REMIX · REFLECT.
// Look: docs/design/07-LOOK-AND-FEEL-V3-BRAND.md ("the comic-book workbench"); pictures come from ./art.js.
//
// Input model (the whole page works with a Makey Makey alone):
//   ← → ↑ ↓   move between choices / lines / step cards      SPACE  the highlighted choice, "next"
//   CLICK     a real mouse click, on any button or on the scene  F  hint (BUILD: troubleshooting drawer)
//   G         menu                                              Esc  close (inside the world) / menu
// Every key goes through shared/keys.js, which drops a Makey Makey's auto-repeat and never eats typing.
// While a mini-game is mounted the game owns the keys; the runner only listens for G and Esc.
//
// Saving: every beat goes through shared/save.js the moment it is done; the journal autosaves on every
// pause in typing. The world hears it all through postMessage + the save's storage event.

import defaultSave, { BEATS, SUBJECTS, JOURNAL_MAX, SHORT_ALPHABET, SHORT_LENGTH, cleanShortCode, questIds, createSave } from '../shared/save.js';
import { loadQuest, pathways } from '../shared/quests.js';
import { createKeys, KEY_LABELS } from '../shared/keys.js';
import { createSfx } from '../shared/sfx.js';
import { Board } from '../shared/board.js';
import { mountGame } from '../play/host.js';
import { A11Y_ROWS, loadA11y, saveA11y, nextA11yValue, a11yWord, focusBed, SOUND_ROWS, soundWord, nextSoundValue } from '../play/kit/kit.js';
import * as art from './art.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const questId = params.get('id') || '';
const onlyBeat = ['build', 'reflect'].includes(params.get('beat')) ? params.get('beat') : null;
const startBeat = BEATS.includes(params.get('beat')) ? params.get('beat') : null;
const BEAT_NAMES = { scene: 'Scene', build: 'Build', play: 'Play', remix: 'Remix', reflect: 'Reflect' };
const inFrame = window.parent !== window;
// ?profile=test (additive hook for the world's test mode): use the world's in-memory test save when this page is
// its overlay, else a fresh in-memory save. Nothing is written to the real crews.
const save = params.get('profile') === 'test'
  ? ((inFrame && (() => { try { return window.parent.__mmwTestSave || null; } catch { return null; } })()) || createSave(null))
  : defaultSave;

window.__events = [];
window.__ready = false;

// cast.js is a soft dependency: without it, speakers get colored name chips.
let cast = null;
try { cast = await import('../shared/cast.js'); } catch { cast = null; }

const settings = save.settings();
const sfx = createSfx({ volume: settings.volume });
let readAloud = !!settings.readAloud;
// The shared audio engine (docs/design/09): one per tab; inside the world it is the world's.
const audio = sfx.engine || null;
const audioNow = () => (audio && audio.ctx ? audio.now : 0);
let musicLease = null;                         // this page's claim on the music (see "music + button sounds")
// Reading mode (docs §2.1: "if a child is expected to read a sentence, the state is reading"): the runner holds ONE
// count on the engine for as long as any of its readers wants it: the beat ('beat'), the G menu, the F drawer, the
// save-code card.
const readers = new Set();
let readingHeld = false;
function reading(who, on) {
  if (on) readers.add(who); else readers.delete(who);
  const want = readers.size > 0;
  if (!audio || want === readingHeld) return;
  readingHeld = want;
  try { audio.music.reading(want); } catch { /* never let sound break the lesson */ }
}
function musicState(name) { if (audio) { try { if (musicLease) musicLease.setState(name); else audio.music.setState(name); } catch { /* ignore */ } } }
function stinger(name, o) { try { return sfx.stinger(name, o) || 0; } catch { return 0; } }

// ── tiny DOM helper ─────────────────────────────────────────────────────────────────────────────────
function h(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k.nodeType ? k : String(k));
  return n;
}
const keycap = (name) => h('kbd', { class: 'keycap' + (name === 'space' || name === 'click' ? ' keycap--wide' : '') }, KEY_LABELS[name] || name);
const ribbon = (text, cls = '') => h('div', { class: 'qx-ribbon ' + cls }, text);
const grow = () => h('span', { class: 'grow' });
const guideOf = () => (path.guide === 'everyone' ? 'memo' : path.guide);
const face = (who, mood, size = 200, extra = {}) => (cast ? cast.portrait(who, mood, { size, bg: false, clip: false, ...extra }) : `<div class="qx-chipface">${(who || '?')[0].toUpperCase()}</div>`);
const sentences = (text) => String(text || '').split(/(?<=[.!?])\s+(?=[A-Z0-9"“'(])/).map((s) => s.trim()).filter(Boolean);
// A quiet text link (skip / jump options): never as loud as a real button, never in the arrow-key ring.
const link = (label, onclick) => h('button', { type: 'button', class: 'qx-link', onclick }, label);
// Wire colors and numbers exactly as shared/board.js draws them (wire n = connection n, color by index).
const WIRE_COLORS = ['#ffbf00', '#3fd0c9', '#ff6caf', '#a6ee70', '#c442dc', '#ff8000', '#8fb8ff', '#ffffff'];
const EARTH_COLOR = '#fff3e0';
/** A step's `check` ({ key | keys, expect: 'lit' | 'dark' } or a list of them) → rows { key, expect }. */
function checkRows(check) {
  const list = check == null ? [] : Array.isArray(check) ? check : [check];
  const rows = [];
  for (const c of list) {
    if (!c || typeof c !== 'object') continue;
    const keys = Array.isArray(c.keys) ? c.keys : c.key != null ? [c.key] : [];
    for (const k of keys) if (KEY_LABELS[k] && !rows.some((r) => r.key === k)) rows.push({ key: k, expect: c.expect === 'dark' ? 'dark' : 'lit' });
  }
  return rows;
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced';
// Re-run a CSS animation class on an element.
function replay(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

function post(event, extra = {}) {
  const msg = { type: 'mmw:quest', id: questId, event, ...extra };
  window.__events.push(msg);
  if (inFrame) { try { window.parent.postMessage(msg, location.origin); } catch { /* detached frame */ } }
}

let toastTimer = 0;
function toast(text, ms = 2200) {
  const t = $('qr-toast');
  t.textContent = text; t.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-on'), ms);
}

function speak(text) {
  if (!readAloud || !text) return;
  sfx.say(String(text).replace(/[()]/g, ''), { interrupt: true });
}

// ── choices: a row/grid of real buttons that arrows move between and SPACE presses ────────────────
// Buttons stay real <button>s, so mouse, touch and screen readers work the same way.
// start: -1 starts with nothing highlighted (the exit ticket, playtest 3 P2-15): the first arrow or SPACE only
// highlights the first choice, so mashing SPACE never answers before the child has seen a highlight.
class Choices {
  constructor(buttons, { cols = 0, start = 0 } = {}) {
    this.list = buttons.filter(Boolean);
    this.cols = cols;
    this.i = start < 0 ? -1 : Math.min(start, this.list.length - 1);
    this.list.forEach((b, i) => b.addEventListener('pointerenter', () => this.select(i)));
    if (this.i >= 0) this.select(this.i);
  }
  select(i) {
    if (!this.list.length) return;
    this.i = (i + this.list.length) % this.list.length;
    this.list.forEach((b, k) => b.classList.toggle('is-sel', k === this.i));
  }
  key(name) {
    if (!this.list.length) return false;
    if (this.i < 0) {
      if (!['up', 'down', 'left', 'right', 'space'].includes(name)) return false;
      this.select(0); sfx.play('menuMove', { i: 0 }); return true;
    }
    const step = this.cols || 1, was = this.i;
    if (name === 'right') this.select(this.i + 1);
    else if (name === 'left') this.select(this.i - 1);
    else if (name === 'down') this.select(this.cols ? Math.min(this.i + step, this.list.length - 1) : this.i + 1);
    else if (name === 'up') this.select(this.cols ? Math.max(this.i - step, 0) : this.i - 1);
    else if (name === 'space') { const b = this.list[this.i]; if (b && !b.disabled) b.click(); return true; }   // the click plays its sound
    else return false;
    if (this.i !== was) sfx.play('menuMove', { i: this.i });   // a menu is a little scale (docs §3.2 #7)
    return true;
  }
}
const btn = (label, onclick, cls = '') => h('button', { type: 'button', class: 'btn ' + cls, onclick }, label);

// A burst of candy confetti over an element (reduced motion: CSS keeps the colors, drops the flight).
function confetti(el, n = 36) {
  const box = h('div', { class: 'qx-confetti', 'aria-hidden': 'true' });
  const cols = ['#ffd21a', '#e8112d', '#ff6a13', '#8be12a', '#00b85c', '#ffffff', '#ff5068'];   // the clip colors
  for (let i = 0; i < n; i++) {
    const shape = i % 3 === 0 ? 'is-round' : i % 3 === 1 ? 'is-long' : '';
    box.append(h('i', { class: shape, style: `--x:${(Math.random() * 2 - 1) * 420}px;--y:${-160 - Math.random() * 260}px;--r:${Math.random() * 900 - 450}deg;background:${cols[i % cols.length]};left:${35 + Math.random() * 30}%;animation-delay:${Math.random() * 0.12}s` }));
  }
  el.append(box);
  setTimeout(() => box.remove(), 1900);
}

// Star burst (docs §4): six small square sparks off each lit star as it lands. at(k) = seconds until star k lands.
// At most 18, CSS only; none with less motion.
function sparkStars(box, sel, at) {
  if (!box || reduced()) return;
  Array.from(box.querySelectorAll(sel)).slice(0, 3).forEach((st, k) => {
    const b = h('span', { class: 'qx-sparks', 'aria-hidden': 'true', style: `--d:${at(k).toFixed(2)}s` });
    for (let j = 0; j < 6; j++) b.append(h('i', { style: `--a:${j * 60 + (k % 2) * 30}deg` }));
    st.append(b);
  });
}

// Did the pointer really move? (Chrome sends hover events when the layout shifts under a still cursor.)
let pointerAt = '';
for (const type of ['pointermove', 'pointerdown']) document.addEventListener(type, (e) => {
  const at = `${e.clientX},${e.clientY}`;
  e.mmwMoved = at !== pointerAt;
  pointerAt = at;
}, true);

// ── load the quest ──────────────────────────────────────────────────────────────────────────────────
let quest;
try {
  quest = await loadQuest(questId);
} catch (err) {
  $('qr-title').textContent = 'Quest not found';
  $('qr-stage').append(h('div', { class: 'qx qx-center' }, h('div', { class: 'qx-card qx-msg' },
    ribbon('OOPS!'), h('h2', { class: 'qx-shout' }, 'We could not find this quest'), h('p', { class: 'qx-read' }, `“${questId || '(no id)'}” is not in the quest files yet.`),
    h('p', { class: 'qx-dim' }, String(err.message)))));
  window.__ready = true;
  // Nothing else to run. A warning for devs, not an uncaught error (playtest 3): the module just stops here.
  console.warn(`Quest runner: ${err && err.message ? err.message : err}`);
  await new Promise(() => {});
}

const path = pathways[quest.pathway] || pathways.start;
const play = quest.play || {};
const playWhere = play.where === 'world' ? 'world' : 'portal';
const gameId = params.get('game') || play.game;
document.body.dataset.pathway = quest.pathway;
document.title = `${quest.title} · Makey Makey World`;
$('qr-title').textContent = quest.title;
$('qr-kicker').textContent = `${path.place} · ${path.name}`;
// Science's "O" keycap reads as a zero: it is drawn as a ring with a small gap (review P3-8).
const loopGlyph = (g) => quest.pathway === 'sci' && /^[O○◯]$/.test(String(g));
const capGlyph = (quest.reward && quest.reward.keycap) || path.glyph;
if (loopGlyph(capGlyph)) { $('qr-glyph').innerHTML = art.loopGlyph(); $('qr-glyph').setAttribute('aria-label', 'Loop'); }
else $('qr-glyph').textContent = capGlyph;
$('qr-glyph').classList.toggle('is-wide', String(capGlyph).length > 3);
const stopClock = save.trackTime(quest.id);

// ── music + button sounds (docs/design/09) ──────────────────────────────────────────────────────────
// The runner owns the music while a lesson is open: the pathway's focus bed (§2.5), in the `reading` state while text
// is up, the game states while a game runs (the kit sets game0 … game4 by level; play/host.js is told not to start a
// second bed). It holds the music as an OWNER (engine music.claim): inside the world, the world's lease is under it, and
// when this page goes (pagehide, or the overlay's frame is removed) the lease lets go by itself and the world's latest
// theme and state come back. Standalone, the music stops with the page.
const bed = focusBed(quest.pathway);
if (audio) { try { musicLease = audio.music.claim('runner', { win: window }); musicLease.play(bed); } catch { /* no music today */ } }
// Sound captions (docs §5.6; engine.onCaption: only stingers, speech and the learning sounds, rate-limited) on a small
// line at the bottom left, so a deaf or hard-of-hearing player gets the meaning ("[ding!]", "[music: ta-da, level
// cleared!]"). Speech already shows as bubbles; a mounted game shows sound captions on its own caption line.
const capEl = h('div', { class: 'qr-caption', role: 'status', 'aria-live': 'polite' });
document.body.appendChild(capEl);
let capTimer = 0;
const offCaption = audio && audio.onCaption ? audio.onCaption((text, name, info) => {
  try {
    if (!text || (info && info.kind === 'speech') || !capEl.isConnected || document.querySelector('.qr-game .mmk')) return;
    capEl.textContent = `[${text}]`; capEl.classList.add('is-on');
    clearTimeout(capTimer); capTimer = setTimeout(() => capEl.classList.remove('is-on'), info && info.kind === 'stinger' ? 1800 : 1300);
  } catch { /* this page is gone */ }
}) : () => {};
window.addEventListener('pagehide', (e) => {
  if (e && e.persisted) return;
  readers.clear(); reading('', false);
  offCaption();
  if (musicLease) { try { musicLease.release(); } catch { /* the world is gone too */ } }
});
// Every button in the runner answers a press (keys reach it through Choices → click): NEXT and the like go up
// (`menuSelect`), "← Back" steps down (`menuBack`). data-sfx="none" (or a sound name) overrides; answer tiles and the
// journal's Type / Paper buttons play their own feedback. A mounted game's buttons belong to the kit.
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest ? e.target.closest('button') : null;
  if (!b || b.disabled || b.closest('.qr-game .mmk')) return;
  if (b.closest('.qx-tile, .qx-jmode')) return;
  const name = b.dataset.sfx || (/^\s*←/.test(b.textContent) || /^Close/.test(b.textContent) ? 'menuBack' : 'menuSelect');
  if (name !== 'none') sfx.play(name);
}, true);

// ── beats + stepper ─────────────────────────────────────────────────────────────────────────────────
let beat = null;          // current beat id
let view = null;          // current beat's controller: { key(name), hint(), destroy(), game? }
const record = () => save.quest(quest.id);

function markBeat(b) {
  const was = record().beats[b];
  save.setBeat(quest.id, b, 1);
  if (!was) post('beat', { beat: b });
  renderStepper();
}

function renderStepper() {
  const rec = record();
  const ol = $('qr-stepper');
  ol.textContent = '';
  BEATS.forEach((b) => {
    const skipped = b === 'play' && !rec.beats.play && save.store(quest.id).get(SKIP_KEY) === true;
    const li = h('li', { class: (rec.beats[b] ? 'is-done' : '') + (skipped ? ' is-skipped' : '') + (b === beat ? ' is-current' : '') + (onlyBeat && b !== onlyBeat ? ' is-off' : '') },
      h('button', { type: 'button', class: 'qr-step', disabled: onlyBeat && b !== onlyBeat, onclick: () => go(b),
        'aria-current': b === beat ? 'step' : null, title: skipped ? 'Skipped for now' : null }, BEAT_NAMES[b]));
    if (b === beat) li.setAttribute('aria-current', 'step');
    ol.append(li);
    if (b === 'build') {
      // The pit stop is a small flag between BUILD and PLAY (review P3-4), not a chip that looks disabled.
      ol.append(h('li', { class: 'qr-pit' + (rec.beats.build ? ' is-done' : ''), title: 'Pit stop: switch jobs', 'aria-label': 'Pit stop' },
        h('span', { class: 'qr-pit__flag', 'aria-hidden': 'true', html: art.pitFlag() })));
    }
  });
}

function go(b) {
  if (!BEATS.includes(b) || (onlyBeat && b !== onlyBeat)) return;
  if (view && view.destroy) view.destroy();
  view = null;
  closeDrawer();
  sfx.stopSpeech();
  beat = b;
  renderStepper();
  const stage = $('qr-stage');
  stage.textContent = '';
  stage.dataset.beat = b;
  // SCENE, BUILD and REFLECT are for reading: the bed hums under the words. PLAY / REMIX decide for themselves.
  if (b === 'scene' || b === 'build' || b === 'reflect') { musicState('game1'); reading('beat', true); }
  view = ({ scene: Scene, build: Build, play: Play, remix: Remix, reflect: Reflect })[b](stage) || {};
  focusApp();
}
function nextBeat() {
  if (onlyBeat) { finishedOnly(); return; }
  const i = BEATS.indexOf(beat);
  if (i < BEATS.length - 1) go(BEATS[i + 1]);
}
// A centered message card: a picture, a shout, a line, and buttons. Returns the card.
function msgCard({ tag, title, text, pic, guide, mood = 'happy', buttons = [], extra = [] }) {
  const card = h('div', { class: 'qx-card qx-msg' }, tag ? ribbon(tag, 'qx-msg__tag') : null,
    pic ? h('div', { class: 'qx-msg__pic', html: pic }) : null,
    h('div', { class: 'qx-msg__body' },
      h('h2', { class: 'qx-shout' }, title),
      text ? h('p', { class: 'qx-read' }, text) : null, ...extra,
      buttons.length ? h('div', { class: 'qx-navrow' }, ...buttons) : null),
    guide ? h('div', { class: 'qx-msg__guide qx-pop-in', html: face(guide, mood, 220) }) : null);
  return card;
}
// In single-beat mode (an in-world lesson), the end of the beat sends the student back to the world.
function finishedOnly() {
  const stage = $('qr-stage');
  if (view && view.destroy) view.destroy();
  stage.textContent = '';
  // Outside the world (a teacher's ?beat=build link) there is no world to go back to (playtest 2): never a dead
  // button. Offer "Done ✓" (says it is saved and the tab can close) and "Open the full lesson".
  let buttons, c = null;
  if (inFrame) { buttons = [btn('Back to the world →', () => post('close'), 'btn--go')]; buttons[0].prepend(keycap('space')); }
  else {
    const done = btn('Done ✓', () => {
      done.textContent = 'Saved ✓ You can close this tab.'; done.disabled = true;
      sfx.good();
      if (c) c.select(1);              // the next press goes to "Open the full lesson", never a dead button
    }, 'btn--go');
    const full = btn('Open the full lesson →', () => { location.href = `${location.pathname}?id=${encodeURIComponent(quest.id)}`; });
    buttons = [done, full];
  }
  const card = msgCard({ tag: `${BEAT_NAMES[onlyBeat].toUpperCase()} DONE!`, title: onlyBeat === 'build' ? 'Your build is ready!' : 'Reflection saved!',
    text: onlyBeat === 'build' ? (inFrame ? 'Now go use it in the world.' : 'Your build is saved. Try it in the full lesson.') : 'Your journal and answers are saved.', guide: guideOf(), mood: 'proud', buttons: [grow(), ...buttons] });
  stage.append(h('div', { class: 'qx qx-center' }, card));
  if (!reduced()) confetti(card);
  reading('beat', false);
  stinger('levelClear', { bloom: true });
  c = new Choices(buttons);
  view = { key: (n) => c.key(n) };
}

function focusApp() {
  if (document.activeElement && document.activeElement.tagName === 'TEXTAREA') return;
  try { window.focus(); $('app').focus({ preventScroll: true }); } catch { /* ignore */ }
}

// ── SCENE: a comic panel ────────────────────────────────────────────────────────────────────────────
const EMOTE = {
  surprised: ['!', '#ffcf33'], puzzled: ['?', '#ff9450'], worried: ['…', '#9be7ff'],
  happy: ['<svg viewBox="0 0 40 40"><path d="M20 34C6 25 3 17 6 11c3-6 11-6 14 1 3-7 11-7 14-1 3 6 0 14-14 23z" fill="#e8112d" stroke="#1f1a2e" stroke-width="3.5" stroke-linejoin="round"/></svg>', '#ff5068'],
  proud: ['<svg viewBox="0 0 40 40"><path d="M20 3l5 11 12 1.5-9 8.5 2.5 12L20 30l-10.5 6L12 24 3 15.5 15 14z" fill="#ffcf33" stroke="#1f1a2e" stroke-width="3.5" stroke-linejoin="round"/></svg>', '#8ec640'],
};
// Scene lines with `when` are cues. The world plays most of them during PLAY (web/js/main.js filters every `when`
// line out of the scene and cues e.g. afterFirstKey from the activity). Nothing in the world cues
// otherReelStarted, so the runner decides it: the line about "the other districts" shows only once this crew has
// started a quest in another subject district. Every other `when` line stays out of the runner's scene.
function otherReelStarted() {
  return SUBJECTS.filter((p) => p !== quest.pathway).some((p) => questIds(p).some((id) => {
    const beats = save.quest(id).beats || {};
    return BEATS.some((b) => beats[b]);
  }));
}
const WHEN = { otherReelStarted };
function Scene(stage) {
  const scene = quest.scene || {};
  const all = Array.isArray(scene.lines) ? scene.lines : [];
  const holds = {};
  const shown = all.filter((l) => l && (!l.when || (WHEN[l.when] && (holds[l.when] ??= WHEN[l.when]()))));
  const lines = shown.length ? shown : [{ who: path.guide, text: scene.summary || quest.tagline }];
  const replayed = !!record().beats.scene;          // a replay may skip at once; a first read after 3 bubbles
  let i = 0;
  // The first character who is not "you" stands on the left; "you" (and anyone else) stands on the right.
  const lead = (lines.find((l) => l.who !== 'you') || {}).who || path.guide;

  const where = ribbon(scene.where || path.place, 'qx-scene__where');
  const left = h('div', { class: 'qx-actor qx-actor--left' });
  const right = h('div', { class: 'qx-actor qx-actor--right' });
  const bubble = h('div', { class: 'qx-bubble', 'aria-live': 'polite' });
  const fill = h('i');
  const bar = h('div', { class: 'qx-sbar', role: 'progressbar', 'aria-label': 'Story', 'aria-valuemin': '1', 'aria-valuemax': String(lines.length) }, fill);
  const back = btn('← Back', () => show(i - 1), 'btn--quiet');
  const skip = link('Skip the scene', () => done());
  const next = btn('Next →', () => show(i + 1), 'btn--go');
  const panel = h('section', { class: 'qx-panel', 'aria-label': 'Story scene' },
    h('div', { class: 'qx-panel__bd', html: art.backdrop(quest.pathway) }), where, left, right, bubble);
  // A click anywhere on the panel (not on a button) advances, like a real comic reader.
  panel.addEventListener('click', () => show(i + 1));
  stage.append(h('div', { class: 'qx qx-scene' }, panel,
    h('div', { class: 'qx-navrow qx-scene__nav' }, back, bar, skip, next)));
  let choices = new Choices([back, next], { start: 1 });

  function actor(el, who, mood, speaking) {
    if (!who) { el.textContent = ''; el.dataset.who = ''; return; }
    const m = cast ? cast.moodOf(mood) : 'neutral';
    const entering = el.dataset.who !== who;
    el.dataset.who = who;
    el.dataset.mood = m;
    el.classList.toggle('is-speaking', speaking);
    const emo = speaking && EMOTE[m];
    // "You" is the reader: their own hands holding a Makey Makey, with the crew's avatar (review P3-3).
    const fig = who === 'you' ? `${art.youArt()}<span class="qx-you__badge" aria-hidden="true">${(save.current() && save.current().avatar) || '★'}</span>` : face(who, mood, 400);
    el.innerHTML = `<div class="qx-actor__fig${who === 'you' ? ' qx-actor__fig--you' : ''}">${fig}</div>` +
      (emo ? `<div class="qx-emote" style="--emo:${emo[1]}">${emo[0]}</div>` : '') + '<div class="qx-actor__shadow"></div>';
    if (entering) replay(el, 'is-enter');
    else if (speaking) replay(el, 'is-react');
  }
  function nameTag(who) {
    if (cast) return h('span', { class: 'qx-bubble__name', html: cast.chip(who) });
    return h('span', { class: 'qx-bubble__name' }, who);
  }
  function show(k) {
    if (k < 0) return;
    if (k >= lines.length) return done();
    i = k;
    const l = lines[i];
    const isYou = l.who === 'you';
    const isAction = isYou && /^\(.*\)$/.test(String(l.text).trim());
    actor(left, lead, l.who === lead ? l.mood : 'neutral', l.who === lead);
    actor(right, l.who !== lead ? l.who : (lines.some((x) => x.who === 'you') ? 'you' : null), l.who !== lead ? l.mood : 'neutral', l.who !== lead && !isAction);
    const text = isAction ? String(l.text).trim().slice(1, -1) : String(l.text);
    bubble.textContent = '';
    bubble.className = 'qx-bubble' + (isAction ? ' qx-bubble--caption' : l.who === lead ? ' qx-bubble--left' : ' qx-bubble--right') + (text.length > 90 ? ' is-long' : '');
    if (!isAction) bubble.append(nameTag(l.who));
    bubble.append(h('p', {}, text));
    replay(bubble, 'is-pop');
    chatter(isAction ? 'you' : l.who, text);
    panel.classList.toggle('is-later', i > 1);
    fill.style.width = `${((i + 1) / lines.length) * 100}%`;
    bar.setAttribute('aria-valuenow', String(i + 1));
    back.disabled = i === 0;
    skip.hidden = !(replayed || i >= 3);
    choices = new Choices([back, next], { start: 1 });
    next.textContent = i === lines.length - 1 && !onlyBeat ? 'To the build →' : 'Next →';
    next.prepend(keycap('space'));
    speak(l.text);
  }
  function done() { markBeat('scene'); nextBeat(); }
  // A bubble pops, then its speaker's voice blips a few syllables (docs §3.4): not speech, and none while Read aloud
  // speaks the line itself. "You" never speaks: the pad press is your voice.
  function chatter(who, text) {
    sfx.play('pop');
    if (readAloud || !who || who === 'you' || !audio || !audio.ctx) return;
    const voice = ['memo', 'tally', 'quill', 'ohm', 'static', 'wren'].includes(who) ? who : 'memo';
    const n = Math.max(3, Math.min(7, Math.round(String(text).split(/\s+/).length * 0.6)));
    const t0 = audioNow() + 0.14;
    for (let k = 0; k < n; k++) sfx.play('talk', { who: voice, at: t0 + k * (voice === 'wren' ? 0.12 : 0.085) + (k % 3 === 2 ? 0.03 : 0) });
  }
  show(0);
  return {
    key(n) {
      if (n === 'space' && choices.list[choices.i] !== next) return choices.key('space');      // Back picked with the arrows
      if (n === 'space' || n === 'right' || n === 'click') { show(i + 1); return true; }   // the bubble's pop is the sound
      if (n === 'left') { if (i > 0) sfx.play('menuBack'); show(i - 1); return true; }
      if (n === 'up' || n === 'down') return choices.key(n === 'up' ? 'left' : 'right');
      return false;
    },
    hint() { toast(scene.summary || 'Listen to the story. Press SPACE to go on.', 4000); },
    menu: () => ({ child: [], teacher: [['Skip the scene', done]] }),
  };
}

// ── crew roles (DR-29): BUILDER and PLAYER swap at the pit stop; a third child is the RECORDER ───────
const ROLE_SAY = 'BUILDER, you are the PLAYER now. PLAYER, you are the BUILDER.';
// The safety card (review P2-1): three picture rules in the official FAQ's words, then any rule this build adds.
const SAFETY_RULES = [['ok', 'Tiny power, like 3 AA batteries.'], ['no', 'Never a wall socket.'], ['no', 'Water stays away from the computer.']];
const SAFETY_SAID = /AA batter|wall socket|water|damp|towel/i;
const TEST_NUDGE_MS = 8000;
const RESUME_KEY = 'runner.buildCard';      // per-quest store: the BUILD card to reopen (cleared when BUILD is done)
const SKIP_KEY = 'runner.playSkipped';      // per-quest store: PLAY was skipped because its game is not ready
const SHIELD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="#e8112d" stroke="#1f1a2e" stroke-width="2"/><path d="M8 12l3 3 5-6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// ── BUILD: a big animated picture (or the wiring diagram) + one instruction + a live self-check ─────
// Self-checks come only from a step's explicit `check` (P1-2): { keys, expect: 'lit' | 'dark' } or a list.
// A clipping step lists its `wires`; the side card then shows a key → pad table in the diagram's own wire numbers
// and colors instead of prose (P1-1), and every wire it clips ticks off when its key arrives.
// The diagram prints a pad's name in two short lines and cuts the rest with "…" (shared/board.js labelLines:
// 14 + 15 characters). For the diagram only, a name that would be cut drops a "sign:" / "today:" word inside its
// brackets, then the brackets themselves (playtest 3 P2-11). The side card's wire table keeps the full name.
function labelFits(name) {
  const s = String(name).replace(/\bthe /gi, '').replace(/\s+pad$/i, '').trim();
  if (s.length <= 14) return true;
  const words = s.split(/\s+/);
  let a = '';
  while (words.length && (a + ' ' + words[0]).trim().length <= 14) a = (a + ' ' + words.shift()).trim();
  if (!a) words.shift();
  return words.join(' ').length <= 15;
}
function diagramLabel(name) {
  if (!name || labelFits(name)) return name;
  const tries = [String(name).replace(/\(\s*\w+:\s*/g, '('), String(name).replace(/\s*\([^)]*\)\s*/g, ' ').trim()];
  return tries.find(labelFits) || name;   // (labelFits checks the same 14 + 15 split board.js draws)
}
function diagramWiring(w) {
  const conns = (w.connections || []).map((cn) => {
    const name = cn.to || cn.thing || '', short = diagramLabel(name);
    return short === name ? cn : { ...cn, to: short };            // `thing` (the icon) stays as it is
  });
  return { ...w, connections: conns };
}
function Build(stage) {
  const b = quest.build || {};
  const steps = Array.isArray(b.steps) ? b.steps : [];
  const testKeys = (b.test && Array.isArray(b.test.keys) ? b.test.keys : []).filter((k) => KEY_LABELS[k]);
  const conns = (b.wiring && Array.isArray(b.wiring.connections) ? b.wiring.connections : []);
  // The key test waits only for the keys this build clips a wire to (QA #3); any other test key is a bonus.
  const needKeys = (() => { const w = testKeys.filter((k) => conns.some((cn) => cn.key === k)); return w.length ? w : testKeys; })();
  // Card sequence: each step, then the key test, then the pit stop. The no-kit card sits outside it.
  const safetyExtra = (b.safety || []).filter((t) => !SAFETY_SAID.test(t));
  const cards = [...((b.safety || []).length ? [{ kind: 'safety' }] : []), ...steps.map((s, i) => ({ kind: 'step', s, i, rows: checkRows(s.check),
    wires: Array.isArray(s.wires) ? s.wires.filter((k) => k === 'earth' || conns.some((cn) => cn.key === k)) : null,
    pic: art.stepArt(s.text, Array.isArray(s.wires) ? 'board' : s.art) })),
  ...(testKeys.length ? [{ kind: 'test' }] : []), { kind: 'pit' }];
  let c = 0, noKit = false, testDoneAt = 0, choices = null, mapOn = false, heroKey = '';
  // The test card never traps a crew (QA #3): after TEST_NUDGE_MS, or a couple of presses that light nothing new,
  // a keys-reachable "Some keys not lighting? Keep going" path appears.
  let testNudge = false, testPresses = 0, testTimer = 0;
  const everLit = new Set(), litAt = {};          // every key the board heard in this BUILD, and when it first did
  // The TEST card tests every pad again, on that card: keys lit on earlier step cards do not count (otherwise a
  // test card that lists SPACE opens already done, and the crew's first SPACE touch skips it; ela-02, playtest 3).
  const testLit = new Set(), testLitAt = {};
  // Leaving BUILD early (Esc, "Back to the world", the stepper) keeps the card; the next visit opens it again (QA #6).
  const store = save.store(quest.id);

  const heroTag = ribbon('', 'qx-hero__tag');
  const heroPic = h('div', { class: 'qx-hero__pic' });
  const boardBox = h('div', { class: 'qx-hero__board qr-board' });
  const sticker = h('div', { class: 'qx-sticker', hidden: true, 'aria-label': 'Checked by the board', html: art.burst('CHECKED!') });
  const hero = h('div', { class: 'qx-card qx-hero' }, h('div', { class: 'qx-hero__clip' }, heroPic, boardBox), heroTag, sticker);
  const side = h('div', { class: 'qx-card qx-side', 'aria-live': 'polite' });
  // The text card shrinks to its content; under it the guide points at the picture (review P2-6).
  const sideGuide = h('div', { class: 'qx-sideguide', 'aria-hidden': 'true' });
  const sideCol = h('div', { class: 'qx-sidecol' }, side, sideGuide);
  const nav = h('div', { class: 'qx-navrow qx-build__nav' });
  const section = h('section', { class: 'qx qx-build' }, hero, sideCol, nav);
  let guideMood = '';
  function react(mood) {
    if (mood === guideMood) return;
    guideMood = mood;
    sideGuide.textContent = '';
    if (!mood) return;
    sideGuide.append(h('div', { class: 'qx-sideguide__in qx-pop-in' }, h('div', { class: 'qx-sideguide__point', html: art.pointLeft(cast && cast.CAST[guideOf()] ? cast.CAST[guideOf()].color : undefined) }),
      h('div', { class: 'qx-sideguide__face', html: face(guideOf(), mood, 220) })));
  }
  stage.append(section);

  const put = (...xs) => side.append(...xs.filter(Boolean));   // native append would print 'null'
  const board = new Board(boardBox, { side: 'front', title: `Wiring for ${b.title || 'this build'}` });
  if (b.wiring) board.setWiring(diagramWiring(b.wiring));
  const seen = new Map();        // card index → Set of check keys the real board sent on that card
  const tickAt = {};             // key → when it last ticked a check (so one press never also presses NEXT)
  // A real Makey Makey CLICK is a mouse click wherever the cursor is: any click in the build area that is not on
  // a button counts (keys.js skips clicks on controls).
  const tester = board.attachKeyTester({ clickTarget: section, onKey: (name, down) => {
    if (!down) return;
    const isNew = !everLit.has(name);
    if (isNew) { everLit.add(name); litAt[name] = performance.now(); }
    if (!cards[c] || noKit) return;
    if (cards[c].kind === 'test') {
      // Only a key that lights up for the first time on this card redraws it (a repeat press is navigation, not a test).
      const fresh = !testLit.has(name);
      if (fresh) { testLit.add(name); testLitAt[name] = performance.now(); }
      if (testKeys.includes(name)) sfx.press(name);          // every pad touch is a note of the world tune
      if (fresh && testKeys.includes(name)) renderCard();
      return;
    }
    if (name === 'click') tick('click');      // keyboard keys reach tick() through the runner's own key handler first
  } });
  // A test key the board has not heard yet (or just heard: the two key listeners may run in either order).
  const freshTest = (n) => testKeys.includes(n) && (!testLit.has(n) || performance.now() - (testLitAt[n] || 0) < 80);

  function state(k = c) {
    const card = cards[k];
    const got = seen.get(k) || new Set();
    const lit = card && card.rows ? card.rows.filter((r) => r.expect === 'lit') : [];
    const dark = card && card.rows ? card.rows.filter((r) => r.expect === 'dark') : [];
    return { got, lit, dark, ok: lit.length > 0 && lit.every((r) => got.has(r.key)), surprise: dark.some((r) => got.has(r.key)) };
  }
  // A check key arrived on a step card. Returns true when it ticked something new.
  function tick(name) {
    const card = cards[c];
    if (noKit || !card || card.kind !== 'step' || !card.rows.some((r) => r.key === name)) return false;
    const got = seen.get(c) || new Set();
    seen.set(c, got);
    if (got.has(name)) return false;
    const was = state().ok;
    got.add(name);
    tickAt[name] = performance.now();
    const st = state();
    const row = card.rows.find((r) => r.key === name);
    if (st.ok && !was) stamp();
    else if (row.expect === 'dark') sfx.miss();
    else sfx.press(name);
    renderCard();
    return true;
  }
  function stamp() {
    // The board said yes: the clip snaps shut, then the plink-plink (docs §4 "piece snaps into place").
    sfx.snap(); sfx.play('good', audio && audio.ctx ? { at: audioNow() + 0.07 } : undefined);
    sticker.hidden = false; replay(sticker, 'is-new');
  }

  function navRow(primaryLabel, onPrimary, { backOk = true, map = false, go = false } = {}) {
    const back = backOk ? btn('← Back', () => show(c - 1), 'btn--quiet') : null;
    const trouble = btn('Help (F)', () => openTrouble(), 'btn--quiet');
    // NO KIT TODAY lives on the first build card (and in the G menu), not on every step (P1-3b).
    const nokit = c === 0 && !noKit ? link('No kit today?', () => showNoKit()) : null;
    const mapBtn = map ? btn(mapOn ? 'Picture' : 'Wiring', () => { mapOn = !mapOn; renderCard(); choices && choices.select(choices.list.indexOf(nav.querySelector('.qx-mapbtn'))); }, 'btn--quiet qx-mapbtn') : null;
    const prim = btn(primaryLabel, onPrimary, 'btn--go' + (go ? ' is-works' : ''));
    prim.prepend(keycap('space'));   // every NEXT shows its key, like the test card's IT WORKS! NEXT (playtest 12-19 #12)
    nav.textContent = '';
    nav.append(...[back, trouble, mapBtn, grow(), nokit, prim].filter(Boolean));
    choices = new Choices([back, prim, trouble, mapBtn].filter(Boolean), { start: back ? 1 : 0 });
  }
  function setHero(tag, { svg = '', showBoard = false, kind = '', key = '' } = {}) {
    heroTag.textContent = tag;
    hero.classList.toggle('is-board', showBoard);
    hero.dataset.kind = kind;
    // Only redraw the picture when the card changes, so a tick does not restart its animation.
    if (!showBoard && heroKey !== key) heroPic.innerHTML = svg;
    heroKey = showBoard ? '' : key;
  }
  // On the wiring diagram, the wires this step clips stay bright; the rest fade back.
  function focusWires(keys) {
    for (const g of boardBox.querySelectorAll('.mmb-conn')) {
      const k = g.dataset.key || (g.dataset.earth ? 'earth' : '');
      g.classList.toggle('is-faded', !!keys && !keys.includes(k));
    }
  }
  function pips(i, n) {
    return h('div', { class: 'qx-pips', 'aria-hidden': 'true' }, Array.from({ length: n }, (_, k) => h('span', { class: k < i ? 'is-done' : k === i ? 'is-on' : '' })));
  }
  const kicker = () => h('div', { class: 'qx-kicker' }, `${b.title || 'Build'} · about ${b.minutes || 15} min`);
  const safetyRules = () => h('ul', { class: 'qx-rules' },
    SAFETY_RULES.map(([kind, t]) => h('li', { class: 'qx-rule' + (kind === 'ok' ? ' is-ok' : '') }, h('span', { class: 'qx-rule__dot', 'aria-hidden': 'true' }, kind === 'ok' ? '✓' : '✕'), t)),
    safetyExtra.map((t) => h('li', { class: 'qx-rule is-extra' }, h('span', { class: 'qx-rule__dot', 'aria-hidden': 'true' }, '!'), t)));
  // Steps with foil, water, clips or pins carry a small shield chip that opens the same rules.
  const shieldChip = (text) => ((b.safety || []).length && /foil|water|wet|damp|sponge|jumper|\bcut\b|pins?\b/i.test(text)
    ? h('button', { type: 'button', class: 'qx-shield', onclick: () => openDrawer('Safety', [safetyRules()]), html: `${SHIELD}<span>Safety</span>` }) : null);
  // Plain sentences, no numbered badges (P1-1); each sentence's first word (the action) is bold.
  const textBlock = (text) => h('p', { class: 'qx-steptext' }, sentences(text).map((sn, k) => {
    const m = /^(\S+)(\s[\s\S]*)?$/.exec(sn) || [sn, sn, ''];
    return h('span', { class: 'qx-sentence' }, k ? ' ' : '', h('b', {}, m[1]), m[2] || '');
  }));
  // The key → pad table for a clipping step, numbered and colored like the diagram's wires.
  function wireTable(card, st) {
    const rows = card.wires.map((k) => {
      if (k === 'earth') return { n: 'E', color: EARTH_COLOR, cap: h('b', { class: 'qx-wire__earth' }, 'EARTH'), to: (b.wiring.earth && b.wiring.earth.to) || 'you', key: null };
      const i = conns.findIndex((cn) => cn.key === k);
      return { n: String(i + 1), color: WIRE_COLORS[i % WIRE_COLORS.length], cap: keycap(k), to: conns[i].to || conns[i].thing || '', key: k };
    });
    return h('ol', { class: 'qx-wires', 'aria-label': 'Wires to clip' }, rows.map((r) => {
      const ok = r.key && st.got.has(r.key);
      return h('li', { class: 'qx-wire' + (ok ? ' is-ok' : '') },
        h('span', { class: 'qx-wire__num', style: `--wire:${r.color}` }, r.n), r.cap, h('span', { class: 'qx-wire__arrow', 'aria-hidden': 'true' }, '→'),
        h('span', { class: 'qx-wire__to' }, String(r.to).replace(/^the /i, '')),
        r.key && card.rows.some((x) => x.key === r.key) ? h('span', { class: 'qx-wire__ok', 'aria-label': ok ? 'works' : 'not yet' }, ok ? '✓' : '') : null);
    }));
  }
  // The self-check chip: lit keys tick off; a dark key is a prediction to confirm ("Stayed dark? Tap NEXT").
  function checkChip(card, st) {
    // A wire table already ticks its own rows: no second chip for those keys.
    const inTable = card.wires && st.lit.every((r) => card.wires.includes(r.key));
    if (st.ok) return inTable ? [] : h('div', { class: 'qx-check is-ok' }, h('b', {}, '✓'), ' Your board said yes!');
    const out = [];
    if (st.lit.length && !inTable) {
      out.push(h('div', { class: 'qx-check' }, 'Try it on your board:', h('span', { class: 'qx-check__keys' }, st.lit.map((r) => {
          const cap = keycap(r.key); if (st.got.has(r.key)) cap.classList.add('is-ok'); return cap; }))));
    }
    if (st.dark.length) {
      out.push(st.surprise
        ? h('div', { class: 'qx-check is-surprise' }, h('span', { class: 'qx-check__keys' }, st.dark.map((r) => keycap(r.key))), 'lit up! What closed the loop?')
        : h('div', { class: 'qx-check is-dark' }, h('span', { class: 'qx-check__keys' }, st.dark.map((r) => keycap(r.key))), 'Stayed dark? Tap NEXT.'));
    }
    return out;
  }

  // A long card (six wires and a TIP, playtest 3 P2-11) steps down to tighter type until it fits without scrolling.
  function fitSide() {
    side.classList.remove('is-dense', 'is-tight');
    for (const cls of ['is-dense', 'is-tight']) {
      if (side.scrollHeight <= side.clientHeight + 1) return;
      side.classList.add(cls);
    }
  }
  function renderCard() { drawCard(); fitSide(); }
  function drawCard() {
    const card = cards[c];
    side.textContent = '';
    sticker.hidden = !(card && card.kind === 'step' && state().ok) || noKit;
    if (noKit) {
      react('');
      setHero('NO KIT TODAY', { svg: art.noKitArt(), kind: 'nokit', key: 'nokit' });
      put(h('div', { class: 'qx-kicker' }, 'That is fine!'), h('h2', { class: 'qx-shout qx-shout--md' }, 'Use the keyboard'),
        h('p', { class: 'qx-steptext' }, (quest.materials && quest.materials.noKit) || 'Use the keyboard keys instead of foil pads.'),
        h('p', { class: 'qx-dim' }, 'The same keys work on a keyboard.'), h('div', { class: 'qx-side__guide qx-pop-in', html: face(guideOf(), 'happy', 190) }));
      navRow('Go play →', () => finish(), { backOk: false });
      return;
    }
    if (card.kind === 'safety') {
      setHero('SAFETY FIRST', { svg: art.safetyArt(), kind: 'safety', key: 'safety' });
      focusWires(null);
      react('happy');
      put(kicker(), h('h2', { class: 'qx-shout qx-shout--md' }, 'Safety first'), safetyRules());
      navRow('Got it! →', () => show(c + 1), { backOk: false });
      speak(['Safety first.', ...SAFETY_RULES.map((r) => r[1]), ...safetyExtra].join(' '));
      return;
    }
    if (card.kind === 'step') {
      const st = state();
      const isBoard = card.pic.kind === 'board';
      const showBoard = isBoard || mapOn;
      setHero(`STEP ${card.i + 1} OF ${steps.length}`, { svg: card.pic.svg, showBoard, kind: card.pic.kind, key: 'step' + c });
      focusWires(showBoard && card.wires ? card.wires : null);
      react(st.ok ? 'proud' : st.surprise ? 'surprised' : st.dark.length ? 'puzzled' : 'happy');
      put(card.i === 0 && cards[0].kind !== 'safety' ? kicker() : null, pips(card.i, steps.length), textBlock(card.s.text),
        card.wires ? wireTable(card, st) : null,
        ...(card.rows.length ? [checkChip(card, st)].flat() : []),
        // A tip that tells the result ("tipWhen": "ok") waits until the board has said yes (review P3-9).
        card.s.tip && (card.s.tipWhen !== 'ok' || st.ok) ? h('div', { class: 'qx-tip' + (card.s.tipWhen === 'ok' ? ' qx-pop-in' : '') }, h('b', {}, 'TIP'), h('span', {}, card.s.tip)) : null,
        shieldChip(card.s.text));
      navRow(st.ok ? 'It works! Next →' : 'Next →', () => show(c + 1), { backOk: c > 0, map: !isBoard && !!b.wiring, go: st.ok });
      if (!card.spoken) { card.spoken = true; speak(card.s.text); }
    } else if (card.kind === 'test') {
      const all = needKeys.every((k) => testLit.has(k));
      if (all && !testDoneAt) { testDoneAt = performance.now(); stamp(); clearTimeout(testTimer); }
      setHero('TEST IT!', { showBoard: true, kind: 'test' });
      focusWires(null);
      react(all ? 'proud' : 'happy');
      sticker.hidden = !all;
      const row = (k) => {
        const ok = testLit.has(k), bonus = !needKeys.includes(k);
        return h('li', { class: (ok ? 'is-ok' : '') + (bonus ? ' is-bonus' : '') }, keycap(k), h('span', {}, ok ? '✓ works' : bonus ? 'bonus' : 'not yet'));
      };
      put(h('div', { class: 'qx-kicker' }, 'Test your build'),
        h('p', { class: 'qx-steptext' }, (b.test && b.test.say) || 'Touch each pad. Does the board on screen light up?'),
        h('ul', { class: 'qx-testkeys' }, testKeys.map(row)),
        all ? h('p', { class: 'qx-ok' }, 'It works! Circuit complete.')
          : testNudge ? h('div', { class: 'qx-nudge', role: 'status' }, h('b', {}, 'Some keys not lighting?'), h('span', {}, 'Hold EARTH and press each pad with bare skin.')) : null);
      nav.textContent = '';
      // Success gets the loud button. Before that, after a wait or a few presses, KEEP GOING appears; until then the
      // keys are for testing, and a press that lights nothing new counts toward showing it.
      const back = btn('← Back', () => show(c - 1), 'btn--quiet');
      const help = btn('Help (F)', () => openTrouble(), 'btn--quiet');
      const prim = all ? btn('It works! Next →', () => show(c + 1), 'btn--go is-works') : testNudge ? btn('Keep going →', () => show(c + 1), 'btn--go qx-keepgoing') : null;
      nav.append(back, help, grow(), prim || h('span', { class: 'qx-testwait' }, 'Touch each pad…'));
      if (prim) prim.prepend(keycap('space'));
      choices = prim ? new Choices([back, help, prim], { start: 2 }) : null;
    } else {
      // The pit stop (DR-26, DR-29, review P2-2): the badges trade places on the left; on the right, the quest's
      // one "why" question and three short checks (the first ticks itself from the key test).
      setHero('PIT STOP!', { svg: art.pitArt(), kind: 'pit', key: 'pit' });
      focusWires(null);
      react('happy');
      const ask = String(b.pitStop || '').replace(/\s*Then the BUILDER and the PLAYER switch jobs\.?\s*$/i, '').trim();
      const keysOk = !testKeys.length || needKeys.every((k) => tester.seen.has(k));
      const item = (icon, text, done, extra = null) => {
        const li = h('li', { class: 'qx-pitlist__item' + (done ? ' is-done' : '') }, h('span', { class: 'qx-pitlist__box', 'aria-hidden': 'true' }, '✓'),
          h('span', { class: 'qx-pitlist__icon', 'aria-hidden': 'true' }, icon), h('span', {}, text), extra);
        li.addEventListener('click', (e) => { if (!e.target.closest('.qx-savecode')) li.classList.toggle('is-done'); });
        return li;
      };
      put(h('div', { class: 'qx-kicker' }, `Build done · ${b.pitStopMinutes || 2} min`), h('h2', { class: 'qx-shout qx-shout--md' }, 'Switch jobs!'),
        ask ? h('p', { class: 'qx-pitask' }, ask) : null,
        h('ul', { class: 'qx-pitlist' }, item('✔', 'Keys work', keysOk), item('⇄', 'Switch seats', false), item('✎', 'Save code written', false, saveCodeChip())));
      navRow('We switched. Play! →', () => finish());
      speak(`${ask} ${ROLE_SAY}`);
    }
  }
  function show(k) {
    c = Math.max(0, Math.min(cards.length - 1, Number(k) || 0));
    testDoneAt = 0; mapOn = false; testNudge = false; testPresses = 0;
    if (cards[c].kind === 'test') { testLit.clear(); for (const k in testLitAt) delete testLitAt[k]; }
    clearTimeout(testTimer);
    if (cards[c].kind === 'step') cards[c].spoken = false;
    if (cards[c].kind === 'test') testTimer = setTimeout(() => { if (cards[c].kind === 'test' && !noKit && !testDoneAt) { testNudge = true; renderCard(); } }, TEST_NUDGE_MS);
    if (!record().beats.build && store.get(RESUME_KEY) !== c) store.set(RESUME_KEY, c);
    renderCard();
  }
  function showNoKit() { noKit = true; heroKey = ''; clearTimeout(testTimer); renderCard(); }
  function finish() { clearTimeout(testTimer); store.remove(RESUME_KEY); markBeat('build'); nextBeat(); }
  function openTrouble() {
    const list = (b.troubleshoot || []).map((t) => h('li', { class: 'qx-trouble__item' }, h('strong', {}, t.if), h('p', {}, t.try)));
    openDrawer('Help!', [h('p', { class: 'qx-read' }, 'Every inventor debugs. Check these one at a time:'), h('ol', { class: 'qx-trouble' }, list),
      h('p', { class: 'qx-dim' }, 'Still stuck? Ask another crew, then your teacher.')]);
  }
  const isCheckKey = (n) => cards[c].kind === 'step' && cards[c].rows.some((r) => r.key === n);
  // &card=n: dev / screenshot shortcut to one build card. Otherwise an unfinished BUILD opens where the crew left it.
  const resumeAt = store.get(RESUME_KEY);
  addEventListener('resize', fitSide);
  show(params.has('card') ? params.get('card') : !record().beats.build && Number.isInteger(resumeAt) ? resumeAt : 0);
  return {
    // F and G are Makey Makey keys too: while a card is still waiting for them, they test, not open menus.
    wantsKey(n) {
      if (noKit || (n !== 'f' && n !== 'g')) return false;
      if (cards[c].kind === 'test') return freshTest(n);
      return isCheckKey(n) && !state().ok;
    },
    key(n) {
      if (noKit) return choices ? choices.key(n === 'click' ? 'space' : n) : false;
      if (cards[c].kind === 'test') {
        if (freshTest(n)) return true;                     // a test touch: the board tester lights that pad
        if (testDoneAt && performance.now() - testDoneAt < 700) return true;   // the last test touch never skips ahead
        // SPACE presses the highlighted button (IT WORKS! / KEEP GOING). An arrow moves between the buttons only when
        // it is not one of the pads under test (touching a tested pad again must not steal the highlight).
        if (choices && (n === 'space' || n === 'click' || !testKeys.includes(n))) return choices.key(n === 'click' ? 'space' : n);
        if (choices) return true;
        if (n !== 'f' && n !== 'g' && ++testPresses >= 2) { testNudge = true; clearTimeout(testTimer); renderCard(); }
        return true;
      }
      if (isCheckKey(n)) {
        const fresh = tick(n) || performance.now() - (tickAt[n] || 0) < 450;
        // The first SPACE (or CLICK) touch on a step that lists it only tests it. The next one presses the highlighted
        // button (NEXT), even if other listed pads have not lit yet: a dead pad never traps a keys-only group
        // (playtest 3 P1-1). Other listed pads only test.
        if (fresh || (n !== 'space' && n !== 'click')) return true;
      }
      return choices ? choices.key(n === 'click' ? 'space' : n) : false;
    },
    hint: openTrouble,
    menu: () => ({ child: noKit ? [] : [['No kit today', showNoKit]], teacher: [['Skip to PLAY', finish]] }),
    show,                                                   // test hook: __runner.view.show(cardIndex)
    get card() {
      return { index: c, count: cards.length, kind: cards[c].kind, step: cards[c].i, ...(cards[c].kind === 'step' ? { ok: state().ok, surprise: state().surprise } : {}),
        ...(cards[c].kind === 'test' ? { need: needKeys, all: needKeys.every((k) => testLit.has(k)), nudge: testNudge } : {}) };
    },
    destroy() { clearTimeout(testTimer); removeEventListener('resize', fitSide); tester.detach(); board.destroy(); },
  };
}

// The world page at this lesson's spot: index.html?…#warp=<district>,s<order> (start lessons: Memo's truck in the lot).
const WARP_DISTRICT = { math: 'anglepark', ela: 'storyharbor', sci: 'sparkworks' };
function worldWarpUrl() {
  const p = new URLSearchParams();
  for (const k of ['profile', 'unlock', 'quality', 'latch', 'slower']) if (params.has(k)) p.set(k, params.get(k));
  if (p.get('profile') === 'test' && !p.has('unlock')) p.set('unlock', 'all');
  const d = WARP_DISTRICT[quest.pathway];
  const warp = d && quest.order ? `${d},s${quest.order}` : 'lot,truck';
  const s = p.toString();
  return new URL('../index.html', location.href).pathname + (s ? '?' + s : '') + '#warp=' + warp;
}

// ── PLAY / REMIX: the mini-game, mounted in the page ────────────────────────────────────────────────
function GameBeat(stage, mode) {
  const isRemix = mode === 'remix';
  let handle = null, doneTimer = 0, choices = null;

  if (playWhere === 'world' && !params.get('game')) {
    // The headline IS the instruction; one line says where (play.config.padHint); one short GO button (review P2-3).
    // Inside the world overlay, GO closes it (the kid is already at the pad). Opened on its own, GO walks into the
    // world at this lesson's spot (same #warp links as review.html), keeping the profile/test params.
    const goBtn = btn('Go →', () => (inFrame ? post('close') : location.assign(worldWarpUrl())), 'btn--go');
    goBtn.prepend(keycap('space'));
    const where = play.config && play.config.padHint;
    const card = msgCard({ tag: isRemix ? 'REMIX IN THE WORLD' : 'PLAY IN THE WORLD', title: isRemix ? 'Remix it at this glowing pad' : 'Find this glowing pad',
      text: where || (isRemix ? 'Step on it with your crew.' : 'Step on it to play.'),
      pic: art.worldArt((quest.reward && quest.reward.keycap) || path.glyph, isRemix),
      extra: isRemix && quest.remix && quest.remix.inGame ? [h('p', { class: 'qx-dim' }, quest.remix.inGame)] : [], guide: guideOf(), buttons: [grow(), goBtn] });
    stage.append(h('div', { class: 'qx qx-center' }, card));
    musicState('game1'); reading('beat', true);
    choices = new Choices([goBtn]);
    return { key: (n) => choices.key(n === 'click' ? 'space' : n) };
  }

  // A game that is not built yet (or broke on start) gets the host's friendly card with a way on (QA #4):
  // SKIP marks PLAY skipped (not done: the reward still asks for PLAY) and goes on; BACK returns to the pit stop.
  const skipLabel = isRemix ? 'Skip to REFLECT →' : 'Skip to REMIX →';
  function skip() {
    if (!isRemix) { save.store(quest.id).set(SKIP_KEY, true); post('skip', { beat: 'play' }); }
    nextBeat();
  }
  function back() {
    if (isRemix) { go('remix'); return; }
    go('build');
    if (view && view.show && view.card) view.show(view.card.count - 1);
  }
  function mount() {
    clearInterval(doneTimer);
    stage.textContent = '';
    reading('beat', false);                // the game's own cards put reading on while they are up (kit.audio)
    musicState('game0');
    const box = h('div', { class: 'qr-game' });
    stage.append(box);
    const mine = handle = mountGame(box, {
      gameId, quest, mode, guide: guideOf(), ownKeys: false, menuKey: false,   // G is this page's menu (Easier controls is in it)
      music: false,                                                            // the runner already plays the bed
      actions: [{ label: '← Back', run: back }, { label: skipLabel, primary: true, run: skip }],
      onComplete(result) {
        if (isRemix) markBeat('remix');
        else { save.recordPlay(quest.id, result); save.store(quest.id).remove(SKIP_KEY); post('beat', { beat: 'play', stars: result.stars }); renderStepper(); }
        // Wait for the player to close the game's own finish card, then offer what comes next.
        doneTimer = setInterval(() => {
          const k = handle && handle.kit;
          if (!k || !k.cards || k.cards.current !== 'finish') { clearInterval(doneTimer); donePanel(result); }
        }, 200);
      },
    });
    choices = null;
    mine.ready.then(() => {
      if (mine === handle && !mine.failed) oneHeader(box);
      if (mine !== handle || !mine.failed || !mine.oops) return;
      // The runner drives the card's buttons, so G (menu) and F (hint) keep working on top of it.
      choices = new Choices(mine.oops.buttons, { start: mine.oops.buttons.indexOf(mine.oops.primary) });
      speak(mine.failed === 'missing' ? 'This game is still being built. Press SPACE to skip ahead.' : 'Oops, the game tripped. Press SPACE to skip ahead.');
      focusApp();
    });
  }
  // One header while a game runs in the runner (playtest 3 P2-1): the runner's red band keeps the title, READ and
  // MENU; the game's own band (runner.css .qr-game) keeps only its level dots, and its "G MENU" keycap goes, since
  // G is the runner's menu. The game's sound switch is gone from its band: the G menu's Sound rows set the shared sound.
  function oneHeader(box) {
    for (const k of box.querySelectorAll('.s25-tkey')) {
      const cap = k.querySelector('.s25-key');
      if (cap && /^G$/i.test(cap.textContent.trim())) k.hidden = true;
    }
  }
  // The play-done card (review P2-7): the guide, big, says what the crew just showed (the game's last `after`
  // line, or play.showed); the stars come with a legend in words; PLAY AGAIN is a quiet link beside the GO button.
  function donePanel(result) {
    if (handle) { handle.destroy(); handle = null; }
    stage.textContent = '';
    const n = Math.max(0, Math.min(3, Math.round(Number(result && result.stars) || 0)));
    const again = link('Play again', () => mount());
    const next = btn(isRemix ? 'On to REFLECT →' : 'On to REMIX →', () => nextBeat(), 'btn--go');
    next.prepend(keycap('space'));
    const stars = h('div', { class: 'qx-stars', role: 'img', 'aria-label': `${n} of 3 stars` },
      [1, 2, 3].map((k) => h('span', { class: 'qx-star' + (k <= n ? ' is-on' : ''), style: `animation-delay:${0.15 * k}s`, 'aria-hidden': 'true' }, '★')));
    const words = starWords();
    const legend = h('ol', { class: 'qx-starkey', 'aria-label': 'What the stars mean' }, words.map((w, k) =>
      h('li', { class: k < n ? 'is-on' : '' }, h('span', { class: 'qx-starkey__stars', 'aria-hidden': 'true' }, '★'.repeat(k + 1)), h('span', {}, w))));
    const line = isRemix ? 'You made it your own.' : showedLine();
    const card = h('div', { class: 'qx-card qx-done' }, ribbon(isRemix ? 'REMIX DONE!' : 'PLAY DONE!', 'qx-msg__tag'),
      h('div', { class: 'qx-done__guide' },
        line ? h('div', { class: 'qx-bubble qx-bubble--up qx-done__said is-pop' }, h('span', { class: 'qx-done__kicker' }, isRemix ? '' : 'You just showed:'), h('p', {}, line)) : null,
        h('div', { class: 'qx-pop-in', html: face(guideOf(), 'proud', 320) })),
      h('div', { class: 'qx-done__body' },
        h('h2', { class: 'qx-shout' }, isRemix ? 'Nice remix!' : 'You beat it!'), stars, legend,
        h('div', { class: 'qx-navrow' }, again, grow(), next)));
    stage.append(h('div', { class: 'qx qx-center qx-donewrap' }, card));
    if (!reduced()) confetti(card);
    // Ting (docs §2.6) + one rising tick per star as each one stamps down (.qx-star.is-on lands ~0.33 s after its
    // 0.15 s × k delay), the last of three a `star`; a spark burst on each; the bed blooms for two bars.
    reading('beat', false);
    musicState('game2');
    stinger('starEarned', { bloom: true });
    if (audio && audio.ctx) for (let k = 1; k <= n; k++) sfx.play(k === 3 ? 'star' : 'count', { i: k + 1, at: audioNow() + 0.15 * k + 0.33 });
    sparkStars(stars, '.qx-star.is-on', (k) => 0.15 * (k + 1) + 0.33);
    choices = new Choices([again, next], { start: 1 });
    speak(line);
    focusApp();
  }

  let remixTimer = 0;
  if (isRemix) remixIntro();
  else {
    mount();
  }
  // REMIX (review P2-4): pickable idea tiles (arrows move the pick, the picked tile lifts, the rest dim), each with
  // an icon by type, and ONE lime button that changes with the pick: DO IT AT YOUR TABLE starts a sand timer
  // (no penalty) and becomes WE MADE IT!; MAKE IT IN THE GAME mounts the game's remix.
  function remixIntro() {
    const r = quest.remix || {};
    const mins = Math.max(1, Number(r.minutes) || 10);
    const ideas = (r.prompts || []).map((text) => ({ text, kind: remixKind(text) }));
    if (r.inGame) ideas.push({ text: r.inGame, kind: 'game' });
    let pick = 0, doing = false;
    const tiles = ideas.map((idea, k) => {
      const t = h('button', { type: 'button', class: 'qx-rtile', style: `--k:${k}`, 'aria-pressed': 'false', onclick: () => { if (!doing) select(k); } },
        h('span', { class: 'qx-rtile__icon', html: art.remixIcon(idea.kind) }),
        h('span', { class: 'qx-rtile__kind' }, REMIX_KIND[idea.kind]), h('span', { class: 'qx-rtile__text' }, idea.text));
      // Only a real mouse move picks a tile: a tile that shifts under a still cursor (the picked tile lifts) must not
      // steal the pick back from the arrow keys.
      t.addEventListener('pointermove', (e) => { if (!doing && e.mmwMoved && pick !== k) select(k, false); });
      return t;
    });
    const go_ = btn('', () => primary(), 'btn--go qx-remix__go is-sel');      // SPACE always presses it
    const skip = link('Skip the remix', () => nextBeat());
    const timer = h('div', { class: 'qx-timer', hidden: true, role: 'timer', 'aria-label': `About ${mins} minutes`, style: `--dur:${mins * 60}s` },
      h('div', { class: 'qx-timer__glass', html: art.sandTimer() }), h('span', { class: 'qx-timer__label' }, `${mins} min`));
    const lead = h('p', { class: 'qx-read' }, ideas.length > 1 ? 'Pick one idea.' : 'Try this with your crew.');
    const word = 'REMIX!'.split('').map((ch, k) => h('span', { style: `--k:${k}` }, ch));
    const grid = h('div', { class: 'qx-rtiles', style: `--n:${Math.min(2, Math.max(1, ideas.length))}` }, tiles);
    stage.append(h('section', { class: 'qx qx-remix' },
      h('div', { class: 'qx-remix__head' },
        h('div', { class: 'qx-remix__guide qx-pop-in', html: face(guideOf(), 'happy', 170) }),
        h('div', { class: 'qx-remix__words' }, ribbon(`YOUR TURN · about ${mins} min`), h('h2', { class: 'qx-candyword', 'aria-label': 'Remix!' }, word), lead),
        timer),
      grid, h('div', { class: 'qx-navrow' }, skip, grow(), go_)));
    musicState('game1'); reading('beat', true);
    function label() {
      go_.textContent = doing ? 'We made it! ✓' : ideas[pick] && ideas[pick].kind === 'game' ? 'Make it in the game →' : 'Do it at your table →';
      go_.prepend(keycap('space'));
    }
    function select(k, say = true) {
      if (!ideas.length) return;
      const was = pick;
      pick = (k + ideas.length) % ideas.length;
      tiles.forEach((t, j) => { t.classList.toggle('is-picked', j === pick); t.setAttribute('aria-pressed', String(j === pick)); });
      grid.classList.add('has-pick');
      label();
      if (say && was !== pick) { sfx.play('menuMove', { i: pick }); speak(ideas[pick].text); }
    }
    function primary() {
      if (!ideas.length || doing) { markBeat('remix'); nextBeat(); return; }
      if (ideas[pick].kind === 'game') { mount(); return; }
      doing = true;
      grid.classList.add('is-doing');
      timer.hidden = false;
      replay(timer, 'is-run');
      lead.textContent = 'Go! Show your crew when it is done.';
      label();
      sfx.good();
      clearTimeout(remixTimer);
      remixTimer = setTimeout(() => { toast('Time! Show your remix to your crew.', 4000); sfx.play('bell'); }, mins * 60000);
    }
    select(0, false);
    if (!ideas.length) label();
    choices = {
      key(n) {
        if (n === 'space' || n === 'click') { go_.click(); return true; }      // the click plays its sound
        if (doing || !ideas.length) return false;
        const cols = Math.min(2, ideas.length);                 // the 2×2 grid (playtest 3 P2-3)
        if (n === 'right') select(pick + 1); else if (n === 'left') select(pick - 1);
        else if (n === 'down') select(Math.min(pick + cols, ideas.length - 1)); else if (n === 'up') select(Math.max(pick - cols, 0));
        else return false;
        return true;
      },
    };
    speak(ideas[0] ? ideas[0].text : '');
  }

  return {
    test: { done: (stars = 3) => donePanel({ stars }) },     // screenshot hook: __runner.view.test.done(2)
    get game() { return handle; },
    key(n) { return choices ? choices.key(n === 'click' ? 'space' : n) : false; },
    hint() {
      if (handle && handle.failed) { toast('This game is not ready yet. Press SPACE to skip ahead.', 4000); return; }
      const hb = document.querySelector('.mmk-iconbtn--hint');
      if (handle && hb && !hb.hidden) hb.click(); else toast(play.pitch || 'Try the controls shown on the card.', 4000);
    },
    menu: () => ({ child: handle && handle.failed ? [[skipLabel.replace(' →', ''), skip]] : [], teacher: [] }),
    pause() { handle && handle.pause(); },
    resume() { handle && handle.resume(); },
    destroy() { clearInterval(doneTimer); clearTimeout(remixTimer); if (handle) handle.destroy(); handle = null; },
  };
}
// A remix idea's type, for its icon (review P2-4): leave a bug · make one for a friend · swap a material · try it.
const REMIX_KIND = { bug: 'Leave a bug', friend: 'For a friend', swap: 'Swap it', try: 'Try it', game: 'In the game' };
function remixKind(text) {
  const t = String(text);
  if (/\bbug\b|exactly one gap|unfair|hide one/i.test(t)) return 'bug';
  if (/friend|another crew|next crew|teach/i.test(t)) return 'friend';
  if (/\bswap|something else|new bridge|different|mystery thing|change/i.test(t)) return 'swap';
  return 'try';
}
/** The play-done line: play.showed, else the last `after` line in the game's levels (not its remix). */
function showedLine() {
  if (typeof play.showed === 'string' && play.showed.trim()) return play.showed.trim();
  let last = '';
  (function walk(o, key) {
    if (key === 'remix' || !o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach((x) => walk(x)); return; }
    for (const [k, v] of Object.entries(o)) { if (k === 'after' && typeof v === 'string') last = v; else walk(v, k); }
  })(play.config || play.levels || {});
  return last;
}
/** What 1, 2 and 3 stars mean, in a child's words (play.starWords; a plain default otherwise). */
function starWords() {
  const w = Array.isArray(play.starWords) && play.starWords.length === 3 ? play.starWords : null;
  return w || ['you finished', 'you did it carefully', 'you did it like an expert'];
}
const Play = (stage) => GameBeat(stage, 'play');
const Remix = (stage) => GameBeat(stage, 'remix');

// ── REFLECT: journal → 3 exit-ticket items → reward ─────────────────────────────────────────────────
function Reflect(stage) {
  const r = quest.reflect || {};
  const items = (Array.isArray(r.exitTicket) ? r.exitTicket : []).slice(0, 3);
  const answers = [];
  let part = 'journal', choices = null, saveTimer = 0, area = null;
  const rec0 = record();
  const guide = guideOf();
  // The guide character + a speech bubble: every REFLECT screen opens with one.
  const ask = (mood, text, cls = '') => {
    const fig = h('div', { class: 'qx-ask__face qx-pop-in', html: face(guide, mood, 220) });
    return { fig, el: h('div', { class: 'qx-ask ' + cls }, fig, h('div', { class: 'qx-bubble qx-bubble--side is-pop' }, cast ? h('span', { class: 'qx-bubble__name', html: cast.chip(guide) }) : null, h('p', {}, text))) };
  };

  // The journal (review P2-5): the guide asks ONE question in the first person; "Type it" and "Paper" are equal
  // choices up front (the kit has no letter keys); an optional journal.model shows as a faded "Like this:" card
  // that steps aside on the first keystroke.
  function journal() {
    part = 'journal';
    stage.textContent = '';
    const j = r.journal || {};
    area = h('textarea', { class: 'qx-journal', maxlength: String(JOURNAL_MAX), rows: '3', 'aria-label': 'Your journal',
      placeholder: 'Pick a sentence starter, or just start writing…' });
    area.value = rec0.journal || '';
    let mode = rec0.paper ? 'paper' : area.value.trim() ? 'type' : '';
    const persist = () => { clearTimeout(saveTimer); save.setJournal(quest.id, area.value, { paper: mode === 'paper' }); };
    const model = j.model ? h('div', { class: 'qx-model' }, h('b', {}, 'Like this:'), h('span', {}, j.model)) : null;
    area.addEventListener('input', () => { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 600); if (model) model.classList.add('is-gone'); });
    area.addEventListener('blur', persist);
    // A soft keycap clack per key while typing (docs §3.3 `type`); Enter rings Quill's little typewriter bell.
    area.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.key.length === 1 || e.key === 'Enter' || e.key === 'Backspace') sfx.play('type', { k: e.key === ' ' ? 'space' : e.key === 'Enter' ? 'enter' : undefined });
    });
    // Playtest 3 P0-1: the text box never takes the keys by itself. Only a real mouse click / touch puts the cursor in
    // it (a SPACE-made click has detail 0). Inside it, Esc, Tab, or ↓ on the last line leave it, onto DONE.
    const leaveBox = () => { area.blur(); focusApp(); if (choices && choices.list) choices.select(choices.list.indexOf(doneBtn)); };
    area.addEventListener('keydown', (e) => {
      const atEnd = area.selectionStart === area.value.length && area.selectionEnd === area.value.length;
      if (e.key === 'Escape' || e.key === 'Tab' || (e.key === 'ArrowDown' && atEnd)) { e.preventDefault(); e.stopPropagation(); leaveBox(); }
    });
    const byPointer = (e) => !!(e && e.detail > 0);
    const intoBox = () => { area.focus(); area.setSelectionRange(area.value.length, area.value.length); };
    const chips = (j.frames || []).map((f, k) => h('button', { type: 'button', class: 'qx-frame', style: `--k:${k}`, onclick: (e) => {
      setMode('type', false);
      area.value = (area.value.trim() ? area.value.trimEnd() + '\n' : '') + f + ' ';
      persist();
      if (model) model.classList.add('is-gone');
      if (byPointer(e)) intoBox();
    } }, f));
    const KEYS_ICON = '<svg viewBox="0 0 48 32" aria-hidden="true"><rect x="2" y="2" width="44" height="28" rx="6" fill="#fff" stroke="currentColor" stroke-width="3"/><path d="M9 10h4M17 10h4M25 10h4M33 10h6M9 17h4M17 17h4M25 17h4M33 17h6M14 24h20" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
    const PAPER_ICON = '<svg viewBox="0 0 48 32" aria-hidden="true"><path d="M8 2h22l8 8v20H8z" fill="#fff" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M14 13h16M14 19h16M14 25h10" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M44 4l-12 18-4 3 1-5 12-18z" fill="#ffcf33" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>';
    const modeBtn = (m, icon, label) => h('button', { type: 'button', class: `qx-jmode qx-jmode--${m}`, 'aria-pressed': 'false', onclick: (e) => setMode(m, true, byPointer(e)) },
      h('span', { class: 'qx-jmode__icon', html: icon }), h('span', {}, label));
    const typeBtn = modeBtn('type', KEYS_ICON, 'Type it'), paperBtn = modeBtn('paper', PAPER_ICON, 'Paper');
    const paperNote = h('p', { class: 'qx-papernote' }, 'Write it on paper. Then show your teacher.');
    const typeBox = h('div', { class: 'qx-typebox' }, area);
    const typeHelp = h('p', { class: 'qx-help' }, 'Click the box to type. ', keycap('↓'), ' leaves it. It saves by itself.');
    const doneBtn = btn('Done →', () => {
      persist();
      if (!mode) { toast('Pick “Type it” or “Paper” first.', 3200); sfx.miss(); return; }
      if (mode === 'type' && !area.value.trim()) { toast('Write one sentence, or pick “Paper”.', 3200); sfx.miss(); return; }
      ticket(0);
    }, 'btn--go');
    function setMode(m, focus = true, typeNow = false) {
      mode = m;
      typeBtn.setAttribute('aria-pressed', String(m === 'type'));
      paperBtn.setAttribute('aria-pressed', String(m === 'paper'));
      typeBox.hidden = typeHelp.hidden = m !== 'type';
      paperNote.hidden = m !== 'paper';
      if (m === 'paper' && focus) { sfx.good(); toast('Great! Show your page to your teacher.'); }
      persist();
      if (m === 'type' && focus && typeNow) intoBox();
      if (m && choices && choices.list) choices.select(choices.list.indexOf(doneBtn));
    }
    const a = ask('happy', j.prompt || 'What did you notice?', 'qx-ask--j');
    stage.append(h('section', { class: 'qx qx-reflect' }, ribbon('REFLECT · JOURNAL', 'qx-reflect__tag'), a.el,
      h('div', { class: 'qx-card qx-notebook' },
        h('div', { class: 'qx-jmodes', role: 'group', 'aria-label': 'How will you answer?' }, typeBtn, paperBtn, model),
        h('div', { class: 'qx-frames' }, chips), typeBox, paperNote,
        h('div', { class: 'qx-navrow' }, typeHelp, grow(), doneBtn))));
    // Start on PAPER (a keys-only child can always write on paper and go on); a journal already begun starts on DONE.
    choices = new Choices([typeBtn, paperBtn, ...chips, doneBtn], { start: mode ? chips.length + 2 : 1 });
    typeBox.hidden = typeHelp.hidden = mode !== 'type';
    paperNote.hidden = mode !== 'paper';
    typeBtn.setAttribute('aria-pressed', String(mode === 'type'));
    paperBtn.setAttribute('aria-pressed', String(mode === 'paper'));
    speak(j.prompt);
  }

  const TILE = ['#b6f25c', '#ffd21a', '#ff9450', '#9be8bb'];   // clip hi steps (ink text on each)
  // A reveal is shown to the child only when it is written for the child: a clause that finishes
  // "You may have been …" (it starts with an -ing word). Teacher tags ("single-wire idea") never show (P1-4).
  const childReveal = (r) => (typeof r === 'string' && /^[a-z]+ing\b/i.test(r.trim()) && r.trim().split(/\s+/).length >= 3 ? r.trim().replace(/[.]$/, '') : '');
  function ticket(k) {
    if (k >= items.length) return reward();
    part = 'ticket';
    stage.textContent = '';
    const it = items[k];
    const fb = h('div', { class: 'qx-feedback', 'aria-live': 'polite' });
    // Show choices in a shuffled order (research 03 §6; most authored answers are index 0). The shuffle is seeded by
    // the question text so every child, screenshot and test sees the same order. opts[] stays in JSON order.
    const n = (it.choices || []).length;
    const order = [...Array(n).keys()];
    let seed = [...String(it.q)].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7);
    for (let j = n - 1; j > 0; j--) { seed = (seed * 1103515245 + 12345) >>> 0; const r = seed % (j + 1); [order[j], order[r]] = [order[r], order[j]]; }
    const opts = (it.choices || []).map((ch, i) => h('button', { type: 'button', class: 'qx-tile', style: `--tile:${TILE[order.indexOf(i) % 4]};--k:${order.indexOf(i)}`, onclick: () => answer(i) },
      h('span', { class: 'qx-tile__letter' }, 'ABCD'[order.indexOf(i)] || String(order.indexOf(i) + 1)), h('span', { class: 'qx-tile__text' }, ch)));
    const shown = order.map(i => opts[i]);
    const grid = h('div', { class: 'qx-tiles' }, shown);
    const a = ask('puzzled', it.q, 'qx-ask--q');
    const sec = h('section', { class: 'qx qx-reflect qx-ticket' }, ribbon(`EXIT TICKET · ${k + 1} OF ${items.length}`, 'qx-reflect__tag'), a.el, grid, fb);
    stage.append(sec);
    choices = new Choices(shown, { cols: 2, start: -1 });          // nothing picked yet: the first arrow picks (P2-15)
    speak(it.q);
    pick = (i) => answer(i);
    let tries = 0, finished = false;
    function answer(i) {
      if (finished || opts[i].disabled) return;
      tries++;
      if (tries === 1) answers[k] = i;          // the teacher's record: the child's first idea
      const ok = i === it.answer;
      if (!ok && tries === 1) return lookAgain(i);
      finished = true;
      opts.forEach((o) => o.classList.remove('is-sel'));
      opts.forEach((o, j) => { o.disabled = true; if (j === it.answer) o.classList.add('is-right'); if (j === i && !ok) o.classList.add('is-wrong'); if (j === i) replay(o, 'is-flip'); if (j !== i && j !== it.answer) o.classList.add('is-dim'); });
      const reveal = ok ? '' : childReveal(Array.isArray(it.reveals) ? it.reveals[i] : '');
      if (ok) sfx.play(tries === 1 ? 'great' : 'good'); else sfx.miss();
      a.fig.innerHTML = face(guide, ok ? 'proud' : 'happy', 220);
      replay(a.fig, ok ? 'is-cheer' : 'is-think');
      if (ok && !reduced()) confetti(sec);
      grid.classList.add('is-answered');
      sec.classList.add('is-answered');
      const next = btn(k < items.length - 1 ? 'Next question →' : 'See your reward →', () => ticket(k + 1), 'btn--go');
      fb.textContent = '';
      fb.className = 'qx-feedback qx-card ' + (ok ? 'is-ok' : 'is-off');
      const pic = it.show ? art.modelArt(it.show) : ok ? art.burst('YES!', '#8ec640', '#173300', 12) : art.whyArt();
      fb.append(h('div', { class: 'qx-feedback__icon' + (it.show ? ' is-model' : ''), html: pic }),
        h('div', { class: 'qx-feedback__text' },
          h('p', { class: 'qx-feedback__head' }, ok ? (tries === 1 ? 'You got it!' : 'Yes! You found it.') : 'Here is the answer'),
          reveal ? h('p', { class: 'qx-feedback__reveal' }, `You may have been ${reveal}.`) : null,
          h('p', {}, it.why || '')),
        h('div', { class: 'qx-feedback__nav' }, next));
      replay(fb, 'is-pop');
      choices = new Choices([next]);
      try { fb.scrollIntoView({ block: 'nearest' }); } catch { /* old browsers */ }
      speak((ok ? 'Yes! ' : '') + (reveal ? `You may have been ${reveal}. ` : '') + (it.why || ''));
    }
    // First wrong pick: that tile shakes and dims, the guide gives a look-again cue, the child picks again (P1-4a).
    function lookAgain(i) {
      const o = opts[i];
      o.disabled = true;
      o.classList.add('is-wrong', 'is-tried');
      replay(o, 'is-shake');
      sfx.miss();
      a.fig.innerHTML = face(guide, 'puzzled', 220);
      replay(a.fig, 'is-think');
      fb.textContent = '';
      fb.className = 'qx-feedback qx-card is-nudge';
      const cue = it.nudge || 'Read every choice again. Picture the model.';
      fb.append(h('div', { class: 'qx-feedback__icon', html: art.whyArt() }),
        h('div', { class: 'qx-feedback__text' }, h('p', { class: 'qx-feedback__head' }, 'Look again!'), h('p', { class: 'qx-feedback__cue' }, cue)));
      replay(fb, 'is-pop');
      opts.forEach((x) => x.classList.remove('is-sel'));
      const left = shown.filter((x) => !x.disabled);
      choices = new Choices(left, { start: 0 });
      speak(`Look again. ${cue}`);
    }
  }

  function reward() {
    part = 'reward';
    stage.textContent = '';
    const right = items.map((it, i) => answers[i] === it.answer);
    const score = right.filter(Boolean).length;
    const rec = record();
    // PLAY must be done first — except in-world lessons, where the world records PLAY before opening REFLECT.
    const canFinish = rec.beats.play || playWhere === 'world';
    const rw = quest.reward || {};
    if (canFinish) {
      const out = save.completeQuest(quest.id, { ticket: answers, ticketScore: score, journal: area ? area.value : undefined });
      renderStepper();
      post('complete', { stars: out ? out.stars : rec.stars });
    } else {
      save.setJournal(quest.id, area ? area.value : rec.journal);
    }
    // Below 2 of 3, the loud button is TRY THE TICKET AGAIN and finishing is quiet (P1-5).
    const retry = items.length && score < Math.min(2, items.length);
    // PLAY still to do: GO TO PLAY is the one loud button (playtest 3 P2-14); the ticket retry stays quiet.
    const again = btn('Try the ticket again', () => { answers.length = 0; ticket(0); }, retry && canFinish ? 'btn--go' : 'btn--quiet');
    const close = retry ? link(inFrame ? 'Back to the world' : 'Done for now', () => post('close')) : btn(inFrame ? 'Back to the world →' : 'Done →', () => post('close'), 'btn--go');
    // A reflect-only link (?beat=reflect) has no PLAY beat on the page: GO TO PLAY opens the full lesson at PLAY.
    const toPlay = btn('Go to PLAY →', () => {
      if (!onlyBeat) { go('play'); return; }
      const p = new URLSearchParams(location.search); p.set('beat', 'play');
      location.assign(`${location.pathname}?${p}`);
    }, 'btn--go');
    const guideLine = String(rw.line || '').replace(/^\s*\w+:\s*/, '').replace(/^'|'$/g, '');
    const cap = rw.keycap || path.glyph;
    const chip = saveCodeChip();
    const stubs = h('div', { class: 'qx-stubs', role: 'img', 'aria-label': `Exit ticket: ${score} of ${items.length} right the first time` },
      right.map((ok, i) => h('span', { class: 'qx-stub ' + (ok ? 'is-ok' : 'is-miss'), style: `--k:${i}` },
        h('small', {}, String(i + 1)), h('b', { 'aria-hidden': 'true' }, ok ? '✓' : ''))));
    const card = h('div', { class: 'qx-card qx-reward' },
      ribbon(canFinish ? 'QUEST COMPLETE!' : 'ALMOST THERE', 'qx-msg__tag'),
      h('div', { class: 'qx-reward__cap' + (String(cap).length > 2 ? ' is-wide' : ''), 'aria-label': `Keycap ${cap}` }, loopGlyph(cap) ? h('span', { class: 'qx-reward__top', html: art.loopGlyph() }) : h('span', { class: 'qx-reward__top' }, cap)),
      h('div', { class: 'qx-reward__body' },
        h('div', { class: 'qx-kicker' }, canFinish ? 'You earned' : 'Finish PLAY to earn'),
        h('h2', { class: 'qx-shout' }, rw.name || quest.title),
        h('div', { class: 'qx-stubrow' }, h('span', { class: 'qx-stubrow__label' }, 'Exit ticket'), stubs),
        canFinish ? null : h('p', { class: 'qx-notyet' }, 'Then your segment of the Great Loop lights up.'),
        chip ? h('div', { class: 'qx-codeline' }, h('span', {}, 'Write this down:'), chip) : null,
        h('div', { class: 'qx-navrow' }, ...(canFinish ? (retry ? [again, close] : [again, grow(), close]) : [again, grow(), toPlay]))),
      h('div', { class: 'qx-reward__guide' }, h('div', { class: 'qx-bubble qx-bubble--up is-pop' }, h('p', {}, !canFinish ? 'Play the game, then it is yours!' : retry ? 'Let us look again together!' : guideLine || 'You did it!')),
        h('div', { class: 'qx-pop-in', html: face(guide, retry ? 'happy' : 'proud', 220) })));
    stage.append(h('div', { class: 'qx qx-center' }, card));
    if (canFinish && !retry && !reduced()) { confetti(card, 48); setTimeout(() => confetti(card, 30), 500); }
    // The reward card: "Everything Is a Key" (the `finish` stinger, docs §2.6) when the quest is done, the bed blooming
    // under it; a kind plink-plink when the ticket wants another look; a papery pop when PLAY is still to do.
    reading('beat', false);
    musicState('game3');
    if (canFinish && !retry) stinger('finish', { bloom: true });
    else if (canFinish) sfx.good();
    else sfx.play('cardOpen');
    const primary = canFinish ? (retry ? again : close) : toPlay;
    const list = [chip, again, retry ? null : close, toPlay].filter((b) => b && b.isConnected && b.tagName === 'BUTTON');
    choices = new Choices(list, { start: Math.max(0, list.indexOf(primary)) });
    speak(!canFinish ? 'Almost there! Play the game, then it is yours.' : retry ? 'Let us look again together. Try the ticket again.' : guideLine);
  }

  let pick = null;
  journal();
  return {
    // test hooks for screenshots: __runner.view.test.ticket(k) · .pick(choiceIndex) · .reward([answers])
    test: { ticket, pick: (i) => pick && pick(i), reward: (ans = []) => { answers.splice(0, answers.length, ...ans); reward(); } },
    key(n) {
      if (document.activeElement === area) return false;      // typing: the keys belong to the text box
      return choices ? choices.key(n === 'click' ? 'space' : n) : false;
    },
    hint() { toast(part === 'ticket' ? 'Read every choice. Picture the model in your head.' : 'Start with a sentence starter.', 3500); },
    get part() { return part; },
    destroy() { clearTimeout(saveTimer); if (area) save.setJournal(quest.id, area.value); },
  };
}

// ── the save code (DR-28): see it (G menu, pit stop, reward), or put one in with arrows + SPACE ───────
// A child copies 12 characters onto paper; on any computer they pick the letters on the keypad below
// (arrows + SPACE, a Makey Makey is enough) or just type. Pasting a long MMW1 teacher code works too.
function saveCodeChip() {
  const code = save.shortCode();
  if (!code) return null;
  return h('button', { type: 'button', class: 'qx-savecode', onclick: () => openCode('show'), 'aria-label': `Your save code: ${code.split('').join(' ')}. Show it big.` },
    h('span', { class: 'qx-savecode__label' }, 'Save code'), h('b', { class: 'qx-savecode__code' }, code));
}
const codeTiles = (text, slots = false) => h('div', { class: 'qr-code__tiles' + (slots ? ' is-slots' : ''), 'aria-hidden': 'true' },
  [0, 1, 2].map((g) => h('span', { class: 'qr-code__group' }, [0, 1, 2, 3].map((k) => {
    const i = g * 4 + k;
    return h('span', { class: 'qr-code__ch' + (slots && i === text.length ? ' is-next' : '') + (slots && i < text.length ? ' is-in' : '') }, text[i] || '');
  }))));

let codePanel = null;
function openCode(mode = 'show') {
  if (codePanel) closeCode(false);
  if (view && view.pause) view.pause();
  const card = h('div', { class: 'qx-card qr-code', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'qr-code-title' });
  const veil = h('div', { class: 'qr-veil qx qr-codeveil' }, card);
  veil.addEventListener('click', (e) => { if (e.target === veil) closeCode(); });
  document.body.append(veil);
  sfx.play('cardOpen'); reading('code', true);
  let choices = null, typed = '', note = null;
  const panel = { el: veil, mode, key: (n) => (choices ? choices.key(n === 'click' ? 'space' : n) : false) };
  codePanel = panel;

  const head = (text) => h('h2', { id: 'qr-code-title', class: 'qr-menu__head' }, text);
  const crewLine = (c) => h('p', { class: 'qr-code__crew' }, h('span', { class: 'qr-code__avatar', 'aria-hidden': 'true' }, c.avatar), c.name);

  function show() {
    panel.mode = 'show';
    card.textContent = '';
    const code = save.shortCode();
    const crew = save.current();
    const enter = btn('Enter a code', () => enter_(), 'btn--quiet');
    const done = btn('Done', () => closeCode(), 'btn--go');
    card.append(head('Your save code'));
    if (code && crew) {
      card.append(crewLine(crew), h('div', { class: 'qr-code__big', role: 'img', 'aria-label': `Save code ${code.split('').join(' ')}` }, codeTiles(code.replace(/-/g, ''))),
        h('p', { class: 'qx-read' }, 'Copy it onto paper. On any computer, pick “Enter a code” and put it in. Your crew and your quests come back.'),
        h('p', { class: 'qx-dim' }, 'Journals stay on this computer. Your teacher can keep a full backup.'),
        ...(save.persistent ? [] : [h('p', { class: 'qx-notyet' }, 'This computer cannot save right now. Copy your code before you close the quest!')]));
    } else {
      card.append(h('p', { class: 'qx-read' }, 'No crew yet. Finish one beat and your code appears here.'));
    }
    card.append(h('div', { class: 'qx-navrow' }, enter, grow(), done));
    choices = new Choices([enter, done], { start: 1 });
    speak(code ? `Your save code is ${code.split('').join(' ')}` : '');
  }

  function enter_() {
    panel.mode = 'enter';
    typed = '';
    card.textContent = '';
    const slots = h('div', { class: 'qr-code__big' });
    note = h('p', { class: 'qr-code__note', 'aria-live': 'polite' });           // empty until there is news (P3-7)
    const keys = [...SHORT_ALPHABET].map((ch) => h('button', { type: 'button', class: 'qr-key', onclick: () => add(ch) }, ch));
    const del = btn('⌫ Delete', () => back(), 'btn--quiet qr-key--wide');
    const cancel = btn('Cancel', () => show(), 'btn--quiet qr-key--wide');
    const go = btn('Bring my crew back', () => submit(), 'btn--go qr-key--go');
    card.append(head('Enter a code'), slots, h('div', { class: 'qr-keypad' }, keys), h('div', { class: 'qx-navrow qr-keypad__row' }, del, cancel, grow(), go), note,
      h('p', { class: 'qx-help' }, 'Arrows to pick · ', keycap('space'), ' to press · or type on the keyboard'));
    choices = new Choices([...keys, del, cancel, go], { cols: 7 });
    const paint = () => { slots.textContent = ''; slots.append(codeTiles(typed, true)); go.disabled = typed.length < SHORT_LENGTH; };
    function add(ch) {
      if (typed.length >= SHORT_LENGTH) { say('That is all 12. Press “Bring my crew back”.', true); return; }
      typed += ch; paint(); sfx.play('type');
      if (typed.length === SHORT_LENGTH) choices.select(choices.list.indexOf(go));
    }
    function back() { typed = typed.slice(0, -1); paint(); }
    function say(text, bad = false) { note.textContent = text; note.classList.toggle('is-bad', bad); if (bad) sfx.miss(); }
    function submit(text = typed) {
      const res = save.importAnyCode(text);
      if (!res.ok) { say(res.message, true); speak(res.message); return; }
      sfx.play('unlock');                  // the crew's save opens up
      post('crew', { profile: res.id });
      renderStepper();
      card.textContent = '';
      const done = btn('Done', () => closeCode(), 'btn--go');
      card.append(head('Welcome back!'), crewLine(res), h('p', { class: 'qx-read' }, res.merged ? 'Your quests are back. Anything new on this computer is kept too.' : 'Your crew and your quests are back on this computer.'),
        h('div', { class: 'qx-navrow' }, grow(), done));
      choices = new Choices([done]);
      if (!reduced()) confetti(card);
      speak(`Welcome back, ${res.name}!`);
    }
    panel.type = (raw) => {
      const ch = cleanShortCode(raw);
      if (!ch) return;
      if (SHORT_ALPHABET.includes(ch)) add(ch);
      else say('Save codes never use O, I, L, 0 or 1. Look again at that letter.', true);
    };
    panel.back = back;
    panel.submit = () => (typed.length === SHORT_LENGTH ? submit() : say(`That is ${typed.length} of 12. Keep going.`, true));
    panel.paste = (text) => { if (/^\s*mmw1/i.test(text)) submit(text); else { for (const ch of cleanShortCode(text).slice(0, SHORT_LENGTH)) panel.type(ch); } };
    paint();
    speak('Enter your save code.');
  }
  if (mode === 'enter') enter_(); else show();
}
function closeCode(resume = true) {
  if (!codePanel) return;
  codePanel.el.remove();
  codePanel = null;
  reading('code', false);
  if (resume) sfx.play('cardClose');
  if (resume && view && view.resume) view.resume();
  focusApp();
}
// Typing on a real keyboard while the keypad is open: letters and digits go in, Backspace and Enter work.
window.addEventListener('keydown', (e) => {
  if (!codePanel || codePanel.mode !== 'enter' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Backspace') { e.preventDefault(); codePanel.back(); }
  else if (e.key === 'Enter') { e.preventDefault(); codePanel.submit(); }
  else if (e.key.length === 1 && /[a-z0-9]/i.test(e.key)) { e.preventDefault(); codePanel.type(e.key); }
});
window.addEventListener('paste', (e) => {
  if (!codePanel || codePanel.mode !== 'enter' || !codePanel.paste) return;
  e.preventDefault();
  codePanel.paste((e.clipboardData && e.clipboardData.getData('text')) || '');
});

// ── the menu (G) and the drawer (F) ─────────────────────────────────────────────────────────────────
// The child's menu is short (docs/design/12, ≤ 4 rows): Keep playing · Easier controls · Sound · My save code (or, inside
// the world, Close the quest: the world's own menu has the save code). BUILD adds "No kit today". Help is F and its
// button on the card; Read aloud is the READ button in the top bar: neither is repeated here. Jumps live in
// a TEACHER row that shows when G is held for 2 seconds (or the Menu button is held).
let menuChoices = null, teacherRow = null;
function openMenu({ teacher = false, again = false } = {}) {
  if (!$('qr-menu-veil').hidden) return closeMenu();
  if (view && view.pause) view.pause();
  const m = (view && view.menu && view.menu()) || { child: [], teacher: [] };
  const wrap = (fn) => () => { closeMenu(); fn(); };
  const child = [['▶ Keep playing', closeMenu], ['Easier controls', () => openEasy()], ...(audio ? [['Sound', () => openSound()]] : []),
    ...m.child.map(([l, fn]) => [l, wrap(fn)]),
    inFrame ? ['Close the quest', wrap(() => post('close'))] : ['My save code', wrap(() => openCode('show'))]];
  const jumps = [...m.teacher.map(([l, fn]) => [l, wrap(fn)])];
  if (!onlyBeat) for (const b of BEATS) if (b !== beat) jumps.push([`Go to ${BEAT_NAMES[b].toUpperCase()}`, wrap(() => go(b))]);
  jumps.push(['Enter a save code', wrap(() => openCode('enter'))]);
  const list = $('qr-menu-list');
  list.textContent = '';
  const childBtns = child.map(([label, fn], i) => btn(label, fn, 'qr-menu__item' + (i === 0 ? ' qr-menu__item--go' : '')));   // ONE main button (docs/design/12)
  const teachBtns = jumps.map(([label, fn]) => btn(label, fn, 'qr-menu__item qr-menu__item--teacher'));
  teacherRow = h('div', { class: 'qr-menu__teacher', hidden: true }, h('p', { class: 'qr-menu__sub' }, 'Teacher'), h('div', { class: 'qr-menu__jumps' }, teachBtns));
  teacherRow.btns = teachBtns;
  list.append(...childBtns, teacherRow);
  if (!again) sfx.play('cardOpen');
  reading('menu', true);
  $('qr-menu-veil').hidden = false;
  menuChoices = new Choices(childBtns);
  menuChoices.childBtns = childBtns;
  if (teacher) showTeacherRow();
}
function showTeacherRow() {
  if (!teacherRow || !menuChoices || !teacherRow.hidden) return;
  teacherRow.hidden = false;
  const i = menuChoices.i;
  menuChoices = new Choices([...menuChoices.childBtns, ...teacherRow.btns], { start: i });
  sfx.play('unlock');
}
// Easier controls (play/README.md): the same switches as a mini-game's own pause menu, saved for this device
// (motion also in the profile), applied at once to a mounted game. Arrows move, SPACE flips, Done goes back.
function openEasy(start = 0) {
  const list = $('qr-menu-list');
  list.textContent = '';
  const cur = loadA11y();
  const osStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const value = (key) => (key === 'motion' ? (cur.motion === 'reduced' || save.settings().motion === 'reduced' || osStill ? 'reduced' : 'full') : cur[key]);
  const change = (key, i) => {
    const v = key === 'motion' ? (value('motion') === 'reduced' ? 'full' : 'reduced') : nextA11yValue(key, cur[key]);
    saveA11y({ [key]: v });
    if (key === 'motion') save.setSetting('motion', v);
    const game = view && view.game && view.game.kit;
    if (game && game.setSetting) game.setSetting(key, v, { persist: false });
    openEasy(i);
  };
  const rows = A11Y_ROWS.map((row, i) => {
    const b = btn(`${row.label}: ${a11yWord(row.key, value(row.key))}`, () => change(row.key, i), 'qr-menu__item');
    b.title = row.help;
    b.setAttribute('aria-label', `${row.label}: ${a11yWord(row.key, value(row.key))}. ${row.help}`);
    return b;
  });
  rows.push(btn('Done', backToMenu, 'qr-menu__item'));
  list.append(h('p', { class: 'qr-menu__sub' }, 'Easier controls'), ...rows);
  teacherRow = null;
  menuChoices = new Choices(rows, { start });
  menuChoices.childBtns = rows;
}
// Sound (docs/design/09 §5.5): the shared rows (Music, Sounds, Quiet classroom, Fewer sounds, Mute all), saved for this
// device and heard at once by the whole tab (the world, this lesson, its game). Arrows move, ← → step a slider, SPACE
// steps it up (10 wraps to 0) or flips a switch; each change plays the row's own preview sound.
function openSound(start = 0) {
  const list = $('qr-menu-list');
  list.textContent = '';
  const cur = audio ? audio.settings : {};
  const change = (row, i, dir, wrap) => {
    if (!audio) return;
    audio.set({ [row.key]: nextSoundValue(row, audio.settings[row.key], dir, wrap) });
    if (!audio.muted) sfx.play(row.preview || 'menuSelect', row.preview === 'press' ? { key: 'up' } : undefined);
    openSound(i);
  };
  const rows = SOUND_ROWS.map((row, i) => {
    const word = soundWord(row, cur[row.key]);
    const b = btn(`${row.label}: ${word}`, () => change(row, i, 1, true), 'qr-menu__item');
    b.dataset.sfx = 'none';                       // the row's preview is its sound
    b.title = row.help;
    b.setAttribute('aria-label', `${row.label}: ${word}. ${row.help}`);
    return b;
  });
  rows.push(btn('Done', backToMenu, 'qr-menu__item'));
  list.append(h('p', { class: 'qr-menu__sub' }, 'Sound'), ...rows,
    h('p', { class: 'qr-menu__hint' }, keycap('left'), keycap('right'), ' change   ', keycap('space'), ' next'));
  teacherRow = null;
  menuChoices = new Choices(rows, { start });
  menuChoices.childBtns = rows;
  // ← → on a slider row change it instead of moving (the list is one column: ↑ ↓ still move).
  menuChoices.adjust = (dir) => {
    const row = SOUND_ROWS[menuChoices.i];
    if (!row || row.values[0] === false) return false;
    change(row, menuChoices.i, dir, false);
    return true;
  };
}
// "Done" in a sub-list (Easier controls, Sound): back to the main list, without the card closing and opening again.
function backToMenu() { $('qr-menu-veil').hidden = true; menuChoices = null; teacherRow = null; openMenu({ again: true }); }
function closeMenu() {
  if (!$('qr-menu-veil').hidden) { sfx.play('cardClose'); reading('menu', false); }
  $('qr-menu-veil').hidden = true;
  menuChoices = null;
  teacherRow = null;
  if (view && view.resume) view.resume();
  focusApp();
}
function openDrawer(title, body) {
  const d = $('qr-drawer');
  d.textContent = '';
  const close = btn('Close (F)', closeDrawer, 'btn--quiet');
  d.append(h('div', { class: 'qr-drawer__head' }, h('h2', { id: 'qr-drawer-title' }, title), close), h('div', { class: 'qr-drawer__body' }, ...body));
  if (d.hidden) { sfx.play('cardOpen'); reading('drawer', true); }
  d.hidden = false;
}
function closeDrawer() {
  const d = $('qr-drawer');
  if (!d.hidden) { sfx.play('cardClose'); reading('drawer', false); }
  d.hidden = true;
}
function toggleRead() {
  readAloud = !readAloud;
  save.setSetting('readAloud', readAloud);
  $('qr-read').setAttribute('aria-pressed', String(readAloud));
  toast(readAloud ? 'Read aloud is ON' : 'Read aloud is OFF');
  if (!readAloud) sfx.stopSpeech();
}
$('qr-read').setAttribute('aria-pressed', String(readAloud));
$('qr-read').addEventListener('click', toggleRead);
// Menu button: a click opens the child's menu; holding it 2 s opens it with the TEACHER row.
let menuHold = 0, menuHeld = false;
$('qr-menu').addEventListener('pointerdown', () => { menuHeld = false; clearTimeout(menuHold); menuHold = setTimeout(() => { menuHeld = true; if ($('qr-menu-veil').hidden) openMenu({ teacher: true }); else showTeacherRow(); }, 2000); });
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('qr-menu').addEventListener(ev, () => clearTimeout(menuHold));
$('qr-menu').addEventListener('click', () => { if (menuHeld) { menuHeld = false; return; } openMenu(); });
$('qr-menu-veil').addEventListener('click', (e) => { if (e.target === $('qr-menu-veil')) closeMenu(); });

// ── input ───────────────────────────────────────────────────────────────────────────────────────────
const keys = createKeys(window);
// A mounted game owns the keys, unless it is showing the "not ready" card (then the runner drives its buttons).
const gameActive = () => !!(view && view.game && !view.game.destroyed && !view.game.failed);
let gHold = 0;
keys.any((name, type) => {
  if (name === 'g' && type === 'up') { clearTimeout(gHold); return; }
  if (type !== 'down') return;
  if (codePanel) {                                // the save-code card owns the keys while it is open
    if (['up', 'down', 'left', 'right', 'space', 'click'].includes(name)) codePanel.key(name);
    else if (name === 'g' && codePanel.mode === 'show') closeCode();
    return;
  }
  // A BUILD card that is waiting for F or G from the board (back keys) gets them before the menu / hint do.
  if (!menuChoices && !gameActive() && view && view.wantsKey && view.wantsKey(name)) { view.key(name); return; }
  if (name === 'g') {
    // Press G: the child's menu. Keep holding it for 2 s: the TEACHER row (jumps between beats) appears.
    if (menuChoices) { closeMenu(); return; }
    openMenu();
    clearTimeout(gHold);
    gHold = setTimeout(() => { if (keys.isDown('g')) showTeacherRow(); }, 2000);
    return;
  }
  if (menuChoices) {
    if ((name === 'left' || name === 'right') && menuChoices.adjust && menuChoices.adjust(name === 'right' ? 1 : -1)) return;
    menuChoices.key(name); return;
  }
  if (gameActive()) return;                       // the mini-game owns every other key
  if (name === 'f') { if (!$('qr-drawer').hidden) closeDrawer(); else if (view && view.hint) view.hint(); return; }
  if (view && view.key) view.key(name);
});
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.target.tagName === 'TEXTAREA') return;
  if (codePanel) closeCode();
  else if (menuChoices) closeMenu();
  else if (!$('qr-drawer').hidden) closeDrawer();
  else if (inFrame) post('close');
  else openMenu();
});
// Focus: grab it on load and after any click that is not on a text box (so the keys keep working).
document.addEventListener('pointerup', (e) => { if (!e.target.closest('textarea')) setTimeout(focusApp, 0); });
window.addEventListener('pagehide', () => { stopClock(); if (view && view.destroy) view.destroy(); });

// ── start ───────────────────────────────────────────────────────────────────────────────────────────
window.__runner = {
  get beat() { return beat; },
  get view() { return view; },
  state: () => ({ id: quest.id, beat, onlyBeat, part: view && view.part, record: record(), gameActive: gameActive(), menu: !!menuChoices, code: codePanel && codePanel.mode,
    gameFailed: (view && view.game && view.game.failed) || '', playSkipped: save.store(quest.id).get(SKIP_KEY) === true, buildCard: save.store(quest.id).get(RESUME_KEY) }),
  go,
  openCode,
  openMenu,
};
const firstOpen = BEATS.find((b) => !record().beats[b]) || 'scene';
go(onlyBeat || startBeat || (record().done ? 'scene' : firstOpen));
window.__ready = true;
