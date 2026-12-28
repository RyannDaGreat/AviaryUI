/**
 * Logo to smoke: an original logo (a standing penguin and the words PENGUIN FLUID in a hand-built geometric
 * alphabet) is painted crisp and holds still. Then a fuse runs along the baseline, the paint (soaked in fuel) catches
 * fire letter by letter, and the logo burns away into flame, coloured smoke and soot that curl up and out of the top.
 * When the smoke has cleared, the logo is painted again and the cycle repeats.
 */

const TAU = 2 * Math.PI;
const CYCLE = 16;  // seconds per cycle: paint, hold, burn, smoke, clear
const HOLD = 3.5;  // seconds the crisp logo holds before the fuse is lit
const FUSE = 3;  // seconds the fuse takes to run along the whole baseline
const FADE_START = 10;  // the remaining smoke starts to thin out this many seconds into the cycle
const FADE_RATE = 0.6;  // per second at full strength: how fast the last smoke thins before the logo comes back
const LOGO_FILL = 0.84;  // the logo spans at most this fraction of the screen's width and height
const STROKE = 0.2;  // letter stroke width, in cap heights
const TRACKING = 0.34;  // gap between letters, in cap heights
const WORD_GAP = 0.75;  // gap between the two words, in cap heights
const PENGUIN_HEIGHT = 2.3;  // penguin height, in cap heights (from the head to the feet)
const PENGUIN_TOP = 1.3;  // the penguin's head top sits this far above its drawing origin, in cap heights
const PENGUIN_FEET = 0.95;  // the penguin's feet sit this far below its drawing origin, in cap heights
const STACK_GAP = 0.5;  // gap between penguin and text, in cap heights
const PAINT = 1.6;  // pigment amount where the logo is opaque: a full, crisp cover
const FUEL = 1.1;  // fuel soaked into the paint
const FUSE_HEAT = 1;  // temperature of the fuse spark (above ignition, so the paint catches)
const FUSE_SIZE = 0.012;  // fuse spark radius, domain units
const FUSE_GLOW = "#ffd27a";
const FUSE_BRIGHTNESS = 3;  // light added per step at the fuse spark: a bright point that blooms
const PENGUIN_CATCH = 0.5;  // seconds the penguin's feet are heated when the fuse is lit
const PENGUIN_FOOTING = 0.3;  // half-width of the heated strip under the penguin's feet, in cap heights
const WHOLE_FIELD = 4;  // a splat radius (domain units) that covers every screen shape

const INK = {body: "#141a2a", belly: "#f6f2e8", beak: "#ff8a00", eye: "#0b0b10", words: ["#f6f2e8", "#ffb000"]};

/**
 * Glyphs of the logo alphabet: width (cap heights) and a path drawn with a round-capped stroke in a box whose cap
 * height is 1 and y points down.
 */
const GLYPHS = {
  P: {w: 0.58, draw: g => { g.moveTo(0, 1); g.lineTo(0, 0); g.lineTo(0.3, 0); g.arc(0.3, 0.27, 0.27, -Math.PI / 2, Math.PI / 2); g.lineTo(0, 0.54); }},
  E: {w: 0.52, draw: g => { g.moveTo(0.52, 0); g.lineTo(0, 0); g.lineTo(0, 1); g.lineTo(0.52, 1); g.moveTo(0, 0.5); g.lineTo(0.42, 0.5); }},
  N: {w: 0.68, draw: g => { g.moveTo(0, 1); g.lineTo(0, 0); g.lineTo(0.68, 1); g.lineTo(0.68, 0); }},
  G: {w: 0.82, draw: g => { g.ellipse(0.42, 0.5, 0.42, 0.5, 0, -0.75, 0.38, true); g.lineTo(0.8, 0.56); g.lineTo(0.5, 0.56); }},
  U: {w: 0.66, draw: g => { g.moveTo(0, 0); g.lineTo(0, 0.64); g.ellipse(0.33, 0.64, 0.33, 0.36, 0, Math.PI, 0, true); g.lineTo(0.66, 0); }},
  I: {w: 0, draw: g => { g.moveTo(0, 0); g.lineTo(0, 1); }},
  F: {w: 0.52, draw: g => { g.moveTo(0.52, 0); g.lineTo(0, 0); g.lineTo(0, 1); g.moveTo(0, 0.5); g.lineTo(0.42, 0.5); }},
  L: {w: 0.5, draw: g => { g.moveTo(0, 0); g.lineTo(0, 1); g.lineTo(0.5, 1); }},
  D: {w: 0.66, draw: g => { g.moveTo(0, 0); g.lineTo(0, 1); g.lineTo(0.2, 1); g.ellipse(0.2, 0.5, 0.46, 0.5, 0, Math.PI / 2, -Math.PI / 2, true); g.closePath(); }},
};

/**
 * Pure function. Width of a word in cap heights (stroke included).
 *
 * @param {string} word - letters from GLYPHS
 * @returns {number}
 *
 * @example wordWidth("I") // 0.2 (just the stroke)
 * @example wordWidth("IL") // 1.04 (0 + 0.34 gap + 0.5 + 0.2 stroke)
 */
export function wordWidth(word) {
  return [...word].reduce((sum, ch, i) => sum + GLYPHS[ch].w + (i ? TRACKING : 0), 0) + STROKE;
}

/**
 * Pure function. Logo layout in cap heights: one line of text in landscape, two lines in portrait, penguin on top.
 *
 * @param {number} aspect - width / height
 * @returns {{lines: string[][], width: number, height: number}} lines: words on each line
 *
 * @example layout(16 / 9).lines // [["PENGUIN", "FLUID"]]
 * @example layout(0.6).lines // [["PENGUIN"], ["FLUID"]]
 */
export function layout(aspect) {
  const lines = aspect >= 1.1 ? [["PENGUIN", "FLUID"]] : [["PENGUIN"], ["FLUID"]];
  const lineWidth = words => words.reduce((s, w, i) => s + wordWidth(w) + (i ? WORD_GAP : 0), 0);
  const width = Math.max(...lines.map(lineWidth));
  const height = PENGUIN_HEIGHT + STACK_GAP + lines.length * (1 + STROKE) + (lines.length - 1) * 0.35;
  return {lines, width, height};
}

/**
 * Pure function. Domain units per cap height so the logo fits the screen.
 *
 * @param {number} aspect - width / height
 * @returns {number}
 *
 * @example capHeight(16 / 9) > capHeight(0.6) // true
 */
export function capHeight(aspect) {
  const {width, height} = layout(aspect);
  return Math.min(LOGO_FILL * aspect / width, LOGO_FILL / height);
}

/**
 * Pure function. Where each text line's baseline runs, in uv (y up): the fuse path.
 *
 * @param {number} aspect - width / height
 * @returns {{u0: number, u1: number, v: number}[]} one per line
 *
 * @example baselines(16 / 9).length // 1
 */
export function baselines(aspect) {
  const L = layout(aspect), cap = capHeight(aspect);
  const top = 0.5 + L.height * cap / 2;  // logo top in v
  return L.lines.map((words, i) => {
    const w = words.reduce((s, word, k) => s + wordWidth(word) + (k ? WORD_GAP : 0), 0) * cap / aspect;
    const v = top - (PENGUIN_HEIGHT + STACK_GAP + (i + 1) * (1 + STROKE) - STROKE / 2 + i * 0.35) * cap;  // centre of the bottom strokes
    return {u0: 0.5 - w / 2, u1: 0.5 + w / 2, v};
  });
}

/**
 * Command. Draw the penguin centred on (0, 0) in cap-height units (y down; head at about -1.3, feet at 1).
 *
 * @param {CanvasRenderingContext2D} g
 */
function drawPenguin(g) {
  const shape = (color, draw) => { g.fillStyle = color; g.beginPath(); draw(); g.fill(); };
  shape(INK.body, () => {
    g.ellipse(-0.6, 0.02, 0.13, 0.46, 0.38, 0, TAU);  // flippers
    g.ellipse(0.6, 0.02, 0.13, 0.46, -0.38, 0, TAU);
  });
  shape(INK.body, () => { g.ellipse(0, 0.05, 0.6, 0.88, 0, 0, TAU); g.ellipse(0, -0.78, 0.46, 0.5, 0, 0, TAU); });
  shape(INK.belly, () => { g.ellipse(0, 0.18, 0.4, 0.68, 0, 0, TAU); });
  shape(INK.belly, () => { g.ellipse(-0.16, -0.8, 0.19, 0.22, 0.2, 0, TAU); g.ellipse(0.16, -0.8, 0.19, 0.22, -0.2, 0, TAU); });
  shape(INK.eye, () => { g.arc(-0.13, -0.8, 0.075, 0, TAU); g.arc(0.13, -0.8, 0.075, 0, TAU); });
  shape(INK.beak, () => { g.moveTo(-0.13, -0.62); g.lineTo(0.13, -0.62); g.lineTo(0, -0.42); g.closePath(); });
  shape(INK.beak, () => { g.ellipse(-0.24, PENGUIN_FEET, 0.21, 0.08, 0, 0, TAU); g.ellipse(0.24, PENGUIN_FEET, 0.21, 0.08, 0, 0, TAU); });
}

/**
 * Command. Draw the whole logo onto a canvas the size of the dye field.
 *
 * @param {CanvasRenderingContext2D} g
 * @param {number} w - canvas width, px
 * @param {number} h - canvas height, px
 * @param {number} aspect
 */
function drawLogo(g, w, h, aspect) {
  const L = layout(aspect), cap = capHeight(aspect) * h;  // px per cap height
  const top = h / 2 - L.height * cap / 2;
  g.save();
  g.translate(w / 2, top + PENGUIN_TOP * cap);
  g.scale(cap, cap);
  drawPenguin(g);
  g.restore();
  g.lineCap = g.lineJoin = "round";
  L.lines.forEach((words, i) => {
    const lineW = words.reduce((s, word, k) => s + wordWidth(word) + (k ? WORD_GAP : 0), 0);
    let x = -lineW / 2 + STROKE / 2;
    const y = (PENGUIN_HEIGHT + STACK_GAP + STROKE / 2 + i * (1 + STROKE + 0.35));
    words.forEach((word, k) => {
      const color = INK.words[(i + k) % INK.words.length];
      for (const ch of word) {
        g.save();
        g.translate(w / 2 + x * cap, top + y * cap);
        g.scale(cap, cap);
        g.strokeStyle = color;
        g.lineWidth = STROKE;
        g.beginPath();
        GLYPHS[ch].draw(g);
        g.stroke();
        g.restore();
        x += GLYPHS[ch].w + TRACKING;
      }
      x += WORD_GAP - TRACKING;
    });
  });
}

/**
 * Command. Paint the logo crisp, as pigment soaked in fuel, on a still, empty tank.
 *
 * @param {Object} ctx - scene context
 */
function paintLogo(ctx) {
  ctx.fluid.clear({dye: true, velocity: true});
  ctx.paintDye((g, w, h) => drawLogo(g, w, h, ctx.aspect), {density: PAINT, fuel: FUEL, replace: true});
}

/**
 * Pure function. Where the fuse spark is at a time into the burn, along the baselines one after another, or null
 * before it is lit and after it has burnt out. The penguin is lit at its feet as the fuse starts.
 *
 * @param {number} aspect
 * @param {number} s - seconds since the fuse was lit
 * @returns {number[]|null} uv
 *
 * @example fusePoint(16 / 9, -1) // null
 * @example fusePoint(16 / 9, 0)[0] < 0.5 // true (it starts at the left end)
 */
export function fusePoint(aspect, s) {
  if (s < 0 || s > FUSE) return null;
  const lines = baselines(aspect);
  const f = s / FUSE * lines.length, i = Math.min(Math.floor(f), lines.length - 1), b = lines[i];
  return [b.u0 + (b.u1 - b.u0) * (f - i), b.v];
}

/**
 * Command. Run the fuse spark along the baselines, and light the penguin at its feet as the fuse starts.
 *
 * @param {Object} ctx - scene context
 * @param {number} s - seconds since the fuse was lit (negative before)
 */
function lightFuse(ctx, s) {
  const p = fusePoint(ctx.aspect, s);
  if (!p) return;
  ctx.splat({p0: p, p1: p, radius: FUSE_SIZE, dye: {heat: FUSE_HEAT, glow: ctx.linear(FUSE_GLOW).map(v => v * FUSE_BRIGHTNESS)}});
  if (s > PENGUIN_CATCH) return;
  const L = layout(ctx.aspect), cap = capHeight(ctx.aspect);
  const feet = 0.5 + L.height * cap / 2 - (PENGUIN_TOP + PENGUIN_FEET) * cap;
  const half = PENGUIN_FOOTING * cap / ctx.aspect;
  ctx.splat({p0: [0.5 - half, feet], p1: [0.5 + half, feet], radius: PENGUIN_FOOTING * cap / 3, dye: {heat: FUSE_HEAT}});
}

/**
 * Command. Thin out whatever smoke is left, more and more towards the end of the cycle, so the logo comes back on a
 * clean tank (an erase over the whole field, instead of changing the user's dissipation settings).
 *
 * @param {Object} ctx - scene context
 * @param {number} c - seconds into the cycle
 * @param {number} dt - seconds
 */
function thinSmoke(ctx, c, dt) {
  if (c <= FADE_START) return;
  const strength = Math.min(1, (c - FADE_START) / (CYCLE - FADE_START) * 2);  // full strength halfway to the end
  ctx.splat({p0: [0.5, 0.5], p1: [0.5, 0.5], radius: WHOLE_FIELD, hardness: 0.99, dye: {erase: FADE_RATE * strength * dt}});
}

export default {
  id: "logo",
  loops: true,  // restarts by wiping the tank: a user stroke stops the loop so the painting stays
  name: "Logo to smoke",
  icon: "mdi:weather-windy",
  description: "A logo burns away into smoke",
  params: {
    bgTop: "#25406a", bgBottom: "#0c1424", vignette: 0.45,
    viscosity: 0, velocityDissipation: 0.3, vorticity: 26, turbulence: 0, openEdges: true,  // no curl noise: it would stir the logo before it is lit
    gravity: 1, buoyancy: 1.4, weight: 0, cooling: 1.1, burnRate: 2.2, ignition: 0.25, heatRelease: 1.7, soot: 0.35, sootColor: "#3c3a3a",
    dyeDissipation: 0, glowDissipation: 2, fuelDissipation: 0,
    density: 1.6, lighting: 0.6, relief: 4, gloss: 0.2,
    fire: 2.2, glowGain: 1, bloom: 0.6, bloomThreshold: 0.8, exposure: 1,
  },
  brush: {tool: "fire", size: 3},
  setup(ctx) {
    paintLogo(ctx);
  },
  update(ctx, dt, t) {
    if (Math.floor((t - dt) / CYCLE) < Math.floor(t / CYCLE)) { paintLogo(ctx); return; }
    const c = t % CYCLE;
    lightFuse(ctx, c - HOLD);
    thinSmoke(ctx, c, dt);
  },
};
