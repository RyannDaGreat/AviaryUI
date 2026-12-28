/**
 * The run-time part of a Backrooms level (an Age runtime: ages/manager.js builds it when the level starts and frees it when it stops):
 *  - the level's own ambient sound (ambience.js drone spec), its level following where the player is (`level.hear(runtime)` -> 0..1);
 *  - the ways between levels: walking into a `lvl_portal` block, or falling out of the bottom of the level (`level.fall`), links on (portal.js);
 *  - the creatures of the level's director (../spook.js) when the level names one;
 *  - the level's own per-second hook (`level.tick(runtime, dt)`), for things only that level does (a chandelier swaying, a lift moving).
 * One class serves every level; `runtimeFor(level)` binds it to a level because the Ages manager builds runtimes from (game, state) only.
 */
import {AgeRuntime} from "../../ages/mech/base.js";
import {createDrone} from "./ambience.js";
import {portalUnder, takePortal} from "./portal.js";
import {createSpooks} from "../spook.js";
import {GuideWatch} from "../guide/watch.js";
import {GuestPost} from "../guests.js";

/** Seconds between the level's `hear` samples (the sound level follows a smooth curve, so a few a second is plenty). */
const HEAR_PERIOD = 0.25;

export class LevelRuntime extends AgeRuntime {
  /**
   * @param {object} game - the Game
   * @param {object|null} state - saved state: {visits: number}
   * @param {object} level - the level module (registry.js)
   */
  constructor(game, state, level) {
    super(game);
    this.level = level; this.visits = (state?.visits ?? 0) + 1;
    this.drone = null; this.hearIn = 0; this.heard = 0; this.leaving = false; this.greeted = false; this.clock = 0;
    this.spooks = level.spook ? createSpooks(game, level.spook) : null;
    this.watch = new GuideWatch(game, level.id); // the notebook, the wall marks and the cue at an exit (guide/watch.js)
    this.guests = level.guests ? new GuestPost(game, level.guests) : null; // the people of the level's pool, when it has one (guests.js)
  }

  /** Command. One game step. */
  update(dt) {
    super.update(dt);
    const g = this.g, level = this.level;
    if (g.loading || this.leaving) return;
    if (!this.greeted) { this.greeted = true; g.say(level.greet); }
    this.clock += dt;
    this.checkWays();
    this.watch.update(dt);
    if ((this.hearIn -= dt) <= 0) { this.hearIn = HEAR_PERIOD; this.heard = level.hear?.(this) ?? 1; }
    this.runDrone();
    level.tick?.(this, dt);
    this.spooks?.update(dt);
    this.guests?.update(dt);
  }

  /** Command. Follows a portal under the player, or the level's fall exit when they drop out of the bottom. */
  checkWays() {
    const g = this.g, level = this.level, gen = g.world.terrain.liminal, b = g.player.body;
    const dest = portalUnder(g, gen) ?? (level.fall && b.y < level.fall.below ? level.fall : null);
    if (!dest) return;
    this.leaving = true;
    takePortal(g, level.id, dest);
  }

  /** Command. Builds the drone once sound runs and sets its level. */
  runDrone() {
    const I = this.g.audio.internals;
    if (!I || !this.g.audio.running || !this.level.drone) return;
    this.drone ??= createDrone(I, this.level.drone);
    this.drone.set(Math.min(1, this.heard + this.watch.droneBoost()));
  }

  /** Query. Saved state: how often the level was entered. */
  toJSON() { return {visits: this.visits}; }

  /** Command. Stops the sound and the creatures. */
  dispose() { this.drone?.dispose(); this.drone = null; this.spooks?.dispose(); this.guests?.dispose(); this.watch.dispose(); this.level.dispose?.(this); }
}

/**
 * Pure function. A runtime class bound to a level, in the (game, state) shape the Ages manager builds runtimes in.
 *
 * @param {object} level - the level module
 * @returns {Function} class
 */
export const runtimeFor = level => class extends LevelRuntime { constructor(g, state) { super(g, state, level); } };
