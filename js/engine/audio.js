// World music: the world's client of the shared audio engine (shared/audio-engine.js; docs/design/09-MUSIC-AND-SOUND.md).
// Each place has its own theme (title, the Lot, the Junction, Angle Park, Story Harbor, Spark Works) and the lessons
// played in the world have a focus bed per pathway. This module only picks WHAT plays and in which STATE; the engine
// owns the notes, the cross-fades (one bar), the key the SFX are tuned to, ducking and the Sound settings.
// All synthesized: no MIDI, no audio files, no network. The engine makes its context on the first trusted gesture and
// suspends it while the tab is hidden.
//
//   music.play('anglepark', 0.3)    district theme + richness (district progress 0..1)
//   music.focus('math')             a world activity / lesson overlay: the pathway's focus bed
//   music.state('near')             explore | near | reading | game0…game4 | bloom (the "situation")
//   music.hold('card', true)        reading mode while a card with sentences is up (keyed, so it never unbalances)
//   (all through the world's lease on the engine's music: a lesson page in the overlay owns the music on top of it)
import { shared } from './shaders.js';
import { getAudioEngine } from '../../shared/audio-engine.js';

/** World id → theme id (the title screen has its own). */
export const THEME_OF = Object.freeze({ title: 'title', lot: 'lot', junction: 'junction', anglepark: 'anglepark', storyharbor: 'storyharbor', sparkworks: 'sparkworks' });
/** Pathway → focus bed. */
export const FOCUS_OF = Object.freeze({ start: 'focus-start', math: 'focus-math', ela: 'focus-ela', sci: 'focus-sci' });

class WorldMusic {
  constructor() {
    this.engine = null;
    try { this.engine = getAudioEngine(); } catch { this.engine = null; }
    this.theme = null; this.situation = 'explore'; this.holds = new Set();
    // The world OWNS the music (engine music.claim). A lesson page in the overlay (the Quest Runner) or a game page
    // claims it on top while it is open; what the world plays meanwhile is remembered, and comes back by itself when
    // that page lets go (its pagehide, or its frame going away).
    this.lease = null;
    try { this.lease = this.engine ? this.engine.music.claim('world') : null; } catch { this.lease = null; }
    // shared.uBeat (the shaders' soft pulse) follows the music's beat: the engine announces each step ahead of time
    if (this.engine) {
      this.engine.music.onStep((e) => {
        if (e.step % 4 !== 0) return;
        const c = this.engine.ctx, ms = c ? Math.max(0, (e.time - c.currentTime) * 1000) : 0;
        setTimeout(() => { shared.uBeat.value = 1; }, ms);
      });
    }
  }

  get e() { return this.engine && !this.engine.dead ? this.engine : null; }
  /** Wake the context up (call from a trusted gesture; harmless otherwise). */
  ensure() { const e = this.e; if (e) try { e.unlock(); } catch { /* never throws */ } }
  /** "Everything" volume 0..1 (the profile's `volume`). */
  setVolume(v) { const e = this.e; if (e) e.setVolume(v); }

  /** Play a theme (cross-fades over one bar; the same theme again is a no-op). rich = district progress 0..1. */
  play(id, rich) {
    const e = this.e; if (!e) return;
    this.theme = id;
    const m = this.lease || e.music;
    m.play(id);
    if (rich != null) m.setRichness(rich);
  }
  /** Old name, kept for callers: setMood(worldMood, progress). */
  setMood(name, rich = 1) { this.play(THEME_OF[name] || 'junction', rich); }
  /** A lesson in the world (or in the overlay) plays its pathway's focus bed. */
  focus(pathway) { this.play(FOCUS_OF[pathway] || FOCUS_OF.start); }

  /** The situation: explore | near | reading | game0…game4 | bloom. */
  state(name) {
    const e = this.e; if (!e) return;
    this.situation = name;
    if (this.lease) this.lease.setState(name);                  // remembered while a lesson page owns the music
    else if (e.music.requested !== name) e.music.setState(name);
  }
  /** Reading mode, keyed: hold('card', true) … hold('card', false). A key held twice counts once. */
  hold(key, on) {
    const e = this.e; if (!e) return;
    if (on && !this.holds.has(key)) { this.holds.add(key); e.music.reading(true); }
    else if (!on && this.holds.has(key)) { this.holds.delete(key); e.music.reading(false); }
  }
  /** Two bars of every layer after a success, then back. */
  bloom() { const e = this.e; if (e) e.music.bloom(); }
  /** Old API: ducking is the engine's job now (speech ducks itself in sfx.say). */
  setDuck() {}
  get now() { const e = this.e; return e ? e.now : 0; }
  get stateNow() { const e = this.e; return e ? e.music.state : null; }
}

export const music = new WorldMusic();
