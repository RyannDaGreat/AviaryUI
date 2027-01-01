/**
 * What the player does in the Frontier economy: buys from and sells to a town's store, takes jobs from its board, hands them in, and earns
 * standing. Every trade and payment goes through the sim as an adapter command (frontier/v3/player.js), so the town's stock, price and
 * treasury move; the pack (items and brass coins) is changed here only after the sim's answer, with anything that did not go through given
 * back. The player's wallet is their pack's brass coins; nothing is kept on the side.
 *
 * Glossary: contract = a job the player took (contracts.js); standing = points per town; quote = what the snapshot says a trade costs now (the
 * sim's answer decides the real figure).
 */
import {priceWhy} from "./pricewhy.js";
import {townOf} from "./townof.js";
import {ITEM} from "../../items.js";
import {valueOf, purseOf, sellerLine} from "./stallsale.js";
import {GOOD_ITEM, GOOD_SPEC, COIN_ITEM, BRASS_ITEM, JOB_GOOD} from "./goods.js";
import {offersOf, contractState, buyCost, sellGain, levelOf, nextLevel, pointsFor} from "./contracts.js";
import {priceRatios, diagnose} from "./diagnose.js";

export class Player {
  /**
   * @param {object} rt - the FrontierRuntime (game, sim client, state) @param {{standing?: Object<number, number>, taken?: object[], earned?: number}} [saved]
   */
  constructor(rt, saved = {}) {
    this.rt = rt; this.g = rt.g;
    this.standing = {...saved.standing}; this.taken = [...(saved.taken ?? [])]; this.earned = saved.earned ?? 0;
    this.said = ""; this.busy = false;
  }

  /** Query. Whether the running sim has stalls (rt.stallsOn): people sell at stalls with coin of copper, silver and gold; false = the old town store and brass coin (v3 to v8). */
  get stalls() { return this.rt.stallsOn; }

  /** Query. The coin item of the world the player is in: copper with stalls, the brass `gnome_coin` of the old store without. */
  get coinItem() { return this.stalls ? COIN_ITEM : BRASS_ITEM; }

  /** Command. In a sim with stalls the player's brass coins (the gnome traders' `gnome_coin`) become copper coins one for one: the money there is copper, silver and gold. Changes the pack; does nothing when there is no brass or no stalls. */
  changeBrass() {
    if (!this.stalls) return;
    const brass = this.g.inventory.count(BRASS_ITEM);
    if (!brass) return;
    this.g.inventory.remove(BRASS_ITEM, brass); this.give(COIN_ITEM, brass);
  }

  /** Query. What is saved with the world: standing per town, the jobs taken, coin earned so far. */
  toJSON() { return {standing: this.standing, taken: this.taken, earned: this.earned}; }

  /** Query. Units of a good the player carries. */
  have = good => this.g.inventory.count(GOOD_SPEC[good]);

  /** Query. The coin the player carries: with stalls the copper value of every coin (copper, silver, gold), else the brass coins. */
  get coins() { return this.stalls ? valueOf(purseOf(this.g.inventory)) : this.g.inventory.count(BRASS_ITEM); }

  /** Command. Puts items in the pack; what does not fit falls at the player's feet. */
  give(item, n) {
    if (n <= 0) return;
    const left = this.g.inventory.add(ITEM[item], n);
    if (left > 0) this.g.drop(item, left, ...this.g.player.eye);
  }

  /** Command. Pays coins into the pack (copper with stalls, brass without). */
  pay(coins) { this.give(this.coinItem, coins); if (coins > 0) this.g.sound("gnome_trade"); }

  /**
   * Query. Everything the board panel shows for a town: who they are, what is wrong, the player's standing, the offers and the player's own
   * jobs there, and the store (every good with stock, price, what the player carries and what one unit costs).
   *
   * @param {number} townId
   * @returns {object|null} null before the sim is ready
   */
  view(townId) {
    const snap = this.rt.state?.snap;
    if (!snap) return null;
    const t = townOf(snap, townId), points = this.standing[townId] ?? 0, level = levelOf(points), next = nextLevel(points), ratio = priceRatios(t, snap.towns);
    const takenIds = new Set(this.taken.map(c => c.id));
    return {
      id: townId, name: t.name, stage: t.stage, pop: t.pop, treasury: t.treasury, diagnosis: diagnose(t, snap), coins: this.coins, stalls: this.stalls,
      standing: {points: Math.floor(points), level: level.name, bonus: level.bonus, next: next?.name ?? null, toNext: next ? next.from - Math.floor(points) : 0},
      offers: offersOf(t, snap, points).filter(o => !takenIds.has(o.id)),
      mine: this.taken.filter(c => c.town === townId).map(c => ({...c, ...contractState(c, snap, this.have)})),
      works: this.rt.sitecrews.siteLines(townId),
      store: this.rt.goods.map(good => ({good, item: GOOD_ITEM[good], seller: this.stalls ? sellerLine(this.rt.state.people[townId]?.find(p => JOB_GOOD[p.job] === good), good) : null, stock: Math.floor(t.stock[good]), price: t.price[good], ratio: ratio[good], have: this.have(good), why: priceWhy(good, {price: t.price[good], stock: t.stock[good], want: t.want?.[good], level: t.level})})),
    };
  }

  /** Command. Runs one action and keeps the panel's one-line answer. @param {() => Promise<string>} action @returns {Promise<string>} */
  async act(action) {
    if (this.busy) return this.said;
    this.busy = true;
    try { this.said = await action(); } catch (e) { this.said = "The sim refused: " + String(e.message).split("\n")[0]; console.error("frontier player:", e); } finally { this.busy = false; }
    return this.said;
  }

  /**
   * Command. Buys `qty` units of a good. With stalls: from the person at the stall, who must be there, within reach, with the goods; the coin and the goods change hands between the two packs
   * (stallsale.js). Without (v3 to v8, the old town store): at the town store, the coin held first and what the sim does not take given back (as before stalls existed).
   * @returns {Promise<string>} one line for the panel
   */
  buy(townId, good, qty) {
    if (this.stalls) return this.act(async () => this.rt.stalls.buyLater(townId, good, qty));
    return this.act(async () => {
      const snap = this.rt.state.snap, price = townOf(snap, townId).price[good], hold = buyCost(qty, price);
      if (this.coins < hold) return `You need ${hold} coin for ${qty} ${good}; you have ${this.coins}.`;
      this.g.inventory.remove(this.coinItem, hold);
      let r;
      try { r = await this.rt.sim.command({kind: "player_trade", town: townId, good, qty, mode: "buy"}); } catch (e) { this.pay(hold); throw e; }
      this.pay(hold - r.coin); this.give(GOOD_ITEM[good], r.units);
      this.g.sound("gnome_trade");
      return r.units ? `Bought ${r.units} ${good} for ${r.coin} coin.${r.reason ? " " + r.reason + "." : ""}` : (r.reason ?? "Nothing to buy.");
    });
  }

  /**
   * Command. Sells `qty` units of a good. With stalls: not built (the town has no store and no treasury to pay, only people with coin). Without: to the town store, the items held first and what the
   * sim does not take given back.
   * @returns {Promise<string>}
   */
  sell(townId, good, qty) {
    if (this.stalls) return this.act(async () => "Nobody here is buying yet: the town has no store. Selling to a person at the stall is not built yet.");
    return this.act(async () => {
      if (this.have(good) < qty) return `You carry ${this.have(good)} ${good}, not ${qty}.`;
      this.g.inventory.remove(GOOD_SPEC[good], qty);
      let r;
      try { r = await this.rt.sim.command({kind: "player_trade", town: townId, good, qty, mode: "sell"}); } catch (e) { this.give(GOOD_ITEM[good], qty); throw e; }
      this.give(GOOD_ITEM[good], qty - r.units); this.pay(r.coin);
      return r.units ? `Sold ${r.units} ${good} for ${r.coin} coin.${r.reason ? " " + r.reason + "." : ""}` : (r.reason ?? "The store buys none.");
    });
  }

  /** Command. Takes an offer from a town's board as the player's own job. @returns {Promise<string>} */
  accept(townId, offerId) {
    return this.act(async () => {
      const snap = this.rt.state.snap, offer = offersOf(townOf(snap, townId), snap, this.standing[townId] ?? 0).find(o => o.id === offerId);
      if (!offer) return "That job is no longer on the board.";
      this.taken.push({...offer, took: snap.day});
      return `Taken: ${offer.text}.`;
    });
  }

  /** Command. Gives a job back. @returns {Promise<string>} */
  drop(contractId) {
    return this.act(async () => { this.taken = this.taken.filter(c => c.id !== contractId); return "Given back."; });
  }

  /**
   * Command. Hands in a taken job: the goods are sold to the town at its price (the sim moves them into its stock), then the town pays the
   * premium (a delivery) or the bounty's escrow (a repair or book bounty). Standing grows.
   * @returns {Promise<string>}
   */
  handIn(contractId) {
    return this.act(async () => {
      const snap = this.rt.state.snap, c = this.taken.find(x => x.id === contractId);
      if (!c) return "You do not have that job.";
      const st = contractState(c, snap, this.have);
      if (st.dead) { this.taken = this.taken.filter(x => x !== c); return `Dropped: ${st.dead}.`; }
      if (!st.ready) return `Not yet: ${st.progress}.`;
      let sold, paid;
      if (c.kind === "deliver") { sold = await this.sellForJob(c); paid = await this.rt.sim.command({kind: "player_pay", town: c.town, coin: c.reward, why: "delivery"}); }
      else { paid = await this.rt.sim.command({kind: "player_fill_bounty", town: c.town, id: c.bounty}); sold = await this.sellForJob(c); } // the bounty first: it throws when someone else filled it, and then nothing was sold
      this.pay(paid);
      this.taken = this.taken.filter(x => x !== c);
      this.earned += sold + paid;
      this.standing[c.town] = (this.standing[c.town] ?? 0) + pointsFor(c.reward);
      this.g.say(`${townOf(snap, c.town).name}: job done, ${sold + paid} coin`);
      return `Done: ${sold} coin for the goods and ${paid} coin from the town.`;
    });
  }

  /** Command. Sells a job's goods to the town at market and pays the coin; returns the coin. */
  async sellForJob(c) {
    this.g.inventory.remove(GOOD_SPEC[c.good], c.qty);
    const r = await this.rt.sim.command({kind: "player_trade", town: c.town, good: c.good, qty: c.qty, mode: "sell"});
    this.give(GOOD_ITEM[c.good], c.qty - r.units); this.pay(r.coin);
    return r.coin;
  }

  /**
   * Command. The player cleared the bandit camp on a road: the sim moves the camp's loot and pays the open guard bounties of both ends.
   * Ends the guard contracts for that road. @returns {Promise<string>}
   */
  clearedCamp(edge) {
    return this.act(async () => {
      const r = await this.rt.sim.command({kind: "player_clear_camp", edge});
      if (!r.ok) return "The camp was already gone.";
      this.pay(r.paid);
      const done = this.taken.filter(c => c.kind === "guard" && c.edge === edge);
      for (const c of done) this.standing[c.town] = (this.standing[c.town] ?? 0) + pointsFor(c.reward);
      this.taken = this.taken.filter(c => !done.includes(c));
      this.earned += r.paid;
      this.g.say(`Bandit camp cleared. The towns pay ${r.paid} coin.`);
      return `Camp cleared: ${r.paid} coin paid.`;
    });
  }
}
