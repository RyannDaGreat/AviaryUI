/**
 * The light network: every part in the world, the beams of every source, the light that reached each part and the machine
 * ticks. State is integer and advances on whole ticks (TICK_HZ); frames only read it. A source's beams are retraced only when
 * a cell they depend on changes (a block, a part turned, a column loaded), and a source that has not been retraced for
 * FREEZE_TICKS is "frozen": its ribbons are baked and its light is in the volume once. A block change in its path thaws it.
 *
 * Moving a mirror changes a part record, never a chunk: no block id changes, so nothing is remeshed.
 */
import {blocks} from "../blocks.js";
import {MAX_Y} from "../constants.js";
import {
  BIN_COUNT, FREEZE_TICKS, POWER_MIN, TICK_HZ,
} from "./constants.js";
import {CELL_CLEAR, CELL_PART, CELL_SOLID, CELL_UNKNOWN, binsTotal, cellKey, newBins, traceSource} from "./beam.js";
import {PARTS, nextFacing, placeFacing} from "./parts.js";
import {solveKinetics} from "./kinetics.js";

/** Whether a block stops beams: opaque blocks and solid blocks that are not see-through (glass, leaves, thin bars and posts let a beam pass). */
const stopsBeam = def => def.opaque || (def.solid && !def.leaf && def.alpha !== "blend" && def.alpha !== "cutout" && def.shape !== "fence" && def.shape !== "cross" && !def.part);
const BEAM_BLOCK = Uint8Array.from(blocks, def => (def.id !== 0 && stopsBeam(def) ? 1 : 0));
const PART_OF_BLOCK = blocks.map(def => def.part ?? null);
/** Water level by block id: 8 a source, 7..1 flowing, 0 anything else (water wheels read it, power.js). */
const WATER_LEVEL = Uint8Array.from(blocks, def => (def.liquid === "water" ? def.level : 0));
/** Wind the sails feel when nothing tells them (tests): calm. */
const CALM = {x: 1, z: 0, strength: 0};
/** Most ticks one frame may run (a long stall must not make the game spend seconds catching up). */
const MAX_TICKS_PER_FRAME = 4;
const TICK_SECONDS = 1 / TICK_HZ;
/** Column key used by the tracer's `unknown` set and by `onColumnReady`. */
const columnKey = (cx, cz) => cx * 65536 + cz;

/** Pure function. The same axle as a compass facing, folded onto the facings shafts take (2 for x, 0 for z). @example axleFold(6) // 2 */
const axleFold = facing => (facing === 4 ? 0 : facing === 6 ? 2 : facing);

/** Pure function. The trace of a source that sends no light: no beams, no hits, depends on nothing but its own cell. @example noTrace().polylines.length // 0 */
const noTrace = () => ({polylines: [], hits: new Map(), cells: new Set(), unknown: new Set()});

/**
 * One source and what it makes. `polylines` and `hits` come from `traceSource`; `watch` is every cell the result depends on.
 * @typedef {object} SourceTrace
 */

export class LightNet {
  /**
   * @param {{getBlock: (x: number, y: number, z: number) => number}} world - block lookup (-1 for unloaded)
   */
  constructor(world) {
    this.world = world;
    /** @type {Map<number, object>} cell key -> part {kind, x, y, z, key, facing, a, b, pa} */
    this.parts = new Map();
    /** @type {Map<number, SourceTrace>} cell key of the source part -> its trace */
    this.sources = new Map();
    this.watch = new Map();
    this.unknownIndex = new Map();
    this.machines = new Set();
    /** Parts of kinds with a `kin` descriptor (shafts, cogs, machines, rotors) and the speed of each after the last solve. */
    this.kinParts = new Set();
    /** @type {Map<number, {speed: number, jam: boolean, factor: number}>} */
    this.kinetic = new Map();
    /** What machines need from the game: item names are keys, never ids. Replaced by the Light facade; the defaults suit tests. */
    this.dropped = [];
    this.hooks = {hasItem: () => true, drop: (key, n, x, y, z) => this.dropped.push({key, n, x, y, z}), colorOf: () => "#c8b090", wind: () => CALM};
    this.dirty = new Set();
    /** @type {Map<number, {part: object, inBins: Int32Array, inTotal: number, out: number}>} */
    this.readings = new Map();
    this.tickCount = 0;
    this.acc = 0;
    /** Bumped when the live or the frozen set of ribbons changed (the renderers rebuild on a change). */
    this.liveVersion = 0;
    this.frozenVersion = 0;
    /** Bumped on any change to parts (the part views refresh). */
    this.partsVersion = 0;
    this.inspected = new Set();
    this.stamps = new Map();
    this.look = () => ({look8: 0, pitch: 0});
    this.stats = {retraces: 0, traceMs: 0, ticks: 0};
    this.env = {
      cellKind: (x, y, z) => this.cellKind(x, y, z),
      partAt: (x, y, z) => this.parts.get(cellKey(x, y, z)),
      respond: (part, dir, bins) => PARTS.get(part.kind).respond(part, dir, bins, this),
    };
  }

  /* ---------------------------------------------------------------- the grid the tracer sees */

  /** Query. What a beam finds in a cell: CELL_PART for registered parts, CELL_SOLID for stopping blocks, CELL_UNKNOWN in unloaded columns. */
  cellKind(x, y, z) {
    if (y < this.world.minY) return CELL_SOLID;
    if (y >= MAX_Y) return CELL_CLEAR;
    if (this.parts.has(cellKey(x, y, z))) return CELL_PART;
    const id = this.world.getBlock(x, y, z);
    if (id < 0) return CELL_UNKNOWN;
    return BEAM_BLOCK[id] ? CELL_SOLID : CELL_CLEAR;
  }

  /** Query. Whether a machine may move into a cell: air or a plant, and no part. */
  cellOpen(x, y, z) {
    if (y < this.world.minY || y >= MAX_Y || this.parts.has(cellKey(x, y, z))) return false;
    const id = this.world.getBlock(x, y, z);
    return id === 0 || (id > 0 && blocks[id].replaceable);
  }

  /** Query. Water level of a cell: 8 a source, 7..1 flowing, 0 no water or not loaded. */
  waterLevel(x, y, z) {
    const id = this.world.getBlock(x, y, z);
    return id > 0 ? WATER_LEVEL[id] : 0;
  }

  /** Query. Free cells straight above (x, y, z), counted up to the first blocked cell or `max` (how far a lift looks ahead). */
  freeAbove(x, y, z, max) {
    let n = 0;
    while (n < max && this.cellOpen(x, y + 1 + n, z)) n++;
    return n;
  }

  /* ---------------------------------------------------------------- parts */

  /** Query. The part in a cell, or undefined. */
  partAt(x, y, z) { return this.parts.get(cellKey(x, y, z)); }

  /**
   * Command. Adds a part (or replaces the one in that cell) and wakes the beams that cross it.
   *
   * @param {string} kind - a PARTS key
   * @param {number} x @param {number} y @param {number} z
   * @param {number} [facing]
   * @param {number} [a] @param {number} [b] - integer states
   * @returns {object} the part
   */
  addPart(kind, x, y, z, facing = PARTS.get(kind).faces[0], a = 0, b = 0) {
    const spec = PARTS.get(kind);
    if (!spec) throw new Error(`unknown part kind ${kind}`);
    const key = cellKey(x, y, z), old = this.parts.get(key);
    if (old) this.dropPart(old);
    const part = {kind, x, y, z, key, facing, a, b, pa: a};
    this.parts.set(key, part);
    if (spec.tick) this.machines.add(part);
    if (spec.kin) this.kinParts.add(part);
    if (spec.source) this.sources.set(key, {key, part, polylines: [], hits: new Map(), cells: new Set(), unknown: new Set(), frozen: false, lastTrace: this.tickCount, keepLive: false});
    if (spec.source) this.dirty.add(key);
    this.invalidateCell(key);
    this.partsVersion++;
    return part;
  }

  /**
   * Command. A part record from world generation (a find's machine, see light/worldparts.js): gives the part that its column registered the
   * facing and starting contents the generator meant. Only once, and only for a part nobody has turned or saved yet (`fresh`), so a reload
   * never undoes what a player did.
   *
   * @param {string} kind @param {number} x @param {number} y @param {number} z
   * @param {number} facing - world facing; an axle facing the other way round (6 for 2) is folded onto the kind's list
   * @param {object} [extra] - more part fields (machine buffers)
   * @throws {Error} when the facing is not one the kind can take
   */
  adopt(kind, x, y, z, facing, extra) {
    const part = this.parts.get(cellKey(x, y, z)), spec = PARTS.get(kind);
    if (!part || part.kind !== kind || !part.fresh) return;
    const face = spec.faces.length === 1 ? spec.faces[0] : spec.faces.includes(facing) ? facing : axleFold(facing); // a part with one facing (a chute) takes it
    if (!spec.faces.includes(face)) throw new Error(`light: part ${kind} cannot face ${facing}`);
    delete part.fresh;
    part.facing = face;
    if (extra) Object.assign(part, structuredClone(extra));
    this.invalidateCell(part.key);
    this.partsVersion++;
  }

  /** Command. Removes a part and wakes the beams that crossed it. */
  removePart(x, y, z) {
    const part = this.parts.get(cellKey(x, y, z));
    if (!part) return;
    this.dropPart(part);
    this.invalidateCell(part.key);
    this.partsVersion++;
  }

  /** Command. Forgets a part's records without waking anything (the callers do). */
  dropPart(part) {
    this.parts.delete(part.key);
    this.machines.delete(part);
    this.kinParts.delete(part);
    this.inspected.delete(part.key);
    const src = this.sources.get(part.key);
    if (src) { this.unwatch(src); this.sources.delete(part.key); this.dirty.delete(part.key); this.liveVersion++; this.frozenVersion++; this.readingsDirty = true; }
  }

  /** Command. Turns a part by one step (or back with `reverse`); shutters step through their modes. Returns true when something changed. */
  rotate(part, reverse = false) {
    const spec = PARTS.get(part.kind);
    delete part.fresh; // turned by a player: world generation's record no longer applies
    if (spec.use) spec.use(part, reverse);
    else if (spec.faces.length > 1) part.facing = nextFacing(spec.faces, part.facing, (spec.turnStep?.(part) ?? 1) * (reverse ? -1 : 1));
    else return false;
    this.invalidateCell(part.key);
    this.partsVersion++;
    return true;
  }

  /** Command. A rotor turns the part standing on it by `delta` facing steps. */
  turnMount(rotor, delta) {
    const part = this.parts.get(cellKey(rotor.x, rotor.y + 1, rotor.z));
    if (!part) return;
    const faces = PARTS.get(part.kind).faces;
    if (faces.length < 2) return;
    part.facing = nextFacing(faces, part.facing, delta);
    this.invalidateCell(part.key);
  }

  /** Query. Whether the part stands on a rotor that is turning. */
  mountMoving(part) {
    const below = this.parts.get(cellKey(part.x, part.y - 1, part.z));
    return !!below && below.kind === "rotor" && this.power(below) >= POWER_MIN;
  }

  /* ---------------------------------------------------------------- tracing */

  /** Command. Marks every source whose beams depend on a cell as needing a retrace. */
  invalidateCell(key) {
    const set = this.watch.get(key);
    if (set) for (const sk of set) this.dirty.add(sk);
  }

  /** Command. Block change hook (World `block` event): parts follow their blocks, beams through the cell retrace. */
  onBlock(x, y, z, oldId, newId) {
    const wasPart = PART_OF_BLOCK[oldId], isPart = PART_OF_BLOCK[newId];
    if (wasPart && wasPart !== isPart) this.removePart(x, y, z);
    if (isPart && !this.parts.has(cellKey(x, y, z))) {
      const {look8, pitch} = this.look();
      this.addPart(isPart, x, y, z, placeFacing(PARTS.get(isPart), look8, pitch));
    }
    this.invalidateCell(cellKey(x, y, z));
  }

  /** Command. A column finished loading: registers part blocks nobody registered, drops registered parts whose block is gone, retraces beams that passed through it unloaded. */
  onColumnReady(col) {
    const ck = columnKey(col.cx, col.cz);
    const x0 = col.cx * 16, z0 = col.cz * 16;
    col.forEachWhere(PART_OF_BLOCK, (id, lx, y, lz) => {
      const x = x0 + lx, z = z0 + lz, key = cellKey(x, y, z);
      if (!this.parts.has(key)) this.addPart(PART_OF_BLOCK[id], x, y, z).fresh = true; // `adopt` may still give it the facing world generation meant
    });
    for (const part of [...this.parts.values()]) {
      if (part.x >> 4 !== col.cx || part.z >> 4 !== col.cz) continue;
      if (PART_OF_BLOCK[this.world.getBlock(part.x, part.y, part.z)] !== part.kind) { this.dropPart(part); this.invalidateCell(part.key); this.partsVersion++; }
    }
    const waiting = this.unknownIndex.get(ck);
    if (waiting) for (const sk of waiting) this.dirty.add(sk);
  }

  /** Command. Forgets what a source depends on. */
  unwatch(src) {
    for (const c of src.cells) { const s = this.watch.get(c); if (s) { s.delete(src.key); if (!s.size) this.watch.delete(c); } }
    for (const c of src.unknown) { const s = this.unknownIndex.get(c); if (s) { s.delete(src.key); if (!s.size) this.unknownIndex.delete(c); } }
  }

  /** Command. Traces one source and stores the result. */
  retrace(src) {
    const part = src.part, spec = PARTS.get(part.kind);
    const t0 = performance.now();
    const bins = spec.source(part);
    const res = binsTotal(bins) > 0 ? traceSource(this.env, part.x, part.y, part.z, part.facing, bins) : noTrace(); // a source that is switched off (signals/) sends nothing
    this.unwatch(src);
    src.polylines = res.polylines; src.hits = res.hits; src.cells = res.cells; src.unknown = res.unknown;
    src.cells.add(src.key);
    for (const c of src.cells) { let s = this.watch.get(c); if (!s) this.watch.set(c, s = new Set()); s.add(src.key); }
    for (const c of src.unknown) { let s = this.unknownIndex.get(c); if (!s) this.unknownIndex.set(c, s = new Set()); s.add(src.key); }
    if (src.frozen) this.frozenVersion++;
    src.frozen = false; src.lastTrace = this.tickCount;
    this.liveVersion++;
    this.readingsDirty = true;
    this.stats.retraces++; this.stats.traceMs += performance.now() - t0;
  }

  /** Command. Retraces every dirty source. */
  flush() {
    if (this.dirty.size) {
      const keys = [...this.dirty];
      this.dirty.clear();
      for (const k of keys) { const src = this.sources.get(k); if (src) this.retrace(src); }
    }
    if (this.readingsDirty) this.rebuildReadings();
  }

  /** Command. Sums what every source's beams delivered to each part. */
  rebuildReadings() {
    this.readingsDirty = false;
    const readings = new Map();
    const entry = part => { let r = readings.get(part.key); if (!r) readings.set(part.key, r = {part, inBins: newBins(), inTotal: 0, out: 0}); return r; };
    for (const src of this.sources.values()) {
      entry(src.part).out += binsTotal(PARTS.get(src.part.kind).source(src.part));
      for (const [, hit] of src.hits) {
        const r = entry(hit.part);
        for (let i = 0; i < BIN_COUNT; i++) r.inBins[i] += hit.inBins[i];
        r.out += hit.out;
      }
    }
    for (const r of readings.values()) r.inTotal = binsTotal(r.inBins);
    this.readings = readings;
  }

  /* ---------------------------------------------------------------- ticks */

  /** Query. Milli-lumens that reached a part at the last trace. */
  power(part) { return this.readings.get(part.key)?.inTotal ?? 0; }

  /** Command. One simulation tick: machines, retraces, freezing. */
  tick() {
    this.tickCount++; this.stats.ticks++;
    this.kinetic = solveKinetics(this.kinParts, (x, y, z) => this.parts.get(cellKey(x, y, z)), kind => PARTS.get(kind).kin, part => this.power(part));
    for (const part of this.machines) {
      part.pa = part.a;
      if (PARTS.get(part.kind).tick(part, this.power(part), this)) this.invalidateCell(part.key);
    }
    this.flush();
    for (const src of this.sources.values()) {
      if (src.frozen) continue;
      const hold = this.keepsLive(src);
      if (hold) src.lastTrace = this.tickCount;
      else if (this.tickCount - src.lastTrace >= FREEZE_TICKS) { src.frozen = true; this.frozenVersion++; this.liveVersion++; }
    }
  }

  /** Query. Signed speed (rpm) of a kinetic part, 0 when it is in no powered network. */
  speedOf(part) { return this.kinetic.get(part.key)?.speed ?? 0; }

  /** Query. Whether a source's beams cross a part that keeps moving by itself. */
  keepsLive(src) {
    for (const hit of src.hits.values()) if (PARTS.get(hit.part.kind).moving?.(hit.part, this)) return true;
    return PARTS.get(src.part.kind).moving?.(src.part, this) ?? false;
  }

  /**
   * Command. Advances by a frame's time in whole ticks.
   * @param {number} dt - seconds
   */
  update(dt) {
    this.acc += dt;
    let n = 0;
    while (this.acc >= TICK_SECONDS && n < MAX_TICKS_PER_FRAME) { this.acc -= TICK_SECONDS; this.tick(); n++; }
    if (this.acc > TICK_SECONDS) this.acc = TICK_SECONDS; // the rest of a long stall is dropped, not replayed
  }

  /** Query. Fraction of a tick elapsed (0..1), for drawing machine motion between ticks. */
  get alpha() { return this.acc / TICK_SECONDS; }

  /** Query. Frozen or live sources. */
  sourcesWhere(frozen) { return [...this.sources.values()].filter(s => s.frozen === frozen); }

  /** Query. Counts for the debug line and the benchmark. */
  counts() {
    let live = 0, frozen = 0;
    for (const src of this.sources.values()) { if (src.frozen) frozen += src.polylines.length; else live += src.polylines.length; }
    return {parts: this.parts.size, sources: this.sources.size, liveBeams: live, frozenBeams: frozen};
  }

  /* ---------------------------------------------------------------- reading and preview */

  /**
   * Query. What the Ledger shows for a part: milli-lumens in and out and the rule text.
   *
   * @returns {{kind: string, name: string, inMlm: number, outMlm: number, rule: string}}
   */
  reading(part) {
    const spec = PARTS.get(part.kind), r = this.readings.get(part.key);
    return {kind: part.kind, name: spec.name, inMlm: r?.inTotal ?? 0, outMlm: r?.out ?? 0, rule: spec.rule?.(part, this) ?? ""};
  }

  /**
   * Query. The beams that would result if a part stood at a cell: retraces the sources that cross the cell (and the part itself, for
   * a lantern) with a virtual part in place. Changes nothing.
   *
   * @param {string} kind @param {number} x @param {number} y @param {number} z @param {number} facing
   * @returns {{polylines: object[], bends: Array<{x: number, y: number, z: number, mlm: number, end: boolean}>}}
   */
  preview(kind, x, y, z, facing) {
    const spec = PARTS.get(kind), key = cellKey(x, y, z);
    const virtual = {kind, x, y, z, key, facing, a: 0, b: 0, pa: 0, virtual: true};
    const env = {...this.env, cellKind: (cx, cy, cz) => cx === x && cy === y && cz === z ? CELL_PART : this.cellKind(cx, cy, cz),
      partAt: (cx, cy, cz) => cx === x && cy === y && cz === z ? virtual : this.parts.get(cellKey(cx, cy, cz))};
    const polylines = [], bends = [];
    const run = (part, dir, bins) => {
      const res = traceSource(env, part.x, part.y, part.z, dir, bins);
      for (const line of res.polylines) {
        polylines.push(line);
        for (let v = 1; v < line.n; v++) bends.push({x: line.pts[v * 3] / 1024, y: line.pts[v * 3 + 1] / 1024, z: line.pts[v * 3 + 2] / 1024, mlm: binsTotal(line.bi.subarray(v * BIN_COUNT, v * BIN_COUNT + BIN_COUNT)), end: v === line.n - 1});
      }
    };
    for (const sk of this.watch.get(key) ?? []) { const src = this.sources.get(sk); if (src) run(src.part, src.part.facing, PARTS.get(src.part.kind).source(src.part)); }
    if (spec.source) run(virtual, virtual.facing, spec.source(virtual));
    return {polylines, bends};
  }

  /* ---------------------------------------------------------------- physics hooks */

  /** Command. Adds the boxes of moving platforms and piston heads that touch a region. */
  dynamicBoxes(lo, hi, out, boxFor) {
    for (const part of this.machines) {
      const box = boxFor(part, this.alpha);
      if (box && box[0] < hi[0] && box[3] > lo[0] && box[1] < hi[1] && box[4] > lo[1] && box[2] < hi[2] && box[5] > lo[2]) out.push(box);
    }
  }

  /* ---------------------------------------------------------------- saving */

  /** Query. The saved extras of a part: machine buffers, belt items, work done (undefined when it has none). */
  extraOf(part) {
    const extra = {};
    if (part.inv && (part.inv.in.length || part.inv.out.length)) extra.inv = part.inv;
    if (part.belt?.length) extra.belt = part.belt;
    if (part.work) extra.work = part.work;
    for (const field of PARTS.get(part.kind).persist ?? []) if (part[field] !== undefined) extra[field] = part[field]; // a kind lists its own saved fields (signals/)
    return Object.keys(extra).length ? extra : undefined;
  }

  /** Query. Plain data for the save file. */
  toJSON() {
    return {
      v: 1,
      parts: [...this.parts.values()].map(p => [p.x, p.y, p.z, p.kind, p.facing, p.a, p.b, this.extraOf(p)]),
      inspected: [...this.inspected],
      stamps: [...this.stamps],
    };
  }

  /** Command. Restores from `toJSON` output (replaces all parts). Throws on an unknown kind, so a bad save fails loudly. */
  fromJSON(j) {
    for (const part of [...this.parts.values()]) this.dropPart(part);
    for (const [x, y, z, kind, facing, a, b, extra] of j.parts) { const part = this.addPart(kind, x, y, z, facing, a, b); if (extra) Object.assign(part, extra); }
    this.inspected = new Set(j.inspected ?? []);
    this.stamps = new Map(j.stamps ?? []);
  }
}

