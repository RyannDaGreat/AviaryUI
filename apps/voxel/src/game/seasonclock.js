/**
 * The season clock of one game (seasons.js has the rules): every frame it reads the year phase from the world's day count and the "Season clock" setting,
 * and what that means where the player stands: the season now, the look of deciduous leaves (smoothed, so crossing a region border does not snap the
 * trees), and the crop growth speed. Weather (siteAt), snow build-up and melt (nature/runtime.js), the leaf shader and the HUD read it from here.
 * Nothing is saved: the phase comes from the saved day count and the setting.
 */
import {retimeCrops} from "./farm/fields.js";
import {yearPhase, seasonNow, followsClock, leafLook, cropSpeed, NEUTRAL_LOOK, SEASONS} from "./seasons.js";

/** How fast the leaf look follows its goal (per second): a region border or a season change fades over a few seconds. */
const LOOK_RATE = 0.6;

/** The season clock. */
export class SeasonClock {
  /** @param {import("./game.js").Game} game */
  constructor(game) {
    this.g = game;
    /** Year phase 0..1 (seasons.js yearPhase). Undefined until the first frame in a world, which every reader treats as "no clock". */
    this.phase = undefined;
    /** The season at the player now (a key of SEASONS), undefined in a world without seasons. */
    this.here = undefined;
    /** Leaf look now (r, g, b multipliers, fallen share), smoothed: read by the renderer, never reassigned. */
    this.look = new Float32Array(NEUTRAL_LOOK);
    this.goal = new Float32Array(NEUTRAL_LOOK);
  }

  /** Command. A world started or stopped: no clock until the first frame. */
  reset() { this.phase = undefined; this.here = undefined; this.look.set(NEUTRAL_LOOK); }

  /** Query. The name of the season at the player now, "" in a world without seasons (or before the first frame). */
  hereName() { return this.here ? SEASONS[this.here].name : ""; }

  /** Command. One frame: phase, the season here, the leaf look and the crop speed. Writes `game.sim.seasonSpeed` and the look. */
  update(dt) {
    const g = this.g, w = g.world;
    if (!w) return;
    this.phase = g.ages?.run?.seasonPhase?.() ?? yearPhase(g.sundries.days, g.timeOfDay, g.settings.seasonClock); // an Age with its own calendar (the Frontier) gives its own year
    const b = g.player.body, base = w.terrain.profile(Math.floor(b.x), Math.floor(b.z)).season;
    this.here = seasonNow(base, this.phase);
    const follows = followsClock(base);
    if (follows) leafLook(this.goal, this.phase); else this.goal.set(NEUTRAL_LOOK);
    const k = Math.min(1, dt * LOOK_RATE);
    for (let i = 0; i < this.look.length; i++) this.look[i] += (this.goal[i] - this.look[i]) * k;
    const growth = cropSpeed(base, this.phase);
    if (!retimeCrops(g, growth, this.phase)) g.sim.seasonSpeed = growth; // the Frontier's crops follow its clock and meet frost (farm/fields.js)
  }
}
