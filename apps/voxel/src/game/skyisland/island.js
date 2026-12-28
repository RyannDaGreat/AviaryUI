/**
 * The body of a sky island: a rocky cone with hanging roots under a grassy top, fenced along the rim, with a town on the big kind (plaza, houses,
 * a lighthouse, gardens, an orchard) and a hut and a tree on the small kind. Pure generation: the same site always gives the same island.
 *
 * Local frame: local (0, 0, 0) is the middle of the top surface, the top surface block row is y = 0 (grass, a cell fills [0, 1] in y, so you stand at y = 1),
 * x and z run in blocks from the middle. Everything is built into a `VoxelGrid` (assembly/grid.js).
 */
import {VoxelGrid} from "../assembly/grid.js";
import {ID} from "../blocks.js";
import {makeNoise, rng, smoothstep, hash3, rand01} from "../noise.js";

/** Fraction of the radius that is dead flat (the town stands on it); the rim beyond undulates by up to one block. */
const FLAT_FRACTION = 0.8, RIM_END_FRACTION = 0.97;
/** Depth of the cone as a fraction of the radius, how sharply it narrows, and the noise on the underside (blocks). */
const DEPTH_FRACTION = 0.85, TAPER = 0.9, UNDERSIDE_NOISE = 2, MIN_THICK = 2;
/** The island's outline wobbles by this fraction of the radius. */
const OUTLINE_WOBBLE = 0.07;
/** Dirt layers under the grass. */
const DIRT_LAYERS = 3;
/** Noise scales (blocks) of the rock mix, and the thresholds that pick gravel pockets, mossy patches and ore. */
const ROCK_SCALE = 4, GRAVEL_BELOW = -0.55, MOSS_ABOVE = 0.35, MOSS_DEPTH = 9, ORE_CHANCE = 0.012;
/** Hanging roots: chance per underside cell, and the length range (blocks). Water drips fall from a few of the cells. */
const ROOT_CHANCE = 0.07, ROOT_MIN = 2, ROOT_RANGE = 6, DRIP_STEP = 11;
/** Town plan: slots around the plaza (the ring is split into this many), the ring radius for houses and the lighthouse, plaza radius, well ring radii. */
const SLOTS = 8, HOUSE_RING = 12.5, LIGHTHOUSE_RING = 18, PLAZA_RADIUS = 5.5, WELL_INNER = 1.5, WELL_OUTER = 2.5;
/** Slots: 0 the lighthouse, 4 the garden, 7 the orchard, the rest houses. */
const SLOT_LIGHTHOUSE = 0, SLOT_GARDEN = 4, SLOT_ORCHARD = 7;
/** House sizes (width across the front, depth), wall height, and gnome shops by house. */
const HOUSE_SIZES = [[7, 5], [5, 5], [7, 5], [5, 6], [7, 5]], WALL_HEIGHT = 3;
const SHOPS = ["bakery", "lamps", "grocer", "toys", "smith", "maps"];
/** Lighthouse: outer radius, wall thickness, height of the shaft (to the lamp floor), and band height (stripes). */
const TOWER_RADIUS = 3.2, TOWER_WALL = 1.1, TOWER_HEIGHT = 14, BAND = 3;
/** Cells around the tower's middle that hold the spiral steps (Chebyshev distance 1), in climbing order. */
const SPIRAL = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
/** Gate in the fence at the climbable chain: half width (blocks) and the pillars' offset from the middle. */
const GATE_HALF = 1.6, PILLAR_OFFSET = 2.6, PILLAR_HEIGHT = 3;
/** Flowers: chance per free flat cell. */
const FLOWER_CHANCE = 0.05;
/** The mast of an island: height (blocks), the width of the sail beside it, the first cloth row, how far out from the middle it stands (share of the radius), and the angles tried. */
const MAST_HEIGHT = 9, SAIL_WIDTH = 2, SAIL_BOTTOM = 3, MAST_RING = 0.62, MAST_TRIES = 12, MAST_STEP = 0.5;
/** Small islands: smallest radius that carries a hut. */
const HUT_MIN_RADIUS = 10;
/** Fence height above the surface and tree trunk height range. */
const TRUNK_MIN = 4, TRUNK_RANGE = 2, CANOPY = 2;

/** Query. Block id by key; throws for a key that is not a block, so a typo fails loudly. */
const id = key => { const v = ID[key]; if (v === undefined) throw new Error(`skyisland: no block "${key}"`); return v; };

/** Pure function. Cell distance. @example dist2d(3, 4) // 5 */
const dist2d = (x, z) => Math.hypot(x, z);

/**
 * Command. Builds an island.
 *
 * @param {object} site - from layout.js (seed, big, radius, chains)
 * @param {{mast?: boolean}} [o] - `mast: false` leaves the mast and sail out (the island as it was before they were added; tests compare the two)
 * @returns {{grid: VoxelGrid, npcs: Array<{x: number, y: number, z: number, shop: string|null}>, drips: number[][], attach: number[][], radius: number}}
 *   `attach`: local point where each chain meets the island (same order as `site.chains`); `drips`: local points under the rock where water falls from
 */
export function buildIsland(site, {mast = true} = {}) {
  const R = site.radius, rand = rng(site.seed), noise = makeNoise(site.seed, "island");
  const reach = Math.ceil(R * (1 + OUTLINE_WOBBLE)) + 1;
  const depthMax = Math.ceil(R * DEPTH_FRACTION + UNDERSIDE_NOISE + ROOT_MIN + ROOT_RANGE) + 2;
  const grid = new VoxelGrid(VoxelGrid.yOffsetFor(-depthMax));
  const surface = new Map();  // "x,z" -> top row of the island there
  const key = (x, z) => `${x},${z}`;

  /** Pure-ish: how far inside the outline a cell is (0 middle, 1 edge). */
  const rimOf = (x, z) => {
    const d = dist2d(x, z), a = Math.atan2(z, x);
    return d / (R * (1 + OUTLINE_WOBBLE * noise.n2(Math.cos(a) * 1.3, Math.sin(a) * 1.3)));
  };
  const heightOf = (x, z, rr) => rr < FLAT_FRACTION ? 0 : Math.round(smoothstep(FLAT_FRACTION, RIM_END_FRACTION, rr) * (1.4 * noise.n2(x / 6, z / 6) + 0.3));
  const put = (x, y, z, block) => grid.set(x, y, z, typeof block === "string" ? id(block) : block);
  const topOf = (x, z) => surface.get(key(x, z));

  // ---- the rock ----
  const drips = [];
  for (let x = -reach; x <= reach; x++) for (let z = -reach; z <= reach; z++) {
    const rr = rimOf(x, z);
    if (rr > 1) continue;
    const ht = heightOf(x, z, rr);
    const body = R * DEPTH_FRACTION * Math.pow(Math.max(0, 1 - rr * rr), TAPER) + UNDERSIDE_NOISE * noise.n2(x / 5 + 9, z / 5);
    const bottom = Math.min(ht - MIN_THICK, -Math.round(body));
    surface.set(key(x, z), ht);
    for (let y = bottom; y <= ht; y++) put(x, y, z, rockAt(noise, rand, x, y, z, ht, rr));
    if (rand() < ROOT_CHANCE && rr < 0.95) {
      const length = ROOT_MIN + Math.floor(rand() * ROOT_RANGE);
      for (let k = 1; k <= length; k++) put(x, bottom - k, z, "hanging_roots");
    }
    if ((x * 7 + z * 13) % DRIP_STEP === 0 && rr < 0.9) drips.push([x + 0.5, bottom, z + 0.5]);
  }

  // ---- the gate: where the climbable chain leaves the island ----
  const climbIndex = site.chains.findIndex(c => c.climb);
  const gateAngle = climbIndex >= 0 ? site.chains[climbIndex].angle : null;
  const attach = site.chains.map(c => [...c.attach]);
  const gateDir = gateAngle === null ? null : [Math.cos(gateAngle), Math.sin(gateAngle)];
  const gateOffset = (x, z) => gateDir ? x * -gateDir[1] + z * gateDir[0] : Infinity;  // sideways distance from the gate's axis
  const gateAlong = (x, z) => gateDir ? x * gateDir[0] + z * gateDir[1] : -Infinity;
  if (gateDir) {
    let edge = R * 1.1;
    while (edge > 0 && rimOf(Math.round(gateDir[0] * edge), Math.round(gateDir[1] * edge)) > 1) edge -= 0.25;
    const x = Math.round(gateDir[0] * edge), z = Math.round(gateDir[1] * edge), ht = topOf(x, z) ?? 0;
    // the first link's middle sits a little past the edge, its top level with the grass
    attach[climbIndex] = [gateDir[0] * (edge + 0.6), ht + 0.8, gateDir[1] * (edge + 0.6)];
    for (const side of [-1, 1]) {
      const px = Math.round(gateDir[0] * (edge - 0.5) - gateDir[1] * side * PILLAR_OFFSET), pz = Math.round(gateDir[1] * (edge - 0.5) + gateDir[0] * side * PILLAR_OFFSET);
      const ph = topOf(px, pz);
      if (ph === undefined) continue;
      for (let k = 1; k <= PILLAR_HEIGHT; k++) put(px, ph + k, pz, "basalt_brick");
      put(px, ph + PILLAR_HEIGHT + 1, pz, "lantern");
    }
  }
  // brackets of the chains that hold the island from below
  site.chains.forEach((c, i) => {
    if (c.climb) return;
    const [ax, ay, az] = attach[i], x = Math.round(ax), y = Math.round(ay), z = Math.round(az);
    for (let dx = -1; dx <= 0; dx++) for (let dz = -1; dz <= 0; dz++) for (let dy = -1; dy <= 0; dy++) put(x + dx, y + dy, z + dz, "basalt_brick");
  });

  // ---- the fence along the rim ----
  for (const [k, ht] of surface) {
    const [x, z] = k.split(",").map(Number);
    const outside = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !surface.has(key(x + dx, z + dz)));
    if (!outside) continue;
    if (Math.abs(gateOffset(x, z)) <= GATE_HALF && gateAlong(x, z) > R * 0.5) continue;
    put(x, ht + 1, z, "fence");
  }

  // ---- what stands on top ----
  const town = {npcs: [], occupied: new Set(), put, topOf, key, rand, noise, R, grid};
  if (site.big) buildTown(town, gateAngle); else buildHut(town, gateAngle);
  scatterFlowers(town);
  if (mast) rig(town, gateAngle); // last, and only into air: it adds to what the island always had, so saved edits (cell keyed, applied on top) mean the same as before

  return {grid, npcs: town.npcs, drips, attach, radius: R};
}

/** Pure function of its inputs (and the shared random generator). The block of a rock cell: grass on top, dirt below it, then stone with gravel pockets, mossy patches near the rim and a little ore. */
function rockAt(noise, rand, x, y, z, ht, rr) {
  const depth = ht - y;
  if (depth === 0) return ID.grass;
  if (depth <= DIRT_LAYERS) return ID.dirt;
  const v = noise.n3(x / ROCK_SCALE, y / ROCK_SCALE, z / ROCK_SCALE);
  if (v < GRAVEL_BELOW) return ID.gravel;
  if (v > MOSS_ABOVE && depth < MOSS_DEPTH && rr > 0.7) return ID.mossy_brick;
  if (rand() < ORE_CHANCE) return ID.iron_ore;
  return ID.stone;
}

/** Command. Marks cells (a rectangle in local x and z) as used so later pieces keep clear of them; false when any is already used. */
function claim(town, x0, z0, x1, z1) {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (town.occupied.has(town.key(x, z))) return false;
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) town.occupied.add(town.key(x, z));
  return true;
}

/** Pure function. The unit step (cardinal) from a point toward the origin, along the axis it is farther out on. @example towardMiddle(10, 3) // [-1, 0] */
export const towardMiddle = (x, z) => Math.abs(x) >= Math.abs(z) ? [-Math.sign(x) || 1, 0] : [0, -Math.sign(z) || 1];

/** Command. The town of a big island. */
function buildTown(town, gateAngle) {
  const {put, R} = town;
  // plaza
  for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) {
    const d = dist2d(x, z);
    if (d <= PLAZA_RADIUS) { put(x, 0, z, (x + z) % 2 ? "stone_brick" : "polished"); town.occupied.add(town.key(x, z)); }
    if (d >= WELL_INNER && d <= WELL_OUTER) put(x, 1, z, "chalk_brick");
  }
  for (let k = 1; k <= 3; k++) put(0, k, 0, "basalt_brick");
  put(0, 4, 0, "lantern");
  const slotPoint = (slot, ring) => { const a = slot / SLOTS * Math.PI * 2 + 0.3; return [Math.round(Math.cos(a) * ring), Math.round(Math.sin(a) * ring)]; };
  let houseNo = 0, shopNo = 0;
  const doors = [];
  for (let slot = 0; slot < SLOTS; slot++) {
    if (slot === SLOT_LIGHTHOUSE) { const [x, z] = slotPoint(slot, LIGHTHOUSE_RING); lighthouse(town, x, z); continue; }
    if (slot === SLOT_GARDEN) { const [x, z] = slotPoint(slot, HOUSE_RING); garden(town, x, z); continue; }
    if (slot === SLOT_ORCHARD) { const [x, z] = slotPoint(slot, HOUSE_RING); orchard(town, x, z); continue; }
    const [x, z] = slotPoint(slot, HOUSE_RING), [w, d] = HOUSE_SIZES[houseNo % HOUSE_SIZES.length];
    const door = house(town, x, z, w, d, houseNo, SHOPS[shopNo % SHOPS.length]);
    if (door) { doors.push(door); shopNo++; }
    houseNo++;
  }
  // gravel paths from every door to the plaza
  for (const [dx, dz] of doors) {
    const steps = Math.ceil(dist2d(dx, dz));
    for (let s = 0; s <= steps; s++) {
      const x = Math.round(dx * (1 - s / steps)), z = Math.round(dz * (1 - s / steps));
      if (dist2d(x, z) > PLAZA_RADIUS && town.topOf(x, z) === 0 && !town.occupied.has(town.key(x, z))) put(x, 0, z, "gravel");
    }
  }
  // two gnomes in the plaza
  town.npcs.push({x: 2.5, y: 1, z: 3.5, shop: null}, {x: -3.5, y: 1, z: -2.5, shop: null});
  // a few trees on the rim zone, away from the gate
  const treeCount = Math.round(R / 4);
  for (let i = 0; i < treeCount; i++) {
    const a = town.rand() * Math.PI * 2, d = R * (0.7 + 0.1 * town.rand()), x = Math.round(Math.cos(a) * d), z = Math.round(Math.sin(a) * d);
    if (gateAngle !== null && Math.cos(a - gateAngle) > 0.9) continue;
    tree(town, x, z, town.rand() < 0.2);
  }
}

/** Command. A house: floor, walls, windows, a doorway, a gabled roof of stepped shingles, a chimney, a lantern and some furniture. Returns the cell outside the door, or null when the plot is taken. */
function house(town, cx, cz, w, d, number, shop) {
  const {put} = town, hw = (w - 1) / 2;
  const front = towardMiddle(cx, cz), across = [-front[1], front[0]], back = [-front[0], -front[1]];
  const cell = (u, v) => [cx + across[0] * u + back[0] * v, cz + across[1] * u + back[1] * v];
  const corners = [cell(-hw - 1, -1), cell(hw + 1, d)];
  if (!claim(town, Math.min(corners[0][0], corners[1][0]), Math.min(corners[0][1], corners[1][1]), Math.max(corners[0][0], corners[1][0]), Math.max(corners[0][1], corners[1][1]))) return null;
  const palette = ["plaster_white", "plaster_yellow", "plaster_pink", "plaster_teal", "plaster_orange"], wall = palette[number % palette.length];
  const roof = ["shingle_red", "shingle_blue", "shingle_green"][number % 3];
  for (let u = -hw; u <= hw; u++) for (let v = 0; v < d; v++) {
    const [x, z] = cell(u, v), edge = Math.abs(u) === hw || v === 0 || v === d - 1, post = Math.abs(u) === hw && (v === 0 || v === d - 1);
    put(x, 0, z, "oak_planks");
    for (let y = 1; y <= WALL_HEIGHT; y++) {
      const doorway = u === 0 && v === 0 && y <= 2, window = y === 2 && !doorway && (((v === 0) && Math.abs(u) === hw - 1) || (Math.abs(u) === hw && v === Math.floor(d / 2)) || (v === d - 1 && u === 0));
      if (post) put(x, y, z, "oak_log");
      else if (!edge || doorway) put(x, y, z, 0);
      else put(x, y, z, window ? "glass" : wall);
    }
  }
  // roof: layer k covers |u| from hw - k to hw + 1 - k; gable ends are filled under it
  for (let k = 0; hw + 1 - k >= 0; k++) for (let v = 0; v < d; v++) for (let u = -hw - 1; u <= hw + 1; u++) {
    const a = Math.abs(u), [x, z] = cell(u, v);
    if (a >= Math.max(0, hw - k) && a <= hw + 1 - k) put(x, WALL_HEIGHT + 1 + k, z, roof);
    else if (a < hw - k && (v === 0 || v === d - 1)) put(x, WALL_HEIGHT + 1 + k, z, wall);
  }
  const [chx, chz] = cell(hw - 1, d - 2);
  for (let y = WALL_HEIGHT + 1; y <= WALL_HEIGHT + hw + 3; y++) put(chx, y, chz, "red_brick");
  const [lx, lz] = cell(-hw + 1, d - 2); put(lx, 1, lz, "lantern");
  const [fx, fz] = cell(hw - 1, d - 2); void fx; void fz;
  const [bx, bz] = cell(-hw + 1, 1); put(bx, 1, bz, number % 2 ? "barrel" : "crate");
  const [wx, wz] = cell(hw - 1, 1); put(wx, 1, wz, number % 2 ? "crate" : "workbench");
  const [ox, oz] = cell(0, -1), [gx, gz] = cell(0, 1);
  town.npcs.push({x: gx + 0.5, y: 1, z: gz + 0.5, shop});
  return [ox, oz];
}

/** Query. Whether the cells of a mast at (x, z) and of its sail (SAIL_WIDTH cells along +x, the mast's height) are all air, with one cell of room either side of the sail. */
function airAround(grid, x, z) {
  for (let dx = -1; dx <= SAIL_WIDTH + 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let y = 1; y <= MAST_HEIGHT; y++) if (grid.get(x + dx, y, z + dz) !== 0) return false;
  return true;
}

/**
 * Command. The island's mast, sail and helm: a log mast with white cloth beside it and a ship's helm at its foot, on the flat top at the side away from the gate (the first place found by turning either way
 * where the ground is flat and every cell of the mast and the sail is air). Run after everything else is built, so it never changes a cell the island used before.
 * The cloth is blocks like any other: breaking it takes away wind (skyisland/sway.js reads it). Nothing is built when no such place is left.
 */
function rig(town, gateAngle) {
  const {put, R} = town, base = gateAngle === null ? 0 : gateAngle + Math.PI;
  for (let k = 0; k < MAST_TRIES; k++) {
    const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * MAST_STEP, x = Math.round(Math.cos(a) * R * MAST_RING), z = Math.round(Math.sin(a) * R * MAST_RING);
    const flat = [-1, 0, 1].every(dz => { for (let dx = -1; dx <= SAIL_WIDTH + 1; dx++) if (town.topOf(x + dx, z + dz) !== 0) return false; return true; });
    if (!flat || !airAround(town.grid, x, z)) continue;
    for (let y = 1; y <= MAST_HEIGHT; y++) put(x, y, z, "oak_log");
    for (let dx = 1; dx <= SAIL_WIDTH; dx++) for (let y = SAIL_BOTTOM; y < MAST_HEIGHT; y++) put(x + dx, y, z, "fluff_white");
    put(x - 1, 1, z, "ship_helm"); // the island's wheel, at the foot of the mast: right click takes it (skyisland/sway.js)
    return;
  }
}

/** Command. The lighthouse: a banded round tower with a spiral of steps inside, a lamp room of glass and a slate cap. */
function lighthouse(town, cx, cz) {
  const {put} = town, reach = Math.ceil(TOWER_RADIUS) + 1;
  claim(town, cx - reach, cz - reach, cx + reach, cz + reach);
  const lampFloor = TOWER_HEIGHT + 1;
  for (let x = -reach; x <= reach; x++) for (let z = -reach; z <= reach; z++) {
    const d = dist2d(x, z), wx = cx + x, wz = cz + z;
    if (d > TOWER_RADIUS) continue;
    const wall = d >= TOWER_RADIUS - TOWER_WALL;
    put(wx, 0, wz, "basalt_brick");
    for (let y = 1; y <= TOWER_HEIGHT; y++) {
      const band = Math.floor((y - 1) / BAND) % 2 ? "red_brick" : "chalk_brick";
      const doorway = y <= 2 && wall && x > 0 && Math.abs(z) <= 0;
      const slit = y % 6 === 4 && wall && (Math.abs(x) <= 0 || Math.abs(z) <= 0);
      put(wx, y, wz, !wall || doorway ? 0 : slit ? "glass" : band);
    }
    put(wx, lampFloor, wz, x === 0 && z === 0 ? 0 : "basalt_brick");
    // lamp room: glass ring and a lit centre
    if (wall) for (let y = lampFloor + 1; y <= lampFloor + 3; y++) put(wx, y, wz, y === lampFloor + 1 && (Math.abs(x) + Math.abs(z)) % 2 ? "fence" : "glass");
    if (d <= TOWER_RADIUS + 0.6) put(wx, lampFloor + 4, wz, wall ? "slate_tile" : "slate_tile");
  }
  put(cx, lampFloor + 1, cz, "window_lit"); put(cx, lampFloor + 2, cz, "window_lit"); put(cx, lampFloor + 3, cz, "lantern");
  for (let k = 0; k < TOWER_HEIGHT; k++) { const [sx, sz] = SPIRAL[k % SPIRAL.length]; put(cx + sx, 1 + k, cz + sz, "oak_planks"); }
  // the doorway cells need a clear step in
  put(cx + Math.round(TOWER_RADIUS) + 1, 0, cz, "stone_brick");
  put(cx + Math.round(TOWER_RADIUS) + 1, 1, cz, "lantern");
}

/** Command. A fenced garden of crops. */
function garden(town, cx, cz) {
  const {put} = town, w = 8, d = 6;
  if (!claim(town, cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2)) return;
  const crops = ["crop_wheat", "crop_cabbage", "crop_sunflower", "crop_wheat"];
  for (let x = -w / 2; x <= w / 2; x++) for (let z = -d / 2; z <= d / 2; z++) {
    const wx = cx + x, wz = cz + z, border = Math.abs(x) === w / 2 || Math.abs(z) === d / 2;
    if (border) { if (!(x === 0 && z === d / 2)) put(wx, 1, wz, "fence"); continue; }
    put(wx, 0, wz, "tilled");
    put(wx, 1, wz, crops[(x + w / 2) % crops.length]);
  }
  put(cx + w / 2 - 1, 1, cz - d / 2 + 1, "hay_bale"); put(cx + w / 2 - 1, 2, cz - d / 2 + 1, "hay_bale");
}

/** Command. A small orchard: a few trees in a row. */
function orchard(town, cx, cz) {
  claim(town, cx - 5, cz - 5, cx + 5, cz + 5);
  for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3], [0, 0]]) tree(town, cx + dx, cz + dz, town.rand() < 0.5);
}

/** Command. A tree: trunk and a rounded crown. */
function tree(town, x, z, blossom) {
  const {put} = town, ground = town.topOf(x, z);
  if (ground === undefined || town.occupied.has(town.key(x, z))) return;
  const trunk = TRUNK_MIN + Math.floor(town.rand() * TRUNK_RANGE), leaf = blossom ? "blossom_leaves" : "oak_leaves";
  for (let y = 1; y <= trunk; y++) put(x, ground + y, z, "oak_log");
  for (let dx = -CANOPY; dx <= CANOPY; dx++) for (let dz = -CANOPY; dz <= CANOPY; dz++) for (let dy = -1; dy <= CANOPY - 1; dy++) {
    if (Math.hypot(dx, dz, dy * 1.3) > CANOPY + 0.4 || (dx === 0 && dz === 0 && dy < 0)) continue;
    const wx = x + dx, wz = z + dz;
    if (town.topOf(wx, wz) === undefined) continue;
    if (town.grid.get(wx, ground + trunk + dy, wz) === 0) put(wx, ground + trunk + dy, wz, leaf);
  }
  town.occupied.add(town.key(x, z));
}

/** Command. A small island: a tree, a hut when it is big enough, a lantern post. */
function buildHut(town, gateAngle) {
  const {put, R} = town;
  const side = gateAngle === null ? 0 : gateAngle + Math.PI;
  tree(town, Math.round(Math.cos(side + 0.6) * R * 0.45), Math.round(Math.sin(side + 0.6) * R * 0.45), town.rand() < 0.4);
  if (R >= HUT_MIN_RADIUS) house(town, Math.round(Math.cos(side - 0.5) * R * 0.38), Math.round(Math.sin(side - 0.5) * R * 0.38), 5, 4, 1, null);
  const px = Math.round(Math.cos(gateAngle ?? 0) * R * 0.6), pz = Math.round(Math.sin(gateAngle ?? 0) * R * 0.6);
  for (let k = 1; k <= 2; k++) put(px, k, pz, "fence");
  put(px, 3, pz, "lantern");
}

/** Command. Flowers on free grass of the flat top. */
function scatterFlowers(town) {
  const {put, R} = town, flowers = ["flower_sunpoppy", "flower_bluebell", "flower_pinkwhorl"];
  const limit = Math.floor(R * FLAT_FRACTION);
  for (let x = -limit; x <= limit; x++) for (let z = -limit; z <= limit; z++) {
    if (town.topOf(x, z) !== 0 || town.occupied.has(town.key(x, z)) || town.grid.get(x, 0, z) !== ID.grass || town.grid.get(x, 1, z) !== 0) continue;
    const h = rand01(hash3(town.grid.yOffset, x, 3, z));
    if (h < FLOWER_CHANCE) put(x, 1, z, flowers[Math.floor(h / FLOWER_CHANCE * flowers.length)]);
  }
}
