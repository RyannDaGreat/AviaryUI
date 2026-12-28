/**
 * Fishing piers (natural kind "pier"): a plank walkway that runs out from a beach over a lake or the sea on log posts, ends in a wider
 * platform where two fishers stand beside their fish tanks, and starts at a small gravel yard with a fish market stall (a fishmonger
 * keeper), a lamp post and a sign. Moored rowboats lie beside the walkway: real boats (boats/), found through the entity list of the plan
 * like the rowboat scene. Rails with lanterns on posts run along the walkway.
 *
 * Reused, nothing parallel: the fishers are village gnomes that take the fisher trade from a `fish_tank` block (occupations/), the keeper is a
 * shop gnome of the "fishmonger" kind (shops/kinds.js: its goods and prices come from shops/value.js), the boats are adopted by
 * vignettes/runtime.js (it reads the `entities` of every plan kind listed there), the yard is levelled with the kit's `levelTerrain`, and the
 * posts end in the bed with the kit's `footing`.
 *
 * Frame (structures/kit.js `makeFrame`): the frame's origin is the shore cell, the last land cell on the walkway's line, and its rotation is the
 * facing of the water, so local -v runs out over the water and +v is inland. u runs across. The deck is one block-top at height D (the yard's
 * ground level), so a walker steps from the yard onto the planks without a step.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {hash3, rng} from "../noise.js";
import {makeFrame, rotateOffset, localRect, levelTerrain, footing, median, rectsOverlap, STEP, pick} from "./kit.js";
import {drawLamp} from "./buildings.js";
import {frontSpec, drawFront} from "../shops/fronts.js";
import {offsetFrame} from "./townparts.js";
import {drawSignPost} from "../landmarks/common.js";
import {ruleApplies} from "../signs/rule.js";
import {furnId} from "../furniture/place.js";

/** Grid of the kind: cell, how far an anchor stays from the cell edge (a plan reaches about 31 blocks from its anchor, see REACH), share of cells tried, lattice step of the anchor search, hash salt. */
const GRID = {cell: 192, margin: 40, chance: 0.7, step: 8, salt: 7105};
/** Walkway: half width of the deck, shortest and longest walkway (rows from the shore to the head). */
const DECK_HALF = 2, LEN_MIN = 10, LEN_MAX = 18;
/** The head platform at the end: half width and rows. */
const HEAD_HALF = 4, HEAD_DEPTH = 4;
/** Rows of open water beyond the head that a site needs, so the fishers look out at open water and not at the far shore. */
const OPEN_WATER = 6;
/**
 * Deepest water (blocks under the surface) under the deck of a site. Not a rule of the game: a post taller than this reads as the leg of a tower and
 * not as a pier, so the site search keeps to shallower water.
 */
const MAX_DEPTH = 8;
/** Walking blocks from an anchor along a facing in which the search looks for the water's edge. */
const SHORE_REACH = 10;
/** Ground height of the shore cell: at least SHORE_MIN (a beach flush with the water is land: most beaches sit exactly at SEA) and at most SHORE_MAX (a beach, not a bluff). Anchors may stand a little higher, inland. */
const SHORE_MIN = SEA, SHORE_MAX = SEA + 4, ANCHOR_MAX = SHORE_MAX + 2;
/** How far under the sea the ground of the yard's sides may be: the grade fills such shallows with dirt (a landing built out into the shallows), most coasts curve. */
const SHALLOW_FILL = 3;
/** The yard on the land: half width, depth inland from the shore cell, blend width back to the natural ground. */
const PAD_HALF = 8, PAD_DEPTH = 9, PAD_BLEND = 3;
/**
 * The most blocks a plan reaches from its anchor along any axis: out over the water (up to SHORE_REACH - 1 to the shore cell, then the longest walkway with
 * its head) or on the land (the yard and its blend). A plan must stay in its cell, so this is under GRID.margin (tests/pier.mjs checks it).
 */
export const REACH = Math.max(SHORE_REACH - 1 + LEN_MAX + HEAD_DEPTH, PAD_DEPTH + PAD_BLEND, PAD_HALF + PAD_BLEND);
/** The most the sampled ground of the yard may differ from its level: the grade fills or cuts this much without a visible bank. */
const PAD_RANGE = 3;
/** Lowest deck level (the yard is raised to it): planks one block over the waterline, so the water does not lap at the walkway. */
const DECK_MIN = SEA + 2;
/** Blocks above the yard cleared of trees and bushes (the stall is 5 high). */
const CLEAR_ABOVE = 12;
/** Posts under the walkway every this many rows. */
const POST_STEP = 3;
/** Lantern posts along the rails every this many rows, first one at row LAMP_FIRST. */
const LAMP_STEP = 4, LAMP_FIRST = 3;
/** Moorings: local u of a boat's middle on each side, rows (v) of the slots, share of slots that get a boat. Hull is 1.1 x 2.6 (boats/rowing.js HULL), so a slot needs a 3 x 4 patch of water at least 2 deep. */
const BOAT_U = 4, BOAT_ROWS = [-5, -9, -13], BOAT_SHARE = 0.6, BOAT_WATER = 2;
/** Where the stall stands in the yard (middle of its footprint, local), the side it takes is picked by the hash. Where the view spot and the sign stand. */
const STALL_U = 5, STALL_V = 4, VIEW_V = 7, SIGN_U = 3, SIGN_V = 2;
/** Hash salt of the fishmonger's front (shops/fronts.js). */
const PIER_STALL_SALT = 7313;
/** Hand-picked names of piers. */
const NAMES = ["Gull Pier", "Lantern Pier", "Saltwick Pier", "Tidewalk Pier", "Cod Hook Pier", "Barnacle Pier", "Driftwood Pier", "Kelp Quay"];
/** How far down (radians) the Places arrival looks; its yaw is -facing quarter turns (yaw 0 looks along -z). */
const VIEW_PITCH = -0.12;
/** Hit box of a moored boat before it is adopted (vignettes/scenes_shore.js ROWBOAT): half width, half height, half length, height of the middle. */
const BOAT_HIT = [0.7, 0.5, 1.4, 0.3];
/** Sign over the yard: before ERA_SIGNS it labelled the fish stall beside it ("FISH MARKET, CATCH OF THE DAY"); later worlds name the pier (signs/rule.js: a name, not a label). */
const OLD_SIGN_TEXT = "FISH MARKET\nCATCH OF THE DAY", SIGN_SIZE = [4.4, 1.4];

/**
 * Pure function. Local (u, v) of a world offset (dx, dz) in a frame turned `rot` quarter turns: the inverse of kit.js `rotateOffset`.
 *
 * @param {number} dx - world offset east
 * @param {number} dz - world offset south
 * @param {number} rot - quarter turns 0..3
 * @returns {number[]} [u, v]
 *
 * @example toLocal(3, 0, 1) // [0, -3] (facing east, three blocks east is three rows out over the water)
 * @example toLocal(...rotateOffset(2, -5, 3), 3) // [2, -5]
 */
export const toLocal = (dx, dz, rot) => [[dx, dz], [dz, -dx], [-dx, -dz], [-dz, dx]][rot & 3];

/**
 * Pure function. A `levelTerrain` target for the yard: height P over the rectangle u -PAD_HALF..PAD_HALF, v 0..PAD_DEPTH (inland of the shore cell),
 * a smooth blend back to the natural ground over PAD_BLEND blocks on the sides and inland, and nothing on the water side (v < 0).
 *
 * @param {number} ox @param {number} oz - world cell of the shore cell (local origin)
 * @param {number} rot - quarter turns (the facing of the water)
 * @param {number} P - level of the yard
 * @returns {(x: number, z: number, g: number) => (number|null)}
 *
 * @example padTarget(0, 0, 0, 40)(0, 3, 45) // 40 (inside the yard)
 * @example padTarget(0, 0, 0, 40)(0, -2, 45) // null (water side: untouched)
 * @example padTarget(0, 0, 0, 40)(PAD_HALF + 20, 3, 45) // null (far outside)
 */
export const padTarget = (ox, oz, rot, P) => (x, z, g) => {
  const [u, v] = toLocal(x - ox, z - oz, rot);
  if (v < 0) return null;
  const d = Math.hypot(Math.max(Math.abs(u) - PAD_HALF, 0), Math.max(v - PAD_DEPTH, 0));
  if (d === 0) return P;
  if (d >= PAD_BLEND) return null;
  const t = d / PAD_BLEND, s = t * t * (3 - 2 * t);
  return Math.round(P + (g - P) * s);
};

/**
 * Pure function. The rows (v, negative: out over the water) that carry posts under the walkway, then the head's posts: [u, v] pairs.
 * Walkway posts stand under the rails (u = +-DECK_HALF) every POST_STEP rows; the head has a post line at both its ends.
 *
 * @param {number} len - rows of walkway (the head starts at v = -len)
 * @returns {number[][]}
 *
 * @example postCells(10).filter(([u, v]) => u === 2 && v > -10).map(([, v]) => v) // [-1, -4, -7]
 * @example postCells(10).filter(([, v]) => v === -10).map(([u]) => u) // [-4, -2, 0, 2, 4]
 */
export function postCells(len) {
  const out = [];
  for (let v = -1; v >= -len + 2; v -= POST_STEP) for (const u of [-DECK_HALF, DECK_HALF]) out.push([u, v]);
  for (const v of [-len, -len - HEAD_DEPTH + 1]) for (let u = -HEAD_HALF; u <= HEAD_HALF; u += 2) out.push([u, v]);
  return out;
}

/** Pure function. The rows of a walkway that carry a lantern post: v = -LAMP_FIRST, then every LAMP_STEP rows while they are on the walkway proper. @example lampRows(12) // [-3, -7, -11] */
export const lampRows = len => Array.from({length: Math.floor((len - 1 - LAMP_FIRST) / LAMP_STEP) + 1}, (_, i) => -LAMP_FIRST - i * LAMP_STEP).filter(v => v >= -len + 1);

/**
 * Pure function. The rail cells that are left open so a boat can be stepped into: for each mooring slot {side, v} the slot row (where a bollard
 * stands instead of a rail) and the row seaward of it (open).
 *
 * @param {Array<{side: number, v: number}>} slots
 * @returns {Map<string, "bollard"|"open">} key "u,v" of the rail cell
 *
 * @example [...railGaps([{side: 1, v: -5}])] // [["2,-5", "bollard"], ["2,-6", "open"]]
 */
export const railGaps = slots => new Map(slots.flatMap(({side, v}) => [[`${side * DECK_HALF},${v}`, "bollard"], [`${side * DECK_HALF},${v - 1}`, "open"]]));

/** Pure function. The world cell of a local cell: [x, z]. @example worldCell({x: 10, z: 20, rot: 1}, 0, -3) // [13, 20] */
const worldCell = ({x, z, rot}, u, v) => { const [dx, dz] = rotateOffset(u, v, rot); return [x + dx, z + dz]; };

/**
 * Query. Whether a local cell is water deep enough for a deck and its posts: the bed is under the sea, and at most MAX_DEPTH under it.
 * @param {object} gen @param {{x: number, z: number, rot: number}} at - the shore cell and facing
 */
function deckWater(gen, at, u, v) {
  const [x, z] = worldCell(at, u, v), bed = gen.surfaceY(x, z);
  return bed < SEA && SEA - bed <= MAX_DEPTH;
}

/** Query. Whether a column of the land is usable: not a canyon, sky island, landmark site, frozen sea coast or open bay. */
function usableLand(gen, x, z) {
  const p = gen.profile(x, z);
  return p.biome !== BIOME.BAY && p.biome !== BIOME.FROST && p.canF === 0 && !p.isl && !p.lm;
}

/**
 * Query. The deck level of the yard of a shore, or null when the land behind the shore cell does not suit: every sampled column is dry,
 * in a usable biome, and within PAD_RANGE of the level (the median of the sampled heights, at least DECK_MIN).
 *
 * @param {object} gen @param {{x: number, z: number, rot: number}} at
 * @returns {number|null}
 */
function yardLevel(gen, at) {
  const samples = [];
  for (let v = 0; v <= PAD_DEPTH; v += 3) for (let u = -PAD_HALF; u <= PAD_HALF; u += 4) samples.push([u, v]);
  const rootFrom = samples.length;
  for (const u of [-DECK_HALF, 0, DECK_HALF]) samples.push([u, 0]); // the root row must be land under the whole deck width
  const cells = samples.map(([u, v]) => worldCell(at, u, v)), ys = cells.map(([x, z]) => gen.surfaceY(x, z));
  if (ys.some((y, i) => y < (i >= rootFrom ? SHORE_MIN : SHORE_MIN - SHALLOW_FILL)) || !cells.filter((_, i) => i % 5 === 0).every(([x, z]) => usableLand(gen, x, z))) return null;
  const P = Math.max(DECK_MIN, median(ys));
  return ys.every(y => Math.abs(y - P) <= PAD_RANGE) ? P : null;
}

/**
 * Query. The walkway of a shore: how many rows long it can be, as {len, P} or null. The water must be there along the deck's whole width and
 * under the head, and open water must go on beyond it; the walkway is as long as the water allows, at most `want` rows and at least LEN_MIN.
 *
 * @param {object} gen @param {{x: number, z: number, rot: number}} at - the shore cell and facing @param {number} want - longest wanted (LEN_MIN..LEN_MAX)
 * @returns {{len: number, P: number}|null}
 */
function pierReach(gen, at, want) {
  let rows = 0; // rows of water along the walkway's width, out to the head and the open water beyond
  const farthest = LEN_MAX + HEAD_DEPTH + OPEN_WATER;
  while (rows < farthest && [-DECK_HALF, 0, DECK_HALF].every(u => deckWater(gen, at, u, -rows - 1))) rows++;
  for (let len = Math.min(want, rows - HEAD_DEPTH - OPEN_WATER); len >= LEN_MIN; len--) {
    let headWet = true;
    for (let v = -len; v > -len - HEAD_DEPTH && headWet; v--) for (let u = -HEAD_HALF; u <= HEAD_HALF; u++) if (!deckWater(gen, at, u, v)) { headWet = false; break; }
    if (headWet) { const P = yardLevel(gen, at); return P === null ? null : {len, P}; }
  }
  return null;
}

/**
 * Query. A site on a facing from an anchor (a land point within SHORE_REACH of the water): walks toward the water and takes the first land cell that
 * has water along the whole width of the deck right after it, then asks how long a walkway fits there. Null when there is none before the water.
 *
 * @param {object} gen @param {number} x @param {number} z - anchor @param {number} facing - 0 n, 1 e, 2 s, 3 w @param {number} want - longest wanted walkway
 * @returns {{x: number, z: number, rot: number, len: number, P: number}|null}
 */
function siteToward(gen, x, z, facing, want) {
  const [dx, dz] = STEP[facing];
  for (let k = 0; k <= SHORE_REACH; k++) {
    const at = {x: x + dx * k, z: z + dz * k, rot: facing}, g = gen.surfaceY(at.x, at.z);
    if (g < SEA) return null; // in the water already: the walkway starts on land
    if (g > SHORE_MAX || !usableLand(gen, at.x, at.z) || ![-DECK_HALF, 0, DECK_HALF].every(u => deckWater(gen, at, u, -1))) continue;
    const reach = pierReach(gen, at, want);
    if (reach) return {...at, ...reach};
  }
  return null;
}

/**
 * Near-pure function (advances the rnd it is given). The site a grid cell holds: anchors on a lattice in shuffled order, each tried toward
 * the four facings starting from a random one, the first that fits.
 *
 * @param {object} gen @param {number} ix @param {number} iz @param {() => number} rnd
 * @returns {{x: number, z: number, rot: number, len: number, P: number}|null}
 */
function findSite(gen, ix, iz, rnd) {
  const span = GRID.cell - 2 * GRID.margin, x0 = ix * GRID.cell + GRID.margin, z0 = iz * GRID.cell + GRID.margin, anchors = [];
  for (let dz = 0; dz <= span; dz += GRID.step) for (let dx = 0; dx <= span; dx += GRID.step) anchors.push([x0 + dx, z0 + dz]);
  for (let i = anchors.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [anchors[i], anchors[j]] = [anchors[j], anchors[i]]; }
  for (const [x, z] of anchors) {
    const y = gen.surfaceY(x, z);
    if (y < SHORE_MIN || y > ANCHOR_MAX) continue; // water, or too high to be a shore
    const first = Math.floor(rnd() * 4), want = LEN_MIN + Math.floor(rnd() * (LEN_MAX - LEN_MIN + 1));
    for (let i = 0; i < 4; i++) { const site = siteToward(gen, x, z, (first + i) % 4, want); if (site) return site; }
  }
  return null;
}

/**
 * Query. The mooring slots of a site that get a boat: a slot beside the walkway is used when its patch of water is deep enough and the hash allows it.
 *
 * @param {object} gen @param {{x: number, z: number, rot: number, len: number}} spec
 * @returns {Array<{side: number, v: number}>} side -1 or 1 (the sign of local u), v the slot row
 */
function boatSlots(gen, spec) {
  const r = rng(hash3(gen.seed, spec.x, spec.z, GRID.salt + 1)), out = [];
  for (const v of BOAT_ROWS) for (const side of [-1, 1]) {
    const roll = r(); // drawn for every slot, so a missing slot does not move the others
    if (v < -spec.len + 3 || roll >= BOAT_SHARE) continue;
    const cells = [];
    for (let du = -1; du <= 1; du++) for (let dv = -2; dv <= 1; dv++) cells.push(worldCell(spec, side * BOAT_U + du, v + dv));
    if (cells.every(([x, z]) => gen.surfaceY(x, z) <= SEA - BOAT_WATER)) out.push({side, v});
  }
  return out;
}

/**
 * Pure function. The vignette entity of a moored boat (act "boat": vignettes/runtime.js lets the boats system put a real rowboat on the water there):
 * world position of the slot's middle at the water surface, facing out over the water.
 *
 * @param {{x: number, z: number, rot: number}} spec @param {{side: number, v: number}} slot @param {number} n - number of the entity in the plan (its id)
 *
 * @example boatEntity({x: 100, z: 50, rot: 1}, {side: 1, v: -5}, 0).x // 105.5 (facing east, five rows out)
 */
export function boatEntity(spec, {side, v}, n) {
  const [x, z] = worldCell(spec, side * BOAT_U, v);
  return {prop: "", act: "boat", hit: BOAT_HIT, x: x + 0.5, y: SEA + 1, z: z + 0.5, rot: spec.rot, id: `${spec.x},${spec.z}#${n}`};
}

/** Command. The yard on the land: grade, gravel path, the stall with its keeper, the sign, lamp posts, crates. `D` is the deck level. */
function drawYard(b, spec, D, side, name) {
  const f = makeFrame(b, spec.x, spec.z, spec.rot);
  levelTerrain(b, padTarget(spec.x, spec.z, spec.rot, D), CLEAR_ABOVE);
  f.fill(-DECK_HALF + 1, D, 1, DECK_HALF - 1, D, PAD_DEPTH, ID.gravel); // the path inland
  f.fill(-DECK_HALF, D, 0, DECK_HALF, D, 0, ID.oak_planks); // the root row of the deck
  const u0 = side * STALL_U;
  drawFront(offsetFrame(f, u0, STALL_V), D, frontSpec("fishmonger", hash3(spec.x, spec.z, D, PIER_STALL_SALT), "dock"));
  const [sx, sz] = [f.wx(-side * SIGN_U, SIGN_V), f.wz(-side * SIGN_U, SIGN_V)];
  drawSignPost(b, sx, D + 1, sz, f.face(2), ruleApplies(b.era) ? name.toUpperCase() : OLD_SIGN_TEXT, "sign", ...SIGN_SIZE);
  for (const u of [-DECK_HALF - 1, DECK_HALF + 1]) drawLamp(f, u, D, 1);
  f.set(-side * (STALL_U + 1), D + 1, STALL_V + 1, ID.barrel); f.set(-side * (STALL_U + 1), D + 1, STALL_V + 2, ID.crate);
}

/** Command. The walkway and head over the water: planks, posts to the bed, rails with lantern posts, the two fishers with their tanks, the moorings. `slots` are the boat slots in use. */
function drawDeck(b, spec, D, slots) {
  const {len} = spec, f = makeFrame(b, spec.x, spec.z, spec.rot), lastRow = -len - HEAD_DEPTH + 1, headRow = lastRow + 1;
  for (let v = -1; v >= lastRow; v--) {
    const half = v > -len ? DECK_HALF : HEAD_HALF, plank = v > -len && (v & 1) ? ID.pine_planks : ID.oak_planks;
    f.fill(-half, D, v, half, D, v, plank);
    f.fill(-half, D + 1, v, half, D + CLEAR_ABOVE, v, 0, id => id !== 0);
  }
  for (const [u, v] of postCells(len)) footing(b, f.wx(u, v), D, f.wz(u, v), ID.oak_log);
  const gaps = railGaps(slots), lamps = new Set(lampRows(len));
  for (let v = -1; v >= -len + 1; v--) for (const u of [-DECK_HALF, DECK_HALF]) {
    const gap = gaps.get(`${u},${v}`);
    if (gap === "bollard") f.set(u, D + 1, v, ID.oak_log);
    if (gap) continue;
    f.set(u, D + 1, v, ID.fence);
    if (lamps.has(v)) { f.set(u, D + 2, v, ID.fence); f.set(u, D + 3, v, ID.lantern); }
  }
  for (const u of [-HEAD_HALF + 1, HEAD_HALF - 1]) { // the head: lantern posts one cell in from the edge, so the fishers' casting spot (the edge cell) stays free
    f.fill(u, D + 1, headRow, u, D + 2, headRow, ID.fence); f.set(u, D + 3, headRow, ID.lantern);
  }
  for (const side of [-1, 1]) { // a fish tank for each fisher (occupations/table.js: the fisher's workplace), the fisher beside it
    f.set(side * (HEAD_HALF - 1), D + 1, -len - 1, furnId("fish_tank", f.face(side < 0 ? 1 : 3)));
    f.spawn("gnome", side * (HEAD_HALF - 2), D + 1, -len - 1);
  }
  f.set(-1, D + 1, headRow, ID.barrel); f.set(1, D + 1, headRow, ID.crate);
}

/**
 * Query. The plan of a pier at a site: {kind, name, rect, centre, radius, view, spec, entities, parts}. Parts: the yard on the land (levelled, with
 * the stall) and the deck over the water. Pure of the terrain and the site.
 *
 * @param {object} gen @param {{x: number, z: number, rot: number, len: number, P: number}} spec - shore cell, facing of the water, walkway rows, deck level
 * @returns {object}
 */
export function planPier(gen, spec) {
  const {x, z, rot, len, P} = spec, rectOf = (u0, v0, u1, v1) => localRect(x, z, rot, u0, v0, u1, v1);
  const side = hash3(gen.seed, x, z, GRID.salt + 2) % 2 ? 1 : -1, name = pick(NAMES, hash3(gen.seed, x, z, GRID.salt + 3));
  const padRect = rectOf(-PAD_HALF - PAD_BLEND, 0, PAD_HALF + PAD_BLEND, PAD_DEPTH + PAD_BLEND), deckRect = rectOf(-HEAD_HALF - 1, -len - HEAD_DEPTH, HEAD_HALF + 1, -1);
  const rect = [Math.min(padRect[0], deckRect[0]), Math.min(padRect[1], deckRect[1]), Math.max(padRect[2], deckRect[2]), Math.max(padRect[3], deckRect[3])];
  const slots = boatSlots(gen, spec), [vx, vz] = worldCell(spec, 0, VIEW_V);
  return {
    kind: "pier", type: "pier", name, rect, centre: [(rect[0] + rect[2]) >> 1, (rect[1] + rect[3]) >> 1], radius: Math.hypot(rect[2] - rect[0], rect[3] - rect[1]) / 2,
    view: {x: vx + 0.5, y: P + 1, z: vz + 0.5, yaw: -rot * Math.PI / 2, pitch: VIEW_PITCH}, spec: {...spec, side, slots}, entities: slots.map((slot, n) => boatEntity(spec, slot, n)),
    parts: [{rect: padRect, draw: b => drawYard(b, spec, P, side, name)}, {rect: deckRect, draw: b => drawDeck(b, spec, P, slots)}],
  };
}

/**
 * Pure function. A natural kind row for structures/kinds.js: a pier per grid cell whose shore fits, keeping clear of the plans of the kinds in `earlier`
 * (every kind placed before it), judged by their drawn parts.
 *
 * @param {string[]} earlier - names of the kinds planned before this one
 * @returns {{name: string, cell: number, plan: Function}}
 *
 * @example pierKind(["village"]).name // "pier"
 */
export function pierKind(earlier) {
  return {name: "pier", cell: GRID.cell, plan: (gen, ix, iz, near) => {
    const rnd = rng(hash3(gen.seed, ix, iz, GRID.salt));
    if (rnd() >= GRID.chance) return null;
    const site = findSite(gen, ix, iz, rnd);
    if (!site) return null;
    const plan = planPier(gen, site), clear = plan.parts.map(p => p.rect);
    const blocked = earlier.some(kind => near(kind, plan.rect).some(other => (other.parts?.length ? other.parts : [other]).some(part => clear.some(r => rectsOverlap(r, part.rect ?? other.rect)))));
    return blocked ? null : plan;
  }};
}
