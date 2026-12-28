/**
 * The items of magic: the Wand and the Staff (foci: an item with a `focus` field casts spells with the right button), and the Mana Potion. Registered last
 * (summon/register.js) so no saved item id moves. Names are plain; the recipes and numbers are not approved by the owner.
 *
 * `focus.slots` is how many spells the item holds; `focus.fixed` is the id of a spell that occupies slot 0 and works without Mana (the Glimmer Wand's own bridge).
 */

/** Pure function. The focus fields of the items that cast, by item key (items.js adds `focus` to the Glimmer Wand from this too). @example FOCI.magic_staff.slots // 4 */
export const FOCI = {
  glimmer_wand: {slots: 2, fixed: "bridge"},
  magic_wand: {slots: 2},
  magic_staff: {slots: 4},
};

/**
 * Command. Registers the magic items and their recipes.
 *
 * @param {Function} item - the registry's `item(key, name, kind, options)`
 * @param {Function} R - the registry's recipe adder `R(out, n, ins, station)`
 */
export function registerMagicItems(item, R) {
  item("magic_wand", "Wand", "gadget", {stack: 1, focus: FOCI.magic_wand, hold: "wand", icon: {kind: "glimmer_wand", c1: "#c9a6ff", c2: "#8a5a32"}, desc: "A focus for spells: right click casts the selected spell. R picks the next one; hold Y for the wheel. Costs Mana, not durability."});
  item("magic_staff", "Staff", "gadget", {stack: 1, focus: FOCI.magic_staff, hold: "wand", icon: {kind: "glimmer_wand", c1: "#7fe0f5", c2: "#5a3d22"}, desc: "A focus that holds four spells. Right click casts the selected one; R picks the next; hold Y for the wheel."});
  item("mana_potion", "Mana Potion", "food", {hunger: 0, potion: "mana", stack: 8, icon: {kind: "jump_bottle", c1: "#5a6ae8", c2: "#d8dcff"}, desc: "Drink it to fill half your Mana bar."});
  R("magic_wand", 1, [["stick", 1], ["glow_dust", 2], ["frostgem", 1]], "bench");
  R("magic_staff", 1, [["stick", 3], ["glow_dust", 4], ["sunstone", 1], ["frostgem", 1]], "forge");
  R("mana_potion", 1, [["glow_dust", 3], ["jelly", 1]], "cauldron");
}
