/**
 * The woodcutters of the live Frontier, on the rig. Each frame of a working stretch, a woodcutter is in one PLAN (rigplan.js, woodplans.js): fetch the axe from the rack at the grove's landing and walk to
 * the tree; chop the standing tree while the sim's wood is ahead of the cut; cut a felled trunk into logs where it lies, carry each log to the rick at the landing and lay it on it (the axe laid on the ground
 * while both hands carry); bring the axe back to the rack before the stretch ends. The sim decides WHAT is due (workview.js: strokes owed, logs to carry); this file decides who does it, when, and
 * how it is played. The drawn amounts are a pure function of the sim's goods plus what is in a hand: the rick is the logs cut from the felled trees (as many as it holds) and the lying tree's logs laid so far.
 *
 * Glossary: stretch = one working leg of the day (schedule.js LEGS); k = seconds since the woodcutter arrived at the rack of the landing to begin it; left = seconds the stretch has left; plan = rigplan.js;
 * mode = what the person is in: fetch (taking the axe and walking to the tree), work (standing ready at the tree), chop (striking the tree), closing (the last stroke is finished and the axe lowered),
 * haul (cutting, carrying and laying one log), walk (to another tree), return (axe back to the rack), done (back at the rack, nothing to do till the next stretch).
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {planStats, sumStats, ZERO_STATS} from "./planstats.js";
import {lineOf, stateAt, runOf, TURN_SECONDS} from "./rigplan.js";
import {strokesDone} from "./rigacts.js";
import {rackOf} from "./rigthings.js";
import {landingOf} from "./landing.js";
import {rickOf, slotOf, rickCount} from "./rigpile.js";
import {fetchPlan, returnPlan, restPlan, chopPlan, haulPlan, walkPlan, looseLog, facePoint, LIFT_STAND, CUT_STROKES} from "./woodplans.js";
import {ROUND_WALK_SPEED} from "./rounds.js";
import {logCell, STAND_DISTANCE} from "./woods.js";
import {WORK_FROM, RETIRED_AGE} from "./schedule.js";
import {CRACK_STAGES} from "../../textures/cracks.js";

/** What the card of a woodcutter says while the sim has nothing for them to cut and the axe hangs on the rail (peoplecard.js knows the words). */
export const REST_DOING = "rests at the landing";

/** Seconds a worker's record may go without a call before it is stale: its tool is then back on the rack (nobody near the town: the person is not drawn, so nothing may be half-carried). */
const STALE_SECONDS = 4;
/** Blocks from a town beyond which its racks and woodpile are not drawn (as goodsshow.js SHOW_NEAR). */
const SHOW_NEAR = 80;
/** Seconds kept free at the end of a stretch beyond the walk back and the putting down of the axe, and the share a winding route may be longer than the straight line (for the budget before a route is found). Not approved by owner. */
const RETURN_MARGIN = 3, ROUTE_SLACK = 1.4;
/** Blocks above the ground of the sparks of a chop (the chips fly from the face about a third of a gnome up). */
const CHIP_HEIGHT = 0.3;
/** Puff of wood chips at a blow: rgb, count, speed, size, seconds, gravity (as activities.js FX.chop). */
const CHIPS = [[0.75, 0.55, 0.32], 8, 2.5, 0.09, 0.5, 6];

/**
 * Pure function. The woodcutters of a town in crew order (schedule.js hasWork: of working age, and a woodcutter workshop stands in the town), as the rounds count them.
 * @param {object[]} people @param {{lots: Array<{kind: string}>}} town @returns {object[]}
 * @example crewOf([{job: "woodcutter", age: 30}, {job: "smith", age: 30}, {job: "woodcutter", age: 70}], {lots: [{kind: "workplace:woodcutter"}]}).length // 1
 * @example crewOf([{job: "woodcutter", age: 30}], {lots: []}).length // 0 (no workshop: they have no work)
 */
export const crewOf = (people, town) => town.lots.some(l => l.kind === "workplace:woodcutter") ? people.filter(p => p.job === "woodcutter" && p.age >= WORK_FROM && p.age < RETIRED_AGE) : [];

export class WoodCrew {
  /** @param {import("./workview.js").WorkView} view */
  constructor(view) { this.view = view; this.workers = new Map(); this.landings = new Map(); this.past = new Map(); }

  /** Query. The world's y of the soles of a person at a point (the ground block's top). @param {number} x @param {number} z */
  groundAt(x, z) { return this.view.rt.ground.heightAt(Math.floor(x), Math.floor(z)) + 1; }

  /** Query. The landing of a town's grove (landing.js: where the axes are kept and the logs are stacked), found once from the ground. @param {number} townId @returns {{face: string, door: number[], tree: number}} */
  landingOf(townId) {
    if (!this.landings.has(townId)) this.landings.set(townId, landingOf(this.view.town(townId).grove, this.view.rt.plan.towns.find(t => t.id === townId), this.view.rt.ground));
    return this.landings.get(townId);
  }

  /** Query. The y of the ground at a town's landing. */
  landingGround(townId) { const [x, z] = this.landingOf(townId).door; return this.groundAt(x, z); }

  /** Query. Where worker number `slot` of a town keeps the axe (rigthings.js rackOf). */
  rackFor(townId, slot) { return rackOf(this.landingOf(townId), slot, this.landingGround(townId)); }

  /** Query. Where a worker begins a stretch: at the rack (the spot of the person taking the axe, facing the peg). @param {number} townId @param {number} slot @returns {{stand: number[], face: number[]}} */
  startOf(townId, slot) {
    const rack = this.rackFor(townId, slot);
    return {stand: [rack.stand[0], rack.stand[1]], face: [rack.stand[0] - Math.sin(rack.yaw), rack.stand[1] - Math.cos(rack.yaw)]};
  }

  /** Query. The woodpile of a town's landing (rigpile.js rickOf). */
  rickFor(townId) { return rickOf(this.landingOf(townId), (x, z) => this.groundAt(x, z)); }

  /**
   * Query. The logs the landing's pile shows now: the town's stock of wood (the sim's, as of the last snapshot), less the wood the day's acting has not reached yet (what the sim made today but the trees
   * have not come down for), less the lying tree's logs that are not on the pile yet (they lie in the grove or are in a hand). No limit: the pile grows by stacks and rows (rigpile.js).
   * A pure function of the sim's stock and production and the logs laid.
   * @param {{stock: number, cum: number, shown: number, hauledQ: number, grove: object}} s - town record (workview.js) @param {number} [delivered] - logs of the lying tree laid on the pile (default s.delivered)
   * @returns {number} whole logs
   * @example // stock 20, the day's acting has shown all that was made, the lying tree has 4 logs of which 1 is laid: the pile shows 20 - 3 = 17 logs
   */
  pileOf(s, delivered = s.delivered ?? 0) {
    const lying = s.hauledQ > 0 ? this.view.lyingTree(s, s.hauledQ) : null, unlaid = lying ? lying.trunk - 1 - delivered : 0;
    return rickCount(Math.floor(s.stock - (s.cum - s.shown) - unlaid));
  }

  /** Query. A route (waypoints after `from`, up to and including `to`) through the town's streets. */
  routeFn(townId) { return (a, b) => this.view.routeOf(townId, a, b); }

  /** Query. Seconds to walk back to the rack from a point and put the axe on its peg (a straight line stretched by ROUTE_SLACK, until the route is known). */
  returnSeconds(rack, from) { return (Math.hypot(rack.stand[0] - from[0], rack.stand[1] - from[1]) * ROUTE_SLACK) / ROUND_WALK_SPEED + TURN_SECONDS + 1.5 + RETURN_MARGIN; }

  /**
   * Command. Where a woodcutter is and what they do (rounds.js `live` step): advances their plan by the clock, decides what comes next from the sim's state (workview.js), and returns the place
   * with the plan to pose.
   *
   * @param {number} personId @param {number} townId @param {number} slot - the person's turn in the crew @param {number} k - seconds since the stretch's first step began @param {number} [left] - seconds the stretch has left
   * @returns {{x: number, z: number, dx: number, dz: number, moving: boolean, act: null, t: number, carry: null, rig: {plan: object, t: number, act: string, mode: string}}}
   */
  woodcutterAt(personId, townId, slot, k, left = Infinity) {
    const v = this.view, now = v.now, s = v.town(townId), rack = this.rackFor(townId, slot), spot = v.stationOf(townId, slot);
    let w = this.workers.get(personId);
    if (w && k < w.k - 0.5) { this.release(s, w, personId); w = null; } // a new stretch: the last one's record is over
    if (!w) {
      const id = `axe:${personId}`;
      const call = this.due(s, null, spot);
      w = {k, last: now, mode: call ? "fetch" : "done", t0: now - k, plot: spot.tree.p, hauledQ: s.hauledQ, claimedLog: null, nHandled: 0, noHaul: null, id, plan: call ? this.firstPlan(townId, id, rack, spot) : restPlan({rack, id})};
      this.workers.set(personId, w);
    }
    w.k = k; w.last = now;
    this.advance(w, personId, townId, slot, s, spot, rack, left);
    const t = now - w.t0, at = stateAt(w.plan, t);
    return {x: at.x, z: at.z, dx: -Math.sin(at.yaw), dz: -Math.cos(at.yaw), moving: at.walking, act: null, t: 0, carry: null, doing: w.mode === "done" ? REST_DOING : undefined, rig: {plan: w.plan, t, act: "fell", mode: w.mode}};
  }

  /**
   * Query. Whether the sim calls for the axe now: strokes owed on the standing tree, or a lying log to cut and carry that nobody has claimed (and that this worker has not found too long for the stretch).
   * @param {object} s - town record @param {object|null} w - the worker's record (null: a stretch just begun) @param {{active: boolean}} spot @returns {boolean}
   */
  due(s, w, spot) {
    const chop = spot.active && s.done < s.target;
    const haul = s.hauler === null && s.claimed < s.haulWanted && s.hauled === s.claimed && !!this.view.lyingTree(s, s.hauledQ) && w?.noHaul !== `${s.hauledQ}:${s.claimed}`;
    return chop || haul;
  }

  /** Query. The plan a stretch begins with: take the axe from the rack and walk to the tree. */
  firstPlan(townId, id, rack, spot) {
    const rackSt = [rack.stand[0], rack.stand[1]];
    return fetchPlan({start: rackSt, rack, route: this.view.routeOf(townId, rackSt, spot.stand), tree: spot, id});
  }

  /** Command. Plays out the decisions of one frame for one worker: finished plans lead to the next mode, and a worker at work picks up what the sim calls for. */
  advance(w, personId, townId, slot, s, spot, rack, left) {
    const now = this.view.now, t = now - w.t0, at = stateAt(w.plan, t), last = at.line.length - 1, here = {x: at.x, z: at.z, yaw: at.yaw};
    const inLast = at.index === last && at.s.kind === "hold";
    if ((w.mode === "fetch" || w.mode === "walk" || w.mode === "haul") && inLast) { if (w.mode === "haul") this.endHaul(s, w, personId); w.mode = "work"; }
    if (w.mode === "closing" && inLast) w.mode = "work";
    if (w.mode === "return" && inLast) w.mode = "done";
    if (w.mode === "done") { // the axe hangs on the rail: the person rests there until the sim calls for it again and the stretch has time for the walk out and back
      if (this.due(s, w, spot) && left > 2 * this.returnSeconds(rack, spot.stand)) { w.plot = spot.tree.p; w.nHandled = 0; this.startPlan(w, now, "fetch", this.firstPlan(townId, w.id, rack, spot)); }
      return;
    }
    if (w.mode === "chop") {
      const n = strokesDone(t - TURN_SECONDS), tree = w.plot !== spot.tree.p;
      if (n > w.nHandled) {
        w.nHandled = n;
        const keepOn = spot.active && s.done + 1 < s.target && !tree && left > this.returnSeconds(rack, [here.x, here.z]);
        if (!keepOn) { w.plan = {...chopPlan({...w.chopArgs, strikes: n}), run: runOf(w.plan)}; w.mode = "closing"; } // lower the axe after this stroke
      }
      return;
    }
    if (w.mode !== "work") return;
    const tooLate = left < this.returnSeconds(rack, [here.x, here.z]);
    if (tooLate) { this.startPlan(w, now, "return", returnPlan({start: here, rack, route: this.view.routeOf(townId, [here.x, here.z], rack.stand), id: w.id})); return; }
    if (w.plot !== spot.tree.p) { w.plot = spot.tree.p; this.startPlan(w, now, "walk", walkPlan({start: here, route: this.view.routeOf(townId, [here.x, here.z], spot.stand), tree: spot, id: w.id})); return; }
    if (spot.active && s.done < s.target) { // the cut is behind the sim: strike
      w.chopArgs = {start: here, stand: spot.stand, centre: spot.face, id: w.id, strikes: Infinity}; w.nHandled = 0;
      this.startPlan(w, now, "chop", chopPlan(w.chopArgs)); return;
    }
    this.startHaul(s, w, personId, townId, here, spot, rack, left);
    if (w.mode === "work") this.startPlan(w, now, "return", returnPlan({start: here, rack, route: this.view.routeOf(townId, [here.x, here.z], rack.stand), id: w.id})); // nothing to cut or carry: the axe goes back on the rail
  }

  /** Command. Begins a plan now. */
  startPlan(w, now, mode, plan) { if (w.plan) w.tally = sumStats([w.tally ?? ZERO_STATS, planStats(w.plan, now - w.t0)]); w.mode = mode; w.plan = plan; w.t0 = now; }

  /**
   * Query. The counters of a worker's finished plans (planstats.js: made, carried, fetchSeconds, walkSeconds, seconds), over every stretch this crew has played them, for headless measuring.
   * @param {number} personId @returns {{made: number, carried: number, fetchSeconds: number, walkSeconds: number, seconds: number}}
   */
  statsOf(personId) { const w = this.workers.get(personId); return sumStats([this.past.get(personId) ?? ZERO_STATS, w?.tally ?? ZERO_STATS, w?.plan ? planStats(w.plan, this.view.now - w.t0) : ZERO_STATS]); }


  /**
   * Command. A worker with nothing to cut takes the next lying log of the last felled tree, when the sim's strokes call for one (workview.js settleHaul) and nobody else is carrying one, and the stretch
   * has time for the whole round trip and the walk back to the rack. One log is carried at a time in a town (`hauled` counts the logs cut from the stump end, in order).
   */
  startHaul(s, w, personId, townId, here, spot, rack, left) {
    const v = this.view;
    if (s.hauler !== null || s.claimed >= s.haulWanted || s.hauled !== s.claimed) return;
    const lying = v.lyingTree(s, s.hauledQ), rick = this.rickFor(townId);
    if (!lying || !rick) return;
    const j = s.claimed + 1, [lx, , lz] = logCell(lying, j, v.rt.ground.heightAt), centre = [lx + 0.5, lz + 0.5], side = [-lying.dir[1], lying.dir[0]];
    const cut = {stand: [centre[0] + side[0] * STAND_DISTANCE, centre[1] + side[1] * STAND_DISTANCE], centre, ground: this.groundAt(lx, lz)}, lift = {stand: [centre[0] + side[0] * LIFT_STAND, centre[1] + side[1] * LIFT_STAND]};
    const slot = slotOf(rick, this.pileOf(s)), id = `log:${townId}:${s.hauledQ}:${j}`;
    const plan = haulPlan({start: here, id: w.id, logId: id, cut, lift, logPlace: looseLog(centre, lying.dir, cut.ground), pile: {stand: slot.stand, yaw: slot.yaw, place: slot.place},
      route: this.routeFn(townId), tree: spot, groundAt: (x, z) => this.groundAt(x, z)});
    const seconds = lineOf(plan).at(-1).start; // everything but the last step (which goes on)
    if (left < seconds + this.returnSeconds(rack, spot.stand)) { w.noHaul = `${s.hauledQ}:${s.claimed}`; return; } // not enough of the stretch left: this log is for the next one
    s.hauler = personId; s.claimed = j;
    Object.assign(w, {claimedLog: j, haulQ: s.hauledQ, centre, logCell: [lx, logCell(lying, j, v.rt.ground.heightAt)[1], lz]});
    this.startPlan(w, v.now, "haul", plan);
  }

  /** Command. A haul is over (the worker is back at the tree): nobody carries a log now. */
  endHaul(s, w, personId) { if (s.hauler === personId) s.hauler = null; w.claimedLog = null; }

  /** Command. Ends a worker's record: a log claimed is given back, nothing is carried (the sim's `settleHaul` brings the logs of the lying tree to what the strokes say). */
  release(s, w, personId) { if (s.hauler === personId) s.hauler = null; this.past.set(personId, this.statsOf(personId)); this.workers.delete(personId); }

  /**
   * Command. An event of a posed woodcutter's plan fell on this frame (rigstage.js apply): a blow of the axe (the cut deepens, the tree falls on the last stroke; a log is cut from the trunk), a log
   * laid on the pile. Only watched workers get events (nobody else is posed); the sim's own settling (workview.js) keeps the rest true.
   *
   * @param {{person: {id: number}, town: {id: number}}} e @param {{type: string, step: object, n: number}} ev @param {{body: {x: number, y: number, z: number}}} mob
   */
  event(e, ev, mob) {
    const v = this.view, w = this.workers.get(e.person.id), s = v.towns.get(e.town.id);
    if (!w || !s?.grove) return;
    const step = ev.step;
    if (ev.type === "hit") {
      const p = facePoint(step.st, step.surface, mob.body.y + CHIP_HEIGHT);
      if (step.tag === "fell") { if (w.mode === "chop" || w.mode === "closing") this.fellBlow(s, w, e); }
      else if (step.tag === "cut") this.cutBlow(s, w, ev, mob);
      v.g.particles.burst(p, ...CHIPS);
    } else if (ev.type === "open" && step.tag === "drop" && w.haulQ === s.hauledQ) { s.delivered = (s.delivered ?? 0) + 1; v.dirty = true; }
  }

  /** Command. A blow of the axe on the standing tree landed: the cut deepens by one stroke when the sim's wood is ahead of it; the last stroke fells the tree (workview.js `fell`). */
  fellBlow(s, w, e) { if (s.done < s.target) this.view.stroke(s, e); }

  /** Command. A blow cut into the lying trunk: the crack deepens on the log's cell; the last blow cuts the log loose (the block goes, the log lies on the ground: it is now a thing of the plan). */
  cutBlow(s, w, ev, mob) {
    const v = this.view, cell = w.logCell;
    if (!cell || w.haulQ !== s.hauledQ) return;
    const last = ev.n === CUT_STROKES - 1;
    v.fx.crack(`l${s.grove.town}`, [cell[0], cell[1], cell[2]], last ? -1 : Math.floor(((ev.n + 1) / CUT_STROKES) * CRACK_STAGES));
    if (last) { s.hauled = w.claimedLog; v.dirty = true; }
  }

  /** Query. Where a worker's axe is, for the stage: lying at a place (hanging on its peg, or on the ground), or held (not drawn here: the stage hangs it on the person). @returns {{place: object}|{held: true}|null} null: not known (rack) */
  toolState(personId) {
    const w = this.workers.get(personId);
    if (!w || this.view.now - w.last > STALE_SECONDS) return null;
    const o = stateAt(w.plan, this.view.now - w.t0).objects[w.id];
    return o.held ? {held: true} : {place: o.place};
  }

  /** Command. Draws what stands in the world for the towns near the player (SHOW_NEAR blocks beyond the town, as goodsshow.js): the racks and the axes on them (or where a worker laid one down), and the rick of logs. */
  draw() {
    const v = this.view, stage = v.rt.rig, b = v.g.player.body;
    for (const {id, cx, cz, reach, lots} of v.rt.plan.towns) {
      if (Math.hypot(b.x - cx, b.z - cz) > SHOW_NEAR + reach) continue;
      const s = v.town(id);
      if (!s.grove) continue;
      const crew = crewOf(v.rt.state.people[id] ?? [], {lots}), cells = new Set();
      crew.forEach((p, slot) => {
        const rack = this.rackFor(id, slot), st = this.toolState(p.id);
        if (!cells.has(rack.cell.join())) { cells.add(rack.cell.join()); stage.lay(`rail:${id}:${rack.cell.join()}`, "rail", {pos: rack.rail.pos, rot: [0, rack.rail.yaw, 0]}); }
        if (st?.held) return;
        stage.lay(`axe:${p.id}`, "axe", st?.place ?? {pos: rack.peg, rot: [0, rack.yaw, 0]});
      });
      const rick = this.rickFor(id), count = this.pileOf(s);
      stage.pile(`rick:${id}`, "log", count, n => slotOf(rick, n).place);
    }
  }
}
