/**
 * The Library of Ages: a hall of pale brick with a blue shingle roof and shelves of ordinary books. Linking books are rare, so they are not
 * shelf filler: each Age's book rests on a pedestal of its own (ages/bookstand.js) in a niche of the back shelves, framed by the shelves either
 * side, lit by a slit window behind it and a lantern on each side, on a small red cloth. One more book (the first cube world) waits on a pedestal
 * in a front corner. Natural kind "library" (a few near the spawn, rare elsewhere) and forced request kind "library".
 * The hall is drawn in a local frame: u runs east, v runs south, the door is on v = 0.
 */
import {ID} from "../blocks.js";
import {hash3, rng} from "../noise.js";
import {SEA} from "../constants.js";
import {makeFrame, levelTerrain, discTarget, footing, rotateOffset, growRect} from "../structures/kit.js";
import {AGES, LIBRARY_BOOKS, ageById} from "./catalog.js";
import {CUBE_BOOKS} from "../space/worlds.js";

/** Local half width (cells either side of u = 0, walls included) and depth (v = 0 is the door wall, v = DEPTH the back wall). */
const HALF = 7, DEPTH = 12;
/** Wall height above the floor, and how many blocks the roof climbs over one step of the gable (rise per cell from the eave). */
const WALL = 6, ROOF_RISE = 0.6;
/** Plateau radius the hall stands on and the blend back to the natural ground. The hall's far corner is about 9.2 from its centre. */
const PLATEAU = 10, BLEND = 5, CLEAR_ABOVE = 14;
/** The niches in the back shelves: the u of the middle of each (three wide: the pedestal and a shelf column either side of the gaps), one Age's book each. */
const NICHE_US = [-4, 0, 4];
/** Where the books beyond the niches wait, each on its own: local [u, v] (a front corner between the two windows). */
const CORNER_SPOTS = [[-5, 3]];
/** Shelves along the side walls cover v in [SHELF_FROM, SHELF_TO]; windows sit at these v. */
const SHELF_FROM = 6, SHELF_TO = 10, WINDOW_V = [2, 4];
const SALT = 7900;

/**
 * Pure function. Height of the roof surface above the wall top at a local u.
 *
 * @param {number} u - local cell, -HALF..HALF
 * @returns {number} blocks above the wall top, 0 at the eaves and 4 at the ridge
 *
 * @example roofRise(0) // 4
 * @example roofRise(7) // 0
 * @example roofRise(-4) // 1
 */
export const roofRise = u => Math.floor((HALF - Math.abs(u)) * ROOF_RISE);

/** Block keys of a hall: wall, base course, roof shell, ceiling lining. The Library of Ages is pale; the Stacks of Undermere are deep slate. */
export const HALL_THEMES = {
  library: {wall: "chalk_brick", base: "stone_brick", roof: "shingle_blue", lining: "oak_planks"},
  stacks: {wall: "deep_brick", base: "slate_tile", roof: "slate_tile", lining: "oak_planks"},
};

/**
 * Command. Draws the hall in a frame, floor level L (the top ground block).
 *
 * @param {object} f - frame from makeFrame
 * @param {number} L - floor y
 * @param {string[]} books - Age ids: the first ones stand in the back niches, any further ones in the corners
 * @param {string} [themeName] - key of HALL_THEMES
 */
export function drawHall(f, L, books, themeName = "library") {
  const T = Object.fromEntries(Object.entries(HALL_THEMES[themeName]).map(([k, key]) => [k, ID[key]]));
  const wallTop = L + WALL;
  for (let v = 0; v <= DEPTH; v++) for (let u = -HALF; u <= HALF; u++) {
    const edge = Math.abs(u) === HALF || v === 0 || v === DEPTH;
    f.fill(u, L + 1, v, u, L + WALL + 6, v, 0);
    f.set(u, L, v, ID.polished);
    footing(f, u, L, v, T.base); // the frame's set/get take local (u, y, v), which is what footing wants
    if (edge) f.fill(u, L + 1, v, u, wallTop, v, T.wall);
    if (edge) f.set(u, L + 1, v, T.base);
    // the roof: a shell of shingles over a plank ceiling, the gable ends filled up to the roof
    const rise = roofRise(u), roofY = wallTop + 1 + rise, lowest = wallTop + 1 + Math.min(rise, roofRise(Math.abs(u) + 1));
    f.fill(u, lowest, v, u, roofY, v, T.roof);
    if (Math.abs(u) < HALF) f.set(u, roofY - 1, v, T.lining);
    if ((v === 0 || v === DEPTH) && Math.abs(u) < HALF) f.fill(u, wallTop + 1, v, u, roofY - 1, v, T.wall);
  }
  // eave courses at the long sides
  for (const u of [-HALF - 1, HALF + 1]) f.fill(u, wallTop, 0, u, wallTop, DEPTH, T.roof);
  // corner pillars
  for (const [u, v] of [[-HALF, 0], [HALF, 0], [-HALF, DEPTH], [HALF, DEPTH]]) f.fill(u, L + 1, v, u, wallTop, v, ID.pillar);
  // a carpet down the middle
  for (let v = 1; v < DEPTH; v++) for (const u of [-1, 0]) f.set(u, L, v, ID.plaster_red);
  // door: a two-wide opening, three tall, with an arch of polished stone
  for (const u of [-1, 0]) { f.fill(u, L + 1, 0, u, L + 3, 0, 0); f.set(u, L + 4, 0, ID.polished); }
  for (const u of [-2, 1]) f.fill(u, L + 1, 0, u, L + 4, 0, ID.polished);
  f.set(-2, L + 2, -1, ID.lantern); f.set(1, L + 2, -1, ID.lantern);
  // windows on the long walls
  for (const side of [-1, 1]) for (const v of WINDOW_V) f.fill(side * HALF, L + 3, v, side * HALF, L + 4, v, ID.glass_blue);
  // tall windows in the front wall and a round window in each gable
  for (const u of [-5, -4, 3, 4]) f.fill(u, L + 2, 0, u, L + 4, 0, ID.glass_blue);
  for (const v of [0, DEPTH]) for (const [u, y] of [[0, 2], [-1, 1], [1, 1], [0, 1], [-1, 2], [1, 2]]) f.set(u, wallTop + y, v, ID.glass_blue);
  // shelves: along the back wall, and on both sides toward the back
  for (let u = -HALF + 1; u < HALF; u++) f.fill(u, L + 1, DEPTH - 1, u, L + 3, DEPTH - 1, ID.bookshelf);
  for (const side of [-1, 1]) for (let v = SHELF_FROM; v <= SHELF_TO; v++) f.fill(side * (HALF - 1), L + 1, v, side * (HALF - 1), L + 3, v, ID.bookshelf);
  for (const side of [-1, 1]) for (const v of [SHELF_FROM - 1]) f.set(side * (HALF - 1), L + 1, v, ID.lantern);
  // the niches: a gap in the back shelves, the pedestal in it, a slit window in the wall behind, a lantern on the shelves either side, a red cloth in front
  books.slice(0, NICHE_US.length).forEach((id, i) => {
    const u = NICHE_US[i];
    f.fill(u - 1, L + 1, DEPTH - 1, u + 1, L + 3, DEPTH - 1, 0);
    f.set(u, L + 1, DEPTH - 1, ID[`link_book_${id}`]);
    f.fill(u, L + 2, DEPTH, u, L + 4, DEPTH, ID.glass_blue);
    for (const side of [-1, 1]) f.set(u + 2 * side, L + 4, DEPTH - 1, ID.lantern);
    f.set(u, L, DEPTH - 2, ID.plaster_red);
  });
  books.slice(NICHE_US.length).forEach((id, i) => { const [u, v] = CORNER_SPOTS[i]; f.set(u, L + 1, v, ID[`link_book_${id}`]); f.set(u, L, v, ID.plaster_red); });
  f.set(0, L + 1, 2, ID.workbench);
  if (themeName === "library") f.set(3, L + 1, 5, ID.um_book); // the book that leads down to Undermere (vast/undermere/runtime.js)
  f.set(-3, L + 1, 2, ID.crate); f.set(3, L + 1, 2, ID.barrel);
}

/**
 * Query. Plans one library on ground level L. The door faces `rot` quarter turns clockwise from north.
 *
 * @param {object} gen
 * @param {{x: number, z: number, L: number, rot: number}} spec - x, z: the middle of the door wall's outside; L: floor y
 * @returns {{kind: string, rect: number[], parts: object[]}}
 */
export function planLibrary(gen, spec) {
  const {x, z, L, rot} = spec;
  const books = [...LIBRARY_BOOKS.filter(id => AGES.some(a => a.id === id)), ...CUBE_BOOKS.slice(0, CORNER_SPOTS.length).filter(id => ageById(id))]; // the first cube world of the belt (space/worlds.js) waits in a corner; its kiosk leads on to the next
  const [cu, cv] = rotateOffset(0, DEPTH / 2, rot), cx = x + cu, cz = z + cv;
  const rect = growRect([cx, cz, cx, cz], PLATEAU + BLEND);
  const draw = b => {
    levelTerrain(b, discTarget(cx, cz, L, PLATEAU, BLEND), CLEAR_ABOVE);
    drawHall(makeFrame(b, x, z, rot), L, books);
  };
  return {kind: "library", rect, top: L, parts: [{rect, draw}]};
}

/** Natural library: cell size, anchor margin, chance far from the origin and near it, tries, and how far "near the origin" reaches in cells. */
export const LIBRARY = {cell: 112, margin: 30, chance: 0.12, chance_near: 1, tries: 8, near_cells: 1, salt: SALT};
/** Library may stand on land this far above the sea, with ground that differs by at most this much over the footprint. */
const DRY_MARGIN = 3, FLAT_RANGE = 5;

/**
 * Query. Natural library plan for a grid cell, or null. Cells touching the spawn area (the four around the origin) always try.
 *
 * @param {object} gen
 * @param {number} ix
 * @param {number} iz
 * @param {Function} near - near(kindName, rect) lists earlier plans touching a rectangle
 */
export function planNaturalLibrary(gen, ix, iz, near) {
  const o = LIBRARY, rnd = rng(hash3(gen.seed, ix, iz, o.salt));
  const home = ix >= -o.near_cells && ix < o.near_cells && iz >= -o.near_cells && iz < o.near_cells;
  if (rnd() >= (home ? o.chance_near : o.chance)) return null;
  const span = o.cell - 2 * o.margin;
  for (let t = 0; t < o.tries; t++) {
    const x = ix * o.cell + o.margin + Math.floor(rnd() * (span + 1)), z = iz * o.cell + o.margin + Math.floor(rnd() * (span + 1));
    const rot = Math.floor(rnd() * 4);
    const ys = [];
    let wet = false;
    for (let dv = 0; dv <= DEPTH; dv += 4) for (let du = -HALF; du <= HALF; du += 7) {
      const [a, c] = rotateOffset(du, dv, rot), p = gen.profile(x + a, z + c);
      if (p.canF > 0 || p.isl || p.lm) wet = true;
      const y = gen.surfaceY(x + a, z + c);
      if (y < SEA + DRY_MARGIN) wet = true;
      ys.push(y);
    }
    if (wet || Math.max(...ys) - Math.min(...ys) > FLAT_RANGE) continue;
    const plan = planLibrary(gen, {x, z, L: Math.max(...ys), rot});
    const clash = ["village", "tower", "ruin", "city", "town", "road", "farm", "camp", "homestead"].some(k => near(k, growRect(plan.rect, 2)).length);
    if (!clash) return plan;
  }
  return null;
}

/**
 * Query. Plan of a forced request {kind: "library", x, z, rot?}: the hall's door wall stands at (x, z) on the ground there.
 *
 * @param {object} gen
 * @param {{x: number, z: number, rot?: number}} req
 * @param {number} L - ground level at (x, z)
 */
export const forcedLibrary = (gen, req, L) => planLibrary(gen, {x: req.x, z: req.z, L, rot: req.rot ?? 0});
