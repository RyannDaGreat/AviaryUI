/**
 * Stage 3: caves. Three kinds plus finishing:
 *   1. worm tunnels: long winding tubes with a wobbling radius, dense in the caverns, small in the dirt layer, with side branches;
 *   2. cellular-automata caverns: pockets grown at tunnel nodes (and a few grand halls) with the 4-5 rule;
 *   3. vertical shafts and surface ravines (narrow at the top so the surface stays walkable).
 * Finally stalactites and stalagmites are grown from ceilings and floors. Walls stay behind every carved cell.
 * Waypoints of all worms go to `ctx.cavePoints` ([x, y, radius]) so later stages can connect new rooms to the cave network.
 */
import {hash2} from "../../rng.js";
import {carveDisk, unit, SOLID, NATURAL, EDGE_MARGIN, DEFAULT_ROOF} from "./grid.js";

const MILLION = 1e6;
// Worm bands: density = worms per million cells of the band; radius range; length range (steps); turn = steering noise; flat = pull toward horizontal.
const WORM_BANDS = [
  {name: "dirt", density: 55, rMin: 1.4, rMax: 3, lenMin: 90, lenMax: 260, turn: 0.16, flat: 0.1},
  {name: "cavern", density: 50, rMin: 2, rMax: 5.8, lenMin: 260, lenMax: 800, turn: 0.11, flat: 0.06},
  {name: "deep", density: 38, rMin: 1.8, rMax: 4.2, lenMin: 160, lenMax: 520, turn: 0.13, flat: 0.06},
];
const DIRT_BAND_TOP = 14;  // dirt-layer worms start this far below the surface
const DEEP_BAND_TOP_BACK = 30;  // deep band starts this many rows above the Glimmerdeep line
const CINDER_MARGIN = 10;  // worms stop this far above Cinderdeep, which is carved by its own stage
const ANGULAR_DAMP = 0.95, ANGULAR_LIMIT = 0.07;  // steering memory and clamp (radians per step)
const RADIUS_FREQ = 0.045, WAYPOINT_EVERY = 36;  // radius wobble frequency; cavePoints sampling step
const BRANCH_P = 0.006, BRANCH_LENGTH = 0.55, MAX_GENERATION = 2;  // MAX_GENERATION bounds the branching work (a worm of generation 2 never branches)
const ROOF_BOUNCE = 1.5;  // worms steer away from the roof once within this many tiles of it

const POCKET_PER_POINT = 0.32;  // chance that a waypoint grows a cellular cavern
const POCKET_HW = [12, 40], POCKET_HH = [7, 20], POCKET_OPEN = [0.46, 0.56];  // half sizes (tiles) and initial open chance
const POCKET_ITERATIONS = 4, POCKET_BORN = 5, POCKET_KEEP = 4;  // 4-5 rule of the cellular automaton
const GRAND_HALLS_PER_MILLION = 2.2, GRAND_HW = [60, 105], GRAND_HH = [24, 40];
const POCKET_FRINGE_TOP = 0.22;  // pockets in the top part of the caverns are less likely (fraction of the band)

const SHAFTS_PER_MILLION = 14, SHAFT_LEN = [40, 130], SHAFT_R = [1.2, 2.3];
const ENTRANCE_SPACING = 300, ENTRANCE_R = 1.45, ENTRANCE_LEN = [30, 90], ENTRANCE_BREACH_STEPS = 12;  // columns between mouths; radius keeps surface openings <= 4 wide
const RAVINE_SPACING = 900, RAVINE_LEN = [70, 150], RAVINE_TOP_R = 1.5, RAVINE_MAX_R = 4.5, RAVINE_WIDEN = 0.1, RAVINE_NARROW_STEPS = 10;
const SPAWN_KEEP_OUT = 45;  // no cave mouths this close to the spawn column

const DRIP_CHANCE = 0.16, DRIP_MAX = 6, DRIP_CLEARANCE = 3;  // stalactite/stalagmite: chance per surface cell, max length, free air needed below the tip

/** Command. Carve one winding tunnel. `spec` = {x, y, dx, dy, length, rMin, rMax, turn, flat, branchP, generation, breachSteps, radiusAt}. Pushes branches onto `queue`. */
function carveWorm(ctx, rnd, noise, spec, queue) {
  const {W, ground, layers} = ctx, maxY = layers.cinder - CINDER_MARGIN;
  let {x, y, dx, dy} = spec, av = 0;
  for (let t = 0; t < spec.length; t++) {
    const wob = 0.5 + 0.5 * noise(t * RADIUS_FREQ, spec.x * 0.013 + spec.y * 0.007);
    const r = spec.radiusAt ? spec.radiusAt(t) : spec.rMin + (spec.rMax - spec.rMin) * wob;
    const roof = t < (spec.breachSteps ?? 0) ? -DEFAULT_ROOF : DEFAULT_ROOF;
    carveDisk(ctx, x, y, r, roof, maxY);
    if (t % WAYPOINT_EVERY === 0) ctx.cavePoints.push([Math.round(x), Math.round(y), r]);
    av = Math.max(-ANGULAR_LIMIT, Math.min(ANGULAR_LIMIT, (av + (rnd.next() - 0.5) * spec.turn) * ANGULAR_DAMP));
    let ndx = dx - dy * av, ndy = dy + dx * av;  // small-angle rotation, renormalised below
    ndy *= 1 - spec.flat;
    [dx, dy] = unit(ndx, ndy);
    x += dx; y += dy;
    const xi = Math.round(x);
    if (xi < EDGE_MARGIN + 2 || xi >= W - EDGE_MARGIN - 2 || y > maxY) break;
    if (t >= (spec.breachSteps ?? 0) && y - r < ground[xi] + DEFAULT_ROOF + ROOF_BOUNCE && dy < 0.3) dy = Math.abs(dy) + 0.35;  // bounce off the roof
    if ((spec.generation ?? 0) < MAX_GENERATION && rnd.chance(spec.branchP ?? 0)) {
      const side = rnd.sign(), k = rnd.range(0.7, 1.5);
      const [bx, by] = unit(dx - dy * side * k, dy + dx * side * k);
      queue.push({...spec, x, y, dx: bx, dy: by, length: Math.round((spec.length - t) * BRANCH_LENGTH), generation: (spec.generation ?? 0) + 1, breachSteps: 0});
    }
  }
}

/** Command. Run a worm and all branches it spawns (depth first, deterministic). */
function runWorm(ctx, rnd, noise, spec) {
  const queue = [spec];
  while (queue.length) carveWorm(ctx, rnd, noise, queue.pop(), queue);
}

/** Command. Grow a cellular-automata cavern in an ellipse centred on (cx, cy) with the 4-5 rule and carve it. Returns the number of carved cells. */
function carvePocket(ctx, rnd, cx, cy, hw, hh, openP) {
  const w = 2 * hw + 1, h = 2 * hh + 1;
  let a = new Uint8Array(w * h), b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x - hw) / hw, ny = (y - hh) / hh, e = nx * nx + ny * ny;
    a[y * w + x] = e < 1 && rnd.next() < openP * (1 - 0.5 * e * e) ? 1 : 0;
  }
  for (let y = hh - 2; y <= hh + 2; y++) for (let x = hw - 2; x <= hw + 2; x++) a[y * w + x] = 1;  // the centre stays open so the pocket joins its tunnel
  for (let it = 0; it < POCKET_ITERATIONS; it++) {
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const n = a[i - w - 1] + a[i - w] + a[i - w + 1] + a[i - 1] + a[i + 1] + a[i + w - 1] + a[i + w] + a[i + w + 1];
      b[i] = n >= POCKET_BORN || (a[i] === 1 && n >= POCKET_KEEP) ? 1 : 0;
    }
    [a, b] = [b, a];
  }
  const {W, tile, ground, layers} = ctx, maxY = layers.cinder - CINDER_MARGIN;
  let carved = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const wx = cx - hw + x, wy = cy - hh + y;
    if (!a[y * w + x] || wx < EDGE_MARGIN || wx >= W - EDGE_MARGIN || wy < ground[wx] + DEFAULT_ROOF || wy > maxY) continue;
    const i = wy * W + wx;
    if (tile[i] !== 0) { tile[i] = 0; carved++; }
  }
  return carved;
}

/** Command. Hang stalactites from ceilings and raise stalagmites from floors in open caves (tapered, never blocking tight tunnels). */
function growDrips(ctx, rnd) {
  const {W, tile, ground, layers} = ctx, maxY = layers.cinder - CINDER_MARGIN;
  const tick = ctx.ticker(W);
  const clearAbove = (x, y, n) => { for (let k = 1; k <= n; k++) if (tile[(y - k) * W + x] !== 0) return false; return true; };
  const clearBelow = (x, y, n) => { for (let k = 1; k <= n; k++) if (tile[(y + k) * W + x] !== 0) return false; return true; };
  for (let x = EDGE_MARGIN + 1; x < W - EDGE_MARGIN - 1; x++) {
    tick(x);
    for (let y = ground[x] + DEFAULT_ROOF + 6; y < maxY; y++) {
      const i = y * W + x, id = tile[i];
      if (!NATURAL[id]) continue;
      const hang = tile[i + W] === 0, rise = tile[i - W] === 0;
      if (!hang && !rise) continue;
      if (hash2(x, y, 977) / 4294967296 > DRIP_CHANCE) continue;
      const len = 1 + Math.floor(rnd.next() * rnd.next() * DRIP_MAX);
      if (hang && clearBelow(x, y, len + DRIP_CLEARANCE)) taper(ctx, x, y, len, 1, id);
      else if (rise && clearAbove(x, y, len + DRIP_CLEARANCE)) taper(ctx, x, y, len, -1, id);
    }
  }
}

/** Command. Place a tapered spike of tile `id` of length `len` from (x, y) in direction `dir` (+1 down, -1 up); neighbours get shorter spikes when the base is wide enough. */
function taper(ctx, x, y, len, dir, id) {
  const {W, tile} = ctx;
  for (const [ox, l] of [[0, len], [-1, len - 2], [1, len - 2]]) {
    const rootOk = SOLID[tile[y * W + x + ox]] === 1;
    if (l < 1 || !rootOk) continue;
    for (let k = 1; k <= l; k++) { const i = (y + dir * k) * W + x + ox; if (tile[i] === 0) tile[i] = id; }
  }
}

/** Command. Stage entry point. */
export function runCaves(ctx) {
  const {W, H, layers, ground} = ctx;
  const rnd = ctx.rngFor("caves"), noise = ctx.noiseFor("caves", "radius");
  const bandSpecs = [
    {...WORM_BANDS[0], y0: layers.surface + DIRT_BAND_TOP, y1: layers.cavern},
    {...WORM_BANDS[1], y0: layers.cavern, y1: layers.deep - DEEP_BAND_TOP_BACK},
    {...WORM_BANDS[2], y0: layers.deep - DEEP_BAND_TOP_BACK, y1: layers.cinder - CINDER_MARGIN},
  ];
  const total = bandSpecs.reduce((n, b) => n + Math.round((W * (b.y1 - b.y0) / MILLION) * b.density), 0) + 1;
  let done = 0;

  // 1. worm tunnels
  for (const band of bandSpecs) {
    const count = Math.round((W * (band.y1 - band.y0) / MILLION) * band.density);
    for (let n = 0; n < count; n++, done++) {
      if (done % 8 === 0) ctx.progress(0.5 * done / total);
      const [dx, dy] = unit(rnd.sign() * rnd.range(0.4, 1), rnd.range(-0.3, 0.5));
      runWorm(ctx, rnd, noise, {x: rnd.range(EDGE_MARGIN + 4, W - EDGE_MARGIN - 4), y: rnd.range(band.y0, band.y1), dx, dy,
        length: rnd.int(band.lenMin, band.lenMax), rMin: band.rMin, rMax: band.rMax, turn: band.turn, flat: band.flat, branchP: BRANCH_P});
    }
  }
  ctx.progress(0.5);

  // 2. cellular caverns at waypoints, plus grand halls
  const points = ctx.cavePoints.slice();
  for (const [px, py] of points) {
    const depthT = (py - layers.cavern) / (layers.deep - layers.cavern);
    if (py < layers.surface + DIRT_BAND_TOP || !rnd.chance(POCKET_PER_POINT * (depthT < POCKET_FRINGE_TOP ? 0.5 : 1))) continue;
    carvePocket(ctx, rnd, px, py, rnd.int(...POCKET_HW), rnd.int(...POCKET_HH), rnd.range(...POCKET_OPEN));
  }
  const halls = Math.round((W * (layers.deep - layers.cavern) / MILLION) * GRAND_HALLS_PER_MILLION);
  for (let n = 0; n < halls; n++) {
    const hh = rnd.int(...GRAND_HH);
    const cx = rnd.int(GRAND_HW[1] + EDGE_MARGIN, W - GRAND_HW[1] - EDGE_MARGIN), cy = rnd.int(layers.cavern + hh + 20, layers.deep - hh - 20);
    carvePocket(ctx, rnd, cx, cy, rnd.int(...GRAND_HW), hh, 0.5);
    ctx.cavePoints.push([cx, cy, 3]);
  }
  ctx.progress(0.7);

  // 3. vertical shafts from cave points, mouths and ravines from the surface
  const shafts = Math.round((W * (layers.deep - layers.cavern) / MILLION) * SHAFTS_PER_MILLION);
  for (let n = 0; n < shafts && ctx.cavePoints.length; n++) {
    const [px, py] = ctx.cavePoints[rnd.int(0, ctx.cavePoints.length - 1)];
    const r = rnd.range(...SHAFT_R);
    runWorm(ctx, rnd, noise, {x: px, y: py, dx: rnd.range(-0.12, 0.12), dy: rnd.sign(), length: rnd.int(...SHAFT_LEN), rMin: r, rMax: r + 0.7, turn: 0.04, flat: 0, branchP: 0});
  }
  const shoreW = ctx.meta.surfaceBiomes[0].x1 + 1;
  const surfaceSpots = (spacing, n0) => {
    const out = [];
    for (let n = 0, n1 = Math.round(W / spacing) + n0; n < n1; n++) {
      const x = rnd.int(shoreW + 20, W - shoreW - 20);
      if (Math.abs(x - ctx.spawnX) > SPAWN_KEEP_OUT && !ctx.ponds.some(p => Math.abs(p.cx - x) < p.hw + 14)) out.push(x);
    }
    return out;
  };
  for (const x of surfaceSpots(ENTRANCE_SPACING, 0)) {
    const [dx, dy] = unit(rnd.range(-0.45, 0.45), 1);
    runWorm(ctx, rnd, noise, {x, y: ground[x] - 1, dx, dy, length: rnd.int(...ENTRANCE_LEN), rMin: ENTRANCE_R, rMax: ENTRANCE_R + 1.3, turn: 0.1, flat: 0.02, branchP: BRANCH_P, breachSteps: ENTRANCE_BREACH_STEPS});
  }
  for (const x of surfaceSpots(RAVINE_SPACING, 1)) {
    runWorm(ctx, rnd, noise, {x, y: ground[x] - 1, dx: rnd.range(-0.15, 0.15), dy: 1, length: rnd.int(...RAVINE_LEN), rMin: RAVINE_TOP_R, rMax: RAVINE_MAX_R, turn: 0.04, flat: 0, branchP: 0, breachSteps: RAVINE_NARROW_STEPS,
      radiusAt: t => Math.min(RAVINE_MAX_R, RAVINE_TOP_R + Math.max(0, t - RAVINE_NARROW_STEPS) * RAVINE_WIDEN)});
  }
  ctx.progress(0.85);

  // 4. stalactites and stalagmites
  growDrips(ctx, rnd);
}
