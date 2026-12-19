// The world kit: every world module builds itself through this, so all worlds share one interaction
// language, one light budget and one per-frame routine. See docs/design/04-WORLD-API.md.
//
//   export default { id: 'anglepark', title: 'Angle Park', async build(ctx) {
//     const k = makeWorld(ctx, { id: 'anglepark', camera: { dist: 60, bounds: [...] } });
//     k.add(mesh); k.terrain.wall(...);
//     k.touchable(drum, { key: 'space', label: 'Play the drum', onUse: () => ctx.sfx.drum('kick') });
//     k.station('math-01', new THREE.Vector3(10, 0, 4));   // portal or pad, from the quest's play.where
//     k.npc({ who: 'tally', at, bark: ['…'] });
//     k.sparks([...]); k.loop(points, {...});
//     return k.finish({ spawn: { pos, yaw }, entries: { default: curve } });
//   } }
import * as THREE from 'three';
import { Terrain } from '../engine/terrain.js';
import { RADIUS } from '../engine/player.js';
import { Q } from '../engine/quality.js';
import { touchable, toyLessonPad, questPortal, npc, setStationState } from './grammar.js';
import { toon, inkMat, skyTexture } from '../engine/toybox.js';
import { CLIP, SKY } from '../engine/clip-palette.js';
import { dressScene, toyUniforms } from '../engine/gfx.js';
import { PIPE, followShadow, setBounce, setGlow } from '../engine/render-pipeline.js';
import { DISTRICTS } from '../engine/clip-palette.js';
import { buildSparks } from './sparks.js';
import { buildLoop } from './loop.js';
import { DISTRICT, HEX } from '../engine/palette.js';

// Every world is the toy-set overworld (docs/design/08-OVERWORLD-RESTYLE.md; the night look was retired in the
// polish pass): candy-sky background, white light that adds up to ~1 (hemi 1.85 + sun 1.55, so a lit face shows
// its hex), no fog, no sky dome, a soft shadow map on MEDIUM+, DOM pins for words, lime toy pads, a bouncing
// lime arrow as the guide. o.camera = follow-camera settings ({ fov, pitch, dist, ahead, bounds }; see
// engine/followcam.js), o.sky = the background gradient stops.
export function makeWorld(ctx, o) {
  const scene = new THREE.Scene();
  const terrain = new Terrain(o.terrain || {});
  scene.background = skyTexture(o.sky || SKY);
  // the light that comes back up off the board carries the board's own color (pink, peach, banana, mint)
  const bounce = o.hemiGround || (PIPE.on && DISTRICTS[o.id] ? '#' + new THREE.Color(DISTRICTS[o.id].ground).lerp(new THREE.Color(CLIP[DISTRICTS[o.id].clip].hi), 0.18).getHexString() : '#ffd8f0');
  scene.add(new THREE.HemisphereLight('#ffffff', bounce, 1.85));
  const sun = new THREE.DirectionalLight('#ffffff', 1.55); sun.position.set(-10, 20, 5); scene.add(sun, sun.target);
  if (Q.tier !== 'low') {
    sun.castShadow = true; sun.shadow.mapSize.set(Q.tier === 'high' ? 2048 : 1024, Q.tier === 'high' ? 2048 : 1024);
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.radius = 4;
    const c = sun.shadow.camera; c.left = -40; c.right = 40; c.top = 36; c.bottom = -36; c.near = 1; c.far = 110;   // covers the pulled-back follow view (~60 × 45 m)
  }
  dressScene(scene, sun);   // MEDIUM+: softer tinted sun shadow, a breath of distance haze (engine/gfx.js)
  const pins = ctx.pins.set(o.id);

  const k = {
    id: o.id, scene, terrain, ctx, pins, sun, bounce,
    touchables: [], stations: [], npcs: [], updaters: [], billboards: [], bobbers: [],
    sparkSet: null, loopObj: null, lights: 0,
    /** A DOM pin on `obj` (see engine/pins.js). */
    pin(obj, html, cls, opts) { return pins.add(obj, html, cls, opts); },
    add(...objs) { scene.add(...objs); return objs[0]; },
    onUpdate(fn) { this.updaters.push(fn); },
    /** Add a point light if the tier's budget allows. Important lights first. */
    light(color, intensity, range, pos, { decay = 1.4 } = {}) {
      if (this.lights >= Q.pointLights) return null;
      this.lights++;
      const l = new THREE.PointLight(color, intensity, range, decay); l.position.copy(pos); scene.add(l); return l;
    },
    touchable(obj, opts) {
      const rec = touchable(obj, opts);
      // the keycap is a DOM pill over the thing, shown when you are near; brighter when it is the one Space uses
      const a = new THREE.Object3D(); a.position.copy(rec.cap.position); rec.cap = a;
      rec.pin = pins.add(a, `<span class="cap">${opts.keyLabel || 'SPACE'}</span>`, 'pin-key focus', { when: () => rec.focused && rec.enabled() });
      scene.add(rec.cap); this.touchables.push(rec); this.bobbers.push(rec); return rec;
    },
    /**
     * A lesson station for questId at pos. Chooses portal or pad from the quest's play.where
     * (ctx.quests.where(id) → 'portal' | 'world' | null when the quest is not written yet).
     */
    station(questId, pos, opts = {}) {
      const pw = questId.split('-')[0];
      const d = DISTRICT[pw] || DISTRICT.start;
      const where = opts.where || ctx.quests.where(questId) || 'portal';
      const title = ctx.quests.title(questId) || 'Coming soon';
      const glyph = opts.glyph || ctx.quests.keycap(questId) || String(parseInt(questId.split('-')[1], 10));
      const base = { questId, glyph, title, accent: opts.accent || d.accent, accent2: d.accent2, facing: opts.facing || 0, radius: opts.radius };
      const rec = where === 'world' ? toyLessonPad(pos, base) : questPortal(pos, base);   // portals: the world reskins them (toy-kit.js toyPortals)
      if (rec.toy) {
        rec.pinDigit = pins.add(rec.cap, glyph, 'pin-digit', { text: true, when: () => !rec.occupied });   // hidden under your feet
        rec.pinTitle = pins.add(rec.title, title, 'pin-title', { text: true });
      }
      scene.add(rec.group); this.stations.push(rec); this.bobbers.push(rec);
      if (rec.kind === 'portal') { terrain.wall(pos.x - 0.2, pos.x + 0.2, pos.z - 0.2, pos.z + 0.2, 0.3); }
      return rec;
    },
    npc(opts) {
      const rec = npc(opts);
      // "!" / "…" are DOM bubbles; "…" only shows when you are near (less clutter)
      if (opts.scale) rec.char.scale.multiplyScalar(opts.scale);
      const a = new THREE.Object3D(); a.position.copy(rec.bubble.position); rec.bubble = a;
      const pin = pins.add(a, '…', 'pin-bubble', { text: true, when: () => (rec.mark === '!' && (!opts.bangWhen || opts.bangWhen())) || rec.near });   // opts.bangWhen: a side quest's "!" can wait (the Lot, during training)
      rec.setBubble = (m) => { rec.mark = m; pin.el.textContent = m || ''; pin.el.classList.toggle('bang', m === '!'); a.visible = !!m; };
      rec.setBubble(opts.sideQuest ? '!' : '…');
      scene.add(rec.char, rec.bubble); this.npcs.push(rec); this.bobbers.push(rec);
      // the collision box fits the toy body (docs/design/13 §12: the old 0.7 m box was narrower than the chunky cast);
      // the keycap hero's own width is its collision radius (engine/player.js RADIUS), so nothing is added here.
      // wallAt(p, solid = true): a character that changes place (the district guides) takes its box along (the old
      // box stayed behind at the guide's first spot, an invisible wall); solid = false drops it.
      const half = Math.max(0.35, (rec.char.userData.foot || 0.35) * rec.char.scale.x);
      const wall = terrain.wall(rec.pos.x - half, rec.pos.x + half, rec.pos.z - half, rec.pos.z + half, 2);
      // The box turns solid on the next frame you are clear of it (a guide that steps up beside you never traps you).
      rec.wall = wall;
      rec.wallAt = (p, solid = true) => {
        wall.active = false; rec.wallWant = solid; if (!p) return;
        wall.minX = p.x - half; wall.maxX = p.x + half; wall.minZ = p.z - half; wall.maxZ = p.z + half; wall.bottom = p.y; wall.top = p.y + 2;
      };
      return rec;
    },
    sparks(points) { this.sparkSet = buildSparks(o.id, points, ctx.save, { size: 0.4, color: CLIP.banana.base }); scene.add(this.sparkSet.mesh); return this.sparkSet; },
    loop(points, opts) { this.loopObj = buildLoop(points, opts); scene.add(this.loopObj.mesh); return this.loopObj; },

    finish(extra = {}) {
      k.guide = buildToyGuide(scene, terrain);
      scene.traverse((m) => { if (m.userData.billboard) k.billboards.push(m); });
      const world = {
        id: o.id, title: o.title || o.id, mood: o.mood || o.id, scene, terrain, kit: k, camera: o.camera || null, pins,
        touchables: k.touchables, stations: k.stations, npcs: k.npcs,
        get sparks() { return k.sparkSet; }, get loop() { return k.loopObj; },
        spawn: extra.spawn || { pos: new THREE.Vector3(0, 0, 0), yaw: 0 },
        spots: extra.spots || {}, entries: extra.entries || {},
        hint: extra.hint || (() => 'Follow the glowing path.'),
        zoneAt: extra.zoneAt || null,
        onEnter: extra.onEnter || null, onLeave: extra.onLeave || null,
        stationOrder: extra.stationOrder || null,   // quest ids in order, for the loop segments
        /** Where the guide beacon + arrows point: extra.guideTarget(), else the next lesson's station. */
        guideTarget: () => (extra.guideTarget ? extra.guideTarget() : (k.stations.find((s) => s.isNext) || {}).pos || null),
        /** The goal line under the crew chip (≤ 8 words). */
        goal: () => {
          if (extra.goal) { const g = extra.goal(); if (g !== undefined) return g; }
          const n = k.stations.find((s) => s.isNext);
          if (!n) return !k.stations.length ? null : ctx.save.pathwayProgress('start').done < 6 ? 'Finish Truck Stop Training first' : 'Look for sparks and things to touch';
          return n.kind === 'pad' ? `Step on lime circle ${parseInt(n.questId.split('-')[1], 10)}` : `Walk into lime ring ${parseInt(n.questId.split('-')[1], 10)}`;   // one phrase everywhere (QA3 P2-13)
        },
        refresh() { refreshStations(world, ctx); if (extra.onRefresh) extra.onRefresh(world); },
        tick: (player, dt, t, camera) => tickWorld(k, world, player, dt, t, camera),
        ...extra.more,
      };
      return world;
    },
  };
  return k;
}

function refreshStations(world, ctx) {
  for (const s of world.stations) setStationState(s, ctx.quests.state(s.questId));
  // "Only the next unlocked pad pulses": the first open station, in loop order when the world has one.
  const order = world.stationOrder ? world.stationOrder.map((id) => world.stations.find((s) => s.questId === id)).filter(Boolean) : world.stations;
  const next = order.find((s) => s.state === 'open') || world.stations.find((s) => s.state === 'open') || null;
  for (const s of world.stations) {
    s.isNext = s === next; if (!s.isNext) for (const m of [s.ring, s.disc, s.frame]) if (m) m.scale.setScalar(1);
    // pads: only the next lesson is labelled (less clutter)
    if (s.kind === 'pad') { s.title.userData.hidden = !s.isNext; s.title.visible = s.isNext; }
    // the next lesson's lime is a light (MEDIUM+: it blooms a little; engine/render-pipeline.js)
    if (s.toy && s.disc.isMesh) s.disc.material = toon(CLIP.lime.base, { glow: s.isNext });
    if (s.toyRoot && s.frame.isMesh) s.frame.material = toon('#ffffff', { vc: true, glow: s.isNext });
  }
  if (world.loop && world.stationOrder) {
    world.stationOrder.forEach((id, i) => {
      const st = ctx.quests.state(id);
      if (world.loop.state(i) === 2 && st === 'done') return;
      world.loop.setState(i, st === 'done' ? 2 : st === 'open' || st === 'next' ? 1 : 0);
    });
    // the last stretch (back to the gate) lights when the whole district is done
    const all = world.stationOrder.every((id) => ctx.quests.state(id) === 'done');
    if (world.loop.segments > world.stationOrder.length) world.loop.setState(world.loop.segments - 1, all ? 2 : 0);
  }
  for (const n of world.npcs) {
    const sq = n.sideQuest;
    n.setBubble(sq && !ctx.save.hasSeen('side:' + sq.id) ? '!' : '…');
  }
}

const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), SUN_OFF = new THREE.Vector3(-20, 40, 10);

/** The toy guide: a bouncing lime arrow (ink-outlined) over the goal + lime chevrons painted toward it. 3 draw calls. */
function buildToyGuide(scene, terrain) {
  const arrow = new THREE.Group();
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.7, 4).rotateX(Math.PI).rotateY(Math.PI / 4), toon(CLIP.lime.base, { glow: true }));
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.3), toon(CLIP.lime.base, { glow: true })); stem.position.y = 0.55;
  const ink = new THREE.Mesh(new THREE.ConeGeometry(0.54, 0.88, 4).rotateX(Math.PI).rotateY(Math.PI / 4), inkMat()); ink.position.y = 0.02;
  const inkStem = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.44), inkMat()); inkStem.position.y = 0.55;
  arrow.add(ink, inkStem, head, stem); arrow.visible = false;
  const chev = new THREE.Shape([[0, 0.42], [0.36, -0.05], [0.2, -0.2], [0, 0.08], [-0.2, -0.2], [-0.36, -0.05]].map(([x, y]) => new THREE.Vector2(x, y)));
  const arrowGeo = new THREE.ShapeGeometry(chev).rotateX(Math.PI / 2);
  const N = 12, arrows = new THREE.InstancedMesh(arrowGeo, new THREE.MeshBasicMaterial({ color: CLIP.lime.base, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false }), N);
  arrows.count = 0; arrows.frustumCulled = false; arrows.renderOrder = 3;
  scene.add(arrow, arrows);
  const d = new THREE.Object3D(), dir = new THREE.Vector3();
  return {
    update(goal, player, t, on) {
      if (!goal || !on) { arrow.visible = false; arrows.count = 0; return; }
      arrow.visible = true; arrow.position.set(goal.x, goal.y + 1.35 + Math.abs(Math.sin(t * 3.4)) * 0.35, goal.z); arrow.rotation.y = t * 1.2;
      dir.set(goal.x - player.pos.x, 0, goal.z - player.pos.z);
      const dist = dir.length();
      if (dist < 2.2) { arrows.count = 0; return; }
      dir.normalize();
      const yaw = Math.atan2(dir.x, dir.z), spacing = 1.4, phase = (t * 1.6) % spacing;
      let n = 0;
      for (let s = 1.6 + phase; s < Math.min(dist - 1.0, 18) && n < N; s += spacing) {
        const x = player.pos.x + dir.x * s, z = player.pos.z + dir.z * s;
        const g = terrain.sample(x, z, player.pos.y + 0.5);
        d.position.set(x, (g ? g.h : player.pos.y) + 0.2, z); d.rotation.set(0, yaw, 0);
        const fade = Math.min(1, (s - 1.6) / 1.2) * Math.min(1, (dist - 1.0 - s) / 1.5);
        d.scale.setScalar(0.5 + 0.5 * Math.max(0, fade)); d.updateMatrix(); arrows.setMatrixAt(n++, d.matrix);
      }
      arrows.count = n; arrows.instanceMatrix.needsUpdate = true;
    },
  };
}
function tickWorld(k, world, player, dt, t, camera) {
  for (const f of k.updaters) f(dt, t, camera, player);
  for (const n of k.npcs) if (n.wallWant) {   // a moved guide's box waits until the hero is clear of it
    const w = n.wall, p = player.pos, r = RADIUS + 0.05;
    if (p.x < w.minX - r || p.x > w.maxX + r || p.z < w.minZ - r || p.z > w.maxZ + r || p.y > w.top || p.y + 1.75 < w.bottom) { w.active = true; n.wallWant = false; }
  }
  toyUniforms.uToyTime.value = t;
  if (PIPE.on) { setBounce(k.bounce); setGlow(1.0 + Math.sin(t * 3.2) * 0.3); }   // the next lesson's lime breathes as light
  if (k.sun && k.sun.castShadow) {   // the shadow box follows you (the board is bigger than one shadow map)
    if (PIPE.on) followShadow(k.sun, player.pos.x, player.pos.z - 6, SUN_OFF);   // in whole shadow texels: the edge never crawls
    else { k.sun.target.position.set(Math.round(player.pos.x / 2) * 2, 0, Math.round(player.pos.z / 2) * 2 - 6); k.sun.position.copy(k.sun.target.position).add(SUN_OFF); }   // the view reaches further up-screen than down
  }
  for (const tr of k.touchables) tr.near = Math.hypot(tr.pos.x - player.pos.x, tr.pos.z - player.pos.z) < Math.max(tr.radius + 3, 7) && Math.abs(tr.pos.y - player.pos.y) < 4;
  for (const n of k.npcs) n.near = Math.hypot(n.pos.x - player.pos.x, n.pos.z - player.pos.z) < 8;
  // billboards turn to the camera around Y only (text stays upright)
  for (const b of k.billboards) { if (!b.visible) continue; b.getWorldPosition(tmp); b.rotation.y = Math.atan2(camera.position.x - tmp.x, camera.position.z - tmp.z) - (b.parent && b.parent.rotation ? b.parent.rotation.y : 0); }
  for (const r of k.bobbers) {
    const cap = r.cap || r.bubble;
    if (!cap) continue;
    let lift = 0;
    if (r.toy) {   // toy pads: the number is painted on the pad; it hides while you stand on it
      const dz = player.pos.z - r.pos.z;   // on it, or just in front of it (down-screen) where your body hides it
      r.occupied = Math.abs(player.pos.x - r.pos.x) < r.radius + 0.35 && dz > -r.radius - 0.2 && dz < 2.4 && Math.abs(player.pos.y - r.pos.y) < 1;
      cap.position.y = r.baseY; continue;
    }
    if (r.kind === 'pad') {   // up close a pad's keycap shrinks and floats up, so it never hides the pad itself
      const near = Math.max(0, Math.min(1, (4.5 - Math.hypot(player.pos.x - r.pos.x, player.pos.z - r.pos.z)) / 2.5));
      cap.scale.setScalar(1 - near * 0.5); lift = near * 0.9;
    }
    cap.position.y = r.baseY + lift + Math.sin(t * 2.2 + r.pos.x) * 0.08;
  }
  for (const n of k.npcs) if (n.char.userData.update) n.char.userData.update(dt, t, n.pos.distanceTo(player.pos) < 8 ? camera.position : null);
  for (const s of k.stations) if (s.isNext) {   // the next lesson breathes: a slow swell + a brighter keycap bob
    const p = 1 + Math.sin(t * 3.2) * (s.kind === 'pad' ? 0.07 : 0.035);
    if (s.kind === 'pad') { s.ring.scale.setScalar(p); s.disc.scale.setScalar(p); } else s.frame.scale.setScalar(p);
  }
  for (const s of k.stations) if (s.kind === 'portal' && s.disc.visible) { const u = s.disc.material.uniforms; u.uHover.value += ((s.pos.distanceTo(player.pos) < 6 ? 1 : 0) - u.uHover.value) * Math.min(1, dt * 3); s.frame.rotation.z = t * 0.2; }

  const ev = { focus: null, stepOn: null, walkIn: null, spark: null };
  // stations: step on a pad / walk into a portal. A station fires while you overlap it until the world has
  // ACTED on it (main.js sets s.fired); it re-arms when you leave. So entering at an angle, stopping half on the
  // ring, or arriving while someone is talking all still start the lesson.
  // A FINISHED pad or ring never starts on its own (QA3 P1-4: walking past one replayed its whole SCENE): standing
  // on it offers "SPACE: play again" instead.
  let padD = Infinity, replay = null, replayD = Infinity;
  for (const s of k.stations) {
    const dx = player.pos.x - s.pos.x, dz = player.pos.z - s.pos.z, d2 = dx * dx + dz * dz;
    const r = s.kind === 'pad' ? s.radius + 0.3 : 1.15;          // a pad counts as soon as your body overlaps it
    const inside = d2 < r * r && Math.abs(player.pos.y - s.pos.y) < 1.5;
    if (!inside) { s.fired = false; continue; }
    if (!s.group.visible) continue;
    if (s.state === 'done') { if (d2 < replayD) { replayD = d2; replay = s; } continue; }
    if (s.fired) continue;
    if (s.kind === 'pad') { if (d2 < padD) { padD = d2; ev.stepOn = s; } } else ev.walkIn = s;
  }
  // the guide: a beacon over the goal and lime arrows flowing from you toward it
  const goalPos = world.guideTarget ? world.guideTarget() : null;
  if (k.guide) k.guide.update(goalPos, player, t, k.guideOn !== false);
  if (k.sparkSet) ev.spark = k.sparkSet.update(t, player.pos);
  // focus: nearest usable thing in reach, a bit in front of you
  player.forward(fwd);
  let best = null, bestScore = Infinity;
  const consider = (rec, pos, radius) => {
    const dx = pos.x - player.pos.x, dz = pos.z - player.pos.z, d = Math.hypot(dx, dz);
    if (d > radius || Math.abs(pos.y - player.pos.y) > 3) return;
    const facing = d < 1.2 ? 1 : (dx * fwd.x + dz * fwd.z) / d;
    if (facing < -0.25) return;   // the avatar faces where it last walked: anything not behind it counts
    const score = d * (1.6 - facing);
    if (score < bestScore) { bestScore = score; best = rec; }
  };
  for (const tr of k.touchables) if (tr.enabled()) consider(tr, tr.pos, tr.radius);
  for (const n of k.npcs) consider(n, n.pos, n.radius);
  if (replay && !ev.stepOn && !ev.walkIn) {
    best = replay.replayRec || (replay.replayRec = { kind: 'replay', key: 'space', pos: replay.pos, radius: 0, station: replay, enabled: () => true,
      label: `Play “${replay.titleText || k.ctx.quests.title(replay.questId) || 'this lesson'}” again`, onUse: (c) => c.startLesson(replay.questId, replay) });
  }
  ev.focus = best;
  for (const tr of k.touchables) tr.focused = tr === best;
  return ev;
}

export { HEX };
