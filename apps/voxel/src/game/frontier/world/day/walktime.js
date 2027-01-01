/**
 * Walking time of a route, from the cells it crosses. A made path is walked faster (bodies.js pathSpeedAt), so the seconds a walk takes are the sum over the route of the length in each cell divided by that cell's
 * speed, the person's pace and the base walking speed. This is what a body that really walks takes, and what a far town (no bodies) must charge for the same walk, so time saved on a path is real time.
 * Glossary: route = the points of walk.js findRoute ([x, y, z] feet); piece = a short stretch of a segment whose middle lies in one cell.
 */

/** Blocks of one piece of a segment: short enough that a piece never spans two cells of different speed by much (walk.js SAMPLE, same value). */
export const PIECE = 0.25;

/**
 * Pure function. Seconds a walk along `points` takes: for each piece of each segment, its length / (speedAt(cell of its middle) x pace x baseSpeed).
 *
 * @param {number[][]} points - route points [x, y, z] (y unused), in walking order, including where the walk starts
 * @param {(x: number, z: number) => number} speedAt - relative walking speed of a cell, 1 = open ground
 * @param {number} pace - the person's pace, 1 = standard (life.js paceOf)
 * @param {number} baseSpeed - blocks per second at pace 1 on open ground (life.js WALK_SPEED)
 * @returns {number} seconds
 * @example routeSeconds([[0, 0, 0], [17, 0, 0]], () => 1, 1, 1.7) // 10 (17 blocks of open ground at 1.7 a second)
 * @example routeSeconds([[0, 0, 0.5], [10, 0, 0.5]], x => (x < 5 ? 2 : 1), 1, 1) // 7.5 (five blocks at double speed, five at normal)
 * @example routeSeconds([[0, 0, 0]], () => 1, 1, 1.7) // 0 (nowhere to go)
 */
export function routeSeconds(points, speedAt, pace, baseSpeed) {
  let seconds = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, , z0] = points[i - 1], [x1, , z1] = points[i], length = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(length / PIECE));
    for (let k = 0; k < n; k++) {
      const mid = (k + 0.5) / n;
      seconds += (length / n) / (speedAt(Math.floor(x0 + (x1 - x0) * mid), Math.floor(z0 + (z1 - z0) * mid)) * pace * baseSpeed);
    }
  }
  return seconds;
}
