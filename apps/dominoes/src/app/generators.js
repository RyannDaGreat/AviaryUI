/**
 * Tool generators: turn a gesture (a drag, a freehand path) into dominoes items. Everything here is pure; the UI adds ids.
 *
 * Layers: (1) polyline maths (`resample`, `smoothPath`); (2) segments (`lineSegment`, `arcSegment`, `platformsSegment`,
 * `forkSegment`, `spiralSegment`, `wallSegment`) that take a start pose and return `{tiles, statics, ends}`;
 * (3) `buildPiece(tool, gesture, options)`, the one entry point of the UI. Demos (demos.js) chain segments with `ahead`.
 *
 * A pose is `{x, y, z, yaw, depth}`: tile centre x,z; y = the tile's BASE height; yaw = falls toward (sin yaw, cos yaw);
 * depth = the tile's index along its chain from the root (colours run along depth).
 */
import {DOMINO, DEFAULT_SPACING} from "./constants.js";
import {colorAt} from "./colors.js";

const EPS = 1e-9;
const DEGREES = Math.PI / 180;
const NEUTRAL = 0xf4f6f8;                 // tile body/face of the picture wall and its feeder: plain, so the picture colours stand out
const DEFAULT_PALETTE = "rainbow", DEFAULT_PATTERN = "gradient";
const COORD_DIGITS = 1e4;                 // positions and yaws are stored rounded to 1e-4: smaller files, no visible change

const BEND_FULL_TURN = 4;                 // sagitta s of a chord c: the arc turns 4 * atan(2s / c) in total (a semicircle at s = c / 2)
const TURN_CLEARANCE = 1.1;               // safety factor on the geometric smallest turning radius (see minTurnRadius)
const SPIRAL_CORE = 1.5;                  // the spiral's innermost radius, times tile height * k
const SPIRAL_PITCH = 1.15;                // smallest gap between turns, times tile height * k (neighbouring turns must not touch)
const SPIRAL_SAMPLES_PER_STEP = 4;        // dense polyline points per tile step before resampling: keeps the curve smooth
const RING_GAP_SLOTS = 2;                 // a closed ring ends this many spacings short of its first tile (one empty slot)
const FULL_CIRCLE = 360;

const TRUNK_TILES = 3;                    // the split's single chain before it forks
const SUBFORK_RUN = 3;                    // tiles in a row between a fork and the next fork of a three-or-more-way fan
const WALL_GAP = 0.02;                    // clearance between neighbouring chains of the picture wall, times k
const WALL_FEED_ANGLE = 55 * DEGREES;     // the feeder trunk's heading, measured from the rows; headless sim: hands over reliably up to ~55 degrees, not beyond 60
const WALL_HANDOVER = 0.47;               // distance from a trunk tile to its row's first tile, times tile height; sim: reliable between 0.4 and 0.55 (farther misses)
const WALL_RUNUP_STEP = 0.75;             // widest spacing of the plain run-up tiles in the rows (times tile height): fewer tiles, still inside the sim's reliable 0.3 to 0.9
const FORK_MARGIN = 1.15;                // neighbouring branches' first tiles are at least this many tile widths apart

const STAIR_RISE_PER_STEP = 0.4;          // height of one step as a fraction of the tile spacing; headless sim: a tile falling uphill misses the next one
const STAIR_RISE_MAX = 0.25;              // ... and above this height (times k) at wide spacings (sim: 0.3 fails at spacing 0.9)
const STAIR_TILES = 3;                    // tiles on each step: a whole number of spacings, so every step is the same depth
const PLATFORM_WIDTH = 1.5;               // step/deck width across the chain, times k
const DECK_THICKNESS = 0.25;              // bridge deck slab thickness, times k
const PILLAR_WIDTH = 0.2, PILLAR_SPAN = 3;  // bridge pillar square size and largest distance between pillar rows, times k
const STEP_COLOR = 0xb8bcc4, DECK_COLOR = 0x9aa1ad, PILLAR_COLOR = 0x7c8491, RAMP_COLOR = 0xc9a36b, RAIL_COLOR = 0x8a6d44;

const RAMP_PITCH = 22 * DEGREES;          // slope angle: fast enough to knock tiles over, gentle enough that the ball never leaves it
const RAMP_THICKNESS = 0.3, RAMP_RAIL_HEIGHT = 0.3, RAMP_RAIL_WIDTH = 0.12;  // times k
const RAMP_BALL_RADIUS = 0.6;             // times k
const RAMP_BALL_CLEARANCE = 0.01;         // the ball starts this high above the slope so it never starts inside it
const RAMP_POST_SPANS = [0.1, 0.5];       // support posts under the slab at these fractions of the run, counted from the top

const PENDULUM_BOB = 0.35, PENDULUM_CLEARANCE = 0.5;  // bob radius; lowest point of the bob above the surface
const BALL_COLOR = 0xff9d2e, BOB_COLOR = 0x3e63dd, BELL_COLOR = 0xf5c518;

/** Each tool's two numbers: short label and default value. */
export const TOOL_PARAMS = {
  domino: {}, line: {}, path: {}, wall: {}, bell: {},
  curve: {p1: {label: "BEND", value: 0.3}},
  spiral: {p1: {label: "TURNS", value: 2.5}, p2: {label: "DIR", value: 1}},
  circle: {p1: {label: "ARC", value: FULL_CIRCLE}},
  split: {p1: {label: "BRANCH", value: 2}, p2: {label: "ANGLE", value: 35}},
  stairs: {p1: {label: "STEPS", value: 5}, p2: {label: "DIR", value: 1}},
  bridge: {p1: {label: "RISE", value: 3}},
  ball: {p1: {label: "RADIUS", value: 0.4}},
  ramp: {p1: {label: "HEIGHT", value: 2}},
  pendulum: {p1: {label: "LENGTH", value: 3}, p2: {label: "ANGLE", value: 55}},
};

/** Tools that need the drag end `b` (the others accept b = null and use a default direction). */
export const TOOL_NEEDS_DRAG = new Set(["line", "curve", "spiral", "circle", "split", "stairs", "bridge", "ramp"]);

// ---------------------------------------------------------------------------------------------------- small maths

/** Pure function. Rounds to COORD_DIGITS. @example round4(1.234567) // 1.2346 */
export const round4 = v => Math.round(v * COORD_DIGITS) / COORD_DIGITS;

/** Pure function. Centre-to-centre distance of neighbouring tiles. @example tileStep(2, 0.5) // 1 */
export const tileStep = (k, spacing = DEFAULT_SPACING) => spacing * k * DOMINO.height;

/** Pure function. Yaw whose fall direction points from a to b ([x, z] points). @example headingOf([0, 0], [1, 0]).toFixed(4) // "1.5708" */
export const headingOf = ([ax, az], [bx, bz]) => Math.atan2(bx - ax, bz - az);

/** Pure function. Distance of two [x, z] points. @example dist([0, 0], [3, 4]) // 5 */
export const dist = ([ax, az], [bx, bz]) => Math.hypot(bx - ax, bz - az);

/** Pure function. Unit fall direction [x, z] of a yaw. @example forward(0) // [0, 1] */
export const forward = yaw => [Math.sin(yaw), Math.cos(yaw)];

/**
 * Pure function. Next free slot of a chain: `distance` further along the pose's heading, one depth deeper.
 *
 * @example ahead({x: 0, y: 0, z: 0, yaw: 0, depth: 4}, 0.5) // {x: 0, y: 0, z: 0.5, yaw: 0, depth: 5}
 */
export function ahead(pose, distance) {
  const [fx, fz] = forward(pose.yaw);
  return {...pose, x: pose.x + fx * distance, z: pose.z + fz * distance, depth: pose.depth + 1};
}

/** Pure function. A start pose on the ground: `{x, y, z, yaw, depth: 0}`. @example poseAt([1, 2], 0.5, 0) // {x: 1, y: 0.5, z: 2, yaw: 0, depth: 0} */
export const poseAt = ([x, z], y, yaw) => ({x, y, z, yaw, depth: 0});

/**
 * Pure function. Height of one stair step for a tile spacing `step` and scale `k`: small enough that a tile falling
 * uphill still reaches the next one (tested in the headless sim for spacings 0.3 to 0.9).
 *
 * @example stairRise(0.5, 1) // 0.2
 * @example stairRise(1.3, 2.6) // 0.52
 */
export const stairRise = (step, k) => Math.min(STAIR_RISE_PER_STEP * step, STAIR_RISE_MAX * k);

/**
 * Pure function. Smallest radius a chain can turn on before the inner corners of neighbouring tiles overlap:
 * neighbours `step` apart on a circle of radius R are `step * (R - width / 2) / R` apart at the inner edge, which must stay above the tile thickness.
 * (Sim: rings down to this radius topple completely.)
 *
 * @example minTurnRadius(1, 0.5).toFixed(2) // "0.40"
 * @example minTurnRadius(1, 0.16) // Infinity
 */
export function minTurnRadius(k, step) {
  const room = step - DOMINO.thickness * k;
  return room <= 0 ? Infinity : TURN_CLEARANCE * (DOMINO.width * k / 2) * step / room;
}

// ------------------------------------------------------------------------------------------------ polylines

/**
 * Pure function. Even arc-length points along a polyline, with the yaw of the local tangent (central difference of the
 * result, so tiles never point along a corner's wrong side). The first point is the polyline's start; the last is at most `step` short of its end.
 *
 * @param {number[][]} polyline - [[x, z], ...]
 * @param {number} step - distance between consecutive points
 * @returns {{x: number, z: number, yaw: number}[]} empty for an empty polyline
 *
 * @example resample([[0, 0], [0, 2]], 0.5).map(p => p.z) // [0, 0.5, 1, 1.5, 2]
 * @example resample([[0, 0], [2, 0]], 1)[1] // {x: 1, z: 0, yaw: Math.PI / 2}
 */
export function resample(polyline, step) {
  if (!polyline.length) return [];
  const points = [polyline[0]];
  let carried = 0, next = step;  // arc length walked so far, and where the next point goes
  for (let i = 1; i < polyline.length; i++) {
    const [[ax, az], [bx, bz]] = [polyline[i - 1], polyline[i]], length = Math.hypot(bx - ax, bz - az);
    while (next <= carried + length + EPS) {
      const t = length < EPS ? 0 : (next - carried) / length;
      points.push([ax + (bx - ax) * t, az + (bz - az) * t]);
      next += step;
    }
    carried += length;
  }
  return points.map(([x, z], i) => {
    const [px, pz] = points[Math.max(0, i - 1)], [nx, nz] = points[Math.min(points.length - 1, i + 1)];
    return {x, z, yaw: points.length > 1 ? Math.atan2(nx - px, nz - pz) : 0};
  });
}

/**
 * Pure function. Smooths a jittery freehand polyline: resample evenly, average each point with its neighbours
 * ([1, 2, 1] kernel, twice, ends fixed), resample again (smoothing shortens the path a little).
 *
 * @param {number[][]} polyline - [[x, z], ...]
 * @param {number} step - tile spacing
 * @returns {number[][]} [[x, z], ...] smoothed polyline
 *
 * @example Math.max(...smoothPath([[0, 0], [0.5, 0.1], [1, -0.1], [1.5, 0.1], [2, 0]], 0.5).map(p => Math.abs(p[1]))) < 0.05 // true
 */
export function smoothPath(polyline, step) {
  const blur = pts => pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) return p;
    return [0, 1].map(axis => (pts[i - 1][axis] + 2 * p[axis] + pts[i + 1][axis]) / 4);
  });
  const even = resample(polyline, step).map(p => [p.x, p.z]);
  return blur(blur(even));
}

/**
 * Pure function. Drops chain points that land on top of an earlier, non-neighbouring one (a freehand path crossing
 * itself). Overlapping rigid bodies would be thrown apart by the solver, which is a real physics limit, so the
 * overlapping points are removed instead; the chain gets a gap there.
 *
 * @param {{x: number, z: number}[]} points - in chain order, evenly spaced by `step`
 * @param {number} minDistance - closest allowed distance between non-neighbours
 * @param {number} step - chain spacing, to know which points are neighbours
 * @returns {{x: number, z: number}[]}
 *
 * @example dropSelfOverlap([{x: 0, z: 0}, {x: 0, z: 1}, {x: 0, z: 2}, {x: 0.1, z: 0.1}], 0.5, 1).length // 3
 */
export function dropSelfOverlap(points, minDistance, step) {
  const kept = [], neighbours = Math.ceil(minDistance / step) + 1;
  for (const p of points) {
    const clash = kept.some((q, i) => kept.length - i > neighbours && Math.hypot(p.x - q.x, p.z - q.z) < minDistance);
    if (!clash) kept.push(p);
  }
  return kept;
}

// ------------------------------------------------------------------------------------------------ segments

/** Pure function. A tile at a position, with the colour-run index `depth`. */
const tile = (x, y, z, yaw, depth, extra = {}) => ({x, y, z, yaw, depth, ...extra});

/** Pure function. Segment result for a tile list: `ends` are the poses the chain continues from. @example chainOf([]).ends // [] */
export const chainOf = (tiles, statics = []) => ({tiles, statics, ends: tiles.length ? [tiles[tiles.length - 1]] : []});

/**
 * Pure function. Tiles along an arc of constant curvature, the first tile ON `pose`, evenly spaced by `step`.
 *
 * @param {object} pose - start pose
 * @param {number} length - arc length (the last tile is at most `step` short of it)
 * @param {number} curvature - signed 1 / radius; positive turns toward increasing yaw; 0 is a straight line
 * @param {number} step - centre-to-centre spacing
 * @returns {{tiles: object[], statics: object[], ends: object[]}}
 *
 * @example arcSegment({x: 0, y: 0, z: 0, yaw: 0, depth: 0}, 3, 0, 1).tiles.map(t => t.z) // [0, 1, 2, 3]
 * @example (({x, z, yaw}) => [+x.toFixed(3), +z.toFixed(3), +yaw.toFixed(3)])(arcSegment({x: 0, y: 0, z: 0, yaw: 0, depth: 0}, Math.PI, 0.5, Math.PI).ends[0]) // [2, 2, 1.571]
 */
export function arcSegment(pose, length, curvature, step) {
  const count = Math.floor(length / step + EPS) + 1, straight = Math.abs(curvature) < EPS;
  const [fx, fz] = forward(pose.yaw);
  const at = i => {
    const t = i * step, yaw = pose.yaw + curvature * t;
    if (straight) return tile(pose.x + fx * t, pose.y, pose.z + fz * t, pose.yaw, pose.depth + i);
    return tile(pose.x + (Math.cos(pose.yaw) - Math.cos(yaw)) / curvature, pose.y, pose.z + (Math.sin(yaw) - Math.sin(pose.yaw)) / curvature, yaw, pose.depth + i);
  };
  return chainOf(Array.from({length: count}, (_, i) => at(i)));
}

/** Pure function. Straight tiles: `arcSegment` with no curvature. @example lineSegment({x: 0, y: 0, z: 0, yaw: 0, depth: 0}, 1, 0.5).tiles.length // 3 */
export const lineSegment = (pose, length, step) => arcSegment(pose, length, 0, step);

/**
 * Pure function. Tiles along a polyline (resampled evenly), first tile at its start, each facing along the local tangent.
 *
 * @param {number[][]} polyline - [[x, z], ...]
 * @param {number} y - base height of the tiles
 * @param {number} step - spacing
 * @param {number} depth - depth of the first tile
 * @returns {{tiles: object[], statics: object[], ends: object[]}}
 *
 * @example polylineSegment([[0, 0], [1, 0]], 0, 0.5, 0).tiles.map(t => t.x) // [0, 0.5, 1]
 */
export function polylineSegment(polyline, y, step, depth = 0) {
  return chainOf(resample(polyline, step).map((p, i) => tile(p.x, y, p.z, p.yaw, depth + i)));
}

/**
 * Pure function. A chain over a row of platforms (stairs, decks) along the pose's heading. Each platform is
 * `{top, tiles, deck}`: the surface height its tiles stand on, how many tiles it holds, and whether it is a slab on
 * pillars (deck) or a solid block from the floor (step). Blocks with no height (top <= 0) are skipped: the tiles stand on the floor.
 *
 * @param {object} pose - first tile (its y is ignored: each platform sets its own)
 * @param {{top: number, tiles: number, deck?: boolean}[]} platforms
 * @param {number} step - spacing
 * @param {number} k - tile scale (sizes the blocks)
 * @returns {{tiles: object[], statics: number[][], ends: object[]}} statics in the dominoes-item static format
 *
 * @example platformsSegment({x: 0, y: 0, z: 0, yaw: 0, depth: 0}, [{top: 0, tiles: 2}, {top: 0.4, tiles: 2}], 0.5, 1).tiles.map(t => [t.z, t.y]) // [[0, 0], [0.5, 0], [1, 0.4], [1.5, 0.4]]
 */
export function platformsSegment(pose, platforms, step, k) {
  const [fx, fz] = forward(pose.yaw), tiles = [], statics = [];
  let used = 0;
  for (const platform of platforms) {
    const top = Math.max(platform.top, 0), from = used * step - step / 2, length = platform.tiles * step;  // a block starts half a step before its first tile
    for (let i = 0; i < platform.tiles; i++) tiles.push(tile(pose.x + fx * (used + i) * step, top, pose.z + fz * (used + i) * step, pose.yaw, pose.depth + used + i));
    statics.push(...platformStatics(pose, from, length, top, platform.deck, k));
    used += platform.tiles;
  }
  return chainOf(tiles, statics);
}

/** Pure function. Static boxes of one platform: a solid block, or a thin slab on two rows of pillars. */
function platformStatics(pose, from, length, top, deck, k) {
  if (top <= EPS) return [];
  const [fx, fz] = forward(pose.yaw), [sx, sz] = [Math.cos(pose.yaw), -Math.sin(pose.yaw)];  // along the chain, across the chain
  const width = PLATFORM_WIDTH * k, at = (along, across) => [pose.x + fx * along + sx * across, pose.z + fz * along + sz * across];
  const [cx, cz] = at(from + length / 2, 0);
  if (!deck) return [[cx, top / 2, cz, width, top, length, pose.yaw, 0, STEP_COLOR]];
  const slab = DECK_THICKNESS * k, post = PILLAR_WIDTH * k, legHeight = top - slab;
  const rows = Math.max(2, Math.ceil(length / (PILLAR_SPAN * k)) + 1);
  const pillars = legHeight <= EPS ? [] : Array.from({length: rows}, (_, r) => {
    const along = from + post + (length - 2 * post) * r / (rows - 1);
    return [-1, 1].map(side => { const [px, pz] = at(along, side * (width / 2 - post)); return [px, legHeight / 2, pz, post, legHeight, post, pose.yaw, 0, PILLAR_COLOR]; });
  }).flat();
  return [[cx, top - slab / 2, cz, width, slab, length, pose.yaw, 0, DECK_COLOR], ...pillars];
}

/**
 * Pure function. The tiles that follow `root` when it forks into `branches` chains. Two branches leave at +-angle from
 * the root heading, their first tiles `reach` away (far enough apart not to overlap). More branches fork again: the
 * halves split after SUBFORK_RUN straight tiles, so their inner grandchildren run side by side instead of crossing.
 * Headless sim: one tile reliably starts only two neighbours, so a three-way fan is built as nested two-way forks.
 *
 * @param {object} root - the tile that falls onto the branches (not included in the result)
 * @param {{branches: number, angle: number, length: number, step: number, k: number}} fork - length: distance still to cover from root
 * @returns {{tiles: object[], ends: object[]}} ends = last tile of every branch
 *
 * @example fanTiles({x: 0, y: 0, z: 0, yaw: 0, depth: 0}, {branches: 2, angle: 0.6, length: 4, step: 0.5, k: 1}).ends.map(e => +e.yaw.toFixed(1)) // [-0.6, 0.6]
 * @example fanTiles({x: 0, y: 0, z: 0, yaw: 0, depth: 0}, {branches: 2, angle: 0, length: 4, step: 0.5, k: 1}).ends.length // 1 (no spread: one straight line)
 */
export function fanTiles(root, {branches, angle, length, step, k}) {
  if (branches <= 1 || Math.abs(Math.sin(angle)) < EPS) { const line = arcSegment(ahead(root, step), length - step, 0, step); return {tiles: line.tiles, ends: line.ends}; }  // an angle of 0 or 180 degrees keeps every branch on the trunk's line (the clearing distance below would divide by zero)
  const reach = Math.max(step, (DOMINO.width * k * FORK_MARGIN) / (2 * Math.sin(angle)));        // first-tile distance that clears the other branch
  const lower = Math.ceil(branches / 2), counts = [lower, branches - lower], tiles = [], ends = [];
  counts.forEach((count, side) => {
    const yaw = root.yaw + (side ? angle : -angle), [fx, fz] = forward(yaw);
    const first = {...root, x: root.x + fx * reach, z: root.z + fz * reach, yaw, depth: root.depth + 1};
    const left = Math.max(0, length - reach);                                                    // a too-short fork still places each branch's first tile
    if (count === 1) { const line = arcSegment(first, left, 0, step); tiles.push(...line.tiles); ends.push(...line.ends); return; }
    const run = arcSegment(first, SUBFORK_RUN * step, 0, step), sub = fanTiles(run.ends[0], {branches: count, angle, length: left - SUBFORK_RUN * step, step, k});
    tiles.push(...run.tiles, ...sub.tiles); ends.push(...sub.ends);
  });
  return {tiles, ends};
}

/**
 * Pure function. A fork: TRUNK_TILES tiles in a row, then `branches` chains (see `fanTiles`) fanning out around the trunk heading.
 *
 * @param {object} pose - first trunk tile
 * @param {{branches: number, angle: number, length: number, step: number, k: number}} fork - angle in radians; length = whole fork length
 * @returns {{tiles: object[], statics: object[], ends: object[]}} ends = last tile of every branch
 *
 * @example forkSegment({x: 0, y: 0, z: 0, yaw: 0, depth: 0}, {branches: 2, angle: 0.6, length: 4, step: 0.5, k: 1}).tiles.length // 13
 */
export function forkSegment(pose, fork) {
  const trunk = arcSegment(pose, (TRUNK_TILES - 1) * fork.step, 0, fork.step);
  const fan = fanTiles(trunk.ends[0], {...fork, length: fork.length - (TRUNK_TILES - 1) * fork.step});
  return {tiles: [...trunk.tiles, ...fan.tiles], statics: [], ends: fan.ends};
}


/**
 * Pure function. The radius range and pitch of a spiral that fits `outer` radius and `turns` turns: the inner radius is
 * fixed by the tile size, and when the turns would squeeze closer than SPIRAL_PITCH the number of turns is reduced.
 *
 * @example spiralShape(10, 2.5, 1) // {inner: 1.5, turns: 2.5, pitch: 3.4}
 * @example spiralShape(5, 10, 1).turns.toFixed(2) // "3.04"
 */
export function spiralShape(outer, turns, k) {
  const inner = SPIRAL_CORE * k * DOMINO.height, minPitch = SPIRAL_PITCH * k * DOMINO.height;
  const span = outer - inner;
  if (span <= 0) return {inner, turns: 0, pitch: minPitch};
  return span / turns >= minPitch ? {inner, turns, pitch: span / turns} : {inner, turns: span / minPitch, pitch: minPitch};
}

/**
 * Pure function. Polyline of an Archimedean spiral round `center`: radius `from` shrinking by `pitch` per turn over `turns`,
 * starting on the ray toward `start`. Dense (several points per tile step) so resampling stays smooth.
 *
 * @example spiralPolyline([0, 0], [4, 0], 4, 2, 1, 1, 0.5).length > 50 // true
 */
export function spiralPolyline(center, start, from, pitch, turns, step) {
  const [ux, uz] = [(start[0] - center[0]) / from, (start[1] - center[1]) / from], y0 = Math.atan2(uz, -ux);  // the heading that puts the start point at angle 0
  const total = turns * 2 * Math.PI, samples = Math.max(2, Math.ceil(total * from * SPIRAL_SAMPLES_PER_STEP / step));
  return Array.from({length: samples + 1}, (_, i) => {
    const phi = total * i / samples, r = from - pitch * phi / (2 * Math.PI);
    return [center[0] - r * Math.cos(y0 + phi), center[1] + r * Math.sin(y0 + phi)];
  });
}

/**
 * Pure function. A spiral chain: outer radius |start - center|, tiles evenly spaced; `inward` chains run from the outside in.
 * If the radius cannot hold the requested turns (neighbouring turns must stay SPIRAL_PITCH apart), it uses fewer turns.
 * `depth` is the colour-run index of the first tile (continue a chain that came before).
 *
 * @example spiralSegment([0, 0], [10, 0], 2.5, true, 0, 0.5, 1).tiles.length > 100 // true
 */
export function spiralSegment(center, start, turns, inward, y, step, k, depth = 0) {
  const outer = dist(center, start), shape = spiralShape(outer, turns, k);
  if (shape.turns <= 0) return chainOf([]);
  const poly = spiralPolyline(center, start, outer, shape.pitch, shape.turns, step);
  return polylineSegment(inward ? poly : poly.reverse(), y, step, depth);
}

// ------------------------------------------------------------------------------------------------ the wall

/**
 * Pure function. Layout numbers of a picture wall, in wall coordinates: `across` runs to the right of the facing direction
 * (as seen from behind the lead tile), `along` runs in the facing direction, both measured from the lead tile.
 *
 * The rows (one chain per picture column) are fed by a diagonal "trunk": tile c of the trunk stands `handover` behind the
 * first tile of row c and falls toward it at WALL_FEED_ANGLE. Row c therefore starts `rowShift` later along the wall than row c-1,
 * and is padded with plain run-up tiles back to the picture's first line `pictureStart`.
 *
 * @example wallLayout(32, 0.52, 0.5, 1).pictureStart > 0 // true
 */
export function wallLayout(cols, pitch, step, k) {
  const rowShift = pitch / Math.tan(WALL_FEED_ANGLE), handover = WALL_HANDOVER * k * DOMINO.height;
  return {rowShift, handover, pictureStart: handover + (cols - 1) * rowShift + step};
}

/**
 * Pure function. Size of a picture wall: `pitch` between neighbouring chains, `width` across (to the right of the facing
 * direction), `length` along (from the lead tile to the last picture tile).
 *
 * @example wallExtent({cols: 32, rows: 32}, 1, 0.5).width.toFixed(2) // "16.64"
 */
export function wallExtent({cols, rows}, k, step) {
  const pitch = (DOMINO.width + WALL_GAP) * k, {pictureStart} = wallLayout(cols, pitch, step, k);
  return {pitch, width: cols * pitch, length: pictureStart + (rows - 1) * step};
}

/**
 * Pure function. A picture wall: parallel chains, one per picture column, so the fallen tiles show the picture from above.
 * All chains start from one push of tile 0 (the first trunk tile): the diagonal trunk sweeps across the wall and hands over to each row.
 *
 * Tile 0 = trunk start at the pose; then the other trunk tiles; then every row (plain run-up tiles, then the picture tiles).
 * Picture tiles have a plain body and the pixel colour on the face (the -Z face, which faces the sky after the fall); -1 pixels
 * become plain tiles, so no chain is ever broken. Pixel row 0 is the TOP of the picture: the last tile of each chain.
 *
 * @param {{cols: number, rows: number, colors: number[]}} pixels - colors row-major, 0xRRGGBB or -1
 * @param {object} pose - where tile 0 stands and which way the wall faces
 * @param {number} k - tile scale
 * @param {number} step - tile spacing along a chain
 * @returns {{tiles: object[], statics: object[], ends: object[]}}
 *
 * @example wallSegment({cols: 2, rows: 2, colors: [1, 2, 3, 4]}, {x: 0, y: 0, z: 0, yaw: 0, depth: 0}, 1, 0.5).tiles[0].yaw < 0 // true
 */
export function wallSegment(pixels, pose, k, step) {
  const {cols, rows, colors} = pixels;
  if (!(cols > 0 && rows > 0)) return chainOf([]);
  const pitch = (DOMINO.width + WALL_GAP) * k, {rowShift, handover, pictureStart} = wallLayout(cols, pitch, step, k);
  const [fx, fz] = forward(pose.yaw), [rx, rz] = [-Math.cos(pose.yaw), Math.sin(pose.yaw)];        // facing direction, and to the right of it
  const at = (across, along, yaw, extra) => tile(pose.x + rx * across + fx * along, pose.y, pose.z + rz * across + fz * along, yaw, 0, {body: NEUTRAL, face: NEUTRAL, ...extra});
  const trunk = Array.from({length: cols}, (_, c) => at(c * pitch, c * rowShift, pose.yaw - WALL_FEED_ANGLE));
  const chain = c => {
    const start = c * rowShift + handover, runUps = Math.ceil((pictureStart - start) / (WALL_RUNUP_STEP * k * DOMINO.height));
    const runUp = Array.from({length: runUps}, (_, i) => at(c * pitch, start + i * (pictureStart - start) / runUps, pose.yaw));
    const picture = Array.from({length: rows}, (_, j) => at(c * pitch, pictureStart + j * step, pose.yaw, {face: colors[(rows - 1 - j) * cols + c] < 0 ? NEUTRAL : colors[(rows - 1 - j) * cols + c]}));
    return [...runUp, ...picture];
  };
  const tiles = [...trunk, ...Array.from({length: cols}, (_, c) => chain(c)).flat()].map((t, i) => ({...t, depth: i}));
  return chainOf(tiles);
}

// ------------------------------------------------------------------------------------------------ items

/**
 * Pure function. Tile rows `[x, y, z, yaw, body, face]` for a tile list. Tiles that carry their own colours (the wall) keep
 * them; the others get `colorAt(palette, pattern, depth - first depth, number of depths)`, so colours run along every
 * chain and every item uses the whole palette, however deep in a bigger layout it sits.
 *
 * @example paint([{x: 0, y: 0, z: 0, yaw: 0, depth: 0}, {x: 0, y: 0, z: 1, yaw: 0, depth: 1}], "mono", "alternate").map(r => r[4]) // [0xf2f2ee, 0xb9b9b4]
 * @example paint([{x: 0, y: 0, z: 0, yaw: 0, depth: 7}, {x: 0, y: 0, z: 1, yaw: 0, depth: 8}], "mono", "alternate").map(r => r[4]) // [0xf2f2ee, 0xb9b9b4]
 */
export function paint(tiles, palette, pattern) {
  const [first, last] = tiles.reduce(([lo, hi], t) => [Math.min(lo, t.depth), Math.max(hi, t.depth)], [Infinity, -Infinity]);
  return tiles.map(t => {
    const {body, face} = t.body === undefined ? colorAt(palette, pattern, t.depth - first, last - first + 1) : t;
    return [round4(t.x), round4(t.y), round4(t.z), round4(t.yaw), body, face];
  });
}

/** Pure function. A dominoes item (no id) from a segment result. */
export function dominoItem(name, segment, options) {
  const {k = 1, palette = DEFAULT_PALETTE, pattern = DEFAULT_PATTERN} = options;
  return {type: "dominoes", name, k, dominoes: paint(segment.tiles, palette, pattern), statics: segment.statics.map(s => s.map(round4))};
}

/** Pure function. `value` unless it is null or undefined. @example orDefault(null, 3) // 3 */
export const orDefault = (value, fallback) => value ?? fallback;

/** Pure function. The tool's p1/p2 with defaults filled in. @example toolNumbers("curve", {}).p1 // 0.3 */
export function toolNumbers(tool, options) {
  const params = TOOL_PARAMS[tool] ?? {};
  return {p1: orDefault(options.p1, params.p1?.value), p2: orDefault(options.p2, params.p2?.value)};
}

/** Pure function. A piece of no items: the gesture was too small to place anything. */
const nothing = () => ({items: []});

/** Pure function. The piece for a segment, or nothing when the segment has no tiles. */
const pieceOf = (name, segment, options) => segment.tiles.length ? {items: [dominoItem(name, segment, options)]} : nothing();

// ------------------------------------------------------------------------------------------------ the tools

/** Pure function. Ground chain start for a gesture heading from a toward b (b = null: along +Z). */
const startPose = (g, yaw = g.b ? headingOf(g.a, g.b) : 0) => poseAt(g.a, g.y, yaw);

/** Pure function. Number of steps in a gesture's drag, in tile spacings. @example dragSteps({a: [0, 0], b: [0, 3]}, 0.5) // 6 */
export const dragSteps = (g, step) => (g.b ? dist(g.a, g.b) : 0) / step;

const TOOLS = {
  domino: (g, o) => pieceOf("Domino", chainOf([tile(g.a[0], g.y, g.a[1], g.b ? headingOf(g.a, g.b) : 0, 0)]), o),

  line(g, o) {
    const step = tileStep(o.k, o.spacing);
    return dragSteps(g, step) < 1 ? nothing() : pieceOf("Line", lineSegment(startPose(g), dist(g.a, g.b), step), o);
  },

  path(g, o) {
    const step = tileStep(o.k, o.spacing);
    if (!g.path || g.path.length < 2) return nothing();
    const points = resample(smoothPath(g.path, step), step), kept = dropSelfOverlap(points, DOMINO.width * o.k, step);
    const tiles = kept.length > 1 ? kept.map((p, i) => tile(p.x, g.y, p.z, p.yaw, i)) : [];
    return pieceOf("Path", chainOf(tiles), o);
  },

  curve(g, o) {
    const step = tileStep(o.k, o.spacing), {p1: bend} = toolNumbers("curve", o), chord = g.b ? dist(g.a, g.b) : 0;
    if (chord / step < 1) return nothing();
    const turn = BEND_FULL_TURN * Math.atan(2 * bend);                                      // total heading change
    const length = Math.abs(turn) < EPS ? chord : chord * Math.abs(turn) / (2 * Math.sin(Math.abs(turn) / 2));
    const curvature = Math.abs(turn) < EPS ? 0 : turn / length;
    return pieceOf("Curve", arcSegment(startPose(g, headingOf(g.a, g.b) - turn / 2), length, curvature, step), o);
  },

  spiral(g, o) {
    const step = tileStep(o.k, o.spacing), {p1: turns, p2: direction} = toolNumbers("spiral", o);
    if (!g.b) return nothing();
    return pieceOf("Spiral", spiralSegment(g.a, g.b, turns, direction >= 0, g.y, step, o.k), o);
  },

  circle(g, o) {
    const step = tileStep(o.k, o.spacing), {p1: arc} = toolNumbers("circle", o), radius = g.b ? dist(g.a, g.b) : 0;
    if (radius < minTurnRadius(o.k, step) || !arc) return nothing();
    const sweep = Math.abs(arc) * DEGREES, closed = Math.abs(arc) >= FULL_CIRCLE;
    const length = radius * sweep - (closed ? RING_GAP_SLOTS * step : 0), sign = Math.sign(arc);
    const yaw = Math.atan2(g.b[1] - g.a[1], -(g.b[0] - g.a[0]));                             // heading that puts the centre on the turning side
    return pieceOf("Circle", arcSegment(poseAt(g.b, g.y, sign > 0 ? yaw : yaw + Math.PI), length, sign / radius, step), o);
  },

  split(g, o) {
    const step = tileStep(o.k, o.spacing), {p1: branches, p2: angle} = toolNumbers("split", o);
    if (dragSteps(g, step) < TRUNK_TILES || branches < 1) return nothing();
    const fork = forkSegment(startPose(g), {branches: Math.round(branches), angle: angle * DEGREES, length: dist(g.a, g.b), step, k: o.k});
    return pieceOf("Split", fork, o);
  },

  stairs(g, o) {
    const step = tileStep(o.k, o.spacing), {p1, p2: direction} = toolNumbers("stairs", o), steps = Math.round(p1);
    if (!g.b || steps < 1) return nothing();
    const sign = direction >= 0 ? 1 : -1, rise = stairRise(step, o.k);
    const platforms = Array.from({length: steps + 1}, (_, j) => ({top: g.y + sign * j * rise, tiles: STAIR_TILES}));
    return pieceOf(sign > 0 ? "Stairs up" : "Stairs down", platformsSegment(startPose(g), platforms, step, o.k), o);
  },

  bridge(g, o) {
    const step = tileStep(o.k, o.spacing), {p1} = toolNumbers("bridge", o), steps = Math.round(p1), rise = stairRise(step, o.k);
    if (!g.b || steps < 1) return nothing();
    const flight = Array.from({length: steps}, (_, j) => ({top: g.y + j * rise, tiles: STAIR_TILES}));
    const deckTiles = Math.max(STAIR_TILES, Math.round(dist(g.a, g.b) / step) + 1 - 2 * steps * STAIR_TILES);  // the rest of the drag
    const platforms = [...flight, {top: g.y + steps * rise, tiles: deckTiles, deck: true}, ...flight.slice().reverse()];
    return pieceOf("Bridge", platformsSegment(startPose(g), platforms, step, o.k), o);
  },

  wall(g, o) {
    if (!o.pixels) return nothing();
    return pieceOf("Picture wall", wallSegment(o.pixels, poseAt(g.a, g.y, g.b ? headingOf(g.a, g.b) : 0), o.k, tileStep(o.k, o.spacing)), o);
  },

  ball(g, o) {
    const {p1: r} = toolNumbers("ball", o);
    return {items: [{type: "ball", x: g.a[0], y: g.y + r, z: g.a[1], r, color: BALL_COLOR}]};
  },

  ramp(g, o) {
    const {p1: height} = toolNumbers("ramp", o);
    return {items: rampItems(g.a, g.b ? headingOf(g.a, g.b) : 0, g.y, height, o.k)};
  },

  pendulum(g, o) {
    const {p1: length, p2: angle} = toolNumbers("pendulum", o);
    const y = g.y + PENDULUM_CLEARANCE + PENDULUM_BOB + length;                              // the bob's lowest point hangs PENDULUM_CLEARANCE above the surface
    return {items: [{type: "pendulum", x: g.a[0], y, z: g.a[1], yaw: g.b ? headingOf(g.a, g.b) : 0, length, angle, r: PENDULUM_BOB, color: BOB_COLOR}]};
  },

  bell: (g, o) => ({items: [{type: "bell", x: g.a[0], z: g.a[1], yaw: g.b ? headingOf(g.a, g.b) : 0, k: o.k, color: BELL_COLOR}]}),
};

/**
 * Pure function. Horizontal length of a ramp of a given top height (the distance from its top edge to its foot).
 *
 * @example rampRun(2).toFixed(2) // "4.95"
 */
export const rampRun = height => height / Math.tan(RAMP_PITCH);

/**
 * Pure function. The items of a ramp: a statics-only dominoes item (slab, rails, posts) and a held ball at the top. The top
 * edge is at `a`, the slab runs downhill along `yaw`, and its foot edge sits exactly on the ground (no step for the ball to jump).
 *
 * @param {number[]} a - [x, z] of the top end
 * @param {number} yaw - direction the ball rolls
 * @param {number} y - ground height the foot rests on
 * @param {number} height - height of the top above the foot
 * @param {number} k - scale of the ramp furniture
 * @returns {object[]} two items without ids
 *
 * @example rampItems([0, 0], 0, 0, 2, 1)[1].type // "ball"
 */
export function rampItems(a, yaw, y, height, k) {
  const length = height / Math.sin(RAMP_PITCH), run = height / Math.tan(RAMP_PITCH), thick = RAMP_THICKNESS * k;
  const width = Math.max(1, 2 * RAMP_BALL_RADIUS + 0.3) * k, up = yaw + Math.PI;                   // the slab's +Z end is the high one
  const [ux, uz] = forward(up), [sx, sz] = [Math.cos(up), -Math.sin(up)];
  const [footX, footZ] = [a[0] - ux * run, a[1] - uz * run];
  const [sin, cos, tan] = [Math.sin(RAMP_PITCH), Math.cos(RAMP_PITCH), Math.tan(RAMP_PITCH)];
  const surface = (h, lift = 0, across = 0) => {                                                   // world point `h` along the run, `lift` above the surface
    const along = h - lift * sin, rise = h * tan + lift * cos;
    return [footX + ux * along + sx * across, y + rise, footZ + uz * along + sz * across];
  };
  const box = (h, lift, across, sizeX, sizeY, sizeZ, color) => [...surface(h, lift, across), sizeX, sizeY, sizeZ, up, RAMP_PITCH, color];
  const slab = box(run / 2, -thick / 2, 0, width, thick, length, RAMP_COLOR);
  const rail = side => box(run / 2, RAMP_RAIL_HEIGHT * k / 2, side * (width / 2 - RAMP_RAIL_WIDTH * k / 2), RAMP_RAIL_WIDTH * k, RAMP_RAIL_HEIGHT * k, length, RAIL_COLOR);
  const posts = RAMP_POST_SPANS.map(fraction => {
    const h = run * (1 - fraction), [px, , pz] = surface(h), under = h * tan - thick / cos;      // underside of the slab at this point
    return [px, y + under / 2, pz, width, under, 0.2 * k, up, 0, PILLAR_COLOR];
  });
  const [bx, by, bz] = surface(run - RAMP_BALL_RADIUS * k * 2, RAMP_BALL_RADIUS * k + RAMP_BALL_CLEARANCE);
  return [
    {type: "dominoes", name: "Ramp", k, dominoes: [], statics: [slab, rail(-1), rail(1), ...posts].map(s => s.map(round4))},
    {type: "ball", x: round4(bx), y: round4(by), z: round4(bz), r: RAMP_BALL_RADIUS * k, color: BALL_COLOR},
  ];
}

/**
 * Pure function. Builds a tool's piece from a gesture. Returns `{items: []}` when the gesture is too small to place anything.
 *
 * @param {string} tool - one of the keys of TOOL_PARAMS
 * @param {{a: number[], b: number[]|null, path: number[][]|null, y: number}} gesture - a, b: [x, z] ground points; y: surface height
 * @param {{k?: number, spacing?: number, palette?: string, pattern?: string, p1?: number, p2?: number, pixels?: object}} options
 * @returns {{items: object[]}} items without ids
 *
 * @example buildPiece("line", {a: [0, 0], b: [0, 2], path: null, y: 0}, {k: 1}).items[0].dominoes.length // 5
 * @example buildPiece("line", {a: [0, 0], b: [0, 0.1], path: null, y: 0}, {k: 1}).items // []
 */
export function buildPiece(tool, gesture, options = {}) {
  const build = TOOLS[tool];
  if (!build) throw new Error(`Unknown tool "${tool}"`);
  return build(gesture, {k: 1, spacing: DEFAULT_SPACING, ...options});
}
