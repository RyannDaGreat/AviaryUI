/**
 * Places rows of the Shooting Arenas (weapons/arena.js SITES): one row each, taking you to the arena's floor, which is laid when it is not there. A match is started there with /arena.
 * They stay in the same world, so you can use them while online and the other player can follow.
 */
import {SITES} from "./arena.js";

/** Group of the rows in the Places menu. */
const GROUP = "Arenas";

/** The rows to register in places.js. */
export const ARENA_PLACES = Object.entries(SITES).map(([key, site]) => ({
  id: `arena:${key}`, label: site.name, group: GROUP, blurb: `${site.half * 2 + 1} blocks across, high over the world. Start a match with /arena.`,
  locate: () => ({x: site.x, y: site.y, z: site.z, yaw: 0, pitch: 0, sameWorld: true, travel: async g => { await g.military.arena.goTo(key); return `${site.name}. Start a match with /arena range, gungame, tdm or waves.`; }}),
}));
