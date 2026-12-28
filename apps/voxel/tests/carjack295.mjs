// Carjacking a city car (vehicles/carjack.js, owner R267): the street car leaves the lanes and becomes a real drivable `car` vehicle, the driver steps out alive and runs, the player takes the wheel,
// a shot makes the driver bail and leaves the car empty, the car keeps its look and is saved, other cars brake for it.
// Run: node apps/voxel/tests/carjack295.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {Traffic} from "../src/game/vehicles/traffic.js";
import {Vehicles} from "../src/game/vehicles/index.js";
import {buildVehicle} from "../src/game/vehicles/drive.js";
import {jackCar, carPose, DRIVER_KIND} from "../src/game/vehicles/carjack.js";
import {carBlocks, carPalette, parseCarPalette, vehicleBlocks, VEHICLES, CAR_STYLES} from "../src/game/vehicles/models.js";
import {hitVehicle} from "../src/game/vehicles/armor.js";
import {obstacleSpeed} from "../src/game/vehicles/lanes.js";
import {Assemblies} from "../src/game/assembly/manager.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- pure parts ---------- */
check("carPalette round trip", CAR_STYLES.every(s => { const p = parseCarPalette(carPalette(s, "blue", false)); return p.style === s && p.colour === "blue" && !p.taxi; }) && parseCarPalette(carPalette("hatch", "yellow", true)).taxi);
check("an unknown palette is a red sedan", JSON.stringify(parseCarPalette("forest")) === JSON.stringify({style: "sedan", colour: "red", taxi: false}));
check("vehicleBlocks('car') is the street car's blocks", vehicleBlocks("car", "van/green").length === carBlocks("green", false, "van").length && vehicleBlocks("car", "hatch/yellow/taxi").length === carBlocks("yellow", true, "hatch").length);
check("the car spec fits the street car's footprint (5 long, 3 wide minus the edge probes) and takes the driver at any block", VEHICLES.car.halfLen === 2.5 && VEHICLES.car.halfWid === 1.4 && VEHICLES.car.helmAnywhere === true);
check("carPose: the lane car's place, heading and speed", JSON.stringify(carPose({x: 10, z: 20, hx: 0, hz: -1, speed: 6}, 65)) === JSON.stringify({centre: [10, 65, 20], yaw: 0, speed: 6}));

/* ---------- a game with a real street car ---------- */
function makeGame() {
  const said = [], spawned = [];
  const g = {said, spawned, playTime: 0, renderer: {opaqueMaterial: new THREE.MeshBasicMaterial()}, finds: {people: {lightAt: () => 1}}, projectiles: {fire() {}},
    say: m => said.push(m), sound() {}, rayShot: () => null, particles: {add() {}, burst() {}}, explode() {}, world: {getBlock: (x, y) => (y < 64 ? 1 : 0), raycast: () => null, terrain: {}},
    mobs: {list: [], near: () => [], spawn: (kind, x, y, z) => { const m = {kind, body: {x, y, z, vx: 0, vy: 0, vz: 0}, health: 10, def: {}}; spawned.push(m); return m; }},
    player: {body: {x: 100, y: 65, z: 100}, seat: null, dead: false, yaw: 0, teleport(x, y, z) { Object.assign(this.body, {x, y, z}); }}};
  const A = {g, helm: null, list: [], releaseHelmOnUse() { this.helm = null; }, takeHelm(asm) { return Assemblies.prototype.takeHelm.call(A, asm); }, add(asm) { asm.manager = {g, world: g.world}; this.list.push(asm); return asm; },
    remove(asm) { this.list.splice(this.list.indexOf(asm), 1); asm.disposed = true; }};
  g.assemblies = A;
  const traffic = new Traffic(g), line = {cars: []}, self = {g, traffic};
  traffic.cities.set("t", {net: {lines: [line]}});
  self.spawn = (kind, centre, yaw, palette, key, state) => g.assemblies.add(buildVehicle(g, {kind, centre, yaw, palette, state}));
  self.enter = Vehicles.prototype.enter; self.carjack = Vehicles.prototype.carjack; self.scareDriver = Vehicles.prototype.scareDriver;
  g.military = {vehicles: self};
  return {g, traffic, line, self};
}
function streetCar({g, traffic, line}, style = "sedan", x = 100, z = 98) {
  const car = {x, z, hx: 0, hz: -1, speed: 6, line, holds: null};
  car.asm = traffic.build(car, 64.5 + 0.5);
  line.cars.push(car);
  car.asm.parts.forEach(p => p.update(0.05, car.asm));
  return car;
}

{
  const w = makeGame(), car = streetCar(w), asm = car.asm;
  check("a street car is in the lanes, with a look and a driver figure", w.traffic.cars.length === 1 && asm.kind === "traffic_car" && !!asm.look && asm.seatState?.figs?.length === 1);
  const taken = w.self.carjack(asm);
  const list = w.g.assemblies.list, v = w.g.assemblies.helm;
  check("carjack: the street car is gone from the lanes and the world", taken && w.traffic.cars.length === 0 && !list.includes(asm) && asm.disposed);
  check("in its place is a drivable car at the same spot, heading and speed, and the player holds the wheel", v?.kind === "car" && v.vehicle && list.includes(v) && Math.hypot(v.controller.centre[0] - 100, v.controller.centre[2] - 98) < 1e-9 && v.controller.yaw === 0 && v.controller.speed === 6);
  check("the driver stepped out alive, as a gnome, and runs from the car", w.g.spawned.length === 1 && w.g.spawned[0].kind === DRIVER_KIND && w.g.spawned[0].fleeTimer > 0 && w.g.spawned[0].health > 0);
  check("it says what happened", w.g.said.some(m => m.startsWith("You took the car")));
  const c = v.controller, before = c.speed; c.keys = {fwd: 1, turn: 0, hop: false}; c.update(0.5, v);
  check("the car drives: forward throttle speeds it up, and it moves forward (-z)", c.speed > before && c.centre[2] < 98, `speed ${c.speed.toFixed(1)}`);
  const json = JSON.parse(JSON.stringify(v.controller.toJSON()));
  check("it is saved with its look and comes back the same", json.kind === "car" && parseCarPalette(json.palette).style === asm.look.style && v.owner === undefined);
  check("a street car's look is its vehicle's palette", json.palette === carPalette(asm.look.style, asm.look.colour, asm.look.taxi));
}

/* ---------- every style, a van and a truck have no figure but somebody drives ---------- */
for (const style of CAR_STYLES) {
  const w = makeGame(), car = streetCar(w);
  car.asm.look = {style, colour: "teal", taxi: false};
  const v = jackCar(w.g, car.asm);
  check(`${style}: carjacked into a car with its blocks, one driver out`, v.kind === "car" && v.vehicle && w.g.spawned.length === 1 && w.traffic.cars.length === 0);
}

/* ---------- shots ---------- */
{
  const w = makeGame(), car = streetCar(w), asm = car.asm;
  const v = w.self.scareDriver(asm);
  check("a shot at the car: the driver jumps out, the car stays in the world, empty, nobody at the wheel", v?.kind === "car" && w.g.assemblies.helm === null && w.g.spawned.length === 1 && w.g.assemblies.list.includes(v) && !v.controller.crew);
  const h0 = v.controller.health; hitVehicle(w.g, v, {lx: 1, ly: 1, lz: 1, id: 1, x: 0, y: 0, z: 0}, 5, v.toWorld([0.5, 1, 0.5]));
  check("and then takes the hit like any vehicle", v.controller.health < h0);
  const next = w.self.scareDriver({kind: "traffic_car", look: {}}); void next;
}

/* ---------- other cars stop for a taken car ---------- */
{
  const w = makeGame(), a = streetCar(w, "sedan", 100, 98), behind = {x: 100, y: 65, z: 105, hx: 0, hz: -1, halfLen: 2.5, speed: 6, cruise: 8};
  const v = jackCar(w.g, a.asm), c = v.controller;
  w.traffic.update = Traffic.prototype.update;
  const ob = [{x: c.centre[0], y: c.centre[1], z: c.centre[2]}];
  check("a lane car behind the taken car brakes for it (obstacleSpeed), and a clear road does not", obstacleSpeed(behind, ob) < 8 && obstacleSpeed(behind, []) === Infinity);
  const run = new Traffic(w.g); run.scanClock = 1e9; run.spawnClock = 1e9; run.cities.clear();
  run.update(0.05);
  check("Traffic.update lists a car vehicle among the obstacles (and not a jeep or a tank)", run.obstacles.some(o => o.x === c.centre[0] && o.z === c.centre[2]) && run.obstacles.length === 2);
}

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
