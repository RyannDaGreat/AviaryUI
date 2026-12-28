/**
 * The world's memory (living-world plan E1, agents/plans/alive.md): one saved store with two tables.
 *  - deeds: what the player did, merged per (kind, place) so the store grows with places touched, not with time. A deed is
 *    {kind, place, day, n, ...data}: `day` is the world day (whole days since the world began plus the time of day) of the latest one,
 *    `n` how many times it happened there. Kinds so far: "killed" (place = a village spawn point key, mobs.js `spawnKey`).
 *  - regions: coarse counts per region key (animal numbers, fear, burns), for the systems that need them later.
 * One save field (`memory`), written by the game's snapshot; nothing here is stepped per frame.
 */

/** Save format of this store. Bump with a migration in `fromJSON` when the shape changes. */
const MEMORY_VERSION = 1;

/**
 * Pure function. The table key of a deed.
 * @param {string} kind @param {string} place
 * @returns {string}
 * @example deedKey("killed", "gnome:10,64,-3") // "killed|gnome:10,64,-3"
 */
export const deedKey = (kind, place) => `${kind}|${place}`;

export class Memory {
  /**
   * @param {{v: number, deeds: object[], regions: Array<[string, object]>}|null|undefined} saved - from `toJSON`, or nothing for a new world
   * @throws {Error} when the save is from a newer memory format
   */
  constructor(saved) {
    this.deeds = new Map();
    this.regions = new Map();
    if (!saved) return;
    if (saved.v > MEMORY_VERSION) throw new Error(`memory: saved format ${saved.v} is newer than ${MEMORY_VERSION}`);
    for (const d of saved.deeds ?? []) this.deeds.set(deedKey(d.kind, d.place), d);
    for (const [key, r] of saved.regions ?? []) this.regions.set(key, r);
  }

  /**
   * Command. Records a deed at a place on a world day: a new record, or the existing one counted up (its data and day replaced).
   * @param {string} kind @param {string} place @param {number} day - world days @param {object} [data] - extra fields kept on the record
   * @returns {object} the record
   */
  record(kind, place, day, data = {}) {
    const key = deedKey(kind, place), old = this.deeds.get(key);
    const d = {...old, ...data, kind, place, day, n: (old?.n ?? 0) + 1};
    this.deeds.set(key, d);
    return d;
  }

  /** Query. The deed of a kind at a place, or null. */
  deed(kind, place) { return this.deeds.get(deedKey(kind, place)) ?? null; }

  /** Command. Forgets the deed of a kind at a place (it healed). */
  forget(kind, place) { this.deeds.delete(deedKey(kind, place)); }

  /** Query. Every deed of a kind. @returns {object[]} */
  deedsOf(kind) { return [...this.deeds.values()].filter(d => d.kind === kind); }

  /** Query. The save record. */
  toJSON() { return {v: MEMORY_VERSION, deeds: [...this.deeds.values()], regions: [...this.regions]}; }
}
