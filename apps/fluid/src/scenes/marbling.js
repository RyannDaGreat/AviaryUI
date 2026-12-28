/**
 * Paper marbling: drops of pigment bloom on a still, viscous bath and push the earlier drops into rings, then rakes
 * and combs drag through the bath and pull the rings into feathered patterns. When the sheet is done it holds, is
 * lifted off, and a new sheet starts in another palette.
 *
 * Drops: a 2-D incompressible flow cannot spread a drop outward (a radial push is pure divergence and the pressure
 * solve removes it), so the drops are computed exactly instead, with the area-preserving drop map of Lu, Jaffer, Jin,
 * Zhao and Mao, "Mathematical Marbling" (IEEE CG&A 2012): a drop of radius r at c moves every point p to
 *
 *   p' = c + (p - c) * sqrt(1 + r² / |p - c|²)
 *
 * Each earlier drop is kept as a polygon, moved by every later drop, and the whole pattern is painted as pigment while
 * the newest drop grows. Raking: the tines are moving velocity splats, and the fluid does the rest.
 */

const TAU = 2 * Math.PI;
const CYCLE = 40;  // seconds per sheet
const DROP_START = 0.4;  // seconds of empty bath before the first drop
const DROP_INTERVAL = 0.15;  // seconds between drops
const DROP_GROW = 0.45;  // seconds a drop takes to spread to its full size
const CENTRES = 11;  // about how many places drops fall on (rounded to a grid that fits the aspect ratio)
const ROUNDS = 4;  // drops per place: each new one pushes the older ones out into rings
const COVER = 1.7;  // total drop area / screen area: a little more than full, so no bare bath is left
const MAX_EDGE = 0.003;  // longest polygon edge after a drop, domain units (about 3 dye pixels at 1024)
const MAX_SPLIT = 10;  // edge halvings at most per drop (stretch near a drop centre is unbounded)
const PAINT = 2.2;  // pigment amount in a drop: full, opaque cover
const TINE_RADIUS = 0.007;  // domain units: a thin stylus
const WIPE = [37, 39.5];  // seconds into the sheet: the paper is lifted (a band wipes the bath from top to bottom)
const WIPE_BAND = 0.12;  // height of the lifting edge, domain units

/** Rake passes: tines in a row move across the bath along a direction; `wave` bends their paths (bouquet). */
const PASSES = [
  {start: 9, duration: 4.2, axis: "x", from: -0.05, to: 1.05, spacing: 0.16, offset: 0, wave: 0},  // gel-git, left to right
  {start: 13.8, duration: 4.2, axis: "x", from: 1.05, to: -0.05, spacing: 0.16, offset: 0.5, wave: 0},  // and back, between
  {start: 18.6, duration: 4.4, axis: "y", from: 1.05, to: -0.05, spacing: 0.055, offset: 0, wave: 0},  // fine comb, top to bottom
  {start: 23.6, duration: 5.5, axis: "x", from: -0.05, to: 1.05, spacing: 0.2, offset: 0.25, wave: 0.045},  // bouquet waves
];
const PASS_SPEED_SHAPE = 0.15;
const WAVE_LENGTH = 0.35;  // domain units between crests of a bouquet tine's path
const WAVE_PHASE = 9;  // radians of wave phase per domain unit across the rake, so neighbouring tines are out of step
const JITTER = 0.6;  // how far a drop place strays from its grid cell centre, in cells
const SIZE_SPREAD = 0.3;  // drop radii vary by this fraction around their round's size  // fraction of a pass spent easing in and out, so tines start and stop smoothly

const PALETTES = [
  ["#22306a", "#f4efe2", "#9c2230", "#d39a2c", "#2f6f68"],  // ebru: indigo, ivory, madder red, ochre, verdigris
  ["#0d1b44", "#2b9fa3", "#f4efe2", "#0f5e52", "#d9b56a"],  // sea: navy, turquoise, ivory, deep teal, sand
  ["#3c0a3a", "#e0662a", "#f4efe2", "#a8204f", "#e8b730"],  // ember: plum, burnt orange, ivory, raspberry, saffron
];

/**
 * Pure function. A seeded random generator (mulberry32).
 *
 * @param {number} seed
 * @returns {() => number} uniform in [0, 1)
 *
 * @example rng(5)() === rng(5)() // true
 */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. The drop map: where a drop of radius r at c moves a point (area preserving).
 *
 * @param {number[]} p - point
 * @param {number[]} c - drop centre
 * @param {number} r - drop radius
 * @returns {number[]}
 *
 * @example dropMap([1, 0], [0, 0], 0) // [1, 0] (a drop of no size moves nothing)
 * @example dropMap([1, 0], [0, 0], Math.sqrt(3)) // [2, 0] (the ring at distance 1 moves out to 2)
 */
export function dropMap(p, c, r) {
  const dx = p[0] - c[0], dy = p[1] - c[1];
  const d2 = dx * dx + dy * dy;
  if (d2 === 0) return [c[0] + r, c[1]];  // the exact centre goes to the rim (any rim point; it is one point of area zero)
  const k = Math.sqrt(1 + r * r / d2);
  return [c[0] + dx * k, c[1] + dy * k];
}

/**
 * Pure function. Move a closed polygon by a drop, halving edges whose image would be longer than MAX_EDGE, so curves
 * stay smooth however far they are stretched.
 *
 * @param {number[][]} pts - closed polygon (last point joins the first)
 * @param {number[]} c - drop centre
 * @param {number} r - drop radius
 * @returns {number[][]}
 *
 * @example dropPolygon([[0.001, 0], [0, 0.001], [-0.001, 0], [0, -0.001]], [0, 0], 0).length // 4 (short edges, no drop: unchanged)
 * @example dropPolygon([[0.001, 0], [0, 0.001], [-0.001, 0], [0, -0.001]], [0, 0], 0.1).length > 4 // true (stretched round the drop, so split)
 */
export function dropPolygon(pts, c, r) {
  const out = [];
  const edge = (a, b, ta, tb, depth) => {
    if (depth < MAX_SPLIT && Math.hypot(tb[0] - ta[0], tb[1] - ta[1]) > MAX_EDGE) {
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], tm = dropMap(m, c, r);
      edge(a, m, ta, tm, depth + 1);
      edge(m, b, tm, tb, depth + 1);
    } else {
      out.push(ta);
    }
  };
  const images = pts.map(p => dropMap(p, c, r));
  for (let i = 0; i < pts.length; i++) edge(pts[i], pts[(i + 1) % pts.length], images[i], images[(i + 1) % pts.length], 0);
  return out;
}

/**
 * Pure function. A circle as a polygon with edges no longer than MAX_EDGE.
 *
 * @param {number[]} c
 * @param {number} r
 * @returns {number[][]}
 *
 * @example circle([0, 0], 1).length > 100 // true
 */
export function circle(c, r) {
  const n = Math.max(16, Math.ceil(TAU * r / MAX_EDGE));
  return Array.from({length: n}, (_, i) => [c[0] + r * Math.cos(TAU * i / n), c[1] + r * Math.sin(TAU * i / n)]);
}

/**
 * Pure function. The drops of one sheet: places on a jittered grid that fits the aspect ratio, several rounds of
 * drops on each place (shrinking, so the older ones become rings), colours cycling through the palette.
 *
 * @param {number} aspect - width / height
 * @param {number} sheet - sheet number (picks the palette and the jitter)
 * @returns {{c: number[], r: number, color: string, time: number}[]} centres in domain units (x 0..aspect, y 0..1 up)
 *
 * @example dropProgram(16 / 9, 0).length // 48
 * @example dropProgram(16 / 9, 0)[0].time // 0.4
 */
export function dropProgram(aspect, sheet) {
  const rand = rng(1000 + sheet);
  const palette = PALETTES[sheet % PALETTES.length];
  const cols = Math.max(1, Math.round(Math.sqrt(CENTRES * aspect))), rows = Math.max(1, Math.round(CENTRES / cols));
  const places = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    places.push([(i + 0.5 + (rand() - 0.5) * JITTER) * aspect / cols, (j + 0.5 + (rand() - 0.5) * JITTER) / rows]);
  }
  const area = COVER * aspect / places.length;  // drop area each place gets in total
  const weights = Array.from({length: ROUNDS}, (_, k) => 1 / (k + 1.5));  // later rounds are smaller drops
  const total = weights.reduce((a, b) => a + b, 0);
  const drops = [];
  for (let k = 0; k < ROUNDS; k++) {
    const order = places.map((p, i) => [rand(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
    for (const i of order) {
      const r = Math.sqrt(area * weights[k] / total / Math.PI) * (1 + (rand() - 0.5) * SIZE_SPREAD);
      drops.push({c: places[i], r, color: palette[(i + k) % palette.length], time: DROP_START + drops.length * DROP_INTERVAL});
    }
  }
  return drops;
}

const cache = {key: "", count: 0, shapes: []};  // the pattern after the first `count` full drops of the sheet `key`

/**
 * Near-pure function (memoised in a module cache; same output for the same input). The pattern after the first
 * `count` drops at full size, plus optionally one more drop at a partial radius.
 *
 * @param {Object[]} drops - from dropProgram
 * @param {string} key - identifies the program (sheet and aspect), for the cache
 * @param {number} count - full drops
 * @param {number} [partial] - radius of drop number `count`, still spreading
 * @returns {{color: string, pts: number[][]}[]} oldest first
 *
 * @example // marbled(dropProgram(1, 0), "0:1", 2).length === 2
 */
function marbled(drops, key, count, partial) {
  if (cache.key !== key || cache.count > count) Object.assign(cache, {key, count: 0, shapes: []});
  while (cache.count < count) {
    const d = drops[cache.count];
    cache.shapes = [...cache.shapes.map(s => ({color: s.color, pts: dropPolygon(s.pts, d.c, d.r)})), {color: d.color, pts: circle(d.c, d.r)}];
    cache.count++;
  }
  if (!partial) return cache.shapes;
  const d = drops[count];
  return [...cache.shapes.map(s => ({color: s.color, pts: dropPolygon(s.pts, d.c, partial)})), {color: d.color, pts: circle(d.c, partial)}];
}

/**
 * Pure function. How far a spreading drop has grown: fast at first, then settling, like paint on size.
 *
 * @param {number} s - seconds since the drop fell
 * @returns {number} 0..1
 *
 * @example spread(0) // 0
 * @example spread(99) // 1
 */
export function spread(s) {
  const x = Math.min(Math.max(s / DROP_GROW, 0), 1);
  return 1 - (1 - x) ** 3;
}

/**
 * Command. While a drop is spreading (and on the step after it settles), repaint the whole pattern.
 *
 * @param {Object} ctx - scene context
 * @param {number} sheet
 * @param {number} c - seconds into the sheet
 * @param {number} dt - seconds
 */
function paintDrops(ctx, sheet, c, dt) {
  const drops = dropProgram(ctx.aspect, sheet);
  const fallen = drops.filter(d => d.time <= c).length;
  if (!fallen) return;
  const last = drops[fallen - 1], age = c - last.time;
  if (age - dt > DROP_GROW) return;  // settled and already painted at full size
  const shapes = marbled(drops, `${sheet}:${ctx.aspect.toFixed(4)}`, fallen - 1, last.r * spread(age));
  ctx.paintDye((g, w, h) => {
    for (const s of shapes) {
      g.fillStyle = s.color;
      g.beginPath();
      s.pts.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, x * h, (1 - y) * h));
      g.closePath();
      g.fill();
    }
  }, {density: PAINT, replace: true});
}

/**
 * Pure function. Smooth progress through a pass: eases in and out so the tines start and stop gently.
 *
 * @param {number} x - 0..1 through the pass
 * @returns {number} 0..1
 *
 * @example passProgress(0) // 0
 * @example passProgress(1) // 1
 * @example passProgress(0.5) // 0.5
 */
export function passProgress(x) {
  const e = PASS_SPEED_SHAPE;
  const v = 1 / (1 - e);  // top speed, so that the distance adds up to 1
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x < e) return v * x * x / (2 * e);
  if (x > 1 - e) return 1 - v * (1 - x) ** 2 / (2 * e);
  return v * (x - e / 2);
}

/**
 * Pure function. Where every tine of a pass is at a time, in domain units.
 *
 * @param {Object} pass - from PASSES
 * @param {number} c - seconds into the sheet
 * @param {number} aspect
 * @returns {number[][]} tine positions (empty outside the pass)
 *
 * @example tines(PASSES[0], 0, 1).length // 0
 * @example tines(PASSES[0], 11, 1).length > 0 // true
 */
export function tines(pass, c, aspect) {
  const x = (c - pass.start) / pass.duration;
  if (x < 0 || x > 1) return [];
  const along = pass.from + (pass.to - pass.from) * passProgress(x);  // fraction of the travel axis
  const span = pass.axis === "x" ? 1 : aspect, travel = pass.axis === "x" ? aspect : 1;
  const out = [];
  for (let s = (pass.offset % 1) * pass.spacing; s < span; s += pass.spacing) {
    const wave = pass.wave * Math.sin(TAU * along * travel / WAVE_LENGTH + s * WAVE_PHASE);
    out.push(pass.axis === "x" ? [along * travel, s + wave] : [s + wave, along * travel]);
  }
  return out;
}

/**
 * Command. Drag the tines of the running pass: each tine moves the fluid it passes through at its own speed.
 *
 * @param {Object} ctx - scene context
 * @param {number} c - seconds into the sheet
 * @param {number} dt - seconds
 */
function rake(ctx, c, dt) {
  const toUv = ([x, y]) => [x / ctx.aspect, y];
  for (const pass of PASSES) {
    const now = tines(pass, c, ctx.aspect), before = tines(pass, c - dt, ctx.aspect);
    if (!now.length || now.length !== before.length) continue;
    now.forEach((p, i) => {
      const q = before[i];
      const force = [(p[0] - q[0]) / dt, (p[1] - q[1]) / dt];
      ctx.splat({p0: toUv(q), p1: toUv(p), radius: TINE_RADIUS, hardness: 0.4, force});
    });
  }
}

/**
 * Command. Lift the paper: a soft band sweeps down the bath and takes the pattern with it.
 *
 * @param {Object} ctx - scene context
 * @param {number} c - seconds into the sheet
 */
function wipe(ctx, c) {
  const x = (c - WIPE[0]) / (WIPE[1] - WIPE[0]);
  if (x < 0 || x > 1) return;
  const y = 1 + WIPE_BAND - x * (1 + 2 * WIPE_BAND);  // the band's centre, from above the top to below the bottom
  ctx.splat({p0: [-1, y + WIPE_BAND], p1: [2, y + WIPE_BAND], radius: WIPE_BAND * 2, hardness: 0.6, dye: {erase: 1}});
}

export default {
  id: "marbling",
  loops: true,  // restarts by wiping the tank: a user stroke stops the loop so the painting stays
  name: "Paper marbling",
  icon: "mdi:texture",
  description: "Drops bloom into rings, then rakes comb them",
  params: {
    bgTop: "#efe6d2", bgBottom: "#e6dcc4", vignette: 0.12,
    viscosity: 0.0006, velocityDissipation: 3, vorticity: 0, turbulence: 0, pressureIterations: 40,
    buoyancy: 0, weight: 0, burnRate: 0,
    dyeDissipation: 0, glowDissipation: 1,
    density: 2.2, lighting: 0.35, relief: 2.5, gloss: 0.15,
    bloom: 0, exposure: 1,
  },
  brush: {tool: "stir", size: 1.2, modes: {stir: "push", eraser: "dye", source: "ink"}},
  setup(ctx) {},
  update(ctx, dt, t) {
    const sheet = Math.floor(t / CYCLE), c = t - sheet * CYCLE;
    if (sheet !== Math.floor((t - dt) / CYCLE)) ctx.fluid.clear({dye: true, velocity: true});
    paintDrops(ctx, sheet, c, dt);
    rake(ctx, c, dt);
    wipe(ctx, c);
  },
};
