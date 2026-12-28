/**
 * Lava Delta (agents/plans/underground_biomes.md, U5; owner msg 301 asked for a shape of its own). A delta is a river that spreads out and slows down, so this one has a source in the
 * middle and a plain at its rim:
 *
 *  - The Head: at the middle of each lens a mound of slate with a crater of lava on top and three streams of lava running down its flanks into the channels (decorateColumn).
 *  - The braids: round the Head the lava runs in many channels between banks of black slate (ridged noise, as before).
 *  - The cooling plain: toward the rim the channels thin out and the banks flatten (`shapeAt`). Over the thin channels the lava has cooled to a crust: Lava Crust blocks (lava_blocks.js),
 *    black plates with orange seams that give way a second after you step on them (crust.js). Run across, or take the open lava round the plate.
 *  - Creatures: the magma eel and the fire minnow (bestiary/underground/delta.js), as before.
 * Cost class 2D (underworld numbers per column from one division); the Head and the crust are written only into windows that hold them, each a pure function of the seed and the cell.
 */
import {lerp, smoothstep, hash3, rand01} from "../../noise.js";
import {ID} from "../../blocks.js";
import {CS, MIN_Y, colIndex} from "../../constants.js";
import {SEA_Y} from "../underworld.js";
import {AIR, patchNoise} from "./kit.js";
import {ISLAND, UW_DELTA_GROUP, toward, towardPair, uwPlace} from "./uwkit.js";
import {warpFor, warpedOrigin} from "./field.js";
import {lensPlan, nearColumn, planOf} from "./lens_kit.js";

/** The mask code of lava (shape.js LAVA; not imported: shape.js imports the biome index, which imports this file). */
const LAVA = 2;
/** The walls fall in patches of PATCH blocks (one noise, thresholds on it): ash on a floor above FLOOR_ASH, magma rock beside lava below EDGE_MAGMA, the layer's glass on a side above SIDE_GLASS. */
const PATCH = 8, FLOOR_ASH = 0.4, EDGE_MAGMA = -0.3, SIDE_GLASS = 0.5;

/**
 * The shape numbers of three zones, each {land: island threshold (lower is more land), ridge: share of ridged noise (lava in channels), peak: [lowest, highest] bank height over the shore
 * (blocks), terrace: step (0 smooth)}: the core round the Head (mostly land), the braids (about 75% land, many channels), the cooling plain (broad flat banks, thin channels).
 */
const ZONES = {core: {land: 0.05, ridge: 0.6, peak: [3, 8], terrace: 2}, braid: {land: -0.1, ridge: 1, peak: [2, 6], terrace: 2}, plain: {land: -0.3, ridge: 0.7, peak: [1, 2], terrace: 0}};
/** Where the zones change, as a share of the lens radius from the middle (0) to the rim (1): core into braids between CORE, braids into plain between BRAID. */
const CORE = [0.12, 0.3], BRAID = [0.5, 0.8];
/** Over the plain (from this share of the radius) the lava channels crust over: the share of channel cells under a plate grows from CRUST_AT_EDGE at the start to CRUST_AT_RIM at the rim, in patches of CRUST_PATCH blocks. */
const PLAIN_FROM = 0.55, CRUST_SHARE = [0.25, 0.7], CRUST_PATCH = 12;

/**
 * Pure function. The shape numbers at a share of the way from the middle of the lens to its rim.
 *
 * @param {number} d - 0 at the middle, 1 at the rim
 * @returns {{land: number, ridge: number, peak: number[], terrace: number}}
 * @example shapeAt(0).land // 0.05 (the core is land)
 * @example shapeAt(0.4).ridge // 1 (the braids are all channels)
 * @example shapeAt(1).peak // [1, 2] (low flat banks on the plain)
 * @example shapeAt(0.9).terrace // 0
 */
export function shapeAt(d) {
  const a = smoothstep(CORE[0], CORE[1], d), b = smoothstep(BRAID[0], BRAID[1], d), mix = (key) => {
    const [c, br, p] = [ZONES.core[key], ZONES.braid[key], ZONES.plain[key]], pair = Array.isArray(c);
    return pair ? c.map((v, i) => lerp(lerp(v, br[i], a), p[i], b)) : lerp(lerp(c, br, a), p, b);
  };
  return {land: mix("land"), ridge: mix("ridge"), peak: mix("peak"), terrace: mix("terrace")};
}

/**
 * The Head, in blocks: base radius, height of its rim over the sea (SEA_Y), crater radius, depth of the crater under the rim, the profile exponent (over 1: a flared foot), the foot of the fill,
 * the number of streams of lava down the flanks, their width, and how far (radians) a stream wanders on its way down.
 */
export const HEAD = {radius: 26, height: 22, crater: 6, depth: 4, curve: 1.6, foot: MIN_Y + 4, streams: 3, streamWidth: 2.2, wander: 0.5};
/** Hash salt of the Head's turn (where its first stream runs) and of a surface roll. */
const SALT_HEAD = 9601, SALT_ROLL = 9602;
/** The share of the Head's slate surface that is glowing magma rock. */
const SEAM_SHARE = 0.06;

/**
 * Pure function. The height of the Head's surface at a distance from its axis, or null outside it: the flared flank to the rim, then the crater floor.
 *
 * @param {number} r - blocks from the axis
 * @returns {number|null}
 * @example headTop(HEAD.radius) // null
 * @example headTop(HEAD.crater) === SEA_Y + HEAD.height // true (the rim)
 * @example headTop(0) === headTop(HEAD.crater) - HEAD.depth // true (the crater floor)
 */
export function headTop(r) {
  if (r >= HEAD.radius) return null;
  const flank = rr => SEA_Y + Math.round(HEAD.height * (1 - (rr - HEAD.crater) / (HEAD.radius - HEAD.crater)) ** HEAD.curve);
  return r < HEAD.crater ? flank(HEAD.crater) - Math.round(HEAD.depth * (1 - (r / HEAD.crater) ** 2)) : flank(r);
}

/**
 * Pure function. Whether a cell at (dx, dz) from the Head's axis lies in one of its streams of lava: within half a stream's width of a line that runs out from the crater at one of
 * `streams` angles (the first at `turn`) and wanders a little as it goes down.
 *
 * @param {number} dx @param {number} dz @param {number} turn - radians
 * @returns {boolean}
 * @example inStream(10, 0, 0) // true (on the first stream's line)
 * @example inStream(0, 10, 0.3) // false
 */
export function inStream(dx, dz, turn) {
  const r = Math.hypot(dx, dz);
  if (r < HEAD.crater - 1 || r >= HEAD.radius) return false;
  const angle = Math.atan2(dz, dx);
  for (let k = 0; k < HEAD.streams; k++) {
    const line = turn + (2 * Math.PI * k) / HEAD.streams + HEAD.wander * Math.sin((r / HEAD.radius) * 2 * Math.PI + k), off = Math.atan2(Math.sin(angle - line), Math.cos(angle - line));
    if (Math.abs(r * Math.sin(off)) <= HEAD.streamWidth / 2 && Math.abs(off) < Math.PI / 2) return true;
  }
  return false;
}

/** Command. Writes the Head of a lens into the window of a chunk column when it is near enough: slate over a basalt body, lava in the crater and in the streams. */
function buildHead(env, lens) {
  const {w, wy0, wy1, x0, z0, seed} = env, ax = Math.floor(lens.x), az = Math.floor(lens.z);
  if (!nearColumn(x0, z0, CS, ax, az, HEAD.radius + 1)) return;
  const turn = rand01(hash3(seed + SALT_HEAD, ax, 0, az)) * 2 * Math.PI, rim = headTop(HEAD.crater), foot = Math.max(HEAD.foot, wy0 + 1);
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const dx = x0 + x - ax, dz = z0 + z - az, r = Math.hypot(dx, dz), top = headTop(r);
    if (top === null) continue;
    const roll = rand01(hash3(seed + SALT_ROLL, x0 + x, 0, z0 + z)), stream = inStream(dx, dz, turn);
    for (let y = foot; y <= Math.min(r < HEAD.crater ? rim - 1 : top, wy1 - 2); y++) {
      const i = colIndex(x, y - wy0, z);
      if (r < HEAD.crater && y > top) w[i] = ID.lava_8; // the crater is full to just under the rim
      else if (y < top) w[i] = ID.basalt;
      else w[i] = stream ? ID.lava_8 : roll < SEAM_SHARE ? ID.magmarock : ID.delta_slate;
    }
  }
}

/**
 * Command. Lays Lava Crust over the lava of the cooling plain: on the cells of the sea surface (SEA_Y) that hold lava under open air, in patches, more of them the nearer the rim.
 */
function crustPlain(env, lenses) {
  const {w, wy0, wy1, x0, z0, seed} = env;
  if (SEA_Y <= wy0 || SEA_Y >= wy1 - 1) return;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = x0 + x, wz = z0 + z;
    let d = Infinity;
    for (const l of lenses) d = Math.min(d, Math.hypot(wx - l.x, wz - l.z) / l.r);
    if (d < PLAIN_FROM || d >= 1 || env.code(x, SEA_Y, z) !== LAVA || env.code(x, SEA_Y + 1, z) !== AIR) continue;
    const share = lerp(CRUST_SHARE[0], CRUST_SHARE[1], smoothstep(PLAIN_FROM, 1, d)), n = 0.5 + 0.5 * patchNoise(seed, "delta_crust", wx, 0, wz, CRUST_PATCH);
    if (n < share) w[colIndex(x, SEA_Y - wy0, z)] = ID.lava_crust;
  }
}

/** Places probes: columns round the Head this far past its foot (blocks), and how many; a visitor arrives on the banks facing the Head. */
const PROBE_PAST_FOOT = 14, PROBE_COUNT = 8;

export const LAVA_DELTA = {
  id: "lava_delta", name: "Lava Delta", layer: "underworld", danger: 4,
  place: uwPlace([130, 240], UW_DELTA_GROUP.id), // not `first`: where another lens covers a middle there is no Head, and `spot` keeps Places off that lens
  island: "delta_slate",
  /**
   * Pure function. Wall block of an exposed cell (paint.js): island cells only, in patches (kit.js patchNoise, never a roll per cell: that makes a chequer board). A floor: slate, with patches of ash;
   * beside lava, glowing magma rock in patches; a side: slate, else the layer's cinder glass.
   *
   * @example LAVA_DELTA.wall({floor: true, lavaNear: false, y: 0}, 3, 0, 0, 1) // 0 (rock that is not an island keeps the layer's block)
   * @example [ID.delta_slate, ID.ash].includes(LAVA_DELTA.wall({floor: true, lavaNear: false, y: 0}, 4, 5, 5, 1)) // true
   */
  wall: (c, code, wx, wz, seed) => {
    if (code !== ISLAND) return 0;
    const n = patchNoise(seed, "delta", wx, c.y, wz, PATCH);
    if (c.floor) return c.lavaNear && n < EDGE_MAGMA ? ID.magmarock : n > FLOOR_ASH ? ID.ash : ID.delta_slate;
    return n < SIDE_GLASS ? ID.delta_slate : 0;
  },
  /**
   * Pure function. The underworld numbers of a column (column.js underworldBiome), blended in by w: core, braids and plain by the share of the way from the middle of the lens to its rim
   * (the hit carries `rim` and `r`: d = 1 - rim / r). Without a hit (a test calling it bare) the braids.
   *
   * @example LAVA_DELTA.uw({land: 0.2}, 1, 1, 0, 0, {rim: 100, r: 100}).land // 0.05 (the middle: the core)
   * @example LAVA_DELTA.uw({land: 0.2}, 1, 1, 0, 0, {rim: 0.1, r: 100}).terrace // 0 (the rim: the plain)
   */
  uw: (u, w, seed, x, z, hit) => {
    const s = shapeAt(hit ? 1 - hit.rim / hit.r : (BRAID[0] + CORE[1]) / 2);
    return {...u, land: lerp(u.land, s.land, w), ridge: lerp(u.ridge ?? 0, s.ridge, w), peak: towardPair("peak", u.peak, s.peak, w), terrace: toward("terrace", u.terrace, s.terrace, w), fall: toward("fall", u.fall, 0, w)};
  },
  plan: lensPlan("lava_delta"),
  /** Command. The Head at the middle of each lens, and the crust over the channels of its cooling plain. */
  decorateColumn(env) {
    const lenses = planOf(env, "lava_delta")?.lenses ?? [];
    for (const lens of lenses) buildHead(env, lens);
    crustPlain(env, lenses);
  },
  /** Query. The columns Places tries first: a ring round the Head (the lens is warped, so the middle is the warped origin of the blob). */
  probes: ({blob, seed}) => {
    const [cx, cz] = warpedOrigin(warpFor(seed), blob.x, blob.z), reach = HEAD.radius + PROBE_PAST_FOOT;
    return Array.from({length: PROBE_COUNT}, (_, k) => [Math.round(cx + Math.cos(2 * Math.PI * k / PROBE_COUNT) * reach), Math.round(cz + Math.sin(2 * Math.PI * k / PROBE_COUNT) * reach)]);
  },
  /** Query (generates blocks). A spot is good when the lens has its Head (another biome that outranks the Delta may cover the middle): the Head's crater holds lava. */
  spot: (w, x, y, z, {blob, seed}) => { const [cx, cz] = warpedOrigin(warpFor(seed), blob.x, blob.z); return w.getBlock(Math.floor(cx), headTop(HEAD.crater) - 1, Math.floor(cz)) === ID.lava_8; },
  /** Query. What a visitor looks at on arrival: the Head. */
  lookAt: ({blob, seed}) => { const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z); return {x, z}; },
  fog: [0.100, 0.030, 0.008], // hot orange
  spawns: [["magma_eel", 2, {lava: true}], ["fire_minnow", 3, {lava: true}]],
  bed: "lava_gurgle",
  /** The Places row arrives at dawn: that is when the school runs up the channels. */
  time: 0.02,
  blurb: "Lava runs out from a smoking mound in the middle in braided channels between banks of black slate, and cools to a crust on the plain at the rim. A glowing school runs the channels at dawn, and the eels follow it to the banks.",
  inspect: [
    "Black slate in thin layers, warm on the side facing the channel.",
    "The lava here moves. It runs between the banks and out toward the sea.",
    "Black plates over the lava, with orange seams. They hold a step, then give way.",
    "Something long and dark slid under the glow just now.",
  ],
};
