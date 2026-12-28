/**
 * Where the Tank Arena is and where its tanks start (no imports, so the universe atlas and the menus can read it cheaply; site.js shapes
 * the ground from it).
 */

/**
 * The arena. x, z: the middle of the field (a woods valley 13 km from the spawn, between ring 1 and ring 2, where the natural ground lies at
 * y 32..56, so the floor and the peaks stay inside the structure height range). floor: the field's ground level. fieldU, fieldV: half axes of
 * the field. rim: height of the rim; rimWidth: blocks over which it rises; blend: blocks over which it falls back to the natural ground.
 * mountU: distance of each mountain's middle from the field's middle along u; mountR: mountain foot radius; peak: mountain height.
 * snow: height above the floor where the snow cap starts. reach: half size of the plan (the outer foot of a mountain, plus a margin).
 */
export const ARENA = {x: 8356, z: 9959, floor: 44, fieldU: 52, fieldV: 32, rim: 12, rimWidth: 10, blend: 16, mountU: 70, mountR: 30, peak: 42, snow: 33, reach: 104};
/**
 * Pure function. Where n tanks start: evenly round an ellipse inside the field (half axes SPOTS.u, SPOTS.v), the first one at the west end;
 * each faces the middle. Returns world x, z and the heading (yaw 0 faces -z).
 *
 * @param {number} n
 * @returns {{x: number, z: number, yaw: number}[]}
 * @example startSpots(2).map(s => Math.round(s.x - ARENA.x)) // [-34, 34]
 * @example Math.round(startSpots(2)[0].yaw * 100) / 100 // -1.57  (the west tank faces east)
 */
export function startSpots(n) {
  return Array.from({length: n}, (_, i) => {
    const a = Math.PI + 2 * Math.PI * i / n, u = Math.cos(a) * SPOTS.u, v = Math.sin(a) * SPOTS.v;
    return {x: ARENA.x + u, z: ARENA.z + v, yaw: Math.atan2(u, v)};
  });
}

/** The start ellipse (half axes, blocks) and the room a tank needs along it (its length plus a gap), which sets how many tanks fit. */
export const SPOTS = {u: 34, v: 20, room: 12};

/**
 * Pure function. How many tanks fit round the start ellipse with SPOTS.room each (Ramanujan's perimeter): the only bound on the bot count.
 * @example maxTanks() // 14
 */
export function maxTanks() {
  const {u, v, room} = SPOTS, h = ((u - v) / (u + v)) ** 2;
  return Math.floor(Math.PI * (u + v) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h))) / room);
}

/**
 * Pure function. Whether a world point is over the arena (inside the plan's square): the runtime starts its tanks there.
 * @example insideArena(ARENA.x, ARENA.z) // true
 */
export const insideArena = (x, z, margin = 0) => Math.abs(x - ARENA.x) <= ARENA.reach + margin && Math.abs(z - ARENA.z) <= ARENA.reach + margin;
