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
import {stackProp, cubesShown, SitePiles, ARMS_HOLD} from "./sitepile.js";
import {sideCell} from "./places.js";
import {rectOf} from "./works.js";
import {goodForName, blocksAllowed, tripsToStart, tripSize, chunkOps, paceTiming, standNear, MIN_SWING} from "./crewmath.js";
import {builderSpanLeft} from "./roadwork.js";
import {Blueprint, blueprintCourse} from "./blueprint.js";
import {boxGroup} from "../../occupations/gear.js";
import {blocks as BLOCKS} from "../../blocks.js";

export {goodForName, labourShare, blocksAllowed, tripsToStart, standNear} from "./crewmath.js";

/** The crew is drawn within this many blocks of the player and put away past the second number (the gap stops flicker). */
const SHOW_RADIUS = 60, HIDE_RADIUS = 75;
/** How far from the builders' pile (or the block) each builder stands (spread by their id) so they do not stand in one cell, and how close to their place counts as "at the post". Not approved by owner. */
const POST_SPREAD = 2, POST_REACH = 1.5;
/** Seconds of margin kept when a builder asks whether the schedule still has them at the post when a walk or a trip is over (they are never sent back to the post late). */
const POST_SLACK = 4;
/** Blocks round a hole within which a standing place is looked for, and round a pile. */
const STAND_RADIUS = 6, PILE_STAND_RADIUS = 2;
/** Seconds between looks at the jobs (the work list is made again; the poses are moved every frame). */
const JOBS_EVERY = 0.25;
/** Blocks over the ground the hammer lies at on a site pile (the pile is three small cubes high at most), and how far along the lot's frontage from the door each good's pile stands (cells; the tool post is at -3, the input stack at 2). */
const HAMMER_OVER_SITE = 0.7, SITE_PILE_SIDE = {plank: 4, stone: 6}, SITE_PILE_SIDE_OTHER = 8;
/** A repair or the wall has no lot: its builders' pile stands beside the block (at least DEPOT_OFFSET blocks from it, so it is not in the way), one pile for each square of DEPOT_SPAN blocks. Not approved by owner. */
const DEPOT_SPAN = 16, DEPOT_OFFSET = 3;
/** Volume of the tap when a block is pulled out of a wall (the hammer's blow when one is set is louder). */
const PULL_VOLUME = 0.3;
/** Roles of the steps of a trip (what the builder does there): a block to be set is fetched from the pile then set; a block to go is pulled out then put down on the pile. */
const ROLE = {fetch: "fetch", set: "set", pull: "pull", stack: "stack"};
/** Game seconds in one sub-step of the crew's clock (the step the bodies' collision was proven at, bodies.js SUBSTEP), and the most sub-steps in one frame. A hard limit of the frame: a frame has 16 ms and
 * each sub-step moves every builder; past it a sub-step is longer (at x1000 on 60 fps a frame is 17 game seconds: 40 sub-steps of 0.4 s) and a contact is taken at the first sub-step that reaches it. */
const SUBSTEP = 0.25, MAX_SUBSTEPS = 40;
/** Blocks the body may be behind where the trip says it is while it walks (the trip's clock waits beyond that), and how close it must be to a standing place before the act there begins. */
const TRAIL = 1.5, ARRIVE = 0.6;
/** Game seconds a builder may make no progress before it is reported once (reporting only: nothing is given up). Not approved by owner. */
const STUCK_REPORT = 20;
/** Typical blocks between the pile and the place a block is set: a trip is started this much ahead of the labour so its first block is set when the labour has paid for it, and the pace is worked out from the walk it takes. */
const TYPICAL_WALK = 8;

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

export class SiteCrews {
  /** @param {object} rt - the FrontierRuntime (g, mender, works, state, clock, avatars, ground, plan) */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.crews = new Map(); this.jobs = []; this.jobsT = 0; this.warned = new Set(); this.assigned = new Map(); this.byJob = new Map(); this.notShown = new Map(); this.spots = new Map(); this.piles = null; this.onContact = null; this.tally = {laidByDay: {}, laidByBuilder: {}, hauled: 0, walkSeconds: 0, idleSeconds: 0, refusals: {}}; }

  /**
   * Command. Makes the work list again and gives every builder of a town a job, the builder in place i the job i mod (the number of the town's jobs): the same split the crews are made from. A job
   * that has nothing to do for them (it waits for material) gives them nothing: they stay at home as they did before.
   */
  refresh() {
    const rt = this.rt;
    this.jobs = [...rt.mender.jobs(), ...rt.works.jobs()];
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

  /** Query. The town's builders who can work now: adults of the sim's builder job who are not away. */
  buildersOf(townId) { return (this.rt.state.people[townId] ?? []).filter(p => p.job === "builder" && !p.away && classOf(p.age).look === "adult"); }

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
    if (this.jobsT <= 0) { this.jobsT = JOBS_EVERY; this.refresh(); }
    const game = rt.animStep(dt), full = dt * rt.speed, dayFrac = rt.clock - Math.floor(rt.clock), p = this.g.player.body, live = new Set(), unseenFrom = this.viewRadius(), ghosts = [], drawn = new Set();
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
      if (near < SHOW_RADIUS) { ghosts.push(...blueprintCourse(missing)); this.showSitePiles(job, missing, total, drawn); } // the blueprint: the course being laid, read from near the site (builders or none)
      if (reason) {
        if (here) this.drop(job.key);
        if (Math.max(dx, dz) > unseenFrom) this.laySome(job, missing, allowed - placed); // out of sight: what the sim paid is laid at once (in view only hands lay a block, at any speed and after any jump in time)
        continue;
      }
      live.add(job.key);
      this.work(job, ready, crewList.length, total, full, game, dayFrac);
    }
    for (const key of [...this.crews.keys()]) if (!live.has(key)) this.drop(key);
    this.piles?.remove(this.piles.keys().filter(k => !drawn.has(k)));
    this.blueprint ??= new Blueprint(this.g.renderer.scene);
    this.blueprint.show(ghosts);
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
    if (!ok && !this.warned.has(job.key)) { this.warned.add(job.key); console.warn(`frontier crew: no standing place or no pile near block ${block} of ${job.key}: its blocks are put back without builders`); }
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
    if (kept !== undefined) return kept;
    const rt = this.rt, town = rt.plan.towns.find(t => t.id === job.townId), open = rt.avatars.openOf(town), want = lot ? sideCell(lot, SITE_PILE_SIDE[good] ?? SITE_PILE_SIDE_OTHER) : [block[0], block[2]];
    const cell = standNear(open, (cx, cz) => lot || Math.hypot(cx - block[0], cz - block[2]) >= DEPOT_OFFSET, [want[0] + 0.5, want[1] + 0.5], lot ? PILE_STAND_RADIUS : DEPOT_OFFSET + PILE_STAND_RADIUS);
    const stand = cell && standNear(open, (cx, cz) => cx + 0.5 !== cell[0] || cz + 0.5 !== cell[1], cell, PILE_STAND_RADIUS), pile = stand ? {at: cell, stand, good, key, y: standLevel(town, rt.ground, cell[0], cell[1]) + 1, hex: BLOCKS[block[3]].color} : null;
    this.spots.set(key, pile);
    return pile;
  }

  /**
   * Command. Draws the builders' piles of a job as they stand: the cubes show the share of the job's blocks of that good still to be lifted (cubesShown); blocks in builders' arms are not on the pile. A pile
   * of a good with nothing left shows nothing.
   * @param {object} job @param {number[][]} missing - the job's blocks still to lay @param {number} total - blocks of the whole job @param {Set<string>} drawn - collects the keys drawn
   */
  showSitePiles(job, missing, total, drawn) {
    this.piles ??= new SitePiles(this.g.renderer.scene);
    const held = this.crews.get(job.key)?.members.flatMap(m => (m.trip && m.trip.lifted ? m.trip.cells.slice(m.trip.struckN) : [])) ?? [];
    for (const [key, pile] of this.spots) {
      if (!pile || !key.startsWith(`${job.key}|`)) continue;
      const left = missing.filter(b => !b[4] && goodOfOp(b) === pile.good && !held.includes(b)).length;
      this.piles.show(key, {at: pile.at, y: pile.y, hex: pile.hex, count: cubesShown(left, total)}); drawn.add(key);
    }
  }

  /** Command. Does the first `n` of the given ops at once (nobody is watching, or more than builders can carry). */
  laySome(job, missing, n) { for (const b of missing.slice(0, Math.max(0, n))) job.put(b); }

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
    return {person, mob, entry: {mob, person, town: crew.town, bd: null}, pos: [at.x, at.z], trip: null, hasHammer: false, stuck: 0, face: [0, 1], moving: false};
  }

  /**
   * Command. A builder leaves a crew (the day takes them away, or the crew ends): nothing is placed by magic. A block in their arms that was to be set stays unset (the job's list still has it; the pile is
   * drawn from that list); a hammer they hold goes back on the pile for the next. The creature is removed and the avatar takes the body's place (life.js adopt).
   */
  release(crew, m) {
    m.trip = null;
    this.rt.avatars.adopt(m.person.id, m.mob.body);
    this.g.mobs.remove(m.mob);
    crew.members.splice(crew.members.indexOf(m), 1);
    if (m.hasHammer && !crew.members.some(o => o.hasHammer)) crew.hammer.visible = true;
  }

  /** Command. Takes a crew away: every builder is let go (release), the hammer goes. A block in the arms is never set on the way out; the sim's count is laid at once only where nobody sees (update). */
  drop(key) {
    const crew = this.crews.get(key);
    for (const m of [...crew.members]) this.release(crew, m);
    this.g.renderer.scene.remove(crew.hammer); crew.hammer.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.crews.delete(key);
  }

  /** Command. Removes every crew (leaving the world). */
  clear() { for (const key of [...this.crews.keys()]) this.drop(key); this.blueprint?.dispose(); this.blueprint = null; this.piles?.clear(); this.piles = null; this.spots.clear(); }

  /**
   * Command. One job with a crew shown, one frame: the crew is the builders at their post; in sub-steps of game time trips are started for the blocks the labour has paid for (a trip that would end after
   * the day takes the builder away from the post is not started), a builder with nothing to do who the day is about to take away walks back to the post, and every builder moves along their trip with their
   * body; then each is shown as the frame ends. Hands are the only way a block appears here.
   * @param {object} job @param {object[]} ready - builders at their post @param {number} crewCount - builders on the job (the labour paid by all of them) @param {number} total - blocks of the job
   * @param {number} full - game seconds this frame @param {number} game - animation step (seconds) @param {number} dayFrac - fraction of the sim day gone
   */
  work(job, ready, crewCount, total, full, game, dayFrac) {
    const crew = this.crews.get(job.key) ?? this.open(job, job.remaining()[0]);
    this.syncMembers(crew, ready);
    const n = Math.min(MAX_SUBSTEPS, Math.ceil(full / SUBSTEP)), h = n ? full / n : 0, daySeconds = this.g.ages.daySeconds;
    for (let i = 0; i < n; i++) {
      this.assign(crew, job, crewCount, total, Math.min(1, dayFrac + i * h / daySeconds));
      for (const m of crew.members) this.advance(crew, job, m, h);
    }
    for (const m of crew.members) this.present(crew, job, m, game);
  }

  /**
   * Query. How long a lift and a set take now at this job: the natural times, shortened so the crew lays what is owed for the day in the working time left (crewmath.js paceTiming), which is the sim's pace
   * (the sim's blocks per builder day) when the day goes to plan, and faster when the crew is behind.
   * @param {object} job @param {number} crewCount @param {number} total - blocks of the job @param {number} dayNow - fraction of the sim day gone @returns {{lift: number, set: number}}
   */
  timingOf(job, crewCount, total, dayNow) {
    const owed = blocksAllowed(total, job.share(crewCount, 1, dayNow)) - job.placed();
    return paceTiming({owed, secondsLeft: builderSpanLeft(dayNow) * this.g.ages.daySeconds, crew: crewCount, overhead: (2 * TYPICAL_WALK / ROUND_WALK_SPEED + LIFT_SECONDS) / ARMS_HOLD, lift: LIFT_SECONDS, set: SET_SECONDS});
  }

  /** Query. The post of a builder of a crew, [x, z]: where the schedule has them standing at their muster place. */
  postOf(crew, m) { return this.rt.avatars.entry(m.person, crew.town).places.workRound.morning.loop[0].at; }

  /** Query. Seconds a builder needs to walk from a point to their post (as the crow flies at the round's pace: the path is a little longer). @param {number[]} from - [x, z] */
  backSeconds(crew, m, from) { const post = this.postOf(crew, m); return Math.hypot(post[0] - from[0], post[1] - from[1]) / ROUND_WALK_SPEED; }

  /** Query. Whether the schedule of the builder's day still has them at their post `seconds` (and a small margin) from now: a trip or a walk back that is over by then may be taken. */
  holdsPost(crew, m, seconds) { return this.atPost(m.person, crew.town, seconds + POST_SLACK); }

  /** Command. A builder is sent back to their post: a walk with nothing in the hands, as the first step of the day's own walk would be. A builder already there gets no trip. @returns {object|null} the trip */
  backTrip(crew, m) {
    const post = this.postOf(crew, m);
    if (Math.hypot(post[0] - m.pos[0], post[1] - m.pos[1]) < POST_REACH) return null;
    const open = this.rt.avatars.openOf(crew.town), step = {at: post, face: post, act: null, dur: 0, carry: null};
    const timeline = roundTimeline({pre: [step], loop: []}, m.pos, (a, b) => findPath(open, a, b) ?? [b], ROUND_WALK_SPEED);
    return {back: true, cells: [], take: false, timeline, t: 0, total: timeline.preSeconds, lifted: false, struckN: 0, done: []};
  }

  /**
   * Command. Starts trips for the free builders: the blocks the labour will have paid for by the time a trip started now has set its first block (a trip's own length ahead), less those put back and those being
   * carried, in armfuls (crewmath.js tripSize: a full armful, fewer only for the last blocks the day's labour pays for). A builder who cannot take a trip and whom the day is about to take away walks back.
   */
  assign(crew, job, crewCount, total, dayNow) {
    const free = crew.members.filter(m => !m.trip);
    if (!free.length) return;
    const timing = this.timingOf(job, crewCount, total, dayNow), flying = crew.members.filter(m => m.trip).flatMap(m => m.trip.cells), placed = job.placed(), ahead = Math.min(1, dayNow + this.tripSeconds(timing) / this.g.ages.daySeconds);
    const shareAhead = job.share(crewCount, ahead, dayNow), lastOfDay = blocksAllowed(total, shareAhead) >= blocksAllowed(total, job.share(crewCount, 1, dayNow));
    let available = tripsToStart({total, placed, inFlight: flying.length, shareAhead, free: Infinity}), queue = null;
    for (const m of free) {
      queue ??= job.remaining().filter(b => !flying.includes(b));
      const {go, chunk} = this.fittingTrip(crew, job, m, queue, tripSize(available, ARMS_HOLD, lastOfDay), timing);
      if (go) { m.trip = go; available -= chunk.length; queue = queue.filter(b => !chunk.includes(b)); flying.push(...chunk); }
      else if (!this.holdsPost(crew, m, this.backSeconds(crew, m, m.pos))) m.trip = this.backTrip(crew, m);
    }
  }

  /**
   * Query. The biggest armful (the given size, then half of it, down to one block) whose trip, with the walk back to the post, is over before the schedule takes the builder away: the working window of a
   * day is short (builders live far from the work), so a trip that does not fit whole is made smaller instead of not made.
   * @param {object} crew @param {object} job @param {object} m @param {number[][]} queue - ops still to be laid and not in flight @param {number} size - most blocks @param {object} timing
   * @returns {{go: object|null, chunk: number[][]}}
   */
  fittingTrip(crew, job, m, queue, size, timing) {
    for (let n = size; n >= 1; n = Math.floor(n / 2)) {
      const chunk = chunkOps(queue, n, goodOfOp), go = chunk.length ? this.plan(job, m, chunk, timing) : null;
      if (go && this.holdsPost(crew, m, go.total + this.backSeconds(crew, m, go.endAt))) return {go, chunk};
    }
    return {go: null, chunk: []};
  }

  /** Query. A trip's typical length in seconds (a walk each way, a lift, an armful of sets), so a trip starts early enough to set its first block when the labour has paid for it. */
  tripSeconds(timing) { return 2 * TYPICAL_WALK / ROUND_WALK_SPEED + timing.lift + timing.set; }

  /**
   * Query. A free builder's trip for an armful of ops (all to be set, or one to be taken out): the walk to the pile, the lift, the walk to the place and the sets one after the other; or, for a block to go, the walk to
   * it, the pull, the walk to the pile and the put-down.
   * @param {object} job @param {object} m @param {number[][]} chunk @param {{lift: number, set: number}} timing - seconds a lift and a set take on this trip @returns {object} the trip (`endAt` is where it ends, [x, z])
   */
  plan(job, m, chunk, timing) {
    const rt = this.rt, town = rt.plan.towns.find(t => t.id === job.townId), open = rt.avatars.openOf(town), pile = this.pileFor(job, chunk[0]), take = !!chunk[0][4], hexes = chunk.map(b => BLOCKS[b[3]].color);
    const face = b => [b[0] + 0.5, b[2] + 0.5], onPath = (a, b) => findPath(open, a, b) ?? [b], stands = chunk.map(b => this.standFor(job, b));
    if (!pile || stands.some(s => !s)) return null; // a block of the armful has no standing place: no trip (the blocks after the first are not checked by standable)
    let pre;
    if (take) {
      const unit = stackProp([hexes[0]]);
      pre = [{at: stands[0], face: face(chunk[0]), act: "lift", dur: timing.lift, carry: null, role: ROLE.pull}, {at: pile.stand, face: pile.at, act: "lift", dur: timing.lift, carry: unit, role: ROLE.stack}];
    } else pre = [{at: pile.stand, face: pile.at, act: "lift", dur: timing.lift, carry: null, role: ROLE.fetch}, ...chunk.map((b, k) => ({at: stands[k], face: face(b), act: "set", dur: timing.set, carry: stackProp(hexes.slice(k)), role: ROLE.set, k}))];
    const timeline = roundTimeline({pre, loop: []}, m.pos, onPath, ROUND_WALK_SPEED);
    return {cells: chunk, take, hexes, timing, timeline, t: 0, total: timeline.preSeconds, lifted: false, struckN: 0, done: chunk.map(() => false), good: pile.good, endAt: pre.at(-1).at, steps: pre};
  }

  /**
   * Command. One builder for one sub-step of `h` game seconds: the body is moved toward where the trip says the builder is (bodies.js: it walks real blocks, it does not jump), and when it is near enough the
   * trip's clock runs on (walk, lift, walk with the armful, set; or walk, pull, walk, put down), with the contact of each act taken when the clock reaches it. A block to set is off the pile from the lift and
   * in the world on the hammer's blow; a block to go is out of the world when it is pulled. An ordered job's op waits (the pose held) until the ops ahead of it are done.
   */
  advance(crew, job, m, h) {
    const tr = m.trip;
    if (m.moving) this.tally.walkSeconds += h; else if (!tr) this.tally.idleSeconds += h;
    if (!tr) { this.follow(crew, m, {x: m.pos[0], z: m.pos[1], dx: m.face[0], dz: m.face[1], moving: false}, h); return; }
    const r = roundAt(tr.timeline, tr.t), lag = this.follow(crew, m, r, h);
    if (lag > (r.moving ? TRAIL : ARRIVE)) { m.stuck += h; if (m.stuck > STUCK_REPORT) this.reportStuck(job, m, r); return; } // the body has not got there: the trip's clock waits for it, and it keeps trying by the body's own route (no give-up)
    m.stuck = 0;
    const next = tr.t + h, r2 = roundAt(tr.timeline, next), q = tr.back ? Infinity : Math.max(MIN_SWING, Math.min(tr.timing.lift, tr.timing.set) / 4); // (a quarter: the window in which a contact is taken, after SET_CONTACT of a set, is wider than that) a shortened act can be shorter than the sub-step: the contacts of every act the clock crosses are taken, in order, none skipped
    if (!tr.back) for (let t = tr.t + q; t < next; t += q) if (!this.contact(crew, job, m, tr, roundAt(tr.timeline, t))) return;
    if (!tr.back && !this.contact(crew, job, m, tr, r2)) return; // an ordered job's turn has not come: hold the pose
    tr.t = next;
    if (tr.t >= tr.total) { m.pos = [r2.x, r2.z]; m.trip = null; }
  }

  /**
   * Command. The body of a builder for a sub-step: toward the point the trip has them at. Sets the creature's body (bodies.js step: physics, collision, doors) and remembers how it faces and whether it walks.
   * @param {{x: number, z: number, dx: number, dz: number, moving: boolean}} r - the intent @returns {number} blocks the body is from the intent after the step
   */
  follow(crew, m, r, h) {
    const rt = this.rt, floorY = standLevel(crew.town, rt.ground, r.x, r.z) + 1, out = rt.avatars.bodies.step(m.entry, {...r, doing: "works"}, h, paceOf(m.person), ROUND_WALK_SPEED, false, floorY);
    if (h > 0) { m.face = [out.dx, out.dz]; m.moving = out.moving; }
    return Math.hypot(out.x - r.x, out.z - r.z);
  }

  /**
   * Command. The contact of the act the clock has reached, once: the lift takes the armful off the pile (and the hammer), the pull takes a block out of the world, the hammer's blow sets a block, the put-down
   * ends a take. Returns false when it has to wait (an ordered job's turn has not come), true otherwise.
   * @returns {boolean}
   */
  contact(crew, job, m, tr, r) {
    const step = r.step, role = step?.role, timing = tr.timing;
    if (role === ROLE.fetch && !tr.lifted && r.t >= timing.lift / 2) {
      tr.lifted = true;
      if (!m.hasHammer) { m.hasHammer = true; crew.hammer.visible = false; }
      this.onContact?.({kind: "lift", person: m.person, job, trip: tr});
    } else if (role === ROLE.pull && !tr.lifted && r.t >= timing.lift / 2) {
      if (!job.canPut(tr.cells[0])) return false;
      this.pull(job, tr);
    } else if (role === ROLE.stack && r.t >= timing.lift / 2 && !tr.done[0]) { tr.done[0] = true; tr.struckN = 1; this.onContact?.({kind: "put", person: m.person, job, trip: tr}); }
    else if (role === ROLE.set && !tr.done[step.k] && r.t >= SET_CONTACT * timing.set) {
      const cell = tr.cells[step.k];
      if (job.ordered && job.indexOf(cell) < job.placed()) { tr.done[step.k] = true; tr.struckN = step.k + 1; } // something else laid it already (the player put it back, a bed's other half): nothing to set
      else if (!job.canPut(cell)) return false;
      else this.strike(job, m, tr, step.k);
    }
    return true;
  }

  /** Command. A builder whose body has not got where the trip sends it for STUCK_REPORT seconds says so once (console line and `tally.refusals`), with where they stand and where they want to be; the trip goes on, the body keeps trying. @param {object} r - roundAt result (where the trip wants them) */
  reportStuck(job, m, r) {
    if (this.warned.has(m.person.id)) return;
    this.warned.add(m.person.id);
    const b = m.mob.body, reason = "no route yet";
    this.tally.refusals[reason] = (this.tally.refusals[reason] ?? 0) + 1;
    console.warn(`frontier crew: ${m.person.name} has been ${STUCK_REPORT} s on the way: the body is at ${b.x.toFixed(1)},${b.y.toFixed(1)},${b.z.toFixed(1)}, the trip of ${job.key} wants ${r.x.toFixed(1)},${r.z.toFixed(1)}; it keeps trying`);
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

  /** Command. THE ONE PLACE a builder's block comes out of the world (the counterpart of setBlock; breakBlock of the shared layer goes here). @param {object} job @param {number[]} op */
  takeBlock(job, op) { job.put(op); }

  /** Command. The block comes out of the world and is in the arms; a quiet tap. */
  pull(job, tr) {
    const [x, y, z] = tr.cells[0];
    tr.lifted = true;
    this.takeBlock(job, tr.cells[0]);
    this.g.sound("hammer_tap", x + 0.5, y + 0.5, z + 0.5, {volume: PULL_VOLUME});
    this.onContact?.({kind: "pull", job, trip: tr});
  }

  /** Command. The hammer lands: the block is in the world on this frame, the recorded sound plays on it, a few sparks. */
  strike(job, m, tr, k) {
    const [x, y, z] = tr.cells[k];
    tr.done[k] = true; tr.struckN = k + 1;
    this.setBlock(job, tr.cells[k]); this.count(m, 1);
    this.g.sound("hammer_tap", x + 0.5, y + 0.5, z + 0.5, {volume: 0.6});
    this.g.particles.burst([x + 0.5, y + 0.5, z + 0.5], [0.9, 0.85, 0.7], 6, 2, 0.05, 0.4, 6);
    this.onContact?.({kind: "set", person: m.person, job, trip: tr, cell: tr.cells[k]});
  }

  /**
   * Command. One builder as the frame ends: faces the way the body went, walks or stands, shows the pose of the act the trip is in (lift, set, the carry of the armful) and the words for it. The poses run in the
   * natural times: a lift or a set that was shortened to keep the sim's pace is played faster.
   */
  present(crew, job, m, game) {
    const timing = m.trip?.timing, mob = m.mob, acts = this.rt.avatars.acts, tr = m.trip, r = tr ? roundAt(tr.timeline, tr.t) : null, role = r?.step?.role;
    mob.yaw = Math.atan2(-m.face[0], -m.face[1]); mob.state = m.moving ? "wander" : "idle"; mob.body.vx = mob.body.vz = 0;
    mob.doing = this.words(tr, r);
    this.g.mobs.animate(mob, game);
    const held = tr?.lifted && tr.struckN < tr.cells.length ? (tr.take ? stackProp([tr.hexes[0]]) : stackProp(tr.hexes.slice(tr.struckN))) : null;
    if (role === ROLE.set) acts.pose(mob, "set", r.t * SET_SECONDS / timing.set);
    else if (role) acts.pose(mob, "lift", r.t * LIFT_SECONDS / timing.lift);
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

  /** Query. What a builder says they are doing. @param {object|null} tr @param {object|null} r - roundAt result */
  words(tr, r) {
    if (!tr) return "is waiting for the next blocks to be paid for";
    if (tr.back) return "is walking back to the work";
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
