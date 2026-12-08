// The Fraction Rail (math-05, `rail-hop`): the pure core. No three.js, no DOM, so the rules can be checked on
// their own (selfTest) and the activity (railhop.js) only draws what this says.
// Spec: docs/curriculum/games/rail-hop.md §11. A spot on the rail is a fraction { a, b } = a/b units from 0.

export const gcd = (x, y) => { x = Math.abs(x); y = Math.abs(y); while (y) [x, y] = [y, x % y]; return x || 1; };
export const frac = (a, b) => ({ a, b });
/** Same spot? a·d = c·b */
export const same = (f, g) => f.a * g.b === g.a * f.b;
export const reduce = (f) => { const g = gcd(f.a, f.b); return { a: f.a / g, b: f.b / g }; };
export const value = (f) => f.a / f.b;
export const str = (f) => `${f.a}/${f.b}`;

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
export const numWord = (n) => (n >= 0 && n < ONES.length ? ONES[n] : String(n));
export const DEFAULT_NAMES = { 2: ['half', 'halves'], 3: ['third', 'thirds'], 4: ['fourth', 'fourths'], 5: ['fifth', 'fifths'], 6: ['sixth', 'sixths'],
  8: ['eighth', 'eighths'], 10: ['tenth', 'tenths'], 12: ['twelfth', 'twelfths'] };
/** The unit's name: "fourth" / "fourths"; d = 1 is the uncut rail ("whole" / "wholes"). */
export function unitName(d, plural = true, names = DEFAULT_NAMES) {
  if (d === 1) return plural ? 'wholes' : 'whole';
  const n = names[d] || names[String(d)] || DEFAULT_NAMES[d] || [`${d}th`, `${d}ths`];
  return plural ? n[1] : n[0];
}
/** nameOf(3, 4) → "three fourths"; nameOf(1, 2) → "one half". */
export const nameOf = (n, d, names = DEFAULT_NAMES) => `${numWord(n)} ${unitName(d, n !== 1, names)}`;

/** The cut list for a level: `cuts` in levels 1-4, `cutsLate` from level 5. */
export const cutsFor = (cfg, level) => (level >= 5 ? cfg.cutsLate || cfg.cuts : cfg.cuts) || [1, 2, 3, 4, 6, 8];
export const cutAt = (cuts, i) => cuts[Math.max(0, Math.min(cuts.length - 1, i))];

// ---- rail state: { ci (cut index), d (parts per unit), pos (hops from 0), stall: [hop counts at each stall] }
export const initState = (cuts, ci = 0) => ({ ci, d: cutAt(cuts, ci), pos: 0, stall: [] });
export const hop = (s) => ({ ...s, pos: s.pos + 1 });
/** BACK never goes below 0 (a little bonk on post 0). */
export const back = (s) => ({ ...s, pos: Math.max(0, s.pos - 1) });
/** CUT (dir +1) / CUT BACK (dir -1): a new cut for every unit; Pip goes back to 0. */
export function cut(s, dir, cuts) {
  const ci = Math.max(0, Math.min(cuts.length - 1, s.ci + dir));
  return { ...s, ci, d: cuts[ci], pos: 0, stall: [] };
}
export const landing = (s) => ({ a: s.pos, b: s.d });
/** Is the lamp on a mark of this cut? (lamp a/b sits on a mark of d iff b divides a·d) */
export const reachable = (lamp, d) => (lamp.a * d) % lamp.b === 0;
/** How many hops of 1/d reach the lamp (null when it hangs between marks). */
export const hopsTo = (lamp, d) => (reachable(lamp, d) ? (lamp.a * d) / lamp.b : null);
/** The smallest cut in the list that reaches the lamp. */
export const smallestCut = (lamp, cuts) => cuts.find((d) => reachable(lamp, d)) ?? null;

/** LAND at the state's spot: 'lit' | 'sameSpot' | 'short' | 'long' | 'betweenMarks'. */
export function judgeLand(s, lamp) {
  const at = landing(s);
  if (same(at, lamp)) return at.b === lamp.b ? 'lit' : 'sameSpot';
  if (!reachable(lamp, s.d)) return 'betweenMarks';
  return value(at) < value(lamp) ? 'short' : 'long';
}

export const spacesFromMarks = (m) => m + 1;
/** The jumps of a ride with stalls at the given hop counts: [2, 5] stalls + land at 5 → [2, 3]. */
export function combo(stalls, landAt) {
  const pts = [0, ...stalls.filter((x) => x > 0 && x < landAt), landAt], out = [];
  for (let i = 1; i < pts.length; i++) out.push(pts[i] - pts[i - 1]);
  return out;
}
/** Two splits are different unless they are the same jumps (as spots), in any order. */
export function differentSplit(j1, d1, j2, d2) {
  const key = (j, d) => j.map((n) => str(reduce({ a: n, b: d }))).sort().join('+');
  return key(j1, d1) !== key(j2, d2);
}
/** equationOf([2, 3], 8) → "5/8 = 2/8 + 3/8" */
export const equationOf = (jumps, d) => `${jumps.reduce((s, x) => s + x, 0)}/${d} = ${jumps.map((n) => `${n}/${d}`).join(' + ')}`;
/** multipleOf(5, 4) → "5/4 = 5 × 1/4" */
export const multipleOf = (n, d) => `${n}/${d} = ${n} × 1/${d}`;

/**
 * Stars (§4, never for speed): 1 for the long rail lit, 2 for 10+ lamps lit on the first LAND, 3 for that plus both
 * two-way rides done with no hint.
 */
export function starsFor(stats, cfg = {}) {
  if (!stats.finale) return 1;
  let s = 1;
  if (stats.firstTry >= 10) s = 2;
  if (s === 2 && stats.combosNoHint >= 2) s = 3;
  return s;
}

// ---- a tiny exact evaluator for the choice cards ("5/4 = 5 × 1/4", "2/6 + 1/6", "3 ÷ 4")
const fr = (a, b = 1) => reduce({ a, b });
const add = (x, y) => fr(x.a * y.b + y.a * x.b, x.b * y.b);
const mul = (x, y) => fr(x.a * y.a, x.b * y.b);
/** Evaluates one side: terms joined by + or −, each term a product of numbers or fractions. Null if it cannot. */
export function evalSide(s) {
  const src = String(s).replace(/−/g, '-').replace(/\s+/g, '');
  if (!/^[\d/×x*+\-÷]+$/.test(src)) return null;
  let total = fr(0), sign = 1;
  for (const tok of src.split(/([+-])/)) {
    if (tok === '+') { sign = 1; continue; } if (tok === '-') { sign = -1; continue; }
    if (!tok) continue;
    let prod = null;
    for (const f of tok.split(/[×x*]/)) {
      const m = f.match(/^(\d+)(?:[/÷](\d+))?$/); if (!m) return null;
      const b = m[2] === undefined ? 1 : Number(m[2]); if (b === 0) return null;
      const v = fr(Number(m[1]), b); prod = prod ? mul(prod, v) : v;
    }
    total = add(total, sign > 0 ? prod : fr(-prod.a, prod.b));
  }
  return total;
}
/** "lhs = rhs" is true? (no "=" → null) */
export function equationTrue(s) {
  const parts = String(s).split('='); if (parts.length !== 2) return null;
  const l = evalSide(parts[0]), r = evalSide(parts[1]);
  return !!(l && r && same(l, r));
}
const parseFrac = (s) => { const m = String(s).match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/); return m ? { a: Number(m[1]), b: Number(m[2]) } : null; };

/** The lamps an item hangs ([a, b] lists → { a, b }). */
export const lampsOf = (it) => (it.lamps ? it.lamps : it.lamp ? [it.lamp] : []).map(([a, b]) => ({ a, b }));
/** The rail an item rides on: { posts: [0, 1, 2] } unless it says otherwise; level 6 is the long rail. */
export const railOf = (it, cfg) => (it.rail && it.rail.posts) || (cfg.rail && cfg.rail.posts) || [0, 1, 2];
/** The far end of a rail in units (lamps must hang on it). The short rail runs on to 2½. */
export const railEnd = (posts) => (posts[posts.length - 1] >= 4 ? posts[posts.length - 1] : posts[posts.length - 1] + 0.5);

/**
 * Checks the content against the rules (spec §11). Returns [{ name, ok, detail }].
 */
export function selfTest(cfg) {
  const out = [];
  const check = (name, ok, detail = '') => out.push({ name, ok: !!ok, detail: String(detail) });
  const levels = cfg.levels || [];
  check('six levels', levels.length === 6, levels.length);
  for (const lv of levels) {
    const cuts = cutsFor(cfg, lv.id);
    const answers = [];
    for (const [i, it] of (lv.items || []).entries()) {
      const tag = `L${lv.id}#${i + 1} ${it.type}`;
      const lamps = lampsOf(it);
      if (lamps.length && it.type !== 'equation') check(`${tag}: every lamp is reachable with a cut of the level`, lamps.every((l) => smallestCut(l, cuts) != null), lamps.map(str).join(' '));
      const end = railEnd(railOf(it, cfg));
      if (lamps.length) check(`${tag}: no lamp past the rail's end (${end})`, lamps.every((l) => value(l) <= end && value(l) > 0), lamps.map(str).join(' '));
      if (Array.isArray(it.choices)) {
        check(`${tag}: answer index in range`, Number.isInteger(it.answer) && it.answer >= 0 && it.answer < it.choices.length, it.answer);
        answers.push(it.answer);
      }
      if (it.type === 'name') check(`${tag}: answer = lampAt / (marks + 1)`, it.choices[it.answer] === `${it.lampAt}/${spacesFromMarks(it.marks)}`, it.choices[it.answer]);
      if (it.type === 'equal') {
        const m = [0, ...it.staticMarks.slice().sort((x, y) => x - y), 1], gaps = m.slice(1).map((x, k) => +(x - m[k]).toFixed(6));
        check(`${tag}: Static's marks are not equal`, new Set(gaps).size > 1, gaps.join(' '));
      }
      if (it.type === 'join' || it.type === 'separate' || it.type === 'missing') {
        const [sa, sb] = it.start;
        const want = it.type === 'join' ? { a: sa + it.hops, b: sb } : it.type === 'separate' ? { a: sa - it.back, b: sb } : { a: it.lamp[0] - sa, b: sb };
        const got = parseFrac(it.choices[it.answer]);
        check(`${tag}: the answer is the arithmetic`, got && got.a === want.a && got.b === want.b, `${it.choices[it.answer]} vs ${str(want)}`);
        check(`${tag}: the start sits on a mark of a level cut`, cuts.includes(sb), sb);
      }
      if (it.type === 'equation') check(`${tag}: exactly one true equation`, it.choices.filter((c) => equationTrue(c)).length === 1 && equationTrue(it.choices[it.answer]), it.choices.map((c) => `${c}:${equationTrue(c)}`).join(' | '));
      if (it.type === 'sum') {
        const m = String(it.ask).match(/(\d+)\s*\/\s*(\d+)/), target = m && { a: Number(m[1]), b: Number(m[2]) };
        const ok = it.choices.map((c) => { const v = evalSide(c); return !!(v && target && same(v, target)); });
        check(`${tag}: exactly one sum lands on the spot`, target && ok.filter(Boolean).length === 1 && ok[it.answer], it.choices.join(' | '));
      }
      if (it.type === 'combo') {
        const l = lamps[0], d = smallestCut(l, cuts), k = d && hopsTo(l, d);
        check(`${tag}: at least two different splits`, k >= 4, `${k} hops of 1/${d}`);
        if (it.stallAt === 'posts') check(`${tag}: the 2 1/8 lamp is 17/8`, l.a === 17 && l.b === 8, str(l));
      }
      if (it.type === 'unit') check(`${tag}: the answer is the one-quarter choice`, /fourth|quarter/i.test(it.choices[it.answer]), it.choices[it.answer]);
    }
    if (answers.length >= 2) check(`L${lv.id}: card answers vary`, new Set(answers).size > 1, answers.join(','));
  }
  return out;
}
