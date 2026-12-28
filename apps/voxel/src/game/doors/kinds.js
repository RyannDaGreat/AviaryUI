/**
 * Every door-like kind: swinging doors, double doors, trapdoors, gates, sliding doors, a secret stone door, roll-up doors, a portcullis,
 * automatic glass doors and a revolving door. Each is a spec for `defineMultiblock` (multiblock/define.js, documented in changes2.md).
 * The builders below only fill in boxes and motion; the pictures are in paint.js and tiles.js.
 *
 * Canonical frame (facing north): x right, y up, z back, the front at z = 0; 16ths over the whole footprint. A leaf sits at the front edge of
 * its cell and swings about its hinge corner into the cell behind it, so an open leaf stays inside the footprint.
 */
import {DESIGNS, leafFaces} from "./tiles.js";

/** Thickness of a swinging leaf in 16ths. */
const LEAF = 3;
/** Half the thickness: the hinge pin sits in the middle of the leaf's edge. */
const HINGE = LEAF / 2;
/** Quarter turn in degrees. */
const QUARTER = 90;
/** Cell size in 16ths. */
const CELL = 16;
/** Seconds a slow construct takes (vault, stone door, garage, portcullis). */
const SLOW = { vault: 1.1, stone: 0.9, garage: 1.2, shutter: 0.8, gate: 1.4, auto: 0.5, trap: 0.2 };
/** Wood display names (the woods of tiles.js `WOOD`). */
const WOOD_NAME = {oak: "Oak", pine: "Pine", cloud: "Cloud", bog: "Bog"};

/** Pure function. Face spec of a leaf for a design. @example leafSpec("jail").faces[0] // "door_jail_0" */
const leafSpec = key => { const {faces, sides} = leafFaces(key); return {faces, sides}; };

/**
 * Pure function. One hinged leaf as an element of a spec.
 *
 * @param {object} o - x0, x1 (16ths across), y1 (height in 16ths), design key, hinge "left" | "right", z0 (depth of the front face), angle (degrees)
 * @returns {object} element for defineMultiblock
 *
 * @example leaf({x0: 0, x1: 16, y1: 32, design: "boards_oak", hinge: "left"}).motion.angle // 90
 */
function leaf({x0, x1, y1, design, hinge, z0 = 0, angle = QUARTER}) {
  const left = hinge === "left";
  return {
    boxes: [{b: [x0, 0, z0, x1, y1, z0 + LEAF], faces: leafSpec(design)}],
    motion: {type: "swing", pivot: [left ? x0 + HINGE : x1 - HINGE, z0 + HINGE], angle: left ? angle : -angle},
    handle: left ? 1 : -1,
  };
}

/** Pure function. The spec fields every door shares (name, text, material, colour). */
function common({key, name, desc, design, sound = "wood", hardness = 1, tool = "axe", alpha = null, sfx = "wood", duration}) {
  return {key, name, desc, sound, hardness, tool, alpha, sfx, duration, cat: "build", color: DESIGNS[design].edge};
}

/** Pure function. A one cell wide door (hinge on either side by where it is placed; two side by side open together). */
function single({rows = 2, design, ...rest}) {
  return {...common({...rest, design}), size: [1, rows, 1], mirror: true, pair: true, elements: [leaf({x0: 0, x1: CELL, y1: rows * CELL, design, hinge: "left"})]};
}

/** Pure function. Two leaves in one construct (hinged at the outer edges, meeting in the middle). */
function double({rows = 2, design, ...rest}) {
  return {
    ...common({...rest, design}), size: [2, rows, 1],
    elements: [leaf({x0: 0, x1: CELL, y1: rows * CELL, design, hinge: "left"}), leaf({x0: CELL, x1: 2 * CELL, y1: rows * CELL, design, hinge: "right"})],
  };
}

/** Pure function. A trapdoor: a flat leaf at the bottom of its cell that flips up about its back edge. */
function trapdoor({design, ...rest}) {
  const {sides} = leafFaces(design), face = `door_${design}_0`;
  return {
    ...common({...rest, design, duration: SLOW.trap}), size: [1, 1, 1],
    elements: [{boxes: [{b: [0, 0, 0, CELL, LEAF, CELL], faces: {top: face, bottom: face, sides, faces: sides}}], motion: {type: "flip", axis: "x", pivot: [HINGE, CELL - HINGE], angle: -QUARTER}}],
  };
}

const kinds = [];
const add = spec => { kinds.push(spec); };

/* ---------------------------------------------------------------- swinging doors, one cell wide */
for (const [w, name] of Object.entries(WOOD_NAME)) {
  add(single({key: w === "oak" ? "door_oak" : `door_${w}`, name: `${name} Door`, design: `boards_${w}`, desc: `Plank door. Two side by side open together.`}));
  add(single({key: `door_panel_${w}`, name: `${name} Panel Door`, design: `panel_${w}`, desc: `Panelled door. Two side by side open together.`}));
}
add(single({key: "door_iron", name: "Iron Door", design: "iron", sound: "metal", hardness: 3, tool: "pick", sfx: "iron", desc: "A riveted iron door. It swings slowly and clanks shut."}));
add(single({key: "door_vault", name: "Vault Door", design: "vault", sound: "metal", hardness: 5, tool: "pick", sfx: "iron", duration: SLOW.vault, desc: "A thick steel door that swings slowly."}));
add(single({key: "door_jail", name: "Jail Door", design: "jail", sound: "metal", hardness: 3, tool: "pick", alpha: "cutout", sfx: "iron", desc: "Iron bars you can see and shoot through."}));
add(single({key: "door_glass", name: "Glass Door", design: "glass_alu", sound: "glass", hardness: 0.5, tool: "any", alpha: "blend", sfx: "glass", desc: "A glass door in a metal frame."}));
add(single({key: "door_glass_wood", name: "Glazed Door", design: "glass_oak", sound: "glass", hardness: 0.6, tool: "any", alpha: "blend", sfx: "wood", desc: "A wooden door with a big pane of glass."}));

/* ---------------------------------------------------------------- double doors */
add(double({key: "door_barn", name: "Barn Door", design: "barn", desc: "Two red leaves with white braces. Swing both open at once."}));
add(double({key: "door_castle", name: "Castle Door", rows: 3, design: "castle_oak", sound: "wood", hardness: 2, sfx: "heavy", duration: 0.6, desc: "Three high, oak boards with iron bands. Two leaves."}));
add(double({key: "door_brass", name: "Brass Door", design: "brass", sound: "metal", hardness: 2.5, tool: "pick", sfx: "iron", duration: 0.45, desc: "Two ornate brass leaves for a grand entrance."}));
add(double({key: "door_jail_double", name: "Jail Gate", design: "jail", sound: "metal", hardness: 3, tool: "pick", alpha: "cutout", sfx: "iron", desc: "Two barred leaves, two cells wide."}));

/* ---------------------------------------------------------------- gates */
for (const [w, name] of Object.entries(WOOD_NAME)) {
  add(single({key: `gate_${w}`, name: `${name} Gate`, design: `gate_${w}`, alpha: "cutout", duration: SLOW.trap + 0.1, desc: `Tall fence gate. Two side by side open together.`}));
  add(double({key: `gate_${w}_double`, name: `${name} Double Gate`, design: `gate_${w}`, alpha: "cutout", desc: `A wide ${name.toLowerCase()} gate in two leaves.`}));
}
add(single({key: "gate_iron", name: "Iron Gate", design: "gate_iron", sound: "metal", hardness: 3, tool: "pick", alpha: "cutout", sfx: "iron", desc: "A tall iron gate with spear tips."}));
add(double({key: "gate_iron_double", name: "Iron Double Gate", design: "gate_iron", sound: "metal", hardness: 3, tool: "pick", alpha: "cutout", sfx: "iron", desc: "A wide iron gate in two leaves."}));

/* ---------------------------------------------------------------- trapdoors */
for (const [w, name] of Object.entries(WOOD_NAME)) add(trapdoor({key: `trapdoor_${w}`, name: `${name} Trapdoor`, design: `trap_${w}`, desc: "Flips up against the wall behind it."}));
add(trapdoor({key: "trapdoor_iron", name: "Iron Trapdoor", design: "trap_iron", sound: "metal", hardness: 3, tool: "pick", sfx: "iron", desc: "A flat iron hatch that flips up."}));

/* ---------------------------------------------------------------- sliding and rolling */
const SLIDE_Z = 5, SLIDE_BACK = 7;
add({
  ...common({key: "door_shoji", name: "Shoji Door", design: "shoji", sound: "wood", hardness: 0.6, alpha: "blend", sfx: "paper", desc: "Paper screens that slide across each other."}),
  size: [2, 2, 1], mirror: true,
  elements: [
    {boxes: [{b: [0, 0, 3, CELL, 2 * CELL, 5], faces: leafSpec("shoji")}], motion: {type: "slide", by: [CELL, 0, 0]}, handle: 1},
    {boxes: [{b: [CELL, 0, SLIDE_Z, 2 * CELL, 2 * CELL, SLIDE_BACK], faces: leafSpec("shoji")}], handle: -1},
  ],
});
add({
  ...common({key: "door_secret", name: "Secret Stone Door", design: "boards_oak", sound: "stone", hardness: 2, tool: "pick", sfx: "stone", duration: SLOW.stone, desc: "Looks like stone brick wall. Slides up when used."}),
  color: "#938f8a", size: [1, 3, 1],
  elements: [
    {boxes: [{b: [0, 0, 0, CELL, 2 * CELL, CELL], faces: "stone_brick"}], motion: {type: "slide", by: [0, CELL, 0]}},
    {boxes: [{b: [0, 2 * CELL, 0, CELL, 3 * CELL, CELL], faces: "stone_brick"}]},
  ],
});
/** Pure function. A roll-up door: one slab that shrinks toward its top edge. */
function rollup({key, name, desc, design, w, h, sfx, duration, to = 4}) {
  return {
    ...common({key, name, desc, design, sound: "metal", hardness: 2.5, tool: "pick", sfx, duration}), size: [w, h, 1],
    elements: [{boxes: [{b: [0, 0, 6, w * CELL, h * CELL, 9], faces: {faces: `door_${design}_0`, sides: leafFaces(design).sides}}], motion: {type: "shrink", to}}],
  };
}
add(rollup({key: "garage_steel", name: "Steel Garage Door", design: "garage_steel", w: 3, h: 3, sfx: "shutter", duration: SLOW.garage, desc: "Three by three panels that roll up under the lintel."}));
add(rollup({key: "garage_cream", name: "Painted Garage Door", design: "garage_cream", w: 3, h: 3, sfx: "shutter", duration: SLOW.garage, desc: "Three by three painted panels that roll up."}));
add(rollup({key: "shutter_steel", name: "Roller Shutter", design: "shutter_steel", w: 2, h: 2, sfx: "shutter", duration: SLOW.shutter, desc: "A shop shutter that rolls up. Two by two."}));
/** Pure function. An iron grid that rises into the lintel, `w` cells wide and four high. */
function portcullis({key, name, w}) {
  return {
    ...common({key, name, desc: `Iron grid, ${w} wide and four high. Raises into the lintel.`, design: "portcullis", sound: "metal", hardness: 4, tool: "pick", alpha: "cutout", sfx: "chain", duration: SLOW.gate}),
    size: [w, 4, 1],
    elements: [{boxes: [{b: [0, 0, 6, w * CELL, 4 * CELL, 10], faces: {faces: "door_portcullis_0", sides: leafFaces("portcullis").sides}}], motion: {type: "shrink", to: 6}}],
  };
}
add(portcullis({key: "portcullis", name: "Portcullis", w: 2}));
add(portcullis({key: "portcullis_wide", name: "Gate Portcullis", w: 3}));

/** Pure function. Sliding shop glass: sidelights fixed at the back, `leaves` leaves slide in front of them. width 2: one leaf; width 4: two. */
function autoGlass({key, name, desc, width}) {
  const two = width === 4, side = leafSpec("shop_fixed"), moving = leafSpec("shop"), h = 2 * CELL;
  const fixed = (x0, x1) => ({boxes: [{b: [x0, 0, 8, x1, h, 10], faces: side}]});
  const slider = (x0, dir, handle) => ({boxes: [{b: [x0, 0, 4, x0 + CELL, h, 6], faces: moving}], motion: {type: "slide", by: [dir * CELL, 0, 0]}, handle});
  return {
    ...common({key, name, desc, design: "shop", sound: "glass", hardness: 0.8, tool: "any", alpha: "blend", sfx: "glass", duration: SLOW.auto}),
    size: [width, 2, 1], auto: {range: 1.6}, mirror: !two,
    elements: two ? [fixed(0, CELL), fixed(3 * CELL, 4 * CELL), slider(CELL, -1, 1), slider(2 * CELL, 1, -1)] : [fixed(CELL, 2 * CELL), slider(0, 1, 1)],
  };
}
add(autoGlass({key: "door_auto_wide", name: "Automatic Glass Door", width: 4, desc: "Two sliding leaves that open when you come near."}));
add(autoGlass({key: "door_auto", name: "Sliding Glass Door", width: 2, desc: "A sliding leaf that opens when you come near."}));

/* ---------------------------------------------------------------- revolving door */
{
  const wing = Array.from({length: 3}, (_, j) => `door_revolve_${j}`), plate = "door_revolve_casing_0", glass = {all: wing, top: plate, bottom: plate};
  add({
    ...common({key: "door_revolving", name: "Revolving Door", design: "revolve", sound: "glass", hardness: 2, tool: "pick", alpha: "blend", sfx: "flap", desc: "Three cells square. Its wings turn and carry you round."}),
    size: [3, 3, 3],
    elements: [
      {boxes: [{b: [0, 0, 6, 2, 44, 42], faces: glass}, {b: [46, 0, 6, 48, 44, 42], faces: glass}, {b: [0, 44, 0, 48, 48, 48], faces: plate}]},
      {boxes: [{b: [3, 0, 23, 45, 44, 25], faces: glass}], motion: {type: "spin", pivot: [24, 24], rate: 1}, entityOnly: true},
      {boxes: [{b: [23, 0, 3, 25, 44, 45], faces: glass}], motion: {type: "spin", pivot: [24, 24], rate: 1}, entityOnly: true},
    ],
  });
}

/** Query. Every door kind spec, in registration order. */
export const DOOR_KINDS = kinds;
