/**
 * Block simulation: scheduled updates for flowing liquids, falling sand, blocks that need support, temporary planks and
 * growing seedlings. Work is bucketed by tick and capped per frame.
 */
import {blocks, ID, liquidId} from "./blocks.js";
import {buildTree} from "./trees.js";
import {rng} from "./noise.js";
import {columnFromKey} from "./world.js";
import {ripenDelay} from "./gaps/larder/rules.js";
import {addHive, removeHive, growthFactor} from "./work/hives.js";
import {irrigated, soilKeyFor, lightAllows, LIGHT_RETRY} from "./fields/rules.js";
import {stalkStep} from "./giants/growth.js";
import {attachedSupported} from "./support.js";
import {trackHot, forgetHot, coolDelay} from "./meteors/heat.js";

/** Seconds per simulation tick. */
const TICK = 0.05;
/** Block updates processed per frame; the rest wait (a hard frame-time cap so a big lake cannot freeze the game). */
const UPDATES_PER_FRAME = 600;
/** Seconds between liquid spreading steps. */
const FLOW_DELAY = {water: 0.25, lava: 1.1};
/** How much level a liquid loses per block of horizontal travel. */
const FLOW_DECAY = {water: 1, lava: 2};
/** Level of liquid that falls into a cell below it. */
const FALLING_LEVEL = 7;
/** Seconds a falling block waits between steps. */
const FALL_DELAY = 0.08;
/** Seconds of sim time between two flow trickles: a spreading pool murmurs, it does not machine-gun. */
const FLOW_SOUND_GAP = 0.4;
/** Seedling growth time range in seconds. */
const GROW_MIN = 25, GROW_RANGE = 40;
/** Seconds a growth job in an unloaded chunk waits before it looks again, so crops and seedlings go on growing when you come back to them. */
const UNLOADED_RETRY = 10;
/** The slowest crop growth speed (retime): a speed of 0 (a paused clock) would divide by zero, and 1e-6 makes a stage take more than a million times longer, so nothing ripens meanwhile. */
const RATE_FLOOR = 1e-6;
/** A speed that differs from the one now by less than this share (1%) does not re-time the waiting jobs: re-timing rounds each to a tick, so tiny changes would only add rounding. */
const RETIME_TOLERANCE = 0.01;
/** Neighbour offsets: +x, -x, +y, -y, +z, -z. */
const NEIGHBOURS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Indices into NEIGHBOURS of the sides water fills a thin block from: above and the four sides (water does not climb into the cell above it). */
const SOAK_SIDES = [0, 1, 2, 4, 5];

/**
 * Pure function. Whether a sapling of a tree kind can take root on a block: dirt and every grassy ground, and sand for palms.
 *
 * @example canRoot(ID.dirt, "oak") // true
 * @example canRoot(ID.sand, "oak") // false
 * @example canRoot(ID.sand, "palm") // true
 */
export const canRoot = (below, kind) => below === ID.dirt || blocks[below]?.grassy === true || (kind === "palm" && below === ID.sand);

/**
 * Pure function. The block lava turns into where water touches it (the convention Terraria and Minecraft share): a still source cools into
 * dark glass, flowing lava into rubble.
 *
 * @param {number} lavaLevel - 8 for a source, 7..1 flowing
 * @returns {number} block id
 * @example quenchedId(8) === ID.cinder_glass // true
 * @example quenchedId(5) === ID.rubble // true
 */
export const quenchedId = lavaLevel => lavaLevel === 8 ? ID.cinder_glass : ID.rubble;

/**
 * Pure function. Whether a block holds water in its own cell: a waterlogged twin (slab, stair, fence, pane: `wet`), or a plant that stands in
 * water (seaweed, kelp, coral fans: a block with `liquid: "water"` that is not a liquid shape). Taking such a block out leaves a water source behind,
 * never an air pocket in the sea. A plain water cell is not one: removing it (a bucket) really empties the cell.
 *
 * @param {number} id - block id (0 air, -1 unloaded)
 * @returns {boolean}
 * @example holdsWater(ID.kelp) // true
 * @example holdsWater(ID.water_8) // false (it is the water itself)
 * @example holdsWater(ID.stone) // false
 */
export const holdsWater = id => id > 0 && (blocks[id].wet === true || (blocks[id].liquid === "water" && blocks[id].shape !== "liquid"));

export class Sim {
  /**
   * @param {import("./world.js").World} world
   * @param {object} hooks
   * @param {(x:number,y:number,z:number,id:number) => void} hooks.onBreak - a block broke without the player (support lost): drop items, particles
   * @param {(name: string, x: number, y: number, z: number) => void} hooks.sound
   * @param {(x: number, y: number, z: number) => void} hooks.quench - water hardened lava at a cell: the hiss and the puff of steam
   */
  constructor(world, hooks) {
    this.world = world; this.hooks = hooks;
    forgetHot(); // the hot meteorite cells of the last world
    this.time = 0; this.tick = 0; this.acc = 0;
    /** @type {Map<number, Map<string, object>>} due tick -> key -> job */
    this.buckets = new Map();
    this.scheduled = new Map(); // job key -> due tick
    /** Online play: (x, z) -> whether this player runs the simulation there (the nearest player does). Null means everywhere. */
    this.owns = null;
    /** Weather: plants grow this many times faster (1 in dry weather, more in rain). */
    this.growSpeed = 1;
    /** The season clock (seasonclock.js): plants grow this many times faster (below 1 in the fall and winter of a region that follows the clock). */
    this.seasonSpeed = 1;
    /** Frost (farm/fields.js, the Frontier's winter): a crop that is not ripe dies when its next stage is due. */
    this.frost = false;
    /** Cells of crops frost killed and nobody has looked at yet: [x, y, z] (farm/fields.js takes them and clears the list). */
    this.frozen = [];
    this.flowSoundAt = 0; // sim time before which no trickle plays
  }

  /** Command. Queues an update of one block `delay` seconds from now (a block queued twice runs once, earlier wins). */
  schedule(x, y, z, delay = TICK, kind = "update") {
    if (this.owns && !this.owns(x, z)) return; // online: the nearest player runs the simulation, and its block changes reach the others
    const key = `${kind}:${x},${y},${z}`;
    const due = this.tick + Math.max(1, Math.round((kind === "grow" ? delay / (this.growSpeed * this.seasonSpeed) : delay) / TICK));
    const queued = this.scheduled.get(key);
    if (queued !== undefined && (kind !== "grow" || queued <= due)) return; // queued twice runs once; a growth job moves up when watering makes it sooner (gaps/larder/)
    if (queued !== undefined) this.buckets.get(queued)?.delete(key);
    this.scheduled.set(key, due);
    if (!this.buckets.has(due)) this.buckets.set(due, new Map());
    this.buckets.get(due).set(key, {x, y, z, kind});
  }

  /**
   * Query. The soil key under a cell for growth speed: the block's own key, or "tilled_wet" for crop soil a ditch or pond reaches (fields/rules.js). Null where
   * the block is not loaded.
   */
  soilKeyUnder(x, y, z) {
    const below = blocks[this.world.getBlock(x, y - 1, z)]?.key ?? null;
    if (below !== "tilled") return below;
    const waterAt = (wx, wy, wz) => { const b = blocks[this.world.getBlock(wx, wy, wz)]; return b?.liquid === "water" || b?.wet === true; };
    return soilKeyFor(below, irrigated(waterAt, x, y - 1, z));
  }

  /** Command. Queues the next stage of a growing crop (or the drying of wet soil) at a cell, as `set` does for a block it places. Does nothing for any other block. */
  queueRipen(x, y, z) {
    const def = blocks[this.world.getBlock(x, y, z)];
    if (def?.ripens) this.schedule(x, y, z, ripenDelay(def, this.soilKeyUnder(x, y, z), Math.random()) * growthFactor(x, z), "grow");
  }

  /**
   * Command. Changes the season growth speed (`seasonSpeed`) and re-times every growth job waiting now: a job keeps the same share of its wait left, so a clock that
   * runs faster or stops (the Frontier's, farm/fields.js) carries crops that are already growing. Growth cannot stop altogether: a speed below RATE_FLOOR is RATE_FLOOR.
   *
   * @param {number} speed - crop growth speed, 1 is a stage taking the seconds of its rules
   */
  retime(speed) {
    const next = Math.max(RATE_FLOOR, speed), stretch = this.seasonSpeed / next;
    if (Math.abs(stretch - 1) <= RETIME_TOLERANCE) return;
    this.seasonSpeed = next;
    const moves = []; // collected first: a job may land in the bucket being read
    for (const [due, jobs] of this.buckets) for (const [key, job] of jobs) if (job.kind === "grow") moves.push([due, key, job]);
    for (const [due, key, job] of moves) {
      const at = this.tick + Math.max(1, Math.round((due - this.tick) * stretch));
      this.buckets.get(due).delete(key);
      if (!this.buckets.get(due).size) this.buckets.delete(due);
      this.scheduled.set(key, at);
      if (!this.buckets.has(at)) this.buckets.set(at, new Map());
      this.buckets.get(at).set(key, job);
    }
  }

  /** Command. Frost now: every crop that is not ripe and has a growth job waiting dies this moment (the first night of the Frontier's winter, farm/fields.js). */
  frostSweep() {
    const cells = [];
    for (const jobs of this.buckets.values()) for (const job of jobs.values()) if (job.kind === "grow") cells.push(job);
    for (const {x, y, z} of cells) if (this.frostKills(this.world.getBlock(x, y, z))) this.grow(x, y, z);
  }

  /** Query. Whether frost kills this block: a crop that is not ripe (it has a next stage; wet soil also has one and is not a crop). */
  frostKills(id) { return this.frost && id > 0 && Boolean(blocks[id].ripens) && blocks[id].key.startsWith("crop_"); }

  /** Command. Queues updates for a block and its six neighbours (after a change there). */
  notify(x, y, z) {
    this.schedule(x, y, z);
    for (const [dx, dy, dz] of NEIGHBOURS) this.schedule(x + dx, y + dy, z + dz);
  }

  /** Command. Registers things that must keep running after a world load: seedlings and temporary planks found in the saved edits. */
  registerFromEdits(edits) {
    for (const [key, cells] of edits) {
      const [cx, cz] = columnFromKey(key);
      for (const [index, id] of cells) {
        const x = cx * 16 + (index & 15), z = cz * 16 + ((index >> 4) & 15), y = index >> 8;
        if (blocks[id].hive) addHive(x, z);
        if (id === ID.sprout_a || blocks[id].grows) this.schedule(x, y, z, GROW_MIN + Math.random() * GROW_RANGE, "grow");
        else if (blocks[id].ripens) this.schedule(x, y, z, ripenDelay(blocks[id], this.soilKeyUnder(x, y, z), Math.random()), "grow"); // crops and wet soil (gaps/larder/)
        else if (blocks[id].decays) this.schedule(x, y, z, 5 + Math.random() * 15, "decay");
        else if (blocks[id].cools) this.heat(x, y, z, id);
      }
    }
  }

  /** Command. Runs due jobs (capped). Call every frame with the frame time. */
  update(dt) {
    this.acc += dt;
    let budget = UPDATES_PER_FRAME;
    while (this.acc >= TICK) {
      this.acc -= TICK; this.tick++;
      const bucket = this.buckets.get(this.tick);
      if (!bucket) continue;
      this.buckets.delete(this.tick);
      for (const [key, job] of bucket) {
        this.scheduled.delete(key);
        if (budget-- <= 0) { this.schedule(job.x, job.y, job.z, TICK, job.kind); continue; }
        this.run(job);
      }
    }
  }

  /** Command. Runs one job. */
  run({x, y, z, kind}) {
    const id = this.world.getBlock(x, y, z);
    if (id < 0) { if (kind === "grow" || kind === "cool") this.schedule(x, y, z, UNLOADED_RETRY, kind); return; } // an unloaded cell waits for its chunk
    if (kind === "grow") { this.grow(x, y, z); return; }
    if (kind === "cool") { if (id > 0 && blocks[id].cools) this.cool(x, y, z, id); return; }
    if (kind === "decay") { if (id > 0 && blocks[id].decays) { this.set(x, y, z, 0); if (id === ID.glimmer_plank) this.hooks.sound("glimmer_zap", x, y, z); } return; }
    if (id === 0) return;
    const d = blocks[id];
    if (d.cools && this.touchesWater(x, y, z)) { this.cool(x, y, z, id); this.hooks.quench(x, y, z); return; } // hot rock beside water cools at once, with a hiss
    if (d.liquid) { this.flow(x, y, z, id, d); if (!d.wet) return; } // a waterlogged block also flows (it is a water source) and then still needs its support
    else if (d.wetId !== undefined && !d.solid && this.touchesWaterSource(x, y, z)) { // a thin block you walk through (torch, ladder, sign, rope) fills when a water source is above or beside it
      this.set(x, y, z, d.wetId);
      this.schedule(x, y, z, FLOW_DELAY.water);
      return;
    }
    if (d.fall && this.canFallInto(x, y - 1, z)) { this.fall(x, y, z, id); return; }
    if (d.attached && !this.supported(x, y, z, d)) {
      this.set(x, y, z, 0);
      this.hooks.onBreak(x, y, z, id);
      for (const [py, pid] of this.formationBelow(x, y, z, d)) { this.set(x, py, z, 0); this.hooks.onBreak(x, py, z, pid); } // the rest of the stack goes with it, in the same tick
    }
  }

  /**
   * Query. The pieces of a stalactite, stalagmite, icicle or ice spike stack that hung from (or stood on) a piece that just lost its hold: every following piece of the
   * same chain, away from the support. They lose their hold with it, so they all fall together instead of one piece per tick (a stack that vanished from the root
   * down to the tip looked like it broke backwards).
   *
   * @param {number} x
   * @param {number} y - the cell of the piece that fell
   * @param {number} z
   * @param {object} d - its block definition
   * @returns {Array<[number, number]>} [y, block id] of each piece, nearest first; empty for a block that is not a formation piece
   */
  formationBelow(x, y, z, d) {
    const out = [], step = d.attached === "ceiling" ? -1 : 1;
    if (!d.chain) return out;
    for (let py = y + step; ; py += step) {
      const pid = this.world.getBlock(x, py, z);
      if (!(pid > 0 && blocks[pid].chain === d.chain)) return out;
      out.push([py, pid]);
    }
  }

  /** Command. Sets a block and queues the neighbours. Air over a block that holds water (holdsWater: kelp, a waterlogged slab) becomes a water source, so no air pocket opens in the sea. */
  set(x, y, z, id) {
    if (id === 0 && holdsWater(this.world.getBlock(x, y, z))) id = ID.water_8;
    const old = this.world.setBlock(x, y, z, id);
    if (old === -1) return old;
    if (blocks[old]?.hive) removeHive(x, z);
    if (blocks[id].hive) addHive(x, z); // hives speed up the crops near them (work/hives.js)
    this.notify(x, y, z);
    if (blocks[id].decays) this.schedule(x, y, z, blocks[id].decays, "decay");
    if (blocks[id].cools) this.heat(x, y, z, id);
    if (id === ID.sprout_a || blocks[id].grows) this.schedule(x, y, z, GROW_MIN + Math.random() * GROW_RANGE, "grow");
    if (blocks[id].ripens) this.schedule(x, y, z, ripenDelay(blocks[id], this.soilKeyUnder(x, y, z), Math.random()) * growthFactor(x, z), "grow"); // a crop's next stage, quicker on wet soil; wet soil drying (gaps/larder/)
    return old;
  }

  /**
   * Query. Whether a water source (a full water cell, a waterlogged block, a water plant) lies above a cell or beside it. Only sources count, never flowing
   * water, so a trickle cannot make a source (a waterlogged block spreads water as a source does).
   */
  touchesWaterSource(x, y, z) {
    for (const k of SOAK_SIDES) {
      const [dx, dy, dz] = NEIGHBOURS[k], nid = this.world.getBlock(x + dx, y + dy, z + dz);
      if (nid > 0 && blocks[nid].liquid === "water" && blocks[nid].level === 8) return true;
    }
    return false;
  }

  /** Command. A hot block (`cools`: a Hot Meteorite) starts its cooling clock and is remembered for its glow and warning (meteors/heat.js). */
  heat(x, y, z, id) {
    trackHot(x, y, z);
    this.schedule(x, y, z, coolDelay(blocks[id].cools.in, Math.random()), "cool");
  }

  /** Command. A hot block turns into the block it cools into (`cools.to`). */
  cool(x, y, z, id) { this.set(x, y, z, ID[blocks[id].cools.to]); }

  /** Query. Whether any of the six neighbours of a cell is water of any level (a source or a flow). */
  touchesWater(x, y, z) {
    for (const [dx, dy, dz] of NEIGHBOURS) { const nid = this.world.getBlock(x + dx, y + dy, z + dz); if (nid > 0 && blocks[nid].liquid === "water") return true; }
    return false;
  }

  /** Query. Whether a cell can be entered by a falling block or flowing liquid (air, plants, thin liquids). */
  canFallInto(x, y, z) {
    const id = this.world.getBlock(x, y, z);
    if (id < 0) return false;
    return id === 0 || blocks[id].replaceable;
  }

  /** Command. Moves a falling block one cell down; when it can go no further it has landed (hooks.landed). */
  fall(x, y, z, id) {
    this.set(x, y, z, 0);
    this.set(x, y - 1, z, id);
    this.schedule(x, y - 1, z, FALL_DELAY);
    if (!this.canFallInto(x, y - 2, z)) this.hooks.landed(x, y - 1, z, id);
  }

  /** Query. Whether an attached block still has what it hangs on or stands on. */
  supported(x, y, z, d) { return attachedSupported(this.world, x, y, z, d); }

  /* ---------- liquids ---------- */

  /** Command. Water moved into a new cell: a trickle, at most one per FLOW_SOUND_GAP seconds of sim time (lava is silent). */
  flowSound(x, y, z, kind) {
    const now = this.tick * TICK;
    if (kind !== "water" || now < this.flowSoundAt) return;
    this.flowSoundAt = now + FLOW_SOUND_GAP;
    this.hooks.sound("water_trickle", x + 0.5, y + 0.5, z + 0.5);
  }

  /** Command. One step of a liquid cell: settle (feed or drain), fall, spread, react with the other liquid. */
  flow(x, y, z, id, d) {
    const kind = d.liquid, level = d.level;
    const other = kind === "water" ? "lava" : "water";
    // meeting the other liquid: the lava hardens (whichever of the two moved), a source to cinder glass and flowing lava to rubble
    for (const [dx, dy, dz] of NEIGHBOURS) {
      const nid = this.world.getBlock(x + dx, y + dy, z + dz);
      if (nid > 0 && blocks[nid].liquid === other) {
        if (kind === "lava") { this.quench(x, y, z, level); return; }
        this.quench(x + dx, y + dy, z + dz, blocks[nid].level);
      }
    }
    // feed from above and sideways
    let feed = 0;
    const above = this.world.getBlock(x, y + 1, z);
    if (above > 0 && blocks[above].liquid === kind) feed = 7;
    for (const [dx, , dz] of [NEIGHBOURS[0], NEIGHBOURS[1], NEIGHBOURS[4], NEIGHBOURS[5]]) {
      const nid = this.world.getBlock(x + dx, y, z + dz);
      if (nid > 0 && blocks[nid].liquid === kind) {
        const nb = this.world.getBlock(x + dx, y - 1, z + dz);
        const nSupported = blocks[nid].level === 8 || (nb >= 0 && !(nb === 0 || blocks[nb].replaceable));
        if (nSupported) feed = Math.max(feed, blocks[nid].level - FLOW_DECAY[kind]);
      }
    }
    // water makes a new source between two sources over solid ground
    if (kind === "water" && level < 8) {
      let sources = 0;
      for (const [dx, , dz] of [NEIGHBOURS[0], NEIGHBOURS[1], NEIGHBOURS[4], NEIGHBOURS[5]]) { const nid = this.world.getBlock(x + dx, y, z + dz); if (nid === ID.water_8) sources++; }
      const below = this.world.getBlock(x, y - 1, z);
      if (sources >= 2 && below > 0 && !blocks[below].replaceable) { this.set(x, y, z, ID.water_8); return; }
    }
    if (level < 8 && feed < level) {
      this.set(x, y, z, liquidId(kind, feed));
      return;
    }
    // fall: into air, into plants, or into a thinner column of the same liquid. Full same-liquid below does not count (it would refill forever).
    const below = this.world.getBlock(x, y - 1, z);
    const belowIsLiquid = below > 0 && blocks[below].liquid !== null;
    const canEnter = below === 0 || (below > 0 && !belowIsLiquid && blocks[below].replaceable) || this.isLowerLiquid(x, y - 1, z, kind, FALLING_LEVEL);
    if (canEnter) {
      if (below > 0 && !belowIsLiquid) this.hooks.onBreak(x, y - 1, z, below);
      this.set(x, y - 1, z, liquidId(kind, FALLING_LEVEL));
      this.flowSound(x, y - 1, z, kind);
      this.schedule(x, y - 1, z, FLOW_DELAY[kind], "update");
      return;
    }
    // liquid over the same liquid only flows down: no fan over a waterfall or a pool surface
    if (below > 0 && blocks[below].liquid === kind) return;
    // spread
    const out = level - FLOW_DECAY[kind];
    if (out < 1) return;
    for (const [dx, , dz] of [NEIGHBOURS[0], NEIGHBOURS[1], NEIGHBOURS[4], NEIGHBOURS[5]]) {
      const nid = this.world.getBlock(x + dx, y, z + dz);
      if (nid < 0) continue;
      if (nid === 0 || (blocks[nid].replaceable && blocks[nid].liquid === null) || (blocks[nid].liquid === kind && blocks[nid].level < out)) {
        if (nid > 0 && blocks[nid].liquid === null) this.hooks.onBreak(x + dx, y, z + dz, nid);
        this.set(x + dx, y, z + dz, liquidId(kind, out));
        this.flowSound(x + dx, y, z + dz, kind);
        this.schedule(x + dx, y, z + dz, FLOW_DELAY[kind]);
      }
    }
  }

  /** Command. Water touched lava at a cell of the given lava level: it hardens (quenchedId), hisses and steams. */
  quench(x, y, z, lavaLevel) {
    this.set(x, y, z, quenchedId(lavaLevel));
    this.hooks.quench(x, y, z);
  }

  /** Query. Whether a cell holds the same liquid at a level below `than`. */
  isLowerLiquid(x, y, z, kind, than) {
    const id = this.world.getBlock(x, y, z);
    return id > 0 && blocks[id].liquid === kind && blocks[id].level < than;
  }

  /* ---------- growth ---------- */

  /** Command. A seedling becomes a young sprout and then a tree if there is room above; a sapling block (its `grows` names the tree kind) becomes that tree. */
  grow(x, y, z) {
    const id = this.world.getBlock(x, y, z);
    if (this.frostKills(id)) { this.set(x, y, z, ID.dry_brush); this.frozen.push([x, y, z]); return; } // the crop dies and stands as dry brush (farm/fields.js clears it later)
    if (blocks[id]?.ripens) {
      if (blocks[id].key.startsWith("crop_") && !lightAllows(this.world.getLight(x, y, z))) { this.schedule(x, y, z, LIGHT_RETRY, "grow"); return; } // a crop does not grow in the dark: it looks again later
      this.set(x, y, z, ID[blocks[id].ripens]); if (blocks[id].stalk) stalkStep(this, x, y, z); // a crop's next stage, or wet soil drying (gaps/larder/)
      return;
    }
    if (id === ID.sprout_a) { this.set(x, y, z, ID.sprout_b); this.schedule(x, y, z, GROW_MIN + Math.random() * GROW_RANGE, "grow"); return; }
    const kind = id === ID.sprout_b ? "oak" : blocks[id]?.grows;
    if (!kind || !canRoot(this.world.getBlock(x, y - 1, z), kind)) return;
    const rnd = rng((x * 73856093) ^ (y * 19349663) ^ (z * 83492791));
    const cells = buildTree(kind, rnd, {tint: rnd(), autumn: 0, open: false});
    for (const [dx, dy, dz, tid, leaf] of cells) {
      const here = this.world.getBlock(x + dx, y + dy, z + dz);
      if (here < 0) continue;
      if (here === 0 || blocks[here].replaceable || (!leaf && blocks[here].leaf)) this.set(x + dx, y + dy, z + dz, tid);
    }
    this.hooks.sound("place_leaves", x, y, z);
  }
}
