/**
 * The sign reader: finds the thing with words on it that the crosshair points at, tells the interface to show a small "read" prompt, and opens the
 * reading view when the player uses it (right click here; the Look closer key is dispatched in game/look.js, which calls `open`). Everything that has words answers `getSignText()` (text.js), so there is one path for a sign block, a shop sign, a
 * finger post, a street plate, a storekeeper and a named vehicle.
 *
 * How to read:
 *   a sign block or a text plane   right click (an unreadable-by-hand board in the world has no other use for the click), or Look closer (U)
 *   a person or a vehicle          Look closer (U): the Field Guide entry opens with a Read button, or the reading view when it has no entry (game/look.js)
 * Sneaking with an item in hand never reads: it places the item, as it always has.
 * Text planes are aimed at from any distance while they exist (a text plane exists within TEXT_RADIUS of the player, landmarks/props.js), so a far or tiny
 * sign is read by pointing at it: the reading view is the zoom.
 *
 * Wiring in game.js: `new SignReader(game)` once, `update(dt)` after the interaction code, `use(held, sneaking)` from `Interact.use`.
 * Events sent to the interface: "sign-hint" (the prompt, or null) and "read-sign" (open the reading view).
 */
import {blocks} from "../blocks.js";
import {getSignText, PROMPT_PICTURE} from "./text.js";
import {bindingLabel} from "../input.js";
import {rayRect} from "./aim.js";

/** Words on the prompt (one word from the child-readable word list of the interface bible). */
const PROMPT_WORD = "Read";
/** A text plane counts as hidden when a block stands this far (blocks) in front of it: the board hangs a hair in front of its wall, so the wall is not "in the way". */
const HIDDEN_MARGIN = 0.1;

export class SignReader {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    /** @type {{id: string, t: number, sign: object|null, click: boolean, kind: "block"|"plane"|"mob"|"asm", block?: object}|null} the readable thing under the crosshair */
    this.aimed = null;
    this.shownId = "";
  }

  /**
   * Query. The text plane the crosshair is on, nearest first, hidden when a block is in the way.
   * @returns {{t: number, sign: object, id: string, click: true, kind: "plane"}|null}
   */
  planeAimed() {
    const g = this.g, props = g.finds?.props, p = g.player;
    if (!props?.readables.size) return null;
    const eye = p.eye, dir = p.dir;
    let best = null;
    for (const live of props.readables) {
      const f = live.face();
      const t = rayRect(eye, dir, {centre: f.centre.toArray(), normal: f.normal.toArray(), right: f.right.toArray(), w: f.w, h: f.h});
      if (t !== null && (!best || t < best.t)) best = {t, live};
    }
    if (!best) return null;
    if (g.world.raycast(eye, dir, best.t - HIDDEN_MARGIN, false)) return null; // a wall or a hill is in front of it
    const sign = getSignText(best.live);
    return sign ? {t: best.t, sign, id: `plane:${best.live.face().centre.toArray().map(c => Math.round(c * 10))}`, click: true, kind: "plane"} : null;
  }

  /**
   * Query. The readable thing the crosshair is on: a sign block, a text plane, a person or a vehicle (the nearest of those the crosshair meets).
   * @returns {{id: string, t: number, sign: object|null, click: boolean, kind: string}|null}
   */
  find() {
    const g = this.g, it = g.interact, p = g.player;
    if (p.dead || p.mode === "spectator" || g.space.flown) return null;
    const found = [];
    const t = it.target;
    if (t && blocks[t.id]?.decor?.type === "sign") found.push({id: `block:${t.x},${t.y},${t.z}`, t: t.t, sign: g.signals.decor.getSignText(t.x, t.y, t.z), click: true, kind: "block", block: t});
    if (it.mobTarget) { const sign = getSignText(it.mobTarget.mob); if (sign) found.push({id: `mob:${it.mobTarget.mob.id}`, t: it.mobTarget.t, sign, click: false, kind: "mob"}); }
    if (it.asmTarget?.asm) { const sign = getSignText(it.asmTarget.asm); if (sign) found.push({id: `asm:${it.asmTarget.asm.id}`, t: it.asmTarget.t, sign, click: false, kind: "asm"}); }
    const plane = this.planeAimed();
    if (plane) found.push(plane);
    return found.sort((a, b) => a.t - b.t)[0] ?? null;
  }

  /** Command. One frame: aims, and tells the interface to show or hide the prompt when the aim changed. */
  update() {
    const g = this.g;
    this.aimed = this.find();
    const id = this.aimed?.id ?? "";
    if (id !== this.shownId) {
      this.shownId = id;
      g.emit("sign-hint", this.aimed ? {picture: PROMPT_PICTURE, word: PROMPT_WORD, key: this.aimed.click ? bindingLabel("Mouse2") : bindingLabel(g.input.bindings.look)} : null);
    }
  }

  /**
   * Command. Right click. Opens the reading view of the sign aimed at; an empty sign block opens the writing dialog instead (there is nothing to read).
   * Sneaking with an item in hand places the item (returns false).
   *
   * @param {object|null} held - item definition in hand
   * @param {boolean} sneaking
   * @returns {boolean} whether the click was used
   */
  use(held, sneaking) {
    const a = this.aimed;
    if (!a?.click || (sneaking && held)) return false;
    this.open(a);
    return true;
  }

  /** Command. Opens the reading view (or the writing dialog for an empty sign block). */
  open(a) {
    const g = this.g;
    if (!a.sign) { g.emit("edit-sign", {x: a.block.x, y: a.block.y, z: a.block.z, lines: []}); return; }
    g.emit("read-sign", a.sign);
  }

  /** Command. Leaving the world: the prompt goes. */
  clear() { this.aimed = null; if (this.shownId) { this.shownId = ""; this.g.emit("sign-hint", null); } }
}
