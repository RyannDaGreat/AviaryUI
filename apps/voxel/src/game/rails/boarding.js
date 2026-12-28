/**
 * Boarding a coaster, the aim test (pure; no THREE, no world). A right click gets the player into the car they look at, the rails they look at (an inverted
 * coaster hangs its cart UNDER rails that hang `flags.hang` blocks over the cart's path), or the station (the deck, the gate, the waiting car): the ray is tested against
 * the whole column of a track point (path, car body, hangers, rails), not only against the path. `rails/runtime.js` calls it for the click and for the prompt.
 */
import {vec} from "./track.js";

/**
 * How far (blocks along the line of sight) a car, rail or station may be to get in, and how close (blocks) to the line of sight a point of the car or rails must pass.
 * Larger than a block's reach rule would need: a rail overhead or a car at the far end of the platform must not need pixel aim.
 */
export const BOARD = {reach: 8, radius: 1.1};
/**
 * A point of a car or rails is aimed at when the line of sight passes within `radius` blocks of it AND within this share of its distance from the eye (about 19 degrees): without the
 * second rule, every point near the eye is within the radius of every direction (the visitor of a station stands on the track's line, with the rails under the feet).
 */
const FAN = 0.35;
/** A click that misses by more than `radius` but still passes this close (blocks, `fan`: share of the distance) to a car or rail, or is within `farReach` blocks (along the line of sight), gets a hint instead of nothing. */
export const NEAR = {radius: 3, fan: 1.2, farReach: 24};
/**
 * The station footprint (blocks): how far each side of the track the deck and the gate posts reach (coasters/tunnels.js DECK_HALF 2 and GATE.side 3, plus half a block of the
 * post), the room over the deck (GATE.height 7 plus the lantern and a block), and the room under the rails the deck's planks need.
 * Checked against tunnels.js by tests/coaster_board295.mjs.
 */
export const STATION = {half: 3.5, over: 9, under: 2};
/** A car this far (blocks) behind the block aimed at still counts as aimed at: a car is 1.4 long and low, and the ground or the deck in front of it takes the ray first. */
const CAR_SLACK = 1.4;
/** Heights (blocks over the cart's path, along the up vector) of the points that stand for a car on its path: the floor, the middle of the tub, the rim and a little over it. */
const CAR_COLUMN = [0, 0.3, 0.6, 0.9];
/** Along the cart's tangent: where the points of a waiting car sit (a cart is 1.4 long, trackmesh/cartmesh.js PHYS.cartLength). */
const CAR_ALONG = [-0.6, 0, 0.6];

/**
 * Pure function. Heights over a track point (along its up vector) of the points that stand for what can be aimed at there: the car and, on an inverted coaster, the hangers and
 * the rails `hang` blocks up.
 *
 * @param {number} hang - blocks from the cart's path up to its rails (0 when the cart rides on them)
 * @returns {number[]}
 * @example column(0) // [0, 0.3, 0.6, 0.9]
 * @example column(2.2) // [0, 0.3, 0.6, 0.9, 1.5, 2.2]  (the car, then the hangers up to the rails)
 */
export const column = hang => hang > 0 ? [...CAR_COLUMN, (CAR_COLUMN.at(-1) + hang) / 2 + 0.3, hang].map(v => +v.toFixed(3)) : CAR_COLUMN;

/**
 * Pure function. Whether a ray passes a point close enough to aim at it, and where along the ray: null when the point is behind the eye, further than `reach` along the ray, or
 * further off the ray than `radius` blocks or than FAN of its distance from the eye.
 *
 * @param {number[]} eye @param {number[]} dir - unit @param {number[]} pt @param {number} reach @param {number} radius @param {number} [fan] - share of the distance, FAN by default
 * @returns {number|null} distance along the ray
 * @example nearPoint([0, 0, 0], [0, 0, -1], [0.5, 0, -4], 8, 1.1) // 4
 * @example nearPoint([0, 0, 0], [0, 0, -1], [0, 0, 4], 8, 1.1) // null (behind)
 * @example nearPoint([0, 0, 0], [0, 0, -1], [0.9, -0.5, -0.2], 8, 1.1) // null (beside the eye: every direction would be within the radius of it)
 */
export function nearPoint(eye, dir, pt, reach, radius, fan = FAN) {
  const d = vec.sub(pt, eye), t = vec.dot(d, dir), dist = vec.len(d);
  if (t < 0 || t > reach) return null;
  const off = Math.hypot(d[0] - dir[0] * t, d[1] - dir[1] * t, d[2] - dir[2] * t);
  return off < Math.min(radius, fan * dist) ? t : null;
}

/**
 * Pure function. The best pass of a ray by a list of points: the nearest (along the ray) one that is aimed at (nearPoint), else null.
 *
 * @param {number[][]} pts
 * @returns {{t: number, i: number}|null}
 * @example nearest([0, 0, 0], [0, 0, -1], [[0, 3, -2], [0.2, 0, -5]], 8, 1).i // 1  (the first is 3 blocks off)
 */
export function nearest(eye, dir, pts, reach, radius, fan) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const t = nearPoint(eye, dir, pts[i], reach, radius, fan);
    if (t !== null && (!best || t < best.t)) best = {t, i};
  }
  return best;
}

/** Pure function. The points of a car's body: its column over its frame, at three places along its length. @param {{p: number[], t: number[], u: number[]}} frame @param {number} hang @returns {number[][]} */
export function carPoints(frame, hang) {
  const out = [];
  for (const a of CAR_ALONG) for (const h of column(hang)) out.push([0, 1, 2].map(k => frame.p[k] + frame.t[k] * a + frame.u[k] * h));
  return out;
}

/**
 * Pure function. The best hit of a ray on a track's column of rails and car: the nearest sample (along the ray) within `radius`. A track far from the eye is skipped by its box.
 *
 * @param {import("./track.js").Track} track
 * @returns {{s: number, t: number}|null} distance along the track and along the ray
 * @example railHit(track, [0, 0, 0], [0, 0, -1], 8, 1) // {s: 12.5, t: 4}
 */
export function railHit(track, eye, dir, reach, radius, fan) {
  const {lo, hi} = track.box, hang = track.flags.hang ?? 0, reachBox = reach + radius + hang + 1, heights = column(hang);
  for (let a = 0; a < 3; a++) if (eye[a] < lo[a] - reachBox || eye[a] > hi[a] + reachBox) return null;
  let best = null;
  for (let i = 0; i < track.n; i++) {
    const p = track.P[i], u = track.U[i];
    for (const h of heights) {
      const t = nearPoint(eye, dir, [p[0] + u[0] * h, p[1] + u[1] * h, p[2] + u[2] * h], reach, radius, fan);
      if (t !== null && (!best || t < best.t)) best = {s: i * track.h, t};
    }
  }
  return best;
}

/** Pure function. The first station of a track a rider waits in (a `park` station: the train leaves it on its own), or undefined. @param {import("./track.js").Track} track */
export const waitingStation = track => track.zones.find(z => z.kind === "station" && z.park);

/**
 * Pure function. Whether a block cell lies in the footprint of a great coaster's waiting station: the deck, the gate posts and beam, the posts around (the park's coaster
 * has no deck of this kind and stands among other buildings: never). The click on the platform edge or the gate gets in, as the click on the car does.
 *
 * @param {import("./track.js").Track} track @param {number[]} cell - [x, y, z]
 * @returns {number|null} the along-track distance of the station's stop when the cell is in the footprint, else null
 * @example inStation(track, [10, 39, 3]) // 6  (the stop of the station zone)
 */
export function inStation(track, cell) {
  const z = track.flags.great ? waitingStation(track) : null;
  if (!z) return null;
  const x = cell[0] + 0.5, y = cell[1] + 0.5, w = cell[2] + 0.5;
  for (let i = Math.max(0, Math.floor(z.from / track.h) - 1); i <= Math.min(track.n - 1, Math.ceil(z.to / track.h) + 1); i++) {
    const p = track.P[i];
    if (Math.hypot(p[0] - x, p[2] - w) <= STATION.half && y >= p[1] - STATION.under && y <= p[1] + STATION.over) return z.stop ?? (z.from + z.to) / 2;
  }
  return null;
}

/**
 * Pure function. What a right click does on a coaster. Finds the best of: a waiting car (it boards that car), the rails or the car's column of a track, the station's deck and
 * gate (boards at the stop of its station, where the train waits). Empty hand or a non-block item boards; a block in hand boards only when the click is on a waiting car in front
 * of the block aimed at (a block in hand would otherwise place), and otherwise reports `held` so the game can say "put your block away".
 *
 * @param {object} o
 * @param {Iterable<import("./track.js").Track>} o.tracks - coaster tracks of the network (net.splines)
 * @param {{track: import("./track.js").Track, frame: {p: number[], t: number[], u: number[]}, s: number}[]} o.waiting - cars standing in a station, waiting for a rider
 * @param {number[]} o.eye @param {number[]} o.dir - unit
 * @param {{x: number, y: number, z: number, t: number}|null} o.block - the block aimed at, if any
 * @param {boolean} o.holdsBlock
 * @returns {{kind: "board", track: object, s: number, part: "car"|"rails"|"station", t: number}|{kind: "held", part: string}|{kind: "far"|"near", part: "car"|"rails"|"station"}|null}
 * `near`: the ray passes close to a car or rails within reach but not close enough; `far`: aimed at something beyond reach; null: nothing of a coaster in that direction.
 */
export function aimBoard({tracks, waiting, eye, dir, block, holdsBlock}) {
  let car = null, rails = null, station = null, far = null, near = null;
  const seen = hit => hit && (!block || hit.t < block.t); // a miss or a far aim only counts when no block is in the way (a click on the ground at 14 blocks is for the ground)
  for (const w of waiting) {
    const pts = carPoints(w.frame, w.track.flags.hang ?? 0), hit = nearest(eye, dir, pts, BOARD.reach, BOARD.radius);
    if (hit && (!car || hit.t < car.t)) car = {track: w.track, s: w.s, t: hit.t, part: "car"};
    if (!hit && !far && seen(nearest(eye, dir, pts, NEAR.farReach, BOARD.radius, NEAR.fan))) far = "car";
    if (!hit && !near && seen(nearest(eye, dir, pts, BOARD.reach, NEAR.radius, NEAR.fan))) near = "car";
  }
  for (const track of tracks) {
    const hit = railHit(track, eye, dir, BOARD.reach, BOARD.radius), zone = waitingStation(track);
    if (hit) {
      const inZone = zone && hit.s >= zone.from - BOARD.radius && hit.s <= zone.to + BOARD.radius;
      if (!rails || hit.t < rails.t) rails = {track, s: inZone ? zone.stop ?? (zone.from + zone.to) / 2 : hit.s, t: hit.t, part: "rails"};
    } else {
      if (!far && seen(railHit(track, eye, dir, NEAR.farReach, BOARD.radius, NEAR.fan))) far = "rails";
      if (!near && seen(railHit(track, eye, dir, BOARD.reach, NEAR.radius, NEAR.fan))) near = "rails";
    }
    const at = block && block.t <= BOARD.reach ? inStation(track, [block.x, block.y, block.z]) : null;
    if (at !== null && (!station || block.t < station.t)) station = {track, s: at, t: block.t, part: "station"};
  }
  if (car && (!block || car.t <= block.t + CAR_SLACK)) return {kind: "board", ...car}; // the car in front of the block aimed at boards, even with a block in hand
  const other = [rails, station].filter(Boolean).sort((a, b) => a.t - b.t)[0];
  if (other) return holdsBlock ? {kind: "held", part: other.part} : {kind: "board", ...other};
  if (car) return holdsBlock ? {kind: "held", part: "car"} : {kind: "board", ...car};
  if (near) return {kind: "near", part: near}; // a miss by a little beside a car is about that car, even if the line goes on to rails far away
  if (far) return {kind: "far", part: far};
  return null;
}

/**
 * Pure function. The one-line message for a right click that did not board (null when the click is not about a coaster).
 *
 * @param {ReturnType<typeof aimBoard>} aim
 * @param {"here"|"away"|"none"} train - a car waits in a station of a loaded coaster ("here"), a loaded coaster has a station with no car in it ("away"), no coaster station is loaded ("none")
 * @returns {string|null}
 * @example clickMessage({kind: "held", part: "car"}, "here") // "Put your block away first, then right-click the car to get on"
 * @example clickMessage({kind: "near", part: "rails"}, "away") // "The train is on its way, wait at the station"
 * @example clickMessage({kind: "near", part: "rails"}, "here") // "Right-click the car (or the rails) to get on"
 * @example clickMessage({kind: "far", part: "car"}, "here") // "Walk up to the car, then right-click to get on"
 */
export function clickMessage(aim, train) {
  if (!aim || aim.kind === "board") return null;
  if (aim.kind === "held") return `Put your block away first, then right-click the ${aim.part === "car" ? "car" : "train"} to get on`;
  if (aim.kind === "far") return `Walk up to the ${aim.part === "car" ? "car" : "rails"}, then right-click to get on`;
  if (train === "here") return "Right-click the car (or the rails) to get on";
  return train === "away" ? "The train is on its way, wait at the station" : "Right-click the rails to get on";
}

/**
 * Pure function. The label under the crosshair while the cursor is on something that boards (null when not).
 *
 * @param {ReturnType<typeof aimBoard>} aim
 * @returns {string|null}
 * @example promptText({kind: "board", part: "car"}) // "Right-click to ride"
 * @example promptText({kind: "held", part: "rails"}) // "Put your block away to ride"
 * @example promptText({kind: "far", part: "car"}) // null
 */
export function promptText(aim) {
  if (aim?.kind === "board") return "Right-click to ride";
  if (aim?.kind === "held") return "Put your block away to ride";
  return null;
}
