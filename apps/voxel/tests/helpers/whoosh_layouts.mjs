/**
 * Block layouts and a flight driver for the whoosh tests (tests/whoosh.mjs, tests/whoosh_audio.mjs): the ear flies north (toward -z) along
 * x 0.5, y 10.5, looking that way (yaw 0), so -x is on the left. Cells are 1 block; id 1 reflects, 0 is air.
 */
import {newTracker, advance, whooshParams} from "../../src/game/sound/whoosh_map.js";

/** Block id 1 reflects, 0 is air. */
export const SOLID = Uint8Array.from([0, 1]);
/** The flight line. */
export const EAR_X = 0.5, EAR_Y = 10.5, YAW = 0;
/** Length of track the layouts cover (z from -LEN to +LEN). */
const LEN = 1200;
/** Blocks a teleport moves the ear (more than whoosh_map.js TELEPORT_STEP). */
const TELEPORT_JUMP = 500;
/** Height range (cells) of a wall: around the ear. */
const WALL_FROM = 8, WALL_TO = 12;

/** Pure function. Whole numbers a..b. @example range(1, 3) // [1, 2, 3] */
export const range = (a, b) => Array.from({length: b - a + 1}, (_, i) => a + i);
/** Pure function. A world (getBlock) from a list of solid cells. @example worldOf([[0, 0, 0]])(0, 0, 0) // 1 */
export const worldOf = cells => { const s = new Set(cells.map(c => c.join())); return (x, y, z) => (s.has(`${x},${y},${z}`) ? 1 : 0); };
/** Pure function. Cells of a wall at column x along the whole track. @example wallAt(-1).length // 12005 */
export const wallAt = x => range(-LEN, LEN).flatMap(z => range(WALL_FROM, WALL_TO).map(y => [x, y, z]));

/**
 * Pure function. Cells of a stepped wall on the left whose face is nearest (0.5 from the ear) at z = mid and one block farther every `run`
 * blocks of z away from mid, out to `steps` blocks: flying along it, the wall comes near and goes away again.
 * @example veeWall(0, 20, 5).filter(([x, y, z]) => y === 10 && z === 0)[0] // [-1, 10, 0]
 * @example veeWall(0, 20, 5).filter(([x, y, z]) => y === 10 && z === 45)[0] // [-3, 10, 45]
 */
export const veeWall = (mid, run, steps) => range(mid - run * (steps + 1), mid + run * (steps + 1)).flatMap(z => range(WALL_FROM, WALL_TO).map(y => [-1 - Math.min(steps, Math.floor(Math.abs(z - mid) / run)), y, z]));

/** The layouts: open sky, one block (face 0.5 from the ear, on the left), a 1-block-pitch row, posts every 2 and every 10, a wall on the left, a tunnel. */
export const LAYOUTS = {
  open: worldOf([]),
  oneBlock: worldOf([[-1, 10, 0]]),
  rowLeft: worldOf(range(-LEN, LEN).map(z => [-1, 10, z])),
  postsLeft: worldOf(range(-LEN / 2, LEN / 2).map(z => [-1, 10, 2 * z])),
  postsSparse: worldOf(range(-LEN / 10, LEN / 10).map(z => [-1, 10, 10 * z])),
  wallLeft: worldOf(wallAt(-1)),
  tunnel: worldOf([...wallAt(-1), ...wallAt(1), ...range(-LEN, LEN).flatMap(z => range(-1, 1).flatMap(x => [[x, WALL_FROM, z], [x, WALL_TO, z]]))]),
};

/**
 * Query (runs the tracker). Flies the ear north through a layout; returns one record per frame with the audio parameters.
 *
 * @param {(x, y, z) => number} get - layout
 * @param {number|((t: number) => number)} speed - blocks per second, or a function of time
 * @param {object} [o] - seconds, fps, z0 (start), setting (Whoosh setting, number or function of t), at (t => get to use at t: a world that
 *   changes), teleportAt (a time when the ear jumps TELEPORT_JUMP blocks ahead)
 * @returns {{t: number, z: number, p: object, lookups: number, setting: number}[]}
 * @example fly(LAYOUTS.open, 20, {seconds: 1}).length // 61
 */
export function fly(get, speed, {seconds = 4, fps = 60, z0 = null, setting = 0.5, at = null, teleportAt = null} = {}) {
  const v = typeof speed === "function" ? speed : () => speed, s = typeof setting === "function" ? setting : () => setting;
  let track = newTracker(), z = z0 ?? v(0) * 2;
  const out = [], dt = 1 / fps;
  for (let i = 0; i <= Math.round(seconds * fps); i++) {
    const t = i * dt;
    if (i > 0) z -= v(t) * dt;
    if (teleportAt !== null && Math.abs(t - teleportAt) < dt / 2) z -= TELEPORT_JUMP;
    const r = advance(track, at ? at(t) : get, SOLID, [EAR_X, EAR_Y, z], YAW, dt);
    track = r.track;
    out.push({t, z, p: whooshParams(track), lookups: r.lookups, setting: s(t)});
  }
  return out;
}
