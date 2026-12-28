/**
 * Which interior (site.js) belongs to which box of a world: one interior per box. A box has no number of its own in the world (a box is a multiblock in the saved edits), so the number is
 * kept here, by the place the box stands: the first time a box is asked about it gets the slot its place hashes to (site.js `startSlot`), or the next free one. When a box flies, its entry
 * moves with it (`move`), so the inside stays the inside. Saved with the world (game.js rawSnapshot `tardis`). A box that is broken keeps its entry: put down again in the same place, it is the
 * same inside again; put down elsewhere, it is a new one.
 */
import {startSlot, SITE_COUNT} from "./site.js";

/** Pure function. The key of a place in the registry. @example keyOf({x: 1, y: 64, z: -2}) // "1,64,-2" */
export const keyOf = b => `${b.x},${b.y},${b.z}`;

export class Registry {
  /** @param {{boxes?: number[][]}|null} [json] - what `toJSON` gave: [[x, y, z, interior], ...] */
  constructor(json = null) {
    /** @type {Map<string, number>} place key -> interior number */
    this.ids = new Map((json?.boxes ?? []).map(([x, y, z, id]) => [keyOf({x, y, z}), id]));
    this.taken = new Set(this.ids.values());
  }

  /**
   * Command (assigns on first ask). The interior of the box standing at `box`.
   * @param {{x: number, y: number, z: number}} box
   * @returns {number}
   * @throws {Error} when every interior is taken
   * @example new Registry().idOf({x: 1, y: 64, z: 1}) // a number in 0..65535, the same for the same place
   */
  idOf(box) {
    const key = keyOf(box);
    if (this.ids.has(key)) return this.ids.get(key);
    if (this.taken.size >= SITE_COUNT) throw new Error("tardis: every interior of this world is in use");
    let id = startSlot(box);
    while (this.taken.has(id)) id = (id + 1) % SITE_COUNT;
    this.ids.set(key, id); this.taken.add(id);
    return id;
  }

  /** Command. The box that stood at `from` now stands at `to`: its interior goes with it. Throws when nothing is registered at `from`. */
  move(from, to) {
    const id = this.ids.get(keyOf(from));
    if (id === undefined) throw new Error(`tardis: no box registered at ${keyOf(from)}`);
    this.ids.delete(keyOf(from));
    this.ids.set(keyOf(to), id);
  }

  /** Query. The interior of a place, or undefined when no box has been asked about there. */
  get(box) { return this.ids.get(keyOf(box)); }

  /** Query. The place key of the box that has interior k, or undefined. */
  placeOf(k) { for (const [key, id] of this.ids) if (id === k) return key; return undefined; }

  /** Query. For the save file. */
  toJSON() { return {boxes: [...this.ids].map(([key, id]) => [...key.split(",").map(Number), id])}; }
}
