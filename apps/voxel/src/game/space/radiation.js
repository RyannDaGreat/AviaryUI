/**
 * The Moon's radiation at run time (rules in radrules.js). One per game, owned by Space (`space.radiation`). On a cube world without air, on foot or
 * in the open, it
 * - keeps the flare schedule (a pure function of the Moon's clock, so every player sees the same flares) and tells the player: a toast and an
 *   alarm tone at the warning, a crackle when the flare arrives, an all clear when it ends;
 * - looks over the player's head a few times a second (cover, sky light, whether the player is aboard a ship) and works out the dose;
 * - drains health slowly while the dose is above the harm line (player.js `drain`: no flash, no knock, no healing meanwhile);
 * - gives the HUD its snapshot (ui/Hud.svelte: the meter and the static noise over the screen).
 *
 * Cost: nothing while off (other worlds, the station, a ship in space). While on, one cover scan (at most PROBE_RANGE block lookups) and one light
 * lookup every PROBE_PERIOD seconds, and a little arithmetic each frame. The noise canvas exists only while there is noise to show.
 *
 * Nothing here is saved: the schedule comes from the clock and the dose from the blocks over the player's head.
 */
import {blocks} from "../blocks.js";
import {airless} from "./air.js";
import {CommandError} from "../commands.js";
import {flareState, nextWarning, exposure, coverAbove, coverOf, dose, drainRate, noiseOpacity, meterText, phaseToast, FLARE_WARNING} from "./radrules.js";

/** Seconds between looks at what is over the player's head: the roof changes only when the player moves or digs, and four looks a second is quick enough to feel instant. */
const PROBE_PERIOD = 0.25;
/** Seconds of warning the `/flare` command (and a demo that starts with a flare coming) leaves by default: enough to look up and see the toast. */
const COMMAND_LEAD = 5;

export class Radiation {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.skew = 0;
    this.reset();
  }

  /** Command. Forgets everything about the last world. */
  reset() {
    this.phase = null; this.flare = {phase: "calm", intensity: 0, left: 0, toWarning: 0};
    this.level = 0; this.exposure = 1; this.cover = 0; this.sky = 15; this.aboard = false; this.probeClock = PROBE_PERIOD;
  }

  /**
   * Command. A world has started. The schedule is the clock's, so there is nothing to restore; a spec with `flare: seconds` (a demo) moves this
   * player's flare clock so a warning begins that many seconds in.
   * @param {{flare?: number}} spec
   */
  start(spec) {
    this.reset(); this.skew = 0;
    if (spec.flare !== undefined) this.skewTo(spec.flare);
  }

  /** Command. Moves this player's flare clock so the next warning begins in `lead` seconds (the Moon's own clock is not touched: its day and orbit stay). */
  skewTo(lead) { const t = this.g.space.clock; this.skew = nextWarning(t) - lead - t; }

  /** Query. Whether radiation applies here: a cube world without air (the Moon), the player not out in space. The Orbital Station is not a cube world: its hull is its own shield. */
  get on() {
    const g = this.g, t = g.world?.terrain;
    return !!t?.cube && airless(t) && !g.space.inSpace && !g.backdrop;
  }

  /** Query. The Moon's clock for the flare schedule: the belt clock plus this player's skew. */
  get clock() { return this.g.space.clock + this.skew; }

  /** Command. One game step. */
  update(dt) {
    if (!this.on) { if (this.phase !== null) this.reset(); return; }
    const g = this.g, p = g.player, b = p.body;
    const flare = this.flare = flareState(this.clock);
    this.announce(flare.phase);
    this.probeClock += dt;
    if (this.probeClock >= PROBE_PERIOD) { this.probeClock = 0; this.probe(Math.floor(b.x), Math.floor(b.y + p.eyeHeight), Math.floor(b.z)); }
    this.exposure = exposure({cover: this.cover, skyLight: this.sky, aboard: this.aboard, visor: p.gear.shield});
    this.level = dose(flare.intensity, this.exposure);
    const rate = drainRate(this.level);
    if (rate > 0) { g.hitBy = "radiation"; p.drain(rate * dt, (type, data) => g.playerEvent(type, data)); g.hitBy = null; } // a death names its cause (mobs.js causeName)
  }

  /** Command. Looks over the player's head: cover in the column up, the sky light in the head's cell, and whether the player stands on a ship. */
  probe(x, headY, z) {
    const w = this.g.world;
    this.cover = coverAbove(y => coverOf(blocks[w.getBlock(x, y, z)]), headY); // an unloaded cell reads -1: no block, no cover
    this.sky = w.getLight(x, headY, z).sky;
    this.aboard = this.g.space.ship !== null;
  }

  /** Command. A change of phase: its toast and sound (not at the first look after a world starts: a player who arrives in the middle of a flare is not told it began). */
  announce(phase) {
    const was = this.phase;
    this.phase = phase;
    if (was === null || was === phase) return;
    const text = phaseToast(was, phase);
    if (text) this.g.say(text);
    const quiet = {volume: 0.8}, none = undefined;
    if (phase === "warning") this.g.sound("radiation_alarm", none, none, none, quiet);
    else if (phase === "flare") this.g.sound("radiation_crackle", none, none, none, quiet);
    else this.g.sound("radiation_clear", none, none, none, quiet);
  }

  /**
   * Query. What the HUD shows, or null where there is no radiation (the HUD then draws neither the meter nor the noise).
   * @returns {{level: number, phase: string, text: string, sheltered: boolean, noise: number}|null}
   */
  hud() {
    if (!this.on || this.phase === null) return null;
    const sheltered = this.exposure === 0;
    return {level: this.level, phase: this.phase, text: meterText(this.flare, sheltered), sheltered, noise: noiseOpacity(this.level)};
  }

  /**
   * Command. The `/flare` chat command: `/flare` starts a warning in COMMAND_LEAD seconds, `/flare <seconds>` in that many, `/flare off` puts this
   * player's flare clock back on the Moon's. For testing: it moves only this player's schedule.
   *
   * @param {string|undefined} arg
   * @returns {string}
   */
  command(arg) {
    if (!this.on) throw new CommandError("Solar flares happen on the Moon, out in the open. Go there first.");
    if (arg === "off") { this.skew = 0; return "Your flare clock is back on the Moon's clock."; }
    const lead = arg === undefined ? COMMAND_LEAD : Number(arg);
    if (!Number.isFinite(lead) || lead < 0) throw new CommandError("Use: /flare [seconds until the warning | off]");
    this.skewTo(lead);
    return `A solar flare warning starts in ${lead} seconds. The warning lasts ${FLARE_WARNING} seconds, then the flare.`;
  }
}
