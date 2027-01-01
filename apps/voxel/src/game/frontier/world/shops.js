/**
 * The workshop trades of the live Frontier on the rig, all in one place for the WorkView (workview.js): one ledger of the sim's amounts for each town and trade (shopsync.js), and one crew of workers for
 * each registered trade (shopcrew.js TRADES; a trade module such as smith.js registers itself when imported by workrounds.js). The WorkView forwards the snapshot, the frame, the "a posed worker was seen"
 * call and the rig events here; the runtime draws the posts and heaps through `draw`.
 *
 * Glossary: trade = one workshop job on the rig (shopcrew.js registerTrade); ledger = a town's books of a trade (shopsync.js); watched = a worker of the trade was posed lately (worksync.js WATCH_GRACE).
 */
import {ShopCrew} from "./shopcrew.js";
import {TRADES, SHOP_ACT} from "./shoptrades.js";
import {Ledger} from "./shopsync.js";
import {workShare, WATCH_GRACE} from "./worksync.js";

/** Prefix of the act name a plan of a workshop trade plays under ("shop:smith"; shopcrew.js shopAt). */


export class Shops {
  /** @param {import("./workview.js").WorkView} view */
  constructor(view) {
    this.view = view; this.ledgers = new Map(); this.dirty = false;
    this.crews = new Map([...TRADES.values()].map(trade => [trade.job, new ShopCrew(this, trade)]));
  }

  /** Command. The town is near (near.js): every trade's ledger of it is watched. @param {number} townId */
  watchTown(townId) { for (const [key, led] of this.ledgers) if (key.startsWith(`${townId}:`)) led.watched = this.view.now; }

  /** Command. The ledger of a town's trade (made on first need). @param {number} townId @param {string} job @returns {Ledger} */
  ledger(townId, job) {
    const key = `${townId}:${job}`;
    if (!this.ledgers.has(key)) this.ledgers.set(key, new Ledger());
    return this.ledgers.get(key);
  }

  /** Query. The number of workshops of a trade in a town. */
  lotCount(townId, job) { return this.view.rt.plan.towns.find(t => t.id === townId).lots.filter(l => l.kind === "workplace:" + job).length; }

  /** Command. Takes a snapshot into every ledger of a town with a workshop of the trade. @param {{day: number, towns: Array<{id: number, produced: object, stock: object}>}} snap */
  take(snap) {
    for (const t of snap.towns) for (const trade of TRADES.values()) if (this.lotCount(t.id, trade.job)) this.ledger(t.id, trade.job).take(t, snap.day, trade.outGood, trade.inGood);
  }

  /** Command. One frame: every ledger settles its lots' done counts (unwatched: the sim's amounts; watched: the workers act them out). */
  update() {
    if (!this.view.rt.state) return;
    const now = this.view.now, share = workShare(this.view.rt.timeOfDay());
    for (const [key, led] of this.ledgers) {
      if (led.day === null) continue;
      const [townId, job] = key.split(":");
      led.settle(this.lotCount(+townId, job), share, now - led.watched < WATCH_GRACE);
    }
  }

  /** Command. A posed worker was seen playing an act: the town's ledger of that trade is watched now. @param {{town: {id: number}}} e @param {string} act */
  seen(e, act) {
    if (act?.startsWith(SHOP_ACT)) this.ledger(e.town.id, act.slice(SHOP_ACT.length)).watched = this.view.now;
  }

  /** Command. An event of a posed workshop worker's plan. @param {{person: {job: string}}} e @param {object} ev @param {object} mob */
  event(e, ev, mob) { this.crews.get(e.person.job)?.event(e, ev, mob); }

  /** Query. Whether a job is a workshop trade on the rig. @param {string} job */
  has(job) { return this.crews.has(job); }

  /** Command. Where a workshop worker is and what they do (shopcrew.js shopAt). */
  shopAt(job, ...args) { return this.crews.get(job).shopAt(...args); }

  /** Query. Where a workshop worker begins a stretch (shopcrew.js startOf). */
  startOf(job, ...args) { return this.crews.get(job).startOf(...args); }

  /** Command. Draws the posts and heaps of every trade near the player. */
  draw() { for (const crew of this.crews.values()) crew.draw(); }
}
