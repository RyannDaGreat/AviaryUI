/**
 * The creatures of a dungeon: guards in its trap, loot and junction rooms, a mini-boss in each key room, a boss in the first half of the treasure
 * vault. A pure plan (which kinds, how many, where they may stand) from the site's layout and its tier, and a small runtime that turns the plan
 * of the rooms near the player into mobs.js spawn points.
 *
 * Cost: nothing is planned until the player is inside a dungeon, and only the rooms of the player's level within REGISTER_RANGE are registered,
 * once (a room is a few creatures; mobs.js turns a spawn point into a creature only while the player is within its radius).
 *
 * Online: both machines register the same rows (same layout, same tier, same keys); a creature both made is run by the nearer player and
 * shown once on the other screen (net/online.js twinOf), and the boss's seal is a block edit, so a boss that one player killed is dead for both.
 */
import {kindById} from "./kinds.js";
import {toWorld} from "./layout.js";
import {VAULT} from "./rooms/finale.js";
import {hashInts, rngOf} from "./geometry.js";
import {tierAt, guardCount, healthMult, rosterFor} from "./tier.js";
import {blocks} from "../blocks.js";

/** Creatures of each kind's dungeon, weakest first (tier.js `rosterFor` opens more of them with the tier). All are existing creatures. */
export const ROSTER = {
  vine: ["mudmaw", "wickimp", "snarevine", "hollowarmor"],
  sand: ["mudmaw", "wickimp", "hollowarmor", "sentinel"],
  crypt: ["zombie", "cellghost", "hollowarmor", "jailer"],
  anvil: ["wickimp", "sentinel", "hollowarmor", "wardrone"],
  wind: ["wardrone", "nightkite", "cellghost", "sentinel"],
  frost: ["dripfang", "gloombat", "hollowarmor", "cellghost"],
  mine: ["mudmaw", "dripfang", "zombie", "hollowarmor"],
  fort: ["hollowarmor", "wickimp", "sentinel", "jailer"],
  sewer: ["mudmaw", "zombie", "dripfang", "jailer"],
};
/** The boss of each kind (enemies/delve.js) and its mini-boss. */
export const BOSS_OF = {vine: "moss_colossus", sand: "scarab_matriarch", crypt: "drowned_matron", anvil: "forge_warden", wind: "gale_herald", frost: "rime_stag", mine: "ore_maw", fort: "bastion_marshal", sewer: "culvert_behemoth"};
export const MINI_OF = {vine: "cask_brute", sand: "gate_knight", crypt: "hex_caster", anvil: "gate_knight", wind: "hex_caster", frost: "cask_brute", mine: "cask_brute", fort: "gate_knight", sewer: "hex_caster"};

/** Creatures a room of each role holds at tier 1 (teach rooms, set pieces, the treasure and the escape run hold none: they are traps already). */
const BASE_GUARDS = {test: 1, mix: 2, junction: 1, loot: 1};
/** Floor cells tried for one creature before it is left out, and the margin from the walls (blocks). */
const CELL_TRIES = 8, WALL_MARGIN = 2;
/** A room's creatures are registered when the player is within this many blocks of its box and on its level (|dy| under LEVEL_REACH). */
const REGISTER_RANGE = 36, LEVEL_REACH = 14;
/** A spawn point turns into a creature when the player is within this many blocks (mobs.js reads `radius`) and `reachY` blocks of its height. */
const SPAWN_RADIUS = 22, SPAWN_REACH_Y = 6;
/** A boss spawns when the player is this close, so its dormant state (it wakes at 26) holds the whole room. */
const BOSS_RADIUS = 30, BOSS_REACH_Y = 12;

/**
 * Pure function. What a room holds: [{kind, boss, mini, cells}] where `cells` are candidate floor cells [x, z] in order of preference (a dungeon
 * is generated blind, so the runtime takes the first with floor under it and air over it).
 *
 * @param {object} site - plan.js site (kind, layout, x, z)
 * @param {object} room - a layout room
 * @param {number} [delve] - delve level
 * @returns {{kind: string, boss: boolean, mini: boolean, cells: number[][]}[]}
 * @example // planRoom(site, bossRoom).map(e => e.kind) // ["moss_colossus"]
 */
export function planRoom(site, room, delve = 0) {
  const kind = site.kind, tier = tierAt(site.x, site.z), rnd = rngOf(hashInts(room.seed, 4711));
  const cells = n => Array.from({length: n}, () => toWorld(room, WALL_MARGIN + Math.floor(rnd() * Math.max(1, room.A - 2 * WALL_MARGIN)), WALL_MARGIN + Math.floor(rnd() * Math.max(1, room.L - 2 * WALL_MARGIN))));
  const middle = [toWorld(room, Math.floor(room.A / 2), Math.floor(room.L / 2))];
  if (room.role === "treasure") return [{kind: BOSS_OF[kind], boss: true, mini: false, cells: [toWorld(room, Math.floor(room.A / 2), VAULT.seal)]}];
  if (room.role === "key") return [{kind: MINI_OF[kind], boss: false, mini: true, cells: middle}];
  const roster = rosterFor(ROSTER[kind], tier);
  return Array.from({length: guardCount(BASE_GUARDS[room.role] ?? 0, tier, delve)}, () => ({kind: roster[Math.floor(rnd() * roster.length)], boss: false, mini: false, cells: cells(CELL_TRIES)}));
}

/**
 * Query (reads blocks). The first cell where a creature can stand (solid floor under it, air at its feet and head), as a point [x, y, z] in the middle
 * of the cell; null when no cell qualifies; undefined when a cell is not loaded yet (ask again later).
 *
 * @param {object} world - getBlock
 * @param {number[][]} cells - [x, z] candidates
 * @param {number} y - the floor's block row
 * @param {number} height - creature height (blocks)
 */
export function standingSpot(world, cells, y, height) {
  const rows = Math.ceil(height), solid = id => id > 0 && blocks[id].solid !== false && blocks[id].shape !== "cross";
  for (const [x, z] of cells) {
    const floor = world.getBlock(x, y, z);
    if (floor < 0) return undefined;
    if (!solid(floor)) continue;
    let free = true;
    for (let dy = 1; dy <= rows && free; dy++) free = world.getBlock(x, y + dy, z) === 0;
    if (free) return [x + 0.5, y + 1, z + 0.5];
  }
  return null;
}

/** Per-site state of the registered rooms. */
export class Encounters {
  /** @param {object} g - the game */
  constructor(g) { this.g = g; this.done = new Set(); }

  /** Command. A world starts: nothing is registered. */
  reset() { this.done.clear(); }

  /**
   * Command. Registers the creatures of the rooms of `site` near the player as mobs.js spawn points, once per room.
   *
   * @param {object} site - the dungeon the player is in
   * @param {number} delve - the player's delve level (keys carried)
   */
  update(site, delve) {
    const g = this.g, p = g.player.body, world = g.world, kind = kindById(site.kind), tier = tierAt(site.x, site.z), rows = [];
    for (const room of site.layout.rooms) {
      const id = `${site.x},${site.z}:${room.index}:${delve}`;
      if (this.done.has(id) || Math.abs(p.y - room.y) > LEVEL_REACH || Math.abs(p.x - (room.x0 + room.x1) / 2) > REGISTER_RANGE + room.A || Math.abs(p.z - (room.z0 + room.z1) / 2) > REGISTER_RANGE + room.L) continue;
      const plan = planRoom(site, room, delve);
      if (!plan.length) { this.done.add(id); continue; }
      const spots = plan.map(e => standingSpot(world, e.cells, room.y, 2.5));
      if (spots.includes(undefined)) continue; // part of the room is not loaded yet
      this.done.add(id);
      plan.forEach((e, i) => {
        const s = spots[i];
        if (!s) return;
        rows.push({kind: e.kind, x: s[0], y: s[1], z: s[2], radius: e.boss ? BOSS_RADIUS : SPAWN_RADIUS, reachY: e.boss ? BOSS_REACH_Y : SPAWN_REACH_Y, scale: {health: healthMult(tier, delve), tier, delve}, dungeon: kind.id});
      });
    }
    if (rows.length) g.mobs.addSpawnPoints(rows);
  }
}

