/**
 * The spaceship's hints: one short line at the moment it matters, and each only the first time (kept in this browser's settings, `seenHints`),
 * so a player who knows the keys never sees them and a new one is told one thing at a time: walk in, lift off, steer, climb, leave the sky,
 * land. They are drawn as a small framed card in the game's own style (the theme tokens, one toolbar-height row per line), low on the screen
 * and left of the hotbar's middle, so they never sit on the hotbar, the crosshair or the instruments.
 *
 * A title card (the first landing on a world) is the same card with a heading.
 */
import {bindingLabel} from "../input.js";
import {saveSettings} from "../settings.js";
import {COLUMN_WIDTH} from "./hud.js";

/** The widest the card may be: the window less a margin each side; with the ship's instrument column up, also less that column and its gaps on both sides (the card stays centred and never reaches the column). */
const MAX_WIDTH = "calc(100% - 2 * var(--hud-gap, 16px))";
const MAX_WIDTH_BESIDE_COLUMN = `calc(100% - 2 * (${COLUMN_WIDTH} + 2 * var(--hud-gap, 16px)))`;

/** Seconds a hint stays: a base time plus this per character (a line is read, not studied). */
const HINT_BASE = 3, HINT_PER_CHAR = 0.07;
/** Seconds the card fades in and out. */
const FADE = 0.4;

/**
 * Pure function. The text of each hint, with the player's own key names.
 *
 * @param {string} id - hint id
 * @param {(action: string) => string} key - readable key name of an action ("jump" gives "Space")
 * @returns {string}
 * @example hintText("lift", a => ({jump: "Space"})[a]) // "Hold Space to lift off"
 * @example hintText("steer", a => ({forward: "W"})[a]) // "Move the mouse to steer. Hold W to fly where you look"
 */
export function hintText(id, key) {
  const TEXT = {
    board: () => "Walk in at the steps on the left side. Right click the glowing Pilot Console at the front to fly",
    lift: () => `Hold ${key("jump")} to lift off`,
    steer: () => `Move the mouse to steer. Hold ${key("forward")} to fly where you look`,
    climb: () => `Look up, hold ${key("forward")} and keep climbing. The sky gets dark and thin, and space is above it`,
    look: () => "Look down through the glass floor to watch the land fall away. Hold Alt to look round without steering",
    space: () => `Out of the air. The mouse turns the ship, ${key("forward")} thrusts, ${key("left")} and ${key("right")} roll, ${key("sprint")} boosts`,
    ghostspace: () => `Out of the air. The mouse turns, ${key("forward")} flies, hold ${key("sprint")} to warp. The wheel sets the speed`,
    worlds: () => `Press ${key("nav")} for the navigation computer, or point the nose at a world and thrust`,
    guns: () => `The ship has guns. Hold ${key("attack")} to fire where the nose points`,
    raiders: () => "Raiders are hunting you. Shoot them down for loot, and watch the shield on the panel",
    hail: () => `A shuttle is in sight. Press ${key("look")} to hail it and trade`,
    landing: () => `The ship brings itself down. ${key("jump")} takes the controls back, ${key("sneak")} sinks faster`,
    home: () => `To go home: lift off, fly to your world in the sky (the radar shows it), and sink down to it`,
  };
  const make = TEXT[id];
  if (!make) throw new Error(`space hints: unknown hint "${id}"`);
  return make();
}

/**
 * Pure function. The title card of a first landing on a world.
 * @param {string} id - body id
 * @param {string} name - body name
 * @returns {{title: string, text: string}}
 * @example landingCard("moon", "The Moon").title // "THE MOON"
 */
export function landingCard(id, name) {
  const NOTE = {
    moon: "Gravity is a third of home. Jumps go high. The first lantern burns in the great crater, and moon glass grows there",
    home: "Home again. The launch yard is the place with the tall mast",
    garden: "Six biomes on one world. Starfruit grows nowhere else",
    tide: "Islands and reefs. Pearl blocks lie in the shallows",
    ember: "Lava seas. Ember ore glows at the shores. Keep moving",
    frost: "Ice and snow. Rime crystal grows under the snow",
  };
  return {title: name.toUpperCase(), text: NOTE[id] ?? "Your first landing here"};
}

export class Hints {
  /** @param {object} game */
  constructor(game) {
    this.g = game; this.age = 0; this.life = 0; this.queue = [];
    const el = this.el = document.createElement("div");
    el.className = "space-hint";
    el.style.cssText = "position:absolute;left:50%;bottom:calc(var(--hud-gap, 16px) + 5 * var(--toolbar-height, 40px));transform:translateX(-50%);display:none;flex-direction:column;align-items:center;gap:var(--space-small, 6px);pointer-events:none;z-index:6;";
    el.style.maxWidth = MAX_WIDTH;
    this.title = document.createElement("div"); this.title.style.cssText = "padding:0 var(--space-large, 16px);height:var(--toolbar-height, 40px);display:none;align-items:center;background:var(--panel, #222);box-shadow:var(--frame-notch), var(--frame-bevel);font-family:var(--font-display, inherit);font-size:var(--font-size-display, 32px);color:var(--text, #eee);";
    this.line = document.createElement("div"); this.line.style.cssText = "padding:var(--space-medium, 12px) var(--space-large, 16px);min-height:var(--toolbar-height, 40px);box-sizing:border-box;display:flex;align-items:center;text-align:center;background:var(--panel, #222);box-shadow:var(--frame-notch), var(--frame-bevel);font-size:var(--font-size-normal, 22px);color:var(--text, #eee);";
    el.append(this.title, this.line);
    (game.canvas.parentElement ?? document.body).appendChild(el);
  }

  /** Query. The readable name of an action's key in the player's bindings. */
  key = action => bindingLabel(this.g.settings.bindings[action]);

  /** Query. Whether this hint was shown before (in this browser). */
  seen(id) { return (this.g.settings.seenHints ?? []).includes(id); }

  /**
   * Command. Shows a hint the first time it comes up, and remembers it. A hint that comes while another is showing waits its turn.
   * @param {string} id
   * @returns {boolean} whether it was new
   */
  once(id) {
    if (this.seen(id) || this.queue.some(q => q.id === id)) return false;
    const s = this.g.settings;
    s.seenHints = [...(s.seenHints ?? []), id];
    saveSettings(s);
    this.queue.push({id, text: hintText(id, this.key)});
    return true;
  }

  /**
   * Command. A title card (a first landing): shown like a hint, with a heading, once per id.
   * @param {string} id - remembered as `title:<id>`
   * @param {{title: string, text: string}} card
   * @returns {boolean} whether it was new
   */
  card(id, card) {
    const key = `title:${id}`;
    if (this.seen(key)) return false;
    const s = this.g.settings;
    s.seenHints = [...(s.seenHints ?? []), key];
    saveSettings(s);
    this.queue.push({id: key, ...card});
    return true;
  }

  /** Command. Advances the card: shows the next waiting hint when the last one is done, fades it in and out. */
  update(dt) {
    if (this.life > 0) {
      this.age += dt;
      const left = this.life - this.age, fade = Math.min(1, this.age / FADE, Math.max(0, left) / FADE);
      this.el.style.opacity = String(Math.max(0, fade));
      if (left > 0) return;
      this.el.style.display = "none"; this.life = 0;
    }
    const next = this.queue.shift();
    if (!next) return;
    this.title.style.display = next.title ? "flex" : "none"; this.title.textContent = next.title ?? "";
    this.line.textContent = next.text;
    this.el.style.display = "flex"; this.el.style.opacity = "0";
    this.age = 0; this.life = HINT_BASE + HINT_PER_CHAR * next.text.length + (next.title ? HINT_BASE : 0);
  }

  /** Command. Keeps the card clear of the ship's instrument column (on while that column is shown). @param {boolean} on */
  avoidColumn(on) { this.el.style.maxWidth = on ? MAX_WIDTH_BESIDE_COLUMN : MAX_WIDTH; }

  /** Command. Hides the card while something else (the navigation card) fills the screen's middle; its timer runs on. @param {boolean} on */
  setHidden(on) { this.el.style.visibility = on ? "hidden" : "visible"; }

  /** Command. Hides the card and forgets what waited (the world is going away). */
  clear() { this.queue = []; this.life = 0; this.el.style.display = "none"; }

  /** Command. Removes the card. */
  dispose() { this.el.remove(); }
}
