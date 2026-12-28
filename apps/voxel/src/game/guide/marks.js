/**
 * First-discovery marks of the Field Guide (owner R142, R35): each entry can be seen, met and caught. Saved with the world (sundries/fieldguide.js `toJSON`).
 *  - creature: seen (in sight), met (within a few blocks), caught (a Buddy of that kind is in the Buddy Dex).
 *  - item: seen (it has been in your pack). vehicle: seen and met (you got in). place and biome: seen, met (you stood there or the guide walked you there). shop: met (you traded).
 */

/** The marks as bits. */
export const SEEN = 1, MET = 2, CAUGHT = 4;

/** The marks each kind of entry can show (the guide draws only these). */
export const MARKS_OF = {item: SEEN, block: SEEN, creature: SEEN | MET | CAUGHT, vehicle: SEEN | MET, place: SEEN | MET, shop: MET};

/** Pure function. The tab-agnostic kind of an entry id. @example kindOfId("creature:wolf") // "creature" @example kindOfId("biome:woods") // "place" */
export const kindOfId = id => { const k = id.slice(0, id.indexOf(":")); return k === "biome" ? "place" : k; };

/**
 * Pure function. Which marks an entry can have, as bits. A block item is an item.
 *
 * @example marksFor("creature:wolf") // 7
 * @example marksFor("item:torch") // 1
 * @example marksFor("shop:bakery") // 2
 */
export const marksFor = id => MARKS_OF[kindOfId(id)];

export class Marks {
  /** @param {Array<[string, number]>} [saved] - from `toJSON` */
  constructor(saved = []) { this.bits = new Map(saved); }

  /** Query. The marks of an entry id (0 for none). */
  get(id) { return this.bits.get(id) ?? 0; }

  /** Command. Adds marks to an entry. @returns {boolean} whether something new was marked */
  add(id, bits) {
    const had = this.get(id);
    if ((had | bits) === had) return false;
    this.bits.set(id, had | bits);
    return true;
  }

  /** Query. The marks as save data: pairs of entry id and bits. */
  toJSON() { return [...this.bits]; }
}
