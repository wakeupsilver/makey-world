// Truck Stop Training: the six onboarding activities at Memo's truck (start-01 … start-06).
// Spec: docs/curriculum/games/onboarding-world.md. Content: web/data/quests/start-0N.json → play.config
// (levels, feedback lines, captions, hints); every activity also runs with built-in defaults when a quest
// file is missing. Each one builds a small set on the counter (ctx.add), frames the camera, reads keys only
// through ctx.keys, speaks its quest's `when` lines through ctx.cue(), and calls ctx.complete() once.
// W A S D never move the avatar here: the world hands every key to the activity.
// Every activity has a bot() that plays it legitimately through the real input path (tools/test-world.mjs).
import * as THREE from 'three';
import { registerActivity, canvasPanel, draw } from './registry.js';
import { mat, glow, M, rbox, label } from '../../engine/materials.js';
import { HEX } from '../../engine/palette.js';
import { KEY_LABELS } from '../../../shared/keys.js';

const FRONT = ['up', 'down', 'left', 'right', 'space', 'click'];
const ARROWS = ['up', 'down', 'left', 'right'];
const sleep = (ctx, s) => ctx.timeline.wait(s);
const NIGHT = '#1f1a2e', PAPER = '#fff8f6', RED = '#e8112d', LIME = '#8ec640';
const pick = (o, k, d) => (o && o[k] != null ? o[k] : d);
/** A dark rounded panel background in the v3 style: ink card, thick red outline. */
function card(g, w, h, edge = RED) { g.fillStyle = NIGHT; draw.round(g, 6, 6, w - 12, h - 12, 26); g.fill(); g.strokeStyle = edge; g.lineWidth = 10; g.stroke(); }
/** A lamp: a bulb that lights (shared materials are never mutated; we swap them). */
function lamp(ctx, x, y, z, color, size = 0.09) {
  const b = M(new THREE.SphereGeometry(size, 12, 8), mat('#3a2f4a', { r: 0.5 }), x, y, z); ctx.add(b);
  return { mesh: b, on(c = color) { b.material = glow(c, 2.2); }, off() { b.material = mat('#3a2f4a', { r: 0.5 }); } };
}

// ================================================================ start-01 Plug In, Light Up (the counter)
registerActivity('truck-plug-in', {
  title: 'Plug In, Light Up',
  start(ctx) {
    const cfg = ctx.config || {}, fb = cfg.feedbackLines || {}, capt = cfg.captions || {};
    const keys = cfg.keys || FRONT, calls = cfg.calls || ['left', 'click', 'up', 'space'];
    const callLines = cfg.callLines || {};
    const board = canvasPanel(1.4, 0.7, 512); board.rotation.x = -1.1; board.position.set(0, 1.98, 0.12); ctx.add(board);   // propped on the counter, clear of its edge (QA3 P1-3)
    const lit = new Set();
    const colors = [HEX.pink, HEX.amber, LIME, '#2ee6e6', '#9a47ff', RED];
    const bulbs = keys.map((k, i) => lamp(ctx, -0.75 + i * (1.5 / Math.max(1, keys.length - 1)), 2.55, 0.1, colors[i % colors.length]));
    const open = label('OPEN', 0.3, { font: 'Bungee', color: LIME, glow: LIME, size: 80 }); open.position.set(0, 2.9, 0.1); open.visible = false; ctx.add(open);
    let phase = 'first', ci = 0, called = null, last = null;
    const redraw = () => board.userData.redraw((g, w, h) => draw.board(g, w, h, lit, { earth: true, called, pressed: last }));
    redraw();
    ctx.frame([0, 2.3, 2.3], [0, 1.9, 0]);
    ctx.instruct('One finger on EARTH. One finger on SPACE.', ['space']);
    const nextCall = () => {
      called = calls[ci]; redraw();
      ctx.instruct(callLines[called] || `Find ${KEY_LABELS[called]}.`, [called]);
    };
    const off = ctx.keys.on(async (name, type) => {
      if (type !== 'down' || !keys.includes(name)) return;
      last = name;
      if (phase === 'first' || phase === 'find') {
        if (!lit.has(name)) {
          lit.add(name); bulbs[lit.size - 1].on();
          ctx.sfx.note(60 + [0, 4, 7, 12, 16, 19][(lit.size - 1) % 6], 0.25); ctx.caption(`[ding: bulb ${lit.size} lights · ${KEY_LABELS[name]}]`);
          ctx.progress(lit.size, keys.length);   // one dot per key asked for, then one per call (QA3 P2-12)
        }
        redraw();
        if (phase === 'first') {
          phase = 'cue';
          await ctx.cue('afterFirstKey');
          phase = 'find';
          if (lit.size < keys.length) ctx.instruct(`Find ${keys.length - lit.size} more keys. Any order.`, keys.filter((k) => !lit.has(k)));
        } else if (lit.size < keys.length) ctx.instruct(`Find ${keys.length - lit.size} more. Any order.`, keys.filter((k) => !lit.has(k)));
        if (phase === 'find' && lit.size === keys.length) {
          phase = 'calls'; open.visible = true; ctx.sfx.win(); ctx.caption('[hum: the OPEN sign lights]');
          ctx.fx.burst(open.getWorldPosition(new THREE.Vector3()), { n: 50 });
          ctx.toast('Six bulbs! The truck is OPEN. Now Memo calls keys.', 2600);
          ctx.timeline.after(0.8, () => { ctx.progress(0, calls.length); nextCall(); });
        }
      } else if (phase === 'calls') {
        if (name === called) {
          ctx.sfx.good(); ctx.toast(ctx.line(fb.match || 'You found {called}.', { called: KEY_LABELS[called] }), 1800);
          ci++; ctx.progress(ci, calls.length);
          if (ci === calls.length) { phase = 'done'; called = null; redraw(); ctx.sfx.win(); ctx.complete({ stars: 1 }); }
          else ctx.timeline.after(0.5, nextCall);
        } else { redraw(); ctx.sfx.blip(); ctx.toast(ctx.line(fb.other || 'That was {pressed}. Look for {called}.', { pressed: KEY_LABELS[name], called: KEY_LABELS[called] }), 2200); }
      }
    });
    return {
      stop: off,
      get state() { return { phase, lit: lit.size, call: ci }; },
      async bot() {
        await ctx.press(cfg.firstKey || 'space'); await sleep(ctx, 0.3); await ctx.advanceDialogue();
        await ctx.until(() => phase === 'find', 5);
        for (const k of keys) if (!lit.has(k)) { await ctx.press(k); await sleep(ctx, 0.15); }
        await ctx.until(() => phase === 'calls' && called, 4);
        for (const k of calls) { await ctx.until(() => called === k, 3); await ctx.press(k); await sleep(ctx, 0.2); }
      },
    };
  },
});

// ================================================================ start-02 Hold EARTH (the service bell)
const HOOKUPS = {
  oneHand: { show: 'one hand on the bell, nothing on EARTH', expect: 'gap', gapAt: 'your empty hand', say: 'Touch the bell with one hand. No EARTH.' },
  plasticSleeve: { show: 'holding the plastic sleeve of the EARTH clip', expect: 'gap', gapAt: 'the plastic sleeve', say: 'Hold the PLASTIC part of the EARTH clip. Touch the bell.' },
  twoApart: { show: 'one person on EARTH, another on the bell', expect: 'gap', gapAt: 'the air between you', say: 'You hold EARTH. A friend touches the bell. Do not touch each other.' },
  twoLinked: { show: 'two people holding one spoon', expect: 'loop', say: 'Same again, but both of you hold one spoon.' },
};
registerActivity('truck-earth', {
  title: 'Hold EARTH',
  start(ctx) {
    const cfg = ctx.config || {}, fb = cfg.feedbackLines || {}, capt = cfg.captions || {};
    const hk = { ...HOOKUPS, ...(cfg.hookups || {}) };
    const gapKey = (cfg.predictKeys && cfg.predictKeys.gap) || 'left', loopKey = (cfg.predictKeys && cfg.predictKeys.loop) || 'right';
    const windowS = ((cfg.testWindowMs || 8000) / 1000) * (ctx.timeScale || 1);   // Slower: a longer test window
    const plan = [{ t: 'test', h: 'oneHand' }, { t: 'hold' }, { t: 'test', h: 'plasticSleeve' }, { t: 'test', h: 'twoApart' }, { t: 'test', h: 'twoLinked' }];
    const total = plan.length + 2;   // the hold step counts three rings
    // the bell on the counter + a little hammer
    const bell = new THREE.Group();
    bell.add(M(new THREE.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#d8c070', { m: 0.9, r: 0.25 })));
    bell.add(M(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16), mat('#3a2a1a'), 0, -0.01, 0));
    bell.add(M(new THREE.SphereGeometry(0.03, 8, 6), mat('#d8c070', { m: 0.9, r: 0.25 }), 0, 0.17, 0));
    bell.position.set(0.55, 1.58, 0.1); ctx.add(bell);
    const hammer = new THREE.Group(); hammer.add(M(new THREE.BoxGeometry(0.03, 0.22, 0.03), mat('#8a6a4a'), 0, 0.11, 0)); hammer.add(M(new THREE.BoxGeometry(0.09, 0.05, 0.05), mat('#c0c0d0', { m: 0.8 }), 0, 0.22, 0));
    hammer.position.set(0.82, 1.56, 0.1); hammer.rotation.z = 0.5; ctx.add(hammer);
    const diag = canvasPanel(1.0, 0.62, 512); diag.position.set(-0.35, 1.95, 0); ctx.add(diag);
    let si = -1, phase = 'idle', guess = null, dings = 0, holdT = 0, holding = false, flow = 0, closeWin = null, misses = 0, done = 0, firstDing = true;
    const drawDiag = (h, { held = false, rang = false } = {}) => diag.userData.redraw((g, w, hh) => {
      card(g, w, hh);
      const whole = h ? h.expect === 'loop' : true;
      draw.text(g, h ? h.show : 'Hold EARTH, touch the bell', w / 2, 40, 22, PAPER, 'Lexend');
      const pts = [[70, 160], [200, 100], [330, 100], [450, 160], [330, 260], [200, 260]];
      const names = ['YOU', 'EARTH', 'BOARD', 'BELL'];
      for (let k = 0; k < 6; k++) {
        const a = pts[k], b = pts[(k + 1) % 6], gapHere = !whole && k === 5;
        g.strokeStyle = gapHere ? '#6b5a78' : (rang || held ? LIME : HEX.amber); g.lineWidth = 9; g.setLineDash(gapHere ? [10, 14] : []);
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      }
      g.setLineDash([]);
      if ((rang || held) && whole) for (let k = 0; k < 6; k++) { const a = pts[k], b = pts[(k + 1) % 6], u = flow % 1; g.fillStyle = '#fff'; g.beginPath(); g.arc(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 8, 0, 7); g.fill(); }
      [[70, 205], [200, 72], [330, 72], [450, 205]].forEach(([x, y], i) => draw.text(g, names[i], x, y, 20));
      if (!whole) draw.text(g, `gap: ${h.gapAt || '?'}`, 135, 292, 20, '#ff9db0', 'Lexend');
    });
    const ding = () => {
      ctx.sfx.note(88, 0.6, 'sine', 0.25); ctx.sfx.note(95, 0.5, 'sine', 0.12, 0.02); ctx.caption(`[${capt.ding || 'DING: the truck rings the bell'}]`);
      ctx.timeline.tween(0.5, (k) => { bell.rotation.z = 0.3 * (1 - k) * Math.cos(k * 20); hammer.rotation.z = 0.5 - Math.sin(k * Math.PI) * 0.9; });
    };
    const step = () => {
      si++; guess = null; misses = 0;
      if (si >= plan.length) { phase = 'done'; ctx.sfx.win(); ctx.complete({ stars: 1 }); return; }
      const p = plan[si];
      if (p.t === 'hold') { phase = 'hold'; dings = 0; drawDiag(null); ctx.instruct('Hold EARTH. Hold SPACE on the bell for one second. Three rings!', ['space']); return; }
      const h = hk[p.h]; phase = 'predict'; drawDiag(h);
      ctx.instruct(`${h.say} Will it ring?  ← gap   → loop`, [gapKey, loopKey]);
    };
    const result = (rang) => {
      if (closeWin) { closeWin(); closeWin = null; }
      const h = hk[plan[si].h], expectLoop = h.expect === 'loop';
      let line;
      if (expectLoop && rang) { line = fb.loop || 'It rang! Every dot moved at once.'; ding(); }
      else if (!expectLoop && !rang) { line = ctx.line(fb.gap || 'Nothing rang. The loop has a gap at {gapAt}.', { gapAt: h.gapAt }); ctx.sfx.miss(); ctx.caption(`[${capt.nothing || 'silence: nothing moves'}]`); }
      else if (!expectLoop && rang) { line = fb.sneaky || 'It rang? Sneaky! There must be a second path.'; ding(); }
      else {   // expected a loop, nothing rang: the L.O.O.P. check, then try again; on the second miss Memo acts it out
        misses++;
        if (misses < 2) { ctx.toast(fb.notYet || 'No ring yet. Check the L.O.O.P.', 3200); ctx.timeline.after(1.2, () => openWindow()); return; }
        line = (fb.loop || 'It rang!') + ' (Memo shows you.)'; ding();
      }
      drawDiag(h, { rang: rang || expectLoop });
      const surprise = guess !== null && guess !== expectLoop;
      ctx.toast(surprise ? `${line} ${fb.surprise || ''}` : line, 3400);
      done++; ctx.progress(done + (si > 1 ? 2 : 0), total);
      phase = 'between';
      ctx.timeline.after(1.6, step);
    };
    const openWindow = () => {
      phase = 'test';
      ctx.instruct('Test it for real: touch the bell (SPACE). No ring? Press ↓.', ['space', 'down']);
      closeWin = ctx.timeline.after(windowS, () => { closeWin = null; if (phase === 'test') result(false); });
    };
    ctx.frame([0, 2.2, 2.2], [0, 1.8, 0]);
    ctx.onUpdate((dt) => {
      if (phase !== 'hold' || !holding) return;
      holdT += dt; flow += dt * 1.2; drawDiag(null, { held: true });
      if (holdT >= 1) {
        holding = false; dings++; ding(); ctx.progress(1 + dings, total);
        if (firstDing) { firstDing = false; phase = 'cue'; ctx.cue('afterFirstDing').then(() => { phase = 'hold'; after(); }); } else after();
      }
    });
    const after = () => { if (dings >= 3) { done = 0; phase = 'between'; ctx.timeline.after(0.8, step); } else ctx.instruct(`Ding ${dings}! Let go, then hold SPACE again.`, ['space']); };
    ctx.timeline.after(0.2, step);
    const off = ctx.keys.on((name, type) => {
      if (phase === 'predict' && type === 'down' && (name === gapKey || name === loopKey)) {
        guess = name === loopKey; ctx.sfx.tick();
        ctx.caption(`[you guessed: ${guess ? 'a loop' : 'a gap'}]`, 1500);
        openWindow();
      } else if (phase === 'test' && type === 'down' && (name === 'space' || name === 'click')) result(true);
      else if (phase === 'test' && type === 'down' && name === 'down') result(false);
      else if (phase === 'hold' && (name === 'space' || name === 'click')) {
        if (type === 'down') { holding = true; holdT = 0; }
        else if (holding) { holding = false; if (holdT < 1) ctx.toast('Keep holding a little longer.'); drawDiag(null); }
      }
    });
    return {
      stop() { off(); if (closeWin) closeWin(); },
      holds: () => (phase === 'hold' ? ['space', 'click'] : []),   // Tap to latch
      get state() { return { phase, step: si, dings }; },
      async bot() {
        while (phase !== 'done') {
          await ctx.until(() => phase === 'predict' || phase === 'hold' || phase === 'done', 8);
          if (phase === 'predict') {
            const loop = hk[plan[si].h].expect === 'loop';
            await ctx.press(loop ? loopKey : gapKey); await sleep(ctx, 0.15);
            await ctx.press(loop ? 'space' : 'down');
            await ctx.until(() => phase !== 'test', 3); await ctx.until(() => phase !== 'between', 4);
          } else if (phase === 'hold') {
            await ctx.press('space', 1250); await sleep(ctx, 0.2);
            if (phase === 'cue') { await ctx.advanceDialogue(); await ctx.until(() => phase !== 'cue', 3); }
            await ctx.until(() => phase !== 'between', 3);
          }
        }
      },
    };
  },
});

// ================================================================ start-03 Is It a Key? (the ingredient bins)
const ITEMS = {
  foil: { label: 'foil wrapper', real: 'your foil', bridge: 'great' }, spoon: { label: 'metal spoon', real: 'your spoon', bridge: 'great' },
  lime: { label: 'lime wedge', real: 'your fruit or leaf', bridge: 'so-so' }, wetTowel: { label: 'wet towel', real: 'your wet paper towel', bridge: 'so-so' },
  dryNapkin: { label: 'dry napkin', real: 'your dry paper towel', bridge: 'not' }, plasticFork: { label: 'plastic fork', real: 'your plastic thing', bridge: 'not' },
  forkInFoil: { label: 'fork in a foil jacket', real: 'your plastic thing wrapped in foil', bridge: 'great' },
};
const ITEM_LOOK = { foil: ['#c8c8d8', 0.9], spoon: ['#d8d8e0', 1], lime: ['#7cc242', 0], wetTowel: ['#bfe8ff', 0], dryNapkin: [PAPER, 0], plasticFork: [HEX.pink, 0], forkInFoil: ['#c8c8d8', 0.9] };
registerActivity('truck-bridges', {
  title: 'Is It a Key?',
  start(ctx) {
    const cfg = ctx.config || {}, fb = cfg.feedbackLines || {}, capt = cfg.captions || {};
    const all = { ...ITEMS, ...(cfg.items || {}) };
    const order = ['foil', 'spoon', 'lime', 'wetTowel', 'dryNapkin', 'plasticFork', 'forkInFoil'].filter((k) => all[k]);
    const trayNames = cfg.trays || ['GREAT bridge', 'SO-SO bridge', 'NOT a bridge'];
    const TRAY = { great: 0, 'so-so': 1, not: 2 };
    const trays = trayNames.map((n, i) => {
      const g = new THREE.Group(); g.position.set(-0.7 + i * 0.7, 1.55, 0.25);
      g.add(M(rbox(0.6, 0.08, 0.4, 0.03), mat([LIME, HEX.amber, '#7a3a4a'][i], { r: 0.6 })));
      const l = label(n.split(' ')[0], 0.11, { font: 'Bungee', color: PAPER, size: 60 }); l.position.set(0, 0.12, 0.21); g.add(l);
      ctx.add(g); return g;
    });
    // two testers: the good listener (the Makey Makey) and the picky lamp (a battery and a bulb)
    const listener = lamp(ctx, -0.55, 2.2, 0.1, LIME, 0.1), picky = lamp(ctx, 0.55, 2.2, 0.1, HEX.amber, 0.1);
    for (const [x, t] of [[-0.55, 'LISTENER'], [0.55, 'PICKY LAMP']]) { const l = label(t, 0.09, { font: 'Bungee', color: PAPER, glow: HEX.amber, size: 60 }); l.position.set(x, 2.42, 0.1); ctx.add(l); }
    const tag = canvasPanel(0.9, 0.22, 384); tag.position.set(0, 1.95, 0.15); ctx.add(tag);
    const thing = M(new THREE.IcosahedronGeometry(0.12, 1), mat('#fff')); thing.position.set(0, 1.78, 0.15); ctx.add(thing);
    let i = 0, guess = null, phase = 'predict', closeWin = null, counts = [0, 0, 0], asked = false;
    const it = () => all[order[i]];
    const show = () => {
      const k = order[i], o = it(), [c, m] = ITEM_LOOK[k] || ['#fff', 0];
      thing.material = mat(c, { r: 0.4, m }); thing.position.set(0, 1.78, 0.15); thing.visible = true; guess = null; phase = 'predict';
      listener.off(); picky.off();
      tag.userData.redraw((g, w, h) => { card(g, w, h, HEX.amber); draw.text(g, o.label, w / 2, h / 2 + 2, 34, PAPER, 'Lexend'); });
      ctx.instruct(`${i + 1} of ${order.length}: the ${o.label}. Will it bridge?  ↑ yes   ↓ no`, ['up', 'down']);
    };
    const test = (worked) => {
      if (closeWin) { closeWin(); closeWin = null; }
      const o = it(), b = o.bridge || 'not';
      if (b !== 'not') { listener.on(); ctx.sfx.good(); ctx.caption(`[${capt.listener || 'ding: the good listener lights'}]`, 1800); }
      if (b === 'great') { picky.on(); ctx.timeline.after(0.25, () => ctx.caption(`[${capt.picky || 'click: the picky lamp lights'}]`, 1800)); }
      if (b === 'not') { ctx.sfx.miss(); ctx.caption(`[${capt.none || 'silence: no light'}]`, 1800); }
      let line = b === 'great' ? (fb.great || 'Both testers lit. A great bridge.') : b === 'so-so' ? (fb.soSo || 'The good listener lit. The picky lamp did not. A so-so bridge.') : (fb.not || 'Neither one lit. Not a bridge.');
      if (worked !== (b !== 'not')) line += ' ' + (fb.different || 'Yours was different? Interesting.');
      if (o.note) line += ' ' + o.note;
      ctx.toast(line, 3600);
      const t = TRAY[b] ?? 2, tr = trays[t], dest = new THREE.Vector3(tr.position.x - 0.18 + counts[t] * 0.13, 1.68, 0.25), from = thing.position.clone();
      const ghost = thing.clone(); ctx.add(ghost); thing.visible = false; counts[t]++;
      ctx.timeline.tween(0.5, (k) => { ghost.position.lerpVectors(from, dest, k); ghost.position.y += Math.sin(k * Math.PI) * 0.3; ghost.scale.setScalar(1 - k * 0.4); });
      i++; ctx.progress(i, order.length); phase = 'between';
      if (i === order.length) { ctx.timeline.after(1.4, () => { phase = 'done'; ctx.sfx.win(); ctx.complete({ stars: 1 }); }); return; }
      if (!asked && order[i - 1] === 'wetTowel') { asked = true; ctx.timeline.after(1.6, () => ctx.say([{ who: 'memo', text: fb.pattern || 'Look at the so-so tray. What do those things have in them?' }]).then(() => { ctx.caption(`[${cfg.patternAnswer || 'a little water'}]`, 3000); show(); })); return; }
      ctx.timeline.after(1.3, show);
    };
    ctx.frame([0, 2.4, 2.1], [0, 1.85, 0]);
    show();
    ctx.onUpdate((dt) => { thing.rotation.y += dt; });
    const off = ctx.keys.on((name, type) => {
      if (type !== 'down' || !it()) return;
      if (phase === 'predict' && (name === 'up' || name === 'down')) {
        guess = name === 'up'; phase = 'test'; ctx.sfx.tick();
        ctx.instruct(`Now test ${it().real || 'yours'}: touch it to your SPACE clip. Nothing? Press ↓.`, ['space', 'down']);
        closeWin = ctx.timeline.after(((cfg.testWindowMs || 8000) / 1000) * (ctx.timeScale || 1), () => { closeWin = null; if (phase === 'test') test(false); });
      } else if (phase === 'test' && (name === 'space' || name === 'click')) test(true);
      else if (phase === 'test' && name === 'down') test(false);
    });
    return {
      stop() { off(); if (closeWin) closeWin(); },
      get state() { return { phase, item: order[i] }; },
      async bot() {
        while (phase !== 'done' && i < order.length) {
          await ctx.until(() => phase === 'predict' || phase === 'done' || ctx.dialogueActive(), 8);
          if (ctx.dialogueActive()) { await ctx.advanceDialogue(); continue; }
          if (phase === 'done') break;
          const works = (it().bridge || 'not') !== 'not';
          await ctx.press(works ? 'up' : 'down'); await sleep(ctx, 0.12);
          await ctx.press(works ? 'space' : 'down'); await sleep(ctx, 0.2);
        }
      },
    };
  },
});

// ================================================================ start-04 Four Arrows (the grill)
registerActivity('truck-arrows', {
  title: 'Four Arrows',
  start(ctx) {
    const cfg = ctx.config || {}, fb = cfg.feedbackLines || {}, capt = cfg.captions || {};
    const L = cfg.levels || [];
    const L1 = (L[0] && L[0].targets) || [[1, 0], [1, 2], [0, 1], [2, 1]];
    const L2 = (L[1] && L[1].tortillas) || [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]];
    const C2 = (L[1] && L[1].calls) || ['top left', 'top right', 'the middle', 'bottom left', 'bottom right'];
    const SWAP = (L[2] && L[2].swap) || ['up', 'down'];
    const S3 = (L[2] && L[2].steps) || [];
    const LAST = [1, 0];
    const grill = canvasPanel(1.0, 1.0, 384); grill.rotation.x = -0.7; grill.position.set(-0.25, 2.0, 0.2); ctx.add(grill);
    const wires = canvasPanel(0.62, 0.62, 256); wires.position.set(0.75, 2.05, 0.1); ctx.add(wires);
    const total = L1.length + L2.length + 3;
    let cur = [1, 1], level = 1, ti = 0, flipped = [], swapped = false, tested = new Set(), wi = 0, picks = [], phase = 'move', score = 0;
    const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
    const target = () => (level === 1 ? L1[ti] : level === 2 ? L2[ti] : phase === 'last' ? LAST : null);
    const redraw = () => grill.userData.redraw((g, w, h) => {
      g.fillStyle = '#2a2230'; g.fillRect(0, 0, w, h);
      const c = w / 3;
      for (let k = 0; k < 9; k++) {
        const col = k % 3, row = Math.floor(k / 3), x = col * c, y = row * c;
        g.strokeStyle = '#555'; g.lineWidth = 3; g.strokeRect(x + 4, y + 4, c - 8, c - 8);
        const hasT = level >= 2 && (L2.some((p) => same(p, [col, row])) || (level === 3 && same(LAST, [col, row])));
        if (hasT) { g.fillStyle = flipped.some((p) => same(p, [col, row])) ? '#b5651d' : '#e8b64a'; g.beginPath(); g.arc(x + c / 2, y + c / 2, c * 0.34, 0, 7); g.fill(); }
        if (same(target(), [col, row])) { g.strokeStyle = LIME; g.lineWidth = 10; g.beginPath(); g.arc(x + c / 2, y + c / 2, c * 0.42, 0, 7); g.stroke(); }
      }
      const x = cur[0] * c, y = cur[1] * c;
      g.strokeStyle = HEX.amber; g.lineWidth = 12; g.strokeRect(x + 10, y + 10, c - 20, c - 20);
      draw.text(g, '▲', x + c / 2, y + c * 0.82, 30, HEX.amber);
    });
    const redrawWires = () => wires.userData.redraw((g, w, h) => {
      card(g, w, h, level === 3 ? RED : '#5f5f6b');
      ARROWS.forEach((k, i) => {
        const y0 = 50 + i * 50; let y1 = y0;
        if (swapped) { const a = ARROWS.indexOf(SWAP[0]), b = ARROWS.indexOf(SWAP[1]); if (i === a) y1 = 50 + b * 50; if (i === b) y1 = 50 + a * 50; }
        const on = phase === 'pick' && wi === i, chosen = picks.includes(k);
        g.strokeStyle = chosen ? LIME : on ? HEX.amber : '#d8d0e8'; g.lineWidth = on || chosen ? 9 : 6;
        g.beginPath(); g.moveTo(80, y0); g.bezierCurveTo(140, y0, 150, y1, 210, y1); g.stroke();
        draw.text(g, KEY_LABELS[k], 40, y0, 26, chosen ? LIME : PAPER);
      });
      draw.text(g, 'WIRES', w / 2, 22, 22, PAPER);
    });
    const say = (t, keysShown) => ctx.instruct(t, keysShown);
    const start1 = () => { redraw(); redrawWires(); say('Slide the spatula to the green ring. Use the arrows.', ARROWS); };
    const start2 = () => { level = 2; ti = 0; cur = [1, 1]; redraw(); call2(); };
    const call2 = () => { redraw(); say(`Memo says: flip the ${C2[ti] || 'next'} tortilla! Arrows slide, SPACE flips.`, [...ARROWS, 'space']); };
    const start3 = async () => {
      level = 3; phase = 'test'; swapped = true; tested.clear(); redraw(); redrawWires();
      ctx.caption(`[${capt.giggle || 'something giggles under the truck'}]`, 2500);
      await ctx.cue('level3');
      say((S3[0] && S3[0].say) || 'Something is off. Press each arrow once and watch.', ARROWS);
    };
    const move = (name) => {
      let n = name;
      if (swapped) { if (n === SWAP[0]) n = SWAP[1]; else if (n === SWAP[1]) n = SWAP[0]; }
      const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[n];
      const nx = cur[0] + d[0], ny = cur[1] + d[1];
      if (nx < 0 || nx > 2 || ny < 0 || ny > 2) { ctx.sfx.blip(); ctx.toast(fb.edge || "That's the edge of the grill.", 1400); ctx.fx.shake && ctx.fx.shake(0.1); }
      else { cur = [nx, ny]; ctx.sfx.tick(); ctx.caption(`[${capt.slide || 'shhk: the spatula slides'}]`, 900); }
      if (n !== name) ctx.toast(ctx.line(fb.swapSeen || 'You pressed {pressed}. It went {moved}. Good bug!', { pressed: KEY_LABELS[name], moved: KEY_LABELS[n] }), 2200);
      redraw();
    };
    const flip = () => {
      const t = target();
      if (!same(t, cur)) { ctx.sfx.miss(); ctx.toast('Not that one. Find the green ring.', 1600); return false; }
      flipped.push(cur.slice()); ctx.sfx.good(); ctx.caption(`[${capt.flip || 'flip! sizzle'}]`, 1200); score++; ctx.progress(score, total); return true;
    };
    ctx.frame([0.1, 2.55, 2.5], [0.1, 1.95, 0]);
    start1();
    const off = ctx.keys.on((name, type) => {
      if (type !== 'down') return;
      if (level === 1 && ARROWS.includes(name)) {
        move(name);
        if (same(cur, L1[ti])) {
          ctx.sfx.good(); score++; ctx.progress(score, total); ti++;
          if (ti === L1.length) { ctx.toast('All four arrows work! Now the tortillas.', 2000); ctx.timeline.after(0.8, start2); }
          else { ctx.timeline.after(0.35, () => { cur = [1, 1]; redraw(); }); }
        }
      } else if (level === 2) {
        if (ARROWS.includes(name)) move(name);
        else if ((name === 'space' || name === 'click') && flip()) { ti++; if (ti === L2.length) ctx.timeline.after(0.8, start3); else call2(); }
      } else if (level === 3) {
        if (phase === 'test' && ARROWS.includes(name)) {
          move(name); tested.add(name);
          if (tested.size === 4) { phase = 'pick'; wi = 0; picks = []; score++; ctx.progress(score, total); redrawWires(); say((S3[1] && S3[1].say) || 'Which two wires are crossed? ← → choose a wire, SPACE picks.', ['left', 'right', 'space']); }
        } else if (phase === 'pick') {
          if (name === 'left' || name === 'up') { wi = (wi + 3) % 4; ctx.sfx.tick(); redrawWires(); }
          else if (name === 'right' || name === 'down') { wi = (wi + 1) % 4; ctx.sfx.tick(); redrawWires(); }
          else if (name === 'space' || name === 'click') {
            const k = ARROWS[wi]; if (!picks.includes(k)) picks.push(k); redrawWires();
            if (picks.length === 2) {
              if (picks.every((p) => SWAP.includes(p))) {
                swapped = false; phase = 'last'; score++; ctx.progress(score, total); ctx.sfx.good();
                ctx.toast(fb.fixed || 'You traced it and changed one thing. Fixed.', 2600); redrawWires(); redraw();
                say((S3[2] && S3[2].say) || 'Test again. Flip the last tortilla.', [...ARROWS, 'space']);
              } else { ctx.sfx.miss(); ctx.toast(fb.wrongPair || 'Those two were fine. Test each arrow again and watch.', 2600); picks = []; ctx.timeline.after(0.6, redrawWires); }
            }
          }
        } else if (phase === 'last') {
          if (ARROWS.includes(name)) move(name);
          else if ((name === 'space' || name === 'click') && flip()) { phase = 'done'; ctx.sfx.win(); ctx.complete({ stars: 1 }); }
        }
      }
    });
    const walk = async (to) => {   // bot: path-find with the real (possibly crossed) wires
      for (let n = 0; n < 8 && !same(cur, to); n++) {
        let want = cur[0] < to[0] ? 'right' : cur[0] > to[0] ? 'left' : cur[1] < to[1] ? 'down' : 'up';
        if (swapped) { if (want === SWAP[0]) want = SWAP[1]; else if (want === SWAP[1]) want = SWAP[0]; }
        await ctx.press(want); await sleep(ctx, 0.08);
      }
    };
    return {
      stop: off,
      get state() { return { level, phase, cur: cur.slice(), swapped }; },
      async bot() {
        for (let k = 0; k < L1.length; k++) { await ctx.until(() => same(cur, [1, 1]), 2); await walk(L1[k]); await sleep(ctx, 0.45); }
        await ctx.until(() => level === 2, 3);
        for (let k = 0; k < L2.length; k++) { await walk(L2[k]); await ctx.press('space'); await sleep(ctx, 0.15); }
        await ctx.until(() => level === 3, 3); await sleep(ctx, 0.3); await ctx.advanceDialogue();
        for (const k of ARROWS) { await ctx.press(k); await sleep(ctx, 0.1); }
        await ctx.until(() => phase === 'pick', 2);
        for (const k of SWAP) { while (ARROWS[wi] !== k) { await ctx.press('right'); await sleep(ctx, 0.06); } await ctx.press('space'); await sleep(ctx, 0.1); }
        await ctx.until(() => phase === 'last', 2);
        await walk(LAST); await ctx.press('space');
      },
    };
  },
});

// ================================================================ start-05 The Secret Menu (the menu board)
registerActivity('truck-secret-menu', {
  title: 'The Secret Menu',
  wantsFG: true,
  start(ctx) {
    const cfg = ctx.config || {}, fb = cfg.feedbackLines || {}, capt = cfg.captions || {};
    const front = cfg.frontMenu || ['Bean taco', 'Veggie taco', 'Cheese taco'];
    const orders = cfg.frontOrders || [{ say: 'One veggie taco, please.', pick: 'Veggie taco', then: { ask: 'Extra salsa?', yesKey: 'click' } }, { say: 'One bean taco, please.', pick: 'Bean taco', then: { ask: 'A lime on the side?', yesKey: 'click' } }];
    const secret = cfg.secretMenu || { w: 'Waffle taco', a: 'Avocado boat', s: 'Salsa rainbow', d: 'Double crunch', f: 'Find a friend (hint)', g: 'Go back (menu)' };
    const calls = cfg.calls || ['w', 's', 'a', 'd'];
    const board = canvasPanel(1.5, 1.0, 512); board.position.set(0, 2.15, -0.05); ctx.add(board);
    const total = orders.length + calls.length + 2;
    let phase = 'front', oi = 0, sel = 0, ci = 0, lit = null, side = 'front', menuOpen = false, flip = 0, score = 0;
    const redraw = () => board.userData.redraw((g, w, h) => {
      card(g, w, h, side === 'front' ? HEX.amber : RED);
      if (side === 'front') {
        draw.text(g, 'TACOS', w / 2, 52, 44, HEX.amber);
        front.forEach((v, i) => {
          const y = 130 + i * 58, on = i === sel && phase === 'front';
          g.fillStyle = on ? HEX.amber : '#ffffff18'; draw.round(g, 40, y - 24, w - 80, 48, 14); g.fill();
          draw.text(g, v, w / 2, y + 1, 30, on ? NIGHT : PAPER, 'Lexend');
        });
        if (phase === 'yes') draw.text(g, `${orders[oi].then.ask}  CLICK = yes`, w / 2, h - 40, 24, LIME, 'Lexend');
      } else {
        draw.text(g, 'SECRET MENU', w / 2, 44, 36, RED);
        Object.entries(secret).forEach(([k, v], i) => {
          const y = 98 + i * 42, on = lit === k || (phase === 'calls' && calls[ci] === k && false);
          g.fillStyle = on ? HEX.amber : PAPER; draw.round(g, 34, y - 17, 64, 34, 9); g.fill();
          draw.text(g, KEY_LABELS[k] || k.toUpperCase(), 66, y + 1, 22, NIGHT);
          draw.text(g, v, 118, y + 1, 26, on ? HEX.amber : PAPER, 'Lexend', 'left');
        });
      }
    });
    const next = () => {
      lit = null; redraw();
      if (phase === 'front') ctx.instruct(`${orders[oi].say}  ← → choose, SPACE orders.`, ['left', 'right', 'space']);
      else if (phase === 'calls' && calls[ci]) ctx.instruct(`Order ${ci + 1} of ${calls.length}: one ${secret[calls[ci]]}! Press ${KEY_LABELS[calls[ci]] || calls[ci].toUpperCase()}.`, [calls[ci]]);
      else if (phase === 'hint') ctx.instruct((cfg.fStep && cfg.fStep.say) || 'Stuck on the mystery order? Press F.', ['f']);
      else if (phase === 'menu') ctx.instruct(menuOpen ? 'Your backpack is open. Press G again to close it.' : ((cfg.gStep && cfg.gStep.say) || 'Press G to open your backpack.'), ['g']);
    };
    const flipBoard = () => {
      ctx.caption(`[${capt.flip || 'whump: the menu flips over'}]`, 2000); ctx.sfx.sweep(200, 500, 0.3, 'triangle', 0.1);
      ctx.timeline.tween(0.6, (k) => { board.rotation.y = k * Math.PI * 2; if (k > 0.5 && side === 'front') { side = 'back'; redraw(); } }, { done: () => { board.rotation.y = 0; } });
      if (cfg.keyboardNote) ctx.timeline.after(1.0, () => ctx.toast('Only two wires? Press W A S D on the keyboard. That works too.', 3200));
    };
    ctx.frame([0, 2.3, 2.2], [0, 2.05, 0]);
    next();
    const off = ctx.keys.on((name, type) => {
      if (type !== 'down') return;
      if (phase === 'front') {
        if (name === 'left' || name === 'up') { sel = (sel + front.length - 1) % front.length; ctx.sfx.tick(); redraw(); }
        else if (name === 'right' || name === 'down') { sel = (sel + 1) % front.length; ctx.sfx.tick(); redraw(); }
        else if (name === 'space') {
          if (front[sel] === orders[oi].pick) { ctx.sfx.good(); ctx.caption(`[${capt.order || 'ding: order up'}]`); phase = 'yes'; redraw(); ctx.instruct(`${orders[oi].then.ask} Press CLICK for yes.`, [orders[oi].then.yesKey || 'click']); }
          else { ctx.sfx.blip(); ctx.toast(`That is the ${front[sel]}. Find the ${orders[oi].pick}.`, 2000); }
        }
      } else if (phase === 'yes' && name === (orders[oi].then.yesKey || 'click')) {
        ctx.sfx.good(); ctx.toast(ctx.line(fb.match || 'One {item}, coming up!', { item: orders[oi].pick.toLowerCase() }), 1600);
        oi++; score++; ctx.progress(score, total);
        if (oi === orders.length) { phase = 'calls'; flipBoard(); ctx.timeline.after(0.9, next); } else { phase = 'front'; ctx.timeline.after(0.5, next); }
      } else if (phase === 'calls' && secret[name] && name !== 'f' && name !== 'g') {
        lit = name; redraw();
        if (name === calls[ci]) { ctx.sfx.good(); ctx.caption(`[${capt.order || 'ding: order up'}]`); ctx.toast(ctx.line(fb.match || 'One {item}, coming up!', { item: secret[name] }), 1500); ci++; score++; ctx.progress(score, total); if (ci === calls.length) ctx.timeline.after(0.6, () => { if (phase === 'calls') { phase = 'hint'; next(); } }); else ctx.timeline.after(0.4, () => { if (phase === 'calls') next(); }); }
        else { ctx.sfx.blip(); ctx.toast(ctx.line(fb.other || 'That was {pressed}. Memo called {called}.', { pressed: secret[name], called: secret[calls[ci]] }), 2200); }
      } else if (phase === 'hint' && name === 'f') {
        phase = 'cue'; lit = 'f'; redraw();
        const st = ctx.spawnCast('static', [0.9, 1.6, 0.3]);
        ctx.caption(`[${capt.static || 'kssh: Static pops out of the napkin box'}]`, 2400);
        score++; ctx.progress(score, total);
        ctx.cue('afterF', { static: st }).then((had) => (had ? null : ctx.say([{ who: 'static', text: 'Bzzt! Psst… F is me! Press F anywhere when you are stuck.' }], { static: st }))).then(() => { phase = 'menu'; next(); });
      } else if (phase === 'menu' && name === 'g') {
        menuOpen = !menuOpen; ctx.sfx.blip(); ctx.caption(menuOpen ? `[${capt.pack || 'zip: the backpack opens'}]` : '[zip: the backpack closes]');
        lit = menuOpen ? 'g' : null; redraw();
        if (!menuOpen) { phase = 'done'; score++; ctx.progress(score, total); ctx.sfx.win(); ctx.complete({ stars: 1 }); } else next();
      }
    });
    return {
      stop: off,
      get state() { return { phase, side, order: oi, call: ci }; },
      async bot() {
        for (let k = 0; k < orders.length; k++) {
          await ctx.until(() => phase === 'front', 3);
          const want = front.indexOf(orders[k].pick);
          while (sel !== want) { await ctx.press('right'); await sleep(ctx, 0.06); }
          await ctx.press('space'); await sleep(ctx, 0.15); await ctx.press(orders[k].then.yesKey || 'click'); await sleep(ctx, 0.6);
        }
        for (const c of calls) { await ctx.until(() => phase === 'calls' && calls[ci] === c, 4); await ctx.press(c); await sleep(ctx, 0.2); }
        await ctx.until(() => phase === 'hint', 3); await ctx.press('f'); await sleep(ctx, 0.4);
        while (phase === 'cue') { await ctx.advanceDialogue(); await sleep(ctx, 0.1); }
        await ctx.press('g'); await sleep(ctx, 0.3); await ctx.press('g');
      },
    };
  },
});

// ================================================================ start-06 The Secret Knock (the washer)
// "EV-ry-thing IS a KEY": quick-quick-slow, quick-quick. Only the ORDER of short and long gaps counts, never
// the speed. After `support.afterMisses` tries a guide light shows each beat (±250 ms); after 5, the right
// number of taps is enough.
export const KNOCK = ['S', 'S', 'L', 'S', 'S'];
export function gradeKnock(times, pattern) {
  if (times.length !== pattern.length + 1) return false;
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  if (gaps.some((g) => g > 3.0 || g < 0.05)) return false;
  const shortest = Math.min(...gaps);
  const cls = gaps.map((g) => (g > shortest * 1.5 ? 'L' : 'S'));
  if (!pattern.includes('L')) return gaps.every((g) => g < shortest * 1.5 || g < 0.9);
  return cls.every((c, i) => c === pattern[i]);
}
/** Which feedback line fits a missed knock. */
function knockMiss(times, pattern, fb) {
  const n = times.length, want = pattern.length + 1;
  if (n < want) return (fb.tooFew || 'That was {n} taps. The knock has six.').replace('{n}', n).replace('six', String(want));
  if (n > want) return (fb.tooMany || 'That was {n} taps. Listen once more.').replace('{n}', n).replace('six', String(want));
  const gaps = times.slice(1).map((t, i) => t - times[i]), shortest = Math.min(...gaps);
  const li = pattern.indexOf('L');
  if (li >= 0 && gaps[li] <= shortest * 1.5) return fb.longWasShort || 'Wait a little longer after "thing".';
  return fb.shortWasLong || 'Those two taps go close together. Quick, quick.';
}

registerActivity('truck-knock', {
  title: 'The Secret Knock',
  start(ctx) {
    const cfg = ctx.config || {}, fb = cfg.feedbackLines || {}, capt = cfg.captions || {};
    const words = (cfg.knock && cfg.knock.words) || ['EV', 'ry', 'thing', 'IS', 'a', 'KEY'];
    const levels = cfg.levels || [{ gaps: ['S'] }, { gaps: ['S', 'S'] }, { gaps: KNOCK, times: 2 }];
    const stages = [];
    for (const lv of levels) for (let r = 0; r < (lv.times || 1); r++) stages.push({ p: lv.gaps, say: lv.say || (lv.gaps.length === 1 ? 'Two taps. Copy me!' : lv.gaps.length === 2 ? 'Three taps!' : 'EV-ry-thing… IS a KEY.') });
    const helpAfter = (cfg.support && cfg.support.afterMisses) || 2;
    const port = canvasPanel(0.9, 0.9, 256); port.position.set(0, 1.27, 0.03); ctx.add(port);
    const wordP = canvasPanel(1.3, 0.22, 512); wordP.position.set(0, 1.92, 0.03); ctx.add(wordP);
    let si = 0, taps = [], tries = 0, listening = false, guide = null, ringsLit = 0, timer = null, guideStart = 0;
    const SPB = { S: ((cfg.knock && cfg.knock.modelShortMs) || 350) / 1000, L: ((cfg.knock && cfg.knock.modelLongMs) || 900) / 1000 };
    const redraw = () => {
      port.userData.redraw((g, w, h) => {
        const n = stages[si] ? stages[si].p.length + 1 : 6;
        for (let k = 0; k < n; k++) { const r = w * 0.46 - k * (w * 0.36 / n); g.strokeStyle = k < ringsLit ? LIME : '#ffffff40'; g.lineWidth = 8; g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke(); }
        if (guide !== null) { g.fillStyle = HEX.amber; g.beginPath(); g.arc(w / 2, h / 2, 30, 0, 7); g.fill(); }
      });
      wordP.userData.redraw((g, w, h) => {
        card(g, w, h, LIME);
        const n = stages[si] ? stages[si].p.length + 1 : 6, ws = words.slice(0, n), step = (w - 60) / Math.max(1, ws.length);
        ws.forEach((wd, k) => draw.text(g, wd, 30 + step * (k + 0.5) + (k >= 3 ? 14 : 0), h / 2 + 2, 34, k < ringsLit ? LIME : PAPER));
      });
    };
    const knockSound = (k = 0) => { ctx.sfx.drum('kick', 0.9, k); ctx.sfx.noise(0.05, { filter: 900, gain: 0.08, delay: k }); };
    const times = (p) => { const out = [0]; for (const g of p) out.push(out[out.length - 1] + SPB[g]); return out; };
    const demo = async () => {
      listening = false; ringsLit = 0; redraw();
      ctx.instruct(`Memo knocks… ${stages[si].say}`, ['space']);
      const ts = times(stages[si].p);
      for (let k = 0; k < ts.length; k++) ctx.timeline.after(0.4 + ts[k], () => { knockSound(); ringsLit = k + 1; redraw(); ctx.caption(`[${capt.tap || 'knock'}]`, 600); });
      await sleep(ctx, 0.9 + ts[ts.length - 1]);
      ringsLit = 0; redraw(); listen();
    };
    const listen = () => {
      taps = []; listening = true;
      ctx.instruct(tries >= helpAfter ? 'Tap SPACE each time the gold light shines.' : `Your turn! Tap SPACE: ${stages[si].p.map((g) => (g === 'S' ? 'quick' : 'slow')).join(', ')}.`, ['space']);
      if (tries >= helpAfter) {   // support: a guide light shows each beat
        const ts = times(stages[si].p);
        ts.forEach((t, k) => { ctx.timeline.after(0.6 + t, () => { guide = k; redraw(); ctx.timeline.after(0.15, () => { guide = null; redraw(); }); }); });
        guideStart = ctx.timeline.now() + 0.6;
      }
    };
    const judge = () => {
      listening = false; if (timer) { timer(); timer = null; }
      const st = stages[si];
      let ok = gradeKnock(taps, st.p) || si === 0 && taps.length >= 2;   // the first level cannot be failed
      if (!ok && tries >= helpAfter) { const ts = times(st.p); ok = taps.length === ts.length && taps.every((t, k) => Math.abs(t - (guideStart + ts[k])) <= 0.25); }
      if (!ok && tries >= 5 && taps.length === st.p.length + 1) ok = true;
      if (ok) {
        ctx.sfx.good(); ctx.caption(`[${capt.ring || 'one ring lights'}]`); tries = 0; si++; ctx.progress(si, stages.length);
        if (si === stages.length) {
          ctx.toast(fb.good || "Quick, quick, slow. That's the knock.", 3000); ctx.caption(`[${capt.open || 'clunk, whoosh: the washer door opens'}]`, 3000);
          ctx.sfx.win();
          ctx.cue('afterKnock').then(() => ctx.complete({ stars: 1 }));
          return;
        }
        ctx.timeline.after(0.7, demo);
      } else {
        tries++; ctx.sfx.miss();
        ctx.toast(tries >= helpAfter ? 'Let me help. Watch the gold light and tap with it.' : knockMiss(taps, st.p, fb), 3000);
        ctx.timeline.after(1.0, demo);
      }
    };
    ctx.frame([0, 1.7, 1.6], [0, 1.45, 0]);
    redraw();
    ctx.timeline.after(0.3, demo);
    const endAfter = ((cfg.judge && cfg.judge.endAfterSilenceMs) || 1800) / 1000;
    const off = ctx.keys.on((name, type) => {
      if (type !== 'down' || !listening || (name !== 'space' && name !== 'click')) return;
      taps.push(ctx.timeline.now()); knockSound(); ringsLit = taps.length; redraw();
      if (timer) timer();
      timer = ctx.timeline.after(taps.length >= stages[si].p.length + 1 ? 0.2 : endAfter + 0.8, judge);
    });
    return {
      stop() { off(); if (timer) timer(); },
      get state() { return { stage: si, tries, listening }; },
      async bot() {
        while (si < stages.length) {
          await ctx.until(() => listening || si >= stages.length, 15);
          if (si >= stages.length) break;
          const p = stages[si].p; await ctx.press('space', 30);
          for (const g of p) { await sleep(ctx, g === 'S' ? 0.3 : 0.8); await ctx.press('space', 30); }
          const before = si; await ctx.until(() => si !== before || !listening, 4); await ctx.until(() => si !== before, 6);
        }
        await sleep(ctx, 0.3);
        for (let k = 0; k < 6 && ctx.dialogueActive(); k++) await ctx.advanceDialogue();
      },
    };
  },
});

// Built-in mapping from onboarding quest id → activity (used when the quest JSON is not written yet). The game
// ids match the quest files' play.game.
export const TRUCK_LESSONS = {
  'start-01': { game: 'truck-plug-in', title: 'Plug In, Light Up', glyph: 'ON' },
  'start-02': { game: 'truck-earth', title: 'Hold EARTH', glyph: 'E' },
  'start-03': { game: 'truck-bridges', title: 'Is It a Key?', glyph: '?' },
  'start-04': { game: 'truck-arrows', title: 'Four Arrows', glyph: '↑' },
  'start-05': { game: 'truck-secret-menu', title: 'The Secret Menu', glyph: 'G' },
  'start-06': { game: 'truck-knock', title: 'The Secret Knock', glyph: 'KNOCK' },
};
