/**
 * The end of a dungeon (agents/plans/dungeons.md section 4): the kind's set piece, the treasure chamber and the escape run.
 *
 * Treasure and escape: a relic stands on a plinth that dips under its weight. Lift it and the plinth rises; a plinth that rises with no
 * weight put back tips the boulder gate over the escape run's back door (traps/ links the treasure plinth to the escape run's gates). The
 * room holds the fair way out: a second plinth with a sand bag on it, as heavy as the relic. Swap them and nothing rolls.
 */
import {bid} from "../draw.js";
import {TALL_H, PIT_DEPTH} from "../constants.js";
import {chestFor, scatterBones} from "./common.js";

/** Chasm: the near ledge ends at this row, the island spans these rows, the far ledge starts here; vines hang this far under the ceiling. */
const CHASM = {nearEnd: 4, island: [10, 12], farStart: 18, vineDrop: 8};
/** Water at the chasm's bottom (rows): a fall lands in it and costs nothing. */
const CHASM_WATER = 2;
/** Escape run: the boulder gate sits this high over the floor, over the back door. */
const GATE_ROW = 7;

/** Query. The lane: the back doorway's across position. */
const laneOf = P => P.door("back")?.at ?? Math.floor(P.A / 2);

/**
 * Command. The chasm (Vine Temple): a deep gap across a tall hall with an island in the middle and a vine over each gap; water at the bottom
 * and ladders up the near side (the pool joins both gaps, so a miss means back to the start: a climb, not a life).
 */
function chasm(P) {
  const lane = laneOf(P), {A, L, h} = P, depth = PIT_DEPTH;
  for (const [b0, b1] of [[CHASM.nearEnd + 1, CHASM.island[0] - 1], [CHASM.island[1] + 1, CHASM.farStart - 1], [CHASM.island[0], CHASM.island[1]]]) {
    const island = b0 === CHASM.island[0];
    for (let b = b0; b <= b1; b++) for (let a = 0; a < A; a++) {
      if (island && Math.abs(a - lane) <= 1) continue;
      P.fill(a, -depth, b, a, 0, b, 0);
      P.fill(a, -depth, b, a, -depth + CHASM_WATER - 1, b, bid("water_8"));
    }
  }
  for (let a = lane - 1; a <= lane + 1; a++) P.fill(a, -depth, CHASM.island[0], a, 0, CHASM.island[1], P.id("pillar"));
  for (let a = lane - 1; a <= lane + 1; a++) P.fill(a, 0, CHASM.island[0], a, 0, CHASM.island[1], P.id("floor"));
  for (const a of [0, A - 1]) P.fill(a, -depth + CHASM_WATER, CHASM.nearEnd + 1, a, 0, CHASM.nearEnd + 1, bid(`ladder_${"nesw"[P.world(2)]}`)); // the pool joins both gaps, so the only way up is back to the start
  for (const b of [Math.floor((CHASM.nearEnd + CHASM.island[0]) / 2) + 1, Math.floor((CHASM.island[1] + CHASM.farStart) / 2) + 1]) {
    P.set(lane, h + 1, b, bid("dg_vine_anchor"));
    P.fill(lane, h - CHASM.vineDrop + 1, b, lane, h, b, bid("dg_vine"));
  }
  if (P.kind.pal.green) for (let a = 0; a < A; a += 3) P.fill(a, h - 2, L - 1, a, h, L - 1, bid("hangvine"));
  P.set(lane + 2, 1, CHASM.nearEnd, bid("dg_skull"));
  for (const a of [lane - 3, lane + 3]) if (a >= 0 && a < A) P.set(a, 3, -1, P.id("lamp"));
}

/** Hourglass: rows the sand rises to (the top of the inner wall), and the inner wall's distance from the front wall. */
export const HOURGLASS = {top: 7, wallBack: 4};
/** Inset of the hourglass's ceiling slots from the side walls and from the back wall and the inner wall. */
const SLOT_INSET = 5;

/**
 * Pure function. The local (a, b) of the four sand slots of an hourglass hall `A` wide whose inner wall stands at row wb.
 *
 * @example hourglassSlots(23, 19) // [[5, 5], [17, 5], [5, 14], [17, 14]]
 */
export const hourglassSlots = (A, wb) => [[SLOT_INSET, SLOT_INSET], [A - 1 - SLOT_INSET, SLOT_INSET], [SLOT_INSET, wb - SLOT_INSET], [A - 1 - SLOT_INSET, wb - SLOT_INSET]];

/** The hourglass emblem on the inner wall: per row over the floor, the half width of its frame (0 is the neck). */
const EMBLEM = [[2, 3], [3, 2], [4, 0], [5, 2], [6, 3]];

/**
 * Command. A big hourglass in the kind's trim on the face of the inner wall, its lower bulb full of glowing sand (the kind's lamp, so it reads across
 * the dim hall): the room says what it does.
 */
function hourglassEmblem(P, mid, wb) {
  for (const [dy, half] of EMBLEM) {
    const bar = half === EMBLEM[0][1];
    for (let k = -half; k <= half; k++) if (bar || Math.abs(k) === half) P.set(mid + k, dy, wb, P.id("trim")); else if (dy < EMBLEM[2][0]) P.set(mid + k, dy, wb, P.id("lamp"));
  }
  P.set(mid, EMBLEM[2][0], wb, P.id("lamp")); // the grain falling through the neck
}

/**
 * Command. The hourglass (Sand Tomb): a tall hall whose way out is high. An inner wall HOURGLASS.top rows high stands before the front door;
 * behind it a ladder leads down to the door. A hidden lever in a side wall (a stone with a handprint) opens four slots in the ceiling and sand
 * pours in, a row every RISE_SECONDS (runtime.js): ride it up and step over the wall. The sand never fills the cells you stand in.
 */
function hourglass(P) {
  const {A, L, h} = P, wb = L - HOURGLASS.wallBack, mid = Math.floor(L / 2);
  P.fill(0, 1, wb, A - 1, HOURGLASS.top, wb, P.id("brick"));
  for (let a = 0; a < A; a += 4) P.set(a, HOURGLASS.top, wb, P.id("trim"));
  hourglassEmblem(P, Math.floor(A / 2), wb);
  for (const [a, b] of hourglassSlots(A, wb)) P.set(a, 1, b, bid("sand")); // a little heap under each slot: where the sand will come from
  P.fill(P.door("back")?.at ?? Math.floor(A / 2), 1, wb + 1, P.door("back")?.at ?? Math.floor(A / 2), HOURGLASS.top, wb + 1, bid(`ladder_${"nesw"[P.world(2)]}`));
  for (const [a, b] of hourglassSlots(A, wb)) P.set(a, h + 1, b, bid("dg_sand_slot"));
  const side = P.rnd() < 0.5 ? -1 : A;
  P.set(side, 2, mid - 2 + Math.floor(P.rnd() * 5), P.id("lever"));
  for (const a of [3, A - 4]) P.set(a, 3, -1, P.id("lamp"));
  for (const a of [3, A - 4]) P.set(a, h - 1, wb, P.id("lamp"));
  P.set(2, 1, wb - 1, bid("dg_skull"));
  scatterBones(P, 4);
}

/** Flood: where the pool starts and ends (rows), its depth under the floor, and the drowned stretch under the low ceiling. */
const FLOOD = {b0: 3, endGap: 4, depth: 5, low: [7, 15], pocket: 11};

/**
 * Command. The drowned passage (Drowned Crypt): the middle of the hall is a deep pool; over its middle the ceiling comes down to the water, so
 * the way on is a dive under it, lit by lamps in the pool walls, with an air pocket halfway. A swimmer has breath for twice the distance.
 */
function flood(P) {
  const {A, L, h} = P, b1 = L - FLOOD.endGap, water = bid("water_8");
  P.fill(0, -FLOOD.depth - 1, FLOOD.b0, A - 1, -FLOOD.depth - 1, b1, P.id("floor"));
  P.fill(0, -FLOOD.depth, FLOOD.b0, A - 1, 0, b1, water);
  P.fill(0, 1, FLOOD.low[0], A - 1, h, FLOOD.low[1], P.id("wall"));
  P.fill(0, 1, FLOOD.pocket, A - 1, 2, FLOOD.pocket, 0);
  for (let b = FLOOD.b0 + 2; b <= b1; b += 3) for (const a of [-1, A]) P.set(a, -2, b, P.id("lamp"));
  for (let a = 1; a < A; a += 4) P.set(a, -FLOOD.depth, FLOOD.pocket - 2, bid("dg_bones"));
  for (let a = 2; a < A; a += 5) { P.set(a, h, FLOOD.low[0] - 1, bid("hangvine")); P.set(a, h - 1, FLOOD.low[0] - 1, bid("hangvine")); }
  P.set(1, 1, 1, bid("dg_skull"));
}

/** Treasure vault: the Vault Seal (where the boss sleeps) lies this many rows in from the back door; the dais stands this many rows from the front wall. */
export const VAULT = {seal: 7, dais: 6};

/**
 * Command. The treasure vault: a long hall. In its first half a Vault Seal in a plate of trim marks where the boss sleeps (enemies/delve.js: it only
 * exists while the seal is there); in its second half a stepped dais with the relic on its plinth, a sand bag on a plinth beside it, chests,
 * lamps, bones. The boss wakes when you walk in, and dies for good (the seal breaks).
 */
function treasure(P) {
  const {A, L, h} = P, ma = Math.floor(A / 2), mb = L - 1 - VAULT.dais, bs = VAULT.seal;
  P.fill(ma - 2, 0, bs - 2, ma + 2, 0, bs + 2, P.id("trim"));
  P.fill(ma - 1, 0, bs - 1, ma + 1, 0, bs + 1, P.id("floor"));
  P.set(ma, 0, bs, bid("seal_vault"));
  P.fill(ma - 2, 1, mb - 2, ma + 2, 1, mb + 2, P.id("brick"));
  P.fill(ma - 1, 2, mb - 1, ma + 1, 2, mb + 1, P.id("trim"));
  P.set(ma, 3, mb, P.id("plinth_idol"));
  P.set(1, 1, mb, P.id("plinth_bag"));
  for (const [a, b] of [[ma - 2, mb - 2], [ma + 2, mb - 2], [ma + 2, mb + 2], [ma - 2, mb + 2]]) P.set(a, 2, b, P.id("lamp"));
  for (const a of [0, A - 1]) for (const b of [0, L - 1]) P.fill(a, 1, b, a, h, b, P.id("pillar"));
  for (const a of [0, A - 1]) { P.fill(a, 1, bs + 4, a, h, bs + 4, P.id("pillar")); P.set(a, 3, bs + 3, P.id("lamp")); }
  P.set(A - 2, 1, L - 2, chestFor(P));
  P.set(A - 2, 1, 1, bid("dg_chest_relic"));
  P.set(ma, h + 1, mb, P.id("lamp"));
  scatterBones(P, 4);
}

/**
 * Command. The escape run: a long tall hall. The boulder gate sits over the back door; a lip of slabs before the front door stops the boulder.
 * Pillars line the walls with gaps a body can stand in while the boulder passes.
 */
function escape(P) {
  const lane = laneOf(P), {A, L, h} = P;
  P.set(lane, GATE_ROW, -1, P.faced("boulder", 0));
  for (let a = lane - 1; a <= lane + 1; a++) P.set(a, GATE_ROW + 2, -1, P.id("trim"));
  for (let a = 0; a < A; a++) P.set(a, 1, L - 2, P.id("slab"));
  for (let b = 3; b < L - 3; b += 4) for (const a of [0, A - 1]) P.fill(a, 1, b, a, h, b, P.id("pillar"));
  for (let b = 2; b < L - 2; b += 6) P.set(lane, h + 1, b, P.id("lamp"));
  scatterBones(P, 3);
}

/** Templates of the end. */
export const FINALE = [
  {id: "chasm", role: "setpiece", trap: "chasm", len: 2, wide: 2, h: TALL_H, draw: chasm},
  {id: "hourglass", role: "setpiece", trap: "hourglass", len: 2, wide: 2, h: TALL_H, draw: hourglass},
  {id: "flood", role: "setpiece", trap: "flood", len: 2, wide: 2, h: TALL_H, draw: flood},
  {id: "treasure", role: "treasure", len: 2, wide: 1, h: TALL_H, draw: treasure},
  {id: "escape", role: "escape", len: 3, wide: 1, h: TALL_H, draw: escape},
];
