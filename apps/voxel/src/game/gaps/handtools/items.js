/**
 * Hand tools (owner msg 191: what people would be sad to find missing): Hoe, Clock, Depth Meter, Spyglass, Magic Mirror, Flint and Steel and
 * the Flint they strike. Registered last in items.js so saved item ids never move.
 */

/** Wear (uses) of Flint and Steel. */
const FLINT_STEEL_USES = 64;
/** Chance that digging gravel also drops a flint (blocks.js `bonusDrop`, game.js dropBlock). */
export const GRAVEL_FLINT_CHANCE = 0.12;

/**
 * Command. Registers the hand tools and their recipes.
 *
 * @param {object} reg
 * @param {Function} reg.item - items.js `item(key, name, kind, o)`
 * @param {Function} reg.R - items.js recipe adder `R(out, n, ins, station)`
 * @param {Array<object>} reg.TIERS - items.js tool tiers (key, name, speed, tier, dur, c1, c2)
 * @param {Record<string, string>} reg.HEAD - items.js head material of each tier (an item key or a `#tag`)
 * @param {Record<string, string>} reg.STATION - items.js crafting station of each tier
 */
export function registerHandTools({item, R, TIERS, HEAD, STATION}) {
  for (const t of TIERS) {
    item(`${t.key}_hoe`, `${t.name} Hoe`, "tool", {tool: "hoe", speed: t.speed, tier: t.tier, dur: t.dur, stack: 1, icon: {kind: "hoe", c1: t.c1, c2: t.c2},
      desc: "Right click grass or dirt to till it into crop soil."});
    R(`${t.key}_hoe`, 1, [[HEAD[t.key], 2], ["stick", 2]], STATION[t.key]);
  }
  item("flint", "Flint", "material", {icon: {kind: "flint", c1: "#6b7280"}, desc: "A sharp grey stone. Found in gravel. Strikes sparks on steel."});
  item("flint_steel", "Flint and Steel", "gadget", {stack: 1, dur: FLINT_STEEL_USES, icon: {kind: "flint_steel", c1: "#c4c8cc", c2: "#6b7280"},
    desc: "Right click wood to set it alight. Lights TNT."});
  R("flint_steel", 1, [["iron_ingot", 1], ["flint", 1]], "hand");
  item("clock", "Clock", "gadget", {stack: 1, hold: "lens", icon: {kind: "clock", c1: "#d9a441", c2: "#f4efe0"}, desc: "Shows the time of day while you hold it."});
  R("clock", 1, [["copper_ingot", 3], ["lens", 1], ["sunstone", 1]], "bench");
  item("depth_meter", "Depth Meter", "gadget", {stack: 1, hold: "lens", icon: {kind: "depth_meter", c1: "#c88a3a", c2: "#7fb4e6"},
    desc: "Shows how far above or below the ground you stand."});
  R("depth_meter", 1, [["iron_ingot", 2], ["rope", 2], ["lens", 1]], "bench");
  item("spyglass", "Spyglass", "gadget", {stack: 1, hold: "lens", icon: {kind: "spyglass", c1: "#c9a14a", c2: "#8a5a34"}, desc: "Hold right click to look far away."});
  R("spyglass", 1, [["copper_ingot", 3], ["lens", 2]], "bench");
  item("magic_mirror", "Magic Mirror", "gadget", {stack: 1, hold: "lens", icon: {kind: "magic_mirror", c1: "#cfe9ff", c2: "#d9a441"},
    desc: "Use it and stand still to return to your spawn."});
  R("magic_mirror", 1, [["lens", 2], ["sunstone", 2], ["iron_ingot", 2]], "bench");
}
