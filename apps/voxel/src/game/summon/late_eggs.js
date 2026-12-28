/**
 * Spawn eggs that are registered AFTER the furniture and elevator items (register.js), not with the rest of the eggs: the items that follow the first eggs were recorded in
 * tests/fixtures/registry_ids.json, so an egg added in the middle would move all of them and break every saved game that holds one. A new kind's egg goes here until a release
 * folds the list into one order. The keys stay in egg_order.js too (that file is the order of the list; this one is where the item is made).
 */
export const LATE_EGGS = new Set(["egg_doctor", "egg_schoolteacher", "egg_k9"]);

/** Eggs registered after the last item group of register.js (the rods and the storm blocks), for the same reason: the Patchwork Golem (lightrods/patchwork.js). They are also in `LATE_EGGS`'s role of staying out of the first group. */
export const LATEST_EGGS = new Set(["egg_patchwork"]);

/** The very last egg group, registered after every other item (register.js, last line): the Pool Guest of the Backrooms (liminal/guests.js). */
export const LAST_EGGS = new Set(["egg_pool_guest"]);

/** The egg group after the Pool Guest's, registered after every other item (register.js, last line): the Orc and the Elf (creatures295). */
export const NEWEST_EGGS = new Set(["egg_orc", "egg_elf"]);
