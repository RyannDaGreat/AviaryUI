/**
 * Box models for the second wave of shaped blocks: jukeboxes, vents and gratings, crystals, altars and thrones. Same rules as models.js: every function is pure
 * and returns boxes [x0, y0, z0, x1, y1, z1, tile spec] in 16ths of a block; a tile spec is a tile name or {top, bottom, side, "+x" .. "-z", all}; only tiles
 * that already exist are named (no new tile layer). A model with a front is drawn with its front on -z.
 */
import {octagon} from "./models.js";

const BRASS = "age_brass", GOLD = "age_gold", IRON = "age_iron", STEEL = "fm_steel", RED = "plaster_red", TEMPLE = "temple_stone", BONE = "dg_bones";

/**
 * Pure function. A jukebox with its front on -z: brass plinth, a body whose front keeps the block's own picture (record window, coin slot), a speaker panel one
 * pixel proud of it, chrome bars up both sides, two lit tubes and a stepped arch whose crown wears the block's top tile (its tint tells the nine apart).
 *
 * @param {{side: string, top: string}} s - the block's own tiles
 * @returns {Array}
 *
 * @example jukeboxBoxes({side: "keep_juke_side", top: "keep_juke_top"}).length // 11
 * @example jukeboxBoxes({side: "keep_juke_side", top: "keep_juke_top"}).at(-1) // [4, 15, 5, 12, 16, 11, {side: "age_brass", top: "keep_juke_top"}]
 */
export function jukeboxBoxes({side, top}) {
  const brass = {all: BRASS};
  return [
    [1, 0, 2, 15, 2, 14, brass], [2, 2, 3, 14, 14, 13, {side, top: side, bottom: side}],
    [4, 3, 2, 12, 9, 3, {side, top: side, bottom: side}], [1, 2, 3, 2, 14, 13, brass], [14, 2, 3, 15, 14, 13, brass],
    [3, 10, 2, 4, 13, 3, {all: RED}], [12, 10, 2, 13, 13, 3, {all: RED}], [6, 10, 2, 10, 11, 3, {all: GOLD}],
    [2, 14, 3, 14, 15, 13, brass], [3, 14, 4, 13, 15, 12, brass], [4, 15, 5, 12, 16, 11, {side: BRASS, top}],
  ];
}

/**
 * Pure function. A mound with a mouth: three steps that narrow up to a rim around an open mouth, the mouth showing the top tile. The top of the rim is the top of
 * the cell, so a mound replaces a floor block without sinking the floor. Vents, geysers.
 *
 * @param {{side: string, top: string}} s - the block's own tiles
 * @returns {Array}
 *
 * @example moundBoxes({side: "vent_side", top: "vent_top"}).length // 8
 * @example moundBoxes({side: "vent_side", top: "vent_top"})[3] // [3, 10, 3, 13, 14, 13, {side: "vent_side", top: "vent_top", bottom: "vent_side"}]
 */
export function moundBoxes({side, top}) {
  const rock = {all: side};
  return [
    [0, 0, 0, 16, 6, 16, {side, top: side, bottom: side}], [1, 6, 1, 15, 10, 15, rock], [2, 10, 2, 14, 12, 14, rock],
    [3, 10, 3, 13, 14, 13, {side, top, bottom: side}],
    [3, 14, 3, 13, 16, 5, rock], [3, 14, 11, 13, 16, 13, rock], [3, 14, 5, 5, 16, 11, rock], [11, 14, 5, 13, 16, 11, rock],
  ];
}

/**
 * Pure function. A floor vent (a grille over a shaft): a body, a raised frame and three slats across the opening. The top of the frame is 3 pixels under the top
 * of the cell.
 *
 * @param {string} tile - the block's own grille tile
 * @returns {Array}
 *
 * @example ventGrilleBoxes("dg_vent").length // 8
 */
export function ventGrilleBoxes(tile) {
  const t = {all: tile};
  return [
    [0, 0, 0, 16, 11, 16, t], [0, 11, 0, 16, 13, 2, t], [0, 11, 14, 16, 13, 16, t], [0, 11, 2, 2, 13, 14, t], [14, 11, 2, 16, 13, 14, t],
    ...[4, 7, 10].map(x => [x, 11, 2, x + 2, 12, 14, {all: IRON}]),
  ];
}

/**
 * Pure function. A grating lying in the top of its cell: a frame of 2 pixels and a lattice of bars with gaps you see through, 3 pixels thick, so the top of the
 * cell (where you stand) is where it was. Light and sight go through the gaps.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example gratingBoxes("age_grate").length // 8
 * @example gratingBoxes("age_grate")[4] // [4, 13, 2, 6, 16, 14, {all: "age_grate"}]
 */
export function gratingBoxes(tile) {
  const t = {all: tile};
  return [
    [0, 13, 0, 16, 16, 2, t], [0, 13, 14, 16, 16, 16, t], [0, 13, 2, 2, 16, 14, t], [14, 13, 2, 16, 16, 14, t],
    [4, 13, 2, 6, 16, 14, t], [10, 13, 2, 12, 16, 14, t], [6, 13, 4, 10, 16, 6, t], [6, 13, 10, 10, 16, 12, t],
  ];
}

/**
 * Pure function. A chimney vent on a boiler: a flange, a short neck, a wide rim and a dark mouth.
 *
 * @param {{side: string, top: string}} s - the block's own tiles
 * @returns {Array}
 *
 * @example boilerVentBoxes({side: "age_brass", top: "kiln_top"}).length // 6
 */
export function boilerVentBoxes({side, top}) {
  const m = {all: side};
  return [[0, 0, 0, 16, 2, 16, m], ...octagon(2, 10, 5, 2, m), ...octagon(10, 13, 6, 2, m), [5, 13, 5, 11, 14, 11, {side, top, bottom: side}]];
}

/**
 * Pure function. A wall air vent with its front on -z, made to stand in a wall: the wall tile all round a recess two pixels deep, a backplate with the vent
 * picture, and five iron louvres in front of it.
 *
 * @param {{wall: string, vent: string}} s - the wallpaper tile around it and the vent picture
 * @returns {Array}
 *
 * @example ventLouvreBoxes({wall: "lim_wallpaper", vent: "lim_vent"}).length // 10
 */
export function ventLouvreBoxes({wall, vent}) {
  const w = {all: wall};
  return [
    [0, 0, 2, 16, 16, 16, w], [0, 0, 0, 16, 2, 2, w], [0, 14, 0, 16, 16, 2, w], [0, 2, 0, 2, 14, 2, w], [14, 2, 0, 16, 14, 2, w],
    [2, 2, 2, 14, 14, 3, {side: wall, "-z": vent}],
    ...[5, 7, 9, 11].map(y => [3, y, 1, 13, y + 1, 3, {all: STEEL}]),
  ];
}

/**
 * Pure function. A crystal cluster: a tall stepped prism with two small ones beside it and a short one in front, all in the block's own tile.
 *
 * @param {string} tile
 * @returns {Array}
 *
 * @example crystalBoxes("rime").length // 11
 */
export function crystalBoxes(tile) {
  const c = {all: tile};
  return [
    [4, 0, 4, 12, 3, 12, c], [5, 3, 5, 11, 7, 11, c], [6, 7, 6, 10, 11, 10, c], [7, 11, 7, 9, 14, 9, c], [7, 14, 7, 9, 16, 9, c],
    [1, 0, 2, 6, 2, 7, c], [2, 2, 3, 5, 5, 6, c], [3, 5, 4, 4, 7, 5, c],
    [10, 0, 9, 15, 3, 14, c], [11, 3, 10, 14, 6, 13, c], [12, 6, 11, 13, 8, 12, c],
  ];
}

/**
 * Pure function. A hanging or standing crystal that points both ways: a spindle, narrow at both ends and wide in the middle.
 *
 * @param {string} tile
 * @returns {Array}
 *
 * @example spindleBoxes("halite").length // 5
 */
export function spindleBoxes(tile) {
  const c = {all: tile};
  return [[7, 0, 7, 9, 2, 9, c], [6, 2, 6, 10, 5, 10, c], [4, 5, 4, 12, 11, 12, c], [6, 11, 6, 10, 14, 10, c], [7, 14, 7, 9, 16, 9, c]];
}

/**
 * Pure function. A sacrificial altar: foot, body, a wide slab with a raised cloth on it and a horn at two corners. The top tile is the block's own.
 *
 * @param {{side: string, top: string}} s - the block's own tiles
 * @returns {Array}
 *
 * @example altarBoxes({side: "altar_side", top: "altar_top"}).length // 7
 */
export function altarBoxes({side, top}) {
  const stone = {all: side};
  return [
    [1, 0, 2, 15, 2, 14, stone], [2, 2, 3, 14, 9, 13, stone], [0, 9, 1, 16, 13, 15, {side, top, bottom: side}], [4, 13, 4, 12, 14, 12, {side, top}],
    [0, 13, 1, 2, 16, 3, {all: BONE}], [14, 13, 13, 16, 16, 15, {all: BONE}], [14, 13, 1, 16, 15, 3, {all: BONE}],
  ];
}

/**
 * Pure function. A throne with its front on -z (its back against the wall at +z): base, a seat with a cushion, two arms and a tall back that ends in three spikes.
 *
 * @param {{side: string, top: string}} s - the block's own tiles
 * @returns {Array}
 *
 * @example throneBoxes({side: "throne_side", top: "throne_top"}).length // 10
 */
export function throneBoxes({side, top}) {
  const w = {all: side};
  return [
    [1, 0, 1, 15, 7, 15, {side, top: side, bottom: side}], [3, 7, 3, 13, 8, 12, {side, top, bottom: side}],
    [1, 7, 3, 3, 11, 12, w], [13, 7, 3, 15, 11, 12, w], [1, 7, 12, 15, 14, 15, w],
    [3, 14, 12, 5, 16, 15, w], [7, 14, 12, 9, 16, 15, w], [11, 14, 12, 13, 16, 15, w], [1, 11, 3, 3, 12, 5, {all: BONE}], [13, 11, 3, 15, 12, 5, {all: BONE}],
  ];
}

/**
 * Pure function. A glyph plinth: a stepped stone foot, a slim stem and a broad top plate that carries the glyph (the block's own tile) on its top.
 *
 * @param {string} glyph - the block's own tile (the glyph picture)
 * @returns {Array}
 *
 * @example plinthBoxes("glyph_0").length // 5
 * @example plinthBoxes("glyph_0")[4] // [1, 10, 1, 15, 13, 15, {side: "temple_stone", top: "glyph_0", bottom: "temple_stone"}]
 */
export function plinthBoxes(glyph) {
  const stone = {all: TEMPLE};
  return [[1, 0, 1, 15, 2, 15, stone], [3, 2, 3, 13, 4, 13, stone], [5, 4, 5, 11, 10, 11, stone], [4, 9, 4, 12, 10, 12, stone], [1, 10, 1, 15, 13, 15, {side: TEMPLE, top: glyph, bottom: TEMPLE}]];
}

/**
 * Pure function. A mounted skeleton on a display pad: a low pad, a spine, a skull, a tail, ribs, legs and a tile of the block's own picture behind.
 *
 * @param {{side: string}} s - the block's own picture (the bones painted on a panel)
 * @returns {Array}
 *
 * @example skeletonMountBoxes({side: "fo_mount"}).length // 14
 */
export function skeletonMountBoxes({side}) {
  const bone = {all: "fossil_stone"}, pad = {all: "fo_pad"};
  return [
    [0, 0, 0, 16, 2, 16, pad], [1, 2, 13, 15, 14, 14, {side, top: side, bottom: side}],
    [2, 8, 6, 14, 10, 8, bone], [12, 8, 4, 16, 12, 10, bone], [13, 7, 5, 15, 8, 9, bone], [0, 7, 6, 3, 9, 8, bone], [0, 6, 6, 1, 7, 8, bone],
    [4, 3, 5, 6, 8, 6, bone], [4, 3, 8, 6, 8, 9, bone], [8, 3, 5, 10, 8, 6, bone], [8, 3, 8, 10, 8, 9, bone],
    [5, 2, 6, 7, 3, 8, bone], [3, 2, 4, 4, 3, 5, bone], [11, 2, 9, 13, 3, 10, bone],
  ];
}
