/**
 * What a hit does to the armour: the share it takes off, and the wear it puts on every worn piece (a piece breaks at zero).
 */
import {items} from "../items.js";
import {ARMOR_SLOTS, damageAfterArmor, wearOfHit} from "./catalog.js";

/** Hurt causes (`hurtPlayer` tags) that heat armour protects from. */
const HEAT_CAUSES = new Set(["blast", "fire", "lava", "burn", "magma_eel", "fire_elemental", "lava_bomb", "vent_fire", "lava_fissure", "lava_skate", "hot_spring"]); // magma_eel: the Lava Delta's eel (bestiary/underground/delta.js); fire_elemental: its fire and stomp (elemental.js); lava_bomb: the Magma Chamber's eruption (deep/biomes/eruption.js); vent_fire: the Cinder Shoals vents (deep/biomes/vents.js); lava_fissure: the Magma Field eruptions; lava_skate: the Lava Lakes' skate (bestiary/underground/skate.js)

/**
 * Query. Damage left of a hit after the worn armour (points, and heat armour for fire and blasts).
 *
 * @param {import("../inventory.js").Inventory} inventory
 * @param {number} amount - damage before armour
 * @param {string} [cause] - the hurt tag
 * @returns {number} whole damage points, at least 1
 */
export function armorDamage(inventory, amount, cause) {
  const worn = inventory.worn, heat = HEAT_CAUSES.has(cause) ? worn.heat : 0;
  return damageAfterArmor(amount * (1 - heat), worn.points);
}

/** Volume of the clink of armour taking a hit. */
const CLINK_VOLUME = 0.6;

/**
 * Command. Wears every worn piece by one hit; a piece at zero breaks (a sound and a line on screen).
 *
 * @param {object} game - needs inventory, sound(), say()
 * @param {number} amount - damage of the hit before armour
 */
export function wearArmor(game, amount) {
  const armor = game.inventory.armor, wear = wearOfHit(amount);
  let worn = false; // a piece took the hit: one clink for all of them
  for (const slot of ARMOR_SLOTS) {
    const s = armor[slot], def = s && items[s.id];
    if (!def?.dur) continue;
    worn = true;  // the glider and pieces without wear never break
    s.dur = (s.dur ?? def.dur) - wear;  // a piece from an old save has no wear count yet: it starts full
    if (s.dur > 0) continue;
    armor[slot] = null;
    game.sound("tool_break");
    game.say(`${def.name} broke`);
  }
  if (worn) game.sound("armor_clink", undefined, undefined, undefined, {volume: CLINK_VOLUME});
}
