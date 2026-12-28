/**
 * The ferry of the Lava Lakes (lava_lakes.js, lake_layout.js): six obsidian rafts, one on each leg of the chain of docks that runs from the landing on the shore to the island in the middle. A raft is an
 * assembly (assembly/): a deck of 5 x 5 obsidian with a fence post and a lantern at its corners. It stands docked at one end of its leg for DWELL seconds, glides TRAVEL seconds to the other end, stands
 * there DWELL seconds, and glides back. Every raft runs on the wall clock (as the Sunken Library's stairs do, library/stairs.js), so it is in the same place for every player, and a raft is half a period behind
 * the one before it: when raft k stands at the pad it serves at its far end, raft k + 1 stands at the same pad on its near end. A player on a deck is carried.
 *
 * Nothing is lifted from the world and nothing is saved: the rafts are made again from the layout whenever the player comes near a lake, and removed when the player leaves.
 */
import {blocks, ID} from "../../blocks.js";
import {smoothstep} from "../../noise.js";
import {BIOMES, biomeAt, blobsOfBiome} from "./index.js";
import {warpFor, warpedOrigin} from "./field.js";
import {makeLake, D, RAFT_SIZE, RAFT_HALF} from "./lake_layout.js";
import {IDENTITY_QUAT} from "../../assembly/math.js";

/** A lake wakes up when the player is this close to its middle (blocks across), and is let go beyond the second distance (further, so it does not flicker). */
const LOAD_RADIUS = 260, UNLOAD_RADIUS = 320;
/** The player is in reach of the rafts within this many blocks over and under the lens middle. */
const LOAD_HEIGHT = 80;
/** Seconds between scans for lakes near the player; rings of cells searched for lake lenses round the player. */
const SCAN_PERIOD = 1, RINGS = 1;
/** Seconds a raft stands docked at each end of its leg, and seconds it takes to glide from one end to the other. */
export const FERRY = {dwell: 10, travel: 12};
/** The raft's deck: the cells across are -2..2 (RAFT_SIZE of them), at its own height 0; the corners carry a fence post, two of them a lantern on top. */
const CORNERS = [[-2, -2], [2, -2], [-2, 2], [2, 2]], LANTERN_CORNERS = [0, 3];

/**
 * Pure function. How far raft k has glided along its leg at a time: 0 at its first end, 1 at its second, eased at both ends. Raft k + 1 runs half a period (dwell + travel) behind raft k, so the raft
 * that arrives at a pad and the raft that leaves from it stand there together.
 *
 * @param {number} k - the raft (0 for the one at the landing) @param {number} seconds - wall clock
 * @returns {number} 0..1
 * @example legFraction(0, 0) // 0 (docked at the first end)
 * @example legFraction(0, FERRY.dwell + FERRY.travel / 2) // 0.5
 * @example legFraction(0, FERRY.dwell + FERRY.travel + 1) // 1
 * @example legFraction(1, 0) === legFraction(0, FERRY.dwell + FERRY.travel) // true: each raft is half a period behind
 * @example legFraction(0, 2 * (FERRY.dwell + FERRY.travel)) // 0 (a whole period later)
 */
export function legFraction(k, seconds) {
  const half = FERRY.dwell + FERRY.travel, period = 2 * half, u = (((seconds + k * half) % period) + period) % period;
  if (u < FERRY.dwell) return 0;
  if (u < half) return smoothstep(0, 1, (u - FERRY.dwell) / FERRY.travel);
  if (u < half + FERRY.dwell) return 1;
  return 1 - smoothstep(0, 1, (u - half - FERRY.dwell) / FERRY.travel);
}

/**
 * Pure function. Where the middle of raft k is at a time: along its leg (lake_layout.js legs) by legFraction.
 *
 * @param {{a: number[], b: number[]}} leg @param {number} k @param {number} seconds
 * @returns {number[]} [x, z]
 * @example raftAt({a: [0, 0], b: [10, 20]}, 0, 0) // [0, 0]
 * @example raftAt({a: [0, 0], b: [10, 20]}, 0, FERRY.dwell + FERRY.travel) // [10, 20]
 */
export function raftAt(leg, k, seconds) {
  const f = legFraction(k, seconds);
  return [leg.a[0] + (leg.b[0] - leg.a[0]) * f, leg.a[1] + (leg.b[1] - leg.a[1]) * f];
}

/**
 * Pure function. The deck of a raft as [x, y, z, block id] cells in the assembly's own frame: RAFT_SIZE x RAFT_SIZE of obsidian at y 0, a fence post on each corner, and a lantern on two of them.
 *
 * @param {{deck: number, post: number, lamp: number}} id - block ids
 * @returns {number[][]}
 * @example raftBlocks({deck: 1, post: 2, lamp: 3}).length // 25 + 4 + 2
 * @example raftBlocks({deck: 1, post: 2, lamp: 3}).filter(c => c[3] === 3).length // 2
 */
export function raftBlocks(id) {
  const out = [], lo = -Math.floor(RAFT_SIZE / 2), hi = Math.floor(RAFT_SIZE / 2);
  for (let z = lo; z <= hi; z++) for (let x = lo; x <= hi; x++) out.push([x, 0, z, id.deck]);
  CORNERS.forEach(([x, z], i) => { out.push([x, 1, z, id.post]); if (LANTERN_CORNERS.includes(i)) out.push([x, 2, z, id.lamp]); });
  return out;
}

/** Controller of a raft: its place follows the wall clock. Saved nowhere (the raft is made again). */
export class RaftController {
  /** @param {{leg: object, k: number, y: number}} s - the raft @param {() => number} [now] - wall clock in ms */
  constructor(s, now = Date.now) { this.s = s; this.now = now; }

  /** Command. Sets the place the clock says (the middle cell of the deck is at the raft's middle); called before every step. */
  update(dt, asm) {
    void dt;
    const [x, z] = raftAt(this.s.leg, this.s.k, this.now() / 1000);
    asm.pos = [x - 0.5, this.s.y, z - 0.5];
    asm.vel = [0, 0, 0]; asm.angVel = [0, 0, 0];
  }
}

/**
 * Query (reads the lens table and the warp noise). The lakes within `radius` of a point, each as a layout lens.
 *
 * @param {number} seed @param {number} x @param {number} z @param {number} radius
 * @returns {object[]} makeLake lenses
 */
export function lakesNear(seed, x, z, radius) {
  const code = BIOMES.findIndex(b => b.id === "lava_lakes") + 1, warp = warpFor(seed), out = [];
  for (const b of blobsOfBiome(seed, code, x, z, RINGS)) {
    const [fx, fz] = warpedOrigin(warp, b.x, b.z);
    if (Math.hypot(fx - x, fz - z) <= radius) out.push(makeLake({x: fx, z: fz, r: b.r, y: b.y, h: b.h}));
  }
  return out;
}

/** Command (keeps state). The rafts of the lakes near the player. */
export class Ferry {
  /** @param {object} game - the Game */
  constructor(game) { this.g = game; this.lakes = new Map(); this.scanT = 0; }

  /** Command. Wakes the lakes that came near and puts to sleep those that went far. */
  scan(x, y, z) {
    const terrain = this.g.world.terrain;
    if (terrain.age) return;
    for (const lens of lakesNear(terrain.seed, x, z, LOAD_RADIUS)) {
      const key = `${lens.h}`;
      if (!this.lakes.has(key) && Math.abs(y - lens.mid) <= LOAD_HEIGHT && biomeAt(terrain.seed, Math.round(lens.x), lens.mid, Math.round(lens.z))?.biome?.id === "lava_lakes") this.lakes.set(key, this.load(lens));
    }
    for (const [key, lake] of this.lakes) if (Math.hypot(lake.lens.x - x, lake.lens.z - z) > UNLOAD_RADIUS || Math.abs(y - lake.lens.mid) > 2 * LOAD_HEIGHT) { this.unload(lake); this.lakes.delete(key); }
  }

  /** Command. Builds the rafts of a lake whose pads are in loaded ground; the others are tried again at the next scan. */
  load(lens) {
    const lake = {lens, asms: [], pending: lens.legs.map((leg, k) => ({leg, k}))};
    this.build(lake);
    return lake;
  }

  /** Command. Makes the rafts not yet made whose first pad is loaded (a raft over unloaded ground would float in the air). */
  build(lake) {
    const ids = {deck: ID.obsidian, post: ID.fence, lamp: ID.lantern}, {lens} = lake, y = lens.mid + D.dockFloor - 1;
    lake.pending = lake.pending.filter(s => {
      const dock = lens.docks[s.k];
      const id = this.g.world.getBlock(Math.floor(dock.x), y, Math.floor(dock.z)); // -1: the chunk is not loaded yet
      if (id < 0 || !blocks[id].solid) return true;
      const asm = this.g.assemblies.createAssembly(raftBlocks(ids), [0, 0, 0], {kind: "lava_raft", name: "Obsidian raft"});
      asm.owner = this; asm.controller = new RaftController({leg: s.leg, k: s.k, y}); asm.shadowPeriod = 1;
      const [x, z] = raftAt(s.leg, s.k, Date.now() / 1000);
      asm.setPose([x - 0.5, y, z - 0.5], IDENTITY_QUAT);
      lake.asms.push(asm);
      return false;
    });
  }

  /** Command. Removes the rafts of a lake. */
  unload(lake) {
    for (const asm of lake.asms) if (!asm.dead) this.g.assemblies.remove(asm);
  }

  /** Command. The world closes or a new one starts: forget everything. */
  stop() {
    for (const lake of this.lakes.values()) this.unload(lake);
    this.lakes.clear();
  }

  /** Command. One frame: scans for lakes near the player, and finishes the rafts that were waiting for loaded ground. Call before the assemblies step. */
  update(dt) {
    const b = this.g.player.body;
    this.scanT -= dt;
    if (this.scanT > 0) return;
    this.scanT = SCAN_PERIOD;
    this.scan(b.x, b.y, b.z);
    for (const lake of this.lakes.values()) if (lake.pending.length) this.build(lake);
  }
}
