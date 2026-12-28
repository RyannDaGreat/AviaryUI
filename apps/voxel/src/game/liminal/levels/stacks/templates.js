/**
 * What one storey of a cell class is made of (terrain.js gives the class of a cell, this file the STOREY blocks standing on it): a template is
 * an array of STOREY block ids, index 0 the floor slab, 1 the first cell above it, STOREY - 1 the cell under the next floor. Templates are
 * built once per class and cached; a column is written by copying a template into every storey of every cell.
 */
import {B} from "../../frame.js";
import {STOREY, KIND, kindOf, paramOf, FLAG_CARPET, PALETTES, stepFacing} from "./terrain.js";

/** The wall block, the room floor block and the corridor or street floor block of each palette. Not all yellow: only one of the twelve is the old wallpaper. */
const PALETTE_KEYS = [
  ["plaster_gray", "carpet_gray", "tile_white"],
  ["plaster_teal", "tile_white", "tile_blue"],
  ["lim_hotel_wall", "lim_hotel_carpet", "parquet_dark"],
  ["plaster_red", "carpet_red", "concrete_dark"],
  ["plaster_blue", "carpet_blue", "concrete"],
  ["concrete", "concrete_dark", "concrete"],
  ["plaster_white", "tile_white", "tile_white"],
  ["lim_wallpaper", "lim_carpet", "lim_carpet"],
  ["plaster_black", "carpet_black", "concrete_dark"],
  ["plaster_purple", "carpet_purple", "parquet_oak"],
  ["lim_pool_tile", "lim_pool_trim", "tile_white"],
  ["marble", "tile_checker", "marble"],
];
if (PALETTE_KEYS.length !== PALETTES) throw new Error("stacks: the palette table and PALETTES differ");

/** The part of a cell class's param that is the palette number (twelve palettes fit in four bits; FLAG_CARPET is the next bit). */
const PALETTE_MASK = 15;
/** Heights over the floor slab. The doorway of a floor door, the sill of a high door, the cell of a ceiling light, the cell of a hanging fitting. */
const DOOR_HEIGHT = 3, HIGH_DOOR_FROM = 9, LIGHT_AT = STOREY - 1, HANG_AT = STOREY - 1;
/** Water at the bottom: cells deep. */
const WATER_DEEP = 4;
/** Facings of a stair block by the direction it climbs, the order of terrain.js `stepFacing`: north, east, south, west. */
const STAIR_KEYS = ["stone_stair_n", "stone_stair_e", "stone_stair_s", "stone_stair_w"];

/** Query. The ids a palette uses (resolved once). */
function paletteIds(pal) {
  const [wall, room, floor] = PALETTE_KEYS[pal].map(B);
  return {wall, room, floor};
}

/** Pure function. A template of air, with the floor slab block and optionally other cells set. @param {number} floor @param {Object<number, number>} [cells] - height over the slab -> block id */
function make(floor, cells = {}) {
  const t = new Uint16Array(STOREY);
  t[0] = floor;
  for (const [yy, id] of Object.entries(cells)) t[+yy] = id;
  return t;
}

/** Pure function. A template: the slab, then `wall` in every cell from `from` to `to` (inclusive). */
function column(floor, wall, from, to) {
  const t = make(floor);
  for (let yy = from; yy <= to; yy++) t[yy] = wall;
  return t;
}

/** Query. The template of a cell class. @param {number} cls - from terrain.js `classAt` @returns {Uint16Array} STOREY ids */
export function buildTemplate(cls) {
  const kind = kindOf(cls), param = paramOf(cls), carpet = param & FLAG_CARPET, pal = paletteIds(param & PALETTE_MASK);
  const roomFloor = carpet ? B("lim_carpet") : pal.room, last = STOREY - 1;
  const light = B("lim_fluoro"), dimLight = B("lim_fluoro_dim"), grating = B("iron_grating"), concrete = B("concrete");
  switch (kind) {
    case KIND.STREET: return make(pal.floor);
    case KIND.STREET_LIGHT: return make(pal.floor, {[LIGHT_AT]: light});
    case KIND.STREET_PILLAR: return column(pal.floor, concrete, 1, last);
    case KIND.STREET_RAIL: return make(pal.floor, {1: B("fence")});
    case KIND.TOWER_STEP: {
      const t = new Uint16Array(STOREY);
      t[param] = B(STAIR_KEYS[stepFacing(param)]); // step i stands at height i over the slab line: twelve a storey, one up each (step 0 replaces the slab)
      return t;
    }
    case KIND.TOWER_WELL: return new Uint16Array(STOREY);
    case KIND.NOOK_WALL: return column(pal.floor, B("concrete_panel"), 1, last);
    case KIND.NOOK_PORTAL: return column(pal.floor, B("concrete_panel"), DOOR_HEIGHT + 1, last).fill(B("lvl_portal"), 1, DOOR_HEIGHT + 1);
    case KIND.NOOK_FLOOR: return make(B("concrete_dark"), {[LIGHT_AT]: dimLight});
    case KIND.HALL_ROOM: return make(roomFloor);
    case KIND.HALL_LIGHT: return make(roomFloor, {[LIGHT_AT]: light});
    case KIND.HALL_TABLE: return make(roomFloor, {1: B("table_dining_oak")});
    case KIND.HALL_CHAIR: return make(roomFloor, {1: B("chair_oak")});
    case KIND.HALL_WALL: return column(pal.floor, pal.wall, 1, last);
    case KIND.HALL_DOOR: return column(pal.floor, pal.wall, DOOR_HEIGHT + 1, last);
    case KIND.HALL_DOOR_HIGH: return column(pal.floor, pal.wall, 1, HIGH_DOOR_FROM - 1);
    case KIND.HALL_CORRIDOR: return make(pal.floor);
    case KIND.HALL_CORRIDOR_LIGHT: return make(pal.floor, {[LIGHT_AT]: light});
    case KIND.HALL_HOLE: return new Uint16Array(STOREY);
    // an upside-down room: its floor is the ceiling of tiles and tubes the player will see over their head, the fittings hang from the carpet above
    case KIND.INV_FLOOR: return make(B("lim_ceiling"));
    case KIND.INV_LIGHT: return make(B("lim_ceiling"), {1: light});
    case KIND.INV_TABLE: return make(B("lim_ceiling"), {[HANG_AT]: B("lim_flip_table_dining_oak")});
    case KIND.INV_CHAIR: return make(B("lim_ceiling"), {[HANG_AT]: B("lim_flip_chair_office_black")});
    case KIND.INV_DESK: return make(B("lim_ceiling"), {[HANG_AT]: B("lim_flip_desk_pc_white")});
    case KIND.INV_SOFA: return make(B("lim_ceiling"), {[HANG_AT]: B("lim_flip_sofa_gray")});
    case KIND.INV_LAMP: return make(B("lim_ceiling"), {[HANG_AT]: B("lim_flip_lamp_floor_white")});
    case KIND.VOID: return new Uint16Array(STOREY);
    case KIND.VOID_WATER: return make(B("stone")).fill(B("water_8"), 1, WATER_DEEP + 1);
    case KIND.VOID_PILE: return new Uint16Array(STOREY).fill(concrete);
    case KIND.VOID_LAMP: return make(B("stone"), {1: light, 2: light});
    case KIND.BRIDGE: return make(grating);
    case KIND.BRIDGE_RAIL: return make(grating, {1: B("fence")});
    case KIND.PYLON: return column(concrete, B("concrete_panel"), 1, last);
    case KIND.PYLON_ALCOVE: return column(concrete, B("concrete_panel"), DOOR_HEIGHT + 1, last);
    case KIND.ISLAND_FLOOR: return make(pal.floor, {[last]: pal.wall}); // a chunk of floor is a floor, a room and a roof: it hangs in the void, one storey thick
    case KIND.ISLAND_WALL: return column(pal.floor, pal.wall, 1, last);
    case KIND.ISLAND_LIGHT: return make(pal.floor, {[last]: pal.wall, [last - 1]: light});
    default: throw new Error(`stacks: no template for cell kind ${kind}`);
  }
}
