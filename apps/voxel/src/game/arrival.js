/**
 * Arriving at a Places spot: the place finders give a spot (`{x, y, z, yaw, pitch?, exact?, focus?}`) from the plan of a structure, but a plan cannot know
 * where terrain trees will grow or where a bank rises, so an arrival could stand inside a trunk, face a mud bank, or hide the subject behind a ridge.
 * `clearArrival` runs the start checks (startcheck.js) on the spot, and when it fails looks for the nearest standing place that passes, around the spot.
 * A spot that passes is returned unchanged.
 *
 * `spot.focus = {at: [x, y, z], size}` is what the visitor comes to see (the middle of the structure, and its half size: blocks nearer than that in front of
 * the point do not count as hiding it). The view passes when any point of the focus column (from the focus height up to the top of the built column at the
 * middle, every FOCUS_STEP blocks) is in view and not hidden: a tower shows its roof, a bridge its deck, a hill its slope. A spot without a focus is checked for an open view.
 */
import {blocks} from "./blocks.js";
import {GEN_MIN_H} from "./constants.js";
import {GenWorld} from "./genworld.js";
import {PLAYER} from "./player.js";
import {findOpenGround} from "./spawn.js";
import {checkStart} from "./startcheck.js";

/** The camera: vertical field of view in degrees, and the aspect of a 16:9 window. */
export const VIEW_FOV = 75, VIEW_ASPECT = 16 / 9;
/** A viewpoint may stand near a cliff (a swing, a bench over a drop): the floor must hold this many blocks ahead, the first steps. */
export const SAFE_STEPS = 3;
/** Without a focus, the view must be open this far (blocks): a tree trunk or a bank in the face is not a view. */
export const OPEN_LENGTH = 5;
/** The farthest a focus may be and still count as in view (blocks), and the spacing of the points tried up the focus column (blocks). */
export const FOCUS_FAR = 200, FOCUS_STEP = 3;
/** The search for a better standing place: ring radii in blocks, the angle step in radians, and how far above and below the spot's height (and the focus height, when lower) a standing place is looked for (a roof or a tree top higher up is not one). */
const SEARCH_RADII = [2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40, 48, 56, 64], ANGLE_STEP = Math.PI / 8, CLIMB = 3, GROUND_BELOW = 30;
/** How the player is turned toward a focus: the pitch is limited to this (radians), and the yaw tries these turns away from the first look when there is no focus. */
const MAX_PITCH = 0.45, YAW_TURNS = [0, 0.5, -0.5, 1, -1, 2, -2, Math.PI];

/** A focus under y = 0 (a cave, the deep band) has rock over it, so the top of its column is looked for upward from the focus, at most this far (blocks). */
const DEEP_FOCUS_REACH = 48;

/**
 * Query (generates columns and deep slabs, caches them). A world of a terrain generator, read on demand: the parts of the world that spawn.js and the checks read.
 */
class ColumnWorld extends GenWorld {
  /** Query. Whether the cell holds a liquid. */
  wet(x, y, z) { return !!blocks[this.getBlock(x, y, z)]?.liquid; }
  /** Query. Whether the cell is a solid block. */
  solid(x, y, z) { return !!blocks[this.getBlock(x, y, z)]?.solid; }
}

/**
 * Query. The feet height of a body dropped at (x, z) from `from`: one above the first solid or liquid block going down, within GROUND_BELOW; null without ground.
 *
 * @param {ColumnWorld} world @param {number} x @param {number} z @param {number} from - cell to start looking down from
 * @returns {number|null}
 */
function groundFeet(world, x, z, from) {
  for (let y = Math.floor(from); y >= Math.max(world.minY ?? 0, Math.floor(from) - GROUND_BELOW); y--) {
    const b = blocks[world.getBlock(x, y, z)];
    if (b && (b.solid || b.liquid)) return y + 1;
  }
  return null;
}

/**
 * Query. A standing place at (x, z): the first cell going down from `from` that has a solid block under it and two free cells (body room) at and above it,
 * within GROUND_BELOW; null when there is none (a place under water is none: the arrival is dry). Unlike `groundFeet` it does not stop on a roof or a branch above the ground it is after.
 *
 * @param {ColumnWorld} world @param {number} x @param {number} z @param {number} from - cell to start looking down from
 * @returns {number|null}
 */
function standingFeet(world, x, z, from) {
  for (let y = Math.floor(from); y >= Math.max((world.minY ?? 0) + 1, Math.floor(from) - GROUND_BELOW); y--) {
    if (world.solid(x, y - 1, z) && !world.solid(x, y, z) && !world.solid(x, y + 1, z) && !world.wet(x, y, z) && !world.wet(x, y + 1, z)) return y;
  }
  return null;
}

/**
 * Query. Checks one standing place and view.
 *
 * @param {{getBlock: Function}} world @param {number[]} feet - [x, y, z] @param {number} yaw @param {number} pitch
 * @param {{at: number[], size?: number, dropAhead?: number}|undefined} focus - `dropAhead`: missing floor is flagged only this many blocks ahead (default SAFE_STEPS): an overlook with a rail between the player and the drop
 * @returns {string[]} the problems (empty: the arrival is fine)
 */
export function arrivalProblems(world, feet, yaw, pitch, focus) {
  const subject = focus ? {at: focus.at, size: focus.size, within: FOCUS_FAR} : {open: true, length: OPEN_LENGTH};
  return checkStart({getBlock: (x, y, z) => world.getBlock(x, y, z), blocks, feet, eyeHeight: PLAYER.eye, yaw, pitch, subject, fov: VIEW_FOV, aspect: VIEW_ASPECT, dropAhead: focus?.dropAhead ?? SAFE_STEPS}).problems;
}

/**
 * Query. The problems of a demo-style start with an open view: the strict checks of tests/demos_node.mjs (drops and missing floor flagged out to startcheck.js AHEAD
 * blocks, not only SAFE_STEPS). The Places finders of the deep use it so that a demo can start at their spot.
 *
 * @param {{getBlock: Function}} world @param {number[]} feet - [x, y, z] @param {number} yaw @param {number} pitch
 * @returns {string[]} the problems (empty: the start is fine)
 */
export function strictStartProblems(world, feet, yaw, pitch) {
  return checkStart({getBlock: (x, y, z) => world.getBlock(x, y, z), blocks, feet, eyeHeight: PLAYER.eye, yaw, pitch, subject: {open: true}, fov: VIEW_FOV, aspect: VIEW_ASPECT}).problems;
}

/**
 * Pure function. The yaw and pitch (radians, yaw 0 looks toward -z, positive pitch looks up, limited to MAX_PITCH) that turn an eye at `from` toward a point.
 *
 * @param {number[]} at - [x, y, z] @param {number[]} from - [x, y, z]
 * @returns {{yaw: number, pitch: number}}
 * @example turnToward([0, 0, -10], [0, 0, 0]) // {yaw: 0, pitch: 0}
 * @example turnToward([-10, 0, 0], [0, 0, 0]).yaw.toFixed(2) // "1.57"
 */
export function turnToward(at, from) {
  const dx = at[0] - from[0], dy = at[1] - from[1], dz = at[2] - from[2];
  return {yaw: Math.atan2(-dx, -dz), pitch: Math.max(-MAX_PITCH, Math.min(MAX_PITCH, Math.atan2(dy, Math.hypot(dx, dz))))};
}

/**
 * Query. The points of a focus column to try: from the focus height up to the top of the built column at its middle, every FOCUS_STEP blocks, the top included.
 *
 * @param {{topY: Function}} world @param {{at: number[]}} focus
 * @returns {number[][]} [[x, y, z], ...]
 */
export function focusAims(world, {at: [x, y, z]}) {
  const top = Math.max(y, world.topY(Math.floor(x), Math.floor(z))), out = [];
  for (let h = y; h < top; h += FOCUS_STEP) out.push([x, h, z]);
  return [...out, [x, top, z]];
}

/**
 * Query. The problems of an arrival with its focus: none when any point of the focus column passes (see the top of this file), else those of the lowest point.
 * A spot without a focus is checked for an open view.
 *
 * @param {{getBlock: Function, topY: Function}} world @param {number[]} feet @param {number} yaw @param {number} pitch @param {{at: number[], size?: number}|undefined} focus
 * @returns {string[]}
 */
export function viewProblems(world, feet, yaw, pitch, focus) {
  if (!focus) return arrivalProblems(world, feet, yaw, pitch);
  let first = null;
  for (const at of focusAims(world, focus)) { const p = arrivalProblems(world, feet, yaw, pitch, {...focus, at}); if (!p.length) return p; first ??= p; }
  return first;
}

/**
 * Query. The start checks of a demo (src/game/demoviews.js): `checkStart`, or, for a demo whose subject is a `focus` (a structure found by the Places finders), the
 * arrival checks with its focus column (`viewProblems`).
 *
 * @param {object} o - the arguments of `checkStart`; `o.subject.focus` selects the focus checks
 * @returns {{problems: string[], ahead: Array<string|number>, subject?: object, openShare?: number}}
 */
export function checkDemoStart(o) {
  if (!o.subject?.focus) return checkStart(o);
  const fy = Math.floor(o.subject.focus.at[1]);
  // a deep focus: the top of the solid thing at the focus (rock lies over the cave); on land: the highest block up to the 2.1 world top, as before
  const topY = fy < 0
    ? (x, z) => { let y = fy; while (y < fy + DEEP_FOCUS_REACH && o.getBlock(x, y + 1, z) !== 0) y++; return o.getBlock(x, y, z) !== 0 ? y : -1; }
    : (x, z) => { for (let y = Math.max(GEN_MIN_H - 1, fy); y >= 0; y--) if (o.getBlock(x, y, z) !== 0) return y; return -1; };
  return {problems: viewProblems({getBlock: o.getBlock, topY}, o.feet, o.yaw, o.pitch, o.subject.focus), ahead: []};
}

/**
 * Query (generates columns; a generator: yields after every place tried, so a driver can slice the work). The spot to arrive at: the given spot when its
 * arrival is fine, else the nearest standing place around it that passes the start checks, facing the focus (or, with no focus, turned until the view is open),
 * as an exact spot. With no passing place in reach, the given spot.
 *
 * @param {{generateColumn: Function}} terrain
 * @param {{x: number, y: number, z: number, yaw?: number, pitch?: number, exact?: boolean, focus?: {at: number[], size?: number}}} spot
 * @returns {Generator<void, object>} the spot to use
 */
export function* clearArrival(terrain, spot) {
  const world = new ColumnWorld(terrain), yaw0 = spot.yaw ?? 0, pitch0 = spot.pitch ?? 0;
  const focus = spot.focus;
  // the arrival as the game does it: an exact spot is stood on as given, any other is settled on open ground
  let [x, y, z] = [spot.x, spot.y, spot.z];
  if (!spot.exact) [x, y, z] = findOpenGround(world, Math.floor(x), Math.floor(z));
  const landed = groundFeet(world, Math.floor(x), Math.floor(z), y);
  yield;
  if (landed !== null && y - landed <= 1.5 && !viewProblems(world, [x, landed, z], yaw0, pitch0, focus).length) return spot;
  // standing places near the spot's height, and near the focus height when that is far off (a garden at the floor of a sinkhole; a plateau whose south edge a ravine cuts off)
  const levels = focus && Math.abs(focus.at[1] + CLIMB - spot.y) > GROUND_BELOW ? [spot.y + CLIMB, focus.at[1] + CLIMB] : [spot.y + CLIMB];
  for (const r of SEARCH_RADII) for (let a = 0; a < 2 * Math.PI; a += ANGLE_STEP) for (const from of levels) {
    const cx = Math.floor(spot.x + Math.sin(a) * r) + 0.5, cz = Math.floor(spot.z + Math.cos(a) * r) + 0.5, feet = standingFeet(world, Math.floor(cx), Math.floor(cz), from);
    yield;
    if (feet === null) continue;
    const turns = focus ? focusAims(world, focus).map(at => ({at, ...turnToward(at, [cx, feet + PLAYER.eye, cz])})) : YAW_TURNS.map(t => ({yaw: yaw0 + t, pitch: pitch0}));
    for (const {at, yaw, pitch} of turns) if (!arrivalProblems(world, [cx, feet, cz], yaw, pitch, focus && {...focus, at}).length) return {x: cx, y: feet, z: cz, yaw, pitch, exact: true, focus};
  }
  return spot;
}
