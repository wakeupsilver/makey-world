// MAKEY MAKEY WORLD — play/games/taco-trays.js  ·  "Taco Trays" (math-04, 4.NBT.B.6 + 4.OA.A.3)
// Spec: docs/curriculum/games/taco-trays.md. Content: web/data/quests/math-04.json → play.config.
// Look: docs/design/07 (2.5D toybox in a GameBender bezel) on the shared stage, play/kit/stage25d.js.
//
// The model (spec §1): Tally's taco stand on the Angle Park midway at dusk. A mountain of toy tacos sits on
// the counter. The place pads PACK trays: HUNDREDS packs 100 trays, TENS 10, ONES 1, and every pack lifts
// tray × trays tacos off the pile and slides them down the conveyor onto the tray cart, where they sit by
// place value (pallets, ten-blocks, single trays) under the scoreboard seats. A pack too big for the pile
// jams (grrrk) and nothing is lost. SERVE drops the leftovers on a plate. Then a customer asks a question
// and the same four pads become four leftover signs: SPLIT THEM, ONE MORE TRAY, LEAVE THEM, COUNT THEM.
// One division, four right answers: the question decides (research 3.8).
//
// Pure, DOM-free functions are exported for Node tests: divide, canPack, pack, takeBack, seats, answerFor,
// judgeSign, bestPacks, greedyPacks, estimateOf, isClose, starsFor, remixAnswers, equationFor, selfTest
//   node -e "import('./web/play/games/taco-trays.js').then(m=>console.log(m.selfTest(require('./web/data/quests/math-04.json').play.config)))"

import { createStage25d, leanLine } from '../kit/stage25d.js';
import { portrait, drawTo as drawCast } from '../../shared/cast.js';

export const meta = {
  id: 'taco-trays', title: 'Taco Trays', pathway: 'math',
  controls: ['left', 'up', 'right', 'down', 'space', 'click'],
  modes: ['play', 'remix'],
};

// ─────────────────────────────────────────── pure logic ───────────────────────────────────────────
/** 1250 → "1,250". */
export const fmt = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** tacos ÷ tray → { q, r }. */
export function divide(tacos, tray) {
  const t = Math.max(0, Math.floor(tacos)), s = Math.max(1, Math.floor(tray));
  const q = Math.floor(t / s);
  return { q, r: t - q * s };
}
/** Is there room on the pile for a pack of n trays? */
export const canPack = (left, tray, n) => n > 0 && tray > 0 && n * tray <= left;
/** Pack n trays: a new state ({ left, tray, trays, packs }); `jam: true` and nothing moves when it does not fit. */
export function pack(s, n) {
  if (!canPack(s.left, s.tray, n)) return { ...s, packs: (s.packs || []).slice(), jam: true };
  return { ...s, left: s.left - n * s.tray, trays: (s.trays || 0) + n, packs: [...(s.packs || []), n], jam: false };
}
/** Un-pack the last pack (its tacos go back on the pile). */
export function takeBack(s) {
  const p = s.packs || [];
  if (!p.length) return { ...s, packs: [], jam: false };
  const n = p[p.length - 1];
  return { ...s, left: s.left + n * s.tray, trays: s.trays - n, packs: p.slice(0, -1), jam: false };
}
/** The scoreboard seats for a number of trays: [hundreds, tens, ones] (hundreds may pass 9). */
export function seats(trays) {
  const t = Math.max(0, Math.floor(trays));
  return [Math.floor(t / 100), Math.floor(t / 10) % 10, t % 10];
}
/** What the leftovers mean: more → q + 1 (only with leftovers), leave → q, count → r, split → "q r/tray". */
export function answerFor(means, q, r, tray) {
  if (means === 'more') return r > 0 ? q + 1 : null;
  if (means === 'leave') return q;
  if (means === 'count') return r;
  if (means === 'split') return r > 0 ? `${q} ${r}/${tray}` : q;
  return null;
}
/** A sign pressed on a question → 'right' | 'wrongMore' | 'wrongLeave' | 'wrongCount' | 'wrongSplit' (named by the sign pressed). */
export function judgeSign(item, askIndex, signId) {
  const a = item && item.ask && item.ask[askIndex];
  if (!a || !signId) return null;
  if (signId === a.means) return 'right';
  return 'wrong' + signId[0].toUpperCase() + signId.slice(1);
}
/** The fewest packs for a quotient: its digit sum (156 → 1 + 5 + 6 = 12). */
export const bestPacks = (q) => String(Math.max(0, Math.floor(q))).split('').reduce((s, d) => s + Number(d), 0);
/** Big packs first: the packs that pack tacos ÷ tray in the fewest presses ([100, 10, 10, 1, …]). */
export function greedyPacks(tacos, tray) {
  const out = [];
  let left = tacos;
  for (const n of [100, 10, 1]) while (canPack(left, tray, n)) { out.push(n); left -= n * tray; }
  return out;
}
/** Round the tacos to the nearest ten, then divide: 92 ÷ 5 → 90 ÷ 5 = 18. */
export const estimateOf = (tacos, tray) => (Math.round(tacos / 10) * 10) / tray;
/** Is an answer close to an estimate (within a quarter of it, at least 5)? */
export function isClose(answer, estimate) {
  const a = Number(answer), e = Number(estimate);
  if (!Number.isFinite(a) || !Number.isFinite(e)) return false;
  return Math.abs(a - e) <= Math.max(5, Math.abs(e) * 0.25);
}
const nums = (s) => (String(s == null ? '' : s).match(/\d[\d,]*/g) || []).map((x) => Number(x.replace(/,/g, '')));
/** Stars for the whole game (config.stars): 1 for finishing, 2 for 10+ first-try signs, 3 if the big order also took ≤ 12 packs. */
export function starsFor(firstTrySigns, finalePacks, cfg = {}) {
  const need2 = nums(cfg.two)[0] || 10;
  const n3 = nums(cfg.three);
  const need3 = n3.length ? n3[n3.length - 1] : 12;
  if (firstTrySigns < need2) return 1;
  return finalePacks != null && finalePacks <= need3 ? 3 : 2;
}
/** The four answers one pile can give (remix: the Order writer shows them). */
export function remixAnswers(tacos, tray) {
  const { q, r } = divide(tacos, tray);
  return { q, r, more: answerFor('more', q, r, tray), leave: q, count: r, split: answerFor('split', q, r, tray) };
}
/** "1,250 ÷ 8 = 156 R 2" (no "R 0"). */
export const equationFor = (tacos, tray) => { const { q, r } = divide(tacos, tray); return `${fmt(tacos)} ÷ ${tray} = ${fmt(q)}${r ? ` R ${r}` : ''}`; };
export function fill(s, o) { return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m)); }

/** Node self-test of the pure functions and the quest content (spec §11). Returns [] when everything passes. */
export function selfTest(config) {
  const f = [];
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  const C = config || {};
  eq(divide(50, 6), { q: 8, r: 2 }, '50 ÷ 6');
  eq(divide(312, 3), { q: 104, r: 0 }, '312 ÷ 3');
  eq([canPack(50, 6, 10), canPack(60, 6, 10), canPack(5, 6, 1)], [false, true, false], 'canPack');
  const s1 = pack({ left: 312, tray: 3, trays: 0, packs: [] }, 100);
  eq([s1.left, s1.trays, s1.packs, s1.jam], [12, 100, [100], false], 'pack 100');
  const s2 = pack(s1, 10);
  eq([s2.left, s2.trays, s2.jam], [12, 100, true], 'a 10-pack jams on 12 tacos');
  eq([takeBack(s1).left, takeBack(s1).trays, takeBack(s1).packs], [312, 0, []], 'take back');
  eq(seats(104), [1, 0, 4], 'seats 104');
  eq(seats(8), [0, 0, 8], 'seats 8');
  eq([answerFor('more', 8, 2, 6), answerFor('leave', 8, 2, 6), answerFor('count', 8, 2, 6), answerFor('split', 8, 2, 6)], [9, 8, 2, '8 2/6'], 'four answers for 50 ÷ 6');
  eq(answerFor('more', 4, 0, 3), null, 'no extra tray without leftovers');
  const it = { ask: [{ means: 'more' }] };
  eq([judgeSign(it, 0, 'more'), judgeSign(it, 0, 'leave'), judgeSign(it, 0, 'count'), judgeSign(it, 0, 'split')], ['right', 'wrongLeave', 'wrongCount', 'wrongSplit'], 'judgeSign');
  eq([bestPacks(156), bestPacks(104), bestPacks(24)], [12, 5, 6], 'bestPacks');
  eq(greedyPacks(1250, 8).length, 12, 'greedy packs for 1,250 ÷ 8');
  eq(estimateOf(92, 5), 18, 'estimate 92 ÷ 5');
  eq([isClose(19, 20), isClose(190, 20)], [true, false], 'isClose');
  eq([starsFor(9, 12, C.stars), starsFor(11, 15, C.stars), starsFor(11, 12, C.stars)], [1, 2, 3], 'stars');
  eq(remixAnswers(50, 6), { q: 8, r: 2, more: 9, leave: 8, count: 2, split: '8 2/6' }, 'remix answers');
  eq(equationFor(1250, 8), '1,250 ÷ 8 = 156 R 2', 'equation with commas');
  const three = (list, ans, id, what, n = 3) => {
    if (!Array.isArray(list) || list.length !== n) { f.push(`${id}: ${what} needs ${n} choices`); return; }
    if (new Set(list.map(String)).size !== list.length) f.push(`${id}: ${what} repeats a choice`);
    if (!(ans >= 0 && ans < list.length)) f.push(`${id}: ${what} answer index ${ans}`);
  };
  let count = 0;
  for (const lv of C.levels || []) {
    for (const item of lv.items || []) {
      count++;
      const id = `level ${lv.id} "${String(item.story || item.prompt || item.type).slice(0, 34)}"`;
      if (item.type === 'toy') { if (!(item.tacos > 0 && item.tray > 0)) f.push(`${id}: toy pile`); continue; }
      const { q, r } = divide(item.tacos, item.tray);
      if (item.quotient !== q) f.push(`${id}: quotient ${item.quotient}, want ${q}`);
      if (item.remainder !== r) f.push(`${id}: remainder ${item.remainder}, want ${r}`);
      if (!(item.remainder < item.tray)) f.push(`${id}: remainder is not smaller than the tray`);
      if (item.equation !== equationFor(item.tacos, item.tray)) f.push(`${id}: equation "${item.equation}", want "${equationFor(item.tacos, item.tray)}"`);
      if (item.letter) { const n = nums(item.letter); if (n[0] !== item.tacos || n[1] !== item.tray) f.push(`${id}: letter "${item.letter}" numbers`); }
      if (item.bestPacks != null && item.bestPacks !== bestPacks(q)) f.push(`${id}: bestPacks ${item.bestPacks}, want ${bestPacks(q)}`);
      for (const a of item.ask || []) {
        const want = answerFor(a.means, q, r, item.tray);
        if (a.means === 'more' && r === 0) f.push(`${id}: a "more" question with no leftovers`);
        if (String(a.answer) !== String(want)) f.push(`${id}: "${String(a.q).slice(0, 30)}" answer ${a.answer}, want ${want}`);
        if (!['more', 'leave', 'count', 'split'].includes(a.means)) f.push(`${id}: unknown sign ${a.means}`);
      }
      if (item.step1) {
        three(item.step1.choices, item.step1.answer, id, 'step1');
        const n = nums(item.step1.equation);
        if (n.length < 3 || n[0] * n[1] !== item.tacos || n[2] !== item.tacos) f.push(`${id}: step1 equation "${item.step1.equation}" does not give ${item.tacos}`);
        if (Number(item.step1.choices[item.step1.answer]) !== item.tacos) f.push(`${id}: step1 answer is not ${item.tacos}`);
      }
      if (item.estimate) {
        three(item.estimate.choices, item.estimate.answer, id, 'estimate');
        const e = estimateOf(item.tacos, item.tray), vals = item.estimate.choices.map((c) => nums(c)[0]);
        let best = 0; vals.forEach((v, k) => { if (Math.abs(v - e) < Math.abs(vals[best] - e)) best = k; });
        if (best !== item.estimate.answer) f.push(`${id}: estimate answer should be "${item.estimate.choices[best]}"`);
      }
      if (item.type === 'equation') {
        three(item.choices, item.answer, id, 'equation');
        const c = String(item.choices[item.answer] || ''), n = nums(c);
        if (!c.includes('÷') || n[0] !== item.tacos || n[1] !== item.tray) f.push(`${id}: equation choice "${c}"`);
      }
      if (item.twist === 'staticFastWay') {
        if (!(item.staticPacks * item.tray < item.tacos)) f.push(`${id}: Static's packs fill the whole pile`);
        if (!item.predict) f.push(`${id}: predict card missing`);
        else { three(item.predict.choices, item.predict.answer, id, 'predict', item.predict.choices.length); if (!nums(item.predict.ask).includes(item.staticPacks)) f.push(`${id}: predict should name Static's ${item.staticPacks}`); }
      }
      if (item.type === 'customers' && !(item.ask && item.ask.length >= 2)) f.push(`${id}: customers need two or more questions`);
    }
  }
  if (C.levels) {
    if (C.levels.length !== 6) f.push(`expected 6 levels, found ${C.levels.length}`);
    if (count !== 20) f.push(`expected 20 items, found ${count}`);
  }
  return f;
}

// ─────────────────────────────────────────── the game ───────────────────────────────────────────
const INK = '#1f1a2e';
const PY = 1.0;                                  // the counter top
const PILE = [-10.8, PY, -1.6];
const PLATE = [-6.4, PY, 3.5];
const NAPKIN = [-14.0, PY, 4.0];
const STATIC_HOME = [-13.9, PY, 3.15];
const BELT = { x0: -5.0, x1: 2.4, y: PY + 1.05, z: -0.9 };
const CART_X = 8.9, CART_Z = -0.9, CART_TOP = PY + 0.82;
const CUST = [15.3, 0, 6.9];
const QPOS = (k) => [-3.2 + k * 2.7, 0, 7.5 + (k % 2) * 0.5];   // the line on the midway path
const TALLY_HOME = [-1.6, PY, 4.4];   // playtest 2+3: well in front of the belt, on the open counter between the plate and the bell
const TS = 1.45;                                // toy tacos are chunky
const PILE_CAP = 230, FLY_CAP = 24, PLATE_CAP = 12;
const TRAY_H = 0.3;
const SHELL = '#ffd21a', FILLS = ['#8ec640', '#ff5068', '#ff6a13'];
const ZONE = { h: '#35dc8a', t: '#ff5068', o: '#ff6a13' };
const ZONE_MAT = { h: '#cdf5dc', t: '#ffd6d0', o: '#ffe3c2' };
const LIT = '#fff3b8';
const SIGN = {
  split: { color: '#ff5068', short: 'SPLIT', key: 'space', remix: 'd' },
  more: { color: '#ff6a13', short: '+1 TRAY', key: 'left', remix: 'w' },
  leave: { color: '#00b85c', short: 'LEAVE', key: 'up', remix: 'a' },
  count: { color: '#ffd21a', short: 'COUNT', key: 'right', remix: 's' },
};
const SIGN_ORDER = ['split', 'more', 'leave', 'count'];
const ICONS = {
  more: `<svg viewBox="0 0 48 48" width="38" height="38" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M5 30h30l-3 8H8z" fill="#fff"/><path d="M11 30a6 5 0 0 1 12 0M21 30a6 5 0 0 1 12 0" fill="${SHELL}"/></g><g stroke="${INK}" stroke-width="3"><circle cx="38" cy="14" r="9" fill="#fff"/></g><path d="M38 9v10M33 14h10" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/></svg>`,
  leave: `<svg viewBox="0 0 48 48" width="38" height="38" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M3 22h26l-3 8H6z" fill="#fff"/><path d="M8 22a5 4 0 0 1 10 0M16 22a5 4 0 0 1 10 0" fill="${SHELL}"/><path d="M31 40a6 5 0 0 1 12 0z" fill="${SHELL}"/></g><path d="M36 30l0-8M33 25l3-3 3 3" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  count: `<svg viewBox="0 0 48 48" width="38" height="38" aria-hidden="true"><ellipse cx="24" cy="33" rx="19" ry="8" fill="#fff" stroke="${INK}" stroke-width="3"/><path d="M14 31a6 5 0 0 1 12 0zM22 31a6 5 0 0 1 12 0z" fill="${SHELL}" stroke="${INK}" stroke-width="2.5"/><circle cx="36" cy="12" r="10" fill="#fff" stroke="${INK}" stroke-width="3"/><text x="36" y="17" text-anchor="middle" font-family="Bungee,Arial Black,sans-serif" font-size="14" fill="${INK}">2</text></svg>`,
  split: `<svg viewBox="0 0 48 48" width="38" height="38" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round" fill="${SHELL}"><path d="M4 22h12v4a6 6 0 0 1-12 0z"/><path d="M18 22h12v6a6 6 0 0 1-12 0z"/><path d="M32 22h12v4a6 6 0 0 1-12 0z"/></g><path d="M17 8v8M31 8v8" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M6 20h10M20 20h8M34 20h10" stroke="#8ec640" stroke-width="3" stroke-linecap="round"/></svg>`,
};
const ICON_TACO = `<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true"><path d="M5 28h38a19 17 0 0 1-38 0z" fill="${SHELL}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M8 27c4-5 8 0 12-4s8 2 12-3 6 2 9 4" fill="none" stroke="#8ec640" stroke-width="4" stroke-linecap="round"/><circle cx="17" cy="24" r="2.6" fill="#ff5068"/><circle cx="29" cy="23" r="2.6" fill="#ff5068"/></svg>`;
const ICON_TRAY = `<svg viewBox="0 0 48 48" width="34" height="34" aria-hidden="true"><path d="M4 26h40l-4 10H8z" fill="#ff5068" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M10 26a6 6 0 0 1 12 0zM18 26a6 6 0 0 1 12 0zM26 26a6 6 0 0 1 12 0z" fill="${SHELL}" stroke="${INK}" stroke-width="2.5"/></svg>`;

const GAME_CSS = `
.tt-order{position:absolute;left:0;right:0;margin:0 auto;top:10px;display:flex;align-items:center;gap:12px;width:max-content;max-width:min(820px,64%);
  padding:6px 16px 8px 8px;border-radius:26px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};color:${INK};
  font-family:var(--font-read);font-weight:700;font-size:var(--type-m);line-height:1.25;z-index:2}
.tt-order.is-new{animation:tt-drop .45s cubic-bezier(.3,1.5,.6,1)}
.tt-order.is-mini{left:12px;right:auto;margin:0;padding:6px 8px}
.tt-order.is-mini .tt-order__who,.tt-order.is-mini .tt-order__t{display:none}
@keyframes tt-drop{0%{transform:translateY(-90px)}100%{transform:none}}
.tt-order__who{flex:none;display:flex;flex-direction:column;align-items:center;margin:-2px 0}
.tt-order__who svg{display:block}
.tt-order__name{margin-top:-8px;padding:0 8px 1px;border-radius:999px;background:#35dc8a;border:3px solid ${INK};font-family:var(--font-label);font-weight:400;font-size:var(--type-xs);letter-spacing:var(--track-label)}
.tt-order__t{flex:1;min-width:0}
.tt-eq{flex:none;display:inline-flex;align-items:center;gap:7px;padding:3px 12px 4px;border-radius:14px;background:#fff8f6;border:3px dashed ${INK};
  font-family:var(--font-read);font-weight:800;font-size:var(--type-m);white-space:nowrap}
.tt-eq i{font-style:normal;display:inline-grid;place-items:center;min-width:34px;padding:0 6px;border-radius:9px;background:#ffd21a;border:3px solid ${INK}}
.tt-eq.is-ok{background:#eaffd0;border-style:solid;animation:tt-stamp .45s ease-out}
@keyframes tt-stamp{0%{transform:scale(1.6) rotate(-10deg)}60%{transform:scale(.92) rotate(3deg)}100%{transform:none}}
.tt-left{display:flex;align-items:center;gap:8px;padding:3px 14px 5px 8px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};color:${INK}}
.tt-left__b{display:flex;flex-direction:column;align-items:flex-start}
.tt-left__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#8f2f00;line-height:1}
.tt-left__v{font-family:var(--font-shout);font-size:38px;line-height:1.05}
.tt-left.is-flash{animation:tt-flash .9s ease-out}
@keyframes tt-flash{0%,40%,80%{background:#ffd21a;transform:scale(1.15)}20%,60%,100%{background:#fff;transform:scale(1)}}
.tt-left.is-jam{animation:tt-shake .35s ease-out}
@keyframes tt-shake{20%{transform:translateX(-8px)}40%{transform:translateX(7px)}60%{transform:translateX(-5px)}80%{transform:translateX(3px)}}
.tt-plate{display:inline-flex;align-items:baseline;gap:6px;padding:2px 12px 4px;border-radius:14px;background:#ff6a13;color:${INK};border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};
  font-family:var(--font-read);font-weight:800;font-size:var(--type-m)}
.tt-plate b{font-family:var(--font-shout);font-weight:400;font-size:30px;line-height:1}
.tt-plate.is-glow{box-shadow:3px 3px 0 ${INK},0 0 0 5px #fff,0 0 22px 8px #ffd21a;animation:s25-pop .4s ease-out}
.tt-size{display:inline-flex;align-items:center;gap:6px;padding:2px 12px 3px 6px;border-radius:999px;background:${INK};color:#fff;border:3px solid #fff;box-shadow:2px 2px 0 rgba(0,0,0,.35);
  font-family:var(--font-read);font-weight:800;font-size:var(--type-s)}
.tt-seats{display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 10px 8px;border-radius:20px;background:#fff;border:4px solid ${INK};box-shadow:4px 4px 0 ${INK}}
.tt-asking .tt-seats{transform:translateY(-44px)}   /* the sign row rises under the TRAYS panel: lift it so both read */
.tt-seats__k{font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label);color:#7a5200;line-height:1.1}
.tt-seats__row{display:flex;gap:8px}
.tt-seat{display:flex;flex-direction:column;align-items:center;width:76px}
.tt-seat b{display:grid;place-items:center;width:62px;height:66px;border-radius:13px;background:#fff;color:${INK};border:5px solid var(--c);
  font-family:var(--font-shout);font-weight:400;font-size:44px;line-height:1}
.tt-seat b.is-zero{border-style:dashed;border-color:${INK};background:#e3e6ec;color:${INK}}
.tt-seat b.is-pop{animation:s25-pop .35s ease-out}
.tt-seat b.is-glow{box-shadow:0 0 0 4px #ffd21a,0 0 20px 6px #ffd21a}
.tt-seat small{margin-top:3px;font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:${INK};line-height:1}
.tt-say{position:absolute;left:12px;bottom:12px;max-width:min(380px,34%);z-index:2}
.tt-tally .s25-bubble__who{background:#e8112d;color:#fff}
.tt-static{max-width:310px;font-size:var(--type-s);padding:16px 14px 11px}
.tt-static .s25-bubble__who{background:#9ea3a8;color:${INK}}
.tt-cust{position:absolute;right:120px;top:16px;max-width:min(440px,40%);font-size:var(--type-m);line-height:1.3;z-index:2}
.tt-cust.is-tally::after,.tt-cust.is-tally::before{display:none}
.mmk.s25-on.tt-asking .mmk-caption{bottom:178px}
.tt-cust::after{content:'';position:absolute;right:34px;bottom:-24px;border:12px solid transparent;border-top:16px solid ${INK};border-bottom:0}
.tt-cust::before{content:'';position:absolute;right:38px;bottom:-15px;border:8px solid transparent;border-top:12px solid #fff;border-bottom:0;z-index:1}
.tt-cust .s25-bubble__who{background:#ffd21a}
.tt-cust mark{background:#fff3b8;color:${INK};padding:0 4px;border-radius:7px}
.tt-cust mark.is-glow{background:#ffd21a;text-decoration:underline 4px #e8112d;text-underline-offset:4px;box-shadow:0 0 0 3px #ffd21a}
.tt-signs{position:absolute;left:calc(min(380px,34%) + 24px);bottom:12px;width:max-content;display:flex;gap:10px;z-index:2}
.tt-signs.is-new{animation:tt-rise .4s cubic-bezier(.3,1.4,.6,1)}
@keyframes tt-rise{0%{transform:translateY(120px)}100%{transform:none}}
.tt-sign{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;width:136px;padding:7px 6px 8px;border-radius:18px;background:#fff;border:4px solid ${INK};
  box-shadow:0 6px 0 ${INK};color:${INK};transition:transform .1s,box-shadow .1s,background .15s}
.tt-sign__ic{display:grid;place-items:center;width:54px;height:48px;border-radius:12px;background:var(--c);border:3px solid ${INK}}
.tt-sign__l{font-family:var(--font-label);font-size:var(--type-s);letter-spacing:var(--track-label);line-height:1.05;white-space:nowrap}
.tt-sign__k{display:flex;gap:4px;align-items:center}
.tt-sign .s25-key{min-width:30px;height:28px;font-size:13px}
.tt-sign.is-hit{transform:translateY(5px);box-shadow:0 1px 0 ${INK},0 0 0 5px var(--c)}
.tt-sign.is-right{background:#eaffd0;transform:translateY(-6px) scale(1.06);box-shadow:0 10px 0 ${INK},0 0 0 5px #fff,0 0 0 9px ${INK}}
.tt-sign.is-off{background:#ffd6d0}
.tt-sign.is-gone{opacity:.3}
.tt-sign.is-gone::after{content:'';position:absolute;left:8%;right:8%;top:46%;height:7px;border-radius:4px;background:#e8112d;transform:rotate(-18deg)}
.tt-count{padding:3px 14px 4px;border-radius:14px;background:#ffd21a;border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};font-family:var(--font-read);font-weight:800;font-size:var(--type-m);color:${INK}}
.tt-frac{display:inline-flex;align-items:center;gap:6px;padding:3px 14px 4px;border-radius:16px;background:#fff;border:3px solid ${INK};box-shadow:3px 3px 0 ${INK};
  font-family:var(--font-read);font-weight:800;font-size:var(--type-m);color:${INK}}
.tt-frac small{font-family:var(--font-label);font-weight:400;font-size:var(--type-xs);letter-spacing:var(--track-label);color:#5f5f6b}
.tt-frac sup,.tt-frac sub{font-size:var(--type-s)}
.tt-est{position:absolute;left:0;right:0;margin:0 auto;top:92px;width:max-content;display:flex;gap:10px;align-items:center;padding:5px 14px 6px;border-radius:18px;background:#fff;
  border:4px solid ${INK};box-shadow:4px 4px 0 ${INK};font-family:var(--font-read);font-weight:700;font-size:var(--type-m);color:${INK};animation:s25-pop .35s ease-out;z-index:2}
.tt-est b{padding:0 8px;border-radius:9px;background:#fff8f6;border:3px solid ${INK}}
.tt-est.is-close b:last-child{background:#eaffd0}.tt-est.is-far b:last-child{background:#ffd6d0}
.tt-choice{position:absolute;left:0;right:0;margin:0 auto;width:max-content;max-width:min(880px,76%);top:6px;display:flex;flex-direction:column;align-items:center;gap:8px;padding:9px 20px 9px;
  border-radius:26px;background:#fff;border:5px solid ${INK};box-shadow:7px 7px 0 ${INK};animation:s25-pop .3s ease-out;z-index:3}
.tt-choice__kick{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#8f2f00}
.tt-choice__story{font-family:var(--font-read);font-weight:500;font-size:var(--type-s);color:#3f444b;text-align:center;max-width:800px}
.tt-choice__ask{font-family:var(--font-read);font-weight:700;font-size:var(--type-m);color:${INK};text-align:center;max-width:800px}
.tt-choice__tiles{display:flex;gap:14px;flex-wrap:wrap;justify-content:center}
.tt-tile{position:relative;min-width:150px;padding:7px 16px;border-radius:20px;background:var(--c,#35dc8a);border:4px solid ${INK};box-shadow:0 6px 0 ${INK};
  font-family:var(--font-read);font-weight:800;font-size:var(--type-m);color:${INK};text-align:center;transition:transform .12s}
.tt-tile.is-on{transform:translateY(-6px) scale(1.04);box-shadow:0 10px 0 ${INK},0 0 0 5px #fff,0 0 0 9px ${INK}}
.tt-tile.is-off{animation:tt-shake .35s ease-out;background:#ffd6d0}
.tt-tile.is-gone{opacity:.3}
.tt-tile.is-gone::after{content:'';position:absolute;left:6%;right:6%;top:46%;height:6px;border-radius:3px;background:#e8112d;transform:rotate(-8deg)}
.tt-choice__keys{display:flex;gap:10px;align-items:center;font-family:var(--font-label);font-size:var(--type-s);color:#5f5f6b}
.tt-inset{position:absolute;left:12px;top:96px;padding:12px 16px 14px;border-radius:18px;background:#fff;border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};
  font-family:var(--font-read);font-weight:600;font-size:var(--type-s);line-height:1.3;max-width:390px;animation:s25-pop .3s ease-out;z-index:2}
.tt-inset__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#7d0718}
.tt-inset__l p{margin:4px 0}
.tt-inset__l p.is-new{animation:s25-pop .35s ease-out;background:#fff3b8;border-radius:8px}
.tt-inset__g{display:flex;gap:6px;align-items:flex-end;margin:8px 0 2px;min-height:30px}
.tt-inset__g span{display:inline-block;width:22px;height:14px;border-radius:4px;background:#ff6a13;border:2px solid ${INK}}
.tt-inset__g span.is-ten{height:44px;background:#ff5068}
.tt-inset__g span.is-dot{width:14px;height:14px;border-radius:50%;background:${SHELL}}
.tt-maker{position:absolute;right:12px;bottom:12px;display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 16px 12px;border-radius:24px;background:#fff;
  border:4px solid ${INK};box-shadow:5px 5px 0 ${INK};max-width:380px;font-family:var(--font-read);color:${INK};z-index:2}
.tt-maker__k{font-family:var(--font-label);font-size:var(--type-xs);letter-spacing:var(--track-label);color:#8f2f00}
.tt-maker__n{display:flex;align-items:center;gap:10px;font-weight:800;font-size:38px;line-height:1}
.tt-maker__n .s25-key{font-size:13px}
.tt-maker__a{display:grid;grid-template-columns:auto auto;gap:3px 12px;font-size:var(--type-s);font-weight:600}
.tt-maker__a b{font-weight:800}
.tt-maker__bad{font-weight:700;font-size:var(--type-s);color:#c40e26;text-align:center}
/* ── lean screen (?ui=lean, docs/design/11): one instruction line, keys under the game, information on the objects ── */
/* talk balloons with a tail pointing at whoever speaks (Tally, Static, the customer) */
.tt-bal{overflow:visible;max-width:310px;font-size:var(--type-m);line-height:1.25;padding:12px 16px 12px}
.tt-bal::before,.tt-bal::after{content:'';position:absolute;pointer-events:none}
.tt-bal::before{bottom:-23px;width:26px;height:22px;background:${INK}}
.tt-bal::after{bottom:-15px;width:17px;height:16px;background:#fff}
.tt-bal--bl::before{left:20px;clip-path:polygon(0 0,100% 0,0 100%)}.tt-bal--bl::after{left:24px;clip-path:polygon(0 0,100% 0,0 100%)}
.tt-bal--br::before{right:20px;clip-path:polygon(0 0,100% 0,100% 100%)}.tt-bal--br::after{right:24px;clip-path:polygon(0 0,100% 0,100% 100%)}
.tt-bal--b::before{left:calc(50% - 13px);clip-path:polygon(0 0,100% 0,50% 100%)}.tt-bal--b::after{left:calc(50% - 8px);clip-path:polygon(0 0,100% 0,50% 100%)}
.tt-bal--long::before{bottom:-53px;height:52px;width:24px}.tt-bal--long::after{bottom:-43px;height:47px;width:14px}
.tt-bal--long.tt-bal--b::before{left:calc(50% - 12px)}.tt-bal--long.tt-bal--b::after{left:calc(50% - 7px)}
.tt-bal--long.tt-bal--br::before{right:22px}.tt-bal--long.tt-bal--br::after{right:26px}
.tt-bal.tt-cust{position:relative;right:auto;top:auto;max-width:330px;font-size:var(--type-m)}
.tt-bal.tt-cust::before,.tt-bal.tt-cust::after{border:0}
.tt-bal .tt-bal__x{display:block;margin-top:4px;color:#c40e26}
/* the order ticket clipped to the awning: the division, then its answer (and the estimate, when there is one) */
.tt-ticket{display:flex;flex-direction:column;align-items:center;gap:2px;margin:-1px -4px 3px;padding:3px 12px 5px;align-self:stretch;background:#fffdf4;color:${INK};
  border-bottom:3px dashed #c9c2b4;font-family:var(--font-read)}
.tt-ticket .tt-eq{border:0;background:none;padding:0;font-size:var(--type-m)}
.tt-ticket .tt-eq.is-ok{background:none;color:#0a7a3c}
.tt-ticket .tt-eq i{min-width:30px}
.tt-ticket__est{font-weight:700;font-size:var(--type-xs);color:#4a4458;white-space:nowrap}
.tt-ticket__est b{padding:0 6px;border-radius:7px;border:2px solid ${INK};background:#fff}
.tt-ticket__est.is-close b:last-child{background:#eaffd0}.tt-ticket__est.is-far b:last-child{background:#ffd6d0}
/* the choice: only its tiles, in one fixed place at the bottom of the view (the question is the instruction line) */
/* the sound caption: one fixed slot, the top-right corner of the view (sky, never over the key bar or the scoreboard) */
.s25--full .tt-choice.is-lean{top:auto;bottom:14px;left:14px;right:auto;margin:0;padding:6px 8px 12px;gap:0;background:none;border:0;box-shadow:none;max-width:calc(100% - 330px)}   /* only the tiles: no box around them */
.mmk.tt-on[data-ui=lean] .mmk-caption{left:auto;right:36px;top:142px;bottom:auto;transform:none;max-width:240px;text-align:left}
/* keys carry a small picture of what they do; a quiet wait state while the scene acts (never dashed, never "broken") */
.tt-kpic{flex:none;display:inline-grid;place-items:center;line-height:0}.tt-kpic[hidden]{display:none}
.tt-kpic svg{display:block;width:34px;height:34px}
.s25--full .s25-rail.tt-wait .s25-tool.is-off{filter:none;border-style:solid;opacity:.6}
.tt-shell.s25--full .s25-tool{min-width:0}
@media (max-width:1150px){.tt-shell.s25--full .s25-rail{gap:6px}.tt-shell.s25--full .s25-tool{padding:4px 10px 4px 6px;gap:6px}.tt-kpic svg{width:26px;height:26px}}
.s25--full .tt-inset{top:12px}
/* show less (doc 12): the scoreboard is the division and three seats; its head line only speaks while the model counts;
   Tally and Static stand in the scene, so their balloons need no name tag (the tail says who talks) */
.tt-seats__k:empty{display:none}
.tt-bal.tt-tally .s25-bubble__who,.tt-bal.tt-static .s25-bubble__who{display:none}
.tt-bal.tt-tally,.tt-bal.tt-static{padding-top:12px}
@media (max-width:1150px){
  .tt-bal{font-size:var(--type-s);max-width:280px}.tt-kpic svg{width:28px;height:28px}.s25--full .tt-choice.is-lean .tt-tile{font-size:var(--type-s);min-width:120px}
}
@media (max-width:1150px){
  .tt-order{font-size:var(--type-s);max-width:60%}.tt-eq{font-size:var(--type-s)}.tt-say{max-width:min(320px,36%)}.tt-say .s25-bubble{font-size:var(--type-s)}
  .tt-sign{width:112px}.tt-sign__l{font-size:var(--type-xs)}.tt-signs{left:calc(min(320px,36%) + 18px);gap:8px}.tt-cust{font-size:var(--type-m);max-width:360px}
  .tt-seat{width:66px}.tt-seat b{width:54px;height:58px;font-size:38px}.tt-left__v{font-size:32px}.tt-choice__ask{font-size:var(--type-m)}.tt-tile{font-size:var(--type-s);min-width:120px}
}
`;

const FALLBACK = {
  pads: { pack: { left: 100, up: 10, right: 1 }, takeBack: 'down', serve: 'click', remixSigns: { w: 'more', a: 'leave', s: 'count', d: 'split' },
    signs: [{ key: 'space', id: 'split', sign: 'SPLIT THEM' }, { key: 'left', id: 'more', sign: 'ONE MORE TRAY' }, { key: 'up', id: 'leave', sign: 'LEAVE THEM' }, { key: 'right', id: 'count', sign: 'COUNT THEM' }] },
  levels: [{ id: 1, name: 'Pack a tray', newIdea: 'Pack until the pile is too small for a tray.', items: [
    { type: 'pack', tacos: 14, tray: 4, guided: true, scored: false, story: 'Pip has 14 tacos. Trays hold 4.', prompt: 'Pack until a tray won\'t fill. Serve, then tap COUNT THEM.',
      quotient: 3, remainder: 2, ask: [{ q: 'How many tacos are left over for Static?', means: 'count', answer: 2 }], equation: '14 ÷ 4 = 3 R 2', after: '3 full trays and 2 left over.' }] }],
  feedbackLines: {
    packed: '{n} trays packed. {left} tacos left on the pile.', notEnough: 'Grrrk! Not enough tacos for {n} trays. Only {left} on the pile.', snap: 'Ten trays snap into one ten!',
    canPackMore: 'There are still {left} tacos. That\'s enough for another tray.', pileDone: 'The pile is smaller than one tray. Those {left} are the leftovers.',
    noLeft: 'No leftovers! {tacos} ÷ {tray} = {q}.', signRight: '{sign}! The answer is {answer}.',
    wrongMore: 'Open circuit! One more tray carries every taco. Did they ask?',
    wrongLeave: 'Open circuit! {left} tacos got left behind. This customer wanted every one.',
    wrongCount: 'Open circuit! {left} tacos are left over, but they asked about trays.',
    wrongSplit: 'Open circuit! Chopped tacos? This customer didn\'t ask to share.',
    zeroSeat: 'No 10-tray pack fits. The tens seat gets a 0.', staticPile: '{left} tacos still on the pile! Static\'s {n} trays hold just {held}.',
    estimateClose: 'Your answer is close to your estimate. It makes sense.', estimateFar: 'Hmm. That\'s far from your estimate. Check it again.',
    fewPacks: 'Packed in {n} packs. Big packs first!', predictRight: 'You predicted it. What made you think so?', predictSurprise: 'A surprise! Look at the pile. Is it really empty?',
  },
  hints: {},
  captions: { pack: 'thunk, one tray packed', bigPack: 'ka-thunk! ten trays at once', hugePack: 'KA-THUNK! a hundred trays', takeBack: 'fwip, a pack comes back',
    snap: 'click-clack! ten trays snap into a ten', jam: 'grrrk, not enough tacos', serve: 'ding! order up', plate: 'plop, the leftovers land', cart: 'rattle, the tray cart rolls',
    static: 'kssh, nom nom', confetti: 'chop chop, taco confetti' },
  remix: { tacos: { min: 10, max: 999 }, tray: { min: 2, max: 9 }, saveKey: 'myOrders', maxSaved: 5 },
  stars: { two: '10 or more leftover signs right the first time', three: 'packed the big order in 12 packs or fewer' },
};
// Built-in lines for a wrong sign whose config line does not fit this customer (spec §6: the model, then Tally).
const WRONG_FIT = { wrongLeave: ['more', 'split'], wrongCount: ['more', 'leave'] };
const MEANS_LINE = {
  more: 'They need every taco carried. Look for "all" or "every".',
  leave: 'This customer only takes full trays. Look for "full".',
  count: 'They asked about the tacos left over. Look for "left".',
  split: 'This customer wants every bit shared. Look for "share".',
};
const REMIX_Q = {
  more: 'I\'m carrying all {tacos} tacos. How many trays?',
  leave: 'I only sell full trays. How many trays can I sell?',
  count: 'How many tacos are left over after the full trays?',
  split: 'We {tray} friends share all {tacos} tacos. How much does each of us get?',
};
const KEY_WORDS = /\b(all|every|full|left|share)\b/gi;
const MEANS_WORD = { more: /\b(all|every)\b/i, leave: /\bfull\b/i, count: /\bleft\b/i, split: /\bshare\b/i };

// ── lean screen (?ui=lean, docs/design/11) ──
// The instruction line says the GOAL in plain words, never the keys (owner, Dec 4: the key bar under the game already
// says what each key does). Who the order is for comes from the story; units rename the verb (tickets ride, stickers stick).
const FOR_WHO = [[/skate team/i, 'the skate team'], [/bleachers/i, 'the bleachers'], [/snack cart/i, 'the snack cart'], [/skate party/i, 'the skate party'],
  [/ferry crew/i, 'the ferry crew'], [/marching band/i, 'the marching band'], [/parade/i, 'the parade'], [/night market/i, 'the night market'],
  [/whole midway/i, 'the whole midway'], [/whole city/i, 'the whole city']];
const UNIT_GOAL = { tickets: (n, w) => `Spend ${w}'s ${n} tickets on rides.`, stickers: (n, w) => `Put ${w}'s ${n} stickers on drums.`, cups: (n, w) => `Set ${w}'s ${n} cups on tables.` };
const NUM_WORD = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
// Guided orders: Tally's tip without the key names (the glowing key shows which one).
const LEAN_GUIDED = {
  'Tap the ONES pad until the pile is gone. Then SERVE.': 'One tray at a time, until the pile is gone.',
  'Pack until a tray won\'t fill. Serve, then tap COUNT THEM.': 'Pack until a tray won\'t fill.',
  'Tap the TENS pad to pack 10 trays at once. Finish with ONES.': 'Pack 10 trays at once. Then finish one by one.',
  'Tap HUNDREDS for 100 trays. Then try TENS, then ONES.': 'Pack 100 trays at once. Then try 10, then 1.',
};
// The instruction line for each choice (≤ 8 words); the story goes to Tally's balloon.
const LEAN_ASK = { equation: 'Which equation fits the order?', predict: 'Is Static really done?', remixQ: 'Which question will your friend answer?' };
// Balloon lines over 12 words get a short twin here (stage25d leanLine); the bot run must leave window.__leanLong empty.
// (Empty: the lines themselves were rewritten to ≤ 12 words in the Dec 5 wording pass, so both screens read the same.)
const LEAN_SAY = {};
// Small pictures on the keys: what each one does (a pallet of 100, a stack of 10, one tray, back to the pile, the bell).
const KP = (body) => `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true"><g stroke="${INK}" stroke-width="2.4" stroke-linejoin="round">${body}</g></svg>`;
const KEY_PICS = {
  h: KP(`<rect x="3" y="27" width="28" height="5" rx="1" fill="#c98a4b"/><rect x="5" y="5" width="24" height="22" rx="2" fill="#ff5068"/><path d="M5 10h24M5 15h24M5 20h24" fill="none" stroke-width="1.6"/><rect x="5" y="13" width="24" height="5" fill="#35dc8a"/>`),
  t: KP(`<rect x="6" y="25" width="22" height="5" rx="1.5" fill="#ff5068"/><rect x="6" y="19" width="22" height="5" rx="1.5" fill="#ff5068"/><rect x="6" y="13" width="22" height="5" rx="1.5" fill="#ff5068"/><rect x="6" y="7" width="22" height="5" rx="1.5" fill="#ff5068"/><path d="M10 7a4 3 0 0 1 7 0M17 7a4 3 0 0 1 7 0" fill="#ffd21a"/>`),
  o: KP(`<path d="M3 21h28l-3 7H6z" fill="#ff6a13"/><path d="M8 21a5 5 0 0 1 9 0zM17 21a5 5 0 0 1 9 0z" fill="#ffd21a"/>`),
  back: KP(`<path d="M5 26h24l-2 5H7z" fill="#ffffff"/><path d="M26 19c0-8-6-12-14-11" fill="none" stroke-width="3.2" stroke-linecap="round"/><path d="M14 3l-5 5 6 4z" fill="${INK}"/>`),
  serve: KP(`<rect x="4" y="25" width="26" height="5" rx="2" fill="#e8112d"/><path d="M7 25a10 10 0 0 1 20 0z" fill="#ffd21a"/><circle cx="17" cy="12" r="2.4" fill="#ffd21a"/>`),
};

// ── sound (docs/design/09-MUSIC-AND-SOUND.md) ──
// The kit already plays each rail key's note, the card stingers and the focus bed (game0…game4 by level). The game
// adds bank sounds (sfx.play) and its own signature recipes, built in the doc's style (§3.1): a bright transient + a
// tuned body in the music's key, varied every play, rate-limited (never queued), skipped when sound is off. They go to
// the shared engine's feedback bus, so they sit in the same mix as the bank (no limiter on their transients).
// voice(name, minGapSeconds, fn(E), delaySeconds = 0); E: T(tone) N(noise) hz(midi) sc(degree) pen(degree) rv(pct).
function makeVoice(sfx) {
  const last = {};
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  return (name, gap, fn, delay = 0) => {
    try {
      const e = sfx.engine;
      if (!e || sfx.muted || e.muted) return false;
      const c = e.ready(), B = c && e.buses;
      if (!B || !B.cat) return false;
      const t = c.currentTime + 0.002 + Math.max(0, delay);
      if (last[name] != null && Math.abs(t - last[name]) < gap) return false;
      last[name] = t;
      const dest = B.cat.feedback, v = e.rv(0.06);
      fn({ v, rv: e.rv, rand: e.rand, hz, sc: e.sc, pen: e.pen,
        T: (p) => e.tone(dest, t + (p.at || 0), { ...p, g: (p.g || 0) * v }),
        N: (p) => e.noise(dest, t + (p.at || 0), { ...p, g: (p.g || 0) * v }) });
      return true;
    } catch (_) { return false; }
  };
}

/**
 * The quiet board mat (docs/design/13 §9b), the same in every lesson game that prints a mat: the overworld's solder
 * mask at mat size. Two tones of the mat's own color in a big checker and a few thin traces ending in vias, low
 * contrast (the cast and the pads stay the loudest things). g = 2D canvas, w × h in px, px = px per world unit.
 * o = { base, trace, r: corner radius px, ground: the color round the corners (else they print black), rim: an
 * optional clip-color rim, rimW, seed, checker: false for no checker (a mat under a counting lesson) }.
 */
function quietMat(g, w, h, px, o) {
  const cell = 3 * px;
  if (o.ground) { g.fillStyle = o.ground; g.fillRect(0, 0, w, h); }
  g.save();
  g.beginPath(); g.roundRect(0, 0, w, h, o.r || 0); g.clip();
  g.fillStyle = o.base; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.16; g.fillStyle = o.trace;
  if (o.checker !== false) for (let i = 0; i * cell < w; i++) for (let j = 0; j * cell < h; j++) if ((i + j) & 1) g.fillRect(i * cell, j * cell, cell, cell);
  let s = (o.seed || 7) >>> 0; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  g.globalAlpha = 0.5; g.strokeStyle = o.trace; g.lineWidth = Math.max(1.5, 0.1 * px); g.lineCap = 'round'; g.lineJoin = 'round';
  const n = Math.max(3, Math.round((w * h) / (px * px) / 80));
  for (let k = 0; k < n; k++) {
    const x = px + R() * (w - 6 * px), y = px + R() * (h - 2 * px), a = px * (1.5 + R() * 2.5), b = px * (1 + R() * 2);
    const d = (y > h / 2 ? -1 : 1) * px * (0.6 + R() * 0.6);
    const pts = [[x, y], [x + a, y], [x + a + Math.abs(d), y + d], [x + a + Math.abs(d) + b, y + d]];
    g.beginPath(); pts.forEach(([X, Y], i) => (i ? g.lineTo(X, Y) : g.moveTo(X, Y))); g.stroke();
    for (const [X, Y] of [pts[0], pts[3]]) { g.fillStyle = o.base; g.beginPath(); g.arc(X, Y, 0.2 * px, 0, 7); g.fill(); g.stroke(); }
  }
  g.restore();
  if (o.rim) { const lw = o.rimW || 0.4 * px, i = lw / 2 + 2; g.strokeStyle = o.rim; g.lineWidth = lw; g.beginPath(); g.roundRect(i, i, w - 2 * i, h - 2 * i, Math.max(0, (o.r || 0) - i)); g.stroke(); }
}

export function mount(root, ctx) {
  const { kit } = ctx;
  const { keys, sfx, hud } = kit;
  const C = Object.assign({}, FALLBACK, ctx.config || {});
  const lines = Object.assign({}, FALLBACK.feedbackLines, C.feedbackLines || {});
  const caps = Object.assign({}, FALLBACK.captions, C.captions || {});
  const hintsCfg = C.hints || {};
  const pads = Object.assign({}, FALLBACK.pads, C.pads || {});
  const signCfg = {};
  for (const s of (pads.signs || FALLBACK.pads.signs)) signCfg[s.id] = s;
  const levels = (Array.isArray(C.levels) && C.levels.length && C.levels[0].items ? C.levels : FALLBACK.levels);
  const remixCfg = Object.assign({}, FALLBACK.remix, C.remix || {});
  const isRemix = ctx.mode === 'remix';
  const rm = () => !!kit.reducedMotion;
  const easyUrl = !!new URLSearchParams(window.location.search).get('easy');
  const EASY = () => !!(kit.settings.easyInput || easyUrl);
  const qTitle = (ctx.quest && ctx.quest.title) || meta.title;
  const rng = kit.rng(C.seed != null ? 'taco-trays-' + C.seed : 'taco-trays');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // ── stage ──
  const LEAN = kit.ui === 'lean';                    // the lean screen (?ui=lean, docs/design/11)
  const LEAN_CAM = { fov: 24, tilt: 31, target: [0.6, 2.0, 0.8], fit: [35.5, 16.4], sway: 0.15 };
  const RAIL = [
    { key: 'space', label: 'SIGN', color: '#e8112d' },
    { key: 'left', label: 'HUNDREDS', color: '#ffd21a' }, { key: 'up', label: 'TENS', color: '#ffd21a' }, { key: 'right', label: 'ONES', color: '#ffd21a' },
    { key: 'down', label: 'TAKE BACK', color: '#ffffff' }, { key: 'click', label: 'SERVE', color: '#8ec640' },
  ];
  const S = createStage25d(root, kit, {
    frame: '#ff6a13', frameDark: '#8f2f00', frameInk: '#1f1a2e',   // math = orange clip (brand.css --path-math)
    label: 'Tally\'s taco stand on the Angle Park midway at dusk: a mountain of toy tacos on the counter, a conveyor, and a tray cart under a scoreboard',
    rail: RAIL,
    scanKeys: () => scanKeys(),
    transport: [{ key: 'f', label: 'HINT' }, { key: 'g', label: 'MENU' }],
    // playtest 3: TACOS LEFT lives on the pile card and TRAYS on the scoreboard, so the strip keeps only PACKS.
    // Lean: no chips during play; these three are the level's numbers, shown on the level-clear card (docs/design/11).
    hud: LEAN ? [{ id: 'orders', label: 'ORDERS', value: 0 }, { id: 'first', label: 'SIGNS FIRST TRY', value: '' }, { id: 'packs', label: 'PACKS', value: 0 }]
      : [{ id: 'packs', label: 'PACKS', value: 0 }],
    camera: LEAN ? LEAN_CAM : { fov: 24, tilt: 31, target: [0.6, 2.3, 0.8], fit: [35.5, 17.4], sway: 0.2 },
    lean: true,                     // no face on the instruction line: Tally already stands in the scene (owner, Dec 4: one face, one place)
  });
  const T = S.THREE;
  /** A word shouted into the scene. Lean (doc 12): none; the world reacts, and the seats, the plate or a balloon already say it. */
  const shout = (...a) => (S.lean ? null : S.shout(...a));
  // lean: the customer steps up at the LEFT end of the counter, by the plate with the leftovers (the pile is gone by
  // then, so the balloon has open air above it and never covers the tray cart or its scoreboard)
  const CUP = S.lean ? [-12.4, 0, 7.3] : CUST;
  const QPOS_LEAN = (k) => [-2.2 + k * 2.9, 0, 9.5 + (k % 2) * 0.3];
  if (kit.el) kit.el.classList.add('tt-on');
  // Juice limits (docs §4 classroom-calm rules): shake ≤ 4 px, at most once per 500 ms, never on a wrong answer;
  // hit-stop 40–80 ms on successes only, off with "Less motion" and "Slower".
  let lastShake = -9;
  const shake = (px) => { if (S.time - lastShake < 0.5) return; lastShake = S.time; S.bump(Math.min(4, px)); };
  const hitStop = (ms) => { if (!S.reducedMotion && !(kit.settings && kit.settings.slower)) S.hitPause(Math.max(40, Math.min(80, ms))); };
  // ── this game's sounds ──
  const voice = makeVoice(sfx);
  const audNow = () => (sfx.engine ? sfx.engine.now : 0);
  // PACK: a tray packs with a thunk whose weight says its place. ONES is a light cardboard clack (high), TENS a
  // thunk (middle), HUNDREDS a big pallet KA-THUNK (low, with a box boom and a second bounce).
  function sndPack(kind) {
    voice('pack', 0.04, (E) => {
      const r = E.rv(0.06), deg = kind === 'h' ? 0 : kind === 't' ? 4 : 7, m = E.hz(E.sc(deg)), big = kind === 'h' ? 1 : kind === 't' ? 0.7 : 0.45;
      E.N({ d: 0.012, g: 0.28, filt: [{ type: 'hp', f: 1300 * r }, { type: 'lp', f: 6000 }] });                       // cardboard edge
      E.T({ type: 'triangle', f: (kind === 'o' ? 420 : 300) * r, f1: (kind === 'o' ? 300 : 175) * r, pt: 0.04, a: 0.001, d: 0.06 + 0.05 * big, g: 0.16 + 0.1 * big });
      E.N({ color: 'brown', d: 0.04 + 0.05 * big, g: 0.12 + 0.18 * big, filt: { type: 'lp', f: 700 } });            // the box
      E.T({ at: 0.01, f: m, a: 0.001, d: 0.16 + 0.1 * big, g: 0.12 }); E.T({ at: 0.01, f: m * 4, a: 0, d: 0.04, g: 0.05 });
      if (kind === 'h') { E.T({ at: 0.09, type: 'triangle', f: 260 * r, f1: 170 * r, pt: 0.04, a: 0.001, d: 0.07, g: 0.14 }); E.N({ at: 0.09, color: 'brown', d: 0.05, g: 0.14, filt: { type: 'lp', f: 600 } }); }
    });
  }
  // Ten trays snap into a ten-block (or ten blocks into a pallet): the clip bite and a bloom that rises with the place.
  function sndBlockSnap(kind) {
    sfx.play('snap');
    voice('blockSnap', 0.05, (E) => {
      const up = kind === 'h' ? 2 : 1, a = E.hz(E.pen(2 + up, 1)), b = E.hz(E.pen(4 + up, 1));
      E.T({ at: 0.03, f: a, a: 0.001, d: 0.2, g: 0.13 }); E.T({ at: 0.03, f: a * 4, a: 0, d: 0.04, g: 0.05 });
      E.T({ at: 0.1, f: b, a: 0.001, d: 0.42, g: 0.15 }); E.T({ at: 0.1, f: b * 2.76, a: 0.001, d: 0.14, g: 0.035 });
    });
  }
  // A pack too big for the pile: a soft ratchet "grrrk" that gives up (never a buzzer), then the spring BOING.
  const sndGrrk = () => voice('grrk', 0.25, (E) => {
    for (let k = 0; k < 4; k++) E.N({ at: k * 0.035, d: 0.012, g: 0.16 - k * 0.025, filt: { type: 'bp', f: 900 - k * 90, q: 2.2 } });
    E.T({ type: 'triangle', f: 300, f1: 230, pt: 0.14, a: 0.002, d: 0.16, g: 0.12 });
  });
  const sndBoing = () => voice('boing', 0.3, (E) => {
    E.T({ type: 'triangle', f: 190, f1: 540, pt: 0.07, a: 0.002, d: 0.45, g: 0.18, vib: { rate: 22, cents: 140, decay: 0.4 } });
    E.T({ f: 380, f1: 1080, pt: 0.07, a: 0.002, d: 0.25, g: 0.04 });
  });
  // The pile pours in: tacos tumble onto the counter (a soft papery slide with little shell taps).
  const sndTumble = (sec = 0.45) => voice('tumble', 0.2, (E) => {
    E.N({ color: 'pink', a: 0.04, h: sec * 0.3, d: sec * 0.7, g: 0.06, filt: { type: 'bp', f: 1400, f1: 2400, ft: sec, q: 0.8 } });
    for (let k = 0; k < 7; k++) E.N({ at: k * (sec / 7) + E.rand() * 0.03, d: 0.012, g: 0.1, filt: { type: 'bp', f: 1700 + E.rand() * 1200, q: 1.6 } });
  });
  // Leftovers plop onto the plate, one soft plop each, stepping up the scale, so you hear how many are left.
  function sndPlops(r, step, delay) {
    for (let k = 0; k < Math.min(r, 6); k++) voice('plop', 0.03, (E) => {
      const f = E.hz(E.pen(k + 3));
      E.T({ f: f * 1.35, f1: f, pt: 0.03, a: 0.001, d: 0.12, g: 0.17 }); E.T({ f: f * 2, a: 0.001, d: 0.05, g: 0.04 });
      E.N({ color: 'pink', d: 0.025, g: 0.12, filt: { type: 'lp', f: 1500 } });
    }, delay + k * step);
  }
  // The tray cart rolls: wheels hum and the trays rattle a little.
  const sndCart = (sec) => voice('cart', 0.2, (E) => {
    E.N({ color: 'pink', a: 0.05, h: Math.max(0, sec - 0.2), d: 0.25, g: 0.06, filt: { type: 'bp', f: 800, f1: 1200, ft: sec, q: 0.9 } });
    for (let k = 0; k < Math.round(sec / 0.09); k++) E.N({ at: k * 0.09 + E.rand() * 0.02, d: 0.008, g: 0.05, filt: { type: 'bp', f: 2600, q: 1.8 } });
  });
  // SPLIT: a knife chops the leftovers on the board (click + woody thunk), n chops.
  function sndChop(n = 2, step = 0.15) {
    for (let k = 0; k < n; k++) voice('chop', 0.06, (E) => {
      const r = E.rv(0.08);
      E.N({ d: 0.008, g: 0.3, filt: { type: 'hp', f: 2600 * r } });
      E.T({ type: 'triangle', f: 340 * r, f1: 230 * r, pt: 0.025, a: 0.001, d: 0.05, g: 0.2 });
      E.N({ color: 'brown', d: 0.03, g: 0.14, filt: { type: 'lp', f: 900 } });
    }, k * step);
  }
  // Static munches: three soft crunchy "nom"s.
  const sndNom = () => { for (let k = 0; k < 3; k++) voice('nom', 0.1, (E) => {
    E.N({ color: 'brown', a: 0.01, d: 0.08, g: 0.2, filt: { type: 'lp', f: 900 } });
    E.N({ d: 0.02, g: 0.07, filt: { type: 'bp', f: 2600 * E.rv(0.2), q: 1.4 } });
  }, k * 0.2); };
  const style = document.createElement('style'); style.textContent = GAME_CSS; S.shell.appendChild(style);
  S.shell.classList.add('tt-shell');
  const own = [];          // textures/materials made here (disposed in destroy)

  // ── Angle Park at dusk: sky wall, ferris wheel, ramps, trees, bunting, balloons ──
  // show less (doc 12, lean): no ramps, trees, ferris wheel, bunting or balloons behind the stand; the sky stays
  if (LEAN) S.backdrop({ trees: false, clouds: 0 });
  else S.backdrop({
    ramps: [{ x: -21, z: -11.5, ry: 0.35, color: '#ff6a13', h: 3.4, w: 7 }, { x: 22.5, z: -12, ry: Math.PI - 0.35, color: '#ffd21a', h: 3.8, w: 7 },
      { x: -5, z: -15.5, ry: 0, color: '#e8112d', h: 3, w: 9 }, { x: 8.5, z: -15.2, ry: Math.PI, color: '#ff6a13', h: 2.8, w: 7 }],
    trees: [[-27, -9], [-19, -16], [20, -17], [27, -8.5]],   // the kit's default count (4): show less
    clouds: 0,
  });
  const skyC = document.createElement('canvas'); skyC.width = 8; skyC.height = 256;
  const skyTex = new T.CanvasTexture(skyC); skyTex.colorSpace = T.SRGBColorSpace; own.push(skyTex);
  const skyMat = new T.MeshBasicMaterial({ map: skyTex });
  const skyWall = new T.Mesh(new T.PlaneGeometry(150, 36), skyMat);
  skyWall.position.set(0, 9, -19);
  S.scene.add(skyWall);
  const starC = document.createElement('canvas'); starC.width = 512; starC.height = 128;
  { const g = starC.getContext('2d'); const r = kit.rng('tt-stars'); g.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { const x = r() * 512, y = r() * 110, s = r() < 0.15 ? 2.4 : 1.2; g.globalAlpha = 0.5 + r() * 0.5; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); } }
  const starTex = new T.CanvasTexture(starC); own.push(starTex);
  const starMat = new T.MeshBasicMaterial({ map: starTex, transparent: true, depthWrite: false, opacity: 0 });
  starMat.visible = false;     // daylight (docs/design/08): no stars, no moon
  const stars = new T.Mesh(new T.PlaneGeometry(150, 14), starMat);
  stars.position.set(0, 12, -18.9);
  S.scene.add(stars);
  const moon = new T.Mesh(new T.CircleGeometry(1.7, 26), new T.MeshBasicMaterial({ color: '#fff3b8' }));
  moon.position.set(-17, 11.5, -18.8);
  moon.visible = false;
  S.scene.add(moon);
  const _ca = new T.Color(), _cb = new T.Color();
  const mix = (a, b, k) => { _ca.set(a); _cb.set(b); _ca.lerp(_cb, Math.max(0, Math.min(1, k))); return '#' + _ca.getHexString(); };
  const SKY = { k: 0 };
  function paintSky(k) {
    // noon (k = 0) → a warm late afternoon (k = 1) as the orders roll out; always daylight like the world
    const g = skyC.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, mix('#39c8ff', '#39c8ff', k)); gr.addColorStop(0.55, mix('#9be7ff', '#d8f6ff', k));
    gr.addColorStop(0.82, mix('#ffd6d0', '#ffd6d0', k)); gr.addColorStop(1, mix('#fff3b8', '#ffe3c2', k));
    g.fillStyle = gr; g.fillRect(0, 0, 8, 256); skyTex.needsUpdate = true;
  }
  function setNight(k) {
    if (rm()) { SKY.k = k; paintSky(k); return; }
    const st = { k: SKY.k };
    kit.tween(st, { k }, 1200, 'inOut');
    const off = S.onFrame(() => { SKY.k = st.k; paintSky(st.k); if (st.k === k) off(); });
  }
  paintSky(0);
  // the ferris wheel (turns slowly: alive at idle)
  const ferris = S.group({ at: [23.5, 9.2, -16.8] });
  const ring = new T.Mesh(new T.TorusGeometry(6.2, 0.22, 6, 40), S.mat('#ff5068'));
  ferris.add(ring);
  const ring2 = new T.Mesh(new T.TorusGeometry(2.0, 0.18, 6, 20), S.mat('#ffd21a'));
  ferris.add(ring2);
  const spokes = S.instanced(S.geo.box(0.14, 12.4, 0.14), S.mat('#ffffff'), 6, { parent: ferris });
  for (let i = 0; i < 6; i++) spokes.set(i, 0, 0, 0, 1, 1, 1, 0, null, 0, (i * Math.PI) / 6);
  spokes.count(6); spokes.commit();
  const gondolas = S.instanced(S.geo.box(1.1, 0.9, 0.9, 0.12), S.mat('#ffffff'), 8, { colors: true });
  const GCOL = ['#35dc8a', '#ffd21a', '#39c8ff', '#8ec640', '#ff6a13', '#35dc8a', '#ff5068', '#ffd21a'];
  for (const sx of [-1.6, 1.6]) { const leg = S.box(0.35, 10, 0.35, { color: '#39c8ff', at: [23.5 + sx * 1.0, 4.6, -16.6] }); leg.rotation.z = sx * 0.2; if (LEAN) leg.visible = false; }
  if (LEAN) ferris.visible = false;
  // the midway path in front, where customers line up: the shared quiet board mat (docs/design/13 §9b)
  S.mat2d(62, 13, (g, w, hh) => quietMat(g, w, hh, 24, { base: '#fff8f6', trace: '#ffd6d0', ground: '#ffe3c2', r: 50, seed: 9 }), { at: [2, 0.02, 9.2], px: 24 });

  // ── the stand: counter, canopy poles, awning, string lights, the taco sign ──
  S.box(34, PY, 12.4, { color: '#ffe3c2', at: [0, PY / 2, -0.7] });
  S.mat2d(33.6, 12.0, (g, w, hh) => quietMat(g, w, hh, 22, { base: '#fff8f6', trace: '#ffe3c2', seed: 4 }), { at: [0, PY + 0.01, -0.7], px: 22 });
  S.mat2d(34, PY, (g, w, hh) => {
    const n = 28; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#35dc8a'; g.fillRect((i * w) / n, 0, w / n + 1, hh); }
    g.fillStyle = '#e8112d'; g.fillRect(0, 0, w, hh * 0.16);
  }, { at: [0, PY / 2, 5.51], upright: true, px: 24 });
  S.box(34.2, 0.22, 0.5, { color: '#ff5068', at: [0, PY + 0.06, 5.55], r: 0.08 });
  for (const sx of [-16.6, 16.6]) {
    S.box(0.6, 8.4, 0.6, { color: '#ffffff', at: [sx, 4.2, -6.6], r: 0.12 });
    for (let k = 0; k < 4; k++) S.box(0.66, 0.5, 0.66, { color: '#e8112d', at: [sx, 1.4 + k * 2, -6.6] });
  }
  S.box(33.8, 0.5, 0.6, { color: '#e8112d', at: [0, 8.2, -6.6], r: 0.1 });
  const awning = S.instanced(S.geo.box(1.42, 1.5, 0.3, 0.05), S.mat('#ffffff'), 24, { colors: true });
  for (let i = 0; i < 24; i++) awning.set(i, -16.3 + i * 1.42, 7.35, -6.3, 1, 1, 1, 0, i % 2 ? '#ffffff' : '#e8112d', -0.35, 0);
  awning.count(24); awning.commit();
  const bulbs = S.instanced(S.geo.sphere(0.24, 8), S.mat('#ffffff', { basic: true }), 22, { colors: true });
  const BULB = Array.from({ length: 22 }, (_, i) => { const u = (i + 0.5) / 22; return [-15.8 + u * 31.6, 6.35 - Math.sin(Math.PI * ((u * 4) % 1)) * 0.55, -6.0]; });
  // the taco sign on top of the canopy (a giant toy taco)
  const shellGeo = (() => {
    const s = new T.Shape(); s.moveTo(-0.42, 0); s.absarc(0, 0, 0.42, Math.PI, 2 * Math.PI, false); s.lineTo(-0.42, 0);
    const g = new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1, curveSegments: 8 });
    g.translate(0, 0.44, -0.1); g.computeVertexNormals(); return g;
  })();
  const fillGeo = S.geo.box(0.78, 0.13, 0.2, 0.05);
  const signTaco = new T.Mesh(shellGeo, S.mat(SHELL)); signTaco.scale.set(4.2, 4.2, 4.2); signTaco.position.set(0, 8.4, -6.6); S.scene.add(signTaco);
  const signFill = new T.Mesh(fillGeo, S.mat('#8ec640')); signFill.scale.set(4.3, 4.2, 4.2); signFill.position.set(0, 8.4 + 0.5 * 4.2, -6.6); S.scene.add(signFill);
  if (LEAN) { signTaco.visible = false; signFill.visible = false; }   // show less: the giant taco sign sat cut off at the top edge
  // bunting between the back trees, balloons at the corners (alive at idle)
  const flags = S.instanced(S.geo.cone(0.42, 0.9, 3), S.mat('#ffffff'), 44, { colors: true });
  const strings = [[[-27, 5.4, -9], [-14, 6.0, -12]], [[-14, 6.0, -12], [3, 6.1, -14.5]], [[3, 6.1, -14.5], [15, 6.0, -13]], [[15, 6.0, -13], [27, 5.4, -8.5]]];
  function stepBunting(t) {
    let n = 0;
    strings.forEach(([a, b], si) => {
      for (let k = 1; k < 11; k++) {
        const u = k / 11, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u - Math.sin(Math.PI * u) * 1.6, z = a[2] + (b[2] - a[2]) * u;
        flags.set(n++, x, y - 0.45, z, 1, 1, 0.25, rm() ? 0 : Math.sin(t * 2.4 + k) * 0.25, S.colors[(k + si) % 6], Math.PI, 0);
      }
    });
    flags.count(n); flags.commit();
  }
  const balloons = S.instanced(S.geo.sphere(0.9, 12), S.mat('#ffffff'), 4, { colors: true });
  const BAL = [[-22.5, 4.4, -5.5, '#ff5068'], [-20.6, 3.7, -7.4, '#ffd21a'], [21.0, 4.6, -7, '#35dc8a'], [22.9, 3.9, -5.2, '#39c8ff']];
  function stepBalloons(t) {
    BAL.forEach(([x, y, z, c], k) => balloons.set(k, x + (rm() ? 0 : Math.sin(t * 0.7 + k) * 0.3), y + (rm() ? 0 : Math.sin(t * 1.3 + k * 2) * 0.35), z, 1, 1.2, 1, 0, c));
    balloons.count(BAL.length); balloons.commit();
  }
  if (!LEAN) for (const [x, y, z] of BAL) S.cyl(0.03, 0.03, y, { color: '#ffffff', at: [x, y / 2, z], seg: 4 });

  // ── props on the counter: napkin dispenser (Static's hideout), plate, bell ──
  S.box(1.7, 1.5, 0.9, { r: 0.18, color: '#39c8ff', at: [NAPKIN[0], PY + 0.75, NAPKIN[2]] });
  S.box(1.2, 0.5, 0.6, { r: 0.1, color: '#ffffff', at: [NAPKIN[0], PY + 1.6, NAPKIN[2]] });
  const plateG = S.group({ at: [PLATE[0], PY, PLATE[2]] });
  S.cyl(1.95, 1.95, 0.08, { color: '#ffd21a', parent: plateG, at: [0, 0.04, 0], seg: 24 });
  S.cyl(1.8, 1.5, 0.16, { color: '#ffffff', parent: plateG, at: [0, 0.12, 0], seg: 24 });
  S.blob(plateG, { r: 2.0 });
  const bellG = S.group({ at: [1.6, PY, 3.9] });
  S.cyl(0.75, 0.85, 0.2, { color: '#e8112d', parent: bellG, at: [0, 0.1, 0], seg: 16 });
  const bellDome = S.sphere(0.62, { color: '#ffd21a', parent: bellG, at: [0, 0.2, 0], seg: 14, sy: 0.8 });
  S.sphere(0.13, { color: '#ffd21a', parent: bellG, at: [0, 0.75, 0], seg: 8 });

  // ── the conveyor ──
  const beltLen = BELT.x1 - BELT.x0;
  for (const lx of [BELT.x0 + 0.6, BELT.x1 - 0.6]) S.box(0.4, BELT.y - PY, 1.4, { color: '#39c8ff', at: [lx, PY + (BELT.y - PY) / 2 - 0.15, BELT.z] });
  const beltG = S.group({ at: [(BELT.x0 + BELT.x1) / 2, BELT.y - 0.15, BELT.z] });
  S.box(beltLen + 0.6, 0.3, 2.0, { color: '#3f444b', parent: beltG, r: 0.12 });
  S.box(beltLen + 0.7, 0.36, 0.18, { color: '#ffd21a', parent: beltG, at: [0, 0.12, -1.06] });
  S.box(beltLen + 0.7, 0.36, 0.18, { color: '#ffd21a', parent: beltG, at: [0, 0.12, 1.06] });
  const slats = S.instanced(S.geo.box(0.16, 0.05, 1.8), S.mat('#6f757c'), 12, { parent: beltG });
  const BLT = { off: 0, run: 0, shake: 0 };
  // the jam spring (toy: a 100-pack jams with a cartoon spring)
  const springG = S.group({ at: [BELT.x0 + 0.8, BELT.y, BELT.z] });
  const coil = S.instanced(S.geo.cyl(0.42, 0.42, 0.09, 12), S.mat('#9be7ff'), 6, { parent: springG });
  const springHead = S.sphere(0.45, { color: '#e8112d', parent: springG, seg: 10 });
  const SPR = { k: 0 };
  springG.visible = false;

  // ── the tray cart ──
  const cartG = S.group({ at: [CART_X, 0, CART_Z] });
  S.box(11.4, 0.34, 5.6, { r: 0.1, color: '#8a5a2b', parent: cartG, at: [0, CART_TOP - 0.17, 0] });
  const zones = S.instanced(S.geo.box(1, 0.06, 1), S.mat('#ffffff'), 3, { colors: true, parent: cartG });
  zones.set(0, -3.6, CART_TOP + 0.02, 0, 3.5, 1, 5.2, 0, ZONE_MAT.h); zones.set(1, 0.85, CART_TOP + 0.02, 0, 4.7, 1, 5.2, 0, ZONE_MAT.t); zones.set(2, 4.35, CART_TOP + 0.02, 0, 1.9, 1, 5.2, 0, ZONE_MAT.o);
  zones.count(3); zones.commit();
  const wheels = S.instanced(S.geo.cyl(0.36, 0.36, 0.3, 10), S.mat(INK), 4, { parent: cartG });
  const handle = S.box(0.2, 1.6, 0.2, { color: '#e8112d', parent: cartG, at: [5.9, CART_TOP + 0.6, 0] });
  S.box(0.24, 0.24, 2.8, { color: '#e8112d', parent: cartG, at: [5.9, CART_TOP + 1.35, 0], r: 0.1 });
  void handle;
  const CART = { ox: 0, spin: 0, wob: 0 };
  const T0X = -0.6, OX = 4.35;
  const traysBody = S.instanced(S.geo.box(1.3, 0.16, 1.5, 0.05), S.mat('#ffffff'), 140, { colors: true });
  const traysLoaf = S.instanced(S.geo.box(1.1, 0.15, 1.28, 0.06), S.mat('#ffffff'), 140, { colors: true });
  const palletTex = (() => {
    const c = document.createElement('canvas'); c.width = 96; c.height = 160;
    const g = c.getContext('2d');
    for (let k = 0; k < 10; k++) { const y = k * 16; g.fillStyle = '#ff5068'; g.fillRect(0, y, 96, 9); g.fillStyle = SHELL; g.fillRect(0, y + 9, 96, 7); g.fillStyle = 'rgba(31,26,46,.55)'; g.fillRect(0, y + 15, 96, 1.5); }
    g.fillStyle = 'rgba(31,26,46,.45)'; for (let x = 19; x < 96; x += 19.2) g.fillRect(x, 0, 2, 160);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; own.push(t); return t;
  })();
  const palletBase = S.instanced(S.geo.box(2.6, 0.22, 2.6, 0.04), S.mat('#c98b4a'), 8);
  const palletBody = S.instanced(S.geo.box(2.4, 3.0, 2.4), new T.MeshToonMaterial({ map: palletTex }), 8, { colors: true });
  const palletWrap = S.instanced(S.geo.box(2.5, 3.08, 2.5, 0.16), S.mat('#fff8f6', { transparent: true, opacity: 0.35 }), 8);
  const palletBand = S.instanced(S.geo.box(2.54, 0.3, 2.54), S.mat('#35dc8a'), 8, { colors: true });
  const miniCart = S.box(2.4, 0.3, 1.6, { r: 0.08, color: '#8a5a2b' }); miniCart.visible = false;

  // ── tacos: one instanced shell + one instanced filling (pile, flyers, plate) ──
  const tacoShell = S.instanced(shellGeo, S.mat('#ffffff'), PILE_CAP + FLY_CAP + PLATE_CAP, { colors: true });
  const tacoFill = S.instanced(fillGeo, S.mat('#ffffff'), PILE_CAP + FLY_CAP + PLATE_CAP, { colors: true });
  // the other piles of level 5 (tickets, stickers, cups), made when needed
  const unitMeshes = {};
  function unitMesh(u) {
    if (unitMeshes[u]) return unitMeshes[u];
    const geo = u === 'tickets' ? S.geo.box(0.72, 0.07, 0.42, 0.02) : u === 'stickers' ? S.geo.cyl(0.32, 0.32, 0.07, 14) : S.geo.cyl(0.26, 0.19, 0.48, 10);
    unitMeshes[u] = S.instanced(geo, S.mat('#ffffff'), PILE_CAP + FLY_CAP + PLATE_CAP, { colors: true });
    return unitMeshes[u];
  }
  const UNIT_COL = { tickets: ['#ff5068', '#ffd6d0', '#ffd21a'], stickers: ['#35dc8a', '#ffd21a', '#39c8ff', '#8ec640', '#ff6a13'], cups: ['#ffffff', '#fff8f6', '#ffd6d0'] };
  const LOAF_COL = { tacos: SHELL, tickets: '#ffd6d0', stickers: '#35dc8a', cups: '#ffffff' };
  // pile slots: a cone-shaped mound, so any prefix of the list is a smaller mound (tacos come off the top)
  const slots = [];
  {
    const r = kit.rng('tt-pile');
    for (let k = 0; k < 10; k++) {
      for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) {
        const x = (i + (j % 2 ? 0.5 : 0) + (k % 2 ? 0.25 : 0)) * 1.08, z = j * 0.86 + (k % 2 ? 0.4 : 0);
        const rho = Math.hypot(x, z * 1.1);
        if (rho > 5.0) continue;
        const y = k * 0.55;
        slots.push({ x: x + (r() - 0.5) * 0.25, y, z: z + (r() - 0.5) * 0.25, key: y + rho * 0.85 + r() * 0.08, ry: r() * 6.28, rx: (r() - 0.5) * 0.5, c: (r() * 3) | 0 });
      }
    }
    slots.sort((a, b) => a.key - b.key);
    slots.length = Math.min(slots.length, PILE_CAP);
  }
  const PL = { shown: 0, s: 1, wob: 0, top: 0 };

  // ── characters ──
  const tally = S.sprite({ cast: 'tally', mood: 'happy', height: 3.9, at: TALLY_HOME });
  S.blob(tally.obj, { r: 0.9 });
  const stat = S.sprite({ cast: 'static', mood: 'happy', height: 1.5, at: STATIC_HOME });
  S.blob(stat.obj, { r: 0.55 });
  const R = { x: TALLY_HOME[0], z: TALLY_HOME[2], tx: TALLY_HOME[0], lean: 0 };
  const SP = { x: STATIC_HOME[0], y: STATIC_HOME[1], z: STATIC_HOME[2], sunk: 0.5, busy: false, home: STATIC_HOME };

  // customers: billboard sprites drawn here (Memo is the cast's Memo)
  function drawKid(g, W, H, mood, o) {
    const cx = W / 2, s = W / 256;
    g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 6 * s;
    const blob = (x, y, w, h, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.fill(); g.stroke(); };
    // legs + shoes
    g.fillStyle = o.pants; g.beginPath(); g.roundRect(cx - 44 * s, H - 120 * s, 36 * s, 96 * s, 14 * s); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(cx + 8 * s, H - 120 * s, 36 * s, 96 * s, 14 * s); g.fill(); g.stroke();
    blob(cx - 30 * s, H - 22 * s, 30 * s, 14 * s, '#ffffff'); blob(cx + 30 * s, H - 22 * s, 30 * s, 14 * s, '#ffffff');
    // body
    g.fillStyle = o.shirt; g.beginPath(); g.roundRect(cx - 60 * s, H - 222 * s, 120 * s, 118 * s, 40 * s); g.fill(); g.stroke();
    // arms
    blob(cx - 66 * s, H - 160 * s, 18 * s, 40 * s, o.shirt); blob(cx + 66 * s, H - 160 * s, 18 * s, 40 * s, o.shirt);
    if (o.noHead) { if (o.prop) o.prop(g, cx, H, s); return; }
    // head
    blob(cx, H - 268 * s, 58 * s, 56 * s, o.skin);
    // hair
    g.fillStyle = o.hair; g.beginPath(); g.ellipse(cx, H - 296 * s, 60 * s, 34 * s, 0, Math.PI, 2 * Math.PI); g.fill(); g.stroke();
    if (o.cap) { g.fillStyle = o.cap; g.beginPath(); g.ellipse(cx, H - 304 * s, 58 * s, 30 * s, 0, Math.PI, 2 * Math.PI); g.fill(); g.stroke(); g.beginPath(); g.roundRect(cx - 4 * s, H - 312 * s, 76 * s, 16 * s, 8 * s); g.fill(); g.stroke(); }
    // face
    const ey = H - 268 * s;
    const wide = mood === 'surprised' ? 1.35 : 1;
    for (const ex of [-20, 20]) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(cx + ex * s, ey, 11 * s * wide, 13 * s * wide, 0, 0, 7); g.fill(); g.lineWidth = 4 * s; g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(cx + ex * s + 2 * s, ey + 2 * s, 6 * s, 0, 7); g.fill(); }
    g.lineWidth = 5 * s; g.beginPath();
    if (mood === 'surprised') { g.fillStyle = INK; g.ellipse(cx, ey + 30 * s, 9 * s, 12 * s, 0, 0, 7); g.fill(); }
    else if (mood === 'puzzled') { g.moveTo(cx - 16 * s, ey + 32 * s); g.lineTo(cx + 16 * s, ey + 26 * s); g.stroke(); g.beginPath(); g.moveTo(cx + 8 * s, ey - 26 * s); g.lineTo(cx + 30 * s, ey - 20 * s); g.stroke(); }
    else { g.arc(cx, ey + 18 * s, 18 * s, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
    g.fillStyle = 'rgba(255,95,162,.45)'; g.beginPath(); g.ellipse(cx - 36 * s, ey + 18 * s, 9 * s, 6 * s, 0, 0, 7); g.ellipse(cx + 36 * s, ey + 18 * s, 9 * s, 6 * s, 0, 0, 7); g.fill();
    g.lineWidth = 6 * s;
    if (o.prop) o.prop(g, cx, H, s);
  }
  const LOOKS = {
    Pip: { shirt: '#2ee6e6', pants: '#5b0ecc', skin: '#c98a5e', hair: '#3a2416', cap: '#ff8a1e',
      prop: (g, cx, H, s) => { g.fillStyle = '#ff5fa2'; g.beginPath(); g.roundRect(cx + 54 * s, H - 250 * s, 30 * s, 150 * s, 14 * s); g.fill(); g.stroke(); g.fillStyle = '#ffcf33'; for (const y of [-232, -122]) { g.beginPath(); g.arc(cx + 92 * s, H + y * s, 10 * s, 0, 7); g.fill(); g.stroke(); } } },
    Tambor: { shirt: '#ff8a1e', pants: '#1f6f8b', skin: '#8d5a3b', hair: '#1f1a2e',
      prop: (g, cx, H, s) => { g.fillStyle = '#e8112d'; g.beginPath(); g.roundRect(cx - 50 * s, H - 150 * s, 100 * s, 62 * s, 12 * s); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(cx, H - 150 * s, 50 * s, 14 * s, 0, 0, 7); g.fill(); g.stroke(); g.strokeStyle = '#ffcf33'; g.beginPath(); g.moveTo(cx - 44 * s, H - 140 * s); g.lineTo(cx + 44 * s, H - 96 * s); g.moveTo(cx + 44 * s, H - 140 * s); g.lineTo(cx - 44 * s, H - 96 * s); g.stroke(); g.strokeStyle = INK; } },
    Dot: { shirt: '#9a47ff', pants: '#2a2340', skin: '#f2c19a', hair: '#e8112d',
      prop: (g, cx, H, s) => { g.fillStyle = '#ff9fcb'; g.beginPath(); g.arc(cx - 70 * s, H - 150 * s, 30 * s, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(cx - 70 * s, H - 150 * s, 10 * s, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#ff9fcb'; g.beginPath(); g.roundRect(cx - 74 * s, H - 124 * s, 26 * s, 70 * s, 4 * s); g.fill(); g.stroke(); } },
    Kid: { shirt: '#8ec640', pants: '#0080a9', skin: '#e0a878', hair: '#6b3a1e' },
  };
  const custSprites = {};
  function customerSprite(who) {
    const key = /six|friend/i.test(who) ? 'Friends' : who === 'Memo' ? 'Memo' : LOOKS[who] ? who : 'Kid';
    if (custSprites[key]) return custSprites[key];
    let spr;
    if (key === 'Memo') spr = S.sprite({ w: 256, h2: 352, height: 3.5, at: [30, 0, CUST[2]], draw: (g, W, H, mood) => {
      drawKid(g, W, H, mood, { shirt: '#ffd21a', pants: '#3f444b', skin: '#c98a5e', hair: '#1f1a2e', noHead: true,
        prop: (g2, cx, H2, s) => { g2.fillStyle = '#ffffff'; g2.beginPath(); g2.roundRect(cx - 42 * s, H2 - 196 * s, 84 * s, 120 * s, 16 * s); g2.fill(); g2.stroke(); g2.fillStyle = '#e8112d'; g2.beginPath(); g2.arc(cx, H2 - 150 * s, 12 * s, 0, 7); g2.fill(); } });
      drawCast(g, 'memo', mood, W / 2, H - 262 * (W / 256), 168 * (W / 256));
    } });
    else if (key === 'Friends') {
      const kidsLooks = ['Pip', 'Dot', 'Tambor', 'Kid', 'Pip', 'Dot'];
      spr = S.sprite({ w: 512, h2: 256, height: 3.0, at: [30, 0, CUST[2]], draw: (g, W, H, mood) => {
        kidsLooks.forEach((lk, i) => {
          const c = document.createElement('canvas'); c.width = 128; c.height = 168;
          drawKid(c.getContext('2d'), 128, 168, mood, Object.assign({}, LOOKS[lk], { prop: null, shirt: ['#35dc8a', '#39c8ff', '#ff6a13', '#8ec640', '#ff5068', '#ffd21a'][i] }));
          g.drawImage(c, i * 82 + 2, i % 2 ? 98 : 84, 104, 136);
        });
      } });
    } else spr = S.sprite({ w: 256, h2: 352, height: 3.4, at: [30, 0, CUST[2]], draw: (g, W, H, mood) => drawKid(g, W, H, mood, LOOKS[key]) });
    S.blob(spr.obj, { r: key === 'Friends' ? 1.6 : 0.8 });
    const c = { key, spr, x: -30, z: CUST[2], tx: -30, tz: CUST[2], gone: true };
    custSprites[key] = c;
    return c;
  }
  const whoOf = (it, a, k) => {
    if (a && a.who) return a.who;
    const m = /\b(Pip|Memo|Tambor|Dot)\b/.exec(it.story || '');
    if (m) return m[1];
    return ['Pip', 'Dot', 'Tambor', 'Memo'][((it.li || 0) + (it.ii || 0) + (k || 0)) % 4];
  };

  // ── DOM ──
  const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; };
  const orderEl = mk('tt-order', '<div class="tt-order__who"></div><div class="tt-order__t"></div><div class="tt-eq"></div>');
  const orderWho = orderEl.children[0], orderT = orderEl.children[1], eqEl = orderEl.children[2];
  orderEl.style.display = 'none';
  const sayWrap = mk('tt-say', '<div class="s25-bubble tt-tally"><span class="s25-bubble__who">TALLY</span><span class="tt-say__t"></span></div>');
  const bubble = sayWrap.firstChild, sayT = sayWrap.querySelector('.tt-say__t');
  sayWrap.style.display = 'none';
  const signsEl = mk('tt-signs');
  signsEl.style.display = 'none';
  S.view.append(orderEl, sayWrap, signsEl);
  const signEls = {};
  for (const id of SIGN_ORDER) {
    const sc = SIGN[id];
    const el = mk('tt-sign', `<div class="tt-sign__ic">${ICONS[id]}</div><div class="tt-sign__l">${esc((signCfg[id] && signCfg[id].sign) || id.toUpperCase())}</div><div class="tt-sign__k"><span class="s25-key">${S.keycap(sc.key)}</span>${isRemix ? `<span class="s25-key">${sc.remix.toUpperCase()}</span>` : ''}</div>`);
    el.style.setProperty('--c', sc.color);
    signsEl.appendChild(el);
    signEls[id] = el;
  }
  const _v1 = new T.Vector3(), _v2 = new T.Vector3(), _v3 = new T.Vector3(), _v4 = new T.Vector3(), _v5 = new T.Vector3();
  const leftPin = S.pin(mk('tt-left', `${ICON_TACO}<div class="tt-left__b"><span class="tt-left__k">TACOS LEFT</span><span class="tt-left__v">0</span></div>`), () => _v1.set(PILE[0], PY + PL.top * PL.s + 0.7, PILE[2]), { anchor: 'bottom' });
  const leftEl = leftPin.inner, leftK = leftEl.querySelector('.tt-left__k'), leftV = leftEl.querySelector('.tt-left__v');
  const platePin = S.pin('', () => _v2.set(PLATE[0], PY + 0.1, PLATE[2] + 1.55), { cls: 'tt-plate', html: true, anchor: 'top' });
  platePin.show(false);
  const sizePin = S.pin('', () => _v3.set(BELT.x0 + 2.6, BELT.y + 0.9, BELT.z), { cls: 'tt-size', html: true, anchor: 'bottom' });
  sizePin.show(false);
  const seatsEl = mk('tt-seats', `<div class="tt-seats__k">TRAYS</div><div class="tt-seats__row">${['h', 't', 'o'].map((p, k) => `<div class="tt-seat" style="--c:${ZONE[p]}"><b>0</b><small>${['HUNDREDS', 'TENS', 'ONES'][k]}</small></div>`).join('')}</div>`);
  const seatsPin = S.pin(seatsEl, () => _v4.set(CART_X + CART.ox + 0.2, PY + 0.2, CART_Z + 2.9), { anchor: 'top' });
  const seatsK = seatsEl.querySelector('.tt-seats__k');
  const seatB = Array.from(seatsEl.querySelectorAll('.tt-seat b'));
  const countPin = S.pin('', () => _v5.set(CART_X + CART.ox, CART_TOP + 3.4, CART_Z), { cls: 'tt-count', anchor: 'bottom' });
  countPin.show(false);
  const sbub = mk('s25-bubble tt-static', '<span class="s25-bubble__who">STATIC</span><span class="tt-say__t"></span>');
  const sSayT = sbub.lastChild;
  const _sb = new T.Vector3();
  const sBubblePin = S.pin(sbub, () => _sb.set(stat.obj.position.x + 0.3, stat.obj.position.y + 1.9, stat.obj.position.z), { anchor: 'bottom-left', offset: [-10, 7] });   // +7: the name tag's taller top padding grows the bubble downward, not up into the size pill
  sBubblePin.show(false);
  const cbub = mk('s25-bubble tt-cust', '<span class="s25-bubble__who"></span><span class="tt-cust__t"></span>');
  const cWho = cbub.firstChild, cT = cbub.lastChild;
  let custTarget = null;
  S.view.appendChild(cbub);
  // the customer's bubble sits top-right (the tail points down at the window), so it never hides the trays
  const custPin = { show(on) { if (S.lean) return; cbub.style.display = on ? '' : 'none'; cbub.classList.toggle('is-tally', !!(custTarget && custTarget.isTally)); } };
  custPin.show(false);
  const fracPin = S.pin('', [0, 0, 0], { cls: 'tt-frac', html: true, anchor: 'bottom' }); fracPin.show(false);
  // Lean (docs/design/11 "fewer popups"): every text has a home. Tally, Static and the customer talk in balloons with a
  // tail on the speaker (one at a time, S.voice); the division rides on an order ticket clipped to the awning; the
  // order card, the corner bubble and the row of sign cards go (the signs are the keys under the game).
  let tBalPin = null, cBalPin = null, ticketPin = null, estEl = null;
  const _tb = new T.Vector3(), _cbv = new T.Vector3(), _tk = new T.Vector3();
  if (S.lean) {
    sayWrap.remove();
    bubble.classList.add('tt-bal', 'tt-bal--b', 'tt-bal--long');
    tBalPin = S.pin(bubble, () => _tb.set(tally.obj.position.x + 0.4, tally.obj.position.y + 4.0, tally.obj.position.z), { anchor: 'bottom', offset: [0, -52] });
    tBalPin.show(false);
    cbub.classList.add('tt-bal', 'tt-bal--bl', 'tt-bal--long');
    const custHead = () => {
      const c = custTarget && !custTarget.isTally ? custTarget : null;
      if (!c) return _cbv.set(tally.obj.position.x + 0.9, tally.obj.position.y + 4.0, tally.obj.position.z);
      return _cbv.set(c.x + (c.key === 'Friends' ? -1.2 : 0.1), c.spr.obj.position.y + (c.key === 'Friends' ? 3.0 : 3.7), c.z);
    };
    cBalPin = S.pin(cbub, custHead, { anchor: 'bottom-left', offset: [-34, -52] });
    cBalPin.show(false);
    sbub.classList.add('tt-bal', 'tt-bal--bl');
    // the division sits on the tray cart's scoreboard, right above the seats where its answer forms
    const ticketEl = mk('tt-ticket');
    estEl = mk('tt-ticket__est'); estEl.style.display = 'none';
    ticketEl.append(eqEl, estEl);
    seatsEl.insertBefore(ticketEl, seatsEl.firstChild);
    ticketPin = { shown: false, show(on) { this.shown = !!on; ticketEl.style.display = on ? '' : 'none'; } };
    ticketPin.show(false);
  }

  // ── state ──
  const G = {
    phase: 'boot', li: 0, ii: 0, item: null, levelItems: [], tacos: 0, tray: 1, left: 0, trays: 0, packs: [], packCount: 0, askIndex: -1,
    busy: false, queue: [], log: [], completed: false, toyT: 0, toyPresses: 0, toyDone: false, rung: 0, rungAt: -99, idle: 0, jamsRow: 0,
    noHints: false, noHintsNext: false, choice: null, served: false, plateN: 0, lockUntil: 0, wrongs: 0, saidZero: false, ordersDone: 0, totalOrders: 1,
    botJam: {}, botWrong: {}, est: null, finalePacks: null, spicyDone: false, gone: new Set(), sSay: 0, moodT: 0, model: null, inset: null,
    unit: 'tacos', cust: null, fly: [], ghosts: [], ones: [], tens: [], huns: [], shown: [0, 0, 0], maker: null, extra: null, mini: null, gobble: 0,
    poured: false, lvPacks: 0, lvOrders: 0, custHtml: '', askLean: '',
  };
  let run = 0, alive = true;
  const it0 = () => G.item || {};
  const now = () => S.time;

  // words: level 5 renames tacos and trays (tickets and rides, stickers and drums, cups and tables)
  const U = () => { const it = it0(); const many = it.unit || 'tacos'; const g = it.group || 'tray'; return { many, one: many.replace(/s$/, ''), g, gs: g + 's' }; };
  function W(s) {
    const u = U();
    let out = String(s == null ? '' : s);
    if (u.many !== 'tacos') out = out.replace(/\b([Tt])acos\b/g, (m, c) => (c === 'T' ? u.many[0].toUpperCase() + u.many.slice(1) : u.many)).replace(/\b([Tt])aco\b/g, (m, c) => (c === 'T' ? u.one[0].toUpperCase() + u.one.slice(1) : u.one));
    if (u.g !== 'tray') out = out.replace(/\btrays\b/g, u.gs).replace(/\btray\b/g, u.g);
    return out.replace(/\b1 (trays|tacos|rides|tables|drums|tickets|stickers|cups)\b/g, (m, w) => `1 ${w.replace(/s$/, '')}`);
  }
  const L = (key, o) => W(fill(lines[key], o || {}));

  const leanT = (t) => leanLine(t, LEAN_SAY);
  function say(text, mood, ms = 4200) {
    if (S.lean) {
      // one voice at a time (stage25d S.voice): Tally's balloon over her head waits its turn, then fades by itself
      const t = leanT(text);
      if (!t) S.voice.hide('tally');
      else S.voice.say('tally', { on: () => { sayT.textContent = t; tBalPin.show(true); bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new'); },
        off: () => { tBalPin.show(false); custBack(); } }, ms);
      if (mood) setMood(mood);
      if (text) hud.describe(text);
      return;
    }
    sayT.textContent = text || '';
    sayWrap.style.display = text ? '' : 'none';
    bubble.classList.remove('is-new'); void bubble.offsetWidth; bubble.classList.add('is-new');
    if (mood) setMood(mood);
    if (text) hud.describe(text);
  }
  function setMood(m, hold = 2.2) { tally.setMood(m); G.moodT = hold; }
  function staticSay(text, ms = 3200) {
    if (S.lean) {
      const t = leanT(text);
      if (!t) S.voice.hide('static');
      else S.voice.say('static', { on: () => { sSayT.textContent = t; sBubblePin.show(true); }, off: () => { sBubblePin.show(false); custBack(); } }, ms);
      return;
    }
    sSayT.textContent = text || ''; sBubblePin.show(!!text);
    if (text) { const my = ++G.sSay; kit.after(ms, () => { if (G.sSay === my) sBubblePin.show(false); }); }
  }
  // Lean: the customer's question is a balloon on the customer. It stays up while the signs are live; when Tally or
  // Static had the floor for a moment, it comes back by itself (one voice at a time).
  function custShow(html) {
    if (!S.lean) return;
    G.custHtml = html;
    S.voice.say('cust', { on: () => { cT.innerHTML = G.custHtml; cBalPin.show(true); cbub.classList.remove('is-new'); void cbub.offsetWidth; cbub.classList.add('is-new'); }, off: () => cBalPin.show(false) });
  }
  function custHide() { G.custHtml = ''; if (S.lean) S.voice.hide('cust'); }
  function custBack() {
    if (!S.lean) return;
    kit.after(60, () => { if (alive && G.custHtml && (G.phase === 'ask' || G.phase === 'acting') && !S.voice.current) custShow(G.custHtml); });
  }
  /** Lean: the one instruction line: the goal, ≤ 8 words, never the keys. keysToo pulse once in the key bar. */
  function ask(text, keysToo, speak = true) {
    if (!S.lean) return;
    G.askLean = text || '';
    S.instruct(G.askLean, { read: () => sfx.say(G.askLean), keys: keysToo || [], speak });
  }
  function goalLine(it) {
    const n = fmt(it.tacos), u = U(), m = /\b(Pip|Memo|Tambor|Dot)\b/.exec(it.story || '');
    if (UNIT_GOAL[u.many] && m) return UNIT_GOAL[u.many](n, m[1]);
    if (it.type === 'customers') return `Pack ${n} tacos. ${NUM_WORD[(it.ask || []).length] || 'Some'} customers are waiting.`;
    if (m) return `Pack ${n} ${u.many} for ${m[1]}.`;
    const f = FOR_WHO.find(([re]) => re.test(it.story || ''));
    if (f) return `Pack ${n} ${u.many} for ${f[1]}${it.finale || it.spicy ? '!' : '.'}`;
    return `Pack ${n} ${u.many} into ${u.gs} of ${it.tray}.`;
  }
  const askFor = (who) => `Pick the sign that answers ${who === 'Tally' ? 'Tally' : /six|friend/i.test(who) ? 'the friends' : who}.`;

  // ── counters, seats, order card ──
  let lastLeft = null;
  function counters() {
    const u = U();
    const lbl = `${u.many.toUpperCase()} LEFT`;
    if (leftK.textContent !== lbl) { leftK.textContent = lbl; const ic = leftEl.querySelector('svg'); if (ic) ic.style.display = u.many === 'tacos' ? '' : 'none'; }
    leftK.style.display = S.lean && u.many === 'tacos' ? 'none' : '';   // lean: the taco picture already says what the number counts
    leftV.textContent = fmt(G.left);
    S.hud.set('left', fmt(G.left)); S.hud.set('trays', fmt(G.trays)); S.hud.set('packs', S.lean ? G.lvPacks + (G.served ? 0 : G.packCount) : G.packCount);
    if (S.lean) S.progress(it0().finale && (G.phase === 'pack' || G.packCount) && !G.served ? `${G.packCount} ${G.packCount === 1 ? 'pack' : 'packs'}` : null);   // the big order: the pack count is the three-star goal
    if (lastLeft !== null && lastLeft !== G.left) S.hud.flash('left');
    lastLeft = G.left;
    // lean: the tray size lives on the tray scoreboard ("TRAYS · 4 TACOS EACH"); during the model it counts the trays
    // show less (doc 12): the tray size is already in the division above the seats, so the head line is empty except
    // while the model counts the trays ("3 TRAYS OF 6")
    const head = S.lean ? (G.countText || '') : u.gs.toUpperCase();
    if (seatsK.textContent !== head) seatsK.textContent = head;
  }
  function renderSeats(pop) {
    const s = G.shown;
    seatB.forEach((b, k) => {
      const v = String(s[k]);
      if (b.textContent !== v) { b.textContent = v; if (pop) { b.classList.remove('is-pop'); void b.offsetWidth; b.classList.add('is-pop'); } }
      b.classList.toggle('is-zero', s[k] === 0);
    });
  }
  function setOrder(html, who = 'tally') {
    if (S.lean) { orderEl.style.display = 'none'; return; }      // lean: the goal is the instruction line, the division is on the ticket
    orderEl.classList.remove('is-mini');
    orderWho.innerHTML = portrait(who, 'happy', { size: 56 }) + `<span class="tt-order__name">${who === 'static' ? 'STATIC' : who === 'memo' ? 'MEMO' : 'TALLY'}</span>`;
    orderT.innerHTML = html;
    orderEl.style.display = '';
    orderEl.classList.remove('is-new'); void orderEl.offsetWidth; if (!rm()) orderEl.classList.add('is-new');
  }
  function renderEq() {
    const it = it0();
    // a two-step order or an equation-first order keeps its division hidden until the pile is poured (else the ticket
    // would give away the answer to "how many tacos in all?" and to "which equation fits?")
    const early = (it.type === 'multistep' || it.type === 'equation') && !G.poured;
    if (!it.tacos || it.type === 'toy' || G.phase === 'maker' || early) { eqEl.style.display = 'none'; if (ticketPin) ticketPin.show(false); return; }
    eqEl.style.display = '';
    if (ticketPin && !ticketPin.shown) ticketPin.show(true);
    const letter = it.letter ? (nums(it.letter).length ? (/=\s*([a-z])\s*$/i.exec(it.letter) || [])[1] : null) : null;
    const head = `${fmt(it.tacos)} ÷ ${it.tray} =`;
    let html, ok = false;
    if (G.served) {
      const { q, r } = divide(it.tacos, it.tray);
      html = `${letter ? `${letter} = ` : head} ${fmt(q)}${r ? ` R ${r}` : ''}`; ok = true;
    } else html = `${head} <i>${letter || '?'}</i>`;
    if (eqEl.dataset.h !== html) { eqEl.innerHTML = html; eqEl.dataset.h = html; if (ok) { eqEl.classList.remove('is-ok'); void eqEl.offsetWidth; } }
    eqEl.classList.toggle('is-ok', ok);
  }

  // ── rail ──
  const railBtn = (key) => Array.from(S.shell.querySelectorAll('.s25-tool')).find((x) => (x.getAttribute('aria-label') || '').endsWith(`(${S.keycap(key)})`));
  const railEl = S.shell.querySelector('.s25-rail');
  function railSet(key, label, color, off, pic, hide = false) {
    const b = railBtn(key); if (!b) return;
    if (S.lean) {
      // show less (doc 12): a key this moment does not use leaves the bar (never a dashed, empty key); while the scene
      // acts, the keys keep their words and pictures and only dim a little (tt-wait), so the bar never looks broken
      if (b.hidden !== !!hide) b.hidden = !!hide;
      const svg = !hide && pic ? (KEY_PICS[pic] || ICONS[pic] || '') : '';
      let pe = b.querySelector('.tt-kpic');
      if (!pe && svg) { pe = document.createElement('span'); pe.className = 'tt-kpic'; b.insertBefore(pe, b.querySelector('.s25-tool__label')); }
      if (pe && pe.dataset.k !== (svg ? pic : '')) { pe.dataset.k = svg ? pic : ''; pe.innerHTML = svg; pe.hidden = !svg; }
      const l2 = b.querySelector('.s25-tool__label');
      if (l2 && l2.textContent !== label) l2.textContent = label;
      b.setAttribute('aria-label', `${label} (${S.keycap(key)})`);
      if (color) b.style.setProperty('--c', color);
      railOff[key] = !!off;
      S.rail.off(key, !!off);
      return;
    }
    const l = b.querySelector('.s25-tool__label');
    if (l && l.textContent !== label) { l.textContent = label; b.setAttribute('aria-label', `${label} (${S.keycap(key)})`); }
    if (color) b.style.setProperty('--c', color);
    railOff[key] = !!off;
    S.rail.off(key, !!off);
  }
  const railOff = {};             // what setRail greys; guideGlow adds a guided step's turned-back keys on top
  function setRail() {
    const ph = G.phase, it = it0(), u = U();
    const taughtUp = G.li >= 1 || isRemix, taughtLeft = G.li >= 3 || isRemix;
    if (S.lean) railEl.classList.toggle('tt-wait', !G.choice && !['pack', 'toy', 'ask', 'maker'].includes(ph));
    if (ph === 'ask' || (S.lean && ph === 'acting')) {
      // lean: one word per sign key (SPLIT, +1 TRAY, LEAVE, COUNT) with the sign's picture; a sign Static took down and
      // the two packing keys leave the bar while a customer asks
      for (const id of SIGN_ORDER) railSet(SIGN[id].key, SIGN[id].short, SIGN[id].color, G.gone.has(id) || ph !== 'ask', id, S.lean && G.gone.has(id));
      railSet('down', 'TAKE BACK', '#ffd21a', true, null, S.lean); railSet('click', 'SERVE', '#8ec640', true, null, S.lean);
    } else if (G.choice || ph === 'maker') {
      const mk2 = ph === 'maker' && !G.choice;
      const C2 = S.lean ? { '◀ CHOICE': 'BACK', 'CHOICE ▶': 'NEXT' } : {};
      const lb = (x) => (C2[x] != null ? C2[x] : x);
      // lean: SPACE picks (CLICK still does, off the bar: no two keys with the same word); ↑ ↓ leave the bar on a choice
      railSet('space', mk2 ? 'SET' : 'PICK', '#8ec640', false); railSet('left', mk2 ? 'FEWER' : lb('◀ CHOICE'), '#35dc8a', false); railSet('right', mk2 ? 'MORE' : lb('CHOICE ▶'), '#35dc8a', false);
      railSet('up', mk2 ? 'BIGGER' : '—', '#35dc8a', !mk2, null, S.lean && !mk2); railSet('down', mk2 ? 'SMALLER' : '—', '#ffd21a', !mk2, null, S.lean && !mk2); railSet('click', mk2 ? 'SET' : 'PICK', '#8ec640', false, null, S.lean);
    } else {
      const busy = ph !== 'pack' && ph !== 'toy';
      railSet('space', 'SIGN', S.lean ? '#ffffff' : '#ff5068', true, null, S.lean);   // lean: SPACE only answers signs, so it leaves the bar while packing
      // playtest 2: the rail says the words Tally and the seats say (HUNDREDS / TENS / ONES). Lean: a pad not taught yet
      // is not on the bar
      const offL = !taughtLeft && ph !== 'toy', offU = !taughtUp && ph !== 'toy';
      railSet('left', 'HUNDREDS', '#35dc8a', busy || offL, 'h', S.lean && offL);
      railSet('up', 'TENS', '#35dc8a', busy || offU, 't', S.lean && offU);
      railSet('right', 'ONES', '#35dc8a', busy, 'o');
      railSet('down', 'TAKE BACK', '#ffd21a', busy, 'back');
      railSet('click', 'SERVE', '#8ec640', busy, 'serve');
    }
    // lean: the F HINT key shows only while a hint exists
    S.hintKey(!!G.item && G.item.type !== 'toy' && !G.noHints && !G.busy && (ph === 'pack' || ph === 'ask' || !!G.choice));
    guideGlow();
    void it;
  }
  function scanKeys() {
    if (S.lean) { const b = (k) => railBtn(k); return ['left', 'up', 'right', 'down', 'space', 'click'].filter((k) => { const x = b(k); return x && !x.hidden && !x.classList.contains('is-off'); }); }
    if (G.phase === 'ask') return SIGN_ORDER.filter((id) => !G.gone.has(id)).map((id) => SIGN[id].key);
    if (G.choice) return ['left', 'right', 'click'];
    if (G.phase === 'maker') return ['left', 'right', 'up', 'down', 'click'];
    return ['left', 'up', 'right', 'down', 'click'];
  }
  function guideGlow() {
    for (const k of ['space', 'left', 'up', 'right', 'down', 'click']) S.rail.glow(k, false);
    if (G.phase === 'toy') { S.rail.glow(['right', 'up', 'down', 'click', 'left'][G.toyPresses % 5], G.toyPresses < 8); return; }
    const it = it0();
    const k = it.guided && (G.phase === 'pack' || G.phase === 'ask') && !G.busy && !G.choice ? wantKey() : null;
    if (k) S.rail.glow(k, true);
    // a guided step takes only the glowing key (onKey / onSign turn the rest back): the rest grey out in place
    // (playtest 2026-12-19 #1: the bar never offers a key that only answers "Not yet!")
    for (const x of ['space', 'left', 'up', 'right', 'down', 'click']) if (x in railOff) S.rail.off(x, railOff[x] || (!!k && x !== k));
  }

  // ── flow ──
  function start() {
    const my = ++run;
    hud.level(0, 0);
    G.totalOrders = levels.reduce((n, lv) => n + lv.items.filter((d) => d.type !== 'toy' && !d.spicy).length, 0);
    if (isRemix) return remixStart(my);
    if (ctx.level > 1) {
      G.li = Math.min(levels.length - 1, Math.max(0, (ctx.level || 1) - 1)); G.toyDone = true;
      G.ordersDone = levels.slice(0, G.li).reduce((n, lv) => n + lv.items.filter((d) => d.type !== 'toy' && !d.spicy).length, 0);
      setNight(G.ordersDone / Math.max(1, G.totalOrders));
    }
    levelStart(my);
  }
  async function levelStart(my) {
    const lv = levels[G.li];
    G.ii = 0; G.levelItems = lv.items.filter((d) => !d.spicy);
    G.lvPacks = 0; G.lvOrders = 0;
    if (S.lean) { S.voice.clear(); G.custHtml = ''; ask(''); S.progress(null); S.hud.set('orders', 0); S.hud.set('first', ''); S.hud.set('packs', 0); }
    hud.level(G.li + 1, levels.length);
    hud.title(`${qTitle} · ${lv.name}`);
    const first = G.levelItems[0];
    // toy first: no level pips yet, so free play runs at the game0 bed (endToy shows them)
    if (first && first.type === 'toy' && !G.toyDone) { hud.level(0, 0); return itemStart(my); }
    G.phase = 'card'; setRail();
    await S.card({ kind: 'levelIntro', kicker: S.lean ? null : `LEVEL ${G.li + 1} OF ${levels.length}`, title: lv.name, lines: [lv.newIdea || lv.goal || ''],
      keys: [{ key: 'space', label: 'PLAY', primary: true }] });
    if (my !== run) return;
    if (G.levelItems[0] && G.levelItems[0].type === 'toy') G.ii = 1;
    itemStart(my);
  }
  function buildItem(def, li, ii) {
    const it = Object.assign({}, def);
    it.li = li; it.ii = ii; it.id = def.id || `${li + 1}.${ii + 1}`;
    it.ask = (def.ask || []).map((a) => Object.assign({}, a));
    return it;
  }
  function resetCart() { G.ones = []; G.tens = []; G.huns = []; G.ghosts = []; G.shown = [0, 0, 0]; G.extra = null; G.mini = null; G.model = null; renderSeats(false); }
  function setPile(n, pour) {
    // the pile pours in: the counter ticks up while tacos tumble on
    if (!pour || rm()) { PL.shown = Math.min(n, PILE_CAP); return; }
    const st = { k: PL.shown };
    kit.tween(st, { k: Math.min(n, PILE_CAP) }, 520, 'out');
    const off = S.onFrame(() => { PL.shown = Math.round(st.k); if (PL.shown === Math.min(n, PILE_CAP)) off(); });
    sndTumble(0.5);
  }
  async function itemStart(my, opts = {}) {
    const def = opts.def || G.levelItems[G.ii];
    const it = buildItem(def, G.li, G.ii);
    G.item = it;
    G.served = false; G.packs = []; G.packCount = 0; G.askIndex = -1; G.plateN = 0; G.jamsRow = 0; G.saidZero = false; G.wrongs = 0; G.gone = new Set();
    G.rung = 0; G.rungAt = -99; G.idle = 0; G.nopes = 0; G.est = null; G.queue = []; G.busy = false;
    G.noHints = !!G.noHintsNext; G.noHintsNext = false; G.poured = false;
    G.sSay++; hideHelp(); hideSigns(); custPin.show(false); fracPin.show(false); countPin.show(false); platePin.show(false);
    if (S.lean) { S.voice.clear(); G.custHtml = ''; ask('', [], false); } else sBubblePin.show(false);   // lean: the last order's line goes (a choice put back what it found)
    if (G.estEl) { G.estEl.remove(); G.estEl = null; }
    if (estEl) estEl.style.display = 'none';
    custLeaveAll();
    G.unit = it.unit || 'tacos';
    resetCart();
    CART.ox = 0;
    G.tacos = it.tacos || 0; G.tray = it.tray || 1; G.trays = 0;
    const deferPile = it.type === 'multistep' || it.type === 'equation';
    G.left = deferPile ? 0 : G.tacos;
    PL.shown = 0; setPile(G.left, true);
    sizePin.show(!S.lean); seatsPin.show(true); leftPin.show(!S.lean || !deferPile); G.countText = '';   // lean: no "0 left" tag before a two-step pile pours
    sizePin.set(`${ICON_TRAY}${G.tray} ${esc(U().many)} a ${esc(U().g)}`, true);
    counters(); renderEq();
    const scored = G.levelItems.filter((d) => d.type !== 'toy');
    void scored;
    if (it.type === 'toy') return toy(my);
    setOrder(esc(it.story || it.prompt || ''), /^Memo\b/.test(it.story || '') ? 'memo' : 'tally');
    renderEq();
    if (it.story && kit.settings.readAloud && !S.lean) sfx.say(it.story);   // lean: the instruction line reads itself once
    const preChoice = it.type === 'equation' || it.type === 'multistep' || it.twist === 'staticFastWay';
    if (!S.lean || !preChoice) queueCustomers(it);      // lean: the line forms after the choices (the tiles have the floor)
    if (it.type === 'equation') { G.phase = 'busy'; setRail(); if (!S.lean) say('Which equation fits the order? The letter stands for the answer.', 'puzzled'); await kit.after(rm() ? 200 : 700); if (my !== run) return; await equationChoice(it, my); if (my !== run) return; await pourPile(it, my); }
    else if (it.type === 'multistep') { G.phase = 'busy'; setRail(); await multistep(it, my); if (my !== run) return; }
    else if (it.twist === 'staticFastWay') { G.phase = 'busy'; setRail(); ask('Watch Static pack.'); await kit.after(rm() ? 200 : 700); if (my !== run) return; await staticFastWay(it, my); if (my !== run) return; }
    if (my !== run) return;
    if (S.lean && preChoice) queueCustomers(it);
    packStart(it);
  }
  function packStart(it) {
    G.phase = 'pack';
    const u = U();
    if (S.lean) {
      // the line says the goal; a guided order adds Tally's tip without key names (the glowing key shows which one)
      setRail();
      ask(goalLine(it), it.guided ? [wantKey()].filter(Boolean) : []);
      if (it.guided) say(W(LEAN_GUIDED[it.prompt] || it.prompt || ''), 'happy', 5200);
    } else if (it.guided) say(W(it.prompt || ''), 'happy');
    else say(W(['Pack it! Big packs first.', `Pack ${u.gs} of ${G.tray}. Serve when the pile is too small.`, 'Read the order. Pack it.'][(G.li + G.ii) % 3]), 'happy');
    setRail(); counters(); renderEq();
    twist(it);
  }
  function toy(my) {
    G.phase = 'toy'; G.toyT = 0; G.toyPresses = 0;
    hud.title(`${qTitle} · free play`);
    setOrder(`<b>${esc(it0().prompt || 'A taco mountain! Try every pad and watch what happens.')}</b>`);
    if (S.lean) ask('Try every pad on the taco mountain!');
    else say('Try every pad. Watch the taco mountain!', 'happy');
    setRail(); counters(); renderEq();
    void my;
  }
  async function endToy() {
    const my = run;
    G.phase = 'card'; G.toyDone = true; setRail();
    ask('');
    if (!S.lean) say(it0().after || '', 'proud');   // lean: the card says it; no echo balloon behind it
    else setMood('proud');
    shout('TACO TIME!', [PILE[0], PY + 4, PILE[2]], { color: '#ffd21a', size: 48 });
    await kit.after(rm() ? 400 : 1100);
    if (my !== run) return;
    await S.card({ kind: 'toyEnd', kicker: S.lean ? '' : 'ANGLE PARK MIDWAY', title: 'Taco Trays!', lines: [it0().after || 'Every pack takes tacos off the pile.', 'Pack each order, then ask: what do the leftovers mean?'],
      keys: [{ key: 'space', label: "LET'S GO", primary: true }] });
    if (my !== run) return;
    if (levels[G.li]) { hud.title(`${qTitle} · ${levels[G.li].name}`); hud.level(G.li + 1, levels.length); }   // free play is over: the header names the level, the bed adds level 1's layer
    G.ii++;
    itemStart(my);
  }
  // A little surprise at the start of each burst (v2: bursts with twists).
  function twist(it) {
    if (rm() || it.guided) return;
    const n = (G.li * 5 + G.ii * 3) % 4;
    if (n === 0) { tally.hop(0.9); shout('ORDER UP!', tally.obj.position.clone().add(new T.Vector3(0, 4.4, 0)), { color: '#8ec640', size: 40 }); sfx.play('bell', { gain: 0.6 }); }
    else if (n === 1) staticPeek();
    else if (n === 2 && !S.lean) { S.burst(new T.Vector3(BAL[2][0], BAL[2][1], BAL[2][2]), { count: 14, up: 6 }); sfx.play('pop', { size: 0.8 }); }
    else { PL.wob = 1; stat.hop(0.8); }
  }
  async function staticPeek() {
    if (SP.busy) return;
    SP.busy = true;
    stat.setMood('proud');
    await kit.tween(SP, { sunk: 0 }, 220, 'out');
    stat.hop(1.0, 380); sfx.play('staticGiggle', { gain: 0.7 });
    staticSay(['Kssh! Leftovers for me?', 'Hee hee. Hiding!', 'Psst. Big packs first.'][(G.li + G.ii) % 3], 1800);
    await kit.after(900);
    await kit.tween(SP, { sunk: 0.5 }, 260, 'in');
    SP.busy = false;
    stat.setMood('happy');
  }
  async function pourPile(it, my) {
    G.left = it.tacos; G.poured = true; setPile(G.left, true); leftPin.show(true); counters(); renderEq();
    shake(2); sfx.play('drumKick', { v: 0.5 });
    await kit.after(rm() ? 200 : 650);
    void my;
  }

  // ── packing ──
  function packKey(key) {
    const n = (pads.pack && pads.pack[key]) || { left: 100, up: 10, right: 1 }[key];
    return n || 0;
  }
  function doPack(key) {
    const it = it0();
    let n = packKey(key);
    if (!n) return;
    if (G.phase === 'toy') G.toyPresses++;
    if (!canPack(G.left, G.tray, n) && EASY() && G.phase === 'pack') {
      const fit = [100, 10, 1].find((m) => canPack(G.left, G.tray, m));
      if (fit) { hud.caption(W(`Easy input: ${n} ${n === 1 ? 'tray' : 'trays'} won't fit, so ${fit} ${fit === 1 ? 'tray' : 'trays'} packed.`), 2200); n = fit; }
    }
    if (!canPack(G.left, G.tray, n)) return jam(n);
    G.jamsRow = 0;
    const take = n * G.tray;
    const s = pack({ left: G.left, tray: G.tray, trays: G.trays, packs: G.packs }, n);
    G.left = s.left; G.trays = s.trays; G.packs = s.packs; G.packCount++;
    G.busy = true;
    // tacos lift off the top of the pile and fly to the conveyor
    const before = PL.shown, after = Math.min(G.left, PILE_CAP);
    const fromSlots = [];
    for (let i = before - 1; i >= after && fromSlots.length < 12; i--) fromSlots.push(i);
    while (fromSlots.length < Math.min(12, take)) fromSlots.push(Math.max(0, before - 1 - fromSlots.length));
    PL.shown = after;
    const t0 = now();
    fromSlots.forEach((si, k) => {
      const sl = slots[Math.min(si, slots.length - 1)] || { x: 0, y: 0, z: 0, ry: 0, c: 0 };
      G.fly.push({ x0: PILE[0] + sl.x * PL.s, y0: PY + sl.y * PL.s, z0: PILE[2] + sl.z * PL.s, x1: BELT.x0 + 0.6 + (k % 3) * 0.3, y1: BELT.y + 0.2, z1: BELT.z + ((k % 4) - 1.5) * 0.3, t0: t0 + k * 0.012, dur: rm() ? 0.12 : 0.22, ry: sl.ry, c: sl.c });
    });
    PL.wob = 1;
    const kind = n >= 100 ? 'h' : n >= 10 ? 't' : 'o';
    const ent = { kind, t0: t0 + (rm() ? 0.12 : 0.18), dur: rm() ? 0.18 : (kind === 'h' ? 0.32 : 0.28), mode: 'belt' };
    (kind === 'h' ? G.huns : kind === 't' ? G.tens : G.ones).push(ent);
    BLT.run = 1;
    sndPack(kind);
    hud.caption(W(kind === 'h' ? caps.hugePack : kind === 't' ? caps.bigPack : caps.pack), kind === 'h' ? 1400 : kind === 't' ? 1300 : 1000);
    tally.squash(kind === 'o' ? 0.15 : 0.3);
    counters();
    if (G.phase === 'pack' && !S.lean) say(L('packed', { n: G.trays, left: fmt(G.left) }), 'happy');   // the total, as the TRAYS counter shows (lean: the pile tag and the seats already say it)
    const my = run;
    const land = (ent.t0 - t0 + ent.dur) * 1000;
    kit.after(land, () => {
      if (my !== run) return;
      BLT.run = 0;
      if (kind === 'h') { shake(3); hitStop(60); sfx.play('place'); shout('100!', cartPos(0, 2.6, 0), { color: '#35dc8a', size: 44 }); }
      else if (kind === 't') { shake(1.5); sfx.play('place', { gain: 0.7 }); S.burst(cartPos(0.6, 2.4, 0), { count: 10, up: 4 }); }
      normalize(my);
      G.busy = false;
      if (G.phase === 'toy' && G.left === 0 && kind === 't') { shout('KA-THUNK!', [PILE[0] + 3, PY + 3, PILE[2]], { color: '#ff5068', size: 46 }); staticSay('The whole mountain! Gone!', 1800); }
      afterMove();
    });
    void it;
  }
  function cartPos(dx, dy, dz) { return new T.Vector3(CART_X + CART.ox + dx, CART_TOP + dy, CART_Z + dz); }
  function normalize(my) {
    // ten single trays snap into a ten-block; ten ten-blocks into a hundred pallet (the cart reads by place value)
    let snapped = false;
    while (G.ones.length >= 10) {
      const gone = G.ones.splice(0, 10);
      const j = G.tens.length;
      gone.forEach((e, k) => G.ghosts.push({ kind: 'o', from: slotPos('o', k), to: slotPos('t', j), t0: now(), dur: 0.22, k }));
      G.tens.push({ kind: 't', t0: now() + 0.2, dur: 0.01, mode: 'pop' });
      snapped = 't';
    }
    while (G.tens.length >= 10) {
      const gone = G.tens.splice(0, 10);
      const p = G.huns.length;
      gone.forEach((e, k) => G.ghosts.push({ kind: 't', from: slotPos('t', k), to: slotPos('h', p), t0: now(), dur: 0.25, k }));
      G.huns.push({ kind: 'h', t0: now() + 0.24, dur: 0.01, mode: 'pop' });
      snapped = 'h';
    }
    G.shown = seats(G.ones.length + G.tens.length * 10 + G.huns.length * 100);
    renderSeats(true);
    if (snapped) {
      sndBlockSnap(snapped);
      hud.caption(W(caps.snap), 1400);
      kit.after(240, () => { if (my !== run) return; S.burst(cartPos(snapped === 'h' ? -3.8 : T0X + ((G.tens.length - 1) % 5) * 1.12, 2.6, 0), { count: 14, up: 5 }); shout(snapped === 'h' ? '100!' : 'TEN!', cartPos(0, 3.2, 0), { color: '#ffd21a', size: 40 }); });
      tally.hop(0.6);
      if (G.phase === 'pack' && it0().twist === 'snap' && !G.saidSnap) { G.saidSnap = true; say(L('snap'), 'proud'); }
      else if (G.phase === 'pack') staticSay(L('snap'), 1600);
      kit.after(300, () => { G.ghosts = G.ghosts.filter((g) => now() - g.t0 < g.dur); });
    }
  }
  function jam(n) {
    const it = it0();
    G.jamsRow++;
    sfx.play('bump'); sndGrrk();
    hud.caption(W(caps.jam), 1400);
    BLT.shake = 1; PL.wob = 1;
    leftEl.classList.remove('is-jam'); void leftEl.offsetWidth; leftEl.classList.add('is-jam');
    tally.setMood('surprised'); G.moodT = 1.2;
    if (G.phase === 'toy') G.toyPresses++;
    if (n >= 100 || G.phase === 'toy') { springPop(); }
    if (G.phase === 'toy') { staticSay(n >= 100 ? 'BOING! A hundred trays? Ha!' : 'Grrrk! Too big!', 1600); afterMove(); return; }
    say(L('notEnough', { n, left: fmt(G.left) }), 'surprised');
    if (n === 10 && G.shown[1] === 0 && !G.saidZero) {
      G.saidZero = true;
      const my = run;
      seatB[1].classList.add('is-glow');
      kit.after(1300, () => { if (my !== run) return; say(L('zeroSeat'), 'proud'); kit.after(1800, () => seatB[1].classList.remove('is-glow')); });
    }
    if (G.jamsRow >= 3 && !it.guided && !G.noHints) { G.jamsRow = 0; G.rung = Math.max(G.rung, 1); G.rungAt = kit.time; staticPoint(); }
    afterMove();
  }
  function springPop() {
    springG.visible = true; SPR.k = 0;
    sndBoing();
    const st = { k: 0 };
    kit.tween(st, { k: 1 }, rm() ? 300 : 700, 'linear');
    const off = S.onFrame(() => { SPR.k = st.k; if (st.k >= 1) { off(); springG.visible = false; } });
  }
  function doTakeBack() {
    if (!G.packs.length) { nope('down', G.phase === 'toy' ? null : W('Nothing packed yet. Nothing to take back.')); return; }
    const n = G.packs[G.packs.length - 1];
    const s = takeBack({ left: G.left, tray: G.tray, trays: G.trays, packs: G.packs });
    G.left = s.left; G.trays = s.trays; G.packs = s.packs;
    if (G.phase === 'toy') G.toyPresses++;
    // the cart rebuilds to the new seats; a ghost of the pack flies back to the pile
    const kind = n >= 100 ? 'h' : n >= 10 ? 't' : 'o';
    const listLen = kind === 'h' ? G.huns.length : kind === 't' ? G.tens.length : G.ones.length;
    G.ghosts.push({ kind, from: slotPos(kind, Math.max(0, listLen - 1)), to: [PILE[0], PY + 2, PILE[2]], t0: now(), dur: rm() ? 0.1 : 0.35, k: 0 });
    const [h, t, o] = seats(G.trays);
    const make = (k, m) => Array.from({ length: m }, () => ({ kind: k, t0: 0, dur: 0, mode: 'pop' }));
    G.huns = make('h', h); G.tens = make('t', t); G.ones = make('o', o);
    G.shown = [h, t, o]; renderSeats(true);
    setPile(G.left, true); PL.shown = Math.min(G.left, PILE_CAP);
    sfx.play('menuBack'); sfx.play('whooshDown', { dur: 0.25 }); hud.caption(W(caps.takeBack), 1100);
    tally.squash(0.2);
    if (G.phase === 'pack' && !S.lean) say(W(`Took back ${n} ${n === 1 ? 'tray' : 'trays'}. ${fmt(G.left)} tacos on the pile.`), 'happy');
    counters();
    kit.after(400, () => { G.ghosts = G.ghosts.filter((g) => now() - g.t0 < g.dur); });
    afterMove();
  }
  function afterMove() { counters(); guideGlow(); flushQueue(); }

  // ── SERVE ──
  async function serve() {
    const my = run, it = it0();
    if (G.phase === 'toy') return toyServe(my);
    if (G.left >= G.tray) {
      nope('click', L('canPackMore', { left: fmt(G.left) }));
      PL.wob = 1; leftEl.classList.remove('is-flash'); void leftEl.offsetWidth; leftEl.classList.add('is-flash');
      return;
    }
    G.phase = 'serving'; G.busy = true; G.served = true; G.lvPacks += G.packCount; setRail(); counters();
    ding();
    hud.caption(W(caps.serve), 1200);
    await kit.after(rm() ? 150 : 380);
    if (my !== run) return;
    // the leftovers slide onto the plate (they never vanish)
    const r = G.left;
    if (r > 0) {
      const t0 = now();
      for (let k = 0; k < Math.min(r, PLATE_CAP); k++) {
        const sl = slots[Math.max(0, Math.min(PL.shown, slots.length) - 1 - k)] || { x: 0, y: 0, z: 0, ry: 0, c: 0 };
        const pp = plateSpot(k);
        G.fly.push({ x0: PILE[0] + sl.x * PL.s, y0: PY + sl.y * PL.s, z0: PILE[2] + sl.z * PL.s, x1: pp[0], y1: pp[1], z1: pp[2], t0: t0 + k * 0.04, dur: rm() ? 0.12 : 0.36, ry: pp[3], c: k % 3 });
      }
      PL.shown = 0;
      sndPlops(r, 0.04, rm() ? 0.12 : 0.36);
      await kit.after(rm() ? 160 : 420 + r * 40);
      if (my !== run) return;
      G.plateN = r;
      hud.caption(W(caps.plate), 1200);
      platePin.set(`<b>${r}</b> left over`, true); platePin.show(true);
      say(L('pileDone', { left: r }), 'proud');
      SP.home = [PLATE[0] - 2.4, PY, PLATE[2] - 0.6];
    }
    G.left = 0; counters(); renderEq();
    S.burst([CART_X, CART_TOP + 2, CART_Z], { count: 16, up: 6 });
    if (it.finale) { G.finalePacks = G.packCount; if (G.packCount <= (it.bestPacks || bestPacks(G.trays))) shout(`${G.packCount} PACKS!`, cartPos(0, 4, 0), { color: '#8ec640', size: 44 }); }
    if (it.bestPacks && G.packCount <= it.bestPacks) { await kit.after(rm() ? 300 : 900); if (my !== run) return; say(fill(lines.fewPacks, { n: G.packCount }), 'proud'); }
    await kit.after(rm() ? 500 : 900);
    if (my !== run) return;
    G.busy = false;
    if (it.ask && it.ask.length) return askNext(0, my);
    say(r ? L('pileDone', { left: r }) : L('noLeft', { tacos: fmt(it.tacos), tray: it.tray, q: fmt(G.trays) }), 'proud');
    await kit.after(rm() ? 600 : 1500);
    if (my !== run) return;
    finishItem(my);
  }
  const plateSpot = (k) => { const a = k * 2.2 + 0.4, rr = k === 0 ? 0 : 0.95 + (k > 5 ? 0.0 : 0); return [PLATE[0] + Math.cos(a) * rr, PY + 0.2 + (k > 5 ? 0.45 : 0), PLATE[2] + Math.sin(a) * rr * 0.75, a + 1.2]; };
  function ding() {
    sfx.play('bell');                                     // the order-up bell on the counter
    bellDome.scale.set(1.25, 0.6, 1.25);
    const st = { k: 0 };
    kit.tween(st, { k: 1 }, 300, 'out');
    const off = S.onFrame(() => { const k = st.k; bellDome.scale.set(1.25 - 0.25 * k, (0.6 + 0.2 * k), 1.25 - 0.25 * k); if (k >= 1) { off(); bellDome.scale.set(1, 0.8, 1); } });
  }
  async function toyServe(my) {
    G.toyPresses++;
    ding(); hud.caption(W(caps.serve), 1200);
    G.busy = true;
    shout('DING!', [1.6, PY + 2.4, 3.9], { color: '#ffd21a', size: 44 });
    await rollCart(14, 600);
    if (my !== run) return;
    resetCart(); G.trays = 0; G.packs = [];
    G.left = it0().tacos || 30; setPile(G.left, true);
    await rollCart(0, 450, -14);
    G.busy = false;
    counters(); afterMove();
  }
  async function rollCart(to, ms, from) {
    if (from != null) CART.ox = from;
    sndCart(ms / 1000); hud.caption(W(caps.cart), 1000);
    if (rm()) { CART.ox = to; return; }
    await kit.tween(CART, { ox: to }, ms, 'inOut');
  }

  // ── questions: the customer asks, the four signs answer ──
  function queueCustomers(it) {
    let k = 0;
    const list = it.ask && it.ask.length ? it.ask : [{}];
    list.forEach((a, i) => {
      const who = whoOf(it, a, i);
      if (who === 'Tally') return;
      const c = customerSprite(who);
      if (!c.gone && c.inLine) return;
      if (S.lean && c.key === 'Friends') return;         // lean: the wide group of six walks in when it is their turn
      const q = S.lean ? QPOS_LEAN(k++) : QPOS(k++);    // lean: the line waits further forward, never in front of Tally
      c.gone = false; c.inLine = true; c.tx = q[0]; c.tz = q[2]; c.x = -24 - k * 2; c.z = q[2];
      c.spr.setMood('happy');
    });
  }
  function custLeaveAll() { for (const c of Object.values(custSprites)) { c.tx = 34; c.gone = true; c.inLine = false; } custTarget = null; }
  function markQ(q, means, glow) {
    return esc(W(q)).replace(KEY_WORDS, (m) => { const k = means && MEANS_WORD[means] && MEANS_WORD[means].test(m); return `<mark${k ? ` data-key="1"${glow ? ' class="is-glow"' : ''}` : ''}>${m}</mark>`; });
  }
  async function askNext(i, my) {
    const it = it0();
    if (i >= it.ask.length) return finishQuestions(my);
    G.askIndex = i; G.wrongs = 0; G.gone = new Set(); G.rung = 0; G.rungAt = -99; G.idle = 0;
    const a = it.ask[i];
    const who = whoOf(it, a, i);
    G.phase = 'busy'; setRail();
    fracPin.show(false); countPin.show(false);
    // the customer steps up to the counter (Tally leans out for her own questions)
    const leanOut = S.lean ? TALLY_HOME[0] : 3.6;       // lean: she stays put (the customer comes to the left end)
    if (who === 'Tally') { custTarget = { isTally: true }; R.tx = leanOut; G.cust = null; }
    else {
      const c = customerSprite(who);
      if (c.gone) { c.gone = false; c.x = -24; c.z = CUP[2]; }
      c.tx = CUP[0] + (c.key === 'Friends' ? (S.lean ? 0.4 : -1.4) : 0); c.tz = CUP[2] + (c.key === 'Friends' ? 0.4 : 0); c.inLine = false;
      G.cust = c; custTarget = c; R.tx = leanOut;
      // the rest of the line shuffles up
      let k = 0;
      for (const b of it.ask.slice(i + 1)) { const w2 = whoOf(it, b, it.ask.indexOf(b)); if (w2 === 'Tally') continue; const c2 = customerSprite(w2); if (c2 !== c && !(S.lean && c2.key === 'Friends')) { const q = S.lean ? QPOS_LEAN(k++) : QPOS(k++); c2.tx = q[0]; c2.tz = q[2]; } }
      sfx.play('pop');                                    // next customer steps up
      await kit.after(rm() ? 150 : 650);
      if (my !== run) return;
      c.spr.hop(0.5);
    }
    cWho.textContent = who === 'Tally' ? 'TALLY' : who.toUpperCase();
    if (S.lean) { S.voice.hide('tally'); S.voice.hide('static'); custShow(markQ(a.q, a.means)); }   // the question is the customer's balloon
    else {
      cT.innerHTML = markQ(a.q, a.means);
      custPin.show(true);
      cbub.classList.remove('is-new'); void cbub.offsetWidth; cbub.classList.add('is-new');
      sayWrap.style.display = 'none';
    }
    hud.describe(`${who} asks: ${W(a.q)}`);
    if (kit.settings.readAloud) sfx.say(W(a.q));
    showSigns();
    orderEl.classList.add('is-mini');
    if (S.lean) leftPin.show(false);                    // the pile is gone: its tag makes room for the customer's balloon
    G.phase = 'ask';
    G.lockUntil = kit.time + 1.5 * (kit.settings.timeScale || 1);
    setRail();
    ask(askFor(who), SIGN_ORDER.filter((id) => !G.gone.has(id)).map((id) => SIGN[id].key), false);
  }
  function showSigns() {
    if (S.lean) return;                               // lean: the four signs are the four keys under the game
    signsEl.style.display = '';
    if (kit.el) kit.el.classList.add('tt-asking');
    for (const id of SIGN_ORDER) { signEls[id].className = 'tt-sign' + (G.gone.has(id) ? ' is-gone' : ''); }
    signsEl.classList.remove('is-new'); void signsEl.offsetWidth; if (!rm()) signsEl.classList.add('is-new');
  }
  function hideSigns() { signsEl.style.display = 'none'; if (kit.el) kit.el.classList.remove('tt-asking'); }
  async function onSign(id) {
    const it = it0(), my = run;
    if (G.phase !== 'ask' || G.busy) return;
    if (kit.time < G.lockUntil) { cbub.classList.remove('is-new'); void cbub.offsetWidth; cbub.classList.add('is-new'); sfx.play('tick'); return; }
    if (G.gone.has(id)) { nope(SIGN[id].key, 'Static took that sign down. Pick another.'); return; }
    G.idle = 0;
    const a = it.ask[G.askIndex];
    if (it.guided && id !== a.means) { nope(SIGN[id].key, S.lean ? 'Read it again. Tap the glowing pad.' : `Read it again. Tap ${(signCfg[a.means] || {}).sign || a.means}.`); return; }
    const res = judgeSign(it, G.askIndex, id);
    const el = signEls[id];
    el.classList.add('is-hit');
    G.busy = true; G.phase = 'acting'; setRail();
    const scored = it.scored !== false && a.scored !== false && !it.guided && !isRemix;
    if (res === 'right') {
      if (G.wrongs === 0 && scored) G.log.push({ li: G.li, id: it.id, firstTry: true });
      else if (scored) G.log.push({ li: G.li, id: it.id, firstTry: false });
      el.classList.remove('is-hit'); el.classList.add('is-right');
      await actRight(a, my);
      if (my !== run) return;
      const { q, r } = divide(it.tacos, it.tray);
      const ans = answerFor(a.means, q, r, it.tray);
      say(fill(lines.signRight, { sign: S.lean ? SIGN[a.means].short : (signCfg[a.means] || {}).sign || a.means, answer: fmtAns(ans) }), 'proud');   // lean: the word on the key
      // the question decided it: the sign clicks and the stand rings out
      sfx.play('snap', { gain: 0.8 }); sfx.play('great'); hitStop(70);
      if (G.cust) G.cust.spr.setMood('happy');
      await kit.after(rm() ? 700 : 950);
      if (my !== run) return;
      if (a.after) { say(W(a.after), 'proud'); await kit.after(rm() ? 900 : 1600); if (my !== run) return; }
      if (G.cust) { G.cust.tx = 34; G.cust.gone = true; }
      custPin.show(false); custHide(); fracPin.show(false); countPin.show(false); hideSigns();
      R.tx = TALLY_HOME[0];
      await resetAct(my);
      if (my !== run) return;
      G.busy = false;
      return askNext(G.askIndex + 1, my);
    }
    // a wrong sign: funny first, then the model, then try again (nothing says "wrong")
    G.wrongs++;
    if (scored && G.wrongs === 1) G.log.push({ li: G.li, id: it.id, firstTry: false, miss: true });
    await actWrong(id, a, my);
    if (my !== run) return;
    await showModel(a, res, my);
    if (my !== run) return;
    el.classList.remove('is-hit');
    for (const s2 of SIGN_ORDER) signEls[s2].classList.remove('is-off');
    G.busy = false; G.phase = 'ask'; setRail();
    if (G.wrongs >= 2 && !G.noHints) { G.rung = Math.max(G.rung, 1); G.rungAt = kit.time; staticPoint(); }
    flushQueue();
  }
  const fmtAns = (ans) => (typeof ans === 'number' ? fmt(ans) : String(ans).replace(/(\d+) (\d+)\/(\d+)/, '$1 and $2/$3'));
  function fracHtml(ans) {
    const m = /^(\d+) (\d+)\/(\d+)$/.exec(String(ans));
    return m ? `${m[1]}&thinsp;<sup>${m[2]}</sup>&frasl;<sub>${m[3]}</sub>` : esc(ans);
  }
  async function actRight(a, my) {
    const it = it0();
    const { q, r } = divide(it.tacos, it.tray);
    const ans = answerFor(a.means, q, r, it.tray);
    if (a.means === 'more') {
      // one extra tray slides out with the leftovers in it, and the whole cart rolls to the customer
      G.extra = { x: PLATE[0], y: PY + 0.3, z: PLATE[2], n: G.plateN, on: true };
      G.plateN = 0; platePin.show(false);
      sfx.play('whooshUp', { dur: 0.35 }); sfx.play('place', { gain: 0.6 });
      await kit.tween(G.extra, { x: CART_X + 7.4, y: CART_TOP, z: CART_Z + 1.2 }, rm() ? 100 : 600, 'inOut');
      if (my !== run) return;
      shout(`${fmt(ans)} ${U().gs.toUpperCase()}!`, cartPos(0, 4, 0), { color: '#ff6a13', size: 46 });
      S.burst(cartPos(5, 2, 1), { count: 18, up: 6 });
      await rollCart(2.2, 500);
    } else if (a.means === 'leave') {
      shout(`${fmt(ans)} FULL!`, cartPos(0, 4, 0), { color: '#39c8ff', size: 46 });
      await rollCart(2.2, 500);
      staticSay('The leftovers stay. Hee hee.', 1600);
    } else if (a.means === 'count') {
      // Tally holds up the plate and the number
      const st = { y: 0 };
      const off = S.onFrame(() => { plateG.position.y = PY + st.y; });
      platePin.inner.classList.add('is-glow');
      await kit.tween(st, { y: 1.8 }, rm() ? 100 : 420, 'back');
      shout(`${ans}!`, [PLATE[0], PY + 4, PLATE[2]], { color: '#ffd21a', size: 58 });
      sndPlops(Math.min(6, Math.max(1, r)), 0.11, 0);   // the leftovers counted, one plop each
      await kit.after(rm() ? 300 : 900);
      await kit.tween(st, { y: 0 }, rm() ? 80 : 300, 'in');
      off(); plateG.position.y = PY; platePin.inner.classList.remove('is-glow');
      if (/static|fuzzball/i.test(a.q)) await staticSnack(my);
    } else if (a.means === 'split') {
      // the leftovers are cut into equal parts and shared: a fraction pill for each friend
      sndChop(2, 0.15);
      hud.caption('chop chop, shared in equal parts', 1600);
      S.burst([PLATE[0], PY + 0.8, PLATE[2]], { count: 14, up: 4, colors: [SHELL, '#8ec640', '#ff5068'] });
      G.plateN = 0; platePin.show(false);
      const c = G.cust;
      fracPin.retarget(() => (c ? new T.Vector3(c.x - 0.4, c.spr.obj.position.y + c.spr.base.y + 1.5, c.z) : new T.Vector3(CUP[0], 4, CUP[2])));
      fracPin.set(`<small>EACH</small>${fracHtml(ans)}`, true); fracPin.show(true);
      shout('SHARE!', [CUP[0], 4.4, CUP[2]], { color: '#ff5068', size: 46 });
      await kit.after(rm() ? 300 : 900);
    }
  }
  async function resetAct(my) {
    // the same packed result for the next customer: the cart rolls back, the leftovers are back on the plate
    const it = it0();
    const { r } = divide(it.tacos, it.tray);
    if (CART.ox !== 0) await rollCart(0, 380);
    if (my !== run) return;
    G.extra = null; G.mini = null;
    if (G.plateN !== r) { G.plateN = r; }
    platePin.set(`<b>${r}</b> left over`, true); platePin.show(r > 0);
  }
  async function staticSnack(my) {
    SP.busy = true;
    stat.setMood('proud');
    await kit.tween(SP, { x: PLATE[0] - 0.6, y: PY, z: PLATE[2] + 0.4, sunk: 0 }, rm() ? 80 : 420, 'inOut');
    if (my !== run) { SP.busy = false; return; }
    sndNom(); hud.caption(W(caps.static), 1300);
    staticSay('Nom nom! Counted AND eaten.', 1800);
    stat.squash(0.4);
    G.plateN = 0; platePin.show(false);
    await kit.after(rm() ? 200 : 700);
    SP.busy = false;
  }
  async function actWrong(id, a, my) {
    const it = it0();
    const { q, r } = divide(it.tacos, it.tray);
    const c = G.cust;
    if (id === 'leave') {
      // the full trays roll off; the leftovers stay; Static zooms out and gobbles them
      await rollCart(3, 450);
      if (my !== run) return;
      SP.busy = true; stat.setMood('surprised');
      if (!rm()) {
        await kit.tween(SP, { x: PLATE[0] - 0.4, y: PY, z: PLATE[2] + 0.3, sunk: 0 }, 300, 'out');
        if (my !== run) { SP.busy = false; return; }
        stat.hop(0.6); sndNom(); hud.caption(W(caps.static), 1400);
        G.plateN = 0; platePin.show(false);
        stat.setMood('proud'); staticSay('Kssh! Nom nom nom!', 1800);
        S.burst([PLATE[0], PY + 1, PLATE[2]], { count: 10, up: 3, colors: [SHELL, '#8ec640'] });
        for (let k = 0; k < 3; k++) { stat.squash(0.35); await kit.after(220); }
      } else { G.plateN = 0; platePin.show(false); staticSay('Kssh! Nom nom!', 1800); hud.caption(W(caps.static), 1400); }
      SP.busy = false;
      if (c) c.spr.setMood('surprised');
      await kit.after(rm() ? 300 : 700);
    } else if (id === 'count') {
      // a tiny cart with only r trays wobbles off toward the customer; the rest stay on the counter
      G.mini = { x: CART_X + 6.8, z: CART_Z + 1.8, n: Math.max(1, r), on: true };
      sndCart(0.8); hud.caption('rattle, a tiny cart rolls off', 1200);
      await kit.tween(G.mini, { x: CUP[0] - 1.6, z: CUP[2] - 1.4 }, rm() ? 100 : 900, 'inOut');
      if (my !== run) return;
      if (c) { c.spr.setMood('puzzled'); c.spr.look && c.spr.look(-1); }
      shout(`${r}?`, [CUP[0], 4.4, CUP[2]], { color: '#ffd21a', size: 52 });
      await kit.after(rm() ? 400 : 1100);
      G.mini = null;
    } else if (id === 'more') {
      // an extra tray slides out with the lonely leftovers rattling in it
      G.extra = { x: PLATE[0], y: PY + 0.3, z: PLATE[2], n: G.plateN || r, on: true };
      sfx.play('whooshUp', { dur: 0.35 });
      await kit.tween(G.extra, { x: CUP[0] - 1.0, y: 3.2, z: CUP[2] - 0.2 }, rm() ? 100 : 700, 'inOut');
      if (my !== run) return;
      { const t0 = audNow(); for (let k = 0; k < 4; k++) sfx.play('tick', { pitch: k % 2 ? 1.2 : 1, gain: 0.7, at: t0 + k * 0.08 }); }   // the lonely leftovers rattle
      if (c) c.spr.setMood('puzzled');
      if (S.lean) custShow('I can\'t sell this one.');
      else cT.innerHTML = `${markQ(a.q, a.means)}<br><b>"I can't sell this one."</b>`;
      await kit.after(rm() ? 600 : 1500);
      G.extra = null;
    } else if (id === 'split') {
      // the leftovers get chopped into taco confetti that rains on the customer
      sndChop(3, 0.14);
      hud.caption(W(caps.confetti), 1500);
      G.plateN = 0; platePin.show(false);
      if (!rm()) { S.burst([PLATE[0], PY + 1, PLATE[2]], { count: 12, up: 4, colors: [SHELL, '#8ec640', '#ff5068'] }); await kit.after(250); S.burst([CUP[0], 5.2, CUP[2]], { count: 26, up: 1, speed: 3, colors: [SHELL, '#8ec640', '#ff5068', '#ff6a13'] }); }
      if (c) c.spr.setMood('surprised');
      await kit.after(rm() ? 500 : 1300);
    }
    void q;
  }
  async function showModel(a, res, my) {
    // the full trays light one at a time with a count pill, the leftovers glow, the deciding word is underlined
    const it = it0();
    const { q, r } = divide(it.tacos, it.tray);
    await resetAct(my);
    if (my !== run) return;
    sfx.miss();                                           // the kind not-yet, then the trays count themselves
    const u = U();
    const steps = [];
    if (q <= 20) for (let k = 1; k <= q; k++) steps.push(k);
    else { let n = 0; const [h, t, o] = seats(q); for (let k = 0; k < h; k++) steps.push(n += 100); for (let k = 0; k < t; k++) steps.push(n += 10); for (let k = 0; k < o; k++) steps.push(n += 1); }
    countPin.show(!S.lean);                               // lean: the scoreboard on the cart counts instead
    if (S.lean) S.voice.hide('cust');                     // …and the balloon steps aside; it comes back after Tally
    const dt = rm() ? 0.08 : Math.max(0.12, Math.min(0.3, 2.4 / steps.length));
    for (let k = 0; k < steps.length; k++) {
      if (my !== run) return;
      G.model = { lit: steps[k] };
      countPin.set(`${fmt(steps[k])} ${steps[k] === 1 ? u.g : u.gs} of ${it.tray}`);
      if (S.lean) { G.countText = `${fmt(steps[k])} ${(steps[k] === 1 ? u.g : u.gs).toUpperCase()} OF ${it.tray}`; counters(); }
      sfx.play('count', { i: Math.min(10, k), gain: 0.5 });
      await kit.after(dt * 1000);
    }
    if (my !== run) return;
    platePin.set(`<b>${r}</b> left over`, true); platePin.show(r > 0);
    platePin.inner.classList.add('is-glow');
    let line = lines[res] && (!WRONG_FIT[res] || WRONG_FIT[res].includes(a.means)) ? L(res, { left: r }) : `Open circuit! ${W(MEANS_LINE[a.means])}`;
    if (S.lean) {
      // Tally says why, then the question comes back by itself with its deciding word glowing (one voice at a time)
      G.custHtml = markQ(a.q, a.means, true);
      say(line, 'puzzled', 2800);
    } else {
      cT.innerHTML = markQ(a.q, a.means); cbub.querySelectorAll('mark').forEach((m) => m.classList.toggle('is-glow', m.dataset.key === '1'));
      say(line, 'puzzled');
    }
    if (G.cust) G.cust.spr.setMood('happy');
    await kit.after(rm() ? 1200 : 2100);
    if (my !== run) return;
    platePin.inner.classList.remove('is-glow');
    G.model = null; countPin.show(false); G.countText = ''; counters();
  }
  async function finishQuestions(my) {
    hideSigns(); custPin.show(false); custHide(); orderEl.classList.remove('is-mini');
    R.tx = TALLY_HOME[0];
    finishItem(my);
  }
  async function finishItem(my) {
    const it = it0();
    G.phase = 'won'; G.busy = true; setRail();
    hideSigns(); custPin.show(false); custHide(); countPin.show(false);
    G.ordersDone++; G.lvOrders++; S.hud.set('orders', G.lvOrders);
    sfx.play('great'); shake(3);
    S.burst(cartPos(0, 3, 0), { count: 20, up: 9, speed: 8 });
    setMood('proud', 4); stat.setMood('proud');
    if (!isRemix) setNight(Math.min(1, G.ordersDone / Math.max(1, G.totalOrders)));
    if (it.after) say(W(it.after), 'proud');
    if (G.est) await estimateCompare(it, my);
    if (my !== run) return;
    if (it.finale) await finaleToStatic(my);
    if (my !== run) return;
    await kit.after(rm() ? 900 : 1200);
    if (my !== run) return;
    // the cart rolls out to the party; the next order comes in
    custLeaveAll();
    await rollCart(16, 520);
    if (my !== run) return;
    resetCart(); G.plateN = 0; platePin.show(false);
    CART.ox = 0;
    SP.home = STATIC_HOME;
    G.busy = false;
    nextItem(my);
  }
  async function finaleToStatic(my) {
    // "the last tray goes to Static"
    G.extra = { x: CART_X + 4, y: CART_TOP + 0.4, z: CART_Z + 1.4, n: 2, on: true };
    await kit.tween(G.extra, { x: STATIC_HOME[0] + 1.2, y: PY + 0.2, z: STATIC_HOME[2] + 0.6 }, rm() ? 100 : 800, 'inOut');
    if (my !== run) return;
    stat.hop(1); sfx.play('staticGiggle'); staticSay('Counted! Mine!', 2000); hud.caption(W(caps.static), 1300);
    await kit.after(rm() ? 300 : 900);
    G.extra = null;
  }
  function nextItem(my) {
    if (isRemix) return remixSolved(my);
    G.ii++;
    if (G.afterSpicy) { G.afterSpicy = false; return restart(my); }
    if (G.ii < G.levelItems.length) return itemStart(my);
    return levelDone(my);
  }
  const levelLog = (li) => G.log.filter((r) => r.li === li);
  async function levelDone(my) {
    ctx.progress((G.li + 1) / levels.length, `level ${G.li + 1} done`);
    const rs = levelLog(G.li).filter((r) => !r.miss);
    const firsts = rs.filter((r) => r.firstTry).length;
    const stars = !rs.length ? 3 : firsts === rs.length ? 3 : firsts * 2 >= rs.length ? 2 : 1;
    G.phase = 'card'; setRail();
    hideSigns(); orderEl.style.display = 'none';
    if (S.lean) {
      // lean: the level's numbers ride on the level-clear card as chips (stage25d copies them); the play screen had none
      S.voice.clear(); G.custHtml = ''; ask(''); S.progress(null); if (ticketPin) ticketPin.show(false);
      S.hud.set('orders', G.lvOrders); S.hud.set('first', rs.length ? `${firsts} of ${rs.length}` : ''); S.hud.set('packs', G.lvPacks);
    }
    if (G.li + 1 < levels.length) {
      await S.card({ kind: 'levelDone', kicker: S.lean ? null : `LEVEL ${G.li + 1} DONE`, title: levels[G.li].name, stars: [stars, 3],
        lines: [levels[G.li].newIdea || '', rs.length && !S.lean ? { text: `Signs right the first time: ${firsts} of ${rs.length}.`, small: true } : null],
        keys: [{ key: 'space', label: 'NEXT LEVEL', primary: true }] });
      if (my !== run) return;
      G.li++;
      return levelStart(my);
    }
    finish();
  }
  const firstTrySigns = () => G.log.filter((r) => r.firstTry).length;
  async function finish() {
    const my = run;
    const ft = firstTrySigns();
    const stars = starsFor(ft, G.finalePacks, C.stars);
    G.phase = 'done'; setRail();
    if (S.lean) { S.voice.clear(); G.custHtml = ''; ask(''); S.progress(null); if (ticketPin) ticketPin.show(false); }
    S.burst(new T.Vector3(0, 5, 0), { count: 30, up: 10, speed: 9 });
    setMood('proud', 10);
    setNight(1);
    if (!G.completed) {
      G.completed = true;
      ctx.complete({ stars, score: ft, data: { firstTrySigns: ft, finalePacks: G.finalePacks } });
    }
    // lean: a card says at most two short things (docs/design/12): one idea, then the next star
    if (S.lean) await kit.cards.finish({ stars, score: ft, title: 'The big order rolled out!', lines: ['Pack big first, then read the question.',
      stars < 2 ? 'Next star: the right leftover sign, first try.' : stars < 3 ? 'Next star: 1,250 tacos in 12 packs or fewer.' : null].filter(Boolean) });
    else await kit.cards.finish({ stars, score: ft, title: 'The big order rolled out!', lines: ['Pack big first. Then the question decides what the leftovers mean.',
      stars < 2 ? 'For more stars, pick the leftover sign right the first time.' : stars < 3 ? 'For three stars, pack the 1,250 tacos in 12 packs or fewer.' : 'Big packs and sharp reading!'] });
    if (my !== run || !alive) return;
    // the spicy order is offered after completion
    const spicy = levels.flatMap((lv, li) => lv.items.map((d, ii) => ({ d, li, ii }))).find((x) => x.d.spicy);
    if (spicy && !G.spicyDone) {
      const k = await S.card({ kind: 'spicy', kicker: S.lean ? null : 'SPICY!', title: 'The city order', lines: [spicy.d.story || '', { text: 'A bonus order: watch the tens seat.', small: true }],
        keys: [{ key: 'space', label: 'TRY IT', primary: true }, { key: 'right', label: 'PLAY AGAIN' }] });
      if (my !== run || !alive) return;
      if (k === 'space') { G.spicyDone = true; G.li = spicy.li; G.levelItems = [spicy.d]; G.ii = 0; G.afterSpicy = true; return itemStart(my); }
    }
    restart(my);
  }
  function restart(my) { G.li = 0; G.toyDone = true; G.log = []; G.ordersDone = 0; G.finalePacks = null; G.afterSpicy = false; setNight(0); levelStart(my); }

  // ── choices (estimate, step 1, equation, predict) ──
  function choose(o) {
    return new Promise((resolve) => {
      const tiles = `<div class="tt-choice__tiles">${o.choices.map((c, k) => `<div class="tt-tile${k === 0 ? ' is-on' : ''}" style="--c:${['#cdf5dc', '#ffe566', '#ffd6d0', '#b6f25c'][k % 4]}">${esc(W(c))}</div>`).join('')}</div>`;
      // lean: only the tiles, in one fixed place at the bottom of the view; the question is the instruction line and
      // the story is Tally's balloon (docs/design/11)
      const box = S.lean ? mk('tt-choice is-lean', tiles)
        : mk('tt-choice', `${o.kicker ? `<div class="tt-choice__kick">${esc(o.kicker)}</div>` : ''}${o.story ? `<div class="tt-choice__story">${esc(W(o.story))}</div>` : ''}<div class="tt-choice__ask">${esc(W(o.ask))}</div>
        ${tiles}
        <div class="tt-choice__keys"><span class="s25-key">←</span><span class="s25-key">→</span> choose <span class="s25-key">SPACE</span> or <span class="s25-key">CLICK</span> pick</div>`);
      S.view.appendChild(box);
      orderEl.style.visibility = 'hidden';
      const before = G.askLean;
      G.choice = { box, sel: 0, n: o.choices.length, answer: o.answer, kind: o.kind, gone: new Set(), check: o.check || null, tries: 0,
        done: (k) => { box.remove(); orderEl.style.visibility = ''; G.choice = null; if (S.lean) { S.voice.hide('tally'); ask(before); } setRail(); resolve(k); } };
      setRail();
      if (S.lean) { ask(o.leanAsk || W(o.ask), ['left', 'right']); if (o.story) say(W(o.story), null, 0); }
    });
  }
  function choiceKey(key) {
    const P = G.choice; if (!P) return;
    G.idle = 0;
    const tiles = P.box.querySelectorAll('.tt-tile');
    if (key === 'left' || key === 'right') {
      for (let k = 0; k < P.n; k++) { P.sel = (P.sel + (key === 'right' ? 1 : -1) + P.n) % P.n; if (!P.gone.has(P.sel)) break; }
      tiles.forEach((t, k) => t.classList.toggle('is-on', k === P.sel));
      sfx.play('menuMove', { i: P.sel * 2 });
    } else if (key === 'space' || key === 'click') {
      if (P.gone.has(P.sel)) { nope(key); return; }
      if (P.check && P.sel !== P.answer) {
        P.tries++;
        const t = tiles[P.sel]; t.classList.remove('is-off'); void t.offsetWidth; t.classList.add('is-off');
        sfx.miss(); tally.squash(0.2);
        say(P.check(P.sel), 'puzzled');
        if (P.tries >= 2 && !G.noHints) { G.rung = Math.max(G.rung, 1); G.rungAt = kit.time; staticPoint(); }
        return;
      }
      sfx.play('menuSelect'); P.done(P.sel);
    }
  }
  async function equationChoice(it, my) {
    const k = await choose({ kicker: 'WRITE THE EQUATION', ask: it.story, leanAsk: LEAN_ASK.equation, story: S.lean ? it.story : '', choices: it.choices, answer: it.answer, kind: 'equation',
      check: () => W(`Open circuit! Which sign splits ${it.tacos} ${U().many} into groups of ${it.tray}?`) });
    if (my !== run) return;
    void k;
    it.letter = it.letter || it.choices[it.answer];
    say(W(`${it.choices[it.answer]}. Now pack it to find the letter!`), 'proud');
    renderEq();
    shout('÷!', [0, 5, 0], { color: '#35dc8a', size: 50 });
  }
  async function multistep(it, my) {
    if (it.estimate) {
      if (!S.lean) say('Estimate first. Round to a friendly number.', 'puzzled');
      const k = await choose({ kicker: 'ESTIMATE', story: it.story, ask: it.estimate.ask, choices: it.estimate.choices, answer: it.estimate.answer, kind: 'estimate' });
      if (my !== run) return;
      if (!isRemix && it.scored !== false) G.log.push({ li: G.li, id: it.id + '-est', firstTry: k === it.estimate.answer });
      G.est = { choice: it.estimate.choices[k], value: nums(it.estimate.choices[k])[0] };
      say(W(`Your estimate: ${it.estimate.choices[k].toLowerCase()} trays. Let's see!`), 'happy');
      await kit.after(rm() ? 300 : 900);
      if (my !== run) return;
    }
    if (it.step1) {
      if (!S.lean) say(W(it.step1.ask), 'puzzled');
      await choose({ kicker: 'STEP 1', story: it.story, ask: it.step1.ask, choices: it.step1.choices, answer: it.step1.answer, kind: 'step1',
        check: (k) => W(`Open circuit! ${it.step1.choices[k]} isn't it. Put all the batches together.`) });
      if (my !== run) return;
      shout(it.step1.equation, [PILE[0], PY + 5, PILE[2]], { color: '#ffd21a', size: 40 });
      say(W(`${it.step1.equation}. Static stacks it all into one pile!`), 'proud');
      SP.busy = true;
      await kit.tween(SP, { x: PILE[0] + 2.5, y: PY, z: PILE[2] + 2.6, sunk: 0 }, rm() ? 80 : 360, 'inOut');
      stat.hop(1.0);
      await pourPile(it, my);
      await kit.tween(SP, { x: STATIC_HOME[0], y: STATIC_HOME[1], z: STATIC_HOME[2] }, rm() ? 80 : 360, 'inOut');
      SP.busy = false;
      if (my !== run) return;
      if (it.letter) { say(W(`${it.letter}. Pack it to find ${(/=\s*([a-z])\s*$/i.exec(it.letter) || [])[1] || 'the answer'}.`), 'happy'); await kit.after(rm() ? 300 : 900); }
    }
  }
  async function estimateCompare(it, my) {
    const { q, r } = divide(it.tacos, it.tray);
    const a = (it.ask || [])[0];
    const ans = a ? answerFor(a.means, q, r, it.tray) : q;
    const close = isClose(ans, G.est.value);
    if (S.lean && estEl) {
      // lean: the estimate and the answer side by side on the order ticket (information about the order lives on it)
      estEl.className = 'tt-ticket__est' + (close ? ' is-close' : ' is-far');
      estEl.innerHTML = `Guess <b>${esc(G.est.choice.toLowerCase())}</b> Answer <b>${esc(fmtAns(ans))}</b>`; estEl.style.display = '';
    } else {
      const el = mk('tt-est' + (close ? ' is-close' : ' is-far'), `Estimate <b>${esc(G.est.choice)}</b> Answer <b>${esc(fmtAns(ans))}</b>`);
      S.view.appendChild(el); G.estEl = el;
    }
    await kit.after(rm() ? 400 : 1300);
    if (my !== run) return;
    say(close ? lines.estimateClose : lines.estimateFar, close ? 'proud' : 'puzzled');
    await kit.after(rm() ? 600 : 1500);
  }

  // ── Static's fast way (level 4) ──
  async function staticFastWay(it, my) {
    say('Wait… Static says it already packed them?', 'surprised');
    SP.busy = true;
    await kit.tween(SP, S.lean ? { x: BELT.x0 + 0.6, y: PY, z: BELT.z + 3.4, sunk: 0 } : { x: BELT.x0 - 1.2, y: PY, z: BELT.z + 2.2, sunk: 0 }, rm() ? 80 : 420, 'inOut');   // lean: in front of the pile, never inside it
    stat.setMood('proud'); stat.hop(1.0, 380);
    staticSay('Kssh! I know a FAST way!', 2200);
    for (let k = 0; k < it.staticPacks; k++) {
      if (my !== run) { SP.busy = false; return; }
      doPack('right');
      stat.squash(0.25);
      await kit.after(rm() ? 40 : 110);
    }
    while (G.busy && my === run) await kit.after(60);
    if (my !== run) { SP.busy = false; return; }
    stat.hop(1.2); staticSay('Done! Paws up!', 2400);
    shout(`${it.staticPacks}!`, cartPos(0, 3.6, 0), { color: '#39c8ff', size: 54 });
    say(`Static packed ${it.staticPacks} trays.`, 'puzzled');
    await kit.after(rm() ? 300 : 1100);
    if (my !== run) { SP.busy = false; return; }
    const pick = await choose({ kicker: 'PREDICT', ask: it.predict.ask, leanAsk: LEAN_ASK.predict, story: S.lean ? `Static packed ${it.staticPacks} trays and says it's done.` : '', choices: it.predict.choices, answer: it.predict.answer, kind: 'predict' });
    if (my !== run) { SP.busy = false; return; }
    say(pick === it.predict.answer ? lines.predictRight : lines.predictSurprise, pick === it.predict.answer ? 'proud' : 'surprised');
    await kit.after(rm() ? 400 : 1300);
    if (my !== run) { SP.busy = false; return; }
    leftEl.classList.remove('is-flash'); void leftEl.offsetWidth; leftEl.classList.add('is-flash'); S.hud.flash('left');
    shout(`${fmt(G.left)} LEFT!`, [PILE[0], PY + 5, PILE[2]], { color: '#e8112d', size: 50 });
    say(L('staticPile', { left: fmt(G.left), n: it.staticPacks, held: fmt(it.staticPacks * it.tray) }), 'worried');
    staticSay('Oops. Kssh.', 1600);
    await kit.after(rm() ? 900 : 2600);
    if (my !== run) { SP.busy = false; return; }
    // Static's trays are taken back
    while (G.packs.length && my === run) { doTakeBack(); await kit.after(rm() ? 20 : 45); }
    G.packCount = 0;
    await kit.tween(SP, { x: STATIC_HOME[0], y: STATIC_HOME[1], z: STATIC_HOME[2], sunk: 0.5 }, rm() ? 80 : 420, 'inOut');
    SP.busy = false;
    counters();
  }

  // ── input ──
  function canAct() { return !S.cardOpen && !kit.cards.open && alive; }
  function onKey(key) {
    if (!canAct()) return;
    if (G.choice) { choiceKey(key); return; }
    if (G.phase === 'maker') return makerKey(key, false);
    const ph = G.phase;
    if (ph !== 'pack' && ph !== 'toy' && ph !== 'ask') return;          // serving, acting, cards: the scene is talking
    if (G.busy) { if (G.queue.length < 3 && ph !== 'ask') G.queue.push(key); return; }   // a pack in flight: queue (max 3)
    G.idle = 0;
    if (ph === 'ask') {
      const id = SIGN_ORDER.find((s) => SIGN[s].key === key);
      if (id) return onSign(id);
      sfx.play('tick'); return;
    }
    const it = it0();
    if (it.guided && ph === 'pack') { const want = wantKey(); if (key !== want) { nope(key, null); return; } }
    if (key === 'space') { sfx.play('bump'); S.rail.flash('space'); staticSay(ph === 'toy' ? 'That pad is a sign, not a pack!' : 'Not a pack! That pad is for the signs.', 1400); if (ph === 'toy') G.toyPresses++; return; }
    if (key === 'left' || key === 'up' || key === 'right') return doPack(key);
    if (key === 'down') return doTakeBack();
    if (key === 'click') return serve();
  }
  // A wrong press still answers (playtest 2): boing + wobble, a one-line nudge at the right control,
  // and after 2 misses in this step Static points (hint rung 1).
  const KEY_WORD = { left: 'HUNDREDS', up: 'TENS', right: 'ONES', down: 'TAKE BACK', click: 'SERVE', space: 'SPLIT THEM' };
  function nope(key, text) {
    tally.squash(0.15);
    const want = wantKey();
    S.notYet(key, { right: want });
    // lean: no key names in the words; the right key lights up in the bar
    if (!text && want) text = want === 'click' ? (S.lean ? 'Not yet! Too few tacos for a tray. Serve it!' : 'Not yet! Too few tacos for a tray. Tap SERVE.')
      : S.lean ? 'Not yet! Tap the glowing pad.' : `Not yet! Tap the glowing ${KEY_WORD[want] || ''} pad.`;
    if (text) say(text, 'puzzled');
    G.nopes = (G.nopes || 0) + 1;
    if (G.nopes >= 2 && G.rung < 1 && G.phase !== 'toy') { G.rung = 1; G.rungAt = kit.time; staticPoint(); }
  }
  function flushQueue() {
    if (G.busy || !G.queue.length) return;
    const k = G.queue.shift();
    kit.after(40, () => onKey(k));
  }
  const offs = [];
  for (const k of ['up', 'down', 'left', 'right', 'space', 'click']) offs.push(keys.on(k, () => { onKey(k); if (G.phase === 'maker' && ['left', 'right', 'up', 'down'].includes(k)) G.hold = { key: k, next: kit.time + 0.4, t0: kit.time }; }));
  if (isRemix) for (const k of ['w', 'a', 's', 'd']) offs.push(keys.on(k, () => { if (!canAct() || G.phase !== 'ask' || G.busy) return; const id = (pads.remixSigns || FALLBACK.pads.remixSigns)[k]; if (id) onSign(id); }));
  offs.push(keys.on('f', () => onHint()));
  // finish nudge: the packing is done (no tray fits the leftovers) and waits for SERVE; packs only, never the signs
  offs.push(S.rail.nudge('click', () => G.phase === 'pack' && !G.busy && !G.choice && G.packCount > 0 && G.left < G.tray));
  function stepHold() {
    const H = G.hold;
    if (!H) return;
    if (!keys.isDown(H.key) || S.cardOpen || G.phase !== 'maker' || G.choice) { G.hold = null; return; }
    let n = 0;
    while (kit.time >= H.next && n++ < 3) { H.next += 1 / 8; makerKey(H.key, true, kit.time - H.t0 > 1.6); }
  }

  // ── what the next right key is (guided glow, the bot) ──
  function wantKey() {
    const it = it0();
    if (G.phase === 'ask') { const a = it.ask[G.askIndex]; return a ? SIGN[a.means].key : null; }
    if (G.phase !== 'pack') return null;
    if (it.twist === 'zeroSeat' && it.guided && G.shown[0] > 0 && G.shown[1] === 0 && !G.saidZero && canPack(G.left, G.tray, 1)) return 'up';
    if (canPack(G.left, G.tray, 100)) return 'left';
    if (canPack(G.left, G.tray, 10)) return 'up';
    if (canPack(G.left, G.tray, 1)) return 'right';
    return 'click';
  }

  // ── hints (F): Static's four rungs ──
  const ladderKey = () => {
    if (G.choice) return G.choice.kind === 'estimate' ? 'estimate' : 'multistep';
    if (G.phase === 'ask') return 'leftovers';
    return 'pack';
  };
  async function staticPoint() {
    const it = it0(); if (!it || SP.busy) return;
    const lk = ladderKey();
    if (kit.settings.readAloud) { if (lk === 'leftovers' && it.ask[G.askIndex]) sfx.say(W(it.ask[G.askIndex].q)); else if (it.story) sfx.say(it.story); }
    SP.busy = true;
    stat.setMood('surprised');
    staticSay(['Psst! Look here!', 'Watch me!', 'Over here!'][G.rung % 3], 2400);
    if (lk === 'pack') {
      await kit.tween(SP, { x: PILE[0], y: PY + PL.top * PL.s + 0.2, z: PILE[2] + 0.4, sunk: 0 }, rm() ? 80 : 520, 'out');
      for (let k = 0; k < 3; k++) { stat.hop(0.7, 260); await kit.after(320); }
    } else if (lk === 'leftovers') {
      await kit.tween(SP, { x: PLATE[0] + 1.6, y: PY, z: PLATE[2] + 0.3, sunk: 0 }, rm() ? 80 : 420, 'inOut');
      stat.squash(0.4); staticSay('These leftovers… what does the customer want?', 2600);
      await kit.after(1400);
    } else { stat.hop(1); await kit.after(700); }
    await kit.after(400);
    SP.busy = false;
    stat.setMood('happy');
  }
  function onHint() {
    if (!canAct()) return;
    if (G.phase === 'toy') { say('Try every pad. Each one does something!', 'happy'); return; }
    if (G.phase === 'maker') { staticSay('← → tacos, ↑ ↓ tray size. CLICK sets it.', 2400); return; }
    if (!G.item || !(G.phase === 'pack' || G.phase === 'ask' || G.choice)) return;
    if (G.noHints) { staticSay('This one is all yours!', 2000); return; }
    if (G.rung > 0 && kit.time - G.rungAt < 4) { stat.squash(0.3); staticSay('Wait for it…', 1200); return; }
    const lk = ladderKey();
    const lad = hintsCfg[lk] || [];
    if (G.rung >= 4) { staticSay(W(lad[3] || ''), 3500); return; }
    G.rung++; G.rungAt = kit.time;
    if (G.rung === 1) staticPoint();
    else if (G.rung === 2) staticSay(W(lad[1] || ''), 6500);
    else if (G.rung === 3) showInset(lk, W(lad[2] || ''));
    else { staticSay(W(lad[3] || ''), 6000); staticDoesOne(lk); }
  }
  async function staticDoesOne(lk) {
    // rung 4: Static does one move and you finish; the next item is done alone
    const it = it0(), my = run;
    G.noHintsNext = true;
    await kit.after(600);
    if (my !== run || G.item !== it) return;
    stat.hop(1.0);
    if (lk === 'pack' && G.phase === 'pack') {
      for (const n of [100, 10]) while (my === run && G.phase === 'pack' && canPack(G.left, G.tray, n)) { while (G.busy && my === run) await kit.after(40); doPack(n === 100 ? 'left' : 'up'); await kit.after(200); }
    } else if (lk === 'leftovers' && G.phase === 'ask') {
      const a = it.ask[G.askIndex];
      const pickOrder = ['split', 'count', 'more', 'leave'].filter((id) => id !== a.means && !G.gone.has(id) && !(id === 'more' && divide(it.tacos, it.tray).r === 0));
      if (pickOrder[0]) { G.gone.add(pickOrder[0]); signEls[pickOrder[0]].classList.add('is-gone'); setRail(); sfx.play('whooshDown', { dur: 0.3 }); sfx.play('staticGiggle', { gain: 0.6 }); }
    } else if (G.choice) {
      const P = G.choice;
      if (lk === 'estimate') {
        const vals = Array.from(P.box.querySelectorAll('.tt-tile')).map((t) => nums(t.textContent)[0]);
        let big = -1; vals.forEach((v, k) => { if (k !== P.answer && (big < 0 || v > vals[big])) big = k; });
        if (big >= 0) { P.gone.add(big); P.box.querySelectorAll('.tt-tile')[big].classList.add('is-gone'); if (P.sel === big) choiceKey('right'); }
      } else if (P.kind === 'step1' || P.kind === 'equation') { P.sel = P.answer; P.box.querySelectorAll('.tt-tile').forEach((t, k) => t.classList.toggle('is-on', k === P.sel)); kit.after(500, () => { if (G.choice === P) choiceKey('click'); }); }
    }
    guideGlow();
  }
  function showInset(lk, text) {
    hideHelp();
    const box = mk('tt-inset', '<div class="tt-inset__k">TALLY SHOWS YOU</div><div class="tt-inset__g"></div><div class="tt-inset__l"></div>');
    const gEl = box.querySelector('.tt-inset__g'), lEl = box.querySelector('.tt-inset__l');
    S.view.appendChild(box);
    G.inset = box;
    const parts = String(text || '').split(/(?<=[.!?])\s+/).filter(Boolean);
    const vis = {
      pack: ['', '<span class="is-ten"></span>', '<span class="is-ten"></span><span></span>', '<span class="is-ten"></span><span></span><span></span>'],
      leftovers: ['<span class="is-dot"></span>'.repeat(10), '<span></span><span></span><span></span>', '<span></span><span></span>', '<span></span><span></span><span class="is-dot"></span><span class="is-dot"></span>'],
    }[lk] || [];
    let k = 0;
    const stop = kit.every(1300, () => {
      if (G.inset !== box) { stop(); return; }
      if (k < parts.length) {
        const p = document.createElement('p'); p.textContent = parts[k]; p.className = 'is-new';
        lEl.querySelectorAll('p').forEach((x) => x.classList.remove('is-new'));
        lEl.appendChild(p);
        gEl.innerHTML = vis[Math.min(k, vis.length - 1)] || '';
        sfx.play('menuMove', { i: k % 5, gain: 0.45 });
      }
      k++;
      if (k > parts.length + 6) { stop(); hideHelp(); }
    });
    const p0 = document.createElement('p'); p0.textContent = parts[0] || ''; lEl.appendChild(p0); gEl.innerHTML = vis[0] || ''; k = 1;
  }
  function hideHelp() { if (G.inset) { G.inset.remove(); G.inset = null; } }

  // ── remix: the Order writer ──
  async function remixStart(my) {
    hud.title(`${qTitle} · Order writer`);
    hud.level(1, 1);
    const saved = ctx.store.get(remixCfg.saveKey, []) || [];
    G.phase = 'card'; setRail();
    const k = await S.card({ kind: 'remixIntro', kicker: 'REMIX', title: 'Order writer', lines: [remixCfg.ask || 'Write an order for a friend.', { text: '← → tacos, ↑ ↓ tray size, CLICK sets it.', small: true },
      saved.length ? { text: `Saved orders: ${saved.length}.`, small: true } : null],
    keys: [{ key: 'space', label: 'WRITE ONE', primary: true }].concat(saved.length ? [{ key: 'right', label: "PLAY A FRIEND'S" }] : []) });
    if (my !== run) return;
    if (k === 'right' && saved.length) return playOrder(my, saved[0]);
    maker();
  }
  function maker() {
    G.phase = 'maker'; G.item = { type: 'maker', li: 0, ii: 0, id: 'maker', ask: [] };
    G.maker = G.maker || { tacos: 50, tray: 6 };
    hideSigns(); custPin.show(false); resetCart(); platePin.show(false); seatsPin.show(false);
    setOrder('<b>Order writer:</b> pick the tacos and the tray size. Leave some leftovers!');
    ask('Write a taco order for a friend.');
    eqEl.style.display = 'none';
    if (!G.makerEl) { G.makerEl = mk('tt-maker'); S.view.appendChild(G.makerEl); }
    G.makerEl.style.display = '';
    say('A good order leaves leftovers. Then the question decides!', 'happy');
    setRail();
    makerRender();
  }
  function makerRender() {
    const M = G.maker;
    G.tacos = M.tacos; G.tray = M.tray; G.left = M.tacos; G.trays = 0;
    PL.shown = Math.min(M.tacos, PILE_CAP);
    sizePin.show(!S.lean); sizePin.set(`${ICON_TRAY}${M.tray} tacos a tray`, true);
    counters();
    const A = remixAnswers(M.tacos, M.tray);
    G.makerEl.classList.toggle('is-bad', A.r === 0);
    G.makerEl.innerHTML = `<div class="tt-maker__k">TACOS · TRAY SIZE</div><div class="tt-maker__n"><span class="s25-key">←</span>${fmt(M.tacos)}<span class="s25-key">→</span> · <span class="s25-key">↓</span>${M.tray}<span class="s25-key">↑</span></div>
      <div class="tt-maker__k">${esc(equationFor(M.tacos, M.tray))}</div>
      ${A.r ? `<div class="tt-maker__a"><span>ONE MORE TRAY</span><b>${fmt(A.more)}</b><span>LEAVE THEM</span><b>${fmt(A.leave)}</b><span>COUNT THEM</span><b>${A.count}</b><span>SPLIT THEM</span><b>${esc(fmtAns(A.split))}</b></div>` : '<div class="tt-maker__bad">No leftovers! Pick a pile that leaves some.</div>'}`;
  }
  function makerKey(key, repeat, fast) {
    const M = G.maker; if (!M) return;
    const lo = (remixCfg.tacos && remixCfg.tacos.min) || 10, hi = (remixCfg.tacos && remixCfg.tacos.max) || 999;
    const tlo = (remixCfg.tray && remixCfg.tray.min) || 2, thi = (remixCfg.tray && remixCfg.tray.max) || 9;
    if (key === 'left' || key === 'right') { M.tacos = Math.max(lo, Math.min(hi, M.tacos + (key === 'right' ? 1 : -1) * (fast ? 10 : 1))); sfx.play('count', { i: M.tacos % 11, gain: 0.6 }); makerRender(); return; }
    if (key === 'up' || key === 'down') { if (repeat) return; M.tray = Math.max(tlo, Math.min(thi, M.tray + (key === 'up' ? 1 : -1))); sfx.play('menuMove', { i: M.tray }); makerRender(); return; }
    if (repeat || (key !== 'space' && key !== 'click')) return;
    const A = remixAnswers(M.tacos, M.tray);
    if (!A.r) { nope(key, 'No leftovers! Pick a pile that leaves some.'); return; }
    pickQuestion();
  }
  async function pickQuestion() {
    const my = run, M = G.maker;
    G.makerEl.style.display = 'none';
    const ids = ['more', 'leave', 'count', 'split'];
    const qs = ids.map((id) => fill(REMIX_Q[id], { tacos: fmt(M.tacos), tray: M.tray }));
    const k = await choose({ kicker: 'PICK THE CUSTOMER\'S QUESTION', ask: 'Which question will your friend answer?', leanAsk: LEAN_ASK.remixQ, choices: qs, answer: 0, kind: 'remixQ' });
    if (my !== run) return;
    const order = { tacos: M.tacos, tray: M.tray, means: ids[k] };
    const saved = (ctx.store.get(remixCfg.saveKey, []) || []).filter((x) => x && !(x.tacos === order.tacos && x.tray === order.tray && x.means === order.means));
    saved.unshift(order);
    ctx.store.set(remixCfg.saveKey, saved.slice(0, remixCfg.maxSaved || 5));
    S.burst(new T.Vector3(0, 5, 0), { count: 20 });       // the card that follows has its sound
    G.phase = 'card'; setRail();
    const A = remixAnswers(M.tacos, M.tray);
    const c = await S.card({ kind: 'orderCard', kicker: S.lean ? null : 'ORDER SAVED', title: `${fmt(M.tacos)} ÷ ${M.tray}`, lines: [qs[k], { text: `Your friend should pick ${(signCfg[ids[k]] || {}).sign || ids[k]}: ${fmtAns(A[ids[k]])}.`, small: true }],
      keys: [{ key: 'space', label: 'PLAY IT', primary: true }, { key: 'right', label: 'WRITE ANOTHER' }] });
    if (my !== run) return;
    if (c === 'right') return maker();
    playOrder(my, order);
  }
  function remixItem(o) {
    const { q, r } = divide(o.tacos, o.tray);
    return { type: 'pack', tacos: o.tacos, tray: o.tray, scored: false, remix: true, story: `A friend's order: ${fmt(o.tacos)} tacos, ${o.tray} to a tray.`,
      quotient: q, remainder: r, equation: equationFor(o.tacos, o.tray), ask: [{ who: 'Pip', q: fill(REMIX_Q[o.means] || REMIX_Q.more, { tacos: fmt(o.tacos), tray: o.tray }), means: o.means, answer: answerFor(o.means, q, r, o.tray) }],
      after: `${equationFor(o.tacos, o.tray)}. The question decided.` };
  }
  function playOrder(my, o) {
    if (G.makerEl) G.makerEl.style.display = 'none';
    const def = remixItem(o);
    G.levelItems = [def]; G.ii = 0; G.li = 0;
    itemStart(my, { def });
  }
  async function remixSolved(my) {
    if (!G.completed) { G.completed = true; ctx.progress(1, 'friend order served'); ctx.complete({ stars: 3, score: 1, data: { remix: true } }); }
    await kit.after(200);
    if (my !== run) return;
    maker();
  }

  // ── per-frame: tacos, cart, characters ──
  function writeTacos(t) {
    const u = G.unit === 'tacos' || !G.unit ? 'tacos' : G.unit;
    const shell = u === 'tacos' ? tacoShell : unitMesh(u);
    const fillM = u === 'tacos' ? tacoFill : null;
    for (const key of Object.keys(unitMeshes)) if (unitMeshes[key] !== shell) unitMeshes[key].count(0);
    if (u !== 'tacos') { tacoShell.count(0); tacoFill.count(0); }
    // pile scale: past 360 tacos the mountain grows instead of the count
    const want = G.left > PILE_CAP ? Math.min(1.1, Math.cbrt(G.left / PILE_CAP)) : 1;
    PL.s += (want - PL.s) * 0.15;
    PL.wob = Math.max(0, PL.wob - 0.06);
    const wob = rm() ? 0 : Math.sin(t * 30) * PL.wob * 0.08;
    const cols = UNIT_COL[u];
    let n = 0, top = 0;
    const sz = u === 'tacos' ? 1 : 1;
    for (let i = 0; i < PL.shown && i < slots.length; i++) {
      const s = slots[i];
      const x = PILE[0] + s.x * PL.s, y = PY + s.y * PL.s * (1 + wob), z = PILE[2] + s.z * PL.s;
      const k2 = PL.s * sz * TS;
      shell.set(n, x, y, z, k2, k2, k2, s.ry, cols ? cols[s.c % cols.length] : SHELL, s.rx, 0);
      if (fillM) fillM.set(n, x, y + 0.47 * k2, z, k2, k2, k2, s.ry, FILLS[s.c], s.rx, 0);
      top = Math.max(top, s.y + 0.7);
      n++;
    }
    PL.top += (top - PL.top) * 0.2;
    // flyers
    const tt = now();
    G.fly = G.fly.filter((f) => tt < f.t0 + f.dur + 0.05);
    for (const f of G.fly) {
      if (n >= PILE_CAP + FLY_CAP) break;
      const k = Math.max(0, Math.min(1, (tt - f.t0) / f.dur));
      if (tt < f.t0) continue;
      const x = f.x0 + (f.x1 - f.x0) * k, z = f.z0 + (f.z1 - f.z0) * k, y = f.y0 + (f.y1 - f.y0) * k + Math.sin(Math.PI * k) * 2.4;
      shell.set(n, x, y, z, TS, TS, TS, f.ry + k * 4, cols ? cols[f.c % cols.length] : SHELL, 0, 0);
      if (fillM) fillM.set(n, x, y + 0.47 * TS, z, TS, TS, TS, f.ry + k * 4, FILLS[f.c % 3], 0, 0);
      n++;
    }
    // the plate
    for (let k = 0; k < G.plateN && k < PLATE_CAP; k++) {
      const p = plateSpot(k);
      const y = p[1] + (plateG.position.y - PY);
      shell.set(n, p[0], y, p[2], TS, TS, TS, p[3], cols ? cols[k % cols.length] : SHELL, 0, 0);
      if (fillM) fillM.set(n, p[0], y + 0.47 * TS, p[2], TS, TS, TS, p[3], FILLS[k % 3], 0, 0);
      n++;
    }
    shell.count(n); shell.commit();
    if (fillM) { fillM.count(n); fillM.commit(); }
  }
  function slotPos(kind, i) {
    const x0 = CART_X + CART.ox, z0 = CART_Z;
    if (kind === 'o') return [x0 + OX, CART_TOP + i * TRAY_H, z0];
    if (kind === 't') return [x0 + T0X + (i % 3) * 1.45, CART_TOP, z0 - 1.75 + Math.min(2, Math.floor(i / 3)) * 1.75 + (i >= 9 ? 0.5 : 0)];
    const p = [[-3.6, -1.3], [-3.6, 1.3]][i % 2];
    return [x0 + p[0], CART_TOP + Math.floor(i / 2) * 3.32, z0 + p[1]];
  }
  function writeCart(t) {
    const tt = now();
    const u = G.unit || 'tacos';
    const loafC = LOAF_COL[u] || SHELL;
    let nb = 0, np = 0;
    const H = G.huns.length;
    const litN = G.model ? G.model.lit : -1;
    const tray = (x, y, z, col, lit, sc = 1) => {
      if (nb >= 140) return;
      traysBody.set(nb, x, y + 0.08 * sc, z, sc, sc, sc, 0, lit ? LIT : col);
      traysLoaf.set(nb, x, y + 0.23 * sc, z, sc, sc, sc, 0, lit ? '#ffe566' : loafC);
      nb++;
    };
    const pallet = (x, y, z, lit, sc = 1) => {
      if (np >= 8) return;
      palletBase.set(np, x, y + 0.11 * sc, z, sc);
      palletBody.set(np, x, y + 1.72 * sc, z, sc, sc, sc, 0, lit ? '#fff3b8' : '#ffffff');
      palletWrap.set(np, x, y + 1.72 * sc, z, sc);
      palletBand.set(np, x, y + 1.9 * sc, z, sc, sc, sc, 0, lit ? '#ffd21a' : '#35dc8a');
      np++;
    };
    const anim = (ent, target) => {
      if (ent.mode === 'pop') {
        if (tt < ent.t0) return null;
        const k = Math.min(1, (tt - ent.t0) / 0.18);
        return { p: target, sc: 0.6 + 0.4 * k + Math.sin(Math.PI * k) * 0.25 };
      }
      if (tt < ent.t0) return null;
      const k = ent.dur ? Math.min(1, (tt - ent.t0) / ent.dur) : 1;
      if (k >= 1) { ent.mode = 'done'; return { p: target, sc: 1 }; }
      const a = [BELT.x0 + 0.8, BELT.y, BELT.z], b = [BELT.x1, BELT.y, BELT.z];
      if (k < 0.55) { const u2 = k / 0.55; return { p: [a[0] + (b[0] - a[0]) * u2, a[1], a[2]], sc: 1 }; }
      const u2 = (k - 0.55) / 0.45;
      return { p: [b[0] + (target[0] - b[0]) * u2, b[1] + (target[1] - b[1]) * u2 + Math.sin(Math.PI * u2) * 1.6, b[2] + (target[2] - b[2]) * u2], sc: 1 };
    };
    G.huns.forEach((e, i) => { const a = anim(e, slotPos('h', i)); if (a) pallet(a.p[0], a.p[1], a.p[2], litN > i * 100, a.sc); });
    G.tens.forEach((e, j) => { const a = anim(e, slotPos('t', j)); if (!a) return; for (let k = 0; k < 10; k++) tray(a.p[0], a.p[1] + k * TRAY_H * a.sc, a.p[2], ZONE.t, litN > H * 100 + j * 10 + k, a.sc); });
    const Tn = G.tens.length;
    G.ones.forEach((e, i) => { const a = anim(e, slotPos('o', i)); if (a) tray(a.p[0], a.p[1], a.p[2], ZONE.o, litN > H * 100 + Tn * 10 + i, a.sc); });
    for (const g of G.ghosts) {
      if (tt > g.t0 + g.dur) continue;
      const k = Math.max(0, Math.min(1, (tt - g.t0) / g.dur));
      const x = g.from[0] + (g.to[0] - g.from[0]) * k, y = g.from[1] + (g.to[1] - g.from[1]) * k + Math.sin(Math.PI * k) * 1.2, z = g.from[2] + (g.to[2] - g.from[2]) * k;
      if (g.kind === 'h') pallet(x, y, z, false, 1 - k * 0.3);
      else if (g.kind === 't') { for (let q = 0; q < 10; q++) tray(x, y + q * TRAY_H, z, ZONE.t, false, 1 - k * 0.2); }
      else tray(x, y + (g.k || 0) * 0.05, z, ZONE.o, false, 1 - k * 0.3);
    }
    if (G.extra) tray(G.extra.x, G.extra.y, G.extra.z, '#ffffff', false, 1);
    if (G.mini) { miniCart.visible = true; miniCart.position.set(G.mini.x, PY + 0.45 + (rm() ? 0 : Math.abs(Math.sin(t * 14)) * 0.15), G.mini.z); miniCart.rotation.z = rm() ? 0 : Math.sin(t * 9) * 0.08; for (let k = 0; k < G.mini.n; k++) tray(G.mini.x, PY + 0.62 + k * TRAY_H, G.mini.z, ZONE.o, false, 0.8); }
    else miniCart.visible = false;
    traysBody.count(nb); traysLoaf.count(nb); traysBody.commit(); traysLoaf.commit();
    palletBase.count(np); palletBody.count(np); palletWrap.count(np); palletBand.count(np);
    palletBase.commit(); palletBody.commit(); palletWrap.commit(); palletBand.commit();
    // the cart itself (rolls, wobbles)
    CART.spin += (CART.ox - (CART.lastOx || 0)) * 2.6; CART.lastOx = CART.ox;
    cartG.position.x = CART_X + CART.ox;
    [[-4.8, -2.7], [4.8, -2.7], [-4.8, 2.7], [4.8, 2.7]].forEach(([x, z], k) => wheels.set(k, x, PY + 0.36, z, 1, 1, 1, CART.spin, null, Math.PI / 2, 0));
    wheels.count(4); wheels.commit();
  }
  function writeBelt(t, dt) {
    if (BLT.run) BLT.off = (BLT.off + dt * 6) % 0.7;
    BLT.shake = Math.max(0, BLT.shake - dt * 3);
    beltG.position.x = (BELT.x0 + BELT.x1) / 2 + (rm() ? 0 : Math.sin(t * 60) * BLT.shake * 0.18);
    for (let k = 0; k < 11; k++) slats.set(k, -beltLen / 2 + ((k * 0.7 + BLT.off) % (beltLen)), 0.17, 0);
    slats.count(11); slats.commit();
    if (springG.visible) {
      const k = SPR.k, h = Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * 2.4 * (1 - Math.max(0, k - 0.6) / 0.4) + (rm() ? 0 : Math.sin(k * 40) * 0.15 * (1 - k));
      for (let i = 0; i < 6; i++) coil.set(i, 0, (i / 5) * h, 0, 1, 1, 1, 0);
      coil.count(6); coil.commit();
      springHead.position.y = h + 0.4;
    }
  }
  function writeBulbs(t) {
    const lit = Math.round((G.ordersDone / Math.max(1, G.totalOrders)) * BULB.length) + 2;
    BULB.forEach(([x, y, z], k) => { const on = k < lit; const tw = on && !rm() ? 0.85 + 0.15 * Math.sin(t * 3 + k) : 1; bulbs.set(k, x, y, z, on ? tw : 0.8, on ? tw : 0.8, on ? tw : 0.8, 0, on ? S.colors[k % 6] : '#c5c9ce'); });
    bulbs.count(BULB.length); bulbs.commit();
  }
  S.onFrame((dt, t) => {
    writeTacos(t);
    writeCart(t);
    writeBelt(t, dt);
    writeBulbs(t);
    // ferris wheel turns
    ferris.rotation.z = rm() ? 0 : -t * 0.12;
    for (let i = 0; i < 8; i++) { const a = ferris.rotation.z + (i * Math.PI) / 4; gondolas.set(i, 23.5 + Math.cos(a) * 6.2, 9.2 + Math.sin(a) * 6.2 - 0.7, -16.6, 1, 1, 1, 0, GCOL[i]); }
    gondolas.count(LEAN ? 0 : 8); gondolas.commit();
    // Tally: works the counter, sways at idle, leans out to the customer
    R.x += (R.tx - R.x) * Math.min(1, dt * 4);
    tally.obj.position.x = R.x + (rm() ? 0 : Math.sin(t * 0.8) * 0.25); tally.obj.position.z = R.z;
    tally.obj.material.rotation = rm() ? 0 : Math.sin(t * 1.6) * 0.03 + (G.phase === 'toy' ? Math.sin(t * 6) * 0.04 : 0);
    if (G.moodT > 0) { G.moodT -= dt; if (G.moodT <= 0) tally.setMood('happy'); }
    // Static: peeks from behind the napkin dispenser; inches toward the plate when there are leftovers
    if (!SP.busy) {
      const h = (G.plateN > 0 || (G.phase === 'pack' && G.left > 0 && G.left < G.tray)) ? [PLATE[0] - 2.3, PY, PLATE[2] - 0.5] : SP.home || STATIC_HOME;
      SP.x += (h[0] - SP.x) * Math.min(1, dt * 3); SP.y += (h[1] - SP.y) * Math.min(1, dt * 3); SP.z += (h[2] - SP.z) * Math.min(1, dt * 3);
      const atHome = h === STATIC_HOME;
      const want = atHome ? 0.45 + (rm() ? 0 : Math.max(0, Math.sin(t * 0.9)) * 0.35) : 0;
      SP.sunk += (want - SP.sunk) * Math.min(1, dt * 4);
    }
    stat.obj.position.x = SP.x; stat.obj.position.z = SP.z; stat.y0 = SP.y - SP.sunk * 1.0;
    stat.obj.userData.floor = SP.y;
    // customers walk
    for (const c of Object.values(custSprites)) {
      const sp = Math.min(1, dt * 3.2);
      const dx = c.tx - c.x;
      c.x += dx * sp; c.z += (c.tz - c.z) * sp;
      c.spr.obj.position.x = c.x; c.spr.obj.position.z = c.z;
      c.spr.obj.material.rotation = rm() || Math.abs(dx) < 0.1 ? 0 : Math.sin(t * 12) * 0.08;
      c.spr.obj.visible = c.x < 28 && c.x > -26;
    }
    // idle: Static points by itself after 20 s (rung 1)
    const it = G.item;
    if ((G.phase === 'pack' || G.phase === 'ask' || G.choice) && it && !it.guided && !G.noHints && !S.cardOpen && !G.busy) {
      G.idle += dt;
      if (G.idle > 20) { G.idle = 0; G.rung = Math.max(G.rung, 1); G.rungAt = kit.time; staticPoint(); }
    }
    if (G.phase === 'toy') {
      G.toyT += dt / (kit.settings.timeScale || 1);   // easier controls: Slower keeps free play open longer
      const sec = (it && it.seconds) || 15;
      if (!G.busy && ((G.toyT >= sec && G.toyPresses >= 8) || G.toyT >= 25) && (S.settled(1200) || G.toyT > 45)) { G.phase = 'card'; endToy(); }
    }
    stepHold();
    if (!LEAN) { stepBunting(t); stepBalloons(t); }
  });

  // ── test hooks ──
  const hooks = {
    state() {
      const it = G.item;
      return { level: G.li + 1, item: G.ii, id: it && it.id, type: it && it.type, phase: G.phase, tacos: G.tacos, tray: G.tray, left: G.left, trays: G.trays,
        packs: G.packCount, packList: G.packs.slice(), askIndex: G.askIndex, seats: G.shown.slice(), plate: G.plateN, busy: G.busy, locked: G.phase === 'ask' && kit.time < G.lockUntil,
        choice: G.choice ? { kind: G.choice.kind, sel: G.choice.sel, answer: G.choice.answer } : null, gone: Array.from(G.gone), firstTrySigns: firstTrySigns(), finalePacks: G.finalePacks,
        completed: G.completed, mode: ctx.mode, card: S.cardKind || (kit.cards.open ? kit.cards.current : null), ordersDone: G.ordersDone, stats: S.stats() };
    },
    get level() { return G.li + 1; },
    win() { run++; S.closeCard(); kit.cards.close(); if (G.choice) G.choice.done(0); G.log = []; for (let k = 0; k < 12; k++) G.log.push({ li: 0, id: 'w' + k, firstTry: true }); G.finalePacks = 12; G.completed = false; G.busy = false; finish(); },
    /** Plays legitimately with key presses. bot({ until: (state) => bool }) stops early (for screenshots). */
    async bot(o = {}) {
      const press = async (k) => { await keys.press(k, 40); await kit.after(40); };
      let toyK = 0;
      while (alive && !G.completed) {
        if (o.until && o.until(hooks.state())) return false;
        if (kit.cards.open || S.cardOpen) { await kit.tap('space', 200, 40); continue; }
        if (G.choice) { const P = G.choice; await press(P.sel === P.answer ? 'space' : 'right'); continue; }
        if (G.phase === 'toy') { if (G.toyPresses >= 10) { await kit.after(200); continue; } /* enough toy presses: let the last action play out (free play ends only when the stage is quiet) */ if (G.busy) { await kit.after(60); continue; } await press(['right', 'up', 'down', 'right', 'left', 'click', 'right', 'down'][toyK++ % 8]); await kit.after(380); continue; }
        if (G.phase === 'maker') { await press('click'); await kit.after(150); continue; }
        if (G.busy || !['pack', 'ask'].includes(G.phase)) { await kit.after(60); continue; }
        if (G.phase === 'ask' && kit.time < G.lockUntil) { await kit.after(80); continue; }
        const k = botKey();
        if (!k) { await kit.after(80); continue; }
        await press(k);
        await kit.after(30);
      }
      return G.completed;
    },
  };
  /** One scripted jam and one scripted wrong sign (LEAVE on the first "more") per level (spec §11). */
  function botKey() {
    const it = G.item; if (!it) return null;
    if (isRemix) return wantKey();
    if (G.phase === 'pack' && !it.guided && !G.botJam[G.li] && G.trays === 0) {
      G.botJam[G.li] = true;
      // lean: a pad not taught yet is off the bar (setRail: TENS from level 2, HUNDREDS from level 4), so the jam uses only a key the player can see
      if (!canPack(G.left, G.tray, 100) && (!S.lean || G.li >= 3)) return 'left';
      if (!canPack(G.left, G.tray, 10) && (!S.lean || G.li >= 1)) return 'up';
    }
    if (G.phase === 'ask' && !it.guided && !G.botWrong[G.li]) {
      const a = it.ask[G.askIndex];
      if (a && a.means === 'more' && G.wrongs === 0) { G.botWrong[G.li] = true; return 'up'; }
    }
    return wantKey();
  }

  window.__game = hooks;
  start();

  return {
    destroy() {
      alive = false; run++;
      for (const off of offs) off();
      if (kit.el) kit.el.classList.remove('tt-on');
      hideHelp(); hideSigns();
      try { for (const x of own) x.dispose(); skyMat.dispose(); starMat.dispose(); } catch (_) { /* gone */ }
      S.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() {},
    resume() { const it = G.item; if (it && it.story && kit.settings.readAloud && G.phase !== 'done') sfx.say(it.story); },
  };
}
