/*
  Player input: keyboard, touch zones and gamepad, merged into one state {left, right, plunger} that the game reads each frame,
  plus one-shot actions (nudge, start, pause, mute). The browser only offers gamepads on secure pages (https or localhost);
  `gamepadStatus()` says so plainly instead of failing silently.
*/

export const KEYS = {
  left: ["KeyZ", "ArrowLeft", "ShiftLeft"],
  right: ["Slash", "ArrowRight", "ShiftRight"],
  plunger: ["Space", "ArrowDown"],
  nudgeLeft: ["KeyA"], nudgeRight: ["KeyD"], nudgeUp: ["KeyW"],
  start: ["Enter"], pause: ["KeyP"], mute: ["KeyM"],
};
const PAD = {left: [4, 6, 14], right: [5, 7, 15], plunger: [0], nudgeLeft: [2], nudgeRight: [1], nudgeUp: [3], start: [9], pause: [8]};
const AXIS_DEAD = 0.5;                 // stick travel that counts as a press
const TEXT_ENTRY = "input, textarea, select, [contenteditable]";

/**
 * Pure function. Which action a key code means, or null.
 * @example actionForKey("KeyZ") // "left"
 * @example actionForKey("F5") // null
 */
export function actionForKey(code) {
  return Object.keys(KEYS).find(action => KEYS[action].includes(code)) ?? null;
}

export class Controls {
  /**
   * Command. Creates the controller. Nothing listens until attach().
   * @param {{onAction: (action: string) => void}} handlers  called once per press of nudge/start/pause/mute actions
   */
  constructor({onAction}) {
    this.onAction = onAction;
    this.held = new Set();              // keyboard actions currently held
    this.touch = {left: false, right: false, plunger: false};
    this.pad = {left: false, right: false, plunger: false};
    this.padEdges = new Set();          // gamepad one-shot actions currently down (for edge detection)
    this.padName = "";
    this.touchMap = null;
    this.keydown = event => this.onKey(event, true);
    this.keyup = event => this.onKey(event, false);
    this.blur = () => { this.held.clear(); this.touch = {left: false, right: false, plunger: false}; };
  }

  /** Command. Starts listening to the keyboard. */
  attach() {
    window.addEventListener("keydown", this.keydown);
    window.addEventListener("keyup", this.keyup);
    window.addEventListener("blur", this.blur);
  }

  /** Command. Stops listening. */
  detach() {
    window.removeEventListener("keydown", this.keydown);
    window.removeEventListener("keyup", this.keyup);
    window.removeEventListener("blur", this.blur);
    this.blur();
  }

  /** Command. One key event. Flippers and plunger are held states; the rest fire once per press. */
  onKey(event, down) {
    if (event.target.closest?.(TEXT_ENTRY) || event.ctrlKey || event.metaKey || event.altKey) return;
    const action = actionForKey(event.code);
    if (!action) return;
    if (["left", "right", "plunger"].includes(action)) {
      event.preventDefault();
      down ? this.held.add(action) : this.held.delete(action);
      return;
    }
    if (down && !event.repeat) { event.preventDefault(); this.onAction(action); }
  }

  /**
   * Command. Sets a touch control from the interface (a zone or a button). `name` is left, right or plunger.
   */
  setTouch(name, on) {
    this.touch[name] = on;
  }

  /** Query. The merged held state. */
  state() {
    return {
      left: this.held.has("left") || this.touch.left || this.pad.left,
      right: this.held.has("right") || this.touch.right || this.pad.right,
      plunger: this.held.has("plunger") || this.touch.plunger || this.pad.plunger,
    };
  }

  /** Command. Reads the first connected gamepad (call once per frame). */
  pollGamepad() {
    if (!window.isSecureContext || !navigator.getGamepads) return;
    const pad = [...navigator.getGamepads()].find(Boolean);
    this.padName = pad?.id ?? "";
    if (!pad) { this.pad = {left: false, right: false, plunger: false}; return; }
    const down = list => list.some(index => pad.buttons[index]?.pressed);
    this.pad = {
      left: down(PAD.left) || pad.axes[0] < -AXIS_DEAD,
      right: down(PAD.right) || pad.axes[0] > AXIS_DEAD,
      plunger: down(PAD.plunger) || pad.axes[1] > AXIS_DEAD,
    };
    for (const action of ["nudgeLeft", "nudgeRight", "nudgeUp", "start", "pause"]) {
      const isDown = down(PAD[action]);
      if (isDown && !this.padEdges.has(action)) { this.padEdges.add(action); this.onAction(action); }
      if (!isDown) this.padEdges.delete(action);
    }
  }

  /**
   * Query. One plain sentence about the gamepad, for the help dialog.
   * @returns {string}
   */
  gamepadStatus() {
    if (!window.isSecureContext) return "Gamepads need https or localhost. This page is plain http, so the browser hides them.";
    if (!navigator.getGamepads) return "This browser has no gamepad support.";
    return this.padName ? `Gamepad connected: ${this.padName}` : "No gamepad found. Connect one and press a button.";
  }
}
