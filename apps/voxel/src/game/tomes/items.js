/**
 * The items of the books you can take out of a library: one "book" item for each tome of catalog.js. A tome item is held and opened like a
 * linking book (the hand model is the same rig), but opens a reading screen with page turning (ui/Tome.svelte) instead of a linking panel.
 * Registered last in items.js, in the order of `TOMES`, so saved item ids never move.
 */
import {TOMES, KINDS, itemKeyOf} from "./catalog.js";

/**
 * Command. Registers the tome items of `tomes` (all of them by default).
 *
 * @param {Function} item - the registry's `item(key, name, kind, options)`
 * @param {object[]} [tomes] - which tomes to register, in catalog order
 */
export function registerTomeItems(item, tomes = TOMES) {
  for (const t of tomes) {
    const kind = KINDS[t.kind];
    item(itemKeyOf(t.id), t.title, "book", {stack: 1, tome: t.id, emblem: kind.emblem, desc: `${kind.name}. ${t.blurb} Right click to read.`, icon: {kind: "age_book", c1: t.cover, c2: kind.trim}});
  }
}
