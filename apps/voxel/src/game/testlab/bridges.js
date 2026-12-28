/**
 * Light bridges. Each emitter of the plan keeps a set of bridge cells (blocks of `lab_bridge`, a thin walkable plate) that follows a trace
 * (geometry.js traceBridge) of its strip. The strip is built out from the emitter cell by cell at EXTEND_SPEED while the emitter is on (a bright
 * head runs ahead, sparks light the deck behind it, the end cap flashes), bends through the open gate pair, and runs home faster when it goes off.
 * A bridge in the air hums where you stand near it. The cells are written without recording, so nothing about a bridge is saved.
 */
import {ID, blocks} from "../blocks.js";
import {traceBridge} from "./geometry.js";
import {labCue} from "./cues.js";
import {BRIDGE_WIDTH, BRIDGE_MAX} from "./constants.js";

/** Cells per second a bridge grows (about 30 blocks of length: it crosses a chamber in a second) and shrinks (more than twice as fast: it runs home). */
const EXTEND_SPEED = 90, RETRACT_SPEED = 220;
/** Cells behind the head the bright streak reaches, and the longest streak (blocks): a streak across a portal jump is not drawn (it would cross the room). */
const STREAK_CELLS = 12, STREAK_MAX = 12;
/** A new deck cell throws this many sparks (an old one that goes, half as many), at this speed (blocks per second) up. */
const CELL_SPARKS = 2, SPARK_RISE = 0.9;
/** The idle shimmer on a deck: sparks per second per bridge, and how near (blocks) the visitor must be for it to run. */
const SHIMMER_RATE = 6, SHIMMER_RANGE = 28;
/** The hum is played again every HUM_PERIOD seconds (the sound is 3.6 s long), at the nearest deck cell within HUM_RANGE blocks. */
const HUM_PERIOD = 3.2, HUM_RANGE = 30;
/** Spark look: colour (above 1 glows), size (blocks) and life (seconds). */
const SPARK_RGB = [0.7, 1.7, 2.0], SPARK_SIZE = 0.05, SPARK_LIFE = 0.8;
/** The deck sits this high over the floor of its cell (the lab_bridge box is 2/16 thick); sparks start a little above it. */
const DECK_TOP = 2 / 16, SPARK_LIFT = 0.12;

/**
 * Query. Whether a bridge may pass through a block id: air, or anything without a body that is not a liquid, or an earlier bridge cell.
 *
 * @param {number} id - block id, -1 for an unloaded cell
 * @returns {boolean}
 *
 * @example passes(0) // true
 * @example passes(-1) // false
 */
export const passes = id => id === 0 || id === ID.lab_bridge || (id > 0 && !blocks[id].solid && blocks[id].liquid === null && id !== ID.lab_field && !blocks[id].part);

/**
 * Pure function. How far the built-out part of a bridge moves in one frame: toward `target` cells at `extend` cells per second when it is short,
 * at `retract` when it is long.
 *
 * @param {number} reach - cells shown now (fractional)
 * @param {number} target - cells wanted (the trace's length when on, 0 when off)
 * @param {number} dt - seconds
 * @param {number} extend - cells per second
 * @param {number} retract - cells per second
 * @returns {number}
 *
 * @example stepReach(0, 48, 0.1, 90, 220) // 9
 * @example stepReach(47, 48, 0.1, 90, 220) // 48
 * @example stepReach(30, 0, 0.1, 90, 220) // 8
 */
export function stepReach(reach, target, dt, extend, retract) {
  return reach < target ? Math.min(target, reach + extend * dt) : Math.max(target, reach - retract * dt);
}

/** Command. A spark rising off a deck cell. */
function deckSpark(g, c, up = SPARK_RISE) {
  g.particles.add([c[0] + Math.random(), c[1] + DECK_TOP + SPARK_LIFT, c[2] + Math.random()], [0, up * (0.5 + Math.random()), 0], SPARK_RGB, SPARK_SIZE * (0.7 + 0.6 * Math.random()), SPARK_LIFE * (0.6 + 0.8 * Math.random()), 0);
}

export class Bridges {
  /**
   * @param {object} game
   * @param {object[]} emitters - from the plan: {id, x, y, z, dir, chamber, need}
   */
  constructor(game, emitters) {
    this.g = game;
    /** reach: cells shown (fractional); trace: the cells of the last trace in order from the emitter; on: whether the emitter is on; capped: the end cap has flashed for this length; seen: the first update has run. */
    this.emitters = emitters.map(e => ({...e, cells: new Map(), trace: [], reach: 0, on: false, capped: true, seen: false, shown: 0, shimmerDebt: 0, dirty: false, signature: ""}));
    this.humIn = 0;
  }

  /** Query. The centre of an emitter's block. */
  centre(e) { return [e.x + 0.5, e.y + 0.5, e.z + 0.5]; }

  /**
   * Command. Retraces every emitter for the given on/off answers (the slow device pass). Building and removing the cells is `step`'s job.
   *
   * @param {(need: object) => boolean} isOn - whether an emitter's need is met
   */
  update(isOn) {
    const w = this.g.world, portals = this.g.portals.list;
    for (const e of this.emitters) {
      const on = isOn(e.need);
      if (on) {
        e.trace = traceBridge({at: [e.x, e.y, e.z], dir: e.dir, width: BRIDGE_WIDTH, free: (x, y, z) => passes(w.getBlock(x, y, z)), portals, max: BRIDGE_MAX});
        const signature = `${e.trace.length}:${e.trace.at(-1)?.join()}`; // a changed run (a portal opened, a block put in the way) rewrites the cells at once
        if (signature !== e.signature) { e.signature = signature; e.dirty = true; }
      }
      if (!e.seen) { e.seen = true; e.on = on; e.reach = on ? e.trace.length : 0; e.capped = true; continue; } // a bridge that is already on when the site wakes is simply there
      if (on === e.on) { if (on && e.trace.length > e.reach) e.capped = false; continue; }
      e.on = on;
      if (on) { e.capped = false; labCue(this.g, "bridge_on", this.centre(e), {dir: e.dir}); }
      else if (e.reach > 0) labCue(this.g, "bridge_off", this.centre(e));
    }
  }

  /**
   * Command. One frame: grows or shrinks every bridge, lights the deck, runs the head streak and the end cap, hums near the visitor.
   *
   * @param {number} dt - seconds
   */
  step(dt) {
    const g = this.g, b = g.player.body;
    for (const e of this.emitters) {
      const target = e.on ? e.trace.length : 0;
      e.reach = stepReach(e.reach, target, dt, EXTEND_SPEED, RETRACT_SPEED);
      const n = Math.min(Math.floor(e.reach), e.trace.length); // a trace that got shorter (its blocks unloaded as the player went far away) leaves the reach longer for a few frames: `apply` and `head` read trace[0..n-1]
      if (n !== e.shown || e.dirty) { this.apply(e, n); e.dirty = false; }
      if (e.on && e.reach < target) this.head(e, n);
      else if (e.on && !e.capped && n > 0) { e.capped = true; const [x, y, z] = e.trace[n - 1]; labCue(g, "bridge_end", [x + 0.5, y + DECK_TOP, z + 0.5], {dir: e.dir}); }
      if (n === 0) continue;
      const near = Math.hypot(b.x - e.x, b.z - e.z) < SHIMMER_RANGE + n / BRIDGE_WIDTH; // the run is n / BRIDGE_WIDTH blocks long
      if (near) {
        e.shimmerDebt += SHIMMER_RATE * dt;
        for (; e.shimmerDebt >= 1; e.shimmerDebt--) deckSpark(g, e.trace[Math.floor(Math.random() * n)], SPARK_RISE * 0.5);
      }
    }
    this.humIn -= dt;
    if (this.humIn <= 0) this.hum();
  }

  /** Command. Plays the hum at the deck cell nearest the visitor, when one is within HUM_RANGE (and waits HUM_PERIOD either way). */
  hum() {
    const b = this.g.player.body;
    let nearest = null, nearestD = HUM_RANGE;
    for (const e of this.emitters) for (const c of e.cells.values()) {
      const d = Math.hypot(b.x - c[0] - 0.5, b.y - c[1], b.z - c[2] - 0.5);
      if (d < nearestD) { nearestD = d; nearest = c; }
    }
    this.humIn = HUM_PERIOD;
    if (nearest) labCue(this.g, "bridge_hum", [nearest[0] + 0.5, nearest[1] + DECK_TOP, nearest[2] + 0.5], {volume: 1 - nearestD / HUM_RANGE});
  }

  /** Command. The bright head of a growing bridge: a streak over the last cells and sparks at its tip. */
  head(e, n) {
    if (n < 1) return;
    const tip = e.trace[n - 1], tail = e.trace[Math.max(0, n - 1 - STREAK_CELLS)], y = tip[1] + DECK_TOP + SPARK_LIFT;
    const a = [tail[0] + 0.5, y, tail[2] + 0.5], c = [tip[0] + 0.5, y, tip[2] + 0.5];
    if (Math.hypot(c[0] - a[0], c[2] - a[2]) <= STREAK_MAX) this.g.testlab.juice.streak(e.id, a, c);
    deckSpark(this.g, tip, SPARK_RISE * 2);
  }

  /**
   * Command. Writes the first `n` cells of an emitter's trace into the world and takes away the rest (a cell that is not air or a bridge cell is left alone).
   *
   * @param {object} e - an emitter
   * @param {number} n - how many cells of the trace stand
   */
  apply(e, n) {
    const w = this.g.world, want = new Map();
    for (let i = 0; i < n; i++) want.set(e.trace[i].join(), e.trace[i]);
    for (const [key, c] of e.cells) {
      if (want.has(key)) continue;
      if (w.getBlock(...c) === ID.lab_bridge) { w.setBlock(c[0], c[1], c[2], 0, false); for (let k = 0; k < CELL_SPARKS / 2; k++) deckSpark(this.g, c, -SPARK_RISE); }
      e.cells.delete(key);
    }
    for (const [key, c] of want) {
      const here = w.getBlock(...c);
      if (here === 0) { w.setBlock(c[0], c[1], c[2], ID.lab_bridge, false); for (let k = 0; k < CELL_SPARKS; k++) deckSpark(this.g, c); }
      if (here === 0 || here === ID.lab_bridge) e.cells.set(key, c);
    }
    e.shown = n;
  }

  /** Query. Whether a cell is part of any bridge right now. */
  has(x, y, z) { return this.emitters.some(e => e.cells.has(`${x},${y},${z}`)); }

  /** Command. Removes every bridge cell (the site goes away). */
  clear() {
    const w = this.g.world;
    for (const e of this.emitters) { for (const c of e.cells.values()) if (w.getBlock(...c) === ID.lab_bridge) w.setBlock(c[0], c[1], c[2], 0, false); e.cells.clear(); e.reach = 0; e.shown = 0; e.seen = false; }
  }
}
