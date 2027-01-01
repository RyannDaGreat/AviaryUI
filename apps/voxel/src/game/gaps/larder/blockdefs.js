/**
 * Blocks of the larder: the growth stages of carrots and potatoes, wet soil, and the cake in seven sizes (one per slice left). blocks.js calls
 * `registerLarderBlocks({def, registerTile, blocks, ID})` once, at its end, so no older block id moves. Every block is `late` and `noItem`, so the
 * block-item loops of items.js and nature/items.js make no item for it (an item made there would shift the ids of every later item in old saves);
 * the cake gets its item in larder/items.js.
 *
 * It also wires the crops that already exist: the stages of wheat get `ripens` (so they grow like the new ones), and wheat, short grass and the
 * grasses drop Wheat Seeds. A block with `ripens` names the block it becomes and `ripenIn` the seconds that takes ([least, spread]); sim.js runs it.
 * Box faces use the order +x -x +y -y +z -z (blocks.js), and a box's 7th element is the tile layer of each of its faces.
 */
import {CAKE_SLICES, CROP_STAGE_SECONDS, SOIL_DRY_SECONDS, cakeBox, cakeKey} from "./rules.js";

/** Height in 16ths of a crop's three stages: a sprout, young plants, and the ripe crop. */
const STAGE_HEIGHTS = [5, 9, 12];
/** The crops this group adds: item key (also the block key stem), name, the colour of a ripe plant. */
const CROPS = [{key: "carrot", name: "Carrot", color: "#e0802a"}, {key: "potato", name: "Potato", color: "#7aa050"}];
/** Grass blocks that now drop Wheat Seeds now and then (the grass of the old meadows and of the nature blocks). */
export const SEED_GRASSES = ["tallgrass", "grass_short", "grass_tall", "grass_dry", "grass_lush"];
/** Chance one broken grass block also drops a seed, and the chance a broken ripe wheat plant does (young wheat always returns its seed). */
export const GRASS_SEED_CHANCE = 0.08, WHEAT_SEED_CHANCE = 0.9;
/** Chance a broken cake slice drops anything: none (a cake is worth taking only whole, and a slice dropping a whole cake would make cakes from nothing). */
const SLICE_DROP_CHANCE = 0;

/**
 * Pure function. The block keys of a crop, in growth order.
 *
 * @example stageKeys("carrot") // ["crop_carrot_sprout", "crop_carrot_young", "crop_carrot"]
 */
export const stageKeys = crop => [`crop_${crop}_sprout`, `crop_${crop}_young`, `crop_${crop}`];

/**
 * Command. Registers the larder blocks and wires the crops and grasses that already exist.
 *
 * @param {{def: Function, registerTile: Function, blocks: Array<object>, ID: Record<string, number>}} api - blocks.js internals
 */
export function registerLarderBlocks({def, registerTile, blocks, ID}) {
  const plant = {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", cat: "plants", replaceable: true, attached: "floor", late: true, noItem: true};
  for (const crop of CROPS) {
    const keys = stageKeys(crop.key);
    keys.forEach((key, i) => def(key, `${crop.name} Plant`, `${crop.key}_${["sprout", "young", "ripe"][i]}`, {
      ...plant, color: crop.color, boxes: [[2, 0, 2, 14, STAGE_HEIGHTS[i], 14]],
      drop: crop.key, ...(i === 2 ? {dropMin: 1, dropMax: 3} : {ripens: keys[i + 1], ripenIn: CROP_STAGE_SECONDS}),
      desc: i === 2 ? `Ripe ${crop.name.toLowerCase()}s. Break it to harvest.` : `Young ${crop.name.toLowerCase()} plant. It is not ripe.`,
    }));
  }
  def("tilled_wet", "Wet Soil", {top: "tilled_wet_top", bottom: "dirt", side: "dirt"}, {
    hardness: 0.5, tool: "spade", sound: "dirt", color: "#3a2c1f", drop: "dirt", ripens: "tilled", ripenIn: SOIL_DRY_SECONDS, late: true, noItem: true,
    desc: "Watered crop soil. Crops on it grow twice as fast. It dries out.",
  });
  for (let left = CAKE_SLICES; left >= 1; left--) {
    const box = cakeBox(left), whole = left === CAKE_SLICES;
    def(cakeKey(left), "Cake", {top: "cake_top", bottom: "cake_bottom", side: "cake_side"}, {
      shape: "box", opaque: false, lightBlock: 0, boxes: [[...box.slice(0, 6), box[6].map(n => registerTile(n, "#e9d2a6"))]],
      hardness: 0.5, tool: "any", sound: "cloth", color: "#e9d2a6", cat: "build", attached: "floor", late: true, noItem: true,
      item: "cake", slices: left, ...(whole ? {} : {dropChance: SLICE_DROP_CHANCE}), desc: "A sponge cake. Right click to eat a slice.",
    });
  }
  // the crops that already exist grow too, and give their seeds back
  const wheat = ["crop_wheat_sprout", "crop_wheat_young", "crop_wheat"];
  wheat.slice(0, 2).forEach((key, i) => Object.assign(at(blocks, ID, key), {ripens: wheat[i + 1], ripenIn: CROP_STAGE_SECONDS, bonusDrop: ["wheat_seeds", 1]}));
  at(blocks, ID, "crop_wheat").bonusDrop = ["wheat_seeds", WHEAT_SEED_CHANCE];
  for (const key of SEED_GRASSES) at(blocks, ID, key).bonusDrop = ["wheat_seeds", GRASS_SEED_CHANCE];
}

/**
 * Query. The definition of a block by key; throws when it does not exist (a renamed block must not skip its wiring silently).
 *
 * @example at([{key: "a"}], {a: 0}, "a") // {key: "a"}
 */
function at(blocks, ID, key) {
  if (ID[key] === undefined) throw new Error(`larder/blockdefs.js: block ${key} does not exist`);
  return blocks[ID[key]];
}
