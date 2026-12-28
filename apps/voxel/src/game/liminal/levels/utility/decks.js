/**
 * The garage decks of the Utility Halls, drawn into one column at a time: the foundation, a floor slab and a ceiling slab for every storey, then on
 * each storey the pillars with their number plates, painted stall lines, oil stains, rows of fluorescent tubes (some dead), exit signs, pipes
 * along the aisles and abandoned cars; then the drive ramps and the fire stair cores that join the storeys, and last the shallow water of the
 * flooded storeys. The geometry (heights, lattice, ramp slots) is in terrain.js; every function here is a Command (writes through the column).
 *
 * Cost: whole layers are filled at once (floors, ceilings, the foundation); the rest is a few hundred cell writes per storey.
 */
import {CS, colIndex} from "../../../constants.js";
import {B} from "../../frame.js";
import {partsOf} from "../../../multiblock/define.js";
import {
  CELL, STALL_U, PILLAR_U, PILLAR_V, STOREYS, STOREY_COUNT, FLOORS, ROOF, FIRST_FLOOR, GRATE, CORE, AISLE_ROWS,
  mod, clearance, isGrateStorey, overlaps, touchesZone, rampsNear, coresNear, flights, roll,
} from "./terrain.js";

const LAYER = CS * CS;
/** Share of the stalls that hold a car, by mood (a flooded or dim deck is emptier). */
const CAR_SHARE = {plain: 0.34, sodium: 0.3, flooded: 0.18, dim: 0.28, dark: 0.3};
/** Share of oil-stained floor cells. */
const OIL_SHARE = 0.05;
/** Share of the pillars whose number plate lies about the storey. */
const WRONG_NUMBER = 1 / 16;
/** A storey with more than this many free rows hangs its lamps from chains instead of fixing them to the ceiling, and the rows between the floor and a hanging lamp. */
const HANGING_FROM = 8, HANG_HEIGHT = 8;
/** Mood lamp states: share of the tubes of a storey that are on, dim and dead (the rest are dead). */
const TUBES = {plain: [0.7, 0.15], sodium: [0.85, 0.05], flooded: [0.7, 0.15], dim: [0.1, 0.12], dark: [0, 0]};
/** Share of the lattice cells that have a green exit sign (a dark storey has one in every cell). */
const SIGN_SHARE = 0.22;
/** Share of the aisle edges that carry a pipe along the ceiling, and the share of a pipe's four-block lengths that is missing. */
const PIPE_SHARE = 0.4, PIPE_GAP = 0.1;
/** Blocks between the foot of a drive ramp and the tube that lights it. */
const RAMP_LAMP_GAP = 1;
/** The tube fixture: u range and the two v rows inside an aisle. */
const TUBE_U = [4, 6], TUBE_V = [2, 3];
/** Rows of the aisle where the pipes run (its two edges), and the u of the exit sign. */
const PIPE_V = [0, AISLE_ROWS - 1], SIGN_U = 9, SIGN_V = 4;

/** Query. The block ids the decks use (looked up once per generator). */
export function deckIds() {
  const ids = {};
  const keys = {
    bedrock: "bedrock", conc: "lvl_conc", dark: "lvl_conc_dark", floor: "lvl_floor", oil: "lvl_oil", lineX: "lvl_line_x", lineZ: "lvl_line_z", ramp: "lvl_ramp", rampSlab: "lvl_ramp_slab",
    stripe: "lvl_pillar_stripe", grating: "iron_grating", plate: "iron_plate", rust: "lvl_rust", sodium: "lvl_sodium", fluoro: "lim_fluoro", fluoroDim: "lim_fluoro_dim", fluoroDead: "lim_fluoro_dead",
    exitX: "lim_exit_sign_x", exitZ: "lim_exit_sign_z", railX: "lim_rail_x", railZ: "lim_rail_z", pipeX: "lim_pipe_x", chain: "chain", glass: "lvl_car_glass", water: "water_2",
    stairN: "stone_stair_n", stairS: "stone_stair_s", portal: "lvl_portal",
  };
  for (const [name, key] of Object.entries(keys)) ids[name] = B(key);
  ids.pillar = Array.from({length: 10}, (_, d) => B(`lvl_pillar_${d}`));
  ids.car = [0, 1, 2, 3].map(i => B(`lvl_car_${i}`));
  return ids;
}

/** Command. Fills one whole layer of the column with a block. */
const fillLayer = (c, y, id) => c.out.fill(id, y * LAYER, (y + 1) * LAYER);

/** Pure function. The lattice position of every cell row and column of a column: {U[lx], V[lz]} (u = x mod 11, v = z mod 16). @example latticeOf({x0: 0, z0: 16}).V[0] // 0 */
const latticeOf = c => ({U: Array.from({length: CS}, (_, i) => mod(c.x0 + i, CELL.x)), V: Array.from({length: CS}, (_, i) => mod(c.z0 + i, CELL.z))});

/** Command. Draws every deck of the level into a column. */
export function drawDecks(c, seed, ids) {
  const g = latticeOf(c), rect = {x0: c.x0, z0: c.z0, x1: c.x1, z1: c.z1};
  for (let y = 1; y < FIRST_FLOOR; y++) fillLayer(c, y, ids.dark);
  fillLayer(c, 0, ids.bedrock);
  for (let k = 0; k <= STOREY_COUNT; k++) slabs(c, k, rect, ids);
  const cores = coresNear(grow(rect, 1));
  for (let k = 0; k < STOREY_COUNT; k++) storey(c, seed, k, g, rect, cores, ids);
  for (const r of rampsNear(rect)) ramp(c, r, ids);
  for (const r of coresNear(rect)) core(c, r, ids);
  for (let k = 0; k < STOREY_COUNT; k++) if (STOREYS[k].mood === "flooded") flood(c, k, ids);
}

/** Command. The floor slab of storey k (the roof for k = STOREY_COUNT): two layers; grating (and nothing under it) where the grate region says so. */
function slabs(c, k, rect, ids) {
  const F = FLOORS[k];
  if (k === STOREY_COUNT) { fillLayer(c, F, ids.dark); fillLayer(c, F - 1, ids.dark); return; }
  fillLayer(c, F, ids.floor); fillLayer(c, F - 1, ids.dark);
  if (!isGrateStorey(k) || !overlaps(rect, GRATE)) return;
  const x0 = Math.max(rect.x0, GRATE.x0), x1 = Math.min(rect.x1, GRATE.x1), z0 = Math.max(rect.z0, GRATE.z0), z1 = Math.min(rect.z1, GRATE.z1);
  c.box(x0, F, z0, x1, F, z1, ids.grating); c.box(x0, F - 1, z0, x1, F - 1, z1, 0);
}

/** Command. Everything on one storey except the ramps and the cores. */
function storey(c, seed, k, g, rect, cores, ids) {
  floorPaint(c, seed, k, g, ids);
  pillars(c, seed, k, g, ids);
  lamps(c, seed, k, rect, ids);
  pipes(c, seed, k, g, ids);
  cars(c, seed, k, rect, cores, ids);
}

/** Command. Painted stall lines, the mouth lines of the stall rows and oil stains on the floor of storey k (grating is left alone). */
function floorPaint(c, seed, k, g, ids) {
  const F = FLOORS[k], out = c.out;
  for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
    const i = colIndex(lx, F, lz);
    if (out[i] !== ids.floor) continue;
    const u = g.U[lx], v = g.V[lz], stall = v >= 6 && u >= STALL_U[0];
    if (stall && STALL_U.includes(u)) out[i] = ids.lineZ;
    else if (stall && (v === 6 || v === 15)) out[i] = ids.lineX;
    else if (roll(seed, k, c.x0 + lx, c.z0 + lz) < OIL_SHARE) out[i] = ids.oil;
  }
}

/** Pure function. The digit on a pillar's plate: the storey's, except now and then a wrong one. @example plateDigit(1, 3, 0, 0) >= 0 // true */
export function plateDigit(seed, k, px, pz) {
  return roll(seed, k + 100, px, pz) < WRONG_NUMBER ? Math.floor(roll(seed, k + 200, px, pz) * 10) : k % 10;
}

/** Command. The square pillars of storey k: hazard stripes at the foot, a numbered plate at eye height, concrete above. */
function pillars(c, seed, k, g, ids) {
  const F = FLOORS[k], top = FLOORS[k + 1] - 2, out = c.out;
  for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
    const u = g.U[lx], v = g.V[lz];
    if (!PILLAR_U.includes(u) || !PILLAR_V.includes(v)) continue;
    const plate = ids.pillar[plateDigit(seed, k, c.x0 + lx - u, c.z0 + lz - (v - PILLAR_V[0]))];
    for (let y = F + 1; y <= top; y++) out[colIndex(lx, y, lz)] = y <= F + 2 ? ids.stripe : y === F + 3 ? plate : ids.conc;
  }
}

/** Pure function. The state of a tube: "on", "dim" or "dead", from its mood and a roll in [0, 1). @example tubeState("plain", 0.5) // "on" @example tubeState("dim", 0.5) // "dead" */
export function tubeState(mood, r) {
  const [on, dim] = TUBES[mood];
  return r < on ? "on" : r < on + dim ? "dim" : "dead";
}

/** Command. The tube fixtures over the aisles (fixed to the ceiling, or hung on chains in a tall storey), and the exit signs. */
function lamps(c, seed, k, rect, ids) {
  const mood = STOREYS[k].mood, F = FLOORS[k], ceil = FLOORS[k + 1] - 1, hung = clearance(k) > HANGING_FROM;
  const y = hung ? F + HANG_HEIGHT : ceil, signY = hung ? y : ceil - 1;
  const lit = {on: mood === "sodium" ? ids.sodium : ids.fluoro, dim: ids.fluoroDim, dead: mood === "sodium" ? ids.rust : ids.fluoroDead};
  for (let j = Math.floor(rect.z0 / CELL.z); j <= Math.floor(rect.z1 / CELL.z); j++) for (let i = Math.floor(rect.x0 / CELL.x); i <= Math.floor(rect.x1 / CELL.x); i++) {
    const x0 = i * CELL.x, z0 = j * CELL.z;
    if (mood !== "dark") {
      const id = lit[tubeState(mood, roll(seed, k + 300, i, j))];
      c.box(x0 + TUBE_U[0], y, z0 + TUBE_V[0], x0 + TUBE_U[1], y, z0 + TUBE_V[1], id);
      if (hung) for (const u of TUBE_U) c.box(x0 + u, y + 1, z0 + TUBE_V[0], x0 + u, ceil - 1, z0 + TUBE_V[0], ids.chain);
    }
    if (mood === "dark" || roll(seed, k + 400, i, j) < SIGN_SHARE) {
      c.set(x0 + SIGN_U, signY, z0 + SIGN_V, ids.exitZ);
      if (hung) c.box(x0 + SIGN_U, signY + 1, z0 + SIGN_V, x0 + SIGN_U, ceil - 1, z0 + SIGN_V, ids.chain); // hung on a chain
    }
  }
}

/** Command. Pipes along the ceiling over the edges of the aisles, in lengths of four blocks, some missing. */
function pipes(c, seed, k, g, ids) {
  const y = FLOORS[k + 1] - 2;
  for (let lz = 0; lz < CS; lz++) {
    const v = g.V[lz], side = PIPE_V.indexOf(v);
    if (side < 0) continue;
    const j = Math.floor((c.z0 + lz) / CELL.z);
    if (roll(seed, k + 500, j, side) >= PIPE_SHARE) continue;
    for (let lx = 0; lx < CS; lx++) if (roll(seed, k + 600 + side, Math.floor((c.x0 + lx) / 4), j) >= PIPE_GAP) c.set(c.x0 + lx, y, c.z0 + lz, ids.pipeX);
  }
}

/** Command. Abandoned cars in the stalls of storey k: two blocks wide, four long, a body and a dark cabin. */
function cars(c, seed, k, rect, cores, ids) {
  const F = FLOORS[k], share = CAR_SHARE[STOREYS[k].mood];
  for (let j = Math.floor(rect.z0 / CELL.z); j <= Math.floor(rect.z1 / CELL.z); j++) for (let i = Math.floor(rect.x0 / CELL.x); i <= Math.floor(rect.x1 / CELL.x); i++) for (let row = 0; row < 2; row++) for (let s = 0; s < STALL_U.length; s++) {
    const r = roll(seed, k + 700 + row * 40, i * 3 + s, j);
    if (r >= share) continue;
    const x = i * CELL.x + STALL_U[s] + 1, z = j * CELL.z + (row ? 11 : 7), car = {x0: x, z0: z, x1: x + 1, z1: z + 3};
    if (!overlaps(car, rect) || touchesZone(car) || cores.some(core => overlaps(core, car))) continue; // (ramps run in the aisles, the cars stand in the stalls: they never meet)
    const body = ids.car[Math.floor((r / share) * ids.car.length)];
    c.box(car.x0, F + 1, car.z0, car.x1, F + 1, car.z1, body);
    c.box(car.x0, F + 2, car.z0 + 1, car.x1, F + 2, car.z1 - 1, ids.glass);
  }
}
/** Pure function. A rectangle grown by n blocks on every side. @example grow({x0: 0, z0: 0, x1: 1, z1: 1}, 1) // {x0: -1, z0: -1, x1: 2, z1: 2} */
const grow = (r, n) => ({x0: r.x0 - n, z0: r.z0 - n, x1: r.x1 + n, z1: r.z1 + n});

/** Command. A drive ramp: a hole in the floor above, a wedge of concrete under half-block steps (slab, block, slab, block), rails along the hole. */
function ramp(c, r, ids) {
  const F = FLOORS[r.k], up = FLOORS[r.k + 1];
  c.box(r.x0, up - 1, r.z0, r.x1 - 1, up, r.z1, 0);
  for (let i = 0; i < r.len; i++) {
    const half = i + 1, x = r.x0 + i, top = F + Math.ceil(half / 2);
    if (top - 1 >= F + 1) c.box(x, F + 1, r.z0, x, top - 1, r.z1, ids.conc);
    c.box(x, top, r.z0, x, top, r.z1, half % 2 ? ids.rampSlab : ids.ramp);
  }
  for (const z of [r.z0 - 1, r.z1 + 1]) c.box(r.x0, up + 1, z, r.x1 - 1, up + 1, z, ids.railX);
  const lampZ = Math.floor((r.z0 + r.z1) / 2); // a tube over the foot of the ramp, so the way up can be seen
  c.box(r.x0 - RAMP_LAMP_GAP - 2, up - 1, lampZ, r.x0 - RAMP_LAMP_GAP, up - 1, lampZ, ids.fluoro);
}

/** Command. Places a door of the game's own kind facing a way (0 for a wall along x). */
function door(c, x, y, z, facing) {
  for (const [px, py, pz, id] of partsOf("door_iron", x, y, z, facing)) c.set(px, py, pz, id);
}

/**
 * Command. A fire stair core: a concrete shaft the height of the decks with a switchback stair (flight A up from each floor to a landing, flight B
 * on to the next floor), a steel door and a green sign on every storey. Doors open on the aisle north of the core.
 */
function core(c, r, ids) {
  const X = cu => r.x0 + cu, Z = cv => r.z0 + cv, F0 = FLOORS[0], last = STOREY_COUNT - 1, [a0, a1] = CORE.A, [b0, b1] = CORE.B, inner = CORE.w - 2, depth = CORE.d - 2;
  c.box(r.x0, F0 + 1, r.z0, r.x1, ROOF, r.z1, 0);
  c.box(r.x0, F0 + 1, r.z0, r.x0, ROOF - 2, r.z1, ids.conc); c.box(r.x1, F0 + 1, r.z0, r.x1, ROOF - 2, r.z1, ids.conc);
  c.box(r.x0, F0 + 1, r.z0, r.x1, ROOF - 2, r.z0, ids.conc); c.box(r.x0, F0 + 1, r.z1, r.x1, ROOF - 2, r.z1, ids.conc);
  c.box(r.x0, ROOF - 1, r.z0, r.x1, ROOF, r.z1, ids.dark);
  for (let k = 0; k <= last; k++) { // the strips the first steps and the last stair blocks stand on, at every floor
    const F = FLOORS[k];
    c.box(X(a0), F, Z(1), X(a1), F, Z(1), ids.floor); c.box(X(b0), F, Z(1), X(b1), F, Z(1), ids.floor);
  }
  for (let k = 0; k <= last; k++) {
    const F = FLOORS[k], {a, b} = flights(STOREYS[k].p), landing = F + a;
    for (let j = 0; j < a; j++) { // flight A climbs south (+z)
      c.box(X(a0), F + 1 + j, Z(1 + j), X(a1), F + 1 + j, Z(1 + j), ids.stairS);
      c.set(X(a1 + 1), F + 2 + j, Z(1 + j), ids.railZ);
    }
    c.box(X(1), landing - 1, Z(a + 1), X(inner), landing, Z(depth), ids.floor);
    c.box(X(a1 + 1), landing + 1, Z(a), X(b0 - 1), landing + 1, Z(a), ids.railX);
    if (k < last) for (let j = 0; j < b; j++) { // flight B climbs north (-z) to the next floor
      c.box(X(b0), landing + 1 + j, Z(a - j), X(b1), landing + 1 + j, Z(a - j), ids.stairN);
      c.set(X(b0 - 1), landing + 2 + j, Z(a - j), ids.railZ);
    }
    door(c, X(CORE.doorA), F + 1, Z(0), 0); // a door fills the two wall cells it stands in
    c.set(X(CORE.doorA), F + 3, Z(-1), ids.exitX);
    if (k > 0) { door(c, X(CORE.doorB), F + 1, Z(0), 0); c.set(X(CORE.doorB), F + 3, Z(-1), ids.exitX); }
    c.set(X(Math.floor(CORE.w / 2)), Math.min(landing + 3, F + STOREYS[k].p - 2), Z(CORE.d - 1), ids.fluoroDim);
  }
}

/** Command. Ankle-deep water on the floor of a flooded storey, where the floor is solid and the cell above is free. */
function flood(c, k, ids) {
  const F = FLOORS[k], out = c.out;
  for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) if (out[colIndex(lx, F, lz)] !== 0 && out[colIndex(lx, F + 1, lz)] === 0) out[colIndex(lx, F + 1, lz)] = ids.water;
}
