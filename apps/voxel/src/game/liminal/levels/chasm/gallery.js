/**
 * The gallery wing: the one building on the Maintenance Chasm's plateau, and the first video's middle third made into rooms.
 *  - the long hall: white walls, hardwood floor, a row of tube lights, a fire door at the north end and the open terrace at the south end,
 *    where the floor stops at the chasm and a catwalk (catwalk.js) starts;
 *  - the window room off the hall: a lone chair, shelves, and a wall of windows over
 *  - the courtyard: an indoor court, 16 blocks lower than the room, roofed in glass, with grass and trees, three storeys of windows round it
 *    like a hotel atrium, and a wide stair down from the window room's door;
 *  - the stair room, and under it the household room: a beige basement with a long stair up, a door to a kitchen, a closet door, and a dark
 *    hallway that ends in a plain door. A fall from the Yellow Rooms lands here;
 *  - the fire exit: a door at the hall's north end, a short concrete stair down, a second door, and a portal to the Yellow Rooms.
 * Coordinates are world x, z and heights relative to the plateau (PLATEAU = the top block of the ground; floors are blocks at that y).
 * Every function is a Command (writes blocks through the column), clipped to the column by the column kit.
 */
import {B, frame} from "../../frame.js";
import {PLATEAU as P} from "./terrain.js";

/** The wing's rectangle [x0, z0, x1, z1] (the column loop asks whether a column touches it). */
export const GALLERY = {rect: [-100, -66, 52, 62]};
/** Floor of the household room (a block's y), and the height of its rooms: open rows between floor and ceiling. */
const PH = P - 12, HOUSE_ROWS = 5;
/** Open rows of the gallery rooms. */
const ROWS = 6;
/** Courtyard: floor block y, the glass roof's y, interior x range and z range, and the spacing of its windows and of the window rows. */
const COURT = {floor: P - 16, roof: P + 28, x: [-91, -35], z: [-50, 10], pitch: 5, rowPitch: 6};
/** Window room (interior) and stair room (interior) ranges. */
const WROOM = {x: [-33, -6], z: [-30, -8]}, BROOM = {x: [6, 22], z: [-30, -8]};
/** The long hall (interior x range, z range). */
const HALL = {x: [-4, 4], z: [-52, 44]};
/** Where the household stair climbs: x range, the z of its first step (north end), steps. */
const HSTAIR = {x: [8, 10], z0: -26, steps: 12};
/** The fire exit's passage: z of the hall's north wall, steps down, and the portal cell's z. */
const FIRE = {wallZ: -53, steps: 6, portalZ: -61};

/**
 * Pure function. Where a portal block of the wing leads: only the fire exit's, to the Yellow Rooms.
 *
 * @example portalAt(0, P - 5, FIRE.portalZ).to // "yellowrooms"
 * @example portalAt(0, P + 1, 0) // null
 */
export function portalAt(x, y, z) {
  return z <= FIRE.portalZ + 1 && z >= FIRE.portalZ - 1 && x >= -2 && x <= 2 ? {to: "yellowrooms", text: "Through the second door the walls turn yellow, and the hum starts."} : null;
}

/** Command. Draws the whole wing into the column. */
export function drawGallery(c) {
  const r = GALLERY.rect, L = frame(c, r, 0);
  /** A box in world x, z and absolute y. */
  const box = (x0, y0, z0, x1, y1, z1, id) => L.box(x0 - r[0], y0, z0 - r[1], x1 - r[0], y1, z1 - r[1], id);
  const set = (x, y, z, id) => L.set(x - r[0], y, z - r[1], id);
  const conc = B("concrete_panel"), plaster = B("plaster_white"), wood = B("parquet_oak"), woodDark = B("parquet_dark"), light = B("lim_fluoro"), glass = B("glass");

  // 1. shells: solid volumes, so the interiors are carved out of them
  box(-6, P - 17, -54, 6, P + 8, 46, conc); // the long hall
  box(-35, P, -32, -5, P + 8, -6, conc); // the window room
  box(5, P - 18, -32, 24, P + 8, -6, conc); // the stair room, and the household under it
  box(-93, P - 17, -52, -34, COURT.roof, 12, conc); // the courtyard
  box(-2, P - 8, -63, 2, P + 4, -52, conc); // the fire exit's passage

  // 2. interiors
  box(HALL.x[0], P + 1, HALL.z[0], HALL.x[1], P + ROWS, HALL.z[1], 0); box(HALL.x[0], P, HALL.z[0], HALL.x[1], P, HALL.z[1], wood);
  for (let z = HALL.z[0] + 4; z < HALL.z[1] - 4; z += 8) box(-1, P + ROWS + 1, z, 1, P + ROWS + 1, z + 1, light); // the tube lights, one per eight blocks
  box(-8, P, 45, 8, P, 54, B("concrete")); box(-8, P + 1, 45, 8, P + 8, 54, 0); // the open terrace at the hall's south end
  box(HALL.x[0] - 1, P + 1, HALL.z[0] - 1, HALL.x[0] - 1, P + ROWS, HALL.z[1], plaster); box(HALL.x[1] + 1, P + 1, HALL.z[0] - 1, HALL.x[1] + 1, P + ROWS, HALL.z[1], plaster); box(HALL.x[0], P + 1, HALL.z[0] - 1, HALL.x[1], P + ROWS, HALL.z[0] - 1, plaster);
  box(WROOM.x[0], P + 1, WROOM.z[0], WROOM.x[1], P + ROWS, WROOM.z[1], 0); box(WROOM.x[0], P, WROOM.z[0], WROOM.x[1], P, WROOM.z[1], woodDark);
  for (let x = WROOM.x[0] + 4; x < WROOM.x[1] - 3; x += 8) for (let z = WROOM.z[0] + 4; z < WROOM.z[1] - 3; z += 8) box(x, P + ROWS + 1, z, x + 1, P + ROWS + 1, z, light);
  box(BROOM.x[0], P + 1, BROOM.z[0], BROOM.x[1], P + ROWS, BROOM.z[1], 0); box(BROOM.x[0], P, BROOM.z[0], BROOM.x[1], P, BROOM.z[1], wood);
  box(BROOM.x[0] + 3, P + ROWS + 1, BROOM.z[0] + 4, BROOM.x[0] + 4, P + ROWS + 1, BROOM.z[0] + 4, light);
  box(WROOM.x[0] - 1, P + 1, WROOM.z[0] - 1, WROOM.x[0] - 1, P + ROWS, WROOM.z[1] + 1, plaster); // walls: the room's shell is already concrete; a skin of plaster inside
  box(COURT.x[0], COURT.floor + 1, COURT.z[0], COURT.x[1], COURT.roof - 1, COURT.z[1], 0);
  box(COURT.x[0], COURT.floor, COURT.z[0], COURT.x[1], COURT.floor, COURT.z[1], B("grass"));
  box(COURT.x[0], COURT.roof, COURT.z[0], COURT.x[1], COURT.roof, COURT.z[1], glass);
  household(box, set, L, r);
  fireExit(box, set, L, r);
  doorways(box);
  windows(box, set, glass);
  courtyard(box, set, c);
  furniture(L, r);
}

/** Command. The openings between the rooms: hall to window room and stair room, window room to the courtyard. */
function doorways(box) {
  box(HALL.x[0] - 2, P + 1, -20, HALL.x[0] - 1, P + 3, -18, 0); // hall to window room (west)
  box(HALL.x[1] + 1, P + 1, -20, HALL.x[1] + 2, P + 3, -18, 0); // hall to stair room (east)
  box(WROOM.x[0] - 1, P + 1, -20, WROOM.x[0], P + 3, -18, 0); // window room to the courtyard stair
}

/** Command. The windows: a long band on the window room's west wall over the courtyard, and rows of windows round the courtyard, three storeys of them. */
function windows(box, set, glass) {
  for (let z = WROOM.z[0] + 1; z <= WROOM.z[1] - 1; z++) if ((z - WROOM.z[0]) % 3 !== 2 && (z < -21 || z > -17)) box(WROOM.x[0] - 1, P + 2, z, WROOM.x[0] - 1, P + 4, z, glass);
  const dim = B("lim_fluoro_dim");
  // the wall plane of each side of the courtyard, and which way the one-block recess behind a window goes (+1: toward higher x or z)
  const sides = [["x", COURT.x[0] - 1, -1], ["x", COURT.x[1] + 1, 1], ["z", COURT.z[0] - 1, -1], ["z", COURT.z[1] + 1, 1]];
  for (const [axis, w, back] of sides) {
    const lo = axis === "x" ? COURT.z[0] : COURT.x[0], hi = axis === "x" ? COURT.z[1] : COURT.x[1];
    const put = (a, y, id, depth = 0) => (axis === "x" ? set(w + back * depth, y, a, id) : set(a, y, w + back * depth, id));
    for (let a = lo + 2; a < hi - 2; a += COURT.pitch) for (let y = COURT.floor + 4; y + 2 < COURT.roof - 1; y += COURT.rowPitch) {
      if (axis === "x" && back === 1 && y < P + 9 && a > WROOM.z[0] - 3 && a < WROOM.z[1] + 3) continue; // the window room's own windows are on this wall
      const lit = ((a * 7 + y * 3) & 7) === 0;
      for (let k = 0; k < 2; k++) for (let h = 0; h < 2; h++) { put(a + k, y + h, glass); put(a + k, y + h, 0, 1); }
      if (lit) put(a, y + 1, dim, 1);
    }
  }
}

/** Command. The courtyard's ground, stair and trees. */
function courtyard(box, set, c) {
  const wood = B("oak_log"), leaves = B("oak_leaves"), gravel = B("gravel");
  box(COURT.x[0] + 6, COURT.floor, -22, COURT.x[1], COURT.floor, -16, gravel); // a path from the foot of the stair
  box(COURT.x[0] + 6, COURT.floor, COURT.z[0] + 6, COURT.x[0] + 7, COURT.floor, COURT.z[1] - 6, gravel);
  for (const [x, z, h] of [[-80, -36, 9], [-64, 2, 11], [-52, -42, 8], [-84, 0, 10]]) { // the trees: a trunk and a ball of leaves
    box(x, COURT.floor + 1, z, x, COURT.floor + h, z, wood);
    c.ball(x, COURT.floor + h + 2, z, 4, leaves, id => id === 0);
  }
  for (let k = 0; k < 16; k++) { // the stair from the window room's door, west along z -20..-18, down to the courtyard floor
    const x = -35 - k, y = P - k;
    box(x, COURT.floor + 1, -20, x, y - 1, -18, B("concrete"));
    box(x, y, -20, x, y, -18, B(`stone_stair_e`));
    box(x, y + 1, -21, x, y + 1, -21, B("lim_rail_x")); box(x, y + 1, -17, x, y + 1, -17, B("lim_rail_x"));
  }
  box(-35, P, -20, -35, P, -18, B("concrete")); // the landing in the doorway
  box(-51, COURT.floor, -20, -51, COURT.floor, -18, gravel);
  for (const [x, z] of [[-60, -30], [-60, -8], [-72, -19]]) set(x, COURT.floor + 1, z, B("bench_oak"));
}

/** Command. The household: the stair room's cellar, its long stair up to the stair room, a kitchen, a closet, a dark hallway and a plain door. */
function household(box, set, L, r) {
  const wall = B("lim_drywall"), floor = B("lim_carpet"), light = B("lim_fluoro"), top = PH + HOUSE_ROWS + 1;
  box(BROOM.x[0], PH, BROOM.z[0], BROOM.x[1], PH, BROOM.z[1], floor);
  box(BROOM.x[0], PH + 1, BROOM.z[0], BROOM.x[1], top - 1, BROOM.z[1], 0);
  box(BROOM.x[0] - 1, PH + 1, BROOM.z[0], BROOM.x[0] - 1, top - 1, BROOM.z[1], wall); box(BROOM.x[1] + 1, PH + 1, BROOM.z[0], BROOM.x[1] + 1, top - 1, BROOM.z[1], wall);
  box(BROOM.x[0], PH + 1, BROOM.z[0] - 1, BROOM.x[1], top - 1, BROOM.z[0] - 1, wall); box(BROOM.x[0], PH + 1, BROOM.z[1] + 1, BROOM.x[1], top - 1, BROOM.z[1] + 1, wall);
  for (const [x, z] of [[10, -14], [18, -14], [14, -24], [14, -10]]) set(x, top, z, light);
  // the stair: step k at z = z0 + k, y = PH + 1 + k, climbing south; air above it up to the stair room
  for (let k = 0; k < HSTAIR.steps; k++) {
    const z = HSTAIR.z0 + k, y = PH + 1 + k;
    box(HSTAIR.x[0], y, z, HSTAIR.x[1], P + ROWS, z, 0);
    box(HSTAIR.x[0], PH + 1, z, HSTAIR.x[1], y - 1, z, B("concrete"));
    box(HSTAIR.x[0], y, z, HSTAIR.x[1], y, z, B("stone_stair_s"));
    set(HSTAIR.x[0] - 1, P + 1, z, B("lim_rail_z")); set(HSTAIR.x[1] + 1, P + 1, z, B("lim_rail_z"));
  }
  // the kitchen: a doorway in the east wall of the room, a room behind with counters, a stove, a fridge
  box(25, PH + 1, -26, 33, PH + HOUSE_ROWS, -12, 0); box(25, PH, -26, 33, PH, -12, B("tile_checker"));
  box(34, PH + 1, -26, 34, top - 1, -12, wall); box(24, PH + 1, -27, 34, top - 1, -27, wall); box(24, PH + 1, -11, 34, top - 1, -11, wall); box(24, top, -27, 34, top, -11, B("concrete"));
  box(23, PH + 1, -20, 24, PH + 3, -19, 0);
  set(29, top, -19, light);
  // the closet: a door in the west wall, a small room behind it
  box(3, PH + 1, -21, 5, PH + 3, -19, 0); box(3, PH, -21, 5, PH, -19, floor); box(2, PH + 1, -22, 2, PH + 3, -18, wall);
  // the dark hallway: north out of the room, three wide, ends in a plain door
  box(13, PH + 1, -60, 15, PH + 3, -31, 0); box(13, PH, -60, 15, PH, -31, floor); box(12, PH + 1, -60, 12, PH + 3, -31, wall); box(16, PH + 1, -60, 16, PH + 3, -31, wall);
  box(13, PH + 4, -60, 15, PH + 4, -31, B("concrete")); box(12, PH + 1, -61, 16, PH + 3, -61, wall);
  L.door("door_oak", 14 - r[0], PH + 1, -61 - r[1], 0);
}

/** Command. The fire exit: a door in the hall's north wall, a short concrete stair down, and a portal at the foot. */
function fireExit(box, set, L, r) {
  const conc = B("concrete"), stair = B("stone_stair_s");
  box(-1, P - FIRE.steps - 1, FIRE.portalZ, 1, P + 3, FIRE.wallZ, 0);
  for (let k = 0; k < FIRE.steps; k++) {
    const z = FIRE.wallZ - 1 - k, y = P - k;
    box(-1, y, z, 1, y, z, stair); box(-1, P - FIRE.steps - 1, z, 1, y - 1, z, conc);
  }
  box(-1, P - FIRE.steps - 1, FIRE.portalZ + 1, 1, P - FIRE.steps, FIRE.portalZ + 1, conc); // the landing, half a step under the last stair
  box(-1, P - FIRE.steps + 1, FIRE.portalZ, 1, P - FIRE.steps + 2, FIRE.portalZ, B("lvl_portal"));
  box(-1, P - FIRE.steps - 1, FIRE.portalZ, 1, P - FIRE.steps, FIRE.portalZ, conc);
  box(0, P + 4, FIRE.portalZ + 4, 0, P + 4, FIRE.portalZ + 4, B("lim_fluoro_dim"));
  set(0, P + 3, FIRE.wallZ + 1, B("lim_exit_sign_x"));
  L.door("door_iron", 0 - r[0], P + 1, FIRE.wallZ - r[1], 0);
}

/** Command. The few things in the rooms: a lone chair by a window, shelves in the window room, two pieces in the household. */
function furniture(L, r) {
  const at = (x, z) => [x - r[0], z - r[1]];
  const chair = at(-31, -14); L.furn("chair_oak", chair[0], P + 1, chair[1], 3);
  for (const x of [-28, -27, -26]) { const s = at(x, -29); L.furn("shelf_cubes_black", s[0], P + 1, s[1], 2); }
  const sofa = at(14, -10); L.furn("sofa_gray", sofa[0], PH + 1, sofa[1], 0);
  const lamp = at(9, -12); L.furn("lamp_floor_black", lamp[0], PH + 1, lamp[1], 0);
  const tbl = at(29, -14); L.furn("table_dining_white", tbl[0], PH + 1, tbl[1], 0);
  const fr = at(33, -24); L.furn("fridge", fr[0], PH + 1, fr[1], 3);
}
