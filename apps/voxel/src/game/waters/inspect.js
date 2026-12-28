/**
 * Look-at lines for the kinds of water (waters/seas.js, waters/kinds.js): right click water with an empty hand and the game says what this water is like: its colour,
 * its temperature and whether you can drink it. The plain water lines of inspect/text_nature.js come first.
 */
import {where} from "../inspect/registry.js";
import {baseKey} from "../inspect/core.js";
import {blocks} from "../blocks.js";
import {SEAS} from "./seas.js";
import {viewWaterKind, drinkVerdict} from "./kinds.js";

/**
 * Pure function. The second line of a kind's text: the surface temperature in plain words.
 *
 * @param {number} temp - degrees Celsius
 * @returns {string}
 * @example temperatureLine(1) // "It is about 1 degree at the surface: cold enough to hurt."
 * @example temperatureLine(27) // "It is about 27 degrees at the surface: bath warm."
 * @example temperatureLine(42) // "It is about 42 degrees at the surface: too hot to swim in."
 */
export function temperatureLine(temp) {
  const feel = temp < 8 ? "cold enough to hurt" : temp < 14 ? "cool" : temp < 20 ? "mild" : temp < 32 ? "bath warm" : "too hot to swim in";
  return `It is about ${temp} ${temp === 1 ? "degree" : "degrees"} at the surface: ${feel}.`;
}

/** The kind of the water block aimed at, found once per target (every rule below asks). */
const kindOfTarget = new WeakMap();
const isWaterBlock = (game, x, y, z) => blocks[game.world.getBlock(x, y, z)].liquid === "water";
function kindAt(t, game) {
  if (!kindOfTarget.has(t)) {
    const w = game.world;
    kindOfTarget.set(t, viewWaterKind(w.terrain, (x, y, z) => isWaterBlock(game, x, y, z), (x, y, z) => blocks[w.getBlock(x, y, z)].opaque, t.x + 0.5, t.y + 0.5, t.z + 0.5));
  }
  return kindOfTarget.get(t);
}

for (const [id, kind] of SEAS.entries()) {
  where(`water:${kind.key}`, (t, game) => baseKey(blocks[t.id].key) === "water" && kindAt(t, game) === id, [`${kind.name}. ${kind.note}`, temperatureLine(kind.temp), drinkVerdict(id).line], {chain: true});
}
