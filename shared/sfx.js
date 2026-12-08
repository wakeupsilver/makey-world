// MAKEY MAKEY WORLD — shared/sfx.js
// The sound API every page and mini-game already uses, now a thin facade over the shared audio engine
// (shared/audio-engine.js; design: docs/design/09-MUSIC-AND-SOUND.md §6.3). Same names, same signatures, better sounds.
// Every sound is synthesized: no audio files, nothing fetched.
//
//     import { createSfx } from '../shared/sfx.js';
//     const sfx = createSfx();
//     sfx.good();                         // bank `good`: bright plink-plink, tuned to the music
//     sfx.miss();                         // bank `notYet`: rubbery, kind, never a buzzer
//     sfx.note(60, 0.4);                  // middle C for 0.4 s (a mallet now; exact pitch kept)
//     sfx.play('snap');                   // any bank sound by name (audio-bank.js); sfx.press('left'), sfx.snap() …
//     await sfx.say('Land on one half.'); // on-device speech; the music ducks under it
//
// What the old calls play now (docs §6.3):
//   tick → `tick` · blip → `menuMove` · good → `good` · miss → `notYet` · win → `win` · pop → `pop`
//   note(midi, sec, type, gain, delay): triangle → mallet plink · sine → glock (from C6 up: a spark ting) ·
//     square → soft blip · sawtooth → toy reed. Pitch is exact (no snapping to the music's key); sfx.note.raw() is the
//     old bare oscillator for anything that must sound exactly as before.
//   chord → a strum, notes 13 ms apart · sweep → the glide + a click, and a whoosh layer when longer than 0.2 s ·
//   noise → the same burst (opts.color: white | pink | brown) · drum → the cardboard kit (kick snare hat clap block), at
//   0.6 × its bank level so home-made beats keep their old balance
//   say → unchanged, plus ducking (music -8 dB, sounds -3 dB while a voice speaks)
//
// Promises this module keeps:
//   - It NEVER throws. No audio device, no gesture yet, old browser: every call is a quiet no-op.
//   - No AudioContext before the user has interacted; it wakes by itself on the first key / tap / click.
//   - One context per tab: inside the world's frames it shares the world's engine (one key, one duck, one limit).
//   - destroy() silences this facade's raw sounds (and anything a game connected to sfx.output) but leaves the shared
//     engine running for the rest of the page.

import { getAudioEngine, createAudioEngine } from './audio-engine.js';

const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(+v) ? +v : 0));
const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const num = (v, fb) => (Number.isFinite(+v) ? +v : fb);

export { midiToHz, getAudioEngine, createAudioEngine };

// Bank sounds the facade offers as methods too (sfx.snap(), sfx.cardOpen() …). Old names keep their old meaning.
const BANK_METHODS = ['snap', 'place', 'great', 'notYet', 'menuMove', 'menuSelect', 'menuBack', 'cardOpen', 'cardClose',
  'hint', 'spark', 'star', 'unlock', 'latchOn', 'latchOff', 'bump', 'whooshUp', 'whooshDown', 'count', 'step', 'talk',
  'release', 'bridgePlank', 'ringNear', 'portalEnter', 'ride', 'staticZap', 'staticGiggle', 'jackInBox', 'seesaw',
  'bell', 'buoyBell', 'horn', 'wheelSpin', 'splash'];
const DRUMS = { kick: 'drumKick', snare: 'drumSnare', hat: 'drumHat', clap: 'drumClap', block: 'drumBlock', rim: 'drumBlock' };

/**
 * @param {object} [opts]
 * @param {number} [opts.volume]      "Everything" volume 0..1 (the profile's `volume`; applies to the shared engine)
 * @param {boolean} [opts.muted=false]  mute this facade (its sounds and speech; the rest of the page keeps sound)
 * @param {object} [opts.engine]      an engine to use instead of the tab's (tools render through an offline one)
 */
export function createSfx({ volume, muted = false, engine } = {}) {
  const win = typeof window !== 'undefined' ? window : null;
  let eng = null;
  try { eng = engine || getAudioEngine(); } catch (_) { eng = null; }
  const client = eng ? eng.client() : null;
  let isMuted = !!muted;
  let dead = !eng;
  let speechToken = 0;
  let ducking = 0;                                 // speech ducks this facade holds on the engine
  if (eng && volume !== undefined) { try { eng.setVolume(clamp01(volume)); } catch (_) { /* ignore */ } }
  if (client && isMuted) client.gain(0, 0);

  // ---- helpers -----------------------------------------------------------------------------------------------------
  const live = () => !dead && !isMuted && eng;
  /** Start time for a raw call, or -1 when the sound should be skipped. */
  function at(delay) {
    if (!live()) return -1;
    const c = eng.ready();
    if (!c) return -1;
    return c.currentTime + Math.max(0, num(delay, 0)) + (eng.live ? 0.001 : 0);
  }
  const out = () => (client ? client.node : null);
  function bank(name, o) {
    if (!live()) return 0;
    try { return eng.sfx(name, o || {}) || 0; } catch (_) { return 0; }
  }
  const safe = (fn) => function (...a) { try { return fn.apply(this, a); } catch (err) { try { console.error('[sfx]', err); } catch (_) { /* ignore */ } return undefined; } };

  // The old bare voice (8 ms attack, exponential fade over the whole length), for note.raw().
  function rawTone(freq, sec, type, gain, delay, slideTo, attack) {
    const t = at(delay), d = out(); if (t < 0 || !d) return;
    const dur = Math.max(0.02, num(sec, 0.3));
    eng.tone(d, t, { type: type || 'triangle', f: freq, f1: slideTo || 0, pt: dur, a: Math.min(attack || 0.008, dur / 2), d: dur, g: Math.max(0.0002, gain) });
  }

  // One musical note in the world's materials. Peak ≈ `gain`, like the old bare oscillator.
  function voice(t, d, midi, sec, type, g) {
    const f = midiToHz(midi), dur = Math.max(0.05, num(sec, 0.3)), tn = (p) => eng.tone(d, t + (p.at || 0), p), nz = (p) => eng.noise(d, t + (p.at || 0), p);
    const ty = type || 'triangle';
    if (ty === 'sine') {
      if (midi >= 84) {                                            // high: a spark "ting"
        tn({ f, a: 0.001, d: dur, g: g * 0.85 });
        tn({ f: f * 2.76, a: 0.001, d: Math.min(0.12, dur), g: g * 0.18 });
        tn({ f: 2000, f1: 3400, pt: 0.03, a: 0.001, d: 0.03, g: g * 0.12 });
      } else {                                                     // glockenspiel bar
        tn({ f, a: 0.001, d: dur, g: g * 0.85 });
        if (f * 2.76 < 12000) tn({ f: f * 2.76, a: 0.001, d: Math.min(0.45, dur * 0.4), g: g * 0.2 });
        if (f * 5.4 < 14000) tn({ f: f * 5.4, a: 0.001, d: 0.06, g: g * 0.08 });
      }
    } else if (ty === 'square') {                                  // soft circuit blip
      tn({ type: 'square', f, a: 0.003, d: dur, g: g * 0.5, filt: { type: 'lp', f: Math.min(3400, Math.max(900, f * 6)) } });
      tn({ f, a: 0.003, d: dur, g: g * 0.5 });
      nz({ d: 0.005, g: g * 0.25, filt: { type: 'hp', f: 2500 } });
    } else if (ty === 'sawtooth') {                                // toy reed / horn
      tn({ type: 'sawtooth', f: f * 0.97, f1: f, pt: 0.03, a: 0.012, h: dur * 0.4, d: dur * 0.6, g: g * 0.6, filt: { type: 'lp', f: Math.min(2400, Math.max(900, f * 5)), q: 1.2 } });
      tn({ type: 'triangle', f, a: 0.012, h: dur * 0.4, d: dur * 0.6, g: g * 0.4 });
    } else {                                                       // triangle (default): wooden mallet plink
      tn({ f, a: 0.002, d: dur, g: g * 0.85 });
      tn({ f: f * (f * 4 < 9000 ? 4 : 2), a: 0, d: Math.min(0.06, dur), g: g * 0.3 });
      nz({ d: 0.008, g: g * 0.35, filt: [{ type: 'hp', f: 1400 }, { type: 'lp', f: 7000 }] });
    }
  }
  function pluck(t, d, midi, sec, g) {                             // ukulele string, for chord strums
    const f = midiToHz(midi), dur = Math.max(0.25, num(sec, 0.5));
    eng.tone(d, t, { type: 'sawtooth', f, a: 0.002, d: dur, g: g * 0.7, filt: { type: 'lp', f: Math.min(6500, f * 12), f1: f * 3, ft: 0.18, q: 0.9 } });
    eng.tone(d, t, { f, a: 0.003, d: dur * 0.75, g: g * 0.45 });
  }

  // ---- speech --------------------------------------------------------------------------------------------------------
  function synth() {
    try { return (win && 'speechSynthesis' in win && typeof win.SpeechSynthesisUtterance === 'function') ? win.speechSynthesis : null; } catch (_) { return null; }
  }
  function pickVoice(s, want, lang) {
    let list = [];
    try { list = s.getVoices() || []; } catch (_) { return null; }
    if (!list.length) return null;
    if (want) {
      const w = String(want).toLowerCase();
      const hit = list.find((v) => v.name.toLowerCase().includes(w));
      if (hit) return hit;
    }
    const base = (lang || 'en').slice(0, 2).toLowerCase();
    // Prefer an on-device voice: the brief says nothing leaves the machine.
    return list.find((v) => v.localService && v.lang && v.lang.toLowerCase().startsWith(base))
        || list.find((v) => v.lang && v.lang.toLowerCase().startsWith(base)) || null;
  }
  function duckOn() { if (!eng) return; ducking++; try { eng.duck(true); } catch (_) { /* ignore */ } }
  function duckOff() { if (!eng || ducking <= 0) return; ducking--; try { eng.duck(false); } catch (_) { /* ignore */ } }

  // ---- holds (engine hold(): a hum while a key is held) -------------------------------------------------------------------
  // This facade remembers its holds so it can let go of them when no key-up will ever come: the window loses focus,
  // the page goes (pagehide → destroy), this facade is muted, or holdStop(key) (the kit calls it when a latched key lets go).
  const holding = new Set();
  const DEAD = Object.freeze({ on: false, key: null, set() {}, stop() {} });
  function stopMine(key) { for (const h of Array.from(holding)) { if (!h.on) { holding.delete(h); continue; } if (key == null || h.key === key) { h.stop(); holding.delete(h); } } }
  if (win && win.addEventListener && eng) {
    win.addEventListener('blur', () => stopMine());
    try { if (win.document) win.document.addEventListener('visibilitychange', () => { if (win.document.hidden) stopMine(); }); } catch (_) { /* ignore */ }
  }

  // ---- gestures --------------------------------------------------------------------------------------------------------
  const GESTURES = ['pointerdown', 'keydown', 'touchend'];
  function onGesture(evt) {
    if (evt && evt.isTrusted === false) return;    // synthetic bot presses are not gestures
    removeGestureListeners();
    api.unlock();
  }
  function removeGestureListeners() { if (win && win.removeEventListener) for (const t of GESTURES) win.removeEventListener(t, onGesture, true); }
  if (win && win.addEventListener && eng) {
    for (const t of GESTURES) win.addEventListener(t, onGesture, true);
    // A frame that goes away (the runner overlay closing) must not leave a game's hum running in the world's context.
    // (persisted = the page is only going into the back/forward cache and may come back: keep it.)
    win.addEventListener('pagehide', (e) => { if (!e || !e.persisted) api.destroy(); });
  }

  // ---- public API -------------------------------------------------------------------------------------------------------
  const api = {
    /** Wake the audio up. Called for you on the first key / tap / click; safe to call any time. */
    unlock() { if (eng && !dead) { try { eng.unlock(); } catch (_) { /* ignore */ } } return api; },

    // -- ready-made sounds: use these first so all thirty games sound like one world --
    /** UI move: a plinky step (bank `menuMove`; consecutive calls walk a pentatonic). */
    blip: safe(() => { bank('menuMove'); }),
    /** Clock tick / step / counter: a woody click (bank `tick`). */
    tick: safe(() => { bank('tick'); }),
    /** "Yes!": bank `good`. opts.streak (0..5) walks it up the scale. */
    good: safe((o) => { bank('good', o); }),
    /** "Not yet": bank `notYet`. Soft, rubbery, kind. Deliberately not a buzzer. */
    miss: safe((o) => { bank('notYet', o); }),
    /** Level / game won: the world's tune, complete (bank `win`). */
    win: safe((o) => { bank('win', o); }),
    /** Something appears: bank `pop`. opts.size scales the pitch. */
    pop: safe((o) => { bank('pop', o); }),
    /** A pad press: the key's note of the leitmotif (left | up | right | down | space | click | w a s d f g). */
    press: safe((key, o) => { bank('press', { ...(o || {}), key: key || 'up' }); }),
    /** Any bank sound by name (shared/audio-bank.js), e.g. play('snap'), play('menuMove', { i: 2 }). Returns true if it played. */
    play: safe((name, o) => !!bank(String(name), o)),
    /** A stinger: lessonStart | levelClear | starEarned | finish. Returns its length in seconds (0 if skipped). */
    stinger: safe((name, o) => (live() ? eng.stinger(name, o) : 0)),
    /**
     * A hum for as long as a key is held: returns { on, key, set({ midi | f, gain, lp, glide }), stop(release) }.
     * opts as engine.hold(): key, midi | f, gain, attack, cat, layers, lp, vib, maxSec, essential. Let go of it on key-up;
     * it also stops by itself on blur, a hidden tab, mute, page close, a latched key letting go, and after maxSec.
     */
    hold: safe((o) => {
      if (!live() || typeof eng.hold !== 'function') return DEAD;
      const h = eng.hold(o || {});
      if (h && h.on) holding.add(h);
      return h || DEAD;
    }),
    /** Stop this facade's holds: all of them, or only those started with { key }. */
    holdStop: safe((key) => { stopMine(key); }),
    /** The caption text a bank sound carries ('' when none). */
    caption: (name) => (eng ? eng.caption(name) : ''),

    // -- building blocks --
    /** One note. midi 60 = middle C. type: sine | triangle | square | sawtooth. delay in seconds. */
    note: safe((midi, seconds = 0.3, type = 'triangle', gain = 0.2, delay = 0) => {
      const t = at(delay), d = out(); if (t < 0 || !d) return;
      voice(t, d, num(midi, 60), seconds, type, clamp01(gain));
    }),

    /** Several notes together, strummed 13 ms apart. Gain is shared out so big chords are not louder than single notes. */
    chord: safe((midis, sec = 0.5, type = 'triangle', gain = 0.22, delay = 0) => {
      const list = Array.isArray(midis) ? midis.filter((m) => Number.isFinite(+m)) : [];
      const t = at(delay), d = out(); if (t < 0 || !d || !list.length) return;
      const each = clamp01(gain) / Math.max(1, Math.sqrt(list.length));
      list.forEach((m, i) => {
        if (type === 'triangle' || type === 'sawtooth' || !type) pluck(t + i * 0.013, d, +m, sec, each);
        else voice(t + i * 0.013, d, +m, sec, type, each);
      });
    }),

    /** Filtered noise: whoosh, shh, static. filter: Hz number or { type, freq, to, q, color }. opts.color: white | pink | brown. */
    noise: safe((sec = 0.2, { filter = 2400, gain = 0.12, delay = 0, color } = {}) => {
      const t = at(delay), d = out(); if (t < 0 || !d) return;
      const dur = Math.max(0.01, num(sec, 0.2));
      const fo = typeof filter === 'number' ? { freq: filter } : (filter || {});
      eng.noise(d, t, {
        color: color || fo.color || 'white', a: Math.min(0.006, dur / 2), d: dur, g: Math.max(0.0002, clamp01(gain)),
        filt: { type: fo.type || 'lowpass', f: fo.freq || 2400, f1: fo.to || 0, ft: dur, q: fo.q || 0.7 },
      });
    }),

    /** A pitch slide from f0 to f1 Hz: zip up, slide down, power-up. */
    sweep: safe((f0 = 220, f1 = 880, sec = 0.25, type = 'sine', gain = 0.15, delay = 0) => {
      const t = at(delay), d = out(); if (t < 0 || !d) return;
      const a0 = Math.max(20, num(f0, 220)), a1 = Math.max(20, num(f1, 880)), dur = Math.max(0.02, num(sec, 0.25)), g = clamp01(gain);
      const soft = type === 'square' || type === 'sawtooth' ? { type: 'lp', f: 3800 } : undefined;
      eng.tone(d, t, { type: type || 'sine', f: a0, f1: a1, pt: dur, a: 0.01, d: dur, g, filt: soft });
      eng.noise(d, t, { d: 0.006, g: g * 0.3, filt: { type: 'hp', f: 2500 } });              // a click so it starts crisp
      if (dur > 0.2) {                                                                          // and some air for the long ones
        const lo = Math.max(300, Math.min(a0, a1) * 1.5), hi = Math.min(4000, Math.max(a0, a1) * 2);
        eng.noise(d, t, { color: 'pink', a: dur * 0.4, d: dur * 0.6, g: g * 1.2, filt: { type: 'bp', f: a1 >= a0 ? lo : hi, f1: a1 >= a0 ? hi : lo, ft: dur * 0.9, q: 1.1 } });
      }
    }),

    /** Drum hits for rhythm games: 'kick' | 'snare' | 'hat' | 'clap' (also 'block'), the cardboard kit. */
    drum: safe((kind = 'kick', gain = 1, delay = 0) => {
      const name = DRUMS[kind]; if (!name || !live() || !(clamp01(gain) > 0)) return;
      const c = eng.ready(); if (!c) return;
      // × 0.6: the old drum() went through a squashing limiter; this keeps the old balance against note() / chord()
      // in the games' home-made beats (play('drumKick') etc. give the full-level kit).
      bank(name, { v: clamp01(gain) * 0.6, at: c.currentTime + Math.max(0, num(delay, 0)) + (eng.live ? 0.001 : 0) });
    }),

    /**
     * Say text aloud with the browser's on-device speech. Always resolves (true if it was spoken):
     * at the end of the speech, or right away when speech is unavailable or sound is muted.
     * Music and sounds duck under the voice. Never make gameplay wait on it without also showing the words.
     * opts: { pitch = 1, rate = 0.95, voice (name contains…), lang = 'en-US', onend, interrupt = true }
     */
    say(text, { pitch = 1, rate = 0.95, voice, lang = 'en-US', onend, interrupt = true } = {}) {
      return new Promise((resolve) => {
        let done = false;
        let guard = 0;
        let ducked = false;
        const finish = (spoken) => {
          if (done) return;
          done = true;
          clearTimeout(guard);
          if (ducked) duckOff();
          if (typeof onend === 'function') { try { onend(spoken); } catch (err) { console.error('[sfx] say onend error', err); } }
          resolve(spoken);
        };
        const s = synth();
        const str = String(text == null ? '' : text).trim();
        if (str && !dead && eng && typeof eng.speech === 'function') { try { eng.speech(str); } catch (_) { /* ignore */ } }   // the words, captioned
        if (!s || dead || isMuted || (eng && eng.muted) || !str) { finish(false); return; }
        try {
          if (interrupt) s.cancel();
          const token = ++speechToken;
          const u = new win.SpeechSynthesisUtterance(str);
          u.lang = lang;
          u.pitch = Math.max(0, Math.min(2, pitch));
          u.rate = Math.max(0.5, Math.min(2, rate));
          u.volume = eng ? eng.volume : 0.8;
          const v = pickVoice(s, voice, lang);
          if (v) u.voice = v;
          u.onend = () => finish(true);
          u.onerror = () => finish(false);
          // Some browsers never fire onend (no voices installed, tab backgrounded). Never hang a game on that.
          const estimate = 1200 + (str.length * 95) / u.rate;
          guard = setTimeout(() => finish(token === speechToken), estimate);
          duckOn(); ducked = true;
          s.speak(u);
        } catch (_) { finish(false); }
      });
    },

    /** Stop any speech right now. */
    stopSpeech() {
      speechToken++;
      const s = synth();
      if (s) { try { s.cancel(); } catch (_) { /* ignore */ } }
    },

    /** "Everything" volume 0..1 (the whole tab: it is one engine). */
    setVolume(v) {
      const x = clamp01(v);
      if (eng) { try { eng.setVolume(x); } catch (_) { /* ignore */ } }
      return x;
    },

    /** mute(true) / mute(false). With no argument: toggle. Mutes this facade (its sounds and speech). Returns the new state. */
    mute(flag) {
      isMuted = flag === undefined ? !isMuted : !!flag;
      if (client) client.gain(isMuted ? 0 : 1);
      if (isMuted) { api.stopSpeech(); stopMine(); }
      return isMuted;
    },

    get volume() { return eng ? eng.volume : 0; },
    set volume(v) { api.setVolume(v); },
    get muted() { return isMuted; },

    /** True once the audio device is actually running (after the first gesture). */
    get unlocked() { return !!(eng && !dead && eng.unlocked); },

    /** The raw AudioContext (or null) for the rare game that needs its own nodes. Connect them to `sfx.output`. */
    get context() { return eng && !dead ? eng.ctx : null; },
    get output() { return dead ? null : out(); },
    /** The shared engine (music, stingers, settings, reading mode): docs §6.1. */
    get engine() { return eng; },

    /** Silence this facade (its raw sounds, anything connected to `output`, its speech) and let go. Safe to call twice. */
    destroy() {
      if (dead) return;
      api.stopSpeech();
      while (ducking > 0) duckOff();
      stopMine();
      dead = true;
      removeGestureListeners();
      if (client) client.close();
    },
  };

  /** The old bare oscillator (exact pitch AND the old timbre), for music lessons that need it. */
  api.note.raw = safe((midi, seconds = 0.3, type = 'triangle', gain = 0.2, delay = 0) => { rawTone(midiToHz(num(midi, 60)), seconds, type, clamp01(gain), delay); });
  for (const name of BANK_METHODS) if (!(name in api)) api[name] = safe((o) => { bank(name, o); });

  return api;
}
