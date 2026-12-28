/**
 * The slight haunting of two places: the family house at night, and the ghost mining town at any hour. Every so often a line shows and a
 * far wail plays at low volume. Nothing hurts the player: this is mood only.
 */
import {skyState} from "../render.js";
import {siteAt, toWorld} from "./sites.js";
import {HAUNT_LINES as HOUSE_LINES, HOUSE_U} from "./houseplan.js";
import {MINE_AT} from "./occupied.js";

/** The player must be this close (blocks) to the house centre, or to the mine, to be haunted. */
const HOUSE_RANGE = 40, MINE_RANGE = 70;
/** Seconds between two lines: the shortest and the longest wait. */
const WAIT_MIN = 22, WAIT_SPAN = 40;
/** Volume of the wail, quiet on purpose. */
const WAIL_VOLUME = 0.22;
const MINE_LINES = ["Far below, a pick strikes stone. Once.", "The lamp at the mine mouth leans toward you.", "A cart rolls a little way on its own, then stops.", "Someone below is counting. You lose the number."];

/**
 * Pure function. Which lines apply, or null: the house is haunted at night, the mine always.
 *
 * @param {string} kind - landmark kind
 * @param {boolean} night
 * @param {boolean} nearHouse @param {boolean} nearMine
 * @returns {string[]|null}
 *
 * @example hauntLines("house", true, true, false) === HOUSE_LINES // true
 * @example hauntLines("house", false, true, false) // null (the house is quiet by day)
 */
export const hauntLines = (kind, night, nearHouse, nearMine) => kind === "house" && night && nearHouse ? HOUSE_LINES : kind === "occupied" && nearMine ? MINE_LINES : null;

/** The haunting for one game. */
export class Haunt {
  /** @param {object} game */
  constructor(game) { this.g = game; this.wait = WAIT_MIN; }

  /** Command. Counts down while the player stands in a haunted place and says a line when it ends. */
  update(dt) {
    const g = this.g, w = g.world, p = g.player;
    if (!w || !p) return;
    const b = p.body, site = siteAt(w.terrain.seed, b.x, b.z);
    if (!site) return;
    const [hx, hz] = toWorld(site, HOUSE_U, 0), [mx, mz] = toWorld(site, MINE_AT[0], MINE_AT[1]);
    const lines = hauntLines(site.kind, skyState(g.timeOfDay).night > 0.5, Math.hypot(b.x - hx, b.z - hz) < HOUSE_RANGE, Math.hypot(b.x - mx, b.z - mz) < MINE_RANGE);
    if (!lines) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = WAIT_MIN + Math.random() * WAIT_SPAN;
    g.say(lines[Math.floor(Math.random() * lines.length)]);
    g.sound("foe_wail", b.x, b.y + 2, b.z, {volume: WAIL_VOLUME});
  }
}
