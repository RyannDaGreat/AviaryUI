/**
 * Furnished interiors for the houses of villages, towns and the Lantern City: cottage rooms (home, workshop, library), the upper rooms of town
 * houses and the office floors of the towers. Each function draws into a structure frame (structures/kit.js `makeFrame`) inside a shell the
 * caller already built, and only writes furniture. Colours come from a hash of the frame's position, so a street of houses is not one catalogue page.
 *
 * Interior cells of a house: u from -(hw - 1) to hw - 1, v from 1 to d - 2, the door at v = 0 and u = 0, the back wall at v = d - 1.
 * Local north (-v) looks out of the door, so a piece at facing 0 shows its front to the door.
 */
import {put} from "./place.js";
import {paletteAt, setOf} from "./sets.js";
import {hash3} from "../noise.js";
import {ID} from "../blocks.js";

/** Heights (blocks above the floor block) of the first row of furniture, of things standing on furniture, and of art hung above beds. */
const ROW = 1, ON_TOP = 1, ABOVE_BED = 1;
/** Office chair colours (catalog.js). */
const CHAIR_COLOURS = ["black", "red", "blue", "teal"];
/** Interiors at least this wide (hw) or deep (d) get a second furniture group. */
const WIDE_HW = 3, DEEP_D = 7;
/** In a house narrower than this the sofa reaches the ladder column, (the nightstand stands beside the bed in the next cell), so the cell in front of the ladder foot has to stay open. */
const LADDER_CLEAR_HW = 3;
/** A library cottage gets a scribe's desk when its back row (v) is at least this far from the door; a living room gets one when it is WIDE_HW wide and its seed has no bits of DESK_MASK. */
const LIBRARY_DESK_BACK = 4, DESK_MASK = 3;
/** One office floor in this many has nobody at work (the others have a clerk at a desk). */
const OFFICE_EMPTY_ONE_IN = 3;

/** Pure function. Seed of a frame: its position and the ground level, so every house differs. @example frameSeed({ox: 1, oz: 2}, 60) // a uint32 */
export const frameSeed = (f, L) => hash3(f.ox, L, f.oz, 7821);

/**
 * Command. A desk one row off the back wall with a chair in front of it, at the middle of the room (u 0): the workplace of a scribe. The row behind the
 * desk is left clear (the back wall's shelf there is cleared) so the scribe has room to stand where a clerk would sit.
 */
function scribeDesk(f, y, back, seed, set) {
  f.set(0, y, back, 0); f.set(0, y + ON_TOP, back, 0);
  put(f, 0, y, back - 1, set.desk, 0); put(f, 0, y, back - 2, `chair_office_${CHAIR_COLOURS[(seed >>> 5) & 3]}`, 2);
}

/** Command. Pattern rug pieces on every free cell of an area of one floor row. */
function rug(f, y, u0, v0, u1, v1, key) {
  for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) if (f.get(u, y, v) === 0) put(f, u, y, v, key, 0);
}

/** Command. Curtains on both side windows (v = 2 of the side walls) of a house, one row above the floor row. */
function sideCurtains(f, y, hw, d, curtain) {
  for (const v of d >= 7 ? [2, d - 3] : [Math.floor(d / 2)]) { put(f, -(hw - 1), y + 1, v, `curtain_${curtain}`, 1); put(f, hw - 1, y + 1, v, `curtain_${curtain}`, 3); }
}

/**
 * Command. A sleeping corner: one two-block bed (multiblock kind bed_<colour>, head at the back wall, foot in front), nightstand with a lamp, a picture above.
 *
 * @param {object} f - frame
 * @param {number} y - y of the furniture row
 * @param {number} u - u of the bed
 * @param {number} back - v of the head
 * @param {string} colour - single bed colour
 * @param {object} set - furniture set (sets.js)
 */
function bedCorner(f, y, u, back, colour, set) {
  f.mb(`bed_${colour}`, u, y, back - 1, 0); // part 0 is the foot in front, the head one row back
  put(f, u, y + ABOVE_BED, back, "picture_sea", 0);
  const side = u < 0 ? u + 1 : u - 1;
  put(f, side, y, back, set.night); put(f, side, y + ON_TOP, back, "lamp_table_white");
}

/**
 * Command. The inside of a cottage: variant 0 home (bed, nightstand, bookcase, rug, the crafting bench kept), 1 workshop (bench and kiln kept, stools and shelves added),
 * 2 library (bookshelf blocks kept, armchair, lamp, plants added).
 *
 * @param {object} f - frame (door at v = 0)
 * @param {{L: number, hw: number, d: number, variant: number}} s - house spec (drawHouse)
 */
export function furnishHouse(f, s) {
  const {L, hw, d, variant} = s, y = L + ROW, back = d - 2, left = -(hw - 1), right = hw - 1, seed = frameSeed(f, L);
  const pal = paletteAt(seed >>> 3), set = setOf(pal.wood);
  const bedColour = ["blue", "red", "green", "yellow", "pink", "teal"][(seed >>> 7) % 6];
  if (variant === 0) {
    bedCorner(f, y, left, back, bedColour, set);
    put(f, right, y, back, set.bookcase); put(f, right, y, back - 1, "plant_ficus");
    if (hw >= WIDE_HW) { put(f, right - 1, y, back, set.dresser); put(f, right - 1, y + ON_TOP, back, "lamp_table_coral"); }
    if (d >= DEEP_D) { put(f, left, y, 2, set.dining, 0); put(f, left, y, 3, set.chair, 1); }
    sideCurtains(f, y, hw, d, pal.curtain);
    rug(f, y, 0, 1, 0, Math.min(back - 1, 3), pal.rug);
  } else if (variant === 1) {
    put(f, 0, y, back, "shelf_cubes_oak"); put(f, left, y, 2, "stool_oak");
    if (hw >= WIDE_HW) { put(f, left, y, back - 1, "trunk"); put(f, right, y, 3, "toy_chest"); }
    put(f, 0, y + ON_TOP, back, "lamp_desk");
    if (hw >= 2) f.set(right, y, back, seed & 1 ? ID.anvil : ID.kiln); // a tinker's anvil or a baker's oven (occupations/)
    sideCurtains(f, y, hw, d, "gray");
  } else {
    put(f, left, y, 2, `armchair_${pal.arm}`, 1); put(f, left, y, 3, "lamp_floor_brass");
    put(f, right, y, 2, set.side); put(f, right, y + ON_TOP, 2, "lamp_table_green");
    if (hw >= 2 && back >= LIBRARY_DESK_BACK) scribeDesk(f, y, back, seed, set); // the scribe's desk (occupations/)
    else put(f, 0, y, back - 1, "plant_fern");
    sideCurtains(f, y, hw, d, pal.curtain);
    rug(f, y, -1, 1, 1, 2, pal.rug);
  }
}

/**
 * Command. A bedroom on an upper storey of a town house. The back right cell (hw - 1, d - 2) holds the ladder and stays free.
 *
 * @param {object} f - frame
 * @param {number} floorY - y of the floor block of the storey
 * @param {number} hw - half width
 * @param {number} d - depth
 */
export function furnishUpperRoom(f, floorY, hw, d) {
  const y = floorY + ROW, back = d - 2, left = -(hw - 1), right = hw - 1, seed = frameSeed(f, floorY);
  const pal = paletteAt(seed >>> 3), set = setOf(pal.wood), colour = ["blue", "red", "green", "yellow", "pink", "teal"][(seed >>> 7) % 6];
  bedCorner(f, y, left, back, colour, set);
  put(f, right, y, hw < LADDER_CLEAR_HW ? 1 : back - 1, set.wardrobe, 3);
  if (d >= DEEP_D) { put(f, right, y, 2, set.dresser, 3); put(f, left, y, 2, "plant_bush"); }
  sideCurtains(f, y, hw, d, pal.curtain);
  put(f, 0, y + ROW, back, "clock_dark", 0);
  rug(f, y, -1, 1, 1, 3, pal.rug);
}

/**
 * Command. The ground room of a town house that is not a shop: sofa and chairs, table, bookcase and lamps.
 *
 * @param {object} f - frame
 * @param {number} L - ground y
 * @param {number} hw - half width
 * @param {number} d - depth
 */
export function furnishLiving(f, L, hw, d) {
  const y = L + ROW, back = d - 2, left = -(hw - 1), right = hw - 1, seed = frameSeed(f, L);
  const pal = paletteAt(seed >>> 3), set = setOf(pal.wood);
  f.mb(`loveseat_${pal.sofa}`, left, y, back, 0); // one two-block love seat (it was two end pieces)
  put(f, left, y, back - 1, set.coffee);
  if (hw >= LADDER_CLEAR_HW) put(f, right, y, back - 1, set.bookcase, 3);
  if (hw >= WIDE_HW && back >= LIBRARY_DESK_BACK && !(seed & DESK_MASK)) scribeDesk(f, y, back, seed, set); // a writing desk in some living rooms (occupations/)
  put(f, right, y, 1, "umbrella_stand"); // never at u = 0: that is the cell inside the front door, and a player cannot step over it through a two-high door
  put(f, left, y, 1, "lamp_floor_brass");
  if (hw >= LADDER_CLEAR_HW) put(f, right, y, 2, `armchair_${pal.arm}`, 3);
  sideCurtains(f, y, hw, d, pal.curtain);
  rug(f, y, left, 1, right - 1, Math.min(back - 2, 3), pal.rug);
}

/**
 * Command. An office floor of a tower: desk pods with computers and chairs, filing cabinets, bookcases along the back, plants. The ladder column at u 0
 * along the back wall (the caller's ladder shaft) is left free.
 *
 * @param {object} f - frame centred on the tower
 * @param {number} floorY - y of the floor block of the storey
 * @param {number} inner - half width of the open floor (hw - 1)
 */
export function furnishOffice(f, floorY, inner) {
  const y = floorY + ROW, back = inner, seed = frameSeed(f, floorY), set = setOf(seed & 1 ? "white" : "oak");
  const rows = [-inner + 2, 1];
  for (const v of rows) for (const u of [-inner + 2, inner - 2]) {
    put(f, u, y, v, set.desk, 0); put(f, u, y, v - 1, `chair_office_${CHAIR_COLOURS[(seed >>> 5) & 3]}`, 2);
    put(f, u + 1, y, v, "filing_cabinet");
  }
  if (seed % OFFICE_EMPTY_ONE_IN) { // a clerk stands behind one desk of most floors, at the desk's open side (occupations/)
    const pod = (seed >>> 9) & 3;
    f.spawn("gnome", [-inner + 2, inner - 2][pod & 1], y, rows[pod >> 1] + 1);
  }
  for (let u = -inner; u <= -2; u++) put(f, u, y, back, set.bookcase, 0);
  for (const [u, v] of [[inner, -inner], [-inner, -inner], [inner, back]]) put(f, u, y, v, "plant_ficus");
  put(f, inner, y, 0, "table_round_white"); put(f, inner - 1, y, 0, "stool_white"); put(f, inner, y, 1, "coffee_machine", 0);
  put(f, 0, y, -1, "rug_gray"); put(f, 1, y, -1, "rug_gray");
}
