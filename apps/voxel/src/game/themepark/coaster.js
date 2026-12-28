/**
 * The park's roller coaster, drawn with the rails Turtle in park coordinates (x east, z south, y up from the ground of the park).
 * One closed lap: station, chain lift hill, a banked turn at the top, a long drop, a vertical loop, a corkscrew, a second banked turn, a brake run
 * and back into the station. Pure data: `coasterTrack` makes the Track, `supportsOf` the posts that hold it up.
 */
import {Turtle} from "../rails/turtle.js";
import {Track} from "../rails/track.js";

/**
 * Start of the station straight (x, y, z of the park) and its length; the train rolls north (-z) out of it. The lap was tuned so that it
 * closes (tests/rails.mjs checks it): the drop, the straight after it and the return straight together bring the end back to the start.
 */
const START = [-40, 4, 30], STATION = 12;
/** Chain lift: climb angle, the length of the climbing straight, and the pitch transition lengths. */
const LIFT = {angle: 0.62, straight: 34, ease: 9};
/** Turns: radius in blocks (a half circle is 180 degrees), the bank in radians. */
const TURN = {top: {radius: 8, bank: 0.5}, low: {radius: 8, bank: 0.9}};
/** First drop: angle, straight length and the pitch transition lengths. */
const DROP = {angle: 1.0, straight: 17, ease: 12};
/** Straight between the foot of the drop and the loop. */
const AFTER_DROP = 5;
/** Loop radius (the drop above gives it speed for a radius of about a third of the fall) and the sideways drift that keeps the exit off the entry. */
const LOOP = {radius: 6.5, drift: 0.1};
/** Corkscrew: length and radius. */
const CORK = {length: 34, radius: 2.5};
/** Length of the straight that closes the lap, and the stretch over which the last gap to the start is spread. */
const RETURN = {straight: 8.5, tail: 14};
/** Brake run length, in blocks, and its crawl speed. */
const BRAKE = {length: 10, speed: 3};

/**
 * Pure function. The turtle of one lap, before closing. Exposed for the tuning test.
 * @returns {Turtle}
 */
export function lapTurtle(returnStraight = RETURN.straight, dropStraight = DROP.straight, gap = AFTER_DROP) {
  const t = new Turtle(START);
  t.zone("station", {park: true, stop: STATION / 2}).straight(STATION).end();
  t.zone("chain").pitchBy(LIFT.ease, LIFT.angle).straight(LIFT.straight).pitchBy(LIFT.ease, -LIFT.angle).straight(3);
  t.turn(Math.PI * TURN.top.radius, Math.PI, TURN.top.bank).end(); // the chain pulls the train over the crest and around the top turn
  t.pitchBy(DROP.ease, -DROP.angle).straight(dropStraight).pitchBy(DROP.ease, DROP.angle).straight(gap);
  t.loop(LOOP.radius, LOOP.drift).straight(6).corkscrew(CORK.length, CORK.radius, 1).straight(4);
  t.turn(Math.PI * TURN.low.radius, Math.PI, TURN.low.bank).straight(returnStraight);
  t.zone("brake", {speed: BRAKE.speed}).straight(BRAKE.length).end();
  return t;
}

/**
 * The space the rails and ties take around the track's centre line, in blocks: half the tie length across (trackmesh.js TIE.length / 2), how far the
 * underside of a tie lies under the track point (TIE.drop + TIE.thick / 2) and half its width along; and how far over the rails the cart and its rider reach.
 * SEMANTIC BINDING: coaster-body (trackmesh.js TIE and RAIL; tests/coherence/coaster.mjs CLEARANCE).
 */
export const BODY = {across: 0.65, under: 0.22, along: 0.12, over: 1.2};

/**
 * Pure function. The lowest y of the track's body at sample `i`: the low corner of the ties, and in an inverted stretch (a corkscrew, a loop's top)
 * the cart's room, which then hangs under the rails. A banked or sloping track is lower at one side than at its centre line.
 *
 * @param {Track} track @param {number} i - sample index
 * @returns {number}
 * @example undersideAt({P: [[0, 10, 0]], T: [[0, 0, -1]], U: [[0, 1, 0]]}, 0) // 9.78 (a flat, level track)
 * @example undersideAt({P: [[0, 10, 0]], T: [[0, 0, -1]], U: [[0, -1, 0]]}, 0) // 8.8 (upside down: the rider hangs 1.2 under the rails)
 */
export function undersideAt(track, i) {
  const T = track.T[i], U = track.U[i], Sy = T[2] * U[0] - T[0] * U[2]; // y of S = T x U, the rider's right
  return track.P[i][1] - Math.abs(Sy) * BODY.across - Math.abs(T[1]) * BODY.along + Math.min(-BODY.under * U[1], BODY.over * U[1]);
}

/**
 * Pure function. The coaster Track of a park: the lap closed into a circuit, the end linked to the start.
 *
 * @param {number[]} origin - world position of the park's origin [x, y, z]
 * @returns {Track}
 */
export function coasterTrack(origin) {
  const t = lapTurtle().close(RETURN.tail);
  const pts = t.pts.map(p => [p[0] + origin[0], p[1] + origin[1], p[2] + origin[2]]);
  const track = new Track({pts, ups: t.ups, zones: t.zones, id: `coaster@${origin.join(",")}`, flags: {coaster: true, circuit: true, surface: "wood"}});
  track.links[1].push({track, end: 0}); track.links[0].push({track, end: 1});
  return track;
}
