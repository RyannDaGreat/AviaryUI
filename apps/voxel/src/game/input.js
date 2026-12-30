/**
 * Input: keyboard, mouse buttons, wheel and mouse look (pointer lock, or drag when the lock is not available).
 * Actions are rebindable; a binding is a `KeyboardEvent.code` or "Mouse0" / "Mouse1" / "Mouse2".
 * A scripted driver (tests) can use `press`, `release` and `lookBy` without any real device.
 */

/** Wheel pixels that make one notch: a classic mouse wheel click reports 100 (or 120); a trackpad sends many small deltas per swipe, so a swipe adds up to a few notches, not one per event. */
export const WHEEL_PIXELS_PER_NOTCH = 100;
/** Wheel deltaMode 1 (lines, Firefox) and 2 (pages) in pixels, so every browser counts the same notches. */
const WHEEL_UNIT_PIXELS = [1, 40, 800];

/**
 * Pure function. Wheel event delta in notches (positive = down / next).
 * @param {number} deltaY - WheelEvent.deltaY
 * @param {number} deltaMode - WheelEvent.deltaMode (0 pixels, 1 lines, 2 pages)
 * @returns {number}
 * @example wheelNotches(100, 0) // 1
 * @example wheelNotches(4, 0) // 0.04 (one trackpad event)
 * @example wheelNotches(3, 1) // 1.2 (Firefox: 3 lines)
 */
export const wheelNotches = (deltaY, deltaMode) => deltaY * WHEEL_UNIT_PIXELS[deltaMode] / WHEEL_PIXELS_PER_NOTCH;

/** Modifier keys: pressing one on its own is a plain press, never part of a chord. */
const MODIFIER_CODES = new Set(["ControlLeft", "ControlRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight", "ShiftLeft", "ShiftRight"]);

/**
 * Pure function. The modifiers held with a key press, in the fixed order Ctrl, Alt, Shift, Meta, joined with "+"; "" for a plain press. The press of a modifier key itself has no chord.
 * A chord is a different shortcut from the plain key: Ctrl+V is not V.
 *
 * @param {{code: string, ctrlKey?: boolean, altKey?: boolean, shiftKey?: boolean, metaKey?: boolean}} e - a KeyboardEvent
 * @returns {string}
 *
 * @example chordOf({code: "KeyV", ctrlKey: true}) // "Ctrl"
 * @example chordOf({code: "KeyQ", ctrlKey: true, shiftKey: true}) // "Ctrl+Shift"
 * @example chordOf({code: "KeyV"}) // ""
 * @example chordOf({code: "ControlLeft", ctrlKey: true}) // ""
 */
export const chordOf = e => MODIFIER_CODES.has(e.code) ? "" : [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta"].filter(Boolean).join("+");

/**
 * Pure function. Whether a key pressed with the modifiers `held` counts for an action that wants `chord`: the chords must be equal. The one leeway: Shift is the Sneak key, held while
 * playing, so an action that is not `plain` also counts with Shift held when it wants no chord.
 *
 * @example chordMatches("", "", true) // true
 * @example chordMatches("Ctrl", "", true) // false: Ctrl+V is not V
 * @example chordMatches("Ctrl", "Ctrl", false) // true: Ctrl+Q is its own shortcut
 * @example chordMatches("Shift", "", true) // true: sneaking and pressing X
 * @example chordMatches("Shift", "", false) // false: Shift+V is not V
 */
export const chordMatches = (held, chord, shiftOk) => held === chord || (shiftOk && chord === "" && held === "Shift");

/**
 * Query. A walking axis, -1..1, of any input: the analog axis when it has one (`Input.analog`), else the two keys. Stand-ins (the neutral input of a helm, test
 * doubles, the flipped view) have only `isDown`.
 * @param {{isDown: Function, analog?: Function}} input
 * @example walkAxis({isDown: a => a === "forward"}, "forward", "back") // 1
 * @example walkAxis({isDown: () => false, analog: () => 0.4}, "forward", "back") // 0.4
 */
export const walkAxis = (input, plus, minus) => input.analog ? input.analog(plus, minus) : (input.isDown(plus) ? 1 : 0) - (input.isDown(minus) ? 1 : 0);

/** Action ids, their default bindings and the names shown in the settings. */
export const ACTIONS = [
  {id: "forward", label: "Forward", key: "KeyW"}, {id: "back", label: "Back", key: "KeyS"}, {id: "left", label: "Left", key: "KeyA"}, {id: "right", label: "Right", key: "KeyD"},
  {id: "jump", label: "Jump / fly up", key: "Space"}, {id: "sneak", label: "Sneak / fly down", key: "ShiftLeft"}, {id: "sprint", label: "Sprint (also: reload a gun in hand; take all with a chest open)", key: "KeyR"},
  {id: "attack", label: "Mine / attack", key: "Mouse0"}, {id: "use", label: "Place / use", key: "Mouse2"}, {id: "pick", label: "Pick block", key: "Mouse1"},
  {id: "inventory", label: "Pack", key: "KeyE"}, {id: "drop", label: "Drop item (Ctrl: whole stack)", key: "KeyQ"}, {id: "lamp", label: "Hand light", key: "KeyL"}, {id: "fullscreen", label: "Fullscreen", key: "KeyF"},
  {id: "mode", label: "Creative or survival", key: "KeyG"}, {id: "debug", label: "Debug line, then performance panel (press again)", key: "F3"}, {id: "perfReport", label: "Copy the performance report", key: "F4"}, {id: "chat", label: "Chat", key: "KeyT"},
  {id: "camera", label: "Camera view", key: "F5"}, {id: "camera2", label: "Camera view (alternate)", key: "KeyV"},
  {id: "reload", label: "Reload gun (Sneak: next ammo)", key: "KeyX"}, {id: "vehicle", label: "Enter or leave a vehicle", key: "KeyC"}, {id: "nav", label: "Navigation computer (at a spaceship's helm)", key: "KeyM"},
  {id: "rocket", label: "Ship rocket launcher (at a spaceship's helm)", key: "KeyK"},
  {id: "look", label: "Look closer (read a sign, open the Field Guide on what you hold or look at, hail a shuttle at a helm)", key: "KeyU"},
  {id: "spectator", label: "Spectator mode (fly through blocks)", key: "KeyN"},
  {id: "photo", label: "Photo mode (no interface, blurred background, save a picture)", key: "F2"}, {id: "photoSnap", label: "Photo mode: save the picture", key: "Enter"},
  {id: "photoBlurLess", label: "Photo mode: less blur", key: "BracketLeft"}, {id: "photoBlurMore", label: "Photo mode: more blur", key: "BracketRight"},
  {id: "inspect", label: "Inspect the held weapon", key: "KeyH"}, {id: "weaponWheel", label: "Weapon wheel (hold, move the mouse, let go; tap to swap to the last weapon)", key: "KeyY"},
  {id: "buddy", label: "Buddy: bring out or call back", key: "KeyB"}, {id: "buddyNext", label: "Buddy: pick the next in the team", key: "KeyZ"},
  ...Array.from({length: 9}, (_, i) => ({id: `slot${i + 1}`, label: `Hotbar ${i + 1}`, key: `Digit${i + 1}`})),
];

/** Shortcuts (toggles and menus, not play controls) that holding Shift (the Sneak key) must not trigger: Shift+V is not V. Every other action also counts with Shift held (sneak and mine, sneak and reload). */
export const PLAIN_ACTIONS = new Set(["inventory", "drop", "lamp", "fullscreen", "mode", "debug", "perfReport", "chat", "camera", "camera2", "nav", "look", "spectator", "photo", "photoSnap", "photoBlurLess", "photoBlurMore", "buddy", "buddyNext"]);

/** Pure function. Default bindings by action id. @example defaultBindings().forward // "KeyW" */
export const defaultBindings = () => Object.fromEntries(ACTIONS.map(a => [a.id, a.key]));

/** Pure function. Readable name of a binding code. @example bindingLabel("KeyW") // "W" @example bindingLabel("BracketLeft") // "[" */
export function bindingLabel(code) {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code === "Mouse0") return "Left click";
  if (code === "Mouse1") return "Middle click";
  if (code === "Mouse2") return "Right click";
  if (code === "ShiftLeft") return "Shift";
  if (code === "ControlLeft") return "Ctrl";
  if (code === "BracketLeft") return "[";
  if (code === "BracketRight") return "]";
  return code;
}

export class Input {
  /**
   * @param {HTMLElement} surface - the element that captures the pointer
   * @param {object} opts
   * @param {() => boolean} opts.canCapture - whether a click may start the game (false while a dialog is open)
   * @param {(locked: boolean) => void} [opts.onLockChange]
   */
  constructor(surface, {canCapture, onLockChange = () => {}}) {
    this.surface = surface;
    this.canCapture = canCapture;
    this.onLockChange = onLockChange;
    this.bindings = defaultBindings();
    this.down = new Set();
    this.pressed = new Set();
    /** Binding code -> the chord (chordOf) it was pressed with, for the codes in `down`: an action reads only the press whose chord it asks for. */
    this.chords = new Map();
    this.look = {dx: 0, dy: 0};
    this.captureLook = false; this.captured = {dx: 0, dy: 0}; // the weapon wheel takes the mouse look while it is open (weapons/wheel.js)
    this.wheel = 0;
    this.locked = false;
    this.dragLook = false;
    /** Free cursor (follow mode: the player does not steer, so the pointer is not locked and every panel can be clicked). `freeWanted` is the request (kept while a menu is open); `free` is on while the game takes input without a lock: a drag on the view looks. */
    this.freeWanted = false; this.free = false;
    this.sensitivity = 0.0024;
    this.invertY = false;
    this.flipLook = false; // the player is in a room with flipped gravity: the view is turned over, so the mouse turns the other way (gravity/flip.js)
    this.lockFailed = null; this.promiseAware = false;
    this.enabled = true;
    this.scripted = false;
    /** Touch screen: `touchMode` is set while the touch screen is the device in use (touch/mode.js); there is no pointer lock then, so a capture just goes live (`touchLive`). */
    this.touchMode = false; this.touchLive = false;
    /** The analog stick of a touch screen or game pad: right and forward in -1..1 (touch/math.js). Walking reads it through `analog`; the digital actions are set from it by `setAction`. */
    this.stick = {x: 0, y: 0};
    this.heldActions = new Set(); // actions held by `setAction` (touch pads, game pad), so a repeated call does not count as a new press
    this.muted = new Set();  // action ids that read as not pressed (spectator mode: game.js applyMode)
    this.listeners = [];
    const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); this.listeners.push(() => target.removeEventListener(type, fn, opts)); };
    on(window, "keydown", e => this.keyDown(e));
    on(window, "keyup", e => this.keyUp(e));
    on(surface, "mousedown", e => this.mouseDown(e));
    on(window, "mouseup", e => this.mouseUp(e));
    on(window, "mousemove", e => this.mouseMove(e));
    on(surface, "wheel", e => { if (this.active()) { this.wheel += wheelNotches(e.deltaY, e.deltaMode); e.preventDefault(); } }, {passive: false});
    on(document, "pointerlockchange", () => this.lockChanged());
    on(document, "pointerlockerror", () => { if (!this.promiseAware) this.lockRefused(); }); // browsers whose request returns a promise report through it instead
    on(window, "blur", () => { this.down.clear(); this.chords.clear(); this.heldActions.clear(); this.stick.x = 0; this.stick.y = 0; });
  }

  /** Query. Whether game input is live: the pointer is locked, or drag-look is on and no dialog is open. */
  active() { return this.enabled && (this.locked || this.scripted || this.dragLook || this.free || this.touchLive); }

  /**
   * Command. Asks the browser to capture the pointer (needs a user click); every click or Resume calls it again, so the lock always comes back.
   * Asks for unadjusted movement first and falls back to a plain request. A refusal (Chrome refuses a request soon after Escape) shows "Click to
   * resume" and waits for the next click: a timed retry would be refused too, since Chrome wants a click. Only a browser without the API gets drag-look.
   */
  capture() {
    if (!this.canCapture() || this.locked || this.touchLive) return;
    if (this.freeWanted) { this.free = true; this.lockFailed = null; this.onLockChange(true); return; }
    if (this.touchMode) { this.touchLive = true; this.lockFailed = null; this.onLockChange(true); return; } // a touch screen has no pointer to lock
    if (!this.surface.requestPointerLock) { this.dragLook = true; this.lockFailed = "This browser cannot lock the pointer. Drag with the mouse to look around."; this.onLockChange(true); return; }
    this.request(true);
  }

  /** Command. One lock request; `raw` asks for unadjusted mouse movement (no pointer acceleration) first. */
  request(raw) {
    const result = this.surface.requestPointerLock(raw ? {unadjustedMovement: true} : undefined);
    this.promiseAware = !!result?.then;
    if (!this.promiseAware) return;
    result.then(() => {}, err => {
      if (raw && err.name === "NotSupportedError") this.request(false);
      else this.lockRefused();
    });
  }

  /** Command. A lock request was refused: the pause card says to click again. */
  lockRefused() {
    this.lockFailed = "Click to resume";
    this.onLockChange(false); // lets the UI show the message
  }

  /** Command. Gives the pointer back (dialogs, the menu). */
  release() {
    this.dragLook = false; this.free = false; this.dragging = false;
    this.down.clear(); this.chords.clear();
    this.stick.x = 0; this.stick.y = 0; this.heldActions.clear();
    if (this.touchLive) { this.touchLive = false; this.onLockChange(false); return; }
    if (document.pointerLockElement) document.exitPointerLock();
    else this.onLockChange(false);
  }

  lockChanged() {
    this.locked = document.pointerLockElement === this.surface;
    if (this.locked) this.lockFailed = null;
    else { this.down.clear(); this.chords.clear(); }
    this.onLockChange(this.locked || this.free);
  }

  /**
   * Command. Turns the free cursor on or off (see `free`). On: gives the pointer back if it is locked, and the game goes on without it. Off: takes the pointer again (a click
   * or the Leave button allows it; after Escape the browser refuses and the game waits with "Click to resume").
   * @param {boolean} on
   */
  setFreeCursor(on) {
    this.freeWanted = on; this.dragging = false; this.down.clear(); this.chords.clear();
    if (on) { this.free = true; if (document.pointerLockElement) document.exitPointerLock(); this.onLockChange(true); return; }
    this.free = false;
    if (this.locked) return;
    if (this.canCapture()) this.capture(); else this.onLockChange(false);
  }

  /** Command. A key went down. The game keeps the key's chord; with Ctrl, Alt or Meta held the browser keeps the key too (Ctrl+V pastes, Ctrl+W closes the tab). */
  keyDown(e) {
    if (!this.enabled || (!this.active())) return;
    if (e.repeat) return;
    const chord = chordOf(e);
    if (this.isBound(e.code) && !/Ctrl|Alt|Meta/.test(chord)) e.preventDefault();
    this.down.add(e.code); this.pressed.add(e.code); this.chords.set(e.code, chord);
  }
  keyUp(e) { this.down.delete(e.code); this.chords.delete(e.code); }

  mouseDown(e) {
    const code = `Mouse${e.button}`;
    if (!this.active()) {
      if (e.button === 0 && this.canCapture()) this.capture();
      return;
    }
    e.preventDefault();
    this.down.add(code); this.pressed.add(code);
    if ((this.dragLook || this.free) && !this.locked) this.dragging = true;
  }
  mouseUp(e) { this.down.delete(`Mouse${e.button}`); this.dragging = false; }
  mouseMove(e) {
    if (this.locked || ((this.dragLook || this.free) && this.dragging)) { this.look.dx += e.movementX; this.look.dy += e.movementY; }
  }

  isBound(code) { return Object.values(this.bindings).includes(code); }

  /** Query. Whether a code is in `set` and was pressed with the chord an action asks for (see chordMatches). Mouse buttons have no chord. */
  reads(set, action, chord) {
    const code = this.bindings[action];
    return !this.muted.has(action) && set.has(code) && chordMatches(this.chords.get(code) ?? "", chord, !PLAIN_ACTIONS.has(action));
  }
  /** Query. Whether an action's key or button is held. `chord` ("Ctrl", "Alt", ...): the key pressed with exactly those modifiers; by default the plain key (Ctrl+V does not hold V). */
  isDown(action, chord = "") { return this.reads(this.down, action, chord); }
  /** Query. Whether an action started this frame (same `chord` rule as `isDown`). */
  wasPressed(action, chord = "") { return this.reads(this.pressed, action, chord); }

  /** Command. Takes the accumulated mouse look in radians (yaw, pitch deltas) and clears it. */
  takeLook() {
    if (this.captureLook) { this.captured.dx += this.look.dx; this.captured.dy += this.look.dy; this.look.dx = 0; this.look.dy = 0; return {yaw: 0, pitch: 0}; }
    const k = this.sensitivity;
    const turn = this.flipLook ? -1 : 1;
    const out = {yaw: -this.look.dx * k * turn, pitch: -this.look.dy * k * (this.invertY ? -1 : 1) * turn};
    this.look.dx = 0; this.look.dy = 0;
    return out;
  }
  /** Command. Takes the mouse movement (counts) that `captureLook` held back from the view, and clears it. */
  takeCaptured() { const out = {...this.captured}; this.captured.dx = 0; this.captured.dy = 0; return out; }
  /** Command. Takes the whole wheel notches gathered so far (positive = next slot); the fraction stays for the next swipe event. */
  takeWheel() { const w = Math.trunc(this.wheel); this.wheel -= w; return w; }
  /** Command. Ends the frame: edge-triggered presses are forgotten. */
  endFrame() { this.pressed.clear(); }

  /** Command. Scripted: holds an action. @param {string} action */
  press(action) { const c = this.bindings[action]; this.down.add(c); this.pressed.add(c); this.chords.delete(c); }
  /** Command. Scripted: releases an action. */
  releaseAction(action) { this.down.delete(this.bindings[action]); }
  /**
   * Command. Holds or lets go of an action for a device that is not the keyboard (touch pads, game pad). Does nothing when the action is already in that state,
   * so calling it every frame is safe and a hold counts as one press. Release (`release`, blur) forgets every held action.
   * @param {string} action - an id of ACTIONS
   * @param {boolean} on
   */
  setAction(action, on) {
    if (this.heldActions.has(action) === on) return;
    if (on) { this.heldActions.add(action); this.press(action); } else { this.heldActions.delete(action); this.releaseAction(action); }
  }
  /** Command. One press and release of an action, for a tap: the press is seen by `wasPressed` and by `isDown` in the next frame, and ends after it. */
  tapAction(action, chord = "") {
    this.press(action);
    if (chord) this.chords.set(this.bindings[action], chord); // a chord is its own shortcut: "Ctrl" on drop drops the whole stack
    requestAnimationFrame(() => this.releaseAction(action));
  }
  /**
   * Query. One walking axis, -1..1: the keys when one of the two is down, else the analog stick, so a light push walks slowly and the keys walk at full speed.
   * @param {"forward"|"right"} plus - the action that counts +1
   * @param {"back"|"left"} minus - the action that counts -1
   * @example // stick.y = 0.4, no key down: analog("forward", "back") -> 0.4
   */
  analog(plus, minus) {
    return this.stick[plus === "forward" ? "y" : "x"] || (this.isDown(plus) ? 1 : 0) - (this.isDown(minus) ? 1 : 0); // a pushed stick wins; the keys are full speed
  }
  /** Command. Looks by pixels of finger or stick travel, times `gain` (radians per pixel in `takeLook` are `sensitivity`, so a gain of 1 is the mouse's feel). */
  lookPixels(dx, dy, gain = 1) { this.look.dx += dx * gain; this.look.dy += dy * gain; }
  /** Command. Scripted: turns the camera by radians. */
  lookBy(yaw, pitch) { this.look.dx -= yaw / this.sensitivity; this.look.dy -= pitch / this.sensitivity; }

  /** Command. Removes every listener. */
  dispose() { for (const off of this.listeners) off(); }
}
