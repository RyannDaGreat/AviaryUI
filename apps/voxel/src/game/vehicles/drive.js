/**
 * Driving: one controller for the tank, the jeep and the police car. The vehicle is an assembly; the controller moves it on the ground by testing
 * probe points of its footprint against the terrain (it climbs ledges up to the spec's `step`, falls off higher ones, stops at walls), keeps it level
 * (no pitch: the riders' floor stays exact), burns fuel, runs over creatures, turns the tank turret to the driver's view and fires shells.
 */
import * as THREE from "three";
import {Assembly} from "../assembly/assembly.js";
import {VoxelGrid} from "../assembly/grid.js";
import {BoxBatch, tileLayer} from "../assembly/boxmesh.js";
import {quatFromYaw} from "../assembly/math.js";
import {approach} from "../assembly/airship.js";
import {takeoffSpeed} from "../jumpfloor.js";
import {blocks, ID, SOLID} from "../blocks.js";
import {HULL} from "../military/blockdefs.js";
import {AMMO} from "../military/data.js";
import {nextShell, fireVariantShell, mountedGunStep} from "../weapons/mounts.js";
import {CENTRE, VEHICLES, vehicleBlocks} from "./models.js";
import {through, BAIL_SHARE, WRECK_BURN, WRECK_BLAST_PER_SIDE} from "./armor.js";
import {Crew} from "./crew.js";
import {addSeats, ejectCrew} from "./seats.js";
import {isBarrier, breaks, keptSpeed} from "./smash.js";

/** Probe spacing over the footprint (blocks): any one-block pillar or wall is hit by at least one probe. */
const PROBE_SPACING = 1;
/** Climb and fall: a hull rises at this speed up a ledge (blocks per second); falls under this gravity (blocks per second squared). */
const CLIMB_RATE = 6, GRAVITY = 24;
/** The hop key; the hop needs a vehicle spec with `hop` (models.js). */
const HOP_ACTION = "jump";
/** How far below the hull a ground search looks (blocks); with no ground in range the hull stays (the chunk may not be loaded). */
const GROUND_SEARCH = 6;
/** A vehicle that has not found ground yet (just spawned, maybe high above a hole or a lake bed) looks this far down once (blocks); dearer than GROUND_SEARCH, so only until it has settled. */
const SETTLE_SEARCH = 96, SETTLE_TRIES = 600;
/** Seconds the throttle takes to come back to rest with no key held (engine braking), as an `approach` rate. */
const COAST_RATE = 1.2;
/** Steering eases at this rate. Speed (blocks per second) at which a wheeled vehicle steers fully. */
const STEER_EASE = 6, STEER_FULL_SPEED = 3;
/** A hull with water over its roof is wrecked in this many seconds (a little longer than the player's air: player.js `PLAYER.maxBreath`), one with its floor in lava in the second number (the player lasts 2.5 s in lava; a hull is many times tougher). HULL_LOW: height (blocks) of the cell above the floor that is tested for lava. */
const HULL_FLOOD_SECONDS = 20, HULL_LAVA_SECONDS = 10, HULL_LOW = 0.3;
/** Roadkill: below this speed (blocks per second) a vehicle does not hurt. The harm and the push come from the vehicle's mass and speed (`rammingHarm`). */
const ROADKILL_SPEED = 4, HARM_PER_MOMENTUM = 0.12, KNOCK_BASE = 2, KNOCK_PER_MOMENTUM_ROOT = 0.3;
/** Smashing looks at the cells from this far over the hull's floor (blocks) up to its height: a fence standing on the ground is in reach. */
const SMASH_FLOOR = 0.01;
/** Hitting a wall faster than this (blocks per second) makes a crash sound and loses speed. */
const CRASH_SPEED = 3;
/** Idle fuel burn share while the driver sits and no key is held. */
const IDLE_BURN = 0.05;
/** Tank turret: how fast it follows the driver's view (radians per second), the lowest gun angle (radians; below it the barrel would dig into the deck), seconds between shells. */
const TURRET_RATE = 1.8, GUN_DEPRESSION = -0.17;
/** Shell: speed, gravity, blast radius, damage (the projectile code in military/guns.js flies it like a rocket). */
const SHELL = {speed: 70, gravity: 8, kind: "rocket", light: 9};
/** The machine gun turns this wide off the barrel (cosine of the half angle: it follows the crosshair inside a narrow cone); it sits `turret.mgSide` blocks right of the cannon. */
const MG_ARC_COS = 0.9;
/** An enemy crew's shell: slow enough to see coming (speed in blocks per second, gravity). Its harm and blast come from the vehicle's `turret.enemy` (models.js). */
const ENEMY_SHELL = {speed: 38, gravity: 6};
/** The shell flies at the point under the crosshair (the barrel sits beside the driver's eye). With nothing hit it aims this far ahead (blocks), and a point nearer than the min leaves the shell on the barrel line. */
const AIM_RANGE = 200, AIM_MIN = 4;
/** Siren: seconds per flash, and the light level of the lit lens. */
const SIREN_FLASH = 0.22, SIREN_LIGHT = 9;
/** Dust under moving wheels or tracks: seconds between puffs at full speed. */
const DUST_PERIOD = 0.08;
/** Share of its health a crew member thrown out of a wrecked vehicle loses. */
const CREW_BLAST_HARM = 0.6;
/** Starting loaded shells of a tank, and the fuel of a fresh vehicle (units). */
export const START_SHELLS = 6, FUEL_FULL = 120;

/**
 * Pure function. What a vehicle does to a creature it runs into: harm grows with momentum (mass times speed), the push with its square root. A tank at its top speed kills a person; a creature
 * with a big mass of its own (mobs.js `mass`) is pushed less (that is done where the push lands).
 *
 * @param {number} mass - the vehicle's mass (models.js: a person is about 1)
 * @param {number} speed - blocks per second
 * @returns {{harm: number, knock: number}}
 *
 * @example rammingHarm(60, 5).harm // 36 (a tank at full speed)
 * @example rammingHarm(8, 15).harm // 14.4 (a jeep flat out)
 */
export function rammingHarm(mass, speed) {
  const momentum = mass * speed;
  return {harm: momentum * HARM_PER_MOMENTUM, knock: KNOCK_BASE + Math.sqrt(momentum) * KNOCK_PER_MOMENTUM_ROOT};
}

/**
 * Pure function. Probe points over a footprint, as [x, z] offsets in the hull's frame, spacing about `spacing`, edges included.
 *
 * @param {number} halfLen @param {number} halfWid - blocks from the middle to the edge
 * @param {number} spacing
 * @returns {number[][]}
 *
 * @example footprint(1, 1, 1).length // 9
 * @example footprint(1.5, 1.5, 1)[0] // [-1.5, -1.5]
 */
export function footprint(halfLen, halfWid, spacing = PROBE_SPACING) {
  const across = Math.max(1, Math.ceil(2 * halfWid / spacing)), along = Math.max(1, Math.ceil(2 * halfLen / spacing)), out = [];
  for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) out.push([-halfWid + 2 * halfWid * i / across, -halfLen + 2 * halfLen * j / along]);
  return out;
}

/**
 * Pure function. World position of a hull-frame offset (x sideways, z along; bow at -z) for a hull whose middle is at (cx, cz) with heading `yaw`.
 *
 * @example turnOffset([0, -1], 0, 0, 0) // [0, -1]
 * @example turnOffset([0, -1], Math.PI / 2, 5, 5).map(v => Math.round(v)) // [4, 5]
 */
export function turnOffset([lx, lz], yaw, cx, cz) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return [cx + lx * c + lz * s, cz - lx * s + lz * c];
}

/**
 * Pure function. The assembly origin (world position of local (0, 0, 0)) of a hull with its middle at `centre` and heading `yaw`.
 *
 * @example assemblyOrigin([10, 5, 10], 0) // [9.5, 5, 9.5]
 */
export function assemblyOrigin(centre, yaw) {
  const [dx, dz] = turnOffset(CENTRE, yaw, 0, 0);
  return [centre[0] - dx, centre[1], centre[2] - dz];
}

/** Query. Top surface height of the highest solid cell in a column within `depth` blocks below `fromY`, or -Infinity when there is none. */
function groundTop(world, x, z, fromY, depth) {
  const top = Math.floor(fromY);
  for (let y = top; y > top - depth; y--) if (SOLID[world.getBlock(Math.floor(x), y, Math.floor(z))]) return y + 1;
  return -Infinity;
}

export class VehicleController {
  /**
   * @param {object} game
   * @param {string} kind - "tank", "jeep" or "police_car"
   * @param {object} state - {centre, yaw, palette, speed, fuel, shells, turret}
   */
  constructor(game, kind, state) {
    this.g = game; this.kind = kind; this.spec = VEHICLES[kind];
    this.palette = state.palette ?? "forest";
    this.centre = [...state.centre]; this.yaw = state.yaw ?? 0;
    this.speed = state.speed ?? 0; this.yawRate = 0; this.vy = 0;
    this.fuel = state.fuel ?? (this.spec.fuel ? FUEL_FULL : 0);
    this.shells = state.shells ?? (this.spec.turret?.rounds ? START_SHELLS : 0);
    this.shellType = state.shellType ?? "tank_shell"; this.mgFire = false; this.mgCool = 0; // shell type and the jeep's gun (weapons/mounts.js)
    this.turretYaw = state.turret ?? this.yaw; this.gunPitch = 0; this.reload = 0;
    this.keys = {fwd: 0, turn: 0, hop: false}; this.aim = {yaw: this.yaw, pitch: 0}; this.fire = false; this.siren = false; this.occupied = false;
    this.groundFound = false; this.groundTries = 0;
    this.tick = 0; this.dust = 0; this.flashClock = 0; this.sirenClock = 0;
    this.turretPivot = null; this.barrelPivot = null; this.sirenLenses = null;
    this.health = state.health ?? this.spec.health; this.wrecked = state.wrecked ?? false; this.panes = new Map(); this.burn = this.wrecked ? WRECK_BURN : 0;
    this.asm = null; // the assembly this controller drives (set by buildVehicle)
    this.crew = state.crew ? new Crew(state.crew) : null; // enemies driving it (crew.js); null for a vehicle you can take
    this.hint =this.kind === "rover"
      ? "W and S drive, A and D steer, Space hops, C or right click gets out"
      : this.spec.turret
      ? `${this.spec.name}: W and S drive, A and D turn, mouse aims the turret, left click fires the cannon, hold Space for the machine gun${this.spec.turret.rounds ? ", X changes the shell" : ""}, C or right click gets out`
      : this.kind === "car"
      ? "W and S drive, A and D steer, C or right click gets out"
      : this.kind === "jeep"
      ? "W and S drive, A and D steer, hold left click to fire the gun, C or right click gets out"
      : "W and S drive, A and D steer, L toggles the siren, C or right click gets out";
  }

  /** Command. The driver's keys while at the console (called once a frame by the assemblies manager). */
  drive(dt, input) {
    void dt;
    const down = a => input.isDown(a) ? 1 : 0, p = this.g.player;
    this.keys = {fwd: down("forward") - down("back"), turn: down("left") - down("right"), hop: input.wasPressed(HOP_ACTION)};
    this.aim = {yaw: p.yaw, pitch: p.pitch};
    if (input.wasPressed("attack") && this.spec.turret) this.fire = true;
    if (input.wasPressed("reload") && this.spec.turret?.rounds) { this.shellType = nextShell(this.shellType); this.g.say(`Shell: ${AMMO[this.shellType].name}`); this.g.sound("mil_cock"); }
    this.mgFire = this.kind === "jeep" ? input.isDown("attack") : !!this.spec.turret && input.isDown(HOP_ACTION); // the jeep's gun is the attack button; the tank's coaxial machine gun is Space (a tank does not hop)
    if (this.wrecked) { this.keys = {fwd: 0, turn: 0, hop: false}; this.fire = false; this.mgFire = false; }
    if (input.wasPressed("lamp") && this.kind === "police_car") this.siren = !this.siren;
    this.occupied = true;
  }

  /** Command. The driver let go. */
  release() { this.keys = {fwd: 0, turn: 0, hop: false}; this.occupied = false; this.fire = false; this.mgFire = false; }

  /** Query. Whether the hull fits at a place and heading: no footprint probe sees a ledge above `step` or a wall in the hull's height. Returns the ground height under the hull (the highest probe), or null when blocked. */
  fitsAt(world, x, y, z, yaw, reach = GROUND_SEARCH) {
    const {halfLen, halfWid, step, height} = this.spec;
    let ground = -Infinity;
    for (const probe of footprint(halfLen, halfWid)) {
      const [wx, wz] = turnOffset(probe, yaw, x, z);
      const g = groundTop(world, wx, wz, y + step + 0.5, step + reach);
      if (g - y > step) return null;
      ground = Math.max(ground, g);
      for (let dy = step + 0.1; dy < height; dy += 1) if (SOLID[world.getBlock(Math.floor(wx), Math.floor(y + dy), Math.floor(wz))]) return null;
    }
    return ground;
  }

  /** Command. One step of driving (called by the assembly before it moves): speed, heading, terrain, fuel, roadkill, parts. */
  update(dt, asm) {
    const spec = this.spec, world = asm.manager.world, g = this.g;
    this.crew?.think(dt, this, g); // enemies at the controls set the keys, the aim and the triggers (crew.js)
    if (this.wrecked) { this.keys = {fwd: 0, turn: 0, hop: false}; this.fire = false; this.mgFire = false; }
    const k = this.keys;
    const out = spec.fuel > 0 && this.fuel <= 0;
    const target = out ? 0 : k.fwd > 0 ? spec.top : k.fwd < 0 ? -spec.back : 0;
    this.speed = approach(this.speed, target, k.fwd && !out ? spec.accel / spec.top : COAST_RATE, dt);
    if (spec.fuel > 0 && this.occupied) this.fuel = Math.max(0, this.fuel - spec.fuel * (Math.abs(this.speed) / spec.top + IDLE_BURN) * dt);
    // heading: a tracked hull turns on the spot, a wheeled one only while it rolls
    const grip = spec.tracked ? 1 : Math.min(1, Math.abs(this.speed) / STEER_FULL_SPEED) * Math.sign(this.speed || 1);
    this.yawRate = approach(this.yawRate, k.turn * spec.turn * grip, STEER_EASE, dt);
    let [cx, cy, cz] = this.centre, yaw = this.yaw;
    if (!this.groundFound) { // the first frames: a hull put in the air over a hole drops onto the ground far below it (the normal search is short), once the terrain is loaded
      const deep = this.fitsAt(world, cx, cy, cz, yaw, SETTLE_SEARCH);
      if (deep !== null && Number.isFinite(deep)) { this.groundFound = true; if (deep < cy - 1) cy = deep; }
      else if (++this.groundTries > SETTLE_TRIES) this.groundFound = true; // terrain never loaded, or the hull is wedged: stop paying for the deep look
    }
    const turned = yaw + this.yawRate * dt;
    if (this.fitsAt(world, cx, cy, cz, turned) !== null) yaw = turned; else this.yawRate = 0;
    // move, sliding along a wall on one axis when the full move is blocked
    const dx = -Math.sin(yaw) * this.speed * dt, dz = -Math.cos(yaw) * this.speed * dt;
    let ground = this.fitsAt(world, cx + dx, cy, cz + dz, yaw);
    if (ground === null && this.smash(world, cx + dx, cy, cz + dz, yaw)) ground = this.fitsAt(world, cx + dx, cy, cz + dz, yaw); // light barriers break first (smash.js)
    if (ground !== null) { cx += dx; cz += dz; }
    else if ((ground = this.fitsAt(world, cx + dx, cy, cz, yaw)) !== null) cx += dx;
    else if ((ground = this.fitsAt(world, cx, cy, cz + dz, yaw)) !== null) cz += dz;
    else {
      if (Math.abs(this.speed) > CRASH_SPEED) { g.sound("mil_metal_hit", cx, cy + 1, cz, {volume: 0.8}); g.sound("roadkill", cx, cy + 1, cz); }
      this.speed *= -0.2; ground = this.fitsAt(world, cx, cy, cz, yaw) ?? -Infinity;
    }
    // vertical: climb a ledge smoothly, hop, fall under the world's gravity (the Moon's is lower: world.terrain.gravityScale); no ground in range means unloaded terrain, so stay
    if (Number.isFinite(ground)) {
      if (k.hop && spec.hop && this.vy === 0 && cy <= ground) { this.vy = -takeoffSpeed(spec.hop, GRAVITY, world.terrain?.gravityScale ?? 1); k.hop = false; } // a negative vy is rising
      if (this.vy < 0 || ground < cy) { this.vy += GRAVITY * (world.terrain?.gravityScale ?? 1) * dt; cy = Math.max(ground, cy - this.vy * dt); if (cy === ground) this.vy = 0; }
      else if (ground > cy) { cy = Math.min(ground, cy + CLIMB_RATE * dt); this.vy = 0; }
    }
    this.centre = [cx, cy, cz]; this.yaw = yaw;
    const origin = assemblyOrigin(this.centre, yaw);
    asm.vel = [(origin[0] - asm.pos[0]) / dt, (origin[1] - asm.pos[1]) / dt, (origin[2] - asm.pos[2]) / dt];
    asm.quat = quatFromYaw(yaw);
    this.roadkill(dt);
    this.hazards(world, dt);
    this.effects(dt, asm);
    if (this.spec.turret) this.turret(dt, asm);
    if (this.spec.walker) this.legsStep(dt);
    if (this.kind === "jeep" || this.spec.turret) mountedGunStep(this, dt);
    if (this.kind === "police_car") this.sirenStep(dt);
    if (this.burn > 0) this.burning(dt);
  }

  /**
   * Command. A fast, heavy hull blocked by light barriers (smash.js: fences, doors, gates, glass walls) breaks the ones in its footprint at the place it tried to go, loses speed to them and
   * rolls on. Mutates the world. Returns whether anything broke (false: a real wall, the hull bounces).
   */
  smash(world, x, y, z, yaw) {
    const {halfLen, halfWid, height, mass} = this.spec, hit = [];
    for (const probe of footprint(halfLen, halfWid)) {
      const [wx, wz] = turnOffset(probe, yaw, x, z);
      for (let by = Math.floor(y + SMASH_FLOOR); by < y + height; by++) {
        const bx = Math.floor(wx), bz = Math.floor(wz), id = world.getBlock(bx, by, bz), b = blocks[id];
        if (SOLID[id] && isBarrier(b) && breaks(mass, this.speed, b.hardness) && !hit.some(h => h[0] === bx && h[1] === by && h[2] === bz)) hit.push([bx, by, bz, b.hardness]);
      }
    }
    if (!hit.length) return false;
    const g = this.g, [cx, cy, cz] = this.centre;
    for (const [bx, by, bz] of hit) g.sim.set(bx, by, bz, 0);
    this.speed *= keptSpeed(mass, this.speed, hit.map(h => h[3]));
    g.sound("roadkill", cx, cy + 1, cz, {volume: 0.8}); g.sound("mil_metal_hit", cx, cy + 1, cz, {volume: 0.5});
    g.particles.burst([hit[0][0] + 0.5, hit[0][1] + 0.5, hit[0][2] + 0.5], [0.6, 0.45, 0.25], 24, 4, 0.25, 0.9, -3);
    return true;
  }

  /** Command. A walker's legs swing with the distance walked: opposite phases, the swing growing with speed. */
  legsStep(dt) {
    this.stride = (this.stride ?? 0) + this.speed * dt / this.spec.walker.legLen * 2;
    const swing = Math.min(1, Math.abs(this.speed) / this.spec.top) * 0.55;
    this.legPivots?.forEach((p, i) => { p.rotation.x = Math.sin(this.stride + i * Math.PI) * swing; });
  }

  /** Command. Harm to the vehicle after armour (armor.js `through`): at zero health it is wrecked; a crewed one under BAIL_SHARE of its health loses its crew first. */
  hurt(damage, kind = "bullet") {
    if (this.wrecked) return;
    this.health -= through(this.spec, damage, kind);
    this.hitClock = this.g.playTime;
    if (this.health <= 0) this.wreck();
    else if (this.crew && this.health < this.spec.health * BAIL_SHARE) this.bail();
  }

  /** Command. The player takes a vehicle an enemy crew still holds: they jump out first. */
  evict() { if (this.crew) this.bail(); }

  /** Command. The crew jump out of a vehicle that is nearly dead and fight on foot; the vehicle stays, empty, and you can take it. */
  bail() {
    const g = this.g, crew = this.crew, [cx, cy, cz] = this.centre;
    this.occupied = false; this.keys = {fwd: 0, turn: 0, hop: false}; this.fire = false; this.mgFire = false;
    ejectCrew(this.asm, g, {kind: crew.kind, count: crew.size}); // they jump out of their seats and run (seats.js)
    this.crew = null;
    g.sound("car_door", cx, cy, cz);
    g.say("The crew bail out");
  }

  /** Command. The vehicle blows up: a blast, the crew (and a driver) hurt, then it burns for WRECK_BURN seconds and stays where it is. */
  wreck() {
    const g = this.g, spec = this.spec, [cx, cy, cz] = this.centre;
    const crew = this.crew;
    this.wrecked = true; this.health = 0; this.burn = WRECK_BURN; this.crew = null; this.occupied = false; this.speed = 0;
    const driver = g.assemblies.helm?.controller === this;
    if (driver) g.military.vehicles.exit();
    g.explode(cx, cy + 1.5, cz, Math.max(spec.halfLen, spec.halfWid) * 2 * WRECK_BLAST_PER_SIDE + 1, {owner: "mob", damage: spec.mass * 0.5});
    if (crew) for (const m of ejectCrew(this.asm, g, {kind: crew.kind, count: crew.size})) g.damageMob(m, m.health * CREW_BLAST_HARM, this.centre, 0); // the blast throws them out, hurt
    g.say(driver ? `Your ${spec.name.toLowerCase()} is destroyed` : `The ${spec.name.toLowerCase()} is destroyed`);
  }

  /** Command. Flames and smoke over a wreck. */
  burning(dt) {
    this.burn -= dt;
    const [cx, cy, cz] = this.centre, g = this.g, h = this.spec.height;
    if (Math.random() < dt * 14) g.particles.add([cx + (Math.random() - 0.5) * 2, cy + h * Math.random(), cz + (Math.random() - 0.5) * 2], [0, 1.6, 0], Math.random() < 0.5 ? [1, 0.55, 0.15] : [0.2, 0.2, 0.2], 0.2, 1.1, -0.2);
  }

  /**
   * Command. Water over the roof drowns the engine and lava eats the hull (hazards of creatures, vehicles take them too): the health runs out in HULL_FLOOD_SECONDS or HULL_LAVA_SECONDS,
   * so a crewed vehicle loses its crew first (`bail`: they climb out into the water or the lava) and an empty one is wrecked. Mutates health.
   */
  hazards(world, dt) {
    if (this.wrecked) return;
    const [cx, cy, cz] = this.centre, x = Math.floor(cx), z = Math.floor(cz);
    const roof = blocks[world.getBlock(x, Math.floor(cy + this.spec.height), z)], low = blocks[world.getBlock(x, Math.floor(cy + HULL_LOW), z)];
    const seconds = low?.liquid === "lava" ? HULL_LAVA_SECONDS : roof?.liquid === "water" ? HULL_FLOOD_SECONDS : 0;
    if (seconds) this.hurt(this.spec.health / seconds * dt, "blast"); // "blast": armour does not shield a hull from water or lava
  }

  /** Command. A creature in front of a fast hull takes damage and is thrown. */
  roadkill(dt) {
    void dt;
    const g = this.g, speed = Math.abs(this.speed);
    if (speed < Math.min(ROADKILL_SPEED, this.spec.top * 0.5) || this.crew) return;
    const {halfLen, halfWid, mass} = this.spec, dir = Math.sign(this.speed), [cx, cy, cz] = this.centre, {harm, knock} = rammingHarm(mass, speed);
    const nose = turnOffset([0, dir * (halfLen + 0.4)], this.yaw, cx, cz);
    for (const m of g.mobs.near([nose[0], cy + 1, nose[1]], halfWid + 1)) {
      if (m.health <= 0 || (m.hitByVehicle ?? 0) > g.playTime - 0.6) continue;
      m.hitByVehicle = g.playTime;
      g.damageMob(m, harm, [nose[0] - Math.sin(this.yaw) * -dir, cy, nose[1] - Math.cos(this.yaw) * -dir], knock, "vehicle");
      g.sound("roadkill", m.body.x, m.body.y + 0.5, m.body.z);
    }
  }

  /** Command. Engine sound, dust under the wheels, headlight glow. */
  effects(dt, asm) {
    const g = this.g, speed = Math.abs(this.speed), [cx, cy, cz] = this.centre;
    if (!this.occupied) return;
    this.tick -= dt;
    if (this.tick <= 0) { this.tick = this.spec.tick / (1 + speed / this.spec.top); g.sound(this.spec.sound, cx, cy + 1, cz, {volume: 0.5, pitch: 0.8 + 0.5 * speed / this.spec.top}); }
    this.dust -= dt;
    if (speed > 1 && this.dust <= 0) {
      this.dust = DUST_PERIOD / (speed / this.spec.top + 0.2);
      const side = (Math.random() < 0.5 ? -1 : 1) * this.spec.halfWid, [wx, wz] = turnOffset([side, this.spec.halfLen * Math.sign(this.speed || 1)], this.yaw, cx, cz);
      g.particles.add([wx, cy + 0.2, wz], [(Math.random() - 0.5) * 0.8, 0.8 + Math.random(), (Math.random() - 0.5) * 0.8], [0.62, 0.55, 0.45], 0.22, 0.8, -0.3);
    }
    void asm;
  }

  /** Command. The turret follows the view, the gun follows the view's pitch, the shell fires on a click. */
  turret(dt, asm) {
    const g = this.g;
    let diff = Math.atan2(Math.sin(this.aim.yaw - this.turretYaw), Math.cos(this.aim.yaw - this.turretYaw));
    if (!this.occupied) diff = 0;
    this.turretYaw += Math.sign(diff) * Math.min(Math.abs(diff), TURRET_RATE * dt);
    this.gunPitch = approach(this.gunPitch, this.occupied ? Math.max(GUN_DEPRESSION, this.aim.pitch) : 0, 8, dt);
    this.reload = Math.max(0, this.reload - dt);
    if (this.turretPivot) { this.turretPivot.rotation.y = this.turretYaw - this.yaw; this.barrelPivot.rotation.x = this.gunPitch; this.hatchLid.visible = (this.crewShown ?? 0) < 2; } // the hatch is shut while nobody stands in it
    if (!this.fire) return;
    this.fire = false;
    if (this.reload > 0) { if (!this.crew) g.sound("gun_empty"); return; }
    if (this.crew) { /* the crew's shells are not counted */ }
    else if (!this.spec.turret.rounds) { /* a walker's gun draws no shells from the pack */ }
    else if (this.shellType === "tank_shell" && this.shells > 0) this.shells -= 1; // the loaded shells are high explosive; the other types come from the pack
    else {
      if (g.player.mode !== "creative" && g.inventory.count(this.shellType) < 1) { g.say(`No ${AMMO[this.shellType].name}`); g.sound("gun_empty"); return; }
      if (g.player.mode !== "creative") g.inventory.remove(this.shellType, 1);
    }
    this.fireShell(asm);
  }

  /** Query. Where the tank's machine gun is: beside the cannon on the mantlet, along the barrel (the same aim as the turret's). @returns {{muzzle: number[], ahead: number[], arcCos: number}} */
  mgMount() {
    const pitch = this.gunPitch, yaw = this.turretYaw, ahead = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const [px, py, pz] = this.turretPivot.parent.localToWorld(this.turretPivot.position.clone()).toArray(), T = this.spec.turret, reach = T.barrelLen - T.barrelFrom[2], side = [Math.cos(yaw), 0, -Math.sin(yaw)];
    return {muzzle: [px + ahead[0] * reach + side[0] * T.mgSide, py + T.barrelFrom[1] + ahead[1] * reach, pz + ahead[2] * reach + side[2] * T.mgSide], ahead, arcCos: MG_ARC_COS};
  }

  /** Command. A shell leaves the barrel toward the point under the crosshair (barrel line when that point is close); kick, smoke and sound. */
  fireShell(asm) {
    const g = this.g, pitch = this.gunPitch, yaw = this.turretYaw;
    let dir = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const [px, py, pz] = this.turretPivot.parent.localToWorld(this.turretPivot.position.clone()).toArray();
    const T = this.spec.turret, reach = T.barrelFrom[2] - T.barrelLen;
    const muzzle = [px + dir[0] * -reach, py + T.barrelFrom[1] + dir[1] * -reach, pz + dir[2] * -reach];
    const eye = g.player.eye, view = g.player.dir, hit = g.world.raycast(eye, view, AIM_RANGE), t = hit ? hit.t : AIM_RANGE; // the world only: the eye is inside the cab, whose own glass a shot ray would hit
    const aimed = this.crew ? this.crew.target : eye.map((v, i) => v + view[i] * t), toTarget = aimed.map((v, i) => v - muzzle[i]), far = Math.hypot(...toTarget);
    if (far > AIM_MIN) dir = toTarget.map(v => v / far);
    if (this.crew) g.projectiles.fire({pos: muzzle, vel: dir.map(v => v * ENEMY_SHELL.speed), gravity: ENEMY_SHELL.gravity, damage: T.enemy.damage, owner: "mob", look: "shell", by: this.kind, extra: {blast: T.enemy.blast}});
    else if (!fireVariantShell(g, this.shellType, muzzle, dir)) g.military.guns.launch({proj: {...SHELL, blast: T.shell.blast}, dmg: T.shell.damage}, AMMO.tank_shell, muzzle, dir);
    this.reload = T.reload;
    g.sound("tank_fire", muzzle[0], muzzle[1], muzzle[2], {volume: 1});
    g.particles.burst(muzzle, [1, 0.8, 0.4], 14, 5, 0.2, 0.3, 2);
    g.particles.burst(muzzle, [0.55, 0.55, 0.58], 18, 3, 0.35, 1.4, -0.6);
    g.kick.pitch += 0.05; g.kick.yaw += (Math.random() - 0.5) * 0.03;
    asm.shadowClock = asm.shadowPeriod;
  }

  /** Command. The police car's siren: lenses flash in turn, a wail sounds. */
  sirenStep(dt) {
    if (!this.sirenLenses) return;
    const [red, blue] = this.sirenLenses;
    if (!this.siren) { red.visible = blue.visible = true; this.sirenOn = false; return; }
    this.flashClock += dt; this.sirenClock -= dt;
    const left = Math.floor(this.flashClock / SIREN_FLASH) % 2 === 0;
    red.visible = left; blue.visible = !left;
    this.sirenOn = left ? "red" : "blue";
    if (this.sirenClock <= 0) { this.sirenClock = 0.9; this.g.sound("siren_wail", this.centre[0], this.centre[1] + 3, this.centre[2], {volume: 0.7}); }
  }

  /** Query. The light of a lit siren lens as [x, y, z, level], or null. */
  light() {
    if (!this.siren || !this.sirenOn) return null;
    const [cx, cy, cz] = this.centre;
    return [cx, cy + 4.5, cz, SIREN_LIGHT];
  }

  /** Query. Plain data for the save. */
  toJSON() { return {kind: this.kind, palette: this.palette, centre: this.centre, yaw: this.yaw, fuel: this.fuel, shells: this.shells, shellType: this.shellType, turret: this.turretYaw, health: this.health, wrecked: this.wrecked, crew: this.crew?.toJSON() ?? null}; }
}

/** Query. Texture layer a block key's first face uses (the hull colours of the turret). */
const hullLayer = key => blocks[ID[key]].faceTiles[2];

/**
 * Command. Adds the tank's turret and gun as parts (boxes in the chunk shader, turned by the controller each step).
 *
 * @param {Assembly} asm @param {VehicleController} c @param {object} game
 */
function addTurret(asm, c, game) {
  const pivot = new THREE.Group(), barrel = new THREE.Group();
  const T = c.spec.turret;
  pivot.position.set(...T.pivot);
  const layer = hullLayer(HULL[c.palette]), treadLayer = tileLayer("tread_tile");
  const body = new BoxBatch(4, game.renderer.opaqueMaterial), [hx, hy, hz] = T.body;
  body.add([-hx, 0, -hz], [hx, hy, hz], layer);
  const {at: [hatchX, hatchZ], half: [hatchHx, hatchHz], lip} = T.hatch, wall = 0.1; // the open hatch: a low rim round the hole the gunner stands in
  body.add([hatchX - hatchHx, hy, hatchZ - hatchHz], [hatchX + hatchHx, hy + lip, hatchZ - hatchHz + wall], layer);
  body.add([hatchX - hatchHx, hy, hatchZ + hatchHz - wall], [hatchX + hatchHx, hy + lip, hatchZ + hatchHz], layer);
  body.add([hatchX - hatchHx, hy, hatchZ - hatchHz], [hatchX - hatchHx + wall, hy + lip, hatchZ + hatchHz], layer);
  body.add([hatchX + hatchHx - wall, hy, hatchZ - hatchHz], [hatchX + hatchHx, hy + lip, hatchZ + hatchHz], layer);
  body.add([-hx - 0.1, 0.2, -hz - 0.1], [hx + 0.1, 0.5, -hz + 0.5], treadLayer); // mantlet
  body.upload(); pivot.add(body.mesh);
  const gun = new BoxBatch(2, game.renderer.opaqueMaterial), r = T.barrelHalf;
  gun.add([-r, -r, -T.barrelLen], [r, r, 0], layer);
  gun.add([-r * 1.5, -r * 1.5, -T.barrelLen], [r * 1.5, r * 1.5, -T.barrelLen + 0.5], treadLayer); // muzzle brake
  gun.upload(); barrel.add(gun.mesh);
  barrel.position.set(...T.barrelFrom);
  pivot.add(barrel);
  const lid = new BoxBatch(1, game.renderer.opaqueMaterial);
  lid.add([hatchX - hatchHx, hy, hatchZ - hatchHz], [hatchX + hatchHx, hy + wall, hatchZ + hatchHz], treadLayer); // the lid, shut while nobody is in the hatch
  lid.upload(); pivot.add(lid.mesh);
  c.turretPivot = pivot; c.barrelPivot = barrel; c.hatchLid = lid.mesh;
  asm.addPart(pivot, () => {});
}

/**
 * Command. Adds a walker's two legs as parts: a thigh and a wide foot of boxes, hung from the hip, swung by `legsStep` as it walks.
 *
 * @param {Assembly} asm @param {VehicleController} c @param {object} game
 */
function addLegs(asm, c, game) {
  const {legLen, hw, thick} = c.spec.walker, layer = hullLayer(HULL[c.palette]), footLayer = tileLayer("tread_tile"), t = thick / 2;
  c.legPivots = [-1, 1].map(side => {
    const pivot = new THREE.Group(), box = new BoxBatch(2, game.renderer.opaqueMaterial);
    pivot.position.set(0.5 + side * hw, legLen, 0.5);
    box.add([-t, -legLen, -t], [t, 0, t], layer); // the leg
    box.add([-t * 1.5, -legLen, -t * 2.2], [t * 1.5, -legLen + Math.max(0.5, thick * 0.4), t * 1.4], footLayer); // the foot, longer toward the front
    box.upload(); pivot.add(box.mesh);
    asm.addPart(pivot, () => {});
    return pivot;
  });
}

/** Command. Adds the police car's two siren lenses as parts on the roof. */
function addSiren(asm, c, game) {
  const red = new BoxBatch(1, game.renderer.opaqueMaterial), blue = new BoxBatch(1, game.renderer.opaqueMaterial);
  red.add([-0.35, 4, 0.9], [0.5, 4.35, 1.5], tileLayer("siren_red_tile")); blue.add([0.5, 4, 0.9], [1.35, 4.35, 1.5], tileLayer("siren_blue_tile"));
  red.upload(); blue.upload();
  asm.addPart(red.mesh, () => {}); asm.addPart(blue.mesh, () => {});
  c.sirenLenses = [red.mesh, blue.mesh];
}

/**
 * Command. Builds a vehicle assembly (not added to the manager yet).
 *
 * @param {object} game
 * @param {{kind: string, centre: number[], yaw?: number, palette?: string, id?: number, state?: object}} o - `centre` is the middle of the footprint at floor level
 * @returns {Assembly}
 */
export function buildVehicle(game, {kind, centre, yaw = 0, palette = "forest", id, state = {}}) {
  const list = vehicleBlocks(kind, palette), grid = new VoxelGrid(VoxelGrid.yOffsetFor(Math.min(...list.map(b => b[1]))));
  for (const [x, y, z, bid] of list) grid.set(x, y, z, bid);
  const c = new VehicleController(game, kind, {centre, yaw, palette, ...state});
  const asm = new Assembly({grid, pos: assemblyOrigin(c.centre, c.yaw), quat: quatFromYaw(c.yaw), kind, name: VEHICLES[kind].name, id});
  asm.controller = c; c.asm = asm; asm.regen = {name: kind, palette}; asm.shadowPeriod = 0.35; asm.vehicle = true;
  if (c.spec.turret) addTurret(asm, c, game);
  if (c.spec.walker) addLegs(asm, c, game);
  if (kind === "police_car") addSiren(asm, c, game);
  addSeats(asm, kind); // the crew you see at the controls (seats.js)
  return asm;
}

/** Query. Whether a block id is a vehicle console (the block that takes the driver). */
export const isConsole = id => id === ID.driver_console;
