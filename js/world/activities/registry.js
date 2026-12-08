// In-world activity registry. A lesson whose quest JSON says play.where === "world" runs its PLAY beat here,
// right in the 3D world; side quests use the same system.
//
//   registerActivity('truck-earth', {
//     title: 'Hold EARTH',
//     start(ctx) {               // ctx: see 04-WORLD-API.md §Activities
//       ctx.instruct('Touch EARTH and SPACE together.', ['space']);
//       const off = ctx.keys.on((name) => { ... ctx.complete({ stars: 3 }); });
//       return { stop() { off(); }, bot() { ... } };   // bot(): plays it legitimately for tests
//     },
//   });
//
// Rules: inputs only through ctx.keys (all 12 Makey Makey names; F and G are handled by the world), sim time
// only (ctx.timeline), everything you add to the scene goes through ctx.add() so it is removed on stop, and
// the first level of anything must be impossible to fail.
import * as THREE from 'three';
import { HEX } from '../../engine/palette.js';

const REG = new Map();

export function registerActivity(id, def) {
  if (!def || typeof def.start !== 'function') throw new TypeError(`activity "${id}" needs start(ctx)`);
  REG.set(id, { id, ...def });
}
export const getActivity = (id) => REG.get(id) || null;
export const listActivities = () => [...REG.keys()];

/** A flat canvas "screen" (menu board, giant Makey Makey, diagram). draw(g, w, h) then call .redraw(). */
export function canvasPanel(wM, hM, px = 512, draw = () => {}) {
  const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * hM / wM);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true }));
  const g = c.getContext('2d');
  mesh.userData.redraw = (fn = draw) => { g.clearRect(0, 0, c.width, c.height); fn(g, c.width, c.height); tex.needsUpdate = true; };
  mesh.userData.redraw();
  mesh.userData.dispose = () => { tex.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); };
  return mesh;
}

// Drawing helpers shared by activities (canvas 2D).
export const draw = {
  round(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); },
  text(g, s, x, y, size, color = HEX.cream, font = 'Bungee', align = 'center') { g.font = `400 ${size}px "${font}"`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); },
  /** The Makey Makey front: EARTH bar, arrows, SPACE, CLICK. lit: Set of names. */
  board(g, w, h, lit = new Set(), { earth = false } = {}) {
    g.fillStyle = '#c8102e'; draw.round(g, 4, 4, w - 8, h - 8, h * 0.12); g.fill();
    g.strokeStyle = '#ffffff55'; g.lineWidth = 4; g.stroke();
    const pad = (name, x, y, r, label) => {
      g.fillStyle = lit.has(name) ? HEX.amber : '#f4efe6'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      if (lit.has(name)) { g.strokeStyle = '#fff'; g.lineWidth = 6; g.stroke(); }
      draw.text(g, label, x, y + 2, r * 0.8, '#1a0838');
    };
    const cx = w * 0.27, cy = h * 0.45, s = h * 0.17;
    pad('up', cx, cy - s, s * 0.55, '↑'); pad('down', cx, cy + s, s * 0.55, '↓'); pad('left', cx - s, cy, s * 0.55, '←'); pad('right', cx + s, cy, s * 0.55, '→');
    const sx = w * 0.62; g.fillStyle = lit.has('space') ? HEX.amber : '#f4efe6'; draw.round(g, sx - w * 0.1, cy - s * 0.55, w * 0.2, s * 1.1, s * 0.5); g.fill();
    draw.text(g, 'SPACE', sx, cy + 2, s * 0.38, '#1a0838');
    pad('click', w * 0.85, cy, s * 0.55, 'CLICK');
    g.fillStyle = earth ? HEX.lime : '#d8d8e0'; g.fillRect(w * 0.08, h * 0.8, w * 0.84, h * 0.08);
    draw.text(g, 'EARTH', w / 2, h * 0.84, h * 0.06, '#1a0838');
  },
};
