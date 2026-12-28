/**
 * Blocks of the Buddyballs: the Buddy Box, a station where every Buddy you caught waits (a right click opens the Pack, where the box lists
 * them: ui/BuddyPlaces.svelte). blocks.js calls `registerBuddyBlocks(def)` at its end, so no older block id moves; the block is `late` and
 * `noItem` for the two block-item loops of items.js, and buddies/items.js makes its item (appended last, so no saved item id moves).
 */

/** The Buddy Box: brass, a copper body and a gold lid that glows a little, so you find it in a dark room. */
export const BUDDY_BOX = {key: "buddy_box", name: "Buddy Box", faces: {top: "age_gold", bottom: "age_brass", side: "age_hull"}, light: 6};

/**
 * Command. Registers the Buddy Box block.
 * @param {Function} def - blocks.js `def(key, name, tiles, options)`
 */
export function registerBuddyBlocks(def) {
  def(BUDDY_BOX.key, BUDDY_BOX.name, BUDDY_BOX.faces, {late: true, noItem: true, hardness: 2, tool: "pick", sound: "metal", color: "#c8903a",
    light: BUDDY_BOX.light, cat: "function", station: "buddy_box", desc: "Right click to open it. Every Buddy you caught waits here."});
}
