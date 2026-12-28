/**
 * Box models of the elevator pieces, in sixteenths, for a piece that faces north: its front (the side you see it from) is at -z and it hangs on the wall at +z.
 * `registerElevatorExtras` (blockdefs.js) turns each model to the four facings with the furniture system's `turnBox`, so these models are the single description of a piece.
 * A box is `[x0, y0, z0, x1, y1, z1, tileSpec]`; the tile spec is a face spec of blocks.js `faceTileNames`: `{all, top, bottom, "+x", "-x", "+z", "-z"}`.
 *
 * Shapes (the cube test of the owner's rule: a thin or small thing is a box model, a block-like thing is a cube):
 *   door       two jambs, a sill (low) or header (top), a landing leaf pair and a cab leaf pair that slide into the jambs: closed 6 wide each, half 3, open 1.
 *   panel      a cab wall plate 2 thick with a handrail on brackets (low) or a ceiling edge (high).
 *   cop, call  a wall plate with a raised up button over a raised down button.
 *   lantern    the hall lantern over a door: a small lit housing.
 *   ceiling    a lit ceiling plate in the top 3 sixteenths of a cell.
 * Kept as cubes: the car plate (a floor platform is block-like and its top must sit exactly at the floor of the room).
 */

import {furnKey} from "../furniture/blockdefs.js";

/**
 * Pure function. The key of the block of a door in a style, state and row, facing `f` (0 north, 1 east, 2 south, 3 west).
 *
 * @example doorKey("steel", "closed", "bot", 0) // "elevator_door_steel_closed_bot"
 * @example doorKey("glass", "open", "top", 2) // "elevator_door_glass_open_top@2"
 */
export const doorKey = (style, state, row, f) => furnKey(`elevator_door_${style}_${state}_${row}`, f);

/** The four styles of cab: tile names of their leaf (door), jamb (frame), lower and upper wall, rail (handrail and bracket) and whether the leaf or wall is see-through. */
export const STYLES = {
  steel: {name: "Steel", leaf: "elev_leaf", jamb: "elev_jamb", lo: "elev_pan_lo", hi: "elev_pan_hi", rail: "fm_steel", alpha: null, wallAlpha: null},
  service: {name: "Service", leaf: "elev_leaf", jamb: "elev_jamb", lo: "elev_pad_lo", hi: "elev_pad_hi", rail: "fm_black", alpha: null, wallAlpha: null},
  brass: {name: "Brass", leaf: "elev_leaf_brass", jamb: "fm_brass", lo: "elev_wood_lo", hi: "elev_wood_hi", rail: "fm_brass", alpha: "cutout", wallAlpha: null},
  glass: {name: "Glass", leaf: "elev_leaf_glass", jamb: "elev_jamb", lo: "elev_glass_pan", hi: "elev_glass_pan", rail: "fm_steel", alpha: "blend", wallAlpha: "blend"},
};
/** The face tile of steel edges and backs. */
const PLATE = "elev_plate";

/** Leaf widths in sixteenths for each door state: how much of each leaf shows between the jambs. */
export const LEAF_WIDTH = {closed: 6, half: 3, open: 1};
/** Jamb width, sill height, header drop (all sixteenths), and where the landing and cab leaves stand in depth (z ranges). */
const JAMB = 2, SILL = 1, HEADER = 3, LANDING_LEAF = [1, 3], CAB_LEAF = [12, 14];

/**
 * Pure function. The boxes of one door cell (facing north: the landing is at -z, the cab at +z).
 *
 * @param {"closed"|"half"|"open"} state
 * @param {"bot"|"top"} row - "bot" has the sill, "top" the header
 * @param {object} style - an entry of STYLES
 * @param {boolean} turned - east and west doors: the sill groove tile turned a quarter (tiles of top and bottom faces do not turn with a box)
 * @returns {Array<Array>} boxes
 *
 * @example doorBoxes("closed", "bot", STYLES.steel).length // 7
 * @example doorBoxes("open", "top", STYLES.steel).some(b => b[3] - b[0] === 1) // true (a leaf slid into the jamb, 1 wide)
 */
export function doorBoxes(state, row, style, turned = false) {
  const out = [[0, 0, 0, JAMB, 16, 16, {all: style.jamb}], [16 - JAMB, 0, 0, 16, 16, 16, {all: style.jamb}]];
  const y0 = row === "bot" ? SILL : 0, y1 = row === "top" ? 16 - HEADER : 16, w = LEAF_WIDTH[state];
  if (row === "bot") out.push([JAMB, 0, 0, 16 - JAMB, SILL, 16, {all: PLATE, top: turned ? "elev_sill_r" : "elev_sill"}]);
  if (row === "top") out.push([0, 16 - HEADER, 0, 16, 16, 16, {all: style.jamb, bottom: PLATE}]);
  const leaf = (z0, z1, face) => {
    const spec = {all: PLATE, [face]: style.leaf};
    out.push([JAMB, y0, z0, JAMB + w, y1, z1, spec], [16 - JAMB - w, y0, z0, 16 - JAMB, y1, z1, spec]);
  };
  leaf(LANDING_LEAF[0], LANDING_LEAF[1], "-z");
  leaf(CAB_LEAF[0], CAB_LEAF[1], "+z");
  return out;
}

/** Wall plate depth of a cab panel, and the handrail: height range, how far it stands out, and the two bracket columns. */
const WALL = 2, RAIL_Y = [9, 11], RAIL_OUT = 3, BRACKETS = [[3, 5], [11, 13]];
/** The ceiling edge of an upper panel and of a ceiling cell: how far down from the top of the cell (sixteenths). */
const CEILING_DROP = 3;

/**
 * Pure function. The boxes of a cab wall panel (facing north: you see its face from -z, it hangs on the wall at +z).
 *
 * @param {"lo"|"hi"|"mirror"} kind - lower panel with a handrail, upper panel with a ceiling edge, upper panel with a mirror
 * @param {object} style - an entry of STYLES
 * @returns {Array<Array>} boxes
 *
 * @example panelBoxes("lo", STYLES.steel).length // 4 (wall plate, handrail, two brackets)
 * @example panelBoxes("hi", STYLES.steel)[1][4] // 0 (the ceiling edge reaches from the front of the cell)
 */
export function panelBoxes(kind, style) {
  const wall = [0, 0, 16 - WALL, 16, 16, 16, {all: PLATE, "-z": kind === "lo" ? style.lo : kind === "mirror" ? "elev_mirror" : style.hi}];
  if (kind === "lo") {
    return [wall, [0, RAIL_Y[0], 16 - WALL - RAIL_OUT, 16, RAIL_Y[1], 16 - WALL - 1, {all: style.rail}],
      ...BRACKETS.map(([a, b]) => [a, RAIL_Y[0] - 1, 16 - WALL - 1, b, RAIL_Y[1] + 1, 16 - WALL, {all: style.rail}])];
  }
  return [wall, [0, 16 - CEILING_DROP, 0, 16, 16, 16 - WALL, {all: PLATE, bottom: "elev_ceiling"}]];
}

/** The lit ceiling plate of a cab cell: the top 3 sixteenths of the cell. */
export const ceilingBoxes = () => [[0, 16 - CEILING_DROP, 0, 16, 16, 16, {all: PLATE, bottom: "elev_ceiling"}]];

/** The up and down buttons: x range, and y ranges (y 8 to 13 is the upper half of a wall panel, y 2 to 7 the lower: tiles.js BUTTON_UP_ROW). */
const BUTTON_X = [5, 11], UP_Y = [8, 13], DOWN_Y = [2, 7], BUTTON_OUT = 2, PLATE_X = [3, 13];

/**
 * Pure function. A wall button panel (the car operating panel, or the call plate on a landing): a wall plate, a raised up button over a raised down button.
 *
 * @param {"cop"|"call"} kind
 * @returns {Array<Array>} boxes
 *
 * @example buttonPanelBoxes("call").length // 3
 */
export function buttonPanelBoxes(kind) {
  const z1 = 16 - WALL;
  return [
    [PLATE_X[0], 0, z1, PLATE_X[1], 16, 16, {all: PLATE, "-z": kind === "cop" ? "elev_cop" : "elev_call"}],
    [BUTTON_X[0], UP_Y[0], z1 - BUTTON_OUT, BUTTON_X[1], UP_Y[1], z1, {all: PLATE, "-z": "elev_btn_up"}],
    [BUTTON_X[0], DOWN_Y[0], z1 - BUTTON_OUT, BUTTON_X[1], DOWN_Y[1], z1, {all: PLATE, "-z": "elev_btn_dn"}],
  ];
}

/**
 * Pure function. The hall lantern over a landing door: a housing standing out of the wall with a lit face.
 *
 * @param {boolean} lit
 * @returns {Array<Array>} boxes
 *
 * @example hallLanternBoxes(true)[0][6]["-z"] // "elev_lamp_on"
 */
export function hallLanternBoxes(lit) {
  return [[1, 4, 11, 15, 12, 16, {all: PLATE, "-z": lit ? "elev_lamp_on" : "elev_lamp_off"}], [3, 12, 12, 13, 13, 16, {all: PLATE}]];
}

/** The rail block: a plate set in a cell with a guide rib along each axis (a cross, so rails line up in any direction): plate inset, rib width, rib reach. */
const RAIL_INSET = 1, RIB = [6, 10];

/**
 * Pure function. The boxes of the rail block: a bracket plate and guide ribs on all four sides, the way a lift shaft wall carries its guide rails.
 *
 * @returns {Array<Array>} boxes
 *
 * @example railBoxes().length // 3
 */
export function railBoxes() {
  return [
    [RAIL_INSET, 0, RAIL_INSET, 16 - RAIL_INSET, 16, 16 - RAIL_INSET, {all: "elev_rail", top: PLATE, bottom: PLATE}],
    [0, 0, RIB[0], 16, 16, RIB[1], {all: "elev_guide", top: PLATE, bottom: PLATE}],
    [RIB[0], 0, 0, RIB[1], 16, 16, {all: "elev_guide", top: PLATE, bottom: PLATE}],
  ];
}
