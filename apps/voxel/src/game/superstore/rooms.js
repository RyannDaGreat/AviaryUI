/**
 * Showroom room sets. A room is 7 x 7 (ROOM_W x ROOM_D) with its own frame: local u 0..6 across, local v 0..6 into the room, local v = 0 the open
 * front next to the corridor, the back wall at v = 7, side walls at u = -1 and u = 7. Local north (-v) looks out of the room at the visitor, so a
 * piece at facing 0 shows its front to the corridor. Pieces on the back wall hang at v = 6 and look toward facing 0; on the left wall (u = 0) toward
 * facing 1; on the right wall (u = 6) toward facing 3.
 *
 * Rugs are floor patches of wool blocks and pattern pieces on cells the furniture leaves free (one block holds one piece).
 */
import {blockId, put} from "../furniture/place.js";
import {setOf} from "../furniture/sets.js";
import {ROOM_W, ROOM_D} from "./layout.js";
import {pick} from "../structures/kit.js";

/** Interior height of a showroom room in blocks, and the y offset (above the floor block) of the top interior row. */
const ROOM_H = 5, TOP_ROW = ROOM_H - 1;
/** y offsets (above the room floor block + 1) used by the sets: counter top, wall cabinets, window rows. */
const ON_TOP = 1, WALL_CABINET = 2, WINDOW_ROWS = [2, 3];
const LAST = ROOM_W - 1;

/**
 * Query. The drawing API of one room.
 *
 * @param {object} f - room frame (local u 0..6, v 0..6)
 * @param {number} F - world y of the room's floor block
 * @param {object} pal - palette (kit.js)
 * @param {() => number} rnd - random float in [0, 1)
 * @param {boolean} shared - the back wall is shared with another room (no window glows through it)
 */
function roomApi(f, F, pal, rnd, shared) {
  const set = setOf(pal.wood), Y = F + 1;
  const api = {
    f, F, pal, rnd, set, shared,
    /** Command. A piece at (u, v), `dy` blocks above the floor, looking toward `lf`. */
    put: (u, v, key, lf = 0, dy = 0) => put(f, u, Y + dy, v, key, lf),
    /** Command. A ceiling piece (pendant lamp) at (u, v). */
    hang: (u, v, key) => put(f, u, Y + TOP_ROW, v, key, 0),
    /** Command. Floor patch of one wool colour (a rug that furniture can stand on). */
    patch: (u0, v0, u1, v1, wool) => f.fill(u0, F, v0, u1, F, v1, blockId(wool)),
    /** Command. Pattern rug pieces on every free cell of the area. */
    rug: (u0, v0, u1, v1, key) => { for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) if (f.get(u, Y, v) === 0) put(f, u, Y, v, key, 0); },
    /** Command. A row of pieces along u at v: keys in order starting at u0. */
    row: (u0, v, keys, lf = 0, dy = 0) => keys.forEach((k, i) => k && put(f, u0 + i, Y + dy, v, k, lf)),
    /** Command. A column of pieces along v at u. */
    col: (u, v0, keys, lf = 0, dy = 0) => keys.forEach((k, i) => k && put(f, u, Y + dy, v0 + i, k, lf)),
    /** Command. A window on the back wall: a lit pane u0..u1 with curtains on both sides. */
    window: (u0, u1, curtain = pal.curtain) => {
      if (shared) { api.art((u0 + u1) >> 1, WINDOW_ROWS[0], pal.art[0]); return; } // the back wall is the next room's wall: no window, a picture
      f.fill(u0, Y + WINDOW_ROWS[0], ROOM_D, u1, Y + WINDOW_ROWS[1], ROOM_D, blockId("lumen"));
      for (const dy of WINDOW_ROWS) for (const u of [u0 - 1, u1 + 1]) put(f, u, Y + dy, ROOM_D - 1, `curtain_${curtain}`, 0);
    },
    /** Command. Art on the back wall at (u, dy). */
    art: (u, dy, key) => put(f, u, Y + dy, ROOM_D - 1, key, 0),
  };
  return api;
}

/* ---------------------------------------------------------------------------------------------------------- sets */

/** Double bed between two nightstands under a window, wardrobe and dresser on the side walls. */
function bedroomDouble(r) {
  const {pal, set} = r;
  r.patch(1, 1, 5, 5, `fluff_${pal.sofa === "cream" ? "white" : pal.sofa}`);
  r.window(2, 5);
  for (const u of [3, 4]) { r.put(u, 6, `bed_double_${pal.bedD}_head`); r.put(u, 5, `bed_double_${pal.bedD}_foot`); }
  for (const u of [2, 5]) { r.put(u, 6, set.night); r.put(u, 6, "lamp_table_white", 0, ON_TOP); }
  r.col(0, 2, [set.wardrobe, set.wardrobe], 1);
  r.put(LAST, 3, set.dresser, 3); r.put(LAST, 3, "lamp_table_coral", 3, ON_TOP); r.put(LAST, 3, "picture_square", 3, WALL_CABINET);
  r.put(LAST, 0, "plant_ficus"); r.put(0, 0, "plant_succulent");
  r.hang(3, 3, "lamp_pendant_white");
  r.rug(1, 1, 5, 4, pal.rug);
}

/** Two single beds with a nightstand between, a desk-like dresser and a poster. */
function bedroomSingles(r) {
  const {pal, set} = r;
  r.window(2, 4, "blue");
  r.put(1, 6, `bed_single_${pal.bed}_head`); r.put(1, 5, `bed_single_${pal.bed}_foot`);
  const second = pal.bed === "pink" ? "yellow" : "pink";
  r.put(5, 6, `bed_single_${second}_head`); r.put(5, 5, `bed_single_${second}_foot`);
  r.put(3, 6, set.night); r.put(3, 6, "lamp_table_blue", 0, ON_TOP);
  r.col(0, 2, [set.wardrobe, set.wardrobe], 1);
  r.put(LAST, 2, set.bookcase, 3); r.put(LAST, 3, set.cubes, 3);
  r.put(3, 2, "beanbag_" + pick(["red", "blue", "green", "yellow"], Math.floor(r.rnd() * 1e6)));
  r.art(3, 0, pal.art[1]);
  r.hang(3, 3, "lamp_paper_ball");
  r.patch(2, 1, 4, 4, "fluff_white");
  r.rug(2, 1, 4, 4, pal.rug);
}

/** Kids' room: bunk bed, toy chest, small table with two chairs, play rug. */
function kidsRoom(r) {
  r.window(1, 3, "yellow");
  r.put(5, 6, "bunk_low"); r.put(5, 6, "bunk_up", 0, 1);
  r.put(0, 5, "toy_chest", 1);
  r.put(LAST, 3, "shelf_cubes_white", 3);
  r.put(3, 3, "kids_table");
  r.put(2, 3, "kids_chair", 1); r.put(4, 3, "kids_chair", 3);
  r.put(1, 1, "toy_blocks"); r.put(5, 1, "toy_bear"); r.put(2, 5, "toy_bear");
  r.put(1, 0, "plant_bush");
  r.art(3, 1, "poster_sun");
  r.hang(3, 3, "lamp_paper_ball");
  r.patch(1, 1, 5, 4, "fluff_yellow");
  r.rug(1, 1, 5, 4, "rug_kids");
}

/** Nursery: crib by the window, rocking chair, dresser, soft rug. */
function nursery(r) {
  const {set} = r;
  r.window(2, 4, "white");
  r.put(3, 6, "crib");
  r.put(5, 5, "chair_rocking", 3); r.put(1, 6, set.dresser); r.put(1, 6, "lamp_table_white", 0, ON_TOP);
  r.put(LAST, 2, "plant_palm"); r.put(0, 3, "laundry_basket");
}

/** Living room A: sofa on the back wall looking out, coffee table, two armchairs and a TV on the left wall. */
function livingSofaOut(r) {
  const {pal, set} = r, c = pal.sofa;
  r.patch(1, 2, 5, 5, "fluff_" + (c === "cream" ? "white" : c === "yellow" ? "orange" : c));
  r.window(2, 4);
  r.row(2, 6, [`sofa_${c}_end_l`, `sofa_${c}_mid`, `sofa_${c}_end_r`]);
  r.put(3, 4, set.coffee);
  r.put(0, 4, `armchair_${pal.arm}`, 1); r.put(6, 4, `armchair_${pal.arm}`, 3);
  r.put(1, 6, "lamp_floor_brass"); r.put(5, 6, set.side); r.put(5, 6, "lamp_table_green", 0, ON_TOP);
  r.put(0, 1, set.tv, 1); r.put(0, 2, set.tv, 1);
  r.put(6, 1, "plant_monstera");
  r.hang(3, 3, "lamp_pendant_brass");
  r.rug(1, 2, 5, 5, pal.rug);
}

/** Living room B: sofa faces the TV unit on the back wall, bookcases on the side walls. */
function livingTv(r) {
  const {pal, set} = r, c = pal.sofa;
  r.patch(1, 1, 5, 5, "fluff_gray");
  r.put(3, 6, "tv_unit_on", 0);
  r.put(2, 6, set.bookcase); r.put(4, 6, set.bookcase);
  r.put(1, 6, "speaker_box"); r.put(5, 6, "speaker_box");
  r.row(2, 2, [`sofa_${c}_end_l`, `sofa_${c}_mid`, `sofa_${c}_end_r`], 2);
  r.put(3, 3, set.coffee);
  r.put(0, 3, "lamp_floor_black"); r.put(LAST, 3, "plant_fern");
  r.put(0, 5, set.bookcase, 1); r.put(LAST, 5, set.cubes, 3);
  r.art(3, 2, pal.art[0]);
  r.hang(3, 3, "lamp_pendant_white");
  r.rug(1, 1, 5, 5, pal.rug);
}

/** Lounge: reading nook with two armchairs, bookcases, a fireplace, floor lamps. */
function lounge(r) {
  const {pal, set} = r;
  r.patch(1, 1, 5, 5, "fluff_red");
  r.put(3, 6, "fireplace", 0);
  r.put(1, 6, set.bookcase); r.put(5, 6, set.bookcase);
  r.put(2, 3, `armchair_${pal.arm}`, 2); r.put(4, 3, `armchair_${pal.arm}`, 2); r.put(3, 3, set.side);
  r.put(0, 5, "lamp_floor_brass"); r.put(LAST, 5, "lamp_floor_teal");
  r.put(0, 2, set.bookcase, 1); r.put(LAST, 2, set.bookcase, 3);
  r.put(1, 1, "ottoman_" + pick(["blue", "red", "gray", "orange"], Math.floor(r.rnd() * 1e6)));
  r.put(5, 1, "plant_ficus");
  r.hang(3, 3, "lamp_paper_ball");
  r.rug(1, 1, 5, 5, pal.rug);
}

/** Dining room: table for four (two blocks long) with chairs, glass cabinet, pendant lamp, picture. */
function dining(r) {
  const {pal, set} = r;
  r.patch(1, 1, 5, 5, "fluff_white");
  r.window(1, 2, pal.curtain);
  r.put(5, 6, set.glass); r.put(4, 6, set.dresser); r.put(5, 6, "lamp_table_white", 0, ON_TOP);
  r.put(3, 3, set.dining); r.put(3, 4, set.dining);
  r.put(2, 3, set.chair, 1); r.put(2, 4, set.chair, 1); r.put(4, 3, set.chair, 3); r.put(4, 4, set.chair, 3);
  r.put(3, 2, set.chair, 2); r.put(3, 5, set.chair, 0);
  r.put(0, 5, "plant_bamboo"); r.put(LAST, 1, "plant_ficus_white");
  r.art(4, 2, pal.art[2]);
  r.hang(3, 3, "lamp_pendant_brass"); r.hang(3, 4, "lamp_pendant_brass");
  r.rug(1, 1, 5, 5, pal.rug);
}

/** Kitchen: counter run along the back wall with fridge, sink, stove and wall cabinets, an island with stools. */
function kitchen(r) {
  const {pal, set} = r;
  r.patch(0, 0, 6, 6, "slate_tile");
  r.row(0, 6, ["fridge", set.drawers, "sink_kitchen_" + (pal.counter === "counter_oak" ? "oak" : "white"), pal.counter, "stove_lit", pal.counter, set.drawers]);
  r.row(1, 6, [set.cab, set.cab, null, "range_hood", set.cab, set.cab], 0, WALL_CABINET);
  r.put(6, 6, "microwave", 0, ON_TOP + 0); r.put(3, 6, "coffee_machine", 0, ON_TOP);
  r.put(3, 3, "kitchen_island"); r.put(2, 3, pal.counter); r.put(4, 3, pal.counter);
  r.put(2, 2, "stool_bar_steel"); r.put(3, 2, "stool_bar_steel"); r.put(4, 2, "stool_bar_steel");
  r.put(0, 3, "washing_machine", 1);
  r.put(LAST, 1, "plant_succulent"); r.put(0, 0, "trash_bin");
  r.hang(2, 3, "lamp_pendant_white"); r.hang(4, 3, "lamp_pendant_white");
}

/** Home office: two desks with computers, office chairs, bookcases, filing cabinet. */
function office(r) {
  const {pal, set} = r;
  r.patch(1, 1, 5, 5, "fluff_gray");
  r.window(2, 4, "gray");
  r.put(1, 5, set.desk); r.put(1, 4, "chair_office_black", 2);
  r.put(5, 5, set.desk); r.put(5, 4, "chair_office_" + (pal.arm === "teal" ? "teal" : "red"), 2);
  r.put(3, 6, "filing_cabinet"); r.put(LAST, 3, set.bookcase, 3); r.put(LAST, 2, set.bookcase, 3);
  r.put(0, 3, set.cubes, 1); r.put(0, 2, "lamp_floor_black");
  r.put(3, 3, "plant_snake"); r.put(3, 1, "table_round_white");
  r.put(2, 1, "stool_white"); r.put(4, 1, "stool_white");
  r.art(3, 1, pal.art[0]);
  r.hang(3, 3, "lamp_pendant_white");
  r.rug(1, 1, 5, 4, pal.rug);
}

/** Bathroom: tub, sink with mirror, toilet, washing machine, towels. */
function bathroom(r) {
  r.patch(0, 0, 6, 6, "polished");
  r.put(6, 6, "bathtub_head"); r.put(6, 5, "bathtub_foot"); r.put(6, 4, "bathtub_foot");
  r.put(3, 6, "sink_bath"); r.put(3, 6, "mirror", 0, 1 + 0); r.put(2, 6, "towel_rail_teal", 0, 1);
  r.put(1, 6, "toilet"); r.put(0, 2, "washing_machine", 1); r.put(0, 3, "laundry_basket");
  r.put(0, 6, "plant_orchid"); r.put(0, 4, "towel_rail_white", 1, 1);
  r.put(4, 2, "shower_cabin"); r.put(5, 0, "plant_fern");
  r.hang(3, 3, "lamp_pendant_white");
  r.rug(2, 3, 4, 4, "rug_stripe");
}

/** Small studio flat: bed, sofa, kitchen corner and desk in one room. */
function studio(r) {
  const {pal, set} = r;
  r.patch(1, 1, 5, 5, "fluff_white");
  r.put(0, 6, `bed_single_${pal.bed}_head`); r.put(0, 5, `bed_single_${pal.bed}_foot`);
  r.put(1, 6, set.night); r.put(1, 6, "lamp_table_coral", 0, ON_TOP);
  r.window(3, 4);
  r.row(2, 2, [`sofa_${pal.sofa}_end_l`, `sofa_${pal.sofa}_end_r`], 2);
  r.put(2, 3, set.coffee);
  r.put(LAST, 1, "counter_white", 3); r.put(LAST, 2, "sink_kitchen_white", 3); r.put(LAST, 3, "stove", 3); r.put(LAST, 4, "fridge", 3);
  r.put(LAST, 3, "range_hood", 3, WALL_CABINET); r.put(LAST, 2, set.cab, 3, WALL_CABINET); r.put(LAST, 1, set.cab, 3, WALL_CABINET);
  r.put(5, 6, set.desk); r.put(4, 5, "chair_office_blue", 2);
  r.put(0, 2, "tv_wall", 1, 1); r.put(0, 2, set.tv, 1);
  r.hang(2, 3, "lamp_pendant_brass");
  r.rug(1, 1, 5, 5, pal.rug);
}

/** Entry hall: console with a mirror, coat rack, shoe rack, umbrella stand, runner rug. */
function entryHall(r) {
  const {pal} = r;
  r.patch(2, 0, 4, 6, "fluff_gray");
  r.put(1, 6, "table_console"); r.put(1, 6, "mirror_black", 0, 1); r.put(1, 6, "lamp_table_white", 0, ON_TOP);
  r.put(5, 6, "shoe_rack"); r.put(5, 6, "picture_stripes", 0, 1);
  r.put(0, 5, "coat_rack"); r.put(LAST, 5, "umbrella_stand"); r.put(0, 1, "plant_ficus"); r.put(LAST, 1, "plant_bush");
  r.art(3, 1, pal.art[1]);
  r.hang(3, 3, "lamp_pendant_brass");
  r.rug(3, 0, 3, 6, "rug_stripe");
}

/** Passage between the two corridors (a shortcut): a gallery with art and plants, the middle column u 3 stays free. */
function passage(r) {
  const {pal, set} = r;
  r.patch(3, 0, 3, 6, "fluff_gray");
  r.put(0, 1, "bench_cushion", 1); r.put(LAST, 1, "bench_oak", 3);
  r.put(0, 4, set.side, 1); r.put(0, 4, "plant_orchid", 1, ON_TOP); r.put(LAST, 4, set.side, 3); r.put(LAST, 4, "plant_blooms_pink", 3, ON_TOP);
  r.put(0, 6, "plant_palm"); r.put(LAST, 6, "plant_monstera");
  r.put(2, 6, pal.art[0], 0, 1); r.put(4, 6, pal.art[1], 0, 1);
  r.put(1, 6, "lamp_floor_teal"); r.put(5, 6, "lamp_floor_brass");
  r.hang(3, 2, "lamp_pendant_brass"); r.hang(3, 5, "lamp_pendant_brass");
}

/** Teen room: desk with computer, single bed, bean bags, shelves, posters. */
function teenRoom(r) {
  const {pal, set} = r;
  r.patch(1, 1, 5, 5, "fluff_purple");
  r.put(0, 6, `bed_single_${pal.bed}_head`, 0); r.put(0, 5, `bed_single_${pal.bed}_foot`, 0);
  r.put(4, 6, set.desk); r.put(4, 5, "chair_office_red", 2);
  r.put(LAST, 2, set.cubes, 3); r.put(LAST, 3, set.cubes, 3); r.put(2, 3, "beanbag_blue"); r.put(3, 2, "beanbag_green");
  r.put(2, 6, "speaker_box"); r.art(2, 1, "poster_lines"); r.art(4, 2, "poster_mountain");
  r.put(1, 3, "lamp_floor_black"); r.put(LAST, 6, "fish_tank");
  r.hang(3, 3, "lamp_paper_ball");
  r.rug(1, 1, 5, 5, "rug_dots");
}

/** Plant corner with a little table. */
function greenRoom(r) {
  r.patch(1, 1, 5, 5, "fluff_green");
  r.row(0, 6, ["plant_palm", "planter_box", "plant_monstera", "planter_box", "plant_bamboo", "planter_box", "plant_ficus"]);
  r.row(1, 4, ["plant_blooms_red", "plant_blooms_yellow", null, "plant_blooms_purple", "plant_blooms_white"]);
  r.put(3, 4, "table_round_oak"); r.put(2, 3, "chair_oak", 1); r.put(4, 3, "chair_oak", 3);
  r.put(0, 2, "plant_cactus"); r.put(LAST, 2, "plant_succulent"); r.put(0, 1, "hanging_plant");
  r.hang(1, 3, "hanging_plant"); r.hang(5, 3, "hanging_plant");
  r.hang(3, 2, "lamp_paper_ball");
  r.rug(1, 1, 5, 3, "rug_green");
}

/** Every set by name. */
export const SETS_BY_NAME = {bedroomDouble, bedroomSingles, kidsRoom, nursery, livingSofaOut, livingTv, lounge, dining, kitchen, office, bathroom, studio, entryHall, teenRoom, greenRoom, passage};
/** Sets for ordinary rooms (the shortcut rooms always use `passage`). */
export const ROOM_SETS = Object.keys(SETS_BY_NAME).filter(n => n !== "passage");

/**
 * Command. Draws one room: floor, three walls (back wall in the palette's wall colour, side walls white) and the set. The ceiling belongs to the roof plate.
 *
 * @param {object} f - room frame
 * @param {number} F - world y of the room's floor block
 * @param {{set: string, palette: object, rnd: () => number, wall?: string, shared?: boolean}} spec - `wall` overrides the back wall block (the outer wall keeps the facade colour)
 */
export function drawRoom(f, F, {set, palette, rnd, wall, shared = false}) {
  const fn = SETS_BY_NAME[set];
  if (!fn) throw new Error(`superstore: no room set "${set}"`);
  f.fill(-1, F, 0, ROOM_W, F, ROOM_D, blockId(palette.floor));
  f.fill(-1, F + 1, 0, ROOM_W, F + ROOM_H, ROOM_D, 0);
  f.fill(-1, F + 1, ROOM_D, ROOM_W, F + ROOM_H, ROOM_D, blockId(set === "passage" ? "plaster_white" : wall ?? palette.wall));
  f.fill(-1, F + 1, 0, -1, F + ROOM_H, ROOM_D, blockId("plaster_white"));
  f.fill(ROOM_W, F + 1, 0, ROOM_W, F + ROOM_H, ROOM_D, blockId("plaster_white"));
  fn(roomApi(f, F, palette, rnd, shared));
}
