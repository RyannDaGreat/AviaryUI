/**
 * The floor plans of Downhold: the floor bands (which floors do what), the rooms, and the painting of a floor group (one floor, or the
 * two floors of an engine hall, or the four of the Root) into a small volume (paint.js). Everything is a pure function of the site and
 * the floor, so every surface column and deep slab of the shaft draws the same city.
 *
 * Plan of a floor (canonical east side, turned to the four sides): the stair well and the street ring are shared by every floor (shape.js);
 * the band zone holds four axis rooms (u 16..26, |v| <= 6, the two flats of a home floor split at v = 0) and four corner rooms
 * (u, v 11..19), with open alleys between them. A room's door is on its well side; its back is the shaft wall side.
 */
import {hash3, rng} from "../../noise.js";
import {Painter, idOf, KEEP} from "./paint.js";
import {d8} from "../kit.js";
import {PITCH, FLOORS, HALF, zoneOf, stepOf, treadRow, stairRail,
  Z_OUT, Z_WALL, Z_FACE, Z_VOID, Z_STAIR, Z_RAIL, Z_STREET, Z_BAND, Z_BRIDGE, CORE_R} from "./shape.js";

/** Axis room (canonical): u from AX0 to AX1, |v| <= AZ, walls included. Corner room: u and v from C0 to C1. */
export const AX0 = 16, AX1 = 26, AZ = 6, C0 = 11, C1 = 19;
/** Doors: axis rooms at v = +-AXIS_DOOR on the u = AX0 wall, corner rooms at v = CORNER_DOOR on the u = C0 wall. */
const AXIS_DOOR = 3, CORNER_DOOR = 15;
/** Canonical middle of the hatch tube (q = 1: the +z side) and of the skylight shaft (q = 2: the -x side); both at u = TUBE_U, v = 0. */
export const TUBE_U = 21;
/** Chance that a home has a note on its table, a crate or locker by its door. */
const NOTE_CHANCE = 0.12, CRATE_CHANCE = 0.45;
const SALT = 23111;

const ids = keys => Object.fromEntries(keys.map(k => [k, idOf(k)]));
const B = ids(["concrete", "concrete_dark", "concrete_panel", "terrazzo", "tile_white", "parquet_oak", "iron_plate", "iron_grating", "cage_bars",
  "brass_plate", "brass_pipe", "brass_pipe_hot", "core_glow", "glass", "lab_light", "lab_panel_dark", "lantern_hanging", "lamp_pendant_white",
  "lamp_pendant_brass", "lamp_floor_brass", "tilled", "crop_wheat", "crop_wheat_young", "crop_wheat_sprout", "crop_cabbage", "crop_sunflower",
  "hay_bale", "crate", "footlocker", "vault_chest", "barrel", "bookshelf", "tome_shelf", "workbench", "forge", "kiln", "scaffold", "coat_rack",
  "beam_gearbox", "beam_big_cog", "steam_lamp_on", "steam_vent", "sign_wall_w", "silo_note", "bunk_low", "bunk_up"]);
const AIR = 0;

/* ------------------------------------------------------------------ rooms */

/**
 * Rooms: each paints the inside of a room (a View `t` in canonical coordinates) whose interior is R = {u0, v0, u1, v1}, with its door at
 * (u0 - 1, R.dv) and its back wall at u1 + 1. `rb` is the row of the floor slab; `rnd` the floor's random generator. Rooms add the spots
 * people use (marks).
 */
const ROOMS = {
  /** Command (paints). A home: a bed and a bunk (or two beds), a wardrobe, a table with chairs, a lamp; sometimes a locker and a note. */
  flat(t, R, rb, rnd) {
    const {u0, v0, u1, v1} = R, mv = (v0 + v1) >> 1, wide = v1 - v0 >= 6, color = rnd() < 0.5 ? "blue" : "teal", r1 = rb + 1;
    t.bed(color, u1, r1, v1, 3);
    if (wide) t.bed(color, u1, r1, v0, 3); else { t.furn("bunk_low", u1, r1, v0, 3); t.furn("bunk_up", u1, r1 + 1, v0, 3); }
    t.furn("wardrobe_pine", u1, r1, mv, 3);
    t.furn("table_dining_oak", u0 + 2, r1, v1, 0); t.furn("chair_oak", u0 + 1, r1, v1, 1); t.furn("chair_oak", u0 + 3, r1, v1, 3);
    if (rnd() < CRATE_CHANCE) t.set(u0, r1, v0, rnd() < 0.5 ? B.footlocker : B.crate);
    if (rnd() < NOTE_CHANCE) t.set(u0 + 2, r1 + 1, v1, B.silo_note);
    t.set((u0 + u1) >> 1, rb + 4, mv, B.lamp_pendant_white);
    t.mark("home", u1 - 2, r1, mv); t.mark("eat", u0 + 2, r1, v1 - 1);
  },
  /** Command (paints). Bunks for a crew: bunk beds along the back and one side, lockers by the door. */
  quarters(t, R, rb, rnd) {
    const {u0, v0, u1, v1} = R, r1 = rb + 1;
    for (let v = v0; v <= v1; v += 2) { t.furn("bunk_low", u1, r1, v, 3); t.furn("bunk_up", u1, r1 + 1, v, 3); t.mark("home", u1 - 1, r1, v); }
    for (let u = u0 + 1; u < u1 - 1; u += 2) { t.furn("bunk_low", u, r1, v0, 2); t.furn("bunk_up", u, r1 + 1, v0, 2); }
    t.set(u0, r1, v1, B.footlocker); if (rnd() < CRATE_CHANCE) t.set(u0 + 1, r1, v1, B.crate);
    t.set((u0 + u1) >> 1, rb + 4, (v0 + v1) >> 1, B.lamp_pendant_white);
  },
  /** Command (paints). A desk facing the door, cabinets along the back, a desk lamp. */
  office(t, R, rb, rnd) {
    const {u0, v0, u1, v1} = R, mv = (v0 + v1) >> 1, r1 = rb + 1;
    t.furn("desk_white", u0 + 3, r1, mv, 3); t.furn("lamp_desk", u0 + 3, r1 + 1, mv, 3); t.furn("chair_office_black", u0 + 4, r1, mv, 3);
    for (let v = v0; v <= v1; v++) if (v !== mv) t.furn("filing_cabinet", u1, r1, v, 3);
    if (rnd() < NOTE_CHANCE * 2) t.set(u0 + 3, r1 + 1, mv + 1, B.silo_note); else t.furn("desk_white", u0 + 3, r1, mv + 1, 3);
    t.set((u0 + u1) >> 1, rb + 4, mv, B.lamp_pendant_white);
    t.mark("work", u0 + 5, r1, mv);
  },
  /** Command (paints). Racks of stock in rows, crates in the corners. */
  store(t, R, rb, rnd) {
    const {u0, v0, u1, v1} = R, r1 = rb + 1;
    for (let u = u0 + 2; u <= u1 - 1; u += 3) for (let v = v0 + 1; v <= v1 - 1; v++) { t.furn("rack_bay_stock", u, r1, v, 3); t.furn("rack_bay_boxes", u, r1 + 1, v, 3); }
    t.set(u1, r1, v0, B.crate); t.set(u1, r1, v1, rnd() < 0.5 ? B.barrel : B.crate);
    t.set(u0, rb + 4, (v0 + v1) >> 1, B.lamp_pendant_white);
    t.mark("work", u0 + 1, r1, v0);
  },
  /** Command (paints). A classroom: a dark board on the back wall, the teacher's desk, rows of small desks with stools. */
  classroom(t, R, rb) {
    const {u0, v0, u1, v1} = R, r1 = rb + 1;
    t.fill(u1 + 1, r1 + 1, v0 + 2, u1 + 1, r1 + 2, v1 - 2, B.lab_panel_dark);
    t.furn("desk_white", u1 - 2, r1, 0, 1); t.mark("work", u1 - 1, r1, 0);
    for (let u = u0 + 2; u <= u1 - 4; u += 2) for (const v of [v0 + 1, v0 + 3, v1 - 3, v1 - 1]) { t.furn("kids_table", u, r1, v, 3); t.furn("stool_white", u - 1, r1, v, 1); }
    t.mark("work", u0 + 1, r1, -AXIS_DOOR); t.mark("work", u0 + 1, r1, AXIS_DOOR);
    t.set(u0 + 3, rb + 4, 0, B.lamp_pendant_white); t.set(u1 - 2, rb + 4, 0, B.lamp_pendant_white);
  },
  /** Command (paints). A ward: beds along both side walls, a glass cabinet and a basin at the back. */
  ward(t, R, rb) {
    const {u0, v0, u1, v1} = R, mv = (v0 + v1) >> 1, r1 = rb + 1;
    for (let u = u0 + 1; u <= u1 - 1; u += 2) { t.bed("teal", u, r1, v0, 2); if (v1 - v0 >= 4) t.bed("teal", u, r1, v1, 0); }
    t.furn("cabinet_glass_white", u1, r1, mv, 3); t.furn("sink_bath", u1, r1, mv + 1, 3);
    t.set(u0 + 2, rb + 4, mv, B.lamp_pendant_white); t.set(u1 - 2, rb + 4, mv, B.lamp_pendant_white);
    t.mark("work", u0 + 3, r1, mv); t.mark("work", u1 - 2, r1, mv);
  },
  /** Command (paints). A shop with an open front: counters along the front, stock racks on the back wall. */
  shop(t, R, rb, rnd) {
    const {u0, v0, u1, v1} = R, mv = (v0 + v1) >> 1, r1 = rb + 1, stock = rnd() < 0.5 ? "rack_bay_stock" : "rack_bay_long";
    t.fill(u0 - 1, r1, v0, u0 - 1, r1 + 2, v1, AIR);
    for (let v = v0; v < v1; v++) t.furn("counter_oak", u0, r1, v, 3);
    for (let v = v0; v <= v1; v++) { t.furn(stock, u1, r1, v, 3); t.furn("rack_bay_boxes", u1, r1 + 1, v, 3); }
    t.set(u1 - 1, r1, v0, rnd() < 0.5 ? B.barrel : B.hay_bale); t.set(u1 - 1, r1, v1, B.crate);
    t.set(u0 + 1, rb + 4, v0 + 1, B.lantern_hanging); t.set(u0 + 1, rb + 4, v1 - 1, B.lantern_hanging);
    t.mark("work", u0 + 1, r1, mv);
  },
  /** Command (paints). A canteen: two long tables with stools, the kitchen along the back wall. */
  canteen(t, R, rb) {
    const {u0, v0, u1, v1} = R, mv = (v0 + v1) >> 1, r1 = rb + 1;
    for (let u = u0 + 2; u <= u1 - 3; u++) for (const [tv, s] of [[v0 + 3, 1], [v1 - 3, -1]]) {
      t.furn("table_dining_white", u, r1, tv, 3); t.furn("stool_white", u, r1, tv - s, s > 0 ? 2 : 0); t.furn("stool_white", u, r1, tv + s, s > 0 ? 0 : 2);
      if (u % 2) t.mark("eat", u, r1, tv - 2 * s);
    }
    for (let v = v0; v <= v1; v++) t.furn(["stove_lit", "counter_white", "sink_kitchen_white"][((v % 3) + 3) % 3], u1, r1, v, 3);
    t.mark("work", u1 - 1, r1, mv);
    t.set(u0 + 3, rb + 4, mv, B.lamp_pendant_brass); t.set(u1 - 3, rb + 4, mv, B.lamp_pendant_brass);
  },
  /** Command (paints). Shelves of books on the side walls, a reading table, sometimes a note. */
  library(t, R, rb, rnd) {
    const {u0, v0, u1, v1} = R, mv = (v0 + v1) >> 1, r1 = rb + 1;
    t.fill(u0, r1, v0, u1, r1 + 2, v0, B.bookshelf); t.fill(u0, r1, v1, u1, r1 + 2, v1, B.bookshelf); t.fill(u1, r1, v0, u1, r1 + 1, v1, B.tome_shelf);
    for (let u = u0 + 2; u <= u1 - 2; u++) { t.furn("table_dining_oak", u, r1, mv, 3); t.furn("chair_oak", u, r1, mv - 1, 2); }
    if (rnd() < NOTE_CHANCE * 3) t.set(u0 + 2, r1 + 1, mv, B.silo_note);
    t.set((u0 + u1) >> 1, rb + 4, mv, B.lamp_pendant_brass);
    t.mark("work", u0 + 1, r1, mv + 1);
  },
  /** Command (paints). A workshop: bench, forge and kiln on the back wall, a scaffold, a long rack, a work table in the middle. */
  workshop(t, R, rb, rnd) {
    const {u0, v0, u1, v1} = R, mv = (v0 + v1) >> 1, r1 = rb + 1;
    t.set(u1, r1, v0 + 1, B.workbench); t.set(u1, r1, v0 + 3, B.forge); t.set(u1, r1, v1 - 1, B.kiln);
    t.fill(u0 + 1, r1, v1, u0 + 1, r1 + 1, v1, B.scaffold);
    for (let u = u0 + 1; u <= u1 - 2; u++) t.furn("rack_bay_long", u, r1, v0, 2);
    t.fill(u0 + 3, r1, mv, u0 + 5, r1, mv, B.iron_plate);
    if (rnd() < CRATE_CHANCE) t.set(u1, r1, v1, B.crate);
    t.set(u0 + 4, rb + 4, mv, B.lamp_pendant_white);
    t.mark("work", u0 + 4, r1, mv + 1); t.mark("work", u1 - 1, r1, v0 + 2);
  },
  /** Command (paints). The council table: one long table, chairs both sides, the head's chair at the back. */
  council(t, R, rb) {
    const {u0, u1} = R, r1 = rb + 1;
    for (let u = u0 + 2; u <= u1 - 2; u++) { t.furn("table_dining_walnut", u, r1, 0, 3); t.furn("chair_cushion_red", u, r1, -1, 2); t.furn("chair_cushion_red", u, r1, 1, 0); }
    t.furn("chair_cushion_red", u1 - 1, r1, 0, 3);
    t.set(u0 + 3, rb + 4, 0, B.lamp_pendant_brass); t.set(u1 - 3, rb + 4, 0, B.lamp_pendant_brass);
    t.mark("work", u0 + 2, r1, -2); t.mark("work", u1 - 2, r1, 2);
  },
  /** Command (paints). A vault behind a heavy door: a locked-looking chest, racks, a note. */
  vault(t, R, rb) {
    const {u0, v0, u1, v1} = R, mv = (v0 + v1) >> 1, r1 = rb + 1;
    t.set(u1, r1, mv, B.vault_chest); t.set(u1, r1, v0, B.crate); t.set(u1, r1, v1, B.crate);
    for (let u = u0 + 1; u < u1; u += 2) { t.furn("rack_bay_boxes", u, r1, v0, 2); t.furn("rack_bay_boxes", u, r1, v1, 0); }
    t.set(u1 - 1, r1, mv, B.silo_note);
    t.set((u0 + u1) >> 1, rb + 4, mv, B.lab_light);
  },
  /** Command (paints). A sitting room: a sofa on the back wall, a low table, a lamp, a shelf of books. */
  common(t, R, rb) {
    const {u0, v0, u1, v1} = R, mv = (v0 + v1) >> 1, r1 = rb + 1;
    t.furn("sofa_gray_end_l", u1, r1, mv - 1, 3); t.furn("sofa_gray_mid", u1, r1, mv, 3); t.furn("sofa_gray_end_r", u1, r1, mv + 1, 3);
    t.furn("table_coffee_oak", u1 - 2, r1, mv, 3); t.set(u1, r1, v0, B.lamp_floor_brass); t.fill(u0, r1, v1, u0 + 2, r1 + 1, v1, B.bookshelf);
    t.mark("home", u1 - 1, r1, mv + 2); t.mark("eat", u1 - 3, r1, mv);
  },
  /** Command (paints). A wash room: white tile, basins along the back wall. */
  wash(t, R, rb) {
    const {u0, v0, u1, v1} = R, r1 = rb + 1;
    t.fill(u0, rb, v0, u1, rb, v1, B.tile_white);
    for (let v = v0; v <= v1; v += 2) t.furn("sink_bath", u1, r1, v, 3);
    t.set((u0 + u1) >> 1, rb + 4, (v0 + v1) >> 1, B.lamp_pendant_white);
  },
  /** Command (paints). The hatch room: the spiral tube from the surface stands in it (kind.js draws it over this); hooks for coats, a bench. */
  tube(t, R, rb) {
    const {u0, v0, v1} = R, r1 = rb + 1;
    t.set(u0, r1, v0, B.coat_rack); t.set(u0, r1, v1, B.coat_rack); t.furn("stool_white", u0 + 1, r1, v1, 0);
    t.set(u0, rb + 4, v0 + 1, B.lamp_pendant_white); t.set(u0, rb + 4, v1 - 1, B.lamp_pendant_white);
    t.mark("work", u0, r1, -1);
  },
  /** Command (paints). The room round the skylight shaft on floor 0: benches face the glass column. */
  lobby(t, R, rb) {
    const {u0, v0, u1, v1} = R, r1 = rb + 1;
    for (let v = v0 + 1; v <= v1 - 1; v++) if (Math.abs(v) > 1) t.furn("stool_white", u0 + 1, r1, v, 1);
    t.set(u0 + 1, rb + 4, v0, B.lamp_pendant_white); t.set(u1, rb + 4, v1, B.lamp_pendant_white);
    t.mark("work", u0 + 1, r1, v1);
  },
};

/** Room kinds behind a heavy door. */
const HEAVY = new Set(["vault", "tube"]);
/** Room kinds with no front wall (shops: the counter is the front). */
const OPEN_FRONT = new Set(["shop"]);

/**
 * Command (paints). A room on the canonical side of view `t`: walls and slab, door(s), then its inside.
 *
 * @param {object} t - View
 * @param {"axis"|"corner"} where
 * @param {string} kind - a key of ROOMS
 * @param {number} rb - slab row
 * @param {object} band
 * @param {Function} rnd
 */
function room(t, where, kind, rb, band, rnd) {
  const axis = where === "axis", a0 = axis ? AX0 : C0, a1 = axis ? AX1 : C1, b0 = axis ? -AZ : C0, b1 = axis ? AZ : C1;
  t.fill(a0, rb, b0, a1, rb, b1, band.room);
  t.fill(a0, rb + 1, b0, a1, rb + PITCH - 1, b1, band.wall);
  t.fill(a0 + 1, rb + 1, b0 + 1, a1 - 1, rb + PITCH - 1, b1 - 1, AIR);
  const key = HEAVY.has(kind) ? "door_vault" : band.door;
  if (axis && kind === "flat") { // two homes, split at v = 0, the second mirrored
    t.fill(a0 + 1, rb + 1, 0, a1 - 1, rb + PITCH - 1, 0, band.wall);
    for (const m of [t, t.p.view(t.q, t.m > 0)]) { m.mb(key, a0, rb + 1, AXIS_DOOR, 3); ROOMS.flat(m, {u0: a0 + 1, v0: 1, u1: a1 - 1, v1: AZ - 1}, rb, rnd); }
    return;
  }
  const doors = axis ? (kind === "tube" ? [0] : [-AXIS_DOOR, AXIS_DOOR]) : [CORNER_DOOR];
  if (!OPEN_FRONT.has(kind)) for (const v of doors) t.mb(key, a0, rb + 1, v, 3);
  ROOMS[kind](t, {u0: a0 + 1, v0: b0 + 1, u1: a1 - 1, v1: b1 - 1, dv: doors[0]}, rb, rnd);
}

/* ------------------------------------------------------------------ band zones (what fills the open floor of a band) */

/** Crops of the farm rows, picked per row (wheat twice as often; sunflowers seldom: they want more light than the lamps give). */
const CROPS = [B.crop_wheat, B.crop_wheat, B.crop_cabbage, B.crop_wheat_young, B.crop_wheat_sprout, B.crop_cabbage, B.crop_sunflower];
/** Farm rows: every FARM_ROWS-th row (along z) is a path; a grow lamp every GROW_LAMP_STEP blocks along the first bed row; the salt of the crop hash. */
const FARM_ROWS = 3, GROW_LAMP_STEP = 4, CROP_SALT = 7;

/** Pure function. A crop for a bed row of a farm floor from a hash. @example cropOf(0) === B.crop_wheat // true @example cropOf(6) === B.crop_sunflower // true */
const cropOf = h => CROPS[h % CROPS.length];

/** Lamps of the open floor (alleys, farm paths, machine bays): a lantern under the ceiling every LAMP_STEP blocks over the band zone (rooms paint over it). */
const LAMP_STEP = 6;
/** The Root's wall lamps: about one cell of the shaft's inner face in FACE_LAMP_EVERY carries a lamp (some 16 round the hall, every floor height). */
const FACE_LAMP_EVERY = 11;

/** Command (paints). Hangs a lantern under the ceiling at every LAMP_STEP-th cell (in x and z) of the band zone that is still open there, under a ceiling. */
function lampGrid(p, rb) {
  const top = rb + PITCH - 1, on = v => ((v % LAMP_STEP) + LAMP_STEP) % LAMP_STEP === 0;
  for (const [dx, dz] of BAND_CELLS) if (on(dx) && on(dz) && p.get(dx, top, dz) === AIR && p.get(dx, top + 1, dz) !== AIR) p.set(dx, top, dz, B.lantern_hanging); // under a ceiling only (KEEP over the group counts: the floor above)
}

/**
 * Zone painters: each paints the band zone of one floor (before its rooms). `c` = {p, f, rb, k, g, rnd, seed}.
 */
const ZONES = {
  /** Command (paints). Farm floors: beds of tilled soil in rows along x with a path every third row, grow lamps over the beds. */
  farm({p, f, rb, seed}) {
    for (const [dx, dz] of BAND_CELLS) {
      const row = ((dz % FARM_ROWS) + FARM_ROWS) % FARM_ROWS;
      if (row === 0) continue;
      p.set(dx, rb, dz, B.tilled); p.set(dx, rb + 1, dz, cropOf(hash3(seed, f, dz, CROP_SALT)));
      if (row === 1 && dx % GROW_LAMP_STEP === 0) p.set(dx, rb + PITCH - 1, dz, B.lab_light);
    }
    for (let q = 0; q < 4; q++) { const t = p.view(q); t.mark("work", 21, rb + 1, 0); t.mark("work", 18, rb + 1, -3); t.set(26, rb + 1, 6, B.hay_bale); }
  },
  /** Command (paints). Market floors: a stall in each alley between the rooms: a counter facing the alley, its keeper behind it against the shop wall. */
  market({p, rb}) {
    for (let q = 0; q < 4; q++) for (const t of [p.view(q), p.view(q, true)]) {
      for (let u = 18; u <= 22; u++) t.furn("counter_oak", u, rb + 1, 8, 2);
      t.set(23, rb + 1, 8, B.barrel); t.set(18, rb + 1, 7, B.crate); t.set(20, rb + PITCH - 1, 8, B.lantern_hanging); t.mark("work", 20, rb + 1, 7);
    }
  },
  /** Command (paints). Waterworks: an iron tank with gauges in each axis bay, brass pipes into the ceiling and the wall, pumps by the tank. */
  water({p, rb}) {
    for (let q = 0; q < 4; q++) {
      const t = p.view(q);
      t.fill(18, rb + 1, -4, 24, rb + 3, 4, B.iron_plate); t.fill(18, rb + 2, -4, 24, rb + 2, 4, B.brass_plate);
      t.set(18, rb + 2, -2, B.steam_lamp_on); t.set(18, rb + 2, 2, B.steam_lamp_on);
      for (const v of [-5, 5]) t.fill(19, rb + 1, v, 19, rb + PITCH - 1, v, B.brass_pipe);
      t.fill(19, rb + PITCH - 1, -5, 19, rb + PITCH - 1, 5, B.brass_pipe); t.fill(20, rb + PITCH - 1, 0, 26, rb + PITCH - 1, 0, B.brass_pipe);
      t.set(17, rb + 1, -2, B.beam_gearbox); t.set(17, rb + 1, 2, B.beam_gearbox);
      t.mark("work", 17, rb + 1, 4);
    }
  },
  /** Command (paints). The Bellows: a fan screen across each axis bay, vents on the floor, a duct from the screen to the wall. */
  air({p, rb}) {
    for (let q = 0; q < 4; q++) {
      const t = p.view(q);
      t.fill(21, rb + 1, -5, 21, rb + PITCH - 1, 5, B.iron_plate); t.fill(21, rb + 2, -4, 21, rb + 3, 4, B.iron_grating);
      t.fill(22, rb + PITCH - 1, -1, 26, rb + PITCH - 1, 1, B.iron_plate);
      for (const v of [-3, 3]) { t.set(19, rb + 1, v, B.steam_vent); t.set(24, rb + 1, v, B.steam_vent); }
      t.mark("work", 19, rb + 1, 0);
    }
  },
  /** Command (paints). Engine halls (two floors): the upper floor has a pit over each axis bay; the lower floor's generator rises through it. */
  engine({p, rb, k}) {
    for (let q = 0; q < 4; q++) {
      const t = p.view(q);
      if (k === 0) { // upper floor: open the pits, rails round them
        t.fill(AX0, rb, -AZ, AX1, rb + PITCH - 1, AZ, AIR);
        if (q === 0) t.fill(AX0, rb, -1, AX0, rb, 1, B.concrete); // a tongue of floor for the landing wall and its sign
        t.fill(AX0 - 1, rb + 1, -AZ, AX0 - 1, rb + 1, AZ, B.cage_bars);
        for (const v of [-AZ - 1, AZ + 1]) t.fill(AX0, rb + 1, v, AX1, rb + 1, v, B.cage_bars);
        continue;
      }
      const top = rb + 2 * PITCH - 1; // the generator stands from the lower floor to the upper floor's ceiling
      t.fill(19, rb + 1, -2, 23, rb + 1, 2, B.iron_plate); t.fill(19, top, -2, 23, top, 2, B.iron_plate);
      t.fill(19, rb + 2, -2, 23, top - 1, 2, B.glass);
      for (const [u, v] of [[19, -2], [19, 2], [23, -2], [23, 2]]) t.fill(u, rb + 2, v, u, top - 1, v, B.iron_plate);
      t.fill(20, rb + 2, -1, 22, top - 1, 1, B.core_glow);
      for (const v of [-4, 4]) t.fill(24, rb + 1, v, 24, top, v, B.brass_pipe);
      t.fill(24, rb + 4, -4, 26, rb + 4, -4, B.brass_pipe_hot); t.fill(24, rb + 4, 4, 26, rb + 4, 4, B.brass_pipe_hot);
      t.set(17, rb + 1, -4, B.beam_big_cog); t.set(17, rb + 1, 4, B.beam_gearbox);
      t.mark("work", 17, rb + 1, 2); t.mark("work", 18, rb + 1, -3);
    }
  },
  /** Command (paints). The Root (four floors, one hall): pillars with lamps, the archive, the vault, the first pump, the wall of names; the ember at the bottom of the well. */
  root({p, rb, k, g}) {
    if (k < g - 1) return;
    const top = rb + g * PITCH - 1;
    for (const [dx, dz, z] of CELLS) if (z === Z_VOID) { const d = d8(dx, dz); p.set(dx, rb, dz, d < 2 ? B.core_glow : d < CORE_R ? B.brass_plate : B.terrazzo); }
    for (const [dx, dz, z] of CELLS) if (z === Z_FACE && (((dx * 3 + dz * 5) % FACE_LAMP_EVERY) + FACE_LAMP_EVERY) % FACE_LAMP_EVERY === 0) for (let r = rb + PITCH - 1; r < top; r += PITCH) p.set(dx, r, dz, B.lab_light); // lamps set into the wall all round the hall
    for (let q = 0; q < 4; q++) for (const m of [false, true]) {
      const t = p.view(q, m);
      t.fill(20, rb + 1, 8, 20, top, 8, B.concrete_panel);
      for (let r = rb + PITCH - 2; r < top; r += PITCH) t.set(20, r, 8, B.lab_light); // from head height up
    }
    const a = p.view(0); // the archive: shelves on the wall, a reading table with the old notes
    a.fill(26, rb + 1, -6, 26, rb + 3, 6, B.bookshelf); a.fill(25, rb + 1, -6, 25, rb + 2, -4, B.tome_shelf);
    for (let u = 21; u <= 23; u++) { a.furn("table_dining_oak", u, rb + 1, 0, 3); a.furn("chair_oak", u, rb + 1, -1, 2); a.furn("chair_oak", u, rb + 1, 1, 0); }
    a.set(21, rb + 2, 0, B.silo_note); a.set(23, rb + 2, 0, B.silo_note); a.mark("work", 20, rb + 1, 2);
    const e = p.view(1); // the first pump: an old iron engine with brass pipes
    e.fill(20, rb + 1, -2, 24, rb + 6, 2, B.iron_plate); e.fill(19, rb + 3, -1, 19, rb + 4, 1, B.beam_big_cog);
    for (const v of [-3, 3]) e.fill(22, rb + 1, v, 22, rb + 8, v, B.brass_pipe);
    e.set(18, rb + 2, 0, B.silo_note); e.furn("table_side_oak", 18, rb + 1, 0, 3); e.mark("work", 18, rb + 1, 2);
    const v = p.view(2); // the vault: a heavy door, a chest, the last note
    v.fill(18, rb + 1, -4, 26, rb + 5, 4, B.concrete_dark); v.fill(19, rb + 1, -3, 25, rb + 4, 3, AIR);
    v.mb("door_vault", 18, rb + 1, 0, 3); ROOMS.vault(v, {u0: 19, v0: -3, u1: 25, v1: 3}, rb);
    for (const vv of [-2, 2]) v.set(18, rb + 3, vv, B.lab_light); // lamps either side of the vault door
    const w = p.view(3); // the wall of names, with benches before it
    w.fill(26, rb + 1, -6, 26, rb + 6, 6, B.lab_panel_dark); w.fill(26, rb + 7, -6, 26, rb + 7, 6, B.brass_plate);
    for (let vv = -4; vv <= 4; vv++) if (vv) w.furn("chair_white", 22, rb + 1, vv, 1);
    w.set(25, rb + 1, 0, B.silo_note); w.mark("work", 23, rb + 1, 0);
  },
};

/* ------------------------------------------------------------------ bands */

/**
 * The floor bands, top to bottom (floors inclusive). Each: id, sign (two lines of the floor sign), name, floors [from, to], group (floors
 * painted as one hall), the slab of the band zone (`floor`), of rooms (`room`) and of the street (`street`), room walls, door, the rooms of
 * the four axis bays (`axis`: one kind, or one per side q = 0..3, null for none) and the kinds a corner room is picked from (`corner`), the
 * zone painter, and `home` (people of other floors sleep here).
 */
const PUBLIC = {floor: B.terrazzo, room: B.terrazzo, street: B.concrete_panel, wall: B.concrete_panel, door: "door_panel_pine"};
const WORKS = {floor: B.concrete, room: B.concrete, street: B.iron_plate, wall: B.concrete, door: "door_iron"};
const HOMES = {floor: B.terrazzo, room: B.parquet_oak, street: B.concrete_panel, wall: B.concrete_panel, door: "door_panel_pine", axis: "flat",
  corner: ["flat", "flat", "flat", "common", "wash", "store"], home: true};
export const BANDS = [
  {...PUBLIC, id: "hatch", name: "Hatch Hall", sign: ["HATCH", "HALL"], floors: [0, 0], axis: ["office", "tube", "lobby", "store"], corner: ["quarters"]},
  {...PUBLIC, id: "skylight", name: "the Skylight", sign: ["THE", "SKYLIGHT"], floors: [1, 1], axis: ["office", "common", null, "library"], corner: ["flat"], zone: "garden"},
  {...PUBLIC, id: "council", name: "the Council Rooms", sign: ["COUNCIL", "ROOMS"], floors: [2, 2], axis: ["council", "office", "office", "library"], corner: ["flat", "office"]},
  {...PUBLIC, id: "ledger", name: "the Ledger Rooms", sign: ["LEDGER", "ROOMS"], floors: [3, 3], axis: "library", corner: ["office", "store"]},
  {...HOMES, id: "highrow", name: "Highrow", sign: ["HIGHROW", "HOMES"], floors: [4, 21]},
  {...PUBLIC, id: "exchange", name: "the Exchange", sign: ["THE", "EXCHANGE"], floors: [22, 29], axis: f => (f < 24 ? "canteen" : "shop"), corner: ["shop", "store", "canteen"], zone: "market"},
  {...WORKS, id: "greens", name: "the Greens", sign: ["THE", "GREENS"], floors: [30, 45], axis: null, corner: ["store", "quarters", "store"], zone: "farm", vault: 37},
  {...PUBLIC, id: "school", name: "the Schoolrooms", sign: ["SCHOOL", "ROOMS"], floors: [46, 51], axis: "classroom", corner: ["library", "common", "store"]},
  {...PUBLIC, id: "mending", name: "the Mending Rooms", sign: ["MENDING", "ROOMS"], floors: [52, 55], room: B.tile_white, wall: B.tile_white, axis: "ward", corner: ["office", "wash", "quarters"]},
  {...HOMES, id: "midrow", name: "Midrow", sign: ["MIDROW", "HOMES"], floors: [56, 77]},
  {...WORKS, id: "water", name: "the Waterworks", sign: ["WATER", "WORKS"], floors: [78, 85], axis: null, corner: ["office", "store", "quarters"], zone: "water"},
  {...WORKS, id: "bellows", name: "the Bellows", sign: ["THE", "BELLOWS"], floors: [86, 91], axis: null, corner: ["office", "store"], zone: "air"},
  {...WORKS, id: "lowgreens", name: "the Low Greens", sign: ["LOW", "GREENS"], floors: [92, 103], axis: null, corner: ["store", "quarters"], zone: "farm"},
  {...WORKS, id: "benches", name: "the Benches", sign: ["THE", "BENCHES"], floors: [104, 117], axis: "workshop", corner: ["store", "quarters", "workshop"]},
  {...HOMES, id: "lowrow", name: "Lowrow", sign: ["LOWROW", "HOMES"], floors: [118, 127]},
  {...WORKS, id: "engines", name: "the Engine Halls", sign: ["ENGINE", "HALLS"], floors: [128, 135], group: 2, axis: null, corner: ["office", "quarters", "store"], zone: "engine"},
  {...PUBLIC, id: "root", name: "the Root", sign: ["THE", "ROOT"], floors: [136, 139], group: 4, axis: null, corner: [], zone: "root", open: true},
];
for (const b of BANDS) b.group ??= 1;

/** Pure function. The band of a floor. @example bandOf(0).id // "hatch" @example bandOf(139).id // "root" */
export function bandOf(n) {
  const b = BANDS.find(q => n >= q.floors[0] && n <= q.floors[1]);
  if (!b) throw new Error(`silo: no band for floor ${n}`);
  return b;
}

/** Pure function. The first floor of the floor group that holds floor n. @example groupStart(129) // 128 @example groupStart(10) // 10 @example groupStart(139) // 136 */
export function groupStart(n) { const b = bandOf(n); return b.floors[0] + Math.floor((n - b.floors[0]) / b.group) * b.group; }

/** Checked when this file loads: the bands cover floors 0 .. FLOORS - 1 in order, each a whole number of groups. */
BANDS.forEach((b, i) => {
  const want = i ? BANDS[i - 1].floors[1] + 1 : 0, span = b.floors[1] - b.floors[0] + 1;
  if (b.floors[0] !== want || span % b.group) throw new Error(`silo: band ${b.id} does not follow on (floors ${b.floors})`);
});
if (BANDS[BANDS.length - 1].floors[1] !== FLOORS - 1) throw new Error("silo: the bands do not end on the last floor");

/* ------------------------------------------------------------------ cells of the shaft */

/** Every cell of the shaft [dx, dz, zone, treadRow, rail] (zone not Z_OUT), and the cells of the band zone [dx, dz]. */
const CELLS = [], BAND_CELLS = [];
for (let dz = -HALF; dz <= HALF; dz++) for (let dx = -HALF; dx <= HALF; dx++) {
  const z = zoneOf(dx, dz);
  if (z === Z_OUT) continue;
  CELLS.push([dx, dz, z, z === Z_STAIR ? treadRow(stepOf(dx, dz)) : 0, z === Z_STAIR && stairRail(dx, dz)]);
  if (z === Z_BAND) BAND_CELLS.push([dx, dz]);
}

/**
 * Command (paints). The rings every floor shares: shaft wall, stair with its rails, landing bridge, well rail, street; the band zone's
 * slab. An `open` floor (the upper floors of the Root) keeps only the wall and the stair.
 */
function paintBase(p, band, rb, open) {
  const top = rb + PITCH - 1;
  for (const [dx, dz, z, tread, rail] of CELLS) {
    if (z === Z_WALL) { for (let r = rb; r <= top; r++) p.set(dx, r, dz, B.concrete_dark); continue; }
    if (z === Z_FACE) { for (let r = rb; r <= top; r++) p.set(dx, r, dz, B.concrete); continue; }
    for (let r = rb; r <= top; r++) p.set(dx, r, dz, AIR);
    if (z === Z_STAIR) { p.set(dx, rb + tread, dz, B.iron_plate); if (rail) p.set(dx, rb + (tread + 1) % PITCH, dz, B.cage_bars); continue; }
    if (open || z === Z_VOID) continue;
    if (z === Z_RAIL) { p.set(dx, rb, dz, B.iron_plate); p.set(dx, rb + 1, dz, B.cage_bars); }
    else p.set(dx, rb, dz, z === Z_BRIDGE ? B.iron_plate : z === Z_STREET ? band.street : band.floor);
  }
}

/** Lamps every floor shares: lanterns under the slab above at the eight corners of the well rail and of the street ring. */
const RING_LAMPS = [[10, 4], [13, 5]];

/**
 * Command (paints). What every floor with a street has: lamps over the rail and the street, the landing wall with the floor sign.
 */
function paintCommon(p, band, rb) {
  for (let q = 0; q < 4 && !band.open; q++) for (const m of [false, true]) {
    const t = p.view(q, m);
    for (const [u, v] of RING_LAMPS) t.set(u, rb + PITCH - 1, v, B.lantern_hanging);
  }
  if (p.get(AX0, rb + 1, 0) === AIR || p.get(AX0, rb + 1, 0) === KEEP || band.axis === null) p.view(0).fill(AX0, rb + 1, -1, AX0, rb + PITCH - 1, 1, B.concrete_panel);
  p.set(AX0 - 1, rb + 3, 0, B.sign_wall_w);
}

/** Pure function. The room kind of an axis bay q on floor f of a band (or null). */
function axisKind(band, f, q) {
  const a = typeof band.axis === "function" ? band.axis(f) : band.axis;
  return Array.isArray(a) ? a[q] : a;
}

/**
 * Command (paints). One floor of a group: base rings, the band zone, the rooms, the shared lamps and sign.
 *
 * @param {Painter} p @param {object} band
 * @param {number} f - floor
 * @param {number} rb - row of its slab in the group volume
 * @param {number} k - index of the floor in its group (0 = top)
 * @param {number} seed - the site's seed
 */
function paintFloor(p, band, f, rb, k, seed) {
  const rnd = rng(hash3(seed, f, SALT, 0)), open = band.open && k < band.group - 1;
  paintBase(p, band, rb, open);
  if (band.zone && ZONES[band.zone]) ZONES[band.zone]({p, f, rb, k, g: band.group, rnd, seed});
  if (band.zone === "garden") garden(p.view(2), rb);
  if (!open) lampGrid(p, rb);
  const lower = k === band.group - 1; // rooms stand on the lowest floor of a hall
  for (let q = 0; q < 4 && lower; q++) {
    const kind = axisKind(band, f, q);
    if (kind) room(p.view(q), "axis", kind, rb, band, rnd);
    if (band.corner.length) room(p.view(q), "corner", band.vault === f && q === 1 ? "vault" : band.corner[Math.floor(rnd() * band.corner.length)], rb, band, rnd);
  }
  if (!open) paintCommon(p, band, rb);
}

/** Command (paints). The Skylight's garden under the skylight shaft (canonical view q = 2): a sunflower bed, planters, benches facing it. */
function garden(t, rb) {
  t.fill(TUBE_U - 1, rb, -1, TUBE_U + 1, rb, 1, B.tilled); t.fill(TUBE_U - 1, rb + 1, -1, TUBE_U + 1, rb + 1, 1, B.crop_sunflower);
  for (let v = -2; v <= 2; v++) { t.furn("planter_box", TUBE_U - 2, rb + 1, v, 3); t.furn("chair_white", 17, rb + 1, v, 1); }
  t.mark("work", 18, rb + 1, 3);
}

/**
 * Pure function (memoized on the site). The painted volume and the marks of the floor group that starts at floor a. With `paint` false only
 * the marks are made (cheap: no volume).
 *
 * @param {{seed: number, memo: Map}} site
 * @param {number} a - first floor of the group (groupStart)
 * @param {boolean} [paint]
 * @returns {Painter} rows = group * PITCH, row 0 = the slab of the group's lowest floor
 */
export function groupPlan(site, a, paint = true) {
  const key = `${a}:${paint}`;
  if (site.memo.has(key)) return site.memo.get(key);
  if (paint && site.memo.has(`${a}:false`)) site.memo.delete(`${a}:false`);
  const band = bandOf(a), g = band.group, p = new Painter(g * PITCH, paint);
  for (let k = 0; k < g; k++) paintFloor(p, band, a + k, (g - 1 - k) * PITCH, k, site.seed);
  site.memo.set(key, p);
  return p;
}
