/**
 * Touch control maths: the stick, the look drag, tap and hold. Pure functions and the numbers they use; the pads (touch/controls.js) and the game pad
 * (gamepad.js) both read them, so a thumb and a controller stick behave alike.
 */

/** Inner part of the stick's travel that reads as zero (research: 10 to 18 % is usual; 15 % keeps a resting thumb still without a dead feel). */
export const STICK_DEADZONE = 0.15;
/** The stick pushed this far, in ring radii from where the thumb went down, sprints (past the edge of the ring, so a thumb at the edge does not sprint by accident). */
export const SPRINT_PUSH = 1.25;
/** A sprint that has begun lasts until the push falls back below this many ring radii (hysteresis: the thumb wobbles at the threshold). */
export const SPRINT_KEEP = 1.05;
/** Walking stick value (0..1) from which the digital forward/back/left/right actions count as held, and below which they let go (hysteresis; matters for the double-tap sprint, which counts presses of forward). */
export const DIGITAL_ON = 0.5, DIGITAL_OFF = 0.35;
/** Finger travel in CSS pixels that makes a touch a drag: less is a tap or a hold (Android's touch slop is 8 dp). */
export const TAP_SLOP = 8;
/** A touch that stays within the slop and ends before this many milliseconds is a tap (place / use). */
export const TAP_MS = 250;
/** A touch that stays within the slop for this many milliseconds starts breaking (a long press; Android's is 400, a block game wants it quicker). */
export const HOLD_MS = 300;
/** Radians turned per CSS pixel of look drag at the setting "Look speed 1" (a mouse count turns 0.0024; a finger travels far fewer pixels for the same turn). */
export const LOOK_PER_PIXEL_RATIO = 2.2;

/**
 * Pure function. The stick from a thumb's offset. The dead zone is cut out and the rest is stretched to fill 0..1, so the push grows from zero smoothly.
 *
 * @param {number} dx - thumb offset to the right of the ring's centre, CSS pixels
 * @param {number} dy - thumb offset below the ring's centre, CSS pixels (the screen's y)
 * @param {number} radius - ring radius, CSS pixels
 * @returns {{x: number, y: number, push: number, raw: number}} x right and y FORWARD (up the screen) in -1..1 (length at most 1); `push` that length; `raw` the thumb's distance in radii (can pass 1)
 *
 * @example stickVector(0, 0, 50) // {x: 0, y: 0, push: 0, raw: 0}
 * @example stickVector(0, -50, 50).y // 1 (full forward)
 * @example stickVector(50, 0, 50).x // 1 (full right)
 * @example stickVector(0, -4, 50).y // 0 (inside the dead zone)
 * @example stickVector(0, -100, 50).raw // 2 (thumb two radii out; the stick itself stays at 1)
 */
export function stickVector(dx, dy, radius, deadzone = STICK_DEADZONE) {
  const raw = Math.hypot(dx, dy) / radius;
  if (raw <= deadzone) return {x: 0, y: 0, push: 0, raw};
  const push = Math.min(1, (raw - deadzone) / (1 - deadzone)), scale = push / raw;
  return {x: dx / radius * scale, y: -dy / radius * scale, push, raw};
}

/**
 * Pure function. Which digital actions a stick holds, with hysteresis: an action turns on past DIGITAL_ON and off below DIGITAL_OFF.
 *
 * @param {{x: number, y: number}} stick
 * @param {{forward: boolean, back: boolean, left: boolean, right: boolean}} was - the answer of the last call
 * @returns {{forward: boolean, back: boolean, left: boolean, right: boolean}}
 *
 * @example stickDirections({x: 0, y: 1}, {}) // {forward: true, back: false, left: false, right: false}
 * @example stickDirections({x: 0, y: 0.4}, {forward: true}).forward // true (still above the off level)
 * @example stickDirections({x: 0, y: 0.4}, {}).forward // false (not yet at the on level)
 */
export function stickDirections(stick, was) {
  const hold = (value, wasOn) => value > (wasOn ? DIGITAL_OFF : DIGITAL_ON);
  return {forward: hold(stick.y, was.forward), back: hold(-stick.y, was.back), left: hold(-stick.x, was.left), right: hold(stick.x, was.right)};
}

/**
 * Pure function. Whether the stick sprints: the thumb is past SPRINT_PUSH radii, or past SPRINT_KEEP when it already sprints, and the stick points mostly forward.
 *
 * @param {number} raw - the thumb's distance in ring radii (stickVector `raw`)
 * @param {{x: number, y: number}} stick
 * @param {boolean} was - the answer of the last call
 *
 * @example stickSprints(1.3, {x: 0, y: 1}, false) // true
 * @example stickSprints(1.1, {x: 0, y: 1}, false) // false
 * @example stickSprints(1.1, {x: 0, y: 1}, true) // true (kept)
 * @example stickSprints(1.5, {x: 1, y: 0}, false) // false (sideways is not a sprint)
 */
export const stickSprints = (raw, stick, was) => raw >= (was ? SPRINT_KEEP : SPRINT_PUSH) && stick.y > Math.abs(stick.x);

/**
 * Pure function. What a finger that stays on the look area is doing: it has dragged (look), or is still and long enough to break, or is still and may yet be a tap.
 *
 * @param {number} travel - the largest distance from where it went down, CSS pixels
 * @param {number} heldMs - how long it has been down
 * @returns {"look"|"hold"|"wait"}
 *
 * @example fingerPhase(2, 100) // "wait"
 * @example fingerPhase(2, 400) // "hold"
 * @example fingerPhase(30, 100) // "look"
 * @example fingerPhase(30, 900) // "look" (once it has dragged it stays a look)
 */
export const fingerPhase = (travel, heldMs) => travel > TAP_SLOP ? "look" : heldMs >= HOLD_MS ? "hold" : "wait";

/**
 * Pure function. Whether a finger lifted now was a tap.
 *
 * @example isTap(3, 120) // true
 * @example isTap(3, 400) // false (it was a hold)
 * @example isTap(20, 100) // false (it was a drag)
 */
export const isTap = (travel, heldMs) => travel <= TAP_SLOP && heldMs < TAP_MS;

/**
 * Pure function. Mouse-count equivalents for a look drag: `Input.lookPixels` multiplies by the Input's sensitivity (0.0024 radians per count at the setting 1).
 * @param {number} speed - the setting "Look speed" (1 is the default)
 * @example lookGain(1) // 2.2
 * @example lookGain(0.5) // 1.1
 */
export const lookGain = speed => LOOK_PER_PIXEL_RATIO * speed;

/**
 * Pure function. The place a floating stick's ring is drawn: where the thumb went down, pulled inside the area so the whole ring stays on screen.
 *
 * @param {number} x - pointer x inside the area
 * @param {number} lo - area's left (or top) edge
 * @param {number} hi - area's right (or bottom) edge
 * @param {number} radius - ring radius
 * @example ringCentre(10, 0, 400, 60) // 60
 * @example ringCentre(200, 0, 400, 60) // 200
 * @example ringCentre(395, 0, 400, 60) // 340
 */
export const ringCentre = (x, lo, hi, radius) => Math.min(hi - radius, Math.max(lo + radius, x));
