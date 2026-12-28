/**
 * Part kinds: the one place that says what each light part is and does. A kind is plain data plus a few small functions:
 *   source(part)            bins a lantern-like part emits, or null
 *   respond(part, dir, bins, net)   beams leaving the part when `bins` arrive travelling `dir` (empty = absorbed)
 *   tick(part, power, net)  machine step on a whole tick with the milli-lumens that arrived; returns true when the part's effect on beams changed
 *   moving(part, net)       true while the part keeps changing by itself (keeps its beams live instead of frozen)
 *   rule(part)              the rule acting on the part, for the Ledger (never a direction or a cause)
 *   turnStep(part)          facings one use turns the part (default 1); a mirror or splitter with b = QUARTER_TURN turns two
 * New parts (pumps, looms, conveyors) are added by calling `definePart` with the same shape; blocks, items, models and the net pick
 * them up from this table. A part instance is `{kind, x, y, z, facing, a, b}`: `a` and `b` are small integer states.
 */
import {
  BIN_COUNT, BIN_NAMES, BLINK_TICKS, FILTER_KEEP, FIXED, LANTERN_BIN, LIFT_DOWN_SPEED, LIFT_LOOKAHEAD, LIFT_UP_SPEED, PISTON_SPEED, PISTON_STROKE,
  POWER_MIN, QUARTER_TURN, ROTOR_POWER_PER_STEP_RATE, ROTOR_STEP, TICK_HZ, UP, DOWN, DIR_DX, DIR_DY, DIR_DZ,
} from "./constants.js";
import {filterBins, mirrorDir, splitBins, splitDir} from "./beam.js";
import {POWER_PER_LOAD} from "./kinetics.js";

/** @type {Map<string, object>} kind -> spec */
export const PARTS = new Map();

/** Phase units in one full rotor turn. */
const ROTOR_TURN = ROTOR_STEP * 8;

/**
 * Pure function. Milli-lumens as a short lumen string. @example fmtLm(5200) // "5.2"
 */
export const fmtLm = mlm => (mlm / 1000).toFixed(1);

/**
 * Command. Registers a part kind (adds it to PARTS).
 *
 * @param {string} kind - short unique name
 * @param {object} spec - fields as in the file header, plus: name, block (block key), tile colours, `box` hit box in 16ths, `faces` allowed facings, `hint` one line for the help text, `view` model key
 */
export function definePart(kind, spec) {
  if (PARTS.has(kind)) throw new Error(`duplicate part kind ${kind}`);
  PARTS.set(kind, {kind, faces: [0], source: null, respond: () => [], tick: null, moving: null, use: null, ...spec});
}

/** Pure function. Next facing in a part's list of allowed facings. @example nextFacing([0, 2, 4, 6], 6, 1) // 0 */
export function nextFacing(faces, facing, step = 1) {
  const i = faces.indexOf(facing);
  return faces[((i < 0 ? 0 : i) + step + faces.length * 2) % faces.length];
}

/**
 * Pure function. Whether a shutter lets light through now: mode `a` 0 open, 1 closed, 2 blinking (phase offset `b` ticks).
 *
 * @example shutterOpen({a: 0, b: 0}, 5) // true
 * @example shutterOpen({a: 1, b: 0}, 5) // false
 * @example shutterOpen({a: 2, b: 0}, 5) // true (first half of the blink)
 * @example shutterOpen({a: 2, b: 0}, 35) // false
 */
export function shutterOpen(part, tickCount) {
  if (part.a === 0) return true;
  if (part.a === 1) return false;
  return (tickCount + part.b) % (2 * BLINK_TICKS) < BLINK_TICKS;
}

/* ------------------------------------------------------------------ optics */

definePart("lantern", {
  name: "Beam Lantern", block: "beam_lantern", color: "#f6d27a", box: [4, 0, 4, 12, 12, 12], faces: [0, 1, 2, 3, 4, 5, 6, 7, UP, DOWN], view: "lantern",
  hint: "Sends a steady beam the way it points.",
  source: () => Int32Array.from({length: BIN_COUNT}, () => LANTERN_BIN),
  rule: () => "Burns steadily.",
});

definePart("mirror", {
  name: "Mirror", block: "beam_mirror", color: "#c9d6e6", box: [3, 0, 3, 13, 16, 13], faces: [0, 1, 2, 3, 4, 5, 6, 7], view: "mirror",
  hint: "Turns a beam. Use it to turn it a step. Its back is dark.",
  turnStep: part => (part.b === QUARTER_TURN ? 2 : 1),
  respond: (part, dir, bins) => { const d = mirrorDir(part.facing, dir); return d < 0 ? [] : [{dir: d, bins: Int32Array.from(bins)}]; },
  moving: (part, net) => net.mountMoving(part),
  rule: () => "Returns what reaches it, minus the distance.",
});

definePart("splitter", {
  name: "Splitter", block: "beam_splitter", color: "#bcd0e8", box: [3, 0, 3, 13, 16, 13], faces: [0, 1, 2, 3], view: "splitter",
  hint: "Half of a beam goes on, half turns.",
  turnStep: part => (part.b === QUARTER_TURN ? 2 : 1),
  respond: (part, dir, bins) => {
    const turned = splitDir(part.facing, dir);
    if (turned === dir) return [{dir, bins: Int32Array.from(bins)}];
    const [straight, branch] = splitBins(bins);
    return [{dir, bins: straight}, {dir: turned, bins: branch}];
  },
  moving: (part, net) => net.mountMoving(part),
  rule: () => "Halves what arrives: one share on, one share turned.",
});

BIN_NAMES.forEach((hue, bin) => definePart(`filter_${hue}`, {
  name: `${hue[0].toUpperCase()}${hue.slice(1)} Filter`, block: `beam_filter_${hue}`, color: "#aab4c8", box: [3, 0, 3, 13, 16, 13], view: "filter", bin,
  hint: `Keeps only ${hue} light, and loses a tenth of that.`,
  respond: (part, dir, bins) => [{dir, bins: filterBins(bins, bin, FILTER_KEEP)}],
  rule: () => `Keeps ${hue} at nine tenths, drops the rest.`,
}));

definePart("shutter", {
  name: "Shutter", block: "beam_shutter", color: "#8a8f9c", box: [2, 0, 2, 14, 16, 14], view: "shutter",
  hint: "Use it to open, close, or blink.",
  respond: (part, dir, bins, net) => shutterOpen(part, net.tickCount) ? [{dir, bins: Int32Array.from(bins)}] : [],
  use: (part, sneak) => { part.a = (part.a + (sneak ? 2 : 1)) % 3; part.b = 0; return true; },
  tick: (part, power, net) => {
    const open = shutterOpen(part, net.tickCount), changed = open !== !!part.lastOpen;
    part.lastOpen = open;
    return changed;
  },
  moving: part => part.a === 2,
  rule: part => ["Passes light.", "Blocks light.", "Opens and closes on its own."][part.a],
});

/* --------------------------------------------------------------- receivers */

definePart("lamp", {
  name: "Beam Lamp", block: "beam_lamp", color: "#ffbe5c", box: [3, 0, 3, 13, 12, 13], view: "lamp",
  hint: "Shines with the light that reaches it.",
  rule: () => `Shines once ${fmtLm(POWER_MIN)} lm arrives.`,
});

definePart("rotor", {
  name: "Beam Rotor", block: "beam_rotor", color: "#9aa4b8", box: [1, 0, 1, 15, 16, 15], view: "rotor",
  hint: "Turns faster with more light. Whatever stands on top turns with it, a step at a time. Shafts at its sides and underneath carry its turning to machines.",
  kin: {role: "source", capacity: (part, power) => (power >= POWER_MIN ? Math.floor(power / POWER_PER_LOAD) : 0)},
  tick: (part, power, net) => {
    if (power < POWER_MIN) return false;
    part.a = (part.a + Math.floor(power * ROTOR_STEP / (ROTOR_POWER_PER_STEP_RATE * TICK_HZ))) % ROTOR_TURN;
    const step = part.a >> 10;
    if (step === part.b) return false;
    const delta = (step - part.b + 8) & 7;
    part.b = step;
    net.turnMount(part, delta);
    return true;
  },
  moving: (part, net) => net.power(part) >= POWER_MIN,
  rule: () => "Turns faster the more light arrives.",
});

definePart("piston", {
  name: "Beam Piston", block: "beam_piston", color: "#b4a58a", box: [1, 0, 1, 15, 15, 15], faces: [0, 2, 4, 6, UP, DOWN], view: "piston",
  hint: "Pushes out one block while light arrives.",
  tick: (part, power, net) => {
    const room = net.cellOpen(part.x + DIR_DX[part.facing], part.y + DIR_DY[part.facing], part.z + DIR_DZ[part.facing]);
    const target = power >= POWER_MIN && room ? PISTON_STROKE : power >= POWER_MIN ? part.a : 0;
    const step = PISTON_SPEED / TICK_HZ;
    part.a = target > part.a ? Math.min(target, part.a + step) : Math.max(target, part.a - step);
    return false;
  },
  rule: () => "Extends while light arrives.",
});

definePart("lift", {
  name: "Beam Lift", block: "beam_lift", color: "#c0b090", box: [0, 0, 0, 16, 6, 16], view: "lift",
  hint: "A platform rises while light arrives and sinks when it stops.",
  tick: (part, power, net) => {
    const stroke = net.freeAbove(part.x, part.y, part.z, Math.ceil(part.a / FIXED) + LIFT_LOOKAHEAD) * FIXED;
    part.a = power >= POWER_MIN ? Math.min(stroke, part.a + LIFT_UP_SPEED / TICK_HZ) : Math.max(0, part.a - LIFT_DOWN_SPEED / TICK_HZ);
    if (part.a > stroke) part.a = stroke;
    return false;
  },
  rule: () => "Raises its platform while light arrives.",
});

/**
 * Pure function. Facing a freshly placed part takes from where the player looks. A lantern points where you look, a mirror
 * turns its face toward you, a splitter takes the plane across your view, a piston pushes the way you look.
 *
 * @param {object} spec - part spec (`place`: "axis", "axle" (level axis only) or "flat" for the machine parts, else by kind)
 * @param {number} look8 - compass step of the view, 0..7 (0 north, clockwise)
 * @param {number} pitch - radians, positive looks up
 * @returns {number} facing
 *
 * @example placeFacing(PARTS.get("mirror"), 0, 0) // 4 (looking north: the face points south, at you)
 * @example placeFacing(PARTS.get("lantern"), 2, 0) // 2 (east)
 * @example placeFacing(PARTS.get("lantern"), 2, 1.3) // 8 (up)
 * @example placeFacing({place: "axle"}, 6, 1.3) // 2 (looking west, even steeply: the axle runs along x)
 */
export function placeFacing(spec, look8, pitch) {
  const steep = Math.abs(pitch) > 1.0;
  if (spec.place === "axis") return steep ? (pitch > 0 ? UP : DOWN) : ((look8 + 1) >> 1 << 1) & 7; // a shaft lies along the view
  if (spec.place === "axle") return ((look8 + 1) >> 1 << 1) & 3; // a wheel's axle lies along the view, level: 2 (x) or 0 (z)
  if (spec.place === "flat") return ((look8 + 1) >> 1 << 1) & 7; // belts and machines point away from you
  switch (spec.kind) {
    case "lantern": return steep && pitch > 0 ? UP : steep ? DOWN : look8;
    case "mirror": return (look8 + 4) & 7;
    case "splitter": return look8 & 3;
    case "piston": return steep ? (pitch > 0 ? UP : DOWN) : ((look8 + 1) >> 1 << 1) & 7;
    default: return 0;
  }
}

/** Pure function. The part kind of a block key, or undefined. @example partKindOfBlock("beam_mirror") // "mirror" */
export function partKindOfBlock(key) {
  for (const spec of PARTS.values()) if (spec.block === key) return spec.kind;
  return undefined;
}

/**
 * Pure function. The lift platform's box in world units for a stroke `a` (fixed-point blocks risen): 3/16 thick, resting on the 6/16 base.
 *
 * @returns {number[]} [x0, y0, z0, x1, y1, z1]
 *
 * @example liftPlatformBox({x: 0, y: 10, z: 0, a: 0})[4] // 10.5625 (top of the platform at rest)
 * @example liftPlatformBox({x: 0, y: 10, z: 0, a: 2048})[4] // 12.5625
 */
export function liftPlatformBox(part, a = part.a) {
  const rise = a / FIXED;
  return [part.x + 0.03, part.y + 0.375 + rise, part.z + 0.03, part.x + 0.97, part.y + 0.5625 + rise, part.z + 0.97];
}

/**
 * Pure function. The piston head's box in world units for an extension `a` (fixed-point blocks): a 3/16 plate that starts flush
 * inside the front face and moves out along the facing.
 *
 * @returns {number[]} [x0, y0, z0, x1, y1, z1]
 *
 * @example pistonHeadBox({x: 0, y: 0, z: 0, facing: 2, a: 1024}) // [1.8125, 0.0625, 0.0625, 2, 0.9375, 0.9375] (east, fully out)
 */
export function pistonHeadBox(part, a = part.a) {
  const e = a / FIXED, lo = [0.0625, 0.0625, 0.0625], hi = [0.9375, 0.9375, 0.9375];
  const axis = DIR_DX[part.facing] ? 0 : DIR_DY[part.facing] ? 1 : 2, sign = DIR_DX[part.facing] + DIR_DY[part.facing] + DIR_DZ[part.facing];
  if (sign > 0) { lo[axis] = 0.8125 + e; hi[axis] = 1 + e; } else { lo[axis] = -e; hi[axis] = 0.1875 - e; }
  const o = [part.x, part.y, part.z];
  return [lo[0] + o[0], lo[1] + o[1], lo[2] + o[2], hi[0] + o[0], hi[1] + o[1], hi[2] + o[2]];
}
