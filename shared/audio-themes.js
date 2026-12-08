// MAKEY MAKEY WORLD — shared/audio-themes.js
// The score from docs/design/09-MUSIC-AND-SOUND.md §2, as data the sequencer in shared/audio-engine.js plays.
// Ported from the lab (web/_audio-lab/themes.js); this copy is the one the game and the world load.
// ORIGINAL MUSIC ONLY. Every theme carries the same five-note leitmotif, "Everything Is a Key":
//     mi  sol  la  sol  re'   (OPEN: the circuit has a gap)        scale degrees 3 5 6 5 2'
//     mi  sol  la  sol  do'   (CLOSED: the circuit is complete)    scale degrees 3 5 6 5 1'
// rhythm: short short short short LONG  ("Ma-key Ma-key WORLD").
//
// Notation
//   mel bars   'E5:2 G5:2 -:4 D6~:8'   note:steps   - = rest   ~ = soft   ! = accent     (a bar must add up to `steps`)
//   arp pat    "0 . 2 . 1' . * ."      chord-tone index   ' = octave up   * = strum the chord   . = rest   (one token per step)
//   bass pat   'r . . f . . o .'       r root  f fifth  o octave  u fifth below
//   drum hits  'x...o...X...'          x hit  o ghost  X accent
// Layers: 0 bed · 1 pulse · 2 groove · 3 tune · 4 sparkle.   `rich` = district progress (0..1) a track waits for.

// Note helpers live here (not in the engine) so the engine can import this data without an import cycle.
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

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MIXO = [0, 2, 4, 5, 7, 9, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const PENTA = [0, 2, 4, 7, 9], MPENTA = [0, 3, 5, 7, 10];
const key = (root, scale, penta = PENTA) => ({ root: n2m(root), scale, penta });

export const THEMES = {
  // ---------------------------------------------------------------------------------------------------------------
  title: {
    id: 'title', name: 'Everything Is a Key', place: 'Title screen', mood: 'bright, welcoming, a tiny parade',
    bpm: 100, steps: 16, bars: 16, swing: 0.08, key: key('C4', MAJOR),
    chords: {
      C: ch('C3', 'C4 E4 G4 C5'), Am7: ch('A2', 'C4 E4 G4 A4'), F: ch('F2', 'C4 F4 A4 C5'), G: ch('G2', 'B3 D4 G4 B4'),
      Dm7: ch('D3', 'C4 D4 F4 A4'), 'C/E': ch('E3', 'C4 E4 G4 C5'),
    },
    prog: ['C', 'Am7', 'F', 'G', 'C', 'Am7', 'F G', 'C', 'F', 'C/E', 'Dm7', 'G', 'C', 'Am7', 'F G', 'C'],
    tracks: [
      { name: 'felt pad', kind: 'pad', layer: 0, inst: 'pad', gain: 0.22, lp: 1500, send: 0.3 },
      { name: 'rubber bass', kind: 'bass', layer: 0, inst: 'bass', gain: 0.58, pat: ['r . . . . . r . f . . . r . . .', 'r . . . . . r . f . . . f . r .'] },
      { name: 'uke arpeggio', kind: 'arp', layer: 1, inst: 'pluck', gain: 0.7, pan: -0.3, send: 0.15, len: 2, pat: '0 . 2 . 1 . 3 . 0 . 2 . 1 . 3 .' },
      { name: 'shaker', kind: 'drum', layer: 1, gain: 1.0, pan: 0.3, hits: { shaker: 'o.x.o.x.o.x.o.x.' } },
      { name: 'box kit', kind: 'drum', layer: 2, gain: 0.78, hits: { kick: ['x.......x.....o.', 'x.......x.x.....'], rim: '....x.......x...' } },
      { name: 'lead (uke)', kind: 'mel', layer: 3, inst: 'pluck', gain: 1.0, pan: 0.1, send: 0.25, echo: 0.12, passes: [1, 1, 0],
        bars: [
          'E5:2 G5:2 A5:2 G5:2 D6:6 -:2', '-:4 C6:2 A5:2 G5:4 E5:4', 'E5:2 G5:2 A5:2 G5:2 C6:6 -:2', '-:4 B5:2 A5:2 G5:4 D5:4',
          'E5:2 G5:2 A5:2 G5:2 D6:4 E6:4', 'D6:2 C6:2 A5:4 G5:4 -:4', 'A5:2 A5:2 C6:4 B5:2 B5:2 D6:4', 'C6:8 -:8',
          'A5:4 C6:2 A5:2 F5:4 -:4', 'G5:4 C6:2 G5:2 E5:4 -:4', 'F5:4 A5:2 F5:2 D5:4 F5:2 A5:2', 'G5:6 B5:2 D6:6 -:2',
          'E5:2 G5:2 A5:2 G5:2 D6:6 -:2', '-:4 C6:2 A5:2 G5:4 E5:4', 'E5:2 G5:2 A5:2 G5:2 C6:2 D6:2 E6:4', 'C6:10 -:6',
        ] },
      { name: 'lead double (glock)', kind: 'mel', layer: 3, low: false, inst: 'glock', gain: 0.5, pan: 0.2, send: 0.4, passes: [1, 1, 0],
        bars: [
          'E5:2 G5:2 A5:2 G5:2 D6:6 -:2', '-:16', 'E5:2 G5:2 A5:2 G5:2 C6:6 -:2', '-:16',
          'E5:2 G5:2 A5:2 G5:2 D6:4 E6:4', '-:16', '-:16', 'C6:8 -:8',
          '-:16', '-:16', '-:16', '-:8 D6:6 -:2',
          'E5:2 G5:2 A5:2 G5:2 D6:6 -:2', '-:16', 'E5:2 G5:2 A5:2 G5:2 C6:2 D6:2 E6:4', 'C6:10 -:6',
        ] },
      { name: 'sparkle', kind: 'arp', layer: 4, inst: 'glock', gain: 0.45, pan: -0.2, send: 0.45, echo: 0.3, len: 3, pat: "3' . . . . . 2' . . . . . 1' . . ." },
    ],
  },

  // ---------------------------------------------------------------------------------------------------------------
  lot: {
    id: 'lot', name: 'Order Up', place: "The Lot — Memo's taco truck (onboarding)", mood: 'warm, sunny, unhurried; a friendly lilt',
    bpm: 92, steps: 16, bars: 16, swing: 0, key: key('G3', MAJOR),
    chords: {
      G6: ch('G2', 'D4 E4 G4 B4'), Em7: ch('E3', 'D4 E4 G4 B4'), Cmaj7: ch('C3', 'C4 E4 G4 B4'), D7: ch('D3', 'C4 D4 F#4 A4'),
      Am7: ch('A2', 'C4 E4 G4 A4'), C: ch('C3', 'C4 E4 G4 C5'), D: ch('D3', 'D4 F#4 A4 D5'), G: ch('G2', 'D4 G4 B4 D5'),
    },
    prog: ['G6', 'Em7', 'Cmaj7', 'D7', 'G6', 'Em7', 'Cmaj7', 'D7', 'Em7', 'Cmaj7', 'Am7', 'D7', 'G6', 'Em7', 'C D', 'G'],
    tracks: [
      { name: 'felt pad', kind: 'pad', layer: 0, inst: 'pad', gain: 0.20, lp: 1400, send: 0.3 },
      { name: 'rubber bass', kind: 'bass', layer: 0, inst: 'bass', gain: 0.58, pat: 'r . . . . . f . . . o . . . f .' },
      { name: 'nylon arpeggio', kind: 'arp', layer: 1, inst: 'pluck', gain: 0.75, pan: -0.3, send: 0.15, len: 3, pat: '0 . . 2 . . 1 . 3 . . 2 . . 1 .' },
      { name: 'shaker', kind: 'drum', layer: 1, gain: 1.0, pan: 0.35, hits: { shaker: 'X.oxX.oxX.oxX.ox' } },
      { name: 'box kit', kind: 'drum', layer: 2, gain: 0.78, rich: 0.2, hits: { kick: 'x.....o.x.....o.', block: ['....x.......x.x.', '....x.......x...'], guiro: ['..............x.', '................'] } },
      { name: 'lead (marimba)', kind: 'mel', layer: 3, inst: 'mallet', gain: 1.1, pan: 0.1, send: 0.3, passes: [1, 1, 0],
        bars: [
          'B4:2 D5:2 E5:2 D5:2 A5:6 -:2', '-:2 G5:2 E5:2 D5:2 E5:4 B4:4', 'B4:2 D5:2 E5:2 D5:2 G5:6 -:2', '-:2 F#5:2 E5:2 D5:2 A4:4 D5:4',
          'B4:2 D5:2 E5:2 D5:2 A5:4 B5:4', 'A5:2 G5:2 E5:4 D5:4 -:4', 'E5:3 E5:3 G5:2 E5:3 D5:3 C5:2', 'D5:3 D5:3 F#5:2 A5:4 -:4',
          '-:4 G5:2 B5:2 A5:4 G5:4', '-:4 E5:2 G5:2 E5:4 C5:4', '-:4 C5:2 E5:2 D5:4 C5:4', 'D5:3 E5:3 F#5:2 A5:6 -:2',
          'B4:2 D5:2 E5:2 D5:2 A5:6 -:2', '-:2 G5:2 E5:2 D5:2 E5:4 B4:4', 'C5:2 E5:2 G5:4 A5:2 F#5:2 D5:4', 'B4:2 D5:2 E5:2 D5:2 G5:8',
        ] },
      { name: 'sparkle', kind: 'arp', layer: 4, inst: 'glock', gain: 0.45, pan: 0.25, send: 0.45, echo: 0.3, rich: 0.6, len: 3, pat: ". . . . . . 3' . . . . . 2' . . ." },
    ],
  },

  // ---------------------------------------------------------------------------------------------------------------
  junction: {
    id: 'junction', name: 'The Great Loop', place: 'The Junction (hub)', mood: 'open, floating, a question waiting for its answer',
    bpm: 80, steps: 16, bars: 16, swing: 0, delaySteps: 3, key: key('C4', LYDIAN),
    chords: {
      Cmaj9: ch('C3', 'E4 G4 B4 D5'), 'D/C': ch('C3', 'D4 F#4 A4 D5'), Am9: ch('A2', 'C4 E4 G4 B4'), Bm7: ch('B2', 'D4 F#4 A4 B4'),
      Em7: ch('E3', 'D4 E4 G4 B4'), Cmaj7: ch('C3', 'C4 E4 G4 B4'), D: ch('D3', 'D4 F#4 A4 D5'),
    },
    prog: ['Cmaj9', 'D/C', 'Cmaj9', 'D/C', 'Am9', 'Bm7', 'Cmaj9', 'D/C', 'Em7', 'Bm7', 'Cmaj7', 'D', 'Em7', 'Bm7', 'Cmaj7', 'D/C'],
    tracks: [
      { name: 'felt pad', kind: 'pad', layer: 0, inst: 'pad', gain: 0.26, lp: 1500, send: 0.4 },
      { name: 'rubber bass', kind: 'bass', layer: 0, inst: 'bass', gain: 0.50, len: 10, pat: 'r . . . . . . . . . . . . . r .' },
      { name: 'kalimba loop', kind: 'arp', layer: 1, inst: 'kalimba', gain: 0.6, pan: -0.25, send: 0.25, echo: 0.3, len: 2, pat: ['0 . 1 . 2 . 3 . 2 . 1 . 2 . 3 .', '0 . 1 . 2 . 3 . 2 . 1 . 3 . 2 .'] },
      { name: 'heartbeat', kind: 'drum', layer: 2, gain: 0.7, rich: 0.2, hits: { kick: 'x..o............', shaker: '....o.......o...', tick: '..........x.....' } },
      { name: 'lead (glock)', kind: 'mel', layer: 3, inst: 'glock', gain: 1.1, pan: 0.15, send: 0.5, echo: 0.2, passes: [1, 0],
        bars: [
          'E5:4 G5:4 A5:4 G5:4', 'D6:12 -:4', '-:8 B5:4 G5:4', 'A5:8 F#5:8',
          'E5:4 G5:4 A5:4 G5:4', 'D6:8 B5:4 A5:4', 'G5:12 -:4', '-:8 F#5:4 A5:4',
          'B5:8 G5:4 E5:4', 'F#5:8 D5:4 F#5:4', 'E5:4 G5:4 B5:8', 'A5:12 -:4',
          'B5:8 G5:4 E5:4', 'F#5:4 A5:4 D6:8', 'E5:4 G5:4 A5:4 G5:4', 'D6:12 -:4',
        ] },
      { name: 'sparks (high kalimba)', kind: 'arp', layer: 4, inst: 'kalimba', gain: 0.42, pan: 0.3, send: 0.45, echo: 0.45, rich: 0.6, len: 2, pat: [". . . . . . . . 3' . 2' . . . . .", ". . . . 1' . . . . . . . 3' . . ."] },
    ],
  },

  // ---------------------------------------------------------------------------------------------------------------
  anglepark: {
    id: 'anglepark', name: 'Kickflip Count', place: 'Angle Park (math)', mood: 'bouncy, sporty, counted in threes and twos',
    bpm: 108, steps: 16, bars: 16, swing: 0.14, key: key('D4', MIXO),
    chords: { D7: ch('D3', 'F#4 A4 C5 D5'), C: ch('C3', 'E4 G4 C5 E5'), G: ch('G2', 'D4 G4 B4 D5'), Am7: ch('A2', 'C4 E4 G4 A4') },
    prog: ['D7', 'D7', 'C', 'G', 'D7', 'D7', 'C G', 'D7', 'G', 'G', 'D7', 'D7', 'C', 'C', 'Am7', 'D7'],
    tracks: [
      { name: 'felt pad', kind: 'pad', layer: 0, inst: 'pad', gain: 0.15, lp: 1300, send: 0.2 },
      { name: 'rubber bass', kind: 'bass', layer: 0, inst: 'bass', gain: 0.62, len: 3, pat: ['r . . r . . o . . . r . . f . .', 'r . . r . . o . . . r . f . u .'] },
      { name: 'marimba stabs', kind: 'arp', layer: 1, inst: 'mallet', gain: 0.45, pan: -0.3, send: 0.2, len: 2, pat: ['. . * . . . . * . . * . . . . .', '. . * . . . . * . . . . * . . .'] },
      { name: 'hat', kind: 'drum', layer: 1, gain: 1.2, pan: 0.3, hits: { hat: 'x.x.x.x.x.x.x.xo' } },
      { name: 'box kit', kind: 'drum', layer: 2, gain: 0.75, rich: 0.2, hits: { kick: ['x......x..x.....', 'x......x..x...o.'], snap: '....x.......x...', block: ['................', '..............x.'] } },
      { name: 'lead (toy piano)', kind: 'mel', layer: 3, inst: 'toypiano', gain: 0.95, pan: 0.1, send: 0.25, echo: 0.1, passes: [1, 1, 0],
        bars: [
          'F#5:2 A5:2 B5:2 A5:2 E6:4 -:4', '-:2 D6:2 B5:2 A5:2 F#5:3 A5:3 -:2', 'E5:2 G5:2 A5:2 G5:2 C6:4 -:4', '-:2 B5:2 A5:2 G5:2 D5:3 G5:3 -:2',
          'F#5:2 A5:2 B5:2 A5:2 E6:3 F#6:3 -:2', 'E6:2 D6:2 B5:2 A5:2 B5:4 -:4', 'C6:3 C6:3 G5:2 B5:3 B5:3 D6:2', 'D6:6 A5:2 D5:4 -:4',
          '-:4 B5:2 D6:2 -:4 B5:2 G5:2', '-:4 B5:2 D6:2 E6:4 D6:4', '-:4 A5:2 D6:2 -:4 A5:2 F#5:2', '-:4 A5:2 B5:2 A5:4 F#5:4',
          '-:4 G5:2 C6:2 -:4 G5:2 E5:2', 'E5:2 G5:2 A5:2 G5:2 C6:4 D6:4', 'E6:3 D6:3 C6:2 A5:3 G5:3 E5:2', 'F#5:2 A5:2 B5:2 A5:2 D6:8',
        ] },
      { name: 'sparkle', kind: 'arp', layer: 4, inst: 'glock', gain: 0.42, pan: -0.2, send: 0.4, echo: 0.3, rich: 0.6, len: 2, pat: ". . . . 3' . . . . . . . 2' . 1' ." },
    ],
  },

  // ---------------------------------------------------------------------------------------------------------------
  storyharbor: {
    id: 'storyharbor', name: 'Radio Boat Lullaby', place: 'Story Harbor (ELA)', mood: 'gentle sea-sway in 6/8; a story being told softly',
    bpm: 60, stepsPerBeat: 6, steps: 12, bars: 16, swing: 0, delaySteps: 4, key: key('F4', MAJOR),
    chords: {
      F: ch('F2', 'C4 F4 A4 C5'), Dm7: ch('D3', 'C4 D4 F4 A4'), Bbmaj7: ch('Bb2', 'D4 F4 A4 Bb4'), C: ch('C3', 'C4 E4 G4 C5'),
      Gm7: ch('G2', 'D4 F4 G4 Bb4'), 'F/A': ch('A2', 'C4 F4 A4 C5'), Bb: ch('Bb2', 'D4 F4 Bb4 D5'), C7: ch('C3', 'E4 G4 Bb4 C5'),
    },
    prog: ['F', 'Dm7', 'Bbmaj7', 'C', 'F', 'Dm7', 'Bbmaj7 C', 'F', 'Bb', 'F/A', 'Gm7', 'C', 'Bb', 'F/A', 'Gm7 C7', 'F'],
    tracks: [
      { name: 'felt pad', kind: 'pad', layer: 0, inst: 'pad', gain: 0.22, lp: 1400, send: 0.4 },
      { name: 'rubber bass', kind: 'bass', layer: 0, inst: 'bass', gain: 0.56, len: 5, pat: 'r . . . . . f . . . . .' },
      { name: 'kalimba arpeggio', kind: 'arp', layer: 1, inst: 'kalimba', gain: 0.55, pan: -0.25, send: 0.3, echo: 0.2, len: 2, pat: '0 . 1 . 2 . 3 . 2 . 1 .' },
      { name: 'the sea', kind: 'drum', layer: 1, gain: 0.8, hits: { wave: 'x...........' } },
      { name: 'deck brush', kind: 'drum', layer: 2, gain: 0.85, rich: 0.2, hits: { brush: '......x.....', shaker: 'x.o.o.x.o.o.', kick: ['x...........', 'x.........o.'] } },
      { name: 'lead (melodica)', kind: 'mel', layer: 3, inst: 'reed', gain: 1.15, lp: 3200, pan: 0.1, send: 0.35, passes: [1, 0, 1],
        bars: [
          'A4:2 C5:2 D5:2 C5:2 G5:4', 'F5:6 D5:4 C5:2', 'A4:2 C5:2 D5:2 C5:2 F5:4', 'E5:6 C5:4 -:2',
          'A4:2 C5:2 D5:2 C5:2 G5:4', 'A5:6 F5:4 D5:2', 'D5:2 F5:2 A5:2 G5:4 E5:2', 'F5:10 -:2',
          'D5:4 F5:2 Bb5:6', 'C5:4 F5:2 A5:6', 'Bb4:4 D5:2 G5:4 F5:2', 'E5:6 G5:6',
          'D5:4 F5:2 Bb5:4 A5:2', 'G5:2 F5:2 C5:2 A4:6', 'A4:2 C5:2 D5:2 C5:2 E5:4', 'F5:10 -:2',
        ] },
      { name: 'music box', kind: 'mel', layer: 3, inst: 'glock', gain: 0.6, pan: 0.25, send: 0.5, echo: 0.2, passes: [0, 1, 0],
        bars: [
          'A5:2 C6:2 D6:2 C6:2 G6:4', '-:12', 'A5:2 C6:2 D6:2 C6:2 F6:4', '-:12', 'A5:2 C6:2 D6:2 C6:2 G6:4', '-:12', 'D6:2 F6:2 A6:2 G6:4 E6:2', 'F6:10 -:2',
          'D6:4 F6:2 Bb6:6', '-:12', 'Bb5:4 D6:2 G6:4 F6:2', '-:12', 'D6:4 F6:2 Bb6:4 A6:2', '-:12', 'A5:2 C6:2 D6:2 C6:2 E6:4', 'F6:10 -:2',
        ] },
      { name: 'buoy bell', kind: 'mel', layer: 4, inst: 'bell', gain: 0.5, pan: -0.4, send: 0.6, rich: 0.6, bars: ['C6:12', '-:12', '-:12', '-:12', 'F5:12', '-:12', '-:12', '-:12'] },
    ],
  },

  // ---------------------------------------------------------------------------------------------------------------
  sparkworks: {
    id: 'sparkworks', name: 'Let Us Find Out', place: 'Spark Works (science)', mood: 'curious, bubbly, a machine thinking; everything tested twice',
    bpm: 100, steps: 16, bars: 16, swing: 0, delaySteps: 3, key: key('A3', DORIAN, MPENTA),
    chords: {
      Am7: ch('A2', 'C4 E4 G4 A4'), D: ch('D3', 'D4 F#4 A4 D5'), Cmaj7: ch('C3', 'C4 E4 G4 B4'), G: ch('G2', 'D4 G4 B4 D5'), Em7: ch('E3', 'D4 E4 G4 B4'),
    },
    prog: ['Am7', 'D', 'Am7', 'D', 'Cmaj7', 'G', 'Am7 Em7', 'Am7', 'Cmaj7', 'D', 'Em7', 'Em7', 'Cmaj7', 'D', 'Am7', 'Am7'],
    tracks: [
      { name: 'felt pad', kind: 'pad', layer: 0, inst: 'pad', gain: 0.19, lp: 1400, send: 0.3 },
      { name: 'pulse bass', kind: 'bass', layer: 0, inst: 'bass', gain: 0.48, len: 2, pat: 'r . . . r . . . r . . . r . o .' },
      { name: 'blip arpeggio', kind: 'arp', layer: 1, inst: 'blip', gain: 0.95, lp: 3200, pan: -0.3, send: 0.2, echo: 0.45, len: 2, pat: '0 . 2 . 1 . 3 . 0 . 2 . 1 . 3 .' },
      { name: 'relay ticks', kind: 'drum', layer: 1, gain: 1.5, pan: 0.35, hits: { tick: '..x...x...x...x.', hat: '....o.......o...' } },
      { name: 'box kit', kind: 'drum', layer: 2, gain: 0.75, rich: 0.2, hits: { kick: ['x.......x..x....', 'x.......x.......'], snap: '....x.......x...' } },
      { name: 'lead (toy electric piano + echo)', kind: 'mel', layer: 3, inst: 'epiano', gain: 0.95, pan: 0.1, send: 0.3, echo: 0.3, passes: [1, 1, 0],
        bars: [
          'C5:2 E5:2 F#5:2 E5:2 B5:6 -:2', '-:4 A5:2 F#5:2 E5:2 D5:2 E5:4', 'C5:2 E5:2 F#5:2 E5:2 A5:6 -:2', '-:4 F#5:2 E5:2 D5:4 A4:4',
          'E5:2 G5:2 B5:4 G5:2 E5:2 -:4', 'D5:2 G5:2 B5:4 A5:2 G5:2 -:4', 'C5:2 E5:2 A5:4 B5:2 G5:2 E5:4', 'E5:2 F#5:2 A5:8 -:4',
          'G5:2 E5:2 C5:4 G5~:2 E5~:2 C5~:4', 'F#5:2 D5:2 A4:4 F#5~:2 D5~:2 A4~:4', 'G5:2 B5:2 E5:4 G5~:2 B5~:2 E5~:4', 'D5:2 E5:2 G5:4 B5:8',
          'G5:2 E5:2 C5:4 G5~:2 E5~:2 C5~:4', 'A5:2 F#5:2 D5:4 A5~:2 F#5~:2 D5~:4', 'C5:2 E5:2 F#5:2 E5:2 B5:4 -:4', 'C5:2 E5:2 F#5:2 E5:2 A5:8',
        ] },
      { name: 'lead double (glock)', kind: 'mel', layer: 3, low: false, inst: 'glock', gain: 0.4, pan: 0.2, send: 0.4, passes: [1, 1, 0],
        bars: [
          'C5:2 E5:2 F#5:2 E5:2 B5:6 -:2', '-:16', 'C5:2 E5:2 F#5:2 E5:2 A5:6 -:2', '-:16', '-:16', '-:16', '-:16', '-:4 A5:8 -:4',
          '-:16', '-:16', '-:16', '-:8 B5:8', '-:16', '-:16', 'C5:2 E5:2 F#5:2 E5:2 B5:4 -:4', 'C5:2 E5:2 F#5:2 E5:2 A5:8',
        ] },
      { name: 'sparkle', kind: 'arp', layer: 4, inst: 'glock', gain: 0.4, pan: 0.25, send: 0.45, echo: 0.35, rich: 0.6, len: 2, pat: [". . . . . . . . . . 3' . 2' . . .", ". . 1' . . . . . . . . . 3' . . ."] },
    ],
  },

  // ===== FOCUS BEDS (inside a lesson game): no real melody, steady, built from the district's own colours =========
  'focus-start': {
    id: 'focus-start', readingGain: 0.78, name: 'Truck Stop Training', place: 'Focus bed — onboarding (start-01…06)', mood: 'calm, patient; Memo humming while he works',
    bpm: 88, steps: 16, bars: 8, swing: 0, key: key('G3', MAJOR),
    chords: { G6: ch('G2', 'D4 E4 G4 B4'), Em7: ch('E3', 'D4 E4 G4 B4'), Cmaj7: ch('C3', 'C4 E4 G4 B4'), D7: ch('D3', 'C4 D4 F#4 A4') },
    prog: ['G6', 'G6', 'Em7', 'Em7', 'Cmaj7', 'Cmaj7', 'D7', 'D7'],
    tracks: [
      { name: 'felt pad', kind: 'pad', layer: 0, inst: 'pad', gain: 0.22, lp: 1300, send: 0.3 },
      { name: 'rubber bass', kind: 'bass', layer: 0, inst: 'bass', gain: 0.48, len: 6, pat: 'r . . . . . . . . . f . . . . .' },
      { name: 'nylon arpeggio', kind: 'arp', layer: 1, inst: 'pluck', gain: 0.65, pan: -0.25, send: 0.15, len: 3, pat: '0 . . 2 . . 1 . 3 . . 2 . . 1 .' },
      { name: 'shaker', kind: 'drum', layer: 2, gain: 0.9, pan: 0.3, hits: { shaker: '..x...x...x...x.', kick: 'x.......o.......' } },
      { name: 'motif crumbs (marimba)', kind: 'mel', layer: 3, inst: 'mallet', gain: 0.6, send: 0.3,
        bars: ['-:16', '-:8 B4~:2 D5~:2 E5~:2 D5~:2', 'A5~:6 -:10', '-:16', '-:16', '-:8 B4~:2 D5~:2 E5~:2 D5~:2', 'G5~:6 -:10', '-:16'] },
      // LOW tier only (low: 'only'): the level-4 and level-5 steps (audio-engine.js STATES game3b / game3c; both at game4).
      { name: 'lift: answers (kalimba)', kind: 'mel', layer: 5, low: 'only', inst: 'kalimba', gain: 0.5, pan: 0.3, send: 0.3,
        bars: ['-:16', '-:16', '-:16', 'E6~:4 D6~:4 B5~:8', '-:16', '-:16', '-:16', 'D6~:4 B5~:4 G5~:8'] },
      { name: 'lift: claps', kind: 'drum', layer: 6, low: 'only', gain: 0.55, pan: -0.2, hits: { clap: '....x.......x...' } },
    ],
  },
  'focus-math': {
    id: 'focus-math', readingGain: 0.78, name: 'Count It Out', place: 'Focus bed — math games', mood: 'steady, springy, counted 3 + 3 + 2',
    bpm: 104, steps: 16, bars: 8, swing: 0.1, key: key('D4', MIXO),
    chords: { D7: ch('D3', 'F#4 A4 C5 D5'), C: ch('C3', 'E4 G4 C5 E5'), G: ch('G2', 'D4 G4 B4 D5') },
    prog: ['D7', 'D7', 'C', 'G', 'D7', 'D7', 'C', 'G'],
    tracks: [
      { name: 'felt pad', kind: 'pad', layer: 0, inst: 'pad', gain: 0.16, lp: 1200, send: 0.2 },
      { name: 'rubber bass', kind: 'bass', layer: 0, inst: 'bass', gain: 0.56, len: 3, pat: 'r . . r . . o . . . . . . . . .' },
      { name: 'marimba count', kind: 'arp', layer: 1, inst: 'mallet', gain: 0.5, pan: -0.25, send: 0.2, len: 2, pat: '0 . . 1 . . 2 . 0 . . 1 . . 2 .' },
      { name: 'box kit', kind: 'drum', layer: 2, gain: 0.7, hits: { kick: 'x.......x.......', block: '....x.......x...', hat: '..o...o...o...o.' } },
      { name: 'motif crumbs (toy piano)', kind: 'mel', layer: 3, inst: 'toypiano', gain: 0.55, send: 0.3, echo: 0.2,
        bars: ['-:16', '-:16', '-:16', '-:8 F#5~:2 A5~:2 B5~:2 A5~:2', 'E6~:6 -:10', '-:16', '-:16', '-:8 F#5~:2 A5~:2 B5~:2 A5~:2'] },
      // LOW tier only (low: 'only'): the level-4 and level-5 steps (audio-engine.js STATES game3b / game3c; both at game4).
      { name: 'lift: answers (kalimba)', kind: 'mel', layer: 5, low: 'only', inst: 'kalimba', gain: 0.5, pan: 0.3, send: 0.3,
        bars: ['-:16', 'A5~:4 D6~:4 C6~:8', '-:16', '-:16', '-:16', 'A5~:4 F#5~:4 D5~:8', '-:16', '-:16'] },
      { name: 'lift: shaker', kind: 'drum', layer: 6, low: 'only', gain: 0.8, pan: -0.25, hits: { shaker: 'x.o.x.o.x.o.x.o.' } },
    ],
  },
  'focus-ela': {
    id: 'focus-ela', readingGain: 0.78, name: 'Ink and Tide', place: 'Focus bed — ELA games', mood: 'hushed, flowing; room to read and think',
    bpm: 54, stepsPerBeat: 6, steps: 12, bars: 8, swing: 0, delaySteps: 4, key: key('F4', MAJOR),
    chords: { F: ch('F2', 'C4 F4 A4 C5'), Dm7: ch('D3', 'C4 D4 F4 A4'), Bbmaj7: ch('Bb2', 'D4 F4 A4 Bb4'), C: ch('C3', 'C4 E4 G4 C5'), Gm7: ch('G2', 'D4 F4 G4 Bb4') },
    prog: ['F', 'Dm7', 'Bbmaj7', 'C', 'F', 'Dm7', 'Gm7', 'C'],
    tracks: [
      { name: 'felt pad', kind: 'pad', layer: 0, inst: 'pad', gain: 0.22, lp: 1300, send: 0.4 },
      { name: 'rubber bass', kind: 'bass', layer: 0, inst: 'bass', gain: 0.44, len: 6, pat: 'r . . . . . . . . . . .' },
      { name: 'kalimba arpeggio', kind: 'arp', layer: 1, inst: 'kalimba', gain: 0.5, pan: -0.25, send: 0.3, echo: 0.2, len: 2, pat: '0 . 1 . 2 . 3 . 2 . 1 .' },
      { name: 'the sea + brush', kind: 'drum', layer: 2, gain: 1.0, hits: { wave: 'x...........', brush: '......o.....' } },
      { name: 'motif crumbs (music box)', kind: 'mel', layer: 3, inst: 'glock', gain: 0.55, send: 0.5, echo: 0.2,
        bars: ['-:12', '-:12', '-:12', '-:4 A4~:2 C5~:2 D5~:2 C5~:2', 'G5~:6 -:6', '-:12', '-:12', '-:4 A4~:2 C5~:2 D5~:2 C5~:2'] },
      // LOW tier only (low: 'only'): the level-4 and level-5 steps (audio-engine.js STATES game3b / game3c; both at game4).
      { name: 'lift: answers (kalimba)', kind: 'mel', layer: 5, low: 'only', inst: 'kalimba', gain: 0.45, pan: 0.3, send: 0.4,
        bars: ['-:12', 'C6~:6 A5~:6', '-:12', '-:12', '-:12', 'F5~:6 C6~:6', '-:12', '-:12'] },
      { name: 'lift: shaker', kind: 'drum', layer: 6, low: 'only', gain: 0.7, pan: -0.25, hits: { shaker: 'x.o.o.x.o.o.' } },
    ],
  },
  'focus-sci': {
    id: 'focus-sci', readingGain: 0.78, name: 'Test Bench', place: 'Focus bed — science games', mood: 'patient, ticking, a lab at work',
    bpm: 96, steps: 16, bars: 8, swing: 0, delaySteps: 3, key: key('A3', DORIAN, MPENTA),
    chords: { Am7: ch('A2', 'C4 E4 G4 A4'), D: ch('D3', 'D4 F#4 A4 D5'), Cmaj7: ch('C3', 'C4 E4 G4 B4') },
    prog: ['Am7', 'Am7', 'D', 'D', 'Am7', 'Am7', 'Cmaj7', 'D'],
    tracks: [
      { name: 'felt pad', kind: 'pad', layer: 0, inst: 'pad', gain: 0.19, lp: 1300, send: 0.3 },
      { name: 'pulse bass', kind: 'bass', layer: 0, inst: 'bass', gain: 0.44, len: 2, pat: 'r . . . . . . . r . . . . . . .' },
      { name: 'blip arpeggio', kind: 'arp', layer: 1, inst: 'blip', gain: 0.95, lp: 2600, pan: -0.3, send: 0.2, echo: 0.45, len: 2, pat: '0 . . . 2 . . . 1 . . . 3 . . .' },
      { name: 'relay + box', kind: 'drum', layer: 2, gain: 0.75, hits: { tick: '..x...x...x...x.', kick: 'x.......x.......', snap: '............o...' } },
      { name: 'motif crumbs (kalimba)', kind: 'mel', layer: 3, inst: 'kalimba', gain: 0.6, send: 0.3, echo: 0.35,
        bars: ['-:16', '-:16', '-:16', '-:8 C5~:2 E5~:2 F#5~:2 E5~:2', 'B5~:6 -:10', '-:16', '-:16', '-:8 C5~:2 E5~:2 F#5~:2 E5~:2'] },
      // LOW tier only (low: 'only'): the level-4 and level-5 steps (audio-engine.js STATES game3b / game3c; both at game4).
      { name: 'lift: answers (kalimba)', kind: 'mel', layer: 5, low: 'only', inst: 'kalimba', gain: 0.5, pan: 0.3, send: 0.3,
        bars: ['-:16', 'E6~:4 C6~:4 A5~:8', '-:16', '-:16', '-:16', 'F#6~:4 E6~:4 D6~:8', '-:16', '-:16'] },
      { name: 'lift: shaker', kind: 'drum', layer: 6, low: 'only', gain: 0.8, pan: -0.25, hits: { shaker: 'x.o.x.o.x.o.x.o.' } },
    ],
  },
};

// ===== STINGERS: short tunes for moments. Written in scale degrees, so they play in whatever key is loaded. =======
// fn(E) schedules notes from E.t and returns its length in seconds. `down` = its downbeat (the landing chord), seconds
// after the start: the bloom fades in from there and the kit's star ticks wait for it.  E.sc(n, oct): 0 = do … 7 = do'.
const strum = (E, at, notes, v, inst = 'pluck', gap = 0.014) => notes.forEach((m, i) => E.I[inst](E.dest, E.t + at + i * gap, m, 0.8, v));
export const STINGERS = {
  lessonStart: {
    id: 'lessonStart', cap: 'music: here we go!', name: 'Plug In', when: 'a lesson or game begins', len: 1.4, down: 0.3,
    // clip snap + mi sol la … re' (OPEN: here is the gap, go close it)
    fn(E) {
      E.D.snap(E.dest, E.t, 0.8);
      [2, 4, 5].forEach((d, i) => { E.I.mallet(E.dest, E.t + i * 0.1, E.sc(d, 1), 0.2, 0.8); });
      E.I.mallet(E.dest, E.t + 0.3, E.sc(8, 1), 0.6, 0.95); E.I.glock(E.dest, E.t + 0.3, E.sc(8, 1), 0.8, 0.6);
      E.I.bass(E.dest, E.t + 0.3, E.sc(0, -1), 0.5, 0.8);
      strum(E, 0.3, [E.sc(0), E.sc(4), E.sc(8)], 0.45);
      return 1.4;
    },
  },
  levelClear: {
    id: 'levelClear', cap: 'music: ta-da, level cleared!', name: 'Circuit Closed', when: 'a level / round is cleared', len: 1.7, down: 0.38,
    // mi sol la sol DO' (CLOSED) + chord
    fn(E) {
      const s = 0.095;
      E.D.kick(E.dest, E.t, 0.8);
      [2, 4, 5, 4, 7].forEach((d, i) => { E.I.toypiano(E.dest, E.t + i * s, E.sc(d, 1), 0.3, i === 4 ? 1 : 0.8); E.I.mallet(E.dest, E.t + i * s, E.sc(d), 0.3, 0.5); });
      E.D.kick(E.dest, E.t + 4 * s, 0.9); E.D.snap(E.dest, E.t + 4 * s, 0.6);
      E.I.bass(E.dest, E.t + 4 * s, E.sc(0, -1), 0.8, 0.9);
      strum(E, 4 * s, [E.sc(0), E.sc(2), E.sc(4), E.sc(7)], 0.6);
      E.I.glock(E.dest, E.t + 4 * s + 0.1, E.sc(9, 1), 0.8, 0.4); E.I.glock(E.dest, E.t + 4 * s + 0.2, E.sc(11, 1), 0.8, 0.3);
      return 1.7;
    },
  },
  starEarned: {
    id: 'starEarned', cap: 'ting! a star', name: 'Ting', when: 'a star lands on the card', len: 1.0, down: 0.09,
    fn(E) {
      E.I.glock(E.dest, E.t, E.sc(4, 1), 0.5, 1.4); E.I.glock(E.dest, E.t + 0.09, E.sc(7, 1), 0.8, 1.7);
      E.I.kalimba(E.dest, E.t + 0.09, E.sc(7), 0.6, 0.9);
      E.D.snap(E.dest, E.t + 0.2, 0.7);
      return 1.0;
    },
  },
  finish: {
    id: 'finish', cap: 'music: the whole tune. All done!', name: 'Everything Is a Key', when: 'a lesson is finished (REFLECT done, a Great Loop segment lights)', len: 3.8, down: 1.62,
    // The whole motif: OPEN over IV, CLOSED over V → I, then the room rings.
    fn(E) {
      const s = 0.14, b = 5 * s + 0.36;
      E.D.kick(E.dest, E.t, 0.8); E.I.bass(E.dest, E.t, E.sc(3, -1), 0.9, 0.8); strum(E, 0, [E.sc(3), E.sc(5), E.sc(7)], 0.5);
      [2, 4, 5, 4, 8].forEach((d, i) => { E.I.mallet(E.dest, E.t + i * s, E.sc(d, 1), 0.3, 0.85); E.I.glock(E.dest, E.t + i * s, E.sc(d, 1), 0.4, 0.45); });
      E.D.kick(E.dest, E.t + b, 0.8); E.I.bass(E.dest, E.t + b, E.sc(4, -2), 0.6, 0.8); strum(E, b, [E.sc(4, -1), E.sc(6, -1), E.sc(8, -1)], 0.5);
      [2, 4, 5, 4].forEach((d, i) => { E.I.mallet(E.dest, E.t + b + i * s, E.sc(d, 1), 0.3, 0.9); E.I.glock(E.dest, E.t + b + i * s, E.sc(d, 1), 0.4, 0.5); });
      const e = b + 4 * s;
      E.I.mallet(E.dest, E.t + e, E.sc(7, 1), 1, 1.1); E.I.glock(E.dest, E.t + e, E.sc(7, 1), 1.5, 0.8); E.I.toypiano(E.dest, E.t + e, E.sc(7, 1), 1, 0.7);
      E.D.kick(E.dest, E.t + e, 1); E.D.snap(E.dest, E.t + e, 0.7); E.I.bass(E.dest, E.t + e, E.sc(0, -1), 1.2, 1);
      strum(E, e, [E.sc(0), E.sc(2), E.sc(4), E.sc(7), E.sc(9)], 0.7, 'pluck', 0.02);
      for (let i = 0; i < 6; i++) E.I.glock(E.dest, E.t + e + 0.16 + i * 0.075, E.pen(5 + i, 1), 0.6, 0.38 - i * 0.04);
      return e + 2.2;
    },
  },
};

// readingGain (focus beds 0.78): reading mode's level for this theme × STATES.reading.gain. A focus bed's game0 is its
// bare bed, so reading has less to take away there; this keeps it ≥ 10 LU under game0 (audio-engine.js STATES.reading).
export const THEME_ORDER = ['title', 'lot', 'junction', 'anglepark', 'storyharbor', 'sparkworks', 'focus-start', 'focus-math', 'focus-ela', 'focus-sci'];
