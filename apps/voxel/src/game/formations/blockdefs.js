/**
 * Registers the formation piece blocks: stone stalactites (hanging) and stalagmites (rising), ice icicles (hanging) and ice mounds (rising).
 * Every kind has one block per piece of the ladder in shapes.js (`stalac_12_8` is a hanging stone piece 12/16 wide at the ceiling end and 8/16 at the tip),
 * so a formation of any length is a stack of them (gen.js builds the stacks). They are appended after every older block so no id moves.
 *
 * Stone pieces are solid with a collision box a little narrower than the piece. Ice pieces are translucent: icicles are not solid (they hang over
 * your head), mounds are solid. Pieces are `noItem`: the player's item is the older `stalactite`, `stalagmite` and `icicle` item (breaking a piece gives that item).
 */
import {pieceList, pieceKey} from "./shapes.js";

/** Collision boxes are this many 16ths narrower than the piece's mean width, so a walker slips past a thin tip. */
const COLLIDE_INSET = 2;
/** Pieces ending in this width (16ths) or less use the tip tile (darker limestone with a wet drop, whiter ice with a drop). */
const TIP_WIDTH = 4;
/** Narrowest box (16ths) a piece is aimed or collided with. */
const MIN_BOX = 2;
/** Shine of ice in the layer info texel (see shaders/layers.js): ice refracts and glints. Stone pieces have none: plain rock neither sparkles nor glows (only crystals, glowcaps and the like do). */
export const ICE_SHINE = 0.75;

/** The four kinds: key prefix, display name, shape, material flags. */
const KINDS = [
  {kind: "stalac", name: "Stalactite", shape: "taper_down", tile: "stalactite", attached: "ceiling", item: "stalactite", stone: true},
  {kind: "stalag", name: "Stalagmite", shape: "taper_up", tile: "stalactite", attached: "floor", item: "stalagmite", stone: true},
  {kind: "icicle", name: "Icicle", shape: "taper_down", tile: "icicle", attached: "ceiling", item: "icicle", stone: false},
  {kind: "icemound", name: "Ice Spike", shape: "taper_up", tile: "icicle", attached: "floor", item: "icicle", stone: false},
];

/**
 * Pure function. A centred box of the given width in 16ths, full height.
 *
 * @example centredBox(8) // [4, 0, 4, 12, 16, 12]
 * @example centredBox(16) // [0, 0, 0, 16, 16, 16]
 * @example centredBox(0) // [7, 0, 7, 9, 16, 9] (never thinner than MIN_BOX)
 */
export function centredBox(width) {
  const c = (16 - Math.max(MIN_BOX, width)) / 2;
  return [c, 0, c, 16 - c, 16, 16 - c];
}

/**
 * Command. Registers every formation piece block.
 *
 * @param {Function} def - blocks.js `def`
 */
export function registerFormationBlocks(def) {
  for (const k of KINDS) for (const [root, tip] of pieceList()) {
    const o = {
      shape: k.shape, taper: [root, tip], tipTile: tip <= TIP_WIDTH, boxes: [centredBox(Math.max(root, tip))], opaque: false, formation: k.stone ? "stone" : "ice", chain: k.kind, attached: k.attached,
      hardness: k.stone ? 1 : 0.2, tool: k.stone ? "pick" : "any", sound: k.stone ? "stone" : "glass", color: k.stone ? "#b2aca0" : "#bfe4f2", cat: k.stone ? "stone" : "nature",
      item: k.item, noItem: true, drop: k.stone ? k.item : null, lightBlock: 0,
    };
    if (k.stone) { o.solid = true; o.collide = [centredBox((root + tip) / 2 - COLLIDE_INSET)]; }
    else { o.alpha = "blend"; o.shiny = ICE_SHINE; o.solid = k.kind === "icemound"; if (o.solid) o.collide = [centredBox((root + tip) / 2 - COLLIDE_INSET)]; }
    def(pieceKey(k.kind, root, tip), k.name, tip <= TIP_WIDTH ? `${k.tile}_tip` : k.tile, o);
  }
}
