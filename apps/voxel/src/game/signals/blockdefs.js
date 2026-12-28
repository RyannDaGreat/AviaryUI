/**
 * The blocks, items and recipes of the signal system. blocks.js calls `registerSignalBlocks(def, ID)` once at its end (so no older block id
 * moves), items.js calls `registerSignalRecipes(R)`.
 *
 *   part blocks      one per signal part kind (parts.js). Drawn by the part views from `pieces.js`, except the lamp block (`meshed`: the chunk mesher draws it)
 *   piston heads     six blocks, one per direction: the arm a piston puts into the cell in front of it. No item.
 *   scaffold         a climbable frame, no collision
 *   concrete         nine colours of powder (falls, hardens in water, see runtime.js) and the hardened block
 *   decor            signs (wall, standing, hanging), banners (wall, standing), item frame, flower pot. Their text, patterns and contents are data of the
 *                    Signals runtime (decor.js); `decor` on the block says which kind it is and where the text plane sits
 *
 * Facing of the decor blocks: index 0 n, 1 e, 2 s, 3 w = the way the front looks (out of the wall, toward the player who placed it).
 */
import {PARTS} from "../light/parts.js";
import {turnBox} from "../shapes/boxes.js";
import {CONCRETE_COLORS, POWDER_BATCH} from "./constants.js";
import "./parts.js"; // registers the part kinds (side effect)

/** Facing names and steps of the four compass directions (n, e, s, w; clockwise), the same as blocks.js. */
const NAMES = ["n", "e", "s", "w"], STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** Light-engine facings of the six directions in the order the piston heads are made: north, east, south, west, up, down. */
const HEAD_FACINGS = [[0, "n"], [2, "e"], [4, "s"], [6, "w"], [8, "u"], [9, "d"]];
/** A full cell, in 16ths. */
const CELL = 16;

/** Short plain line for the tooltip of every block (12 words at most, see descriptions.js). */
const DESC = {
  sig_lever: "Flip it to send a beam. Stays on until flipped back.",
  sig_button_stone: "Press it for a short beam, one second.",
  sig_button_wood: "Press it for a longer beam, one and a half seconds.",
  sig_plate_wood: "Sends a beam while anything stands on it, items too.",
  sig_plate_stone: "Sends a beam while a creature or you stand on it.",
  sig_plate_weighted: "Beam gets stronger with more weight on it.",
  sig_daylight: "Sends a beam as strong as the daylight. Use to flip.",
  sig_tripwire: "A red line runs from its back. Crossing it sends a beam.",
  sig_rail_eye: "Sends a beam while a cart is on the rail behind.",
  sig_observer: "Sends a short beam when the block behind it changes.",
  sig_reader: "Reads how full a chest is and sends that as a beam.",
  sig_relay: "Repeats a beam after a delay. Use to set the delay.",
  sig_inverter: "Sends a beam only while no beam reaches it.",
  sig_conduit: "Carries a beam through walls and out of its front.",
  sig_lamp: "A lamp block. Shines while a beam reaches it.",
  sig_piston: "Pushes the line of blocks in front of it when lit.",
  sig_piston_sticky: "Pushes a line of blocks out and pulls one back.",
  sig_servo: "Opens the door, trapdoor or gate it points at when lit.",
  sig_note: "Plays a note when a beam arrives. Use to change the pitch.",
  sig_dropper: "Drops one stored item for every beam that arrives.",
  sig_dispenser: "Places a stored block, or drops other items, when lit.",
  sig_hopper: "Moves items from the chest above to the one it faces.",
  sig_sorter: "Passes the item you set ahead, others to the side.",
  scaffold: "Climbable frame. Place it on its side to build upward fast.",
  sign: "Holds any amount of text. Use it to write.",
  hanging_sign: "A sign that hangs from a ceiling. Use it to write.",
  banner: "A cloth banner. Use dyes on it to paint stripes.",
  item_frame: "Holds one item on a wall. Use to put it in.",
  flower_pot: "Holds one small plant. Use a plant on it.",
};

/** Pure function. A box made for facing east, turned to a light-engine facing (0 n, 2 e, 4 s, 6 w, 8 up, 9 down). @example orientBox([12, 0, 0, 16, 16, 16], 8) // [0, 12, 0, 16, 16, 16] */
export function orientBox([x0, y0, z0, x1, y1, z1], facing) {
  if (facing === 8) return [y0, x0, z0, y1, x1, z1];
  if (facing === 9) return [y0, CELL - x1, z0, y1, CELL - x0, z1];
  return turnBox([x0, y0, z0, x1, y1, z1], (facing / 2 - 1 + 4) % 4);
}

/** Boxes of the piston arm, made facing east: the head plate at the far side of the cell and a rod back to the piston. */
const HEAD_BOXES = [[12, 0, 0, 16, 16, 16], [0, 6, 6, 12, 10, 10]];

/**
 * The decor families. `boxes` are made for a front that looks south (+z) and are turned per facing; `planes` say where the text, cloth or item
 * picture sits: `out` blocks from the cell middle along the front, `up` from the middle, `w` and `h` size in blocks, `back` the `out` of a second plane on the far side (it faces the other way). `attached` is the support the block needs (see sim.js).
 */
const DECOR = {
  sign_wall: {name: "Sign", item: "sign", attached: "wall", type: "sign", boxes: [[1, 5, 0, 15, 13, 2]], planes: [{out: -0.375, up: 0.0625, w: 0.84, h: 0.4}]},
  sign_post: {name: "Sign", item: "sign", attached: "floor", type: "sign", boxes: [[1, 8, 7, 15, 16, 9], [7, 0, 7, 9, 8, 9]], planes: [{out: 0.0625, up: 0.25, w: 0.84, h: 0.4, back: -0.0625}]},
  sign_hang: {name: "Hanging Sign", item: "hanging_sign", attached: "ceiling", type: "sign", boxes: [[1, 3, 7, 15, 11, 9], [2, 11, 7, 3, 16, 9], [13, 11, 7, 14, 16, 9]], planes: [{out: 0.0625, up: -0.0625, w: 0.84, h: 0.4, back: -0.0625}]},
  banner_wall: {name: "Banner", item: "banner", attached: "wall", type: "banner", boxes: [[1, 14, 0, 15, 16, 2], [3, 0, 0, 13, 14, 1]], planes: [{out: -0.4375, up: -0.06, w: 0.62, h: 0.86}]},
  banner_post: {name: "Banner", item: "banner", attached: "floor", type: "banner", boxes: [[7, 0, 7, 9, 14, 9], [2, 14, 7, 14, 16, 9], [3, 1, 9, 13, 14, 10]], planes: [{out: 0.125, up: -0.04, w: 0.62, h: 0.8, back: true}]},
  item_frame: {name: "Item Frame", item: "item_frame", attached: "wall", type: "frame", boxes: [[3, 3, 0, 13, 4, 1], [3, 12, 0, 13, 13, 1], [3, 4, 0, 4, 12, 1], [12, 4, 0, 13, 12, 1], [4, 4, 0, 12, 12, 0.5]], planes: [{out: -0.4375, up: 0, w: 0.5, h: 0.5}]},
};
/** Every family is made for a front that looks south (index 2): wall ones hang on the north wall, standing and hanging ones are symmetric. */
const CANONICAL = 2;
const POT_BOX = [[5, 0, 5, 11, 6, 11]];
const SIGN_BASE = {shape: "box", solid: false, opaque: false, hardness: 0.5, tool: "axe", sound: "wood", cat: "signal", color: "#b08850", late: true};

/**
 * Command. Registers every signal block (appends to the registry). Called from blocks.js after everything else.
 *
 * @param {Function} def - blocks.js `def`
 * @param {Record<string, number>} ID - block ids by key (read when a block is placed, so later blocks are found too)
 */
export function registerSignalBlocks(def, ID) {
  for (const spec of PARTS.values()) {
    if (!spec.own) continue;
    const lamp = spec.kind === "lamp_block";
    def(spec.block, spec.name, {top: `${spec.block}_top`, bottom: `${spec.block}_top`, side: `${spec.block}_side`}, {
      shape: "box", boxes: [spec.box], opaque: lamp, lightBlock: lamp ? 15 : 0, hardness: 0.8, tool: "any", sound: lamp ? "glass" : "metal", color: spec.color, cat: "signal",
      part: spec.kind, meshed: lamp, late: true, desc: DESC[spec.block],
    });
  }
  def("sig_lamp_on", "Signal Lamp", {top: "sig_lamp_on_top", bottom: "sig_lamp_on_top", side: "sig_lamp_on_side"}, {
    shape: "box", boxes: [[0, 0, 0, CELL, CELL, CELL]], opaque: true, lightBlock: 15, hardness: 0.8, tool: "any", sound: "glass", color: "#ffe39a", cat: "signal",
    part: "lamp_block", meshed: true, light: 15, drop: "sig_lamp", noItem: true,
  });
  for (const [facing, name] of HEAD_FACINGS) {
    def(`sig_piston_head_${name}`, "Piston Arm", {top: "sig_piston_top", bottom: "sig_piston_top", side: "sig_piston_side"}, {
      shape: "box", boxes: HEAD_BOXES.map(b => orientBox(b, facing)), opaque: false, hardness: 0.5, tool: "any", sound: "wood", color: "#c4a874", cat: "signal", pistonHead: facing, drop: null, noItem: true,
    });
  }
  def("scaffold", "Scaffolding", {top: "scaffold_top", bottom: "scaffold_top", side: "scaffold_side"}, {
    shape: "box", boxes: [[0, 0, 0, CELL, CELL, CELL]], solid: false, opaque: false, alpha: "cutout", lightBlock: 0, hardness: 0.15, tool: "any", sound: "wood", color: "#b08850", cat: "build",
    climb: true, scaffold: true, late: true, desc: DESC.scaffold,
  });
  for (const [key, name, color] of CONCRETE_COLORS) {
    def(`concrete_powder_${key}`, `${name} Concrete Powder`, `concrete_powder_${key}`, {hardness: 0.5, tool: "spade", sound: "sand", color, cat: "color", fall: true, powder: key, late: true, desc: "Falls like sand. Turns to concrete when it touches water."});
    def(`concrete_${key}`, `${name} Concrete`, `concrete_${key}`, {hardness: 1.8, sound: "stone", color, cat: "color", late: true, desc: "Hard, smooth building block. Made from powder and water."});
  }
  registerDecor(def, ID);
  def("flower_pot", "Flower Pot", {top: "flower_pot_top", bottom: "flower_pot_side", side: "flower_pot_side"}, {
    shape: "box", boxes: POT_BOX, opaque: false, hardness: 0.4, tool: "any", sound: "stone", color: "#b8664a", cat: "signal", decor: {type: "pot"}, late: true, desc: DESC.flower_pot,
  });
}

/**
 * Command. Registers the decor blocks of each family and facing (see DECOR). Each variant carries `decor` (family, planes turned to its facing),
 * `placeVia` (which variant a click places) and `facing`.
 */
function registerDecor(def, ID) {
  const place = {
    sign: (hit, facing) => (hit.ny === 1 ? ID[`sign_post_${NAMES[(facing + 2) % 4]}`] : hit.ny === 0 ? ID[`sign_wall_${NAMES[STEP.findIndex(([dx, dz]) => dx === hit.nx && dz === hit.nz)]}`] : null),
    hanging_sign: (hit, facing) => (hit.ny === -1 ? ID[`sign_hang_${NAMES[(facing + 2) % 4]}`] : null),
    banner: (hit, facing) => (hit.ny === 1 ? ID[`banner_post_${NAMES[(facing + 2) % 4]}`] : hit.ny === 0 ? ID[`banner_wall_${NAMES[STEP.findIndex(([dx, dz]) => dx === hit.nx && dz === hit.nz)]}`] : null),
    item_frame: hit => (hit.ny === 0 ? ID[`item_frame_${NAMES[STEP.findIndex(([dx, dz]) => dx === hit.nx && dz === hit.nz)]}`] : null),
  };
  for (const [family, spec] of Object.entries(DECOR)) {
    for (let f = 0; f < 4; f++) {
      const turns = (f - CANONICAL + 4) % 4; // clockwise quarter turns from a south front to facing f
      const boxes = spec.boxes.map(b => turnBox(b, turns));
      def(`${family}_${NAMES[f]}`, spec.name, {top: "oak_planks", bottom: "oak_planks", side: "oak_planks"}, {
        ...SIGN_BASE, boxes, attached: spec.attached, facing: f, item: spec.item, decor: {type: spec.type, family, planes: spec.planes, facing: f},
        placeVia: place[spec.item], desc: DESC[spec.item],
      });
    }
  }
}

/**
 * Command. The recipes of the signal blocks. Called from items.js after the other recipes.
 *
 * @param {Function} R - items.js recipe function (out, count, [[ingredient, n]], station)
 */
export function registerSignalRecipes(R) {
  R("sig_lever", 1, [["stick", 1], ["#plank", 1], ["iron_ingot", 1]], "bench");
  R("sig_button_stone", 1, [["stone", 1], ["iron_ingot", 1]], "bench");
  R("sig_button_wood", 1, [["#plank", 1], ["iron_ingot", 1]], "bench");
  R("sig_plate_wood", 1, [["#plank", 2], ["iron_ingot", 1]], "bench");
  R("sig_plate_stone", 1, [["stone", 2], ["iron_ingot", 1]], "bench");
  R("sig_plate_weighted", 1, [["iron_ingot", 2], ["copper_ingot", 1]], "bench");
  R("sig_daylight", 1, [["glass", 3], ["sunstone", 1], ["#plank", 3]], "bench");
  R("sig_tripwire", 1, [["lens", 1], ["rope", 1], ["iron_ingot", 1]], "bench");
  R("sig_rail_eye", 1, [["lens", 1], ["iron_ingot", 2], ["stone", 1]], "bench");
  R("sig_observer", 1, [["stone", 3], ["lens", 1], ["copper_ingot", 1]], "bench");
  R("sig_reader", 1, [["stone", 2], ["lens", 1], ["copper_ingot", 2]], "bench");
  R("sig_relay", 1, [["stone", 2], ["copper_ingot", 1], ["sunstone", 1]], "bench");
  R("sig_inverter", 1, [["stone", 1], ["copper_ingot", 1], ["glow_dust", 1]], "bench");
  R("sig_conduit", 4, [["glass", 2], ["iron_ingot", 1], ["copper_ingot", 1]], "bench");
  R("sig_lamp", 1, [["glass", 2], ["glow_dust", 2], ["copper_ingot", 1]], "bench");
  R("sig_piston", 1, [["#plank", 3], ["stone", 4], ["iron_ingot", 1], ["copper_ingot", 1]], "bench");
  R("sig_piston_sticky", 1, [["sig_piston", 1], ["jelly", 1]], "bench");
  R("sig_servo", 1, [["#plank", 2], ["iron_ingot", 1], ["copper_ingot", 1]], "bench");
  R("sig_note", 1, [["#plank", 4], ["copper_ingot", 1]], "bench");
  R("sig_dropper", 1, [["stone", 4], ["iron_ingot", 1], ["copper_ingot", 1]], "bench");
  R("sig_dispenser", 1, [["sig_dropper", 1], ["stick", 2]], "bench");
  R("sig_hopper", 1, [["iron_ingot", 3], ["#plank", 2]], "bench");
  R("sig_sorter", 1, [["sig_hopper", 1], ["copper_ingot", 1], ["lens", 1]], "bench");
  R("scaffold", 6, [["stick", 6], ["rope", 1]], "bench");
  R("sign", 3, [["#plank", 6], ["stick", 1]], "bench");
  R("hanging_sign", 2, [["#plank", 4], ["rope", 2]], "bench");
  R("banner", 1, [["tuft", 6], ["stick", 1]], "bench");
  R("item_frame", 1, [["stick", 6], ["hide", 1]], "bench");
  R("flower_pot", 1, [["clay", 3]], "bench");
  for (const [key] of CONCRETE_COLORS) R(`concrete_powder_${key}`, POWDER_BATCH, [["sand", 4], ["pebble", 4], [`dye_${key}`, 1]], "bench");
}
