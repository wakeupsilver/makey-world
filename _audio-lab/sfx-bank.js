// MAKEY MAKEY WORLD — _audio-lab/sfx-bank.js
// The SFX palette from docs/design/09-MUSIC-AND-SOUND.md §3, as runnable recipes.
// Each entry: { cat, feel, cap (caption text), gap (min seconds between plays), demo (how the lab plays it), fn(E, o) }.
// Inside fn:  E.T(tone)  E.N(noise)  E.S(sustained tone)  E.plink(at, midi, gain, decay, bright)
//             E.sc(n) scale degree -> midi (0 = do, 7 = do')   E.pen(n) pentatonic degree   E.keyNote('left')
//             E.rv(pct) = 1 ± pct   E.rand()   E.n = round-robin counter   E.rev(amount) = send to the room
// Times in seconds, frequencies in Hz, `d` = time to fall 60 dB, `g` = peak gain before the category gain.
// Tonal layers are tuned to the CURRENT music key, so thirty machines sound like wind chimes, not chaos.

const f = (E, m) => E.mtof(m);

// ---- helpers shared by several sounds -----------------------------------------------------------------------
function clipSnap(E, at = 0, v = 1) {              // the signature: an alligator clip snapping shut
  const r = E.rv(0.1);
  E.N({ at, d: 0.007, g: 0.3 * v, filt: { type: 'hp', f: 1800 * r } });                              // the bite
  E.T({ at, f: 1900 * r, f1: 1250 * r, pt: 0.012, a: 0, d: 0.016, g: 0.07 * v });                     // tiny metal ping
  E.T({ at: at + 0.006, type: 'triangle', f: 270 * r, f1: 185 * r, pt: 0.03, a: 0.001, d: 0.06, g: 0.26 * v });  // the thunk
  E.N({ at: at + 0.006, color: 'brown', d: 0.04, g: 0.15 * v, filt: { type: 'lp', f: 700 } });        // body
  E.N({ at: at + 0.022, d: 0.005, g: 0.09 * v, filt: { type: 'bp', f: 2600, q: 1.5 } });              // spring bounce
}
function thud(E, at = 0, v = 1) {                   // soft cardboard thud (audible on small speakers: 300→200 Hz layer)
  E.T({ at, f: 150, f1: 96, pt: 0.05, a: 0.001, d: 0.07, g: 0.13 * v });
  E.T({ at, type: 'triangle', f: 330, f1: 215, pt: 0.04, a: 0.001, d: 0.07, g: 0.2 * v });
  E.N({ at, color: 'pink', d: 0.05, g: 0.5 * v, filt: { type: 'bp', f: 600, q: 1 } });
}
function shimmer(E, at, len, v = 1) {               // soft sparkle: a few high pentatonic pings
  const n = Math.round(len / 0.085);
  for (let i = 0; i < n; i++) {
    const m = E.pen(Math.floor(E.rand() * 6) + 8);
    E.T({ at: at + i * 0.085 + E.rand() * 0.03, f: f(E, m), a: 0.001, d: 0.3, g: 0.045 * v * (1 - i / (n + 1)) });
  }
}
function whoosh(E, at, len, up, v = 1) {
  const lo = 350, hi = 2600;
  E.N({ at, color: 'pink', a: len * 0.45, d: len * 0.55, g: 0.34 * v, filt: { type: 'bp', f: up ? lo : hi, f1: up ? hi : lo, ft: len * 0.9, q: 1.1 } });
  E.T({ at, f: up ? 280 : 840, f1: up ? 840 : 280, pt: len, a: len * 0.4, d: len * 0.6, g: 0.035 * v });
}

export const SFX = {
  // ===== THE TOP 15 (most frequent) ==============================================================================
  press: {
    gain: 0.72, cat: 'press', feel: 'plinky + thunky', cap: 'plink', gap: 0.02, demo: 'keys',
    // A pad press. Every key is a note of the leitmotif: ← mi  ↑ sol  → la  ↓ re  SPACE do (thunk)  CLICK do' (tick).
    fn(E, o) {
      const k = o.key || 'up', m = E.keyNote(k), hz = f(E, m) * Math.pow(2, (E.rand() * 2 - 1) * 6 / 1200);
      const space = k === 'space', click = k === 'click';
      E.T({ f: hz * 2, f1: hz, pt: 0.007, a: 0, d: (space ? 0.32 : click ? 0.15 : 0.23) * E.rv(0.1), g: 0.24 }); // body: a 7 ms knock down onto the note
      E.T({ f: hz * 4, a: 0, d: 0.06, g: click ? 0.22 : 0.19 });                                             // wooden bar partial
      E.N({ d: 0.025, g: 0.26, filt: [{ type: 'hp', f: (click ? 2000 : 1400) * E.rv(0.15) }, { type: 'lp', f: 7000 }] }); // keycap click
      E.T({ type: 'triangle', f: hz / 2, f1: hz / 2 * 0.8, pt: 0.04, a: 0.001, d: 0.05, g: space ? 0.18 : 0.1 }); // thunk
      if (space) E.N({ color: 'brown', d: 0.07, g: 0.25, filt: { type: 'lp', f: 500 } });                    // the big bar is a box
    },
  },
  release: {
    cat: 'press', feel: 'tiny tick', cap: '', gap: 0.02,
    fn(E) { E.T({ f: 1400 * E.rv(0.08), f1: 1000, pt: 0.01, a: 0, d: 0.012, g: 0.04 }); E.N({ d: 0.006, g: 0.035, filt: { type: 'hp', f: 3000 } }); },
  },
  hold: {
    cat: 'press', feel: 'purring current', cap: 'hum', demo: 'once',
    // While a key is held: a soft tremolo hum on the key's note. o.dur in the lab; in the engine it is a start/stop pair.
    fn(E, o) {
      const hz = f(E, E.keyNote(o.key || 'up')), s = o.dur || 0.9;
      E.S({ type: 'triangle', f: hz, a: 0.06, s, r: 0.09, g: 0.05, vib: { rate: 6.5, cents: 14, delay: 0.05 } });
      E.S({ type: 'sine', f: hz * 2, a: 0.06, s, r: 0.09, g: 0.014 });
    },
  },
  tick: {
    cat: 'ui', feel: 'clicky, woody', cap: 'tick', gap: 0.03,
    // Counter / cursor / selection moved. Replaces the 1250 Hz square beep.
    fn(E, o) {
      const r = [1, 1.06, 0.94, 1.03][E.n % 4] * (o.pitch || 1) * E.rv(0.02);
      E.T({ f: 1050 * r, f1: 780 * r, pt: 0.018, a: 0, d: 0.03, g: 0.16 });
      E.T({ type: 'triangle', f: 400 * r, f1: 300 * r, pt: 0.02, a: 0, d: 0.022, g: 0.07 });
      E.N({ d: 0.005, g: 0.2, filt: { type: 'bp', f: 3000, q: 1.2 } });
    },
  },
  snap: {
    cat: 'feedback', feel: 'crunchy snap', cap: 'snap!', gap: 0.04,
    // A piece locks in / a clip bites / a wire connects.
    fn(E) { clipSnap(E, 0, 1); },
  },
  place: {
    gain: 0.8, cat: 'feedback', feel: 'thunky tok', cap: 'tok', gap: 0.03,
    // Put something down (not yet judged).
    fn(E) {
      const r = E.rv(0.08);
      E.T({ type: 'triangle', f: 330 * r, f1: 235 * r, pt: 0.03, a: 0.001, d: 0.055, g: 0.22 });
      E.T({ f: 1320 * r, a: 0, d: 0.03, g: 0.2 });
      E.N({ d: 0.018, g: 0.3, filt: [{ type: 'hp', f: 1200 * r }, { type: 'lp', f: 5000 }] });
    },
  },
  good: {
    gain: 0.6, cat: 'feedback', feel: 'bright plink-plink', cap: 'ding!', gap: 0.08,
    // Small success: sol → do' with a little clip bite. o.streak (0..4) walks it up the pentatonic.
    fn(E, o) {
      const s = Math.min(5, o.streak || 0);
      E.N({ d: 0.016, g: 0.3, filt: { type: 'hp', f: 2000 } });
      const a = E.pen(3 + s), b = E.pen(5 + s);
      E.plink(0, a, 0.2, 0.2); E.T({ f: f(E, a) * 2, a: 0.001, d: 0.12, g: 0.05 });
      E.plink(0.075, b, 0.22, 0.34, true); E.T({ at: 0.075, f: f(E, b) * 2, a: 0.001, d: 0.26, g: 0.07 });
      E.rev(0.12);
    },
  },
  great: {
    cat: 'feedback', feel: 'sparkly strum', cap: 'ta-ding!', gap: 0.15,
    // Medium success (a round, a row, a set): mi sol do' + a soft strum + sparkle.
    fn(E) {
      thud(E, 0, 0.7);
      [E.sc(2, 1), E.sc(4, 1), E.sc(7, 1)].forEach((m, i) => E.plink(i * 0.06, m, 0.2, 0.3, i === 2));
      [E.sc(0), E.sc(2), E.sc(4), E.sc(7)].forEach((m, i) => E.I.pluck(E.dest, E.t + 0.12 + i * 0.013, m, 0.4, 0.5));
      shimmer(E, 0.2, 0.3, 0.8);
      E.rev(0.2);
    },
  },
  win: {
    gain: 0.42, cat: 'feedback', feel: 'the tune, complete', cap: 'ta-da!', gap: 0.5, demo: 'once',
    // Big success: the closed leitmotif (mi sol la sol do') + chord + sparkle. The circuit is complete.
    fn(E) {
      const notes = [E.sc(2, 1), E.sc(4, 1), E.sc(5, 1), E.sc(4, 1), E.sc(7, 1)], step = 0.088, end = step * 4;
      E.D.kick(E.dest, E.t, 0.7);
      E.I.bass(E.dest, E.t, E.sc(0, -1), 0.3, 0.7);
      notes.forEach((m, i) => { E.plink(i * step, m, i === 4 ? 0.24 : 0.19, i === 4 ? 0.7 : 0.25, true); });
      E.I.glock(E.dest, E.t + end, E.sc(7, 1), 1, 0.5);
      clipSnap(E, end, 0.55); E.D.kick(E.dest, E.t + end, 0.8);
      E.I.bass(E.dest, E.t + end, E.sc(0, -1), 0.8, 0.9);
      [E.sc(0), E.sc(4), E.sc(7), E.sc(9)].forEach((m, i) => E.I.pluck(E.dest, E.t + end + i * 0.014, m, 0.8, 0.7));
      shimmer(E, end + 0.12, 0.6, 1);
      E.rev(0.3);
    },
  },
  notYet: {
    cat: 'feedback', feel: 'rubbery, bubbly, kind', cap: 'boop-bup', gap: 0.12,
    // "Not yet." Never a buzzer: two rubber-band notes stepping DOWN a whole step, a soft box thud, a comic wobble.
    fn(E) {
      const pair = [[2, 1], [4, 2], [1, 0]][E.n % 3], a = f(E, E.sc(pair[0])), b = f(E, E.sc(pair[1]));
      thud(E, 0, 0.75);
      E.T({ type: 'triangle', f: a * 1.09, f1: a, pt: 0.045, a: 0.004, d: 0.14, g: 0.22 });
      E.T({ f: a * 2, a: 0.004, d: 0.1, g: 0.05 });
      E.T({ at: 0.115, type: 'triangle', f: b * 1.09, f1: b, pt: 0.045, a: 0.004, d: 0.24, g: 0.22, vib: { rate: 13, cents: 32, delay: 0.05, decay: 0.2 } });
      E.T({ at: 0.115, f: b * 2, a: 0.004, d: 0.16, g: 0.05 });
    },
  },
  cardOpen: {
    cat: 'ui', feel: 'papery whoosh + pop', cap: 'fwip', gap: 0.1,
    fn(E) {
      E.N({ color: 'pink', a: 0.05, d: 0.12, g: 0.4, filt: { type: 'bp', f: 700, f1: 2600, ft: 0.14, q: 0.9 } });
      E.T({ at: 0.11, f: 430, f1: 860, pt: 0.035, a: 0.002, d: 0.075, g: 0.2 });
      E.N({ at: 0.11, d: 0.004, g: 0.06, filt: { type: 'hp', f: 2500 } });
    },
  },
  cardClose: {
    cat: 'ui', feel: 'pop + papery tuck', cap: 'fwup', gap: 0.1,
    fn(E) {
      E.T({ f: 760, f1: 380, pt: 0.04, a: 0.002, d: 0.07, g: 0.18 });
      E.N({ at: 0.02, color: 'pink', a: 0.01, d: 0.13, g: 0.36, filt: { type: 'bp', f: 2400, f1: 600, ft: 0.12, q: 0.9 } });
    },
  },
  menuMove: {
    cat: 'ui', feel: 'plinky step', cap: 'tick', gap: 0.03, demo: 'scale',
    // Moving through a menu walks a pentatonic scale: o.i = item index.
    fn(E, o) {
      const m = E.pen((o.i == null ? E.n : o.i) % 8, 1);
      E.T({ f: f(E, m), a: 0.001, d: 0.075, g: 0.17 });
      E.T({ f: f(E, m) * 4, a: 0, d: 0.03, g: 0.12 });
      E.N({ d: 0.008, g: 0.1, filt: { type: 'hp', f: 2500 } });
    },
  },
  menuSelect: {
    cat: 'ui', feel: 'clicky + up', cap: 'click', gap: 0.06,
    fn(E) {
      E.N({ d: 0.012, g: 0.2, filt: { type: 'hp', f: 2200 } });
      E.T({ type: 'triangle', f: 300, f1: 220, pt: 0.03, a: 0.001, d: 0.04, g: 0.14 });
      E.plink(0, E.sc(0, 1), 0.16, 0.1); E.plink(0.055, E.sc(4, 1), 0.17, 0.2);
    },
  },
  menuBack: {
    cat: 'ui', feel: 'soft step down', cap: 'tock', gap: 0.06,
    fn(E) { E.plink(0, E.sc(4, 1), 0.11, 0.09); E.plink(0.05, E.sc(0, 1), 0.12, 0.16); },
  },
  step: {
    cat: 'step', feel: 'toy tok', cap: '', gap: 0.09, demo: 'walk',
    // Footsteps. o.surface: board (default) | grass | dock | trace | water. Feet alternate ±6%.
    fn(E, o) {
      const foot = E.n % 2 ? 1.06 : 0.94, r = foot * E.rv(0.07), s = o.surface || 'board';
      if (s === 'grass') { E.N({ color: 'pink', a: 0.006, d: 0.05, g: 0.3, filt: [{ type: 'hp', f: 1200 * r }, { type: 'lp', f: 4500 }] }); return; }
      if (s === 'water') { E.N({ a: 0.01, d: 0.12, g: 0.12, filt: { type: 'bp', f: 1300 * r, f1: 520, ft: 0.1, q: 1 } }); E.T({ f: 480 * r, f1: 900 * r, pt: 0.04, a: 0.002, d: 0.05, g: 0.06 }); return; }
      if (s === 'dock') { E.T({ f: 285 * r, f1: 205 * r, pt: 0.04, a: 0.001, d: 0.07, g: 0.2 }); E.N({ d: 0.04, g: 0.16, filt: { type: 'bp', f: 480 * r, q: 3 } }); return; }
      E.N({ d: 0.03, g: 0.2, filt: { type: 'bp', f: 650 * r, q: 2.2 } });
      E.N({ d: 0.008, g: 0.035, filt: [{ type: 'hp', f: 1800 }, { type: 'lp', f: 5000 }] });
      E.T({ f: 380 * r, f1: 260 * r, pt: 0.03, a: 0.001, d: 0.04, g: 0.12 });
      if (s === 'trace') { E.T({ f: 1650 * r, a: 0, d: 0.02, g: 0.05 }); E.T({ f: 2480 * r, a: 0, d: 0.012, g: 0.03 }); }
    },
  },
  hint: {
    cat: 'ui', feel: 'curious "hm?"', cap: 'hm?', gap: 0.2,
    // F key. A question: la … re' that bends UP at the end, with a crackle of Static (the hint-giver).
    fn(E) {
      const a = f(E, E.sc(5, 1)), b = f(E, E.sc(8, 1));
      E.T({ f: a, a: 0.002, d: 0.2, g: 0.19 }); E.T({ f: a * 5.4, a: 0.001, d: 0.04, g: 0.025 });
      E.T({ at: 0.11, f: b * 0.955, f1: b, pt: 0.07, a: 0.002, d: 0.34, g: 0.21 }); E.T({ at: 0.11, f: b * 5.4, a: 0.001, d: 0.04, g: 0.025 });
      for (const at of [0.02, 0.07, 0.2]) E.N({ at: at + E.rand() * 0.02, d: 0.004, g: 0.04, filt: { type: 'hp', f: 4000 } });
      E.rev(0.2);
    },
  },
  pop: {
    cat: 'ui', feel: 'bubbly', cap: 'pop', gap: 0.03,
    // Something appears: a speech bubble, a sticker, a new piece.
    fn(E, o) {
      const r = (o.size || 1) * E.rv(0.15);
      E.T({ f: 320 / r, f1: 900 / r, pt: 0.04, a: 0.001, d: 0.075, g: 0.28 });
      E.N({ d: 0.004, g: 0.05, filt: { type: 'hp', f: 3000 } });
    },
  },
  whooshUp: { cat: 'world', feel: 'airy swoop', cap: 'whoosh', gap: 0.1, fn(E, o) { whoosh(E, 0, o.dur || 0.38, true); } },
  whooshDown: { cat: 'world', feel: 'airy drop', cap: 'whoosh', gap: 0.1, fn(E, o) { whoosh(E, 0, o.dur || 0.38, false); } },

  // ===== REWARDS, TRAVEL, STORY ======================================================================================
  spark: {
    gain: 1.3, cat: 'feedback', feel: 'tiny ting', cap: 'ting!', gap: 0.04, demo: 'combo',
    // A lime spark collected. o.combo climbs the pentatonic from do' (capped a tenth above).
    fn(E, o) {
      const hz = f(E, E.pen(Math.min(7, o.combo || 0), 1));
      E.T({ f: hz, a: 0.001, d: 0.38, g: 0.13 });
      E.T({ f: hz * 2.76, a: 0.001, d: 0.12, g: 0.03 });
      E.T({ f: 2000, f1: 3400, pt: 0.03, a: 0.001, d: 0.03, g: 0.02 });
      E.N({ d: 0.003, g: 0.03, filt: { type: 'hp', f: 4000 } });
      E.rev(0.2);
    },
  },
  star: {
    cat: 'feedback', feel: 'ting-ting-TING + stamp', cap: 'a star!', gap: 0.3, demo: 'once',
    fn(E) {
      [E.sc(4, 1), E.sc(7, 1), E.sc(9, 1)].forEach((m, i) => E.plink(i * 0.058, m, 0.19, i === 2 ? 0.55 : 0.2, true));
      shimmer(E, 0.14, 0.34, 0.9);
      clipSnap(E, 0.3, 0.6);                                   // the star stamps onto the card
      E.rev(0.28);
    },
  },
  unlock: {
    cat: 'feedback', feel: 'clunk + rising pluck', cap: 'clunk… open!', gap: 0.3, demo: 'once',
    fn(E) {
      E.N({ d: 0.008, g: 0.4, filt: { type: 'bp', f: 3000, q: 1.2 } });
      thud(E, 0.045, 0.9);
      whoosh(E, 0.05, 0.3, true, 0.5);
      [E.sc(0), E.sc(2), E.sc(4), E.sc(7)].forEach((m, i) => E.I.pluck(E.dest, E.t + 0.08 + i * 0.055, m, 0.4, 0.75));
      E.plink(0.3, E.sc(7, 1), 0.14, 0.4, true);
      E.rev(0.25);
    },
  },
  latchOn: {
    cat: 'press', feel: 'ka-chunk (up)', cap: 'latched', gap: 0.08,
    fn(E) {
      E.N({ d: 0.008, g: 0.5, filt: { type: 'bp', f: 3000, q: 1.2 } });
      E.T({ at: 0.045, f: 240, f1: 170, pt: 0.03, a: 0.001, d: 0.06, g: 0.2 }); E.T({ at: 0.045, type: 'triangle', f: 480, f1: 340, pt: 0.03, a: 0.001, d: 0.04, g: 0.08 });
      E.N({ at: 0.045, d: 0.03, g: 0.1, filt: { type: 'lp', f: 900 } });
      E.plink(0.06, E.sc(4), 0.11, 0.12); E.plink(0.12, E.sc(7), 0.12, 0.18);
    },
  },
  latchOff: {
    cat: 'press', feel: 'chunk-ka (down)', cap: 'let go', gap: 0.08,
    fn(E) {
      E.plink(0, E.sc(7), 0.11, 0.1); E.plink(0.06, E.sc(4), 0.11, 0.14);
      E.T({ at: 0.1, f: 200, f1: 140, pt: 0.03, a: 0.001, d: 0.06, g: 0.2 }); E.T({ at: 0.1, type: 'triangle', f: 400, f1: 280, pt: 0.03, a: 0.001, d: 0.04, g: 0.08 });
      E.N({ at: 0.145, d: 0.008, g: 0.4, filt: { type: 'bp', f: 2600, q: 1.2 } });
    },
  },
  bridgePlank: {
    gain: 0.5, cat: 'world', feel: 'woody xylophone step', cap: 'tok', gap: 0.05, demo: 'scale',
    // Each plank of a clip-cable bridge is a bar: crossing plays the scale up into the next district. o.i = plank index.
    fn(E, o) {
      const hz = f(E, E.sc(o.i == null ? E.n % 8 : o.i));
      E.T({ f: hz * 2, f1: hz, pt: 0.007, a: 0, d: 0.17, g: 0.2 }); E.T({ f: hz * 4, a: 0, d: 0.05, g: 0.2 });
      E.N({ d: 0.018, g: 0.25, filt: { type: 'hp', f: 1500 } });
      E.T({ type: 'triangle', f: 320, f1: 240, pt: 0.03, a: 0.001, d: 0.04, g: 0.07 });
    },
  },
  ringNear: {
    cat: 'world', feel: 'soft come-here chime', cap: 'chime', gap: 1.5, demo: 'once',
    // Walking into a lesson ring's radius: the OPEN end of the motif (sol … re'). It asks a question.
    fn(E) { E.plink(0, E.sc(4, 1), 0.09, 0.45, true); E.plink(0.13, E.sc(8, 1), 0.1, 0.6, true); E.rev(0.4); },
  },
  portalEnter: {
    cat: 'world', feel: 'swoop + rising gliss', cap: 'whoosh: into the portal', gap: 0.5, demo: 'once',
    fn(E) {
      whoosh(E, 0, 0.5, true, 1);
      for (let i = 0; i < 7; i++) E.plink(0.06 + i * 0.055, E.pen(i), 0.15 - i * 0.01, 0.2, i > 3);
      E.S({ type: 'triangle', f: f(E, E.sc(0, -1)), a: 0.25, s: 0.1, r: 0.3, g: 0.09 });
      E.S({ type: 'triangle', f: f(E, E.sc(4, -1)), a: 0.25, s: 0.1, r: 0.3, g: 0.06 });
      E.T({ at: 0.5, f: 420, f1: 1000, pt: 0.04, a: 0.001, d: 0.09, g: 0.2 });
      E.rev(0.35);
    },
  },
  ride: {
    cat: 'world', feel: 'long shimmering swoop', cap: 'whoosh: riding the current', gap: 1, demo: 'once',
    fn(E) {
      whoosh(E, 0, 1.1, true, 0.9);
      for (let i = 0; i < 11; i++) E.plink(0.1 + i * 0.085, E.pen(i), 0.11, 0.3, true);
      shimmer(E, 0.9, 0.4, 1);
      E.rev(0.4);
    },
  },
  bump: {
    cat: 'world', feel: 'dull, soft', cap: 'bump', gap: 0.2,
    // Walked into an edge or a locked thing. Neutral: this is not "wrong".
    fn(E) { thud(E, 0, 1); },
  },
  count: {
    cat: 'ui', feel: 'rising ticks', cap: 'tick-tick-tick', gap: 0.025, demo: 'scale',
    // Score counting up. o.i = count so far (pitch climbs a pentatonic).
    fn(E, o) {
      const hz = f(E, E.pen((o.i == null ? E.n : o.i) % 11, 1));
      E.T({ f: hz, a: 0, d: 0.045, g: 0.13 }); E.T({ f: hz * 4, a: 0, d: 0.02, g: 0.09 }); E.N({ d: 0.006, g: 0.1, filt: { type: 'hp', f: 2500 } });
    },
  },
  staticZap: {
    cat: 'world', feel: 'crackly, fuzzy, cute', cap: 'bzzt!', gap: 0.3, demo: 'once',
    // Static's mischief: a crackle of grains, a small "bzzt", and a mew so it is never scary.
    fn(E) {
      let at = 0;
      for (let i = 0; i < 8; i++) { E.N({ at, d: 0.003 + E.rand() * 0.006, g: 0.12 + E.rand() * 0.16, filt: { type: 'hp', f: 3200 * E.rv(0.2) } }); at += 0.012 + E.rand() * 0.03; }
      E.T({ type: 'sawtooth', f: 880, f1: 320, pt: 0.12, a: 0.003, d: 0.13, g: 0.55, am: { rate: 55, depth: 0.8 }, filt: { type: 'bp', f: 1400, q: 3 } });
      E.T({ at: 0.21, f: 720, f1: 1400, pt: 0.07, a: 0.005, d: 0.1, g: 0.2 });
    },
  },
  staticGiggle: {
    cat: 'world', feel: 'fizzy chirps', cap: 'hee-hee (crackle)', gap: 0.3, demo: 'once',
    fn(E) {
      [900, 1120, 950, 1260].forEach((hz, i) => {
        E.T({ at: i * 0.075, f: hz, f1: hz * 1.5, pt: 0.04, a: 0.002, d: 0.055, g: 0.22 });
        E.N({ at: i * 0.075, d: 0.004, g: 0.1, filt: { type: 'hp', f: 3500 } });
      });
    },
  },
  talk: {
    cat: 'voice', feel: 'one voice per friend', cap: '', gap: 0.05, demo: 'talk',
    // Dialogue blips, one per syllable (not speech). o.who: memo | static | tally | quill | ohm | wren.
    fn(E, o) {
      const who = o.who || 'memo';
      if (who === 'memo') {            // warm, round, low: a marimba hum on G - B - D
        const hz = E.pick([196, 247, 294, 247]) * E.rv(0.02);
        E.T({ type: 'triangle', f: hz * 1.03, f1: hz, pt: 0.03, a: 0.006, d: 0.085, g: 0.24, filt: { type: 'lp', f: 1300 } }); E.T({ f: hz * 2, a: 0.006, d: 0.06, g: 0.06 });
      } else if (who === 'static') {   // crackly and jumpy
        const hz = 620 + E.rand() * 380;
        E.T({ type: 'square', f: hz, a: 0.001, d: 0.035, g: 0.42, filt: { type: 'bp', f: 2000, q: 4 } }); E.N({ d: 0.003, g: 0.1, filt: { type: 'hp', f: 4000 } });
      } else if (who === 'tally') {    // quick and bright with an upward flick
        const hz = E.pick([294, 370, 440, 494]) * E.rv(0.02);
        E.T({ type: 'square', f: hz, f1: hz * 1.07, pt: 0.03, a: 0.002, d: 0.05, g: 0.1, filt: { type: 'lp', f: 2400 } }); E.T({ f: hz, a: 0.002, d: 0.05, g: 0.08 });
      } else if (quillLike(who)) {     // soft and breathy
        const hz = E.pick([349, 440, 523, 440]) * E.rv(0.02);
        E.T({ f: hz, a: 0.008, d: 0.075, g: 0.15 }); E.N({ color: 'pink', a: 0.005, d: 0.05, g: 0.25, filt: { type: 'bp', f: 2500, q: 0.8 } });
      } else if (who === 'ohm') {      // calm robot: steady pitch, FM buzz, exact
        const hz = E.pick([220, 220, 262, 220]);
        E.T({ f: hz, a: 0.004, h: 0.03, d: 0.04, g: 0.2, fm: { ratio: 2, index: 1.5, index1: 1.2, d: 0.06 } }); E.T({ at: 0.05, f: hz * 4, a: 0, d: 0.015, g: 0.02 });
      } else {                         // wren: airy, slow, like blowing over a bottle
        const hz = E.pick([349, 392, 440, 392]) * E.rv(0.015);
        E.T({ f: hz, a: 0.015, d: 0.11, g: 0.13 }); E.T({ f: hz * 2, a: 0.015, d: 0.08, g: 0.035 }); E.N({ color: 'pink', a: 0.01, d: 0.06, g: 0.04, filt: { type: 'bp', f: 1800, q: 1 } });
      }
    },
  },
  type: {
    cat: 'ui', feel: 'soft keycap clack', cap: '', gap: 0.025, demo: 'type',
    // Journal typing. o.k: undefined | 'space' | 'enter' (Quill's typewriter bell).
    fn(E, o) {
      const low = o.k === 'space' || o.k === 'enter';
      E.N({ d: 0.009, g: 0.26, filt: { type: 'bp', f: (low ? 950 : 1700) * E.rv(0.2), q: 1.3 } });
      E.T({ f: (low ? 300 : 520) * E.rv(0.1), f1: low ? 220 : 390, pt: 0.015, a: 0, d: 0.02, g: 0.07 });
      if (o.k === 'enter') { E.T({ at: 0.03, f: 1568, a: 0.001, d: 0.3, g: 0.05 }); E.T({ at: 0.03, f: 1568 * 2.76, a: 0.001, d: 0.1, g: 0.012 }); }
    },
  },

  // ===== WORLD PROPS ====================================================================================================
  jackInBox: {
    cat: 'world', feel: 'ratchet … BOING', cap: 'crank-crank… boing!', gap: 0.8, demo: 'once',
    fn(E) {
      let at = 0;
      for (let i = 0; i < 6; i++) { E.N({ at, d: 0.006, g: 0.36, filt: { type: 'bp', f: 2200, q: 1.5 } }); E.T({ at, f: 900 * (1 + i * 0.05), a: 0, d: 0.012, g: 0.08 }); at += 0.09 - i * 0.01; }
      E.T({ at, f: 300, f1: 900, pt: 0.035, a: 0.001, d: 0.07, g: 0.2 });                                              // pop
      E.T({ at, type: 'triangle', f: 190, f1: 560, pt: 0.09, a: 0.003, d: 0.55, g: 0.2, vib: { rate: 24, cents: 140, decay: 0.45 } });  // the spring
      E.T({ at, f: 380, f1: 1120, pt: 0.09, a: 0.003, d: 0.35, g: 0.06, vib: { rate: 24, cents: 140, decay: 0.45 } });
    },
  },
  seesaw: {
    cat: 'world', feel: 'creak … thunk', cap: 'creeeak, thunk', gap: 0.4, demo: 'once',
    fn(E, o) {
      const up = !!o.up;
      E.T({ type: 'sawtooth', f: up ? 250 : 210, f1: up ? 210 : 250, pt: 0.16, a: 0.04, d: 0.16, g: 0.6, vib: { rate: 9, cents: 40 }, filt: { type: 'bp', f: 950, q: 7 } });
      thud(E, 0.2, 0.9);
    },
  },
  duck: {
    cat: 'world', feel: 'rubber squeak', cap: 'squeak!', gap: 0.2, demo: 'once',
    fn(E) {
      const r = E.rv(0.06);
      E.T({ type: 'square', f: 760 * r, f1: 1180 * r, pt: 0.035, f2: 690 * r, pt2: 0.12, a: 0.004, d: 0.17, g: 0.45, filt: { type: 'bp', f: 1400, q: 2.5 } });
      E.T({ type: 'sawtooth', f: 760 * r, f1: 1180 * r, pt: 0.035, f2: 690 * r, pt2: 0.12, a: 0.004, d: 0.15, g: 0.25, filt: { type: 'bp', f: 2800, q: 4 } });
      E.T({ at: 0.21, type: 'square', f: 900 * r, f1: 1250 * r, pt: 0.06, a: 0.01, d: 0.09, g: 0.2, filt: { type: 'bp', f: 1700, q: 3 } });   // the air going back in
    },
  },
  bell: {
    cat: 'world', feel: 'order-up ding', cap: 'ding!', gap: 0.2, demo: 'once',
    fn(E) { E.N({ d: 0.004, g: 0.06, filt: { type: 'hp', f: 3000 } }); E.I.bell(E.dest, E.t, E.sc(4, 1), 1, 0.9); E.rev(0.3); },
  },
  buoyBell: {
    cat: 'world', feel: 'far, round clang', cap: 'clang… the buoy bell', gap: 0.5, demo: 'once',
    fn(E) { E.I.bell(E.dest, E.t, E.sc(0, 1), 2, 1); E.T({ f: f(E, E.sc(0)), a: 0.002, d: 1.2, g: 0.06 }); E.rev(0.5); },
  },
  horn: {
    cat: 'world', feel: 'toy honk', cap: 'HONK!', gap: 0.4, demo: 'once',
    fn(E) {
      for (const hz of [233, 294]) E.T({ type: 'sawtooth', f: hz * 0.94, f1: hz, pt: 0.03, a: 0.012, h: 0.16, d: 0.1, g: 0.11, filt: { type: 'lp', f: 1500, q: 1.5 } });
    },
  },
  wheelSpin: {
    cat: 'world', feel: 'clicky flapper slowing', cap: 'tk-tk-tk… tk', gap: 1, demo: 'once',
    fn(E) {
      let at = 0, gap = 0.04;
      for (let i = 0; i < 16; i++) { E.N({ at, d: 0.006, g: 0.4, filt: { type: 'bp', f: 2000 * E.rv(0.08), q: 1.5 } }); E.T({ at, f: 1200 * E.rv(0.05), a: 0, d: 0.014, g: 0.12 }); at += gap; gap *= 1.17; }
    },
  },
  splash: {
    cat: 'world', feel: 'bubbly sploosh', cap: 'splash!', gap: 0.3, demo: 'once',
    fn(E) {
      E.N({ a: 0.01, d: 0.35, g: 0.2, filt: { type: 'lp', f: 2600, f1: 600, ft: 0.3, q: 0.7 } });
      for (let i = 0; i < 5; i++) { const hz = 300 + E.rand() * 500; E.T({ at: 0.06 + i * 0.05 + E.rand() * 0.03, f: hz, f1: hz * 2.4, pt: 0.035, a: 0.001, d: 0.06, g: 0.09 }); }
    },
  },

  // ===== DRUMS (rhythm games; replaces sfx.drum) ============================================================================
  drumKick: { cat: 'drum', feel: 'box thump', cap: 'boom', fn(E, o) { E.D.kick(E.dest, E.t, o.v || 1); } },
  drumSnare: { cat: 'drum', feel: 'shoebox snare', cap: 'tss', fn(E, o) { E.D.snare(E.dest, E.t, o.v || 1); } },
  drumHat: { cat: 'drum', feel: 'tiny tss', cap: 'ts', fn(E, o) { E.D.hat(E.dest, E.t, (o.v || 1) * 1.6); } },
  drumClap: { cat: 'drum', feel: 'hand clap', cap: 'clap', fn(E, o) { E.D.clap(E.dest, E.t, o.v || 1); } },
  drumBlock: { cat: 'drum', feel: 'wood block', cap: 'tok', fn(E, o) { E.D.rim(E.dest, E.t, o.v || 1); } },

  // ===== THE OLD SOUNDS, for A/B in the lab (web/shared/sfx.js as it is today) ================================================
  oldTick: { cat: 'old', feel: 'OLD: 1250 Hz square beep', cap: '', fn(E) { oldTone(E, 1250, 0.03, 'square', 0.045); } },
  oldBlip: { cat: 'old', feel: 'OLD: 660 Hz triangle', cap: '', fn(E) { oldTone(E, 660, 0.07, 'triangle', 0.14); } },
  oldGood: { cat: 'old', feel: 'OLD: two triangles', cap: '', fn(E) { oldTone(E, 523.25, 0.14, 'triangle', 0.17); oldTone(E, 783.99, 0.24, 'triangle', 0.17, 0.09); } },
  oldMiss: { cat: 'old', feel: 'OLD: two sines', cap: '', fn(E) { oldTone(E, 329.63, 0.16, 'sine', 0.15); oldTone(E, 246.94, 0.26, 'sine', 0.13, 0.11); } },
  oldWin: {
    cat: 'old', feel: 'OLD: triangle arpeggio', cap: '', demo: 'once',
    fn(E) {
      [60, 64, 67, 72, 76].forEach((m, i) => oldTone(E, E.mtof(m), 0.3, 'triangle', 0.16, i * 0.085));
      oldTone(E, E.mtof(84), 0.6, 'sine', 0.1, 0.425);
      E.N({ at: 0.425, a: 0.006, d: 0.5, g: 0.03, filt: { type: 'hp', f: 5000 } });
    },
  },
  oldKick: { cat: 'old', feel: 'OLD: sine 150→42 Hz', cap: '', fn(E) { E.T({ f: 150, f1: 42, pt: 0.22, a: 0.002, d: 0.22, g: 0.5 }); } },
};

function quillLike(who) { return who === 'quill'; }
// web/shared/sfx.js tone(): 8 ms linear attack, exponential decay over the whole length, one bare oscillator.
function oldTone(E, freq, sec, type, gain, delay = 0) { E.T({ at: delay, type, f: freq, a: Math.min(0.008, sec / 2), d: sec, g: gain * 0.8 }); }

/** The ~15 sounds a child hears most, in order (docs §3). */
export const TOP15 = ['press', 'tick', 'step', 'snap', 'good', 'notYet', 'menuMove', 'menuSelect', 'cardOpen', 'cardClose', 'pop', 'place', 'great', 'win', 'hint'];
