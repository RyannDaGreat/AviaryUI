/**
 * Kilnglass machines. The crank in the temple turns the roof lens one eighth at a time; its bright spot moves round a ring on the sand
 * and leaves a puddle of green glass where it rested. One heading drops the spot into the kiln's crucible. While the crucible has the sun,
 * each of the three fire grates can be stoked; a stoked grate burns for GRATE_SECONDS. With the sun in the crucible and all three grates
 * burning, the pour lever lets the glass out: it runs down the channel and across the gorge, glowing, and sets as a green glass bridge.
 */
import {AgeRuntime} from "./base.js";
import {putBlock} from "./util.js";
import {KILN_RING, KILN_FURNACE} from "../placeLayouts.js";
import {HEADINGS, spotCell, pointerCells, pourColumns} from "../gen/kilnShapes.js";

/** Seconds a stoked grate burns; seconds between pour columns; seconds a poured column glows before it sets. */
const GRATE_SECONDS = 45, POUR_STEP = 0.22, SET_SECONDS = 2.2;
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

export class KilnRuntime extends AgeRuntime {
  constructor(game, state) {
    super(game);
    const s = state ?? {};
    this.heading = s.heading ?? KILN_RING.start;
    this.poured = s.poured ?? false;
    this.burn = KILN_FURNACE.grates.map(() => 0); // seconds left on each grate
    this.pouring = false;
  }

  toJSON() { return {heading: this.heading, poured: this.poured}; }
  get sunInKiln() { return this.heading === KILN_RING.kiln; }
  get fires() { return this.burn.filter(t => t > 0).length; }

  update(dt) {
    this.tickTimers(dt);
    if (!this.synced && !this.g.loading) { this.synced = true; this.sync(); }
    this.burn.forEach((t, i) => { if (t > 0 && (this.burn[i] = t - dt) <= 0) this.setGrate(i, false); });
  }

  /** Command. Draws the spot, the pointer, the lever and (when poured) the bridge for the state at once. */
  sync() {
    const w = this.g.world;
    for (let h = 0; h < HEADINGS; h++) for (const p of pointerCells(h)) putBlock(w, ...p, h === this.heading ? "gold_plate" : 0);
    putBlock(w, ...spotCell(this.heading), "kiln_spot");
    putBlock(w, ...KILN_FURNACE.lever, this.poured ? "lever_on" : "lever_off");
    if (this.poured) for (const col of pourColumns()) for (const p of col) putBlock(w, ...p, "glass_green");
  }

  use(kind, t) {
    const pos = [t.x, t.y, t.z];
    if (kind === "crank") return this.turn(pos);
    if (kind === "stoke") return this.stoke(KILN_FURNACE.grates.findIndex(g => same(g, pos)));
    if (kind === "lever") return this.pour(pos);
    return false;
  }

  /** Command. Turns the lens an eighth (back when sneaking): the old spot leaves glass (or the kiln's floor), the new spot burns. */
  turn(pos) {
    const w = this.g.world, old = this.heading, dir = this.g.player.sneaking ? -1 : 1;
    this.heading = (old + dir + HEADINGS) % HEADINGS;
    putBlock(w, ...spotCell(old), old === KILN_RING.kiln ? "red_brick" : "glass_green");
    putBlock(w, ...spotCell(this.heading), "kiln_spot");
    for (const p of pointerCells(old)) putBlock(w, ...p, 0);
    for (const p of pointerCells(this.heading)) putBlock(w, ...p, "gold_plate");
    this.soundAt("crank_tick", pos); this.soundAt("gear_turn", pos);
    if (this.sunInKiln) { this.soundAt("kiln_roar", spotCell(this.heading)); this.say("Down in the kiln, the crucible flares white."); }
    else if (old === KILN_RING.kiln) { this.burn.forEach((t, i) => t > 0 && this.setGrate(i, false)); this.burn.fill(0); this.say("The kiln loses the sun. Its fires sink."); }
    return true;
  }

  /** Command. Stokes grate i: it catches only while the sun is in the crucible. */
  stoke(i) {
    if (i < 0) return true;
    const g = KILN_FURNACE.grates[i];
    if (!this.sunInKiln) { this.soundAt("lamp_gutter", g); this.say("The coals catch and die. The crucible is cold; it wants the sun."); return true; }
    this.burn[i] = GRATE_SECONDS; this.setGrate(i, true);
    this.soundAt("kiln_roar", g);
    this.say(this.fires === KILN_FURNACE.grates.length ? "All three fires roar. The crucible shines like a second sun." : `${this.fires} of ${KILN_FURNACE.grates.length} fires burning.`);
    return true;
  }

  /** Command. Draws grate i hot or cold. */
  setGrate(i, hot) { putBlock(this.g.world, ...KILN_FURNACE.grates[i], hot ? "kiln_grate_hot" : "kiln_grate_cold"); }

  /** Command. The pour lever: lets the molten glass run across the gorge, a column at a time; each column glows, then sets. */
  pour(pos) {
    this.soundAt("lever_clunk", pos);
    if (this.poured || this.pouring) { this.say("The crucible is empty. The bridge is poured."); return true; }
    if (!this.sunInKiln || this.fires < KILN_FURNACE.grates.length) { this.say("The lever will not pull. The crucible holds only hot sand."); return true; }
    this.pouring = true;
    putBlock(this.g.world, ...pos, "lever_on");
    this.soundAt("glass_melt", pos);
    this.say("A tongue of bright glass slides out of the kiln.");
    const cols = pourColumns();
    cols.forEach((col, k) => {
      this.after(k * POUR_STEP, () => { for (const p of col) putBlock(this.g.world, ...p, "magmarock"); if (k % 4 === 0) this.soundAt("glass_melt", col[0]); });
      this.after(k * POUR_STEP + SET_SECONDS, () => { for (const p of col) putBlock(this.g.world, ...p, "glass_green"); });
    });
    this.after((cols.length - 1) * POUR_STEP + SET_SECONDS, () => { this.poured = true; this.pouring = false; this.say("The glass has set. A green bridge spans the gorge."); });
    return true;
  }
}
