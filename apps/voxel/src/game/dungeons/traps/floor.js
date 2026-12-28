/**
 * Floor traps (agents/plans/dungeons.md section 4), sensed under the player's feet:
 *  - trap plate: sinks with a click under weight (its trigger goes off), rises again PLATE_UP seconds after the weight leaves;
 *  - crumbling floor: creaks and shakes for CRUMBLE_TELL seconds, falls, grows back after CRUMBLE_REGROW seconds when its cell is empty;
 *  - spike trap: rattles for SPIKE_TELL seconds, then spikes stand up over it for SPIKE_UP seconds (a hit on the way up, old-spike damage
 *    while you stay), then it re-arms after SPIKE_REARM seconds.
 * Temporary changes are not recorded as edits (world.setBlock record false), so a save never keeps a trap half-sprung.
 */
import {ID, blocks} from "../../blocks.js";
import {trapOf, cellsUnder} from "./table.js";
import {cellKey} from "../geometry.js";
import {CRUMBLE_TELL, CRUMBLE_REGROW, SPIKE_TELL, SPIKE_UP, SPIKE_REARM, SPIKE_DAMAGE} from "../constants.js";

/** Seconds a plate stays down after the weight leaves it. */
const PLATE_UP = 0.5;
/** Dust of a shaking crumble tile and of a fall: colour, count, speed, size, life, lift (game.particles.burst). */
const DUST = [[0.62, 0.56, 0.46], 3, 0.6, 0.07, 0.5, 0.4], FALL_DUST = [[0.55, 0.5, 0.42], 14, 1.6, 0.1, 0.9, 0.2];
/** Seconds between two puffs of dust while a crumble tile shakes. */
const DUST_EVERY = 0.15;

export class FloorTraps {
  /** @param {object} game @param {(x: number, y: number, z: number) => void} trigger - sets off what a plate at a cell triggers */
  constructor(game, trigger) {
    this.g = game; this.trigger = trigger;
    this.plates = new Map(); // key -> {x, y, z, up: plate id, down: id, left: seconds until it rises (null while weighed)}
    this.crumbles = new Map(); // key -> {x, y, z, id, state: "shake" | "gone", t, dust}
    this.spikes = new Map(); // key -> {x, y, z, state: "rattle" | "up" | "rest", t}
  }

  /** Command. Puts every sprung trap back at once (a world stops). */
  clear() {
    const w = this.g.world;
    for (const p of this.plates.values()) w?.setBlock(p.x, p.y, p.z, p.up, false);
    for (const c of this.crumbles.values()) if (c.state === "gone") w?.setBlock(c.x, c.y, c.z, c.id, false);
    for (const s of this.spikes.values()) if (s.state === "up" && w?.getBlock(s.x, s.y + 1, s.z) === ID.dg_spikes_old) w.setBlock(s.x, s.y + 1, s.z, 0, false);
    this.plates.clear(); this.crumbles.clear(); this.spikes.clear();
  }

  /** Query. Whether anything is sprung (the works keep ticking until it settles). */
  get busy() { return this.plates.size + this.crumbles.size + this.spikes.size > 0; }

  /**
   * Command. One frame: what the player stands on, then the clocks of every sprung trap.
   *
   * @param {number} dt
   * @param {object|null} body - the player's body when standing on the ground, else null
   */
  update(dt, body) {
    const g = this.g, w = g.world, under = new Set();
    if (body) for (const [x, y, z] of cellsUnder(body)) {
      const id = w.getBlock(x, y, z), t = trapOf(id), k = cellKey(x, y, z);
      if (!t) continue;
      under.add(k);
      if (t.type === "plate") this.press(x, y, z, id, t, k);
      else if (t.type === "crumble" && !this.crumbles.has(k)) { this.crumbles.set(k, {x, y, z, id, state: "shake", t: CRUMBLE_TELL, dust: 0}); g.sound("dg_creak", x + 0.5, y + 1, z + 0.5); }
      else if (t.type === "spikes" && !this.spikes.has(k)) { this.spikes.set(k, {x, y, z, state: "rattle", t: SPIKE_TELL}); g.sound("dg_rattle", x + 0.5, y + 1, z + 0.5); }
    }
    for (const [k, p] of this.plates) {
      if (under.has(k)) { p.left = null; continue; }
      p.left ??= PLATE_UP;
      if ((p.left -= dt) <= 0) { w.setBlock(p.x, p.y, p.z, p.up, false); this.plates.delete(k); }
    }
    for (const [k, c] of this.crumbles) this.stepCrumble(dt, k, c);
    for (const [k, s] of this.spikes) this.stepSpikes(dt, k, s);
  }

  /** Command. A plate under weight: sinks and sets off its trigger once per press. */
  press(x, y, z, id, t, k) {
    if (t.down) { const p = this.plates.get(k); if (p) p.left = null; return; }
    const down = ID[blocks[id].key + "_down"];
    if (down === undefined) throw new Error(`dungeons: plate ${blocks[id].key} has no _down twin`);
    this.g.world.setBlock(x, y, z, down, false);
    this.plates.set(k, {x, y, z, up: id, down, left: null});
    this.g.sound("dg_plate", x + 0.5, y + 1, z + 0.5);
    this.trigger(x, y, z);
  }

  /** Command. One frame of a crumble tile: shaking (dust), falling, waiting to grow back into an empty cell. */
  stepCrumble(dt, k, c) {
    const g = this.g, w = g.world;
    c.t -= dt;
    if (c.state === "shake") {
      if ((c.dust -= dt) <= 0) { c.dust = DUST_EVERY; g.particles.burst([c.x + 0.5, c.y + 1, c.z + 0.5], ...DUST); }
      if (c.t > 0) return;
      w.setBlock(c.x, c.y, c.z, 0, false);
      g.particles.burst([c.x + 0.5, c.y + 0.5, c.z + 0.5], ...FALL_DUST);
      g.sound("dg_crumble", c.x + 0.5, c.y + 0.5, c.z + 0.5);
      c.state = "gone"; c.t = CRUMBLE_REGROW;
    } else if (c.t <= 0) {
      const b = g.player.body, inside = Math.floor(b.x) === c.x && Math.floor(b.z) === c.z && b.y < c.y + 1 + 1e-3 && b.y + b.h > c.y;
      if (inside || w.getBlock(c.x, c.y, c.z) !== 0) { c.t = 1; return; }
      w.setBlock(c.x, c.y, c.z, c.id, false);
      g.sound("dg_regrow", c.x + 0.5, c.y + 0.5, c.z + 0.5);
      this.crumbles.delete(k);
    }
  }

  /** Command. One frame of a spike trap: rattle, spikes up (a hit if someone stands over it), down, rest. */
  stepSpikes(dt, k, s) {
    const g = this.g, w = g.world;
    s.t -= dt;
    if (s.t > 0) return;
    if (s.state === "rattle") {
      if (w.getBlock(s.x, s.y + 1, s.z) === 0) w.setBlock(s.x, s.y + 1, s.z, ID.dg_spikes_old, false);
      g.sound("dg_spikes", s.x + 0.5, s.y + 1, s.z + 0.5);
      const b = g.player.body;
      if (Math.abs(b.x - (s.x + 0.5)) < 0.5 + b.w / 2 && Math.abs(b.z - (s.z + 0.5)) < 0.5 + b.w / 2 && b.y < s.y + 2 && b.y >= s.y + 0.5) g.hurtPlayer(SPIKE_DAMAGE, s.x + 0.5, s.z + 0.5, 0, "dg_spikes");
      s.state = "up"; s.t = SPIKE_UP;
    } else if (s.state === "up") {
      if (w.getBlock(s.x, s.y + 1, s.z) === ID.dg_spikes_old) w.setBlock(s.x, s.y + 1, s.z, 0, false);
      s.state = "rest"; s.t = SPIKE_REARM;
    } else this.spikes.delete(k);
  }
}
