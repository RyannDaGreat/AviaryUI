/**
 * Plan of the mall under the field stair: a lone concrete stair opening in an open field goes down, down, down (a landing every sixteen
 * steps) to a small vestibule (an old wooden door, a rusty gate with one bar gone, a shop grille half down) and into a buried two-storey
 * shopping mall that still runs: a concourse of shops on both floors, an atrium under a false skylight with a fountain and criss-cross
 * escalators, a food court two storeys high, a dark department store, a service corridor and a loading dock. Some of it is wrong: one shop
 * is a forest at night, one is a yellow room with a seam in its back wall, the far end of the lower concourse is overgrown, the loading
 * dock door opens onto rock, and the mall's lights and music wake up when you reach the atrium.
 *
 * Inspiration, synthesis: the long stair into a buried mall is the image of a liminal-horror short film (agents/reports/liminal-research.md
 * section 5); the layout, the shops, the field and everything in it are our own. No real mall is copied.
 *
 * Local frame: u runs east (+x) from the mall's west wall, v runs north (-z) from its south wall; x = x0 + u, z = zS - v. The stair comes
 * from the south: its head is in the field south of the mall, and it descends northward to the vestibule against the south wall.
 */
import {hash3} from "../../noise.js";
import {SEA} from "../../constants.js";
import {BIOME} from "../../biomes.js";
import {plansOverlapping} from "../../structures.js";

/**
 * The mall's dimensions in blocks (local u, v ranges are inclusive). STOREY is one floor slab plus six rows of air. Shops are SHOP_W wide
 * between the food court (west) and the department store (east), one row south and one north of the concourse.
 */
export const M = {
  W: 96, D: 42, STOREY: 7, AIR: 6,
  FOOD: [1, 17], SHOPS: [18, 77], ANCHOR: [78, 94], SHOP_W: 10,
  SOUTH: [1, 12], CONCOURSE: [13, 24], NORTH: [25, 37], SERVICE: [38, 40],
  ATRIUM: {u: [38, 57], v: [15, 22]}, // two-block balconies stay on the upper floor in front of the shops
  ENTRY: [45, 50], // the gap in the upper south shop row through which the vestibule opens onto the concourse
  DOOR: [47, 49], // the mall's south door (3 wide) behind the vestibule
};
/** The stair: half its inner width, rows of head room over a tread, steps between landings, a landing's length, and steps between ceiling lights. */
export const STAIR = {HALF: 1, HEAD: 4, FLIGHT: 16, LANDING: 3, LIGHT_EVERY: 8};
/** The vestibule between the stair and the mall: length (blocks of z) and half width. */
export const VEST = {LEN: 7, HALF: 2};
/** Rock over the mall's roof at its shallowest (blocks): sets how deep the mall lies and so how long the stair is. */
export const COVER = 30;
/** The longest stair (blocks of z, landings included) a site may have: a very high stair head over a low mall would leave the site's cell. */
export const MAX_RUN = 160;
/** The site grid: at most one mall per cell of CELL blocks (a multiple of 16); a mall is rare. Tries for a site in a cell, and the ground samples' spacing. */
export const CELL = 3072, TRIES = 80, SAMPLE = 16;
/** The field round the stair head must be this flat (most height difference over a square of this half size), and this far over the sea. */
export const FLAT_HALF = 3, FLAT_RISE = 2, DRY = 3;
/** The field spot: this many blocks south of the head, looking at the opening (its ground height is read when the site is found). */
export const FIELD_SPOT = FLAT_HALF + 4;
/** The stair spot looks this many steps down the flight below its landing, pitched this far down (radians; the flight falls at 45 degrees). */
const STAIR_LOOK = 5, STAIR_PITCH = -0.5;
/** The stair stands alone: no village, town, tower, ruin or shrine (structures.js kinds) within this many blocks of the head. The site search
 *  also runs on the main thread (any sitesAt asks every kind of a cell), so kinds whose planners are dear to ask are left out: camps (about
 *  0.3 s a question), libraries and cities (tens to hundreds of ms cold, and rare in grassland); also the lantern shrines (lshrine), which
 *  stand every few dozen blocks over the grasslands, and farms, which belong in fields. Measured with agents/.scratchpad/voxel_liminal/kindcost*.mjs. */
export const ALONE = 32, SURFACE_KINDS = ["village", "tower", "ruin", "shrine", "town"];
/** A cell gives up after this many good fields that all have a structure near (it is settled country): a town question costs up to ~70 ms cold. */
export const ALONE_TRIES = 2;
/** The stair stands in a field (owner: "the staircase in the middle of the field"): open grass biomes only, and the ground this far round the
 *  head (blocks, sampled every FIELD_STEP) rises at most FIELD_RISE, so no cliff, ridge or wood stands over it. */
export const FIELD_BIOMES = [BIOME.FLATS, BIOME.SAVANNA, BIOME.BLOOM], FIELD_HALF = 12, FIELD_STEP = 4, FIELD_RISE = 8;
/** Shop kinds, and the fixed kinds of some lots (floor, row, index): the forest and the yellow room on the lower north row, the arcade on the lower south row. */
export const SHOP_KINDS = ["clothes", "shoes", "toys", "electronics", "showroom", "empty", "music", "cafe", "flooded", "empty"];
export const FIXED_SHOPS = {"0:n:1": "yellow", "0:n:4": "forest", "0:s:2": "arcade"};

/**
 * Pure function. The number of steps from the vestibule floor (yU, the upper floor) up to the field at yg, and the z offset of step k (1..n)
 * from the stair's first step (landings add LANDING blocks every FLIGHT steps).
 *
 * @example stairRun(40, 80).steps // 40
 * @example stairRun(40, 80).at(1) // 0
 * @example stairRun(40, 80).at(17) // 19
 */
export function stairRun(yU, yg) {
  const steps = yg - yU;
  return {steps, at: k => k - 1 + Math.floor((k - 1) / STAIR.FLIGHT) * STAIR.LANDING, length: steps + Math.floor((steps - 1) / STAIR.FLIGHT) * STAIR.LANDING};
}

/**
 * Pure function. The floors of a site from its upper floor yU: lower slab, upper slab, roof.
 *
 * @example floors(50) // {yL: 43, yU: 50, yR: 57}
 */
export const floors = yU => ({yL: yU - M.STOREY, yU, yR: yU + M.STOREY});

/**
 * Pure function. The kind of a shop lot.
 *
 * @param {number} seed @param {number} floor - 0 lower, 1 upper @param {string} row - "s" or "n" @param {number} i - lot index (0 west)
 * @returns {string}
 * @example shopKind(1, 0, "n", 4) // "forest"
 */
export function shopKind(seed, floor, row, i) {
  return FIXED_SHOPS[`${floor}:${row}:${i}`] ?? SHOP_KINDS[hash3(seed, floor * 31 + i, row === "n" ? 1 : 2, 9177) % SHOP_KINDS.length];
}

/**
 * Query (reads the terrain). The lowest ground over a rectangle and whether it is all dry land with no canyon or landmark, sampled every SAMPLE blocks.
 *
 * @returns {number|null} the lowest surface y, or null when the rectangle is not a site
 */
function lowestDry(gen, xa, za, xb, zb) {
  let low = Infinity;
  for (let z = za; z <= zb; z += SAMPLE) for (let x = xa; x <= xb; x += SAMPLE) {
    const p = gen.profile(x, z);
    if (p.h < SEA + DRY || p.canF > 0 || p.lm) return null;
    low = Math.min(low, gen.surfaceY(x, z));
  }
  return low;
}

/**
 * Query (reads the terrain). Whether the ground round a stair head is an open, flat enough field, and its ground height there.
 * @returns {number|null}
 */
function flatHead(gen, hx, hz) {
  if (!FIELD_BIOMES.includes(gen.profile(hx, hz).biome)) return null;
  /** Whether the ground over a square (half size, sample step) stays within `limit` of level; stops at the first sample that breaks it (the search is paid on the main thread once per cell). */
  const level = (half, step, limit) => {
    let lo = Infinity, hi = -Infinity;
    for (let dz = -half; dz <= half; dz += step) for (let dx = -half; dx <= half; dx += step) {
      const y = gen.surfaceY(hx + dx, hz + dz); lo = Math.min(lo, y); hi = Math.max(hi, y);
      if (hi - lo > limit) return false;
    }
    return true;
  };
  return level(FLAT_HALF, 1, FLAT_RISE) && level(FIELD_HALF, FIELD_STEP, FIELD_RISE) ? gen.surfaceY(hx, hz) : null;
}

/**
 * Query (reads the terrain). A site with its stair head at (hx, hz) as far as the ground goes (field, dry land, depth), before the check
 * that no structure stands near: the mall north of it, deep enough that COVER rows of rock lie over its roof.
 *
 * @returns {object|null} {x, z, x0, zS, hx, hz, yg, yf, yU, steps, box, seed}
 */
function fieldSite(gen, seed, hx, hz) {
  const yg = flatHead(gen, hx, hz);
  if (yg === null) return null;
  const x0 = hx - M.W / 2, far = hz - VEST.LEN - 1 - MAX_RUN - M.D + 1; // the ground is read once over the longest stair's rectangle, so the depth needs no second pass
  const low = lowestDry(gen, x0, far, x0 + M.W - 1, hz);
  if (low === null) return null;
  const yU = Math.min(low, yg) - COVER - M.STOREY, run = stairRun(yU, yg);
  if (run.length > MAX_RUN) return null;
  const zS = hz - VEST.LEN - 1 - run.length, {yL} = floors(yU);
  return {x: hx, z: zS - M.D / 2, x0, zS, hx, hz, yg, yf: gen.surfaceY(hx, hz + FIELD_SPOT), yU, steps: run.steps, seed, box: [x0 - 1, zS - M.D, x0 + M.W, hz + FLAT_HALF + 1, yL - 1, yg + 8]};
}

/**
 * Query (reads the terrain). The site of a cell: the first of TRIES spots in the middle half of the cell that is a site.
 */
export function pickSite(seed, ix, iz, rnd, gen) {
  for (let t = 0, checked = 0; t < TRIES && checked < ALONE_TRIES; t++) {
    const hx = ix * CELL + CELL / 4 + Math.floor(rnd() * CELL / 2), hz = iz * CELL + CELL / 4 + Math.floor(rnd() * CELL / 2);
    const s = fieldSite(gen, seed, hx, hz);
    if (!s) continue;
    checked++;
    if (alone(gen, hx, hz)) return s;
  }
  return null;
}

/** Query (reads the terrain and the structure plans). Whether no surface structure stands within ALONE blocks of a stair head. */
const alone = (gen, hx, hz) => !SURFACE_KINDS.some(k => plansOverlapping(gen, k, [hx - ALONE, hz - ALONE, hx + ALONE, hz + ALONE]).length);

/** Query (reads the terrain). A site with its stair head at (hx, hz), or null: a field site with no structure near. */
export const siteAt = (gen, seed, hx, hz) => { const s = fieldSite(gen, seed, hx, hz); return s && alone(gen, hx, hz) ? s : null; };

/** Pure function. World x, z of a local (u, v) of a site. @example toXZ({x0: 100, zS: 50}, 3, 4) // [103, 46] */
export const toXZ = (site, u, v) => [site.x0 + u, site.zS - v];

/**
 * Pure function. The light banks that wake (the concourse panels of both floors and the food court's), each a list of [x, y, z], ordered
 * outward from the atrium, so they switch on in a wave.
 *
 * @param {object} site
 * @returns {number[][][]}
 */
export function lightBanks(site) {
  const {yU, yR} = floors(site.yU), cells = [];
  const inAtrium = u => u >= M.ATRIUM.u[0] && u <= M.ATRIUM.u[1];
  for (let u = M.SHOPS[0] + 2; u <= M.SHOPS[1]; u += 4) for (const v of [16, 21]) {
    if (!inAtrium(u)) cells.push([u, yU, v]); // lower concourse ceiling (the underside of the upper slab)
    if (!inAtrium(u)) cells.push([u, yR, v]); // upper concourse ceiling
  }
  for (let u = M.FOOD[0] + 3; u <= M.FOOD[1] - 1; u += 4) for (let v = 4; v <= 34; v += 6) cells.push([u, yR, v]);
  const mid = (M.ATRIUM.u[0] + M.ATRIUM.u[1]) / 2, BANK = 8;
  const banks = new Map();
  for (const [u, y, v] of cells) { const k = Math.floor(Math.abs(u - mid) / BANK); if (!banks.has(k)) banks.set(k, []); banks.get(k).push([site.x0 + u, y, site.zS - v]); }
  return [...banks.keys()].sort((a, b) => a - b).map(k => banks.get(k));
}

/**
 * Pure function. The stair spot [x, y, z, yaw, pitch, focus]: on the landing nearest halfway down, looking down the next flight (north,
 * pitched down the slope), with a point STAIR_LOOK steps further down as the thing to see (the Places arrival check needs it: the tunnel
 * is too narrow for an open view).
 *
 * @example stairSpot({hx: 10, yU: 0, yg: 50, zS: 100, steps: 50}).slice(0, 5) // [10.5, 33, 144.5, 0, -0.5]
 */
function stairSpot(site) {
  const run = stairRun(site.yU, site.yg), z1 = site.zS + VEST.LEN + 1, F = STAIR.FLIGHT;
  const k = Math.max(F, Math.min(Math.round(site.steps / 2 / F) * F, Math.floor((site.steps - 1) / F) * F)); // a landing: a whole flight, below the top step
  const x = site.hx + 0.5, low = k - STAIR_LOOK;
  return [x, site.yU + k + 1, z1 + run.at(k) + 2 + 0.5, 0, STAIR_PITCH, {at: [x, site.yU + low + 2, z1 + run.at(low) + 0.5], size: 2}];
}

/**
 * Pure function. The standing spots of a site [x, y, z, yaw] (yaw 0 looks toward -z, north): the field by the stair head, the stair, the
 * atrium (on the lower floor, looking at the fountain), the food court, the forest shop, the service corridor.
 *
 * @example spots({x0: 0, zS: 100, hx: 48, hz: 150, yU: 10, yg: 60, yf: 59, steps: 50}).atrium // [48.5, 4, 87.5, 0]
 * @example spots({x0: 0, zS: 100, hx: 48, hz: 150, yU: 10, yg: 60, yf: 59, steps: 50}).field // [48.5, 60, 157.5, 0]
 */
export function spots(site) {
  const {yL} = floors(site.yU), at = (u, y, v, yaw) => [site.x0 + u + 0.5, y, site.zS - v + 0.5, yaw];
  return {
    field: [site.hx + 0.5, site.yf + 1, site.hz + FIELD_SPOT + 0.5, 0],
    stair: stairSpot(site),
    atrium: at(48, yL + 1, 13, 0),
    lower: at(30, yL + 1, 18, -Math.PI / 2),
    food: at(20, yL + 1, 18, Math.PI / 2),
    forest: at(62, yL + 1, 24, 0),
    service: at(40, yL + 1, 39, Math.PI / 2),
  };
}
