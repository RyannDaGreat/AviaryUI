/**
 * Galaxy swirl: a two-armed spiral of glowing star dust and coloured nebula turning in dark space.
 *
 * Setup paints the whole galaxy at once (the sky's stars as pigment, the arms, disk stars and core as light), so the
 * first frame is already a galaxy. Update keeps it alive: nested swirls hold a differential rotation (fast core, slow
 * rim); clumps of light are fed along two log-spiral arms whose pattern turns with the gas at mid-disk, so inner
 * clumps run ahead into feathered spurs while old light fades; dark dust lanes are carved along each arm's trailing
 * edge; new stars keep being born in the disk and orbit into arcs.
 *
 * The still sky keeps its pigment stars sharp forever. Inside the moving disk everything is light that fades, because
 * pigment there would slowly smear into a grey haze under the sharp (MacCormack) advection.
 */
import {hash01} from "./util.js";

const TAU = 2 * Math.PI;
const DISK_FILL = 0.46;  // disk radius / half of the short side: the galaxy nearly fills the screen with a dark margin
const ARMS = 2;
const PITCH_TAN = 0.32;  // tan of the arm pitch angle (about 18°): a typical open spiral
const ARM_INNER = 0.12;  // arms start this far out (fraction of the disk radius); inside is the bulge
const ARM_SPREAD = 0.3;  // radians of scatter across an arm: knots sit beside the spine, not on it
const PATTERN_PERIOD = 45;  // seconds per turn of the arm pattern: slow and stately
const COROTATION = 0.6;  // the gas orbits with the arms at this fraction of the disk radius, so arms stay sharp
const SWIRL_RINGS = [0.1, 0.16, 0.24, 0.33, 0.44, 0.57, 0.72, 0.88, 1.05];  // radii (fraction of the disk) of the nested swirls; close together so the rotation curve is smooth and shear stays laminar
const SPIN = 1;  // +1 counter-clockwise; the arms trail behind the spin
const SKY_STARS = 900;  // pigment stars outside the disk, where the gas is still, so they stay sharp and never fade
const SKY_CLEAR = 1.08;  // no sky stars inside this many disk radii: moving pigment would smear into haze
const DISK_STAR_RATE = 50;  // light stars born per second inside the disk; they orbit into arcs and fade
const DISK_STAR_SEED = 260;  // disk stars painted at setup
const DISK_STAR_GLOW = 2.5;  // light at a disk star's centre
const DISK_STAR_SIZE = 0.0016;  // disk star radius, domain units (a pixel or two)
const STAR_SALT = 7e6;  // offsets the stars' hash numbers from the clumps', so stars do not sit on the clumps fed at the same moment
const SEED_CLUMPS = 1400;  // clumps painted per arm at setup, standing in for the feeding that has not happened yet
const FEED_RATE = 120;  // clumps fed per second per arm
const CLUMP_GLOW = 0.6;  // light in one fed clump (linear rgb at its centre)
const KNOT_CHANCE = 0.08;  // fraction of clumps that are pink star-forming knots
const CLOUD_CHANCE = 0.3;  // fraction of clumps that are broad faint clouds: they make the arms read as bands, not bead strings
const LANE_OFFSET = -0.13;  // radians: dust lanes run along the trailing edge of each arm, where fed light never drifts
const LANE_WIDTH = 0.03;  // dust lane half-width, fraction of the disk radius
const LANE_ERASE = 0.45;  // per second: how fast a lane clears the light inside it
const LANE_INNER = 0.25;  // lanes start outside the bulge (inside it they read as scratches)
const LANE_PIECES = 32;  // straight pieces per lane, evenly spaced in angle so the lane bends smoothly
const LANE_BATCH = 4;  // lane pieces carved per arm per step: often enough that the lane looks continuous, not dashed
const CORE_GLOW = 0.9;  // light fed per second into the bulge
const HAZE_GLOW = 0.035;  // light fed per second over the whole disk: the diffuse glow of unresolved stars

// Colours from the core outwards: hot old stars in the bulge, blue young stars and pink nebulae in the arms.
const CORE_COLOR = "#ffc98a";
const ARM_COLORS = ["#ffd7a8", "#c9d8ff", "#7fa6ff", "#6a7dff", "#9a6bff"];
const KNOT_COLOR = "#ff4f9a";
const HAZE_COLOR = "#3b4cff";
const STAR_COLORS = ["#ffffff", "#dfe8ff", "#fff1d6", "#9aa6c0", "#6c7488", "#c9d6ff"];


/**
 * Pure function. Angle of a trailing logarithmic spiral arm at a radius.
 *
 * @param {number} r - radius (any unit, same as r0)
 * @param {number} r0 - radius where the arm is at angle theta0
 * @param {number} theta0 - radians
 * @returns {number} radians
 *
 * @example spiralAngle(1, 1, 0.5) // 0.5
 * @example spiralAngle(Math.E, 1, 0) // -1 / 0.3 (outer parts trail a counter-clockwise spin)
 */
export function spiralAngle(r, r0, theta0) {
  return theta0 - SPIN * Math.log(r / r0) / PITCH_TAN;
}

/**
 * Pure function. Mix two "#rrggbb" colours.
 *
 * @param {string} a
 * @param {string} b
 * @param {number} t - 0 gives a, 1 gives b
 * @returns {string}
 *
 * @example mixHex("#000000", "#ffffff", 0.5) // "#808080"
 * @example mixHex("#ff0000", "#0000ff", 0) // "#ff0000"
 */
export function mixHex(a, b, t) {
  const ca = parseInt(a.slice(1), 16), cb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((ca >> s) & 255) * (1 - t) + ((cb >> s) & 255) * t);
  return "#" + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0");
}

/**
 * Pure function. Colour along a gradient of stops at a position.
 *
 * @param {string[]} stops - "#rrggbb", evenly spaced from 0 to 1
 * @param {number} t - 0..1
 * @returns {string}
 *
 * @example gradient(["#000000", "#ffffff"], 1) // "#ffffff"
 * @example gradient(["#000000", "#ff0000", "#ffffff"], 0.25) // "#800000"
 */
export function gradient(stops, t) {
  const x = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  return mixHex(stops[i], stops[i + 1], x - i);
}

/**
 * Pure function. Disk radius in domain units (height = 1) for an aspect ratio, so the galaxy fits portrait screens too.
 *
 * @param {number} aspect - width / height
 * @returns {number}
 *
 * @example diskRadius(16 / 9) // 0.46
 * @example diskRadius(0.5) // 0.23
 */
export function diskRadius(aspect) {
  return DISK_FILL * Math.min(aspect, 1);
}

/**
 * Pure function. A point at polar coordinates around the screen centre, in uv (y up).
 *
 * @param {number} r - domain units
 * @param {number} theta - radians, counter-clockwise from +x
 * @param {number} aspect
 * @returns {number[]} [u, v]
 *
 * @example polarUv(0, 0, 2) // [0.5, 0.5]
 * @example polarUv(0.5, 0, 2) // [0.75, 0.5]
 */
export function polarUv(r, theta, aspect) {
  return [0.5 + r * Math.cos(theta) / aspect, 0.5 + r * Math.sin(theta)];
}

/**
 * Pure function. Arm pattern angle at time t.
 *
 * @param {number} t - seconds
 * @returns {number} radians
 *
 * @example patternAngle(0) // 0
 */
function patternAngle(t) {
  return SPIN * TAU * t / PATTERN_PERIOD;
}

/**
 * Pure function. One clump of arm light from four uniform random numbers: where it sits, how big and what colour.
 * Clumps crowd towards the inner arm and scatter across it; a few are small bright pink knots, some are broad faint
 * clouds.
 *
 * @param {number[]} u - four numbers in [0, 1)
 * @param {number} arm - arm index
 * @param {number} pattern - pattern angle, radians
 * @param {number} R - disk radius, domain units
 * @returns {{r: number, theta: number, size: number, color: string, glow: number}} size in domain units, glow scale
 *
 * @example armClump([0, 0.5, 0.5, 0.5], 0, 0, 1).r // 0.12 (the inner end of the arm)
 * @example armClump([0.5, 0.5, 0.5, 0.99], 0, 0, 1).glow // 0.22 (a broad faint cloud)
 * @example armClump([0.5, 0.5, 0.5, 0.01], 1, 0, 1).color // "#ff4f9a" (a knot)
 */
export function armClump(u, arm, pattern, R) {
  const f = ARM_INNER + (1 - ARM_INNER) * u[0] ** 1.3;
  const r = R * f;
  const theta = spiralAngle(r, R * ARM_INNER, pattern + arm * TAU / ARMS) + (u[1] - 0.5) * 2 * ARM_SPREAD * (1.2 - f) + (u[2] - 0.5) * 0.15;
  if (u[3] < KNOT_CHANCE) return {r, theta, size: R * (0.006 + 0.01 * u[2]), color: KNOT_COLOR, glow: 2.2};
  if (u[3] > 1 - CLOUD_CHANCE) return {r, theta: theta + (u[1] - 0.5) * ARM_SPREAD, size: R * (0.04 + 0.05 * f), color: gradient(ARM_COLORS, f * 0.9 + 0.1), glow: 0.22};
  return {r, theta, size: R * (0.008 + 0.022 * u[2] * f), color: gradient(ARM_COLORS, f), glow: 0.6 + 0.8 * u[1]};
}

/**
 * Pure function. Where a disk star sits, from two uniform random numbers: an exponential disk like real galaxies.
 *
 * @param {number[]} u - two numbers in [0, 1)
 * @param {number} R - disk radius, domain units
 * @returns {{r: number, theta: number}}
 *
 * @example diskStar([0, 0.25], 1) // {r: 0, theta: Math.PI / 2}
 */
export function diskStar(u, R) {
  return {r: R * Math.min(1, -Math.log(1 - u[0] * 0.95) * 0.32), theta: u[1] * TAU};
}

/**
 * Command. Paint the sky behind the galaxy: pigment dots from white to dim grey, kept out of the moving disk.
 *
 * @param {Object} ctx - scene context
 * @param {number} R - disk radius, domain units
 */
function paintSky(ctx, R) {
  const rand = ctx.random;
  ctx.paintDye((g, w, h) => {
    for (let i = 0; i < SKY_STARS; i++) {
      const [u, v] = [rand(), rand()];
      const size = (0.45 + rand() ** 4 * 1.4) * h / 1024;
      const color = STAR_COLORS[Math.floor(rand() * STAR_COLORS.length)];
      if (Math.hypot((u - 0.5) * ctx.aspect, v - 0.5) < R * SKY_CLEAR) continue;
      g.fillStyle = color;
      g.beginPath();
      g.arc(u * w, (1 - v) * h, size, 0, TAU);
      g.fill();
    }
  }, {density: 3});
}

/**
 * Command. Draw a soft round blob on a 2D canvas.
 *
 * @param {CanvasRenderingContext2D} g
 * @param {number[]} uv - centre, y up
 * @param {number} size - radius, domain units
 * @param {string} color - "#rrggbb"
 * @param {number} alpha - 0..1 at the centre
 */
function blob(g, uv, size, color, alpha) {
  const {width: w, height: h} = g.canvas;
  const [x, y, s] = [uv[0] * w, (1 - uv[1]) * h, size * h];
  const grad = g.createRadialGradient(x, y, 0, x, y, s);
  grad.addColorStop(0, color + Math.round(Math.min(alpha, 1) * 255).toString(16).padStart(2, "0"));
  grad.addColorStop(1, color + "00");
  g.fillStyle = grad;
  g.fillRect(x - s, y - s, 2 * s, 2 * s);
}

/**
 * Command. Paint the light: a faint blue haze over the disk, the arms as many clumps (the same clumps the feeding
 * adds later) and the golden bulge.
 *
 * @param {Object} ctx - scene context
 * @param {number} R - disk radius, domain units
 */
function paintLight(ctx, R) {
  const rand = ctx.random;
  ctx.paintDye(g => {
    g.globalCompositeOperation = "lighter";
    blob(g, [0.5, 0.5], R * 1.05, HAZE_COLOR, 0.12);
    for (let arm = 0; arm < ARMS; arm++) {
      for (let i = 0; i < SEED_CLUMPS; i++) {
        const c = armClump([rand(), rand(), rand(), rand()], arm, 0, R);
        blob(g, polarUv(c.r, c.theta, ctx.aspect), c.size, c.color, 0.22 * c.glow);
      }
    }
    for (let i = 0; i < DISK_STAR_SEED; i++) {
      const star = diskStar([rand(), rand()], R);
      blob(g, polarUv(star.r, star.theta, ctx.aspect), DISK_STAR_SIZE * 1.5, STAR_COLORS[i % 3], 1);
    }
  }, {pigment: false, glow: 1.2});
  ctx.paintDye(g => {
    g.globalCompositeOperation = "lighter";
    blob(g, [0.5, 0.5], R * 0.3, CORE_COLOR, 0.8);
    blob(g, [0.5, 0.5], R * 0.09, "#fff4e0", 1);
  }, {pigment: false, glow: 1.6});
}

/**
 * Command. Hold the differential rotation: nested swirls, each spinning the gas inside it at the same rim speed, so
 * the angular speed falls with radius (the core turns fastest).
 *
 * @param {Object} ctx - scene context
 * @param {number} R - disk radius, domain units
 */
function spin(ctx, R) {
  const speed = TAU / PATTERN_PERIOD * COROTATION * R;  // flat rotation curve: this speed at every radius
  for (const ring of SWIRL_RINGS) ctx.splat({p0: [0.5, 0.5], p1: [0.5, 0.5], radius: R * ring, hardness: 0.5, swirl: SPIN * speed});
}

/**
 * Command. Feed fresh clumps of light along the arms at a steady rate (as many per second whatever the frame rate),
 * placed by a hash of the clump number so a run is the same every time.
 *
 * @param {Object} ctx - scene context
 * @param {number} R - disk radius, domain units
 * @param {number} dt - seconds
 * @param {number} t - seconds
 */
function feedArms(ctx, R, dt, t) {
  const first = Math.floor((t - dt) * FEED_RATE * ARMS) + 1, last = Math.floor(t * FEED_RATE * ARMS);
  for (let n = first; n <= last; n++) {
    const u = [0, 1, 2, 3].map(i => hash01(n * 4 + i));
    const c = armClump(u, n % ARMS, patternAngle(t), R);
    const uv = polarUv(c.r, c.theta, ctx.aspect);
    ctx.splat({p0: uv, p1: uv, radius: c.size, dye: {glow: ctx.linear(c.color).map(v => v * CLUMP_GLOW * c.glow)}});
  }
}

/**
 * Command. Carve dark dust lanes: erase a little light along the trailing edge of each arm. The lane pieces take
 * turns (LANE_BATCH per arm each step, spread along the arm), each erasing as much as a full round would.
 *
 * @param {Object} ctx - scene context
 * @param {number} R - disk radius, domain units
 * @param {number} dt - seconds
 * @param {number} t - seconds
 */
function carveLanes(ctx, R, dt, t) {
  const rounds = LANE_PIECES / LANE_BATCH;  // steps until every piece has had its turn
  const step = Math.round(t / dt) % rounds;
  for (let arm = 0; arm < ARMS; arm++) {
    const at = f => polarUv(R * f, spiralAngle(R * f, R * ARM_INNER, patternAngle(t) + arm * TAU / ARMS) + SPIN * LANE_OFFSET, ctx.aspect);
    for (let b = 0; b < LANE_BATCH; b++) {
      const piece = step + b * rounds;
      const f0 = LANE_INNER ** (1 - piece / LANE_PIECES), f1 = LANE_INNER ** (1 - (piece + 1) / LANE_PIECES);  // even steps of log radius = even steps of angle
      ctx.splat({p0: at(f0), p1: at(f1), radius: R * LANE_WIDTH * (0.6 + (f0 + f1) / 2), hardness: 0, dye: {erase: Math.min(1, LANE_ERASE * dt * rounds)}});
    }
  }
}

/**
 * Command. Light new stars in the disk at a steady rate (placed by a hash of the star number).
 *
 * @param {Object} ctx - scene context
 * @param {number} R - disk radius, domain units
 * @param {number} dt - seconds
 * @param {number} t - seconds
 */
function feedStars(ctx, R, dt, t) {
  const first = Math.floor((t - dt) * DISK_STAR_RATE) + 1, last = Math.floor(t * DISK_STAR_RATE);
  for (let n = first; n <= last; n++) {
    const star = diskStar([hash01(n * 2 + STAR_SALT), hash01(n * 2 + STAR_SALT + 1)], R);
    const uv = polarUv(star.r, star.theta, ctx.aspect);
    ctx.splat({p0: uv, p1: uv, radius: DISK_STAR_SIZE, dye: {glow: ctx.linear(STAR_COLORS[n % 3]).map(v => v * DISK_STAR_GLOW)}});
  }
}

/**
 * Command. Keep the bulge and the faint disk glowing.
 *
 * @param {Object} ctx - scene context
 * @param {number} R - disk radius, domain units
 * @param {number} dt - seconds
 */
function feedCore(ctx, R, dt) {
  ctx.splat({p0: [0.5, 0.5], p1: [0.5, 0.5], radius: R * 0.14, dye: {glow: ctx.linear(CORE_COLOR).map(c => c * CORE_GLOW * dt)}});
  for (const [size, share] of [[1.1, 0.5], [0.55, 0.5]]) {  // two soft layers: brighter towards the middle, like a real disk
    ctx.splat({p0: [0.5, 0.5], p1: [0.5, 0.5], radius: R * size, dye: {glow: ctx.linear(HAZE_COLOR).map(c => c * HAZE_GLOW * share * dt)}});
  }
}

export default {
  id: "galaxy",
  name: "Galaxy swirl",
  icon: "mdi:orbit",
  description: "A spiral of star dust turning in space",
  params: {
    bgTop: "#070a18", bgBottom: "#030309", vignette: 0.5,
    viscosity: 0, velocityDissipation: 1.2, vorticity: 2.5, turbulence: 0,  // no curl noise: it acts everywhere and would smear the still sky
    buoyancy: 0, weight: 0, burnRate: 0,
    dyeDissipation: 0, glowDissipation: 0.38,
    density: 1.4, lighting: 0, relief: 0, gloss: 0,
    glowGain: 1, bloom: 0.55, bloomThreshold: 0.8, exposure: 1.1,
  },
  brush: {tool: "glow", color: "#9ec3ff", size: 3},
  setup(ctx) {
    const R = diskRadius(ctx.aspect);
    paintSky(ctx, R);
    paintLight(ctx, R);
    spin(ctx, R);
  },
  update(ctx, dt, t) {
    const R = diskRadius(ctx.aspect);
    spin(ctx, R);
    feedArms(ctx, R, dt, t);
    feedStars(ctx, R, dt, t);
    carveLanes(ctx, R, dt, t);
    feedCore(ctx, R, dt);
  },
};
