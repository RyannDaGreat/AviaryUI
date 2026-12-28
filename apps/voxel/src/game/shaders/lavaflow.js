/**
 * Lava flow (owner msg 285: "the UV mapping on some of that lava when it's blowing down a mountain just looks so fucked up").
 *
 * The tile used to be slid by `flow * time` where `flow` changes from pixel to pixel (it is the downhill direction, interpolated over each
 * top and zero on every side). Two neighbouring pixels with different flows move apart without limit, so a flow sheared the texture further
 * every second (the stretched streaks and the torn edges between a top and its side). Now the tile is slid by a flow that is
 * reset every LAVA_PERIOD seconds, two copies half a period apart, cross-faded (the standard flow map): the shear never grows past what one
 * period gives, and it is the same in every block because it depends only on the world position and the clock.
 *
 * The tile coordinates themselves are world-anchored per face by the mesher (mesher.js emitQuad): a top is (x, z), an x face (z, -y), a z face
 * (x, -y), one tile per block everywhere, so neighbouring blocks agree. Sides now flow down (+t, t is -y) at LAVA_FALL_SPEED times the
 * crawl, the same for a fall and for the wall of a thick flow, so a top and the side below it move together.
 *
 * The JS functions are the reference for the GLSL below (same constants), and tests/lavaflow.mjs runs their examples.
 */

/** Seconds one flow phase lasts before its offset snaps back (hidden: the copy half a period away is then at full weight). */
export const LAVA_PERIOD = 5.0;
/** Tile units per second the lava crawls at a flow of 1 (lava is thick: a slow walk), and how many times faster its sides move (a fall is not a crawl). */
export const LAVA_CRAWL = 0.08, LAVA_FALL_SPEED = 3.0;
/** Face shade written by the mesher (mesher.js SHADE): a top is 1, a bottom 0.5; sides lie in between. */
export const SHADE_TOP = 0.95, SHADE_BOTTOM = 0.6;

/**
 * Pure function. The two flow-map phases at a time, and how much of the second copy is shown.
 *
 * @param {number} time - seconds
 * @param {number} [period=LAVA_PERIOD]
 * @returns {{a: number, b: number, blendB: number}} phases in 0..1 (0 = just reset) of copy A and copy B (half a period later), and the weight of B (0 when B resets, 1 when A does)
 * @example flowPhases(0) // {a: 0, b: 0.5, blendB: 1}
 * @example flowPhases(1.25) // {a: 0.25, b: 0.75, blendB: 0.5}
 * @example flowPhases(2.5) // {a: 0.5, b: 0, blendB: 0}
 */
export function flowPhases(time, period = LAVA_PERIOD) {
  const a = (time / period) % 1, b = (a + 0.5) % 1;
  return {a, b, blendB: Math.abs(2 * a - 1)};
}

/**
 * Pure function. The tile offset of a copy at a phase: back along the flow by the distance the flow covers in that phase, centred so the
 * copies swing +- half a period around the rest position.
 *
 * @param {number[]} flow - [s, t] flow in tile coordinates (length 0..1; see liquidFlow)
 * @param {number} phase - 0..1
 * @param {number} [period=LAVA_PERIOD]
 * @returns {number[]} [ds, dt] to add to the tile coordinates
 * @example phaseOffset([1, 0], 0) // [0.2, 0] just reset: half a period of crawl ahead (5 s at 0.08 tile per second, centred)
 * @example phaseOffset([0, 1], 1) // [0, -0.2] about to reset: half a period behind, along t
 */
export function phaseOffset(flow, phase, period = LAVA_PERIOD) {
  const k = -LAVA_CRAWL * period * (phase - 0.5);
  return [flow[0] * k, flow[1] * k];
}

/**
 * Pure function. The flow of a lava pixel in tile coordinates (s, t), by face. A top follows the downhill direction the mesher stored
 * (x, z: the tile's s and t on a top). A side runs straight down: +t, because t is -y. A bottom does not move.
 *
 * @param {number} shade - the face shade of the pixel (SHADE_TOP and up is a top, below SHADE_BOTTOM a bottom)
 * @param {number[]} topFlow - [x, z] downhill flow of a top, each -1..1
 * @returns {number[]} [s, t]
 * @example liquidFlow(1, [0.5, -0.25]) // [0.5, -0.25]
 * @example liquidFlow(0.8, [0.5, -0.25]) // [0, 3]
 * @example liquidFlow(0.5, [0.5, -0.25]) // [0, 0]
 */
export function liquidFlow(shade, topFlow) {
  if (shade >= SHADE_TOP) return topFlow;
  if (shade < SHADE_BOTTOM) return [0, 0];
  return [0, LAVA_FALL_SPEED];
}

/** GLSL: the same three functions; `lavaFlowOf` takes the stored top flow and the face shade. */
export const LAVA_FLOW_GLSL = `
const float LAVA_PERIOD = ${LAVA_PERIOD.toFixed(1)}, LAVA_CRAWL_SPEED = ${LAVA_CRAWL.toFixed(2)}, LAVA_FALL_SPEED = ${LAVA_FALL_SPEED.toFixed(1)};
/** Flow in tile coordinates (s, t): a top follows topFlow, a side runs down (+t), a bottom is still (see lavaflow.js liquidFlow). */
vec2 lavaFlowOf(vec2 topFlow, float shade) {
  return shade >= ${SHADE_TOP.toFixed(2)} ? topFlow : shade < ${SHADE_BOTTOM.toFixed(2)} ? vec2(0.0) : vec2(0.0, LAVA_FALL_SPEED);
}
/** Tile offset of one flow-map copy at a phase (see phaseOffset). */
vec2 lavaPhaseOffset(vec2 flow, float phase) { return flow * (-LAVA_CRAWL_SPEED * LAVA_PERIOD * (phase - 0.5)); }
`;
