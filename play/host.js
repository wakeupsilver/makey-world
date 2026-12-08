// MAKEY MAKEY WORLD — play/host.js
// Mounts ONE mini-game module (web/play/games/<id>.js) into an element, with the kit around it.
// Used by the standalone page (play/index.html) and by the Quest Runner (quest/runner.js) for PLAY
// and REMIX. Architecture §4 is the contract a game implements; this file is the other side of it.
//
//   import { mountGame } from '../play/host.js';
//   const h = mountGame(el, { gameId: 'fraction-pipe', quest, mode: 'play', level: 1,
//                             store, onProgress(f, note) {}, onComplete(result) {}, onEvent(e) {} });
//   await h.ready;          // resolves true once the game's mount() returned, false if it failed
//   h.pause(); h.resume(); h.destroy();
//
// Promises this host keeps:
//   - Mounting twice into the same element first destroys the old game (no doubled listeners/audio).
//   - destroy() undoes everything: the game's own destroy(), then the kit (keys, sfx, rAF, timers, DOM).
//   - A missing module, a mount() that throws, or a game with no mount() shows a friendly brand card instead
//     of a blank screen (guide character, one line, the caller's buttons; no file names on screen), and
//     reports an 'error' event { kind: 'missing'|'crash' }. Errors inside game callbacks later on are
//     reported as 'error' events too (the kit catches them so one bad frame cannot kill the page).

import { createKit, loadA11y, saveA11y, normalizeA11y, focusBed } from './kit/kit.js';
import save from '../shared/save.js';

const MOUNTS = new WeakMap();           // element → live handle (double-mount safety)
const VALID_ID = /^[a-z0-9_][a-z0-9_-]{0,39}$/;

// The kit's DOM is styled by host.css. Link it once per document, wherever mountGame is called from.
function ensureStyles(doc) {
  if (doc.querySelector('link[data-mm-host-css]')) return;
  const link = doc.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./host.css', import.meta.url).href;
  link.dataset.mmHostCss = '';
  doc.head.appendChild(link);
}

/** In-memory ctx.store for games run without a quest (or when the caller gives none). */
function memoryStore() {
  const m = new Map();
  return {
    get: (k, fb) => (m.has(k) ? JSON.parse(m.get(k)) : fb),
    set: (k, v) => { try { m.set(k, JSON.stringify(v)); return true; } catch { return false; } },
    remove: (k) => m.delete(k),
    keys: () => Array.from(m.keys()),
  };
}

// The friendly card for a game that is missing or broke on start (QA #4). Brand look (paper card, guide character,
// one short line), no file names on screen: the details go to the console and the 'error' event for grown-ups.
// Buttons come from the caller (the Quest Runner gives "Skip to REMIX" + "Back"); without any, "Try again" re-mounts.
const GUIDES = { start: 'memo', math: 'tally', ela: 'quill', sci: 'ohm', finale: 'memo' };
const OOPS = {
  missing: { title: 'This game is still being built!', line: 'It will be ready soon. Your work is safe.', mood: 'happy' },
  crash: { title: 'Oops! The game tripped.', line: 'Not your fault. Your work is safe.', mood: 'puzzled' },
};
async function oopsCard(el, { kind, guide, actions, ownKeys }) {
  const doc = el.ownerDocument;
  const win = doc.defaultView;
  const text = OOPS[kind] || OOPS.crash;
  const make = (tag, cls, txt) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const wrap = make('div', 'mm-oops');
  wrap.setAttribute('role', 'alert');
  wrap.dataset.kind = kind;
  const card = make('div', 'mm-oops__card');
  const face = make('div', 'mm-oops__face');
  face.setAttribute('aria-hidden', 'true');
  try {
    const cast = await import('../shared/cast.js');
    face.innerHTML = cast.portrait(guide, text.mood, { size: 200, bg: false, clip: false });
  } catch { face.textContent = '🔌'; face.classList.add('is-glyph'); }
  const body = make('div', 'mm-oops__body');
  body.append(make('h2', 'mm-oops__title', text.title), make('p', 'mm-oops__line', text.line));
  const row = make('div', 'mm-oops__row');
  const buttons = actions.map((a) => {
    const b = make('button', 'mm-oops__btn' + (a.primary ? ' mm-oops__btn--go' : ''));
    b.type = 'button';
    if (a.primary) { const k = make('kbd', 'mm-oops__key', 'SPACE'); b.append(k, ' '); }
    b.append(a.label);
    b.addEventListener('click', () => a.run());
    return b;
  });
  const grow = make('span', 'mm-oops__grow');
  const primary = buttons[actions.findIndex((a) => a.primary)] || buttons[0];
  row.append(...buttons.filter((b) => b !== primary), grow, primary);
  body.append(row);
  card.append(face, body);
  wrap.append(card);
  el.appendChild(wrap);
  // Arrows move the highlight, SPACE / a Makey Makey CLICK presses it. The Quest Runner drives the buttons itself
  // (ownKeys: false) so its G menu and F hint keep working on top.
  let sel = buttons.indexOf(primary);
  const select = (i) => { sel = (i + buttons.length) % buttons.length; buttons.forEach((b, k) => b.classList.toggle('is-sel', k === sel)); };
  select(sel);
  buttons.forEach((b, i) => b.addEventListener('pointerenter', () => select(i)));
  let keys = null;
  if (ownKeys) {
    try {
      const { createKeys } = await import('../shared/keys.js');
      keys = createKeys(win);
      keys.any((name, type) => {
        if (type !== 'down' || !wrap.isConnected) return;
        if (name === 'left' || name === 'up') select(sel - 1);
        else if (name === 'right' || name === 'down') select(sel + 1);
        else if (name === 'space' || name === 'click') buttons[sel].click();
      });
    } catch { keys = null; }
  }
  return { wrap, buttons, primary, select, destroy() { if (keys) keys.destroy(); wrap.remove(); } };
}

/**
 * @param {HTMLElement} el   the element to fill (it should have a size; the kit fills it absolutely)
 * @param {object} o
 * @param {string} o.gameId              module id → play/games/<gameId>.js
 * @param {object} [o.quest]             the whole quest object (title, pathway colors, play.config…)
 * @param {'play'|'remix'} [o.mode='play']
 * @param {number} [o.level=1]           level to start on (ctx.level; for testing and replays)
 * @param {object} [o.store]             ctx.store; default: save.store(quest.id), or memory without a quest
 * @param {object} [o.settings]          kit settings override (merged over the profile's settings)
 * @param {function} [o.onProgress]      (fraction 0..1, note)
 * @param {function} [o.onComplete]      ({ stars 1..3, score?, data? })
 * @param {function} [o.onEvent]         ({ event: 'ready'|'progress'|'complete'|'error'|'destroy', … })
 * @param {string}   [o.guide]           cast id for the "not ready" card (default: the quest pathway's guide)
 * @param {object[]} [o.actions]         buttons on the "not ready" card: [{ label, run(), primary? }]
 *                                       (default: one "Try again" button that mounts the game again)
 * @param {boolean}  [o.ownKeys=true]    false: the caller drives the card's buttons (handle.oops.buttons) itself
 * @param {object}   [o.module]          test hook: use this module object instead of importing games/<gameId>.js
 * @param {boolean}  [o.menuKey=true]    G opens the kit's pause menu (Keep going · Easier controls · Sound). The Quest
 *                                       Runner passes false: its own G menu sits on top and links to Easier controls.
 * @param {boolean}  [o.music=true]      play the quest pathway's focus bed (docs/design/09 §2.5) while the game runs, and
 *                                       stop it on destroy. The Quest Runner passes false: it owns the music (one bed,
 *                                       never two). Either way the kit sets the bed's state by level (game0 … game4).
 * @param {string}   [o.ui]              'classic' = the old game screen; anything else is the lean screen (docs/design/11). Default: ?ui= in the URL, else lean.
 * @param {function} [o.onExit]          lean menu: "Close the quest" calls it (only shown when given).
 * @returns {{ ready: Promise<boolean>, pause(), resume(), destroy(), openSettings(), kit, game, readonly destroyed, readonly failed, oops }}
 *
 * Easier controls (README): the kit's settings get the device's saved latch / easyInput / oneSwitch / slower
 * (kit.loadA11y) and the profile's motion; URL overrides for tests and teacher links, never saved:
 *   ?latch=1  ?easy=1  ?oneSwitch=slow|medium|fast  ?slower=1  ?motion=reduced
 */
export function mountGame(el, o = {}) {
  if (!el || el.nodeType !== 1) throw new TypeError('mountGame: first argument must be an element');
  const old = MOUNTS.get(el);
  if (old) old.destroy();

  const doc = el.ownerDocument;
  const win = doc.defaultView;
  ensureStyles(doc);

  const { gameId, quest = null, mode = 'play', onProgress, onComplete, onEvent } = o;
  const level = Math.max(1, Math.floor(Number(o.level) || 1));
  let destroyed = false;
  let kit = null, inst = null, meta = null, failed = '', oops = null;

  const emit = (event, data = {}) => {
    if (destroyed && event !== 'destroy') return;
    const e = { event, game: gameId, quest: quest && quest.id, mode, t: Date.now(), ...data };
    try { onEvent && onEvent(e); } catch (err) { console.warn('[host] onEvent threw', err); }
  };

  el.textContent = '';
  const box = doc.createElement('div');
  box.className = 'mm-host';
  el.appendChild(box);

  // kind: 'missing' (no module yet) or 'crash' (it threw while starting). Returns false (handle.ready's value).
  const fail = async (kind, message, err) => {
    if (destroyed) return false;
    if (kit) { kit.destroy(); kit = null; }
    failed = kind;
    box.textContent = '';
    console.warn(`[host] game "${gameId}" ${kind === 'missing' ? 'is not here yet' : 'failed to start'}: ${message}`, err || '');
    emit('error', { message: String(message), kind, fatal: true });
    const guide = o.guide || (quest && GUIDES[quest.pathway]) || 'memo';
    const actions = Array.isArray(o.actions) && o.actions.length ? o.actions
      : [{ label: 'Try again', primary: true, run: () => mountGame(el, o) }];
    const card = await oopsCard(box, { kind, guide, actions, ownKeys: o.ownKeys !== false });
    if (destroyed) { card.destroy(); return false; }
    oops = card;
    return false;
  };

  const handle = {
    get destroyed() { return destroyed; },
    get kit() { return kit; },
    get game() { return inst; },
    get meta() { return meta; },
    /** '' while fine; 'missing' or 'crash' once the "not ready" card shows. */
    get failed() { return failed; },
    /** The "not ready" card: { buttons, primary, select(i) } (null until it shows). */
    get oops() { return oops; },
    pause() {
      if (destroyed || !kit) return;
      kit.pause('host');
      try { inst && inst.pause && inst.pause(); } catch (err) { console.warn('[host] pause threw', err); }
    },
    resume() {
      if (destroyed || !kit) return;
      kit.resume('host');
      try { inst && inst.resume && inst.resume(); } catch (err) { console.warn('[host] resume threw', err); }
      kit.focus();
    },
    focus() { if (kit) kit.focus(); },
    /** Pause the game and open its "Easier controls" menu. */
    openSettings() { if (!destroyed && kit && kit.openSettings) kit.openSettings(); },
    destroy() {
      if (destroyed) return;
      try { inst && inst.destroy && inst.destroy(); } catch (err) { console.warn('[host] game destroy threw', err); }
      stopBed();
      if (kit) kit.destroy();
      if (oops) { oops.destroy(); oops = null; }
      if (win.__game && win.__game.__host === handle) delete win.__game;
      emit('destroy');
      destroyed = true;
      inst = null; kit = null;
      box.remove();
      if (MOUNTS.get(el) === handle) MOUNTS.delete(el);
    },
  };
  MOUNTS.set(el, handle);

  // The focus bed (docs/design/09 §2.5): this host's choice by quest pathway, unless the caller owns the music.
  // music.play() before the first gesture just remembers the bed; it starts with the first key press.
  // The host holds the bed as a music OWNER (engine music.claim): when the game goes (destroy, or the page closes) the
  // lease lets go and whoever owned the music before (the world, around a game page in a frame) gets it back; with
  // nobody under it the bed fades out.
  let bed = null;
  function startBed() {
    if (o.music === false || bed || !kit || !kit.audio || !kit.audio.engine) return;
    const id = focusBed((quest && quest.pathway) || (meta && meta.pathway) || 'start');
    try {
      const lease = kit.audio.engine.music.claim(`game:${gameId}`, { win: el.ownerDocument && el.ownerDocument.defaultView });
      lease.play(id); bed = lease;
    } catch (err) { console.warn('[host] music', err); }
  }
  function stopBed() {
    if (!bed) return;
    try { bed.release({ fade: 0.6 }); } catch { /* engine gone */ }
    bed = null;
  }

  handle.ready = (async () => {
    if (!gameId || !VALID_ID.test(gameId)) return fail('missing', `bad game id: ${gameId} (try ?game=_demo)`);
    let mod = o.module || null;
    if (!mod) {
      try {
        mod = await import(new URL(`./games/${gameId}.js`, import.meta.url).href);
      } catch (err) {
        return fail('missing', `could not load games/${gameId}.js`, err);
      }
    }
    if (destroyed) return false;
    if (!mod || typeof mod.mount !== 'function') {
      return fail('missing', `games/${gameId}.js has no mount(); exports: ${Object.keys(mod || {}).join(', ')}`);
    }
    meta = mod.meta || { id: gameId, title: gameId, controls: [] };

    const params = new URLSearchParams(win.location.search);
    let profileSettings = {};
    try { profileSettings = save.settings() || {}; } catch { /* save never throws, but be safe */ }
    // Easier controls: saved per device, then URL overrides (tests, teacher links), then the caller's.
    const a11y = loadA11y();
    const fromUrl = {};
    if (params.has('latch')) fromUrl.latch = params.get('latch') || '1';
    if (params.has('easy')) fromUrl.easyInput = params.get('easy') || '1';
    if (params.has('oneSwitch') || params.has('oneswitch')) fromUrl.oneSwitch = params.get('oneSwitch') || params.get('oneswitch') || 'medium';
    if (params.has('slower')) fromUrl.slower = params.get('slower') || '1';
    if (params.get('motion') === 'reduced') fromUrl.motion = 'reduced';
    const urlA11y = normalizeA11y({ ...a11y, ...fromUrl });
    const settings = {
      volume: profileSettings.volume, readAloud: profileSettings.readAloud,
      ...urlA11y,
      motion: profileSettings.motion === 'reduced' || urlA11y.motion === 'reduced' ? 'reduced' : 'full',
      ...(params.has('speed') ? { speed: Number(params.get('speed')) } : {}),
      ...(params.has('seed') ? { seed: params.get('seed') } : {}),
      ...(params.has('muted') ? { muted: true } : {}),
      ...(o.settings || {}),
    };
    // A change in the pause menu is saved for this device; motion also goes to the profile (the world reads it).
    const persist = (patch) => {
      saveA11y(patch);
      if (patch && 'motion' in patch) { try { save.setSetting('motion', patch.motion); } catch { /* nobody picked */ } }
    };

    try {
      kit = createKit({
        root: box, quest, mode, settings, meta, persist, menuKey: o.menuKey !== false,
        ui: o.ui || params.get('ui') || null, onExit: typeof o.onExit === 'function' ? o.onExit : null,
        onError: (err, where) => emit('error', { message: String(err && err.message || err), where, fatal: false }),
      });
    } catch (err) {
      return fail('crash', 'the game kit broke while starting', err);
    }

    const play = (quest && quest.play) || {};
    const config = Object.assign({ levels: Array.isArray(play.levels) ? play.levels : [] }, play.config || {});
    const store = o.store || (quest && quest.id ? save.store(quest.id) : memoryStore());
    let completes = 0;

    const ctx = {
      kit, quest, mode, level, config, store,
      progress(fraction, note) {
        const f = Math.max(0, Math.min(1, Number(fraction) || 0));
        emit('progress', { fraction: f, note: note == null ? undefined : String(note) });
        try { onProgress && onProgress(f, note); } catch (err) { console.warn('[host] onProgress threw', err); }
      },
      complete(result = {}) {
        const stars = Math.max(1, Math.min(3, Math.round(Number(result.stars) || 1)));
        const out = { stars, score: result.score, data: result.data };
        completes++;
        emit('complete', { stars, score: result.score, replay: completes > 1 });
        try { onComplete && onComplete(out); } catch (err) { console.warn('[host] onComplete threw', err); }
      },
    };

    try {
      inst = mod.mount(kit.playRoot, ctx) || {};
    } catch (err) {
      return fail('crash', `mount() threw: ${err && err.message || err}`, err);
    }
    if (destroyed) { try { inst.destroy && inst.destroy(); } catch { /* gone anyway */ } return false; }
    if (win.__game && typeof win.__game === 'object') {
      try { Object.defineProperty(win.__game, '__host', { value: handle, configurable: true }); } catch { /* frozen */ }
    }
    startBed();
    kit.focus();
    emit('ready', { title: meta.title, controls: meta.controls });
    return true;
  })();

  return handle;
}

export default mountGame;
