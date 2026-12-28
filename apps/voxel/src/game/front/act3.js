/**
 * Act III of the Front (owner msg 291: "keep expanding it"): the geometry and the fixed places of the last six missions, as plain data and small pure functions that the generator
 * (gen.js, pieces.js, draw_act3.js), the runtime (steps3.js) and the tests all read. No DOM, no three.js.
 *
 * The missions (route.js): Dustroad Convoy (escort trucks along a road of ambushes), Ironspan Viaduct (blow the supports of a canyon bridge), the Steelfields (a tank breaks three gun lines),
 * Longshore (land from a carrier in boats under coast guns), Skyhammer (mark strongholds with smoke so a squadron bombs them) and Ironhold (the last fortress and its walker).
 *
 * Glossary: charge = a Blast Keg set at a viaduct pylon; stronghold = a fortified hill the squadron must bomb; squadron = the friendly planes that come when a smoke cloud marks a stronghold.
 */
import {LAND_Y, SEA_Y} from "./age.js";
import {smoothstep} from "../noise.js";

/** The mission starts (x) of Act III, in order: the stretch of each is up to the next (the last ends at END_X). */
export const A3 = {convoy: 3800, viaduct: 4250, steel: 4700, shore: 5100, strike: 5560, ironhold: 5980};

/** Dustroad Convoy: where the trucks start (x), how many, the gap between them (blocks), their speed (blocks per second), and the x of the depot gate they must reach. */
export const CONVOY = {start: 3840, trucks: 3, gap: 7, speed: 2.6, depot: 4235, ambushes: [3960, 4070, 4175]};

/** Ironspan canyon: x range of its deepest part, how deep it cuts under the land (blocks), the slope's length at each end. The deck's height, and the deck's flat approaches (x range). */
export const CANYON = {x0: 4410, x1: 4550, depth: 26, edge: 12};
export const VIADUCT_Y = LAND_Y + 3, VIADUCT = {x0: 4396, x1: 4564};
/** Viaduct: half width of the deck, spacing of the truss posts, truss height over the deck, spacing of the pylons from the canyon's start, half side of a pylon, how far a pylon goes down (blocks under the deck). */
export const DECK = {half: 6, post: 6, truss: 4, pylon: 30, pylonHalf: 1, down: 46};
/** The charges: a Blast Keg on the deck at each of these x, `dz` blocks off the road's middle, one block over the deck. */
export const CHARGES = {xs: [4440, 4470, 4500, 4530], dz: 3};

/** The Steelfields: where the waiting Vanguard tank stands (x), and the x of each of the three gun lines. */
export const STEEL = {tank: 4725, lines: [4800, 4900, 5000]};

/** Longshore bay: the water's x range (full width of the corridor), the slope at each end, the depth under the land. The carrier moored in it: x range of its flight deck, half width, deck height. */
export const SHORE_BAY = {x0: 5200, x1: 5440, edge: 22, depth: 14};
export const CARRIER = {x0: 5198, x1: 5294, half: 13, deckY: SEA_Y + 7};
/** The landing boats: x and offsets from the road's middle (blocks), moored just off the carrier's east end (jump in from the deck's edge, then right click one). Rowboats of the game's own boats/. */
export const SHORE_BOATS = [-8, 0, 8].map((dz, i) => ({key: `shore${i}`, x: CARRIER.x1 + 4, dz}));

/** Skyhammer strongholds: centre x and the offset from the road's middle (blocks), and how near (blocks) a squadron's bombs must fall to count. */
/** Where the Pale Strider stands: on the plains road between the second and third stronghold. */
export const STRIDER_PAD = {x: 5860, dz: 0};
export const STRONGHOLDS = {sites: [{x: 5680, dz: 30}, {x: 5800, dz: -32}, {x: 5920, dz: 30}], radius: 26};

/** Ironhold: the walls across the road (x), the courtyard the Colossus holds (x, z middle at the road), the keep, and the x of the flag at the end. */
export const IRONHOLD = {outer: 6020, inner: 6140, courtyard: 6300, keep: 6405, flag: 6440};

/**
 * Pure function. How deep the canyon cuts at x: 0 outside, CANYON.depth in the middle, steep ends.
 * @example canyonDepth(4480) // 26
 * @example canyonDepth(4300) // 0
 */
export const canyonDepth = x => CANYON.depth * smoothstep(CANYON.x0 - CANYON.edge, CANYON.x0, x) * (1 - smoothstep(CANYON.x1, CANYON.x1 + CANYON.edge, x));

/**
 * Pure function. How much the viaduct's approaches level the ground at a cell: 1 on the road within the deck's x range, fading over 24 blocks along and 8 across; 0 in the canyon.
 * @param {number} x @param {number} off - distance from the road's middle
 * @example viaductWeight(4400, 0) // 1
 * @example viaductWeight(4480, 0) // 0
 * @example viaductWeight(4000, 0) // 0
 */
export const viaductWeight = (x, off) => (1 - smoothstep(0, 24, Math.max(VIADUCT.x0 - x, x - VIADUCT.x1, 0))) * (1 - smoothstep(8, 16, off)) * (1 - Math.min(1, canyonDepth(x) / 4));

/**
 * Pure function. How deep Longshore bay is cut: 0 on land, SHORE_BAY.depth in the middle, sloping over `edge` blocks at each end.
 * @example shoreDepth(5300) // 14
 * @example shoreDepth(5000) // 0
 */
export const shoreDepth = x => SHORE_BAY.depth * smoothstep(SHORE_BAY.x0 - SHORE_BAY.edge, SHORE_BAY.x0, x) * (1 - smoothstep(SHORE_BAY.x1, SHORE_BAY.x1 + SHORE_BAY.edge, x));

/**
 * Pure function. Whether a point is in the stretch of the bay that holds water.
 * @example inShoreBay(5300) // true
 * @example inShoreBay(5100) // false
 */
export const inShoreBay = x => x >= SHORE_BAY.x0 - SHORE_BAY.edge && x <= SHORE_BAY.x1 + SHORE_BAY.edge;

/**
 * Pure function. The block position [x, y, z-offset] of each charge of the viaduct, as (local x, y over the world, dz from the road's middle).
 * @example chargeSpots()[0] // [4440, 48, 3]
 */
export const chargeSpots = () => CHARGES.xs.map(x => [x, VIADUCT_Y + 1, CHARGES.dz]);
