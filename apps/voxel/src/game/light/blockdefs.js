/**
 * What the light engine adds to the block and item registries. blocks.js, items.js and textures/recipes.js each call one function
 * from here, so those shared files keep one-line hooks and everything about the parts lives in this folder.
 */
import {PARTS} from "./parts.js";
import "./machines.js"; // registers the machine parts (side effect)
import "./power.js"; // registers the water wheels and the windmill sails (side effect)

/** Hunger points a bread restores (a trail loaf gives 7, a grilled chop 9). */
const BREAD_HUNGER = 8;

/** Item key of the Lumen Ledger. */
export const LEDGER_KEY = "lumen_ledger";

/**
 * Command. Registers one block per part kind. Called from blocks.js (appended at the end, so no older id moves).
 * Part blocks are drawn by the part views, not by the chunk mesher (`part` flag), so turning a part never remeshes a chunk.
 *
 * @param {Function} def - blocks.js `def`
 */
export function registerLightBlocks(def) {
  for (const spec of PARTS.values()) {
    if (spec.own) continue; // parts of signals/ register their own blocks (signals/blockdefs.js)
    def(spec.block, spec.name, {top: `beam_${spec.kind}_top`, bottom: `beam_${spec.kind}_top`, side: `beam_${spec.kind}_side`}, {
      shape: "box", boxes: [spec.box], opaque: false, lightBlock: 0, hardness: 0.8, tool: "any", sound: "metal", color: spec.color, cat: "light",
      part: spec.kind, light: spec.kind === "lantern" ? 13 : 0,
    });
  }
}

/**
 * Command. Registers the Lumen Ledger item. Called from items.js after the gadgets.
 *
 * @param {Function} item - items.js `item`
 */
export function registerLightItems(item) {
  item(LEDGER_KEY, "Lumen Ledger", "gadget", {stack: 1, icon: {kind: "lumen_ledger", c1: "#c8a050", c2: "#9ad8e8"}});
  // what the steam machines make and eat
  item("grain", "Grain", "material", {icon: {kind: "sack", c1: "#d8b860", c2: "#8a6a3a"}});
  item("flour", "Flour", "material", {icon: {kind: "sack", c1: "#f0e8d8", c2: "#b0a080"}});
  item("dough", "Dough", "material", {icon: {kind: "dough", c1: "#e8d8b0"}});
  item("bread", "Bread", "food", {hunger: BREAD_HUNGER, icon: {kind: "loaf", c1: "#c8883a"}});
}

/**
 * Command. Registers the recipes. Called from items.js after the other recipes.
 *
 * @param {Function} R - items.js recipe function (out, count, [[ingredient, n]], station)
 */
export function registerLightRecipes(R) {
  R("beam_lantern", 1, [["lantern", 1], ["lens", 1], ["iron_ingot", 1]], "bench");
  R("beam_mirror", 2, [["glass", 1], ["copper_ingot", 1]], "bench");
  R("beam_splitter", 1, [["glass", 2], ["copper_ingot", 1]], "bench");
  for (const [hue, dye] of [["red", "red"], ["amber", "yellow"], ["green", "green"], ["teal", "teal"], ["blue", "blue"], ["violet", "purple"]]) R(`beam_filter_${hue}`, 2, [["glass", 1], [`dye_${dye}`, 1]], "bench");
  R("beam_shutter", 1, [["iron_ingot", 2], ["stick", 2]], "bench");
  R("beam_lamp", 1, [["lens", 1], ["glow_dust", 2], ["copper_ingot", 1]], "bench");
  R("beam_rotor", 1, [["iron_ingot", 3], ["copper_ingot", 2], ["sunstone", 1]], "bench");
  R("beam_piston", 1, [["iron_ingot", 3], ["#plank", 2], ["sunstone", 1]], "bench");
  R("beam_lift", 1, [["iron_ingot", 4], ["rope", 2], ["sunstone", 2], ["#plank", 4]], "bench");
  R("grain", 2, [["fiber", 1]], "bench");
  R("beam_shaft", 4, [["copper_ingot", 1], ["stick", 1]], "bench");
  R("beam_cog", 2, [["copper_ingot", 1], ["#plank", 1]], "bench");
  R("beam_big_cog", 1, [["copper_ingot", 2], ["#plank", 3]], "bench");
  R("beam_gearbox", 1, [["iron_ingot", 2], ["copper_ingot", 2]], "bench");
  R("beam_clutch", 1, [["iron_ingot", 1], ["copper_ingot", 1], ["lens", 1]], "bench");
  R("beam_drive", 1, [["iron_ingot", 3], ["copper_ingot", 2], ["rope", 2]], "bench");
  R("beam_conveyor", 4, [["rope", 2], ["#plank", 1]], "bench");
  R("beam_hopper", 1, [["iron_ingot", 2]], "bench");
  R("beam_saw", 1, [["iron_ingot", 3], ["copper_ingot", 1], ["#plank", 2]], "bench");
  R("beam_millstone", 1, [["stone", 4], ["iron_ingot", 1]], "bench");
  R("beam_mixer", 1, [["iron_ingot", 2], ["#plank", 2]], "bench");
  R("beam_press", 1, [["iron_ingot", 4], ["stone", 2], ["#plank", 2]], "bench");
  R("beam_oven", 1, [["stone", 4], ["iron_ingot", 2], ["lens", 1]], "bench");
  R("beam_water_wheel", 1, [["#plank", 6], ["beam_shaft", 1]], "bench");
  R("beam_great_water_wheel", 1, [["#plank", 16], ["iron_ingot", 2], ["beam_shaft", 1]], "bench");
  R("beam_windmill_sails", 1, [["stick", 8], ["fiber", 8], ["rope", 2], ["beam_shaft", 1]], "bench");
  R(LEDGER_KEY, 1, [["lens", 1], ["iron_ingot", 2], ["glow_dust", 1], ["stick", 1]], "bench");
}
