// Tiny collision world: boxes (floors you stand on, walls you bump), height functions (ramps, halfpipes, hills).
// sample(x,z,y) -> the highest walkable surface at or a little above y.  blocked(x,z,y,r) -> is there wall here.
export const STEP = 0.55;
const RIM = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]];

export class Terrain {
  constructor({ base, ceiling = () => 999, extraBlock } = {}) {
    this.boxes = [];
    this.fns = [];
    this.base = base || (() => ({ h: 0, kind: 'floor' }));
    this.ceilingFn = ceiling;
    this.extraBlock = extraBlock;
  }

  box(minX, maxX, minZ, maxZ, top, o = {}) {
    const b = { minX, maxX, minZ, maxZ, top, bottom: o.bottom ?? 0, kind: o.kind || 'floor', data: o.data, active: o.active ?? true, wallOnly: !!o.wallOnly, round: !!o.round };
    this.boxes.push(b);
    return b;
  }

  // wall: a box you cannot stand on (top far above). o.round: it blocks as the circle inside the (square) box
  wall(minX, maxX, minZ, maxZ, top = 40, o = {}) { return this.box(minX, maxX, minZ, maxZ, top, { ...o, wallOnly: true }); }

  fn(minX, maxX, minZ, maxZ, h, o = {}) {
    const f = { minX, maxX, minZ, maxZ, h, kind: o.kind || 'floor', data: o.data, active: o.active ?? true };
    this.fns.push(f);
    return f;
  }

  sample(x, z, y) {
    let best = this.base(x, z, y);
    if (best.h > y + STEP) best = { h: -999, kind: 'void' };
    for (const b of this.boxes) {
      if (!b.active || b.wallOnly || x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
      if (b.top <= y + STEP && b.top > best.h) best = { h: b.top, kind: b.kind, data: b.data };
    }
    for (const f of this.fns) {
      if (!f.active || x < f.minX || x > f.maxX || z < f.minZ || z > f.maxZ) continue;
      const h = f.h(x, z);
      if (h <= y + STEP && h >= best.h) best = { h, kind: f.kind, data: f.data }; // >= so a ramp's flat part still counts as ramp (skate glide)
    }
    return best;
  }

  // ground(x,z,y,r): what a body of half width r stands on: the highest walkable surface under its centre or its rim,
  // so the keycap rides up onto a step edge, a ramp's rising side or the bowl's lip instead of sinking into it (and
  // overhangs a drop a little, like a toy on a table edge). The kind (skate, trap, launch…) stays the centre's.
  ground(x, z, y, r = 0) {
    const c = this.sample(x, z, y);
    let best = c;
    if (r) for (const [dx, dz] of RIM) { const g = this.sample(x + dx * r, z + dz * r, y); if (g.h > best.h) best = g; }
    return best === c || c.kind === 'void' ? best : { h: best.h, kind: c.kind, data: c.data };
  }

  blocked(x, z, y, r = 0.3) {
    if (this.extraBlock) {   // the district edge, the water: the body's rim stops at it, not only its centre
      if (this.extraBlock(x, z, y)) return true;
      for (const [dx, dz] of RIM) if (this.extraBlock(x + dx * r, z + dz * r, y)) return true;
    }
    for (const b of this.boxes) {
      if (!b.active) continue;
      if (x < b.minX - r || x > b.maxX + r || z < b.minZ - r || z > b.maxZ + r) continue;
      if (b.round && Math.hypot(x - (b.minX + b.maxX) / 2, z - (b.minZ + b.maxZ) / 2) > (b.maxX - b.minX) / 2 + r) continue;   // o.round: a round tower in its square
      if (b.top > y + STEP && b.bottom < y + 1.75) return true;
    }
    for (const f of this.fns) {   // a ramp's side or back higher than a step stops the body's rim too
      if (!f.active || x < f.minX - r || x > f.maxX + r || z < f.minZ - r || z > f.maxZ + r) continue;
      if (x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ && f.h(x, z) > y + STEP) return true;
      for (const [dx, dz] of RIM) {
        const px = x + dx * r, pz = z + dz * r;
        if (px >= f.minX && px <= f.maxX && pz >= f.minZ && pz <= f.maxZ && f.h(px, pz) > y + STEP) return true;
      }
    }
    return false;
  }

  ceiling(x, z, y = 0) {
    let c = this.ceilingFn(x, z, y);
    for (const b of this.boxes) {
      if (!b.active || x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
      if (b.bottom > y + 1 && b.bottom < c) c = b.bottom;
    }
    return c;
  }
}
