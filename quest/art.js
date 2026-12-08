// MAKEY MAKEY WORLD — quest/art.js
// The Quest Runner's pictures, as inline SVG strings (docs/design/07 v3 brand: flat candy colors, thick ink
// outlines, motion that explains). Everything is our own drawing; nothing is fetched.
//
//   backdrop(pathway)        the SCENE comic-panel location (the Lot at dusk, Angle Park, Story Harbor, Spark Works)
//   stepArt(text)            { kind, svg } — an animated picture for one BUILD step, picked from the step's words
//                            (kind 'board' means "show the real wiring diagram instead")
//   pitArt(), noKitArt(), worldArt(glyph), whyArt(), burst(text, fill)
//
// Animation lives in runner.css (.qa-* classes). Every animated part's RESTING state is the explaining state
// (finger pressed, pad lit, clip bitten), so prefers-reduced-motion — which turns animation off — still explains.

// The Makey Makey clip palette (docs/design/08 §5); CYAN is the world's sky blue, PINK is red's hi step, PURPLE (the
// old name, kept for the step pictures) is now green's shade step.
const INK = '#1f1a2e', RED = '#e8112d', REDD = '#b80c22', LIME = '#8be12a', YEL = '#ffd21a', CYAN = '#39c8ff', GREEN = '#00b85c',
  PINK = '#ff5068', ORANGE = '#ff6a13', PURPLE = '#00873f', FOIL = '#d8f6ff', FOIL2 = '#c5c9ce', CARD = '#d9a866', CARD2 = '#b9874a';
const SKIN = ['#c98552', '#8d5a3b', '#e0b48a'];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const svg = (body, vb = '0 0 600 420', cls = 'qa') => `<svg class="${cls}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">${body}</svg>`;
const T = (x, y, s = 1, r = 0) => `transform="translate(${x} ${y})${s !== 1 ? ` scale(${s})` : ''}${r ? ` rotate(${r})` : ''}"`;
const star4 = (x, y, r, fill = '#fff', cls = '') => `<path class="${cls}" d="M${x} ${y - r}Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z" fill="${fill}"/>`;

// ── shared props ─────────────────────────────────────────────────────────────────────────────────────
// A Makey Makey (front), 300 × 180 local units. lit: pad names drawn glowing (with class qa-glow so they pulse).
const PADS = { up: [75, 50, 15], down: [75, 118, 15], left: [41, 84, 15], right: [109, 84, 15], space: [190, 84, 25], click: [252, 84, 25] };
function board({ lit = [], earthLit = false, glowCls = 'qa-glow' } = {}) {
  let s = `<rect x="6" y="8" width="300" height="180" rx="24" fill="${INK}"/>` +
    `<rect width="300" height="180" rx="24" fill="${RED}" stroke="${INK}" stroke-width="5"/>` +
    `<rect x="9" y="9" width="282" height="162" rx="17" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="2.5"/>` +
    `<path d="M60 26h30v43h43v30h-43v43h-30v-43h-43v-30h43z" fill="${REDD}" stroke="${INK}" stroke-width="2.5"/>` +
    `<text x="221" y="34" text-anchor="middle" font-family="Bungee" font-size="15" fill="#fff">MAKEY MAKEY</text>`;
  for (const [k, [x, y, r]] of Object.entries(PADS)) {
    s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${FOIL}" stroke="${INK}" stroke-width="3.5"/>`;
    if (lit.includes(k)) s += `<circle class="${glowCls}" cx="${x}" cy="${y}" r="${r + 1}" fill="${YEL}" stroke="${INK}" stroke-width="3.5"/><circle class="${glowCls}" cx="${x}" cy="${y}" r="${r + 12}" fill="none" stroke="${YEL}" stroke-width="5" opacity=".7"/>`;
    const lab = { up: '↑', down: '↓', left: '←', right: '→', space: 'SPACE', click: 'CLICK' }[k];
    s += `<text x="${x}" y="${y + (lab.length > 1 ? 4.5 : 7)}" text-anchor="middle" font-family="${lab.length > 1 ? 'Fjalla One' : 'Lexend'}" font-weight="800" font-size="${lab.length > 1 ? 13 : 20}" fill="${INK}">${lab}</text>`;
  }
  s += `<rect x="30" y="140" width="240" height="28" rx="14" fill="#7d0718" stroke="${INK}" stroke-width="3"/>`;
  if (earthLit) s += `<rect class="${glowCls}" x="30" y="140" width="240" height="28" rx="14" fill="${YEL}" stroke="${INK}" stroke-width="3"/>`;
  for (let i = 0; i < 6; i++) s += `<circle cx="${55 + i * 38}" cy="154" r="6" fill="${INK}" stroke="#9be7ff" stroke-width="2.5"/>`;
  s += `<text x="150" y="135" text-anchor="middle" font-family="Fjalla One" font-size="14" fill="#fff" letter-spacing="2">EARTH</text>`;
  return s;
}
// A small board in a corner, so every wire visibly goes somewhere. Returns { svg, space: [x, y], earth: [x, y] }.
function mini(x, y, s = 0.6, lit = []) {
  return { svg: `<g ${T(x, y, s)}>${board({ lit, glowCls: 'qa-glow' })}</g>`, pad: (k) => [x + PADS[k][0] * s, y + (PADS[k][1] + PADS[k][2] * 0.6) * s], earth: [x + 150 * s, y + 160 * s] };
}
// A pointing hand, fingertip at (0, 0), arm coming from above. Rotate it to come from anywhere.
function finger(skin = SKIN[0], sleeve = CYAN) {
  // The index finger sits right beside the thumb (a clear "pointing" hand); curled fingers show as bumps.
  return `<g transform="translate(14 0)"><rect x="-30" y="-230" width="52" height="128" rx="14" fill="${sleeve}" stroke="${INK}" stroke-width="4.5"/>` +
    `<rect x="-34" y="-118" width="60" height="22" rx="10" fill="#fff" stroke="${INK}" stroke-width="4"/>` +
    `<rect x="-32" y="-100" width="58" height="50" rx="20" fill="${skin}" stroke="${INK}" stroke-width="4.5"/>` +
    `<circle cx="-2" cy="-50" r="9" fill="${skin}" stroke="${INK}" stroke-width="4"/><circle cx="14" cy="-52" r="9" fill="${skin}" stroke="${INK}" stroke-width="4"/>` +
    `<rect x="-32" y="-104" width="58" height="46" rx="20" fill="${skin}"/>` +
    `<ellipse cx="-34" cy="-74" rx="10" ry="15" fill="${skin}" stroke="${INK}" stroke-width="4" transform="rotate(-20 -34 -74)"/>` +
    `<rect x="-24" y="-66" width="20" height="68" rx="10" fill="${skin}" stroke="${INK}" stroke-width="4.5"/>` +
    `<path d="M2 -78h14M2 -66h14" stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity=".5"/>` +
    `<ellipse cx="-14" cy="-8" rx="5" ry="4" fill="rgba(255,255,255,.45)"/></g>`;
}
// An open hand, palm facing us, wrist at (0, 0), fingers up.
function palm(skin = SKIN[0], sleeve = CYAN) {
  const f = [[-24, 40], [-9, 48], [6, 46], [20, 36]].map(([x, h]) => `<rect x="${x - 6.5}" y="${-58 - h}" width="13" height="${h + 14}" rx="6.5" fill="${skin}" stroke="${INK}" stroke-width="4"/>`).join('');
  return `<g><rect x="-28" y="10" width="56" height="140" rx="14" fill="${sleeve}" stroke="${INK}" stroke-width="4.5"/>${f}` +
    `<ellipse cx="-38" cy="-26" rx="10" ry="20" fill="${skin}" stroke="${INK}" stroke-width="4" transform="rotate(-35 -38 -26)"/>` +
    `<rect x="-32" y="-62" width="64" height="74" rx="22" fill="${skin}" stroke="${INK}" stroke-width="4.5"/>` +
    `<path d="M-14 -20q10 8 24 0" stroke="${INK}" stroke-width="3" fill="none" opacity=".4"/></g>`;
}
// An alligator clip, jaws at (0, 0) pointing down, rubber boot above.
function gator(color = YEL) {
  return `<g><rect x="-14" y="-82" width="28" height="56" rx="10" fill="${color}" stroke="${INK}" stroke-width="4"/>` +
    `<path d="M-8 -70h16M-8 -60h16M-8 -50h16" stroke="rgba(0,0,0,.22)" stroke-width="3"/>` +
    `<path d="M-12 -28h24l-4 16h-16z" fill="#9be7ff" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>` +
    `<path d="M-10 -13l4 10 2-6 4 8 4-8 2 6 4-10z" fill="#d8f6ff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></g>`;
}
const wire = (d, color = YEL, cls = '') => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path class="${cls}" d="${d}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"/>`;
const foilSq = (x, y, w, h, label = '', cls = '') => `<g class="${cls}"><path d="M${x} ${y + 6}l${w * 0.3} -6 ${w * 0.35} 4 ${w * 0.35} -4v${h - 4}l${-w * 0.3} 5 ${-w * 0.4} -4 ${-w * 0.3} 3z" fill="${FOIL}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
  `<path d="M${x + w * 0.15} ${y + h * 0.3}l${w * 0.25} ${h * 0.12} ${w * 0.3} ${-h * 0.1}M${x + w * 0.2} ${y + h * 0.7}l${w * 0.3} ${-h * 0.1} ${w * 0.3} ${h * 0.12}" stroke="${FOIL2}" stroke-width="3" fill="none"/>` +
  `<path d="M${x + 8} ${y + 14}l${w * 0.22} -4" stroke="#fff" stroke-width="5" stroke-linecap="round"/>` +
  (label ? labelTag(x + w / 2, y + h + 12, label) : '') + '</g>';
const labelTag = (cx, y, label, cls = '') => { const w = Math.max(92, label.length * 21 + 18); return `<g class="${cls}"><rect x="${cx - w / 2}" y="${y}" width="${w}" height="38" rx="8" fill="#fff" stroke="${INK}" stroke-width="3.5"/><text x="${cx}" y="${y + 28}" text-anchor="middle" font-family="Bungee" font-size="${label.length > 7 ? 19 : 22}" fill="${INK}">${esc(label)}</text></g>`; };
const cardboard = (x, y, w, h) => `<rect x="${x + 8}" y="${y + 8}" width="${w}" height="${h}" rx="14" fill="${INK}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${CARD}" stroke="${INK}" stroke-width="5"/>` +
  `<path d="M${x + 20} ${y + h * 0.25}h${w * 0.2}M${x + w * 0.6} ${y + h * 0.82}h${w * 0.25}" stroke="${CARD2}" stroke-width="4" stroke-linecap="round"/>`;
const tape = (x, y, w, r = 0, cls = 'qa-slap') => `<g transform="rotate(${r} ${x} ${y})"><rect class="${cls}" x="${x}" y="${y}" width="${w}" height="22" rx="3" fill="rgba(255,243,184,.85)" stroke="${INK}" stroke-width="2.5"/></g>`;
const spark = (d, cls = 'qa-spark') => `<path d="${d}" fill="none" stroke="${YEL}" stroke-width="9" stroke-dasharray="10 16" stroke-linecap="round" opacity=".55"/>` +
  `<path class="${cls}" d="${d}" pathLength="1000" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/><path class="${cls}" d="${d}" pathLength="1000" fill="none" stroke="${YEL}" stroke-width="7" stroke-linecap="round"/>`;
// The computer's monitor shows the on-screen board (the runner's live board), with the pressed pad lit (review P2-6).
const screen = (x, y, glyph = 'SPACE', cls = 'qa-glow') => {
  const k = String(glyph).toLowerCase(), key = PADS[k] ? k : 'space';
  return `<g ${T(x, y)}><rect x="-70" y="-50" width="140" height="96" rx="12" fill="#3f444b" stroke="${INK}" stroke-width="5"/>` +
    `<rect x="-60" y="-40" width="120" height="76" rx="6" fill="#fff8f6"/>` +
    `<g ${T(-51, -32, 0.34)}>${board({ lit: [key], glowCls: cls })}</g>` +
    `<path d="M-20 46l-8 22h56l-8-22z" fill="#3f444b" stroke="${INK}" stroke-width="4"/></g>`;
};
// A USB cable from the board's top edge into the monitor (so "plug in" is in the picture).
const usb = (d) => wire(d, '#5f5f6b');
// A clothespin telegraph key, side view, placed with its spring at (x, y), scale s: jaws at the left, handles at the
// right, each handle end wrapped in foil with a tab (top tab up, bottom tab down). a > 0 squeezes the handles shut
// (foil meets foil, the jaws open); a < 0 is the key at rest. Returns { svg, top, bot } (the tabs' tips, in place).
function pinAt(x, y, s = 1, { a = 2, squeeze = false, fingers = false } = {}) {
  const g = 8, WOOD = '#f0cf98';
  const rot = (px, py, d) => { const r = d * Math.PI / 180; return [px * Math.cos(r) - py * Math.sin(r), px * Math.sin(r) + py * Math.cos(r)]; };
  const stick = (top) => { const sy = top ? -g - 22 : g;
    return `<rect x="152" y="${top ? sy - 38 : sy + 16}" width="24" height="44" rx="4" fill="${FOIL}" stroke="${INK}" stroke-width="4"/>` +
      `<rect x="-180" y="${sy}" width="410" height="22" rx="8" fill="${WOOD}" stroke="${INK}" stroke-width="4.5"/>` +
      `<path d="M-150 ${sy + 8}h90M10 ${sy + 14}h100" stroke="${CARD2}" stroke-width="3" stroke-linecap="round"/>` +
      `<path d="${[-172, -162, -152, -142].map((jx) => `M${jx} ${top ? sy + 22 : sy}v${top ? -7 : 7}`).join('')}" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M-44 ${top ? sy + 22 : sy}l14 ${top ? -9 : 9} 14 ${top ? 9 : -9}" fill="${CARD}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<rect x="146" y="${sy - 4}" width="88" height="30" rx="6" fill="${FOIL}" stroke="${INK}" stroke-width="4"/>` +
      `<path d="M158 ${sy + 4}l20 6 24-6 20 6M160 ${sy + 18}l24 -5 22 5" stroke="${FOIL2}" stroke-width="3" fill="none"/>`; };
  const tip = (px, py, d) => { const [u, v] = rot(px, py, d); return [+(x + u * s).toFixed(1), +(y + v * s).toFixed(1)]; };
  const press = fingers ? `<g ${T(212, -g - 26)}>${finger(SKIN[0], CYAN)}</g>` : '';
  const thumb = fingers ? `<g ${T(212, g + 26)}><g transform="rotate(180)">${finger(SKIN[0], CYAN)}</g></g>` : '';
  const shut = a > 0 ? `<g class="qa-glow"><ellipse cx="190" cy="0" rx="56" ry="12" fill="${YEL}"/><path d="M246 -12l16 -12M250 0h22M246 12l16 12" stroke="${YEL}" stroke-width="6" stroke-linecap="round"/></g>` : '';
  const svgOut = `<g ${T(x, y, s)}><g transform="rotate(${-a})">${stick(false)}${thumb}</g>` +
    `<g transform="rotate(${a})"><g class="${squeeze ? 'qa-squeeze' : ''}">${stick(true)}${press}</g></g>` + shut +
    `<circle r="15" fill="none" stroke="${INK}" stroke-width="10"/><circle r="15" fill="none" stroke="#c5c9ce" stroke-width="4"/><path d="M-15 0h30" stroke="${INK}" stroke-width="3"/></g>`;
  return { svg: svgOut, top: tip(164, -g - 56, a), bot: tip(164, g + 56, -a) };
}

// ── SCENE backdrops (1280 × 640; characters stand on the bottom ~25%) ──────────────────────────────
// Daylight, like the 3D world (docs/design/08 §4–6): the world's candy sky, white clouds with an ink line, and
// each district's own board on the ground: the Lot's pink tray with circuit traces, Angle Park's orange graph
// paper and skate ramps, Story Harbor's banana pier over cyan water, Spark Works' green circuit lawn.
const SKY = ['#39c8ff', '#9be7ff', '#ffe3f1'];
function sky(id) {
  return `<defs><linearGradient id="qa-sky-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${SKY[0]}"/><stop offset=".62" stop-color="${SKY[1]}"/><stop offset="1" stop-color="${SKY[2]}"/></linearGradient></defs>` +
    `<rect width="1280" height="640" fill="url(#qa-sky-${id})"/>`;
}
function cloud(x, y, s = 1, cls = 'qa-drift') {
  return `<g class="${cls}"><g ${T(x, y, s)}><path d="M0 40c-30 0-30-38 0-36 6-26 50-28 60-4 22-14 52 2 44 26 22 4 18 24 0 24H0c-10 0-10-10 0-10z" fill="#fff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/></g></g>`;
}
const sun = (x, y, r = 54) => `<g class="qa-spin-slow">${Array.from({ length: 12 }, (_, i) => `<path d="M${x} ${y}l${(Math.cos(i * Math.PI / 6) * (r + 36)).toFixed(1)} ${(Math.sin(i * Math.PI / 6) * (r + 36)).toFixed(1)}" stroke="${YEL}" stroke-width="10" stroke-linecap="round"/>`).join('')}</g>` +
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${YEL}" stroke="${INK}" stroke-width="5"/>`;
// A district board: a raised tray in its ground tint with its traces, an ink edge and a rim in the district color.
function tray(y, tint, trace, rim, pattern) {
  return `<rect y="${y - 14}" width="1280" height="${654 - y}" fill="${rim}" stroke="${INK}" stroke-width="5"/>` +
    `<rect y="${y}" width="1280" height="${640 - y}" fill="${tint}" stroke="${INK}" stroke-width="4"/>` + pattern;
}
const graph = (y, c) => Array.from({ length: 33 }, (_, i) => `<path d="M${i * 40} ${y}v${640 - y}" stroke="${c}" stroke-width="${i % 4 ? 2 : 4}"/>`).join('') +
  Array.from({ length: 6 }, (_, i) => `<path d="M0 ${y + 20 + i * 40}h1280" stroke="${c}" stroke-width="${i % 4 ? 2 : 4}"/>`).join('');
const traces = (y, c, tint) => [[60, 30, 220, 30, 260, 70, 420, 70], [520, 50, 700, 50, 740, 20, 900, 20], [960, 80, 1100, 80, 1140, 40, 1260, 40], [120, 120, 300, 120, 330, 150, 520, 150], [780, 130, 1000, 130]]
  .map((p) => { const pts = p.map((v, i) => (i % 2 ? y + v : v)); let d = '';
    for (let i = 0; i < pts.length; i += 2) d += (i ? 'L' : 'M') + pts[i] + ' ' + pts[i + 1];
    return `<path d="${d}" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<circle cx="${pts[0]}" cy="${pts[1]}" r="10" fill="${tint}" stroke="${c}" stroke-width="6"/><circle cx="${pts[pts.length - 2]}" cy="${pts[pts.length - 1]}" r="9" fill="${c}"/>`; }).join('');
function bulbs(y0, y1, n, cls) {   // a string of party lights: some popped (grey), some lit
  let s = `<path d="M0 ${y0}Q640 ${y1 + 60} 1280 ${y0}" fill="none" stroke="${INK}" stroke-width="4"/>`;
  for (let i = 1; i < n; i++) {
    const t = i / n, x = 1280 * t, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y1 + 60) + t * t * y0;
    const on = i % 3 !== 1;
    s += `<g ${T(x, y + 4)}><rect x="-6" y="-2" width="12" height="10" rx="2" fill="${INK}"/>` +
      `<ellipse class="${on ? cls + ' qa-d' + (i % 4) : ''}" cx="0" cy="20" rx="11" ry="14" fill="${on ? [YEL, RED, ORANGE, LIME][i % 4] : '#c5c9ce'}" stroke="${INK}" stroke-width="3.5"/></g>`;
  }
  return s;
}
const tree = (x, y, s = 1) => `<g ${T(x, y, s)}><rect x="-10" y="0" width="20" height="90" fill="#b9793f" stroke="${INK}" stroke-width="4"/><circle cy="-30" r="62" fill="${LIME}" stroke="${INK}" stroke-width="5"/><circle cx="-18" cy="-50" r="16" fill="#b6f25c"/></g>`;
const toyCar = (x, y, c, s = 1) => `<g ${T(x, y, s)}><rect x="6" y="8" width="150" height="62" rx="18" fill="${INK}"/><rect width="150" height="62" rx="18" fill="${c}" stroke="${INK}" stroke-width="5"/>` +
  `<rect x="34" y="-30" width="84" height="36" rx="10" fill="#fff" stroke="${INK}" stroke-width="5"/><rect x="44" y="-22" width="28" height="22" rx="4" fill="${CYAN}"/><rect x="80" y="-22" width="28" height="22" rx="4" fill="${CYAN}"/>` +
  `<circle cx="34" cy="64" r="17" fill="${INK}"/><circle cx="118" cy="64" r="17" fill="${INK}"/></g>`;
const BACKDROPS = {
  start() {   // the Lot by day: Memo's taco truck on the pink parking tray, toy cars, a popped string of lights
    return sky('start') + sun(1150, 110, 46) + cloud(180, 90, 1) + cloud(720, 60, .8, 'qa-drift qa-d2') +
      `<rect x="0" y="300" width="420" height="160" rx="18" fill="#fff" stroke="${INK}" stroke-width="5"/>` +
      [30, 110, 190, 270, 350].map((x) => `<rect x="${x}" y="340" width="50" height="40" rx="20" fill="${CYAN}" stroke="${INK}" stroke-width="4"/>`).join('') +
      `<rect x="40" y="300" width="340" height="22" fill="${RED}" stroke="${INK}" stroke-width="4"/>` +
      `<rect x="930" y="290" width="350" height="170" rx="18" fill="${ORANGE}" stroke="${INK}" stroke-width="5"/>` +
      [960, 1040, 1120, 1200].map((x) => `<rect x="${x}" y="330" width="50" height="40" rx="6" fill="#fff" stroke="${INK}" stroke-width="4"/>`).join('') +
      tray(470, '#ffd6d0', '#ffb0b6', RED, traces(470, '#ffb0b6', '#ffd6d0') + `<path d="M0 560h1280" stroke="#fff" stroke-width="26"/><path d="M0 560h1280" stroke="#c5c9ce" stroke-width="4" stroke-dasharray="40 30"/>`) +
      toyCar(60, 500, YEL, .8) + toyCar(1080, 500, GREEN, .8) +
      // the truck
      `<g ${T(472, 323, 0.7)}>` +
        `<rect x="14" y="20" width="480" height="230" rx="26" fill="${INK}"/>` +
        `<rect width="480" height="230" rx="26" fill="${RED}" stroke="${INK}" stroke-width="6"/>` +
        `<rect y="176" width="480" height="20" fill="#fff" stroke="${INK}" stroke-width="4"/>` +
        `<rect x="60" y="58" width="250" height="104" rx="10" fill="#fff" stroke="${INK}" stroke-width="5"/>` +
        `<rect x="76" y="118" width="218" height="44" fill="#ffe3c2" stroke="${INK}" stroke-width="4"/>` +
        `<path d="M44 56h282l-14 -36H58z" fill="#fff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
        [0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M${62 + i * 37} 20h20l-2 36h-26z" fill="${RED}"/>`).join('') +
        `<path d="M44 56h282l-14 -36H58z" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
        `<rect x="348" y="40" width="112" height="90" rx="14" fill="${CYAN}" stroke="${INK}" stroke-width="5"/><path d="M362 54l30 0-22 30" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".7"/>` +
        `<rect x="90" y="-62" width="200" height="62" rx="12" fill="${YEL}" stroke="${INK}" stroke-width="5"/>` +
        `<text x="190" y="-18" text-anchor="middle" font-family="Bungee" font-size="36" fill="${RED}">TACOS</text>` +
        `<circle cx="100" cy="236" r="40" fill="${INK}"/><circle cx="100" cy="236" r="16" fill="#c5c9ce"/>` +
        `<circle cx="390" cy="236" r="40" fill="${INK}"/><circle cx="390" cy="236" r="16" fill="#c5c9ce"/>` +
      `</g>` + bulbs(40, 120, 16, 'qa-bulb');
  },
  math() {   // Angle Park: orange graph-paper board, skate ramps, the blank scoreboard, pennants, lollipop trees
    let flags = `<path d="M0 60Q640 150 1280 60" fill="none" stroke="${INK}" stroke-width="4"/>`;
    for (let i = 1; i < 18; i++) {
      const t = i / 18, x = 1280 * t, y = (1 - t) * (1 - t) * 60 + 2 * (1 - t) * t * 150 + t * t * 60;
      flags += `<path d="M${x - 18} ${y}h36l-18 36z" fill="${[RED, YEL, ORANGE, LIME, '#fff'][i % 5]}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>`;
    }
    const ramp = (x, y, w, h, flip = false) => `<g transform="translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}"><path d="M0 0V${-h}q0 ${h * 0.9} ${w} ${h}z" fill="${ORANGE}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M-6 ${-h}h14" stroke="#fff" stroke-width="9" stroke-linecap="round"/><path d="M-6 ${-h}h14" stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity=".5"/></g>`;
    return sky('math') + sun(150, 120) + cloud(360, 120, 1) + cloud(980, 150, .8, 'qa-drift qa-d2') +
      tree(60, 410) + tree(190, 440, .8) + tree(1120, 420, 1.05) + tree(1236, 450, .8) +
      // scoreboard (a big flip toy: white flaps, waiting for numbers)
      `<g ${T(497, 252, 0.72)}><rect x="160" y="210" width="24" height="120" fill="#9ea3a8" stroke="${INK}" stroke-width="4"/><rect x="216" y="210" width="24" height="120" fill="#9ea3a8" stroke="${INK}" stroke-width="4"/>` +
        `<rect x="10" y="10" width="400" height="210" rx="18" fill="${INK}"/><rect width="400" height="210" rx="18" fill="${RED}" stroke="${INK}" stroke-width="6"/>` +
        `<rect x="22" y="56" width="356" height="130" rx="10" fill="#fff" stroke="${INK}" stroke-width="4"/>` +
        `<text x="200" y="40" text-anchor="middle" font-family="Bungee" font-size="28" fill="#fff">SCORE</text>` +
        [0, 1, 2, 3].map((i) => `<rect x="${40 + i * 84}" y="72" width="68" height="98" rx="8" fill="#e3e6ec" stroke="${INK}" stroke-width="3"/><path d="M${40 + i * 84} 121h68" stroke="#c5c9ce" stroke-width="3"/><text x="${74 + i * 84}" y="150" text-anchor="middle" font-family="Bungee" font-size="66" fill="#c5c9ce">8</text>`).join('') +
      `</g>` +
      tray(470, '#ffe3c2', '#ffc890', ORANGE, graph(470, '#ffc890')) +
      ramp(250, 470, 120, 90) + ramp(1030, 470, 120, 90, true) + ramp(620, 472, 70, 40) + flags;
  },
  ela() {   // Story Harbor by day: the banana pier over cyan water, the lighthouse, the radio boat
    const planks = Array.from({ length: 16 }, (_, i) => `<path d="M${i * 86} 530v120" stroke="${'#e0a400'}" stroke-width="4"/>`).join('') +
      `<path d="M0 590h1280" stroke="#e0a400" stroke-width="3"/>` + Array.from({ length: 15 }, (_, i) => `<circle cx="${43 + i * 86}" cy="560" r="4" fill="#9a6a00"/>`).join('');
    return sky('ela') + sun(1040, 120, 50) + cloud(420, 70, .9) + cloud(760, 150, .7, 'qa-drift qa-d2') +
      // lighthouse (a toy: white with red rings, banana lamp)
      `<g ${T(170, 160)}>` +
        `<path d="M10 70h60l16 250H-6z" fill="#fff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
        `<path d="M6 130h68l4 50H2zM-1 230h82l4 50H-5z" fill="${RED}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
        `<rect x="14" y="24" width="52" height="46" rx="6" fill="${YEL}" stroke="${INK}" stroke-width="5"/><path d="M6 24h68l-34-30z" fill="${RED}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/></g>` +
      `<rect y="420" width="1280" height="120" fill="#2ee6e6" stroke="${INK}" stroke-width="4"/>` +
      `<g class="qa-wave">${Array.from({ length: 18 }, (_, i) => `<path d="M${i * 80 - 80} 450q20 -14 40 0t40 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M${i * 80 - 40} 490q20 -14 40 0t40 0" fill="none" stroke="#9be7ff" stroke-width="5" stroke-linecap="round"/>`).join('')}</g>` +
      // the radio boat
      `<g class="qa-bob"><g ${T(470, 300)}>` +
        `<path d="M0 120h340l-40 70H40z" fill="${RED}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><rect y="112" width="340" height="16" fill="#fff" stroke="${INK}" stroke-width="4"/>` +
        `<rect x="70" y="30" width="170" height="86" rx="12" fill="#fff" stroke="${INK}" stroke-width="5"/>` +
        `<circle cx="112" cy="72" r="20" fill="${CYAN}" stroke="${INK}" stroke-width="5"/><circle cx="194" cy="72" r="20" fill="${CYAN}" stroke="${INK}" stroke-width="5"/>` +
        `<path d="M220 30V-70" stroke="${INK}" stroke-width="7"/><circle cx="220" cy="-76" r="10" fill="${YEL}" stroke="${INK}" stroke-width="4"/>` +
        `<g class="qa-pulse"><path d="M192 -100a40 40 0 0 1 0 48M248 -100a40 40 0 0 0 0 48" fill="none" stroke="${ORANGE}" stroke-width="6" stroke-linecap="round"/></g>` +
        `<rect x="70" y="-6" width="120" height="36" rx="8" fill="${RED}" stroke="${INK}" stroke-width="4"/><text x="130" y="20" text-anchor="middle" font-family="Bungee" font-size="20" fill="#fff">ON AIR</text>` +
      `</g></g>` +
      // the banana pier
      `<rect y="516" width="1280" height="14" fill="#e0a400" stroke="${INK}" stroke-width="4"/>` +
      `<rect y="530" width="1280" height="120" fill="${YEL}" stroke="${INK}" stroke-width="5"/>` + planks +
      [40, 420, 860, 1240].map((x) => `<rect x="${x - 16}" y="490" width="32" height="56" rx="8" fill="#fff" stroke="${INK}" stroke-width="4"/><rect x="${x - 16}" y="500" width="32" height="12" fill="${RED}"/>`).join('');
  },
  sci() {   // Spark Works by day: the green circuit lawn, greenhouse factory, a pylon, gears; the gate and lamp still off
    const gear = (x, y, r, c, cls) => `<g class="${cls}">${Array.from({ length: 8 }, (_, i) => `<rect x="${x - r * 0.18}" y="${y - r - 14}" width="${r * 0.36}" height="${r * 0.5}" rx="4" fill="${c}" stroke="${INK}" stroke-width="4" transform="rotate(${i * 45} ${x} ${y})"/>`).join('')}` +
      `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${INK}" stroke-width="5"/><circle cx="${x}" cy="${y}" r="${r * 0.35}" fill="#fff" stroke="${INK}" stroke-width="4"/></g>`;
    const bolt = (x, y, s, d) => `<g class="qa-zap qa-d${d}"><path ${T(x, y, s)} d="M10 -40L-14 6h14l-8 34L22 -8H8z" fill="${YEL}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/></g>`;
    let sprouts = '';
    for (let i = 0; i < 14; i++) { const x = 40 + i * 92; sprouts += `<g ${T(x, 548)}><path d="M0 0v-26" stroke="#00873f" stroke-width="5"/><path d="M0 -20c-14-14-26-8-24 0 8 6 18 6 24 0zM0 -24c12-16 26-10 24-2-8 6-18 6-24 2z" fill="${LIME}" stroke="${INK}" stroke-width="3"/></g>`; }
    return sky('sci') + sun(120, 100, 46) + cloud(640, 70, .9) + cloud(1000, 50, .7, 'qa-drift qa-d2') +
      // factory
      `<path d="M0 470V300l90 -50v50l90 -50v50l90 -50v220z" fill="${GREEN}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
      `<rect x="200" y="140" width="44" height="160" fill="#00873f" stroke="${INK}" stroke-width="5"/><rect x="194" y="132" width="56" height="18" rx="4" fill="${INK}"/>` +
      [30, 120, 210].map((x) => `<rect x="${x}" y="340" width="44" height="40" rx="4" fill="#fff" stroke="${INK}" stroke-width="4"/>`).join('') +
      gear(1130, 250, 58, ORANGE, 'qa-spin') + gear(1214, 330, 36, YEL, 'qa-spin-rev') +
      // pylon + wires
      `<g ${T(960, 120)} fill="none" stroke="${INK}" stroke-width="6" stroke-linejoin="round"><path d="M-60 350L-10 0h20L60 350M-44 240h88M-30 140h60M-80 60h160M-80 60l40 -20h80l40 20"/><path d="M-50 300L30 150M50 300L-30 150M-36 200L20 60M36 200L-20 60"/></g>` +
      `<path d="M880 180Q600 260 300 150M1040 180Q1160 240 1280 200" fill="none" stroke="${INK}" stroke-width="4"/>` +
      bolt(1020, 150, 1, 0) + bolt(300, 120, .8, 2) + bolt(1180, 120, .9, 1) +
      // the gate (closed, its lamp off: gray, waiting for power)
      `<g ${T(470, 230)}><rect x="-30" y="0" width="40" height="250" fill="#9ea3a8" stroke="${INK}" stroke-width="5"/><rect x="330" y="0" width="40" height="250" fill="#9ea3a8" stroke="${INK}" stroke-width="5"/>` +
        `<path d="M10 240V70Q170 -40 330 70v170z" fill="#e3e6ec" stroke="${INK}" stroke-width="6"/>` +
        Array.from({ length: 7 }, (_, i) => `<path d="M${40 + i * 44} 240V${i === 3 ? 18 : 60}" stroke="#9ea3a8" stroke-width="7"/>`).join('') +
        `<circle cx="170" cy="120" r="44" fill="#c5c9ce" stroke="${INK}" stroke-width="5"/><path d="M178 88l-24 38h18l-8 30 26-40h-18z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></g>` +
      tray(470, '#cdf5dc', '#9be8bb', GREEN, traces(470, '#9be8bb', '#cdf5dc')) + sprouts +
      // the lamp post (off)
      `<g ${T(350, 300)}><rect x="-7" y="0" width="14" height="170" fill="#6f757c" stroke="${INK}" stroke-width="3"/><path d="M-26 0h52l-10 -40h-32z" fill="#9ea3a8" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><circle cy="10" r="14" fill="#e3e6ec" stroke="${INK}" stroke-width="4"/></g>`;
  },
};
BACKDROPS.finale = BACKDROPS.start;
/** The SCENE location backdrop for a pathway, as an <svg> string (fills its box, bottom-anchored). */
export function backdrop(pathway) {
  const body = (BACKDROPS[pathway] || BACKDROPS.start)();
  return `<svg class="qa qa-bd" viewBox="0 0 1280 640" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">${body}</svg>`;
}

// ── BUILD step pictures ─────────────────────────────────────────────────────────────────────────────
const CAPS_SKIP = new Set(['SPACE', 'CLICK', 'EARTH', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'I', 'A', 'OK']);
const labelsIn = (text) => (String(text).match(/\b[A-Z][A-Z0-9]+(?: [A-Z][A-Z0-9]+)?\b/g) || []).filter((w) => !CAPS_SKIP.has(w));
const keyIn = (text) => { const m = String(text).match(/\b(SPACE|CLICK|UP|DOWN|LEFT|RIGHT)\b/); return m ? m[1].toLowerCase() : 'space'; };

const ART = {
  // Two fingers close the loop: one rests on EARTH, one presses a key that glows; the computer says so.
  touch2(text) {
    const k = keyIn(text), [px, py] = PADS[k];
    // The pressing hand comes from below right, so it never covers the board's name; a cable runs to the monitor.
    return usb('M380 140C392 70 412 96 436 110') + `<rect x="368" y="130" width="24" height="18" rx="4" fill="#9be7ff" stroke="${INK}" stroke-width="3.5"/>` +
      `<g ${T(24, 136, 1.3)}>${board({ lit: [k], earthLit: true })}` +
      `<g ${T(96, 150)}><g transform="rotate(180)">${finger(SKIN[1], PINK)}</g></g>` +
      `<g ${T(px + 4, py + 6)}><g transform="rotate(150)"><g class="qa-press">${finger(SKIN[0], CYAN)}</g></g></g></g>` +
      spark(`M150 345C10 380 -10 120 ${24 + px * 1.3 - 30} 170`) +
      screen(510, 110, k);
  },
  // One finger on the long EARTH bar.
  earthbar() {
    return `<g ${T(105, 70, 1.3)}>${board({ earthLit: true, glowCls: 'qa-pulse-glow' })}` +
      `<g ${T(150, 150)}><g transform="rotate(180)"><g class="qa-press">${finger(SKIN[0], CYAN)}</g></g></g></g>` +
      `<g class="qa-pop"><rect x="420" y="330" width="150" height="50" rx="25" fill="${YEL}" stroke="${INK}" stroke-width="4"/><text x="495" y="364" text-anchor="middle" font-family="Bungee" font-size="22" fill="${INK}">EARTH</text></g>`;
  },
  // Keep a finger on EARTH, hop across the arrows and CLICK: each lights in turn.
  arrows() {
    const order = ['up', 'right', 'down', 'left', 'click'];
    return `<g ${T(105, 100, 1.3)}>${board({ earthLit: true, glowCls: '' })}` +
      order.map((k, i) => { const [x, y, r] = PADS[k]; return `<circle class="qa-seq qa-s${i}" cx="${x}" cy="${y}" r="${r + 1}" fill="${YEL}" stroke="${INK}" stroke-width="3.5"/>`; }).join('') +
      `<g ${T(120, 154)}><g transform="rotate(180)">${finger(SKIN[1], PINK)}</g></g>` +
      `<g class="qa-hop">${finger(SKIN[0], CYAN)}</g></g>`;
  },
  // Plug the cable into the board and the computer; the board's light wakes up.
  plug() {
    return `<g ${T(40, 120)}><rect x="0" y="0" width="200" height="130" rx="12" fill="#3f444b" stroke="${INK}" stroke-width="5"/><rect x="12" y="12" width="176" height="104" rx="6" fill="#3f444b"/>` +
      `<g class="qa-glow"><rect x="12" y="12" width="176" height="104" rx="6" fill="${CYAN}"/><circle cx="78" cy="56" r="7" fill="${INK}"/><circle cx="122" cy="56" r="7" fill="${INK}"/><path d="M76 80q24 18 48 0" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/></g>` +
      `<path d="M-20 130h240l-16 30H-4z" fill="#5f5f6b" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/></g>` +
      `<g ${T(290, 200)}>${board({ glowCls: '' })}<circle class="qa-glow" cx="280" cy="30" r="9" fill="${LIME}" stroke="${INK}" stroke-width="3"/></g>` +
      wire('M220 250C240 200 250 120 272 222', '#5f5f6b') +
      `<g class="qa-plug"><rect x="262" y="214" width="34" height="26" rx="5" fill="#9be7ff" stroke="${INK}" stroke-width="4"/></g>` +
      `<g class="qa-pop"><rect x="420" y="96" width="150" height="48" rx="24" fill="${LIME}" stroke="${INK}" stroke-width="4"/><text x="495" y="128" text-anchor="middle" font-family="Bungee" font-size="20" fill="#173300">AWAKE!</text></g>`;
  },
  // A foil square drops onto cardboard, tape slaps on, its label appears, and a clip bites it.
  foil(text) {
    const strip = /strip/i.test(text), lab = labelsIn(text)[0] || '';
    const clipIt = /\bclip\b/i.test(text), toEarth = /EARTH/.test(text) && !/SPACE|CLICK/.test(text);
    const w = strip ? 300 : 160, h = strip ? 70 : 120, x = strip ? 90 : 150, y = 200;
    const m = mini(392, 18, 0.62), [ex, ey] = toEarth ? m.earth : m.pad(keyIn(text));
    const cx = x + w - 24, cy = y + 22;
    return cardboard(40, 160, 480, 230) + (clipIt ? m.svg : '') +
      `<g class="qa-drop">${foilSq(x, y, w, h)}</g>` + tape(x - 16, y + 8, 60, -20) + tape(x + w - 40, y + h - 14, 60, -20, 'qa-slap qa-d1') +
      (lab ? labelTag(x + w / 2, y + h + 14, lab, 'qa-reveal') : '') +
      (clipIt ? wire(`M${cx} ${cy - 80}C${cx} ${cy - 150} ${ex} ${ey + 70} ${ex} ${ey}`, toEarth ? '#fff' : PINK, 'qa-clipwire') + `<g ${T(cx, cy)}><g class="qa-clipin">${gator(toEarth ? '#fff' : PINK)}</g></g>` : '');
  },
  // A row of foil pads, dropping in one at a time.
  pads(text) {
    const n = /four|4/i.test(text) ? 4 : 3;
    let s = cardboard(40, 120, 520, 220);
    for (let i = 0; i < n; i++) s += `<g class="qa-drop qa-d${i}">${foilSq(70 + i * (460 / n), 170, 460 / n - 30, 100)}</g>`;
    return s + `<path d="M${70 + 460 / n - 30 + 4} 300v24M${70 + 2 * 460 / n - 30 + 4} 300v24" stroke="${INK}" stroke-width="3" stroke-dasharray="4 5"/>` +
      `<g class="qa-pop"><rect x="200" y="40" width="200" height="44" rx="22" fill="${YEL}" stroke="${INK}" stroke-width="4"/><text x="300" y="70" text-anchor="middle" font-family="Fjalla One" font-size="22" fill="${INK}">A GAP FOR EACH!</text></g>`;
  },
  // A marker writes labels on the pads.
  label(text) {
    // A one-letter name inside a list ("BACK, X and HOP") is a label too.
    const labs = (String(text).match(/\b[A-Z][A-Z0-9]*(?: [A-Z][A-Z0-9]+)?\b/g) || []).filter((w, i, all) => !CAPS_SKIP.has(w) &&
      (w.length > 1 || new RegExp(`(?:, |and )${w}(?:,| and)`).test(text))).slice(0, 4);
    const list = labs.length ? labs : ['KEY'];
    const n = list.length, cw = 520 / n;
    let s = cardboard(40, 100, 520, 240);
    list.forEach((lab, i) => {
      const x = 60 + i * cw, w = cw - 40;
      s += foilSq(x, 140, w, 90) + `<g class="qa-reveal qa-d${i}"><rect x="${x - 16}" y="246" width="${w + 32}" height="46" rx="8" fill="#fff" stroke="${INK}" stroke-width="3.5"/>` +
        `<text x="${x + w / 2}" y="278" text-anchor="middle" font-family="Bungee" font-size="${Math.min(24, (w + 26) / (lab.length * 0.7)).toFixed(1)}" fill="${INK}">${esc(lab)}</text></g>`;
    });
    return s + `<g class="qa-write"><g ${T(560, 210, 1, 35)}><rect x="-14" y="-120" width="28" height="110" rx="8" fill="${PURPLE}" stroke="${INK}" stroke-width="4"/><path d="M-14 -10h28l-14 24z" fill="#fff" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M-4 8l4 7 4-7z" fill="${INK}"/></g></g>`;
  },
  // Fold a cardboard strip: the right half flips over.
  fold() {
    return `<rect x="80" y="200" width="220" height="110" rx="10" fill="${CARD}" stroke="${INK}" stroke-width="5"/><path d="M110 230h60M200 280h70" stroke="${CARD2}" stroke-width="4" stroke-linecap="round"/>` +
      `<g class="qa-fold"><rect x="300" y="200" width="220" height="110" rx="10" fill="${CARD2}" stroke="${INK}" stroke-width="5"/><rect x="420" y="200" width="100" height="110" rx="10" fill="${FOIL}" stroke="${INK}" stroke-width="5"/>` +
      `<path d="M440 220l20 14 30-8M436 280l30-10 26 12" stroke="${FOIL2}" stroke-width="4" fill="none"/></g>` +
      `<path d="M300 186v138" stroke="${INK}" stroke-width="4" stroke-dasharray="10 8"/>` +
      `<path d="M380 150q-80 -80 -160 0" fill="none" stroke="${INK}" stroke-width="16" stroke-linecap="round"/><path d="M380 150q-80 -80 -160 0" fill="none" stroke="${YEL}" stroke-width="9" stroke-linecap="round"/>` +
      `<path d="M204 128l14 30 30-12" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`;
  },
  // A foil bracelet (or foil mic) on your hand, clipped to EARTH: you are in the loop.
  earth(text) {
    const mic = /mic|tube/i.test(text);
    const m = mini(420, 16, 0.55), [ex, ey] = m.earth;
    const obj = mic
      ? `<g ${T(250, 120)}><rect x="-44" y="0" width="88" height="250" rx="40" fill="${FOIL}" stroke="${INK}" stroke-width="5"/><path d="M-32 40l64 20M-32 110l64 -14M-32 170l64 16" stroke="${FOIL2}" stroke-width="4"/>` +
        `<circle cx="0" cy="0" r="50" fill="${FOIL}" stroke="${INK}" stroke-width="5"/><path d="M-26 -18h52M-32 0h64M-26 18h52" stroke="${FOIL2}" stroke-width="4"/></g>` +
        `<g ${T(170, 300)}><g transform="rotate(-90)">${finger(SKIN[0], CYAN)}</g></g>`
      : `<g ${T(240, 170, 1.4)}>${palm(SKIN[0], CYAN)}` +
        `<rect x="-38" y="-4" width="76" height="30" rx="10" fill="${FOIL}" stroke="${INK}" stroke-width="4"/><path d="M-30 6l16 8 18-8 18 8" stroke="${FOIL2}" stroke-width="3" fill="none"/></g>`;
    const [gx, gy] = mic ? [294, 260] : [300, 185];
    return `<ellipse class="qa-pulse-ring" cx="${mic ? 250 : 240}" cy="${mic ? 220 : 190}" rx="170" ry="170" fill="none" stroke="${YEL}" stroke-width="12" stroke-dasharray="4 22" stroke-linecap="round"/>` + obj + m.svg +
      wire(`M${gx + 70} ${gy}C${gx + 160} ${gy} ${ex} ${ey + 120} ${ex} ${ey}`, '#fff', '') +
      `<g ${T(gx, gy)}><g transform="rotate(-90)"><g class="qa-clipin">${gator('#fff')}</g></g></g>` +
      `<g class="qa-pop"><rect x="400" y="330" width="170" height="50" rx="25" fill="${YEL}" stroke="${INK}" stroke-width="4"/><text x="485" y="364" text-anchor="middle" font-family="Bungee" font-size="22" fill="${INK}">EARTH</text></g>`;
  },
  // Predict, then test: a finger touches KEY, a thought bubble asks, the screen answers.
  predict(text) {
    const both = /hold EARTH|and touch KEY|with the other/i.test(text);
    const earthOnly = /only EARTH/i.test(text) && !both;
    const m = mini(400, 14, 0.6, both ? ['space'] : []), [sx, sy] = m.pad('space'), [ex, ey] = m.earth;
    return cardboard(30, 220, 380, 160) + foilSq(60, 250, 120, 80, 'KEY') + foilSq(250, 270, 130, 50, 'EARTH') + m.svg +
      wire(`M160 254C170 150 ${sx} 190 ${sx} ${sy}`, PINK) + wire(`M360 274C380 200 ${ex} 200 ${ex} ${ey}`, '#fff') +
      `<g ${T(earthOnly ? 315 : 120, earthOnly ? 294 : 290)}><g class="qa-press">${finger(SKIN[0], CYAN)}</g></g>` +
      (both ? `<g ${T(290, 300)}><g transform="rotate(200)">${finger(SKIN[1], PINK)}</g></g>` : '') +
      `<g class="qa-think"><circle cx="270" cy="96" r="54" fill="#fff" stroke="${INK}" stroke-width="5"/><circle cx="222" cy="160" r="11" fill="#fff" stroke="${INK}" stroke-width="4"/><circle cx="204" cy="184" r="7" fill="#fff" stroke="${INK}" stroke-width="3.5"/>` +
      `<text x="270" y="122" text-anchor="middle" font-family="Bungee" font-size="66" fill="${PURPLE}">?</text></g>` +
      (both ? screen(510, 300, 'SPACE') : `<g ${T(510, 300)}><rect x="-62" y="-40" width="124" height="80" rx="12" fill="#3f444b" stroke="${INK}" stroke-width="5"/><text y="12" text-anchor="middle" font-family="Bungee" font-size="26" fill="#9ea3a8">. . .</text></g>`);
  },
  // Trace the loop: a spark runs board → wire → KEY → you → EARTH → wire → board.
  trace() {
    const loop = 'M170 80C330 20 520 60 520 180C520 300 380 360 300 350C200 340 90 320 70 220C55 140 90 110 170 80Z';
    const lab = (x, y, t, c) => `<g ${T(x, y)}><rect x="${-t.length * 10 - 16}" y="-23" width="${t.length * 20 + 32}" height="46" rx="23" fill="${c}" stroke="${INK}" stroke-width="4"/><text y="9" text-anchor="middle" font-family="Fjalla One" font-size="26" fill="${INK}">${t}</text></g>`;
    return `<path d="${loop}" fill="none" stroke="${INK}" stroke-width="20" stroke-linecap="round"/><path d="${loop}" fill="none" stroke="#fff3b8" stroke-width="12"/>` +
      spark(loop, 'qa-spark qa-spark--loop') +
      `<g ${T(170, 80, 0.42)}><g ${T(-150, -90)}>${board({ glowCls: '' })}</g></g>` +
      lab(350, 40, 'WIRE', CYAN) + lab(515, 175, 'KEY', FOIL) + lab(390, 345, 'ME', PINK) + lab(90, 300, 'WIRE', CYAN) + lab(70, 205, 'EARTH', YEL) +
      `<g ${T(300, 350)}><g class="qa-bob">${finger(SKIN[0], CYAN)}</g></g>` +
      `<g class="qa-pop"><text x="300" y="190" text-anchor="middle" font-family="Bungee" font-size="34" fill="${RED}">ALL THE</text><text x="300" y="232" text-anchor="middle" font-family="Bungee" font-size="34" fill="${RED}">WAY BACK!</text></g>`;
  },
  // A partner, a spoon, a high five: people (and spoons) can be part of the loop.
  partner(text) {
    const spoonIt = /spoon/i.test(text), apart = /not touch|don't touch|no touching/i.test(text) && !spoonIt;
    const m = mini(210, 8, 0.6, apart ? [] : ['space']), [sx, sy] = m.pad('space'), [ex, ey] = m.earth;
    return cardboard(30, 250, 540, 130) + foilSq(60, 280, 110, 70, 'KEY') + foilSq(420, 280, 120, 60, 'EARTH') + m.svg +
      wire(`M150 284C160 200 ${sx - 40} 180 ${sx} ${sy}`, PINK) + wire(`M450 284C440 200 ${ex + 30} 190 ${ex} ${ey}`, '#fff') +
      `<g ${T(118, 300)}><g class="qa-press">${finger(SKIN[1], PINK)}</g></g>` +
      `<g ${T(480, 300)}><g class="qa-press qa-d1">${finger(SKIN[0], CYAN)}</g></g>` +
      (spoonIt ? `<g ${T(300, 214)}><ellipse cx="-110" cy="0" rx="40" ry="26" fill="${FOIL}" stroke="${INK}" stroke-width="5"/><rect x="-74" y="-9" width="190" height="18" rx="9" fill="${FOIL}" stroke="${INK}" stroke-width="5"/></g>` : '') +
      (apart
        ? `<path d="M150 236C190 170 240 160 278 170M322 170C360 160 410 170 450 236" fill="none" stroke="${INK}" stroke-width="5" stroke-dasharray="8 10" stroke-linecap="round"/>` +
          `<g ${T(300, 172)}><circle r="30" fill="#fff" stroke="${RED}" stroke-width="6"/><path d="M-12 -12l24 24M12 -12l-24 24" stroke="${RED}" stroke-width="7" stroke-linecap="round"/></g>` +
          `<g ${T(300, 226)}><rect x="-70" y="-18" width="140" height="36" rx="18" fill="#fff" stroke="${INK}" stroke-width="3.5"/><text y="8" text-anchor="middle" font-family="Fjalla One" font-size="22" fill="${INK}">A GAP!</text></g>`
        : spark('M118 250C160 140 440 140 480 250', 'qa-spark'));
  },
  // A spoon lies across KEY and EARTH. No person at all.
  spoon() {
    const m = mini(30, 8, 0.6, ['space']), [sx, sy] = m.pad('space'), [ex, ey] = m.earth;
    return cardboard(30, 200, 540, 170) + foilSq(70, 240, 130, 90, 'KEY') + foilSq(380, 250, 150, 70, 'EARTH') + m.svg +
      wire(`M90 246C60 180 ${sx - 30} 170 ${sx} ${sy}`, PINK) + wire(`M520 256C540 160 ${ex + 80} 150 ${ex} ${ey}`, '#fff') +
      `<g class="qa-drop"><g ${T(300, 270, 1, -4)}><ellipse cx="-150" cy="0" rx="56" ry="34" fill="${FOIL}" stroke="${INK}" stroke-width="6"/><ellipse cx="-160" cy="-8" rx="24" ry="10" fill="#fff" opacity=".7"/><rect x="-100" y="-12" width="290" height="24" rx="12" fill="${FOIL}" stroke="${INK}" stroke-width="6"/></g></g>` +
      spark('M150 236C220 150 380 150 450 236') + screen(490, 96, 'SPACE');
  },
  // Look around the room for something that conducts.
  find() {
    const thing = (x, y, body) => `<g ${T(x, y)}>${body}</g>`;
    return `<rect x="0" y="300" width="600" height="120" fill="${CARD}" stroke="${INK}" stroke-width="5"/>` +
      thing(110, 260, `<ellipse cx="-30" cy="0" rx="30" ry="20" fill="${FOIL}" stroke="${INK}" stroke-width="5"/><rect x="-4" y="-8" width="110" height="16" rx="8" fill="${FOIL}" stroke="${INK}" stroke-width="5"/>`) +
      thing(330, 270, `<ellipse rx="44" ry="20" cy="10" fill="#e0a400" stroke="${INK}" stroke-width="5"/><ellipse rx="44" ry="20" fill="${YEL}" stroke="${INK}" stroke-width="5"/><text y="9" text-anchor="middle" font-family="Bungee" font-size="22" fill="#3f444b">¢</text>`) +
      thing(490, 260, `<path d="M-50 20c-6-30 12-50 40-52s54 12 56 36-16 34-48 34-42-4-48-18z" fill="${PURPLE}" stroke="${INK}" stroke-width="5"/>`) +
      `<g class="qa-sweep"><circle cx="300" cy="150" r="74" fill="rgba(255,255,255,.55)" stroke="${INK}" stroke-width="9"/><circle cx="300" cy="150" r="74" fill="none" stroke="${CYAN}" stroke-width="4"/>` +
      `<path d="M352 202l70 70" stroke="${INK}" stroke-width="26" stroke-linecap="round"/><path d="M352 202l70 70" stroke="${RED}" stroke-width="16" stroke-linecap="round"/>` +
      `<text x="300" y="172" text-anchor="middle" font-family="Bungee" font-size="60" fill="${PURPLE}">?</text></g>`;
  },
  // A beat: a flat hand slaps the STRONG pad, a fingertip taps the soft one; beat bars bounce.
  beat() {
    const bars = [70, 30, 70, 30].map((h, i) => `<rect class="qa-bar qa-d${i}" x="${360 + i * 50}" y="${150 - h}" width="34" height="${h}" rx="8" fill="${[RED, CYAN, RED, CYAN][i]}" stroke="${INK}" stroke-width="4"/>`).join('');
    return cardboard(30, 230, 540, 150) + foilSq(70, 260, 220, 90, 'STRONG') +
      `<circle cx="430" cy="300" r="34" fill="${PURPLE}" stroke="${INK}" stroke-width="5"/><rect x="380" y="352" width="100" height="34" rx="8" fill="#fff" stroke="${INK}" stroke-width="3.5"/><text x="430" y="377" text-anchor="middle" font-family="Bungee" font-size="18" fill="${INK}">soft</text>` +
      `<g ${T(180, 290)}><g class="qa-press">${finger(SKIN[0], CYAN)}</g></g>` +
      `<g ${T(430, 290)}><g class="qa-press qa-d2">${finger(SKIN[1], PINK)}</g></g>` +
      `<rect x="340" y="40" width="230" height="130" rx="20" fill="#fff" stroke="${INK}" stroke-width="5"/>` + bars;
  },
  // The STAMP switch, side view: two cardboard plates, foil facing foil, sponge strips at the ends. A fist presses,
  // the sponges squash, the foils meet and SPACE lights. Resting state = pressed (reduced motion still explains).
  sandwich(text) {
    const clipIt = /\bclip\b/i.test(text);
    const m = mini(392, 18, 0.62, clipIt ? ['space'] : []), [sx, sy] = m.pad('space'), [ex, ey] = m.earth;
    const fist = `<g ${T(260, 254)}><rect x="-36" y="-176" width="72" height="110" rx="14" fill="${CYAN}" stroke="${INK}" stroke-width="4.5"/>` +
      `<rect x="-40" y="-80" width="80" height="20" rx="9" fill="#fff" stroke="${INK}" stroke-width="4"/>` +
      `<rect x="-52" y="-66" width="104" height="66" rx="26" fill="${SKIN[0]}" stroke="${INK}" stroke-width="4.5"/>` +
      [-33, -11, 11, 33].map((x) => `<path d="M${x - 10} -6q10 10 20 0" fill="none" stroke="${INK}" stroke-width="3" opacity=".45"/>`).join('') +
      `<ellipse cx="-50" cy="-40" rx="14" ry="20" fill="${SKIN[0]}" stroke="${INK}" stroke-width="4"/></g>`;
    const sponge = (x) => `<g class="qa-squash"><rect x="${x}" y="280" width="44" height="20" rx="5" fill="${YEL}" stroke="${INK}" stroke-width="3.5"/>` +
      `<circle cx="${x + 12}" cy="290" r="3" fill="#e0a400"/><circle cx="${x + 30}" cy="288" r="3.5" fill="#e0a400"/></g>`;
    const rays = [[140, 285, -1], [380, 285, 1]].map(([x, y, d]) => `<path class="qa-glow" d="M${x + d * 8} ${y - 14}l${d * 16} -12M${x + d * 10} ${y}h${d * 20}M${x + d * 8} ${y + 14}l${d * 16} 12" stroke="${YEL}" stroke-width="6" stroke-linecap="round"/>`).join('');
    return `<rect x="88" y="308" width="360" height="26" rx="8" fill="${INK}"/><rect x="80" y="300" width="360" height="26" rx="8" fill="${CARD}" stroke="${INK}" stroke-width="4.5"/>` +
      `<rect x="140" y="290" width="240" height="12" rx="3" fill="${FOIL}" stroke="${INK}" stroke-width="3.5"/>` +
      sponge(88) + sponge(388) + rays +
      `<g class="qa-squeeze"><rect x="80" y="254" width="360" height="26" rx="8" fill="${CARD2}" stroke="${INK}" stroke-width="4.5"/>` +
      `<rect x="140" y="278" width="240" height="12" rx="3" fill="${FOIL}" stroke="${INK}" stroke-width="3.5"/>${fist}</g>` +
      labelTag(110, 346, 'SPONGE') + labelTag(260, 346, 'FOIL') +
      (clipIt ? m.svg + wire(`M440 266C500 250 ${sx} ${sy + 90} ${sx} ${sy}`, PINK) + wire(`M440 314C540 330 ${ex + 40} ${ey + 140} ${ex} ${ey}`, '#fff') +
        labelTag(520, 248, 'TOP') + labelTag(520, 352, 'BOTTOM') : '');
  },
  // The floor EARTH trail, from above: one foil strip in a mountain shape (low, up, top, down, low). Then the five
  // story pads sit on it with sponge spacers, and a shoe steps on the top one.
  trail(text) {
    const P = [[80, 350], [185, 262], [300, 150], [415, 262], [520, 350]];
    const pads = /square|pad|spacer|sponge|step on/i.test(text), clipIt = /\bclip\b/i.test(text) && !pads;
    const d = 'M' + P.map((p) => p.join(' ')).join('L');
    const m = mini(18, 14, 0.5), [ex, ey] = m.earth;
    let s = `<rect x="0" y="0" width="600" height="420" fill="#d8f6ff"/>` +
      Array.from({ length: 7 }, (_, i) => `<path d="M${i * 100} 0v420M0 ${i * 70}h600" stroke="#9be7ff" stroke-width="3"/>`).join('') +
      `<path d="${d}" fill="none" stroke="${INK}" stroke-width="40" stroke-linejoin="round" stroke-linecap="round"/>` +
      `<path class="${pads ? '' : 'qa-lay'}" pathLength="1000" d="${d}" fill="none" stroke="${FOIL}" stroke-width="30" stroke-linejoin="round" stroke-linecap="round"/>` +
      `<path d="${d}" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="14 30" opacity=".8"/>`;
    if (pads) {
      const names = ['BEGIN', 'RISE', 'TURN', 'FALL', 'END'];
      for (let i = 0; i < 4; i++) { const [x1, y1] = P[i], [x2, y2] = P[i + 1]; s += `<rect x="${(x1 + x2) / 2 - 14}" y="${(y1 + y2) / 2 - 9}" width="28" height="18" rx="4" fill="${YEL}" stroke="${INK}" stroke-width="3"/>`; }
      P.forEach(([x, y], i) => {
        s += `<g class="qa-drop qa-d${i % 4}"><rect x="${x - 38}" y="${y - 38}" width="76" height="76" rx="8" fill="${CARD}" stroke="${INK}" stroke-width="4"/>` +
          `<text x="${x}" y="${y + 7}" text-anchor="middle" font-family="Fjalla One" font-size="20" fill="${INK}">${names[i]}</text></g>`;
      });
      // a sneaker steps down on the top pad
      s += `<g ${T(300, 150)}><g class="qa-press"><g transform="rotate(-12)"><path d="M-34 -10c0-30 10-46 30-46h14c16 0 20 14 20 30v12c16 2 26 8 26 16v8h-90z" fill="${RED}" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>` +
        `<rect x="-38" y="6" width="98" height="14" rx="6" fill="#fff" stroke="${INK}" stroke-width="4"/><path d="M-6 -40h16M-4 -30h16" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g></g></g>` +
        `<circle class="qa-glow" cx="300" cy="150" r="58" fill="none" stroke="${YEL}" stroke-width="8" stroke-dasharray="6 12"/>`;
    }
    if (clipIt) s += m.svg + wire(`M${P[0][0] - 14} ${P[0][1] - 10}C10 300 ${ex - 40} ${ey + 120} ${ex} ${ey}`, '#fff') +
      `<g ${T(P[0][0] - 10, P[0][1] - 6)}><g transform="rotate(-30)"><g class="qa-clipin">${gator('#fff')}</g></g></g>`;
    if (!pads) s += labelTag(470, 90, 'MOUNTAIN', 'qa-reveal');
    return s;
  },
  // Testing a thing on the two-strip bench: it lies across KEY and EARTH, and the plastic ruler presses it down.
  // A finger sits on the ruler, never on the thing.
  ruler(text) {
    const foilIt = /foil across/i.test(text);
    const m = mini(30, 14, 0.6, ['space']), [sx, sy] = m.pad('space'), [ex, ey] = m.earth;
    const thing = foilIt
      ? `<path d="M232 262l50-6 64 8-4 44-56 4-54-6z" fill="${FOIL}" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/><path d="M250 280l30 8 40-10" stroke="${FOIL2}" stroke-width="3" fill="none"/>`
      : `<ellipse cx="290" cy="294" rx="46" ry="22" fill="#e0a400" stroke="${INK}" stroke-width="4.5"/><ellipse cx="290" cy="284" rx="46" ry="22" fill="${YEL}" stroke="${INK}" stroke-width="4.5"/>`;
    const ruler = `<g class="qa-squeeze"><g transform="rotate(-6 330 250)"><rect x="150" y="236" width="380" height="40" rx="6" fill="rgba(155,231,255,.72)" stroke="${INK}" stroke-width="4"/>` +
      Array.from({ length: 18 }, (_, i) => `<path d="M${168 + i * 20} 236v${i % 5 ? 10 : 18}" stroke="${INK}" stroke-width="2.5"/>`).join('') +
      `<g ${T(500, 248)}>${finger(SKIN[1], PINK)}</g></g></g>`;
    return cardboard(40, 200, 520, 180) + foilSq(76, 250, 180, 80, 'KEY') + foilSq(320, 250, 190, 80, 'EARTH') + m.svg +
      wire(`M96 256C70 200 ${sx - 30} 180 ${sx} ${sy}`, PINK) + wire(`M500 262C540 170 ${ex + 140} 150 ${ex} ${ey}`, '#fff') +
      thing + ruler + `<g class="qa-pop"><rect x="250" y="120" width="170" height="48" rx="24" fill="${LIME}" stroke="${INK}" stroke-width="4"/><text x="335" y="152" text-anchor="middle" font-family="Bungee" font-size="20" fill="#173300">RULER ONLY</text></g>`;
  },
  // ── quests 03 ──
  // A zig-zag foil saw: cut, tape it down, label it SAW (math 03).
  saw(text) {
    const lab = labelsIn(text)[0] || 'SAW';
    let z = 'M120 250';
    for (let i = 0; i < 12; i++) z += `l15 ${i % 2 ? 28 : -28}`;
    z += 'v40H120z';
    return cardboard(60, 150, 480, 220) +
      `<g class="qa-drop"><path d="${z}" fill="${FOIL}" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/><path d="M140 276l40 6 50-8 50 8" stroke="${FOIL2}" stroke-width="3" fill="none"/>` +
      `<rect x="300" y="262" width="36" height="22" rx="4" fill="${FOIL}" stroke="${INK}" stroke-width="3.5"/></g>` +
      tape(110, 270, 50, -20) + tape(258, 266, 50, -20, 'qa-slap qa-d1') + labelTag(210, 312, lab, 'qa-reveal') +
      `<g ${T(470, 200)}><g class="qa-sweep"><circle cx="-18" cy="40" r="16" fill="none" stroke="${INK}" stroke-width="5"/><circle cx="18" cy="40" r="16" fill="none" stroke="${INK}" stroke-width="5"/>` +
      `<path d="M-10 26L14 -40M10 26L-14 -40" stroke="${FOIL2}" stroke-width="8" stroke-linecap="round"/><path d="M-10 26L14 -40M10 26L-14 -40" stroke="${INK}" stroke-width="2"/></g></g>`;
  },
  // Grid-paper floor, W × L, cut at the tens line: two rooms you can count fast (math 03).
  floor(text) {
    const m = String(text).match(/(\d+)\s*by\s*(\d+)/i) || [0, 6, 14];
    const w = Number(m[1]), l = Number(m[2]), u = Math.min(420 / l, 220 / w), X = 300 - (l * u) / 2, Y = 110;
    const tens = Math.floor(l / 10) * 10 || l, rest = l - tens, cut = X + tens * u;
    let g = `<rect x="${X - 14}" y="${Y - 14}" width="${l * u + 28}" height="${w * u + 28}" fill="#fff" stroke="${INK}" stroke-width="4"/>`;
    for (let j = 0; j < w; j++) for (let i = 0; i < l; i++) g += `<rect x="${X + i * u}" y="${Y + j * u}" width="${u}" height="${u}" fill="${i < tens ? '#cdf5dc' : '#fff3b8'}" stroke="#9be7ff" stroke-width="1.5"/>`;
    g += `<rect x="${X}" y="${Y}" width="${l * u}" height="${w * u}" fill="none" stroke="${INK}" stroke-width="3"/>`;
    return g + (rest ? `<path d="M${cut} ${Y - 30}v${w * u + 60}" stroke="${RED}" stroke-width="5" stroke-dasharray="12 8" stroke-linecap="round"/>` +
      `<g class="qa-cut"><g ${T(cut, Y - 30)}><circle cx="-14" cy="-26" r="12" fill="none" stroke="${INK}" stroke-width="5"/><circle cx="14" cy="-26" r="12" fill="none" stroke="${INK}" stroke-width="5"/>` +
      `<path d="M-8 -16L6 30M8 -16L-6 30" stroke="${INK}" stroke-width="6" stroke-linecap="round"/></g></g>` : '') +
      `<g class="qa-reveal">${labelTag(X + (tens * u) / 2, Y + w * u + 22, `${w} × ${tens}`)}</g>` +
      (rest ? `<g class="qa-reveal qa-d2">${labelTag(X + (tens + rest / 2) * u, Y + w * u + 22, `${w} × ${rest}`)}</g>` : '') +
      `<text x="${X + (l * u) / 2}" y="${Y - 24}" text-anchor="middle" font-family="Fjalla One" font-size="24" fill="${INK}">${l}</text>` +
      `<text x="${X - 24}" y="${Y + (w * u) / 2 + 8}" text-anchor="middle" font-family="Fjalla One" font-size="24" fill="${INK}">${w}</text>`;
  },
  // Clap the parts of a word: un · break · able (ELA 03).
  clap(text) {
    const m = String(text).match(/:\s*([a-z]+(?:,\s*[a-z]+)+)/i);
    const parts = m ? m[1].split(/,\s*/) : ['un', 'break', 'able'];
    const cols = [CYAN, YEL, PINK, LIME];
    const n = parts.length, w = Math.min(150, 480 / n);
    return `<g ${T(220, 250, 1.05, 28)}><g class="qa-clapl">${palm(SKIN[0], ORANGE)}</g></g><g ${T(380, 250, 1.05, -28)}><g class="qa-clapr">${palm(SKIN[0], ORANGE)}</g></g>` +
      `<g class="qa-pop">${star4(300, 150, 26, YEL)}</g>` +
      parts.map((p, i) => { const x = 300 - (n * w) / 2 + i * w + w / 2;
        return `<g class="qa-reveal qa-d${i}"><rect x="${x - w / 2 + 6}" y="30" width="${w - 12}" height="64" rx="32" fill="${cols[i % 4]}" stroke="${INK}" stroke-width="4"/>` +
          `<text x="${x}" y="74" text-anchor="middle" font-family="Bungee" font-size="${Math.min(30, (w - 24) / (p.length * 0.72))}" fill="${INK}">${esc(p)}</text></g>`; }).join('') +
      `<text x="300" y="130" text-anchor="middle" font-family="Bungee" font-size="26" fill="${RED}">CLAP!</text>`;
  },
  // Pencil-graphite roads (science 03): shade START · rule two roads with cm ticks · fold foil for the EARTH clip ·
  // a craft-stick probe · the probe stepping along a road until SPACE goes dark.
  pencil(text) {
    const t = String(text);
    const card = `<rect x="38" y="140" width="530" height="210" rx="10" fill="#fff" stroke="${INK}" stroke-width="5"/>`;
    const start = (cls = '') => `<rect class="${cls}" x="62" y="180" width="70" height="130" rx="4" fill="#3f444b"/><text x="97" y="334" text-anchor="middle" font-family="Fjalla One" font-size="20" fill="${INK}">START</text>`;
    const x0 = 132, cmU = 20;
    const roads = (marks = false, cls = '') => `<rect class="${cls}" x="${x0}" y="208" width="${cmU * 20}" height="5" fill="#3f444b"/><rect class="${cls} qa-d1" x="${x0}" y="266" width="${cmU * 20}" height="20" rx="2" fill="#3f444b"/>` +
      Array.from({ length: 21 }, (_, c) => `<path d="M${x0 + c * cmU} ${c % 5 ? 228 : 222}v${c % 5 ? 10 : 16}M${x0 + c * cmU} ${c % 5 ? 296 : 290}v${c % 5 ? 10 : 16}" stroke="${INK}" stroke-width="2"/>` +
        (marks && c && c % 5 === 0 ? `<text x="${x0 + c * cmU}" y="330" text-anchor="middle" font-family="Fjalla One" font-size="18" fill="${INK}">${c}</text>` : '')).join('');
    const pencilSvg = (x, y, r = 30) => `<g ${T(x, y, 1, r)}><rect x="-12" y="-150" width="24" height="120" fill="${YEL}" stroke="${INK}" stroke-width="4"/><rect x="-12" y="-170" width="24" height="22" rx="4" fill="${PINK}" stroke="${INK}" stroke-width="4"/>` +
      `<path d="M-12 -30h24l-12 30z" fill="#ff9450" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M-4 -8h8l-4 8z" fill="${INK}"/></g>`;
    const probe = (x, y) => `<g ${T(x, y, 1, 24)}><rect x="-9" y="-170" width="18" height="150" rx="6" fill="${CARD}" stroke="${INK}" stroke-width="4"/><rect x="-12" y="-30" width="24" height="30" rx="5" fill="${FOIL}" stroke="${INK}" stroke-width="4"/></g>`;
    if (/shade/i.test(t)) return card + start('qa-reveal') + `<g class="qa-shade">${pencilSvg(110, 250)}</g>` + `<g class="qa-pop">${labelTag(400, 60, 'PRESS HARD')}</g>`;
    if (/fold foil|foil over/i.test(t)) {
      const m = mini(400, 10, 0.55), [ex, ey] = m.earth;
      return card + start() + roads() + m.svg + `<g class="qa-fold-down"><rect x="60" y="168" width="40" height="70" rx="4" fill="${FOIL}" stroke="${INK}" stroke-width="4"/></g>` +
        wire(`M78 160C70 60 ${ex - 80} 120 ${ex} ${ey}`, '#fff') + `<g ${T(80, 178)}><g class="qa-clipin">${gator('#fff')}</g></g>` + labelTag(240, 70, 'EARTH', 'qa-pop');
    }
    if (/craft stick|this is the probe/i.test(t)) return `<g ${T(300, 360, 1.3, 50)}><rect x="-12" y="-220" width="24" height="200" rx="8" fill="${CARD}" stroke="${INK}" stroke-width="4"/>` +
      `<g class="qa-drop"><rect x="-16" y="-40" width="32" height="42" rx="6" fill="${FOIL}" stroke="${INK}" stroke-width="4"/><path d="M-10 -28l20 6M-10 -14l20 -6" stroke="${FOIL2}" stroke-width="3"/></g></g>` +
      labelTag(150, 300, 'PROBE', 'qa-pop') + labelTag(440, 70, 'HOLD THE WOOD', 'qa-reveal') + `<path d="M440 112L452 180" stroke="${INK}" stroke-width="4" stroke-dasharray="6 6"/>`;
    if (/step the probe|along the thin road|failure/i.test(t)) {
      const m = mini(420, 8, 0.5, ['space']), [sx, sy] = m.pad('space');
      return card + start() + roads(true) + m.svg + wire(`M${sx} ${sy}C${sx} 120 300 120 300 150`, PINK) +
        `<g class="qa-probestep">${probe(x0 + 4 * cmU, 204)}</g>` +
        `<g ${T(x0 + 12 * cmU, 210)}><g class="qa-pop"><circle r="14" fill="#fff" stroke="${RED}" stroke-width="5"/><path d="M-6 -6l12 12M6 -6l-12 12" stroke="${RED}" stroke-width="4" stroke-linecap="round"/></g></g>` +
        labelTag(x0 + 12 * cmU, 90, 'STOPS HERE?', 'qa-reveal') + `<path d="M${x0 + 12 * cmU} 130v58" stroke="${RED}" stroke-width="4" stroke-dasharray="6 6"/>`;
    }
    // rule two roads / mark every centimeter
    const marks = /centimeter|mark/i.test(t);
    return card + start() + roads(marks, marks ? '' : 'qa-reveal') + `<rect x="${x0}" y="238" width="${cmU * 20}" height="26" fill="rgba(155,231,255,.55)" stroke="${INK}" stroke-width="3"/>` +
      `<g class="qa-shade">${pencilSvg(x0 + 380, 210)}</g>` + `<g class="qa-pop"><rect x="200" y="60" width="200" height="44" rx="22" fill="${YEL}" stroke="${INK}" stroke-width="4"/>` +
      `<text x="300" y="90" text-anchor="middle" font-family="Fjalla One" font-size="22" fill="${INK}">${marks ? '1 TICK = 1 CM' : 'THIN · FAT · 20 CM'}</text></g>`;
  },
  // ── quests 04 ──
  // A paper strip with a window over each scoreboard pad: foil shows through, the finger touches foil (math 04).
  overlay(text) {
    const taped = /tape/i.test(text);
    let s = cardboard(50, 120, 500, 210);
    for (let i = 0; i < 4; i++) s += foilSq(96 + i * 106, 172, 92, 84);
    let holes = '';
    for (let i = 0; i < 4; i++) holes += `M${110 + i * 106} 186h64v58h-64z`;
    s += `<g class="${taped ? '' : 'qa-drop'}"><path d="M76 160h448v110H76z${holes}" fill-rule="evenodd" fill="#fff8f6" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
      Array.from({ length: 4 }, (_, i) => `<rect x="${110 + i * 106}" y="186" width="64" height="58" fill="none" stroke="${RED}" stroke-width="3" stroke-dasharray="7 5"/>`).join('') + '</g>';
    if (taped) s += tape(60, 200, 50, -8, '') + tape(500, 200, 50, 8, 'qa-slap');
    else s += `<g class="qa-cut"><g ${T(460, 150)}><circle cx="-14" cy="-26" r="12" fill="none" stroke="${INK}" stroke-width="5"/><circle cx="14" cy="-26" r="12" fill="none" stroke="${INK}" stroke-width="5"/>` +
      `<path d="M-8 -16L6 30M8 -16L-6 30" stroke="${INK}" stroke-width="6" stroke-linecap="round"/></g></g>`;
    return s + `<circle class="qa-glow" cx="142" cy="215" r="44" fill="none" stroke="${YEL}" stroke-width="8" stroke-dasharray="6 12" stroke-linecap="round"/>` +
      `<g ${T(142, 222)}><g class="qa-press">${finger(SKIN[1], CYAN)}</g></g>` + labelTag(300, 352, taped ? 'TOUCH THROUGH THE WINDOW' : 'FOIL SHOWS THROUGH');
  },
  // Beans packed into cups of 4: a pile, full cups, one filling, and the leftover question (math 04).
  cups(text) {
    const m = String(text).match(/(\d+)\s*beans?.*?cups? of (\d+)/i) || [0, 26, 4];
    const n = Number(m[1]), per = Math.max(1, Math.min(6, Number(m[2])));
    const bean = (x, y, r = 0, cls = '') => `<ellipse class="${cls}" cx="${x}" cy="${y}" rx="10" ry="6.5" fill="#8a5a33" stroke="${INK}" stroke-width="2.5" transform="rotate(${r} ${x} ${y})"/>`;
    let s = `<rect x="20" y="318" width="560" height="14" rx="7" fill="${CARD}" stroke="${INK}" stroke-width="4"/>`;
    for (let i = 0, row = 0, k = 0; i < Math.min(n, 30); i++, k++) { const w = 7 - row; if (k >= w) { row++; k = 0; } s += bean(115 - ((7 - row) - 1) * 10 + k * 20 + (row % 2) * 4, 306 - row * 12, (i * 47) % 70 - 35); }
    s += `<path d="M190 262h40" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M222 250l14 12-14 12" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
    const cup = (x, fill, k, cls = '') => {
      let c = `<path d="M${x - 40} 222h80l-9 96h-62z" fill="${fill}" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>` +
        `<path d="M${x - 30} 240v60" stroke="rgba(255,255,255,.55)" stroke-width="6" stroke-linecap="round"/>`;
      for (let j = 0; j < k; j++) c += `<g class="${cls ? cls + ' qa-d' + (j % 4) : ''}">${bean(x - 14 + (j % 2) * 28, 302 - Math.floor(j / 2) * 22, (j % 3) * 20 - 20)}</g>`;
      return c;
    };
    s += cup(290, CYAN, per) + cup(390, PINK, per) + cup(490, LIME, per, 'qa-drop');
    s += `<text x="560" y="290" font-family="Bungee" font-size="30" fill="${INK}">…</text>`;
    return s + labelTag(390, 150, `CUPS OF ${per}`) + `<g ${T(0, 0)}>${labelTag(115, 360, 'LEFT OVER?', 'qa-pop')}</g>` +
      labelTag(115, 170, `${n} BEANS`);
  },
  // A drum: plastic wrap pulled tight over a bowl; set on the speaker, the rice on top jumps (science 04).
  drum(text) {
    const onSpeaker = /speaker|rice/i.test(text), Y = onSpeaker ? 210 : 230;
    let s = '';
    if (onSpeaker) {
      s += `<rect x="200" y="${Y + 80}" width="200" height="100" rx="14" fill="${INK}" transform="translate(8 8)"/><rect x="200" y="${Y + 80}" width="200" height="100" rx="14" fill="#3f444b" stroke="${INK}" stroke-width="5"/>` +
        `<circle cx="300" cy="${Y + 130}" r="36" fill="#5f5f6b" stroke="${INK}" stroke-width="4"/><circle cx="300" cy="${Y + 130}" r="14" fill="#9ea3a8" stroke="${INK}" stroke-width="3.5"/>` +
        [0, 1, 2].map((i) => `<path class="qa-pulse qa-d${i}" d="M${184 - i * 22} ${Y + 100}q-16 30 0 60M${416 + i * 22} ${Y + 100}q16 30 0 60" fill="none" stroke="${PURPLE}" stroke-width="6" stroke-linecap="round"/>`).join('');
    } else s += `<rect x="40" y="${Y + 80}" width="520" height="16" rx="8" fill="${CARD}" stroke="${INK}" stroke-width="4"/>`;
    s += `<path d="M196 ${Y}h208q-8 80 -104 80t-104 -80z" fill="${CYAN}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
      `<path d="M220 ${Y + 20}q20 40 60 50" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="7" stroke-linecap="round"/>` +
      `<g class="${onSpeaker ? '' : 'qa-reveal'}"><ellipse cx="300" cy="${Y}" rx="112" ry="18" fill="rgba(216,246,255,.9)" stroke="${INK}" stroke-width="4"/>` +
      `<path d="M226 ${Y - 6}l40 -4M330 ${Y + 6}l36 -6" stroke="#fff" stroke-width="5" stroke-linecap="round"/></g>` +
      `<path d="M190 ${Y + 8}q110 26 220 0" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><path d="M190 ${Y + 8}q110 26 220 0" fill="none" stroke="${PINK}" stroke-width="5" stroke-linecap="round"/>`;
    if (onSpeaker) {
      s += [[262, -6], [284, 2], [300, -4], [318, 3], [338, -5], [276, -2]].map(([x, dy], i) => `<g class="qa-bob qa-d${i % 4}"><ellipse cx="${x}" cy="${Y - 12 + dy}" rx="6" ry="3.5" fill="#fff" stroke="${INK}" stroke-width="2.5" transform="rotate(${i * 35} ${x} ${Y - 12 + dy})"/></g>`).join('');
      return s + labelTag(300, 60, 'RICE JUMPS') + labelTag(300, 106, 'SPEAKER BELOW', '');
    }
    return s + labelTag(300, 90, 'TIGHT AS A DRUM') + labelTag(470, Y + 6, 'BAND', 'qa-pop');
  },
  // Three evidence stations: battery + LED · flashlight + solar calculator · warm hands on cool water (science 04).
  station(text) {
    const t = String(text), on = /lamp/i.test(t) && !/sun|warm/i.test(t) ? [0] : /sun|warm/i.test(t) ? [1, 2] : [0, 1, 2];
    const box = (i, title, body) => `<g opacity="${on.includes(i) ? 1 : 0.4}"><rect x="${28 + i * 188}" y="118" width="170" height="220" rx="14" fill="${INK}" transform="translate(6 6)"/>` +
      `<rect x="${28 + i * 188}" y="118" width="170" height="220" rx="14" fill="#fff" stroke="${INK}" stroke-width="5"/>${body}${labelTag(113 + i * 188, 300, title)}</g>`;
    const lamp = `<rect x="52" y="196" width="78" height="40" rx="8" fill="${LIME}" stroke="${INK}" stroke-width="4"/><rect x="130" y="206" width="8" height="20" rx="2" fill="${INK}"/>` +
      `<rect x="56" y="196" width="22" height="40" rx="6" fill="${INK}"/><text x="102" y="224" text-anchor="middle" font-family="Bungee" font-size="18" fill="${INK}">AA</text>` +
      wire('M138 216C160 216 160 186 170 176', RED) + `<circle class="qa-glow" cx="168" cy="160" r="26" fill="${YEL}" opacity=".6"/>` +
      `<path d="M156 176v-18a12 12 0 0 1 24 0v18z" fill="${RED}" stroke="${INK}" stroke-width="4"/><path d="M162 176v14M174 176v10" stroke="${INK}" stroke-width="3.5"/>`;
    const sun = `<g ${T(248, 160, 1, 30)}><rect x="-14" y="-40" width="28" height="56" rx="6" fill="${ORANGE}" stroke="${INK}" stroke-width="4"/><rect x="-20" y="12" width="40" height="18" rx="6" fill="${YEL}" stroke="${INK}" stroke-width="4"/></g>` +
      `<path class="qa-glow" d="M236 184L268 262h70l-28 -96z" fill="${YEL}" opacity=".55"/>` +
      `<rect x="262" y="214" width="76" height="72" rx="8" fill="#5f5f6b" stroke="${INK}" stroke-width="4"/><rect x="270" y="222" width="60" height="16" rx="3" fill="#0a5f8a" stroke="${INK}" stroke-width="2"/>` +
      `<rect x="270" y="244" width="60" height="18" rx="3" fill="#eaffd0" stroke="${INK}" stroke-width="2"/><text x="324" y="259" text-anchor="end" font-family="Fjalla One" font-size="15" fill="${INK}">8.8</text>` +
      [0, 1, 2].map((i) => `<rect x="${272 + i * 20}" y="268" width="14" height="10" rx="2" fill="${FOIL}" stroke="${INK}" stroke-width="1.5"/>`).join('');
    const cup = `<path d="M458 196h70l-8 82h-54z" fill="#d8f6ff" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/><path d="M462 214h62" stroke="#39c8ff" stroke-width="4"/>` +
      `<g ${T(440, 262, 0.42, 40)}>${palm(SKIN[0], ORANGE)}</g><g ${T(546, 262, 0.42, -40)}>${palm(SKIN[2], ORANGE)}</g>` +
      [0, 1].map((i) => `<path class="qa-rise qa-d${i}" d="M${478 + i * 26} 186q-8 -10 0 -20t0 -20" fill="none" stroke="${RED}" stroke-width="4" stroke-linecap="round"/>`).join('');
    return box(0, 'LAMP', lamp) + box(1, 'SUN', sun) + box(2, 'WARM CUP', cup) + labelTag(300, 46, 'WHERE DID IT START?', 'qa-pop');
  },
  // Three faces in a row (Keeper Wren · an open book · Quill), each on its own foil island with a clip tab (ELA 04).
  faces(text) {
    const foil = /foil|cover/i.test(text);
    const X = [130, 300, 470], names = ['WREN', 'BOOK', 'QUILL'];
    let s = cardboard(40, 120, 520, 220);
    X.forEach((x, i) => {
      const pad = foil ? `<g class="qa-drop qa-d${i}"><rect x="${x - 10}" y="268" width="20" height="40" rx="4" fill="${FOIL}" stroke="${INK}" stroke-width="3.5"/>` +
        `<circle cx="${x}" cy="210" r="62" fill="${FOIL}" stroke="${INK}" stroke-width="4.5"/><path d="M${x - 40} ${190}q20 -20 46 -16" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/></g>`
        : `<circle cx="${x}" cy="210" r="62" fill="#fff8f6" stroke="${INK}" stroke-width="3.5" stroke-dasharray="${foil ? 0 : '8 6'}"/>`;
      let face;
      if (i === 1) face = `<path d="M${x - 40} 196q20 -10 40 0v36q-20 -10 -40 0zM${x} 196q20 -10 40 0v36q-20 -10 -40 0z" fill="#fff" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
        `<path d="M${x - 32} 210h24M${x - 32} 220h20M${x + 8} 210h24M${x + 8} 220h20" stroke="#9ea3a8" stroke-width="3"/>`;
      else face = `<circle cx="${x}" cy="214" r="30" fill="${foil ? 'none' : SKIN[i === 0 ? 2 : 1]}" stroke="${INK}" stroke-width="4"/>` +
        `<circle cx="${x - 10}" cy="210" r="4" fill="${INK}"/><circle cx="${x + 10}" cy="210" r="4" fill="${INK}"/><path d="M${x - 10} 226q10 8 20 0" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>` +
        (i === 0 ? `<path d="M${x - 34} 196q34 -30 68 0z" fill="${foil ? 'none' : '#0a5f8a'}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M${x - 40} 196h80" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
          : `<path d="M${x + 24} 200q22 -40 10 -60q-10 30 -18 54z" fill="${foil ? 'none' : '#fff'}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>`);
      s += pad + `<g ${foil ? 'opacity=".75"' : ''}>${face}</g>` + labelTag(x, 18 + 60, names[i]);
    });
    if (foil) s += [215, 385].map((x) => `<g class="qa-pop"><path d="M${x} 190v40" stroke="${RED}" stroke-width="5" stroke-dasharray="6 6" stroke-linecap="round"/></g>`).join('') + labelTag(300, 350, 'FOILS MUST NOT TOUCH');
    else s += `<g class="qa-write"><g ${T(520, 250, 1, 30)}><rect x="-10" y="-120" width="20" height="96" fill="${YEL}" stroke="${INK}" stroke-width="4"/><path d="M-10 -24h20l-10 24z" fill="#ff9450" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M-4 -8h8l-4 8z" fill="${INK}"/></g></g>`;
    return s;
  },
  // ── quests 05 ──
  // Three folded cards on sponge spacers over ONE long foil strip clipped to EARTH. Press a card and its foil
  // underside meets the strip (math 05: BACK · CUT · HOP).
  'cards-strip'() {
    const m = mini(20, 12, 0.5), [ex, ey] = m.earth;
    const sponge = (x, y, h, cls = '') => `<g class="${cls}"><rect x="${x}" y="${y}" width="16" height="${h}" rx="4" fill="${YEL}" stroke="${INK}" stroke-width="3"/><circle cx="${x + 8}" cy="${y + h / 2}" r="2.5" fill="#e0a400"/></g>`;
    const card = (x, dy) => `<rect x="${x - 56}" y="${252 + dy}" width="112" height="22" rx="5" fill="#fff8f6" stroke="${INK}" stroke-width="4"/>` +
      `<path d="M${x - 46} ${260 + dy}h92" stroke="#39c8ff" stroke-width="2.5"/>` +
      `<rect x="${x - 44}" y="${272 + dy}" width="88" height="8" rx="2" fill="${FOIL}" stroke="${INK}" stroke-width="3"/>`;
    let s = `<rect x="48" y="318" width="520" height="34" rx="10" fill="${INK}"/><rect x="40" y="310" width="520" height="34" rx="10" fill="${CARD}" stroke="${INK}" stroke-width="5"/>` +
      `<rect x="60" y="298" width="490" height="14" rx="3" fill="${FOIL}" stroke="${INK}" stroke-width="3.5"/><path d="M84 303h110M300 303h90" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`;
    [[220, 'BACK'], [340, 'CUT'], [460, 'HOP']].forEach(([x, name], i) => {
      if (i === 1) {   // the pressed card: foil meets the strip (resting state), the finger rides on it
        s += sponge(x - 56, 290, 8, 'qa-squash') + sponge(x + 40, 290, 8, 'qa-squash') +
          `<ellipse class="qa-glow" cx="${x}" cy="298" rx="54" ry="13" fill="${YEL}" opacity=".75"/>` +
          `<g class="qa-squeeze">${card(x, 18)}<g ${T(x + 10, 270)}>${finger(SKIN[1], CYAN)}</g></g>`;
      } else s += sponge(x - 56, 278, 20) + sponge(x + 40, 278, 20) + card(x, 0);
      s += labelTag(x, 362, name);
    });
    return s + wire(`M72 218C72 160 ${ex} 160 ${ex} ${ey}`, '#fff') + m.svg + `<g ${T(72, 300)}><g class="qa-clipin">${gator('#fff')}</g></g>` +
      labelTag(150, 196, 'EARTH') + labelTag(496, 150, 'ONE RAIL', 'qa-pop');
  },
  // Foley keys (ELA 05): a cup of water with a foil strip taped inside (UP clips above the water; a dipped finger
  // closes the loop) · a thick pencil zigzag clipped to RIGHT, and a spoon on CLICK.
  foley(text) {
    const t = String(text), zig = /zigzag|pencil|spoon/i.test(t), clip = /\bclip\b|dip/i.test(t) || zig;
    const m = mini(225, 6, 0.5, zig ? ['right', 'click'] : clip ? ['up'] : []), [ux, uy] = m.pad('up'), [rx, ry] = m.pad('right'), [cx, cy] = m.pad('click');
    // the cup
    let cup = `<path d="M86 160h148l-16 196h-116z" fill="rgba(216,246,255,.55)"/><path d="M93 246h134l-9 106h-116z" fill="#39c8ff"/>` +
      `<path d="M93 246q17 -8 33 0t34 0t34 0t33 0" fill="none" stroke="#1a9fd6" stroke-width="4" stroke-linecap="round"/>` +
      `<g class="${clip ? '' : 'qa-drop'}"><rect x="196" y="150" width="16" height="196" rx="3" fill="${FOIL}" stroke="${INK}" stroke-width="3.5" transform="rotate(-4.6 204 248)"/></g>` +
      `<path d="M86 160h148l-16 196h-116z" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M100 176l10 150" stroke="rgba(255,255,255,.7)" stroke-width="6" stroke-linecap="round"/>` +
      tape(184, 160, 42, 0, clip ? '' : 'qa-slap');
    if (clip) cup += wire(`M204 128C204 80 ${ux} 90 ${ux} ${uy}`, PINK) + `<g ${T(204, 206)}><g class="${zig ? '' : 'qa-clipin'}">${gator(PINK)}</g></g>` +
      [0, 1].map((i) => `<ellipse class="qa-pulse qa-d${i}" cx="130" cy="248" rx="${22 + i * 14}" ry="${5 + i * 3}" fill="none" stroke="#fff" stroke-width="3"/>`).join('') +
      `<g ${T(130, 270)}><g class="${zig ? '' : 'qa-press'}">${finger(SKIN[2], ORANGE)}</g></g>`;
    cup += labelTag(160, 372, 'WATER');
    // the pencil zigzag and the spoon
    const zz = 'M330 300L368 196L406 300L444 196L482 300L506 236';
    let pen = `<rect x="300" y="170" width="220" height="170" rx="6" fill="#fff" stroke="${INK}" stroke-width="4"/><rect x="314" y="286" width="32" height="40" rx="4" fill="#3f444b"/>` +
      `<path class="${zig ? 'qa-lay' : ''}" pathLength="1000" d="${zz}" fill="none" stroke="#3f444b" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<g class="${zig ? 'qa-shade' : ''}"><g ${T(506, 236, 1, 8)}><rect x="-10" y="-120" width="20" height="96" fill="${YEL}" stroke="${INK}" stroke-width="4"/>` +
      `<path d="M-10 -24h20l-10 24z" fill="#ff9450" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M-4 -8h8l-4 8z" fill="${INK}"/></g></g>` +
      `<path d="M560 196v140" stroke="${INK}" stroke-width="16" stroke-linecap="round"/><path d="M560 196v140" stroke="${FOIL}" stroke-width="9" stroke-linecap="round"/>` +
      `<ellipse cx="560" cy="200" rx="20" ry="28" fill="${FOIL}" stroke="${INK}" stroke-width="4"/><path d="M550 186q4 -8 12 -8" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    if (zig) pen += wire(`M329 220C329 140 ${rx} 140 ${rx} ${ry}`, LIME) + wire(`M560 96C560 40 ${cx + 30} 90 ${cx} ${cy}`, ORANGE) +
      `<g ${T(329, 296)}><g class="qa-clipin">${gator(LIME)}</g></g><g ${T(560, 176)}><g class="qa-clipin">${gator(ORANGE)}</g></g>` +
      `<g ${T(425, 250)}><g class="qa-press">${finger(SKIN[1], CYAN)}</g></g>`;
    pen += labelTag(400, 372, 'PENCIL') + labelTag(538, 372, 'SPOON');
    return m.svg + `<g opacity="${zig ? 0.4 : 1}">${cup}</g><g opacity="${zig ? 1 : 0.4}">${pen}</g>`;
  },
  // The door-stop switch (science 05), the box from above: the door swings in and stops on a folded-card switch
  // taped to the wall; the sponge keeps the jaws apart until the door squeezes them. SPACE rings the chime.
  doorstop(text) {
    const t = String(text), count = /\b10\b|count/i.test(t), taping = /\btape\b/i.test(t);
    const m = mini(400, 10, 0.5, ['space']), [sx, sy] = m.pad('space'), [ex, ey] = m.earth;
    const wall = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${CARD}" stroke="${INK}" stroke-width="4"/>`;
    let s = `<rect x="98" y="128" width="380" height="240" rx="8" fill="${INK}"/><rect x="90" y="120" width="380" height="240" rx="8" fill="#fff3b8" stroke="${INK}" stroke-width="5"/>` +
      wall(90, 120, 380, 18) + wall(90, 120, 18, 240) + wall(452, 120, 18, 240) + wall(90, 342, 54, 18) + wall(280, 342, 190, 18) +
      `<rect x="150" y="344" width="130" height="12" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="6 5" opacity=".5"/>` +
      `<path class="qa-lay" pathLength="1000" d="M276 336A126 126 0 0 0 160 216" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>` +
      `<path d="M150 226l10 -10 4 14" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<circle class="qa-glow" cx="124" cy="276" r="36" fill="${YEL}" opacity=".6"/>` +
      // the switch: wall jaw · foil · foil · door jaw, a squashed sponge at the top end
      `<rect x="108" y="232" width="12" height="76" rx="3" fill="#fff8f6" stroke="${INK}" stroke-width="3"/><rect x="119" y="244" width="5" height="60" fill="${FOIL}" stroke="${INK}" stroke-width="2"/>` +
      `<rect x="124" y="244" width="5" height="60" fill="${FOIL}" stroke="${INK}" stroke-width="2"/><rect x="128" y="232" width="12" height="76" rx="3" fill="#fff8f6" stroke="${INK}" stroke-width="3"/>` +
      `<rect class="qa-squash" x="119" y="232" width="10" height="10" rx="3" fill="${YEL}" stroke="${INK}" stroke-width="2.5"/>` +
      (taping ? tape(96, 290, 34, 0) : '') +
      // the door, swung open and stopped on the switch
      `<rect x="140" y="218" width="13" height="134" rx="3" fill="${CYAN}" stroke="${INK}" stroke-width="4"/><circle cx="146" cy="350" r="6" fill="${INK}"/>` +
      wire(`M112 234C104 60 ${ex - 80} ${ey + 70} ${ex} ${ey}`, '#fff') + wire(`M136 234C140 40 ${sx} ${sy + 90} ${sx} ${sy}`, PINK) + m.svg +
      labelTag(300, 250, 'STOPS HERE') + `<path d="M192 268L156 274" stroke="${RED}" stroke-width="4" stroke-dasharray="6 6" stroke-linecap="round"/>` +
      labelTag(270, 40, 'DING!', 'qa-pop') + labelTag(380, 180, 'SPONGE') + `<path d="M326 196L134 236" stroke="${INK}" stroke-width="3" stroke-dasharray="5 5" opacity=".6"/>`;
    return s + (count ? labelTag(300, 372, 'OPEN IT 10 TIMES') : labelTag(215, 372, 'DOOR'));
  },
  // ── quests 06–07 ──
  // The Wheel Plate (math 06): a paper plate, a big marker X, a foil wedge in each of its four parts with a gap along
  // the X. Folding step: each wedge runs over the rim as a tab, and a clip bites every tab.
  plate(text) {
    const rim = /\brim\b|fold/i.test(text), cx = 300, cy = rim ? 214 : 214, R = rim ? 136 : 172;
    const P = (r, a) => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)];
    let s = `<circle cx="${cx + 8}" cy="${cy + 8}" r="${R}" fill="${INK}"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="#fff" stroke="${INK}" stroke-width="5"/>` +
      Array.from({ length: 40 }, (_, i) => { const [x1, y1] = P(R * 0.8, i * 9), [x2, y2] = P(R * 0.96, i * 9); return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="#e3e6ec" stroke-width="3"/>`; }).join('') +
      `<circle cx="${cx}" cy="${cy}" r="${R * 0.76}" fill="#fbf7f2" stroke="#d5d9df" stroke-width="4"/>`;
    // the marker X (it shows in the gaps between wedges)
    const [a1, b1] = P(R * 0.97, -135), [a2, b2] = P(R * 0.97, 45), [a3, b3] = P(R * 0.97, -45), [a4, b4] = P(R * 0.97, 135);
    s += `<path d="M${a1} ${b1}L${a2} ${b2}M${a3} ${b3}L${a4} ${b4}" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>`;
    const r1 = rim ? R + 4 : R * 0.7, r0 = 18, half = 38;
    const wedge = (mid) => { const ox = 9 * Math.cos(mid * Math.PI / 180), oy = 9 * Math.sin(mid * Math.PI / 180);
      const [x1, y1] = P(r1, mid - half), [x2, y2] = P(r1, mid + half), [x3, y3] = P(r0, mid + half), [x4, y4] = P(r0, mid - half);
      return `<g transform="translate(${ox.toFixed(1)} ${oy.toFixed(1)})"><path d="M${x1.toFixed(1)} ${y1.toFixed(1)}A${r1} ${r1} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}L${x3.toFixed(1)} ${y3.toFixed(1)}A${r0} ${r0} 0 0 0 ${x4.toFixed(1)} ${y4.toFixed(1)}Z" fill="${FOIL}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
        (() => { const [p, q] = P(r1 * 0.55, mid - 12), [u, v] = P(r1 * 0.75, mid + 10); return `<path d="M${p.toFixed(1)} ${q.toFixed(1)}L${u.toFixed(1)} ${v.toFixed(1)}" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`; })() + '</g>'; };
    [-90, 0, 90, 180].forEach((mid, i) => { s += `<g class="${rim ? '' : `qa-drop qa-d${i}`}">${wedge(mid)}</g>`; });
    if (!rim) {
      const [gx, gy] = P(70, -45);
      return s + tape(cx - 60, cy - 120, 46, -12) + tape(cx + 70, cy + 10, 46, 70, 'qa-slap qa-d1') +
        labelTag(520, 40, 'GAP', 'qa-pop') + `<path d="M520 78L${gx.toFixed(0)} ${gy.toFixed(0)}" stroke="${RED}" stroke-width="4" stroke-dasharray="7 6" stroke-linecap="round"/>` +
        labelTag(70, 340, 'X') + `<path d="M116 350L${P(R * 0.9, 135)[0].toFixed(0)} ${P(R * 0.9, 135)[1].toFixed(0)}" stroke="${RED}" stroke-width="4" stroke-dasharray="7 6" stroke-linecap="round"/>` +
        labelTag(80, 40, 'FOIL') + `<path d="M110 78L${P(R * 0.45, -150)[0].toFixed(0)} ${P(R * 0.45, -150)[1].toFixed(0)}" stroke="${RED}" stroke-width="4" stroke-dasharray="7 6" stroke-linecap="round"/>`;
    }
    // tabs folded over the rim, a clip on each
    const cols = [PINK, LIME, ORANGE, CYAN];
    [-90, 0, 90, 180].forEach((mid, i) => {
      const [tx, ty] = P(R - 4, mid);
      s += `<g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) rotate(${mid + 90})"><rect x="-22" y="-10" width="44" height="18" rx="4" fill="${FOIL2}" stroke="${INK}" stroke-width="3.5"/>` +
        `<g transform="scale(.8)"><g class="qa-clipin qa-d${i}">${gator(cols[i])}</g></g></g>`;
    });
    return s + labelTag(500, 24, 'FOLD OVER') + `<path d="M450 62L336 ${cy - R + 4}" stroke="${RED}" stroke-width="4" stroke-dasharray="7 6" stroke-linecap="round"/>`;
  },
  // A paper circle cut by an X into fourths, three colored; dashed cuts split each fourth in 2 (math 06 predict).
  circle() {
    const cx = 190, cy = 222, R = 150, P = (r, a) => [(cx + r * Math.cos(a * Math.PI / 180)).toFixed(1), (cy + r * Math.sin(a * Math.PI / 180)).toFixed(1)];
    const sector = (a0, a1, fill) => { const [x1, y1] = P(R, a0), [x2, y2] = P(R, a1); return `<path d="M${cx} ${cy}L${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}Z" fill="${fill}"/>`; };
    let s = `<circle cx="${cx + 8}" cy="${cy + 8}" r="${R}" fill="${INK}"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="#fff"/>` +
      sector(-135, -45, ORANGE) + sector(-45, 45, ORANGE) + sector(45, 135, ORANGE) + `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${INK}" stroke-width="5"/>`;
    const line = (a, dash) => { const [x1, y1] = P(R, a), [x2, y2] = P(R, a + 180); return `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${dash ? RED : INK}" stroke-width="${dash ? 5 : 6}" ${dash ? 'stroke-dasharray="12 9" class="qa-reveal"' : ''} stroke-linecap="round"/>`; };
    s += line(-45, false) + line(45, false) + line(-90, true) + line(0, true);
    const nums = [-112, -68, -22, 22, 68, 112].map((a, i) => { const [x, y] = P(R * 0.68, a); return `<g class="qa-pop qa-d${i % 4}"><circle cx="${x}" cy="${y}" r="17" fill="#fff" stroke="${INK}" stroke-width="3"/><text x="${x}" y="${(+y + 7).toFixed(1)}" text-anchor="middle" font-family="Bungee" font-size="18" fill="${INK}">${i + 1}</text></g>`; }).join('');
    return s + nums + labelTag(470, 40, '3 OF 4') +
      `<path d="M470 92v40" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M456 122l14 16 14-16" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<g class="qa-think"><circle cx="470" cy="216" r="70" fill="#fff" stroke="${INK}" stroke-width="5"/><circle cx="396" cy="292" r="12" fill="#fff" stroke="${INK}" stroke-width="4"/><circle cx="378" cy="318" r="7" fill="#fff" stroke="${INK}" stroke-width="3.5"/>` +
      `<text x="470" y="210" text-anchor="middle" font-family="Bungee" font-size="40" fill="${PURPLE}">? OF 8</text><text x="470" y="248" text-anchor="middle" font-family="Fjalla One" font-size="22" fill="${INK}">MORE COLOR?</text></g>`;
  },
  // A paper strip folded in half three times (1 → 2 → 4 → 8 layers), then opened: eight equal parts (math 07).
  eighths() {
    const stack = (x, w, n) => Array.from({ length: n }, (_, i) => `<rect x="${x + (n - 1 - i) * 3}" y="${100 - (n - 1 - i) * 4}" width="${w}" height="34" rx="3" fill="${i % 2 ? '#fff' : '#fff8f6'}" stroke="${INK}" stroke-width="3"/>`).join('');
    const arrow = (x) => `<path d="M${x} 118h30" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M${x + 22} 108l10 10-10 10" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
    let s = labelTag(300, 8, 'HALF, HALF, HALF') +
      stack(30, 168, 1) + arrow(212) + stack(256, 84, 2) + arrow(354) + stack(398, 42, 4) + arrow(462) + stack(506, 22, 8) +
      `<text x="114" y="166" text-anchor="middle" font-family="Fjalla One" font-size="20" fill="${INK}">1 STRIP</text>` +
      `<text x="525" y="166" text-anchor="middle" font-family="Fjalla One" font-size="20" fill="${INK}">8 LAYERS</text>` +
      `<path d="M300 178v34" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M290 202l10 12 10-12" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><text x="318" y="204" font-family="Fjalla One" font-size="20" fill="${INK}">OPEN IT</text>`;
    const X0 = 40, W = 520, u = W / 8, Y = 226;
    s += `<rect x="${X0 + 6}" y="${Y + 6}" width="${W}" height="72" rx="4" fill="${INK}"/>`;
    for (let i = 0; i < 8; i++) s += `<rect x="${X0 + i * u}" y="${Y}" width="${u}" height="72" fill="${i === 0 ? YEL : i % 2 ? '#fff' : '#f3ece6'}"/>`;
    s += `<rect x="${X0}" y="${Y}" width="${W}" height="72" rx="4" fill="none" stroke="${INK}" stroke-width="4"/>` +
      Array.from({ length: 7 }, (_, i) => `<path d="M${X0 + (i + 1) * u} ${Y}v72" stroke="${INK}" stroke-width="3" stroke-dasharray="8 6"/>`).join('') +
      `<text x="${X0 + u / 2}" y="${Y + 46}" text-anchor="middle" font-family="Bungee" font-size="24" fill="${INK}">1/8</text>`;
    for (let i = 0; i < 8; i++) s += `<g class="qa-pop qa-d${i % 4}"><circle cx="${X0 + (i + 0.5) * u}" cy="${Y + 102}" r="17" fill="#fff" stroke="${INK}" stroke-width="3"/><text x="${X0 + (i + 0.5) * u}" y="${Y + 109}" text-anchor="middle" font-family="Bungee" font-size="18" fill="${INK}">${i + 1}</text></g>`;
    return s + labelTag(300, 368, '8 EQUAL PARTS');
  },
  // The jump tape: two folded strips taped end to end, a tick at every fold, 0 · 1 · 2 written big (math 07).
  jumptape() {
    const X0 = 40, U = 260, e = U / 8, Y = 196;
    let s = `<rect x="${X0 + 6}" y="${Y + 6}" width="${2 * U}" height="64" rx="3" fill="${INK}"/>` +
      `<rect x="${X0}" y="${Y}" width="${U}" height="64" fill="#fff8f6" stroke="${INK}" stroke-width="4"/><rect x="${X0 + U}" y="${Y}" width="${U}" height="64" fill="#fff" stroke="${INK}" stroke-width="4"/>`;
    for (let i = 0; i <= 16; i++) { const x = X0 + i * e, big = i % 8 === 0, mid = i % 4 === 0;
      s += `<path d="M${x} ${Y}v${big ? 64 : mid ? 34 : 22}" stroke="${INK}" stroke-width="${big ? 6 : 3}"/>`;
      if (!big) s += `<path d="M${x} ${Y + (mid ? 34 : 22)}v${64 - (mid ? 34 : 22)}" stroke="#c5c9ce" stroke-width="2" stroke-dasharray="5 5"/>`; }
    s += `<g transform="rotate(-8 ${X0 + U} ${Y + 32})"><rect class="qa-slap" x="${X0 + U - 22}" y="${Y - 12}" width="44" height="88" rx="3" fill="rgba(255,243,184,.85)" stroke="${INK}" stroke-width="2.5"/></g>`;
    [0, 1, 2].forEach((n) => { s += `<g class="qa-pop qa-d${n}"><text x="${X0 + n * U}" y="${Y + 112}" text-anchor="middle" font-family="Bungee" font-size="40" fill="${RED}">${n}</text></g>`; });
    s += `<path d="M${X0} 132v-14h${U}v14" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` + labelTag(X0 + U / 2, 66, '1 UNIT') +
      `<path d="M${X0 + e / 2} ${Y - 4}v-10" stroke="${INK}" stroke-width="3"/>` + `<text x="${X0 + e / 2 + 4}" y="${Y - 20}" text-anchor="middle" font-family="Fjalla One" font-size="22" fill="${INK}">1/8</text>` +
      labelTag(X0 + 1.5 * U, 66, 'TAPE') + `<path d="M${X0 + 1.5 * U - 50} 104L${X0 + U + 10} ${Y - 10}" stroke="${INK}" stroke-width="3" stroke-dasharray="6 6"/>`;
    return s + `<g class="qa-write"><g ${T(X0 + U + 5 * e, Y + 8, 1, 35)}><rect x="-14" y="-120" width="28" height="110" rx="8" fill="${PURPLE}" stroke="${INK}" stroke-width="4"/><path d="M-14 -10h28l-14 24z" fill="#fff" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M-4 8l4 7 4-7z" fill="${INK}"/></g></g>` +
      labelTag(300, 366, 'JUMP TAPE');
  },
  // The kicker (math 07), side view: a cardboard chute with both long edges folded up, leaning on one book, its foot
  // taped at 0 of the jump tape. Predict: one gentle push at the top; where will the cap's FRONT edge stop?
  kicker(text) {
    const predict = /predict|push the cap|which mark/i.test(text);
    const U = 140, X0 = 300;
    const cap = (x, y, r = 0, extra = '') => `<g ${extra} ${T(x, y, 1, r)}><rect x="-18" y="-16" width="36" height="16" rx="4" fill="${RED}" stroke="${INK}" stroke-width="3.5"/><path d="M-10 -14v12M-2 -14v12M6 -14v12M14 -14v12" stroke="${REDD}" stroke-width="2.5"/></g>`;
    let s = `<rect x="-20" y="300" width="640" height="140" fill="#ffe3c2" stroke="${INK}" stroke-width="4"/>` +
      // the jump tape lying on the table, 0 at the kicker's foot
      `<rect x="${X0}" y="338" width="${2 * U}" height="20" fill="#fff8f6" stroke="${INK}" stroke-width="3"/>` +
      Array.from({ length: 17 }, (_, i) => `<path d="M${X0 + i * U / 8} 338v${i % 8 ? (i % 4 ? 7 : 12) : 20}" stroke="${INK}" stroke-width="${i % 8 ? 2.5 : 5}"/>`).join('') +
      [0, 1, 2].map((n) => `<text x="${X0 + n * U - (n === 2 ? 4 : 0)}" y="392" text-anchor="middle" font-family="Bungee" font-size="28" fill="${RED}">${n}</text>`).join('') +
      // the book
      `<rect x="36" y="276" width="140" height="60" rx="6" fill="${INK}"/><rect x="30" y="270" width="140" height="60" rx="6" fill="${RED}" stroke="${INK}" stroke-width="4.5"/>` +
      `<rect x="30" y="270" width="140" height="14" rx="4" fill="#fff" stroke="${INK}" stroke-width="3.5"/><path d="M40 277h120" stroke="#c5c9ce" stroke-width="2"/>` +
      `<text x="100" y="318" text-anchor="middle" font-family="Bungee" font-size="20" fill="#fff">BOOK</text>` +
      // the chute: the side wall (a folded-up edge) shows as a band above the floor of the chute
      `<path d="M112 244L304 316V338L112 266Z" fill="${CARD}" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/><path d="M112 256L304 328" stroke="${CARD2}" stroke-width="3"/>` +
      tape(280, 322, 44, 0, predict ? '' : 'qa-slap');
    if (!predict) {
      // end view inset: a flat card, both long edges folded up
      s += `<rect x="388" y="24" width="190" height="156" rx="14" fill="#fff" stroke="${INK}" stroke-width="4"/>` +
        `<path d="M418 70V140H548V70" fill="none" stroke="${INK}" stroke-width="18" stroke-linejoin="round" stroke-linecap="round"/><path d="M418 70V140H548V70" fill="none" stroke="${CARD}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/>` +
        [[418, -1], [548, 1]].map(([x, d]) => `<path d="M${x - d * 44} 136q${d * 8} -40 ${d * 34} -60" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round"/><path d="M${x - d * 18} 80l${d * 8} -6 2 12" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`).join('') +
        `<text x="483" y="168" text-anchor="middle" font-family="Fjalla One" font-size="20" fill="${INK}">END VIEW</text>` +
        labelTag(483, 196, 'EDGES UP') + cap(150, 259, 20) +
        labelTag(212, 170, 'KICKER', 'qa-pop') + `<path d="M212 208L222 270" stroke="${INK}" stroke-width="3" stroke-dasharray="6 6"/>`;
      return s + `<path d="M302 300v-26" stroke="${RED}" stroke-width="4" stroke-dasharray="6 5"/>` + labelTag(170, 362, 'FOOT AT 0');
    }
    const stopX = X0 + U * 11 / 8;
    s += `<path d="M150 252L300 312L${stopX - 18} 330" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="4 10" stroke-linecap="round"/>` +
      cap(220, 284, 20, 'opacity=".3"') + cap(380, 336, 0, 'opacity=".3"') + `<g class="qa-pop">${cap(stopX - 18, 336)}</g>` +
      `<g ${T(134, 254, 0.72)}><g transform="rotate(-62)"><g class="qa-press">${finger(SKIN[1], CYAN)}</g></g></g>` + cap(150, 259, 20) +
      labelTag(286, 176, 'ONE PUSH') +
      `<g class="qa-think"><circle cx="480" cy="104" r="54" fill="#fff" stroke="${INK}" stroke-width="5"/><circle cx="430" cy="170" r="10" fill="#fff" stroke="${INK}" stroke-width="4"/>` +
      `<text x="480" y="128" text-anchor="middle" font-family="Bungee" font-size="66" fill="${PURPLE}">?</text></g>` +
      labelTag(470, 210, 'FRONT EDGE') + `<path d="M${stopX} 248V330" stroke="${RED}" stroke-width="4" stroke-dasharray="6 5"/>`;
    return s;
  },
  // The clothespin telegraph key (science 07), side view: foil wrapped round both handle ends, a tab on each. Squeeze:
  // foil meets foil (the jaws open). Clip step: EARTH bites the top tab, nobody holds it, the key rests open.
  clothespin(text) {
    const clipIt = /\bclip\b/i.test(text);
    const k = pinAt(250, 250, 1, { a: clipIt ? -1.5 : 2, squeeze: !clipIt, fingers: !clipIt });
    let s = k.svg;
    if (!clipIt) return s + labelTag(330, 110, 'TAB') + `<path d="M${k.top[0] - 10} ${k.top[1] + 6}L376 150" stroke="${INK}" stroke-width="3" stroke-dasharray="6 6"/>` +
      labelTag(330, 340, 'FOIL') + `<path d="M368 340L${k.bot[0] - 6} ${k.bot[1] - 40}" stroke="${INK}" stroke-width="3" stroke-dasharray="6 6"/>` +
      labelTag(110, 120, 'SQUEEZE', 'qa-pop') + labelTag(110, 300, 'JAWS OPEN');
    const m = mini(20, 14, 0.5), [ex, ey] = m.earth, [tx, ty] = k.top;
    return m.svg + s + wire(`M${tx} ${ty - 70}C${tx} ${ty - 170} ${ex} ${ey + 120} ${ex} ${ey}`, '#fff', 'qa-clipwire') +
      `<g ${T(tx, ty + 12)}><g class="qa-clipin">${gator('#fff')}</g></g>` + labelTag(520, 120, 'EARTH', 'qa-pop') +
      labelTag(k.bot[0], 352, 'OTHER TAB') + labelTag(150, 330, 'HANDS OFF');
  },
  // The key on its base, and a folder standing up as a wall: later the SENDER hides behind it (science 07).
  keybase() {
    let s = `<rect x="0" y="390" width="600" height="40" fill="#ffe3c2" stroke="${INK}" stroke-width="4"/>` +
      `<rect x="38" y="338" width="90" height="52" rx="4" fill="${CARD2}" stroke="${INK}" stroke-width="4"/>` +
      `<rect x="30" y="326" width="200" height="12" rx="3" fill="${CARD}" stroke="${INK}" stroke-width="4"/>` +
      `<text x="83" y="372" text-anchor="middle" font-family="Bungee" font-size="18" fill="#fff">BASE</text>`;
    const k = pinAt(290, 332, 0.55, { a: 0 });
    s += k.svg + wire(`M${k.top[0]} ${k.top[1] + 4}C${k.top[0] + 20} 240 40 240 0 250`, PINK) + wire(`M${k.bot[0]} ${k.bot[1] - 4}C${k.bot[0]} 400 300 398 0 398`, '#fff') +
      tape(130, 386, 40, 0) + tape(240, 384, 40, -4, 'qa-slap qa-d1') +
      `<g ${T(k.top[0], k.top[1] + 4, 0.5)}>${gator(PINK)}</g><g ${T(k.bot[0], k.bot[1] - 4, 0.5)}><g transform="rotate(180)">${gator('#fff')}</g></g>`;
    // the folder, standing open like a tent
    s += `<g class="qa-drop"><path d="M430 392L440 150L504 158L512 392Z" fill="#e8b94a" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>` +
      `<rect x="424" y="136" width="34" height="20" rx="5" fill="#ffe07a" stroke="${INK}" stroke-width="4"/><path d="M414 392L424 150H486L496 392Z" fill="#ffe07a" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/></g>` +
      `<g ${T(552, 300, 0.66)}>${screen(0, 0, 'SPACE')}</g>`;
    return s + labelTag(456, 74, 'FOLDER WALL') + labelTag(k.top[0] - 30, 200, 'KEY');
  },
  // Short and long (science 07 predict): the key squeezed; a quick pinch makes a short mark, a hold makes a long one.
  keycode() {
    const k = pinAt(210, 280, 0.8, { a: 2, squeeze: true, fingers: true });
    return `<rect x="30" y="28" width="300" height="56" rx="6" fill="#fff8f6" stroke="${INK}" stroke-width="4"/>` +
      `<rect x="54" y="44" width="40" height="24" rx="12" fill="${YEL}" stroke="${INK}" stroke-width="3.5"/>` +
      `<rect x="124" y="44" width="180" height="24" rx="12" fill="${YEL}" stroke="${INK}" stroke-width="3.5"/>` +
      `<text x="74" y="114" text-anchor="middle" font-family="Fjalla One" font-size="22" fill="${INK}">SHORT</text><text x="214" y="114" text-anchor="middle" font-family="Fjalla One" font-size="22" fill="${INK}">LONG</text>` +
      k.svg + `<g ${T(500, 330)}>${screen(0, 0, 'SPACE')}</g>` +
      `<g class="qa-think"><circle cx="486" cy="110" r="62" fill="#fff" stroke="${INK}" stroke-width="5"/><circle cx="470" cy="196" r="11" fill="#fff" stroke="${INK}" stroke-width="4"/>` +
      `<text x="486" y="96" text-anchor="middle" font-family="Bungee" font-size="26" fill="${PURPLE}">SHORT</text><text x="486" y="124" text-anchor="middle" font-family="Fjalla One" font-size="20" fill="${INK}">OR</text>` +
      `<text x="486" y="156" text-anchor="middle" font-family="Bungee" font-size="26" fill="${PURPLE}">LONG?</text></g>`;
  },
  // The receiver card (science 07): a foil EARTH strip along the bottom, three foil pads 0 · 1 · OK, a gap round each.
  receiver() {
    let s = cardboard(40, 110, 520, 250);
    ['0', '1', 'OK'].forEach((lab, i) => { const x = 80 + i * 160;
      s += `<g class="qa-drop qa-d${i}">${foilSq(x, 140, 120, 92)}</g>` + labelTag(x + 60, 246, lab); });
    s += `<g class="qa-drop qa-d3"><rect x="70" y="300" width="460" height="34" rx="4" fill="${FOIL}" stroke="${INK}" stroke-width="4"/><path d="M90 310h120M330 322h140" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>` +
      tape(60, 306, 40, -10) + tape(500, 306, 40, 10, 'qa-slap qa-d1') +
      [220, 380].map((x) => `<path d="M${x} 150v80" stroke="${RED}" stroke-width="4" stroke-dasharray="6 6" stroke-linecap="round"/>`).join('');
    return s + labelTag(300, 372, 'EARTH STRIP') + labelTag(300, 50, 'A GAP ROUND EACH', 'qa-pop');
  },
  // Invent a switch (ELA 07): four ways two foils can touch when something moves. A flap, a slide, a roll, a squeeze.
  invent() {
    const tile = (x, y, name, body) => `<g ${T(x, y)}><rect x="6" y="6" width="272" height="160" rx="16" fill="${INK}"/><rect width="272" height="160" rx="16" fill="#fff" stroke="${INK}" stroke-width="4.5"/>` +
      `${body}<rect x="12" y="12" width="${name.length * 15 + 26}" height="34" rx="17" fill="${YEL}" stroke="${INK}" stroke-width="3"/><text x="${25 + name.length * 7.5}" y="37" text-anchor="middle" font-family="Fjalla One" font-size="22" fill="${INK}">${name}</text></g>`;
    const base = `<rect x="24" y="122" width="224" height="16" rx="4" fill="${CARD}" stroke="${INK}" stroke-width="3.5"/>`;
    const glow = (x, y) => `<ellipse class="qa-glow" cx="${x}" cy="${y}" rx="40" ry="10" fill="${YEL}" opacity=".85"/>`;
    const flap = base + `<rect x="120" y="114" width="100" height="9" fill="${FOIL}" stroke="${INK}" stroke-width="3"/>` + glow(170, 114) +
      `<g transform="rotate(-24 34 112)"><rect x="34" y="96" width="196" height="14" rx="4" fill="${CARD2}" stroke="${INK}" stroke-width="3.5"/><rect x="120" y="108" width="100" height="8" fill="${FOIL}" stroke="${INK}" stroke-width="3"/></g>` +
      `<rect x="20" y="102" width="26" height="22" rx="3" fill="rgba(255,243,184,.9)" stroke="${INK}" stroke-width="2.5"/>` +
      `<path d="M236 30q24 30 8 64" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round"/><path d="M234 86l10 12 10-12" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
    const slide = base + `<rect x="160" y="114" width="70" height="9" fill="${FOIL}" stroke="${INK}" stroke-width="3"/>` + glow(196, 112) +
      `<g class="qa-nudge"><rect x="96" y="84" width="140" height="22" rx="4" fill="${CARD2}" stroke="${INK}" stroke-width="3.5"/><rect x="170" y="104" width="62" height="9" fill="${FOIL}" stroke="${INK}" stroke-width="3"/></g>` +
      `<path d="M70 70h70" stroke="${RED}" stroke-width="5" stroke-linecap="round"/><path d="M130 60l12 10-12 10" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
    const roll = base + `<rect x="60" y="114" width="80" height="9" fill="${FOIL}" stroke="${INK}" stroke-width="3"/><rect x="156" y="114" width="80" height="9" fill="${FOIL}" stroke="${INK}" stroke-width="3"/>` + glow(148, 112) +
      `<circle cx="148" cy="92" r="20" fill="${FOIL}" stroke="${INK}" stroke-width="4"/><path d="M138 84q8 -6 16 0" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>` +
      `<path d="M40 70q40 -14 80 10" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 10"/>`;
    const squeeze = `<rect x="40" y="122" width="190" height="16" rx="4" fill="${CARD}" stroke="${INK}" stroke-width="3.5"/><rect x="80" y="114" width="110" height="9" fill="${FOIL}" stroke="${INK}" stroke-width="3"/>` +
      `<rect class="qa-squash" x="44" y="106" width="30" height="16" rx="4" fill="${YEL}" stroke="${INK}" stroke-width="3"/><rect class="qa-squash" x="196" y="106" width="30" height="16" rx="4" fill="${YEL}" stroke="${INK}" stroke-width="3"/>` + glow(135, 112) +
      `<g class="qa-squeeze"><rect x="40" y="90" width="190" height="16" rx="4" fill="${CARD2}" stroke="${INK}" stroke-width="3.5"/><rect x="80" y="104" width="110" height="9" fill="${FOIL}" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M135 50v28" stroke="${RED}" stroke-width="5" stroke-linecap="round"/><path d="M125 70l10 12 10-12" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    return labelTag(300, 6, 'FOIL TOUCHES FOIL') + tile(14, 58, 'FLAP', flap) + tile(310, 58, 'SLIDE', slide) + tile(14, 240, 'ROLL', roll) + tile(310, 240, 'SQUEEZE', squeeze) +
      `<g class="qa-pop"><circle cx="300" cy="230" r="34" fill="${YEL}" stroke="${INK}" stroke-width="5"/><text x="300" y="248" text-anchor="middle" font-family="Bungee" font-size="44" fill="${INK}">?</text></g>`;
  },
  // From words alone (ELA 07 predict): your switch and its name on one side of a folder wall; only the words go
  // over the wall to a stranger who has card, foil and tape, and a question.
  stranger() {
    const person = (x, y, shirt, skin) => `<g ${T(x, y)}><rect x="-46" y="20" width="92" height="90" rx="30" fill="${shirt}" stroke="${INK}" stroke-width="4.5"/>` +
      `<circle r="36" fill="${skin}" stroke="${INK}" stroke-width="4.5"/><circle cx="-12" cy="-4" r="4.5" fill="${INK}"/><circle cx="12" cy="-4" r="4.5" fill="${INK}"/><path d="M-10 14q10 6 20 0" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>` +
      `<path d="M-34 -14q4 -30 34 -30t34 28q-14 -12 -34 -12t-34 14z" fill="${INK}"/></g>`;
    let s = `<rect x="-20" y="330" width="640" height="110" fill="#ffe3c2" stroke="${INK}" stroke-width="4"/>` +
      // your side: the switch (a flap) and the sheet with its name
      `<rect x="150" y="316" width="112" height="14" rx="4" fill="${CARD}" stroke="${INK}" stroke-width="3.5"/><rect x="196" y="310" width="54" height="7" fill="${FOIL}" stroke="${INK}" stroke-width="2.5"/>` +
      `<g transform="rotate(-24 156 314)"><rect x="156" y="300" width="104" height="12" rx="4" fill="${CARD2}" stroke="${INK}" stroke-width="3.5"/><rect x="196" y="311" width="54" height="6" fill="${FOIL}" stroke="${INK}" stroke-width="2.5"/></g>` +
      `<rect x="146" y="300" width="22" height="18" rx="3" fill="rgba(255,243,184,.9)" stroke="${INK}" stroke-width="2.5"/>` +
      `<g ${T(24, 112, 0.84, -6)}><rect width="150" height="170" rx="8" fill="#fff" stroke="${INK}" stroke-width="4"/><text x="16" y="34" font-family="Fjalla One" font-size="22" fill="${RED}">NAME:</text>` +
      `<path d="M76 36h60" stroke="${INK}" stroke-width="3"/>` + [70, 96, 122, 148].map((y, i) => `<path class="qa-reveal qa-d${i}" d="M16 ${y}h${[118, 96, 110, 70][i]}" stroke="#9ea3a8" stroke-width="5" stroke-linecap="round"/>`).join('') + '</g>' +
      // the folder wall
      `<path d="M290 334L298 100L346 106L352 334Z" fill="#e8b94a" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/><rect x="284" y="86" width="30" height="18" rx="5" fill="#ffe07a" stroke="${INK}" stroke-width="4"/>` +
      `<path d="M278 334L286 98H330L338 334Z" fill="#ffe07a" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
      // the words fly over the wall
      `<path d="M200 110Q300 -10 410 110" fill="none" stroke="${INK}" stroke-width="4" stroke-dasharray="10 10" stroke-linecap="round"/><path d="M396 92l16 20 6-24" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
      labelTag(300, 14, 'WORDS ONLY', 'qa-bob') +
      // the stranger, with parts and no switch
      person(500, 196, ORANGE, SKIN[1]) +
      `<rect x="390" y="314" width="80" height="16" rx="3" fill="${CARD}" stroke="${INK}" stroke-width="3.5"/><rect x="480" y="318" width="44" height="12" fill="${FOIL}" stroke="${INK}" stroke-width="3"/>` +
      `<circle cx="556" cy="314" r="16" fill="#fff" stroke="${INK}" stroke-width="4"/><circle cx="556" cy="314" r="6" fill="${ORANGE}" stroke="${INK}" stroke-width="3"/>` +
      `<g class="qa-think"><circle cx="540" cy="96" r="34" fill="#fff" stroke="${INK}" stroke-width="4.5"/><circle cx="520" cy="146" r="7" fill="#fff" stroke="${INK}" stroke-width="3.5"/><text x="540" y="116" text-anchor="middle" font-family="Bungee" font-size="44" fill="${PURPLE}">?</text></g>`;
    return s + labelTag(140, 356, 'YOUR SWITCH') + labelTag(478, 356, 'STRANGER');
  },
  // Generic: a finger taps a foil pad and it glows.
  tap(text) {
    const dough = /dough|clay/i.test(text);
    return cardboard(70, 160, 460, 200) +
      (dough ? `<path d="M210 290c-6-40 20-70 70-72s84 20 86 56-24 50-74 50-74-8-82-34z" fill="${PURPLE}" stroke="${INK}" stroke-width="5"/>` : foilSq(210, 210, 180, 110)) +
      `<circle class="qa-glow" cx="300" cy="266" r="96" fill="none" stroke="${YEL}" stroke-width="10" stroke-dasharray="6 14" stroke-linecap="round"/>` +
      `<g ${T(300, 250)}><g class="qa-press">${finger(SKIN[0], CYAN)}</g></g>`;
  },
};

/** Every BUILD picture a step may name with "art" ('board' = the real wiring diagram). tools/validate-quests.mjs reads this. */
export const ART_KINDS = Object.freeze([...Object.keys(ART), 'board']);

/**
 * Pick and draw the animated picture for one BUILD step. Returns { kind, svg }.
 * `kind` (a step's "art" field, one of ART_KINDS) wins; otherwise the picture is guessed from the step's words.
 */
export function stepArt(text, kind = null) {
  const t = String(text || '');
  if (kind && ART_KINDS.includes(kind)) return kind === 'board' ? { kind, svg: '' } : drawStep(kind, t);
  const pick = [
    [/clip the wires|clip each|SPACE to [A-Z]/i, 'board'],
    [/zig-zag saw|saw from foil/i, 'saw'],
    [/grid paper|\d+ by \d+ floor|tens line/i, 'floor'],
    [/\bclap\b/i, 'clap'],
    [/START pad|dark square|two roads|every centimeter|craft stick|the probe|thin road/i, 'pencil'],
    [/EARTH and (SPACE|CLICK)|two fingers/i, 'touch2'],
    [/four arrows|touch each one/i, 'arrows'],
    [/rest one finger|bar at the bottom/i, 'earthbar'],
    [/plug|cable/i, 'plug'],
    [/trace the loop/i, 'trace'],
    [/lay the spoon|spoon across/i, 'spoon'],
    [/partner|high five|friend/i, 'partner'],
    [/hook-up|predict|touch only/i, 'predict'],
    [/bracelet|wrap the paper tube|this is your mic|hold the mic/i, /slap|strong/i.test(t) ? 'beat' : 'earth'],
    [/slap|beat|tap its/i, 'beat'],
    [/look around|find one more|swap/i, 'find'],
    [/\bfold\b/i, 'fold'],
    [/(cut|tape) (four|three|\d)|in a row/i, 'pads'],
    [/^label|label the|draw an|write/i, 'label'],
    [/foil (square|strip|pad|dot)|tape a/i, 'foil'],
    [/with another finger|touch the circle/i, 'touch2'],
  ];
  let guess = 'tap';
  for (const [re, k] of pick) if (re.test(t)) { guess = k; break; }
  if (guess === 'board') return { kind: guess, svg: '' };
  return drawStep(guess, t);
}
// A general picture kind can name a more exact picture when the step's words say what is being built (quests 06–07).
const REFINE = [
  ['pads', /paper plate|wedges?/i, 'plate'], ['foil', /wedge/i, 'plate'], ['predict', /paper circle|fourths/i, 'circle'],
  ['fold', /paper strip|in half three/i, 'eighths'], ['fold', /kicker|long edges/i, 'kicker'], ['predict', /kicker|push the cap/i, 'kicker'],
  ['label', /strips end to end|jump tape|0, 1 and 2/i, 'jumptape'],
  ['foil', /clothespin|foil tab/i, 'clothespin'], ['foil', /pinch the key|folder/i, 'keybase'], ['predict', /squeeze short|short, then long/i, 'keycode'],
  ['pads', /0, 1, OK/i, 'receiver'], ['fold', /invent a switch/i, 'invent'], ['predict', /stranger|words alone/i, 'stranger'],
];
function drawStep(kind, t) {
  for (const [k, re, to] of REFINE) if (k === kind && re.test(t)) { kind = to; break; }
  const VB = { pads: '20 30 560 330', label: '20 70 570 290', fold: '60 70 480 260', tap: '50 50 500 330', find: '0 40 600 380',
    foil: /\bclip\b/i.test(t) ? '0 0 600 420' : '20 130 520 290', sandwich: /\bclip\b/i.test(t) ? '0 0 600 420' : '40 60 440 330' };
  return { kind, svg: svg(ART[kind](t), VB[kind] || '0 0 600 420', `qa qa-step qa-step--${kind}`) };
}

// ── REFLECT "why" models: a small picture of the idea behind an exit-ticket answer (a quest item's "show") ──
// Each draws in 320 × 200. "name:args" passes a little data (tape:6x4 = 4 copies of 6; seats:7420; mountain:2).
const pill = (x, y, t, fill = '#fff', size = 20) => { const w = t.length * size * 0.62 + 22; return `<g ${T(x, y)}><rect x="${-w / 2}" y="-15" width="${w}" height="30" rx="15" fill="${fill}" stroke="${INK}" stroke-width="3"/><text y="${size * 0.36}" text-anchor="middle" font-family="Fjalla One" font-size="${size}" fill="${INK}">${esc(t)}</text></g>`; };
const bulb = (x, y, on = false) => `<g ${T(x, y)}><circle r="17" fill="${on ? YEL : '#c5c9ce'}" stroke="${INK}" stroke-width="3.5"/><rect x="-8" y="14" width="16" height="10" rx="2" fill="#9ea3a8" stroke="${INK}" stroke-width="3"/></g>`;
const miniBoard = (x, y, w = 70, h = 46) => `<g ${T(x, y)}><rect x="3" y="3" width="${w}" height="${h}" rx="9" fill="${INK}"/><rect width="${w}" height="${h}" rx="9" fill="${RED}" stroke="${INK}" stroke-width="3.5"/>` +
  `<circle cx="${w * 0.3}" cy="${h * 0.45}" r="7" fill="${FOIL}" stroke="${INK}" stroke-width="2.5"/><circle cx="${w * 0.7}" cy="${h * 0.45}" r="7" fill="${FOIL}" stroke="${INK}" stroke-width="2.5"/></g>`;
const seatRow = (x, y, digits, names, hi = -1, w = 52) => digits.map((d, i) => `<g ${T(x + i * (w + 6), y)}><rect width="${w}" height="56" rx="8" fill="${i === hi ? YEL : '#fff'}" stroke="${INK}" stroke-width="3.5"/>` +
  `<text x="${w / 2}" y="40" text-anchor="middle" font-family="Bungee" font-size="30" fill="${INK}">${esc(d)}</text>` +
  (names ? `<text x="${w / 2}" y="76" text-anchor="middle" font-family="Fjalla One" font-size="15" fill="#6f757c">${esc(names[i] || '')}</text>` : '') + '</g>').join('');
const MODELS = {
  // A loop with a gap: the spark runs from the board and stops at the gap; the lamps stay dark.
  gap() {
    const d = 'M70 150V54H262V88';
    return `<path d="${d}M262 122V150H70" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="${d}M262 122V150H70" fill="none" stroke="#fff3b8" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
      spark(d, 'qa-spark') + miniBoard(36, 128) + bulb(140, 54) + bulb(205, 54) +
      `<path d="M248 88h28M248 122h28" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>` + pill(288, 105, 'GAP', '#ffd6d0');
  },
  // The energy comes from the computer: plug → computer (the sound) → board → banana (only a bridge).
  energy() {
    return `<path d="M20 160h24" stroke="${INK}" stroke-width="5"/><rect x="8" y="140" width="22" height="34" rx="4" fill="#fff" stroke="${INK}" stroke-width="3.5"/>` +
      `<path class="qa-zap" d="M44 160L58 130h-8l12-26" fill="none" stroke="${YEL}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<g ${T(62, 42)}><rect width="104" height="74" rx="10" fill="#3f444b" stroke="${INK}" stroke-width="4"/><rect x="9" y="9" width="86" height="56" rx="5" fill="${CYAN}" class="qa-glow"/>` +
      `<text x="52" y="48" text-anchor="middle" font-family="Bungee" font-size="28" fill="${INK}">♪</text><path d="M40 74l-6 16h36l-6-16z" fill="#3f444b" stroke="${INK}" stroke-width="3.5"/></g>` +
      `<path d="M166 96C196 96 186 140 206 140" fill="none" stroke="#5f5f6b" stroke-width="6"/>` + miniBoard(200, 120, 60, 40) +
      `<path d="M260 140C280 140 280 120 292 112" fill="none" stroke="${PINK}" stroke-width="5"/>` +
      `<path d="M262 104c14-34 50-34 54-10-6 0-12 6-14 16-18-10-34-6-40-6z" fill="${YEL}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>` +
      pill(114, 20, 'POWER', LIME) + pill(270, 70, 'BRIDGE', '#fff', 19);
  },
  // Place-value seats: the first digit sits in the highest seat; one seat to the left is worth ten times as much.
  seats(arg = '7420') {
    const ds = String(arg).replace(/\D/g, '').split('');
    const names = ['THOUSANDS', 'HUNDREDS', 'TENS', 'ONES'].slice(-ds.length);
    return seatRow(40, 70, ds, names.map((n) => n.slice(0, n === 'THOUSANDS' ? 5 : n.length).replace('THOUS', 'THOUS.')), 0, 58) +
      `<path class="qa-reveal" d="M128 64C120 26 82 26 74 58" fill="none" stroke="${RED}" stroke-width="6" stroke-linecap="round"/><path d="M64 48l10 14 12-12" fill="none" stroke="${RED}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>` +
      pill(104, 20, '× 10', YEL, 23);
  },
  // Regrouping: ten of the 13 tens bundle into one hundred.
  regroup() {
    let s = '';
    for (let i = 0; i < 13; i++) s += `<rect x="${18 + i * 11 + (i > 9 ? 10 : 0)}" y="44" width="8" height="80" rx="3" fill="${i < 10 ? CYAN : '#fff'}" stroke="${INK}" stroke-width="2.5"/>`;
    s += `<rect x="12" y="76" width="116" height="14" rx="5" fill="${RED}" stroke="${INK}" stroke-width="2.5" opacity=".9"/>`;
    s += `<path d="M180 84h34" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M206 72l14 12-14 12" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
    s += `<g class="qa-drop"><rect x="230" y="44" width="56" height="56" rx="4" fill="${CYAN}" stroke="${INK}" stroke-width="3"/>` +
      Array.from({ length: 9 }, (_, i) => `<path d="M${230 + (i + 1) * 5.6} 44v56M230 ${44 + (i + 1) * 5.6}h56" stroke="${INK}" stroke-width=".8" opacity=".5"/>`).join('') + '</g>';
    for (let i = 0; i < 3; i++) s += `<rect x="${294 + i * 9}" y="44" width="7" height="56" rx="3" fill="#fff" stroke="${INK}" stroke-width="2.5"/>`;
    return s + pill(70, 156, '13 TENS', '#fff', 18) + pill(218, 182, '1 HUNDRED + 3 TENS', YEL, 16);
  },
  // Compare seat by seat: same ten thousands, same thousands, then the hundreds decide.
  compare(arg = '10102,10012') {
    const [a, b] = String(arg).split(',').map((x) => x.replace(/\D/g, '').split(''));
    const n = Math.max(a.length, b.length), hi = n - 3;
    return seatRow(30, 18, a, null, hi, 44) + seatRow(30, 96, b, null, -1, 44) +
      `<rect class="qa-glow" x="${30 + hi * 50 - 6}" y="10" width="56" height="150" rx="10" fill="none" stroke="${RED}" stroke-width="5" stroke-dasharray="8 6"/>` +
      `<text x="${30 + hi * 50 + 22}" y="190" text-anchor="middle" font-family="Fjalla One" font-size="16" fill="${INK}">HUNDREDS</text>` +
      `<text x="300" y="98" text-anchor="middle" font-family="Bungee" font-size="40" fill="${RED}">&gt;</text>`;
  },
  // A stanza is a group of lines.
  stanza() {
    const lines = (y0, n, c) => Array.from({ length: n }, (_, i) => `<rect x="36" y="${y0 + i * 16}" width="${150 - (i % 2) * 34}" height="8" rx="4" fill="${c}"/>`).join('');
    return `<rect x="16" y="14" width="190" height="176" rx="10" fill="#fff" stroke="${INK}" stroke-width="4"/>` + lines(32, 4, '#9ea3a8') + lines(118, 4, '#9ea3a8') +
      `<path class="qa-reveal" d="M214 30q10 0 10 10v18l8 6-8 6v18q0 10-10 10" fill="none" stroke="${PINK}" stroke-width="5" stroke-linecap="round"/>` +
      `<path class="qa-reveal qa-d2" d="M214 116q10 0 10 10v18l8 6-8 6v18q0 10-10 10" fill="none" stroke="${CYAN}" stroke-width="5" stroke-linecap="round"/>` +
      pill(276, 64, 'STANZA', '#ffd6d0', 17) + pill(276, 150, 'STANZA', '#cdf5dc', 17);
  },
  // soft STRONG soft STRONG: only every other beat is strong.
  beat() {
    const words = ['The', 'SHOW', 'is', 'DONE', 'but', "DON'T", 'for', 'GET'];
    return words.map((w, i) => { const big = i % 2 === 1, x = 26 + i * 38;
      return `<g ${T(x, 96)}><circle class="${big ? 'qa-bar qa-d' + ((i >> 1) % 4) : ''}" r="${big ? 16 : 8}" fill="${big ? YEL : '#fff'}" stroke="${INK}" stroke-width="3.5"/>` +
        `<text y="${big ? 46 : 40}" text-anchor="middle" font-family="${big ? 'Bungee' : 'Lexend'}" font-weight="700" font-size="${big ? 12 : 12}" fill="${INK}">${esc(w)}</text></g>`; }).join('') +
      pill(160, 26, '4 STRONG BEATS', YEL, 21);
  },
  // Read it again: the bumpy line gets smooth.
  reread() {
    return `<path d="M30 76l16-22 14 28 18-34 12 36 20-26 14 22 22-30 14 26 20-12 22 10 20-8 20 6" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path class="qa-lay" pathLength="1000" d="M30 140q30-20 60 0t60 0 60 0 60 0" fill="none" stroke="${LIME}" stroke-width="8" stroke-linecap="round"/>` +
      `<path d="M30 140q30-20 60 0t60 0 60 0 60 0" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity=".4"/>` +
      `<path d="M282 66c30 10 30 60 0 70" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round"/><path d="M290 126l-10 12 14 6" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
      pill(66, 26, '1ST READ', '#fff', 19) + pill(66, 176, '2ND READ', LIME, 19);
  },
  // A tape diagram: one copy of a, then b copies make a × b.
  tape(arg = '6x4') {
    const [a, b] = String(arg).split('x').map((x) => Math.max(1, Math.min(12, parseInt(x, 10) || 1)));
    const cw = Math.min(14, 280 / (a * b)), x0 = 20;
    let s = '';
    for (let i = 0; i < a; i++) s += `<rect x="${x0 + i * cw}" y="34" width="${cw}" height="26" fill="${CYAN}" stroke="${INK}" stroke-width="2"/>`;
    s += `<text x="${x0 + a * cw + 10}" y="54" font-family="Bungee" font-size="18" fill="${INK}">${a}</text>`;
    for (let c = 0; c < b; c++) {
      s += `<g class="qa-drop qa-d${c % 4}">`;
      for (let i = 0; i < a; i++) s += `<rect x="${x0 + (c * a + i) * cw}" y="104" width="${cw}" height="30" fill="${[CYAN, YEL, PINK, LIME, ORANGE][c % 5]}" stroke="${INK}" stroke-width="2"/>`;
      s += `<rect x="${x0 + c * a * cw}" y="104" width="${a * cw}" height="30" fill="none" stroke="${INK}" stroke-width="4"/></g>`;
    }
    const end = x0 + a * b * cw;
    s += `<path d="M${x0} 146v8h${end - x0}v-8" fill="none" stroke="${INK}" stroke-width="3.5"/>`;
    return s + pill(x0 + 70, 14, '1 COPY', '#fff', 19) + pill((x0 + end) / 2, 178, `${b} COPIES = ${a * b}`, YEL, 21);
  },
  // The plot mountain: five landings; the top one is the turning point.
  mountain(arg = '2') {
    const hi = parseInt(arg, 10) || 0;
    const P = [[30, 160], [95, 112], [160, 46], [225, 112], [290, 160]], names = ['BEGIN', 'RISE', 'TURN', 'FALL', 'END'];
    return `<path d="M10 176L160 34L310 176z" fill="#d8f6ff" stroke="none"/><path d="M${P.map((p) => p.join(' ')).join('L')}" fill="none" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
      P.map(([x, y], i) => `<g ${T(x, y)}><circle class="${i === hi ? 'qa-pulse' : ''}" r="${i === hi ? 15 : 10}" fill="${i === hi ? YEL : '#fff'}" stroke="${INK}" stroke-width="3.5"/>` +
        `<text y="${i === hi ? -22 : 28}" text-anchor="middle" font-family="Fjalla One" font-size="${i === hi ? 18 : 14}" fill="${INK}">${names[i]}</text></g>`).join('') +
      (P[hi] ? star4(P[hi][0], P[hi][1], 8, RED) : '');
  },
  // Proof of a trait: what a character thinks, says or does (not how they look).
  evidence() {
    const card = (x, label, icon, ok) => `<g ${T(x, 30)}><rect width="66" height="110" rx="10" fill="${ok ? '#fff' : '#e3e6ec'}" stroke="${INK}" stroke-width="3.5"/>${icon}` +
      `<rect x="4" y="84" width="58" height="22" rx="5" fill="${ok ? '#fff' : '#e3e6ec'}"/><text x="33" y="100" text-anchor="middle" font-family="Fjalla One" font-size="15" fill="${INK}">${label}</text>` +
      (ok ? `<circle class="qa-pop" cx="58" cy="6" r="13" fill="#2f6a00" stroke="${INK}" stroke-width="3"/><path d="M52 6l5 5 8-9" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>`
        : `<path d="M10 20l46 50M56 20l-46 50" stroke="${RED}" stroke-width="6" stroke-linecap="round"/>`) + '</g>';
    return card(14, 'THINKS', `<circle cx="33" cy="40" r="18" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="20" cy="66" r="4" fill="#fff" stroke="${INK}" stroke-width="2.5"/>`, true) +
      card(90, 'SAYS', `<path d="M14 26h38a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6H30l-10 10v-10h-6a6 6 0 0 1-6-6V32a6 6 0 0 1 6-6z" fill="#fff" stroke="${INK}" stroke-width="3"/>`, true) +
      card(166, 'DOES', `<g ${T(33, 62, 0.3)}>${palm(SKIN[0], CYAN)}</g>`, true) +
      card(242, 'LOOKS', `<circle cx="33" cy="44" r="18" fill="${SKIN[2]}" stroke="${INK}" stroke-width="3"/>`, false) +
      pill(160, 172, 'PROOF', LIME, 21);
  },
  // A theme is a whole idea the story shows, bigger than a topic word.
  theme() {
    return `<g ${T(18, 52, 0.72)}><path d="M0 10q40-14 80 0v90q-40-14-80 0z" fill="#fff" stroke="${INK}" stroke-width="5"/><path d="M80 10q40-14 80 0v90q-40-14-80 0z" fill="#fff" stroke="${INK}" stroke-width="5"/>` +
      `<path d="M14 34h52M14 50h44M94 34h52M94 50h48M14 66h50M94 66h40" stroke="#c5c9ce" stroke-width="6" stroke-linecap="round"/></g>` +
      `<g ${T(76, 24)}><circle class="qa-glow" r="24" fill="${YEL}" opacity=".5"/><circle r="14" fill="${YEL}" stroke="${INK}" stroke-width="3.5"/><rect x="-6" y="11" width="12" height="8" rx="2" fill="#9ea3a8" stroke="${INK}" stroke-width="3"/></g>` +
      pill(236, 60, 'TOPIC: a word', '#e3e6ec', 15) + `<path d="M190 84l30 26" stroke="${RED}" stroke-width="5" stroke-linecap="round"/><path d="M220 84l-30 26" stroke="${RED}" stroke-width="5" stroke-linecap="round"/>` +
      pill(160, 172, 'THEME: a whole idea', YEL, 19);
  },
  // A thing across the two strips closes the loop: the board lights.
  bridge(arg = '') {
    const wet = arg === 'wet';
    const thing = wet
      ? `<rect x="118" y="96" width="84" height="40" rx="10" fill="${YEL}" stroke="${INK}" stroke-width="3.5"/>` + [[136, 108], [160, 118], [184, 106]].map(([x, y]) => `<path class="qa-drop" d="M${x} ${y - 8}c-5 7-7 10-7 13a7 7 0 0 0 14 0c0-3-2-6-7-13z" fill="#39c8ff" stroke="${INK}" stroke-width="2"/>`).join('')
      : `<path d="M116 132c4-30 28-44 44-44s40 14 44 44z" fill="#fff3b8" stroke="${INK}" stroke-width="3.5"/><path d="M116 132c4-30 28-44 44-44s40 14 44 44" fill="none" stroke="${RED}" stroke-width="7"/>`;
    return `<rect x="30" y="110" width="110" height="34" rx="4" fill="${FOIL}" stroke="${INK}" stroke-width="3.5"/><rect x="180" y="110" width="110" height="34" rx="4" fill="${FOIL}" stroke="${INK}" stroke-width="3.5"/>` +
      thing + `<g ${T(20, 10)}>${miniBoard(0, 0, 72, 44)}<circle class="qa-glow" cx="21.6" cy="19.8" r="9" fill="${YEL}" stroke="${INK}" stroke-width="2.5"/></g>` +
      pill(85, 176, 'KEY', '#fff', 20) + pill(235, 176, 'EARTH', '#fff', 20) + pill(212, 34, wet ? 'WET = A PATH' : 'A LITTLE IS ENOUGH', LIME, 15);
  },
  // Press with the ruler, not a finger: a finger could be the bridge.
  ruler() {
    return `<rect x="30" y="120" width="110" height="34" rx="4" fill="${FOIL}" stroke="${INK}" stroke-width="3.5"/><rect x="180" y="120" width="110" height="34" rx="4" fill="${FOIL}" stroke="${INK}" stroke-width="3.5"/>` +
      `<ellipse cx="160" cy="128" rx="34" ry="14" fill="${YEL}" stroke="${INK}" stroke-width="3.5"/>` +
      `<g class="qa-squeeze"><rect x="70" y="96" width="220" height="22" rx="4" fill="rgba(155,231,255,.8)" stroke="${INK}" stroke-width="3.5"/></g>` +
      `<g ${T(60, 74)}><circle r="26" fill="#fff" stroke="${RED}" stroke-width="5"/><g ${T(4, 14, 0.26)}>${finger(SKIN[0], CYAN)}</g><path d="M-18 -18l36 36" stroke="${RED}" stroke-width="5"/></g>` +
      pill(220, 40, 'RULER ONLY', LIME, 20) + pill(160, 180, 'A FINGER COULD BE A BRIDGE', '#fff', 17);
  },
  // ── quests 03 ──
  // Area by sawing: a W × L floor cut at the tens line into two rooms, each with its product (area:15x23).
  area(arg = '6x14') {
    const [w, l] = String(arg).split('x').map((n) => Math.max(1, Number(n) || 1));
    const tens = l >= 10 ? Math.floor(l / 10) * 10 : l, rest = l - tens;
    const X = 20, Y = 30, W = 270, H = Math.min(120, 120 * (w / Math.max(w, l / 2.2))), u = W / l;
    const room = (x0, len, fill) => `<rect x="${X + x0 * u}" y="${Y}" width="${len * u}" height="${H}" fill="${fill}" stroke="${INK}" stroke-width="3.5"/>`;
    let grid = '';
    for (let i = 1; i < l; i++) grid += `<path d="M${X + i * u} ${Y}v${H}" stroke="${INK}" stroke-width=".7" opacity=".3"/>`;
    for (let j = 1; j < w; j++) grid += `<path d="M${X} ${Y + (j * H) / w}h${W}" stroke="${INK}" stroke-width=".7" opacity=".3"/>`;
    const cut = X + tens * u;
    return room(0, tens, '#cdf5dc') + (rest ? room(tens, rest, '#fff3b8') : '') + grid +
      (rest ? `<path class="qa-reveal" d="M${cut} ${Y - 14}v${H + 28}" stroke="${RED}" stroke-width="5" stroke-dasharray="9 6" stroke-linecap="round"/>` : '') +
      pill(X + (tens * u) / 2, Y + H / 2, `${w} × ${tens} = ${w * tens}`, '#fff', 17) +
      (rest ? (() => { const t = `${w} × ${rest} = ${w * rest}`, half = (t.length * 15 * 0.62 + 22) / 2;
        return pill(Math.max(X + (tens + rest / 2) * u, 0) > 316 - half ? 316 - half : X + (tens + rest / 2) * u, 186, t, '#fff', 15); })() : '') +
      pill(rest ? 104 : X + W / 2, 186, `${w} × ${l} = ${w * l}`, LIME, 18) +
      `<text x="${X - 8}" y="${Y + H / 2 + 6}" text-anchor="end" font-family="Fjalla One" font-size="16" fill="${INK}">${w}</text>` +
      `<text x="${X + W / 2}" y="${Y - 10}" text-anchor="middle" font-family="Fjalla One" font-size="16" fill="${INK}">${l}</text>`;
  },
  // Area is the tiles inside; perimeter is the fence around (fence:6x8).
  fence(arg = '6x8') {
    const [w, l] = String(arg).split('x').map((n) => Math.max(1, Number(n) || 1));
    const u = Math.min(150 / l, 110 / w), X = 30, Y = 40;
    let s = '';
    for (let j = 0; j < w; j++) for (let i = 0; i < l; i++) s += `<rect x="${X + i * u}" y="${Y + j * u}" width="${u}" height="${u}" fill="${(i + j) % 2 ? '#cdf5dc' : '#cdf5dc'}" stroke="${INK}" stroke-width=".8" opacity=".9"/>`;
    s += `<rect class="qa-lay" x="${X - 4}" y="${Y - 4}" width="${l * u + 8}" height="${w * u + 8}" pathLength="1000" fill="none" stroke="#8a5a33" stroke-width="7" stroke-dasharray="1000"/>`;
    for (let i = 0; i <= l; i += 2) s += `<path d="M${X - 4 + i * u} ${Y - 12}v12M${X - 4 + i * u} ${Y + w * u + 4}v12" stroke="#8a5a33" stroke-width="4"/>`;
    return s + pill(250, 70, `INSIDE: ${w * l}`, '#cdf5dc', 17) + pill(250, 120, `FENCE: ${2 * (w + l)}`, '#ffe3c2', 17) +
      `<text x="${X + (l * u) / 2}" y="${Y + w * u + 34}" text-anchor="middle" font-family="Fjalla One" font-size="16" fill="${INK}">${l} + ${w} + ${l} + ${w}</text>`;
  },
  // Word parts and their meanings snap together (wordparts:auto+graph).
  wordparts(arg = 'auto+graph') {
    const parts = String(arg).split('+').filter(Boolean).slice(0, 3);
    const n = parts.length, w = Math.min(120, 290 / n), cols = [CYAN, YEL, PINK];
    return parts.map((p, i) => { const x = 160 - (n * w) / 2 + i * w;
      return `<g class="qa-drop qa-d${i}"><rect x="${x + 3}" y="40" width="${w - 6}" height="60" rx="10" fill="${cols[i]}" stroke="${INK}" stroke-width="3.5"/>` +
        `<text x="${x + w / 2}" y="80" text-anchor="middle" font-family="Bungee" font-size="${Math.min(24, (w - 10) / (p.length * 0.75))}" fill="${INK}">${esc(p)}</text></g>` +
        `<path d="M${x + w / 2} 104v18" stroke="${INK}" stroke-width="3"/>` +
        `<text class="qa-reveal qa-d${i + 1}" x="${x + w / 2}" y="146" text-anchor="middle" font-family="Lexend" font-weight="700" font-size="17" fill="${INK}">${esc(MEANS[p.toLowerCase()] || '')}</text>`; }).join('') +
      pill(160, 182, parts.join(''), '#fff', 19);
  },
  // A context clue: the hard word, and the words that say it again underlined (clue:drenched|so wet).
  clue(arg = 'drenched|so wet') {
    const [word, hint] = String(arg).split('|');
    return `<rect x="10" y="40" width="300" height="70" rx="10" fill="#fff" stroke="${INK}" stroke-width="3.5"/>` +
      `<text x="30" y="84" font-family="Lexend" font-weight="800" font-size="22" fill="${PURPLE}">${esc(word || '')},</text>` +
      `<text x="${44 + (word || '').length * 13}" y="84" font-family="Lexend" font-weight="600" font-size="22" fill="${INK}">${esc(hint || '')}</text>` +
      `<path class="qa-lay" pathLength="1000" d="M${42 + (word || '').length * 13} 94h${(hint || '').length * 12.5}" stroke="${RED}" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M${50 + (word || '').length * 13 + (hint || '').length * 6} 120q0 30 -40 40" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="5 5"/>` +
      pill(140, 172, 'THE CLUE SAYS IT AGAIN', YEL, 15);
  },
  // Thin vs fat graphite road: the thin one fails sooner (road: failure points in cm).
  road(arg = '4,15') {
    const [a, b] = String(arg).split(',').map((n) => Number(n) || 0);
    const cm = (c) => 30 + c * 13;
    let ticks = '';
    for (let c = 0; c <= 20; c += 2) ticks += `<path d="M${cm(c)} 150v8" stroke="${INK}" stroke-width="2"/>`;
    const road = (y, h, stop, c) => `<rect x="${cm(0)}" y="${y - h / 2}" width="${cm(20) - cm(0)}" height="${h}" rx="${h / 2}" fill="#3f444b"/>` +
      `<rect class="qa-glow" x="${cm(0)}" y="${y - h / 2 - 3}" width="${cm(stop) - cm(0)}" height="${h + 6}" rx="${h / 2 + 3}" fill="${YEL}" opacity=".55"/>` +
      `<g ${T(cm(stop), y)}><circle r="10" fill="#fff" stroke="${RED}" stroke-width="4"/><path d="M-5 -5l10 10M5 -5l-10 10" stroke="${RED}" stroke-width="3.5" stroke-linecap="round"/></g>` +
      `<text x="${cm(stop)}" y="${y - h / 2 - 12}" text-anchor="middle" font-family="Fjalla One" font-size="15" fill="${c}">${stop} cm</text>`;
    return `<rect x="14" y="30" width="32" height="110" rx="4" fill="#3f444b" stroke="${INK}" stroke-width="3"/>` + road(64, 6, a, RED) + road(116, 22, b, '#3f444b') + ticks +
      `<text x="${cm(20) + 6}" y="70" font-family="Fjalla One" font-size="15" fill="${INK}">THIN</text><text x="${cm(20) + 6}" y="122" font-family="Fjalla One" font-size="15" fill="${INK}">FAT</text>` +
      pill(160, 186, 'THINNER = HARDER PATH', '#fff', 15);
  },
  // The same hard road on the KEY side or the EARTH side: the loop is just as hard either way.
  'loop-side'() {
    const loop = (x, side) => {
      const d = `M${x} 150V60h110v90z`;
      const roadPath = side === 'key' ? `M${x + 110} 70v70` : `M${x} 70v70`;
      return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff3b8" stroke-width="4" stroke-linejoin="round"/>` +
        `<path d="${roadPath}" stroke="#3f444b" stroke-width="8" stroke-dasharray="4 3"/>` + miniBoard(x + 20, 132, 70, 38) +
        `<text x="${x + 55}" y="50" text-anchor="middle" font-family="Fjalla One" font-size="15" fill="${INK}">${side === 'key' ? 'ROAD ON KEY SIDE' : 'ROAD ON EARTH SIDE'}</text>` +
        bulb(x + 55, 92, false);
    };
    return loop(26, 'key') + loop(184, 'earth') + `<text x="160" y="118" text-anchor="middle" font-family="Bungee" font-size="30" fill="${RED}">=</text>` +
      pill(160, 190, 'A LOOP HAS NO FIRST OR LAST', YEL, 14);
  },
  // ── quests 04 ──
  // Division with a remainder as trays: full trays of `per`, the leftovers on a plate ("+" adds the one more tray).
  trays(arg = '50/6') {
    const more = /\+$/.test(String(arg));
    const [n, per] = String(arg).replace('+', '').split('/').map((x) => Math.max(1, Number(x) || 1));
    const full = Math.min(12, Math.floor(n / per)), rem = n % per, cols = 4, rows = Math.ceil(full / cols) || 1;
    const th = Math.min(34, 104 / rows - 8), dotCols = Math.ceil(Math.min(per, 8) / 2);
    const taco = (x, y) => `<path d="M${x - 6} ${y + 3}a6 6 0 0 1 12 0z" fill="${YEL}" stroke="${INK}" stroke-width="1.6"/>`;
    const fillTray = (x, y, k) => { let t = ''; for (let j = 0; j < Math.min(k, 8); j++) t += taco(x + 11 + (j % dotCols) * (28 / Math.max(1, dotCols - 1)), y + th * 0.36 + Math.floor(j / dotCols) * th * 0.38); return t; };
    let s = '';
    for (let i = 0; i < full; i++) {
      const x = 8 + (i % cols) * 56, y = 16 + Math.floor(i / cols) * (th + 8);
      s += `<g class="qa-drop qa-d${i % 4}"><rect x="${x}" y="${y}" width="50" height="${th}" rx="6" fill="#cdf5dc" stroke="${INK}" stroke-width="3"/>${fillTray(x, y, per)}</g>`;
    }
    const py = 16 + ((rows * (th + 8)) - 8) / 2;
    s += `<ellipse cx="280" cy="${py + 6}" rx="32" ry="16" fill="#fff" stroke="${INK}" stroke-width="3"/>` +
      Array.from({ length: Math.min(rem, 6) }, (_, j) => taco(266 + (j % 3) * 14, py + 2 + Math.floor(j / 3) * 9)).join('');
    if (more) s += `<rect class="qa-pulse" x="244" y="${py - 20}" width="70" height="50" rx="8" fill="none" stroke="${RED}" stroke-width="3.5" stroke-dasharray="7 5"/>` + pill(278, py - 34, '+1 TRAY', '#ffd6d0', 13);
    else s += pill(280, py - 30, `${rem} LEFT`, '#ffe3c2', 15);
    const yb = 16 + rows * (th + 8) + 12;
    return s + pill(124, yb + 4, `${full} FULL TRAYS OF ${per}`, '#cdf5dc', 15) +
      pill(160, Math.max(yb + 44, 176), more ? `${n} ÷ ${per} = ${full} R ${rem} → ${full + 1}` : `${n} ÷ ${per} = ${full} R ${rem}`, YEL, 17);
  },
  // Who tells it: a teller inside the story says I and my; a narrator outside says she and her.
  teller() {
    const person = (x, y, fill, skin) => `<g ${T(x, y)}><rect x="-16" y="-14" width="32" height="40" rx="12" fill="${fill}" stroke="${INK}" stroke-width="3.5"/><circle cy="-30" r="15" fill="${skin}" stroke="${INK}" stroke-width="3.5"/>` +
      `<circle cx="-5" cy="-32" r="2.4" fill="${INK}"/><circle cx="5" cy="-32" r="2.4" fill="${INK}"/></g>`;
    const bubble = (x, y, t, fill, cls = '') => `<g class="${cls}">${pill(x, y, t, fill, 17)}</g>`;
    return `<rect x="10" y="14" width="168" height="140" rx="12" fill="#d8f6ff" stroke="${INK}" stroke-width="4"/>` +
      `<text x="94" y="36" text-anchor="middle" font-family="Fjalla One" font-size="14" fill="${INK}">INSIDE THE STORY</text>` +
      person(70, 118, CYAN, SKIN[2]) + bubble(122, 70, 'I · MY', '#fff', 'qa-pop') + `<path d="M90 82l-8 14" stroke="${INK}" stroke-width="3"/>` +
      person(262, 118, YEL, SKIN[1]) + bubble(256, 46, 'SHE · HER', '#fff', 'qa-pop qa-d2') + `<path d="M258 62l2 22" stroke="${INK}" stroke-width="3"/>` +
      `<text x="262" y="160" text-anchor="middle" font-family="Fjalla One" font-size="14" fill="${INK}">NARRATOR</text>` +
      `<path d="M234 112C210 112 200 104 186 100" fill="none" stroke="${RED}" stroke-width="4" stroke-dasharray="6 5" stroke-linecap="round"/><path d="M194 92l-10 8 12 4" fill="none" stroke="${RED}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
      pill(84, 182, 'I, MY = INSIDE', '#fff', 15) + pill(240, 182, 'HER = OUTSIDE', YEL, 15);
  },
  // A top-down dock: where each teller stood and what was in the way (sightline).
  sightline() {
    const eye = (x, y) => `<g ${T(x, y)}><ellipse rx="11" ry="7" fill="#fff" stroke="${INK}" stroke-width="2.5"/><circle r="3.6" fill="${INK}"/></g>`;
    return `<rect x="2" y="2" width="316" height="196" rx="12" fill="#9be7ff" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M14 172q20 -8 40 0t40 0M200 30q20 -8 40 0" fill="none" stroke="#39c8ff" stroke-width="3" stroke-linecap="round"/>` +
      `<rect x="96" y="88" width="208" height="76" rx="6" fill="${CARD}" stroke="${INK}" stroke-width="4"/>` +
      [1, 2, 3].map((i) => `<path d="M${96 + i * 52} 90v72" stroke="${CARD2}" stroke-width="3"/>`).join('') +
      `<circle cx="42" cy="44" r="26" fill="#fff" stroke="${INK}" stroke-width="4"/><circle cx="42" cy="44" r="17" fill="none" stroke="${RED}" stroke-width="6"/>` + eye(42, 44) +
      `<text x="42" y="88" text-anchor="middle" font-family="Fjalla One" font-size="14" fill="${INK}">WREN</text>` +
      `<rect x="120" y="106" width="34" height="28" rx="4" fill="${YEL}" stroke="${INK}" stroke-width="3.5"/><text x="137" y="150" text-anchor="middle" font-family="Fjalla One" font-size="12" fill="${INK}">RADIO BOX</text>` +
      `<path class="qa-lay" pathLength="1000" d="M56 54L118 108" stroke="#2f6a00" stroke-width="5" stroke-dasharray="8 6" stroke-linecap="round"/>` +
      `<g class="qa-pop"><circle cx="88" cy="72" r="11" fill="#2f6a00" stroke="${INK}" stroke-width="2.5"/><path d="M83 72l4 4 7-8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>` +
      `<rect x="212" y="98" width="78" height="56" rx="4" fill="#fff" stroke="${INK}" stroke-width="6"/>` + eye(252, 126) +
      `<text x="252" y="148" text-anchor="middle" font-family="Fjalla One" font-size="12" fill="${INK}">QUILL</text>` +
      `<path d="M240 124L216 120" stroke="${RED}" stroke-width="4" stroke-dasharray="5 4" stroke-linecap="round"/>` +
      `<g class="qa-pop qa-d1"><circle cx="212" cy="120" r="11" fill="#fff" stroke="${RED}" stroke-width="3.5"/><path d="M206 114l12 12M218 114l-12 12" stroke="${RED}" stroke-width="3.5" stroke-linecap="round"/></g>` +
      `<g ${T(272, 40)}><path d="M-26 -10q13 -6 26 0v22q-13 -6 -26 0zM0 -10q13 -6 26 0v22q-13 -6 -26 0z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></g>` +
      `<path d="M262 56L160 104M282 56L268 96" stroke="${PURPLE}" stroke-width="2.5" stroke-dasharray="4 4" opacity=".8"/>` +
      `<text x="272" y="20" text-anchor="middle" font-family="Fjalla One" font-size="12" fill="${INK}">BOOK SEES ALL</text>` +
      pill(160, 184, 'WHERE YOU STAND = WHAT YOU SEE', YEL, 13);
  },
  // Energy moves on and spreads out: store → carried → arrives → spreads out as warmth.
  chain() {
    const arrow = (x) => `<path d="M${x} 78h16" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M${x + 10} 70l8 8-8 8" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
    const battery = `<g ${T(40, 78)}><rect x="-24" y="-15" width="48" height="30" rx="5" fill="${LIME}" stroke="${INK}" stroke-width="3.5"/><rect x="24" y="-6" width="5" height="12" fill="${INK}"/><text y="7" text-anchor="middle" font-family="Bungee" font-size="16" fill="${INK}">+</text></g>`;
    const sound = `<g ${T(118, 78)}><path d="M-22 -9h9l12 -12v42l-12 -12h-9z" fill="#3f444b" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      [0, 1].map((i) => `<path class="qa-pulse qa-d${i}" d="M${6 + i * 9} -12q8 12 0 24" fill="none" stroke="${PURPLE}" stroke-width="3.5" stroke-linecap="round"/>`).join('') + '</g>';
    const rice = `<g ${T(198, 82)}><path d="M-26 -6h52q-4 26 -26 26t-26 -26z" fill="${CYAN}" stroke="${INK}" stroke-width="3.5"/><path d="M-28 -6h56" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>` +
      [[-10, -14], [2, -20], [12, -12]].map(([x, y], i) => `<g class="qa-bob qa-d${i}"><ellipse cx="${x}" cy="${y}" rx="4.5" ry="2.8" fill="#fff" stroke="${INK}" stroke-width="2"/></g>`).join('') + '</g>';
    const warm = `<g ${T(280, 82)}>` + [-18, -6, 6, 18].map((x, i) => `<path class="qa-bob qa-d${i}" d="M${x} 16q-6 -8 0 -16t0 -16" fill="none" stroke="${ORANGE}" stroke-width="3.5" stroke-linecap="round"/>`).join('') +
      [[-26, -24], [24, -20], [-8, -32], [14, 22], [-22, 18]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="${ORANGE}" opacity=".7"/>`).join('') + '</g>';
    return battery + arrow(70) + sound + arrow(150) + rice + arrow(232) + warm +
      pill(40, 126, 'STORE', LIME, 13) + pill(120, 126, 'CARRIED', '#d8f6ff', 13) + pill(200, 126, 'ARRIVES', '#cdf5dc', 13) + pill(280, 126, 'SPREADS', '#ffe3c2', 13) +
      `<text x="160" y="30" text-anchor="middle" font-family="Fjalla One" font-size="15" fill="${INK}">BATTERY → SOUND → RICE → AIR</text>` +
      pill(160, 176, 'NEVER GONE, ONLY SPREAD OUT', YEL, 16);
  },
  // Louder needs more energy: the volume knob is on the computer; the key only says yes or no.
  volume() {
    let ticks = '';
    for (let i = 0; i < 7; i++) { const a = (-210 + i * 40) * Math.PI / 180; ticks += `<path d="M${80 + Math.cos(a) * 30} ${130 + Math.sin(a) * 30}L${80 + Math.cos(a) * 36} ${130 + Math.sin(a) * 36}" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`; }
    return `<g ${T(28, 14)}><rect width="104" height="70" rx="10" fill="#3f444b" stroke="${INK}" stroke-width="4"/><rect x="9" y="9" width="86" height="52" rx="5" fill="${CYAN}"/>` +
      `<text x="52" y="46" text-anchor="middle" font-family="Bungee" font-size="26" fill="${INK}">♪</text></g>` +
      [0, 1, 2].map((i) => `<path class="qa-pulse qa-d${i}" d="M${140 + i * 8} 32q10 18 0 36" fill="none" stroke="${PURPLE}" stroke-width="4" stroke-linecap="round"/>`).join('') +
      ticks + `<circle class="qa-glow" cx="80" cy="130" r="30" fill="${YEL}" opacity=".5"/><circle cx="80" cy="130" r="22" fill="${YEL}" stroke="${INK}" stroke-width="4"/>` +
      `<path d="M80 130L96 116" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M166 20v140" stroke="${INK}" stroke-width="3" stroke-dasharray="6 6" opacity=".5"/>` +
      `<path d="M206 84c10-40 60-50 82-38-6 36-46 56-82 38z" fill="${FOIL}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/><path d="M210 80q36-8 66-28" stroke="${FOIL2}" stroke-width="3" fill="none"/>` +
      `<g ${T(244, 130)}><rect x="-44" y="-16" width="88" height="32" rx="16" fill="#fff" stroke="${INK}" stroke-width="3.5"/><rect x="-42" y="-14" width="42" height="28" rx="14" fill="${LIME}" stroke="${INK}" stroke-width="2.5"/>` +
      `<text x="-21" y="6" text-anchor="middle" font-family="Fjalla One" font-size="15" fill="${INK}">YES</text><text x="22" y="6" text-anchor="middle" font-family="Fjalla One" font-size="15" fill="#6f757c">NO</text></g>` +
      pill(80, 182, 'VOLUME = LOUDER', LIME, 14) + pill(244, 182, 'KEY = YES / NO', '#fff', 14);
  },
  // ── quests 05 ──
  // The fraction rail: lo→hi, each unit cut into `den` equal spaces, hops from 0 to the landing.
  // numberline:0-2/4@5 = rail 0 to 2 in fourths, 5 hops; numberline:0-1/6@2+3 = 2 hops then 3 more (a sum).
  numberline(arg = '0-1/4@1') {
    const m = String(arg).match(/^(\d+)-(\d+)\/(\d+)(?:@([\d+]+))?$/) || [0, '0', '1', '4', '1'];
    const lo = Number(m[1]), hi = Math.max(lo + 1, Number(m[2])), den = Math.max(1, Math.min(12, Number(m[3])));
    const steps = (hi - lo) * den, groups = (m[4] || '').split('+').map(Number).filter((n) => n > 0);
    const hops = Math.min(steps, groups.reduce((a, b) => a + b, 0));
    const x0 = 28, x1 = 292, dx = (x1 - x0) / steps, X = (k) => x0 + k * dx, Y = 120;
    let s = `<rect x="${x0 - 8}" y="${Y - 6}" width="${x1 - x0 + 16}" height="12" rx="6" fill="#3f444b" stroke="${INK}" stroke-width="3"/>`;
    if (hops) s += `<rect x="${x0}" y="${Y - 3}" width="${X(hops) - x0}" height="6" rx="3" fill="${YEL}"/>`;
    for (let k = 0; k <= steps; k++) {
      const whole = k % den === 0;
      s += `<path d="M${X(k)} ${Y - (whole ? 18 : 10)}v${whole ? 36 : 20}" stroke="${INK}" stroke-width="${whole ? 4.5 : 3}" stroke-linecap="round"/>`;
      if (whole) s += `<text x="${X(k)}" y="${Y + 44}" text-anchor="middle" font-family="Bungee" font-size="22" fill="${INK}">${lo + k / den}</text>`;
    }
    const h = Math.max(20, Math.min(40, dx * 0.9));
    for (let g = 0, k = 0; g < groups.length; g++) {
      for (let j = 0; j < groups[g] && k < steps; j++, k++) {
        s += `<path class="qa-reveal qa-d${k % 4}" d="M${X(k) + 2} ${Y - 12}Q${X(k) + dx / 2} ${Y - 12 - h * 2} ${X(k + 1) - 2} ${Y - 12}" fill="none" stroke="${[RED, PURPLE][g % 2]}" stroke-width="4.5" stroke-linecap="round"/>`;
      }
    }
    if (hops) {
      const lx = Math.max(36, Math.min(284, X(hops)));
      s += `<g class="qa-pop">${star4(X(hops), Y, 13, YEL)}</g>` +
        (hops % den ? `<text x="${lx}" y="${Y + 44}" text-anchor="middle" font-family="Bungee" font-size="20" fill="${RED}">${hops}/${den}</text>` : '');
    }
    const sum = groups.length > 1 ? groups.map((g) => `${g}/${den}`).join(' + ') + ` = ${hops}/${den}`
      : hops > 1 ? `${hops} HOPS OF 1/${den} = ${hops}/${den}` : `${den} SPACES, ${den - 1} MARKS`;
    return s + pill(160, 26, `CUT EACH 1 INTO ${den}`, '#fff', 15) + pill(160, 182, sum, YEL, 17);
  },
  // A radio-play page: cast, setting, a line that is said, and a direction in ( ) that is done, not said.
  // script:story = the same line turned into a story sentence (only the said words go inside the marks).
  script(arg = '') {
    const story = /story|quote/.test(String(arg));
    const line = (y, who, said) => `<text x="28" y="${y}" font-family="Lexend" font-size="14" fill="${INK}"><tspan font-weight="800" fill="${PURPLE}">${who}:</tspan> <tspan font-weight="600">${esc(said)}</tspan></text>`;
    let s = `<rect x="19" y="11" width="200" height="146" rx="6" fill="${INK}"/><rect x="14" y="6" width="200" height="146" rx="6" fill="#fff8f6" stroke="${INK}" stroke-width="3.5"/>` +
      `<text x="28" y="27" font-family="Fjalla One" font-size="14" fill="${INK}">CAST: WREN · QUILL</text>` +
      `<text x="28" y="45" font-family="Fjalla One" font-size="13" fill="#6f757c">SETTING: THE DOCK, NIGHT</text><path d="M28 53h172" stroke="${INK}" stroke-width="2" opacity=".4"/>`;
    if (story) {
      s += line(78, 'WREN', 'Mind the step.') + pill(266, 73, 'SCRIPT', '#d8f6ff', 15) +
        `<path d="M110 88v20" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M101 101l9 10 9 -10" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<g class="qa-pop"><text x="22" y="136" font-family="Lexend" font-weight="700" font-size="12.5" fill="${INK}"><tspan fill="${RED}" font-size="16">&quot;</tspan>Mind the step<tspan fill="${RED}" font-size="16">,&quot;</tspan> said Wren.</text></g>` +
        pill(268, 131, 'STORY', YEL, 15) + pill(160, 182, 'ONLY THE SAID WORDS GO INSIDE', '#fff', 15);
    } else {
      s += line(78, 'QUILL', 'Keeper Wren?') +
        `<rect x="22" y="88" width="184" height="26" rx="5" fill="#ffd6d0" stroke="${RED}" stroke-width="2.5" stroke-dasharray="6 4"/>` +
        `<text x="30" y="106" font-family="Lexend" font-style="italic" font-weight="600" font-size="13.5" fill="${RED}">(holds up a flashlight)</text>` +
        line(138, 'WREN', 'Right here, dear.') +
        pill(266, 73, 'SAY IT', LIME, 16) + `<g class="qa-pop">${pill(266, 101, 'DO IT', '#ffd6d0', 16)}</g>` + pill(266, 133, 'SAY IT', LIME, 16) +
        pill(160, 182, "( ) = DO IT, DON'T SAY IT", YEL, 16);
    }
    return s;
  },
  // Ten trials on the test log (ring = bell, miss = X) and the quiet minute (it never rings by itself). trials:9/10
  trials(arg = '9/10') {
    const [k, n0] = String(arg).split('/').map((x) => Number(x) || 0);
    const n = Math.max(1, Math.min(10, n0 || 10)), rings = Math.min(n, k);
    const bell = (x, y) => `<g ${T(x, y)}><path d="M-11 7h22l-4 -5v-8a7 7 0 0 0 -14 0v8z" fill="${YEL}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><circle cy="10" r="2.6" fill="${INK}"/></g>`;
    const miss = (x, y) => `<path d="M${x - 8} ${y - 8}l16 16M${x + 8} ${y - 8}l-16 16" stroke="${RED}" stroke-width="4" stroke-linecap="round"/>`;
    let s = `<text x="128" y="20" text-anchor="middle" font-family="Fjalla One" font-size="15" fill="${INK}">10 TRIALS</text>`;
    for (let i = 0; i < n; i++) {
      const x = 18 + (i % 5) * 46, y = 30 + Math.floor(i / 5) * 50, ok = i < rings;
      s += `<g class="qa-drop qa-d${i % 4}"><rect x="${x}" y="${y}" width="40" height="42" rx="7" fill="${ok ? '#eaffd0' : '#ffd6d0'}" stroke="${INK}" stroke-width="3"/>` +
        `<text x="${x + 5}" y="${y + 13}" font-family="Fjalla One" font-size="10" fill="#6f757c">${i + 1}</text>${ok ? bell(x + 21, y + 23) : miss(x + 21, y + 24)}</g>`;
    }
    const cx = 284, cy = 64;
    s += `<circle cx="${cx}" cy="${cy}" r="26" fill="#fff" stroke="${INK}" stroke-width="3.5"/><path d="M${cx} ${cy}V${cy - 18}M${cx} ${cy}l12 6" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>` +
      `<path class="qa-reveal" d="M${cx} ${cy - 22}A22 22 0 1 1 ${cx - 0.1} ${cy - 22}" fill="none" stroke="${CYAN}" stroke-width="4" opacity=".8"/>` +
      `<text x="${cx}" y="${cy + 44}" text-anchor="middle" font-family="Fjalla One" font-size="13" fill="${INK}">QUIET MINUTE</text>` +
      `<g class="qa-pop"><circle cx="${cx}" cy="${cy + 70}" r="13" fill="#2f6a00" stroke="${INK}" stroke-width="2.5"/><path d="M${cx - 6} ${cy + 70}l4 5 8 -9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>` +
      `<text x="${cx}" y="${cy + 100}" text-anchor="middle" font-family="Fjalla One" font-size="13" fill="${INK}">0 BY ITSELF</text>`;
    return s + pill(128, 146, `${rings} OF ${n} RANG`, rings >= 9 ? LIME : '#ffd6d0', 16) + pill(128, 182, 'ONE RING COULD BE LUCK', '#fff', 14);
  },
};
// Meanings for the wordparts model (ELA quest 03).
const MEANS = { auto: 'self', graph: 'write', tele: 'far', port: 'carry', re: 'back', er: 'person', or: 'person', un: 'not', able: 'can be', break: 'break',
  phone: 'sound', scope: 'see', vision: 'see', bio: 'life', logy: 'study of', pre: 'before', dis: 'not', ful: 'full of', less: 'without', photo: 'light', micro: 'small', ology: 'study of' };
/** Model names a quest item's "show" may use (before any ":args"). */
export const MODEL_KINDS = Object.freeze(Object.keys(MODELS));
/** The small "why" picture for an exit-ticket item's `show` ("gap", "tape:6x4", …). Unknown → the lightbulb. */
export function modelArt(show) {
  const [name, arg] = String(show || '').split(':');
  if (!MODELS[name]) return whyArt();
  return svg(MODELS[name](arg), '0 0 320 200', `qa qa-model qa-model--${name}`);
}

/** Pit stop: the BUILDER and PLAYER badges trade places along the two arrows (and back). */
export function pitArt() {
  const badge = (c, label, icon) => `<circle r="92" fill="${INK}" transform="translate(8 8)"/><circle r="92" fill="${c}" stroke="${INK}" stroke-width="6"/>${icon}` +
    `<rect x="-86" y="62" width="172" height="46" rx="12" fill="#fff" stroke="${INK}" stroke-width="5" transform="rotate(-4)"/><text y="96" text-anchor="middle" font-family="Bungee" font-size="26" fill="${INK}" transform="rotate(-4)">${label}</text>`;
  // BUILDER: a roll of tape with a strip pulled off. PLAYER: a game pad.
  const tapeRoll = `<g transform="translate(-6 -12)"><path d="M18 22L66 40 58 58 10 36z" fill="#fff3b8" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<circle r="38" fill="#fff" stroke="${INK}" stroke-width="7"/><circle r="15" fill="${ORANGE}" stroke="${INK}" stroke-width="5"/><path d="M-26 -6a26 26 0 0 1 20-20" stroke="#e3e6ec" stroke-width="5" fill="none" stroke-linecap="round"/></g>`;
  const pad = `<rect x="-52" y="-30" width="104" height="58" rx="26" fill="#fff" stroke="${INK}" stroke-width="6"/><path d="M-30 -2h20M-20 -12v20" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><circle cx="20" cy="-8" r="7" fill="${RED}" stroke="${INK}" stroke-width="3"/><circle cx="34" cy="6" r="7" fill="${LIME}" stroke="${INK}" stroke-width="3"/>`;
  const arrows = `<path d="M190 70Q300 0 410 70" fill="none" stroke="${INK}" stroke-width="18" stroke-linecap="round"/><path d="M190 70Q300 0 410 70" fill="none" stroke="${YEL}" stroke-width="10" stroke-linecap="round"/><path d="M392 44l26 30-38 8" fill="${YEL}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="M410 330Q300 400 190 330" fill="none" stroke="${INK}" stroke-width="18" stroke-linecap="round"/><path d="M410 330Q300 400 190 330" fill="none" stroke="${YEL}" stroke-width="10" stroke-linecap="round"/><path d="M208 356l-26-30 38-8" fill="${YEL}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;
  return svg(arrows + `<g class="qa-trade-b"><g ${T(450, 200)}>${badge(CYAN, 'PLAYER', pad)}</g></g>` +
    `<g class="qa-trade-a"><g ${T(150, 200)}>${badge(ORANGE, 'BUILDER', tapeRoll)}</g></g>`, '0 0 600 410', 'qa qa-step qa-step--pit');
}

/** Safety first: three picture rules (tiny power like 3 AA batteries · never a wall socket · water away from the computer). */
export function safetyArt() {
  const panel = (x, body, ok) => `<g ${T(x, 70)}><rect x="6" y="6" width="176" height="250" rx="20" fill="${INK}"/><rect width="176" height="250" rx="20" fill="#fff" stroke="${INK}" stroke-width="5"/>${body}` +
    `<g ${T(150, 26)}><circle r="22" fill="${ok ? '#2f6a00' : RED}" stroke="${INK}" stroke-width="4"/>` +
    (ok ? `<path d="M-10 0l7 8 13-15" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="M-9 -9l18 18M9 -9l-18 18" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`) + '</g></g>';
  const aa = (x) => `<g ${T(x, 70)}><rect x="-17" y="0" width="34" height="110" rx="8" fill="${LIME}" stroke="${INK}" stroke-width="4"/><rect x="-17" y="0" width="34" height="34" rx="8" fill="${INK}"/><rect x="-7" y="-10" width="14" height="12" rx="3" fill="#9be7ff" stroke="${INK}" stroke-width="3"/>` +
    `<text y="84" text-anchor="middle" font-family="Bungee" font-size="16" fill="${INK}">AA</text></g>`;
  const socket = `<g ${T(88, 128)}><rect x="-52" y="-62" width="104" height="124" rx="16" fill="#f4f5f7" stroke="${INK}" stroke-width="5"/><rect x="-22" y="-34" width="10" height="26" rx="3" fill="${INK}"/><rect x="12" y="-34" width="10" height="26" rx="3" fill="${INK}"/><circle cy="24" r="9" fill="${INK}"/></g>` +
    `<path d="M24 64L152 192" stroke="${RED}" stroke-width="12" stroke-linecap="round"/>`;
  const water = `<g ${T(60, 100)}><path d="M0-40c-20 28-30 42-30 56a30 30 0 0 0 60 0c0-14-10-28-30-56z" fill="#39c8ff" stroke="${INK}" stroke-width="5"/></g>` +
    `<path d="M104 150l40 0" stroke="${INK}" stroke-width="5" stroke-dasharray="6 8"/><g ${T(124, 112)}><rect x="-28" y="-26" width="56" height="40" rx="5" fill="#3f444b" stroke="${INK}" stroke-width="4"/><path d="M-38 14h76l-6 10h-64z" fill="#5f5f6b" stroke="${INK}" stroke-width="4"/></g>` +
    `<path d="M20 200h136" stroke="${INK}" stroke-width="4"/>`;
  const label = (t) => `<text x="88" y="236" text-anchor="middle" font-family="Bungee" font-size="${t.length > 9 ? 17 : 20}" fill="${INK}">${esc(t)}</text>`;
  return svg(panel(12, aa(52) + aa(88) + aa(124) + label('TINY POWER'), true) + panel(212, socket + label('NO SOCKETS'), false) + panel(412, water + label('KEEP DRY'), false), '0 40 600 300', 'qa qa-step qa-step--safety');
}

/** No kit today: the keyboard's arrows and SPACE take turns lighting up. */
export function noKitArt() {
  const key = (x, y, w, label, i) => `<g><rect x="${x}" y="${y + 8}" width="${w}" height="64" rx="12" fill="${INK}"/><rect x="${x}" y="${y}" width="${w}" height="64" rx="12" fill="#fff" stroke="${INK}" stroke-width="5"/>` +
    `<rect class="qa-seq qa-s${i}" x="${x}" y="${y}" width="${w}" height="64" rx="12" fill="${YEL}" stroke="${INK}" stroke-width="5"/><text x="${x + w / 2}" y="${y + 42}" text-anchor="middle" font-family="${label.length > 1 ? 'Bungee' : 'Lexend'}" font-weight="800" font-size="${label.length > 1 ? 24 : 32}" fill="${INK}">${label}</text></g>`;
  return svg(`<rect x="38" y="98" width="540" height="270" rx="26" fill="${INK}"/><rect x="30" y="90" width="540" height="270" rx="26" fill="#5f5f6b" stroke="${INK}" stroke-width="6"/>` +
    key(400, 150, 72, '↑', 0) + key(320, 230, 72, '←', 3) + key(400, 230, 72, '↓', 2) + key(480, 230, 72, '→', 1) + key(60, 230, 240, 'SPACE', 4), '0 0 600 420', 'qa qa-step');
}

/** In-world PLAY: a glowing circle of light on the floor with the lesson's keycap. */
export function worldArt(glyph = '★', remix = false) {
  // REMIX gets its own picture: the same pad with a wrench leaning on it.
  const wrench = remix ? `<g ${T(420, 200, 1, 35)}><path d="M0 0v150" stroke="${INK}" stroke-width="30" stroke-linecap="round"/><path d="M0 0v150" stroke="#9be7ff" stroke-width="20" stroke-linecap="round"/>` +
    `<path d="M-34 -10a36 36 0 1 0 68 0l-14 8-12-14V-36a36 36 0 0 0-28 0v20l-12 14z" fill="#9be7ff" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/></g>` : '';
  return svg(`<ellipse cx="300" cy="300" rx="250" ry="76" fill="${YEL}" opacity=".35" class="qa-pulse-ring"/>` +
    `<ellipse cx="300" cy="300" rx="190" ry="56" fill="${YEL}" stroke="${INK}" stroke-width="6"/><ellipse cx="300" cy="292" rx="150" ry="40" fill="#fff3b8"/>` +
    `<g class="qa-bob"><rect x="232" y="128" width="136" height="124" rx="24" fill="${INK}"/><rect x="224" y="118" width="136" height="124" rx="24" fill="#fff" stroke="${INK}" stroke-width="6"/>` +
    `<text x="292" y="${glyph.length > 2 ? 196 : 208}" text-anchor="middle" font-family="Bungee" font-size="${glyph.length > 2 ? 34 : 70}" fill="${RED}">${esc(glyph)}</text></g>` +
    [120, 210, 400, 480].map((x, i) => `<g class="qa-rise qa-d${i}">${star4(x, 220, 14, [CYAN, PINK, LIME, ORANGE][i])}</g>`).join('') + wrench, '0 0 600 400', 'qa qa-step');
}

/** A little lightbulb that flicks on (REFLECT "why"). */
export function whyArt() {
  return svg(`<circle class="qa-glow" cx="50" cy="44" r="40" fill="${YEL}" opacity=".45"/>` +
    `<path d="M50 12a28 28 0 0 0-16 51v11h32V63a28 28 0 0 0-16-51z" fill="#fff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<path class="qa-glow" d="M50 12a28 28 0 0 0-16 51v11h32V63a28 28 0 0 0-16-51z" fill="${YEL}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="M40 52l6 8 4-10 4 10 6-8" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>` +
    `<rect x="36" y="76" width="28" height="14" rx="4" fill="#9be7ff" stroke="${INK}" stroke-width="4"/>`, '0 0 100 100', 'qa qa-why');
}

/** A starburst sticker with a word on it (CHECKED!, YES!). */
export function burst(text, fill = LIME, ink = '#173300', points = 14) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2, r = i % 2 ? 78 : 96;
    d += `${i ? 'L' : 'M'}${(100 + Math.cos(a) * r).toFixed(1)} ${(100 + Math.sin(a) * r).toFixed(1)}`;
  }
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><path d="${d}Z" fill="${INK}" transform="translate(7 7)"/><path d="${d}Z" fill="${fill}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
    `<text x="100" y="${text.length > 6 ? 112 : 116}" text-anchor="middle" font-family="Bungee" font-size="${text.length > 6 ? 30 : 40}" fill="${ink}">${esc(text)}</text></svg>`;
}

// ── v3 review P2 / P3 pictures ──────────────────────────────────────────────────────────────────────
/**
 * "You" in a SCENE (review P3-3): the reader's own two hands holding a Makey Makey, seen from behind them, so
 * "you" is never one fixed kid. The crew's avatar rides on top (the runner adds it as text).
 */
export function youArt() {
  const thumb = (x, y, r) => `<ellipse cx="${x}" cy="${y}" rx="15" ry="22" fill="${SKIN[0]}" stroke="${INK}" stroke-width="4.5" transform="rotate(${r} ${x} ${y})"/>`;
  return svg(`<g ${T(108, 330, 1.15, 18)}>${palm(SKIN[0], ORANGE)}</g><g ${T(292, 330, 1.15, -18)}>${palm(SKIN[0], ORANGE)}</g>` +
    `<g ${T(68, 176, 0.88)}>${board({ lit: ['space'], glowCls: '' })}</g>` +
    thumb(82, 214, -20) + thumb(318, 214, 20), '24 96 352 304', 'qa qa-you');
}

/** A REMIX tile's icon by idea type (review P2-4): swap a material · make one for a friend · leave a bug · try it · in the game. */
export function remixIcon(kind = 'try') {
  const I = {
    swap: `<g ${T(30, 52)}>${foilSq(-20, -20, 40, 40)}</g><circle cx="72" cy="52" r="19" fill="${YEL}" stroke="${INK}" stroke-width="4"/>` +
      `<path d="M26 22q24-18 46 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M66 14l7 9-11 3" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M74 82q-24 18-46 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M34 90l-7-9 11-3" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    friend: `<rect x="14" y="40" width="72" height="48" rx="8" fill="${PINK}" stroke="${INK}" stroke-width="4.5"/><rect x="44" y="40" width="12" height="48" fill="${YEL}" stroke="${INK}" stroke-width="3"/>` +
      `<rect x="10" y="30" width="80" height="16" rx="6" fill="${PINK}" stroke="${INK}" stroke-width="4.5"/><rect x="44" y="30" width="12" height="16" fill="${YEL}" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M50 30c-10-22-30-14-20-2M50 30c10-22 30-14 20-2" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>`,
    bug: `<path d="M38 26l-10-14M62 26l10-14" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/><circle cx="28" cy="12" r="5" fill="${INK}"/><circle cx="72" cy="12" r="5" fill="${INK}"/>` +
      `<path d="M22 50l-12-6M22 64h-14M24 78l-12 8M78 50l12-6M78 64h14M76 78l12 8" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>` +
      `<ellipse cx="50" cy="62" rx="30" ry="32" fill="${LIME}" stroke="${INK}" stroke-width="4.5"/><path d="M50 32v62" stroke="${INK}" stroke-width="3.5"/>` +
      `<circle cx="50" cy="30" r="14" fill="${INK}"/><circle cx="45" cy="28" r="3.5" fill="#fff"/><circle cx="55" cy="28" r="3.5" fill="#fff"/>` +
      `<circle cx="37" cy="56" r="5" fill="${INK}"/><circle cx="63" cy="70" r="5" fill="${INK}"/>`,
    try: `<circle cx="50" cy="40" r="30" fill="${YEL}" stroke="${INK}" stroke-width="4.5"/><path d="M40 70h20v12H40z" fill="#9be7ff" stroke="${INK}" stroke-width="4"/>` +
      `<path d="M40 44l6 6 4-9 4 9 6-6" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/><path d="M18 14l6 6M82 14l-6 6M50 2v8" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`,
    game: `<rect x="8" y="30" width="84" height="50" rx="24" fill="${CYAN}" stroke="${INK}" stroke-width="4.5"/>` +
      `<path d="M24 50h16M32 42v16" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><circle cx="66" cy="48" r="6" fill="${RED}" stroke="${INK}" stroke-width="3"/><circle cx="78" cy="58" r="6" fill="${YEL}" stroke="${INK}" stroke-width="3"/>`,
  };
  return svg(I[kind] || I.try, '0 0 100 100', 'qa qa-ricon');
}

/** A sand timer (REMIX, review P2-4). The runner's CSS drains it over --dur; no penalty when it runs out. */
export function sandTimer() {
  return svg(`<rect x="14" y="4" width="72" height="12" rx="5" fill="${CARD2}" stroke="${INK}" stroke-width="4"/><rect x="14" y="124" width="72" height="12" rx="5" fill="${CARD2}" stroke="${INK}" stroke-width="4"/>` +
    `<path d="M24 16h52c0 26-18 38-22 54 4 16 22 28 22 54H24c0-26 18-38 22-54-4-16-22-28-22-54z" fill="#fff8f6" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
    `<g class="qa-sand-top"><path d="M30 26h40c-2 16-14 26-20 40-6-14-18-24-20-40z" fill="${YEL}"/></g>` +
    `<g class="qa-sand-bot"><path d="M28 120c4-20 16-30 22-34 6 4 18 14 22 34z" fill="${YEL}"/></g>` +
    `<path class="qa-sand-fall" d="M50 66v54" stroke="${YEL}" stroke-width="3" stroke-dasharray="3 5"/>`, '0 0 100 140', 'qa qa-timer');
}

/** The science header glyph (review P3-8): a ring with a small gap, so it never reads as a zero. */
export function loopGlyph() {
  return `<svg viewBox="0 0 40 40" aria-hidden="true" class="qa-loopglyph"><path d="M27 7.5A14 14 0 1 0 33.5 15" fill="none" stroke="currentColor" stroke-width="5.5" stroke-linecap="round"/>` +
    `<circle cx="27" cy="7.5" r="3.2" fill="currentColor"/><circle cx="33.5" cy="15" r="3.2" fill="currentColor"/></svg>`;
}

/** The pit stop in the stepper (review P3-4): a small checkered flag. */
export function pitFlag() {
  let sq = '';
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if ((r + c) % 2 === 0) sq += `<rect x="${9 + c * 6}" y="${5 + r * 6}" width="6" height="6" fill="${INK}"/>`;
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 4v33" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>` +
    `<path d="M9 5h24v18H9z" fill="#fff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>${sq}</svg>`;
}

/** A pointing hand aimed left, for the guide beside a BUILD card (review P2-6: "something is alive"). */
export function pointLeft(sleeve = YEL) {
  return svg(`<g ${T(8, 60, 0.62)}><g transform="rotate(90)"><g class="qa-nudge">${finger(SKIN[2], sleeve)}</g></g></g>`, '0 0 160 120', 'qa qa-point');
}
