/**
 * The blight at play time (`game.blight`). Rules and limits are blightrules.js; this class plays them on the loaded world.
 *
 * A patch near the player (within `WAKE_REACH`) wakes once: the column of its heart is read. Plain grass or dirt there gets a Blight Heart and a small sick core;
 * a Blight Heart already there is a patch from an earlier visit (its sick columns are counted); Cleansed Stone is a dead patch; anything else (water, sand, a tree, a
 * building) means no patch there. Then every `GROW_EVERY_S` seconds a living patch turns one more column beside its sick ones (chance falls as it fills), within
 * `MAX_RADIUS` of the heart, only plain grass and dirt. A dead patch withers back to grass a few columns per step. Creatures standing on sick soil may catch the
 * plague (`SOIL_INFECT_PER_S`). Online the player who `net.owns` a column changes it, like the meteor chunks, and every change is an ordinary block edit.
 * Use: an Antidote on sick soil clears `CLEANSE_RADIUS`; on the heart it ends the patch (`use`).
 */
import {ID, blocks} from "../blocks.js";
import {allows, worldIdOf} from "../universe/profiles.js";
import {CURE_ITEM, infect} from "./infection.js";
import {canCatch} from "./rules.js";
import {patchesNear, growChance, inReach, MAX_RADIUS, CORE_RADIUS, GROW_EVERY_S, CLEANSE_RADIUS, WITHER_PER_STEP, SOIL_INFECT_PER_S, HEART_SEARCH} from "./blightrules.js";

/** Patches within this many blocks of the player are kept awake (inside the loaded world); the scan for them repeats every `SCAN_EVERY_S` seconds. */
const WAKE_REACH = 48, SCAN_EVERY_S = 2;
/** A patch's heart within this many blocks gives the one-time notice and the spore motes. */
const NOTICE_REACH = 24;
/** Spore mote colour (rgb 0..1), size, life (s) and rise, and how many per scan near a heart. */
const SPORE = {color: [0.55, 0.85, 0.3], size: 0.1, life: 2.2, rise: -0.15, count: 3};
/** Sparkle of a cleansing (rgb 0..1) and particles per cleansed column. */
const CLEAN_SPARK = [0.75, 1, 0.6], SPARKS_PER_COLUMN = 2;
/** The ground that blight may turn (a Blight Heart is placed on one of these too): plain soil, not farmland, sand, snow or the soils of special biomes. */
const SPREADS_ON = () => new Set(["grass", "dirt", "turf_lush", "turf_dry", "turf_cool", "humus", "needle_floor", "peat", "heather"].map(k => ID[k]));
/** Query. Whether a block hangs over the ground without being it: leaves, logs, and plants. */
const isCanopy = id => /(leaves|_log|_wood)$/.test(blocks[id].key) || blocks[id].replaceable;
/** How far down (blocks) the ground is looked for under a canopy of branches. */
const CANOPY_DEPTH = 40;
/** Neighbour steps (x, z) of a column. */
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class Blight {
  /** @param {import("../game.js").Game} game */
  constructor(game) {
    this.g = game; this.patches = new Map(); this.scanAcc = SCAN_EVERY_S; this.spreads = SPREADS_ON();
  }

  /** Query. Whether blight exists in this world at all. */
  enabled() { return allows(worldIdOf(this.g.world), "structure:blight") && !this.g.space.inSpace; }

  /** Command. One frame: scan for patches near the player now and then, grow and wither the awake ones. @param {number} dt */
  update(dt) {
    if (!this.enabled()) return;
    this.scanAcc += dt;
    if (this.scanAcc < SCAN_EVERY_S) return;
    const step = this.scanAcc; this.scanAcc = 0;
    const g = this.g, b = g.player.body;
    for (const spec of patchesNear(g.world.seed, b.x, b.z, WAKE_REACH)) if (!this.patches.has(spec.id)) this.wake(spec);
    for (const p of this.patches.values()) {
      if (p.state === "none" || Math.hypot(p.x - b.x, p.z - b.z) > WAKE_REACH + MAX_RADIUS) continue;
      this.checkHeart(p);
      this.motes(p, b);
      p.acc += step;
      while (p.acc >= GROW_EVERY_S) { p.acc -= GROW_EVERY_S; if (p.state === "alive") this.grow(p); else this.wither(p); }
      this.exposure(p, step);
    }
  }

  /** Query. The ground of a column: {y, id} of the first block under the leaves, logs and plants at the top; null if the column is not loaded or is water. */
  ground(x, z) {
    const w = this.g.world;
    let y = w.topY(x, z);
    if (y < 0) return null;
    for (let depth = 0; depth < CANOPY_DEPTH && isCanopy(w.getBlock(x, y, z)); depth++) y--;
    const id = w.getBlock(x, y, z);
    return blocks[id].liquid ? null : {y, id};
  }

  /** Query. The column nearest to (x, z) within HEART_SEARCH that holds the given block or plain soil: {x, z, ground}. @param {number} x @param {number} z @param {(id: number) => boolean} wants */
  nearest(x, z, wants) {
    let best = null, bestD = Infinity;
    for (let dz = -HEART_SEARCH; dz <= HEART_SEARCH; dz++) for (let dx = -HEART_SEARCH; dx <= HEART_SEARCH; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > HEART_SEARCH || d >= bestD) continue;
      const top = this.ground(x + dx, z + dz);
      if (top && wants(top.id)) { best = {x: x + dx, z: z + dz, ground: top}; bestD = d; }
    }
    return best;
  }

  /**
   * Command. Looks for a patch's heart for the first time (see the file header) and records the patch. A Blight Heart or Cleansed Stone within HEART_SEARCH of the
   * nominal place is the patch from an earlier visit; otherwise the heart goes on the nearest plain soil there, or there is no patch. @param {{id: string, x: number, z: number}} spec
   */
  wake(spec) {
    const g = this.g;
    if (!this.ground(spec.x, spec.z)) return; // not loaded yet: try again at the next scan
    const old = this.nearest(spec.x, spec.z, id => id === ID.pl_heart || id === ID.pl_cleansed), soil = old ?? this.nearest(spec.x, spec.z, id => this.spreads.has(id));
    const p = {...spec, state: "none", acc: 0, cols: [], seen: new Set(), warned: false};
    this.patches.set(spec.id, p);
    if (!soil) return;
    Object.assign(p, {x: soil.x, z: soil.z, y: soil.ground.y});
    if (old) p.state = soil.ground.id === ID.pl_heart ? "alive" : "dead";
    else if (g.net.owns(p.x, p.z)) {
      const above = g.world.getBlock(p.x, p.y + 1, p.z);
      if (above !== 0 && !blocks[above].solid && !blocks[above].liquid) g.sim.set(p.x, p.y + 1, p.z, 0); // litter, flowers or a plant over the heart: it must show
      g.sim.set(p.x, p.y, p.z, ID.pl_heart); p.state = "alive"; this.core(p);
    }
    else p.state = "alive"; // another player owns the column: they place the heart
    this.rescan(p);
  }

  /** Command. Turns the columns of the starting core sick. @param {object} p */
  core(p) {
    for (let dz = -CORE_RADIUS; dz <= CORE_RADIUS; dz++) for (let dx = -CORE_RADIUS; dx <= CORE_RADIUS; dx++) if ((dx || dz) && Math.hypot(dx, dz) <= CORE_RADIUS) this.turn(p, p.x + dx, p.z + dz);
  }

  /** Command. Rebuilds the list of sick columns of a patch by looking at the ground within its radius (columns not loaded are skipped). @param {object} p */
  rescan(p) {
    p.cols = []; p.seen = new Set();
    for (let dz = -MAX_RADIUS; dz <= MAX_RADIUS; dz++) for (let dx = -MAX_RADIUS; dx <= MAX_RADIUS; dx++) {
      const x = p.x + dx, z = p.z + dz, top = inReach(p, x, z) ? this.ground(x, z) : null;
      if (top?.id === ID.pl_blight) { p.cols.push([x, z]); p.seen.add(`${x},${z}`); }
    }
  }

  /** Command. A patch whose heart is gone or cleansed is dead (its soil withers); one that was dead and has a heart again is alive. @param {object} p */
  checkHeart(p) {
    const top = this.ground(p.x, p.z);
    if (!top) return;
    const alive = top.id === ID.pl_heart; // (the heart does not move: it was found or placed at p.x, p.z)
    if (alive && p.state === "dead") { p.state = "alive"; this.rescan(p); }
    else if (!alive && p.state === "alive") { p.state = "dead"; this.rescan(p); }
  }

  /** Command. Turns one ground column sick if it may be (inside the radius, loaded, plain grass or dirt, this player owns it); a plant on it is removed. @returns {boolean} whether it turned */
  turn(p, x, z) {
    const g = this.g;
    if (!inReach(p, x, z) || p.seen.has(`${x},${z}`) || !g.net.owns(x, z)) return false;
    const top = this.ground(x, z);
    if (!top || !this.spreads.has(top.id)) return false;
    if (isCanopy(g.world.getBlock(x, top.y + 1, z)) && blocks[g.world.getBlock(x, top.y + 1, z)].replaceable) g.sim.set(x, top.y + 1, z, 0); // a plant on it dies; leaves and logs above stay
    g.sim.set(x, top.y, z, ID.pl_blight);
    p.cols.push([x, z]); p.seen.add(`${x},${z}`);
    return true;
  }

  /** Command. One growth step: with the chance of `growChance` one sick column spreads to a free neighbour. @param {object} p */
  grow(p) {
    if (Math.random() >= growChance(p.cols.length) || !p.cols.length) return;
    const [x, z] = p.cols[Math.floor(Math.random() * p.cols.length)], [sx, sz] = STEPS[Math.floor(Math.random() * STEPS.length)];
    this.turn(p, x + sx, z + sz);
  }

  /** Command. One step of a dead patch: a few sick columns turn back to grass. @param {object} p */
  wither(p) {
    for (let k = 0; k < WITHER_PER_STEP && p.cols.length; k++) {
      const [x, z] = p.cols.pop(); p.seen.delete(`${x},${z}`);
      this.heal(x, z);
    }
  }

  /** Command. A sick column becomes grass again (when it is still sick; a withering patch only changes columns this player owns, a cleansing hand changes any), with a sparkle. */
  heal(x, z, anywhere = false) {
    const g = this.g, top = this.ground(x, z);
    if (top?.id !== ID.pl_blight || !(anywhere || g.net.owns(x, z))) return false;
    g.sim.set(x, top.y, z, ID.grass);
    for (let k = 0; k < SPARKS_PER_COLUMN; k++) g.particles.add([x + Math.random(), top.y + 1.1, z + Math.random()], [0, 0.8, 0], CLEAN_SPARK, 0.08, 1, -0.1);
    return true;
  }

  /** Command. Spore motes over the heart of a patch near the player, and the one-time notice. */
  motes(p, body) {
    const g = this.g;
    if (p.state !== "alive" || Math.hypot(p.x - body.x, p.z - body.z) > NOTICE_REACH) return;
    if (!p.warned) { p.warned = true; g.say("The ground here is sick. A Plague Cure on the dark heart would end it."); }
    for (let k = 0; k < SPORE.count; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * CORE_RADIUS * 2;
      g.particles.add([p.x + 0.5 + Math.cos(a) * r, p.y + 1.1, p.z + 0.5 + Math.sin(a) * r], [0, 0.5, 0], SPORE.color, SPORE.size, SPORE.life, SPORE.rise);
    }
  }

  /** Command. Gnomes and animals standing on sick soil of the patch may catch the plague (only creatures this player runs). */
  exposure(p, seconds) {
    const g = this.g, mobs = g.mobs;
    if (!p.cols.length) return;
    for (const m of mobs.list) {
      const b = m.body;
      if (m.puppet || !canCatch(m, mobs.time) || !inReach(p, b.x, b.z) || !b.onGround) continue;
      const ground = g.world.getBlock(Math.floor(b.x), Math.floor(b.y) - 1, Math.floor(b.z));
      if (ground === ID.pl_blight && Math.random() < 1 - Math.pow(1 - SOIL_INFECT_PER_S, seconds)) infect(mobs, m, 1);
    }
  }

  /**
   * Command. An Antidote used on sick soil or a heart. On soil: it and the sick soil within `CLEANSE_RADIUS` turn to grass. On the heart: it becomes Cleansed Stone and the
   * patch is dead. Uses up one Antidote (survival). @param {{x:number,y:number,z:number,id:number}} t - the block aimed at @param {{key: string}|null} held
   * @returns {boolean} whether the click was used
   */
  use(t, held) {
    if (!held || held.key !== CURE_ITEM || (t.id !== ID.pl_blight && t.id !== ID.pl_heart)) return false;
    const g = this.g;
    g.mobs.hooks.consumeHeld();
    if (t.id === ID.pl_heart) { g.sim.set(t.x, t.y, t.z, ID.pl_cleansed); g.say("The blight heart is cleansed"); g.sound("mob_gnome_hello", t.x + 0.5, t.y + 1, t.z + 0.5); return true; }
    let n = 0;
    for (let dz = -CLEANSE_RADIUS; dz <= CLEANSE_RADIUS; dz++) for (let dx = -CLEANSE_RADIUS; dx <= CLEANSE_RADIUS; dx++) {
      if (Math.hypot(dx, dz) <= CLEANSE_RADIUS && this.heal(t.x + dx, t.z + dz, true)) n++;
    }
    for (const p of this.patches.values()) { p.cols = p.cols.filter(([x, z]) => { const keep = this.ground(x, z)?.id === ID.pl_blight; if (!keep) p.seen.delete(`${x},${z}`); return keep; }); }
    g.sound("mob_gnome_hello", t.x + 0.5, t.y + 1, t.z + 0.5);
    g.say(n ? `The ground is clean again (${n} columns)` : "The ground is clean again");
    return true;
  }
}
