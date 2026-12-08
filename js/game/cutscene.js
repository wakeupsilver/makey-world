// Data-driven cutscenes: camera shots + dialogue lines + actions, played on sim time.
//
//   await cutscene.run([
//     { cam: { pos: [0, 3, 8], look: [0, 1.6, 0] }, dur: 1.5 },     // glide the camera (dur 0 = cut)
//     { say: [{ who: 'memo', text: '¡Hola!' }] },                     // wait for the player to read
//     { do: (ctx) => ctx.fx.burst(...) },                             // anything
//     { wait: 0.5 },
//   ], { cast: { memo } });
//
// Space/Click/→ advance lines. With reduce-motion on, camera glides become cuts.
import * as THREE from 'three';

export class Cutscene {
  constructor({ camera, timeline, dialogue, ctx, reduced = () => false }) {
    this.camera = camera; this.timeline = timeline; this.dialogue = dialogue; this.ctx = ctx; this.reduced = reduced;
    this.running = false; this.skip = false;
  }

  async run(steps, { cast = {} } = {}) {
    this.running = true; this.skip = false;
    try {
      for (const s of steps) {
        if (s.cam) await this.shot(s.cam, this.skip || this.reduced() ? 0 : (s.dur ?? 1.2));
        if (s.say) await this.dialogue.play(s.say, { cast });
        if (s.do) await s.do(this.ctx);
        if (s.wait && !this.skip) await this.timeline.wait(s.wait);
      }
    } finally { this.running = false; }
  }

  /** shot({ pos, look, fov? }, dur): glide (or cut) the camera; `fov` (a lens for close shots) eases along with it. */
  shot({ pos, look, fov = null }, dur) {
    const cam = this.camera;
    const p1 = new THREE.Vector3(...pos), l1 = new THREE.Vector3(...look);
    const q0 = cam.quaternion.clone(), p0 = cam.position.clone(), f0 = cam.fov, f1 = fov || f0;
    const m = new THREE.Matrix4().lookAt(p1, l1, new THREE.Vector3(0, 1, 0));
    const q1 = new THREE.Quaternion().setFromRotationMatrix(m);
    const lens = (k) => { if (f1 !== f0) { cam.fov = f0 + (f1 - f0) * k; cam.updateProjectionMatrix(); } };
    if (!dur) { cam.position.copy(p1); cam.quaternion.copy(q1); lens(1); return Promise.resolve(); }
    return new Promise((res) => this.timeline.tween(dur, (k) => { cam.position.lerpVectors(p0, p1, k); cam.quaternion.slerpQuaternions(q0, q1, k); lens(k); }, { done: res }));
  }
}
