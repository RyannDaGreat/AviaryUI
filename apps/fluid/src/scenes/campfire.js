/**
 * Campfire: crossed logs (walls with bark relief) behind a row of stones, flames from fuel-and-heat sources that
 * wobble out of step, black-body glow, smoke that rises and curls away, and sparks that fly up and cool from yellow to
 * red.
 *
 * The flames are emitters, so they survive saving the scene. Update adds what emitters cannot: a gentle updraft over
 * the fire (without it one big eddy can lay the flames flat for seconds), flare-ups (puffs of fuel at random spots)
 * and sparks (each a little ballistic path drawn as a glowing streak whose tail fades fast).
 */
import {hash01} from "./util.js";

const TAU = 2 * Math.PI;
const GROUND = 0.07;  // stone centres sit this high above the bottom edge (domain units)
const STONE_CORNERS = 9;  // corners of a stone's outline: enough to look lumpy, few enough not to look round
const WOOD_GROOVES = 26;  // bark grooves per log
const GROOVE_DEPTH = 0.16;  // how far a groove lowers the wall value; it stays above one half, so it is still solid
const FLARE_RATE = 2.2;  // flare-ups per second
const FLARE_FUEL = 0.9;  // fuel in one flare-up
const SPARK_RATE = 5;  // sparks per second
const SPARK_LIFE = [0.9, 2.4];  // seconds, shortest and longest
const SPARK_SPEED = [0.35, 0.75];  // launch speed, heights / s
const SPARK_GLOW = 8;  // light at a spark's head when it is born
const SPARK_SIZE = 0.0022;  // spark radius, domain units
const SPARK_DRAG = 1.1;  // per second: sparks slow down as they rise
const FLAME_SIZE = 1.3;  // scales every flame source: broad sources make full tongues rather than thin filaments
const DRAFT_SPEED = 0.12;  // heights / s: the gentle updraft a fire draws above itself, so eddies cannot blow it flat
const SPARK_COLORS = ["#fff2b0", "#ffb347", "#ff6a1a", "#c41e00"];  // from birth to death: they cool as they fly


/**
 * Pure function. Linear interpolation.
 *
 * @param {number} a
 * @param {number} b
 * @param {number} t
 * @returns {number}
 *
 * @example lerp(2, 4, 0.5) // 3
 */
function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Pure function. Fire layout scale for an aspect ratio: the fire is sized by the short side, so it fits portrait too.
 *
 * @param {number} aspect - width / height
 * @returns {number}
 *
 * @example fireScale(16 / 9) // 1
 * @example fireScale(0.6) // 0.6
 */
export function fireScale(aspect) {
  return Math.min(aspect, 1);
}

/**
 * Pure function. Offset from the fire's centre (domain units, y up) to uv.
 *
 * @param {number} x - domain units from the screen's centre line
 * @param {number} y - domain units from the bottom
 * @param {number} aspect
 * @returns {number[]} [u, v]
 *
 * @example toUv(0, 0.5, 2) // [0.5, 0.5]
 * @example toUv(0.5, 0, 2) // [0.75, 0]
 */
export function toUv(x, y, aspect) {
  return [0.5 + x / aspect, y];
}

/**
 * Pure function. The logs as capsules {a, b, r} in fire units (multiply by fireScale): two crossed logs leaning on a
 * back log.
 *
 * @returns {{a: number[], b: number[], r: number}[]}
 *
 * @example logs().length // 3
 */
export function logs() {
  return [
    {a: [-0.21, 0.135], b: [0.21, 0.125], r: 0.032},
    {a: [-0.25, 0.09], b: [0.17, 0.2], r: 0.036},
    {a: [0.25, 0.09], b: [-0.15, 0.215], r: 0.036},
  ];
}

/**
 * Pure function. The stones around the fire as circles {c, r} in fire units.
 *
 * @param {() => number} rand - uniform random in [0, 1)
 * @returns {{c: number[], r: number}[]}
 *
 * @example stones(() => 0.5).length // 9
 */
export function stones(rand) {
  const out = [];
  for (let i = 0; i < 9; i++) {
    const x = lerp(-0.4, 0.4, i / 8) + (rand() - 0.5) * 0.03;
    out.push({c: [x, GROUND * (0.75 + 0.5 * rand())], r: 0.03 + 0.022 * rand()});
  }
  return out;
}

/**
 * Pure function. Where a spark is, how bright and what colour, a given time after its birth. Each spark is a light
 * ballistic path: launched up and out, slowed by drag, pushed sideways by a wobble.
 *
 * @param {number} n - spark number (its random numbers come from a hash of it)
 * @param {number} age - seconds since birth
 * @param {number} S - fire scale
 * @returns {{x: number, y: number, life: number, alive: boolean}} position in domain units (x from the centre line,
 *   y from the bottom), life fraction used
 *
 * @example spark(3, 0, 1).alive // true
 * @example spark(3, 99, 1).alive // false
 */
export function spark(n, age, S) {
  const h = i => hash01(n * 8 + i);
  const life = lerp(SPARK_LIFE[0], SPARK_LIFE[1], h(0));
  const angle = (h(1) - 0.5) * 0.9;  // radians from straight up
  const speed = lerp(SPARK_SPEED[0], SPARK_SPEED[1], h(2)) * Math.sqrt(S);
  const travel = (1 - Math.exp(-SPARK_DRAG * age)) / SPARK_DRAG;  // distance per unit launch speed under linear drag
  const sway = 0.04 * S * Math.sin(TAU * (0.6 + h(3)) * age + TAU * h(4)) * age;
  const x = (h(5) - 0.5) * 0.18 * S + Math.sin(angle) * speed * travel + sway;
  const y = 0.24 * S + Math.cos(angle) * speed * travel;
  return {x, y, life: age / life, alive: age >= 0 && age < life};
}

/**
 * Pure function. Colour along evenly spaced "#rrggbb" stops, as linear rgb.
 *
 * @param {(hex: string) => number[]} linear - hex to linear rgb
 * @param {string[]} stops
 * @param {number} t - 0..1
 * @returns {number[]}
 *
 * @example rampLinear(h => [parseInt(h.slice(1, 3), 16) / 255, 0, 0], ["#000000", "#ff0000"], 0.5)[0] // 0.5
 */
export function rampLinear(linear, stops, t) {
  const x = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  const [a, b] = [linear(stops[i]), linear(stops[i + 1])];
  return a.map((v, k) => lerp(v, b[k], x - i));
}

/**
 * Command. Draw the logs and stones as walls. Bark grooves lower the wall value a little (still solid), which the
 * renderer shades as relief.
 *
 * @param {Object} ctx - scene context
 * @param {number} S - fire scale
 */
function paintWood(ctx, S) {
  const rand = ctx.random;
  ctx.paintWalls((g, w, h) => {
    const px = ([x, y]) => [(0.5 + x * S / ctx.aspect) * w, (1 - y * S) * h];
    g.lineCap = "round";
    g.fillStyle = g.strokeStyle = "#000000";
    for (const s of stones(rand)) {
      g.beginPath();
      for (let i = 0; i < STONE_CORNERS; i++) {  // a lumpy, flattened round: river stones, not coins
        const a = TAU * i / STONE_CORNERS, k = s.r * (0.8 + 0.35 * rand());
        const [x, y] = px([s.c[0] + Math.cos(a) * k * 1.3, s.c[1] + Math.sin(a) * k * 0.85]);
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath();
      g.lineJoin = "round";
      g.lineWidth = 0.012 * S * h;
      g.fill();
      g.stroke();
    }
    for (const log of logs()) {
      const [ax, ay] = px(log.a), [bx, by] = px(log.b);
      g.globalCompositeOperation = "source-over";
      g.lineWidth = 2 * log.r * S * h;
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();
      g.globalCompositeOperation = "destination-out";  // grooves: take a little alpha away along the grain
      g.lineWidth = Math.max(1, 0.004 * S * h);
      for (let i = 0; i < WOOD_GROOVES; i++) {
        const across = (rand() - 0.5) * 1.6 * log.r * S * h, t0 = rand() * 0.8, t1 = t0 + 0.1 + rand() * 0.3;
        const nx = -(by - ay), ny = bx - ax, nl = Math.hypot(nx, ny);
        g.strokeStyle = `rgba(0, 0, 0, ${GROOVE_DEPTH})`;
        g.beginPath();
        g.moveTo(lerp(ax, bx, t0) + nx / nl * across, lerp(ay, by, t0) + ny / nl * across);
        g.lineTo(lerp(ax, bx, t1) + nx / nl * across, lerp(ay, by, t1) + ny / nl * across);
        g.stroke();
      }
      g.strokeStyle = "#000000";
    }
  });
}

/**
 * Command. Place the flame and coal sources: fire emitters along the top of the logs, each wobbling at its own rate.
 *
 * @param {Object} ctx - scene context
 * @param {number} S - fire scale
 */
function placeFlames(ctx, S) {
  const flames = [
    {x: -0.12, y: 0.2, size: 2.8, speed: 0.26, flow: 0.8, wobble: 18, wobbleRate: 0.9},
    {x: -0.05, y: 0.23, size: 3.0, speed: 0.3, flow: 0.8, wobble: 14, wobbleRate: 0.6},
    {x: 0.025, y: 0.235, size: 3.0, speed: 0.3, flow: 0.8, wobble: 16, wobbleRate: 0.75},
    {x: 0.1, y: 0.205, size: 2.8, speed: 0.26, flow: 0.75, wobble: 20, wobbleRate: 1.1},
    {x: -0.17, y: 0.16, size: 2.0, speed: 0.18, flow: 0.5, wobble: 25, wobbleRate: 1.3},
    {x: 0.17, y: 0.165, size: 2.0, speed: 0.18, flow: 0.5, wobble: 25, wobbleRate: 1.2},
    {x: 0, y: 0.17, size: 2.6, speed: 0.15, flow: 0.6, wobble: 30, wobbleRate: 0.5},
  ];
  flames.forEach((f, i) => {
    const [x, y] = toUv(f.x * S, f.y * S, ctx.aspect);
    ctx.addEmitter({x, y, angle: 0, speed: f.speed * Math.sqrt(S), size: f.size * FLAME_SIZE * S, tool: "fire", color: "#ffffff", flow: f.flow,
      hardness: 0.2, wobble: f.wobble, wobbleRate: f.wobbleRate, phase: i * 0.37});
  });
}

/**
 * Command. Flare-ups: puffs of fuel at random spots on the logs at a steady average rate.
 *
 * @param {Object} ctx - scene context
 * @param {number} S - fire scale
 * @param {number} dt - seconds
 * @param {number} t - seconds
 */
function flare(ctx, S, dt, t) {
  const first = Math.floor((t - dt) * FLARE_RATE) + 1, last = Math.floor(t * FLARE_RATE);
  for (let n = first; n <= last; n++) {
    const uv = toUv((hash01(n * 3) - 0.5) * 0.3 * S, (0.19 + 0.05 * hash01(n * 3 + 1)) * S, ctx.aspect);
    ctx.splat({p0: uv, p1: uv, radius: 0.03 * S, dye: {fuel: FLARE_FUEL * (0.5 + hash01(n * 3 + 2)), heat: 1}, force: [0, 0.5 * Math.sqrt(S)]});
  }
}

/**
 * Command. Keep a gentle updraft over the fire (the draft a real fire draws), so a large eddy cannot lay the flames
 * flat; it only raises the upward speed where it is lower.
 *
 * @param {Object} ctx - scene context
 * @param {number} S - fire scale
 */
function draft(ctx, S) {
  ctx.splat({p0: toUv(0, 0.26 * S, ctx.aspect), p1: toUv(0, 0.6 * S, ctx.aspect), radius: 0.14 * S, force: [0, DRAFT_SPEED * Math.sqrt(S)]});
}

/**
 * Command. Draw every live spark as a short glowing streak from where it was a step ago to where it is now.
 *
 * @param {Object} ctx - scene context
 * @param {number} S - fire scale
 * @param {number} dt - seconds
 * @param {number} t - seconds
 */
function sparks(ctx, S, dt, t) {
  const newest = Math.floor(t * SPARK_RATE), oldest = Math.floor((t - SPARK_LIFE[1]) * SPARK_RATE);
  for (let n = Math.max(0, oldest); n <= newest; n++) {
    const age = t - n / SPARK_RATE;
    const now = spark(n, age, S), before = spark(n, age - dt, S);
    if (!now.alive || !before.alive) continue;
    const fade = (1 - now.life) ** 1.5;
    const glow = rampLinear(ctx.linear, SPARK_COLORS, now.life).map(c => c * SPARK_GLOW * fade);
    ctx.splat({p0: toUv(before.x, before.y, ctx.aspect), p1: toUv(now.x, now.y, ctx.aspect), radius: SPARK_SIZE * Math.sqrt(S), hardness: 0.5, dye: {glow}});
  }
}

export default {
  id: "campfire",
  name: "Campfire",
  icon: "mdi:campfire",
  description: "Flickering flames, smoke and sparks",
  params: {
    bgTop: "#060a18", bgBottom: "#1c0e07", vignette: 0.55, wallColor: "#3a2619",
    viscosity: 0, velocityDissipation: 0.8, vorticity: 9, turbulence: 1.2, turbScale: 10, openEdges: false, sharp: false,  // soft advection: flames read as tongues, not filaments
    gravity: 1, buoyancy: 1.5, cooling: 1.7, burnRate: 2.6, ignition: 0.25, heatRelease: 1, soot: 0.4, sootColor: "#6d6560",
    dyeDissipation: 0.28, glowDissipation: 16, fuelDissipation: 0.5,  // only sparks use glow: a fast fade keeps their tails short
    density: 1.3, lighting: 0.5, relief: 3, gloss: 0,
    fire: 1.6, glowGain: 1, bloom: 0.5, bloomThreshold: 0.9, exposure: 1,
  },
  brush: {tool: "fire", size: 3},
  setup(ctx) {
    const S = fireScale(ctx.aspect);
    paintWood(ctx, S);
    placeFlames(ctx, S);
  },
  update(ctx, dt, t) {
    const S = fireScale(ctx.aspect);
    draft(ctx, S);
    flare(ctx, S, dt, t);
    sparks(ctx, S, dt, t);
  },
};
