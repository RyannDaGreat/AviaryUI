/**
 * Tallow Moor machines. Four cairns must be lit in the order of their pale bands (one band first, four last). Each right lamp pushes the
 * fog back a step and raises one segment of the causeway out of the bog, layer by layer. A lamp lit out of turn gutters: every lit lamp
 * goes out, the fog closes in and the raised segments sink. With all four lit, the fog lifts, the causeway reaches the island and the
 * chandlery's barred door opens; from then on the lamps stay lit.
 */
import {AgeRuntime} from "./base.js";
import {putBlock} from "./util.js";
import {MOOR_CAIRNS, MOOR_CAUSEWAY, MOOR_CHANDLERY, MOOR_FOG} from "../placeLayouts.js";
import {cairnLamp, causewayCells, cairnRule, sunkBlock} from "../gen/moorShapes.js";

/** Seconds between the layers of a rising or sinking segment. */
const LAYER_SECONDS = 0.35;
/** Share of the gap to the target fog the fog closes per second. */
const FOG_EASE = 0.8;
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

export class MoorRuntime extends AgeRuntime {
  constructor(game, state) {
    super(game);
    const s = state ?? {};
    this.n = s.n ?? 0; // cairns lit in order
    this.fog = MOOR_FOG[this.n];
  }

  toJSON() { return {n: this.n}; }
  fogScale() { return this.fog; }
  get done() { return this.n === MOOR_CAIRNS.length; }

  update(dt) {
    this.tickTimers(dt);
    this.fog += (MOOR_FOG[this.n] - this.fog) * Math.min(1, FOG_EASE * dt);
    if (!this.synced && !this.g.loading) { this.synced = true; this.sync(); }
  }

  /** Command. Draws the lamps, the causeway and the door for the state at once (after a load). */
  sync() {
    const w = this.g.world;
    MOOR_CAIRNS.forEach((_, i) => putBlock(w, ...cairnLamp(i), i < this.n ? "tallow_lamp_on" : "tallow_lamp_off"));
    MOOR_CAUSEWAY.segments.forEach((_, k) => { for (const [x, y, z] of causewayCells(k)) putBlock(w, x, y, z, k < this.n ? this.roadBlock(y) : sunkBlock(y)); });
    if (this.done) this.openDoor(false);
  }

  /** Pure function. The causeway's block at a height: a paved top, rubble under it. */
  roadBlock(y) { return y === MOOR_CAUSEWAY.top ? "stone_brick" : "rubble"; }

  use(kind, t) {
    if (kind !== "cairn") return false;
    const pos = [t.x, t.y, t.z], i = MOOR_CAIRNS.findIndex((_, k) => same(cairnLamp(k), pos));
    if (i < 0) { this.say(this.done ? "It is burning." : "The wick is out of reach behind the glass."); return true; } // the chandlery lamp: lit by the machine
    const rule = cairnRule(i, this.n);
    if (rule === "lit") { this.say("It is burning."); return true; }
    if (rule === "wrong") { this.gutter(pos); return true; }
    putBlock(this.g.world, ...pos, "tallow_lamp_on");
    this.soundAt("lamp_light", pos);
    this.raise(this.n);
    this.n++;
    this.say(this.done ? "The last lamp takes. The fog lifts off the whole moor." : "The flame takes. The fog draws back a little.");
    if (this.done) this.after(causewayLayers() * LAYER_SECONDS, () => this.openDoor(true));
    return true;
  }

  /** Command. A lamp lit out of turn: it sputters out, every lit lamp goes dark and the raised segments sink, top layer first. */
  gutter(pos) {
    this.soundAt("lamp_gutter", pos);
    if (this.done) return;
    const w = this.g.world, was = this.n;
    this.n = 0;
    MOOR_CAIRNS.forEach((_, i) => putBlock(w, ...cairnLamp(i), "tallow_lamp_off"));
    for (let k = 0; k < was; k++) this.sink(k);
    this.say(was ? "The flame gutters. Out on the moor every lamp goes dark, and something heavy settles into the bog." : "The flame gutters and dies.");
  }

  /** Command. Raises causeway segment k out of the bog, one layer per LAYER_SECONDS. */
  raise(k) { this.byLayer(causewayCells(k), false, y => this.roadBlock(y)); this.soundAt("stone_scrape", [0, MOOR_CAUSEWAY.top, MOOR_CAUSEWAY.segments[k][0]]); }

  /** Command. Sinks causeway segment k back into the bog, top layer first. */
  sink(k) { this.byLayer(causewayCells(k), true, sunkBlock); this.soundAt("stone_scrape", [0, MOOR_CAUSEWAY.top, MOOR_CAUSEWAY.segments[k][0]]); }

  /** Command. Writes cells grouped by height, bottom up (or top down when `down`), one height per LAYER_SECONDS; `blockAt(y)` picks the block. */
  byLayer(cells, down, blockAt) {
    const ys = [...new Set(cells.map(c => c[1]))].sort((a, b) => down ? b - a : a - b);
    ys.forEach((y, k) => this.after(k * LAYER_SECONDS, () => { for (const [x, cy, z] of cells) if (cy === y) putBlock(this.g.world, x, y, z, blockAt(y)); }));
  }

  /** Command. Opens the chandlery's barred door and lights its lamp (`loud`: with sound and words). */
  openDoor(loud) {
    const w = this.g.world, h = MOOR_CHANDLERY;
    for (const [x, y, z] of h.gate) putBlock(w, x, y, z, 0);
    putBlock(w, ...h.lamp, "tallow_lamp_on");
    if (loud) { this.soundAt("bridge_groan", h.gate[0]); this.say("On the island, bars scrape aside. A lamp is lit inside."); }
  }
}

/** Pure function. Number of layers in a causeway segment. @example causewayLayers() // 6 */
function causewayLayers() { return new Set(causewayCells(0).map(c => c[1])).size; }
