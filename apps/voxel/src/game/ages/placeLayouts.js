/**
 * Layout data of the seven Ages built after the first three (layouts.js holds those): where the ground lies, where the machines, notes
 * and vaults stand. Plain data shared by the generators (gen/<age>.js), the machines (mech/<age>.js) and the catalog (spawn points and
 * notes). x east, y up, z south; all numbers are world blocks.
 */

/* ---------------------------------------------------------------- Gloam Orchard ---------------------------------------------------------------- */

/**
 * The crater: the floor's top block y, the flat floor radius, the wall radius at the rim (noise moves it), the plateau's height around it,
 * and the lip: from `lipY` up the wall leans inward `lean` blocks per block, so the rim hangs over the orchard like the edge of a skylight.
 */
export const GLOAM = {floor: 40, flat: 40, wall: 50, plateau: 76, lipY: 64, lean: 0.55};
/** Lantern stands (x, z) in the order of their numbers, the three sleeper buds (x, z), and how far a lantern's light reaches a bud. */
export const GLOAM_LAMPS = [[-8, 6], [-1, -6], [7, 3], [22, -14]];
export const GLOAM_BUDS = [[-14, -4], [12, -8], [0, 14]];
export const GLOAM_REACH = 14;
/** Height of a lantern block above the floor, and of a bud. */
export const GLOAM_LAMP_UP = 3, GLOAM_BUD_UP = 2;
/** The orchard grid: x and z ranges and spacing of the sleeping trees. */
export const GLOAM_ORCHARD = {x0: -30, x1: 30, z0: -30, z1: 26, step: 6};
/** The ladder stalk at the north wall, the spiral of steps round it, and the ledge with the vault cut into the wall behind it. */
export const GLOAM_STALK = {x: 0, z: -40, r: 2.6, top: 62};
export const GLOAM_VAULT = {x0: -5, x1: 5, z0: -58, z1: -50, floor: 62, height: 5, chest: [-3, 63, -56], lamp: [0, 63, -57], book: [3, 63, -56], ledgeZ: -44};
export const GLOAM_ARRIVAL = {spawn: [0.5, 41, 34.5], yaw: 0, lectern: [3, 41, 35], note: [-3, 41, 35]};
/** The note stand on the ledge, just inside the vault door. */
export const GLOAM_NOTE_LEDGE = [-2, 63, -51];
/** The gardener's hut west of the orchard: corner x, z, size, and the stand of the pruning notes inside. */
export const GLOAM_HUT = {x: -38, z: -6, w: 7, d: 9, note: [-35, 41, -2]};

/* ---------------------------------------------------------------- Tallow Moor ---------------------------------------------------------------- */

/**
 * The moor: ground level at the bog's shore, the bog (centre, radius, water surface y, floor y), the island in it (radius, top y), and the
 * hills: they rise up to `hills` blocks away from the shore over `hillRamp` blocks.
 */
export const MOOR = {ground: 40, bog: {x: 0, z: 0, r: 34, water: 38, floor: 34}, island: {r: 9, top: 40}, hills: 7, hillRamp: 30};
/**
 * The four cairns in the order of their pale bands (1, 2, 3, 4), which is the order they must be lit in. Each is a stone cone at [x, z]
 * with its lamp niche on the side that faces the bog. The trail from the arrival passes them in another order (MOOR_TRAIL).
 */
export const MOOR_CAIRNS = [
  [36, -40], [-48, 18], [46, 22], [-38, -38],
];
/** The trail of flat stones, as points [x, z]: from the arrival past the cairns of 3, 1, 4 and 2 bands, by the bothy and back. */
export const MOOR_TRAIL = [[0, 44], [41, 20], [32, -36], [-34, -34], [-43, 16], [-24, 36], [0, 44]];
/** Height of a cairn's lamp above the ground, the cairn's height and its base radius. */
export const MOOR_LAMP_UP = 2, MOOR_CAIRN_H = 6, MOOR_CAIRN_R = 2.6;
/** The causeway from the south shore to the island: x half width, and its four segments (z from, z to), raised one by one. Top block y. */
export const MOOR_CAUSEWAY = {half: 1, top: 39, segments: [[33, 28], [27, 22], [21, 16], [15, 10]]};
/** The chandlery on the island: wall box, floor y, the gate cells in its south door, the big lamp, the vault things. */
export const MOOR_CHANDLERY = {x0: -4, x1: 4, z0: -5, z1: 4, floor: 40, height: 5, gate: [[-1, 41, 4], [0, 41, 4], [1, 41, 4], [-1, 42, 4], [0, 42, 4], [1, 42, 4]],
  lamp: [0, 41, -3], chest: [-3, 41, -3], shrine: [3, 41, -3], book: [3, 41, 1], note: [-3, 41, 1]};
export const MOOR_ARRIVAL = {spawn: [0.5, 41, 46.5], yaw: 0, lectern: [3, 41, 47], note: [-3, 41, 47]};
/** The shepherd's bothy on the south-west moor, where the lamplighter's log lies. */
export const MOOR_BOTHY = {x: -24, z: 40, note: [-22, 41, 42]};
/** Fog scale with n cairns lit in order (0..4): the fog pulls back with each. */
export const MOOR_FOG = [0.3, 0.42, 0.56, 0.72, 1.0];

/* ---------------------------------------------------------------- Kilnglass ---------------------------------------------------------------- */

/** Dunes: the top block of every flat place (temple yard, rims, mesa), how high the dunes rise over it, and the gorge's floor. */
export const KILN = {top: 45, dunes: 5, gorge: {x0: 22, x1: 41, floor: 24}};
/** The furnace temple: wall box, floor, height, the lens on its roof, the crank inside that turns it. */
export const KILN_TEMPLE = {x0: -7, x1: 7, z0: -7, z1: 7, floor: 45, height: 8, lens: [0, 54, 0], crank: [0, 46, 3]};
/** The lens throws its bright spot on a ring round the temple: radius and the heading (0 north, clockwise in eighths) that lands in the kiln. */
export const KILN_RING = {r: 14, kiln: 1, start: 4};
/** The kiln: a brick beehive at (x, z) with its door west, three fire grates in its wall, the pour lever, and the channel east to the gorge. */
export const KILN_FURNACE = {x: 10, z: -10, r: 4, height: 7, grates: [[10, 46, -14], [10, 46, -6], [13, 46, -13]], lever: [13, 46, -7], channel: {x0: 14, z: -10}};
/** The glass bridge the pour makes: across the gorge at the channel's z, three wide. */
export const KILN_BRIDGE = {x0: 22, x1: 41, z: -10, half: 1};
/** The cooling house on the far mesa: a glass dome with the vault things. */
export const KILN_VAULT = {x: 54, z: -10, r: 5, chest: [52, 46, -12], shrine: [54, 46, -14], book: [56, 46, -12], note: [54, 46, -7]};
export const KILN_ARRIVAL = {spawn: [-23.5, 46, 0.5], yaw: -Math.PI / 2, lectern: [-23, 46, 3], note: [-23, 46, -3]};
/** The lensmaker's ledger inside the temple. */
export const KILN_LEDGER = [-4, 46, -4];

/* ---------------------------------------------------------------- Hushbell ---------------------------------------------------------------- */

/**
 * The valley: floor top block y, half width of its flat floor (x), where the north cliff starts (z) and how steeply it rises, where the
 * south end closes, the mountains' greatest height.
 */
export const HUSH = {floor: 44, half: 26, cliffZ: -66, cliffRise: 3, southZ: 66, peak: 92};
/** The four bell towers (x, z), in the order the horn plays them; each stands on a rise `rise` blocks high. */
export const HUSH_TOWERS = [[-20, -36], [18, -16], [-18, 8], [20, 30]];
export const HUSH_RISE = 3;
/** The tune the gate wants: the shutter setting (0..3: one to four slats open) of each tower, in tower order; the pitch of each setting. */
export const HUSH_TUNE = [2, 0, 3, 1];
export const HUSH_PITCH = [1, 1.26, 1.5, 2];
/** The gate wall across the valley head (x0..x1, up to y1, z0..z1), the ice in its doorway, the hall behind it, the horn in front. */
export const HUSH_WALL = {x0: -30, x1: 30, y1: 60, z0: -66, z1: -64};
export const HUSH_GATE = {x0: -4, x1: 4, y0: 45, y1: 52, z0: -66, z1: -64, horn: [0, 45, -59]};
export const HUSH_HALL = {x0: -8, x1: 8, z0: -80, z1: -67, floor: 44, height: 9, chest: [-4, 45, -76], shrine: [0, 45, -78], book: [4, 45, -76], note: [0, 45, -72]};
/** The carved map beside the gate: a dressed panel on the wall face (x0..x1, y0..y1 at z) where each tower's setting is carved at its place. */
export const HUSH_PANEL = {x0: 7, x1: 17, y0: 45, y1: 54, z: -64};
export const HUSH_ARRIVAL = {spawn: [0.5, 45, 54.5], yaw: 0, lectern: [3, 45, 55], note: [-3, 45, 55]};
/** The bell-ringer's note in the first tower. */
export const HUSH_RINGER = [-20, 48, -35];

/* ---------------------------------------------------------------- Ropeway ---------------------------------------------------------------- */

/** The canyon: floor top block y, rim top block y, half width of the open air between its walls (x), and the stone arch across it (z, top y). */
export const ROPE = {floor: 36, rim: 76, half: 20, arch: {z: 40, top: 66}};
/** Where the car's floor stands at each stop: the station on the west wall, then the three ledges on the east wall, low to high. */
export const ROPE_STOPS = [[-19.5, 51, 0.5], [19.5, 47, -9.5], [19.5, 59, -23.5], [19.5, 73, -37.5]];
/** The ledges cut into the walls, one per stop: box x0..x1, z0..z1 and the floor's top block y. */
export const ROPE_LEDGES = [
  {x0: -27, x1: -20, z0: -7, z1: 8, floor: 50},
  {x0: 20, x1: 27, z0: -14, z1: -5, floor: 46},
  {x0: 20, x1: 27, z0: -28, z1: -19, floor: 58},
  {x0: 20, x1: 28, z0: -42, z1: -33, floor: 72},
];
/**
 * The station: the sluice lever by the spring, the glass-fronted drum (water cells x, z, y0..y1) the spring fills, the winch lamps, the
 * three counterweights (x, the hooks' z, the hung and resting y, the lever x beside each), and the lever that sends the car.
 */
export const ROPE_STATION = {sluice: [-26, 51, 5], drum: {x: -28, z: 3, y0: 51, y1: 57}, lamps: [[-21, 52, -4], [-21, 52, 5]],
  weights: {x: -25, zs: [-4, -2, 0], hung: 54, rest: 51, leverX: -24}, send: [-21, 51, 2]};
/** On each ledge (index 1..3): the lever that calls the car or sends it back to the station, the ledge lamp, and the house. */
export const ROPE_LEDGE_THINGS = [null,
  {lever: [21, 47, -7], lamp: [21, 48, -13], house: {x0: 23, x1: 27, z0: -13, z1: -8, wall: "plaster_yellow"}, note: [25, 47, -10]},
  {lever: [21, 59, -21], lamp: [21, 60, -27], house: {x0: 23, x1: 27, z0: -27, z1: -21, wall: "plaster_orange"}, note: [26, 59, -26]},
  {lever: [21, 73, -35], lamp: [21, 74, -41], house: {x0: 23, x1: 28, z0: -41, z1: -35, wall: "plaster_white"}, note: [26, 73, -36]},
];
/** The weighhouse's borrowed weight on the middle ledge, and the lever that drops it down the chute to the station's third hook. */
export const ROPE_THIRD = {weight: [22, 59, -25], lever: [21, 59, -24]};
/** The vault in the top house. */
export const ROPE_VAULT = {chest: [24, 73, -40], shrine: [26, 73, -40], book: [27, 73, -38]};
export const ROPE_ARRIVAL = {spawn: [-23.5, 51, 6.5], yaw: -Math.PI / 2, lectern: [-26, 51, 7], note: [-26, 51, -6]};

/* ---------------------------------------------------------------- Mirrormere ---------------------------------------------------------------- */

/**
 * The mere: the shore's top block y, the water surface y, the bed's lowest top block y, the mere's radius, and the width of the bank
 * ring where the bed climbs from the floor to the shore. The beam runs at height `beamY`.
 */
export const MERE = {ground: 41, water: 40, floor: 32, r: 26, bank: 8, beamY: 44};
/** The drowned island in the middle (radius, top block y) and its tower (radius, top block y; the lock sits on top). */
export const MERE_ISLAND = {r: 7, top: 36};
export const MERE_TOWER = {r: 2.5, top: 43};
/** The rock islet that stands in the straight line from the sun stone to the tower (centre, radius, top block y). */
export const MERE_ISLET = {x: -10, z: 0, r: 2, top: 47};
/** The sun stone on the west shore and the beam's first step from it (+x). */
export const MERE_SUN = [-28, 44, 0];
/** The mirrors on their posts (x, z), each at the beam's height, and their settings at the start (0 "/", 1 "\"). [0, 0, 1, any, any] carries the beam to the lock. */
export const MERE_MIRRORS = [[-20, 0], [-20, -16], [0, -16], [16, 16], [-20, 16]];
export const MERE_START = [1, 1, 0, 1, 0];
/** The ruined houses on the island: boxes [x0, y0, z0, x1, y1, z1]. */
export const MERE_RUINS = [[-6, 37, -4, -4, 38, -2], [3, 37, -6, 5, 39, -4], [4, 37, 2, 6, 38, 3], [-5, 37, 3, -3, 37, 5]];
/** The vault inside the tower: the sealed door (south), chest, lamp, book and note. */
export const MERE_VAULT = {door: [[0, 37, 2], [0, 38, 2]], chest: [-1, 37, -1], shrine: [1, 37, -1], book: [0, 37, -1], note: [1, 37, 1]};
export const MERE_ARRIVAL = {spawn: [0.5, 42, 32.5], yaw: 0, lectern: [3, 42, 33], note: [-3, 42, 33]};
/** The warden's note by the sun stone. */
export const MERE_SUN_NOTE = [-30, 42, 3];

/* ---------------------------------------------------------------- Saltcellar ---------------------------------------------------------------- */

/** The mine: the salt flat's top block y far above, the hall's floor top block y, its half sizes (x, z), and its dome's rise over the walls. */
export const SALT = {surface: 78, floor: 30, rx: 30, rz: 22, wall: 6, dome: 18};
/** The crystal stair up the north side: x half width, the first step (top y, z), and steps per segment (each segment one valve's growth). */
export const SALT_STAIR = {half: 1, y0: 31, z0: -3, perSegment: 5, segments: 3};
/** The old crystal stub at the stair's foot: the seed the first segment grows on. */
export const SALT_SEED = [0, 31, -2];
/**
 * The valves, one per segment (segment 0 first), and each one's channel: corners of an axis-aligned path in the floor from the valve to
 * the foot of its segment.
 */
export const SALT_VALVES = [
  {at: [16, 31, 4], path: [[16, 4], [2, 4], [2, -3]]},
  {at: [-16, 31, 4], path: [[-16, 4], [-2, 4], [-2, -8]]},
  {at: [-14, 31, -13], path: [[-14, -13], [-2, -13]]},
];
/** The gallery at the top of the stair: floor top block y, box, and the vault things at its back. */
export const SALT_GALLERY = {floor: 45, x0: -6, x1: 6, z0: -30, z1: -18, height: 5, chest: [-3, 46, -28], shrine: [0, 46, -29], book: [3, 46, -28], note: [-4, 46, -24]};
export const SALT_ARRIVAL = {spawn: [0.5, 31, 18.5], yaw: 0, lectern: [3, 31, 19], note: [-3, 31, 19]};
/** The foreman's slate in the alcove by the third valve. */
export const SALT_SLATE = [-16, 31, -11];
