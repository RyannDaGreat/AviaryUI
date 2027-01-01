/**
 * The miners and quarrymen of the live Frontier, on the rig. Each frame of a working stretch, a miner is in one PLAN (rigplan.js, mineplans.js): take the pick from the rack outside the pit's door, go in and
 * down the ladder of the shaft to the rock face; strike the face while the sim's stone or ore is ahead of the blows; carry the broken rock up in the basket when a block lies broken and nobody else is
 * carrying one, and tip it on the heap in the yard; bring the pick back to the rack before the stretch ends. The sim decides WHAT is due (pitview.js: blows owed, blocks to carry); this file decides who does
 * it, when, and how it is played. The drawn amounts are a pure function of the sim's goods plus what is in a hand: the heap is the blocks tipped on it less what the town has used since (stock less production, shared by the pits), and the
 * rubble on the gallery floor is the broken blocks not yet lifted.
 *
 * Glossary: stretch = one working leg of the day (schedule.js LEGS); k = seconds since the miner arrived at the rack to begin it; left = seconds the stretch has left; plan = rigplan.js; group = the miner's
 * turn among the miners of one pit (0 strikes the face, the others carry rubble); mode = what the person is in: fetch (pick from the rack, down to the face), work (standing ready at the face), pick (striking),
 * closing (the last stroke is finished), shift (walking to the next face), haul (carrying one block of rubble out and back), return (pick back to the rack), done (at the rack, nothing to do till the next stretch).
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {planStats, sumStats, ZERO_STATS} from "./planstats.js";
import {lineOf, stateAt, runOf, TURN_SECONDS, CLIMB_SPEED} from "./rigplan.js";
import {strokesDone} from "./rigacts.js";
import {WEAR_SECONDS} from "./rigscene.js";
import {rackOf, frontageOf} from "./rigthings.js";
import {facePoint} from "./woodplans.js";
import {fetchPlan, strikePlan, shiftPlan, haulPlan, returnPlan, restPlan, basketSpot, loadSpot, tipSpot, heapSite, heapSlot, HEAP_MODELS} from "./mineplans.js";
import {digFace, pickStand, columnAt, FIRST_COLUMN, GALLERY_LIFT, STROKES_PER_BLOCK, hauledTarget, ladderStand} from "./pits.js";
import {doorOf} from "./paint.js";
import {ROUND_WALK_SPEED} from "./rounds.js";
import {WORK_FROM, RETIRED_AGE} from "./schedule.js";

/** What the card of a miner says while the sim has nothing for them to dig and the pick hangs on the rail (peoplecard.js knows the words). */
export const REST_DOING = "rests at the pit";
/** Seconds a worker's record may go without a call before it is stale: its tools are then back (nobody near the town: the person is not drawn, so nothing may be half-carried). */
const STALE_SECONDS = 4;
/** Blocks from a town beyond which its racks and heaps are not drawn (as goodsshow.js SHOW_NEAR). */
const SHOW_NEAR = 80;
/** Seconds kept free at the end of a stretch beyond the way back and the hanging of the pick, and the share a winding way may be longer than the straight line. Not approved by owner. */
const RETURN_MARGIN = 3, ROUTE_SLACK = 1.4;
/** Seconds the hanging of the pick on its peg takes (a take or a put: the turn, the hand opening and the arm coming back; rigacts.js TAKE_SECONDS) and the turns of the way back (to the ladder, off it, to the door). */
const PUT_SECONDS = 1.9, RETURN_TURNS = 3;
/** Blocks above the floor of the puff of a blow (the pick's head about 0.2 to 1.1 up on the low blow, 0.7 to 1.6 on the high), per layer. */
const CHIP_HEIGHT = {1: 0.6, 2: 1.2};
/** Puff of rock chips at a blow: rgb, count, speed, size, seconds, gravity (workacts.js CHIP). */
const CHIPS = [[0.62, 0.62, 0.64], 10, 2.5, 0.09, 0.5, 6];

/**
 * Pure function. What a body that collides with real blocks (body1's world/bodies.js) needs of a miner who is on the ladder: `needs` (the ladder cell the body is on, to be kept solid) and `climb` (the
 * body rides the ladder cell kinematically: y = y0 + (y1 - y0) * u). Null for every other step (the body then stands on `e.mob.body.y`).
 *
 * @param {{s: object, u: number, x: number, z: number}} at - stateAt of the plan (`s` the step, `u` seconds into it)
 * @returns {{needs: {cell: number[], kind: "climb", solid: true}, climb: {x: number, z: number, y0: number, y1: number, u: number}}|null} u = progress 0..1 (the turn before the climb is not progress)
 * @example climbHook({s: {kind: "climb", y0: 36, y1: 41}, u: 0.4 + 2.5 / 0.9, x: 10.4, z: 20.5}) // {needs: {cell: [10, 38, 20], kind: "climb", solid: true}, climb: {x: 10.4, z: 20.5, y0: 36, y1: 41, u: 0.5}}
 */
export const climbHook = ({s, u, x, z}) => {
  if (s.kind !== "climb") return null;
  const progress = Math.min(1, Math.max(0, (u - TURN_SECONDS) * CLIMB_SPEED / Math.abs(s.y1 - s.y0)));
  return {needs: {cell: [Math.floor(x), Math.floor(s.y0 + (s.y1 - s.y0) * progress), Math.floor(z)], kind: "climb", solid: true}, climb: {x, z, y0: s.y0, y1: s.y1, u: progress}};
};

/**
 * Pure function. The miners of a town of a job in crew order (schedule.js hasWork: of working age, and a pit of their job stands in the town), as the rounds count them.
 * @param {object[]} people @param {{lots: Array<{kind: string}>}} town @param {string} job @returns {object[]}
 * @example crewOf([{job: "miner", age: 30}, {job: "smith", age: 30}], {lots: [{kind: "workplace:miner"}]}, "miner").length // 1
 * @example crewOf([{job: "miner", age: 30}], {lots: []}, "miner").length // 0 (no pit: they have no work)
 */
export const crewOf = (people, town, job) => town.lots.some(l => l.kind === `workplace:${job}`) ? people.filter(p => p.job === job && p.age >= WORK_FROM && p.age < RETIRED_AGE) : [];

export class MineCrew {
  /** @param {import("./pitview.js").PitView} view */
  constructor(view) { this.view = view; this.workers = new Map(); this.past = new Map(); }

  /** Query. The world's y of the soles of a person at a point (the ground block's top). @param {number} x @param {number} z */
  groundAt(x, z) { return this.view.rt.ground.heightAt(Math.floor(x), Math.floor(z)) + 1; }

  /** Query. Where worker `group` of a pit keeps the pick (rigthings.js rackOf: on the doorstep row, three cells along the frontage). */
  rackFor(rec, group) { const [x, z] = doorOf(rec.lot).out; return rackOf(frontageOf(rec.lot), group, this.groundAt(x, z)); }

  /** Query. The heights of the soles on the lot's floor and in the gallery for a pit. @returns {{top: number, floor: number}} */
  levels(rec) { const top = this.groundAt(rec.origin[0], rec.origin[1]); return {top, floor: top + GALLERY_LIFT}; }

  /** Query. Where a miner of `group` stands in the gallery with the face after `blocks` broken: the striker at the pick's reach from the face, the others in the open column behind. @returns {{stand: number[], face: number[], layer: number, key: string}} */
  spotOf(rec, group, blocks) {
    const f = digFace(blocks), [ox, oz] = rec.origin, s = pickStand(f), column = columnAt(Math.max(0, FIRST_COLUMN + Math.floor(blocks / 2) - 1 - group));
    const face = [ox + 0.5 + f.col[0], oz + 0.5 + f.col[1]];
    if (group === 0) return {stand: [ox + 0.5 + s[0], oz + 0.5 + s[1]], face, layer: f.layer, key: `${f.col}|${f.layer}`};
    return {stand: [ox + 0.5 + column.dx, oz + 0.5 + column.dz], face, layer: f.layer, key: `crew${column.dx},${column.dz}`};
  }

  /** Query. Where a worker begins a stretch: at the rack (the spot of the person taking the pick, facing the peg). @returns {{stand: number[], face: number[]}} */
  startOf(rec, group) {
    const rack = this.rackFor(rec, group);
    return {stand: [rack.stand[0], rack.stand[1]], face: [rack.stand[0] - Math.sin(rack.yaw), rack.stand[1] - Math.cos(rack.yaw)]};
  }

  /** Query. A route (waypoints after `a`, up to `b`) through the town's streets. */
  outsideOf(townId) { return (a, b) => this.view.rt.work.routeOf(townId, a, b); }

  /** Query. The arguments the plans of a pit's worker have in common. */
  common(rec, group, personId) {
    const {top, floor} = this.levels(rec);
    return {lot: rec.lot, origin: rec.origin, rack: this.rackFor(rec, group), outside: this.outsideOf(rec.town), open: this.view.galleryOpen(rec), top, floor, pickId: `pick:${personId}`};
  }

  /** Query. Seconds to go back to the rack from a point in the gallery and hang the pick (a straight line stretched by ROUTE_SLACK until the way is found), with the margin. */
  returnSeconds(rec, group, from) {
    const {top, floor} = this.levels(rec), ladder = ladderStand(rec.origin).stand, [dx, dz] = doorOf(rec.lot).out, rack = this.rackFor(rec, group);
    const walked = (Math.hypot(ladder[0] - from[0], ladder[1] - from[1]) + Math.hypot(dx + 0.5 - ladder[0], dz + 0.5 - ladder[1]) + Math.hypot(rack.stand[0] - dx - 0.5, rack.stand[1] - dz - 0.5)) * ROUTE_SLACK;
    return walked / ROUND_WALK_SPEED + (top - floor) / CLIMB_SPEED + RETURN_TURNS * TURN_SECONDS + 2 * WEAR_SECONDS + PUT_SECONDS + RETURN_MARGIN;
  }

  /**
   * Command. Where a miner is and what they do (rounds.js `live` step): advances their plan by the clock, decides what comes next from the sim's state (pitview.js), and returns the place with the plan to pose.
   * @param {number} personId @param {number} townId @param {string} job @param {number} slot - the person's turn among the town's miners of the job @param {number} k - seconds since the stretch's first step began @param {number} [left] - seconds the stretch has left
   * @returns {{x: number, z: number, dx: number, dz: number, moving: boolean, act: null, t: number, carry: null, rig: {plan: object, t: number, act: string, mode: string}}}
   */
  minerAt(personId, townId, job, slot, k, left = Infinity) {
    const v = this.view, found = v.pitFor(townId, job, slot);
    if (!found) throw new Error(`minecrew: town ${townId} has no ${job} pit (the round was made for one)`);
    const {rec, group} = found, now = v.now, rack = this.rackFor(rec, group);
    let w = this.workers.get(personId);
    if (w && (w.pitKey !== rec.key || k < w.k - 0.5)) { this.release(w, personId); w = null; } // a new stretch: the last one's record is over
    if (!w) {
      const c = this.common(rec, group, personId); // every stretch begins at the rack; the way down is taken only when the stretch has the time for it (advance, "done")
      w = {k, last: now, mode: "done", t0: now - k, pitKey: rec.key, group, spotKey: null, nHandled: 0, noHaul: null, pickId: c.pickId, basketId: `basket:${rec.key}`, plan: restPlan({rack: c.rack, pickId: c.pickId})};
      this.workers.set(personId, w);
    }
    w.k = k; w.last = now;
    this.advance(w, personId, rec, group, rack, left);
    const t = now - w.t0, at = stateAt(w.plan, t);
    if (Math.hypot(v.g.player.body.x - at.x, v.g.player.body.z - at.z) < v.near) rec.watched = now; // a miner near the player is in sight even when no act is posed
    return {...climbHook(at), x: at.x, z: at.z, dx: -Math.sin(at.yaw), dz: -Math.cos(at.yaw), moving: at.walking, act: null, t: 0, carry: null, doing: w.mode === "done" ? REST_DOING : undefined, rig: {plan: w.plan, t, act: "pick", mode: w.mode}};
  }

  /** Query. Whether the sim calls for the pick now: blows owed on the face (the striker only), or a broken block to carry out that nobody has claimed (and that this worker has not found too long for the stretch). */
  due(rec, group, w) {
    const strike = group === 0 && rec.done !== null && rec.done < rec.target, haul = this.haulDue(rec) && w?.noHaul !== `${rec.claimed}`;
    return strike || haul;
  }

  /** Query. Whether a broken block waits to be carried out and nobody carries one (pits.js hauledTarget through pitview.js). */
  haulDue(rec) { return rec.done !== null && rec.hauler === null && rec.claimed < hauledTarget(rec.done) && rec.hauled === rec.claimed; }

  /** Query. The plan a stretch begins with: take the pick from the rack, go down to the face. */
  fetchFor(rec, group, personId, w) {
    const sp = this.spotOf(rec, group, Math.floor(rec.done / STROKES_PER_BLOCK));
    w.spotKey = sp.key;
    return fetchPlan({...this.common(rec, group, personId), stand: sp.stand, face: sp.face});
  }

  /** Command. Plays out the decisions of one frame for one worker: finished plans lead to the next mode, and a worker at work picks up what the sim calls for. */
  advance(w, personId, rec, group, rack, left) {
    const v = this.view, now = v.now, t = now - w.t0, at = stateAt(w.plan, t), last = at.line.length - 1, here = {x: at.x, z: at.z, yaw: at.yaw}, inLast = at.index === last && at.s.kind === "hold";
    if ((w.mode === "fetch" || w.mode === "shift" || w.mode === "haul") && inLast) { if (w.mode === "haul") this.endHaul(rec, personId); w.mode = "work"; }
    if (w.mode === "closing" && inLast) w.mode = "work";
    if (w.mode === "return" && inLast) w.mode = "done";
    if (w.mode === "done") { // the pick hangs on the rail: the person rests there until the sim calls for it again and the stretch has time for the way down and back
      if (this.due(rec, group, w) && left > 2 * this.returnSeconds(rec, group, ladderStand(rec.origin).stand)) { w.nHandled = 0; this.startPlan(w, now, "fetch", this.fetchFor(rec, group, personId, w)); }
      return;
    }
    const blocks = Math.floor(rec.done / STROKES_PER_BLOCK), sp = this.spotOf(rec, group, blocks), c = this.common(rec, group, personId);
    if (w.mode === "pick") {
      const n = strokesDone(t - TURN_SECONDS);
      if (n > w.nHandled) {
        w.nHandled = n;
        const keepOn = group === 0 && rec.done < rec.target && w.spotKey === sp.key && left > this.returnSeconds(rec, group, sp.stand);
        if (!keepOn) { w.plan = {...strikePlan({start: here, stand: w.stand, face: w.face, layer: w.layer, strikes: n, floor: c.floor, pickId: c.pickId}), run: runOf(w.plan)}; w.mode = "closing"; } // lower the pick after this stroke
      }
      return;
    }
    if (w.mode !== "work") return;
    if (left < this.returnSeconds(rec, group, [here.x, here.z])) { this.startPlan(w, now, "return", returnPlan({...c, start: here, from: [here.x, here.z]})); return; }
    if (w.spotKey !== sp.key) { w.spotKey = sp.key; this.startPlan(w, now, "shift", shiftPlan({...c, start: here, from: [here.x, here.z], stand: sp.stand, face: sp.face})); return; }
    if (group === 0 && rec.done < rec.target) { // the face is behind the sim: strike
      Object.assign(w, {stand: sp.stand, face: sp.face, layer: sp.layer, nHandled: 0});
      this.startPlan(w, now, "pick", strikePlan({start: here, stand: sp.stand, face: sp.face, layer: sp.layer, strikes: Infinity, floor: c.floor, pickId: c.pickId})); return;
    }
    this.startHaul(rec, w, personId, group, here, sp, c, left);
  }

  /** Command. Begins a plan now. */
  startPlan(w, now, mode, plan) { if (w.plan) w.tally = sumStats([w.tally ?? ZERO_STATS, planStats(w.plan, now - w.t0)]); w.mode = mode; w.plan = plan; w.t0 = now; }

  /**
   * Query. The counters of a worker's finished plans (planstats.js: made, carried, fetchSeconds, walkSeconds, seconds), over every stretch this crew has played them, for headless measuring.
   * @param {number} personId @returns {{made: number, carried: number, fetchSeconds: number, walkSeconds: number, seconds: number}}
   */
  statsOf(personId) { const w = this.workers.get(personId); return sumStats([this.past.get(personId) ?? ZERO_STATS, w?.tally ?? ZERO_STATS, w?.plan ? planStats(w.plan, this.view.now - w.t0) : ZERO_STATS]); }


  /**
   * Command. A worker with nothing to strike takes the next broken block, when the sim's blows call for one and nobody else is carrying one, and the stretch has time for the whole round trip and the way back
   * to the rack. One block is carried at a time in a pit (`hauled` counts the blocks taken from the floor, `tipped` the blocks on the heap).
   */
  startHaul(rec, w, personId, group, here, sp, c, left) {
    if (!this.haulDue(rec) || w.noHaul === `${rec.claimed}`) return;
    const j = rec.claimed + 1, col = FIRST_COLUMN + Math.floor((j - 1) / 2), rf = digFace(2 * (col - FIRST_COLUMN)), {top, floor} = c;
    const plan = haulPlan({...c, start: here, basketId: w.basketId, stand: sp.stand, face: sp.face, basketAt: basketSpot(rec.origin, floor), load: loadSpot(rec.origin, rf, floor), tip: tipSpot(rec.lot, rec.heap + 1, top)});
    const seconds = lineOf(plan).at(-1).start; // everything but the last step (which goes on)
    if (left < seconds + this.returnSeconds(rec, group, sp.stand)) { w.noHaul = `${rec.claimed}`; return; } // not enough of the stretch left: this block is for the next one
    rec.hauler = personId; rec.claimed = j; w.haulJ = j;
    this.startPlan(w, this.view.now, "haul", plan);
  }

  /** Command. A haul is over (the worker is back at the face): nobody carries a block now. */
  endHaul(rec, personId) { if (rec.hauler === personId) rec.hauler = null; }

  /** Command. Ends a worker's record: a block claimed is given back, the rock in the basket is on the heap (the sim's `update` brings the pit to what the blows say). */
  release(w, personId) {
    const rec = this.view.pits.get(w.pitKey);
    if (rec && rec.hauler === personId) { rec.hauler = null; rec.claimed = rec.hauled; rec.tipped = rec.hauled; this.view.dirty = true; }
    this.past.set(personId, this.statsOf(personId)); this.workers.delete(personId);
  }

  /**
   * Command. An event of a posed miner's plan fell on this frame (rigstage.js apply): a blow of the pick (the pit's blows go up by one when the sim's amount is ahead of them, the crack deepens, the block
   * comes off on the last blow), the rubble filled into the basket (the block leaves the floor), the basket tipped on the heap. Only watched workers get events (nobody else is posed); the sim's own
   * settling (pitview.js update) keeps the rest true.
   * @param {{person: {id: number}}} e @param {{type: string, step: object, n: number}} ev @param {{body: {y: number}}} mob
   */
  event(e, ev, mob) {
    const v = this.view, w = this.workers.get(e.person.id), rec = w && v.pits.get(w.pitKey);
    if (!rec) return;
    const step = ev.step;
    if (ev.type === "hit") {
      if (w.mode === "pick" || w.mode === "closing") v.strike(rec);
      const p = facePoint(step.st, step.surface, mob.body.y + CHIP_HEIGHT[step.style === "pick_high" ? 2 : 1]);
      v.g.particles.burst(p, ...CHIPS);
    } else if (ev.type === "open" && step.tag === "load" && rec.hauler === e.person.id) { rec.hauled = w.haulJ; v.dirty = true; }
    else if (ev.type === "open" && step.tag === "tip" && rec.hauler === e.person.id) { rec.tipped = w.haulJ; v.dirty = true; }
  }

  /** Query. Where a worker's pick and basket are, for the stage: lying at a place, or held (not drawn here: the stage hangs it on the person). @returns {{pick: {place: object}|{held: true}, basket: {place: object}|{held: true}|null}|null} null: not known (rack) */
  toolState(personId) {
    const w = this.workers.get(personId);
    if (!w || this.view.now - w.last > STALE_SECONDS) return null;
    const objects = stateAt(w.plan, this.view.now - w.t0).objects, state = o => o && (o.held ? {held: true} : {place: o.place, model: o.model});
    return {pick: state(objects[w.pickId]), basket: state(objects[w.basketId])};
  }

  /** Command. Draws what stands in the world for the pits of the towns near the player: the racks and the picks on them (or where a worker laid one down), the basket in the gallery, and the heap of rock in each yard. */
  draw() {
    const v = this.view, stage = v.rt.rig, b = v.g.player.body;
    for (const {id, cx, cz, reach, lots} of v.rt.plan.towns) {
      if (Math.hypot(b.x - cx, b.z - cz) > SHOW_NEAR + reach) continue;
      for (const job of Object.keys(HEAP_MODELS)) {
        const crew = crewOf(v.rt.state.people[id] ?? [], {lots}, job), cells = new Set(), held = new Set();
        crew.forEach((p, slot) => {
          const found = v.pitFor(id, job, slot);
          if (!found) return;
          const {rec, group} = found, rack = this.rackFor(rec, group), st = this.toolState(p.id), {floor} = this.levels(rec);
          if (!cells.has(`${rec.key}:${rack.cell.join()}`)) { cells.add(`${rec.key}:${rack.cell.join()}`); stage.lay(`rail:${rec.key}:${rack.cell.join()}`, "rail", {pos: rack.rail.pos, rot: [0, rack.rail.yaw, 0]}); }
          if (st?.basket) { held.add(rec.key); if (!st.basket.held) stage.lay(`basket:${rec.key}`, st.basket.model ?? "basket", st.basket.place); }
          if (st?.pick?.held) return;
          stage.lay(`pick:${p.id}`, "pick", st?.pick?.place ?? {pos: rack.peg, rot: [0, rack.yaw, 0]});
        });
        for (const rec of v.pitsOf(id, job)) {
          const {top, floor} = this.levels(rec), site = heapSite(rec.lot);
          if (!held.has(rec.key)) stage.lay(`basket:${rec.key}`, "basket", basketSpot(rec.origin, floor).place);
          stage.pile(`heap:${rec.key}`, HEAP_MODELS[job], rec.heap ?? 0, n => heapSlot(site, top, n));
        }
      }
    }
  }
}
