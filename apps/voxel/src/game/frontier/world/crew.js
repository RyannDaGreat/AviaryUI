/**
 * The builders at work on a building or the wall, block by block: the town's builders go to the stack of the material (stone or planks) on the square, lift one block, carry it in their arms to where
 * it goes, and set it with the hammer on the impact frame (the block appears on that frame, the recorded hammer sound plays on it), then go back for the next. A block that has to go is pulled out
 * at the wall, carried to the stack and put down on it. The sim decides how much is done (its project: labour days done of days needed, stalled for want of builders or material; for a change of a house
 * works.js counts builder days); this file shows that amount being laid by hands. Where the player is not looking (far, or the night), the amount is simply laid, so a time jump or fast speed leaves exactly
 * what the sim says and nothing half placed.
 *
 * The jobs are of four kinds, all through this one mechanism: repair of damage (mend.js), a building under way, the town wall under way, and the change of a house (works.js). A job is
 * `{kind, ordered, key, townId, project, remaining(), placed(), put(op), canPut(op), share(crew, dayFrac), stalled(crew), dead(), words(left)}` (mend.js jobs() describes the fields). A job that is `ordered` is
 * laid op by op in its order (its count is the picture the painters draw): a builder who is ready before the ones ahead of him waits with the hammer raised.
 *
 * Nothing is glued to a body: the block comes off the real stack (the stack's picture shows one fewer while it is in the arms), the hammer lies on that stack until the first builder lifts it.
 * Not done: the town's goods are taken from the store by the sim in one step (the stack on the square follows the store), and a block higher than a builder reaches is set from the ground.
 *
 * Glossary: job = a structure or work with blocks to lay; trip = one block's journey: walk to the stack, lift, walk to the place, set (or pull, walk to the stack, put down); allowed = how many of the job's blocks the
 * labour has paid for by now; member = one builder at the job. Every number here is invented, not approved by owner.
 */
import * as THREE from "three";
import {findPath} from "./pathfind.js";
import {roundTimeline, roundAt, ROUND_WALK_SPEED} from "./rounds.js";
import {atWork} from "./roadwork.js";
import {squareSpots, levelOf, standLevel} from "./paint.js";
import {workerAppearance} from "./life.js";
import {classOf} from "./ages.js";
import {LIFT_SECONDS, SET_SECONDS, SET_CONTACT} from "./mendacts.js";
import {PROPS, MOUNT, dressProp} from "./activities.js";
import {goodForName, blocksAllowed, tripsToStart, standNear, BACKLOG_PER_BUILDER} from "./crewmath.js";
import {boxGroup} from "../../occupations/gear.js";
import {blocks as BLOCKS} from "../../blocks.js";

export {goodForName, labourShare, blocksAllowed, tripsToStart, standNear, BACKLOG_PER_BUILDER} from "./crewmath.js";

/** The crew is drawn within this many blocks of the player and put away past the second number (the gap stops flicker). */
const SHOW_RADIUS = 60, HIDE_RADIUS = 75;
/** Blocks round a hole (and round the stack's sign) within which a standing place is looked for. */
const STAND_RADIUS = 6, PILE_STAND_RADIUS = 2;
/** Seconds between looks at the jobs (the work list is made again; the poses are moved every frame). */
const JOBS_EVERY = 0.25;
/** The block in the arms: edge (blocks), and where it is held (body part, offset) so it rests against the belly. */
const UNIT_SIZE = 0.34, UNIT_AT = {part: "body", at: [0, 0.08, -0.55]};
/** Blocks over the square's ground the hammer lies at on the stack (the plinth is one block, the stack's models stand on it), and the length of a typical walk (blocks) when a trip is planned ahead. */
const HAMMER_OVER_GROUND = 2.45, TYPICAL_WALK = 20;
/** Volume of the tap when a block is pulled out of a wall (the hammer's blow when one is set is louder). */
const PULL_VOLUME = 0.3;
/** Roles of the steps of a trip (what the builder does there): a block to be set is fetched from the stack then set; a block to go is pulled out then put down on the stack. */
const ROLE = {fetch: "fetch", set: "set", pull: "pull", stack: "stack"};

/** Command. Registers the prop of a block carried in the arms (a small cube of the block's own colour) once, and returns its name. @param {string} hex @returns {string} */
function unitProp(hex) {
  const name = `unit_${hex}`;
  PROPS[name] ??= [{size: [UNIT_SIZE, UNIT_SIZE, UNIT_SIZE], at: [0, 0, 0], hex}];
  MOUNT[name] ??= UNIT_AT;
  return name;
}

export class SiteCrews {
  /** @param {object} rt - the FrontierRuntime (g, mender, works, state, clock, avatars, ground, goodsShow, plan) */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.crews = new Map(); this.jobs = []; this.jobsT = 0; this.warned = new Set(); }

  /** Query. Whether a resident is drawn here by a crew (the town's own avatars must not draw them too). @param {number} id */
  hides(id) { for (const c of this.crews.values()) if (c.members.some(m => m.person.id === id)) return true; return false; }

  /** Query. The town's builders who can work now: adults of the sim's builder job who are not away. */
  buildersOf(townId) { return (this.rt.state.people[townId] ?? []).filter(p => p.job === "builder" && !p.away && classOf(p.age).look === "adult"); }

  /**
   * Command. One game step: every job is advanced. Jobs the player can see (near, in working hours, with builders, a standing place and the stack) are acted by builders; the others are
   * laid at once as far as the labour has paid. @param {number} dt - real seconds
   */
  update(dt) {
    const rt = this.rt;
    if (!rt.state) return;
    this.jobsT -= dt;
    if (this.jobsT <= 0) { this.jobsT = JOBS_EVERY; this.jobs = [...rt.mender.jobs(), ...rt.works.jobs()]; }
    const step = rt.animStep(dt), dayFrac = rt.clock - Math.floor(rt.clock), p = this.g.player.body, live = new Set();
    for (const job of this.jobs) {
      if (job.dead()) continue;
      let missing = job.remaining();
      if (!missing.length) continue;
      const mine = this.jobs.filter(j => j.townId === job.townId), crewList = this.buildersOf(job.townId).filter((_, i) => i % mine.length === mine.indexOf(job));
      job.tick?.(crewList.length, rt.clock);
      missing = job.remaining(); // tick may have passed ops the world already shows: read the rest after it
      if (!missing.length) continue;
      const why = job.stalled(crewList.length);
      const placed = job.placed(), total = placed + missing.length, c = this.focusOf(job, missing), near = Math.hypot(p.x - c[0], p.z - c[1]), here = this.crews.has(job.key);
      const allowed = blocksAllowed(total, job.share(crewList.length, dayFrac));
      const showable = crewList.length > 0 && !why && atWork(rt.timeOfDay()) && near < (here ? HIDE_RADIUS : SHOW_RADIUS) && this.standable(job, missing[0]);
      if (!showable) { if (here) this.drop(job.key); this.laySome(job, missing, allowed - placed); continue; }
      live.add(job.key);
      this.work(job, crewList, missing, total, allowed, step, dayFrac);
    }
    for (const key of [...this.crews.keys()]) if (!live.has(key)) this.drop(key);
  }

  /** Query. Where a job's work is, [x, z]: the next block of an ordered job, the middle of the told holes of a repair. */
  focusOf(job, missing) { return job.ordered ? [missing[0][0] + 0.5, missing[0][2] + 0.5] : this.centreOf(missing); }

  /** Query. The middle of some blocks, [x, z]. */
  centreOf(blocks) { const n = blocks.length; return [blocks.reduce((a, b) => a + b[0], 0) / n + 0.5, blocks.reduce((a, b) => a + b[2], 0) / n + 0.5]; }

  /** Query. Whether builders have somewhere to stand at a block and a stack to lift its material from; reported once per structure when not (its blocks are then put back without builders). */
  standable(job, block) {
    const ok = !!this.standFor(job, block) && !!this.pileFor(job, block);
    if (!ok && !this.warned.has(job.key)) { this.warned.add(job.key); console.warn(`frontier crew: no standing place or no stack near block ${block} of ${job.key}: its blocks are put back without builders`); }
    return ok;
  }

  /** Query. A cell beside a block the builder can stand on, [x, z]: the town's open ground with air at the feet and head. */
  standFor(job, [x, , z]) {
    const rt = this.rt, town = rt.plan.towns.find(t => t.id === job.townId), open = rt.avatars.openOf(town), w = rt.g.world;
    return standNear(open, (cx, cz) => { const y = standLevel(town, rt.ground, cx, cz) + 1; return w.getBlock(cx, y, cz) === 0 && w.getBlock(cx, y + 1, cz) === 0; }, [x + 0.5, z + 0.5], STAND_RADIUS);
  }

  /** Query. The stack on the square of the good a block is made of: {at: the stack's cell centre, stand: where to stand to lift from it, good}; null when the town has none. */
  pileFor(job, block) {
    const rt = this.rt, town = rt.plan.towns.find(t => t.id === job.townId), good = goodForName(BLOCKS[block[3]].name), pile = squareSpots(town, Object.keys(town.stock)).piles.find(q => q.good === good);
    if (!pile) return null;
    const stand = standNear(rt.avatars.openOf(town), () => true, [pile.sign[0] + 0.5, pile.sign[1] + 0.5], PILE_STAND_RADIUS);
    return stand ? {at: [pile.at[0] + 0.5, pile.at[1] + 0.5], stand, good} : null;
  }

  /** Command. Does the first `n` of the given ops at once (nobody is watching, or more than builders can carry). */
  laySome(job, missing, n) { for (const b of missing.slice(0, Math.max(0, n))) job.put(b); }

  /** Command. Gives a job its crew: the builders' creatures, started where their day has them, and the hammer on the stack. */
  open(job, people, first) {
    const rt = this.rt, town = rt.plan.towns.find(t => t.id === job.townId), tod = rt.timeOfDay();
    const members = people.map(person => {
      const at = rt.avatars.placeAt(rt.avatars.entry(person, town), tod);
      const mob = this.g.mobs.spawn("gnome", at.x, standLevel(town, rt.ground, at.x, at.z) + 1, at.z, {home: [0, 0], spawnKey: `frontier:mend:${job.key}:${person.id}`, ages: ["adult"], appearance: workerAppearance("builder", String(person.id), ["adult"])});
      mob.puppet = true; mob.job = null; mob.health = 1e9; mob.gnomeName = person.name; mob.frontier = {town: job.townId, id: person.id}; mob.frontierCrew = {id: person.id, key: job.key, town: job.townId, mend: true};
      return {person, mob, pos: [at.x, at.z], trip: null, hasHammer: false};
    });
    const pile = this.pileFor(job, first), hammer = boxGroup(PROPS.bighammer, new THREE.MeshBasicMaterial({vertexColors: true}));
    hammer.position.set(pile.at[0], levelOf(town) + HAMMER_OVER_GROUND, pile.at[1]); hammer.rotation.z = Math.PI / 2; this.g.renderer.scene.add(hammer); // lies on the stack until a builder lifts it
    const crew = {members, hammer, job, town};
    this.crews.set(job.key, crew);
    return crew;
  }

  /**
   * Command. Takes a crew away: every trip is ended in the order of the job (nothing is left half placed: a block in the arms is set, a block to go is pulled), the hammer goes, the creatures are removed.
   * A job that was replaced (a work whose lot changed again) places nothing: its blocks go back on the stack.
   */
  drop(key) {
    const crew = this.crews.get(key), job = crew.job, replaced = job.dead();
    for (const m of crew.members) if (m.trip && this.stale(job, m.trip) && !m.trip.take && m.trip.lifted && !m.trip.struck) this.rt.goodsShow.lend(job.townId, m.trip.good, -1); // its op was done by something else: the block goes back on the stack
    for (const m of this.inJobOrder(crew)) { this.endTrip(job, m, replaced); m.trip = null; }
    for (const m of crew.members) this.g.mobs.remove(m.mob);
    this.g.renderer.scene.remove(crew.hammer); crew.hammer.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.crews.delete(key);
  }

  /** Query. The members who have a trip, in the order of their blocks in the job (an ordered job's ops are done in its order). */
  inJobOrder(crew) { return crew.members.filter(m => m.trip && !this.stale(crew.job, m.trip)).sort((a, b) => (a.trip.index ?? 0) - (b.trip.index ?? 0)); }

  /** Query. Whether an ordered job has passed the trip's op already (something else did it: a block the player put back, a bed's other half): the trip has nothing left to do. */
  stale(job, tr) { return job.ordered && tr.index < job.placed(); }

  /** Command. A trip ends before its time: a block to set is set (or, for a replaced job, goes back on the stack); a block to go is pulled out when it is not yet. */
  endTrip(job, m, replaced) {
    const tr = m.trip;
    if (tr.take) { if (!tr.lifted && !replaced) this.pull(job, tr); return; }
    if (replaced) { if (tr.lifted && !tr.struck) this.rt.goodsShow.lend(job.townId, tr.good, -1); return; }
    if (!tr.struck) this.strike(job, m);
  }

  /** Command. Removes every crew (leaving the world). */
  clear() { for (const key of [...this.crews.keys()]) this.drop(key); }

  /**
   * Command. One job with a crew shown: lays what is more than builders can carry, starts trips for the blocks the labour is about to pay for, and moves every builder along their trip. An ordered job
   * that is far behind the labour (a time jump) first puts its builders' trips down, so what is laid is the start of its list.
   */
  work(job, people, missing, total, allowed, step, dayFrac) {
    const crew = this.crews.get(job.key) ?? this.open(job, people, missing[0]), backlog = BACKLOG_PER_BUILDER * crew.members.length;
    const surplus = () => allowed - job.placed() - crew.members.filter(m => m.trip).length - backlog;
    if (surplus() > 0) {
      if (job.ordered) this.cancelTrips(crew, job);
      this.laySome(job, (job.ordered ? job.remaining() : missing).filter(b => !crew.members.some(m => m.trip?.cell === b)), surplus());
    }
    const carrying = crew.members.filter(m => m.trip), queue = job.remaining().filter(b => !carrying.some(m => m.trip.cell === b)), free = crew.members.filter(m => !m.trip);
    const shareAhead = job.share(people.length, Math.min(1, dayFrac + this.tripDays()), dayFrac);
    const n = tripsToStart({total, placed: job.placed(), inFlight: carrying.length, shareAhead, free: free.length});
    for (let i = 0; i < n && i < queue.length; i++) this.start(job, free[i], queue[i]);
    for (const m of crew.members) this.move(crew, job, m, step);
  }

  /**
   * Command. Puts the builders' trips down except those that have already lifted a block (a block pulled out of the wall, or one carried from the stack: they finish, or the builder would walk
   * to the stack and be sent back each time the labour runs ahead, and never set a block). A builder whose trip is put down stays where they are: the next trip starts from there.
   */
  cancelTrips(crew, job) {
    for (const m of crew.members) {
      if (!m.trip || m.trip.lifted) continue;
      this.dropTrip(m);
    }
  }

  /** Command. Ends a trip that has not lifted a block: the builder stays where the trip had them (the next trip starts from there, not from where the last trip began). */
  dropTrip(m) {
    m.pos = [m.mob.body.x, m.mob.body.z];
    m.trip = null;
  }

  /** Query. A typical trip's length in sim days (a long walk each way and the lift and set), so a trip starts early enough to end when the labour has paid for its block. */
  tripDays() { return (2 * TYPICAL_WALK / ROUND_WALK_SPEED + LIFT_SECONDS + SET_SECONDS) / this.rt.g.ages.daySeconds; }

  /** Command. A free builder takes an op: plans the walk to the stack of its good, the lift, the walk to the place and the set; or, for a block to go, the walk to it, the pull, the walk to the stack and the put-down. */
  start(job, m, block) {
    const rt = this.rt, town = rt.plan.towns.find(t => t.id === job.townId), open = rt.avatars.openOf(town), pile = this.pileFor(job, block), stand = this.standFor(job, block), unit = unitProp(BLOCKS[block[3]].color), take = !!block[4];
    const atBlock = {at: stand, face: [block[0] + 0.5, block[2] + 0.5], act: take ? "lift" : "set", dur: take ? LIFT_SECONDS : SET_SECONDS, carry: take ? null : unit, role: take ? ROLE.pull : ROLE.set};
    const atPile = {at: pile.stand, face: pile.at, act: "lift", dur: LIFT_SECONDS, carry: take ? unit : null, role: take ? ROLE.stack : ROLE.fetch};
    const timeline = roundTimeline({pre: take ? [atBlock, atPile] : [atPile, atBlock], loop: []}, m.pos, (a, b) => findPath(open, a, b) ?? [b], ROUND_WALK_SPEED);
    m.trip = {cell: block, index: job.indexOf?.(block), take, timeline, t: 0, total: timeline.preSeconds, lifted: false, struck: false, good: pile.good, unit};
  }

  /**
   * Command. One builder for one frame: along the trip (walk, lift, walk with the block, set; or walk, pull, walk with the block, put down). The block to set is off the stack from the lift (the stack shows
   * one fewer) and in the world on the hammer's blow; the block to go is out of the world when it is pulled. An ordered job's op waits (the pose held) until the ops ahead of it are done.
   */
  move(crew, job, m, step) {
    const mob = m.mob, acts = this.rt.avatars.acts, tr = m.trip;
    if (tr && this.stale(job, tr)) { if (!tr.take && tr.lifted && !tr.struck) this.rt.goodsShow.lend(job.townId, tr.good, -1); this.dropTrip(m); } // its op was done by something else: the block goes back on the stack
    if (!m.trip) { this.idle(m, acts, step); return; }
    tr.t += step;
    const r = roundAt(tr.timeline, tr.t), role = r.step?.role;
    this.stand(crew.town, m, r, step);
    if (role === ROLE.set) {
      acts.pose(mob, "set", r.t);
      if (!tr.struck && r.t >= SET_CONTACT * SET_SECONDS) { if (job.canPut(tr.cell)) this.strike(job, m); else tr.t -= step; }
    } else if (role) { // a lift: from the stack (fetch), at the wall (pull), at the stack again (put down)
      acts.pose(mob, "lift", r.t);
      if (r.t >= LIFT_SECONDS / 2) this.liftContact(crew, job, m, role, step);
    } else if (r.carry) acts.holdCarry(mob, {prop: r.carry}); else if (mob.posedAct) acts.unpose(mob);
    dressProp(mob.model, tr.unit); mob.model.parts[`g_${tr.unit}`].visible = tr.lifted && !tr.struck; // the block in the arms: from the lift until the blow (or until it is put down)
    this.hammerInHand(mob, m.hasHammer);
    if (tr.t >= tr.total) { m.pos = [r.x, r.z]; m.trip = null; }
  }

  /** Command. The middle of a lift: the block comes off the stack (and the hammer beside it), or comes out of the wall (when its turn is), or is put down on the stack. */
  liftContact(crew, job, m, role, step) {
    const tr = m.trip;
    if (role === ROLE.fetch && !tr.lifted) {
      tr.lifted = true; this.rt.goodsShow.lend(job.townId, tr.good, 1);
      if (!m.hasHammer) { m.hasHammer = true; crew.hammer.visible = false; }
    } else if (role === ROLE.pull && !tr.lifted) { if (job.canPut(tr.cell)) this.pull(job, tr); else tr.t -= step; }
    else if (role === ROLE.stack) tr.struck = true;
  }

  /** Command. Shows or hides the hammer in the right hand: the builder who lifted it from the stack keeps it for the job. */
  hammerInHand(mob, held) { dressProp(mob.model, "bighammer"); mob.model.parts.g_bighammer.visible = held; }

  /** Command. The block comes out of the world and is in the arms; a quiet tap. */
  pull(job, tr) {
    const [x, y, z] = tr.cell;
    tr.lifted = true;
    job.put(tr.cell);
    this.g.sound("hammer_tap", x + 0.5, y + 0.5, z + 0.5, {volume: PULL_VOLUME});
  }

  /** Command. The hammer lands: the block is in the world on this frame, the recorded sound plays on it, a few sparks, the stack shows its block again as the sim's stock says. */
  strike(job, m) {
    const tr = m.trip, [x, y, z] = tr.cell;
    tr.struck = true;
    job.put(tr.cell);
    this.g.sound("hammer_tap", x + 0.5, y + 0.5, z + 0.5, {volume: 0.6});
    this.g.particles.burst([x + 0.5, y + 0.5, z + 0.5], [0.9, 0.85, 0.7], 6, 2, 0.05, 0.4, 6);
    if (tr.lifted) this.rt.goodsShow.lend(job.townId, tr.good, -1);
  }

  /** Command. A builder with nothing to carry stands where they last set a block. */
  idle(m, acts, step) {
    const mob = m.mob;
    if (mob.posedAct) acts.unpose(mob);
    mob.state = "idle"; mob.doing = "is waiting for the next block to be paid for"; mob.body.vx = mob.body.vy = mob.body.vz = 0;
    this.g.mobs.animate(mob, step);
    this.hammerInHand(mob, m.hasHammer);
  }

  /** Command. Puts a creature where the trip has it: on the ground at (x, z) (the lot's own level on the varied land: paint.js standLevel), facing the way it walks, with the words for what it is doing. @param {object} town - the plan town of the job */
  stand(town, m, r, step) {
    const mob = m.mob;
    mob.body.x = r.x; mob.body.z = r.z; mob.body.y = standLevel(town, this.rt.ground, r.x, r.z) + 1; mob.yaw = Math.atan2(-r.dx, -r.dz);
    mob.state = r.moving ? "wander" : "idle";
    const take = m.trip?.take;
    mob.doing = r.act === "set" ? "is setting a block with the hammer" : r.act === "lift" ? (take ? "is taking a block out" : "is lifting a block from the stack") : r.carry ? (take ? "is carrying a block back to the stack" : "is carrying a block to the hole") : take ? "is going to the block to take it out" : "is going to the stack for a block";
    mob.body.vx = mob.body.vy = mob.body.vz = 0;
    this.g.mobs.animate(mob, step);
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
