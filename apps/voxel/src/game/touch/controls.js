/**
 * The touch pads' behaviour: a floating stick that walks, a drag that looks, a tap that places and a long press that mines, and the buttons. It turns
 * fingers into the actions of input.js (`setAction`, `tapAction`, `lookPixels`, `stick`), so everything the game reads from the keys it reads from the pads.
 * It knows no DOM beyond the pointer events it is handed; touch/TouchPads.svelte draws the pads and forwards the events.
 */
import {stickVector, stickDirections, stickSprints, fingerPhase, isTap, lookGain, ringCentre, TAP_SLOP, HOLD_MS} from "./math.js";

/** Vibration of a button press, milliseconds (navigator.vibrate; Android only: iOS Safari has no vibration API). */
export const BUZZ_PRESS_MS = 8;
/** Vibration when a hold starts mining or a sprint begins, milliseconds. */
export const BUZZ_EDGE_MS = 14;
/** A latch button (sneak) pressed for less than this long toggles; longer, it only holds while the finger is down. */
export const LATCH_TAP_MS = 300;

/** Fingers by pointer id: what each one is doing. */
export class TouchControls {
  /**
   * @param {object} game - the Game (input, player, settings)
   * @param {{onStick: (view: object) => void, onHeld: (held: string[]) => void}} view - tells the pads what to draw: the stick ring (`{on, cx, cy, kx, ky, radius, sprint}` in CSS pixels in the stage) and the ids of latched or held buttons
   */
  constructor(game, view) {
    this.g = game; this.view = view;
    this.fingers = new Map();
    this.sprinting = false; this.dirs = {};
    this.latched = new Map(); // pad id -> action
    this.holdTimers = new Map();
  }

  get input() { return this.g.input; }
  get settings() { return this.g.settings; }

  /** Command. Vibrates the phone briefly when the setting is on and the browser can (Android Chromium; iOS Safari cannot). */
  buzz(ms) { if (this.settings.touchHaptics && "vibrate" in navigator) navigator.vibrate(ms); }

  /**
   * Command. A finger went down on the play area (the whole stage under the pads). The stick side takes it as the stick; the other side as a look drag.
   * The tap clock is the event time stamp, not the clock at the handler: a slow frame between down and up does not turn a tap into a hold.
   * @param {{pointerId: number, clientX: number, clientY: number, timeStamp: number}} e
   * @param {DOMRect} area - the play area
   * @param {number} radius - stick ring radius, CSS pixels
   */
  areaDown(e, area, radius) {
    const x = e.clientX - area.left, y = e.clientY - area.top;
    const stickSide = (x < area.width / 2) === (this.settings.touchHand === "right"); // right-handed: the stick is on the left half
    if (stickSide) {
      if ([...this.fingers.values()].some(f => f.kind === "stick")) return false;
      const fixed = this.settings.touchStick === "fixed";
      const cx = fixed ? this.homeOf(area, radius).x : ringCentre(x, 0, area.width, radius), cy = fixed ? this.homeOf(area, radius).y : ringCentre(y, 0, area.height, radius);
      this.fingers.set(e.pointerId, {kind: "stick", cx, cy, radius, x, y});
      this.updateStick(this.fingers.get(e.pointerId), x, y);
      return true;
    }
    if (!this.input.active()) return false;
    this.fingers.set(e.pointerId, {kind: "look", x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: e.timeStamp, travel: 0, phase: "wait", mining: false});
    this.holdTimers.set(e.pointerId, setTimeout(() => this.holdTick(e.pointerId), HOLD_MS));
    return true;
  }

  /** Query. Where the fixed stick's ring sits: bottom of the stick's side, a ring and a half in. */
  homeOf(area, radius) {
    const left = this.settings.touchHand === "right";
    return {x: left ? 2 * radius : area.width - 2 * radius, y: area.height - 2 * radius};
  }

  /** Command. A finger moved. @param {{pointerId: number, clientX: number, clientY: number, timeStamp: number}} e @param {DOMRect} area */
  areaMove(e, area) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    if (f.kind === "stick") { this.updateStick(f, e.clientX - area.left, e.clientY - area.top); return; }
    if (f.kind === "drag") { this.input.lookPixels(e.clientX - f.x, e.clientY - f.y, lookGain(this.settings.touchLook)); f.x = e.clientX; f.y = e.clientY; return; }
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.x = e.clientX; f.y = e.clientY;
    f.travel = Math.max(f.travel, Math.hypot(e.clientX - f.x0, e.clientY - f.y0));
    if (f.travel > TAP_SLOP || f.mining) this.input.lookPixels(dx, dy, lookGain(this.settings.touchLook)); // inside the slop a still thumb does not turn the view
    if (f.phase === "wait" && fingerPhase(f.travel, e.timeStamp - f.t0) === "look") { f.phase = "look"; clearTimeout(this.holdTimers.get(e.pointerId)); }
  }

  /** Command. A finger lifted or was cancelled. @param {{pointerId: number, timeStamp: number}} e */
  areaUp(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    clearTimeout(this.holdTimers.get(e.pointerId)); this.holdTimers.delete(e.pointerId);
    if (f.kind === "stick") { this.stickOff(); return; }
    if (f.kind === "drag") return;
    if (f.mining) { this.input.setAction("attack", false); return; }
    if (this.settings.touchTapUse && isTap(f.travel, e.timeStamp - f.t0)) { this.input.tapAction("use"); this.buzz(BUZZ_PRESS_MS); }
  }

  /** Command. A look finger has stayed still long enough: it mines until it lifts (and may still turn the view while it does). */
  holdTick(id) {
    const f = this.fingers.get(id);
    if (!f || f.kind !== "look" || f.phase !== "wait" || !this.settings.touchTapUse) return;
    f.phase = "hold"; f.mining = true;
    this.input.setAction("attack", true); this.buzz(BUZZ_EDGE_MS);
  }

  /** Command. The stick follows a finger at (x, y) in the stage; sets the analog stick and the digital actions. */
  updateStick(f, x, y) {
    const v = stickVector(x - f.cx, y - f.cy, f.radius);
    this.input.stick.x = v.x; this.input.stick.y = v.y;
    const dirs = stickDirections(v, this.dirs);
    for (const k of ["forward", "back", "left", "right"]) this.input.setAction(k, dirs[k]);
    this.dirs = dirs;
    const sprint = stickSprints(v.raw, v, this.sprinting);
    if (sprint && !this.sprinting) this.buzz(BUZZ_EDGE_MS);
    this.sprinting = sprint;
    this.input.setAction("sprint", sprint || this.latched.has("sprint"));
    const reach = Math.min(1, v.raw) * f.radius, angle = Math.atan2(y - f.cy, x - f.cx);
    this.view.onStick({on: true, cx: f.cx, cy: f.cy, radius: f.radius, kx: Math.cos(angle) * reach, ky: Math.sin(angle) * reach, sprint});
  }

  /** Command. The stick finger lifted: everything it held lets go. */
  stickOff() {
    this.input.stick.x = 0; this.input.stick.y = 0;
    for (const k of ["forward", "back", "left", "right"]) this.input.setAction(k, false);
    this.dirs = {}; this.sprinting = false;
    this.input.setAction("sprint", this.latched.has("sprint"));
    this.view.onStick({on: false, cx: 0, cy: 0, radius: 0, kx: 0, ky: 0, sprint: false});
  }

  /**
   * Command. A button went down.
   * @param {import("./pads.js").Pad} pad
   * @param {{pointerId: number, clientX: number, clientY: number}} e
   * @param {{menu: Function, actions: Function, chat: Function, pack: Function}} app - the callbacks of the pads that open the app's own panels
   */
  buttonDown(pad, e, app) {
    this.buzz(BUZZ_PRESS_MS);
    const finger = {kind: pad.how === "drag" ? "drag" : "button", id: pad.id, x: e.clientX, y: e.clientY, t0: performance.now()};
    this.fingers.set(e.pointerId, finger);
    switch (pad.how) {
      case "hold": this.input.setAction(pad.action, true); break;
      case "drag": this.input.setAction(pad.action, true); break;
      case "latch": if (this.latched.has(pad.id)) { this.latched.delete(pad.id); this.input.setAction(pad.action, false); finger.undid = true; } else { this.latched.set(pad.id, pad.action); this.input.setAction(pad.action, true); } break;
      case "tap": this.input.tapAction(pad.action); break;
      case "toggleFly": this.toggleFly(); break;
      default: finger.opens = pad.how; break; // a panel opens when the finger lifts on the button: a panel that opened under the finger would take the lift as a tap on itself
    }
    this.view.onHeld([...this.latched.keys()]);
  }

  /** Command. A button lifted. A latch that was held longer than a tap lets go; a hold lets go; a panel button opens its panel when the lift is on the button (a cancel moves off it). @param {DOMRect} rect the button */
  buttonUp(pad, e, app, rect) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    if (f.opens && e.type === "pointerup" && e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) app[f.opens]();
    if (pad.how === "hold" || pad.how === "drag") this.input.setAction(pad.action, false);
    if (pad.how === "latch" && !f.undid && performance.now() - f.t0 >= LATCH_TAP_MS) { this.latched.delete(pad.id); this.input.setAction(pad.action, false); }
    this.view.onHeld([...this.latched.keys()]);
  }

  /** Command. A button's finger moved: the weapon wheel's drag turns the wheel's pointer like the mouse does. */
  buttonMove(pad, e) {
    const f = this.fingers.get(e.pointerId);
    if (!f || f.kind !== "drag") return;
    this.input.lookPixels(e.clientX - f.x, e.clientY - f.y, lookGain(this.settings.touchLook));
    f.x = e.clientX; f.y = e.clientY;
  }

  /** Command. Creative flight on or off, like a double tap of jump. */
  toggleFly() { const p = this.g.player; if (p.mode === "creative") p.flying = !p.flying; }

  /** Command. Latched buttons (sneak) turn off: what the player is doing changed (got in a vehicle, sat down). */
  forgetLatches() {
    for (const action of this.latched.values()) this.input.setAction(action, false);
    this.latched.clear();
    this.view.onHeld([]);
  }

  /** Command. Lets go of everything: a dialog opened, the page was hidden, the pads were hidden. Latches are forgotten. */
  releaseAll() {
    for (const id of this.holdTimers.values()) clearTimeout(id);
    this.holdTimers.clear(); this.fingers.clear(); this.latched.clear();
    this.stickOff();
    for (const action of [...this.input.heldActions]) this.input.setAction(action, false);
    this.view.onHeld([]);
  }
}
