/**
 * Ink in water: drops of pigment fall into a still tank on a repeating score. Each heavy drop rolls up into a vortex
 * ring (a mushroom plume in 2-D); a drop that follows another into its wake mixes with it like real paint
 * (cobalt + yellow = green, magenta + yellow = red-orange, cobalt + magenta = violet, teal + yellow = leaf green).
 */

const INK = {
  cobalt: "#0a3fd0",
  violet: "#5a1f9a",
  yellow: "#fee000",
  magenta: "#c0005e",
  red: "#ff2702",
  teal: "#0095a8",
};

/**
 * The score: one cycle of drops. at = seconds into the cycle, x = across the tank (0 left … 1 right).
 * Pairs at nearly the same x a moment apart: the second drop chases the first plume and mixes into it.
 */
const SCORE = [
  {at: 0.0, x: 0.30, ink: "cobalt"},
  {at: 0.8, x: 0.31, ink: "yellow"},
  {at: 2.6, x: 0.72, ink: "magenta"},
  {at: 4.4, x: 0.52, ink: "yellow"},
  {at: 5.1, x: 0.515, ink: "magenta"},
  {at: 7.0, x: 0.16, ink: "violet"},
  {at: 8.6, x: 0.84, ink: "cobalt"},
  {at: 9.3, x: 0.83, ink: "magenta"},
  {at: 11.2, x: 0.40, ink: "red"},
  {at: 12.4, x: 0.64, ink: "teal"},
  {at: 13.1, x: 0.645, ink: "yellow"},
];
const ODD_CYCLE_INKS = {cobalt: "teal", teal: "cobalt", red: "violet", violet: "red"};  // every other cycle trades these, so the pairings change
const CYCLE = 15;  // seconds per score cycle: the last pair has time to open before the next cycle starts
const JITTER = 0.16;  // each cycle shifts every drop sideways by up to ± half this (width fractions), so cycles never repeat exactly
const MARGIN = 0.07;  // keep drops this far (width fractions) from the side walls, where a plume would only smear along the glass
const DROP_Y = 0.95;  // drops enter just below the surface
const DROP_RADIUS = 0.045;  // heights: a fat drop from a pipette
const DROP_AMOUNT = 5;  // pigment in one whole drop: opaque at the head, so the plume stays dark while it thins out
const DRIP_TIME = 0.3;  // seconds the pipette keeps dripping: the head first, then a tapering tail that becomes the stem
const DROP_SPEED = 0.4;  // heights / s at entry: the splash that starts the ring rolling
const SETTLE_BAND = 0.08;  // heights: ink that reaches the floor settles out of view here, so the tank never silts up
const SETTLE_RATE = 2;  // per second: how fast settled ink disappears from the floor band

/**
 * Pure function. A repeatable pseudo-random number in [0, 1) for an integer.
 *
 * @param {number} n
 * @returns {number}
 *
 * @example hash01(7) === hash01(7) // true
 * @example hash01(1) >= 0 && hash01(1) < 1 // true
 */
export function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Pure function. The drops dripping at time t, each with its x for that cycle and how far through its drip it is. Every
 * other cycle is mirrored left to right and trades some inks, so a long watch never sees the same picture twice.
 *
 * @param {number} t - seconds
 * @returns {{x: number, ink: string, index: number, phase: number}[]} phase 0 (first contact) … 1 (last of the tail)
 *
 * @example activeDrops(0.1).map(d => d.ink) // ["cobalt"]
 * @example activeDrops(0.15)[0].phase // 0.5
 * @example activeDrops(0.5).length // 0
 * @example activeDrops(15.1)[0].ink // "teal"
 */
export function activeDrops(t) {
  const drops = [];
  const cycle = Math.floor(t / CYCLE);
  for (const c of [cycle - 1, cycle]) {
    SCORE.forEach((d, i) => {
      const phase = (t - c * CYCLE - d.at) / DRIP_TIME;
      if (phase < 0 || phase >= 1) return;
      const shift = c <= 0 ? 0 : (hash01(c) - 0.5) * JITTER;  // a pair shares its cycle's shift, so it still lines up
      const odd = Math.abs(c) % 2 === 1;
      const x = (odd ? 1 - d.x : d.x) + shift;
      const ink = odd ? ODD_CYCLE_INKS[d.ink] ?? d.ink : d.ink;
      drops.push({x: Math.min(1 - MARGIN, Math.max(MARGIN, x)), ink, index: c * SCORE.length + i, phase});
    });
  }
  return drops;
}

/**
 * Command. Let one dripping drop add this step's share of ink: most at first contact, tapering off into a thin tail.
 *
 * @param {Object} ctx - scene context
 * @param {{x: number, ink: string, index: number, phase: number}} drop
 * @param {number} dt - seconds
 */
function drip(ctx, drop, dt) {
  const tilt = (hash01(drop.index + 1000) - 0.5) * 0.08;  // heights / s sideways: real drops never fall perfectly plumb
  const taper = 1 - drop.phase;
  const amount = DROP_AMOUNT * (dt / DRIP_TIME) * 2 * taper;  // 2 * taper averages to 1 over the drip
  const p = [drop.x, DROP_Y];
  ctx.splat({p0: p, p1: p, radius: DROP_RADIUS * (0.4 + 0.6 * taper), hardness: 0.4, dye: ctx.pigment(INK[drop.ink], amount), force: [tilt, -DROP_SPEED]});
}

export default {
  id: "ink",
  name: "Ink in water",
  icon: "mdi:water-outline",
  description: "Drops curl into plumes and mix",
  params: {
    bgTop: "#f3f6f7", bgBottom: "#c8d6de", vignette: 0.18,
    gravity: 1, weight: 0.25, buoyancy: 0, vorticity: 3, velocityDissipation: 0.05, turbulence: 0,
    dyeDissipation: 0.06, density: 2.4, lighting: 0, relief: 0, gloss: 0, bloom: 0,
  },
  brush: {tool: "ink", color: INK.cobalt, size: 3},
  setup() {},
  update(ctx, dt, t) {
    for (const drop of activeDrops(t)) drip(ctx, drop, dt);
    ctx.splat({p0: [-0.1, 0], p1: [1.1, 0], radius: SETTLE_BAND, dye: {erase: SETTLE_RATE * dt}});
  },
};
