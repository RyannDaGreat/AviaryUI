/**
 * The Backrooms levels, as one list. A level module is a plain object:
 *   id, age (the catalog row: ages/catalog.js shape), generator(seed) -> {column(cx, cz), surfaceY(x, z), portalAt(x, y, z), seed, ...},
 *   portals(seed) -> [{id, at: [x, y, z], to}] (the portals near the arrival, for the graph tests and the Places rows),
 *   entry(from, seed, dest) -> {x, y, z, yaw}: where a player coming from level `from` arrives,
 *   greet (the line said on arrival), drone (ambience.js spec), hear(runtime) -> 0..1 (how loud the drone is), spook (a key of ../spook.js LEVELS or null),
 *   fall: {below, to, text} (where falling out of the bottom leads), tick(runtime, dt), blocks(def, blocks, ID, own), tiles() -> recipes,
 *   places: Places rows, demos: demo rows.
 * The Yellow Rooms are a level here too (yellow.js), so the graph is one list. The levels that the home world's seams lead to are listed in
 * ../overworld.js; everything else is reached by portals.
 */
import {YELLOW} from "./yellow.js";
import {CHASM} from "./chasm/index.js";
import {HOTEL} from "./hotel/index.js";
import {UTILITY} from "./utility/index.js";
import {STACKS} from "./stacks/index.js";

/** Every level of the graph, the Yellow Rooms first. New levels are appended (never reordered: the order sets the order of block registration and Places rows). */
export const LEVELS = [YELLOW, CHASM, HOTEL, UTILITY, STACKS];

/** Query. A level by id, or undefined. */
export const levelById = id => LEVELS.find(l => l.id === id);

/**
 * Query. Where a player arrives in level `to` when they come from level `from`.
 *
 * @param {string} to @param {string} from
 * @param {number} seed - integer seed of the home world
 * @param {object} dest - the portal's answer ({to, ...extra})
 * @returns {{x: number, y: number, z: number, yaw: number}}
 * @throws {Error} when the level has no entry for `from`
 */
export function entryOf(to, from, seed, dest) {
  const level = levelById(to);
  if (!level) throw new Error(`liminal: no level "${to}"`);
  const e = level.entry(from, seed, dest);
  if (!e) throw new Error(`liminal: level "${to}" has no entry from "${from}"`);
  return e;
}
