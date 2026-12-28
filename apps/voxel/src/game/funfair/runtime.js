/**
 * Funfairs at run time (main thread), run by the theme parks' class (`game.park.fairs`): while a funfair is near the player this loads its moving rides as assemblies
 * made from block lists (rides.js, and the wheel, carousel and cars of themepark/rides.js): the drop tower, the swing ship, the observation wheel, the carousel and the
 * bumper cars. A seat of a ride is a chair block of the assembly: right click it to sit; while the ride moves the belt holds the rider (`asm.belted()`, which player.js
 * asks before it lets a key stand the rider up), and a ride that moves does not take a new rider. Every ride runs on the world clock, so it is at the same place for every
 * player. The rides belong to this class (`asm.owner`), so they are not saved and are built again the next time a funfair is near.
 */
import {forcedPlan} from "../structures/kinds.js";
import {SCENES} from "./scenes/index.js";
import {blocks} from "../blocks.js";
import {wheelBlocks, gondolaBlocks, carouselBlocks, carBlocks, WheelController, GondolaController, CarouselController, CarController, ArenaCars} from "../themepark/rides.js";
import {towerRingBlocks, shipHullBlocks, cabinBlocks, TowerController, ShipController, ARM_HEIGHT, SHIP_BASE} from "./rides.js";
import {THEMES, bayFrame} from "./layout.js";
import {featureAt, WHEEL_BIG, FAIR_CAROUSEL_SPIN, ARENA_HALF, wheelHubZ} from "./plan.js";

/** A funfair wakes up when the player is this close to its middle (blocks), and is let go beyond the second distance (further, so it does not flicker). */
const LOAD_RADIUS = 110, UNLOAD_RADIUS = 150;
/** Seconds between scans for funfairs near the player. */
const SCAN_PERIOD = 1;
/** The cabin of the wheel holds its rider once it is this high above the platform's floor (blocks). */
const CABIN_BELT_HEIGHT = 2;
/** The cars of the arena: offsets from its middle (x, z) and plaster colour keys, and the heading of the first. */
const CAR_SPOTS = [[-4, -3], [4, -3], [-4, 3], [4, 3]];
/** The colours of the wheel's cabins and of the bumper cars, round and round, after the theme's own: the theme's main colour first. */
const CABIN_COLOURS = ["red", "teal", "yellow", "blue"];
/** Pure function. The colours a theme's cars and cabins wear: its main, accent and trim colours first, then the old four. @example carColours({main: "gray", trim: "white", accent: "red"}).slice(0, 3) // ["gray", "red", "white"] */
const carColours = ({main, trim, accent}) => [main, accent, trim, ...CABIN_COLOURS.filter(c => ![main, accent, trim].includes(c))];

export class FunFairs {
  /**
   * @param {object} game - the Game
   * @param {object} parks - the ThemeParks (the assembly maker and the car boarding are shared)
   */
  constructor(game, parks) { this.g = game; this.parks = parks; this.fairs = new Map(); this.forced = new Map(); this.scanT = 0; }

  /**
   * Command. Makes the moving parts of a scene feature (scenes/): each assembly spec becomes an assembly with its controller; a spec with `seats` "belt" holds its riders while its
   * controller says it moves, "free" lets riders sit and stand any time. Returns the steppers (objects with `step(dt)`) the scene wants run every frame.
   */
  loadScene(fair, scene, R, name) {
    const out = scene.rides?.(R);
    if (!out) return;
    out.assemblies.forEach((spec, i) => {
      const asm = this.parks.assembly(spec.cells, spec.kind, spec.name, spec.at, spec.controller);
      fair.asms.push(asm);
      if (spec.seats === "belt") this.seats(asm, () => { const st = spec.controller.state(); return st.moving ?? st.belted; }); // a spinner says `moving`, the drop ring `belted`
      else if (spec.seats === "free") { asm.canSit = true; asm.belted = () => false; asm.onSeat = () => true; }
      if (spec.netKey) { asm.netKey = `${name}/${spec.netKey}${i}`; asm.netQuiet = true; } // the same vehicle on every machine; shared online only while a player drives it (net/vehicles.js)
    });
    fair.steppers.push(...out.steppers);
  }

  /** Query. The plans of the funfairs within `radius` of a spot: natural ones (plan cards from the planner worker) and the forced ones of the world's requests. */
  nearPlans(x, z, radius) {
    const terrain = this.g.world.terrain, found = [...this.g.world.scout.plans("funfair", [x - radius, z - radius, x + radius, z + radius]) ?? []];
    for (const req of this.g.world.extras ?? []) {
      if (req.kind !== "funfair") continue;
      const key = JSON.stringify(req);
      if (!this.forced.has(key)) this.forced.set(key, forcedPlan(terrain, req));
      found.push(this.forced.get(key));
    }
    return found.filter(plan => Math.hypot(plan.centre[0] - x, plan.centre[1] - z) <= radius);
  }

  /** Command. Wakes the funfairs that came near and puts to sleep those that went far. */
  scan(x, z) {
    for (const plan of this.nearPlans(x, z, LOAD_RADIUS)) {
      const key = plan.park.origin.join(",");
      if (!this.fairs.has(key)) this.fairs.set(key, this.load(plan));
    }
    for (const [key, fair] of this.fairs) if (Math.hypot(fair.plan.centre[0] - x, fair.plan.centre[1] - z) > UNLOAD_RADIUS) { this.unload(fair); this.fairs.delete(key); }
  }

  /**
   * Command. Makes a ride seat its riders: the assembly takes a right click on a seat block, holds the rider while `belted()` and says so to a rider who tries to board a moving ride.
   *
   * @param {object} asm @param {() => boolean} belted - whether the ride is moving
   */
  seats(asm, belted) {
    asm.canSit = true;
    asm.belted = belted;
    asm.onSeat = () => { if (belted()) { this.g.say("The ride is moving: wait for it to stop"); return false; } return true; };
  }

  /** Command. Builds the rides of a funfair. */
  load(plan) {
    const O = plan.park.origin, look = THEMES[plan.park.theme], {colours} = look, fair = {plan, O, asms: [], arena: null, steppers: []}, add = asm => { fair.asms.push(asm); return asm; };
    for (const feature of plan.park.features) {
      const [cx, cz] = featureAt(feature), x = O[0] + cx, z = O[2] + cz, name = `fair/${O.join(",")}/${feature.kind}`, cabinKeys = carColours(colours);
      if (SCENES[feature.kind]) this.loadScene(fair, SCENES[feature.kind], {frame: {O, centre: [cx, cz], front: bayFrame(feature.bay).front[0]}, look, seed: plan.park.origin.join(","), name}, name);
      else if (feature.kind === "tower") {
        const ctrl = new TowerController([x, O[1], z]);
        this.seats(add(this.parks.assembly(towerRingBlocks(colours), "funfair_tower", "Drop tower", [x, O[1], z], ctrl)), () => ctrl.state().belted);
      } else if (feature.kind === "ship") {
        const ctrl = new ShipController([x + 0.5, O[1] + SHIP_BASE + ARM_HEIGHT + 1.5, z + 0.5]), asm = add(this.parks.assembly(shipHullBlocks(colours), "funfair_ship", "Swing ship", [x, O[1] + SHIP_BASE, z], ctrl));
        this.seats(asm, () => ctrl.state().belted);
      } else if (feature.kind === "wheel") {
        const hub = {x, y: O[1] + WHEEL_BIG.hubY, z: O[2] + wheelHubZ(cz), radius: WHEEL_BIG.radius};
        const wheel = add(this.parks.assembly(wheelBlocks(WHEEL_BIG.radius, colours), "funfair_wheel", "Observation wheel", [hub.x, hub.y, hub.z], new WheelController(WHEEL_BIG.spin)));
        for (let k = 0; k < WHEEL_BIG.cabins; k++) {
          const ctrl = new GondolaController(wheel, k, WHEEL_BIG.cabins, hub), cabin = add(this.parks.assembly(cabinBlocks(cabinKeys[k % cabinKeys.length]), "funfair_cabin", "Cabin", ctrl.pivot(0), ctrl));
          this.seats(cabin, () => cabin.pos[1] > O[1] + 1 + CABIN_BELT_HEIGHT);
        }
      } else if (feature.kind === "carousel") {
        add(this.parks.assembly(carouselBlocks(colours), "funfair_carousel", "Carousel", [x, O[1], z], new CarouselController(FAIR_CAROUSEL_SPIN)));
      } else if (feature.kind === "cars") {
        const cars = CAR_SPOTS.map(([dx, dz], i) => {
          const colour = cabinKeys[i % cabinKeys.length], ctrl = new CarController({x: x + dx, y: O[1] + 1, z: z + dz, yaw: i * Math.PI / 2}), car = add(this.parks.assembly(carBlocks(colour), "funfair_car", "Bumper car", [ctrl.s.x, ctrl.y, ctrl.s.z], ctrl));
          car.netKey = `${name}/car${i}`; car.netQuiet = true; // the same car on every machine; shared online only while a player drives it (net/vehicles.js)
          return car;
        });
        fair.arena = new ArenaCars({x0: x - ARENA_HALF.x + 1, x1: x + ARENA_HALF.x, z0: z - ARENA_HALF.z + 1, z1: z + ARENA_HALF.z}, cars);
      }
    }
    return fair;
  }

  /** Command. Removes everything of a funfair. */
  unload(fair) {
    const am = this.g.assemblies;
    if (am.helm && fair.asms.includes(am.helm)) { am.helm.controller.release?.(); am.helm = null; }
    for (const asm of fair.asms) if (!asm.dead) am.remove(asm);
  }

  /** Command. A new world is starting or the world closes: forget the funfairs. */
  stop() {
    for (const fair of this.fairs.values()) this.unload(fair);
    this.fairs.clear(); this.forced.clear();
  }

  /** Command. One frame: scans for funfairs and steps the car arenas. Call before the assemblies step. */
  update(dt) {
    const p = this.g.player;
    this.scanT -= dt;
    if (this.scanT <= 0) { this.scanT = SCAN_PERIOD; this.scan(p.body.x, p.body.z); }
    for (const fair of this.fairs.values()) { fair.arena?.step(dt); for (const s of fair.steppers) s.step(dt); }
  }

  /** Command. Right button on a bumper car: get in and take the wheel. Returns true when the click was used. */
  use(interact, held, p) {
    if (!this.fairs.size || this.g.rails.ride || (p.sneaking && held)) return false;
    const hit = interact.asmTarget;
    if (hit?.kind === "block" && (hit.asm.kind === "funfair_car" || hit.asm.kind === "funfair_kart") && blocks[hit.id].helm) { this.parks.enterCar(hit.asm); return true; }
    return false;
  }
}
