// MAKEY MAKEY WORLD — shared/cast.js
// The cast as bust portraits (docs/design/00-BRIEF.md "The cast"; look: docs/design/07 v3 brand — thick ink
// outlines, candy fills, big eyes). Drawn from vector data, so the SAME picture renders as inline SVG (2D pages)
// and on a canvas (mini-games, via Path2D). Nothing fetched. All original designs.
//
//   import { portrait, chip, CAST, drawTo, MOODS } from '../shared/cast.js';
//   el.innerHTML = portrait('tally', 'puzzled', { size: 160 });   // an <svg> string
//   el.innerHTML = portrait('ohm', 'happy', { bg: false, clip: false });  // full bust, flat bottom (comic panels)
//   el.innerHTML = chip('ohm');                                    // a small colored name chip
//   drawTo(ctx, 'memo', x, y, 96, 'happy');                        // canvas; (x, y) is the centre
//   drawTo(ctx, 'memo', 'happy', x, y, 96);                        // the same, mood first
//
// Characters: memo, static, tally, quill, ohm, wren (Keeper Wren, supporting cast), plus 'you' (the player: hooded, never gendered, no face
// details that pin down who they are). Moods: neutral happy puzzled worried proud surprised.
// Unknown names get a colored badge with an initial; unknown moods fall back to neutral.
// In SVG, the eyes carry class "cast-eye" (pages may blink them with CSS) and the head group "cast-head".

export const MOODS = Object.freeze(['neutral', 'happy', 'puzzled', 'worried', 'proud', 'surprised']);

export const CAST = Object.freeze({
  memo:   Object.freeze({ id: 'memo',   name: 'Memo',   color: '#ffcf33', role: 'Runs the taco truck. Your mentor.', place: 'The Lot' }),
  static: Object.freeze({ id: 'static', name: 'Static', color: '#9a47ff', role: 'A fuzzy ball of static cling.', place: 'Everywhere' }),
  tally:  Object.freeze({ id: 'tally',  name: 'Tally',  color: '#2ee6e6', role: 'Skater and scorekeeper.', place: 'Angle Park' }),
  quill:  Object.freeze({ id: 'quill',  name: 'Quill',  color: '#ff5fa2', role: 'Runs the pirate-radio boat.', place: 'Story Harbor' }),
  ohm:    Object.freeze({ id: 'ohm',    name: 'Ohm',    color: '#8ec640', role: 'A gardener robot. Tests everything twice.', place: 'Spark Works' }),
  wren:   Object.freeze({ id: 'wren',   name: 'Wren',   color: '#8fd3ff', role: 'Keeper of the lighthouse and its library.', place: 'Story Harbor' }),
  you:    Object.freeze({ id: 'you',    name: 'You',    color: '#ff8a1e', role: 'The newcomer with a Makey Makey.', place: '' }),
});

// ── shape helpers: everything becomes an SVG path string (Path2D understands the same strings) ──────
const f = (n) => Math.round(n * 10) / 10;
const circle = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
const ellipse = (cx, cy, rx, ry) => `M${f(cx - rx)} ${f(cy)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0Z`;
const rect = (x, y, w, h, r = 0) => r
  ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`
  : `M${x} ${y}h${w}v${h}h${-w}Z`;
const fuzz = (cx, cy, r, n, amp) => {          // a fuzzy, spiky blob (Static's body)
  let d = '';
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r - amp : r + amp * 0.35;
    d += `${i ? 'L' : 'M'}${f(cx + Math.cos(a) * rr)} ${f(cy + Math.sin(a) * rr)}`;
  }
  return d + 'Z';
};

const INK = '#1f1a2e';
const SW = 3;                                    // the thick "toy" outline
const fill = (d, c, extra = {}) => ({ d, fill: c, ...extra });
const ink = (d, c, sw = SW) => ({ d, fill: c, stroke: INK, sw });
const line = (d, c = INK, sw = 2.8) => ({ d, fill: 'none', stroke: c, sw });
const PINK = '#ff5fa2', BLUSH = 'rgba(255,95,162,.42)';

// ── faces: big eyes + brows + mouth for a mood, around a face centre (cx, ey = eye line, my = mouth line) ──
function face(mood, { cx = 50, ey = 50, my = 62, gap = 9, s = 1, brow = INK, browW = 2.6, blush = true, mouth = true }) {
  const L = cx - gap, R = cx + gap;
  const out = [];
  const eye = (x, y, { big = 1, lx = 0, ly = 0.6, pupil = 1 } = {}) => {
    const rx = 5.2 * s * big, ry = 6.4 * s * big;
    out.push({ ...ink(ellipse(x, y, rx, ry), '#fff', 2.2), cls: 'cast-eye' });
    out.push({ ...fill(ellipse(x + lx * s, y + ly * s, 3.3 * s * pupil, 4 * s * pupil), INK), cls: 'cast-eye' });
    out.push({ ...fill(circle(x + (lx - 1.3) * s, y + (ly - 1.7) * s, 1.4 * s), '#fff'), cls: 'cast-eye' });
  };
  const shut = (x, y) => out.push(line(`M${f(x - 5 * s)} ${f(y + 1.5 * s)}Q${x} ${f(y - 5.5 * s)} ${f(x + 5 * s)} ${f(y + 1.5 * s)}`, INK, 3.2));
  const grin = (w = 8, h = 11) => {
    out.push(ink(`M${cx - w} ${my - 1}Q${cx} ${my + h} ${cx + w} ${my - 1}Z`, INK, 2));
    out.push(fill(ellipse(cx, my + h * 0.42, w * 0.42, h * 0.2), PINK));
  };
  switch (mood) {
    case 'happy':
      shut(L, ey); shut(R, ey); if (mouth) grin(7.5, 10);
      break;
    case 'proud':
      shut(L, ey); shut(R, ey); if (mouth) grin(9, 12);
      out.push(line(`M${L - 6} ${ey - 9}l9 -2.5M${R + 6} ${ey - 9}l-9 -2.5`, brow, browW));
      out.push(ink('M84 14l2.2 5.6 5.8 1.4-5.8 1.6-2.2 5.6-2.2-5.6-5.8-1.6 5.8-1.4z', '#ffcf33', 1.6));   // a proud sparkle
      break;
    case 'puzzled':
      eye(L, ey, { lx: 1.2, ly: -0.8 }); eye(R, ey + 0.5, { big: 0.82, lx: 1.2, ly: -0.6 });
      out.push(line(`M${L - 6} ${ey - 11}Q${L} ${ey - 16} ${L + 6} ${ey - 11}M${R - 5} ${ey - 7}l10 -1.5`, brow, browW));
      if (mouth) out.push(line(`M${cx - 4} ${my + 1}q3 -3 6 0t6 -1`, INK, 2.8));
      break;
    case 'worried':
      eye(L, ey, { ly: 1.6 }); eye(R, ey, { ly: 1.6 });
      out.push(line(`M${L - 6} ${ey - 8}L${L + 4} ${ey - 12}M${R + 6} ${ey - 8}L${R - 4} ${ey - 12}`, brow, browW));
      if (mouth) out.push(line(`M${cx - 6} ${my + 3}q3 -4 6 -1t6 1`, INK, 2.8));
      out.push(ink('M86 30c-3 5-5 8-5 10a5 5 0 0 0 10 0c0-2-2-5-5-10z', '#9be7ff', 1.8));                 // sweat drop
      break;
    case 'surprised':
      eye(L, ey, { big: 1.18, ly: 0, pupil: 0.62 }); eye(R, ey, { big: 1.18, ly: 0, pupil: 0.62 });
      out.push(line(`M${L - 6} ${ey - 13}Q${L} ${ey - 18} ${L + 6} ${ey - 13}M${R - 6} ${ey - 13}Q${R} ${ey - 18} ${R + 6} ${ey - 13}`, brow, browW));
      if (mouth) { out.push(ink(ellipse(cx, my + 3, 4.2, 5.4), INK, 2)); out.push(fill(ellipse(cx, my + 5.6, 2.6, 1.8), PINK)); }
      break;
    default: // neutral
      eye(L, ey); eye(R, ey);
      if (mouth) out.push(line(`M${cx - 6} ${my}Q${cx} ${my + 6} ${cx + 6} ${my}`, INK, 2.8));
  }
  if (blush) out.push(fill(ellipse(L - 3, ey + 9, 4.2, 2.5), BLUSH), fill(ellipse(R + 3, ey + 9, 4.2, 2.5), BLUSH));
  return out;
}

// Shoulders every human bust shares: a rounded torso under the head.
const torso = (c, x0 = 10, x1 = 90) => ink(`M${x0} 101C${x0} 82 ${x0 + 12} 74 50 74C${x1 - 12} 74 ${x1} 82 ${x1} 101Z`, c);
const head = (cx, cy, rx, ry, skin) => [ink(ellipse(cx, cy, rx, ry), skin), fill(ellipse(cx - rx * 0.35, cy - ry * 0.4, rx * 0.3, ry * 0.2), 'rgba(255,255,255,.22)')];

// ── the characters (viewBox 0 0 100 100; light from the top-left) ─────────────────────────────────
const BUILD = {
  memo(m) {
    const skin = '#c98552';
    return [
      torso('#e8112d'),
      line('M24 82l-2 18M76 82l2 18', 'rgba(255,255,255,.35)', 3),
      ink('M35 76h30l-3 25H38Z', '#ffffff', 2.6),                                          // apron bib
      ink(rect(43, 86, 14, 9, 2), '#ffcf33', 2),                                            // pocket with a pencil
      line('M47 86l3-8', INK, 2.2),
      ink(rect(44, 64, 12, 12, 3), skin, 2.4),                                              // neck
      ink(ellipse(26, 51, 4.5, 6), skin, 2.6), ink(ellipse(74, 51, 4.5, 6), skin, 2.6),    // ears
      ...head(50, 48, 23, 22, skin),
      ink('M27 36C27 11 73 11 73 36Z', '#ffcf33'),                                          // cap
      line('M50 15v19', '#ff8a1e', 3.4),
      ink('M50 32h28c4 0 4 7-1 7H50Z', '#ff8a1e', 2.6),                                    // brim
      ink(circle(50, 14, 3.4), '#e8112d', 2),                                               // cap button
      ink(ellipse(50, 57.5, 4.4, 3.4), '#a86a3c', 2.2),                                       // nose
      ...face(m, { ey: 48.5, my: 67, gap: 9.5, brow: '#3a1c0c', browW: 3.4 }),
      ink('M35 62.5Q43 55.5 50 60.5Q57 55.5 65 62.5Q57 68 50 64Q43 68 35 62.5Z', '#4a2410', 2),  // mustache
    ];
  },
  static(m) {
    return [
      line('M16 62l-12-4 7-3-11-6M84 62l12-4-7-3 11-6', INK, 6),                           // lightning whiskers (outline)
      line('M16 62l-12-4 7-3-11-6M84 62l12-4-7-3 11-6', '#ffcf33', 3),
      ink(fuzz(50, 60, 36, 22, 6), '#9a47ff'),
      fill(fuzz(50, 60, 27, 18, 4), '#b98aff'),
      fill(ellipse(38, 44, 10, 6), 'rgba(255,255,255,.28)'),
      line('M38 26l-5-13M62 26l5-13', INK, 2.6),
      ink(circle(32.5, 12, 4), '#2ee6e6', 2), ink(circle(67.5, 12, 4), '#2ee6e6', 2),
      ...face(m, { ey: 55, my: 70, gap: 11.5, s: 1.3 }),
    ];
  },
  tally(m) {
    const skin = '#a86b45';
    return [
      torso('#2ee6e6'),
      ink('M30 76Q50 90 70 76l-4 -3Q50 84 34 73Z', '#0080a9', 2.4),                         // hoodie collar
      line('M43 82l-1 13M57 82l1 13', '#ffcf33', 3),                                       // drawstrings
      ink(rect(44, 64, 12, 12, 3), skin, 2.4),
      ink('M67 36C86 40 88 64 76 76C74 64 72 52 66 46Z', '#2b1408', 2.6),                   // ponytail
      ink(rect(66, 40, 7, 6, 2), '#ff5fa2', 2),                                             // hair tie
      ...head(50, 51, 21, 22, skin),
      fill('M30 44Q34 34 50 34Q66 34 70 44Q60 40 50 41Q40 40 30 44Z', '#2b1408'),           // fringe
      ink('M28 44C26 18 74 18 72 44C62 34 38 34 28 44Z', '#e8112d'),                        // beanie
      ink(rect(27, 38, 46, 9, 4), '#ffffff', 2.4),
      ink(circle(50, 17, 5.5), '#ffcf33', 2.4),                                             // pompom
      fill(circle(40, 62, 1.2), '#6b3a1e'), fill(circle(44, 63.5, 1.2), '#6b3a1e'), fill(circle(56, 63.5, 1.2), '#6b3a1e'), fill(circle(60, 62, 1.2), '#6b3a1e'),
      line('M72 34l10 -14', INK, 6), line('M72 34l10 -14', '#ffcf33', 3.4), fill('M81.5 20.5l3 -5 -5.5 2.5Z', INK),   // pencil behind the ear
      ...face(m, { ey: 53, my: 65, gap: 8.5 }),
    ];
  },
  quill(m) {
    const skin = '#d29a6c';
    const hair = [[50, 44, 25], [30, 40, 9], [70, 40, 9], [50, 21, 10], [36, 26, 9], [64, 26, 9], [28, 54, 7], [72, 54, 7]];
    return [
      torso('#5b0ecc'),
      ink('M32 76Q50 88 68 76l-1 9Q50 95 33 85Z', '#ff5fa2', 2.4),                          // scarf
      line('M40 82l-2 8M50 85v8M60 82l2 8', '#ffffff', 2.4),
      ...hair.map(([x, y, r]) => ink(circle(x, y, r), '#2a140c')),                          // curly hair cloud
      ...hair.map(([x, y, r]) => fill(circle(x, y, r - 1.6), '#2a140c')),
      ink(rect(44, 66, 12, 10, 3), skin, 2.4),
      ...head(50, 53, 18, 19, skin),
      line('M24 52C24 14 76 14 76 52', INK, 7.5), line('M24 52C24 14 76 14 76 52', '#2ee6e6', 4.2),   // headphones band
      ink(rect(18, 44, 12, 18, 5), '#2ee6e6', 2.6), ink(rect(70, 44, 12, 18, 5), '#2ee6e6', 2.6),
      ...face(m, { ey: 55, my: 66, gap: 7.5 }),
    ];
  },
  ohm(m) {
    return [
      ink('M12 101C12 84 24 76 50 76C76 76 88 84 88 101Z', '#8ec640'),                      // body
      ink(rect(34, 82, 32, 19, 5), '#ffcf33', 2.4),                                         // front panel
      ink(circle(42, 90, 3.6), '#e8112d', 2), ink(circle(58, 90, 3.6), '#2ee6e6', 2),
      line('M50 18V7', INK, 2.8),
      ink('M50 9C42 0 34 6 36 11C41 13 47 12 50 9Z', '#8ec640', 2.2),                        // sprout antenna
      ink('M50 9C57 1 65 5 64 10C59 12 53 12 50 9Z', '#8ec640', 2.2),
      ink(rect(16, 38, 8, 18, 3), '#ff8a1e', 2.4), ink(rect(76, 38, 8, 18, 3), '#ff8a1e', 2.4),   // ear bolts
      ink(rect(22, 17, 56, 56, 14), '#f4f6fb'),                                             // head box
      fill(rect(27, 21, 20, 7, 3), 'rgba(255,255,255,.9)'),
      ink(circle(50, 46, 21), '#5f5f6b', 2.6),                                              // round door face
      ink(circle(50, 46, 17), '#2ee6e6', 2),
      fill(ellipse(43, 38, 6, 3.4), 'rgba(255,255,255,.55)'),
      ...face(m, { ey: 44, my: 53, gap: 7, s: 0.85, blush: true }),
    ];
  },
  // Keeper Wren: the old lighthouse keeper who minds the harbor library. Silver bun with a red pencil through it,
  // round reading glasses, a navy keeper's coat with brass buttons, a yellow knit scarf, a brass key on a cord.
  wren(m) {
    const skin = '#a8724e', hair = '#dfe3ec';
    return [
      torso('#26407a'),
      line('M30 84l-3 17M70 84l3 17', 'rgba(255,255,255,.3)', 3),
      ink('M40 75L50 92L60 75Z', '#ffffff', 2.4),                                         // shirt collar
      ink(circle(42, 96, 2.6), '#ffcf33', 1.8), ink(circle(58, 96, 2.6), '#ffcf33', 1.8),  // brass buttons
      line('M43 78Q50 90 57 78', INK, 1.6),                                              // key cord
      ink('M47.5 86h5v5.5h-5Z', '#ffcf33', 1.6), line('M50 91.5v5M50 94h2.4', INK, 1.8), // the lighthouse key
      ink('M28 75Q50 86 72 75l-2 7Q50 93 30 82Z', '#ffcf33', 2.4),                       // knit scarf
      line('M36 80l2 4M44 83l1 4M56 83l-1 4M64 80l-2 4', '#d9a400', 2),
      ink(rect(44, 64, 12, 12, 3), skin, 2.4),
      line('M36 17l28 6', INK, 6), line('M36 17l28 6', '#ffcf33', 3.6),                   // pencil through the bun
      fill('M64.5 23.1l4.6 1-4.2 2.2z', INK),
      ink(circle(50, 21, 10), hair),                                                     // bun
      line('M44 16q6 -4 12 0M43 22q7 4 14 0', '#b7bdc9', 1.8),
      ink('M28 52C25 24 75 24 72 52Z', hair),                                            // hair behind
      ink(ellipse(28.5, 54, 4.2, 5.6), skin, 2.6), ink(ellipse(71.5, 54, 4.2, 5.6), skin, 2.6),
      ...head(50, 53, 20.5, 21, skin),
      ink('M29.5 49C31 34 69 34 70.5 49C64 40 57 38 50 41C43 38 36 40 29.5 49Z', hair, 2.2), // swept fringe
      ink(ellipse(50, 60.5, 3.4, 2.6), '#8a5636', 1.8),                                  // nose
      ...face(m, { ey: 53, my: 66, gap: 8.5, brow: '#9aa0ad', browW: 3 }),
      line(circle(41.5, 53, 7.4), INK, 2.4), line(circle(58.5, 53, 7.4), INK, 2.4),      // round glasses
      line('M48.9 52q1.1 -1.6 2.2 0M34.1 52l-5.4 -1.6M65.9 52l5.4 -1.6', INK, 2.2),
      line('M33 63q1.5 3 0 6M67 63q-1.5 3 0 6', 'rgba(31,26,46,.28)', 1.6),             // smile lines
    ];
  },
  you(m) {
    const skin = '#b07a52';
    return [
      torso('#ff8a1e'),
      ink('M38 76h24l-2 12H40Z', '#bf590e', 2.2),                                           // hoodie pocket top
      line('M44 80l-2 14M56 80l2 14', '#ffffff', 2.6),                                     // hoodie strings
      ink('M22 62C18 18 82 18 78 62C78 76 22 76 22 62Z', '#ff8a1e'),                        // hood
      fill('M28 60C26 30 74 30 72 60Z', '#bf590e'),
      ...head(50, 54, 18, 19, skin),
      ink('M32 48C34 34 66 34 68 48C60 42 40 42 32 48Z', '#2a1408', 2.2),                   // fringe
      ...face(m, { ey: 55, my: 66, gap: 7.5 }),
    ];
  },
};

// Quest scripts use many mood words ("excited", "sly", "counting"). Each maps onto one of the six faces.
export const MOOD_ALIAS = Object.freeze({
  happy: 'happy', delighted: 'happy', pleased: 'happy', excited: 'happy', amused: 'happy', warm: 'happy', kind: 'happy',
  gentle: 'happy', hopeful: 'happy', daring: 'happy', brave: 'happy', cheer: 'happy', polite: 'happy', sly: 'happy',
  proud: 'proud', puzzled: 'puzzled', thinking: 'puzzled', wondering: 'puzzled', curious: 'puzzled', counting: 'puzzled',
  explaining: 'neutral', calm: 'neutral', whisper: 'neutral', action: 'neutral', crackle: 'surprised',
  worried: 'worried', shy: 'worried', sad: 'worried', surprised: 'surprised', startled: 'surprised',
});
/** Any mood word → one of MOODS. */
export const moodOf = (mood) => (MOODS.includes(mood) ? mood : MOOD_ALIAS[String(mood || '').toLowerCase()] || 'neutral');

// Cache the layer lists per character + mood: portraits are drawn every frame in games.
const cache = new Map();
function layers(who, mood) {
  const m = moodOf(mood);
  const key = who + ':' + m;
  if (!cache.has(key)) cache.set(key, BUILD[who] ? BUILD[who](m) : null);
  return cache.get(key);
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * An inline <svg> string.
 * opts: { size = 120, title (accessible name; default "Name, mood"), bg (circle color, true = the cast color, or false),
 *         clip (true = round bust cut-out, false = the whole bust with a flat bottom) }
 */
export function portrait(who, mood = 'neutral', { size = 120, title, bg = true, clip = true } = {}) {
  const info = CAST[who] || { name: String(who || '?'), color: '#9a47ff' };
  const label = title || `${info.name}${mood && mood !== 'neutral' ? ', ' + mood : ''}`;
  const ls = layers(who, mood);
  let body;
  if (ls) {
    body = ls.map((l) => `<path${l.cls ? ` class="${l.cls}"` : ''} d="${l.d}" fill="${l.fill}"${l.stroke ? ` stroke="${l.stroke}" stroke-width="${l.sw}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`).join('');
  } else {
    body = `<circle cx="50" cy="52" r="36" fill="${info.color}" stroke="${INK}" stroke-width="3"/>` +
      `<text x="50" y="66" text-anchor="middle" font-family="Bungee, Arial Black, sans-serif" font-size="40" fill="${INK}">${esc(info.name.charAt(0).toUpperCase())}</text>`;
  }
  const backdrop = bg ? `<circle cx="50" cy="54" r="46" fill="${typeof bg === 'string' ? bg : info.color}" opacity=".3"/>` : '';
  const defs = clip ? `<defs><clipPath id="cp-${esc(who)}"><circle cx="50" cy="54" r="46"/><rect x="0" y="0" width="100" height="54"/></clipPath></defs>` : '';
  return `<svg class="cast-portrait cast-portrait--${esc(who)}" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${esc(label)}" overflow="visible">` +
    `${defs}${backdrop}<g class="cast-head"${clip ? ` clip-path="url(#cp-${esc(who)})"` : ''}>${body}</g></svg>`;
}

/** A small name chip (HTML string): a colored dot + the name. Works without any CSS file. */
export function chip(who) {
  const info = CAST[who] || { name: String(who || '?'), color: '#9a47ff' };
  return `<span class="cast-chip" data-who="${esc(who)}" style="display:inline-flex;align-items:center;gap:.4em;padding:2px 12px 2px 4px;` +
    `border-radius:999px;background:${info.color};color:${INK};font-family:'Fjalla One','Arial Narrow',sans-serif;font-size:16px;letter-spacing:.04em;text-transform:uppercase">` +
    `<span aria-hidden="true" style="display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:${INK};color:${info.color};font-size:12px">` +
    `${esc(info.name.charAt(0))}</span>${esc(info.name)}</span>`;
}

const pathCache = new Map();
const p2d = (d) => { let p = pathCache.get(d); if (!p) { p = new Path2D(d); pathCache.set(d, p); } return p; };

/**
 * Draw a portrait on a canvas. (x, y) is the CENTRE, size the height in canvas units.
 * Accepts drawTo(ctx, who, x, y, size, mood) (what the kit calls) or drawTo(ctx, who, mood, x, y, size).
 * Returns false for an unknown character so the caller can draw its own fallback.
 */
export function drawTo(ctx, who, a, b, c, d) {
  let mood, x, y, size;
  if (typeof a === 'string') { mood = a; x = b; y = c; size = d; } else { x = a; y = b; size = c; mood = d; }
  const ls = layers(who, mood);
  if (!ls || typeof Path2D === 'undefined') return false;
  const s = (Number(size) || 96) / 100;
  ctx.save();
  ctx.translate(x - 50 * s, y - 50 * s);
  ctx.scale(s, s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const l of ls) {
    const p = p2d(l.d);
    if (l.fill && l.fill !== 'none') { ctx.fillStyle = l.fill; ctx.fill(p); }
    if (l.stroke) { ctx.strokeStyle = l.stroke; ctx.lineWidth = l.sw; ctx.stroke(p); }
  }
  ctx.restore();
  return true;
}

export default { CAST, MOODS, MOOD_ALIAS, moodOf, portrait, chip, drawTo };
