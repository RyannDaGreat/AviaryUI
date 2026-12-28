/**
 * Small drawing helpers shared by the hotel's halls (lobby, ballroom, boiler rooms): checker floors, chandeliers on chains, a lit wall band.
 * All Commands (write blocks through the column, clipped to it). World coordinates, absolute y.
 */
import {B} from "../../frame.js";

/**
 * Pure function. The points on a ring of `n` lamps round a centre, rounded to cells.
 *
 * @param {number} cx @param {number} cz - centre
 * @param {number} r - radius in blocks
 * @param {number} n - how many
 * @returns {number[][]} [[x, z], ...]
 * @example ringPoints(0, 0, 4, 4) // [[4, 0], [0, 4], [-4, 0], [0, -4]]
 */
export const ringPoints = (cx, cz, r, n) => Array.from({length: n}, (_, i) => [Math.round(cx + r * Math.cos(2 * Math.PI * i / n)), Math.round(cz + r * Math.sin(2 * Math.PI * i / n))]);

/**
 * Command. A floor of two alternating blocks in squares `size` wide, over the rectangle, at one y.
 *
 * @param {object} c - the column
 * @param {number[]} r - [x0, z0, x1, z1]
 * @param {number} y @param {number} a @param {number} b - the two block ids @param {number} size - square size
 */
export function checker(c, r, y, a, b, size) {
  const [x0, z0, x1, z1] = r, X0 = Math.max(x0, c.x0), X1 = Math.min(x1, c.x1), Z0 = Math.max(z0, c.z0), Z1 = Math.min(z1, c.z1);
  for (let z = Z0; z <= Z1; z++) for (let x = X0; x <= X1; x++) c.set(x, y, z, (Math.floor(x / size) + Math.floor(z / size)) & 1 ? b : a);
}

/**
 * Command. A chandelier: a central lamp and rings of lamps on chains of different lengths, hung from a ceiling row.
 *
 * @param {object} c - the column
 * @param {object} W - the world frame (frame(c, [0,0,0,0], 0)) for furniture
 * @param {number} cx @param {number} cz - centre
 * @param {number} ceiling - the lowest solid row (chains hang from y = ceiling - 1)
 * @param {{rings: number[][], drop: number}} s - `rings`: [[radius, lamps, chainLength], ...]; `drop`: the central chain's length
 */
export function chandelier(c, W, cx, cz, ceiling, s) {
  const chain = B("chain"), hang = (x, z, len) => {
    if (!c.hits(x, z, x, z)) return;
    c.box(x, ceiling - len, z, x, ceiling - 1, z, chain);
    W.furn("lamp_pendant_brass", x, ceiling - len - 1, z, 0);
  };
  hang(cx, cz, s.drop);
  for (const [radius, lamps, len] of s.rings) for (const [x, z] of ringPoints(cx, cz, radius, lamps)) hang(x, z, len);
}
