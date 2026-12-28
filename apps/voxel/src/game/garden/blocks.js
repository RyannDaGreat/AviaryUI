/**
 * Garden blocks: wrought iron railings (black and white) that join gates, walls and hedges, clipped hedges and the topiary shapes you cut them into with
 * shears, wooden lattice (plain and with ivy), low path edging, flower beds in four colours, a birdbath, and lamp posts (a pole you stack, a lamp head for
 * the top, and a low garden lamp). blocks.js calls `registerGardenBlocks(def, registerTile, blocks, ID)` once, at its end, so no older block id moves. Every block is
 * `late` and `noItem` for the block-item loops of items.js; their items are made in garden/items.js from the `gardenItem` flag.
 *
 * Connectors (railings, hedges, lattice, edging) are shaped/define.js connectors: which arms they have is read from the neighbours (shapes/runtime.js).
 * A hedge cut with shears becomes the block named by its `trimTo` (hedge, ball, cone, tiers, hedge again; interact.js `trim`).
 */
import {connectBoxes} from "../shapes/connect.js";
import {waterlog, CONNECT_GROUPS} from "../shapes/define.js";
import {BED_COLOURS} from "./palette.js";

/** Map colours of the blocks (minimap, particles). */
const COLOUR = {iron: "#26262e", white: "#e8e8ee", wood: "#a8804c", hedge: "#2e6834", stone: "#c4c2ba", lamp: "#ffd278", brick: "#a4503a"};
/** Cell size and the rim of a bed, in 16ths. */
const CELL = 16, BED_RIM = 2, BED_RIM_HEIGHT = 5, BED_BLOOM_TOP = 7;

/** Pure function. Six copies of a tile layer, one per face. @example faces(3) // [3, 3, 3, 3, 3, 3] */
const faces = layer => Array(6).fill(layer);

/**
 * Command. Registers the garden blocks (appends to the registry).
 *
 * @param {Function} def - blocks.js `def(key, name, tiles, options)`
 * @param {Function} registerTile - blocks.js `registerTile(name, colour)`
 * @param {Array<object>} blocks - the registry
 * @param {Record<string, number>} ID - key to id
 */
export function registerGardenBlocks(def, registerTile, blocks, ID) {
  const own = {late: true, noItem: true, gardenItem: true, cat: "build"};
  const tile = registerTile;
  /** Command. A connector block, made the way shapes/define.js makes its walls and fences. */
  const connector = (key, name, style, tiles, o, desc) => {
    const boxes = connectBoxes(style, [false, true, false, true]).visual;
    return def(key, name, tiles, {...own, shaped: true, shape: "fence", opaque: false, dyn: "connect", connect: {style, ...CONNECT_GROUPS[style]}, boxes, wettable: true, desc, ...o});
  };
  /** Command. Gives a connector its waterlogged twin (placed in water it holds water, as the old fences do). */
  const twin = key => waterlog(def, blocks[ID[key]]);

  /* ---------- railings: cutout bars, taller than a jump ---------- */
  const rail = {alpha: "cutout", hardness: 2, tool: "pick", sound: "metal"};
  connector("iron_fence", "Iron Fence", "iron", "iron_fence_black", {...rail, color: COLOUR.iron}, "Black iron railing. Joins gates, walls and hedges. Too tall to jump.");
  connector("iron_fence_white", "White Iron Fence", "iron", "iron_fence_white", {...rail, color: COLOUR.white}, "White painted iron railing. Joins gates, walls and hedges.");
  twin("iron_fence"); twin("iron_fence_white");

  /* ---------- hedges: one that joins its neighbours, and three shapes you cut with shears ---------- */
  const leaf = {hardness: 0.4, tool: "any", sound: "leaves", color: COLOUR.hedge};
  connector("hedge", "Hedge", "hedge", "hedge_leaf", {...leaf, trimTo: "hedge_ball"}, "A clipped hedge. Joins its neighbours. Shears cut it to a ball.");
  twin("hedge");
  const stone = tile("garden_stone", COLOUR.stone), hedge = tile("hedge_leaf", COLOUR.hedge);
  const planter = [3, 0, 3, 13, 6, 13, faces(stone)];
  const topiary = (key, name, shape, trimTo, desc) => def(key, name, "hedge_leaf", {
    ...own, ...leaf, shape: "box", opaque: false, lightBlock: 0, attached: "floor", trimTo, desc,
    boxes: [planter, ...shape.map(b => [...b, faces(hedge)])],
  });
  topiary("hedge_ball", "Topiary Ball", [[5, 6, 5, 11, 7, 11], [4, 7, 4, 12, 13, 12], [5, 13, 5, 11, 15, 11]], "hedge_cone", "A hedge cut to a ball. Shears make a cone.");
  topiary("hedge_cone", "Topiary Cone", [[4, 6, 4, 12, 8, 12], [5, 8, 5, 11, 11, 11], [6, 11, 6, 10, 14, 10], [7, 14, 7, 9, 16, 9]], "hedge_tiered", "A hedge cut to a cone in a pot. Shears make tiers.");
  topiary("hedge_tiered", "Topiary Tiers", [[7, 6, 7, 9, 9, 9], [3, 9, 3, 13, 11, 13], [5, 11, 5, 11, 12, 11], [4, 12, 4, 12, 14, 12], [6, 14, 6, 10, 16, 10]], "hedge", "A hedge cut to tiers. Shears make a plain hedge.");

  /* ---------- lattice ---------- */
  connector("trellis", "Trellis", "trellis", "trellis_wood", {alpha: "cutout", hardness: 0.6, tool: "axe", sound: "wood", color: COLOUR.wood}, "A wooden lattice panel. Joins hedges, fences and walls.");
  connector("trellis_ivy", "Ivy Trellis", "trellis", "trellis_ivy", {alpha: "cutout", hardness: 0.6, tool: "axe", sound: "wood", color: COLOUR.hedge}, "A lattice grown over with ivy.");
  twin("trellis"); twin("trellis_ivy");

  /* ---------- path edging: a 5/16 step you walk over. It is not `solid` (the collision comes from its connector boxes), so the world checker and creatures walk across it. ---------- */
  const edging = {hardness: 1.2, tool: "pick", sound: "stone", solid: false};
  connector("edging_brick", "Brick Edging", "edging", "red_brick", {...edging, color: COLOUR.brick}, "A low border for a garden path. Step over it.");
  connector("edging_stone", "Stone Edging", "edging", "garden_stone", {...edging, color: COLOUR.stone}, "A low border for a garden path. Step over it.");
  twin("edging_brick"); twin("edging_stone");

  /* ---------- flower beds: a stone rim round a cushion of blooms ---------- */
  const rim = [[0, 0, 0, CELL, BED_RIM_HEIGHT, BED_RIM], [0, 0, CELL - BED_RIM, CELL, BED_RIM_HEIGHT, CELL], [0, 0, BED_RIM, BED_RIM, BED_RIM_HEIGHT, CELL - BED_RIM], [CELL - BED_RIM, 0, BED_RIM, CELL, BED_RIM_HEIGHT, CELL - BED_RIM]];
  for (const [name, [first]] of Object.entries(BED_COLOURS)) {
    const bloom = tile(`bed_${name}`, `rgb(${first.join(",")})`);
    def(`flower_bed_${name}`, `${name[0].toUpperCase() + name.slice(1)} Flower Bed`, `bed_${name}`, {
      ...own, shape: "box", opaque: false, lightBlock: 0, attached: "floor", hardness: 0.6, tool: "any", sound: "grass", color: `rgb(${first.join(",")})`,
      boxes: [...rim.map(b => [...b, faces(stone)]), [BED_RIM, 0, BED_RIM, CELL - BED_RIM, BED_BLOOM_TOP, CELL - BED_RIM, faces(bloom)]], desc: "A stone-edged bed full of flowers.",
    });
  }

  /* ---------- birdbath ---------- */
  const water = tile("birdbath_water", "#4684cc");
  const bowl = [[2, 9, 2, 14, 11, 4], [2, 9, 12, 14, 11, 14], [2, 9, 4, 4, 11, 12], [12, 9, 4, 14, 11, 12], [4, 8, 4, 12, 9, 12]].map(b => [...b, faces(stone)]);
  def("birdbath", "Birdbath", "garden_stone", {
    ...own, shape: "box", opaque: false, lightBlock: 0, attached: "floor", hardness: 1.2, tool: "pick", sound: "stone", color: COLOUR.stone,
    boxes: [[4, 0, 4, 12, 2, 12, faces(stone)], [6, 2, 6, 10, 8, 10, faces(stone)], ...bowl, [4, 9, 4, 12, 10, 12, faces(water)]], desc: "A stone bowl of still water on a stem.",
  });

  /* ---------- lamp posts: stack poles, top with a head, or use the low lamp ---------- */
  const iron = tile("lamp_post_iron", COLOUR.iron), glass = tile("lamp_post_glass", COLOUR.lamp);
  const lamp = {...own, shape: "box", opaque: false, lightBlock: 0, hardness: 1.5, tool: "pick", sound: "metal", color: COLOUR.lamp};
  const head = [[5, 3, 5, 11, 4, 11, faces(iron)], [6, 4, 6, 10, 12, 10, faces(glass)], [5, 12, 5, 11, 13, 11, faces(iron)], [6, 13, 6, 10, 14, 10, faces(iron)], [7, 14, 7, 9, 16, 9, faces(iron)]];
  def("lamp_post", "Lamp Post Pole", "lamp_post_iron", {
    ...lamp, color: COLOUR.iron, boxes: [[7, 0, 7, 9, 16, 9, faces(iron)], [6, 0, 6, 10, 1, 10, faces(iron)]], desc: "An iron pole. Stack it, then top it with a lamp head.",
  });
  def("lamp_post_head", "Lamp Post Head", "lamp_post_iron", {...lamp, light: 14, boxes: [[7, 0, 7, 9, 3, 9, faces(iron)], ...head], desc: "The lantern for the top of a lamp post. Bright light."});
  def("lamp_post_low", "Garden Lamp", "lamp_post_iron", {
    ...lamp, light: 13, attached: "floor", desc: "A short iron lamp for a path or a gate. Bright light.",
    boxes: [[5, 0, 5, 11, 2, 11, faces(iron)], [7, 2, 7, 9, 5, 9, faces(iron)], [5, 5, 5, 11, 6, 11, faces(iron)], [6, 6, 6, 10, 12, 10, faces(glass)], [5, 12, 5, 11, 13, 11, faces(iron)], [7, 13, 7, 9, 15, 9, faces(iron)]],
  });
}
