/**
 * Mirrormere machines. The sun stone on the west shore throws a beam east at head height over the water. Five mirrors on posts turn
 * between "/" and "\" and send it on. When the beam reaches the lock on the drowned tower, the lock lights and the mere drains, one
 * layer of water at a time, until the island stands dry and the tower's sealed door falls open on the vault.
 */
import {AgeRuntime} from "./base.js";
import {putBlock} from "./util.js";
import {MERE, MERE_MIRRORS, MERE_START, MERE_VAULT} from "../placeLayouts.js";
import {traceBeam, isMereWater} from "../gen/mereShapes.js";

/** Seconds before the drain starts once the lock lights; seconds per layer of water (each layer clears row by row within it). */
const DRAIN_DELAY = 1.5, LAYER_SECONDS = 0.8;
const LOCK = [0, MERE.beamY, 0];

export class MereRuntime extends AgeRuntime {
  constructor(game, state) {
    super(game);
    const s = state ?? {};
    this.settings = s.settings ?? [...MERE_START];
    this.locked = s.locked ?? false; // the lock has been lit (it stays lit)
    this.drained = s.drained ?? false;
  }

  toJSON() { return {settings: this.settings, locked: this.locked, drained: this.drained}; }

  update(dt) {
    this.tickTimers(dt);
    if (!this.synced && !this.g.loading) { this.synced = true; this.sync(); }
  }

  /** Command. Draws the mirrors, the beam and the lock for the state; finishes a drain a save interrupted. */
  sync() {
    const w = this.g.world;
    MERE_MIRRORS.forEach(([x, z], i) => putBlock(w, x, MERE.beamY, z, this.settings[i] ? "mere_mirror_b" : "mere_mirror_a"));
    this.drawBeam(null);
    if (this.locked) putBlock(w, ...LOCK, "mere_lock_on");
    if (this.locked && !this.drained) this.drain();
  }

  use(kind, t) {
    if (kind !== "mirror") return false;
    const i = MERE_MIRRORS.findIndex(([x, z]) => x === t.x && z === t.z && t.y === MERE.beamY);
    if (i < 0) return true;
    const before = [...this.settings];
    this.settings[i] = 1 - this.settings[i];
    putBlock(this.g.world, t.x, t.y, t.z, this.settings[i] ? "mere_mirror_b" : "mere_mirror_a");
    this.soundAt("stone_scrape", [t.x, t.y, t.z]);
    this.drawBeam(before);
    return true;
  }

  /** Command. Clears the beam of the `before` settings (if given), draws the beam of the current ones, and lights the lock when it lands. */
  drawBeam(before) {
    const w = this.g.world, beam = traceBeam(this.settings);
    if (before) for (const [x, y, z] of traceBeam(before).cells) putBlock(w, x, y, z, 0);
    for (const [x, y, z, axis] of beam.cells) putBlock(w, x, y, z, axis === "x" ? "mere_beam_x" : "mere_beam_z");
    if (beam.lock && !this.locked) this.lightLock();
  }

  /** Command. The beam lands on the lock: it lights, and the drain starts a moment later. */
  lightLock() {
    this.locked = true;
    putBlock(this.g.world, ...LOCK, "mere_lock_on");
    this.soundAt("crystal_grow", LOCK);
    this.say("The beam lands on the tower. The lock glows rose, and somewhere under the water a sluice grinds open.");
    this.after(DRAIN_DELAY, () => this.drain());
  }

  /**
   * Command. Lowers the mere one whole layer per LAYER_SECONDS, then opens the tower door. A layer goes at once: water left standing
   * beside a cleared cell would flow into it and leave puddles behind.
   */
  drain() {
    const w = this.g.world, r = MERE.r, layers = MERE.water - MERE.floor;
    this.soundAt("water_rush", [0, MERE.water, 0]);
    for (let k = 0; k < layers; k++) {
      const y = MERE.water - k;
      this.after(k * LAYER_SECONDS, () => {
        for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (isMereWater(x, y, z)) putBlock(w, x, y, z, 0);
      });
    }
    this.after(layers * LAYER_SECONDS, () => {
      for (const p of MERE_VAULT.door) putBlock(w, ...p, 0);
      this.drained = true;
      this.soundAt("stone_scrape", MERE_VAULT.door[0]);
      this.say("The last of the mere sinks into its bed. On the island, the tower's sealed door falls open.");
    });
  }
}
