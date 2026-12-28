/**
 * The Frost Catacomb's rooms (agents/plans/dungeons.md sections 3 and 4): icicles that crack and fall on whoever stops under them, ice floors
 * that carry you on (the game's ice: slow to start, slow to stop, slow to turn), their mixes with each other and with darts, and the icefall,
 * the kind's set piece: a frozen cascade over a pool, crossed on ledges under hanging ice.
 * Rooms are straight like every challenge room: entered by the back wall, left by the front wall.
 */
import {bid} from "../draw.js";
import {ROOM_H, TALL_H, PIT_DEPTH} from "../constants.js";
import {scatterBones} from "./common.js";
import {laneOf, dartsAcross} from "./traps.js";

/** Depth of a hole in an ice floor: one row with old spikes in it, so a slide into it costs a hurt or two and a jump out. */
const HOLE_DEPTH = 1;
/** Icicle test: every REST_EVERY-th row has no icicles and a trim floor, a place to stop. */
const REST_EVERY = 5;
/** Icefall: the near ledge ends at this row, the far ledge starts at that row, and the stepping ledges (rows, inclusive) between them. */
const ICEFALL = {nearEnd: 3, farStart: 18, ledges: [[6, 7], [10, 11], [14, 15]]};
/** Icefall: a ledge's half width across, how far each ledge steps across from the last, and the second ledge's lift (rows over the floor). */
const LEDGE_HALF = 1, LEDGE_STEP = 2, LEDGE_LIFT = 1;
/** Icefall: rows of water at the pool's bottom (a fall lands in it and costs a climb). */
const POOL_WATER = 2;

/** Command. An icicle hanging in the top air row over (a, b). */
const icicle = (P, a, b) => P.set(a, P.h, b, bid("dg_icicle"));

/** Command. A hole in the floor at rows b0..b1, across a0..a1: one row deep, old spikes in it. */
function hole(P, a0, b0, a1, b1) {
  P.fill(a0, -HOLE_DEPTH, b0, a1, 0, b1, 0);
  P.fill(a0, -HOLE_DEPTH, b0, a1, -HOLE_DEPTH, b1, bid("dg_spikes_old"));
}

/* ---------------- icicles ---------------- */

/** Command. Teach icicles: a band of icicles across the room; under them a skull and the shards of one that fell. Keep walking and they fall behind you. */
function icicleTeach(P) {
  const mid = Math.floor(P.L / 2);
  for (let b = mid - 1; b <= mid + 1; b++) for (let a = 0; a < P.A; a++) icicle(P, a, b);
  P.set(1, 1, mid, bid("dg_skull"));
  P.set(P.A - 2, 1, mid + 1, bid("dg_bones"));
}

/** Command. Test icicles: a tall hall with icicles over every cell, except rest rows with a trim floor; a pillar in the way makes you step aside. */
function icicleTest(P) {
  const lane = laneOf(P), b0 = 3, b1 = P.L - 4;
  for (let b = b0; b <= b1; b++) {
    if ((b - b0) % REST_EVERY === REST_EVERY - 1) { for (let a = 0; a < P.A; a++) P.set(a, 0, b, P.id("trim")); continue; }
    for (let a = 0; a < P.A; a++) icicle(P, a, b);
  }
  const mid = Math.floor(P.L / 2);
  P.fill(lane, 1, mid, lane, P.h, mid, P.id("pillar"));
  scatterBones(P, 2);
}

/* ---------------- ice slides ---------------- */

/** Command. Teach ice: an ice floor ending at a shallow spiked hole across the room, with a firm landing to one side. Line up before you step on. */
function slideTeach(P) {
  const lane = laneOf(P), b0 = 2, b1 = P.L - 5, gap = P.L - 4;
  P.fill(0, 0, b0, P.A - 1, 0, b1, bid("ice"));
  const land = lane + 3 <= P.A - 2 ? lane + 3 : lane - 3; // the landing: three across from the lane, on whichever side fits
  hole(P, 0, gap, P.A - 1, gap);
  P.fill(land - 1, 0, gap, land + 1, 0, gap, P.id("trim"));
  P.set(lane, 1, b0 - 1, bid("dg_skull"));
}

/** Command. Test ice: a long ice run with three spiked holes, left, right and either side, so you steer early and slow. */
function slideTest(P) {
  const b0 = 2, b1 = P.L - 3, third = Math.floor(P.A / 3), A = P.A;
  P.fill(0, 0, b0, A - 1, 0, b1, bid("ice"));
  hole(P, 0, 7, A - third - 1, 8);
  hole(P, third, 13, A - 1, 14);
  hole(P, 0, 18, third - 1, 19); hole(P, A - third, 18, A - 1, 19);
  scatterBones(P, 2);
}

/* ---------------- mixes ---------------- */

/** Command. Icicles and ice: a tall ice hall under a ceiling of icicles. Sliding keeps you moving, so they fall behind; a hole makes you steer. */
function icicleSlide(P) {
  const lane = laneOf(P), b0 = 2, b1 = P.L - 3, mid = Math.floor(P.L / 2);
  P.fill(0, 0, b0, P.A - 1, 0, b1, bid("ice"));
  for (let b = b0 + 1; b < b1; b++) if (b !== mid) for (let a = 0; a < P.A; a++) icicle(P, a, b);
  P.fill(0, 0, mid, P.A - 1, 0, mid, P.id("trim")); // a firm rest row, nothing over it
  hole(P, Math.max(0, lane - 1), mid + 4, Math.min(P.A - 1, lane + 1), mid + 5);
}

/** Command. Ice and darts: an ice run crossed by bands of trap plates; darts fire across each band. Slide through, don't stop. */
function slideDarts(P) {
  const b0 = 2, b1 = P.L - 3;
  P.fill(0, 0, b0, P.A - 1, 0, b1, bid("ice"));
  for (let b = 6; b < b1 - 1; b += 6) for (const k of [b, b + 1]) { P.fill(0, 0, k, P.A - 1, 0, k, P.id("plate")); dartsAcross(P, k, [k % 2 ? -1 : P.A]); }
  scatterBones(P, 2);
}

/* ---------------- the icefall ---------------- */

/**
 * Command. The icefall (Frost Catacomb set piece): a tall hall whose middle is a deep pool under a frozen cascade down both side walls. Three
 * ledges zigzag across it, the middle one a row higher, with icicles over it; a miss lands in the water, and ladders lead back up the near side.
 */
function icefall(P) {
  const lane = laneOf(P), {A, h} = P, depth = PIT_DEPTH, b0 = ICEFALL.nearEnd + 1, b1 = ICEFALL.farStart - 1;
  P.fill(0, -depth, b0, A - 1, 0, b1, 0);
  P.fill(0, -depth, b0, A - 1, -depth + POOL_WATER - 1, b1, bid("water_8"));
  for (const a of [0, 1, A - 2, A - 1]) for (let b = b0 + 2; b <= b1 - 2; b++) if ((a + b) % 3) P.fill(a, -depth + POOL_WATER, b, a, h, b, bid("ice")); // the frozen cascade
  ICEFALL.ledges.forEach(([l0, l1], i) => {
    const c = Math.max(LEDGE_HALF + 2, Math.min(A - LEDGE_HALF - 3, lane + (i % 2 ? LEDGE_STEP : -LEDGE_STEP))), top = i === 1 ? LEDGE_LIFT : 0;
    P.fill(c - LEDGE_HALF, -depth, l0, c + LEDGE_HALF, top, l1, P.id("pillar"));
    P.fill(c - LEDGE_HALF, top, l0, c + LEDGE_HALF, top, l1, P.id("floor"));
    if (i === 1) for (let a = c - LEDGE_HALF; a <= c + LEDGE_HALF; a++) for (let b = l0; b <= l1; b++) icicle(P, a, b);
  });
  for (const a of [2, A - 3]) P.fill(a, -depth + POOL_WATER, b0, a, 0, b0, bid(`ladder_${"nesw"[P.world(2)]}`)); // the pool joins every gap, so the way up is the near side
  for (const a of [lane - 3, lane + 3]) if (a >= 0 && a < A) P.set(a, 3, -1, P.id("lamp"));
  P.set(lane + 2, 1, ICEFALL.nearEnd, bid("dg_skull"));
}

/** The Frost Catacomb's templates: its traps' teach and test rooms, its mixes and its set piece. */
export const FROST_ROOMS = [
  {id: "icicle_teach", role: "teach", trap: "icicle", len: 1, wide: 1, h: ROOM_H, draw: icicleTeach},
  {id: "icicle_test", role: "test", trap: "icicle", len: 2, wide: 1, h: TALL_H, draw: icicleTest},
  {id: "slide_teach", role: "teach", trap: "slide", len: 1, wide: 1, h: ROOM_H, draw: slideTeach},
  {id: "slide_test", role: "test", trap: "slide", len: 2, wide: 1, h: ROOM_H, draw: slideTest},
  {id: "mix_icicle_slide", role: "mix", needs: ["icicle", "slide"], len: 2, wide: 1, h: TALL_H, draw: icicleSlide},
  {id: "mix_slide_darts", role: "mix", needs: ["slide", "darts"], len: 2, wide: 1, h: ROOM_H, draw: slideDarts},
  {id: "icefall", role: "setpiece", trap: "icefall", len: 2, wide: 2, h: TALL_H, draw: icefall},
];
