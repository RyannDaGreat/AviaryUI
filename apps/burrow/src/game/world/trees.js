/**
 * Trees for worldgen and for the game (a sapling that grows calls `growTree`). A tree is a column of `trunk_<kind>` cells (frame = style:
 * 0 straight, 1 left branch, 2 right branch, 3 both, 4 base on the ground, 5 top under the canopy) plus a 5 x 4 `canopy_<kind>` object whose
 * bottom-centre cell sits directly above the top trunk cell. The spindle is a cactus: trunk cells only, arms are branch styles.
 * Everything is written through World setters so sky exposure and listeners stay right; a failed growth changes nothing.
 */
import {T, TILES} from "../data/tiles.js";

const STYLE = {straight: 0, left: 1, right: 2, both: 3, base: 4, top: 5};
const CANOPY_H = 4, CANOPY_HALF = 2;  // canopy object is 5 wide (2 cells each side of its centre column) and 4 high
const MIN_HEIGHT = 3;  // a trunk needs a base, a middle and a top
const BRANCH_CHANCE = 0.34, BRANCH_FREE_BASE = 2;  // chance a middle trunk cell carries a branch; the lowest cells stay bare

/** Kinds: trunk height range, soil tiles it grows on, whether it has a canopy. */
export const TREE_KINDS = {
  hazel: {height: [7, 13], soils: [T.grass, T.dirt], canopy: true},
  rimefir: {height: [9, 16], soils: [T.snow], canopy: true},
  mire: {height: [6, 11], soils: [T.mire_grass, T.mud], canopy: true},
  spindle: {height: [3, 7], soils: [T.sand, T.hardsand], canopy: false},
  ash: {height: [5, 9], soils: [T.ash], canopy: true},
  sky: {height: [6, 10], soils: [T.grass, T.dirt], canopy: true},
};

const SOIL_KIND = new Map([[T.grass, "hazel"], [T.snow, "rimefir"], [T.mire_grass, "mire"], [T.mud, "mire"], [T.sand, "spindle"], [T.ash, "ash"]]);

/** Pure function. Tree kind a soil tile grows, or null. @example treeKindForSoil(T.snow) // "rimefir" */
export const treeKindForSoil = tileId => SOIL_KIND.get(tileId) ?? null;

/**
 * Query. Tree kind for the cell (x, y) above a soil tile: like `treeKindForSoil`, but grass above the cloud line grows sky trees.
 * @example treeKindAt(world, 100, 50) // "sky" on an island grass tile when world.meta.layers.sky1 > 50
 */
export function treeKindAt(world, x, y) {
  const kind = treeKindForSoil(world.get(x, y + 1));
  return kind === "hazel" && y < (world.meta.layers?.sky1 ?? 0) ? "sky" : kind;
}

/** Query. Is (x, y) free for tree parts (air, no liquid)? */
const isOpen = (world, x, y) => world.inBounds(x, y) && world.tile[world.idx(x, y)] === 0 && world.liq[world.idx(x, y)] === 0;

/** Query. Largest trunk height (>= MIN_HEIGHT, <= want) whose trunk and canopy cells are all open, or 0 if none fits. */
function fittingHeight(world, x, y, want, hasCanopy) {
  let free = 0;
  while (free < want && isOpen(world, x, y - free)) free++;  // free trunk cells above the base
  for (let h = free; h >= MIN_HEIGHT; h--) {
    if (!hasCanopy) return h;
    const top = y - h + 1;
    let ok = true;
    for (let cy = top - CANOPY_H; cy < top && ok; cy++) for (let cx = x - CANOPY_HALF; cx <= x + CANOPY_HALF && ok; cx++) ok = isOpen(world, cx, cy);
    if (ok) return h;
  }
  return 0;
}

/**
 * Query. Can a tree of `kind` (or whatever kind the soil grows when `kind` is omitted) start in the air cell (x, y)?
 * Needs open space for at least the shortest trunk (and canopy) and the right soil directly below.
 */
export function canGrowTree(world, x, y, kind = treeKindAt(world, x, y)) {
  const spec = TREE_KINDS[kind];
  if (!spec || !isOpen(world, x, y) || !spec.soils.includes(world.get(x, y + 1))) return false;
  const below = world.get(x, y + 1);
  if (TILES[below].kind !== "block" || world.shape[world.idx(x, y + 1)] !== 0) return false;
  return fittingHeight(world, x, y, spec.height[0], spec.canopy) >= MIN_HEIGHT;
}

/**
 * Command. Grow a tree of `kind` with its trunk base in the air cell (x, y), directly above the soil. Returns true if it grew.
 * The trunk height is rolled from `rng` and shortened if space is tight; nothing changes when it does not fit.
 * @param {import("./world.js").World} world
 * @param {{int: Function, chance: Function, pick: Function}} rng from rng.js
 */
export function growTree(world, x, y, kind, rng) {
  const spec = TREE_KINDS[kind];
  if (!spec || !canGrowTree(world, x, y, kind)) return false;
  const h = fittingHeight(world, x, y, rng.int(...spec.height), spec.canopy);
  if (h < MIN_HEIGHT) return false;
  const trunk = "trunk_" + kind, top = y - h + 1;
  for (let k = 0; k < h; k++) {
    let style = STYLE.straight;
    if (k === 0) style = STYLE.base;
    else if (k === h - 1) style = STYLE.top;
    else if (k >= BRANCH_FREE_BASE && rng.chance(BRANCH_CHANCE)) style = rng.pick([STYLE.left, STYLE.right, STYLE.both]);
    world.placeObject(x, y - k, trunk, style);
  }
  if (spec.canopy) world.placeObject(x - CANOPY_HALF, top - CANOPY_H, "canopy_" + kind, 0);
  return true;
}
