/**
 * Cinder Shoals (owner msg 301: "so many lame underground areas that don't really feel special"; it was a lava sea with a hundred little islands, the same as the rest of the
 * Underworld). Now it is a field of black cinder dunes with lava lying in the troughs between them, ember vents scattered over the crests, and a Cinder Cone with a Great Geyser
 * on top that can be seen from across the cavern.
 *
 *  - Shape: the Underworld numbers of dune_numbers: mostly land, strong ripples (the dunes), the sea lifted a little so the low ground between two dunes is a shallow of lava (the shoals).
 *  - Vents: a small Ember Vent block at about one point in every 42 x 42 cell (vent_layout.js), each on its own timer. Steam first, then a column of fire that burns and throws you
 *    up (vents.js). Learn the hiss, stay clear, or time it and ride one over a gap.
 *  - The Cinder Cone: a cone of ash and obsidian 24 blocks over the sea with a crater, built by `decorateColumn` at the middle of every lens (the Great Geyser stands in its crater).
 *  - Creature: the Cinder Hopper (bestiary/underground/hopper.js).
 * Cost class 2D for the shape (Underworld numbers per column); the vents and the cone are written only into windows that hold one, and each is a pure function of the seed and the cell.
 */
import {ID} from "../../blocks.js";
import {hash3, rand01} from "../../noise.js";
import {CS, MIN_Y, colIndex} from "../../constants.js";
import {SEA_Y} from "../underworld.js";
import {AIR, patchNoise} from "./kit.js";
import {ISLAND, UW_BIG_GROUP, uwPlace} from "./uwkit.js";
import {towardNumbers} from "./uwregions.js";
import {lensPlan, nearColumn, planOf} from "./lens_kit.js";
import {put} from "./nook_props.js";
import {warpFor, warpedOrigin} from "./field.js";
import {ventsIn} from "./vent_layout.js";

/** The numbers the Underworld takes on in the shoals (underworld.js): island threshold (lower is more land), noise scale, hill heights, smooth slopes, ripple height (blocks) and the sea lifted by this much. */
const NUMBERS = {land: -0.35, scale: 80, peak: [0, 3], terrace: 0, dune: 9, sea: 4};
/**
 * The walls fall in patches (kit.js patchNoise, never a roll per cell: that makes a chequer board). One noise of PATCH blocks, thresholds on it: beside lava mostly obsidian, glowing
 * magma rock below EDGE_MAGMA, ash soil over EDGE_ASH; on a floor ash soil, slagrock over FLOOR_SLAG, magma rock under FLOOR_MAGMA. CREST_EMBER is the share of cone cells that are an ember.
 */
const PATCH = 9, EDGE_MAGMA = -0.2, EDGE_ASH = 0.3, FLOOR_SLAG = 0.45, FLOOR_MAGMA = -0.5, CREST_EMBER = 0.03;
/** Places probes: columns round the cone at this far past its foot (blocks) and how many; a visitor arrives on the dunes facing the cone. */
const PROBE_PAST_FOOT = 12, PROBE_COUNT = 8;
/** Hash salt of a cone surface block. */
const SALT_CONE = 9501;

/**
 * The Cinder Cone, in blocks: base radius, height of the rim over the sea (SEA_Y), crater radius, how far the crater floor sits under the rim, and the profile exponent (over 1: a flared foot).
 * The cone is solid from CONE_FOOT up to its surface.
 */
export const CONE = {radius: 20, height: 24, crater: 4, depth: 3.5, curve: 1.5, foot: MIN_Y + 4, rimWidth: 1.5};

/**
 * Pure function. The height (y) of the top solid cell of the Cinder Cone at a distance from its axis, or null outside it.
 *
 * @param {number} r - blocks from the axis
 * @returns {number|null}
 * @example coneTop(0) // SEA_Y + 21 (the crater floor, 3.5 under the rim, rounded)
 * @example coneTop(CONE.crater) // SEA_Y + 24 (the rim)
 * @example coneTop(CONE.radius) // null
 */
export function coneTop(r) {
  if (r >= CONE.radius) return null;
  if (r < CONE.crater) return SEA_Y + Math.round(CONE.height - CONE.depth * (1 - (r / CONE.crater) ** 2));
  return SEA_Y + Math.round(CONE.height * (1 - (r - CONE.crater) / (CONE.radius - CONE.crater)) ** CONE.curve);
}

/**
 * Pure function. The Great Geyser of a lens: the cell of its vent block (the middle of the lens, on the crater floor).
 *
 * @param {{x: number, z: number}} lens - a lens as lensesOf gives it
 * @returns {{x: number, y: number, z: number}}
 * @example greatVent({x: 10.7, z: -3.2}) // {x: 10, y: SEA_Y + 22, z: -4}
 */
export const greatVent = lens => ({x: Math.floor(lens.x), y: coneTop(0) + 1, z: Math.floor(lens.z)});

/**
 * Pure function. The block id of a cone cell: the crater's rim is obsidian, the flank ash soil with seams of magma rock, the inside basalt.
 *
 * @param {number} y @param {number} top - the surface here @param {number} r - blocks from the axis @param {number} roll - 0..1
 * @example coneBlock(100, 100, CONE.crater, 0.5) === ID.obsidian // true (the rim)
 * @example coneBlock(90, 100, 10, 0.5) === ID.basalt // true (inside)
 */
export function coneBlock(y, top, r, roll) {
  if (y < top) return ID.basalt;
  if (Math.abs(r - CONE.crater) <= CONE.rimWidth) return ID.obsidian;
  return roll < CREST_EMBER ? ID.magmarock : ID.ashsoil;
}

/** Command. Writes a Cinder Cone into the window of a chunk column when its middle (`vent`) is near enough, and its vent block on the crater floor. */
function buildCone(env, lens) {
  const {w, wy0, wy1, x0, z0, seed} = env, vent = greatVent(lens);
  if (!nearColumn(x0, z0, CS, vent.x, vent.z, CONE.radius + 1)) return;
  const foot = Math.max(CONE.foot, wy0 + 1);
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const r = Math.hypot(x0 + x - vent.x, z0 + z - vent.z), top = coneTop(r);
    if (top === null) continue;
    const roll = rand01(hash3(seed + SALT_CONE, x0 + x, 0, z0 + z));
    for (let y = foot; y <= Math.min(top, wy1 - 2); y++) w[colIndex(x, y - wy0, z)] = coneBlock(y, top, r, roll);
  }
  put(env, vent.x - x0, vent.y, vent.z - z0, ID.ember_vent);
}

/**
 * Command. Puts an ember vent on the top of the island at each vent point of the grid that lies in the window, if a floor of cinder is there (a vent point over lava has no vent).
 * The floor is found by looking down the column for air over island rock.
 */
function placeVents(env) {
  const {x0, z0, wy0, wy1, seed} = env;
  for (const v of ventsIn(seed, x0, z0, x0 + CS - 1, z0 + CS - 1)) {
    for (let y = wy1 - 2; y > wy0; y--) {
      if (env.code(v.x - x0, y, v.z - z0) === AIR && env.code(v.x - x0, y - 1, v.z - z0) === ISLAND) { put(env, v.x - x0, y, v.z - z0, ID.ember_vent); break; }
    }
  }
}

export const CINDER_SHOALS = {
  id: "cinder_shoals", name: "Cinder Shoals", layer: "underworld", danger: 3, place: uwPlace([100, 280], UW_BIG_GROUP.id), // not `first`: where another lens covers a middle there is no cone, and `spot` keeps Places off that lens
  /** Pure function. The underworld numbers of a column (column.js underworldBiome), blended in by w. */
  uw: (u, w) => towardNumbers(u, w, NUMBERS),
  /**
   * Pure function. Wall block of an exposed cell (paint.js): island cells only, in patches. Black ash soil, slagrock and glowing magma rock in patches on the floor, obsidian and magma rock where lava laps the foot of a dune.
   *
   * @example CINDER_SHOALS.wall({floor: true, lavaNear: false, y: 0}, 4, 0, 0, 1) // 0 or a block id: ash soil unless a patch of slag or magma rock is here
   * @example CINDER_SHOALS.wall({floor: true, lavaNear: false, y: 0}, 5, 0, 0, 1) // 0 (ribs and spires keep the layer's basalt)
   */
  wall(c, code, wx, wz, seed) {
    if (code !== ISLAND) return 0;
    const n = patchNoise(seed, "shoals", wx, c.y, wz, PATCH);
    if (c.lavaNear) return n < EDGE_MAGMA ? ID.magmarock : n > EDGE_ASH ? ID.ashsoil : ID.obsidian;
    if (c.floor) return n > FLOOR_SLAG ? ID.slagrock : n < FLOOR_MAGMA ? ID.magmarock : ID.ashsoil;
    return ID.ashsoil;
  },
  plan: lensPlan("cinder_shoals"),
  /** Command. The vents, and the Cinder Cone at the middle of each lens. Every write is a function of the seed and the cell, so each window draws its own part. */
  decorateColumn(env) {
    placeVents(env);
    for (const lens of planOf(env, "cinder_shoals")?.lenses ?? []) buildCone(env, lens);
  },
  /** Query. The columns Places tries first: a ring round the Cinder Cone (the lens is warped, so the middle is the warped origin of the blob). */
  probes: ({blob, seed}) => {
    const [cx, cz] = warpedOrigin(warpFor(seed), blob.x, blob.z), reach = CONE.radius + PROBE_PAST_FOOT;
    return Array.from({length: PROBE_COUNT}, (_, k) => [Math.round(cx + Math.cos(2 * Math.PI * k / PROBE_COUNT) * reach), Math.round(cz + Math.sin(2 * Math.PI * k / PROBE_COUNT) * reach)]);
  },
  /** Query (generates blocks). A spot is good when the lens has its cone (the vent block stands in the crater). */
  spot: (w, x, y, z, {blob, seed}) => { const [cx, cz] = warpedOrigin(warpFor(seed), blob.x, blob.z), v = greatVent({x: cx, z: cz}); return w.getBlock(v.x, v.y, v.z) === ID.ember_vent; },
  /** Query. What a visitor looks at on arrival: the cone. */
  lookAt: ({blob, seed}) => { const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z); return {x, z}; },
  fog: [0.070, 0.028, 0.012], // hot dark orange
  spawns: [["cinder_hopper", 4]],
  bed: "vent_hiss",
  heat: 0.5,
  blurb: "Black cinder dunes with lava lying in the troughs between them. Ember vents hiss on the crests and throw fire on a timer, and a great cone stands in the middle with a geyser on top.",
  inspect: [
    "Black cinder, ankle deep, still warm. The crest of the dune ahead is steaming.",
    "An ember vent. Where it hisses, stay off it: fire comes next.",
    "Lava in the trough between two dunes, a block deep and no wider than a road.",
    "The cone is built of ash and glass. Something at the top lights the whole cavern now and then.",
  ],
};
