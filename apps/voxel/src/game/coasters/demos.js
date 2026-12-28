/**
 * The great coaster demos, for demos.js to list: one per coaster style (plan.js), each starting on the deck of the first station of a real course, on the line of
 * the rails, facing along them and looking down at them, ready to board (right click). The ridge coaster is a forced request of the demo world (the sample
 * world has no natural ridge course near the spawn); the wild and the sky coaster are the natural ones of their grid cells. `tests/coaster_demos.mjs`
 * checks that every start below is still the standing spot of its plan, so a change of the terrain or the planner says which number moved.
 */

/** Mid-afternoon: the sun is high, so the posts, the tunnel mouths and the lift hills read from the station. */
const COASTER_TIME = 0.4;
/** Coins, bread and a torch: the ride needs nothing, the walk along the posts may. */
const COASTER_KIT = [["gnome_coin", 6], ["trail_loaf", 4], ["torch", 8]];
/** The standing spot: blocks along the track from its start (inside the 12 block station), on the rails' line (the deck is under it). */
const STAND_ALONG = 2;
/** The subject of the start: this many blocks in front of the player (level with the deck), and how close the start must be to it (blocks). */
const STATION_AHEAD = 8, STATION_WITHIN = 20;
/** Feet are on the deck: the deck is one block under the ties, and the rails are 0.25 over the deck's top (tunnels.js drawStation uses the same height). */
const DECK_TOP_BELOW_RAILS = 0.25;
/** The start looks down at the rails ahead, so a right click at once is on the track (boarding takes a ray within 0.9 blocks of it, up to 5 blocks away: rails/runtime.js). */
const START_PITCH = -0.3;

/** The forced request of the ridge coaster: its first station on the flats west of the spawn (x, z), heading, steps (waypoints); and how far (blocks) its plan reaches from there. */
export const RIDGE_REQUEST = {kind: "greatcoaster", x: -1000, z: 0, heading: 2.3562, style: "ridge", steps: 110, reach: 1000};

/** The forced requests of the hypercoaster and the extreme coaster (no natural one is near the spawn either): their first stations west of it (south-west and north-west). */
export const HYPER_REQUEST = {kind: "greatcoaster", x: -600, z: 600, heading: 2.3562, style: "hyper", steps: 60, reach: 1000};
export const EXTREME_REQUEST = {kind: "greatcoaster", x: -1000, z: -400, heading: 2.3562, style: "extreme", steps: 80, reach: 1000, hoops: true};

/**
 * The forced requests of the wooden, inverted and launch coasters: on flat ground where their course (which is dropped when the cart could not ride it: course.js `strict`) is found,
 * the wooden one north-west of the spawn, the inverted one south of it and the launch one east of it.
 */
export const WOODEN_REQUEST = {kind: "greatcoaster", x: -750, z: -750, heading: 0.785, style: "wooden", steps: 60, reach: 1000};
export const INVERTED_REQUEST = {kind: "greatcoaster", x: -1000, z: 1750, heading: 0, style: "inverted", steps: 55, reach: 1000};
export const LAUNCH_REQUEST = {kind: "greatcoaster", x: 500, z: 750, heading: 0, style: "launch", steps: 45, reach: 1000};

/** The forced request of Sky to Hell and Back (coasters/hell.js): the Skygate tower on flat ground south-west of the spawn, the course heading east, at a site where the whole course keeps clear of every building of the sample world (found by a search, see agents/reports/hellcoaster295.md). It has no steps: its legs are fixed. */
export const HELL_REQUEST = {kind: "greatcoaster", x: -1000, z: 600, heading: 0, style: "hell", reach: 1000};
/** The forced request of the Spiral Hell Coaster (coasters/spiral.js): the same tower site, turned to the heading where the spirals fit the land. */
export const SPIRAL_REQUEST = {kind: "greatcoaster", x: -1000, z: 600, heading: 1.5, style: "hell", spiral: true, reach: 1500};

/**
 * Pure function. Where a visitor stands on the first station's deck of a packed course (plan.js packCourse): STAND_ALONG blocks along the rails, on their line, facing along them.
 *
 * @param {{P: Float64Array, h: number}} course - x, y, z triples of the rail samples, h blocks apart
 * @returns {{x: number, y: number, z: number, yaw: number, pitch: number}} yaw 0 looks toward -z, positive turns left
 * @example standAtStation({P: Float64Array.from([0, 10, 0, 0, 10, -1, 0, 10, -2, 0, 10, -3]), h: 1}).z // -2
 * @example standAtStation({P: Float64Array.from([0, 10, 0, 0, 10, -1, 0, 10, -2, 0, 10, -3]), h: 1}).yaw // 0
 */
export function standAtStation({P, h}) {
  const i = Math.round(STAND_ALONG / h) * 3, dx = P[i + 3] - P[i], dz = P[i + 5] - P[i + 2];
  return {x: P[i], y: Math.floor(P[i + 1] - DECK_TOP_BELOW_RAILS), z: P[i + 2], yaw: Math.atan2(-dx, -dz), pitch: START_PITCH};
}

/** The start of each coaster: x, y, z of the feet, yaw (0 looks toward -z, positive turns left), pitch; `standAtStation` of its plan's course. */
export const COASTER_STARTS = {
  ridge: {x: -1000.914, y: 38, z: 1.914, yaw: 2.356, pitch: START_PITCH},
  wild: {x: -1422.109, y: 45, z: 3611.405, yaw: 2.832, pitch: START_PITCH},
  hyper: {x: -600.914, y: 101, z: 601.914, yaw: 2.356, pitch: START_PITCH},
  extreme: {x: -1000.914, y: 42, z: -398.086, yaw: 2.356, pitch: START_PITCH},
  sky: {x: 1701.357, y: 111, z: -5982.459, yaw: 2.546, pitch: START_PITCH},
  wooden: {x: -748.086, y: 60, z: -748.087, yaw: -2.356, pitch: START_PITCH},
  inverted: {x: -997.5, y: 56, z: 1750.5, yaw: -1.571, pitch: START_PITCH},
  launch: {x: 502.5, y: 56, z: 750.5, yaw: -1.571, pitch: START_PITCH},
  hell: {x: -997.5, y: 267, z: 600.5, yaw: -1.571, pitch: START_PITCH},
  spiral: {x: -999.359, y: 267, z: 602.495, yaw: -3.071, pitch: START_PITCH},
};

/**
 * Pure function. The subject of a coaster start: the deck STATION_AHEAD blocks in front of the player, which the checker wants in view.
 *
 * @param {{x: number, y: number, z: number, yaw: number}} p
 * @returns {{at: number[], within: number}}
 * @example stationSubject({x: 0, y: 40, z: 0, yaw: 0}) // {at: [0, 40, -8], within: 20}
 */
export const stationSubject = p => ({at: [p.x - Math.sin(p.yaw) * STATION_AHEAD, p.y, p.z - Math.cos(p.yaw) * STATION_AHEAD], within: STATION_WITHIN});

/** Pure function. The demo of one coaster style (see the table above). */
const coasterDemo = (style, {id, name, icon, blurb, extras}) => ({
  id, name, icon, blurb,
  spec: {name, seed: "penguin", mode: "survival", time: COASTER_TIME, give: COASTER_KIT, ...(extras ? {extras} : {}), player: COASTER_STARTS[style]},
  subject: stationSubject(COASTER_STARTS[style]),
});

export const COASTER_DEMOS = [
  coasterDemo("wooden", {
    id: "coaster_wooden", name: "Wooden Coaster", icon: "mdi:tree",
    blurb: "A classic timber coaster about a thousand blocks long: a chain lift up a hill of forty to seventy blocks, then rolling hills that lift you out of the seat and banked turns, with no loops. It stands on a dense trestle of oak logs and planks braced both ways. You start on its station, looking at the rails: right click to get in.",
    extras: [WOODEN_REQUEST],
  }),
  coasterDemo("inverted", {
    id: "coaster_inverted", name: "Inverted Coaster", icon: "mdi:flip-vertical",
    blurb: "An inverted coaster: your cart hangs under the rails, which are held from above by tall gantries beside the track. It has loops, corkscrews and a zero-g roll over each crest, so your feet swing over the land. You start on its station, looking at the rails: right click to get in.",
    extras: [INVERTED_REQUEST],
  }),
  coasterDemo("launch", {
    id: "coaster_launch", name: "Launch Coaster", icon: "mdi:rocket-launch",
    blurb: "A launch coaster: no chain lift. Blue and white magnet ties and lamps line the straight beside the station, and the cart is thrown out of it to over fifty blocks a second, up a top hat, through a loop and over hills to the brake run. You start on its station, looking at the rails: right click to get in.",
    extras: [LAUNCH_REQUEST],
  }),
  coasterDemo("hell", {
    id: "hell_coaster", name: "Sky to Hell and Back", icon: "mdi:fire",
    blurb: "The wildest coaster in the world, about 5400 blocks long. It starts on the Skygate tower above the clouds, dives through the clouds and into a mouth in the hillside, and keeps going down through a Glow Grotto stop (a lit chamber with a chest to loot), caves, loops and corkscrews, then out over the lava of the Underworld to the Emberdeep forge hall, 950 blocks down. There a Return Gate takes you back to the tower in a blink, or a launch shaft shoots the cart all the way up to the Arrivals station. You start on the tower, looking at the rails: right click to get in.",
    extras: [HELL_REQUEST],
  }),
  coasterDemo("spiral", {
    id: "spiral_hell_coaster", name: "Spiral Hell Coaster", icon: "mdi:weather-tornado",
    blurb: "Sky to Hell and Back wound into spirals, about 10000 blocks long: a sky helix with loops, a low run over the land, helices down through the rock past the Glow Grotto, loops and a corkscrew over the lava to the forge hall, and a boosted helix back up. It passes through far more places. You start on the Skygate tower station: right click the rails to ride.",
    extras: [SPIRAL_REQUEST],
  }),
  coasterDemo("ridge", {
    id: "great_coaster", name: "Great Coaster", icon: "mdi:slope-uphill",
    blurb: "A roller coaster nearly 1900 blocks long that follows the land: lift hills, long drops, a loop at the foot of the big ones, tunnels through the hills and posts over the valleys. You start on its first station, looking at the rails: right click to get in, Shift to get out.",
    extras: [RIDGE_REQUEST],
  }),
  coasterDemo("wild", {
    id: "wild_coaster", name: "Sky-High Coaster", icon: "mdi:image-filter-hdr",
    blurb: "A coaster of crests a hundred to three hundred blocks high with drops to match, about 880 blocks long. It is a natural one, some 3600 blocks south of the spawn. You start on its station, looking at the rails: right click to get in.",
  }),
  coasterDemo("hyper", {
    id: "hyper_coaster", name: "Hypercoaster", icon: "mdi:chevron-triple-up",
    blurb: "A hypercoaster: one drop of well over a hundred blocks from a chain lift as tall as a tower, then long hills that lift you out of the seat. You start on its first station, looking at the rails: right click to get in.",
    extras: [HYPER_REQUEST],
  }),
  coasterDemo("extreme", {
    id: "extreme_coaster", name: "Extreme Coaster", icon: "mdi:rotate-3d-variant",
    blurb: "An extreme coaster: short steep drops one after another, and at the foot of each a loop followed by a corkscrew, so you ride upside down again and again. You start on its first station, looking at the rails: right click to get in.",
    extras: [EXTREME_REQUEST],
  }),
  coasterDemo("sky", {
    id: "sky_coaster", name: "Sky Island Coaster", icon: "mdi:island",
    blurb: "A coaster nearly 1900 blocks long from one floating island to the next, high over the land, through tunnels bored in the islands (lined with brick and lit) and over the gaps between them. You start on the station of the first island, looking at the rails: right click to get in.",
  }),
];
