/**
 * The woods follow the sim, and the woodcutters act the change out where the player can see it. The truth is the town's cumulative wood (snapshot `produced.wood`): woods.js says which trees
 * are down and how far the next is cut; here that is drawn. Near the player the cut deepens only when a blow LANDS (the activities.js contact, so the block changes on the impact frame
 * and the sound is the same frame's), a woodcutter swings while the town's wood is ahead of the cut and leans on the axe while it is not, and the last stroke has the tree tip over (workfx.js)
 * and crash down (town_tree_fall). Out of sight nothing is acted: the picture is what the amounts say. A jump in time shows the right stumps at once.
 *
 * Glossary: done = strokes struck so far in a town's wood (a monotone count; q = done / STROKES_PER_TREE trees are down); target = strokes the shown wood calls for (worksync.js); watched = a woodcutter
 * of the town was in sight lately; falling = a tree in the air (drawn by workfx.js, its plot shows a stump until it lands).
 */
import {strokesOf, STROKES_PER_TREE, groveItems, standAt, stageOf} from "./woods.js";
import {workShare, shownAmount, settleDone, WATCH_GRACE} from "./worksync.js";
import {WorkFx, FALL_SECONDS, TREE_HEX} from "./workfx.js";
import {ROUND_WALK_SPEED} from "./rounds.js";
import {idOf} from "./paint.js";
import {WORK_CYCLE} from "./workacts.js";
import {CRACK_STAGES} from "../../textures/cracks.js";

/** Seconds of the axe swing (activities.js CYCLE.fell); a worker re-decides (swing again, or lean) at the end of each. */
const SWING_SECONDS = WORK_CYCLE.fell;
/** Blocks from the player beyond which no crack is drawn on the tree being cut (the worker is not posed there either: activities.js ANIM_RANGE). */
const CRACK_RANGE = 40;
/** Woodcutters that stand at one tree (behind it and on either side: woods.js standAt slots 0..2). */
const SPOTS_PER_TREE = 3;
/** Particles at a landing: count, speed (blocks/s), size, seconds alive, gravity. */
const LAND_PUFF = {count: 24, speed: 3, size: 0.12, life: 0.8, gravity: 6};
/** Brightness (0..1) of the falling tree when the world is dark: never black. */
const MIN_LIGHT = 0.12;

export class WorkView {
  /** @param {object} rt - the FrontierRuntime */
  constructor(rt) {
    this.rt = rt; this.g = rt.g; this.fx = new WorkFx(rt.g);
    this.towns = new Map(); // town id -> {grove, cum, prev, day, done, target, watched, falling, qDrawn}
    this.workers = new Map(); // person id -> {x, z, plot, mode, since, last}
    this.dirty = false;
  }

  /** Query. The activity clock (seconds the work animations have run, activities.js). */
  get now() { return this.rt.avatars?.acts.now ?? 0; }

  /** Query. The woods site of a town for the rounds (workrounds.js): its grove and this view, or null when the town has none. @param {number} townId */
  woodSite(townId) { const grove = this.rt.ground.groves.find(g => g.town === townId); return grove ? {grove, view: this} : null; }

  /** Query. The record of a town's wood, made on first need. */
  town(id) {
    if (!this.towns.has(id)) { const grove = this.rt.ground.groves.find(g => g.town === id); this.towns.set(id, {grove, cum: 0, prev: 0, day: null, done: 0, target: 0, watched: -Infinity, falling: new Map(), qDrawn: -1}); }
    return this.towns.get(id);
  }

  /** Command. Takes a snapshot: each town's cumulative wood, and (when exactly a day passed) yesterday's, so the day's output is acted out through the day. @param {{day: number, towns: Array<{id: number, produced: Object<string, number>}>}} snap */
  take(snap) {
    for (const t of snap.towns) {
      const s = this.town(t.id);
      if (!s.grove) continue;
      if (t.produced?.wood === undefined) throw new Error(`workview: town ${t.id} of the snapshot has no produced.wood (the sim's cumulative output)`);
      if (s.day === null) { s.prev = t.produced.wood; s.done = strokesOf(t.produced.wood); }
      else if (snap.day === s.day + 1) s.prev = s.cum;
      else if (snap.day !== s.day) s.prev = t.produced.wood; // a jump: no day to act out
      s.cum = t.produced.wood; s.day = snap.day;
    }
  }

  /** Command. One frame: moves each town's shown wood on, settles the cut, runs the falling trees, draws the cracks, and gives the live world the trees' items when they changed. @param {number} dt */
  update(dt) {
    if (!this.rt.state) return;
    const now = this.now, share = workShare(this.rt.timeOfDay()), p = this.g.player.body;
    for (const s of this.towns.values()) {
      if (!s.grove || s.day === null) continue;
      s.target = strokesOf(shownAmount(s.prev, s.cum, share));
      const done = settleDone(s.done, s.target, now - s.watched < WATCH_GRACE);
      if (done !== s.done) s.done = done;
      const q = Math.floor(s.done / STROKES_PER_TREE);
      if (q !== s.qDrawn) { s.qDrawn = q; this.dirty = true; }
      for (const [plot, f] of s.falling) this.advanceFall(s, plot, f, now);
      this.showCrack(s, p);
    }
    if (this.dirty) this.pushItems();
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
    for (const s of this.towns.values()) if (s.grove) items.push(...groveItems(s.grove, Math.floor(s.done / STROKES_PER_TREE), new Set(s.falling.keys()), this.rt.ground.heightAt, idOf));
    this.rt.live.setWorks(items);
  }

  /** Command. A tree in the air: tipped by the clock, landed when its time is up (the plot then shows its logs). */
  advanceFall(s, plot, f, now) {
    const k = (now - f.t0) / FALL_SECONDS, tree = f.tree;
    if (k >= 1) {
      s.falling.delete(plot); this.fx.endFall(`${s.grove.town}:${plot}`); this.dirty = true;
      const [dx, dz] = tree.dir, reach = tree.trunk / 2;
      this.g.particles.burst([tree.x + 0.5 + dx * reach, tree.h + 1.2, tree.z + 0.5 + dz * reach], [0.4, 0.55, 0.25], LAND_PUFF.count, LAND_PUFF.speed, LAND_PUFF.size, LAND_PUFF.life, LAND_PUFF.gravity); // the crown lands in a puff of leaves
      return;
    }
    const light = this.rt.avatars.acts.lightAt(tree.x + 0.5, tree.h + 2, tree.z + 0.5);
    this.fx.fall(`${s.grove.town}:${plot}`, tree, k, Math.max(MIN_LIGHT, light), tree.leaves.startsWith("pine") ? TREE_HEX.pine : tree.leaves.startsWith("acacia") ? TREE_HEX.acacia : TREE_HEX.leaves);
  }

  /** Command. A figure was posed for an act in sight: its town's wood is watched. @param {{person: {job: string}, town: {id: number}}} e @param {string} act */
  seen(e, act) { if (act === "fell" || act === "fell_wait") { const s = this.towns.get(e.town.id); if (s) s.watched = this.now; } }

  /**
   * Command. A blow landed (the contact frame of the act): the cut deepens by one stroke when the town's wood is ahead of it; the last stroke fells the tree: it tips over and the sound is played.
   * @param {{person: {id: number, job: string}, town: {id: number}}} e @param {string} act @param {{body: {x: number, y: number, z: number}}} mob
   */
  impact(e, act, mob) {
    if (act !== "fell" || e.person.job !== "woodcutter") return;
    const s = this.towns.get(e.town.id), w = this.workers.get(e.person.id);
    if (!s?.grove || !w || w.mode !== "chop" || s.done >= s.target) return;
    s.done++;
    const n = s.grove.trees.length, q = Math.floor(s.done / STROKES_PER_TREE);
    if (s.done % STROKES_PER_TREE === 0) { // the last stroke: the tree tips over
      const tree = s.grove.trees[(q - 1) % n];
      s.falling.set(tree.p, {t0: this.now, tree}); s.qDrawn = q; this.dirty = true;
      this.g.sound("town_tree_fall", tree.x + 0.5, tree.h + 2, tree.z + 0.5, {volume: 1});
    }
    this.showCrack(s, this.g.player.body);
  }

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

  /** Query. Where a woodcutter of a town stands now and the point they face. @param {number} townId @param {number} slot */
  standNow(townId, slot) { const {stand, face} = this.stationOf(townId, slot); return {stand, face}; }

  /**
   * Command. Where a woodcutter is and what they do, for the round (rounds.js `live` step): walking to the tree being cut (the next one when one has fallen), swinging while the cut is behind
   * the sim, leaning on the axe while it is not. Advances the worker by the clock since the last call (calls within a frame change nothing).
   * @param {number} personId @param {number} townId @param {number} slot
   * @returns {{x: number, z: number, dx: number, dz: number, moving: boolean, act: string|null, t: number}}
   */
  woodcutterAt(personId, townId, slot) {
    const s = this.town(townId), now = this.now, {tree, active, stand, face} = this.stationOf(townId, slot), spot = {stand, face};
    let w = this.workers.get(personId);
    if (!w) { w = {x: spot.stand[0], z: spot.stand[1], plot: tree.p, mode: "wait", since: now, last: now}; this.workers.set(personId, w); }
    const dt = Math.max(0, now - w.last); w.last = now;
    if (w.plot !== tree.p) { w.plot = tree.p; w.mode = "walk"; }
    const behind = active && s.done < s.target;
    if (w.mode === "walk") {
      const dx = spot.stand[0] - w.x, dz = spot.stand[1] - w.z, dist = Math.hypot(dx, dz), step = ROUND_WALK_SPEED * dt;
      if (step >= dist) { w.x = spot.stand[0]; w.z = spot.stand[1]; w.mode = "wait"; w.since = now; } else { w.x += dx / dist * step; w.z += dz / dist * step; }
    }
    if (w.mode === "wait" && behind) { w.mode = "chop"; w.since = now; }
    else if (w.mode === "chop" && now - w.since >= SWING_SECONDS) { w.mode = behind ? "chop" : "wait"; w.since = now; }
    const facing = w.mode === "walk" ? [spot.stand[0] - w.x, spot.stand[1] - w.z] : [spot.face[0] - w.x, spot.face[1] - w.z];
    return {x: w.x, z: w.z, dx: facing[0], dz: facing[1], moving: w.mode === "walk", act: w.mode === "walk" ? null : w.mode === "chop" ? "fell" : "fell_wait", t: now - w.since};
  }

  /** Command. Removes what the work drew (leaving the world). */
  dispose() { this.fx.dispose(); }
}
