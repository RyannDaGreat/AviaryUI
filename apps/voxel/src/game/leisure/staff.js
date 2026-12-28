/**
 * The people of the Rec Hall at work (owner msg 375, R121: "the gnome people stand around rather than doing visible jobs"). The shoe clerk takes a pair of shoes down from the shelf and
 * hands them over the counter; the bartender polishes a glass, draws a drink and serves it; the cook works the stove and puts a tray on the pass; the mechanic mends a pinsetter that
 * jams; the cleaner mops the floors; the manager does the books; patrons watch the lanes, eat, play. A person is a gnome mob with a `staff` record {hall, id}; this is the step machine
 * that walks them through their rounds (hallstaff.js), built like the Mine Shaft Colony's (mineshaft/colony.js) and using the same village poses, tools, goods and sounds
 * (occupations/poses.js, gear.js), so the people look and sound like the other gnomes. Held by `Jobs` (occupations/runtime.js) as `jobs.staff`.
 *
 * The record of a person's work is the `job` the village code reads: {staff: true, occ: role, title, tag, step, queue, t0, act, carry, gear, ...}.
 */
import {ensureGear} from "../occupations/gear.js";
import {tagOf} from "../occupations/table.js";
import {gnomeName} from "../alive/villages.js";
import {staffById, faceYaw} from "./hallstaff.js";

/** A walking person has arrived this close (blocks) to the middle of its cell; it walks at this share of a gnome's speed; a walk is given twice its time plus this many seconds before it is called stuck. */
const ARRIVE = 0.4, PACE = 0.85, STUCK_FACTOR = 2, STUCK_SLACK = 8;
/** Seconds of the repair of a jammed pinsetter. */
const REPAIR_SECONDS = 16;
/** The cell of the service corridor a mechanic stands in to reach a pit (the row beside the pit's wall), and the corridor's walkway row he walks along. */
const PIT_DOOR_Z = 21, WALKWAY_Z = 22;

/**
 * The roles: what the title says, the clothes, the tool in hand (occupations/gear.js TOOLS key or null), the goods they may carry (GOODS keys), and what they say when talked to (read in turn).
 * A person not in a hurry says things a real one would.
 */
export const ROLES = {
  clerk: {title: "shoe clerk", tunic: "#c0392b", hat: "#f2f2ea", tool: null, goods: ["shoes"],
    lines: ["Size? Everybody says medium. Nobody is medium.", "Shoes go back on the shelf when you are done.", "Red and white, the same as in 1974. We just spray them.", "Lane one is for the league. Take lane three, it is quiet."]},
  bartender: {title: "bartender", tunic: "#222a3a", hat: "#d8d8d8", tool: "rag", goods: ["drink"],
    lines: ["A clean glass is half the job.", "Coffee is hot. Soda is cold. That is the menu, mostly.", "Friday is cosmic night. Bring sunglasses, even though it is dark.", "Sit down. Nobody ever bowled better standing at a bar."]},
  cook: {title: "cook", tunic: "#f4f4f0", hat: "#ffffff", tool: "peel", goods: ["snack"],
    lines: ["Burger and fries. Fries and burger. Sometimes both.", "The grill is hotter than it looks. Everything here is.", "Order up! Somebody always yells it. Today it is me.", "Nothing in this kitchen is fancy. All of it is good."]},
  manager: {title: "manager", tunic: "#2f3f5c", hat: "#1a2438", tool: "pen", goods: ["book"],
    lines: ["The league books have not added up since March.", "The wall for perfect games has been empty a while.", "Lane two needs oil. Lane two always needs oil.", "Jams go to the mechanic in the back. Do not follow."]},
  mechanic: {title: "pinsetter mechanic", tunic: "#2f5f9a", hat: "#f2c230", tool: "wrench", goods: [],
    lines: ["The pinsetter is two hundred moving parts and one bad day.", "A pin on its side in the wrong place. Every single time.", "Pass me the big wrench. No, the other big wrench.", "When the screen says out of order, I am already walking."]},
  cleaner: {title: "cleaner", tunic: "#3a8a6a", hat: "#2a5a4a", tool: "mop", goods: [],
    lines: ["Wet floor. It says so on the sign, and also on me.", "Shoes with the wrong soles ruin a lane. Mind the line.", "Carpet is forever. Soda is also forever.", "I mop the same floor twice a day. Different every time."]},
  host: {title: "VIP host", tunic: "#161616", hat: "#161616", tool: "rag", goods: ["drink"],
    lines: ["Welcome to the private lane. Every ball here is a good one.", "Sparkling or flat? Nobody says still.", "The lane is yours all day. The pins are not.", "A perfect game opens a door in the lobby. Only rumour."]},
  bowler: {title: "bowler", tunic: null, hat: null, tool: null, goods: ["snack"],
    lines: ["It was the lane, not me.", "Ten pins. One ball. Why is it so hard?", "Strikes are luck. Spares are character.", "I come on cosmic night. The glow makes my score look better."]},
  gamer: {title: "gamer", tunic: null, hat: null, tool: null, goods: [],
    lines: ["One more game. Famous last words.", "Beat my high score and I will buy you a pretzel.", "The pool table pulls to the left. Everybody knows that.", "That cabinet eats tokens and gives back joy."]},
  diner: {title: "diner", tunic: null, hat: null, tool: null, goods: ["snack"],
    lines: ["I came for the bowling. I stayed for the fries.", "Best burger within three lanes.", "Ketchup first. Then the fries. Then a nap.", "Save me a seat at the end of the counter."]},
  vip_guest: {title: "VIP guest", tunic: "#6a2a6a", hat: "#e0b85a", tool: null, goods: ["drink"],
    lines: ["The private lane has the best ball return in the building.", "I have a membership card. It is the size of the lane.", "Bumpers are for children. I bowl without them. Mostly in the gutter.", "Gold is the colour of winners."]},
};

/** The card's words for what a person is doing (the village words in occupations/runtime.js, with the hall's own). */
const ACT_WORDS = {
  write: "doing the books", pick: "taking shoes or a glass down", hand: "handing it over the counter", tidy: "wiping the counter", polish: "polishing a glass", bake: "cooking at the stove",
  put: "putting a tray on the pass", repair: "mending a pinsetter", mop: "mopping the floor", eat: "having a bite", idle: "watching the lanes",
};

/** Pure function. A walk step to the middle of a cell [x, z] (world), then facing `face` (a yaw or undefined). */
const go = (to, face) => ({go: [to[0], to[1]], face});
/** Pure function. An act step of `dur` seconds, with a `begin` and a `done` to run. */
const act = (name, dur, face, begin, done) => ({act: name, dur, face, begin, done});

/**
 * Pure function. The steps of one round of a person (hallstaff.js): walk to the cell, then the act, with the good the round carries.
 *
 * @param {{at: number[], face: string, act: string, dur: number, take?: string, drop?: boolean, with?: string}} r - a round
 * @param {{x: number, z: number}} o - the hall's origin
 * @param {{carry: string|null}} job - the job record, whose `carry` the steps change
 * @returns {object[]}
 *
 * @example roundSteps({at: [14, -20], face: "S", act: "tidy", dur: 7}, {x: 100, z: 50}, {carry: null}).map(s => s.go ?? s.act) // [[114.5, 30.5], "tidy"]
 */
export function roundSteps(r, o, job) {
  const yaw = faceYaw(r.face);
  return [go([o.x + r.at[0] + 0.5, o.z + r.at[1] + 0.5], yaw), act(r.act, r.dur, yaw, () => { if (r.with) job.carry = r.with; }, () => {
    if (r.with || r.drop) job.carry = null;
    if (r.take) job.carry = r.take;
  })];
}

/**
 * Pure function. The steps of a cleaner's walk: out along the waypoints (an act where one is named) and home again by the same legs.
 *
 * @param {Array<[number, number, string|null, number]>} route - hallstaff.js waypoints [x, z, act, seconds] @param {{x: number, z: number}} o
 * @returns {object[]}
 *
 * @example cleanSteps([[1, 1, null, 0], [5, 1, "mop", 8]], {x: 0, z: 0}).map(s => s.go ? "go" : s.act).join() // "go,go,mop,go"
 */
export function cleanSteps(route, o) {
  const spot = ([x, z]) => [o.x + x + 0.5, o.z + z + 0.5];
  const out = route.flatMap(([x, z, what, secs]) => [go(spot([x, z])), ...(what ? [act(what, secs)] : [])]);
  const back = route.slice(0, -1).reverse().map(([x, z]) => go(spot([x, z])));
  return [...out, ...back];
}

export class Staff {
  /** @param {object} jobs - the Jobs that owns this (occupations/runtime.js) */
  constructor(jobs) { this.jobs = jobs; this.g = jobs.g; }

  /** Command. Gives every person of a hall that has no job yet its job record, clothes, gear and name. Called by Jobs.tick once a second. */
  tick() {
    for (const m of this.g.mobs.list) if (m.staff && !m.removed && m.job === undefined) this.startJob(m);
  }

  /** Query. The hall record (halls.js) a person belongs to. Throws when there is none: a person of a hall that was never built is a bug. */
  hallOf(m) {
    const hall = this.g.leisure.halls.byKey(m.staff.hall);
    if (!hall) throw new Error(`rec hall: no hall "${m.staff.hall}" for ${m.staff.id}`);
    return hall;
  }

  /** Command. A person's job record (the shape the village jobs use, so Jobs.pose and Jobs.contactFx work on it) with its round not begun. */
  startJob(m) {
    const person = staffById(m.staff.id), row = ROLES[person.role];
    if (!row) throw new Error(`rec hall: no role "${person.role}"`);
    m.gnomeName ??= gnomeName(`${m.staff.hall}:${m.staff.id}`, 0);
    if (row.tunic) this.g.mobs.restyle(m, {tunic: row.tunic, hat: row.hat});
    const gear = ensureGear(m.model, row.tool ? [row.tool] : [], row.goods);
    m.job = {staff: true, occ: person.role, role: person.role, title: row.title, tag: tagOf(m.gnomeName, row.title), person, step: null, queue: [], t0: 0, carry: null, n: 0, act: null, made: 0, stuck: 0, i: 0, gear, talks: 0, shown: undefined, lightAt: 0, fxT: undefined, pourT: 0, fixing: null};
  }

  /**
   * Command. One step of a person's job (called through Jobs.step): returns {yaw, speed} to walk, {face} to stand and face, or null.
   * @param {object} m @param {number} dt
   */
  step(m, dt) {
    const job = m.job, b = m.body, now = this.jobs.env.now;
    if (!job.step) { if (!job.queue.length) job.queue.push(...this.nextSteps(m, job)); this.begin(m, job, job.queue.shift(), now); }
    const s = job.step;
    if (s.go) {
      const dx = s.go[0] - b.x, dz = s.go[1] - b.z, dist = Math.hypot(dx, dz);
      if (dist < ARRIVE) { this.finish(m, job, s); return {face: s.face ?? m.yaw}; }
      if (now - job.t0 > s.maxT) { this.unstick(m, job, s); return null; }
      return {yaw: Math.atan2(-dx, -dz), speed: Math.min(m.def.speed * PACE, dist * 3 + 0.2)};
    }
    if (job.act) this.jobs.contactFx(m, job, dt);
    if (now - job.t0 >= s.dur) this.finish(m, job, s);
    return {face: s.face ?? m.yaw};
  }

  /** Command. Starts a step: a walk gets its time limit, an act its name and start (the village pose code reads `job.act`, `job.t0`, `job.step.dur`). */
  begin(m, job, s, now) {
    job.step = s; job.t0 = now; job.fxT = undefined; job.pourT = 0;
    if (s.go) { job.act = null; s.maxT = Math.hypot(s.go[0] - m.body.x, s.go[1] - m.body.z) / (m.def.speed * PACE) * STUCK_FACTOR + STUCK_SLACK; }
    else { job.act = s.act === "idle" ? null : s.act; s.begin?.(); }
  }

  /** Command. Ends a step: runs what the act did, clears it. */
  finish(m, job, s) { s.done?.(); job.step = null; job.act = null; job.stuck = 0; }

  /** Command. A walk that took too long: put on its spot when nobody is near, else tried once more. */
  unstick(m, job, s) {
    const p = this.g.player.body;
    if (job.stuck++ === 0 && Math.hypot(m.body.x - p.x, m.body.z - p.z) < 12) { job.t0 = this.jobs.env.now; s.maxT = STUCK_SLACK; return; }
    Object.assign(m.body, {x: s.go[0], z: s.go[1], vx: 0, vz: 0});
  }

  /** Query. The steps of a person's next round: a repair when a lane of the hall is jammed and he is its mechanic, else the next of the round list (or the cleaner's whole walk). */
  nextSteps(m, job) {
    const hall = this.hallOf(m), person = job.person, o = hall.o;
    if (job.role === "mechanic") { const lane = this.g.leisure.halls.jamToFix(hall, m); if (lane >= 0) return this.repairSteps(m, job, hall, lane); }
    if (person.route) return cleanSteps(person.route, o);
    const r = person.rounds[job.i++ % person.rounds.length];
    return roundSteps(r, o, job);
  }

  /** Query. The mechanic's way to a jammed pinsetter: along the corridor to the cell by the pit door of the lane, a repair there, then the lane is working again. */
  repairSteps(m, job, hall, lane) {
    const o = hall.o, x = o.x + this.g.leisure.halls.laneX(lane) + 0.5, yaw = faceYaw("N");
    return [go([x, o.z + WALKWAY_Z + 0.5]), go([x, o.z + PIT_DOOR_Z + 0.5], yaw), act("repair", REPAIR_SECONDS, yaw, () => { job.fixing = lane; }, () => { job.fixing = null; job.made++; this.g.leisure.halls.mended(hall, lane); })];
  }

  /** Query. The inspect card of a person: who, what they do now, and what they say. @returns {{title: string, lines: string[]}} */
  cardFor(m) {
    const job = m.job, lines = [`${m.gnomeName}, ${job.title}`, `Now: ${job.step?.go ? "walking" : (ACT_WORDS[job.act] ?? "standing about")}.`];
    if (job.role === "mechanic") lines.push(job.fixing === null ? `Pinsetters mended today: ${job.made}.` : `Lane ${job.fixing + 1} is out of order.`);
    lines.push(`"${ROLES[job.role].lines[job.talks++ % ROLES[job.role].lines.length]}"`);
    return {title: job.tag, lines};
  }
}
