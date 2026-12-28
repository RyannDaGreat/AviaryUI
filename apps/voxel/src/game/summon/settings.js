/**
 * The numbers and tables of summoning, each with its reason. None of them limits how many things you may summon.
 */

/** The creature kind that crews an enemy vehicle (it jumps out when the vehicle is nearly dead), and how many (vehicles/crew.js). */
export const CREW_KIND = "bandit_rifleman", CREW_SIZE = 2;
/** The hull paint of each team (vehicles/models.js palettes: "forest", "desert", "snow"): you can tell the sides apart across a field. Kinds with one paint scheme ignore it. */
export const TEAM_PALETTE = {friendly: "forest", enemy: "desert", neutral: "snow"};
/** Blocks over the ground an enemy plane appears, so it is flying when it starts (a plane made on the ground with no pilot would sit there), and how far over its stall speed (blocks per second) it starts. */
export const ENEMY_AIR_HEIGHT = 60, ENEMY_AIR_SPEED_OVER_STALL = 12;
/** The plane and ship teams of each summon team (fleet/plane.js, fleet/ship.js): "player" is a parked craft you can fly, "ally" a friendly one, "enemy" a raider. */
export const PLANE_TEAM = {friendly: "player", enemy: "enemy", neutral: "player"};
export const SHIP_TEAM = {friendly: "ally", enemy: "enemy", neutral: "player"};
/** The ship brain of each team (fleet/shipai.js); a neutral ship has none and lies at anchor. */
export const SHIP_ROLE = {friendly: "guard", enemy: "patrol", neutral: null};
/** Blocks a flying creature appears over the ground; blocks under the water surface a swimming one appears (it would flop on the top). */
export const FLY_HEIGHT = 2, SWIM_DEPTH = 1.5;
/** Blocks: a spot on the side of a wall is put this far out from the wall so the new body does not start inside it. */
export const WALL_GAP = 0.5;

/** Blocks: how far the crosshair ray looks for the summon spot. Past this the terrain is not loaded, so the ray finds nothing and the raycast cost would only grow. */
export const AIM_REACH = 200;
/** Blocks added to the widest member's size to give the gap between neighbours in a formation (room to turn). */
export const FORMATION_SLACK = 2;
/**
 * Milliseconds of a frame the spawn queue may use. A vehicle is a voxel mesh built on the spot, and a frame is about 16 ms: with 4 ms for spawning, the other 12 are left for the game, so
 * a hundred tanks arrive over a few seconds instead of freezing the game for one long one. At least one job runs every frame (so a job slower than the budget still finishes).
 */
export const SPAWN_BUDGET_MS = 4;
/** Default settings of the eggs (the Spawn tab sets them): how many each egg makes, the formation and the team. */
export const EGG_DEFAULTS = {count: 1, formation: "grid", team: "enemy"};
