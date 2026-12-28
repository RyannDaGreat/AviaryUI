/* Keyboard and gamepad input for play mode. Keys are read by `code` (layout-independent positions). The runner polls
   `readInput()` once per simulation step; edges (jumpPressed, runPressed, pausePressed) are true for one step only. */

import {emptyInput} from "./engine.js";

export const KEYS = {
  left: ["ArrowLeft", "KeyA"],
  right: ["ArrowRight", "KeyD"],
  up: ["ArrowUp", "KeyW"],
  down: ["ArrowDown", "KeyS"],
  jump: ["Space", "KeyZ", "KeyK", "ArrowUp", "KeyW"],
  run: ["ShiftLeft", "ShiftRight", "KeyX", "KeyJ"],
  pause: ["Escape", "KeyP"],  // not Enter: it activates the focused menu button
  restart: ["KeyR"],
};
const GAMEPAD = {jump: [0, 1], run: [2, 3], pause: [9], restart: [8], up: [12], down: [13], left: [14], right: [15]};  // standard mapping button indices
const STICK_DEAD_ZONE = 0.4;  // a stick must lean past this to count as a direction

/**
 * Command. Starts listening to the keyboard on a window. Returns the input reader and a function to stop listening.
 *
 * @param {Window} target
 * @returns {{read: () => object, stop: () => void, held: Set<string>}}
 */
export function createInput(target) {
  const held = new Set();
  const tapped = new Set();  // keys pressed since the last read: a tap shorter than one step still counts for that step
  const previous = {jump: false, run: false, pause: false, restart: false};
  const isGameKey = code => Object.values(KEYS).some(list => list.includes(code));
  const down = event => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;  // typing in a field
    if (!isGameKey(event.code)) return;
    event.preventDefault();  // arrows and space must not scroll the page
    held.add(event.code); tapped.add(event.code);
  };
  const up = event => held.delete(event.code);
  const blur = () => held.clear();  // keys released while the window had no focus never send keyup
  target.addEventListener("keydown", down);
  target.addEventListener("keyup", up);
  target.addEventListener("blur", blur);

  /** Query (advances edge state). The input for this step from keys and the first connected gamepad. */
  function read() {
    const any = list => list.some(code => held.has(code) || tapped.has(code));
    const pad = firstGamepad();
    const button = name => Boolean(pad && GAMEPAD[name].some(i => pad.buttons[i]?.pressed));
    const axisX = pad ? pad.axes[0] ?? 0 : 0, axisY = pad ? pad.axes[1] ?? 0 : 0;
    const now = {
      left: any(KEYS.left) || button("left") || axisX < -STICK_DEAD_ZONE,
      right: any(KEYS.right) || button("right") || axisX > STICK_DEAD_ZONE,
      up: any(KEYS.up) || button("up") || axisY < -STICK_DEAD_ZONE,
      down: any(KEYS.down) || button("down") || axisY > STICK_DEAD_ZONE,
      jump: any(KEYS.jump) || button("jump"),
      run: any(KEYS.run) || button("run"),
      pause: any(KEYS.pause) || button("pause"),
      restart: any(KEYS.restart) || button("restart"),
    };
    const input = {...emptyInput(), ...now,
      jumpPressed: now.jump && !previous.jump, runPressed: now.run && !previous.run,
      pausePressed: now.pause && !previous.pause, restartPressed: now.restart && !previous.restart};
    Object.assign(previous, {jump: now.jump, run: now.run, pause: now.pause, restart: now.restart});
    tapped.clear();
    return input;
  }

  return {read, held, stop() { target.removeEventListener("keydown", down); target.removeEventListener("keyup", up); target.removeEventListener("blur", blur); }};
}

/** Query. The first connected gamepad, or null. */
export function firstGamepad() {
  if (!navigator.getGamepads) return null;
  return [...navigator.getGamepads()].find(pad => pad?.connected) ?? null;
}
