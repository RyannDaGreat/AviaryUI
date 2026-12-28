/*
  Table data: what a table file holds, the defaults of every part type, and helpers that normalise and check a table.
  A table is plain JSON: {format, name, width, height, slope, ball, theme, music, balls, ballSave, parts: [...], rules: {...}}.
  Coordinates are table units (about 1 mm): x right, y down, origin top-left. Angles in a table file are DEGREES.
  Layers: 0 = playfield, 1 = raised (ramps and wire habitrails), 2 = both (outer walls).
*/
import {DEG} from "./geom.js";

export const TABLE_FORMAT = "penguin-pinball";
export const LAYER_FIELD = 0, LAYER_RAISED = 1, LAYER_BOTH = 2;

export const PART_TYPES = ["wall", "post", "bumper", "sling", "target", "drop", "spinner", "rollover", "saucer", "magnet", "gate", "flipper", "plunger", "light", "ramp", "decor"];

const DEFAULT_BALL_RADIUS = 13;
const DEFAULT_SLOPE_DEG = 6.5;  // real tables tilt 6-7 degrees
const DEFAULT_BALLS = 3;
const DEFAULT_BALL_SAVE_SECONDS = 10;
const FLIPPER_REST_DEG = 28, FLIPPER_UP_DEG = -24;  // a left flipper; a right flipper mirrors them

/** Defaults of every part type: what the editor puts in a new part, and what a table file may leave out. */
export const PART_DEFAULTS = {
  wall: {pts: [], smooth: false, closed: false, style: "metal", restitution: 0.42, friction: 0.04, layer: LAYER_FIELD, visible: true},
  post: {x: 0, y: 0, r: 8, restitution: 0.55, layer: LAYER_FIELD},
  bumper: {x: 0, y: 0, r: 26, kick: 640, points: 100, color: "#ff6a4d", layer: LAYER_FIELD},
  sling: {a: [0, 0], b: [0, 0], side: 1, kick: 440, points: 10, restitution: 0.25, depth: 26, layer: LAYER_FIELD},
  target: {a: [0, 0], b: [0, 0], points: 500, color: "#ffd24d", restitution: 0.22, layer: LAYER_FIELD},
  drop: {a: [0, 0], b: [0, 0], group: "A", points: 800, color: "#4dd2ff", restitution: 0.2, layer: LAYER_FIELD},
  spinner: {x: 0, y: 0, length: 52, angle: -90, points: 100, layer: LAYER_FIELD},
  rollover: {x: 0, y: 0, r: 12, points: 250, layer: LAYER_FIELD},
  saucer: {x: 0, y: 0, r: 22, angle: -90, power: 1500, hold: 900, points: 1000, layer: LAYER_FIELD},
  magnet: {x: 0, y: 0, r: 110, strength: 2600, always: false, layer: LAYER_FIELD},
  gate: {a: [0, 0], b: [0, 0], dir: 1, layer: LAYER_FIELD},
  flipper: {x: 0, y: 0, side: "left", length: 96, baseR: 11, tipR: 6, rest: FLIPPER_REST_DEG, up: FLIPPER_UP_DEG, speed: 32, bounce: 0.42, friction: 0.12, layer: LAYER_FIELD},
  plunger: {x: 0, y: 0, width: 26, travel: 70, power: 1},
  light: {x: 0, y: 0, shape: "circle", size: 12, color: "#ffcf33", rotate: 0, text: "", start: "off"},
  ramp: {pts: [], width: 54, wire: false, height: 40, smooth: true, color: "#8fd0ff"},
  decor: {kind: "text", x: 0, y: 0, text: "", size: 28, color: "#ffffff", rotate: 0, alpha: 0.5, pts: [], r: 40, w: 80, h: 40, fill: true},
};

/** Defaults of a table's own fields (the same names a table file uses). */
export const TABLE_DEFAULTS = {
  format: TABLE_FORMAT,
  version: 1,
  id: "table",
  name: "Untitled table",
  tagline: "",
  author: "",
  width: 520,
  height: 1050,
  slope: DEFAULT_SLOPE_DEG,
  mirrorAxis: null,  // x of the editor's mirror line; null means the table's middle
  ball: DEFAULT_BALL_RADIUS,
  balls: DEFAULT_BALLS,
  ballSave: DEFAULT_BALL_SAVE_SECONDS,
  theme: {pattern: "plain", bg: ["#1b2a4a", "#0b1226"], accent: "#7aa2f7", accent2: "#ff6a4d", wall: "#c9d3e6", dmd: "#ff9a1f"},
  music: {preset: "beginner"},
  help: [],
  parts: [],
  rules: {vars: {}, ballVars: {}, modes: [], rules: []},
};

/**
 * Pure function. Deep copy of any JSON-like value.
 * @example clone({a: [1, 2]}) // {a: [1, 2]}, a separate object
 */
export const clone = value => JSON.parse(JSON.stringify(value));

/**
 * Pure function. Fills the defaults of one part (its own copy; arrays are not shared with the defaults).
 * @param {object} part  at least {type}
 * @returns {object}
 * @example withPartDefaults({type: "bumper", x: 5}).r // 26
 */
export function withPartDefaults(part) {
  const defaults = PART_DEFAULTS[part.type];
  if (!defaults) throw new Error(`Unknown part type "${part.type}" (known: ${PART_TYPES.join(", ")})`);
  const merged = {...clone(defaults), ...clone(part)};
  if (part.type === "flipper" && part.side === "right" && part.rest === undefined) merged.rest = 180 - FLIPPER_REST_DEG;
  if (part.type === "flipper" && part.side === "right" && part.up === undefined) merged.up = 180 - FLIPPER_UP_DEG;
  return merged;
}

/**
 * Pure function. A table with every default filled in and every part given a unique id.
 * Throws on an unknown part type or a repeated id (a loud failure beats a table that half works).
 * @param {object} raw  parsed table JSON
 * @returns {object} a new table
 * @example normalizeTable({parts: [{type: "bumper"}]}).parts[0].id // "bumper1"
 */
export function normalizeTable(raw) {
  if (raw.format !== undefined && raw.format !== TABLE_FORMAT) throw new Error(`Not a Penguin Pinball table (format "${raw.format}")`);
  const table = {...clone(TABLE_DEFAULTS), ...clone(raw)};
  table.theme = {...TABLE_DEFAULTS.theme, ...table.theme};
  table.rules = {...clone(TABLE_DEFAULTS.rules), ...table.rules};
  const seen = new Set(table.parts.map(part => part.id).filter(Boolean));
  const counts = {};
  const used = new Set();
  table.parts = table.parts.map(part => {
    const full = withPartDefaults(part);
    if (!full.id) {
      do { counts[full.type] = (counts[full.type] ?? 0) + 1; full.id = `${full.type}${counts[full.type]}`; } while (seen.has(full.id));
    }
    if (used.has(full.id)) throw new Error(`Two parts share the id "${full.id}"`);
    used.add(full.id);
    return full;
  });
  return table;
}

/**
 * Pure function. Problems with a normalised table, as readable strings (empty list: fine to play).
 * @param {object} table
 * @returns {string[]}
 * @example validateTable(normalizeTable({parts: []})) // ["The table has no plunger", "The table has no flippers"]
 */
export function validateTable(table) {
  const problems = [];
  const count = type => table.parts.filter(part => part.type === type).length;
  if (count("plunger") !== 1) problems.push(count("plunger") === 0 ? "The table has no plunger" : "The table has more than one plunger");
  if (count("flipper") === 0) problems.push("The table has no flippers");
  for (const part of table.parts) {
    if ((part.type === "wall" || part.type === "ramp") && part.pts.length < 2) problems.push(`${part.id} needs at least two points`);
  }
  return problems;
}

/**
 * Pure function. The ball-sized length scale of a table, for sizing and snapping.
 * @example ballRadius({ball: 13}) // 13
 */
export const ballRadius = table => table.ball;

/**
 * Pure function. Mirrors a part left-right across the vertical line x = axis, turning a left flipper into a right one.
 * Wall order is reversed so the sling and gate normals keep pointing at the same side of the part.
 * @param {object} part
 * @param {number} axis  x of the mirror line (a table's width / 2 for a symmetric table)
 * @returns {object} a new part (without an id)
 * @example mirrorPart({type: "bumper", x: 100, y: 5, r: 20}, 260).x // 420
 * @example mirrorPart({type: "flipper", x: 200, y: 900, side: "left", rest: 28, up: -24}, 260).side // "right"
 */
export function mirrorPart(part, axis) {
  const out = clone(part);
  delete out.id;
  const mx = x => 2 * axis - x;
  if ("x" in out) out.x = mx(out.x);
  if (out.pts) out.pts = out.pts.map(([x, y]) => [mx(x), y]);
  if (out.a) { const [a, b] = [out.b, out.a]; out.a = [mx(a[0]), a[1]]; out.b = [mx(b[0]), b[1]]; }
  if (out.type === "flipper") {
    out.side = part.side === "left" ? "right" : "left";
    out.rest = 180 - part.rest;
    out.up = 180 - part.up;
  }
  if ("angle" in out && out.type !== "flipper") out.angle = 180 - out.angle;
  if ("rotate" in out) out.rotate = -out.rotate;
  return out;
}

/** Pure function. Degrees to radians for a part field. @example rad(180) // 3.14159... */
export const rad = degrees => degrees * DEG;
