// A rig's named fixture for the near farmer: the product gives him nothing (fieldwork.js packOf: his hoe and seed come from his own store, a buy or his hands).
// A test that is about something else (the field, the walk, the day) may start him with a hoe and seed by naming it here; the line it prints says so in the test's output.
import {newStack} from "../src/game/inventory.js";
import {ITEM} from "../src/game/items.js";
import {cellsNeeded} from "../src/game/farm/land.js";

/** What a fixture farmer carries unless the test says otherwise: the hoe the work needs and the seed items of a small field. */
export const FIXTURE_PACK = {rubble_hoe: 1, wheat_seeds: cellsNeeded(), wheat: 0};

/**
 * Command. Makes every farmer's pack of this FieldWork start with `pack` (the hoe, seed items and grain) from now on, and prints "FIXTURE" with what was given. Replaces `packOf` on the instance, so the product stays clean. Mutates `fw`.
 * @param {{packOf: Function, packs: Map}} fw - a FieldWork @param {string} why - what the test is about instead @param {Object<string, number>} [pack]
 * @example giveFarmerFixture(head.rt.fieldwork, "the fence") // prints "FIXTURE farmer: rubble_hoe 1, wheat_seeds 20 (the fence)"
 */
export function giveFarmerFixture(fw, why, pack = FIXTURE_PACK) {
  const real = fw.packOf.bind(fw);
  fw.packOf = e => {
    const fresh = !fw.packs.has(e.person.id), inventory = real(e);
    if (fresh) Object.entries(pack).filter(([, n]) => n > 0).forEach(([key, n], i) => { inventory.slots[i] = newStack(ITEM[key], n); });
    return inventory;
  };
  console.log(`FIXTURE farmer: ${Object.entries(pack).filter(([, n]) => n > 0).map(([key, n]) => `${key} ${n}`).join(", ")} (${why})`);
}
