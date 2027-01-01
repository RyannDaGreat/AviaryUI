/**
 * A sale at a market stall is an act between two people who are both there. The seller is a villager's body behind the stall, awake, at their post; the goods are the real items in their
 * pack; the coin is real coin items (copper, silver, gold: coins.js) that move from the buyer's pack to the seller's pack, with change in real coins. Nobody at the stall: no sale, and the
 * words say who sells there and when. There is no town store and no treasury in this file.
 *
 * Near and far: while a seller stands at the stall (a body, mob.doing "is selling at the stall"), THE STALL'S CRATE (rec.crate, an Inventory the desk keeps for the open stall: the sim's own "stall crate") is the truth about the goods and THEIR PACK about their purse
 * (R2: the keeper's own loaves and wheat stay in the pack and are never counted as stall goods). When they open the stall the sim hands
 * over what the person has for sale and their coin (sim command `stall_open`); when they leave the stall, or the town goes far, the crate's goods and the pack's coin go back (`stall_close`). One source of
 * truth per side, converted at the change of side, never both at once. The two commands are the sim's half (v9; see agents/.scratchpad/market1/interface.txt).
 *
 * Glossary: keeper = the person at the stall now; open stall = a keeper's pack holds what the sim gave them; purse = the coin items of a pack, by coin kind; settle = pick the coins that pay and the coins that come back.
 * Every value not taken from the game is invented and not approved by the owner.
 */
import {Inventory} from "../../inventory.js";
import {townOf} from "./townof.js";
import {endFailedJob} from "../persongone.js";
import {ITEM} from "../../items.js";
import {roomFor} from "./crewstock.js";
import {takeStacks, putStacks, withPlace} from "../../actor/carry.js";
import {STALL_PLACE} from "./packdesk.js";

/** Command. putStacks / takeStacks for the stall's own goods and coin: the pack desk (packdesk.js) does not report them, they are in the sim's stall crate and pack, not in "pack of p". */
export const putAtStall = (inv, stacks) => withPlace([inv], STALL_PLACE, () => putStacks(inv, stacks));
export const takeAtStall = (inv, spec, n) => withPlace([inv], STALL_PLACE, () => takeStacks(inv, spec, n));
import {keeperReached, counterCells, playerPerson} from "../../actor/stall.js";
import {personName} from "../../actor/actor.js";
import {COPPER_PER_SILVER, SILVER_PER_GOLD} from "../coins.js";
import {JOB_GOOD, GOOD_ITEM, GOOD_SPEC} from "./goods.js";
import {stallCost} from "./contracts.js";
import {lotUnits, askWords} from "../v9/lots.js";
import {hasTabAsk, playerSplit, copperWords, noTabWords, debtWords, priceWords, boughtWords, CENTI_PER_COPPER, PLAYER} from "./tabdesk.js";
import {REACH} from "../../blockwork.js";

/** The schedule word of a person standing behind their stall (schedule.js whereIn). */
export const STALL_DOING = "is selling at the stall";
/** The sim's refusal of stall_open when the person lists none of the good (v9/stallsync.js stallOpen): the one error a stale person view makes. */
const NO_LISTING = /has no listing of this good/;

/**
 * Pure function. Whether a sim has stalls: its `state.capabilities` list both stall_open and stall_close (v9; v3 to v8 do not, and keep the old town store).
 * @param {string[]|undefined} capabilities
 * @returns {boolean}
 * @example hasStalls(["damage_building", "stall_open", "stall_close"]) // true
 * @example hasStalls(["damage_building"]) // false
 */
export const hasStalls = capabilities => (capabilities ?? []).includes("stall_open") && (capabilities ?? []).includes("stall_close");
/** Milliseconds between looks while a click waits for the sim's step to end: one display frame (a step is short; waiting longer would show). */
const FRAME_MS = 16;
/** Near-pure function (resolves after one display frame: depends on time). @returns {Promise<void>} @example await nextFrame() // ~16 ms later */
const nextFrame = () => new Promise(resolve => setTimeout(resolve, FRAME_MS));
/** Copper value of each coin kind, biggest first. */
export const COIN_VALUE = [["gold_coin", COPPER_PER_SILVER * SILVER_PER_GOLD], ["silver_coin", COPPER_PER_SILVER], ["copper_coin", 1]];
/** Pack slots a stall keeps free for the coin a sale brings: one per kind of coin (copper, silver, gold); a pack full of goods cannot take payment (a technical limit: the items need slots). */
export const COIN_SLOTS = COIN_VALUE.length;

/**
 * Pure function. Whether a stall that was just opened has had all of it given back to the sim (nothing fitted the pack): the sim then has no stall, so the desk must keep no record of one.
 * @param {{units: number, coin: number}} got what stall_open gave @param {{units: number, coin: number}} from what the pack kept (got less what went back)
 * @returns {boolean}
 * @example everythingReturned({units: 1803, coin: 236}, {units: 0, coin: 0}) // true (the pack was full of wheat)
 * @example everythingReturned({units: 1803, coin: 236}, {units: 1500, coin: 236}) // false (part of the goods fitted)
 * @example everythingReturned({units: 0, coin: 0}, {units: 0, coin: 0}) // false (an empty stall was opened and nothing was sent back)
 */
export const everythingReturned = (got, from) => (got.units > 0 || got.coin > 0) && from.units === 0 && from.coin === 0;
/** The words of each coin kind in a sentence. */
const COIN_WORD = {gold_coin: "gold", silver_coin: "silver", copper_coin: "copper"};

/**
 * Pure function. The coin kinds that make exactly `copper` out of a purse, biggest coins first (each coin divides the next, so taking the biggest that fits is exact). Null when the purse cannot.
 *
 * @param {number} copper - whole copper to make @param {Object<string, number>} purse - coins held, by kind (a missing kind is 0)
 * @returns {Object<string, number>|null} coins to hand over, by kind
 * @example coinsFor(250, {silver_coin: 3, copper_coin: 100}) // {silver_coin: 2, copper_coin: 50}
 * @example coinsFor(50, {silver_coin: 3}) // null (no copper to make 50)
 */
export function coinsFor(copper, purse) {
  const out = {};
  let left = copper;
  for (const [key, value] of COIN_VALUE) {
    const n = Math.min(purse[key] ?? 0, Math.floor(left / value));
    if (n > 0) { out[key] = n; left -= n * value; }
  }
  return left === 0 ? out : null;
}

/**
 * Pure function. A sum in the biggest coins (a coin kind has no limit: a purse is filled from the sim's number in gold, silver and copper).
 * @param {number} copper @returns {Object<string, number>}
 * @example breakdown(10250) // {gold_coin: 1, silver_coin: 2, copper_coin: 50}
 */
export function breakdown(copper) {
  return coinsFor(copper, Object.fromEntries(COIN_VALUE.map(([key]) => [key, Infinity])));
}

/** Pure function. The copper value of a purse. @param {Object<string, number>} purse @example valueOf({silver_coin: 2, copper_coin: 5}) // 205 */
export const valueOf = purse => COIN_VALUE.reduce((sum, [key, value]) => sum + (purse[key] ?? 0) * value, 0);

/** Coins of each smaller kind a person at a stall or shopping carries ready for change (the sim knows only a sum: 300 copper would be 3 silver and no small coin, and no price below a silver could be paid from it). Invented, not approved by the owner. */
export const TILL_FLOAT = 20;

/**
 * Pure function. A sum as the coins of a pocket: the biggest coins (breakdown), except that a bigger coin is changed into the next smaller kind until there are TILL_FLOAT of that kind or no bigger coin is left. The value is the same.
 * @param {number} copper @returns {Object<string, number>}
 * @example tillCoins(300) // {silver_coin: 2, copper_coin: 100}  (one silver changed into 100 copper)
 * @example tillCoins(15) // {copper_coin: 15}
 */
export function tillCoins(copper) {
  const out = breakdown(copper);
  COIN_VALUE.slice(0, -1).forEach(([big, bigValue], i) => {
    const [small, smallValue] = COIN_VALUE[i + 1], ratio = bigValue / smallValue;
    while ((out[small] ?? 0) < TILL_FLOAT && (out[big] ?? 0) > 0) { out[big]--; out[small] = (out[small] ?? 0) + ratio; }
  });
  return Object.fromEntries(Object.entries(out).filter(([, n]) => n > 0));
}

/** Query. The coin items of a pack, by kind. @param {import("../../inventory.js").Inventory} inv @example purseOf(inv) // {gold_coin: 0, silver_coin: 1, copper_coin: 7} */
export const purseOf = inv => Object.fromEntries(COIN_VALUE.map(([key]) => [key, inv.count(key)]));

/**
 * Pure function. A sum of coin in words.
 * @param {Object<string, number>} coins @example coinWords({silver_coin: 1, copper_coin: 5}) // "1 silver and 5 copper coin" @example coinWords({}) // "no coin"
 */
export function coinWords(coins) {
  const parts = COIN_VALUE.filter(([key]) => coins[key] > 0).map(([key]) => `${coins[key]} ${COIN_WORD[key]}`);
  return parts.length ? `${parts.join(" and ")} coin` : "no coin";
}

/**
 * Pure function. What the buyer hands over and what the seller gives back for a price: the cheapest payment the buyer's coins make exactly (a sum the price is rounded up to a coin kind for when
 * they cannot), and the change out of the seller's own coins. `{why}` in words when no way works.
 *
 * @param {number} price - whole copper @param {Object<string, number>} buyer - the buyer's purse @param {Object<string, number>} seller - the seller's purse @param {string} sellerName
 * @returns {{pay: Object<string, number>, change: Object<string, number>}|{why: string}}
 * @example settle(7, {copper_coin: 10}, {}) // {pay: {copper_coin: 7}, change: {}}
 * @example settle(7, {silver_coin: 1}, {copper_coin: 100}, "Nell") // {pay: {silver_coin: 1}, change: {copper_coin: 93}}
 * @example settle(7, {silver_coin: 1}, {}, "Nell") // {why: "Nell has no change for your coins: pay with smaller coin"}
 * @example settle(500, {copper_coin: 3}, {}, "Nell") // {why: "You have 3 copper coin; it costs 5 silver coin"}
 */
export function settle(price, buyer, seller, sellerName = "The seller") {
  if (valueOf(buyer) < price) return {why: `You have ${coinWords(buyer)}; it costs ${coinWords(breakdown(price))}`};
  for (const sum of new Set(COIN_VALUE.map(([, value]) => Math.ceil(price / value) * value).sort((a, b) => a - b))) {
    const pay = coinsFor(sum, buyer), change = pay && coinsFor(sum - price, seller);
    if (change) return {pay, change};
  }
  return {why: `${sellerName} has no change for your coins: pay with smaller coin`};
}

/** Pure function. The items of a coin-kind object as `{key, n}` lists. @example items({copper_coin: 7}) // [{key: "copper_coin", n: 7}] */
const items = coins => Object.entries(coins).map(([key, n]) => ({key, n}));

/**
 * Command (changes both packs, or neither). Each side hands the other the items it gives, all or nothing: both sides' items leave first (so a slot just emptied can be reused) and arrive after.
 * Tried on copies first; refused in words when a pack lacks an item or has no room.
 *
 * @param {Inventory} a @param {Inventory} b @param {Array<{key: string, n: number}>} aGives @param {Array<{key: string, n: number}>} bGives @param {string} aName @param {string} bName
 * @returns {string} "" when done, else the reason (nothing moved)
 * @example exchange(player.inventory, keeper.inv, [{key: "copper_coin", n: 7}], [{key: "bread", n: 1}], "You", "Nell") // ""
 */
export function exchange(a, b, aGives, bGives, aName, bName) {
  const why = exchangeWhy(a, b, aGives, bGives, aName, bName);
  if (why) return why;
  swap(a, b, aGives, bGives);
  return "";
}

/**
 * Query (the packs are not changed; tried on copies). Why an exchange would be refused: a side lacks an item it gives, or a pack has no room for what it is given (named: a keeper whose pack is full of goods cannot be paid); "" when it would go through.
 * @param {Inventory} a @param {Inventory} b @param {Array<{key: string, n: number}>} aGives @param {Array<{key: string, n: number}>} bGives @param {string} aName @param {string} bName
 * @returns {string}
 * @example exchangeWhy(player.inventory, keeper.inv, [{key: "copper_coin", n: 7}], [{key: "bread", n: 1}], "You", "Nell") // ""
 */
export function exchangeWhy(a, b, aGives, bGives, aName, bName) {
  for (const [inv, gives, name] of [[a, aGives, aName], [b, bGives, bName]]) {
    const short = gives.find(g => inv.count(g.key) < g.n);
    if (short) return `${name} ${name === "You" ? "have" : "has"} ${inv.count(short.key)} of the ${short.n} ${short.key.replace("_", " ")}`;
  }
  const clone = inv => Object.assign(new Inventory(), {slots: inv.slots.map(s => s && {...s})});
  const full = swap(clone(a), clone(b), aGives, bGives, aName, bName);
  return full ? `the pack of ${full} has no room for what it is given` : "";
}

/** Command (changes both packs). Both sides' items leave first, then arrive. Returns the name of the side whose pack had no room for what it was given (what did not fit is lost: check with exchangeWhy first), or "". */
function swap(x, y, xGives, yGives, xName, yName) {
  const out = [[x, y, xGives, yName], [y, x, yGives, xName]].map(([from, to, gives, toName]) => ({to, toName, stacks: gives.flatMap(g => takeAtStall(from, g.key, g.n))}));
  return out.find(({to, stacks}) => putAtStall(to, stacks) > 0)?.toName ?? "";
}
/**
 * Pure function. What the player is told when nobody is at the stall of a good.
 * @param {{name: string, job: string}|undefined} seller - a person of the town who sells the good, if any @param {string} good @param {string} town
 * @example nobodyWords({name: "Nell Gale", job: "baker"}, "bread", "Oakford") // "Nobody is at the stall. Nell Gale sells bread when they stand at a stall."
 * @example nobodyWords(undefined, "wine", "Oakford") // "Nobody is at the stall. Nobody in Oakford sells wine at a stall."
 */
export function nobodyWords(seller, good, town) {
  if (!seller) return `Nobody is at the stall. Nobody in ${town} sells ${good} at a stall.`;
  return `Nobody is at the stall. ${seller.name} sells ${good} when they stand at a stall.`;
}

/**
 * Pure function. The town panel line about who sells a good: the person, or null when nobody of the town sells it.
 * @param {{name: string, job: string}|undefined} seller @param {string} good
 * @example sellerLine({name: "Nell Gale", job: "baker"}, "bread") // "Nell Gale sells bread at the stall"
 * @example sellerLine(undefined, "wine") // null
 */
export function sellerLine(seller, good) {
  if (!seller) return null;
  return `${seller.name} sells ${good} at the stall`;
}

/**
 * The stall desk of a running Frontier: opens a stall when its seller stands at it, closes it when they leave, and sells to the player. Not a store: it holds nothing itself.
 */
export class StallDesk {
  /**
   * @param {{sim: {command: Function}, avatars: {entries: Map<number, object>}, actors: {actorOfPerson: Function}, g: object, state: object}} rt - the FrontierRuntime
   * (entries: life.js, `{person, mob, town}`; g: the game, `inventory` and `player.eye`)
   */
  constructor(rt) { this.rt = rt; this.open = new Map(); this.busy = new Set(); this.failed = new Set(); this.goneWords = []; this.paused = new Map(); this.stale = []; /* words of the views found a day old (openStall) */ this.standsFor = new Map(); /* stander's person id -> the lister's id, set each frame by the stall duty (stallduty.js) */ this.creditors = new Set(); /* ids of the villagers the player bought on a tab from or opened a window with: debts() asks the sim what is owed to each */ }

  /** Query. Whether a villager stands at their stall now (a body behind it, not walking). @param {{mob: {doing: string}}} e */
  static selling = e => e.mob?.doing === STALL_DOING;

  /**
   * Query. The cells of the counter a villager stands behind while he sells at his stall: they do not block the sight of a deal (keeperReachWhy). None for a seller who is not at a stall place (a door sale has no counter).
   * @param {{mob?: {doing: string, body: object}, places?: {stall?: {target: number[]}}}} e @returns {Array<{x: number, y: number, z: number}>} @example desk.counterOf(tomasEntry) // [{x: 854, y: 41, z: 352}, {x: 854, y: 42, z: 352}]
   */
  counterOf(e) { return StallDesk.selling(e) && e.places?.stall ? counterCells(e.places.stall.target, this.actorOf(e).body) : []; }

  /**
   * Query. Whether a villager is still alive in the sim's view of their town: the people list of the last step. The entry of a person who died in a step stays until the next select pass drops it, and its body still stands: a stall or a door sale must not be opened for it (the sim refuses a dead person).
   * @param {{person: {id: number}, town: {id: number}}} e @returns {boolean} @example desk.alive(entry) // false for the entry of a seller who died in the last step
   */
  alive(e) { return !!this.rt.state.people[e.town.id]?.some(p => p.id === e.person.id); }

  /** Query. Whether a villager has a body out and is not asleep (a door sale is made where they are). @param {{mob?: {body: object, doing?: string}}|undefined} e @example StallDesk.awake({mob: {body: {}, doing: "walks"}}) // true */
  static awake = e => !!e?.mob?.body && !/asleep/.test(e.mob.doing ?? "");

  /**
   * Query. Whether a person's pack holds their purse as coin items right now (a shop trip, from shop_open asked to putCoinBack): no stall may open on them. A runtime with no shop desk has no purses.
   * @param {number} id @returns {boolean}
   * @example desk.purseOut(7) // true between a shopper's shop_open and putCoinBack
   */
  purseOut(id) { return !!this.rt.shop?.purse.has(id); }

  /**
   * Command (sim commands, packs). One look at every villager: a seller who has reached the stall opens it, an open stall whose seller left (or whose body is gone) closes. Runs each frame; a person's
   * opening or closing is one sim command at a time. Returns the promises started (a test waits on them).
   * @returns {Promise<void>[]}
   */
  update() {
    const entries = this.rt.avatars.entries, started = [];
    if (!this.rt.stallsOn) return started; // a sim without stall_open (v3 to v8) has no stalls: nobody opens one and nothing is asked of it
    if (this.rt.sim.busy) return started; // the worker is stepping days: no stall opens or closes behind the step (a keeper may die in it); stepSim closed them all before it
    for (const e of entries.values()) {
      const id = e.person.id;
      if (this.paused.has(id) && (!StallDesk.selling(e) || this.failed.has(id))) this.paused.delete(id); // their stall was closed for a step and they have left it for good
      const lister = this.standsFor.get(id) ?? id, listing = lister === id ? e : entries.get(lister); // a household member the duty sent to stand at someone else's listing (stallduty.js standerFor) opens that listing
      if (this.busy.has(lister) || this.failed.has(lister) || !listing || !this.alive(e)) continue; // the dead open nothing (their entry stays until the next select pass)
      const good = listing.person.forSale?.good ?? JOB_GOOD[listing.person.job];
      if (StallDesk.selling(e) && !this.open.has(lister) && good && listing.person.forSale !== null && !this.purseOut(e.person.id)) /* purseOut: his pack holds (or is about to hold) his purse on a shop trip: the stall's coin would mix with it and shop_close would fail (need19) */ /* forSale null = no listing in the sim: they simply do not open (stall_open would throw); the stall is for the good they LIST, which is not always their trade's (a farmer lists ore) */ started.push(this.run(lister, () => this.openStall(e, good, false, lister)));
    }
    for (const [id, rec] of this.open) if (!rec.door && !this.busy.has(id) && !this.failed.has(id) && entries.has(rec.entry.person.id) && !StallDesk.selling(rec.entry)) started.push(this.run(id, () => this.closeStall(rec.entry))); // the one who stands there (the lister, or a member of their household) has left the stall
    for (const [id, rec] of this.open) if (!this.busy.has(id) && !this.failed.has(id) && entries.has(rec.entry.person.id) && !rec.entry.mob?.body) started.push(this.run(id, () => this.closeStall(rec.entry))); // the keeper (a door seller out of the body radius, or any keeper whose body went) has no body: the stall closes now, goods and coin back to the lister as at a normal close, before anything asks for their actor's body
    for (const id of this.paused.keys()) if (!entries.has(id)) this.paused.delete(id); // gone with the body (died or far)
    for (const [id, rec] of this.open) if (!entries.has(rec.entry.person.id) && !this.busy.has(id)) started.push(this.run(id, () => this.closeStall(rec.entry)));
    return started;
  }

  /**
   * Command (sim commands, packs). Closes every open stall now, booking each sale. Runs before the sim is asked for days (runtime.js stepSim): a keeper can only die inside a step, and the sim
   * refuses to book a sale after a death (v9 stall_close), so no stall is open while the sim steps; the keepers' stalls open again on the next frame. The sim runs in a worker, so a settle
   * function it called at the moment of death could not read the packs: this order replaces it. A stall that is opening at this moment (its stall_open not answered yet) is left to open.
   * @returns {Promise<void>[]} the closings started (a test waits on them)
   */
  closeAll() {
    for (const [id, rec] of this.open) if (!rec.door) this.paused.set(id, {town: rec.town, good: rec.good}); // a door sale is not paused (the buy window asks again); closed for the step only: the keeper is still at their post, and a click on Buy waits for the stall to open again (buyLater)
    return [...this.open.keys()].flatMap(id => this.closeOf(id));
  }

  /**
   * Command (as closeAll). Closes one person's stall now with its sale booked: the near side's settle step BEFORE a near death is applied (main's ruling, spec 7.21: the stall closes and the sale is
   * booked, then the death). Nothing yet calls it for a death on the near side: villagers have no health layer, so nothing near kills one. An empty list when their stall is not open or is opening.
   * @param {number} id - the person @returns {Promise<void>[]}
   */
  closeOf(id) {
    const rec = this.open.get(id);
    return rec && !this.busy.has(id) ? [this.run(id, () => this.closeStall(rec.entry))] : [];
  }

  /** Command. Runs one open or close for a person, one at a time; an error goes up (nothing is swallowed). @param {number} id @param {() => Promise<void>} job @returns {Promise<void>} */
  async run(id, job) {
    this.busy.add(id);
    try { await job(); } catch (error) { endFailedJob(this, id, error); } finally { this.busy.delete(id); } // a failed person is not tried again every frame: the error goes up once, loudly (a person gone when the sim ran the command: said in goneWords, not thrown)
  }

  /**
   * Command. Asks the sim for what the person has for sale and their coin, and puts it in their pack. What does not fit goes straight back to the sim.
   * @param {object} e - a villager's entry @param {string} [good] - the good of the listing (their trade's good when not given) @param {boolean} [door] - a sale where the seller is, not at the stall: the open record carries `door`, so update() does not close it when the seller is away from the post (the shopper's trip closes it)
   */
  async openStall(e, good = JOB_GOOD[e.person.job], door = false, lister = e.person.id) {
    if (this.purseOut(e.person.id)) throw new Error(`openStall: ${e.person.name} (${e.person.id}) is on a shop trip with his purse out: the stall's coin would go into the pack with the purse (shop_close would fail)`); // the invariant: update() and the door sale check it first; an ordering bug says itself here
    const town = e.town.id, id = lister;
    if (!e.mob?.body && !this.rt.actors.byPerson.get(e.person.id)) { this.stale.push(`${e.person.name} has no body now: no stall opens`); return false; } // no body and never had an actor: asked BEFORE the sim command, which takes the goods and coin out of the town at once (v9page: the pack could not be made after it, and nothing closed the stall)
    const actor = this.actorOf(e); // taken before the await: the body may go while the sim answers, the actor stays
    let got;
    try { got = await this.rt.sim.command({kind: "stall_open", town, person: id, good, ...(lister === e.person.id ? {} : {stander: e.person.id})}); } // a stander other than the lister: the household's goods and coin go into THEIR pack, and the sale is the lister's
    catch (error) { // the one expected case: the person view is a day old and the listing was sold since (a door sale races the market): the view is corrected, nothing opens; any other error goes up
      if (!NO_LISTING.test(error.message)) throw error;
      const view = this.rt.avatars.entries.get(lister)?.person;
      if (view) view.forSale = null;
      this.stale.push(`${view?.name ?? lister} has no ${good} listed now (their view was a day old)`);
      return false;
    }
    const item = ITEM[GOOD_ITEM[good]], crate = new Inventory(), packHasCoinSlots = actor.inv.slots.filter(s => !s).length >= COIN_SLOTS, room = packHasCoinSlots ? roomFor(crate, GOOD_ITEM[good]) : 0; // the stall's goods lie in the stall's crate, never in the keeper's pack (R2): the pack keeps his own loaves and wheat, and the coin. COIN_SLOTS empty slots must stay free in the pack: a sale is paid in coin items (one slot per kind of coin) and a pack full of his own goods cannot take them (Rolf Tanner's 2304 grain: "the pack has no room for what it is given", every buyer refused): then the stall does not open
    const unitsLeft = got.units - Math.min(got.units, room) + putAtStall(crate, [{id: item, n: Math.min(got.units, room)}]);
    const coinLeft = Object.entries(tillCoins(got.coin)).reduce((sum, [key, n]) => sum + putAtStall(actor.inv, [{id: ITEM[key], n}]) * COIN_VALUE.find(c => c[0] === key)[1], 0);
    if (unitsLeft || coinLeft) await this.rt.sim.command({kind: "stall_close", town, person: id, good, units: unitsLeft, coin: coinLeft, from: {units: unitsLeft, coin: coinLeft}}); // what did not fit goes back: no sale
    const from = {units: got.units - unitsLeft, coin: got.coin - coinLeft};
    if (everythingReturned(got, from)) { this.stale.push(`${personName(actor)} has no room in the pack for the ${good} listed: the stall did not open`); return false; } // the sim removed the stall when all of it came back (v9/stallsync.js closeStall: empty crate and pack): a record of it would be closed again, "no such stall is open" (market14, Dunfell day 6: a baker whose pack the draw had filled with 2304 wheat)
    this.paused.delete(id); this.open.set(id, {entry: e, town, good, door, ask: got.ask, from, crate});
    return true;
  }

  /**
   * Command. Takes the goods and coin of the stall out of the person's pack and gives them back to the sim, with what the stall was opened with, so the sim books the sale. When the sim says the
   * keeper died while the stall was open (it closed the stall at its own record), the pack's items are the world's to drop: they are dropped at the keeper's feet.
   * @param {object} e - a villager's entry
   */
  async closeStall(e) {
    const id = this.listerOf(e), rec = this.open.get(id), actor = this.actorOf(e), goodKey = GOOD_ITEM[rec.good];
    const count = stacks => stacks.reduce((sum, s) => sum + s.n, 0); // the goods are the crate's, the coin is the pack's: what the keeper carries of his own (told loaves, wheat) is never counted
    const taken = [{key: goodKey, n: count(takeAtStall(rec.crate, goodKey, Infinity))}, ...COIN_VALUE.map(([key]) => ({key, n: count(takeAtStall(actor.inv, key, Infinity))}))];
    const units = taken[0].n, coin = taken.slice(1).reduce((sum, {key, n}) => sum + n * COIN_VALUE.find(c => c[0] === key)[1], 0);
    this.open.delete(id);
    let answer; try { answer = await this.rt.sim.command({kind: "stall_close", town: rec.town, person: id, good: rec.good, units, coin, from: rec.from, ...(rec.tab > 0 ? {tab: {centi: rec.tab}} : {})}); } catch (error) { throw new Error(`${error.message} (the desk's record of this stall: ${JSON.stringify({lister: id, stander: e.person.id, door: rec.door, good: rec.good, from: rec.from, simStepping: !!this.rt.sim.busy, standerBody: !!e.mob?.body})})`, {cause: error}); } // the desk's record goes with the sim's refusal (page: "no such stall is open" for a stall the desk thought open, not reproduced: this says who stood and what was recorded); rec.tab = what the player bought on credit at this stall (buyOnTab): one tab entry, debtor the player, creditor the lister (tabs.js tabStallClose)
    if (rec.repaid > 0) await this.rt.sim.command({kind: "tab_settle", town: rec.town, debtor: PLAYER, creditor: id, viaPlayerCoin: rec.repaid}); // the coppers the player handed over to pay the tab (payTab): the coin came into the sim as the stall's earned coin above, this lowers the tab by it
    if (answer?.closedByDeath) for (const {key, n} of taken) if (n > 0) this.rt.g.drop(key, n, actor.body.x, actor.body.y, actor.body.z);
  }

  /** Query. The person whose listing the open stall of this entry is (the lister's id: the entry's own person unless a household member stands in). @param {object} e @returns {number} @example desk.listerOf(standerEntry) // 7 (the lister), or the entry's own id when it stands at its own stall */
  listerOf(e) { return [...this.open].find(([, rec]) => rec.entry === e)?.[0] ?? e.person.id; }

  /** Command. The actor of a villager's entry, named after the person (refusals and events name them). @param {object} e @returns {import("../../actor/actor.js").Actor} */
  actorOf(e) {
    const actor = e.mob?.body ? this.rt.actors.actorOfPerson(e) : this.rt.actors.byPerson.get(e.person.id); // a seller who walked out of the body radius has no body now (entry.mob null): the pack stays with the actor made while they had one, so their open stall can close on it (update)
    if (!actor) throw new Error(`stall desk: ${e.person.name} has no body and never had an actor`);
    actor.name ??= e.person.name;
    return actor;
  }



  /**
   * Query. The units of a good that lie on an open stall: the loaves (or wheat, or stone) in the stall's crate. The keeper's pack is not counted: what he carries of his own (bought, baked) is not on the stall.
   * @param {{good: string, crate: import("../../inventory.js").Inventory}} rec - an open stall's record @returns {number}
   * @example desk.onStall(desk.open.get(7)) // 4 when 4 bread lie in the crate of the stall of person 7
   */
  onStall(rec) { return rec.crate.count(GOOD_ITEM[rec.good]); }

  /**
   * Command (moves items between the stall's crate and the keeper's pack, quietly: STALL_PLACE is no sim book). Runs `deal` (a sale between a buyer's pack and the keeper's pack: exchange) with `qty` units of the stall's good laid
   * from the crate into the keeper's pack, then puts back into the crate any of them the deal did not hand over. Returns what `deal` returns, or the refusal in words when the keeper's pack has no room to hold them.
   * @param {{good: string, crate: import("../../inventory.js").Inventory}} rec @param {import("../../inventory.js").Inventory} inv - the keeper's pack @param {number} qty @param {() => string} deal - returns "" when done, else the reason
   * @returns {string} "" when the deal went through, else the reason (nothing moved)
   * @example desk.dealFromCrate(rec, keeper.inv, 2, () => exchange(buyer.inv, keeper.inv, pay, [{key: "bread", n: 2}], "Ann", "Bo")) // ""
   */
  dealFromCrate(rec, inv, qty, deal) {
    const key = GOOD_ITEM[rec.good], before = inv.count(key);
    if (roomFor(inv, key) < qty) return `the pack of the keeper has no room to lay ${qty} ${rec.good} on the counter`;
    putAtStall(inv, takeAtStall(rec.crate, key, qty));
    try {
      return deal();
    } finally {
      const stray = inv.count(key) - before; // laid goods the deal did not hand over go back on the stall
      if (stray > 0) putAtStall(rec.crate, takeAtStall(inv, key, stray));
    }
  }

  /**
   * Query. The open stall of a person if its keeper is at their post and the player can reach them now (within the player's reach and in view), else null.
   * @param {number} id - the keeper's person id @returns {{id: number, rec: object, actor: object}|null}
   */
  keeperOf(id) {
    const rec = this.open.get(id);
    if (!rec || this.busy.has(id) || !(rec.door ? StallDesk.awake(rec.entry) : StallDesk.selling(rec.entry))) return null; // a door sale is made where the seller is, so only awake and about
    const actor = this.actorOf(rec.entry);
    return keeperReached(actor, this.rt.g.player.eye, this.counterOf(rec.entry)) ?{id, rec, actor} : null;
  }

  /**
   * Query. The sale a person offers where they are (no stall needed): they have a body out, are awake and have units of a good listed in the sim (`forSale`). Null when not.
   * @param {number} id - the person @returns {{entry: object, good: string, units: number}|null}
   * @example desk.doorSale(7) // {entry: <the baker's entry>, good: "bread", units: 3}
   */
  doorSale(id) {
    const entry = this.rt.avatars.entries.get(id), sale = entry?.person.forSale;
    return StallDesk.awake(entry) && this.alive(entry) && sale?.units > 0 && GOOD_ITEM[sale.good] ? {entry, good: sale.good, units: sale.units} : null;
  }

  /** Query. What the person menu offers to buy from a person: the good of their open stall, else of their door sale; null when they sell nothing. @param {number} id @returns {{good: string}|null} */
  offer(id) {
    const rec = this.open.get(id), door = rec ? null : this.doorSale(id);
    return rec ? {good: rec.good} : door ? {good: door.good} : null;
  }

  /** Command (sim, packs). The buy window of a door seller opens their listing on a stall where they stand (as a shopper's door sale does: stallbuy.js shop); nothing when it is open already or they sell nothing. @param {number} id @returns {Promise<void>} */
  async openDoor(id) {
    const sale = this.open.has(id) ? null : this.doorSale(id);
    if (sale) await this.run(id, () => this.openStall(sale.entry, sale.good, true));
  }

  /** Command (sim, packs). The buy window closed: a door sale's stall closes with the sale booked (closeStall); a stall at a post is left to its keeper. @param {number} id @returns {Promise<void>} */
  async closeDoor(id) {
    const rec = this.open.get(id);
    if (rec?.door && !this.busy.has(id)) await this.run(id, () => this.closeStall(rec.entry));
  }

  /** Query. The open stall of a good in a town whose keeper the player can reach now, or null. @param {number} townId @param {string} good @returns {{id: number, rec: object, actor: object}|null} */
  keeperFor(townId, good) {
    for (const [id, rec] of this.open) if (rec.town === townId && rec.good === good) { const k = this.keeperOf(id); if (k) return k; }
    return null;
  }

  /**
   * Query. The units of a good that really lie on the stalls of a town now: what each open stall's keeper's pack holds of it, less the units they carry as a pack of their own (packdesk.js told), which are not the stall's.
   * A town with no open stall of the good shows none: an empty stall looks empty. goodsshow.js draws the piles from this on a sim with stalls.
   * @param {number} townId @param {string} good @returns {number}
   * @example desk.shownUnits(0, "bread") // 4 (the keeper's pack holds 4 bread for sale), 0 when nobody stands at a bread stall
   */
  shownUnits(townId, good) {
    let sum = 0;
    for (const rec of this.open.values()) if (rec.town === townId && rec.good === good) sum += this.onStall(rec);
    return sum;
  }

  /**
   * Query. What buying `qty` units from a keeper would be: the price, the coins handed over and the change, or `why` in words.
   * @param {{actor: object, rec: object}} k @param {number} qty @param {import("../../inventory.js").Inventory} [buyer] - the buyer's pack (the player's when not given) @returns {{price: number, pay: object, change: object}|{why: string}}
   * @example desk.quote(desk.keeperOf(7), 2) // {price: 14, pay: {silver_coin: 1}, change: {copper_coin: 86}}
   */
  quote(k, qty, buyer = this.rt.g.inventory) {
    const name = personName(k.actor), stock = this.onStall(k.rec), good = k.rec.good;
    if (stock < qty) return {why: stock ? `${name} has only ${stock} ${good} at the stall.` : `${name} has no ${good} at the stall.`};
    const lot = lotUnits(k.rec.ask);
    if (qty < lot) return {why: `${name} sells ${good} in lots of ${lot}: ${lot} for a copper.`, lot}; // under a copper a unit, so no single unit is a sale (v9/lots.js)
    const price = stallCost(qty, k.rec.ask), plan = settle(price, purseOf(buyer), purseOf(k.actor.inv), name);
    return plan.why ? plan : {price, ...plan};
  }

  /**
   * Command (moves items between the player's pack and the keeper's pack). The player buys `qty` units from a keeper they reach.
   * @param {{actor: object, rec: object}} k @param {number} qty @returns {string} one line for the panel
   */
  buyFrom(k, qty) {
    const plan = this.quote(k, qty);
    if (plan.why) return plan.why;
    const name = personName(k.actor), item = GOOD_ITEM[k.rec.good], pay = items(plan.pay), back = items(plan.change);
    const why = this.dealFromCrate(k.rec, k.actor.inv, qty, () => exchange(this.rt.g.inventory, k.actor.inv, pay, [{key: item, n: qty}, ...back], "You", name));
    if (why) return why;
    const spec = ({key, n}) => ({spec: key, n});
    k.actor.handed(playerPerson(this.rt.g), [{spec: item, n: qty}, ...back.map(spec)], pay.map(spec));
    return `Bought ${qty} ${k.rec.good} from ${name} for ${coinWords(breakdown(plan.price))}${back.length ? `, ${coinWords(plan.change)} back in change` : ""}.`;
  }

  /**
   * Command (as buyFrom). The player buys `qty` units of a good in a town from whoever sells it at a stall they reach; no one there: the words say who sells and when.
   * @param {number} townId @param {string} good @param {number} qty @returns {string}
   */
  buy(townId, good, qty) {
    const k = this.keeperFor(townId, good);
    return k ? this.buyFrom(k, qty) : nobodyWords(this.rt.state.people[townId]?.find(p => JOB_GOOD[p.job] === good), good, townOf(this.rt.state.snap, townId).name);
  }

  /**
   * Command (as buy, after a wait). The player's click on Buy: while the sim steps a day, or a stall is closed for the step (closeAll) and the keeper is still at their post, the click waits until
   * the sim is free and the stall has opened again, then the sale is made: the player sees nothing. If the keeper died in the step the words say so in the world's terms.
   * @param {number} townId @param {string} good @param {number} qty @returns {Promise<string>}
   */
  async buyLater(townId, good, qty) {
    const first = this.keeperFor(townId, good)?.id ?? [...this.paused].find(([, p]) => p.town === townId && p.good === good)?.[0];
    if (first === undefined) return this.buy(townId, good, qty); // nobody is selling it: the same words as ever
    return this.buyKeeperLater(first, qty);
  }

  /**
   * Command (as buyLater). The same wait for one keeper, by person id (the buy window's click). Words: the sale, or that the keeper has died (gone from the sim's people after the step), or that they are not at the stall.
   * @param {number} id - the keeper's person id @param {number} qty @returns {Promise<string>}
   */
  async buyKeeperLater(id, qty) {
    const find = () => Object.values(this.rt.state.people).flat().find(p => p.id === id), name = find()?.name ?? "The keeper"; // the name from the sim view, taken before the step changes it
    while (this.rt.sim.busy || this.paused.has(id)) await nextFrame();
    await this.openDoor(id); // a door sale closed by a step of days opens again for the click
    const k = this.keeperOf(id);
    if (k) return this.buyFrom(k, qty);
    return find() ? `${name} is not at the stall.` : `${name} has died: the stall is closed.`;
  }

  /** Query. Whether the sim lends on a tab (tab_ask), so the buy window offers to pay part later. */
  get lends() { return hasTabAsk(this.rt.state?.capabilities); }

  /**
   * Command (asks the sim; changes nothing). What buying `qty` units on a tab would be: the price exactly (centi-copper), the whole coppers handed over now and the rest owed (tabdesk.js playerSplit), and the SELLER's answer: the same rule he uses for a villager (sim tab_ask,
   * debtor the player -1, creditor the lister, floorCenti 0), asked for everything the player would owe him from this stall (what is already owed at this stall plus this part). When he will not lend, the player pays whole coppers if he can, else `why` carries the seller's words.
   * @param {{id: number, rec: object, actor: object}} k @param {number} qty
   * @returns {Promise<{price: number, pay: object, change: object, tab: {centi: number, total: number}|null}|{why: string}>} price = coppers handed over now; tab = null when nothing is owed
   */
  async tabQuote(k, qty) {
    const name = personName(k.actor), total = Math.round(qty * k.rec.ask * CENTI_PER_COPPER), stock = this.onStall(k.rec);
    if (stock < qty || total < 1) return this.quote(k, qty); // the stock words; a free good has no tab entry of nothing (the sim wants 1 centi or more)
    const mine = purseOf(this.rt.g.inventory), {paid, owed} = playerSplit(total, valueOf(mine));
    const lend = owed ? await this.rt.sim.command({kind: "tab_ask", town: k.rec.town, debtor: PLAYER, creditor: k.id, centi: owed, pending: k.rec.tab ?? 0, floorCenti: 0}) : {ok: true};
    if (!lend.ok) { const cash = this.quote(k, qty), refusal = noTabWords(name, lend.why.numbers); return cash.why ? {why: refusal} : {...cash, tab: null, refused: refusal}; } // not lent to: the old whole-coppers sale, or the seller's words
    const plan = settle(paid, mine, purseOf(k.actor.inv), name);
    return plan.why ? plan : {price: paid, ...plan, tab: owed ? {centi: owed, total} : null};
  }

  /**
   * Command (as buyKeeperLater, on a tab). The player's click on "Buy on a tab": waits as buyKeeperLater does, asks the seller (tabQuote), moves the goods and the whole coppers by exchange, and keeps what is owed on the stall's record (rec.tab): it goes to the sim in ONE entry when the stall closes (closeStall: stall_close with tab).
   * @param {number} id - the keeper's person id @param {number} qty @returns {Promise<string>} the words: what was bought, what was handed over and what is owed to whom
   */
  async buyKeeperOnTab(id, qty) {
    const find = () => Object.values(this.rt.state.people).flat().find(p => p.id === id), name = find()?.name ?? "The keeper";
    while (this.rt.sim.busy || this.paused.has(id)) await nextFrame();
    await this.openDoor(id);
    const k = this.keeperOf(id);
    if (!k) return find() ? `${name} is not at the stall.` : `${name} has died: the stall is closed.`;
    const plan = await this.tabQuote(k, qty);
    if (plan.why) return plan.why;
    if (this.open.get(id) !== k.rec || this.busy.has(id) || !this.keeperOf(id)) return `${name} left the stall while they thought about it.`; // the sim's answer took a moment
    const item = GOOD_ITEM[k.rec.good], pay = items(plan.pay), back = items(plan.change), why = this.dealFromCrate(k.rec, k.actor.inv, qty, () => exchange(this.rt.g.inventory, k.actor.inv, pay, [{key: item, n: qty}, ...back], "You", name));
    if (why) return why;
    const spec = ({key, n}) => ({spec: key, n});
    k.actor.handed(playerPerson(this.rt.g), [{spec: item, n: qty}, ...back.map(spec)], pay.map(spec));
    if (plan.tab) k.rec.tab = (k.rec.tab ?? 0) + plan.tab.centi;
    const hand = pay.length ? `you hand over ${coinWords(plan.pay)}${back.length ? ` and get ${coinWords(plan.change)} back` : ""}` : "you hand over no coin";
    this.creditors.add(id);
    return `${plan.refused ? `${plan.refused} ` : ""}${boughtWords(name, qty, k.rec.good, hand, plan.tab?.centi ?? 0, plan.tab ? await this.owedTo(id) : 0)}`;
  }

  /** Query (asks the sim). The buy window's words about what the player owes a seller already (tabdesk.js debtWords): "" when nothing is owed. @param {number} id - the keeper's person id @returns {Promise<string>} */
  async debtWords(id) {
    return debtWords(this.nameOf(id), await this.owedTo(id), Math.floor(valueOf(purseOf(this.rt.g.inventory))));
  }

  /**
   * Command (asks the sim). Tells the player, in the game's say line, what they owe a villager they talk to (nothing is said when nothing is owed). Mutates the game's message line.
   * @param {number} id - the villager's person id @returns {Promise<void>}
   */
  async sayDebt(id) {
    const owed = await this.owedTo(id);
    if (owed > 0) this.rt.g.say(`You owe ${this.nameOf(id)} ${copperWords(owed)}.`);
  }

  /** Query. A villager's name from the town's people. @param {number} id @returns {string} @example desk.nameOf(7) // "Wim Reed" */
  nameOf(id) { return Object.values(this.rt.state.people).flat().find(p => p.id === id)?.name ?? "The keeper"; }

  /**
   * Query (asks the sim). Everything the player owes the villagers they have bought from or met at a stall this game (creditors), for the pack window: [{id, name, centi}], the largest first, only debts above 0.
   * Not shown: a debt the sim holds from before this game was loaded to a villager the player has not met since (the sim has no list of a debtor's creditors).
   * @returns {Promise<{id: number, name: string, centi: number}[]>}
   */
  async debts() {
    const rows = await Promise.all([...this.creditors].map(async id => ({id, name: this.nameOf(id), centi: await this.owedTo(id)})));
    return rows.filter(r => r.centi > 0).sort((a, b) => b.centi - a.centi);
  }

  /**
   * Query (asks the sim). What the player owes a seller already: the sim's tab (tab_owes, debtor the player) plus what this open stall has taken on credit and not yet sent. centi-copper, 0 or more.
   * @param {number} id - the keeper's person id @returns {Promise<number>}
   */
  async owedTo(id) {
    const booked = await this.rt.sim.command({kind: "tab_owes", debtor: PLAYER, creditor: id});
    const rec = this.open.get(id);
    if (booked > 0) this.creditors.add(id); // a debt of an earlier game day: the pack window lists it from now on
    return Math.max(0, booked) + (rec?.tab ?? 0) - (rec?.repaid ?? 0) * CENTI_PER_COPPER;
  }

  /**
   * Query (asks the sim). How many whole coppers of what the player owes this seller they could hand over now: the whole coppers of the debt (a part under a copper cannot be handed over in coin: it waits on the tab until it grows to one), at most the player's coin.
   * @param {number} id - the keeper's person id @returns {Promise<number>}
   */
  async repayable(id) {
    return Math.min(Math.floor(await this.owedTo(id) / CENTI_PER_COPPER), Math.floor(valueOf(purseOf(this.rt.g.inventory))));
  }

  /**
   * Command (moves coins between the player's pack and the keeper's pack). The player hands `coppers` whole coppers of their debt to the seller at the stall (change comes back if the seller has it). The coin is the stall's earned coin and the tab falls by it when the stall closes (closeStall: stall_close, then tab_settle viaPlayerCoin).
   * @param {number} id - the keeper's person id @param {number} coppers - whole coppers, 1 or more @returns {Promise<string>} the words
   */
  async payTab(id, coppers) {
    const find = () => Object.values(this.rt.state.people).flat().find(p => p.id === id), name = find()?.name ?? "The keeper";
    while (this.rt.sim.busy || this.paused.has(id)) await nextFrame();
    const k = this.keeperOf(id);
    if (!k) return find() ? `${name} is not at the stall.` : `${name} has died: the stall is closed.`;
    const owed = await this.owedTo(id), most = Math.floor(owed / CENTI_PER_COPPER);
    if (!(coppers >= 1) || coppers > most) return owed ? `You owe ${name} ${copperWords(owed)}: only whole coppers can be handed over (${most}); the part under a copper stays on the tab until it grows to one.` : `You owe ${name} nothing.`;
    if (this.open.get(id) !== k.rec || this.busy.has(id) || !this.keeperOf(id)) return `${name} left the stall while they thought about it.`;
    const plan = settle(coppers, purseOf(this.rt.g.inventory), purseOf(k.actor.inv), name);
    if (plan.why) return plan.why;
    const pay = items(plan.pay), back = items(plan.change), why = exchange(this.rt.g.inventory, k.actor.inv, pay, back, "You", name);
    if (why) return why;
    const spec = ({key, n}) => ({spec: key, n});
    k.actor.handed(playerPerson(this.rt.g), back.map(spec), pay.map(spec));
    k.rec.repaid = (k.rec.repaid ?? 0) + coppers;
    const left = owed - coppers * CENTI_PER_COPPER;
    return `You handed ${name} ${coinWords(plan.pay)}${back.length ? ` and got ${coinWords(plan.change)} back` : ""}: you owe ${name} ${left ? copperWords(left) : "nothing"} now (the tab is written down when they close the stall).`;
  }

  /**
   * Query. What the buy window shows of a keeper: who, what, how many, the ask in words (askWords: the lot under a copper), whether they are within reach (`reach` blocks of the eye, in view: the counter does not block), and the player's coins. Null when no stall is open for the person.
   * @param {number} id @returns {{name: string, good: string, stock: number, ask: number, lot: number (units sold at a time: v9/lots.js lotUnits, 1 at a copper or more), price: string, reach: number, here: boolean, purse: object}|null}
   */
  view(id) {
    const rec = this.open.get(id);
    if (!rec) return null;
    const actor = this.actorOf(rec.entry);
    return {name: personName(actor), good: rec.good, stock: this.onStall(rec), ask: rec.ask, lot: lotUnits(rec.ask), price: this.lends ? priceWords(rec.ask) : askWords(rec.ask), reach: REACH.survival, door: rec.door, here: !!this.keeperOf(id), purse: purseOf(this.rt.g.inventory)};
  }
}
