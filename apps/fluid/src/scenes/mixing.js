/**
 * Colour mixing: two bowls of paint, each poured half and half, stirred slowly by a rod tracing a figure eight. Every
 * pass folds the two paints into thinner layers until they blend the way pigment does, not light: yellow and blue
 * become green, red and white become pink. Fresh dollops of the two parent paints keep landing in front of the rod,
 * so there are always new streaks being folded in.
 */

const BOWLS = [
  {paints: ["#fee000", "#002185"]},  // cadmium yellow + cobalt blue = green
  {paints: ["#ff2702", "#f6f2e8"]},  // cadmium red + titanium white = pink
];
const BOWL_SPAN = 0.215;  // bowl radius over the long side of the window: two bowls, their rims and a margin fill it
const BOWL_MAX = 0.4;  // heights: the largest bowl radius, leaving a margin above and below
const PAINT_AMOUNT = 2.2;  // pigment: opaque, so each paint reads as solid until it is folded thin
const RIM = 0.022;  // heights: thickness of the bowl wall, several flow cells so the bowl never leaks
const SEAM_WAVES = 2.5;  // waves along the seam between the two paints: a wavy pour, not a ruler line
const SEAM_AMPLITUDE = 0.12;  // bowl radii
const ROD_RADIUS = 0.11;  // bowl radii: a wooden stirrer
const ROD_PUSH = 1.5;  // fluid speed per unit of rod speed: a little faster than the rod, so it throws a wake
const STIR_RATE = 0.55;  // rad / s along the figure eight: about 11 s a loop, a slow, deliberate stir
const LOOP_SIZE = 0.72;  // bowl radii: half the length of the figure eight
const LOOP_WIDTH = 0.55;  // width of the figure eight over its length
const LOOP_TILT = 0.6;  // radians: the eight leans, so its lobes sweep across the seam
const PRECESSION = 0.05;  // rad / s: the eight slowly turns (a full turn in about two minutes), so it reaches every part of the bowl
const FRESH_PERIOD = 5;  // seconds between fresh dollops (alternating bowls and paints)
const FRESH_RADIUS = 0.17;  // bowl radii
const FRESH_LEAD = 1.5;  // seconds: a dollop lands where the rod will be this soon, so it is folded in at once

/**
 * Pure function. Bowl centres and inner radius for a window shape: side by side in landscape, stacked in portrait.
 *
 * @param {number} aspect - width / height
 * @returns {{centres: number[][], radius: number}} centres in heights (x from the left, y up), radius in heights
 *
 * @example bowlLayout(2).centres // [[0.5, 0.5], [1.5, 0.5]]
 * @example bowlLayout(2).radius // 0.4
 * @example bowlLayout(0.5).centres[0] // [0.25, 0.75]
 */
export function bowlLayout(aspect) {
  if (aspect >= 1) return {centres: [[aspect * 0.25, 0.5], [aspect * 0.75, 0.5]], radius: Math.min(aspect * BOWL_SPAN, BOWL_MAX)};
  return {centres: [[aspect / 2, 0.75], [aspect / 2, 0.25]], radius: Math.min(aspect * BOWL_SPAN * 2, BOWL_SPAN)};  // stacked: the height is the long side
}

/**
 * Pure function. Where a bowl's stirring rod is at time t: a leaning figure eight around the bowl centre. The second
 * bowl's eight is mirrored and half a loop behind, so the two bowls never move in step.
 *
 * @param {number[]} centre - heights
 * @param {number} radius - bowl radius, heights
 * @param {number} bowl - bowl index
 * @param {number} t - seconds
 * @returns {number[]} heights
 *
 * @example rodPosition([1, 0.5], 0.4, 0, 0) // [1, 0.5]
 * @example rodPosition([1, 0.5], 0.4, 0, 2.856).map(v => +v.toFixed(2)) // [1.21, 0.69]
 */
export function rodPosition(centre, radius, bowl, t) {
  const a = STIR_RATE * t + bowl * Math.PI;
  const mirror = bowl % 2 ? -1 : 1;
  const r = radius * LOOP_SIZE;
  const [x, y] = [r * Math.sin(a) * mirror, r * LOOP_WIDTH * Math.sin(2 * a)];
  const lean = (LOOP_TILT + PRECESSION * t) * mirror;
  return [centre[0] + x * Math.cos(lean) - y * Math.sin(lean), centre[1] + x * Math.sin(lean) + y * Math.cos(lean)];
}

/**
 * Command. Put a round dollop of fresh paint down on top of whatever is there.
 *
 * @param {Object} ctx - scene context
 * @param {number[]} at - heights
 * @param {number} radius - heights
 * @param {string} color
 */
function dollop(ctx, at, radius, color) {
  const p = [at[0] / ctx.aspect, at[1]];
  ctx.splat({p0: p, p1: p, radius, hardness: 0.85, dye: {...ctx.pigment(color, PAINT_AMOUNT), erase: 1}});  // erase: it lands on top, pure, instead of soaking in
}

export default {
  id: "mixing",
  name: "Colour mixing",
  icon: "mdi:palette-swatch",
  description: "Stirred paint blends like paint",
  params: {
    dyeDissipation: 0,  // paint in a bowl does not fade; dollops replace paint rather than pile on, so the amount stays bounded
    gravity: 0, buoyancy: 0, weight: 0, vorticity: 0, viscosity: 0.00008, velocityDissipation: 0.6,
    density: 2.4, lighting: 0.9, relief: 10, gloss: 0.45, lightAngle: 125, bloom: 0, vignette: 0.2,
    bgTop: "#30343e", bgBottom: "#1b1e25", wallColor: "#c9c2b4",
  },
  brush: {tool: "dye", color: "#fee000", size: 5},
  setup(ctx) {
    const {centres, radius} = bowlLayout(ctx.aspect);
    ctx.paintWalls((g, w, h) => {
      g.strokeStyle = "#000";
      g.lineWidth = RIM * h;
      for (const [x, y] of centres) {
        g.beginPath();
        g.arc(x * h, (1 - y) * h, (radius + RIM / 2) * h, 0, Math.PI * 2);
        g.stroke();
      }
    });
    ctx.paintDye((g, w, h) => {
      BOWLS.forEach((bowl, i) => {
        const [cx, cy] = [centres[i][0] * h, (1 - centres[i][1]) * h], r = radius * h;
        g.save();
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.clip();
        g.fillStyle = bowl.paints[0];
        g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
        g.fillStyle = bowl.paints[1];
        g.beginPath();  // the second paint fills one side of a wavy seam through the centre
        g.moveTo(cx + r, cy - r);
        for (let s = -1; s <= 1.0001; s += 0.02) g.lineTo(cx + Math.sin(s * Math.PI * SEAM_WAVES) * SEAM_AMPLITUDE * r, cy + s * r);
        g.lineTo(cx + r, cy + r);
        g.fill();
        g.restore();
      });
    }, {density: PAINT_AMOUNT});
  },
  update(ctx, dt, t) {
    const {centres, radius} = bowlLayout(ctx.aspect);
    centres.forEach((c, i) => {
      const p0 = rodPosition(c, radius, i, t - dt), p1 = rodPosition(c, radius, i, t);
      const force = [(p1[0] - p0[0]) / dt * ROD_PUSH, (p1[1] - p0[1]) / dt * ROD_PUSH];
      ctx.splat({p0: [p0[0] / ctx.aspect, p0[1]], p1: [p1[0] / ctx.aspect, p1[1]], radius: ROD_RADIUS * radius, force});
    });
    const k = Math.floor(t / FRESH_PERIOD);
    if (k > 0 && Math.floor((t - dt) / FRESH_PERIOD) !== k) {
      const i = k % BOWLS.length;
      const color = BOWLS[i].paints[Math.floor(k / BOWLS.length) % 2];
      dollop(ctx, rodPosition(centres[i], radius, i, t + FRESH_LEAD), FRESH_RADIUS * radius, color);
    }
  },
};
