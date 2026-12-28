/**
 * Which cave folk sell a light (deep/folk/runtime.js `shopOffers` adds them in worlds of ERA_LIGHTS or later; the roles table of deep/folk/roles.js stays as it was, so older
 * worlds trade exactly as before). The Lantern-keeper sells the Mushroom Lamp, the Mole-miner the Miner's Flashlight, the Crystal-tuner the Prism Spotlight, the Fire-keeper
 * the Magma Lantern. The Sun Lens is never sold: it is found on the heights or forged. Prices are the shops' own (shops/value.js, from the recipe).
 */
import {atLeast, ERA_LIGHTS} from "../world/era.js";

/** [item key, pack size] by cave folk role. */
export const LIGHT_SALES = {
  lantern_keeper: [["mushroom_lamp", 1]],
  mole_miner: [["miner_flashlight", 1]],
  crystal_tuner: [["prism_spotlight", 1]],
  fire_keeper: [["magma_lantern", 1]],
};

/**
 * Pure function. The extra goods a cave folk role sells in a world.
 *
 * @param {string} role - key of deep/folk/roles.js ROLES
 * @param {{era: number}} terrain - the world's terrain (its era)
 * @returns {Array<[string, number]>}
 *
 * @example lightSales("lantern_keeper", {era: 16}) // [["mushroom_lamp", 1]]
 * @example lightSales("lantern_keeper", {era: 15}) // [] (an older world)
 * @example lightSales("librarian", {era: 16}) // []
 */
export const lightSales = (role, terrain) => atLeast(terrain, ERA_LIGHTS) ? LIGHT_SALES[role] ?? [] : [];
