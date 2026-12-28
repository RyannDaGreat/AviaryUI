/**
 * The Clockwork Ruins at run time (main thread): the hook the game owns (`game.clockwork`). The generator draws the drum, the tower, the vents, the dials and the axles (deep/biomes/clockwork_ruins.js);
 * blocks cannot turn or swing, so while the player is near a ruin this class adds the parts that move:
 *
 *  - the ring of ten gears: each a turning assembly (a deck you can ride across: the tooth pitch is the same as the spacing, so they mesh, and neighbours turn the other way);
 *  - the pendulum: a chain with a brass bob, hung from the roof by the east gate, swinging across the outer floor; the bob hurts and pushes (its turn is a pure function of the clock);
 *  - steam over the vents, a tooth-fall clunk from the nearest gear and a tock at each end of the pendulum's swing;
 *  - the lock's dials (lock.js), pressed from the interaction code (`use`).
 *
 * Every turn is a function of the wall clock (`Date.now()`), so every player sees the same angle. The assemblies belong to this class (`asm.owner`), are not saved, and are made again the next time a ruin is near.
 * A ruin is looked up the way the Magma Chamber's crater is (deep/biomes/eruption.js `craterNear`): from the placement blobs, not from loaded chunks.
 */
import {ID} from "../blocks.js";
import {quatFromYaw, quatFromAxisAngle} from "../assembly/math.js";
import {BIOMES, blobsOfBiome} from "../deep/biomes/index.js";
import {heartOf} from "../deep/biomes/clockwork_ruins.js";
import {GEARS, LEVEL, gearRing, gearAngle, gearBlocks, pendulumPivot, pendulumAngle, ventsOf} from "../deep/biomes/clockwork_geom.js";
import {shouldWake, pendulumBlocks, bobAt, bobHits, gearYaw, HIT_COOLDOWN, HIT_DAMAGE, HIT_KNOCK, SCAN_PERIOD} from "./rules.js";
import {lockCells, dialAt, pressLock} from "./lock.js";

/** The biome id this class serves. */
const BIOME = "clockwork_ruins";
/** Placement cells searched each way round the player for a ruin's blob (a cell of the nook group is 200 blocks across). */
const SEARCH_RINGS = 1;
/** Steam: a vent puffs while the player is within STEAM_RANGE blocks; STEAM_EVERY seconds between puffs, STEAM_PER puffs of speed STEAM_SPEED, size STEAM_SIZE, life STEAM_LIFE, gravity STEAM_GRAVITY; colour (linear rgb). */
const STEAM = {range: 45, every: 0.12, per: 2, speed: 7, size: 0.7, life: 1.3, gravity: 2.5, rgb: [0.88, 0.88, 0.92]};
/** The sounds: a tooth falling in the nearest gear is heard within CLUNK_RANGE blocks; the pendulum's tock within TOCK_RANGE. */
const CLUNK_RANGE = 40, TOCK_RANGE = 80;
/** Milliseconds in a second (the wall clock runs in ms). */
const MS = 1000;

/** Controller of a gear: its turn follows the world clock (every player sees the same angle). Saved nowhere (the ruin builds it again). */
class GearController {
  /** @param {{base: number, dir: number}} gear - clockwork_geom.js `gearRing` row */
  constructor(gear) { this.gear = gear; }

  /** Command. Sets the turn the clock says; called before every step. */
  update(dt, asm) { void dt; asm.angVel = [0, 0, 0]; asm.quat = quatFromYaw(gearYaw(gearAngle(this.gear, Date.now() / MS))); }
}

/** Controller of the pendulum: a swing about the pivot's x axis, from the world clock. */
class PendulumController {
  update(dt, asm) { void dt; asm.angVel = [0, 0, 0]; asm.quat = quatFromAxisAngle([1, 0, 0], pendulumAngle(Date.now() / MS)); }
}

export class Clockworks {
  /** @param {object} game - the Game (world, player, assemblies, particles, sound, say, shakeView, hurtPlayer, sim, mobs) */
  constructor(game) {
    this.g = game; this.ruins = new Map(); this.scanT = 0; this.owner = {id: "clockwork"};
  }

  /** Query. The biome's placement code, or 0 when this build does not have it. */
  get code() { return this._code ??= BIOMES.findIndex(b => b.id === BIOME) + 1; }

  /** Command. Wakes the ruins that came near and lets go of those that went far. */
  scan() {
    const g = this.g, seed = g.world.terrain.seed, b = g.player.body;
    if (!this.code) return;
    for (const blob of blobsOfBiome(seed, this.code, b.x, b.z, SEARCH_RINGS)) {
      const h = heartOf(seed, blob), key = `${h.cx},${h.cz}`, awake = this.ruins.has(key);
      if (shouldWake(Math.hypot(h.cx - b.x, h.cz - b.z), b.y - h.mid, awake) && !awake) this.ruins.set(key, this.load(h, seed));
    }
    for (const [key, ruin] of this.ruins) if (!shouldWake(Math.hypot(ruin.h.cx - b.x, ruin.h.cz - b.z), b.y - ruin.h.mid, true)) { this.unload(ruin); this.ruins.delete(key); }
  }

  /** Command. Makes an assembly of a local block list at a world pose. */
  assembly(list, kind, name, pose, controller) {
    const asm = this.g.assemblies.createAssembly(list, [0, 0, 0], {kind, name});
    asm.owner = this.owner; asm.controller = controller; asm.shadowPeriod = 1;
    asm.setPose(pose);
    return asm;
  }

  /** Command. Builds the gears and the pendulum of a ruin. */
  load(h, seed) {
    const ruin = {h, seed, asms: [], cells: lockCells(h, seed), vents: ventsOf(seed), told: false, hitT: 0, side: 0, clunk: -1, steamT: 0};
    const deck = h.mid + LEVEL.floor - GEARS.thickness, ids = {iron: ID.iron_plate, brass: ID.brass_plate, lamp: ID.emberlamp};
    const blocks = gearBlocks(ids);
    ruin.gears = gearRing(seed);
    for (const gear of ruin.gears) ruin.asms.push(this.assembly(blocks, "clockwork_gear", "Gear", [h.cx + 0.5 + gear.x, deck, h.cz + 0.5 + gear.z], new GearController(gear)));
    const pv = pendulumPivot();
    ruin.pivot = [h.cx + pv.dx, h.mid + pv.rel, h.cz + pv.dz]; ruin.length = pv.length;
    ruin.asms.push(this.assembly(pendulumBlocks({chain: ID.chain, bob: ID.brass_plate}, pv.length), "clockwork_pendulum", "Pendulum", ruin.pivot, new PendulumController()));
    return ruin;
  }

  /** Command. Removes everything of a ruin. */
  unload(ruin) { for (const asm of ruin.asms) if (!asm.dead) this.g.assemblies.remove(asm); }

  /** Command. A new world is starting or the world closes: forget the ruins. */
  stop() {
    if (!this.g.assemblies) return;
    for (const ruin of this.ruins.values()) this.unload(ruin);
    this.ruins.clear();
  }

  /**
   * Command. A right click on a block: presses a dial of a ruin's lock when it is one.
   *
   * @param {{x: number, y: number, z: number}|null} t - the block aimed at
   * @returns {boolean} true when it was a dial (the click is used up)
   */
  use(t) {
    if (!t) return false;
    for (const ruin of this.ruins.values()) { const i = dialAt(ruin.cells, t); if (i >= 0) return pressLock(this.g, ruin, i); }
    return false;
  }

  /** Command. One frame: scans for ruins, then steam, the pendulum's hit and the sounds of the ruins that are awake. Call before the assemblies step. */
  update(dt) {
    this.scanT -= dt;
    if (this.scanT <= 0) { this.scanT = SCAN_PERIOD; this.scan(); }
    if (!this.ruins.size) return;
    const seconds = Date.now() / MS;
    for (const ruin of this.ruins.values()) { this.steam(ruin, dt); this.pendulum(ruin, dt, seconds); this.clunk(ruin, seconds); }
  }

  /** Command. Puffs of steam over the vents the player is near. */
  steam(ruin, dt) {
    if ((ruin.steamT -= dt) > 0) return;
    ruin.steamT = STEAM.every;
    const g = this.g, b = g.player.body, y = ruin.h.mid + LEVEL.floor + 1;
    for (const v of ruin.vents) {
      const x = ruin.h.cx + v.dx + 0.5, z = ruin.h.cz + v.dz + 0.5;
      if (Math.hypot(x - b.x, z - b.z) > STEAM.range) continue;
      for (let k = 0; k < STEAM.per; k++) g.particles.add([x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6], [(Math.random() - 0.5) * 0.8, STEAM.speed * (0.7 + Math.random() * 0.6), (Math.random() - 0.5) * 0.8], STEAM.rgb, STEAM.size, STEAM.life, STEAM.gravity);
    }
  }

  /** Command. The pendulum: a tock at each end of the swing; the bob hurts and pushes a player it touches. */
  pendulum(ruin, dt, seconds) {
    const g = this.g, p = g.player, b = p.body, angle = pendulumAngle(seconds), side = Math.sign(angle), bob = bobAt(ruin.pivot, ruin.length, angle);
    ruin.hitT = Math.max(0, ruin.hitT - dt);
    if (side !== 0 && side !== ruin.side) { // the swing crossed the bottom: a tock under the bob (a sign change twice a period)
      if (ruin.side !== 0 && Math.hypot(ruin.pivot[0] - b.x, ruin.pivot[2] - b.z) < TOCK_RANGE) g.sound("ug_pendulum_tock", bob[0], bob[1], bob[2]);
      ruin.side = side;
    }
    if (ruin.hitT <= 0 && !p.dead && bobHits(bob, b)) { ruin.hitT = HIT_COOLDOWN; g.hurtPlayer(HIT_DAMAGE, bob[0], bob[2], HIT_KNOCK, "clockwork_bob"); g.shakeView(0.3); }
  }

  /** Command. The clunk of a tooth falling into place, from the gear nearest the player, once for every tooth that passes. */
  clunk(ruin, seconds) {
    const b = this.g.player.body, tooth = Math.floor(seconds * GEARS.spin * GEARS.teeth / (2 * Math.PI));
    if (tooth === ruin.clunk) return;
    ruin.clunk = tooth;
    let best = null, bestD = CLUNK_RANGE;
    for (const gear of ruin.gears) { const d = Math.hypot(ruin.h.cx + 0.5 + gear.x - b.x, ruin.h.cz + 0.5 + gear.z - b.z); if (d < bestD) { best = gear; bestD = d; } }
    if (best) this.g.sound("ug_gear_clunk", ruin.h.cx + 0.5 + best.x, ruin.h.mid + LEVEL.floor, ruin.h.cz + 0.5 + best.z);
  }
}

