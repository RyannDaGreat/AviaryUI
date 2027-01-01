/**
 * Vehicles: the per-world manager. It spawns the vehicles a generated place carries (army depots, police lots, checkpoints) once when the player
 * comes near, brings saved ones back, lets the player get in and out (right click the console, or the C key beside one), fills tanks from fuel cans
 * and reads out the dashboard for the Hud.
 */
import {NATURAL, cellsAround} from "../structures.js";
import {blocks} from "../blocks.js";
import {buildVehicle, FUEL_FULL} from "./drive.js";
import {VEHICLES} from "./models.js";
import {FUEL_CAN} from "../military/items.js";
import {Traffic} from "./traffic.js";
import {Citizens} from "./citizens.js";
import {cardLead} from "../structures/cards.js";
import {takeNearest} from "../hijack/index.js";
import {jackCar} from "./carjack.js";

/** Kinds of place whose plans may carry vehicles (`plan.vehicles`: [{kind, x, y, z, yaw, palette}]), and how far around the player they are read (blocks). */
const PLACE_KINDS = ["army_camp", "police_station", "checkpoint", "gun_shop"];
const SCAN_RADIUS = 96, SCAN_PERIOD = 1;
/** The C key enters the nearest vehicle within this many blocks of the player. */
const ENTER_RANGE = 6;
/** A street car is taken by C only when its floor is within this many blocks of the player's feet (not a car on the road under a bridge). */
const STREET_CAR_REACH_Y = 3;
/** On leaving, the player is put this many blocks from the middle sideways, and the search tries the other side, then the back. */
const EXIT_GAP = 1.4;
/** Pure function. Key of a vehicle of a plan, remembered once it has been spawned. @example spawnKey("army_camp", 2, -1, 0) // "army_camp:2,-1:0" */
export const spawnKey = (kind, ix, iz, n) => `${kind}:${ix},${iz}:${n}`;

export class Vehicles {
  /**
   * @param {object} game
   * @param {{spawned?: string[]}} [spec] - saved state
   */
  constructor(game, spec) {
    this.g = game;
    this.spawned = new Set(spec?.spawned ?? []);
    this.scanClock = 0; this.keyHeld = false; // keyHeld: the press was already used (a slow frame runs several updates, all of which see the same press)
    this.pending = [];
    this.traffic = new Traffic(game); // taxis and cars on the streets of a city (traffic.js)
    this.citizens = new Citizens(game, this.traffic); // people on the sidewalks of a city (citizens.js)
    this.traffic.walkers = this.citizens; // cars stop for the ones on the road
    for (const kind of Object.keys(VEHICLES)) {
      game.assemblies.registerKind(kind, (json, assemblies) => {
        const c = json.controller, asm = buildVehicle(game, {kind, centre: c.centre, yaw: c.yaw, palette: c.palette, id: json.id, state: c});
        asm.setPose(json.pos, json.quat);
        return assemblies.add(asm);
      });
    }
  }

  /** Query. Every vehicle assembly in the world. */
  get all() { return this.g.assemblies.list.filter(a => a.vehicle); }

  /** Query. The vehicle the player drives, or null. */
  get driven() { const h = this.g.assemblies.helm; return h?.vehicle ? h : null; }

  /** Query. Whether the player is driving. */
  get driving() { return !!this.driven; }

  /**
   * Command. Puts a vehicle in the world.
   *
   * @param {string} kind - "tank", "jeep" or "police_car"
   * @param {number[]} centre - middle of the footprint at floor level [x, y, z]
   * @param {number} yaw - heading (0 faces north, -z)
   * @param {string} [palette] - "forest", "desert" or "snow"
   * @param {string} [netKey] - the same on every machine for a vehicle of a place (online sharing)
   * @param {object} [state] - controller state: `crew: {kind, size}` puts enemies at the controls (crew.js), `health`
   * @returns {import("../assembly/assembly.js").Assembly}
   */
  spawn(kind, centre, yaw = 0, palette = "forest", netKey = undefined, state = undefined) {
    const asm = buildVehicle(this.g, {kind, centre, yaw, palette, state});
    asm.netKey = netKey; // a vehicle of a place is on every machine online: one key names it everywhere (net/vehicles.js)
    return this.g.assemblies.add(asm);
  }

  /** Command. A vehicle a generated place carries ({vehicle, x, y, z, yaw, key}, from space/terrain.js): put in the world once, however often its column reloads. */
  adopt(s) {
    const key = `site:${s.vehicle}:${s.key}`;
    if (this.spawned.has(key)) return;
    this.spawned.add(key);
    this.spawn(s.vehicle, [s.x, s.y, s.z], s.yaw, "forest", key);
  }

  /** Command. One frame: the enter and leave key, the scan for vehicles of places near the player. */
  update(dt) {
    const g = this.g;
    const pressed = g.input.wasPressed("vehicle");
    if (pressed && !this.keyHeld && !g.player.dead) { if (this.driving) this.exit(); else this.enterNearest(); }
    this.keyHeld = pressed;
    if (this.driving && g.player.dead) this.exit();
    this.citizens.update(dt);
    this.traffic.update(dt);
    this.scanClock -= dt;
    if (this.scanClock <= 0) { this.scanClock = SCAN_PERIOD; this.scan(); }
    const next = this.pending.shift();
    if (next) this.load(next);
  }

  /** Command (sends questions to the planner worker for cells it does not know). Asks the cards of the cells around the player a card's time ahead of the scan radius, so the cell is answered by the time the player is within it: no vehicle appears late on ground in view. Also called while the world loads (game.js), so the spawn area's cards are there when the loading screen ends. */
  askCards() {
    const g = this.g, [px, pz] = [g.player.body.x, g.player.body.z], lead = SCAN_RADIUS + cardLead(g.world.topSpeed ?? 0);
    for (const name of PLACE_KINDS) g.world.scout.plans(name, [px - lead, pz - lead, px + lead, pz + lead]);
  }

  /** Command. Queues the plans of the cells near the player that carry vehicles. */
  scan() {
    const g = this.g, [px, pz] = [g.player.body.x, g.player.body.z];
    Vehicles.prototype.askCards.call(this); // (by prototype: tests/vehicle_cards.mjs runs scan on a stand-in)
    for (const name of PLACE_KINDS) {
      const kind = NATURAL.find(k => k.name === name);
      for (const [ix, iz] of cellsAround(kind, [px - SCAN_RADIUS, pz - SCAN_RADIUS, px + SCAN_RADIUS, pz + SCAN_RADIUS])) {
        if (!this.pending.some(p => p.name === name && p.ix === ix && p.iz === iz) && !this.seen?.has(`${name}:${ix},${iz}`)) this.pending.push({name, ix, iz});
      }
    }
  }

  /**
   * Command. Reads one plan and spawns the vehicles that are not in the world yet. The plan comes as a plan card from the planner worker (structures/cards.js: the data of the
   * plan, which is all this reads); planning a cold cell on the page's thread took up to a second of one frame. A cell the worker has not answered for goes back to the end of the queue.
   */
  load(item) {
    const {name, ix, iz} = item, answer = this.g.world.scout.cells(name, [[ix, iz]]);
    if (!answer) { this.pending.push(item); return; }
    const [plan] = answer;
    (this.seen ??= new Set()).add(`${name}:${ix},${iz}`);
    for (const [n, v] of (plan?.vehicles ?? []).entries()) {
      const key = spawnKey(name, ix, iz, n);
      if (this.spawned.has(key)) continue;
      this.spawned.add(key);
      this.spawn(v.kind, [v.x, v.y, v.z], v.yaw, v.palette, key, v.crew ? {crew: v.crew} : undefined);
    }
  }

  /** Command. Right click on a vehicle block: a fuel can fills it, the console takes the driver. Returns true when the click was used. */
  use(hit, held) {
    if (hit?.kind === "block" && hit.asm.kind === "traffic_car") return this.carjack(hit.asm); // a street car: the driver is thrown out and you take the wheel
    if (!hit || hit.kind !== "block" || !hit.asm.vehicle) return false;
    const asm = hit.asm, spec = VEHICLES[asm.kind], c = asm.controller;
    if (held?.key === "fuel_can") {
      if (!spec.fuel) { this.g.say(`${spec.name} needs no fuel`); return true; }
      if (c.fuel >= FUEL_FULL) { this.g.say("The tank is full"); return true; }
      c.fuel = Math.min(FUEL_FULL, c.fuel + FUEL_CAN);
      if (this.g.player.mode === "survival") this.g.inventory.takeOne(this.g.inventory.selected);
      this.g.sound("fuel_pour", ...asm.toWorld([0.5, 1, 0.5]));
      this.g.say("Filled the tank");
      return true;
    }
    if (blocks[hit.id].helm || spec.helmAnywhere) { this.enter(asm); return true; }
    return false;
  }

  /**
   * Command. Carjacks a street car (carjack.js) and takes the wheel. @param {object} asm - a street car assembly @returns {boolean} whether a car was taken
   */
  carjack(asm) {
    const car = jackCar(this.g, asm);
    if (!car) return false;
    this.enter(car);
    this.g.say("You took the car. The driver jumped out and ran off");
    return true;
  }

  /**
   * Command. A shot at a street car's driver or hull: the driver bails out of the car (carjack.js) and leaves it empty. @param {object} asm - a street car assembly @returns {object|null} the car, now a vehicle
   */
  scareDriver(asm) {
    const car = jackCar(this.g, asm);
    if (car) this.g.say("The driver jumps out");
    return car;
  }

  /** Command. The player gets in: moved to the driver's cell, takes the helm (the assemblies manager feeds the keys to the controller). */
  enter(asm) {
    const g = this.g, spec = VEHICLES[asm.kind], [sx, sy, sz] = spec.stand, crewed = !!asm.controller.crew;
    asm.controller.evict(); // an enemy crew still at the controls jumps out first (the seats empty)
    const [x, y, z] = asm.toWorld([sx + 0.5, sy, sz + 0.5]);
    if (g.assemblies.helm) g.assemblies.helm.controller.release?.();
    g.player.teleport(x, y, z);
    g.player.yaw = asm.controller.yaw;
    g.assemblies.takeHelm(asm);
    if (crewed) g.say(`You took the controls of the ${spec.name.toLowerCase()}`);
    g.sound("car_door", x, y, z);
    if (spec.fuel === 0 || asm.controller.fuel > 0) g.sound("engine_start", x, y, z);
    else g.say("Out of fuel. Right click with a fuel can");
  }

  /** Command. The nearest vehicle within range takes the player. */
  enterNearest() {
    if (takeNearest(this.g)) return; // an unattended plane, helicopter or ship whose crew bailed out (hijack/index.js)
    const p = this.g.player.body;
    let best = null, bestD = ENTER_RANGE;
    for (const car of this.traffic.cars) { // a street car within reach is carjacked before any parked vehicle
      const d = Math.hypot(car.x - p.x, car.z - p.z) - VEHICLES.car.halfLen;
      if (d < bestD && Math.abs(car.asm.pos[1] - p.y) < STREET_CAR_REACH_Y) { this.carjack(car.asm); return; }
    }
    for (const asm of this.all) {
      const [cx, , cz] = asm.controller.centre, d = Math.hypot(cx - p.x, cz - p.z) - VEHICLES[asm.kind].halfLen;
      if (d < bestD) { best = asm; bestD = d; }
    }
    if (best) this.enter(best);
  }

  /** Command. The player gets out beside the vehicle, on the first side with room and ground. */
  exit() {
    const g = this.g, asm = this.driven;
    if (!asm) return;
    const c = asm.controller, spec = VEHICLES[asm.kind];
    c.release(); g.assemblies.helm = null;
    const [cx, cy, cz] = c.centre;
    for (const side of [1, -1]) {
      const [x, z] = [cx + Math.cos(c.yaw) * side * (spec.halfWid + EXIT_GAP), cz - Math.sin(c.yaw) * side * (spec.halfWid + EXIT_GAP)];
      for (let y = Math.floor(cy) + 2; y > Math.floor(cy) - 4; y--) {
        const solid = blocks[g.world.getBlock(Math.floor(x), y - 1, Math.floor(z))]?.solid, free = !blocks[g.world.getBlock(Math.floor(x), y, Math.floor(z))]?.solid && !blocks[g.world.getBlock(Math.floor(x), y + 1, Math.floor(z))]?.solid;
        if (solid && free) { g.player.teleport(x, y, z); g.sound("car_door", x, y, z); g.say("Out of the vehicle"); return; }
      }
    }
    g.player.teleport(cx, cy + spec.height + 1, cz); // no room at the sides: on top
    g.sound("car_door", cx, cy, cz);
  }

  /** Query. The readout of the driven vehicle for the Hud, or null. */
  info() {
    const asm = this.driven;
    if (!asm) return null;
    const c = asm.controller, spec = VEHICLES[asm.kind];
    return {name: spec.name, speed: Math.abs(c.speed), fuel: spec.fuel ? c.fuel : -1, fuelMax: FUEL_FULL, shells: spec.turret?.rounds ? c.shells + (this.g.inventory.count("tank_shell") || 0) : -1, reload: c.reload, siren: asm.kind === "police_car" ? c.siren : null};
  }

  /** Query. The share of a blast's harm that reaches the player: 1 on foot, less for a driver shut in a hull (models.js `cover`). */
  blastCover() { const asm = this.driven; return asm && !asm.controller.wrecked ? VEHICLES[asm.kind].cover : 1; }

  /** Query. Lights of sirens for the dynamic light list. */
  lights() { return this.all.map(a => a.controller.light?.()).filter(Boolean); }

  /** Query. Saved state: which plan vehicles were already spawned (the vehicles themselves are saved with the assemblies). */
  toJSON() { return {spawned: [...this.spawned]}; }

  /** Command. Leaving a world: drop the driver's helm (the assemblies are freed by their manager). */
  stop() { this.pending = []; this.seen = null; this.traffic.stop(); this.citizens.stop(); }
}

