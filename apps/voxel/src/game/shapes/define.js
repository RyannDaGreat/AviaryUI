/**
 * Block definitions of the shape system. One call from blocks.js (after every other registration) does all of it:
 *   - the old stair, slab and fence blocks become `shaped` (and stairs and fences `dyn`: corners and arms from the neighbours);
 *   - upside-down stairs and vertical slabs for every family, and slabs and stairs for natural stones, castle bricks, marble and plaster;
 *   - walls, fences, glass panes, carpets, axis logs, stripped logs, axis pillars, a hanging lantern;
 *   - a waterlogged twin of every slab, stair, vertical slab, fence, wall and pane (`wet`: the block with a water source in it).
 * Ids are appended, so no older block id moves. See shapes/runtime.js for the fields a shaped block carries.
 */
import {bindRegistry} from "./runtime.js";
import {connectBoxes} from "./connect.js";
import {sideBox, stairBoxes, CARPET, CELL} from "./boxes.js";
import {lanternBoxes} from "../finds/lanterns.js";
import {
  SLAB_STAIR_STONES, PLASTER_COLORS, WALL_MATERIALS, PLANK_WOODS, PANE_GLASS, AXIS_LOGS, STRIPPED_WOODS, CARPET_COLORS,
} from "./materials.js";

/** Block fields that make a block-item loop (sundries, Low Tide, flags, space, keeps, deep biomes in their items files) give a block an item. A twin copies a block, so it must not copy these. tests/waterlog_general.mjs fails when a twin ends up with an item. */
const ITEM_MARKERS = ["sundry", "ltItem", "flagItem", "spaceItem", "keep", "ugItem"];
/** Movement slowdown inside a waterlogged block (same as water). */
const WET_SLOW = 0.5;
const LETTER = ["n", "e", "s", "w"];
/** Groups each connector style belongs to, and the groups it joins (plus solid full blocks, and gates for fence-like ones). */
export const CONNECT_GROUPS = {
  fence: {group: "fence", links: ["fence", "gate"]}, rail: {group: "rail", links: ["rail"]}, wall: {group: "wall", links: ["wall", "pane", "bars", "gate", "iron"]},
  bars: {group: "bars", links: ["bars", "pane", "wall"]}, pane: {group: "pane", links: ["pane", "bars", "wall"]},
  /* garden (garden/blocks.js): a railing joins walls, gates, hedges and trellis; a hedge joins railings, fences, gates and trellis; edging joins walls */
  iron: {group: "iron", links: ["iron", "gate", "wall", "bars", "pane", "hedge", "trellis"]}, hedge: {group: "hedge", links: ["hedge", "iron", "fence", "gate", "wall", "trellis"]},
  trellis: {group: "trellis", links: ["trellis", "hedge", "iron", "fence", "wall", "gate"]}, edging: {group: "edging", links: ["edging", "wall"]},
};
/** Old connector blocks (blocks.js) and their style. */
const OLD_CONNECTORS = {fence: "fence", stone_wall: "wall", cage_bars: "bars", rope_rail: "rail"};
/** Key of a part block of a multiblock gate; the capture is its facing. */
const GATE_PART = /^gate_\w+:\d+\.\d+\.\d+:(\d):/;
/** Slab heights, in 16ths. */
const SLAB_BOXES = {bottom: [[0, 0, 0, CELL, 8, CELL]], top: [[0, 8, 0, CELL, CELL, CELL]]};

/** Pure function. Name with its first letter capital. @example title("oak") // "Oak" */
const title = word => word[0].toUpperCase() + word.slice(1);

/**
 * Command. Registers every shaped block.
 *
 * @param {object} helpers - {def, registerTile, faceTileNames} from blocks.js
 * @param {Array<object>} blocks - the registry
 * @param {Record<string, number>} ID - key to id
 * @param {string[]} families - keys of the old stair and slab families (blocks.js FAMILIES)
 */
export function registerShapeBlocks({def, registerTile}, blocks, ID, families) {
  bindRegistry(blocks, ID);
  const first = blocks.length;
  const base = key => { if (ID[key] === undefined) throw new Error(`shapes: material ${key} is not a block`); return blocks[ID[key]]; };
  /** Six tile names of a block as a tile spec that `def` accepts. */
  const tilesOf = b => Object.fromEntries(["+x", "-x", "top", "bottom", "+z", "-z"].map((f, i) => [f, b.tileNames[[0, 1, 2, 3, 4, 5][i]]]));
  const props = b => ({hardness: b.hardness, tool: b.tool, tier: b.tier, sound: b.sound, color: b.color, cat: b.cat});
  /** Command. def() for one of our blocks: flagged shaped and late (its item is registered after the older items). */
  const make = (key, name, tiles, o) => def(key, name, tiles, {shaped: true, late: true, ...o});

  /* ---------- old stairs, slabs and connectors ---------- */
  for (const f of families) {
    for (const d of [ID[`${f}_slab`], ID[`${f}_slab_top`]].map(id => blocks[id])) Object.assign(d, {shaped: true, slabOf: f});
    for (const n of LETTER) { const d = blocks[ID[`${f}_stair_${n}`]]; Object.assign(d, {shaped: true, dyn: "stair", stair: {facing: d.facing, half: "bottom"}}); }
  }
  for (const [key, style] of Object.entries(OLD_CONNECTORS)) {
    const d = blocks[ID[key]];
    Object.assign(d, {shaped: true, dyn: "connect", connect: {style, ...CONNECT_GROUPS[style]}, boxes: connectBoxes(style, [false, true, false, true]).visual, wettable: key !== "rope_rail"});
  }

  /* ---------- slabs, stairs and vertical slabs ---------- */
  const slabKit = (F, name, b, tiles, existing) => {
    const o = {...props(b), shape: "slab", opaque: false, lightBlock: 0, wettable: true};
    if (!existing) {
      make(`${F}_slab`, `${name} Slab`, tiles, {...o, place: "slab", slabOf: F, half: "bottom", boxes: SLAB_BOXES.bottom, desc: "Half-height block. Aim at the upper half for a top slab."});
      make(`${F}_slab_top`, `${name} Slab`, tiles, {...o, place: "slab", slabOf: F, half: "top", boxes: SLAB_BOXES.top, item: `${F}_slab`, desc: "Half-height block. Aim at the upper half for a top slab."});
      for (const f of [0, 1, 2, 3]) make(`${F}_stair_${LETTER[f]}`, `${name} Stairs`, tiles, {...o, shape: "stair", place: "stair", facing: f, dyn: "stair", stair: {facing: f, half: "bottom"}, boxes: stairBoxes(f, "bottom", "straight"), item: `${F}_stair`, desc: "Climb without jumping. Joins into corners by itself."});
    } else {
      for (const key of [`${F}_slab`, `${F}_slab_top`]) { const d = blocks[ID[key]]; d.half = key.endsWith("_top") ? "top" : "bottom"; d.wettable = true; d.desc ??= "Half-height block. Aim at the upper half for a top slab."; }
      for (const n of LETTER) { const d = blocks[ID[`${F}_stair_${n}`]]; d.wettable = true; d.desc ??= "Climb without jumping. Joins into corners by itself."; }
    }
    for (const f of [0, 1, 2, 3]) make(`${F}_stair_top_${LETTER[f]}`, `${name} Stairs`, tiles, {...o, shape: "stair", place: "stair", facing: f, dyn: "stair", stair: {facing: f, half: "top"}, boxes: stairBoxes(f, "top", "straight"), item: `${F}_stair`, desc: "Climb without jumping. Joins into corners by itself."});
    for (const f of [0, 1, 2, 3]) make(`${F}_vslab_${LETTER[f]}`, `${name} Vertical Slab`, tiles, {...o, shape: "box", place: "vslab", vslabOf: F, facing: f, boxes: [sideBox(f, 0, CELL)], item: `${F}_vslab`, desc: "Half-thickness block that stands on its side. Two make a full block."});
  };
  for (const F of families) slabKit(F, base(F).name, base(F), tilesOf(base(F)), true);
  const stoneKeys = [...SLAB_STAIR_STONES, ...PLASTER_COLORS.map(c => `plaster_${c}`)];
  for (const F of stoneKeys) slabKit(F, base(F).name, base(F), tilesOf(base(F)), false);

  /* ---------- fence gates of doors/ (multiblock parts, key "gate_oak:0.0.0:f:s") are joined by fences and walls ---------- */
  for (const d of blocks) { const m = GATE_PART.exec(d.key); if (m) d.fenceGate = {facing: +m[1]}; }

  /* ---------- connectors: walls, fences, panes ---------- */
  const connector = (key, name, style, tiles, o, desc) => {
    const boxes = connectBoxes(style, [false, true, false, true]).visual;
    make(key, name, tiles, {shape: "fence", opaque: false, dyn: "connect", connect: {style, ...CONNECT_GROUPS[style]}, boxes, wettable: true, desc, ...o});
  };
  for (const m of WALL_MATERIALS) {
    const b = base(m);
    connector(`wall_${m}`, `${b.name} Wall`, "wall", tilesOf(b), {...props(b), cat: "build"}, "Low wall that joins its neighbours, gates and panes.");
  }
  for (const w of PLANK_WOODS.slice(1)) {
    const b = base(`${w}_planks`);
    connector(`fence_${w}`, `${title(w)} Fence`, "fence", tilesOf(b), {...props(b), hardness: 1, cat: "build"}, "Joins neighbours and gates. Too tall to jump over.");
  }
  for (const g of PANE_GLASS) {
    const b = base(g);
    connector(`pane_${g.replace(/^glass_?/, "") || "clear"}`, `${b.name.replace(/ Glass$|^Glass$/, "")} Glass Pane`.replace(/^ /, ""), "pane", tilesOf(b), {...props(b), alpha: "blend", lightBlock: 0, shiny: true, drop: null, cat: "build"}, "Thin glass that joins walls and other panes.");
  }

  /* ---------- carpets and the hanging lantern ---------- */
  for (const c of CARPET_COLORS) {
    const b = base(`fluff_${c}`);
    make(`carpet_${c}`, `${b.name} Carpet`, tilesOf(b), {...props(b), shape: "box", opaque: false, lightBlock: 0, boxes: [[0, 0, 0, CELL, CARPET, CELL]], attached: "floor", desc: "Thin floor covering that you can walk onto."});
  }
  const lantern = base("lantern");
  make("lantern_hanging", "Hanging Lantern", tilesOf(lantern), {
    ...props(lantern), shape: "box", opaque: false, alpha: "cutout", light: 14, place: "hang", attached: "ceiling_or_rope", cat: "light",
    boxes: lanternBoxes(registerTile, "iron", true), desc: "Hangs under a block or chain. Gives bright light.",
  });

  /* ---------- axis logs, stripped logs, pillars ---------- */
  const axisTiles = (end, side, sideH) => ({
    y: {top: end, bottom: end, side},
    x: {"+x": end, "-x": end, side: sideH, top: sideH, bottom: sideH},
    z: {"+z": end, "-z": end, side: sideH, top: side, bottom: side},
  });
  const axisSet = (key, name, spec, o, desc, strip) => {
    for (const axis of ["x", "z"]) make(`${key}_${axis}`, name, spec[axis], {...o, shaped: false, item: key, desc, ...(strip ? {strip: `${strip}_${axis}`} : {})});
    Object.assign(blocks[ID[key]], {place: "axis", ...(strip ? {strip} : {})});
  };
  for (const w of AXIS_LOGS) {
    const b = base(`${w}_log`);
    axisSet(`${w}_log`, b.name, axisTiles(`${w}_log_top`, `${w}_log_side`, `${w}_log_side_h`), {...props(b)}, "Place it against a side to lay it along that axis.", STRIPPED_WOODS.includes(w) ? `stripped_${w}_log` : null);
  }
  for (const w of STRIPPED_WOODS) {
    const b = base(`${w}_log`), spec = axisTiles(`stripped_${w}_log_top`, `stripped_${w}_log_side`, `stripped_${w}_log_side_h`);
    make(`stripped_${w}_log`, `Stripped ${title(w)} Log`, spec.y, {...props(b), shaped: false, color: base(`${w}_planks`).color, place: "axis", desc: "Log without bark. Use an axe on a log."});
    axisSet(`stripped_${w}_log`, `Stripped ${title(w)} Log`, spec, {...props(b), color: base(`${w}_planks`).color}, "Log without bark. Use an axe on a log.", null);
  }
  {
    const b = base("pillar"), spec = axisTiles("pillar_top", "pillar_side", "pillar_side_h");
    axisSet("pillar", b.name, spec, {...props(b)}, "Carved pillar. Place it against a side to lay it flat.", null);
  }

  /* ---------- waterlogged twins ---------- */
  for (const d of blocks.slice()) if (d.wettable) waterlog(def, d);
}

/**
 * Command. Adds the waterlogged twin of a block (`key~wet`: the block with a water source in it) and links the two (`wetId`, `dryId`). Generation puts the twin
 * wherever the block would stand in water, so no air pocket forms round it (the mesher draws water walls round a non-water block in the sea).
 *
 * @param {Function} def - blocks.js `def`
 * @param {object} d - the dry block
 * @returns {number} id of the twin
 */
export function waterlog(def, d) {
  const {id, key, name, tileNames, faceTiles, ...rest} = d;
  for (const marker of ITEM_MARKERS) delete rest[marker]; // the twin has no item of its own
  const tiles = Object.fromEntries(["+x", "-x", "top", "bottom", "+z", "-z"].map((f, i) => [f, tileNames[i]]));
  const twin = def(`${key}~wet`, name, tiles, {...rest, wettable: false, wet: true, dryId: id, liquid: "water", level: 8, pickable: true, noItem: true, late: true, slow: WET_SLOW});
  d.wetId = twin;
  return twin;
}

/** Block cats whose non-cube blocks hold water: lights, formation stone and ice, carpets. Every other cat opts in by shape (BUILD_SHAPES) or with `decor` (signs, banners, frames, the pot). */
const WATERLOG_CATS = new Set(["light", "stone", "nature", "color"]);
/** Shapes of the `build` cat that hold water: stairs, slabs, ladders, ropes and chains, thin crosses (webs, wire, vines), fences, carpets. Not `box` and `plate` there: those are doors, traps and machines whose state swaps block ids. */
const BUILD_SHAPES = new Set(["stair", "slab", "ladder", "rope", "cross", "fence", "carpet"]);
/** Nature shapes that hold water: icicles and ice mounds (a nature `box` is ground cover such as the path). */
const NATURE_SHAPES = new Set(["taper_up", "taper_down"]);
/** Keys that never hold water: the Test Facility, the liminal places and the Low Tide ferry run machines on their own block ids (an id swap would lose the water). */
const NO_WATERLOG_KEY = /^(lab_|lim_|lt_)|[:@]/;

/**
 * Pure function. Whether a block gets a waterlogged twin in the general pass (`waterlogAll`): a thin or shaped block you can place in water, not a full
 * cube, not water itself, not a plant that water sweeps away (`replaceable`), not a door or a machine part (see the sets above).
 *
 * @param {object} d - block definition
 * @returns {boolean}
 * @example waterloggable({id: 9, key: "torch", cat: "light", shape: "box", solid: false}) // true
 * @example waterloggable({id: 9, key: "stone", cat: "stone", shape: "cube"}) // false (a full cube leaves no room for water)
 * @example waterloggable({id: 9, key: "tallgrass", cat: "plants", shape: "cross", replaceable: true}) // false (water washes it away)
 * @example waterloggable({id: 9, key: "ladder_n", cat: "build", shape: "ladder"}) // true
 * @example waterloggable({id: 9, key: "trapdoor_oak", cat: "build", shape: "box"}) // false (it swaps ids when it opens)
 */
export function waterloggable(d) {
  if (!d.id || d.shape === "cube" || d.shape === "liquid" || d.shape === "door" || d.replaceable || d.liquid || d.wet || d.wetId !== undefined || d.noWet || d.part) return false;
  if (NO_WATERLOG_KEY.test(d.key)) return false;
  if (d.decor) return true;
  if (d.cat === "build") return BUILD_SHAPES.has(d.shape);
  if (d.cat === "nature") return NATURE_SHAPES.has(d.shape);
  return WATERLOG_CATS.has(d.cat);
}

/**
 * Command. Gives every block the general rule allows (`waterloggable`) a waterlogged twin, appended at the end of the registry. Call it once, last in
 * blocks.js: the twins' ids follow the ids of everything registered before it, so a group registered before this call would move them (tests/registry_ids.mjs
 * catches that). Blocks registered after it have no twin unless their file calls `waterlog` itself.
 *
 * @param {Function} def - blocks.js `def`
 * @param {Array<object>} blocks - the registry
 * @returns {number} how many twins it made
 */
export function waterlogAll(def, blocks) {
  let made = 0;
  for (const d of blocks.slice()) if (waterloggable(d)) { waterlog(def, d); made++; }
  return made;
}
