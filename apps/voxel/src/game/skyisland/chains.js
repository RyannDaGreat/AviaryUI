/**
 * Tether chains of a sky island. A chain is not made of blocks: it runs from a point on the island (which sways) to a fixed anchor on the ground, sagging
 * by the slack between them, so it is rebuilt every frame. It is a `Mover` (assembly/mover.js): its flat links are solid, so a player can hop from link to
 * link, and a player standing on one is carried as the chain moves. Flat links alternate with upright links (for looks only: you walk through them); each upright
 * link is as long as the gap between its two flat neighbours and passes through both their holes, so the chain is one piece at any slope and any sag.
 * A snapped chain falls apart into two limp ropes (rope.js): the part on the island hangs from it and swings, the part on the ground whips down into a heap; both stay
 * while the island is built. The chains still holding take the load: they pull taut, with a twang when one snaps.
 */
import {Mover} from "../assembly/mover.js";
import {BoxBatch, tileLayer} from "../assembly/boxmesh.js";
import {ID} from "../blocks.js";
import {makeRope, whip, stepRope, groundFloor, ROPE_STEP} from "./rope.js";

/** Flat link: half size across (blocks), bar width, thickness. The hole in the middle (0.5) and the gap to the next link (0.5 on the climbable chain) are narrower than a body (0.6), so nobody falls through. */
const FLAT_HALF = 0.95, BAR = 0.7, FLAT_THICK = 0.36;
/**
 * Upright link: bar width, thickness, half height. Two bars of neighbouring upright links stand side by side in the hole of one flat link, so the bar is at most half the hole
 * wide (FLAT_HALF - BAR is half the hole: 0.25, the bars take 0.24) and thinner than the hole is wide. Its hole is as tall as a flat link is thick: the flat link fits it snugly.
 */
const UP_BAR = 0.24, UP_THICK = 0.3, UP_HALF_HEIGHT = FLAT_THICK / 2 + UP_BAR;
/** Link spacing: along the ground (blocks) and along the chain in 3D; the closer of the two decides. About 2.4 apart suits a jump onto the next link at a 0.4 slope. */
const PITCH_GROUND = 2.4, PITCH_3D = 3.0;
/** Slack of a hanging chain at rest: the chain is this much longer than the distance between its ends (fraction). The sag it gives is kept while the island sways; see SAG_GAIN. */
export const SLACK = 0.003;
/** Sag (blocks) gained per block the island's attach point comes closer to the anchor (and lost per block it moves away): the chain breathes a little with the sway but never snaps taut. */
const SAG_GAIN = 0.25;
/** A body counts as standing on a link when it is within this far horizontally of its middle and between these heights above it. */
const RIDE_REACH = 1.1, RIDE_BELOW = 0.5, RIDE_ABOVE = 1.6;
/** Sides of a giant flat link's ring (an octagon: it reads as round from a distance and costs one box per side). */
const RING_SIDES = 8;
/** Size factor of the giant links of a super island: a flat link is 6.65 blocks across with bars 2.45 wide and 1.26 thick, and the links are 8.4 blocks apart along the ground (a link of the climbable chain is 1.9 across). */
export const GIANT_SCALE = 3.5;
/** Most fixed rope steps run in one frame (a frame hitch loses time instead of spiralling), and the steps a chain cut while the island was away is run for when it is built again (6 s: it hangs still). */
const MAX_ROPE_STEPS = 4, SETTLE_STEPS = 360;
/** A rope point rests this far (blocks) above the anchor block's link where the ground column is not loaded: the surface under the anchor is about that high. */
const FLOOR_BELOW_ANCHOR = 1;
/** Load: with fewer chains holding the rest hang with less sag (the share of the rest sag kept is (held / total) to this power), through a spring that twangs: stiffness and damping per second. */
const LOAD_POWER = 2, TWANG_STIFFNESS = 40, TWANG_DAMPING = 4.2;

/**
 * Pure function. How far a hanging chain of a given length sags (blocks) between two points a chord apart (parabola from the shallow catenary: s = sqrt(3 c (L - c) / 8)).
 *
 * @example sagOf(80, 80.24) // 3 (about)
 * @example sagOf(80, 79) // 0 (taut)
 */
export const sagOf = (chord, length) => chord >= length ? 0 : Math.sqrt(3 * chord * (length - chord) / 8);

/**
 * Pure function. Number of flat links for a chain from A to B.
 *
 * @param {number} [scale] - size of the links: 1 for the climbable chain, GIANT_SCALE for the chains that hold a super island (everything about a link grows with it, so the links still lock)
 * @example linkCount([0, 0, 0], [24, 9.6, 0]) // 11
 * @example linkCount([0, 0, 0], [24, 9.6, 0], 3.5) // 4: fewer, bigger links
 */
export function linkCount(a, b, scale = 1) {
  const ground = Math.hypot(b[0] - a[0], b[2] - a[2]), full = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return Math.max(2, Math.ceil(ground / (PITCH_GROUND * scale)), Math.ceil(full / (PITCH_3D * scale))) + 1;
}

/**
 * Command. Writes the positions of `count` points spaced evenly along the sagging chord from A to B into `out` (3 numbers each).
 *
 * @param {number[]} a @param {number[]} b - end points
 * @param {number} sag - how far the middle hangs below the chord (blocks)
 * @param {number} count - number of points
 * @param {number} first - fraction of a step the first point sits past A (0 puts it at A)
 * @param {number} steps - number of steps from A to B (points at t = (first + i) / steps)
 * @param {Float64Array} out
 */
function sample(a, b, sag, count, first, steps, out) {
  for (let i = 0; i < count; i++) {
    const t = (first + i) / steps, drop = sag * 4 * t * (1 - t);
    out[i * 3] = a[0] + (b[0] - a[0]) * t; out[i * 3 + 1] = a[1] + (b[1] - a[1]) * t - drop; out[i * 3 + 2] = a[2] + (b[2] - a[2]) * t;
  }
}

/** Pure function. Distance along a ray (world) to an axis aligned box, or Infinity. @example rayBox([0, 0, 0], [0, 0, 1], [-1, -1, 2], [1, 1, 3]) // 2 */
export function rayBox(o, d, lo, hi) {
  let t0 = 0, t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo[k] || o[k] > hi[k]) return Infinity; continue; }
    let a = (lo[k] - o[k]) / d[k], b = (hi[k] - o[k]) / d[k];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return Infinity;
  }
  return t0;
}

/** Pure function. The four bars of a flat link (a square ring in the horizontal plane) as [min, max] boxes. @example flatBars([0, 0, 0]).length // 4 */
export function flatBars(p, scale = 1) {
  const h = FLAT_HALF * scale, t = FLAT_THICK * scale / 2, w = BAR * scale;
  return [
    [[p[0] - h, p[1] - t, p[2] - h], [p[0] - h + w, p[1] + t, p[2] + h]], [[p[0] + h - w, p[1] - t, p[2] - h], [p[0] + h, p[1] + t, p[2] + h]],
    [[p[0] - h + w, p[1] - t, p[2] - h], [p[0] + h - w, p[1] + t, p[2] - h + w]], [[p[0] - h + w, p[1] - t, p[2] + h - w], [p[0] + h - w, p[1] + t, p[2] + h]],
  ];
}

/**
 * Pure function. The eight bars of a round flat link (an octagon ring in the horizontal plane) as turned boxes `{centre, axes, half}`: the same outline as the square of `flatBars`
 * (the ring touches the square's four sides), so the solid boxes of `flatBars` still describe it. Used for the giant links.
 *
 * @example flatRing([0, 0, 0], 3.5).length // 8
 * @example Math.round(flatRing([0, 0, 0], 3.5)[0].centre[0] * 100) / 100 // 2.35 (the middle of a bar: the square's half minus half a bar)
 */
export function flatRing(p, scale) {
  const m = (FLAT_HALF - BAR / 2) * scale, half = [m * Math.tan(Math.PI / 8) + BAR * scale / 4, FLAT_THICK * scale / 2, BAR * scale / 2], out = [];
  for (let k = 0; k < RING_SIDES; k++) {
    const a = k * Math.PI * 2 / RING_SIDES, c = Math.cos(a), s = Math.sin(a);
    out.push({centre: [p[0] + c * m, p[1], p[2] + s * m], axes: [[-s, 0, c], [0, 1, 0], [-c, 0, -s]], half});
  }
  return out;
}

/**
 * Pure function. The four bars of the upright link between two flat links centred at `a` and `b`, as turned boxes `{centre, axes, half}` (`BoxBatch.addOriented`). The link
 * lies in the vertical plane through the two, as long as the gap: its end bars stand in the holes of the flat links, one each side of the middle, and its long bars run
 * above and below the next flat link's bar. So it holds both neighbours whatever the slope, and a chain made of them cannot come apart.
 *
 * @param {number[]} a @param {number[]} b - [x, y, z] of the two flat links
 * @returns {Array<{centre: number[], axes: number[][], half: number[]}>} four bars; axes are along the chain, across it in the vertical plane, and sideways
 *
 * @example uprightBars([0, 0, 0], [3, 0, 0]).length // 4
 * @example uprightBars([0, 0, 0], [0, 0, 3])[0].axes[0].map(Math.round).join() // "0,0,1": the long bar runs along the chain
 * @example uprightBars([0, 0, 0], [0, 3, 0])[2].axes[1].map(v => Math.abs(Math.round(v))).join() // "1,0,0": a chain straight up still gets a frame
 */
export function uprightBars(a, b, scale = 1) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d) || 1e-6, t = d.map(v => v / len);
  let n = [-t[1] * t[0], 1 - t[1] * t[1], -t[1] * t[2]], nl = Math.hypot(...n); // straight up, minus its part along the chain
  if (nl < 1e-6) { n = [1 - t[0] * t[0], -t[0] * t[1], -t[0] * t[2]]; nl = Math.hypot(...n); } // the chain is vertical: any sideways direction will do
  n = n.map(v => v / nl);
  const side = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]], axes = [t, n, side];
  const mid = [0, 1, 2].map(k => (a[k] + b[k]) / 2), at = (u, du, v, dv) => [0, 1, 2].map(k => mid[k] + u[k] * du + v[k] * dv);
  const lh = len / 2, w = UP_BAR * scale / 2, tall = UP_HALF_HEIGHT * scale, thick = UP_THICK * scale / 2;
  return [
    {centre: at(n, tall - w, t, 0), axes, half: [lh, w, thick]}, {centre: at(n, -(tall - w), t, 0), axes, half: [lh, w, thick]},
    {centre: at(t, lh - w, n, 0), axes, half: [w, tall - 2 * w, thick]}, {centre: at(t, -(lh - w), n, 0), axes, half: [w, tall - 2 * w, thick]},
  ];
}

export class TetherSet extends Mover {
  /**
   * @param {object} game
   * @param {object} owner - the island: `id` (number, unique), `asm` (its assembly), `onSnap(chainIndex, link)` is called after a chain snaps
   * @param {Array<{anchor: number[], attach: number[], broken: boolean, cut?: number}>} chains - anchor: world point the chain hangs from; attach: local point on the island;
   *   broken: it snapped before (the island was away), at the flat link `cut` (the anchor end when missing): its two ropes are laid out again, settled
   */
  constructor(game, owner, chains) {
    super();
    this.g = game; this.owner = owner; this.id = owner.id;
    this.flatLayer = tileLayer("forge_top"); this.upLayer = tileLayer("basalt_brick");
    this.chains = chains.map(c => this.makeChain(c));
    const capacity = this.chains.reduce((n, c) => n + (c.scale > 1 ? 4 + RING_SIDES : 8) * c.count, 0);
    this.batch = new BoxBatch(Math.max(capacity, 1), game.renderer.opaqueMaterial);
    game.renderer.scene.add(this.batch.mesh);
    /** The share of its rest sag a chain keeps (see LOAD_POWER) and its speed: a spring that twangs when the load changes. */
    this.sagKept = 1; this.sagSpeed = 0;
    this.ropeClock = 0;
    chains.forEach((c, i) => { if (c.broken) this.laySnapped(this.chains[i], c.cut ?? this.chains[i].count - 1); });
  }

  /** Query. A chain's data from its rest pose. */
  makeChain({anchor, attach, broken = false, scale = 1}) {
    const asm = this.owner.asm, a = asm.toWorld(attach), count = linkCount(a, anchor, scale);
    const chord = Math.hypot(anchor[0] - a[0], anchor[1] - a[1], anchor[2] - a[2]);
    return {
      anchor, attach, scale, alive: !broken, count, chord, sag: sagOf(chord, chord * (1 + SLACK)),
      lp: new Float64Array(count * 3), prev: new Float64Array(count * 3),
      bounds: [[0, 0, 0], [0, 0, 0]], ropes: [], dt: 1, born: false,
    };
  }

  /** Command. Recomputes every chain from the island's current pose and redraws; steps the pieces of snapped chains. Call once per frame after the island moved. */
  update(dt) {
    this.frame++; this.time += dt;
    const asm = this.owner.asm, held = this.chains.filter(c => c.alive).length;
    this.loadSpring(dt, held);
    this.batch.clear();
    for (const c of this.chains) {
      if (!c.alive) continue;
      const a = asm.toWorld(c.attach);
      c.prev.set(c.lp); c.dt = Math.max(dt, 1e-3);
      const chord = Math.hypot(c.anchor[0] - a[0], c.anchor[1] - a[1], c.anchor[2] - a[2]), sag = Math.max(0, (c.sag + (c.chord - chord) * SAG_GAIN) * this.sagKept);
      sample(a, c.anchor, sag, c.count, 0, c.count - 1, c.lp);
      if (!c.born) { c.prev.set(c.lp); c.born = true; }
      this.bound(c);
      this.draw(c.lp, c.scale);
    }
    this.stepRopes(dt);
    for (const c of this.chains) for (const r of c.ropes) this.draw(r.rope.pos, c.scale);
    this.batch.upload();
  }

  /** Command. The spring of the load: the chains that hold pull taut as others snap, overshooting a little (a twang), then settle. */
  loadSpring(dt, held) {
    const total = this.chains.length, target = (held / total) ** LOAD_POWER, h = Math.min(dt, 0.05);
    this.sagSpeed += (TWANG_STIFFNESS * (target - this.sagKept) - TWANG_DAMPING * this.sagSpeed) * h;
    this.sagKept += this.sagSpeed * h;
  }

  /** Command. Bounding box of a chain's links (for quick rejection). */
  bound(c) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < c.count; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], c.lp[i * 3 + k]); hi[k] = Math.max(hi[k], c.lp[i * 3 + k]); }
    const pad = FLAT_HALF * c.scale + 1;
    c.bounds = [lo.map(v => v - pad), hi.map(v => v + pad)];
  }

  /** Command. Adds the boxes of a row of links to the batch: flat links at the points, and between neighbours the upright link that holds both. */
  draw(pos, scale = 1) {
    const n = pos.length / 3, point = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    if (scale === 1) for (let i = 0; i < n; i++) for (const [lo, hi] of flatBars(point(i))) this.batch.add(lo, hi, this.flatLayer);
    else for (let i = 0; i < n; i++) for (const bar of flatRing(point(i), scale)) this.batch.addOriented(bar.centre, bar.axes, bar.half, this.flatLayer);
    for (let i = 0; i < n - 1; i++) for (const bar of uprightBars(point(i), point(i + 1), scale)) this.batch.addOriented(bar.centre, bar.axes, bar.half, this.upLayer);
  }

  /* ---------------- snapping ---------------- */

  /**
   * Command. Snaps a chain at a link: the two parts become ropes that whip and fall.
   * @param {number} index - chain
   * @param {number} link - flat link where it breaks
   */
  snap(index, link) {
    const c = this.chains[index];
    if (!c.alive) return;
    c.alive = false;
    this.laySnapped(c, link, true);
    this.owner.onSnap?.(index, link);
  }

  /**
   * Command. Makes the two ropes of a chain cut at a link from the points it has (its last drawn pose, or the rest pose when it was cut while the island was away). The part
   * on the island is pinned to the attach point, the part on the ground to the anchor. \`recoil\`: a chain that snapped just now whips; one laid out again hangs and is settled.
   */
  laySnapped(c, link, recoil = false) {
    if (!c.born) sample(this.owner.asm.toWorld(c.attach), c.anchor, c.sag, c.count, 0, c.count - 1, c.lp);
    const spacing = Math.hypot(c.anchor[0] - c.lp[0], c.anchor[1] - c.lp[1], c.anchor[2] - c.lp[2]) / (c.count - 1);
    const island = [], ground = [];
    for (let i = 0; i < c.count; i++) (i < link ? island : ground).push([c.lp[i * 3], c.lp[i * 3 + 1], c.lp[i * 3 + 2]]);
    for (const [points, pin] of [[island, "island"], [ground.reverse(), "ground"]]) {
      if (!points.length) continue;
      const r = {rope: makeRope(points, spacing), pin, c};
      if (recoil) whip(r.rope, () => Math.random() * 2 - 1);
      else for (let s = 0; s < SETTLE_STEPS; s++) this.stepRope(r);
      c.ropes.push(r);
    }
  }

  /** Command. Steps every rope by fixed steps of ROPE_STEP (the time the frames bring, at most MAX_ROPE_STEPS of them). */
  stepRopes(dt) {
    this.ropeClock = Math.min(this.ropeClock + dt, MAX_ROPE_STEPS * ROPE_STEP);
    for (; this.ropeClock >= ROPE_STEP; this.ropeClock -= ROPE_STEP) for (const c of this.chains) for (const r of c.ropes) this.stepRope(r);
  }

  /** Command. One fixed step of one rope: pinned to the island (wherever it is now) or the anchor, resting on the ground column under each point. */
  stepRope({rope, pin, c}) {
    const world = this.g.world, fallback = c.anchor[1] - FLOOR_BELOW_ANCHOR;
    stepRope(rope, pin === "island" ? this.owner.asm.toWorld(c.attach) : c.anchor, (x, z) => groundFloor(world.topY(Math.floor(x), Math.floor(z)), fallback));
  }

  /** Query. Whether any chain still holds. */
  get anyAlive() { return this.chains.some(c => c.alive); }

  /* ---------------- Mover interface ---------------- */

  boxes(lo, hi, out) {
    for (const c of this.chains) {
      if (!c.alive || hi[0] < c.bounds[0][0] || lo[0] > c.bounds[1][0] || hi[1] < c.bounds[0][1] || lo[1] > c.bounds[1][1] || hi[2] < c.bounds[0][2] || lo[2] > c.bounds[1][2]) continue;
      for (let i = 0; i < c.count; i++) {
        const p = [c.lp[i * 3], c.lp[i * 3 + 1], c.lp[i * 3 + 2]];
        const reach = FLAT_HALF * c.scale, deep = FLAT_THICK * c.scale;
        if (p[0] + reach <= lo[0] || p[0] - reach >= hi[0] || p[1] + deep <= lo[1] || p[1] - deep >= hi[1] || p[2] + reach <= lo[2] || p[2] - reach >= hi[2]) continue;
        for (const [a, b] of flatBars(p, c.scale)) out.push([a[0], a[1], a[2], b[0], b[1], b[2]]);
      }
    }
  }

  attach(pos) {
    let best = null, bestD = Infinity;
    this.chains.forEach((c, ci) => {
      if (!c.alive) return;
      for (let i = 0; i < c.count; i++) {
        const dx = pos[0] - c.lp[i * 3], dy = pos[1] - c.lp[i * 3 + 1], dz = pos[2] - c.lp[i * 3 + 2], d = Math.max(Math.abs(dx), Math.abs(dz));
        if (d <= RIDE_REACH * c.scale && dy >= -RIDE_BELOW * c.scale && dy <= RIDE_ABOVE * c.scale && d < bestD) { bestD = d; best = {c: ci, i, off: [dx, dy, dz]}; }
      }
    });
    return best; // null: no link near (the body then rides nothing of this set)
  }

  /** Query. World position of a handle now; null when its chain has snapped (the link is gone: the rider keeps its own place, see mover.js carryBody). */
  resolve(h) {
    const c = h && this.chains[h.c];
    if (!c || !c.alive) return null;
    return [c.lp[h.i * 3] + h.off[0], c.lp[h.i * 3 + 1] + h.off[1], c.lp[h.i * 3 + 2] + h.off[2]];
  }

  velocityAt(h) {
    const c = h && this.chains[h.c];
    if (!c || !c.alive) return [0, 0, 0];
    return [0, 1, 2].map(k => (c.lp[h.i * 3 + k] - c.prev[h.i * 3 + k]) / c.dt);
  }

  /** Query. The chain link under a world ray: a hit {kind: "chain", id, x, owner, centre, size, t, ...} for the interaction code, or null. */
  raycast(origin, dir, range) {
    let best = null;
    this.chains.forEach((c, ci) => {
      if (!c.alive) return;
      for (let i = 0; i < c.count; i++) {
        const p = [c.lp[i * 3], c.lp[i * 3 + 1], c.lp[i * 3 + 2]];
        const h = FLAT_HALF * c.scale, ht = FLAT_THICK * c.scale / 2, lo = [p[0] - h, p[1] - ht, p[2] - h], hi = [p[0] + h, p[1] + ht, p[2] + h];
        const t = rayBox(origin, dir, lo, hi);
        if (t <= range && (!best || t < best.t)) best = {kind: "chain", id: ID.sky_chain, x: ci * 1000 + i, chain: ci, link: i, owner: this, centre: p, size: [h * 2, ht * 2, h * 2], t, nx: 0, ny: 1, nz: 0, fy: 0.5};
      }
    });
    return best;
  }

  /** Command. The player mined a link: the chain snaps there. */
  breakHit(hit) { this.snap(hit.chain, hit.link); }

  /** Command. Frees the batch and stops being a mover. */
  dispose() {
    this.dead = true;
    this.g.renderer.scene.remove(this.batch.mesh);
    this.batch.dispose();
  }
}
