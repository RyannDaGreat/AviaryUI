/**
 * The main shaft of the Deep Mine: a cage lift (the player's own elevator, elevator/shaft.js) from the surface to the lowest level, with a gate in its front at every landing that a
 * cart rolls through, and the headframe over it. Real mines hoist in a headframe: a tower over the shaft whose sheave wheel turns the hoist rope, with a cage that carries people and
 * cars up and down (the cage here is the elevator cab: it holds a cart on its two cage rails and the lift carries it).
 *
 * The cab and its rails are parked at the lowest landing; the gate of a landing the cab is not at is a closed iron door (`elevator_gate_x`), the one at the cab is an open rail piece
 * (`gate_rail_x`) the cart rolls over (elevator/logic.js `doorStates` swaps them as the cab moves).
 */
import {makeFrame} from "../structures/kit.js";
import {drawShaft as drawLiftShaft, CAB_DEPTH} from "../elevator/shaft.js";
import {B, writer} from "../mineshaft/draw.js";
import {STEP, LIFT, GATE_X, HALL, floorOf} from "./layout.js";
import {isOre} from "./underground.js";

/** Local v of the gate row (the front wall) and of the cab's two rail cells. */
const GATE_V = LIFT.vBack - CAB_DEPTH, CAGE_RAIL_V = [GATE_V + 1, GATE_V + 2];
/** Rock round the shaft (offsets): x from the front wall to one block behind the back wall, z across the hall. */
const SHELL = {x0: GATE_X, x1: LIFT.vBack + 1, half: HALL.half};
/** Row above the surface landing of the shaft house's roof slab (elevator/shaft.js SLAB_ROW above the top landing). */
const SLAB_ROW = 4;
/** The headframe: post offsets (x west and east of the cab, z across), height above the ground, rows of the cross beams, and the wheel (radius, width, turn rate in rad/s). */
export const FRAME = {x: [-5, 4], z: 3, height: 12, rows: [6, 12]};
export const WHEEL = {r: 1.5, width: 1, rate: 0.8};

/** Command. The cage shaft: the rock round it, the elevator, a gate at every landing, the cage rails on the parked cab, the shaft house's back wall at the surface. */
export function drawCage(b, kit) {
  const {cx, cz, S, N} = kit, L = floorOf(S, N), w = writer(b, cx, cz), f = makeFrame(b, cx, cz, LIFT.rot);
  w.fill(SHELL.x0, L - 1, -SHELL.half, SHELL.x1, S - 1, SHELL.half, B.stone, id => !isOre(id));
  drawLiftShaft(f, {cu: LIFT.cu, vBack: LIFT.vBack, L, step: STEP, count: N, pier: B.stone_brick, style: "service"});
  for (let k = 0; k <= N; k++) f.set(LIFT.cu, L + STEP * k + 1, GATE_V, k === 0 ? B.gate_rail_x : B.elevator_gate_x);
  for (const v of CAGE_RAIL_V) f.set(LIFT.cu, L + 1, v, B.cage_rail_x);
  w.fill(SHELL.x1, S + 1, -2, SHELL.x1, S + 3, 2, B.stone_brick); // the shaft house's back wall, at the surface landing
}

/** Command. The headframe over the cage: four posts, two rings of cross beams, a lantern, and the sheave wheel (a prop that turns) over the shaft. */
export function drawHeadframe(b, kit) {
  const {cx, cz, S} = kit, w = writer(b, cx, cz), [west, east] = FRAME.x, top = S + FRAME.height;
  for (const x of FRAME.x) for (const z of [-FRAME.z, FRAME.z]) w.fill(x, S + 1, z, x, top, z, B.oak_log);
  for (const row of FRAME.rows) {
    const y = S + row;
    for (const z of [-FRAME.z, FRAME.z]) w.fill(west, y, z, east, y, z, B.oak_planks);
    for (const x of FRAME.x) w.fill(x, y, -FRAME.z, x, y, FRAME.z, B.oak_planks);
  }
  w.set(west, top - 1, 0, B.hang_lantern);
  const hub = top - Math.ceil(WHEEL.r);
  w.fill(0, S + SLAB_ROW + 1, 0, 0, hub - 1, 0, B.chain); // the rope from the shaft house's roof up to the wheel, which hangs it from its hub block
  w.set(0, hub, 0, B.oak_planks);
  b.prop("wheel", cx + 0.5, top - WHEEL.r, cz + 0.5, {axis: "z", ...WHEEL});
}
