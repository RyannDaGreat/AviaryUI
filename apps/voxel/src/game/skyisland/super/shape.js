/**
 * The body of a super island: its outline, its rolling top and its underside. The top is meadow that rolls a few blocks up and down (the plan flattens pads into it
 * for buildings and fields, plan.js); the underside is a thin plate of rock with big stalactite cones hanging from it, like the rock under a mountain top that was torn out of the ground.
 *
 * Local frame as island.js: (0, 0, 0) is the middle of the top surface; the top surface block row at (x, z) is `top(x, z)`; the lowest rock block row is `-depth(x, z)`.
 * Pure generation from the site: the same site always gives the same body.
 */
import {makeNoise, fbm2, rng, smoothstep} from "../../noise.js";

/** The outline wobbles by this share of the radius (two scales: broad bays and small bites). */
const OUTLINE_WOBBLE = 0.11;
/** Rolling top: amplitude (blocks) of the hills, their wavelength (blocks), the fine bumps (blocks, wavelength), and the lowest and highest the meadow gets before pads. */
const ROLL_AMPLITUDE = 4.5, ROLL_WAVE = 46, BUMP_AMPLITUDE = 1.1, BUMP_WAVE = 13, LOWEST_TOP = -5, HIGHEST_TOP = 6;
/** The rim slopes down this many blocks over the outer RIM_SLOPE_FROM share of the radius (a worn edge rather than a cut one). */
const RIM_DROP = 2, RIM_SLOPE_FROM = 0.9;
/** Underside plate: thickness (blocks) at the rim and extra thickness at the middle, how fast it thins (power), and the noise on it (blocks). */
const PLATE_RIM = 3, PLATE_MIDDLE = 10, PLATE_POWER = 1.3, PLATE_NOISE = 1.6;
/** Stalactite cones: one per this many blocks of radius, base radius range, length range (the longest is limited by the clearance), the power that makes them pointy, the share they shorten toward the rim. */
const CONE_PER_RADIUS = 0.8, CONE_BASE = [5, 14], CONE_LENGTH_MIN = 10, CONE_POINT = 1.35, CONE_RIM_SHORTEN = 0.35, CONE_REACH = 0.92;
/** Small spikes between the cones: count per block of radius, base radius range and length range. */
const SPIKE_PER_RADIUS = 1.4, SPIKE_BASE = [1.5, 3.5], SPIKE_LENGTH = [4, 11];

/**
 * Query. The body of a site.
 *
 * @param {{seed: number, radius: number, clearance: number, spare: number}} site - a super site (site.js)
 * @returns {{reach: number, radius: number, rr: (x: number, z: number) => number, inside: (x: number, z: number) => boolean, base: (x: number, z: number) => number, depth: (x: number, z: number) => number, maxDepth: number, cell: (x: number, z: number) => number, size: number}}
 *   `rr`: 0 in the middle, 1 at the outline; `base`: the meadow's top row before pads; `depth`: blocks of rock below the top row 0 plane (0 outside); `cell`: index of (x, z) in a flat array of `size` x `size`
 */
export function makeShape(site) {
  const R = site.radius, noise = makeNoise(site.seed, "super"), rand = rng(site.seed ^ 0x9e3779b1);
  const reach = Math.ceil(R * (1 + OUTLINE_WOBBLE)) + 2, size = 2 * reach + 1, cell = (x, z) => (x + reach) * size + (z + reach);
  const rim = new Float32Array(size * size), depth = new Int16Array(size * size);
  for (let x = -reach; x <= reach; x++) for (let z = -reach; z <= reach; z++) {
    const d = Math.hypot(x, z), a = Math.atan2(z, x), c = Math.cos(a), s = Math.sin(a);
    const wobble = 0.65 * noise.n2(c * 1.1 + 3, s * 1.1) + 0.35 * noise.n2(c * 3.1, s * 3.1 + 7);
    rim[cell(x, z)] = d / (R * (1 + OUTLINE_WOBBLE * wobble));
  }
  const rr = (x, z) => (Math.abs(x) > reach || Math.abs(z) > reach) ? 2 : rim[cell(x, z)];
  for (let x = -reach; x <= reach; x++) for (let z = -reach; z <= reach; z++) {
    const r = rim[cell(x, z)];
    if (r <= 1) depth[cell(x, z)] = Math.round(PLATE_RIM + PLATE_MIDDLE * Math.pow(1 - r * r, PLATE_POWER) + PLATE_NOISE * noise.n2(x / 6 + 9, z / 6));
  }
  // stalactite cones and spikes: each lowers the underside under it to a pointed cone
  const maxLength = site.clearance - site.spare;
  const hang = (cx, cz, base, length) => {
    for (let x = Math.floor(cx - base); x <= Math.ceil(cx + base); x++) for (let z = Math.floor(cz - base); z <= Math.ceil(cz + base); z++) {
      if (Math.abs(x) > reach || Math.abs(z) > reach || rim[cell(x, z)] > 1) continue;
      const d = Math.hypot(x - cx, z - cz);
      if (d < base) depth[cell(x, z)] = Math.max(depth[cell(x, z)], Math.round(length * Math.pow(1 - d / base, CONE_POINT)));
    }
  };
  const place = (count, baseRange, lengthRange, shorten) => {
    for (let i = 0; i < count; i++) {
      const rho = Math.sqrt(rand()) * R * CONE_REACH, a = rand() * Math.PI * 2, share = rho / R;
      const length = (lengthRange[0] + rand() * (lengthRange[1] - lengthRange[0])) * (1 - shorten * share * share);
      hang(Math.cos(a) * rho, Math.sin(a) * rho, baseRange[0] + rand() * (baseRange[1] - baseRange[0]), length);
    }
  };
  place(Math.round(R * CONE_PER_RADIUS), CONE_BASE, [CONE_LENGTH_MIN, maxLength], CONE_RIM_SHORTEN);
  place(Math.round(R * SPIKE_PER_RADIUS), SPIKE_BASE, SPIKE_LENGTH, 0);
  let maxDepth = 0;
  for (let i = 0; i < depth.length; i++) maxDepth = Math.max(maxDepth, depth[i]);
  /** Pure-ish: the meadow's top row before pads: hills and bumps, worn down toward the rim. */
  const base = (x, z) => {
    const hills = ROLL_AMPLITUDE * fbm2(noise.n2, x / ROLL_WAVE + 40, z / ROLL_WAVE, 3) * 2 + BUMP_AMPLITUDE * noise.n2(x / BUMP_WAVE, z / BUMP_WAVE + 20);
    return Math.round(Math.max(LOWEST_TOP, Math.min(HIGHEST_TOP, hills)) - RIM_DROP * smoothstep(RIM_SLOPE_FROM, 1, rr(x, z)));
  };
  return {reach, radius: R, size, cell, rr, inside: (x, z) => rr(x, z) <= 1, base, depth: (x, z) => (Math.abs(x) > reach || Math.abs(z) > reach) ? 0 : depth[cell(x, z)], maxDepth};
}
