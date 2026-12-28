/**
 * The moving stairs of the Sunken Library (deep/biomes/sunken_library.js): four flights, one for each storey above the ground floor, each hinged on the inner edge of the gallery ring of its floor
 * and swinging across the well to dock at the inner edge of the floor above, first at one side, then at the other. A flight is an assembly (assembly/): a deck of half-block steps, 18 blocks long and
 * climbing 9, with a fence along both sides. It stands still at a dock for DWELL seconds, then swings SWEEP seconds to the other dock, and so on; every flight runs on the wall clock (as the funfair rides do,
 * funfair/runtime.js), so it is in the same place for every player, and each is a quarter of a period behind the one below. A player on the deck is carried and the view turns with it.
 *
 * Nothing is lifted from the world and nothing is saved: the deck is made again from the layout (deep/biomes/library_layout.js `swingStairs`) whenever the player comes near a library, and removed when
 * the player leaves. The library's own blocks (the galleries, the fences with gaps at the hinges and docks) are generated; only the flights move.
 */
import {blocks, ID} from "../blocks.js";
import {biomeAt, blobsOfBiome, BIOMES} from "../deep/biomes/index.js";
import {warpFor, warpedOrigin} from "../deep/biomes/field.js";
import {swingStairs, floorY, RW, SWING} from "../deep/biomes/library_layout.js";
import {quatFromYaw} from "../assembly/math.js";

/** A library wakes up when the player is this close to its heart (blocks over the ground), and is let go beyond the second distance (further, so it does not flicker). */
const LOAD_RADIUS = 110, UNLOAD_RADIUS = 150;
/** The player is in reach of the flights within this many blocks over and under the lens middle (the flights lie from the ground floor to the top floor). */
const LOAD_HEIGHT = 60;
/** Seconds between scans for libraries near the player. */
const SCAN_PERIOD = 1;
/** Seconds a flight stands docked, and seconds it takes to swing from one dock to the other. */
export const TIMING = {dwell: 8, sweep: 5};
/** The deck: cells across (the walk is the two middle ones; the outer two carry the fence), and steps per block of length (a step rises half a block, so the slope is one in two). */
export const DECK = {width: 4, rise: 0.5};
/** Rings of 200 block cells searched for libraries round the player: the lens radius 160 and the warp reach one cell. */
const RINGS = 1;

/**
 * Pure function. The heading (degrees, the angle of the model's x and z: angleOf of library_layout.js) a flight points at when docked: `side` -1 is the dock at `pivot - dock`, +1 the one at `pivot + dock`.
 *
 * @param {{pivot: number, dock: number, run: number}} s - a swingStairs() row @param {number} side - -1 or +1
 * @returns {number} degrees in [0, 360)
 * @example Math.round(dockHeading({pivot: 225, dock: 52.1, run: 18}, -1)) // 112
 * @example Math.round(dockHeading({pivot: 225, dock: 52.1, run: 18}, 1)) // 338
 */
export function dockHeading(s, side) {
  const reach = RW + SWING.overlap, rad = Math.PI / 180, ang = (s.pivot + side * s.dock) * rad, p = s.pivot * rad;
  return ((Math.atan2(reach * Math.sin(ang) - RW * Math.sin(p), reach * Math.cos(ang) - RW * Math.cos(p)) / rad) % 360 + 360) % 360;
}

/**
 * Pure function. How far a flight has swung from its first dock (side -1) to its second (side +1) at a time: 0 or 1 while docked, between while it swings, eased at both ends. Flight `m` runs a
 * quarter of a period behind flight m - 1.
 *
 * @param {number} m - the flight (0 for the lowest) @param {number} seconds - wall clock
 * @returns {number} 0..1
 * @example swingFraction(0, 0) // 0 (docked on the first side)
 * @example swingFraction(0, TIMING.dwell + TIMING.sweep / 2) // 0.5
 * @example swingFraction(0, TIMING.dwell + TIMING.sweep + 1) // 1
 * @example swingFraction(1, 0) === swingFraction(0, -(TIMING.dwell + TIMING.sweep)) // true: each flight is a quarter of a period behind
 */
export function swingFraction(m, seconds) {
  const half = TIMING.dwell + TIMING.sweep, period = 2 * half, u = (((seconds - m * period / 4) % period) + period) % period, leg = u % half, up = u < half;
  const t = Math.max(0, Math.min(1, (leg - TIMING.dwell) / TIMING.sweep)), eased = t * t * (3 - 2 * t);
  return up ? eased : 1 - eased;
}

/**
 * Pure function. The heading (degrees) of a flight at a swing fraction: between its two dock headings the short way, which is through the heading straight at the middle of the well.
 *
 * @param {{pivot: number, dock: number, run: number}} s @param {number} f - swingFraction
 * @returns {number} degrees
 * @example Math.round(flightHeading({pivot: 225, dock: 52.1, run: 18}, 0)) // 112
 * @example Math.round(flightHeading({pivot: 225, dock: 52.1, run: 18}, 0.5)) // 45 (straight at the middle of the well)
 */
export function flightHeading(s, f) {
  const a = dockHeading(s, -1), b = dockHeading(s, 1), turn = ((b - a + 540) % 360) - 180;
  return a + f * turn;
}

/**
 * Pure function. The deck of a flight as blocks in the assembly's own cells: local x runs along the flight from the hinge (x 0), local z across it (cells -2..1, so the hinge is the middle of the
 * deck's end), local y up from the floor the flight starts on. Steps rise half a block: a bottom slab, then a full block, and so on up; the last step is a slab again, half a block under the
 * floor above, so the deck never lies in the same plane as the floor it docks on. A fence runs along both outer edges.
 *
 * @param {number} run - blocks long (rises 9 over 18) @param {{step: number, slab: number, rail: number}} id - block ids: the full block, the bottom slab and the fence
 * @returns {Array<[number, number, number, number]>} [x, y, z, id] cells
 * @example deckBlocks(18, {step: 1, slab: 2, rail: 3}).filter(c => c[0] === 0).map(c => c.join()).sort() // ["0,0,-1,2", "0,0,-2,2", "0,0,0,2", "0,0,1,2", "0,1,-2,3", "0,1,1,3"]
 * @example Math.max(...deckBlocks(18, {step: 1, slab: 2, rail: 3}).map(c => c[1])) // 9 (the fence over the last step)
 */
export function deckBlocks(run, id) {
  const out = [], half = DECK.width / 2;
  for (let i = 0; i < run; i++) {
    const level = Math.min(i + 1, run - 1) * DECK.rise, whole = Number.isInteger(level), y = whole ? level - 1 : Math.floor(level);
    for (let z = -half; z < half; z++) {
      out.push([i, y, z, whole ? id.step : id.slab]);
      if (z === -half || z === half - 1) out.push([i, y + 1, z, id.rail]);
    }
  }
  return out;
}

/**
 * Query (reads the lens table and the warp noise). The libraries within `radius` of a point: the heart of each as the model's cell, and the middle height of its lens.
 *
 * @param {number} seed @param {number} x @param {number} z @param {number} radius
 * @returns {{ox: number, oz: number, mid: number}[]}
 */
export function librariesNear(seed, x, z, radius) {
  const code = BIOMES.findIndex(b => b.id === "sunken_library") + 1, warp = warpFor(seed), out = [];
  for (const b of blobsOfBiome(seed, code, x, z, RINGS)) {
    const [fx, fz] = warpedOrigin(warp, b.x, b.z), ox = Math.floor(fx), oz = Math.floor(fz);
    if (Math.hypot(ox - x, oz - z) <= radius) out.push({ox, oz, mid: Math.round(b.y)});
  }
  return out;
}

/** Controller of a flight: its swing follows the wall clock. Saved nowhere (the flight is made again). */
export class FlightController {
  /**
   * @param {{pivot: number, dock: number, run: number, m: number}} s - the flight @param {() => number} [now] - wall clock in ms
   */
  constructor(s, now = Date.now) { this.s = s; this.now = now; }

  /** Command. Sets the turn the clock says; called before every step. */
  update(dt, asm) {
    void dt;
    asm.angVel = [0, 0, 0];
    asm.quat = quatFromYaw(-flightHeading(this.s, swingFraction(this.s.m, this.now() / 1000)) * Math.PI / 180);
  }
}

export class LibraryStairs {
  /** @param {object} game - the Game */
  constructor(game) { this.g = game; this.libraries = new Map(); this.scanT = 0; }

  /** Command. Wakes the libraries that came near and puts to sleep those that went far. */
  scan(x, y, z) {
    const terrain = this.g.world.terrain;
    if (terrain.age) return;
    for (const lib of librariesNear(terrain.seed, x, z, LOAD_RADIUS)) {
      const key = `${lib.ox},${lib.oz}`;
      if (!this.libraries.has(key) && Math.abs(y - lib.mid) <= LOAD_HEIGHT && biomeAt(terrain.seed, lib.ox, lib.mid, lib.oz)?.biome?.id === "sunken_library") this.libraries.set(key, this.load(lib));
    }
    for (const [key, lib] of this.libraries) if (Math.hypot(lib.ox - x, lib.oz - z) > UNLOAD_RADIUS || Math.abs(y - lib.mid) > 2 * LOAD_HEIGHT) { this.unload(lib); this.libraries.delete(key); }
  }

  /** Command. Builds the flights of a library whose hinge is in loaded ground; the others are tried again at the next scan. */
  load(lib) {
    const out = {...lib, asms: [], pending: swingStairs()}, am = this.g.assemblies;
    this.build(out, am);
    return out;
  }

  /** Command. Makes the flights not yet made whose hinge and dock blocks are loaded (a flight over unloaded ground would hang in the air). */
  build(lib, am) {
    const ids = {step: ID.polished, slab: ID.polished_slab, rail: ID.fence};
    lib.pending = lib.pending.filter(s => {
      const rad = Math.PI / 180, hx = lib.ox + 0.5 + RW * Math.cos(s.pivot * rad), hz = lib.oz + 0.5 + RW * Math.sin(s.pivot * rad), y = lib.mid + floorY(s.m);
      if (!blocks[this.g.world.getBlock(Math.floor(hx + Math.cos(s.pivot * rad)), y - 1, Math.floor(hz + Math.sin(s.pivot * rad)))].solid) return true;
      const asm = am.createAssembly(deckBlocks(s.run, ids), [0, 0, 0], {kind: "library_stairs", name: "Moving stairs"});
      asm.owner = this; asm.controller = new FlightController(s); asm.shadowPeriod = 1;
      asm.setPose([hx, y, hz], quatFromYaw(-flightHeading(s, swingFraction(s.m, Date.now() / 1000)) * rad));
      lib.asms.push(asm);
      return false;
    });
  }

  /** Command. Removes the flights of a library. */
  unload(lib) {
    for (const asm of lib.asms) if (!asm.dead) this.g.assemblies.remove(asm);
  }

  /** Command. The world closes or a new one starts: forget everything. */
  stop() {
    for (const lib of this.libraries.values()) this.unload(lib);
    this.libraries.clear();
  }

  /** Command. One frame: scans for libraries near the player, and finishes the flights that were waiting for loaded ground. Call before the assemblies step. */
  update(dt) {
    const b = this.g.player.body;
    this.scanT -= dt;
    if (this.scanT > 0) return;
    this.scanT = SCAN_PERIOD;
    this.scan(b.x, b.y, b.z);
    for (const lib of this.libraries.values()) if (lib.pending.length) this.build(lib, this.g.assemblies);
  }
}
