// Story Harbor's in-world activity: `plot-mountain` (ela-02, Plot Mountain).
// Spec: docs/curriculum/games/plot-mountain.md. Content: web/data/quests/ela-02.json → play.config.
//
// The hill (a foil mountain trail with five landings, five lanterns, the lighthouse door at the top and the book
// drop at the right foot) is a permanent prop of Story Harbor, built by buildPlotHill() next to the ela-02 pad.
// The activity runs on it: a page flies to the reading board, the child reads it aloud, steps on the floor pad
// for that part of the story (LEFT beginning · UP rising · SPACE turning point · DOWN falling · RIGHT ending) and
// the climber hops there and pins the page. Then a proof hunt (thought, words, action), theme vs topic vs summary
// with Keeper Wren, and the retell climb (stand on each landing in order while you say one sentence).
// Words are DOM (a white page card, Lexend 28 px); the 3D shows shapes. Keys only; W A S D never move the avatar.
import * as THREE from 'three';
import { registerActivity, canvasPanel } from './registry.js';
import { M, rbox, mergeByMaterial } from '../../engine/materials.js';
import { toon } from '../../engine/toybox.js';
import { KEY_LABELS } from '../../../shared/keys.js';
import { portrait } from '../../../shared/cast.js';

// ---------------------------------------------------------------- the hill (set-local: +Z faces the camera)
export const PADS = ['left', 'up', 'space', 'down', 'right'];
export const PARTS = ['beginning', 'rising', 'turn', 'falling', 'ending'];
const LAND = [[-5.2, 0.35], [-2.6, 1.75], [0, 3.15], [2.6, 1.75], [5.2, 0.35]];
const LANTERN_COLORS = ['#2ee6e6', '#ffd21a', '#ff5fa2', '#ff6a13', '#8be12a'];
export const landingPos = (i) => new THREE.Vector3(LAND[i][0], LAND[i][1] + 0.12, 0.55);
export const lanternPos = (i) => new THREE.Vector3(LAND[i][0] + 0.6, LAND[i][1] + 1.45, -0.15);

/**
 * Builds the hill into the world kit at `anchor`, rotated by `facing` (its +Z toward the pad), with walls so you
 * cannot walk through it. Returns handles the activity uses: { group, lanterns: [{ mesh, set(level) }], window }.
 */
export function buildPlotHill(k, anchor, facing) {
  // toy-set look: a pillowy foil mountain (silver toon), a wooden trail edge, white landing pucks with colored
  // tops, a red lighthouse door at the summit and a blue book drop — the same shapes and handles as before
  const group = new THREE.Group(); group.position.copy(anchor); group.rotation.y = facing;
  const S = new THREE.Group();
  const T = (c, o) => toon(c, o);
  const pts = [[-7.6, 0], [-6.4, 0.2], [-5.2, 0.35], [-3.9, 1.0], [-2.6, 1.75], [-1.3, 2.45], [0, 3.15], [1.3, 2.45], [2.6, 1.75], [3.9, 1.0], [5.2, 0.35], [6.4, 0.2], [7.6, 0]];
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const hillGeo = new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.3, bevelSegments: 2 }); hillGeo.translate(0, 0, -1.2);
  S.add(M(hillGeo, T('#d5dae2')));                                                                   // the foil mountain
  for (const [x, y, s] of [[-3.4, 0.4, 0.5], [2.9, 0.5, 0.6], [-0.4, 1.4, 0.45], [4.6, 0.2, 0.4]]) S.add(M(new THREE.SphereGeometry(s, 8, 6), T('#ffffff'), x, y, -1.45));   // foil crinkles
  const trail = new THREE.ExtrudeGeometry(new THREE.Shape([...pts.map(([x, y]) => new THREE.Vector2(x, y + 0.03)), ...pts.slice().reverse().map(([x, y]) => new THREE.Vector2(x, y - 0.06))]), { depth: 0.5, bevelEnabled: false });
  trail.translate(0, 0, 0.72); S.add(M(trail, T('#b9793f')));      // the wooden trail edge
  LAND.forEach(([x, y], i) => {
    S.add(M(new THREE.CylinderGeometry(0.62, 0.66, 0.16, 18), T('#ffffff'), x, y + 0.06, 0.55));      // the landing (a switch pad)
    S.add(M(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 18), T(LANTERN_COLORS[i]), x, y + 0.16, 0.55));
    S.add(M(new THREE.CylinderGeometry(0.06, 0.07, 1.3, 6), T('#6f757c'), x + 0.6, y + 0.65, -0.15));
  });
  // the lighthouse door at the top, the book drop at the right foot
  S.add(M(rbox(1.1, 1.7, 0.2, 0.08), T('#e8112d'), 0, 4.0, -0.9));
  S.add(M(rbox(1.5, 0.3, 0.4, 0.08), T('#ffffff'), 0, 4.95, -0.85));
  S.add(M(rbox(1.0, 1.0, 0.8, 0.12), T('#39c8ff'), 6.7, 0.5, 0.7));
  S.add(M(new THREE.BoxGeometry(0.6, 0.08, 0.05), T('#1f1a2e'), 6.7, 0.78, 1.11));
  // the reading board, front and center, low
  S.add(M(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6), T('#b9793f'), -0.5, 0.6, 2.4), M(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6), T('#b9793f'), 0.5, 0.6, 2.4));
  S.add(M(rbox(1.5, 1.0, 0.08, 0.04), T('#ffd21a'), 0, 1.45, 2.38));
  group.add(mergeByMaterial(S));
  const winOff = T('#3f444b'), winOn = T('#ffe566', { basic: true });
  const win = M(new THREE.CircleGeometry(0.28, 16), winOff, 0, 4.25, -0.79); group.add(win);
  // the five lanterns are one instanced mesh (one draw call); each lantern's light is its instance color
  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 12, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), 5);
  const off = new THREE.Color('#9ea3a8'), c = new THREE.Color(), d = new THREE.Object3D();
  LAND.forEach((_, i) => { d.position.copy(lanternPos(i)); d.updateMatrix(); lamps.setMatrixAt(i, d.matrix); lamps.setColorAt(i, off); });
  group.add(lamps);
  const lanterns = LAND.map((_, i) => ({
    set(level) { lamps.setColorAt(i, level > 0 ? c.set(LANTERN_COLORS[i]).multiplyScalar(Math.min(1.25, 0.75 + level * 0.15)) : off); lamps.instanceColor.needsUpdate = true; },
  }));
  k.add(group);
  // walls along the hill so nobody walks through it
  const right = new THREE.Vector3(Math.cos(facing), 0, -Math.sin(facing));
  for (let t = -7.5; t <= 7.5; t += 1) { const p = anchor.clone().addScaledVector(right, t); k.terrain.wall(p.x - 0.9, p.x + 0.9, p.z - 0.9, p.z + 0.9, 4); }
  return {
    group, lanterns,
    window: { set(on) { win.material = on ? winOn : winOff; } },
    reset() { lanterns.forEach((l) => l.set(0)); win.material = winOff; },
  };
}

// ---------------------------------------------------------------- helpers
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(list, rand) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function marked(text, clues = [], glowOn = false) {
  let h = esc(text);
  for (const c of clues) { const e = esc(c); if (e) h = h.split(e).join(`<mark class="${glowOn ? 'on' : ''}">${e}</mark>`); }
  return h;
}

// ---------------------------------------------------------------- the activity
registerActivity('plot-mountain', {
  title: 'Plot Mountain',
  start(a) {
    const cfg = a.config || {}, fb = cfg.feedbackLines || {}, capt = cfg.captions || {}, H = cfg.hints || {};
    const padsCfg = cfg.pads || PADS.map((key, i) => ({ key, part: PARTS[i], label: PARTS[i].toUpperCase() }));
    const partOfKey = Object.fromEntries(padsCfg.map((p) => [p.key, p.part]));
    const keyOfPart = Object.fromEntries(padsCfg.map((p) => [p.part, p.key]));
    const labelOfPart = Object.fromEntries(padsCfg.map((p) => [p.part, p.label]));
    const idxOfPart = (part) => PARTS.indexOf(part);
    const stories = cfg.stories || {};
    const levels = cfg.levels || [];
    const rand = rng(cfg.seed || 202);
    const hill = a.station && a.station.plotHill;
    if (hill) hill.reset();
    const sayCast = (who, text) => a.say([{ who, text }]);
    // Feedback lines live inside the page card (a toast would land on the hill or on a landing pill)
    let fbTimer = null;
    const toast = (text, ms = 2600) => {
      if (!fbEl) { a.toast(text, ms); return; }
      fbEl.textContent = text; fbEl.hidden = false; pageEl.hidden = false;
      if (fbTimer) fbTimer(); fbTimer = a.timeline.after(ms / 1000, () => { fbEl.hidden = true; fbTimer = null; });
    };
    const cap = (k, ms) => a.caption(`[${capt[k] || k}]`, ms);

    // ---- 3D: climber, the flying page, pinned pages, Quill / Static ----
    const climber = new THREE.Group();
    climber.add(M(new THREE.ConeGeometry(0.22, 0.55, 10), toon('#8be12a'), 0, 0.28, 0));
    climber.add(M(new THREE.SphereGeometry(0.15, 12, 8), toon('#ffffff'), 0, 0.68, 0));
    climber.position.copy(landingPos(0)).setX(-6.6).setY(0.1); a.add(climber);
    const page = canvasPanel(0.62, 0.8, 128, (g, w, h) => { g.fillStyle = '#fff8f6'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9c2d6'; for (let y = 22; y < h - 10; y += 14) g.fillRect(12, y, w - 24, 4); g.strokeStyle = '#1f1a2e'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); });
    const BOARD = new THREE.Vector3(0, 1.48, 2.46);
    page.position.copy(BOARD); page.visible = false; a.add(page);
    const pinnedGeo = new THREE.PlaneGeometry(0.3, 0.4), pinnedMat = new THREE.MeshBasicMaterial({ color: '#fff8f6', toneMapped: false, side: THREE.DoubleSide });
    const pinned = new THREE.InstancedMesh(pinnedGeo, pinnedMat, 16); pinned.count = 0; a.add(pinned);
    const perLantern = [0, 0, 0, 0, 0];
    const dummy = new THREE.Object3D();
    const static_ = a.spawnCast('static', [6.7, 0.95, 0.75]); static_.scale.setScalar(0.6);
    const reduced = () => a.save.settings().motion === 'reduced';

    // ---- DOM: page card, landing pills, choice tiles ----
    const ui = document.createElement('div'); ui.className = 'pm-ui';
    ui.innerHTML = `<div class="pm-pills"></div><div class="pm-page" hidden><div class="pm-tag"></div><div class="pm-text"></div><div class="pm-tiles"></div><div class="pm-stamps" hidden></div><div class="pm-fb" hidden></div></div>`;
    document.body.appendChild(ui); document.body.classList.add('pm-on');
    const fbEl = ui.querySelector('.pm-fb'), pillsEl = ui.querySelector('.pm-pills'), pageEl = ui.querySelector('.pm-page'), textEl = ui.querySelector('.pm-text'), tagEl = ui.querySelector('.pm-tag'), tilesEl = ui.querySelector('.pm-tiles'), stampsEl = ui.querySelector('.pm-stamps');
    pillsEl.innerHTML = padsCfg.map((p, i) => `<div class="pm-pill" data-i="${i}"><span class="cap">${esc(KEY_LABELS[p.key] || p.key)}</span>${esc(p.label)}<i class="pm-ring"></i></div>`).join('');
    const pills = [...pillsEl.children];
    const showPills = (keys = PADS) => pills.forEach((el, i) => { el.hidden = !keys.includes(padsCfg[i].key); });
    const v = new THREE.Vector3();
    let cur = { text: '', clues: [], glowing: false };
    const showPage = (tag, text, clues = [], glowOn = false) => { cur = { text, clues, glowing: glowOn }; pageEl.hidden = false; tagEl.textContent = tag; textEl.innerHTML = marked(text, clues, glowOn); tilesEl.innerHTML = ''; };
    const glowClues = () => { cur.glowing = true; textEl.innerHTML = marked(cur.text, cur.clues, true); };

    // ---- state + input ----
    const st = { level: 0, mode: 'intro', phase: 'intro', want: null, at: -1, pinned: 0, proofFound: 0, lanterns: [0, 0, 0, 0, 0], accepting: false, tile: 0, tiles: 0, answer: null, holdKey: null, hold: 0, done: false, retellIndex: -1 };
    let waiter = null, dead = false, holdMs = 3000, onHoldFull = null;
    const next = (test) => new Promise((res) => { waiter = { test, res }; });
    const off = a.keys.on((name, type) => {
      if (dead) return;
      if (type === 'down' && name === 'click') { readAloud(); return; }
      if (PADS.includes(name)) { if (type === 'down') st.holdKey = name; else if (st.holdKey === name) st.holdKey = null; }   // the retell hold
      if (type !== 'down' || !waiter || !st.accepting) return;
      if (waiter.test(name)) { const w = waiter; waiter = null; w.res(name); }
    });
    const readAloud = () => {
      const t = st.phase === 'tiles' ? [...tilesEl.querySelectorAll('.pm-tile')].map((e) => e.textContent).join('. ') : cur.text;
      if (!t) return;
      a.sfx.say(t); a.caption('[Quill reads it aloud]', 1800);
      const q = a.world.guide && a.world.guide.char; if (q) q.userData.say(2.5);
    };

    // ---- motion ----
    const hopTo = async (i) => {
      const from = st.at < 0 ? -1 : st.at;
      st.at = i; pills.forEach((el, k) => el.classList.toggle('on', k === i));
      const p0 = climber.position.clone(), p1 = landingPos(i), steps = Math.max(1, Math.abs(i - (from < 0 ? 0 : from)));
      cap('hop', 900);
      const scale = [60, 64, 67, 64, 60];
      for (let k = 0; k < steps; k++) a.sfx.note(scale[Math.min(4, Math.max(0, (from < 0 ? 0 : from) + Math.sign(i - from) * (k + 1)))] || 60, 0.12, 'triangle', 0.12, k * 0.09);
      if (reduced()) { climber.position.copy(p1); return; }
      await new Promise((res) => a.timeline.tween(Math.min(0.6, 0.18 + steps * 0.1), (t) => { climber.position.lerpVectors(p0, p1, t); climber.position.y += Math.sin(t * Math.PI) * 0.6; }, { done: res }));
    };
    const flyPageIn = async () => {
      page.visible = true; cap('page', 1200); a.sfx.noise(0.25, { filter: 1800, gain: 0.06 });
      const from = new THREE.Vector3(-4, 6, -2);
      if (reduced()) { page.position.copy(BOARD); return; }
      await new Promise((res) => a.timeline.tween(0.4, (t) => { page.position.lerpVectors(from, BOARD, t); page.rotation.z = (1 - t) * 2.4; }, { done: res }));
    };
    const pinTo = (i) => {
      const n = perLantern[i]++, lp = lanternPos(i);
      dummy.position.set(lp.x - 0.35 + (n % 3) * 0.2, lp.y - 0.45 - Math.floor(n / 3) * 0.22, lp.z + 0.05 + n * 0.002); dummy.rotation.set(0, 0, (n % 2 ? 0.08 : -0.08)); dummy.updateMatrix();
      pinned.setMatrixAt(pinned.count, dummy.matrix); pinned.count = Math.min(16, pinned.count + 1); pinned.instanceMatrix.needsUpdate = true;
      st.lanterns[i]++; if (hill) hill.lanterns[i].set(st.lanterns[i]);
      a.sfx.drum('snare', 0.5); cap('pin', 1200); a.fx.burst(a.set.localToWorld(lp.clone()), { n: 20, speed: 3, size: 0.08 });
      page.visible = false; st.pinned++;
    };
    const gull = async () => {
      cap('gull', 1600); a.sfx.sweep(1400, 700, 0.25, 'square', 0.06); a.sfx.sweep(1300, 600, 0.25, 'square', 0.05, 0.25);
      if (!reduced()) {
        const c = new THREE.Vector3(0, 5.5, -1.5);
        await new Promise((res) => a.timeline.tween(1.0, (t) => { const ang = t * Math.PI * 2; page.position.set(c.x + Math.sin(ang) * 3, c.y + Math.sin(t * Math.PI) * 0.8, c.z + Math.cos(ang) * 1.2); page.rotation.z = Math.sin(t * 20) * 0.5; }, { done: res }));
      }
      page.position.copy(BOARD); page.rotation.z = 0;
      static_.userData.gesture && static_.userData.gesture('cheer', 1);
    };

    // ---- pills follow the lanterns on screen; a retell ring fills while you stand on the pad ----
    a.onUpdate((dt) => {
      pillsEl.style.visibility = a.dialogueActive() ? 'hidden' : '';   // a speech bubble never sits on top of the pills
      for (let i = 0; i < 5; i++) {
        v.copy(lanternPos(i)); v.y += 0.55; a.set.localToWorld(v); v.project(a.camera);
        const el = pills[i], w = el.offsetWidth, h = el.offsetHeight;   // kept inside the screen, below the HUD (QA3 P1-7)
        const x = Math.max(16, Math.min(innerWidth - w - 16, (v.x * 0.5 + 0.5) * innerWidth - w / 2));
        const y = Math.max(124, Math.min(innerHeight - h - 180, (-v.y * 0.5 + 0.5) * innerHeight - h));
        el.style.transform = `translate(${x | 0}px, ${y | 0}px)`;
      }
      if (st.phase === 'retell' && st.retellIndex >= 0) {
        const want = keyOfPart[PARTS[st.retellIndex]];
        if (st.holdKey === want) { st.hold += dt * 1000; if (st.hold >= holdMs && onHoldFull) { const f = onHoldFull; onHoldFull = null; f(); } }
        pills[st.retellIndex].style.setProperty('--fill', `${Math.min(1, st.hold / holdMs) * 360}deg`);
      }
      climber.rotation.y = Math.sin(a.timeline.t * 2) * 0.2;
    });

    const wantPad = (filter = () => true) => { st.accepting = true; return next((k) => PADS.includes(k) && filter(k)).then((k) => { st.accepting = false; return k; }); };
    const lock = async (s = 1.5) => { st.accepting = false; await a.timeline.wait(s); };
    let shownPads = PADS;

    // ---- modes ----
    async function placeCard(story, card, { guided = false, clues = 'after-miss', tag = '' } = {}) {
      st.mode = 'place'; st.phase = 'place'; st.want = keyOfPart[card.part];
      await flyPageIn();
      showPage(tag || 'READ IT OUT LOUD', card.text, card.clue || [], clues === 'always');
      a.instruct('Read it out loud. Then step where it goes.', shownPads);   // every plot key, always: never the answer
      await lock(1.5);
      let misses = 0;
      for (;;) {
        const k = await wantPad();
        await hopTo(PADS.indexOf(k));
        if (partOfKey[k] === card.part) break;
        misses++; a.sfx.miss();
        await gull();
        const chosen = idxOfPart(partOfKey[k]), right = idxOfPart(card.part);
        toast(chosen < right ? (fb.tooEarly || fb.wrongPart) : chosen > right ? (fb.tooLate || fb.wrongPart) : fb.wrongPart, 3600);
        if (clues !== 'on-hint') glowClues();
        if (misses === 2 && H.place) a.toast(`⚡ Static: ${H.place.filter((h) => !/^\(/.test(h))[0]}`, 4000);
        await lock(0.8);
      }
      pills.forEach((el) => el.classList.remove('pulse'));
      pinTo(PARTS.indexOf(card.part)); a.sfx.good();
      toast(a.line(fb.placed || 'Pinned! That page is {part}.', { part: labelOfPart[card.part] || card.part }), 2000);
      await a.timeline.wait(0.5);
    }

    async function placeLevel(lv, story) {
      a.hint(H.place || []);
      const cards = Object.fromEntries((story.cards || []).map((c) => [c.id, c]));
      const ids = lv.cards || lv.order || story.cards.map((c) => c.id);
      const queue = ids.map((id) => ({ ids: [id] }));
      if (lv.stuck) queue.splice(Math.min(queue.length, 3 + Math.floor(rand() * 3)), 0, { ids: lv.stuck, stuck: true });
      showPills(lv.pads || PADS); shownPads = lv.pads || PADS;
      let n = 0; const total = queue.reduce((s, q) => s + q.ids.length, 0);
      for (const q of queue) {
        if (q.stuck) { toast(lv.twistSay || 'Two pages are stuck together!', 3000); a.sfx.pop && a.sfx.pop(); }
        for (let j = 0; j < q.ids.length; j++) {
          const c = cards[q.ids[j]]; if (!c) continue;
          await placeCard(story, c, { guided: !!lv.guided, clues: lv.clues, tag: q.stuck ? `STUCK PAGES · ${j + 1} OF 2` : `PAGE ${n + 1} OF ${total}` });
          n++; a.progress(n, total);
        }
      }
      showPills(PADS);
      if (lv.after) await sayCast('quill', lv.after);
    }

    // While choosing on tiles the page card moves to the top and the camera tilts so the whole hill sits below it.
    // (shot from above the foot of the hill so its slope, the five landings and the climber all show; QA3 P1-7)
    const SHOT = { pos: [0, 8, 13], look: [0, -0.5, 0] }, TOP_SHOT = { pos: [0, 5.2, 14], look: [0, 4.2, 0] };
    const cardTop = (on) => {
      pageEl.classList.toggle('top', on); document.body.classList.toggle('pm-top', on); pillsEl.hidden = on;   // no landing to step on while choosing
      const sh = on ? TOP_SHOT : SHOT; a.frame(sh.pos, sh.look);
    };
    async function tiles(list, answer) {
      st.phase = 'tiles'; st.tile = 0; st.tiles = list.length; st.answer = answer;
      if (!pageEl.classList.contains('top')) cardTop(true);
      const draw = () => { tilesEl.innerHTML = list.map((t, i) => `<div class="pm-tile${i === st.tile ? ' on' : ''}"><b>${'ABC'[i] || i + 1}</b>${esc(t)}</div>`).join(''); };
      draw();
      for (;;) {
        st.accepting = true;
        const k = await next((x) => ['left', 'right', 'up', 'down', 'space'].includes(x));
        if (k === 'left' || k === 'up') { st.tile = (st.tile + list.length - 1) % list.length; a.sfx.tick(); draw(); }
        else if (k === 'right' || k === 'down') { st.tile = (st.tile + 1) % list.length; a.sfx.tick(); draw(); }
        else { st.accepting = false; return st.tile; }
      }
    }

    async function proofLevel(lv, story) {
      st.mode = 'proof'; a.hint(H.proof || []);
      if (lv.say) await sayCast('quill', lv.say);
      const kinds = (story.proof || []).map((p) => p.kind);
      stampsEl.hidden = false;
      const stamps = () => { stampsEl.innerHTML = kinds.map((k, i) => `<span class="${i < st.proofFound ? 'on' : ''}">${esc(k.toUpperCase())}</span>`).join(''); };
      st.proofFound = 0; stamps();
      for (const p of story.proof || []) {
        st.phase = 'proof-pad'; st.want = keyOfPart[p.part];
        showPage('PROOF HUNT', p.ask, [], false);
        a.instruct(p.ask, PADS);
        for (;;) {
          const k = await wantPad();
          await hopTo(PADS.indexOf(k));
          if (partOfKey[k] === p.part) break;
          const here = (story.cards || []).some((c) => c.part === partOfKey[k] && (c.proves === p.kind || c.alsoProves === p.kind));
          if (here) { toast('Yes, there is proof here too. Come and see the strongest one.', 2600); await a.timeline.wait(0.6); await hopTo(PARTS.indexOf(p.part)); break; }
          toast(`Look on another landing. Where does ${story.character || 'the hero'} ${p.kind === 'thought' ? 'think to himself' : p.kind === 'words' ? 'speak' : 'do something'}?`, 3000);
        }
        a.instruct('Which sentence is proof? ← → choose, SPACE picks.', ['left', 'right', 'space']);
        for (;;) {
          const pickI = await tiles(p.sentences, p.answer);
          if (pickI === p.answer) { a.sfx.good(); toast(`${fb.proof || 'That is proof.'} ${p.after || ''}`, 3600); break; }
          a.sfx.miss(); toast(fb.notProof || 'That sentence tells what happened. Is it proof?', 3200);
        }
        cardTop(false);
        st.proofFound++; stamps(); a.progress(st.proofFound, kinds.length);
        await a.timeline.wait(0.8);
      }
      stampsEl.hidden = true;
      if (lv.after) await sayCast('quill', lv.after);
    }

    async function themeLevel(lv, story) {
      st.mode = 'theme'; a.hint(H.theme || []);
      const th = story.theme; if (!th) return;
      const wren = a.world.npcs && a.world.npcs.find((n) => n.who === 'wren');
      if (wren) wren.char.userData.gesture('wave', 1.6);
      await a.say([{ who: 'wren', text: 'Three signs. Only one is the theme. Choose with the lantern.' }]);
      const order = shuffle(th.choices.map((c, i) => ({ ...c, i })), rand);
      showPage('WHAT IS IT REALLY ABOUT?', th.ask, [], false);
      a.instruct('← → move the lantern beam. SPACE chooses.', ['left', 'right', 'space']);
      for (;;) {
        const pickI = await tiles(order.map((c) => c.text), order.findIndex((c) => c.kind === 'theme'));
        const c = order[pickI];
        await sayCast(c.kind === 'theme' ? 'wren' : 'quill', c.say);
        if (c.kind === 'theme') { if (hill) hill.window.set(true); a.sfx.win(); a.caption('[the lighthouse window lights]', 2000); break; }
        a.sfx.miss();
      }
      cardTop(false);
      if (th.evidence) {
        st.phase = 'evidence'; st.want = keyOfPart[th.evidence.parts[0]];
        showPage('PROVE THE THEME', th.evidence.ask, [], false);
        a.instruct(th.evidence.ask, PADS);
        for (;;) {
          const k = await wantPad(); await hopTo(PADS.indexOf(k));
          if (th.evidence.parts.includes(partOfKey[k])) { a.sfx.good(); toast(th.evidence.after || 'Yes!', 3600); break; }
          toast('Look for where the theme shows: who works slowly, and what happens?', 3000);
        }
      }
      if (lv.after) await sayCast('quill', lv.after);
    }

    async function retellLevel(lv, story) {
      st.mode = 'retell'; a.hint(H.retell || []);
      holdMs = lv.holdMs || 3000;
      if (hill) hill.lanterns.forEach((l) => l.set(0));
      st.lanterns = [0, 0, 0, 0, 0];
      cap('lantern', 1000);
      if (lv.say) await sayCast('quill', lv.say);
      const frames = story.retell || PARTS.map((part) => ({ part, frame: '…', model: '' }));
      for (let i = 0; i < frames.length; i++) {
        const f = frames[i], want = keyOfPart[f.part];
        st.retellIndex = -1; st.phase = 'retell-step'; st.want = want; st.hold = 0;
        showPage(`${labelOfPart[f.part] || f.part} · SAY ONE SENTENCE`, f.frame, [], false);
        cur.text = f.model || f.frame;
        a.instruct(fb.retellStep || 'Say your sentence. Stay until the lantern is full.', [want]);
        for (;;) {
          const k = await wantPad();
          if (k === want) break;
          a.sfx.miss(); toast(fb.outOfOrder || 'The story goes this way. Which landing comes next?', 2600);
          climber.rotation.z = 0.3; a.timeline.tween(0.5, (t) => { climber.rotation.z = Math.sin(t * 18) * 0.3 * (1 - t); });
        }
        await hopTo(PARTS.indexOf(f.part));
        st.phase = 'retell'; st.retellIndex = PARTS.indexOf(f.part); pills[st.retellIndex].classList.add('ring');
        await new Promise((res) => { onHoldFull = res; });
        pills[st.retellIndex].style.setProperty('--fill', '0deg'); pills[st.retellIndex].classList.remove('ring');
        st.lanterns[st.retellIndex] = 3; if (hill) hill.lanterns[st.retellIndex].set(3);
        cap('lantern', 1000); a.sfx.note(72 + i * 2, 0.3, 'sine', 0.14); a.progress(i + 1, frames.length);
        st.retellIndex = -1; st.phase = 'retell-step';
      }
      cap('lamp', 2400); a.sfx.sweep(200, 900, 0.8, 'sine', 0.12);
      if (hill) { hill.window.set(true); }
      a.fx.burst(a.set.localToWorld(new THREE.Vector3(0, 4.4, -0.7)), { n: 60, colors: ['#fff3c0', '#2ee6e6', '#ffcf33'] });
      if (lv.after) await sayCast('quill', lv.after);
    }

    // ---- the script ----
    let stars = 0;
    const run = async () => {
      a.frame(SHOT.pos, SHOT.look);
      const byId = (id) => levels.find((l) => l.id === id);
      const knot = stories[(levels[0] && levels[0].story) || 'the-knot'];
      if (!knot) { a.instruct('This story is still being written. Press SPACE.', ['space']); st.accepting = true; await next((k) => k === 'space'); a.complete({ stars: 1 }); return; }
      // level 1: the toy, then three guided pages
      const l1 = byId(1) || {};
      st.level = 1; st.mode = 'toy'; st.phase = 'toy'; a.hint(['Step on any pad. Your climber hops there and a lantern wakes up.']);
      a.instruct((l1.toy && l1.toy.say) || 'Step on any pad. Watch your climber hop. Wake the lanterns.', PADS);
      const woke = new Set(), t0 = a.timeline.now();
      while (woke.size < 5 && a.timeline.now() - t0 < ((l1.toy && l1.toy.seconds) || 15)) {
        const k = await Promise.race([wantPad(), a.timeline.wait(1).then(() => null)]);
        if (!k) continue;
        await hopTo(PADS.indexOf(k)); woke.add(k); const i = PADS.indexOf(k); if (hill) hill.lanterns[i].set(1); cap('lantern', 800);
      }
      waiter = null;
      if (hill) hill.reset();
      if (l1.newIdea) toast(l1.newIdea, 3000);
      await placeLevel(l1, knot);
      // level 2: the whole climb (lanterns start empty, all ten pages)
      const l2 = byId(2); if (l2) {
        st.level = 2; if (hill) hill.lanterns.forEach((l) => l.set(0)); st.lanterns = [0, 0, 0, 0, 0]; perLantern.fill(0); pinned.count = 0; pinned.instanceMatrix.needsUpdate = true;
        if (l2.newIdea) toast(l2.newIdea, 3000);
        await placeLevel(l2, knot);
      }
      // the rule card: two bottom pads move, the top pad chooses
      const l3 = byId(3); if (l3) { st.level = 3; await a.choose('Choosing time', [{ label: '← → move · SPACE chooses', value: 'ok' }]); await proofLevel(l3, knot); if (st.proofFound >= (knot.proof || []).length) stars = Math.max(stars, 2); }
      const l4 = byId(4); if (l4) { st.level = 4; await themeLevel(l4, knot); }
      const l5 = byId(5); if (l5) { st.level = 5; await retellLevel(l5, knot); stars = Math.max(stars, 1); }
      // level 6 (optional): a new book
      const l6 = byId(6), gull6 = l6 && stories[l6.story];
      if (gull6) {
        const go = await a.choose('A new book? "The Loud Gull"', [{ label: 'Climb it!', value: 'yes' }, { label: 'Not now', value: 'no' }]);
        if (go === 'yes') {
          st.level = 6; if (hill) hill.reset(); st.lanterns = [0, 0, 0, 0, 0]; perLantern.fill(0); pinned.count = 0; pinned.instanceMatrix.needsUpdate = true;
          await placeLevel(l6, gull6);
          if ((l6.then || []).includes('proof')) await proofLevel({}, gull6);
          if ((l6.then || []).includes('theme')) await themeLevel({}, gull6);
          stars = 3;
        }
      }
      pageEl.hidden = true; st.phase = 'done';
      cap('drop', 2000); a.sfx.drum('kick', 0.8);
      if (cfg.done) await sayCast('quill', cfg.done);
      st.done = true;
      a.complete({ stars: Math.max(1, stars) });
    };
    run().catch((e) => { if (!dead) console.error(e); });

    return {
      stop() { dead = true; off(); waiter = null; ui.remove(); document.body.classList.remove('pm-on', 'pm-top'); a.sfx.stopSpeech(); },
      onHint() { if (st.phase === 'place' || st.phase === 'proof-pad') glowClues(); },
      holds: () => (st.phase === 'retell' || st.phase === 'retell-step' ? PADS : []),   // Tap to latch on the retell climb
      get state() { return { level: st.level, mode: st.mode, phase: st.phase, at: st.at, pinned: st.pinned, proofFound: st.proofFound, lanterns: st.lanterns.slice(), want: st.want, done: st.done }; },
      async bot() {
        const missed = new Set();
        const wait = (fn, s = 10) => a.until(fn, s);
        while (!dead && !st.done) {
          await wait(() => st.accepting || st.done || a.dialogueActive() || a.cardOpen(), 12);
          if (st.done || dead) break;
          if (a.dialogueActive()) { await a.advanceDialogue(); continue; }
          if (a.cardOpen()) { await a.timeline.wait(0.2); a.pickChoice(st.level >= 5 ? 'no' : undefined); await a.timeline.wait(0.2); continue; }
          if (st.phase === 'toy') { for (const k of PADS) { await wait(() => st.accepting || st.phase !== 'toy', 3); if (st.phase !== 'toy') break; await a.press(k); await a.timeline.wait(0.1); } await wait(() => st.phase !== 'toy', 18); continue; }
          if (st.phase === 'place') {
            if (!missed.has(st.level) && st.level === 2) { missed.add(st.level); const wrong = PADS.find((k) => k !== st.want); await a.press(wrong); await wait(() => !st.accepting, 2); await wait(() => st.accepting, 6); continue; }
            const before = st.pinned; await a.press(st.want); await wait(() => st.pinned > before, 4); continue;
          }
          if (st.phase === 'proof-pad' || st.phase === 'evidence' || st.phase === 'retell-step') {
            const ph = st.phase, w = st.want; await a.press(w, ph === 'retell-step' ? holdMs + 1500 : 80); await wait(() => st.phase !== ph || st.want !== w, 6); continue;
          }
          if (st.phase === 'tiles') {
            if (window.__botPause) await a.timeline.wait(window.__botPause);   // screenshots: let the tiles be seen
            while (st.tile !== st.answer) { await a.press('right'); await a.timeline.wait(0.08); }
            await a.press('space'); await wait(() => st.phase !== 'tiles' || !st.accepting, 4); await a.timeline.wait(0.3); continue;
          }
          await a.timeline.wait(0.2);
        }
      },
    };
  },
});

// ================================================================ three-tellers (ela-04, Two Sides of the Story)
// Spec: docs/curriculum/games/three-tellers.md. Content: web/data/quests/ela-04.json → play.config.
// The same night at the radio boat replays in four beats; LEFT = Keeper Wren (through her telescope, from the
// lighthouse), SPACE = the book (outside, above the deck), RIGHT = Quill (in the cabin, then at the stern).
// Each face swoops the camera into those eyes and puts that teller's words on the page card. UP / DOWN move the
// reading light; CLICK chooses. Set-local coordinates: the set stands on the boat (anchor = boat center).
const FACES = ['left', 'space', 'right'], TELLERS = ['wren', 'book', 'quill'];
registerActivity('three-tellers', {
  title: 'Two Sides of the Story',
  start(a) {
    const cfg = a.config || {}, fb = cfg.feedbackLines || {}, capt = cfg.captions || {}, H = cfg.hints || {};
    const story = Object.values(cfg.stories || {})[0];
    const tellings = (story && story.tellings) || { wren: ['…'], book: ['…'], quill: ['…'] };
    const nBeats = (story && story.beats && story.beats.length) || 4;
    const levels = cfg.levels || [];
    const padsCfg = cfg.pads || TELLERS.map((t, i) => ({ key: FACES[i], teller: t, label: t.toUpperCase() }));
    const label = Object.fromEntries(padsCfg.map((p) => [p.teller, p.label]));
    const tellerOf = Object.fromEntries(padsCfg.map((p) => [p.key, p.teller]));
    const keyOf = Object.fromEntries(padsCfg.map((p) => [p.teller, p.key]));
    const cap = (k, ms) => a.caption(`[${capt[k] || k}]`, ms);
    const sentencesOf = (t) => tellings[t].flatMap((p) => p.split(/(?<=[.!?]["”]?)\s+(?=[A-Z'"“])/));

    // ---- 3D: radio box, desk page, stern rail, rope coil (Static), a gray shape, fog cards ----
    // the radio box is at the WEST end (facing the lighthouse, so Wren's telescope sees it over the rail); the cabin
    // stands between it and the stern (east), where the page ends up: that is Wren's blind spot
    const radio = M(rbox(0.7, 0.5, 0.5, 0.08), toon('#39c8ff'), -3.6, 1.3, 0.9); a.add(radio);
    a.add(M(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), toon('#d5dae2'), -3.8, 1.95, 0.9));
    const rail = M(new THREE.BoxGeometry(0.12, 0.9, 3.2), toon('#d5dae2'), 4.7, 1.5, 0); a.add(rail);
    const rope = M(new THREE.TorusGeometry(0.32, 0.12, 8, 16).rotateX(Math.PI / 2), toon('#d9a066'), 3.9, 1.12, 1.3); a.add(rope);
    const paper = new THREE.MeshBasicMaterial({ color: '#f3ece4', side: THREE.DoubleSide });   // tone-mapped: no bloom blow-out up close
    const page = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.55), paper); page.rotation.x = -Math.PI / 2; a.add(page);
    const clip = M(new THREE.BoxGeometry(0.16, 0.1, 0.08), toon('#ffd21a')); a.add(clip);
    const shape = M(new THREE.SphereGeometry(0.22, 10, 8), toon('#9ea3a8')); a.add(shape);
    const fog = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ color: '#c8cbe0', transparent: true, opacity: 0.85, depthWrite: false }));
    fog.position.set(3.2, 2.2, 1.6); a.add(fog);
    const wren = a.spawnCast('wren', [0, 0, 0]);
    a.set.updateMatrixWorld(true);
    const lamp = a.set.worldToLocal(new THREE.Vector3(-33, 17.2, -42.6));
    wren.position.copy(lamp).add(new THREE.Vector3(0, -1.6, 0)); wren.scale.setScalar(0.9);
    const POS = {   // where the props are at each beat (1-based)
      page: [null, [-0.6, 2.0, 1.55], [1.8, 1.08, 1.1], [4.55, 1.85, 0.6], [4.55, 1.85, 0.6]],
      clip: [null, [-3.6, 1.6, 0.9], [-2.2, 1.25, 0.9], [4.55, 1.95, 0.6], [4.55, 1.95, 0.6]],
      shape: [null, null, [-2.6, 1.2, 0.9], [3.9, 1.2, 1.3], null],
    };
    let beat = 1;
    const setBeat = (b) => {
      beat = Math.max(1, Math.min(nBeats, b));
      page.position.set(...POS.page[beat]); clip.position.set(...POS.clip[beat]);
      shape.visible = !!POS.shape[beat]; if (shape.visible) shape.position.set(...POS.shape[beat]);
      page.rotation.set(beat === 1 ? -Math.PI / 2 : beat === 2 ? -1.2 : 0, 0, beat === 2 ? 0.4 : 0);
      fog.visible = beat === 3;
      if (beat === 1) cap('wind', 1200); else if (beat === 2) cap('page', 1200); else if (beat === 3) cap('fog', 1200);
    };
    setBeat(1);

    // ---- DOM: teller pills, a camera mask (telescope / page edge / cabin), the page card, choice tiles ----
    const ui = document.createElement('div'); ui.className = 'pm-ui tt-ui';
    const maskEl = document.createElement('div'); maskEl.className = 'tt-mask'; document.body.appendChild(maskEl);   // under the HUD
    // the three faces ARE the pads: big portraits (Wren, the book, Quill) in the same left-middle-right order
    const BOOK_SVG = '<svg viewBox="0 0 100 100" width="84" height="84" aria-hidden="true"><rect width="100" height="100" rx="18" fill="#fff3e0"/><path d="M14 30 Q32 22 50 32 Q68 22 86 30 V78 Q68 70 50 80 Q32 70 14 78 Z" fill="#e8112d" stroke="#1f1a2e" stroke-width="5" stroke-linejoin="round"/><path d="M50 32 V80" stroke="#1f1a2e" stroke-width="4"/><path d="M22 40 Q32 36 42 40 M22 50 Q32 46 42 50 M58 40 Q68 36 78 40 M58 50 Q68 46 78 50" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/></svg>';
    const faceArt = (t) => { try { return t === 'book' ? BOOK_SVG : portrait(t, 'happy', { size: 84, bg: true }); } catch { return BOOK_SVG; } };
    ui.innerHTML = `<div class="tt-pills">${padsCfg.map((p) => `<div class="tt-pill tt-face" data-t="${p.teller}"><div class="tt-art">${faceArt(p.teller)}</div><div class="tt-name"><span class="cap">${esc(KEY_LABELS[p.key] || p.key)}</span>${esc(p.label)}</div><i class="tt-stamp"></i></div>`).join('')}<div class="tt-beats"></div></div>
      <div class="pm-page"><div class="pm-tag"></div><div class="pm-text"></div><div class="pm-tiles"></div><div class="pm-fb" hidden></div></div>`;
    document.body.appendChild(ui); document.body.classList.add('pm-on');
    const $u = (s) => ui.querySelector(s);
    const tagEl = $u('.pm-tag'), textEl = $u('.pm-text'), tilesEl = $u('.pm-tiles'), fbEl = $u('.pm-fb'), beatsEl = $u('.tt-beats');
    const pills = Object.fromEntries([...ui.querySelectorAll('.tt-pill')].map((el) => [el.dataset.t, el]));
    let fbTimer = null;
    const toast = (t, ms = 2800) => { fbEl.textContent = t; fbEl.hidden = false; if (fbTimer) fbTimer(); fbTimer = a.timeline.after(ms / 1000, () => { fbEl.hidden = true; fbTimer = null; }); };
    const pageEl = $u('.pm-page');
    const card = (tag, html) => { pageEl.hidden = false; tagEl.textContent = tag; textEl.innerHTML = html; tilesEl.innerHTML = ''; };
    const noCard = () => { pageEl.hidden = true; };   // when the YOUR TURN bar already says it, the card waits
    const drawBeats = (read = []) => { beatsEl.innerHTML = Array.from({ length: nBeats }, (_, i) => `<i class="${i + 1 < beat || read[i] ? 'on' : ''}${i + 1 === beat ? ' cur' : ''}"></i>`).join(''); };

    // ---- the cameras ----
    const baseFov = a.camera.fov;
    let viewing = null;
    const look = (t, { swoop = true } = {}) => {
      viewing = t; a.clearToast && a.clearToast();
      Object.entries(pills).forEach(([k, el]) => el.classList.toggle('on', k === t));
      maskEl.className = 'tt-mask ' + (t || '');
      let pos, at, fov = baseFov;
      if (t === 'wren') { pos = lamp.toArray(); at = [-3.6, 1.02, 0.9]; fov = 4.5; }   // the circle frames the radio box + clip
      else if (t === 'book') { pos = [4.5, 7.5, 10]; at = [-0.5, 1.2, 0]; }
      else if (t === 'quill') { pos = beat <= 2 ? [-1.4, 2.6, -0.8] : [2.6, 2.4, 1.6]; at = beat <= 2 ? [-0.5, 1.9, 1.6] : [4.6, 1.85, 0.6]; }   // cabin window, then the stern rail
      else { pos = [5, 4.5, 11]; at = [0, 1.6, 0]; }
      a.camera.fov = fov; a.camera.updateProjectionMatrix();
      if (swoop) { cap('swoop', 800); a.sfx.sweep(500, 900, 0.25, 'sine', 0.06); }
      return a.frame(pos, at);
    };
    const tellText = (t, b = beat) => tellings[t][b - 1] || '';

    // ---- input ----
    const st = { level: 0, mode: 'intro', phase: 'intro', want: null, light: 0, lights: 0, answer: null, accepting: false, read: [], holdKey: null, hold: 0, firstTry: true, done: false };
    let waiter = null, dead = false, onHoldFull = null, holdMs = 3000;
    const next = (test) => new Promise((res) => { waiter = { test, res }; });
    const off = a.keys.on((name, type) => {
      if (dead) return;
      if (FACES.includes(name)) { if (type === 'down') st.holdKey = name; else if (st.holdKey === name) st.holdKey = null; }
      if (type !== 'down' || !waiter || !st.accepting) return;
      if (waiter.test(name)) { const w = waiter; waiter = null; w.res(name); }
    });
    const want = (keys) => { st.accepting = true; return next((k) => keys.includes(k)).then((k) => { st.accepting = false; return k; }); };
    // a face press: look through those eyes (pressing the same face again reads it aloud)
    const face = async (k) => { const t = tellerOf[k]; if (t === viewing) { a.sfx.say(tellText(t)); a.caption(`[${label[t]} is read aloud]`, 1600); } else await look(t); return t; };

    /** Reading light over items (words / sentences / choices) shown as tiles or marks; UP / DOWN / CLICK. */
    async function lightPick(list, answer, { asWords = null, faces = false } = {}) {
      st.phase = asWords ? 'word' : 'tiles'; st.light = 0; st.lights = list.length; st.answer = answer;
      const draw = () => {
        if (asWords) {
          let h = esc(asWords); list.forEach((w, i) => { h = h.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`), `<mark class="${i === st.light ? 'on' : 'cand'}">${esc(w)}</mark>`); });
          textEl.innerHTML = h;
        } else tilesEl.innerHTML = list.map((t, i) => `<div class="pm-tile${i === st.light ? ' on' : ''}"><b>${'ABCDEF'[i]}</b>${esc(t)}</div>`).join('');
      };
      draw();
      for (;;) {
        const k = await want(['up', 'down', 'click', ...(faces ? FACES : [])]);
        if (k === 'up') { st.light = (st.light + list.length - 1) % list.length; a.sfx.tick(); draw(); }
        else if (k === 'down') { st.light = (st.light + 1) % list.length; a.sfx.tick(); draw(); }
        else if (k === 'click') return st.light;
        else return { face: k };
      }
    }

    // ---- levels ----
    async function lookLevel(lv) {
      st.mode = 'look';
      st.phase = 'toy'; noCard(); a.hint(['Press LEFT, SPACE or RIGHT. Each face is a different pair of eyes.']);
      a.instruct((lv.toy && lv.toy.say) || 'Press any face.', FACES);
      const seen = new Set(), t0 = a.timeline.now();
      while (seen.size < 3 && a.timeline.now() - t0 < ((lv.toy && lv.toy.seconds) || 15)) {
        const k = await Promise.race([want(FACES), a.timeline.wait(1).then(() => null)]);
        if (!k) continue; const t = await face(k); seen.add(t); card(label[t], esc(tellText(t, 1)));
      }
      waiter = null;
      for (const it of lv.intro || []) {
        st.phase = 'guided'; st.want = it.pad; setBeat(it.beat || 1); noCard();
        a.hint([`Press ${KEY_LABELS[it.pad] || it.pad}: that face is lit up. Read the words out loud. Then press CLICK.`]);
        a.instruct(it.say, [it.pad]);
        pills[tellerOf[it.pad]].classList.add('pulse');
        await want([it.pad]); pills[tellerOf[it.pad]].classList.remove('pulse');
        const t = await face(it.pad); card(label[t], esc(tellText(t))); a.instruct('Read it out loud. Then press CLICK.', ['click']);
        st.want = 'click'; await want(['click']);
      }
      a.hint(H.look || []);
      for (const it of lv.items || []) {
        st.phase = 'who'; st.want = keyOf[it.answer];
        card('WHO SAYS THIS?', `“${esc(it.line)}”`); a.instruct('Press faces to look. CLICK chooses the one you are looking through.', [...FACES, 'click']);
        for (;;) {
          const k = await want([...FACES, 'click']);
          if (k !== 'click') { const t = await face(k); const tx = tellings[t].join(' '); card(label[t], tx.includes(it.line) ? marked(tx.slice(Math.max(0, tx.indexOf(it.line) - 80), tx.indexOf(it.line) + it.line.length + 40), [it.line], true) : esc(tellText(t))); continue; }
          if (!viewing) { toast('Press a face first, then CLICK.'); continue; }
          if (viewing === it.answer) { a.sfx.good(); pills[viewing].classList.add('stamped'); toast(`${a.line(fb.rightTeller || 'Yes! {teller} tells it that way.', { teller: label[viewing] })} ${it.after || ''}`, 3600); break; }
          a.sfx.miss(); cap('bonk', 900); toast(fb.wrongTeller || 'Open circuit! Look for the clue word.', 3000);
        }
        await a.timeline.wait(0.8);
      }
    }

    async function pronounLevel(lv) {
      st.mode = 'pronoun'; a.hint(H.pronoun || []);
      for (const it of lv.items || []) {
        setBeat(it.beat || 1); await look(it.teller);
        const text = tellText(it.teller);
        if (it.choices) {
          card(`${label[it.teller]} · ${esc(story.beats[beat - 1] || '')}`.toUpperCase(), marked(text, ['I'], true) + `<p class="tt-ask">${esc(it.ask)}</p>`);
          a.instruct('UP / DOWN light a choice. CLICK chooses.', ['up', 'down', 'click']);
          for (;;) { const i = await lightPick(it.choices, it.answer); if (i === it.answer) { a.sfx.good(); toast(it.after || 'Yes!', 3600); break; } a.sfx.miss(); toast('Look at the quotation marks around the I.', 3000); }
        } else {
          card(`${label[it.teller]} · ${it.ask}`, esc(text));
          a.instruct('UP / DOWN move the reading light. CLICK chooses the clue word.', ['up', 'down', 'click']);
          const okWords = [it.answer, ...(it.alsoOk || [])];
          for (;;) {
            const i = await lightPick(it.words, it.words.indexOf(it.answer), { asWords: text });
            if (okWords.includes(it.words[i])) { a.sfx.good(); pills[it.teller].dataset.person = it.person; toast(`${a.line(fb.rightWord || "That's the clue! {person} person.", { person: it.person === 'first' ? 'First' : 'Third' })} ${it.after || ''}`, 3800); break; }
            a.sfx.miss(); toast(fb.wrongWord || 'That word does not show who is telling.', 3000);
          }
        }
        await a.timeline.wait(0.8);
      }
    }

    async function replayLevel(lv) {
      st.mode = 'replay'; a.hint(H.blind || []);
      for (const b of lv.beats || [1, 2, 3, 4]) {
        setBeat(b); st.phase = 'beat'; st.read = []; const got = new Set();
        card(`BEAT ${b} · ${(story.beats[b - 1] || '').toUpperCase()}`, esc(lv.say || 'Press all three faces and read.'));
        a.instruct('Press all three faces and read each one. Then CLICK.', [...FACES, 'click']);
        drawBeats();
        for (;;) {
          const k = await want([...FACES, 'click']);
          if (k === 'click') { if (got.size === 3) break; toast(`Read all three first: ${3 - got.size} to go.`, 2000); continue; }
          const t = await face(k); got.add(t); card(label[t], esc(tellText(t)));
          if (got.size === 3) { st.read[b - 1] = true; drawBeats(st.read); }
        }
      }
      for (const it of lv.items || []) {
        st.mode = 'replay-q'; card(`${label[it.teller]}`, esc(it.ask)); a.instruct('UP / DOWN light a choice. CLICK chooses.', ['up', 'down', 'click']);
        let first = true;
        for (;;) {
          const i = await lightPick(it.choices, it.answer);
          if (i === it.answer) {
            setBeat(it.teller === 'wren' ? 2 : it.teller === 'quill' ? 2 : 3); await look(it.teller);
            a.sfx.good(); toast(`${a.line(fb.blind || 'A blind spot!', { teller: label[it.teller] })} ${it.after || ''}`, 4000);
            if (it.proof) textEl.innerHTML = marked(tellText(it.teller), [it.proof], true);
            break;
          }
          first = false; st.firstTry = false; a.sfx.miss(); toast(a.line(fb.notBlind || '{teller} could see that one.', { teller: label[it.teller] }), 3000);
        }
        tilesEl.innerHTML = ''; await a.timeline.wait(1.0);
      }
    }

    async function disagreeLevel(lv) {
      st.mode = 'disagree'; a.hint(H.disagree || []);
      for (const it of lv.items || []) {
        if (it.teller) await look(it.teller);
        card(it.teller ? label[it.teller] : 'TWO SIDES', esc(it.ask)); a.instruct('UP / DOWN light one. CLICK chooses.', ['up', 'down', 'click']);
        const list = it.choices || it.sentences;
        for (;;) {
          const i = await lightPick(list, it.answer);
          if (i === it.answer) { a.sfx.good(); toast(`${it.type === 'proof' ? (fb.proof || "That's proof.") : ''} ${it.after || ''}`.trim(), 3800); break; }
          a.sfx.miss(); toast(it.type === 'proof' ? a.line(fb.notProof || 'That sentence is true. Does it show why?', { teller: label[it.teller] }) : 'Could both of them be telling what they saw?', 3000);
        }
        tilesEl.innerHTML = ''; await a.timeline.wait(0.8);
      }
    }

    async function inferLevel(lv) {
      st.mode = 'infer'; a.hint(H.infer || []);
      for (const it of lv.items || []) {
        if (it.type === 'ask') {
          await look('book'); card('WHY THE CLIP?', esc(it.ask)); a.instruct('UP / DOWN light one. CLICK chooses.', ['up', 'down', 'click']);
          for (;;) { const i = await lightPick(it.choices, it.answer); if (i === it.answer) { a.sfx.good(); toast(it.after || 'Yes!', 3000); break; } a.sfx.miss(); toast('Where did the clip end up? What was it holding?', 3000); }
          tilesEl.innerHTML = ''; await a.timeline.wait(0.6);
        } else {
          const found = [];
          while (found.length < (it.need || 2)) {
            st.phase = 'clue-face'; card('FIND A CLUE', esc(it.ask)); a.instruct('Press a face. Then light a sentence and CLICK.', FACES);
            const t = await face(await want(FACES));
            const sents = sentencesOf(t), acc = (it.accept && it.accept[t]) || [];
            card(`${label[t]} · LIGHT A CLUE`, esc(it.ask));
            const ai = sents.findIndex((x) => acc.some((c) => x.includes(c) || c.includes(x)));
            const r = await lightPick(sents, ai, { faces: true });
            if (typeof r === 'object') continue;   // pressed another face: look again
            const s = sents[r];
            if (!acc.some((c) => s.includes(c) || c.includes(s))) { a.sfx.miss(); toast(fb.notClue || 'Does it help show why?', 3000); continue; }
            if (it.differentTellers && found.some((f) => f.t === t)) { toast(fb.sameTeller || 'Now find one in a different telling.', 3000); continue; }
            found.push({ t, s }); a.sfx.good(); toast(fb.proof || "That's proof.", 2000); a.progress(found.length, it.need || 2);
          }
          cap('crackle', 1600); a.sfx.noise(0.3, { filter: 2400, gain: 0.08 });
          await look('book'); setBeat(3); toast(it.after || 'Somebody small saved the poem.', 4000);
          tilesEl.innerHTML = ''; await a.timeline.wait(1.0);
        }
      }
    }

    let narrator = null;
    async function retellLevel(lv) {
      st.mode = 'retell'; a.hint(H.retell || []); holdMs = lv.holdMs || 3000;
      const ns = lv.narrators || [];
      card('YOUR TELLING', esc(lv.say || 'Pick a new narrator.')); a.instruct('UP / DOWN pick a narrator. CLICK chooses.', ['up', 'down', 'click']);
      st.phase = 'narrator';
      const i = await lightPick(ns.map((n) => `${n.name}${n.spicy ? ' 🌶' : ''}`), 0);
      narrator = ns[i] || { id: 'page', name: 'the poem page', start: 'I was...' };
      tilesEl.innerHTML = '';
      for (const [n, f] of (lv.frames || []).entries()) {
        setBeat(f.beat || n + 1); await look('book', { swoop: false });
        st.phase = 'hold-step'; st.hold = 0;
        card(`AS ${narrator.name.toUpperCase()} · BEAT ${f.beat}`, `${esc(n === 0 ? narrator.start : f.frame)}${narrator.pictures ? `<p class="tt-ask">Picture: ${esc(narrator.pictures[n] || '')}</p>` : ''}`);
        a.instruct(fb.retellStep || 'Hold any face and say your sentence. Stay until the lantern is full.', FACES);
        st.phase = 'hold';
        await new Promise((res) => { onHoldFull = res; });
        a.sfx.note(72 + n * 2, 0.3, 'sine', 0.14); cap('lantern', 1000); a.progress(n + 1, (lv.frames || []).length);
        st.holdKey = null;
      }
      try { a.save.store(a.quest ? a.quest.id : 'ela-04').set((cfg.remix && cfg.remix.saveKey) || 'narratorChoice', narrator.id); } catch { /* no crew in tests */ }
      if (lv.partner) toast(lv.partner, 3000);
    }
    a.onUpdate((dt) => {
      if (st.phase === 'hold' && st.holdKey) { st.hold += dt * 1000; if (st.hold >= holdMs && onHoldFull) { const f = onHoldFull; onHoldFull = null; f(); } }
      if (st.phase === 'hold') textEl.style.setProperty('--fill', `${Math.min(1, st.hold / holdMs) * 100}%`);
      rope.rotation.z = Math.sin(a.timeline.t * 7) * (a.timeline.t % 5 < 0.4 ? 0.15 : 0.02);
      page.position.y += Math.sin(a.timeline.t * 9) * 0.0008;
    });

    const run = async () => {
      await look(null, { swoop: false });
      const L = (m) => levels.find((l) => l.mode === m);
      st.level = 1; if (L('look')) await lookLevel(L('look'));
      st.level = 2; if (L('pronoun')) await pronounLevel(L('pronoun'));
      st.level = 3; if (L('replay')) await replayLevel(L('replay'));
      st.level = 4; if (L('disagree')) await disagreeLevel(L('disagree'));
      st.level = 5; if (L('infer')) await inferLevel(L('infer'));
      st.level = 6; if (L('retell')) await retellLevel(L('retell'));
      st.phase = 'done'; cap('horn', 1500); a.sfx.win();
      if (cfg.done) await a.say([{ who: 'quill', text: cfg.done }]);
      st.done = true;
      a.complete({ stars: 1 + (st.firstTry ? 1 : 0) + (narrator && narrator.spicy ? 1 : 0) });
    };
    run().catch((e) => { if (!dead) console.error(e); });

    return {
      stop() { dead = true; off(); waiter = null; ui.remove(); maskEl.remove(); document.body.classList.remove('pm-on'); a.camera.fov = baseFov; a.camera.updateProjectionMatrix(); a.sfx.stopSpeech(); },
      holds: () => (st.phase === 'hold' ? FACES : []),   // Tap to latch on the lanterns
      get state() { return { level: st.level, mode: st.mode, phase: st.phase, viewing, beat, light: st.light, narrator: narrator && narrator.id, done: st.done }; },
      async bot() {
        const lv = (m) => levels.find((l) => l.mode === m) || {};
        const wait = (fn, s = 10) => a.until(fn, s);
        const ready = () => wait(() => st.accepting || st.done || dead || a.dialogueActive(), 12);
        const press = async (k, ms) => { await ready(); if (a.dialogueActive()) await a.advanceDialogue(); await ready(); await a.press(k, ms); await a.timeline.wait(0.12); };
        const pickLight = async (ans) => { await ready(); while (st.light !== ans) await press('down'); await press('click'); await wait(() => !st.accepting, 2); await a.timeline.wait(0.3); };
        // level 1
        for (const k of FACES) await press(k);
        for (const it of lv('look').intro || []) { await wait(() => st.phase === 'guided', 20); await press(it.pad); await press('click'); }
        for (const it of lv('look').items || []) { await wait(() => st.phase === 'who', 8); if (viewing !== it.answer) await press(keyOf[it.answer]); await press('click'); await a.timeline.wait(0.5); }
        // level 2
        for (const it of lv('pronoun').items || []) { await wait(() => st.mode === 'pronoun' && st.accepting, 10); await pickLight(it.choices ? it.answer : it.words.indexOf(it.answer)); }
        // level 3
        for (const b of lv('replay').beats || []) { await wait(() => st.phase === 'beat' && beat === b && st.accepting, 10); for (const k of FACES) await press(k); await press('click'); }
        for (const it of lv('replay').items || []) { await wait(() => st.mode === 'replay-q' && st.accepting, 10); await pickLight(it.answer); }
        // level 4
        for (const it of lv('disagree').items || []) { await wait(() => st.mode === 'disagree' && st.accepting, 10); await pickLight(it.answer); }
        // level 5
        for (const it of lv('infer').items || []) {
          if (it.type === 'ask') { await wait(() => st.mode === 'infer' && st.accepting, 10); await pickLight(it.answer); continue; }
          for (const t of ['wren', 'quill']) {
            await wait(() => st.phase === 'clue-face' && st.accepting, 10); await press(keyOf[t]);
            await wait(() => st.phase === 'tiles' && st.accepting, 6); await pickLight(st.answer);
          }
        }
        // level 6
        await wait(() => st.phase === 'tiles' && st.mode === 'retell' && st.accepting, 15); await pickLight(0);
        for (let n = 0; n < (lv('retell').frames || []).length; n++) { await wait(() => st.phase === 'hold', 10); await a.press('left', holdMs + 600); await a.timeline.wait(0.4); }
        for (let k = 0; k < 4 && !st.done; k++) { await wait(() => a.dialogueActive() || st.done, 6); if (a.dialogueActive()) await a.advanceDialogue(); }
      },
    };
  },
});
