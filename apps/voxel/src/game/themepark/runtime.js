/**
 * Theme parks at run time (main thread): the hook the game owns (`game.park`). The generator draws the ground, walks, stalls and
 * supports (plan.js); this class adds what blocks cannot be, while a park is near the player: the coaster's rails (a spline track on the
 * rail network, so it rides like any track of rails/), the Ferris wheel with its gondolas, the carousel, the bumper cars, and the games.
 *
 * It reads the same plans the generator drew, as plan cards from the planner worker (planner.js; a request's own plan comes from `forcedPlan`), like vignettes/runtime.js. The moving rides are assemblies made from block lists
 * (rides.js); they belong to this class (`asm.owner`), so they are not saved and are built again the next time a park is near.
 */
import {forcedPlan} from "../structures/kinds.js";
import {blocks} from "../blocks.js";
import {skyState} from "../render.js";
import {rayBox} from "../vignettes/pick.js";
import {coasterTrack} from "./coaster.js";
import {trackMesh} from "./trackmesh.js";
import {WHEEL, CAROUSEL, ARENA, CARS, STALLS} from "./layout.js";
import {wheelBlocks, gondolaBlocks, carouselBlocks, carBlocks, WheelController, GondolaController, CarouselController, CarController, ArenaCars} from "./rides.js";
import {ROUNDS} from "./games.js";
import {GreatCoasters} from "../coasters/runtime.js"; // the long coasters, which stream their rails by segment (coasters/)
import {FunFairs} from "../funfair/runtime.js"; // the funfairs: tower, ship, observation wheel, carousel, bumper cars (funfair/)

/** A park wakes up when the player is this close to its middle (blocks), and is let go beyond the second distance (further, so it does not flicker). */
const LOAD_RADIUS = 110, UNLOAD_RADIUS = 150;
/** Seconds between scans for parks near the player. */
const SCAN_PERIOD = 1;
/** How far the player can reach to start a game or play a round (blocks), and how near a stall the player must be for its name to be announced and to hear of the game. */
const USE_REACH = 5, STALL_NEAR = 4, STALL_FAR = 9;
/** What each game says when you walk up to it. */
const GAME_TEXT = {rings: "Ring toss", gallery: "Shooting gallery", mole: "Whack-a-mole"};
/** The colours of the gondolas, round and round. */
const GONDOLA_COLOURS = ["red", "teal", "yellow", "blue"];
/** Day light the coaster's rails are shaded by: never darker than this share of full colour. */
const TRACK_MIN_BRIGHT = 0.4;

export class ThemeParks {
  /** @param {object} game - the Game */
  constructor(game) {
    this.g = game;
    this.parks = new Map(); this.forced = new Map();
    this.scanT = 0; this.announced = new Set();
    this.owner = {id: "themepark"};
    /** The great coasters near the player: their own scan and streaming (coasters/runtime.js). */
    this.coasters = new GreatCoasters(game);
    /** The funfairs near the player (funfair/runtime.js); they make their assemblies through this class. */
    this.fairs = new FunFairs(game, this);
  }

  /* ---------------- finding parks ---------------- */

  /**
   * Query. The plans of the parks within `radius` of a spot: natural ones from the town cells around and the forced ones of the world's requests. A natural park
   * comes as a plan card (structures/cards.js: where it stands, `park.origin` and `centre`, which is all this class reads of it), planned by the planner worker;
   * until the worker has answered, only the forced parks are found and the next scan asks again.
   */
  nearPlans(x, z, radius) {
    const terrain = this.g.world.terrain, found = [...this.g.world.scout.plans("themepark", [x - radius, z - radius, x + radius, z + radius]) ?? []];
    for (const req of this.g.world.extras ?? []) {
      if (req.kind !== "themepark") continue;
      const key = JSON.stringify(req);
      if (!this.forced.has(key)) this.forced.set(key, forcedPlan(terrain, req));
      found.push(this.forced.get(key));
    }
    return found.filter(plan => Math.hypot(plan.centre[0] - x, plan.centre[1] - z) <= radius);
  }

  /** Command. Wakes the parks that came near and puts to sleep those that went far. */
  scan(x, z) {
    for (const plan of this.nearPlans(x, z, LOAD_RADIUS)) {
      const key = plan.park.origin.join(",");
      if (!this.parks.has(key)) this.parks.set(key, this.load(plan));
    }
    for (const [key, park] of this.parks) if (Math.hypot(park.plan.centre[0] - x, park.plan.centre[1] - z) > UNLOAD_RADIUS) { this.unload(park); this.parks.delete(key); }
  }

  /* ---------------- making a park ---------------- */

  /** Command. Makes an assembly of a local block list at a world pose. */
  assembly(list, kind, name, pose, controller) {
    const asm = this.g.assemblies.createAssembly(list, [0, 0, 0], {kind, name});
    asm.owner = this.owner; asm.controller = controller; asm.shadowPeriod = 1;
    asm.setPose(pose);
    return asm;
  }

  /** Command. Builds the coaster, wheel, carousel, cars and games of a park. */
  load(plan) {
    const g = this.g, O = plan.park.origin, park = {plan, O, asms: [], rounds: [], arena: null};
    park.track = coasterTrack(O);
    g.rails.net.addSpline(park.track);
    park.mesh = trackMesh(park.track);
    g.renderer.scene.add(park.mesh.mesh);

    const hub = {x: O[0] + WHEEL.x, y: O[1] + WHEEL.y, z: O[2] + WHEEL.z, radius: WHEEL.radius};
    const wheel = this.assembly(wheelBlocks(WHEEL.radius), "themepark_wheel", "Ferris wheel", [hub.x, hub.y, hub.z], new WheelController(WHEEL.spin));
    park.asms.push(wheel);
    for (let k = 0; k < WHEEL.gondolas; k++) {
      const ctrl = new GondolaController(wheel, k, WHEEL.gondolas, hub);
      park.asms.push(this.assembly(gondolaBlocks(GONDOLA_COLOURS[k % GONDOLA_COLOURS.length]), "themepark_gondola", "Gondola", ctrl.pivot(0), ctrl));
    }
    park.asms.push(this.assembly(carouselBlocks(), "themepark_carousel", "Carousel", [O[0] + CAROUSEL.x, O[1], O[2] + CAROUSEL.z], new CarouselController(CAROUSEL.spin)));

    const cars = CARS.map(([x, z, colour], i) => {
      const ctrl = new CarController({x: O[0] + x, y: O[1] + 1, z: O[2] + z, yaw: i * Math.PI / 2});
      const car = this.assembly(carBlocks(colour), "themepark_car", "Bumper car", [ctrl.s.x, ctrl.y, ctrl.s.z], ctrl);
      car.netKey = `park/${O.join(",")}/car${i}`; car.netQuiet = true; // the same car on every machine; shared online only while a player drives it (net/vehicles.js)
      return car;
    });
    park.asms.push(...cars);
    park.arena = new ArenaCars({x0: O[0] + ARENA.x0 + 1, x1: O[0] + ARENA.x1, z0: O[2] + ARENA.z0 + 1, z1: O[2] + ARENA.z1}, cars);
    for (const stall of STALLS) park.rounds.push(new ROUNDS[stall.game](g, stall, O));
    return park;
  }

  /** Command. Removes everything of a park. */
  unload(park) {
    this.g.rails.net.removeSpline(park.track.id);
    this.g.renderer.scene.remove(park.mesh.mesh); park.mesh.dispose();
    if (this.g.assemblies.helm && park.asms.includes(this.g.assemblies.helm)) { this.g.assemblies.helm.controller.release?.(); this.g.assemblies.helm = null; }
    for (const asm of park.asms) if (!asm.dead) this.g.assemblies.remove(asm);
    for (const round of park.rounds) round.dispose();
  }

  /** Command. A new world is starting or the world closes: forget the parks. */
  stop() {
    if (!this.g.rails) return;
    this.coasters.stop();
    this.fairs.stop();
    for (const park of this.parks.values()) this.unload(park);
    this.parks.clear(); this.forced.clear(); this.announced.clear();
  }

  /* ---------------- per frame ---------------- */

  /** Command. One frame: scans for parks, steps the arena, the games, and tells of a game you walk up to. Call before the assemblies step. */
  update(dt) {
    const p = this.g.player;
    this.coasters.update(dt);
    this.fairs.update(dt);
    this.scanT -= dt;
    if (this.scanT <= 0) { this.scanT = SCAN_PERIOD; this.scan(p.body.x, p.body.z); }
    for (const park of this.parks.values()) {
      park.arena.step(dt);
      for (const round of park.rounds) round.update(dt);
      this.announce(park);
    }
  }

  /** Command. Says what a game is when the player walks up to its counter (once per visit). */
  announce(park) {
    const p = this.g.player.body;
    for (const round of park.rounds) {
      const {x, z} = round.stall, [cx, , cz] = round.at(x, 0, z), key = `${park.O.join(",")}:${round.stall.game}`, d = Math.hypot(cx - p.x, cz - p.z);
      if (d < STALL_NEAR && !this.announced.has(key) && !round.active) { this.announced.add(key); this.g.say(`${GAME_TEXT[round.stall.game]}: right click the counter to play`); }
      else if (d > STALL_FAR) this.announced.delete(key);
    }
  }

  /** Command. Shades the coaster's rails by the light of the day. Call once per frame. */
  draw() {
    this.coasters.draw();
    const day = skyState(this.g.timeOfDay).day, bright = TRACK_MIN_BRIGHT + (1 - TRACK_MIN_BRIGHT) * day;
    for (const park of this.parks.values()) park.mesh.setBright(bright);
  }

  /* ---------------- clicks ---------------- */

  /**
   * Command. Right button: get into a bumper car, play a running round, or start a game at a counter. Returns true when the click was used.
   *
   * @param {object} interact - the Interact (asmTarget: the assembly block under the crosshair)
   * @param {object} held @param {object} p - the Player
   */
  use(interact, held, p) {
    if (this.fairs.use(interact, held, p)) return true;
    if (!this.parks.size || this.g.rails.ride || (p.sneaking && held)) return false; // sneaking with a block in hand places it
    const hit = interact.asmTarget;
    if (hit?.kind === "block" && hit.asm.kind === "themepark_car" && blocks[hit.id].helm) { this.enterCar(hit.asm); return true; }
    for (const park of this.parks.values()) {
      for (const round of park.rounds) if (round.near(p.body) && round.play(p.eye, p.dir)) return true;
      for (const round of park.rounds) {
        if (round.active) continue;
        const box = round.counterBox(), t = rayBox(p.eye, p.dir, box.lo, box.hi);
        if (t !== null && t <= USE_REACH) { round.start(); return true; }
      }
    }
    return false;
  }

  /** Command. The player gets onto a car and takes the wheel (the console). */
  enterCar(asm) {
    const g = this.g, [x, y, z] = asm.toWorld([0, 1, 0]);
    g.player.teleport(x, y, z);
    g.player.yaw = asm.controller.s.yaw;
    g.assemblies.takeHelm(asm);
  }
}
