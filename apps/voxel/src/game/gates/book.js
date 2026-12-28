/**
 * The gate book: the gates of the home world the player has used (a gate a player built or found, once its dialer was used), so that a gate on another
 * world can dial back to any of them. It lives for the whole game and travels with the player between worlds (game.js keeps it, saves it in every snapshot,
 * and merges it into the next world's). Also the list of destinations a dialer shows: every other belt world, then every other known gate.
 *
 * Pure functions and a small class (no DOM, no three.js): the node tests import it.
 */
import {assignAddresses} from "./address.js";

/** The id of the home world, the only world whose gates are kept in the book (other worlds' coordinates move with their chart). */
export const HOME_WORLD = "home";

/**
 * Pure function. The book id of a gate.
 * @example gateId("home", {origin: [10, 64, 20]}) // "home:10,64,20"
 */
export const gateId = (world, gate) => `${world}:${gate.origin.join(",")}`;

export class GateBook {
  /** @param {Array<object>} [saved] - entries from toJSON */
  constructor(saved = []) { this.entries = new Map(); this.merge(saved); }

  /** Command. Adds the entries of a saved list that are not here yet (an entry here, with its name and side, is kept). */
  merge(saved) { for (const e of saved ?? []) if (!this.entries.has(e.id)) this.entries.set(e.id, e); }

  /**
   * Command. Notes a gate of the home world the player used; returns whether it was new. Gates of other worlds are not kept.
   * @param {string} world @param {{axis: string, origin: number[]}} gate @param {number} side - the side the player stood on
   */
  add(world, gate, side) {
    if (world !== HOME_WORLD) return false;
    const id = gateId(world, gate);
    if (this.entries.has(id)) return false;
    this.entries.set(id, {id, world, axis: gate.axis, origin: gate.origin, side, name: `Gate at ${gate.origin[0]}, ${gate.origin[2]}`});
    return true;
  }

  /** Query. The entries as plain data for the save file. */
  toJSON() { return [...this.entries.values()]; }
}

/**
 * Pure function. The destinations a dialer in world `here` shows: every belt world but this one, then every gate of the book not in this world; each with its
 * address (assigned over all worlds first and all gates after, so a world's address does not change when the book grows or the player moves).
 *
 * @param {Array<{id: string, name: string}>} worlds - the belt worlds (every cube world, and "home")
 * @param {Array<object>} gates - book entries
 * @param {string} here - the id of the world the dialer stands in
 * @returns {Array<{key: string, kind: "world"|"gate", name: string, address: number[], world: string, gate?: object}>}
 * @example destinations([{id: "moon", name: "The Moon"}, {id: "garden", name: "The Garden"}], [], "moon").map(d => d.key) // ["world:garden"]
 */
export function destinations(worlds, gates, here) {
  const keys = [...worlds.map(w => `world:${w.id}`), ...[...gates].sort((a, b) => a.id < b.id ? -1 : 1).map(g => `gate:${g.id}`)], address = assignAddresses(keys);
  return [
    ...worlds.filter(w => w.id !== here && w.id !== HOME_WORLD).map(w => ({key: `world:${w.id}`, kind: "world", name: w.name, address: address.get(`world:${w.id}`), world: w.id})),
    ...gates.filter(g => g.world !== here).map(g => ({key: `gate:${g.id}`, kind: "gate", name: g.name, address: address.get(`gate:${g.id}`), world: g.world, gate: g})),
  ];
}
