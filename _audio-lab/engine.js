// MAKEY MAKEY WORLD — _audio-lab/engine.js
// PROTOTYPE of the shared audio engine described in docs/design/09-MUSIC-AND-SOUND.md.
// One engine = one AudioContext graph: master bus + music sequencer + SFX bank + ducking.
// It runs on a live AudioContext (the lab page) AND on an OfflineAudioContext (tools/render-audio.mjs),
// because every call takes an explicit time and nothing reads the wall clock except music.tick().
// No audio files. Everything is oscillators, three shared noise buffers and gains.
//
//   const e = createEngine(ctx, { bank: SFX, seed: 7 });
//   e.sfx('press', { key: 'left' });           // one-shot from the bank, in the current musical key
//   e.music.load(THEMES.lot); e.music.start(); // then call e.music.tick() every 25 ms (live)
//   e.music.setState('reading');               // explore | near | reading | game0..game4 | bloom
//   e.music.duck(true);                        // a voice is speaking
//   e.stinger(STINGERS.levelClear);

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'F#5' | 'Bb3' -> MIDI number (C4 = 60). */
export function n2m(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note "${name}"`);
  return 12 * (parseInt(m[3], 10) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
/** ch('C3', 'G3 C4 E4 G4') -> { root, notes } */
export const ch = (root, notes) => ({ root: n2m(root), notes: notes.split(/\s+/).map(n2m) });

// Mix table (linear gains). The doc's §5 is the reference; change both together.
export const MIX = {
  music: 0.62, sfx: 1.0,
  cat: { press: 0.9, ui: 0.75, feedback: 1.0, world: 0.8, step: 0.55, voice: 0.55, drum: 0.9, stinger: 0.42, old: 1.0 },
  reverbReturn: 0.55,
};

// Music states: per-layer levels [bed, pulse, groove, tune, sparkle], lowpass Hz, bus gain.
export const STATES = {
  explore: { layers: [1, 1, 1, 1, 0], lp: 12000, gain: 1 },
  near:    { layers: [1, 1, 1, 1, 1], lp: 12000, gain: 1 },
  bloom:   { layers: [1, 1, 1, 1, 1], lp: 14000, gain: 1.12 },
  reading: { layers: [1, 0.55, 0, 0, 0], lp: 1100, gain: 0.5 },
  quiet:   { layers: [1, 0.7, 0, 0.6, 0], lp: 3200, gain: 0.5 },      // "quiet classroom": bed + tune, no drums
  game0:   { layers: [1, 0, 0, 0, 0], lp: 9000, gain: 0.9 },
  game1:   { layers: [1, 1, 0, 0, 0], lp: 10000, gain: 0.9 },
  game2:   { layers: [1, 1, 1, 0, 0], lp: 12000, gain: 0.9 },
  game3:   { layers: [1, 1, 1, 1, 0], lp: 12000, gain: 0.9 },
  game4:   { layers: [1, 1, 1, 1, 1], lp: 12000, gain: 0.95 },
};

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

export function createEngine(ctx, opts = {}) {
  const o = { seed: 7, reverb: true, bank: {}, maxVoices: 56, ...opts };
  const live = typeof ctx.startRendering !== 'function';
  let seed = o.seed >>> 0;
  const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rv = (pct) => 1 + (rand() * 2 - 1) * pct;                 // 1 ± pct
  const pick = (arr) => arr[Math.floor(rand() * arr.length) % arr.length];
  const stats = { sources: 0, spans: [], active: 0, dropped: 0 };

  // ---- buses ---------------------------------------------------------------------------------------
  const G = (v, dest) => { const g = ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; };
  const out = G(1, ctx.destination);                                // master volume (the G-menu slider)
  const clip = ctx.createWaveShaper(); clip.curve = softClipCurve(); clip.connect(out);
  const master = G(0.5, clip);
  const musicVol = G(MIX.music, master);                            // music slider
  const musicDuck = G(1, musicVol);                                 // speech / stinger ducking
  const musicMode = G(1, musicDuck);                                // state gain (reading, game…)
  const musicLP = ctx.createBiquadFilter(); musicLP.type = 'lowpass'; musicLP.frequency.value = 12000; musicLP.Q.value = 0.5; musicLP.connect(musicMode);
  // A gentle "air" shelf: +3 dB above 2.5 kHz so mallet attacks and shakers read on small speakers.
  const musicAir = ctx.createBiquadFilter(); musicAir.type = 'highshelf'; musicAir.frequency.value = 2500; musicAir.gain.value = 3; musicAir.connect(musicLP);
  const musicIn = G(1, musicAir);
  const sfxVol = G(MIX.sfx, master);                                // sounds slider
  const sfxDuck = G(1, sfxVol);
  const sfxTone = ctx.createBiquadFilter(); sfxTone.type = 'lowpass'; sfxTone.frequency.value = 16000; sfxTone.Q.value = 0.5; sfxTone.connect(sfxDuck);
  const cat = {};
  for (const k of Object.keys(MIX.cat)) cat[k] = G(MIX.cat[k], k === 'stinger' ? sfxDuck : sfxTone);

  // One small "room": a generated impulse (no file). Skipped on LOW tier (opts.reverb = false).
  let revIn = null;
  if (o.reverb) {
    const sr = ctx.sampleRate, len = Math.floor(sr * 0.85), ir = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len, e = Math.pow(1 - t, 2.2) * Math.exp(-3.2 * t);
        const k = 0.55 - 0.4 * t;                                     // the tail gets darker as it fades
        lp += k * ((rand() * 2 - 1) - lp);
        d[i] = i < sr * 0.008 ? 0 : lp * e;                           // 8 ms pre-delay keeps attacks dry and crisp
      }
    }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    revIn = G(1, conv); conv.connect(G(MIX.reverbReturn, master));
  }

  // Shared noise: 2 s each of white, pink (Kellet), brown. Made once.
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

  // ---- primitives ------------------------------------------------------------------------------------
  const FT = { lp: 'lowpass', hp: 'highpass', bp: 'bandpass' };
  function chain(src, t, filt, dest) {
    let node = src;
    for (const s of (Array.isArray(filt) ? filt : filt ? [filt] : [])) {
      const f = ctx.createBiquadFilter(); f.type = FT[s.type] || s.type || 'lowpass';
      f.frequency.setValueAtTime(s.f, t);
      if (s.f1) f.frequency.exponentialRampToValueAtTime(s.f1, t + (s.ft || 0.1));
      f.Q.value = s.q == null ? 0.7 : s.q;
      node.connect(f); node = f;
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
  function count(node, t, end) {
    stats.sources++;
    if (!live) stats.spans.push(t, end);
    else { stats.active++; node.onended = () => { stats.active--; }; }
  }
  const full = () => live && stats.active >= o.maxVoices && (stats.dropped++, true);

  /** One enveloped oscillator. p: type f f1 pt f2 pt2 det a h d g fm{ratio,index,index1,d} vib{rate,cents,delay,decay} am{rate,depth} filt */
  function tone(dest, t, p) {
    if (full()) return;
    const a = p.a == null ? 0.002 : p.a, h = p.h || 0, d = p.d == null ? 0.15 : p.d;
    const osc = ctx.createOscillator(); osc.type = p.type || 'sine';
    osc.frequency.setValueAtTime(p.f, t);
    if (p.f1) osc.frequency.exponentialRampToValueAtTime(p.f1, t + (p.pt || a + h + d));
    if (p.f2) osc.frequency.exponentialRampToValueAtTime(p.f2, t + (p.pt || 0) + (p.pt2 || 0.1));
    if (p.det) osc.detune.value = p.det;
    const g = ctx.createGain();
    const end = envelope(g, t, a, h, d, p.g == null ? 0.2 : p.g);
    const extra = [];
    if (p.fm) {
      const mod = ctx.createOscillator(), mg = ctx.createGain(); mod.frequency.value = p.f * p.fm.ratio;
      mg.gain.setValueAtTime(p.fm.index * p.f, t);
      mg.gain.exponentialRampToValueAtTime(Math.max(0.01, (p.fm.index1 == null ? 0.02 : p.fm.index1) * p.f), t + (p.fm.d || 0.06));
      mod.connect(mg); mg.connect(osc.frequency); extra.push(mod);
    }
    if (p.vib) {
      const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = p.vib.rate;
      const t0 = t + (p.vib.delay || 0);
      lg.gain.setValueAtTime(p.vib.delay ? 0.001 : p.vib.cents, t);
      if (p.vib.delay) lg.gain.exponentialRampToValueAtTime(p.vib.cents, t0 + 0.03);
      if (p.vib.decay) lg.gain.exponentialRampToValueAtTime(0.5, t0 + p.vib.decay);
      l.connect(lg); lg.connect(osc.detune); extra.push(l);
    }
    let tail = g;
    if (p.am) {
      const l = ctx.createOscillator(), lg = ctx.createGain(), ag = ctx.createGain(); l.type = 'square'; l.frequency.value = p.am.rate;
      ag.gain.value = 1 - p.am.depth / 2; lg.gain.value = p.am.depth / 2; l.connect(lg); lg.connect(ag.gain); g.connect(ag); tail = ag; extra.push(l);
    }
    chain(osc, t, p.filt, g); tail.connect(dest);
    osc.start(t); osc.stop(end + 0.01);
    for (const x of extra) { x.start(t); x.stop(end + 0.01); }
    count(osc, t, end);
  }

  /** A held tone with attack / sustain / release. p: type f det a s r g sag vib filt */
  function sus(dest, t, p) {
    if (full()) return;
    const a = p.a == null ? 0.05 : p.a, s = p.s || 0.2, r = p.r == null ? 0.2 : p.r, peak = p.g == null ? 0.1 : p.g;
    const osc = ctx.createOscillator(); osc.type = p.type || 'triangle'; osc.frequency.setValueAtTime(p.f, t);
    if (p.f1) osc.frequency.exponentialRampToValueAtTime(p.f1, t + (p.pt || a + s));
    if (p.det) osc.detune.value = p.det;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a);
    if (p.sag) g.gain.setTargetAtTime(peak * p.sag, t + a, s / 2.5);                // the note "breathes": swells in, then leans back
    else g.gain.setValueAtTime(peak, t + a + s);
    g.gain.setTargetAtTime(0, t + a + s, r / 4);
    const end = t + a + s + r * 1.6;
    if (p.vib) {
      const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = p.vib.rate;
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(p.vib.cents, t + (p.vib.delay || 0.2) + 0.15);
      l.connect(lg); lg.connect(osc.detune); l.start(t); l.stop(end);
    }
    chain(osc, t, p.filt, g); g.connect(dest);
    osc.start(t); osc.stop(end);
    count(osc, t, end);
  }

  /** Filtered noise burst. p: color a h d g filt rate */
  function noise(dest, t, p) {
    if (full()) return;
    const a = p.a || 0, h = p.h || 0, d = p.d == null ? 0.05 : p.d;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf(p.color || 'white'); src.loop = true;
    if (p.rate) src.playbackRate.value = p.rate;
    const g = ctx.createGain();
    const end = envelope(g, t, a, h, d, p.g == null ? 0.1 : p.g);
    chain(src, t, p.filt, g); g.connect(dest);
    src.start(t, rand() * 1.5); src.stop(end + 0.01);
    count(src, t, end);
  }

  // ---- instruments (music + stingers + a few SFX) -------------------------------------------------------
  // Signature: (dest, t, midi, durSeconds, velocity 0..1.3)
  const I = {
    // Marimba: a wooden bar. Fundamental + the bar's tuned 4th harmonic that dies in 50 ms.
    mallet(dest, t, m, dur, v = 1) {
      const f = mtof(m), T = Math.min(1.0, 0.3 + 0.5 * Math.sqrt(262 / f));
      tone(dest, t, { f, a: 0.002, d: T, g: 0.34 * v });
      tone(dest, t, { f: f * 4, a: 0.001, d: 0.14, g: 0.13 * v });
      noise(dest, t, { d: 0.008, g: 0.12 * v, filt: { type: 'bp', f: 1900, q: 1 } });
    },
    // Kalimba / thumb piano: a metal tine. Inharmonic "tink" at 5.4x, long sweet fundamental.
    kalimba(dest, t, m, dur, v = 1) {
      const f = mtof(m);
      tone(dest, t, { f, a: 0.002, d: 0.85, g: 0.3 * v });
      tone(dest, t, { f: f * 5.4, a: 0.001, d: 0.1, g: 0.08 * v });
    },
    // Glockenspiel / music box: bell partials 1 : 2.76 : 5.4.
    glock(dest, t, m, dur, v = 1) {
      const f = mtof(m);
      tone(dest, t, { f, a: 0.001, d: 1.5, g: 0.2 * v });
      tone(dest, t, { f: f * 2.76, a: 0.001, d: 0.45, g: 0.045 * v });
      tone(dest, t, { f: f * 5.4, a: 0.001, d: 0.09, g: 0.018 * v });
    },
    // Toy piano: metal rods hit by plastic hammers: bright clank that fades fast.
    toypiano(dest, t, m, dur, v = 1) {
      const f = mtof(m);
      tone(dest, t, { f, a: 0.001, d: 0.75, g: 0.26 * v });
      tone(dest, t, { f: f * 3, a: 0.001, d: 0.3, g: 0.12 * v });
      tone(dest, t, { f: f * 6.27, a: 0.001, d: 0.045, g: 0.03 * v });
      noise(dest, t, { d: 0.006, g: 0.12 * v, filt: { type: 'bp', f: 2600, q: 1.2 } });
    },
    // Nylon / ukulele pluck: saw through a closing lowpass.
    pluck(dest, t, m, dur, v = 1) {
      const f = mtof(m);
      tone(dest, t, { type: 'sawtooth', f, a: 0.002, d: 0.7, g: 0.2 * v, filt: { type: 'lp', f: Math.min(6500, f * 12), f1: f * 3, ft: 0.18, q: 0.9 } });
      tone(dest, t, { f, a: 0.003, d: 0.5, g: 0.12 * v });
    },
    // Rubber-band bass: triangle with a pitch scoop, plus 2nd/3rd harmonics so a Chromebook speaker can play it.
    bass(dest, t, m, dur, v = 1) {
      const f = mtof(m), d = Math.max(0.22, Math.min(0.7, dur * 1.3));
      tone(dest, t, { type: 'triangle', f: f * 1.06, f1: f, pt: 0.03, a: 0.004, d, g: 0.42 * v });
      tone(dest, t, { f: f * 2, a: 0.004, d: d * 0.8, g: 0.13 * v });
      tone(dest, t, { f: f * 3, a: 0.004, d: d * 0.5, g: 0.06 * v });
    },
    // Felt pad: one triangle per chord note, neighbours detuned ±7 cents against each other, slow in, slow out. The track lowpass does the rest.
    pad(dest, t, m, dur, v = 1) {
      const f = mtof(m);
      sus(dest, t, { type: 'triangle', f, det: m % 2 ? 7 : -7, a: 0.35, s: Math.max(0.05, dur - 0.35), r: 0.6, g: 0.14 * v, sag: 0.5 });
    },
    // Melodica / concertina reed: triangle + a little saw, late vibrato. Soft, never buzzy.
    reed(dest, t, m, dur, v = 1) {
      const f = mtof(m), s = Math.max(0.04, dur * 0.92 - 0.05), vib = { rate: 5.2, cents: 9, delay: 0.22 };
      sus(dest, t, { type: 'triangle', f, a: 0.045, s, r: 0.16, g: 0.11 * v, vib });
      sus(dest, t, { type: 'sawtooth', f, det: 4, a: 0.045, s, r: 0.16, g: 0.05 * v, vib });
    },
    // Toy electric piano: 2-operator FM (modulator at 3x, index falls fast): a bright "tink" that turns round.
    epiano(dest, t, m, dur, v = 1) {
      const f = mtof(m);
      tone(dest, t, { f, a: 0.002, d: 0.9, g: 0.26 * v, fm: { ratio: 3, index: 1.3 * v, index1: 0.05, d: 0.14 } });
      tone(dest, t, { f: f * 2, a: 0.002, d: 0.3, g: 0.03 * v });
    },
    // Circuit blip: a soft square (the track lowpass rounds it).
    blip(dest, t, m, dur, v = 1) {
      const f = mtof(m);
      tone(dest, t, { type: 'square', f, a: 0.003, d: 0.22, g: 0.1 * v });
      tone(dest, t, { f, a: 0.003, d: 0.3, g: 0.1 * v });
    },
    // Buoy / order-up bell.
    bell(dest, t, m, dur, v = 1) {
      const f = mtof(m);
      tone(dest, t, { f: f - 0.7, a: 0.001, d: 2.2, g: 0.13 * v });
      tone(dest, t, { f: f + 0.7, a: 0.001, d: 2.2, g: 0.13 * v });
      tone(dest, t, { f: f * 2.0, a: 0.001, d: 1.1, g: 0.05 * v });
      tone(dest, t, { f: f * 2.76, a: 0.001, d: 0.6, g: 0.04 * v });
      tone(dest, t, { f: f * 5.4, a: 0.001, d: 0.12, g: 0.02 * v });
    },
  };
  // Cardboard-box percussion kit. Signature: (dest, t, velocity)
  const D = {
    kick(dest, t, v = 1) {      // a thump on a box: sub + a 300 Hz "knock" a small speaker can play + beater tick
      tone(dest, t, { f: 140, f1: 68, pt: 0.07, a: 0.001, d: 0.18, g: 0.36 * v });
      tone(dest, t, { type: 'triangle', f: 440, f1: 250, pt: 0.04, a: 0.001, d: 0.1, g: 0.26 * v });
      noise(dest, t, { color: 'pink', d: 0.06, g: 0.55 * v, filt: { type: 'bp', f: 620, q: 1 } });
      noise(dest, t, { d: 0.012, g: 0.2 * v, filt: { type: 'lp', f: 2200 } });
    },
    rim(dest, t, v = 1) {       // wood block
      tone(dest, t, { f: 1040, a: 0, d: 0.05, g: 0.2 * v });
      tone(dest, t, { f: 1570, a: 0, d: 0.03, g: 0.09 * v });
      noise(dest, t, { d: 0.01, g: 0.28 * v, filt: { type: 'bp', f: 2300, q: 1.6 } });
    },
    block(dest, t, v = 1) {     // lower wood block
      tone(dest, t, { f: 780, a: 0, d: 0.06, g: 0.2 * v });
      tone(dest, t, { f: 1180, a: 0, d: 0.035, g: 0.08 * v });
      noise(dest, t, { d: 0.01, g: 0.26 * v, filt: { type: 'bp', f: 1900, q: 1.6 } });
    },
    snap(dest, t, v = 1) {      // an alligator clip snapping shut: the world's snare
      noise(dest, t, { d: 0.008, g: 0.26 * v, filt: { type: 'hp', f: 1800 } });
      tone(dest, t, { f: 1900, f1: 1250, pt: 0.012, a: 0, d: 0.018, g: 0.06 * v });
      tone(dest, t + 0.006, { type: 'triangle', f: 280, f1: 190, pt: 0.03, a: 0.001, d: 0.06, g: 0.2 * v });
      noise(dest, t + 0.006, { color: 'brown', d: 0.05, g: 0.14 * v, filt: { type: 'lp', f: 750 } });
    },
    snare(dest, t, v = 1) {     // shoebox snare for the rhythm games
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
    tick(dest, t, v = 1) {      // a relay clicking
      tone(dest, t, { f: 2100, a: 0, d: 0.01, g: 0.05 * v });
      noise(dest, t, { d: 0.006, g: 0.2 * v, filt: { type: 'bp', f: 3400, q: 1.4 } });
    },
    brush(dest, t, v = 1) { noise(dest, t, { color: 'pink', a: 0.02, d: 0.13, g: 0.11 * v, filt: { type: 'bp', f: 2400, q: 0.5 } }); },
    wave(dest, t, v = 1, len = 2) {   // a slow sea swell, one per bar
      noise(dest, t, { color: 'pink', a: len * 0.45, d: len * 0.55, g: 0.1 * v, filt: { type: 'lp', f: 500, f1: 1500, ft: len * 0.45, q: 0.4 } });
    },
  };

  // ---- musical key (SFX are tuned to the music) -------------------------------------------------------------
  const key = { root: 60, scale: [0, 2, 4, 5, 7, 9, 11], penta: [0, 2, 4, 7, 9] };
  /** Scale degree n (0 = do, 7 = do') -> MIDI, in the current key. */
  const sc = (n, oct = 0) => key.root + 12 * (oct + Math.floor(n / 7)) + key.scale[((n % 7) + 7) % 7];
  /** Pentatonic degree n (0 = do, 5 = do') -> MIDI. */
  const pen = (n, oct = 0) => key.root + 12 * (oct + Math.floor(n / 5)) + key.penta[((n % 5) + 5) % 5];
  // "Everything is a key": the six front pads play the leitmotif notes. ← ↑ → ↑ CLICK = mi sol la sol do'.
  const KEYDEG = { left: 2, up: 4, right: 5, down: 1, space: 0, click: 7, w: 9, a: -3, s: -2, d: 8, f: 11, g: 12 };
  const keyNote = (name) => sc(KEYDEG[name] == null ? 4 : KEYDEG[name]);

  // ---- SFX bank ---------------------------------------------------------------------------------------------------
  const lastAt = {}; const rr = {};
  /** Play a bank sound. opts: { gain, at (time), ...sound options }. Returns the scheduled time, or 0 when skipped. */
  function sfx(name, opts = {}) {
    const def = o.bank[name];
    if (!def) return 0;
    const t = opts.at == null ? ctx.currentTime + 0.001 : opts.at;
    if (live && def.gap && lastAt[name] != null && t - lastAt[name] < def.gap) return 0;   // rate limit (anti machine-gun)
    lastAt[name] = t;
    const g = G((opts.gain == null ? 1 : opts.gain) * (def.gain == null ? 1 : def.gain) * rv(0.06), cat[def.cat] || cat.feedback);
    let send = null;
    const E = {
      t, rand, rv, pick, sc, pen, keyNote, mtof, I, D, dest: g,
      n: (rr[name] = (rr[name] || 0) + 1),                              // round-robin counter per sound
      T: (p) => tone(g, t + (p.at || 0), p),
      S: (p) => sus(g, t + (p.at || 0), p),
      N: (p) => noise(g, t + (p.at || 0), p),
      rev: (amt) => { if (revIn && !send) { send = G(amt, revIn); g.connect(send); } },
      // a small tuned "plink": wooden body + bar partial (+ a glock partial when bright)
      plink: (at, m, gain = 0.2, d = 0.22, bright = false) => {
        const f = mtof(m);
        tone(g, t + at, { f, a: 0.001, d, g: gain });
        tone(g, t + at, { f: f * 4, a: 0, d: 0.05, g: gain * 0.4 });
        if (bright) tone(g, t + at, { f: f * 2.76, a: 0.001, d: d * 0.4, g: gain * 0.16 });
      },
    };
    def.fn(E, opts);
    return t;
  }

  // ---- music sequencer ---------------------------------------------------------------------------------------------
  const music = (() => {
    let th = null, tracks = [], stepDur = 0.125, total = 0, nextStep = 0, nextTime = 0, running = false, barStart = 0;
    let levels = STATES.explore.layers.slice(), stateName = 'explore', rich = 1;
    let delayIn = null, delayNode = null;

    function parse(theme) {
      const steps = theme.steps, total_ = steps * theme.bars, chordAt = new Array(total_), segs = [];
      theme.prog.forEach((cell, b) => {
        const names = cell.trim().split(/\s+/);
        names.forEach((nm, i) => {
          const c = theme.chords[nm]; if (!c) throw new Error(`${theme.id}: unknown chord "${nm}" in bar ${b + 1}`);
          const start = b * steps + Math.round(i * steps / names.length), len = Math.round(steps / names.length);
          segs.push({ start, len, c }); for (let k = 0; k < len; k++) chordAt[start + k] = c;
        });
      });
      const out_ = [];
      for (const tr of theme.tracks) {
        const ev = Array.from({ length: total_ }, () => null);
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
                c.notes.forEach((n, i) => push(base + s, { m: n + up, len, v: soft * 0.8, late: i * 0.011 }));
              } else {
                const i = parseInt(k, 10); if (Number.isNaN(i)) throw new Error(`${theme.id}/${tr.name}: bad arp token "${tok}"`);
                push(base + s, { m: c.notes[i % c.notes.length] + 12 * Math.floor(i / c.notes.length) + up, len, v: soft });
              }
            });
          } else if (tr.kind === 'pad') {
            for (const sg of segs) if (sg.start >= base && sg.start < base + steps) for (const n of sg.c.notes) push(sg.start, { m: n + (tr.oct || 0) * 12, len: sg.len, v: 1 });
          } else if (tr.kind === 'drum') {
            for (const [dn, src] of Object.entries(tr.hits)) {
              const str = barStr(src, b).replace(/\s+/g, '');
              if (str.length !== steps) throw new Error(`${theme.id}/${tr.name}/${dn}: bar ${b + 1} has ${str.length} steps, wants ${steps}`);
              for (let s = 0; s < steps; s++) { const c = str[s]; if (c !== '.') push(base + s, { drum: dn, v: c === 'X' ? 1.15 : c === 'o' ? 0.45 : 0.8 }); }
            }
          } else throw new Error(`${theme.id}: unknown track kind "${tr.kind}"`);
        }
        out_.push({ def: tr, ev });
      }
      return { out: out_, total: total_ };
    }

    function teardown(when) {
      for (const tr of tracks) { try { tr.gain.gain.cancelScheduledValues(when); tr.gain.gain.setTargetAtTime(0, when, 0.12); } catch (_) { /* ignore */ } }
      tracks = [];
    }

    /** Load a theme (data from themes.js). Sets the musical key that SFX and stingers tune to. */
    function load(theme, when = ctx.currentTime) {
      const p = parse(theme);
      teardown(when);
      th = theme; total = p.total;
      stepDur = 60 / theme.bpm / (theme.stepsPerBeat || 4);
      key.root = theme.key.root; key.scale = theme.key.scale; key.penta = theme.key.penta;
      if (!delayNode) {
        delayNode = ctx.createDelay(1.5); const fb = G(0.3), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
        delayIn = G(1, delayNode); delayNode.connect(lp); lp.connect(fb); fb.connect(delayNode); lp.connect(G(0.7, musicIn));
      }
      delayNode.delayTime.setValueAtTime(stepDur * (theme.delaySteps || 3), when);
      tracks = p.out.map(({ def, ev }) => {
        const gain = G(0, null);
        let node = gain;
        if (def.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = def.lp; f.Q.value = 0.6; node.connect(f); node = f; }
        if (def.pan && ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = def.pan; node.connect(pn); node = pn; }
        node.connect(musicIn);
        if (def.send && revIn) node.connect(G(def.send, revIn));
        if (def.echo) node.connect(G(def.echo, delayIn));
        return { def, ev, gain, target: 0 };
      });
      applyLevels(when, 0.05);
      return api;
    }

    function trackLevel(def) {
      const lv = levels[def.layer] == null ? 1 : levels[def.layer];
      const r = def.rich == null ? 1 : (rich >= def.rich ? 1 : 0);      // district progress gate (0..1)
      return lv * r;
    }
    function applyLevels(when, ramp) {
      for (const tr of tracks) {
        const target = tr.def.gain * trackLevel(tr.def);
        tr.target = target; tr.onUntil = target > 0 ? Infinity : when + ramp * 2;
        tr.gain.gain.setTargetAtTime(target, when, Math.max(0.01, ramp / 3));
      }
    }

    function start(when = ctx.currentTime + 0.06) { nextStep = 0; nextTime = when; barStart = when; running = true; return api; }
    function stop(when = ctx.currentTime) { running = false; teardown(when); th = null; }

    function scheduleStep(i, t) {
      const loopStep = i % total, pass = Math.floor(i / total), spb = th.steps;
      for (const tr of tracks) {
        const list = tr.ev[loopStep]; if (!list) continue;
        if (tr.target <= 0 && t > tr.onUntil) continue;
        const d = tr.def;
        if (d.passes && !d.passes[pass % d.passes.length]) continue;
        for (const e of list) {
          const v = (d.vel || 1) * e.v * rv(0.08);
          if (e.drum) { const fn = D[e.drum]; if (e.drum === 'wave') fn(tr.gain, t, v, spb * stepDur); else fn(tr.gain, t, v); }
          else I[d.inst](tr.gain, t + (e.late || 0) + rand() * 0.005, e.m, e.len * stepDur, v);
        }
      }
    }
    /** Schedule every step that starts before `until` (seconds on the context clock). */
    function scheduleUntil(until) {
      if (!running || !th) return;
      while (nextTime < until) {
        const inBar = nextStep % th.steps;
        if (inBar === 0) barStart = nextTime;
        const swing = (th.swing && inBar % 2 === 1) ? th.swing * stepDur : 0;
        scheduleStep(nextStep, nextTime + swing);
        nextStep++; nextTime += stepDur;
      }
    }
    const tick = () => scheduleUntil(ctx.currentTime + 0.16);

    /** explore | near | reading | quiet | game0..4 | bloom. ramp in seconds. */
    function setState(name, when = ctx.currentTime, ramp) {
      const s = STATES[name]; if (!s) return;
      stateName = name; levels = s.layers.slice();
      const r = ramp == null ? (name === 'reading' ? 0.6 : 0.9) : ramp;
      applyLevels(when, r);
      musicLP.frequency.setTargetAtTime(s.lp, when, r / 3);
      musicMode.gain.setTargetAtTime(s.gain, when, r / 3);
    }
    /** Set the five layer levels directly (solo a layer, custom game states). */
    function setLayers(arr, when = ctx.currentTime, ramp = 0.5) { levels = arr.slice(); applyLevels(when, ramp); }
    /** District progress 0..1 gates tracks that declare `rich`. */
    function setRichness(v, when = ctx.currentTime) { rich = v; applyLevels(when, 1.5); }
    /** Duck under speech: -8 dB, 120 ms down, 600 ms back. */
    function duck(on, when = ctx.currentTime, depth = 0.4) {
      musicDuck.gain.setTargetAtTime(on ? depth : 1, when, on ? 0.04 : 0.2);
      sfxDuck.gain.setTargetAtTime(on ? 0.7 : 1, when, on ? 0.04 : 0.2);
    }
    /** Time of the next step boundary that is a multiple of `div` steps (for quantized stingers). */
    function nextGrid(div = 2, from = ctx.currentTime) {
      if (!running || !th) return from;
      const k = Math.ceil((from - barStart) / (stepDur * div) - 1e-6);
      return barStart + k * stepDur * div;
    }
    const api = { load, start, stop, tick, scheduleUntil, setState, setLayers, setRichness, duck, nextGrid,
      get theme() { return th; }, get state() { return stateName; }, get running() { return running; }, get stepDur() { return stepDur; } };
    return api;
  })();

  /** Play a stinger (a function from themes.js) in the current key. Music dips 5 dB under it. */
  function stinger(def, when = ctx.currentTime + 0.001) {
    const g = G(1, cat.stinger);
    if (revIn) g.connect(G(0.3, revIn));
    const len = def.fn({ t: when, dest: g, I, D, sc, pen, rand, rv, tone: (p) => tone(g, when + (p.at || 0), p), noise: (p) => noise(g, when + (p.at || 0), p) });
    musicDuck.gain.setTargetAtTime(0.56, when, 0.03);
    musicDuck.gain.setTargetAtTime(1, when + (len || 1) * 0.8, 0.25);
    return len;
  }

  function setKey(k) { key.root = k.root; key.scale = k.scale; key.penta = k.penta; }
  /** "Quiet classroom": everything 8 dB down, highs rolled off, no room. */
  function setQuiet(on, when = ctx.currentTime) {
    out.gain.setTargetAtTime(on ? 0.4 : 1, when, 0.05);
    sfxTone.frequency.setTargetAtTime(on ? 4500 : 16000, when, 0.05);
  }
  function peakVoices() {            // offline only: the most sources sounding at once
    const ev = [];
    for (let i = 0; i < stats.spans.length; i += 2) { ev.push([stats.spans[i], 1], [stats.spans[i + 1], -1]); }
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let cur = 0, max = 0; for (const e of ev) { cur += e[1]; if (cur > max) max = cur; }
    return max;
  }

  return { ctx, live, sfx, music, stinger, setKey, setQuiet, key, sc, pen, keyNote, I, D, tone, sus, noise, rand, rv, stats, peakVoices,
    buses: { out, master, musicVol, musicDuck, musicMode, musicLP, musicIn, sfxVol, sfxDuck, cat, revIn } };
}
