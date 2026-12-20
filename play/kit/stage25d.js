// MAKEY MAKEY WORLD — play/kit/stage25d.js
// The shared 2.5D stage for PLAY games: "a 2.5D toybox in a GameBender bezel" (docs/design/07 §Games).
// A game calls createStage25d() once in mount() and gets a three.js diorama inside a thick rounded
// bezel (the pathway's clip color) on the district's board, with a side rail of clip-color tool buttons, a top strip of HUD counters and
// keycaps, DOM label pills pinned to 3D positions, juice (bursts, bump, hit-pause, squash & stretch),
// brand cards, a quality tier and a clean destroy. Games never touch WebGL setup themselves.
//
//   import { createStage25d } from '../kit/stage25d.js';
//   const S = createStage25d(root, kit, {
//     frame: '#e8112d',                                  // bezel color (red, or a pathway color)
//     frameDark: '#7d0718',                              // the bezel's drop edge (pick a dark of `frame`)
//     frameInk: '#1f1a2e',                               // text on the bezel: give dark ink for a light bezel
//                                                        (orange #ff6a13, banana #ffd21a, green #00b85c); default white
//     label: 'A toy scoreboard in Angle Park',           // canvas aria-label
//     rail: [{ key: 'right', label: 'ONES', color: '#ffcf33' }, …],   // tool buttons (click = that key;
//                                                        hold: true = the key stays down while the button is held,
//                                                        and Tap to latch toggles it)
//     scanKeys: ['space', 'click'] or () => [...] | null,   // optional: which rail keys one-switch scanning visits
//                                                        right now (default: every rail button that is not .is-off)
//     transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],   // keycaps on the top strip
//     hud: [{ id: 'taps', label: 'TAPS', value: 0 }, …],                       // white toy chips, ink outline
//     camera: { fov: 24, tilt: 26, target: [0, 4, 0], fit: [28, 14], sway: 0.35 },
//     sky: ['#39c8ff', '#9be7ff', '#ffe3f1'],             // default: the world's daytime candy sky (CLIP.sky)
//     ground: '#ffe3c2',                                 // default: the district board (tint + graph paper /
//                                                        pier planks / circuit traces, from `district`)
//     district: 'math' | 'ela' | 'sci' | 'start',        // default: from `frame` (orange/banana/green/red)
//     quality: 'auto' | 'low' | 'high',                 // also ?quality=low|high in the page URL
//   });
//
// THE STAGE (S)
//   S.THREE, S.scene, S.camera, S.renderer      the three.js objects (r170, vendored)
//   S.view                                     the element over the canvas (pins, shouts, cards live in it)
//   S.tier ('low'|'high'), S.reducedMotion, S.time (seconds of game time)
//   S.onFrame(fn(dt, t)) → off                 every rendered frame; dt/t are GAME seconds (stop on pause,
//                                              0 during a hit-pause, ×speed under ?speed=)
//   S.stats() → { calls, triangles, fps, tier }   (budget: ≤ 100 draw calls, ≥ 30 fps)
//   S.destroy()                                disposes every geometry/material/texture, the renderer, DOM
//
// BUILDING (all return THREE objects already added to `parent` (default: the scene))
//   S.mat(color, { emissive, basic, transparent, opacity }) → a cached toon (cel) material
//   S.box(w, h, d, { r, color, at:[x,y,z], parent, mat })   chunky box; r > 0 = pillowy rounded edges
//   S.cyl(rTop, rBot, h, { color, seg, at, parent })        S.sphere(r, { color, seg, at, parent, sy })
//   S.cone(r, h, { color, seg, at, parent })                S.group({ at, parent })
//   S.instanced(geometry, material, max, { parent, colors }) → { mesh, set(i, x,y,z, sx,sy,sz, ry, color), count(n), commit() }
//   S.geo.box(w,h,d,r) / S.geo.sphere(r, seg) / …            cached geometries for your own meshes
//   S.backdrop({ hills, clouds, trees, ramps })              parallax layers: far hills, drifting clouds,
//                                                            trees and quarter-pipe ramps (cheap, instanced)
//   S.mat2d(w, h, draw(ctx, w, h)) → a flat textured plane lying on the ground (a play mat, a sign)
//   S.merged(parts, { at, parent }) → many parts as ONE vertex-colored toon mesh (one draw call)
//   S.glowPoints(max, { size }) → soft glowing dots in one draw call: { set(i, x,y,z, color, k), dim, count, commit }
//
// CHARACTERS
//   S.sprite({ cast: 'tally', mood: 'happy', h: 3.6, at }) or S.sprite({ draw(ctx, w, h), w: 256, h: 256, height })
//     → { obj, setMood(m), squash(amount), hop(height, ms), look(dx) }   billboard, pivot at the feet,
//        springy squash & stretch; cast art comes from shared/cast.js (drawn to a canvas, cached per mood)
//   S.blob(obj, { r, opacity }) → a soft contact shadow that follows obj on the ground
//   S.blobs(max) → instanced contact shadows: { set(i, x, z, r), count(n), commit() }
//
// JUICE
//   S.burst(pos, { count, colors, speed, up, size, life })   3D confetti/particle burst (instanced)
//   S.bump(px = 3)          screen bump (off with reduced motion)
//   S.hitPause(ms = 90)     freeze game motion for a beat (render keeps going)
//   S.shout(text, pos?, { color, size })   a big Bungee word that pops and floats (DOM, ≤ 1 s)
//
// DOM ON TOP OF 3D (every word is DOM, never canvas text)
//   S.pin(content, target, { cls, anchor, offset:[dx,dy], html }) → { el, set(text|html), show(on), remove() }
//     target: an Object3D, a Vector3, [x,y,z] or a function returning a Vector3. anchor: center|top|bottom|left|right.
//     Ready-made classes: s25-pill, s25-pill--big, s25-pill--ink, s25-key (keycap), s25-digit, s25-bubble
//   S.keycap(name) → the glyph text for a key name ('right' → '→', 'space' → 'SPACE'); S.keyFace(name) → keycap HTML
//     (the vector arrow, or the board word). A text arrow put into a .s25-key or a lean key-bar cap becomes the vector
//     arrow by itself.
//   S.card({ kicker, title, lines, stars:[n, max], body, keys:[{ key, label, primary }] }) → Promise<keyName>
//     a brand card (white, ink outline, hard shadow, red ribbon). S.cardOpen is true while one is up;
//     S.closeCard(key) closes it from code (tests, win()).
//     Cards keep three playtest rules by themselves: a card ignores keys for 600 ms × timeScale after it appears
//     (so a mashed pad never closes it unread); a card asked for right after another one closed waits a short
//     visible beat (S.cardOpen is already true meanwhile, S.closeCard still works); never two cards back to back.
//     While any card is up (also its beat, and a kit card) the key bar never contradicts it (playtest 2026-12-19 #4):
//     a bar key the card listens to shows the card's word (SPACE · LET'S PRINT), every other key greys out in place
//     (no layout jump), and no glow or nudge runs under it. The game's own labels stay untouched underneath.
//   S.settled(ms = 900) → true when no key went down for `ms` × timeScale of game time (end free play only then:
//     `if (timeUp && !busy && S.settled()) endToy()`), S.idle → seconds since the last key press
//   S.notYet(key, { right, line, pos, shout }) → a wrong press in a guided step still answers: a boing, the pressed
//     rail button wobbles, the right one (key name or list) flashes and glows; `line` goes to opts.say(line) if the
//     game passed one. Returns how many not-yets so far (S.notYet.reset() starts over, e.g. on a new step).
//   S.hud.set(id, value), S.hud.flash(id), S.hud.mark(id, on)   the counter chips on the top strip
//   S.clip / CLIP (export)   the seven clip colors with hi/base/shade/deep; S.district / DISTRICTS: tint, trace, deep
//   S.rail.glow(key, on), S.rail.flash(key)   tool buttons light up with their keys by themselves
//   S.rail.off(key, on)     grey a key out in place (it stays on the bar, the bar never jumps): use it for every key a
//     guided one-key-at-a-time step refuses, and glow the one it accepts (Relay Yard, Pave the Park). The one-switch
//     scanner skips grey keys; the bar-truth test counts a press on one as a lie.
//   S.rail.nudge(key, ready) → off   the finish nudge: when ready() (something is built, never "it is right") and no key
//     went down for 3.5 s (× timeScale), that commit key breathes on the bar (still glow with reduced motion); any press
//     stops it. For steps the line never names the finishing key of (shape → SEND, stamp → GO). S.rail.nudging (tests).
//
// EASIER CONTROLS (kit.settings, README): the rail is the one-switch scan rail (a lit ring walks down the buttons;
// SPACE / CLICK picks), a latched hold button shows HELD, a stage card stops latching and lets latched keys go.
//   S.strip.flash(key)      flash a transport keycap
//
// LEAN SCREEN (docs/design/11, the default; ?ui=classic turns it off → kit.ui === 'lean' | 'classic'): the rail becomes ONE row of keys UNDER the play
// area in Makey Makey board order (← ↑ ↓ → SPACE CLICK, then letters), each a keycap + one verb; the top strip's
// F HINT / G MENU keycaps go (G MENU sits in the kit's top bar, F HINT is a key in the bar). A game that passes
// lean: true also gets the full lean shell: the counter chips leave the strip (their numbers go on the level-clear card)
// and the strip becomes the ONE instruction line:
//   S.lean                      true when the full lean shell is on (the game opted in and the screen is not ?ui=classic)
//   S.instruct(text, { html, read, keys, speak })   the instruction line (≤ 8 words, verb first); read() for its speaker
//                               icon. Doc 11 "Making the instruction findable": the line is a white paper strip; with
//                               opts.host ('quill' | 'tally' | 'ohm') the host sits at its left end with a balloon tail.
//                               "[SPACE] PRESS" / "[←]" / "[→]" tokens are drawn as mini key caps in the key's colour.
//                               When the text changes: one pop + lime underline sweep, the keys named in the tokens (and
//                               keys: [...]) pulse once in the key bar, and it is read aloud once if read-aloud is on
//                               (speak: false skips that, e.g. when the game reads its own line right after).
//   S.progress(text)            one small readout at the end of that line ("Step 2 of 5"), null hides it
//   S.hintKey(on)               show the F HINT key in the bar only while a hint exists
//   S.voice.say(id, { on(), off(), hold }, ms) / S.voice.hide(id) / S.voice.clear()   one voice at a time: at most one
//                               bubble or prompt box is up; the next waits until the current one was readable (1.5 s),
//                               a `hold` box (a chalk panel) is never cut short. The sound caption hides meanwhile.
//
// THE LOOK (docs/design/13 §9a): the same soft-toy recipe as the 3D world, from one shared file (js/engine/toy-recipe.js).
//   LOW  : the soft tinted toon ramp, the calm ground, the sky's sun-glow, violet contact blobs (all free).
//   HIGH : + the soft-toy shader on every toon material (rim sheen, highlight dab), + ONE soft, violet-tinted sun
//          shadow (every solid toon mesh casts and receives by itself; mesh.userData.noShadow = true opts one out).
//   ?gfx=0 turns the recipe off (the look before it). Never a lens or blur here: game screens carry text.
//
// RULES IT KEEPS: inputs only via kit.keys (rail buttons call kit.keys.press); pixel ratio ≤ 1 on LOW,
// ≤ 1.5 on HIGH; LOW renders at ~30 fps and halves particles; a slow machine drops to LOW by itself;
// reduced motion = no sway, bump, flying confetti or big squash (colors and sound stay).

import * as THREE from '../../vendor/three/three.module.js';
import { drawTo as drawCast, portrait as castPortrait } from '../../shared/cast.js';
import { RECIPE, rampBytes, patchToon } from '../../js/engine/toy-recipe.js';   // the world's soft-toy recipe (docs/design/13)

/** The Makey Makey clip palette of the 3D world (docs/design/08 §5): hi · base · shade · deep per clip color. */
export const CLIP = Object.freeze({
  lime: '#8be12a', limeHi: '#b6f25c', limeShade: '#5fae12', limeDeep: '#2f6a00', limeUi: '#8ec640', limeInk: '#173300',
  green: '#00b85c', greenHi: '#35dc8a', greenShade: '#00873f', greenDeep: '#00552a',
  banana: '#ffd21a', bananaHi: '#ffe566', bananaShade: '#e0a400', bananaDeep: '#7a5200',
  orange: '#ff6a13', orangeHi: '#ff9450', orangeShade: '#d94a00', orangeDeep: '#8f2f00',
  red: '#e8112d', redHi: '#ff5068', redShade: '#b80c22', redDeep: '#7d0718',
  white: '#ffffff', whiteShade: '#e3e6ec', whiteDeep: '#b9bec8',
  gray: '#9ea3a8', grayHi: '#c5c9ce', grayShade: '#6f757c', grayDeep: '#3f444b', silver: '#d5dae2',
  ink: '#1f1a2e', window: '#2ee6e6', trunk: '#b9793f', sky: Object.freeze(['#39c8ff', '#9be7ff', '#ffe3f1']),
});
/** District boards (docs/design/08 §6): the page around the bezel and the stage ground use these. */
export const DISTRICTS = Object.freeze({
  start: Object.freeze({ id: 'start', tint: '#ffd6d0', trace: '#ffb0b6', deep: '#7d0718', kind: 'grid' }),
  math: Object.freeze({ id: 'math', tint: '#ffe3c2', trace: '#ffc890', deep: '#8f2f00', kind: 'grid' }),
  ela: Object.freeze({ id: 'ela', tint: '#fff3b8', trace: '#ffe07a', deep: '#7a5200', kind: 'planks' }),
  sci: Object.freeze({ id: 'sci', tint: '#cdf5dc', trace: '#9be8bb', deep: '#00552a', kind: 'circuit' }),
});
const DISTRICT_OF = { '#ff6a13': 'math', '#ffd21a': 'ela', '#00b85c': 'sci', '#e8112d': 'start' };
const lum = (hex) => {
  const n = parseInt(String(hex).replace('#', '').replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16);
  return [16, 8, 0].map((s) => { const v = ((n >> s) & 255) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
};
/** WCAG contrast ratio of two #hex colors. */
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const KEYCAP = { up: '↑', down: '↓', left: '←', right: '→', space: 'SPACE', click: 'CLICK', w: 'W', a: 'A', s: 'S', d: 'D', f: 'F', g: 'G' };
const INK = '#1f1a2e';
// ── vector key arrows (ported from the Makey Holiday World kit: "never a text glyph as an icon"). A text arrow comes
// from whatever fallback font has it, so ← and ↑ never matched; these are one drawn arrow, turned four ways. ──
const ARROW_PATH = 'M20 5.5L34 20.5H25.5V33a2.5 2.5 0 0 1-2.5 2.5h-6A2.5 2.5 0 0 1 14.5 33V20.5H6z';
const ROT = { up: 0, right: 90, down: 180, left: 270 };
const GLYPH_DIR = { '↑': 'up', '↓': 'down', '←': 'left', '→': 'right' };
/** SVG markup for a key arrow (dir: up | down | left | right), drawn in currentColor. */
export function arrowSvg(dir, cls = 's25-ico') {
  return `<svg class="${cls}" viewBox="0 0 40 40" aria-hidden="true"><path d="${ARROW_PATH}" transform="rotate(${ROT[dir] || 0} 20 20)" fill="currentColor" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
}
/** The inner HTML of a keycap: the vector arrow, or the word printed on the board (SPACE, CLICK, W …). */
export function keyFace(name) {
  const dir = ROT[name] != null ? name : GLYPH_DIR[name];
  if (dir) return arrowSvg(dir);
  return String(KEYCAP[name] || name).replace(/[&<>]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
}
// The three faces (docs/design/12-TYPE-AND-CLARITY.md). The tokens live in shared/brand.css; the names after the comma
// only cover the moment before that stylesheet has loaded.
const SHOUT = "var(--font-shout,'Bungee','Arial Black',sans-serif)";
const LABEL = "var(--font-label,'Fjalla One','Arial Narrow',sans-serif)";
const READ = "var(--font-read,'Lexend','Segoe UI',Roboto,Arial,sans-serif)";

const CSS = `
.s25{position:absolute;inset:0;display:flex;gap:12px;padding:10px 14px 12px 10px;box-sizing:border-box;background:var(--tint,#ffd6d0);
  background-image:linear-gradient(var(--trace,#ffb0b6) 2px,transparent 2px),linear-gradient(90deg,var(--trace,#ffb0b6) 2px,transparent 2px);background-size:34px 34px;background-position:-1px -1px;
  font-family:${READ};color:${INK};user-select:none;-webkit-user-select:none}
.s25 *{box-sizing:border-box}
.s25 .s25-ico{display:block;width:1.3em;height:1.3em;overflow:visible}
.s25-key .s25-ico{width:1.25em;height:1.25em}
.s25--lean .s25-tool__glyph .s25-ico{width:24px;height:24px}
.s25-kc .s25-ico{display:inline-block;width:1.15em;height:1.15em;vertical-align:-.2em}
.s25.s25--calm{background-image:radial-gradient(ellipse 75% 70% at 50% 42%,rgba(255,255,255,.5),rgba(255,255,255,0));background-size:100% 100%;background-position:0 0}
.s25-rail{flex:none;width:84px;display:flex;flex-direction:column;gap:8px;justify-content:center;padding:4px 0}
.s25-tool{appearance:none;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;
  width:84px;min-height:64px;flex:1 1 0;max-height:92px;padding:6px 4px;border:4px solid ${INK};border-radius:18px;cursor:pointer;
  background:var(--c,#2ee6e6);color:#fff;box-shadow:0 5px 0 ${INK},inset 0 -6px 0 rgba(0,0,0,.18),inset 0 4px 0 rgba(255,255,255,.35);
  transition:transform .08s,box-shadow .08s,filter .15s}
.s25-tool__glyph{font-family:${SHOUT};font-size:26px;line-height:1;text-shadow:0 2px 0 ${INK},2px 0 0 ${INK},-2px 0 0 ${INK},0 -2px 0 ${INK}}
.s25-tool__glyph.is-word{font-size:15px}
.s25-tool__label,.s25-tool__cardword{font-family:${LABEL};font-size:17px;letter-spacing:.03em;color:#fff;text-shadow:0 1.5px 0 ${INK},1.5px 0 0 ${INK},-1.5px 0 0 ${INK},0 -1.5px 0 ${INK};white-space:nowrap}
.s25-tool.is-ink,.s25-tool.is-ink .s25-tool__label,.s25-tool.is-ink .s25-tool__cardword{color:${INK};text-shadow:none}
.s25-tool.is-ink .s25-tool__glyph{color:${INK};text-shadow:none}
.s25-tool.is-lit{transform:translateY(4px);box-shadow:0 1px 0 ${INK},inset 0 -3px 0 rgba(0,0,0,.18),0 0 0 4px #fff,0 0 22px 4px var(--c)}
.s25-tool.is-glow{animation:s25-glow 1s ease-in-out infinite}
.s25-tool.is-glow:not(.is-lit){box-shadow:0 5px 0 ${INK},0 0 0 5px #fff,0 0 14px 3px var(--c)}
.s25[data-motion=reduced] .s25-tool.is-glow{animation:none}
.s25-tool.is-squash{animation:s25-squash .22s cubic-bezier(.3,1.7,.55,1),s25-ring .2s linear}
.s25[data-motion=reduced] .s25-tool.is-squash{animation:s25-ring .2s linear}
@keyframes s25-squash{0%{transform:translateY(4px) scale(1.08,.86)}18%{transform:translateY(4px) scale(1.08,.86)}100%{transform:none}}
@keyframes s25-ring{0%,60%{outline:4px solid #b6f25c;outline-offset:2px}100%{outline:4px solid rgba(182,242,92,0);outline-offset:2px}}
.s25-tool.is-off{filter:grayscale(1) brightness(1.12);opacity:.5}
.s25-tool.is-nope{animation:s25-nope .42s ease-out}
.s25[data-motion=reduced] .s25-tool.is-nope{animation:none;outline:4px dashed #fff;outline-offset:2px}
@keyframes s25-nope{20%{transform:translateX(-7px) rotate(-4deg)}45%{transform:translateX(6px) rotate(3deg)}70%{transform:translateX(-3px)}100%{transform:none}}
.s25-tool.is-right{animation:s25-glow .5s ease-in-out 3;box-shadow:0 5px 0 ${INK},0 0 0 5px #fff,0 0 26px 8px var(--c)}
.s25-tool.is-scan{z-index:2;outline:6px solid #fff;outline-offset:3px;box-shadow:0 5px 0 ${INK},0 0 0 13px ${INK},0 0 30px 12px var(--c)}
.s25-tool.is-scan::after{content:'◀ SPACE';position:absolute;left:calc(100% + 14px);top:50%;transform:translateY(-50%);padding:3px 9px 4px;border-radius:10px;
  background:#ffd21a;color:${INK};border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};font-family:${SHOUT};font-size:14px;white-space:nowrap;pointer-events:none}
.s25-tool.is-latched{background-image:repeating-linear-gradient(135deg,rgba(255,255,255,.28) 0 8px,transparent 8px 16px)}
.s25-tool.is-latched::before{content:'HELD';position:absolute;top:-11px;left:50%;transform:translateX(-50%);padding:1px 7px 2px;border-radius:8px;
  background:#fff;color:${INK};border:3px solid ${INK};font-family:${SHOUT};font-size:12px;line-height:1.1;pointer-events:none}
.s25-rail.is-scanning .s25-tool:not(.is-scan){filter:saturate(.55) brightness(.82)}
.s25-rail.is-scanning .s25-tool.is-off{filter:grayscale(1) brightness(1.12);opacity:.5}
.s25-tool__cardword{display:none}
.s25-rail.is-carded .s25-tool{animation:none}
/* every other key under a card wears the kit's one grey, whatever the game's state underneath: a game's own wait or
   off dimming (.xx-rail.xx-wait .s25-tool…, .s25--full .xx-rail .s25-tool.is-off: Jump Plot HOP stayed yellow at .62,
   Graphite Bridge keys at .8, Dock Market at saturate(.75)) outranks a plain class rule, so this one is !important.
   With no card up the games' rules apply as before. */
.s25-rail.is-carded .s25-tool:not(.is-cardkey){filter:grayscale(1) brightness(1.12)!important;opacity:.5!important}
/* the card's own key is never greyed while its card is up: the game's state underneath may still say "off" or "wait"
   (Jump Plot greys SPACE between jumps, .jp-wait dims it: SPACE · PLAY showed at .62), and rules like
   .xx-rail.xx-wait .s25-tool.is-off outrank a plain class rule, so this one is !important */
.s25-rail.is-carded .s25-tool.is-cardkey{filter:none!important;opacity:1!important}
.s25.s25 .s25-rail.is-carded .s25-tool.is-cardkey.is-off{box-shadow:0 5px 0 ${INK},inset 0 -6px 0 rgba(0,0,0,.18),inset 0 4px 0 rgba(255,255,255,.35);border-style:solid}
.s25-rail.is-carded .s25-tool.is-cardkey>:not(.s25-tool__glyph):not(.s25-tool__cardword){display:none}
.s25-rail.is-carded .s25-tool.is-cardkey>.s25-tool__cardword{display:inline}
/* a card's key always shows on the bar, even one the game hid there (Taco Trays hides SPACE while packing; its cards
   still say SPACE · PLAY): the hidden attribute stays the game's, so the key leaves again the moment the card goes.
   !important: the page's global [hidden]{display:none!important} reset */
.s25--lean .s25-rail.is-carded .s25-tool.is-cardkey[hidden]{display:flex!important}
@keyframes s25-glow{50%{box-shadow:0 5px 0 ${INK},0 0 0 5px #fff,0 0 26px 8px var(--c)}}
.s25-tool.is-nudge{animation:s25-nudge 1.6s ease-in-out infinite}
.s25[data-motion=reduced] .s25-tool.is-nudge{animation:none;box-shadow:0 5px 0 ${INK},0 0 0 5px #fff,0 0 22px 6px var(--c)}
@keyframes s25-nudge{0%,100%{transform:none}50%{transform:translateY(-3px) scale(1.05);box-shadow:0 8px 0 ${INK},0 0 0 5px #fff,0 0 26px 8px var(--c)}}
.s25-frame{position:relative;flex:1;min-width:0;display:flex;flex-direction:column;border-radius:34px;padding:0 14px 14px;
  background:var(--frame,#e8112d);box-shadow:inset 0 -8px 0 rgba(0,0,0,.22),inset 0 6px 0 rgba(255,255,255,.28),0 8px 0 var(--frame-dark,#7d0718),0 0 0 4px ${INK},0 12px 0 4px ${INK},0 22px 30px -14px rgba(31,26,46,.35)}
.s25-strip{flex:none;display:flex;align-items:center;gap:10px;height:50px;padding:0 4px}
.s25-hud{display:flex;gap:8px;align-items:center;min-width:0}
.s25-count{display:flex;align-items:baseline;gap:7px;padding:2px 12px 3px;border-radius:12px;background:#fff;color:${INK};border:3px solid ${INK};box-shadow:0 3px 0 ${INK};
  font-family:${LABEL};white-space:nowrap;transition:transform .15s}
.s25-count__l{font-size:16px;color:var(--deep,#7d0718);letter-spacing:.05em}
.s25-count__v{font-family:${SHOUT};font-size:20px;line-height:1.15;color:${INK}}
.s25-count.is-flash{animation:s25-pop .35s ease-out}
.s25-count.is-mark{background:#fff;border:3px dashed ${INK};box-shadow:none}
.s25-grow{flex:1}
.s25-transport{display:flex;gap:8px;align-items:center}
.s25-tkey{display:flex;align-items:center;gap:6px;padding:3px 10px 3px 4px;border-radius:12px;background:var(--frame-chip,rgba(0,0,0,.22));color:var(--frame-ink,#fff);
  font-family:${LABEL};font-size:16px;letter-spacing:.04em;white-space:nowrap}
.s25-tkey.is-flash .s25-key{background:#ffd21a}
.s25-view{position:relative;flex:1;min-height:0;border-radius:22px;overflow:hidden;background:#9be7ff;
  box-shadow:inset 0 0 0 5px ${INK},0 0 0 3px var(--frame-dark,#7d0718)}
.s25-canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.s25-pins,.s25-fx{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.s25-view::after{content:'';position:absolute;inset:0;border-radius:22px;box-shadow:inset 0 0 0 5px ${INK},inset 0 10px 18px -10px rgba(31,26,46,.35);pointer-events:none}
.s25-pin{position:absolute;left:0;top:0;will-change:transform;white-space:nowrap}
.s25-pill{display:inline-flex;align-items:center;gap:8px;padding:4px 14px 5px;border-radius:999px;background:#fff;color:${INK};
  border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};font-family:${LABEL};font-size:20px;letter-spacing:.04em;line-height:1.1}
.s25-pill--big{font-size:28px;padding:6px 18px 7px}
.s25-pill--ink{background:${INK};color:#fff;border-color:#fff;box-shadow:3px 3px 0 rgba(0,0,0,.4)}
.s25-pill--read{font-family:${READ};font-weight:700;letter-spacing:0}
.s25-key{display:inline-grid;place-items:center;min-width:34px;height:32px;padding:0 8px;border-radius:9px;background:#fff;color:${INK};
  border:3px solid ${INK};box-shadow:0 3px 0 ${INK};font-family:${SHOUT};font-size:16px;line-height:1}
.s25-digit{display:grid;place-items:center;width:78px;height:92px;border-radius:16px;background:#fff;color:#6f757c;border:4px solid ${INK};
  font-family:${SHOUT};font-size:64px;line-height:1;box-shadow:inset 0 -8px 0 #e3e6ec,0 4px 0 ${INK};transition:color .2s,background .2s}
.s25-digit.is-lit{color:${INK};background:#ffd21a;box-shadow:inset 0 -8px 0 #e0a400,inset 0 6px 0 #ffe566,0 4px 0 ${INK}}
.s25-bubble{position:relative;max-width:340px;white-space:normal;padding:12px 18px 14px;border-radius:22px;background:#fff;color:${INK};
  border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};font-family:${READ};font-weight:600;font-size:24px;line-height:1.3}
.s25-bubble b{color:#c40e26}
.s25-bubble__who{position:absolute;top:-16px;left:14px;padding:1px 10px 2px;border-radius:999px;background:#ffd21a;border:3px solid ${INK};
  font-family:${LABEL};font-size:16px;letter-spacing:.06em}
.s25-bubble.is-new{animation:s25-pop .3s ease-out}
.s25-shout{position:absolute;left:0;top:0;font-family:${SHOUT};font-size:var(--sz,56px);color:var(--col,#ffd21a);white-space:nowrap;
  -webkit-text-stroke:3px ${INK};paint-order:stroke fill;text-shadow:4px 4px 0 ${INK};animation:s25-shout 1s ease-out forwards}
@keyframes s25-shout{0%{transform:translate(-50%,-50%) scale(.3) rotate(-8deg);opacity:0}18%{transform:translate(-50%,-50%) scale(1.15) rotate(3deg);opacity:1}
  35%{transform:translate(-50%,-50%) scale(1) rotate(-2deg)}80%{opacity:1}100%{transform:translate(-50%,-110%) scale(1) rotate(0);opacity:0}}
.s25[data-motion=reduced] .s25-shout{animation:s25-fade 1s ease-out forwards;transform:translate(-50%,-50%)}
@keyframes s25-fade{0%,80%{opacity:1}100%{opacity:0}}
@keyframes s25-pop{0%{transform:scale(.85)}60%{transform:scale(1.08)}100%{transform:scale(1)}}
.s25-cardwrap{position:absolute;inset:0;z-index:20;display:grid;place-items:center;padding:18px;background:rgba(255,255,255,.6)}
.s25-card{position:relative;width:min(620px,92%);padding:34px 34px 24px;border-radius:24px;background:#fff;color:${INK};text-align:center;
  border:6px solid ${INK};box-shadow:8px 8px 0 ${INK};animation:s25-cardin .22s ease-out both}
.s25[data-motion=reduced] .s25-card{animation:s25-fade-in .2s ease-out both}
@keyframes s25-cardin{0%{transform:scale(.92) rotate(-3deg);opacity:0}55%{transform:scale(1.02) rotate(1deg);opacity:1}100%{transform:none;opacity:1}}
@keyframes s25-fade-in{0%{opacity:0}100%{opacity:1}}
.s25-card__kicker{position:absolute;top:-22px;left:24px;padding:6px 18px 7px;background:#e8112d;color:#fff;border:4px solid ${INK};border-radius:10px;
  transform:rotate(-4deg);font-family:${LABEL};font-size:20px;letter-spacing:.04em;text-transform:uppercase;box-shadow:3px 3px 0 ${INK}}
.s25-card__title{margin:2px 0 8px;background:none;-webkit-text-fill-color:currentColor;font-family:${SHOUT};font-size:34px;line-height:1.08;color:#e8112d;text-transform:uppercase}
.s25-card__lines p{margin:6px 0;font-family:${READ};font-weight:500;font-size:24px;line-height:1.35}
.s25-card__lines p.is-small{font-size:20px;color:#4a4458}
.s25-card__stars{font-size:46px;letter-spacing:6px;line-height:1;margin:4px 0 6px;color:#e3e6ec;-webkit-text-stroke:2px ${INK}}
.s25-card__stars .on{position:relative;color:#ffd21a;display:inline-block;animation:s25-stamp .3s ease-out both}
.s25[data-motion=reduced] .s25-card__stars .on{animation:s25-fade-in .3s ease-out both}
@keyframes s25-stamp{0%{transform:scale(1.3);opacity:0}40%{transform:scale(1.3);opacity:1}100%{transform:none;opacity:1}}
.s25-card__keys{display:flex;gap:14px;justify-content:center;flex-wrap:wrap;margin-top:16px}
.s25-go{appearance:none;display:inline-flex;align-items:center;gap:10px;padding:8px 20px 9px 10px;border-radius:16px;cursor:pointer;
  border:3px solid ${INK};box-shadow:0 3px 0 ${INK};background:#fff;color:${INK};font-family:${LABEL};font-size:20px;letter-spacing:.04em;text-transform:uppercase}
/* doc 12: ONE main button per card (lime, Bungee, bigger); every other button is a quiet Fjalla one */
.s25-go--primary{padding:10px 26px 11px 12px;border-width:4px;box-shadow:0 5px 0 ${INK};font-family:${SHOUT};font-size:24px;letter-spacing:0;background:#8ec640;color:#173300;animation:s25-breathe 1.4s ease-in-out infinite}
.s25[data-motion=reduced] .s25-go--primary{animation:none}
@keyframes s25-breathe{50%{transform:translateY(-3px);box-shadow:0 8px 0 ${INK}}}
.mmk.s25-on .mmk-hud{background:#e8112d;border-bottom:4px solid #7d0718;box-shadow:none;min-height:54px}
.mmk.s25-on .mmk-hud__title{font-family:${SHOUT};color:#fff;font-size:24px;text-transform:uppercase;text-shadow:2px 2px 0 #7d0718}
.mmk.s25-on .mmk-hud__label{color:#fff;font-family:${LABEL};font-size:16px}
.mmk.s25-on .mmk-pip{background:rgba(255,255,255,.25);border:3px solid #fff;color:#fff;font-family:${SHOUT};width:30px;height:30px}
.mmk.s25-on .mmk-pip.is-done{background:#8ec640;color:#173300;border-color:${INK}}
.mmk.s25-on .mmk-pip.is-current{background:#fff;color:#e8112d;border-color:${INK};box-shadow:0 3px 0 ${INK}}
.mmk.s25-on .mmk-iconbtn{background:#fff;color:${INK};border:3px solid ${INK};box-shadow:0 3px 0 ${INK}}
.mmk.s25-on .mmk-iconbtn[aria-pressed='true']{background:#ffd21a}
.mmk.s25-on .mmk-caption{font-family:${READ};font-weight:600;font-size:20px;background:#fff;color:${INK};border:3px solid ${INK};border-radius:14px;box-shadow:3px 3px 0 ${INK};bottom:24px}
.mmk.s25-on .mmk-cards{background:rgba(255,255,255,.6)}
.mmk.s25-on .mmk-card{background:#fff;color:${INK};border:6px solid ${INK};border-radius:24px;box-shadow:8px 8px 0 ${INK}}
.mmk.s25-on .mmk-card__kicker{display:inline-block;padding:4px 14px;background:#e8112d;color:#fff;border:3px solid ${INK};border-radius:10px;transform:rotate(-3deg);font-family:${LABEL};font-size:20px;letter-spacing:.04em;text-transform:uppercase}
.mmk.s25-on .mmk-card__title{font-family:${SHOUT};color:#e8112d;font-size:34px;text-shadow:none;text-transform:uppercase}
.mmk.s25-on .mmk-card__lines p{font-family:${READ};font-weight:500;font-size:24px;line-height:1.35;color:${INK}}
.mmk.s25-on .mmk-card__score .mmk-hud__num{color:${INK};font-family:${SHOUT}}.mmk.s25-on .mmk-card__score .mmk-hud__label{color:#4a4458}
.mmk.s25-on .mmk-prompt{font-family:${READ};font-weight:500;font-size:20px;color:${INK}}
.mmk.s25-on .mmk-card .star{color:#e3e6ec}.mmk.s25-on .mmk-card .star.is-on{color:#ffd21a;-webkit-text-stroke:2px ${INK}}
/* ── lean screen (the default, docs/design/11): keys under the play area, one instruction line, one voice ── */
.mmk.s25-on .mmk-menubtn{background:#fff;color:${INK};border:3px solid ${INK};box-shadow:0 3px 0 ${INK};font-family:${LABEL};font-size:20px}
.mmk.s25-on .mmk-menubtn .keycap{background:#ffd21a;color:${INK};border:2px solid ${INK};box-shadow:0 2px 0 ${INK};font-family:${SHOUT}}
.mmk.s25-on .mmk-menubtn[aria-pressed='true']{background:#ffd21a}
.mmk[data-ui=lean][data-voice] .mmk-caption{opacity:0!important}
.mmk.s25-on[data-ui=lean] .mmk-caption{bottom:104px}   /* lean: sound captions sit above the key bar, never on it */
.s25.s25--lean{flex-direction:column;gap:12px;padding:10px 14px 10px}
.s25--lean .s25-frame{min-height:0;padding:0 14px 14px}
.s25--lean .s25-rail{flex:none;flex-direction:row;width:auto;height:64px;gap:10px;justify-content:center;align-items:stretch;padding:0 0 5px}
.s25--lean .s25-tool{flex:0 1 auto;width:auto;min-width:150px;min-height:0;max-height:none;flex-direction:row;gap:10px;padding:4px 18px 4px 8px;border-radius:16px}
.s25--lean .s25-tool[hidden]{display:none}
.s25--lean .s25-tool__glyph,.s25--lean .s25-tool.is-ink .s25-tool__glyph{flex:none;display:inline-grid;place-items:center;min-width:42px;height:38px;padding:0 7px;border-radius:10px;
  background:#fff;color:${INK};border:3px solid ${INK};box-shadow:0 3px 0 ${INK};text-shadow:none;font-size:21px;line-height:1}
.s25--lean .s25-tool__glyph.is-word{font-size:13px;letter-spacing:0}
.s25--lean .s25-tool__glyph svg{width:28px;height:28px}
/* doc 12: the key bar reads the same in EVERY game and at every width: keycap word 13 px Bungee, verb 20 px Fjalla,
   UPPERCASE. !important on purpose: the kit owns these sizes, a game's own .xx-shell .s25-tool__label rule must not win. */
.s25.s25--lean .s25-rail .s25-tool__label,.s25.s25--lean .s25-rail .s25-tool__cardword{font-size:20px!important;letter-spacing:.04em!important;text-transform:uppercase}
.s25.s25--lean .s25-rail .s25-tool__glyph.is-word{font-size:13px!important}
.s25--lean .s25-tool--hint{flex:0 0 auto;margin-left:14px;padding-right:16px}
.s25--lean .s25-tool.is-off{opacity:.42}
.s25--lean .s25-tool.is-scan::after{content:'SPACE ▼';left:50%;top:auto;bottom:calc(100% + 14px);transform:translateX(-50%)}
.s25--full .s25-strip{height:62px;gap:14px;padding:0 4px 0 8px;transition:height .15s}
.s25--full .s25-strip.is-empty{height:14px}
.s25--full .s25-strip.is-empty .s25-ask{display:none}
.s25--full .s25-hud,.s25--full .s25-grow{display:none}
.s25-ask{flex:1;min-width:0;display:flex;align-items:center;gap:12px}
.s25-ask__t{min-width:0;font-family:${READ};font-weight:700;font-size:28px;line-height:1.15;color:var(--frame-ink,#fff);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s25-ask__t.is-long{font-size:23px}
.s25-ask__read{appearance:none;flex:none;display:grid;place-items:center;width:40px;height:40px;padding:0;border-radius:50%;cursor:pointer;color:${INK};background:rgba(255,255,255,.7);border:3px solid ${INK}}
.s25-ask__read svg{width:22px;height:22px}
.s25-ask__read[hidden],.s25-ask__n[hidden]{display:none}
.s25-ask__n{flex:none;margin-left:auto;padding:2px 14px 3px;border-radius:999px;background:#fff;color:${INK};border:3px solid ${INK};box-shadow:0 3px 0 ${INK};font-family:${LABEL};font-size:20px;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap}
.s25-card__tally{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:10px 0 2px}
.s25-card__tally .s25-count{box-shadow:0 3px 0 ${INK}}
@media (max-width:1150px){.s25--lean .s25-tool{min-width:112px;gap:8px;padding:4px 12px 4px 6px}.s25--lean .s25-rail{gap:8px}
  .s25--lean .s25-tool__glyph{min-width:36px}}
/* doc 11 "Making the instruction findable" (full lean only): a white paper strip, the host at its left end, key caps */
.s25--full .s25-ask{position:relative;align-self:center;height:50px;padding:0 8px 0 16px;background:#fff;border:3px solid ${INK};border-radius:14px;box-shadow:0 3px 0 ${INK};transform-origin:30% 50%}
.s25--full .s25-ask.has-host{margin-left:60px}
.s25--full .s25-ask.has-host::before{content:'';position:absolute;left:-15px;top:50%;margin-top:-10px;width:15px;height:20px;background:${INK};clip-path:polygon(0 50%,100% 0,100% 100%)}
.s25--full .s25-ask.has-host::after{content:'';position:absolute;left:-9px;top:50%;margin-top:-6px;width:12px;height:12px;background:#fff;clip-path:polygon(0 50%,100% 0,100% 100%)}
.s25-ask__host{position:absolute;left:-66px;top:50%;width:52px;height:52px;margin-top:-26px;border-radius:50%;background:#fff;border:3px solid ${INK};box-shadow:0 3px 0 ${INK};overflow:hidden}
.s25-ask__host svg{display:block;width:100%;height:100%}
.s25--full .s25-ask__t{color:${INK}}
.s25--full .s25-ask__read{background:#fff}
.s25-ask__u{position:absolute;left:14px;bottom:4px;height:5px;width:var(--uw,60%);border-radius:3px;background:#8be12a;transform:scaleX(0);transform-origin:0 50%;pointer-events:none}
.s25-ask.is-pop{animation:s25-askpop .25s ease-out}
.s25-ask.is-pop .s25-ask__u{animation:s25-sweep 1.6s ease-out forwards}
.s25[data-motion=reduced] .s25-ask.is-pop{animation:none}
.s25[data-motion=reduced] .s25-ask.is-pop .s25-ask__u{animation:none;transform:none;opacity:1}
@keyframes s25-askpop{0%{transform:scale(1)}45%{transform:scale(1.06)}100%{transform:scale(1)}}
@keyframes s25-sweep{0%{transform:scaleX(0);opacity:1}25%{transform:scaleX(1);opacity:1}80%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}
.s25-kc{display:inline-block;min-width:1.5em;margin:0 .22em 0 0;padding:.06em .38em .1em;border-radius:9px;background:var(--c,#fff);color:${INK};border:3px solid ${INK};box-shadow:0 3px 0 ${INK};
  font-family:${SHOUT};font-weight:400;font-size:.6em;line-height:1.25;text-align:center;vertical-align:.18em}
.s25--full .s25-tool:not(.is-off) .s25-tool__label,.s25--full .s25-tool__cardword{font-weight:700}
.s25--full .s25-tool.is-off{filter:grayscale(1) brightness(1.08);opacity:.34;box-shadow:0 2px 0 ${INK};border-style:solid}
.s25-tool.is-pulse{animation:s25-pulse .6s ease-out 1}
.s25[data-motion=reduced] .s25-tool.is-pulse{animation:none;outline:4px solid #8be12a;outline-offset:2px}
@keyframes s25-pulse{0%{transform:none}35%{transform:scale(1.1);box-shadow:0 5px 0 ${INK},0 0 0 5px #fff,0 0 0 10px #8be12a}100%{transform:none}}
@media (max-height:740px){.s25--lean .s25-rail{height:58px}.s25--full .s25-strip{height:56px}.s25-ask__t{font-size:26px}.s25-ask__t.is-long{font-size:21px}}
`;

/**
 * Lean screen (docs/design/11): a character line of at most `max` words. `map` holds hand-written short lines keyed by
 * the long line (or its {template}). Without one, whole sentences are kept up to `max` words (never cut mid-sentence;
 * a first sentence that is still too long is kept whole). Every line that had to be cut is logged to window.__leanLong.
 */
export function leanLine(text, map = null, max = 12) {
  const t = String(text == null ? '' : text).trim();
  if (!t) return '';
  if (map && Object.prototype.hasOwnProperty.call(map, t)) return map[t];
  const words = (x) => x.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  if (words(t) <= max) return t;
  const sents = t.match(/[^.!?…]+[.!?…]+["'’”)]*|[^.!?…]+$/g) || [t];
  let out = '', n = 0;
  for (const s0 of sents) { const s1 = s0.trim(), k = words(s1); if (n && n + k > max) break; out += (out ? ' ' : '') + s1; n += k; }
  // logged for the builder (tests read window.__leanLong): a line that had to be cut needs a hand-written short one
  try { (window.__leanLong = window.__leanLong || []).push(t); } catch (_) { /* no window */ }
  return out;
}

let cssUsers = 0;
function ensureCss(doc) {
  if (!doc.querySelector('link[data-s25-brand]') && !Array.from(doc.querySelectorAll('link[rel=stylesheet]')).some((l) => /shared\/brand\.css/.test(l.href))) {
    const link = doc.createElement('link');
    link.rel = 'stylesheet'; link.href = new URL('../../shared/brand.css', import.meta.url).href; link.dataset.s25Brand = '';
    doc.head.appendChild(link);
  }
  cssUsers++;
  if (doc.querySelector('style[data-s25]')) return;
  const st = doc.createElement('style');
  st.dataset.s25 = '';
  st.textContent = CSS;
  doc.head.appendChild(st);
}
function releaseCss(doc) {
  cssUsers = Math.max(0, cssUsers - 1);
  if (!cssUsers) { const st = doc.querySelector('style[data-s25]'); if (st) st.remove(); }
}

function h(doc, tag, cls, text) {
  const n = doc.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** A rounded-rectangle extrusion: chunky "pillowy" toy blocks (centered on the origin). */
function roundedBoxGeometry(w, hgt, d, r) {
  const b = Math.min(r, w / 2 - 0.01, hgt / 2 - 0.01, d / 2 - 0.01);
  const iw = w - 2 * b, ih = hgt - 2 * b, cr = Math.min(b * 0.9, iw / 2, ih / 2);
  const s = new THREE.Shape();
  const x0 = -iw / 2, y0 = -ih / 2;
  s.moveTo(x0 + cr, y0);
  s.lineTo(x0 + iw - cr, y0); s.quadraticCurveTo(x0 + iw, y0, x0 + iw, y0 + cr);
  s.lineTo(x0 + iw, y0 + ih - cr); s.quadraticCurveTo(x0 + iw, y0 + ih, x0 + iw - cr, y0 + ih);
  s.lineTo(x0 + cr, y0 + ih); s.quadraticCurveTo(x0, y0 + ih, x0, y0 + ih - cr);
  s.lineTo(x0, y0 + cr); s.quadraticCurveTo(x0, y0, x0 + cr, y0);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 3 });
  g.translate(0, 0, -(d - 2 * b) / 2);
  g.computeVertexNormals();
  return g;
}

export function createStage25d(root, kit, opts = {}) {
  if (!root || root.nodeType !== 1) throw new TypeError('createStage25d: root must be an element');
  const doc = root.ownerDocument, win = doc.defaultView;
  ensureCss(doc);
  let reducedMotion = !!kit.reducedMotion;      // live: the pause menu's "Less motion" changes it
  const params = new URLSearchParams(win.location.search);
  let tier = opts.quality === 'low' || opts.quality === 'high' ? opts.quality : (params.get('quality') || 'auto');
  if (tier !== 'low' && tier !== 'high') {
    const cores = (win.navigator && win.navigator.hardwareConcurrency) || 4;
    const mem = (win.navigator && win.navigator.deviceMemory) || 8;
    // a Chromebook is LOW whatever it reports (as in the world, js/engine/quality.js): HIGH now carries a sun shadow
    const cros = /cros/i.test((win.navigator && win.navigator.userAgent) || '');
    tier = cores <= 4 || mem <= 4 || kit.lowPower || cros ? 'low' : 'high';
  }
  // The soft-toy recipe (docs/design/13): `gfxOn` = the free parts (every tier), `soft()` = the shader + sun shadow (HIGH).
  const gfxOn = params.get('gfx') !== '0';
  const soft = () => gfxOn && tier === 'high';
  if (kit.el) kit.el.classList.add('s25-on');
  // Lean (the default, docs/design/11; ?ui=classic opts out): every stage gets the key bar under the play area; a game that opts in (lean: true) gets
  // the instruction line, one voice at a time and its counters on the level-clear card.
  const lean = kit.ui === 'lean';
  const full = lean && opts.lean === true;

  // ── DOM: shell → rail + bezel frame → strip + view (canvas, pins, fx, cards) ──
  const shell = h(doc, 'div', 's25');
  const district = DISTRICTS[opts.district] || DISTRICTS[DISTRICT_OF[String(opts.frame || '').toLowerCase()]] || DISTRICTS.start;
  shell.style.setProperty('--tint', district.tint); shell.style.setProperty('--trace', district.trace); shell.style.setProperty('--deep', district.deep);
  if (reducedMotion) shell.dataset.motion = 'reduced';
  shell.dataset.tier = tier;
  if (gfxOn) shell.classList.add('s25--calm');       // the board around the bezel: no printed grid, a soft glow
  if (lean) shell.classList.add('s25--lean');
  if (full) shell.classList.add('s25--full');
  const rail = h(doc, 'div', 's25-rail');
  const frame = h(doc, 'div', 's25-frame');
  frame.style.setProperty('--frame', opts.frame || '#e8112d');
  if (opts.frameDark) frame.style.setProperty('--frame-dark', opts.frameDark);
  if (opts.frameInk) { frame.style.setProperty('--frame-ink', opts.frameInk); frame.style.setProperty('--frame-chip', 'rgba(255,255,255,.42)'); }
  const strip = h(doc, 'div', 's25-strip');
  const hudEl = h(doc, 'div', 's25-hud');
  const transport = h(doc, 'div', 's25-transport');
  strip.append(hudEl, h(doc, 'div', 's25-grow'), transport);
  const view = h(doc, 'div', 's25-view');
  const canvas = h(doc, 'canvas', 's25-canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', opts.label || 'Game');
  const pinsEl = h(doc, 'div', 's25-pins');
  const fxEl = h(doc, 'div', 's25-fx');
  view.append(canvas, pinsEl, fxEl);
  frame.append(strip, view);
  if (lean) shell.append(frame, rail); else shell.append(rail, frame);
  if (!opts.rail || !opts.rail.length) rail.style.display = 'none';
  // the lean instruction line (full lean only): text, a small speaker icon, one progress readout
  const ask = h(doc, 'div', 's25-ask');
  const askT = h(doc, 'div', 's25-ask__t');
  const askRead = h(doc, 'button', 's25-ask__read');
  askRead.type = 'button'; askRead.setAttribute('aria-label', 'Read it out loud'); askRead.title = 'Read it out loud';
  askRead.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8h3l4-4v12l-4-4H3z" fill="currentColor"/><path d="M13 7q2 3 0 6M15.5 5q4 5 0 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const askN = h(doc, 'div', 's25-ask__n'); askN.hidden = true;
  const askU = h(doc, 'span', 's25-ask__u');
  ask.append(askT, askRead, askN, askU);
  if (full && opts.host) {
    const host = h(doc, 'div', 's25-ask__host');
    try { host.innerHTML = castPortrait(opts.host, 'happy', { size: 52 }); } catch (_) { /* no art */ }
    ask.classList.add('has-host'); ask.prepend(host);
  }
  let askReadFn = null;
  askRead.addEventListener('click', () => {
    try { if (typeof askReadFn === 'function') askReadFn(); else kit.sfx.say(askT.textContent); } catch (_) { /* no speech */ }
    if (kit.focus) kit.focus();
  });
  if (full) { strip.insertBefore(ask, strip.firstChild); strip.classList.add('is-empty'); }
  root.appendChild(shell);

  const offs = [];
  const railBtns = {};
  // A rail button is the key itself: it skips the one-switch scanner (older kits have no pressDirect).
  const press = (key, ms) => (kit.keys.pressDirect ? kit.keys.pressDirect(key, ms) : kit.keys.press(key, ms));
  const railItems = [];
  const ORDER = ['left', 'up', 'down', 'right', 'space', 'click', 'w', 'a', 's', 'd', 'f', 'g'];   // a Makey Makey board, left to right
  const leanVerb = (l) => String(l || '').replace(/[◀▶▲▼]/g, '').replace(/^\s*—\s*$/, '').trim();
  const railList = (opts.rail || []).slice();
  if (lean) railList.sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
  for (const t of railList) {
    const b = h(doc, 'button', 's25-tool');
    b.type = 'button';
    const col = t.color || CLIP.banana;
    b.style.setProperty('--c', col);
    if (contrast(col, INK) >= 4.5) b.classList.add('is-ink');      // ink words on light clip colors (AA); white only on red
    const glyph = lean ? (KEYCAP[t.key] || t.key) : (t.glyph || KEYCAP[t.key] || t.key);
    b.append(h(doc, 'span', 's25-tool__glyph' + (String(glyph).length > 2 ? ' is-word' : ''), glyph), h(doc, 'span', 's25-tool__label', lean ? leanVerb(t.label) : (t.label || '')));
    b.setAttribute('aria-label', `${t.label || ''} (${KEYCAP[t.key] || t.key})`);
    if (t.hold) {
      // Hold buttons: the key stays down while the pointer does (a mouse/touch stand-in for holding a pad).
      const downs = new Set();
      const end = (evt) => { if (downs.delete(evt.pointerId) && !downs.size) kit.keys.release(t.key); };
      b.addEventListener('pointerdown', (evt) => {
        if (evt.pointerType === 'mouse' && evt.button !== 0) return;
        evt.preventDefault();
        try { b.setPointerCapture(evt.pointerId); } catch (_) { /* older browsers */ }
        downs.add(evt.pointerId);
        press(t.key, Infinity);
      });
      b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); b.addEventListener('lostpointercapture', end);
      b.addEventListener('click', (evt) => { if (evt.detail === 0) press(t.key, 90); kit.focus && kit.focus(); });
    } else b.addEventListener('click', () => { press(t.key, 90); kit.focus && kit.focus(); });
    rail.appendChild(b);
    railBtns[t.key] = b;
    railItems.push({ key: t.key, el: b, hold: !!t.hold });
  }
  // Lean: F HINT is a key in the bar (after a small gap), not a keycap on the top strip. Full lean shows it only while a
  // hint exists (S.hintKey); the automatic shell shows it whenever the game had an F transport key.
  let hintBtn = null;
  if (lean && (opts.transport || []).some((t) => t.key === 'f')) {
    hintBtn = h(doc, 'button', 's25-tool s25-tool--hint is-ink');
    hintBtn.type = 'button';
    hintBtn.style.setProperty('--c', '#ffffff');
    hintBtn.append(h(doc, 'span', 's25-tool__glyph', 'F'), h(doc, 'span', 's25-tool__label', 'HINT'));
    hintBtn.setAttribute('aria-label', 'HINT (F)');
    hintBtn.addEventListener('click', () => { press('f', 90); kit.focus && kit.focus(); });
    hintBtn.hidden = full;
    rail.appendChild(hintBtn);
    railBtns.f = hintBtn;
    if (!railList.length) rail.style.display = '';
  }
  // Text arrows ('→') in a keycap, an instruction key cap or a lean key-bar cap become the vector arrow, also the ones
  // a game writes later with S.keycap(). The classic side rail keeps its outlined glyphs (white on a clip color).
  const KEY_SEL = '.s25-key,.s25-kc' + (lean ? ',.s25-tool__glyph' : '');
  function upgradeKeys(rootEl) {
    const list = rootEl.matches && rootEl.matches(KEY_SEL) ? [rootEl] : [];
    if (rootEl.querySelectorAll) list.push(...rootEl.querySelectorAll(KEY_SEL));
    for (const el of list) {
      if (el.firstElementChild) continue;
      const dir = GLYPH_DIR[el.textContent.trim()];
      if (dir) { el.innerHTML = arrowSvg(dir); el.classList.add('is-icon'); }
    }
  }
  upgradeKeys(shell);
  if (typeof win.MutationObserver === 'function') {
    const mo = new win.MutationObserver((recs) => {
      for (const r of recs) {
        const n = r.type === 'characterData' ? r.target.parentElement : r.target;
        if (n && n.nodeType === 1) { upgradeKeys(n); if (n.closest) { const k = n.closest(KEY_SEL); if (k && k !== n) upgradeKeys(k); } }
      }
    });
    mo.observe(shell, { childList: true, subtree: true, characterData: true });
    offs.push(() => mo.disconnect());
  }
  // ── easier controls (all optional on the kit side, so an older kit still works) ──
  const holdList = railItems.filter((it) => it.hold).map((it) => it.key);
  if (holdList.length && kit.keys.holds) offs.push(kit.keys.holds(holdList));
  if (kit.keys.blockLatch) offs.push(kit.keys.blockLatch(() => !!cardOpen));       // SPACE on a card just closes it
  if (kit.keys.onLatch) offs.push(kit.keys.onLatch((key, on) => { const b = railBtns[key]; if (b) b.classList.toggle('is-latched', !!on); }));
  if (kit.scan && railItems.length) {
    offs.push(kit.scan.use({
      items() {
        let only = typeof opts.scanKeys === 'function' ? opts.scanKeys() : opts.scanKeys;
        if (!Array.isArray(only) || !only.length) only = null;
        return railItems.filter((it) => !only || only.includes(it.key));
      },
      active: () => alive && !cardOpen,
    }));
  }
  if (kit.onSettings) {
    offs.push(kit.onSettings(() => {
      reducedMotion = !!kit.reducedMotion;
      if (reducedMotion) shell.dataset.motion = 'reduced'; else delete shell.dataset.motion;
    }));
  }
  const tkeys = {};
  for (const t of lean ? [] : opts.transport || []) {
    const k = h(doc, 'div', 's25-tkey');
    k.append(h(doc, 'span', 's25-key', KEYCAP[t.key] || t.key), t.label || '');
    transport.appendChild(k);
    tkeys[t.key] = k;
  }
  const counts = {};
  for (const c of opts.hud || []) {
    const box = h(doc, 'div', 's25-count');
    const v = h(doc, 'span', 's25-count__v', c.value == null ? '' : String(c.value));
    box.append(h(doc, 'span', 's25-count__l', c.label || ''), v);
    if (c.hidden || c.value == null) box.hidden = true;
    hudEl.appendChild(box);
    counts[c.id] = { box, v, label: c.label || '' };
  }
  let lastDownT = -99;            // game time of the last key press (S.settled)
  // Pad press juice (docs/design/09 §4): a rail key going down plays its note of the world tune (kit.audio.press: the
  // pathway's focus bed sets the key) and its tool button squashes 108% × 86%, springs back, and its ring flashes lime.
  // Not while a card is up (SPACE closes the card; the card has its own sound). opts.pressSound: false (off), or a
  // list of the keys that sound; S.pressSound(on | keys) changes it while the game runs.
  let pressKeys = opts.pressSound === false ? [] : Array.isArray(opts.pressSound) ? opts.pressSound.slice() : null;
  let lastAnyT = -99;             // game time of the last press of ANY key, F and G too (the finish nudge)
  offs.push(kit.keys.any((name, type) => {
    if (type === 'down') { lastAnyT = gameT; nudgeStep(true); }
    if (type === 'down' && name !== 'g' && name !== 'f') lastDownT = gameT;
    const b = railBtns[name];
    if (b) b.classList.toggle('is-lit', type === 'down');
    if (b && type === 'down' && !cardOpen) {
      if (kit.audio && name !== 'f' && (!pressKeys || pressKeys.includes(name))) kit.audio.press(name);
      b.classList.remove('is-squash'); void b.offsetWidth; b.classList.add('is-squash');
      win.setTimeout(() => b.classList.remove('is-squash'), 260);
    }
    if (type === 'down' && tkeys[name]) flashT(name);
  }));
  // The finish nudge (S.rail.nudge): a step finished by a key the line never names (shape the wave → SEND, stamp the
  // planks → GO). Once the game says something is ready to commit and the player has pressed nothing for NUDGE_S
  // (× timeScale), that one key's button breathes softly (reduced motion: a still glow) until any key goes down.
  // It never points at an answer: games only ask it for the commit key, and only from "something is built", never from
  // "the built thing is right". Not while a card is up, the key is off/hidden, any key glows (a guided step already
  // points), or scanning walks the rail.
  const NUDGE_S = 3.5;
  const nudges = new Map();       // key → ready()
  function nudgeStep(pressed) {
    let guided = false;           // a guided glow already points somewhere: one pointer at a time
    for (const k in railBtns) if (railBtns[k].classList.contains('is-glow') || railBtns[k].classList.contains('is-right')) guided = true;
    for (const [key, ready] of nudges) {
      const b = railBtns[key]; if (!b) continue;
      let on = false;
      if (!pressed && !cardOpen && !(kit.cards && kit.cards.open) && !(kit.scan && kit.scan.on) && !b.hidden
        && !b.classList.contains('is-off') && !guided && gameT - lastAnyT >= NUDGE_S * tScale()) {
        try { on = !!ready(); } catch (_) { on = false; }
      }
      if (b.classList.contains('is-nudge') !== on) b.classList.toggle('is-nudge', on);
    }
  }
  function nudge(key, ready) {
    if (!ready) { const b = railBtns[key]; if (b) b.classList.remove('is-nudge'); nudges.delete(key); return () => {}; }
    nudges.set(key, ready);
    return () => { if (nudges.get(key) === ready) nudge(key, null); };
  }
  function flashT(key) {
    const k = tkeys[key]; if (!k) return;
    k.classList.remove('is-flash'); void k.offsetWidth; k.classList.add('is-flash');
    win.setTimeout(() => k.classList.remove('is-flash'), 250);
  }

  // ── three.js ──
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier === 'high', alpha: false, powerPreference: tier === 'low' ? 'low-power' : 'default' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const maxPR = () => (tier === 'low' ? 1 : 1.5);
  renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, maxPR()));
  const scene = new THREE.Scene();
  const camO = Object.assign({ fov: 24, tilt: 26, target: [0, 4, 0], fit: [28, 14], sway: 0.35 }, opts.camera || {});
  const camera = new THREE.PerspectiveCamera(camO.fov, 16 / 9, 0.5, 400);
  const camTarget = new THREE.Vector3(...camO.target);
  let camDist = 40;

  const sky = opts.sky || CLIP.sky;
  {
    // a day sky gets the world's warm sun-glow where the light comes from (upper left); a dark sky stays as it is
    const glow = gfxOn && lum(sky[0]) > 0.25;
    const c = doc.createElement('canvas'); c.width = glow ? 256 : 4; c.height = 256;
    const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, sky[0]); gr.addColorStop(0.75, sky[1]); gr.addColorStop(1, sky[2] || sky[1]);
    g.fillStyle = gr; g.fillRect(0, 0, c.width, 256);
    if (glow) {
      const sg = g.createRadialGradient(51, 15, 0, 51, 15, 154); for (const [k, col] of RECIPE.sunGlow) sg.addColorStop(k, col);
      g.fillStyle = sg; g.fillRect(0, 0, 256, 256);
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    scene.background = tex;
  }
  // White lights that add up to ~1 (docs/design/08 §5): a lit top face shows its hex, like the world.
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffe3e8, 1.85);
  const sun = new THREE.DirectionalLight(0xffffff, 1.55);
  sun.position.set(-10, 20, gfxOn ? 5 : 8);      // one sun direction everywhere: the world's (world/kit.js)
  scene.add(hemi, sun, sun.target);
  // HIGH: ONE soft, violet-tinted sun shadow over the play area, so every prop sits on the board (the world's MEDIUM
  // recipe). The box is fitted to the camera's `fit`; LOW has no shadow map (contact blobs only).
  if (soft()) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;      // PCF honors shadow.radius
    const E = Math.max(15, Math.min(30, Math.max(camO.fit[0], camO.fit[1] * 1.6) / 2 + 4));
    sun.castShadow = true; sun.shadow.mapSize.set(E > 21 ? 2048 : 1024, E > 21 ? 2048 : 1024);
    sun.shadow.intensity = RECIPE.shadowStrength; sun.shadow.radius = 2.6; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.06;
    const sc = sun.shadow.camera; sc.left = -E; sc.right = E; sc.top = E; sc.bottom = -E; sc.near = -40; sc.far = 110;
    sun.target.position.set(camO.target[0], 0, camO.target[2]);
  }

  // Toon ramp: the world's three steps with soft shoulders and a cool violet shade step (?gfx=0: three hard grays).
  const rb = rampBytes(gfxOn);
  const ramp = new THREE.DataTexture(rb.data, rb.width, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = rb.linear ? THREE.LinearFilter : THREE.NearestFilter; ramp.generateMipmaps = false; ramp.needsUpdate = true;

  const owned = new Set();           // every geometry/material/texture we make, for destroy()
  const own = (x) => { owned.add(x); return x; };
  own(ramp); own(scene.background);
  // The soft-toy shader (HIGH): one set of uniforms for every toon material of this stage. `flat` = lying mats and the
  // ground: they take the tinted shadow but no sheen, so a printed mat keeps its exact colors.
  const toyU = {
    uToyShade: { value: new THREE.Color(...RECIPE.shadowTint) },
    uToyRim: { value: new THREE.Color(...RECIPE.rim).multiplyScalar(RECIPE.rimStrength) },
    uToySpec: { value: RECIPE.spec },
    uToySun: { value: sun.intensity },
  };
  const toyFlatU = { ...toyU, uToyRim: { value: new THREE.Color(0, 0, 0) }, uToySpec: { value: 0 } };
  const toyDone = new WeakSet();
  function softToy(m, flat = false) {
    if (!m || !m.isMeshToonMaterial || toyDone.has(m)) return m;
    toyDone.add(m);
    if (!soft() || Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) return m;
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, flat ? toyFlatU : toyU); patchToon(sh); };
    m.customProgramCacheKey = () => 's25toy1';
    return m;
  }
  const matCache = new Map();
  function mat(color = '#ffffff', o = {}) {
    const key = `${color}|${o.emissive || ''}|${o.basic ? 1 : 0}|${o.transparent ? 1 : 0}|${o.opacity == null ? 1 : o.opacity}|${o.side || 0}`;
    let m = matCache.get(key);
    if (m) return m;
    const common = { color: new THREE.Color(color), transparent: !!o.transparent, opacity: o.opacity == null ? 1 : o.opacity, side: o.side || THREE.FrontSide };
    m = o.basic ? new THREE.MeshBasicMaterial(common) : softToy(new THREE.MeshToonMaterial({ ...common, gradientMap: ramp, emissive: new THREE.Color(o.emissive || '#000000') }));
    if (o.transparent) m.depthWrite = false;
    matCache.set(key, own(m));
    return m;
  }
  const geoCache = new Map();
  function cacheGeo(key, make) { let g = geoCache.get(key); if (!g) { g = own(make()); geoCache.set(key, g); } return g; }
  const geo = {
    box: (w, hh, d, r = 0) => cacheGeo(`b${w}|${hh}|${d}|${r}`, () => (r > 0 ? roundedBoxGeometry(w, hh, d, r) : new THREE.BoxGeometry(w, hh, d))),
    sphere: (r, seg = 12) => cacheGeo(`s${r}|${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7)))),
    cyl: (rt, rb, hh, seg = 16) => cacheGeo(`c${rt}|${rb}|${hh}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, hh, seg)),
    cone: (r, hh, seg = 8) => cacheGeo(`k${r}|${hh}|${seg}`, () => new THREE.ConeGeometry(r, hh, seg)),
    plane: (w, hh) => cacheGeo(`p${w}|${hh}`, () => new THREE.PlaneGeometry(w, hh)),
  };
  function place(obj, o) {
    if (o.at) obj.position.set(o.at[0] || 0, o.at[1] || 0, o.at[2] || 0);
    (o.parent || scene).add(obj);
    return obj;
  }
  const box = (w, hh, d, o = {}) => place(new THREE.Mesh(geo.box(w, hh, d, o.r || 0), o.mat || mat(o.color)), o);
  // Round things with no `seg` of their own are smoother on HIGH (clean silhouettes, no faceted toon bands).
  const SEG = soft() ? { cyl: 24, sphere: 20, cone: 14 } : { cyl: 16, sphere: 12, cone: 8 };
  const cyl = (rt, rb, hh, o = {}) => place(new THREE.Mesh(geo.cyl(rt, rb, hh, o.seg || SEG.cyl), o.mat || mat(o.color)), o);
  const sphere = (r, o = {}) => { const m = place(new THREE.Mesh(geo.sphere(r, o.seg || SEG.sphere), o.mat || mat(o.color)), o); if (o.sy) m.scale.y = o.sy; return m; };
  const cone = (r, hh, o = {}) => place(new THREE.Mesh(geo.cone(r, hh, o.seg || SEG.cone), o.mat || mat(o.color)), o);
  const group = (o = {}) => place(new THREE.Group(), o);

  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  function instanced(g, m, max, o = {}) {
    const mesh = new THREE.InstancedMesh(g, m, max);
    mesh.frustumCulled = false;
    if (o.colors) { mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); }
    mesh.count = 0;
    (o.parent || scene).add(mesh);
    return {
      mesh,
      set(i, x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, color, rx = 0, rz = 0) {
        _p.set(x, y, z); _s.set(sx, sy, sz); _e.set(rx, ry, rz); _q.setFromEuler(_e);
        _m4.compose(_p, _q, _s); mesh.setMatrixAt(i, _m4);
        if (color != null && mesh.instanceColor) { _c.set(color); mesh.setColorAt(i, _c); }
      },
      count(n) { mesh.count = Math.min(max, n); },
      commit() { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; },
    };
  }

  // ── soft contact shadows ──
  const blobTex = (() => {
    const c = doc.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    const ink = gfxOn ? RECIPE.contact.join(',') : '31,26,46';      // the world's contact-shadow violet, not gray
    gr.addColorStop(0, `rgba(${ink},${gfxOn ? 0.5 : 0.42})`); gr.addColorStop(0.55, `rgba(${ink},.2)`); gr.addColorStop(1, `rgba(${ink},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return own(new THREE.CanvasTexture(c));
  })();
  const blobMat = own(new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  const blobGeo = own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const followers = [];
  function blob(obj, o = {}) {
    const m = new THREE.Mesh(blobGeo, o.opacity != null ? own(new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: o.opacity })) : blobMat);
    m.renderOrder = -1;
    const r = o.r || 1;
    scene.add(m);
    followers.push({ m, obj, r, y: o.y || 0.02 });
    return m;
  }
  function blobs(max) {
    const ins = instanced(blobGeo, blobMat, max);
    ins.mesh.renderOrder = -1;
    return { set(i, x, z, r, y = 0.03) { ins.set(i, x, y, z, r * 2, 1, r * 2); }, count: ins.count, commit: ins.commit, mesh: ins.mesh };
  }

  // ── merged props and glow points (ported from the Makey Holiday World kit, festive.js) ──
  /** Many parts → ONE vertex-colored toon mesh (one draw call): S.merged([{ g: a FRESH geometry (it is consumed),
   *  at: [x,y,z], rot: [x,y,z], s: n | [x,y,z], color }], { at, parent }). Same ramp and soft-toy shader as S.mat(). */
  let vcMat = null;
  function merged(parts, o = {}) {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const chunks = []; let total = 0;
    for (const pt of parts) {
      const g = pt.g.index ? pt.g.toNonIndexed() : pt.g.clone();
      p.set(...(pt.at || [0, 0, 0])); e.set(...(pt.rot || [0, 0, 0])); q.setFromEuler(e);
      if (Array.isArray(pt.s)) sc.set(pt.s[0], pt.s[1], pt.s[2]); else sc.setScalar(pt.s == null ? 1 : pt.s);
      m4.compose(p, q, sc); g.applyMatrix4(m4);
      if (!g.attributes.normal) g.computeVertexNormals();
      const n = g.attributes.position.count;
      let col;
      if (pt.color == null && g.attributes.color) col = g.attributes.color.array;
      else { col = new Float32Array(n * 3); c.set(pt.color || '#ffffff'); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } }
      chunks.push({ pos: g.attributes.position.array, nor: g.attributes.normal.array, col, n }); total += n;
      g.dispose(); pt.g.dispose();
    }
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let k = 0;
    for (const ch of chunks) { pos.set(ch.pos, k * 3); nor.set(ch.nor, k * 3); col.set(ch.col, k * 3); k += ch.n; }
    const out = own(new THREE.BufferGeometry());
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.computeBoundingSphere();
    if (!vcMat) vcMat = own(softToy(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp })));
    return place(new THREE.Mesh(out, o.mat || vcMat), o);
  }
  /** Soft glowing dots in ONE draw call (additive points): bulbs, windows, stars. S.glowPoints(max, { size, opacity,
   *  parent }) → { obj, set(i, x,y,z, color, k = 1), dim(i, k), count(n), commit() }; k = brightness 0..1. */
  let glowTex = null;
  function glowPoints(max, o = {}) {
    if (!glowTex) {
      const c = doc.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.85)'); gr.addColorStop(0.45, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      glowTex = own(new THREE.CanvasTexture(c));
    }
    const g = own(new THREE.BufferGeometry());
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), base = new Float32Array(max * 3);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // size is a world-space diameter: PointsMaterial wants it divided by tan(fov / 2)
    const mt = own(new THREE.PointsMaterial({ size: (o.size || 1.4) / Math.tan((camera.fov * Math.PI) / 360), map: glowTex, vertexColors: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, opacity: o.opacity == null ? 1 : o.opacity }));
    const pts = new THREE.Points(g, mt); pts.frustumCulled = false; pts.renderOrder = 2;
    (o.parent || scene).add(pts); g.setDrawRange(0, 0);
    const api = {
      obj: pts, max,
      set(i, x, y, z, color = '#ffffff', k = 1) { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; _c.set(color); base[i * 3] = _c.r; base[i * 3 + 1] = _c.g; base[i * 3 + 2] = _c.b; api.dim(i, k); },
      dim(i, k) { col[i * 3] = base[i * 3] * k; col[i * 3 + 1] = base[i * 3 + 1] * k; col[i * 3 + 2] = base[i * 3 + 2] * k; },
      count(n) { g.setDrawRange(0, Math.min(max, n)); },
      commit() { g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; },
    };
    return api;
  }

  // ── flat textured planes (mats, signs) ──
  function mat2d(w, hh, draw, o = {}) {
    const px = o.px || 64;
    const c = doc.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(hh * px);
    draw(c.getContext('2d'), c.width, c.height);
    const tex = own(new THREE.CanvasTexture(c)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(w, hh)), own(softToy(new THREE.MeshToonMaterial({ map: tex, gradientMap: ramp, transparent: !!o.transparent }), true)));
    if (!o.upright) m.rotation.x = -Math.PI / 2;
    return place(m, o);
  }

  // ── billboard sprites with squash & stretch ──
  const sprites = [];
  function sprite(o = {}) {
    const W = o.w || 256, H = o.h2 || o.w || 256;
    const texFor = new Map();
    const paint = (mood) => {
      let t = texFor.get(mood);
      if (t) return t;
      const c = doc.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      if (o.cast) { if (drawCast(g, o.cast, W / 2, H / 2, Math.min(W, H) * 0.98, mood) === false) { g.fillStyle = CLIP.gray; g.beginPath(); g.arc(W / 2, H / 2, W * 0.4, 0, 7); g.fill(); } }
      else if (o.draw) o.draw(g, W, H, mood);
      t = own(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace;
      texFor.set(mood, t);
      return t;
    };
    const m = own(new THREE.SpriteMaterial({ map: paint(o.mood || 'happy'), transparent: true, depthWrite: true, alphaTest: 0.08 }));
    const spr = new THREE.Sprite(m);
    spr.center.set(0.5, o.pivot == null ? 0 : o.pivot);
    const height = o.height || o.h || 3;
    const base = { x: height * (W / H), y: height };
    spr.scale.set(base.x, base.y, 1);
    place(spr, o);
    const rec = {
      obj: spr, base, sq: 0, sv: 0, hopY: 0, look: 0, bob: o.bob == null ? 0.06 : o.bob, t: Math.random() * 6, y0: spr.position.y, mood: o.mood || 'happy',
      setMood(mood) { if (mood && mood !== rec.mood) { rec.mood = mood; m.map = paint(mood); m.needsUpdate = true; } return rec; },
      /** amount > 0 squashes (wide + short), < 0 stretches; it springs back. */
      squash(amount = 0.25) { rec.sv += (reducedMotion ? 0.3 : 1) * amount * 14; return rec; },
      hop(hgt = 0.6, ms = 380) {
        if (reducedMotion) { rec.squash(0.12); return rec; }
        rec.squash(-0.2);
        const st = { k: 0 };
        kit.tween(st, { k: 1 }, ms, 'linear');
        rec.hopping = st; rec.hopH = hgt;
        return rec;
      },
      setBase(y) { rec.y0 = y; spr.position.y = y; return rec; },
      paint,
    };
    sprites.push(rec);
    return rec;
  }
  function stepSprites(dt) {
    for (const r of sprites) {
      // damped spring for squash & stretch
      r.sv += (-90 * r.sq - 9 * r.sv) * dt; r.sq += r.sv * dt;
      const q = Math.max(-0.45, Math.min(0.45, r.sq));
      r.t += dt;
      let y = r.y0 + (reducedMotion ? 0 : Math.sin(r.t * 2.2) * r.bob);
      if (r.hopping) {
        const k = r.hopping.k; y += Math.sin(Math.PI * k) * r.hopH;
        if (k >= 1) { r.hopping = null; r.squash(0.22); }
      }
      r.obj.position.y = y;
      r.obj.scale.set(r.base.x * (1 + q * 0.6), r.base.y * (1 - q), 1);
    }
  }

  // ── particles ──
  const MAXP = tier === 'low' ? 80 : 160;
  const pGeo = own(new THREE.BoxGeometry(0.22, 0.22, 0.06));
  const pMat = own(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const pIns = instanced(pGeo, pMat, MAXP, { colors: true });
  const parts = [];
  const CANDY = [CLIP.banana, CLIP.red, CLIP.orange, CLIP.lime, CLIP.green, CLIP.white, CLIP.bananaHi, CLIP.redHi];   // confetti = the clip colors
  function burst(pos, o = {}) {
    const p = pos.isVector3 ? pos : new THREE.Vector3(...pos);
    let n = Math.round((o.count || 24) * (tier === 'low' ? 0.5 : 1));
    const cols = o.colors || CANDY;
    const sp = (o.speed || 6) * (reducedMotion ? 0.25 : 1);
    while (n-- > 0) {
      if (parts.length >= MAXP) parts.shift();
      const a = Math.random() * Math.PI * 2, r = Math.random();
      parts.push({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * sp * r, vy: (o.up || 5) * (0.5 + Math.random()) * (reducedMotion ? 0.3 : 1), vz: Math.sin(a) * sp * r * 0.6 + 1,
        rx: Math.random() * 6, ry: Math.random() * 6, vr: (Math.random() - 0.5) * 16, life: 0, max: (o.life || 0.9) * (0.7 + Math.random() * 0.6),
        s: (o.size || 1) * (0.6 + Math.random() * 0.8), col: cols[(Math.random() * cols.length) | 0] });
    }
  }
  function stepParts(dt) {
    let n = 0;
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i];
      q.life += dt;
      if (q.life >= q.max) { parts.splice(i, 1); continue; }
      q.vy -= 16 * dt; q.vx *= 1 - 1.5 * dt; q.vz *= 1 - 1.5 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.y < 0.05) { q.y = 0.05; q.vy *= -0.35; }
      q.rx += q.vr * dt; q.ry += q.vr * 0.7 * dt;
    }
    for (const q of parts) {
      const k = 1 - Math.max(0, (q.life / q.max - 0.7) / 0.3);
      pIns.set(n++, q.x, q.y, q.z, q.s * k, q.s * k, q.s * k, q.ry, q.col, q.rx);
    }
    pIns.count(n);
    if (n || pIns._was) pIns.commit();
    pIns._was = n;
  }

  // ── backdrop: parallax layers ──
  const clouds = [];
  let cloudIns = null;
  function backdrop(o = {}) {
    // The ground is the district board's tint as a calm play mat (docs/design/13): no printed pattern, a soft glow
    // in the middle. A game's own ground color still wins. (?gfx=0: the old graph paper / planks / circuit traces.)
    const ground = new THREE.Mesh(own(new THREE.CircleGeometry(90, 40).rotateX(-Math.PI / 2)),
      opts.ground ? mat(opts.ground) : own(softToy(new THREE.MeshToonMaterial({ map: groundTexture(), gradientMap: ramp }), true)));
    scene.add(ground);
    // far hills (one instanced draw), a breath of haze mixed into their color (no fog pass)
    const hills = o.hills || [CLIP.limeHi, '#9be8bb', '#cdf5dc', CLIP.greenHi];
    const haze = new THREE.Color(lum(sky[0]) > 0.25 ? RECIPE.haze.color : sky[1]);
    const hIns = instanced(geo.sphere(1, soft() ? 24 : 10), mat('#ffffff'), 12, { colors: true });
    hIns.mesh.userData.noShadow = true;
    for (let i = 0; i < 12; i++) {
      const x = -70 + i * 13 + (i % 2) * 4, s = 9 + ((i * 7) % 5) * 2.2;
      hIns.set(i, x, -s * 0.35, -48 - (i % 3) * 6, s * 1.5, s * 0.55, s * 0.6, 0, gfxOn ? _c.set(hills[i % hills.length]).lerp(haze, 0.16 + (i % 3) * 0.07).clone() : hills[i % hills.length]);
    }
    hIns.count(12); hIns.commit();
    // trees: the world's lollipop tree (a round crown with two lighter puffs). Two instanced draws + one for the
    // contact blobs. With no list from the game there are 4, not 8 (show less).
    if (o.trees !== false) {
      const all = [[-19, -10], [-23, -16], [20, -12], [25, -18], [-29, -6], [30, -6], [-14, -20], [15, -22]];
      const spots = o.trees || (gfxOn ? all.slice(0, 4) : all);
      if (!gfxOn) {
        const trunk = instanced(geo.cyl(0.25, 0.32, 1.6, 6), mat(CLIP.trunk), spots.length);
        const crown = instanced(geo.cone(1.5, 3.4, 7), mat('#ffffff'), spots.length, { colors: true });
        spots.forEach(([x, z], i) => {
          const s = 0.9 + ((i * 37) % 7) / 10;
          trunk.set(i, x, 0.8 * s, z, s); crown.set(i, x, (1.6 + 1.6) * s, z, s, s, s, i * 0.7, [CLIP.green, CLIP.lime, CLIP.greenHi][i % 3]);
        });
        trunk.count(spots.length); crown.count(spots.length); trunk.commit(); crown.commit();
      } else {
        const hi = soft();
        const trunk = instanced(geo.cyl(0.24, 0.32, 2, hi ? 12 : 7), mat(CLIP.trunk), spots.length);
        const crown = instanced(geo.sphere(1, hi ? 18 : 9), mat('#ffffff'), spots.length * 3, { colors: true });
        const feet = blobs(spots.length);
        spots.forEach(([x, z], i) => {
          const s = 0.9 + ((i * 37) % 7) / 10, top = i % 2 ? CLIP.limeHi : CLIP.lime;
          trunk.set(i, x, 1 * s, z, s);
          crown.set(i * 3, x, 3.1 * s, z, 1.55 * s, 1.45 * s, 1.55 * s, 0, CLIP.green);
          crown.set(i * 3 + 1, x + 0.85 * s, 4.15 * s, z + 0.35 * s, 1.0 * s, 0.95 * s, 1.0 * s, 0, top);
          crown.set(i * 3 + 2, x - 0.9 * s, 3.8 * s, z + 0.45 * s, 0.8 * s, 0.76 * s, 0.8 * s, 0, top);
          feet.set(i, x, z, 1.5 * s);
        });
        trunk.count(spots.length); crown.count(spots.length * 3); feet.count(spots.length); trunk.commit(); crown.commit(); feet.commit();
      }
    }
    // quarter-pipe ramps (a skate-park mid layer): extruded curve profiles
    for (const r of (o.ramps || [])) {
      const s = new THREE.Shape();
      const H = r.h || 3, D = r.d || 3.2;
      s.moveTo(0, 0); s.lineTo(D, 0); s.lineTo(D, H);
      s.quadraticCurveTo(D * 0.1, H * 0.9, 0, 0);
      const g = own(new THREE.ExtrudeGeometry(s, { depth: r.w || 6, bevelEnabled: false, curveSegments: 6 }));
      g.translate(0, 0, -(r.w || 6) / 2);
      const m = new THREE.Mesh(g, mat(r.color || CLIP.orange));
      m.position.set(r.x, 0, r.z);
      m.rotation.y = r.ry || 0;
      scene.add(m);
      const lip = new THREE.Mesh(geo.cyl(0.14, 0.14, r.w || 6, 8), mat('#ffffff'));
      lip.rotation.x = Math.PI / 2; lip.position.set(D, H, 0); m.add(lip);
    }
    // clouds: puffs in one instanced draw, drifting
    const nC = gfxOn ? Math.min(3, o.clouds == null ? 3 : o.clouds) : (o.clouds == null ? 5 : o.clouds);      // show less: at most 3
    if (nC) {
      cloudIns = instanced(geo.sphere(1, soft() ? 16 : 9), mat('#ffffff'), nC * 3);
      cloudIns.mesh.userData.noShadow = true;
      for (let i = 0; i < nC; i++) clouds.push({ x: -40 + i * 19, y: 15 + (i % 3) * 2.5, z: -36 - (i % 2) * 6, s: 1.6 + (i % 3) * 0.5, v: 0.5 + (i % 3) * 0.25 });
      cloudIns.count(nC * 3);
    }
    return ground;
  }
  function groundTexture() {
    if (gfxOn) {
      // one calm mat over the whole disc: the district tint, a soft glow where the play happens (the disc's middle)
      const c = doc.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = district.tint; g.fillRect(0, 0, 256, 256);
      const gl = g.createRadialGradient(128, 128, 4, 128, 128, 62); gl.addColorStop(0, 'rgba(255,255,255,.42)'); gl.addColorStop(0.5, 'rgba(255,255,255,.2)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gl; g.fillRect(0, 0, 256, 256);
      const tex = own(new THREE.CanvasTexture(c)); tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }
    const c = doc.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = district.tint; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = district.trace; g.fillStyle = district.trace; g.lineCap = 'round';
    if (district.kind === 'planks') {            // a banana pier: boards with seams and nail heads
      g.lineWidth = 5; for (let y = 0; y <= 128; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
      g.lineWidth = 4; [[40, 0], [100, 32], [20, 64], [84, 96]].forEach(([x, y]) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); });
      [[10, 16], [70, 48], [50, 80], [114, 112]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); });
    } else if (district.kind === 'circuit') {    // a circuit lawn: traces with via dots
      g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, 32); g.lineTo(48, 32); g.lineTo(80, 64); g.lineTo(128, 64); g.moveTo(32, 128); g.lineTo(32, 96); g.lineTo(64, 96); g.lineTo(96, 128); g.stroke();
      [[48, 32], [80, 64], [32, 96], [64, 96]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.fillStyle = district.tint; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); g.fillStyle = district.trace; });
    } else {                                     // graph paper (math, and the Lot's traces)
      g.lineWidth = 2; for (let k = 0; k <= 128; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 128); g.moveTo(0, k); g.lineTo(128, k); g.stroke(); }
      g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(128, 0); g.moveTo(0, 0); g.lineTo(0, 128); g.stroke();
    }
    const tex = own(new THREE.CanvasTexture(c)); tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(36, 36); tex.anisotropy = 4;
    return tex;
  }
  function stepClouds(dt) {
    if (!cloudIns) return;
    clouds.forEach((c, i) => {
      c.x += c.v * dt * (reducedMotion ? 0.3 : 1);
      if (c.x > 55) c.x = -55;
      cloudIns.set(i * 3, c.x, c.y, c.z, c.s * 1.6, c.s, c.s);
      cloudIns.set(i * 3 + 1, c.x + c.s * 1.5, c.y - 0.3, c.z, c.s * 1.2, c.s * 0.8, c.s);
      cloudIns.set(i * 3 + 2, c.x - c.s * 1.4, c.y - 0.4, c.z, c.s, c.s * 0.7, c.s);
    });
    cloudIns.commit();
  }

  // ── DOM pins ──
  const pins = [];
  const _v = new THREE.Vector3();
  let vw = 1, vh = 1;
  function project(target, out = { x: 0, y: 0, behind: false }) {
    if (typeof target === 'function') _v.copy(target());
    else if (Array.isArray(target)) _v.set(target[0], target[1], target[2]);
    else if (target && target.isObject3D) target.getWorldPosition(_v);
    else if (target && target.isVector3) _v.copy(target);
    else _v.set(0, 0, 0);
    _v.project(camera);
    out.x = (_v.x * 0.5 + 0.5) * vw; out.y = (-_v.y * 0.5 + 0.5) * vh; out.behind = _v.z > 1;
    return out;
  }
  const ANCHOR = { center: '-50%,-50%', top: '-50%,0', bottom: '-50%,-100%', left: '0,-50%', right: '-100%,-50%', 'bottom-right': '-100%,-100%', 'bottom-left': '0,-100%' };
  function pin(content, target, o = {}) {
    const el = h(doc, 'div', 's25-pin');
    const inner = content && content.nodeType === 1 ? content : h(doc, 'div', o.cls || 's25-pill');
    if (!(content && content.nodeType === 1)) { if (o.html) inner.innerHTML = content; else inner.textContent = content == null ? '' : String(content); }
    el.appendChild(inner);
    pinsEl.appendChild(el);
    const rec = { el, inner, target, o, last: '', shown: true, pt: { x: 0, y: 0 },
      set(v, html) { if (html || o.html) inner.innerHTML = v; else inner.textContent = v == null ? '' : String(v); return rec; },
      show(on = true) { rec.shown = !!on; el.style.display = on ? '' : 'none'; return rec; },
      remove() { el.remove(); const i = pins.indexOf(rec); if (i >= 0) pins.splice(i, 1); },
      retarget(t) { rec.target = t; return rec; },
    };
    pins.push(rec);
    placePin(rec);
    return rec;
  }
  function placePin(r) {
    if (!r.shown) return;
    const p = project(r.target, r.pt);
    const off = r.o.offset || [0, 0];
    const tr = `translate(${Math.round(p.x + off[0])}px,${Math.round(p.y + off[1])}px) translate(${ANCHOR[r.o.anchor || 'center']})`;
    if (tr !== r.last) { r.el.style.transform = tr; r.last = tr; }
    r.el.style.visibility = p.behind ? 'hidden' : '';
  }

  function shout(text, pos, o = {}) {
    const el = h(doc, 'div', 's25-shout', text);
    if (o.color) el.style.setProperty('--col', o.color);
    if (o.size) el.style.setProperty('--sz', o.size + 'px');
    const p = pos ? project(pos) : { x: vw / 2, y: vh * 0.4 };
    el.style.left = Math.round(Math.max(120, Math.min(vw - 120, p.x))) + 'px';
    el.style.top = Math.round(Math.max(50, p.y)) + 'px';
    fxEl.appendChild(el);
    win.setTimeout(() => el.remove(), 1050 / Math.max(0.5, kit.speed || 1));
    return el;
  }

  // ── juice: bump + hit-pause ──
  let bumpAmt = 0, hitT = 0;
  function bump(px = 3) { if (!reducedMotion) bumpAmt = Math.max(bumpAmt, px); }
  function hitPause(ms = 90) { hitT = Math.max(hitT, ms / 1000); }

  // ── cards ──
  let cardOpen = null, cardClosedAt = -1e9;
  const tScale = () => Math.max(1, (kit.settings && kit.settings.timeScale) || 1);
  const CARD_GUARD_MS = 600;      // a card ignores keys this long after it appears (× timeScale)
  const CARD_BEAT_MS = 650;       // a card right after another waits this long first: never back to back
  function card(o = {}) {
    if (cardOpen) cardOpen.close(null);
    if (kit.keys.unlatch) kit.keys.unlatch();          // a card lets go of latched keys (as it would a real hold)
    const gap = (CARD_BEAT_MS * tScale()) / Math.max(1, kit.speed || 1) - (win.performance.now() - cardClosedAt);
    if (gap > 30 && !o.noBeat) {
      // a visible beat between two cards: the stage shows for a moment, keys still belong to the card (ignored)
      return new Promise((resolve) => {
        let t = 0;
        const pend = { wrap: null, kind: o.kind || 'card', pending: true, close: (key) => { win.clearTimeout(t); if (cardOpen === pend) cardOpen = null; resolve(key); } };
        cardOpen = pend;
        cardBar();
        t = win.setTimeout(() => { if (cardOpen !== pend || !alive) return; cardOpen = null; resolve(card({ ...o, noBeat: true })); }, gap);
      });
    }
    return new Promise((resolve) => {
      const wrap = h(doc, 'div', 's25-cardwrap');
      wrap.setAttribute('data-keys-ignore', '');
      const c = h(doc, 'div', 's25-card');
      c.setAttribute('role', 'dialog'); c.setAttribute('aria-modal', 'true');
      if (o.kicker) c.appendChild(h(doc, 'div', 's25-card__kicker', o.kicker));
      if (o.title) { const t = h(doc, 'div', 's25-card__title', o.title); t.setAttribute('role', 'heading'); t.setAttribute('aria-level', '2'); c.appendChild(t); }
      if (o.stars) {
        const s = h(doc, 'div', 's25-card__stars');
        const [n, max] = o.stars;
        s.setAttribute('role', 'img'); s.setAttribute('aria-label', `${n} of ${max} stars`);
        // each star lands (scale 100%) at 330 ms + 150 ms per star, with its sound (kit.audio.card → stars)
        for (let k = 1; k <= max; k++) { const st = h(doc, 'span', k <= n ? 'on' : '', '★'); st.style.animationDelay = `${0.03 + (k - 1) * 0.15}s`; s.appendChild(st); }
        c.appendChild(s);
        if (kit.audio) kit.audio.starBurst(s, { sel: '.on' });
      }
      // Full lean: the counters left the play screen; the level-clear card shows them instead (docs/design/11).
      if (full && (o.kind === 'levelDone' || o.kind === 'finish' || o.tally)) {
        const list = Object.values(counts).filter((x) => x.v.textContent !== '' && !x.noTally);
        if (list.length) {
          const t = h(doc, 'div', 's25-card__tally');
          for (const x of list) { const chip = h(doc, 'span', 's25-count'); chip.append(h(doc, 'span', 's25-count__l', x.label), h(doc, 'span', 's25-count__v', x.v.textContent)); t.appendChild(chip); }
          c.appendChild(t);
        }
      }
      if (o.lines && o.lines.length) {
        const L = h(doc, 'div', 's25-card__lines');
        for (const l of o.lines) { if (!l) continue; const p = h(doc, 'p', typeof l === 'object' && l.small ? 'is-small' : '', typeof l === 'object' ? l.text : l); L.appendChild(p); }
        c.appendChild(L);
      }
      if (o.body) c.appendChild(o.body);
      const ks = o.keys || [{ key: 'space', label: 'GO', primary: true }];
      const row = h(doc, 'div', 's25-card__keys');
      // The card's sound (kit.audio.card): stinger for the first card / level done / finish, else a papery pop; reading
      // mode while it is up. Its close plays the tuck.
      const quiet = kit.audio ? kit.audio.card(o.kind || 'card', o.stars ? { stars: o.stars[0], max: o.stars[1] } : {}) : null;
      const shownAt = win.performance.now();
      const handlers = [];
      let done = false;
      const close = (key) => {
        if (done) return;
        done = true;
        for (const off of handlers) off();
        wrap.remove();
        if (cardOpen && cardOpen.wrap === wrap) cardOpen = null;
        cardClosedAt = win.performance.now();
        cardBar();
        if (quiet) quiet(key || null);
        else if (key) { try { kit.sfx.blip(); } catch (_) { /* muted */ } }
        resolve(key);
      };
      for (const k of ks) {
        const b = h(doc, 'button', 's25-go' + (k.primary ? ' s25-go--primary' : ''));
        b.type = 'button';
        b.append(h(doc, 'span', 's25-key', KEYCAP[k.key] || k.key), k.label);
        b.addEventListener('click', () => close(k.key));
        row.appendChild(b);
        const keysFor = k.key === 'space' ? ['space', 'click'] : [k.key];
        handlers.push(kit.keys.on(keysFor, () => { if (win.performance.now() - shownAt >= (CARD_GUARD_MS * tScale()) / Math.max(1, kit.speed || 1)) close(k.key); }));
      }
      c.appendChild(row);
      wrap.appendChild(c);
      view.appendChild(wrap);
      cardOpen = { wrap, close, kind: o.kind || 'card', keys: ks };
      cardBar();
    });
  }

  // The key bar under a card (playtest 2026-12-19 #4: "SPACE LET'S PRINT" on the card, "SPACE ER" on the bar): the bar
  // keys the card listens to show the card's own word, every other key greys out in place; the game's labels stay
  // underneath and come back when the card goes. Also during a card's beat (keys belong to it) and under a kit card.
  let cardSig = '';
  function cardBar() {
    const kitCard = !!(kit.cards && kit.cards.open);
    const list = cardOpen ? (cardOpen.keys || []) : [];
    const sig = cardOpen ? 'c' + list.map((k) => k.key + '=' + (k.label || '')).join('|') : kitCard ? 'k' : '';
    if (sig === cardSig) return;
    cardSig = sig;
    // The card word must not move the bar: a key showing it keeps the footprint it had with the game's label (measured
    // un-carded, in the same frame, so nothing paints in between). Shorter word: the key keeps its width. Longer word:
    // the key grows into the gaps beside it (negative margins), so its neighbours stay put.
    for (const b of Object.values(railBtns)) if (b.dataset.cardW) { b.style.width = ''; b.style.marginLeft = b.style.marginRight = ''; delete b.dataset.cardW; }
    rail.classList.remove('is-carded');
    const wasW = {};
    for (const key of Object.keys(railBtns)) {
      const b = railBtns[key];
      b.classList.remove('is-cardkey');
      if (sig && !b.hidden && list.some((k) => k.key === key)) wasW[key] = parseFloat(win.getComputedStyle(b).width) || 0;
    }
    rail.classList.toggle('is-carded', !!sig);
    for (const key of Object.keys(railBtns)) {
      const b = railBtns[key];
      const ck = list.find((k) => k.key === key);
      b.classList.toggle('is-cardkey', !!ck);
      let w = b.querySelector('.s25-tool__cardword');
      if (ck) {
        if (!w) { w = h(doc, 'span', 's25-tool__cardword'); b.appendChild(w); }
        const t = String(ck.label || '').trim();
        if (w.textContent !== t) w.textContent = t;
      }
    }
    const gap = parseFloat(win.getComputedStyle(rail).columnGap) || 0;
    for (const key of Object.keys(wasW)) {
      const b = railBtns[key], was = wasW[key];
      if (!was) continue;
      const extra = Math.max(0, (parseFloat(win.getComputedStyle(b).width) || 0) - was);
      const m = Math.min(extra / 2, Math.max(0, gap / 2 - 1));   // never closer than about half a gap to a neighbour
      b.dataset.cardW = '1';
      b.style.width = `${was + extra}px`;                         // the word is never clipped (past the gaps, it may shift)
      if (m) { b.style.marginLeft = b.style.marginRight = `${-m}px`; }
    }
  }

  // ── lean: the instruction line and one voice at a time ──
  const KC_KEY = { SPACE: 'space', CLICK: 'click', '←': 'left', '→': 'right', '↑': 'up', '↓': 'down', LEFT: 'left', RIGHT: 'right', UP: 'up', DOWN: 'down' };
  const kcKey = (tok) => KC_KEY[tok] || (/^[A-Z]$/.test(tok) ? tok.toLowerCase() : null);
  let askLast = null, askPulseT = null;
  function instruct(text, o = {}) {
    if (!full) return;
    const str = text == null ? '' : String(text);
    const named = [];
    if (o.html) askT.innerHTML = str;
    else if (/\[[^\]]{1,6}\]/.test(str)) {
      // "[SPACE] PRESS": the action word's key drawn as a mini key cap in its key-bar colour
      const esc = (x) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      askT.innerHTML = str.split(/(\[[^\]]{1,6}\])/).map((part) => {
        const m = /^\[([^\]]+)\]$/.exec(part); if (!m) return esc(part);
        const k = kcKey(m[1].toUpperCase()); if (k) named.push(k);
        const col = k && railBtns[k] ? railBtns[k].style.getPropertyValue('--c') : '';
        return `<span class="s25-kc"${col ? ` style="--c:${esc(col)}"` : ''}>${esc(k ? (KEYCAP[k] || m[1]) : m[1])}</span>`;
      }).join('');
    } else askT.textContent = str;
    const plain = askT.textContent.replace(/\s+/g, ' ').trim();
    if (str && str !== askLast) {
      // it changed: one pop + a lime underline sweep, the keys it names pulse once, read aloud once (if that is on)
      ask.style.setProperty('--uw', `${Math.min(askT.scrollWidth, askT.clientWidth || askT.scrollWidth)}px`);
      ask.classList.remove('is-pop'); void ask.offsetWidth; ask.classList.add('is-pop');
      const pk = Array.from(new Set(named.concat(o.keys || [])));
      if (askPulseT) win.clearTimeout(askPulseT);
      for (const k of Object.keys(railBtns)) railBtns[k].classList.remove('is-pulse');
      for (const k of pk) { const b = railBtns[k]; if (b && !b.classList.contains('is-off')) { void b.offsetWidth; b.classList.add('is-pulse'); } }
      askPulseT = win.setTimeout(() => { for (const k of pk) if (railBtns[k]) railBtns[k].classList.remove('is-pulse'); }, 700);
      if (o.speak !== false && kit.settings && kit.settings.readAloud) { try { kit.sfx.say(plain); } catch (_) { /* no speech */ } }
    }
    askLast = str;
    askReadFn = typeof o.read === 'function' ? o.read : null;
    askRead.hidden = !str || o.read === false;
    strip.classList.toggle('is-empty', !str && askN.hidden);
    askT.classList.remove('is-long');
    if (str && askT.scrollWidth > askT.clientWidth + 1) askT.classList.add('is-long');
  }
  function progress(text) {
    if (!full) return;
    const str = text == null ? '' : String(text);
    askN.textContent = str; askN.hidden = !str;
    strip.classList.toggle('is-empty', !askT.textContent && !str);
  }
  const VOICE_MIN = 1500;                  // ms of game time a bubble stays readable before the next may take its place
  const vq = { cur: null, since: 0, wait: [], timer: null, auto: null };
  const vNow = () => kit.time * 1000;
  const vMin = () => VOICE_MIN * tScale();
  function vMark() { if (kit.el) { if (vq.cur) kit.el.dataset.voice = vq.cur.id; else delete kit.el.dataset.voice; } }
  function vShow(rec) {
    vq.cur = rec; vq.since = vNow();
    try { rec.on(); } catch (err) { console.error('[stage25d] voice', err); }
    vMark(); vArm(rec);
  }
  function vOff(rec) { try { rec.off(); } catch (err) { console.error('[stage25d] voice', err); } }
  function vArm(rec) {
    if (vq.auto) { vq.auto.cancel(); vq.auto = null; }
    if (rec.ms > 0) vq.auto = kit.after(rec.ms, () => { if (vq.cur === rec) voice.hide(rec.id); });
  }
  function vSchedule(ms) {
    if (vq.timer) vq.timer.cancel();
    vq.timer = kit.after(Math.max(30, ms), () => {
      vq.timer = null;
      if (!alive || !vq.wait.length) return;
      if (vq.cur && vq.cur.hold) return;                 // a held box lets the line through when it is hidden
      const age = vNow() - vq.since;
      if (vq.cur && age < vMin()) { vSchedule((vMin() - age) / tScale()); return; }
      if (vq.cur) vOff(vq.cur);
      vShow(vq.wait.shift());
      if (vq.wait.length) vSchedule(VOICE_MIN);
    });
  }
  const voice = {
    /** Show bubble `id` (rec: { on(), off(), hold }); ms > 0 hides it after ms of game time. say(id, null) = hide(id). */
    say(id, rec, ms = 0) {
      if (!rec) { voice.hide(id); return; }
      rec.id = id; rec.ms = ms;
      vq.wait = vq.wait.filter((w) => w.id !== id);
      if (!full) { rec.on(); if (ms > 0) kit.after(ms, () => rec.off()); return; }
      if (!vq.cur) { vShow(rec); return; }
      if (vq.cur.id === id) { vq.cur = rec; try { rec.on(); } catch (err) { console.error('[stage25d] voice', err); } vMark(); vArm(rec); return; }
      if (rec.hold) { vOff(vq.cur); vShow(rec); return; }              // a prompt box takes the floor at once
      const age = vNow() - vq.since;
      if (!vq.cur.hold && age >= vMin()) { vOff(vq.cur); vShow(rec); return; }
      vq.wait.push(rec);
      while (vq.wait.length > 2) vq.wait.shift();                        // never a backlog of stale lines
      if (!vq.cur.hold) vSchedule((vMin() - age) / tScale());
    },
    hide(id) {
      vq.wait = vq.wait.filter((w) => w.id !== id);
      if (!vq.cur || vq.cur.id !== id) return;
      vOff(vq.cur); vq.cur = null; vMark();
      if (vq.wait.length) { vShow(vq.wait.shift()); if (vq.wait.length) vSchedule(VOICE_MIN); }
    },
    clear() { vq.wait = []; if (vq.cur) { vOff(vq.cur); vq.cur = null; } vMark(); },
    get current() { return vq.cur ? vq.cur.id : null; },
  };

  // ── not yet: every press answers, even a wrong one in a guided step ──
  let nopeRow = 0;
  function notYet(key, o = {}) {
    nopeRow++;
    try { kit.sfx.miss(); } catch (_) { /* muted */ }
    const b = railBtns[key];
    if (b) { b.classList.remove('is-nope'); void b.offsetWidth; b.classList.add('is-nope'); win.setTimeout(() => b.classList.remove('is-nope'), 450); }
    const rights = o.right == null ? [] : [].concat(o.right);
    for (const r of rights) { const rb = railBtns[r]; if (rb) { rb.classList.remove('is-right'); void rb.offsetWidth; rb.classList.add('is-right'); win.setTimeout(() => rb.classList.remove('is-right'), 1600); } }
    if (o.shout !== false) shout(o.shout || 'NOT YET!', o.pos || null, { color: CLIP.redHi, size: 40 });
    // no screen bump here: docs/design/09 §4 — never shake on a wrong answer (the boing, rail wobble and shout stay)
    if (o.line && typeof opts.say === 'function') { try { opts.say(o.line); } catch (_) { /* game gone */ } }
    return nopeRow;
  }
  notYet.reset = () => { nopeRow = 0; };

  // ── the look, kept by the kit: every toon material a game makes itself joins the family (the kit's ramp, the
  // soft-toy shader), and on HIGH every solid toon mesh casts and receives the one sun shadow. Runs twice a second.
  const FLAT_GEO = { PlaneGeometry: 1, CircleGeometry: 1, RingGeometry: 1, ShapeGeometry: 1 };
  function dress() {
    const sh = soft() && sun.castShadow;
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (!m || Array.isArray(m) || !m.isMeshToonMaterial) return;
      const flat = !!(o.geometry && FLAT_GEO[o.geometry.type]);
      if (!toyDone.has(m)) {
        if (!m.gradientMap) m.gradientMap = ramp;
        softToy(m, flat);
        m.needsUpdate = true;
      }
      if (!sh) return;
      const no = !!o.userData.noShadow;
      o.receiveShadow = !no;
      o.castShadow = !no && !flat && !m.transparent && m.opacity >= 1;
    });
  }

  // ── sizing + camera ──
  function layout() {
    const r = view.getBoundingClientRect();
    vw = Math.max(2, Math.round(r.width)); vh = Math.max(2, Math.round(r.height));
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    const t = Math.tan(THREE.MathUtils.degToRad(camO.fov / 2));
    const [fw, fh] = camO.fit;
    camDist = Math.max((fh / 2) / t, (fw / 2) / (t * camera.aspect)) * 1.02;
    camera.updateProjectionMatrix();
    placeCamera(0);
  }
  const tiltR = THREE.MathUtils.degToRad(camO.tilt);
  function placeCamera(t) {
    const sway = reducedMotion ? 0 : camO.sway;
    const sx = Math.sin(t * 0.23) * sway * 2.2, sy = Math.sin(t * 0.31) * sway * 0.6;
    camera.position.set(camTarget.x + sx, camTarget.y + Math.sin(tiltR) * camDist + sy, camTarget.z + Math.cos(tiltR) * camDist);
    camera.lookAt(camTarget.x + sx * 0.25, camTarget.y, camTarget.z);
  }
  const ro = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(() => layout()) : null;
  if (ro) ro.observe(view);
  win.addEventListener('resize', layout);
  offs.push(() => win.removeEventListener('resize', layout));

  // ── the loop ──
  const fns = [];
  let railScanning = false, dressN = 0;
  let raf = 0, alive = true, lastKT = kit.time, lastRender = 0, fps = 60, fpsN = 0, fpsT = 0, slowFrames = 0, gameT = 0;
  function loop(now) {
    if (!alive) return;
    raf = win.requestAnimationFrame(loop);
    if (tier === 'low' && now - lastRender < 30) return;     // ~30 fps on LOW
    const realDt = lastRender ? Math.min(0.1, (now - lastRender) / 1000) : 1 / 60;
    lastRender = now;
    fpsN++; fpsT += realDt;
    if (fpsT >= 1) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; if (fps < 26 && tier === 'high') { if (++slowFrames >= 3) setTier('low'); } else slowFrames = 0; }
    let dt = Math.max(0, Math.min(0.1, kit.time - lastKT));
    lastKT = kit.time;
    if (hitT > 0) { hitT -= dt; dt = 0; }
    gameT += dt;
    for (let i = 0; i < fns.length; i++) { try { fns[i](dt, gameT); } catch (err) { console.error('[stage25d] onFrame', err); fns.splice(i--, 1); } }
    stepSprites(dt);
    stepParts(dt);
    stepClouds(dt);
    for (const f of followers) { f.obj.getWorldPosition(_p); f.m.position.set(_p.x, f.y, _p.z); const k = Math.max(0.3, 1 - Math.max(0, _p.y - (f.obj.userData.floor || 0)) * 0.12); f.m.scale.set(f.r * 2 * k, 1, f.r * 2 * k); }
    placeCamera(gameT);
    if (gfxOn && (dressN++ % 30) === 0) dress();
    toyU.uToySun.value = Math.max(0.05, sun.color.g * sun.intensity);      // a game may dim or tint the sun
    if (bumpAmt > 0.2) {
      const a = bumpAmt; bumpAmt *= Math.pow(0.0005, realDt);
      view.style.transform = `translate(${((Math.random() - 0.5) * 2 * a).toFixed(1)}px,${((Math.random() - 0.5) * 2 * a).toFixed(1)}px)`;
    } else if (bumpAmt) { bumpAmt = 0; view.style.transform = ''; }
    for (const p of pins) placePin(p);
    if (nudges.size) nudgeStep(false);
    cardBar();
    const scanning = !!(kit.scan && kit.settings && kit.settings.oneSwitch && kit.scan.on);
    if (scanning !== railScanning) { railScanning = scanning; rail.classList.toggle('is-scanning', scanning); }
    renderer.render(scene, camera);
  }
  function setTier(t) {
    tier = t; shell.dataset.tier = t;
    if (t === 'low') sun.castShadow = false;      // a slow machine loses the sun shadow first
    renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, maxPR()));
    layout();
  }
  layout();
  if (gfxOn) win.setTimeout(() => { if (alive) dress(); }, 0);      // once right after mount(), before the first frames
  raf = win.requestAnimationFrame(loop);

  const S = {
    THREE, scene, camera, renderer, view, shell, frameEl: frame,
    get tier() { return tier; }, get reducedMotion() { return reducedMotion; },
    /** True while one-switch scanning walks the rail. */
    get scanning() { return !!(kit.scan && kit.scan.on); },
    get time() { return gameT; },
    get cardOpen() { return !!cardOpen; },
    get cardKind() { return cardOpen ? cardOpen.kind : null; },
    /** Seconds of game time since the last key press. */
    get idle() { return gameT - lastDownT; },
    /** No key went down for ms × timeScale: the current action has had time to play out. */
    settled(ms = 900) { return (gameT - lastDownT) * 1000 >= ms * tScale(); },
    notYet,
    /** Rail press notes: S.pressSound(false) off, S.pressSound(true) every rail key, S.pressSound(['left', 'right']) those. */
    pressSound(on) { pressKeys = on === false ? [] : Array.isArray(on) ? on.slice() : null; },
    /** Close the open card (its promise resolves with `key`, default null). */
    closeCard(key = null) { if (cardOpen) cardOpen.close(key); },
    onFrame(fn) { fns.push(fn); return () => { const i = fns.indexOf(fn); if (i >= 0) fns.splice(i, 1); }; },
    mat, geo, box, cyl, sphere, cone, group, instanced, blob, blobs, mat2d, sprite, backdrop, merged, glowPoints,
    burst, bump, hitPause, shout, pin, project, card,
    /** True when the full lean shell is on (docs/design/11): not ?ui=classic, and the game passed lean: true. */
    lean: full,
    instruct, progress, voice, leanLine,
    /** Lean: show the F HINT key in the bar only while a hint exists. */
    hintKey(on) { if (hintBtn && full) hintBtn.hidden = !on; },
    keycap: (n) => KEYCAP[n] || String(n).toUpperCase(),
    /** Keycap HTML for a key name: the vector arrow, or the board word. */
    keyFace,
    colors: CANDY,
    clip: CLIP,
    district,
    hud: {
      set(id, v) { const c = counts[id]; if (c) { const s = v == null ? '' : String(v); if (c.v.textContent !== s) c.v.textContent = s; c.box.hidden = v == null; } },
      flash(id) { const c = counts[id]; if (!c) return; c.box.classList.remove('is-flash'); void c.box.offsetWidth; c.box.classList.add('is-flash'); },
      mark(id, on) { const c = counts[id]; if (c) c.box.classList.toggle('is-mark', !!on); },
    },
    rail: {
      glow(key, on) { const b = railBtns[key]; if (b) b.classList.toggle('is-glow', !!on); },
      off(key, on) { const b = railBtns[key]; if (b) b.classList.toggle('is-off', !!on); },
      flash(key) { const b = railBtns[key]; if (!b) return; b.classList.add('is-lit'); win.setTimeout(() => b.classList.remove('is-lit'), 160); },
      /** The finish nudge: S.rail.nudge(key, () => built) → off. See NUDGE_S above. nudge(key, null) clears it. */
      nudge,
      /** Test hook: the keys nudging right now. */
      get nudging() { return Object.keys(railBtns).filter((k) => railBtns[k].classList.contains('is-nudge')); },
      /** Test hook: the keys whose ready() holds right now (before the idle wait). */
      get nudgeReady() { return [...nudges].filter(([, r]) => { try { return !!r(); } catch (_) { return false; } }).map(([k]) => k); },
    },
    strip: { flash: flashT },
    /** Test hook (tools/test-game.mjs "bar truth"): what the key bar shows right now, per key: 'on' (a live button the
     *  player can see), 'off' (.is-off / disabled), 'hidden' (hidden, or not laid out); plus whether a card owns the keys. */
    bar() {
      const keys = {};
      for (const k of Object.keys(railBtns)) {
        const b = railBtns[k];
        const cs = win.getComputedStyle(b);
        const shown = !b.hidden || (lean && rail.classList.contains('is-carded') && b.classList.contains('is-cardkey'));   // a card shows its key
        const seen = shown && b.getClientRects().length > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0.05;
        const carded = rail.classList.contains('is-carded');
        const ck = carded && b.classList.contains('is-cardkey');
        const off = carded ? !ck : b.classList.contains('is-off') || b.disabled || b.getAttribute('aria-disabled') === 'true';
        const lab = b.querySelector(ck ? '.s25-tool__cardword' : '.s25-tool__label');
        keys[k] = { state: !seen ? 'hidden' : off ? 'off' : 'on', label: lab ? lab.textContent.trim() : '' };
      }
      return { lean, card: !!cardOpen || !!(kit.cards && kit.cards.open), keys };
    },
    stats() { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, fps: Math.round(fps), tier }; },
    destroy() {
      if (!alive) return;
      alive = false;
      win.cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      for (const off of offs) { try { off(); } catch (_) { /* gone */ } }
      if (cardOpen) cardOpen.close(null);
      scene.traverse((o) => { if (o.geometry) owned.add(o.geometry); if (o.material) owned.add(o.material); });
      for (const x of owned) { try { x.dispose(); } catch (_) { /* already gone */ } }
      owned.clear(); matCache.clear(); geoCache.clear();
      try { renderer.dispose(); renderer.forceContextLoss(); } catch (_) { /* lost */ }
      shell.remove();
      if (kit.el) { kit.el.classList.remove('s25-on'); delete kit.el.dataset.voice; }
      releaseCss(doc);
      fns.length = 0; pins.length = 0; sprites.length = 0; parts.length = 0;
      if (win.__s25 === S) delete win.__s25;
    },
  };
  win.__s25 = S;      // test hook: tools read window.__s25.stats() (draw calls, triangles) and the tier
  return S;
}

export default createStage25d;
