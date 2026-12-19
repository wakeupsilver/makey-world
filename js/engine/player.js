// The player's body: walking, skate-glide, jumping, trampolines, launch pads, ramps (physics forked from
// 1derworld, unchanged). Since the overworld restyle (docs/design/08-OVERWORLD-RESTYLE.md §7) the camera is a
// fixed-yaw follow camera (engine/followcam.js) and movement is SCREEN-RELATIVE:
//  - ↑/W walk up-screen (−Z), ↓/S down-screen, ←/A left (−X), →/D right. Nothing turns the camera.
//  - The avatar turns to face where it walks; `yaw` is that facing (−Z at 0), so station / spot code that
//    reads player.yaw or player.forward() keeps working.
//  - Input comes from shared/keys.js names, never raw key codes. Space is NOT read here: the game decides
//    whether Space means "use" or "jump" and calls player.jump().
//  - Easier controls (game/a11y.js): tap(name) is called on every direction key-down. With Tap to latch a tap
//    keeps walking that way until the same key is tapped again (another arrow changes direction); with Easier
//    input a short tap still walks a full stride. Both let go on place() and whenever the player is disabled.
//  - A short press on the canvas is a click (no drag-look any more).
import * as THREE from 'three';

const G = -24, STEP = 0.55;
// The body's half width against walls, NPC boxes and the water's edge: the keycap hero's skirt reaches ~0.95 m to
// each side (world/kip.js, S = 1.6), so the old 0.32 m let it sink into everything it touched. Terrain boxes grow by
// this as a square (the key is square too). kit.js sizes NPC boxes to the bare toy body because of it.
export const RADIUS = 0.95;
const DIRS = { up: [0, -1], w: [0, -1], down: [0, 1], s: [0, 1], left: [-1, 0], a: [-1, 0], right: [1, 0], d: [1, 0] };
const SAME = { w: 'up', s: 'down', a: 'left', d: 'right' };

export class Player {
  constructor(camera, dom, keys) {
    this.camera = camera; this.dom = dom; this.keys = keys;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.grounded = true; this.groundKind = 'floor'; this.groundVel = 0;
    this.enabled = false; this.world = null;
    this.stepAcc = 0; this.bob = 0; this.airTime = 0; this.airFrom = 'floor';
    this.baseFov = 27; this.handlers = {}; this.lastTrap = null;
    this.reduceMotion = false; this.touchMove = { x: 0, y: 0 }; this.wantJump = false;
    this.follow = null;          // engine/followcam.js
    this.avatar = null;          // the visible body (world/characters.js makeAvatar)
    this.assist = () => ({});    // () => { latch, easyInput, slower }
    this.latched = null; this.stride = null;

    // a press that moves less than 6 px is a click
    let down = null;
    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      down = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
    });
    dom.addEventListener('pointermove', (e) => { if (down && e.pointerId === down.id) down.moved = Math.max(down.moved, Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y)); });
    dom.addEventListener('pointerup', (e) => { if (!down) return; const click = down.moved <= 6; down = null; if (click) this.emit('click', e); });
    dom.addEventListener('pointercancel', () => { down = null; });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  on(ev, fn) { (this.handlers[ev] ||= []).push(fn); }
  emit(ev, ...a) { (this.handlers[ev] || []).forEach((f) => f(...a)); }

  place(p, yaw = this.yaw, pitch = 0) {
    this.pos.copy(p); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = pitch; this.grounded = false; this.airTime = 0;
    this.latched = null; this.stride = null;
    this.syncAvatar(0);
  }

  forward(out = new THREE.Vector3()) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }

  jump() { this.wantJump = true; }

  /** A direction key went down (main.js routes them here in the world). Drives Tap to latch / Easier input. */
  tap(name) {
    const d = DIRS[name]; if (!d || !this.enabled) return;
    const id = SAME[name] || name, a = this.assist() || {};
    if (a.latch) { this.latched = this.latched && this.latched.id === id ? null : { id, d }; return; }
    if (a.easyInput) this.stride = { id, d, t: 0.42 };
  }

  launchTo(target, T = 1.1) {
    const d = target.clone().sub(this.pos);
    this.vel.set(d.x / T, (d.y - 0.5 * G * T * T) / T, d.z / T);
    this.grounded = false; this.airFrom = 'launch'; this.airTime = 0;
  }

  update(dt) {
    const w = this.world;
    if (!w) return;
    const k = this.keys, on = this.enabled;
    const tm = this.touchMove;
    let mx = 0, mz = 0;
    if (on) {
      mx = (k.isDown('right') || k.isDown('d') ? 1 : 0) - (k.isDown('left') || k.isDown('a') ? 1 : 0) + tm.x;
      mz = (k.isDown('down') || k.isDown('s') ? 1 : 0) - (k.isDown('up') || k.isDown('w') ? 1 : 0) + tm.y;
      if (this.latched) { mx += this.latched.d[0]; mz += this.latched.d[1]; }
      if (this.stride) { if (!mx && !mz) { mx = this.stride.d[0]; mz = this.stride.d[1]; } this.stride.t -= dt; if (this.stride.t <= 0) this.stride = null; }
    } else { this.latched = null; this.stride = null; }
    const run = Math.hypot(tm.x, tm.y) > 0.9;
    const wish = new THREE.Vector3(mx, 0, mz);
    if (wish.lengthSq() > 1) wish.normalize();
    if (wish.lengthSq() > 0.01) {   // the avatar turns to face where it walks (quick, but never a snap)
      let y1 = Math.atan2(-wish.x, -wish.z), dy = y1 - this.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      this.yaw += dy * Math.min(1, dt * 14);
    }

    const skate = this.groundKind === 'skate';
    const top = (skate ? (run ? 13 : 10) : (run ? 9 : 6.5)) * ((this.assist() || {}).slower ? 0.7 : 1);   // Easier controls → Slower also walks slower (QA3 P2-17)
    const accel = this.grounded ? (skate ? 4 : 12) : 1.8;
    const hv = new THREE.Vector3(this.vel.x, 0, this.vel.z);
    if (wish.lengthSq() > 0 || !skate || !this.grounded) {
      const target = wish.multiplyScalar(top);
      if (!this.grounded && wish.lengthSq() === 0) target.copy(hv);
      hv.lerp(target, Math.min(1, accel * dt));
    } else hv.multiplyScalar(1 - Math.min(1, 0.35 * dt));
    if (skate && this.grounded) {
      const e = 0.3, h0 = w.sample(this.pos.x, this.pos.z, this.pos.y + 1).h;
      const gx = (w.sample(this.pos.x + e, this.pos.z, this.pos.y + 1).h - h0) / e;
      const gz = (w.sample(this.pos.x, this.pos.z + e, this.pos.y + 1).h - h0) / e;
      hv.x -= gx * 6 * dt; hv.z -= gz * 6 * dt;
    }
    this.vel.x = hv.x; this.vel.z = hv.z;

    if (this.wantJump && on && this.grounded) {
      this.vel.y = 8.2; this.grounded = false; this.airFrom = this.groundKind; this.airTime = 0;
      this.emit('jump');
    }
    this.wantJump = false;

    const y = this.pos.y;
    const nx = this.pos.x + this.vel.x * dt;
    if (!w.blocked(nx, this.pos.z, y, RADIUS)) this.pos.x = nx;
    else if (!this.slip(w, 'z', nx, y, this.vel.x, this.vel.z, dt)) { this.emit('bump', Math.abs(this.vel.x)); this.vel.x *= -0.2; }
    const nz = this.pos.z + this.vel.z * dt;
    if (!w.blocked(this.pos.x, nz, y, RADIUS)) this.pos.z = nz;
    else if (!this.slip(w, 'x', nz, y, this.vel.z, this.vel.x, dt)) { this.emit('bump', Math.abs(this.vel.z)); this.vel.z *= -0.2; }

    const g = w.ground(this.pos.x, this.pos.z, this.pos.y, RADIUS);   // the keycap stands on its rim too (ramps, steps, the bowl lip)
    if (this.grounded) {
      if (g.h >= this.pos.y - 0.35 && g.h <= this.pos.y + STEP) {
        this.groundVel = (g.h - this.pos.y) / Math.max(dt, 1e-4);
        this.pos.y = g.h; this.vel.y = 0;
        this.setGround(g);
        if (g.kind === 'launch') { this.launchTo(g.data.target, g.data.T || 1.1); this.emit('launch', g.data); }
        else if (g.kind === 'tramp') { this.vel.y = 10; this.grounded = false; this.airFrom = 'tramp'; this.airTime = 0; this.emit('bounce', g.data, 10); }
      } else {
        this.grounded = false; this.airFrom = this.groundKind; this.airTime = 0;
        this.vel.y = Math.max(0, Math.min(this.groundVel, 12));
      }
    }
    if (!this.grounded) {
      this.airTime += dt;
      this.vel.y += G * dt;
      this.pos.y += this.vel.y * dt;
      const c = w.ceiling(this.pos.x, this.pos.z, this.pos.y);
      if (this.pos.y + 1.8 > c && this.vel.y > 0) { this.pos.y = c - 1.8; this.vel.y = -2; this.emit('bonk'); }
      const g2 = w.ground(this.pos.x, this.pos.z, this.pos.y - this.vel.y * dt, RADIUS);
      if (this.pos.y <= g2.h && this.vel.y <= 0) {
        const impact = -this.vel.y;
        this.pos.y = g2.h;
        if (g2.kind === 'tramp') { this.vel.y = Math.min(20, Math.max(10, impact * 0.9 + 4)); this.emit('bounce', g2.data, this.vel.y); this.airFrom = 'tramp'; this.airTime = 0; }
        else if (g2.kind === 'launch') { this.launchTo(g2.data.target, g2.data.T || 1.1); this.emit('launch', g2.data); }
        else { this.grounded = true; this.vel.y = 0; this.groundVel = 0; this.emit('land', impact, g2.kind, this.airTime, this.airFrom); this.setGround(g2); }
      }
      if (this.pos.y < -18) this.emit('fellOut');
    }

    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && sp > 0.8) {
      this.stepAcc += sp * dt; this.bob += sp * dt * 2.2;
      if (this.stepAcc > (run ? 2.6 : 2.0) && !skate) { this.stepAcc = 0; this.emit('step', this.groundKind, sp); }
    }
    this.speed = sp;
    this.syncAvatar(dt);
    this.placeCamera(dt);
  }

  /**
   * Corner slip: walking (mostly) straight into a wall edge that an opening lies just beside — a doorway you are a
   * little off-centre of, a post — slides you sideways (`side` axis) toward the opening instead of stopping you.
   * The keycap is 1.8 m wide, so a 2 m door leaves little slack. Returns true if it slid (no bump).
   */
  slip(w, side, ahead, y, vAhead, vSide, dt) {
    if (Math.abs(vAhead) < 1 || Math.abs(vSide) > Math.abs(vAhead) * 0.5) return false;
    const cx = this.pos.x, cz = this.pos.z, at = (s) => (side === 'x' ? [cx + s, ahead] : [ahead, cz + s]);
    for (let d = 0.05; d <= 0.45; d += 0.05) for (const sg of [1, -1]) {
      const [ax, az] = at(sg * d); if (w.blocked(ax, az, y, RADIUS)) continue;
      const s = sg * Math.min(d, Math.abs(vAhead) * dt), [bx, bz] = side === 'x' ? [cx + s, cz] : [cx, cz + s];
      if (w.blocked(bx, bz, y, RADIUS)) continue;
      this.pos.x = bx; this.pos.z = bz; return true;
    }
    return false;
  }

  /** Move the visible body to the physics body (with a little toy hop while walking). */
  syncAvatar(dt) {
    const a = this.avatar; if (!a) return;
    const hop = !this.reduceMotion && this.grounded && (this.speed || 0) > 1 ? Math.abs(Math.sin(this.bob * 1.6)) * 0.16 : 0;
    a.position.set(this.pos.x, this.pos.y + hop, this.pos.z);
    a.rotation.y = this.yaw + Math.PI;   // the model faces +Z; yaw 0 faces −Z
    if (a.userData.shadow) { a.userData.shadow.position.set(this.pos.x, this.pos.y + 0.04, this.pos.z); }
    if (a.userData.update) a.userData.update(dt, this);
  }

  /** The follow camera after a move. snap = true jumps there (warps). */
  placeCamera(dt = 0, snap = false) {
    if (!this.follow) return;
    if (snap) this.follow.snap(this); else this.follow.update(dt, this);
  }

  setGround(g) {
    if (g.kind !== this.groundKind) this.emit('surface', g.kind, this.groundKind);
    this.groundKind = g.kind;
    if (g.kind === 'trap' && this.lastTrap !== g.data) { this.lastTrap = g.data; this.emit('trap', g.data); }
    if (g.kind !== 'trap') this.lastTrap = null;
    if (g.kind === 'trigger') this.emit('trigger', g.data);
  }
}

export const EYE = 1.65;
