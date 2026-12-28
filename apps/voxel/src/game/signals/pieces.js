/**
 * Models of the signal parts: a few boxes each (the light engine's "pieces", see light/views.js), made facing north (-z) and turned by the
 * part's facing. Sensors look out of their back (+z in model space) and send their beam from their front (-z). State shows in the model:
 * amber glow means a beam is going out (inputs, logic) or light is arriving (outputs). Square boxes only.
 * Bodies wear the part block's own tiles (`SKIN`, tiles.js: the plate in the part colour with its glyph), so a part in the world is the same
 * object as its icon and its held cube; small fittings are flat colours.
 */
import {PARTS} from "../light/parts.js";
import {DIR_DX, DIR_DZ, DOWN, POWER_MIN} from "../light/constants.js";
import {facingQuat} from "../light/views.js";
import {hex, shade} from "../textures/color.js";
import {LEVELS} from "./constants.js";

/** The glowing amber of a live signal, and the dull amber of a lit-off lens. */
const LIVE = "#ffc24a", DULL = "#6a5436";
/** Half a block: model units are blocks. */
const HALF = 0.5;
/** Colour value that means "wear the part block's tiles" (views.js skinLayers `true`). */
const SKIN = "skin";
/** Dark ink of fittings (lens holes, slits): the glyph ink tone of the plates. */
const INK = "#24221e";

/**
 * Pure function. One box piece; the colour SKIN gives it the part block's tiles.
 *
 * @example box([0, 0, 0], [1, 1, 1], "#fff").glow // false
 * @example box([0, 0, 0], [1, 1, 1], SKIN).skin // true
 */
const box = (c, s, color, glow = false, turn = undefined) => (color === SKIN ? {c, s, skin: true, glow, turn} : {c, s, color, glow, turn});

/** Pure function. A flat slab of height h standing on the floor of the block. @example slab(0.25, 0.9, "#888").c[1] // -0.375 */
const slab = (h, w, color, turn) => box([0, -HALF + h / 2, 0], [w, h, w], color, false, turn);

/** Pure function. A colour as a CSS string, shaded. @example tone("#808080", 0) // "#808080" */
export function tone(color, step) {
  return "#" + shade(hex(color), step).map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
}

/** Query. Whether a part's beam is going out now. */
const sending = part => (part.lv ?? 0) > 0;

/** The pieces of each signal part kind: kind -> (part, ctx) => pieces. */
export const SIGNAL_PIECES = {
  lever(part, ctx, turn) {
    const on = part.a === 1, lean = on ? -1 : 1;
    return [slab(0.18, 0.5, SKIN, turn),
      box([0, -0.3, 0.06 * lean], [0.1, 0.2, 0.1], "#6a6258", false, turn),
      box([0, -0.12, 0.14 * lean], [0.1, 0.2, 0.1], "#6a6258", false, turn),
      box([0, 0.06, 0.2 * lean], [0.16, 0.16, 0.16], on ? LIVE : DULL, on, turn)];
  },
  button(part, ctx, turn) {
    const pressed = (part.a ?? 0) > 0;
    return [slab(0.1, 0.56, SKIN, turn), box([0, -HALF + 0.1 + (pressed ? 0.03 : 0.09), 0], [0.36, pressed ? 0.06 : 0.18, 0.36], pressed ? LIVE : SKIN, pressed, turn)];
  },
  plate(part, ctx, turn) {
    const down = sending(part);
    return [slab(down ? 0.03 : 0.07, 0.9, SKIN, turn), box([0, -HALF + 0.005, 0], [0.96, 0.01, 0.96], "#4a4640", false, turn)];
  },
  daylight(part, ctx, turn) {
    const level = (part.lv ?? 0) / LEVELS;
    return [slab(0.32, 1, SKIN, turn), box([0, -HALF + 0.34, 0], [0.62, 0.04, 0.62], tone(LIVE, -0.8 + level * 0.8), level > 0.4, turn)];
  },
  tripwire(part, ctx, turn) {
    const broken = (part.a ?? 0) > 0, line = part.line ?? 0, length = 0.15 + line;
    const out = [box([0, -0.14, 0], [0.4, 0.5, 0.4], SKIN, false, turn), box([0, -0.14, -0.22], [0.22, 0.22, 0.08], broken ? LIVE : DULL, broken, turn)];
    if (line > 0) out.push(box([0, -0.14, 0.3 + length / 2], [0.04, 0.04, length], broken ? "#ff8070" : "#c0453f", true, turn));
    return out;
  },
  rail_eye(part, ctx, turn) {
    const seen = (part.a ?? 0) > 0;
    return [box([0, -0.14, 0], [0.5, 0.6, 0.5], SKIN, false, turn), box([0, -0.1, 0.27], [0.3, 0.3, 0.06], INK, false, turn), box([0, -0.1, -0.27], [0.2, 0.2, 0.06], seen ? LIVE : DULL, seen, turn)];
  },
  observer(part, ctx, turn) {
    const seen = (part.a ?? 0) > 0;
    return [box([0, 0, 0], [0.84, 0.84, 0.84], SKIN, false, turn), box([0, 0, -0.43], [0.24, 0.24, 0.04], seen ? LIVE : DULL, seen, turn)];
  },
  reader(part, ctx, turn) {
    const level = part.lv ?? 0;
    const bar = (i, x) => box([x, -HALF + 0.12 + 0.07 * (i + 1), 0], [0.16, 0.14 + 0.14 * i, 0.16], level > i * 5 ? LIVE : DULL, level > i * 5, turn);
    return [slab(0.24, 0.94, SKIN, turn), bar(0, -0.26), bar(1, 0), bar(2, 0.26), box([0, -HALF + 0.3, 0.32], [0.3, 0.1, 0.12], "#46402e", false, turn)];
  },
  relay(part, ctx, turn) {
    const on = sending(part), setting = (part.b ?? 0) + 1;
    const out = [slab(0.2, 0.94, SKIN, turn), box([0, -HALF + 0.3, 0.34], [0.16, 0.2, 0.16], "#6a5a40", false, turn), box([0, -HALF + 0.3, -0.34], [0.16, 0.2, 0.16], on ? LIVE : DULL, on, turn)];
    for (let i = 0; i < 4; i++) out.push(box([-0.27 + i * 0.18, -HALF + 0.22, 0], [0.12, 0.04, 0.12], i < setting ? LIVE : "#3c3426", i < setting, turn));
    return out;
  },
  inverter(part, ctx, turn) {
    const on = sending(part);
    return [slab(0.2, 0.94, SKIN, turn), box([0, -HALF + 0.3, 0.34], [0.16, 0.2, 0.16], "#5a4a6a", false, turn), box([0, -HALF + 0.3, -0.34], [0.16, 0.2, 0.16], on ? LIVE : DULL, on, turn),
      box([0, -HALF + 0.26, 0], [0.4, 0.12, 0.14], "#3a2e46", false, turn)];
  },
  conduit(part, ctx, turn) {
    const lit = ctx.power >= POWER_MIN;
    return [box([0, 0, 0], [0.94, 0.94, 0.94], SKIN, false, turn), box([0, 0, 0.48], [0.5, 0.5, 0.04], "#2a303c", false, turn), box([0, 0, -0.48], [0.5, 0.5, 0.04], lit ? LIVE : DULL, lit, turn)];
  },
  lamp_block: () => [],
  piston(part, ctx, turn) {
    const face = {c: [0, 0, -0.4], s: [0.94, 0.94, 0.2], skin: {side: `${PARTS.get(part.kind).block}_top`}, turn}; // the pusher plate: the top tile of the block
    const out = part.a ? [] : [face];
    return [box([0, 0, part.a ? 0 : 0.1], [0.94, 0.94, part.a ? 0.94 : 0.74], SKIN, false, turn), ...out,
      ...(part.a ? [box([0, 0, -0.45], [0.36, 0.36, 0.1], "#5a584c", false, turn)] : [])];
  },
  servo(part, ctx, turn) {
    const on = ctx.power >= POWER_MIN;
    return [box([0, -0.18, 0], [0.62, 0.64, 0.62], SKIN, false, turn), box([0, 0.04, -0.2], [0.18, 0.12, 0.34], "#5a4a32", false, turn), box([0, 0.06, -0.4], [0.3, 0.16, 0.06], on ? LIVE : DULL, on, turn)];
  },
  note(part, ctx, turn) {
    const hit = ctx.power >= POWER_MIN;
    return [box([0, -0.04, 0], [0.9, 0.84, 0.9], SKIN, false, turn), box([0, 0.42, 0], [0.4, 0.14, 0.4], "#6a4a2a", false, turn), box([0, 0.46, 0], [0.14, 0.1, 0.14], hit ? LIVE : "#e0c890", hit, turn)];
  },
  holder(part, ctx, turn) {
    const on = ctx.power >= POWER_MIN, dispensing = part.kind === "dispenser";
    const out = [box([0, 0, 0], [0.94, 0.94, 0.94], SKIN, false, turn), box([0, 0, -0.48], [0.42, 0.42, 0.04], INK, false, turn)];
    if (dispensing) out.push(box([0, 0, -0.5], [0.12, 0.3, 0.02], "#4a463e", false, turn), box([0, 0, -0.5], [0.3, 0.12, 0.02], "#4a463e", false, turn));
    out.push(box([0, 0.42, 0.3], [0.18, 0.06, 0.18], on ? LIVE : DULL, on, turn));
    return out;
  },
  hopper_sig(part) {
    const f = part.facing, spout = f === DOWN ? [0, -0.32, 0] : [DIR_DX[f] * 0.3, -0.18, DIR_DZ[f] * 0.3];
    const size = f === DOWN ? [0.22, 0.4, 0.22] : [DIR_DX[f] ? 0.4 : 0.22, 0.22, DIR_DZ[f] ? 0.4 : 0.22];
    const busy = (part.inv?.in?.length ?? 0) > 0;
    return [box([0, 0.38, 0], [0.94, 0.24, 0.94], SKIN), box([0, 0.2, 0], [0.72, 0.16, 0.72], SKIN), box([0, 0.04, 0], [0.5, 0.18, 0.5], SKIN), box(spout, size, "#4a4e5a"),
      box([0, 0.5, 0], [0.6, 0.02, 0.6], busy ? "#c8a050" : "#2a2c34")];
  },
  sorter(part, ctx, turn) {
    const carrying = !!part.item;
    return [slab(0.55, 0.7, SKIN, turn), box([0, -0.18, -0.38], [0.22, 0.22, 0.1], "#6a4a7a", false, turn), box([-0.38, -0.18, 0], [0.1, 0.22, 0.22], "#6a4a7a", false, turn), box([0.38, -0.18, 0], [0.1, 0.22, 0.22], "#6a4a7a", false, turn),
      box([0, 0.1, 0], [0.3, 0.1, 0.3], carrying ? LIVE : "#4a3a5a", carrying, turn)];
  },
};

/** Which pieces function a part kind uses. */
const MODEL_OF = {button_stone: "button", button_wood: "button", plate_wood: "plate", plate_stone: "plate", plate_weighted: "plate", dropper: "holder", dispenser: "holder", block_piston: "piston", block_piston_sticky: "piston"};

/**
 * Command. Gives every signal part kind its model: sets `spec.pieces` (light/views.js `piecesOf` calls it for kinds it has no model for).
 * Piston arms and heads are blocks (blockdefs.js), not pieces.
 */
export function attachPieces() {
  for (const spec of PARTS.values()) {
    if (!spec.own) continue;
    const make = SIGNAL_PIECES[MODEL_OF[spec.kind] ?? spec.kind];
    if (!make) throw new Error(`signals/pieces.js: no model for part kind ${spec.kind}`);
    spec.pieces = (part, ctx) => make(part, ctx, facingQuat(part.facing));
  }
}
