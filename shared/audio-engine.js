// MAKEY MAKEY WORLD — shared/audio-engine.js
// ONE audio engine for the whole tab: the world, the Quest Runner and every mini-game share one AudioContext,
// one master bus, one musical key and one set of ducking rules. Design: docs/design/09-MUSIC-AND-SOUND.md (§5, §6).
// Hardened from the lab prototype (web/_audio-lab/engine.js). Everything is synthesized: no files, no fetches.
//
//   import { getAudioEngine } from '../shared/audio-engine.js';
//   const audio = getAudioEngine();          // one per tab; inside a same-origin iframe it reuses the parent's engine
//   audio.sfx('press', { key: 'left' });     // bank sound (shared/audio-bank.js); opts: gain, at, + the sound's own
//   audio.stinger('levelClear');             // quantised to the next eighth when music runs
//   audio.music.play('anglepark');           // cross-fades over one bar; sets the key the SFX are tuned to
//   audio.music.setState('explore');         // explore | near | reading | quiet | game0…game4 | bloom
//   audio.music.reading(true);               // "reading mode" (a card with sentences is up); refcounted
//   const m = audio.music.claim('runner', { win: window });   // own the music: m.play / m.setState / m.release();
//                                            // a lower owner gets its theme + state back when the top one lets go
//   audio.music.setRichness(done / 10);
//   audio.duck(true);                        // a voice is speaking (sfx.say does this); refcounted
//   const h = audio.hold({ key: 'space' });  // a hum while a key is held: h.set({ midi, gain, lp }); h.stop()
//   audio.music.nextGrid(2); audio.music.onStep(fn);   // rhythm games take their beat from the audio clock
//   audio.set({ music: 0.6, sfx: 0.8, quiet, fewerSounds, muted });   // persisted per device (SOUND_STORE_KEY)
//   audio.setVolume(0.8);                    // "Everything" (the profile's `volume`; saved by shared/save.js)
//
// Promises this module keeps:
//   - It NEVER throws from a sound call. No audio device, no gesture yet, a closed context: a quiet no-op.
//   - No AudioContext before a trusted user gesture (no autoplay warnings). It wakes on the first key / tap.
//   - Never queues sounds on a sleeping context: they are dropped (they would all fire late at once).
//   - The master is a zero-latency soft clipper (linear to -4.4 dBFS, never above -0.2 dBFS); levels give headroom.
//   - A voice budget (56 sources, 40 on the LOW tier); low-priority sounds are dropped first, nothing is queued.
//   - The context is suspended while the tab is hidden and resumed when it comes back.
//   - It also runs on an OfflineAudioContext (createAudioEngine({ context })) so tools can render and measure it.

import { SFX_BANK, TOP15, LOW_PRIORITY, FEWER_DROP_NAMES, FEWER_DROP_CATS } from './audio-bank.js';
import { THEMES, STINGERS, THEME_ORDER, mtof, n2m } from './audio-themes.js';

export { SFX_BANK, TOP15, THEMES, STINGERS, THEME_ORDER, mtof, n2m };

// ---- mix (docs §5.2; change both together) -------------------------------------------------------------------------
export const MIX = Object.freeze({
  music: 0.62, sfx: 1.0, reverbReturn: 0.55,
  cat: Object.freeze({ press: 0.9, ui: 0.75, feedback: 1.0, world: 0.8, step: 0.55, voice: 0.55, drum: 0.9, stinger: 0.42 }),
});

// Music states: per-layer levels [bed, pulse, groove, tune, sparkle], lowpass Hz, bus gain (docs §2.1).
export const STATES = Object.freeze({
  explore: { layers: [1, 1, 1, 1, 0], lp: 12000, gain: 1 },
  near:    { layers: [1, 1, 1, 1, 1], lp: 12000, gain: 1 },
  bloom:   { layers: [1, 1, 1, 1, 1, 1, 1], lp: 14000, gain: 1.12 },
  // Reading: the doc table says gain 0.5; measured, that sat only ~5 LU under a focus bed's game0 (bed only) and ~7 under
  // the runner's game1. 0.27 (and no layer the covered state had off, see applyState) keeps it ≥ 10 LU under every
  // explore / near / game state of every theme (tools/test-audio.mjs §13; shots/audio-engine/followups.txt).
  reading: { layers: [1, 0.55, 0, 0, 0], lp: 1100, gain: 0.27 },
  quiet:   { layers: [1, 0.7, 0, 0.6, 0], lp: 3200, gain: 0.5 },
  game0:   { layers: [1, 0, 0, 0, 0], lp: 9000, gain: 0.9 },
  game1:   { layers: [1, 1, 0, 0, 0], lp: 10000, gain: 0.9 },
  game2:   { layers: [1, 1, 1, 0, 0], lp: 12000, gain: 0.9 },
  game3:   { layers: [1, 1, 1, 1, 0], lp: 12000, gain: 0.9 },
  // Levels 4 and 5 of a six-level game (playtest 4 P2-4: levels 3, 4 and 5 all sounded like game3). On the LOW tier each
  // adds a "lift" track of the focus bed (layers 5 and 6: an answering voice at level 4, a brighter rhythm at level 5,
  // both at level 6). Lift tracks exist only on LOW, so on the high tier these two states sound exactly like game3.
  game3b:  { layers: [1, 1, 1, 1, 0, 1, 0], lp: 12000, gain: 0.9 },
  game3c:  { layers: [1, 1, 1, 1, 0, 0, 1], lp: 12000, gain: 0.9 },
  game4:   { layers: [1, 1, 1, 1, 1, 1, 1], lp: 12000, gain: 0.95 },
});

export const VOICES = Object.freeze({ high: 56, low: 40 });
// LOW tier (the classroom Chromebook) only: stingers sit this much lower (−8 dB; the bank's `win` and `great` carry their
// own lowGain), so a level clear lands within 6 LU (momentary) of the quietest focus-bed state it can play over, and a
// lesson finish within 6 LU of the district theme (playtest 4 P2-3: 9–13 LU above). Presses are untouched.
export const LOW_SUCCESS_GAIN = 0.4;
// LOW tier: the most voices the music may sound at once (the rest of the 40 are the sound effects'; playtest 4 P1-6).
export const MUSIC_VOICES_LOW = 14;
// LOW tier: the lean arrangement (fewer partials and chord notes) plays about 1 dB softer; this puts it back.
export const LOW_MUSIC_MAKEUP = 1.12;
const DUCK = Object.freeze({ speechMusic: 0.4, speechSfx: 0.7, stinger: 0.56 });

// ---- settings (docs §5.5) --------------------------------------------------------------------------------------------
// Per DEVICE, like the "Easier controls" (makeyworld.a11y.v1), but in a key of their own: the kit rewrites the a11y key
// through normalizeA11y(), which keeps only its own five fields, so sound settings stored there would be wiped.
// The "Everything" volume stays the profile's `volume` in shared/save.js; callers pass it to setVolume().
export const SOUND_STORE_KEY = 'makeyworld.sound.v1';
export const SOUND_DEFAULTS = Object.freeze({ music: 0.6, sfx: 0.8, quiet: false, fewerSounds: false, muted: false });
const TENTHS = Object.freeze([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
/** Rows for a Sound menu (G menu, the kit's pause menu). values[i] is what set() takes; the menu shows 0–10 / off-on. */
export const SOUND_ROWS = Object.freeze([
  Object.freeze({ key: 'music', label: 'Music', help: 'How loud the music is.', values: TENTHS, preview: 'menuMove' }),
  Object.freeze({ key: 'sfx', label: 'Sounds', help: 'How loud the sounds are.', values: TENTHS, preview: 'good' }),
  Object.freeze({ key: 'quiet', label: 'Quiet classroom', help: 'Softer sounds and calm music, for a room full of players.', values: Object.freeze([false, true]), preview: 'press' }),
  Object.freeze({ key: 'fewerSounds', label: 'Fewer sounds', help: 'Only the sounds that tell you how you did.', values: Object.freeze([false, true]), preview: 'snap' }),
  Object.freeze({ key: 'muted', label: 'Mute all', help: 'No sound at all.', values: Object.freeze([false, true]), preview: 'menuSelect' }),
]);

const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(+v) ? +v : 0));
const yes = (v) => v === true || v === 1 || v === '1' || v === 'on' || v === 'true' || v === 'yes';
const tenth = (v, fb) => (v === undefined || v === null || v === '' || !Number.isFinite(+v) ? fb : Math.round(clamp01(+v) * 10) / 10);

/** Clean any object into { music, sfx, quiet, fewerSounds, muted }. */
export function normalizeSound(o) {
  const s = o && typeof o === 'object' ? o : {};
  return {
    music: tenth(s.music, SOUND_DEFAULTS.music),
    sfx: tenth(s.sfx, SOUND_DEFAULTS.sfx),
    quiet: yes(s.quiet),
    fewerSounds: yes(s.fewerSounds),
    muted: yes(s.muted),
  };
}
function defaultStorage(win) { try { return win && win.localStorage ? win.localStorage : null; } catch (_) { return null; } }
/** The saved sound settings for this device (defaults when storage is blocked or empty). Never throws. */
export function loadSound(storage) {
  try { const raw = storage ? storage.getItem(SOUND_STORE_KEY) : null; return normalizeSound(raw ? JSON.parse(raw) : SOUND_DEFAULTS); }
  catch (_) { return normalizeSound(SOUND_DEFAULTS); }
}
/** Merge `patch` into the saved settings and return them. Never throws (private mode just forgets on close). */
export function saveSound(patch, storage) {
  const next = normalizeSound({ ...loadSound(storage), ...(patch || {}) });
  try { if (storage) storage.setItem(SOUND_STORE_KEY, JSON.stringify(next)); } catch (_) { /* storage blocked */ }
  return next;
}
/** Teacher / test link overrides (applied, never saved): ?sound=quiet|fewer|off|on  ?music=0..10  ?sounds=0..10 */
export function soundOverrides(search) {
  const out = {};
  let q; try { q = new URLSearchParams(search || ''); } catch (_) { return out; }
  const s = (q.get('sound') || '').toLowerCase();
  if (s === 'quiet') out.quiet = true;
  if (s === 'fewer') out.fewerSounds = true;
  if (s === 'off' || s === 'mute' || s === 'muted') out.muted = true;
  if (s === 'on') out.muted = false;
  const tens = (k) => { const v = q.get(k); return v !== null && v !== '' && Number.isFinite(+v) ? Math.round(Math.max(0, Math.min(10, +v))) / 10 : undefined; };
  if (tens('music') !== undefined) out.music = tens('music');
  if (tens('sounds') !== undefined) out.sfx = tens('sounds');
  return out;
}

function softClipCurve() {
  // Input is pre-scaled by 0.5, so x in [-1, 1] stands for a real signal in [-2, 2].
  // Linear (untouched) up to 0.6, then a tanh knee that can never pass 0.98. Zero latency, no pumping.
  const N = 8193, c = new Float32Array(N), T = 0.6, L = 0.98;
  for (let i = 0; i < N; i++) {
    const x = (i / (N - 1)) * 2 - 1, r = Math.abs(x) * 2;
    const y = r <= T ? r : T + (L - T) * Math.tanh((r - T) / (L - T));
    c[i] = Math.sign(x) * y;
  }
  return c;
}

function resolveQuality(q, win) {
  if (q === 'low' || q === 'high') return q;
  try {
    const nav = win && win.navigator;
    if (nav && ((nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) || (nav.deviceMemory && nav.deviceMemory <= 2))) return 'low';
  } catch (_) { /* ignore */ }
  return 'high';
}

/**
 * Make an engine. Most code wants getAudioEngine() (one per tab) instead.
 * @param {object} [opts]
 * @param {Window|null} [opts.win]        window to listen on (gestures, visibility, storage); default `window`
 * @param {BaseAudioContext} [opts.context]  use this context (e.g. an OfflineAudioContext for tools); no gesture needed
 * @param {'auto'|'low'|'high'} [opts.quality]  LOW: no room reverb, no sparkle layer, 40 voices, 200 ms look-ahead
 * @param {number} [opts.volume=0.8]      "Everything" volume 0..1 (runtime; the profile saves it)
 * @param {Storage|null} [opts.storage]   where sound settings persist (default localStorage; null = memory only)
 * @param {object} [opts.overrides]       settings applied but not saved (default: from the page URL, see soundOverrides)
 * @param {number} [opts.seed]            RNG seed (offline renders are exact and repeatable)
 */
export function createAudioEngine(opts = {}) {
  const win = opts.win !== undefined ? opts.win : (typeof window !== 'undefined' ? window : null);
  const doc = (() => { try { return win && win.document ? win.document : null; } catch (_) { return null; } })();
  const given = opts.context || null;
  const live = !(given && typeof given.startRendering === 'function');
  let AC = null;
  try { AC = (win && (win.AudioContext || win.webkitAudioContext)) || null; } catch (_) { AC = null; }
  const storage = opts.storage !== undefined ? opts.storage : (given && !live ? null : defaultStorage(win));
  let saved = loadSound(storage);
  let over = { ...(opts.overrides || (() => { try { return soundOverrides(win && win.location ? win.location.search : ''); } catch (_) { return {}; } })()) };
  let volume = clamp01(opts.volume === undefined ? 0.8 : opts.volume);
  let quality = resolveQuality(opts.quality || (() => { try { const q = new URLSearchParams(win.location.search); return q.get('quality') || q.get('q'); } catch (_) { return null; } })(), win);
  let seed = ((opts.seed === undefined ? (live ? (Date.now() & 0xffff) || 7 : 7) : opts.seed) >>> 0) || 7;
  const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rv = (pct) => 1 + (rand() * 2 - 1) * pct;
  const pick = (arr) => arr[Math.floor(rand() * arr.length) % arr.length];

  let ctx = null, dead = false, gestured = false, hiddenPause = false, B = null, duckN = 0;
  const stats = { sources: 0, active: 0, peak: 0, dropped: 0, spans: [] };
  const on = { caption: new Set(), change: new Set(), step: new Set() };
  const emit = (set, ...a) => { for (const fn of Array.from(set)) { try { fn(...a); } catch (err) { try { console.error('[audio] listener error', err); } catch (_) { /* ignore */ } } } };
  const maxVoices = () => (quality === 'low' ? VOICES.low : VOICES.high);
  const settings = () => ({ ...saved, ...over });
  const isMuted = () => !!settings().muted;

  // ---- context -------------------------------------------------------------------------------------------------------
  function gestureSeen() {
    if (gestured) return true;
    // Same-origin frames share activation with their parent page, so a game inside the world can sound at once.
    try { return !!(win && win.navigator && win.navigator.userActivation && win.navigator.userActivation.hasBeenActive); } catch (_) { return false; }
  }
  function build() {
    if (ctx || dead) return ctx;
    if (given) ctx = given;
    else {
      if (!AC || !gestureSeen()) return null;
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (_) { ctx = null; AC = null; return null; }
    }
    try { makeGraph(); applySettings(true); }
    catch (err) { try { console.error('[audio] could not build the audio graph', err); } catch (_) { /* ignore */ } if (!given) { try { ctx.close(); } catch (_) { /* ignore */ } } ctx = null; AC = null; B = null; return null; }
    if (wanted) { const w = wanted; wanted = null; music.play(w.id, w.opts); }
    return ctx;
  }
  function resumeCtx() {
    if (!ctx || !live || ctx.state === 'running' || ctx.state === 'closed') return;
    try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* ignore */ }
  }
  /** A context that can take sound right now, or null (and the caller drops the sound). */
  function ready() {
    if (dead || isMuted()) return null;
    const c = build();
    if (!c) return null;
    if (!live) return c;
    if (c.state !== 'running') { if (!hiddenPause) resumeCtx(); return null; }
    return c;
  }
  /** Wake the audio up (call from a key / tap handler; the engine also does it by itself on the first gesture). */
  function unlock() {
    if (dead) return api;
    gestured = true;
    const c = build();
    if (c && live && c.state === 'suspended' && !hiddenPause && !(doc && doc.hidden)) resumeCtx();
    return api;
  }

  // ---- the graph (docs §5.1) -------------------------------------------------------------------------------------------
  const G = (v, dest) => { const g = ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; };
  function makeGraph() {
    const out = G(1, ctx.destination);                                // Everything × quiet × mute
    const clip = ctx.createWaveShaper(); clip.curve = softClipCurve(); clip.connect(out);
    const master = G(0.5, clip);
    const musicVol = G(MIX.music, master);                            // Music slider
    const musicSting = G(1, musicVol);                                // stinger dip
    const musicDuck = G(1, musicSting);                               // speech dip
    const musicMode = G(1, musicDuck);                                // state gain (reading, game…)
    const musicLP = ctx.createBiquadFilter(); musicLP.type = 'lowpass'; musicLP.frequency.value = 12000; musicLP.Q.value = 0.5; musicLP.connect(musicMode);
    const musicAir = ctx.createBiquadFilter(); musicAir.type = 'highshelf'; musicAir.frequency.value = 2500; musicAir.gain.value = 3; musicAir.connect(musicLP);
    const musicIn = G(1, musicAir);
    // The world's old generative music (js/engine/audio.js) plugs in here: same level as before at the default Music
    // setting, and it follows the Music slider, ducking, mute and quiet classroom.
    const legacyMusic = G(1 / MIX.music, musicDuck);
    const sfxVol = G(MIX.sfx, master);                                // Sounds slider
    const sfxDuck = G(1, sfxVol);
    const sfxTone = ctx.createBiquadFilter(); sfxTone.type = 'lowpass'; sfxTone.frequency.value = 16000; sfxTone.Q.value = 0.5; sfxTone.connect(sfxDuck);
    const cat = {};
    for (const k of Object.keys(MIX.cat)) cat[k] = G(MIX.cat[k], k === 'stinger' ? sfxDuck : sfxTone);
    // Raw building-block calls from sfx.js (note, chord, sweep, noise…) keep the old soft limiter on their own bus, so
    // the ~900 hand-tuned gains in the games keep their loudness until each game moves to bank sounds. Bank sounds,
    // stingers and music never pass through it (a compressor smears exactly the transients the bank is built on).
    const legacy = G(1);
    const legacyComp = ctx.createDynamicsCompressor();
    legacyComp.threshold.value = -14; legacyComp.knee.value = 10; legacyComp.ratio.value = 14; legacyComp.attack.value = 0.003; legacyComp.release.value = 0.18;
    legacy.connect(legacyComp); legacyComp.connect(sfxTone);
    // One small "room" (generated impulse). Built unless the LOW tier; switched off by quiet classroom.
    const revIn = G(1);
    let conv = null, revRet = null;
    if (quality !== 'low') {
      const sr = ctx.sampleRate, len = Math.floor(sr * 0.85), ir = ctx.createBuffer(2, len, sr);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c); let lp = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len, e = Math.pow(1 - t, 2.2) * Math.exp(-3.2 * t), k = 0.55 - 0.4 * t;
          lp += k * ((rand() * 2 - 1) - lp);
          d[i] = i < sr * 0.008 ? 0 : lp * e;                         // 8 ms pre-delay keeps attacks dry
        }
      }
      conv = ctx.createConvolver(); conv.buffer = ir;
      revRet = G(MIX.reverbReturn, master); conv.connect(revRet);
    }
    B = { out, clip, master, musicVol, musicSting, musicDuck, musicMode, musicLP, musicAir, musicIn, legacyMusic, sfxVol, sfxDuck, sfxTone, cat, legacy, legacyComp, revIn, conv, revRet, revOn: false };
    setReverb(true);
    if (duckN > 0) { musicDuck.gain.value = DUCK.speechMusic; sfxDuck.gain.value = DUCK.speechSfx; }   // a voice started before the graph
  }
  function setReverb(want) {
    if (!B || !B.conv) return;
    const onNow = !!want && !settings().quiet && quality !== 'low';
    if (onNow === B.revOn) return;
    try { if (onNow) B.revIn.connect(B.conv); else B.revIn.disconnect(); } catch (_) { /* ignore */ }
    B.revOn = onNow;
  }
  const param = (p, v, when, tau) => {
    try {
      p.cancelScheduledValues(when);                                  // the newest call wins over anything planned later
      if (tau === 0) p.setValueAtTime(v, when); else p.setTargetAtTime(v, when, tau);
    } catch (_) { /* ignore */ }
  };

  // Noise: 2 s each of white, pink (Kellet), brown. Made once per context.
  const noiseBufs = {};
  function noiseBuf(color) {
    if (noiseBufs[color]) return noiseBufs[color];
    const len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = rand() * 2 - 1;
      if (color === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22; }
      else if (color === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else d[i] = w;
    }
    return (noiseBufs[color] = b);
  }

  // ---- primitives ------------------------------------------------------------------------------------------------------
  const FT = { lp: 'lowpass', hp: 'highpass', bp: 'bandpass' };
  const hz = (f) => Math.max(10, Math.min(20000, Number.isFinite(+f) ? +f : 440));
  let lastEnd = 0;                                                    // latest end time of the sound being built
  function chain(src, t, filt, dest, keep) {
    let node = src;
    for (const s of (Array.isArray(filt) ? filt : filt ? [filt] : [])) {
      const f = ctx.createBiquadFilter(); f.type = FT[s.type] || s.type || 'lowpass';
      f.frequency.setValueAtTime(hz(s.f), t);
      if (s.f1) f.frequency.exponentialRampToValueAtTime(hz(s.f1), t + (s.ft || 0.1));
      f.Q.value = s.q == null ? 0.7 : s.q;
      node.connect(f); node = f; keep.push(f);
    }
    node.connect(dest);
  }
  function envelope(g, t, a, h, d, peak) {
    const p = Math.max(1e-5, peak);
    if (a > 0) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(p, t + a); } else g.gain.setValueAtTime(p, t);
    if (h > 0) g.gain.setValueAtTime(p, t + a + h);
    g.gain.exponentialRampToValueAtTime(p * 0.001, t + a + h + d);    // d = time to fall 60 dB
    g.gain.linearRampToValueAtTime(0, t + a + h + d + 0.008);
    return t + a + h + d + 0.008;
  }
  function count(node, t, end, nodes, rec) {
    stats.sources++;
    if (end > lastEnd) lastEnd = end;
    if (rec && enforce) { rec.src = node; rec.e = end; V.push(rec); }
    if (!live) { stats.spans.push(t, end); return; }
    stats.active++;
    node.onended = () => { stats.active = Math.max(0, stats.active - 1); if (rec) rec.e = Math.min(rec.e, -1); for (const n of nodes) { try { n.disconnect(); } catch (_) { /* ignore */ } } };
  }

  // ---- voices (docs §5.3): a time-aware budget with stealing -------------------------------------------------------------
  // A source counts against the cap only while it SOUNDS ([start, end) on the audio clock), not from the moment it is
  // scheduled: a stinger written 0.5 s ahead does not crowd out a key press now. When a new voice would push the number
  // sounding at some moment to the cap, the engine steals the least audible voice alive then (the quietest, after its
  // envelope has decayed; SFX before music; the oldest on a tie) with a 5 ms fade. Stinger voices, the most recent
  // `press` and held hums are never stolen; a new voice is only refused when nothing can be stolen.
  // vCtx is the context of the sound being built: kind ('sfx' | 'music' | 'stinger' | 'hold'), its gain scale, protection.
  const enforce = live || !!opts.enforceVoices;
  const V = [];                                                       // { s, e, pk, k0, dk, kind, prot, g, src, xs }
  const vCtx = { kind: 'sfx', scale: 1, prot: false, group: null };
  const KIND_W = { sfx: 1, music: 2, stinger: Infinity, hold: Infinity };
  stats.stolen = 0; stats.over = 0; stats.musicSkipped = 0; stats.trimmed = 0; stats.musicPeak = 0; stats.stolenBy = {};   // musicSkipped: music notes left out because every free voice was a sound effect's; trimmed: music tails the music itself ended (its budget, or the full cap)
  function vPrune() { const now = ctx ? ctx.currentTime : 0; for (let i = V.length - 1; i >= 0; i--) if (V[i].e <= now) V.splice(i, 1); }
  function countAt(p) { let n = 0; for (const r of V) if (r.s <= p && r.e > p) n++; return n; }
  /** How loud a voice still is at time p (its envelope's peak × the scale it was made with, decayed). */
  function levelAt(r, p) { return r.pk * (p <= r.k0 ? 1 : Math.pow(10, (-3 * (p - r.k0)) / r.dk)); }
  function cut(r, at, own = false) {
    const c = Math.max(at, ctx.currentTime + 0.003);
    try {
      if (r.s >= c - 0.002) { r.src.stop(r.s); for (const x of r.xs) x.stop(r.s); }    // not started yet: it never sounds
      else {
        const gp = r.g.gain;
        if (gp.cancelAndHoldAtTime) gp.cancelAndHoldAtTime(c); else gp.cancelScheduledValues(c);
        gp.setTargetAtTime(0, c, 0.005);
        r.src.stop(c + 0.04); for (const x of r.xs) x.stop(c + 0.04);
      }
    } catch (_) { /* already stopped */ }
    r.e = Math.max(r.s, Math.min(r.e, at));
    if (own) stats.trimmed++; else { stats.stolen++; const k = `${vCtx.kind}<${r.kind}`; stats.stolenBy[k] = (stats.stolenBy[k] || 0) + 1; }   // stolenBy: 'taker<victim' kinds
  }
  /** May a voice sounding over [t, end) start? Steals what it must; false = refused (counted in stats.dropped). */
  function admit(t, end) {
    if (!enforce) return true;
    vPrune();
    const cap = maxVoices(), prot = vCtx.prot || KIND_W[vCtx.kind] === Infinity;
    if (vCtx.kind === 'music') {
      // The music's own budget (LOW: MUSIC_VOICES_LOW): a new note ends the quietest music tail still sounding, so the
      // theme never takes the voices the sound effects need (counted in stats.trimmed, never in stats.stolen).
      const mcap = quality === 'low' ? MUSIC_VOICES_LOW : Infinity;
      for (let g = 0; g < 8; g++) {
        let n = 0, q = null, qs = Infinity;
        for (const r of V) if (r.kind === 'music' && r.s <= t && r.e > t) { n++; const l = levelAt(r, t); if (l < qs) { qs = l; q = r; } }
        if (n + 1 > stats.musicPeak) stats.musicPeak = Math.min(n + 1, mcap);
        if (n < mcap || !q) break;
        cut(q, t, true);
      }
    }
    for (let guard = 0; guard < 24; guard++) {
      let p = null, worst = 0;
      if ((worst = countAt(t)) >= cap) p = t;
      else for (const r of V) {
        if (r.s > t && r.s < end) { const n = countAt(r.s); if (n > worst) worst = n; if (n >= cap && (p === null || r.s < p)) p = r.s; }
      }
      if (p === null) { if (worst + 1 > stats.peak) stats.peak = worst + 1; return true; }
      let best = null, bestScore = Infinity;
      for (const r of V) {
        if (r.prot || !(r.s <= p && r.e > p)) continue;
        const w = KIND_W[r.kind]; if (w === Infinity) continue;
        if (vCtx.kind === 'music' && r.kind !== 'music') continue;           // music never steals a sound effect's voice
        const sc = levelAt(r, p) * w;
        if (sc < bestScore || (sc === bestScore && best && r.s < best.s)) { best = r; bestScore = sc; }
      }
      if (!best) { if (prot) { stats.over++; return true; } if (vCtx.kind === 'music') stats.musicSkipped++; else stats.dropped++; return false; }
      cut(best, p, vCtx.kind === 'music');                               // music ending its own quietest tail: a trim, not a steal
    }
    stats.dropped++; return false;
  }
  function record(t, a, hold, d, peak, g, xs) {
    const r = { s: t, e: Infinity, pk: peak * vCtx.scale, k0: t + a + hold, dk: Math.max(0.01, d), kind: vCtx.kind, prot: vCtx.prot, g, src: null, xs: xs || [] };
    if (vCtx.group) vCtx.group.push(r);
    return r;
  }
  /** Run fn with the voice context set (kind, gain scale, protection, a group that collects the voices it makes). */
  function withVoices(o, fn) {
    const old = { kind: vCtx.kind, scale: vCtx.scale, prot: vCtx.prot, group: vCtx.group };
    Object.assign(vCtx, o);
    try { return fn(); } finally { Object.assign(vCtx, old); }
  }

  /** One enveloped oscillator. p: type f f1 pt f2 pt2 det a h d g fm{ratio,index,index1,d} vib{rate,cents,delay,decay} am{rate,depth} filt */
  function tone(dest, t, p) {
    const a = p.a == null ? 0.002 : p.a, h = p.h || 0, d = p.d == null ? 0.15 : Math.max(0.005, p.d), f = hz(p.f);
    if (!admit(t, t + a + h + d + 0.008)) return;
    const osc = ctx.createOscillator(); osc.type = p.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (p.f1) osc.frequency.exponentialRampToValueAtTime(hz(p.f1), t + (p.pt || a + h + d));
    if (p.f2) osc.frequency.exponentialRampToValueAtTime(hz(p.f2), t + (p.pt || 0) + (p.pt2 || 0.1));
    if (p.det) osc.detune.value = p.det;
    const g = ctx.createGain();
    const end = envelope(g, t, a, h, d, p.g == null ? 0.2 : p.g);
    const extra = [], keep = [osc, g];
    if (p.fm) {
      const mod = ctx.createOscillator(), mg = ctx.createGain(); mod.frequency.value = f * p.fm.ratio;
      mg.gain.setValueAtTime(p.fm.index * f, t);
      mg.gain.exponentialRampToValueAtTime(Math.max(0.01, (p.fm.index1 == null ? 0.02 : p.fm.index1) * f), t + (p.fm.d || 0.06));
      mod.connect(mg); mg.connect(osc.frequency); extra.push(mod); keep.push(mod, mg);
    }
    if (p.vib) {
      const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = p.vib.rate;
      const t0 = t + (p.vib.delay || 0);
      lg.gain.setValueAtTime(p.vib.delay ? 0.001 : p.vib.cents, t);
      if (p.vib.delay) lg.gain.exponentialRampToValueAtTime(p.vib.cents, t0 + 0.03);
      if (p.vib.decay) lg.gain.exponentialRampToValueAtTime(0.5, t0 + p.vib.decay);
      l.connect(lg); lg.connect(osc.detune); extra.push(l); keep.push(l, lg);
    }
    let tail = g;
    if (p.am) {
      const l = ctx.createOscillator(), lg = ctx.createGain(), ag = ctx.createGain(); l.type = 'square'; l.frequency.value = p.am.rate;
      ag.gain.value = 1 - p.am.depth / 2; lg.gain.value = p.am.depth / 2; l.connect(lg); lg.connect(ag.gain); g.connect(ag); tail = ag; extra.push(l); keep.push(l, lg, ag);
    }
    chain(osc, t, p.filt, g, keep); tail.connect(dest);
    osc.start(t); osc.stop(end + 0.01);
    for (const x of extra) { x.start(t); x.stop(end + 0.01); }
    count(osc, t, end, keep, record(t, a, h, d, p.g == null ? 0.2 : p.g, g, extra));
  }
  /** A held tone with attack / sustain / release. p: type f f1 pt det a s r g sag vib filt */
  function sus(dest, t, p) {
    const a = p.a == null ? 0.05 : p.a, s = p.s || 0.2, r = p.r == null ? 0.2 : p.r, peak = p.g == null ? 0.1 : p.g;
    if (!admit(t, t + a + s + r * 1.6)) return;
    const osc = ctx.createOscillator(); osc.type = p.type || 'triangle'; osc.frequency.setValueAtTime(hz(p.f), t);
    if (p.f1) osc.frequency.exponentialRampToValueAtTime(hz(p.f1), t + (p.pt || a + s));
    if (p.det) osc.detune.value = p.det;
    const g = ctx.createGain(), keep = [osc, g];
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a);
    if (p.sag) g.gain.setTargetAtTime(peak * p.sag, t + a, s / 2.5);
    else g.gain.setValueAtTime(peak, t + a + s);
    g.gain.setTargetAtTime(0, t + a + s, r / 4);
    const end = t + a + s + r * 1.6;
    const xs = [];
    if (p.vib) {
      const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = p.vib.rate;
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(p.vib.cents, t + (p.vib.delay || 0.2) + 0.15);
      l.connect(lg); lg.connect(osc.detune); l.start(t); l.stop(end); keep.push(l, lg); xs.push(l);
    }
    chain(osc, t, p.filt, g, keep); g.connect(dest);
    osc.start(t); osc.stop(end);
    count(osc, t, end, keep, record(t, a, s, r * 1.73, peak * (p.sag || 1), g, xs));
  }
  /** Filtered noise burst. p: color a h d g filt rate */
  function noise(dest, t, p) {
    const a = p.a || 0, h = p.h || 0, d = p.d == null ? 0.05 : Math.max(0.002, p.d);
    if (!admit(t, t + a + h + d + 0.008)) return;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf(p.color || 'white'); src.loop = true;
    if (p.rate) src.playbackRate.value = p.rate;
    const g = ctx.createGain(), keep = [src, g];
    const end = envelope(g, t, a, h, d, p.g == null ? 0.1 : p.g);
    chain(src, t, p.filt, g, keep); g.connect(dest);
    src.start(t, rand() * 1.5); src.stop(end + 0.01);
    count(src, t, end, keep, record(t, a, h, d, (p.g == null ? 0.1 : p.g) * 0.5, g));
  }

  // ---- instruments (music, stingers, some SFX). Signature: (dest, t, midi, durSeconds, velocity 0..1.3) ------------
  // `lean()`: a music note on the LOW tier (40 voices; playtest 4 P1-6). It keeps each instrument's fundamental (and the
  // bass's second harmonic, which is what a Chromebook speaker plays) with a shorter tail, and leaves out the faint
  // upper partials and doubled layers, so a theme sounds in about half the voices. Stingers and SFX are never lean.
  const lean = () => quality === 'low' && vCtx.kind === 'music';
  const I = {
    mallet(dest, t, m, dur, v = 1) {        // marimba bar
      const f = mtof(m), T = Math.min(1.0, 0.3 + 0.5 * Math.sqrt(262 / f));
      if (lean()) { tone(dest, t, { f, a: 0.002, d: Math.min(T, 0.4), g: 0.36 * v }); noise(dest, t, { d: 0.008, g: 0.12 * v, filt: { type: 'bp', f: 1900, q: 1 } }); return; }
      tone(dest, t, { f, a: 0.002, d: T, g: 0.34 * v });
      tone(dest, t, { f: f * 4, a: 0.001, d: 0.14, g: 0.13 * v });
      noise(dest, t, { d: 0.008, g: 0.12 * v, filt: { type: 'bp', f: 1900, q: 1 } });
    },
    kalimba(dest, t, m, dur, v = 1) {       // thumb-piano tine
      const f = mtof(m);
      if (lean()) { tone(dest, t, { f, a: 0.002, d: 0.4, g: 0.32 * v }); return; }
      tone(dest, t, { f, a: 0.002, d: 0.85, g: 0.3 * v });
      tone(dest, t, { f: f * 5.4, a: 0.001, d: 0.1, g: 0.08 * v });
    },
    glock(dest, t, m, dur, v = 1) {         // glockenspiel / music box
      const f = mtof(m);
      if (lean()) { tone(dest, t, { f, a: 0.001, d: 0.5, g: 0.21 * v }); return; }
      tone(dest, t, { f, a: 0.001, d: 1.5, g: 0.2 * v });
      tone(dest, t, { f: f * 2.76, a: 0.001, d: 0.45, g: 0.045 * v });
      tone(dest, t, { f: f * 5.4, a: 0.001, d: 0.09, g: 0.018 * v });
    },
    toypiano(dest, t, m, dur, v = 1) {
      const f = mtof(m);
      if (lean()) { tone(dest, t, { f, a: 0.001, d: 0.45, g: 0.28 * v }); tone(dest, t, { f: f * 3, a: 0.001, d: 0.2, g: 0.12 * v }); return; }
      tone(dest, t, { f, a: 0.001, d: 0.75, g: 0.26 * v });
      tone(dest, t, { f: f * 3, a: 0.001, d: 0.3, g: 0.12 * v });
      tone(dest, t, { f: f * 6.27, a: 0.001, d: 0.045, g: 0.03 * v });
      noise(dest, t, { d: 0.006, g: 0.12 * v, filt: { type: 'bp', f: 2600, q: 1.2 } });
    },
    pluck(dest, t, m, dur, v = 1) {         // ukulele / nylon
      const f = mtof(m);
      if (lean()) { tone(dest, t, { type: 'sawtooth', f, a: 0.002, d: 0.35, g: 0.23 * v, filt: { type: 'lp', f: Math.min(6500, f * 12), f1: f * 3, ft: 0.18, q: 0.9 } }); return; }
      tone(dest, t, { type: 'sawtooth', f, a: 0.002, d: 0.7, g: 0.2 * v, filt: { type: 'lp', f: Math.min(6500, f * 12), f1: f * 3, ft: 0.18, q: 0.9 } });
      tone(dest, t, { f, a: 0.003, d: 0.5, g: 0.12 * v });
    },
    bass(dest, t, m, dur, v = 1) {          // rubber band, with harmonics a small speaker can play
      const f = mtof(m), d = Math.max(0.22, Math.min(lean() ? 0.5 : 0.7, dur * 1.3));
      tone(dest, t, { type: 'triangle', f: f * 1.06, f1: f, pt: 0.03, a: 0.004, d, g: 0.42 * v });
      tone(dest, t, { f: f * 2, a: 0.004, d: d * (lean() ? 0.5 : 0.8), g: (lean() ? 0.15 : 0.13) * v });
      if (!lean()) tone(dest, t, { f: f * 3, a: 0.004, d: d * 0.5, g: 0.06 * v });
    },
    pad(dest, t, m, dur, v = 1) {           // felt pad (LOW music: half the chord notes, see scheduleStep, and a short release)
      const f = mtof(m), l = lean();
      sus(dest, t, { type: 'triangle', f, det: m % 2 ? 7 : -7, a: 0.35, s: Math.max(0.05, dur - 0.35), r: l ? 0.15 : 0.6, g: 0.14 * v, sag: 0.5 });
    },
    reed(dest, t, m, dur, v = 1) {          // melodica
      const f = mtof(m), s = Math.max(0.04, dur * 0.92 - 0.05), vib = { rate: 5.2, cents: 9, delay: 0.22 };
      if (lean()) { sus(dest, t, { type: 'sawtooth', f, det: 4, a: 0.045, s, r: 0.12, g: 0.09 * v, vib }); return; }
      sus(dest, t, { type: 'triangle', f, a: 0.045, s, r: 0.16, g: 0.11 * v, vib });
      sus(dest, t, { type: 'sawtooth', f, det: 4, a: 0.045, s, r: 0.16, g: 0.05 * v, vib });
    },
    epiano(dest, t, m, dur, v = 1) {        // toy electric piano (2-op FM)
      const f = mtof(m);
      if (lean()) { tone(dest, t, { f, a: 0.002, d: 0.55, g: 0.27 * v, fm: { ratio: 3, index: 1.3 * v, index1: 0.05, d: 0.14 } }); return; }
      tone(dest, t, { f, a: 0.002, d: 0.9, g: 0.26 * v, fm: { ratio: 3, index: 1.3 * v, index1: 0.05, d: 0.14 } });
      tone(dest, t, { f: f * 2, a: 0.002, d: 0.3, g: 0.03 * v });
    },
    blip(dest, t, m, dur, v = 1) {          // circuit blip
      const f = mtof(m);
      if (lean()) { tone(dest, t, { type: 'square', f, a: 0.003, d: 0.24, g: 0.13 * v }); return; }
      tone(dest, t, { type: 'square', f, a: 0.003, d: 0.22, g: 0.1 * v });
      tone(dest, t, { f, a: 0.003, d: 0.3, g: 0.1 * v });
    },
    bell(dest, t, m, dur, v = 1) {          // buoy / order-up bell
      const f = mtof(m);
      if (lean()) { tone(dest, t, { f, a: 0.001, d: 1.0, g: 0.2 * v }); tone(dest, t, { f: f * 2.0, a: 0.001, d: 0.6, g: 0.05 * v }); return; }
      tone(dest, t, { f: f - 0.7, a: 0.001, d: 2.2, g: 0.13 * v });
      tone(dest, t, { f: f + 0.7, a: 0.001, d: 2.2, g: 0.13 * v });
      tone(dest, t, { f: f * 2.0, a: 0.001, d: 1.1, g: 0.05 * v });
      tone(dest, t, { f: f * 2.76, a: 0.001, d: 0.6, g: 0.04 * v });
      tone(dest, t, { f: f * 5.4, a: 0.001, d: 0.12, g: 0.02 * v });
    },
  };
  // Cardboard-box percussion kit. Signature: (dest, t, velocity)
  const D = {
    // (LOW music, lean(): each drum keeps its two main parts: the body and the click.)
    kick(dest, t, v = 1) {
      tone(dest, t, { f: 140, f1: 68, pt: 0.07, a: 0.001, d: 0.18, g: 0.36 * v });
      if (!lean()) tone(dest, t, { type: 'triangle', f: 440, f1: 250, pt: 0.04, a: 0.001, d: 0.1, g: 0.26 * v });
      noise(dest, t, { color: 'pink', d: 0.06, g: 0.55 * v, filt: { type: 'bp', f: 620, q: 1 } });
      if (!lean()) noise(dest, t, { d: 0.012, g: 0.2 * v, filt: { type: 'lp', f: 2200 } });
    },
    rim(dest, t, v = 1) {
      tone(dest, t, { f: 1040, a: 0, d: 0.05, g: 0.2 * v });
      if (!lean()) tone(dest, t, { f: 1570, a: 0, d: 0.03, g: 0.09 * v });
      noise(dest, t, { d: 0.01, g: 0.28 * v, filt: { type: 'bp', f: 2300, q: 1.6 } });
    },
    block(dest, t, v = 1) {
      tone(dest, t, { f: 780, a: 0, d: 0.06, g: 0.2 * v });
      if (!lean()) tone(dest, t, { f: 1180, a: 0, d: 0.035, g: 0.08 * v });
      noise(dest, t, { d: 0.01, g: 0.26 * v, filt: { type: 'bp', f: 1900, q: 1.6 } });
    },
    snap(dest, t, v = 1) {                  // an alligator clip snapping shut: the world's snare
      noise(dest, t, { d: 0.008, g: 0.26 * v, filt: { type: 'hp', f: 1800 } });
      if (!lean()) tone(dest, t, { f: 1900, f1: 1250, pt: 0.012, a: 0, d: 0.018, g: 0.06 * v });
      tone(dest, t + 0.006, { type: 'triangle', f: 280, f1: 190, pt: 0.03, a: 0.001, d: 0.06, g: 0.2 * v });
      if (!lean()) noise(dest, t + 0.006, { color: 'brown', d: 0.05, g: 0.14 * v, filt: { type: 'lp', f: 750 } });
    },
    snare(dest, t, v = 1) {
      noise(dest, t, { d: 0.13, g: 0.2 * v, filt: [{ type: 'hp', f: 900 }, { type: 'lp', f: 6500 }] });
      tone(dest, t, { type: 'triangle', f: 330, f1: 220, pt: 0.04, a: 0.001, d: 0.08, g: 0.2 * v });
    },
    shaker(dest, t, v = 1) { noise(dest, t, { a: 0.012, d: 0.055, g: 0.085 * v, filt: { type: 'bp', f: 5200, q: 0.9 } }); },
    hat(dest, t, v = 1) { noise(dest, t, { a: 0.001, d: 0.035, g: 0.06 * v, filt: [{ type: 'hp', f: 6000 }, { type: 'lp', f: 9500 }] }); },
    clap(dest, t, v = 1) {
      for (let i = 0; i < 3; i++) noise(dest, t + i * 0.011, { d: 0.012, g: 0.6 * v, filt: { type: 'bp', f: 1300, q: 1.1 } });
      noise(dest, t + 0.03, { d: 0.11, g: 0.34 * v, filt: { type: 'bp', f: 1300, q: 0.8 } });
    },
    guiro(dest, t, v = 1) { for (let i = 0; i < 4; i++) noise(dest, t + i * 0.014, { d: 0.011, g: 0.2 * v, filt: { type: 'bp', f: 3000, q: 1.6 } }); },
    tick(dest, t, v = 1) {
      tone(dest, t, { f: 2100, a: 0, d: 0.01, g: 0.05 * v });
      noise(dest, t, { d: 0.006, g: 0.2 * v, filt: { type: 'bp', f: 3400, q: 1.4 } });
    },
    brush(dest, t, v = 1) { noise(dest, t, { color: 'pink', a: 0.02, d: 0.13, g: 0.11 * v, filt: { type: 'bp', f: 2400, q: 0.5 } }); },
    wave(dest, t, v = 1, len = 2) {
      noise(dest, t, { color: 'pink', a: len * 0.45, d: len * 0.55, g: 0.1 * v, filt: { type: 'lp', f: 500, f1: 1500, ft: len * 0.45, q: 0.4 } });
    },
  };

  // ---- the musical key (SFX are tuned to the music) -------------------------------------------------------------------
  const key = { root: 60, scale: [0, 2, 4, 5, 7, 9, 11], penta: [0, 2, 4, 7, 9] };
  const sc = (n, oct = 0) => key.root + 12 * (oct + Math.floor(n / 7)) + key.scale[((n % 7) + 7) % 7];
  const pen = (n, oct = 0) => key.root + 12 * (oct + Math.floor(n / 5)) + key.penta[((n % 5) + 5) % 5];
  // "Everything is a key": the front pads play the leitmotif. ← ↑ → ↑ CLICK = mi sol la sol do'.
  const KEYDEG = { left: 2, up: 4, right: 5, down: 1, space: 0, click: 7, w: 9, a: -3, s: -2, d: 8, f: 11, g: 12 };
  const keyNote = (name) => sc(KEYDEG[name] == null ? 4 : KEYDEG[name]);
  function setKey(k) {
    const src = typeof k === 'string' ? (THEMES[k] && THEMES[k].key) : k;
    if (!src || !Number.isFinite(src.root)) return false;
    key.root = src.root; key.scale = src.scale || key.scale; key.penta = src.penta || key.penta; return true;
  }

  // ---- SFX bank ---------------------------------------------------------------------------------------------------------
  const lastAt = {}, rr = {};
  let lastPress = [];
  // Captions (docs §5.6), selective: only sounds flagged caption: true in the bank (the learning sounds), stingers and
  // speech reach onCaption listeners, as fn(text, name, { kind: 'sound' | 'stinger' | 'speech', priority }). Rate
  // limit: a sound caption waits 0.8 s after any caption and never repeats its text within 1.5 s; stingers (2) and
  // speech (3) always pass. Flagged sounds still caption when sound is muted: the meaning is what matters.
  let capLast = -1e9, capText = '', capTextAt = -1e9;
  const wall = () => { try { return win && win.performance ? win.performance.now() : Date.now(); } catch (_) { return Date.now(); } };
  function emitCaption(text, name, kind, priority) {
    const str = String(text == null ? '' : text).trim();
    if (!str || !on.caption.size) return false;
    const now = wall();
    if (priority < 2 && (now - capLast < 800 || (str === capText && now - capTextAt < 1500))) return false;
    capLast = now; capText = str; capTextAt = now;
    emit(on.caption, str, name, { kind, priority });
    return true;
  }
  function captionFor(name, def, o) {
    const c = o && o.caption;
    if (c === false || !(c === true || typeof c === 'string' || def.caption)) return;
    emitCaption(typeof c === 'string' ? c : def.cap, name, 'sound', 1);
  }
  function dropFewer(name, def) { return !!settings().fewerSounds && (FEWER_DROP_NAMES.has(name) || FEWER_DROP_CATS.has(def.cat)); }
  function cleanupLater(nodes, end) {
    if (!live || !nodes.length) return;
    const ms = Math.max(0, (end - ctx.currentTime) * 1000) + 600;
    setTimeout(() => { for (const n of nodes) { try { n.disconnect(); } catch (_) { /* ignore */ } } }, ms);
  }
  /** Play a bank sound. opts: { gain, at (context time), …the sound's own options }. Returns the start time, or 0 if skipped. */
  function sfx(name, o = {}) {
    try {
      const def = SFX_BANK[name];
      if (!def || dropFewer(name, def)) return 0;
      if (isMuted() && !dead) { captionFor(name, def, o || {}); return 0; }
      const c = ready(); if (!c) return 0;
      o = o || {};
      const t = o.at == null ? c.currentTime + 0.001 : (live ? Math.max(c.currentTime, +o.at || 0) : Math.max(0, +o.at || 0));
      if (live && def.gap && lastAt[name] != null && Math.abs(t - lastAt[name]) < def.gap) return 0;   // anti machine-gun
      if (live && LOW_PRIORITY.has(name) && o.priority !== 'high' && (vPrune(), countAt(t)) >= maxVoices() - 12) { stats.dropped++; return 0; }
      lastAt[name] = t;
      const level = (o.gain == null ? 1 : Math.max(0, Math.min(2, +o.gain || 0))) * (def.gain == null ? 1 : def.gain) * (def.lowGain != null && quality === 'low' ? def.lowGain : 1);
      const g = G(level * rv(0.06), B.cat[def.cat] || B.cat.feedback);
      const own = [g];
      let send = null;
      const E = {
        t, rand, rv, pick, sc, pen, keyNote, mtof, I, D, dest: g,
        n: (rr[name] = (rr[name] || 0) + 1),
        T: (p) => tone(g, t + (p.at || 0), p),
        S: (p) => sus(g, t + (p.at || 0), p),
        N: (p) => noise(g, t + (p.at || 0), p),
        rev: (amt) => { if (B.revOn && !send) { send = G(amt, B.revIn); g.connect(send); own.push(send); } },
        plink: (at, m, gain = 0.2, d = 0.22, bright = false) => {
          const f = mtof(m);
          tone(g, t + at, { f, a: 0.001, d, g: gain });
          tone(g, t + at, { f: f * 4, a: 0, d: 0.05, g: gain * 0.4 });
          if (bright) tone(g, t + at, { f: f * 2.76, a: 0.001, d: d * 0.4, g: gain * 0.16 });
        },
      };
      lastEnd = t;
      // The most recent rail press is never stolen (the one before it may be, once a newer press sounds).
      const isPress = name === 'press';
      const group = isPress ? [] : null;
      withVoices({ kind: 'sfx', scale: level * (MIX.cat[def.cat] || 1), prot: isPress, group }, () => def.fn(E, o));
      if (isPress) { for (const r of lastPress) r.prot = false; lastPress = group; }
      cleanupLater(own, lastEnd + 1);
      captionFor(name, def, o);
      return t;
    } catch (err) {
      try { console.error(`[audio] sfx("${name}") failed`, err); } catch (_) { /* ignore */ }
      return 0;
    }
  }

  // ---- holds (docs §5.6): a hum for exactly as long as a key is held ----------------------------------------------------
  const holds = new Set();
  const DEAD_HOLD = Object.freeze({ on: false, key: null, set() {}, stop() {} });
  /**
   * Start a held hum. Returns a handle { on, key, set({ midi | f, gain, lp, glide }), stop(release = 0.09) }.
   * o: { key, midi | f (default: the key's note in the music's key), gain = 0.05, attack = 0.06, cat = 'press',
   *      layers = [{ type, mul = 1, g = 1, lp }] (default: triangle + a soft sine octave, the bank `hold`),
   *      lp (Hz, the lowpass for layers marked lp), vib = { rate: 6.5, cents: 14 } (false: none), maxSec = 30,
   *      essential (keep it under Fewer sounds: the hum IS the game's instrument), at }
   * Never throws. Muted, no context yet, or Fewer sounds (unless essential): a handle that is already off.
   * Safe release: it stops by itself after maxSec, when the tab is hidden, on mute and on destroy; the sfx.js facade
   * also stops its holds on window blur, page close and holdStop(key) (the kit calls that when a latched key lets go).
   * Its voices are protected (never stolen) and count against the cap while it sounds.
   */
  function hold(o = {}) {
    try {
      o = o || {};
      if (!o.essential && settings().fewerSounds) return DEAD_HOLD;
      const c = ready(); if (!c) return DEAD_HOLD;
      const t = o.at == null ? c.currentTime + 0.001 : Math.max(c.currentTime, +o.at || 0);
      const f0 = o.f ? hz(o.f) : mtof(o.midi != null && Number.isFinite(+o.midi) ? +o.midi : keyNote(o.key || 'up'));
      const layers = Array.isArray(o.layers) && o.layers.length ? o.layers : [{ type: 'triangle' }, { type: 'sine', mul: 2, g: 0.28 }];
      const peak = o.gain == null ? 0.05 : Math.max(0, Math.min(1, +o.gain || 0)), atk = Math.max(0.005, o.attack == null ? 0.06 : +o.attack);
      const g = G(0, B.cat[o.cat] || B.cat.press);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + atk);
      const all = [g];
      let lp = null;
      if (layers.some((l) => l && l.lp)) { lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.8; lp.frequency.value = hz(o.lp || 1200); lp.connect(g); all.push(lp); }
      const vib = o.vib === false ? null : (o.vib || { rate: 6.5, cents: 14 });
      let lfo = null, lg = null;
      if (vib) { lfo = ctx.createOscillator(); lfo.frequency.value = vib.rate || 6.5; lg = G(vib.cents || 0); lfo.connect(lg); all.push(lfo, lg); }
      const oscs = [], recs = [];
      for (const L of layers) {
        if (!L) continue;
        if (!withVoices({ kind: 'hold', scale: 1, prot: true, group: null }, () => admit(t, Infinity))) continue;
        const osc = ctx.createOscillator(); osc.type = L.type || 'sine';
        const mul = L.mul || 1; osc.frequency.setValueAtTime(f0 * mul, t);
        const lgn = G(L.g == null ? 1 : L.g, L.lp && lp ? lp : g); osc.connect(lgn);
        if (lg) lg.connect(osc.detune);
        osc.start(t);
        oscs.push({ osc, mul }); all.push(osc, lgn);
        const r = { s: t, e: Infinity, pk: peak * (L.g == null ? 1 : L.g), k0: Infinity, dk: 1, kind: 'hold', prot: true, g, src: osc, xs: [] };
        if (enforce) V.push(r);
        recs.push(r);
        stats.sources++;
        if (live) { stats.active++; osc.onended = () => { stats.active = Math.max(0, stats.active - 1); r.e = -1; }; }
      }
      if (lfo) lfo.start(t);
      let on = true, timer = 0;
      const h = {
        key: o.key || null,
        get on() { return on && !dead && !!ctx; },
        set(p = {}) {
          if (!h.on) return;
          try {
            const now = ctx.currentTime, tau = p.glide == null ? 0.12 : Math.max(0.005, +p.glide);
            const f = p.f ? hz(p.f) : (p.midi != null && Number.isFinite(+p.midi) ? mtof(+p.midi) : null);
            if (f) for (const x of oscs) x.osc.frequency.setTargetAtTime(f * x.mul, now, tau);
            if (p.lp != null && lp) lp.frequency.setTargetAtTime(hz(p.lp), now, tau);
            if (p.gain != null) g.gain.setTargetAtTime(Math.max(0, Math.min(1, +p.gain || 0)), now, tau);
          } catch (_) { /* never throws */ }
        },
        stop(rel = 0.09) {
          if (!on) return;
          on = false; holds.delete(h);
          if (timer && win) { try { win.clearTimeout(timer); } catch (_) { /* ignore */ } }
          if (!ctx) return;
          try {
            const now = ctx.currentTime, r = Math.max(0.005, Number.isFinite(+rel) ? +rel : 0.09);
            if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(now); else { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); }
            g.gain.linearRampToValueAtTime(0, now + r);
            for (const x of oscs) x.osc.stop(now + r + 0.05);
            if (lfo) lfo.stop(now + r + 0.05);
            for (const rec of recs) rec.e = Math.min(rec.e, now + r + 0.05);
            if (live) setTimeout(() => { for (const n of all) { try { n.disconnect(); } catch (_) { /* ignore */ } } }, (r + 0.4) * 1000);
          } catch (_) { /* gone */ }
        },
      };
      holds.add(h);
      const maxSec = o.maxSec == null ? 30 : +o.maxSec;
      if (live && maxSec > 0 && win && win.setTimeout) timer = win.setTimeout(() => h.stop(0.25), maxSec * 1000);
      if (o.caption !== false) captionFor('hold', SFX_BANK.hold, o);
      return h;
    } catch (err) { try { console.error('[audio] hold failed', err); } catch (_) { /* ignore */ } return DEAD_HOLD; }
  }
  function stopHolds(rel) { for (const h of Array.from(holds)) h.stop(rel); }

  // ---- music sequencer (docs §2) -----------------------------------------------------------------------------------------
  let wanted = null;                                                  // a play() asked for before the context existed
  const music = (() => {
    let decks = [], req = 'explore', readingN = 0, rich = 1, timer = 0;
    const cur = () => { for (let i = decks.length - 1; i >= 0; i--) if (!decks[i].stopping) return decks[i]; return null; };
    const barLen = (d) => d.stepDur * d.th.steps;

    function parse(theme) {
      const steps = theme.steps, total = steps * theme.bars, chordAt = new Array(total), segs = [];
      theme.prog.forEach((cell, b) => {
        const names = cell.trim().split(/\s+/);
        names.forEach((nm, i) => {
          const c = theme.chords[nm]; if (!c) throw new Error(`${theme.id}: unknown chord "${nm}" in bar ${b + 1}`);
          const start = b * steps + Math.round(i * steps / names.length), len = Math.round(steps / names.length);
          segs.push({ start, len, c }); for (let k = 0; k < len; k++) chordAt[start + k] = c;
        });
      });
      const out = [];
      for (const tr of theme.tracks) {
        const ev = Array.from({ length: total }, () => null);
        const push = (s, e) => { (ev[s] || (ev[s] = [])).push(e); };
        const barStr = (src, b) => (Array.isArray(src) ? src[b % src.length] : src);
        for (let b = 0; b < theme.bars; b++) {
          const base = b * steps;
          if (tr.kind === 'mel') {
            let s = 0;
            for (const tok of barStr(tr.bars, b).trim().split(/\s+/)) {
              const m = /^(-|[A-G][#b]?-?\d)([~!]?):(\d+)$/.exec(tok);
              if (!m) throw new Error(`${theme.id}/${tr.name}: bad token "${tok}" in bar ${b + 1}`);
              const len = +m[3];
              if (m[1] !== '-') push(base + s, { m: n2m(m[1]) + (tr.oct || 0) * 12, len, v: m[2] === '~' ? 0.55 : m[2] === '!' ? 1.25 : 1 });
              s += len;
            }
            if (s !== steps) throw new Error(`${theme.id}/${tr.name}: bar ${b + 1} has ${s} steps, wants ${steps}`);
          } else if (tr.kind === 'arp' || tr.kind === 'bass') {
            const toks = barStr(tr.pat, b).trim().split(/\s+/);
            if (toks.length !== steps) throw new Error(`${theme.id}/${tr.name}: bar ${b + 1} pattern has ${toks.length} tokens, wants ${steps}`);
            toks.forEach((tok, s) => {
              if (tok === '.') return;
              const c = chordAt[base + s];
              let gap = 1; while (s + gap < steps && toks[s + gap] === '.') gap++;
              const len = Math.min(tr.len || gap, gap);
              const soft = tok.includes('~') ? 0.55 : tok.includes('!') ? 1.25 : 1;
              const k = tok.replace(/[~!']/g, ''), up = (tok.match(/'/g) || []).length * 12 + (tr.oct || 0) * 12;
              if (tr.kind === 'bass') {
                const off = { r: 0, f: 7, o: 12, u: -5, t: 4 }[k];
                if (off == null) throw new Error(`${theme.id}/${tr.name}: bad bass token "${tok}"`);
                push(base + s, { m: c.root + off + up, len, v: soft });
              } else if (k === '*') {
                c.notes.forEach((n, i) => push(base + s, { m: n + up, len, v: soft * 0.8, late: i * 0.011, pi: i }));
              } else {
                const i = parseInt(k, 10); if (Number.isNaN(i)) throw new Error(`${theme.id}/${tr.name}: bad arp token "${tok}"`);
                push(base + s, { m: c.notes[i % c.notes.length] + 12 * Math.floor(i / c.notes.length) + up, len, v: soft });
              }
            });
          } else if (tr.kind === 'pad') {
            for (const sg of segs) if (sg.start >= base && sg.start < base + steps) sg.c.notes.forEach((n, pi) => push(sg.start, { m: n + (tr.oct || 0) * 12, len: sg.len, v: 1, pi }));
          } else if (tr.kind === 'drum') {
            for (const [dn, src] of Object.entries(tr.hits)) {
              const str = barStr(src, b).replace(/\s+/g, '');
              if (str.length !== steps) throw new Error(`${theme.id}/${tr.name}/${dn}: bar ${b + 1} has ${str.length} steps, wants ${steps}`);
              for (let s = 0; s < steps; s++) { const c = str[s]; if (c !== '.') push(base + s, { drum: dn, v: c === 'X' ? 1.15 : c === 'o' ? 0.45 : 0.8 }); }
            }
          } else throw new Error(`${theme.id}: unknown track kind "${tr.kind}"`);
        }
        out.push({ def: tr, ev });
      }
      return { out, total };
    }
    const parsed = new Map();
    function parseCached(th) { let p = parsed.get(th); if (!p) { p = parse(th); parsed.set(th, p); } return p; }

    function effState() {
      const s = settings();
      if (s.quiet) return 'quiet';
      if (readingN > 0) return 'reading';
      if (s.fewerSounds && req !== 'reading' && req !== 'quiet') return 'reading';
      return req;
    }
    function trackLevel(def, layers) {
      if (def.low === 'only' && quality !== 'low') return 0;                  // a LOW-tier lift track (the level-4/5 steps)
      if (def.low === false && quality === 'low') return 0;                   // a doubling the LOW arrangement leaves out
      const lv = layers[def.layer] == null ? (def.layer >= 5 ? 0 : 1) : layers[def.layer];
      const gate = def.rich == null ? 1 : (rich >= def.rich ? 1 : 0);
      const sparkleOff = def.layer === 4 && (quality === 'low' || settings().fewerSounds) ? 0 : 1;
      return lv * gate * sparkleOff;
    }
    function applyDeck(d, layers, when, ramp) {
      for (const tr of d.tracks) {
        const target = tr.def.gain * trackLevel(tr.def, layers);
        tr.target = target; tr.onUntil = target > 0 ? Infinity : when + ramp * 2;
        param(tr.gain.gain, target, when, Math.max(0.01, ramp / 3));
      }
    }
    function applyState(name, when, ramp) {
      if (!B) return;
      const s = STATES[name] || STATES.explore;
      // Reading mode over a game state never brings in a layer the game state had off (over game0's bare bed it is the
      // bed alone), so it stays ≥ 10 LU under whatever it covers (docs §2.1).
      const under = name === 'reading' && STATES[req] && req !== 'reading' && req !== 'quiet' ? STATES[req].layers : null;
      const layers = under ? s.layers.map((v, i) => Math.min(v, under[i] == null ? 1 : under[i])) : s.layers;
      const d = cur(); if (d) applyDeck(d, layers, when, ramp);
      const rg = name === 'reading' && d && d.th.readingGain ? d.th.readingGain : 1;
      param(B.musicLP.frequency, s.lp, when, ramp / 3);
      param(B.musicMode.gain, s.gain * rg * (quality === 'low' ? LOW_MUSIC_MAKEUP : 1), when, ramp / 3);
    }
    function apply(when, ramp) { if (ctx) applyState(effState(), when == null ? ctx.currentTime : when, ramp == null ? 0.9 : ramp); }

    function makeDeck(th, when) {
      const p = parseCached(th), stepDur = 60 / th.bpm / (th.stepsPerBeat || 4);
      const d = { th, ev: p.out, total: p.total, stepDur, nextStep: 0, nextTime: when, barStart: when, stopping: false, stopAt: Infinity, nodes: [] };
      const delay = ctx.createDelay(1.5), fb = G(0.3), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      const delayIn = G(1, delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); const ret = G(0.7, B.musicIn); lp.connect(ret);
      delay.delayTime.setValueAtTime(stepDur * (th.delaySteps || 3), when);
      d.nodes.push(delay, fb, lp, delayIn, ret);
      d.tracks = p.out.map(({ def, ev }) => {
        const gain = G(0); let node = gain; d.nodes.push(gain);
        gain.gain.setValueAtTime(0, when);
        if (def.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = def.lp; f.Q.value = 0.6; node.connect(f); node = f; d.nodes.push(f); }
        if (def.pan && ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = def.pan; node.connect(pn); node = pn; d.nodes.push(pn); }
        node.connect(B.musicIn);
        if (def.send && B.conv) { const s = G(def.send, B.revIn); node.connect(s); d.nodes.push(s); }
        if (def.echo) { const s = G(def.echo, delayIn); node.connect(s); d.nodes.push(s); }
        return { def, ev, gain, target: 0, onUntil: when };
      });
      return d;
    }
    function endDeck(d, when, fade) {
      d.stopping = true; d.stopAt = when + fade;
      for (const tr of d.tracks) { try { tr.gain.gain.cancelScheduledValues(when); } catch (_) { /* ignore */ } param(tr.gain.gain, 0, when, Math.max(0.02, fade / 3)); }
      if (live) setTimeout(() => {
        for (const n of d.nodes) { try { n.disconnect(); } catch (_) { /* ignore */ } }
        decks = decks.filter((x) => x !== d);
        if (!decks.length) stopTimer();
      }, (Math.max(0, d.stopAt - ctx.currentTime) + 3) * 1000);
    }

    /** Play a theme (id from THEME_ORDER, or a theme object). Cross-fades from the old one over one of its bars. */
    function play(id, o = {}) {
      try {
        const th = typeof id === 'string' ? THEMES[id] : id;
        if (!th) return false;
        if (!ctx || !B) { wanted = { id, opts: o }; build(); return true; }   // starts after the first gesture
        const old = cur();
        if (old && old.th === th) return true;
        const when = o.at == null ? ctx.currentTime + 0.06 : o.at;
        const fade = o.fade == null ? (old ? barLen(old) : 0.5) : o.fade;
        if (old) endDeck(old, when, fade);
        const d = makeDeck(th, when);
        decks.push(d);
        setKey(th.key);
        applyDeck(d, (STATES[effState()] || STATES.explore).layers, when, old ? fade : 0.5);
        applyState(effState(), when, 0.05);
        startTimer();
        emit(on.change, { music: th.id });
        return true;
      } catch (err) { try { console.error('[audio] music.play failed', err); } catch (_) { /* ignore */ } return false; }
    }
    function stop(o = {}) {
      wanted = null;
      if (!ctx) return;
      const when = o.at == null ? ctx.currentTime : o.at;
      for (const d of decks) if (!d.stopping) endDeck(d, when, o.fade == null ? 0.6 : o.fade);
    }
    function scheduleStep(d, i, t) {
      const loopStep = i % d.total, pass = Math.floor(i / d.total), spb = d.th.steps;
      for (const tr of d.tracks) {
        const list = tr.ev[loopStep]; if (!list) continue;
        if (tr.target <= 0 && t > tr.onUntil) continue;
        const def = tr.def;
        if (def.passes && !def.passes[pass % def.passes.length]) continue;
        const thin = quality === 'low' && (def.kind === 'pad' || def.kind === 'arp');   // LOW: every other note of a pad chord or a strum, a little louder
        for (const e of list) {
          const half = thin && e.pi != null;                                 // (a chord note: pads, an arp's '*' strum)
          if (half && e.pi % 2) continue;
          const v = (def.vel || 1) * e.v * rv(0.08) * (half ? 1.35 : 1);
          vCtx.scale = Math.max(0, tr.target) * MIX.music * ((STATES[effState()] || STATES.explore).gain) * (d.stopping ? 0.3 : 1);
          if (e.drum) { const fn = D[e.drum]; if (!fn) continue; if (e.drum === 'wave') fn(tr.gain, t, v, spb * d.stepDur); else fn(tr.gain, t, v); }
          else I[def.inst](tr.gain, t + (e.late || 0) + rand() * 0.005, e.m, e.len * d.stepDur, v);
        }
      }
    }
    /** Schedule every step that starts before `until` (seconds on the context clock). */
    function scheduleUntil(until) {
      if (!ctx || !B) return;
      for (const d of decks) {
        // After a long stall (muted, a frozen tab): skip ahead instead of firing every missed note at once.
        if (live) while (d.nextTime < ctx.currentTime - 0.05) { if (d.nextStep % d.th.steps === 0) d.barStart = d.nextTime; d.nextStep++; d.nextTime += d.stepDur; }
        const end = Math.min(until, d.stopAt);
        while (d.nextTime < end) {
          const inBar = d.nextStep % d.th.steps;
          if (inBar === 0) d.barStart = d.nextTime;
          const swing = (d.th.swing && inBar % 2 === 1) ? d.th.swing * d.stepDur : 0;
          withVoices({ kind: 'music', scale: 1, prot: false, group: null }, () => scheduleStep(d, d.nextStep, d.nextTime + swing));
          if (d === cur() && on.step.size) emit(on.step, { step: inBar, bar: Math.floor(d.nextStep / d.th.steps), time: d.nextTime + swing, theme: d.th.id, stepDur: d.stepDur });
          d.nextStep++; d.nextTime += d.stepDur;
        }
      }
    }
    const lookahead = () => (quality === 'low' ? 0.2 : 0.16);
    function tick() {
      if (!ctx || dead) return;
      if (live && (ctx.state !== 'running' || isMuted())) return;
      scheduleUntil(ctx.currentTime + lookahead());
    }
    function startTimer() { if (live && !timer && win && win.setInterval) timer = win.setInterval(tick, 25); }
    function stopTimer() { if (timer) { try { win.clearInterval(timer); } catch (_) { /* ignore */ } timer = 0; } }

    /** explore | near | reading | quiet | game0…game4 | bloom. o: { at, ramp } */
    function setState(name, o = {}) {
      if (!STATES[name]) return false;
      req = name;
      apply(o.at, o.ramp == null ? (name === 'reading' ? 0.6 : 0.9) : o.ramp);
      return true;
    }
    /** Reading mode on / off (refcounted: two cards open, one closes, still reading). */
    function reading(flag, o = {}) {
      readingN = Math.max(0, readingN + (flag ? 1 : -1));
      apply(o.at, o.ramp == null ? (flag ? 0.6 : 0.9) : o.ramp);
      return readingN > 0;
    }
    /**
     * All layers for two bars after a success, then back to the state the screen is in. It fades in over about a
     * second (the extra layers' notes come in as the scheduler reaches them), not as a burst on top of the stinger.
     */
    function bloom(o = {}) {
      if (!ctx) return;
      const d = cur(); const when = Math.max(ctx.currentTime, o.at == null ? ctx.currentTime : o.at);
      if (effState() !== req) return;                                 // reading / quiet / fewer: no bloom
      applyState('bloom', when, o.ramp == null ? 1.2 : o.ramp);
      applyState(effState(), when + (d ? 2 * barLen(d) : 3), 0.9);
    }
    // ---- owners (leases): the world, the Quest Runner overlay and a standalone game page never fight over the music ----
    // claim(owner) puts a lease on top of a stack; the top lease's play / stop / setState / setRichness reach the music,
    // a lower lease only remembers them. release() takes a lease off; if it was on top, the lease under it gets its
    // remembered theme, state and richness back (or the music stops when no lease is left). A lease made with { win }
    // lets go by itself when that window's page goes away (pagehide) or its frame is removed. Calls made WITHOUT a
    // lease (the kit's game states, the world's bloom) act on the music at once and are NOT remembered: a kit inside a
    // game page sets game0 before its host claims the bed, and that must not become the world's state.
    const leases = [];
    const winGone = (w) => { try { return !w || w.closed || !w.document; } catch (_) { return true; } };
    function purge() {
      let topGone = false;
      for (let i = leases.length - 1; i >= 0; i--) {
        const L = leases[i];
        if (L.win && winGone(L.win)) { if (i === leases.length - 1) topGone = true; L.dead = true; leases.splice(i, 1); }
      }
      if (topGone) restore();
    }
    const top = () => leases[leases.length - 1] || null;
    function restore(o = {}) {
      const L = top();
      if (!L) { stop({ fade: o.fade == null ? 0.6 : o.fade }); return; }
      if (L.rich != null) setRichness(L.rich);
      if (L.theme) play(L.theme); else if (L.theme === null && L.touched) stop({ fade: 0.6 });
      setState(L.state || 'explore');
    }
    function claim(owner, o = {}) {
      purge();
      const L = { owner: String(owner || 'owner'), theme: undefined, state: null, rich: null, win: o.win || null, dead: false, touched: false };
      const isTop = () => { purge(); return !L.dead && top() === L; };
      const lease = {
        get owner() { return L.owner; },
        get active() { return !L.dead; },
        get top() { return isTop(); },
        play(id, po) { if (L.dead) return false; L.theme = typeof id === 'string' ? id : (id && id.id) || null; L.touched = true; return isTop() ? play(id, po) : false; },
        stop(so) { if (L.dead) return; L.theme = null; L.touched = true; if (isTop()) stop(so); },
        setState(name, so) { if (L.dead || !STATES[name]) return false; L.state = name; return isTop() ? setState(name, so) : false; },
        setRichness(v, so) { if (L.dead) return; L.rich = clamp01(v); if (isTop()) setRichness(v, so); },
        release(ro) {
          if (L.dead) return;
          const was = top() === L;
          L.dead = true; const i = leases.indexOf(L); if (i >= 0) leases.splice(i, 1);
          if (L.win && L.onHide) { try { L.win.removeEventListener('pagehide', L.onHide); } catch (_) { /* gone */ } }
          if (was) restore(ro);
        },
      };
      if (L.win) {
        L.onHide = (e) => { if (!e || !e.persisted) lease.release(); };
        try { L.win.addEventListener('pagehide', L.onHide); } catch (_) { /* ignore */ }
      }
      leases.push(L);
      return lease;
    }

    function setLayers(arr, o = {}) { const d = cur(); if (d && ctx) applyDeck(d, arr, o.at == null ? ctx.currentTime : o.at, o.ramp == null ? 0.5 : o.ramp); }
    function setRichness(v, o = {}) { rich = clamp01(v); apply(o.at, 1.5); }
    /** Time of the next step boundary that is a multiple of `div` steps (for quantised stingers, rhythm games). */
    function nextGrid(div = 2, from) {
      const now = from == null ? (ctx ? ctx.currentTime : 0) : from;
      const d = cur(); if (!d) return now;
      const k = Math.ceil((now - d.barStart) / (d.stepDur * div) - 1e-6);
      return d.barStart + k * d.stepDur * div;
    }
    function onStep(fn) { if (typeof fn !== 'function') return () => {}; on.step.add(fn); return () => on.step.delete(fn); }
    return {
      play, stop, setState, reading, bloom, setLayers, setRichness, nextGrid, onStep, tick, scheduleUntil, claim,
      /** Who owns the music now (the top lease's owner), or null. */
      get owner() { purge(); const L = top(); return L ? L.owner : null; },
      get owners() { purge(); return leases.map((L) => L.owner); },
      duck: (flag, o) => duck(flag, o), apply,
      get theme() { const d = cur(); return d ? d.th.id : null; },
      /** The names of the current theme's tracks that the current state lets sound (tests: distinct level states). */
      get sounding() { const d = cur(); return d ? d.tracks.filter((tr) => tr.target > 0).map((tr) => tr.def.name) : []; },
      get state() { return effState(); }, get requested() { return req; },
      get running() { return !!cur(); }, get stepDur() { const d = cur(); return d ? d.stepDur : 0; },
      get bpm() { const d = cur(); return d ? d.th.bpm : 0; }, get richness() { return rich; },
      _stop: stopTimer,
    };
  })();

  // ---- ducking (docs §2.2): speechSynthesis is outside the graph, so it is scheduled, refcounted ---------------------------
  function duck(flag, o = {}) {
    duckN = Math.max(0, duckN + (flag ? 1 : -1));
    if (B) {
      const when = o.at == null ? ctx.currentTime : o.at, down = duckN > 0;
      param(B.musicDuck.gain, down ? DUCK.speechMusic : 1, when, down ? 0.04 : 0.2);
      param(B.sfxDuck.gain, down ? DUCK.speechSfx : 1, when, down ? 0.04 : 0.2);
    }
    return duckN > 0;
  }

  // ---- stingers (docs §2.6) -----------------------------------------------------------------------------------------------
  let lastSting = null;
  /** Play a stinger (lessonStart | levelClear | starEarned | finish, or a def) in the current key. Returns its length (s). */
  function stinger(x, o = {}) {
    try {
      const def = typeof x === 'string' ? STINGERS[x] : x;
      if (def && def.cap && o.caption !== false && !dead) emitCaption(typeof o.caption === 'string' ? o.caption : def.cap, def.id || String(x), 'stinger', 2);
      const c = ready(); if (!def || !c) return 0;
      const when = o.at != null ? o.at : (music.running && o.quantize !== false ? music.nextGrid(2) : c.currentTime + 0.001);
      if (lastSting && lastSting.end > when) {                       // only one at a time: the old one fades and lets go
        param(lastSting.g.gain, 0, when, 0.08 / 3);
        for (const r of lastSting.voices) if (r.e > when + 0.3) { try { r.src.stop(when + 0.3); for (const x of r.xs) x.stop(when + 0.3); } catch (_) { /* gone */ } r.e = when + 0.3; }
      }
      const voices = [];
      const g = G((o.gain == null ? 1 : clamp01(o.gain)) * (quality === 'low' ? LOW_SUCCESS_GAIN : 1), B.cat.stinger);
      const own = [g];
      if (B.revOn) { const s = G(0.3, B.revIn); g.connect(s); own.push(s); }
      lastEnd = when;
      // Stinger voices are protected: when the budget is full they steal from music and SFX, never the other way.
      const len = withVoices({ kind: 'stinger', scale: 1, prot: true, group: voices }, () => def.fn({ t: when, dest: g, I, D, sc, pen, rand, rv, tone: (p) => tone(g, when + (p.at || 0), p), noise: (p) => noise(g, when + (p.at || 0), p) })) || def.len || 1;
      if (settings().quiet && len > 1.5) { g.gain.setValueAtTime(1, when + 1.3); g.gain.linearRampToValueAtTime(0, when + 1.5); }
      param(B.musicSting.gain, DUCK.stinger, when, 0.03);
      try { B.musicSting.gain.setTargetAtTime(1, when + len * 0.8, 0.25); } catch (_) { /* ignore */ }
      const down = when + (def.down || 0);
      lastSting = { g, end: when + len, name: def.id || String(x), at: when, down, len, voices };
      cleanupLater(own, Math.max(lastEnd, when + len) + 1);
      // The bloom fades in from the stinger's downbeat (the "closed" chord), not all at once with its first note.
      if (o.bloom) music.bloom({ at: down });
      return len;
    } catch (err) { try { console.error('[audio] stinger failed', err); } catch (_) { /* ignore */ } return 0; }
  }

  // ---- settings ------------------------------------------------------------------------------------------------------------
  function applySettings(instant) {
    if (!B) return;
    const s = settings(), when = ctx.currentTime, tau = instant ? 0 : 0.03;
    if (s.muted) stopHolds(0.03);
    param(B.out.gain, s.muted ? 0 : volume * (s.quiet ? 0.4 : 1), when, tau);
    param(B.musicVol.gain, MIX.music * s.music / 0.6, when, tau);
    param(B.sfxVol.gain, MIX.sfx * s.sfx / 0.8, when, tau);
    param(B.sfxTone.frequency, s.quiet ? 4500 : 16000, when, tau);
    setReverb(true);
    music.apply(when, instant ? 0.01 : 0.9);
  }
  /** Change sound settings. patch: { music, sfx (0..1), quiet, fewerSounds, muted, volume }. Saved per device unless { persist: false }. */
  function set(patch, o = {}) {
    if (!patch || typeof patch !== 'object') return settings();
    if (patch.volume !== undefined) volume = clamp01(patch.volume);
    const mine = {};
    for (const k of Object.keys(SOUND_DEFAULTS)) if (patch[k] !== undefined) { mine[k] = patch[k]; delete over[k]; }
    if (Object.keys(mine).length) {
      if (o.persist === false) {
        const clean = normalizeSound({ ...settings(), ...mine });
        for (const k of Object.keys(mine)) over[k] = clean[k];
      } else saved = storage ? saveSound(mine, storage) : normalizeSound({ ...saved, ...mine });
    }
    if (B) applySettings(false);
    emit(on.change, settings());
    return settings();
  }
  function setVolume(v) { volume = clamp01(v); if (B) applySettings(false); return volume; }
  function setQuality(q) {
    quality = resolveQuality(q, win);
    if (B) { setReverb(true); music.apply(ctx.currentTime, 0.5); }
    return quality;
  }

  // ---- page life: gestures, hidden tab, other tabs ----------------------------------------------------------------------------
  const GESTURES = ['pointerdown', 'keydown', 'touchend'];
  function onGesture(evt) { if (evt && evt.isTrusted === false) return; unlock(); if (ctx && ctx.state === 'running') removeGestures(); }
  function removeGestures() { if (win && win.removeEventListener) for (const t of GESTURES) win.removeEventListener(t, onGesture, true); }
  // Away = the tab is hidden, or (after a blur) the window is not the one in front: on a Mac a covered or
  // unfocused browser window still counts as visible, so a blur also pauses sound until focus comes back. A blur
  // that only moves focus into a child frame (document.hasFocus() stays true) is not away. Owner, Dec 4.
  let blurAway = false;                                                // set by a blur that left this document unfocused; a focus clears it
  const isAway = () => !!(doc && (doc.hidden || blurAway));
  function onFocusChange(evt) {
    const check = () => {
      blurAway = !!(evt && evt.type === 'blur' && doc && typeof doc.hasFocus === 'function' && !doc.hasFocus());
      onVisibility();
    };
    if (win && win.setTimeout) win.setTimeout(check, 0); else check();
  }
  function onVisibility() {
    if (!ctx || !live || dead) return;
    if (isAway()) {
      stopHolds(0.02);                                                 // no key-up will come while the tab is hidden
      if (ctx.state === 'running') { hiddenPause = true; try { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* ignore */ } }
    } else if (hiddenPause) { hiddenPause = false; resumeCtx(); }
  }
  function onStorage(e) { if (e && e.key === SOUND_STORE_KEY) { saved = loadSound(storage); if (B) applySettings(false); emit(on.change, settings()); } }
  if (live && win && win.addEventListener) {
    for (const t of GESTURES) win.addEventListener(t, onGesture, true);
    win.addEventListener('storage', onStorage);
    if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', onVisibility);
    win.addEventListener('blur', onFocusChange); win.addEventListener('focus', onFocusChange);
  }

  function destroy() {
    if (dead) return;
    stopHolds(0.02);
    dead = true; music._stop(); removeGestures();
    if (win && win.removeEventListener) win.removeEventListener('storage', onStorage);
    if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', onVisibility);
    if (win && win.removeEventListener) { win.removeEventListener('blur', onFocusChange); win.removeEventListener('focus', onFocusChange); }
    if (ctx && live && !given) { try { const p = ctx.close(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* ignore */ } }
    ctx = null; B = null;
  }
  /** Offline only: the most sources sounding at once. */
  function peakVoices() {
    if (live) return stats.peak;
    const ev = [];
    for (let i = 0; i < stats.spans.length; i += 2) ev.push([stats.spans[i], 1], [stats.spans[i + 1], -1]);
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let n = 0, max = 0; for (const e of ev) { n += e[1]; if (n > max) max = n; }
    return max;
  }
  /** A per-client input on the raw-call bus (sfx.js facades: their `output`, mute and destroy). Lazily made. */
  function client() {
    let node = null, gainV = 1, gone = false;
    return {
      get node() { if (gone || dead) return null; if (!node && build() && B) { node = G(gainV, B.legacy); } return node; },
      gain(v, ramp = 0.02) { gainV = clamp01(v); if (node && ctx) param(node.gain, gainV, ctx.currentTime, live ? ramp : 0); },
      close() { gone = true; if (node) { try { node.disconnect(); } catch (_) { /* ignore */ } } node = null; },
    };
  }

  const api = {
    // sounds
    sfx, stinger, hold, stopHolds, get holding() { return holds.size; }, has: (name) => !!SFX_BANK[name], caption: (name) => (SFX_BANK[name] && SFX_BANK[name].cap) || '',
    /** When a stinger asked for now would start and land: { at, down, len } on the audio clock (null without a context). */
    stingerTime(name) {
      const def = STINGERS[name]; if (!def || !ctx) return null;
      const at = music.running ? music.nextGrid(2) : ctx.currentTime + 0.001;
      return { at, down: at + (def.down || 0), len: def.len };
    },
    /** The last stinger played: { name, at, down, end, len } (audio clock), or null. */
    get lastStinger() { return lastSting ? { name: lastSting.name, at: lastSting.at, down: lastSting.down, end: lastSting.end, len: lastSting.len } : null; },
    /** How many voices sound at time t (audio clock; default now). Live engines, or offline with enforceVoices. */
    voicesAt(t) { if (!ctx) return 0; vPrune(); return countAt(t == null ? ctx.currentTime : t); },
    names: () => Object.keys(SFX_BANK),
    /** Selective captions: fn(text, name, { kind: 'sound' | 'stinger' | 'speech', priority }). Returns an off(). */
    onCaption(fn) { if (typeof fn !== 'function') return () => {}; on.caption.add(fn); return () => on.caption.delete(fn); },
    /** A voice is about to say `text` (sfx.say calls this): a speech caption. */
    speech(text) { return dead ? false : emitCaption(text, 'say', 'speech', 3); },
    // music
    music, duck,
    get ducked() { return duckN > 0; },
    // settings
    set, setVolume, setQuality,
    get settings() { return settings(); }, get volume() { return volume; }, get quality() { return quality; },
    get muted() { return isMuted(); },
    onChange(fn) { if (typeof fn !== 'function') return () => {}; on.change.add(fn); return () => on.change.delete(fn); },
    // key
    setKey, key, sc, pen, keyNote,
    // context & life
    unlock, ready, destroy, client, peakVoices,
    get ctx() { return ctx; }, get live() { return live; }, get dead() { return dead; },
    get unlocked() { return !!(ctx && (!live || ctx.state === 'running')); },
    get now() { return ctx ? ctx.currentTime : 0; },
    get maxVoices() { return maxVoices(); },
    // building blocks for the sfx.js facade and advanced callers (connect to buses.cat.* or a client().node)
    tone: (dest, t, p) => { try { if (ready()) tone(dest, t, p); } catch (_) { /* ignore */ } },
    sus: (dest, t, p) => { try { if (ready()) sus(dest, t, p); } catch (_) { /* ignore */ } },
    noise: (dest, t, p) => { try { if (ready()) noise(dest, t, p); } catch (_) { /* ignore */ } },
    I, D, rand, rv, stats,
    get buses() { return B; },
    /** The world's legacy music (js/engine/audio.js) connects here. Null before the first gesture. */
    get legacyMusicInput() { return build() && B ? B.legacyMusic : null; },
  };
  return api;
}

/**
 * The tab's engine: this window's, or a same-origin parent's (the world hosts the Quest Runner in an iframe, and the
 * runner mounts the games), so everything shares one context, one key and one set of ducking rules.
 */
export function getAudioEngine(opts = {}) {
  const win = opts.win || (typeof window !== 'undefined' ? window : null);
  let w = win;
  for (let i = 0; i < 8 && w; i++) {
    try { const e = w.__mmwAudio; if (e && !e.dead) return e; } catch (_) { break; }   // cross-origin parent: stop
    let p = null; try { p = w.parent; } catch (_) { p = null; }
    if (!p || p === w) break;
    w = p;
  }
  const e = createAudioEngine({ ...opts, win });
  try { if (win) Object.defineProperty(win, '__mmwAudio', { value: e, configurable: true, writable: true }); } catch (_) { /* ignore */ }
  return e;
}
