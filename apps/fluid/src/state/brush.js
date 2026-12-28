/**
 * Brush tools and how each turns a pointer segment (or an emitter) into a splat for Fluid.splat.
 */
import {pigmentTerms, hexToLinear} from "../engine/fluid.js";

/**
 * Pure function. The part of the segment p0 -> p1 that lies inside the tank [0, 1] x [0, 1] (Liang-Barsky), or null when
 * none does. A drag that leaves the canvas keeps its pointer (capture), so without this it paints at the edge under the panel.
 *
 * @param {number[]} p0 - [u, v] start
 * @param {number[]} p1 - [u, v] end
 * @returns {number[][]|null} [[u, v], [u, v]]
 *
 * @example clipSegment([0.5, 0.5], [1.5, 0.5]) // [[0.5, 0.5], [1, 0.5]]
 * @example clipSegment([1.2, 0.5], [1.5, 0.5]) // null
 * @example clipSegment([0.2, 0.2], [0.4, 0.3]) // [[0.2, 0.2], [0.4, 0.3]]
 */
export function clipSegment(p0, p1) {
  let t0 = 0, t1 = 1;
  for (let axis = 0; axis < 2; axis++) {
    const d = p1[axis] - p0[axis];
    for (const [p, q] of [[-d, p0[axis]], [d, 1 - p0[axis]]]) {  // inside when p * t <= q on each of the two sides
      if (p === 0) { if (q < 0) return null; continue; }
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    }
  }
  if (t0 > t1) return null;
  const at = t => p0.map((v, i) => v + t * (p1[i] - v));
  return [at(t0), at(t1)];
}

/** Tools in toolbar order; key is the keyboard shortcut. */
export const TOOLS = [
  {id: "ink", label: "Ink", icon: "mdi:water", key: "1", colored: true},
  {id: "dye", label: "Paint dye", icon: "mdi:palette", key: "2", colored: true},
  {id: "smoke", label: "Smoke", icon: "mdi:weather-fog", key: "3", colored: true},
  {id: "fire", label: "Fire", icon: "mdi:fire", key: "4"},
  {id: "glow", label: "Glow", icon: "mdi:creation", key: "5", colored: true},
  {id: "stir", label: "Stir", icon: "mdi:rotate-orbit", key: "6"},
  {id: "wall", label: "Wall", icon: "mdi:wall", key: "7"},
  {id: "eraser", label: "Eraser", icon: "mdi:eraser", key: "8"},
  {id: "source", label: "Source", icon: "mdi:fountain", key: "9"},
];

export const TOOL = Object.fromEntries(TOOLS.map(t => [t.id, t]));

/** Sub-modes of the tools that have them. */
export const MODES = {
  stir: [{value: "push", label: "Push"}, {value: "swirl", label: "Swirl"}, {value: "unswirl", label: "Swirl back"}, {value: "pinch", label: "Pinch"}, {value: "burst", label: "Burst"}],
  eraser: [{value: "dye", label: "Erase dye"}, {value: "walls", label: "Erase walls"}, {value: "all", label: "Erase all"}],
  source: [{value: "ink", label: "Ink source"}, {value: "dye", label: "Dye source"}, {value: "smoke", label: "Smoke source"}, {value: "fire", label: "Fire source"}, {value: "glow", label: "Glow source"}, {value: "stir", label: "Wind source"}],
};

/** Colours in the toolbar palette: pigments that mix well (mixbox reference pigments plus earth, black, white). */
export const PALETTE = ["#fee000", "#ff6900", "#ff2702", "#80022e", "#4e0042", "#002185", "#0d1b44", "#007a5e", "#6bb843", "#7b4826", "#f6f2e8", "#15141a"];

export const SMOKE_DEFAULT = "#dfe3ea";

/**
 * Pure function. A fresh brush.
 *
 * @returns {{tool: string, size: number, strength: number, hardness: number, flow: number, color: string, modes: Object<string,string>, colors: Object<string,string>}}
 *
 * @example defaultBrush().tool // "ink"
 */
export function defaultBrush() {
  return {tool: "ink", size: 4, strength: 1, hardness: 0.3, flow: 1, color: "#002185", modes: {stir: "push", eraser: "dye", source: "ink"},
    colors: {ink: "#002185", dye: "#fee000", smoke: SMOKE_DEFAULT, glow: "#4de8ff", source: "#ff6900"}};  // each coloured tool remembers its own colour
}

const DRAG_FORCE = 1.6;  // velocity given per unit of drag speed at strength 1: a bit faster than the hand, so strokes throw the fluid
const STILL_DEPOSIT = 2;  // pigment per second under a still brush at flow 1
const STROKE_DEPOSIT = 1.2;  // pigment per brush diameter of travel at flow 1, so fast and slow strokes leave the same amount
const SWIRL_SPEED = 1.5;  // rim speed (heights / s) of a swirl at strength 1
const FIRE_HEAT = 1;  // ignition temperature of a fire stroke (black-body white at about 1.25)

/**
 * Pure function. The splat for one brush segment.
 *
 * @param {Object} b - brush (defaultBrush shape); tool may be overridden by an emitter
 * @param {Object} seg - {p0, p1} uv points, {dt} seconds, {velocity} drag velocity in heights / s, {pressure} 0..1, {aspect}
 * @returns {Object|null} argument for Fluid.splat, or null for tools that do not paint (source)
 *
 * @example brushSplat(defaultBrush(), {p0: [0.5, 0.5], p1: [0.5, 0.5], dt: 1 / 60, velocity: [0, 0], pressure: 1, aspect: 1}).dye.a[3] > 0 // true
 */
export function brushSplat(b, seg) {
  const radius = (b.size / 100) * (0.35 + 0.65 * seg.pressure);
  const travel = Math.hypot((seg.p1[0] - seg.p0[0]) * seg.aspect, seg.p1[1] - seg.p0[1]);
  const deposit = b.flow * seg.pressure * (seg.dt * STILL_DEPOSIT + travel / (2 * radius) * STROKE_DEPOSIT);
  const drag = seg.velocity.map(v => v * DRAG_FORCE * b.strength);
  const base = {p0: seg.p0, p1: seg.p1, radius, hardness: b.hardness};
  switch (b.tool) {
    case "ink": return {...base, force: drag, dye: pigmentTerms(b.color, deposit)};
    case "dye": return {...base, force: drag.map(v => v * 0.15), dye: pigmentTerms(b.color, deposit * 1.5)};
    case "smoke": return {...base, force: drag, dye: {...pigmentTerms(b.color, deposit * 0.6), heat: 0.6 * b.strength}};
    case "fire": return {...base, force: drag.map(v => v * 0.5), dye: {fuel: deposit * 2.5, heat: FIRE_HEAT}};
    case "glow": return {...base, force: drag, dye: {glow: hexToLinear(b.color).map(c => c * deposit * 1.5)}};
    case "stir": {
      const mode = b.modes.stir;
      if (mode === "push") return {...base, force: drag.map(v => v * 1.5)};
      if (mode === "swirl" || mode === "unswirl") return {...base, swirl: (mode === "swirl" ? 1 : -1) * SWIRL_SPEED * b.strength * seg.pressure, force: drag.map(v => v * 0.3)};
      return {...base, radial: (mode === "burst" ? 1 : -1) * b.strength * seg.pressure, force: drag.map(v => v * 0.3)};
    }
    case "wall": return {...base, hardness: 0.95, wall: 1};
    case "eraser": {
      const mode = b.modes.eraser;
      const erase = Math.min(1, b.flow * seg.pressure * (seg.dt * 8 + travel / (2 * radius) * 3));
      return {...base, dye: mode === "walls" ? undefined : {erase}, wall: mode === "dye" ? undefined : 0};
    }
    default: return null;
  }
}

/**
 * Pure function. The splat an emitter (a placed source) adds this frame.
 *
 * @param {Object} e - {x, y} uv, angle (degrees, 0 = up), speed (heights / s), size (% of height), tool, color, flow,
 *   wobble (degrees), wobbleRate (Hz), pulse (seconds on+off, 0 = always on), phase (seconds)
 * @param {number} t - simulation time, seconds
 * @param {number} dt - seconds
 * @param {number} aspect
 * @returns {Object|null} argument for Fluid.splat
 *
 * @example emitterSplat({x: 0.5, y: 0.1, angle: 0, speed: 1, size: 3, tool: "ink", color: "#ff0000", flow: 1}, 0, 1 / 60, 1).force[1] > 0 // true
 */
export function emitterSplat(e, t, dt, aspect) {
  const local = t + (e.phase ?? 0);
  if (e.pulse && (local % e.pulse) > e.pulse / 2) return null;
  const angle = (e.angle + (e.wobble ?? 0) * Math.sin(2 * Math.PI * (e.wobbleRate ?? 0.3) * local)) * Math.PI / 180;
  const dir = [Math.sin(angle), Math.cos(angle)];
  const brush = {tool: e.tool, size: e.size, strength: 1, hardness: e.hardness ?? 0.2, flow: e.flow ?? 1, color: e.color ?? "#ffffff", modes: {stir: "push"}};
  const splat = brushSplat(brush, {p0: [e.x, e.y], p1: [e.x, e.y], dt, velocity: [0, 0], pressure: 1, aspect});
  if (!splat) return null;
  splat.force = dir.map(v => v * e.speed);
  // Sweep the splat over the distance the jet travels this step, so a fast source draws a smooth thread instead of
  // beads at a low frame rate. The amounts above were computed for a still brush, so sweeping adds no extra paint.
  splat.p1 = [e.x + dir[0] * e.speed * dt / aspect, e.y + dir[1] * e.speed * dt];
  return splat;
}
