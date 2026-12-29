// Frontier layout: turns a generic SNAPSHOT (adapter.js, with the optional view fields) into a block-space plan the demo world paints:
// town squares, lots by kind, the outer wall, and road polylines with built / unbuilt stretches. Pure and iteration-independent; the
// voxel painter (frontier/paint.js) only reads this plan, never sim rules. Every number here is invented and not approved by owner.

/** Block units per sim unit: sim towns are 400-1400 apart, which is too far to see one town from the next; 0.4 brings them to 160-560. */
export const MAP_SCALE = 0.4;
/** A lot is LOT_SIZE blocks square: a 7-block building and a 2-block lane on two sides. */
export const LOT_SIZE = 9;
/** Lots (grid cells) the market square takes in the middle of every town. */
const SQUARE_CELLS = 4;
/** Blocks between the outermost lot and the town wall. */
const WALL_GAP = 3;
/** Project kinds the sim builds without a plot (a wall ring goes round the town, a hall replaces the tavern in place): no lot of their own. */
const PLOTLESS = new Set(["ring", "hall"]);

/**
 * Pure function. Grid cells (cx, cz) around a town's centre, nearest first (ties by angle), as many as asked.
 *
 * @param {number} count
 * @returns {Array<[number, number]>}
 * @example spiralCells(5) // [[-1,-1],[0,-1],[0,0],[-1,0],[-2,-1]] (the first 4 form the square around the centre)
 */
export function spiralCells(count) {
  const cells = [];
  const R = Math.ceil(Math.sqrt(count)) + 2;
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) cells.push([x, z]);
  // centre of cell (x, z) is (x + 0.5, z + 0.5): the four cells around the origin come first
  const key = ([x, z]) => Math.hypot(x + 0.5, z + 0.5);
  const ang = ([x, z]) => Math.atan2(z + 0.5, x + 0.5);
  cells.sort((a, b) => key(a) - key(b) || ang(a) - ang(b));
  return cells.slice(0, count);
}

/**
 * Pure function. Lot kinds of a town in order from the square outward: venue and library first, then workshops, houses, ruins,
 * buildings under way, and staked empty plots up to the town's plot capacity.
 *
 * @param {object} b - TOWN.buildings
 * @returns {string[]} kinds such as "venue:hall", "library", "workplace:smith", "house", "ruin:house", "underway:house", "plot"
 * @example lotKinds({houses: 2, ruinedHouses: 0, workplaces: {smith: 1}, ruinedWorkplaces: {}, venue: "tavern", venueRuined: false, library: false, rings: 0, plotCap: 6, underway: []})
 *   // ["venue:tavern", "workplace:smith", "house", "house", "plot", "plot"]
 */
export function lotKinds(b) {
  const out = [];
  if (b.venue) out.push((b.venueRuined ? "ruin:" : "venue:") + b.venue);
  if (b.library) out.push("library", "library"); // a library takes two plots in the sim
  for (const [job, n] of Object.entries(b.workplaces).sort(([a], [c]) => (a < c ? -1 : 1))) for (let i = 0; i < n; i++) out.push("workplace:" + job);
  for (let i = 0; i < b.houses; i++) out.push("house");
  for (const [job, n] of Object.entries(b.ruinedWorkplaces).sort(([a], [c]) => (a < c ? -1 : 1))) for (let i = 0; i < n; i++) out.push("ruin:" + job);
  for (let i = 0; i < b.ruinedHouses; i++) out.push("ruin:house");
  for (const k of b.underway) if (!PLOTLESS.has(k)) out.push("underway:" + k);
  while (out.length < b.plotCap) out.push("plot");
  return out;
}

/**
 * Pure function. Block-space plan of one town: centre, square rectangle, lots with kind and rectangle, `reach` (blocks from the centre
 * past the outermost lot), wall half-size (0 = no wall; the wall is a square ring) and whether a wall ring is under way; plus the
 * town's stock, prices, bounties and treasury for its signs.
 *
 * @param {object} t - snapshot TOWN with buildings
 * @returns {{id: number, name: string, biome: string, stage: string, pop: number, cx: number, cz: number, square: number[], lots: object[], reach: number, wall: number, wallUnderway: boolean}}
 * @example townPlan(town).lots[0] // {kind: "venue:hall", x0: 551, z0: 1072, x1: 557, z1: 1078, face: "s"}
 */
export function townPlan(t) {
  const cx = Math.round(t.x * MAP_SCALE), cz = Math.round(t.z * MAP_SCALE);
  const kinds = lotKinds(t.buildings);
  const cells = spiralCells(SQUARE_CELLS + kinds.length);
  const rect = ([x, z]) => [cx + x * LOT_SIZE, cz + z * LOT_SIZE];
  const lots = kinds.map((kind, i) => {
    const [x, z] = cells[SQUARE_CELLS + i], [x0, z0] = rect([x, z]);
    // a building faces the square: the side of its cell nearest the town centre
    const face = Math.abs(x + 0.5) > Math.abs(z + 0.5) ? (x < 0 ? "e" : "w") : (z < 0 ? "s" : "n");
    return {kind, x0, z0, x1: x0 + LOT_SIZE - 3, z1: z0 + LOT_SIZE - 3, face};
  });
  let far = 0;
  for (const [x, z] of cells) far = Math.max(far, Math.hypot(x + 0.5, z + 0.5) * LOT_SIZE + LOT_SIZE);
  return {id: t.id, name: t.name, biome: t.biome, stage: t.stage, pop: t.pop, treasury: t.treasury, stock: t.stock, price: t.price, bounties: t.bounties, cx, cz,
    square: [cx - LOT_SIZE, cz - LOT_SIZE, cx + LOT_SIZE - 3, cz + LOT_SIZE - 3], lots, reach: Math.ceil(far),
    wall: t.buildings.rings > 0 || t.buildings.underway.includes("ring") ? Math.ceil(far + WALL_GAP) : 0, wallUnderway: t.buildings.rings === 0 && t.buildings.underway.includes("ring")};
}

/**
 * Pure function. Road polylines in block space: one straight line per edge from town centre to town centre, cut into the sim's
 * segments, each marked built (1) or not (0), plus whether the sim calls it a water route.
 *
 * @param {object} snap - snapshot with edge.segments
 * @returns {Array<{a: number, b: number, water: boolean, segs: Array<{x0: number, z0: number, x1: number, z1: number, built: number}>}>}
 * @example roadPlan(snap)[0].segs.length // 50 (one per sim segment)
 */
export function roadPlan(snap) {
  const byId = Object.fromEntries(snap.towns.map(t => [t.id, t]));
  return snap.edges.map(e => {
    const A = byId[e.a], B = byId[e.b], n = e.segments.length;
    const ax = A.x * MAP_SCALE, az = A.z * MAP_SCALE, bx = B.x * MAP_SCALE, bz = B.z * MAP_SCALE;
    const segs = e.segments.map((built, i) => ({x0: ax + (bx - ax) * i / n, z0: az + (bz - az) * i / n,
      x1: ax + (bx - ax) * (i + 1) / n, z1: az + (bz - az) * (i + 1) / n, built}));
    return {a: e.a, b: e.b, water: !!e.water, segs};
  });
}

/**
 * Pure function. The whole demo plan from a snapshot: living towns and their roads (roads to dead towns are left out).
 *
 * @param {object} snap
 * @returns {{year: number, towns: object[], roads: object[]}}
 * @example worldPlan(sim.snapshot()).towns.length // 8
 */
export function worldPlan(snap) {
  const alive = new Set(snap.towns.filter(t => t.alive !== false && t.pop > 0).map(t => t.id));
  return {year: Math.floor(snap.day / snap.daysPerYear), towns: snap.towns.filter(t => alive.has(t.id)).map(townPlan),
    roads: roadPlan(snap).filter(r => alive.has(r.a) && alive.has(r.b))};
}
