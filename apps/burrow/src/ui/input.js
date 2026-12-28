/**
 * Input: keyboard and mouse to `player.input`, hotbar and UI actions. Key bindings come from settings (rebindable).
 * Movement keys are held state; one-shot keys (inventory, map, quick heal) fire on key down.
 */
import {actionForCode} from "./settings.svelte.js";

const HOTBAR_KEYS = {Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5, Digit7: 6, Digit8: 7, Digit9: 8, Digit0: 9};
const MOUSE_LEFT = 0, MOUSE_RIGHT = 2;
const HELD_ACTIONS = ["left", "right", "up", "down", "jump", "grapple"];
const UI_ACTIONS = ["inventory", "crafting", "map", "creative", "pause", "debug", "screenshot"];
const TEXT_ENTRY = "input, textarea, select, [contenteditable]";

export class Input {
  /** @param {{canvas: HTMLCanvasElement, getSettings: () => object, isBlocked: () => boolean, onAction: (n: string) => void, onHotbar: (i: number) => void, onZoom: (d: number) => void, onQuick: (k: string) => void}} o */
  constructor(o) {
    Object.assign(this, o);
    this.held = new Set();  // actions currently held by keyboard
    this.mouse = {x: 0, y: 0, left: false, right: false};
    this.leftTap = false;  // a left press seen since the last game step: a click shorter than one step (trackpad tap, slow frame) must still use the item once
    this.mouseInside = false;
    this.snap = null;  // the renderer's last camera snapshot {camX, camY, scale}
    this.game = null;
    this.handlers = null;
    this.blockedTilePress = false;
  }

  /** Command. Bind to a game, its camera and a zoom getter. */
  attach(game, camera, getZoom) { this.game = game; this.camera = camera; this.getZoom = getZoom; this.held.clear(); }

  /** Command. Add window and canvas listeners. */
  listen() {
    const c = this.canvas;
    this.handlers = [
      [window, "keydown", e => this.keyDown(e)], [window, "keyup", e => this.keyUp(e)], [window, "blur", () => this.releaseAll()],
      [c, "pointermove", e => this.pointerMove(e)], [c, "pointerdown", e => this.pointerDown(e)], [window, "pointerup", e => this.pointerUp(e)],
      [c, "pointerenter", () => { this.mouseInside = true; }], [c, "pointerleave", () => { this.mouseInside = false; }],
      [c, "wheel", e => this.wheel(e), {passive: false}], [c, "contextmenu", e => e.preventDefault()],
    ];
    for (const [t, type, fn, opt] of this.handlers) t.addEventListener(type, fn, opt);
  }

  /** Command. Remove the listeners. */
  unlisten() {
    for (const [t, type, fn, opt] of this.handlers ?? []) t.removeEventListener(type, fn, opt);
    this.handlers = null;
    this.releaseAll();
  }

  /** Command. Forget every held key and button (focus lost, panel opened). */
  releaseAll() { this.held.clear(); this.mouse.left = false; this.mouse.right = false; this.leftTap = false; }

  /** Command. Key down: UI actions always (unless a text field or a dialog has the keyboard), game keys only while the game has it. */
  keyDown(e) {
    if (e.ctrlKey || e.metaKey || e.target.closest?.(TEXT_ENTRY)) return;  // browser shortcuts, the command palette and text fields keep their keys
    const action = actionForCode(this.getSettings().keys, e.code);
    if (UI_ACTIONS.includes(action)) {
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      if (!e.repeat) this.onAction(action);
      return;
    }
    if (this.isBlocked() || (e.repeat && !HELD_ACTIONS.includes(action))) return;
    if (e.code in HOTBAR_KEYS) { this.onHotbar(HOTBAR_KEYS[e.code]); e.preventDefault(); return; }
    if (action === "quickHeal") this.onQuick("heal");
    else if (action === "quickMana") this.onQuick("mana");
    else if (action === "zoomIn") this.onZoom(1);
    else if (action === "zoomOut") this.onZoom(-1);
    else if (HELD_ACTIONS.includes(action)) { this.held.add(action); e.preventDefault(); }
  }

  keyUp(e) {
    const action = actionForCode(this.getSettings().keys, e.code);
    if (action) this.held.delete(action);
  }

  pointerMove(e) { this.mouse.x = e.offsetX; this.mouse.y = e.offsetY; this.mouseInside = true; }

  pointerDown(e) {
    this.pointerMove(e);
    if (this.isBlocked() || !this.game) return;
    this.canvas.setPointerCapture?.(e.pointerId);
    if (e.button === MOUSE_LEFT) { this.mouse.left = true; this.leftTap = true; }
    if (e.button === MOUSE_RIGHT) { this.mouse.right = true; this.updateAim(this.game.player); this.game.interact(); }
  }

  pointerUp(e) {
    if (e.button === MOUSE_LEFT) this.mouse.left = false;
    if (e.button === MOUSE_RIGHT) this.mouse.right = false;
  }

  wheel(e) {
    e.preventDefault();
    if (e.ctrlKey) { this.onZoom(-Math.sign(e.deltaY)); return; }
    if (this.isBlocked() || !this.game) return;
    this.onHotbar(this.game.player.selected + Math.sign(e.deltaY));
  }

  /** Command. Convert the mouse to a world position (px) and store it as the player's aim. */
  updateAim(p) {
    if (!this.snap) return;
    const zoom = this.getZoom();
    p.input.aimX = this.snap.camX + this.mouse.x / zoom;
    p.input.aimY = this.snap.camY + this.mouse.y / zoom;
  }

  /** Command. Copy the held keys and buttons into the player's input for the next fixed step. */
  apply(p) {
    const h = this.held, i = p.input, blocked = this.isBlocked();
    i.left = !blocked && h.has("left"); i.right = !blocked && h.has("right"); i.up = !blocked && h.has("up"); i.down = !blocked && h.has("down");
    i.jump = !blocked && (h.has("jump") || h.has("up")); i.grapple = !blocked && h.has("grapple");
    i.use1 = !blocked && (this.mouse.left || this.leftTap); i.use2 = !blocked && this.mouse.right;
    this.leftTap = false;
    this.updateAim(p);
  }
}
