/**
 * The Rec Hall demo build (`spec.build: "rec_hall"`, light/workshop.js BUILDS): a bowling centre at human size, built from the blocks a player can build with.
 *
 * Five full-size lanes (alley.js: three boards wide with a gutter on each side, 21 blocks long), each of its own kind (lanestyle.js): a league lane, a glowing cosmic lane, a retro 70s lane,
 * a kids lane with bumpers, and a VIP lane in the east wing. Ball returns, racks, benches and a score screen over every lane; a lobby with a shoe counter, lockers, a snack bar with its
 * kitchen and a manager's office; a lounge with two full-size pool tables, a jukebox and an arcade with a prize counter; the VIP room; a sealed Hall of Fame that opens for a perfect game;
 * a service corridor behind the pits with the mechanic's workshop. People with jobs (shoe clerk, bartender, cook, mechanic, cleaner, host, manager) and patrons (halls.js, staff.js),
 * patrons bowling on two lanes by themselves, signs (hallsigns.js) and the quiet sounds of such a place. The rooms are in hallrooms.js and hallwing.js; this file has the shell and the lanes.
 *
 * Layout from the origin o (y = the first air cell above the pad floor), x east, z south: the hall is HALL.x0..x1 by HALL.z0..z1; the door is in the north wall and a red
 * runner leads from it through the lobby to the arch onto the lanes, which run south from their foul lines to the pit and the service corridor; the lounge is in the east, the wing beyond it.
 */
import {ID} from "../blocks.js";
import {MAX_Y} from "../constants.js";
import {gradeSite, worldPainter} from "../structures/grounding.js";
import {box} from "../light/poweryard.js";
import {furnId} from "../furniture/place.js";
import {alleyKey} from "./alleyblocks.js";
import {tableKey} from "./match.js";
import * as rooms from "./hallrooms.js";
import * as wing from "./hallwing.js";
import {LANE_STYLES} from "./lanestyle.js";

/** The hall's outer corners (from the origin, inclusive) and the height of its walls above the floor (the roof is the next layer). The east wing (VIP lane, Hall of Fame) and the service corridor behind the pits are inside them (hallwing.js). */
export const HALL = {x0: 0, x1: 58, z0: -24, z1: 24, wall: 7};
/** Blocks of land levelled round the hall, and the air cleared above the floor. */
const PAD_MARGIN = 4, CLEAR_ABOVE = 4;
/** The door in the north wall: its x range and height (it faces the arch, so a visitor sees down a lane in line with it). */
const DOOR = {x: [21, 24], height: 4};
/** The last z of the west wall's windows: the lane room's back (the service corridor behind it has none). */
const ROOMS_LANES_END = 19;
/**
 * Lanes: the x of the middle board of each, the z of the foul line (the first board cell), the number of board cells along the lane (alley.js: the pit starts 21 blocks from the line),
 * and each lane's style (lanestyle.js): a league lane, a cosmic (glow) lane, a retro 70s lane, a kids lane with bumpers, and the VIP lane in the east wing. The boards are laid with the style's
 * floor block, which is how the lane is told its style at run time.
 */
export const LANES = {x: [5, 11, 17, 23, 53], foul: -2, length: 21, style: ["classic", "cosmic", "retro", "kids", "vip"]};
/** Dividers (slabs the ball rides back on) between and beside the lanes: x, and whether a Ball Return stands at the near end (one for each pair of lanes, one for the VIP lane). */
const DIVIDERS = [{x: 2, ret: false}, {x: 8, ret: true}, {x: 14, ret: false}, {x: 20, ret: true}, {x: 26, ret: false}, {x: 50, ret: true}, {x: 56, ret: false}];
/** The lanes where patrons bowl by themselves (indexes in LANES.x): the cosmic lane and the kids lane; the visitor's lanes are the others. */
export const PATRON_LANES = [1, 3];
/** The index of the VIP lane in LANES. */
export const VIP_LANE = LANES.style.indexOf("vip");
/** The lanes the mechanic may jam (the visitor's own lanes, never the patrons': a lane with a game on it is left alone). */
export const JAM_LANES = [0, 2, 4];
/** The approach in front of the foul line and the colour of the lane-number dots on it, by style: [approach block, dot block]. */
const APPROACH = {classic: ["parquet_oak", "plaster_orange"], cosmic: ["plaster_purple", "plaster_yellow"], retro: ["plaster_orange", "plaster_white"], kids: ["plaster_green", "plaster_red"], vip: ["marble", "plaster_black"]};
/** Racks: a row of six (every ball once, alley.js ballAt) behind each pair of lanes, the z of the row and the first x of each; the VIP lane's six stand along the east wall, facing west. */
const RACKS = {z: -10, x: [3, 15], count: 6, vip: {x: 57, z0: -9}};
/** Every this many blocks a lumen block sits in the ceiling. */
const LAMP_SPACING = 4;
/** The ceiling over the cosmic lane has no lamps (x range, from the foul line to the pit in z): the black light is the only light there. */
const DARK_OVER_COSMIC = {x0: 8, x1: 14, z0: -8, z1: 19};
/** Blocks under the floor line: the gutter and pit floors are this far below the floor's top (the floor block is one thick, the gutter is one deeper). */
const FLOOR = -1, GUTTER_FLOOR = -2;
/** The bumpers of a kids lane: the block that fills the gutter, and the rails on top in turn (a pair of cells each). */
const BUMPER_BASE = "plaster_white", BUMPERS = ["plaster_pink_slab", "plaster_blue_slab", "plaster_yellow_slab", "plaster_green_slab"];
/** The gutter floors and the divider slabs, in turn along the lanes, so no two lanes next to each other are alike. */
const GUTTER_BLOCKS = ["basalt", "plaster_gray"], DIVIDER_BLOCKS = ["basalt_brick_slab", "polished_slab"];
/** Where the visitor stands (from the origin) just inside the door, looking south through the lobby and the arch down the lanes (yaw is pi: a yaw of 0 looks north). */
const VIEW = {x: 22.5, z: -22.5, yaw: Math.PI, pitch: 0.02};

/**
 * Pure function. The rectangle [x0, z0, x1, z1] of land that is levelled for the hall, from the origin.
 *
 * @example hallPadRect({x: 100, z: 50}) // [96, 22, 151, 74]
 */
export const hallPadRect = o => [o.x + HALL.x0 - PAD_MARGIN, o.z + HALL.z0 - PAD_MARGIN, o.x + HALL.x1 + PAD_MARGIN, o.z + HALL.z1 + PAD_MARGIN];

/**
 * Pure function. The world position [x, y, z] of the Pinsetter of lane `i` (the key of its Leisure site is `tableKey` of it).
 *
 * @example pinsetterAt({x: 3, y: 47, z: -409}, 0) // [8, 45, -390]
 */
export const pinsetterAt = (o, i) => [o.x + LANES.x[i], o.y + GUTTER_FLOOR, o.z + LANES.foul + LANES.length];

/** Command. Levels the pad for the hall (a bigger one than the workshops': light/workshop.js levelPad) and clears the air above it. */
function levelHallPad(world, o) {
  gradeSite(worldPainter(world), (x, z) => world.terrain.surfaceY(x, z), {rect: hallPadRect(o), level: o.y - 1, ground: ID.dirt, top: ID.grass, clearTo: Math.min(MAX_Y - 2, o.y + HALL.wall + CLEAR_ABOVE)});
}

/** Command. The shell: floor, four brick walls with a glass band (not on the east wall: the arcade has none), the door, the roof with lamps. */
function buildShell(b) {
  const {x0, x1, z0, z1, wall} = HALL;
  b.fill([x0, FLOOR, z0], [x1, FLOOR, z1], ID.oak_planks);
  b.fill([x0, 0, z0], [x1, wall, z1], ID.stone_brick);
  b.fill([x0 + 1, 0, z0 + 1], [x1 - 1, wall, z1 - 1], 0);
  for (const [a, c] of [[[x0, 3, z0], [x1, 4, z0]], [[x0, 3, z0 + 1], [x0, 4, ROOMS_LANES_END]]]) b.fill(a, c, ID.glass); // windows on the front and the west side; the back and the east have none
  b.fill([DOOR.x[0], 0, z0], [DOOR.x[1], DOOR.height - 1, z0], 0);
  b.fill([x0, wall + 1, z0], [x1, wall + 1, z1], ID.oak_planks);
  const dark = DARK_OVER_COSMIC;
  for (let dx = x0 + LAMP_SPACING; dx < x1; dx += LAMP_SPACING) for (let dz = z0 + LAMP_SPACING; dz < z1; dz += LAMP_SPACING) {
    if (dx >= dark.x0 && dx <= dark.x1 && dz >= dark.z0 && dz <= dark.z1) continue;
    b.put(dx, wall, dz, ID.lumen);
  }
}

/**
 * Command. One lane: the boards (three cells wide) down to the pit, a gutter cell on each side (the floor block taken out, a darker one a block lower), the pit across all five cells
 * with the Pinsetter in the middle of it (its front toward the approach, to the north), the wooden approach in front of the foul line and the lane's number in dots on it.
 *
 * @param {number} i - index of the lane in LANES.x (the number of dots on the approach is i + 1)
 */
function buildLane(b, i) {
  const cx = LANES.x[i], {foul, length} = LANES, style = LANES.style[i], boards = ID[LANE_STYLES[style].floor], gutter = ID[GUTTER_BLOCKS[i % GUTTER_BLOCKS.length]];
  const [approach, dots] = APPROACH[style];
  for (let k = 0; k < length; k++) {
    const dz = foul + k;
    for (const side of [-1, 0, 1]) b.put(cx + side, FLOOR, dz, boards);
    for (const side of [-2, 2]) { b.put(cx + side, FLOOR, dz, 0); b.put(cx + side, GUTTER_FLOOR, dz, gutter); }
    if (LANE_STYLES[style].bumpers) for (const side of [-2, 2]) { b.put(cx + side, FLOOR, dz, ID[BUMPER_BASE]); b.put(cx + side, 0, dz, ID[BUMPERS[(k >> 1) % BUMPERS.length]]); } // the gutters filled in, a coloured rail on top
  }
  const pit = foul + length;
  for (let side = -2; side <= 2; side++) { b.put(cx + side, FLOOR, pit, 0); b.put(cx + side, GUTTER_FLOOR, pit, ID.basalt); }
  b.put(cx, GUTTER_FLOOR, pit, ID[alleyKey("pinsetter", 0)]);
  b.fill([cx - 2, FLOOR, rooms.ROOMS.lanes.z0 + 2], [cx + 2, FLOOR, foul - 1], ID[approach]);
  for (let dot = 0; dot <= i; dot++) b.put(cx - Math.floor(i / 2) + dot, FLOOR, foul - 2, ID[dots]);
}

/** Command. The lanes, the slab dividers between them that the balls ride back on (a different slab on alternate dividers) and a Ball Return at the near end of every second one. */
function buildLanes(b) {
  LANES.x.forEach((_, i) => buildLane(b, i));
  const {foul, length} = LANES;
  DIVIDERS.forEach(({x, ret}, i) => {
    b.fill([x, 0, foul], [x, 0, foul + length], ID[DIVIDER_BLOCKS[i % DIVIDER_BLOCKS.length]]);
    if (ret) b.put(x, 0, foul - 1, ID[alleyKey("ball_return", 0)]);
  });
}

/** Command. A row of six racks behind each pair of lanes, fronts toward the lanes (every ball once: the six racks show the six balls), and the VIP lane's six along the east wall facing west. */
function buildRacks(b) {
  for (const x0 of RACKS.x) for (let i = 0; i < RACKS.count; i++) b.put(x0 + i, 0, RACKS.z, ID[alleyKey("bowling_rack", 2)]);
  for (let i = 0; i < RACKS.count; i++) b.put(RACKS.vip.x, 0, RACKS.vip.z0 + i, ID[alleyKey("bowling_rack", 3)]);
}

/**
 * Command. Everything made of blocks, in hall coordinates (`b` from `builderFor`): the shell, the floors (the lanes cut into them), the partition walls and every room.
 *
 * @param {{world: object, o: object, put: Function, fill: Function, furn: Function}} b
 */
export function buildHallBlocks(b) {
  const {wall} = HALL;
  buildShell(b);
  rooms.buildFloors(b);
  rooms.buildPartitions(b, wall);
  wing.buildWingWalls(b, wall);
  wing.buildVip(b, LANES.x[VIP_LANE]);
  wing.buildFame(b);
  wing.buildSeal(b);
  wing.buildService(b);
  buildLanes(b);
  wing.buildPitDoors(b, LANES.x);
  buildRacks(b);
  rooms.buildNeon(b, wall);
  rooms.buildShoeCounter(b);
  rooms.buildLockers(b);
  rooms.buildSnackBar(b);
  rooms.buildOffice(b);
  rooms.buildSeating(b);
  rooms.buildTrophies(b);
  rooms.buildPoolLounge(b, b.o);
  rooms.buildArcade(b);
  rooms.buildDecor(b);
  rooms.buildBoards(b);
  rooms.buildBrightness(b, wall);
}

/**
 * Query. The builder over a world and an origin: `put(dx, dy, dz, id)`, `fill([x, y, z], [x, y, z], id)` (inclusive, corners in any order) and
 * `furn(dx, dy, dz, key, facing)` (a furniture piece looking toward a world facing; throws for an unknown key), all from the origin.
 */
export function builderFor(world, o) {
  const put = (dx, dy, dz, id) => world.setBlock(o.x + dx, o.y + dy, o.z + dz, id);
  const fill = ([x0, y0, z0], [x1, y1, z1], id) => box(world, [o.x + x0, o.y + y0, o.z + z0], [o.x + x1, o.y + y1, o.z + z1], id);
  const furn = (dx, dy, dz, key, facing = 0) => put(dx, dy, dz, furnId(key, facing));
  return {world, o, put, fill, furn};
}

/**
 * Query. What a hall of origin `o` brings to life, in world coordinates, for the Halls registry (halls.js): the keys of the lanes where patrons bowl (a Leisure table key each), and the
 * quiet sounds ({x, y, z, name, volume, pitch, every}). The people are halls.js `staffOf`.
 *
 * @example hallLife({x: 0, y: 40, z: 0}).patronKeys.length // 2
 */
export function hallLife(o) {
  return {
    patronKeys: PATRON_LANES.map(i => tableKey(...pinsetterAt(o, i))),
    sounds: rooms.HALL_SOUNDS.map(([x, y, z, name, volume, pitch, every]) => ({x: o.x + x, y: o.y + y, z: o.z + z, name, volume, pitch, every})),
  };
}

/**
 * Command. Builds the Rec Hall on a levelled pad and puts the player inside the door.
 *
 * @param {import("../light/index.js").Light} light
 * @param {{x: number, y: number, z: number}} o - origin; y is the first air cell above the pad floor
 */
export function buildRecHall(light, o) {
  const world = light.g.world;
  levelHallPad(world, o);
  buildHallBlocks(builderFor(world, o));
  light.g.leisure.halls.add(o); // the people, the patrons, the sounds, the signs and the visits (halls.js)
  const p = light.g.player;
  p.teleport(o.x + VIEW.x, o.y, o.z + VIEW.z);
  p.yaw = VIEW.yaw; p.pitch = VIEW.pitch;
}
