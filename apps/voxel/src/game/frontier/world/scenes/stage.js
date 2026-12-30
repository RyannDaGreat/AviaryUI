/**
 * The stage of the acted scenes: finds the sim's events that are playing now near the player, builds each scene's plan (zombies.js) once, and each frame puts the actors where the plan has
 * them at the seconds into the scene the one clock gives (clock.js secondsInto). Nothing is decided here and nothing is kept between frames but what is drawn: a jump over a scene shows
 * nothing, a jump into it shows it part way, and x1 and x1000 agree. The residents of a scene (the victim, the guards, the victim's household) are the town's own avatars (life.js asks `placeOf`);
 * the zombies are creatures made here, puppets like the avatars, and removed when the scene ends. The guards' racks are racks.js.
 *
 * Glossary: scene = one event of the sim acted out (a zombie night); role = what a resident does in a scene (victim, guard, kin); cue = a sound or puff the plan puts at an instant of a scene.
 * Every number here is invented, not approved by owner.
 */
import {eventBaseDay, sceneStart, secondsInto, ZOMBIE_NIGHT_AT} from "./clock.js";
import {planZombieNight, yawOf, lengthOf, trimEnd} from "./zombies.js";
import {strikeArms, walkOfTheDead, ZOMBIE_SCALE, CHEST_Y} from "./acts.js";
import {rackPlace, TORCH_LIGHT} from "./racks.js";
import {classOf} from "../ages.js";
import {findPath, nearestOpen} from "../pathfind.js";
import {gateCells} from "../walls.js";
import {hash01} from "../schedule.js";
import {GROUND_Y} from "../paint.js";
import {START_TIME} from "../calendar.js";

/** Scenes are looked at while the player is within this many blocks of the town's centre beyond its reach. */
const SCENE_RANGE = 140;
/** Blocks outside a town's gate where its zombies come into being, and blocks in from the gate where the route inside begins. */
const SPAWN_DISTANCE = 18, INSIDE_STEP = 2;
/** The longest a scene can last (days), so scanning the events backwards can stop: the plans' durations are under this. */
const LONGEST_SCENE_DAYS = 0.4;
/** Cues older than this many scene seconds are not played (a jump over them): a long jump would sound them all at once. Not a limit on the scene, only on the noise after a time jump. */
const CUE_WINDOW = 1.5;
/** Blocks above the ground a sound is placed (a person's head), and the creature's flash time after a hit (seconds, mobs.js 0.22). */
const SOUND_HEIGHT = 1.2, FLASH_SECONDS = 0.22;
/** The angle (radians) a fallen zombie lies at (on its back), and the blocks its lying body sinks. */
const LYING_ANGLE = 1.5, LYING_SINK = 0.15;
/** Smoke of a zombie that has fallen and is gone: rgb, puffs, speed, size, life seconds, gravity (particles.burst). */
const SMOKE = {rgb: [0.3, 0.3, 0.3], count: 14, speed: 1.2, size: 0.12, life: 0.9, gravity: -0.4};
/** Blocks before their own door that the zombies reach the victim (the strike spot): the walk the household helps them over. The route is cut to half its length when it is shorter than this. */
const HELP_DISTANCE = 8, SHORT_ROUTE_KEEP = 0.5;
/** The youngest age (years) of the household members who come out to help (the sim's youth; children stay in). */
const KIN_AGE = 14;
/** Blocks above the ground at the guard's feet the torch flame is, held up in the left hand. */
const TORCH_HEIGHT = 1.5;
/** What a resident of the scene does, in words for the live log and the resident's card, by act. */
const DOING = {
  victim: {idle: "hears the bell", flee: "runs for home", alarmed: "sees the dead coming", struck: "is struck down by a zombie", rise: "is helped to their feet", limp: "is helped home"},
  kin: {idle: "waits indoors", flee: "runs out to help", tend: "kneels by the fallen", support: "helps them home"},
  guard: {idle: "stands watch", flee: "stands watch", take: "takes a spear and a torch from the rack", march: "marches against the dead", guard: "waits for the dead", thrust: "spears a zombie", stow: "puts the spear and torch back"},
};

export class Scenes {
  /** @param {object} rt - the FrontierRuntime */
  constructor(rt) {
    this.rt = rt; this.g = rt.g;
    this.cache = new Map(); // event index -> {plan, start, version, mobs: Map(zombie index -> creature), prevT, roles}
    this.roles = new Map(); // person id -> the scene they act in now
  }

  /**
   * Query. The zombie nights of the sim that are on now, or yet to come within a day, near the player: [{event, town, start (clock days), seconds}].
   * @returns {Array<{event: object, town: object, start: number, seconds: number}>} newest first
   */
  active() {
    const rt = this.rt, snap = rt.state?.snap, out = [];
    if (!snap) return out;
    const base = eventBaseDay(snap.daysPerYear), b = this.g.player.body;
    for (let i = rt.events.length - 1; i >= 0; i--) {
      const e = rt.events[i];
      if (e.day - base + 1 < rt.clock - LONGEST_SCENE_DAYS) break; // events are in order: nothing earlier can still be on
      if (e.day - base > rt.clock) continue; // not arrived yet (only after the clock is set back)
      if (e.kind !== "hazard" || e.data?.hazard !== "zombies" || e.data.victim === undefined) continue; // old saved worlds carry no victim
      const town = rt.plan.towns.find(t => t.id === e.town);
      if (!town || Math.hypot(b.x - town.cx, b.z - town.cz) > SCENE_RANGE + town.reach) continue;
      out.push({event: e, town, start: sceneStart(e, base, (START_TIME + ZOMBIE_NIGHT_AT) % 1)});
    }
    return out;
  }

  /**
   * Query (reads the sim's state and the avatars' entries; caches the plan). The plan of a zombie night near the player: the route the zombies walk (a gate of the town, then the town's lanes to the strike
   * spot HELP_DISTANCE blocks short of the victim's door), the victim (where the bell finds them, the run to the strike spot, the walk home), their household, and the guards with where each stands when the
   * scene begins and where their spear and torch are kept. Null when the sim's victim is no longer in the town's list (they died) or has no house: no door to act at.
   * @returns {{plan: object, victimId: number, kinIds: number[]}|null}
   */
  build(event, town) {
    const rt = this.rt, av = rt.avatars, people = rt.state.people[town.id] ?? [], open = av.openOf(town), tod = (START_TIME + ZOMBIE_NIGHT_AT) % 1;
    const victim = people.find(p => p.id === event.data.victim);
    if (!victim) return null;
    const entryOf = p => av.entry(p, town), ve = entryOf(victim), homeIn = ve.places.homeIn;
    if (!homeIn) return null;
    const [front, door, inside] = homeIn, pathTo = (a, b) => findPath(open, a, b) ?? [b];
    const spotOf = p => { const e = entryOf(p), w = av.placeNormal(e, tod); return w.hidden ? e.places.home : [w.x, w.z]; };
    const full = zombieRoute(town, open, front, event.index), total = lengthOf(full), keep = Math.max(total - HELP_DISTANCE, total * SHORT_ROUTE_KEEP);
    const route = trimEnd(full, total - keep), strike = route.at(-1), indoors = av.placeNormal(ve, tod).hidden;
    const from = indoors ? inside : spotOf(victim), run = indoors ? [door, front, ...pathTo(front, strike)] : pathTo(from, strike);
    const sameDoor = p => entryOf(p).places.homeIn?.[1].join() === door.join();
    const kin = people.filter(p => p.id !== victim.id && p.age >= KIN_AGE && sameDoor(p) && !rt.wayfarers.hides(p.id) && av.placeNormal(entryOf(p), tod).hidden);
    const guards = people.filter(p => p.job === "guard" && !p.away && p.age >= 16 && !rt.wayfarers.hides(p.id) && !rt.roadcrews.hides(p.id)).map(p => {
      const rack = rackPlace(town, p);
      return {id: p.id, from: spotOf(p), rack: rack.at, rackFace: rack.face};
    });
    const plan = planZombieNight({route, victim: {from, run, hitY: CHEST_Y[classOf(victim.age).name], home: [...pathTo(strike, front), door, inside], door, kin: kin.length}, guards, pack: event.data.zombies, pathTo, open: (x, z) => open(x, z)});
    return {plan, victimId: victim.id, kinIds: kin.map(p => p.id)};
  }

  /** Command. One frame: the clock's second in each scene, its zombies placed and posed, its sounds played. Call before the avatars' update. @param {number} dt */
  update(dt) {
    const rt = this.rt, game = rt.animStep(dt), seen = new Set(), roles = new Map();
    for (const {event, town, start} of this.active()) {
      const daySeconds = this.g.ages.daySeconds;
      let s = this.cache.get(event.index);
      if (!s || s.version !== rt.avatars.version) { if (s) this.dropMobs(s); s = {...this.build(event, town), version: rt.avatars.version, mobs: new Map(), prevT: null, start, town, index: event.index}; this.cache.set(event.index, s); }
      seen.add(event.index);
      if (!s.plan) continue; // not acted (see build)
      const t = secondsInto(rt.clock, start, s.plan.duration, daySeconds);
      s.t = t;
      if (t === null) { this.dropMobs(s); s.prevT = null; continue; }
      this.playCues(s, t);
      this.placeZombies(s, t, game);
      roles.set(s.victimId, {scene: s, kind: "victim", at: s.plan.victim.at});
      s.kinIds.forEach((id, k) => roles.set(id, {scene: s, kind: "kin", at: s.plan.kin[k].at}));
      s.plan.guards.forEach(g => { if (g.busy) roles.set(g.id, {scene: s, kind: "guard", at: g.at}); });
      s.prevT = t;
    }
    for (const [index, s] of this.cache) if (!seen.has(index)) { this.dropMobs(s); this.cache.delete(index); }
    this.roles = roles;
  }

  /**
   * Query. Whether a guard has their spear and torch off the rack for a scene now (from the grasp of the take to the letting go of the stow).
   * @param {number} id - the guard's person id @returns {boolean}
   */
  heldOut(id) {
    for (const s of this.cache.values()) {
      if (s.t == null || !s.plan) continue;
      const r = s.plan.racks.find(k => k.id === id);
      if (r && s.t >= r.takenAt && s.t < r.backAt) return true;
    }
    return false;
  }

  /**
   * Query. The dynamic lights of the torches the guards carry in a scene now: [[x, y, z, level]].
   * @returns {number[][]}
   */
  lights() {
    const out = [];
    for (const s of this.cache.values()) {
      if (s.t == null || !s.plan) continue;
      for (const r of s.plan.racks) {
        if (s.t < r.takenAt || s.t >= r.backAt) continue;
        const g = s.plan.guards.find(k => k.id === r.id).at(s.t);
        out.push([g.x, this.rt.ground.heightAt(Math.floor(g.x), Math.floor(g.z)) + 1 + TORCH_HEIGHT, g.z, TORCH_LIGHT]);
      }
    }
    return out;
  }

  /** Command. Plays the cues of the plan between the last frame's second and this one's (none after a jump: a gap longer than CUE_WINDOW only moves the mark). */
  playCues(s, t) {
    if (s.prevT === null || t < s.prevT || t - s.prevT > CUE_WINDOW) return;
    for (const c of s.plan.cues) {
      if (c.t <= s.prevT || c.t > t) continue;
      const [x, z] = c.at ?? [s.town.cx, s.town.cz];
      this.g.sound(c.name, x, this.rt.ground.heightAt(Math.floor(x), Math.floor(z)) + SOUND_HEIGHT, z, {volume: c.volume});
    }
  }

  /** Command. Makes, moves and poses the scene's zombies for the second `t`, and takes away those that are not there (before they come, after they fall or leave). */
  placeZombies(s, t, game) {
    const mobs = this.g.mobs, rt = this.rt;
    s.plan.zombies.forEach((z, i) => {
      const w = z.at(t);
      let m = s.mobs.get(i);
      if (!w.here) { if (m) { if (w.smoke) this.smoke(m); mobs.remove(m); s.mobs.delete(i); } return; }
      if (!m) { m = mobs.spawn("zombie", w.x, GROUND_Y + 1, w.z, {spawnKey: `scene:${s.index}:${i}`}); m.puppet = true; m.health = 1e9; m.model.group.scale.setScalar(ZOMBIE_SCALE); m.scene = {index: i}; s.mobs.set(i, m); }
      const y = rt.ground.heightAt(Math.floor(w.x), Math.floor(w.z)) + 1;
      m.body.x = w.x; m.body.z = w.z; m.body.y = y - w.fall * LYING_SINK; m.yaw = w.yaw; m.state = w.state === "wind" ? "wind" : "chase"; m.body.vx = m.body.vy = m.body.vz = 0;
      m.flash = w.flash ? FLASH_SECONDS : 0;
      mobs.animate(m, game);
      m.model.group.rotation.x = 0;
      if (w.swing !== null) strikeArms(m, w.swing, s.plan.aim);
      else if (w.state === "walk") walkOfTheDead(m, m.age);
      if (w.fall > 0) m.model.group.rotation.x = LYING_ANGLE * w.fall; // tips over backwards (the model faces -z: +x rotation lays it on its back)
    });
  }

  /** Command. A puff of smoke where a fallen zombie was. */
  smoke(m) { const b = m.body, S = SMOKE; this.g.particles.burst([b.x, b.y + 0.3, b.z], S.rgb, S.count, S.speed, S.size, S.life, S.gravity); }

  /** Command. Removes the creatures of a scene. */
  dropMobs(s) { for (const m of s.mobs.values()) this.g.mobs.remove(m); s.mobs.clear(); }

  /** Command. Removes every scene creature (leaving the world). */
  clear() { for (const s of this.cache.values()) this.dropMobs(s); this.cache.clear(); this.roles.clear(); }

  /**
   * Query. What a resident does in a scene now, as an Avatars place (placeAt result with `scene`), or null when they play no part now.
   * @param {{person: {id: number}}} e - the avatar entry @returns {object|null}
   */
  placeOf(e) {
    const role = this.roles.get(e.person.id);
    if (!role) return null;
    const s = role.at(role.scene.t);
    return {x: s.x, z: s.z, dx: -Math.sin(s.yaw), dz: -Math.cos(s.yaw), moving: !!s.moving, hidden: !!s.hidden, doing: DOING[role.kind][s.act] ?? DOING[role.kind].idle, lift: 0, scene: {act: s.act, actT: s.actT, flash: !!s.flash}};
  }

  /**
   * Command. Poses a scene resident for this frame (the act the plan gives, at the time it gives), after the walk animation. @param {{mob: object}} e @param {{scene: {act: string, actT: number}}} w
   */
  pose(e, w) { const acts = this.rt.avatars.acts; if (w.scene.act) acts.pose(e.mob, w.scene.act, w.scene.actT); else if (e.mob.posedAct) acts.unpose(e.mob); }
}

/**
 * Query. The way the zombies walk: in from a point outside the town at a bearing the event index picks, through the town's gate nearest that bearing (or straight in when the town has no
 * wall), then along the lanes to `door`.
 * @param {object} town - plan town @param {(x: number, z: number) => boolean} open @param {number[]} door - [x, z] where the route ends @param {number} salt - the event's index (the bearing)
 * @returns {number[][]} [x, z] points, the last is `door`
 */
export function zombieRoute(town, open, door, salt) {
  const angle = hash01(salt, 41) * 2 * Math.PI, aim = [town.cx + Math.cos(angle) * town.reach, town.cz + Math.sin(angle) * town.reach];
  const gates = (town.gates ?? []).map(g => { const {cells, out} = gateCells(town, g), c = [cells[0][0] + 0.5, cells[0][1] + 0.5], step = [[0, -1], [1, 0], [0, 1], [-1, 0]][out]; return {c, step, side: g.side}; });
  return routeVia(town, open, door, angle, aim, gates);
}

/** Pure function. Which way the dead come in at a town, in words, for the live log: the side of the gate they use, or "the edge of town" when the town has no gate. @example zombieComesBy({cx: 0, cz: 0, reach: 30, wall: 20, gates: [{side: "e", at: 2}]}, 5) // "the east gate" */
export function zombieComesBy(town, salt) {
  const angle = hash01(salt, 41) * 2 * Math.PI, aim = [town.cx + Math.cos(angle) * town.reach, town.cz + Math.sin(angle) * town.reach];
  const gates = (town.gates ?? []).map(g => ({c: gateCells(town, g).cells[0], side: g.side}));
  if (!gates.length) return "the edge of town";
  const g = gates.reduce((a, b) => (Math.hypot(b.c[0] - aim[0], b.c[1] - aim[1]) < Math.hypot(a.c[0] - aim[0], a.c[1] - aim[1]) ? b : a));
  return `the ${{n: "north", e: "east", s: "south", w: "west"}[g.side]} gate`;
}

/** Query. The route of zombieRoute once the gate list is known. */
function routeVia(town, open, door, angle, aim, gates) {
  if (!gates.length) {
    const start = aim, inside = nearestOpen(open, [town.cx + Math.cos(angle) * (town.reach - INSIDE_STEP), town.cz + Math.sin(angle) * (town.reach - INSIDE_STEP)]);
    return [start, ...(findPath(open, inside, door) ?? [door])];
  }
  const g = gates.reduce((a, b) => (Math.hypot(b.c[0] - aim[0], b.c[1] - aim[1]) < Math.hypot(a.c[0] - aim[0], a.c[1] - aim[1]) ? b : a));
  const outside = [g.c[0] + g.step[0] * SPAWN_DISTANCE, g.c[1] + g.step[1] * SPAWN_DISTANCE], inside = [g.c[0] - g.step[0] * INSIDE_STEP, g.c[1] - g.step[1] * INSIDE_STEP];
  return [outside, g.c, inside, ...(findPath(open, nearestOpen(open, inside), door) ?? [door])];
}
