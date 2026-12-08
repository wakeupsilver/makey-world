// Side-quest activities: short (2–5 min), optional, playful practice. Configured per NPC (see 04-WORLD-API.md).
//  'echo'   — a character plays a pattern of keys (each key = a note + a light); you repeat it. Patterns grow.
//             Practice: rhythm and patterns (busker), sequences (Tally's trick combos), ordered steps (Ohm).
//  'rhythm' — short/long flashes (a Morse lamp); you echo with SPACE. Only the order of short and long counts.
import * as THREE from 'three';
import { registerActivity, canvasPanel, draw } from './registry.js';
import { gradeKnock } from './truck.js';
import { HEX } from '../../engine/palette.js';
import { KEY_LABELS } from '../../../shared/keys.js';

const NOTE = { left: 60, up: 64, right: 67, down: 72, space: 76, w: 62, a: 65, s: 69, d: 71 };

registerActivity('echo', {
  title: 'Echo',
  start(ctx) {
    const cfg = { keys: ['left', 'up', 'right', 'down'], lengths: [3, 4, 4], colors: [HEX.pink, HEX.amber, HEX.lime, HEX.aqua], title: 'Repeat the pattern', ...ctx.config };
    const pads = canvasPanel(1.6, 0.5, 512); ctx.add(pads); pads.position.set(0, 1.4, 0);
    let round = 0, seq = [], pos = 0, listening = false, lit = -1;
    const redraw = () => pads.userData.redraw((g, w, h) => {
      g.fillStyle = '#1a0838cc'; draw.round(g, 0, 0, w, h, 30); g.fill();
      cfg.keys.forEach((k, i) => {
        const x = w * (i + 0.5) / cfg.keys.length;
        g.fillStyle = lit === i ? cfg.colors[i % cfg.colors.length] : '#3a2f4a'; g.beginPath(); g.arc(x, h * 0.5, h * 0.33, 0, 7); g.fill();
        draw.text(g, KEY_LABELS[k], x, h * 0.52, h * 0.24, lit === i ? '#1a0838' : HEX.cream);
      });
    });
    const flash = (i) => { lit = i; redraw(); ctx.sfx.note(NOTE[cfg.keys[i]] || 60, 0.3); ctx.caption(`[note ${KEY_LABELS[cfg.keys[i]]}]`, 700); ctx.timeline.after(0.3, () => { lit = -1; redraw(); }); };
    const play = async () => {
      listening = false;
      ctx.instruct(`Watch and listen… (${round + 1} of ${cfg.lengths.length})`, cfg.keys);
      await ctx.timeline.wait(0.6);
      for (const i of seq) { flash(i); await ctx.timeline.wait(0.55); }
      pos = 0; listening = true; ctx.instruct('Your turn! Repeat it.', cfg.keys);
    };
    const newRound = () => { const n = cfg.lengths[round]; while (seq.length < n) seq.push(Math.floor(Math.random() * cfg.keys.length)); play(); };
    ctx.frame([0, 1.8, 2.6], [0, 1.4, 0]);
    ctx.hint(['Say the pattern out loud while you watch.', 'Start again from the first note if you lose your place.']);
    redraw(); newRound();
    const off = ctx.keys.on((name, type) => {
      if (type !== 'down' || !listening) return;
      const i = cfg.keys.indexOf(name); if (i < 0) return;
      flash(i);
      if (i === seq[pos]) { pos++; if (pos === seq.length) { listening = false; round++; ctx.progress(round, cfg.lengths.length); ctx.sfx.good(); if (round === cfg.lengths.length) ctx.timeline.after(0.4, () => ctx.complete({ stars: 3 })); else ctx.timeline.after(0.8, newRound); } }
      else { listening = false; ctx.toast('Oops, a different note. Listen again!'); ctx.timeline.after(0.8, play); }
    });
    return { stop: off, async bot() { while (round < cfg.lengths.length) { await ctx.until(() => listening, 12); const r = round; for (const i of seq.slice()) { await ctx.press(cfg.keys[i], 40); await ctx.timeline.wait(0.12); } await ctx.until(() => round !== r, 3); } } };
  },
});

registerActivity('rhythm', {
  title: 'Short and long',
  start(ctx) {
    const cfg = { patterns: [['S', 'L'], ['L', 'S', 'S'], ['S', 'S', 'L', 'S']], ...ctx.config };
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: '#332a20' })); lamp.position.set(0, 1.6, 0); ctx.add(lamp);
    let i = 0, taps = [], listening = false, timer = null;
    const GAP = { S: 0.32, L: 0.8 };
    const show = async () => {
      listening = false; ctx.instruct('Watch the lamp blink…', ['space']);
      await ctx.timeline.wait(0.5);
      const p = cfg.patterns[i]; const ts = [0]; for (const g of p) ts.push(ts[ts.length - 1] + GAP[g]);
      for (const t of ts) ctx.timeline.after(t, () => { lamp.material.color.set(HEX.amber); ctx.sfx.note(79, 0.12, 'square', 0.08); ctx.timeline.after(0.15, () => lamp.material.color.set('#332a20')); });
      await ctx.timeline.wait(ts[ts.length - 1] + 0.6);
      taps = []; listening = true; ctx.instruct('Your turn! Tap SPACE: quick taps close together, slow ones with a pause.', ['space']);
    };
    ctx.frame([0, 1.8, 2.4], [0, 1.5, 0]);
    ctx.hint(['Count the blinks first. Then notice which pause is longer.']);
    show();
    const judge = () => {
      listening = false; const p = cfg.patterns[i];
      if (gradeKnock(taps, p)) { ctx.sfx.good(); i++; ctx.progress(i, cfg.patterns.length); if (i === cfg.patterns.length) ctx.complete({ stars: 3 }); else ctx.timeline.after(0.6, show); }
      else { ctx.sfx.miss(); ctx.toast('Almost! Watch the pauses again.'); ctx.timeline.after(0.8, show); }
    };
    const off = ctx.keys.on((name, type) => {
      if (type !== 'down' || !listening || (name !== 'space' && name !== 'click')) return;
      taps.push(ctx.timeline.now()); lamp.material.color.set(HEX.lime); ctx.timeline.after(0.12, () => lamp.material.color.set('#332a20'));
      if (timer) timer();
      timer = ctx.timeline.after(taps.length >= cfg.patterns[i].length + 1 ? 0.2 : 2.6, judge);
    });
    return { stop() { off(); if (timer) timer(); }, async bot() { while (i < cfg.patterns.length) { await ctx.until(() => listening, 12); const k = i; await ctx.press('space', 30); for (const g of cfg.patterns[k]) { await ctx.timeline.wait(GAP[g]); await ctx.press('space', 30); } await ctx.until(() => i !== k, 4); } } };
  },
});
