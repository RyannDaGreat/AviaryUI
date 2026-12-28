/**
 * The geometry of a hanging string of lights, bunting or paper lanterns, as plain arrays (finds/garland.js turns them into three.js objects).
 * A string is a cord that follows a catenary between two fixings (a hook on a post), a thick square cord drawn as a chain of prisms, with
 * things hanging from it at intervals: bulbs (a stepped teardrop on a socket), pennants (stepped flags) or paper lanterns (stepped orbs).
 * Nothing here is round: every shape is a stack of boxes, like pixel art.
 *
 * Vertex attributes: position, colour (sRGB 0..1), sway weight (0 at the fixings, 1 in the middle: how far the wind moves it), emissive
 * (1 for a lit part), phase (twinkle and swing offset), hang (depth below where it is fixed to the cord: lower parts swing more).
 */
import {catenary, arcLengths, alongCord} from "./catenary.js";

/** One pixel of the models, in blocks (a block is 16 pixels wide). */
const PX = 1 / 16;
/** Thickness of the cord (blocks): about 2 pixels of the block texture, so it reads from far. */
export const CORD_WIDTH = 0.11;
/** Colour of the cord, of the hook and of the bulb sockets. */
const CORD_COLOUR = [0.1, 0.15, 0.12], HOOK_COLOUR = [0.2, 0.21, 0.25], SOCKET_COLOUR = [0.12, 0.12, 0.14];
/** Pieces of a cord per block of its length (a catenary is smooth; two pieces per block read as a curve). */
const PIECES_PER_BLOCK = 2;
/** How much longer than the gap the cord is (0.03 = 3 percent): sets the sag, about a tenth of the length for 14 blocks. */
export const SLACK = 0.03;
/** The hook: how far its arm reaches out from the post centre toward the cord (blocks), and the size of the collar round the post. */
const HOOK_ARM = 0.2, HOOK_THICK = 0.07, COLLAR = [0.22, 0.12, 0.22];
/** Face brightness of a lit-by-day box by face: +x, -x, +y, -y, +z, -z. */
const FACE_SHADE = [0.82, 0.82, 1, 0.5, 0.7, 0.7];

/** A lit part is shaded a little by face too, so its stepped shape reads: brightness is a + b * the face shade. */
const LIT_SHADE = [0.55, 0.45];

/** Hanging things: spacing along the cord (blocks), and the parts of each as [width (px), height (px)] slices from the top down. */
export const STYLES = {
  bulbs: {spacing: 1.2, emit: true},
  pennants: {spacing: 0.65, emit: false},
  paper: {spacing: 2.3, emit: true},
};
/** Pure function. Blocks between the hangings of a string: its own `spacing` when the spec has one (tidy festive strings, era 24), else its style's. @example hangingSpacing({style: "bulbs"}) // 1.2 @example hangingSpacing({style: "bulbs", spacing: 2}) // 2 */
export const hangingSpacing = spec => spec.spacing ?? (STYLES[spec.style] ?? STYLES.bulbs).spacing;
/** A bulb: socket, then the stepped teardrop (pixels). */
const BULB_SOCKET = [2, 2], BULB_GLASS = [[4, 1], [5, 2], [5, 1], [4, 1], [3, 1], [2, 1]];
/** A pennant: rows of a flag, widest at the top (blocks width, height) and its thickness. */
const PENNANT_ROWS = [[0.4, 0.1], [0.3, 0.1], [0.2, 0.1], [0.1, 0.1]], PENNANT_THICK = 0.03;
/** A paper lantern: cap, rows of the body, tassel (pixels, as [width, height]). */
const PAPER_CAP = [3, 1], PAPER_ROWS = [[3, 1], [5, 2], [6, 2], [6, 2], [5, 2], [3, 1]], PAPER_TASSEL = [2, 3];
/** Light a bulb gives to the coloured light volume (0..1 per channel at its middle) by style. */
const LIGHT_LEVEL = {bulbs: 1, paper: 1.3, pennants: 0};

/** Pure function. A colour as [r, g, b] 0..1 from "#rrggbb". @example parseHex("#ff8000") // [1, 0.5019607843137255, 0] */
export const parseHex = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Pure function. Deterministic number 0..1 from an integer. @example hash01(5) === hash01(5) // true */
export function hash01(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

/** A growing set of vertex arrays. */
class Buffers {
  constructor() { this.position = []; this.colour = []; this.sway = []; this.emit = []; this.phase = []; this.hang = []; this.index = []; }

  /** Command. Adds a vertex and returns its index. */
  vertex(p, colour, sway, emit, phase, hang) {
    this.position.push(...p); this.colour.push(...colour); this.sway.push(sway); this.emit.push(emit); this.phase.push(phase); this.hang.push(hang);
    return this.position.length / 3 - 1;
  }
}

/**
 * Command. Adds a box with its own flat shading per face.
 *
 * @param {Buffers} buf
 * @param {number[]} centre - [x, y, z] @param {number[]} size - [along the tangent, up, across] in blocks
 * @param {number[]} colour - rgb 0..1 @param {number} yaw - turns the box about the vertical axis (radians)
 * @param {{sway: number, emit: number, phase: number, hang: number}} attr - attributes of all the box's vertices
 */
function addBox(buf, centre, size, colour, yaw, attr) {
  const [hx, hy, hz] = size.map(v => v / 2), c = Math.cos(yaw), s = Math.sin(yaw);
  const corner = (sx, sy, sz) => { const lx = sx * hx, lz = sz * hz; return [centre[0] + lx * c + lz * s, centre[1] + sy * hy, centre[2] - lx * s + lz * c]; };
  // faces as four corner signs each, in the order +x -x +y -y +z -z
  const FACES = [
    [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]],
    [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]],
    [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]], [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]],
  ];
  FACES.forEach((face, f) => {
    const k = attr.emit ? LIT_SHADE[0] + LIT_SHADE[1] * FACE_SHADE[f] : FACE_SHADE[f], rgb = colour.map(v => v * k);
    const ids = face.map(([sx, sy, sz]) => buf.vertex(corner(sx, sy, sz), rgb, attr.sway, attr.emit, attr.phase, attr.hang));
    buf.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  });
}

/**
 * Command. The cord: a square prism along the points, with a ring of four vertices at each point.
 *
 * @param {Buffers} buf @param {number[][]} points @param {number[]} lengths - arcLengths(points) @param {number} phase
 */
function addCord(buf, points, lengths, phase) {
  const total = lengths[lengths.length - 1], half = CORD_WIDTH / 2;
  const rings = points.map((p, i) => {
    const a = points[Math.max(i - 1, 0)], b = points[Math.min(i + 1, points.length - 1)];
    const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...t) || 1;
    t[0] /= len; t[1] /= len; t[2] /= len;
    // side = tangent x up (or x when the cord is vertical); lift = side x tangent
    let side = [t[2], 0, -t[0]];
    const sl = Math.hypot(...side);
    side = sl < 1e-4 ? [1, 0, 0] : side.map(v => v / sl);
    const lift = [side[1] * t[2] - side[2] * t[1], side[2] * t[0] - side[0] * t[2], side[0] * t[1] - side[1] * t[0]];
    const f = total ? lengths[i] / total : 0, sway = 4 * f * (1 - f);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => buf.vertex(
      [p[0] + (side[0] * u + lift[0] * v) * half, p[1] + (side[1] * u + lift[1] * v) * half, p[2] + (side[2] * u + lift[2] * v) * half],
      CORD_COLOUR.map(c => c * (v > 0 ? 1.35 : 0.8)), sway, 0, phase, 0));
  });
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < 4; k++) {
    const a = rings[i][k], b = rings[i][(k + 1) % 4], c = rings[i + 1][(k + 1) % 4], d = rings[i + 1][k];
    buf.index.push(a, b, c, a, c, d);
  }
}

/** Command. A hook on a post: a collar round the post at its centre and an arm toward the cord tip. */
function addHook(buf, post, tip, yaw, phase) {
  const mid = [(post[0] + tip[0]) / 2, (post[1] + tip[1]) / 2, (post[2] + tip[2]) / 2], reach = Math.hypot(tip[0] - post[0], tip[2] - post[2]);
  addBox(buf, post, COLLAR, HOOK_COLOUR, 0, {sway: 0, emit: 0, phase, hang: 0});
  addBox(buf, mid, [Math.max(reach, HOOK_THICK), HOOK_THICK, HOOK_THICK], HOOK_COLOUR, yaw, {sway: 0, emit: 0, phase, hang: 0});
  addBox(buf, [tip[0], tip[1] - HOOK_THICK, tip[2]], [HOOK_THICK, HOOK_THICK * 2, HOOK_THICK], HOOK_COLOUR, yaw, {sway: 0, emit: 0, phase, hang: 0}); // the eye the cord ties to
}

/**
 * Command. One hanging bulb below a cord point; returns the glow position (the middle of the glass).
 * @returns {number[]} [x, y, z]
 */
function addBulb(buf, at, sway, colour, phase) {
  const attr = (emit, hang) => ({sway, emit, phase, hang});
  let top = at[1] - CORD_WIDTH / 2;
  const [sw, sh] = BULB_SOCKET;
  addBox(buf, [at[0], top - sh * PX / 2, at[2]], [sw * PX, sh * PX, sw * PX], SOCKET_COLOUR, 0, attr(0, CORD_WIDTH / 2));
  top -= sh * PX;
  const glass = top;
  for (const [w, h] of BULB_GLASS) {
    addBox(buf, [at[0], top - h * PX / 2, at[2]], [w * PX, h * PX, w * PX], colour, 0, attr(1, glass - top + h * PX));
    top -= h * PX;
  }
  return [at[0], (glass + top) / 2, at[2]];
}

/** Command. One pennant below a cord point, its face along the cord. */
function addPennant(buf, at, dir, sway, colour, phase) {
  const yaw = Math.atan2(-dir[2], dir[0]);
  let top = at[1] - CORD_WIDTH / 2;
  const start = top;
  for (const [w, h] of PENNANT_ROWS) {
    addBox(buf, [at[0], top - h / 2, at[2]], [w, h, PENNANT_THICK], colour, yaw, {sway, emit: 0, phase, hang: start - top + h});
    top -= h;
  }
}

/** Command. One paper lantern below a cord point; returns the glow position. */
function addPaperLantern(buf, at, sway, colour, phase) {
  const attr = (emit, hang) => ({sway, emit, phase, hang});
  let top = at[1] - CORD_WIDTH / 2;
  const start = top;
  addBox(buf, [at[0], top - PAPER_CAP[1] * PX / 2, at[2]], [PAPER_CAP[0] * PX, PAPER_CAP[1] * PX, PAPER_CAP[0] * PX], SOCKET_COLOUR, 0, attr(0, 0));
  top -= PAPER_CAP[1] * PX;
  const bodyTop = top;
  PAPER_ROWS.forEach(([w, h], i) => {
    const rib = i % 2 === 0 ? 1 : 0.82; // rows alternate in brightness like the ribs of a paper lantern
    addBox(buf, [at[0], top - h * PX / 2, at[2]], [w * PX, h * PX, w * PX], colour.map(v => v * rib), 0, attr(1, start - top + h * PX));
    top -= h * PX;
  });
  addBox(buf, [at[0], top - PAPER_TASSEL[1] * PX / 2, at[2]], [PAPER_TASSEL[0] * PX, PAPER_TASSEL[1] * PX, PAPER_TASSEL[0] * PX], SOCKET_COLOUR, 0, attr(0, start - top + PAPER_TASSEL[1] * PX));
  return [at[0], (bodyTop + top) / 2, at[2]];
}

/**
 * Pure function. The cord points of a string, hook tips included: from the first post to the second, each end moved out along the string by the
 * hook arm, so the cord ties to the eye at the end of the arm.
 *
 * @param {number[]} a - [x, y, z] first post (the point on the post the hook is fixed at) @param {number[]} b - second post
 * @returns {{points: number[][], lengths: number[], tipA: number[], tipB: number[], yaw: number}}
 *
 * @example cordOf([0, 4, 0], [10, 4, 0]).tipA // [0.2, 4, 0]
 * @example cordOf([0, 4, 0], [10, 4, 0]).points.length // 21 (two pieces a block)
 */
export function cordOf(a, b) {
  const dx = b[0] - a[0], dz = b[2] - a[2], run = Math.hypot(dx, dz) || 1, ux = dx / run, uz = dz / run;
  const tipA = [a[0] + ux * HOOK_ARM, a[1], a[2] + uz * HOOK_ARM], tipB = [b[0] - ux * HOOK_ARM, b[1], b[2] - uz * HOOK_ARM];
  const pieces = Math.max(2, Math.ceil(Math.hypot(tipB[0] - tipA[0], tipB[2] - tipA[2]) * PIECES_PER_BLOCK));
  const points = catenary(tipA, tipB, SLACK, pieces);
  return {points, lengths: arcLengths(points), tipA, tipB, yaw: Math.atan2(-uz, ux)};
}

/**
 * Pure function. Builds a whole string.
 *
 * @param {{a: number[], b: number[], style: string, colours: string[], phase: number, spacing?: number}} spec - posts a, b (world coordinates), style (a key of STYLES), hex colours the hangings cycle through, blocks between hangings (default: the style's)
 * @returns {{position: number[], colour: number[], sway: number[], emit: number[], phase: number[], hang: number[], index: number[], glows: Array<{p: number[], colour: number[], phase: number, sway: number}>, lights: number[][]}}
 */
export function buildString(spec) {
  const {points, lengths, tipA, tipB, yaw} = cordOf(spec.a, spec.b), buf = new Buffers(), style = STYLES[spec.style] ?? STYLES.bulbs;
  const total = lengths[lengths.length - 1], colours = spec.colours.map(parseHex), glows = [], lights = [], phase0 = spec.phase;
  addCord(buf, points, lengths, phase0);
  addHook(buf, spec.a, tipA, yaw, phase0);
  addHook(buf, spec.b, tipB, yaw + Math.PI, phase0);
  const count = Math.max(1, Math.floor(total / hangingSpacing(spec)));
  for (let i = 0; i < count; i++) {
    const s = (i + 0.5) * total / count, {point, dir, t} = alongCord(points, lengths, s), colour = colours[i % colours.length], sway = 4 * t * (1 - t), phase = hash01(phase0 + i * 17) * 6.283;
    if (spec.style === "pennants") { addPennant(buf, point, dir, sway, colour, phase); continue; }
    const glow = spec.style === "paper" ? addPaperLantern(buf, point, sway, colour, phase) : addBulb(buf, point, sway, colour, phase);
    glows.push({p: glow, colour, phase, sway});
    lights.push([...glow, ...colour.map(v => v * LIGHT_LEVEL[spec.style])]);
  }
  return {position: buf.position, colour: buf.colour, sway: buf.sway, emit: buf.emit, phase: buf.phase, hang: buf.hang, index: buf.index, glows, lights};
}
