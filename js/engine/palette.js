// JOYWAVE palette (brief: "Look and sound"). Night neon, circuit traces, warm truck light.
// District accents come in pairs; color is never the only cue (each district also has a glyph and shapes).
import * as THREE from 'three';

export const HEX = {
  void: '#0d0420', night: '#1a0838', plum: '#340678', violet: '#480e9e', indigo: '#25258c',
  red: '#e8112d', joy: '#ea363e', magenta: '#c442dc', pink: '#ff6caf', lime: '#a6ee70',
  green: '#67da5e', amber: '#ffbf00', orange: '#ff8000', blue: '#4c97ff', cream: '#fff3e0',
  aqua: '#3fd0c9', deep: '#06123d', sea: '#0b3a7a', ink: '#120626', copper: '#8a5a32',
};
export const C = Object.fromEntries(Object.entries(HEX).map(([k, v]) => [k, new THREE.Color(v)]));
export const NEON = ['red', 'magenta', 'pink', 'lime', 'amber', 'orange', 'blue'].map(k => HEX[k]);
export const col = h => new THREE.Color(h);

// District accents (brief): Angle Park amber/red, Story Harbor aqua/pink, Spark Works lime/magenta.
export const DISTRICT = {
  start: { accent: HEX.amber, accent2: HEX.pink, glyph: '★' },
  math: { accent: HEX.amber, accent2: HEX.red, glyph: '÷' },
  ela: { accent: HEX.aqua, accent2: HEX.pink, glyph: '¶' },
  sci: { accent: HEX.lime, accent2: HEX.magenta, glyph: 'Ω' },
};
