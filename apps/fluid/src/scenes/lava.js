/**
 * Lava lamp: wax (heavy, glowing pigment) pools at the bottom of a glass lamp drawn as walls. Every few seconds a hot
 * blob swells out of the pool; its heat lift beats the pigment's weight, so it rises, cools on the way up (cooling),
 * grows heavy again and sinks back into the pool. High viscosity and drag keep it slow, round and lazy. The engine has no
 * surface tension, so the pinch-off is scripted (wax moves from the pool into the bud); the rise and fall are physics.
 *
 * Lamp geometry is in lamp heights, measured up from the bottom of the base. Wide windows get three lamps.
 */

const BASE_TOP = 0.24;  // lamp heights: the metal base, flaring down to the table
const GLASS_TOP = 0.86;  // lamp heights: where the glass meets the cap
const CAP_TOP = 0.97;
const BASE_FOOT = 0.19;  // half-widths, lamp heights
const BASE_WAIST = 0.105;
const GLASS_BOTTOM_HW = 0.14;
const GLASS_TOP_HW = 0.055;
const GLASS_TAPER = 1.6;  // exponent of the glass taper: above 1 the bottle keeps its width low down and narrows near the top
const CAP_TOP_HW = 0.04;
const GLASS_THICKNESS = 0.014;  // lamp heights: at least two flow cells, so the glass never leaks
const LAMP_FLOOR = 0.03;  // heights from the bottom of the window to the table

const WAX_AMOUNT = 1.6;  // pigment per unit area of wax: dense and opaque
const HEATER_HEAT = 0.1;  // temperature of the whole heater plate: keeps the pool warm and restless, below the lift-off point
const BUD_HEAT = 0.9;  // temperature of a budding blob: well past the lift-off point (weight * WAX_AMOUNT / buoyancy)
const BUD_RADIUS = 0.05;  // lamp heights: the size of a blob as it swells out of the pool
const POOL_DEPTH = 0.085;  // lamp heights: depth of the wax pool at the middle of the glass
const BUD_TIME = 0.6;  // seconds a blob takes to swell out of the pool
const BUD_PERIOD = 4.6;  // seconds between blobs in one lamp (each lamp a little slower, so they drift out of step)
const BUD_TAKE = 0.65;  // fraction of the pool under a bud that goes into it: wax has no surface tension here, so the
                        // pinch-off a real lamp gets for free is done by moving the wax from the pool into the blob
const WAX_GLOW = 0.45;  // light the wax gives off per unit of its colour: warm wax glows (and blooms); pigment alone never does
const WAX_FADE = 0.04;  // per second, for both the wax pigment and its glow, so the light always sits exactly on the wax
const LIQUID_GLOW = 0.18;  // how brightly the liquid is lit: a backdrop for the wax, never brighter than it
const LIQUID_REFRESH = 2;  // seconds between top-ups of the liquid's light, which fades with the wax glow (one glow channel)
const TOPUP_PERIOD = 7;  // seconds between fresh wax drops into each pool: balances the slow dye fade, so the lamp never empties

/**
 * Pure function. Half-width of the inside of the glass at a height.
 *
 * @param {number} y - lamp heights from the bottom of the base, between BASE_TOP and GLASS_TOP
 * @returns {number} lamp heights
 *
 * @example glassHalfWidth(0.24) // 0.14
 * @example glassHalfWidth(0.86).toFixed(3) // "0.055"
 * @example glassHalfWidth(0.55) > 0.1 // true
 */
export function glassHalfWidth(y) {
  const s = Math.min(1, Math.max(0, (y - BASE_TOP) / (GLASS_TOP - BASE_TOP)));
  return GLASS_BOTTOM_HW + (GLASS_TOP_HW - GLASS_BOTTOM_HW) * Math.pow(s, GLASS_TAPER);
}

/**
 * Pure function. A repeatable pseudo-random number in [0, 1) for an integer.
 *
 * @param {number} n
 * @returns {number}
 *
 * @example hash01(3) === hash01(3) // true
 * @example hash01(4) >= 0 && hash01(4) < 1 // true
 */
export function hash01(n) {
  const s = Math.sin(n * 91.7 + 17.3) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Pure function. The budding blob of one lamp at time t: whether one is swelling out of the pool, how far along, and
 * where across the pool.
 *
 * @param {number} lamp - lamp index
 * @param {number} t - seconds
 * @returns {{on: boolean, progress: number, x: number, count: number}} progress 0 … 1 through the swelling,
 *   x in glass half-widths (-1 … 1), count = blobs so far
 *
 * @example budding(0, 0.3).on // true
 * @example budding(0, 0.3).progress // 0.5
 * @example budding(0, 2).on // false
 * @example budding(0, 5).count // 1
 */
export function budding(lamp, t) {
  const period = BUD_PERIOD * (1 + 0.13 * lamp);
  const local = t + lamp * 1.7;
  const count = Math.floor(local / period);
  const progress = (local - count * period) / BUD_TIME;
  return {on: progress < 1, progress, x: (hash01(count * 7 + lamp) - 0.5) * 1.1, count};
}

/**
 * Pure function. Where the lamps stand for a window shape: one big lamp, or three when there is room.
 *
 * @param {number} aspect - width / height
 * @returns {{cx: number, size: number, wax: string[], liquid: string}[]} cx in heights from the left, size = lamp height
 *   in heights, wax = the pigments its wax drops alternate between, liquid = the colour the lit liquid glows
 *
 * @example lampLayout(0.6).length // 1
 * @example lampLayout(16 / 9).length // 3
 */
export function lampLayout(aspect) {
  const big = Math.min(0.9, aspect * 0.9 / (2 * BASE_FOOT));  // a narrow portrait window shrinks the lamp until its foot fits
  const centre = {cx: aspect / 2, size: big, wax: ["#ff5200", "#ff2d0a"], liquid: "#1f3a9e"};
  if (aspect < 1.3) return [centre];
  const gap = Math.min(0.56, aspect * 0.3);
  return [
    {cx: aspect / 2 - gap, size: 0.72, wax: ["#ff2b7a", "#d4148c"], liquid: "#0f5a8a"},
    centre,
    {cx: aspect / 2 + gap, size: 0.72, wax: ["#ffc400", "#ff9d00"], liquid: "#6a1460"},
  ];
}

/**
 * Command. Draw one lamp's walls (base, glass outline, cap) on a canvas, y down.
 *
 * @param {CanvasRenderingContext2D} g
 * @param {{cx: number, size: number}} lamp
 * @param {number} px - canvas pixels per height
 */
function drawLamp(g, lamp, px) {
  const X = x => (lamp.cx + x * lamp.size) * px;
  const Y = y => (1 - LAMP_FLOOR - y * lamp.size) * px;
  g.fillStyle = g.strokeStyle = "#000";
  g.beginPath();  // base: foot, waist, shoulder
  g.moveTo(X(-BASE_FOOT), Y(0));
  g.quadraticCurveTo(X(-BASE_WAIST * 0.8), Y(BASE_TOP * 0.45), X(-GLASS_BOTTOM_HW - GLASS_THICKNESS), Y(BASE_TOP));
  g.lineTo(X(GLASS_BOTTOM_HW + GLASS_THICKNESS), Y(BASE_TOP));
  g.quadraticCurveTo(X(BASE_WAIST * 0.8), Y(BASE_TOP * 0.45), X(BASE_FOOT), Y(0));
  g.closePath();
  g.fill();
  g.beginPath();  // cap: a rounded dome
  g.moveTo(X(-GLASS_TOP_HW - GLASS_THICKNESS), Y(GLASS_TOP));
  g.quadraticCurveTo(X(-CAP_TOP_HW * 1.4), Y(CAP_TOP), X(0), Y(CAP_TOP));
  g.quadraticCurveTo(X(CAP_TOP_HW * 1.4), Y(CAP_TOP), X(GLASS_TOP_HW + GLASS_THICKNESS), Y(GLASS_TOP));
  g.closePath();
  g.fill();
  g.lineWidth = GLASS_THICKNESS * lamp.size * px;
  for (const side of [-1, 1]) {  // glass: two tapered walls
    g.beginPath();
    for (let y = BASE_TOP; y <= GLASS_TOP + 1e-9; y += 0.01) g.lineTo(X(side * (glassHalfWidth(y) + GLASS_THICKNESS / 2)), Y(y));
    g.stroke();
  }
}

/**
 * Command. Light a lamp's liquid: light (glow), not pigment, so it never mixes into the wax colour. An evenly lit liquid
 * stays even however the flow stirs it; it fades with the wax glow, so update tops it up now and then.
 *
 * @param {Object} ctx - scene context
 * @param {{cx: number, size: number, liquid: string}} lamp
 * @param {number} amount - glow added, as a fraction of the liquid colour
 */
function fillLiquid(ctx, lamp, amount) {
  ctx.paintDye((g, w, h) => {
    const X = x => (lamp.cx + x * lamp.size) * h;
    const Y = y => (1 - LAMP_FLOOR - y * lamp.size) * h;
    const light = g.createLinearGradient(0, Y(BASE_TOP), 0, Y(GLASS_TOP));
    light.addColorStop(0, lamp.liquid);
    light.addColorStop(1, "#000000");  // the bulb is in the base: the liquid is brightest at the bottom
    g.fillStyle = light;
    g.beginPath();
    for (let y = BASE_TOP; y <= GLASS_TOP + 1e-9; y += 0.01) g.lineTo(X(-glassHalfWidth(y)), Y(y));
    for (let y = GLASS_TOP; y >= BASE_TOP - 1e-9; y -= 0.01) g.lineTo(X(glassHalfWidth(y)), Y(y));
    g.fill();
  }, {pigment: false, glow: amount});
}

/**
 * Command. Pour a pool of wax into the bottom of a lamp.
 *
 * @param {Object} ctx - scene context
 * @param {{cx: number, size: number, wax: string[]}} lamp
 */
function pourPool(ctx, lamp) {
  ctx.paintDye((g, w, h) => {
    const X = x => (lamp.cx + x * lamp.size) * h;
    const Y = y => (1 - LAMP_FLOOR - y * lamp.size) * h;
    g.fillStyle = lamp.wax[0];
    g.beginPath();
    g.ellipse(X(0), Y(BASE_TOP), GLASS_BOTTOM_HW * lamp.size * h, POOL_DEPTH * lamp.size * h, 0, 0, Math.PI * 2);
    g.fill();
  }, {density: WAX_AMOUNT, glow: WAX_GLOW});
}

/**
 * Command. Drop a fresh hot blob of wax into a lamp's pool.
 *
 * @param {Object} ctx
 * @param {{cx: number, size: number, wax: string[]}} lamp
 * @param {string} color
 * @param {number} x - lamp heights from the centre line
 * @param {number} y - lamp heights from the bottom of the base
 * @param {number} radius - lamp heights
 * @param {number} heat - temperature
 */
function addBlob(ctx, lamp, color, x, y, radius, heat) {
  const p = [(lamp.cx + x * lamp.size) / ctx.aspect, LAMP_FLOOR + y * lamp.size];
  const glow = ctx.linear(color).map(c => c * WAX_GLOW);  // the same light per area as the poured pool
  ctx.splat({p0: p, p1: p, radius: radius * lamp.size, hardness: 0.6, dye: {...ctx.pigment(color, WAX_AMOUNT), heat, glow}});
}

export default {
  id: "lava",
  name: "Lava lamp",
  icon: "mdi:lava-lamp",
  description: "Warm wax rises, cools and sinks",
  params: {
    gravity: 0.6, buoyancy: 1, weight: 0.12, cooling: 0.35, viscosity: 0.0025, viscosityIterations: 40, velocityDissipation: 2,
    vorticity: 0, dyeDissipation: WAX_FADE, glowDissipation: WAX_FADE, density: 2.4, lighting: 0.85, relief: 5, gloss: 0.6, lightAngle: 110,
    fire: 0, bloom: 0.55, bloomThreshold: 0.3, exposure: 0.95, vignette: 0.45,
    bgTop: "#1c1230", bgBottom: "#07050d", wallColor: "#474d5e",
  },
  brush: {tool: "dye", color: "#ff5200", size: 5},
  setup(ctx) {
    const lamps = lampLayout(ctx.aspect);
    ctx.paintWalls((g, w, h) => lamps.forEach(l => drawLamp(g, l, h)));
    lamps.forEach((l, i) => {
      fillLiquid(ctx, l, LIQUID_GLOW);
      pourPool(ctx, l);
      addBlob(ctx, l, l.wax[1], 0.03 * (i - 1), 0.48, 0.055, BUD_HEAT * 0.7);  // one blob already on its way up
      addBlob(ctx, l, l.wax[0], -0.02, 0.74, 0.04, 0);  // and one sinking from the top
    });
  },
  update(ctx, dt, t) {
    const lamps = lampLayout(ctx.aspect);
    if (Math.floor(t / LIQUID_REFRESH) !== Math.floor((t - dt) / LIQUID_REFRESH)) {
      lamps.forEach(l => fillLiquid(ctx, l, LIQUID_GLOW * (1 - Math.exp(-WAX_FADE * LIQUID_REFRESH))));  // replaces what faded since the last top-up
    }
    lamps.forEach((l, i) => {
      const hw = GLASS_BOTTOM_HW * l.size;
      const uv = (x, y) => [(l.cx + x) / ctx.aspect, LAMP_FLOOR + y * l.size];
      ctx.splat({p0: uv(-hw * 0.8, BASE_TOP + 0.03), p1: uv(hw * 0.8, BASE_TOP + 0.03), radius: 0.035 * l.size, dye: {heat: HEATER_HEAT}});
      const bud = budding(i, t);
      if (bud.on) {  // the pool under the bud thins while a hot blob swells up out of it
        const x = bud.x * hw * 0.5, share = dt / BUD_TIME;
        const pool = uv(x, BASE_TOP + POOL_DEPTH * 0.6), blob = uv(x, BASE_TOP + POOL_DEPTH + bud.progress * BUD_RADIUS);  // the blob sits on the pool, so its heat barely touches it
        const color = l.wax[bud.count % 2];
        ctx.splat({p0: pool, p1: pool, radius: BUD_RADIUS * l.size, dye: {erase: 1 - Math.pow(1 - BUD_TAKE, share)}});
        ctx.splat({p0: blob, p1: blob, radius: BUD_RADIUS * l.size, hardness: 0.7,
          dye: {...ctx.pigment(color, WAX_AMOUNT * share), heat: BUD_HEAT, glow: ctx.linear(color).map(c => c * WAX_GLOW * share)}});
      }
      const k = Math.floor((t + i * 2.3) / TOPUP_PERIOD);
      if (Math.floor((t - dt + i * 2.3) / TOPUP_PERIOD) !== k) addBlob(ctx, l, l.wax[k % 2], (hash01(k + 50 * i) - 0.5) * GLASS_BOTTOM_HW, BASE_TOP + 0.05, 0.045, 0);
    });
  },
};
