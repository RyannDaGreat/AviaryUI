/**
 * The fishers of the live Frontier on the rig. Each frame of a working stretch a fisher is in one PLAN of a chain (fishplans.js): take the rod from its peg behind their spot on the shore and cast; while the
 * sim's fish call for a catch, cast, wait, haul, hang the rod, take the fish by hand and put it in the basket by the spot, take the rod again; when the basket is full (or the stretch is nearly over) hang the rod,
 * carry the basket along the shore to the landing, put the fish on the heap one by one and carry the empty basket back. The sim decides WHAT is due (shopsync.js Ledger: made, done, claimed; the snapshot's
 * `produced.fish` and `stock.fish`); this file decides who does it and when, and what stands in the world: the racks with their rods, the baskets at the spots, the heap of fish at the landing, the line and the bobber.
 *
 * Glossary: stretch = one working leg of the day (schedule.js LEGS); k = seconds since the fisher arrived at their spot to begin it; left = seconds the stretch has left; unit = one fish (claimed when its cast
 * begins, done when it lies on the heap); n = fish in the basket; mode = fetch (taking the rod), ready (at the spot with the rod, deciding), unit (a catch), deliver (carrying the basket to the landing and back),
 * return (rod back on its peg), done (at the spot with nothing to do); heap = the fish of the town's stock at the landing (fishplaces.js landingOf).
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {lineOf, stateAt, TURN_SECONDS} from "./rigplan.js";
import {planChainSeconds} from "./shopplans.js";
import {heapShown} from "./shopplaces.js";
import {Ledger} from "./shopsync.js";
import {workShare, settleDone, WATCH_GRACE} from "./worksync.js";
import {crewOf, STALE_SECONDS} from "./shopcrew.js";
import {fisherPlaces, findLanding, fishSlot} from "./fishplaces.js";
import {guarded, reportLoudly} from "./systems.js";
import {fetchPlans, catchPlans, deliverPlans, restPlans, returnPlans, idsOf, fxAt, BASKET_ROOM, FISH_JOB, FISH_GOOD, FISH_ACT} from "./fishplans.js";
import {ROD_TIP} from "./fishstyles.js";



/** Blocks from a town beyond which its racks, baskets and heap are not drawn (as goodsshow.js SHOW_NEAR). */
const SHOW_NEAR = 80;
/** Seconds kept free at the end of a stretch beyond the plans' own seconds. Not approved by owner. */
const RETURN_MARGIN = 2;
/** The ledger's one lot: a town's fish are one heap at one landing. */
const LOT = 0;

/**
 * The town's books of fish. Like shopsync.js Ledger, except that a watched fisher may act out the day's fish AHEAD of the shown amount, up to what the sim has made: a catch takes about 40 s with the carrying and a working
 * stretch is 65 to 86 s, while the shown amount grows slowly through the stretch, so a fisher who waited for the shown amount would never have time to finish one. The fish are all in the sim's stock already (the snapshot's
 * `stock.fish` includes the day's output), so the heap never shows more than the sim has: only WHEN the pending fish land moves earlier, and only where somebody watches. Unwatched, done is what the sim says.
 */
class FishLedger extends Ledger {
  /** Command. One frame: done follows the shown amount; a watcher's done may stand between the shown amount and the made amount (it is moved by the fishers alone). @param {number} lots @param {number} share @param {boolean} watched */
  settle(lots, share, watched) {
    this.lots = lots; this.share = share;
    const target = this.target(LOT, lots, share), made = this.made(LOT, lots), done = this.done[LOT] ?? target;
    this.done[LOT] = watched && done >= target && done <= made ? done : settleDone(done, target, watched);
    this.claimed[LOT] ??= 0;
  }

  /** Query. Fish a fisher may begin now: what the sim has made, less what is done and under way (watched), else what the shown amount calls for. @param {number} k */
  due(k) { return this.watchedNow ? this.made(k, this.lots) - this.done[k] - this.claimed[k] : super.due(k); }
}

export class FishCrew {
  /** @param {import("./workview.js").WorkView} view */
  constructor(view) { this.view = view; this.workers = new Map(); this.ledgers = new Map(); this.places = new Map(); this.landings = new Map(); this.failedDraws = new Set(); this.report = reportLoudly; } // failedDraws: causes of a town whose fishing places could not be drawn, already reported (draw); report: how a new cause is reported (tests replace it)

  /** Query. The world's y of the soles of a person at a point (the ground block's top). @param {number} x @param {number} z */
  groundAt(x, z) { return this.view.rt.ground.heightAt(Math.floor(x), Math.floor(z)) + 1; }

  /** Query. The plan town of an id. @param {number} townId */
  townOf(townId) { return this.view.rt.plan.towns.find(t => t.id === townId); }

  /** Query. The fishing site of a town (sites.js fishSite, found once), or null. @param {number} townId */
  siteOf(townId) { return this.view.rt.sitesOf(this.townOf(townId)).fish; }

  /** Query. The ledger of a town's fish (made on first need). @param {number} townId @returns {Ledger} */
  ledger(townId) { if (!this.ledgers.has(townId)) this.ledgers.set(townId, new FishLedger()); return this.ledgers.get(townId); }

  /** Command. The town is near (near.js): its fish are watched. @param {number} townId */
  watchTown(townId) { const led = this.ledgers.get(townId); if (led) led.watched = this.view.now; }

  /** Command. Whether a town has fishers on the rig: a lake with spots, a fisher workshop and a landing for the catch (found, and its absence told, by landingFor; the first call per town may add a town-log line). @param {number} townId */
  has(townId) { const t = this.townOf(townId); return !!this.siteOf(townId) && t.lots.some(l => l.kind === "workplace:" + FISH_JOB) && !!this.landingFor(townId); }

  /** Command. Takes a snapshot into the ledger of every town with fishers. @param {{day: number, towns: Array<{id: number, produced: object, stock: object}>}} snap */
  take(snap) { for (const t of snap.towns) if (this.has(t.id)) this.ledger(t.id).take(t, snap.day, FISH_GOOD, null); }

  /** Command. One frame: every ledger settles (unwatched: the sim's amounts; watched: the fishers act them out). */
  update() {
    if (!this.view.rt.state) return;
    const now = this.view.now, share = workShare(this.view.rt.timeOfDay());
    for (const [, led] of this.ledgers) if (led.day !== null) { led.watchedNow = now - led.watched < WATCH_GRACE; led.settle(1, share, led.watchedNow); }
  }

  /** Command. A posed figure played an act: the town's fish are watched now. @param {{town: {id: number}}} e @param {string} act */
  seen(e, act) { if (act === FISH_ACT) this.ledger(e.town.id).watched = this.view.now; }

  /** Query. The places of fisher number `slot` of a town, made once. Throws when the shore has fewer spots than fishers (two bodies never share a spot). @param {number} townId @param {number} slot */
  placesFor(townId, slot) {
    const key = `${townId}:${slot}`, site = this.siteOf(townId);
    if (!this.places.has(key)) {
      if (slot >= site.spots.length) throw new Error(`fishcrew: town ${townId} has ${site.spots.length} spots on its shore and a fisher number ${slot}`);
      this.places.set(key, fisherPlaces(site, slot, (x, z) => this.groundAt(x, z)));
    }
    return this.places.get(key);
  }

  /**
   * Command. The landing of a town (fishplaces.js findLanding), found once, or null when the shore has no place for it. When there is none, a line is put in the town's log (once, here, where it is found) saying so in
   * plain words and what the fishers do instead; nothing throws. Mutates `this.landings` and, once for a town, `rt.events`.
   * @param {number} townId @returns {object|null}
   */
  landingFor(townId) {
    if (!this.landings.has(townId)) {
      const {landing, reason} = findLanding(this.siteOf(townId), this.townOf(townId), this.view.rt.ground);
      this.landings.set(townId, landing);
      if (!landing) this.view.rt.events.push({kind: "no_fish_landing", day: this.view.rt.state?.snap?.day ?? 0, town: townId, actors: [], text: `The fishers of ${this.townOf(townId).name} found no flat, dry ground by their shore to heap their catch on: ${reason}. They do not fish from the shore; they carry on at their workshop and the market, and the town's fish stay in the sim's stock.`});
    }
    return this.landings.get(townId);
  }

  /** Query. The things a plan builder needs of a worker. Throws when the town has no landing (a worker is only made for a town that has one: has()). @param {object} w */
  gOf(w) {
    const landing = this.landingFor(w.town);
    if (!landing) throw new Error(`fishcrew: fisher ${w.personId} of town ${w.town} was given a delivery but the town has no landing`);
    return {pid: w.personId, pl: this.placesFor(w.town, w.slot), site: this.siteOf(w.town), slot: w.slot, landing, c: w.c};
  }

  /** Query. Fish on the heap now (the sim's stock less what is caught and not yet laid on it). @param {number} townId */
  heapCount(townId) { return heapShown(this.ledger(townId).outHeld(LOT)); }

  /** Query. Where a fisher begins a stretch: at their spot facing the rack where the rod hangs. @returns {{stand: number[], face: number[]}} */
  startOf(townId, slot) {
    const {rackSt} = this.placesFor(townId, slot);
    return {stand: [rackSt.x, rackSt.z], face: [rackSt.x - Math.sin(rackSt.yaw), rackSt.z - Math.cos(rackSt.yaw)]};
  }

  /**
   * Command. Where a fisher is and what they do (rounds.js `live` step): advances their chain of plans by the clock, decides what comes next from the sim's amounts, and returns the place with the plan to pose.
   * @param {number} personId @param {number} townId @param {number} slot - their turn in the town's fishers @param {number} k - seconds since the stretch's first step began @param {number} [left] - seconds the stretch has left
   * @returns {{x: number, z: number, dx: number, dz: number, moving: boolean, act: null, t: number, carry: null, rig: {plan: object, t: number, act: string, mode: string}}}
   */
  fishAt(personId, townId, slot, k, left = Infinity) {
    const now = this.view.now, led = this.ledger(townId);
    let w = this.workers.get(personId);
    if (w && now > w.end) { this.release(w); w = null; } // a new stretch: the last one is over (callers of the live place that read other times of day do not end it)
    if (!w) {
      w = {personId, town: townId, slot, k, last: now, end: now, mode: "done", queue: [], t0: now - k, plan: null, n: 0, c: 0, claimed: 0};
      const g = this.gOf(w), busy = led.day !== null && led.due(LOT) > 0;
      this.workers.set(personId, w);
      if (busy) this.startChain(w, now - k, "fetch", fetchPlans(g, g.pl.rackSt)); else this.startChain(w, now - k, "done", restPlans(g, 0, g.pl.rackSt));
    }
    w.k = k; w.last = now; w.left = left; w.end = Math.max(w.end, now + left);
    this.advance(w, led, left);
    const t = now - w.t0, at = stateAt(w.plan, t);
    return {x: at.x, z: at.z, dx: -Math.sin(at.yaw), dz: -Math.cos(at.yaw), moving: at.walking, act: null, t: 0, carry: null, needs: this.needsOf(at.s), rig: {plan: w.plan, t, act: FISH_ACT, mode: w.mode}};
  }

  /**
   * Query. The block cell the step in hand works at, for the bodies layer (the coordinator's hook, naming to follow acts2's when it lands): a take or put reaches a thing standing on this ground block, so the act stops if the block is broken.
   * @param {{kind: string, place?: {pos: number[]}}} step @returns {{cell: number[], kind: "at", solid: true}|null} cell = [x, y, z] of the block under the thing; null when the step reaches nothing (a walk, a swing, a hold)
   */
  needsOf(step) {
    if (step.kind !== "take" && step.kind !== "put") return null;
    const [x, , z] = step.place.pos;
    return {cell: [Math.floor(x), this.groundAt(x, z) - 1, Math.floor(z)], kind: "at", solid: true};
  }

  /** Command. Begins a chain of plans now. @param {object} w @param {number} t0 @param {string} mode @param {object[]} plans */
  startChain(w, t0, mode, plans) { w.mode = mode; w.plan = plans[0]; w.queue = plans.slice(1); w.t0 = t0; }

  /** Query. Whether the plan of a worker is standing in its last hold (the end of this plan). */
  atEnd(w) {
    const at = stateAt(w.plan, this.view.now - w.t0), last = at.line.length - 1;
    return at.index === last && at.s.kind === "hold" && at.u >= TURN_SECONDS ? at : null;
  }

  /** Query. Seconds a catch and the delivery after it take (from the plans themselves), so a stretch does not end with fish in the basket. @param {object} w @param {number} n - fish in the basket after the catch */
  catchSeconds(w, led, n) {
    const g = this.gOf(w);
    return planChainSeconds(catchPlans(g, n - 1)) + planChainSeconds(deliverPlans(g, n, this.heapCount(w.town))) + RETURN_MARGIN;
  }

  /** Command. One frame of decisions: a finished plan leads to the next of its chain, a finished chain to the next mode. */
  advance(w, led, left) {
    const now = this.view.now, at = this.atEnd(w);
    if (!at) return;
    if (w.queue.length) { w.plan = w.queue.shift(); w.t0 = now; return; }
    const here = {x: at.x, z: at.z, yaw: at.yaw}, g = this.gOf(w), fits = n => left >= this.catchSeconds(w, led, n), wanted = () => led.day !== null && led.due(LOT) > 0;
    if (w.mode === "unit") { w.n++; w.c++; w.mode = "ready"; }
    else if (w.mode === "deliver") { this.settleLeft(w, led); w.n = 0; w.mode = "done"; }
    else if (w.mode === "fetch") w.mode = "ready";
    else if (w.mode === "return") w.mode = "done";
    if (w.mode === "ready") {
      if (wanted() && w.n < BASKET_ROOM && fits(w.n + 1)) { led.claimed[LOT]++; w.claimed++; this.startChain(w, now, "unit", catchPlans(g, w.n)); return; }
      if (w.n > 0) { this.startChain(w, now, "deliver", deliverPlans(g, w.n, this.heapCount(w.town))); return; }
      this.startChain(w, now, "return", returnPlans(g, here));
      return;
    }
    if (w.mode === "done" && wanted() && fits(1)) this.startChain(w, now, "fetch", fetchPlans(g, here));
  }

  /** Command. A fish is on the heap (the drop's hand opened): it counts as done. @param {object} w @param {Ledger} led */
  tip(w, led) { if (w.claimed <= 0) return; w.claimed--; led.claimed[LOT]--; led.done[LOT]++; }

  /** Command. The delivery is over: any fish whose drop event did not come (nobody saw it) counts as done now. */
  settleLeft(w, led) { while (w.claimed > 0) this.tip(w, led); }

  /** Command. Ends a worker's record: the fish caught and not yet on the heap are given back (nothing is carried; the ledger follows the sim). @param {object} w */
  release(w) {
    const led = this.ledger(w.town);
    led.claimed[LOT] -= w.claimed; w.claimed = 0; this.workers.delete(w.personId);
  }

  /** Command. An event of a posed fisher's plan (rigstage.js apply): a fish was put on the heap (tag "drop"). @param {{person: {id: number}}} e @param {{type: string, step: object}} ev */
  event(e, ev) {
    const w = this.workers.get(e.person.id);
    if (w && ev.type === "open" && ev.step.tag === "drop") this.tip(w, this.ledger(w.town));
  }

  /** Command. Ends the records of workers not heard from lately (the fish in their baskets are given back). */
  sweep() { for (const w of [...this.workers.values()]) if (this.view.now - w.last > STALE_SECONDS) this.release(w); }

  /**
   * Command. Draws what stands in the world for the towns near the player: each fisher's rail with the rod on its peg (or where the plan has it), their basket with the fish it holds, the heap of fish at the
   * landing, and the line, the bobber and the flying fish of a catch in progress.
   */
  draw() {
    const v = this.view, b = v.g.player.body;
    this.sweep();
    for (const town of v.rt.plan.towns) {
      if (Math.hypot(b.x - town.cx, b.z - town.cz) > SHOW_NEAR + town.reach) continue;
      guarded(`fisher draw of ${town.name}`, () => this.drawTown(town), this.failedDraws, () => {}, this.report); // one town's fault never stops the others' drawing: reported once, the frame goes on
    }
  }

  /** Command. Draws one town's fishing places (draw): nothing for a town with no fishers on the rig or whose ledger has no day yet. @param {object} town - plan town */
  drawTown(town) {
    const v = this.view, stage = v.rt.rig;
    if (!this.has(town.id)) return;
    const led = this.ledger(town.id);
    if (led.day === null) return;
    crewOf(v.rt.state.people[town.id] ?? [], town, FISH_JOB).forEach((p, slot) => {
      const pl = this.placesFor(town.id, slot), ids = idsOf(p.id), w = this.workers.get(p.id);
      stage.lay(`rail:fisher:${town.id}:${slot}`, "rail", {pos: pl.rack.rail.pos, rot: [0, pl.rack.rail.yaw, 0]});
      if (!w) { stage.lay(ids.rod, "rod", pl.rodOnRack); stage.lay(ids.basket(0), "basket_0", pl.basket); return; }
      const t = v.now - w.t0, at = stateAt(w.plan, t);
      for (const [id, o] of Object.entries(at.objects)) if (!o.held && o.visible && o.place) stage.lay(id, w.plan.objects[id].model, o.place);
      this.drawLine(stage, w, pl, at, ids);
    });
    const landing = this.landingFor(town.id);
    stage.pile(`fish:heap:${town.id}`, "fish", this.heapCount(town.id), n => fishSlot(landing.heap, n).place);
  }

  /** Command. Draws the line from the rod's tip to the bobber (or to the flying fish), the bobber and the flying fish of a catch in progress; once the fish has landed on its hook (the rod is on the rack) the line runs from the rod's tip to the fish until the hand takes it off. @param {object} stage @param {object} w @param {object} pl @param {object} at - plan state @param {{rod: string, fish: Function}} ids */
  drawLine(stage, w, pl, at, ids) {
    if (!stage.isShown(ids.rod)) return;
    const tag = at.s.tag, tip = stage.pointOf(ids.rod, ROD_TIP), fish = at.objects[ids.fish(w.c)];
    if (at.objects[ids.rod].held && ["cast", "wait", "haul"].includes(tag)) {
      const fx = fxAt(tag, at.u - TURN_SECONDS, tip, pl);
      if (fx.bobber) stage.lay(`bobber:${w.personId}`, "bobber", {pos: fx.bobber, rot: [0, 0, 0]});
      if (fx.fish) stage.lay(`flyfish:${w.personId}`, "fish", {pos: fx.fish, rot: [0, pl.st.yaw, 0]});
      if (fx.end) stage.span(`line:${w.personId}`, "line", tip, fx.end);
    } else if (fish?.visible && !fish.held && fish.place) stage.span(`line:${w.personId}`, "line", tip, fish.place.pos);
  }
}

export {lineOf};
