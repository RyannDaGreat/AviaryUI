/**
 * Land that grows. A household that cannot feed itself from its field takes the ground next to it, as a player would: clear it, hoe it, sow it. There is no limit on the size of a field:
 * the household asks for more land when its work is done and the field still does not feed it (cellsNeeded), and what stops it is its own labour (the day's hours) and the ground itself
 * (another household's field, a street, a building, water, a tree: refused, in words). A claim records which household holds which cell, so two households never till the same cell.
 * Glossary: claim = a cell of ground held by one household (a farm lot's own cells, or cells it took); holder = the household's id (its lot's key); field = the cells a household holds.
 * Every number here is invented, not approved by owner.
 */
import {blocks} from "../blocks.js";
import {MAX_Y, MIN_Y} from "../constants.js";
import {TILLABLE as HOE_TILLS} from "../gaps/handtools/rules.js";
import {SEED_GRASSES} from "../gaps/larder/blockdefs.js";

/** Wheat a ripe cell gives (measured by the errand test: tests/farm_errands.mjs, 1.50 on average), not approved by owner. */
export const WHEAT_PER_RIPE_CELL = 1.5;
/** Ripe crops a cell gives in a year (farm/fields.js: 9 growing days of a 12-day year, a crop needs CROP.daysToRipeDry dry days; the slower seasons make it about 2), not approved by owner. */
export const CROPS_PER_CELL_YEAR = 2;
/** Wheat a household eats in a year (measured in the stand-in town of agents/.scratchpad/farm1/household_measure.json; the econ layer has the real figure), not approved by owner. */
export const HOUSEHOLD_WHEAT_YEAR = 115;
/**
 * Pure function. Wheat a household eats in a day: the sum, over its members, of what each body's own hunger drain a day takes in wheat (`bodyWheatDay`: the player's rule, nothing of the far sim's meal table).
 *
 * @param {number[]} ages - the ages of the members
 * @param {(age: number) => number} wheatDayOf - wheat a day of a person of that age
 * @returns {number}
 *
 * @example wheatPerDay([30, 28, 5], a => (a < 18 ? 0.5 : 1)) // 2.5 (two adults at 1 wheat, a child at 0.5)
 * @example wheatPerDay([], () => 1) // 0
 */
export const wheatPerDay = (ages, wheatDayOf) => ages.reduce((n, age) => n + wheatDayOf(age), 0);

/**
 * Pure function. Wheat one body eats in a day by its own hunger drain: the points the drain takes a day (player's rule: idle drain over the awake seconds, and for a person of working age a worker's blocks and jumps; the drain
 * is data.js drainPoints) over the points one wheat gives as a loaf's third (day/hunger.js pointsPerUnit().grain). The wheat a loaf takes at the kiln is 3 (WHEAT_PER_BREAD).
 *
 * @param {number} drain - hunger points lost a day (a worker's or an idler's) @param {number} pointsPerWheat - hunger plus saturation points one wheat gives
 * @returns {number}
 *
 * @example bodyWheatDay(5.69, 6.4) // 0.889 (a worker at the player's rate)
 * @example bodyWheatDay(4.45, 6.4) // 0.695 (a child or an elder: only the idle drain)
 */
export const bodyWheatDay = (drain, pointsPerWheat) => drain / pointsPerWheat;

/** The keys of ground a hoe can take into a field: the hoe's own table (the player's rule, gaps/handtools/rules.js), not a copy: it had left out snowdirt. */
const TILLABLE = Object.keys(HOE_TILLS);
/** Blocks higher than the ground a walker stands on that it can still climb onto: a full block takes a jump, two blocks are a wall (physics.js: STEP_UP 0.6 is the step without a jump). A cell further up than this from its neighbour in the field cannot be walked to. */
const JUMP_UP = 1;
/** The keys of what stands on ground that a villager clears by hand (a plant or a dead crop), as the player cuts it. */
const CLEARABLE_ABOVE = /^(tallgrass|grass_tall|dry_brush|flower|crop_)/;

/** The key of the fence block (blocks.js) a household breaks and sets by hand. */
export const FENCE = "fence";

/** Pure function. The key of the block at a cell, null for air. @example keyAt(() => 0, 1, 2, 3) // null */
export const keyAt = (getBlock, x, y, z) => { const id = getBlock(x, y, z); return id > 0 ? blocks[id].key : null; };

/**
 * Pure function. How many cells a household needs to feed itself.
 *
 * @param {number} [wheatYear] - wheat the household eats in a year
 * @returns {number}
 *
 * @example cellsNeeded() // 39 (115 wheat, 1.5 a crop, 2 crops a cell a year)
 * @example cellsNeeded(30) // 10
 */
export const cellsNeeded = (wheatYear = HOUSEHOLD_WHEAT_YEAR) => Math.ceil(wheatYear / (WHEAT_PER_RIPE_CELL * CROPS_PER_CELL_YEAR));

/**
 * Pure function. The soil cells of a farm lot: the ground inside its fence.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number}} lot - the fence's corners
 * @param {number} groundY - the level of the ground
 * @returns {Array<{x: number, y: number, z: number}>}
 *
 * @example cellsOfLot({x0: 0, z0: 0, x1: 3, z1: 3}, 40) // [{x: 1, y: 40, z: 1}, {x: 2, y: 40, z: 1}, {x: 1, y: 40, z: 2}, {x: 2, y: 40, z: 2}]
 */
export function cellsOfLot({x0, z0, x1, z1}, groundY) {
  const cells = [];
  for (let z = z0 + 1; z < z1; z++) for (let x = x0 + 1; x < x1; x++) cells.push({x, y: groundY, z});
  return cells;
}

/** Records which household holds which cell. Command-style class: `claim` mutates it. */
export class Claims {
  constructor() { this.holders = new Map(); }

  /** Pure function. The key of a cell. @example new Claims().key({x: 1, z: 2}) // "1,2" */
  key(cell) { return `${cell.x},${cell.z}`; }

  /** Query. The household that holds a cell, or undefined. @example const c = new Claims(); c.claim("a", [{x: 1, z: 2}]); c.holderOf({x: 1, z: 2}) // "a" */
  holderOf(cell) { return this.holders.get(this.key(cell)); }

  /** Query. How many cells a household holds. @param {string} holder @returns {number} @example c.countOf("a") // 1 */
  countOf(holder) { let n = 0; for (const h of this.holders.values()) if (h === holder) n++; return n; }

  /**
   * Command. A household lets cells go: they are held by nobody again. Cells held by another household are left alone.
   *
   * @param {string} holder
   * @param {Array<{x: number, z: number}>} cells
   *
   * @example const c = new Claims(); c.claim("a", [{x: 1, z: 1}]); c.release("a", [{x: 1, z: 1}]); c.holderOf({x: 1, z: 1}) // undefined
   */
  release(holder, cells) { for (const cell of cells) if (this.holderOf(cell) === holder) this.holders.delete(this.key(cell)); }

  /**
   * Command. A household takes cells. A cell another household holds is refused (it stays theirs).
   *
   * @param {string} holder
   * @param {Array<{x: number, z: number}>} cells
   * @returns {Array<string>} the refusals in words, one for each cell not taken
   *
   * @example const c = new Claims(); c.claim("a", [{x: 1, z: 1}]); c.claim("b", [{x: 1, z: 1}]) // ["the ground at 1,1 is held by a"]
   */
  claim(holder, cells) {
    const refused = [];
    for (const cell of cells) {
      const had = this.holderOf(cell);
      if (had !== undefined && had !== holder) refused.push(`the ground at ${cell.x},${cell.z} is held by ${had}`);
      else this.holders.set(this.key(cell), holder);
    }
    return refused;
  }
}

/**
 * Query. Why a cell cannot be taken into a field now, in words; null when it can.
 *
 * @param {object} ctx
 * @param {(x: number, y: number, z: number) => number} ctx.getBlock
 * @param {Claims} ctx.claims
 * @param {string} ctx.holder - the household that asks
 * @param {(cell) => string|null} [ctx.closed] - why a cell is not for a field whatever the ground (a lot of the town, a street), or null
 * @param {(cell) => boolean} [ctx.opens] - whether a fence standing on a cell is the household's own, which it breaks by hand to take the ground (its own lot's fence, or a post it set itself)
 * @param {{x: number, y: number, z: number}} cell - the ground block
 * @returns {string|null}
 *
 * @example refusalOf({getBlock: () => 0, claims: new Claims(), holder: "a"}, {x: 1, y: 40, z: 1}) // "the ground at 1,40,1 is not bare ground to till (nothing there)"
 */
export function refusalOf({getBlock, claims, holder, closed = () => null, opens = () => false}, cell) {
  const had = claims.holderOf(cell);
  if (had !== undefined && had !== holder) return `the ground at ${cell.x},${cell.z} is held by ${had}`;
  const shut = closed(cell);
  if (shut) return shut;
  const soil = keyAt(getBlock, cell.x, cell.y, cell.z), above = keyAt(getBlock, cell.x, cell.y + 1, cell.z);
  if (!TILLABLE.includes(soil)) return `the ground at ${cell.x},${cell.y},${cell.z} is not bare ground to till (${soil ?? "nothing"} there)`;
  if (above !== null && !CLEARABLE_ABOVE.test(above) && !(above === FENCE && opens(cell))) return `the ground at ${cell.x},${cell.y},${cell.z} has ${above} on it`;
  return null;
}

/**
 * Query. The level of the ground at a column, found by following the ground from `aroundY`: if the block there is ground, up through the ground to its top (a hill); if not, down to the first ground (a ditch).
 * No span: how far the ground may be from the level asked about is not limited here (it was a made-up 4 blocks, which cut hilly land to a third); only the world's top and bottom end the search (constants.js MAX_Y, MIN_Y).
 * Null when the column has no ground below `aroundY`.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {number} x
 * @param {number} z
 * @param {number} aroundY - a level near the ground (the lot's)
 * @returns {number|null}
 *
 * @example groundAt((x, y, z) => (y <= 39 ? 1 : 0), 5, 5, 40) // 39 (ditch of one: down to the ground)
 * @example groundAt((x, y, z) => (y <= 49 ? 1 : 0), 5, 5, 40) // 49 (a hill of 9 blocks: up to its top)
 * @example groundAt(() => 0, 5, 5, 40) // null
 */
export function groundAt(getBlock, x, z, aroundY) {
  let y = aroundY;
  if (isGroundBlock(getBlock(x, y, z))) { while (y + 1 < MAX_Y && isGroundBlock(getBlock(x, y + 1, z))) y++; return y; }
  for (y--; y >= MIN_Y; y--) if (isGroundBlock(getBlock(x, y, z))) return y;
  return null;
}

/** Pure function. Whether a block id is ground to stand on or till: a block that is there and is not a plant (replaceable: grass, a crop) or a fence post (a post stands on the ground, it is not the ground). @example isGroundBlock(0) // false */
const isGroundBlock = id => id > 0 && !blocks[id].replaceable && blocks[id].shape !== FENCE_SHAPE;
/** The `shape` of the fence-like blocks (blocks.js: fence, wall, rope rail, cage bars). */
const FENCE_SHAPE = "fence";

/**
 * Query. The nearest ground a household can take that is arable (refusalOf says nothing against it) and not in its field already (`ctx.field`: an untilled cell of its own field is arable too, and taking it again would count it twice), looking in rings round a point out to `reach` blocks (a day's walk). Null when there is none.
 *
 * @param {object} ctx - as refusalOf; `ctx.aroundY` the level to look near
 * @param {{x: number, z: number}} from - the lot's middle
 * @param {number} reach - blocks
 * @returns {{x: number, y: number, z: number}|null}
 *
 * @example nearestArable({getBlock: () => 0, claims: new Claims(), holder: "a", aroundY: 40}, {x: 0, z: 0}, 3) // null (nothing there)
 */
export function nearestArable(ctx, from, reach) {
  const cx = Math.floor(from.x), cz = Math.floor(from.z), held = new Set((ctx.field ?? []).map(c => `${c.x},${c.z}`));
  for (let r = 0; r <= reach; r++) {
    let best = null;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; // the ring only
      const x = cx + dx, z = cz + dz, y = groundAt(ctx.getBlock, x, z, ctx.aroundY);
      if (y === null || held.has(`${x},${z}`) || refusalOf(ctx, {x, y, z}) !== null) continue;
      const d = Math.hypot(dx, dz);
      if (!best || d < best.d) best = {cell: {x, y, z}, d};
    }
    if (best) return best.cell;
  }
  return null;
}

/**
 * Query. The ground to take next for a field: the cell next to the field (up, down, left, right), nearest to the middle of the field, that can be taken.
 * The refusals of the cells next to it that cannot be taken are returned too, in words.
 *
 * @param {object} ctx - as refusalOf, with `field`
 * @param {Array<{x: number, y: number, z: number}>} ctx.field - the cells the household holds now
 * @param {{x: number, z: number}} [ctx.near] - where to look for the first ground when the field has none (the household's lot), with `ctx.reach`: the blocks a day's walk reaches
 * @returns {{cell: object|null, refused: string[]}}
 *
 * @example nextGround({getBlock: () => 0, claims: new Claims(), holder: "a", field: []}) // {cell: null, refused: ["the field has no cells"]}
 */
export function nextGround(ctx) {
  const {field} = ctx, seen = new Set(field.map(c => `${c.x},${c.z}`)), refused = [], options = [];
  if (!field.length) { // a household with no ground of its own (its lot is sand or stone): the nearest arable ground it can walk to in a day
    const cell = ctx.near ? nearestArable(ctx, ctx.near, ctx.reach) : null;
    return {cell, refused: cell ? [] : [ctx.near ? `no arable ground within a day's walk (${Math.round(ctx.reach)} blocks)` : "the field has no cells"]};
  }
  const mx = field.reduce((t, c) => t + c.x, 0) / field.length, mz = field.reduce((t, c) => t + c.z, 0) / field.length;
  for (const c of field) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const cell = {x: c.x + dx, y: groundAt(ctx.getBlock, c.x + dx, c.z + dz, c.y) ?? c.y, z: c.z + dz}, k = `${cell.x},${cell.z}`; // the ground may rise or fall a little
    if (seen.has(k)) continue;
    seen.add(k);
    const why = cell.y - c.y > JUMP_UP ? `the ground at ${cell.x},${cell.z} is a wall of ${cell.y - c.y} blocks` : refusalOf(ctx, cell);
    if (why) refused.push(why); else options.push({cell, d: Math.hypot(cell.x - mx, cell.z - mz)});
  }
  options.sort((p, q) => p.d - q.d);
  return {cell: options[0]?.cell ?? null, refused};
}

/**
 * Pure function. Whether a cell is on the fence line of a lot: its outer ring of cells, where the lot's fence stands.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number}} lot - the fence's corners
 * @param {{x: number, z: number}} cell
 * @returns {boolean}
 *
 * @example onRing({x0: 0, z0: 0, x1: 6, z1: 6}, {x: 0, z: 3}) // true
 * @example onRing({x0: 0, z0: 0, x1: 6, z1: 6}, {x: 1, z: 3}) // false (inside the fence)
 * @example onRing({x0: 0, z0: 0, x1: 6, z1: 6}, {x: -1, z: 3}) // false (outside it)
 */
export const onRing = ({x0, z0, x1, z1}, {x, z}) => x >= x0 && x <= x1 && z >= z0 && z <= z1 && (x === x0 || x === x1 || z === z0 || z === z1);

/**
 * Pure function. The cells where a fence is wanted round a field: every cell beside a field cell (up, down, left, right) that is not in the field, is not the gate, has nothing standing on it that stops a
 * walker already (a fence, a wall, a tree, a house) and is the household's to fence (not a street or a lot of the town, not ground another household holds).
 *
 * @param {object} ctx - as refusalOf (getBlock, claims, holder, closed)
 * @param {Array<{x: number, y: number, z: number}>} field - the soil cells of the field
 * @param {{x: number, z: number}|null} gate - the one cell of the fence line left open for the farmer, never fenced
 * @returns {Array<{x: number, y: number, z: number}>} the cells to put a fence in (y: the block above the ground), nearest the first field cell first
 *
 * @example fenceGaps({getBlock: () => 0, claims: new Claims(), holder: "a"}, [], null) // []
 * @example // a lone cell on flat ground at y 39 has four gaps, three when one of its sides is the gate:
 * @example fenceGaps({getBlock: (x, y) => (y <= 39 ? 1 : 0), claims: new Claims(), holder: "a", aroundY: 39}, [{x: 0, y: 39, z: 0}], {x: 0, z: 1}).length // 3
 */
export function fenceGaps(ctx, field, gate) {
  const inField = new Set(field.map(c => `${c.x},${c.z}`)), seen = new Set(inField), gaps = [];
  for (const c of field) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = c.x + dx, z = c.z + dz, k = `${x},${z}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const y = groundAt(ctx.getBlock, x, z, c.y);
    if (y === null || y - c.y > JUMP_UP || (gate && gate.x === x && gate.z === z) || (ctx.closed?.({x, z}) ?? null) !== null) continue;
    const had = ctx.claims.holderOf({x, z});
    if (had !== undefined && had !== ctx.holder) continue;
    if (keyAt(ctx.getBlock, x, y + 1, z) !== null && !CLEARABLE_ABOVE.test(keyAt(ctx.getBlock, x, y + 1, z))) continue; // something stands there already
    gaps.push({x, y: y + 1, z});
  }
  return gaps;
}

/**
 * Command. Takes one more cell of ground into a household's field when the field does not feed it: claims it and adds it to `field` (the list the errand works from).
 * Mutates `claims` and `field`.
 *
 * @param {object} ctx - as nextGround
 * @param {number} cellsWanted - cells the field should have: the field size (or less) when it feeds the household, Infinity when it does not (there is no limit on a field)
 * @returns {{took: object|null, said: string, exhausted?: boolean}} what was done, in words; `exhausted`: the field is boxed in and no arable ground lies within `ctx.reach` (looking again would find nothing)
 *
 * With `ctx.outside` set and a field boxed in (nothing to take beside it: fence, street, neighbours), the farmer walks out to the nearest arable ground within the day's walk (nearestArable, outside the town's plan) and
 * starts a new piece of the field there; later calls grow it from its edge. Not approved by the owner: main's ruling.
 *
 * @example takeGround({getBlock, claims, holder: "a", field}, 39) // {took: {x: 5, y: 40, z: 9}, said: "takes the ground at 5,9 into the field (38 cells now)"}
 */
export function takeGround(ctx, cellsWanted) {
  const {field, claims, holder} = ctx;
  if (field.length >= cellsWanted) return {took: null, said: `the field of ${field.length} cells is enough for now`};
  const next = nextGround(ctx), boxed = !next.cell && field.length > 0 && ctx.outside && ctx.near;
  const cell = next.cell ?? (boxed ? nearestArable(ctx, ctx.near, ctx.reach) : null);
  if (!cell) return {took: null, exhausted: !!boxed, said: `no ground to take next to the field: ${next.refused.length ? next.refused.slice(0, 3).join("; ") : "the field has no cells"}${boxed ? `, and no arable ground outside the town within a day's walk (${Math.round(ctx.reach)} blocks)` : ""}`};
  claims.claim(holder, [cell]);
  field.push(cell);
  return {took: cell, said: `${next.cell ? "takes" : "walks out and takes"} the ground at ${cell.x},${cell.z} into the field (${field.length} cells now)`};
}

/** Blocks round a field in which a farmer looks for grass to cut for seed (the scan has to end somewhere; a farmer does not walk off to another town for seed grass). */
const FORAGE_RADIUS = 12;

/**
 * Query. The seed grass nearest to a villager beside a field, or null: the cell (the block of grass itself, one above the ground) that is not shut (a street, another lot) and not held by another household.
 *
 * @param {object} ctx - as refusalOf (getBlock, claims, holder, closed)
 * @param {{x0: number, z0: number, x1: number, z1: number}} lot - the field's lot
 * @param {number} groundY - the level of the ground
 * @param {{x: number, z: number}} from - where the villager stands
 * @returns {{x: number, y: number, z: number}|null}
 *
 * @example seedGrassNear({getBlock: () => 0, claims: new Claims(), holder: "a"}, {x0: 0, z0: 0, x1: 5, z1: 5}, 40, {x: 1, z: 1}) // null
 */
export function seedGrassNear(ctx, {x0, z0, x1, z1}, groundY, from) {
  let best = null;
  for (let x = x0 - FORAGE_RADIUS; x <= x1 + FORAGE_RADIUS; x++) for (let z = z0 - FORAGE_RADIUS; z <= z1 + FORAGE_RADIUS; z++) {
    const cell = {x, y: groundY + 1, z};
    if (!SEED_GRASSES.includes(keyAt(ctx.getBlock, x, cell.y, z)) || (ctx.claims.holderOf(cell) ?? ctx.holder) !== ctx.holder || ctx.closed?.(cell)) continue;
    const d = Math.hypot(x + 0.5 - from.x, z + 0.5 - from.z);
    if (!best || d < best.d) best = {cell, d};
  }
  return best?.cell ?? null;
}
