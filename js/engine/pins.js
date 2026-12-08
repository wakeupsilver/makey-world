// DOM pins: words that sit on the 3D world (shop signs, pad numbers, keycaps, "!" bubbles, bridge pills).
// From a high three-quarter camera, canvas labels drawn for eye height are tiny; DOM text stays crisp, uses the
// brand fonts and costs no draw calls. Each world owns a pin set; only the current world's set is laid out.
//
//   const set = layer.set('lot');
//   const pin = set.add(anchorObject3D, 'SPIN CITY', 'pin-sign', { dy: 0.2, when: () => true });
//   layer.show('lot'); layer.update(camera, true);   // every frame
// A pin shows while its anchor (and every parent) is visible, `when()` says yes, and it is on screen.
import * as THREE from 'three';

const v = new THREE.Vector3();

function chainVisible(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }

export class PinLayer {
  constructor(root) { this.root = root; this.sets = new Map(); this.active = null; this.on = true; }

  /** The pin set for world `id` (created on first use). */
  set(id) {
    if (this.sets.has(id)) return this.sets.get(id);
    const box = document.createElement('div'); box.className = 'pinset'; box.dataset.world = id; box.hidden = true; this.root.appendChild(box);
    const pins = [];
    const s = {
      box, pins,
      add(obj, html, cls = 'pin-pill', { dy = 0, when = null, text = false } = {}) {
        // wrap = the positioned box (only translate); el = the styled pill (free to rotate / scale / animate)
        const wrap = document.createElement('div'); wrap.className = 'pin';
        const el = document.createElement('div'); el.className = cls; wrap.appendChild(el);
        if (text) el.textContent = html; else el.innerHTML = html;
        wrap.style.display = 'none'; box.appendChild(wrap);
        const p = { el, wrap, obj, dy, when, shown: false, x: NaN, y: NaN }; pins.push(p); return p;
      },
    };
    this.sets.set(id, s); return s;
  }

  show(id) { for (const [k, s] of this.sets) s.box.hidden = k !== id; this.active = this.sets.get(id) || null; }

  /** Lay out the active set. on = false hides every pin (lessons, rides, cut-scenes, the title). */
  update(camera, on = true) {
    const s = this.active; if (!s) return;
    if (!on) { if (!s.box.hidden) s.box.hidden = true; return; }
    if (s.box.hidden) s.box.hidden = false;
    const w = innerWidth, h = innerHeight;
    for (const p of s.pins) {
      let show = chainVisible(p.obj) && (!p.when || p.when());
      if (show) {
        p.obj.getWorldPosition(v); v.y += p.dy; v.project(camera);
        show = v.z < 1 && v.x > -1.1 && v.x < 1.1 && v.y > -1.1 && v.y < 1.1;
        if (show) {
          const x = Math.round((v.x + 1) / 2 * w), y = Math.round((1 - v.y) / 2 * h);
          if (x !== p.x || y !== p.y) { p.x = x; p.y = y; p.wrap.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`; }
        }
      }
      if (show !== p.shown) { p.shown = show; p.wrap.style.display = show ? '' : 'none'; }
    }
  }
}
