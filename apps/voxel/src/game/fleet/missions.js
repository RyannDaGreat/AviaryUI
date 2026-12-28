/**
 * Air missions: short jobs round a carrier with their own panel (the Front's mission panel, front/hud.js): "dogfight" (waves of raiders), "harbour" (sink the enemy
 * ships in the roads) and "escort" (a friendly bomber flies a lap round the carrier while raiders hunt it). One mission runs at a time, started with `/mission`.
 * The craft of a mission are marked `asm.mission` (the raid manager leaves them alone) and are removed when the mission ends. A mission fails when you die, when
 * the escorted bomber is shot down, or when you leave the area; it ends with a reward in the pack.
 */
import {FrontHud} from "../front/hud.js";
import {ITEM, items} from "../items.js";
import {SEA} from "../constants.js";
import {blocks, SOLID} from "../blocks.js";
import {ANCHORAGES, nearestAnchorage} from "./place.js";
import {MARINE_KIND, randomLookKey, squadSize} from "./marines.js";
import {sideOf} from "./combat.js";
import {DIVE_WATER} from "./ship.js";
import {PlaneBrain, ringRoute} from "./ai.js";
import {nearestBase} from "./base_place.js";
import {placeBase} from "./baseops.js";

/**
 * The missions: name, the briefing and the reward ([item key, count]). Dogfight: raiders per wave. Harbour: the enemy ships. `steps`: the panel text of each phase.
 * Beach: the pirates on the shore (kinds). Rescue: the pilot's guards (kinds).
 */
export const AIR_MISSIONS = {
  dogfight: {name: "Dogfight", brief: "Shoot down the raiders", waves: [2, 3, 4], reward: [["medkit", 2], ["rnd_rifle", 30]]},
  harbour: {name: "Harbour Strike", brief: "Sink the enemy ships in the roads", ships: ["gunboat", "gunboat", "destroyer"], reward: [["medkit", 2], ["rnd_heavy", 16]]},
  beach: {name: "Beach Assault", brief: "Take the landing craft to the beach and clear it", reward: [["medkit", 3], ["rnd_rifle", 40], ["rnd_heavy", 16]],
    steps: {board: "Board the landing craft in the berth (right click its helm)", sail: "Sail to the beach and go ashore", clear: "Clear the beach"},
    foes: ["pirate", "pirate", "pirate", "pirate", "pirate_gunner", "pirate_gunner", "pirate_captain"]},
  rescue: {name: "Downed Pilot", brief: "Bring the downed pilot back to the carrier", reward: [["medkit", 2], ["bandage", 4], ["rnd_rifle", 30]],
    steps: {go: "Fly to the downed pilot on the shore", pickup: "Land, deal with the guards and right click the pilot", home: "Take the pilot back to the carrier (a helicopter lands on the deck)"},
    foes: ["pirate", "pirate", "pirate_gunner"]},
  assault: {name: "Carrier Assault", brief: "Sink the enemy carrier group: its planes and its ships", reward: [["medkit", 5], ["rnd_rifle", 60], ["rnd_heavy", 40], ["bandage", 8]]},
  capture: {name: "Capture the Airbase", brief: "Capture the airbase: shoot down its planes and clear its crew", reward: [["medkit", 4], ["rnd_rifle", 50], ["rnd_heavy", 24], ["bandage", 6]]},
  hunt: {name: "Submarine Hunt", brief: "Sink the enemy submarines: they run deep; drop depth charges (Q) from a destroyer, or bombs from the air", reward: [["medkit", 3], ["rnd_heavy", 24], ["bandage", 4]], subs: 2},
  escort: {name: "Convoy Escort", brief: "Keep the bomber alive for a lap round the carrier", reward: [["medkit", 3], ["rnd_rifle", 40]]},
};
/** A mission that cannot start or stop (the player's mistake, not a bug): its message is shown to the player. */
export class MissionError extends Error {}

/** A mission starts only when the player is this close (blocks) to a carrier, and ends when the player is farther from it than MISSION_RANGE (the craft are made near the player, in the loaded world; a mission left far behind would run unseen). */
const MISSION_NEAR = 900, MISSION_RANGE = 2600;
/** The enemy group lies in the open: the whole group is in the loaded world only near it, so the assault begins within this many blocks of the enemy carrier. */
const ASSAULT_NEAR = 300;
/** The capture begins within this many blocks (flat) of the airbase's middle (the base is made when the player is within 300). */
const CAPTURE_NEAR = 250;
/** The shore of a beach or rescue is between these distances (blocks) of the player (inside the loaded world), is flat within SHORE_FLAT blocks of height over a square of SHORE_AREA, and at most SHORE_MAX_HIGH over the sea. A pilot is rescued home when the player is this close (blocks) to the carrier. */
const SHORE_MIN = 55, SHORE_MAX = 110, SHORE_AREA = 2, SHORE_FLAT = 3, SHORE_MAX_HIGH = 8, SHORE_TRIES = 300, RESCUE_HOME = 60;
/**
 * A beach or rescue ends (failed) when the player is this far (blocks) from the shore spot. The ground under the creatures there is loaded only near the player (the
 * loaded world reaches about 150 blocks): left unloaded they would fall through it. From the deck the shore is up to SHORE_MAX away, and the landing craft lies 85 beyond.
 */
const SHORE_LEAVE = 230;
/** The foes stand within this many blocks of the shore spot; the player is "at" the shore within SHORE_AT blocks. */
const FOE_SPREAD = 6, SHORE_AT = 45, PILOT_NEAR = 40;
/** The harbour ships lie between these distances (blocks) of the player: inside the loaded world, where the water can be checked. */
const HARBOUR_MIN = 55, HARBOUR_MAX = 90;
/** The hunt's submarines lie between these distances (blocks) of the player, in water DIVE_WATER deep (ship.js): they dive at once, so the player must find them by their periscopes. */
const HUNT_MIN = 70, HUNT_MAX = 140;
/** Escort: the bomber's lap (radius round the carrier, waypoints, height), seconds between two pairs of raiders, and the most raiders alive at once (each is a flight model and a brain every step: a performance limit, measured in the fleet perf run). */
const ESCORT_RADIUS = 450, ESCORT_POINTS = 8, ESCORT_HEIGHT = 120, ESCORT_PAIR_SECONDS = 25, ESCORT_MAX_RAIDERS = 4, ESCORT_BOMBER_SPEED = 38, ESCORT_RAIDERS = 2;
/** Escort: seconds before the first pair of raiders comes, so that you can get airborne and in position. */
const ESCORT_GRACE = 15;

/**
 * Pure function. The panel snapshot of a mission (front/hud.js panelLines).
 *
 * @param {string} id @param {{wave: number, down: number, total: number, lap: number, phase?: string, gap?: number}} s - wave (dogfight, from 1), craft down and spawned so far, lap share 0..1 (escort), phase and the distance to the goal (beach, rescue)
 * @param {number} index - position of the mission in the list
 * @returns {{index: number, count: number, name: string, text: string, progress: string, note: null}}
 * @example missionSnapshot("dogfight", {wave: 2, down: 3, total: 5, lap: 0}, 0).progress // "wave 2 of 3, 3 of 5 down"
 * @example missionSnapshot("escort", {wave: 0, down: 1, total: 2, lap: 0.5}, 2).progress // "lap 50%, 1 raider down"
 * @example missionSnapshot("harbour", {wave: 0, down: 1, total: 3, lap: 0}, 1).progress // "1 of 3 ships down"
 * @example missionSnapshot("beach", {down: 2, total: 7, phase: "clear", gap: 12}, 3).progress // "2 of 7 pirates down"
 * @example missionSnapshot("rescue", {phase: "go", gap: 80}, 4).text // "Fly to the downed pilot on the shore"
 */
export function missionSnapshot(id, s, index) {
  const m = AIR_MISSIONS[id];
  const progress = id === "dogfight" ? `wave ${s.wave} of ${m.waves.length}, ${s.down} of ${s.total} down`
    : id === "harbour" ? `${s.down} of ${s.total} ships down`
    : id === "hunt" ? `${s.down} of ${s.total} submarines down`
    : id === "assault" || id === "capture" ? `${s.down} of ${s.total} down`
    : id === "beach" ? `${s.down} of ${s.total} pirates down`
    : id === "rescue" ? `${Math.round(s.gap)} blocks to go`
    : `lap ${Math.round(s.lap * 100)}%, ${s.down} raider${s.down === 1 ? "" : "s"} down`;
  return {index, count: Object.keys(AIR_MISSIONS).length, name: m.name, text: m.steps?.[s.phase] ?? m.brief, progress, note: null};
}

/**
 * Query. A spot of flat, low, loaded land (a shore) between minD and maxD blocks of a point: [x, y, z] with y the first free cell over the ground, or null.
 * The ground must be solid dry land at most SHORE_MAX_HIGH over the sea, and flat (within SHORE_FLAT) over a square of 2 * SHORE_AREA + 1.
 *
 * @param {object} world @param {number[]} centre - [x, z] @param {number} minD @param {number} maxD
 * @returns {number[]|null}
 */
export function findShore(world, centre, minD, maxD) {
  const ground = (x, z) => { const y = world.topY(x, z), id = world.getBlock(x, y, z); return y >= 0 && SOLID[id] && !blocks[id]?.liquid ? y : null; };
  for (let i = 0; i < SHORE_TRIES; i++) {
    const a = Math.random() * Math.PI * 2, d = minD + Math.random() * (maxD - minD), x = Math.floor(centre[0] + Math.cos(a) * d), z = Math.floor(centre[1] + Math.sin(a) * d), y = ground(x, z);
    if (y === null || y <= SEA || y > SEA + SHORE_MAX_HIGH) continue;
    let flat = true;
    for (let dx = -SHORE_AREA; dx <= SHORE_AREA && flat; dx++) for (let dz = -SHORE_AREA; dz <= SHORE_AREA && flat; dz++) { const h = ground(x + dx, z + dz); flat = h !== null && Math.abs(h - y) <= SHORE_FLAT; }
    if (flat) return [x + 0.5, y + 1, z + 0.5];
  }
  return null;
}

export class AirMissions {
  /** @param {object} fleet - the Fleet runtime (runtime.js) */
  constructor(fleet) { this.fleet = fleet; this.run = null; this.hud = null; }

  /** Query. The running mission's id, or null. */
  get active() { return this.run?.id ?? null; }

  /**
   * Command. Starts a mission: makes its craft and shows the panel. Throws when one is running, when no carrier is near, or when the harbour has no open water in reach.
   * @param {string} id - a key of AIR_MISSIONS
   */
  start(id) {
    const g = this.fleet.g, b = g.player.body, home = nearestAnchorage(b.x, b.z);
    if (!(id in AIR_MISSIONS)) throw new MissionError(`Unknown mission ${id}`);
    if (this.run) throw new MissionError(`The mission "${AIR_MISSIONS[this.run.id].name}" is running. /mission stop ends it.`);
    if (id !== "capture" && Math.hypot(b.x - home.x, b.z - home.z) > MISSION_NEAR) throw new MissionError(`Go to a carrier first (a mission starts within ${MISSION_NEAR} blocks of one).`);
    this.run = {id, wave: 0, down: 0, downBefore: 0, total: 0, lap: 0, craft: [], raiders: [], clock: 0, home};
    try { ({dogfight: () => this.nextWave(), harbour: () => this.beginHarbour(), hunt: () => this.beginHunt(), escort: () => this.beginEscort(), assault: () => this.beginAssault(), capture: () => this.beginCapture(), beach: () => this.beginBeach(), rescue: () => this.beginRescue()})[id](); } catch (e) { this.clear(); this.run = null; throw e; }
    this.hud = new FrontHud(g);
    g.say(`Mission: ${AIR_MISSIONS[id].name}. ${AIR_MISSIONS[id].brief}.`);
  }

  /** Command. Dogfight: the next wave of raiders comes in on the player. */
  nextWave() {
    const r = this.run, b = this.fleet.g.player.body, size = AIR_MISSIONS.dogfight.waves[r.wave];
    r.wave++; r.total += size;
    r.craft = this.fleet.launchRaiders(size, [b.x, b.y, b.z], true);
    this.fleet.g.say(`Wave ${r.wave} of ${AIR_MISSIONS.dogfight.waves.length}: ${size} raiders inbound`);
  }

  /** Command. Harbour: the enemy ships lie on open water near the player (all of them, or none: it throws). */
  beginHarbour() {
    const r = this.run, b = this.fleet.g.player.body;
    for (const type of AIR_MISSIONS.harbour.ships) {
      const spot = this.fleet.findWater([b.x, b.z], HARBOUR_MIN, HARBOUR_MAX);
      if (!spot) throw new MissionError("There is no open water in reach: fly to the sea, near the carrier.");
      r.craft.push(this.fleet.spawnEnemyShip(type, spot, [b.x, b.z], true));
      r.total++;
    }
  }

  /** Command. Hunt: the enemy submarines run submerged in deep water near the player (all of them, or none: it throws). */
  beginHunt() {
    const r = this.run, b = this.fleet.g.player.body;
    for (let i = 0; i < AIR_MISSIONS.hunt.subs; i++) {
      const spot = this.fleet.findWater([b.x, b.z], HUNT_MIN, HUNT_MAX, DIVE_WATER);
      if (!spot) throw new MissionError("There is no deep water in reach: sail out from the carrier to open sea.");
      r.craft.push(this.fleet.spawnEnemySub(spot, [b.x, b.z], true));
      r.total++;
    }
  }

  /** Command. Assault: the enemy carrier group's planes and ships are the targets (they are not removed when the mission ends: only your guns remove them). */
  beginAssault() {
    const r = this.run, b = this.fleet.g.player.body, enemy = ANCHORAGES.find(a => a.enemy);
    if (Math.hypot(b.x - enemy.x, b.z - enemy.z) > ASSAULT_NEAR) throw new MissionError(`Go to the enemy carrier group first: Warp (J), Places, ${enemy.name}.`);
    this.fleet.populate();
    r.craft = this.fleet.garrisonUnits(enemy); r.total = r.craft.length; r.keep = true; r.enemy = enemy;
    if (!r.total) throw new MissionError("This group is already destroyed. It comes back when you load the world again.");
  }

  /** Command. Capture: the airbase's planes and crew are the targets (they stay when the mission ends; the base is the player's when all are down). */
  beginCapture() {
    const r = this.run, f = this.fleet, b = f.g.player.body, base = nearestBase(b.x, b.z);
    if (Math.hypot(b.x - base.x, b.z - base.z) > CAPTURE_NEAR) throw new MissionError(`Go to the airbase first: Warp (J), Places, ${base.name}.`);
    if (f.captured.has(base.id)) throw new MissionError("This airbase is already yours. It is held by the enemy again when you load the world again.");
    placeBase(f.g);
    r.base = base; r.keep = true; r.home = base;
    r.craft = f.garrisonUnits(base); r.crew = [...f.baseCrew.entries()].filter(([key]) => key.startsWith(base.id + "/")).map(([, m]) => m);
    r.total = r.craft.length + r.crew.length;
    if (!r.total) throw new MissionError("The garrison is not here yet: walk closer to the airbase.");
  }

  /**
   * Command. Puts the pirates of a mission on a shore spot. A pirate stands on the nearest land cell to a random point round the spot.
   * @param {string[]} kinds @param {number[]} spot - [x, y, z] @returns {object[]} the creatures
   */
  placeFoes(kinds, spot) {
    const g = this.fleet.g;
    return kinds.map(kind => {
      const a = Math.random() * Math.PI * 2, d = Math.random() * FOE_SPREAD, x = Math.floor(spot[0] + Math.cos(a) * d), z = Math.floor(spot[2] + Math.sin(a) * d), y = Math.max(g.world.topY(x, z), spot[1] - 1) + 1;
      const m = g.mobs.spawn(kind, x + 0.5, y, z + 0.5, {home: [x, z]});
      m.mission = true;
      return m;
    });
  }

  /** Command. Beach: the pirates on a shore, and the landing craft must be in the berth. */
  beginBeach() {
    const r = this.run, g = this.fleet.g, b = g.player.body;
    if (!this.fleet.ships().some(a => a.controller.type === "landing_craft" && sideOf(a.controller.team) === "friend")) throw new MissionError("The landing craft is not here: start the mission at the carrier's berth.");
    r.spot = findShore(g.world, [b.x, b.z], SHORE_MIN, SHORE_MAX);
    if (!r.spot) throw new MissionError("There is no beach in reach: the shore is not loaded yet.");
    r.foes = this.placeFoes(AIR_MISSIONS.beach.foes, r.spot); r.total = r.foes.length; r.phase = "board";
  }

  /** Command. Rescue: the pilot on a shore with his guards. */
  beginRescue() {
    const r = this.run, g = this.fleet.g, b = g.player.body;
    r.spot = findShore(g.world, [b.x, b.z], SHORE_MIN, SHORE_MAX);
    if (!r.spot) throw new MissionError("There is no shore in reach: the ground is not loaded yet.");
    const x = Math.floor(r.spot[0]), z = Math.floor(r.spot[2]);
    r.pilot = g.mobs.spawn(MARINE_KIND, x + 0.5, r.spot[1], z + 0.5, {home: [x, z], variant: {hue: randomLookKey("pilot")}});
    r.pilot.mission = true;
    r.foes = this.placeFoes(AIR_MISSIONS.rescue.foes, r.spot); r.total = r.foes.length; r.phase = "go";
  }

  /** Command. Escort: a friendly bomber takes off the ring route over the carrier, and the first raiders come at it. */
  beginEscort() {
    const r = this.run, home = r.home, route = ringRoute([home.x, home.z], ESCORT_RADIUS, ESCORT_POINTS, ESCORT_HEIGHT), from = route[0], next = route[1];
    const yaw = Math.atan2(-(next[0] - from[0]), -(next[2] - from[2]));
    r.bomber = this.fleet.spawnFlyer({type: "bomber", team: "ally", name: "Convoy Bomber", x: from[0], y: from[1], z: from[2], yaw, speed: ESCORT_BOMBER_SPEED,
      brain: new PlaneBrain({role: "route", anchor: [home.x, 0, home.z], route}), mission: true});
    r.craft = [r.bomber]; r.clock = ESCORT_PAIR_SECONDS - ESCORT_GRACE;
  }

  /** Command. Escort: a pair of raiders comes at the bomber. */
  sendPair() {
    const r = this.run;
    r.raiders.push(...this.fleet.launchRaiders(ESCORT_RAIDERS, r.bomber.pos, true));
  }

  /** Command. One look a second (the Fleet's tick): count what is down, spawn the next wave, check for the end. */
  step(dt) {
    const r = this.run;
    if (!r) return;
    const g = this.fleet.g, b = g.player.body, home = r.base ?? nearestAnchorage(b.x, b.z);
    if (g.player.dead) return this.finish(false, "You were shot down.");
    if (Math.hypot(b.x - home.x, b.z - home.z) > MISSION_RANGE) return this.finish(false, "You left the area.");
    r.clock += dt;
    const gone = a => a.dead || a.controller.dying;
    const downFoe = m => m.removed || m.health <= 0;
    if (r.id === "dogfight") {
      r.down = r.downBefore + r.craft.filter(gone).length;
      if (r.craft.every(gone)) { if (r.wave < AIR_MISSIONS.dogfight.waves.length) { r.downBefore += r.craft.length; this.nextWave(); } else this.finish(true); }
    } else if (r.id === "harbour" || r.id === "hunt") {
      r.down = r.craft.filter(gone).length;
      if (r.down === r.total) this.finish(true);
    } else if (r.id === "assault") {
      for (const u of this.fleet.garrisonUnits(r.enemy)) if (!r.craft.includes(u)) { r.craft.push(u); r.total++; } // a slot whose deck loaded late
      r.down = r.craft.filter(gone).length;
      if (r.down === r.total) this.finish(true);
    } else if (r.id === "capture") {
      for (const u of this.fleet.garrisonUnits(r.base)) if (!r.craft.includes(u)) { r.craft.push(u); r.total++; } // a slot whose apron loaded late
      for (const [key, m] of this.fleet.baseCrew) if (key.startsWith(r.base.id + "/") && !r.crew.includes(m)) { r.crew.push(m); r.total++; }
      r.down = r.craft.filter(gone).length + r.crew.filter(downFoe).length;
      if (r.down === r.total) { this.fleet.captured.add(r.base.id); g.say(`${r.base.name} is yours: its planes and marines come now`); this.finish(true); }
    } else if (r.id === "beach") {
      r.down = r.foes.filter(downFoe).length;
      r.gap = Math.hypot(b.x - r.spot[0], b.z - r.spot[2]);
      if (r.down === r.total) return this.finish(true);
      if (r.gap > SHORE_LEAVE) return this.finish(false, "You left the beach.");
      if (r.phase === "board" && this.fleet.sailed?.controller.type === "landing_craft") { r.phase = "sail"; g.say(AIR_MISSIONS.beach.steps.sail); }
      else if (r.phase === "sail" && !this.fleet.sailed && r.gap < SHORE_AT) { r.phase = "clear"; g.say(AIR_MISSIONS.beach.steps.clear); }
    } else if (r.id === "rescue") {
      r.gap = r.phase === "home" ? Math.hypot(b.x - home.x, b.z - home.z) : Math.hypot(b.x - r.pilot.body.x, b.z - r.pilot.body.z);
      if (r.phase !== "home" && Math.hypot(b.x - r.spot[0], b.z - r.spot[2]) > SHORE_LEAVE) return this.finish(false, "You left the pilot behind.");
      if (r.phase !== "home" && downFoe(r.pilot)) return this.finish(false, "The pilot was killed.");
      if (r.phase === "go" && r.gap < PILOT_NEAR) { r.phase = "pickup"; g.say(AIR_MISSIONS.rescue.steps.pickup); }
      else if (r.phase !== "home" && r.pilot.bst?.squad) { r.phase = "home"; r.squadWith = squadSize(g.mobs); g.say(AIR_MISSIONS.rescue.steps.home); }
      else if (r.phase === "home") {
        if (squadSize(g.mobs) < r.squadWith) return this.finish(false, "The pilot was lost.");
        if (r.gap < RESCUE_HOME) return this.finish(true);
      }
    } else {
      if (gone(r.bomber)) return this.finish(false, "The bomber was shot down.");
      r.raiders = r.raiders.filter(a => { if (gone(a)) { r.down++; return false; } return true; });
      r.lap = Math.min(1, r.bomber.controller.brain.leg / r.bomber.controller.brain.route.length);
      if (r.bomber.controller.brain.done) return this.finish(true);
      if (r.clock >= ESCORT_PAIR_SECONDS && r.raiders.length + ESCORT_RAIDERS <= ESCORT_MAX_RAIDERS) { r.clock = 0; this.sendPair(); }
    }
  }

  /** Command. Ends the running mission: removes its craft and the panel; on a win the reward goes to the pack. @param {boolean} won @param {string} [why] */
  finish(won, why) {
    const g = this.fleet.g, r = this.run, m = AIR_MISSIONS[r.id];
    this.clear();
    this.run = null;
    if (!won) { g.say(`Mission failed: ${m.name}. ${why ?? ""}`.trim()); return; }
    const b = g.player.body;
    for (const [key, n] of m.reward) { const left = g.inventory.add(ITEM[key], n); if (left) g.drops.spawn({id: ITEM[key], n: left}, [b.x, b.y + 1, b.z]); }
    g.say(`Mission complete: ${m.name}. Reward: ${m.reward.map(([k, n]) => `${n} ${items[ITEM[k]].name}`).join(", ")}`);
  }

  /** Command. Removes the mission's craft and its panel. */
  clear() {
    const r = this.run, g = this.fleet.g;
    for (const a of [...(r?.keep ? [] : r?.craft ?? []), ...(r?.raiders ?? [])]) if (!a.dead && !a.controller.dying) g.assemblies.remove(a); // a wreck is left to blow up
    for (const m of [...(r?.foes ?? []), ...(r?.pilot && !r.pilot.bst?.squad ? [r.pilot] : [])]) if (!m.removed) g.mobs.remove(m);
    this.hud?.dispose(); this.hud = null;
  }

  /** Command. Ends the mission without a result (`/mission stop`). */
  stop() { if (!this.run) throw new MissionError("No mission is running."); this.clear(); this.run = null; }

  /** Command. The world is closing: removes the panel. */
  dispose() { this.hud?.dispose(); this.hud = null; this.run = null; }

  /** Command. Updates the panel every frame. @param {number} dt */
  update(dt) {
    if (!this.run || !this.hud) return;
    this.hud.update(dt, () => missionSnapshot(this.run.id, this.run, Object.keys(AIR_MISSIONS).indexOf(this.run.id)));
  }
}
