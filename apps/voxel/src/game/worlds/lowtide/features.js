/**
 * Things that stand on the floor of Low Tide, drawn into one column at a time (every shape is clipped by ages/kit.js): the wrecked ferry,
 * wrecks, kelp vaults, coral, whale skeletons, toppled lighthouses, tide pools, vent chimneys, roads and Highdry villages.
 *
 * Each feature kind lives on a grid of cells; a cell's feature is a pure function of (seed, cell, cycle). Features that the Flood moves
 * (wrecks, ore) also hash the cycle number, so after every Flood they stand somewhere else. A generator asks each kind for the cells
 * that can reach its column (cellsNear) and draws them.
 *
 * Glossary: cycle = the count of Floods so far (the world `extras` carry it); anchor = the mooring post a Moored is chained to.
 */
import {hash3, rand01} from "../../noise.js";
import {B} from "../../ages/gen/common.js";
import {drawHull, fillInside, hullCell} from "./hull.js";
import {FERRY, LT_BIOME} from "./age.js";
import {detailCell, flatAround} from "../../vignettes/worlds.js";

/** Salts of the hashes, one per feature kind. */
const SALT = {wreck: 801, kelp: 802, coral: 803, whale: 804, light: 805, pool: 806, vent: 807, page: 808, mudlark: 809, stilt: 810, house: 811, tree: 812};
/** Cell sizes (blocks) of each kind, and the chance that a cell holds one. */
export const CELLS = {
  wreck: {size: 52, chance: 0.75}, kelp: {size: 9, chance: 0.6}, coral: {size: 6, chance: 0.45}, whale: {size: 420, chance: 0.4}, light: {size: 300, chance: 0.5},
  pool: {size: 26, chance: 0.35}, vent: {size: 15, chance: 0.5}, mudlark: {size: 96, chance: 0.25}, stilt: {size: 280, chance: 0.35},
};
/** Roads on the sea floor: one along x every ROAD_SPACING blocks of z (and one along z every ROAD_SPACING of x), ROAD_HALF blocks each side. */
const ROAD_SPACING = 1500, ROAD_OFFSET = 220, ROAD_HALF = 2;
/** Chance that a wreck holds a logbook page, and that a whale skull or a lighthouse holds a mural. */
const WRECK_PAGE = 0.25;
/** Shares of wreck cells that hold a wreck on the Shelf (the safe start: these carry no Moored) and in the deep floor. */
const SHELF_WRECKS = 0.3, TRENCH_WRECKS = 0.3;
/** Share of the other wrecks with a Moored chained on deck (the rest are quiet salvage). */
const MOORED_SHARE = 0.6;
/** A sandcastle needs the ground flat this far round its middle (blocks): its base is 5 wide and its sign stands 3 out. */
const CASTLE_FLAT = 2, CASTLE_BIOMES = [LT_BIOME.SHELF, LT_BIOME.BLEACH];

/** Pure function. Uniform value 0..1 of a hash. @example cellRand(1, 2, 3, 4) < 1 // true */
export const cellRand = (seed, ix, iz, salt) => rand01(hash3(seed, ix, iz, salt));

/**
 * Pure function. The grid cells of size `size` whose features can reach the column [x0, x1] x [z0, z1] from up to `reach` blocks away.
 * @returns {Array<[number, number]>}
 * @example cellsNear(0, 15, 0, 15, 16, 0).length // 1
 * @example cellsNear(0, 15, 0, 15, 16, 4).length // 9
 */
export function cellsNear(x0, x1, z0, z1, size, reach) {
  const out = [];
  for (let iz = Math.floor((z0 - reach) / size); iz <= Math.floor((z1 + reach) / size); iz++) for (let ix = Math.floor((x0 - reach) / size); ix <= Math.floor((x1 + reach) / size); ix++) out.push([ix, iz]);
  return out;
}

/** Pure function. A point inside a cell, jittered by a hash (the middle 70% of the cell). @example cellPoint(5, 0, 0, 100, 1)[0] >= 15 // true */
export const cellPoint = (seed, ix, iz, size, salt) => [Math.floor((ix + 0.15 + 0.7 * cellRand(seed, ix, iz, salt)) * size), Math.floor((iz + 0.15 + 0.7 * cellRand(seed, ix, iz, salt + 97)) * size)];

/* ---------------------------------------------------------------- the ferry ---------------------------------------------------------------- */

/** The ferry's hull: stern at the west end, bow east. */
export const FERRY_HULL = {x: FERRY.x - FERRY.length / 2, z: FERRY.z, dir: "x", keel: FERRY.keel, length: FERRY.length, beam: FERRY.beam, height: FERRY.deck - FERRY.keel, lean: 0, holes: 0.015, seed: 11};
/** Inside the ferry: the lower deck floor, the start cabin (stern end), the breach in the starboard side, the deck hatch. */
const FLOOR_K = 5, CABIN_U = [2, 11], BREACH_U = [24, 28], BREACH_K = [4, 7], HATCH_U = 9;
/** What stands in the start cabin (world cells): the blanket, the still, the first page, the tide clock on the stern wall, a crate. */
export const CABIN = {
  blanket: [FERRY_HULL.x + 3, FERRY.keel + FLOOR_K + 1, 3], still: [FERRY_HULL.x + 3, FERRY.keel + FLOOR_K + 1, -3], page: [FERRY_HULL.x + 7, FERRY.keel + FLOOR_K + 1, -3],
  clock: [FERRY_HULL.x + 1, FERRY.keel + FLOOR_K + 2, 0], crate: [FERRY_HULL.x + 9, FERRY.keel + FLOOR_K + 1, 3], lamp: [FERRY_HULL.x + 6, FERRY.keel + FLOOR_K + 3, 0],
};

/** Command. The wrecked ferry: green hull, deck, cabin superstructure, bridge, funnel, the start cabin with its things, a breach and a hatch. */
export function drawFerry(c) {
  const h = {...FERRY_HULL, shell: B("lt_hull_green"), deck: B("lt_deck_planks")};
  const L = h.length, top = h.keel + h.height;
  if (!c.hits(h.x - 2, h.z - h.beam, h.x + L + 2, h.z + h.beam)) return;
  drawHull(c, h);
  fillInside(c, h, 1, FLOOR_K - 1, B("sand"));
  fillInside(c, h, FLOOR_K, FLOOR_K, B("lt_deck_planks"));
  // portholes along both sides at eye height of the lower deck
  for (let u = 4; u < L * 0.72; u += 4) for (const v of [-h.beam / 2, h.beam / 2 - 1]) { const [x, y, z] = hullCell(h, u, FLOOR_K + 2, v); c.set(x, y, z, B("lt_porthole")); }
  // the start cabin: a bulkhead with a doorway at its east end
  const [bx] = hullCell(h, CABIN_U[1], 0, 0);
  c.box(bx, h.keel + FLOOR_K + 1, h.z - h.beam / 2 + 1, bx, top - 1, h.z + h.beam / 2 - 2, B("lt_cabin_wall"));
  c.box(bx, h.keel + FLOOR_K + 1, h.z, bx, h.keel + FLOOR_K + 2, h.z, 0);
  c.set(...CABIN.blanket, B("lt_blanket")); c.set(...CABIN.still, B("lt_still")); c.set(...CABIN.page, B("lt_page"));
  c.set(...CABIN.clock, B("lt_tide_clock")); c.set(CABIN.clock[0], CABIN.clock[1] - 1, CABIN.clock[2], B("lt_deck_planks")); // the clock sits on a plank shelf
  c.set(...CABIN.crate, B("crate")); c.set(...CABIN.lamp, B("lantern"));
  // the breach: rusted open low on the starboard side, the way out
  for (let u = BREACH_U[0]; u <= BREACH_U[1]; u++) for (let k = BREACH_K[0]; k <= BREACH_K[1]; k++) for (const dv of [0, -1]) { const [x, y, z] = hullCell(h, u, k, h.beam / 2 - 1 + dv); c.set(x, y, z, 0); }
  // the hatch up to the deck, with a chain to climb
  const [hx, , hz] = hullCell(h, HATCH_U, 0, -2);
  c.set(hx, top, hz, 0); c.box(hx, h.keel + FLOOR_K + 1, hz, hx, top - 1, hz, B("lt_chain"));
  // superstructure: passenger cabins, the bridge and a funnel
  const cab = [hullCell(h, 14, 1, -4), hullCell(h, 32, 1, 3)];
  c.shell(cab[0][0], top + 1, cab[0][2], cab[1][0], top + 4, cab[1][2], B("lt_cabin_wall"), 0);
  c.box(cab[0][0], top + 5, cab[0][2], cab[1][0], top + 5, cab[1][2], B("lt_deck_planks"));
  for (let u = 16; u <= 30; u += 3) { const [x, , z] = hullCell(h, u, 0, -4); c.set(x, top + 3, z, B("lt_porthole")); const [x2, , z2] = hullCell(h, u, 0, 3); c.set(x2, top + 3, z2, B("lt_porthole")); }
  const [dx, , dz] = hullCell(h, 14, 0, 0); c.box(dx, top + 1, dz, dx, top + 2, dz, 0); // a door at the cabins' west end
  const br = [hullCell(h, 24, 1, -2), hullCell(h, 30, 1, 1)];
  c.shell(br[0][0], top + 6, br[0][2], br[1][0], top + 8, br[1][2], B("lt_cabin_wall"), 0);
  c.box(br[0][0], top + 7, br[0][2], br[1][0], top + 7, br[1][2], B("lt_porthole")); c.box(br[0][0] + 1, top + 7, br[0][2] + 1, br[1][0] - 1, top + 7, br[1][2] - 1, 0);
  c.box(br[0][0], top + 9, br[0][2], br[1][0], top + 9, br[1][2], B("lt_rust_plate"));
  const fu = hullCell(h, 19, 0, -1);
  c.box(fu[0], top + 6, fu[2], fu[0] + 2, top + 12, fu[2] + 2, B("lt_rust_plate")); c.box(fu[0] + 1, top + 7, fu[2] + 1, fu[0] + 1, top + 12, fu[2] + 1, 0);
}

/* ---------------------------------------------------------------- wrecks ---------------------------------------------------------------- */

/**
 * Pure function. The wreck of a cell for a cycle, or null: where its stern lies, its axis, size, lean and whether it is steel or wood.
 * The cycle moves it: the Flood shifts wrecks.
 *
 * @param {number} seed @param {number} ix @param {number} iz @param {number} cycle
 * @param {(x: number, z: number) => {h: number, biome: number}} land
 * @returns {object|null}
 */
export function wreckOf(seed, ix, iz, cycle, land) {
  const s = seed + cycle * 7919;
  if (cellRand(s, ix, iz, SALT.wreck) > CELLS.wreck.chance) return null;
  const [x, z] = cellPoint(s, ix, iz, CELLS.wreck.size, SALT.wreck + 1);
  const g = land(x, z);
  const other = cellRand(s, ix, iz, SALT.wreck + 9); // wrecks lie thick in the Wreckfields, now and then on the Shelf and in the deep floor
  if (g.biome !== LT_BIOME.WRECKS && !(g.biome === LT_BIOME.SHELF && other < SHELF_WRECKS) && !(g.biome === LT_BIOME.TRENCH && other < TRENCH_WRECKS)) return null;
  const r = k => cellRand(s, ix, iz, SALT.wreck + 2 + k);
  const length = 16 + Math.floor(r(0) * 22), beam = 6 + 2 * Math.floor(r(1) * 3), height = 5 + Math.floor(r(2) * 4);
  const steel = r(3) < 0.65, dir = r(4) < 0.5 ? "x" : "z", lean = (r(5) - 0.5) * 0.9;
  return {x, z, dir, keel: g.h - 2, length, beam, height, lean, steel, moored: g.biome !== LT_BIOME.SHELF && r(9) < MOORED_SHARE, holes: 0.06 + r(6) * 0.1, seed: hash3(s, ix, iz, SALT.wreck + 20), stacked: r(7) < 0.25, page: r(8) < WRECK_PAGE};
}

/** Command. Draws one wreck: its hull, a crate in the hold, a mooring post on deck (the Moored's anchor), sometimes a logbook page. */
function drawWreck(c, w, spawns) {
  const h = {...w, shell: B(w.steel ? "lt_rust_plate" : "lt_deck_planks"), deck: B(w.steel ? "lt_rust_ribs" : "lt_deck_planks")};
  drawHull(c, h);
  fillInside(c, h, 1, 1, B("lt_mud"));
  const mid = Math.floor(w.length / 2), [cx, cy, cz] = hullCell(h, mid, 2, 0);
  c.set(cx, cy, cz, B("crate"));
  if (w.page) { const [px, py, pz] = hullCell(h, mid - 3, 2, 0); c.set(px, py, pz, B("lt_page")); }
  const [ax, ay, az] = hullCell(h, Math.floor(w.length * 0.3), w.height + 1, Math.round(w.lean * w.height));
  c.set(ax, ay, az, B("lt_bollard"));
  if (w.moored && ax >= c.x0 && ax <= c.x1 && az >= c.z0 && az <= c.z1) spawns.push({kind: "lt_moored", x: ax + 1, y: ay, z: az, anchor: [ax + 0.5, ay + 0.5, az + 0.5]}); // it stands on deck by its post
}

/* ---------------------------------------------------------------- the floor's life ---------------------------------------------------------------- */

/** Pure function. The kelp stalk of a cell, or null: [x, z, height]. @example kelpOf(1, 0, 0) === null || kelpOf(1, 0, 0).length === 3 // true */
export function kelpOf(seed, ix, iz) {
  if (cellRand(seed, ix, iz, SALT.kelp) > CELLS.kelp.chance) return null;
  const [x, z] = cellPoint(seed, ix, iz, CELLS.kelp.size, SALT.kelp + 1);
  return [x, z, 9 + Math.floor(cellRand(seed, ix, iz, SALT.kelp + 2) * 14)];
}

/** Command. A kelp vault: a dried stalk, a roof of fronds, and an arch over to the east neighbour's stalk (vaults of a brown cathedral). */
function drawKelp(c, seed, ix, iz, land) {
  const k = kelpOf(seed, ix, iz);
  if (!k) return;
  const [x, z, H] = k, g = land(x, z).h, top = g + H;
  c.box(x, g + 1, z, x, top, z, B("lt_kelp_log"));
  c.box(x - 2, top + 1, z - 2, x + 2, top + 1, z + 2, B("lt_kelp_frond")); c.box(x - 1, top + 2, z - 1, x + 1, top + 2, z + 1, B("lt_kelp_frond"));
  const e = kelpOf(seed, ix + 1, iz);
  if (e && cellRand(seed, ix, iz, SALT.kelp + 3) < 0.7) {
    const eg = land(e[0], e[1]).h, et = eg + e[2], peak = Math.max(top, et) + 2;
    c.line([x, top, z], [(x + e[0]) >> 1, peak, (z + e[1]) >> 1], B("lt_kelp_log")); c.line([(x + e[0]) >> 1, peak, (z + e[1]) >> 1], [e[0], et, e[1]], B("lt_kelp_log"));
  }
}

/** Command. Bone coral: a stepped branching stalk of white coral, or a fan on the sand. */
function drawCoral(c, seed, ix, iz, land) {
  if (cellRand(seed, ix, iz, SALT.coral) > CELLS.coral.chance) return;
  const [x, z] = cellPoint(seed, ix, iz, CELLS.coral.size, SALT.coral + 1), g = land(x, z).h, r = k => cellRand(seed, ix, iz, SALT.coral + 2 + k);
  if (r(0) < 0.45) { c.set(x, g + 1, z, B("lt_coral_branch")); return; }
  const H = 2 + Math.floor(r(1) * 5);
  c.box(x, g + 1, z, x, g + H, z, B("lt_bone_coral"));
  for (let k = 0; k < 3; k++) {
    const y = g + 2 + Math.floor(r(2 + k) * (H - 1)), dx = r(5 + k) < 0.5 ? 1 : -1, along = r(8 + k) < 0.5;
    const bx = along ? x + dx : x, bz = along ? z : z + dx;
    c.box(bx, y, bz, bx, y + 1, bz, B("lt_bone_coral")); c.set(bx, y + 2, bz, B("lt_coral_branch"));
  }
}

/** Command. A whale skeleton: a spine on posts, ribs every three blocks down to the floor on both sides, a skull with a mural inside. */
function drawWhale(c, seed, ix, iz, land) {
  if (cellRand(seed, ix, iz, SALT.whale) > CELLS.whale.chance) return;
  const [x, z] = cellPoint(seed, ix, iz, CELLS.whale.size, SALT.whale + 1), g = land(x, z);
  if (g.biome === LT_BIOME.HIGHDRY || g.biome === LT_BIOME.STAIR) return;
  const len = 34 + Math.floor(cellRand(seed, ix, iz, SALT.whale + 2) * 26), spine = g.h + 9, half = 7, bone = B("lt_whale_bone");
  if (!c.hits(x - 2, z - half - 1, x + len + 8, z + half + 1)) return;
  c.box(x, spine, z, x + len, spine, z, bone);
  for (let u = 2; u < len; u += 3) {
    const ry = spine - Math.floor(u / len * 3);
    c.box(x + u, ry, z - half + 2, x + u, ry, z + half - 2, bone); // over the top
    for (const s of [-1, 1]) { c.set(x + u, ry - 1, z + s * (half - 1), bone); c.box(x + u, g.h + 1, z + s * half, x + u, ry - 2, z + s * half, bone); }
  }
  c.shell(x + len, g.h + 1, z - 4, x + len + 7, g.h + 7, z + 4, bone, 0); // the skull: a bone room you can walk into
  c.box(x + len, g.h + 2, z - 1, x + len, g.h + 4, z + 1, 0);
  c.set(x + len + 6, g.h + 3, z, B("lt_mural"));
}

/** Command. A toppled lighthouse on the Shelf: a white tower with rust bands lying on its side, its stump, the lamp room at the far end. */
function drawLighthouse(c, seed, ix, iz, land) {
  if (cellRand(seed, ix, iz, SALT.light) > CELLS.light.chance) return;
  const [x, z] = cellPoint(seed, ix, iz, CELLS.light.size, SALT.light + 1), g = land(x, z);
  if (g.biome !== LT_BIOME.SHELF || Math.hypot(x, z) < FERRY.length) return;
  const len = 26, y = g.h + 1;
  if (!c.hits(x - 4, z - 3, x + len + 6, z + 3)) return;
  c.box(x - 3, g.h - 1, z - 3, x + 1, g.h + 2, z + 3, B("lt_plaster")); // the stump
  for (let u = 3; u <= len; u++) c.shell(x + u, y, z - 2, x + u, y + 4, z + 2, B(Math.floor(u / 4) % 2 ? "lt_rust_plate" : "lt_plaster"));
  c.box(x + 3, y + 1, z - 1, x + len, y + 3, z + 1, 0); // hollow: you can walk through it
  c.shell(x + len + 1, y, z - 2, x + len + 4, y + 4, z + 2, B("lt_bottle_glass"), 0);
  c.set(x + len + 2, y + 1, z, B("lantern")); c.set(x + len + 3, y + 1, z, B("lt_mural"));
}

/** Command. A tide pool on the Shelf: a shallow square-edged basin of still water with weed round it (sea water left behind). */
function drawPool(c, seed, ix, iz, land) {
  if (cellRand(seed, ix, iz, SALT.pool) > CELLS.pool.chance) return;
  const [x, z] = cellPoint(seed, ix, iz, CELLS.pool.size, SALT.pool + 1), g = land(x, z);
  if (g.biome !== LT_BIOME.SHELF || Math.hypot(x - FERRY.x, z - FERRY.z) < FERRY.length) return;
  const rx = 2 + Math.floor(cellRand(seed, ix, iz, SALT.pool + 2) * 4), rz = 2 + Math.floor(cellRand(seed, ix, iz, SALT.pool + 3) * 4);
  c.box(x - rx - 1, g.h - 2, z - rz - 1, x + rx + 1, g.h, z + rz + 1, B("stone"));
  c.box(x - rx, g.h - 1, z - rz, x + rx, g.h, z + rz, B("water_8"));
  for (const [dx, dz] of [[-rx - 1, 0], [rx + 1, 1], [0, -rz - 1], [1, rz + 1]]) c.set(x + dx, g.h + 1, z + dz, B("lt_weed"));
}

/**
 * Pure function. The vent chimney of a cell in the Smokers, or null: [x, z, height of the stack]. The runtime puffs smoke from the mouths.
 * @example ventOf(1, 0, 0, () => ({biome: 0, h: 9})) // null
 */
export function ventOf(seed, ix, iz, land) {
  if (cellRand(seed, ix, iz, SALT.vent) > CELLS.vent.chance) return null;
  const [x, z] = cellPoint(seed, ix, iz, CELLS.vent.size, SALT.vent + 1), g = land(x, z);
  if (g.biome !== LT_BIOME.SMOKERS) return null;
  return [x, z, g.h, 3 + Math.floor(cellRand(seed, ix, iz, SALT.vent + 2) * 10)];
}

/** Command. A vent chimney: a hollow square stack of vent rock with a glowing mouth on top and sulfur round its foot. */
function drawVent(c, seed, ix, iz, land) {
  const v = ventOf(seed, ix, iz, land);
  if (!v) return;
  const [x, z, g, H] = v;
  c.box(x - 2, g, z - 2, x + 2, g, z + 2, B("lt_sulfur"));
  c.box(x - 1, g + 1, z - 1, x + 1, g + H, z + 1, B("lt_vent_rock"));
  c.set(x, g + H + 1, z, B("lt_vent_mouth"));
}

/**
 * Command. The sandcastle of vignettes/worlds.js on a flat patch of sand (rare: rules.js WORLDS.lowtide): somebody built it at low tide and left
 * a sign. Where the ground under a cell of it is not solid (a tide pool) that cell stays as it is.
 */
function drawSandcastle(c, seed, land) {
  const viable = a => CASTLE_BIOMES.includes(land(a.x, a.z).biome) && Math.hypot(a.x - FERRY.x, a.z - FERRY.z) > FERRY.length && flatAround((x, z) => land(x, z).h, a.x, a.z, CASTLE_FLAT);
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    const cells = detailCell("lowtide", seed, x, z, viable);
    if (!cells) continue;
    const h = land(x, z).h;
    if (c.get(x, h, z) <= 0 || c.get(x, h, z) === B("water_8")) continue;
    for (const [dy, id] of cells) c.set(x, h + dy, z, id);
  }
}

/* ---------------------------------------------------------------- Highdry ---------------------------------------------------------------- */

/** Houses of a Highdry village: how many, their ring radius share of the flat top, their size and height. */
const HOUSES = 6, HOUSE_RING = 0.55, HOUSE_HALF = 3, HOUSE_WALL = 4;
/** Shops of the Highdry traders (trades.js themes): they trade generously and never come down. */
const HIGHDRY_SHOPS = ["grocer", "lamps", "smith", "outfitter", "maps", "bakery"];

/** Command. A Highdry village on an island's flat top: white houses with green tile roofs facing a square cistern, orange trees, a lookout. */
function drawVillage(c, isl, spawns) {
  const top = isl.top, flatR = isl.r * 0.24;
  if (!c.hits(isl.x - flatR - 4, isl.z - flatR - 4, isl.x + flatR + 4, isl.z + flatR + 4)) return;
  const y = top + 1, ring = flatR * HOUSE_RING;
  c.box(isl.x - 2, top - 2, isl.z - 2, isl.x + 2, top, isl.z + 2, B("stone_brick")); c.box(isl.x - 1, top - 1, isl.z - 1, isl.x + 1, top, isl.z + 1, B("water_8")); // the cistern
  for (let i = 0; i < HOUSES; i++) {
    const a = (i / HOUSES) * Math.PI * 2 + (isl.id % 7), hx = Math.round(isl.x + Math.cos(a) * ring), hz = Math.round(isl.z + Math.sin(a) * ring), s = HOUSE_HALF;
    c.box(hx - s - 1, top, hz - s - 1, hx + s + 1, top, hz + s + 1, B("lt_road"));
    c.shell(hx - s, y, hz - s, hx + s, y + HOUSE_WALL - 1, hz + s, B("lt_plaster"), 0);
    c.box(hx - s, y, hz - s, hx + s, y, hz + s, B("rustrock")); c.box(hx - s + 1, y, hz - s + 1, hx + s - 1, y, hz + s - 1, 0); // a rust orange plinth
    for (let k = 0; k <= s; k++) c.box(hx - s - 1 + k, y + HOUSE_WALL + k, hz - s - 1 + k, hx + s + 1 - k, y + HOUSE_WALL + k, hz + s + 1 - k, B("lt_roof_tile"));
    const toward = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? [Math.cos(a) > 0 ? -s : s, 0] : [0, Math.sin(a) > 0 ? -s : s];
    c.box(hx + toward[0], y, hz + toward[1], hx + toward[0], y + 1, hz + toward[1], 0); // the door faces the cistern
    c.set(hx - toward[0], y + 2, hz - toward[1], B("lt_bottle_glass"));
    c.set(hx, y + HOUSE_WALL - 1, hz, B("lantern"));
    if (hx >= c.x0 && hx <= c.x1 && hz >= c.z0 && hz <= c.z1) spawns.push({kind: "gnome", x: hx, y, z: hz, shop: HIGHDRY_SHOPS[(isl.id + i) % HIGHDRY_SHOPS.length]});
  }
  for (let i = 0; i < 5; i++) { // orange trees between the houses
    const a = ((i + 0.5) / 5) * Math.PI * 2 + (isl.id % 5), tx = Math.round(isl.x + Math.cos(a) * flatR * 0.85), tz = Math.round(isl.z + Math.sin(a) * flatR * 0.85);
    c.box(tx, y, tz, tx, y + 2, tz, B("oak_log")); c.box(tx - 1, y + 3, tz - 1, tx + 1, y + 4, tz + 1, B("oak_leaves"));
    for (const [dx, dz] of [[-1, 0], [1, 1], [0, -1]]) c.set(tx + dx, y + 2, tz + dz, B("lt_orange"));
  }
  const lx = Math.round(isl.x + flatR * 0.9), lz = isl.z; // the lookout over the sea
  c.shell(lx - 1, y, lz - 1, lx + 1, y + 9, lz + 1, B("stone_brick"), 0); c.box(lx - 2, y + 10, lz - 2, lx + 2, y + 10, lz + 2, B("lt_deck_planks"));
  c.set(lx, y + 11, lz, B("lantern")); c.box(lx, y, lz - 1, lx, y + 1, lz - 1, 0); c.box(lx, y, lz, lx, y + 9, lz, B("lt_chain"));
}

/* ---------------------------------------------------------------- the column ---------------------------------------------------------------- */

/** Pure function. Distance of a coordinate from the nearest road line (roads repeat every ROAD_SPACING). @example roadOffset(1720) // 0 */
export const roadOffset = v => { const m = ((v - ROAD_OFFSET) % ROAD_SPACING + ROAD_SPACING) % ROAD_SPACING; return Math.min(m, ROAD_SPACING - m); };
/**
 * Pure function. Whether a cell lies on one of the old roads.
 * @example onRoad(5, 221) // true
 * @example onRoad(5, 300) // false
 */
export const onRoad = (x, z) => roadOffset(z) <= ROAD_HALF || roadOffset(x) <= ROAD_HALF;

/**
 * Command. Draws every feature that reaches a column.
 *
 * @param {object} c - ages/kit.js column (ground already drawn)
 * @param {number} seed @param {number} cycle - Floods so far
 * @param {Function} land - fields.js land
 * @param {Function} islandsNear - fields.js islandsNear
 */
export function drawFeatures(c, seed, cycle, land, islandsNear) {
  const {x0, x1, z0, z1} = c, spawns = c.spawns;
  for (const [ix, iz] of cellsNear(x0, x1, z0, z1, CELLS.pool.size, 7)) drawPool(c, seed, ix, iz, land);
  for (const [ix, iz] of cellsNear(x0, x1, z0, z1, CELLS.kelp.size, 12)) if (land(...cellPoint(seed, ix, iz, CELLS.kelp.size, SALT.kelp + 1)).biome === LT_BIOME.KELP) drawKelp(c, seed, ix, iz, land);
  for (const [ix, iz] of cellsNear(x0, x1, z0, z1, CELLS.coral.size, 2)) if (land(...cellPoint(seed, ix, iz, CELLS.coral.size, SALT.coral + 1)).biome === LT_BIOME.BLEACH) drawCoral(c, seed, ix, iz, land);
  for (const [ix, iz] of cellsNear(x0, x1, z0, z1, CELLS.vent.size, 3)) drawVent(c, seed, ix, iz, land);
  for (const [ix, iz] of cellsNear(x0, x1, z0, z1, CELLS.whale.size, 70)) drawWhale(c, seed, ix, iz, land);
  for (const [ix, iz] of cellsNear(x0, x1, z0, z1, CELLS.light.size, 34)) drawLighthouse(c, seed, ix, iz, land);
  for (const [ix, iz] of cellsNear(x0, x1, z0, z1, CELLS.wreck.size, 44)) {
    const w = wreckOf(seed, ix, iz, cycle, land);
    if (!w) continue;
    drawWreck(c, w, spawns);
    if (w.stacked) drawWreck(c, {...w, keel: w.keel + w.height + 1, length: Math.max(14, w.length - 6), lean: -w.lean, seed: w.seed + 1, page: false, stacked: false, x: w.x + 2, z: w.z + 1}, spawns);
  }
  for (const isl of islandsNear((x0 + x1) / 2, (z0 + z1) / 2)) drawVillage(c, isl, spawns);
  drawFerry(c);
  drawSandcastle(c, seed, land);
  for (const [kind, salt] of [["lt_mudlark", SALT.mudlark], ["lt_stiltwalker", SALT.stilt]]) {
    const cell = CELLS[kind === "lt_mudlark" ? "mudlark" : "stilt"];
    for (const [ix, iz] of cellsNear(x0, x1, z0, z1, cell.size, 0)) {
      if (cellRand(seed, ix, iz, salt) > cell.chance) continue;
      const [x, z] = cellPoint(seed, ix, iz, cell.size, salt + 1), g = land(x, z);
      if (x < x0 || x > x1 || z < z0 || z > z1 || g.biome === LT_BIOME.HIGHDRY || g.biome === LT_BIOME.STAIR) continue;
      spawns.push({kind, x, y: g.h + 1, z});
    }
  }
}

export {SALT};
