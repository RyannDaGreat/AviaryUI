/**
 * Numbers of the dungeons shared by the generator, the trap works and the tests (agents/plans/dungeons.md). Every trap number is chosen for
 * fairness: a tell long enough to react to (the player walks 4.4 and sprints 6.6 blocks per second, player.js PLAYER), damage that never
 * kills from full health (20) in one hit.
 */

/** Big-structure kind name (vast/index.js) and structure request kind. */
export const KIND_NAME = "dungeon";

/* ---------------- sites ---------------- */
/** Site grid: at most one dungeon per cell of CELL x CELL blocks (a multiple of 16, vast/index.js), with this chance, tries per cell. */
export const CELL = 1600, CHANCE = 0.55, TRIES = 24;
/** The Old Lands round the origin hold no dungeon (atlas plan section 7: the classic demos' ring, radius 2 500). */
export const OLD_LANDS = 2500;
/** The whole site (entrance building and every level) keeps this far inside its cell. */
export const CELL_MARGIN = 40;

/* ---------------- levels and rooms ---------------- */
/** Room grid cell (blocks; walls stand on the grid lines, so neighbouring rooms share a wall and a room of n cells is n * GRID - 1 blocks inside) and the grid of one level (cells per side). */
export const GRID = 12, LEVEL_CELLS = 7;
/** Level 1's floor lies this far under the entrance ground, each further level this much lower. */
export const FIRST_DEPTH = 16, LEVEL_STRIDE = 24;
/** Interior height of a plain room (air rows over the floor), a tall room, and the depth of a pit under the floor. */
export const ROOM_H = 6, TALL_H = 11, PIT_DEPTH = 6;
/** Width of a doorway (blocks) and its height. */
export const DOOR_W = 3, DOOR_H = 4;
/** The square stair: shaft inner size (blocks per side; the steps run round a 1-block core) and steps per flight. */
export const STAIR_SIDE = 5;

/* ---------------- trap works ---------------- */
/** A trap ticks only while the player is this close (blocks); farther, it costs nothing. */
export const ACTIVE_RANGE = 48;
/** A dungeon site starts its runtime when the player is this close to its box (blocks). */
export const SITE_REACH = 64;

/** Darts: seconds between the click and the volley, speed (blocks/s), damage each, seconds before the wall can fire again, seconds a stuck dart stays. */
export const DART_TELL = 0.4, DART_SPEED = 22, DART_DAMAGE = 3, DART_REARM = 2.5, DART_STICK = 20;
/** Crumbling floor: seconds it shakes before it falls, seconds until it grows back (only into an empty cell). */
export const CRUMBLE_TELL = 0.7, CRUMBLE_REGROW = 8;
/** Spike trap: seconds of rattle before the spikes, seconds they stay up, seconds before it can fire again, damage when they come up. */
export const SPIKE_TELL = 0.5, SPIKE_UP = 1.5, SPIKE_REARM = 2, SPIKE_DAMAGE = 6;
/** Old spikes (always up): damage per hurt tick of standing in them (player.js hurts every ENV_DAMAGE_PERIOD while inside). */
export const OLD_SPIKE_DAMAGE = 3;
/** Swinging blade: seconds per full swing (there and back), the half arc (radians from straight down), damage and push. */
export const BLADE_PERIOD = 2.4, BLADE_ARC = 1.15, BLADE_DAMAGE = 7, BLADE_PUSH = 7;
/** Boulder: seconds of grinding before it rolls, top speed as a share of the sprint speed (the owner's rule: every trap can be escaped, and a
 * boulder faster than a sprinting player could not be), acceleration (blocks/s^2), damage, push, seconds before its gate can roll another. */
export const BOULDER_TELL = 1.0, BOULDER_SPEED_SHARE = 0.9, BOULDER_ACCEL = 6, BOULDER_DAMAGE = 10, BOULDER_PUSH = 12, BOULDER_REARM = 20;
/** The player's sprint speed (player.js PLAYER.sprint); the boulder's top speed is a share of it. */
export const SPRINT_SPEED = 6.6;
/** Gravity (blocks/s^2) for falling boulders and icicles: the player's (player.js PLAYER.gravity). */
export const GRAVITY = 30;
/** Hidden levers and sliding stones: seconds per row as a sliding stone sinks or rises. */
export const SLIDE_ROW_SECONDS = 0.28;
/** Icicles: seconds of trembling before one falls, damage, seconds until it grows back. */
export const ICICLE_TELL = 0.6, ICICLE_DAMAGE = 5, ICICLE_REGROW = 30;
/** Grinding walls: seconds of one full cycle (out, wait, back, wait), damage and push when it meets a body. */
export const GRIND_CYCLE = 3, GRIND_DAMAGE = 4, GRIND_PUSH = 6;
/** Updraft vents: upward speed given to a body above a vent (blocks/s). */
export const VENT_LIFT = 11;
/** Hourglass and flood rooms: seconds per layer of rising sand or water. */
export const RISE_SECONDS = 2.5;
/** Vine swing: gravity share of the pendulum, push of forward/back keys (radians/s^2), the boost up when you let go (blocks/s). */
export const SWING_PUMP = 1.6, SWING_RELEASE_UP = 4;

/** What the death card calls each trap (mobs.js causeName reads these hurt tags). */
export const DUNGEON_CAUSES = {dg_dart: "a dart trap", dg_blade: "a swinging blade", dg_boulder: "a rolling boulder", dg_spikes: "a spike trap", dg_icicle: "a falling icicle", dg_grinder: "a grinding wall"};
