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
import {GROUND_Y} from "./paint.js";
import {workerAppearance} from "./life.js";
import {classOf} from "./ages.js";
import {atWork, laidFraction} from "./roadwork.js";
import {CYCLE, soundsBetween} from "./activities.js";

/** Blocks the crew stands to the side of the road's middle line (the pounding hammer head lands POUND_REACH in front of the feet: on the outer lane of the three-cell road, 1 from the middle line), and between neighbours along it. */
const POUND_REACH = 0.9, STAND_OFF = 1.0 + POUND_REACH, STAND_GAP = 1.2;
/** Steps the laid share is counted in when deciding to repaint (a stretch has about thirty cells: finer than a cell). */
const LAID_STEPS = 60;
/** Draw distance of a crew: the game's view distance in columns times a column's width; hidden a tenth further out. */
const COLUMN = 16, HIDE_FACTOR = 1.1;
/** Seconds into a hammer stroke cycle the crew members are offset from one another (so they do not strike together). */
const STROKE_OFFSET = 0.37;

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
      const town = snap.towns[x.w.town], mine = per.get(x.w.town), others = town.buildings.underway.length; // buildings under way: they take builders too
      x.crew = crewOf(x.w, s.people[x.w.town] ?? [], others, mine.indexOf(x.w), mine.length);
      x.people = (s.people[x.w.town] ?? []).filter(p => x.crew.includes(p.id));
      x.townName = town.name; x.toName = snap.towns[x.edge.a === x.w.town ? x.edge.b : x.edge.a].name;
    }
  }

  /** Query. The laid shares of the stretches under way at the clock, as live.js wants them. @returns {Map<string, {f: number, from: "a"|"b"}>} */
  fractions() {
    const dayFrac = this.rt.clock - Math.floor(this.rt.clock);
    return new Map(this.works.map(x => [x.key, {f: laidFraction(x.w, x.crew.length, dayFrac), from: x.from}]));
  }

  /** Query. Whether a resident is shown at the road by a crew now (the town's own avatars must not draw them too). @param {number} id */
  hides(id) { for (const m of this.shown.values()) if (m.some(mob => mob.frontierCrew.id === id)) return true; return false; }

  /** Command. Gives the crew of a stretch its creatures at the front. */
  show(x) {
    const mobs = this.g.mobs, list = [];
    x.people.forEach((p, i) => {
      const m = mobs.spawn("gnome", this.rt.base.roads[x.ri].segs[x.si].x0, GROUND_Y + 1, this.rt.base.roads[x.ri].segs[x.si].z0, {home: [0, 0], spawnKey: `frontier:crew:${x.key}:${p.id}`, ages: ["adult"], appearance: workerAppearance("builder", String(p.id), ["adult"])});
      m.puppet = true; m.job = null; m.health = 1e9; m.gnomeName = p.name; m.frontierCrew = {id: p.id, key: x.key, town: x.w.town};
      list.push(m);
    });
    this.shown.set(x.key, list);
  }

  /** Command. Takes a crew's creatures out of the world. */
  drop(key) { for (const m of this.shown.get(key) ?? []) this.g.mobs.remove(m); this.shown.delete(key); }

  /** Command. Removes every creature (leaving the world). */
  clear() { for (const key of [...this.shown.keys()]) this.drop(key); }

  /** Command. One game step: tells the world how much of each stretch is laid, and shows and poses the crews near the player while they are at work. @param {number} dt real seconds */
  update(dt) {
    const rt = this.rt, fr = this.fractions(), sig = [...fr].map(([k, v]) => `${k}:${Math.round(v.f * LAID_STEPS)}:${v.from}`).sort().join();
    if (sig !== this.sig) { this.sig = sig; rt.live.setRoadWork(fr); }
    const p = this.g.player.body, tod = rt.timeOfDay(), show = this.g.world.viewDistance * COLUMN, step = rt.animStep(dt), live = new Set();
    for (const x of this.works) {
      const seg = rt.base.roads[x.ri].segs[x.si], f = fr.get(x.key).f, [sx, sz, ex, ez] = x.from === "a" ? [seg.x0, seg.z0, seg.x1, seg.z1] : [seg.x1, seg.z1, seg.x0, seg.z0];
      const fx = sx + (ex - sx) * f, fz = sz + (ez - sz) * f, d = Math.hypot(p.x - fx, p.z - fz);
      const here = this.shown.has(x.key);
      if (here && (!atWork(tod) || d > show * HIDE_FACTOR)) { this.drop(x.key); continue; }
      if (!here && atWork(tod) && d < show && x.people.length && x.w.ready) this.show(x);
      if (!this.shown.has(x.key)) continue;
      live.add(x.key);
      const len = Math.hypot(ex - sx, ez - sz) || 1, ux = (ex - sx) / len, uz = (ez - sz) / len;
      this.shown.get(x.key).forEach((m, i) => this.place(m, x, i, fx, fz, ux, uz, step));
    }
    for (const key of [...this.shown.keys()]) if (!live.has(key)) this.drop(key);
  }

  /** Command. Puts one crew member beside the front (alternating sides, facing the road) and has them hammer. */
  place(m, x, i, fx, fz, ux, uz, step) {
    const rt = this.rt, side = i % 2 ? 1 : -1, along = (Math.floor(i / 2) - 0.5) * STAND_GAP, px = fx + ux * along - uz * side * STAND_OFF, pz = fz + uz * along + ux * side * STAND_OFF;
    const cx = Math.floor(px), cz = Math.floor(pz);
    m.body.x = px; m.body.z = pz; m.body.y = rt.ground.heightAt(cx, cz) + 1;
    m.yaw = Math.atan2(px - fx, pz - fz); // faces the front of the work (the direction from the front out to the member, as the walkers' yaw convention is atan2(-dx, -dz))
    m.state = "idle"; m.doing = this.doingOf(x);
    m.body.vx = m.body.vy = m.body.vz = 0;
    this.g.mobs.animate(m, step);
    const t = (rt.avatars.acts.now + i * STROKE_OFFSET) % CYCLE.pound, prev = m.poundT ?? t;
    m.poundT = t; rt.avatars.acts.pose(m, "pound", t);
    for (const [name, volume] of soundsBetween("pound", prev, t < prev ? t + CYCLE.pound : t)) this.g.sound(name, m.body.x, m.body.y + 1, m.body.z, {volume}); // the blow lands: its sound, on this frame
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
