/**
 * Blocks of the beanstalk and the cloud realm: sprout, shoot, stem, vine, leaf, the cloud block, and the harp. blocks.js calls
 * `registerGiantBlocks(def, registerTile)` once, at its end, so no older block id moves. Every block is `late` and `noItem` for the block-item loops
 * of items.js; their items are made in giants/items.js from the `giantItem` flag.
 *
 * A planted bean grows by sim.js (`ripens`): bean_sprout -> bean_shoot -> bean_stem, and every time a shoot turns into stem, giants/growth.js adds the layer
 * and a new shoot above. Box faces use the order +x -x +y -y +z -z, a box's 7th element is the tile layer of each of its faces (blocks.js).
 */
import {STALK} from "./stalk.js";

/** The harp: a gold base, two pillars, a curved neck, and four strings (boxes in 16ths: x0, y0, z0, x1, y1, z1). */
const HARP_BASE = [2, 0, 6, 14, 2, 10], HARP_POST = [2, 2, 7, 4, 14, 9], HARP_NECK = [2, 12, 7, 14, 15, 9], HARP_POST_2 = [12, 2, 7, 14, 12, 9];
const HARP_STRINGS = [[5, 2, 7, 6, 12, 8], [7, 2, 7, 8, 12, 8], [9, 2, 7, 10, 12, 8], [11, 2, 7, 12, 12, 8]];
/** Colours of the map and the sprites. */
const COLOUR = {stem: "#5c9a3c", vine: "#48963f", leaf: "#40903c", sprout: "#8cc65a", cloud: "#f1f5fa", gold: "#deb03e"};

/**
 * Command. Registers the beanstalk blocks, the cloud block and the harp (appends to the registry).
 *
 * @param {Function} def - blocks.js `def(key, name, tiles, options)`
 * @param {Function} registerTile - blocks.js `registerTile(name, colour)`
 */
export function registerGiantBlocks(def, registerTile) {
  const own = {late: true, noItem: true, giantItem: true};
  const plant = {...own, shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", cat: "plants", attached: "floor"};
  def("bean_sprout", "Bean Sprout", "bean_sprout", {...plant, color: COLOUR.sprout, boxes: [[4, 0, 4, 12, 7, 12]], ripens: "bean_shoot", ripenIn: STALK.sproutSeconds, drop: "magic_bean", desc: "A magic bean has sprouted. Stand back."});
  def("bean_shoot", "Bean Shoot", "bean_shoot", {...plant, color: COLOUR.sprout, boxes: [[4, 0, 4, 12, 13, 12]], ripens: "bean_stem", ripenIn: STALK.stepSeconds, stalk: true, drop: null, desc: "The tip of a growing beanstalk."});
  def("bean_stem", "Beanstalk", {top: "bean_stem_top", bottom: "bean_stem_top", side: "bean_stem_side"}, {...own, hardness: 1.2, tool: "axe", sound: "wood", color: COLOUR.stem, cat: "build", desc: "A thick green stem. Build up with it."});
  def("bean_vine", "Bean Vine", "bean_vine", {...plant, attached: null, climb: true, color: COLOUR.vine, boxes: [[2, 0, 2, 14, 16, 14]], hardness: 0.2, cat: "build", desc: "A strong vine. Climb it."});
  def("bean_leaf", "Bean Leaf", "bean_leaf", {...own, opaque: false, alpha: "cutout", hardness: 0.3, tool: "any", sound: "leaves", color: COLOUR.leaf, cat: "build", lightBlock: 1, cushion: true, desc: "A broad leaf to stand on. Landing on it does not hurt."});
  def("cloud_block", "Cloud Block", "cloud_block", {...own, hardness: 0.4, tool: "any", sound: "cloth", color: COLOUR.cloud, cat: "build", cushion: true, desc: "Solid cloud. Landing on it does not hurt."});
  const gold = registerTile("harp_gold", COLOUR.gold), string = registerTile("harp_string", "#f4ecd6"), faces = n => Array(6).fill(n);
  def("giant_harp", "Cloud Harp", "harp_gold", {
    ...own, shape: "box", opaque: false, lightBlock: 0, hardness: 1, tool: "any", sound: "metal", color: COLOUR.gold, cat: "build", attached: "floor", harp: true,
    boxes: [HARP_BASE, HARP_POST, HARP_NECK, HARP_POST_2].map(b => [...b, faces(gold)]).concat(HARP_STRINGS.map(b => [...b, faces(string)])),
    desc: "A golden harp that plays itself. Right click it.",
  });
}
