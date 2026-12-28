/**
 * The blocks and the item of the Tardis. The outside is a multiblock kind (box.js); the inside is single blocks with box models (console.js), each in four facings:
 * wall roundels, console panels (the three with a second, thrown or lit, form have two states), the scanner screen, the foot and the glass of the time rotor and the canopy light.
 * Registered last (blocks.js calls `registerTardisBlocks` after every other registration, summon/register.js calls `registerTardisItems` after the other late items), so no older id moves.
 * No new tile layer: every tile is an existing one (`tileLayer` throws for a name that is not).
 */
import {defineMultiblock, kindOf} from "../multiblock/define.js";
import {turnModel} from "../shapes/faced.js";
import {TARDIS_SPEC, TARDIS_LARGE_SPEC} from "./box.js";
import {panelBoxes, TWO_STATE, PANEL_KINDS, roundelBoxes, screenBoxes, rotorFootBoxes, rotorTubeBoxes, canopyBoxes} from "./console.js";

/** Quarter turns that put a model's front (-z) toward facing f (0 north, 1 east, 2 south, 3 west): see shapes/faced.js turnModel (n 0, w 1, s 2, e 3). @example TURNS_OF_FACING[1] // 3 */
export const TURNS_OF_FACING = [0, 3, 2, 1];
/** Light the blocks give (0..15): roundel, panel (its lamps), screen, rotor glass, canopy. */
const LIGHT = {roundel: 9, panel: 4, panelOn: 7, screen: 8, rotor: 13, canopy: 12};
/** The names of the panel kinds, for the item names and the hints. */
export const PANEL_NAMES = {
  plainA: "Console Switches", plainB: "Console Buttons", meters: "Console Meters", gravity: "Console Gravity Controls", time: "Console Time Path Detector", demat: "Dematerialisation Lever",
  door: "Console Door Control", scanner: "Console Scanner Switch", selector: "Console Destination Selector", fastreturn: "Console Fast Return Switch",
};
/** What right click does on each panel kind (the runtime's `use` reads `def.ageUse` = "tardis:<kind>"). */
const HINT = {
  demat: "Right click to throw the lever. The Tardis leaves.", door: "Right click to open or shut the doors.", scanner: "Right click to switch the scanner on or off.",
  selector: "Right click to choose where the Tardis goes next.", fastreturn: "Right click to go back to the last place.", plainA: "Right click to flick a switch.",
  plainB: "Right click to press a button.", meters: "Right click to read the meters.", gravity: "Right click to adjust the gravity.", time: "Right click to read the time path.",
};

/** Pure function. The key of an interior block. @example interiorKey("demat", 2, true) // "tardis_demat_on_2" @example interiorKey("roundel", 0) // "tardis_roundel_0" */
export const interiorKey = (name, facing, on = false) => `tardis_${name}${on ? "_on" : ""}_${facing}`;

/** Keys of the interior blocks that have an item (facing 0 of each model, off state, and the single blocks). */
export const INTERIOR_ITEMS = ["roundel", "screen", ...PANEL_KINDS].map(n => interiorKey(n, 0)).concat(["tardis_rotor_foot", "tardis_rotor_tube", "tardis_canopy"]);

/**
 * Command. Registers the Tardis blocks (appends to the registry). Throws when a tile does not exist.
 *
 * @param {{def: Function, tileLayer: Function, faceTileNames: Function, registerTile: Function}} api - blocks.js helpers
 */
export function registerTardisBlocks({def, tileLayer, faceTileNames, registerTile}) {
  defineMultiblock({def, registerTile: n => tileLayer(n), faceTileNames}, TARDIS_SPEC);
  const resolve = raw => raw.map(([x0, y0, z0, x1, y1, z1, spec]) => [x0, y0, z0, x1, y1, z1, faceTileNames(spec).map(tileLayer)]);
  /** Four facings of one model. No block makes its own item (that would move the ids of the older items): registerTardisItems makes the item of facing 0, the others drop it. */
  const four = (name, label, tile, raw, extra, on = false) => {
    const boxes = resolve(raw), first = interiorKey(name, 0, on);
    for (let f = 0; f < 4; f++) {
      def(interiorKey(name, f, on), label, tile, {
        shape: "box", boxes: turnModel(boxes, TURNS_OF_FACING[f]), opaque: false, lightBlock: 0, hardness: 2, tool: "pick", sound: "stone", cat: "build", color: "#cfd6df",
        noItem: true, item: first, ...extra,
      });
    }
  };
  four("roundel", "Tardis Roundel", "lab_panel_white", roundelBoxes(), {light: LIGHT.roundel, lightBlock: 15, desc: "A white wall with a round light set into it."});
  four("screen", "Tardis Scanner Screen", "ap_tv_on", screenBoxes(), {light: LIGHT.screen, lightBlock: 15, ageUse: "tardis:screen", desc: "Shows what is outside the Tardis."});
  for (const kind of PANEL_KINDS) {
    const label = PANEL_NAMES[kind], use = {ageUse: `tardis:${kind}`, desc: HINT[kind]};
    four(kind, label, "console_top", panelBoxes(kind, false), {light: LIGHT.panel, ...use});
    if (TWO_STATE.includes(kind)) four(kind, label, "console_top", panelBoxes(kind, true), {light: LIGHT.panelOn, ...use, item: interiorKey(kind, 0)}, true);
  }
  const single = (key, label, tile, boxes, extra) => def(key, label, tile, {shape: "box", boxes: resolve(boxes), opaque: false, lightBlock: 0, hardness: 2, tool: "pick", sound: "stone", cat: "build", color: "#cfd6df", noItem: true, ...extra});
  single("tardis_rotor_foot", "Tardis Time Rotor Foot", "age_brass", rotorFootBoxes(), {desc: "The foot of the glass column in the middle of the console."});
  single("tardis_rotor_tube", "Tardis Time Rotor Glass", "glass_blue", rotorTubeBoxes(), {light: LIGHT.rotor, alpha: "blend", desc: "The glass of the time rotor."});
  single("tardis_canopy", "Tardis Canopy Light", "lamp_glow", canopyBoxes(), {light: LIGHT.canopy, solid: false, desc: "A lit hexagon in the ceiling."});
}

/**
 * Command. Registers the large box (2 x 2 x 5, box.js). Separate from registerTardisBlocks because blocks.js registers it after the Lightning Rod blocks, which were appended after the first Tardis blocks: a
 * recorded id (tests/fixtures/registry_ids.json) must never move.
 *
 * @param {{def: Function, tileLayer: Function, faceTileNames: Function}} api - blocks.js helpers
 */
export function registerTardisLargeBlock({def, tileLayer, faceTileNames}) {
  defineMultiblock({def, registerTile: n => tileLayer(n), faceTileNames}, TARDIS_LARGE_SPEC);
}

/**
 * Command. Registers the items of the outside box and of the interior pieces (summon/register.js, after the other late items, so no older item id moves).
 *
 * @param {Function} item - items.js registrar
 * @param {Record<string, number>} ID - block key to id
 * @param {Array<object>} blocks - the registry
 */
export function registerTardisItems(item, ID, blocks) {
  item(TARDIS_SPEC.key, TARDIS_SPEC.name, "block", {block: kindOf(TARDIS_SPEC.key).itemId, cat: "function", desc: TARDIS_SPEC.desc});
  for (const key of INTERIOR_ITEMS) item(key, blocks[ID[key]].name, "block", {block: ID[key], cat: "build", desc: blocks[ID[key]].desc});
}

/** Command. Registers the item of the large box (summon/register.js, after the Lightning Rod items, so no recorded item id moves). @param {Function} item - items.js registrar */
export function registerTardisLargeItem(item) {
  item(TARDIS_LARGE_SPEC.key, TARDIS_LARGE_SPEC.name, "block", {block: kindOf(TARDIS_LARGE_SPEC.key).itemId, cat: "function", desc: TARDIS_LARGE_SPEC.desc});
}
