/**
 * The woods follow the sim, and the woodcutters act the change out where the player can see it. The truth is the town's cumulative wood (snapshot `produced.wood`): woods.js says which trees
 * are down and how far the next is cut; here that is drawn. Near the player the cut deepens only when a blow LANDS (the activities.js contact, so the block changes on the impact frame
 * and the sound is the same frame's), a woodcutter swings while the town's wood is ahead of the cut and leans on the axe while it is not, and the last stroke has the tree tip over (workfx.js)
 * and crash down (town_tree_fall). Out of sight nothing is acted: the picture is what the amounts say. A jump in time shows the right stumps at once.
 *
 * Glossary: done = strokes struck so far in a town's wood (a monotone count; q = done / STROKES_PER_TREE trees are down); target = strokes the shown wood calls for (worksync.js); watched = a woodcutter
 * of the town was in sight lately; falling = a tree in the air (drawn by workfx.js, its plot shows a stump until it lands).
 */
import {strokesOf, STROKES_PER_TREE, groveItems, standAt, stageOf, haulTarget} from "./woods.js";
import {findPath} from "./pathfind.js";
import {PitView} from "./pitview.js";
import {PIT_GOOD} from "./pits.js";
import {workShare, shownAmount, settleDone, WATCH_GRACE} from "./worksync.js";
import {WorkFx, FALL_SECONDS} from "./workfx.js";
import {idOf} from "./paint.js";
import {WoodCrew} from "./woodcrew.js";
import {Shops} from "./shops.js";
import {FarmCrew} from "./farmcrew.js";
import {FishCrew} from "./fishcrew.js";
import {CRACK_STAGES} from "../../textures/cracks.js";
import {ARRIVED_GAP} from "./bodies.js";
import {FISH_JOB} from "./fishplans.js";

/** Blocks from the player beyond which no crack is drawn on the tree being cut (the worker is not posed there either: activities.js ANIM_RANGE). */
const CRACK_RANGE = 40;
/** Woodcutters that stand at one tree (behind it and on either side: woods.js standAt slots 0..2). */
const SPOTS_PER_TREE = 3;
/** Particles at a landing: count, speed (blocks/s), size, seconds alive, gravity. */
const LAND_PUFF = {count: 48, speed: 3, size: 0.22, life: 0.9, gravity: 6};
/** The falling tree's blocks are lit this fraction as bright as the world's blocks of the same tree are drawn (measured on frames just before and after a landing: mean green 122 falling, 108 landed), so the landing has no pop of brightness. */
const FALL_SHADE = 0.88;
/** Brightness (0..1) of the falling tree when the world is dark: never black. */
const MIN_LIGHT = 0.12;

/**
 * Pure function. Whether a body did the work of a plan step: it stands at the step's place (within ARRIVED_GAP, bodies.js) and its act was not cut off. A step with no place (a walk) is not work at a place: true.
 * @param {{x: number, z: number}|undefined} st - the step's standing place @param {{x: number, z: number}} body @param {object|null|undefined} interrupt - `e.bd.interrupt`
 * @returns {boolean}
 * @example workDone({x: 10.5, z: 4.5}, {x: 10.6, z: 4.4}, null) // true
 * @example workDone({x: 10.5, z: 4.5}, {x: 14, z: 4.4}, null) // false (the body is not there)
 * @example workDone({x: 10.5, z: 4.5}, {x: 10.5, z: 4.5}, {act: "pick"}) // false (cut off)
 */
export function workDone(st, body, interrupt) {
  if (interrupt) return false;
  return !st || Math.hypot(body.x - st.x, body.z - st.z) <= ARRIVED_GAP;
}

export class WorkView {
  /** @param {object} rt - the FrontierRuntime */
  constructor(rt) {
    this.rt = rt; this.g = rt.g; this.fx = new WorkFx(rt.g); this.pits = new PitView(rt, this.fx); // the quarries and mines (pitview.js)
    this.towns = new Map(); // town id -> {grove, cum, prev, day, done, target, watched, falling, qDrawn}
    this.crew = new WoodCrew(this); // the woodcutters on the rig (woodcrew.js)
    this.shops = new Shops(this); // the workshop trades on the rig (shops.js)
    this.farmers = new FarmCrew(this); // the farmers' racks, tools and stacks (farmcrew.js)
    this.fishers = new FishCrew(this); // the fishers' racks, baskets, heap and line (fishcrew.js)
    this.dirty = false;
  }

  /** Query. The activity clock (seconds the work animations have run, activities.js). */
  get now() { return this.rt.avatars?.acts.now ?? 0; }

  /** Query. The woods site of a town for the rounds (workrounds.js): its grove and this view, or null when the town has none. @param {number} townId */
  woodSite(townId) { const grove = this.groveOf(townId); return grove ? {grove, view: this} : null; }

  /** Query. The grove the drawn woodcutters work (the rig's plans, the painter's stages of its trees), or null: when woodcutters work by errands (actorwork.js `converted`) the trees are real and nothing here paints or plays them. @param {number} townId */
  groveOf(townId) { return this.rt.actors?.converted("woodcutter") ? null : this.rt.ground.groves.find(g => g.town === townId); }

  /** Query. The record of a town's wood, made on first need. */
  town(id) {
    if (!this.towns.has(id)) { const grove = this.groveOf(id); this.towns.set(id, {grove, cum: 0, stock: 0, shown: 0, prev: 0, day: null, done: 0, target: 0, watched: -Infinity, falling: new Map(), qDrawn: -1, hauledQ: -1, hauled: 0, delivered: 0, claimed: 0, haulWanted: 0, hauler: null}); }
    return this.towns.get(id);
  }

  /** Command. Takes a snapshot: each town's cumulative wood, and (when exactly a day passed) yesterday's, so the day's output is acted out through the day. @param {{day: number, towns: Array<{id: number, produced: Object<string, number>}>}} snap */
  take(snap) {
    this.pits.take(snap);
    this.shops.take(snap);
    this.fishers.take(snap);
    for (const t of snap.towns) {
      const s = this.town(t.id);
      if (!s.grove) continue;
      if (t.produced?.wood === undefined) throw new Error(`workview: town ${t.id} of the snapshot has no produced.wood (the sim's cumulative output)`);
      if (s.day === null) { s.prev = t.produced.wood; s.done = strokesOf(t.produced.wood); }
      else if (snap.day === s.day + 1) s.prev = s.cum;
      else if (snap.day !== s.day) s.prev = t.produced.wood; // a jump: no day to act out
      s.cum = t.produced.wood; s.stock = t.stock.wood; s.day = snap.day;
    }
  }

  /**
   * Command. A person with a real body is at their trade: the place they work at is watched (the body's strokes ARE the work, nothing is settled to the sim's amount over it). Where nobody has a body (beyond
   * the radius bodies exist in: life.js HIDE_RADIUS) the place stays unwatched and follows the sim, so "near" is exactly where bodies are. Mutates the watched stamp of the person's place.
   * @param {{person: {id: number, job: string}, town: {id: number}}} e
   */
  watchWorker(e) {
    const job = e.person.job, town = e.town.id;
    if (job === "woodcutter") { const s = this.towns.get(town); if (s) s.watched = this.now; }
    else if (job in PIT_GOOD) this.pits.seen(e, "pick");
    else if (job === FISH_JOB) this.fishers.watchTown(town);
    else if (this.shops.crews.has(job)) this.shops.ledger(town, job).watched = this.now;
  }

  /**
   * Command. The plan of a person's crew work waits `dt` seconds (the origin of its clock moves on): the body is not where the plan's figure stands, or was cut off, so no blow, grip or release of the plan may land meanwhile (day/emergent.js after). A person with no crew worker is not touched.
   * Mutates `t0` of the person's worker in the woods, pits, workshop trades and fishers.
   * @param {number} personId @param {number} dt - game seconds
   */
  hold(personId, dt) {
    for (const crew of [this.crew, this.pits.crew, this.fishers, ...this.shops.crews.values()]) { const w = crew.workers.get(personId); if (w) w.t0 += dt; }
  }

  /** Command. In a near town the bodies' strokes ARE the work: the grove, pits, shops and fish of the town are watched now (nothing is settled to the sim's amount over a body at work). @param {number} townId @param {number} now */
  watchTown(townId, now) {
    const s = this.towns.get(townId);
    if (s) s.watched = now;
    this.pits.watchTown(townId); this.shops.watchTown(townId); this.fishers.watchTown(townId);
  }

  /** Command. One frame: moves each town's shown wood on, settles the cut, runs the falling trees, draws the cracks, and gives the live world the trees' items when they changed. @param {number} dt */
  update(dt) {
    if (!this.rt.state) return;
    const now = this.now, share = workShare(this.rt.timeOfDay()), p = this.g.player.body;
    if (this.nearAll) for (const town of this.rt.plan.towns) this.watchTown(town.id, now);
    for (const s of this.towns.values()) {
      if (!s.grove || s.day === null) continue;
      s.shown = shownAmount(s.prev, s.cum, share); s.target = strokesOf(s.shown);
      const done = settleDone(s.done, s.target, now - s.watched < WATCH_GRACE);
      if (done !== s.done) s.done = done;
      const q = Math.floor(s.done / STROKES_PER_TREE);
      if (q !== s.qDrawn) { s.qDrawn = q; this.dirty = true; }
      this.settleHaul(s, q, now - s.watched < WATCH_GRACE);
      for (const [plot, f] of s.falling) this.advanceFall(s, plot, f, now);
      this.showCrack(s, p);
    }
    this.pits.update(dt);
    this.shops.update();
    this.fishers.update();
    if (this.dirty || this.pits.dirty) this.pushItems();
  }

  /** Query. The felled tree whose logs lie on the ground now (the one that came down last, once it has landed), or null. @param {object} s - town record @param {number} q - trees felled */
  lyingTree(s, q) {
    const n = s.grove.trees.length, tree = q > 0 ? s.grove.trees[(q - 1) % n] : null;
    return tree && stageOf(tree.p, n, q) === "logs" && !s.falling.has(tree.p) ? tree : null;
  }

  /**
   * Command. Keeps the carried-off logs of the lying tree true to the sim: the sim's strokes on the next tree decide how many are gone (woods.js haulTarget). Out of sight that is the picture;
   * in sight a woodcutter carries them off one by one (haulerStep) and `hauled` follows the pickups, never past the target. A new tree down starts the count again.
   * @param {object} s - town record @param {number} q - trees felled @param {boolean} watched
   */
  settleHaul(s, q, watched) {
    const first = s.hauledQ === undefined; // first sight of the grove: it is what the amount says (the logs already carried off as far as the sim's strokes say), not a heap nobody has touched
    if (q !== s.hauledQ) { s.hauledQ = q; s.hauled = 0; s.delivered = 0; s.claimed = 0; s.hauler = null; this.dirty = true; }
    const lying = this.lyingTree(s, q);
    s.haulWanted = lying ? haulTarget(s.done % STROKES_PER_TREE, lying.trunk - 1) : 0;
    if (first) { s.hauled = s.claimed = s.delivered = s.haulWanted; }
    if (!watched && s.hauled !== s.haulWanted) { s.hauled = s.claimed = s.delivered = s.haulWanted; s.hauler = null; this.dirty = true; }
  }

  /** Query. A walkable route from a point to a point through the town's streets (pathfind.js; straight when nothing is in the way). @param {number} townId @param {number[]} from @param {number[]} to @returns {number[][]} waypoints */
  routeOf(townId, from, to) {
    const town = this.rt.plan.towns.find(t => t.id === townId);
    return findPath(this.rt.avatars.openOf(town), from, to) ?? [to];
  }

  /** Command. Draws or removes the crack on the base block of the tree being cut. */
  showCrack(s, p) {
    const n = s.grove.trees.length, tree = s.grove.trees[Math.floor(s.done / STROKES_PER_TREE) % n], strokes = s.done % STROKES_PER_TREE;
    const near = Math.hypot(p.x - tree.x, p.z - tree.z) < CRACK_RANGE;
    this.fx.crack(`t${s.grove.town}`, [tree.x, tree.h + 1, tree.z], near && strokes > 0 ? Math.floor(strokes / STROKES_PER_TREE * CRACK_STAGES) : -1);
  }

  /** Command. Gives the live world the items of every grove at its felled count. */
  pushItems() {
    this.dirty = false;
    const items = [];
    for (const s of this.towns.values()) if (s.grove) items.push(...groveItems(s.grove, Math.floor(s.done / STROKES_PER_TREE), new Set(s.falling.keys()), this.rt.ground.heightAt, idOf, s.hauled));
    items.push(...this.pits.items());
    this.rt.live.setWorks(items);
  }

  /** Command. A tree in the air: tipped by the clock, landed when its time is up (the plot then shows its logs). */
  advanceFall(s, plot, f, now) {
    const k = (now - f.t0) / FALL_SECONDS, tree = f.tree;
    if (k >= 1) {
      s.falling.delete(plot); this.fx.endFall(`${s.grove.town}:${plot}`); this.dirty = true;
      const [dx, dz] = tree.dir;
      this.g.particles.burst([tree.x + 0.5 + dx * (tree.trunk - 1), tree.h + 1.5, tree.z + 0.5 + dz * (tree.trunk - 1)], [0.4, 0.55, 0.25], LAND_PUFF.count, LAND_PUFF.speed, LAND_PUFF.size, LAND_PUFF.life, LAND_PUFF.gravity); // the crown lands in a puff of leaves
      return;
    }
    const light = this.rt.avatars.acts.lightAt(tree.x + 0.5, tree.h + 2, tree.z + 0.5);
    this.fx.fall(`${s.grove.town}:${plot}`, tree, k, Math.max(MIN_LIGHT, light) * FALL_SHADE);
  }

  /** Command. A figure was posed for an act in sight: its town's wood is watched. @param {{person: {job: string}, town: {id: number}}} e @param {string} act */
  seen(e, act) { this.pits.seen(e, act); this.shops.seen(e, act); this.fishers.seen(e, act); if (act === "fell" || act === "fell_wait") { const s = this.towns.get(e.town.id); if (s) s.watched = this.now; } }

  /**
   * Command. An event of a plan on the rig (woodcrew.js event): a blow, a hand closing or opening. It counts as work only when the body did it: at the plan's standing place (within the body layer's
   * arrived gap) and not cut off (`e.bd.interrupt`). The plan runs on the clock; a body that has not got there yet has not worked (the sim's strokes owed stay owed). Mutates the crews' records.
   * @param {object} e @param {object} ev @param {object} mob
   */
  rigEvent(e, ev, mob) {
    if (!workDone(ev.step.st, mob.body, e.bd?.interrupt)) return;
    const done = e.day?.outcome; if (done) { const key = ev.type + ":" + (ev.step.tool ?? ev.step.kind); done.events[key] = (done.events[key] ?? 0) + 1; } // the day's record: what the body's hands did (hit:axe, hit:pick, close:..., open:...)
    this.crewEvent(e, ev, mob);
  }

  /** Command. Hands an event to the crew of the person's trade. @param {object} e @param {object} ev @param {object} mob */
  crewEvent(e, ev, mob) { if (e.person.job === "woodcutter") this.crew.event(e, ev, mob); else if (e.person.job === "farmer") this.farmers.event(e, ev, mob); else if (e.person.job === "fisher") this.fishers.event(e, ev); else if (e.person.job in PIT_GOOD) this.pits.crew.event(e, ev, mob); else this.shops.event(e, ev, mob); }


  /**
   * Query. Where a woodcutter of a town works: three stand about the tree being cut (SPOTS_PER_TREE, behind it and on either side); when the crew is bigger a second group waits at the next tree, standing
   * ready, and takes over when this one comes down (the groups swap with each tree).
   * @param {number} townId @param {number} slot - the woodcutter's turn in the crew
   * @returns {{tree: object, active: boolean, stand: number[], face: number[]}} active = this is the tree being cut
   */
  stationOf(townId, slot) {
    const s = this.town(townId), trees = s.grove.trees, n = trees.length, q = Math.floor(s.done / STROKES_PER_TREE);
    const groups = Math.ceil((this.rt.state.people[townId] ?? []).filter(p => p.job === "woodcutter").length / SPOTS_PER_TREE), group = Math.floor(slot / SPOTS_PER_TREE);
    const waits = groups > 1 && group % 2 !== q % 2 && stageOf((q + 1) % n, n, q) === "full"; // a standing next tree to wait at
    const tree = trees[(q + (waits ? 1 : 0)) % n];
    return {tree, active: !waits, ...standAt(tree, slot % SPOTS_PER_TREE)};
  }

  /** Query. Where a woodcutter of a town begins a stretch: at the rack where their axe is kept, at the grove's landing (woodcrew.js). @param {number} townId @param {number} slot @returns {{stand: number[], face: number[]}} */
  startOf(townId, slot) { return this.crew.startOf(townId, slot); }

  /**
   * Command. Where a woodcutter is and what they do, for the round (rounds.js `live` step): the rig plan of the crew (woodcrew.js).
   * @param {number} personId @param {number} townId @param {number} slot @param {number} k - seconds since the stretch began @param {number} left - seconds the stretch has left
   * @returns {object} the place, with the plan to pose (`rig`)
   */
  woodcutterAt(personId, townId, slot, k, left) { return this.crew.woodcutterAt(personId, townId, slot, k, left); }

  /**
   * Command. A blow of the axe landed on the standing tree (woodcrew.js fellBlow): the cut deepens by one stroke; the last stroke fells the tree: it tips over and the sound is played.
   * @param {object} s - town record @param {{person: {id: number}, town: {id: number}}} e
   */
  stroke(s) {
    s.done++;
    const n = s.grove.trees.length, q = Math.floor(s.done / STROKES_PER_TREE);
    if (s.done % STROKES_PER_TREE === 0) { // the last stroke: the tree tips over
      const tree = s.grove.trees[(q - 1) % n];
      s.falling.set(tree.p, {t0: this.now, tree}); s.qDrawn = q; this.dirty = true;
      this.g.sound("town_tree_fall", tree.x + 0.5, tree.h + 2, tree.z + 0.5, {volume: 1, land: FALL_SECONDS}); // the crash is timed to the trunk landing (sfx/town.js treeFallPlay)
    }
    this.showCrack(s, this.g.player.body);
  }

  /** Command. Removes what the work drew (leaving the world). */
  dispose() { this.pits.dispose(); this.fx.dispose(); }
}
