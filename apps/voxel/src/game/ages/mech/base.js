/**
 * Common part of the Age runtimes: the game, a small queue of timed actions, and the empty hooks the manager calls.
 * A runtime is created when an Age world starts and freed when it stops; its `toJSON` goes into the Age's save.
 */
export class AgeRuntime {
  /** @param {object} game - the Game */
  constructor(game) { this.g = game; this.timers = []; this.synced = false; }

  /** Command. Runs `fn` after `seconds` of game time. */
  after(seconds, fn) { this.timers.push({t: seconds, fn}); }

  /** Command. Advances the timers (call from `update`). */
  tickTimers(dt) {
    for (const timer of this.timers) timer.t -= dt;
    const due = this.timers.filter(timer => timer.t <= 0);
    this.timers = this.timers.filter(timer => timer.t > 0);
    for (const timer of due) timer.fn();
  }

  /** Command. Called each game step while the Age is playable. */
  update(dt) { this.tickTimers(dt); }
  /** Command. Right click on a block with `def.ageUse`; returns whether handled. */
  use() { return false; }
  /** Query. State for the save file (plain JSON). */
  toJSON() { return null; }
  /** Query. Fog distance scale the machines dictate, or undefined for the Age's own (`look.fog`). */
  fogScale() { return undefined; }
  /** Query. Time of day the machines dictate, or undefined to use the Age's own clock. */
  timeOfDay() { return undefined; }
  /** Command. Frees meshes and listeners. */
  dispose() {}

  /** Command. Shows a short line of text (the toast). */
  say(text) { this.g.say(text); }
  /** Command. Plays a sound at a block position. */
  soundAt(name, [x, y, z], opts) { this.g.sound(name, x + 0.5, y + 0.5, z + 0.5, opts); }
}
