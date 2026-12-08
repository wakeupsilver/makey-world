// Sim-time scheduling. Everything gameplay-related waits on SIM time (not setTimeout), so it pauses with the
// world, stops when the tab is hidden, and can be driven by __world.tick(dt) in tests (Engine Notes §10.19).
//
//   timeline.after(1.5, () => ...)                → cancel()
//   timeline.tween(0.6, k => obj.scale.setScalar(k), { ease: 'out', done })
//   await timeline.wait(0.4)
//   timeline.every(0.25, fn)                      → cancel()

const EASE = {
  linear: (k) => k,
  in: (k) => k * k,
  out: (k) => 1 - (1 - k) * (1 - k),
  inOut: (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2),
  back: (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2),
};

export class Timeline {
  constructor() { this.t = 0; this.items = []; }

  now() { return this.t; }

  after(sec, fn) {
    const it = { at: this.t + sec, fn, alive: true };
    this.items.push(it);
    return () => { it.alive = false; };
  }

  wait(sec) { return new Promise((r) => this.after(sec, r)); }

  every(sec, fn) {
    let alive = true;
    const loop = () => { if (!alive) return; fn(); this.after(sec, loop); };
    this.after(sec, loop);
    return () => { alive = false; };
  }

  tween(dur, f, { ease = 'inOut', done } = {}) {
    const e = EASE[ease] || EASE.inOut, t0 = this.t;
    const it = { tween: true, t0, dur: Math.max(1e-4, dur), f, e, done, alive: true };
    this.items.push(it);
    return () => { it.alive = false; };
  }

  update(dt) {
    this.t += dt;
    const list = this.items;
    this.items = [];
    const keep = [];
    for (const it of list) {
      if (!it.alive) continue;
      if (it.tween) {
        const k = Math.min(1, (this.t - it.t0) / it.dur);
        try { it.f(it.e(k)); } catch (e) { console.error(e); }
        if (k >= 1) { it.alive = false; if (it.done) try { it.done(); } catch (e) { console.error(e); } } else keep.push(it);
      } else if (this.t >= it.at) {
        it.alive = false;
        try { it.fn(); } catch (e) { console.error(e); }
      } else keep.push(it);
    }
    this.items = keep.concat(this.items);   // items added during callbacks run next frame
  }
}

export const timeline = new Timeline();
