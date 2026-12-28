/**
 * The district halls of Undermere, one silhouette each (design rule 8): the Stacks (a long hall under a stepped glass dome, with the count
 * wall), Inkworks (vats on a cantilever), Measure Hall (brass rings over the roof), Lampwrights (a chimney with a glowing mouth), Haulers (a
 * warehouse with a wide door; their gantry stands on the quay), Quarry Hall (a stepped pit under a winch frame), the Fen's granary (tall,
 * empty). Each is drawn in a local frame whose front (v = 0) faces the lake; L is the floor y. Damage follows the district's order of
 * leaving (plan.js DISTRICTS). Every door carries the creed over it: flame, and the sky shut.
 */
import {ID} from "../../blocks.js";
import {makeFrame, turnFacing} from "../../structures/kit.js";
import {furnKey} from "../../furniture/blockdefs.js";
import {AGES, LIBRARY_BOOKS} from "../../ages/catalog.js";
import {d8} from "../kit.js";
import {DISTRICTS, STACKS_SIZE, HALL_SIZE, roll, FLOOR} from "./plan.js";

/** Wall heights (blocks over the floor) of the Stacks and of the other halls. */
const STACKS_WALL = 10, HALL_WALL = 7;
/** Damage: each point widens the hole where a hall's roof fell in (octagon radius, blocks) and takes this share of its wall tops. */
const COLLAPSE_PER_DAMAGE = 1.2, WALL_LOSS = 0.08;
/** A pillar in the walls every this many blocks. */
const PILLAR_STEP = 6;
/** The Stacks: the dome's middle (local v), its octagon radius at the base, the ring of Age lecterns (octagon radius), the gallery height and width, the lived-in room's corner. */
const DOME_V = 20, DOME_R = 10, LECTERN_R = 6, GALLERY_Y = 5, ROOM = {u: 6, v: 33};
/** Depth of each dome ring (octagon distance): two, so a layer and the one over it share a block and the dome is one piece. */
const DOME_RING = 2;
/** Inkworks: the vats' local u, their octagon radius and height, the cantilever deck's reach in front of the hall. */
const VAT_U = [-6, 0, 6], VAT_R = 2, VAT_TALL = 5, DECK_REACH = 8;
/** How far under the hall floor the deck's legs may reach for ground (the terrace in front is one terrace rise lower, plus margin). */
const DECK_LEGS = 8;
/** Measure Hall: the armillary's octagon radius, its middle's height over the roof, and each ring's band (octagon distance): wide enough that its slant sides join face to face. */
const RING_R = 6, RING_LIFT = 8, RING_BAND = 1.5;
/** Lampwrights: the chimney's place (local u, v), octagon radius and height over the floor. */
const CHIMNEY = {u: 6, v: 16, r: 3, tall: 36};
/** Quarry Hall: the pit's middle (local v), its depth (one step per ring) and the winch frame's height. */
const PIT_V = 11, PIT_DEPTH = 9, WINCH_TALL = 10;

/**
 * Command. Draws one hall (plan.js layout `halls` row) in the writer.
 *
 * @param {object} w - column writer
 * @param {{type: string, x: number, z: number, rot: number, L: number, sector: number}} h
 */
export function drawHall(w, h) {
  const f = makeFrame(w, h.x, h.z, h.rot), damage = DISTRICTS[h.sector].damage, seed = h.x * 31 + h.z;
  ({stacks: drawStacks, inkworks: drawInkworks, measure: drawMeasure, lampwrights: drawLampwrights, haulers: drawHaulers, quarry: drawQuarry, granary: drawGranary})[h.type](f, h.L, damage, seed);
}

/**
 * Command. The shell every hall shares: a foundation down to the terrace below, a polished floor, deep brick walls with pillars, a slate roof,
 * a door two wide and three tall in the middle of the front, windows; then the damage (one hole where the roof fell in, inside an edge that
 * always stands so the rest of the roof is one piece; broken wall tops; rubble).
 */
function shell(f, L, [half, depth], wall, damage, seed, door = 1) {
  const hole = {u: Math.round((roll(seed, 0, 0, 4, 24) * 2 - 1) * (half - 2)), v: 2 + Math.floor(roll(seed, 0, 1, 4, 24) * (depth - 3)), r: damage * COLLAPSE_PER_DAMAGE};
  for (let v = 0; v <= depth; v++) for (let u = -half; u <= half; u++) {
    const edge = Math.abs(u) === half || v === 0 || v === depth, pillar = edge && (Math.abs(u) % PILLAR_STEP === 0 || v % PILLAR_STEP === 0) && (Math.abs(u) === half || v === 0 || v === depth);
    f.fill(u, L + 1, v, u, L + wall + 2, v, 0);
    f.fill(u, FLOOR, v, u, L - 1, v, ID.deepstone, id => id === 0);
    f.set(u, L, v, ID.polished);
    if (edge) {
      const broken = roll(seed, u, v, 1, 21) < damage * WALL_LOSS, top = broken ? L + 2 + Math.floor(roll(seed, u, v, 2, 22) * (wall - 2)) : L + wall;
      f.fill(u, L + 1, v, u, top, v, pillar ? ID.pillar : ID.deep_brick);
    } else if (damage && roll(seed, u, v, 3, 23) < damage * WALL_LOSS) f.set(u, L + 1, v, ID.rubble);
    if (edge || d8(u - hole.u, v - hole.v) > hole.r) f.set(u, L + wall + 1, v, ID.slate_tile);
  }
  for (let u = -door; u < door; u++) f.fill(u, L + 1, 0, u, L + 3, 0, 0);
  f.set(-1, L + 4, 0, ID.um_word_flame); f.set(0, L + 4, 0, ID.um_word_shut);
  for (let v = 3; v < depth - 1; v += 4) for (const u of [-half, half]) f.fill(u, L + 3, v, u, L + 4, v, ID.glass);
}

/** Command. A piece of furniture at local (u, y, v) facing local facing lf. */
const furn = (f, key, u, y, v, lf) => f.set(u, y, v, ID[furnKey(key, turnFacing(lf, f.rot))]);

/**
 * Command. The Stacks: the long hall of books under a stepped glass dome. Shelves and an oak gallery on both long walls, a lectern for every
 * Age in a ring under the dome and an empty one in the middle (the player's own page, for later), the lived-in room in a back corner, and on
 * the porch three reading stands and the door that opens when three books from three Ages lie on them (the book lock).
 */
function drawStacks(f, L, damage, seed) {
  const [half, depth] = STACKS_SIZE, top = L + STACKS_WALL;
  shell(f, L, STACKS_SIZE, STACKS_WALL, damage, seed);
  // the stepped glass dome: rings two deep shrinking one block per layer (each rests on the inner half of the one below), deep brick ribs on the axes and diagonals
  for (let i = 0; i <= DOME_R; i++) {
    const r = DOME_R - i, y = top + 1 + i;
    for (let v = DOME_V - DOME_R; v <= DOME_V + DOME_R; v++) for (let u = -DOME_R; u <= DOME_R; u++) {
      const du = u, dv = v - DOME_V, d = d8(du, dv);
      if (d <= r - DOME_RING) { f.set(u, y, v, 0); continue; } // inside the dome: open up to the glass
      if (d > r) continue;
      const rib = du === 0 || dv === 0 || Math.abs(du) === Math.abs(dv);
      f.set(u, y, v, rib ? ID.deep_brick : ID.glass);
    }
  }
  // shelves and the gallery: the shelves run up through the gallery floor, which rests on them and runs on past the pillars
  for (let v = 2; v < depth - 1; v++) for (const s of [-1, 1]) {
    const u = s * (half - 1);
    if (v % PILLAR_STEP !== 0) {
      f.fill(u, L + 1, v, u, L + GALLERY_Y - 1, v, v % 2 ? ID.bookshelf : ID.tome_shelf);
      f.fill(u, L + GALLERY_Y, v, u, L + GALLERY_Y + 3, v, ID.bookshelf);
    }
    f.set(u - s, L + GALLERY_Y, v, ID.oak_planks); f.set(u - 2 * s, L + GALLERY_Y, v, ID.oak_planks);
    f.set(u - 2 * s, L + GALLERY_Y + 1, v, ID.fence);
  }
  for (const s of [-1, 1]) f.fill(s * (half - 2), L + 1, depth - 2, s * (half - 2), L + GALLERY_Y, depth - 2, ID[`ladder_${"nesw"[turnFacing(s < 0 ? 1 : 3, f.rot)]}`]); // against the shelf wall, up to the gallery
  // the books of the first three Ages on pedestals round the dome's middle (the rest of the Ages are reached by the book hidden in the one before), the empty stand in the middle
  const ring = AGES.filter(a => LIBRARY_BOOKS.includes(a.id));
  ring.forEach((a, i) => {
    const t = i / ring.length * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), k = LECTERN_R / d8(c, s);
    f.set(Math.round(c * k), L + 1, DOME_V + Math.round(s * k), ID[`link_book_${a.id}`]);
  });
  f.set(0, L + 1, DOME_V, ID.journal_stand);
  for (let v = 1; v < depth; v++) for (const u of [-1, 0]) if (Math.abs(v - DOME_V) > LECTERN_R + 1) f.set(u, L, v, ID.plaster_red);
  // the lived-in room: a desk with a half-written page, a cot, a crate, and the one warm lamp in the Stacks
  const {u: ru, v: rv} = ROOM;
  f.fill(ru, L + 1, rv, half - 1, L + 4, rv, ID.deep_brick);
  f.fill(ru, L + 1, rv, ru, L + 4, depth - 1, ID.deep_brick);
  f.fill(ru, L + 1, rv + 2, ru, L + 3, rv + 2, 0);
  furn(f, "desk_oak", ru + 3, L + 1, depth - 2, 0);
  f.set(ru + 2, L + 1, depth - 2, ID.table_dining_oak); // Wenna's half-written page lies on it (plan.js letters)
  f.set(half - 2, L + 1, rv + 1, ID.cot); f.set(half - 2, L + 1, depth - 1, ID.crate);
  f.set(ru + 2, L + 1, rv + 1, ID.lantern);
  // the count wall: one bar a turn, how many lived here; the drop after the Fall, and the last bar only chalked in
  CENSUS.forEach((tall, i) => f.fill(CENSUS_U + 2 * i, L + 1, depth - 1, CENSUS_U + 2 * i, L + tall, depth - 1, i === CENSUS.length - 1 ? ID.chalk : ID.plaster_yellow));
  // the porch: three reading stands and the locked door
  for (const u of [-6, -4, 4]) f.set(u, L + 1, -2, ID.um_rest_empty);
  f.fill(-3, L, -3, 3, L, -1, ID.polished);
  for (const u of [-1, 0]) f.fill(u, L + 1, 0, u, L + 3, 0, ID.um_stacks_door);
  f.set(5, L + 1, -3, ID.um_book_home);
}

/** The count wall in the Stacks: bar heights (one per turn, oldest first) and the first bar's local u. */
const CENSUS = [9, 9, 8, 8, 7, 4, 3, 1], CENSUS_U = -9;
/** The granary: rows of empty bins (local v) and the few bales left. */
const BIN_V = [4, 8, 12, 16], BALES = [[-6, 4], [5, 12]];

/** Command. The Fen's granary: a tall hall of bins along both walls, nearly all empty; two bales left, and the keeper's table at the back. */
function drawGranary(f, L, damage, seed) {
  const [half, depth] = HALL_SIZE;
  shell(f, L, HALL_SIZE, HALL_WALL + 2, damage, seed);
  for (const v of BIN_V) for (const s of [-1, 1]) { f.fill(s * (half - 4), L + 1, v, s * (half - 1), L + 1, v, ID.oak_planks); f.fill(s * (half - 4), L + 2, v, s * (half - 4), L + 3, v, ID.fence); }
  for (const [u, v] of BALES) f.set(u, L + 1, v + 1, ID.hay_bale_x);
  f.set(0, L + 1, depth - 3, ID.table_dining_oak); // Mara's fen log lies on it (plan.js letters)
}

/** Command. Inkworks: a hall of drying racks with a cantilever deck over the terrace edge carrying three tall vats with brass bands. */
function drawInkworks(f, L, damage, seed) {
  const [half] = HALL_SIZE, wall = HALL_WALL;
  shell(f, L, HALL_SIZE, wall, damage, seed);
  const deckY = L + wall + 1;
  for (let v = -DECK_REACH; v <= 2; v++) for (let u = -half + 1; u <= half - 1; u++) f.set(u, deckY, v, ID.oak_planks);
  for (const u of [-half + 1, half - 1]) f.fill(u, L - DECK_LEGS, -DECK_REACH, u, deckY - 1, -DECK_REACH, ID.oak_log, id => id === 0); // legs down to the terrace below
  for (const vu of VAT_U) for (let v = -DECK_REACH + 1; v <= -DECK_REACH + 1 + 2 * VAT_R; v++) for (let u = vu - VAT_R; u <= vu + VAT_R; u++) {
    const d = d8(u - vu, v - (-DECK_REACH + 1 + VAT_R));
    if (d > VAT_R + 0.5) continue;
    const rim = d > VAT_R - 0.5;
    for (let y = deckY + 1; y <= deckY + VAT_TALL; y++) if (rim) f.set(u, y, v, y === deckY + 2 || y === deckY + VAT_TALL ? ID.brass_plate : ID.oak_planks);
  }
  for (let v = 4; v < HALL_SIZE[1] - 2; v += 3) for (let u = -half + 3; u <= half - 3; u += 4) { f.fill(u, L + 1, v, u, L + 3, v, ID.fence); f.set(u + 1, L + 3, v, ID.fluff_white); }
  for (const u of [-half + 1, half - 1]) f.set(u, L + 1, 2, ID.barrel);
}

/** Command. Measure Hall: chart tables inside, and an armillary of three octagonal brass rings standing over the roof. */
function drawMeasure(f, L, damage, seed) {
  const [half, depth] = HALL_SIZE, wall = HALL_WALL + 1, cy = L + wall + RING_LIFT, cv = depth / 2;
  shell(f, L, HALL_SIZE, wall, damage, seed);
  for (let a = -RING_R; a <= RING_R; a++) for (let b = -RING_R; b <= RING_R; b++) {
    const d = d8(a, b);
    if (d > RING_R || d <= RING_R - RING_BAND) continue;
    f.set(a, cy + b, cv, ID.brass_plate); // upright ring across the hall
    f.set(0, cy + b, cv + a, ID.brass_plate); // upright ring along the hall
    f.set(a, cy, cv + b, ID.brass_plate); // the level ring
  }
  f.fill(0, L + wall + 2, cv, 0, cy - RING_R - 1, cv, ID.brass_plate); // the mast
  for (let v = 4; v < depth - 2; v += 5) for (const u of [-5, 0, 5]) { f.set(u, L + 1, v, ID.table_dining_oak); f.set(u, L + 2, v, ID.carpet_white); }
  for (let v = 2; v < depth - 1; v++) f.set(-half + 1, L + 1, v, ID.bookshelf);
}

/** Command. Lampwrights: forges and glass benches, and a tall octagonal chimney whose mouth still glows. */
function drawLampwrights(f, L, damage, seed) {
  const {u: cu, v: cv, r, tall} = CHIMNEY, [half] = HALL_SIZE;
  shell(f, L, HALL_SIZE, HALL_WALL - 1, damage, seed);
  for (let v = cv - r; v <= cv + r; v++) for (let u = cu - r; u <= cu + r; u++) {
    const d = d8(u - cu, v - cv);
    if (d > r) continue;
    const hollow = d <= r - 1.5;
    for (let y = L + 1; y <= L + tall; y++) f.set(u, y, v, hollow ? (y >= L + tall - 1 ? ID.magmarock : 0) : ID.deep_brick);
  }
  f.fill(cu - 1, L + 1, cv - r, cu, L + 2, cv - r, 0); // the furnace mouth inside the hall
  f.set(cu, L + 1, cv, ID.magmarock);
  for (const v of [4, 8, 12]) { f.set(-half + 2, L + 1, v, ID.forge); furn(f, "counter_oak", -half + 4, L + 1, v, 1); f.set(-half + 4, L + 2, v, ID.glass_amber); }
  f.set(2, L + 1, 3, ID.crate); f.set(3, L + 1, 3, ID.crate);
}

/** Command. Haulers: a warehouse with a wide door, crates stacked high and coils of rope. */
function drawHaulers(f, L, damage, seed) {
  const [half, depth] = HALL_SIZE;
  shell(f, L, HALL_SIZE, HALL_WALL + 1, damage, seed, 3);
  for (let v = 4; v < depth - 1; v += 2) for (const u of [-half + 2, -half + 3, half - 3, half - 2]) {
    const tall = 1 + Math.floor(roll(seed, u, v, 5, 25) * 3);
    f.fill(u, L + 1, v, u, L + tall, v, ID.crate);
  }
  for (const v of [6, 10, 14]) f.fill(0, L + 1, v, 0, L + 2, v, ID.rope);
}

/** Command. Quarry Hall: a stepped pit (one ring down per step) under a tall winch frame with its chain, a low wall round it and tool racks. Most ruined of all. */
function drawQuarry(f, L, damage, seed) {
  const [half, depth] = HALL_SIZE;
  for (let v = 0; v <= depth; v++) for (let u = -half; u <= half; u++) {
    const ring = Math.max(Math.abs(u), Math.abs(v - PIT_V)), down = Math.max(0, PIT_DEPTH - ring);
    f.fill(u, L + 1, v, u, L + WINCH_TALL + 2, v, 0);
    f.fill(u, L - down, v, u, L, v, 0);
    f.set(u, L - down, v, ring >= half ? ID.polished : ID.deep_brick);
    if (ring === PIT_DEPTH + 1 && !(v === 0 && Math.abs(u) <= 1) && roll(seed, u, v, 6, 26) >= damage * WALL_LOSS) f.set(u, L + 1, v, ID.wall_deep_brick);
  }
  for (const u of [-5, 5]) f.fill(u, L - PIT_DEPTH + Math.abs(u) - 4, PIT_V, u, L + WINCH_TALL, PIT_V, ID.oak_log);
  f.fill(-5, L + WINCH_TALL + 1, PIT_V, 5, L + WINCH_TALL + 1, PIT_V, ID.oak_planks);
  f.fill(0, L - PIT_DEPTH + 2, PIT_V, 0, L + WINCH_TALL, PIT_V, ID.chain);
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.max(Math.abs(i), Math.abs(j)) === 3) f.set(i, L + WINCH_TALL - 3 + j, PIT_V, ID.iron_plate); // the big winch wheel, hung from the beam
  for (const v of [2, 4]) for (const u of [-half + 1, half - 1]) { f.set(u, L + 1, v, ID.fence); f.set(u, L + 2, v, ID.crate); }
}
