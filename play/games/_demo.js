// MAKEY MAKEY WORLD — play/games/_demo.js  ·  "Fraction Half-Pipe"
//
// THE REFERENCE GAME. Copy this file to start a new mini-game. It shows every part of the contract in
// docs/design/02-ARCHITECTURE.md §4 and the habits we want in all thirty games:
//
//   1. `meta` says which Makey Makey inputs the game uses (drives touch buttons and the key legend).
//   2. `mount(root, ctx)` builds everything from ctx.kit: one stage (canvas), cards, HUD, sounds.
//   3. Input ONLY through ctx.kit.keys, acting on the first press (the kit drops auto-repeat).
//   4. Content IS the mechanic: you place a fraction by riding to it. A miss shows the model (two bars),
//      never just "wrong", and you simply try again from where you are.
//   5. ctx.progress() at each level end, ctx.complete({ stars }) once at the end.
//   6. Test hooks: window.__game = { state(), level, win(), bot() }.
//   7. Everything the player sees is drawn (no images), sizes are logical stage pixels (960 × 540).
//
// The game: a skater on a half-pipe whose floor is a number line from 0 to 1. A trick card names a
// fraction. ← and → roll the skater from mark to mark, SPACE lands the trick on that mark.
//   Level 1  halves and fourths, the right mark glows (a warm-up that cannot be failed)
//   Level 2  equivalents: the line is cut in eighths but the card says fourths or halves
//   Level 3  thirds and sixths
// Remix: "Trick-card maker" — pick any mark and the game shows every name it has (2/4 = 1/2 = 4/8).
//
// Quest data can override the levels: quest.play.levels[i].content = { den, targets: [[n, d], …], guided }.

// ── 1. meta ─────────────────────────────────────────────────────────────────────────────────────────
export const meta = {
  id: '_demo',
  title: 'Fraction Half-Pipe',
  controls: ['left', 'right', 'space'],     // a foil pad for each; CLICK also lands (handy for a mouse)
  modes: ['play', 'remix'],
};

// Default content. Keep data separate from code so quest authors can change it without touching logic.
const DEFAULT_LEVELS = [
  { name: 'Halves and fourths', den: 4, targets: [[1, 2], [1, 4], [3, 4]], guided: true },
  { name: 'Same spot, new name', den: 8, targets: [[2, 4], [3, 4], [1, 2]], guided: false },
  { name: 'Thirds and sixths', den: 6, targets: [[1, 3], [2, 3], [1, 2]], guided: false },
];
const TRICKS_PER_LEVEL = 3;

// Layout constants (logical pixels). Named once so drawing and game logic agree.
const W = 960, H = 540;
const LINE_X0 = 170, LINE_X1 = 790;       // the flat of the pipe = the number line from 0 to 1
const DECK_Y = 384;                        // front edge of the riding surface
const BAND = 62;                           // depth of the riding surface (the 2.5D part)
const RIDE_Y = DECK_Y - BAND * 0.42;       // where the wheels touch

const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a) || 1);
const simplest = (n, d) => { const g = gcd(n, d); return [n / g, d / g]; };
const fracText = (n, d) => `${n}/${d}`;
const fracWords = (n, d) => {
  const names = { 2: 'half', 3: 'third', 4: 'fourth', 6: 'sixth', 8: 'eighth' };
  if (n === 0) return 'zero'; if (n === d) return 'one whole';
  return `${n} ${names[d] || 'part'}${n > 1 ? 's' : ''}`;
};

// ── 2. mount ────────────────────────────────────────────────────────────────────────────────────────
export function mount(root, ctx) {
  const { kit } = ctx;
  const { draw, palette: P, keys, sfx, hud, cards } = kit;

  // Levels: quest data wins over the defaults, field by field.
  const levels = DEFAULT_LEVELS.map((def, i) => {
    const q = ctx.config.levels && ctx.config.levels[i];
    const c = (q && q.content) || {};
    return {
      name: (q && q.name) || def.name,
      den: Number(c.den) || def.den,
      targets: Array.isArray(c.targets) && c.targets.length ? c.targets : def.targets,
      guided: typeof c.guided === 'boolean' ? c.guided : def.guided,
    };
  });

  // ALL game state lives in one plain object: easy to draw from, easy to expose in __game.state().
  const S = {
    phase: 'intro',        // intro | aim | air | review | cards | done
    level: Math.min(Math.max(ctx.level || 1, 1), levels.length),
    trick: 0,              // 0..TRICKS_PER_LEVEL-1 within the level
    k: 0,                  // which mark the skater is on (0..den)
    target: [1, 2],
    misses: 0, levelMisses: 0, score: 0,
    review: null,          // { n, d } the mark the player landed on when off-target
    made: [],              // remix: cards the player made
    completed: false,
  };
  const sk = { x: LINE_X0, z: 0, rot: 0, squash: 0 };   // the skater's animated values (tweened)
  let alive = true;
  let run = 0;             // bumped by win()/destroy() so an async flow from before can stop itself

  const L = () => levels[S.level - 1];
  const xOfK = (k) => LINE_X0 + (k / L().den) * (LINE_X1 - LINE_X0);
  const targetK = () => (S.target[0] / S.target[1]) * L().den;   // may be fractional if data is bad

  // ── the stage: one canvas, drawn every frame from S ──────────────────────────────────────────────
  const st = kit.stage(root, {
    w: W, h: H, label: 'A skater on a half-pipe shaped like a number line from 0 to 1',
    bg: (c, w, h, t) => draw.backdrop(c, w, h, { t, horizon: 0.5 }),
  });
  const pipe = buildPipe();
  st.onFrame((dt, t) => render(st.ctx2d, t));

  // ── input: first press only, and only in the phase that wants it ─────────────────────────────────
  const offs = [
    keys.on('left', () => roll(-1)),
    keys.on('right', () => roll(+1)),
    keys.on('space', () => land()),
    keys.on('click', () => land()),
  ];

  function roll(dir) {
    if (S.phase === 'review') endReview();
    if (S.phase !== 'aim') return;
    const k = S.k + dir;
    if (k < 0 || k > L().den) { sfx.blip(); hud.message(dir < 0 ? 'That is 0. The start.' : 'That is 1. One whole.', 1200); return; }
    S.k = k;
    sfx.note(60 + Math.round((k / L().den) * 12), 0.12, 'triangle', 0.12);   // pitch rises with the value
    kit.tween(sk, { x: xOfK(k) }, 260, 'out');
  }

  async function land() {
    if (S.phase === 'review') { endReview(); return; }
    if (S.phase !== 'aim') return;
    const my = run;
    S.phase = 'air';
    sfx.sweep(300, 900, 0.25);
    // The trick: up, spin, down. Reduced motion → a small hop with no spin.
    const spin = kit.reducedMotion ? 0 : Math.PI * 2;
    await kit.tween(sk, { z: 90, rot: spin / 2 }, 280, 'out');
    await kit.tween(sk, { z: 0, rot: spin }, 260, 'in');
    if (my !== run || !alive) return;
    sk.rot = 0;
    sk.squash = 1; kit.tween(sk, { squash: 0 }, 260, 'out');

    if (ctx.mode === 'remix') return remixLanded();

    const [tn, td] = S.target;
    const same = S.k * td === tn * L().den;            // k/den == tn/td, compared without floats
    if (same) {
      S.score += 100; hud.score(S.score);
      sfx.good();
      const shown = simplest(S.k, L().den);
      const sameName = S.k === tn && L().den === td;
      hud.message(sameName ? kit.praise() : `${fracText(S.k, L().den)} = ${fracText(tn, td)}. Same spot!`, 2000);
      draw.confetti(sk.x, RIDE_Y - 60, { count: 24 });
      draw.popText(sk.x, RIDE_Y - 120, '+100');
      S.review = { n: S.k, d: L().den, ok: true, shown };
      S.phase = 'cards';
      await kit.after(1300);
      if (my !== run) return;
      S.review = null;
      nextTrick();
    } else {
      // Off target: show the model. Two bars, the card's and yours, lined up on the number line.
      S.misses++; S.levelMisses++;
      sfx.miss();
      S.review = { n: S.k, d: L().den, ok: false };
      S.phase = 'review';
      const more = S.k * td < tn * L().den;
      hud.caption(`${fracWords(S.k, L().den)} is ${more ? 'less' : 'more'} than ${fracWords(tn, td)}. Roll ${more ? 'right' : 'left'}.`, 4000);
    }
  }

  function endReview() {
    if (S.phase !== 'review') return;
    S.review = null;
    S.phase = 'aim';
  }

  // ── level flow (reads top to bottom thanks to the kit's promise-returning cards) ─────────────────
  async function start() {
    const my = ++run;
    S.completed = false;
    S.misses = 0; S.score = 0;
    hud.score(0);
    if (ctx.mode === 'remix') return startRemix(my);
    S.phase = 'cards';
    await cards.intro({
      lines: ['The floor of this half-pipe is a number line from 0 to 1.', 'Roll to the spot on the trick card, then land!'],
    });
    if (my !== run) return;
    startLevel();
  }

  function startLevel() {
    S.trick = 0; S.levelMisses = 0;
    hud.level(S.level, levels.length);
    // A hint ladder per level: nudge the thinking, never give the answer first.
    kit.hint(S.level === 2
      ? ['Count the parts between 0 and 1. How many?', 'Two eighths make one fourth.', 'For 3/4, count 6 eighths.']
      : S.level === 3
        ? ['Look at 1/2 first. Where is the middle?', 'Two sixths make one third.']
        : ['1/2 is the middle of the line.', 'Fourths cut the line into 4 equal parts.']);
    newTrick();
  }

  function newTrick() {
    S.target = L().targets[S.trick % L().targets.length].slice();
    S.phase = 'aim';
    hud.caption(`Trick card: ${fracWords(S.target[0], S.target[1])}.`, 2500);
  }

  async function nextTrick() {
    const my = run;
    S.trick++;
    if (S.trick < TRICKS_PER_LEVEL) { newTrick(); return; }
    // Level done → progress, a level card, then the next level or the finish.
    ctx.progress(S.level / levels.length, `level ${S.level} done`);
    const stars = kit.rate(S.levelMisses, 1, 3);
    hud.stars(stars);
    S.phase = 'cards';
    if (S.level < levels.length) {
      await cards.levelDone({ stars, lines: [`Next: ${levels[S.level].name}.`] });
      if (my !== run) return;
      S.level++;
      S.k = 0; kit.tween(sk, { x: xOfK(0) }, 400, 'inOut');
      startLevel();
    } else {
      finish(kit.rate(S.misses, 2, 6));
    }
  }

  async function finish(stars) {
    const my = run;
    S.phase = 'done';
    if (!S.completed) { S.completed = true; ctx.complete({ stars, score: S.score }); }
    await cards.finish({ stars, score: S.score, lines: ['Same spot, different names. You can prove it with a bar!'] });
    if (my !== run) return;
    S.level = 1; S.k = 0; sk.x = xOfK(0);     // play again from the top
    start();
  }

  // ── remix: Trick-card maker ──────────────────────────────────────────────────────────────────────
  async function startRemix(my) {
    // Remix uses one line cut in eighths: every half and fourth has a mark, so every spot has 2+ names.
    S.level = levels.length; S.made = [];
    levels[S.level - 1] = { ...levels[S.level - 1], den: 8, name: 'Trick-card maker' };
    hud.level(0, 0);
    S.phase = 'cards';
    await cards.intro({ title: 'Trick-card maker', lines: ['Pick any spot and land on it.', 'We will find every name for your spot.'] });
    if (my !== run) return;
    S.phase = 'aim';
  }
  async function remixLanded() {
    const my = run;
    const names = [];
    for (const d of [2, 4, 8]) if ((S.k * d) % 8 === 0) names.push(fracText((S.k * d) / 8, d));
    S.made.push(names);
    sfx.good();
    hud.message(names.join(' = '), 2600);
    S.review = { n: S.k, d: 8, ok: true, names };
    S.phase = 'cards';
    await kit.after(1800);
    if (my !== run) return;
    S.review = null;
    ctx.progress(Math.min(1, S.made.length / 3));
    if (S.made.length >= 3 && !S.completed) return finish(3);
    S.phase = 'aim';
  }

  // ── drawing ──────────────────────────────────────────────────────────────────────────────────────
  // Precompute the pipe outline once (no per-frame allocation): a front edge and a back edge.
  function buildPipe() {
    const front = [];
    const q = (p0, c, p1, steps) => { for (let i = 0; i <= steps; i++) { const t = i / steps, u = 1 - t;
      front.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]); } };
    q([58, 178], [70, DECK_Y], [LINE_X0 - 10, DECK_Y], 16);
    q([LINE_X1 + 10, DECK_Y], [890, DECK_Y], [902, 178], 16);
    const cx = W / 2;
    const back = front.map(([x, y]) => [cx + (x - cx) * 0.93, y - BAND]);
    return { front, back };
  }
  function poly(c, pts, close = true) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    if (close) c.closePath();
  }

  function render(c, t) {
    const lv = L();
    // Front face of the ramp (the darkest: light comes from the top-left).
    c.fillStyle = '#1d0b44';
    poly(c, [[0, 178], ...pipe.front, [W, 178], [W, H], [0, H]]); c.fill();
    // Riding surface: a lit band between the front and back edges.
    const g = c.createLinearGradient(0, DECK_Y - BAND, 0, DECK_Y);
    g.addColorStop(0, P.purple); g.addColorStop(1, '#5a1fb8');
    c.fillStyle = g;
    poly(c, [...pipe.front, ...pipe.back.slice().reverse()]); c.fill();
    // Decks at both lips + glowing coping (the metal edge skaters grind).
    c.fillStyle = P.plum; c.fillRect(0, 178 - BAND, 58, BAND); c.fillRect(902, 178 - BAND, 58, BAND);
    c.strokeStyle = P.aqua; c.lineWidth = 6; c.shadowColor = P.aqua; c.shadowBlur = 12;
    c.beginPath(); c.moveTo(0, 178); c.lineTo(58, 178); c.moveTo(902, 178); c.lineTo(W, 178); c.stroke();
    c.shadowBlur = 0;

    // Foil touch-pads on the band, one per mark. The target glows in guided levels.
    const tk = targetK();
    for (let k = 0; k <= lv.den; k++) {
      const x = xOfK(k), y = DECK_Y - BAND * 0.42;
      const isHere = k === S.k, isGoal = lv.guided && S.phase === 'aim' && Math.abs(k - tk) < 1e-6 && ctx.mode !== 'remix';
      if (isGoal) {
        const pulse = kit.reducedMotion ? 0.7 : 0.5 + 0.5 * Math.sin(t * 4);
        c.fillStyle = draw.alpha(P.amber, 0.25 + 0.35 * pulse);
        c.beginPath(); c.ellipse(x, y, 34, 13, 0, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = isHere ? '#e9f6ff' : '#b9c4d6';
      c.strokeStyle = isGoal ? P.amber : P.ink; c.lineWidth = isGoal ? 4 : 2;
      c.beginPath(); c.ellipse(x, y, 22, 8, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    }

    // The number line, painted on the front face. Its xOf matches xOfK because the ends match.
    draw.numberLine(c, { x: LINE_X0, y: DECK_Y + 40, w: LINE_X1 - LINE_X0, den: lv.den, labels: 'all', size: 22, mark: S.k, markColor: P.amber });

    // The off-target (or equivalent) model: bars lined up with the number line above.
    if (S.review) drawReview(c, S.review);

    // The skater (shadow, board, rider). Squash on landing sells the weight.
    draw.groundShadow(c, sk.x, RIDE_Y + 4, 34 - sk.z * 0.12, 8, 0.4 - sk.z * 0.002);
    c.save();
    c.translate(sk.x, RIDE_Y - sk.z);
    c.rotate(sk.rot);
    c.scale(1 + sk.squash * 0.12, 1 - sk.squash * 0.12);
    draw.roundRect(c, -38, -10, 76, 11, 6, { fill: P.pink, stroke: P.ink, lineWidth: 3 });
    c.fillStyle = P.ink; c.beginPath(); c.arc(-24, 4, 5, 0, 7); c.arc(24, 4, 5, 0, 7); c.fill();
    draw.character(c, 'you', 0, -46, 70, S.review && !S.review.ok ? 'puzzled' : 'happy');
    c.restore();

    drawTrickCard(c, t);
  }

  function drawTrickCard(c, t) {
    if (ctx.mode === 'remix') {
      draw.glowText(c, 'PICK A SPOT · LAND IT', W / 2, 60, { size: 30 });
      draw.text(c, `Cards made: ${S.made.length} of 3`, W / 2, 92, { size: 20, align: 'center', maxW: 500 });
      return;
    }
    // Tally holds up the card: the guide is part of the scene, not a sidebar.
    draw.character(c, 'tally', 300, 86, 96, S.review && !S.review.ok ? 'puzzled' : 'happy');
    draw.shadowed(c, () => draw.roundRect(c, 360, 18, 240, 136, 16, { fill: P.paper, stroke: P.ink, lineWidth: 4 }));
    draw.text(c, 'TRICK CARD', 480, 28, { size: 18, font: 'display', color: P.red, align: 'center', maxW: 220 });
    draw.fractionText(c, S.target[0], S.target[1], 480, 100, { size: 46, color: P.ink });
    // Tricks done in this level, as dots (shape + fill, not just color).
    for (let i = 0; i < TRICKS_PER_LEVEL; i++) draw.star(c, 640 + i * 34, 86, 13, i < S.trick, P.amber);
  }

  function drawReview(c, r) {
    const w = LINE_X1 - LINE_X0, y = 176;
    draw.roundRect(c, LINE_X0 - 150, y - 16, w + 170, r.ok ? 92 : 132, 14, { fill: 'rgba(13,4,32,0.86)', stroke: r.ok ? P.lime : P.amber, lineWidth: 3 });
    if (ctx.mode === 'remix' && r.names) {
      draw.fractionBar(c, r.n, r.d, LINE_X0, y + 8, w, 34, { color: P.lime, label: true });
      draw.text(c, r.names.join('  =  '), LINE_X0 + w / 2, y + 50, { size: 22, font: 'display', align: 'center', maxW: w });
      return;
    }
    const [tn, td] = S.target;
    draw.text(c, 'CARD', LINE_X0 - 16, y + 10, { size: 18, font: 'display', align: 'right', maxW: 130 });
    draw.fractionBar(c, tn, td, LINE_X0, y + 4, w, 32, { color: P.amber, label: true });
    draw.text(c, 'YOU', LINE_X0 - 16, y + 56, { size: 18, font: 'display', align: 'right', maxW: 130 });
    draw.fractionBar(c, r.n, r.d, LINE_X0, y + 50, w, 32, { color: r.ok ? P.lime : P.pink, label: true });
    if (!r.ok) draw.text(c, 'Compare the bars, then roll and land again.', LINE_X0 + w / 2, y + 92, { size: 18, align: 'center', maxW: w });
  }

  // ── 6. test hooks ────────────────────────────────────────────────────────────────────────────────
  const hooks = {
    state: () => ({ phase: S.phase, level: S.level, trick: S.trick, k: S.k, den: L().den,
      target: S.target.slice(), misses: S.misses, score: S.score, completed: S.completed, mode: ctx.mode }),
    get level() { return S.level; },
    /** Jump straight to the completion call (tests the plumbing, not the game). */
    win() {
      run++;
      cards.close();
      S.level = levels.length;
      finish(3);
    },
    /** Play for real by pressing keys, like a kid with foil pads would. Resolves when complete. */
    async bot() {
      while (alive && !S.completed) {
        if (cards.open) { await kit.tap('space', 500); continue; }
        if (S.phase === 'review') { await kit.tap('right', 200); continue; }
        if (S.phase !== 'aim') { await kit.after(120); continue; }
        const goal = ctx.mode === 'remix' ? [2, 4, 6][S.made.length % 3] : Math.round(targetK());
        if (S.k !== goal) { await kit.tap(S.k < goal ? 'right' : 'left', 320); continue; }
        await kit.tap('space', 700);
      }
      return S.completed;
    },
  };
  window.__game = hooks;

  start();

  // ── 7. lifecycle ─────────────────────────────────────────────────────────────────────────────────
  return {
    destroy() {
      alive = false; run++;
      for (const off of offs) off();
      st.destroy();
      if (window.__game === hooks) delete window.__game;
    },
    pause() { /* the kit freezes the clock, the frame loop and the keys; nothing else to do here */ },
    resume() {},
  };
}
