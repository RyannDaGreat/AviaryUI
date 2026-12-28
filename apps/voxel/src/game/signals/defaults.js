/**
 * What generated decor shows before anybody touches it: the text of a town's sign, the colours of its banner, the flower in its pot.
 * World generation only places the blocks; the runtime (runtime.js) calls `defaultDecor` when the column arrives, with a hash of the cell,
 * so the same world always shows the same signs. Pure functions only.
 */
import {CONCRETE_COLORS} from "./constants.js";
import {PATTERNS} from "./banner.js";

/** What town signs say: lines of capitals (font.js wraps and sizes them). */
export const TOWN_SIGNS = [
  ["MARKET", "THIS WAY", "", ""],
  ["PLEASE SHUT", "THE GATE", "", ""],
  ["WELL AND", "BAKERY", "STRAIGHT ON", ""],
  ["NO CARTS", "AFTER DARK", "", ""],
  ["WELCOME", "STAY AS LONG", "AS YOU LIKE", ""],
  ["LOST GOAT?", "ASK AT THE", "MILL", ""],
];
/** Flowers that stand in town pots (item keys). */
export const POT_FLOWERS = ["flower_sunpoppy", "flower_bluebell", "flower_pinkwhorl", "flower_emberlily"];
const DYE_KEYS = CONCRETE_COLORS.map(([key]) => key);
const PATTERN_KEYS = Object.keys(PATTERNS);
/** A generated banner has a base colour and this many pattern layers. */
const BANNER_LAYERS = 2;

/**
 * Pure function. The data of a generated decor block.
 *
 * @param {"sign"|"banner"|"pot"|"frame"} type - decor type of the block (blocks[id].decor.type)
 * @param {number} hash - uint32 from the cell and the world seed
 * @returns {object} the same shape decor.js keeps: sign {lines}, banner {base, layers}, pot {plant}, frame {item}
 *
 * @example defaultDecor("sign", 0) // {lines: ["MARKET", "THIS WAY", "", ""]}
 * @example defaultDecor("pot", 1) // {plant: "flower_bluebell"}
 * @example defaultDecor("banner", 0) // {base: "red", layers: [{p: "stripe_h", c: "orange"}, {p: "border", c: "yellow"}]}
 */
export function defaultDecor(type, hash) {
  switch (type) {
    case "sign": return {lines: TOWN_SIGNS[hash % TOWN_SIGNS.length]};
    case "pot": return {plant: POT_FLOWERS[hash % POT_FLOWERS.length]};
    case "banner": {
      const layers = [];
      for (let i = 0; i < BANNER_LAYERS; i++) layers.push({p: PATTERN_KEYS[(hash + i * 3) % PATTERN_KEYS.length], c: DYE_KEYS[(hash + i + 1) % DYE_KEYS.length]});
      return {base: DYE_KEYS[hash % DYE_KEYS.length], layers};
    }
    case "frame": return {item: null};
  }
  throw new Error(`no default for decor type ${type}`);
}
