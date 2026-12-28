/**
 * Flag blocks, items, recipes and the world generation helper (plan A11). A flag is two kinds of block: plain flagpole pieces, and a flag
 * block per design (designs.js) that is the top of the pole with a brass cap. The cloth itself is no block: the runtime (runtime.js) draws it
 * from the top of every flag block it knows, streaming downwind (cloth.js), so a flag needs no saved data and works the same placed by hand
 * or by the world generator.
 *
 * `registerFlagBlocks({def, registerTile})` runs once at the end of blocks.js and `registerFlagItems(item, R, blocks)` once at the end of
 * items.js, so no older block or item id moves. Every block here is `late` and `noItem` for the block-item loops of items.js; the items are
 * made in registerFlagItems from the `flagItem` flag.
 */
import {FLAG_DESIGNS} from "./designs.js";

/** The pole: a steel rod two sixteenths thick, the full cell tall. The flag block ends in a brass cap two sixteenths above the rod. */
const POLE_BOX = [7, 0, 7, 9, 16, 9], TOP_ROD = [7, 0, 7, 9, 14, 9], CAP_BOX = [6, 14, 6, 10, 16, 10];
/** Pole tile (brushed steel of the furniture, furniture/tiles.js) and cap tile (the brass of the bell, sundries/tiles.js). */
const POLE_TILE = "fm_steel", CAP_TILE = "bell_brass", POLE_COLOUR = "#98a0ac", CAP_COLOUR = "#c9a24a";
/** The cloth hangs from this height in the flag block (blocks above its floor): the bottom of the cap. */
export const HOIST_TOP = CAP_BOX[1] / 16;
/** Flagpole pieces one iron ingot makes, and fluff tufts in one flag. */
const POLES_PER_INGOT = 4, FLAG_TUFTS = 3;

/**
 * Pure function. Block key of a design's flag block (and of its item).
 *
 * @example flagKey("trans") // "flag_trans"
 */
export const flagKey = design => `flag_${design}`;

/**
 * Command. Registers the flagpole and one flag block per design (appends to the registry).
 *
 * @param {{def: Function, registerTile: Function}} api - blocks.js helpers
 */
export function registerFlagBlocks({def, registerTile}) {
  const own = {late: true, noItem: true, flagItem: true, shape: "box", solid: false, opaque: false, hardness: 0.6, tool: "any", sound: "metal", cat: "build", attached: "floor", chain: "flagpole"}; // chain: a pole stands on the pole under it, a flag on the pole under it (sim.js supported)
  def("flagpole", "Flagpole", POLE_TILE, {...own, boxes: [POLE_BOX], color: POLE_COLOUR, desc: "A steel pole. Stack them and put a flag on top."});
  const cap = registerTile(CAP_TILE, CAP_COLOUR), rod = registerTile(POLE_TILE, POLE_COLOUR);
  for (const d of FLAG_DESIGNS) {
    def(flagKey(d.key), d.name, POLE_TILE, {
      ...own, flag: d.key, color: POLE_COLOUR, boxes: [[...TOP_ROD, Array(6).fill(rod)], [...CAP_BOX, Array(6).fill(cap)]],
      desc: `The ${d.name.replace(/Flag|Pride/g, m => m.toLowerCase())}. Tops a flagpole and waves in the wind.`,
    });
  }
}

/**
 * Command. Registers the flag items and their recipes: flagpole pieces at the bench, flags at the loom (fluff plus the dyes of the design).
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {Array<object>} blocks - the block registry
 */
export function registerFlagItems(item, R, blocks) {
  for (const b of blocks) if (b.flagItem) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  R("flagpole", POLES_PER_INGOT, [["iron_ingot", 1]], "bench");
  for (const d of FLAG_DESIGNS) R(flagKey(d.key), 1, [["tuft", FLAG_TUFTS], ...d.dyes.map(c => [`dye_${c}`, 1])], "loom");
}

/**
 * Pure function. The design a generated flag gets: one of `pool` picked by a hash.
 *
 * @param {number} hash - uint32
 * @param {string[]} [pool] - design keys (all designs when left out)
 * @returns {string}
 *
 * @example pickFlag(0, ["us", "trans"]) // "us"
 * @example pickFlag(3, ["us", "trans"]) // "trans"
 */
export const pickFlag = (hash, pool = FLAG_DESIGNS.map(d => d.key)) => pool[(hash >>> 0) % pool.length];

/**
 * Pure function. The designs of a row of generated flags: `first` in order, then different designs picked from the rest by a hash, so no
 * design shows twice in the row (while there are designs left).
 *
 * @param {number} hash - uint32
 * @param {number} count - flags in the row
 * @param {string[]} [first] - designs that lead the row
 * @returns {string[]}
 *
 * @example flagRow(0, 4, ["us", "rainbow"]) // ["us", "rainbow", "trans", "bi"]
 * @example new Set(flagRow(12345, 8, ["us"])).size // 8
 */
export function flagRow(hash, count, first = []) {
  const rest = FLAG_DESIGNS.map(d => d.key).filter(k => !first.includes(k));
  return Array.from({length: count}, (_, i) => first[i] ?? rest[((hash >>> 0) + i - first.length) % rest.length]);
}

/**
 * Command. A flagpole for world generation: `height` blocks from (x, y, z) up, the flag block on top. Writes through `set(x, y, z, id)`
 * (a column builder's world-position writer, which skips cells outside its column).
 *
 * @param {(x: number, y: number, z: number, id: number) => void} set
 * @param {Record<string, number>} ID - block ids by key
 * @param {number} x @param {number} y @param {number} z - the lowest pole cell
 * @param {number} height - cells, the flag block included (at least 1)
 * @param {string} design - a design key
 */
export function drawFlagpole(set, ID, x, y, z, height, design) {
  const top = ID[flagKey(design)];
  if (top === undefined) throw new Error(`flags: no flag design "${design}"`);
  for (let k = 0; k < height - 1; k++) set(x, y + k, z, ID.flagpole);
  set(x, y + height - 1, z, top);
}
