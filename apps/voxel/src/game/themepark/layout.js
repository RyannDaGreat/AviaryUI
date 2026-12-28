/**
 * Where everything stands in a theme park. Park coordinates: x east, z south, y up with 0 = the top ground block of the park (a player on
 * the ground stands at y = 1). The middle of the park is (0, 0). The generator (plan.js) draws blocks from these numbers and the run
 * time (runtime.js) puts the moving rides and the games on the same spots, so both read this one file.
 */

/** Half size of the fenced square, the width of the blend back to the natural ground, and the height cleared above the park (the coaster's crest is 29 up). */
export const HALF = 56, BLEND = 9, CLEAR_ABOVE = 36;

/** The gate: on the south fence, z of its towers, half width between them, height. The main walk runs north from it. */
export const GATE = {z: HALF, half: 6, height: 9};
/** The main walk (x of its middle and half width, z from the gate to its north end) and the cross walks (z of the middle, x from, x to). */
export const MAIN = {x: 0, half: 1, south: GATE.z, north: -38};
export const CROSS = [{z: -9, from: 2, to: 26}, {z: 24, from: -36, to: -2}, {z: 24, from: 2, to: 24}];
/** The plaza where the walks meet: half size. */
export const PLAZA = {x: 0, z: 0, half: 5};

/** Coaster station platform: x range, z range, top height. The steps climb from the west cross walk. */
export const STATION = {x0: -38, x1: -36, z0: 18, z1: 31, top: 4, stepsX: [-35, -34, -33], stepsZ: 24};

/** Ferris wheel: the hub corner (x, y, z), the rim radius, spin rate (radians per second), gondola count and the boarding platform. */
export const WHEEL = {x: 30, y: 18, z: -14, radius: 10.5, spin: 0.12, gondolas: 8, platform: {x0: 27, x1: 33, z0: -12, z1: -9}};

/** Carousel: the middle corner (x, z), the radius of the turning floor, its spin rate (radians per second). */
export const CAROUSEL = {x: 31, z: 24, radius: 6, spin: 0.55};

/** Bumper cars: arena rectangle (walls included), the gap in the west wall, and the cars (x, z, wall colour key). */
export const ARENA = {x0: 4, x1: 22, z0: 33, z1: 49, gate: {z0: 40, z1: 42}};
export const CARS = [[9, 37, "red"], [17, 37, "teal"], [9, 45, "yellow"], [17, 45, "blue"]];

/** Fairground stalls on the west side of the main walk: counter x, the row of z of their middle, half width. They face east, toward the walk. */
export const STALLS = [
  {game: "rings", x: -6, z: 12, half: 3, back: -11},
  {game: "gallery", x: -6, z: -2, half: 3, back: -11},
  {game: "mole", x: -6, z: -16, half: 3, back: -11},
];

/** Ticket booth beside the gate: x, z. */
export const BOOTH = {x: -9, z: 47};

/** The arcade stall on the east side of the main walk, across from the fairground stalls: the open front's x, z of its middle, half width, the back wall's x. It faces west, toward the walk. */
export const ARCADE = {x: 6, z: 10, half: 3, back: 11};
