/**
 * What the player sees of a dungeon run: the room counter, the boss, and the loot summary when they leave. One tracker per game, fed by the dungeon
 * runtime twice a second with the dungeon the player is in (or null) and the room they stand in.
 *
 * The boss state is read from the world (the Vault Seal in the middle of the boss room: sealed, or spent once the boss died), so two players
 * in one dungeon agree on it without a message: the seal is a block edit and block edits are shared.
 */
import {ID} from "../blocks.js";
import {items} from "../items.js";
import {kindById} from "./kinds.js";
import {tierAt, TIER_WORDS, DELVE_KEY} from "./tier.js";
import {toWorld} from "./layout.js";
import {VAULT} from "./rooms/finale.js";

/** Seconds the loot summary stays on screen after the player leaves the dungeon. */
export const SUMMARY_SECONDS = 14;

/**
 * Pure function. What a pack gained: the items whose count is higher in `after` than in `before`.
 *
 * @param {Map<number, number>} before - item id to count
 * @param {Map<number, number>} after
 * @returns {{id: number, n: number}[]} biggest gain first
 * @example gained(new Map([[1, 2]]), new Map([[1, 5], [2, 1]])) // [{id: 1, n: 3}, {id: 2, n: 1}]
 * @example gained(new Map([[1, 2]]), new Map([[1, 1]])) // []
 */
export function gained(before, after) {
  const out = [];
  for (const [id, n] of after) { const d = n - (before.get(id) ?? 0); if (d > 0) out.push({id, n: d}); }
  return out.sort((a, b) => b.n - a.n || a.id - b.id);
}

/**
 * Pure function. The pack as a map of item id to count.
 *
 * @param {Array<{id: number, n: number}|null>} slots
 * @example [...packCounts([{id: 3, n: 2}, null, {id: 3, n: 4}])] // [[3, 6]]
 */
export function packCounts(slots) {
  const m = new Map();
  for (const s of slots) if (s) m.set(s.id, (m.get(s.id) ?? 0) + s.n);
  return m;
}

/**
 * Pure function. The plain-words line of a boss state.
 *
 * @example bossLine("sealed") // "Boss: asleep"
 * @example bossLine("defeated") // "Boss: defeated"
 * @example bossLine("awake") // "Boss: awake"
 * @example bossLine(null) // null (this dungeon has no boss room)
 */
export const bossLine = state => state === null ? null : `Boss: ${state === "sealed" ? "asleep" : state}`;

export class DelveTracker {
  /** @param {object} g - the game */
  constructor(g) { this.g = g; this.reset(); }

  /** Command. A world starts or stops. */
  reset() { this.site = null; this.seen = new Set(); this.before = null; this.summary = null; this.summaryT = 0; this.bossAwake = false; }

  /** Query. The boss state of a site: "sealed" (asleep or fighting), "defeated", or null when the site has no boss room (or its seal is not loaded). */
  bossState(site) {
    const room = site.layout.rooms.find(r => r.role === "treasure");
    if (!room) return null;
    const [x, z] = toWorld(room, Math.floor(room.A / 2), VAULT.seal), id = this.g.world.getBlock(x, room.y, z);
    return id === ID.seal_vault ? "sealed" : id === ID.seal_spent ? "defeated" : null;
  }

  /** Query. How many Delve Keys the player carries: the delve level (keys are not used up). */
  delveLevel() { return this.g.inventory.count(DELVE_KEY); }

  /**
   * Command. One tick: the player is in `site` (or null) and in `room`.
   *
   * @param {object|null} site
   * @param {object|null} room
   * @param {number} delve - the delve level this run
   */
  update(site, room, delve) {
    if (site && !this.site) { this.before = packCounts(this.g.inventory.slots); this.seen = new Set(); this.summary = null; this.bossAwake = false; }
    if (!site && this.site) this.leave();
    this.site = site; this.delve = delve;
    if (!site) return;
    if (room) this.seen.add(room.index);
    this.boss = this.bossState(site);
    this.bossAwake = !!this.g.mobs.boss;
  }

  /** Command. The player left the dungeon: the loot summary shows. */
  leave() {
    const got = gained(this.before, packCounts(this.g.inventory.slots)), site = this.site, kind = kindById(site.kind);
    this.summary = {
      title: `${kind.name}, ${TIER_WORDS[tierAt(site.x, site.z)]}${this.delve ? `, delve ${this.delve}` : ""}`,
      lines: [`Rooms visited: ${this.seen.size} of ${site.layout.rooms.length}`, bossLine(this.bossState(site)), ...(got.length ? got.map(({id, n}) => `${n} ${items[id].name}`) : ["No loot taken."])].filter(Boolean),
    };
    this.summaryT = SUMMARY_SECONDS;
  }

  /** Command. Time passes: the summary fades out. */
  tick(dt) { if (this.summaryT > 0 && (this.summaryT -= dt) <= 0) this.summary = null; }

  /** Query. The HUD record, or null outside a dungeon with no summary to show. */
  hud() {
    if (this.site) {
      const kind = kindById(this.site.kind);
      return {name: kind.name, tier: tierAt(this.site.x, this.site.z), delve: this.delve, room: this.seen.size, rooms: this.site.layout.rooms.length, boss: bossLine(this.boss === "sealed" && this.bossAwake ? "awake" : this.boss ?? null), bossAwake: this.bossAwake, summary: null};
    }
    return this.summary ? {summary: this.summary} : null;
  }
}
