/**
 * The Front's missions inside the shared world (a part of vast/runtime.js): while the player is in the site's box (site.js) a FrontRuntime keeps the mission panel, the steps,
 * the checkpoints and the rewards, the same one the Front Age has. Out of the box it is dropped and its state kept for the save (`front` of the world save).
 *
 * A part runtime has start(spec), stop(), update(dt), use(target, held) -> handled (vast/runtime.js).
 */
import {FrontRuntime} from "./runtime.js";
import {siteOf, worldBox} from "./site.js";
import {mergeState, shareOf, blankState} from "./coop.js";
import {setLevel} from "./difficulty.js";
import {nightAt, nightTime, freeClock} from "./night.js";

/** Blocks outside the box where the runtime still runs (a death there respawns at the checkpoint; the panel goes quiet beyond it). */
const SLACK = 48;

/** Pure function. Whether a point lies in the box grown by SLACK. @example near([0, 0, 10, 10], 5, 5) // true */
export const near = (box, x, z) => x >= box[0] - SLACK && x <= box[2] + SLACK && z >= box[1] - SLACK && z <= box[3] + SLACK;

export class FrontPart {
  /** Command. @param {object} host - the Vast runtime (host.g is the game) */
  constructor(host) { this.host = host; this.rt = null; this.saved = null; this.clock = null; }

  /** Command. A world starts; `spec.front` is the state of an earlier session. */
  start(spec) { this.rt = null; this.saved = spec?.front ?? null; }

  /** Command. The world stops. */
  stop() { this.drop(); this.saved = null; }

  /** Command. Frees the runtime and keeps its state. */
  drop() { this.endNight(); if (!this.rt) return; this.saved = this.rt.toJSON(); this.rt.dispose(); this.rt = null; }

  /** Command. One frame: makes the runtime when the player comes near the site, drops it when they leave. @param {number} dt */
  update(dt) {
    const g = this.host.g, b = g.player.body;
    if (!near(worldBox(), b.x, b.z)) { this.drop(); return; }
    this.rt ??= new FrontRuntime(g, this.saved, siteOf(g.world.terrain.seed));
    this.rt.update(dt);
    this.updateNight(dt);
  }

  /**
   * Command. The Redoubt's night (night.js) in the shared world: while you stand in its stretch the world's clock is set to the dusk-to-midnight time, and the world's own time keeps running
   * underneath (`clock`: {free: the world's own time, set: what we wrote last frame}). Mutates the game's `timeOfDay`. @param {number} dt
   */
  updateNight(dt) {
    const g = this.host.g, n = nightAt(this.rt.localX);
    const free = this.clock ? freeClock(this.clock.free, this.clock.set, g.timeOfDay, dt) : g.timeOfDay;
    if (n <= 0) { if (this.clock) { g.timeOfDay = free; this.clock = null; } return; }
    g.timeOfDay = nightTime(free, n);
    this.clock = {free, set: g.timeOfDay};
  }

  /** Command. Gives the world's own time back (the night is over or you left the site). Mutates the game's `timeOfDay`. */
  endNight() {
    if (!this.clock) return;
    this.host.g.timeOfDay = this.clock.free;
    this.clock = null;
  }

  /** Command. Progress another player shares (coop.js): into the running campaign, or into the saved state when none runs. @param {{done?: string[], steps?: object, dead?: string[]}} remote */
  onRemote(remote) {
    if (this.rt) this.rt.merge(remote);
    else { this.saved = mergeState(this.saved, remote); for (const k of remote.dead ?? []) this.host.g.mobs.deadSpawnKeys.add(k); }
  }

  /** Command. Tells one player who just came the progress made so far (nothing before the Front was ever visited). @param {string} peerId */
  announce(peerId) {
    const state = this.toJSON();
    if (state) this.host.g.net.online.shared.host.send("front", shareOf(state), peerId);
  }

  /** Command. Sets the difficulty while no campaign runs (the saved state keeps it; the runtime reads it when it starts). @param {string} id */
  setSavedLevel(id) { setLevel(id); this.saved = {...(this.saved ?? blankState()), level: id}; }

  /** Command. Right click: nothing here. */
  use() { return false; }

  /** Query. State for the save file. */
  toJSON() { return this.rt ? this.rt.toJSON() : this.saved; }
}
