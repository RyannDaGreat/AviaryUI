/**
 * The Column Hall's puzzle and its guardians, as the player meets them (deep/biomes/column_hall.js, hall_geom.js).
 *
 *  - The glyph plinths (block option `glyph: n`): right-click one and it chimes. Press the four in the order carved on the wall behind the sarcophagus and the lid slides open; a wrong plinth
 *    starts the order over. The order is a pure function of where the sarcophagus stands (hall_geom.js `glyphOrders`), so there is no state in the world: the watch finds the sarcophagus near
 *    the plinth, and the glyph wall was drawn from the same function. Opening turns the middle cell of the sealed sarcophagus into the open one (a chest).
 *  - The guardians: the first time anything is taken out of the open sarcophagus the hall shakes and the stone guardians wake: each statue (found by its glowing eyes, `guardian_eye`) is taken
 *    out of the world and a Temple Guardian (bestiary/underground/temple_guardian.js) steps off its plinth, the nearest first, WAKE.perBlock seconds later for every block of distance.
 *
 * game.js makes one per world (`game.hallWatch`), calls `take` on its "crate-take" event and `update` every frame; interact.js calls `use` on a right click. Nothing is saved: a sarcophagus
 * that is open stays open (it is a block), and a statue that has woken is gone (its blocks are gone).
 */
import {blocks, ID} from "../../blocks.js";
import {glyphOrders} from "./hall_geom.js";
import {worldBiomeAt} from "./index.js";
import {sarcophagusKeyOf} from "./hall_find.js";

/** The biome the hall's puzzle and guardians belong to. */
export const BIOME = "column_hall";
/** The wake: seconds before the first guardian, seconds more for each block of distance, how far from the sarcophagus (blocks across, and up from it) statues are looked for, the view's shake, and the dust. */
export const WAKE = {first: 1.8, perBlock: 0.07, reach: 60, up: [0, 10], shake: 0.25, dust: [0.7, 0.62, 0.45], puffs: 14};
/** Seconds a woken guardian hunts for (its `provoked` timer): longer than any chase in the hall. */
const HUNT_SECONDS = 900;
/** The most cells of one statue the flood fill follows: a statue is about 40; a bigger blob is something a player built of guardian stone, and the fill must end. */
export const STATUE_CELLS_MAX = 400;
/** The lid: shake of the view, the dust's colour and count. */
const LID_SHAKE = 0.15, LID_DUST = [[0.75, 0.68, 0.5], 24, 1.2, 0.1, 0.9];
/** What the world says: a sealed lid pressed, the first right glyph, a wrong one, the lid opening, the guardians waking. */
const SAY = {sealed: "The lid will not move. Four signs are carved on the wall behind it.", wrong: "The plinths sink back. The order starts again.", open: "The lid grinds aside.", wake: "The hall shakes. The statues are turning their heads.",
  dead: "The plinth is cold. Nothing answers it."};

/**
 * Pure function. One press of a glyph plinth: the order so far (`at` glyphs right) and the glyph pressed against the order that opens the lid.
 *
 * @param {number} at - glyphs right so far @param {number} glyph - 0..3 @param {number[]} order - the opening order
 * @returns {{at: number, done: boolean, wrong: boolean}}
 * @example pressStep(0, 2, [2, 0, 1, 3]) // {at: 1, done: false, wrong: false}
 * @example pressStep(3, 3, [2, 0, 1, 3]) // {at: 0, done: true, wrong: false}
 * @example pressStep(2, 0, [2, 0, 1, 3]) // {at: 0, done: false, wrong: true}
 * @example pressStep(2, 2, [2, 0, 1, 3]) // {at: 1, done: false, wrong: true} (a wrong glyph that starts the order counts as its first)
 */
export function pressStep(at, glyph, order) {
  if (glyph === order[at]) return at + 1 === order.length ? {at: 0, done: true, wrong: false} : {at: at + 1, done: false, wrong: false};
  return {at: glyph === order[0] ? 1 : 0, done: false, wrong: true};
}

/**
 * Pure function. The seconds until a statue wakes, from its distance (blocks) to the sarcophagus: the grinding runs down the hall.
 *
 * @param {number} distance @returns {number}
 * @example wakeDelay(0) // 1.8
 * @example wakeDelay(10) // 2.5
 */
export const wakeDelay = distance => WAKE.first + distance * WAKE.perBlock;

/**
 * Query (reads `idAt`). The cells of the statue that has an eye at a cell: the connected cells (six neighbours) of guardian stone and guardian eye, at most STATUE_CELLS_MAX.
 *
 * @param {(x: number, y: number, z: number) => number} idAt @param {number[]} eye - [x, y, z]
 * @returns {number[][]} cells [x, y, z]
 * @example // a statue of three cells in a column: statueOf(idAt, [0, 2, 0]).length // 3
 */
export function statueOf(idAt, eye) {
  const own = id => id === ID.guardian_stone || id === ID.guardian_eye, seen = new Set([eye.join()]), todo = [eye], cells = [];
  while (todo.length && cells.length < STATUE_CELLS_MAX) {
    const c = todo.pop();
    cells.push(c);
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const n = [c[0] + dx, c[1] + dy, c[2] + dz];
      if (!seen.has(n.join()) && own(idAt(...n))) { seen.add(n.join()); todo.push(n); }
    }
  }
  return cells;
}

/**
 * Pure function. Where a statue's guardian steps out: the middle of its lowest cells (between the legs), standing on the cell under them (the plinth).
 *
 * @param {number[][]} cells @returns {{x: number, y: number, z: number}}
 * @example statueBase([[4, 10, 6], [6, 10, 6], [5, 14, 6]]) // {x: 5.5, y: 10, z: 6.5}
 */
export function statueBase(cells) {
  const low = Math.min(...cells.map(c => c[1])), feet = cells.filter(c => c[1] === low);
  return {x: feet.reduce((s, c) => s + c[0], 0) / feet.length + 0.5, y: low, z: feet.reduce((s, c) => s + c[2], 0) / feet.length + 0.5};
}

/** Command (keeps state). The puzzle's progress, the woken sarcophagi and the guardians waiting to step down. */
export class HallWatch {
  /** @param {object} game - needs `world`, `sim`, `mobs`, `particles.burst`, `sound`, `say`, `shakeView`, `player.body` @param {Function} [biomeAt] - (world, x, y, z) -> {biome: {id}}|null (a test passes its own) */
  constructor(game, biomeAt = (world, x, y, z) => worldBiomeAt(world.terrain, x, y, z)) {
    this.g = game; this.biomeAt = biomeAt;
    this.progress = new Map(); // sarcophagus key -> glyphs right so far
    this.woken = new Set(); // keys of sarcophagi that have woken their guardians
    this.pending = []; // {t: seconds, cells, base}
    this.told = new Set(); // sarcophagus keys that said the lid is sealed
  }

  /**
   * Command. Right click on a block. A glyph plinth is pressed; the sealed lid says what it wants. Returns whether the click was taken.
   *
   * @param {{id: number, x: number, y: number, z: number}} t - the aimed block
   * @returns {boolean}
   */
  use(t) {
    const def = blocks[t.id];
    if (def.glyph === undefined && t.id !== ID.sarcophagus_sealed) return false;
    const found = sarcophagusKeyOf(this.g.world, t);
    if (!found) { this.g.say(SAY.dead); return true; }
    if (def.glyph === undefined) {
      const [x, y, z] = found.middle;
      if (this.g.world.getBlock(x, y, z) === ID.sarcophagus) this.openChest(found); // an end of the open sarcophagus is in front of the player: any cell of it opens the chest
      else if (!this.told.has(found.key)) { this.told.add(found.key); this.g.say(SAY.sealed); }
      return true;
    }
    this.press(t, def.glyph, found);
    return true;
  }

  /** Command. One glyph pressed: its chime, then the order tracker; a complete order opens the lid, a wrong glyph sinks the plinths. */
  press(t, glyph, found) {
    const g = this.g, order = glyphOrders(found.cell[0], found.cell[2]).solution, step = pressStep(this.progress.get(found.key) ?? 0, glyph, order);
    this.progress.set(found.key, step.at);
    g.sound(step.wrong ? "ug_glyph_wrong" : `ug_glyph_${glyph}`, t.x + 0.5, t.y + 0.5, t.z + 0.5);
    if (step.wrong) g.say(SAY.wrong);
    if (step.done) this.open(found);
  }

  /** Command. The chest of the open sarcophagus (its middle cell) opens, as interact.js opens any container block. */
  openChest({middle: [x, y, z]}) {
    const g = this.g;
    g.openCrate = {x, y, z, slots: g.crateSlots(x, y, z)};
    g.emit("open-crate", g.openCrate);
    g.sound(blocks[ID.sarcophagus].openSound ?? "chest_open", x + 0.5, y + 0.5, z + 0.5);
  }

  /** Command. The lid slides: the middle cell of the sealed sarcophagus becomes the open one. */
  open({middle}) {
    const g = this.g, [x, y, z] = middle;
    if (g.world.getBlock(x, y, z) !== ID.sarcophagus_sealed) return;
    g.sim.set(x, y, z, ID.sarcophagus);
    g.sound("ug_lid_grind", x + 0.5, y + 0.5, z + 0.5);
    g.shakeView(LID_SHAKE);
    g.particles.burst([x + 0.5, y + 1, z + 0.5], ...LID_DUST);
    g.say(SAY.open);
  }

  /**
   * Command. Called on the game's "crate-take" event: the first item taken out of an open sarcophagus of the hall wakes its guardians.
   *
   * @param {{x: number, y: number, z: number}} crate - the open crate's cell
   */
  take(crate) {
    const g = this.g, key = `${crate.x},${crate.y},${crate.z}`;
    if (this.woken.has(key) || g.world.getBlock(crate.x, crate.y, crate.z) !== ID.sarcophagus || this.biomeAt(g.world, crate.x, crate.y, crate.z)?.biome.id !== BIOME) return;
    this.woken.add(key);
    const idAt = (x, y, z) => g.world.getBlock(x, y, z), seen = new Set();
    for (let dy = WAKE.up[0]; dy <= WAKE.up[1]; dy++) for (let dz = -WAKE.reach; dz <= WAKE.reach; dz++) for (let dx = -WAKE.reach; dx <= WAKE.reach; dx++) {
      const eye = [crate.x + dx, crate.y + dy, crate.z + dz];
      if (idAt(...eye) !== ID.guardian_eye || seen.has(eye.join())) continue;
      const cells = statueOf(idAt, eye);
      cells.forEach(c => seen.add(c.join()));
      const base = statueBase(cells);
      this.pending.push({t: wakeDelay(Math.hypot(base.x - crate.x, base.z - crate.z)), cells, base});
    }
    g.sound("ug_guardian_wake", crate.x + 0.5, crate.y + 1, crate.z + 0.5);
    g.shakeView(WAKE.shake);
    g.say(SAY.wake);
  }

  /** Command. Counts the waiting guardians down; one that is due is taken out of the world (its blocks) and steps off its plinth, with dust and a crack. */
  update(dt) {
    const g = this.g;
    for (const w of [...this.pending]) {
      if ((w.t -= dt) > 0) continue;
      this.pending.splice(this.pending.indexOf(w), 1);
      const {x, y, z} = w.base;
      for (const [cx, cy, cz] of w.cells) g.sim.set(cx, cy, cz, 0);
      g.sound("ug_guardian_wake", x, y + 2, z);
      g.particles.burst([x, y + 1, z], WAKE.dust, WAKE.puffs, 2, 0.14, 0.8, 1);
      const m = g.mobs.spawn("temple_guardian", x, y, z, {home: [x, z]});
      m.provoked = HUNT_SECONDS;
    }
  }
}
