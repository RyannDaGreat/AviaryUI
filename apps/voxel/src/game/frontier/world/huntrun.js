/**
 * The hunter, the fletcher, the bowyer and the gatherer of a Frontier town as ERRANDS of the player's verbs, run beside the woodcutter's (tradeerrands.js): during a working stretch of the day a villager of one of these jobs
 * (when the job is switched on: actorwork.js `enable(true, [...])`) is given the next errand of their trade, made of actor/hunt.js (huntSteps), actor/making.js (makeSteps) and actor/gather.js (forageSteps).
 * Nobody here is given anything for free: the fletcher's arrows and the bowyer's bows are crafted by the game's recipes from what a crate holds, the hunter takes arrows out of a fletcher's crate, the gatherer's fiber is cut from real plants.
 * When an input has no source in the town, the errand stops IN WORDS and the record says which. A refusal is not tried again until the next day.
 * Where a villager's crate and bench stand is `posts` (person id -> {crate, bench}); the town's builders do not set a workshop for these trades yet, so who has a post is the caller's to say. Every figure here is invented and not approved by owner.
 *
 * Glossary: post = the cells of a villager's crate (where the goods go and the inputs are) and bench (a crafting station); trip = one gatherer's errand; session = one maker's errand (all the batches the crate can pay for).
 */
import {ofWorkingAge, workingNow} from "./tradeerrands.js";
import {START_TIME} from "./calendar.js";
import {huntSteps, searchHeading} from "../../actor/hunt.js";
import {makeSteps, planFetch} from "../../actor/making.js";
import {forageSteps} from "../../actor/gather.js";
import {ActorRefusal} from "../../actor/actor.js";
import {forageIds, findForage} from "./forage.js";
import {huntTools, lightOf, searchSpotOf, GAME_KINDS} from "./huntwork.js";
import {recipes, ITEM} from "../../items.js";
import {inventoryOver, maxStack} from "../../inventory.js";
import {PlaceBook, GLANCE_SECONDS, saying} from "./knownplaces.js";
import {HuntSearch} from "./huntsearch.js";
import {postOfLot} from "./stores.js";
import {crateGuard, stockAt, GROUND_WAIT, GROUND_DOING} from "./crateladder.js";
import {creepOf} from "./huntrange.js";
import {distance, eyeOf, aimPointOf} from "../../actor/reach.js";
import {WALK_SPEED} from "./walkspeed.js";
import {classOf} from "./ages.js";
import {findRoute} from "./walk.js";
import {routeSeconds} from "./day/walktime.js";
import {DAY_SECONDS} from "../../weather/model.js";

/** The jobs this file runs. */
export const HUNT_JOBS = ["hunter", "fletcher", "bowyer", "gatherer"];
/** What the hunter holds in the hand while an errand walks them: the bow (activities.js PROPS). */
const HUNTER_CARRY = {prop: "bow"};
/** Seconds before a villager whose errand for his crate failed (a log not to be had yet, the ground not loaded) tries again: the woodcutter's AXE_RETRY_SECONDS (tradeerrands.js), a STAND-IN not approved by the owner. */
const CRATE_RETRY_SECONDS = 60;
/** The arrows a hunter wants in the pack when it sets out (the fletcher's crate gives what it has up to this). Not approved by owner. */
export const ARROWS_WANTED = 12;
/** The jobs whose crates hold what they make FOR others, so a maker may fetch from them (a maker's crate holds its own inputs: nobody else takes from it). */
export const DEPOT_JOBS = ["gatherer"];
/** The block keys the gatherer cuts for fiber (blockwork.js: tall grass gives it 35 times in 100, a reed always). */
export const FIBER_PLANTS = ["tallgrass", "reed"];
/** Blocks sideways round the gatherer's feet that a plant is looked for. A hard reason: the search reads every column of a square, so its cost grows with the square of this. Not approved by owner: 16. */
const PLANT_SEARCH_RADIUS = 16;
/** The goods of each job that go to its crate (what the errand makes or brings); the pack's other items are tools. */
const GOODS = {hunter: ["chop", "hide"], fletcher: ["rnd_arrow"], bowyer: ["hunting_bow"], gatherer: ["fiber"]};
/** What the card says, by job and then by the verb under way ("walk" for any other step). A text starting with "works" gets the trade's work animation (activities.js actOf). */
const DOING = {
  hunter: {shoot: "is shooting a deer with a bow", walk: "is hunting deer in the woods", wait: "is watching the arrow", butcher: "is butchering a deer", pickUp: "is gathering the catch"},
  fletcher: {craft: "works at making arrows", walk: "is going to the workbench"},
  bowyer: {craft: "works at making a bow", walk: "is going to the workbench"},
  gatherer: {break: "works at cutting plants for fiber", walk: "is going for fiber"},
};
/** Where an input of the makers could come from, said when a crate lacks it. */
const SOURCES = {stick: "from planks, which come from logs: the woodcutter", iron_ingot: "from iron ore, smelted", fiber: "tall grass and reeds: the gatherer", "#plank": "from logs: the woodcutter"};

/**
 * Pure function. How many batches of a recipe a crate's stock can pay for (what a hand recipe can make on the way counts: making.js planFetch), at least 1 so that a crate that cannot pay for even one says what it lacks.
 *
 * @param {{out: string, in: Array<[string, number]>}} recipe @param {(spec: string) => number} stock - what the crate holds @param {Array} hands - the hand recipes
 * @returns {number}
 *
 * @example affordable({out: "rnd_arrow", in: [["iron_ingot", 1]]}, () => 3, []) // 3
 * @example affordable({out: "rnd_arrow", in: [["iron_ingot", 1]]}, () => 0, []) // 1 (it will say the crate lacks an iron_ingot)
 */
export function affordable(recipe, stock, hands) {
  let n = 0;
  while (!planFetch(recipe, n + 1, () => 0, stock, hands).short.length) n++;
  return Math.max(n, 1);
}

/**
 * Query. The steps that carry what a recipe's crate lacks from the town's other crates to it: for each input the own crate cannot pay for, the first other crate that holds some is walked to, emptied of what is needed
 * (the player's take) and what was taken is walked to the own crate and put in (the player's put). Nothing is made up: what no crate holds stays short, and the maker's own steps say it.
 *
 * @param {object} a - the actor @param {{x: number, y: number, z: number}} own @param {Array} depots - other crates @param {object} recipe @param {number} batches @param {Array} hands - hand recipes @param {(cell) => Array} near
 * @returns {Array} steps
 */
function bringSteps(a, own, depots, recipe, batches, hands, near) {
  const {short} = planFetch(recipe, batches, s => a.count(s), s => stockAt(a, own, s), hands), steps = [], left = new Map();
  for (const [spec, need] of short) {
    let want = need;
    for (const depot of depots) {
      const key = `${depot.x},${depot.y},${depot.z}|${spec}`, has = left.get(key) ?? stockAt(a, depot, spec), n = Math.min(want, has);
      if (n <= 0) continue;
      left.set(key, has - n); want -= n;
      steps.push(...near(depot), {label: `take ${n} ${spec} from the crate at ${depot.x},${depot.y},${depot.z}`, job: b => b.takeJob(depot, spec, n)}, ...near(own), {label: `put ${n} ${spec} in the crate`, job: b => b.putJob(own, spec, n)});
      if (want <= 0) break;
    }
  }
  return steps;
}

/** Time of day of sunset (calendar.js: 0 sunrise, 0.25 noon, 0.5 sunset): when a hunter with a clock-driven day gives up the search. */
const SUNSET_TOD = 0.5;
/** Times the straight-line walking time that a spiral leg's route may take (huntsearch.js): a leg is a sweep of the ground round a place, and a point behind water or a cliff is a long walk round, not a sweep. Not approved by owner: 2. */
const LEG_DETOUR_MAX = 2;
/** What a person's memory calls each fiber plant (places.js kinds are the block keys) and says of it. */
const PLANT_WORDS = {tallgrass: "tall grass", reed: "reeds"};
/**
 * Query. Whether a hunter's day is over. Under an emergent day (day/emergent.js) the body's own day says: the work task has ended (it ends in time to walk home before sunset); else the clock: sunset has come.
 * The clock's WORK legs are not the hunter's day: a hunter walks to the woods and may be out through the noon break.
 * @param {object} e - villager entry (life.js) @param {{timeOfDay: Function, avatars: {emergent: object}}} rt @returns {boolean}
 */
const isDusk = (e, rt) => (rt.avatars.emergent?.covers(e) && e.day ? !workingNow(e, rt.timeOfDay(), rt.avatars.emergent) : rt.timeOfDay() >= SUNSET_TOD);

/** The verbs of an errand's log that are work done (not walking or looking). */
const WORK_VERBS = new Set(["break", "craft", "shoot", "put", "take"]);

/**
 * Pure function. Whether an errand's log shows work done.
 * @param {Array<{verb: string}>} log @returns {boolean}
 * @example madeProgress([{verb: "walk"}, {verb: "break"}]) // true
 * @example madeProgress([{verb: "walk"}]) // false
 */
export const madeProgress = log => log.some(l => WORK_VERBS.has(l.verb));

/**
 * Pure function. The errand's refusal as a single step that says it in words when its turn comes (an errand is built when it is given; the world is read when it runs).
 * @param {string} label @param {string} words @returns {Array} steps @example refuseStep("check the post", "has no bench")[0].label // "check the post"
 */
export const refuseStep = (label, words) => [{label, steps: () => { throw new ActorRefusal(words); }}];

/**
 * Pure function. The text of the card for a job and the verb under way.
 * @param {string} job @param {string|undefined} verb @returns {string}
 * @example doingOf("hunter", "shoot") // "is shooting a deer with a bow"
 * @example doingOf("gatherer", undefined) // "is going for fiber"
 */
export const doingOf = (job, verb) => DOING[job][verb] ?? DOING[job].walk;

/** Blocks round a town's wall (or reach, with no wall) where no wild deer is put: the deer's own scare radius (animals.js herd scare 14) rounded up, so a herd grazing at the edge is not a herd that stands in the market (invented, not approved by owner). */
export const DEER_TOWN_MARGIN = 16;

/**
 * Pure function. Whether a point lies in a town's box grown by a margin: the wall square (cx +- wall), or cx +- reach for a town without a wall (wall 0), or the town's graveyard rectangle [x0, z0, x1, z1] when it has one.
 *
 * @param {Array<{cx: number, cz: number, wall?: number, reach: number, grave?: number[]}>} towns
 * @param {number} margin - blocks
 * @param {number} x @param {number} z
 * @returns {boolean}
 * @example inTown([{cx: 100, cz: 100, wall: 30, reach: 50}], 16, 140, 100) // true (30 + 16 = 46 from the centre)
 * @example inTown([{cx: 100, cz: 100, wall: 0, reach: 50}], 16, 170, 100) // false (reach 50 + 16 = 66 < 70)
 */
export function inTown(towns, margin, x, z) {
  return towns.some(t => {
    const half = (t.wall > 0 ? t.wall : t.reach) + margin;
    if (Math.abs(x - t.cx) <= half && Math.abs(z - t.cz) <= half) return true;
    const [x0, z0, x1, z1] = t.grave ?? [Infinity, Infinity, -Infinity, -Infinity];
    return x >= x0 - margin && x <= x1 + margin && z >= z0 - margin && z <= z1 + margin;
  });
}

export class HuntErrands {
  /** @param {import("./actorwork.js").ActorWork} work */
  constructor(work) {
    this.work = work;
    /** @type {Map<number, {errand: object|null, blockedDay: number}>} person id -> what they are doing; blockedDay: the day a refusal was said (no new errand that day) */
    this.states = new Map();
    /** @type {Map<number, {crate: object, bench?: object}>} person id -> their crate and bench cells. Set by whoever gives the town these workshops. */
    this.posts = new Map();
    /** What each job's pack starts with: nothing (nobody is given a bow or arrows: the hunter takes them from the bowyer's and the fletcher's crates). A test may name a kit by job. */
    this.kits = {};
    /** What happened, for tests and reports: [{person, job, what: "done"|"failed"|"cut short", why?, log}]. */
    this.record = [];
    /** The search of each hunter's latest errand (huntsearch.js), by person id: what leads it followed, for tests and reports. */
    this.searches = new Map();
    /** Each hunter's record of shots {dist, hit} by person id (huntrange.js): it lives as long as the hunter, across errands and days; his shooting range is read from it. */
    this.records = new Map();
    /** The stalk of each hunter under way, by person id: (actor) => {dist, range} to the nearest game he sees, or null. */
    this.stalks = new Map();
    this.fiberIds = forageIds(FIBER_PLANTS);
    /** Fiber a gatherer's trip is for: null = a stack of it (the pack's own rule), a test may name a smaller trip. */
    this.tripFiber = null;
    const rt = work.rt;
    /** What the people of the hunt jobs remember of where things are (places.js). Other trades may `watch` their own kinds and ask `book.of(personId)`. */
    this.book = new PlaceBook({
      world: {getBlock: (x, y, z) => rt.g.world.getBlock(x, y, z)}, surfaceAt: (x, z) => rt.ground.heightAt(x, z), lightAt: (x, y, z) => lightOf(rt.g)(x, y, z),
      now: () => this.dayNow() + rt.timeOfDay(), say: (text, a) => rt.events.push({kind: "told", day: rt.state?.snap?.day ?? 0, town: a.town.id, actors: [a.person.id], text, body: true}),
    });
    for (const key of FIBER_PLANTS) this.book.watch({kind: key, what: PLANT_WORDS[key], blocks: [key]});
    this.book.watch({kind: "deer", what: "deer", creatures: () => this.work.realm.mobs.list.filter(m => GAME_KINDS.includes(m.kind) && !m.removed && m.health > 0).map(m => ({x: m.body.x, y: m.body.y + m.body.h / 2, z: m.body.z}))});
    /** Game seconds (of rt.clock) at the last look round of the bodies, and the people whose starting knowledge is in. */
    this.lastGlance = -Infinity; this.founded = new Set();
  }

  /**
   * Query. Where a person stands when the world begins for them: at the door of their house and at their work site, the two places the household knows by sight (nothing else is known without having been seen or told).
   * @param {object} e - villager entry (life.js) @returns {Array<{x: number, y: number, z: number}>} feet
   */
  foundingSpots(e) {
    const rt = this.work.rt, out = rt.avatars.homeFacts(e).site?.out, lot = e.places.workLot, spots = [];
    if (out) spots.push({x: out[0], z: out[1]});
    if (lot) spots.push({x: (lot.x0 + lot.x1) / 2, z: (lot.z0 + lot.z1) / 2});
    return spots.map(s => ({...s, y: rt.ground.heightAt(Math.floor(s.x), Math.floor(s.z)) + 1}));
  }

  /**
   * Command. The looking and telling of the hunt jobs' people: every GLANCE_SECONDS each body out of doors looks round (its starting knowledge is put in first) and bodies near each other tell what the other lacks.
   * @param {object[]} people - entries of everyone shown (they may hear and tell; the hunt jobs also look)
   */
  mindTick(people) {
    const rt = this.work.rt, t = rt.clock * (rt.g.ages?.daySeconds ?? DAY_SECONDS);
    if (t >= this.lastGlance && t - this.lastGlance < GLANCE_SECONDS) return;
    this.lastGlance = t;
    const tod = rt.timeOfDay(), awake = e => { if (e.goTo) return true; const at = rt.avatars.placeAt(e, tod); return !at.hidden && at.doing !== "is asleep"; }; // an errand is out of doors; else the day says where they are
    const out = people.filter(e => e.mob && !e.indoors && awake(e)), eyes = out.filter(e => HUNT_JOBS.includes(e.person.job));
    for (const e of eyes) {
      if (!this.founded.has(e.person.id)) { this.founded.add(e.person.id); for (const spot of this.foundingSpots(e)) this.book.glance(e.person.id, spot); }
      this.book.glance(e.person.id, e.mob.body);
    }
    this.book.meet(out, t); // everyone with a body out of doors may hear and tell; only the hunt jobs look for these kinds of things
  }

  /**
   * Command. Once, when a hunt job is on: wild deer are no longer put down in or beside a town (inTown, DEER_TOWN_MARGIN); they graze in the open country and the groves, where the hunters go. Wraps mobs.hooks.allowAnimals (any hook already there still has its say). Mutates the hooks of the game's mobs.
   */
  keepDeerOutOfTowns() {
    if (this.deerKept) return;
    this.deerKept = true;
    const hooks = this.work.realm.mobs.hooks, before = hooks.allowAnimals, towns = this.work.rt.plan.towns;
    hooks.allowAnimals = (kind, x, z) => (kind === "deer" && inTown(towns, DEER_TOWN_MARGIN, x, z) ? false : before?.(kind, x, z));
  }

  /** Query. The day number now (the sim day clock plus the founding time of day). */
  dayNow() { return Math.floor(this.work.rt.clock + START_TIME); }

  /** Command. One frame: every shown villager of a switched-on hunt job is followed and, when the work is on, they have none and no refusal stands today, given the next errand. */
  tick() {
    const rt = this.work.rt, tod = rt.timeOfDay(), isMine = e => HUNT_JOBS.includes(e.person.job) && this.work.converted(e.person.job), mine = [...rt.avatars.entries.values()].filter(isMine);
    this.work.releaseFormer(this.states, isMine, (e, s, why, cut) => this.finish(e, s, why, cut));
    if (mine.length) { this.keepDeerOutOfTowns(); this.mindTick([...rt.avatars.entries.values()]); }
    for (const e of mine) {
      const s = this.states.get(e.person.id) ?? {errand: null, blockedDay: -1};
      this.states.set(e.person.id, s);
      if (!this.posts.has(e.person.id)) { const post = postOfLot(e.places?.workLot, e.person.job); if (post) this.posts.set(e.person.id, post); } // the crate and bench the town's builders set at his workplace lot (stores.js), when the plan gives his trade one
      this.work.guard(`hunt ${e.person.job} ${e.person.name} (${e.person.id})`, () => { // a fault stays his: the other villagers go on (actorwork.js guard)
        if (s.errand) this.follow(e, s);
        if (!s.errand && s.groundWait && e.goTo) e.goTo.doing = GROUND_DOING; // the card keeps the words between two tries of the wait
        if (!s.errand && s.blockedDay !== this.dayNow() && !(rt.clock < (s.retryAt ?? 0)) && this.mayBegin(e, tod)) this.begin(e, s);
      }, error => this.work.fault(e, s, error));
    }
  }

  /** Query. Whether a villager may be given an errand now: a creature to walk, a post, at work age, the day has them at work, not talking, not indoors, no alarm. */
  mayBegin(e, tod) {
    const av = this.work.rt.avatars;
    return !!e.mob && this.posts.has(e.person.id) && !e.chat && !e.indoors && ofWorkingAge(e.person) && workingNow(e, tod, av.emergent) && !av.alarmOf(e.town);
  }

  /** Command. An errand under way: the card's text is set; it ends when over (recorded, a refusal said once in the town log) or cut short when the day's work ends or the creature is gone. */
  follow(e, s) {
    const errand = s.errand, av = this.work.rt.avatars;
    if (!e.mob) { this.work.cancel(errand); return this.finish(e, s, "the creature went away (the player left)"); }
    if (errand.over) return this.finish(e, s, errand.failed ? `${errand.failed.label}: ${errand.failed.why}` : null);
    if (av.emergent?.covers(e) && e.day && !workingNow(e, this.work.rt.timeOfDay(), av.emergent)) { this.work.cancel(errand); return this.finish(e, s, null, "the work ended: what is in the pack stays in the pack"); }
    const stalk = this.stalks.get(e.person.id)?.(errand.actor); // the stalk: the nearer the game he sees, the slower he walks (and the game sees him by that: alive/reactions.js)
    e.creep = e.mob.body.creep = stalk ? creepOf(stalk.dist, stalk.range) : 1;
    this.work.hold(e, doingOf(e.person.job, errand.actor.job?.verb)); e.goTo.carry = e.person.job === "hunter" ? HUNTER_CARRY : null; // the hunter walks with the bow in the hand (huntacts.js)
  }

  /** Command. An errand ended: recorded; a refusal is said in the town log and holds the villager's errands until tomorrow. Mutates the state, the record, the town log. */
  finish(e, s, why, cut = null) {
    const rt = this.work.rt, job = e.person.job;
    this.record.push({person: e.person.id, job, what: why ? "failed" : cut ? "cut short" : "done", why, cut, log: s.errand?.log ?? []});
    if (s.crate) { // an errand for his crate (crateladder.js): a refusal means the parts or the ground are not there yet: he tries again soon, the day is not lost; the ground wait is told once at its start and once at its end (tellGround), not at every try
      if (why) s.retryAt = rt.clock + CRATE_RETRY_SECONDS / rt.g.ages.daySeconds;
      if (why && s.errand?.failed?.label !== GROUND_WAIT) rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} (${job}) could not make his crate: ${why}`, body: true});
      this.work.trades.claimed.delete(s.claim); s.claim = null; // the tree of his hand logs (tradeerrands.js handLogs claims it) is given back
      s.errand = null; s.crate = false; e.creep = 1; if (e.mob) e.mob.body.creep = 1;
      return;
    }
    if (why) {
      if (!madeProgress(s.errand?.log ?? [])) s.blockedDay = this.dayNow(); // an errand that did some work before it stopped (cut plants, shot) may be tried again; one that could do none would only say the same thing every frame
      rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} (${job}) stopped: ${why}`, body: true});
    }
    s.errand = null; e.creep = 1; if (e.mob) e.mob.body.creep = 1;
  }

  /** Query. The crate of a villager of the town who works in `job` (the fletcher's crate holds arrows, the bowyer's bows), or null. */
  makerCrate(e, job) {
    for (const other of this.work.rt.avatars.entries.values()) if (other.person.job === job && other.town.id === e.town.id && this.posts.has(other.person.id)) return this.posts.get(other.person.id).crate;
    return null;
  }

  /** Command. Gives a villager their trade's next errand: what the pack holds of the job's goods goes to the crate first; else the trade's work. */
  begin(e, s) {
    const job = e.person.job, post = this.posts.get(e.person.id), actor = this.work.actorOfPerson(e, this.kits[job] ?? []);
    const carried = GOODS[job].filter(g => actor.count(g) > 0), {near} = this.work, rt = this.work.rt;
    const reads = job === "hunter" ? [this.makerCrate(e, "fletcher"), this.makerCrate(e, "bowyer")] : this.depots(e, post); // the other crates his steps read
    const guard = crateGuard({rt, e, s, chest: post.crate, houseCrate: null, near, buyLogs: (a, n) => this.work.trades.axeLogs(e, s, n), also: reads.filter(Boolean)}); // his crate may not stand (made by the ladder: logs bought where somebody sells, else by hand) or a crate's ground not be loaded (a wait in words); never a throw
    if (guard) { s.crate = true; s.errand = this.work.start(actor, guard, e); return; }
    const steps = carried.length ? [...near(post.crate), ...carried.map(g => ({label: `put the ${g} in the crate`, job: a => a.putJob(post.crate, g, a.count(g))}))] : this[job](e, actor, post);
    s.errand = this.work.start(actor, steps, e);
  }

  /** Query. The hunter's steps: take arrows from a fletcher's crate when the pack is short, walk to the woods of the town, hunt (hunt.js), carry the catch to their own crate. */
  hunter(e, actor, post) {
    const rt = this.work.rt, g = rt.g, {near, onto} = this.work, fletcher = this.makerCrate(e, "fletcher"), bowyer = this.makerCrate(e, "bowyer"), arrow = "rnd_arrow", bow = "hunting_bow";
    const record = this.records.get(e.person.id) ?? this.records.set(e.person.id, []).get(e.person.id);
    const tools = huntTools({record, world: g.world, lightAt: lightOf(g), mobs: this.work.realm.mobs, walks: {near, onto}, crate: post.crate, dusk: () => isDusk(e, rt)});
    const mind = this.book.of(e.person.id), given = new Set(); // game places and woods offered once each to this errand
    const grove = rt.ground.groves.find(gr => gr.town === e.town.id), others = rt.ground.groves.filter(gr => gr !== grove);
    const offer = state => a => { const place = mind.nearest(["deer"], a.body, given, state); if (place) given.add(place); return place; };
    const woodsFar = a => { // the nearest other woods the day lets him reach and come home from (a woods that does not fit today is not offered again today)
      for (const w of others.filter(o => !given.has(o)).sort((p, q) => Math.hypot(p.x - a.body.x, p.z - a.body.z) - Math.hypot(q.x - a.body.x, q.z - a.body.z))) {
        given.add(w);
        const place = {x: w.x, y: w.trees[0].h + 1, z: w.z};
        if (!this.tripMisfit(e, a.body, place, post.crate)) return place;
      }
      return null;
    };
    const pace = classOf(e.person.age).walk || 1, crateAt = post.crate;
    const reach = (a, p) => { // a walk is never shorter than the straight line: a point whose straight round trip is more than the daylight left ends the rim; else the body's own route says whether it fits
      const left = (SUNSET_TOD - rt.timeOfDay()) * DAY_SECONDS, straight = Math.hypot(p.x - a.body.x, p.z - a.body.z) + Math.hypot(p.x - crateAt.x, p.z - crateAt.z);
      if (straight > left * WALK_SPEED * pace) return "end";
      return this.tripMisfit(e, a.body, {x: p.x, y: rt.ground.heightAt(Math.floor(p.x), Math.floor(p.z)) + 1, z: p.z}, crateAt) ? "skip" : "ok";
    };
    const legFits = (a, spot) => { const r = this.routeTo(e, a.body, spot); return r.complete && r.seconds <= r.straight / (WALK_SPEED * pace) * LEG_DETOUR_MAX; };
    const search = new HuntSearch({centre: {x: grove?.x ?? 0, z: grove?.z ?? 0}, there: offer("there"), gone: offer("gone"), woods: woodsFar, reach, legFits, goNear: (a, p) => tools.goNear(a, {...p, y: p.y ?? rt.ground.heightAt(Math.floor(p.x), Math.floor(p.z)) + 1})}); // a point of the spiral has no height of its own: the ground's
    this.searches.set(e.person.id, search);
    this.stalks.set(e.person.id, a => { const m = tools.prey(a).filter(p => tools.sees(a, p)).map(p => distance(eyeOf(a.body), aimPointOf(p))).sort((p, q) => p - q)[0]; return m === undefined ? null : {dist: m, range: tools.range()}; });
    tools.knownSpot = a => search.next(a); // where game was seen, then a spiral round each place, then the next woods (huntsearch.js); null when nothing is left and the blind legs go on
    const fetch = {label: "take the bow and arrows from the bowyer's and the fletcher's crates", steps: a => {
      const haveIn = (crate, key) => crate ? stockAt(a, crate, key) : 0, nBow = a.count(bow) ? 0 : Math.min(1, haveIn(bowyer, bow)), n = Math.min(ARROWS_WANTED - a.count(arrow), haveIn(fletcher, arrow));
      if (a.count(bow) + nBow === 0) throw new ActorRefusal(`has no ${bow} to go hunting with (${bowyer ? "the bowyer's crate has none" : "the town has no bowyer with a crate"})`); // said before the walk to the woods
      if (a.count(arrow) + n === 0) throw new ActorRefusal(`has no ${arrow} to go hunting with (${fletcher ? "the fletcher's crate has none" : "the town has no fletcher with a crate"})`);
      return [...(nBow ? [...near(bowyer), {label: `take the ${bow}`, job: b => b.takeJob(bowyer, bow, nBow)}] : []), ...(n > 0 ? [...near(fletcher), {label: `take ${n} ${arrow}`, job: b => b.takeJob(fletcher, arrow, n)}] : [])];
    }};
    const sighted = a => tools.prey(a).some(m => tools.sees(a, m)); // game in sight by the sight rule: the walk to the woods is over
    const woods = {label: "walk to the woods", steps: a => {
      const tree = grove?.trees.reduce((best, t) => (!best || Math.hypot(t.x - a.body.x, t.z - a.body.z) < Math.hypot(best.x - a.body.x, best.z - a.body.z) ? t : best), null);
      return tree ? near({x: tree.x, y: tree.h + 1, z: tree.z}).map(s => ({...s, optional: true, reached: sighted})) : []; // a walk that fails: the search goes on from where the hunter stands; a walk that sees game stops (the hunt is on, not the walk)
    }};
    return [fetch, woods, ...huntSteps(tools)];
  }

  /** Query. A maker's steps (fletcher, bowyer): every batch the crate's stock can pay for, at the bench. */
  maker(e, actor, post, out) {
    if (!post.bench) return refuseStep("check the workshop", `has no workbench for the ${out}`);
    const recipe = recipes.find(r => r.out === out && r.station !== "hand"), hands = recipes.filter(r => r.station === "hand");
    const depots = this.depots(e, post), count = s => [post.crate, ...depots].reduce((n, c) => n + stockAt(actor, c, s), 0), batches = affordable(recipe, count, hands);
    const bring = {label: "bring what the crate lacks from the town's other crates", steps: a => bringSteps(a, post.crate, depots, recipe, batches, hands, this.work.near)};
    return [bring, ...makeSteps({out, batches, crate: post.crate, bench: post.bench, recipes, near: this.work.near, sources: SOURCES})];
  }

  /** Query. The crates of the town's producers (a gatherer's fiber lies in the gatherer's crate; not another maker's crate: that holds its inputs): what a maker may fetch from when its own crate lacks an input. */
  depots(e, post) {
    return [...this.work.rt.avatars.entries.values()].filter(o => o.town.id === e.town.id && DEPOT_JOBS.includes(o.person.job) && this.posts.has(o.person.id) && this.posts.get(o.person.id).crate !== post.crate).map(o => this.posts.get(o.person.id).crate);
  }

  /** Query. The fletcher's steps. */
  fletcher(e, actor, post) { return this.maker(e, actor, post, "rnd_arrow"); }

  /** Query. The bowyer's steps. */
  bowyer(e, actor, post) { return this.maker(e, actor, post, "hunting_bow"); }

  /**
   * Query (searches two routes over the real blocks). Whether the walk from where the body stands to a place and then to the crate fits in the daylight left (until sunset, by the clock of the day). The time is the body's OWN route
   * time (walk.js findRoute over the blocks, day/walktime.js routeSeconds over the cells' speeds, at this person's pace and the base walking speed), not the straight line. Said in words when it does not fit or no way is found.
   * @param {object} e - villager entry @param {{x: number, y: number, z: number}} from - the body @param {{x: number, y: number, z: number}} place @param {{x: number, y: number, z: number}} crate @returns {string|null} why not, or null when it fits
   */
  tripMisfit(e, from, place, crate) {
    const rt = this.work.rt, pace = classOf(e.person.age).walk || 1;
    const route = (a, b) => this.routeTo(e, a, b);
    const out = route(from, place), home = route(place, crate), need = out.seconds + home.seconds, left = (SUNSET_TOD - rt.timeOfDay()) * DAY_SECONDS;
    if (!out.complete || !home.complete) return `no way over the ground was found (${Math.round(out.straight)} blocks straight out, ${Math.round(home.straight)} home)`;
    return need > left ? `it is ${Math.round(out.straight)} blocks away and ${Math.round(home.straight)} from the crate: the walk by the body's own route takes ${Math.round(need)} s (${(need / ((out.straight + home.straight) / (WALK_SPEED * pace))).toFixed(2)} times the straight line) and the daylight left is ${Math.max(0, Math.round(left))} s` : null;
  }

  /**
   * Query (searches a route over the real blocks). The body's own route between two points: findRoute over the blocks, its time by the cells' speeds at this person's pace.
   * @param {object} e - villager entry @param {{x: number, z: number}} a @param {{x: number, z: number}} b @returns {{complete: boolean, seconds: number, straight: number}} straight = blocks in a straight line
   */
  routeTo(e, a, b) {
    const rt = this.work.rt, bodies = rt.avatars.bodies, pace = classOf(e.person.age).walk || 1, r = findRoute(rt.g.world, a, [b.x + 0.5, b.z + 0.5], {speedAt: bodies.speedAt, maxSpeed: bodies.pathSpeed});
    return {...r, seconds: routeSeconds([[a.x, 0, a.z], ...r.points.map(p => [p[0], 0, p[2]])], bodies.speedAt, pace, WALK_SPEED), straight: Math.hypot(b.x - a.x, b.z - a.z)};
  }

  /**
   * Query. The gatherer's trip: cut the plants within reach where it stands; else walk to the nearest PLACE it knows of tall grass or reeds (places.js; a refusal in words when the walk does not fit the daylight; on
   * arrival a place with no plants is remembered as gone) and cut there; else, knowing none, search in legs (the bodies' glances remember what they see) until one is known. Pick the fiber up until a stack is in the pack, carry it to the crate.
   */
  gatherer(e, actor, post) {
    const {g} = this.work.rt, world = g.world, get = (x, y, z) => world.getBlock(x, y, z), {near, onto} = this.work, leg = searchSpotOf(world);
    const find = (a, tried) => findForage(get, a.body, this.fiberIds, PLANT_SEARCH_RADIUS, tried), mind = this.book.of(e.person.id), given = new Set();
    let legs = 0;
    const known = a => mind.nearest(FIBER_PLANTS, a.body, given);
    const plan = {label: "decide where to cut", steps: a => {
      if (find(a, new Set())) return [];
      const place = known(a);
      if (!place) return [{label: "walk on, looking for plants", optional: true, walk: a2 => leg(a2, searchHeading(0, legs++)), reached: a2 => !!find(a2, new Set()) || !!known(a2)}, plan];
      given.add(place);
      const cell = {x: place.x, y: place.y, z: place.z};
      return [
        {label: `go to the ${saying(place, a.body, this.book.env.now())}`, steps: a2 => { const why = this.tripMisfit(e, a2.body, place, post.crate); if (why) throw new ActorRefusal(`knows ${place.what} at ${place.x},${place.z}, but ${why}`); return near(cell).map(s => ({...s, optional: true})); }}, // a way that is not found is not the errand's end: the place is remembered as unreached
        {label: "see whether the plants are still there", steps: a2 => { if (!find(a2, new Set())) mind.gone(place, this.book.env.now(), Math.hypot(place.x - a2.body.x, place.z - a2.body.z) > PLANT_SEARCH_RADIUS ? "could not get there" : "nothing left"); return []; }},
        plan,
      ];
    }};
    return [plan, ...forageSteps({goods: "fiber", target: this.tripFiber ?? maxStack(ITEM.fiber), crate: post.crate, find, near, onto, what: "tall grass or reed"})];
  }
}
