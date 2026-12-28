/**
 * Where a bookshelf stands decides what it holds: a house keeps a few household books, a library keeps many, a study keeps lore, a school keeps textbooks.
 * World generation is not touched (nothing marks a shelf with its place), so the place is read from the blocks round the shelf when the shelf is first
 * opened or broken: how many shelves stand together, and a few telltale blocks. The result is a pure function of the world's blocks, so the same shelf
 * always has the same place until someone rebuilds the room.
 */
import {ID} from "../blocks.js";

/** Blocks counted round a shelf (a cube this many blocks each way) to tell a library from a lone shelf. */
export const CROWD_RADIUS = 5;
/** Shelves in that cube from which the room is a library. */
export const LIBRARY_SHELVES = 10;

/** Block ids that are shelves of books. */
const SHELF_IDS = new Set([ID.bookshelf, ID.tome_shelf]);
/** Block ids of a classroom: the kids' tables of the Silo's Schoolrooms (every facing is its own id: "kids_table", "kids_table@1", ...). */
const SCHOOL_IDS = new Set(Object.keys(ID).filter(k => k.startsWith("kids_table")).map(k => ID[k]));
/** Block ids of a wizard's or scholar's study: a cauldron, a journal stand. */
const STUDY_IDS = new Set([ID.cauldron, ID.journal_stand]);

/**
 * Pure function. The place of a shelf from what was found round it.
 *
 * @param {{kind: string, crowd: number, school: boolean, study: boolean}} seen - `kind` the shelf's block key; `crowd` shelves within CROWD_RADIUS (itself included); `school`/`study` a telltale block within CROWD_RADIUS
 * @returns {"library"|"school"|"study"|"house"}
 *
 * @example placeOf({kind: "bookshelf", crowd: 30, school: false, study: false}) // "library"
 * @example placeOf({kind: "bookshelf", crowd: 2, school: true, study: false}) // "school"
 * @example placeOf({kind: "tome_shelf", crowd: 3, school: false, study: false}) // "study"
 * @example placeOf({kind: "bookshelf", crowd: 1, school: false, study: false}) // "house"
 */
export function placeOf({kind, crowd, school, study}) {
  if (school) return "school";
  if (crowd >= LIBRARY_SHELVES) return "library";
  if (kind === "tome_shelf" || study) return "study";
  return "house";
}

/**
 * Query. Looks at the blocks round a shelf and says what place it is in.
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world
 * @param {number} x @param {number} y @param {number} z - the shelf's block
 * @param {string} kind - the shelf's block key ("bookshelf" or "tome_shelf")
 * @returns {"library"|"school"|"study"|"house"}
 * @example shelfPlaceAt(world, 10, 40, 10, "bookshelf") // "library" in the Library of Ages
 */
export function shelfPlaceAt(world, x, y, z, kind) {
  let crowd = 0, school = false, study = false;
  for (let dy = -CROWD_RADIUS; dy <= CROWD_RADIUS; dy++) for (let dz = -CROWD_RADIUS; dz <= CROWD_RADIUS; dz++) for (let dx = -CROWD_RADIUS; dx <= CROWD_RADIUS; dx++) {
    const id = world.getBlock(x + dx, y + dy, z + dz);
    if (SHELF_IDS.has(id)) crowd++;
    else if (SCHOOL_IDS.has(id)) school = true;
    else if (STUDY_IDS.has(id)) study = true;
  }
  return placeOf({kind, crowd, school, study});
}
