/**
 * The player sells goods to a villager who wants them (market4, job 2; Not approved by the owner). The sim's villager says what their household wants (people().wants {meals}); the player stands next to them,
 * names the goods, how many and the price they ask; the villager answers in their own words (v9/shopsync.js appraise: they do not want it, want fewer, find it dear, or cannot pay) and nothing moves on a no.
 * On a yes it is the same exchange as every other sale (stallsale.js exchange): the villager's coin items go from their pack to the player's, the goods the other way, the sim books ONE command (player_sell: the goods
 * enter from outside, the coin leaves the villager's purse for the player) and the goods are carried to the house crate by the villager (stallbuy.js: stow). The villager's pay side is their purse: all their coin as coin
 * items in their pack for the moment of the sale (sim command shop_open, closed again by shop_close). Needs a sim that lists player_sell and the shop and pack commands.
 *
 * Glossary: ask = the whole price in copper the player asks for all the goods; purse = the villager's coin as coin items in their pack while the sale is made.
 */
import {keeperReached, playerPerson} from "../../actor/stall.js";
import {personName} from "../../actor/actor.js";
import {GOOD_ITEM} from "./goods.js";
import {exchange, settle, purseOf, coinWords, breakdown, tillCoins, putAtStall, valueOf} from "./stallsale.js";
import {ID} from "../v9/data.js";
import {unitsFor} from "./stallbuy.js";
import {ITEM} from "../../items.js";
import {centiOf, payNow, copperWords, tabLine, CENTI_PER_COPPER} from "./tabdesk.js";

/** The player's id in the sim's tabs (v9/tabs.js PLAYER: the player has no person record). */
const PLAYER = -1;

/** The sim commands the player's sale needs (on top of the shop commands). */
export const SELL_COMMAND = "player_sell";
/** Milliseconds between looks while the sim steps a day. */
const FRAME_MS = 16;
/** Near-pure function (resolves after one frame: depends on time). @example await nextFrame() // ~16 ms later */
const nextFrame = () => new Promise(resolve => setTimeout(resolve, FRAME_MS));
/** Pure function. The items of a coin-kind object as {key, n} lists. @example items({copper_coin: 7}) // [{key: "copper_coin", n: 7}] */
const items = coins => Object.entries(coins).map(([key, n]) => ({key, n}));
/** Pure function. {key, n} as the {spec, n} the actor's handed event takes. @example spec({key: "bread", n: 2}) // {spec: "bread", n: 2} */
const spec = ({key, n}) => ({spec: key, n});

/**
 * Pure function. Whether a sim lists the player's sale to a villager.
 * @param {string[]|undefined} capabilities
 * @example hasSelling(["shop_open", "player_sell"]) // true
 * @example hasSelling(["shop_open"]) // false
 */
export const hasSelling = capabilities => (capabilities ?? []).includes(SELL_COMMAND);

export class SellDesk {
  /** @param {object} rt - the FrontierRuntime (avatars, actors, stalls, shop, packs, sim, state, g) */
  constructor(rt) { this.rt = rt; this.busy = new Set(); }

  /** Query. The villager the sim's people list (any town) for a person id, or undefined. @param {number} id */
  personOf(id) { return Object.values(this.rt.state.people).flat().find(p => p.id === id); }

  /**
   * Query. What the sell window shows of a villager: who, the meals their household wants and which goods the player carries that feed it (with how many units fill the want), whether the player is within reach.
   * Null when the villager is not here, or the sim lacks the commands. Also `tabs` (a price under a copper goes on a tab) and `tab` (what they owe each other, in words, or null: tabdesk.js tabLine).
   * @param {number} id @returns {{name: string, meals: number, offers: {good: string, have: number, units: number}[], here: boolean, purse: object}|null}
   * @example desk.view(7) // {name: "Ann", meals: 4.4, offers: [{good: "bread", have: 3, units: 2}], here: true, purse: {copper_coin: 12}}
   */
  view(id) {
    const rt = this.rt, e = rt.avatars.entries.get(id), person = this.personOf(id);
    if (!e || !person || !rt.sellingOn) return null;
    const mine = rt.g.inventory, meals = person.wants?.meals ?? 0;
    const foods = ["grain", "fish", "bread"].map(good => ({good, have: mine.count(GOOD_ITEM[good]), units: unitsFor(meals, good, Infinity)})), other = {};
    for (const {good, units} of person.wantsGoods ?? []) if (GOOD_ITEM[good]) other[good] = (other[good] ?? 0) + units; // the household's other wants: wood, inputs, upkeep, comforts, project materials (v9 people().wantsGoods)
    const wanted = Object.entries(other).map(([good, units]) => ({good, have: mine.count(GOOD_ITEM[good]), units}));
    const offers = [...foods, ...wanted].filter(o => o.have > 0 && o.units > 0);
    return {name: personName(rt.stalls.actorOf(e)), meals, others: other, offers, here: keeperReached(rt.stalls.actorOf(e), rt.g.player.eye, rt.stalls.counterOf(e)), purse: purseOf(mine), tabs: rt.tabsOn, tab: tabLine(personName(rt.stalls.actorOf(e)), person.tab ?? 0)};
  }

  /**
   * Query. Why a villager's purse cannot be drawn for the player's sale now, or null: they are out shopping (their own purse is open in the sim: a second shop_open throws "already has a purse open", playtest8) or they hold a stall's goods and coin
   * (their stall is open or being opened or closed: the stall's coin and the purse would sit together in the pack, as stallbuy.js says).
   * @param {number} id @param {object} entry - the villager's entry @param {string} name
   * @returns {string|null}
   * @example desk.inUse(7, entry, "Ann") // "Ann is out shopping: ask again when they are back." or null
   */
  inUse(id, entry, name) {
    const {shop, stalls} = this.rt;
    if (shop.busy.has(id)) return `${name} is out shopping: ask again when they are back.`;
    return stalls.busy.has(id) || [...stalls.open.values()].some(rec => rec.entry === entry) ? `${name} is at their stall: ask again when it is closed.` : null;
  }

  /**
   * Command (sim commands, both packs). The player sells `units` of `good` to the villager for `ask` copper in all. Waits while the sim steps a day. A no (not within reach, the player lacks the goods, the villager cannot pay in coin
   * they hold, or the villager's own words from the sim) moves nothing and is returned as words; the coin the villager put in their pack is handed back to the sim either way. A sale the sim booked and the packs then refuse THROWS.
   * @param {number} id - the villager's person id @param {string} good @param {number} units - whole, 1 or more @param {number} ask - whole copper, 0 or more
   * @returns {Promise<string>} one line for the panel
   */
  async sell(id, good, units, ask) {
    const rt = this.rt;
    if (this.busy.has(id)) return "Wait: they are busy with you.";
    this.busy.add(id);
    try {
      while (rt.sim.busy) await nextFrame();
      const e = rt.avatars.entries.get(id), person = this.personOf(id);
      if (!e || !person) return `${person?.name ?? "That villager"} is not here.`;
      const villager = rt.stalls.actorOf(e), name = personName(villager), mine = rt.g.inventory, item = GOOD_ITEM[good], town = e.town.id;
      if (!keeperReached(villager, rt.g.player.eye, rt.stalls.counterOf(e))) return `Stand next to ${name} to sell.`;
      if (mine.count(item) < units) return `You have ${mine.count(item)} ${good}.`;
      const inUse = this.inUse(id, e, name);
      if (inUse) return inUse;
      const tabs = rt.tabsOn, price = tabs ? centiOf(ask) : Number.isInteger(ask) ? ask * CENTI_PER_COPPER : null; // the sim keeps a tab in whole hundredths of a copper (tabdesk.js); without tabs the price is whole coppers
      if (price === null) return tabs ? "Name a price in hundredths of a copper (0.05, 0.3, 2)." : "Name a price in whole copper.";
      const onTab = tabs && price > 0, owed = onTab ? await rt.sim.command({kind: "tab_owes", debtor: id, creditor: PLAYER}) : 0;
      const opened = await rt.sim.command({kind: "shop_open", town, person: id, household: true});
      const left = Object.entries(tillCoins(opened.coin)).reduce((sum, [key, n]) => sum + putAtStall(villager.inv, [{id: ITEM[key], n}]), 0);
      if (left) throw new Error(`villager ${name}: the coin of the purse does not fit the pack`);
      const refuse = async words => { await rt.shop.putCoinBack(id, town, villager); return words; };
      const coin = onTab ? payNow(owed, price, valueOf(purseOf(villager.inv)), ID.v9.credit.repayKeep) : ask; // the whole coppers handed over with the sale: every whole copper of what they owe you after it, when they hold it and the copper they keep (credit.repayKeep)
      const plan = settle(coin, purseOf(villager.inv), purseOf(mine), "You");
      if (plan.why) return refuse(`${name} cannot pay ${coinWords(breakdown(coin))} in coin: ${plan.why.replace(/^You have/, "they have")}`);
      const reply = await rt.sim.command(onTab ? {kind: "tab_sale", deal: {kind: SELL_COMMAND, town, person: id, good, units, coin, price}, centi: price, settle: coin} : {kind: SELL_COMMAND, town, person: id, good, units, coin});
      if (reply.refused) return refuse(`${name}: "${reply.refused}"`);
      const pay = items(plan.pay), back = items(plan.change);
      const why = exchange(mine, villager.inv, [{key: item, n: units}, ...back], pay, "You", name);
      if (why) throw new Error(`the sim booked the sale of ${units} ${good} to ${name} and the packs refused it: ${why}`);
      villager.handed(playerPerson(rt.g), pay.map(spec), [{spec: item, n: units}, ...back.map(spec)]);
      rt.packs.stallGain(villager.inv, good, units);
      rt.shop.carrying.set(id, [...(rt.shop.carrying.get(id) ?? []), {good, units}]); // the villager carries it to the house crate (stallbuy.js stow)
      await rt.shop.putCoinBack(id, town, villager);
      return onTab ? `Sold ${units} ${good} to ${name} for ${copperWords(price)}${coin ? `: ${coinWords(breakdown(coin))} paid now` : ", on their tab"}. ${tabLine(name, reply.balance) ?? "Nothing owed."}` : `Sold ${units} ${good} to ${name} for ${coinWords(breakdown(ask))}.`;
    } finally { this.busy.delete(id); }
  }
}
