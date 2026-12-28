/**
 * Movement gear, the numbers and rules, pure (no game state, no blocks): Speed Boots, Jump Boots, Jump Bottle, Water Walking Boots, Ice Skates,
 * Climbing Claws, Umbrella and Rocket Boots. The player (player.js) asks these functions what its worn and held items change, body.js applies the
 * ones that move the body, runtime.js plays the sounds and flames.
 *
 * WHAT CHANGES IN THE PHYSICS (all of it, nothing else in player.js moves):
 *   - speed: walking, sprinting, sneaking, treading water and flying speed are multiplied by `moveMultipliers(gear).speed`. Fast swimming (swim.js)
 *     has its own formula, which takes only Fin Boots.
 *   - jump: the take-off speed of a jump (PLAYER.jump) is multiplied by `moveMultipliers(gear).jump`. The height of a jump goes with the square of
 *     the speed, so +20% speed is +44% height.
 *   - skates: on a slip block (ice) the speed gets the skate share on top, and the ground acceleration there is `iceAccel` instead of the plain
 *     ice value: pushing speeds up quickly, coasting hardly slows down.
 *   - claws: `clawGrips` lets a body that is falling or rising slowly against a wall, with jump held, climb it at a share of the ladder speed.
 *   - umbrella: the fastest fall is `fallCap`, and a fall at that speed is no fall (no fall damage).
 *   - bottle: `airJumpStep` gives that many extra jumps in the air, restored on landing.
 *   - rocket: `rocketStep` gives one burst of lift per press of jump in the air, then a cooldown; `rocketLift` is the speed it pushes the body to.
 *   - water walking: body.js `waterTop` finds the surface to stand on; the body is put on it each frame (player.js, before the surroundings are read).
 *
 * A future status-effect system (potions of swiftness or leaping) adds its shares through `moveGear`'s `effects` argument: one place.
 */

/** Worn item fields this group adds to the armour effects (armor/catalog.js `wornEffects` takes the strongest piece of each). */
export const MOVE_EFFECT_KEYS = ["speed", "jump", "waterwalk", "skate", "claw", "rocket"];
/** What the worn effects of this group are when nothing is worn. */
export const NO_MOVE_EFFECTS = Object.freeze(Object.fromEntries(MOVE_EFFECT_KEYS.map(k => [k, 0])));
/** What a held item can add on top of the worn effects: the fastest fall (blocks per second, 0 = none) and the extra jumps in the air. */
export const NO_HELD_EFFECTS = Object.freeze({slowfall: 0, airjumps: 0});
/** Shares a status effect adds to speed and jump (see `moveGear`). */
export const NO_STATUS_EFFECTS = Object.freeze({speed: 0, jump: 0});
/** Everything `moveGear` adds to the armour effects: the worn effects of this group and the held ones (the gear of a player with nothing worn or held). */
export const NO_MOVE_GEAR = Object.freeze({...NO_MOVE_EFFECTS, ...NO_HELD_EFFECTS});

/** Skates on ice: ground acceleration (blocks per second squared) while pushing, and while coasting. Plain ice is 3.2 both ways (player.js PLAYER.iceAccel). */
export const SKATE_PUSH_ACCEL = 9, SKATE_COAST_ACCEL = 1;
/** A jump made in the air with a Jump Bottle takes off at this share of a ground jump (the air gives less to push on). */
export const AIR_JUMP_SHARE = 0.9;
/** Rocket Boots: seconds of lift per burst, the upward speed it pushes the body to (blocks per second), how hard it pushes (blocks per second squared), and the cooldown after a burst (seconds). */
export const ROCKET_SECONDS = 1.2, ROCKET_RISE = 3.5, ROCKET_ACCEL = 45, ROCKET_COOLDOWN = 2.5;

/**
 * Pure function. The worn and held effects together, as the gear the player reads each frame: every worn effect, the speed and jump shares with the
 * status effects added, and the effects of the held item (Umbrella, Jump Bottle).
 *
 * @param {object} worn - armor/catalog.js `wornEffects`: {points, glow, breath, heat, fall, swim, speed, jump, waterwalk, skate, claw, rocket}
 * @param {{slowfall?: number, airjumps?: number}|null} held - definition of the item in hand (null for an empty hand)
 * @param {{speed: number, jump: number}} [status] - shares added by status effects (potions); a speed share of 0.5 is +50%
 * @returns {object} the worn effects, with `speed` and `jump` including the status shares, plus `slowfall` and `airjumps`
 *
 * @example moveGear({points: 1, speed: 0.25, jump: 0}, null).speed // 0.25
 * @example moveGear({speed: 0.25, jump: 0}, {slowfall: 4}, {speed: 0.5, jump: 0.25}) // {speed: 0.75, jump: 0.25, slowfall: 4, airjumps: 0}
 * @example moveGear({speed: 0, jump: 0}, {airjumps: 1}).airjumps // 1
 */
export const moveGear = (worn, held, status = NO_STATUS_EFFECTS) => ({
  ...worn, speed: worn.speed + status.speed, jump: worn.jump + status.jump, slowfall: held?.slowfall ?? 0, airjumps: held?.airjumps ?? 0,
});

/**
 * Pure function. The multipliers movement gear puts on the speed and on the take-off speed of a jump.
 *
 * @param {{speed: number, jump: number, skate: number}} gear - from `moveGear`
 * @param {boolean} skating - standing on a slip block (ice)
 * @returns {{speed: number, jump: number}}
 *
 * @example moveMultipliers({speed: 0.25, jump: 0, skate: 0}, false) // {speed: 1.25, jump: 1}
 * @example moveMultipliers({speed: 0, jump: 0.25, skate: 0.5}, false) // {speed: 1, jump: 1.25}: skates only work on ice
 * @example moveMultipliers({speed: 0.25, jump: 0, skate: 0.5}, true) // {speed: 1.875, jump: 1}
 */
export const moveMultipliers = (gear, skating) => ({speed: (1 + gear.speed) * (skating && gear.skate ? 1 + gear.skate : 1), jump: 1 + gear.jump});

/**
 * Pure function. How much higher a jump goes with a take-off speed multiplier (height goes with the square of the speed).
 *
 * @example jumpHeightShare(1.2) // 1.44
 * @example jumpHeightShare(1) // 1
 */
export const jumpHeightShare = jumpMultiplier => jumpMultiplier ** 2;

/**
 * Pure function. Ground acceleration on a slip block (ice): the plain value, or with skates on pushing fast and coasting slowly.
 *
 * @param {{skate: number}} gear
 * @param {number} plain - the acceleration without skates (PLAYER.iceAccel)
 * @param {boolean} pushing - a move key is held
 * @returns {number} blocks per second squared
 *
 * @example iceAccel({skate: 0}, 3.2, true) // 3.2
 * @example iceAccel({skate: 0.5}, 3.2, true) // 9
 * @example iceAccel({skate: 0.5}, 3.2, false) // 1
 */
export const iceAccel = (gear, plain, pushing) => gear.skate ? (pushing ? SKATE_PUSH_ACCEL : SKATE_COAST_ACCEL) : plain;

/**
 * Pure function. The fastest fall (blocks per second, as a positive number): the terminal speed, or the umbrella's.
 *
 * @example fallCap({slowfall: 0}, 55) // 55
 * @example fallCap({slowfall: 4}, 55) // 4
 */
export const fallCap = (gear, terminal) => gear.slowfall > 0 ? Math.min(gear.slowfall, terminal) : terminal;

/**
 * Pure function. Whether the umbrella is carrying the body: it is held, and the body falls at its speed (so the fall is no fall).
 *
 * @param {{slowfall: number}} gear
 * @param {number} vy - vertical speed, negative is down
 * @returns {boolean}
 *
 * @example holdsFall({slowfall: 4}, -4) // true
 * @example holdsFall({slowfall: 4}, -20) // false: still speeding up
 * @example holdsFall({slowfall: 0}, -1) // false: no umbrella
 */
export const holdsFall = (gear, vy) => gear.slowfall > 0 && vy < 0 && vy >= -gear.slowfall;

/**
 * Pure function. Whether Climbing Claws hold on: a worn pair, jump held, a wall against the body, in the air, on no ladder or liquid, and not
 * already rising faster than the claws climb (so the claws never slow down a jump).
 *
 * @param {{claw: number}} gear
 * @param {{vy: number, onGround: boolean, hitWall: boolean}} body
 * @param {boolean} jumpDown
 * @param {boolean} freeAir - false on a ladder, in water or lava, flying
 * @param {number} climbSpeed - ladder climbing speed (PLAYER.climb), blocks per second
 * @returns {boolean}
 *
 * @example clawGrips({claw: 0.8}, {vy: 0, onGround: false, hitWall: true}, true, true, 3.4) // true
 * @example clawGrips({claw: 0.8}, {vy: 9, onGround: false, hitWall: true}, true, true, 3.4) // false: still rising fast
 * @example clawGrips({claw: 0.8}, {vy: 0, onGround: true, hitWall: true}, true, true, 3.4) // false: on the ground a jump is a jump
 * @example clawGrips({claw: 0}, {vy: 0, onGround: false, hitWall: true}, true, true, 3.4) // false: no claws
 */
export const clawGrips = (gear, body, jumpDown, freeAir, climbSpeed) =>
  gear.claw > 0 && jumpDown && freeAir && body.hitWall && !body.onGround && body.vy <= climbSpeed * gear.claw;

/**
 * Pure function. The climbing speed of claws on a wall.
 *
 * @example clawSpeed({claw: 0.75}, 4) // 3
 */
export const clawSpeed = (gear, climbSpeed) => climbSpeed * gear.claw;

/**
 * Pure function. One step of the extra jumps in the air: what has been used, and whether this frame makes a jump.
 *
 * @param {number} used - extra jumps used since the last landing
 * @param {{press: boolean, grounded: boolean}} now - `press`: jump went down this frame; `grounded`: the body is on the ground
 * @param {number} allowed - extra jumps the held item gives
 * @returns {{used: number, jump: boolean}}
 *
 * @example airJumpStep(0, {press: true, grounded: false}, 1) // {used: 1, jump: true}
 * @example airJumpStep(1, {press: true, grounded: false}, 1) // {used: 1, jump: false}: no more in this fall
 * @example airJumpStep(1, {press: true, grounded: true}, 1) // {used: 0, jump: false}: landing gives it back (the ground jump is the player's own)
 * @example airJumpStep(0, {press: true, grounded: false}, 0) // {used: 0, jump: false}
 */
export const airJumpStep = (used, {press, grounded}, allowed) =>
  grounded ? {used: 0, jump: false} : press && used < allowed ? {used: used + 1, jump: true} : {used, jump: false};

/**
 * Pure function. One step of Rocket Boots. A press of jump in the air starts a burst (when the cooldown is over); the burst lasts ROCKET_SECONDS while
 * jump stays held, ends when jump is let go or the body lands, and starts the cooldown.
 *
 * @param {{burst: number, cooldown: number}} rocket - seconds of burst left, seconds of cooldown left
 * @param {{press: boolean, held: boolean, airborne: boolean}} now - jump went down this frame, jump is held, the body is in free air
 * @param {number} dt - seconds
 * @returns {{rocket: {burst: number, cooldown: number}, thrust: boolean, started: boolean, ended: boolean}}
 *
 * @example rocketStep({burst: 0, cooldown: 0}, {press: true, held: true, airborne: true}, 0.5).thrust // true
 * @example rocketStep({burst: 0, cooldown: 1}, {press: true, held: true, airborne: true}, 0.5).started // false: cooling down
 * @example rocketStep({burst: 0.5, cooldown: 0}, {press: false, held: false, airborne: true}, 0.1) // {rocket: {burst: 0, cooldown: 2.5}, thrust: false, started: false, ended: true}
 * @example rocketStep({burst: 0.1, cooldown: 0}, {press: false, held: true, airborne: true}, 0.5).rocket // {burst: 0, cooldown: 2.5}: the burst ran out
 */
export function rocketStep({burst, cooldown}, {press, held, airborne}, dt) {
  cooldown = Math.max(0, cooldown - dt);
  const started = burst === 0 && press && airborne && cooldown === 0;
  if (started) burst = ROCKET_SECONDS;
  const thrust = burst > 0 && held && airborne;
  let ended = false;
  if (burst > 0) {
    burst = thrust ? Math.max(0, burst - dt) : 0;
    if (burst === 0) { cooldown = ROCKET_COOLDOWN; ended = true; }
  }
  return {rocket: {burst, cooldown}, thrust, started, ended};
}

/**
 * Pure function. The vertical speed after one frame of rocket thrust: pushed up to ROCKET_RISE, never slowed if it is already faster.
 *
 * @example rocketLift(-10, 0.1) // -5.5
 * @example rocketLift(3, 0.1) // 3.5
 * @example rocketLift(6, 0.1) // 6
 */
export const rocketLift = (vy, dt) => vy >= ROCKET_RISE ? vy : Math.min(ROCKET_RISE, vy + ROCKET_ACCEL * dt);

/** Percent of a share, for the lines below. */
const percent = share => Math.round(share * 100);

/**
 * Pure function. One plain line of what a worn movement piece does, or "" when the definition has none of these effects.
 *
 * @example moveEffectLine({speed: 0.3}) // "Runs 30% faster."
 * @example moveEffectLine({jump: 0.2}) // "Jumps 44% higher."
 * @example moveEffectLine({waterwalk: 1}) // "Walks on water."
 * @example moveEffectLine({skate: 0.5}) // "Glides 50% faster on ice."
 * @example moveEffectLine({rocket: 1}) // "Hold jump in the air for a burst of lift."
 * @example moveEffectLine({fall: 0.75}) // ""
 */
export function moveEffectLine(d) {
  if (d.speed) return `Runs ${percent(d.speed)}% faster.`;
  if (d.jump) return `Jumps ${percent(jumpHeightShare(1 + d.jump) - 1)}% higher.`;
  if (d.waterwalk) return "Walks on water.";
  if (d.skate) return `Glides ${percent(d.skate)}% faster on ice.`;
  if (d.claw) return "Climbs walls while you hold jump.";
  if (d.rocket) return "Hold jump in the air for a burst of lift.";
  return "";
}
