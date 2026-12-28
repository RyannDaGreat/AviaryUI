/**
 * Registers the cell rail blocks (see pieces.js): straight, curves, slopes, switches, boosters, brakes, stations, detectors.
 * blocks.js calls `registerRailBlocks(def, blocks, ID)` once, after the shape blocks, so no older block id moves.
 *
 * Every piece is a block of shape "rail" (the mesher draws one quad; see rails/geometry.js), not solid, replaceable, attached to
 * the floor. Slopes collide as three low steps so a walker can climb them. The descriptor is kept in `def.rail`.
 * Palette: dark oak sleepers, iron rails; brass and one red or amber accent on the powered and station pieces.
 */
import {PIECES, LATE_PIECES} from "./pieces.js";
import {turnBox} from "./geometry.js";

/** Height (16ths) of the box a rail can be aimed at, and the three steps of a slope seen from its low end (strip start, strip end, height). */
const AIM_HEIGHT = 3;
const SLOPE_STEPS = [[11, 16, 5], [5, 11, 10], [0, 5, 15]];
/** Display name of each kind and the item key of the base piece of each kind. */
const NAMES = {straight: "Rail", curve: "Rail", slope: "Rail", tee: "Switch Rail", cross: "Switch Rail", boost: "Booster Rail", brake: "Brake Rail", station: "Station Rail", detect: "Detector Rail", haul: "Rope Haul Rail", cage: "Cage Rail"};
const ITEM_OF = {straight: "track_x", curve: "track_x", slope: "track_x", tee: "track_cross", cross: "track_cross", boost: "track_boost_n", brake: "track_brake_x", station: "track_station_x", detect: "track_detect_x"};

/**
 * Pure function. The tile name and quarter turns of a piece.
 * @example tileOf(PIECES.track_x) // {tile: "rail_t_straight", rot: 1}
 * @example tileOf(PIECES.track_es) // {tile: "rail_t_curve", rot: 1}
 * @example tileOf(PIECES.track_tee_s1) // {tile: "rail_t_tee1", rot: 2}
 */
export function tileOf(piece) {
  const axisRot = piece.ports[0] % 2 === 0 ? 0 : 1; // north-south is the drawing, east-west a quarter turn
  switch (piece.kind) {
    case "straight": return {tile: "rail_t_straight", rot: axisRot};
    case "slope": return {tile: "rail_t_straight", rot: piece.hi};
    case "haul": return {tile: "rail_t_boost", rot: piece.hi}; // the brass strip and chevrons of a driven rail, pointing up the slope: this rail is pulled by the rope
    case "cage": return {tile: "rail_t_station", rot: axisRot};
    case "curve": return {tile: "rail_t_curve", rot: piece.ports[0]}; // ports are listed as [a, a + 1]
    case "tee": return {tile: `rail_t_tee${piece.state}`, rot: piece.missing};
    case "cross": return {tile: "rail_t_cross", rot: 0};
    case "boost": return {tile: "rail_t_boost", rot: piece.arrow};
    case "detect": return {tile: piece.on ? "rail_t_detect_on" : "rail_t_detect", rot: axisRot};
    default: return {tile: `rail_t_${piece.kind}`, rot: axisRot};
  }
}

/**
 * Command. Registers every rail block.
 *
 * @param {Function} def - blocks.js `def`
 * @param {object[]} blocks - the registry (the old mine rails get their descriptor too)
 * @param {Record<string, number>} ID
 */
export function registerRailBlocks(def, blocks, ID) {
  for (const piece of Object.values(PIECES)) {
    if (piece.key.startsWith("mine_")) { blocks[ID[piece.key]].rail = piece; continue; }
    const {tile, rot} = tileOf(piece), item = ITEM_OF[piece.kind], isItem = piece.key === item;
    const o = {
      shape: "rail", solid: false, opaque: false, alpha: "cutout", hardness: 0.4, tool: "any", sound: "metal", cat: "build", color: "#8d929e",
      attached: "floor", replaceable: true, rail: piece, railRot: rot, railHi: piece.hi,
      boxes: piece.kind === "slope" ? SLOPE_STEPS.map(([a, b, h]) => turnBox([0, 0, a, 16, h, b], piece.hi)) : [[0, 0, 0, 16, AIM_HEIGHT, 16]],
      item, noItem: !isItem,
    };
    if (piece.kind === "slope") o.collide = o.boxes;
    def(piece.key, NAMES[piece.kind], tile, o);
  }
}

/**
 * Command. Registers the later rail blocks: rope haul slopes, cage rails, open gate rails (LATE_PIECES). blocks.js calls it after every other block, so no older id moves.
 * They have no item (a generator places them); a haul slope is aimed and boarded like any rail.
 *
 * @param {Function} def - blocks.js `def`
 */
export function registerLateRailBlocks(def) {
  for (const piece of Object.values(LATE_PIECES)) {
    const {tile, rot} = tileOf(piece), slope = piece.hi !== undefined;
    const o = {
      shape: "rail", solid: false, opaque: false, alpha: "cutout", hardness: 0.4, tool: "any", sound: "metal", cat: "build", color: "#8d929e",
      attached: "floor", replaceable: !piece.gate && piece.kind !== "cage", rail: piece, railRot: rot, railHi: piece.hi, noItem: true,
      boxes: slope ? SLOPE_STEPS.map(([a, b, h]) => turnBox([0, 0, a, 16, h, b], piece.hi)) : [[0, 0, 0, 16, AIM_HEIGHT, 16]],
    };
    if (slope) o.collide = o.boxes;
    if (piece.kind === "cage") { o.elev = "cagerail"; o.attached = undefined; }
    if (piece.gate) { o.elev = "open"; o.gateAxis = piece.gate; o.attached = undefined; o.item = "elevator_door"; o.drop = "elevator_door"; }
    def(piece.key, piece.gate ? "Open Elevator Door" : NAMES[piece.kind], tile, o);
  }
}
