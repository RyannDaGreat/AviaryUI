/**
 * The bodies of the Frontier's villagers. A villager's creature is a real body in the block world: it stands on the top block under it, falls when the ground goes, cannot be inside a solid
 * block (the game's own moveBody, physics.js: the same collision, step and fall as every other creature), walks a route found on the blocks that are there now (walk.js), and opens and closes the doors
 * on its way. The schedule (life.js placeAt, which stays the sim's INTENT) says where the villager should be now; the body decides how and whether it gets there. When the body cannot (the player
 * walled it in, dug a pit) it stays where it is, in view, and the fact is reported once in the town's log; nothing here ever moves a body through blocks.
 *
 * Time: a body lives in game time, so at x100 it walks, falls and times its doors 100 times as fast (taken in sub-steps), and keeps pace with the plan. Catch-up rule: a body is moved without walking only when neither where it is nor where the plan has it is within the draw radius of the player (life.js: past HIDE_RADIUS the creature does not
 * exist at all, and is made again on the plan's spot when the player comes near). Within it, a body that falls behind the plan (the clock runs at x100, a long detour) keeps walking.
 * Every number here is invented, not approved by owner.
 *
 * Glossary: intent = the place life.js placeAt gives (x, z, heading, lift: where the day wants the villager now); body = the creature's physics box (mob.body); route = waypoints over real blocks
 * from the body to the intent; blocked = no complete route exists, so the body waits (and the town log says so once); rest pose = a place with a lift (asleep on a bed, on a bench).
 */
import {moveBody, boxesIn, surroundings} from "../../physics.js";
import {swimStep, canPullOut, POOL_EXIT} from "../../swim.js";
import {PLAYER} from "../../player.js";
import {isPathKey} from "../../pathblocks.js";
import {PATH_SPEED, SPEED_CEILING} from "./walkspeed.js";
import {blocks, ID} from "../../blocks.js";
import {hash01} from "./schedule.js";
import {DARK_SPAWN} from "../../enemies/night.js";
import {DEMO} from "./age.js";
import {findRoute, routeSearch, boxAround, boxHolds, pathInside,lineWalkable, slideFits, levelNear, fitsAtPoint, borderAt, standLevels, HOP_BORDER, HOP_RISE, HOP_MARGIN, DROP_MAX, BODY, MARGIN} from "./walk.js";
import {RouteCache, walkNeutral} from "./routecache.js";
import {approachOf} from "./approach.js";
import {readLight} from "./lightread.js";

/** Gravity of the game's creatures (mobs.js) and the fastest a body falls (blocks per second); the hop speed that clears a one-block step (mobs.js: 7.4). */
const GRAVITY = 26, FALL_MAX_SPEED = 45, HOP_SPEED = 7.4;
/** Share of its own pace a body may add to catch up with the plan, and the fastest a body ever runs (blocks per second): a body is a walker, not a teleporter. Not approved by owner. */
export const CATCHUP = 1.5;
export const RUN_MAX = PLAYER.sprint; // the player's sprint: the fastest any body runs on open ground (it was 5, an invented number that only the flee run of 1.7 x 2 x 1.5 reached); over a made path it is RUN_MAX * pathSpeed (vmax in the step)
/**
 * Pure function. Where a new body starts: a carried child starts at its carrier's body (the child rides it from the first frame, `ride`), anyone else at `fallback`. The child's plan spot is its
 * carrier's PLAN spot, and the carrier's body may be far from that (it walks to it): a child made at its plan spot was moved to the carrier's body by the first `ride`, up to 70 blocks in one tick.
 * @param {{carrier?: {body: {x: number, z: number}}}} w - the intent (life.js placeAt result) @param {{x: number, z: number}} fallback - where the body starts otherwise @returns {{x: number, z: number}}
 * @example startSpot({carrier: {body: {x: 494.5, z: 463.9}}}, {x: 549.5, z: 415.2}) // {x: 494.5, z: 463.9}: the arms, not the plan spot
 * @example startSpot({carrier: null}, {x: 549.5, z: 415.2}) // {x: 549.5, z: 415.2}
 */
export const startSpot = (w, fallback) => (w.carrier ? w.carrier.body : fallback);

/** Blocks from the plan's spot at which a body is on it (it follows the plan exactly from there), and the blocks ahead a straight walk is checked before the route search is asked. */
const ARRIVED = 0.02, LOOKAHEAD = 3;
/** Blocks ahead of the body's middle at which a low wall in its way is looked for (a little over half the body's width: the box there overlaps the wall the body is pressed against). A stand-in, not an owner number. */
const WALL_PROBE = 0.35;
/** Blocks from the plan's spot within which the nearest place a route reaches counts as being at the spot (the spot lies in a fence, a pile or a piece of furniture). */
export const NEAR_ENOUGH = 1.5;
/** Blocks of float rounding allowed on a distance test against NEAR_ENOUGH (a bed 1.5 blocks away reads 1.5000000000000227). */
const FLOAT_SLACK = 1e-6;
/**
 * Pure function. The distance from its spot within which a body that stands at the nearest place counts as at its spot: the `reach` its near block was found with (bodies.reachFor), NEAR_ENOUGH when none.
 * @param {{blocked: ?{reach?: number}}} st - `e.bd` @returns {number} blocks
 * @example nearReach({blocked: {near: true, reach: 1.6}}) // 1.6
 * @example nearReach({blocked: null}) // 1.5
 */
export const nearReach = st => st.blocked?.reach ?? NEAR_ENOUGH;
/**
 * Pure function. The words for why a body cannot get to its spot: the spot lies inside a solid block (a house wall) with nothing to stand on within NEAR_ENOUGH, or no way is found.
 * @param {string|null} blockName - the solid block the spot lies inside, null when the spot is open @param {number} gap - blocks from the spot to the nearest place the body can reach
 * @returns {string}
 * @example spotWords("Stone Brick", 2) // "the spot is inside stone brick and no place within 1.5 blocks of it can be reached (the nearest that can be is 2.0 blocks away)"
 * @example spotWords(null, 40) // "no way through the blocks"
 */
export const spotWords = (blockName, gap) => (blockName ? `the spot is inside ${blockName.toLowerCase()} and no place within ${NEAR_ENOUGH} blocks of it can be reached (the nearest that can be is ${gap.toFixed(1)} blocks away)` : "no way through the blocks");
/**
 * Pure function. The words for a body that starts inside a solid block (no route leads out of a buried start, whatever the goal): it says where the BODY is, not what is at the goal.
 * @param {string} blockName - the solid block at the feet or head @param {number[]} at - [x, y, z] of the body's feet
 * @returns {string}
 * @example buriedWords("Dirt", [808.5, 39, 447.5]) // "the body is stuck inside the ground (dirt) at 808.5,39,447.5"
 */
export const buriedWords = (blockName, at) => `the body is stuck inside the ground (${blockName.toLowerCase()}) at ${at.map(v => Math.round(v * 10) / 10).join(",")}`;
/**
 * Pure function. The words for a walk to a spot that can be stood on but that the body cannot reach: the way from where it stands ends short of the spot (it is shut in: a pit gallery, a hole, a walled yard).
 * @param {number[]} from - [x, y, z] where the body stands @param {number[]} end - [x, y, z] the nearest place the route reaches @param {number} short - blocks from that place to the spot
 * @returns {string}
 * @example noWayWords([232.5, 36, 667.5], [232.5, 36, 670.5], 2.2) // "no way through the blocks from where he stands (232.5,36,667.5): the way ends at 232.5,36,670.5, 2.2 blocks short of the spot"
 */
export const noWayWords = (from, end, short) => `no way through the blocks from where he stands (${from.map(v => Math.round(v * 10) / 10).join(",")}): the way ends at ${end.map(v => Math.round(v * 10) / 10).join(",")}, ${short.toFixed(1)} blocks short of the spot`;
/**
 * The kinds of a body's "blocked" (`blocked.code`, `step().blockCode`, `goResult().code`), for the layer that decides what to do about it:
 * NO_HEADROOM = the walk ends short because the body box does not fit overhead at a hop or drop toward the spot (leaves of a canopy, a ceiling); an errand may pick another spot to stand at, the rule is the player's.
 * INSIDE_BLOCK = the spot is inside a block (a fence, a pile, a wall); NO_PROGRESS = a route was found and the body did not get on; NO_ROUTE = no way through the blocks, no more is known.
 */
export const BLOCK = {NO_HEADROOM: "no_headroom", INSIDE_BLOCK: "inside_block", NO_PROGRESS: "no_progress", NO_ROUTE: "no_route", UNLOADED: "unloaded"}; // UNLOADED = the spot or the way to it lies on land the world has not loaded (getBlock -1): no ground to stand on or route through
/**
 * Pure function. Whether land that is not loaded will be: its column lies inside the view distance of the viewer (world.js update loads every column within `viewDistance` columns of `center`), so it is being made now.
 * A column outside it loads only when the viewer moves. No viewer known (`center` null): nothing is being made for anyone.
 * @param {{x: number, z: number}} column - the unloaded column (cell x, z) @param {{cx: number, cz: number}|null} center - the viewer's column (world.center) @param {number} viewDistance - columns
 * @returns {boolean}
 * @example landIsComing({x: 819, z: 369}, {cx: 53, cz: 22}, 7) // true (column 51,23 is 2 columns from the viewer's)
 * @example landIsComing({x: 990, z: 363}, {cx: 53, cz: 22}, 7) // false (column 61,22 is 8 columns away)
 */
export const landIsComing = (column, center, viewDistance) => !!center && Math.max(Math.abs((column.x >> 4) - center.cx), Math.abs((column.z >> 4) - center.cz)) <= viewDistance;
/**
 * Pure function. The words for a walk that cannot be made now because the land it needs is not loaded: two cases, land that is being made and land past the loaded radius.
 * @param {{x: number, z: number}} column - the unloaded column (cell x, z) @param {boolean} coming - landIsComing
 * @returns {string}
 * @example unloadedWords({x: 120, z: 334}, true) // "the land at 120,334 is not loaded yet: it is still being made"
 * @example unloadedWords({x: 120, z: 334}, false) // "the land at 120,334 is not loaded: it lies beyond the land that is loaded"
 */
export const unloadedWords = (column, coming) => `the land at ${column.x},${column.z} is not loaded${coming ? " yet: it is still being made" : ": it lies beyond the land that is loaded"}`;
/**
 * Pure function. The words for a walk that ends short for lack of room overhead.
 * @param {{x: number, y: number, z: number}} cell - the cell where the body box does not fit
 * @returns {string}
 * @example noRoomWords({x: 89, y: 42, z: 570}) // "no room to stand or hop there: leaves or blocks overhead (at 89,42,570)"
 */
export const noRoomWords = cell => `no room to stand or hop there: leaves or blocks overhead (at ${cell.x},${cell.y},${cell.z})`;
/**
 * Pure function. The code and words of a body whose route did not reach: no room overhead at a step toward the spot (when the search found one), else the spot's own words.
 * @param {{x: number, y: number, z: number}|null} noRoom - walk.js findRoute's `noRoom` @param {boolean} near - the nearest place reached is within NEAR_ENOUGH of the spot @param {string} words - the other reason
 * @returns {{code: string, reason: string, at: object|null}}
 * @example whyShort({x: 1, y: 2, z: 3}, true, "x") // {code: "no_headroom", reason: "no room to stand or hop there: leaves or blocks overhead (at 1,2,3)", at: {x: 1, y: 2, z: 3}}
 * @example whyShort(null, false, "no way through the blocks") // {code: "no_route", reason: "no way through the blocks", at: null}
 */
export const whyShort = (noRoom, near, words) => noRoom ? {code: BLOCK.NO_HEADROOM, reason: noRoomWords(noRoom), at: noRoom} : {code: near ? BLOCK.INSIDE_BLOCK : BLOCK.NO_ROUTE, reason: words, at: null};
/**
 * Blocks a waypoint is reached at (the body turns to the next one), how close to its goal a body counts as there (no progress watch), and how far the plan's spot may move from a route's goal before the route is found again.
 * WAYPOINT_REACHED is small on purpose: closeGap lands a body exactly on a waypoint it can reach in the step, so the turn happens at the same place at any frame length. With 0.3 a body turned when it came within 0.3 of the
 * waypoint, and a 16 ms frame (0.08 blocks a step) turned about 0.08 blocks earlier than a 50 ms frame (0.24 blocks a step) and cut corners into walls: measured on Coldfield, 63 villagers, 120 s, three window starts, the share of
 * walking seconds pressed on a wall was 2.00 / 1.48 / 1.43 percent at 16 / 33 / 50 ms (spread over starts at one frame length 0.1); with 0.1 it is 1.32 / 1.13 / 1.35 / 1.32 at 16 / 33 / 50 / 100 ms (agents/.scratchpad/body10, probe_tick.mjs). 0.1 is not an owner number.
 */
const WAYPOINT_REACHED = 0.1, GOAL_NEAR = 0.3, GOAL_SHIFT = 1.2;
const LEFTOVER_MIN = 0.01; // game seconds: below this the rest of a sub-step is not worth another step (rounding dust)
/** The fraction of the distance to the goal the goal may move before the route to it is found again (a walker's plan spot moves on along the road the route already follows), and the game seconds between two searches of one body (a search costs a few milliseconds). */
const GOAL_SHIFT_RATIO = 0.25, SEARCH_SPACING = 0.5;
/** Seconds without moving toward the plan (and the blocks that count as moving) before a body counts as stuck, and seconds a blocked body waits before it looks for a route again. */
const FREED_DISTANCE = 1; // blocks a body flagged "no progress" has gone from where it was flagged before the flag is dropped: farther than its own width (BODY.w 0.6) and more than a wiggle against a wall. Invented, not approved by owner.
const STUCK_AFTER = 1.2, STUCK_PROGRESS = 0.15, RETRY_AFTER = 2;
/** Times a body that does not get on has its route found again before it counts as stuck (a town-log line): each reset is STUCK_AFTER seconds of no progress. Invented, not approved by owner. */
const STUCK_RESETS = 3;
/** Blocks from a rest pose's spot within which a body lowers itself onto it (sits, lies down): the step onto a seat or into a bed. */
const REST_REACH = 0.7;
/** Blocks above the plan's rest height (floor + lift) the surface of a rest may be, and blocks the box looked for the surface is wide (the spot's own point, with a hair of room). The plan's lift is only where to look: the body rests on what is really there. */
const REST_ABOVE = 0.3, REST_PROBE = 0.05;
/** Blocks of headroom a rest pose needs over the surface: the height of a body lying down (a bed under a loft or a low roof; the standing box is 1.25 high and would not fit). */
const REST_CLEARANCE = 0.5;
/**
 * Cells the route searches may take off their open lists in each game second (walk.js findRoute `expanded`), spent across frames: a frame grants its seconds times this, a search that starts with cells to spend runs to its end and its
 * overshoot is paid back by the next frames. Counted in WORK, not machine time, so a run does not depend on the machine or its load (match1), and in game seconds, so a 16 ms frame and a 1 s frame walk the same (a body waits for its
 * turn standing or walking straight; the body collides, it never passes a block). 25000 = 400 cells (4 ms of a 16 ms frame at 8.5 to 10 microseconds a cell, agents/.scratchpad/body2/bench_nodes.mjs) at 60 frames a second.
 */
const SEARCH_CELLS_PER_SECOND = 25000; // 400 cells a 16 ms frame at 60 frames a second: the rate before the budget was per frame. 400 cells are about 4 ms at the measured 10 microseconds a cell (node, whole-window search of 3274 cells in 33 ms, load 43; short cold searches cost 34-60 microseconds a cell), a quarter of a frame. A frame-share choice, not derived; browser cost a cell not measured (not approved by the owner as a number)
/** Weight of the latest search in the running mean of cells a search takes (the mean sizes how many bodies get a turn at once; not approved by the owner as a number). */
const MEAN_CELLS_WEIGHT = 0.1;
/**
 * Largest window (blocks round the box of both ends) a route search grows to. A search that met its window's edge without a route (a wall or a fence longer than walk.js MARGIN, 12) is tried again, one frame later, with the window doubled, until it finds a way, ends inside its window (then there is none), or reaches this. The cost bound:
 * a search takes cells in proportion to the window's area, (2 * 128 + distance)^2 cells at most, about 70000 cells and 0.7 s once for a goal, and a body that is walled in ends inside its window (not clipped), so no wider window is tried for it. The doubling goes frame by frame under the cell budget.
 */
const WIDE_MAX = 128;
/** The widest window (blocks beyond the box of the body and the spot) the quick search of probeReach tries before a flood decides: a cost split, not a limit on answers (the flood answers what it leaves undecided). Not approved by the owner: the stop at 48. */
const QUICK_MARGIN = MARGIN * 4; // the third rung of the ladder 12, 24, 48, 96, 128 (MARGIN doubling); chosen as the stop by measurement: a plain flood took 72713 cells to reach a tree a detour away that this search reaches in 3395 (floodlook, town 4)
/** How much wider than the first spot's distance a new flood's window reaches (probeReach), so a few farther spots do not each start another flood. Not approved by the owner: 2. */
const FLOOD_GROWTH = 2;
/** Cells added round a search window when asking whether a block changed in it: the search tests the body's box (0.6 wide) at cells of the window's edge, which reaches the cell beyond. Not approved by the owner: 2 (one cell would do for a 0.6 box, 2 is slack). */
const SEARCH_PAD = 2;
/**
 * Pure function. The cells a route search from `from` to `goal` with `margin` reads (walk.js findRoute: the box of both ends grown by the margin), grown by SEARCH_PAD.
 * @param {{x: number, z: number}} from - feet @param {number[]} goal - [x, z] @param {number} margin - cells
 * @returns {{x0: number, z0: number, x1: number, z1: number}} cells, both ends included
 * @example searchBox({x: 2.5, z: 0.5}, [15.5, 0.5], 12) // {x0: -12, z0: -14, x1: 29, z1: 14}
 */
export const searchBox = (from, goal, margin) => {
  const sx = Math.floor(from.x), sz = Math.floor(from.z), gx = Math.floor(goal[0]), gz = Math.floor(goal[1]), pad = margin + SEARCH_PAD;
  return {x0: Math.min(sx, gx) - pad, z0: Math.min(sz, gz) - pad, x1: Math.max(sx, gx) + pad, z1: Math.max(sz, gz) + pad};
};
/** Chunk columns are 16 cells wide (the world's chunk, world.js). */
const CHUNK_BITS = 4;
/**
 * Query (reads the world). A number that changes when a chunk column inside the box becomes ready or goes away: the sum of 1 + the column's number for each column whose corner cell is ready.
 * getBlock at y 0 answers -1 exactly when the column is not ready (world.js).
 * @param {{getBlock: Function}} world @param {{x0: number, z0: number, x1: number, z1: number}} box - cells, both ends included @returns {number}
 * @example loadedSignature({getBlock: (x, y, z) => (x < 16 ? 1 : -1)}, {x0: 0, z0: 0, x1: 31, z1: 15}) // 1 (only column 0,0 is ready: 0 * 100003 + 0 + 1)
 * @example loadedSignature({getBlock: () => 1}, {x0: 0, z0: 0, x1: 31, z1: 15}) // 100005 (columns 0,0 and 1,0 are ready: 1 + 100004)
 */
export const loadedSignature = (world, {x0, z0, x1, z1}) => {
  let sum = 0;
  for (let cx = x0 >> CHUNK_BITS; cx <= x1 >> CHUNK_BITS; cx++) for (let cz = z0 >> CHUNK_BITS; cz <= z1 >> CHUNK_BITS; cz++) if (world.getBlock(cx << CHUNK_BITS, 0, cz << CHUNK_BITS) >= 0) sum += cx * 100003 + cz + 1;
  return sum;
};
/**
 * Blocks ahead of the body, toward the intent, a long trip is searched to (a stretch at a time): about a house and its yard (a running body crosses it in 5 s), so the search stays small and a block that
 * changes further along the trip does not matter yet. When no route to that point exists, the whole way is searched. Invented, not approved by owner.
 */
const SEARCH_AHEAD = 24;
/** Game seconds in one sub-step of a body: the step the collision was proven at (a running body moves RUN_MAX * SUBSTEP = 1.65 blocks, moveBody sweeps each axis against the boxes, so nothing is tunnelled). Not a speed cap: a longer frame is several sub-steps. */
const SUBSTEP = 0.25;
/** Blocks ahead of a walking body at which a closed door is opened, a door is shut again when nobody is within DOOR_HOLD blocks of it for DOOR_CLOSE_AFTER seconds. */
const DOOR_REACH = 1.4, DOOR_HOLD = 1.8, DOOR_CLOSE_AFTER = 1.2;
/**
 * Relative walking speed of a made path cell against open ground (the sim's `towns[i].paths.speed`: path 2.0, grass 1.0; set `bodies.pathSpeed` from the snapshot when it comes). A body walks faster over a path and a route
 * prefers it (cost = distance / speed). Invented, not approved by owner.
 */
const GRASS_SPEED = 1;
/** Block keys that are a made path: `path` and the looks of it on other grounds (`path_sand`, ...: every key that starts with "path"). */
const PATH_IDS = new Set(Object.keys(ID).filter(isPathKey).map(k => ID[k]));
/** Blocks a surface is looked for above the feet's cell (a path slab is under the feet at the cell's top) and below it (a step down). */
const SURFACE_UP = 0.1, SURFACE_DOWN = 3;
/** Cells of a row in a numeric cell key (x * CELL_ROW + z): wider than any world. */
const CELL_ROW = 100003;
/**
 * One crossing of a made path cell in this many wears it away to bare ground (decided per cell by a fixed draw, wearLifetime: the same whether the bodies are near the player or the sim only counts them). A busy lane wears
 * in days, a side path in months. Invented, not approved by owner (to be agreed with the sim lead).
 */
const WEAR_ONE_IN = 1000;
/** The world seed as a number (the demo's seed is a string): what every cell's wear draw is made from. */
const WORLD_SEED = [...DEMO.seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
/** Light a body needs to see (0..15: the brighter of block light and sky light times the daylight of the game, mobs.skyScale: night outdoors under the moon is 2.25, a lit room 10 or more, a closed cellar with no light 0), and the light it needs to see again once it was in the dark (so a flickering torch does not toggle it). Invented, not approved by owner. */
const LIGHT_SEES = 1, LIGHT_SEES_AGAIN = 1.5;
/**
 * Light a body needs to WORK (a blow, a stitch, a page, a saw cut need to be seen), and to work again once it could not. Above the moon's 2.25 and the game's own "dark enough for hostile creatures to spawn" (4), below a lantern's 14
 * falling one a block (still 5 nine blocks away): by day nobody is affected, under the moon a body can walk but not work, and work at night needs a lit lamp, lantern or torch near. Invented, not approved by owner.
 */
// (one boundary, the game's own DARK_SPAWN: at or under it hostile creatures spawn, and "if they can't see anything, they can't do anything": owner's rule, ruled by main 12-30; the two invented numbers LIGHT_WORKS 5 and 6 are gone)
/** Share of its pace a body keeps in the dark (it feels its way along). Invented, not approved by owner. */
const DARK_SPEED = 0.5;
/** Blocks under the feet at which a ladder cell still holds a body (the ladder's top rung: feet at the top face of the cell). Not approved by owner. */
const CLING_BELOW = 0.05;
/**
 * Blocks round a body in which it looks for a lamp (a block that gives light) when it cannot see to work. A cube of 25 x 25 x 25 cells, about 16000 block reads once for each darkness (not each frame): a cost bound, about a millisecond.
 * Invented, not approved by owner.
 */
const LAMP_SEARCH = 12;
/** Blocks from the intent at which a body has arrived (a body is a walker: it is never on the exact point of a plan that moves). */
export const ARRIVED_GAP = 0.3;
/** A "go there" request (`entry.goTo`) is met within this many blocks sideways and this many up (the errand's own figures: a standing spot beside a block it works on, reach 1.1 up). */
const GO_WITHIN = 0.6, GO_RISE = 1.1;
/** Game seconds a frame must last for the displacement over it to say whether the body moves: a position near x 857 changes in steps of about 1e-13 (a float), so a frame of 1e-16 s shows 0 blocks for a body that walks. A hard limit of the number format. */
const MIN_MEASURE_DT = 1e-3;
/**
 * Pure function. Whether a body stands at the foot of a ladder, so it can take hold of it (the player's rule: you climb a ladder you stand in). A body anywhere else walks to the ladder first.
 * @param {{x: number, z: number}} b - body (blocks) @param {{x: number, z: number}} c - the ladder cell's centre, climb of an intent (minecrew.js climbHook)
 * @returns {boolean}
 * @example atLadder({x: 10.4, z: 20.5}, {x: 10.4, z: 20.5}) // true
 * @example atLadder({x: 60.4, z: 20.5}, {x: 10.4, z: 20.5}) // false (50 blocks off: it walks there, it does not appear on the rung)
 */
export const atLadder = (b, c) => Math.hypot(b.x - c.x, b.z - c.z) <= ARRIVED_GAP;
/** Seconds between two looks at whether the doors this class opened can be shut. */
const DOOR_LOOK_EVERY = 0.4;

/**
 * Pure function. Whether the day's goal moved far enough from the goal a route was searched for to be a new goal: more than GOAL_SHIFT blocks, or a quarter of the gap to it, or another level.
 * @param {number[]} goal - [x, z] or [x, z, goalY] searched for @param {number} x @param {number} z @param {number|undefined} goalY - the goal now @param {number} gap - blocks from the body to the goal
 * @returns {boolean}
 * @example goalMoved([10, 10], 10.5, 10, undefined, 100) // false (half a block of a 100 block trip)
 * @example goalMoved([10, 10], 50, 10, undefined, 100) // true (40 blocks: over a quarter of the gap)
 * @example goalMoved([10, 10, 41], 10, 10, 45, 100) // true (another level)
 */
export function goalMoved(goal, x, z, goalY, gap) {
  return Math.hypot(goal[0] - x, goal[1] - z) > Math.max(GOAL_SHIFT, gap * GOAL_SHIFT_RATIO) || goal[2] !== goalY;
}

/**
 * Pure function. The horizontal velocity [vx, vz] of a body that closes a gap in one step without overshooting, at most `vmax`.
 * @param {number} gx @param {number} gz - the gap to the target (blocks) @param {number} dt - seconds @param {number} vmax - blocks per second @returns {number[]}
 * @example closeGap(3, 4, 1, 10) // [3, 4] (5 blocks in one second at 5 blocks per second is under the cap)
 * @example closeGap(6, 8, 1, 5) // [3, 4] (capped to 5 blocks per second)
 * @example closeGap(0, 0, 0.1, 5) // [0, 0]
 */
export function closeGap(gx, gz, dt, vmax) {
  const d = Math.hypot(gx, gz);
  if (d < 1e-9) return [0, 0];
  const v = Math.min(vmax, d / dt);
  return [gx / d * v, gz / d * v];
}

/**
 * Pure function. Splits `total` game seconds into equal steps of at most `max`.
 * @param {number} total @param {number} max @returns {{n: number, h: number}} n steps of h seconds (n 0 for no time)
 * @example splits(1.7, 0.25) // {n: 7, h: 0.2428...}
 * @example splits(0.1, 0.25) // {n: 1, h: 0.1}
 * @example splits(0, 0.25) // {n: 0, h: 0}
 */
export function splits(total, max) {
  const n = Math.ceil(total / max);
  return {n, h: n ? total / n : 0};
}

/**
 * Pure function. The intent of a body that was asked to go somewhere (`entry.goTo = {x, z, y?, within?, doing?, carry?: {prop}}`; carry: a prop held in the hands while it is on (activities.js holdCarry)): the day's intent with its place replaced, walking, with nothing it stands on or works at (the errand owns the body until it clears `goTo`).
 * @param {object} w - the day's intent @param {{x: number, z: number, doing?: string}} go @returns {object}
 * The day's own work goes too (`rig`, `farm`, `act`): an errand's figure is posed by its own acts (activities.js DOING_ACT of `doing`), never by the plan of the round the person is not on (a farmer sent hunting lay in the furrow
 * of his farm plan, and his farm cells were counted as worked).
 * @example goIntent({x: 1, z: 2, moving: false, lift: 0.6, doing: "sleeps"}, {x: 9, z: 4}) // {x: 9, z: 4, moving: true, lift: 0, doing: "sleeps", needs: null, climb: null, ...}
 * @example goIntent({x: 1, z: 2, doing: "works", rig: {act: "fetch", mode: "farm"}, act: "fetch", farm: {key: "a"}}, {x: 9, z: 4}).rig // null
 */
export function goIntent(w, go) { return {...w, x: go.x, z: go.z, moving: true, lift: 0, hidden: false, needs: null, climb: go.climb ?? null, parent: null, meal: null, rig: null, farm: null, act: null, doing: go.doing ?? w.doing, carry: go.carry ?? null}; }

/**
 * Pure function. The answer to a "go there" request after a step: `{arrived, blocked, reason, gap, dy, idle}` (idle: seconds at the end of the frame the body did not need to move, 0 when the step does not say). arrived is the body's own: the horizontal gap is within `go.within` (0.6) and, when the request gave a height, the body is within 1.1 of it.
 * @param {{gap?: number, blocked?: boolean}} r - the step's result @param {number} bodyY @param {{x: number, z: number, y?: number, within?: number, inRadius?: boolean}} go
 * @returns {{arrived: boolean, blocked: boolean, reason: string|null, code: string|null, gap: number|null, dy: number|null, idle: number}} code = BLOCK kind of a blocked body (the step's `blockCode`; "no_route" when the step did not say)
 * @example goResult({gap: 0.2, blocked: false}, 41, {x: 9, z: 4, y: 41}) // {arrived: true, blocked: false, reason: null, code: null, gap: 0.2, dy: 0, idle: 0}
 * @example goResult({gap: 1, blocked: true, blockCode: "no_headroom", blockReason: "no room to stand or hop there: leaves or blocks overhead (at 1,2,3)"}, 41, {x: 9, z: 4}).code // "no_headroom"
 * @example goResult({gap: 0.1, blocked: false}, 42, {x: 9, z: 4, y: 41, within: 0.23, inRadius: true}).arrived // false (a block up in the air: the drop is out of the pickup radius)
 * @example goResult({gap: 7, blocked: true}, 41, {x: 9, z: 4}) // {arrived: false, blocked: true, reason: "no way through the blocks to the place", code: "no_route", gap: 7, dy: null, idle: 0}
 */
export function goResult(r, bodyY, go) {
  const gap = r.gap ?? null, dy = go.y === undefined ? null : Math.abs(bodyY - go.y), within = go.within ?? GO_WITHIN;
  const near = gap !== null && (go.inRadius ? Math.hypot(gap, dy ?? 0) <= within : gap <= within && (dy === null || dy <= GO_RISE)); // inRadius: `within` is the radius of a ball (a drop is picked up within the pickup radius of the feet, height included), so a body one block above the spot in the air has not arrived
  const headroom = r.blocked && (r.blockCode === BLOCK.NO_HEADROOM || r.blockCode === BLOCK.UNLOADED); // the true reason is passed on when the body knows it; the rest keep the old words
  return {arrived: near, blocked: !!r.blocked, reason: r.blocked ? headroom ? r.blockReason : "no way through the blocks to the place" : null, code: r.blocked ? r.blockCode ?? BLOCK.NO_ROUTE : null, gap, dy, idle: r.idle ?? 0};
}

/**
 * Pure function. The seconds a body spent in each state between two readings of its account (`e.bd.stats`): `now` minus `then`, every state present. A reading is undefined before the body's first step (all zero).
 * @param {{moving?: number, standing?: number, blocked?: number, resting?: number}|undefined} now @param {{moving?: number, standing?: number, blocked?: number, resting?: number}|undefined} then
 * @returns {{moving: number, standing: number, blocked: number, resting: number}}
 * @example statsSince({moving: 50, standing: 12, blocked: 3, resting: 0}, {moving: 20, standing: 12, blocked: 0}) // {moving: 30, standing: 0, blocked: 3, resting: 0}
 * @example statsSince(undefined, undefined) // {moving: 0, standing: 0, blocked: 0, resting: 0}
 */
export function statsSince(now, then) {
  return Object.fromEntries(["moving", "standing", "blocked", "resting"].map(k => [k, (now?.[k] ?? 0) - (then?.[k] ?? 0)]));
}

/**
 * Pure function. Whether a block id is a thing that is there (not air, not unloaded, not a liquid): what an act needs under or at its place (an anvil's slab, a stump, a bed, a ladder rung).
 * @param {number} id - world.getBlock result @returns {boolean}
 * @example blockThere(0) // false (air)
 * @example blockThere(-1) // false (not loaded: the caller checks loaded() first)
 * @example blockThere(1) // true (any solid block id of the registry that is not a liquid)
 */
export function blockThere(id) { return id > 0 && !blocks[id]?.liquid; }

/**
 * Pure function. The height of a climber on a ladder: y0 + (y1 - y0) * u, u clamped to 0..1 by the caller's plan (a number outside it is the plan's fault and shows).
 * @param {{y0: number, y1: number, u: number}} climb @returns {number}
 * @example climbY({y0: 36, y1: 41, u: 0.4}) // 38
 * @example climbY({y0: 41, y1: 36, u: 1}) // 36 (going down)
 */
export function climbY({y0, y1, u}) { return y0 + (y1 - y0) * u; }

/**
 * Pure function. Whether a block id is a made path (the block `path` or one of its looks on other ground).
 * @param {number} id @returns {boolean}
 * @example isPathId(ID.path) // true
 * @example isPathId(ID.stone) // false
 */
export function isPathId(id) { return PATH_IDS.has(id); }

/**
 * Pure function. How many crossings a made path cell lasts before it wears away: a draw that belongs to the cell (and the world's seed and how often it was laid again), geometric with chance 1 / `oneIn` per crossing.
 * The same for every run of a world, near the player or not: whoever counts the crossings (a body, or the sim's own count) asks the cell.
 * @param {number} x @param {number} z - cell @param {number} seed - the world's seed plus the cell's lives so far @param {number} oneIn - one crossing in this many wears it @returns {number} at least 1
 * @example wearLifetime(10, 20, 7, 1000) // the same number every time, about 1000 on the average over cells
 * @example wearLifetime(10, 20, 7, 1) // 1 (every crossing wears)
 */
export function wearLifetime(x, z, seed, oneIn) {
  if (oneIn <= 1) return 1;
  return 1 + Math.floor(Math.log(1 - hash01(x * CELL_ROW + z, seed)) / Math.log(1 - 1 / oneIn));
}

/**
 * Pure function. The light a body sees by: the brighter of block light and the sky light under the day's brightness (0..15).
 * @param {{sky: number, block: number}} light - world.getLight @param {number} skyScale - the game's daylight scale (0.15 at night to 1 at noon) @returns {number}
 * @example lightLevel({sky: 15, block: 0}, 0.15) // 2.25 (open ground at night: the moon)
 * @example lightLevel({sky: 0, block: 12}, 0.15) // 12 (by a torch)
 * @example lightLevel({sky: 0, block: 0}, 1) // 0 (a closed cellar)
 */
export function lightLevel(light, skyScale) { return Math.max(light.block, light.sky * skyScale); }

/**
 * Pure function. Whether a body sees at a light level: it needs LIGHT_SEES, and once it was in the dark LIGHT_SEES_AGAIN.
 * @param {number} level @param {boolean} wasDark @returns {boolean}
 * @example sees(2.25, false) // true (moonlight)
 * @example sees(0.4, false) // false
 * @example sees(1.2, true) // false (still dark: it needs a little more to see again)
 */
export function sees(level, wasDark) { return level >= (wasDark ? LIGHT_SEES_AGAIN : LIGHT_SEES); }

/**
 * Pure function. Whether a body sees well enough to work: the light is above the game's DARK_SPAWN (enemies/night.js: the level at or under which hostile creatures spawn).
 * @param {number} level @returns {boolean}
 * @example seesToWork(15) // true (daylight)
 * @example seesToWork(2.25) // false (under the moon: it can walk, not work)
 * @example seesToWork(4) // false (the spawn boundary itself is dark)
 * @example seesToWork(12) // true (by a lamp)
 */
export function seesToWork(level) { return level > DARK_SPAWN; }

/**
 * Pure function. Whether an intent is an act that needs sight: standing at a place to do a trade's work (an act of the rig, or a place the act needs); not walking, not resting.
 * @param {{moving?: boolean, act?: string|null, rig?: object|null, needs?: object|null, lift?: number}} w @returns {boolean}
 * @example needsSight({moving: false, act: "pick"}) // true
 * @example needsSight({moving: true, act: "pick"}) // false (walking)
 * @example needsSight({moving: false, lift: 0.6, act: null}) // false (asleep)
 */
export function needsSight(w) { return !w.moving && !((w.lift ?? 0) > 0) && !!(w.act || w.rig || w.needs); }

export class Bodies {
  /** @param {object} rt - the FrontierRuntime (g, state) */
  constructor(rt) {
    this.rt = rt; this.g = rt.g;
    this.unknownSeconds = 0; // body-seconds spent reading UNKNOWN light (watchLight; lightread.js), all bodies
    this.clock = 0; this.searchBank = 0; this.routeCache = new RouteCache(this.g.world); this.queue = []; this.frameNo = 0; this.meanCells = null; /* the routes known, the bodies waiting for a search (oldest first), the frames so far, the cells a search takes on average */ this.opened = new Map(); this.doorT = 0; this.told = new Set();
    this.doorAt = (x, y, z) => { const c = this.g.mb?.constructAt(x, y, z); return c?.kind.moves ? c : null; };
    this.searching = new Set(); // the bodies with a route search under way (`e.bd.search`): a block that changes where a search has looked ends it (it starts again), as the search reads only blocks that stay as they were (walk.js routeSearch)
    this.g.world.on?.("block", (x, y, z, oldId, newId) => { if (!walkNeutral(oldId, newId) && !this.doorAt(x, y, z)) for (const st of this.searching) if (st.search.run?.reads(x, y, z)) this.dropSearch(st); });
    this.routeCache.skipAt = this.doorAt; // a change in a door's cell is invisible to the searches (they skip door leaves): the leaf swinging open and shut does not end a refusal (routecache.js blockChanged)
    this.pathSpeed = PATH_SPEED; // the sim's paths.speed.path, when it gives one
    this.speedCache = new Map(); this.refY = 0; // the speed of a cell, kept for a frame (blocks change); the height searches look for the surface at
    this.speedAt = (x, z) => this.pathSpeedAt(x, z); // (x, z) -> relative walking speed of the cell (1 = open ground): a made path is faster
    this.wearOneIn = WEAR_ONE_IN; // one crossing in this many wears a made path cell (tests and the sim may set another)
    this.crossings = new Map(); // cell key -> {x, z, n (crossings since it was laid), batch (crossings since the sim was told), life, town}
    this.wornCells = 0;
  }

  /** Query. Whether the world has the cell under (x, z) loaded: a column that is not loaded reads as solid, so a body there is left on the plan. @param {number} x @param {number} y @param {number} z @returns {boolean} */
  loaded(x, y, z) { return this.g.world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)) !== -1; }

  /** Command. Starts a frame: the route searches of the frame are counted again, and the doors this class opened are shut once nobody is near them. @param {number} dt - seconds */
  frame(dt) {
    this.frameNo++; this.queue = this.queue.filter(s => s.queued.seen === this.frameNo - 1); /* a body that did not ask in the last frame no longer waits */
    this.clock += dt; this.searchBank = Math.min(SEARCH_CELLS_PER_SECOND * dt, this.searchBank + SEARCH_CELLS_PER_SECOND * dt); // a frame grants its seconds of cells; a debt from a long search is paid first, a surplus is not saved (an idle town must not save up a hitch)
    this.speedCache.clear(); // the speed of a cell is kept for one frame only (a block or a path can change between frames)
    this.doorT -= dt;
    if (this.doorT > 0) return;
    this.doorT = DOOR_LOOK_EVERY;
    const bodies = [this.g.player.body, ...this.g.mobs.list.map(m => m.body)];
    for (const [key, d] of this.opened) {
      const [x, y, z] = d.at, near = bodies.some(b => Math.abs(b.y - y) < 2 && Math.hypot(b.x - (x + 0.5), b.z - (z + 0.5)) < DOOR_HOLD);
      if (near) { d.since = this.clock; continue; }
      if (this.clock - d.since < DOOR_CLOSE_AFTER) continue;
      const c = this.g.mb.constructAt(x, y, z);
      if (!c || !c.open || this.g.mb.toggle(c, 0)) this.opened.delete(key); // closed (or gone); refused while somebody stands in it: tried again next look
    }
  }

  /**
   * Command. Opens the closed door a walking body is about to meet: the first door cell within DOOR_REACH blocks ahead, at the feet or the head. The door is remembered and shut later (frame).
   * @param {object} b - the body @param {number} dx @param {number} dz - unit heading
   */
  openAhead(b, dx, dz) {
    for (let reach = 0; reach <= DOOR_REACH; reach += 0.45) { // from the body's own cell: a leaf sits at a cell's edge, so a body that stands in the door's cell meets it at once (reach 0.5 first missed it)
      const x = Math.floor(b.x + dx * reach), z = Math.floor(b.z + dz * reach);
      for (const y of [Math.floor(b.y + 0.1), Math.floor(b.y + 1.1)]) {
        const c = this.doorAt(x, y, z);
        if (!c) continue;
        const key = c.anchor.join(",");
        if (c.open) { const d = this.opened.get(key); if (d) d.since = this.clock; continue; }
        if (this.g.mb.toggle(c, 1)) this.opened.set(key, {at: c.anchor, since: this.clock});
      }
    }
  }

  /**
   * Command. A carried child's body rides its carrier's: held `reach` blocks ahead of the carrier along the intent's heading, on the carrier's feet level, with the carrier's velocity (the arms are the carrier's, the child does not
   * walk). The carrier must have stepped this frame already (life.js sorts the carriers first). When the carrying stops (no `w.carrier`) the child's body is where it was put down and walks on from there: there is no jump.
   * Mutates the child's body and `e.bd` (the route is dropped: the carrier's walk is the route).
   * @param {object} e - the child's entry @param {object} st - `e.bd` @param {{dx: number, dz: number, carrier: {body: object, reach: number}}} w - intent
   * @returns {object} the step's result (not moving: a carried child shows no walk)
   */
  ride(e, st, w) {
    const b = e.mob.body, c = w.carrier.body, len = Math.hypot(w.dx, w.dz) || 1;
    b.x = c.x + w.dx / len * w.carrier.reach; b.z = c.z + w.dz / len * w.carrier.reach; b.y = c.y; b.vx = c.vx ?? 0; b.vz = c.vz ?? 0; b.vy = 0; b.onGround = true;
    st.route = null; st.goal = null; st.blocked = null; st.waiting = null; st.ref = null; st.noProgress = 0;
    return {x: b.x, y: b.y, z: b.z, dx: w.dx, dz: w.dz, moving: false, blocked: false, stuck: false, stuckReason: null, waiting: null, interrupt: null, dark: false, dim: false, gap: 0, arrived: true};
  }

  /**
   * Command. One step of a villager's body toward its intent. Sets the creature's body position and velocity (physics, gravity, doors); returns what the figure shows.
   *
   * @param {object} e - the entry (a creature in `e.mob`; its state lives on `e.bd`) @param {{x: number, z: number, dx: number, dz: number, lift?: number, moving: boolean}} w - intent
   * @param {number} dt - game seconds @param {number} pace - the villager's pace (life.js paceOf), 1 = standard @param {number} walkSpeed - blocks per second at pace 1 @param {boolean} still - something (the player's room) keeps the body where it is
   * @param {number} floorY - the plan's floor level under the intent (a rest pose is lifted from it)
   * @returns {{x: number, y: number, z: number, dx: number, dz: number, moving: boolean, blocked: boolean, stuck: boolean, stuckReason: string|null, stuckFinal: boolean, waiting: string|null, interrupt: object|null, dark: boolean, dim: boolean, gap: number, arrived: boolean}} blocked = no complete route or no progress (stuck: the body cannot get there; stuckReason says why; blocked without stuck = the spot is inside a block, the body stands at the nearest place); waiting = "door" or "body in the way" while something that ends by itself holds the body; gap = blocks left to the intent, arrived = gap within ARRIVED_GAP; y is the body's own height: the rig takes it as its ground height; interrupt = {act, why, cell} while the block the act needs is gone
   */
  step(e, w, dt, pace, walkSpeed, still, floorY) {
    const m = e.mob, b = m.body, st = e.bd ??= {route: null, goal: null, since: 0, ref: null, refT: 0, blocked: null, retryAt: 0};
    if (w.carrier) return this.ride(e, st, w);
    st.floorY = floorY; // the plan's floor under the spot: findRouteFor judges whether the spot has a place to stand at this level (not at the level the route happened to end)
    if (!this.loaded(b.x, b.y, b.z)) return {x: b.x, y: b.y, z: b.z, dx: w.dx, dz: w.dz, moving: false, blocked: false}; // the column is not loaded (life.js select gives such a body back to the plan within a pass): the body stays where it is, it is never set to the plan spot
    const met = this.checkNeeds(e, st, w);
    if (w.climb && met && atLadder(b, w.climb)) return this.climb(e, st, w); // on a real ladder: the body rides its cell (a body not yet at the ladder walks there below, and fails loudly when it cannot)
    const gx = w.x - b.x, gz = w.z - b.z, gap = Math.hypot(gx, gz);
    const restTop = (w.lift ?? 0) > 0 && !w.moving && gap <= (st.blocked?.near ? nearReach(st) : REST_REACH) ? this.restTop(e, w, still ? b.x : w.x, still ? b.z : w.z, floorY) : null; // the real surface under a rest pose (null: no rest pose, or nothing to rest on)
    if (restTop !== null) { // a rest pose (asleep on the bed, on a seat): lowered onto the real top from within REST_REACH
      if (!still) { b.x = w.x; b.z = w.z; } // beside the player a figure keeps its own place (it sits down where it stands)
      Object.assign(b, {y: restTop, vx: 0, vy: 0, vz: 0, onGround: true}); st.route = null; st.resting = b.resting = true; st.dark = false; st.dim = false; st.darkTold = false; if (st.interrupt?.why === "dark") st.interrupt = null; this.count(st, dt, "resting"); // asleep: no light needed
      st.blocked = null; st.waiting = null; st.noProgress = 0; st.ref = null; // a body on its bed is blocked by nothing: the walk's "no progress" flag (set beside the bed) outlived the trip, as the clear below for a body at its spot is never reached from here (probe on the page: 4 of 14 "stuck" bodies were asleep)
      return {x: b.x, y: b.y, z: b.z, dx: w.dx, dz: w.dz, moving: false, blocked: false, stuck: false, stuckReason: null, interrupt: st.interrupt ?? null, gap, arrived: gap <= ARRIVED_GAP};
    }
    st.resting = b.resting = false;
    this.watchLight(e, st, w, dt); // too dark to see: no act, half pace
    const {n, h} = splits(dt, SUBSTEP); // the body lives in game time: at x100 a frame holds many seconds of walking, taken in steps the collision can resolve
    let v = {vx: 0, vz: 0, speed: 0}, idle = 0; // idle: the seconds at the END of the frame in which the body was not needed to move (it had come to its spot): the errand's walk hands them on (errands.js)
    for (let i = 0; i < n; i++) { v = this.advance(e, st, w, h, pace, walkSpeed, still); idle = v.top > 0 && v.speed < v.top ? idle + h * (1 - v.speed / v.top) : 0; }
    const moved = Math.hypot(b.x - (st.lastX ?? b.x), b.z - (st.lastZ ?? b.z)); st.lastX = b.x; st.lastZ = b.z;
    const moving = dt >= MIN_MEASURE_DT ? moved / dt > 0.1 : st.moving ?? false, gapNow = Math.hypot(w.x - b.x, w.z - b.z); // a frame too short to measure says nothing about moving (a leftover of 7e-17 s from game.js's frame loop moved a body by less than a float can show at x 857: every walker of a town read "held up on the way" in the page's dump)
    st.moving = moving;
    if (gapNow <= ARRIVED_GAP) { st.blocked = null; st.waiting = null; st.noProgress = 0; } // a body at its spot is blocked by nothing: an old flag must not outlive the trip
    if (gap > GO_WITHIN && gapNow <= GO_WITHIN) idle = Math.max(idle, dt * (GO_WITHIN - gapNow) / (gap - gapNow)); // an errand counts the body as arrived within GO_WITHIN of its spot: the seconds since it came that near (taking the approach as even over the frame)
    const pressed = (st.noProgress ?? 0) >= STUCK_RESETS && gapNow <= NEAR_ENOUGH; // it pressed toward its spot and a block stopped it (the spot is where its body does not fit, a fence post or a forge beside it): it stands at the nearest place, and that is where it has arrived (a smith stood 0.36 from the crew figure's spot all day: ARRIVED_GAP 0.3)
    if (pressed && !st.blocked) { st.blocked = {since: this.clock, version: this.routeCache.version, near: true, kind: "near", reason: "the spot is inside a block (a fence, a pile): it stands at the nearest place", code: BLOCK.INSIDE_BLOCK}; st.retryAt = this.clock + RETRY_AFTER; } // the same state findRouteFor gives a spot it cannot stand on: the crew's clock counts it near enough (emergent.js nearEnough)
    this.count(st, dt, moving ? "moving" : st.blocked ? "blocked" : "standing");
    return {x: b.x, y: b.y, z: b.z, dx: v.speed > 0.05 ? v.vx : w.dx, dz: v.speed > 0.05 ? v.vz : w.dz, moving, blocked: !!st.blocked, stuck: st.blocked?.kind === "stuck", stuckReason: st.blocked?.kind === "stuck" ? st.blocked.reason : null, stuckFinal: st.blocked?.kind === "stuck" && !!st.blocked.final, reach: nearReach(st), blockCode: st.blocked?.code ?? null, blockReason: st.blocked?.reason ?? null, waiting: st.waiting?.reason ?? null, interrupt: st.interrupt ?? null, dark: !!st.dark, dim: !!st.dim, gap: gapNow, arrived: gapNow <= ARRIVED_GAP || pressed, idle};
  }

  /**
   * Query. The block a body stands on over the cell (x, z): the first block that is there from just over the height `y` down a few blocks, and its y; null when there is none.
   * @param {number} x @param {number} z - cell @param {number} y - feet height @returns {{id: number, y: number}|null}
   */
  surfaceAt(x, z, y) {
    for (let cy = Math.floor(y + SURFACE_UP); cy >= Math.floor(y - SURFACE_DOWN); cy--) { const id = this.g.world.getBlock(x, cy, z); if (id > 0 && !blocks[id]?.liquid) return {id, y: cy}; }
    return null;
  }

  /** Query. Relative walking speed of the cell (x, z) at the height searches look at (`this.refY`): `pathSpeed` over a made path, 1 elsewhere; kept for the frame. @param {number} x @param {number} z @returns {number} */
  pathSpeedAt(x, z) {
    const key = x * CELL_ROW + z, hit = this.speedCache.get(key);
    if (hit !== undefined) return hit;
    const top = this.surfaceAt(x, z, this.refY), speed = top && isPathId(top.id) ? this.pathSpeed : GRASS_SPEED;
    this.speedCache.set(key, speed);
    return speed;
  }

  /** Query. How fast the ground under a body is walked, relative to open ground (see pathSpeedAt). @param {object} b - the body @returns {number} */
  underfoot(b) { this.refY = b.y; return this.pathSpeedAt(Math.floor(b.x), Math.floor(b.z)); }

  /**
   * Command. Counts a body's crossings of made path cells: each time a body standing on the ground steps into a cell whose surface is a path, the cell's crossings go up by one (for the wear and for the sim's monthly `walked`
   * batch); when they reach the cell's lifetime (wearLifetime) it wears away to bare ground. Mutates `this.crossings`, `st.cell` and, on a wear, the world.
   * @param {object} e @param {object} st - `e.bd` @param {object} b - the body
   */
  cross(e, st, b) {
    const cx = Math.floor(b.x), cz = Math.floor(b.z), key = cx * CELL_ROW + cz;
    if (st.cell === key) return;
    st.cell = key;
    if (!b.onGround) return;
    const top = this.surfaceAt(cx, cz, b.y);
    if (!top || !isPathId(top.id)) return;
    const rec = this.crossings.get(key) ?? {x: cx, z: cz, n: 0, batch: 0, life: 0, town: e.town.id};
    this.crossings.set(key, rec);
    rec.n++; rec.batch++;
    if (rec.n >= wearLifetime(cx, cz, WORLD_SEED + rec.life, this.wearOneIn)) this.wear(rec, top.y);
  }

  /**
   * Command. Wears a path cell away: the block becomes the bare ground of the cells beside it at that level (the commonest one; dirt when there are none). The cell counts from nothing again if a path maker lays it.
   * @param {{x: number, z: number, n: number, life: number}} rec @param {number} y - height of the path block
   */
  wear(rec, y) {
    const w = this.g.world, ground = new Map();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const id = w.getBlock(rec.x + dx, y, rec.z + dz); if (id > 0 && !isPathId(id) && !blocks[id]?.liquid && blocks[id]?.shape === "cube") ground.set(id, (ground.get(id) ?? 0) + 1); }
    const [id] = [...ground].sort((a, c) => c[1] - a[1])[0] ?? [ID.dirt];
    const onRoad = !!this.rt.ground?.road?.(rec.x, rec.z); // a road is the sim's: a worn cell of a built stretch is a hole it is told of (live.js blockChanged) and a crew lays it again, so it is not recorded; a town lane is the world's own paint, so the wear is recorded like any block change and kept
    w.setBlock(rec.x, y, rec.z, id, !onRoad);
    rec.n = 0; rec.life++; this.wornCells++;
  }

  /**
   * Command. Hands over the crossings of made paths counted since the last call, for the sim's monthly `walked` command, and starts counting again.
   * @returns {Array<{town: number, crossings: number[][]}>} crossings [x, z, count]
   * @example bodies.takeCrossings() // [{town: 0, crossings: [[812, 340, 14], [813, 340, 9]]}]
   */
  takeCrossings() {
    const byTown = new Map();
    for (const rec of this.crossings.values()) {
      if (!rec.batch) continue;
      if (!byTown.has(rec.town)) byTown.set(rec.town, []);
      byTown.get(rec.town).push([rec.x, rec.z, rec.batch]); rec.batch = 0;
    }
    return [...byTown].map(([town, crossings]) => ({town, crossings}));
  }

  /**
   * Command (remembers `e.bd.lightSeen`, the light of the last open cell the body's middle was in). The light a villager's body sees by (see lightLevel): {sky, block, level}, read at the middle of the body (the last open cell's when the middle is inside an opaque block) from the world's own light (block light and sky light) and the game's daylight scale.
   * @param {object} e - the entry @returns {{sky: number, block: number, level: number}|null} null: no job has lit the section yet (unknown, lightread.js)
   */
  lightAt(e) {
    const b = e.mob.body, st = e.bd, inside = !!blocks[this.g.world.getBlock(Math.floor(b.x), Math.floor(b.y + b.h / 2), Math.floor(b.z))]?.opaque; // a body inside an opaque block for a frame (the block it stood at came back) sees by the light it had in the last open cell: the light inside stone is 0
    const l = inside && st?.lightSeen ? st.lightSeen : readLight(this.g.world, Math.floor(b.x), Math.floor(b.y + b.h / 2), Math.floor(b.z));
    if (!l) return null; // no job has lit this section yet: UNKNOWN (lightread.js), not dark
    if (!inside && st) st.lightSeen = l;
    return {sky: l.sky, block: l.block, level: lightLevel(l, this.g.mobs.skyScale ?? 1)};
  }

  /**
   * Command. Reads the light at the body (two thresholds). `e.bd.dark` is true while the light is under LIGHT_SEES: the body cannot walk safely, it goes at half pace (advance). `e.bd.dim` is true while it is under LIGHT_WORKS: an act that needs
   * sight (needsSight) is interrupted, `e.bd.interrupt = {act, why: "dark", cell}`, with one line in the town's log for each dimness; it clears when the light is back (or when the intent is not an act). Sleepers are not asked (step does not come here for a rest pose).
   * Mutates `st.dark`, `st.dim`, `st.interrupt`, `st.darkTold`, `rt.events`.
   * @param {object} e @param {object} st - `e.bd` @param {object} w - intent
   */
  /**
   * Query. The nearest block that gives light (a lamp, a torch, a lantern, a fire) within LAMP_SEARCH blocks of a cell, or null.
   * @param {number[]} cell - [x, y, z] @returns {number[]|null} [x, y, z]
   * @example bodies.nearestLamp([0, 41, 0]) // [3, 41, 3] (a torch stands there), null when nothing lights the cell's surroundings
   */
  nearestLamp(cell) {
    const w = this.g.world; let best = null, bestD = Infinity;
    for (let dx = -LAMP_SEARCH; dx <= LAMP_SEARCH; dx++) for (let dy = -LAMP_SEARCH; dy <= LAMP_SEARCH; dy++) for (let dz = -LAMP_SEARCH; dz <= LAMP_SEARCH; dz++) {
      const id = w.getBlock(cell[0] + dx, cell[1] + dy, cell[2] + dz);
      if (id > 0 && blocks[id]?.light > 0) { const d = dx * dx + dy * dy + dz * dz; if (d < bestD) { bestD = d; best = [cell[0] + dx, cell[1] + dy, cell[2] + dz]; } }
    }
    return best;
  }

  watchLight(e, st, w, dt) {
    const l = this.lightAt(e);
    if (!l) { st.unknownS = (st.unknownS ?? 0) + dt; this.unknownSeconds += dt; return; } // UNKNOWN light: he keeps doing what he was doing: no dark interrupt, no change of `dark`/`dim`/`needsLight`, no new light-gated start
    st.dark = !sees(l.level, !!st.dark); st.dim = !seesToWork(l.level);
    const mine = st.interrupt?.why === "dark";
    if (!st.dim) { st.darkTold = false; e.needsLight = null; if (mine) st.interrupt = null; return; }
    if (!needsSight(w)) { e.needsLight = null; if (mine) st.interrupt = null; return; } // walking in the dim is not stopped
    if (st.interrupt) return;
    const bd = e.mob.body, act = w.rig?.act ?? w.act ?? w.doing, cell = [Math.floor(bd.x), Math.floor(bd.y), Math.floor(bd.z)];
    st.interrupt = {act, why: "dark", cell};
    e.needsLight = {act, cell, lamp: this.nearestLamp(cell)}; // the request to the trade layers: "I need light here" (a torch to fetch or place; lamp = the nearest light block, null when there is none)
    if (st.darkTold) return;
    st.darkTold = true;
    this.rt.events.push({kind: "stuck", day: this.rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} cannot see to work (${act}): it is too dark where they stand`, body: true, at: {cell: st.interrupt.cell, light: +l.level.toFixed(1)}});
  }

  /**
   * Command. Adds game seconds to a body's account of what it did: `e.bd.stats = {moving, standing, blocked, resting}` (seconds since the creature was made; what the layer that decides when a villager's next activity starts reads).
   * @param {object} st - `e.bd` @param {number} dt - game seconds @param {"moving"|"standing"|"blocked"|"resting"} what
   */
  count(st, dt, what) { st.stats ??= {moving: 0, standing: 0, blocked: 0, resting: 0}; st.stats[what] += dt; }

  /**
   * Command. Looks at the real block an act needs (`w.needs = {cell: [x, y, z], kind, solid}`: the intent of a trade at a place). When it is gone, sets `e.bd.interrupt = {act, why, cell}` (the rig side stops the act)
   * and tells the town once for each villager and cell; the body then stands or falls as physics says. The interrupt is cleared when `needs.cell` changes or the block is back. Mutates `st.interrupt`, `rt.events`, `this.told`.
   * @param {object} e @param {object} st - `e.bd` @param {{needs?: {cell: number[], kind: string, solid: boolean}, act?: string, doing: string}} w - intent @returns {boolean} whether the needed block is there (true when the intent needs none)
   */
  checkNeeds(e, st, w) {
    const need = w.needs;
    if (!need) { this.clearInterrupt(st); return true; }
    const [x, y, z] = need.cell;
    if (blockThere(this.g.world.getBlock(x, y, z))) { this.clearInterrupt(st); return true; }
    if (st.interrupt && st.interrupt.cell.join() === need.cell.join()) return false;
    const act = w.rig?.act ?? w.act ?? w.doing;
    st.interrupt = {act, why: need.kind === "climb" ? "the ladder is gone" : "what the act works at is gone", cell: [...need.cell]};
    this.reportInterrupt(e, st.interrupt);
    return false;
  }

  /** Command. Drops an interrupt of a missing block; one of the dark (watchLight) stays until the body sees again. Mutates `st.interrupt`. @param {object} st - `e.bd` */
  clearInterrupt(st) { if (st.interrupt?.why !== "dark") st.interrupt = null; }

  /** Command. Tells the town, once for each villager and cell, that an act stopped because the block it needs is gone: a town-log line. Mutates `rt.events` and `this.told`. @param {object} e @param {{act: string, why: string, cell: number[]}} it */
  reportInterrupt(e, it) {
    const key = `${e.person.id}:need:${it.cell.join()}`;
    if (this.told.has(key)) return;
    this.told.add(key);
    this.rt.events.push({kind: "stuck", day: this.rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} had to stop (${it.act}): ${it.why}`, body: true, at: {cell: it.cell}});
  }

  /**
   * Command. A body on a real ladder (the ladder block is there): kinematic on its cell, x and z at the ladder, y = y0 + (y1 - y0) * u, no gravity. Sets the body's place and zeroes its velocity.
   * @param {object} e @param {object} st @param {{climb: {x: number, z: number, y0: number, y1: number, u: number}, dx: number, dz: number}} w @returns {{x: number, y: number, z: number, dx: number, dz: number, moving: boolean, blocked: boolean}}
   */
  climb(e, st, w) {
    const b = e.mob.body, c = w.climb;
    Object.assign(b, {x: c.x, z: c.z, y: climbY(c), vx: 0, vy: 0, vz: 0, onGround: true}); e.mob.fall = 0; e.mob.lastY = undefined; /* placed on the rung: not a fall (hazards.js counts the height lost between two steps) */ st.route = null; st.resting = false; st.lastX = b.x; st.lastZ = b.z;
    return {x: b.x, y: b.y, z: b.z, dx: w.dx, dz: w.dz, moving: false, blocked: false, interrupt: null, gap: 0, arrived: true}; // on the ladder the climb is the plan's: the body is where it should be
  }

  /**
   * Command. One sub-step of `h` game seconds that carries the leftover time past a route waypoint: a body that stops on a waypoint part-way through the sub-step (closeGap halts it there) turns to the next waypoint and walks on for the rest of the sub-step, as the player does, instead of standing until the next sub-step (it lost up to a sub-step per waypoint). Mutates the body and `e.bd`.
   * @param {object} e @param {object} st - `e.bd` @param {object} w - intent @param {number} h - game seconds (at most SUBSTEP) @param {number} pace @param {number} walkSpeed @param {boolean} still
   * @returns {{vx: number, vz: number, speed: number, top: number}} as advanceStep, averaged over the time of the sub-step
   */
  advance(e, st, w, h, pace, walkSpeed, still) {
    const b = e.mob.body;
    let v = this.advanceStep(e, st, w, h, pace, walkSpeed, still), left = h - h * (v.top > 0 ? Math.min(1, v.speed / v.top) : 1);
    let sumX = v.vx * (h - left), sumZ = v.vz * (h - left), t = h - left;
    while (!still && left > LEFTOVER_MIN && v.speed > 0 && st.route?.points.length > 1 && Math.hypot(st.route.points[0][0] - b.x, st.route.points[0][2] - b.z) < WAYPOINT_REACHED) {
      const next = this.advanceStep(e, st, w, left, pace, walkSpeed, still), used = left * (next.top > 0 ? Math.min(1, next.speed / next.top) : 1);
        sumX += next.vx * used; sumZ += next.vz * used; t += used; left -= used; v = {...next};
      if (used <= 0) break;
    }
    const mx = t > 0 ? sumX / h : 0, mz = t > 0 ? sumZ / h : 0;
    return {vx: mx, vz: mz, speed: Math.hypot(mx, mz), top: v.top};
  }

  /**
   * Command. One sub-step of `h` game seconds of the body's chase of the intent: route, door, hop, fall, collide. Mutates the body (`e.mob.body`) and `e.bd`.
   * @param {object} e @param {object} st - `e.bd` @param {object} w - intent @param {number} h - game seconds (at most SUBSTEP) @param {number} pace @param {number} walkSpeed @param {boolean} still
   * @returns {{vx: number, vz: number, speed: number, top: number}} the horizontal velocity of the sub-step and the top speed it could have had (speed / top: the share of the sub-step the body was moving)
   */
  advanceStep(e, st, w, h, pace, walkSpeed, still) {
    const b = e.mob.body, dt = h, gx = w.x - b.x, gz = w.z - b.z, gap = Math.hypot(gx, gz), vmax = Math.min(SPEED_CEILING, Math.min(RUN_MAX, walkSpeed * pace * CATCHUP) * this.underfoot(b) * (st.dark ? DARK_SPEED : 1) * (e.creep ?? 1)); // e.creep: a share of its walking speed a trade asks for (the hunter's stalk, huntrun.js); not approved by owner
    const env = surroundings(this.g.world, b), afloat = env.water; // the player's own test (chest in water): a body that is afloat swims as the player treads water (swim.js swimStep)
    let aim = [w.x, w.z], hop = false;
    if (still || gap < ARRIVED) { aim = [b.x, b.z]; st.route = null; }
    else {
      if (st.goal && goalMoved(st.goal, w.x, w.z, w.goalY, gap)) { st.route = null; st.blocked = null; st.goal = null; } // the day moved on: a new goal
      if (!st.route) {
        if (st.blocked && this.clock < st.retryAt) aim = [b.x, b.z]; // no way to the goal, and at the nearest the blocks allow: waits where it is
        else if (this.g.world.getBlock(Math.floor(w.x), Math.floor(b.y), Math.floor(w.z)) < 0) { this.blockUnloaded(e, st, b, w, {x: Math.floor(w.x), z: Math.floor(w.z)}); aim = [b.x, b.z]; } // the spot is on land that is not loaded: refused on the first frame, before the body sets out toward it
        else if (!this.openLine(b, w)) { this.findRouteFor(e, st, b, w); if (!st.route && !w.climb) aim = [b.x, b.z]; if (!st.route && w.climb) st.blocked = null; /* a climb's spot is the ladder cell below the body: no route reaches it over the blocks, the body walks straight onto the rung, and is not blocked: the rung is no place a route ends */ } // a closed straight line is routed whatever the gap (a spot 1 block away behind a post corner was pressed at for ever); until the route is found the body waits where it is: it never walks into the wall for seconds (a long frame did)
      }
      if (st.route) { const wp = st.route.points[0]; aim = [wp[0], wp[2]]; hop = wp[1] > b.y + 0.6; if (Math.hypot(wp[0] - b.x, wp[2] - b.z) < WAYPOINT_REACHED && (afloat || Math.abs(wp[1] - b.y) < HOP_RISE + 0.1)) { st.route.points.shift(); if (!st.route.points.length) st.route = null; else { const nx = st.route.points[0]; aim = [nx[0], nx[2]]; hop = nx[1] > b.y + 0.6; } } }
    }
    const topSpeed = afloat ? Math.min(vmax, PLAYER.swim) : vmax; // in water the player's swim speed is the cap
    let [vx, vz] = closeGap(aim[0] - b.x, aim[1] - b.z, dt, topSpeed), speed = Math.hypot(vx, vz);
    if (speed > 0) this.openAhead(b, vx / speed, vz / speed);
    if (afloat) { // swims as the player treads water: jump (stroke up) while the head is under or a bank stops it, the player's pull-out onto a bank
      [b.vx, b.vy, b.vz] = swimStep([b.vx, b.vy, b.vz], env, {x: speed > 0 ? vx / topSpeed : 0, z: speed > 0 ? vz / topSpeed : 0, jump: env.headWater || b.hitWall, sneak: false}, dt, {speed: topSpeed, accel: PLAYER.waterAccel});
      if (speed > 0 && b.hitWall && canPullOut(this.g.world, b, vx / speed, vz / speed)) { b.vy = POOL_EXIT.speed; b.onGround = false; }
      else if (speed > 0 && b.hitWall && b.onGround && hop) { b.vy = PLAYER.jump; b.onGround = false; } // a bank above the pull-out on a bed in a pool one block deep: the player's own way out, a jump from the bed and the auto-step onto the bank (walk.js WADE_JUMP_REACH)
    } else {
      b.vx = vx; b.vz = vz;
      const clinging = this.onClimbable(b); // a body in a ladder cell holds on (the player's rule: env.climb): it is on the rung, and steps off the top sideways instead of dropping down the shaft
      if (clinging) { b.vy = 0; b.onGround = true; } else b.vy = Math.max(b.vy - GRAVITY * (this.g.world.terrain?.gravityScale ?? 1) * dt, -FALL_MAX_SPEED);
      if ((b.hitWall || hop) && b.onGround && speed > 0.2 && this.canHop(b, vx, vz)) { b.vy = HOP_SPEED; b.onGround = false; }
    }
    const pre = this.faults ? [b.x, b.y, b.z] : null;
    moveBody(this.g.world, b, b.vx * dt, b.vy * dt, b.vz * dt, {step: 0.6});
    this.cross(e, st, b);
    if (this.faults && !fitsAtPoint(this.g.world, b.x, b.y, b.z, (x, y, z) => !!this.doorAt(x, y, z)) && this.faults.length < 12) this.faults.push({id: e.person.name, pre, post: [b.x, b.y, b.z], v: [vx, b.vy, vz], dt, hit: b.hitWall, hop, doing: w.doing});
    this.watchProgress(e, st, b, w, gap, dt);
    return {vx, vz, speed, top: topSpeed};
  }

  /** Query. Whether the body's feet are on top of a climbable block or its middle is in one (a ladder: block property `climb`, what the player climbs). @param {object} b - body {x, y, z, h} @returns {boolean} */
  onClimbable(b) { return [b.y - CLING_BELOW, b.y + b.h / 2].some(y => !!blocks[this.g.world.getBlock(Math.floor(b.x), Math.floor(y), Math.floor(b.z))]?.climb); }

  /**
   * Command. A body of a scene's actor (a raid, a birth, an honour: scenes/) stands where the scene puts it, on the real ground there: gravity and collision still hold, nothing walks.
   * @param {object} e @param {{x: number, z: number, dx: number, dz: number}} w - where the scene puts the actor @param {number} dt - game seconds @returns {{x: number, y: number, z: number, dx: number, dz: number, moving: boolean, blocked: boolean}}
   */
  place(e, w, dt) {
    const b = e.mob.body;
    if (!this.loaded(b.x, b.y, b.z)) return {x: b.x, y: b.y, z: b.z, dx: w.dx, dz: w.dz, moving: !!w.moving, blocked: false}; // not loaded: stays (see step)
    const moved = Math.hypot(w.x - b.x, w.z - b.z);
    b.x = w.x; b.z = w.z; b.vx = b.vz = 0; // a scene measures its contacts at its own points: the actor is put there (it is the scene's act, not the body's walk)
    const {n, h} = splits(dt, SUBSTEP);
    for (let i = 0; i < n; i++) { b.vy = Math.max(b.vy - GRAVITY * h, -FALL_MAX_SPEED); moveBody(this.g.world, b, 0, b.vy * h, 0, {step: 0.6}); }
    return {x: b.x, y: b.y, z: b.z, dx: w.dx, dz: w.dz, moving: !!w.moving || moved / dt > 0.1, blocked: false};
  }

  /**
   * Query (reports once when nothing is there: mutates `e.bd.noRest` and `rt.events`). The height the body rests at for a rest pose: the highest top of a block box at the spot between the floor and the
   * plan's rest height (floor + lift, a little above) with room for the body over it; a carried child (and a figure at a meal, whose pose has its own lift) rests at the plan's height. Null when there is nothing to lie or sit on (the bed
   * or seat is gone): the body then stays on the floor like anybody, and the town log says so once.
   * @param {object} e @param {{x: number, z: number, lift: number, liftTo?: number, doing: string, parent?: string}} w @param {number} x @param {number} z - the spot @param {number} floorY - the plan's floor under it @returns {number|null}
   */
  restTop(e, w, x, z, floorY) {
    if (w.parent || w.meal) return floorY + w.lift; // in somebody's arms; at a meal the rig's sitting pose has its own lift (meals/mealpose.js sinks the hips onto the seat's top)
    const lo = floorY + REST_PROBE * 2, hi = floorY + Math.max(w.lift, w.liftTo ?? 0) + REST_ABOVE, p = REST_PROBE; // liftTo: the full height the pose will reach (the plan's lift grows while they sit down, the bench is where it ends)
    const tops = boxesIn(this.g.world, [x - p, floorY - 1, z - p], [x + p, hi, z + p], [], null).map(box => box[4]).filter(t => t >= lo && t <= hi && fitsAtPoint(this.g.world, x, t, z, null, {w: BODY.w, h: REST_CLEARANCE})).sort((a, c) => c - a);
    if (tops.length) { if (e.bd) e.bd.noRest = false; return tops[0]; }
    const st = e.bd; if (st && !st.noRest) { st.noRest = true; this.reportNoRest(e, w, x, z, floorY); }
    return null;
  }

  /** Command. Tells the town, once for each villager, that the day's rest has nothing under it (the bed or seat the sim has them on is gone): a town-log line. Mutates `rt.events` and `this.told`. @param {object} e @param {object} w @param {number} x @param {number} z @param {number} floorY */
  reportNoRest(e, w, x, z, floorY) {
    const key = e.person.id + ":rest";
    if (this.told.has(key)) return;
    this.told.add(key);
    const snap = this.rt.state?.snap, round = v => Math.round(v * 10) / 10;
    this.rt.events.push({kind: "stuck", day: snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} has no bed or seat where the day puts them (${w.doing}): they stay on the floor`, body: true, at: {spot: [round(x), round(floorY), round(z)]}});
  }

  /** Query. Whether the straight walk from the body toward the intent is open for the next LOOKAHEAD blocks on the body's level (a short walk to the intent itself too). */
  openLine(b, w) {
    const gap = Math.hypot(w.x - b.x, w.z - b.z), k = Math.min(1, LOOKAHEAD / gap), to = [b.x + (w.x - b.x) * k, b.z + (w.z - b.z) * k];
    return lineWalkable(this.g.world, [b.x, b.z], to, b.y, (x, y, z) => !!this.doorAt(x, y, z));
  }

  /** Query. Whether a hop clears the step the body walks into: the cell ahead has a level at most a hop up. */
  canHop(b, vx, vz) {
    const s = Math.hypot(vx, vz) || 1, x = Math.floor(b.x + vx / s * 0.6), z = Math.floor(b.z + vz / s * 0.6), level = levelNear(this.g.world, x, z, b.y, (cx, cy, cz) => !!this.doorAt(cx, cy, cz));
    const lowWall = () => borderAt(this.g.world, b.x + vx / s * WALL_PROBE, b.y, b.z + vz / s * WALL_PROBE, (cx, cy, cz) => !!this.doorAt(cx, cy, cz)) === HOP_BORDER; // a rim between two pots: the level beyond it is no higher, the wall is what is hopped
    return level !== null && (level > b.y + 0.3 || lowWall()) && fitsAtPoint(this.g.world, b.x, b.y + HOP_RISE, b.z);
  }

  /**
   * Query (one search, runs to its end now: not paid from the frame's search bank; the caller asks for ONE goal at a time). Whether a body standing at `from` has a way to the standing place `spot`: the body's own route search (walk.js findRoute with
   * the doors, the window widened as findRouteFor widens it until the search no longer meets its edge or WIDE_MAX is reached), complete or not. A place with no standing cell is not reached.
   * @param {{x: number, y: number, z: number}} from - feet @param {{x: number, y: number, z: number}} spot - feet, a place a body can stand
   * @returns {{reached: boolean, expanded: number}} expanded = cells the searches looked at (the cost)
   * @example bodies.canWalkTo({x: 0.5, y: 40, z: 0.5}, {x: 4.5, y: 40, z: 0.5}) // {reached: true, expanded: 61}
   */
  canWalkTo(from, spot) {
    return this.probeWalk(from, spot, {left: Infinity}).next().value; // a meter that never runs out: the generator never yields
  }

  /**
   * Query (a generator: it reads the blocks; it mutates `meter`). canWalkTo in pieces, with ONE rule for both: the same widening windows and the same searches (walk.js routeSearch), but each `next()` takes at most `meter.left` cells off the searches' open lists
   * (`meter.left` is spent as they are taken) and yields when the meter is empty; the caller refills `meter.left` and calls `next()` again. The blocks must not change between two calls (a search that found a way is run again when `meter.changed`). `meter.search` is set to the search
   * under way (walk.js routeSearch; null between searches); the caller sets `meter.changed` when a block changed where `meter.search.reads(x, y, z)`: only a search that found a way is run again, an answer of "no way" stands as canWalkTo's did. Done (the generator returns) with canWalkTo's answer, whatever the pieces.
   * @param {{x: number, y: number, z: number}} from - feet @param {{x: number, y: number, z: number}} spot - feet @param {{left: number, search?: object, changed?: boolean}} meter
   * @returns {Generator<undefined, {reached: boolean, expanded: number}>}
   * @example const m = {left: 300}, g = bodies.probeWalk(from, spot, m); let r = g.next(); while (!r.done) { m.left = 300; r = g.next(); } r.value // {reached: true, expanded: 61}
   */
  *probeWalk(from, spot, meter, cap = WIDE_MAX) { // `cap`: the widest window tried (default: all of the ladder); with a smaller cap the answer may be `undecided` (the last search met its edge and found no way)
    let margin = MARGIN, expanded = 0;
    for (;;) {
      const search = routeSearch(this.g.world, from, [spot.x, spot.z], {doorAt: this.doorAt, margin, goalY: spot.y});
      meter.search = search; meter.changed = false;
      while (!search.done) {
        while (!(meter.left > 0)) yield;
        const before = search.expanded;
        search.advance(meter.left);
        meter.left -= search.expanded - before;
      }
      meter.search = null;
      expanded += search.expanded;
      if (search.complete && meter.changed) continue; // a block the way was found over changed while the search ran: the way is searched again (a changed block does not void a search that found none: that answer is as good as one given a moment before the change, as canWalkTo's was)
      if (search.complete || !search.clipped || margin >= cap) return !search.complete && search.clipped && margin < WIDE_MAX ? {reached: false, expanded, undecided: true} : {reached: search.complete, expanded}; // `undecided` only from a capped ladder
      margin = Math.min(WIDE_MAX, margin * 2);
    }
  }

  /**
   * Command (a generator: it reads the blocks; it mutates `meter`, `meter.flood`, `meter.floods`). probeWalk's answer for the same `from` and `spot` from ONE flood of the cells the body can reach (walk.js routeSearch with a window), shared by every spot looked at from `from`, instead of a ladder of searches for each spot.
   * Exact: canWalkTo(spot) is "a way exists inside the box of from and spot widened by WIDE_MAX". (1) The flood's window holds that box and the flood is finished without the spot's cell: no way, in any window inside it. (2) The flood reached the spot by a way that lies inside that box: a way. (3) Otherwise (the window does not hold the box, or the flood's way leaves it, or a block changed where the flood read: `meter.changed`) the answer is probeWalk's, for this spot only.
   * A finished flood is kept in `meter.floods` and answers for another body: when his cell is in a finished flood F, whatever F did not reach he cannot reach either (what he reaches, F's start reaches); a "reached" answer is never taken from another body's flood, reach is not symmetric (a drop of 3 is walked, a climb of 3 is not).
   * @param {{x: number, y: number, z: number}} from - feet @param {{x: number, y: number, z: number}} spot - feet
   * @param {{left: number, floods: object[], flood?: {search: object, stale: boolean}, changed?: boolean}} meter
   * @returns {Generator<undefined, {reached: boolean, expanded: number}>} expanded = cells taken off flood lists by this call (a spot answered from a finished flood costs 0)
   */
  *probeReach(from, spot, meter) {
    const cellX = Math.floor(from.x), cellZ = Math.floor(from.z), need = boxAround([[from.x, from.z], [spot.x, spot.z]], WIDE_MAX);
    const outside = f => !f.search.reached(Math.floor(spot.x), Math.floor(spot.z), spot.y); // the finished flood f did not reach the spot's cell
    for (const f of meter.floods) if (boxHolds(f.search.box, need) && f.search.reached(cellX, cellZ, from.y) && outside(f)) return {reached: false, expanded: 0};
    const quick = yield* this.probeWalk(from, spot, meter, QUICK_MARGIN); // a way round a wall that a small window holds is found by this search in a few cells; a flood to the far edge would take thousands
    if (!quick.undecided) return quick;
    if (!meter.flood || !boxHolds(meter.flood.search.box, need)) { // none yet, or the spot is beyond its window: a flood of a window that holds the spot, FLOOD_GROWTH times as far from the body (the spots asked about next stand about as far)
      const span = Math.max(Math.abs(spot.x - from.x), Math.abs(spot.z - from.z)) * FLOOD_GROWTH;
      const wide = boxAround([[from.x - span, from.z - span], [from.x + span, from.z + span]], WIDE_MAX);
      meter.flood = {search: routeSearch(this.g.world, from, [from.x, from.z], {doorAt: this.doorAt, window: wide}), stale: false}; // `stale`: a block changed where the flood read (tradeerrands.js sets it)
    }
    const {search} = meter.flood;
    let expanded = quick.expanded;
    for (;;) {
      const node = search.reached(Math.floor(spot.x), Math.floor(spot.z), spot.y);
      if (node) return !meter.flood.stale && pathInside(node, need) ? {reached: true, expanded} : yield* this.probeWalk(from, spot, meter);
      if (search.done) { if (!meter.flood.stale) this.keepFlood(meter.floods, meter.flood); return {reached: false, expanded}; }
      while (!(meter.left > 0)) yield;
      const before = search.expanded;
      search.advance(meter.left);
      meter.left -= search.expanded - before; expanded += search.expanded - before;
    }
  }

  /**
   * Command. Keeps a finished flood for the bodies that look after: it replaces the floods it holds (its window holds theirs and it reached their start, so it reached all they did). Mutates `floods`.
   * @param {object[]} floods @param {{search: object}} flood
   */
  keepFlood(floods, flood) {
    if (floods.includes(flood)) return;
    const s = flood.search;
    for (let i = floods.length - 1; i >= 0; i--) { const o = floods[i].search; if (boxHolds(s.box, o.box) && s.reached(o.start.x, o.start.z, o.start.y)) floods.splice(i, 1); }
    floods.push(flood);
  }

  /**
   * Query. Whether a refusal still stands: no block changed since it was made (the same version), or none inside the box its last search covered (`window`). Land that is not loaded and the refusals of a body at a wall
   * (no window) stand only on the first rule. @param {{version: number|null, window?: {x0: number, z0: number, x1: number, z1: number}|null}} blocked - `st.blocked` @returns {boolean}
   */
  stillShut(blocked) { return (this.routeCache.version === blocked.version || (!!blocked.window && !this.routeCache.changedIn(blocked.window, blocked.version))) && (blocked.sig === undefined || loadedSignature(this.g.world, blocked.window) === blocked.sig); } // a refusal for land that is not loaded (blocked.sig) also ends when a column in its window becomes ready

  /** Command. Looks for a route from the body to the intent on the blocks there now (a few searches a frame) and keeps it on the entry; a route that does not reach makes the body blocked. Returns whether a search ran (false: the frame's budget, the spacing or a retry wait did not allow one). */
  findRouteFor(e, st, b, w) {
    if (st.blocked?.near && st.goal && Math.hypot(st.goal[0] - w.x, st.goal[1] - w.z) <= nearReach(st)) return false; // a spot inside a block (a bed, a fence, a pile) that the body stands next to: it is searched once; a search of a spot that cannot be stood on takes the whole window (60000 to 70000 cells, 2.5 s of the town's budget) and the spot moves a little as the crowd shifts, so every shift and every door that opened started one more and the other bodies waited for their turn
    if (st.blocked && this.clock < st.retryAt) return false;
    if (st.blocked && this.stillShut(st.blocked)) { if (st.blocked.sig !== undefined) st.retryAt = this.clock + RETRY_AFTER; return false; } // an unloaded refusal looks at its window's columns again after RETRY_AFTER, not every frame (a margin 128 window is about 300 columns); the rest as before: // the same blocks give the same answer: a body that found no way waits for a block to change in the window it searched (a search of a goal inside a wall takes the whole window, up to 70000 cells)
    const goalColumn = {x: Math.floor(w.x), z: Math.floor(w.z)};
    if (this.g.world.getBlock(goalColumn.x, Math.floor(b.y), goalColumn.z) < 0) { this.blockUnloaded(e, st, b, w, goalColumn); return true; } // the spot lies on land that is not loaded: refused at once, no search can find ground there
    const reach = this.reachFor(w, st.floorY); // how far from the spot its nearest standing place may lie (a bunk bed's far end: 1.6 > NEAR_ENOUGH, and a search that cannot end "near" floods the whole window)
    const gap = Math.hypot(w.x - b.x, w.z - b.z), goal = w.goalY === undefined ? [w.x, w.z] : [w.x, w.z, w.goalY], ahead = gap > SEARCH_AHEAD ? [b.x + (w.x - b.x) * SEARCH_AHEAD / gap, b.z + (w.z - b.z) * SEARCH_AHEAD / gap] : null; // ahead: the stretch of a long trip searched first
    const known = this.knownRoute(b, ahead ?? goal) ?? (ahead ? this.knownRoute(b, goal) : null); // a trip walked before needs no search and no turn
    if (known) { this.dropSearch(st); st.route = known.points.length ? known : null; st.goal = goal; st.blocked = null; if (known.near) this.markNear(st, reach); this.leaveQueue(st); return true; }
    const margin = st.wideGoal && !goalMoved(st.wideGoal, w.x, w.z, w.goalY, gap) ? st.wideM : MARGIN; // a goal whose search was clipped goes on from the window it reached (a goal that drifts with the plan's spot is the same goal: keyed by its exact point, a body walled in searched from the small window again every frame and never ended in "no way")
    const key = [Math.floor(b.x), Math.floor(b.z), margin, ahead ? 1 : 0].join(); // the search under way is of this trip from this cell: a body that moved starts a new one; a goal that moved far enough does too (goalMoved), but not a goal that drifts a few blocks a second with the plan's spot: its search would restart every frame, never end, and a body walled in never ended in "no way" (frontier_goal_drift)
    if (st.search && (st.search.key !== key || goalMoved(st.search.goal, w.x, w.z, w.goalY, gap))) this.dropSearch(st);
    if (!st.search) { // a new search: it waits for its turn; one under way keeps its turn and is paid cell by cell from the bank
      if (this.clock < (st.searchAt ?? 0) || !this.hasTurn(st)) return false;
      st.searchAt = this.clock + SEARCH_SPACING; this.leaveQueue(st);
      st.search = {key, goal, stage: ahead ? "ahead" : "goal", run: null, cells: 0}; this.searching.add(st);
    } else if (this.searchBank <= 0) return false;
    this.refY = b.y;
    const S = st.search, opts = {doorAt: this.doorAt, speedAt: this.speedAt, maxSpeed: this.pathSpeed};
    let route = null, searched = null; // searched: the box of the last search of the goal: a way found none stays shut until a block changes inside it (stillShut)
    while (!route) { // the stretch ahead first (the next search starts where it ends), then the goal when the stretch did not reach it
      S.run ??= S.stage === "ahead" ? routeSearch(this.g.world, b, ahead, opts) : routeSearch(this.g.world, b, goal, {...opts, margin, goalY: w.goalY, nearGoal: reach});
      const before = S.run.expanded;
      S.run.advance(Math.max(1, Math.floor(this.searchBank))); // never more cells than the bank holds (at least one): no search takes a frame, however wide its window
      this.searchBank -= S.run.expanded - before; S.cells += S.run.expanded - before; // work, not time, and paid out in game seconds: the same on every machine, load and frame length
      if (!S.run.done) return false; // under way: the body waits for the next frame's cells
      const found = S.run.route(); S.run = null;
      if (S.stage === "ahead") { this.routeCache.put(b, ahead, found); if (found.complete) route = found; else S.stage = "goal"; if (!route && this.searchBank <= 0) return false; }
      else { route = found; searched = searchBox(b, goal, margin); }
    }
    const spent = S.cells;
    this.dropSearch(st);
    let widening = false;
    if (searched) {
      this.routeCache.put(b, goal, route);
      const next = Math.min(WIDE_MAX, margin * 2);
      if (!route.complete && route.clipped && next > margin) { st.wideGoal = goal; st.wideM = next; widening = true; } // a way round a long wall: the next frame searches a window twice as wide
    }
    this.meanCells = this.meanCells === null ? spent : this.meanCells + (spent - this.meanCells) * MEAN_CELLS_WEIGHT; // what a search costs, to size the turns
    if (widening) { st.route = null; st.retryAt = 0; st.searchAt = this.clock; if (this.searchBank > 0) this.findRouteFor(e, st, b, w); return true; } // the wider window is searched now when there are cells to spend (a frame a time made a 1 s frame wait 5 s)
    st.route = route.points.length ? route : null; st.goal = goal;
    if (route.near) { this.markNear(st, reach); st.searchAt = this.clock; return true; } // the spot has nowhere to stand: the route goes to the nearest place that does, and that is where the body has arrived (the same state a search of the whole window used to end in)
    if (route.complete) { st.blocked = null; st.searchAt = this.clock; return true; } // a route found is no retry: the next stretch of the trip is searched at once (the spacing is for a body that found none)
    if (route.unloaded) { this.blockUnloaded(e, st, b, w, route.unloaded, searched); return true; } // the search failed and met land that is not loaded: that is the reason, said now, not "no way through the blocks" a minute later
    const end = route.points.at(-1) ?? [b.x, b.y, b.z], short = Math.hypot(end[0] - w.x, end[2] - w.z);
    const buried = !fitsAtPoint(this.g.world, b.x, b.y, b.z, (cx, cy, cz) => !!this.doorAt(cx, cy, cz)) ? this.solidNameAt(b.x, b.y, b.z) ?? "a block" : null; // the START is in a block: the card says so (the route's end is then the body itself, and the goal's column read at the body's level would blame the goal)
    const near = !buried && short <= reach + FLOAT_SLACK, goalY = w.goalY ?? end[1], standable = w.goalY === undefined && this.spotStands(w, st.floorY), inside = buried || standable ? null : this.solidNameAt(w.x, goalY, w.z), nowhere = !near && !!inside; // nowhere: the spot lies in a solid block and the search reached no place within NEAR_ENOUGH of it (the route ends at the nearest place it reached: a stall in a house wall): no further search can help. A spot with a place to stand at the plan's floor is no such spot: the way to it is shut from where the body is (a pit gallery, a hole), and a changed block or a climb out may open it (acts26: the yard cell of a pit, floor 41, read as "inside stone" at the level 36 of the gallery the miner stood in)
    const words = buried ? buriedWords(buried, [b.x, b.y, b.z]) : near ? "the spot is inside a block (a fence, a pile): it stands at the nearest place" : nowhere ? spotWords(inside, short) : noWayWords([b.x, b.y, b.z], end, short), why = whyShort(nowhere || buried ? null : route.noRoom, near || nowhere || !!buried, words); // a spot in a solid block keeps its own words: no standing place is near it whatever the room overhead
    st.blocked = {since: this.clock, version: this.routeCache.version, window: searched, near, kind: near ? "near" : "stuck", reason: why.reason, code: why.code, at: why.at, final: nowhere}; st.retryAt = this.clock + RETRY_AFTER; // a plan spot inside a fence or a pile: the nearest standing place is the spot, near enough
    if (!st.blocked.near) this.reportBlocked(e, w, b, end, st.blocked.reason);
    return true;
  }

  /**
   * Command. Refuses a walk because the land it needs is not loaded: the body is blocked with the words of unloadedWords, never `final` (land may load: the day does not count the wait toward BLOCK_WAIT, day/run.js sense.landWait). It keeps the window the search read (default: the column) and the loadedSignature of it: the search runs again only when a column in the window becomes ready or a block changes in it (stillShut), looked at every RETRY_AFTER.
   * Mutates `st.blocked`, `st.retryAt`, `st.route`, `st.goal`; reports the block (reportBlocked). @param {object} e @param {object} st - `e.bd` @param {object} b - body @param {object} w - intent @param {{x: number, z: number}} column
   */
  blockUnloaded(e, st, b, w, column, window = {x0: column.x, z0: column.z, x1: column.x, z1: column.z}) {
    const world = this.g.world, reason = unloadedWords(column, landIsComing(column, world.center, world.viewDistance));
    st.route = null; st.goal = [w.x, w.z];
    st.blocked = {since: this.clock, version: this.routeCache.version, window, sig: loadedSignature(world, window), near: false, kind: "stuck", reason, code: BLOCK.UNLOADED, at: null, final: false}; st.retryAt = this.clock + RETRY_AFTER; // not final: land that is not loaded may load (a page start-up loads the columns round the viewer over its first minutes); the search runs again every RETRY_AFTER
    this.reportBlocked(e, w, b, [b.x, b.y, b.z], reason, `${e.person.id}:${w.doing}:unloaded`); // blockUnloaded runs again every RETRY_AFTER while he waits: the key keeps it to one line for the leg
  }

  /**
   * Query. Whether the cell of the spot has a place to stand within a hop and a drop of the plan's floor (walk.js standLevels, doors opened): the spot is open ground, whatever the body can reach.
   * @param {{x: number, z: number}} w - intent @param {number|undefined} floorY - the plan's floor under the spot (undefined: not known, no place is claimed)
   * @returns {boolean}
   */
  spotStands(w, floorY) {
    if (floorY === undefined) return false;
    return standLevels(this.g.world, Math.floor(w.x), Math.floor(w.z), floorY - DROP_MAX, floorY + HOP_RISE + HOP_MARGIN, (cx, cy, cz) => !!this.doorAt(cx, cy, cz)).length > 0;
  }

  /** Query. The name of the first solid block in the feet cell or the head cell above of a point (x, y, z), null when both are open. @param {number} x @param {number} y @param {number} z @returns {string|null} */
  solidNameAt(x, y, z) {
    for (const dy of [0, 1]) { const block = blocks[this.g.world.getBlock(Math.floor(x), Math.floor(y) + dy, Math.floor(z))]; if (block?.solid) return block.name; }
    return null;
  }

  /** Command. Ends the route search a body has under way (a new one starts from the beginning). Mutates `st.search`, `this.searching`. @param {object} st - `e.bd` @example bodies.dropSearch(st) // st.search === null */
  dropSearch(st) { st.search = null; this.searching.delete(st); }

  /**
   * Query (reads blocks). How far from a spot its nearest standing place may be and still count as the spot's approach: NEAR_ENOUGH, or for a rest pose (a bed, a seat) the distance to the approach cell (approach.js) when that is farther (a bunk bed's far end, 1.6). NEAR_ENOUGH itself is not widened.
   * @param {object} w - intent @param {number|undefined} floorY - the plan's floor under the spot @returns {number} blocks
   * @example bodies.reachFor({x: 870.1, z: 319.5}, 41) // 1.6000000000000227 beside a bunk bed whose free floor ends at x868.5; NEAR_ENOUGH (1.5) in an open field
   */
  reachFor(w, floorY) {
    if (w.goalY !== undefined || floorY === undefined || !((w.lift ?? 0) > 0 && !w.moving)) return NEAR_ENOUGH; // only a rest pose (a bed or a seat to lie or sit on, the test of step's restTop) has an approach cell beside it: a work spot deep inside a wall or a rock is no bed, and stays a spot nobody can stand near (spotWords)
    const approach = approachOf(this.g.world, w.x, w.z, floorY, (cx, cy, cz) => !!this.doorAt(cx, cy, cz));
    return approach ? Math.max(NEAR_ENOUGH, approach.dist) : NEAR_ENOUGH;
  }

  /** Command. Marks a body whose spot has nowhere to stand (a bed, a seat, a fence post, a pile): it walks to the nearest place that does and has arrived there (`blocked.near`, with the `reach` that place was found within). Mutates `st.blocked`, `st.retryAt`. @param {object} st - `e.bd` @param {number} [reach] - blocks (reachFor) */
  markNear(st, reach = NEAR_ENOUGH) {
    st.blocked = {since: this.clock, version: this.routeCache.version, near: true, reach, kind: "near", reason: "the spot is inside a block (a fence, a pile): it stands at the nearest place", code: BLOCK.INSIDE_BLOCK}; st.retryAt = this.clock + RETRY_AFTER;
  }

  /**
   * Query (counts a hit or a miss in the cache). The route kept for the trip from the body to a goal point, when its first step is still open from where the body stands; null otherwise. The copy is the body's to walk.
   * @param {object} b - body @param {number[]} goal - [x, z] @returns {object|null}
   */
  knownRoute(b, goal) {
    const route = this.routeCache.get(b, goal);
    if (!route) return null;
    if (!route.points.length) return route; // a route with no steps: the body stands at the nearest place of a spot that cannot be stood on (`near`), nothing to slide along
    const first = route.points[0], skip = (x, y, z) => !!this.doorAt(x, y, z);
    return slideFits(this.g.world, [b.x, b.z], [first[0], first[2]], Math.max(b.y, first[1]), skip) ? route : null; // the body stands a little off the cell centre the route was found from: its first step must be open
  }

  /**
   * Command. Whether a body that needs a route search has its turn now: the bodies that need one wait in the order they first asked (oldest first), and as many are let through as the bank pays for at the usual cost of a search (at least one).
   * A body that waits says so in its words (`st.waiting`, with how many are ahead). Mutates `this.queue`, `st.queued`, `st.waiting`.
   * @param {object} st - `e.bd` @returns {boolean}
   */
  hasTurn(st) {
    if (!st.queued || st.queued.seen < this.frameNo - 1) { st.queued = {since: this.clock, seen: this.frameNo}; this.queue.push(st); }
    st.queued.seen = this.frameNo;
    const ahead = this.queue.indexOf(st), slots = this.meanCells ? Math.max(1, Math.floor(this.searchBank / this.meanCells)) : this.queue.length;
    if (this.searchBank > 0 && ahead < slots) return true;
    st.waiting = {since: st.waiting?.since ?? st.queued.since, reason: "waiting its turn for a route to be found", ahead};
    return false;
  }

  /** Command. A body that has its route (or no longer needs one) leaves the queue and stops saying it waits for one. Mutates `this.queue`, `st.queued`, `st.waiting`. @param {object} st - `e.bd` */
  leaveQueue(st) {
    if (st.queued) { const i = this.queue.indexOf(st); if (i >= 0) this.queue.splice(i, 1); st.queued = null; }
    if (st.waiting?.ahead !== undefined) st.waiting = null;
  }

  /** Command. Counts a body that wants to move but does not (against a wall the route did not know of): it looks for a route again. @param {object} e @param {object} st @param {object} b @param {object} w @param {number} gap @param {number} dt */
  watchProgress(e, st, b, w, gap, dt) {
    if (st.blocked?.code === BLOCK.NO_PROGRESS && Math.hypot(b.x - st.blocked.from[0], b.z - st.blocked.from[1]) > FREED_DISTANCE) { st.blocked = null; st.noProgress = 0; st.ref = null; } // no search clears this flag (the blocks did not change), so a body that a door or a villager let go on walked its whole trip as "stuck" (the page: 10 of 14 "stuck" bodies were walking or asleep)
    if (gap < GOAL_NEAR || st.blocked) { st.ref = null; return; }
    if (!st.ref) { st.ref = [b.x, b.z]; st.refT = this.clock; return; }
    if (Math.hypot(b.x - st.ref[0], b.z - st.ref[1]) > STUCK_PROGRESS) { st.ref = [b.x, b.z]; st.refT = this.clock; st.waiting = null; st.noProgress = 0; return; }
    if (this.clock - st.refT < STUCK_AFTER) return;
    const why = this.waitingCause(e, b, w);
    if (why) { st.waiting = {since: st.waiting?.reason === why ? st.waiting.since : this.clock, reason: why}; st.refT = this.clock; return; } // it waits for something that ends by itself: no route search, no town-log line
    st.waiting = null; st.ref = null; st.route = null; st.retryAt = 0; st.searchAt = 0; // stuck: the route (or the straight walk) is wrong now, find one from here
    if (!this.findRouteFor(e, st, b, w)) return; // a search the frame's budget did not allow is no reset: it is tried again after the next wait (counting it made 43 of 63 bodies "stuck" in Coldfield with no search run)
    st.noProgress = (st.noProgress ?? 0) + 1; // an incomplete route blocks and reports in findRouteFor
    if (st.noProgress >= STUCK_RESETS && !st.blocked && gap > NEAR_ENOUGH) { // the route was found again and again and the body still does not get on: a wall the search does not know, or a body that cannot hop // not reported to the town log: the cause of this state is not explained yet
      st.blocked = {since: this.clock, version: this.routeCache.version, near: false, kind: "stuck", reason: "no progress along a route", code: BLOCK.NO_PROGRESS, from: [b.x, b.z]};
      this.reportBlocked(e, w, b, [b.x, b.y, b.z], "the body does not get on along a route that was found again " + STUCK_RESETS + " times"); // said in the town log (it was silent)
    }
  }

  /**
   * Query. A cause that ends by itself for a body that does not get on: "body in the way" (another body that is not lying in bed within a body's width of its next step, the player's included) or "door" (a closed door in the next step: the body opens it
   * as it comes close); null when there is none (then the body is stuck). The step is BODY.w ahead toward the next route point, or toward the spot.
   * @param {object} e @param {object} b - the body @param {{x: number, z: number}} w - intent @returns {string|null}
   */
  waitingCause(e, b, w) {
    const wp = e.bd?.route?.points[0] ?? [w.x, b.y, w.z], len = Math.hypot(wp[0] - b.x, wp[2] - b.z) || 1, ux = (wp[0] - b.x) / len, uz = (wp[2] - b.z) / len, ax = b.x + ux * BODY.w, az = b.z + uz * BODY.w;
    const others = [this.g.player.body, ...this.g.mobs.list.map(m => m.body)].filter(o => o !== b && !o.resting); // a body lying in its bed (b.resting) does not get up for hours: waiting for it is no wait that "ends by itself" (two bodies at one bunk: one stood beside it for 220 s)
    if (others.some(o => Math.abs(o.y - b.y) < BODY.h && Math.hypot(o.x - ax, o.z - az) < BODY.w)) return "body in the way";
    const door = [b.y, b.y + 1].map(y => this.doorAt(Math.floor(ax), Math.floor(y), Math.floor(az))).find(c => c && !c.open);
    return door ? "door" : null;
  }

  /**
   * Command. Tells the town, once for each villager, that their body cannot get where the day sends them: a line in the sim's event list (the town log) with the villager, what the day wanted, and the sim
   * result that has to wait on the body (the sim recorded the day as if it happened). Mutates `rt.events` and `e.bd.told`.
   * @param {object} e @param {{doing: string, x: number, z: number}} w @param {object} b - the body @param {number[]} end - [x, y, z] the nearest place the route reaches
   */
  reportBlocked(e, w, b, end, why = "no way through the blocks", key = e.person.id) {
    if (this.told.has(key)) return;
    this.told.add(key); // once for each villager (their creature may be made again; this is kept); a wait for land that is not loaded has its own key: one line for each villager and leg (blockUnloaded)
    const snap = this.rt.state?.snap, round = v => Math.round(v * 10) / 10;
    this.rt.events.push({kind: "stuck", day: snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} cannot get to where the day sends them (${w.doing}): ${why}, so they wait where they are`, body: true, at: {body: [b.x, b.y, b.z].map(round), goal: [w.x, w.z].map(round), reach: end.map(round)}});
  }
}
