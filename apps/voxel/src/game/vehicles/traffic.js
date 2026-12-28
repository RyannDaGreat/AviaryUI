/**
 * Street traffic at run time (owner msg 144: "complete with taxis and cars and people on it, without being too laggy ... we can have less people, but still have a lot
 * of the same things"; review289 idea 21). Taxis and cars drive the one-way streets of a Lantern City (structures/city.js) on the lane network of lanes.js: they keep a gap,
 * take the crossings one at a time, turn corners, and stop for the player and for walkers on the road (citizens.js).
 *
 * What is real up close: every car is an Assembly of blocks (models.js `carBlocks`), so the player can walk round it, stand on its roof and be carried. Cars exist only
 * within DESPAWN of the player: they appear on the streets in a ring round the player and go away when left behind, so the cost follows the player, not the city.
 * How many: a street holds one car per BLOCKS_PER_CAR blocks of it within sight (a density, not a cap). The cars belong to this class (`asm.owner`): they are not saved and
 * the next visit starts new ones.
 *
 * Cost: one `stepCar` per car per frame (plain numbers, no allocation; tests/traffic.mjs counts) and one controller call per car that copies its pose into the assembly
 * in place. A car is built (about 35 blocks, one small mesh) once when it appears.
 */
import {NATURAL, planAt, cellsAround} from "../structures.js";
import {forcedPlan} from "../structures/kinds.js";
import {PITCH, RADIUS_BLOCKS} from "../structures/city.js";
import {Assembly, gridFromBlocks} from "../assembly/assembly.js";
import {SOLID} from "../blocks.js";
import {addSeats} from "./seats.js";
import {carBlocks, CAR_COLOURS, CAR_STYLES, TAXI_COLOUR, CENTRE} from "./models.js";
import {buildNetwork, newCar, stepCar, releaseBox, spawnSpeed, ringSpot, visibleLength, yawOf, STUCK_SECONDS, CRUISE} from "./lanes.js";

/** The streets reach this far from the middle of a district (city.js: RADIUS_BLOCKS blocks of PITCH, and half a block). */
const REACH = (RADIUS_BLOCKS + 0.5) * PITCH;
/** New cars appear in a ring this far from the player (blocks: far enough to be out of a close look, inside the despawn range), and are removed beyond DESPAWN. */
const SPAWN_RING = [48, 90], DESPAWN = 115;
/** One car per this many blocks of street that lie within the spawn ring's outer radius (a density: a long street holds more). */
const BLOCKS_PER_CAR = 45;
/** Share of cars that turn at a crossing, and of cars that are taxis. */
const TURN_CHANCE = 0.35, TAXI_SHARE = 0.4;
/** A taxi is one of the first TAXI_STYLES of CAR_STYLES (a sedan or a hatchback: the roof sign needs a low roof). */
const TAXI_STYLES = 2;
/** Seconds between spawn tries, and between looks for districts near the player. */
const SPAWN_EVERY = 0.35, SCAN_EVERY = 1;
/** A car at least this slow at its spawn spot is not put there (spawnSpeed: no room to roll). Blocks per second. */
const MIN_SPAWN_SPEED = 3;
/** A stuck car (waiting longer than STUCK_SECONDS) is removed only this far (blocks) from the player, so nobody watches it vanish. */
const STUCK_REMOVE_FROM = 30;
/** Block row of the paving is the district level; a car's floor layer is the top of it. */
const ROAD_TOP = 1;
/** Car styles with a glass screen over an open seat; the van, truck and minibus have a solid cab (models.js), so a figure would sit inside the body: no driver is drawn there. */
const DRIVER_STYLES = ["sedan", "hatch", "sports"];
/** Assembly owner of every traffic car (assemblies with an owner are not saved). */
const OWNER = {id: "traffic"};

/**
 * Command. Copies a car's pose into its assembly in place (no allocation): the assembly origin is the car's middle turned back by the heading.
 *
 * @param {{x: number, z: number, hx: number, hz: number}} car
 * @param {Assembly} asm @param {number} y - height of the car's floor
 */
export function applyPose(car, asm, y) {
  const yaw = yawOf(car.hx, car.hz), s = Math.sin(yaw), c = Math.cos(yaw), half = yaw / 2;
  asm.pos[0] = car.x - (CENTRE[0] * c + CENTRE[1] * s); asm.pos[1] = y; asm.pos[2] = car.z - (-CENTRE[0] * s + CENTRE[1] * c);
  asm.quat[1] = Math.sin(half); asm.quat[3] = Math.cos(half);
}

export class Traffic {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.cities = new Map(); // "ix,iz" -> {plan, net, y} (a planned district and its lanes)
    this.scanClock = 0; this.spawnClock = 0; this.frame = 0; this.planned = new Set();
    this.walkers = null; // citizens.js Citizens, set by vehicles/index.js: its `onRoad` bodies are obstacles
    this.obstacles = []; // bodies cars stop for: the player and the walkers on the road
    this.ctx = {obstacles: this.obstacles, turnChance: TURN_CHANCE, roll: Math.random};
  }

  /** Query. Every car in the world (the lanes' lists). */
  get cars() { const out = []; for (const city of this.cities.values()) for (const line of city.net.lines) out.push(...line.cars); return out; }

  /** Command. Looks for districts within reach of the player and plans one new cell per look (planning a city takes 7 to 40 ms; the plan cache makes later looks free). */
  scan(x, z) {
    const g = this.g, terrain = g.world.terrain, kind = NATURAL.find(k => k.name === "city"), reach = REACH + DESPAWN;
    let fresh = 0;
    const add = (key, plan) => this.cities.set(key, {plan, net: buildNetwork(plan.centre[0], plan.centre[1], REACH), y: plan.level + ROAD_TOP});
    for (const [ix, iz] of cellsAround(kind, [x - reach, z - reach, x + reach, z + reach])) {
      const key = `${ix},${iz}`;
      if (this.planned.has(key) || fresh) continue;
      this.planned.add(key); fresh++;
      const plan = planAt(terrain, "city", ix, iz);
      if (plan) add(key, plan);
    }
    for (const req of g.world.extras ?? []) {
      const key = JSON.stringify(req);
      if (req.kind !== "city" || this.planned.has(key)) continue;
      this.planned.add(key);
      add(key, forcedPlan(terrain, req));
    }
  }

  /** Command. One frame: look for districts now and then, step every car, spawn and remove cars round the player. Call once a frame. */
  update(dt) {
    const g = this.g, p = g.player.body;
    this.scanClock -= dt;
    if (this.scanClock <= 0) { this.scanClock = SCAN_EVERY; this.scan(p.x, p.z); }
    this.frame++;
    this.obstacles.length = 0; this.obstacles.push(p);
    for (const asm of g.assemblies.list) { // a car that was taken (parked or driven) is in the street like a walker: cars queue behind it and do not drive through it
      if (!asm.vehicle || asm.kind !== "car") continue;
      const c = asm.controller;
      this.obstacles.push({x: c.centre[0], y: c.centre[1], z: c.centre[2]});
    }
    const walkers = this.walkers?.onRoad;
    if (walkers) for (let i = 0; i < walkers.length; i++) this.obstacles.push(walkers[i]);
    this.spawnClock -= dt;
    const spawnNow = this.spawnClock <= 0;
    if (spawnNow) this.spawnClock = SPAWN_EVERY;
    for (const city of this.cities.values()) {
      if (Math.hypot(p.x - city.plan.centre[0], p.z - city.plan.centre[1]) > REACH + DESPAWN) continue;
      this.stepCity(city, dt, p);
      if (spawnNow) this.spawn(city, p);
    }
  }

  /** Command. Steps every car of a district and removes the ones that left, were left behind, or are stuck far from the player. */
  stepCity(city, dt, p) {
    for (const line of city.net.lines) for (let i = line.cars.length - 1; i >= 0; i--) {
      const car = line.cars[i];
      if (car.stamp === this.frame) continue; // a car that turned on to a street stepped later this frame is not stepped twice
      car.stamp = this.frame;
      const dx = car.x - p.x, dz = car.z - p.z, d2 = dx * dx + dz * dz;
      if (d2 > DESPAWN * DESPAWN || (car.still > STUCK_SECONDS && d2 > STUCK_REMOVE_FROM * STUCK_REMOVE_FROM) || !stepCar(car, dt, this.ctx)) this.remove(car);
    }
  }

  /** Command. Takes a car out of the lanes and lets go of the crossing it holds; its assembly stays (carjack.js turns it into a vehicle). */
  release(car) {
    const list = car.line.cars;
    list.splice(list.indexOf(car), 1);
    releaseBox(car);
    this.g.assemblies.remove(car.asm);
  }

  /** Command. Takes a car out of the lanes and the world. */
  remove(car) { this.release(car); }

  /** Command. Puts a car on the street of a district that holds fewest cars for its length in sight, in the ring round the player, when there is room there. */
  spawn(city, p) {
    let best = null, most = 0;
    for (const line of city.net.lines) {
      const room = visibleLength(line, p.x, p.z, SPAWN_RING[1]) / BLOCKS_PER_CAR - line.cars.length;
      if (room > most) { most = room; best = line; }
    }
    if (!best) return;
    const s = ringSpot(best, p.x, p.z, SPAWN_RING[0], SPAWN_RING[1], Math.random(), Math.random());
    if (Number.isNaN(s)) return;
    const cruise = CRUISE[0] + Math.random() * (CRUISE[1] - CRUISE[0]), speed = spawnSpeed(best, s, cruise);
    if (speed < MIN_SPAWN_SPEED) return;
    const car = newCar(best, s, cruise);
    car.speed = speed; car.y = city.y;
    if (!SOLID[this.g.world.getBlock(Math.floor(car.x), city.y - ROAD_TOP, Math.floor(car.z))]) return; // the street is not loaded here yet
    car.asm = this.build(car, city.y);
    best.cars.push(car);
  }

  /** Command. The assembly of a new car: blocks, pose, owner, and a controller that copies the car's pose into it every step. */
  build(car, y) {
    const taxi = Math.random() < TAXI_SHARE, colour = taxi ? TAXI_COLOUR : CAR_COLOURS[Math.floor(Math.random() * CAR_COLOURS.length)];
    const styles = taxi ? CAR_STYLES.slice(0, TAXI_STYLES) : CAR_STYLES, style = styles[Math.floor(Math.random() * styles.length)];
    const look = {style, colour, taxi};
    const asm = new Assembly({grid: gridFromBlocks(carBlocks(colour, taxi, style), [0, 0, 0]), pos: [0, 0, 0], quat: [0, 0, 0, 1], kind: "traffic_car", name: taxi ? "Taxi" : style === "sedan" ? "Car" : style[0].toUpperCase() + style.slice(1)});
    asm.owner = OWNER; asm.sweep = false; asm.noShadow = true; asm.look = look; // the look: carjack.js builds the same car as a vehicle
    asm.netShared = true; // other players see this car too (net/vehicles.js); each machine also runs its own cars, a car is not matched
    asm.controller = {update: (dt, a) => { void dt; applyPose(car, a, y); }};
    applyPose(car, asm, y); asm.updateTransform();
    if (DRIVER_STYLES.includes(style)) addSeats(asm, "car", {team: "civilian", held: () => 1}); // a driver at the wheel behind the glass
    return this.g.assemblies.add(asm);
  }

  /** Command. Removes every car (the world is closing or a new one starts). */
  stop() {
    for (const car of this.cars) this.remove(car);
    this.cities.clear(); this.planned.clear();
  }
}
