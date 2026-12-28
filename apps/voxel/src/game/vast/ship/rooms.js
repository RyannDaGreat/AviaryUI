/**
 * Rooms of the starship Hesper: a frame for each room (seen from its door) and the furniture templates by room type.
 *
 * A room is plain data made by model.js: {type, f (floor height), box: [u0, v0, u1, v1] (inner cells), door: {facing, cells}, inside(u, v)}.
 * `door.facing` is the outward normal of the door wall (0 n, 1 e, 2 s, 3 w). A template sees the room from its door: `a` runs across
 * (left to right, looking in), `b` runs in (0 is the row by the door wall, D - 1 the far wall). A template returns groups of parts
 * [a, b, key, face, dy] (a group is placed whole or not at all) and named spots [name, a, b] where a crew member can stand.
 * `face` is a word: "in" (looks away from the door), "out" (looks at the door), "left", "right", or null for blocks without a facing.
 */
import {ID} from "../../blocks.js";
import {FURN_IDS} from "../../furniture/blockdefs.js";
import {furnId} from "../../furniture/place.js";

/** Facing index to its [du, dv] step: 0 n (-v), 1 e (+u), 2 s (+v), 3 w (-u). */
export const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** Cells by the door that stay clear (rows from the door wall, and cells to each side of the door), so nobody is shut in by a bed. */
const CLEAR_ROWS = 2, CLEAR_SIDE = 1;

/**
 * Pure function. The frame of a room seen from its door: width W across, depth D in, and the maps from (a, b) to cells and from facing
 * words to facings.
 *
 * @param {{box: number[], door: {facing: number, cells: number[][]}}} room
 * @returns {{W: number, D: number, cell: Function, face: Function, doorA: number}}
 * @example roomFrame({box: [0, 0, 6, 6], door: {facing: 0, cells: [[3, -1], [4, -1]]}}).cell(0, 0) // [6, 0] (door north: looking in faces south, so the left is east)
 * @example roomFrame({box: [0, 0, 6, 6], door: {facing: 0, cells: [[3, -1], [4, -1]]}}).face("in") // 2
 * @example roomFrame({box: [0, 0, 6, 6], door: {facing: 0, cells: [[3, -1], [4, -1]]}}).doorA // 2
 */
export function roomFrame({box: [u0, v0, u1, v1], door}) {
  const inward = (door.facing + 2) % 4, right = (inward + 1) % 4, inV = STEP[inward], rtV = STEP[right];
  const ou = inV[0] + rtV[0] > 0 ? u0 : u1, ov = inV[1] + rtV[1] > 0 ? v0 : v1;
  const W = rtV[0] !== 0 ? u1 - u0 + 1 : v1 - v0 + 1, D = rtV[0] !== 0 ? v1 - v0 + 1 : u1 - u0 + 1;
  const cell = (a, b) => [ou + a * rtV[0] + b * inV[0], ov + a * rtV[1] + b * inV[1]];
  const across = ([u, v]) => (u - ou) * rtV[0] + (v - ov) * rtV[1];
  const words = {in: inward, out: door.facing, right, left: (inward + 3) % 4};
  const face = word => word === null ? 0 : words[word];
  return {W, D, cell, face, doorA: Math.min(...door.cells.map(across))};
}

/**
 * Query (reads the block registry). The id of a part: a furniture piece facing a world facing, or a plain block.
 *
 * @example partId("hull_console", 2) === ID.hull_console // true
 */
export function partId(key, facing) {
  if (FURN_IDS[key]) return furnId(key, facing);
  if (ID[key] === undefined) throw new Error(`ship rooms: no block "${key}"`);
  return ID[key];
}

/**
 * Pure function. Whether a room cell must stay clear because it is in front of the door.
 *
 * @example nearDoor(3, 0, 3) // true
 * @example nearDoor(0, 3, 3) // false
 */
export const nearDoor = (a, b, doorA) => b < CLEAR_ROWS && a >= doorA - CLEAR_SIDE && a <= doorA + 1 + CLEAR_SIDE;

/**
 * Command (writes through `put`). Puts a template's furniture in a room and returns its spots.
 *
 * @param {object} room - see the top of this file
 * @param {Function} put - put(u, h, v, id)
 * @returns {Record<string, number[][]>} spots by name: [[u, h, v], ...] feet cells
 */
export function furnish(room, put) {
  const fr = roomFrame(room), made = TEMPLATES[room.type](fr.W, fr.D, room), taken = new Set(), spots = {};
  const free = (a, b) => a >= 0 && b >= 0 && a < fr.W && b < fr.D && room.inside(...fr.cell(a, b)) && !nearDoor(a, b, fr.doorA) && !taken.has(`${a},${b}`);
  // a part on the floor needs a free cell; a part set into the floor or stacked on another part of its group only needs to be in the room
  const fits = ([a, b, , , dy = 0]) => dy === 0 ? free(a, b) : a >= 0 && b >= 0 && a < fr.W && b < fr.D && room.inside(...fr.cell(a, b));
  for (const group of made.items) {
    if (!group.every(fits)) continue;
    for (const [a, b, key, face, dy = 0] of group) {
      const [u, v] = fr.cell(a, b);
      put(u, room.f + 1 + dy, v, partId(key, fr.face(face)));
      if (dy === 0) taken.add(`${a},${b}`);
    }
  }
  for (const [name, a, b] of made.spots) {
    if (a < 0 || b < 0 || a >= fr.W || b >= fr.D || taken.has(`${a},${b}`) || !room.inside(...fr.cell(a, b))) continue;
    const [u, v] = fr.cell(a, b);
    (spots[name] ??= []).push([u, room.f + 1, v]);
  }
  return spots;
}

/**
 * Pure function. Points of a lattice from `from` to `to` (inclusive) in steps of `step`.
 *
 * @example range(1, 9, 4) // [1, 5, 9]
 */
const range = (from, to, step = 1) => { const out = []; for (let x = from; x <= to; x += step) out.push(x); return out; };

/** Pure function. A bed (head at b, foot at b - 1, both looking toward the door). */
const bedOut = (a, b, colour = "teal") => [[a, b, `bed_single_${colour}_head`, "out"], [a, b - 1, `bed_single_${colour}_foot`, "out"]];

/**
 * The templates by room type: (W, D, room) -> {items, spots}. Pure functions of the room size (and its number, for small variety).
 * Spots: "home" (by a bed), "work", "eat", "rest".
 */
export const TEMPLATES = {
  /** A cabin: one or two beds at the far wall, a desk, a shelf. Every second cabin sleeps two. */
  cabin: (W, D, room) => {
    const two = room.n % 2 === 1, items = [bedOut(0, D - 1), [[1, D - 1, "table_side_white", "out"]], [[W - 1, 2, "desk_pc_white", "left"], [W - 2, 2, "chair_office_teal", "right"]], [[0, 2, "shelf_cubes_white", "right"]]];
    if (two) items.push(bedOut(W - 1, D - 1), [[W - 2, D - 1, "table_side_white", "out"]]); else items.push([[W - 1, D - 1, "shelf_cubes_white", "left"]]);
    return {items, spots: [["home", 1, D - 2], ...(two ? [["home", W - 2, D - 2]] : [])]};
  },
  /** The captain's cabin: a wide bed, a desk and an armchair. */
  captain: (W, D) => {
    const m = Math.floor(W / 2);
    return {items: [[[m - 1, D - 1, "bed_double_gray_head", "out"], [m, D - 1, "bed_double_gray_head", "out"], [m - 1, D - 2, "bed_double_gray_foot", "out"], [m, D - 2, "bed_double_gray_foot", "out"]],
      [[W - 1, 2, "desk_white", "left"], [W - 2, 2, "chair_office_teal", "right"]], [[0, 2, "armchair_gray", "right"]], [[0, D - 1, "shelf_cubes_white", "out"]]],
    spots: [["home", m + 1, D - 2]]};
  },
  /** Bunk rooms of the lower decks: stacked bunks along both side walls. */
  bunks: (W, D) => {
    const items = [];
    for (const b of range(2, D - 1, 2)) items.push([[0, b, "bunk_low", "right"], [0, b, "bunk_up", "right", 1]], [[W - 1, b, "bunk_low", "left"], [W - 1, b, "bunk_up", "left", 1]]);
    return {items, spots: range(2, D - 1, 2).flatMap(b => [["home", 1, b], ["home", W - 2, b]])};
  },
  /** The mess hall: tables of four in rows, the galley along the far wall. */
  mess: (W, D) => {
    const items = [], spots = [["work", 3, D - 2], ["work", 6, D - 2]];
    for (const b of range(3, D - 4, 4)) for (const a of range(1, W - 3, 4)) {
      items.push([[a, b, "table_dining_white", "in"], [a + 1, b, "table_dining_white", "in"], [a, b - 1, "chair_white", "in"], [a + 1, b - 1, "chair_white", "in"], [a, b + 1, "chair_white", "out"], [a + 1, b + 1, "chair_white", "out"]]);
      spots.push(["eat", a + 2, b]);
    }
    for (const a of range(1, W - 2)) items.push([[a, D - 1, a === 2 ? "stove" : a === 5 ? "sink_kitchen_white" : a === W - 3 ? "fridge" : "counter_white", "out"]]);
    return {items, spots};
  },
  /** A science lab: desks with screens along the side walls, consoles on the far wall, a bench down the middle. */
  lab: (W, D) => {
    const items = [], m = Math.floor(W / 2);
    for (const b of range(2, D - 2, 2)) items.push([[0, b, "desk_pc_white", "right"], [1, b, "chair_office_teal", "left"]], [[W - 1, b, "desk_pc_white", "left"], [W - 2, b, "chair_office_teal", "right"]]);
    for (const a of range(2, W - 3)) items.push([[a, D - 1, "hull_console", null]]);
    if (W >= 9) for (const b of range(3, D - 3)) items.push([[m, b, "counter_white", "left"]], [[m + 1, b, "counter_white", "right"]]);
    return {items, spots: [["work", 2, D - 2], ["work", W - 3, D - 2], ["work", m - 1, 3], ["rest", m + 2, D - 2]]};
  },
  /** The sickbay: beds along both walls, a counter and sink at the far wall. */
  sick: (W, D) => {
    const items = [];
    for (const b of range(2, D - 3, 2)) items.push([[0, b, "bed_single_teal_head", "right"], [1, b, "bed_single_teal_foot", "right"]], [[W - 1, b, "bed_single_teal_head", "left"], [W - 2, b, "bed_single_teal_foot", "left"]]);
    for (const a of range(1, W - 2)) items.push([[a, D - 1, a === 3 ? "sink_kitchen_white" : a % 4 === 0 ? "shelf_cubes_white" : "counter_white", "out"]]);
    return {items, spots: [["work", 4, D - 2], ["work", W - 4, D - 2]]};
  },
  /** The crew lounge: sofas round low glass tables. */
  lounge: (W, D) => {
    const items = [], spots = [];
    for (const gb of range(3, D - 4, 6)) for (const ga of range(3, W - 4, 7)) {
      items.push([[ga - 1, gb, "sofa_gray_end_l", "in"], [ga, gb, "sofa_gray_mid", "in"], [ga + 1, gb, "sofa_gray_end_r", "in"]], [[ga, gb + 1, "table_coffee_glass", null], [ga + 1, gb + 1, "table_coffee_glass", null]],
        [[ga - 1, gb + 2, "sofa_gray_end_r", "out"], [ga, gb + 2, "sofa_gray_mid", "out"], [ga + 1, gb + 2, "sofa_gray_end_l", "out"]]);
      spots.push(["rest", ga + 2, gb + 1], ["rest", ga - 1, gb + 1]);
    }
    return {items, spots};
  },
  /** Stores: rows of shelves two high. */
  stores: (W, D) => {
    const items = [];
    for (const a of range(1, W - 3, 3)) for (const b of range(2, D - 2)) items.push([[a, b, "shelf_cubes_white", "left"], [a, b, "shelf_cubes_white", "left", 1]], [[a + 1, b, "shelf_cubes_white", "right"], [a + 1, b, "shelf_cubes_white", "right", 1]]);
    return {items, spots: [["work", 0, 2]]};
  },
  /** The suit room: tall lockers along the walls, a console at the far end. */
  lockers: (W, D) => {
    const items = [];
    for (const b of range(2, D - 1)) items.push([[0, b, "hull_panel", null], [0, b, "hull_panel", null, 1]], [[W - 1, b, "hull_panel", null], [W - 1, b, "hull_panel", null, 1]]);
    for (const a of range(1, W - 2)) items.push([[a, D - 1, "hull_console", null]]);
    return {items, spots: [["work", 1, D - 2]]};
  },
  /** The survey room: a map table of screens in the middle, desks round the walls. */
  survey: (W, D) => {
    const items = [], ma = Math.floor(W / 2), mb = Math.floor(D / 2);
    for (const a of range(ma - 1, ma + 1)) for (const b of range(mb - 1, mb + 1)) items.push([[a, b, "hull_console", null]]);
    for (const b of range(2, D - 2, 3)) items.push([[0, b, "desk_pc_white", "right"], [1, b, "chair_office_teal", "left"]], [[W - 1, b, "desk_pc_white", "left"], [W - 2, b, "chair_office_teal", "right"]]);
    return {items, spots: [["work", ma, mb - 2], ["work", ma + 2, mb], ["work", ma - 2, mb + 1]]};
  },
  /** The workshop: benches and machines along the walls. */
  workshop: (W, D) => {
    const items = [];
    for (const a of range(0, W - 1)) items.push([[a, D - 1, a % 3 === 1 ? "hull_console" : "counter_white", "out"]]);
    for (const b of range(2, D - 2, 2)) items.push([[0, b, "hull_panel", null]], [[W - 1, b, "counter_white", "left"]]);
    return {items, spots: [["work", 2, D - 2], ["work", W - 3, D - 2]]};
  },
  /** The beam room: a three by three pad set into the floor, a console at the far wall. */
  beam: (W, D) => {
    const ma = Math.floor(W / 2), mb = Math.floor(D / 2), items = [];
    for (const a of range(ma - 1, ma + 1)) for (const b of range(mb - 1, mb + 1)) items.push([[a, b, "ship_beam_pad", null, -1]]);
    items.push([[ma, D - 1, "hull_console", null]], [[ma - 1, D - 1, "hull_console", null]]);
    return {items, spots: [["work", ma + 1, D - 1], ["beam", ma, mb]]};
  },
  /** The captain's office: a desk facing the door, two guest chairs, a sofa. */
  ready: (W, D) => {
    const m = Math.floor(W / 2);
    return {items: [[[m, D - 3, "desk_white", "out"]], [[m, D - 2, "armchair_gray", "out"]], [[m - 1, D - 4, "chair_white", "in"]], [[m + 1, D - 4, "chair_white", "in"]],
      [[0, 2, "sofa_gray_end_l", "right"], [0, 3, "sofa_gray_mid", "right"], [0, 4, "sofa_gray_end_r", "right"]], [[W - 1, D - 1, "shelf_cubes_white", "out"]], [[0, D - 1, "shelf_cubes_white", "out"]]],
    spots: [["work", m + 1, D - 2]]};
  },
  /** The briefing room: one long table along the room's long side, a row of screens at the far wall. */
  briefing: (W, D) => {
    const items = [], mb = Math.floor(D / 2);
    for (const a of range(3, W - 4)) items.push([[a, mb, "table_dining_white", "right"]], [[a, mb - 1, "chair_white", "in"]], [[a, mb + 1, "chair_white", "out"]]);
    for (const a of range(1, W - 2)) items.push([[a, D - 1, "hull_console", null]]);
    return {items, spots: [["work", 2, mb], ["rest", W - 3, mb]]};
  },
  /** The hangar office: a desk and the deck console. */
  office: (W, D) => ({items: [[[W - 1, 2, "desk_pc_white", "left"], [W - 2, 2, "chair_office_teal", "right"]], [[0, D - 1, "hull_console", null]], [[1, D - 1, "hull_console", null]]],
    spots: [["work", 2, D - 2]]}),
  /** The ladder well round the ladders between decks (the ladders are set by model.js). */
  core: () => ({items: [], spots: []}),
};
