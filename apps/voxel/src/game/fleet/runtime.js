/**
 * The fleet at run time (loaded on demand with the other subsystems, game.js): keeps the carrier's planes on the deck while the player is near the
 * anchorage, hands the mouse to the plane the player flies (the look is the stick), and puts a pilot into the seat when the console is used.
 * The planes are owned by the fleet (`asm.owner`), so they are not saved: each visit the deck is made again with the planes that are missing.
 */
import {SEA} from "../constants.js";
import {blocks} from "../blocks.js";
import {UNIVERSE_SEED} from "../universe/seed.js";
import {ANCHORAGES, SHIP, LIFT, CREW_POSTS, VEHICLE_SLOTS, slotsFor, shipSlotsFor, CARRIER_YAW, nearestAnchorage, nextPost} from "./place.js";
import {SHIP_KIND, buildShip} from "./ship.js";
import {ShipBrain} from "./shipai.js";
import {MARINE_KIND, randomLookKey, restoreSquad, squad, stowAll, unstow, squadToJSON} from "./marines.js";
import {PLANE_KIND, buildPlane, planeType} from "./plane.js";
import {PLAYER_LIVERY} from "./livery.js";
import {Bombs, Missiles, Rockets, Shells, sideOf, STEALTH_SHARE} from "./combat.js";
import {PlaneBrain, bearing} from "./ai.js";
import {serviceDeck} from "./deck.js";
import {AirMissions} from "./missions.js";
import {BaseGuns, placeBase, nearestHome} from "./baseops.js";
import {placeAirports} from "../airport/runtime.js";
import {DepthCharges} from "./depth.js";
import {loadCargo, unloadCargo} from "./cargo.js";
import {LIFT_KIND, buildLift} from "./lift.js";
import {FleetHud} from "./hud.js";
import {Chute} from "./chute.js";
import {CrewDrops} from "./drops.js";
import {flightFeel} from "./feel.js";
import {angleDiff} from "../space/flight.js";
import {isTargetable} from "../targeting.js";

/** The planes are made when the player is this close (blocks) to the carrier's middle: the deck's columns are loaded by then. */
const NEAR = 300;
/** Seconds between two looks at the deck. */
const PERIOD = 1;
/** Raids: while the player flies near the anchorage, this many raiders are kept in the air, a new one every RAID_DELAY seconds, made this far from the player and this high; they are removed when the player is RAID_RANGE away. */
const RAID_SIZE = 3, RAID_DELAY = 12, RAID_DISTANCE = 380, RAID_HEIGHT = 40, RAID_MIN_Y = 100, RAID_RANGE = 2600, RAID_SPEED = 45;
/** Naval raids: how many enemy ships are kept near the player, seconds between two, how far away they appear (inside the loaded world: the water must be loaded to be checked), how many headings are tried for open water, how near an anchorage the player must be, and the share of destroyers. */
const NAVAL_RAID_SIZE = 2, NAVAL_DELAY = 25, NAVAL_DISTANCE = 85, NAVAL_TRIES = 16, NAVAL_NEAR = 900, DESTROYER_SHARE = 0.25;
/** Blocks round a ship's point that must be loaded water for it to be made there (a destroyer is 29 long). */
const WATER_CHECK = 16;
/** Deep water (a submarine's dive) is rare in the lake country: a search for it tries this many spots (each is ten block reads, once per mission start). */
const DEEP_TRIES = 300;

/**
 * Query. Whether the sea level is loaded water in a square of 2 * WATER_CHECK round a point (sampled at the corners and the middle), and (for a submarine's dive) the cell `deep` blocks lower too.
 * @param {object} world @param {number} x @param {number} z @param {number} [deep] - blocks under the sea level that must be water as well (0: none)
 */
function openWater(world, x, z, deep = 0) {
  return [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].every(([dx, dz]) => [SEA, SEA - deep].every(y => blocks[world.getBlock(x + dx * WATER_CHECK, y, z + dz * WATER_CHECK)]?.liquid));
}

/** The types raiders are made from (a type listed twice is twice as likely). */
const RAID_TYPES = ["fighter", "fighter", "fighter", "attack_jet", "stealth_jet", "biplane", "vtol_jet"];
/** A wingman that gets this close (blocks, flat) to the deck on a recall lands: it is removed and comes back as a parked plane. */
const LAND_RADIUS = 70;
/** The crew is made when a post is this close (blocks) to the player (marines stay as far as their kind's keepNear, mobs.js, so this is well inside it). */
const CREW_NEAR = 100;
/**
 * The enemy carrier group's garrison (placeOn, placeShips): its planes and ships are made once per visit (the slot keys go in `Fleet.garrison`), so that destroying
 * them counts; its crew is made again this many seconds after a post was filled. Its parked planes scramble one at a time, SCRAMBLE_SECONDS apart, while the player is within SCRAMBLE_RANGE.
 */
const CREW_RESPAWN = 60, SCRAMBLE_SECONDS = 4, SCRAMBLE_RANGE = 350;
/** What the garrison's crew is made of (the posts name marines and pilots): the pirates of the bestiary (hostile). */
const ENEMY_CREW = {marine: "pirate", pilot: "pirate_gunner"};
/** A garrison unit belongs to an anchorage when it is this close (blocks, flat) to its middle. */
const GARRISON_RADIUS = 500;
/** A plane is on the flight deck (not down in the hangar on the elevator) when its floor is within this many blocks of the deck's top. */
const DECK_BAND = 2;
/** A slot counts as taken when a plane is this close (blocks) to it; a vehicle slot, when a vehicle is this close. */
const SLOT_TAKEN = 8, VEHICLE_SLOT_TAKEN = 5;

/**
 * Pure function. The deck slots of a carrier's planes in world coordinates: the plane at the head of the runway first, then the parking.
 *
 * @param {{x: number, z: number}} anchorage
 * @returns {{x: number, y: number, z: number, type: string}[]} x, z: the plane's middle; y: the deck's top
 * @example deckSlots({x: 1640, z: 1320})[0].x // 1554
 * @example deckSlots({x: 0, z: 0}).length // 11
 */
export const deckSlots = anchorage => slotsFor(anchorage).map(s => ({x: anchorage.x + s.u, y: SEA + (s.onWater ? 1 : SHIP.deckH + 1), z: anchorage.z + s.v, type: s.type}));

/** Pure function. Whether a deck slot lies over the hangar elevator's shaft. @example overPad({x: 0, z: 0}, {x: 60, z: 2}) // true @example overPad({x: 0, z: 0}, {x: 0, z: 0}) // false */
export const overPad = (anchorage, slot) => slot.x - anchorage.x >= LIFT.u0 && slot.x - anchorage.x <= LIFT.u1 && Math.abs(slot.z - anchorage.z) <= LIFT.half;

/**
 * Command. Makes the planes that are missing on the decks of the carriers near the player (adds assemblies). A slot whose deck is not loaded yet is
 * left for the next look.
 *
 * @param {object} game
 * @returns {number} planes made
 */
export function placePlanes(game) {
  const b = game.player.body;
  return ANCHORAGES.filter(a => Math.hypot(b.x - a.x, b.z - a.z) < NEAR).reduce((n, a) => n + placeOn(game, a), 0);
}

/** Command. Makes the planes that are missing on one carrier's deck. @returns {number} planes made */
function placeOn(game, anchorage) {
  let made = 0;
  const enemy = !!anchorage.enemy, garrison = game.fleet.garrison;
  const shaftX = anchorage.x + LIFT.u0, shaftZ = anchorage.z - LIFT.half;
  if (!game.assemblies.list.some(a => a.kind === LIFT_KIND && Math.hypot(a.pos[0] - shaftX, a.pos[2] - shaftZ) < SLOT_TAKEN) && game.world.getBlock(Math.floor(shaftX) + 1, SEA + LIFT.bottomH - 1, Math.floor(shaftZ) + 1) > 0) {
    game.assemblies.add(buildLift(anchorage)); // the hangar elevator's platform, once the shaft's floor is loaded
    made++;
  }
  for (const [i, slot] of deckSlots(anchorage).entries()) {
    const key = `${anchorage.id}/plane/${i}`;
    if (enemy && garrison.has(key)) continue;
    if (game.assemblies.list.some(a => a.kind === PLANE_KIND && Math.hypot(a.pos[0] - slot.x, a.pos[2] - slot.z) < SLOT_TAKEN)) continue;
    if (!overPad(anchorage, slot) && !game.world.getBlock(Math.floor(slot.x), slot.y - 1, Math.floor(slot.z))) continue; // a slot over the elevator's shaft stands on its platform
    if (overPad(anchorage, slot) && !game.assemblies.list.some(a => a.kind === LIFT_KIND && Math.hypot(a.pos[0] - shaftX, a.pos[2] - shaftZ) < SLOT_TAKEN)) continue;
    const asm = buildPlane({x: slot.x - 0.5, y: slot.y, z: slot.z - 0.5, yaw: CARRIER_YAW, state: {type: slot.type, team: enemy ? "enemy" : "player"}});
    asm.owner = "fleet";
    if (enemy) { asm.mission = true; asm.name = `Enemy ${asm.name}`; garrison.add(key); } // not a raid plane: the raid manager leaves it alone
    asm.netKey = `deck/${Math.round(slot.x)},${Math.round(slot.z)}`; // the same plane on every machine online (net/vehicles.js)
    game.assemblies.add(asm);
    made++;
  }
  for (const s of anchorage.enemy ? [] : VEHICLE_SLOTS) {
    const x = anchorage.x + s.u, z = anchorage.z + s.v, y = SEA + SHIP.deckH + 1;
    if (game.military.vehicles.all.some(v => Math.hypot(v.pos[0] - x, v.pos[2] - z) < VEHICLE_SLOT_TAKEN) || !game.world.getBlock(Math.floor(x), y - 1, Math.floor(z))) continue;
    const asm = game.military.vehicles.spawn(s.kind, [x, y, z], CARRIER_YAW, s.palette, `deck/${s.kind}/${Math.round(x)},${Math.round(z)}`);
    asm.owner = "fleet";
    made++;
  }
  return made;
}

/**
 * Command. Makes the ships that are missing at the berths of the carriers near the player: friendly ships with a guard brain (they shell and shoot what comes near
 * until you take the helm). A slot whose water is not loaded yet is left for the next look.
 * @param {object} game @returns {number} ships made
 */
export function placeShips(game) {
  const b = game.player.body;
  let made = 0;
  for (const a of ANCHORAGES) {
    if (Math.hypot(b.x - a.x, b.z - a.z) > NEAR) continue;
    for (const [i, slot] of shipSlotsFor(a).entries()) {
      const x = a.x + slot.u, z = a.z + slot.v, key = `${a.id}/ship/${i}`;
      if (a.enemy && game.fleet.garrison.has(key)) continue;
      if (game.assemblies.list.some(o => o.kind === SHIP_KIND && Math.hypot(o.pos[0] - x, o.pos[2] - z) < SLOT_TAKEN)) continue;
      if (!game.world.getBlock(Math.floor(x), SEA - 1, Math.floor(z))) continue;
      const asm = buildShip({x: x - 0.5, z: z - 0.5, yaw: CARRIER_YAW, state: {type: slot.type, team: a.enemy ? "enemy" : "ally"}});
      asm.owner = "fleet";
      if (a.enemy) { asm.mission = true; asm.name = "Enemy " + asm.name; game.fleet.garrison.add(key); }
      asm.controller.brain = new ShipBrain({role: a.enemy ? "patrol" : "guard", anchor: [x, SEA, z]});
      game.assemblies.add(asm);
      made++;
    }
  }
  return made;
}

/**
 * Command. Makes the deck crew that is missing at the posts near the player (spawns marines and pilots). A creature belongs to a post by its home point;
 * a marine that was taken away (recruited and led off, or removed far from the player) leaves the post empty, and the next visit fills it.
 * @param {object} game
 * @returns {number} crew made
 */
export function placeCrew(game) {
  const b = game.player.body, mobs = game.mobs;
  let made = 0;
  for (const a of ANCHORAGES) for (const [i, post] of CREW_POSTS.entries()) {
    const x = a.x + post.u, z = a.z + post.v, y = SEA + SHIP.deckH + 1;
    if (Math.hypot(b.x - x, b.z - z) > CREW_NEAR || !game.world.getBlock(Math.floor(x), y - 1, Math.floor(z))) continue;
    const kind = a.enemy ? ENEMY_CREW[post.kind] : MARINE_KIND, wait = game.fleet.crewWait, key = `${a.id}/crew/${post.u},${post.v}`;
    if (mobs.list.some(m => m.kind === kind && m.home[0] === x && m.home[1] === z) || (a.enemy && wait.has(key))) continue;
    const crew = mobs.spawn(kind, x, y, z, a.enemy ? {home: [x, z]} : {home: [x, z], variant: {hue: randomLookKey(post.kind)}}), far = nextPost(CREW_POSTS, i);
    crew.beat = [a.x + far.u, a.z + far.v]; // deck traffic: it walks to the next post and back now and then (marines.js onDuty)
    if (a.enemy) wait.set(key, CREW_RESPAWN); // reinforcements come once a minute, not the moment a pirate falls
    made++;
  }
  return made;
}

export class Fleet {
  /** @param {object} game @param {object|null} [crew] - the saved squad (marines.js squadToJSON) */
  constructor(game, crew) {
    this.g = game; this.clock = 0; this.boarded = null; this.bombs = new Bombs(game); this.missiles = new Missiles(game); this.rockets = new Rockets(game); PLAYER_LIVERY.name = game.settings.planeLivery; this.shells = new Shells(game); this.depth = new DepthCharges(game);
    /** Squadron: the order every wingman follows ({kind: "cover"|"follow"|"hold"|"attack"|"recall", at?}) and the wingmen's planes. */
    this.squadron = {order: {kind: "cover"}, wing: []};
    /** The transport helicopter's hold: the plane it belongs to and the vehicles in it (cargo.js; not saved). */
    this.hold = {plane: null, items: []};
    /** The enemy carrier group: slot keys already made this visit (not made again, so that destroying them counts), seconds until a crew post may be filled again, and the scramble timer. */
    this.garrison = new Set(); this.crewWait = new Map(); this.scrambleClock = 0;
    /** The airbase (baseops.js): the ids of the bases the player captured this visit (not saved), the pirate crew made at the posts (kept for the capture mission), and the anti-air guns. */
    this.captured = new Set(); this.baseCrew = new Map(); this.baseGuns = new BaseGuns(this);
    this.missions = new AirMissions(this); this.hud = new FleetHud(game); this.chute = new Chute(game); this.drops = new CrewDrops(game);
    /** The view's bank and field of view while a plane is flown (feel.js), read by game.js draw; the plane's yaw of the last step. */
    this.feel = null; this.lastYaw = null;
    this.raidClock = RAID_DELAY; this.navalClock = NAVAL_DELAY; this.raids = false; this.raidsLocked = false;
    restoreSquad(crew);
  }

  /** Query. The plane the player flies, or null. */
  get piloted() { const h = this.g.assemblies.helm; return h?.kind === PLANE_KIND ? h : null; }

  /** Query. The ship the player sails (holds the helm of), or null. */
  get sailed() { const h = this.g.assemblies.helm; return h?.kind === SHIP_KIND ? h : null; }

  /** Query. Every living ship. */
  ships() { return this.g.assemblies.list.filter(a => a.kind === SHIP_KIND && !a.controller.dying); }

  /** Query. Every living plane. */
  planes() { return this.g.assemblies.list.filter(a => a.kind === PLANE_KIND && !a.controller.dying); }

  /** Command. One frame: the planes on the deck now and then, the look as the stick, a pilot into the seat, bombs, raids and the squadron. */
  update(dt) {
    const g = this.g, p = g.player.body;
    this.clock -= dt;
    if (this.clock <= 0) {
      this.clock = PERIOD;
      if (g.seed === UNIVERSE_SEED) { placePlanes(g); placeCrew(g); placeShips(g); placeBase(g); }
      placeAirports(g); // civil airports (airport/): any seed
      this.tick();
    }
    this.bombs.update(dt); this.missiles.update(dt); this.rockets.update(dt); this.shells.update(dt); this.depth.update(dt); this.missions.update(dt); this.baseGuns.update(dt);
    const flown = this.piloted;
    const craft = flown ?? this.sailed;
    for (const asm of g.assemblies.list) if ((asm.kind === PLANE_KIND || asm.kind === SHIP_KIND) && asm !== craft && !asm.controller.brain) asm.controller.aim = null;
    if (flown?.controller.wantsBail) this.chute.bail(flown);
    if (flown?.controller.tug && flown.controller.keys.throttle > 0) this.startTow(flown);
    this.chute.update(dt); this.drops.update(dt);
    this.hud.update(dt, this.piloted);
    this.updateFeel(dt);
    if (!craft) { this.boarded = null; return; }
    if (!this.raidsLocked) this.raids = true;
    if (this.boarded !== craft) this.board(craft);
    craft.controller.aim = {yaw: g.player.yaw, pitch: g.player.pitch};
  }

  /**
   * Command. The pilot of a glider that waits on a tug presses forward: the tug gets a tow brain, anchored at its field, and starts its run.
   * @param {object} glider - the plane the player flies
   */
  startTow(glider) {
    const tug = glider.controller.tug;
    if (tug.controller.brain) return;
    tug.controller.brain = new PlaneBrain({role: "tow", anchor: [tug.pos[0], tug.pos[1], tug.pos[2]]});
    this.g.say("The tug starts its run. Q lets go of the rope");
  }

  /** Command. A tug that has let go of its glider and is back at its field is removed (the field makes a new pair). */
  retireTugs() {
    for (const a of this.planes()) if (a.controller.brain?.finished(a)) this.g.assemblies.remove(a);
  }

  /** Command. The view's bank and field of view for this step (null when no plane is flown). @param {number} dt */
  updateFeel(dt) {
    const asm = this.piloted;
    if (!asm || !(dt > 0)) { this.feel = null; this.lastYaw = null; return; }
    const c = asm.controller, rate = this.lastYaw === null ? 0 : angleDiff(c.yaw, this.lastYaw) / dt;
    this.lastYaw = c.yaw;
    this.feel = flightFeel(rate, c.speed / planeType(c.type).top);
  }

  /** Command. The world is closing: removes the mission panel. */
  stop() { this.missions.dispose(); this.hud.dispose(); }

  /** Query. The squad as save data (marines.js), or null. */
  toJSON() { return squadToJSON(this.g.mobs); }

  /**
   * Command. The squad rides along: while the player holds a helm (a plane, a tank) the recruits are stowed as passengers; on the ground the stowed ones step out beside the player.
   * A recruit never despawns, so this is also how the squad survives a save, a warp, and a flight out of the loaded world.
   */
  carry() {
    const g = this.g;
    if (g.assemblies.helm) stowAll(g.mobs);
    else if (squad.stowed.length && g.player.body.onGround) unstow(g.mobs, g.player.body);
  }

  /**
   * Command. The transport's hold: a vehicle beside the helicopter is loaded when the player sits at its controls on the ground; the cargo is set down behind it when the
   * player lets go on the ground, and lost when the helicopter is.
   */
  cargo() {
    const g = this.g, h = this.hold, helm = this.piloted, bay = helm ? planeType(helm.controller.type).bay ?? 0 : 0;
    if (!h.items.length) h.plane = helm;
    if (bay && h.plane === helm && helm.controller.landed) { if (loadCargo(g, helm, h.items, bay)) g.say("Loaded into the cabin. Let go on the ground to unload"); }
    else if (h.items.length && helm !== h.plane) {
      if (h.plane.dead) { h.items.length = 0; g.say("The cargo was lost with the helicopter"); }
      else if (h.plane.controller.landed && unloadCargo(g, h.plane, h.items)) g.say("The cargo is set down behind the helicopter");
    }
  }

  /** Command. Makes the planes, ships and crew of the carriers near the player now (the same as the look every second). */
  populate() { placePlanes(this.g); placeCrew(this.g); placeShips(this.g); placeBase(this.g); placeAirports(this.g); }

  /**
   * Command. The enemy group's parked planes take off one at a time, SCRAMBLE_SECONDS apart, while the player is within SCRAMBLE_RANGE: each gets a raider's brain
   * (it hunts from the carrier like any raider) and rolls down the deck by itself.
   */
  scramble() {
    this.scrambleClock -= PERIOD;
    if (this.scrambleClock > 0) return;
    const b = this.g.player.body;
    const parked = this.planes().find(a => a.controller.team === "enemy" && !a.controller.brain && !a.controller.crewGone && a.controller.landed && Math.hypot(a.pos[0] - b.x, a.pos[2] - b.z) < SCRAMBLE_RANGE);
    if (!parked) return;
    this.scrambleClock = SCRAMBLE_SECONDS;
    const home = nearestHome(parked.pos[0], parked.pos[2]);
    parked.controller.brain = new PlaneBrain({role: "raider", anchor: [home.x, 0, home.z]});
    this.g.say("Enemy planes are scrambling");
  }

  /** Query. The living enemy planes and ships of an anchorage's garrison (made by the deck and the berth), within GARRISON_RADIUS of it. @param {{x: number, z: number}} a */
  garrisonUnits(a) {
    return [...this.planes(), ...this.ships()].filter(u => u.mission && u.controller.team === "enemy" && Math.hypot(u.pos[0] - a.x, u.pos[2] - a.z) < GARRISON_RADIUS);
  }

  /** Command. The once-a-second work: the squad, raiders, landings. */
  tick() {
    this.carry();
    this.cargo();
    for (const [key, left] of this.crewWait) if (left <= PERIOD) this.crewWait.delete(key); else this.crewWait.set(key, left - PERIOD);
    this.scramble();
    this.retireTugs();
    if (this.g.seed !== UNIVERSE_SEED) return;
    this.raidClock -= PERIOD; this.navalClock -= PERIOD;
    serviceDeck(this.g, PERIOD);
    this.missions.step(PERIOD);
    this.manageRaiders();
    this.manageNaval();
    this.landWing();
  }

  /** Command. The player took the console of a plane or ship: the pilot is already pinned behind it in the cabin (Assemblies.takeHelm, assembly/pilot.js). */
  board(asm) { this.boarded = asm; }

  /* ---------------- foes ---------------- */

  /**
   * Query. The nearest living plane of the other side within `range` of `pos`, or (for a raider, with strafe > 0) the player on foot within `strafe`.
   * Returns {pos, plane?}. `from` (default pos) is the point the nearest is measured from.
   */
  nearestFoe(pos, team, range, strafe, from = pos) {
    let best = null, bestD = Infinity;
    for (const a of this.planes()) {
      if (sideOf(a.controller.team) === sideOf(team)) continue;
      if (a === this.piloted && !isTargetable(this.g.player)) continue; // a creative or spectator pilot is not hunted
      const d = Math.hypot(a.pos[0] - from[0], a.pos[1] - from[1], a.pos[2] - from[2]);
      if (d < bestD && Math.hypot(a.pos[0] - pos[0], a.pos[1] - pos[1], a.pos[2] - pos[2]) < range * (planeType(a.controller.type).stealth ? STEALTH_SHARE : 1)) { best = {pos: a.pos, plane: a}; bestD = d; }
    }
    const b = this.g.player.body;
    if (sideOf(team) === "enemy" && strafe > 0 && !this.piloted && Math.hypot(b.x - pos[0], b.z - pos[2]) < strafe && isTargetable(this.g.player)) {
      const d = Math.hypot(b.x - from[0], b.y - from[1], b.z - from[2]);
      if (d < bestD) best = {pos: [b.x, b.y + b.h / 2, b.z]};
    }
    return best;
  }

  /**
   * Command. Adds an airborne plane the fleet owns (not saved), flying at `speed` under `brain`. `mission` marks it as part of an air mission (missions.js): the raid
   * manager leaves it alone. Returns the assembly.
   * @param {{type: string, team: string, name: string, x: number, y: number, z: number, yaw: number, speed: number, brain: object, mission?: boolean}} o
   */
  spawnFlyer({type, team, name, x, y, z, yaw, speed, brain, mission = false}) {
    const asm = buildPlane({x, y, z, yaw, state: {type, team}});
    asm.owner = "fleet"; asm.name = name; asm.mission = mission;
    const c = asm.controller;
    c.landed = false; c.speed = speed; c.throttle = 0.7; c.brain = brain;
    this.g.assemblies.add(asm);
    return asm;
  }

  /**
   * Command. Makes `n` enemy raiders RAID_DISTANCE blocks from a point, in random directions and a random raid type, hunting round the nearest anchorage to that point.
   * @param {number} n @param {number[]} at - [x, y, z] the point they come at @param {boolean} mission - part of an air mission
   * @returns {object[]} the plane assemblies
   */
  launchRaiders(n, at, mission) {
    const home = nearestAnchorage(at[0], at[2]), made = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, x = at[0] + Math.cos(a) * RAID_DISTANCE, z = at[2] + Math.sin(a) * RAID_DISTANCE, y = Math.max(at[1] + RAID_HEIGHT, RAID_MIN_Y);
      made.push(this.spawnFlyer({type: RAID_TYPES[Math.floor(Math.random() * RAID_TYPES.length)], team: "enemy", name: "Raider", x, y, z, yaw: bearing([x, y, z], at).yaw, speed: RAID_SPEED,
        brain: new PlaneBrain({role: "raider", anchor: [home.x, 0, home.z]}), mission}));
    }
    return made;
  }

  /** Command. Keeps RAID_SIZE raiders in the air while the player flies near the anchorage; removes the ones left far behind. */
  manageRaiders() {
    const g = this.g, p = g.player.body, enemy = this.planes().filter(a => a.controller.team === "enemy" && !a.mission);
    for (const r of enemy) if (Math.hypot(r.pos[0] - p.x, r.pos[2] - p.z) > RAID_RANGE) g.assemblies.remove(r); // an unattended one (its crew bailed out, hijack/index.js) goes too when it is left far behind
    const raiders = enemy.filter(a => !a.controller.crewGone && !a.disposed); // only the crewed ones count: a new raider comes when one is beaten
    const home = nearestAnchorage(p.x, p.z), near = Math.hypot(p.x - home.x, p.z - home.z) < RAID_RANGE;
    if (!isTargetable(g.player) || !this.raids || !near || raiders.length >= RAID_SIZE || this.raidClock > 0) return;
    this.raidClock = RAID_DELAY;
    this.launchRaiders(1, [p.x, p.y, p.z], false);
    g.say("Raiders inbound");
  }

  /**
   * Command. Keeps NAVAL_RAID_SIZE enemy ships on the water round the player while raids are on and the player is near an anchorage; removes the ones left far behind.
   * A ship is made on open water NAVAL_DISTANCE blocks away (it tries NAVAL_TRIES headings and skips the look when none has loaded water).
   */
  manageNaval() {
    const g = this.g, p = g.player.body, enemy = this.ships().filter(a => a.controller.team === "enemy" && !a.mission);
    for (const r of enemy) if (Math.hypot(r.pos[0] - p.x, r.pos[2] - p.z) > RAID_RANGE) g.assemblies.remove(r);
    const raiders = enemy.filter(a => !a.controller.crewGone && !a.disposed);
    const home = nearestAnchorage(p.x, p.z);
    if (!isTargetable(g.player) || !this.raids || Math.hypot(p.x - home.x, p.z - home.z) > NAVAL_NEAR || raiders.length >= NAVAL_RAID_SIZE || this.navalClock > 0) return;
    this.navalClock = NAVAL_DELAY;
    const spot = this.findWater([p.x, p.z], NAVAL_DISTANCE, NAVAL_DISTANCE);
    if (!spot) return;
    this.spawnEnemyShip(Math.random() < DESTROYER_SHARE ? "destroyer" : "gunboat", spot, [p.x, p.z], false);
    g.say("Enemy ships on the water");
  }

  /**
   * Query. A spot of loaded open water between minD and maxD blocks from a point (NAVAL_TRIES random tries), or null.
   * @param {number[]} centre - [x, z] @param {number} minD @param {number} maxD @param {number} [deep] - blocks of water needed under the sea level (a submarine's dive)
   * @returns {number[]|null} [x, z]
   */
  findWater(centre, minD, maxD, deep = 0) {
    for (let i = 0; i < (deep ? DEEP_TRIES : NAVAL_TRIES); i++) {
      const a = Math.random() * Math.PI * 2, d = minD + Math.random() * (maxD - minD), x = Math.floor(centre[0] + Math.cos(a) * d), z = Math.floor(centre[1] + Math.sin(a) * d);
      if (openWater(this.g.world, x, z, deep)) return [x, z];
    }
    return null;
  }

  /**
   * Command. Adds an enemy submarine on the water at a spot, facing `facing`: submerged at once, hunting from the spot (shipai.js "hunter"). @param {number[]} at - [x, z] @param {number[]} facing - [x, z] @param {boolean} mission
   * @returns {object} the ship assembly
   */
  spawnEnemySub(at, facing, mission) {
    const asm = buildShip({x: at[0], z: at[1], yaw: bearing([at[0], 0, at[1]], [facing[0], 0, facing[1]]).yaw, state: {type: "submarine", team: "enemy"}});
    asm.owner = "fleet"; asm.name = "Enemy Submarine"; asm.mission = mission;
    asm.controller.submerged = true;
    asm.controller.brain = new ShipBrain({role: "hunter", anchor: [at[0], SEA, at[1]]});
    this.g.assemblies.add(asm);
    return asm;
  }

  /**
   * Command. Adds an enemy ship on the water at a spot, facing `facing`; its patrol circles `anchor`. `mission` marks it as part of an air mission.
   * @param {string} type @param {number[]} at - [x, z] @param {number[]} facing - [x, z] @param {boolean} mission @param {number[]} [anchor] - [x, z], default the spot
   * @returns {object} the ship assembly
   */
  spawnEnemyShip(type, at, facing, mission, anchor = at) {
    const asm = buildShip({x: at[0], z: at[1], yaw: bearing([at[0], 0, at[1]], [facing[0], 0, facing[1]]).yaw, state: {type, team: "enemy"}});
    asm.owner = "fleet"; asm.name = "Raider"; asm.mission = mission;
    asm.controller.brain = new ShipBrain({role: "patrol", anchor: [anchor[0], SEA, anchor[1]]});
    this.g.assemblies.add(asm);
    return asm;
  }

  /* ---------------- squadron ---------------- */

  /** Query. Where the squadron's leader is: the plane you fly, else you. {pos, yaw, speed, flying}. */
  leaderState() {
    const f = this.piloted, p = this.g.player;
    return f ? {pos: f.pos, yaw: f.controller.yaw, speed: f.controller.speed, flying: true} : {pos: [p.body.x, p.body.y, p.body.z], yaw: p.yaw, speed: 0, flying: false};
  }

  /** Query. A point over the deck for a recall (the planes fly at it and land there). */
  deckPoint() { const p = this.g.player.body, a = nearestAnchorage(p.x, p.z); return [a.x, SEA + SHIP.deckH + 1, a.z]; }

  /** Command. Launches up to n deck planes as wingmen (they take off by themselves and obey the order). Returns how many took off. */
  launch(n) {
    const deck = this.deckPoint();
    const free = this.planes().filter(a => a.controller.team === "player" && !a.controller.brain && a !== this.piloted && a.controller.landed
      && Math.abs(a.pos[1] - deck[1]) < DECK_BAND && Math.hypot(a.pos[0] - deck[0], a.pos[2] - deck[2]) < SHIP.halfU).sort((a, b) => b.pos[0] - a.pos[0]);
    let made = 0;
    for (const asm of free.slice(0, n)) {
      const c = asm.controller;
      c.team = "ally"; c.brain = new PlaneBrain({role: "wing", anchor: this.deckPoint(), index: this.squadron.wing.length});
      asm.name = "Wingman";
      this.squadron.wing.push(asm); made++;
    }
    this.squadron.order = {kind: "cover"};
    return made;
  }

  /** Command. Gives the squadron an order: cover, follow, attack, hold (at the player, at their height) or recall. */
  order(kind) {
    const b = this.g.player.body;
    this.squadron.order = {kind, at: [b.x, Math.max(b.y, RAID_MIN_Y), b.z]};
    this.squadron.wing = this.squadron.wing.filter(a => !a.dead && !a.controller.dying);
    this.squadron.wing.forEach((a, i) => { a.controller.brain.index = i; });
  }

  /** Command. A wingman that was recalled and reached the deck lands: it is removed, and the deck makes a parked plane in its slot. */
  landWing() {
    if (this.squadron.order.kind !== "recall") return;
    for (const a of [...this.squadron.wing]) {
      if (a.dead) continue;
      const deck = this.deckPoint();
      if (Math.hypot(a.pos[0] - deck[0], a.pos[2] - deck[2]) < LAND_RADIUS) { this.g.assemblies.remove(a); this.squadron.wing.splice(this.squadron.wing.indexOf(a), 1); }
    }
  }
}
