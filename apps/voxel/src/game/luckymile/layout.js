/**
 * Lucky Mile: where everything is. A desert gambling strip (new worlds only, ERA_LUCKY_MILE): one wide boulevard, "the Strip", with a resort on every lot beside it.
 *
 * District frame (u, v): the middle of the Strip is (0, 0); u runs along the Strip (world +x), v across it (world +z). y is relative to the ground level L.
 *
 *   v -17..-10  north sidewalk (palms, lamps, neon signs)        v 10..17  south sidewalk
 *   v  -9..-3   north carriageway, one way WEST (lane cell -6)   v  3..9   south carriageway, one way EAST (lane cell 6)
 *   v  -2..2    median (palms, planters, lamps)
 *   v < -18     north lots (their fronts face +v)               v > 18     south lots (their fronts face -v)
 *
 * Lots: three on each side. The Grand Tick lot (south middle) is the one built resort, 104 wide and 100 deep; the other five are car parks, narrow flanks 60 wide, and 44 deep on the north side. A south lot's resort frame has its front wall at (u of the lot, v = 18) and its depth goes toward +v (frame rotation 0);
 * a north lot's frame is turned two quarter turns, so its depth goes toward -v. Resort frame (a, b, y): a across the front wall, b into the building.
 */

/** The Strip runs this far each way from the middle (the compressed Strip: 240 blocks, was 400); the two carriageways, the median and the sidewalks are as in the picture above. */
export const STRIP_HALF = 120;
export const MEDIAN = 2, ROAD_INNER = 3, ROAD_OUTER = 9, WALK_INNER = 10, WALK_OUTER = 17, FRONT = 18;
/** Lane cells (v) of the two one-way carriageways: the south one drives east (+u), the north one west (-u). Cars need one lane only (vehicles/lanes.js). */
export const LANE_SOUTH = 6, LANE_NORTH = -6;
/** The resort lot (Grand Tick): depth from the front line (v = 18) to its back edge, and half its width. The building takes the first RESORT_DEPTH, the pool deck and garden the rest. */
export const LOT_DEPTH = 100, LOT_HALF = 52, RESORT_DEPTH = 80;
/** The car park lots (resorts not built yet): a narrow flank lot, a wide middle lot, and their depth. Compressed from 112 x 120 blocks each. */
export const FLANK_HALF = 30, PARK_DEPTH = 44;
/** Centres (u) of the three lots of each side: the flanks sit against the middle lot with a gap of GAP blocks (where a footbridge crosses). */
export const GAP = 4;
export const LOT_U = [-(LOT_HALF + GAP + FLANK_HALF), 0, LOT_HALF + GAP + FLANK_HALF];
/** Terrain: blocks of feathered blend round the levelled plateau, sky cleared over it, and the tallest tower over the ground (parts that reach it declare `top`, so the column grows to fit, structures.js structureTop). */
export const BLEND = 24, CLEAR_ABOVE = 70, TOWER_TOP = 62;
/** The levelled plateau: all lots, the Strip and the end plazas. [u0, v0, u1, v1]. */
export const PLATEAU = [-STRIP_HALF - 16, -(FRONT + PARK_DEPTH + 6), STRIP_HALF + 16, FRONT + LOT_DEPTH + 6];

/**
 * The lots: id, side (1 south, -1 north), centre u and what stands on it. Names are invented for the game and not approved by the owner.
 * "tick" is the one resort built in the first landing; the others are car parks until their landing.
 */
export const LOTS = [
  {id: "tick", side: 1, u: 0, half: LOT_HALF, depth: LOT_DEPTH, name: "Grand Tick Hotel and Casino"},
  {id: "canal", side: 1, u: LOT_U[0], half: FLANK_HALF, depth: PARK_DEPTH, name: "Marenza Canal Resort"},
  {id: "cove", side: 1, u: LOT_U[2], half: FLANK_HALF, depth: PARK_DEPTH, name: "Barnacle Bay Casino"},
  {id: "pyramid", side: -1, u: LOT_U[0], half: FLANK_HALF, depth: PARK_DEPTH, name: "Sandstar Pyramid Resort"},
  {id: "plaza", side: -1, u: 0, half: LOT_HALF, depth: PARK_DEPTH, name: "Bellwater Plaza"},
  {id: "arena", side: -1, u: LOT_U[2], half: FLANK_HALF, depth: PARK_DEPTH, name: "Moonball Arena"},
];

/**
 * Pure function. The world rectangle [x0, z0, x1, z1] of a district rectangle [u0, v0, u1, v1] around a middle (cx, cz).
 *
 * @example worldRect(100, 200, [-10, 3, 10, 9]) // [90, 203, 110, 209]
 */
export const worldRect = (cx, cz, [u0, v0, u1, v1]) => [cx + u0, cz + v0, cx + u1, cz + v1];

/**
 * Pure function. What a Strip cell is, from its district offset (u, v): "median", "road", "kerb", "walk" or null (not on the Strip).
 *
 * @example stripCell(0, 0) // "median"
 * @example stripCell(40, 6) // "road"
 * @example stripCell(40, -10) // "kerb"
 * @example stripCell(40, 14) // "walk"
 * @example stripCell(40, 30) // null
 */
export function stripCell(u, v) {
  if (Math.abs(u) > STRIP_HALF) return null;
  const a = Math.abs(v);
  return a <= MEDIAN ? "median" : a <= ROAD_OUTER ? "road" : a === WALK_INNER ? "kerb" : a <= WALK_OUTER ? "walk" : null;
}

/**
 * Pure function. The frame of a lot's resort: the world origin of its front wall (ox, oz), the quarter turns, and the rectangle of the lot.
 * The front wall of a south lot is at v = 18 facing the Strip (-v), so the frame has rotation 0; a north lot's has rotation 2.
 *
 * @example lotFrame(1000, 500, LOTS[0]) // {ox: 1000, oz: 518, rot: 0, rect: [948, 518, 1052, 618]}
 * @example lotFrame(1000, 500, LOTS[3]).rot // 2
 */
export function lotFrame(cx, cz, lot) {
  const ox = cx + lot.u, front = cz + lot.side * FRONT, back = cz + lot.side * (FRONT + lot.depth);
  return {ox, oz: front, rot: lot.side > 0 ? 0 : 2, rect: [ox - lot.half, Math.min(front, back), ox + lot.half, Math.max(front, back)]};
}
