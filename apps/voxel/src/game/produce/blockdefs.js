/**
 * Produce blocks: the watermelon (an oblong with striped rind, laid along x or z), the pumpkin (ribbed, stem on top), two growth stages of wheat
 * and the hay bale's other two orientations. The old hay bale, wheat, cabbage, sunflower and tilled soil keep their ids and get new tiles
 * (blocks.js). Registered once from blocks.js, appended last so no older block id moves; every block here is `late`, so items come after the older ones.
 * Box faces use the order +x -x +y -y +z -z (blocks.js), and a box's 7th element is the tile name of each of its faces.
 */


/**
 * Pure function. Watermelon boxes (16ths) as [x0, y0, z0, x1, y1, z1, six tile names], lying along `axis`. Stripes follow the long axis:
 * `melon_rind` has bands by row (they run along x on the top and the z faces), `melon_rind_v` bands by column.
 *
 * @param {"x"|"z"} axis
 * @returns {Array<Array>}
 *
 * @example watermelonBoxes("x")[0].slice(0, 6) // [1, 0, 3, 15, 10, 13]
 * @example watermelonBoxes("z")[0].slice(0, 6) // [3, 0, 1, 13, 10, 15]
 */
export function watermelonBoxes(axis) {
  const rind = axis === "x" ? "melon_rind" : "melon_rind_v", sideRind = "melon_rind", POLE = "melon_pole";
  const x = axis === "x";
  const tilesOf = (poleEnds) => (x
    ? [poleEnds ? POLE : sideRind, poleEnds ? POLE : sideRind, rind, rind, sideRind, sideRind]
    : [sideRind, sideRind, rind, rind, poleEnds ? POLE : sideRind, poleEnds ? POLE : sideRind]);
  const body = x ? [1, 0, 3, 15, 10, 13] : [3, 0, 1, 13, 10, 15];
  const capA = x ? [0, 1, 4, 1, 9, 12] : [4, 1, 0, 12, 9, 1], capB = x ? [15, 1, 4, 16, 9, 12] : [4, 1, 15, 12, 9, 16];
  return [[...body, tilesOf(false)], [...capA, tilesOf(true)], [...capB, tilesOf(true)]];
}

/**
 * Pure function. Pumpkin boxes (16ths): a wide ribbed body in three stepped courses and a short stem on top.
 *
 * @example pumpkinBoxes().length // 4
 * @example pumpkinBoxes()[0].slice(0, 6) // [1, 0, 1, 15, 8, 15]
 */
export function pumpkinBoxes() {
  const side = "pumpkin_side", top = "pumpkin_top", body = [side, side, top, side, side, side], stem = Array(6).fill("pumpkin_stem");
  return [[1, 0, 1, 15, 8, 15, body], [2, 8, 2, 14, 10, 14, body], [4, 10, 4, 12, 11, 12, body], [7, 11, 7, 9, 14, 9, stem]];
}

/**
 * Command. Registers the produce blocks (appends to the registry).
 *
 * @param {{def: Function, registerTile: Function, faceTileNames: Function}} api - blocks.js helpers
 */
export function registerProduceBlocks({def, registerTile}) {
  const layers = (names, color) => names.map(n => registerTile(n, color));
  const withLayers = (boxes, color) => boxes.map(b => [...b.slice(0, 6), layers(b[6], color)]);
  const base = {shape: "box", opaque: false, lightBlock: 0, hardness: 0.8, tool: "axe", sound: "wood", cat: "plants", late: true};
  const melon = {...base, color: "#4f9a3c", desc: "A big striped melon. Place it against a side to turn it."};
  def("watermelon", "Watermelon", {top: "melon_rind", side: "melon_rind"}, {...melon, place: "axis", boxes: withLayers(watermelonBoxes("x"), melon.color)});
  def("watermelon_x", "Watermelon", {top: "melon_rind", side: "melon_rind"}, {...melon, item: "watermelon", boxes: withLayers(watermelonBoxes("x"), melon.color)});
  def("watermelon_z", "Watermelon", {top: "melon_rind_v", side: "melon_rind"}, {...melon, item: "watermelon", boxes: withLayers(watermelonBoxes("z"), melon.color)});
  const pumpkin = {...base, color: "#e07c26", desc: "A ribbed orange pumpkin with a stem."};
  def("pumpkin", "Pumpkin", {top: "pumpkin_top", side: "pumpkin_side"}, {...pumpkin, boxes: withLayers(pumpkinBoxes(), pumpkin.color)});
  const young = {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", cat: "plants", replaceable: true, attached: "floor", boxes: [[2, 0, 2, 14, 14, 14]], drop: "fiber", late: true};
  def("crop_wheat_sprout", "Wheat Sprout", "wheat_sprout", {...young, color: "#60a040", boxes: [[2, 0, 2, 14, 5, 14]], desc: "New wheat. It is not ripe."});
  def("crop_wheat_young", "Young Wheat", "wheat_young", {...young, color: "#60a040", boxes: [[2, 0, 2, 14, 10, 14]], desc: "Green wheat. It is not ripe."});
  const hay = {hardness: 0.5, tool: "axe", sound: "grass", color: "#c9a85a", cat: "build", late: true, item: "hay_bale", desc: "Bale of straw. Place it against a side to turn it."};
  def("hay_bale_x", "Hay Bale", {top: "hay_side", bottom: "hay_side", side: "hay_side", "+x": "hay_end", "-x": "hay_end"}, hay);
  def("hay_bale_z", "Hay Bale", {top: "hay_side_v", bottom: "hay_side_v", side: "hay_side", "+z": "hay_end", "-z": "hay_end"}, hay);
}
