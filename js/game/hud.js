// The HUD: the red header band (badge, place name, F HINT / G MENU
// keycaps), zone banner, toast, use-prompt, captions line, five-beat lesson stepper, three loop-progress
// stickers, the goal card (bottom left), settings panel, flash/fade overlays. All DOM, pointer-events only on
// real buttons. v3 brand + the overworld clip palette (docs/design/08-OVERWORLD-RESTYLE.md §5-6).
// Menus are driven by Makey Makey keys: arrows move, Space or Click picks, G closes (Esc also works).
import { KEY_LABELS } from '../../shared/keys.js';

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** The round mute key's two pictures (the same ones the lesson-game top bar uses). */
export const MUTE_ICON = {
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
};
export const BEAT_NAMES = ['scene', 'build', 'play', 'remix', 'reflect'];
/** Each district's clip color (docs/design/08-OVERWORLD-RESTYLE.md §6) for the G menu's place buttons. */
const QB_COLOR = { lot: '#e8112d', junction: '#e8112d', anglepark: '#ff6a13', storyharbor: '#ffd21a', sparkworks: '#00b85c' };

/** A keyboard-navigable menu over the [data-nav] buttons inside `root`. Returns { key(name) → handled, focus(i) }. */
export function navMenu(root, { onBack, sound } = {}) {
  const items = () => [...root.querySelectorAll('[data-nav]:not([disabled])')].filter((b) => b.offsetParent !== null);
  let i = 0;
  const focus = (n) => { const list = items(); if (!list.length) return; i = (n + list.length) % list.length; list.forEach((b, k) => b.classList.toggle('nav-on', k === i)); list[i].focus({ preventScroll: true }); };
  root.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-nav]'); if (b) { const k = items().indexOf(b); if (k >= 0) focus(k); } });
  return {
    focus,
    get index() { return i; },
    key(name) {
      const list = items();
      if (name === 'up' || name === 'left' || name === 'w' || name === 'a') { focus(i - 1); if (sound && list.length > 1) sound('menuMove', { i }); return true; }
      if (name === 'down' || name === 'right' || name === 's' || name === 'd') { focus(i + 1); if (sound && list.length > 1) sound('menuMove', { i }); return true; }
      if (name === 'space' || name === 'click') { if (list[i]) { if (sound) sound('menuSelect'); list[i].click(); } return true; }
      if (name === 'g' && onBack) { onBack(); return true; }
      return false;
    },
  };
}

/**
 * Spatial keyboard navigation over [data-nav] buttons: each arrow moves to the nearest button in that direction
 * (for grids like the save-code keypad). Space / Click presses. W A S D F G are ignored here (they are letters
 * on the keypad, typed through the real keyboard).
 */
export function spatialNav(root, { sound } = {}) {
  const items = () => [...root.querySelectorAll('[data-nav]:not([disabled])')].filter((b) => b.offsetParent !== null);
  let i = 0;
  const focus = (n) => { const list = items(); if (!list.length) return; i = Math.max(0, Math.min(list.length - 1, n)); list.forEach((b, k) => b.classList.toggle('nav-on', k === i)); list[i].focus({ preventScroll: true }); };
  const go = (dx, dy) => {
    const list = items(); if (!list.length) return;
    const c = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const [x0, y0] = c(list[i]); let best = -1, bd = Infinity;
    list.forEach((b, k) => {
      if (k === i) return; const [x, y] = c(b), vx = x - x0, vy = y - y0;
      const along = vx * dx + vy * dy; if (along <= 4) return;
      const d = along + Math.abs(dx ? vy : vx) * 2.5; if (d < bd) { bd = d; best = k; }
    });
    if (best >= 0) { focus(best); if (sound) sound('menuMove', { i: best }); }   // each item its own note: a menu is a little scale
  };
  root.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-nav]'); if (b) { const k = items().indexOf(b); if (k >= 0) focus(k); } });
  return {
    focus, get index() { return i; },
    key(name) {
      if (name === 'left') go(-1, 0); else if (name === 'right') go(1, 0); else if (name === 'up') go(0, -1); else if (name === 'down') go(0, 1);
      else if (name === 'space' || name === 'click') { const b = items()[i]; if (b) { if (sound) sound('menuSelect'); b.click(); } }
      return true;
    },
  };
}

export class HUD {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div id="zone"><b></b><i></i></div>
      <div id="toast" role="status" aria-live="polite"></div>
      <div id="prompt"><span class="cap"></span><span class="txt"></span></div>
      <div id="caption" aria-live="polite"></div>
      <div id="stepper" hidden><div class="st-title"></div><ol></ol></div>
      <div id="rings" aria-label="Great Loop progress"></div>
      <div id="band"><div id="badge" aria-hidden="true">★</div><div id="ttl"><small>Makey Makey World</small><b id="wname"></b></div>
        <div id="corner"><span class="kb"><span class="cap">F</span>hint</span><button type="button" id="mute" class="kb" aria-pressed="false" aria-label="Sound is on" title="Sound is on">${MUTE_ICON.sound}</button><span class="kb"><span class="cap">G</span>menu</span></div></div>
      <div id="crew" aria-label="Your crew"></div>
      <div id="goal" hidden><b>GOAL</b><span></span></div>
      <div id="card" hidden></div>
      <div id="settings" class="panel" hidden role="dialog" aria-label="Menu"></div>
      <div id="flash"></div><div id="fade"></div>`;
    this.zoneEl = $('#zone', root); this.toastEl = $('#toast', root); this.promptEl = $('#prompt', root);
    this.captionEl = $('#caption', root); this.stepperEl = $('#stepper', root); this.ringsEl = $('#rings', root);
    this.cardEl = $('#card', root); this.settingsEl = $('#settings', root);
    this.flashEl = $('#flash', root); this.fadeEl = $('#fade', root); this.crewEl = $('#crew', root); this.goalEl = $('#goal', root);
    this.timers = {};
    this.menu = null;      // the active navMenu (settings or a card), or null
    // sound + music hooks (main.js): snd(name, opts) plays a bank sound; reading(key, on) holds the music's reading mode
    this.snd = () => {}; this.reading = () => {};
    this.sound = (name, o) => { try { this.snd(name, o); } catch (e) { console.error(e); } };
    this.buildRings();
  }

  later(name, ms, fn) { clearTimeout(this.timers[name]); this.timers[name] = setTimeout(fn, ms); }

  zone(title, sub = '') {
    this.zoneEl.querySelector('b').textContent = title; this.zoneEl.querySelector('i').textContent = sub;
    this.zoneEl.classList.add('on'); this.later('zone', 2800, () => this.zoneEl.classList.remove('on'));
  }

  clearToast() { clearTimeout(this.timers.toast); this.toastEl.classList.remove('on'); }

  toast(msg, ms = 2600) {
    this.toastEl.textContent = msg; this.toastEl.classList.add('on');
    this.later('toast', ms * (this.timeScale || 1), () => this.toastEl.classList.remove('on'));   // Slower: up ×1.5
  }

  /** prompt('space', 'Knock on the washer') or prompt(null) to hide. */
  prompt(key, text) {
    if (!key) { this.promptEl.classList.remove('on'); this._prompt = null; return; }
    const sig = key + text;
    if (this._prompt === sig) return;
    this._prompt = sig;
    this.promptEl.querySelector('.cap').textContent = KEY_LABELS[key] || key;
    this.promptEl.querySelector('.txt').textContent = text;
    this.promptEl.classList.add('on');
  }

  /** One line of captions for sounds ("[knock knock]") and spoken lines. */
  caption(text, ms = 2600) {
    this.captionEl.textContent = text; this.captionEl.classList.add('on');
    this.later('caption', ms * (this.timeScale || 1), () => this.captionEl.classList.remove('on'));
  }

  // ---- five-beat stepper ----
  stepper(title, beats = {}, active = null) {
    if (title === null) { this.stepperEl.hidden = true; return; }
    this.stepperEl.hidden = false;
    this.stepperEl.querySelector('.st-title').textContent = title;
    const ol = this.stepperEl.querySelector('ol');
    ol.innerHTML = BEAT_NAMES.map((b, i) => {
      const st = beats[b] ? 'done' : b === active ? 'active' : '';
      return `<li class="${st}"><span class="dot">${beats[b] ? '✓' : i + 1}</span>${b.toUpperCase()}</li>${b === 'build' ? '<li class="pit" title="Pit stop">⛽</li>' : ''}`;
    }).join('');
  }

  // ---- loop rings: one per subject, 10 ticks each; glyph + count so color is never the only cue ----
  buildRings() {
    const defs = [['math', '÷', '#ff6a13'], ['ela', '¶', '#ffd21a'], ['sci', 'Ω', '#00b85c']];   // the districts' clip colors (Angle Park, Story Harbor, Spark Works)
    this.ringsEl.innerHTML = defs.map(([id, glyph, color]) => {
      let ticks = '';
      for (let i = 0; i < 10; i++) {
        const a0 = (i / 10) * Math.PI * 2 - Math.PI / 2 + 0.06, a1 = ((i + 1) / 10) * Math.PI * 2 - Math.PI / 2 - 0.06;
        const p = (a) => `${(22 + Math.cos(a) * 18).toFixed(2)} ${(22 + Math.sin(a) * 18).toFixed(2)}`;
        ticks += `<path data-i="${i}" d="M ${p(a0)} A 18 18 0 0 1 ${p(a1)}" />`;
      }
      return `<div class="ring" data-p="${id}" style="--c:${color}"><svg viewBox="0 0 44 44">${ticks}</svg><b>${glyph}</b><span>0/10</span></div>`;
    }).join('');
  }

  setRings(progress) {
    for (const r of this.ringsEl.querySelectorAll('.ring')) {
      const p = progress[r.dataset.p] || { done: 0 };
      r.querySelectorAll('path').forEach((path, i) => path.classList.toggle('lit', i < p.done));
      r.querySelector('span').textContent = `${p.done}/10`;
    }
  }

  /** goal('Step on the glowing circle') or goal(null) to hide. ≤ 8 words, Lexend. */
  goal(text) {
    if (!text) { if (!this.goalEl.hidden) this.goalEl.hidden = true; return; }
    if (this.goalEl.hidden) this.goalEl.hidden = false;
    const sp = this.goalEl.querySelector('span'); if (sp.textContent !== text) sp.textContent = text;
  }

  setCrew(text) { if (this.crewEl.textContent !== text) this.crewEl.textContent = text; }

  // ---- the place name in the header band ----
  // docs/design/12 (world show-less, round two): the band carries only the place name, F HINT and G MENU. The
  // warp chips that used to sit here repeated the G menu's places; travel is the G menu (and the gates and rides).
  /** Show the mute key's state (muted → the crossed speaker on yellow). The click itself is wired in main.js. */
  setMuteKey(muted) {
    const b = this.root.querySelector('#mute'); if (!b) return;
    const m = !!muted, label = m ? 'Sound is off' : 'Sound is on';
    if (b.getAttribute('aria-pressed') === String(m)) return;
    b.innerHTML = m ? MUTE_ICON.muted : MUTE_ICON.sound;
    b.setAttribute('aria-pressed', String(m)); b.setAttribute('aria-label', label); b.title = label;
  }
  setPlace(title) { const nm = this.root.querySelector('#wname'); if (nm && nm.textContent !== title) nm.textContent = title; }

  // ---- cards (small 2D panels in the world: remix prompt, stubs, side-quest intros) ----
  /** card({title, body, buttons:[{label, value}]}) → Promise(value). Space/Click picks; arrows move. */
  card({ title, body = '', buttons = [{ label: 'OK', value: 'ok' }], kicker = '', cls = '' }) {
    return new Promise((resolve) => {
      this.cardEl.className = cls;
      this.cardEl.innerHTML = `${kicker ? `<div class="kicker">${esc(kicker)}</div>` : ''}<h2>${esc(title)}</h2><div class="body">${body}</div><div class="btns"></div>`;
      const row = this.cardEl.querySelector('.btns');
      if (this._cardResolve) this._cardResolve(null);          // a newer card replaces an older one
      const prev = this.menu;
      const done = (v) => { if (this._cardResolve !== done) return; this.cardEl.hidden = true; this.menu = prev; this._cardResolve = null; this.sound('cardClose'); this.reading('card', false); resolve(v); };
      for (const b of buttons) { const x = el('button', 'btn', esc(b.label)); x.dataset.nav = ''; x.dataset.value = b.value; x.addEventListener('click', () => done(b.value)); row.appendChild(x); }
      const wasOpen = !this.cardEl.hidden;
      this.cardEl.hidden = false;
      this._cardResolve = done;
      // card juice (docs §4): a 92% → 102% → 100% pop with a small tilt settle; the music goes to reading mode
      if (!wasOpen) { this.sound('cardOpen'); this.cardEl.classList.remove('card-in'); void this.cardEl.offsetWidth; this.cardEl.classList.add('card-in'); }
      this.reading('card', true);
      this.menu = navMenu(this.cardEl, { sound: this.sound });
      this.menu.focus(0);
    });
  }
  get cardOpen() { return !this.cardEl.hidden; }
  /** Pick the focused (or first) card button — used by tests and __world.advance(). */
  cardPick(value) { if (!this._cardResolve) return false; this._cardResolve(value ?? this.cardEl.querySelector('[data-value]')?.dataset.value); return true; }

  // ---- settings (G) ----
  // docs/design/12: page one is only what a child needs to go on: ▶ KEEP PLAYING, the places, QUEST BOARD. Page two
  // (SETTINGS, 'more') is the short list: sound, mute, read aloud, slower, tap to latch. Page three (MORE, 'all') is the
  // rest: crew and codes, the sound mix, quality, less motion, easier input.
  openSettings(api, page = 'main') {
    const reopen = !this.settingsEl.hidden;
    this._settingsApi = api;
    this._settingsPage = page;
    const s = api.get();
    const snd = api.sound ? api.sound.get() : null;
    const vol = Math.round(s.volume * 10);
    const row = (label, html) => `<div class="row"><span class="lab">${label}</span>${html}</div>`;
    const opt = (key, val, text) => `<button class="opt${s[key] === val ? ' sel' : ''}" data-nav data-set="${key}" data-val="${val}">${text}</button>`;
    const flip = (key, onVal, offVal) => { const on = s[key] === onVal; return `<button class="opt flip${on ? ' sel' : ''}" data-nav data-set="${key}" data-val="${on ? offVal : onVal}" aria-pressed="${on}">${on ? 'On' : 'Off'}</button>`; };
    const bar = (n, label) => `<span class="vol" role="img" aria-label="${esc(label)} ${n} of 10">${'▮'.repeat(n)}${'▯'.repeat(10 - n)}</span>`;
    const slider = (act, n, label) => `<button class="opt" data-nav data-act="${act}-" aria-label="${esc(label)} quieter">−</button>${bar(n, label)}<button class="opt" data-nav data-act="${act}+" aria-label="${esc(label)} louder">+</button>`;
    // the Sound rows come from the engine (shared/audio-engine.js SOUND_ROWS): a 0–10 slider or an on/off flip each
    const keys = (arrows) => `<p class="fine">${arrows.map((a) => `<span class="cap">${a}</span>`).join('')} choose <i>·</i> <span class="cap">SPACE</span> pick <i>·</i> <span class="cap">G</span> close</p>`;
    this.settingsEl.dataset.page = page;
    if (page === 'main') {
      const places = api.travel && api.travel.length
        ? `<div class="places">${api.travel.map((w) => `<button class="place" data-nav data-act="go:${esc(w.id)}" style="--c:${QB_COLOR[w.id] || '#e8112d'}"><i></i>${esc(w.short)}</button>`).join('')}</div>` : '';
      this.settingsEl.innerHTML = `<h2>Menu</h2>
        <button class="btn go" data-nav data-act="close"><span class="cap">SPACE</span>▶ Keep playing</button>
        ${places}
        <div class="quiet">
          ${api.canLeave ? '<button class="btn" data-nav data-act="leave">Leave this lesson</button>' : '<button class="btn" data-nav data-act="board">Quest board</button>'}
          <button class="btn" data-nav data-act="more">Settings</button>
        </div>
        ${keys(['↑', '↓'])}`;
    } else if (page === 'more') {
      // SETTINGS (docs/design/12, round two): only what a child or a teacher reaches for — sound, mute, read aloud and
      // the two easier controls a child needs mid-play. Everything else is one quiet MORE row away (page 'all').
      const sndRow = (key) => { const r = snd && api.sound.rows.find((x) => x.key === key); if (!r) return ''; const v = snd[key];
        return row(esc(r.label === 'Mute all' ? 'Mute' : r.label), `<button class="opt flip${v ? ' sel' : ''}" data-nav data-act="snd:${r.key}:flip" aria-pressed="${!!v}" title="${esc(r.help)}">${v ? 'On' : 'Off'}</button>`); };
      this.settingsEl.innerHTML = `<h2>Settings</h2>
        <button class="btn go" data-nav data-act="back">◀ Back</button>
        <div class="short">
          ${row('Sound', slider('vol', vol, 'Sound'))}
          ${sndRow('muted')}
          ${row('Read aloud', flip('readAloud', true, false))}
          ${row('Slower', flip('slower', true, false))}
          ${row('Tap to latch', flip('latch', true, false))}
        </div>
        <div class="quiet"><button class="btn" data-nav data-act="all">More</button></div>
        ${keys(['↑', '↓', '←', '→'])}`;
    } else {
      // MORE: the rest, unchanged in what they do and where they are stored — crew and codes, the sound mix, the
      // picture and the other easier controls. Three columns that fit a 1280×720 Chromebook (QA3 P1-8).
      const mix = snd ? api.sound.rows.filter((r) => r.key !== 'muted').map((r) => {
        const v = snd[r.key];
        if (typeof r.values[0] === 'boolean') return row(esc(r.label), `<button class="opt flip${v ? ' sel' : ''}" data-nav data-act="snd:${r.key}:flip" aria-pressed="${!!v}" title="${esc(r.help)}">${v ? 'On' : 'Off'}</button>`);
        return row(esc(r.label), slider(`snd:${r.key}:`, Math.round(v * 10), r.label));
      }).join('') : '';
      this.settingsEl.innerHTML = `<h2>More</h2>
      <div class="menu-cols">
        <div class="menu-col">
          <div class="row wide"><button class="btn go" data-nav data-act="back">◀ Back</button></div>
          <h3>Crew</h3>
          <div class="row wide"><button class="btn" data-nav data-act="crew">Switch crew</button></div>
          <div class="row wide"><button class="btn" data-nav data-act="mycode">My save code</button></div>
          <div class="row wide"><button class="btn" data-nav data-act="entercode">Enter a code</button></div>
        </div>
        <div class="menu-col sound"><h3>Sound</h3>
          ${mix}
        </div>
        <div class="menu-col"><h3>Screen</h3>
          ${row('Quality', opt('quality', 'auto', 'Auto') + opt('quality', 'low', 'Low') + opt('quality', 'medium', 'Med') + opt('quality', 'high', 'High'))}
          ${row('Less motion', flip('motion', 'reduced', 'full'))}
          ${row('Easier input', flip('easyInput', true, false))}
        </div>
      </div>
      ${keys(['↑', '↓', '←', '→'])}`;
    }
    this.settingsEl.hidden = false;
    if (!reopen) { this.sound('cardOpen'); this.reading('menu', true); }
    this.settingsEl.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.set) {
        let v = b.dataset.val; if (v === 'true') v = true; else if (v === 'false') v = false;
        api.set(b.dataset.set, v);
      } else if (b.dataset.act === 'more' || b.dataset.act === 'all') { this.openSettings(api, b.dataset.act); return; }
      else if (b.dataset.act === 'back') {   // MORE → SETTINGS → page one; focus lands on the row you came from
        const from = this._settingsPage === 'all' ? 'all' : 'more';
        this.openSettings(api, from === 'all' ? 'more' : 'main');
        const all = [...this.settingsEl.querySelectorAll('[data-nav]')]; this.menu.focus(Math.max(0, all.findIndex((x) => x.dataset.act === from))); return;
      }
      else api.act(b.dataset.act);
      if (!this.settingsEl.hidden) { const idx = this.menu ? this.menu.index : 0; this.openSettings(api, this._settingsPage); this.menu.focus(idx); }
    };
    const sp = spatialNav(this.settingsEl, { sound: this.sound }), DIR = { w: 'up', a: 'left', s: 'down', d: 'right' };
    this.menu = { focus: sp.focus, get index() { return sp.index; }, key: (n) => { if (n === 'g') { api.act('close'); return true; } return sp.key(DIR[n] || n); } };
    this.menu.focus(0);   // "Keep playing": the first Space is always safe
  }

  /** A small "LATCH ON" chip under the crew chip while Tap to latch is on (QA3 P1-8). */
  setLatch(on) {
    if (!this.latchEl) { this.latchEl = el('div', '', '✋ Latch on'); this.latchEl.id = 'latchChip'; this.root.appendChild(this.latchEl); }
    this.latchEl.hidden = !on;
  }
  closeSettings() { if (!this.settingsEl.hidden) { this.sound('cardClose'); this.reading('menu', false); } this.settingsEl.hidden = true; this.menu = null; }
  get settingsOpen() { return !this.settingsEl.hidden; }

  // ---- save code: show it, or type one in with arrows + Space (or the keyboard) ----
  /** codeCard(code, crewText) → Promise. A big, copyable code in 4-letter groups. */
  codeCard(code, crew) {
    const tiles = code ? code.split('-').map((g) => `<span class="cc-group">${[...g].map((ch) => `<i>${esc(ch)}</i>`).join('')}</span>`).join('') : '';
    return this.card({ kicker: 'SAVE CODE', title: 'Your save code', buttons: [{ label: 'Done ✓', value: 'ok' }],
      body: code ? `<p class="cc-crew">${esc(crew)}</p><div class="cc-code" role="img" aria-label="Save code ${esc(code.replace(/-/g, '').split('').join(' '))}">${tiles}</div><p>Copy it onto paper. On any computer: menu, then <b>Enter a save code</b>.</p>`
        : '<p>No crew yet. Start playing and your code appears here.</p>' });
  }

  /**
   * codePad({ alphabet, length, submit(code) → { ok, message } }) → Promise<result|null>.
   * Keys-only keypad: arrows move, Space picks a letter; ⌫ deletes; ✓ tries the code. Typing works too.
   */
  codePad({ alphabet, length, submit }) {
    if (!this.padEl) { this.padEl = el('div', 'panel codepad'); this.padEl.hidden = true; this.padEl.setAttribute('role', 'dialog'); document.body.appendChild(this.padEl); }
    const pad = this.padEl;
    let typed = '';
    return new Promise((resolve) => {
      const prev = this.menu;
      pad.innerHTML = `<h2>Enter a save code</h2><div class="cp-slots" aria-live="polite"></div><p class="cp-note">Pick each letter with the arrows and SPACE.</p>
        <div class="cp-keys">${[...alphabet].map((ch) => `<button class="cp-key" data-nav data-ch="${esc(ch)}">${esc(ch)}</button>`).join('')}</div>
        <div class="row wide"><button class="btn" data-nav data-act="del">⌫ Delete</button><button class="btn go" data-nav data-act="ok">✓ Done</button><button class="btn" data-nav data-act="back">Back</button></div>`;
      const slots = pad.querySelector('.cp-slots'), note = pad.querySelector('.cp-note');
      const draw = () => { slots.innerHTML = Array.from({ length }, (_, k) => `<i class="${k === typed.length ? 'cur' : ''}">${esc(typed[k] || '')}</i>${k % 4 === 3 && k < length - 1 ? '<b>–</b>' : ''}`).join(''); };
      const add = (ch) => { if (typed.length < length && alphabet.includes(ch)) { typed += ch; draw(); } };
      const finish = (r) => { pad.hidden = true; removeEventListener('keydown', onKey, true); this.menu = prev; this._padClose = null; resolve(r); };
      const tryIt = () => {
        if (typed.length < length) { note.textContent = `That is ${typed.length} letters. A code has ${length}.`; return; }
        const r = submit(typed);
        if (r && r.ok) finish(r); else note.textContent = (r && r.message) || 'That code did not work. Check each letter.';
      };
      const onKey = (e) => {
        const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
        if (e.key === 'Backspace') { typed = typed.slice(0, -1); draw(); e.preventDefault(); }
        else if (e.key === 'Enter') { tryIt(); e.preventDefault(); }
        else if (e.key.length === 1 && /[a-z0-9]/i.test(e.key)) add(e.key.toUpperCase());
      };
      pad.onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.ch) add(b.dataset.ch);
        else if (b.dataset.act === 'del') { typed = typed.slice(0, -1); draw(); }
        else if (b.dataset.act === 'ok') tryIt();
        else if (b.dataset.act === 'back') finish(null);
      };
      addEventListener('keydown', onKey, true);
      draw(); pad.hidden = false;
      this._padClose = () => finish(null);
      this.menu = spatialNav(pad, { sound: this.sound }); this.menu.focus(0);
    });
  }
  get padOpen() { return !!(this.padEl && !this.padEl.hidden); }
  closePad() { if (this._padClose) this._padClose(); }

  /** Juice for a press (docs §4): the on-screen keycap in the use-prompt squashes to 108% × 86% and springs back. */
  pressCap() {
    const c = this.promptEl.querySelector('.cap'); if (!c) return;
    c.classList.remove('squash'); void c.offsetWidth; c.classList.add('squash');
  }

  /**
   * A sticker stamps onto your crew chip (docs §4 "star earned"): it lands 130% → 100% with a burst of ten little
   * squares in palette colours. Less motion (body.calm): it just fades in. Gone after ~1.8 s.
   */
  sticker(text = '★') {
    const st = el('div', 'sticker', `<b>${esc(text)}</b>`);
    const cols = ['#a6ee70', '#ffbf00', '#ff6caf', '#3fd0c9', '#ffffff'];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.random() * 0.4, r = 46 + Math.random() * 26;
      const p = el('i'); p.style.cssText = `--dx:${(Math.cos(a) * r).toFixed(0)}px;--dy:${(Math.sin(a) * r).toFixed(0)}px;--c:${cols[i % cols.length]}`;
      st.appendChild(p);
    }
    this.root.appendChild(st);
    setTimeout(() => st.remove(), 1900);
  }

  flash(color = '#fff', amt = 0.8) {
    const f = this.flashEl; f.style.transition = 'none'; f.style.background = color; f.style.opacity = amt;
    requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = 'opacity 0.6s'; f.style.opacity = 0; }));
  }
  fade(on, ms = 350) { this.fadeEl.style.transition = `opacity ${ms}ms`; this.fadeEl.style.opacity = on ? 1 : 0; }
}
