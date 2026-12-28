// Runs the current cart in the browser: a fixed 60 Hz loop on requestAnimationFrame, keyboard, gamepad and mouse input,
// the sound chip, the console log, and the screen canvases that show the frame.
import {Machine, CartError} from "./machine/machine.js";
import {Gfx} from "./machine/gfx.js";
import {SCREEN_W, SCREEN_H, FPS, BUTTONS} from "./machine/spec.js";
import {cloneCart} from "./machine/cart.js";
import {getCart} from "./state.svelte.js";

const STEP_MS = 1000 / FPS;
const MAX_CATCH_UP = 4;  // frames run at most per animation frame after a stall, so a slow tab slows the game instead of freezing
const LOG_KEEP = 400;  // console lines kept: the log is a live view, not an archive, and thousands of DOM rows slow the page
const GAMEPAD_DEADZONE = 0.4;  // stick travel before it counts as a direction press
const FPS_SAMPLE_MS = 500;  // how often the measured frame rate updates
const PREVIEW_FRAMES = 60;  // a stopped cart shows its frame after one silent second: past most title fade-ins
const PREVIEW_PAD = 6;  // pixels left and right of the text of the preview's Run hint
const PREVIEW_PAD_Y = 4;  // pixels above and below the hint text
const PREVIEW_TEXT_H = 5;  // pixel height of one text row of the font
const PREVIEW_ROW = 8;  // pixels from one hint row to the next: the text plus a gap

/** Keyboard keys for each player's buttons (BUTTONS order: left, right, up, down, A, B, X, Y). */
export const KEYMAP = [
  [["arrowleft"], ["arrowright"], ["arrowup"], ["arrowdown"], ["z", "c", "n"], ["x", "v", "m"], ["a"], ["s"]],
  [["j"], ["l"], ["i"], ["k"], ["q"], ["w"], ["e"], ["r"]],
];
// Standard-mapping gamepad buttons for each machine button: d-pad left/right/up/down, then A B X Y (bottom, right, left, top).
const PAD_BUTTONS = [[14], [15], [12], [13], [0], [1], [2], [3]];
const PAD_START = 9;

/** Pure function. Lower-case key name for a KeyboardEvent ("space" for " "). @example keyName({key: " "}) // "space" */
export const keyName = event => (event.key === " " ? "space" : event.key.toLowerCase());

/** Pure function. Is this element a place where the user types (so keys go to it, not the game)? @example isTyping(null) // false */
export const isTyping = element => Boolean(element && (element.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName)));

/** Query (reads document.body). Is this element one that leaves keys to the game (the page itself, a screen canvas or the play-mode area), not a button or field with its own use for Enter? @example ownsKeys(null) // true */
export const ownsKeys = element => !element || element === document.body || element.tagName === "CANVAS" || element.getAttribute("role") === "application";

class Runner {
  machine = null;
  state = $state("stopped");  // "stopped" | "running" | "paused" | "error"
  log = $state([]);  // [{id, kind: "trace"|"error"|"info", text, line}]
  fps = $state(0);
  muted = $state(false);
  canvases = new Set();
  keys = new Set();
  touch = new Set();  // player 1 buttons held on the on-screen pad (PlayMode, touch screens)
  audio = null;
  frameRgba = new Uint8ClampedArray(SCREEN_W * SCREEN_H * 4);
  lastShot = null;  // the last frame of the latest run: the PNG cart's label
  logId = 0;

  constructor() {
    if (typeof window === "undefined") return;
    addEventListener("keydown", event => this.onKey(event, true));
    addEventListener("keyup", event => this.onKey(event, false));
    addEventListener("blur", () => this.keys.clear());
  }

  /** Command. Adds a console line. */
  print(kind, text, line = null) {
    this.log.push({id: ++this.logId, kind, text, line});
    if (this.log.length > LOG_KEEP) this.log.splice(0, this.log.length - LOG_KEEP);
  }

  /** Command. Clears the console. */
  clearLog() { this.log.length = 0; }

  /** Command. Registers a canvas (160x120) that shows every frame; returns the unregister function. */
  attach(canvas) {
    this.canvases.add(canvas);
    this.paint();
    return () => this.canvases.delete(canvas);
  }

  /** Command. Sets the sound chip object (audio/audio.js Audio); the runner forwards cart data and the Lua sound calls to it. */
  setAudio(audio) { this.audio = audio; }

  /** Command. Starts the current cart from the beginning (stops a running one). Errors go to the console. */
  run() {
    this.stop();
    const cart = cloneCart(getCart());
    this.audio?.load({sfx: cart.sfx, instruments: cart.instruments, patterns: cart.patterns, songs: cart.songs});
    this.print("info", `run "${cart.meta.title}"`);
    try {
      this.machine = new Machine(cart, {audio: this.audio, storage: browserStorage, onTrace: text => this.print("trace", text)});
    } catch (error) { this.fail(error); return; }
    this.state = "running";
    this.canvases.values().next().value?.focus();  // the keys go to the game, not to the Run button (Enter would press it again) or the editor
    this.loop();
  }

  /**
   * Command. Shows a still of a cart that is not running: its frame after a short silent run, dimmed, with a Run hint;
   * a cart that stops during that run shows the hint on a plain screen. (Not a PNG label: labels come from real runs.)
   */
  preview(cart) {
    this.stop();
    let machine = null;
    try {
      machine = new Machine(cloneCart(cart), {storage: null});
      for (let i = 0; i < PREVIEW_FRAMES; i++) machine.frame();
    } catch (error) {
      if (!(error instanceof CartError)) throw error;
      machine = null;  // the error shows when the user presses Run
    }
    const gfx = machine?.gfx ?? new Gfx({gfx: cart.gfx, map: cart.map, flags: cart.flags});
    gfx.reset();
    if (!machine) gfx.cls(1);
    gfx.dither(0x5a5a, -1); gfx.rectf(0, 0, SCREEN_W, SCREEN_H, 0); gfx.dither();
    const title = cart.meta.title || "untitled", hint = "\u0081 click RUN or ctrl+r";
    const rows = [[title, 7], [hint, 10], ...(cart.meta.controls ? [[cart.meta.controls, 6]] : [])];  // [text, colour]
    const boxW = Math.max(...rows.map(([text]) => gfx.textWidth(text))) + 2 * PREVIEW_PAD;
    const boxH = 2 * PREVIEW_PAD_Y + (rows.length - 1) * PREVIEW_ROW + PREVIEW_TEXT_H;
    const top = (SCREEN_H - boxH) / 2;
    gfx.rectf((SCREEN_W - boxW) / 2, top, boxW, boxH, 0);
    gfx.rect((SCREEN_W - boxW) / 2, top, boxW, boxH, 12);
    rows.forEach(([text, colour], row) => gfx.text(text, (SCREEN_W - gfx.textWidth(text)) / 2, top + PREVIEW_PAD_Y + row * PREVIEW_ROW, colour));
    gfx.toRGBA(this.frameRgba);
    machine?.close();
    this.paint();
  }

  /** Command. Pauses or resumes. */
  togglePause() {
    if (this.state === "running") { this.state = "paused"; this.audio?.stopAll(); this.watchStart(); }
    else if (this.state === "paused") { this.state = "running"; this.loop(); }
  }

  /** Command. While paused the frame loop is off, so this small loop watches the first gamepad's Start button to resume. */
  watchStart() {
    const watch = () => {
      if (this.state !== "paused") return;
      const pad = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
      const held = Boolean(pad?.buttons[PAD_START]?.pressed);
      const pressed = held && !this.startHeld;
      this.startHeld = held;
      if (pressed) this.togglePause();
      else this.raf = requestAnimationFrame(watch);
    };
    this.raf = requestAnimationFrame(watch);
  }

  /** Command. Stops the cart and its sound; the last frame stays on screen. */
  stop() {
    cancelAnimationFrame(this.raf);
    if (this.machine) { this.machine.close(); this.machine = null; }
    this.audio?.stopAll();
    this.state = "stopped";
  }

  /** Command. Reports a cart error (with its line) and stops. Non-cart errors are bugs in the machine: rethrown loudly. */
  fail(error) {
    cancelAnimationFrame(this.raf);
    this.audio?.stopAll();
    if (!(error instanceof CartError)) { this.print("error", `machine error: ${error.message}`); this.state = "error"; throw error; }
    this.print("error", error.message + (error.traceback ? "\n" + error.traceback.trim() : ""), error.line);
    this.machine = null;
    this.state = "error";
  }

  /** Command. The animation loop: runs whole 60 Hz frames for the time that passed, then paints. */
  loop() {
    let last = performance.now(), carry = 0, counted = 0, since = last;
    const tick = now => {
      if (this.state !== "running") return;
      carry = Math.min(carry + now - last, STEP_MS * MAX_CATCH_UP);
      last = now;
      this.pollInput();
      try {
        while (carry >= STEP_MS) { this.machine.frame(); carry -= STEP_MS; counted++; }
      } catch (error) { this.fail(error); this.paint(); return; }
      if (now - since >= FPS_SAMPLE_MS) { this.fps = Math.round((counted * 1000) / (now - since)); counted = 0; since = now; }
      this.paint();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** Command. Copies the machine's frame to every attached canvas. */
  paint() {
    if (this.machine) { this.machine.gfx.toRGBA(this.frameRgba); this.lastShot = this.frameRgba.slice(); }
    const image = new ImageData(this.frameRgba, SCREEN_W, SCREEN_H);
    for (const canvas of this.canvases) canvas.getContext("2d").putImageData(image, 0, 0);
  }

  /** Command. Tracks keys for the game (not while the user types in an editor field). */
  onKey(event, down) {
    const name = keyName(event);
    if (!down) { this.keys.delete(name); return; }
    const modified = event.ctrlKey || event.metaKey || event.altKey;
    if (name === "enter" && !event.repeat && !modified && (this.state === "running" || this.state === "paused") && ownsKeys(document.activeElement)) { event.preventDefault(); this.togglePause(); return; }
    if (this.state !== "running" || isTyping(document.activeElement) || modified) return;
    this.keys.add(name);
    if (KEYMAP.flat(2).includes(name) || name === "space") event.preventDefault();  // arrows and space must not scroll the page
  }

  /** Command. Feeds keyboard and gamepad state to the machine before its frames. */
  pollInput() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    KEYMAP.forEach((keys, player) => {
      const pad = pads[player];
      const down = BUTTONS.map((_, b) => keys[b].some(key => this.keys.has(key)) || (player === 0 && this.touch.has(b)) || Boolean(pad && PAD_BUTTONS[b].some(index => pad.buttons[index]?.pressed)));
      if (pad) {
        const [x, y] = pad.axes;
        down[0] ||= x < -GAMEPAD_DEADZONE; down[1] ||= x > GAMEPAD_DEADZONE; down[2] ||= y < -GAMEPAD_DEADZONE; down[3] ||= y > GAMEPAD_DEADZONE;
        if (pad.buttons[PAD_START]?.pressed && !this.startHeld) this.togglePauseSoon = true;
        this.startHeld = Boolean(pad.buttons[PAD_START]?.pressed);
      }
      this.machine.setButtons(player, down);
    });
    this.machine.setKeys([...this.keys]);
    if (this.togglePauseSoon) { this.togglePauseSoon = false; this.togglePause(); }
  }

  /** Command. Mouse position in screen pixels and buttons, from a pointer event over a screen canvas. */
  pointer(event, canvas) {
    if (!this.machine) return;
    const box = canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - box.left) / box.width) * SCREEN_W), y = Math.floor(((event.clientY - box.top) / box.height) * SCREEN_H);
    this.machine.setMouse({x, y, left: (event.buttons & 1) === 1, right: (event.buttons & 2) === 2});
  }

  /** Command. Adds wheel steps for the cart's mouse(). */
  wheel(event) { if (this.machine) this.machine.mouseState.wheel += Math.sign(event.deltaY); }
}

/** Persistent cart storage (store/recall) in localStorage; per-viewer data, so browser storage is the right place. */
const browserStorage = {
  get: key => localStorage.getItem(key),
  set: (key, value) => localStorage.setItem(key, value),
};

export const runner = new Runner();
