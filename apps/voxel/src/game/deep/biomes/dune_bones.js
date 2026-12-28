/**
 * The Great Worm of the Ash Dunes (ash_dunes.js): the bones of a dune worm as long as a street, lying in the basin at the middle of the dunes. Its tail lies buried, its spine comes up out of the ash
 * in three arches with ribs hanging down from them like the legs of a bridge, and the neck rises in a bend to a skull that looks down on the arches, 40 blocks over the floor, with amber in its
 * sockets that glows through the haze. Built with the Fossil Gallery's bone builder (fossil_bones.js), so it is one set of voxels by column like theirs: a pure function of nothing.
 *
 * Local frame: `u` along the spine (tail at 0, head at about 60), `v` across it, `y` up from the first air cell over the floor (y 0).
 */
import {builder, ribPair, skull, modelFrom, BONE} from "./fossil_bones.js";

/** The spine's knots [u, height]: a tail that lies low, three arches (the middle one the highest) with a dip between each, then the neck's rise and bend to the skull. */
const SPINE = [[0, 0.8], [8, 2], [14, 3.5], [21, 11], [28, 3], [35, 13], [42, 3], [48, 8], [54, 19], [58, 30], [58.5, 38]];
/** The spine winds across the floor: a wave of this amplitude and wavelength (blocks) along u, calm in the neck. */
const WIND = {amp: 5, wave: 13, calmFrom: 46};
/** Radius of the spine at the tail end, in the body, and at the neck's top (blocks). */
const THICK = {tail: 0.8, body: 1.8, neck: 1.3}, TAIL_RUN = 14, NECK_FROM = 48, NECK_RUN = 10;
/** A vertebra knob every KNOB samples; a rib pair every RIB samples between the first and last arch; one rib in BROKEN is snapped (and how much of it stands). */
const KNOB = 3, RIB = 2, BROKEN = 4, BROKEN_KEEP = 0.5;
/** The skull: size (1 is a rex's skull, 11 long), teeth per row, its back's u, and its middle's height. */
const SKULL = {size: 1.35, teeth: 7, u: 61, y: 40};
/** Spine samples per block of spine. */
const STEP = 1;

/**
 * Pure function. Catmull-Rom point (u, y) at fraction t (0..1) between knots p1 and p2, with p0 and p3 their neighbours.
 *
 * @example splineAt([[0, 0], [1, 1], [2, 1], [3, 0]], 1, 0)[1] // 1
 * @example splineAt([[0, 0], [1, 1], [2, 1], [3, 0]], 1, 0.5)[0] // 1.5
 */
export function splineAt(knots, i, t) {
  const [p0, p1, p2, p3] = [knots[Math.max(0, i - 1)], knots[i], knots[i + 1], knots[Math.min(knots.length - 1, i + 2)]];
  const at = k => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t ** 3);
  return [at(0), at(1)];
}

/**
 * Pure function. The spine's radius at u: the tail swells to the body over TAIL_RUN blocks, the neck thins over the last NECK_RUN.
 *
 * @example thickAt(0) // 0.8
 * @example thickAt(30) // 1.8
 * @example thickAt(60) // 1.3
 */
export const thickAt = u => u < TAIL_RUN ? THICK.tail + (THICK.body - THICK.tail) * u / TAIL_RUN : u > NECK_FROM ? THICK.body + (THICK.neck - THICK.body) * Math.min(1, (u - NECK_FROM) / NECK_RUN) : THICK.body;

/**
 * Pure function. The spine as samples [u, y, v, radius], one every STEP of arc.
 *
 * @returns {number[][]}
 * @example spineSamples()[0][0] // 0 (the tail's end)
 * @example Math.max(...spineSamples().map(s => s[1])) > 35 // true (the neck rises over the arches)
 */
export function spineSamples() {
  const out = [];
  for (let i = 0; i < SPINE.length - 1; i++) {
    const n = Math.max(1, Math.round(Math.hypot(SPINE[i + 1][0] - SPINE[i][0], SPINE[i + 1][1] - SPINE[i][1]) / STEP));
    for (let k = 0; k < n; k++) {
      const [u, y] = splineAt(SPINE, i, k / n), calm = Math.min(1, Math.max(0, (WIND.calmFrom - u) / 8));
      out.push([u, y, WIND.amp * Math.sin(u / WIND.wave) * calm, thickAt(u)]);
    }
  }
  return out;
}

/** Command. Builds the skeleton into a builder. */
function build() {
  const b = builder(), samples = spineSamples();
  samples.forEach(([u, y, v, r], i) => {
    b.ball(u, y, v, r, r, r, BONE);
    if (i % KNOB === 0) { b.ball(u, y, v, r + 0.7, r + 0.5, r + 0.7, BONE); b.tube([u, y + r, v], [u, y + r + 2.2, v], 0.5, 0.25, BONE); } // a knob and the spike over it
    if (i % RIB === 0 && between(u, 15, 47) && y > 3) ribPair(b, u, v, y - 0.5, 3.2 + y * 0.18, Math.round(y - 0.5), (i / RIB) % BROKEN === 1 ? BROKEN_KEEP : 1, 0.6);
  });
  skull(b, SKULL.u, SKULL.y, 0, SKULL.size, SKULL.teeth);
  return b;
}
const between = (u, lo, hi) => u >= lo && u <= hi;

let MODEL = null;
/**
 * Pure function (memoized). The worm skeleton's model: `at(u, v)` gives the column's voxels as [y, kind, ...] (fossil_bones.js modelFrom), `u`, `v` its reach.
 *
 * @returns {{at: (u: number, v: number) => number[]|undefined, count: number, u: number[], v: number[], height: number, head: number[]}}
 * @example wormModel().height > 40 // true
 * @example wormModel().u[0] <= 0 // true (the tail's end)
 */
export const wormModel = () => MODEL ??= modelFrom("worm", build());

/** Where the hoard chest lies, in local (u, v): on the floor under the middle arch, a block off the spine's wave. */
export const CHEST = {u: 38, v: Math.round(WIND.amp * Math.sin(38 / WIND.wave)) + 3};
/** The u of the middle of the skeleton: the lens's middle is put here so the bones lie either side of it. */
export const MIDDLE_U = 30;
