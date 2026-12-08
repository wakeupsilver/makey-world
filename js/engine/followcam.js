// The "2.75D" follow camera (docs/design/08-OVERWORLD-RESTYLE.md §7): a long lens high above and behind the
// player, yaw fixed (it always looks toward −Z, so ↑ is always up-screen), no steering. It follows with a
// critically damped lerp, looks a little ahead up-screen, and keeps its target inside the world's bounds so the
// view never centers on empty sky. Cut-scenes and lesson shots still place the camera themselves; when they
// hand it back, handoff() blends from wherever they left it.
import * as THREE from 'three';

// Pulled back from the study's 27° / 46° / 40 (polish pass, 2026-12-01): the real trays are 45–120 units across,
// so at 40 you mostly saw ground around the player. At 30° / 45° / 56 the view at 1366×768 is ~50 units wide ×
// ~45 deep (17 down-screen of the target, 29 up-screen): the Lot fits edge to edge with its rims and the sky, the
// districts show their rim and clouds whenever you are near an edge, and the avatar is still ~7% of the screen.
const DEF = { fov: 30, pitch: 45, dist: 56, ahead: 3, lift: 0.6, bounds: null, lookOut: null };
/** The 120-unit trays (Angle Park, Story Harbor, Spark Works): a bit further out, no look-ahead, and a look-out
 *  toward the nearest edge, so the rim and the candy sky show at the gate and along the sides. */
export const BIG_TRAY = { dist: 60, ahead: 0, lookOut: { at: [0, 0], k: 0.2 }, bounds: [-52, 52, -54, 52] };
const q0 = new THREE.Quaternion(), p0 = new THREE.Vector3();

export class FollowCam {
  constructor(camera) {
    this.camera = camera; this.cfg = { ...DEF };
    this.target = new THREE.Vector3(); this.want = new THREE.Vector3(); this.groundY = 0;
    this.blend = null;
  }

  /**
   * Per-world settings (anything left out uses DEF): { fov, pitch, dist, ahead, lift, bounds: [minX, maxX, minZ, maxZ],
   * lookOut: { at: [x, z], k } } — lookOut pushes the target away from the tray's middle `at` by k × your offset
   * (big trays: walking toward an edge reveals the rim and the sky past it); bounds then clamp the result.
   */
  configure(cfg = {}) { this.cfg = { ...DEF, ...cfg }; }

  aim(p, out) {
    const c = this.cfg;
    out.set(p.pos.x, this.groundY + c.lift, p.pos.z - c.ahead);
    // look out toward the nearest edge: near the rim the view slides past you, so the rim and the sky show
    if (c.lookOut) { const [cx, cz] = c.lookOut.at; out.x += (p.pos.x - cx) * c.lookOut.k; out.z += (p.pos.z - cz) * c.lookOut.k; }
    if (c.bounds) { const [x0, x1, z0, z1] = c.bounds; out.x = Math.max(x0, Math.min(x1, out.x)); out.z = Math.max(z0, Math.min(z1, out.z)); }
    return out;
  }

  /** Jump straight to the player (warps, world changes). */
  snap(p) { this.groundY = p.grounded ? p.pos.y : this.groundY; this.aim(p, this.target); this.blend = null; this.apply(); }

  /** A cut-scene or lesson shot just let go of the camera: glide back from there (instant on reduced motion). */
  handoff(p, reduced = false) {
    if (reduced) { this.snap(p); return; }
    this.aim(p, this.target);
    this.blend = { pos: this.camera.position.clone(), quat: this.camera.quaternion.clone(), fov: this.camera.fov, t: 0, dur: 0.7 };
    this.apply();
  }

  update(dt, p) {
    // the ground height eases (stepping into the truck, jumping) so a hop never bobs the whole board
    if (p.grounded) this.groundY += (p.pos.y - this.groundY) * (1 - Math.exp(-3 * dt));
    this.aim(p, this.want);
    this.target.lerp(this.want, 1 - Math.exp(-7 * dt));
    this.apply(dt);
  }

  apply(dt = 0) {
    const c = this.cfg, cam = this.camera, a = THREE.MathUtils.degToRad(c.pitch);
    cam.position.set(this.target.x, this.target.y + Math.sin(a) * c.dist, this.target.z + Math.cos(a) * c.dist);
    cam.rotation.set(-a, 0, 0, 'YXZ');
    let fov = c.fov;
    if (this.blend) {
      const b = this.blend; b.t = Math.min(1, b.t + dt / b.dur);
      const k = b.t * b.t * (3 - 2 * b.t);
      p0.copy(cam.position); q0.copy(cam.quaternion);
      cam.position.lerpVectors(b.pos, p0, k); cam.quaternion.slerpQuaternions(b.quat, q0, k);
      fov = b.fov + (c.fov - b.fov) * k;
      if (b.t >= 1) this.blend = null;
    }
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
