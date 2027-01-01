/**
 * The workers of one workshop trade in the live Frontier, on the rig. Each frame of a working stretch a worker is in one PLAN of a chain (shopplans.js): fetch the tool from the post by the door and
 * walk to the work place; while the sim's amounts call for a piece of work, do it (the trade's own steps: take a piece from the input heap, work it, carry the product to the output heap); with nothing
 * to do, or too little of the stretch left, hang the tool back on its post and stand there. The sim decides WHAT is due (shopsync.js: made, done, claimed); this file decides who does it and when, and
 * what stands in the world: the posts with their tools, the heaps of pieces. The drawn amounts are a pure function of the sim's goods plus what is in a hand.
 *
 * Glossary: stretch = one working leg of the day (schedule.js LEGS); k = seconds since the worker arrived at the post to begin it; left = seconds the stretch has left; trade = {job, tool, ...} the
 * trade's own data and unit steps (smith.js); unit = one piece of work (claimed from the ledger, done when the product lies on the output heap); mode = fetch (taking the tool, walking to the work place),
 * ready (at the work place with the tool, deciding), unit (doing a piece of work), return (tool back to the post), done (at the post with nothing to do).
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {lineOf, stateAt, TURN_SECONDS} from "./rigplan.js";
import {slotOf as heapSlot, heapOf, heapShown, postOf, INPUT_SIDE, OUTPUT_SIDE} from "./shopplaces.js";
import {PlanBuilder, planChainSeconds} from "./shopplans.js";
import {TRADES} from "./shoptrades.js";
import {rankSlot} from "./schedule.js";
import {WORK_FROM, RETIRED_AGE} from "./schedule.js";
import {ROUND_WALK_SPEED} from "./rounds.js";
import {heightOf, GOOD_MODELS} from "./goodsmodels.js";
import {levelOf} from "./paint.js";
import {PIECE_SCALE} from "./shopstyles.js";

/** Seconds a worker's record may go without a call before it is stale: its tool is then back on the post and the piece it was doing is given back (nobody near the town: the person is not drawn, so nothing may be half-carried). */
export const STALE_SECONDS = 4;
/** Blocks from a town beyond which its posts and heaps are not drawn (as goodsshow.js SHOW_NEAR). */
const SHOW_NEAR = 80;
/** Seconds kept free at the end of a stretch beyond the walk back and the hanging of the tool, and the share a winding route may be longer than the straight line (for the budget before a route is found). Not approved by owner. */
const RETURN_MARGIN = 0, ROUTE_SLACK = 1.2, HANG_SECONDS = 1.5;


/**
 * Pure function. The workers of a trade in a town in crew order (schedule.js hasWork: of working age, and a workshop of the trade stands in the town), as the rounds count them.
 * @param {object[]} people @param {{lots: Array<{kind: string}>}} town @param {string} job @returns {object[]}
 * @example crewOf([{job: "smith", age: 30}, {job: "baker", age: 30}], {lots: [{kind: "workplace:smith"}]}, "smith").length // 1
 * @example crewOf([{job: "smith", age: 70}], {lots: [{kind: "workplace:smith"}]}, "smith").length // 0 (retired)
 */
export const crewOf = (people, town, job) => town.lots.some(l => l.kind === "workplace:" + job) ? people.filter(p => p.job === job && p.age >= WORK_FROM && p.age < RETIRED_AGE) : [];

export class ShopCrew {
  /** @param {import("./shops.js").Shops} shops @param {object} trade */
  constructor(shops, trade) {
    this.shops = shops; this.view = shops.view; this.trade = trade; this.workers = new Map(); this.places = new Map();
    this.pieceIn = {model: "piece_" + trade.inGood, height: heightOf(GOOD_MODELS[trade.inGood]) * PIECE_SCALE};
    this.pieceOut = {model: "piece_" + trade.outGood, height: heightOf(GOOD_MODELS[trade.outGood]) * PIECE_SCALE};
  }

  /** Query. The world's y of the soles of a person at a point (the ground block's top). @param {number} x @param {number} z */
  groundAt(x, z) { return this.view.rt.ground.heightAt(Math.floor(x), Math.floor(z)) + 1; }

  /** Query. The workshop lots of the trade in a town, in plan order (the order schedule.js hands out places in). @param {number} townId @returns {object[]} */
  lotsOf(townId) { return this.view.rt.plan.towns.find(t => t.id === townId).lots.filter(l => l.kind === "workplace:" + this.trade.job); }

  /** Query. The geometry of one worker's place (the post, the work station, the heaps), made once for a lot and kept until the lot changes. @param {number} townId @param {object} lot @param {number} turn */
  placesFor(townId, lot, turn) {
    const key = `${townId}:${lot.x0},${lot.z0}:${turn}`;
    if (!this.places.has(key)) {
      const ground = levelOf(lot) + 1, station = this.trade.station(lot, turn);
      const free = this.heapGround(townId, ground);
      this.places.set(key, {ground, station, post: postOf(lot, turn, ground), inHeap: heapOf(lot, INPUT_SIDE, ground, free), outHeap: heapOf(lot, OUTPUT_SIDE, ground, free)});
    }
    return this.places.get(key);
  }

  /**
   * Query. The test of which ground cells a heap of this town may cover: not inside any lot of the town (another lot's building and yard) and not a rock or pit more than one step off the heap's
   * ground (a body must walk to it). A heap's block skips cells that fail, so every piece keeps a real place.
   * @param {number} townId @param {number} ground - y of the heap's ground @returns {(x: number, z: number) => boolean} x, z = world point of the cell
   */
  heapGround(townId, ground) {
    const lots = this.view.rt.plan.towns.find(t => t.id === townId).lots;
    return (x, z) => {
      const cx = Math.floor(x), cz = Math.floor(z);
      return !lots.some(l => cx >= l.x0 && cx <= l.x1 && cz >= l.z0 && cz <= l.z1) && Math.abs(this.groundAt(x, z) - ground) <= 1;
    };
  }

  /**
   * Query (fills a cache in `pl`). The place where piece `n` of a heap lies: shopplaces.js slotOf, worked out once for a piece number and kept with the lot's places (a piece's pose depends only on the
   * heap, the piece's kind and n: the heap's pieces do not move, so the pose is not made again every frame).
   * @param {object} pl - placesFor result @param {"in"|"out"} side @param {number} n - 0-based slot @returns {{pos: number[], rot: number[]}}
   */
  slotPlace(pl, side, n) {
    const slots = ((pl.slots ??= {in: [], out: []})[side]);
    return slots[n] ??= heapSlot(side === "in" ? pl.inHeap : pl.outHeap, n, side === "in" ? this.pieceIn : this.pieceOut).place;
  }

  /** Query. Where a worker begins a stretch: at the post where the tool is kept, facing the peg. @returns {{stand: number[], face: number[]}} */
  startOf(townId, lot, turn) {
    const {post} = this.placesFor(townId, lot, turn);
    return {stand: [post.stand[0], post.stand[1]], face: [post.stand[0] - Math.sin(post.yaw), post.stand[1] - Math.cos(post.yaw)]};
  }

  /** Query. A route (waypoints after `from`, up to and including `to`) through the town's streets. */
  routeFn(townId) { return (a, b) => this.view.routeOf(townId, a, b); }

  /** Query. Seconds to walk back to the post from a point and hang the tool (a straight line stretched by ROUTE_SLACK, until the route is known). */
  returnSeconds(post, from) { return (Math.hypot(post.stand[0] - from[0], post.stand[1] - from[1]) * ROUTE_SLACK) / ROUND_WALK_SPEED + TURN_SECONDS + HANG_SECONDS + RETURN_MARGIN; }

  /** Query. The plan that takes the tool from its peg and walks to the work place, standing ready (one phase). */
  fetchPlans(townId, lot, turn, id) {
    const {post, station} = this.placesFor(townId, lot, turn), postSt = {x: post.stand[0], z: post.stand[1], yaw: post.yaw}, peg = {pos: post.peg, rot: [0, post.yaw, 0]};
    return new PlanBuilder(postSt).object(id, "tool", this.trade.tool, "one_hand", {place: peg}).take(id, postSt).walk(this.view.routeOf(townId, [postSt.x, postSt.z], station.stand)).finish(station.st);
  }

  /** Query. The plan that brings the tool back from where the worker stands: walk to the post, hang it on its peg, stand there. @param {{x: number, z: number, yaw: number}} here */
  returnPlans(townId, lot, turn, id, here) {
    const {post} = this.placesFor(townId, lot, turn), postSt = {x: post.stand[0], z: post.stand[1], yaw: post.yaw}, peg = {pos: post.peg, rot: [0, post.yaw, 0]};
    return new PlanBuilder(here).object(id, "tool", this.trade.tool, "one_hand", {held: true}).walk(this.view.routeOf(townId, [here.x, here.z], post.stand)).put(id, peg, postSt).finish(postSt);
  }

  /** Query. The plan of a worker standing at the post with the tool on its peg (nothing to do): one phase that holds. */
  restPlans(townId, lot, turn, id) {
    const {post} = this.placesFor(townId, lot, turn), postSt = {x: post.stand[0], z: post.stand[1], yaw: post.yaw};
    return new PlanBuilder(postSt).object(id, "tool", this.trade.tool, "one_hand", {place: {pos: post.peg, rot: [0, post.yaw, 0]}}).finish(postSt);
  }

  /** Query. The plans of one piece of work from the work place, with the tool in hand: the trade's own steps with the ids and places they work at. @param {object} w - worker record @param {number} townId @param {object} lot @param {number} turn @param {number} k - lot index */
  unitPlans(w, townId, lot, turn, k) {
    const led = this.shops.ledger(townId, this.trade.job), pl = this.placesFor(townId, lot, turn), claimed = led.claimed[k] ?? 0;
    const inCount = heapShown(led.inHeld(k, this.trade.perPiece)), outCount = heapShown(led.outHeld(k));
    const inSlot = heapSlot(pl.inHeap, Math.max(0, inCount - 1 - claimed), this.pieceIn), outSlot = heapSlot(pl.outHeap, outCount + claimed, this.pieceOut);
    const g = {here: pl.station.st, lot, turn, k, station: pl.station, post: pl.post, ground: pl.ground, toolId: w.id, toolModel: this.trade.tool, inId: `in:${w.id}`, outId: `out:${w.id}`, inModel: this.pieceIn.model, outModel: this.pieceOut.model,
      inSlot, outSlot, route: this.routeFn(townId), groundAt: (x, z) => this.groundAt(x, z), id: w.id, pieceIn: this.pieceIn, pieceOut: this.pieceOut};
    return this.trade.unit(g);
  }

  /** Query. How many workers of lot k have a piece of the input heap in their hands (the heap draws that many fewer). */
  takenIn(townId, k) { let n = 0; for (const w of this.workers.values()) if (w.town === townId && w.k_lot === k && w.taken) n++; return n; }

  /**
   * Command. Where a worker is and what they do (rounds.js `live` step): advances their chain of plans by the clock, decides what comes next from the sim's amounts (shopsync.js), and returns the place
   * with the plan to pose.
   *
   * @param {number} personId @param {number} townId @param {object} lot - their workshop @param {number} turn - their work place in it @param {number} k - seconds since the stretch's first step began @param {number} [left] - seconds the stretch has left
   * @returns {{x: number, z: number, dx: number, dz: number, moving: boolean, act: null, t: number, carry: null, rig: {plan: object, t: number, act: string, mode: string}}}
   */
  shopAt(personId, townId, lot, turn, k, left = Infinity) {
    const v = this.view, now = v.now, lots = this.lotsOf(townId), lotIx = lots.findIndex(l => l.x0 === lot.x0 && l.z0 === lot.z0);
    let w = this.workers.get(personId);
    if (w && k < w.k - 0.5) { this.release(w); w = null; } // a new stretch: the last one's record is over
    if (!w) {
      w = {id: `tool:${this.trade.job}:${personId}`, personId, town: townId, k_lot: lotIx, lot, turn, k, last: now, mode: "fetch", queue: [], t0: now - k, plan: null, unit: null, taken: false};
      const led = this.shops.ledger(townId, this.trade.job), busy = !!this.placesFor(townId, lot, turn).station && led.day !== null && led.due(lotIx) > 0;
      if (busy) this.startChain(w, now - k, "fetch", this.fetchPlans(townId, lot, turn, w.id)); else this.startChain(w, now - k, "done", this.restPlans(townId, lot, turn, w.id)); // nothing due at the start: stay at the post, the tool on its peg
      this.workers.set(personId, w);
    }
    w.k = k; w.last = now;
    this.advance(w, townId, lot, turn, lotIx, left);
    const t = now - w.t0, at = stateAt(w.plan, t);
    return {x: at.x, z: at.z, dx: -Math.sin(at.yaw), dz: -Math.cos(at.yaw), moving: at.walking, act: null, t: 0, carry: null, rig: {plan: w.plan, t, act: "shop:" + this.trade.job, mode: w.mode}, needs: this.needsOf(w, townId, lot, turn)};
  }

  /**
   * Query. The block a worker's act stands on (for the body layer, world/bodies.js: if the player removes that block the act must stop): the work block of their station while a piece of work is under way,
   * null otherwise. Named as the body layer proposes: `{cell: [x, y, z], kind: "at", solid: true}`.
   * @returns {{cell: number[], kind: string, solid: boolean}|null}
   */
  needsOf(w, townId, lot, turn) {
    const {station, ground} = this.placesFor(townId, lot, turn);
    return w.mode === "unit" && station ? {cell: [station.cell[0], ground, station.cell[1]], kind: "at", solid: true} : null;
  }

  /** Command. Begins a chain of plans now. @param {object} w @param {number} t0 @param {string} mode @param {object[]} plans */
  startChain(w, t0, mode, plans) { w.mode = mode; w.plan = plans[0]; w.queue = plans.slice(1); w.t0 = t0; }

  /** Query. Whether the plan of a worker is standing in its last hold (the chain's end of this plan, the turn to face done). */
  atEnd(w) {
    const at = stateAt(w.plan, this.view.now - w.t0), last = at.line.length - 1;
    return at.index === last && at.s.kind === "hold" && at.u >= TURN_SECONDS ? at : null;
  }

  /** Command. One frame of decisions: a finished plan leads to the next of its chain, a finished chain to the next mode. */
  advance(w, townId, lot, turn, lotIx, left) {
    const now = this.view.now, at = this.atEnd(w);
    if (!at) return;
    if (w.queue.length) { w.plan = w.queue.shift(); w.t0 = now; return; }
    if (!this.placesFor(townId, lot, turn).station) return; // no free station (one body per station): wait at the post, the tool on its peg
    const here = {x: at.x, z: at.z, yaw: at.yaw}, led = this.shops.ledger(townId, this.trade.job), pl = this.placesFor(townId, lot, turn);
    if (w.mode === "unit") this.finishUnit(w, led);
    if (w.mode === "return") w.mode = "done";
    if (w.mode === "fetch" || w.mode === "unit") w.mode = "ready";
    if (w.mode === "ready") {
      const plans = led.day !== null && led.due(lotIx) > 0 ? this.unitPlans(w, townId, lot, turn, lotIx) : null;
      if (plans && left >= planChainSeconds(plans) + this.returnSeconds(pl.post, pl.station.stand)) { led.claimed[lotIx]++; w.unit = {k: lotIx}; this.startChain(w, now, "unit", plans); return; }
      this.startChain(w, now, "return", this.returnPlans(townId, lot, turn, w.id, here));
      return;
    }
    if (w.mode === "done" && led.day !== null && led.due(lotIx) > 0) {
      const plans = this.unitPlans(w, townId, lot, turn, lotIx), fetch = this.fetchPlans(townId, lot, turn, w.id);
      if (left >= planChainSeconds(fetch) + planChainSeconds(plans) + this.returnSeconds(pl.post, pl.station.stand)) this.startChain(w, now, "fetch", fetch);
    }
  }

  /** Command. A piece of work is over (the product lies on the output heap): it counts as done. Does nothing when the laying event already counted it. @param {object} w @param {import("./shopsync.js").Ledger} led */
  finishUnit(w, led) {
    if (!w.unit) return;
    const k = w.unit.k; led.claimed[k]--; led.done[k]++; w.unit = null; w.taken = false; this.shops.dirty = true;
  }

  /** Command. Ends a worker's record: a piece under way is given back (nothing is carried; the ledger's counts follow the sim). @param {object} w */
  release(w) {
    if (w.unit) { const led = this.shops.ledger(w.town, this.trade.job); led.claimed[w.unit.k]--; w.unit = null; }
    w.taken = false; this.workers.delete(w.personId);
  }

  /**
   * Command. An event of a posed worker's plan fell on this frame (rigstage.js apply): a hand closed on the piece from the input heap (tag "pick"), the product was laid on the output heap (tag "drop"), a blow
   * landed (the trade's `effect`: sparks, chips). Only watched workers get events; the ledger keeps the rest true.
   * @param {{person: {id: number}, town: {id: number}}} e @param {{type: string, step: object, n: number}} ev @param {{body: {x: number, y: number, z: number}}} mob
   */
  event(e, ev, mob) {
    const w = this.workers.get(e.person.id);
    if (!w) return;
    if (ev.type === "close" && ev.step.tag === "pick") w.taken = true;
    if (ev.type === "open" && ev.step.tag === "drop") this.finishUnit(w, this.shops.ledger(w.town, this.trade.job));
    this.trade.effect?.(ev, {w, view: this.view, mob, crew: this});
  }

  /** Query. Where a worker's tool is, for the stage: lying at a place (hanging on its peg, or where it was laid down), or held (the stage hangs it on the person). @returns {{place: object}|{held: true}|null} null: not known (the peg) */
  toolState(personId) {
    const w = this.workers.get(personId);
    if (!w || this.view.now - w.last > STALE_SECONDS) return null;
    const o = stateAt(w.plan, this.view.now - w.t0).objects[w.id];
    return o.held ? {held: true} : {place: o.place};
  }

  /** Command. Ends the records of workers not heard from lately (their pieces are given back). */
  sweep() { for (const w of [...this.workers.values()]) if (this.view.now - w.last > STALE_SECONDS) this.release(w); }

  /**
   * Command. Draws what stands in the world for the towns near the player: each post with the tools hanging on it (or lying where a worker put one down), the heap of input pieces and the heap of products.
   */
  draw() {
    const v = this.view, stage = v.rt.rig, b = v.g.player.body, job = this.trade.job;
    this.sweep();
    for (const {id, cx, cz, reach, lots} of v.rt.plan.towns) {
      if (Math.hypot(b.x - cx, b.z - cz) > SHOW_NEAR + reach) continue;
      const led = this.shops.ledger(id, job), shops = lots.filter(l => l.kind === "workplace:" + job);
      if (!shops.length || led.day === null) continue;
      const crew = crewOf(v.rt.state.people[id] ?? [], {lots}, job);
      crew.forEach(p => {
        const {at, turn} = rankSlot(crew, p, shops.length), lot = shops[at], pl = this.placesFor(id, lot, turn);
        const st = this.toolState(p.id), railKey = `rail:${job}:${lot.x0},${lot.z0}:${pl.post.cell.join()}`;
        stage.lay(railKey, "rail", {pos: pl.post.rail.pos, rot: [0, pl.post.rail.yaw, 0]});
        if (st?.held) return;
        stage.lay(`tool:${job}:${p.id}`, this.trade.tool, st?.place ?? {pos: pl.post.peg, rot: [0, pl.post.yaw, 0]});
      });
      shops.forEach((lot, k) => {
        const pl = this.placesFor(id, lot, 0), nIn = heapShown(led.inHeld(k, this.trade.perPiece) - this.takenIn(id, k)), nOut = heapShown(led.outHeld(k));
        for (let n = 0; n < nIn; n++) stage.lay(`in:${job}:${id}:${k}:${n}`, this.pieceIn.model, this.slotPlace(pl, "in", n));
        for (let n = 0; n < nOut; n++) stage.lay(`out:${job}:${id}:${k}:${n}`, this.pieceOut.model, this.slotPlace(pl, "out", n));
        for (const f of this.trade.fixtures?.(lot, pl.ground) ?? []) stage.lay(`fix:${job}:${id}:${k}:${f.key}`, f.model, f.place);
      });
    }
  }
}

export {lineOf};
