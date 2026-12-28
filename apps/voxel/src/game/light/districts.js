/**
 * District manager (main thread). Keeps pre-generated districts (see districts-core.js), feeds the far ribbons with the beams of
 * districts the player is not close to, activates a district when its beam comes within the loaded radius (its parts then live in
 * the light net, so the beam is traced for real and drawn by the live and frozen ribbons), and writes pillars and part blocks into a
 * column when it generates.
 *
 * A worker prefetches the districts around the player. `district()` also works without the worker: a district that was not
 * prefetched is generated inline (counted in `stats.inline`), because a column that is generating needs its answer at once.
 */
import {blocks, ID} from "../blocks.js";
import {CS} from "../constants.js";
import {watchWorker} from "../health.js";
import {DISTRICT_SIZE, distanceToBeam, districtAt, skyline} from "./districts-core.js";
import {PARTS} from "./parts.js";

/** Districts within this many districts of the player's are prefetched (each is 512 blocks wide; 2 covers the longest sight line). */
const PREFETCH_RANGE = 2;
/** Seconds between activation checks (the beams move slowly relative to the player). */
const CHECK_PERIOD = 0.25;
/** Block key of the pillars under parts. */
const PILLAR_KEY = "pillar";

/** Pure function. District coordinate of a block coordinate. @example districtOf(-1) // -1 */
export const districtOf = v => Math.floor(v / DISTRICT_SIZE);

export class Districts {
  /**
   * @param {object} opts
   * @param {object} opts.world - World (terrain, getBlock)
   * @param {import("./net.js").LightNet} opts.net
   * @param {import("./ribbons.js").Ribbons} opts.ribbons
   * @param {boolean} [opts.enabled] - false: no districts at all (demos)
   */
  constructor({world, net, ribbons, enabled = true}) {
    this.world = world; this.net = net; this.ribbons = ribbons; this.enabled = enabled;
    this.heightAt = skyline(world.terrain);
    /** @type {Map<string, object|null>} district id -> district (null: none there) */
    this.cache = new Map();
    this.active = new Set();
    this.pending = new Set();
    this.timer = 0;
    this.farKey = "";
    this.stats = {inline: 0, fromWorker: 0, activated: 0};
    this.worker = enabled ? new Worker(new URL("./district-worker.js", import.meta.url), {type: "module"}) : null;
    if (this.worker) {
      this.worker.onmessage = e => { const {dcx, dcz, district} = e.data; const id = `${dcx},${dcz}`; this.pending.delete(id); if (!this.cache.has(id)) { this.cache.set(id, district); this.stats.fromWorker++; } };
      watchWorker(this.worker, "district worker");
    }
  }

  /** Query. A district (cached, else generated inline right now). */
  district(dcx, dcz) {
    const id = `${dcx},${dcz}`;
    if (!this.cache.has(id)) { this.cache.set(id, districtAt(this.world.terrain.seed, dcx, dcz, this.heightAt)); this.stats.inline++; }
    return this.cache.get(id);
  }

  /** Command. Asks the worker for the districts near a point that are not known yet. */
  prefetch(x, z) {
    const cx = districtOf(x), cz = districtOf(z);
    for (let dz = -PREFETCH_RANGE; dz <= PREFETCH_RANGE; dz++) for (let dx = -PREFETCH_RANGE; dx <= PREFETCH_RANGE; dx++) {
      const id = `${cx + dx},${cz + dz}`;
      if (this.cache.has(id) || this.pending.has(id)) continue;
      this.pending.add(id);
      this.worker.postMessage({id, seed: this.world.seed, dcx: cx + dx, dcz: cz + dz});
    }
  }

  /** Command. Registers a district's parts in the net (parts that already exist, restored from a save, keep their state). */
  activate(d) {
    if (this.active.has(d.id)) return;
    this.active.add(d.id);
    this.stats.activated++;
    for (const p of d.parts) if (!this.net.partAt(p.x, p.y, p.z)) this.net.addPart(p.kind, p.x, p.y, p.z, p.facing);
  }

  /**
   * Command. Per frame: prefetches, activates districts whose beam is within the loaded radius and refreshes the far ribbons.
   *
   * @param {number} dt - seconds
   * @param {number[]} eye - [x, y, z]
   * @param {number} reach - horizontal distance (blocks) within which a beam counts as near: loaded radius plus the crossfade band
   */
  update(dt, eye, reach) {
    if (!this.enabled) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = CHECK_PERIOD;
    this.prefetch(eye[0], eye[2]);
    for (const d of this.cache.values()) if (d && !this.active.has(d.id) && distanceToBeam(d, eye[0], eye[2]) <= reach) this.activate(d);
    const far = [...this.cache.values()].filter(d => d && !this.active.has(d.id));
    const key = far.map(d => d.id).join(";");
    if (key !== this.farKey) { this.farKey = key; this.ribbons.setFar(far.flatMap(d => d.polylines)); }
  }

  /**
   * Command. A column is generating: writes the pillars, part blocks and decor of its district into the column's blocks (only into
   * cells that are free: air, plants, leaves) and activates the district. Called before saved edits are applied, so a part the player
   * removed stays removed.
   *
   * @param {import("../column.js").Column} col
   */
  materialize(col) {
    if (!this.enabled) return;
    const d = this.district(districtOf(col.cx * CS), districtOf(col.cz * CS));
    if (!d) return;
    this.activate(d);
    const here = (x, z) => x >> 4 === col.cx && z >> 4 === col.cz;
    const free = id => id === 0 || blocks[id].replaceable || blocks[id].leaf || !blocks[id].solid;
    const put = (x, y, z, key, force) => {
      const id = ID[key];
      if (id === undefined) throw new Error(`districts: unknown block ${key}`);
      if (force || free(col.get(x & 15, y, z & 15))) col.set(x & 15, y, z & 15, id);
    };
    for (const p of d.pillars) if (here(p.x, p.z)) for (let y = p.y0; y <= p.y1; y++) put(p.x, y, p.z, PILLAR_KEY, false);
    for (const p of d.parts) if (here(p.x, p.z)) put(p.x, p.y, p.z, PARTS.get(p.kind).block, true);
    for (const [x, y, z, key] of d.blocks) if (here(x, z)) put(x, y, z, key, false);
  }

  /** Query. Ids of the districts the player has activated, for the save. */
  toJSON() { return [...this.active]; }

  /** Command. Restores the activated set from a save (the parts themselves come back with the net). */
  fromJSON(ids) { this.active = new Set(ids ?? []); }

  dispose() { this.worker?.terminate(); }
}
