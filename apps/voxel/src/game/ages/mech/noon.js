/**
 * Noonwatch machines: the crank sets the hour (a step of NOON.steps per day, only daylight steps), the sun follows, the three needles
 * throw shadows of blocks onto the dial, and each notch lights when its needle's shadow tip lies on it. All three lit open the iris.
 */
import {AgeRuntime} from "./base.js";
import {putBlock} from "./util.js";
import {NOON} from "../layouts.js";
import {shadowCells, notchCells, litNotches, floorBlock, plazaBlock} from "../gen/noonShapes.js";

/** Share of a day per second the sun moves toward the crank's hour. */
const SUN_RATE = 0.05;
/** Seconds the three lit notches wait before the iris starts to open, and between its rings. */
const OPEN_DELAY = 1.4, RING_DELAY = 0.45;

export class NoonRuntime extends AgeRuntime {
  constructor(game, state) {
    super(game);
    const s = state ?? {};
    this.step = s.step ?? NOON.startStep;
    this.open = s.open ?? false;
    this.t = this.step / NOON.steps; // the sun's current time of day (eases toward the crank's)
    this.drawn = null;
  }

  toJSON() { return {step: this.step, open: this.open}; }
  timeOfDay() { return this.t; }

  update(dt) {
    this.tickTimers(dt);
    const want = this.step / NOON.steps, d = want - this.t;
    this.t += Math.sign(d) * Math.min(Math.abs(d), SUN_RATE * dt);
    if (!this.synced && !this.g.loading) { this.synced = true; this.draw(); }
  }

  use(kind, t) {
    if (kind !== "crank") return false;
    const dir = this.g.player.sneaking ? -1 : 1, next = this.step + dir;
    this.soundAt("crank_tick", [t.x, t.y, t.z]);
    if (next < NOON.minStep || next > NOON.maxStep) { this.say(dir > 0 ? "The crank stops. The sun is setting." : "The crank stops. The sun is rising."); return true; }
    this.step = next;
    this.draw();
    return true;
  }

  /** Command. Redraws the shadows and the notches for the current step; opens the iris when all notches are lit. */
  draw() {
    const w = this.g.world, shadow = new Set(), lit = litNotches(this.step), cells = notchCells();
    const notches = cells.map((cell, i) => ({cell, lit: lit[i]}));
    const lines = NOON.gnomons.map(g => shadowCells(g, this.step));
    for (const line of lines) for (const [x, z] of line) shadow.add(`${x},${z}`);
    const touched = new Set([...(this.drawn ?? []), ...shadow, ...cells.map(c => c.join())]);
    for (const key of touched) {
      const [x, z] = key.split(",").map(Number), id = floorBlock(x, z, shadow, notches);
      if (id && !(this.open && Math.hypot(x, z) <= NOON.door)) putBlock(w, x, NOON.floor, z, id);
    }
    this.drawn = shadow;
    if (lit.some(Boolean) && lit.every(Boolean) && !this.open) this.after(OPEN_DELAY, () => this.openIris());
    if (lit.every(Boolean)) this.soundAt("notch_chime", [0, NOON.floor + 1, 0]);
  }

  /** Command. Opens the iris ring by ring from the outside in; the door stays open for good. */
  openIris() {
    if (this.open) return;
    this.open = true;
    this.soundAt("dial_open", [0, NOON.floor, 0]);
    this.say("The dial turns. Something under it wakes.");
    for (let ring = Math.ceil(NOON.door); ring >= 0; ring--) this.after((Math.ceil(NOON.door) - ring) * RING_DELAY, () => {
      for (let z = -ring - 1; z <= ring + 1; z++) for (let x = -ring - 1; x <= ring + 1; x++) {
        const d = Math.hypot(x, z);
        if (d <= NOON.door && d >= ring - 0.5 && d < ring + 1.5 && plazaBlock(x, z) === "dial_door") putBlock(this.g.world, x, NOON.floor, z, 0);
      }
    });
  }
}
