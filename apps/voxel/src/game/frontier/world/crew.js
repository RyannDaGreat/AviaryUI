/**
 * The builders at work on a building or the wall, block by block. The builders stand at the work for the working day (buildround.js); the materials of the job lie in a pile beside it (sitepile.js: the sim took
 * them out of the store when it decided to build). A builder lifts an armful (up to eight blocks) from the pile, carries it in the arms to where the blocks go, and sets them one after the other with the hammer
 * on the impact frame (the block appears on that frame, the recorded hammer sound plays on it), then goes back for the next armful. A block that has to go is pulled out and carried to the pile.
 *
 * THE RULE (the sim's pace in hands): the sim says how much of a job is done (its project: labour days done of days needed; a change of a house counts builder days). Builders are given what the labour of the
 * day will have paid for by the time they could set it (crewmath.js labourShare: the days done, plus today's labour of the builders present, spread over the working time of the day: the work legs and the market
 * leg), and they lay it at the pace of the sim: a builder lays the blocks per builder day the sim's project works out to (252 blocks over 8 labour days of a house: 31 blocks a builder day), so the lift
 * and set take as long as the working time of the day allows for each block (crewmath.js layTiming), and an armful is as big as the walk to the pile needs. The count laid by hand is tied to the
 * sim's: it never goes ahead of what the labour of the day pays for, and a builder at the work lays whatever is owed from the days before as fast as their legs allow. A block appears in view only by a
 * builder's hands, at any speed and after any jump in time; where nobody can see (the player is beyond the drawn world) the amount the sim's labour paid is laid at once.
 *
 * Bodies: a builder is a real body in the block world (bodies.js): it walks to the pile and to the block on real blocks, falls, collides. Nothing here moves a body to a place; the trip is the intent and the
 * trip's clock waits for the body to be near it.
 *
 * The jobs are of four kinds, all through this one mechanism: repair of damage (mend.js), a building under way, the town wall under way, and the change of a house (works.js). A job is
 * `{kind, ordered, key, townId, project, remaining(), placed(), put(op), canPut(op), share(crew, dayFrac), stalled(crew), dead(), words(left)}` (mend.js jobs() describes the fields). A job that is `ordered` is
 * laid op by op in its order (its count is the picture the painters draw): a builder who is ready before the ones ahead of him waits with the hammer raised.
 *
 * Glossary: job = a structure or work with blocks to lay; trip = one armful's journey: walk to the pile, lift, walk to the place, set each block (or pull, walk to the pile, put down); allowed = how many of the
 * job's blocks the labour has paid for by now; member = one builder at the job; armful = the blocks of one trip. Every number here is invented, not approved by owner.
 */
import * as THREE from "three";
import {findPath} from "./pathfind.js";
import {roundTimeline, roundAt, ROUND_WALK_SPEED} from "./rounds.js";
import {standLevel} from "./paint.js";
import {hash01} from "./hash.js";
import {CS} from "../../constants.js";
import {workerAppearance, paceOf} from "./life.js";
import {classOf} from "./ages.js";
import {LIFT_SECONDS, SET_SECONDS, SET_CONTACT} from "./mendacts.js";
import {PROPS, dressProp} from "./activities.js";
import {stackProp} from "./sitepile.js";
import {itemKeyOfBlock, needOf, fillChest, fitting, roomFor, originOf} from "./crewstock.js";
import {standLevels, findRoute, HOP_RISE, HOP_MARGIN} from "./walk.js";
import {Actor, ActorRefusal} from "../../actor/actor.js";
import {Inventory, inventoryOver} from "../../inventory.js";
import {items, ITEM, recipes} from "../../items.js";
import {moveItems} from "../../actor/carry.js";
import {ID} from "../../blocks.js";
import {eyeOf, distance, blockedBetween, nearestPoint} from "../../actor/reach.js";
import {REACH, CONTAINER_SLOTS, breakTime, stationsNear} from "../../blockwork.js";
import {sideCell} from "./places.js";
import {rectOf} from "./works.js";
import {goodForName, blocksAllowed, tripSize, chunkOps, standNear, retimeWalks} from "./crewmath.js";
import {routeSeconds} from "./day/walktime.js";
import {PLACE_SECONDS, CARRY_SECONDS} from "../../actor/actor.js";
import {Blueprint, blueprintCourse} from "./blueprint.js";
import {boxGroup} from "../../occupations/gear.js";
import {blocks as BLOCKS} from "../../blocks.js";
import {PLAYER} from "../../player.js";
import {ladderSites, LADDER_ITEM} from "./ladder.js";

export {goodForName, labourShare, blocksAllowed, standNear} from "./crewmath.js";

/** The crew is drawn within this many blocks of the player and put away past the second number (the gap stops flicker). */
const SHOW_RADIUS = 60, HIDE_RADIUS = 75;
/** How far from the builders' pile (or the block) each builder stands (spread by their id) so they do not stand in one cell, and how close to their place counts as "at the post". Not approved by owner. */
const POST_SPREAD = 2, POST_REACH = 1.5;
/** Seconds of margin kept when a builder asks whether the schedule still has them at the post when a walk or a trip is over (they are never sent back to the post late). */
const POST_SLACK = 4;
/** Blocks round a hole within which a standing place is looked for, and round a pile. */
const STAND_RADIUS = 6, PILE_STAND_RADIUS = 2;
/** Game days after which a site pile that was not found is looked for again (about half an hour of a game day: a search over the cells round the lot costs a few milliseconds, so it is not made every frame). Not approved by owner. */
const PILE_RETRY_DAYS = 1 / 48;
/** Seconds between looks at the jobs (the work list is made again; the poses are moved every frame). */
const JOBS_EVERY = 0.25;
/** Blocks over the ground the hammer lies at on a site pile (the pile is three small cubes high at most), and how far along the lot's frontage from the door each good's pile stands (cells; the tool post is at -3, the input stack at 2). */
const HAMMER_OVER_SITE = 0.7, SITE_PILE_SIDE = {plank: 4, stone: 6}, SITE_PILE_SIDE_OTHER = 8;
/** A repair or the wall has no lot: its builders' pile stands beside the block (at least DEPOT_OFFSET blocks from it, so it is not in the way), one pile for each square of DEPOT_SPAN blocks. Not approved by owner. */
const DEPOT_SPAN = 16, DEPOT_OFFSET = 3;
/** Volume of the tap when a block is pulled out of a wall (the hammer's blow when one is set is louder). */
const PULL_VOLUME = 0.3;
/** Roles of the steps of a trip (what the builder does there): a block to be set is fetched from the pile then set; a block to go is pulled out then put down on the pile. */
const ROLE = {fetch: "fetch", set: "set", pull: "pull", stack: "stack", gather: "gather", stash: "stash", rung: "rung", climb: "climb", unrung: "unrung"};
/** Cells round the foot of a ladder, and round a stand, where a builder is looked for a place to stand to put the rungs up (the rungs up to the top one must be within the player's reach of it: judged by the actor's own placement rules). */
const RUNG_STAND_SPAN = 3;
/** The four cells beside a cell, as [dx, dz]: where a bench may stand next to the builder at the crate. */
const FACING_SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** A body standing on a block has its feet a hair above the block's top; this much is added before the cell of the feet is floored. */
const EPS_FEET = 0.01;
/** Seconds past an act's contact time at which the trip is read to take the contact: past the rounding of the segment sums in roundAt (far below a frame, so no act is skipped for it). */
const CONTACT_EPS = 1e-6;

/**
 * Pure function. When each act of a trip makes its contact, in seconds from the trip's start: when the act's time (the verb's own time) is all but up (2 * CONTACT_EPS short of it). The crew takes every contact the clock crosses, in this order, so a short act is not skipped.
 * @param {{segs: object[], preCount: number}} timeline - roundTimeline result @returns {{t: number}[]}
 * @example contactTimes({preCount: 2, segs: [{kind: "walk", seconds: 3}, {kind: "act", seconds: 2, step: {role: "fetch"}}]}) // [{t: 5 - 2e-6}]
 */
export function contactTimes(timeline) {
  const out = []; let t = 0;
  for (const seg of timeline.segs.slice(0, timeline.preCount)) {
    if (seg.kind === "act" && seg.step.role) out.push({t: t + seg.seconds - 2 * CONTACT_EPS}); // the verb is done when its time is up (read at CONTACT_EPS past this, still inside the act, which is why it is not exactly the end)
    t += seg.seconds;
  }
  return out;
}

/** Which share of the day (`tally.seconds`) an act of a trip counts for. */
const SPENT_BY_ROLE = {[ROLE.fetch]: "carry", [ROLE.stack]: "carry", [ROLE.gather]: "carry", [ROLE.stash]: "carry", [ROLE.set]: "place", [ROLE.pull]: "break", [ROLE.rung]: "place", [ROLE.climb]: "climb", [ROLE.unrung]: "break"};

/**
 * Pure function. The time into a pose that a verb `t` seconds into its `dur` seconds shows, so that the pose's contact moment (`contactPose` seconds into the pose) lands exactly when the verb is done.
 * The animation follows the verb's time; it never sets it.
 * @param {number} t - seconds into the verb @param {number} dur - the verb's seconds (the player's time for it) @param {number} contactPose - seconds into the pose at which its contact falls @returns {number}
 * @example poseTime(0.125, 0.25, 1.5) // 0.75 (halfway through a quarter-second verb: halfway to the blow)
 * @example poseTime(0.5, 0.5, 1.5) // 1.5
 */
export const poseTime = (t, dur, contactPose) => dur > 0 ? t * contactPose / dur : contactPose;

/** Game seconds in one sub-step of the crew's clock (the step the bodies' collision was proven at, bodies.js SUBSTEP), and the most sub-steps in one frame. A hard limit of the frame: a frame has 16 ms and
 * each sub-step moves every builder; past it a sub-step is longer (at x1000 on 60 fps a frame is 17 game seconds: 40 sub-steps of 0.4 s) and a contact is taken at the first sub-step that reaches it. */
const SUBSTEP = 0.25, MAX_SUBSTEPS = 40;
/** Blocks the body may be behind where the trip says it is while it walks (the trip's clock waits beyond that), and how close it must be to a standing place before the act there begins. */
const TRAIL = 1.5, ARRIVE = 0.6;
/** Game seconds a builder may make no progress (the body does not get where the trip wants it) before it says so once (console line and `tally.refusals`) and gives the trip up, the blocks put aside. The reason: a body that cannot get there never will by waiting, and a builder who holds a carry pose for hours helps nobody. The value is invented, not approved by owner. */

/** The verbs' own times (the actor layer's, the player's times): a take from the crate, a place. The time of a builder's act is the verb's time and nothing else (plus the walk); the poses are played over it. */
const HAND_TIMING = {lift: CARRY_SECONDS, set: PLACE_SECONDS};
/** Blocks of the player's reach kept in hand when a standing place is picked: the body stops anywhere within ARRIVE of the spot, so that much of the reach may be lost on arrival. */
const ARRIVE_SLACK = ARRIVE;
/** A refused block is put aside until a block changes within this many blocks of it (the player's own reach: the stands, the sight lines and the faces the placement judge looks at all lie inside it). The reason: a block refused is refused again at once (same builder, same world) and every try is a path search, 40 sub-steps a frame at speed; only a change of the blocks around it can change the answer. The radius is invented, not approved by owner. */
const PARK_RADIUS = REACH.survival;

/** The good of each block id seen (goodForName reads a name with a pattern: a wall has thousands of ops and the piles are drawn every frame). */
const GOOD_OF_ID = new Map();

/**
 * Query. The sim good an op's block is made of (crewmath.js goodForName), remembered by block id.
 * @param {number[]} op - [x, y, z, id, take] @returns {"stone"|"plank"}
 */
function goodOfOp(op) {
  let good = GOOD_OF_ID.get(op[3]);
  if (!good) { good = goodForName(BLOCKS[op[3]].name); GOOD_OF_ID.set(op[3], good); }
  return good;
}

/** Blocks over a stand that are looked at for a roof or a ceiling: the cost bound of a scan up a column (a house is a few blocks high; a building taller than this is a tower no builder stands on top of a room in). */
const SKY_SCAN = 24;

/**
 * Query (reads blocks). Whether a body standing at feet level `y` in the cell (x, z) is in the open air: nothing but air over its head up to SKY_SCAN blocks (a roof row, a ridge, the top of a wall; never a room under a roof).
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z @returns {boolean}
 * @example skyClear({getBlock: (x, y, z) => (y < 40 ? 1 : 0)}, 3, 40, 3) // true
 * @example skyClear({getBlock: (x, y, z) => (y < 40 || y === 44 ? 1 : 0)}, 3, 40, 3) // false (a roof over the stand)
 */
export function skyClear(world, x, y, z) {
  for (let up = Math.floor(y) + 2; up < Math.floor(y) + 2 + SKY_SCAN; up++) if (world.getBlock(x, up, z) !== 0) return false;
  return true;
}

export class SiteCrews {
  /** @param {object} rt - the FrontierRuntime (g, mender, works, state, clock, avatars, ground, plan) */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.crews = new Map(); this.noTrip = new Map(); this.lostAt = new Map(); this.pileWhy = new Map(); this.jobs = []; this.jobsT = 0; this.warned = new Set(); this.assigned = new Map(); this.byJob = new Map(); this.notShown = new Map(); this.spots = new Map(); this.parked = new Map(); this.parkedBy = new Map(); this.ladders = new Map(); this.lingerers = new Map(); this.lastPile = new Map(); this.spoil = new Map(); this.claimed = new Set(); this.seenReasons = new WeakMap(); this.onContact = null;
    this.g.world?.on?.("block", (x, y, z) => this.blockChanged(x, y, z)); // a bare block grid in a test has no changes to tell (as routecache.js)
    /** Counts for readers that run without drawing (match1): blocks by verb, blocks laid at once where nobody sees (unseen), refusals by reason, trips and the blocks they carried. */
    this.tally = {laidByDay: {}, laidByBuilder: {}, hauled: 0, walkSeconds: 0, idleSeconds: 0, walkMetres: 0, spoilMade: 0, spoilLeft: 0, seconds: {walk: 0, carry: 0, place: 0, break: 0, climb: 0, wait: 0, stalled: 0, idle: 0}, ladders: {made: 0, bench: 0, taken: 0, set: 0, broken: 0, stashed: 0, fromTop: 0, cells: new Set()}, refusals: {}, verbs: {place: 0, take: 0, break: 0}, unseen: 0, painted: 0, retries: 0, trips: 0, carried: 0, mostInFrame: 0};
  }

  /**
   * Command. Makes the work list again and gives every builder of a town a job, the builder in place i the job i mod (the number of the town's jobs): the same split the crews are made from. A job
   * that has nothing to do for them (it waits for material) gives them nothing: they stay at home as they did before.
   */
  refresh() {
    const rt = this.rt, before = this.jobs;
    this.jobs = [...rt.mender.jobs(), ...rt.works.jobs()];
    const now = new Set(this.jobs.map(j => j.key));
    for (const job of before) if (!now.has(job.key) && this.crews.has(job.key) && this.hasLoose(job)) this.lingerers.set(job.key, job); // the last block is laid: the crew stays until its ladder is down and its spoil is in the crate
    this.assigned.clear(); this.byJob.clear();
    for (const townId of new Set(this.jobs.map(j => j.townId))) {
      const mine = this.jobs.filter(j => j.townId === townId), builders = this.buildersOf(townId);
      mine.forEach((job, k) => {
        const crew = builders.filter((_, i) => i % mine.length === k);
        this.byJob.set(job.key, crew);
        if (!job.dead() && job.remaining().length && crew.length && !job.stalled(crew.length)) for (const p of crew) this.assigned.set(p.id, job);
      });
    }
  }

  /** Query. Whether a job whose blocks are all laid still has something for its crew: a ladder standing or on a trip, spoil lying, or a builder on a trip. @param {object} job @returns {boolean} */
  hasLoose(job) {
    const crew = this.crews.get(job.key);
    return this.ladders.has(job.key) || this.spoilOf(job).length > 0 || !!crew?.members.some(m => m.trip);
  }

  /**
   * Query. The post of a builder who has work: at the work, where they stay for the working day (one walk out in the morning, one home in the evening, like any worker out at their work). At a lot it is
   * beside the builders' pile; at a repair or the wall, beside the block next to be laid (a pile stands there too: DEPOT_SPAN keeps the post still while a stretch is laid). Each builder stands in their own
   * spot of a small ring (by their id), on open ground. Null when they have no work or there is nowhere to stand.
   * @param {{id: number, cx: number, cz: number}} town - plan town @param {number} personId @returns {{stand: number[], face: number[]}|null} [x, z]
   */
  siteFor(town, personId) {
    const job = this.assigned.get(personId);
    if (!job || job.townId !== town.id) return null;
    const block = job.remaining()[0], pile = block ? this.pileFor(job, block) : null, base = block && (pile ? pile.stand : this.standFor(job, block));
    if (!base) return null;
    const angle = hash01(personId, 41) * 2 * Math.PI, at = [base[0] + Math.cos(angle) * POST_SPREAD, base[1] + Math.sin(angle) * POST_SPREAD], stand = standNear(this.rt.avatars.openOf(town), () => true, at, STAND_RADIUS);
    return stand ? {stand, face: pile ? pile.at : [block[0] + 0.5, block[2] + 0.5]} : null;
  }

  /** Query. The post of a builder of a builder as a string, "" when they have none (life.js makes the builder's day again when it changes). */
  musterKey(town, personId) { const s = this.siteFor(town, personId); return s ? s.stand.join(",") : ""; }

  /**
   * Query. What a builder who is to be drawn by hands must have: the schedule has them standing at their muster place now.
   * @param {object} person @param {object} town - plan town @param {number} [after] - seconds from now: they must still be there then (a trip that has to end before the day takes them away)
   * @returns {boolean}
   */
  atPost(person, town, after = 0) {
    const av = this.rt.avatars, e = av.entry(person, town), post = e.places.workRound?.morning.loop[0].at;
    if (!post) return false;
    const at = av.placeAt(e, (this.rt.timeOfDay() + after / this.g.ages.daySeconds) % 1), planned = !!at.round && !at.moving && Math.hypot(at.x - post[0], at.z - post[1]) < POST_REACH;
    if (after > 0) return planned; // looking ahead: only the schedule can say
    const member = this.isMember(person), body = this.bodyOf(person, e);
    return planned && (member || (!!body && Math.hypot(body.x - post[0], body.z - post[1]) < POST_REACH)); // now: a builder is TAKEN only when their BODY has arrived at the post (the clock alone never takes one); one who is in a crew stays while the day has them at work (they walk to the pile and the place)
  }

  /** Query. Whether a builder is in a crew now. @param {{id: number}} person */
  isMember(person) { for (const c of this.crews.values()) if (c.members.some(o => o.person.id === person.id)) return true; return false; }

  /** Query. The body of a builder now: the creature of their crew when they are in one, else the avatar's body, else null (indoors or out of the picture). @param {{id: number}} person @param {object} e - Avatars entry */
  bodyOf(person, e) {
    for (const c of this.crews.values()) { const m = c.members.find(o => o.person.id === person.id); if (m) return m.mob.body; }
    return e.mob?.body ?? null;
  }

  /** Query. Whether the player can see a block: it stands in the part of the world that is drawn. @param {number[]} op - [x, y, z, ...] */
  sees(op) { const p = this.g.player.body; return Math.max(Math.abs(p.x - op[0]), Math.abs(p.z - op[2])) <= this.viewRadius(); }

  /** Query. How far from the player (blocks, square) the world is drawn: nothing that happens farther than this is seen by anyone, so it may be done at once. */
  viewRadius() { return (this.g.world.viewDistance + 1) * CS; }

  /** Query. Whether a resident is drawn here by a crew (the town's own avatars must not draw them too). @param {number} id */
  hides(id) { for (const c of this.crews.values()) if (c.members.some(m => m.person.id === id)) return true; return false; }

  /**
   * Query. The works of a town as the Jobs tab shows them: the words of each (what it is, blocks laid of the total, labour days, why it waits) and the builders at it.
   * @param {number} townId @returns {Array<{words: string, builders: number}>}
   */
  siteLines(townId) {
    const mine = this.jobs.filter(j => j.townId === townId && !j.dead()), builders = this.buildersOf(townId);
    return mine.map((job, i) => ({words: job.words(job.remaining().length), builders: builders.filter((_, k) => k % mine.length === i).length}));
  }

  /**
   * Query. The town's builders who can work at its sites now: adults of the sim's builder job who are not away, and who are not in a road crew at work (roadcrews.js draws them on the road, so a site
   * must not count them too: one person is in one place). A builder who is already a member of a site crew stays there until the day lets him go.
   * @param {number} townId @returns {object[]} sim people
   */
  buildersOf(townId) { const road = this.rt.roadcrews.crewIds(); return (this.rt.state.people[townId] ?? []).filter(p => p.job === "builder" && !p.away && classOf(p.age).look === "adult" && (!road.has(p.id) || this.hides(p.id))); }

  /**
   * Command. One game step: every job is advanced. A job is acted by builders (hands) when the player is near it, it has builders who stand at their muster place by the schedule of their day (the same
   * day as every worker's: out to work, through midday with a pack when home is far, home in the evening), a standing place and the pile. THE RULE FOR A BLOCK APPEARING: it appears (1) when a builder's
   * hands set it, or (2) at once, as far as the sim's labour has paid, when nobody can see it (the player is beyond the drawn world). A job that is near the player and
   * has no builders at their post right now (night, a meal) waits: nothing is laid in view. The crew's clock runs in game time (sub-steps), so at x100 the builders work a hundred times as fast, as bodies do.
   * @param {number} dt - real seconds
   */
  update(dt) {
    const rt = this.rt;
    if (!rt.state) return;
    this.jobsT -= dt;
    this.placedInFrame = 0;
    if (this.jobsT <= 0) { this.jobsT = JOBS_EVERY; this.refresh(); this.sweepCrates(); }
    const game = rt.animStep(dt), full = dt * rt.speed, dayFrac = rt.clock - Math.floor(rt.clock), p = this.g.player.body, live = new Set(), unseenFrom = this.viewRadius(), ghosts = [];
    for (const job of this.jobs) {
      if (job.dead()) continue;
      let missing = job.remaining();
      if (!missing.length) continue;
      const crewList = this.byJob.get(job.key) ?? [];
      job.tick?.(crewList.length, rt.clock);
      missing = job.remaining(); // tick may have passed ops the world already shows: read the rest after it
      if (!missing.length) continue;
      const why = job.stalled(crewList.length);
      const placed = job.placed(), total = placed + missing.length, c = this.focusOf(job, missing), dx = Math.abs(p.x - c[0]), dz = Math.abs(p.z - c[1]), here = this.crews.has(job.key);
      const near = this.nearestOf(job, missing, p, here); // the player is near the work when near the place of a block, the pile it is fetched from, or a builder carrying between them
      const allowed = blocksAllowed(total, job.share(crewList.length, dayFrac));
      const town = rt.plan.towns.find(t => t.id === job.townId), ready = why || near >= (here ? HIDE_RADIUS : SHOW_RADIUS) ? [] : crewList.filter(b => this.atPost(b, town));
      const reason = !crewList.length ? "no builders" : why ? why : near >= (here ? HIDE_RADIUS : SHOW_RADIUS) ? "far" : !ready.length ? "no builder is at the post now" : !this.standable(job, missing[0]) ? "no standing place or pile" : null;
      this.notShown.set(job.key, reason);
      if (near < SHOW_RADIUS) { ghosts.push(...blueprintCourse(missing)); this.showSitePiles(job, missing); } // the blueprint: the course being laid, read from near the site (builders or none)
      if (reason) {
        if (here) this.drop(job.key);
        if (Math.max(dx, dz) > unseenFrom) this.laySome(job, missing, allowed - placed); // out of sight: what the sim paid is laid at once (in view only hands lay a block, at any speed and after any jump in time)
        continue;
      }
      live.add(job.key);
      this.work(job, ready, full, game);
    }
    for (const [key, job] of [...this.lingerers]) { // a job whose blocks are all laid, with a ladder to take down or spoil to stow: its builders go on with that (no day check: the trip that began it was planned to end inside the working window)
      if (!this.crews.has(key) || !this.hasLoose(job)) { this.lingerers.delete(key); continue; }
      live.add(key);
      this.work(job, this.crews.get(key).members.map(m => m.person), full, game);
    }
    for (const key of [...this.crews.keys()]) if (!live.has(key)) this.drop(key);
    this.blueprint ??= new Blueprint(this.g.renderer.scene);
    this.blueprint.show(ghosts);
    this.tally.mostInFrame = Math.max(this.tally.mostInFrame, this.placedInFrame);
  }

  /** Command. A pile whose job is over (all its blocks are laid) loses its crate: the block goes and what is left in it with it (the haul back to the store is a later step). Also forgets its refusals. */
  sweepCrates() {
    const alive = new Set([...this.jobs.map(j => j.key), ...this.lingerers.keys()]), realm = this.realm();
    for (const [key, pile] of this.spots) {
      if (!pile || alive.has(key.split("|")[0])) continue;
      const cell = this.crateCell(pile), held = realm.containers.get(`${cell.x},${cell.y},${cell.z}`) ?? [];
      if (this.g.world.getBlock(cell.x, cell.y, cell.z) === ID.crate) this.rt.live.fill(cell.x, cell.y, cell.z, 0);
      this.tally.ladders.crateAtEnd = (this.tally.ladders.crateAtEnd ?? 0) + held.filter(s => s && s.id === ITEM[LADDER_ITEM]).reduce((n, s) => n + s.n, 0); // the ladders in the crate when its job is over (custody: kit = these + what is lost)
      for (const s of held.filter(Boolean)) realm.drops.spawn({...s}, [cell.x + 0.5, cell.y + 0.5, cell.z + 0.5], [0, 0, 0]); // what is left in the crate lies on the ground where it stood (a real pile; nothing vanishes)
      realm.containers.delete(`${cell.x},${cell.y},${cell.z}`);
      this.tally.spoilLeft += this.spoilOf({key: key.split("|")[0]}).length; // the job is over: the spoil still lying now is counted before its record goes
      this.spoil.delete(key.split("|")[0]);
      this.spots.delete(key);
    }
  }

  /**
   * Query. How far the player is from a job's work: the least of the distances to the next block, to the pile its material comes from, and (when the crew is drawn) to each builder, so a player who
   * follows a builder between the pile and the site keeps the crew.
   * @param {object} job @param {number[][]} missing @param {{x: number, z: number}} p - the player's body @param {boolean} here - the crew is drawn @returns {number} blocks
   */
  nearestOf(job, missing, p, here) {
    const c = this.focusOf(job, missing), pile = this.pileFor(job, missing[0]), at = [c, ...(pile ? [pile.at] : []), ...(here ? this.crews.get(job.key).members.map(m => [m.mob.body.x, m.mob.body.z]) : [])];
    return Math.min(...at.map(a => Math.hypot(p.x - a[0], p.z - a[1])));
  }

  /** Query. Where a job's work is, [x, z]: the next block of an ordered job, the middle of the told holes of a repair. */
  focusOf(job, missing) { return job.ordered ? [missing[0][0] + 0.5, missing[0][2] + 0.5] : this.centreOf(missing); }

  /** Query. The middle of some blocks, [x, z]. */
  centreOf(blocks) { const n = blocks.length; return [blocks.reduce((a, b) => a + b[0], 0) / n + 0.5, blocks.reduce((a, b) => a + b[2], 0) / n + 0.5]; }

  /** Query. Whether builders have somewhere to stand at a block and a pile to lift its material from; reported once per structure when not (its blocks are then put back without builders). */
  standable(job, block) {
    const ok = !!this.standFor(job, block) && !!this.pileFor(job, block);
    if (!ok && !this.warned.has(job.key)) { this.warned.add(job.key); console.warn(`frontier crew: no standing place or no pile near block ${block} of ${job.key} (${this.pileWhy.get(job.key) ?? "no standing place"}): its blocks are put back without builders`); }
    return ok;
  }

  /** Query. A cell beside a block the builder can stand on, [x, z]: the town's open ground with air at the feet and head. */
  standFor(job, [x, , z]) {
    const rt = this.rt, town = rt.plan.towns.find(t => t.id === job.townId), open = rt.avatars.openOf(town), w = rt.g.world;
    return standNear(open, (cx, cz) => { const y = standLevel(town, rt.ground, cx, cz) + 1; return w.getBlock(cx, y, cz) === 0 && w.getBlock(cx, y + 1, cz) === 0; }, [x + 0.5, z + 0.5], STAND_RADIUS);
  }

  /** Query. The lot of a building job (a house or workshop under way, a house being changed), or null for a repair, the wall, and any job without one. */
  lotOf(job) {
    if (!job.w || (job.kind !== "build" && job.kind !== "change")) return null;
    return this.rt.plan.towns.find(t => t.id === job.townId)?.lots.find(l => rectOf(l) === job.w.rect) ?? null;
  }

  /**
   * Query. The builders' pile for a block's good at its work, where the project's materials lie: at a lot, a cell of open ground in the lot's margin to one side of the door; for a repair or the wall, a cell of open
   * ground beside the block, one pile for each DEPOT_SPAN square of the town (the pile follows the work along). Each has a standing place beside it. Null when there is no room. Kept for the job: the pile does not move once it stands.
   * @param {object} job @param {number[]} block - [x, y, z, id] @returns {{at: number[], stand: number[], good: string, key: string, y: number, hex: string}|null}
   */
  pileFor(job, block) {
    const good = goodOfOp(block), lot = this.lotOf(job), span = [Math.floor(block[0] / DEPOT_SPAN), Math.floor(block[2] / DEPOT_SPAN)];
    const key = lot ? `${job.key}|${good}` : `${job.key}|${good}|${span}`, kept = this.spots.get(key);
    if (kept) this.lastPile.set(job.key, kept);
    if (kept !== undefined && (kept || this.rt.clock - this.lostAt.get(key) < PILE_RETRY_DAYS)) return kept; // a pile that was not found is looked for again after a while: the land and the lot around it change (columns load, a bench is set)
    const rt = this.rt, town = rt.plan.towns.find(t => t.id === job.townId), open = rt.avatars.openOf(town), want = lot ? sideCell(lot, SITE_PILE_SIDE[good] ?? SITE_PILE_SIDE_OTHER) : [block[0], block[2]];
    const mine = new Set(job.remaining().map(b => `${b[0]},${b[1]},${b[2]}`)), free = (cx, cz) => { const y = standLevel(town, rt.ground, cx, cz) + 1; return !mine.has(`${Math.floor(cx)},${y},${Math.floor(cz)}`) && !mine.has(`${Math.floor(cx)},${y + 1},${Math.floor(cz)}`); }; // a cell a block of this work is still to fill is no place for the pile or a builder
    const crateAt = (cx, cz) => ({x: cx, y: standLevel(town, rt.ground, cx, cz) + 1, z: cz});
    const standBy = (cx, cz) => { // where a builder stands to take from a crate at cell (cx, cz): a free cell that can see it (the take verb needs sight; the lot's bench or block may hide it from one side)
      const crate = crateAt(cx, cz), sees = (sx, sz) => { const eye = eyeOf({x: sx + 0.5, y: standLevel(town, rt.ground, sx, sz) + 1, z: sz + 0.5}); return free(sx, sz) && (sx !== cx || sz !== cz) && !blockedBetween((x, y, z) => this.g.world.getBlock(x, y, z), eye, nearestPoint(crate, eye), [crate]); };
      return standNear(open, sees, [cx + 0.5, cz + 0.5], PILE_STAND_RADIUS);
    };
    const cell = standNear(open, (cx, cz) => free(cx, cz) && (lot || Math.hypot(cx - block[0], cz - block[2]) >= DEPOT_OFFSET) && !!standBy(cx, cz), [want[0] + 0.5, want[1] + 0.5], lot ? PILE_STAND_RADIUS : DEPOT_OFFSET + PILE_STAND_RADIUS); // the nearest cell that has a place to take from it (the crate and its stand are chosen together)
    const y = cell ? crateAt(Math.floor(cell[0]), Math.floor(cell[1])).y : 0;
    const stand = cell && standBy(Math.floor(cell[0]), Math.floor(cell[1])), pile = stand ? {at: cell, stand, good, key, y, hex: BLOCKS[block[3]].color} : null;
    this.spots.set(key, pile); if (pile) this.lastPile.set(job.key, pile); if (!pile) { this.lostAt.set(key, this.rt.clock); this.pileWhy.set(job.key, cell ? `no place to stand that sees the crate at ${cell}` : `no open ground for the crate near ${want}`); }
    return pile;
  }

  /**
   * Command. Makes sure the site crates of a job stand: for each good of the blocks still to set, the pile's cell holds a real crate with the project's reserved materials as real items (`stockCrate`).
   * @param {object} job @param {number[][]} missing - the job's blocks still to lay
   */
  showSitePiles(job, missing) {
    for (const good of new Set(missing.filter(b => !b[4]).map(goodOfOp))) {
      const first = missing.find(b => !b[4] && goodOfOp(b) === good), pile = this.pileFor(job, first);
      if (pile) this.stockCrate(job, pile, missing);
    }
  }

  /** Query. The crate cell of a pile, {x, y, z}: where the pile stands. @param {{at: number[], y: number}} pile */
  crateCell(pile) { return {x: Math.floor(pile.at[0]), y: pile.y, z: Math.floor(pile.at[1])}; }

  /**
   * Command. Puts the site crate where a pile stands and stocks it, as far as the game's inventory rules allow (27 slots, stacks of the item's size), with the items of the blocks of the pile's good still to set, the next
   * blocks first. THE CRATE ITSELF is written by the site painter (rt.live.fill, no verb): the haul (a builder carrying a crate and the materials from the town's store) is a later step (interface.txt). Done once while the crate
   * stands; `restockCrate` tops it up when a builder finds it short. Reports once the blocks no item makes. @param {object} job @param {{at: number[], y: number, key: string, good: string}} pile @param {number[][]} missing
   */
  stockCrate(job, pile, missing) {
    const cell = this.crateCell(pile), world = this.g.world, realm = this.realm();
    if (world.getBlock(cell.x, cell.y, cell.z) === ID.crate && realm.containers.has(`${cell.x},${cell.y},${cell.z}`)) return;
    this.rt.live.fill(cell.x, cell.y, cell.z, ID.crate);
    realm.containers.set(`${cell.x},${cell.y},${cell.z}`, Array(CONTAINER_SLOTS).fill(null));
    this.restockCrate(job, pile, missing);
  }

  /** Command. Adds to a pile's crate the items of the next blocks of its good that it does not hold (what fits). */
  restockCrate(job, pile, missing) {
    const cell = this.crateCell(pile), slots = this.realm().containers.get(`${cell.x},${cell.y},${cell.z}`), {need, unmade} = needOf(missing.filter(b => !b[4] && goodOfOp(b) === pile.good));
    fillChest(slots, need);
    if (unmade.length) this.refused(job, "no item makes this block", `${BLOCKS[unmade[0][3]].name} (${unmade.length} of them)`);
  }

  /** Query. The game realm the builders' actors live in: the running game's, or the headless stand-in a test gives (`rt.builderRealm`). */
  realm() { return this.rt.builderRealm ?? this.rt.actors.realm; }

  /**
   * Command. A refusal of the player's rules is counted by its reason (`tally.refusals`) and said once per reason and work (console line with the detail); nothing is cheated in.
   * @param {object} job @param {string} reason - a short sentence without numbers (the count key) @param {string} detail - where and what
   */
  refused(job, reason, detail) {
    this.tally.refusals[reason] = (this.tally.refusals[reason] ?? 0) + 1;
    const key = `${job.key}|${reason}`;
    if (this.warned.has(key)) return;
    this.warned.add(key);
    console.warn(`frontier crew: ${job.key}: ${reason}: ${detail}`);
  }

  /** Command. Does the first `n` of the given ops at once: nobody is watching (beyond the drawn world). Counted in `tally.unseen`. */
  laySome(job, missing, n) { for (const b of missing.slice(0, Math.max(0, n))) { job.put(b); this.tally.unseen++; } }

  /** Command. Gives a job its crew: the hammer on the pile (the builders are added as they stand at their post: syncMembers). */
  open(job, first) {
    const pile = this.pileFor(job, first), hammer = boxGroup(PROPS.bighammer, new THREE.MeshBasicMaterial({vertexColors: true}));
    hammer.position.set(pile.at[0], pile.y + HAMMER_OVER_SITE, pile.at[1]); hammer.rotation.z = Math.PI / 2; this.g.renderer.scene.add(hammer); // lies on the pile until a builder lifts it
    const crew = {members: [], hammer, job, town: this.rt.plan.towns.find(t => t.id === job.townId)};
    this.crews.set(job.key, crew);
    return crew;
  }

  /** Command. The crew is the builders who stand at their post now: a builder who has just come to it is added (drawn where their body is), one whom the day takes away is let go. @param {object} crew @param {object[]} ready */
  syncMembers(crew, ready) {
    for (const m of [...crew.members]) if (!ready.some(p => p.id === m.person.id)) this.release(crew, m);
    for (const person of ready) if (!crew.members.some(m => m.person.id === person.id)) crew.members.push(this.spawn(crew, person));
  }

  /** Command. A builder joins a crew: their creature appears where the avatar's body is (or where the schedule has them), as the avatar they replace. */
  spawn(crew, person) {
    const rt = this.rt, job = crew.job, av = rt.avatars, body = av.entries.get(person.id)?.mob?.body, at = body ?? av.placeAt(av.entry(person, crew.town), rt.timeOfDay()), y = body ? body.y : standLevel(crew.town, rt.ground, at.x, at.z) + 1;
    const mob = this.g.mobs.spawn("gnome", at.x, y, at.z, {home: [0, 0], spawnKey: `frontier:mend:${job.key}:${person.id}`, ages: ["adult"], appearance: workerAppearance("builder", String(person.id), ["adult"])});
    mob.puppet = true; mob.job = null; mob.health = 1e9; mob.gnomeName = person.name; mob.frontier = {town: job.townId, id: person.id}; mob.frontierCrew = {id: person.id, key: job.key, town: job.townId, mend: true};
    const actor = new Actor({realm: this.realm(), body: mob.body, inventory: new Inventory()}); // the builder's own pack: real items, taken from the site crate and placed with the player's verb
    return {person, mob, actor, entry: {mob, person, town: crew.town, bd: null}, pos: [at.x, at.z], trip: null, state: null, hasHammer: false, bodyOut: null, face: [0, 1], moving: false};
  }

  /**
   * Command. A builder leaves a crew (the day takes them away, or the crew ends): nothing is placed by magic. A block in their arms that was to be set stays unset (the job's list still has it; the pile is
   * drawn from that list); a hammer they hold goes back on the pile for the next. The creature is removed and the avatar takes the body's place (life.js adopt).
   */
  release(crew, m) {
    this.stow(crew, m);
    m.trip = null;
    this.rt.avatars.adopt(m.person.id, m.mob.body);
    this.g.mobs.remove(m.mob);
    crew.members.splice(crew.members.indexOf(m), 1);
    if (m.hasHammer && !crew.members.some(o => o.hasHammer)) crew.hammer.visible = true;
  }

  /**
   * Command. What a builder still carries goes back into the crate of the pile it came from (the trip's), as far as the crate has room (the game's inventory rules); the trip, if any, is over. A builder with nothing in the pack does nothing.
   * @param {object} crew @param {object} m - the builder
   */
  stow(crew, m) {
    const tr = m.trip, inv = m.actor.inv;
    if (!tr?.crate || !inv.slots.some(Boolean)) return;
    const slots = this.realm().containers.get(`${tr.crate.x},${tr.crate.y},${tr.crate.z}`);
    if (!slots) return;
    const crate = inventoryOver(slots);
    for (const s of inv.slots.filter(Boolean)) moveItems(inv, crate, items[s.id].key, s.n);
  }

  /** Command. Takes a crew away: every builder is let go (release), the hammer goes. A block in the arms is never set on the way out; the sim's count is laid at once only where nobody sees (update). */
  drop(key) {
    const crew = this.crews.get(key);
    for (const m of [...crew.members]) this.release(crew, m);
    this.g.renderer.scene.remove(crew.hammer); crew.hammer.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.crews.delete(key);
  }

  /** Command. Removes every crew (leaving the world). */
  clear() { for (const key of [...this.crews.keys()]) this.drop(key); this.blueprint?.dispose(); this.blueprint = null; this.spots.clear(); }

  /**
   * Command. One job with a crew shown, one frame: the crew is the builders at their post; in sub-steps of game time trips are started for every block that is left (a trip that would end after the day takes the
   * builder away from the post is not started), a builder with nothing to do who the day is about to take away walks back to the post, and every builder moves along their trip with their body; then each is shown
   * as the frame ends. Hands are the only way a block appears here. The time of every act is the verb's own time (HAND_TIMING, the break time of what is dug) and the walk: nothing paces the hands to the sim's pay.
   * @param {object} job @param {object[]} ready - builders at their post @param {number} full - game seconds this frame @param {number} game - animation step (seconds)
   */
  work(job, ready, full, game) {
    const crew = this.crews.get(job.key) ?? this.open(job, job.remaining()[0]);
    this.syncMembers(crew, ready);
    const n = Math.min(MAX_SUBSTEPS, Math.ceil(full / SUBSTEP)), h = n ? full / n : 0;
    for (let i = 0; i < n; i++) {
      this.assign(crew, job);
      for (const m of crew.members) this.advance(crew, job, m, h);
    }
    for (const m of crew.members) this.present(crew, job, m, game);
  }

  /**
   * Query. Seconds a builder's act of setting a block takes: the verb's own time to place, plus the player's time to break what stands there first (the ground a floor replaces), with the tool in the builder's hand.
   * The time is the player's time (builder skill multiplier 1: the actor layer has no skill for building yet).
   * @param {object} m - the builder @param {number[]} op - [x, y, z, id] @returns {number}
   */
  setSeconds(m, op) {
    const here = this.g.world.getBlock(op[0], op[1], op[2]), stands = here !== 0 && here !== op[3] && !(BLOCKS[here].replaceable && !BLOCKS[here].liquid) && BLOCKS[here].hardness >= 0;
    return PLACE_SECONDS + (stands ? breakTime(BLOCKS[here], m.actor.held).time : 0);
  }

  /** Query. Seconds a builder's act of taking a block out takes: the player's time to break it with the tool in hand (0 when it is already gone). @param {object} m - the builder @param {number[]} op - [x, y, z, id, take] @returns {number} */
  pullSeconds(m, op) {
    const here = this.g.world.getBlock(op[0], op[1], op[2]);
    return here > 0 ? breakTime(BLOCKS[here], m.actor.held).time : 0;
  }

  /**
   * Query. The timeline of a builder's trip: where the trip's clock puts them at each second. A walk takes what the body's own route takes (the surface of each cell: a made path is faster, bodies.js pathSpeedAt),
   * at the one walking speed every villager has (rounds.js ROUND_WALK_SPEED, life.js WALK_SPEED) and the builder's pace; the acts take the verbs' own times.
   * @param {{pre: object[], loop: object[]}} round @param {object} m - the builder @param {(a: number[], b: number[]) => number[][]} onPath - waypoints from a to b @returns {object} roundTimeline shape
   */
  timelineOf(round, m, onPath) {
    const bodies = this.rt.avatars.bodies, pace = paceOf(m.person);
    return retimeWalks(roundTimeline(round, m.pos, onPath, ROUND_WALK_SPEED), walk => routeSeconds([[walk.from[0], 0, walk.from[1]], ...walk.path.map(p => [p[0], 0, p[1]])], (x, z) => bodies.speedAt(x, z), pace, ROUND_WALK_SPEED));
  }

  /** Query. The post of a builder of a crew, [x, z]: where the schedule has them standing at their muster place. */
  postOf(crew, m) { return this.rt.avatars.entry(m.person, crew.town).places.workRound?.morning.loop[0].at ?? null; } // null: the day has no work round for them now (nothing to go back to)

  /** Query. Seconds a builder needs to walk from a point to their post (as the crow flies at the round's pace: the path is a little longer). @param {number[]} from - [x, z] */
  backSeconds(crew, m, from) { const post = this.postOf(crew, m); return Math.hypot(post[0] - from[0], post[1] - from[1]) / ROUND_WALK_SPEED; }

  /** Query. Whether the schedule of the builder's day still has them at their post `seconds` (and a small margin) from now: a trip or a walk back that is over by then may be taken. */
  holdsPost(crew, m, seconds) { return this.atPost(m.person, crew.town, seconds + POST_SLACK); }

  /** Command. A builder is sent back to their post: a walk with nothing in the hands, as the first step of the day's own walk would be. A builder already there gets no trip. @returns {object|null} the trip */
  backTrip(crew, m) {
    const post = this.postOf(crew, m);
    if (Math.hypot(post[0] - m.pos[0], post[1] - m.pos[1]) < POST_REACH) return null;
    const open = this.rt.avatars.openOf(crew.town), step = {at: post, face: post, act: null, dur: 0, carry: null};
    const timeline = this.timelineOf({pre: [step], loop: []}, m, (a, b) => findPath(open, a, b) ?? [b]);
    return {back: true, cells: [], take: false, timeline, t: 0, total: timeline.preSeconds, lifted: false, struckN: 0, done: []};
  }

  /**
   * Query. The drops a job's own digging made (the spoil): the ones its dig verbs added to the realm's drops, wherever they flew, that are still lying there and that no other builder is already going for (a drop still too young to pick up is old enough when the builder has walked to it). Each is a real
   * drop entity in the realm.
   * @param {object} job @returns {object[]} drops
   */
  spoilOf(job) {
    return [...this.spoil.get(job.key) ?? []].filter(d => !d.removed && !this.claimed.has(d));
  }

  /**
   * Query. A trip to clean up after the digging: walk to each drop of spoil on the ground (a bend to pick it up) and then to the crate (put it in): what is dug out ends in the crate, not lying on the floor of the
   * house. Null when there is no spoil lying about.
   * @param {object} crew @param {object} job @param {object} m - the builder @returns {object|null} the trip
   */
  tidyTrip(crew, job, m) {
    const drops = this.spoilOf(job), left = job.remaining()[0], pile = left ? this.pileFor(job, left) : this.lastPile.get(job.key); // the job's last block may be laid: its pile is the one it had
    const ladder = this.ladders.get(job.key), down = ladder && !crew.members.some(o => o.trip?.ladder === ladder) ? ladder : null; // a ladder that stands with nobody on a trip for it comes down
    const rungs = !down ? [] : [...down.cells].reverse().filter(([x, y, z, id]) => this.g.world.getBlock(x, y, z) === id).map(r => { const G = down.unsee ? this.spotFor(job, r, {x: pile.stand[0], y: pile.y, z: pile.stand[1]}).spot ?? down.G : down.G; return ({at: G.at, y: G.y, face: [r[0] + 0.5, r[2] + 0.5], act: "lift", dur: breakTime(BLOCKS[r[3]], m.actor.held).time, carry: null, role: ROLE.unrung, rung: r}); }); // a rung that could not be seen from the ladder's own stand (down.unsee) is taken from another stand that sees it
    if (down && !rungs.length) this.ladders.delete(job.key); // no rung stands: nothing to take down
    if (!pile || !(drops.length || rungs.length)) return null;
    const open = this.rt.avatars.openOf(crew.town), town = crew.town, bend = CARRY_SECONDS;
    const steps = [...rungs, ...drops.map(d => ({at: [d.body.x, d.body.z], y: standLevel(town, this.rt.ground, d.body.x, d.body.z) + 1, face: [d.body.x, d.body.z], act: "lift", dur: bend, carry: null, role: ROLE.gather}))];
    steps.push({at: pile.stand, face: pile.at, act: "lift", dur: CARRY_SECONDS, carry: null, role: ROLE.stash});
    const timeline = this.timelineOf({pre: steps, loop: []}, m, (a, b) => findPath(open, a, b) ?? [b]);
    for (const d of drops) this.claimed.add(d);
    return {tidy: true, drops, ladder: down, cells: [], take: false, timeline, contacts: contactTimes(timeline), nextContact: 0, t: 0, total: timeline.preSeconds, lifted: false, struckN: 0, done: [], endAt: pile.stand, steps, crate: this.crateCell(pile), pile};
  }

  /** Command. The contact of a tidy trip's act: a gather picks up what lies at the feet; the stash puts every stack of the pack into the site crate. The drops the trip went for are let go of (claimed no more) at its end. */
  tidyContact(job, m, tr, role) {
    if (role === ROLE.gather) {
      const got = m.actor.pickUp();
      if (!got.ok) this.tally.retries++; // the drop was gone or out of range: the next tidy trip looks again
    } else if (role === ROLE.stash) {
      for (const s of m.actor.inv.slots.filter(Boolean)) {
        const key = items[s.id].key, put = m.actor.put(tr.crate, key, s.n);
        if (put.ok) { this.tally.verbs.put = (this.tally.verbs.put ?? 0) + 1; if (key === LADDER_ITEM) this.tally.ladders.stashed += s.n; } else this.refused(job, "the site crate is full", `${key}: ${put.why}`);
      }
      for (const d of tr.drops) this.claimed.delete(d);
    }
  }

  /**
   * Command. Starts trips for the free builders: every block that is left, not in a builder's hands, in armfuls (crewmath.js tripSize: as many as the pack holds). A builder who cannot take a trip and whom the day is about to take away walks back.
   */
  assign(crew, job) {
    const free = crew.members.filter(m => !m.trip && this.postOf(crew, m)); // a builder with no post now (the day let them go) takes no trip
    if (!free.length) return;
    const flying = crew.members.filter(m => m.trip).flatMap(m => m.trip.cells); // no pay caps the work: a builder takes every block that is left (the pack is the limit)
    let available = Infinity, queue = null;
    for (const m of free) {
      const tidy = this.tidyTrip(crew, job, m); // what was dug out is picked up and stowed in the crate before more blocks are fetched
      if (tidy) { m.trip = tidy; continue; }
      queue ??= this.queueOf(job, flying);
      const {go, chunk} = this.fittingTrip(crew, job, m, queue, tripSize(available, this.armfulMost(m, queue[0])));
      if (go) { m.trip = go; available -= chunk.length; queue = queue.filter(b => !chunk.includes(b)); flying.push(...chunk); }
      else if (!this.holdsPost(crew, m, this.backSeconds(crew, m, m.pos))) m.trip = this.backTrip(crew, m);
    }
  }

  /** Query. The ops of a job to be done next: what is left, not in a builder's hands, and not parked (refused, with no block changed around it since). @param {object} job @param {number[][]} flying - ops being carried */
  queueOf(job, flying) {
    const out = [];
    for (const b of job.remaining()) {
      if (flying.includes(b) || this.parked.has(b)) continue;
      if (!b[4] && itemKeyOfBlock(b[3]) === null) { this.park(job, b, "no item makes this block", BLOCKS[b[3]].name); continue; }
      out.push(b);
    }
    return out;
  }

  /** Command. A refused op is put aside: reported (once per reason), parked until a block changes within PARK_RADIUS of it (blockChanged), and moved to the end of an ordered job's list so the builders go on with the next one. @param {object} job @param {number[]} op @param {string} reason @param {string} detail */
  park(job, op, reason, detail, from = null) {
    const seen = this.seenReasons.get(op) ?? new Set(); // each block counts once for each reason; a try again that is refused for the same reason is a retry
    if (seen.has(reason)) this.tally.retries++; else { seen.add(reason); this.seenReasons.set(op, seen); this.refused(job, reason, `${detail} at ${op[0]},${op[1]},${op[2]}`); }
    this.parkedBy.set(op, job); this.parked.set(op, from ? [op, [from.x, from.y, from.z]] : [op]); // `from`: where the builder was when a way to the block was refused: a change near them can open it too
    job.defer?.(op);
  }

  /**
   * Command. A block of the world changed: the parked ops with a point (the block itself, or where the builder stood when no way led to it) within PARK_RADIUS of it (each axis) are let go, to be tried again.
   * @param {number} x @param {number} y @param {number} z
   * @example sitecrews.blockChanged(10, 40, 12) // a parked op at [12, 41, 9, id] is let go (2, 1, 3 blocks away); one at [30, 41, 9, id] stays
   */
  blockChanged(x, y, z) {
    for (const [op, points] of this.parked) if (points.some(p => Math.abs(p[0] - x) <= PARK_RADIUS && Math.abs(p[1] - y) <= PARK_RADIUS && Math.abs(p[2] - z) <= PARK_RADIUS)) { this.parked.delete(op); const job = this.parkedBy.get(op); this.parkedBy.delete(op); job?.undefer?.(op, (this.crews.get(job.key)?.members ?? []).filter(m => m.trip).flatMap(m => m.trip.cells)); }
  }

  /** Query. How many blocks a builder can carry for the next op: what their pack holds of its item by the game's inventory rules (crewstock.js roomFor); 1 for a block to take out or one no item makes (it is refused on the plan). */
  armfulMost(m, op) {
    const key = op && !op[4] ? itemKeyOfBlock(op[3]) : null;
    return key ? roomFor(m.actor.inv, key) : 1;
  }

  /**
   * Query. The largest armful this builder can carry there, set and still be back at the post before the schedule takes them away: of the run of ops the pack can hold (the same good, in list order), the
   * most blocks n whose trip (the walk to the crate, the take, the walks and the sets of the first n ops, the verbs' own times) plus the walk back is over inside the working window. A trip's time only grows with
   * n, so n is found by bisection. No n fits: no trip is made and `this.noTrip` says why for the job.
   * @param {object} crew @param {object} job @param {object} m @param {number[][]} queue - ops still to be laid and not in flight @param {number} size - most blocks (what the pack holds)
   * @returns {{go: object|null, chunk: number[][]}}
   */
  fittingTrip(crew, job, m, queue, size) {
    const whole = chunkOps(queue, size, goodOfOp), run = whole.length && !whole[0][4] ? fitting(m.actor.inv, whole) : whole;
    let planned = false; // some n could be planned (the rest are the player's rules refusing a block: planned in plan(), parked there)
    const tryN = n => { const chunk = run.slice(0, n); if (chunk.some(b => this.parked.has(b))) return null; /* a block the search just refused is not planned again for a longer armful */ const go = this.plan(job, m, chunk); planned ||= !!go; return go && this.holdsPost(crew, m, go.total + this.backSeconds(crew, m, go.endAt)) ? {go, chunk} : null; };
    let fit = null, lo = 0, hi = run.length; // lo: the most blocks known to fit; hi: the most that might
    while (lo < hi) { const mid = Math.ceil((lo + hi) / 2), got = tryN(mid); if (got) { fit = got; lo = mid; } else hi = mid - 1; }
    if (fit) this.noTrip.delete(job.key); else if (planned) this.noTrip.set(job.key, "no trip fits the working day: a block cannot be fetched, set and the walk back made before the schedule takes the builder from the post");
    return fit ?? {go: null, chunk: []};
  }

  /**
   * Query. A free builder's trip for an armful of ops (all to be set, or one to be taken out): the walk to the pile, the lift, the walk to the place and the sets one after the other; or, for a block to go, the walk to
   * it, the pull, the walk to the pile and the put-down.
   * @param {object} job @param {object} m @param {number[][]} chunk @returns {object} the trip (`endAt` is where it ends, [x, z])
   */
  plan(job, m, chunk) {
    const rt = this.rt, town = rt.plan.towns.find(t => t.id === job.townId), open = rt.avatars.openOf(town), pile = this.pileFor(job, chunk[0]), take = !!chunk[0][4], hexes = chunk.map(b => BLOCKS[b[3]].color);
    const face = b => [b[0] + 0.5, b[2] + 0.5], onPath = (a, b) => findPath(open, a, b) ?? [b];
    if (!pile) return null;
    let pre, stands, climb = null, ladder = null, viaFirst = null;
    if (take) {
      stands = [this.standFor(job, chunk[0])];
      if (!stands[0]) return null;
      const unit = stackProp([hexes[0]]);
      pre = [{at: stands[0], face: face(chunk[0]), act: "lift", dur: this.pullSeconds(m, chunk[0]), carry: null, role: ROLE.pull}, {at: pile.stand, face: pile.at, act: "lift", dur: CARRY_SECONDS, carry: unit, role: ROLE.stack}];
    } else {
      stands = []; let origin = {x: pile.stand[0], y: pile.y, z: pile.stand[1]}; const avoid = new Set(job.remaining().map(b => `${b[0]},${b[1]},${b[2]}`));
      const laid = new Map(); // the blocks this trip has set before (not in the world yet when it is planned): they stand in the line of sight and are faces to place against when the later blocks are set
      for (const [k, b] of chunk.entries()) { // a standing place for each block where the player's own placement rules let the builder set it (reach, sight, a face to place against), at any level a body can walk or climb to: none means the op is refused, parked, and the builders go on
        let {spot: s, why} = this.spotFor(job, b, origin, avoid, laid, (st, strict) => this.refusalAt(m, st, b, laid, strict));
        if (!s && k === 0) { // no walk reaches the block: a ladder up to a stand on what is built (one climb for the trip, from the first block)
          if (this.ladders.has(job.key)) return null; // a ladder of this job still stands: the next climb waits for it to come down
          const lack = this.ladderLack(pile);
          if (lack) { this.park(job, b, lack.replace(/\d+/g, "#"), lack, origin); return null; } // the crate cannot make a ladder: the roof waits for one, and the card says what is short
          climb = this.climbFor(job, m, b, origin, avoid, laid, this.overlay(laid));
          if (climb) { s = climb.S; origin = {x: climb.foot[0], y: climb.topY, z: climb.foot[1]}; }
        }
        if (!s) { this.park(job, b, why.replace(/-?\d+(\.\d+)?/g, "#"), `${BLOCKS[b[3]].name}: ${why}`, origin); return null; } // a later block that has no place is left for a shorter armful: it is the first block there
        stands.push(s); laid.set(`${b[0]},${b[1]},${b[2]}`, b[3]); origin = {x: s.at[0], y: s.y, z: s.at[1]};
      }
      let lead = [], tail = [];
      if (climb) {
        const down = findRoute(this.overlay(laid), origin, climb.G.at, {doorAt: rt.avatars.bodies.doorAt, goalY: climb.G.y});
        if (!down.complete) return null; // no way down from the work to where the ladder is taken down
        const arms = stackProp(hexes), foot = climb.foot, low = climb.rungs[0][1];
        lead = [...climb.rungs.map(r => ({at: climb.G.at, y: climb.G.y, face: [r[0] + 0.5, r[2] + 0.5], act: "set", dur: PLACE_SECONDS, carry: arms, role: ROLE.rung, rung: r})),
          {at: foot, y: low, face: foot, act: "set", dur: (climb.topY - low) / PLAYER.climb, carry: arms, role: ROLE.climb, climb: {y0: low, y1: climb.topY}}];
        tail = [...climb.rungs].reverse().map((r, i) => ({at: climb.G.at, y: climb.G.y, face: [r[0] + 0.5, r[2] + 0.5], act: "lift", dur: breakTime(BLOCKS[r[3]], m.actor.held).time, carry: null, role: ROLE.unrung, rung: r, ...(i === 0 && {via: down.points.map(p => [p[0], p[2]])})})); // via: the walk the body will make (the town's ground path knows nothing of a roof)
        viaFirst = climb.via;
        ladder = {cells: climb.rungs, G: climb.G, job: job.key};
      }
      pre = [{at: pile.stand, face: pile.at, act: "lift", dur: CARRY_SECONDS, carry: null, role: ROLE.fetch}, ...lead, ...chunk.map((b, k) => ({at: stands[k].at, y: stands[k].y, face: face(b), act: "set", dur: this.setSeconds(m, b), carry: stackProp(hexes.slice(k)), role: ROLE.set, k, ...(k === 0 && viaFirst && {via: viaFirst})})), ...tail];
    }
    const timeline = this.timelineOf({pre, loop: []}, m, onPath);
    const contacts = contactTimes(timeline);
    return {cells: chunk, take, hexes, timeline, contacts, nextContact: 0, t: 0, total: timeline.preSeconds, lifted: false, struckN: 0, done: chunk.map(() => false), good: pile.good, endAt: pre.at(-1).at, steps: pre, crate: this.crateCell(pile), pile, ladder, rungsDone: 0};
  }

  /**
   * Query. Why the player's rules refuse the builder setting `op` when standing at `stand`, judged from the stand and from four points ARRIVE blocks to each side of it (the body stops anywhere within ARRIVE of a stand, so the real eye is not the stand's): the first refusal, or null when every point is allowed.
   * @param {object} m - the builder @param {{at: number[], y: number}} stand @param {number[]} op @param {Map<string, number>} laid @param {boolean} [strict] - false: judge from the stand only @returns {string|null}
   */
  refusalAt(m, stand, op, laid, strict = true) {
    const [x, z] = stand.at;
    for (const [dx, dz] of strict ? [[0, 0], [ARRIVE, 0], [-ARRIVE, 0], [0, ARRIVE], [0, -ARRIVE]] : [[0, 0]]) {
      const why = this.refusalFrom(m, [x + dx, z + dz], stand.y, op, laid);
      if (why) return why;
    }
    return null;
  }

  /**
   * Query. Why the player's rules refuse the builder, standing at the point `at` (feet level `y`), setting the block of `op` into its cell, or null when they allow it. The judge is the actor layer's own (actor.js placeJob), run by a
   * probe actor at the stand with the blocks `laid` (set earlier in the same trip, not yet in the world) standing as well: the face to place against, the reach, the line of sight and the way a block lands (a log's
   * axis, a stair's side) are what a player gets. Bodies are not counted (a body in the way moves). A construct (a bed, a door) is judged by turning (turnFor).
   * @param {object} m - the builder @param {number[]} at - [x, z] @param {number} y @param {number[]} op - [x, y, z, id] @param {Map<string, number>} laid - "x,y,z" -> id @returns {string|null}
   */
  refusalFrom(m, at, y, op, laid) {
    const key = itemKeyOfBlock(op[3]), construct = originOf(op[3], op);
    if (!key) return null;
    const realm = this.realm(), world = Object.create(realm.world), pack = new Inventory();
    const own = (x, y, z) => x === op[0] && y === op[1] && z === op[2]; // what stands in its own cell is dug out first (strike), so the judge sees it empty
    world.getBlock = (x, y, z) => own(x, y, z) ? 0 : laid.get(`${x},${y},${z}`) ?? realm.world.getBlock(x, y, z);
    pack.add(ITEM[key], 1);
    const probe = new Actor({realm: {...realm, world, bodies: () => []}, body: {...m.mob.body, x: at[0], y, z: at[1]}, inventory: pack});
    if (construct) return this.turnFor(probe, op, construct).why; // a bed or a door: the builder turns until the manager's plan puts this part where it goes
    try { probe.placeJob({x: op[0], y: op[1], z: op[2]}, key, {id: op[3]}); return null; }
    catch (e) { if (!(e instanceof ActorRefusal)) throw e; return e.message; }
  }

  /**
   * Query. A standing place beside a block from where the player's rules let a builder touch it, nearest to where the builder comes from: a level a body can stand at (walk.js standLevels, the real collision boxes) on the ground
   * or a step or a floor just over it, whose eye has the block's nearest point within reach (REACH.survival less ARRIVE_SLACK) with no solid block in the line of sight (actor/reach.js), and that the body can walk to by a real route
   * (walk.js findRoute over the blocks as they are now, doors opened). Null when there is none (the block is too high, or too far in): the block needs scaffolding.
   * @param {object} job @param {number[]} op - [x, y, z, id] @param {{x: number, y: number, z: number}} origin - feet of where the builder comes from @param {Set<string>} [avoid] - "x,y,z" of the cells blocks are still to fill
   * @param {Map<string, number>} [laid] - blocks set earlier in the same trip ("x,y,z" -> id) @param {(spot: object, strict: boolean) => string|null} [judge] - the reason a stand is refused, or null (strict: judge from the whole ARRIVE disc, see refusalAt)
   * @returns {{spot: {at: number[], y: number}|null, why: string|null}} at: [x, z] cell centre; y: feet level; why: the reason when there is no spot
   */
  spotFor(job, op, origin, avoid = new Set(), laid = new Map(), judge = () => null) {
    const rt = this.rt, town = rt.plan.towns.find(t => t.id === job.townId), up = origin.y > standLevel(town, rt.ground, origin.x, origin.z) + 1 + HOP_RISE + HOP_MARGIN; // a builder up on what is built may work from there too
    const lw = this.overlay(laid), found = this.standCandidates(job, op, origin, avoid, lw, up ? "both" : "ground");
    let why = found.length ? null : "no place to stand within reach of the block"; // the last reason a stand in reach was refused (the player's placement judge), or none in reach at all
    for (const strict of [true, false]) { // first a stand from which the block can be set even if the body stops up to ARRIVE off it; failing that, one that works from the stand itself
      for (const s of found) {
        const refused = judge(s, strict);
        if (refused) { why = refused; continue; }
        if (this.walkable(up ? lw : this.g.world, origin, s, !laid.size, up ? s.y : undefined)) return {spot: s, why: null};
        why = "no route to a place to stand";
      }
    }
    return {spot: null, why};
  }

  /** Query. The world as it will be when the blocks `laid` (set earlier in a trip, "x,y,z" -> id) are in it: a body stands on them and sees past them. @param {Map<string, number>} laid @returns {object} a world whose getBlock shows them */
  overlay(laid) {
    const w = this.g.world, lw = Object.create(w);
    lw.getBlock = (x, y, z) => laid.get(`${x},${y},${z}`) ?? w.getBlock(x, y, z);
    return lw;
  }

  /**
   * Query (kept by the bodies' route version: the blocks the search saw have not changed). Whether the body can walk from `origin` to the stand `s` at its level (walk.js findRoute with goalY) over the world `lw`.
   * The unreachable answers are the costly ones (a search over the whole window), so a stand asked again while no block has changed is not searched again (`memo`: false when `lw` differs from the real world).
   * @param {object} lw @param {{x: number, y: number, z: number}} origin @param {{at: number[], y: number}} s @param {boolean} memo @returns {boolean}
   */
  walkable(lw, origin, s, memo, goalY) {
    const version = this.rt.avatars.bodies.routeCache.version, key = `${Math.floor(origin.x)},${origin.y},${Math.floor(origin.z)}>${s.at},${goalY}`;
    if (this.walkMemo?.version !== version) this.walkMemo = {version, answers: new Map()};
    if (memo && this.walkMemo.answers.has(key)) return this.walkMemo.answers.get(key);
    const ok = findRoute(lw, origin, s.at, {doorAt: this.rt.avatars.bodies.doorAt, goalY}).complete;
    if (memo) this.walkMemo.answers.set(key, ok);
    return ok;
  }

  /**
   * Query. Every place a builder could stand to touch the block `op`, at any level (the ground, a floor, a roof row already laid): the levels a body can stand at (walk.js standLevels, over the world `lw`) in the cells round the block whose eye
   * has the block's nearest point within reach (REACH.survival less ARRIVE_SLACK) with no solid block in the line of sight (actor/reach.js). Cells a block of this work is still to fill are left out. Nearest to where the builder comes from first
   * (a block of height counts twice a block of distance: the body that stays low walks the least).
   * @param {number[]} op - [x, y, z, id] @param {{x: number, y: number, z: number}} origin @param {Set<string>} avoid @param {object} lw - overlay() @returns {Array<{at: number[], y: number, d: number}>}
   */
  standCandidates(job, op, origin, avoid, lw, mode) {
    const rt = this.rt, town = rt.plan.towns.find(t => t.id === job.townId), range = REACH.survival - ARRIVE_SLACK, span = Math.ceil(range), cell = {x: op[0], y: op[1], z: op[2]}, found = [];
    for (let dz = -span; dz <= span; dz++) for (let dx = -span; dx <= span; dx++) {
      const x = op[0] + dx, z = op[2] + dz, ground = standLevel(town, rt.ground, x, z) + 1;
      if (!dx && !dz) continue;
      const levels = [...mode === "high" ? [] : standLevels(lw, x, z, ground - 1, ground + HOP_RISE), ...mode === "ground" ? [] : standLevels(lw, x, z, Math.max(ground + HOP_RISE + HOP_MARGIN, op[1] - span - 1), op[1] + HOP_RISE).filter(y => skyClear(lw, x, y, z))]; // the ground and what is a step over it; and the high levels (a roof row laid, a ridge): feet from a whole reach under the block (the eye is 1.6 above them) to a hop over it, in the open air (never a room under a roof)
      for (const y of levels) {
        if (avoid.has(`${x},${Math.floor(y)},${z}`) || avoid.has(`${x},${Math.floor(y) + 1},${z}`)) continue; // a cell a block of this work is still to fill: the builder would be walled in or in the way
        const eye = eyeOf({x: x + 0.5, y, z: z + 0.5}), seen = nearestPoint(cell, eye);
        if (distance(eye, seen) <= range && !blockedBetween((bx, by, bz) => lw.getBlock(bx, by, bz), eye, seen, [cell])) found.push({at: [x + 0.5, z + 0.5], y, d: Math.hypot(x + 0.5 - origin.x, z + 0.5 - origin.z) + (mode === "ground" ? 0 : 2 * Math.abs(y - origin.y))});
      }
    }
    return found.sort((a, b) => a.d - b.d);
  }

  /**
   * Query. A ladder that gets a builder up to a place to stand where `op` can be set, when no walk does: for a top stand in reach of the block that the placement judge allows, a ladder site against a wall (ladder.js ladderSites), a ground stand
   * from which every rung can be put up with the player's rules (the top rung is the far one) and that the body can walk to from `origin`, and a walk from the top of the ladder to the top stand. Nearest first. Null when there is none.
   * @param {object} job @param {object} m @param {number[]} op @param {{x: number, y: number, z: number}} origin @param {Set<string>} avoid @param {Map<string, number>} laid @param {object} lw - overlay(laid)
   * @returns {{S: {at: number[], y: number}, rungs: number[][], G: {at: number[], y: number}, foot: number[], topY: number}|null} rungs: [x, y, z, id] from the lowest up; foot: [x, z] cell centre; topY: feet at the top of the ladder
   */
  climbFor(job, m, op, origin, avoid, laid, lw) {
    const rt = this.rt, town = rt.plan.towns.find(t => t.id === job.townId), doorAt = rt.avatars.bodies.doorAt, span = Math.ceil(REACH.survival - ARRIVE_SLACK), tops = this.standCandidates(job, op, origin, avoid, lw, "high");
    const groundAt = (x, z) => { const y = standLevel(town, rt.ground, x, z) + 1, levels = standLevels(lw, x, z, y - 1, y + HOP_RISE); return levels.length ? Math.floor(levels[0]) : null; };
    for (const strict of [true, false]) for (const S of tops) {
      if (this.refusalAt(m, S, op, laid, strict)) continue;
      for (const site of ladderSites(lw, S, {span, groundAt, avoid, sky: skyClear})) {
        const foot = [site.x + 0.5, site.z + 0.5], topY = site.c + 1;
        const up = findRoute(lw, {x: foot[0], y: topY, z: foot[1]}, S.at, {doorAt, goalY: S.y});
        if (!up.complete) continue; // the body steps off the top of the ladder onto the stand
        const rungs = Array.from({length: site.c - site.g + 1}, (_, i) => [site.x, site.g + i, site.z, site.id]), G = this.rungStand(m, site, rungs, origin, lw, laid, strict);
        if (G) return {S, rungs, G, foot, topY, via: up.points.map(p => [p[0], p[2]])};
      }
    }
    return null;
  }

  /**
   * Query. The ground stand from which a builder puts all the rungs of a ladder up (the player's rules for each, the top rung judged first: it is the far one) and that the body can walk to from `origin`: a cell within RUNG_STAND_SPAN of the foot, not the foot itself (the rungs stand in it), nearest the foot first.
   * @param {object} m @param {{x: number, z: number, g: number}} site @param {number[][]} rungs @param {{x: number, y: number, z: number}} origin @param {object} lw @param {Map<string, number>} laid @param {boolean} strict @returns {{at: number[], y: number}|null}
   */
  rungStand(m, site, rungs, origin, lw, laid, strict) {
    const found = [], top = rungs.at(-1);
    for (let dz = -RUNG_STAND_SPAN; dz <= RUNG_STAND_SPAN; dz++) for (let dx = -RUNG_STAND_SPAN; dx <= RUNG_STAND_SPAN; dx++) {
      if (!dx && !dz) continue;
      const x = site.x + dx, z = site.z + dz, level = standLevels(lw, x, z, site.g - 1, site.g + HOP_RISE + HOP_MARGIN).at(0);
      if (level !== undefined) found.push({at: [x + 0.5, z + 0.5], y: level, d: Math.hypot(dx, dz)});
    }
    for (const s of found.sort((a, b) => a.d - b.d)) {
      if ([top, ...rungs].some(r => this.refusalAt(m, s, r, laid, strict))) continue;
      if (this.walkable(lw, origin, s, !laid.size, s.y)) return s;
    }
    return null;
  }

  /**
   * Command. One builder for one sub-step of `h` game seconds: the body is moved toward where the trip says the builder is (bodies.js: it walks real blocks, it does not jump), and when it is near enough the
   * trip's clock runs on (walk, lift, walk with the armful, set; or walk, pull, walk, put down), with the contact of each act taken when the clock reaches it. A block to set is off the pile from the lift and
   * in the world on the hammer's blow; a block to go is out of the world when it is pulled. An ordered job's op waits (the pose held) until the ops ahead of it are done.
   */
  advance(crew, job, m, h) {
    const tr = m.trip;
    const spent = key => { this.tally.seconds[key] += h; }; // where the builder's day goes (builder-game-seconds): walk (the body moves), stalled (the trip clock waits for a body that is not moving: no route, a wall, a door), carry (take from the crate, put in it, pick up), place, break (a block taken out), wait (for the body, for the ordered turn), idle (no trip)
    if (m.moving) this.tally.walkSeconds += h; else if (!tr) this.tally.idleSeconds += h;
    if (!tr) { spent("idle"); this.follow(crew, m, {x: m.pos[0], z: m.pos[1], dx: m.face[0], dz: m.face[1], moving: false}, h); return; }
    const r = roundAt(tr.timeline, tr.t), lag = this.follow(crew, m, r, h);
    if (lag > (r.moving ? TRAIL : ARRIVE)) { m.state = m.moving ? null : "stalled"; spent(m.moving ? "walk" : "stalled"); if (m.bodyOut?.stuck) { this.reportStuck(job, m, r); if (!tr.back && !tr.tidy) this.abandon(crew, job, m, tr, "no way through to where the block goes", `the body is at ${m.mob.body.x.toFixed(1)},${m.mob.body.z.toFixed(1)}`, true); else this.giveUpTrip(crew, m); } return; } // the body has not got there: the trip's clock waits for it, by the body's own route; when bodies.js says the body is stuck (no route, no progress) the builder says so and gives the trip up (the blocks are put aside), as a person would; a door or a body in the way ends by itself, the clock waits
    m.state = null;
    const next = tr.t + h, r2 = roundAt(tr.timeline, next);
    while (!tr.back && tr.nextContact < tr.contacts.length && tr.contacts[tr.nextContact].t <= next) { // the contacts of every act the clock crosses are taken, in order, none skipped (a set shortened to a frame is shorter than a sub-step)
      if (!this.contact(crew, job, m, tr, roundAt(tr.timeline, tr.contacts[tr.nextContact].t + CONTACT_EPS))) { m.state = "wait"; spent("wait"); if (this.deadlocked(crew, job, m)) this.giveUpTrip(crew, m); return; } // an ordered job's turn has not come: hold the pose while the builder who has the block ahead sets it
      tr.nextContact++;
    }
    tr.t = next; spent(SPENT_BY_ROLE[r.step?.role] ?? "walk");
    if (tr.t >= tr.total) { m.pos = [r2.x, r2.z]; m.trip = null; }
  }

  /**
   * Command. The body of a builder for a sub-step: toward the point the trip has them at. Sets the creature's body (bodies.js step: physics, collision, doors) and remembers how it faces and whether it walks.
   * @param {{x: number, z: number, dx: number, dz: number, moving: boolean}} r - the intent @returns {number} blocks the body is from the intent after the step
   */
  follow(crew, m, r, h) {
    const rt = this.rt, b = m.mob.body, was = [b.x, b.z], step = r.step, floorY = step?.y ?? standLevel(crew.town, rt.ground, r.x, r.z) + 1;
    const climb = step?.climb && {x: step.at[0], z: step.at[1], y0: step.climb.y0, y1: step.climb.y1, u: r.moving ? 0 : Math.min(1, r.t / step.dur)}; // a step on a ladder: the body rides it (bodies.js climb) as far as the trip's clock has gone
    const out = rt.avatars.bodies.step(m.entry, {...r, doing: "works", goalY: m.trip?.ladder ? step?.y : undefined, climb: climb ?? null}, h, paceOf(m.person), ROUND_WALK_SPEED, false, floorY); // goalY: the level of the stand, so a stand on a roof is not the floor of the room under it
    this.tally.walkMetres += Math.hypot(b.x - was[0], b.z - was[1]); // the metres the body really covered (not the route's length, not seconds times a speed)
    m.bodyOut = out;
    if (h > 0) { m.face = [out.dx, out.dz]; m.moving = out.moving; }
    return Math.hypot(out.x - r.x, out.z - r.z);
  }

  /**
   * Command. The contact of the act the clock has reached, once: the lift takes the armful off the pile (and the hammer), the pull takes a block out of the world, the hammer's blow sets a block, the put-down
   * ends a take. Returns false when it has to wait (an ordered job's turn has not come), true otherwise.
   * @returns {boolean}
   */
  contact(crew, job, m, tr, r) {
    const step = r.step, role = step?.role, over = step && r.t >= step.dur - 2 * CONTACT_EPS; // the verb is done when its time is up
    if (role === ROLE.climb) { const c = step.climb; this.rt.avatars.bodies.climb(m.entry, {}, {climb: {x: step.at[0], z: step.at[1], y0: c.y0, y1: c.y1, u: 1}, dx: 0, dz: 0}); return true; } // the ride is over: the body's own climb (bodies.js) puts it at the top (its last frame of the ride was a sub-step short of it)
    if (role === ROLE.rung) { this.placeRung(crew, job, m, tr, step); return true; } // the rungs of a ladder keep no order of the job
    if (role === ROLE.unrung) { this.takeRung(job, m, tr, step); return true; }
    if (tr.tidy) { this.tidyContact(job, m, tr, role); return true; } // a tidy trip's contacts have no order to keep
    if (role === ROLE.fetch && !tr.lifted && over) {
      if (!this.fetch(crew, job, m, tr)) return false;
      tr.lifted = true; this.tally.trips++; this.tally.carried += tr.cells.length;
      if (!m.hasHammer) { m.hasHammer = true; crew.hammer.visible = false; }
      this.onContact?.({kind: "lift", person: m.person, job, trip: tr});
    } else if (role === ROLE.pull && !tr.lifted && over) {
      if (!job.canPut(tr.cells[0])) return false;
      this.pull(job, tr);
    } else if (role === ROLE.stack && over && !tr.done[0]) { tr.done[0] = true; tr.struckN = 1; this.onContact?.({kind: "put", person: m.person, job, trip: tr}); }
    else if (role === ROLE.set && !tr.done[step.k] && over) {
      const cell = tr.cells[step.k];
      if (job.ordered && job.indexOf(cell) < job.placed()) { tr.done[step.k] = true; tr.struckN = step.k + 1; } // something else laid it already (the player put it back, a bed's other half): nothing to set
      else if (!job.canPut(cell)) return false;
      else this.strike(job, m, tr, step.k);
    }
    return true;
  }

  /**
   * Command. A rung of the trip's ladder is put up with the player's verb (a wall to hang on, reach, sight). The first rung records the ladder as standing for the job (`this.ladders`: it must come down). A refused rung gives the trip up (the ops of its armful are parked with the reason).
   * @param {object} crew @param {object} job @param {object} m @param {object} tr @param {{rung: number[]}} step - rung: [x, y, z, id]
   */
  placeRung(crew, job, m, tr, step) {
    const [x, y, z, id] = step.rung, rec = m.actor.placeBlock([x, y, z], LADDER_ITEM, {id});
    if (!rec.ok) { this.abandon(crew, job, m, tr, rec.why.replace(/-?\d+(\.\d+)?/g, "#"), `ladder rung at ${x},${y},${z}: ${rec.why}`); return; }
    this.tally.ladders.set++; this.tally.ladders.cells.add(`${x},${y},${z}`);
    this.ladders.set(job.key, tr.ladder);
  }

  /**
   * Command. A rung of a standing ladder is broken from the ground with the player's verb; what it drops is the job's spoil (tidyTrip picks it up and puts it in the crate). The ladder is no more for the job when no rung stands.
   * @param {object} job @param {object} m @param {object} tr @param {{rung: number[]}} step - rung: [x, y, z, id]
   */
  takeRung(job, m, tr, step) {
    const [x, y, z, id] = step.rung, world = this.g.world;
    if (world.getBlock(x, y, z) === id) {
      const dug = this.breakCell(job, m, [x, y, z]);
      if (!dug.ok) { if (tr.ladder) tr.ladder.unsee = true; this.refused(job, "a rung could not be taken down", `${x},${y},${z}: ${dug.why}`); return; }
      this.tally.ladders.broken++;
    }
    const rec = tr.ladder;
    if (rec && this.ladders.get(job.key) === rec && !rec.cells.some(([cx, cy, cz, cid]) => world.getBlock(cx, cy, cz) === cid)) this.ladders.delete(job.key);
  }

  /**
   * Command. The builder breaks the block at a cell with the player's verb: the drops lying near are picked up first, and the drops this break made are the job's spoil (`this.spoil`).
   * @param {object} job @param {object} m @param {number[]} cell - [x, y, z] @returns {{ok: boolean, why?: string}} the verb's record
   */
  breakCell(job, m, cell) {
    const drops = this.realm().drops.list, before = new Map(drops.map(d => [d, d.stack.n]));
    m.actor.pickUp(); // pick up as you go: what an earlier dig dropped by the builder's feet goes into the pack now (nothing lying near: a record, not an error)
    const dug = m.actor.breakBlock(cell);
    if (!dug.ok) return dug;
    this.tally.verbs.break++;
    const own = this.spoil.get(job.key) ?? this.spoil.set(job.key, new Set()).get(job.key);
    for (const d of drops) if (before.get(d) !== d.stack.n && !own.has(d)) { own.add(d); this.tally.spoilMade++; } // the drops this dig made (a new drop, or a heap it was added to): they are the builder's to pick up and stow (tidyTrip), wherever they flew
    return dug;
  }

  /** Command. A builder whose body is stuck (bodies.js: no route, or no progress along one) says so once (console line and `tally.refusals`), with the body's reason, where they stand and where they want to be. @param {object} r - roundAt result (where the trip wants them) */
  reportStuck(job, m, r) {
    if (this.warned.has(m.person.id)) return;
    this.warned.add(m.person.id);
    const b = m.mob.body, reason = m.bodyOut.stuckReason;
    this.tally.refusals[reason] = (this.tally.refusals[reason] ?? 0) + 1;
    console.warn(`frontier crew: ${m.person.name} is stuck (${reason}): the body is at ${b.x.toFixed(1)},${b.y.toFixed(1)},${b.z.toFixed(1)}, the trip of ${job.key} wants ${r.x.toFixed(1)},${r.z.toFixed(1)}`);
  }

  /**
   * Command. Counts for readers that run without drawing (tests, measurements): `tally.laidByDay[day][personId]` blocks set by hands, `tally.laidByBuilder[personId]`, `tally.walkSeconds` and
   * `tally.idleSeconds` (builder-game-seconds walking; standing at the post with no trip), and `tally.hauled` (blocks carried from the town stack to a site pile: 0, the haul is not animated, the project's
   * materials are taken out of the town store by the sim when it reserves them). @param {object} m - the builder @param {number} blocks
   */
  count(m, blocks) {
    const day = Math.floor(this.rt.clock), t = this.tally, id = m.person.id;
    (t.laidByDay[day] ??= {})[id] = (t.laidByDay[day][id] ?? 0) + blocks;
    t.laidByBuilder[id] = (t.laidByBuilder[id] ?? 0) + blocks;
  }

  /** Command. THE ONE PLACE a builder's block goes into the world: the job puts it (works.js / mend.js). When the shared player/villager placement layer lands (placeBlock: reach, a face to place against, an inventory), this is the one line to change. @param {object} job @param {number[]} op - [x, y, z, id] */
  setBlock(job, op) { job.put(op); }

  /**
   * Command. THE ONE PLACE a builder's block comes out of the world. NOT YET A VERB: the removal of a block (a house changed, a damaged block) still goes through the job (`tally.painted` counts them: target 0);
   * breakBlock with a real tool, the drops picked up and carried to the crate, is the repairs and changes step (interface.txt). @param {object} job @param {number[]} op
   */
  takeBlock(job, op) { job.put(op); this.tally.painted++; }

  /**
   * Command. The builder's pack is filled for the trip from the pile's crate with the game's take verb (a real item for every block of the armful). A crate that holds less than the armful (it was stocked only as far as
   * its 27 slots allow, or another builder took it) is topped up from the project's reserved materials and tried again; still short is a refusal: the trip is given up and its blocks are put aside.
   * @returns {boolean} whether the pack holds the armful
   */
  fetch(crew, job, m, tr) {
    const need = needOf(tr.cells).need;
    if (tr.ladder) {
      const made = this.makeLadders(job, m, tr, tr.ladder.cells.length);
      if (!made.ok) { this.abandon(crew, job, m, tr, made.why.replace(/\d+/g, "#"), made.why); return false; }
      const rest = tr.ladder.cells.length - m.actor.count(LADDER_ITEM);
      if (rest > 0) need.set(LADDER_ITEM, rest);
    }
    for (const [key, n] of need) {
      let got = m.actor.take(tr.crate, key, n);
      if (got.ok) this.tally.verbs.take++;
      if (!got.ok || (got.produced[key] ?? 0) < n) {
        this.restockCrate(job, tr.pile, job.remaining());
        const more = m.actor.take(tr.crate, key, n - (m.actor.count(key) || 0));
        if (more.ok) this.tally.verbs.take++;
        if (m.actor.count(key) < n) { this.abandon(crew, job, m, tr, `the crate holds too little ${key}`, got.ok ? "short" : got.why); return false; }
      }
    }
    if (tr.ladder) this.tally.ladders.taken += tr.ladder.cells.length;
    return true;
  }

  /**
   * Command. The builder has `n` ladders for the trip, made as the player makes them from what the site crate holds (items.js recipes: ladder from sticks at a bench, sticks from planks by hand; a bench within reach, else a workbench made
   * from planks, set on a free cell by the body and broken again after the ladders are made, its item back in the crate with the rest of the pack). Ladders the crate already holds count first. Nothing is conjured: when the crate lacks
   * the planks or sticks, or no cell is free for a bench, the answer says what is short and the roof waits. Mutates the crate, the pack, the world (the bench) and `tally.ladders` (made, bench).
   * @param {object} job @param {object} m @param {object} tr @param {number} n - ladders the trip needs @returns {{ok: boolean, why?: string}}
   */
  makeLadders(job, m, tr, n) {
    const a = m.actor, crate = inventoryOver(this.realm().containers.get(`${tr.crate.x},${tr.crate.y},${tr.crate.z}`)), world = this.g.world;
    const short = n - crate.count(LADDER_ITEM) - a.count(LADDER_ITEM);
    if (short <= 0) return {ok: true};
    const ladder = recipes.find(r => r.out === LADDER_ITEM), stick = recipes.find(r => r.out === "stick"), bench = recipes.find(r => r.out === "workbench");
    const crafts = Math.ceil(short / ladder.n), sticksNeed = crafts * ladder.in[0][1];
    const need = (spec, n) => { // what the pack still lacks of a spec, taken from the crate as far as it holds
      const lack = n - a.count(spec);
      if (lack > 0) { const got = a.take(tr.crate, spec, Math.min(lack, crate.count(spec))); if (got.ok) this.tally.verbs.take++; }
      return Math.max(0, n - a.count(spec));
    };
    const sticksLack = need("stick", sticksNeed), stickCrafts = Math.ceil(sticksLack / stick.n), planksForSticks = stickCrafts * stick.in[0][1];
    const hasBench = stationsNear((x, y, z) => world.getBlock(x, y, z), [a.body.x, a.body.y, a.body.z]).has(ladder.station), benchAt = hasBench ? null : this.benchCell(a.body);
    if (!hasBench && !benchAt) return {ok: false, why: "no ladder to be had: no bench within reach of the crate and no free cell beside it to set one"};
    const planksNeed = planksForSticks + (hasBench ? 0 : bench.in[0][1]), planksLack = need("#plank", planksNeed);
    if (planksLack > 0) return {ok: false, why: `no ladder to be had: ${crafts} craft${crafts > 1 ? "s" : ""} of ladders need ${sticksNeed} sticks${hasBench ? "" : " and a workbench"}, which need ${planksNeed} planks; the crate holds ${a.count("#plank")}`};
    for (let i = 0; i < stickCrafts; i++) a.craft(stick);
    let set = null;
    if (benchAt) {
      a.craft(bench);
      const rec = a.placeBlock(benchAt, bench.out);
      if (!rec.ok) return {ok: false, why: `no ladder to be had: the workbench could not be set (${rec.why})`};
      set = benchAt; this.tally.ladders.bench++;
    }
    for (let i = 0; i < crafts; i++) { const made = a.craft(ladder); if (!made.ok) return {ok: false, why: `no ladder to be had: ${made.why}`}; }
    this.tally.ladders.made += crafts * ladder.n;
    if (set) { this.breakCell(job, m, set); a.pickUp(); }
    return {ok: true};
  }

  /**
   * Query. Whether a pile's crate can give a builder one ladder, as makeLadders would make it (a ladder in the crate, or sticks, or planks for the sticks and, with no bench within reach of the crate, for a workbench): null when it can,
   * else the words for what is short. Nothing is taken or made.
   * @param {object} pile @returns {string|null}
   * @example this.ladderLack(pile) // "no ladder to be had: the crate holds 1 plank, 8 are needed (sticks for a ladder, and a workbench)"
   */
  ladderLack(pile) {
    const c = this.crateCell(pile), crate = inventoryOver(this.realm().containers.get(`${c.x},${c.y},${c.z}`)), ladder = recipes.find(r => r.out === LADDER_ITEM), stick = recipes.find(r => r.out === "stick"), bench = recipes.find(r => r.out === "workbench");
    if (crate.count(LADDER_ITEM) > 0) return null;
    const sticksLack = Math.max(0, ladder.in[0][1] - crate.count("stick")), benchNear = stationsNear((x, y, z) => this.g.world.getBlock(x, y, z), [c.x, c.y, c.z]).has(ladder.station);
    const planks = Math.ceil(sticksLack / stick.n) * stick.in[0][1] + (benchNear ? 0 : bench.in[0][1]), have = crate.count("#plank");
    return have >= planks ? null : `no ladder to be had: the crate holds ${have} plank${have === 1 ? "" : "s"}, ${planks} are needed (${sticksLack ? "sticks for a ladder" : ""}${sticksLack && !benchNear ? ", and " : ""}${benchNear ? "" : "a workbench"})`;
  }

  /**
   * Query. A free ground cell beside a body for a bench: air with a block under it, one of the four sides of the body's cell.
   * @param {{x: number, y: number, z: number}} b - body feet @returns {number[]|null} [x, y, z], or null when no side is free
   * @example this.benchCell({x: 5.5, y: 40, z: 5.5}) // [6, 40, 5] when that cell is air over a block
   */
  benchCell(b) {
    const world = this.g.world, x = Math.floor(b.x), y = Math.floor(b.y + EPS_FEET), z = Math.floor(b.z);
    return FACING_SIDES.map(([dx, dz]) => [x + dx, y, z + dz]).find(([cx, cy, cz]) => world.getBlock(cx, cy, cz) === 0 && world.getBlock(cx, cy - 1, cz) !== 0) ?? null;
  }

  /** Command. A trip that cannot go on (refused at the crate): what the builder carries goes back, the blocks of the armful are put aside, the builder is free. @param {string} reason @param {string} detail */
  abandon(crew, job, m, tr, reason, detail, onlyNext = false) {
    this.stow(crew, m);
    for (const op of onlyNext ? [tr.cells.find((_, k) => !tr.done[k]) ?? tr.cells[0]] : tr.cells) this.park(job, op, reason, detail, m.mob.body); // onlyNext: the block the body was going to set is the one with no way to it; the rest of the armful go back to the queue and get their own stands
    m.trip = null; m.pos = [m.mob.body.x, m.mob.body.z];
  }

  /** Command. The block comes out of the world and is in the arms; a quiet tap. */
  pull(job, tr) {
    const [x, y, z] = tr.cells[0];
    tr.lifted = true;
    this.takeBlock(job, tr.cells[0]);
    this.g.sound("hammer_tap", x + 0.5, y + 0.5, z + 0.5, {volume: PULL_VOLUME});
    this.onContact?.({kind: "pull", job, trip: tr});
  }

  /**
   * Command. Turns an actor the four ways (and, for a door, clicks left, centre or right of the face: the hinge follows the click) until the manager's plan puts the part `op` of a construct (a bed, a door) in its
   * cell: the player turns to the way the piece must lie (actor.js resolveConstruct). Leaves the actor facing the way that works, with the click side that works (`yaw`, `hingeSide` are mutated; unchanged when none works).
   * @param {object} actor @param {number[]} op - [x, y, z, id] @param {{kind: string, origin: number[]}} construct - crewstock.js originOf @returns {{why: string|null}} why: null when a way works, else the refusal met
   */
  turnFor(actor, op, {kind, origin}) {
    try {
      const {yaw, side} = actor.resolveConstruct(kind, {x: origin[0], y: origin[1], z: origin[2]}, {wanted: op[3]});
      Object.assign(actor, {yaw, hingeSide: side});
      return {why: null};
    } catch (e) { if (!(e instanceof ActorRefusal)) throw e; return {why: `no way to turn that places ${kind} as the plan has it: ${e.message}`}; }
  }

  /**
   * Command. Places a bed, a door or another construct for one of its parts: the builder turns (turnFor) until the plan puts this part's block in this cell, then places the construct's item from its origin cell with the player's verb. Parks the op with the reason when no way works
   * @param {object} job @param {object} m - the builder @param {number[]} op @param {{kind: string, origin: number[]}} construct - crewstock.js originOf @returns {boolean} whether it stands now
   */
  placeConstruct(job, m, op, construct) {
    const [x, y, z, id] = op, key = itemKeyOfBlock(id), turned = this.turnFor(m.actor, op, construct);
    if (turned.why) { this.park(job, op, `no way to turn that places ${construct.kind} as the plan has it`, `${BLOCKS[id].name} at ${x},${y},${z}: ${turned.why}`); return false; }
    const rec = m.actor.placeBlock(construct.origin, key);
    if (rec.ok) return true;
    this.park(job, op, rec.why.replace(/-?\d+(\.\d+)?/g, "#"), `${BLOCKS[id].name}: ${rec.why}`, m.mob.body);
    return false;
  }

  /**
   * Command. Sets the block of an op (see `placeConstruct` for a bed or a door): the player's dig if something stands there, the pick-up, the place verb.
   */
  strike(job, m, tr, k) {
    const op = tr.cells[k], [x, y, z, id] = op;
    tr.done[k] = true; tr.struckN = k + 1;
    const here = this.g.world.getBlock(x, y, z), construct = originOf(id, op);
    if (construct) { // a bed, a door, a wardrobe: one item placed once from one cell fills every part (the multiblock manager); a part that is already there was filled by the placement of its neighbour
      if (here === id) { job.put(op, true); return; }
      if (!this.placeConstruct(job, m, op, construct)) return;
      job.put(op, true); this.count(m, 1); this.tally.verbs.place++; this.placedInFrame++;
      this.onContact?.({kind: "set", person: m.person, job, trip: tr, cell: op});
      return;
    }
    if (here !== id && here !== 0 && !(BLOCKS[here].replaceable && !BLOCKS[here].liquid)) { // another block stands where this one goes (the ground a floor replaces): the player digs it out first (what it drops is picked up below)
      const dug = this.breakCell(job, m, [x, y, z]);
      if (!dug.ok) { this.park(job, op, dug.why.replace(/-?\d+(\.\d+)?/g, "#"), `${BLOCKS[here].name} in the way: ${dug.why}`, m.mob.body); return; }
    }
    m.actor.pickUp(); // what a dug block dropped, or lies at the builder's feet, goes into the pack (nothing lying near: a record, not an error)
    const rec = m.actor.placeBlock([x, y, z], itemKeyOfBlock(id), {id}); // the player's verb: a face to place against, reach, sight, nothing in the way; the item leaves the pack
    if (!rec.ok) { this.park(job, op, rec.why.replace(/-?\d+(\.\d+)?/g, "#"), `${BLOCKS[id].name}: ${rec.why}`, m.mob.body); return; }
    job.put(op, true); this.count(m, 1); this.tally.verbs.place++; this.placedInFrame++;
    if (m.mob.body.y > standLevel(this.rt.plan.towns.find(t => t.id === job.townId), this.rt.ground, m.mob.body.x, m.mob.body.z) + 1 + HOP_RISE + HOP_MARGIN) this.tally.ladders.fromTop++; // set from up on what is built (reached by the ladder and a walk), the player's verb having judged the reach
    this.g.sound("hammer_tap", x + 0.5, y + 0.5, z + 0.5, {volume: 0.6});
    this.g.particles.burst([x + 0.5, y + 0.5, z + 0.5], [0.9, 0.85, 0.7], 6, 2, 0.05, 0.4, 6);
    this.onContact?.({kind: "set", person: m.person, job, trip: tr, cell: op});
  }

  /**
   * Command. One builder as the frame ends: faces the way the body went, walks or stands, shows the pose of the act the trip is in (lift, set, the carry of the armful) and the words for it. The pose is played over the verb's own time, so its contact (the hammer's blow, the hands at the crate) falls at the verb's end (poseTime).
   */
  present(crew, job, m, game) {
    const mob = m.mob, acts = this.rt.avatars.acts, tr = m.trip, r = tr ? roundAt(tr.timeline, tr.t) : null, role = r?.step?.role;
    mob.yaw = Math.atan2(-m.face[0], -m.face[1]); mob.state = m.moving ? "wander" : "idle"; mob.body.vx = mob.body.vz = 0;
    mob.doing = this.words(tr, r, m.state);
    this.g.mobs.animate(mob, game);
    const held = tr?.lifted && tr.struckN < tr.cells.length ? (tr.take ? stackProp([tr.hexes[0]]) : stackProp(tr.hexes.slice(tr.struckN))) : null;
    if (role === ROLE.set) acts.pose(mob, "set", poseTime(r.t, r.step.dur, SET_CONTACT * SET_SECONDS));
    else if (role) acts.pose(mob, "lift", poseTime(r.t, r.step.dur, LIFT_SECONDS / 2));
    else if (held && r?.moving) acts.holdCarry(mob, {prop: held}); else if (mob.posedAct) acts.unpose(mob);
    this.showArms(mob, held);
    this.hammerInHand(mob, m.hasHammer);
    if (held && r?.moving && !tr.carried) { tr.carried = true; this.onContact?.({kind: "carry", person: m.person, job, trip: tr}); } // the first frame of the walk with the armful (a test hook: nothing reads it in the game)
  }

  /** Command. The armful is shown in the arms: the stack of the blocks still held, and no other. @param {object} mob @param {string|null} name - stackProp name, null for empty arms */
  showArms(mob, name) {
    const P = mob.model.parts;
    if (name) dressProp(mob.model, name);
    for (const k of Object.keys(P)) if (k.startsWith("g_stack_")) P[k].visible = k === `g_${name}`;
  }

  /** Command. Shows or hides the hammer in the right hand: the builder who lifted it from the pile keeps it for the job. */
  hammerInHand(mob, held) { dressProp(mob.model, "bighammer"); mob.model.parts.g_bighammer.visible = held; }

  /**
   * Query. Whether a builder waiting for the turn of an ordered job waits for nothing: the block that has to be set next (the head of the job's list) is in nobody else's hands, so no one will ever set it
   * while this builder holds the pose. Waiting for a builder who has it is not a deadlock.
   * @param {object} crew @param {object} job @param {object} m - the waiting builder @returns {boolean}
   */
  deadlocked(crew, job, m) {
    if (!job.ordered) return false;
    const head = job.remaining()[0];
    return !!head && !crew.members.some(o => o !== m && o.trip?.cells.includes(head));
  }

  /** Command. A builder gives up a trip that can never go on (deadlocked): what is carried goes back to the crate, the blocks stay in the job's list, the builder is free and takes the next trip from the head of the list. */
  giveUpTrip(crew, m) {
    this.stow(crew, m);
    m.trip = null; m.pos = [m.mob.body.x, m.mob.body.z]; m.state = null;
    this.tally.retries++;
  }

  /** Query. What a builder says they are doing. @param {object|null} tr @param {object|null} r - roundAt result @param {string|null} [state] - "wait" (for the block ahead of theirs to be set by another builder) or "stalled" (the body cannot get on) */
  words(tr, r, state = null) {
    if (tr && state === "wait") return "is waiting for the block ahead of theirs to be set";
    if (tr && state === "stalled") return "cannot get through to where the blocks go";
    if (!tr) return "is waiting for the next blocks to be paid for";
    if (tr.back) return "is walking back to the work";
    if (tr.tidy) return r.step?.role === ROLE.stash ? "is putting what was dug out into the crate" : r.step?.role === ROLE.gather ? "is picking up what was dug out" : "is going to pick up what was dug out";
    const role = r.step?.role;
    if (role === ROLE.set) return "is setting a block with the hammer";
    if (role === ROLE.fetch) return "is lifting blocks from the pile";
    if (role === ROLE.pull) return "is taking a block out";
    if (role === ROLE.stack) return "is putting a block on the pile";
    return tr.lifted ? (tr.take ? "is carrying a block back to the pile" : "is carrying blocks to the place") : tr.take ? "is going to the block to take it out" : "is going to the pile for blocks";
  }

  /**
   * Query. The click card of a builder at a job: null when the creature is not one.
   * @param {object} mob @returns {{title: string, lines: string[]}|null}
   */
  cardOf(mob) {
    const c = mob.frontierCrew?.mend && this.crews.get(mob.frontierCrew.key);
    if (!c) return null;
    return {title: mob.gnomeName, lines: [`${mob.gnomeName}, builder, ${mob.doing}.`, c.job.words(c.job.remaining().length)]};
  }
}
