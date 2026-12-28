/**
 * Ready-made layouts. Every demo is `{id, name, blurb, camera, build}`; `build()` returns items with fresh ids.
 *
 * Layouts are written as chains of segment makers: a maker takes the pose of its first tile and returns a segment
 * (`line(10)`, `arc(-90, 5)`, `split(2, 35, 12)`, `bridge(7, 24)` ...). `chain` runs makers one after another; `branches`
 * continues each open end of a fork with its own chain. Ground is y = 0, x runs east, z runs south, yaw 90 degrees = east.
 * All demos use tile scale k = 1 and the default spacing.
 */
import {uid} from "./doc.js";
import {DEFAULT_SPACING} from "./constants.js";
import {
  ahead, arcSegment, buildPiece, dominoItem, forkSegment, lineSegment, platformsSegment, polylineSegment, poseAt, rampRun, smoothPath,
  spiralSegment, stairRise, tileStep, wallExtent, wallSegment,
} from "./generators.js";
import {PICTURES, makeFractal} from "./pictures.js";

const DEGREES = Math.PI / 180;
const STEP = tileStep(1, DEFAULT_SPACING);       // tile spacing of every demo (k = 1)
const RISE = stairRise(STEP, 1);                 // height of one stair step
const TILES_PER_STEP = 3;                        // tiles on each stair step (same as the stairs tool)
const EAST = 90 * DEGREES, NORTH = 180 * DEGREES, SOUTH = 0, WEST = -90 * DEGREES;
const RUN_IN_TILES = 6;                          // tiles in front of a spiral or ring so the first one can be pushed
const RAMP_TOP_X = -34, RAMP_Z = -6, RAMP_HEIGHT = 2, RAMP_GAP = 1.5;  // rube: where the ramp stands, how high, and the gap from its foot to the first tile
const HAMMER_K = 1.5;                            // size of the last tile before a bell: measured, a k=1 tile only grazes the bell (peak 0.3-0.8 vs ring speed 0.9); k=1.5 gives 1.1; k>=2 stalls the chain
const HAMMER_GAP = 0.7;                          // hammer distance past the chain's last tile, in hammer heights (measured: 0.5 to 0.9 all topple the hammer)
const BELL_REACH = 1.6;                          // distance from the hammer to the bell (measured: 0.9 and 1.2 are too weak, 2.0 misses the bell)
const BOB_TO_FIRST_TILE = 0.5;                   // distance from a pendulum's pivot to the first tile of the chain its bob knocks
const STRESS_COLS = 76, STRESS_ROWS = 68;        // the fractal wall: 5168 picture tiles plus the feeder
const PENGUIN_START_Z = -17;                     // z of the penguin wall's lead tile (puts the picture around the origin)
const RING_COUNT = 5, RING_OUTER = 12, RING_PITCH = 2, RING_HOP_ANGLE = 0.9;  // nested rings: how many, outer radius, spacing, radians of a slide
const RING_SAMPLE = 0.15, RING_END_GAP = 1.5;    // polyline point spacing; the last ring stops this far short of a full turn
const WAVE_AMPLITUDE = 2.5, WAVE_LENGTH = 16, WAVE_RUN = 100, WAVE_BLEND = 4;  // sine lanes: size, wavelength, run length, distance over which a lane eases in
const MIN_FORK_LENGTH = 4;                      // a fork needs its trunk (1 unit), the first-tile reach and a few tiles per branch

// ---------------------------------------------------------------------------------------------- the chain language

/** Pure function. The pose of the next tile after a chain's end. @example after({x: 0, y: 0, z: 0, yaw: 0, depth: 3}).z // 0.5 */
export const after = end => ahead(end, STEP);

/** Pure function. A maker for a straight run of `length` world units. @example line(1)({x: 0, y: 0, z: 0, yaw: 0, depth: 0}).tiles.length // 3 */
export const line = length => pose => lineSegment(pose, length, STEP);

/**
 * Pure function. A maker for an arc: `degrees` of turn (positive = toward increasing yaw, a left turn seen from above with
 * east to the right) on a circle of `radius`.
 *
 * @example arc(90, 2)({x: 0, y: 0, z: 0, yaw: 0, depth: 0}).ends[0].yaw.toFixed(1) // "1.5"
 */
export const arc = (degrees, radius) => pose => arcSegment(pose, Math.abs(degrees) * DEGREES * radius, Math.sign(degrees) / radius, STEP);

/** Pure function. A maker for a fork: trunk, then `branches` chains (see forkSegment). @example split(2, 35, 10)({x: 0, y: 0, z: 0, yaw: 0, depth: 0}).ends.length // 2 */
export const split = (branches, degrees, length) => pose => forkSegment(pose, {branches, angle: degrees * DEGREES, length, step: STEP, k: 1});

/** Pure function. Step platforms from the pose's height: heights `y + sign * j * RISE`, j = 0..steps. */
const flight = (y, steps, sign) => Array.from({length: steps + 1}, (_, j) => ({top: y + sign * j * RISE, tiles: TILES_PER_STEP}));

/** Pure function. A maker for stairs up (`up`) or down, `steps` steps. @example stairs(3, true)({x: 0, y: 0, z: 0, yaw: 0, depth: 0}).ends[0].y.toFixed(2) // "0.60" */
export const stairs = (steps, up) => pose => platformsSegment(pose, flight(pose.y, steps, up ? 1 : -1), STEP, 1);

/** Pure function. A maker for a bridge: `steps` up, a deck of `deckTiles` tiles on pillars, `steps` down. */
export const bridge = (steps, deckTiles) => pose => {
  const up = flight(pose.y, steps - 1, 1).slice(0, steps), top = pose.y + steps * RISE;
  return platformsSegment(pose, [...up, {top, tiles: deckTiles, deck: true}, ...up.slice().reverse()], STEP, 1);
};

/** Pure function. A maker for a spiral that starts on the pose and turns left, inward, `turns` turns, outer radius `radius`. */
export const spiral = (radius, turns) => pose => {
  const [cx, cz] = [pose.x + radius * Math.cos(pose.yaw), pose.z - radius * Math.sin(pose.yaw)];
  return spiralSegment([cx, cz], [pose.x, pose.z], turns, true, pose.y, STEP, 1, pose.depth);
};

/** Pure function. A maker for a chain along a freehand-style polyline (smoothed), starting at the pose. */
export const along = points => pose => polylineSegment(smoothPath([[pose.x, pose.z], ...points], STEP), pose.y, STEP, pose.depth);

/**
 * Pure function. Joins segments into one: all tiles and statics, the ends of the last one.
 *
 * @example join({tiles: [1], statics: [], ends: [1]}, {tiles: [2], statics: [], ends: [2]}).tiles // [1, 2]
 */
export const join = (...segments) => ({tiles: segments.flatMap(s => s.tiles), statics: segments.flatMap(s => s.statics), ends: segments.at(-1).ends});

/** Pure function. Runs makers one after another, each starting one tile after the previous one's first end. */
export function chain(start, ...makers) {
  const parts = [];
  let pose = start;
  for (const make of makers) { const part = make(pose); parts.push(part); pose = after(part.ends[0]); }
  return join(...parts);
}

/** Pure function. Continues every open end of `segment` with the maker at the same index; returns everything joined. */
export function branches(segment, ...makers) {
  const parts = segment.ends.map((end, i) => makers[i](after(end)));
  return {tiles: [...segment.tiles, ...parts.flatMap(p => p.tiles)], statics: [...segment.statics, ...parts.flatMap(p => p.statics)], ends: parts.flatMap(p => p.ends)};
}

/**
 * Pure function. A binary tree of forks: a fork of `length`, then each branch end grows a tree of `shrink` times the length.
 *
 * @example tree({x: 0, y: 0, z: 0, yaw: 0, depth: 0}, 6, 2, 30 * Math.PI / 180, 0.8).ends.length // 4
 */
export function tree(pose, length, levels, angle, shrink) {
  const fork = forkSegment(pose, {branches: 2, angle, length, step: STEP, k: 1});
  if (levels <= 1 || length * shrink < MIN_FORK_LENGTH) return fork;
  return branches(fork, ...fork.ends.map(() => next => tree(next, length * shrink, levels - 1, angle, shrink)));
}

/** Command. A dominoes item with a fresh id from a segment (reads the clock through uid). */
const district = (name, palette, pattern, segment) => ({id: uid(), ...dominoItem(name, segment, {k: 1, palette, pattern})});

/** Command. An item with a fresh id. */
const withId = item => ({id: uid(), ...item});

// ---------------------------------------------------------------------------------------------- demo layouts

/** Rainbow spiral: a short run-in, then 6.5 turns inward. */
function buildSpiral() {
  const start = poseAt([9.5, RUN_IN_TILES * STEP], 0, NORTH);
  const seg = chain(start, line((RUN_IN_TILES - 1) * STEP), spiral(9.5, 6.5));
  return [district("Rainbow spiral", "rainbow", "gradient", seg)];
}

/** Pure function. A picture wall centred on x = 0 (columns run toward -x), facing +z, its lead tile at z = `startZ`. */
const centredWall = (picture, startZ) => wallSegment(picture, poseAt([(picture.cols - 1) * wallExtent(picture, 1, STEP).pitch / 2, startZ], 0, SOUTH), 1, STEP);

/** The penguin picture wall: the lead tile is at the lower left, the picture lies in the far half. */
function buildPenguin() {
  const picture = PICTURES.find(p => p.id === "penguin");
  return [district("Penguin picture", "mono", "solid", centredWall(picture, PENGUIN_START_Z))];
}

/** Domino city: harbour trunk, two forks, a bridge, a ring, a spiral garden, stairs and a forest. */
function buildCity() {
  const lead = poseAt([-50, 0], 0, EAST);
  const harbor = chain(lead, line(26), split(2, 38, 10));                              // ends: [south, north]
  const [south, north] = harbor.ends;
  const oldTown = chain(after(north), arc(-38, 6), line(4), bridge(7, 14), line(3), arc(40, 8), line(4), split(2, 30, 12));
  const plaza = chain(after(oldTown.ends[0]), line(5), arc(-300, 7));
  const garden = chain(after(oldTown.ends[1]), line(10), spiral(11, 7));
  const newTown = chain(after(south), arc(38, 6), line(6), arc(-30, 8), line(3), split(2, 30, 12));
  const forest = chain(after(newTown.ends[0]), line(4), pose => tree(pose, 30, 7, 50 * DEGREES, 0.62));
  const terrace = chain(after(newTown.ends[1]), line(8), stairs(5, true));
  return [
    district("Harbor", "ocean", "gradient", harbor),
    district("Old Town", "sunset", "gradient", oldTown),
    district("Plaza", "candy", "bands", plaza),
    district("Garden", "forest", "gradient", garden),
    district("New Town", "neon", "alternate", newTown),
    district("Terrace", "ocean", "bands", terrace),
    district("Forest", "forest", "gradient", forest),
  ];
}

/** Pure function. A gesture dragged from `from` toward `heading` (a yaw) on the ground, for buildPiece. */
const gestureToward = (from, heading) => ({a: from, b: [from[0] + Math.sin(heading), from[1] + Math.cos(heading)], path: null, y: 0});

/** Pure function. The point `distance` ahead of pose `end` along its yaw. */
const aheadOf = (end, distance) => [end.x + Math.sin(end.yaw) * distance, end.z + Math.cos(end.yaw) * distance];

/** Pure function. A big hammer tile after a chain's last tile, then a bell ahead of it: the hammer falls onto the bell hard enough to ring it. */
const hammerAndBell = end => {
  const hammerAt = aheadOf(end, HAMMER_GAP * HAMMER_K * 0.5 + 0.25);
  const hammer = buildPiece("domino", gestureToward(hammerAt, end.yaw), {k: HAMMER_K}).items[0];
  const bell = buildPiece("bell", gestureToward(aheadOf({...end, x: hammerAt[0], z: hammerAt[1]}, BELL_REACH), end.yaw), {k: 1}).items[0];
  return [hammer, bell];
};

/**
 * Rube Goldberg run: a ball rolls down a ramp onto chain A (curve, small stairs hill, split). The east branch rings bell 1,
 * the west branch winds into a ring. A pendulum, released by Start at the same time, knocks chain B (curve) onto bell 2.
 * Nothing needs a push: Start releases the ball and the pendulum.
 */
function buildRube() {
  const [rampBody, ball] = buildPiece("ramp", gestureToward([RAMP_TOP_X, RAMP_Z], EAST), {k: 1, p1: RAMP_HEIGHT}).items;
  const a = chain(poseAt([RAMP_TOP_X + rampRun(RAMP_HEIGHT) + RAMP_GAP, RAMP_Z], 0, EAST), line(14), arc(-90, 5), line(6), stairs(4, true), stairs(4, false), line(3), split(2, 40, 12));
  const [west, east] = a.ends;
  const toBell = chain(after(east), arc(50, 6), line(16));
  const loop = chain(after(west), arc(-30, 5), arc(300, 4));
  const pivot = [30, 4];
  const b = chain(poseAt([pivot[0] - BOB_TO_FIRST_TILE, pivot[1]], 0, WEST), line(8), arc(-90, 5), line(10));
  return [
    district("Ball run", "rainbow", "gradient", join(a, toBell)),
    district("Side loop", "candy", "bands", loop),
    district("Pendulum run", "neon", "gradient", b),
    withId(rampBody), withId(ball),
    ...buildPiece("pendulum", gestureToward(pivot, EAST), {k: 1}).items.map(withId),
    ...hammerAndBell(toBell.ends[0]).map(withId),
    ...hammerAndBell(b.ends[0]).map(withId),
  ];
}

/** Stress field: a 76 x 68 fractal picture wall, 6700+ tiles that all start from the push on the first trunk tile. */
function buildStress() {
  const picture = makeFractal(STRESS_COLS, STRESS_ROWS);
  return [district("Fractal wall", "mono", "solid", centredWall(picture, -STRESS_ROWS))];
}

/**
 * Pure function. Polyline of nested rings round the origin: ring i is a circle of radius `radii[i]`; over the last `HOP_ANGLE`
 * of each lap the radius slides smoothly to the next ring's radius, so the chain is one continuous curve.
 *
 * @example ringPolyline([4, 3], 0, 0.5)[0] // [4, 0]
 */
export function ringPolyline(radii, startAngle, hopAngle) {
  const smooth = t => t * t * (3 - 2 * t), points = [];
  radii.forEach((radius, lap) => {
    const last = lap === radii.length - 1, samples = Math.ceil(2 * Math.PI * radius / RING_SAMPLE);
    for (let i = 0; i <= samples; i++) {
      const turn = 2 * Math.PI * i / samples, hop = Math.max(0, (turn - (2 * Math.PI - hopAngle)) / hopAngle);
      const r = last ? radius : radius + (radii[lap + 1] - radius) * smooth(Math.min(1, hop));
      const angle = startAngle + 2 * Math.PI * lap + turn;
      if (!last || turn < 2 * Math.PI - RING_END_GAP / radius) points.push([r * Math.cos(angle), r * Math.sin(angle)]);
    }
  });
  return points;
}

/** Nested circles: eight rings, each joined to the next by a slide inward; a run-in feeds the first ring. */
function buildRing() {
  const radii = Array.from({length: RING_COUNT}, (_, i) => RING_OUTER - i * RING_PITCH);
  const start = -Math.PI / 2;                                                               // the first tile is on the north point, heading east
  const poly = ringPolyline(radii, start, RING_HOP_ANGLE);
  const runIn = poseAt([-RUN_IN_TILES * STEP, -RING_OUTER], 0, EAST);
  const seg = chain(runIn, line((RUN_IN_TILES - 1) * STEP), pose => polylineSegment(smoothPath(poly, STEP), 0, STEP, pose.depth));
  return [district("Nested rings", "candy", "bands", seg)];
}

/** Pure function. A maker for a sine-wave lane: `amplitude` and `wavelength` in world units, swinging to `side` (+1 toward +z) first. */
const sineLane = (side, amplitude, wavelength, length) => pose => {
  const omega = 2 * Math.PI / wavelength, from = pose.x + WAVE_BLEND, centre = pose.z + side * amplitude;
  const points = Array.from({length: Math.ceil((length - WAVE_BLEND) / STEP) + 1}, (_, i) => [from + i * STEP, centre + side * amplitude * Math.sin(omega * i * STEP)]);
  return along(points)(pose);
};

/** Sine wave: a run-in, a fork, then two mirrored sine lanes. */
function buildWave() {
  const fork = chain(poseAt([-44, 0], 0, EAST), line(8), split(2, 38, 8));
  const [south, north] = fork.ends;
  const lane = (end, side) => chain(after(end), sineLane(side, WAVE_AMPLITUDE, WAVE_LENGTH, WAVE_RUN));
  return [district("Run-in", "ocean", "gradient", fork), district("South wave", "ocean", "gradient", lane(south, 1)), district("North wave", "neon", "gradient", lane(north, -1))];
}

/** The built-in demos, in menu order. Cameras look at the whole layout from the side the chain starts on. */
export const DEMOS = [
  {id: "spiral", name: "Rainbow Spiral", blurb: "One push sends a rainbow round a 450-tile spiral.", camera: {position: [0, 20, 19], target: [0, 0, 1]}, build: buildSpiral},
  {id: "penguin", name: "Penguin Reveal", blurb: "A wave sweeps across 1,300 tiles and paints a penguin.", camera: {position: [0, 32, -30], target: [0, 0, -2]}, build: buildPenguin},
  {id: "city", name: "Domino City", blurb: "Bridges, stairs, forks, a ring and a forest, all from one push.", camera: {position: [14, 120, 125], target: [14, 0, 20]}, build: buildCity},
  {id: "rube", name: "Rube Goldberg Run", blurb: "A ball rolls down a ramp, a pendulum swings, and two bells ring.", camera: {position: [-5, 50, 60], target: [-5, 0, 18]}, build: buildRube},
  {id: "stress", name: "Stress Field", blurb: "6,700 tiles fall in a fractal wall from a single push.", camera: {position: [0, 58, -92], target: [0, 0, -36]}, build: buildStress},
  {id: "ring", name: "Nested Rings", blurb: "One chain winds through five nested circles.", camera: {position: [0, 30, 26], target: [0, 0, 0]}, build: buildRing},
  {id: "wave", name: "Sine Wave", blurb: "A fork sends two mirrored sine waves across the floor.", camera: {position: [14, 45, 55], target: [14, 0, 0]}, build: buildWave},
];
