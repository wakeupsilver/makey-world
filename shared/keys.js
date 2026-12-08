// MAKEY MAKEY WORLD — shared/keys.js
// The Makey Makey key vocabulary + the one input manager every 2D page and mini-game uses.
//
// Why this exists: a Makey Makey is "just a keyboard", but it behaves a little differently
// from fingers on keys. It auto-repeats while a pad is held, kids hold pads for a long time,
// and the same game must also work from a plain keyboard, a mouse and a touchscreen.
// This module turns all of that into twelve simple names:
//
//     up  down  left  right  space  click      (front of the board)
//     w   a     s     d      f      g          (back of the board)
//
// Quick start
//     import { createKeys } from '../shared/keys.js';
//     const keys = createKeys(window, { clickTarget: playArea });
//     keys.on('space', () => jump());           // fires ONCE per physical press (repeats are dropped)
//     keys.onUp('space', () => land());
//     if (keys.isDown('left')) x -= speed * dt; // polling, for held movement
//     keys.any((name, type) => {});             // type is 'down' or 'up'
//     await keys.press('left');                 // synthetic press, for bots, tests and on-screen buttons
//     keys.destroy();
//
// Everything a caller registers returns an "off" function.

export const KEY_NAMES = Object.freeze(['up', 'down', 'left', 'right', 'space', 'click', 'w', 'a', 's', 'd', 'f', 'g']);

// What is printed on a keycap.
export const KEY_LABELS = Object.freeze({
  up: '↑', down: '↓', left: '←', right: '→', space: 'SPACE', click: 'CLICK',
  w: 'W', a: 'A', s: 'S', d: 'D', f: 'F', g: 'G',
});

// How to say a key out loud (aria-labels, read-aloud).
export const KEY_WORDS = Object.freeze({
  up: 'up arrow', down: 'down arrow', left: 'left arrow', right: 'right arrow', space: 'space', click: 'click',
  w: 'W', a: 'A', s: 'S', d: 'D', f: 'F', g: 'G',
});

// Which side of the board the input lives on (front = the six big pads, back = the header pins).
export const KEY_SIDE = Object.freeze({
  up: 'front', down: 'front', left: 'front', right: 'front', space: 'front', click: 'front',
  w: 'back', a: 'back', s: 'back', d: 'back', f: 'back', g: 'back',
});

// KeyboardEvent.code is the PHYSICAL key, which is what a Makey Makey sends. Using it (and not
// event.key) keeps W A S D F G working on AZERTY, Dvorak and friends.
export const CODE_TO_NAME = Object.freeze({
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Space: 'space',
  KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyF: 'f', KeyG: 'g',
});

// Fallback for the rare event with an empty .code (some on-screen keyboards, old remappers).
const KEY_TO_NAME = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Up: 'up', Down: 'down', Left: 'left', Right: 'right',
  ' ': 'space', Spacebar: 'space', w: 'w', a: 'a', s: 's', d: 'd', f: 'f', g: 'g', W: 'w', A: 'a', S: 's', D: 'd', F: 'f', G: 'g',
};

const ARROWS = ['up', 'left', 'down', 'right'];
const IS_NAME = Object.create(null);
for (const n of KEY_NAMES) IS_NAME[n] = true;

function assertName(name, where) {
  if (!IS_NAME[name]) {
    throw new TypeError(`keys.${where}: unknown key "${name}". Use one of: ${KEY_NAMES.join(' ')}`);
  }
}

// True when the event is aimed at something the user types into. We never steal those keys.
function isTyping(evt) {
  const path = typeof evt.composedPath === 'function' ? evt.composedPath() : null;
  const t = (path && path[0]) || evt.target;
  if (!t || t.nodeType !== 1) return false;
  if (t.isContentEditable) return true;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

// Things inside the click target that are their own controls: pressing them is not a game "click".
const CLICK_IGNORE = 'button, a[href], input, select, textarea, label, summary, [data-keys-ignore]';

/**
 * Create an input manager.
 * @param {Window|HTMLElement} target       where keyboard events are listened for (default: window)
 * @param {object}  [opts]
 * @param {HTMLElement} [opts.clickTarget]  primary mouse button / touch tap on this element = "click".
 *                                          Defaults to `target` when target is an element; none for window.
 */
export function createKeys(target = (typeof window !== 'undefined' ? window : null), { clickTarget } = {}) {
  const win = (typeof window !== 'undefined') ? window : null;
  if (clickTarget === undefined && target && target.nodeType === 1) clickTarget = target;

  let enabled = true;
  let destroyed = false;
  let synthSeq = 0;

  // name -> Set of "sources" currently holding it (keyboard, a pointer id, a touch button, a bot).
  // A key is down while ANY source holds it, so a foil pad and a touch button can overlap safely.
  const held = Object.create(null);
  // name -> the layer that received the "down" (so its "up" goes to the same place).
  const owner = Object.create(null);
  for (const n of KEY_NAMES) { held[n] = new Set(); owner[n] = null; }

  // Layer 0 is the normal listeners (the game). capture() pushes a modal layer above it (cards, pause).
  const base = { down: Object.create(null), up: Object.create(null), any: new Set(), alive: true };
  for (const n of KEY_NAMES) { base.down[n] = new Set(); base.up[n] = new Set(); }
  const layers = [base];
  const top = () => layers[layers.length - 1];

  const watchers = new Set();   // (name, isDown) for legends / touch buttons: always the physical truth
  const cleanups = [];          // DOM listeners and elements to undo on destroy()
  const timers = new Set();

  function safe(fn, a, b, c) {
    // One broken handler must never take the whole input system (or the other handlers) down.
    try { fn(a, b, c); } catch (err) {
      console.error('[keys] handler error', err);
      if (win && typeof win.dispatchEvent === 'function' && typeof ErrorEvent === 'function') {
        try { win.dispatchEvent(new ErrorEvent('mmw:keys-error', { error: err, message: String(err && err.message || err) })); } catch (_) { /* ignore */ }
      }
    }
  }

  function dispatch(layer, name, type, evt) {
    if (!layer || !layer.alive) return;
    if (layer === base) {
      const set = type === 'down' ? base.down[name] : base.up[name];
      for (const fn of Array.from(set)) safe(fn, name, evt);
      for (const fn of Array.from(base.any)) safe(fn, name, type, evt);
    } else {
      safe(layer.handler, name, type, evt);
    }
  }

  function sourceDown(name, src, evt) {
    if (!enabled || destroyed) return;
    const set = held[name];
    const was = set.size > 0;
    set.add(src);
    if (was) return;                       // already down from another source: not a new press
    owner[name] = top();
    for (const w of watchers) safe(w, name, true);
    dispatch(owner[name], name, 'down', evt);
  }

  function sourceUp(name, src, evt) {
    const set = held[name];
    if (!set.delete(src) || set.size > 0) return;
    const layer = owner[name];
    owner[name] = null;
    for (const w of watchers) safe(w, name, false);
    dispatch(layer, name, 'up', evt);
  }

  function releaseAll() {
    for (const n of KEY_NAMES) {
      for (const src of Array.from(held[n])) sourceUp(n, src);
    }
  }

  // ---- keyboard ------------------------------------------------------------------------------

  function nameOf(evt) {
    return CODE_TO_NAME[evt.code] || (evt.code ? undefined : KEY_TO_NAME[evt.key]);
  }

  function onKeyDown(evt) {
    if (!enabled) return;
    const name = nameOf(evt);
    if (!name) return;
    if (evt.ctrlKey || evt.metaKey || evt.altKey) return;   // leave browser shortcuts alone
    if (isTyping(evt)) return;                               // never eat a typist's letters
    evt.preventDefault();                                    // no page scroll, no "space clicks the focused button"
    if (evt.repeat) return;                                  // Makey Makey auto-repeat: act on the first press only
    sourceDown(name, 'kbd', evt);
  }

  function onKeyUp(evt) {
    const name = nameOf(evt);
    if (!name) return;
    if (enabled && !isTyping(evt) && !(evt.ctrlKey || evt.metaKey || evt.altKey)) evt.preventDefault();
    sourceUp(name, 'kbd', evt);
  }

  // ---- mouse / touch on the click target -------------------------------------------------------

  const activePointers = new Set();

  function onPointerDown(evt) {
    if (!enabled) return;
    if (evt.pointerType === 'mouse' && evt.button !== 0) return;
    const t = evt.target;
    if (t && t.closest && t.closest(CLICK_IGNORE)) return;   // a real button was pressed, not the play area
    activePointers.add(evt.pointerId);
    sourceDown('click', 'ptr:' + evt.pointerId, evt);
  }

  function onPointerEnd(evt) {
    if (!activePointers.delete(evt.pointerId)) return;
    sourceUp('click', 'ptr:' + evt.pointerId, evt);
  }

  function listen(el, type, fn, opts) {
    if (!el || !el.addEventListener) return;
    el.addEventListener(type, fn, opts);
    cleanups.push(() => el.removeEventListener(type, fn, opts));
  }

  if (target) {
    listen(target, 'keydown', onKeyDown);
    listen(target, 'keyup', onKeyUp);
  }
  if (clickTarget) {
    listen(clickTarget, 'pointerdown', onPointerDown);
    // Releases are heard on the window so a drag that ends outside the play area still lets go.
    listen(win, 'pointerup', onPointerEnd);
    listen(win, 'pointercancel', onPointerEnd);
  }
  // Alt-tabbing away while a key is held would leave it "stuck down" forever. Let go of everything.
  listen(win, 'blur', releaseAll);
  if (typeof document !== 'undefined') {
    listen(document, 'visibilitychange', () => { if (document.hidden) releaseAll(); });
  }

  // ---- public API --------------------------------------------------------------------------------

  function addTo(table, names, fn, where) {
    if (typeof fn !== 'function') throw new TypeError(`keys.${where}: handler must be a function`);
    const list = Array.isArray(names) ? names : [names];
    for (const n of list) { assertName(n, where); table[n].add(fn); }
    return () => { for (const n of list) table[n].delete(fn); };
  }

  const api = {
    /** Call fn(name, event?) once when the key goes down. `name` may be one name or an array. Returns off(). */
    on(name, fn) { return addTo(base.down, name, fn, 'on'); },

    /** Call fn(name, event?) when the key is let go. Returns off(). */
    onUp(name, fn) { return addTo(base.up, name, fn, 'onUp'); },

    /** Call fn(name, type) for every key, type = 'down' | 'up'. Returns off(). */
    any(fn) {
      if (typeof fn !== 'function') throw new TypeError('keys.any: handler must be a function');
      base.any.add(fn);
      return () => base.any.delete(fn);
    },

    /** Is the key held right now? (False while a modal capture, like a card, owns the keyboard.) */
    isDown(name) {
      assertName(name, 'isDown');
      return held[name].size > 0 && owner[name] === base;
    },

    /**
     * Synthetic press: down now, up after holdMs. For bots, tests and on-screen buttons.
     * Goes through exactly the same path as a real key. Resolves after the release.
     * holdMs = Infinity holds the key until release(name).
     */
    press(name, holdMs = 80) {
      assertName(name, 'press');
      if (destroyed) return Promise.resolve();
      // A bot that presses twice quickly should get two presses, not one long hold.
      for (const src of Array.from(held[name])) if (typeof src === 'string' && src.startsWith('synth:')) sourceUp(name, src);
      const src = 'synth:' + (++synthSeq);
      sourceDown(name, src);
      if (!(holdMs < Infinity)) return Promise.resolve();
      return new Promise((resolve) => {
        const id = setTimeout(() => { timers.delete(id); sourceUp(name, src); resolve(); }, Math.max(0, holdMs));
        timers.add(id);
      });
    },

    /** Let go of a synthetic press early. With no name: let go of every synthetic press. */
    release(name) {
      const names = name === undefined ? KEY_NAMES : [name];
      for (const n of names) {
        assertName(n, 'release');
        for (const src of Array.from(held[n])) if (typeof src === 'string' && src.startsWith('synth:')) sourceUp(n, src);
      }
    },

    /**
     * Modal capture: until the returned release() is called, every key event goes ONLY to
     * handler(name, type) and the normal on()/onUp()/isDown() listeners hear nothing.
     * The kit uses this for cards and pause so a card's SPACE never leaks into the game.
     * Keys held when a capture starts are released for the layer below; keys held when it
     * ends are forgotten until they are physically let go.
     */
    capture(handler) {
      if (typeof handler !== 'function') throw new TypeError('keys.capture: handler must be a function');
      const below = top();
      for (const n of KEY_NAMES) {
        if (held[n].size > 0 && owner[n] === below) { owner[n] = null; dispatch(below, n, 'up'); }
      }
      const layer = { handler, alive: true };
      layers.push(layer);
      return function release() {
        if (!layer.alive) return;
        layer.alive = false;
        const i = layers.indexOf(layer);
        if (i > 0) layers.splice(i, 1);
        for (const n of KEY_NAMES) if (owner[n] === layer) owner[n] = null;
      };
    },

    /** Start listening again after disable(). */
    enable() { enabled = true; },

    /** Stop listening and let go of everything. The page gets its normal keys back. */
    disable() { releaseAll(); enabled = false; },

    get enabled() { return enabled; },

    /** Names that are physically down right now (any layer). Handy for key testers. */
    down() { return KEY_NAMES.filter((n) => held[n].size > 0); },

    /**
     * Render a small legend of keycaps into `el`:  [←] roll left   [SPACE] land the trick
     * controlsMap: { left: 'roll left', … } or an array of names. The caps light up live when pressed.
     * Styles come from shared/base.css (.key-legend, .keycap). Returns the <ul>.
     */
    legend(el, controlsMap, { live = true } = {}) {
      const doc = el.ownerDocument;
      const entries = Array.isArray(controlsMap)
        ? controlsMap.map((n) => [n, ''])
        : Object.entries(controlsMap || {});
      const ul = doc.createElement('ul');
      ul.className = 'key-legend';
      const caps = Object.create(null);
      for (const [name, what] of entries) {
        if (!IS_NAME[name]) continue;                 // ignore unknown rows in quest data instead of crashing a card
        const li = doc.createElement('li');
        const cap = doc.createElement('kbd');
        cap.className = 'keycap keycap--' + KEY_SIDE[name] + (name === 'space' || name === 'click' ? ' keycap--wide' : '');
        cap.dataset.key = name;
        cap.textContent = KEY_LABELS[name];
        cap.setAttribute('aria-label', KEY_WORDS[name]);
        li.appendChild(cap);
        if (what) {
          const span = doc.createElement('span');
          span.textContent = what;
          li.appendChild(span);
        }
        ul.appendChild(li);
        caps[name] = cap;
      }
      el.appendChild(ul);
      if (live) {
        const w = (name, isDown) => { if (caps[name]) caps[name].classList.toggle('lit', isDown); };
        watchers.add(w);
        cleanups.push(() => { watchers.delete(w); ul.remove(); });
      }
      return ul;
    },

    /**
     * Render big on-screen buttons into `el` for touchscreens and no-keyboard days.
     * Arrow keys are grouped as a pad on the left, everything else on the right.
     * Multi-touch safe: each finger is its own source. Styles: shared/base.css (.touch-keys).
     * Returns the container element.
     */
    touchButtons(el, names = KEY_NAMES, { labels = {} } = {}) {
      const doc = el.ownerDocument;
      const wrap = doc.createElement('div');
      wrap.className = 'touch-keys';
      wrap.setAttribute('data-keys-ignore', '');
      const list = names.filter((n) => IS_NAME[n]);
      const arrows = ARROWS.filter((n) => list.includes(n));
      const actions = list.filter((n) => !ARROWS.includes(n));
      const buttons = Object.create(null);

      function group(kind, items) {
        if (!items.length) return;
        const g = doc.createElement('div');
        g.className = 'touch-keys__group touch-keys__group--' + kind;
        if (kind === 'arrows') g.dataset.shape = (items.includes('up') || items.includes('down')) ? 'pad' : 'row';
        for (const name of items) {
          const b = doc.createElement('button');
          b.type = 'button';
          b.className = 'touch-key touch-key--' + name + (name === 'space' || name === 'click' ? ' touch-key--wide' : '');
          b.dataset.key = name;
          b.textContent = labels[name] || KEY_LABELS[name];
          b.setAttribute('aria-label', KEY_WORDS[name]);
          const downs = new Set();
          const end = (evt) => {
            if (!downs.delete(evt.pointerId)) return;
            sourceUp(name, 'btn:' + name + ':' + evt.pointerId, evt);
          };
          b.addEventListener('pointerdown', (evt) => {
            if (evt.pointerType === 'mouse' && evt.button !== 0) return;
            evt.preventDefault();                        // keep focus in the game, no text selection, no ghost click
            try { b.setPointerCapture(evt.pointerId); } catch (_) { /* older browsers */ }
            downs.add(evt.pointerId);
            sourceDown(name, 'btn:' + name + ':' + evt.pointerId, evt);
          });
          b.addEventListener('pointerup', end);
          b.addEventListener('pointercancel', end);
          b.addEventListener('lostpointercapture', end);
          // Keyboard / switch access: Enter on a focused button arrives as a click with detail 0.
          b.addEventListener('click', (evt) => { if (evt.detail === 0) api.press(name); });
          b.addEventListener('contextmenu', (evt) => evt.preventDefault());
          g.appendChild(b);
          buttons[name] = b;
        }
        wrap.appendChild(g);
      }
      group('arrows', arrows);
      group('actions', actions);
      el.appendChild(wrap);

      const w = (name, isDown) => { if (buttons[name]) buttons[name].classList.toggle('lit', isDown); };
      watchers.add(w);
      cleanups.push(() => { watchers.delete(w); wrap.remove(); });
      return wrap;
    },

    /** Remove every listener and every legend / touch button this manager made. Safe to call twice. */
    destroy() {
      if (destroyed) return;
      releaseAll();
      destroyed = true;
      enabled = false;
      for (const id of timers) clearTimeout(id);
      timers.clear();
      for (const fn of cleanups.splice(0)) { try { fn(); } catch (_) { /* already gone */ } }
      for (const n of KEY_NAMES) { base.down[n].clear(); base.up[n].clear(); }
      base.any.clear();
      watchers.clear();
      layers.length = 1;
    },
  };

  return api;
}
