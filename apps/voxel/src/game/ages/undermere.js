/**
 * Undermere: a buried cavern city of the Wickfolk, found by a long stair from a gatehouse on a high ridge (or by digging). A domed cavern
 * with a dark lake, an island with a tall column (the Spindle) and an unfinished spiral stair, stone terraces with a quarter of houses,
 * and the Stacks, a library hall that holds one linking book per Age. Ceiling crystals give the only light.
 *
 * Everything scales with `size` (the cavern radius). The reduced build uses size 44 on the 128-high world; a taller world
 * can pass a bigger size and a lower or higher `floor` and get the same city at the same proportions (design: agents/plans/voxel2-ages.md).
 */
import {ID} from "../blocks.js";
import {hash3, rng, rand01} from "../noise.js";
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {makeFrame, rotateOffset, growRect, footing, levelTerrain, discTarget, localRect} from "../structures/kit.js";
import {AGES, LIBRARY_BOOKS} from "./catalog.js";
import {drawHall} from "./library.js";

/** Reduced build: cavern radius, floor of the lake quay (y), and the margin of solid rock that must stay over the ceiling. */
export const SIZE = 44, FLOOR = 12, ROCK_ABOVE = 5;
const SALT = 8100;
/** Proportions (rule 3 of the design): fractions of the size. */
const P = {lake: 0.36, island: 0.18, spindle: 0.07, openCentre: 0.77, openRim: 0.45, terrace: 0.14, quay: 0.09, doorAt: 0.48, entrance: 0.86};
/** Lake depth below the quay top, in blocks (fixed: the depth of water a swimmer expects, not a proportion). */
const LAKE_DEPTH = 5;
/** Local dimensions of a hall (library.js): its width is 15 (u -7..7) and its depth 13 (v 0..12). */
const HALL_HALF = 7, HALL_DEPTH = 12;
/** Houses: count, footprint half size, ring radius as a fraction of the size, a house keeps this far from the entrance angle and the Stacks. */
const HOUSES = 9, HOUSE_HALF = 2, HOUSE_RING = 0.62, KEEP_FROM_ENTRANCE = 0.3, KEEP_FROM_STACKS = 0.55;
/** Ceiling crystals: one in this many ceiling cells, and the share that are amber (the rest teal). */
const CRYSTAL_EVERY = 16, AMBER_SHARE = 0.15;
/** Gatehouse: half size of the footprint and wall height. */
const GATE_HALF = 3, GATE_WALL = 4, GATE_DOOR = 3, GATE_BLEND = 3;
/** The entrance stair: 8 cells round a newel, one block lower each; a lamp sits in the newel every LAMP_EVERY blocks of depth. */
const STAIR_RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]], LAMP_EVERY = 6;
/** Spindle stair: steps per turn and the highest step (an unfinished stair), in blocks above the island. */
const SPINDLE_STEPS = 16, SPINDLE_REACH = 24;

/**
 * Pure function. The proportions of a city of a given size, all in blocks.
 *
 * @param {number} size - cavern radius
 * @returns {{size: number, lake: number, island: number, spindle: number, openCentre: number, openRim: number, terrace: number, quay: number}}
 *
 * @example dims(44).lake // 16
 * @example dims(44).openCentre // 34
 * @example dims(180).lake // 65
 */
export const dims = size => ({
  size, lake: Math.round(size * P.lake), island: Math.round(size * P.island), spindle: Math.max(2, Math.round(size * P.spindle)),
  openCentre: Math.round(size * P.openCentre), openRim: Math.round(size * P.openRim), terrace: Math.max(2, Math.round(size * P.terrace)), quay: Math.max(2, Math.round(size * P.quay)),
});

/**
 * Pure function. Top y of the walkable ground at distance r from the middle: the island and quay are at `floor`, the lake bed lies
 * LAKE_DEPTH below, and the terraces climb one block every `terrace` blocks outward.
 *
 * @param {object} d - dims(size)
 * @param {number} floor - y of the quay
 * @param {number} r - distance from the middle
 * @returns {number}
 *
 * @example floorY(dims(44), 12, 0) // 12
 * @example floorY(dims(44), 12, 10) // 7
 * @example floorY(dims(44), 12, 18) // 12
 * @example floorY(dims(44), 12, 38) // 16
 */
export function floorY(d, floor, r) {
  if (r <= d.island) return floor;
  if (r < d.lake) return floor - LAKE_DEPTH;
  const out = r - d.lake - d.quay;
  return out <= 0 ? floor : floor + 1 + Math.floor(out / d.terrace);
}

/**
 * Pure function. y of the highest open cell at distance r (the dome).
 *
 * @param {object} d - dims(size)
 * @param {number} floor
 * @param {number} r
 * @returns {number}
 *
 * @example ceilingY(dims(44), 12, 0) // 46
 * @example ceilingY(dims(44), 12, 44) // 32
 */
export const ceilingY = (d, floor, r) => floor + Math.round(d.openCentre - (d.openCentre - d.openRim) * (r / d.size) ** 2);

/** Pure function. Quarter turns (0..3) that make a hall door face the middle when the hall stands at world angle `a`. @example facingTurns(Math.PI / 2) // 2 (a door that looks south)  @example facingTurns(-Math.PI / 2) // 0 */
export const facingTurns = a => ((Math.round(a / (Math.PI / 2)) + 1) % 4 + 4) % 4;

/**
 * Pure function. The layout of a city from its seed and middle: the entrance angle, the Stacks side (an axis), houses and stair.
 *
 * @param {number} seed
 * @param {number} cx
 * @param {number} cz
 * @param {number} size
 * @returns {{stacksRot: number, stacksAngle: number, entranceAngle: number, entrance: number[], houses: object[]}}
 *
 * @example layout(1, 0, 0, 44).entrance.length // 2
 * @example layout(1, 0, 0, 44).houses.every(h => h.rot >= 0 && h.rot <= 3) // true
 */
export function layout(seed, cx, cz, size) {
  const d = dims(size), rnd = rng(hash3(seed, cx, cz, SALT));
  const stacksRot = Math.floor(rnd() * 4);
  const [sx, sz] = rotateOffset(0, 1, stacksRot);
  const stacksAngle = Math.atan2(sz, sx);
  const entranceAngle = stacksAngle + Math.PI + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.3);
  const er = Math.round(size * P.entrance);
  const entrance = [Math.round(cx + Math.cos(entranceAngle) * er), Math.round(cz + Math.sin(entranceAngle) * er)];
  const houses = [];
  for (let i = 0; i < HOUSES; i++) {
    const a = (i + rnd() * 0.5) * 2 * Math.PI / HOUSES, r = size * HOUSE_RING + (rnd() - 0.5) * d.terrace;
    if (angleGap(a, entranceAngle) < KEEP_FROM_ENTRANCE || angleGap(a, stacksAngle) < KEEP_FROM_STACKS) continue;
    const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r);
    houses.push({x, z, rot: facingTurns(Math.atan2(z - cz, x - cx) + Math.PI), r: Math.hypot(x - cx, z - cz)});
  }
  return {stacksRot, stacksAngle, entranceAngle, entrance, houses};
}

/** Pure function. Smallest angle between two directions, 0..π. @example angleGap(0, Math.PI * 1.5) // Math.PI / 2 */
export const angleGap = (a, b) => { const t = Math.abs(a - b) % (2 * Math.PI); return t > Math.PI ? 2 * Math.PI - t : t; };

/**
 * Query. Whether a spot can hold the city: land well above the sea and rock over the dome everywhere (samples on the middle and two rings).
 *
 * @param {object} gen
 * @param {number} x
 * @param {number} z
 * @param {number} size
 * @param {number} floor
 * @returns {boolean}
 */
export function siteOk(gen, x, z, size, floor) {
  const d = dims(size);
  for (const frac of [0, 0.5, 1]) {
    const r = size * frac, count = r ? 8 : 1;
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI / 4, sx = Math.round(x + Math.cos(a) * r), sz = Math.round(z + Math.sin(a) * r), p = gen.profile(sx, sz);
      if (p.biome === BIOME.BAY || p.canF > 0 || p.isl || p.lm) return false;
      const y = gen.surfaceY(sx, sz);
      if (y < ceilingY(d, floor, r) + ROCK_ABOVE || y < SEA + 2) return false;
    }
  }
  return true;
}

/**
 * Query. Plans a city: the cavern with its parts drawn per column.
 *
 * @param {object} gen
 * @param {{x: number, z: number, size?: number, floor?: number}} spec - x, z the middle
 * @returns {{kind: string, rect: number[], parts: object[]}}
 */
export function planUndermere(gen, spec) {
  const {x: cx, z: cz} = spec, size = spec.size ?? SIZE, floor = spec.floor ?? FLOOR, d = dims(size);
  const lay = layout(gen.seed, cx, cz, size);
  const surface = gen.surfaceY(lay.entrance[0], lay.entrance[1]);
  const rect = growRect([cx, cz, cx, cz], size + 2);
  const books = LIBRARY_BOOKS.filter(id => AGES.some(a => a.id === id)); // the Stacks keep the first three books on pedestals; every other Age is reached by the book hidden in the one before
  const draw = b => {
    carveCavern(b, gen, cx, cz, d, floor);
    drawCauseway(b, cx, cz, d, floor, lay.stacksAngle);
    drawSpindle(b, cx, cz, d, floor);
    for (const h of lay.houses) drawHouse(b, h, d, floor);
    drawStacks(b, cx, cz, d, floor, lay, books);
    drawEntrance(b, lay.entrance, surface, floorY(d, floor, Math.hypot(lay.entrance[0] - cx, lay.entrance[1] - cz)));
  };
  return {kind: "undermere", rect, top: floor, parts: [{rect, draw}], spec: {cx, cz, size}};
}

/**
 * Command. Carves the dome, lays the terraces and quay, fills the lake and sets the ceiling crystals, in the cells of this column.
 *
 * @param {object} b - column builder
 * @param {object} gen
 * @param {number} cx
 * @param {number} cz
 * @param {object} d - dims
 * @param {number} floor
 */
function carveCavern(b, gen, cx, cz, d, floor) {
  for (let z = b.z0; z <= b.z1; z++) for (let x = b.x0; x <= b.x1; x++) {
    const r = Math.hypot(x - cx, z - cz);
    if (r > d.size) continue;
    const top = floorY(d, floor, r), ceil = ceilingY(d, floor, r);
    b.fill(x, top + 1, z, x, ceil, z, 0);
    b.fill(x, ceil + 1, z, x, ceil + 2, z, ID.stone, id => id === 0); // a roof shell where a natural cave runs over the dome
    const lake = r > d.island && r < d.lake;
    b.fill(x, top - 3, z, x, top, z, ID.stone, id => id === 0 || id === ID.water_8);
    b.set(x, top, z, surfaceBlock(gen.seed, x, z, r, d, lake));
    if (lake) b.fill(x, top + 1, z, x, floor - 1, z, ID.water_8);
    if (lake && rand01(hash3(gen.seed, x, z, SALT + 1)) < 1 / 70) b.set(x, top + 1, z, ID.lumen);
    if (rand01(hash3(gen.seed, x, z, SALT + 2)) < 1 / CRYSTAL_EVERY) b.set(x, ceil, z, rand01(hash3(gen.seed, x, z, SALT + 3)) < AMBER_SHARE ? ID.crystal_amber : ID.crystal_teal);
  }
}

/** Pure function. The top block of the ground at a cell: gravel on the lake bed, polished stone on the quay and island, brick on the terraces. @example surfaceBlock(1, 0, 0, 0, dims(44), false) === ID.polished */
export function surfaceBlock(seed, x, z, r, d, lake) {
  if (lake) return ID.gravel;
  if (r <= d.island || r <= d.lake + d.quay) return ID.polished;
  return rand01(hash3(seed, x, z, SALT + 4)) < 0.15 ? ID.mossy_brick : ID.stone_brick;
}

/** Command. A three-wide polished causeway from the quay to the island along the Stacks axis, on piers over the water. */
function drawCauseway(b, cx, cz, d, floor, angle) {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  for (let z = b.z0; z <= b.z1; z++) for (let x = b.x0; x <= b.x1; x++) {
    const along = (x - cx) * dx + (z - cz) * dz, across = Math.abs(-(x - cx) * dz + (z - cz) * dx);
    if (across > 1.5 || along < d.island - 1 || along > d.lake + 1) continue;
    b.fill(x, floor - LAKE_DEPTH + 1, z, x, floor - 1, z, ID.slate_tile, id => id === ID.water_8 || id === 0);
    b.set(x, floor, z, ID.polished);
  }
}

/** Command. The Spindle: a carved pillar from the island to the dome, a dim lamp in it every few blocks, and an unfinished spiral stair round it. */
function drawSpindle(b, cx, cz, d, floor) {
  const top = ceilingY(d, floor, 0) + 1, ring = d.spindle + 2;
  for (let z = b.z0; z <= b.z1; z++) for (let x = b.x0; x <= b.x1; x++) {
    const dx = x - cx, dz = z - cz, r = Math.hypot(dx, dz);
    if (r > ring + 0.5) continue;
    if (r <= d.spindle) {
      b.fill(x, floor + 1, z, x, top, z, ID.pillar);
      if (r > d.spindle - 1 && (Math.abs(dx) < 1 || Math.abs(dz) < 1)) for (let y = floor + LAMP_EVERY / 2; y < top; y += LAMP_EVERY) b.set(x, y, z, ID.lumen);
    } else if (r > d.spindle + 0.5) {
      const turn = Math.floor((Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI) * SPINDLE_STEPS);
      for (let k = turn; k <= SPINDLE_REACH; k += SPINDLE_STEPS) b.set(x, floor + 1 + k, z, ID.polished);
    }
  }
}

/** Command. One house of the Rim Quarter: a deep-brick box with a slate roof, a doorway toward the lake, one lit window, a cot and a lantern. */
function drawHouse(b, h, d, floor) {
  const L = floorY(d, floor, h.r), H = HOUSE_HALF;
  const rect = localRect(h.x, h.z, h.rot, -H - 1, -1, H + 1, 2 * H + 1);
  if (!b.hits(rect)) return;
  const f = makeFrame(b, h.x, h.z, h.rot);
  for (let v = 0; v <= 2 * H; v++) for (let u = -H; u <= H; u++) {
    const edge = Math.abs(u) === H || v === 0 || v === 2 * H;
    f.fill(u, L + 1, v, u, L + 5, v, 0);
    f.set(u, L, v, ID.polished); footing(f, u, L, v, ID.stone);
    if (edge) f.fill(u, L + 1, v, u, L + 3, v, ID.deep_brick);
    f.set(u, L + 4, v, ID.slate_tile);
  }
  for (const u of [-1, 0, 1]) f.fill(u, L + 1, 0, u, L + 2, 0, 0); // doorway
  f.set(-H, L + 2, H, ID.window_lit); f.set(H, L + 2, H, ID.window_lit);
  f.set(-H + 1, L + 1, 2 * H - 1, ID.cot); f.set(H - 1, L + 1, 2 * H - 1, ID.lantern);
  f.set(-1, L + 3, -1, ID.lantern);
}

/** Command. The Stacks: a hall on the Stacks axis, door toward the lake, with every Age's book. */
function drawStacks(b, cx, cz, d, floor, lay, books) {
  const [vx, vz] = rotateOffset(0, 1, lay.stacksRot), door = Math.round(d.size * P.doorAt);
  const ox = cx + vx * door, oz = cz + vz * door, L = floorY(d, floor, door);
  const rect = localRect(ox, oz, lay.stacksRot, -HALL_HALF - 2, -2, HALL_HALF + 2, HALL_DEPTH + 2);
  if (!b.hits(rect)) return;
  drawHall(makeFrame(b, ox, oz, lay.stacksRot), L, books, "stacks");
}

/**
 * Command. The way in: a gatehouse on the ridge and a spiral stair (8 cells round a newel, one block lower each step) down to the terrace.
 *
 * @param {object} b - column builder
 * @param {number[]} at - [x, z] of the newel
 * @param {number} surface - ground y at the newel
 * @param {number} landing - y of the terrace floor where the stair ends
 */
function drawEntrance(b, [ex, ez], surface, landing) {
  const H = GATE_HALF;
  if (!b.hits([ex - H - 2, ez - H - 2, ex + H + 2, ez + H + 2])) return;
  levelTerrain(b, discTarget(ex, ez, surface, H + 2, GATE_BLEND), GATE_WALL + 4);
  for (let z = ez - H - 1; z <= ez + H + 1; z++) for (let x = ex - H - 1; x <= ex + H + 1; x++) {
    if (!b.inside(x, z)) continue;
    const dx = x - ex, dz = z - ez, ring = Math.max(Math.abs(dx), Math.abs(dz));
    b.fill(x, surface + 1, z, x, surface + GATE_WALL + 2, z, 0);
    if (ring <= H) { b.set(x, surface, z, ID.polished); footing(b, x, surface, z, ID.stone); }
    if (ring === H) b.fill(x, surface + 1, z, x, surface + GATE_WALL, z, ID.deep_brick);
    if (ring <= H + 1) b.set(x, surface + GATE_WALL + 1, z, ID.slate_tile);
    if (dz === H && Math.abs(dx) <= 1) b.fill(x, surface + 1, z, x, surface + GATE_DOOR, z, 0);
  }
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) b.set(ex + dx, surface + 1, ez + dz, ID.lantern);
  // the shaft and the stair
  const steps = surface - landing - 1;
  for (const [dx, dz] of [[0, 0], ...STAIR_RING]) b.fill(ex + dx, landing + 1, ez + dz, ex + dx, surface - 1, ez + dz, 0);
  b.fill(ex, landing + 1, ez, ex, surface, ez, ID.pillar);
  for (let y = surface - LAMP_EVERY / 2; y > landing; y -= LAMP_EVERY) b.set(ex, y, ez, ID.lumen);
  for (let i = 1; i <= steps; i++) {
    const [dx, dz] = STAIR_RING[i % STAIR_RING.length];
    b.set(ex + dx, surface - i, ez + dz, ID.polished);
  }
  for (const [dx, dz] of STAIR_RING.slice(1)) b.set(ex + dx, surface, ez + dz, 0); // the hole in the gatehouse floor
}

/** Natural city: cell, anchor margin (the cavern must stay in the cell), chance per cell, tries per cell. The chance is 0 since 2.3: the full-scale city
 * (vast/undermere/) is the Undermere of the world now; this reduced one is drawn only on a forced request {kind: "undermere", x, z}. */
export const UNDERMERE = {cell: 352, margin: 50, chance: 0, tries: 14, salt: SALT + 9};

/**
 * Query. Natural city plan for a grid cell: a high ridge with rock over the dome, clear of other structures. Or null.
 *
 * @param {object} gen
 * @param {number} ix
 * @param {number} iz
 * @param {Function} near - near(kindName, rect) lists earlier plans touching a rectangle
 */
export function planNaturalUndermere(gen, ix, iz, near) {
  const o = UNDERMERE, rnd = rng(hash3(gen.seed, ix, iz, o.salt));
  if (rnd() >= o.chance) return null;
  const span = o.cell - 2 * o.margin;
  for (let t = 0; t < o.tries; t++) {
    const x = ix * o.cell + o.margin + Math.floor(rnd() * (span + 1)), z = iz * o.cell + o.margin + Math.floor(rnd() * (span + 1));
    if (!siteOk(gen, x, z, SIZE, FLOOR)) continue;
    const plan = planUndermere(gen, {x, z});
    if (!["village", "tower", "ruin", "city", "town", "road", "library"].some(k => near(k, plan.rect).length)) return plan;
  }
  return null;
}

/** Query. Plan of a forced request {kind: "undermere", x, z, size?, floor?}: the middle of the cavern is at (x, z). */
export const forcedUndermere = (gen, req) => planUndermere(gen, {x: req.x, z: req.z, size: req.size, floor: req.floor});

/**
 * Pure function (the seed makes it repeatable). Where the gatehouse of a city stands, for a middle point: the demo and the places menu arrive here.
 *
 * @param {number} seed
 * @param {number} cx
 * @param {number} cz
 * @param {number} [size]
 * @returns {number[]} [x, z] of the stair newel
 *
 * @example entranceOf(1, 0, 0).length // 2
 */
export const entranceOf = (seed, cx, cz, size = SIZE) => layout(seed, cx, cz, size).entrance;
