// MAKEY MAKEY WORLD — the 3D open world. Boot, renderer, the mode machine, the world registry (five worlds,
// each its own scene + terrain, built lazily), travel ("ride the current"), input routing, the lesson
// runner (SCENE · BUILD · PLAY · REMIX · REFLECT) and the test hooks. World CONTENT lives in js/world/*.
//
// Controls are only Makey Makey keys: arrows / W A S D move in SCREEN directions (↑ = up the screen; the
// camera is a fixed-yaw follow camera, engine/followcam.js, and never turns), Space or Click uses (or jumps),
// F = hint, G = menu. Nothing requires Esc, Enter or Tab (Esc also closes things).
// Every world is a toy-set board (docs/design/08-OVERWORLD-RESTYLE.md): no tone mapping on the renderer, a soft
// shadow map on MEDIUM+, and on MEDIUM+ the HDR pass of engine/render-pipeline.js (bloom on lights only, a
// brand-true highlight shoulder, vignette; docs/design/13 §10). LOW draws straight to the screen.
import * as THREE from 'three';

import defaultSave, { createSave, AVATARS, SHORT_ALPHABET, SHORT_LENGTH } from '../shared/save.js';
import { loadIndex, loadQuest, pathways } from '../shared/quests.js';
import { createKeys, KEY_LABELS } from '../shared/keys.js';
import { createSfx } from '../shared/sfx.js';
import { SOUND_ROWS } from '../shared/audio-engine.js';

import { pickQuality, setQ, Q } from './engine/quality.js';
import { shared } from './engine/shaders.js';
import { Player } from './engine/player.js';
import { FollowCam } from './engine/followcam.js';
import { PinLayer } from './engine/pins.js';
import { FX } from './engine/fx.js';
import { timeline } from './engine/timeline.js';
import { music, THEME_OF } from './engine/audio.js';
import { HUD, navMenu, spatialNav } from './game/hud.js';
import { Dialogue } from './game/dialogue.js';
import { Overlay } from './game/overlay.js';
import { a11y } from './game/a11y.js';
import { Cutscene } from './game/cutscene.js';
import { getActivity } from './world/activities/registry.js';
import { TRUCK_LESSONS } from './world/activities/truck.js';
import './world/activities/side.js';
import './world/activities/harbor.js';
import { GFX, makeLens } from './engine/gfx.js';
import { createPipeline } from './engine/render-pipeline.js';
import { makeCast, makeAvatar } from './world/characters.js';
import lotDef from './world/lot.js';
import junctionDef from './world/junction.js';
import angleparkDef from './world/anglepark.js';
import storyharborDef from './world/storyharbor.js';
import sparkworksDef from './world/sparkworks.js';

// ------------------------------------------------------------------------------------------------ setup
const params = new URLSearchParams(location.search);
const TEST = params.get('profile') === 'test';
const UNLOCK = params.get('unlock') === 'all';
const HASH = location.hash.slice(1);
const save = TEST ? createSave(null) : defaultSave;
if (TEST && !save.current()) save.create();

const Qsel = pickQuality(save.settings().quality);
setQ(Qsel);
document.documentElement.dataset.quality = Q.tier;

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const canvas = $('#c');
canvas.tabIndex = 0;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.tier !== 'low', powerPreference: 'high-performance' });
} catch (e) {
  $('#nogl').hidden = false; $('#loading').hidden = true;
  throw new Error('WebGL is not available: ' + e.message);
}
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.pixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NoToneMapping;        // the toy boards show their clip hexes as painted
renderer.shadowMap.enabled = Q.tier !== 'low';      // only the toy boards' sun casts; LOW uses blob shadows
renderer.shadowMap.type = GFX.soft ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;   // PCF honors shadow.radius: a wider, softer edge
const pipe = createPipeline(renderer);              // MEDIUM+: HDR target → bloom on lights → finish (engine/render-pipeline.js), else null
const lens = pipe ? null : makeLens(renderer);      // `?post=0` on HIGH: the old diorama lens alone
renderer.info.autoReset = false;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); $('#nogl').hidden = false; });

const camera = new THREE.PerspectiveCamera(27, innerWidth / innerHeight, 0.1, 600);
// the header band covers the top ~68 px: shift the picture down by half of that, so the middle of the board sits
// in the middle of what you can see
const fitView = () => camera.setViewOffset(innerWidth, innerHeight, 0, -34, innerWidth, innerHeight);
fitView();
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; fitView(); camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  if (pipe) pipe.resize(); if (lens) lens.resize();
});

const keys = createKeys(window);
const sfx = createSfx({ volume: save.settings().volume });
const hud = new HUD($('#hud'));
hud.snd = (name, o) => sfx.play(name, o);                       // menus and cards make their own sounds (docs §3)
hud.reading = (key, on) => music.hold(key, on);                 // a card with sentences puts the music in reading mode
// the round mute key in the header band: the same setting as Settings → Mute (the shared sound engine's `muted`)
{
  const eng = sfx.engine, mk = $('#mute');
  if (eng && mk) {
    const sync = () => hud.setMuteKey(eng.muted);
    sync(); if (eng.onChange) eng.onChange(sync);
    mk.addEventListener('click', () => { const v = !eng.muted; eng.set({ muted: v }); sync(); if (!v) sfx.play('menuSelect'); mk.blur(); });
  } else if (mk) mk.hidden = true;
}
Object.defineProperty(hud, 'timeScale', { get: () => a11y.timeScale });   // Slower: toasts and captions stay up ×1.5
const dialogue = new Dialogue($('#hud'), { sfx, readAloud: () => save.settings().readAloud, reading: (on) => music.hold('dialogue', on) });
const overlay = new Overlay($('#overlay'), {
  canvas,
  // a lesson page (the Quest Runner) is indoors: the pathway's focus bed, in reading mode until the runner or a game
  // sets its own state; back outside, whatever the world was playing
  onOpen: () => { keys.disable(); hud.prompt(null); music.focus(lessonPathway()); music.state('reading'); },
  // (the lesson page owns the music while it is open; this only tells the world's lease what to play once it lets go)
  onClose: () => { keys.enable(); overlayDrawn = false; placeMusic(); },
  onCrew: () => crewChanged(),
  onComplete: (o) => lessonCompleted(o),
  // ?ui=classic (the old game screen; lean is the default, docs/design/11) follows the player into the lesson page
  query: (TEST ? '&profile=test' : '') + (params.get('ui') === 'classic' ? '&ui=classic' : ''),
});
if (TEST) window.__mmwTestSave = save;   // the runner in the overlay (?profile=test) shares this in-memory save
// The runner said 'complete' (the overlay stays open on its reward screen): save it now and light the world's
// state (stations, loop segment, rings) right away; the celebration plays when the child comes back.
function lessonCompleted({ id, stars }) {
  if (!lesson || lesson.id !== id) return;
  save.completeQuest(id, { stars: stars || save.quest(id).stars || 1 });
  lesson.completed = true;
  if (current) current.refresh();
  updateQuickbar();
}
// A save code was restored inside the Quest Runner (event 'crew'), or another tab changed the save: re-read the
// crew and its progress, then redraw everything the world shows (stations, the pulsing next lesson, the Great
// Loop segments, the rings, the crew chip). The in-memory test save (?profile=test) cannot see the runner's
// writes, so there it only refreshes.
function crewChanged() {
  if (current) current.refresh();
  for (const w of Object.values(built)) if (w !== current) w.refresh();
  updateQuickbar();
  const c = save.current();
  if (c) hud.toast(`Welcome back, ${c.name}! Your progress is loaded.`, 3000);
}
const player = new Player(camera, canvas, keys);
const follow = new FollowCam(camera);
player.follow = follow;
player.avatar = makeAvatar();
player.assist = () => ({ latch: a11y.get('latch'), easyInput: a11y.get('easyInput'), slower: a11y.get('slower') });
const pins = new PinLayer($('#pins'));
/** Hand the camera back to the follow camera after a cut-scene / lesson shot (a short glide). */
const handCamera = () => follow.handoff(player, save.settings().motion === 'reduced');
const fx = new FX();
const cutsceneRunner = new Cutscene({ camera, timeline, dialogue, ctx: null, reduced: () => save.settings().motion === 'reduced' });
const actPanel = $('#act');

let mode = 'boot';            // boot | title | world | ride | cine | lesson
let current = null;           // the current world object
let ride = null, lesson = null, activity = null, overlayDrawn = false, paused = false, frozen = false;
let lastStats = { calls: 0, triangles: 0 };
let lockToastAt = -9;

// ------------------------------------------------------------------------------------------------ quests
const QX = {
  index: { pathways: {}, quests: {} }, cache: new Map(),
  exists(id) { return !!this.index.quests[id]; },
  async load(id) {
    if (this.cache.has(id)) return this.cache.get(id);
    if (!this.exists(id)) return null;
    try { const q = await loadQuest(id); this.cache.set(id, q); return q; } catch (e) { console.warn(e.message); return null; }
  },
  async preload(pathway) { await Promise.all((this.index.pathways[pathway] || []).map((id) => this.load(id))); },
  where(id) { const q = this.cache.get(id); return (q && q.play && q.play.where) || (TRUCK_LESSONS[id] ? 'world' : null); },
  title(id) { return (this.index.quests[id] && this.index.quests[id].title) || (TRUCK_LESSONS[id] && TRUCK_LESSONS[id].title) || (id === 'finale-01' ? 'Everything Is a Key' : null); },
  keycap(id) { const m = this.index.quests[id]; return (m && m.keycap) || (TRUCK_LESSONS[id] && TRUCK_LESSONS[id].glyph) || null; },
  state(id) {
    if (!this.exists(id) && !TRUCK_LESSONS[id] && id !== 'finale-01') return 'missing';
    if (save.isDone(id)) return 'done';
    if (UNLOCK || save.isUnlocked(id)) return 'open';
    return 'locked';
  },
};

// ------------------------------------------------------------------------------------------------ worlds
const DEFS = { lot: lotDef, junction: junctionDef, anglepark: angleparkDef, storyharbor: storyharborDef, sparkworks: sparkworksDef };
const ORDER = ['lot', 'junction', 'anglepark', 'storyharbor', 'sparkworks'];
const PATHWAY_OF = { anglepark: 'math', storyharbor: 'ela', sparkworks: 'sci', lot: 'start' };
const built = {};

const ctx = {
  THREE, save, sfx, music, fx, timeline, hud, dialogue, keys, player, camera, pins,
  get unlockAll() { return UNLOCK; }, testing: TEST || HASH === 'selftest',
  quests: QX,
  mode: () => mode,
  toast: (m, ms) => hud.toast(m, ms), caption: (m, ms) => hud.caption(m, ms),
  say: (lines, cast = {}) => dialogue.play(lines, { cast }),
  cutscene: (steps, cast) => runCutscene(steps, cast),
  travel: (to, from) => travel(to, from),
  dive: (obj) => dive(obj),
  startLesson: (id, station) => runLesson(id, station),
  sideDone: (o) => sideDone(o),
};
cutsceneRunner.ctx = ctx;

async function getWorld(id) {
  if (!built[id]) {
    if (PATHWAY_OF[id] && PATHWAY_OF[id] !== 'start') await QX.preload(PATHWAY_OF[id]);
    built[id] = DEFS[id].build(ctx);
    try { renderer.compile(built[id].scene, camera); } catch { /* compile is only a warm-up */ }
  }
  return built[id];
}

const reached = (id) => UNLOCK || TEST || id === 'lot' || save.hasSeen('reached:' + id);
function updateQuickbar() {
  const c0 = save.current(); if (c0 && player.avatar.userData.setFace && player.avatar.userData.face !== c0.avatar) { player.avatar.userData.face = c0.avatar; player.avatar.userData.setFace(c0.avatar); }
  hud.setPlace(current ? DEFS[current.id].title : 'Makey Makey World');
  document.body.dataset.world = current ? current.id : '';   // CSS: no loop stickers in the Lot (docs/design/12)
  hud.setRings(save.progress());
  const c = save.current(); hud.setCrew(c ? `${c.avatar} ${c.name}` : '');
}

// ------------------------------------------------------------------------------------------------ music & juice
/** District progress 0..1 (the theme's "richness": its groove and sparkle come back as the loop lights). */
function richness(id) {
  if (id === 'lot') return save.pathwayProgress('start').done / 6;
  if (id === 'junction') return ['math', 'ela', 'sci'].reduce((n, pw) => n + save.pathwayProgress(pw).done, 0) / 30;
  const pw = PATHWAY_OF[id]; return pw ? save.pathwayProgress(pw).done / 10 : 1;
}
const lessonPathway = () => (lesson ? lesson.id.split('-')[0] : PATHWAY_OF[current && current.id] || 'start');
/** The place's theme in the state the screen is in: lessons and activities play focus beds, the world its theme. */
function placeMusic() {
  if (mode === 'title') { music.play('title'); music.state('explore'); return; }
  if (overlay.isOpen) return;
  if (lesson || activity) { music.focus(lessonPathway()); if (!activity) music.state('reading'); return; }
  if (current) { music.play(THEME_OF[current.id], richness(current.id)); music.state('explore'); }
}
let shakeAt = -9;
/** Calm camera shake (docs §4): small, at most once every 0.5 s, never with Less motion (fx.shake checks that). */
function bump(a) { if (timeline.now() - shakeAt < 0.5) return; shakeAt = timeline.now(); fx.shake(Math.min(0.25, a)); }
/** A short scale "pop" on a 3D object: 1 → peak → 1 with a spring (skipped with Less motion). */
function popObj(obj, peak = 1.15, dur = 0.32) {
  if (!obj || save.settings().motion === 'reduced') return;
  const base = obj.scale.clone();
  timeline.tween(dur, (k) => { const s = 1 + (peak - 1) * Math.sin(Math.PI * k) * (1 - 0.35 * k); obj.scale.copy(base).multiplyScalar(s); }, { done: () => obj.scale.copy(base) });
}
// footsteps on the ground you walk on (docs §3.3): the board's own surface, or what the terrain says it is
const SURFACE = { lot: 'board', junction: 'board', anglepark: 'board', storyharbor: 'dock', sparkworks: 'grass' };
const surfaceOf = (kind) => (kind === 'metal' ? 'trace' : kind === 'water' ? 'water' : SURFACE[current && current.id] || 'board');
player.on('step', (kind) => { if (mode === 'world') sfx.play('step', { surface: surfaceOf(kind) }); });
player.on('land', (impact, kind, air) => { if (mode === 'world' && air > 0.25) sfx.play('step', { surface: surfaceOf(kind), gain: Math.min(1.8, 0.8 + impact * 0.08) }); });
player.on('jump', () => { if (mode === 'world') sfx.play('whooshUp', { dur: 0.22, gain: 0.45 }); });
player.on('bounce', (d, v) => { if (mode === 'world') sfx.play('pop', { size: v > 14 ? 1.3 : 0.9 }); });
player.on('launch', () => { if (mode === 'world') sfx.play('whooshUp'); });
player.on('bump', (sp) => { if (mode === 'world' && sp > 3) sfx.play('bump'); });

/** Per frame in the world: near a lesson ring (or a "!" friend) the music opens its sparkle layer; a ring chimes once. */
function worldAmbience() {
  if (mode !== 'world' || lesson || activity || overlay.isOpen || !current) return;
  let near = false;
  for (const s of current.stations) {
    if (s.state !== 'open' || !s.group.visible) { s.chimed = false; continue; }
    const d = Math.hypot(player.pos.x - s.pos.x, player.pos.z - s.pos.z);
    if (d < 6.5) {
      near = true;
      if (!s.chimed) {   // once per approach: the come-here chime, the keycap spins once and the ring brightens
        s.chimed = true; sfx.play('ringNear');
        const pe = s.pinDigit && s.pinDigit.el; if (pe && save.settings().motion !== 'reduced') { pe.classList.remove('spin'); void pe.offsetWidth; pe.classList.add('spin'); }
      }
    } else if (d > 10) s.chimed = false;
  }
  if (!near) for (const n of current.npcs) if (n.mark === '!' && n.near) { near = true; break; }
  music.state(near ? 'near' : 'explore');
}

async function setWorld(id, { spot = null, entry = null, from = null, quiet = false } = {}) {
  const w = await getWorld(id);
  if (current && current !== w && current.onLeave) current.onLeave();
  fx.clearTexts();
  current = w;
  fx.attach(w.scene);
  w.scene.add(player.avatar, player.avatar.userData.shadow);
  follow.configure(w.camera || {});
  pins.show(id);
  player.world = w.terrain;
  const pw = PATHWAY_OF[id];
  music.play(THEME_OF[id] || 'junction', richness(id));   // cross-fades over one bar (already playing on a bridge ride)
  if (mode !== 'title') music.state('explore');
  if (save.current()) save.markSeen('reached:' + id);   // never invent a crew at the title screen
  w.refresh();
  updateQuickbar();
  if (!quiet) hud.zone(w.title, id === 'junction' ? 'The Great Loop starts here' : pw && pw !== 'start' ? `${pathways[pw].subject} · ${save.pathwayProgress(pw).done} of 10 lit` : 'Truck Stop Training');
  const s = (spot && w.spots[spot]) || w.spawn;
  if (entry && save.settings().motion !== 'reduced') startRide(entry, 3, () => afterEnter(w, from, true));
  else { player.place(s.pos.clone(), s.yaw); player.grounded = true; player.placeCamera(0, true); setMode('world'); afterEnter(w, from, !spot); }
}
function afterEnter(w, from, face = false) {
  // arriving (not warping to a named spot): turn to look at the goal, so the next ring is in view (QA #10)
  const g = face && w.guideTarget ? w.guideTarget() : null;
  if (g) {
    const y0 = player.yaw, dx = g.x - player.pos.x, dz = g.z - player.pos.z;
    let y1 = Math.atan2(-dx, -dz); while (y1 - y0 > Math.PI) y1 -= Math.PI * 2; while (y1 - y0 < -Math.PI) y1 += Math.PI * 2;
    let last = y0, off = false;   // any other turn (a key, a warp, a test placing you) cancels the glide
    if (save.settings().motion === 'reduced') player.yaw = y1;
    else timeline.tween(0.9, (k) => { if (off || player.yaw !== last) { off = true; return; } player.yaw = last = y0 + (y1 - y0) * k; }, { ease: 'inOut' });
  }
  if (w.onEnter) w.onEnter(from);
}

function setMode(m) { mode = m; document.body.dataset.mode = m; }
let goalCache = { at: -1, text: null };
function goalText() {   // re-asked twice a second, not every frame
  if (timeline.t - goalCache.at > 0.5) goalCache = { at: timeline.t, text: current && current.goal ? current.goal() : null };
  return goalCache.text;
}

// ------------------------------------------------------------------------------------------------ travel
function startRide(curve, dur, onEnd) {
  setMode('ride'); player.enabled = false; hud.prompt(null);
  ride = { curve, t: 0, dur, onEnd, plank: -1 };
  camera.fov = 95; camera.updateProjectionMatrix();
}
const rv = new THREE.Vector3(), rl = new THREE.Vector3();
function updateRide(dt) {
  ride.t = Math.min(1, ride.t + dt / ride.dur);
  // the clip-cable bridge is a xylophone: each plank a scale degree, so crossing plays the scale up into the next
  // district's key (the new theme is already cross-fading in)
  const pl = Math.min(7, Math.floor(ride.t * 8.5));
  if (pl > ride.plank) { ride.plank = pl; sfx.play('bridgePlank', { i: pl }); }
  const e = 0.45 * ride.t * ride.t + 0.55 * ride.t;
  ride.curve.getPointAt(e, rv); rv.y += 0.9;
  ride.curve.getPointAt(Math.min(1, e + 0.05), rl); rl.y += 0.85;
  camera.position.copy(rv); camera.lookAt(rl);
  if (Q.tier !== 'low' && Math.random() < 0.5) fx.spawn(rv.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5), (Math.random() - 0.5) * 2)), { x: 0, y: 0.4, z: 0 }, [0xff6caf, 0x3fd0c9, 0xffbf00][Math.floor(Math.random() * 3)], 0.12, 0.6, 0, 0.95);
  if (ride.t >= 1) {
    const end = ride.curve.getPointAt(1), tan = ride.curve.getTangentAt(1);
    const r = ride; ride = null;
    player.place(end.setY(Math.max(0, end.y)), Math.atan2(-tan.x, -tan.z)); player.grounded = true;
    player.vel.set(tan.x * 4, 0, tan.z * 4);
    handCamera();
    setMode('world'); hud.flash('#ffffff', 0.3); bump(0.2); sfx.play('place');
    if (r.onEnd) r.onEnd();
  }
}

async function travel(to, from) {
  if (mode === 'ride' || (mode !== 'world' && mode !== 'cine')) return;
  sfx.play('ride'); hud.caption('[whoosh: riding the current]');
  music.play(THEME_OF[to], richness(to));   // the next place's theme starts cross-fading as you step on the bridge
  hud.flash(to === 'junction' ? '#c442dc' : '#ffbf00', 0.7);
  const w = await getWorld(to);
  await setWorld(to, { entry: w.entries[from] || w.entries.default || null, from });
}

function dive(washerObj) {
  if (mode !== 'world') return;
  setMode('cine'); player.enabled = false; hud.prompt(null);
  const focus = current.washerFocus || washerObj.getWorldPosition(new THREE.Vector3());
  const from = camera.position.clone(), q0 = camera.quaternion.clone(), fov0 = camera.fov;
  const look = new THREE.Matrix4().lookAt(focus.clone().add(new THREE.Vector3(0, 0, 0.8)), focus, new THREE.Vector3(0, 1, 0));
  const q1 = new THREE.Quaternion().setFromRotationMatrix(look);
  sfx.play('splash'); sfx.play('whooshDown', { dur: 0.9 }); hud.caption('[splash! into the washer]');
  timeline.tween(1.1, (k) => {
    camera.position.lerpVectors(from, focus.clone().add(new THREE.Vector3(0, 0, 0.2)), k); camera.quaternion.slerpQuaternions(q0, q1, Math.min(1, k * 1.6));
    camera.fov = fov0 + k * (112 - fov0); camera.updateProjectionMatrix();
  }, { ease: 'in', done: () => { setMode('world'); travel('junction', 'slide'); } });
}

function warp(id, spot) {
  if (!DEFS[id] || (!reached(id))) { hud.toast('You have not been there yet.'); return Promise.resolve(false); }
  if (lesson || activity || overlay.isOpen || mode === 'ride' || mode === 'cine') return Promise.resolve(false);
  hud.flash('#ffffff', 0.4);
  return setWorld(id, { spot }).then(() => true);
}

// ------------------------------------------------------------------------------------------------ cutscenes
async function runCutscene(steps, cast) {
  const prev = mode; setMode('cine'); player.enabled = false;
  try { await cutsceneRunner.run(steps, { cast }); } finally {
    // hand the camera back to the player smoothly
    setMode(prev === 'cine' ? 'world' : prev); handCamera();
  }
}

// ------------------------------------------------------------------------------------------------ activities
function stubActivity(id, title) {
  return {
    title: title || 'Coming soon',
    start(a) {
      a.instruct(`"${id}" is still being built. Press SPACE to practice and mark it done.`, ['space']);
      let n = 0;
      const off = a.keys.on((name, type) => { if (type === 'down' && (name === 'space' || name === 'click')) { n++; a.sfx.good(); a.progress(n, 3); if (n === 3) a.complete({ stars: 1 }); } });
      return { stop: off, async bot() { for (let i = 0; i < 3; i++) { await a.press('space'); await a.timeline.wait(0.1); } } };
    },
  };
}

// Hint ladders from quest JSON mix spoken rungs with stage directions "(Static points at …)". The stage
// direction becomes a caption; the spoken rungs become Static's toasts.
function hintLadder(list) {
  const out = [];
  for (const h of Array.isArray(list) ? list : []) {   // per-mode ladders ({ place: [...] }) are set by the activity
    const s = String(h || '').trim(); if (!s) continue;
    if (/^\(.*\)$/.test(s)) { if (out.length === 0) out.stage = s.slice(1, -1); continue; }
    out.push(s);
  }
  return out;
}

/** Everyone who can speak in this world: Memo, the guide, every NPC (by `who`). */
function worldCast(w) {
  const c = {};
  if (w) { for (const n of w.npcs || []) c[n.who] = n.char; if (w.memo) c.memo = w.memo; if (w.guide) c[w.guide.who] = w.guide.char; }
  return c;
}

function runActivity(id, { quest = null, anchor, facing = 0, config = {}, title = '', station = null }) {
  const def = getActivity(id) || stubActivity(id, title);
  const world = current;
  // Lines in quest.scene.lines with `when` are spoken during PLAY, when the activity cues that moment.
  const cueLines = {};
  for (const l of (quest && quest.scene && quest.scene.lines) || []) if (l && l.when) (cueLines[l.when] = cueLines[l.when] || []).push(l);
  // Sound: the pathway's focus bed (game0 = toy-first free play), the "Plug In" stinger as it starts, "Circuit Closed"
  // when a level is cleared (the activity's sfx.win(), or its state's level going up) and when it is complete.
  let stingAt = -9, lastLevel = null, pollAt = 0;
  const levelClear = () => { if (timeline.now() - stingAt < 1.5) return; stingAt = timeline.now(); sfx.stinger('levelClear', { bloom: true }); bump(0.2); };
  const asfx = Object.create(sfx);
  asfx.win = () => levelClear();
  music.focus(quest ? quest.id.split('-')[0] : lessonPathway()); music.state('game0');
  sfx.stinger('lessonStart');
  const pollLevel = (dt, t) => {   // a few times a second: has the activity moved on a level?
    if (t < pollAt || !activity || !activity.inst) return; pollAt = t + 0.25;
    let st = null; try { st = activity.inst.state; } catch { st = null; }
    const lv = st ? (Number.isFinite(st.level) ? st.level : Number.isFinite(st.stage) ? st.stage + 1 : 1) : null;   // no levels: one level
    if (lv == null) return;
    if (lastLevel != null && lv > lastLevel && lastLevel >= 1) levelClear();
    if (lv !== lastLevel) { lastLevel = lv; music.state(`game${Math.max(0, Math.min(4, lv))}`); }
  };
  return new Promise((resolve) => {
    const set = new THREE.Group(); set.position.copy(anchor); set.rotation.y = facing; world.scene.add(set);
    const handlers = new Set(), updaters = [pollLevel];
    // The close-up lens: the truck, side-quest and Story Harbor sets were framed for a wide lens, not the follow
    // camera's 30° (QA3 P1-3 / P1-7: a headless Memo, a wall of hill). handCamera() eases it back afterwards.
    const lens = (station && station.lessonFov) || def.fov || null;
    if (lens) { camera.fov = lens; camera.updateProjectionMatrix(); }
    let hints = hintLadder(config && config.hints).length ? hintLadder(config.hints) : (def.hints || ['Take your time. Try each key and watch what happens.']), hintI = 0, finished = false;
    const finish = (result) => {
      if (finished) return; finished = true;
      if (result) levelClear();
      timeline.after(result ? 1.2 : 0, () => {
        try { inst.stop && inst.stop(); } catch (e) { console.error(e); }
        set.traverse((o) => o.userData.dispose && o.userData.dispose());
        set.removeFromParent();
        actPanel.hidden = true; activity = null;
        handCamera();
        resolve(result);
      });
    };
    const a = {
      id, quest, config: config || {}, world, station, scene: world.scene, set, anchor, facing, player, camera, timeline, sfx: asfx, fx, save, hud,
      keys: { on(fn) { handlers.add(fn); return () => handlers.delete(fn); } },
      add(o) { set.add(o); return o; },
      onUpdate(fn) { updaters.push(fn); },
      say: (lines, cast = {}) => dialogue.play(lines, { cast: { ...worldCast(world), ...cast } }),
      /** cue('afterFirstKey') → plays the quest's scene lines marked with that `when` (once). Resolves when read. */
      cue(name, cast = {}) {
        const lines = cueLines[name]; if (!lines || !lines.length) return Promise.resolve(false);
        delete cueLines[name];
        return dialogue.play(lines, { cast: { ...worldCast(world), ...cast } }).then(() => true);
      },
      /** line(template, vars) → fills "{called}" style blanks in a feedback line from the quest config. */
      line(tpl, vars = {}) { return String(tpl || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : '')); },
      instruct(text, ks = []) {
        actPanel.hidden = false;
        actPanel.querySelector('.txt').textContent = text;
        actPanel.querySelector('.keys').innerHTML = ks.map((k) => `<span class="cap">${esc(KEY_LABELS[k] || k)}</span>`).join('');
        if (save.settings().readAloud) sfx.say(text);
      },
      progress(n, total) { actPanel.querySelector('.dots').innerHTML = Array.from({ length: total }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join(''); },
      caption: (t, ms) => hud.caption(t, ms), toast: (t, ms) => hud.toast(t, ms), clearToast: () => hud.clearToast(),
      hint(list) { if (!hintLadder(config && config.hints).length) { hints = hintLadder(list); if (!hints.length) hints = ['Take your time. Read it once more.']; hintI = 0; } },   // per-step ladders; '(…)' rungs become captions
      frame(pos, look) {
        const p = set.localToWorld(new THREE.Vector3(...pos)), l = set.localToWorld(new THREE.Vector3(...look));
        return cutsceneRunner.shot({ pos: p.toArray(), look: l.toArray(), fov: lens }, save.settings().motion === 'reduced' ? 0 : 0.8);
      },
      choose: (title, options) => hud.card({ title, buttons: options }),
      pickChoice: (v) => hud.cardPick(v),
      spawnCast(who, pos) { const c = makeCast(who); c.position.set(...pos); set.add(c); updaters.push((dt, t) => c.userData.update(dt, t, camera.position)); return c; },
      press: (name, ms = 80) => keys.press(name, ms),
      until: (fn, sec = 10) => new Promise((res) => { const t0 = timeline.now(); const check = () => { if (fn() || timeline.now() - t0 > sec) res(); else timeline.after(0.05, check); }; check(); }),
      dialogueActive: () => dialogue.active,
      get timeScale() { return a11y.timeScale; },
      cardOpen: () => hud.cardOpen,
      advanceDialogue: async () => { await timeline.wait(0.25); if (dialogue.active) dialogue.finish(); },
      complete({ stars = 1 } = {}) { finish({ stars }); },
    };
    hud.clearToast(); if (dialogue.active) dialogue.finish();   // PLAY starts on a clean screen
    activity = { id, def, a, handlers, updaters, get hints() { return hints; }, nextHint() { if (hintI === 0 && hints.stage) hud.caption(`[${hints.stage}]`, 3500); const h = hints[Math.min(hintI, hints.length - 1)]; hintI++; return h; }, cancel: () => finish(null), inst: null };
    actPanel.querySelector('.dots').innerHTML = '';
    const inst = def.start(a) || {};
    activity.inst = inst;
  });
}

// ------------------------------------------------------------------------------------------------ lessons
const BUILTIN_SCENE = {
  'start-01': ['Every key on a Makey Makey is a door. Let us open the first one.'],
  'start-02': ['Electricity likes to go in a loop. Out, through you, and back home.'],
  'start-03': ['Lots of things can be a key. Some are great, some are so-so, some say no.'],
  'start-04': ['Four arrows, four pads. Each pad needs its own little island.'],
  'start-05': ['Psst. Flip your board over. There are secret keys on the back.'],
  'start-06': ['One last secret. Every inventor knows the knock.'],
};
const BUILTIN_REMIX = {
  'start-01': 'Touch the pads with a friend: you hold EARTH, they touch a key while holding your hand. Does it still work?',
  'start-02': 'Make the loop longer: hold hands with two friends. Does the bell still ring?',
  'start-03': 'Find one more thing in the room. Predict first, then test it.',
  'start-04': 'Swap your pads for fruit or dough. Which works best?',
  'start-05': 'Make your own secret menu with W A S D. What would you serve?',
  'start-06': 'Invent your own knock. Teach it to a friend.',
};

function placeholderCard(id, q, beat) {
  const title = QX.title(id) || id;
  if (beat === 'build') {
    const steps = q && q.build && q.build.steps ? q.build.steps.map((s) => `<li>${esc(s.text)}</li>`).join('') : '<li>Plug your Makey Makey into the computer.</li><li>Clip one alligator clip to EARTH. Hold its metal end.</li><li>Clip another to the key you need. Touch it!</li><li>No kit today? Use the keyboard. That works too.</li>';
    return { heading: `${esc(title)} · BUILD`, body: `<p class="kicker">Build it for real</p><ol class="steps">${steps}</ol><p class="fine">The full build cards are on their way.</p>`, doneLabel: 'I built it ✓' };
  }
  if (beat === 'reflect') {
    const prompt = q && q.reflect && q.reflect.journal ? q.reflect.journal.prompt : 'What did you learn about loops today? Tell a friend, or write it on paper.';
    return { heading: `${esc(title)} · REFLECT`, body: `<p class="kicker">Think about it</p><p class="big">${esc(prompt)}</p><p class="fine">Say it out loud, or write it on paper. Then press the button.</p>`, doneLabel: 'I reflected ✓' };
  }
  return { heading: esc(title), body: `<p>${esc(q && q.tagline || 'This lesson is on its way.')}</p><p class="fine">The Quest Runner page will open here.</p>`, doneLabel: 'Mark it done ✓' };
}

async function runLesson(id, station) {
  if (lesson || mode !== 'world') return;
  const st = QX.state(id);
  if (st === 'missing') { hud.toast('Coming soon: this lesson is still being built.'); return; }
  if (st === 'locked') {
    if (timeline.now() - lockToastAt > 2) { lockToastAt = timeline.now(); const [pw, n] = id.split('-'); hud.toast(pw === 'start' ? `Do lesson ${parseInt(n, 10) - 1} first.` : parseInt(n, 10) === 1 ? 'Finish Truck Stop Training first.' : `Finish lesson ${parseInt(n, 10) - 1} first.`); sfx.play('bump'); }
    return;
  }
  const q = await QX.load(id);
  const where = QX.where(id) || 'portal';
  lesson = { id, beat: null, where, wasDone: save.isDone(id) };
  setMode('lesson'); player.enabled = false; hud.prompt(null);
  if (where !== 'portal') { sfx.play('press', { key: 'space' }); music.focus(lessonPathway()); music.state('reading'); }   // stepping onto the pad is a press
  try {
    if (where === 'portal') await portalLesson(id, q, station);
    else {
      // the lesson's set needs the stage: hide the floor pads (and their floating keycaps/titles) meanwhile
      for (const s of current.stations) s.group.visible = false;
      await worldLesson(id, q, station);
    }
  } catch (e) { console.error(e); } finally {
    if (current) for (const s of current.stations) s.group.visible = true;
    lesson = null; hud.stepper(null); actPanel.hidden = true;
    setMode('world'); handCamera(); placeMusic();
    if (current) current.refresh();
    updateQuickbar();
  }
}

async function portalLesson(id, q, station) {
  const title = QX.title(id) || id;
  if (station && station.center) await cutsceneRunner.shot({ pos: station.center.clone().add(new THREE.Vector3(Math.sin(station.group.rotation.y) * 4, 0, Math.cos(station.group.rotation.y) * 4)).toArray(), look: station.center.toArray() }, 0.6);
  sfx.play('portalEnter'); hud.caption('[whoosh: into the portal]');
  if (station) popObj(station.group, 1.15, 0.4);   // the ring stretches toward you as you go through
  const color = station ? '#' + new THREE.Color(station.accent).getHexString() : '#ffbf00';
  const r = await overlay.open({ id, title, color, placeholder: placeholderCard(id, q, null) });
  if (r.completed || save.isDone(id)) await finishQuest(id, r.stars || save.quest(id).stars, lesson.wasDone);
  if (station) { const back = new THREE.Vector3(Math.sin(station.group.rotation.y), 0, Math.cos(station.group.rotation.y)); player.place(station.pos.clone().addScaledVector(back, 3.5), station.group.rotation.y); player.grounded = true; }
}

async function worldLesson(id, q, station) {
  const title = QX.title(id) || id;
  const beats = () => save.quest(id).beats;
  const show = (b) => { lesson.beat = b; hud.stepper(title, beats(), b); };
  const anchor = (station && station.anchor) || player.pos.clone();
  const facing = station ? station.facing || 0 : player.yaw;
  // SCENE
  show('scene');
  const set = new THREE.Object3D(); set.position.copy(anchor); set.rotation.y = facing; set.updateMatrixWorld();
  // a station can bring the guide over to its set (guideSpot, set-local) and choose its own SCENE shot (sceneShot)
  if (station && station.guideSpot && current.guide) {
    const g = current.guide, p = set.localToWorld(new THREE.Vector3(...station.guideSpot));
    g.char.position.copy(p); g.pos.copy(p); if (g.wallAt) g.wallAt(p); g.char.rotation.y = facing; g.bubble.position.set(p.x, p.y + 2.2, p.z); g.baseY = p.y + 2.2;
  }
  const shot = (station && station.sceneShot) || { pos: [0, 2.3, 3.4], look: [0, 1.8, -1] };
  await cutsceneRunner.shot({ pos: set.localToWorld(new THREE.Vector3(...shot.pos)).toArray(), look: set.localToWorld(new THREE.Vector3(...shot.look)).toArray(), fov: shot.fov || (station && station.lessonFov) || null }, save.settings().motion === 'reduced' ? 0 : 0.8);
  const sceneLines = q && q.scene && q.scene.lines ? q.scene.lines.filter((l) => l && !l.when) : [];
  const lines = sceneLines.length ? sceneLines : (BUILTIN_SCENE[id] || ['Let us begin.']).map((text) => ({ who: 'memo', text }));
  if (!beats().scene) await dialogue.play(lines, { cast: worldCast(current) });   // seen once: straight on to BUILD
  else hud.toast('Welcome back! On to the next step.', 2000);
  save.setBeat(id, 'scene');
  // BUILD (a 2D card in the overlay: reading, real-world making)
  if (!beats().build) {
    show('build');
    const r = await overlay.open({ id, beat: 'build', title: `${title} · BUILD`, color: '#ffbf00', placeholder: placeholderCard(id, q, 'build') });
    if (r.completed || r.beats.includes('build')) save.setBeat(id, 'build');
    else {   // left BUILD before it was done: PLAY waits (QA #6); stepping on the pad again reopens BUILD
      hud.toast('BUILD is not finished yet. Step on the circle to keep going.', 3600);
      return;
    }
    // the pit stop is its own small card (a toast here would linger over PLAY). The Quest Runner's BUILD ends on its
    // own PIT STOP (switch jobs, save code) and says so with a 'build' beat: then this one would only repeat it
    // seconds later (playtest 12-19 #12). It stays for the placeholder BUILD card, which has no pit stop.
    if (!r.beats.includes('build')) await hud.card({ kicker: 'PIT STOP', title: 'Check your clips', body: '<p>One on EARTH, one on the key. Then switch jobs!</p>', buttons: [{ label: 'Ready ✓', value: 'ok' }] });
  }
  // PLAY (right here in 3D)
  show('play');
  const game = (q && q.play && q.play.game) || (TRUCK_LESSONS[id] && TRUCK_LESSONS[id].game) || id;
  const res = await runActivity(game, { quest: q, anchor, facing, config: q && q.play && q.play.config, title, station });
  if (!res) return;
  save.recordPlay(id, { stars: res.stars });
  if (id === 'start-06') { hud.toast('The washer is open! After this, dive in and ride the slide.', 3500); }
  // REMIX
  show('remix');
  const prompt = (q && q.remix && q.remix.prompts && q.remix.prompts[0]) || BUILTIN_REMIX[id] || 'Change one thing and try again.';
  const v = await hud.card({ kicker: 'REMIX', title: 'Make it yours', body: `<p>${esc(prompt)}</p>`, buttons: [{ label: 'I tried it ✓', value: 'yes' }, { label: 'Skip for now', value: 'skip' }] });
  if (v === 'yes') save.setBeat(id, 'remix');
  // REFLECT (a 2D card: writing / talking)
  show('reflect');
  const r2 = await overlay.open({ id, beat: 'reflect', title: `${title} · REFLECT`, color: '#ffbf00', placeholder: placeholderCard(id, q, 'reflect') });
  if (r2.completed || save.isDone(id)) await finishQuest(id, save.quest(id).stars || res.stars, lesson.wasDone);
}

// wasDone: whether the quest was done before this lesson opened (the Quest Runner in the overlay saves on its
// own, so by the time the overlay closes the save may already say "done").
async function finishQuest(id, stars, wasDone = save.isDone(id)) {
  save.completeQuest(id, { stars: stars || 1 });
  celebrate(id, !wasDone);
}

function celebrate(id, first) {
  const w = current;
  const st = w && w.stations.find((s) => s.questId === id);
  if (w && w.loop && w.stationOrder) { const i = w.stationOrder.indexOf(id); if (i >= 0) w.loop.lightUp(i, timeline); }
  if (w) w.refresh();
  if (st) { fx.burst(st.pos.clone().setY(1.5), { n: 40, speed: 7 }); popObj(st.group, 1.12, 0.45); }
  if (w) music.play(THEME_OF[w.id], richness(w.id));   // the district wakes up as its loop lights (before the bloom)
  // "Everything Is a Key": the lesson-finished stinger (the open motif, then the closed one), the music blooms after it
  const len = sfx.stinger('finish', { bloom: true }) || 3.8; hud.caption('[fanfare: a segment of the Great Loop lights up]', 3000);
  const cap = QX.keycap(id);
  if (first) {   // the keycap sticker stamps onto your crew chip; the next lesson unlocks with a clunk
    timeline.after(Math.min(2.4, len * 0.6), () => { hud.sticker(cap || '★'); sfx.play('star'); });
    if (w && w.stations.some((s) => s.isNext)) timeline.after(len + 0.2, () => { if (mode === 'world') { sfx.play('unlock'); hud.caption('[clunk… the next lesson opens]', 1800); } });
  }
  hud.toast(first ? `Segment lit! You earned the ${cap ? `“${cap}” ` : ''}keycap.` : 'Done again. Nice!', 3500);
  if (w && w.guide) w.guide.char.userData.gesture('cheer', 2);
  const pw = id.split('-')[0];
  updateQuickbar();
}

// ------------------------------------------------------------------------------------------------ NPCs & side quests
async function talkTo(rec) {
  if (rec.talk) { rec.talk(); return; }
  const sq = rec.sideQuest;
  const cast = { [rec.who]: rec.char };
  if (sq && !save.hasSeen('side:' + sq.id)) {
    await dialogue.play(sq.intro.map((text) => ({ who: rec.who, text })), { cast });
    const go = await hud.card({ kicker: 'SIDE QUEST', title: sq.title, body: '<p>A short, optional challenge. You can stop any time with G.</p>', buttons: [{ label: "Let's go!", value: 'go' }, { label: 'Not now', value: 'no' }] });
    if (go !== 'go') return;
    setMode('lesson'); player.enabled = false; hud.prompt(null);
    try {
      const dir = new THREE.Vector3().subVectors(player.pos, rec.pos).setY(0).normalize();
      const anchor = rec.pos.clone().addScaledVector(dir, 1.1);
      const res = await runActivity(sq.activity, { anchor, facing: Math.atan2(dir.x, dir.z), config: sq.config, title: sq.title });
      if (res) { sideDone({ id: sq.id, title: sq.title, at: rec.pos }); await dialogue.play((sq.done || ['Thanks!']).map((text) => ({ who: rec.who, text })), { cast }); }
    } finally { setMode('world'); handCamera(); current.refresh(); placeMusic(); }
    return;
  }
  if (rec.who === 'static') { sfx.play('staticZap'); popObj(rec.char, 1.25, 0.3); bump(0.12); }   // Static's fuzz puffs up, crackling
  const lines = rec.bark && rec.bark.length ? rec.bark : ['Hi!'];
  const line = lines[rec.barkIndex++ % lines.length];
  dialogue.play([typeof line === 'string' ? { who: rec.who, text: line } : line], { cast });
}

function sideDone({ id, title, at }) {
  if (save.hasSeen('side:' + id)) return;
  save.markSeen('side:' + id);
  fx.burst((at ? at.clone() : player.pos.clone()).setY(1.8), { n: 60, colors: ['#a6ee70', '#ffbf00', '#ff6caf'] });
  sfx.stinger('starEarned'); hud.sticker('★'); timeline.after(0.3, () => sfx.play('star')); hud.caption('[sparkle! side quest complete]');
  hud.toast(`Side quest done: ${title}! A sticker for your passport.`, 3500);
  if (current) current.refresh();
}

function use(rec) {
  if (!rec) return false;
  if (rec.kind === 'npc') { talkTo(rec); return true; }
  sfx.play('press', { key: 'space' }); hud.pressCap();
  try { rec.onUse(ctx, rec); } catch (e) { console.error(e); }
  return true;
}

// ------------------------------------------------------------------------------------------------ settings & hint
function openMenu() {
  if (hud.settingsOpen) { hud.closeSettings(); return; }
  hud.openSettings({
    get: () => ({ ...save.settings(), latch: a11y.get('latch'), slower: a11y.get('slower'), easyInput: a11y.get('easyInput') }),
    note: Q.auto ? `Quality: ${Q.tier} (picked for this computer)` : `Quality: ${Q.tier}`,
    canLeave: !!activity,
    sound: sfx.engine ? { rows: SOUND_ROWS, get: () => sfx.engine.settings } : null,
    travel: lesson || activity ? [] : ORDER.filter((id) => reached(id) && (!current || id !== current.id)).map((id) => ({ id, short: DEFS[id].short })),
    set(k, v) {
      if (k === 'latch' || k === 'slower' || k === 'easyInput') { a11y.set(k, v); if (k === 'latch') hud.setLatch(v); return; }
      save.setSetting(k, v);
      if (k === 'motion') applyMotion();
      if (k === 'quality') { hud.toast('Reloading with the new quality…'); setTimeout(() => location.reload(), 400); }
    },
    act(a) {
      const s = save.settings();
      if (a === 'vol-' || a === 'vol+') { const v = Math.max(0, Math.min(1, Math.round((s.volume + (a === 'vol+' ? 0.1 : -0.1)) * 10) / 10)); save.setSetting('volume', v); sfx.setVolume(v); sfx.play('menuMove', { i: Math.round(v * 10) }); }
      else if (a && a.startsWith('snd:')) soundRow(a);
      else if (a === 'crew') { hud.closeSettings(); if (!lesson) showTitle(); }
      else if (a === 'board') { hud.closeSettings(); questBoard(); }   // an in-world card: the menu never leaves the game (QA3 P0-2)
      else if (a === 'leave') { hud.closeSettings(); if (activity) activity.cancel(); }
      else if (a === 'close') hud.closeSettings();
      else if (a && a.startsWith('go:')) { hud.closeSettings(); warp(a.slice(3)); }
      else if (a === 'mycode') { hud.closeSettings(); const c = save.current(); hud.codeCard(save.shortCode(), c ? `${c.avatar} ${c.name}` : ''); }
      else if (a === 'entercode') { hud.closeSettings(); enterCode().then((r) => { if (r) crewChanged(); }); }
    },
  });
}
/** A Sound row in the G menu: 'snd:music:+' / 'snd:sfx:-' / 'snd:quiet:flip'. Each row previews its own sound. */
function soundRow(a) {
  const eng = sfx.engine; if (!eng) return;
  const [, key, op] = a.split(':'), row = SOUND_ROWS.find((r) => r.key === key); if (!row) return;
  const cur = eng.settings[key];
  const v = op === 'flip' ? !cur : Math.max(0, Math.min(1, Math.round((cur + (op === '+' ? 0.1 : -0.1)) * 10) / 10));
  eng.set({ [key]: v });
  if (key !== 'muted' || !v) setTimeout(() => sfx.play(row.preview, { i: Math.round((+v || 0) * 10) }), 60);   // after the change, so you hear it
  hud.caption(`[${row.label}: ${typeof v === 'boolean' ? (v ? 'on' : 'off') : Math.round(v * 10) + ' of 10'}]`, 1400);
}
// The Quest Board (G menu) = the picker of playable lessons (docs/design/12 rule 6): four columns, one per set of
// lessons, in play order. A row you can play is a button: SPACE travels to that lesson's ring (the truck for Truck
// Stop Training). Focus starts on the next lesson, so SPACE alone goes to the right place. G closes. Keys only.
const WORLD_OF = { start: 'lot', math: 'anglepark', ela: 'storyharbor', sci: 'sparkworks' };
const BOARD_COLOR = { start: '#e8112d', math: '#ff6a13', ela: '#ffd21a', sci: '#00b85c' };
async function questBoard() {
  if (lesson || activity || overlay.isOpen) return;
  const here = current && Object.keys(WORLD_OF).find((pw) => WORLD_OF[pw] === current.id);
  const nexts = {};
  const cols = Object.keys(WORLD_OF).map((pw) => {
    const ids = (QX.index.pathways[pw] && QX.index.pathways[pw].length) ? QX.index.pathways[pw] : pw === 'start' ? Object.keys(TRUCK_LESSONS) : [];
    const w = WORLD_OF[pw], canGo = reached(w);
    const rows = ids.map((id, i) => {
      const st = QX.state(id), n = parseInt(id.split('-')[1], 10) || i + 1;
      let mark = '🔒', cls = 'locked';
      if (st === 'done') { mark = '✓'; cls = 'done'; } else if (st === 'open' && canGo && !nexts[pw]) { mark = '▶'; cls = 'next'; nexts[pw] = id; } else if (st === 'open' && canGo) { mark = ''; cls = 'open'; } else if (st === 'missing') { mark = '…'; cls = 'missing'; }
      const words = `<b aria-hidden="true">${mark}</b><span>${i + 1}. ${esc(QX.title(id) || 'Coming soon')}</span>`;
      const label = `${QX.title(id) || 'Lesson ' + (i + 1)}: ${cls === 'done' ? 'done' : cls === 'next' ? 'next' : cls === 'open' ? 'open' : 'not yet'}`;
      return cls === 'locked' || cls === 'missing' ? `<li class="${cls}" aria-label="${esc(label)}">${words}</li>`
        : `<li><button class="qb-row ${cls}" data-nav data-id="${esc(id)}" data-value="go:${w}:${n}" aria-label="${esc(label)}">${words}</button></li>`;
    }).join('');
    const done = ids.filter((id) => QX.state(id) === 'done').length;
    return `<div class="qb-col" style="--c:${BOARD_COLOR[pw]}"><h3>${esc((pathways[pw] && pathways[pw].name) || pw)}<small>${done}/${ids.length}</small></h3><ol>${rows}</ol></div>`;
  });
  const first = (here && nexts[here]) || nexts.start || nexts.math || nexts.ela || nexts.sci || null;
  const wait = hud.card({ title: 'Quest board', cls: 'board', buttons: [],
    body: `<i hidden data-value="ok"></i><div class="qb-cols">${cols.join('')}</div><p class="fine"><span class="cap">↑</span><span class="cap">↓</span><span class="cap">←</span><span class="cap">→</span> choose <i>·</i> <span class="cap">SPACE</span> go <i>·</i> <span class="cap">G</span> close</p>` });
  // the rows are the buttons: arrows move in screen directions across the four columns, SPACE goes, G closes
  const cardEl = $('#card'), sp = spatialNav(cardEl, { sound: hud.sound }), DIR = { w: 'up', a: 'left', s: 'down', d: 'right' };
  cardEl.onclick = (e) => { const b = e.target.closest('.qb-row'); if (b) { cardEl.onclick = null; hud.cardPick(b.dataset.value); } };
  hud.menu = { focus: sp.focus, get index() { return sp.index; }, key: (n) => { if (n === 'g') { cardEl.onclick = null; hud.cardPick('ok'); return true; } return sp.key(DIR[n] || n); } };
  const all = [...cardEl.querySelectorAll('[data-nav]')];
  sp.focus(Math.max(0, all.findIndex((b) => b.dataset.id === first)));
  const v = await wait;
  cardEl.onclick = null;
  if (v && v.startsWith('go:')) { const [, w, n] = v.split(':'); warp(w, w === 'lot' ? 'truck' : `s${n}`); }
}

function applyMotion() { const r = save.settings().motion === 'reduced'; player.reduceMotion = r; fx.reduced = r; document.body.classList.toggle('calm', r); }

function hint() {
  let h;
  if (activity) { h = activity.nextHint(); if (activity.inst && activity.inst.onHint) try { activity.inst.onHint(h); } catch (e) { console.error(e); } }
  else if (current && current.hint) h = current.hint();
  if (!h) return;
  sfx.play('hint');
  hud.toast(`⚡ Static: ${h}`, 4500); hud.caption('[bzzt: Static gives a hint]');
  if (save.settings().readAloud) sfx.say(h);
}

// ------------------------------------------------------------------------------------------------ input
function route(name, type) {
  if (overlay.isOpen) { if (type === 'down') overlay.key(name); return; }
  if (hud.padOpen) { if (type === 'down') hud.menu.key(name); return; }
  if (mode === 'title') { if (type === 'down' && titleNav) titleNav.key(name); return; }
  if (hud.menu) { if (type === 'down') hud.menu.key(name); return; }
  if (dialogue.active) { if (type === 'down' && (name === 'space' || name === 'click' || name === 'right')) dialogue.next(); return; }
  if (type === 'down' && name === 'g' && !(activity && activity.def.wantsFG)) { openMenu(); return; }
  if (type === 'down' && name === 'f' && !(activity && activity.def.wantsFG)) { hint(); return; }
  if (activity) {
    // Tap to latch: a key the activity is HOLDING right now (inst.holds()) toggles; its physical 'up' is ignored
    const holds = a11y.get('latch') && activity.inst && activity.inst.holds ? activity.inst.holds() : [];
    if (holds.includes(name)) {
      if (type === 'up') return;
      const L = activity.latched || (activity.latched = new Set());
      if (L.has(name)) { L.delete(name); type = 'up'; hud.caption(`[${KEY_LABELS[name] || name} let go]`, 1000); } else { L.add(name); hud.caption(`[${KEY_LABELS[name] || name} held: tap again to let go]`, 1800); }
    }
    for (const fn of [...activity.handlers]) { try { fn(name, type); } catch (e) { console.error(e); } }
    return;
  }
  if (type !== 'down') return;
  if (mode === 'ride' && (name === 'space' || name === 'click') && ride) { ride.t = Math.max(ride.t, 0.93); return; }
  if (mode !== 'world' || cutsceneRunner.running) return;
  player.tap(name);   // Tap to latch / Easier input walking (only acts on direction keys)
  secretTune(name);
  if (name === 'space' || name === 'click') {
    if (use(focus)) return;
    if (name === 'space') player.jump();
  }
}
keys.any(route);
// The secret (docs §1): the closed motif on the pads, ← ↑ → ↑ CLICK (mi sol la sol do′), anywhere in the world,
// makes Static giggle.
const SECRET = ['left', 'up', 'right', 'up', 'click'];
let secretAt = 0, secretT = -9;
function secretTune(name) {
  const now = timeline.now();
  if (now - secretT > 1.6) secretAt = 0;
  secretT = now;
  secretAt = name === SECRET[secretAt] ? secretAt + 1 : name === SECRET[0] ? 1 : 0;
  if (secretAt === SECRET.length) { secretAt = 0; sfx.play('staticGiggle'); hud.caption('[hee-hee: Static heard your secret tune]', 2200); }
}
player.on('click', (e) => {
  // A short press on the 3D view = the CLICK key. If the press landed on a touchable, use that one.
  if (mode === 'world' && !hud.menu && !dialogue.active && !activity) {
    const picked = pick(e);
    if (picked) { use(picked); return; }
  }
  route('click', 'down'); route('click', 'up');
});
addEventListener('keydown', (e) => {
  const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  if (e.key === 'Escape') { if (overlay.isOpen) overlay.close('esc'); else if (hud.padOpen) hud.closePad(); else if (hud.settingsOpen) hud.closeSettings(); else if (hud.cardOpen) hud.cardPick(); }
  // number keys are a keyboard shortcut only (the G menu offers the same travel with Makey keys)
  if (/^Digit[1-5]$/.test(e.code) && mode === 'world' && !activity && !lesson && !hud.menu && !dialogue.active && !overlay.isOpen && !cutsceneRunner.running) warp(ORDER[Number(e.code.slice(5)) - 1]);
});
addEventListener('pointerdown', () => sfx.unlock && sfx.unlock(), { once: true });
addEventListener('touchstart', () => { if (!document.body.classList.contains('touch')) { document.body.classList.add('touch'); keys.touchButtons($('#touch'), ['up', 'down', 'left', 'right', 'space', 'f', 'g']); } }, { passive: true });

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(e) {
  if (!current) return null;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera); ray.far = 90;
  const recs = [...current.touchables.filter((t) => t.enabled()), ...current.npcs];
  const objs = recs.flatMap((r) => [r.cap || r.bubble, r.obj || r.char].filter(Boolean));
  const hit = ray.intersectObjects(objs, true)[0];
  if (!hit) return null;
  return recs.find((r) => { let o = hit.object; while (o) { if (o === r.cap || o === r.obj || o === r.char || o === r.bubble) return true; o = o.parent; } return false; }) || null;
}

// ------------------------------------------------------------------------------------------------ title + crew
let titleNav = null;
const titleEl = $('#title');
function showTitle() {
  setMode('title'); player.enabled = false; hud.prompt(null); hud.stepper(null);
  placeMusic();
  titleEl.hidden = false; document.body.classList.add('at-title');
  renderTitleMenu();
}
function renderTitleMenu(view = 'main') {
  const box = $('#titleMenu');
  const cur = save.current(), all = save.profiles();
  let html = '';
  if (view === 'main') {
    // "Continue as …" only for a crew a child actually picked (or that has progress), never for one made by chance
    const picked = cur && (save.hasSeen('crew:picked') || save.progress().all.done > 0);
    if (picked) html += `<button class="btn big" data-nav data-a="go"><span class="cap">SPACE</span>▶ Continue as ${esc(cur.avatar)} ${esc(cur.name)}</button>`;
    else html += `<button class="btn big" data-nav data-a="${cur ? 'mine' : 'new'}"><span class="cap">SPACE</span>▶ Start</button>`;
    if (all.length > 1) html += `<button class="btn" data-nav data-a="pick"><span class="cap">SPACE</span>Switch crew</button>`;
    if (picked) html += `<button class="btn" data-nav data-a="new"><span class="cap">SPACE</span>✚ New crew</button>`;
    html += `<button class="btn" data-nav data-a="code"><span class="cap">SPACE</span>I have a code</button>`;
  } else if (view === 'pick') {
    html += all.map((p) => `<button class="btn" data-nav data-a="use" data-id="${esc(p.id)}"><span class="cap">SPACE</span>${esc(p.avatar)} ${esc(p.name)}</button>`).join('');
    html += `<button class="btn" data-nav data-a="main"><span class="cap">SPACE</span>⟵ Back</button>`;
  } else if (view === 'new') {
    html += `<div class="face-big" aria-hidden="true">${esc(cur.avatar)}</div><p class="you">You are <b>${esc(cur.avatar)} ${esc(cur.name)}</b></p><button class="btn big" data-nav data-a="go"><span class="cap">SPACE</span>▶ Start!</button><div class="crew-alt"><button class="btn" data-nav data-a="reroll"><span class="cap">SPACE</span>Different name</button><button class="btn" data-nav data-a="face"><span class="cap">SPACE</span>Different face</button></div>`;
  }
  titleEl.dataset.view = view;   // the crew step drops the subtitle and shrinks the logo so it fits 1280×720 (QA3 P1-2)
  box.innerHTML = html;
  box.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (e.detail) sfx.play('menuSelect');   // a real mouse click (the keys already played it through the menu)
    const a = b.dataset.a;
    if (a === 'go') enterGame();
    else if (a === 'pick') renderTitleMenu('pick');
    else if (a === 'main') renderTitleMenu('main');
    else if (a === 'use') { save.use(b.dataset.id); renderTitleMenu('main'); }
    else if (a === 'new') { save.create(); renderTitleMenu('new'); }
    else if (a === 'mine') renderTitleMenu('new');
    else if (a === 'code') { enterCode().then((r) => { if (r) { hud.toast(`Welcome back, ${r.name}!`, 3000); save.markSeen('crew:picked'); renderTitleMenu('main'); } else titleNav.focus(0); }); return; }
    else if (a === 'reroll') { save.rerollName(); renderTitleMenu('new'); titleNav.focus(1); const y = box.querySelector('.you'); if (y) y.classList.add('swap'); return; }
    else if (a === 'face') { const i = AVATARS.indexOf(save.current().avatar); save.setAvatar(AVATARS[(i + 1) % AVATARS.length]); renderTitleMenu('new'); titleNav.focus(2); const f = box.querySelector('.face-big'); if (f) f.classList.add('swap'); sfx.play('pop'); return; }
    titleNav.focus(0);
  };
  titleNav = navMenu(box, { sound: hud.sound, onBack: () => { if (view !== 'main') { sfx.play('menuBack'); renderTitleMenu('main'); } } });   // G = back
  titleNav.focus(0);
}
/** The save-code keypad (keys only). → the import result, or null. */
function enterCode() {
  return hud.codePad({ alphabet: SHORT_ALPHABET, length: SHORT_LENGTH, submit: (code) => {
    const r = save.importAnyCode(code);
    if (r && r.ok) { sfx.play('unlock'); hud.caption('[clunk… ta-da: your crew is back]'); } else sfx.miss();
    return r;
  } });
}
async function enterGame(where) {
  if (!save.current()) save.create();
  save.markSeen('crew:picked');
  titleEl.hidden = true; document.body.classList.remove('at-title');
  music.ensure(); music.setVolume(save.settings().volume);
  applyMotion();
  const trained = save.pathwayProgress('start').done >= 6;
  await setWorld(where || (trained ? 'junction' : 'lot'));
  canvas.focus({ preventScroll: true });
}

// ------------------------------------------------------------------------------------------------ loop
const clock = new THREE.Clock();
let focus = null, titleT = 0, sparkAt = -9, sparkCombo = 0;
document.addEventListener('visibilitychange', () => { paused = document.hidden; if (!paused) clock.getDelta(); });

function tick(dt, draw = true) {
  timeline.update(dt);
  shared.uTime.value = timeline.t;
  shared.uBeat.value *= Math.pow(0.02, dt);
  if (!current) return;
  if (overlay.isOpen && overlayDrawn) return;        // the world is a still image behind the lesson
  const t = timeline.t;
  if (mode === 'title') {   // the whole island floating in the candy sky, drifting slowly
    titleT += dt * 0.06;
    if (camera.fov !== 32) { camera.fov = 32; camera.updateProjectionMatrix(); }
    camera.position.set(Math.sin(titleT) * 14, 44 + Math.sin(titleT * 0.7) * 2, 60 + Math.cos(titleT) * 4); camera.lookAt(Math.sin(titleT) * 3, 0, 5);
  } else if (mode === 'ride') updateRide(dt);
  else if (mode === 'world') {
    player.enabled = !dialogue.active && !hud.menu && !cutsceneRunner.running;
    if (!cutsceneRunner.running) player.update(dt);
  }
  if (fx.shakeAmt > 0.01 && mode === 'world') { camera.position.x += (Math.random() - 0.5) * fx.shakeAmt * 0.2; camera.position.y += (Math.random() - 0.5) * fx.shakeAmt * 0.2; }
  shared.uPlayer.value.copy(player.pos);
  player.avatar.visible = player.avatar.userData.shadow.visible = mode === 'world';
  current.kit.guideOn = mode === 'world' && !cutsceneRunner.running && !overlay.isOpen;
  const ev = current.tick(player, dt, t, camera);
  hud.goal(mode === 'world' && !dialogue.active ? goalText() : null);
  if (mode === 'world' && !cutsceneRunner.running && !dialogue.active && !hud.menu) {
    focus = ev.focus;
    if (focus) hud.prompt(focus.key || 'space', focus.kind === 'npc' ? `Talk to ${focus.char.userData.name ? focus.char.userData.name[0] + focus.char.userData.name.slice(1).toLowerCase() : 'them'}` : (focus.labelFn ? focus.labelFn() : focus.label)); else hud.prompt(null);
    const st = ev.stepOn || ev.walkIn;
    if (st && !lesson) { st.fired = true; runLesson(st.questId, st); }
  } else { focus = null; if (mode !== 'world') hud.prompt(null); }
  if (ev.spark) {
    fx.burst(ev.spark.pos, { n: 30, colors: ['#a6ee70', '#ffffff', '#ffbf00'], speed: 4, size: 0.12 });
    // sparks found close together climb the scale (a combo), and the toast hops
    sparkCombo = t - sparkAt < 4 ? Math.min(5, sparkCombo + 1) : 0; sparkAt = t;
    sfx.play('spark', { combo: sparkCombo }); hud.caption('[ting! a spark]', 1200);
    const s = current.sparks; hud.toast(`Spark! ${s.found} of ${s.total} here.`, 1600);
  }
  if (activity) for (const f of activity.updaters) { try { f(dt, t); } catch (e) { console.error(e); } }
  // While a guide talks, the keys go to the talk: the YOUR TURN card steps aside, like the goal line above, and comes
  // back with the activity's next prompt (playtest 12-19 #13: Memo said the next thing while the old prompt stayed).
  actPanel.classList.toggle('is-quiet', !!activity && dialogue.active);
  worldAmbience();
  fx.update(dt, camera);
  dialogue.update(camera);
  pins.update(camera, mode === 'world' && !overlay.isOpen);
  if (draw) render();
  if (overlay.isOpen) overlayDrawn = true;
}

function render() {
  renderer.info.reset();
  if (pipe) { lastStats = pipe.render(current.scene, camera, { tilt: mode !== 'title' }); return; }   // calls / triangles = the world pass; total = the whole frame
  if (lens && mode !== 'title') lens.render(current.scene, camera); else renderer.render(current.scene, camera);
  lastStats = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
}

function frame() {
  requestAnimationFrame(frame);
  if (paused || frozen) { clock.getDelta(); return; }
  tick(Math.min(clock.getDelta(), 0.05), true);
}

// ------------------------------------------------------------------------------------------------ boot
async function boot() {
  try { await Promise.all([...['Bungee', 'Bungee Shade', 'Fjalla One', 'Silkscreen'].map((f) => document.fonts.load(`400 32px "${f}"`)), document.fonts.load('500 32px "Lexend"'), document.fonts.load('700 32px "Lexend"'), document.fonts.load('800 32px "JetBrains Mono"')]); } catch { /* fonts are a nicety */ }
  try { QX.index = await loadIndex(); } catch { QX.index = { pathways: {}, quests: {} }; }
  if (UNLOCK && TEST) save.setUnlockAll(true);
  save.onChange((e) => { if (e && (e.type === 'complete' || e.source === 'remote') && current) { current.refresh(); updateQuickbar(); } });
  applyMotion(); hud.setLatch(a11y.get('latch'));
  await setWorld('lot', { quiet: true });
  $('#loading').hidden = true;
  frame();
  const warpTo = HASH.startsWith('warp=') ? HASH.slice(5).split(',') : null;
  if (warpTo && DEFS[warpTo[0]]) { titleEl.hidden = true; await enterGame(); if (warpTo[0] !== current.id || warpTo[1]) await setWorld(warpTo[0], { spot: warpTo[1] }); }   // #warp=lot,truck lands on the spot too
  
  else showTitle();   // #selftest starts here too: the selftest walks title → crew → the Lot itself
  history.replaceState(null, '', location.pathname + location.search);
  window.__ready = true;
  if (HASH === 'selftest') import('./selftest.js').then((m) => m.run(window.__world));
}

// ------------------------------------------------------------------------------------------------ test hooks
window.__world = {
  state: () => ({
    mode, world: current && current.id, pos: player.pos.toArray().map((v) => Math.round(v * 100) / 100), yaw: Math.round(player.yaw * 100) / 100,
    quality: Q.tier, focus: focus ? (focus.labelFn ? focus.labelFn() : focus.label || focus.who) : null,
    lesson: lesson ? { ...lesson } : null, activity: activity ? activity.id : null, overlay: overlay.isOpen, overlayCard: overlay.isOpen && !overlay.card.hidden,
    dialogue: dialogue.active, card: hud.cardOpen, menu: hud.settingsOpen, sparks: current && current.sparks ? current.sparks.found : 0,
    progress: save.progress(), reached: ORDER.filter(reached), riding: !!ride,
    cam: `${Math.round(camera.rotation.y * 1000) / 1000},${Math.round(camera.rotation.x * 1000) / 1000}`,   // yaw,pitch (fixed in the world)
  }),
  warp: (id, spot) => setWorld(id, { spot }),
  openQuest: (id) => { const st = current && current.stations.find((s) => s.questId === id); return runLesson(id, st || null); },
  completeQuest: (id, stars = 3) => finishQuest(id, stars),
  travel: (to, from) => travel(to, from),
  tick: (dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) tick(dt, i === n - 1); return timeline.t; },
  stats: () => ({ ...lastStats, post: pipe ? pipe.level : null, fps: pipe ? pipe.fps : null, world: current && current.id, tier: Q.tier, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }),
  press: (name, ms = 80) => keys.press(name, ms),
  freeze: (on = true) => { frozen = on; },
  get activity() { return activity; },
  /** Do the natural "next" thing for whatever is blocking: a dialogue line, a card, a lesson page. */
  advance() {
    if (overlay.isOpen) { if (!overlay.card.hidden) { overlay.markComplete(); overlay.close('done'); } else { overlay.markComplete(3); overlay.close('runner'); } return 'overlay'; }
    if (hud.cardOpen) { hud.cardPick(); return 'card'; }
    if (dialogue.active) { dialogue.shownAt = 0; dialogue.next(); return 'dialogue'; }
    return null;
  },
  /** Read (no argument) or tune the follow camera live: { fov, pitch, dist, ahead, lift, bounds }. */
  cam: (cfg) => { if (cfg) { follow.configure({ ...follow.cfg, ...cfg }); follow.snap(player); } return { ...follow.cfg }; },
  place: (x, y, z, yaw) => { player.place(new THREE.Vector3(x, y, z), yaw ?? player.yaw); player.grounded = true; },
  dive: () => dive(current.washer),
  loopState: (i) => (current && current.loop ? current.loop.state(i) : null),
  stations: () => (current ? current.stations.map((s) => ({ id: s.questId, kind: s.kind, state: s.state, next: !!s.isNext, pos: s.pos.toArray(), facing: s.group.rotation.y, anchor: s.anchor ? s.anchor.toArray() : null, setFacing: s.facing || 0 })) : []),
  npcs: () => (current ? current.npcs.map((n) => ({ who: n.who, pos: n.pos.toArray(), mark: n.mark || null })) : []),
  /** Sound: the shared engine's music theme / state, its settings, and the world's reading holds. */
  audio: () => { const e = sfx.engine; return e ? { theme: e.music.theme, state: e.music.state, requested: e.music.requested, settings: e.settings, holds: [...music.holds], unlocked: e.unlocked } : null; },
  get titleNav() { return titleNav; },
  scene: () => current && current.scene,
  world: () => current,   // the live world record (terrain, stations, spots, npcs): for reach probes
  camera,
  overlayFrame: () => (overlay.isOpen && !overlay.frame.hidden ? overlay.frame : null),
  showTitle, enterGame, save, QX,
};

boot().catch((e) => { console.error(e); $('#loading').textContent = 'Something went wrong while loading. Try reloading the page.'; });
