# Mini-game author's guide

A portal mini-game is one ES module: `web/play/games/<id>.js`. The contract is in
`docs/design/02-ARCHITECTURE.md` §4. **Start by copying `games/_demo.js`** (Fraction Half-Pipe). It is
commented as a template. `games/switchyard.js` (sci-01) is a bigger example driven by quest data.

## The contract

```js
export const meta = { id: 'my-game', title: 'My Game', controls: ['left', 'right', 'space'], modes: ['play', 'remix'] };
export function mount(root, ctx) {
  // ctx.kit     the kit (below)              ctx.quest   the whole quest JSON (may be null standalone)
  // ctx.config  quest.play.config + { levels: quest.play.levels }   ctx.mode 'play' | 'remix'
  // ctx.level   level to start on (?level=)  ctx.store   { get(key, fallback), set(key, value) }
  // ctx.progress(0..1, note)  at each level end      ctx.complete({ stars: 1..3, score?, data? })  at the end
  window.__game = { state() { return {}; }, level: 1, win() {}, bot: async () => {} };
  return { destroy() {}, pause() {}, resume() {} };
}
```

The host (`play/host.js`, `mountGame(el, opts)`) builds the kit, imports your module, shows a friendly
card if it is missing or throws, and tears everything down on `destroy()`.

## The kit (`ctx.kit`), the parts you will use

```js
const st = kit.stage(root, { w: 960, h: 540, bg: (c, W, H, t) => kit.draw.backdrop(c, W, H, { t }) });
st.onFrame((dt, t) => { /* draw from your state; dt, t in seconds */ });
kit.keys.on('space', fn); kit.keys.onUp('space', fn); kit.keys.isDown('left'); await kit.keys.press('right', 80);
await kit.cards.intro({ lines: ['…'] }); await kit.cards.levelDone({ stars: 3 }); await kit.cards.finish({ stars });
kit.hud.level(i, n); kit.hud.score(n); kit.hud.message('Nice!'); kit.hud.caption('[hum]');
const hints = kit.hint(['gentlest first', '…', 'never the answer first']); hints.next();
await kit.tween(obj, { x: 300 }, 400, 'out'); await kit.after(600); kit.every(1000, fn);
kit.sfx.good(); kit.sfx.miss(); kit.sfx.note(60, 0.2); kit.sfx.say('words');   // say also captions
kit.draw.numberLine / fractionBar / fractionText / character(ctx, 'tally', x, y, 96, 'happy') / keycap / wire /
         speechBubble / roundRect / glowText / text / confetti / popText / star / iso / isoBox / floorGrid
kit.palette.amber …  kit.praise()  kit.rate(misses, 1, 4)  kit.rng(seed)  kit.reducedMotion  kit.speed
```

Read the top of `kit/kit.js` for every option. Timers and tweens run on game time (they stop on pause).

## Rules

- Input only through `kit.keys` (names `up down left right space click w a s d f g`). Act on the first press.
  F is hint and G is menu everywhere (the kit opens its pause menu on G); do not use them for gameplay.
  If the game *holds* a key, declare it (`meta.holds` or a rail `hold: true`) so Tap to latch works.
- Winnable with only `meta.controls`, by an 8-year-old on foil pads: no timing under ~400 ms.
- Content is the mechanic. When the player is off, show the model reacting; never just "wrong".
- Level 1 is a guided warm-up that cannot be failed. Levels 30–90 s. `ctx.progress` per level, `ctx.complete` once.
- Never touch localStorage or `window.parent`. Persist with `ctx.store`.
- Draw everything (no image files). Text ≥ 18 logical px. Respect `kit.reducedMotion`. No flashing over 3 Hz.
- Every sound that matters has a caption or visual cue.
- `window.__game.bot()` plays legitimately by pressing keys; `win()` jumps to `ctx.complete`.

## Easier controls (classroom accessibility settings)

For kids who cannot hold a clip, cannot hold a key down, or have only one or two working pads. Players (or a
teacher) switch them in the pause menu: **G** (standalone) or the **pause** button opens *Keep going · Easier
controls*; arrows move, SPACE / CLICK flips a row, G closes. In the Quest Runner, G → **Easier controls** shows
the same rows. They are saved per device (`localStorage` `makeyworld.a11y.v1`; *Less motion* also goes to the
profile's `motion`) and change **live** while a game runs. Test / teacher-link overrides (not saved):
`?latch=1 ?easy=1 ?oneSwitch=slow|medium|fast ?slower=1 ?motion=reduced`.

| `kit.settings.` | Value | What the kit does for every game | What a game should do |
|---|---|---|---|
| `latch` | bool | **Tap to latch.** A key the game *holds* toggles: tap = down, tap again = up. `kit.keys.isDown`, `onUp` and `any` hear the latched state; a rail button shows HELD; cards let latches go. | Declare holds: `meta.holds: ['space']` or a rail button with `hold: true` (or `kit.keys.holds(['space'])`). Nothing else. |
| `easyInput` | bool | Nothing by itself. | Make multi-step inputs shorter (pave-park: one press per axis jumps to the size; switchyard: the hold is 1 s, not 2). Read `kit.settings.easyInput` when you use it, not once at mount. |
| `oneSwitch` | `false` \| `'slow'` \| `'medium'` \| `'fast'` | **Scanning.** The stage25d rail lights one button at a time (3 / 2 / 1.25 s of game time); SPACE or CLICK picks the lit one; a `hold: true` button latches (pick, then pick again). No rail: the touch row is scanned. Cards pause the scan, so SPACE still closes them. | Usually nothing. To scan fewer buttons in a phase (a tap-in-time moment, or your own auto-scan), pass `scanKeys: () => ['space']` (or `null` for all) to `createStage25d`. |
| `slower` / `timeScale` | bool / `1` or `1.5` | `kit.after()` waits ×1.5 (scripted pauses, auto-advances); toasts, captions and hint bubbles stay up ×1.5. `tween` and `every` keep their speed; `kit.afterExact(ms)` is never stretched (to land on a `kit.time` moment such as a beat). | Multiply your own timing windows by `timeScale` and divide clocks that end a phase by it: `G.toyT += dt / (kit.settings.timeScale \|\| 1)`; mic-check stretches its beat window and slows the lantern. Never make a *required hold* longer. |
| `motion` / `kit.reducedMotion` | `'full'` \| `'reduced'` / bool | Mirrors the OS setting (always on when the OS asks); `kit.reducedMotion` and `S.reducedMotion` are live getters; the kit's confetti, stage bump and sway follow. | Read `kit.reducedMotion` where you draw, not once at mount. |

More hooks: `kit.onSettings((settings, key) => …)` · `kit.setSetting(key, value)` · `kit.openSettings()` (and
`handle.openSettings()` from the host) · `kit.keys.latched()` / `unlatch()` / `onLatch(fn)` / `raw` (the physical
keys) · `kit.scan.on` / `current` / `items()` / `via(name, ms)` (a bot press the way a one-switch player makes it).
`kit.settings` is a frozen snapshot that is *replaced* on change: read `kit.settings.x`, do not keep the object.
Rail buttons press through `kit.keys.pressDirect` so a mouse click on a rail button is never re-read by the scanner.

## Look

Night-neon JOYWAVE: `kit.draw.backdrop` sky, `kit.palette` colors, light from the top-left (shadows down-right),
Bungee for short labels and numbers, the body font for sentences. Use `draw.character` for the guide: the
cast lives in `shared/cast.js`.

## Testing

```sh
export PATH=$HOME/.nvm/versions/node/v20.20.2/bin:$PATH
node tools/test-game.mjs _demo                        # load, hooks, bot play-through, complete event, teardown
node tools/test-game.mjs switchyard --quest sci-01    # with real quest content
node tools/test-game.mjs --all
node tools/test-game.mjs --all --size 1024x768        # another viewport (default 1366x768)
node tools/test-game.mjs switchyard --ui classic      # the old game screen; lean is the default (docs/design/11)
node tools/test-a11y.mjs                              # easier controls: latch (switchyard), one-switch scan
                                                      # (tally-board), slower (mic-check), the keys-only menu
```

Screenshots land in `shots/games/`. Look at them. Play by hand at
`/play/index.html?game=<id>&quest=<questId>&mode=remix&level=2` (`&speed=4` fast-forwards game time), and
inside the Quest Runner at `/quest/index.html?id=<questId>&beat=play` (`&game=<id>` overrides the quest's game).
