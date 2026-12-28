/**
 * The vampire's curse on the player (owner playtest, msg 267: "wants the vampire bite to turn the player into a vampire"). A bite of a Vampire or of the Vampire Lord may leave the
 * curse (a thrall's swipe never does: it is a servant, not one of them). The curse has two stages:
 *
 *   bitten    for TURN_SECONDS you are a little slower and cold; a Plague Cure (the same item that ends the plague) drunk in this time lifts it.
 *   vampire   you are one of them. At night you are quicker (NIGHT_SPEED) and the vampires of the castle leave you alone (vampire/creatures.js `hunts`). Under the open sun by day you
 *             burn: SUN_DAMAGE every SUN_EVERY seconds, as the creatures of the castle do (enemies/night.js burnsInDaylight), until you stand in shade or water or wear a hat. A Plague
 *             Cure ends it too, and so does dying. Only a survival player can be cursed (a creative player is not a target at all).
 *
 * State on the game: `game.vampirism` ({stage, left, burnT}); `player.vampire` (true in the second stage) is what the creature code reads (targeting.js). Nothing is saved: a saved
 * game starts well, like the plague.
 */
import {burnsInDaylight} from "../enemies/night.js";
import {isWaterId} from "../animals.js";

/** The stages of the curse. */
export const STAGE = {well: "well", bitten: "bitten", vampire: "vampire"};
/** Chance that one bite of each kind leaves the curse (the Lord's is surer), and the seconds the bitten stage lasts. */
export const TURN_CHANCE = {vampire: 0.3, vampire_lord: 0.6};
export const TURN_SECONDS = 90;
/** Speed change (a share, player.speedBoost style) of the bitten stage, and of a vampire at night (day below NIGHT_DAY). */
export const BITTEN_SLOW = -0.1, NIGHT_SPEED = 0.2, NIGHT_DAY = 0.3;
/** Burning in the sun: hit points of damage, seconds between two burns. */
export const SUN_DAMAGE = 1, SUN_EVERY = 1.5;
/** The item that lifts the curse (plague/infection.js CURE_ITEM: one cure for every sickness). */
export const CURE_KEY = "antidote";

/**
 * Pure function. Whether a bite leaves the curse.
 *
 * @param {string} tag - the biter (a creature kind)
 * @param {number} u - a random number in [0, 1)
 * @returns {boolean}
 * @example bitCurses("vampire", 0.1) // true
 * @example bitCurses("vampire", 0.5) // false
 * @example bitCurses("vampire_thrall", 0) // false (a thrall's swipe never curses)
 * @example bitCurses("vampire_lord", 0.5) // true
 */
export const bitCurses = (tag, u) => u < (TURN_CHANCE[tag] ?? 0);

/**
 * Pure function. The speed change the curse gives (player.speedBoost style, a share: 0.2 is 20 percent faster).
 *
 * @param {string} stage - a STAGE @param {number} day - daylight 0..1
 * @returns {number}
 * @example speedOf("well", 0) // 0
 * @example speedOf("bitten", 1) // -0.1
 * @example speedOf("vampire", 0) // 0.2
 * @example speedOf("vampire", 1) // 0
 */
export const speedOf = (stage, day) => stage === STAGE.bitten ? BITTEN_SLOW : stage === STAGE.vampire && day < NIGHT_DAY ? NIGHT_SPEED : 0;

/**
 * Pure function. One step of the curse's clock: the bitten stage counts down and becomes the vampire stage; the other stages stay.
 *
 * @param {{stage: string, left: number}} s @param {number} dt - seconds
 * @returns {{stage: string, left: number, turned: boolean}} turned: this step made the player a vampire
 * @example curseClock({stage: "bitten", left: 10}, 4) // {stage: "bitten", left: 6, turned: false}
 * @example curseClock({stage: "bitten", left: 1}, 4) // {stage: "vampire", left: 0, turned: true}
 * @example curseClock({stage: "well", left: 0}, 4) // {stage: "well", left: 0, turned: false}
 */
export function curseClock({stage, left}, dt) {
  if (stage !== STAGE.bitten) return {stage, left, turned: false};
  const rest = left - dt;
  return rest > 0 ? {stage, left: rest, turned: false} : {stage: STAGE.vampire, left: 0, turned: true};
}

/** The curse at run time (one per game). */
export class Vampirism {
  /** Command. @param {object} game - the game (player, say, world, timeOfDay via `skyDay`) */
  constructor(game) { this.g = game; this.stage = STAGE.well; this.left = 0; this.burnT = 0; }

  /** Command. A creature bit the player (game.hurtPlayer hands over the cause): maybe starts the curse. @param {string} tag */
  bitten(tag) {
    const p = this.g.player;
    if (this.stage !== STAGE.well || p.mode !== "survival" || !bitCurses(tag, Math.random())) return;
    this.stage = STAGE.bitten; this.left = TURN_SECONDS;
    this.g.say("It bit you. You feel cold. A Plague Cure would lift this.");
  }

  /** Command. Lifts the curse (a Plague Cure, or death). @returns {boolean} whether there was a curse */
  cure() {
    if (this.stage === STAGE.well) return false;
    this.stage = STAGE.well; this.left = 0; this.burnT = 0; this.g.player.vampire = false; this.g.player.curseSpeed = 1;
    return true;
  }

  /** Command. A Plague Cure used on oneself (interact.js, next to the plague's own). @param {{key: string}|null} held @returns {boolean} whether the click was used */
  cureSelf(held) {
    if (held?.key !== CURE_KEY || this.stage === STAGE.well) return false;
    this.g.mobs.hooks.consumeHeld(); this.cure(); this.g.say("The cold leaves you. You are yourself again.");
    return true;
  }

  /** Command. One frame: the clock, the speed, the burning in the sun. @param {number} dt - seconds @param {number} day - daylight 0..1 */
  update(dt, day) {
    const p = this.g.player;
    if (p.dead || p.mode !== "survival") { if (this.stage !== STAGE.well) this.cure(); return; } // death ends it; a creative player is not cursed
    const next = curseClock(this, dt);
    this.stage = next.stage; this.left = next.left;
    if (next.turned) { p.vampire = true; this.g.say("You are a vampire. The night is yours. Keep out of the sun."); }
    p.curseSpeed = 1 + speedOf(this.stage, day);
    if (this.stage !== STAGE.vampire) return;
    const b = p.body, w = this.g.world, fx = Math.floor(b.x), fz = Math.floor(b.z), headY = Math.floor(b.y + b.h - 0.2);
    const wet = isWaterId(w.getBlock(fx, Math.floor(b.y + 0.2), fz)) || isWaterId(w.getBlock(fx, headY, fz));
    const hat = !!this.g.inventory.armor?.head;
    if (!burnsInDaylight({day, sky: w.getLight(fx, headY, fz).sky, wet, hat})) { this.burnT = 0; return; }
    this.burnT -= dt;
    if (this.burnT <= 0) { this.burnT = SUN_EVERY; this.g.hurtPlayer(SUN_DAMAGE, b.x, b.z, 0, "sunlight"); }
  }
}
