/**
 * Hushbell machines. Each of the four towers has a shutter beside its door; turning it sets its bell to one of four notes and rings
 * the bell once. The horn below the gate wall rings the four bells in order. When their notes match the settings carved on the map
 * beside the gate, the ice in the doorway cracks away row by row and every bell stays lit; otherwise the gate hums its own tune back.
 * The wind rings a tower bell softly now and then.
 */
import {AgeRuntime} from "./base.js";
import {putBlock} from "./util.js";
import {HUSH_TOWERS, HUSH_TUNE, HUSH_PITCH, HUSH_GATE} from "../placeLayouts.js";
import {shutterCell, bellCell, plaqueCell, tuneMatches, iceCells} from "../gen/hushShapes.js";

/** Seconds a rung bell glows; seconds between the bells the horn rings; seconds between rows of ice cracking. */
const GLOW_SECONDS = 1.2, PEAL_SECONDS = 0.9, ROW_SECONDS = 0.3;
/** Seconds between wind rings, and how loud they are (share of a struck bell). */
const WIND_SECONDS = 24, WIND_VOLUME = 0.35;
const NOTE_COUNT = HUSH_PITCH.length;
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

export class HushRuntime extends AgeRuntime {
  constructor(game, state) {
    super(game);
    const s = state ?? {};
    this.notes = s.notes ?? HUSH_TOWERS.map(() => 0); // each tower's shutter setting
    this.open = s.open ?? false;
    this.pealing = false;
    this.wind = WIND_SECONDS;
  }

  toJSON() { return {notes: this.notes, open: this.open}; }

  update(dt) {
    this.tickTimers(dt);
    this.wind -= dt;
    if (this.wind <= 0) { this.wind = WIND_SECONDS; this.windRing(); }
    if (!this.synced && !this.g.loading) { this.synced = true; this.sync(); }
  }

  /** Command. Draws shutters, bells and the gate for the state at once (after a load). */
  sync() {
    const w = this.g.world;
    HUSH_TOWERS.forEach((_, i) => {
      putBlock(w, ...shutterCell(i), `hush_shutter_${this.notes[i]}`);
      putBlock(w, ...bellCell(i), this.open ? "hush_bell_lit" : "hush_bell");
    });
    if (this.open) for (const [x, y, z] of iceCells()) putBlock(w, x, y, z, 0);
  }

  use(kind, t) {
    const pos = [t.x, t.y, t.z];
    if (kind === "horn") { this.blow(); return true; }
    if (kind !== "shutter") return false;
    if (HUSH_TOWERS.some((_, i) => same(plaqueCell(i), pos))) { this.say("A shutter carved in the stone, set just so. It does not turn."); return true; }
    const i = HUSH_TOWERS.findIndex((_, k) => same(shutterCell(k), pos));
    if (i < 0) return false;
    this.notes[i] = (this.notes[i] + 1) % NOTE_COUNT;
    putBlock(this.g.world, ...pos, `hush_shutter_${this.notes[i]}`);
    this.soundAt("stone_scrape", pos);
    this.ring(i);
    return true;
  }

  /** Command. Strikes tower i's bell at its note and lights it for a moment (it stays lit once the gate is open). */
  ring(i, volume = 1) {
    const cell = bellCell(i);
    this.soundAt("bell_note", cell, {pitch: HUSH_PITCH[this.notes[i]], volume});
    if (this.open) return;
    putBlock(this.g.world, ...cell, "hush_bell_lit");
    this.after(GLOW_SECONDS, () => { if (!this.open) putBlock(this.g.world, ...cell, "hush_bell"); });
  }

  /** Command. The wind rings one tower bell softly, in turn. */
  windRing() {
    this.windTower = ((this.windTower ?? -1) + 1) % HUSH_TOWERS.length;
    this.soundAt("bell_note", bellCell(this.windTower), {pitch: HUSH_PITCH[this.notes[this.windTower]], volume: WIND_VOLUME});
  }

  /** Command. The horn: rings the four bells in order; then the gate opens on the right tune or hums its own tune back. */
  blow() {
    if (this.pealing) return;
    if (this.open) { this.say("The horn sounds down the valley. The bells answer, all of them lit."); this.peal(() => {}); return; }
    this.pealing = true;
    this.soundAt("winch_creak", HUSH_GATE.horn);
    this.peal(() => tuneMatches(this.notes) ? this.crack() : this.hum());
  }

  /** Command. Rings the towers in order, PEAL_SECONDS apart, then calls `done`. */
  peal(done) {
    HUSH_TOWERS.forEach((_, i) => this.after((i + 1) * PEAL_SECONDS, () => this.ring(i)));
    this.after((HUSH_TOWERS.length + 1) * PEAL_SECONDS, done);
  }

  /** Command. The wrong tune: the ice hums the wanted tune back, low, from the doorway. */
  hum() {
    const door = [HUSH_GATE.horn[0], HUSH_GATE.y0 + 2, HUSH_GATE.z1];
    HUSH_TUNE.forEach((note, k) => this.after(k * PEAL_SECONDS, () => this.soundAt("bell_note", door, {pitch: HUSH_PITCH[note] / 2, volume: WIND_VOLUME})));
    this.after(HUSH_TUNE.length * PEAL_SECONDS, () => { this.pealing = false; });
    this.say("The ice in the doorway hums a different tune back, and holds.");
  }

  /** Command. The right tune: the ice cracks away top row first and the bells stay lit. */
  crack() {
    this.open = true;
    const w = this.g.world, cells = iceCells(), ys = [...new Set(cells.map(c => c[1]))];
    HUSH_TOWERS.forEach((_, i) => putBlock(w, ...bellCell(i), "hush_bell_lit"));
    ys.forEach((y, k) => this.after(k * ROW_SECONDS, () => {
      for (const [x, cy, z] of cells) if (cy === y) putBlock(w, x, y, z, 0);
      this.soundAt("ice_crack", [HUSH_GATE.horn[0], y, HUSH_GATE.z1]);
    }));
    this.after(ys.length * ROW_SECONDS, () => { this.pealing = false; });
    this.say("The last note hangs in the air. The ice in the doorway cracks from the top down.");
  }
}
