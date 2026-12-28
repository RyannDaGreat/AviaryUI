/**
 * Saltcellar machines. Three brine valves each feed a channel to the foot of one segment of a crystal stair up the north wall. The
 * cistern can feed only one channel at a time: with two valves open, every channel goes dark. A lit channel grows its segment, layer
 * by layer, but crystal only takes on crystal: the first segment grows on the old stub, each later one on the segment below it. Grow
 * all three and the stair reaches the gallery and its vault.
 */
import {AgeRuntime} from "./base.js";
import {putBlock} from "./util.js";
import {SALT_VALVES} from "../placeLayouts.js";
import {segmentCells, channelCells, brineRule} from "../gen/saltShapes.js";

/** Seconds between the layers of a growing segment. */
const LAYER_SECONDS = 0.35;
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const WORDS = {
  split: "The brine gurgles, splits between the channels and stops. The cistern cannot feed two at once.",
  soak: "Brine runs down the channel and soaks into the bare floor. Crystal only takes on crystal.",
  full: "Brine runs down the channel and over the crystal it grew.",
};

export class SaltRuntime extends AgeRuntime {
  constructor(game, state) {
    super(game);
    const s = state ?? {};
    this.open = s.open ?? SALT_VALVES.map(() => false);
    this.grown = s.grown ?? SALT_VALVES.map(() => false);
  }

  toJSON() { return {open: this.open, grown: this.grown}; }

  update(dt) {
    this.tickTimers(dt);
    if (!this.synced && !this.g.loading) { this.synced = true; this.sync(); }
  }

  /** Command. Draws valves, channels and grown segments for the state at once (after a load). */
  sync() {
    const w = this.g.world;
    SALT_VALVES.forEach((v, k) => {
      putBlock(w, ...v.at, this.open[k] ? "salt_valve_open" : "salt_valve_shut");
      if (this.grown[k]) for (const [x, y, z, key] of segmentCells(k)) putBlock(w, x, y, z, key);
    });
    this.drawChannels();
  }

  use(kind, t) {
    if (kind !== "valve") return false;
    const k = SALT_VALVES.findIndex(v => same(v.at, [t.x, t.y, t.z]));
    if (k < 0) return true;
    this.open[k] = !this.open[k];
    putBlock(this.g.world, ...SALT_VALVES[k].at, this.open[k] ? "salt_valve_open" : "salt_valve_shut");
    this.soundAt("winch_creak", SALT_VALVES[k].at);
    this.drawChannels();
    if (!this.open[k]) return true;
    const rule = brineRule(this.open, this.grown, k);
    this.soundAt("water_rush", SALT_VALVES[k].at);
    if (rule === "grow") this.grow(k);
    else this.say(WORDS[rule]);
    return true;
  }

  /** Command. Lights the channel of the one open valve (none when two or more are open) and dims the rest. */
  drawChannels() {
    const w = this.g.world, single = this.open.filter(Boolean).length === 1;
    SALT_VALVES.forEach((_, k) => { for (const p of channelCells(k)) putBlock(w, ...p, single && this.open[k] ? "brine_lit" : "brine_dim"); });
  }

  /** Command. Grows segment k of the stair, bottom layer first, one layer per LAYER_SECONDS. */
  grow(k) {
    this.grown[k] = true;
    const cells = segmentCells(k), ys = [...new Set(cells.map(c => c[1]))];
    ys.forEach((y, i) => this.after(i * LAYER_SECONDS, () => {
      for (const [x, cy, z, key] of cells) if (cy === y) putBlock(this.g.world, x, y, z, key);
      this.soundAt("crystal_grow", cells.find(c => c[1] === y));
    }));
    const last = k === SALT_VALVES.length - 1;
    this.say(last ? "Crystal climbs the last of the wall. The stair reaches the gallery." : "Rose crystal creeps up out of the brine and sets into steps.");
  }
}
