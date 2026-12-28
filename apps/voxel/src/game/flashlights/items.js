/**
 * The items and recipes of the directional lights (table.js). summon/register.js calls `registerFlashlightItems(item, R)` at the very end of the item
 * registry, so no saved item id moves (tests/registry_ids.mjs). They are gadgets (nothing here is a block). A light with a tank has `dur` = the tank
 * seconds, so a new stack is full and the slot bar shows what is left (inventory.js newStack, Slot.svelte).
 */
import {LIGHTS, LIGHT_KEYS} from "./table.js";

/** One plain line each, shown in the tooltip (descriptions.js style). */
const DESC = {
  miner_flashlight: "A long white beam. Hold it and right click to switch it on. Burns Grub Oil or Glow Dust from your pack.",
  mushroom_lamp: "Lights all round you in violet while it is in your hotbar. Eats a mushroom from your pack now and then.",
  sun_lens: "A very long golden beam. Right click to switch it on. It charges in daylight while it sits in your hotbar.",
  magma_lantern: "A warm glow that never runs out. Right click to light it. It sets wood alight, and burns you in water.",
  prism_spotlight: "Right click to switch it on, R to focus: wide, middle, tight. Burns Glow Dust fast.",
};

/** Icon colours: c1 body (or main colour), c2 glow or iron, see icons.js. */
const ICON = {
  miner_flashlight: {c1: "#c9a24a", c2: "#fff2c4"}, mushroom_lamp: {c1: "#8a52d8", c2: "#7ff0c0"}, sun_lens: {c1: "#c9a24a", c2: "#f6c24a"},
  magma_lantern: {c1: "#ff7a22", c2: "#3a3a44"}, prism_spotlight: {c1: "#46505e", c2: "#bfe6ff"},
};

/**
 * Recipes: [item, station, ingredients]. All ingredients already exist. The Miner's Flashlight and the Mushroom Lamp are bench work; the Sun Lens, the
 * Magma Lantern and the Prism Spotlight need the forge (heat and tools of the deeper kinds).
 */
export const LIGHT_RECIPES = [
  ["miner_flashlight", "bench", [["iron_ingot", 2], ["copper_ingot", 1], ["lens", 1], ["glow_dust", 2]]],
  ["mushroom_lamp", "bench", [["glowcap", 4], ["spore", 2], ["copper_ingot", 1], ["glass", 1]]],
  ["sun_lens", "forge", [["sunstone", 3], ["lens", 2], ["iron_ingot", 2], ["copper_ingot", 1]]],
  ["magma_lantern", "forge", [["slag_steel", 2], ["obsidian", 2], ["magmarock", 2], ["iron_ingot", 1]]],
  ["prism_spotlight", "forge", [["lens", 3], ["frostgem", 1], ["iron_ingot", 3], ["copper_ingot", 2], ["glow_dust", 2]]],
];

/**
 * Command. Registers the light items and their recipes (appends to the registry, in the order of LIGHT_KEYS).
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js `R(out, n, ins, station)`
 */
export function registerFlashlightItems(item, R) {
  for (const key of LIGHT_KEYS) {
    const def = LIGHTS[key];
    item(key, def.name, "gadget", {stack: 1, light: key, hold: def.mode === "beam" ? "wand" : "upright", ...(def.tank ? {dur: def.tank} : {}), icon: {kind: key, ...ICON[key]}, desc: DESC[key]});
  }
  for (const [out, station, ins] of LIGHT_RECIPES) R(out, 1, ins, station);
}
