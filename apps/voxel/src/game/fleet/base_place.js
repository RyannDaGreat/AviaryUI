/**
 * Where the airbase is and what stands on it (no imports, so the universe atlas and the menus read it cheaply; base_site.js draws the ground from it, baseops.js fills it).
 * The airbase is a fixed site of the universe seed on flat-ish land west of the spawn: a runway, an apron with hangars, a control tower, a fuel dump and anti-air guns.
 * An enemy garrison holds it (pirate crew, enemy planes on the apron, live anti-air guns) until the player captures it (`/mission capture`); then the same posts and
 * the apron fill with friendly crew and planes, and the guns turn on enemy raiders.
 *
 * Local frame: u runs east (planes face +u, the runway's direction), v runs south, y is world height. `L` is the pad's ground level (the top block of the pad).
 */

/**
 * The bases. x, z: the middle; L: the pad's ground level (found with agents/.scratchpad/fleet290/findland3.mjs and levelof2.mjs: the median of the sample world's ground under
 * the pad, so that the cut and the fill are small); reach: half the side of the square round the middle that a plan stays inside (FOOTPRINT plus its skirt), read by the generator.
 */
export const BASES = [{id: "airbase", name: "Military Airbase", x: -1440, z: -620, L: 44, reach: 114}];

/**
 * The levelled pad, in local u, v (inclusive): it holds everything the base draws (runway ends, hangars at the north, the gun posts behind them, the fuel dump at the south), and a
 * skirt of `skirt` blocks round it where the ground blends back. A tight rectangle, not a disc: the less ground a base takes, the fewer natural structures it cuts.
 */
export const FOOTPRINT = {u0: -98, u1: 98, v0: -62, v1: 52, skirt: 14};

/** The runway: from u0 to u1 along the middle line, `half` blocks to each side of it (a fighter takes off in about 25 blocks; a glider on a tow, 15 wide, fits). */
export const RUNWAY = {u0: -92, u1: 92, half: 6};
/** The apron: the parking area beside the runway on its north side (v < 0), and the hangars behind it. */
export const APRON = {u0: -92, u1: 62, v0: -32, v1: -8};

/**
 * The apron's plane slots (u, v of the plane's middle, and its type). Planes face +u. A fighter is 15 wide and 18 long, the bomber 17 wide and 26 long, so 22 blocks
 * between neighbours keep them clear. The enemy garrison holds all six; the friends hold the same six after the capture.
 */
export const APRON_SLOTS = [
  {u: -80, v: -20, type: "fighter"}, {u: -58, v: -20, type: "fighter"}, {u: -36, v: -20, type: "attack_jet"},
  {u: -10, v: -20, type: "bomber"}, {u: 20, v: -20, type: "vtol_jet"}, {u: 44, v: -20, type: "helicopter"},
];
/** What waits only for friends (after the capture): a biplane tug at the head of the runway with a glider hitched behind it, and a blimp on the south field. */
export const FRIEND_EXTRAS = {tug: {u: -64, v: 0}, blimp: {u: -50, v: 36}};
/** Where the crew stands (u, v, kind "marine" or "pilot"): between the hangars and the apron, by the tower, at the fuel dump and the runway's end. */
export const CREW_POSTS = [
  {u: -70, v: -30, kind: "marine"}, {u: -30, v: -30, kind: "pilot"}, {u: 10, v: -30, kind: "marine"},
  {u: 0, v: 24, kind: "marine"}, {u: 60, v: 18, kind: "marine"}, {u: -40, v: 10, kind: "pilot"},
];
/** The anti-air guns (u, v): two by the runway's ends, two behind the hangars. A gun's muzzle is GUN_HEIGHT over the ground. */
export const GUN_POSTS = [{u: -72, v: 18}, {u: 78, v: 16}, {u: -20, v: -58}, {u: 40, v: -58}];
export const GUN_HEIGHT = 3;

/**
 * Pure function. World x, z of a local point of a base.
 *
 * @param {{x: number, z: number}} base @param {number} u @param {number} v
 * @returns {number[]} [x, z]
 * @example toWorld(BASES[0], 10, -20) // [-1430, -640]
 */
export const toWorld = (base, u, v) => [base.x + u, base.z + v];

/**
 * Pure function. The base nearest to a point.
 * @example nearestBase(-1300, -640).id // "airbase"
 */
export const nearestBase = (x, z) => BASES.reduce((a, b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a);

/** The planes face east: yaw 0 faces -z, so -PI/2 faces +x (the same as the carrier). */
export const BASE_YAW = -Math.PI / 2;
