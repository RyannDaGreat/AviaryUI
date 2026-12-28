/**
 * The bends of the Front (owner msg 295, R24: "it's a totally straight line ... I can bypass the entire thing by zooming through it in my car"). A bend is a stretch between two
 * set pieces where the corridor closes into a winding pass: cliffs come in to a narrow floor and the road swings from side to side, so a driver must slow down for every turn and
 * cannot cut across the open ground. Plain data and pure functions (route.js, gen.js and pieces.js read them): no DOM, no three.js.
 *
 * Glossary: bend = one such stretch (x range); pass = the narrowed corridor inside a bend; weight = 0 outside a bend and 1 deep inside it, eased over RAMP blocks at each end.
 */
import {smoothstep, lerp} from "../noise.js";
import {HALF} from "./age.js";

/** Half width of the floor inside a bend (blocks): the jeep is about 3 wide and the tank about 4, so a pass of 44 leaves room for a piece beside the road and for a turn, with no way round. */
export const PASS_HALF = 22;
/** How far (blocks) the road swings either side of its usual line, and the length (blocks) of one full swing. Tightest turn: radius PERIOD^2 / (4 * PI^2 * AMPLITUDE) = 6 blocks, under the 9 blocks a jeep needs at full speed (speed 15, turn 1.7 rad/s): a car must brake. */
export const SWING = {amplitude: 26, period: 80};
/** Blocks over which a bend eases in and out: the cliffs close in and the swing grows over this length, so the ground never steps. */
export const RAMP = 36;

/**
 * The bends, each between two set pieces with no landmark inside (checked against pieces.js LANDMARKS by tests/front_zones.mjs): between the beach and the town, the middle of the tank run,
 * the jungle road, the east bank of the canyon and the end of the Steelfields.
 */
export const BENDS = [
  {id: "coastroad", x0: 248, x1: 440},
  {id: "fordroad", x0: 960, x1: 1300},
  {id: "junglebend", x0: 1975, x1: 2255},
  {id: "eastbank", x0: 4668, x1: 4766},
  {id: "steelend", x0: 5040, x1: 5168},
];

/**
 * Pure function. How deep inside a bend x is: 0 outside every bend, 1 more than RAMP blocks inside, smooth between.
 * @example bendWeight(100) // 0
 * @example bendWeight(350) // 1
 * @example bendWeight(248 + RAMP / 2) // 0.5
 */
export function bendWeight(x) {
  let w = 0;
  for (const b of BENDS) if (x > b.x0 && x < b.x1) w = Math.max(w, smoothstep(b.x0, b.x0 + RAMP, x) * (1 - smoothstep(b.x1 - RAMP, b.x1, x)));
  return w;
}

/**
 * Pure function. How far (blocks) the road is pushed off its usual line by the bends at x: a sine swing that starts and ends at 0 in each bend.
 * @example bendOffset(100) // 0
 * @example Math.abs(bendOffset(248 + 30)) > 5 // true
 * @example Math.abs(bendOffset(350)) <= SWING.amplitude // true
 */
export function bendOffset(x) {
  const b = BENDS.find(r => x > r.x0 && x < r.x1);
  return b ? SWING.amplitude * Math.sin((x - b.x0) / SWING.period * Math.PI * 2) * bendWeight(x) : 0;
}

/**
 * Pure function. The half width of the corridor floor at x: the full width outside a bend, PASS_HALF deep inside one.
 * @example halfAt(100) // 56
 * @example halfAt(350) // 22
 */
export const halfAt = x => lerp(HALF, PASS_HALF, bendWeight(x));
