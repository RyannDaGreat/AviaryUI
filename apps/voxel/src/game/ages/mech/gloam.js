/**
 * Gloam Orchard machines. Four lantern stands, three sleeper buds. A bud swells when exactly two lit lanterns reach it, sleeps with fewer
 * and scorches with more (it recovers when the light drops). When all three buds swell at once the orchard ripens, for good: each bud
 * grows into a giant glowcap tree, every sleeping cap in the orchard lights row by row, and a ladder stalk grows up the north wall to the
 * ledge of the vault. Only one way of lighting the lanterns does it (gen/gloamShapes.js `solutions`).
 */
import {AgeRuntime} from "./base.js";
import {putBlock} from "./util.js";
import {GLOAM, GLOAM_LAMPS, GLOAM_BUDS, GLOAM_LAMP_UP, GLOAM_BUD_UP, GLOAM_STALK} from "../placeLayouts.js";
import {orchardTrees, capCells, budCounts, budBlock, giantCells, stalkCells} from "../gen/gloamShapes.js";

/** Seconds the three swelling buds wait before the orchard ripens; seconds between growth steps of the trees, the rows and the stalk. */
const RIPEN_DELAY = 1.6, GROW_STEP = 0.18, ROW_STEP = 0.45, STALK_STEP = 0.2;
/** Cells a giant tree or the stalk adds per growth step. */
const CELLS_PER_STEP = 6;
const F = GLOAM.floor;

export class GloamRuntime extends AgeRuntime {
  constructor(game, state) {
    super(game);
    const s = state ?? {};
    this.lit = s.lit ?? GLOAM_LAMPS.map(() => false);
    this.ripe = s.ripe ?? false;
    this.ripening = false;
  }

  toJSON() { return {lit: this.lit, ripe: this.ripe}; }

  update(dt) {
    this.tickTimers(dt);
    if (!this.synced && !this.g.loading) { this.synced = true; this.sync(); }
  }

  /** Command. Draws the lanterns and buds for the state; a ripe orchard is drawn whole at once (after a reload its growth timers are gone). */
  sync() {
    const w = this.g.world;
    GLOAM_LAMPS.forEach(([x, z], i) => putBlock(w, x, F + GLOAM_LAMP_UP, z, this.lit[i] ? "gloam_lamp_on" : "gloam_lamp_off"));
    if (this.ripe) { for (const cell of this.ripeCells()) putBlock(w, ...cell); return; }
    const counts = budCounts(this.lit);
    GLOAM_BUDS.forEach(([x, z], i) => putBlock(w, x, F + GLOAM_BUD_UP, z, budBlock(counts[i])));
  }

  use(kind, t) {
    if (kind !== "gloamlamp") return false;
    const i = GLOAM_LAMPS.findIndex(([x, z]) => x === t.x && z === t.z && t.y === F + GLOAM_LAMP_UP);
    if (i < 0) return true;
    this.lit[i] = !this.lit[i];
    this.soundAt(this.lit[i] ? "lamp_light" : "lamp_gutter", [t.x, t.y, t.z]);
    this.sync();
    if (!this.ripe) this.judge();
    return true;
  }

  /** Command. Tells what the buds feel after a lantern changed, and starts the ripening when all three swell. */
  judge() {
    const counts = budCounts(this.lit), burnt = counts.findIndex(n => n > 2);
    if (burnt >= 0) { const [x, z] = GLOAM_BUDS[burnt]; this.soundAt("scorch_hiss", [x, F + GLOAM_BUD_UP, z]); this.say("A bud blackens and curls in the glare."); }
    if (counts.every(n => n === 2) && !this.ripening) { this.ripening = true; this.after(RIPEN_DELAY, () => this.ripen()); }
  }

  /** Query. Every cell of the ripe orchard as [x, y, z, block]: the giant trees, the lit caps, the ladder stalk. */
  ripeCells() {
    const caps = orchardTrees().flatMap(t => capCells(t).map(([x, y, z]) => [x, y, z, "cap_glow"]));
    return [...GLOAM_BUDS.flatMap(giantCells), ...caps, ...stalkCells()];
  }

  /** Command. The orchard wakes: the buds grow into giant trees, the caps light row by row from the south, the ladder stalk climbs the wall. */
  ripen() {
    if (!budCounts(this.lit).every(n => n === 2)) { this.ripening = false; return; } // a lantern changed during the pause
    this.ripe = true;
    const w = this.g.world;
    this.soundAt("ripen_chime", [0, F + 2, 0]);
    this.say("The buds split. Light runs through the whole orchard.");
    GLOAM_BUDS.forEach(bud => this.grow(giantCells(bud), GROW_STEP));
    const rows = new Map();
    for (const t of orchardTrees()) { if (!rows.has(t.z)) rows.set(t.z, []); rows.get(t.z).push(t); }
    [...rows.keys()].sort((a, b) => b - a).forEach((z, k) => this.after(k * ROW_STEP, () => {
      for (const t of rows.get(z)) for (const [x, y, zz] of capCells(t)) putBlock(w, x, y, zz, "cap_glow");
    }));
    this.grow(stalkCells(), STALK_STEP, () => { this.soundAt("ripen_chime", [GLOAM_STALK.x, GLOAM_STALK.top, GLOAM_STALK.z]); this.say("At the north wall a stalk has climbed to the ledge."); });
  }

  /** Command. Places cells in their order, CELLS_PER_STEP every `step` seconds; calls `done` after the last. */
  grow(cells, step, done) {
    for (let k = 0; k * CELLS_PER_STEP < cells.length; k++) this.after(k * step, () => {
      for (const cell of cells.slice(k * CELLS_PER_STEP, (k + 1) * CELLS_PER_STEP)) putBlock(this.g.world, ...cell);
      if ((k + 1) * CELLS_PER_STEP >= cells.length) { this.soundAt("crystal_grow", cells.at(-1)); done?.(); }
    });
  }
}
