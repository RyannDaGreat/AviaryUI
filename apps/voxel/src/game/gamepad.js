/**
 * Game pad (Gamepad API): left stick walks, right stick looks, the buttons press the same actions as the keys. With a menu open the d-pad and left stick move
 * the focus, A clicks, B closes. Standard mapping (an Xbox-style layout; Safari, Chrome and Firefox report it for most pads). Polled once a frame: the API has no events for input.
 */
import {stickVector} from "./touch/math.js";
import {HOTBAR_SLOTS as HOTBAR} from "./inventory.js";

/** Stick dead zone of a game pad: pads drift, a radial 0.2 is the usual (research). */
export const PAD_DEADZONE = 0.2;
/** Look speed of the right stick at full push, in mouse counts per second at sensitivity 1 (a quick flick turns about a half turn a second). */
export const PAD_LOOK_COUNTS_PER_SECOND = 700;
/** A trigger counts as pressed past this value (0..1). */
export const TRIGGER_ON = 0.4;
/** Seconds a held direction waits before the focus moves again in a menu, and between moves after that. */
export const NAV_FIRST_DELAY = 0.4, NAV_REPEAT = 0.12;

/** Standard-mapping button index -> action held or tapped. Hold: the action is down while the button is. */
export const PAD_BUTTONS = [
  {index: 0, name: "A", action: "jump", how: "hold"}, {index: 1, name: "B", action: "sneak", how: "hold"}, {index: 2, name: "X", action: "vehicle", how: "tap"}, {index: 3, name: "Y", action: "inventory", how: "tap"},
  {index: 4, name: "LB", action: "slotPrev", how: "tap"}, {index: 5, name: "RB", action: "slotNext", how: "tap"}, {index: 6, name: "LT", action: "use", how: "hold"}, {index: 7, name: "RT", action: "attack", how: "hold"},
  {index: 8, name: "View", action: "places", how: "tap"}, {index: 9, name: "Menu", action: "pause", how: "tap"}, {index: 10, name: "L3", action: "sprint", how: "hold"}, {index: 11, name: "R3", action: "camera", how: "tap"},
  {index: 12, name: "Up", action: "reload", how: "tap"}, {index: 13, name: "Down", action: "drop", how: "tap"}, {index: 14, name: "Left", action: "weaponWheel", how: "tap"}, {index: 15, name: "Right", action: "lamp", how: "tap"},
];

/**
 * Pure function. What a pad's sticks say: walking stick and look stick, each with the radial dead zone cut out. y is forward for the walking stick and DOWN for the
 * look stick (the screen's y, like a mouse), so pushing up looks up.
 *
 * @param {number[]} axes - standard mapping: [left x, left y, right x, right y], y down
 * @returns {{move: {x: number, y: number}, look: {x: number, y: number}}}
 *
 * @example padSticks([0, -1, 0, 0]).move // {x: 0, y: 1}
 * @example padSticks([0, 0.1, 0, 0]).move // {x: 0, y: 0}
 * @example padSticks([0, 0, 1, 0]).look.x // 1
 */
export function padSticks(axes) {
  const left = stickVector(axes[0] ?? 0, axes[1] ?? 0, 1, PAD_DEADZONE), right = stickVector(axes[2] ?? 0, axes[3] ?? 0, 1, PAD_DEADZONE);
  return {move: {x: left.x, y: left.y}, look: {x: right.x, y: -right.y}};
}

/**
 * Pure function. Which buttons of a pad are pressed (triggers by value).
 * @param {{pressed: boolean, value: number}[]} buttons
 * @returns {boolean[]} indexed like the pad's buttons
 * @example padPressed([{pressed: false, value: 0.7}, {pressed: true, value: 1}]) // [false, true]  (button 0 is not a trigger: its value does not count)
 */
export const padPressed = buttons => buttons.map((b, i) => (i === 6 || i === 7 ? b.value > TRIGGER_ON : b.pressed));

/**
 * Pure function. Whether a pad shows any activity (a button, or a stick pushed out of the dead zone): the cue that the pad is the device in use.
 * @example padActive({buttons: [{pressed: true, value: 1}], axes: [0, 0, 0, 0]}) // true
 * @example padActive({buttons: [{pressed: false, value: 0}], axes: [0.05, 0, 0, 0]}) // false
 */
export const padActive = pad => pad.buttons.some(b => b.pressed) || pad.axes.some((a, i) => i < 4 && Math.abs(a) > PAD_DEADZONE);

/**
 * Pure function. The focusable thing a direction leads to from `from`: among the others, the nearest one that lies mostly in that direction.
 * @param {{x: number, y: number}} from - centre of the focused thing
 * @param {{x: number, y: number}[]} others - centres
 * @param {"up"|"down"|"left"|"right"} dir
 * @returns {number} index into `others`, or -1
 * @example spatialNext({x: 0, y: 0}, [{x: 100, y: 5}, {x: 0, y: 40}], "right") // 0
 * @example spatialNext({x: 0, y: 0}, [{x: 100, y: 5}, {x: 0, y: 40}], "down") // 1
 * @example spatialNext({x: 0, y: 0}, [{x: 100, y: 5}], "left") // -1
 */
export function spatialNext(from, others, dir) {
  const [ax, ay] = {up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0]}[dir];
  let best = -1, bestCost = Infinity;
  others.forEach((o, i) => {
    const along = (o.x - from.x) * ax + (o.y - from.y) * ay, across = Math.abs((o.x - from.x) * ay) + Math.abs((o.y - from.y) * ax);
    if (along <= 0 || across > along * 2) return; // behind, or more sideways than ahead
    const cost = along + across * 2; // straight ahead beats a diagonal
    if (cost < bestCost) { best = i; bestCost = cost; }
  });
  return best;
}

/** The focusable things of a menu: buttons, links and fields that are shown and not disabled. */
const FOCUSABLE = "button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";

export class GamepadInput {
  /** @param {object} game - the Game (input, settings, say) @param {(device: string) => void} onUse - called when the pad becomes the device in use */
  constructor(game, onUse) {
    this.g = game; this.onUse = onUse;
    this.was = []; this.navHeld = {dir: null, wait: 0};
    this.connected = null;
    this.stop = [];
    const add = (type, fn) => { addEventListener(type, fn); this.stop.push(() => removeEventListener(type, fn)); };
    add("gamepadconnected", e => { this.connected = e.gamepad.id; game.say?.(`Game pad connected: ${e.gamepad.id}`); });
    add("gamepaddisconnected", () => { this.connected = null; this.g.input.stick.x = 0; this.g.input.stick.y = 0; });
  }

  /** Query. The first connected pad, or null. */
  pad() { return [...(navigator.getGamepads?.() ?? [])].find(p => p?.connected) ?? null; }

  /**
   * Command. Reads the pad once and applies it: in the game (walk, look, buttons) or in a menu (focus, click, close). Call every frame.
   * @param {number} dt - seconds since the last frame
   * @param {{menuOpen: boolean, pause: () => void, places: () => void}} app - `menuOpen`: a dialog or the pause card has the screen; `pause`, `places` open the app's own panels
   */
  update(dt, app) {
    const pad = this.pad();
    if (!pad) return;
    if (padActive(pad)) this.onUse("gamepad");
    const input = this.g.input, down = padPressed(pad.buttons);
    const edge = i => down[i] && !this.was[i];
    if (app.menuOpen || !input.active()) this.navigate(pad, down, edge, dt, app);
    else this.play(pad, down, edge, dt, app);
    this.was = down;
  }

  /** Command. Gameplay: the sticks, then each button by its entry in PAD_BUTTONS. */
  play(pad, down, edge, dt, app) {
    const input = this.g.input, {move, look} = padSticks(pad.axes);
    input.stick.x = move.x; input.stick.y = move.y;
    input.setAction("forward", move.y > 0.5); input.setAction("back", move.y < -0.5); input.setAction("right", move.x > 0.5); input.setAction("left", move.x < -0.5);
    input.lookPixels(look.x * PAD_LOOK_COUNTS_PER_SECOND * dt, look.y * PAD_LOOK_COUNTS_PER_SECOND * dt);
    for (const b of PAD_BUTTONS) {
      if (b.how === "hold") input.setAction(b.action, down[b.index]);
      else if (edge(b.index)) this.tap(b.action, app);
    }
  }

  /** Command. One press of a tap button: the hotbar steps, the app's panels, or an action. */
  tap(action, app) {
    const g = this.g;
    if (action === "slotPrev" || action === "slotNext") { g.inventory.selected = (g.inventory.selected + (action === "slotNext" ? 1 : -1) + HOTBAR) % HOTBAR; g.sound("equip", undefined, undefined, undefined, {volume: 0.3}); }
    else if (action === "pause") app.pause();
    else if (action === "places") app.places();
    else g.input.tapAction(action);
  }

  /** Command. A menu: the d-pad and the left stick move the focus (repeating while held), A clicks, B closes, Menu resumes the game. */
  navigate(pad, down, edge, dt, app) {
    const root = [...document.querySelectorAll("dialog[open]")].pop() ?? document;
    const dir = down[12] ? "up" : down[13] ? "down" : down[14] ? "left" : down[15] ? "right" : stickDir(pad.axes);
    if (dir !== this.navHeld.dir) { this.navHeld = {dir, wait: 0}; if (dir) this.focusStep(root, dir); }
    else if (dir) { this.navHeld.wait += dt; const limit = this.navHeld.first ? NAV_REPEAT : NAV_FIRST_DELAY; if (this.navHeld.wait >= limit) { this.navHeld.wait = 0; this.navHeld.first = true; this.focusStep(root, dir); } }
    if (!dir) this.navHeld.first = false;
    if (edge(0)) (document.activeElement && root.contains?.(document.activeElement) || root === document ? document.activeElement : null)?.click?.();
    if (edge(1)) this.pressEscape(); // the Escape stack closes the top layer
    if (edge(9) && !document.querySelector("dialog[open]")) this.g.resume();
  }

  /** Command. A whole Escape press (down, then up) on the focused element. The up matters: the Escape stack counts the press as going on until it, and nothing takes the game back meanwhile (aviary/javascript/escape.js). */
  pressEscape() {
    const target = document.activeElement ?? document.body, init = {key: "Escape", code: "Escape", bubbles: true};
    target.dispatchEvent(new KeyboardEvent("keydown", init));
    target.dispatchEvent(new KeyboardEvent("keyup", init));
  }

  /** Command. Moves the focus one step in a direction among the visible focusable things of `root`; the first press focuses the first one. */
  focusStep(root, dir) {
    const items = [...root.querySelectorAll(FOCUSABLE)].filter(e => e.offsetParent !== null || e === document.activeElement);
    if (!items.length) return;
    const centre = e => { const r = e.getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2}; };
    const here = items.indexOf(document.activeElement);
    if (here < 0) { items[0].focus(); return; }
    const others = items.filter((_, i) => i !== here), at = spatialNext(centre(items[here]), others.map(centre), dir);
    if (at >= 0) { others[at].focus(); others[at].scrollIntoView({block: "nearest"}); }
  }

  /** Command. Stops listening. */
  dispose() { for (const off of this.stop) off(); }
}




/** Pure function. A direction from the left stick for menus: its stronger axis past a half push. @example stickDir([0, -0.9, 0, 0]) // "up" */
function stickDir(axes) {
  const x = axes[0] ?? 0, y = axes[1] ?? 0;
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.5) return null;
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : "left") : (y > 0 ? "down" : "up");
}
