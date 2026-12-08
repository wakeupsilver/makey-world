// MAKEY MAKEY WORLD — shared/board.js
// The Makey Makey board as inline SVG: wiring diagrams for BUILD cards and a live key tester.
//
//   import { Board } from '../shared/board.js';
//   const b = new Board(el, { side: 'front' });          // 'front' | 'back' | 'both'; { compact: true } = no legend
//   b.setWiring(quest.build.wiring);                       // { earth: { to }, connections: [{ key, to, thing }] }
//   b.light('space', true);                                // light one pad (and its wire)
//   const tester = b.attachKeyTester({ onKey(name, down) {} });   // pads light from real keys / clicks
//   tester.seen  → Set of keys pressed so far;  tester.detach()
//   b.destroy();
//
// Front of the board: arrow D-pad on the left, SPACE and CLICK on the right, EARTH strip along the bottom.
// Back: the W A S D F G header, the mouse header and an EARTH header.
// Wires are told apart by color AND dash pattern AND a number tag (color is never the only cue). The EARTH
// wire is always drawn; if the wiring has none, a warning tag says so. A text legend under the picture
// says the same thing in words (screen readers, printing, color-blind readers).
//
// Thing icons (connections[].thing, or guessed from the words in `to`): you (hand), foil, banana, apple,
// potato, play-dough, pencil-line, water-cup, coin, spoon, plant-leaf, cardboard (does not conduct),
// plastic (does not conduct), floor-pad, human-chain. Anything else becomes a labeled blob.

import { createKeys, KEY_LABELS, KEY_WORDS } from './keys.js';

const INK = '#1f1a2e', CREAM = '#fff3e0', RED = '#e8112d', AMBER = '#ffcf33';
const WIRE_COLORS = ['#ffbf00', '#3fd0c9', '#ff6caf', '#a6ee70', '#c442dc', '#ff8000', '#8fb8ff', '#ffffff'];
const WIRE_DASH = ['', '12 6', '3 6', '16 5 3 5', '7 4', '2 4 8 4', '20 6', '4 3 4 9'];
const BW = 400, BH = 240, GAP = 44;
const FRONT = new Set(['up', 'down', 'left', 'right', 'space', 'click']);

// Where each input lives on its board (board-local coordinates).
const ANCHOR = {
  up: [95, 62], down: [95, 150], left: [51, 106], right: [139, 106], space: [262, 106], click: [342, 106],
  w: [70, 66], a: [122, 66], s: [174, 66], d: [226, 66], f: [278, 66], g: [330, 66],
};
const EARTH_FRONT = [70, 212], EARTH_BACK = [368, 150];
// How far below its centre a wire's clip bites, so the clip never hides the pad's label.
const BITE = { up: 16, down: 16, left: 16, right: 16, space: 28, click: 28 };

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let uid = 0;

// ── thing icons: each draws centred on (0,0), about 60 units wide ─────────────────────────────────────
const NO = `<g transform="translate(20,-20)"><circle r="11" fill="${INK}" stroke="${CREAM}" stroke-width="2"/><path d="M-5-5l10 10M5-5l-10 10" stroke="#ff6caf" stroke-width="3" stroke-linecap="round"/></g>`;
const ICONS = {
  hand: `<path d="M-14 26v-18c-6-4-12-12-10-15 2-3 7 1 10 5v-26a4 4 0 0 1 8 0v18-24a4 4 0 0 1 8 0v24-20a4 4 0 0 1 8 0v22-14a4 4 0 0 1 8 0v24c0 14-6 24-14 24z" fill="#c98e62" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`,
  foil: `<path d="M-24-18l14-6 10 5 14-6 10 8-3 14 5 12-8 15-15-3-12 6-13-9 2-14z" fill="#d8dee9" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-14-10l10 6 12-4M-8 8l12-6 8 10" stroke="#8b95a8" stroke-width="2" fill="none"/><path d="M-18-12l8-3" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  banana: `<path d="M-26-8c4 26 34 36 52 14 2-3-1-6-4-4-16 14-38 6-42-12z" fill="#ffd93b" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-28-10l-2-6 5 1z" fill="#5b3a1a" stroke="${INK}" stroke-width="2"/>`,
  apple: `<circle cx="-7" cy="6" r="17" fill="${RED}" stroke="${INK}" stroke-width="2.5"/><circle cx="7" cy="6" r="17" fill="${RED}" stroke="${INK}" stroke-width="2.5"/><path d="M-20 6a17 17 0 0 0 40 0" fill="${RED}"/><path d="M0-10q2-8 6-12" stroke="#5b3a1a" stroke-width="3" fill="none"/><path d="M3-14q10-8 16 0q-8 6-16 0z" fill="#a6ee70" stroke="${INK}" stroke-width="2"/><circle cx="-10" cy="0" r="4" fill="#fff" opacity=".5"/>`,
  potato: `<path d="M-26 2c0-16 18-22 32-18s22 12 20 22-14 18-30 16-22-8-22-20z" fill="#c8a165" stroke="${INK}" stroke-width="2.5"/><circle cx="-10" cy="-2" r="2" fill="#7a5a2e"/><circle cx="6" cy="8" r="2" fill="#7a5a2e"/><circle cx="12" cy="-6" r="2" fill="#7a5a2e"/>`,
  'play-dough': `<path d="M-26 14c-4-14 6-28 20-30s30 6 32 20-8 20-26 20-22-2-26-10z" fill="#c442dc" stroke="${INK}" stroke-width="2.5"/><path d="M-8 2a6 6 0 1 1 10 4M-12 2a10 10 0 1 1 18 6" stroke="#ffb3f0" stroke-width="1.8" fill="none"/>`,
  'pencil-line': `<path d="M-28 22c10-4 26-6 52-4" stroke="#55556a" stroke-width="7" stroke-linecap="round"/><g transform="rotate(-35)"><rect x="-24" y="-7" width="40" height="14" fill="${AMBER}" stroke="${INK}" stroke-width="2.5"/><path d="M16-7l12 7-12 7z" fill="#f4d6a8" stroke="${INK}" stroke-width="2.5"/><path d="M24-2l4 2-4 2z" fill="#55556a"/><rect x="-30" y="-7" width="7" height="14" fill="#ff6caf" stroke="${INK}" stroke-width="2.5"/></g>`,
  'water-cup': `<path d="M-20-22h40l-6 48h-28z" fill="rgba(255,255,255,.25)" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-18-6h36l-4 30h-28z" fill="#3fa7ff"/><path d="M-12 0q6-4 12 0t12 0" stroke="#bfe3ff" stroke-width="2" fill="none"/>`,
  coin: `<ellipse cx="0" cy="4" rx="22" ry="22" fill="#d9a400" stroke="${INK}" stroke-width="2.5"/><circle cx="0" cy="2" r="22" fill="${AMBER}" stroke="${INK}" stroke-width="2.5"/><circle cx="0" cy="2" r="15" fill="none" stroke="#b07800" stroke-width="2"/><text x="0" y="9" text-anchor="middle" font-size="20" font-family="Bungee, Arial Black, sans-serif" fill="#7a4a00">¢</text>`,
  spoon: `<ellipse cx="-12" cy="-12" rx="12" ry="16" transform="rotate(-40 -12 -12)" fill="#d8dee9" stroke="${INK}" stroke-width="2.5"/><path d="M-4-4l26 26" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M-4-4l26 26" stroke="#d8dee9" stroke-width="5" stroke-linecap="round"/>`,
  'plant-leaf': `<path d="M-22 22C-26-10 0-26 26-24 24 4 6 24-22 22z" fill="#5fcf4a" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-22 22C-6 6 6-6 20-18" stroke="#2f7a24" stroke-width="2.5" fill="none"/>`,
  cardboard: `<path d="M-24-10l24-12 24 12v24l-24 12-24-12z" fill="#c69a5b" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-24-10l24 12 24-12M0 2v24" stroke="${INK}" stroke-width="2" fill="none"/>${NO}`,
  plastic: `<path d="M-8-26h16v8l6 8v34a4 4 0 0 1-4 4h-20a4 4 0 0 1-4-4v-34l6-8z" fill="rgba(150,220,255,.45)" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><rect x="-9" y="-30" width="18" height="6" rx="2" fill="#3fd0c9" stroke="${INK}" stroke-width="2"/>${NO}`,
  'floor-pad': `<path d="M-30 14l18-24h42l-18 24z" fill="#d8dee9" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-4-4c4-2 8 0 6 4s-8 4-6-4zM6 4c4-2 8 0 6 4s-8 4-6-4z" fill="#8b95a8"/>`,
  'human-chain': [-20, 0, 20].map((x, i) => `<g transform="translate(${x},0)"><circle cy="-14" r="7" fill="${['#c98e62', '#8d5a3b', '#e0b48a'][i]}" stroke="${INK}" stroke-width="2"/><path d="M-7 20v-18a7 7 0 0 1 14 0v18" fill="${['#ff6caf', '#3fd0c9', '#a6ee70'][i]}" stroke="${INK}" stroke-width="2"/></g>`).join('') + `<path d="M-13 4h6M7 4h6" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
  blob: `<path d="M-24 4c-2-16 14-26 28-24s24 14 20 26-16 18-30 14-16-6-18-16z" fill="#7b5bd6" stroke="${INK}" stroke-width="2.5"/><text x="0" y="8" text-anchor="middle" font-size="20" font-family="Bungee, Arial Black, sans-serif" fill="${CREAM}">?</text>`,
};
ICONS.you = ICONS.hand;
const NON_CONDUCTORS = new Set(['cardboard', 'plastic']);

// Pick an icon from an explicit thing name, or from the words in a label ("the 1/4 pad" → foil).
const GUESS = [
  [/human-chain|chain|friends|people|hands? held|class/i, 'human-chain'], [/\byou\b|hand|wrist|bracelet|person|body|finger/i, 'hand'],
  [/floor|mat|step|feet|foot/i, 'floor-pad'], [/foil|pad|strip/i, 'foil'], [/banana/i, 'banana'], [/apple/i, 'apple'],
  [/potato/i, 'potato'], [/dough|clay/i, 'play-dough'], [/pencil|graphite|drawing/i, 'pencil-line'],
  [/water|cup/i, 'water-cup'], [/coin|penny/i, 'coin'], [/spoon|fork/i, 'spoon'], [/plant|leaf/i, 'plant-leaf'],
  [/cardboard|paper|box/i, 'cardboard'], [/plastic/i, 'plastic'],
];
export function iconFor(thing, to) {
  if (thing && ICONS[thing]) return thing;
  for (const [re, name] of GUESS) if (re.test(String(thing || '')) || re.test(String(to || ''))) return name;
  return 'blob';
}
/** A thing icon as a standalone <svg> string (BUILD step pictures). */
export function thingSvg(name, size = 96) {
  const icon = ICONS[name] || ICONS.blob;
  return `<svg viewBox="-34 -34 68 68" width="${size}" height="${size}" aria-hidden="true">${icon}</svg>`;
}
export const THINGS = Object.freeze(Object.keys(ICONS).filter((k) => k !== 'blob'));

// ── board drawings ───────────────────────────────────────────────────────────────────────────────────
function pad(key, x, y, r, label) {
  return `<g class="mmb-pad" data-key="${key}" aria-hidden="true"><circle class="mmb-halo" cx="${x}" cy="${y}" r="${r + 7}"/>` +
    `<circle class="mmb-face" cx="${x}" cy="${y}" r="${r}" stroke="${INK}" stroke-width="3"/>` +
    `<circle cx="${x}" cy="${y}" r="${r - 6}" fill="none" stroke="rgba(13,4,32,.25)" stroke-width="2"/>` +
    `<text class="mmb-glyph" x="${x}" y="${y + (label.length > 1 ? 5 : 9)}" text-anchor="middle" font-size="${label.length > 1 ? 13 : 26}">${label}</text></g>`;
}
function frontBoard() {
  const holes = Array.from({ length: 7 }, (_, i) => `<circle cx="${70 + i * 44}" cy="212" r="7" fill="${INK}" stroke="#c0c8d8" stroke-width="3"/>`).join('');
  return `<rect x="0" y="0" width="${BW}" height="${BH}" rx="26" fill="${RED}" stroke="${INK}" stroke-width="4"/>` +
    `<rect x="8" y="8" width="${BW - 16}" height="${BH - 16}" rx="20" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="2"/>` +
    `<text x="${BW / 2}" y="34" text-anchor="middle" class="mmb-logo">MAKEY MAKEY</text>` +
    `<path d="M75 40h40v46h46v40h-46v46h-40v-46h-46v-40h46z" fill="#b30d24" stroke="${INK}" stroke-width="2"/>` +
    pad('up', 95, 62, 20, '↑') + pad('down', 95, 150, 20, '↓') + pad('left', 51, 106, 20, '←') + pad('right', 139, 106, 20, '→') +
    pad('space', 262, 106, 32, 'SPACE') + pad('click', 342, 106, 32, 'CLICK') +
    `<g class="mmb-earth"><rect x="40" y="194" width="320" height="36" rx="18" fill="#2a0a14" stroke="${INK}" stroke-width="2"/>${holes}` +
    `<text x="${BW / 2}" y="190" text-anchor="middle" class="mmb-label">EARTH</text></g>`;
}
function pin(key, x, y, label) {
  return `<g class="mmb-pad mmb-pin" data-key="${key}" aria-hidden="true"><rect class="mmb-halo" x="${x - 18}" y="${y - 18}" width="36" height="36" rx="8"/>` +
    `<rect x="${x - 13}" y="${y - 13}" width="26" height="26" rx="4" fill="#1d1d24" stroke="${INK}" stroke-width="2"/>` +
    `<rect class="mmb-face" x="${x - 6}" y="${y - 6}" width="12" height="12" rx="2"/>` +
    `<text class="mmb-label" x="${x}" y="${y - 22}" text-anchor="middle">${label}</text></g>`;
}
function backBoard() {
  const keys = ['w', 'a', 's', 'd', 'f', 'g'].map((k) => pin(k, ANCHOR[k][0], ANCHOR[k][1], k.toUpperCase())).join('');
  const mouse = ['↑', '↓', '←', '→', 'L', 'R'].map((l, i) => `<rect x="${57 + i * 52}" y="157" width="26" height="26" rx="4" fill="#1d1d24" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="${64 + i * 52}" y="164" width="12" height="12" rx="2" fill="#c0c8d8"/><text class="mmb-label mmb-label--dim" x="${70 + i * 52}" y="200" text-anchor="middle">${l}</text>`).join('');
  const earth = [120, 150, 180].map((y) => `<rect x="${EARTH_BACK[0] - 10}" y="${y - 10}" width="20" height="20" rx="3" fill="#1d1d24" stroke="${INK}" stroke-width="2"/><rect x="${EARTH_BACK[0] - 4}" y="${y - 4}" width="8" height="8" fill="#c0c8d8"/>`).join('');
  return `<rect x="0" y="0" width="${BW}" height="${BH}" rx="26" fill="${RED}" stroke="${INK}" stroke-width="4"/>` +
    `<rect x="8" y="8" width="${BW - 16}" height="${BH - 16}" rx="20" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="2"/>` +
    `<text x="${BW / 2}" y="118" text-anchor="middle" class="mmb-logo mmb-logo--dim">BACK</text>` +
    keys + `<text class="mmb-label mmb-label--dim" x="200" y="226" text-anchor="middle">MOUSE</text>` + mouse +
    `<g class="mmb-earth">${earth}<text class="mmb-label" x="${EARTH_BACK[0] - 6}" y="100" text-anchor="middle">EARTH</text></g>`;
}

// An alligator clip at (x, y), jaws biting toward the board.
function clip(x, y, color) {
  return `<g transform="translate(${x},${y})"><path d="M-7 4l-2 18h18l-2-18z" fill="${color}" stroke="${INK}" stroke-width="2"/>` +
    `<path d="M-8 4l3-8 3 4 2-5 2 5 3-4 3 8z" fill="#c0c8d8" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/></g>`;
}
const bez = (p0, p1, p2, p3, t) => {
  const u = 1 - t;
  return [0, 1].map((i) => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i]);
};

const CSS = (id) => `
#${id} .mmb-logo { font: 18px Bungee, 'Arial Black', sans-serif; fill: ${CREAM}; letter-spacing: 2px; }
#${id} .mmb-logo--dim { fill: rgba(255,243,224,.35); font-size: 26px; }
#${id} .mmb-label { font: 14px Bungee, 'Arial Black', sans-serif; fill: ${CREAM}; letter-spacing: 1px; }
#${id} .mmb-label--dim { fill: rgba(255,243,224,.6); font-size: 12px; }
#${id} .mmb-glyph { font-family: 'JetBrains Mono', Menlo, monospace; font-weight: 800; fill: ${INK}; }
#${id} .mmb-face { fill: #dfe5ee; transition: fill .08s; }
#${id} .mmb-halo { fill: ${AMBER}; opacity: 0; transition: opacity .08s; }
#${id} .mmb-pad.lit .mmb-face { fill: ${AMBER}; }
#${id} .mmb-pad.lit .mmb-halo { opacity: .55; }
#${id} .mmb-pad.used:not(.lit) .mmb-face { fill: #c9f5b0; }
#${id} .mmb-wire { fill: none; stroke-linecap: round; }
#${id} .mmb-wirebg { fill: none; stroke: ${INK}; stroke-linecap: round; }
#${id} .mmb-conn.lit .mmb-wire { stroke-width: 8; filter: drop-shadow(0 0 6px ${AMBER}); }
#${id} .mmb-tag text { font: 13px 'Fjalla One', 'Arial Narrow', sans-serif; }
#${id} .mmb-thinglabel { font: 26px 'Fjalla One', 'Arial Narrow', sans-serif; letter-spacing: .5px; }
#${id} .mmb-thinglabel { fill: ${CREAM}; }
#${id} .mmb-warn text { font: 14px Bungee, 'Arial Black', sans-serif; fill: ${INK}; }
@media (prefers-reduced-motion: reduce) { #${id} * { transition: none !important; } }`;

export class Board {
  /**
   * @param {HTMLElement} el
   * @param {{ side?: 'front'|'back'|'both', compact?: boolean, title?: string }} [opts]
   */
  constructor(el, { side = 'front', compact = false, title = 'Makey Makey board' } = {}) {
    if (!el || el.nodeType !== 1) throw new TypeError('Board: needs an element');
    this.el = el;
    this.side = ['front', 'back', 'both'].includes(side) ? side : 'front';
    this.compact = !!compact;
    this.title = title;
    this.id = 'mmb' + (++uid);
    this.wiring = null;
    this.litKeys = new Set();
    this.usedKeys = new Set();
    this.testers = [];
    this.render();
  }

  /** Draw wires from pads to things. wiring: { earth: { to, note }, connections: [{ key, to, thing }] } or null. */
  setWiring(wiring) {
    this.wiring = wiring && typeof wiring === 'object' ? wiring : null;
    this.render();
    return this;
  }

  /** Light (or unlight) one input's pad and its wire. */
  light(key, on = true) {
    if (on) { this.litKeys.add(key); this.usedKeys.add(key); } else this.litKeys.delete(key);
    for (const n of this.el.querySelectorAll(`[data-key="${key}"]`)) {
      n.classList.toggle('lit', !!on);
      if (on) n.classList.add('used');
    }
    return this;
  }

  /**
   * Light pads live from the real keyboard (a Makey Makey IS a keyboard) and from clicks on the board.
   * Arrow keys and Space are preventDefault-ed so the page does not scroll.
   * opts.onKey(name, isDown). Returns { seen: Set, detach() }.
   */
  attachKeyTester({ onKey, clickTarget = this.el } = {}) {
    const keys = createKeys(this.el.ownerDocument.defaultView, { clickTarget });
    const seen = new Set();
    keys.any((name, type) => {
      const down = type === 'down';
      if (down) seen.add(name);
      this.light(name, down);
      if (onKey) { try { onKey(name, down); } catch (err) { console.warn('[board] onKey threw', err); } }
    });
    const t = { seen, keys, detach: () => { keys.destroy(); this.testers = this.testers.filter((x) => x !== t); } };
    this.testers.push(t);
    return t;
  }

  destroy() {
    for (const t of this.testers.slice()) t.detach();
    this.el.textContent = '';
  }

  // ── layout + SVG ──────────────────────────────────────────────────────────────────────────────────
  render() {
    const w = this.wiring;
    const conns = (w && Array.isArray(w.connections) ? w.connections : []).filter((c) => c && ANCHOR[c.key]);
    // A back-side key in a front-only diagram: show the back too, or that wire would go nowhere.
    let side = this.side;
    if (side === 'front' && conns.some((c) => !FRONT.has(c.key))) side = 'both';
    if (side === 'back' && conns.some((c) => FRONT.has(c.key))) side = 'both';
    const boards = side === 'both' ? [['front', 0], ['back', BW + GAP]] : [[side, 0]];
    const origin = Object.fromEntries(boards);
    const boardsW = boards.length * BW + (boards.length - 1) * GAP;

    const items = conns.map((c, i) => {
      const o = FRONT.has(c.key) ? origin.front : origin.back;
      const a = ANCHOR[c.key];
      return { kind: 'key', c, n: i + 1, ax: o + a[0], ay: a[1] + (BITE[c.key] || 12), color: WIRE_COLORS[i % WIRE_COLORS.length], dash: WIRE_DASH[i % WIRE_DASH.length],
        icon: iconFor(c.thing, c.to), label: c.to || c.thing || '' };
    });
    const hasEarth = !!(w && w.earth);
    if (hasEarth) {
      const eo = origin.front !== undefined ? origin.front : origin.back;
      const ea = origin.front !== undefined ? EARTH_FRONT : EARTH_BACK;
      items.push({ kind: 'earth', c: w.earth, n: 'E', ax: eo + ea[0], ay: ea[1], color: CREAM, dash: '', icon: iconFor(w.earth.thing, w.earth.to || 'you'),
        label: w.earth.to || 'you' });
    }
    // Things sit in a row under the boards, ordered by where their wire starts, so wires rarely cross.
    // wiring.order 'listed' keeps the authored order instead (EARTH first): a place-value row must read
    // THOUSANDS HUNDREDS TENS ONES from left to right in every picture, even if a few wires cross.
    if (w && w.order === 'listed') items.sort((p, q) => (p.kind === 'earth' ? -1 : q.kind === 'earth' ? 1 : p.n - q.n));
    else items.sort((p, q) => p.ax - q.ax);
    const showThings = !!w && items.length > 0;
    const stagger = items.length > 4;                 // many things: two staggered rows, so labels have room
    const totalW = Math.max(boardsW, items.length * (stagger ? 104 : 150) + (stagger ? 60 : 0));
    const off = (totalW - boardsW) / 2;
    const thingY = BH + 118;
    const H = showThings ? BH + 230 + (stagger ? 126 : 0) : BH + 8;
    items.forEach((it, i) => { it.ax += off; it.tx = (totalW * (i + 0.5)) / items.length; it.ty = thingY + (stagger && i % 2 ? 126 : 0); });
    if (w && w.order === 'listed' && stagger) {
      // Listed + many things: the first four keys get the near row to themselves (in order, roomy labels);
      // EARTH and the rest share the second row. A place-value row then reads straight across.
      const near = items.filter((it) => it.kind === 'key').slice(0, 4), far = items.filter((it) => !near.includes(it));
      near.forEach((it, i) => { it.tx = (totalW * (i + 0.5)) / near.length; it.ty = thingY; });
      // with one fewer, each far thing sits in a gap between two near ones, so its wire passes between their labels
      far.forEach((it, i) => { it.tx = far.length === near.length - 1 ? (totalW * (i + 1)) / near.length : (totalW * (i + 0.5)) / far.length; it.ty = thingY + 126; });
    }

    let svg = `<svg id="${this.id}" class="mmb" viewBox="-14 -10 ${totalW + 28} ${H + 14}" role="img" aria-labelledby="${this.id}-t" style="width:100%;height:auto;display:block">` +
      `<title id="${this.id}-t">${esc(this.title)}${showThings ? ': wiring diagram, see the list below' : ''}</title><style>${CSS(this.id)}</style>`;
    for (const [kind, x] of boards) svg += `<g transform="translate(${x + off},0)">${kind === 'front' ? frontBoard() : backBoard()}</g>`;

    if (showThings) {
      for (const it of items) {
        const p0 = [it.ax, it.ay + 4], p3 = [it.tx, it.ty - 40];
        const p1 = [it.ax, it.ay + 90], p2 = [it.tx, it.ty - 120];
        const d = `M${p0[0]} ${p0[1]}C${p1[0]} ${p1[1]} ${p2[0]} ${p2[1]} ${p3[0]} ${p3[1]}`;
        const tagP = bez(p0, p1, p2, p3, 0.62);
        const keyAttr = it.kind === 'key' ? ` data-key="${it.c.key}"` : ' data-earth="1"';
        svg += `<g class="mmb-conn"${keyAttr}>` +
          `<path class="mmb-wirebg" d="${d}" stroke-width="${it.kind === 'earth' ? 10 : 8}"/>` +
          `<path class="mmb-wire" d="${d}" stroke="${it.color}" stroke-width="${it.kind === 'earth' ? 6 : 5}"${it.dash ? ` stroke-dasharray="${it.dash}"` : ''}/>` +
          clip(it.ax, it.ay - 4, it.color) +
          `<g class="mmb-tag" transform="translate(${tagP[0].toFixed(1)},${tagP[1].toFixed(1)})"><circle r="12" fill="${it.color}" stroke="${INK}" stroke-width="2.5"/>` +
          `<text y="5" text-anchor="middle" fill="${INK}" style="font-family:Bungee,'Arial Black',sans-serif;font-size:13px">${it.n}</text></g>` +
          `<g transform="translate(${it.tx},${it.ty})">${ICONS[it.icon]}</g>` +
          `<text class="mmb-thinglabel" x="${it.tx}" y="${it.ty + 56}" text-anchor="middle">${this.labelLines(it).map((l, k) => `<tspan x="${it.tx}" dy="${k ? '1.1em' : 0}">${esc(l)}</tspan>`).join('')}</text>` +
          `</g>`;
      }
    }
    if (w && !hasEarth) {
      const ex = (origin.front !== undefined ? origin.front + EARTH_FRONT[0] : origin.back + EARTH_BACK[0]) + off;
      svg += `<g class="mmb-warn" transform="translate(${ex},${BH + 26})"><path d="M0-18l20 34h-40z" fill="${AMBER}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>` +
        `<text y="12" text-anchor="middle">!</text><rect x="26" y="-14" width="250" height="28" rx="14" fill="${AMBER}" stroke="${INK}" stroke-width="2"/>` +
        `<text x="151" y="6" text-anchor="middle">NO EARTH WIRE YET</text></g>`;
    }
    svg += '</svg>';

    let legend = '';
    if (!this.compact) {
      const rows = [];
      if (w) {
        if (hasEarth) rows.push(`<li><b>EARTH</b> wired to ${esc(w.earth.to || 'you')}${w.earth.note ? ` <span class="mmb-note">(${esc(w.earth.note)})</span>` : ''}</li>`);
        else rows.push('<li><b>EARTH</b> wired to nothing yet. Every circuit needs an EARTH wire to a person!</li>');
        items.filter((it) => it.kind === 'key').sort((p, q) => p.n - q.n).forEach((it) => {
          rows.push(`<li><span class="mmb-num" style="background:${it.color}">${it.n}</span> <b>${esc(KEY_LABELS[it.c.key])}</b> ` +
            `<span class="sr-only">(${esc(KEY_WORDS[it.c.key])})</span> wired to ${esc(it.label)}${NON_CONDUCTORS.has(it.icon) ? ' <i>(does not conduct)</i>' : ''}</li>`);
        });
      }
      if (rows.length) legend = `<ol class="mmb-legend" style="list-style:none;margin:10px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:6px 18px;font-size:16px">${rows.join('')}</ol>`;
    }
    this.el.innerHTML = svg + legend;
    for (const n of this.el.querySelectorAll('.mmb-num')) n.style.cssText += ';display:inline-grid;place-items:center;min-width:1.6em;height:1.6em;padding:0 .25em;border-radius:1em;color:#0d0420;font-family:var(--font-display,Arial Black);font-size:13px;border:2px solid #0d0420';
    for (const k of this.litKeys) this.light(k, true);
    for (const k of this.usedKeys) for (const n of this.el.querySelectorAll(`[data-key="${k}"]`)) n.classList.add('used');
  }

  /** What a thing is called under it: "EARTH: you", but never "EARTH: EARTH strip" (the strip already says it). */
  thingName(it) {
    // "the HUNDREDS pad" → "HUNDREDS": the foil icon already says pad, and short names can be drawn big.
    const s = String(it.label).replace(/\bthe /gi, '').replace(/\s+pad$/i, '').trim() || String(it.label);
    return it.kind === 'earth' && !/\bEARTH\b/i.test(s) ? `EARTH: ${s}` : s;
  }

  /** The label under a thing as 1–2 short lines. */
  labelLines(it) {
    const s = this.thingName(it);
    if (s.length <= 14) return [s];
    const words = s.split(/\s+/);
    let a = '';
    while (words.length && (a + ' ' + words[0]).trim().length <= 14) a = (a + ' ' + words.shift()).trim();
    if (!a) a = words.shift();
    const b = words.join(' ');
    return b ? [a, b.length > 15 ? b.slice(0, 14) + '…' : b] : [a];
  }

  shortLabel(it) {
    const s = this.thingName(it);
    return s.length > 18 ? s.slice(0, 17) + '…' : s;
  }
}

export default Board;
