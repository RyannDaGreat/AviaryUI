/**
 * The Anvil Vault's rooms (agents/plans/dungeons.md sections 3 and 4): grinding walls whose rams sweep across the way in a steady rhythm,
 * their mixes with darts and spike floors, and the lever hall, the kind's set piece: four levers along one wall, lamps on the other wall
 * showing which to pull, rams sweeping between, and a gate that opens when the levers match (runtime.js reads the levers).
 * Rooms are straight like every challenge room: entered by the back wall, left by the front wall.
 */
import {bid} from "../draw.js";
import {ROOM_H} from "../constants.js";
import {hashInts} from "../geometry.js";
import {scatterBones} from "./common.js";
import {laneOf, dartsAcross, safePath} from "./traps.js";

/** A grinder sits in the wall at this row over the floor; its ram covers that row and the next (a player's feet and chest). */
const GRIND_ROW = 1;
/** The lever hall: rows of its four levers (in the left wall) and of its rams (in the right wall), the levers' height, the gate's height. */
export const LEVERS = {rows: [4, 8, 12, 16], rams: [6, 10, 14], dy: 2, gateH: 4};
/** Salt of the lever pattern's hash. */
const PATTERN_SALT = 4111;

/**
 * Pure function. Which of the lever hall's four levers must be pulled, from the room's seed: at least one, never all left alone.
 *
 * @param {number} seed - the room's seed (layout.js)
 * @returns {boolean[]} four, back to front
 * @example leverPattern(12345).length // 4
 * @example leverPattern(12345).some(Boolean) // true
 */
export function leverPattern(seed) {
  const mask = 1 + (hashInts(seed, PATTERN_SALT) % 15); // 1..15: the 4-bit patterns but "none"
  return LEVERS.rows.map((_, i) => ((mask >> i) & 1) === 1);
}

/** Command. A grinder in the left (side -1) or right (side 1) wall at row b, its ram sweeping across the room, and its groove in the floor. */
function grinder(P, b, side) {
  P.set(side < 0 ? -1 : P.A, GRIND_ROW, b, bid(`dg_grinder_${"nesw"[P.world(side < 0 ? 1 : 3)]}`));
  P.fill(0, 0, b, P.A - 1, 0, b, P.id("trim"));
}

/* ---------------- grinding walls ---------------- */

/** Command. Teach grinders: one ram across the middle of the room; the bones of someone who stood in its way lie beside the groove. */
function grinderTeach(P) {
  const mid = Math.floor(P.L / 2);
  grinder(P, mid, -1);
  P.set(0, 1, mid + 1, bid("dg_bones"));
  P.set(1, 1, mid - 2, bid("dg_skull"));
}

/** Command. Test grinders: four rams from alternating walls along the hall, each out of step with the last. */
function grinderTest(P) {
  for (let b = 5, side = -1; b < P.L - 3; b += 4, side = -side) grinder(P, b, side);
  scatterBones(P, 2);
}

/* ---------------- mixes ---------------- */

/** Command. Grinders and darts: a ram at each end, and between them a field of trap plates with a winding path of plain tiles, darts across. */
function grinderDarts(P) {
  const lane = laneOf(P), b0 = 8, b1 = P.L - 9, path = safePath(P, b0, b1, lane);
  grinder(P, 5, -1); grinder(P, P.L - 6, 1);
  for (let b = b0; b <= b1; b++) {
    for (let a = 0; a < P.A; a++) if (a !== path[b] && a !== path[b] + 1) P.set(a, 0, b, P.id("plate"));
    dartsAcross(P, b, [b % 2 ? -1 : P.A]);
  }
}

/** Command. Spikes and grinders: a spike floor down the hall, crossed by two rams; a plain row before each ram is the place to wait. */
function spikesGrinder(P) {
  const b0 = 3, b1 = P.L - 4, rams = [8, 15];
  P.fill(0, 0, b0, P.A - 1, 0, b1, P.id("spikes"));
  for (const [i, b] of rams.entries()) { P.fill(0, 0, b - 1, P.A - 1, 0, b - 1, P.id("floor")); grinder(P, b, i ? 1 : -1); }
  scatterBones(P, 2);
}

/* ---------------- the lever hall ---------------- */

/**
 * Command. The lever hall (Anvil Vault set piece): four levers in the left wall under carved panels; across the hall, at the same rows, the
 * right wall shows a lamp over each lever to pull and plain carving over each to leave. Rams sweep across between the levers, stopping a block
 * short of the lever wall, so a body by a lever is safe. Before the front door stands a gate of sliding stones that sinks when the levers match.
 */
function leverHall(P) {
  const {A, L} = P, want = leverPattern(P.room.seed), gate = P.door("front")?.at ?? Math.floor(A / 2);
  LEVERS.rows.forEach((b, i) => {
    P.set(-1, LEVERS.dy, b, P.id("lever"));
    P.set(-1, LEVERS.dy + 1, b, P.id("carved"));
    P.set(A, LEVERS.dy, b, want[i] ? P.id("lamp") : P.id("carved"));
    P.set(A, LEVERS.dy + 1, b, P.id("trim"));
  });
  for (const b of LEVERS.rams) grinder(P, b, 1);
  P.fill(gate - 1, 1, L - 1, gate + 1, LEVERS.gateH, L - 1, P.id("slide"));
  for (const a of [2, A - 3]) P.set(a, 3, -1, P.id("lamp"));
  P.set(1, 1, L - 2, bid("dg_skull"));
  scatterBones(P, 2);
}

/** The Anvil Vault's templates: its trap's teach and test rooms, its mixes and its set piece. */
export const ANVIL_ROOMS = [
  {id: "grinder_teach", role: "teach", trap: "grinder", len: 1, wide: 1, h: ROOM_H, draw: grinderTeach},
  {id: "grinder_test", role: "test", trap: "grinder", len: 2, wide: 1, h: ROOM_H, draw: grinderTest},
  {id: "mix_grinder_darts", role: "mix", needs: ["grinder", "darts"], len: 2, wide: 1, h: ROOM_H, draw: grinderDarts},
  {id: "mix_spikes_grinder", role: "mix", needs: ["spikes", "grinder"], len: 2, wide: 1, h: ROOM_H, draw: spikesGrinder},
  {id: "levers", role: "setpiece", trap: "levers", len: 2, wide: 1, h: ROOM_H, draw: leverHall},
];
