/**
 * The coloured lights of the fairy light strings, and the flashes of firework bursts (below). The strings (finds/garland.js) report their bulbs
 * here while the evening is on; `syncBulbLamps` hands each string's bulbs to the world as lamps (World.setLamps), so they give red, green and
 * blue block light like a fairy light block (rgblight.js): a red bulb lights the wall behind it red, and a wall in between stops it.
 * `version` changes whenever a set changes, so the sync looks at the sets only then.
 */
import {emissionRgb} from "../rgblight.js";

/** Light level of a string's bulb at full colour: the level of a fairy light block (blocks.js fairy_*). */
const BULB_LEVEL = 8;
/** Brightest light level. */
const MAX_LEVEL = 15;

/** @type {Map<number, number[][]>} string id -> bulbs [x, y, z, r, g, b] (colour 0..1 sRGB, above 1 for brighter bulbs) */
const sets = new Map();
let nextId = 1;

/** The shared state: the version counter the volume watches. */
export const bulbLights = {version: 0};

/** Command. A new id for one string. */
export const newBulbSet = () => nextId++;

/**
 * Command. Sets (or with null removes) the lit bulbs of one string and bumps the version.
 *
 * @param {number} id - from newBulbSet @param {number[][]|null} bulbs - [x, y, z, r, g, b] each, or null when the string is off or gone
 */
export function setBulbLights(id, bulbs) {
  if (bulbs === null) { if (!sets.delete(id)) return; } else sets.set(id, bulbs);
  bulbLights.version++;
}

/**
 * Pure function. The lamps of a string's bulbs for World.setLamps: the cell of each bulb and its light levels (its colour as it is, at BULB_LEVEL
 * times its strongest channel: a paper lantern string, 1.3, gives level 10). Bulbs sharing a cell keep the brighter channels of the two.
 *
 * @param {number[][]} bulbs - [x, y, z, r, g, b] each
 * @returns {number[]} flat [x, y, z, rgb, ...]
 *
 * @example bulbLamps([[3.5, 70.2, -1.5, 1, 0.416, 0.353]]) // [3, 70, -2, 0x832]
 */
export function bulbLamps(bulbs) {
  const cells = new Map();
  for (const [x, y, z, r, g, b] of bulbs) {
    const peak = Math.max(r, g, b);
    if (peak <= 0) continue;
    const v = emissionRgb(Math.min(MAX_LEVEL, Math.round(BULB_LEVEL * peak)), [r / peak, g / peak, b / peak], false);
    const key = `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`, w = cells.get(key) ?? 0;
    cells.set(key, Math.max(v & 0xf00, w & 0xf00) | Math.max(v & 0x0f0, w & 0x0f0) | Math.max(v & 0x00f, w & 0x00f));
  }
  return [...cells].flatMap(([key, v]) => [...key.split(",").map(Number), v]);
}

/**
 * Command. Brings the world's lamps up to date with the lit strings: a string that changed or went out since the last call is set again.
 * Mutates `sent` (string id -> the bulb list last sent) and the world's lamps.
 *
 * @param {{setLamps: Function}} world - the World
 * @param {Map<number, number[][]>} sent - what this world was last given, kept by the caller
 */
export function syncBulbLamps(world, sent) {
  for (const [id, bulbs] of sets) if (sent.get(id) !== bulbs) { world.setLamps(`bulbs ${id}`, bulbLamps(bulbs)); sent.set(id, bulbs); }
  for (const id of sent.keys()) if (!sets.has(id)) { world.setLamps(`bulbs ${id}`, null); sent.delete(id); }
}

/**
 * The flashes of firework bursts (festive/sparkfield.js) as short-lived coloured lights: the volume splats each one over a wide square
 * (its light falls on the ground and walls under the burst in the burst's colour). The spark field replaces the whole list when a flash
 * starts, steps down or ends; `version` tells the volume to rebuild its flash layer.
 * @type {{version: number, list: number[][]}} list: [x, y, z, r, g, b, radius] (colour 0..1, already scaled by the flash's current step)
 */
export const flashLights = {version: 0, list: []};

/**
 * Command. Replaces the lit firework flashes.
 * @param {number[][]} list - [x, y, z, r, g, b, radius] each
 */
export function setFlashLights(list) {
  flashLights.list = list;
  flashLights.version++;
}
