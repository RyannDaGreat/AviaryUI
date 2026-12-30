/**
 * A block grid and an actor for the miner's node tests, running the game's REAL block rules: the grid is driven by the game's own Sim (sim.js: water and lava flow,
 * sand and gravel fall, lava meets water), break times and harvest follow interact.js breakTime (hardness * 1.5 / pick speed, weak tool: 3.3 times slower and no drop),
 * drops follow game.js dropBlock (drop, bonusDrop, dropChance, dropMin/dropMax, with seeded dice). Only the world container and the inventory are stand-ins.
 * The shared actor layer (agent actor1) replaces StandInActor; the miner (miner.js) only calls the ACTOR INTERFACE:
 *
 *   actor.breakBlock([x, y, z]) -> {ok: boolean, item?: string, why?: string}   the player's break: the held pick's tier and break time, the real drop into the real inventory
 *   actor.placeBlock([x, y, z], item) -> {ok: boolean, why?: string}            the player's placement rules: item taken from the inventory; a ladder fixed to a wall, a torch on a floor or wall
 *   actor.has(item) -> boolean            actor.count(item) -> number
 *   actor.digSeconds(x, y, z) -> number   seconds the pick takes on the block there (Infinity if the pick cannot harvest it)
 */
import {blocks, ID, FACING_STEP, FACING_NAMES} from "../../../blocks.js";
import {items, ITEM} from "../../../items.js";
import {Sim} from "../../../sim.js";
import {K, DIRS, kindOfId, kindAtOf} from "./kinds.js";
import {rng} from "./rng.js";

/** The pick a stand-in miner holds (items.js): copper tier 2 cuts copper, silver and gold ore. */
export const PICK_KEY = "copper_pickaxe";
/** interact.js: break time = hardness * BREAK_BASE / pick speed; a block the pick cannot harvest takes WEAK_TOOL_SLOWDOWN times longer and drops nothing. Copied values: interact.js keeps them private. */
const BREAK_BASE = 1.5, WEAK_TOOL_SLOWDOWN = 3.3, MIN_BREAK = 0.05;
/** The sim's tick (sim.js TICK): the grid advances in steps of this many seconds. */
const SIM_STEP = 0.05;
/** How far (blocks) light is looked for from a cell: a torch gives 14. */
const LIGHT_REACH = 14;

/** Pure function. Seconds to break a block with a pick, and whether it drops: interact.js breakTime. @example breakTimeOf(blocks[ID.stone], items[ITEM.copper_pickaxe]).harvest // true */
export function breakTimeOf(def, held) {
  const effective = held.tool === def.tool || def.tool === "any";
  const strong = !def.tier || (held.tool === "pick" && held.tier >= def.tier);
  return {time: Math.max(MIN_BREAK, def.hardness * BREAK_BASE / (effective ? held.speed : 1) * (strong ? 1 : WEAK_TOOL_SLOWDOWN)), harvest: strong};
}

/**
 * Pure function (given dice). What breaking block `def` gives (game.js dropBlock): [item key, count] pairs.
 * @param {object} def @param {() => number} dice - uniform [0, 1)
 * @returns {Array<[string, number]>}
 * @example dropsOf(blocks[ID.copper_ore], () => 0) // [["copper_lump", 1]]
 */
export function dropsOf(def, dice) {
  if (def.drop === null || (def.liquid && !def.pickable)) return [];
  const out = [];
  if (def.bonusDrop && dice() < def.bonusDrop[1]) out.push([def.bonusDrop[0], 1]);
  const key = def.drop ?? def.item;
  if (ITEM[key] === undefined || dice() > (def.dropChance ?? 1)) return out;
  const lo = def.dropMin ?? 1, hi = def.dropMax ?? lo;
  return [...out, [key, lo + Math.floor(dice() * (hi - lo + 1))]];
}

/**
 * A grid world over `base(x, y, z)` with edits kept in a Map, run by the game's Sim. `advanceTo(seconds)` lets the Sim run up to that game time (liquids flow, gravel falls).
 * `hits` records what the physics did to the miner (`world.miner` = its node): a block landed in its cell, a liquid reached its cell.
 */
export class GridWorld {
  /** @param {(x: number, y: number, z: number) => number} base */
  constructor(base) {
    this.base = base; this.edits = new Map(); this.version = 0; this.lightCache = null; this.hits = []; this.broken = new Map(); this.placed = new Map(); this.miner = null; this.time = 0;
    this.sim = new Sim(this, {onBreak: () => {}, sound: () => {}, quench: () => {}, landed: (x, y, z) => this.landed(x, y, z)});
  }
  getBlock(x, y, z) { const e = this.edits.get(`${x},${y},${z}`); return e === undefined ? this.base(x, y, z) : e; }
  /** Command. The Sim's world contract: sets a block, returns the old id. */
  setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); this.edits.set(`${x},${y},${z}`, id); this.version++; return old; }
  /** Command. A block of the miner's own doing: through the Sim, which wakes the neighbours. */
  set(x, y, z, id) { return this.sim.set(x, y, z, id); }
  /** Command. Runs the Sim up to game time `seconds`, then looks at what it did to the miner. */
  advanceTo(seconds) {
    while (this.time + SIM_STEP <= seconds) { this.time += SIM_STEP; this.sim.update(SIM_STEP); this.checkMiner(); }
  }
  /** Command. Notes a block that landed in the miner's cell. */
  landed(x, y, z) { const m = this.miner; if (m && m.x === x && m.z === z && (y === m.y || y === m.y + 1)) this.hits.push({what: "fallen block", at: [x, y, z], t: this.time}); }
  /** Command. Notes a liquid in the miner's cells (feet or head), once per kind and cell. */
  checkMiner() {
    const m = this.miner; if (!m) return;
    for (const y of [m.y, m.y + 1]) {
      const b = blocks[this.getBlock(m.x, y, m.z)];
      if (b?.liquid && !this.hits.some(h => h.what === `${b.liquid} on the miner` && h.at[1] === y && h.at[0] === m.x && h.at[2] === m.z)) this.hits.push({what: `${b.liquid} on the miner`, at: [m.x, y, m.z], t: this.time});
    }
  }
  /** Query. Block light (0..15) at a cell: the nearest torch or glowing block along open cells, 1 less per block; there is no sky. Recomputed when blocks changed. */
  lightAt(x, y, z) {
    if (!this.lightCache || this.lightCache.version !== this.version) this.lightCache = {version: this.version, cells: new Map()};
    const key = `${x},${y},${z}`, c = this.lightCache.cells;
    if (!c.has(key)) c.set(key, this.floodLight(x, y, z));
    return c.get(key);
  }
  floodLight(x, y, z) {
    let best = 0;
    const seen = new Set([`${x},${y},${z}`]), q = [[x, y, z, 0]];
    for (let i = 0; i < q.length; i++) {
      const [cx, cy, cz, d] = q[i], b = blocks[this.getBlock(cx, cy, cz)], e = b ? b.light | 0 : 0;
      if (e - d > best) best = e - d;
      if (d >= LIGHT_REACH) continue;
      for (const [nx, ny, nz] of [[cx + 1, cy, cz], [cx - 1, cy, cz], [cx, cy + 1, cz], [cx, cy - 1, cz], [cx, cy, cz + 1], [cx, cy, cz - 1]]) {
        const k = `${nx},${ny},${nz}`; if (seen.has(k)) continue;
        const nb = this.getBlock(nx, ny, nz), kind = kindOfId(nb);
        if (kind === K.SOLID || kind === K.FALL || kind === K.HARD) { const em = blocks[nb].light | 0; if (em - (d + 1) > best) best = em - (d + 1); continue; } // a glowing block lights the cell beside it; light does not pass through it
        seen.add(k); q.push([nx, ny, nz, d + 1]);
      }
    }
    return best;
  }
}

/** The actor stand-in over a GridWorld: an inventory of item counts, the pick of PICK_KEY, seeded dice for drops. */
export class StandInActor {
  /** @param {GridWorld} world @param {{pick?: string, items?: Object<string, number>, seed?: number}} [o] */
  constructor(world, o = {}) { this.world = world; this.pick = items[ITEM[o.pick ?? PICK_KEY]]; this.items = new Map(Object.entries(o.items ?? {})); this.dice = rng(o.seed ?? 1); }
  has(item) { return this.count(item) > 0; }
  count(item) { return this.items.get(item) ?? 0; }
  add(item, n = 1) { this.items.set(item, this.count(item) + n); }
  /** Query. Seconds the pick takes on the block at the cell; Infinity for a block it cannot harvest that is worth something (an ore: it would crumble to nothing) or cannot break at all. */
  digSeconds(x, y, z) {
    const id = this.world.getBlock(x, y, z), def = blocks[id];
    if (!id || def.hardness < 0) return Infinity;
    const {time, harvest} = breakTimeOf(def, this.pick);
    return harvest || def.cat !== "ores" ? time : Infinity;
  }
  breakBlock([x, y, z]) {
    const id = this.world.getBlock(x, y, z), def = blocks[id];
    if (!id || !isFinite(this.digSeconds(x, y, z))) return {ok: false, why: `cannot break ${def ? def.key : "nothing"} at ${x},${y},${z}`};
    const harvest = breakTimeOf(def, this.pick).harvest, got = harvest ? dropsOf(def, this.dice) : [];
    this.world.set(x, y, z, def.wet ? ID.water_8 : 0);
    for (const [key, n] of got) this.add(key, n);
    this.world.broken.set(def.key, (this.world.broken.get(def.key) ?? 0) + 1);
    return {ok: true, item: got[0]?.[0]};
  }
  placeBlock([x, y, z], item) {
    const cur = this.world.getBlock(x, y, z), kind = kindOfId(cur);
    if (!this.has(item)) return {ok: false, why: `no ${item} carried`};
    if (kind !== K.AIR && kind !== K.WATER && kind !== K.LAVA) return {ok: false, why: `${x},${y},${z} is not free`};
    let id = ID[item];
    const kindAt = kindAtOf(this.world), onFloor = kindAt(x, y - 1, z) === K.SOLID || kindAt(x, y - 1, z) === K.FALL;
    if (item === "ladder" || (item === "torch" && !onFloor)) { // fixed to a wall: faces away from a solid neighbour
      const wall = DIRS.find(([dx, dz]) => kindAt(x + dx, y, z + dz) === K.SOLID);
      if (!wall) return {ok: false, why: `no wall to fix a ${item} to`};
      id = ID[`${item}_${FACING_NAMES[FACING_STEP.findIndex(([sx, sz]) => sx === -wall[0] && sz === -wall[1])]}`];
    }
    if (id === undefined) return {ok: false, why: `${item} is not a block`};
    this.add(item, -1); this.world.set(x, y, z, id);
    this.world.placed.set(item, (this.world.placed.get(item) ?? 0) + 1);
    return {ok: true};
  }
}

/** Pure function. The ctx of moves.js for a world and an actor (the miner's eyes and hands). `minLight` is the lowest light a miner sees by (invented, not approved by owner). */
export function ctxOf(world, actor, minLight = 3) {
  const blockItem = ["cobblestone", "oak_planks", "dirt"].find(i => actor.has(i)) ?? null;
  return {kindAt: kindAtOf(world), light: (x, y, z) => world.lightAt(x, y, z), digSeconds: (x, y, z) => actor.digSeconds(x, y, z), has: i => actor.has(i), blockItem, minLight};
}
