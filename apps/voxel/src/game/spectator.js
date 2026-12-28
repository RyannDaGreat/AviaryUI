/**
 * Spectator mode: a camera that flies freely and passes through blocks. No body, no hand, no interaction: you cannot mine, place,
 * use, pick up, hurt or be hurt, and creatures do not notice you. The scroll wheel sets the flying speed.
 *
 * Movement is pure here (`spectatorVelocity`, `nextSpectatorSpeed`); `spectatorStep` applies it to the player's body without collision.
 */
import {bindingLabel} from "./input.js";

/** The mode id, next to "survival" and "creative". */
export const SPECTATOR = "spectator";

/** Flying speed when spectator mode starts, in blocks per second (the creative flying speed, player.js PLAYER.fly). */
export const SPECTATOR_START_SPEED = 11;
/** One wheel notch multiplies or divides the speed by this (4 notches double it). A factor, so the speed never reaches 0 or goes negative. */
export const SPECTATOR_SPEED_STEP = 2 ** (1 / 4);
/** Sprint (held) multiplies the speed by this for quick moves. */
export const SPECTATOR_SPRINT = 3;
/** How quickly the velocity follows the keys, per second: about a tenth of a second to reach full speed or stop. */
export const SPECTATOR_EASE = 12;
/**
 * Warp: Sprint held out in space (space/ghost.js). The wheel speed would take an hour to cross the belt, so the top speed grows with the distance to the
 * nearest world's surface, `share` of it per second (never less than the Sprint speed): leaving a world the spectator speeds up by itself, nearing one it slows
 * by itself and cannot overshoot, the way the cruise drive does (flight.js CRUISE). A share of 0.2 crosses from the home world to the Moon in about half a minute.
 */
export const SPECTATOR_WARP = {share: 0.2};
/** Input actions that read as not pressed in spectator mode (input.js `muted`): everything that mines, places, uses, drops, shoots, drives or opens the pack. */
export const SPECTATOR_MUTED = ["attack", "use", "pick", "drop", "reload", "vehicle", "lamp", "inventory", ...Array.from({length: 9}, (_, i) => `slot${i + 1}`)];
/** A position nothing is near: given to the item drops instead of the player's, so none is pulled to or picked up by a spectator. */
export const NOWHERE = [Infinity, Infinity, Infinity];

/**
 * Pure function. What the game says when the mode changes.
 *
 * @param {string} mode - "survival", "creative" or "spectator"
 * @param {Record<string, string>} bindings - action id to key code (input.js)
 * @returns {string}
 *
 * @example modeMessage("spectator", {spectator: "KeyN"}) // "Spectator mode: fly through anything, the wheel sets the speed, N leaves"
 * @example modeMessage("survival", {}) // "Survival mode"
 */
export function modeMessage(mode, bindings) {
  if (mode === SPECTATOR) return `Spectator mode: fly through anything, the wheel sets the speed, ${bindingLabel(bindings.spectator ?? "KeyN")} leaves`;
  return mode === "creative" ? "Creative mode: fly with a double tap on Space" : "Survival mode";
}

/**
 * Pure function. The speed after some wheel notches (positive = faster). Each notch multiplies by SPECTATOR_SPEED_STEP.
 *
 * @param {number} speed - blocks per second, > 0
 * @param {number} notches - wheel steps, positive = faster (the game passes minus its wheel, so wheel up is faster)
 * @returns {number}
 *
 * @example nextSpectatorSpeed(11, 4) // 22 (to float precision)
 * @example nextSpectatorSpeed(11, -4) // 5.5
 * @example nextSpectatorSpeed(11, 0) // 11
 */
export const nextSpectatorSpeed = (speed, notches) => speed * SPECTATOR_SPEED_STEP ** notches;

/**
 * Pure function. The velocity the keys ask for. Forward and back follow the full look direction (look down and press forward to dive),
 * left and right strafe level, jump and sneak go straight up and down. Diagonals are not faster.
 *
 * @param {number} yaw - radians (0 looks toward -z)
 * @param {number} pitch - radians (positive looks up)
 * @param {{fwd: number, side: number, up: number}} keys - each -1, 0 or 1 (side: +1 right; up: +1 jump)
 * @param {number} speed - blocks per second
 * @returns {number[]} [vx, vy, vz] in blocks per second
 *
 * @example spectatorVelocity(0, 0, {fwd: 1, side: 0, up: 0}, 10) // [-0, 0, -10]
 * @example spectatorVelocity(0, Math.PI / 2, {fwd: 1, side: 0, up: 0}, 10) // [-0, 10, ~0] (looking straight up: forward climbs)
 * @example spectatorVelocity(0, 0, {fwd: 0, side: 1, up: 1}, 10) // [7.07, 7.07, 0] (right and up together, not faster)
 */
export function spectatorVelocity(yaw, pitch, {fwd, side, up}, speed) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const v = [-sin * cp * fwd + cos * side, sp * fwd + up, -cos * cp * fwd - sin * side];
  const len = Math.hypot(v[0], v[1], v[2]);
  return len > 1 ? v.map(c => c / len * speed) : v.map(c => c * speed);
}

/**
 * Pure function. Eases a velocity toward a target over dt seconds (frame-rate independent).
 *
 * @param {number[]} v - [vx, vy, vz]
 * @param {number[]} target - [vx, vy, vz]
 * @param {number} dt - seconds
 * @returns {number[]}
 *
 * @example easeVelocity([0, 0, 0], [10, 0, 0], 1) // [~10, 0, 0] (one second is far past the ease time)
 * @example easeVelocity([10, 0, 0], [0, 0, 0], 0) // [10, 0, 0]
 */
export function easeVelocity(v, target, dt) {
  const k = 1 - Math.exp(-SPECTATOR_EASE * dt);
  return v.map((c, i) => c + (target[i] - c) * k);
}

/**
 * Pure function. The spectator's top speed out in space: the wheel speed, or with Sprint (warp) the larger of the Sprint speed and a share of the
 * distance to the nearest world's surface (SPECTATOR_WARP).
 *
 * @param {number} speed - the wheel speed, blocks per second
 * @param {boolean} warp - Sprint held
 * @param {number} distance - blocks to the nearest world's surface
 * @returns {number} blocks per second
 *
 * @example spectatorSpaceSpeed(11, false, 20000) // 11 (the wheel alone)
 * @example spectatorSpaceSpeed(11, true, 20000) // 4000 (warp: a fifth of the distance each second)
 * @example spectatorSpaceSpeed(11, true, 10) // 33 (close to a world warp is the Sprint speed: no overshoot)
 */
export const spectatorSpaceSpeed = (speed, warp, distance) => warp ? Math.max(speed * SPECTATOR_SPRINT, Math.max(0, distance) * SPECTATOR_WARP.share) : speed;

/**
 * Command. One spectator step: moves the player's body by the keys, through blocks (no collision), and keeps health, hunger and breath
 * full. Mutates `player.body` (position, velocity, onGround false) and the survival numbers.
 *
 * @param {import("./player.js").Player} player - `spectatorSpeed` is its flying speed
 * @param {{isDown: (action: string) => boolean}} input
 * @param {number} dt - seconds
 * @param {{maxHealth: number, maxHunger: number, maxBreath: number}} limits - player.js PLAYER
 */
export function spectatorStep(player, input, dt, limits) {
  const b = player.body, axis = (plus, minus) => (input.isDown(plus) ? 1 : 0) - (input.isDown(minus) ? 1 : 0);
  const keys = {fwd: axis("forward", "back"), side: axis("right", "left"), up: axis("jump", "sneak")};
  const speed = spectatorSpaceSpeed(player.spectatorSpeed, input.isDown("sprint"), player.warpDistance ?? 0); // Sprint: x3, and high over the ground the warp (SPECTATOR_WARP)
  [b.vx, b.vy, b.vz] = easeVelocity([b.vx, b.vy, b.vz], spectatorVelocity(player.yaw, player.pitch, keys, speed), dt);
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  b.onGround = false; player.flying = true; player.sneaking = false; player.sprinting = false; player.gliding = false; player.fallDistance = 0;
  player.health = limits.maxHealth; player.hunger = limits.maxHunger; player.breath = limits.maxBreath;
}
