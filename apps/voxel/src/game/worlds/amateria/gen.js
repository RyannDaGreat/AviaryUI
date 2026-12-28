/**
 * Column generator of Amateria (runs in the world workers and on the main thread): the sea, the hexagon rocks, the walkways on piles, the
 * Spindle, the three machine islets, the Far Light and the orb track with its stilts. Everything is drawn per column and clipped, so the
 * same code builds every column. The big ride's track depends on the seed (which branch is true at each fork), so the generator builds it
 * once and sorts its blocks into columns.
 */
import {makeColumn} from "../../ages/kit.js";
import {B, placeNotes} from "../../ages/gen/common.js";
import {hash3, rand01} from "../../noise.js";
import {SEA_Y, FLOOR_Y, DECK_Y, AM_BIOME, ISLAND, TOWER, ISLETS, FAR_LIGHT, ARRIVAL, AMATERIA_AGE, DIAL_AT} from "./age.js";
import {hexCell, cellRoll, isSeam, islandTop} from "./hex.js";
import {buildRide, railCells, stiltSpots} from "./track.js";
import {rampKey} from "./ramp.js";
import {puzzleSeeds} from "./puzzles.js";
import {stairSteps, tierAt, doorCells, HOLE_FROM, hasRail} from "./tower.js";
import {drawMachine} from "./machines.js";

/** The machine islets are round rocks: radius of the flat top, and how far the rim reaches (ISLETS.r). */
const ISLET_FLAT = 10;
/** The Far Light's rock: the flat top's radius. */
const FAR_FLAT = 6;
/** Sea stacks (rock towers far out): grid size, how far from the middle they start (past the Far Light and the track), and their height range. */
const STACK_GRID = 48, STACK_FROM = 215, STACK_SHARE = 0.34, STACK_MIN = 52, STACK_RANGE = 28;
/** The deck's walkways: inclusive cell rectangles at DECK_Y (the pier, the landing and the boardwalks to the three rocks and the Far Light). */
export const WALKS = [
  {x0: -2, x1: 2, z0: 15, z1: 79}, {x0: -5, x1: 5, z0: 79, z1: 89},
  {x0: -2, x1: 2, z0: -96, z1: -15}, {x0: 15, x1: 96, z0: -2, z1: 2}, {x0: -96, x1: -15, z0: -2, z1: 2},
  // the way to the Far Light leaves the west rock by its north side (the Tumble Board's wall fills the west side), runs west and then north
  {x0: -107, x1: -103, z0: -20, z1: -8}, {x0: -152, x1: -103, z0: -22, z1: -18}, {x0: -152, x1: -148, z0: -91, z1: -18},
];
/** A pile under the deck stands at the walkway's edge every this many blocks, a lantern on the fence every second pile. */
const PILE_EVERY = 6, LANTERN_EVERY = 12;
/** The stilts of the track are not drawn this close to the tower's axis (they would stand in its rooms). */
const STILT_CLEAR = 12;
/** The gong stands on the plaza south of the tower's door, across the path from the plaque. */
const GONG_AT = [-3, DECK_Y + 1, 12];
/** A stilt shorter than this is left out (the rail is nearly on the ground). */
const STILT_MIN = 3;

/**
 * Pure function. Whether a cell is on a walkway.
 *
 * @example inWalk(0, 40) // true
 * @example inWalk(30, 30) // false
 */
export const inWalk = (x, z) => WALKS.some(w => x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1);

/**
 * Pure function. Top block y of a sea stack at a cell, or -1: a hexagon tower on a coarse grid, far from the middle.
 *
 * @param {number} seed @param {number} x @param {number} z
 * @returns {number}
 * @example stackTop(1, 0, 0) // -1 (the middle is not far out)
 */
export function stackTop(seed, x, z) {
  const gx = Math.floor(x / STACK_GRID), gz = Math.floor(z / STACK_GRID), h = hash3(seed, gx, 77, gz), roll = k => rand01(hash3(h, k, 5, 9));
  if (roll(0) > STACK_SHARE) return -1;
  const cx = gx * STACK_GRID + 8 + roll(1) * (STACK_GRID - 16), cz = gz * STACK_GRID + 8 + roll(2) * (STACK_GRID - 16);
  if (Math.hypot(cx, cz) < STACK_FROM) return -1;
  const r = 4 + roll(3) * 5, base = STACK_MIN + roll(4) * STACK_RANGE, cell = hexCell(x, z), dc = Math.hypot(cell.cx - cx, cell.cz - cz);
  return dc > r ? -1 : Math.floor(base) - Math.floor(dc / r * 8) - Math.floor(cellRoll(seed, cell.q, cell.r) * 3);
}

/**
 * Query (reads the generator). Builds Amateria's generator for a seed.
 *
 * @param {number} seed - the world's integer seed
 * @returns {{column: Function, surfaceY: Function, ride: object, route: number[], seeds: object, seed: number, groundTop: Function}}
 */
export function amateriaGenerator(seed) {
  const seeds = puzzleSeeds(seed), {route} = seeds, ride = buildRide(route), buckets = bucketTrack(ride);
  const isle = (o, plateau) => ({x: o.x, z: o.z, r: o.r, plateau});
  const isles = [isle(ISLETS.weighbridge, ISLET_FLAT), isle(ISLETS.chime, ISLET_FLAT), isle(ISLETS.tumble, ISLET_FLAT), isle(FAR_LIGHT, FAR_FLAT)];
  /** Query. The top block y of the ground at a cell (-1: open sea). */
  function groundTop(x, z) {
    let g = islandTop(seed, ISLAND, x, z, DECK_Y, SEA_Y);
    for (const i of isles) if (Math.abs(x - i.x) < i.r + 16 && Math.abs(z - i.z) < i.r + 16) g = Math.max(g, islandTop(seed, i, x, z, DECK_Y, SEA_Y));
    return Math.max(g, Math.hypot(x, z) > STACK_FROM - 10 ? stackTop(seed, x, z) : -1);
  }
  /** Query. Whether a cell is level with the deck (a walkway or ground as high as the deck). */
  const level = (x, z) => inWalk(x, z) || groundTop(x, z) >= DECK_Y;

  function column(cx, cz) {
    const c = makeColumn(cx, cz);
    drawSea(c);
    for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
      const g = groundTop(x, z);
      if (g >= 0) drawGround(c, seed, x, z, g);
      if (inWalk(x, z) && g < DECK_Y) drawDeck(c, x, z, g, level);
    }
    if (c.hits(-14, -14, 14, 14)) drawTower(c);
    drawLanding(c);
    for (const name of Object.keys(ISLETS)) if (c.hits(ISLETS[name].x - 14, ISLETS[name].z - 14, ISLETS[name].x + 14, ISLETS[name].z + 14)) drawMachine(c, name, seed);
    if (c.hits(FAR_LIGHT.x - 6, FAR_LIGHT.z - 6, FAR_LIGHT.x + 6, FAR_LIGHT.z + 6)) drawFarLight(c);
    drawTrack(c, buckets.get(`${cx},${cz}`), groundTop);
    placeNotes(c, AMATERIA_AGE.notes);
    c.biomes.fill(AM_BIOME);
    return c.finish();
  }
  return {column, surfaceY: (x, z) => Math.max(groundTop(x, z), inWalk(x, z) ? DECK_Y : SEA_Y), ride, route, seeds, seed, groundTop};
}

/**
 * Command. Sorts the track's rail cells and the stilt spots of the whole ride (the true route and the six dead ends) into columns.
 *
 * @param {object} ride - from buildRide
 * @returns {Map<string, {rails: object[], stilts: object[]}>} by "cx,cz"
 */
function bucketTrack(ride) {
  const map = new Map(), at = (x, z) => { const k = `${x >> 4},${z >> 4}`; if (!map.has(k)) map.set(k, {rails: [], stilts: []}); return map.get(k); };
  const paths = [ride.path, ...ride.stubs];
  for (const p of paths) {
    for (const r of railCells(p)) at(r.x, r.z).rails.push(r);
    for (const s of stiltSpots(p)) at(s.x, s.z).stilts.push(s);
  }
  return map;
}

/** Command. The sea floor, the water over it. */
function drawSea(c) {
  c.box(c.x0, 0, c.z0, c.x1, FLOOR_Y - 1, c.z1, B("stone"));
  c.box(c.x0, FLOOR_Y, c.z0, c.x1, FLOOR_Y, c.z1, B("gravel"));
  c.box(c.x0, FLOOR_Y + 1, c.z0, c.x1, SEA_Y, c.z1, B("water_8"));
}

/** Command. One rock cell: basalt with a dark seam round each hexagon, a plaza of bricks round the tower and the pier's start. */
function drawGround(c, seed, x, z, g) {
  const {q, r} = hexCell(x, z), roll = cellRoll(seed, q, r);
  const plaza = g === DECK_Y && Math.hypot(x - ISLAND.x, z - ISLAND.z) <= ISLAND.plateau - 3;
  const top = plaza ? (roll < 0.25 ? "mossy_brick" : "stone_brick") : isSeam(x, z) ? "slate" : roll > 0.84 ? "mossstone" : "basalt";
  c.layers(x, z, FLOOR_Y + 1, g, [[B(top), 1], [B("basalt"), 40]]);
}

/** The deck's planks are mostly oak; every this many cells' worth of hash picks a darker or a paler board, so a walkway is not one flat colour. */
const PLANK_DARK_SHARE = 0.16, PLANK_PALE_SHARE = 0.12;

/**
 * Pure function. The plank of a deck cell: oak, with scattered darker (bog) and paler (pine) boards.
 *
 * @param {number} x @param {number} z
 * @returns {string} block key
 * @example plankAt(0, 0) // "oak_planks", "bog_planks" or "pine_planks" (the same one every time)
 */
export function plankAt(x, z) {
  const roll = rand01(hash3(x, 31, 7, z));
  return roll < PLANK_DARK_SHARE ? "bog_planks" : roll > 1 - PLANK_PALE_SHARE ? "pine_planks" : "oak_planks";
}

/** Command. A deck cell on piles: planks, fences on the edge cells, a lantern on some, and the pile under it. */
function drawDeck(c, x, z, g, level) {
  c.set(x, DECK_Y, z, B(plankAt(x, z)));
  const edge = !level(x + 1, z) || !level(x - 1, z) || !level(x, z + 1) || !level(x, z - 1);
  if (!edge) return;
  c.set(x, DECK_Y + 1, z, B("fence"));
  const along = (x + z + 4096) % LANTERN_EVERY;
  if (along === 0) c.set(x, DECK_Y + 2, z, B("lantern_paper_red"));
  if (along === LANTERN_EVERY / 2) c.set(x, DECK_Y + 2, z, B("amt_chimes")); // a chime stand between two lanterns: it rings when you walk past
  if ((x + z + 4096) % PILE_EVERY === 0) c.box(x, Math.max(g, FLOOR_Y) + 1, z, x, DECK_Y - 1, z, B("redwood_log"));
}

/** Command. The landing at the end of the pier: the lectern with the way home and the first note. */
function drawLanding(c) {
  const [lx, ly, lz] = ARRIVAL.lectern;
  c.set(lx, ly, lz, B("link_book_home"));
  c.set(GONG_AT[0], GONG_AT[1], GONG_AT[2], B("amt_gong")); // the plaza's gong, opposite the plaque by the door (the plaque stands at x = 3)
  // two gold posts with lanterns mark where the pier meets the deck
  for (const sx of [-4, 4]) { c.box(sx, DECK_Y + 1, 88, sx, DECK_Y + 3, 88, B("amt_lacquer")); c.set(sx, DECK_Y + 4, 88, B("lantern_paper_warm")); }
}

/**
 * Command. The Spindle: five pagoda tiers, each a red wall with windows and a shingle roof with an eave, the stair inside, the spindle in
 * the middle, the three sealed doors, and the cupola (floor, glass walls, a switchboard of three dials, the cradle and the lamp) under a
 * lightning rod.
 */
function drawTower(c) {
  const {x: tx, z: tz} = TOWER, steps = (x, z) => stairSteps(x, z);
  TOWER.tiers.forEach((R, k) => {
    const t = tierAt(k), inner = k < 4 ? TOWER.tiers[k + 1] - 1 : 0;
    c.ring(tx, tz, R - 1, R, t.y0, t.y1, B("plaster_red"));
    c.ring(tx, tz, R - 1, R, t.y1, t.y1, B("amt_gold")); // a gold band under the roof
    // timber posts between the windows: eight lacquered pillars the height of the wall, so a tier is a frame with plaster between it, not a plain red tube
    for (let a = 0; a < 8; a++) {
      const px = Math.round(tx + Math.cos((a + 0.5) * Math.PI / 4) * (R - 0.5)), pz = Math.round(tz + Math.sin((a + 0.5) * Math.PI / 4) * (R - 0.5));
      for (let y = t.y0; y <= t.y1; y++) if (c.get(px, y, pz) > 0) c.set(px, y, pz, B("amt_lacquer"));
    }
    if (k === 0) c.ring(tx, tz, R - 1, R, t.y0, t.y0, B("stone_brick")); // a stone footing under the first tier (the door's seals overwrite it)
    // windows: three cells high on eight sides
    for (let a = 0; a < 8; a++) {
      const px = Math.round(tx + Math.cos(a * Math.PI / 4) * (R - 0.5)), pz = Math.round(tz + Math.sin(a * Math.PI / 4) * (R - 0.5));
      for (let h = 3; h <= 5; h++) if (c.get(px, t.y0 + h, pz) > 0) c.set(px, t.y0 + h, pz, B("glass"));
    }
    // the roof: a flat red ring with a slab eave and a lantern hanging at the corners
    c.ring(tx, tz, inner, R + 0.2, t.roof, t.roof, B("shingle_red"));
    c.ring(tx, tz, R + 0.2, R + 1.9, t.roof, t.roof, B("shingle_red_slab"));
  });
  // the cupola floor, its hole over the last stretch of the stair, and the stair itself
  const floorY = TOWER.cupolaFloor;
  c.disc(tx, tz, TOWER.tiers[4], floorY, floorY, B("oak_planks"));
  for (let z = Math.max(c.z0, tz - 8); z <= Math.min(c.z1, tz + 8); z++) for (let x = Math.max(c.x0, tx - 8); x <= Math.min(c.x1, tx + 8); x++) {
    for (const s of steps(x, z)) {
      if (s.j >= HOLE_FROM) c.set(x, floorY, z, 0);
      c.set(x, s.y, z, B(s.full ? "oak_planks" : "oak_planks_slab"));
      if (hasRail(x, z, s.j)) c.set(x, s.y + 1, z, B("fence"));
    }
  }
  // the spindle: a lacquered column with gold bands from the floor to the cupola
  c.disc(tx, tz, 1.4, TOWER.floor + 1, floorY - 1, B("amt_lacquer"));
  for (let y = TOWER.floor + 4; y < floorY; y += 6) c.disc(tx, tz, 1.6, y, y, B("amt_gold"));
  // the door: three seals, one for each machine
  for (const d of doorCells()) c.set(d.x, d.y, d.z, B("amt_seal"));
  drawCupola(c);
}

/** Command. The cupola's walls, roof, rod and its furniture. */
function drawCupola(c) {
  const {x: tx, z: tz, cupolaFloor: f, cupolaR: R} = TOWER, ox = tx, oz = tz;
  c.ring(ox, oz, R - 1, R, f + 1, f + 5, B("glass"));
  for (let a = 0; a < 12; a++) { const px = Math.round(ox + Math.cos(a * Math.PI / 6) * (R - 0.5)), pz = Math.round(oz + Math.sin(a * Math.PI / 6) * (R - 0.5)); c.box(px, f + 1, pz, px, f + 5, pz, B("amt_lacquer")); }
  c.ring(ox, oz, R - 1, R, f + 5, f + 5, B("amt_gold"));
  c.box(-1, f + 1, 5, 1, f + 4, 8, 0); // the arch the track leaves by
  // the pagoda roof: shrinking shells
  for (let k = 0; k < 9; k++) { const r = 9 - k, y = f + 6 + k; c.ring(ox, oz, Math.max(0, r - 1.4), r, y, y, B(k === 0 ? "shingle_red_slab" : "shingle_red")); }
  c.disc(ox, oz, 1, f + 14, f + 14, B("amt_gold"));
  c.box(tx, f + 15, tz, tx, TOWER.rodTop, tz, B("amt_gold"));
  // the switchboard, the cradle and the lamp
  DIAL_AT.forEach(([dx, dz]) => c.set(tx + dx, f + 1, tz + dz, B("amt_dial_s")));
  c.box(-1, f, -1, 1, f, 1, B("amt_cradle"));
  c.set(2, f + 1, -1, B("amt_ride_lamp_off")); // dark until the three machines are done (runtime.js refreshLamp)
  c.set(tx + 4, f + 1, tz + 3, B("lantern_paper_blue"));
}

/** Command. The Far Light: a small red pagoda on its rock with a sealed door, the vault and the book home, and a lamp room. */
function drawFarLight(c) {
  const {x, z} = FAR_LIGHT, y0 = DECK_Y + 1;
  c.box(x - 3, y0, z - 3, x + 3, y0 + 5, z + 3, B("plaster_red"));
  for (const [sx, sz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) c.box(x + sx, y0, z + sz, x + sx, y0 + 5, z + sz, B("amt_lacquer")); // lacquered corner posts
  c.box(x - 3, y0, z - 3, x + 3, y0, z + 3, B("stone_brick")); // a stone footing
  c.box(x - 2, y0, z - 2, x + 2, y0 + 4, z + 2, 0); // the room: five by five, five high
  c.box(x - 3, y0 + 2, z - 1, x - 3, y0 + 3, z + 1, B("glass")); c.box(x + 3, y0 + 2, z - 1, x + 3, y0 + 3, z + 1, B("glass"));
  c.box(x, y0, z + 3, x, y0 + 2, z + 3, B("amt_seal"));
  // the roof is four shrinking layers with a gold finial and the lamp on the top
  for (let k = 0; k < 4; k++) c.box(x - 4 + k, y0 + 6 + k, z - 4 + k, x + 4 - k, y0 + 6 + k, z + 4 - k, B("shingle_red"));
  c.set(x, y0 + 10, z, B("amt_gold")); c.set(x, y0 + 11, z, B("lantern_paper_warm")); c.set(x, y0 + 4, z, B("lantern_paper_warm"));
  // inside: the vault and the book home (the note stand in the middle of the back wall comes from the notes)
  c.set(x - 2, y0, z - 2, B("vault_chest")); c.set(x + 2, y0, z - 2, B("link_book_home"));
}

/** Command. The track's rails (a groove along x or z) and the stilts that carry them down to the rock or the sea floor. */
function drawTrack(c, bucket, groundTop) {
  if (!bucket) return;
  for (const s of bucket.stilts) { // stilts first: a stilt of an upper turn of the helix passes through the rail of a lower one, and the rail wins
    if (Math.hypot(s.x, s.z) < STILT_CLEAR || inWalk(s.x, s.z)) continue;
    const g = Math.max(groundTop(s.x, s.z), FLOOR_Y);
    if (s.y - 1 - g >= STILT_MIN) c.box(s.x, g + 1, s.z, s.x, s.y - 1, s.z, B("redwood_log"));
  }
  for (const r of bucket.rails) c.set(r.x, r.y, r.z, B(rampKey(r.axis, r.a, r.b)));
}

