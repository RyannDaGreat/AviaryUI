/**
 * Road crews of the Frontier: the stretches of road the towns are laying (snapshot.roadworks, from the sim's road projects). The sim says
 * how many labor days a stretch needs and has had; the world lays its cells in proportion (clearing, levelling, then the path, live.js
 * repaints them), and near the player shows the crew at the front, the residents who are builders of the town, hammering in the work legs of
 * the day. After a time jump the laid share is computed from the clock directly; nothing is acted out for years nobody watched.
 *
 * The sim has no road wear and no repair job: a stretch that was dug up or torn up (live.js holes, the `damage_road` command) goes back to
 * unbuilt in the sim, and the same road building lays it again, so repair is this same crew refilling exactly the cells that are missing.
 *
 * Glossary: roadwork = one stretch under construction, as the sim lists it; front = the first cell not yet laid; crew = the builders of the
 * town at work on it (the sim's own crew list when it has one, else the town's builders shared out over its projects).
 */
import {townOf} from "./townof.js";
import {workerAppearance, paceOf, WALK_SPEED, SHOW_RADIUS, HIDE_RADIUS} from "./life.js";
import {LEGS} from "./schedule.js";
import {classOf} from "./ages.js";
import {standLevels} from "./walk.js";
import {atWork, laidFraction} from "./roadwork.js";
import {CYCLE, soundsBetween} from "./activities.js";

/** Blocks the crew stands to the side of the road's middle line (the pounding hammer head lands POUND_REACH in front of the feet: on the outer lane of the three-cell road, 1 from the middle line), and between neighbours along it. */
const POUND_REACH = 0.9, STAND_OFF = 1.0 + POUND_REACH, STAND_GAP = 1.2;
/** Steps the laid share is counted in when deciding to repaint (a stretch has about thirty cells: finer than a cell). */
const LAID_STEPS = 60;
/** Seconds into a hammer stroke cycle the crew members are offset from one another (so they do not strike together). */
const STROKE_OFFSET = 0.37;
/** Blocks from the front's standing place within which a crew member is at it (hammers), and from their resting place within which they are back (the town's own avatar shows them from there on). */
const AT_WORK = 0.3, BACK_REACHED = 1.5;
/** Blocks above and below the terrain's surface in which the real floor under a crew member's start is looked for (a lot's floor, a step, a bank): a few, for the surface is where the ground says. Not approved by owner. */
const STAND_SEARCH = 2;

/**
 * Pure function. The crew of one road project: the sim's own crew list when it has one (living residents of the town), else the town's builders shared out over its underway projects.
 *
 * @param {{crew: number[]}} w - snapshot.roadworks entry
 * @param {Array<{id: number, job: string, age: number, away: boolean}>} people - the town's residents @param {number} others - underway projects of the town besides road stretches
 * @param {number} index - this project's place among the town's road stretches @param {number} stretches - how many road stretches the town has under way
 * @returns {number[]} person ids
 * @example crewOf({crew: [7, 99]}, [{id: 7, job: "builder", age: 30, away: false}], 0, 0, 1) // [7]
 * @example crewOf({crew: []}, [{id: 1, job: "builder", age: 30, away: false}, {id: 2, job: "builder", age: 30, away: false}], 0, 0, 1) // [1] (one builder on the house under way, one on the road)
 */
export function crewOf(w, people, others, index, stretches) {
  const living = new Map(people.map(p => [p.id, p])), named = w.crew.filter(id => living.has(id));
  if (named.length) return named;
  const builders = people.filter(p => p.job === "builder" && !p.away && classOf(p.age).look === "adult").map(p => p.id).sort((a, b) => a - b), n = others + stretches;
  return n ? builders.filter((_, i) => i % n === others + index) : [];
}

/**
 * Pure function. Where the crew member with place `i` stands at the front: alternating sides of the road, facing it, and spaced along it.
 * @param {number} fx @param {number} fz - the front @param {number} ux @param {number} uz - unit direction the road is laid in @param {number} i - place in the crew @returns {number[]} [x, z]
 * @example standOf(10, 20, 1, 0, 0) // [9.4, 18.1] (beside the road, 1.9 to the side of its middle line, 0.6 behind the front)
 * @example standOf(10, 20, 1, 0, 1) // [9.4, 21.9] (the second member on the other side)
 */
export function standOf(fx, fz, ux, uz, i) {
  const side = i % 2 ? 1 : -1, along = (Math.floor(i / 2) - 0.5) * STAND_GAP;
  return [fx + ux * along - uz * side * STAND_OFF, fz + uz * along + ux * side * STAND_OFF];
}

export class RoadCrews {
  /** @param {object} rt - the FrontierRuntime (g, base, state, clock, live, avatars, ground) */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.works = []; this.sig = ""; this.shown = new Map(); }

  /**
   * Command. Takes a new state: lists the stretches under way with their road index, segment, laid-share inputs and crew.
   * @param {{snap: object, people: object}} s
   */
  take(s) {
    const snap = s.snap, per = new Map();
    this.works = [];
    for (const w of snap.roadworks ?? []) {
      const edge = snap.edges[w.edge], ri = this.rt.base.roads.findIndex(r => r.a === edge.a && r.b === edge.b);
      if (ri < 0) continue; // a road to a founded town: no partial stretches are drawn there
      const mine = per.get(w.town) ?? [];
      mine.push(w); per.set(w.town, mine);
      this.works.push({w, ri, si: w.segment, key: `road:${ri}:${w.segment}`, edge, from: w.town === edge.a ? "a" : "b"});
    }
    for (const x of this.works) {
      const town = townOf(snap, x.w.town), mine = per.get(x.w.town), others = town.buildings.underway.length; // buildings under way: they take builders too
      x.crew = crewOf(x.w, s.people[x.w.town] ?? [], others, mine.indexOf(x.w), mine.length);
      x.people = (s.people[x.w.town] ?? []).filter(p => x.crew.includes(p.id));
      x.townName = town.name; x.toName = townOf(snap, x.edge.a === x.w.town ? x.edge.b : x.edge.a).name;
    }
  }

  /** Query. The laid shares of the stretches under way at the clock, as live.js wants them. @returns {Map<string, {f: number, from: "a"|"b"}>} */
  fractions() {
    const dayFrac = this.rt.clock - Math.floor(this.rt.clock);
    return new Map(this.works.map(x => [x.key, {f: laidFraction(x.w, x.crew.length, dayFrac), from: x.from}]));
  }

  /** Query. The people in the crews of the stretches whose stone has come (the ones that work now: a stretch that waits for stone has nobody on it). @returns {Set<number>} person ids @example crews.crewIds() // Set {559, 573} */
  crewIds() { return new Set(this.works.filter(x => x.w.ready).flatMap(x => x.crew)); }

  /** Query. Whether a resident is shown at the road by a crew now (the town's own avatars must not draw them too). @param {number} id */
  hides(id) { for (const m of this.shown.values()) if (m.some(mob => mob.frontierCrew.id === id)) return true; return false; }

  /**
   * Query. Where a crew member starts: where the resident's own creature stands; with no creature (the resident is not near the player), the point their walk from where the town's plan had them as the work leg began
   * has reached by now, in a straight line at their pace toward the front (so nobody is made up at the road: the crew comes from where it lives, and a member beyond the draw distance simply is not drawn).
   * @param {object} e - the Avatars entry @param {number} tod @param {number[]} goal - [x, z] their place at the front @returns {{x: number, y: number, z: number}}
   */
  startOf(e, tod, goal) {
    const own = e.mob?.body;
    if (own) return {x: own.x, y: own.y, z: own.z};
    const leg = LEGS.find(l => l.name === "work" && tod >= l.from && tod < l.to), from = this.restOf(e, leg.from), len = Math.hypot(goal[0] - from.x, goal[1] - from.z);
    const k = len ? Math.min(1, (tod - leg.from) * this.g.ages.daySeconds * WALK_SPEED * paceOf(e.person) / len) : 1;
    const x = from.x + (goal[0] - from.x) * k, z = from.z + (goal[1] - from.z) * k, top = this.rt.ground.heightAt(Math.floor(x), Math.floor(z)) + 1; // the plan's own floor (standY) is the town's: out on the road the real ground is what is under the spot
    return {x, y: standLevels(this.g.world, Math.floor(x), Math.floor(z), top - STAND_SEARCH, top + STAND_SEARCH)[0] ?? top, z};
  }

  /**
   * Command. Gives one member of a stretch's crew a creature at their start (startOf), when that place is near enough to the player to be drawn (life.js SHOW_RADIUS: the world is loaded there). They walk to the front from there.
   * @param {object} x - the work @param {object} p - the person @param {number} i - their place in the crew @param {number} tod @param {number[]} goal - [x, z] their place at the front
   */
  show(x, p, i, tod, goal) {
    const rt = this.rt, e = rt.avatars.entryOf(p, rt.plan.towns.find(t => t.id === x.w.town)), at = this.startOf(e, tod, goal), pl = this.g.player.body;
    if (Math.hypot(pl.x - at.x, pl.z - at.z) >= SHOW_RADIUS) return;
    const m = this.g.mobs.spawn("gnome", at.x, at.y, at.z, {home: [0, 0], spawnKey: `frontier:crew:${x.key}:${p.id}`, ages: ["adult"], appearance: workerAppearance("builder", String(p.id), ["adult"])});
    m.puppet = true; m.job = null; m.health = 1e9; m.gnomeName = p.name; m.frontierCrew = {id: p.id, i, key: x.key, town: x.w.town, ent: {mob: m, person: p, town: {id: x.w.town}}, back: false}; // ent: what bodies.js needs of a villager
    this.shown.set(x.key, [...(this.shown.get(x.key) ?? []), m]);
  }

  /** Command. Takes one crew member out of the world (a hand-over to the town's own avatar, or out of sight); the key goes with the last. @param {string} key @param {object} m */
  release(key, m) {
    this.g.mobs.remove(m);
    const rest = (this.shown.get(key) ?? []).filter(o => o !== m);
    if (rest.length) this.shown.set(key, rest); else this.shown.delete(key);
  }

  /** Command. Takes a crew's creatures out of the world. */
  drop(key) { for (const m of this.shown.get(key) ?? []) this.g.mobs.remove(m); this.shown.delete(key); }

  /** Command. Removes every creature (leaving the world). */
  clear() { for (const key of [...this.shown.keys()]) this.drop(key); }

  /** Command. One game step: tells the world how much of each stretch is laid, and shows and poses the crews near the player while they are at work. @param {number} dt real seconds */
  update(dt) {
    const rt = this.rt, fr = this.fractions(), sig = [...fr].map(([k, v]) => `${k}:${Math.round(v.f * LAID_STEPS)}:${v.from}`).sort().join();
    if (sig !== this.sig) { this.sig = sig; rt.live.setRoadWork(fr); }
    const tod = rt.timeOfDay(), step = rt.animStep(dt), full = dt * rt.speed;
    const live = new Set();
    for (const x of this.works) {
      const seg = rt.base.roads[x.ri].segs[x.si], f = fr.get(x.key).f, [sx, sz, ex, ez] = x.from === "a" ? [seg.x0, seg.z0, seg.x1, seg.z1] : [seg.x1, seg.z1, seg.x0, seg.z0];
      const fx = sx + (ex - sx) * f, fz = sz + (ez - sz) * f;
      live.add(x.key);
      const len = Math.hypot(ex - sx, ez - sz) || 1, ux = (ex - sx) / len, uz = (ez - sz) / len;
      if (atWork(tod) && x.w.ready) x.people.forEach((person, i) => { if (!this.hides(person.id) && !rt.sitecrews.hides(person.id)) this.show(x, person, i, tod, standOf(fx, fz, ux, uz, i)); });
      for (const m of [...(this.shown.get(x.key) ?? [])]) if (!this.outOfSight(m)) this.place(m, x, m.frontierCrew.i, fx, fz, ux, uz, step, full, !atWork(tod));
    }
    for (const key of [...this.shown.keys()]) { // a stretch that is no longer under way (finished): the crew walks home, it is not dropped
      if (live.has(key)) continue;
      for (const m of [...this.shown.get(key)]) if (!this.outOfSight(m)) this.place(m, null, m.frontierCrew.i, 0, 0, 0, 0, step, full, true);
    }
  }

  /**
   * Command. Takes a crew member out of the world when they are beyond the draw distance of the player (life.js HIDE_RADIUS, the same as every villager's creature: nobody sees them go). Returns whether it did.
   * @param {object} m @returns {boolean}
   */
  outOfSight(m) {
    const p = this.g.player.body;
    if (Math.hypot(p.x - m.body.x, p.z - m.body.z) <= HIDE_RADIUS) return false;
    this.release(m.frontierCrew.key, m);
    return true;
  }

  /** Command. Puts one crew member beside the front (alternating sides, facing the road) and has them hammer. */
  place(m, x, i, fx, fz, ux, uz, step, full, back) {
    const rt = this.rt, c = m.frontierCrew, e = rt.avatars.entries.get(c.id), tod = rt.timeOfDay();
    if (back) c.back = true;
    if (!x && !e) { this.release(c.key, m); return; } // the resident is gone from the town: nobody to walk home
    const rest = c.back && e ? this.restOf(e, tod) : null; // where the town's own avatar would be now: the crew member walks there and hands over
    const [px, pz] = rest ? [rest.x, rest.z] : standOf(fx, fz, ux, uz, i), cx = Math.floor(px), cz = Math.floor(pz);
    const to = {x: px, z: pz, dx: rest ? 0 : fx - px, dz: rest ? 1 : fz - pz, moving: false, lift: 0, doing: rest ? "is walking home from the road" : this.doingOf(x)};
    const r = rt.avatars.bodies.step(c.ent, to, full, paceOf(c.ent.person), WALK_SPEED, false, rt.ground.heightAt(cx, cz) + 1); // a real body: it walks to its place by a route on the blocks, it never passes a block
    if (rest && Math.hypot(r.x - px, r.z - pz) < BACK_REACHED) { this.release(c.key, m); return; } // back at its place (or at the door of its house): the town's avatar takes over where they stand
    const working = !rest && !r.moving && (Math.hypot(r.x - px, r.z - pz) < AT_WORK || !!c.ent.bd?.blocked?.near); // at the spot, or as near as the blocks allow (the front lies in a fence, a pile or a wall)
    m.yaw = r.moving ? Math.atan2(-r.dx, -r.dz) : Math.atan2(px - fx, pz - fz); // standing at the front it faces the front of the work (as the walkers' yaw convention is atan2(-dx, -dz))
    m.state = r.moving ? "wander" : "idle"; m.doing = rest ? to.doing : this.doingOf(x);
    this.g.mobs.animate(m, step);
    if (!working) return;
    const t = (rt.avatars.acts.now + i * STROKE_OFFSET) % CYCLE.pound, prev = m.poundT ?? t;
    const lift = m.model.group.position.y - m.body.y; // the figure's own offset over its body
    m.poundT = t; rt.avatars.acts.pose(m, "pound", t); Object.assign(m.body, {x: r.x, y: r.y, z: r.z}); m.model.group.position.set(r.x, r.y + lift, r.z); // the rig poses the limbs; the place stays the body's
    for (const [name, volume] of soundsBetween("pound", prev, t < prev ? t + CYCLE.pound : t)) this.g.sound(name, m.body.x, m.body.y + 1, m.body.z, {volume}); // the blow lands: its sound, on this frame
  }

  /**
   * Query. Where a crew member goes when the work is done: where the town's own avatar of them stands now, or (they are indoors by the day) the door of their house.
   * @param {object} e - the Avatars entry @param {number} tod @returns {{x: number, z: number}}
   */
  restOf(e, tod) {
    const av = this.rt.avatars, w = av.placeAt(e, tod);
    if (!w.hidden) return {x: w.x, z: w.z};
    const door = av.canEnter(e, w) ? av.indoorCell(e) : null; // the cell just inside the front door: the avatar walks in from there
    return door ? {x: door[0], z: door[1]} : {x: w.x, z: w.z};
  }

  /** Query. What a crew is doing, in words (the click card and the creature's "doing"). */
  doingOf(x) {
    const hole = this.rt.live.holes.get(x.key);
    return hole?.reset ? `is repairing the road to ${x.toName}: ${hole.cells.size} dug-up blocks to lay again` : `is laying the road to ${x.toName}`;
  }

  /**
   * Query. The click card of a crew member: who, where, what stretch, how far along; null when the creature is not a road crew.
   * @param {object} mob @returns {{title: string, lines: string[]}|null}
   */
  cardOf(mob) {
    const x = mob.frontierCrew && this.works.find(w => w.key === mob.frontierCrew.key);
    if (!x) return null;
    const f = this.fractions().get(x.key).f, stretches = x.edge.segments.length;
    return {title: mob.gnomeName, lines: [`${mob.gnomeName}, builder of ${x.townName}: ${this.doingOf(x)}.`, `Stretch ${x.si + 1} of ${stretches}: ${Math.round(f * 100)} percent laid, ${x.w.done} of ${x.w.labor} labor days done by the sim.`,
      `Crew: ${x.people.map(p => p.name).join(", ")}.`]};
  }
}
