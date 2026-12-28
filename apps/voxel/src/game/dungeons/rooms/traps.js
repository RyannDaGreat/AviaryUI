/**
 * Challenge rooms (agents/plans/dungeons.md section 4): for each trap a "teach" room (one trap, an obvious tell, a mild price, a skull that
 * looks at the danger) and a "test" room (the same trap, more of it, still fair), and "mix" rooms that combine the traps a level has taught.
 * Rooms are straight: entered by the back wall, left by the front wall; the lane is the doorway's column (P.door("back").at).
 *
 * The trap blocks work by themselves (traps/ reads the blocks): a dart wall fires along its facing when something stands on a trap plate in its
 * line (one or two rows under it); a boulder gate rolls a boulder along its facing when a plate in its line is pressed; a spike plate rises under
 * whoever stands on it; crumbling floor falls under whoever stands on it; a blade pivot swings a blade across under it.
 */
import {bid} from "../draw.js";
import {ROOM_H, TALL_H, PIT_DEPTH} from "../constants.js";
import {scatterBones} from "./common.js";

/** The darts fire from this height over the floor (chest height). */
const DART_ROW = 2;
/** Depth of the shallow pit under a teaching crumble floor (one row: you can jump out) and of a mixed room's pit (ladders lead out). */
const SHALLOW = 1, MID_PIT = 3;

/** Query. The lane: the back doorway's across position (the room's middle when it has none). */
export const laneOf = P => P.door("back")?.at ?? Math.floor(P.A / 2);

/**
 * Command. A pit under the floor over rows b0..b1 (the whole width), `depth` rows of air, a floor under it, old spikes on that floor when
 * asked (except where a ladder lands), and ladders up the back wall of the pit at both sides.
 */
export function pit(P, b0, b1, depth, spikes) {
  P.fill(0, -depth, b0, P.A - 1, 0, b1, 0);
  P.fill(0, -depth - 1, b0, P.A - 1, -depth - 1, b1, P.id("floor"));
  if (spikes) for (let b = b0; b <= b1; b++) for (let a = 0; a < P.A; a++) if ((a > 0 && a < P.A - 1) || b > b0) P.set(a, -depth, b, bid("dg_spikes_old"));
  for (const a of [0, P.A - 1]) P.fill(a, -depth, b0, a, 0, b0, bid(`ladder_${"nesw"[P.world(2)]}`));
}

/** Command. A row of dart walls in both side walls at row b, facing into the room. */
export function dartsAcross(P, b, sides = [-1, P.A]) {
  for (const a of sides) P.set(a, DART_ROW, b, P.faced("dart", a < 0 ? 1 : 3));
}

/* ---------------- darts ---------------- */

/** Command. Teach darts: a square of plates in the lane, dart walls beside it on one side, the bones of someone who stepped on it. */
function dartsTeach(P) {
  const lane = laneOf(P), mid = Math.floor(P.L / 2);
  for (let b = mid - 1; b <= mid + 1; b++) { for (let a = lane - 1; a <= lane + 1; a++) P.set(a, 0, b, P.id("plate")); dartsAcross(P, b, [-1]); }
  P.set(P.A - 1, 1, mid, bid("dg_bones"));
  P.set(P.A - 1, 1, mid + 1, bid("dg_skull"));
}

/** Pure-ish helper (advances P.rnd). A winding safe path: its across position at each row b0..b1, two cells wide, moving at most one a row. */
export function safePath(P, b0, b1, start) {
  const path = {};
  let a = Math.max(1, Math.min(P.A - 3, start));
  for (let b = b0; b <= b1; b++) { path[b] = a; a = Math.max(1, Math.min(P.A - 3, a + Math.floor(P.rnd() * 3) - 1)); }
  return path;
}

/** Command. Test darts: rows of plates across the hall with a winding two-wide path of plain tiles; every plate row has darts on alternating sides. */
function dartsTest(P) {
  const lane = laneOf(P), b0 = 3, b1 = P.L - 4, rest = Math.floor(P.L / 2), path = safePath(P, b0, b1, lane);
  for (let b = b0; b <= b1; b++) {
    if (b === rest) continue;
    for (let a = 0; a < P.A; a++) if (a !== path[b] && a !== path[b] + 1) P.set(a, 0, b, P.id("plate"));
    dartsAcross(P, b, [b % 2 ? -1 : P.A]);
  }
  scatterBones(P, 3);
}

/* ---------------- crumbling floor ---------------- */

/** Command. Teach crumbling floor: a band of cracked tiles over a one-row pit; falling costs nothing but a jump out. */
function crumbleTeach(P) {
  const mid = Math.floor(P.L / 2), b0 = mid - 2, b1 = mid + 2;
  P.fill(0, -SHALLOW - 1, b0, P.A - 1, -SHALLOW - 1, b1, P.id("floor"));
  P.fill(0, -SHALLOW, b0, P.A - 1, -SHALLOW, b1, 0);
  P.fill(0, 0, b0, P.A - 1, 0, b1, P.id("crumble"));
  P.set(0, -SHALLOW, mid, bid("dg_bones"));
  P.set(P.A - 1, 1, b0 - 1, bid("dg_skull"));
}

/** Command. Test crumbling floor: a spike pit the length of the hall, a cracked bridge over it with two firm stones to rest on. */
function crumbleTest(P) {
  const lane = laneOf(P), b0 = 3, b1 = P.L - 4;
  pit(P, b0, b1, PIT_DEPTH - 1, true);
  for (let b = b0; b <= b1; b++) for (let a = lane - 1; a <= lane + 1; a++) P.set(a, 0, b, P.id("crumble"));
  for (const b of [b0 + 6, b1 - 6]) { P.fill(lane - 1, -PIT_DEPTH + 1, b, lane + 1, 0, b, P.id("pillar")); P.fill(lane - 1, 0, b, lane + 1, 0, b, P.id("floor")); }
}

/* ---------------- spikes ---------------- */

/** Command. Teach spikes: two rows of spike plates across the room; walking over them is safe, stopping is not. */
function spikesTeach(P) {
  const mid = Math.floor(P.L / 2);
  P.fill(0, 0, mid, P.A - 1, 0, mid + 1, P.id("spikes"));
  P.set(1, 1, mid - 1, bid("dg_skull"));
  P.set(2, 1, mid - 1, bid("dg_bones"));
}

/** Command. Test spikes: a field of spike plates with a few plain tiles to stop on, every fourth row. */
function spikesTest(P) {
  const b0 = 3, b1 = P.L - 4;
  P.fill(0, 0, b0, P.A - 1, 0, b1, P.id("spikes"));
  for (let b = b0 + 3; b < b1; b += 4) { const a = 1 + Math.floor(P.rnd() * (P.A - 3)); P.fill(a, 0, b, a + 1, 0, b, P.id("floor")); }
  scatterBones(P, 2);
}

/* ---------------- blades ---------------- */

/** Command. A blade pivot in the ceiling over (a, b), swinging across the room. */
const blade = (P, a, b) => P.set(a, P.h + 1, b, P.blade(1));

/** Command. Teach blades: one blade across the middle of a tall room; the floor under it is scored where it passes. */
function bladeTeach(P) {
  const lane = laneOf(P), mid = Math.floor(P.L / 2);
  blade(P, lane, mid);
  for (let a = 0; a < P.A; a++) P.set(a, 0, mid, P.id("trim"));
  P.set(0, 1, mid + 2, bid("dg_bones"));
}

/** Command. Test blades: four blades along the hall, each out of step with the last (traps/ sets their phase by position). */
function bladeTest(P) {
  const lane = laneOf(P);
  for (let b = 4; b < P.L - 3; b += 5) { blade(P, lane, b); for (let a = 0; a < P.A; a++) P.set(a, 0, b, P.id("trim")); }
  scatterBones(P, 2);
}

/* ---------------- boulders ---------------- */

/** Command. A boulder gate in a side wall at row b that rolls across the room, with plates in the lane where the path crosses its line. */
function boulderAcross(P, b, side, lane) {
  P.set(side < 0 ? -1 : P.A, 2, b, P.faced("boulder", side < 0 ? 1 : 3));
  for (let k = b - 1; k <= b + 1; k++) for (let a = lane - 1; a <= lane + 1; a++) P.set(a, 0, k, P.id("plate"));
  for (let k = b - 1; k <= b + 1; k++) P.set(side < 0 ? P.A - 1 : 0, 1, k, P.id("slab")); // the boulder breaks on this lip
}

/** Command. Teach boulders: one gate in a side wall; its plates lie across the path. You hear it grind, then it rolls past behind you. */
function boulderTeach(P) {
  const lane = laneOf(P), mid = Math.floor(P.L / 2);
  boulderAcross(P, mid, -1, lane);
  P.set(P.A - 2, 1, mid + 3, bid("dg_skull"));
}

/** Command. Test boulders: two gates from opposite sides, close enough that you must keep going after the first. */
function boulderTest(P) {
  const lane = laneOf(P);
  boulderAcross(P, 6, -1, lane);
  boulderAcross(P, P.L - 7, 1, lane);
  scatterBones(P, 3);
}

/* ---------------- mixes ---------------- */

/** Command. Darts and crumbling floor: a cracked bridge over a pit; some bridge tiles are trap plates, and the side walls hold darts. */
function dartsCrumble(P) {
  const lane = laneOf(P), b0 = 3, b1 = P.L - 4;
  pit(P, b0, b1, MID_PIT, false);
  for (let b = b0; b <= b1; b++) {
    for (let a = lane - 1; a <= lane + 1; a++) P.set(a, 0, b, P.id("crumble"));
    if (b % 3 === 0) { P.set(lane - 1 + Math.floor(P.rnd() * 3), 0, b, P.id("plate")); dartsAcross(P, b); }
  }
}

/** Command. Boulders and darts: two boulders across the path and a short dart run between them. */
function boulderDarts(P) {
  const lane = laneOf(P), mid = Math.floor(P.L / 2);
  boulderAcross(P, 5, 1, lane);
  boulderAcross(P, P.L - 6, -1, lane);
  const path = safePath(P, mid - 2, mid + 2, lane);
  for (let b = mid - 2; b <= mid + 2; b++) { for (let a = 0; a < P.A; a++) if (a !== path[b] && a !== path[b] + 1) P.set(a, 0, b, P.id("plate")); dartsAcross(P, b, [b % 2 ? -1 : P.A]); }
}

/** Command. Crumbling floor and blades: a cracked bridge over a pit with blades swinging across it. */
function crumbleBlade(P) {
  const lane = laneOf(P), b0 = 3, b1 = P.L - 4;
  pit(P, b0, b1, MID_PIT, false);
  for (let b = b0; b <= b1; b++) for (let a = lane - 1; a <= lane + 1; a++) P.set(a, 0, b, P.id("crumble"));
  for (let b = b0 + 3; b < b1; b += 6) blade(P, lane, b);
}

/** Command. Spikes and crumbling floor: a spike field, a rest, then a cracked bridge over a spike pit. */
function spikesCrumble(P) {
  const lane = laneOf(P), mid = Math.floor(P.L / 2);
  P.fill(0, 0, 3, P.A - 1, 0, mid - 2, P.id("spikes"));
  pit(P, mid + 1, P.L - 4, PIT_DEPTH - 1, true);
  for (let b = mid + 1; b <= P.L - 4; b++) for (let a = lane - 1; a <= lane + 1; a++) P.set(a, 0, b, P.id("crumble"));
}

/** Challenge templates: role, the trap it teaches or tests (or the traps a mix needs), size in cells, height. */
export const TRAP_ROOMS = [
  {id: "darts_teach", role: "teach", trap: "darts", len: 1, wide: 1, h: ROOM_H, draw: dartsTeach},
  {id: "darts_test", role: "test", trap: "darts", len: 2, wide: 1, h: ROOM_H, draw: dartsTest},
  {id: "crumble_teach", role: "teach", trap: "crumble", len: 1, wide: 1, h: ROOM_H, draw: crumbleTeach},
  {id: "crumble_test", role: "test", trap: "crumble", len: 2, wide: 1, h: ROOM_H, draw: crumbleTest},
  {id: "spikes_teach", role: "teach", trap: "spikes", len: 1, wide: 1, h: ROOM_H, draw: spikesTeach},
  {id: "spikes_test", role: "test", trap: "spikes", len: 2, wide: 1, h: ROOM_H, draw: spikesTest},
  {id: "blade_teach", role: "teach", trap: "blade", len: 1, wide: 1, h: TALL_H, draw: bladeTeach},
  {id: "blade_test", role: "test", trap: "blade", len: 2, wide: 1, h: TALL_H, draw: bladeTest},
  {id: "boulder_teach", role: "teach", trap: "boulder", len: 1, wide: 1, h: ROOM_H, draw: boulderTeach},
  {id: "boulder_test", role: "test", trap: "boulder", len: 2, wide: 1, h: ROOM_H, draw: boulderTest},
  {id: "mix_darts_crumble", role: "mix", needs: ["darts", "crumble"], len: 2, wide: 1, h: ROOM_H, draw: dartsCrumble},
  {id: "mix_boulder_darts", role: "mix", needs: ["boulder", "darts"], len: 2, wide: 1, h: ROOM_H, draw: boulderDarts},
  {id: "mix_crumble_blade", role: "mix", needs: ["crumble", "blade"], len: 2, wide: 1, h: TALL_H, draw: crumbleBlade},
  {id: "mix_spikes_crumble", role: "mix", needs: ["spikes", "crumble"], len: 2, wide: 1, h: ROOM_H, draw: spikesCrumble},
];
