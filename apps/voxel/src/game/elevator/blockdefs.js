/**
 * Blocks, items and recipes of the elevator. blocks.js calls `registerElevatorBlocks(def, registerTile, faceTileNames)` once where it always was and, at the very end of the
 * registry, `registerElevatorExtras(api)`, so no older id moves. items.js calls `registerElevatorItems(item, R, blocks)` for the four first pieces; the items of the extras are
 * registered by `registerElevatorExtraItems` (called from summon/register.js, after the spawn eggs, for the same reason: no saved item id moves).
 *
 * The first pieces (what a player builds an elevator from):
 *   Elevator Rail      a steel shaft wall with guide ribs (a box model). Stack rails in a column right beside the car: they mark how far the car may go.
 *   Elevator Car       a floor plate (a cube: a floor platform is block-like). Plates that touch each other form the cab; the cab rides as one piece.
 *   Elevator Console   a pillar with an up and a down arrow (saved worlds keep it). In the cab: up or down to the next floor. By a door: calls the car.
 *   Elevator Door      a steel door, one cell (a cube, saved worlds keep it). It places the new sliding door now; the old block is replaced when the door is used.
 * The open forms of the old door are blocks too (a frame, and a frame with a lintel on the top row).
 *
 * The extras (extras.js lists them for the items): sliding doors in four styles, cab wall panels, a mirror wall, lit ceiling cells, the car button panel, the call button, the
 * hall lantern. Every one is a box model with four facings (`piece`, `piece@1`, `piece@2`, `piece@3`, the furniture system's key scheme, so placedId turns them).
 */
import {KEYS} from "./constants.js";
import {STYLES, doorKey, doorBoxes, panelBoxes, ceilingBoxes, buttonPanelBoxes, hallLanternBoxes, railBoxes} from "./pieces.js";
import {turnBox, furnKey} from "../furniture/blockdefs.js";

const STEEL_TILE = "elev_plate", STEEL_COLOUR = "#969eaa", AMBER_COLOUR = "#ecaa34";
/** A console is a 10 sixteenths square pillar 13 sixteenths high; an open door is four corner posts, and a lintel on its top row. */
const CONSOLE_BOX = [3, 0, 3, 13, 13, 13];
const FRAME_POSTS = [[0, 0, 0, 2, 16, 2], [14, 0, 0, 16, 16, 2], [0, 0, 14, 2, 16, 16], [14, 0, 14, 16, 16, 16]], LINTEL = [0, 13, 0, 16, 16, 16];
/** Light a lit console gives (it is a small screen), and what the other lit pieces give: the car button panel, a lit ceiling cell, the edge of a wall panel, a lit and an unlit hall lantern. */
const CONSOLE_LIGHT = 5, COP_LIGHT = 5, CEILING_LIGHT = 9, EDGE_LIGHT = 5, LANTERN_LIT = 13, LANTERN_OFF = 8;
/** Colour used for the particles of a tile registered here. */
const FALLBACK_COLOUR = "#9aa2ae";
/** The four facings, and the rows of a door. */
const FACINGS = [0, 1, 2, 3], ROWS = ["bot", "top"], STATES = ["closed", "half", "open"];

/** Items one crafting makes, and what they cost. */
const RECIPES = [
  [KEYS.rail, 4, [["iron_ingot", 1], ["stick", 2]]],
  [KEYS.car, 3, [["iron_ingot", 2], ["#plank", 2]]],
  [KEYS.console, 1, [["iron_ingot", 2], ["copper_ingot", 1], ["lens", 1]]],
  [KEYS.door, 2, [["iron_ingot", 2], ["glass", 1]]],
];

/**
 * Command. Registers the elevator blocks of the first four pieces (appends to the registry), and turns the rail into a box model.
 *
 * @param {Function} def - blocks.js `def`
 * @param {Function} registerTile - blocks.js `registerTile`
 * @param {Function} faceTileNames - blocks.js `faceTileNames`
 */
export function registerElevatorBlocks(def, registerTile, faceTileNames) {
  registerTile("elev_plate", STEEL_COLOUR); registerTile("elev_rail", STEEL_COLOUR); registerTile("elev_floor", STEEL_COLOUR); registerTile("elev_door", STEEL_COLOUR); registerTile("elev_console", AMBER_COLOUR);
  const own = {late: true, noItem: true, hardness: 1.5, tool: "pick", sound: "metal", cat: "function", color: STEEL_COLOUR};
  const piece = {...own, elevItem: true};
  // the rail: a bracket plate and guide ribs on every side; it still collides as a full wall, and stops light like one
  const railLayers = railBoxes().map(([x0, y0, z0, x1, y1, z1, spec]) => [x0, y0, z0, x1, y1, z1, faceTileNames(spec).map(n => registerTile(n, STEEL_COLOUR))]);
  def(KEYS.rail, "Elevator Rail", {top: STEEL_TILE, bottom: STEEL_TILE, side: "elev_rail"}, {...piece, elev: "rail", shape: "box", boxes: railLayers, collide: [[0, 0, 0, 16, 16, 16]], opaque: false, lightBlock: 15, noWet: true, // noWet: no waterlogged twin (a twin would shift every id after waterlogAll)
    desc: "Shaft wall. Stack it in a column beside the car."});
  def(KEYS.car, "Elevator Car", {top: "elev_floor", bottom: STEEL_TILE, side: STEEL_TILE}, {...piece, elev: "car",
    desc: "Floor of the car. Plates that touch ride together."});
  def(KEYS.console, "Elevator Console", {top: STEEL_TILE, bottom: STEEL_TILE, side: "elev_console"}, {...piece, elev: "console", shape: "box", boxes: [CONSOLE_BOX], opaque: false, lightBlock: 0, light: CONSOLE_LIGHT, lightColor: AMBER_COLOUR,
    desc: "Top half up, bottom half down. By a door: call the car."});
  def(KEYS.door, "Elevator Door", {top: STEEL_TILE, bottom: STEEL_TILE, side: "elev_door"}, {...piece, elev: "door",
    desc: "Goes beside the shaft at each floor. Opens on arrival."});
  const open = {...own, elev: "open", item: KEYS.door, drop: KEYS.door, shape: "box", solid: false, opaque: false, lightBlock: 0, hardness: 1};
  def(KEYS.open, "Open Elevator Door", STEEL_TILE, {...open, boxes: FRAME_POSTS});
  def(KEYS.openTop, "Open Elevator Door", STEEL_TILE, {...open, elev: "openTop", boxes: [...FRAME_POSTS, LINTEL]});
}

/**
 * Command. Registers the closed cage gates (appends to the registry, after the late rail blocks: rails/blockdefs.js `registerLateRailBlocks`): an elevator door that
 * carries a rail through the landing wall in its open form (`gate_rail_<axis>`). Closed, it looks and acts like an elevator door. Uses the door's tiles (no new tile).
 *
 * @param {Function} def - blocks.js `def`
 */
export function registerGateBlocks(def) {
  const own = {late: true, noItem: true, hardness: 1.5, tool: "pick", sound: "metal", cat: "function", color: STEEL_COLOUR, item: KEYS.door, drop: KEYS.door};
  for (const axis of ["x", "z"]) def(`elevator_gate_${axis}`, "Elevator Door", {top: STEEL_TILE, bottom: STEEL_TILE, side: "elev_door"}, {...own, elev: "door", gateAxis: axis});
}

/**
 * Command. Registers one piece in four facings: the model is turned for each, tile layers included, so the mesher, the icon and the held model read plain boxes.
 * Key `piece`, `piece@1`, `piece@2`, `piece@3` (facing north, east, south, west), the furniture scheme: blocks.js `placedId` picks the variant (`place: "furnwall"`).
 *
 * @param {object} api - {def, registerTile, faceTileNames}
 * @param {string} key - key of the facing-north block
 * @param {string} name
 * @param {(turned: boolean) => Array<Array>} modelOf - the boxes facing north; `turned` is true for the east and west facings (tiles of top faces do not turn with a box)
 * @param {object} o - block fields
 * @returns {number[]} ids by facing
 */
function defFacings({def, registerTile, faceTileNames}, key, name, modelOf, o) {
  return FACINGS.map(f => {
    const boxes = modelOf(f % 2 === 1).map(([x0, y0, z0, x1, y1, z1, spec]) => {
      const [a, b, c, d, e, g, names] = turnBox([x0, y0, z0, x1, y1, z1], (4 - f) % 4, faceTileNames(spec));
      return [a, b, c, d, e, g, names.map(n => registerTile(n, FALLBACK_COLOUR))];
    });
    return def(furnKey(key, f), name, {all: STEEL_TILE}, {
      shape: "box", boxes, late: true, noItem: true, hardness: 1.2, tool: "pick", sound: "metal", cat: "function", color: STEEL_COLOUR, facing: f, furn: key, item: key, ...o,
    });
  });
}

/**
 * Command. Registers the extras (appends to the registry): see the header. One call from blocks.js, after every other registration.
 *
 * @param {object} api - {def, registerTile, faceTileNames, blocks, ID}
 * @returns {void}
 */
export function registerElevatorExtras(api) {
  const {blocks, ID} = api;
  const wall = {place: "furnwall", solid: false, opaque: false, lightBlock: 0};
  // sliding doors: three states of two rows in four styles; closed ones block the way and the light, half and open ones are passable
  for (const [style, st] of Object.entries(STYLES)) {
    for (const row of ROWS) for (const state of STATES) {
      const closed = state === "closed", kind = closed ? "door" : row === "top" ? "openTop" : "open", doorItem = style === "steel" ? KEYS.door : `elevator_door_${style}`;
      defFacings(api, `elevator_door_${style}_${state}_${row}`, `${st.name} Elevator Door`, turned => doorBoxes(state, row, st, turned), {
        elev: kind, elevStyle: style, elevState: state, elevRow: row, solid: closed, opaque: false, lightBlock: closed ? 15 : 0, alpha: st.alpha,
        collide: closed ? [[0, 0, 0, 16, 16, 16]] : null, drop: doorItem, item: doorItem, noItem: true, desc: "A sliding door that opens when the car stops there.",
      });
    }
  }
  // cab walls: a lower and an upper panel in each style, and a mirror in the upper row
  for (const [style, st] of Object.entries(STYLES)) {
    const alpha = st.wallAlpha;
    defFacings(api, `elevator_wall_${style}_lo`, `${st.name} Cab Wall (Low)`, () => panelBoxes("lo", st), {...wall, elev: "trim", elevItem: false, alpha, desc: "Cab wall with a handrail. Put it at floor level inside the car."});
    defFacings(api, `elevator_wall_${style}_hi`, `${st.name} Cab Wall (High)`, () => panelBoxes("hi", st), {...wall, elev: "trim", alpha, light: EDGE_LIGHT, desc: "Upper cab wall with a lit ceiling edge. Put it above the low wall."});
  }
  defFacings(api, "elevator_wall_mirror", "Cab Mirror Wall", () => panelBoxes("mirror", STYLES.steel), {...wall, elev: "trim", light: EDGE_LIGHT, desc: "Upper cab wall made of a mirror."});
  api.def("elevator_cab_light", "Cab Ceiling Light", {all: STEEL_TILE, bottom: "elev_ceiling"}, {
    shape: "box", boxes: ceilingBoxes().map(([x0, y0, z0, x1, y1, z1, spec]) => [x0, y0, z0, x1, y1, z1, api.faceTileNames(spec).map(n => api.registerTile(n, STEEL_COLOUR))]),
    late: true, noItem: true, solid: false, opaque: false, lightBlock: 0, light: CEILING_LIGHT, hardness: 1, tool: "pick", sound: "metal", cat: "function", color: STEEL_COLOUR, elev: "trim",
    desc: "Lit panel for the roof of the car.",
  });
  defFacings(api, "elevator_cop", "Car Button Panel", () => buttonPanelBoxes("cop"), {...wall, elev: "console", light: COP_LIGHT, lightColor: AMBER_COLOUR, desc: "Top button up, bottom button down. Put it on a cab wall."});
  defFacings(api, "elevator_call", "Call Button", () => buttonPanelBoxes("call"), {...wall, elev: "console", light: COP_LIGHT, lightColor: AMBER_COLOUR, desc: "Calls the car to this floor. Put it on the wall by the door."});
  defFacings(api, "elevator_lantern_off", "Hall Lantern", () => hallLanternBoxes(false), {...wall, elev: "lantern", light: LANTERN_OFF, item: "elevator_lantern", desc: "Lights up when the car arrives. Put it over the door."});
  defFacings(api, "elevator_lantern_lit", "Hall Lantern", () => hallLanternBoxes(true), {...wall, elev: "lantern", light: LANTERN_LIT, lightColor: AMBER_COLOUR, item: "elevator_lantern", drop: "elevator_lantern", desc: "Lights up when the car arrives. Put it over the door."});
  // the old door item places a sliding door facing the player (the first use of the door turns it to face its landing and sets its row)
  blocks[ID[KEYS.door]].placeVia = (hit, facing) => ID[doorKey("steel", "closed", "bot", (facing + 2) % 4)];
  for (const [style] of Object.entries(STYLES)) if (style !== "steel") blocks[ID[doorKey(style, "closed", "bot", 0)]].placeVia = (hit, facing) => ID[doorKey(style, "closed", "bot", (facing + 2) % 4)];
}

/** Query. The block pieces of the extras by item: item key -> [display name, key of the north block, item description]. Names are not approved by the owner. */
export function extraItemSpecs() {
  const specs = [];
  for (const [style, st] of Object.entries(STYLES)) {
    if (style !== "steel") specs.push([`elevator_door_${style}`, `${st.name} Elevator Door`, doorKey(style, "closed", "bot", 0)]);
    specs.push([`elevator_wall_${style}_lo`, `${st.name} Cab Wall (Low)`, `elevator_wall_${style}_lo`], [`elevator_wall_${style}_hi`, `${st.name} Cab Wall (High)`, `elevator_wall_${style}_hi`]);
  }
  specs.push(["elevator_wall_mirror", "Cab Mirror Wall", "elevator_wall_mirror"], ["elevator_cab_light", "Cab Ceiling Light", "elevator_cab_light"],
    ["elevator_cop", "Car Button Panel", "elevator_cop"], ["elevator_call", "Call Button", "elevator_call"], ["elevator_lantern", "Hall Lantern", "elevator_lantern_off"]);
  return specs;
}

/** Recipes of the extras: item key -> [count, ingredients]. All at the bench. */
const EXTRA_RECIPES = {
  elevator_door_service: [2, [["iron_ingot", 2], ["fiber", 2]]], elevator_door_brass: [2, [["copper_ingot", 2], ["iron_ingot", 1]]], elevator_door_glass: [2, [["glass", 2], ["iron_ingot", 1]]],
  elevator_wall_steel_lo: [4, [["iron_ingot", 2]]], elevator_wall_steel_hi: [4, [["iron_ingot", 2]]],
  elevator_wall_service_lo: [4, [["iron_ingot", 1], ["fiber", 2]]], elevator_wall_service_hi: [4, [["iron_ingot", 1], ["fiber", 2]]],
  elevator_wall_brass_lo: [4, [["#plank", 2], ["copper_ingot", 1]]], elevator_wall_brass_hi: [4, [["#plank", 2], ["copper_ingot", 1]]],
  elevator_wall_glass_lo: [4, [["glass", 2], ["iron_ingot", 1]]], elevator_wall_glass_hi: [4, [["glass", 2], ["iron_ingot", 1]]],
  elevator_wall_mirror: [2, [["glass", 2], ["iron_ingot", 1]]], elevator_cab_light: [2, [["iron_ingot", 1], ["glass", 1], ["lumen", 1]]],
  elevator_cop: [1, [["iron_ingot", 2], ["copper_ingot", 1], ["lens", 1]]], elevator_call: [1, [["iron_ingot", 1], ["copper_ingot", 1], ["lens", 1]]], elevator_lantern: [1, [["iron_ingot", 1], ["lumen", 1]]],
};

/**
 * Command. Registers the items of the extras and their bench recipes (appends to the item registry and the recipe list).
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Array<object>} recipes - items.js `recipes`
 * @param {Record<string, number>} ID - block ids by key
 * @param {Array<object>} blocks - the block registry
 * @param {Record<string, number>} ITEM - item ids by key (to check the ingredients)
 */
export function registerElevatorExtraItems(item, recipes, ID, blocks, ITEM) {
  for (const [key, name, blockKey] of extraItemSpecs()) {
    const b = blocks[ID[blockKey]];
    item(key, name, "block", {block: b.id, cat: "function", desc: b.desc});
  }
  for (const [out, [n, ins]] of Object.entries(EXTRA_RECIPES)) {
    if (ITEM[out] === undefined) throw new Error(`elevator recipe output ${out} is not an item`);
    for (const [k] of ins) if (!k.startsWith("#") && ITEM[k] === undefined) throw new Error(`elevator recipe ${out}: ingredient ${k} is not an item`);
    recipes.push({out, n, in: ins, station: "bench"});
  }
}

/**
 * Command. Registers the items of the four first pieces and their bench recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {Array<object>} blocks - the block registry
 */
export function registerElevatorItems(item, R, blocks) {
  for (const b of blocks) if (b.elevItem) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  for (const [key, count, ingredients] of RECIPES) R(key, count, ingredients, "bench");
}
