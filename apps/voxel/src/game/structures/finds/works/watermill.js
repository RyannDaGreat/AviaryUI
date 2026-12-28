/**
 * The watermill: a square millpond behind a stone rim feeds a short channel that runs down its level slope to a two block drop; the water
 * falls on the upstream side of a great water wheel (a working light part, light/power.js), runs on under it down the tail race and over a
 * lip into a square tail pond with stepped grass banks and reeds. The wheel's axle runs through the mill house wall to a pit cog under the
 * floor, a cogwheel turns a millstone twice as fast, and a chute over the millstone holds grain; the flour drops into a chute in front of it.
 *
 * All the water lies still in the fluid sim (sim.js): every flowing cell already holds the level the sim would give it, so nothing moves
 * when the area loads, and foam (mesher.js) shows only where the fall lands. Layout in a frame: the water runs along +v, the house stands on
 * the +u bank. Heights from the ground level L (the top block of the levelled ground).
 */
import {ID} from "../../../blocks.js";
import {drawHouse} from "../../buildings.js";
import {offsetFrame} from "../../townparts.js";
import {framePart} from "../../../light/worldparts.js";
import {planFixed, roll} from "../vaults/shared.js";

/** Water blocks by level: 8 a source, 7..1 flowing (blocks.js liquidId). */
const WATER = level => ID[`water_${level}`];
/** Level of the falling water (sim.js FALLING_LEVEL). */
const FALLING = 7;
/** The channel's half width (water at -HALF..HALF across, stone walls one further out). */
const HALF = 1;
/** Millpond: half width, its v range, and depth (blocks of water). */
const POND = {half: 3, v0: -13, v1: -7, depth: 2};
/** The channel from the millpond to the drop, the spill column (the last cell of the upper water, over the drop) and the drop in blocks. */
const CHANNEL_V0 = -6, SPILL_V = -2, DROP = 2;
/** Tail race: from the spill column to its last cell; the tail pond starts on the next row (its first row holds the lip). */
const TAIL_V1 = 3;
/** Tail pond: half width, v range and depth; it lies one block below the tail race water. Banks step up one block per ring to the ground. */
const TAIL = {half: 3, v0: 4, v1: 10, depth: 2};
/** Reeds on the tail pond's banks: tries, and the share of a ring's cells that get one. */
const REED_TRIES = 24, REED_SHARE = 0.4;
/** Grain the chute over the millstone starts with (a full chute, light/machines.js HOPPER_CAP). */
const GRAIN = 16;
/** Local part facings: east (+u, the wheel's axle) and south (+v). */
const EAST = 2, SOUTH = 4;
const REACH = 24, LEVEL = [-7, -15, 8, 13];

/**
 * Pure function. Level of the water in the upper channel at a row: a source's neighbour holds 7 and each block of travel loses one (sim.js).
 * @example channelLevel(-6) // 7
 * @example channelLevel(-2) // 3 (the spill over the drop)
 */
const channelLevel = v => 8 - (v - POND.v1);

/**
 * Pure function. Level of the tail race water at a row: the fall lands at FALLING and each block on loses one.
 * @example tailLevel(-2) // 7
 * @example tailLevel(3) // 2
 */
const tailLevel = v => FALLING - (v - SPILL_V);

/**
 * Pure function. Chebyshev distance of a cell from the tail pond's rectangle (0 inside): the square rings of its stepped banks.
 * @example pondRing(0, 4) // 0
 * @example pondRing(5, 12) // 2
 */
const pondRing = (u, v) => Math.max(Math.abs(u) - TAIL.half, TAIL.v0 - v, v - TAIL.v1, 0);

/** Command. The tail pond: water in a clay bed, and banks stepping down to it one block per ring (grass on dirt), square at the corners. */
function drawTailPond(f, L) {
  const surface = L - DROP - 1;
  for (let u = -TAIL.half - 2; u <= TAIL.half + 2; u++) for (let v = TAIL.v0 - 2; v <= TAIL.v1 + 2; v++) {
    const ring = pondRing(u, v);
    if (ring === 0) {
      f.set(u, surface - TAIL.depth, v, ID.clay);
      f.fill(u, surface - TAIL.depth + 1, v, u, surface, v, WATER(8));
      f.fill(u, surface + 1, v, u, L, v, 0);
    } else {
      const top = surface + ring; // ring 1 one block over the water, ring 2 two, then the ground at L
      f.fill(u, top - 1, v, u, top - 1, v, ID.dirt);
      f.set(u, top, v, ID.grass);
      f.fill(u, top + 1, v, u, L, v, 0);
    }
  }
}

/** Command. The millpond (sources behind a stone rim), the channel down to the drop, the fall, the tail race and its lip over the tail pond. */
function drawWater(f, L) {
  const sb = ID.stone_brick, lower = L - DROP;
  // millpond: a stone basin, its water to the ground's top, a rim one block high
  f.fill(-POND.half - 1, L - POND.depth, POND.v0 - 1, POND.half + 1, L, POND.v1 + 1, sb);
  f.fill(-POND.half, L - POND.depth + 1, POND.v0, POND.half, L, POND.v1, WATER(8));
  // the channel: one deep, running down its slope from the millpond to the spill row over the drop
  f.fill(-HALF - 1, L - 1, POND.v1 + 1, HALF + 1, L, SPILL_V - 1, sb);
  for (let v = CHANNEL_V0; v <= SPILL_V; v++) f.fill(-HALF, L, v, HALF, L, v, WATER(channelLevel(v)));
  // tail race: stone-lined, its water DROP below; the fall under the spill row, then a level less per block
  f.fill(-HALF - 1, lower - 1, SPILL_V, HALF + 1, L, TAIL_V1, sb);
  f.fill(-HALF, lower, SPILL_V, HALF, L, TAIL_V1, 0);
  f.fill(-HALF, lower, SPILL_V, HALF, L - 1, SPILL_V, WATER(FALLING));
  f.fill(-HALF, L, SPILL_V, HALF, L, SPILL_V, WATER(channelLevel(SPILL_V)));
  for (let v = SPILL_V + 1; v <= TAIL_V1 + 1; v++) f.fill(-HALF, lower, v, HALF, lower, v, WATER(tailLevel(v))); // the last row is the lip, lying on the pond
  // rim along the millpond and both banks
  for (const side of [-1, 1]) {
    f.fill(side * (POND.half + 1), L + 1, POND.v0 - 1, side * (POND.half + 1), L + 1, POND.v1 + 1, sb);
    f.fill(side * (HALF + 1), L + 1, POND.v1 + 1, side * (HALF + 1), L + 1, TAIL_V1, sb);
    f.fill(side * (HALF + 1), L + 1, POND.v1 + 1, side * POND.half, L + 1, POND.v1 + 1, sb);
  }
  f.fill(-POND.half - 1, L + 1, POND.v0 - 1, POND.half + 1, L + 1, POND.v0 - 1, sb);
}

/** Command. The wheel, its axle through the house wall, the pit cog, the cogwheel and the millstone with its two chutes. */
function drawMachine(f, L) {
  framePart(f, "great_water_wheel", 0, L, 0, EAST);
  for (let u = HALF; u <= HALF + 1; u++) framePart(f, "shaft", u, L, 0, EAST);
  framePart(f, "big_cog", HALF + 2, L, 0, EAST); // in the floor: the pit wheel
  framePart(f, "cog", HALF + 2, L + 1, 0, EAST);
  framePart(f, "shaft", HALF + 3, L + 1, 0, EAST);
  framePart(f, "millstone", HALF + 4, L + 1, 0, SOUTH);
  framePart(f, "hopper", HALF + 4, L + 2, 0, 0, {inv: {in: [{key: "grain", n: GRAIN}], out: []}});
  framePart(f, "hopper", HALF + 4, L + 1, 1, 0);
}

/** Command. The watermill's drawing in a frame `f` at ground level L. */
function drawMill(f, b, {L, seed}) {
  drawTailPond(f, L);
  drawWater(f, L);
  for (let k = 0; k < REED_TRIES; k++) {
    const u = Math.floor(roll(seed, k, 0, L, 2) * (2 * TAIL.half + 5)) - TAIL.half - 2, v = TAIL.v0 - 2 + Math.floor(roll(seed, k, 1, L, 3) * (TAIL.v1 - TAIL.v0 + 5));
    const ring = pondRing(u, v), top = L - DROP - 1 + ring;
    if (ring >= 1 && ring <= 2 && roll(seed, u, v, L, 4) < REED_SHARE && f.get(u, top + 1, v) === 0 && f.get(u, top, v) === ID.grass) f.set(u, top + 1, v, ID.reed);
  }
  drawHouse(offsetFrame(f, 4, -2), {L, hw: 2, d: 6, H: 4, wall: "plaster_yellow", beam: "oak_log", floor: "oak_planks", roof: "shingle_red", variant: 1, flowers: false, chimney: true});
  drawMachine(f, L);
  f.set(HALF + 2, L + 1, -3, ID.barrel); f.set(HALF + 2, L + 1, 4, ID.crate);
  // footbridge over the channel and a lamp
  const bridge = CHANNEL_V0 + 1;
  f.fill(-HALF - 1, L + 1, bridge, HALF + 1, L + 1, bridge, ID.bridge_plank);
  f.set(-HALF - 2, L + 1, bridge, ID.fence); f.set(-HALF - 2, L + 2, bridge, ID.lantern);
  f.spawn("gnome", HALF + 3, L + 1, 1);
}

/** The watermill type. */
export const WATERMILL = {
  key: "watermill", name: "Watermill", weight: 2, reach: REACH, poi: "works",
  plan: (gen, spec) => planFixed(spec, REACH, LEVEL, drawMill),
};
