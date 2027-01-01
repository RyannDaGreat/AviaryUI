/**
 * DEATH ON THE BODY (mind8, job 3; main's ruling, not approved by the owner). When the sim logs a "died" event of a person who has a body near the player, the body does not vanish: it falls where it stands and LIES until kin bury it
 * (burial.js: the duty of the household). Its pack lies beside it as drops marked for the estate (ESTATE_TAG: actor.collect skips them; only the kin's duty gathers them). The sim moved the goods to the heirs at the death
 * (v9/packs.js packToEstate, the estate rule): nothing is booked near (kernel11), only the real items move. The dead person's errands, pack watch and mend are ended. A death far from the player needs nothing here.
 * Glossary: corpse = the record of one dead body {e, name, kin, phase, goods, carrier, grave, diedAt, times}; phase = goods (gather the things) | lift (lift the body) | carry (walk it to the grave) | bury | home (carry the things home and put them in the house crate) | done;
 * kin = a working-age member of the dead person's household with a body; dying = e.dying {t}: the entry's body is falling or lying.
 * Every number here is invented, not approved by the owner.
 */
import {estateTag} from "../../droplist.js";
import {graveSpot, deathsOf} from "./graves.js";
import {Errand, pickUp} from "../../actor/errands.js";
import {bodyWalker, nearMobStep} from "./actorwork.js";
import {firstWitness} from "./sight.js";
import {TELL_SECONDS, TALK_RANGE} from "./talk.js";
import {itemKeyOfBlock} from "./crewstock.js";
import {ofWorkingAge} from "./tradeerrands.js";
import {sameHousehold, tierOf, TIER, STONE_KEY} from "./burial.js";

/** Seconds the body takes to tip over onto its back (the villagers' own pose: scenes/stage.js LYING_ANGLE). Invented, not approved by the owner. */
export const FALL_SECONDS = 1.2;
/** The angle (radians) a fallen body lies at (on its back), and the blocks its lying body sinks: the same as the fallen zombie's (scenes/stage.js). */
export const LYING_ANGLE = 1.5, LYING_SINK = 0.15;
/** Blocks over the body the estate drops appear (so they fall onto the ground beside it), and over the carrier's feet the carried body is held. */
const DROP_HEIGHT = 0.4, CARRY_HEIGHT = 0.9;
/** Blocks, sideways from the headstone's cell, where the burying stands: the free column between two headstones (graves.js GRAVE_STEP is 2), and into the mound. */
const STAND_DX = 1.5, STAND_DZ = 1.5; // beside the pit (the mound cell one block beyond the stone): the earth that is dug lies within the pickup radius
/** Blocks from the headstone cell to the pit (graves.js: the mound lies one block beyond the stone), seconds the body takes to be laid in it, and seconds between looks for who sees a body. Invented, not approved by the owner. */
/** Blocks below the pit floor the laid body rests at (its whole height under the floor: the pit is empty to fill). */
const BODY_DEPTH = 2;
const PIT_DZ = 1, LAY_SECONDS = 4, SPREAD_EVERY = 1, CLIMB_SECONDS = 1;

/**
 * Pure function. How far the body has fallen after `t` seconds: 0 standing, 1 lying.
 * @param {number} t - seconds since the death @returns {number} 0..1
 * @example fallOf(0.6) // 0.5 (halfway over)
 * @example fallOf(5) // 1
 * @example fallOf(0) // 0
 */
export const fallOf = t => Math.min(1, Math.max(0, t / FALL_SECONDS));

/**
 * Pure function. The stacks a pack holds (non-empty slots), as plain copies.
 * @param {Array<{id: number, n: number, dur?: number}|null>} slots @returns {Array<{id: number, n: number}>}
 * @example stacksOf([null, {id: 5, n: 3}, null, {id: 7, n: 1, dur: 20}]) // [{id: 5, n: 3}, {id: 7, n: 1, dur: 20}]
 */
export const stacksOf = slots => slots.filter(Boolean).map(s => ({...s}));

/**
 * Pure function. Where the burying stands for the nth grave of a town: the free column beside the headstone (graves.js graveSpot).
 * @param {{cx: number, cz: number, reach: number, wall: number}} town @param {number} n @returns {number[]} [x, z] (blocks)
 * @example graveStand({grave: [92, 244, 107, 283]}, 0) // [93.5, 245.5]
 */
export const graveStand = (town, n) => { const [x, z] = graveSpot(town, n); return [x + STAND_DX, z + STAND_DZ]; };

export class Deaths {
  /**
   * @param {object} av - the Avatars (life.js) @param {number} hideRadius - blocks from the player beyond which a lying body is taken from the world (the creatures' own range)
   */
  constructor(av, hideRadius) {
    this.av = av; this.hideRadius = hideRadius;
    /** @type {Map<number, object>} person id -> corpse */
    this.corpses = new Map();
    /** @type {Map<number, {errand: object, e: object, c: object, done: Function, note: string|null}>} the errands under way by person id (a witness telling, or kin burying) */
    this.errands = new Map();
    this.spreadT = 0;
  }

  /**
   * Query. Whether the sim has logged the death of the person.
   * @param {number} personId @returns {boolean}
   */
  diedIn(personId) { return this.av.rt.events.some(ev => ev.kind === "died" && ev.actors?.[0] === personId); }

  /**
   * Command. The body of `e` dies where it stands: its pack is laid beside it as estate drops (the pack's tap is cut first: the sim moved the goods already, so nothing is reported again), the desk stops watching
   * it, its errands and mend end, its day stops, and a corpse is recorded for the kin's duty. Mutates the entry (`dying`), the pack, the drops, the actor layer, the pack desk, `corpses`.
   * @param {object} e - an entry with a body
   */
  begin(e) {
    const rt = this.av.rt, id = e.person.id, b = e.mob.body, actor = rt.actors?.byPerson.get(id), town = rt.plan.towns.find(t => t.id === e.town.id);
    e.dying = {t: 0};
    e.goTo = null; e.goResult = null; e.mob.state = "idle";
    if (actor) {
      actor.inv.tap = null; // the sim moved the pack to the estate (pack_dropped): giving it up is no change to report
      for (const stack of stacksOf(actor.inv.slots)) rt.g.drops.spawn(stack, [b.x, b.y + DROP_HEIGHT, b.z], [0, 1.5, 0], estateTag(id));
      actor.inv.slots.fill(null);
      rt.packs?.watched.delete(actor.inv);
      for (const errand of [...rt.actors.errands]) if (errand.actor === actor) rt.actors.errands.delete(errand);
      rt.actors.byPerson.delete(id);
    }
    rt.actors?.mends.running.delete(id);
    const n = deathsOf(rt.events, e.town.id).findIndex(ev => ev.actors?.[0] === id), [gx, gz] = graveSpot(town, n);
    this.corpses.set(id, {e, name: e.person.name, kin: null, known: new Set(), witness: null, phase: "goods", goods: [], carrier: false, grave: graveStand(town, n), plot: [gx, gz], stone: null, pit: [gx, gz + PIT_DZ], diedAt: rt.clock, buriedAt: null, stuck: null, times: {}});
  }

  /** Command. A kin (person id) now knows of the death: remembered, and the time the first of them knew is kept. Mutates the corpse. @param {object} c - corpse @param {number} personId */
  learn(c, personId) { c.known.add(personId); c.times.known ??= this.av.rt.clock; }

  /**
   * Command. A person who is not kin sees the body and walks to a member of the household to say so; kin who see it, or are told, or whom the next morning finds, know. The witness path of the mends (mend.js: seen from SIGHT_RANGE
   * in the light, told by a walk and TELL_SECONDS, or known a night later), for a body. Mutates the corpses, `errands`, the cards.
   * @param {object} c - corpse
   */
  spread(c) {
    const rt = this.av.rt, mender = rt.mender, b = c.e.mob.body, town = rt.plan.towns.find(t => t.id === c.e.town.id), cell = [Math.floor(b.x), Math.floor(b.y), Math.floor(b.z)];
    const alive = [...this.av.entries.values()].filter(k => k.mob && !k.dying && ofWorkingAge(k.person)), household = alive.filter(k => sameHousehold(k.person, c.e.person)), kin = household.length ? household : alive.filter(k => tierOf(k.person, c.e.person) === TIER.friend); // who is told: the household; nobody of it with a body: the friends of the dead (main's ruling 12-30: friends who know of the death, then any witness)
    if (Math.floor(rt.clock) > Math.floor(c.diedAt)) for (const k of kin) this.learn(c, k.person.id); // a night later the household knows (the news went round in the evening)
    const seen = firstWitness(mender.outdoors(town).filter(p => p.id !== c.e.person.id && !this.errands.has(p.id)), [cell], mender.lightAt, mender.opaqueAt);
    if (seen && !c.witness) c.witness = seen.id;
    const w = c.witness === null ? null : this.av.entries.get(c.witness);
    if (!w?.mob) { c.witness = null; return; }
    if (kin.some(k => k === w)) { this.learn(c, w.person.id); c.witness = null; return; } // the household (or friends) saw it themselves
    this.learn(c, w.person.id); // a witness knows what he saw: with no one to tell, or no one who comes, he may take the burying himself (burial.js burierFor)
    const to = kin.filter(k => !c.known.has(k.person.id)).sort((p, q) => Math.hypot(p.mob.body.x - w.mob.body.x, p.mob.body.z - w.mob.body.z) - Math.hypot(q.mob.body.x - w.mob.body.x, q.mob.body.z - w.mob.body.z))[0];
    if (!to || this.errands.has(w.person.id) || rt.actors.mends.busyWhy(w) !== null) return; // nobody to tell, or the witness has other things to do: the news waits
    const steps = [nearMobStep(rt.g.world, to.mob, () => TALK_RANGE), {label: "tell", job: () => ({verb: "tell", seconds: TELL_SECONDS, finish: () => ({told: to.person.id})})}];
    this.errands.set(w.person.id, {errand: new Errand(rt.actors.actorOfPerson(w), steps, bodyWalker(w)), e: w, c, done: () => { this.learn(c, to.person.id); c.witness = null; }, note: `is walking to ${to.person.name} to say ${c.name} is dead`});
  }

  /**
   * Command. The kin digs the grave, lays the body and fills it, with the player's verbs: break the ground block of the pit (the dirt goes into the pack), lay the body (timed), set the ground block back. Starts an errand of the kin's actor.
   * Mutates `errands`, the cards. The headstone is drawn when it is done (runtime.js drawGraves); no stone is set by hand: the kin carries none.
   * @param {object} c - corpse @param {object} kin - the kin's entry
   */
  startBurying(c, kin) {
    const rt = this.av.rt, world = rt.g.world, [x, z] = c.pit, y = Math.floor(rt.ground.heightAt(x, z)), cell = {x, y, z}, ground = world.getBlock(x, y, z), key = itemKeyOfBlock(ground);
    if (!key) throw new Error(`frontier burial: no item for the ground block ${ground} at ${x},${y},${z}`);
    const stand = () => ({x: c.grave[0], y: this.av.standY(kin, c.grave[0], c.grave[1]), z: c.grave[1]});
    const steps = [
      {label: "walk to the grave", walk: stand},
      {label: "dig the grave", job: a => a.breakJob(cell)},
      {label: "step into the grave", walk: () => ({x: x + 0.5, y, z: z + 0.5})}, // the earth lies in the pit: only from inside it is it within the pickup radius (the player jumps in)
      {label: "drop into the grave", job: () => ({verb: "climb", seconds: CLIMB_SECONDS, finish: () => ({})})}, // the body falls the block (bodies.js: real gravity); the earth is picked up from the pit floor
      {label: "pick up the earth", job: pickUp},
      {label: "step out of the grave", walk: stand},
      {label: "lay the body", job: () => { c.carrier = false; Object.assign(c.e.mob.body, {x: x + 0.5, y, z: z + 0.5}); return {verb: "lay", seconds: LAY_SECONDS, finish: () => { c.e.mob.body.y = y - BODY_DEPTH; return {}; }}; }}, // lies in the pit for the laying, then rests under the ground the pit floor is (the pit must be free of it to be filled)
      {label: "fill the grave", job: a => a.placeJob(cell, key, {id: ground})},
    ];
    this.errands.set(kin.person.id, {errand: new Errand(rt.actors.actorOfPerson(kin), steps, bodyWalker(kin)), e: kin, c, done: () => this.buried(c), note: null});
  }

  /**
   * Query. The block cell where a grave's stone stands: on the grave's plot, one above the ground (graves.js graveSpot).
   * @param {object} c - corpse @returns {{x: number, y: number, z: number}}
   */
  stoneCell(c) { const [x, z] = c.plot; return {x, y: Math.floor(this.av.rt.ground.heightAt(x, z)) + 1, z}; }

  /**
   * Command. The kin sets a stone on the filled grave with the player's verbs (main's ruling 12-30, not approved by the owner): take a stone from their own house crate unless the pack holds one, walk to the grave, place the block (placeJob).
   * No stone is painted by the world. Starts an errand of the kin's actor. Mutates `errands`, the pack desk's crate registry, the corpse when it is done.
   * @param {object} c - corpse @param {object} kin - the kin's entry @param {{x: number, y: number, z: number}|null} crate - the house crate that holds the stone, null when the pack holds it
   */
  startStoning(c, kin, crate) {
    const rt = this.av.rt, cell = this.stoneCell(c), stand = () => ({x: c.grave[0], y: this.av.standY(kin, c.grave[0], c.grave[1]), z: c.grave[1]});
    const steps = [];
    if (crate) { rt.actors.mends.placeCrates({pair: {name: "house"}}, kin, [crate]); steps.push(...rt.actors.near(crate, [cell]), {label: "take a stone from the house crate", job: a => a.takeJob(crate, STONE_KEY, 1)}); } // the desk must know the crate before the take
    steps.push({label: "walk to the grave", walk: stand}, {label: "set the stone on the grave", job: a => a.placeJob(cell, STONE_KEY)});
    this.errands.set(kin.person.id, {errand: new Errand(rt.actors.actorOfPerson(kin), steps, bodyWalker(kin)), e: kin, c, done: () => { c.stone = "placed"; c.times.stoned = rt.clock; c.phase = "done"; }, note: null});
  }

  /** Command. The grave is filled: the body goes (under the earth). The stone is not drawn: it comes with the kin's own hands (startStoning). Mutates the corpse, the entries, the graves. @param {object} c - corpse */
  buried(c) {
    const rt = this.av.rt;
    this.remove(c.e); c.buriedAt = rt.clock; c.times.buried = rt.clock; c.phase = c.goods.length ? "home" : "stone";
    rt.drawGraves?.(); // a head town (tests) has no painter: the grave is the plan's, drawn only in the page
  }

  /**
   * Command. The errands of the kin and the witnesses go on a frame; a finished one calls its `done`; a refused one is said on the card, once, and the corpse waits (`stuck`). Mutates `errands`, the cards.
   * @param {number} dt
   */
  follow(dt) {
    const rt = this.av.rt;
    for (const [id, run] of [...this.errands]) {
      const {errand, e, c} = run;
      if (!e.mob) { errand.walker.release(); errand.actor.job = null; this.errands.delete(id); continue; } // the body is gone: the errand ends where it was
      if (!errand.over) { errand.update(dt); if (!errand.over) { if (run.note) rt.avatars.notes?.set(id, run.note); continue; } }
      this.errands.delete(id); rt.avatars.notes?.delete(id);
      if (errand.failed) { c.stuck = errand.failed.why; rt.avatars.notes?.set(id, `cannot bury ${c.name}: ${errand.failed.why}`); } else run.done();
    }
  }

  /**
   * Command. The body is taken from the world (buried, or beyond the creatures' range). Mutates the entries and the creatures.
   * @param {object} e - the dying entry
   */
  remove(e) {
    const av = this.av;
    av.perf.stop(e); av.g.mobs.remove(e.mob); e.mob = null; e.bd = null; av.entries.delete(e.person.id);
  }

  /**
   * Command. One frame: every lying body tips over; a carried body is held by its carrier; a body beyond the range from the player is taken from the world. Mutates the entries, the creatures, `corpses`.
   * @param {number} dt - game seconds
   */
  update(dt) {
    const av = this.av, p = av.g.player.body;
    this.follow(dt);
    if ((this.spreadT -= dt) <= 0) { this.spreadT = SPREAD_EVERY; for (const c of this.corpses.values()) if (c.buriedAt === null && c.e.mob) this.spread(c); }
    for (const e of [...av.entries.values()]) {
      if (!e.dying || !e.mob) continue;
      e.dying.t += dt;
      const m = e.mob, c = this.corpses.get(e.person.id), fall = fallOf(e.dying.t), carrier = c?.carrier ? av.entries.get(c.kin) : null;
      if (c?.carrier && !carrier?.mob) c.carrier = false; // the carrier is gone: the body lies where it was left
      if (carrier?.mob) Object.assign(m.body, {x: carrier.mob.body.x, y: carrier.mob.body.y + CARRY_HEIGHT, z: carrier.mob.body.z});
      m.model.group.rotation.x = LYING_ANGLE * fall; // tips over backwards (the model faces -z: +x rotation lays it on its back)
      m.model.group.position.set(m.body.x, m.body.y - fall * LYING_SINK, m.body.z);
      if (Math.hypot(p.x - m.body.x, p.z - m.body.z) > this.hideRadius) { this.remove(e); if (c) { c.buriedAt = av.rt.clock; c.far = true; c.phase = "done"; av.rt.drawGraves?.(); } } // beyond the range the body is gone from the near world: its grave is the plan's (drawn); not buried by anyone near, not booked: OPEN CASE (the far sim buries it)
    }
  }
}
