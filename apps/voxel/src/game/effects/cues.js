/**
 * Helpers for cues: a cue is one named event of a device (a button pressed, a bridge built, a portal entered) that makes a sound AND a picture
 * (sparks, a ring of light, a kick of the view) in one place, so the two cannot drift apart and a test can call every cue and see that it made a sound
 * (tests/lab_cues.mjs). A cue table maps a cue name to `(game, at, options) => void`; `makeCue` turns a table into the function the runtime calls.
 */

/** Seconds a ring of particles lives by default, and its default number of particles. */
const RING_LIFE = 0.5, RING_COUNT = 22;

/**
 * Pure function. Points on an ellipse in a plane: centre + ax * cos * a + bx * sin * b.
 *
 * @param {number[]} c - [x, y, z] centre
 * @param {number[]} ax - [x, y, z] unit vector of the first axis
 * @param {number[]} bx - [x, y, z] unit vector of the second axis
 * @param {number} a - radius along ax (blocks)
 * @param {number} b - radius along bx (blocks)
 * @param {number} n - how many points
 * @returns {number[][]} n points [x, y, z]
 *
 * @example ringPoints([0, 0, 0], [1, 0, 0], [0, 1, 0], 2, 1, 4).map(p => p.map(v => +v.toFixed(2))) // [[2, 0, 0], [0, 1, 0], [-2, 0, 0], [0, -1, 0]]
 */
export function ringPoints(c, ax, bx, a, b, n) {
  return Array.from({length: n}, (_, i) => {
    const t = (i / n) * Math.PI * 2, x = Math.cos(t) * a, y = Math.sin(t) * b;
    return c.map((v, k) => v + ax[k] * x + bx[k] * y);
  });
}

/**
 * Command. Plays a sound at a point, or at the listener when `at` is null.
 *
 * @param {object} g - game (sound)
 * @param {string} name - a registered sound
 * @param {number[]|null} at - [x, y, z] or null
 * @param {object} [opts] - audio.js play options (volume, pitch, delay, occlude)
 */
export function hear(g, name, at, opts = {}) {
  if (at) g.sound(name, at[0], at[1], at[2], opts); else g.sound(name, undefined, undefined, undefined, opts);
}

/**
 * Command. A ring of particles round a point in a plane. `radial` is the speed along the radius as a share of the radius per second (positive
 * flies outward, negative falls inward: `-1 / life` arrives at the centre just as the particles die); `along` is a speed (blocks
 * per second) along `n`, the plane's normal.
 *
 * @param {object} g - game (particles)
 * @param {{c: number[], ax: number[], bx: number[], n?: number[], a: number, b: number, rgb: number[], radial?: number, along?: number, count?: number, size?: number, life?: number, gravity?: number}} o
 */
export function ringBurst(g, {c, ax, bx, n = [0, 0, 0], a, b, rgb, radial = 1, along = 0, count = RING_COUNT, size = 0.07, life = RING_LIFE, gravity = 0}) {
  for (const p of ringPoints(c, ax, bx, a, b, count)) {
    const r = p.map((v, k) => v - c[k]);
    g.particles.add(p, r.map((v, k) => v * radial + n[k] * along), rgb, size * (0.7 + 0.6 * Math.random()), life * (0.8 + 0.4 * Math.random()), gravity);
  }
}

/**
 * Query. Turns a cue table into the function the runtime calls.
 *
 * @param {Object<string, (g: object, at: number[]|null, o: object) => void>} table
 * @param {string} label - for the error of an unknown name
 * @returns {(g: object, name: string, at?: number[]|null, o?: object) => void} throws for a name not in the table
 */
export function makeCue(table, label) {
  return (g, name, at = null, o = {}) => {
    const run = table[name];
    if (!run) throw new Error(`${label}: unknown cue "${name}"`);
    run(g, at, o);
  };
}
