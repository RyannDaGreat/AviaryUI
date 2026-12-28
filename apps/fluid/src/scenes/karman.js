/**
 * Vortex street: a steady stream flows past a cylinder and sheds vortices from alternate sides, a von Kármán street.
 * Dye ports on the cylinder's shoulders colour the two rows of vortices (yellow above, blue below: where they meet in
 * the wake they mix to green), and faint threads of light released upstream (like smoke wires in a laser sheet) show
 * the whole stream bending around it.
 *
 * The stream runs along the long side of the window: left to right in landscape, top to bottom in portrait.
 * Lengths are in units of the cross-stream width, so the street looks the same at any aspect ratio.
 */

const SPEED = 0.42;  // free stream, cross-widths / s: fast enough to shed, slow enough that the street stays readable
const CYLINDER_AT = 0.32;  // cylinder centre, cross-widths downstream of the inlet: room for the upstream streaks
const CYLINDER_DIAMETER = 0.14;  // cross-widths: about 36 flow cells across, enough to resolve the shear layers that roll up
const OFF_CENTRE = 0.004;  // cross-widths: a hair of asymmetry so the wake starts to wobble without waiting for round-off
const STROUHAL = 0.21;  // shedding frequency * D / SPEED for a cylinder at moderate Reynolds number
const NUDGE = 0.25;  // rim speed of the cylinder's gentle rocking, in units of SPEED: just enough to lock the shedding rhythm
const INLET_DEPTH = 0.03;  // cross-widths: the band at the inlet where the stream is driven
const PORT_GAP = 0.012;  // cross-widths between the cylinder surface and its dye ports
const PORT_DYE = 0.12;  // pigment in a port's thread of dye (more where the boundary layer is slow): the vortex cores stay saturated
const STREAKS = 10;  // smoke-wire streaks across the stream
const STREAK_LIGHT = 0.5;  // light in a streak thread, as a fraction of its colour: visible threads, fainter than the dye
const STREAK_RADIUS = 0.0025;  // cross-widths
const PORT_RADIUS = 0.0045;  // cross-widths
const SOURCE_OVERLAP = 3;  // each fluid parcel passes under about this many successive source segments, smoothing out speed mismatch
const PORT_SPEED = 1.3;  // flow past the cylinder's shoulders, in units of SPEED (potential flow gives up to 2; the boundary layer less)
const PORT_COLORS = ["#fee000", "#38b6ff"];  // above, below: yellow and blue mix to green where the two rows meet
const STREAK_COLORS = ["#ffb070", "#9fdcff"];  // warm and cool light, alternating

/**
 * Pure function. The stream's frame for an aspect ratio: how long it is, how wide, and how to turn (downstream,
 * across) cross-width coordinates into uv.
 *
 * @param {number} aspect - width / height
 * @returns {{length: number, width: number, toUv: (s: number, n: number) => number[], dir: number[]}}
 *   length in cross-widths; width in heights; dir the stream's unit vector
 *
 * @example streamFrame(2).toUv(0, 0.5) // [0, 0.5]
 * @example streamFrame(0.5).toUv(0, 0.5) // [0.5, 1]
 * @example streamFrame(0.5).length // 2
 */
export function streamFrame(aspect) {
  if (aspect >= 1) return {length: aspect, width: 1, toUv: (s, n) => [s / aspect, n], dir: [1, 0]};
  return {length: 1 / aspect, width: aspect, toUv: (s, n) => [n, 1 - s * aspect], dir: [0, -1]};
}

/**
 * Pure function. Cross-stream positions of the upstream streaks: evenly spaced, skipping the two closest to the
 * cylinder's axis (the ports colour that band).
 *
 * @param {number} count
 * @returns {number[]} in cross-widths, 0 … 1
 *
 * @example streakPositions(4) // [0.2, 0.8]
 */
export function streakPositions(count) {
  const all = Array.from({length: count}, (_, i) => (i + 1) / (count + 1));
  return all.filter(n => Math.abs(n - 0.5) > CYLINDER_DIAMETER);
}

export default {
  id: "karman",
  name: "Vortex street",
  icon: "mdi:waves",
  description: "A cylinder sheds a street of vortices",
  params: {
    openEdges: true, gravity: 0, buoyancy: 0, weight: 0, vorticity: 0.7, velocityDissipation: 0, viscosity: 0, glowDissipation: 0.08,
    dyeDissipation: 0.04, density: 1.8, lighting: 0.4, relief: 2, gloss: 0.1, bloom: 0.6, bloomThreshold: 0.3,
    bgTop: "#0f1626", bgBottom: "#070a12", vignette: 0.3, wallColor: "#b9c2d3",
  },
  brush: {tool: "ink", color: "#fee000", size: 2},
  setup(ctx) {
    const f = streamFrame(ctx.aspect);
    const centre = f.toUv(CYLINDER_AT, 0.5 + OFF_CENTRE);
    ctx.splat({p0: centre, p1: centre, radius: CYLINDER_DIAMETER / 2 * f.width, hardness: 1, wall: 1});
    // Start with the stream already flowing everywhere, so the street forms in seconds instead of after a spin-up.
    ctx.splat({p0: f.toUv(0, 0.5), p1: f.toUv(f.length, 0.5), radius: f.width, hardness: 1, force: f.dir.map(v => v * SPEED * f.width)});
    const wake = f.toUv(CYLINDER_AT + CYLINDER_DIAMETER, 0.5);
    ctx.splat({p0: wake, p1: wake, radius: CYLINDER_DIAMETER * f.width, swirl: SPEED * f.width});  // nudge the wake to one side
  },
  update(ctx, dt, t) {
    const f = streamFrame(ctx.aspect);
    // Rock the cylinder a little at its own shedding frequency: at this grid resolution the numerical viscosity keeps
    // the wake just short of shedding by itself; a small periodic nudge lets the street form within seconds and keeps it regular.
    const centre = f.toUv(CYLINDER_AT, 0.5 + OFF_CENTRE);
    const rock = Math.sin(2 * Math.PI * STROUHAL * SPEED / CYLINDER_DIAMETER * t);
    ctx.splat({p0: centre, p1: centre, radius: CYLINDER_DIAMETER * 0.7 * f.width, swirl: NUDGE * SPEED * f.width * rock});
    ctx.splat({p0: f.toUv(INLET_DEPTH / 2, -0.1), p1: f.toUv(INLET_DEPTH / 2, 1.1), radius: INLET_DEPTH * f.width, force: f.dir.map(v => v * SPEED * f.width)});
    // Dye and light sources. Each lays a segment a few times as long as the stream travels in this step, so the threads
    // stay smooth at any frame rate (a point source leaves beads once a step carries the fluid further than its size).
    const r = CYLINDER_DIAMETER / 2 + PORT_GAP;
    [0.5 + r, 0.5 - r].forEach((n, i) => {
      const length = SPEED * PORT_SPEED * dt * SOURCE_OVERLAP;
      ctx.splat({p0: f.toUv(CYLINDER_AT, n), p1: f.toUv(CYLINDER_AT + length, n), radius: PORT_RADIUS * f.width,
        dye: ctx.pigment(PORT_COLORS[i], PORT_DYE / SOURCE_OVERLAP)});
    });
    streakPositions(STREAKS).forEach((n, i) => {
      const length = SPEED * dt * SOURCE_OVERLAP;
      ctx.splat({p0: f.toUv(INLET_DEPTH * 2, n), p1: f.toUv(INLET_DEPTH * 2 + length, n), radius: STREAK_RADIUS * f.width,
        dye: {glow: ctx.linear(STREAK_COLORS[i % STREAK_COLORS.length]).map(c => c * STREAK_LIGHT / SOURCE_OVERLAP)}});
    });
  },
};
