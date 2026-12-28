// Level generator for "Floe Slide": random islands, each kept only if the solver proves it solvable with a par in the
// level's target range; among those, the one whose search explored the most states (the least obvious) wins.
// Deterministic (seeded), so the cart regenerates identically. Writes nothing itself: floe.mjs calls makeLevels().
import {T, W, H, solve} from "./floe-rules.mjs";

/** Near-pure function (advances its own state). Seeded random in [0, 1) (mulberry32). @example rng(1)() // 0.627... */
export function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// name, island size (cells inside the rock ring), fish, par range, feature densities, blocks
export const LEVELS = [
  {name: "first slide", w: 9, h: 7, fish: 1, par: [4, 6], rock: 0.14},
  {name: "two fish", w: 10, h: 8, fish: 2, par: [6, 8], rock: 0.14},
  {name: "round trip", w: 12, h: 8, fish: 3, par: [8, 10], rock: 0.13},
  {name: "soft snow", w: 12, h: 9, fish: 2, par: [7, 10], rock: 0.10, snow: 0.07},
  {name: "drifts", w: 14, h: 9, fish: 3, par: [10, 13], rock: 0.11, snow: 0.06},
  {name: "thin ice", w: 14, h: 10, fish: 2, par: [9, 12], rock: 0.10, water: 0.06},
  {name: "open water", w: 16, h: 10, fish: 3, par: [11, 14], rock: 0.10, water: 0.06, snow: 0.04},
  {name: "cracks", w: 14, h: 10, fish: 2, par: [10, 13], rock: 0.11, crack: 0.08},
  {name: "brittle", w: 16, h: 10, fish: 3, par: [12, 15], rock: 0.10, crack: 0.07, snow: 0.04},
  {name: "ice block", w: 14, h: 10, fish: 2, par: [9, 13], rock: 0.11, blocks: 2},
  {name: "bridges", w: 16, h: 11, fish: 3, par: [11, 15], rock: 0.10, water: 0.07, blocks: 2},
  {name: "floe king", w: 18, h: 12, fish: 3, par: [14, 19], rock: 0.10, water: 0.04, snow: 0.04, crack: 0.05, blocks: 2},
];
const TRIES = 400;  // islands tried per level: enough to find a good one in seconds
const SOLVE_BUDGET = 20000;  // solver states per island: bounds generation time; harder islands are rejected

/**
 * Pure function. One random island for a level spec, as a W x H grid (water around a rock ring), or null.
 *
 * @param {object} spec - a LEVELS entry
 * @param {() => number} random
 * @returns {Uint8Array|null}
 */
export function island(spec, random) {
  const grid = new Uint8Array(W * H).fill(T.WATER);
  const x0 = Math.floor((W - spec.w - 2) / 2), y0 = Math.floor((H - spec.h - 2) / 2);
  const inside = [];
  for (let y = y0; y < y0 + spec.h + 2; y++) for (let x = x0; x < x0 + spec.w + 2; x++) {
    const ring = x === x0 || y === y0 || x === x0 + spec.w + 1 || y === y0 + spec.h + 1;
    grid[y * W + x] = ring ? T.ROCK : T.ICE;
    if (!ring) inside.push(y * W + x);
  }
  for (const [tile, density] of [[T.ROCK, spec.rock], [T.SNOW, spec.snow], [T.WATER, spec.water], [T.CRACK, spec.crack]]) {
    for (const cell of inside) if (grid[cell] === T.ICE && random() < (density ?? 0)) grid[cell] = tile;
  }
  const free = () => {
    const open = inside.filter(cell => grid[cell] === T.ICE);
    return open.length ? open[Math.floor(random() * open.length)] : -1;
  };
  for (const tile of [T.SPAWN, T.EXIT, ...Array(spec.fish).fill(T.FISH), ...Array(spec.blocks ?? 0).fill(T.BLOCK)]) {
    const cell = free();
    if (cell < 0) return null;
    grid[cell] = tile;
  }
  return grid;
}

/**
 * Pure function (deterministic search). Picks every level's island.
 *
 * @returns {{spec: object, grid: Uint8Array, par: number, path: number[], states: number, seed: number}[]}
 */
export function makeLevels() {
  return LEVELS.map((spec, index) => {
    let best = null;
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const seed = index * 100003 + attempt;
      const grid = island(spec, rng(seed));
      if (!grid) continue;
      const result = solve(grid, SOLVE_BUDGET);
      if (result.par < spec.par[0] || result.par > spec.par[1]) continue;
      if (spec.blocks && !usesBlock(grid, result.path)) continue;
      if (!best || result.states > best.states) best = {spec, grid, seed, ...result};
    }
    if (!best) throw new Error(`level ${index + 1} "${spec.name}": no island with par ${spec.par.join("-")} in ${TRIES} tries`);
    console.log(`level ${String(index + 1).padStart(2)} ${spec.name.padEnd(12)} par ${best.par}  states ${best.states}  seed ${best.seed}`);
    return best;
  });
}

/** Pure function. Does the solution push a block at least once (so block levels teach blocks)? */
function usesBlock(grid, path) {
  return path.length > 0 && grid.includes(T.BLOCK) && solveWithoutBlocks(grid) < 0;
}

/** Pure function. Par of the level with its blocks turned into rocks (-1 if then unsolvable). */
function solveWithoutBlocks(grid) {
  return solve(grid.map(tile => (tile === T.BLOCK ? T.ROCK : tile)), SOLVE_BUDGET).par;
}
