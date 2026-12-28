/**
 * The Wind Temple's rooms (agents/plans/dungeons.md sections 3 and 4): updraft vents that lift you to where you cannot jump, their mix with
 * crumbling floors, and the updraft hall, the kind's set piece: a chain of vents, a crumbling ledge and a ledge under a swinging blade that
 * carries you over a high wall. Rooms are straight like every challenge room: entered by the back wall, left by the front wall.
 */
import {bid} from "../draw.js";
import {ROOM_H, TALL_H, PIT_DEPTH} from "../constants.js";
import {scatterBones} from "./common.js";
import {laneOf} from "./traps.js";

/** Vent teach: the wall the vent lifts you over (rows high). */
const TEACH_WALL = 4;
/** Vent test: the islands between the gaps (rows, inclusive). */
const ISLANDS = [[8, 9], [14, 15]];
/** Vent test: rows of water on the pit floor. Two, because a falling body counts as in water only once its feet are in it before it lands
 * (physics.js surroundings), and a fast fall can pass a single row in one step. */
const POOL_WATER = 2;
/** Crumble-and-vent mix: the pit's depth under the bridge. */
const MIX_PIT = 3;
/**
 * The updraft hall (rows along b, heights in rows over the floor): the high wall, the vent fields (rows, inclusive: each runs up to the ledge it
 * lifts you to), the crumbling ledge and the blade ledge, whose last row is the third vent's.
 */
const UPDRAFT = {wallBack: 5, wallH: 8, ventA: [4, 6], crumble: [7, 9], crumbleTop: 4, ventB: [10, 13], ledge: [14, 17], ledgeTop: 5};

/** Command. A field of vents three wide across the lane over rows b0..b1, at height dy (the grilles replace that floor). */
const vents = (P, lane, b0, b1 = b0, dy = 0) => P.fill(lane - 1, dy, b0, lane + 1, dy, b1, bid("dg_vent"));

/** Command. A ladder up the wall in front of row b (on the side of row b - 1), from dy0 to dy1, at across position a. */
const ladderUp = (P, a, b, dy0, dy1) => P.fill(a, dy0, b, a, dy1, b, bid(`ladder_${"nesw"[P.world(2)]}`));

/* ---------------- vents ---------------- */

/** Command. Teach vents: a wall too high to jump across the room, vents at its foot; behind it a ladder down. */
function ventTeach(P) {
  const lane = laneOf(P), wb = P.L - 4;
  P.fill(0, 1, wb, P.A - 1, TEACH_WALL, wb, P.id("brick"));
  for (let a = 0; a < P.A; a += 3) P.set(a, TEACH_WALL, wb, P.id("trim"));
  vents(P, lane, wb - 1);
  ladderUp(P, lane, wb + 1, 1, TEACH_WALL); // on the wall's far face, to climb down
  P.set(0, 1, wb - 2, bid("dg_skull"));
}

/**
 * Command. Test vents: a tall hall over a deep pit with two islands; each gap is too wide to jump, and vents at its bottom lift you over it.
 * A fall between the vents lands in a pool (water breaks any fall, player.js) and costs a swim to the ladders at each gap's near side.
 */
function ventTest(P) {
  const lane = laneOf(P), b0 = 3, b1 = P.L - 4, depth = PIT_DEPTH;
  P.fill(0, -depth, b0, P.A - 1, 0, b1, 0);
  P.fill(0, -depth - 1, b0, P.A - 1, -depth - 1, b1, P.id("floor"));
  for (const [i0, i1] of ISLANDS) { P.fill(0, -depth, i0, P.A - 1, 0, i1, P.id("pillar")); P.fill(0, 0, i0, P.A - 1, 0, i1, P.id("floor")); }
  const gaps = [[b0, ISLANDS[0][0] - 1], [ISLANDS[0][1] + 1, ISLANDS[1][0] - 1], [ISLANDS[1][1] + 1, b1]];
  for (const [g0, g1] of gaps) {
    const top = -depth + POOL_WATER - 1;
    P.fill(1, -depth, g0, P.A - 2, top, g1, bid("water_8")); // the ladders' cells stay dry
    vents(P, lane, g0 + 1, g1, -depth - 1); // the first row is the ladders'; the field runs up to the next island
    P.fill(lane - 1, -depth, g0 + 1, lane + 1, top, g1, 0); // no water over the grilles: a swimming body would not ride the air
    for (const a of [0, P.A - 1]) ladderUp(P, a, g0, -depth, 0);
  }
  scatterBones(P, 2);
}

/* ---------------- mixes ---------------- */

/** Command. Crumbling floor and vents: a cracked bridge over a pit full of vents; when the bridge falls under you, the air lifts you back up. */
function crumbleVent(P) {
  const lane = laneOf(P), b0 = 3, b1 = P.L - 4;
  P.fill(0, -MIX_PIT, b0, P.A - 1, 0, b1, 0);
  P.fill(0, -MIX_PIT - 1, b0, P.A - 1, -MIX_PIT - 1, b1, P.id("floor"));
  for (let b = b0; b <= b1; b++) P.fill(lane - 1, 0, b, lane + 1, 0, b, P.id("crumble"));
  for (let b = b0 + 1; b <= b1; b += 3) vents(P, lane, b, b, -MIX_PIT - 1);
  for (const a of [0, P.A - 1]) ladderUp(P, a, b0, -MIX_PIT, 0);
}

/* ---------------- the updraft hall ---------------- */

/**
 * Command. The updraft hall (Wind Temple set piece): a wall UPDRAFT.wallH high stands before the front door. A vent lifts you onto a crumbling
 * ledge; keep going to the next vent, which lifts you onto a ledge where a blade swings and a third vent waits in the ledge's middle; it lifts
 * you over the wall. A ladder behind the wall leads down to the door. A miss drops you to the floor to try again.
 */
function updraft(P) {
  const lane = laneOf(P), {A, L, h} = P, U = UPDRAFT, wb = L - U.wallBack;
  P.fill(0, 1, wb, A - 1, U.wallH, wb, P.id("brick"));
  for (let a = 0; a < A; a += 4) P.set(a, U.wallH, wb, P.id("trim"));
  ladderUp(P, lane, wb + 1, 1, U.wallH); // on the wall's far face, to climb down
  vents(P, lane, ...U.ventA);
  P.fill(lane - 1, 1, U.crumble[0], lane + 1, U.crumbleTop - 1, U.crumble[1], P.id("pillar"));
  P.fill(lane - 1, U.crumbleTop, U.crumble[0], lane + 1, U.crumbleTop, U.crumble[1], P.id("crumble"));
  vents(P, lane, ...U.ventB);
  const last = U.ledge[1];
  P.fill(lane - 1, 1, U.ledge[0], lane + 1, U.ledgeTop, U.ledge[1], P.id("pillar"));
  P.fill(lane - 1, U.ledgeTop, U.ledge[0], lane + 1, U.ledgeTop, U.ledge[1], P.id("floor"));
  vents(P, lane, last, last, U.ledgeTop); // the third vent: the ledge's last row, next to the wall
  P.set(lane, h + 1, last - 1, P.blade(1)); // swings across the ledge, just before the third vent
  for (const a of [2, A - 3]) { P.set(a, 3, -1, P.id("lamp")); P.set(a, h - 1, wb, P.id("lamp")); }
  P.set(1, 1, wb - 1, bid("dg_skull"));
  scatterBones(P, 3);
}

/** The Wind Temple's templates: its trap's teach and test rooms, its mix and its set piece. */
export const WIND_ROOMS = [
  {id: "vent_teach", role: "teach", trap: "vent", len: 1, wide: 1, h: ROOM_H, draw: ventTeach},
  {id: "vent_test", role: "test", trap: "vent", len: 2, wide: 1, h: TALL_H, draw: ventTest},
  {id: "mix_crumble_vent", role: "mix", needs: ["crumble", "vent"], len: 2, wide: 1, h: ROOM_H, draw: crumbleVent},
  {id: "updraft", role: "setpiece", trap: "updraft", len: 2, wide: 2, h: TALL_H, draw: updraft},
];
