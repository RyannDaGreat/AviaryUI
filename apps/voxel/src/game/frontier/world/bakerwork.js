/**
 * The baker's own trade, done by his body (market11, main's ruling 12-30, not approved by the owner: a villager uses the player's mechanics). A baker whose body works his trade (marked near_work: the sim's day step bakes
 * nothing for him) takes the wheat of his own store out of his house crate in the morning, bakes it at the kiln (homebake.js BakeDesk: the player's recipe, 3 wheat make 1 bread), and puts the bread in the house crate
 * (shop.js stow duty), where the sim lists it: he then stands at his stall with BREAD at the sim's ask (stallduty.js). The wheat he BUYS for his trade reaches the same kiln by the same path (stallbuy.js: a baker's grain
 * is a want of kind "input"). Nobody bakes for him; if his store holds no wheat he bakes nothing and has no bread.
 *
 * Glossary: draw = the baker's morning take of the wheat in his own store (sim command pack_up from "store", drawFor: what his kiln bakes in the work seconds he has left and his pack can carry as wheat and then as loaves, with the coin slots free); marked = the sim's near_work mark (match/nearwork.js), kept by the caller in `rt.nearMarks.work`.
 * Not done: a baker with no workshop lot bakes at the town's common kiln (stores.js, invented); the sim's far output cap per day is not applied: his day's bread is all the wheat his store holds (his time is not yet charged for the crafts).
 */
import {personName, CRAFT_SECONDS} from "../../actor/actor.js";
import {kilnFire, firingSeconds, loadCap} from "../../actor/kilnfire.js";
import {KILN_SPECS} from "../../actor/kilnheat.js";
import {currentOf} from "./day/run.js";
import {housePlaces} from "./places.js";
import {GOOD_ITEM} from "./goods.js";
import {crateReached} from "./stallbuy.js";
import {tellGround} from "./crateladder.js";
import {COIN_SLOTS, putAtStall, takeAtStall} from "./stallsale.js";
import {LEGS, ownTime} from "./schedule.js";
import {ITEM} from "../../items.js";
import {maxStack} from "../../inventory.js";

/** The words of a baker at the day's tasks (peoplecard.js shows `doing`). */
const DRAW_DOING = "is fetching grain to bake";

/**
 * Pure function. Whether a person is a baker whose body works the trade: his job is baker and the near_work mark is on him.
 * @param {{person: {id: number, job: string}}} e @param {{work: Set<number>}|undefined} marks - rt.nearMarks
 * @returns {boolean}
 * @example worksBread({person: {id: 7, job: "baker"}}, {work: new Set([7])}) // true
 * @example worksBread({person: {id: 7, job: "farmer"}}, {work: new Set([7])}) // false
 * @example worksBread({person: {id: 7, job: "baker"}}, undefined) // throws: rt.nearMarks was never made (kernel15: it used to answer false and no baker baked, silently)
 */
export const worksBread = (e, marks) => {
  if (e.person.job !== "baker") return false;
  if (!marks) throw new Error(`baker ${e.person.id}: rt.nearMarks is undefined, so nobody is marked near and no baker would bake. The page makes it in runtime.js syncNear and the harness in runNearDays (match/nearwork.js nearMarksOf)`);
  return marks.work.has(e.person.id);
};

/** The game's recipe and kiln time (main's ruling 12-31, not approved by the owner): 3 wheat make 1 bread (one craft); a craft takes CRAFT_SECONDS (actor.js, 4) at skill 0, the same number the far sim charges (goods_table.js KILN_SECONDS_PER_LOAF). */
const WHEAT_PER_LOAF = 3;

/**
 * Pure function. Game seconds of the working legs (LEGS "work") still to come at a time of day, in the person's own time (schedule.js ownTime).
 * @param {number} tod - own time of day 0..1 @param {number} daySeconds - game seconds in a day (720)
 * @returns {number}
 * @example workSecondsLeft(0, 720) // about 100.8 (the two work legs, .12-.20 and .38-.44, are 0.14 of the day)
 * @example workSecondsLeft(0.4, 720) // 28.8 (what is left of the second leg)
 * @example workSecondsLeft(0.9, 720) // 0
 */
export const workSecondsLeft = (tod, daySeconds) => daySeconds * LEGS.filter(l => l.name === "work").reduce((s, l) => s + Math.max(0, l.to - Math.max(tod, l.from)), 0);

/** Days of his own bread sales a baker's plan looks back on. Not approved by the owner. */
export const SALES_WINDOW_DAYS = 3;
/** Loaves one person eats a day: the sim's day step feeds a person one meal (sim.js consume: eat(..., 1, ...)) and a loaf is one meal (goods_table.js bread food 1). */
const LOAVES_PER_PERSON_DAY = 1;

/**
 * Pure function. The loaves a baker means to bake today (main's ruling D5, the near twin of the far make-to-sales rule, not approved by the owner): what he expects to need in a day (the loaves he sold a day on average over the
 * window, plus what his household eats) less the loaves he already holds unsold. Never a flat number.
 * @param {{soldDays: number[], windowDays: number, household: number, unsold: number}} a - soldDays = loaves sold on each recent day (fewer entries than windowDays: the other days sold none); household = loaves his household eats a day; unsold = his loaves unsold now (stall crate and listing)
 * @returns {number} whole loaves, 0 or more
 * @example loavesWanted({soldDays: [2, 3, 1], windowDays: 3, household: 2, unsold: 0}) // 4 (sells 2 a day, his household eats 2)
 * @example loavesWanted({soldDays: [2, 3, 1], windowDays: 3, household: 2, unsold: 916}) // 0 (916 loaves unsold: nothing to bake)
 * @example loavesWanted({soldDays: [], windowDays: 3, household: 2, unsold: 1}) // 1 (no sales yet: his household's day less the one loaf he holds)
 */
export function loavesWanted({soldDays, windowDays, household, unsold}) {
  const perDay = soldDays.reduce((sum, n) => sum + n, 0) / windowDays + household;
  return Math.max(0, Math.ceil(perDay - unsold));
}

/**
 * Pure function. A person's wants with the wheat INPUT line capped at what his plan needs: wheatPerLoaf x loaves wanted, less the wheat he holds (main's ruling 12-31, need9 L1: the sim's own input want is a month of inputs, 291 wheat for a plan of 25 loaves, and he baked 107 loaves in a day).
 * Other lines and other goods stay. Returns a new array (the sim's view is never changed).
 * @param {Array<{good: string, units: number, bid: number, kind?: string}>} wants (person.wantsGoods) @param {{wanted: number, held: number, wheatPerLoaf: number}} plan
 * @returns {Array<{good: string, units: number, bid: number, kind?: string}>}
 * @example capInputLines([{good: "grain", units: 291, bid: 2.4, kind: "input"}], {wanted: 25, held: 0, wheatPerLoaf: 3}) // [{good: "grain", units: 75, bid: 2.4, kind: "input"}]
 * @example capInputLines([{good: "grain", units: 291, bid: 2.4, kind: "input"}], {wanted: 25, held: 30, wheatPerLoaf: 3})[0].units // 45
 * @example capInputLines([{good: "grain", units: 291, bid: 2.4, kind: "input"}], {wanted: 0, held: 0, wheatPerLoaf: 3})[0].units // 0 (he plans none)
 */
export const capInputLines = (wants, {wanted, held, wheatPerLoaf}) => wants.map(w => (w.good === "grain" && w.kind === "input" ? {...w, units: Math.max(0, Math.min(w.units, wheatPerLoaf * wanted - held))} : w));

/**
 * Command (caches the copy in rt.entryPersons; the copy's getter reads the desks at each read). The person the entry holds: for a baker a copy whose `wantsGoods` is read live through the baker desk (rt.bakers.wantsOf: capped at his plan); for anyone else the sim's view itself. The desk may not exist when an entry is made
 * (the harness makes its first entries before the desks, headtown.js), so the getter looks it up at each read.
 * @param {object} rt @param {object} person - the sim's people() view @returns {object}
 * @example entryPerson({}, {id: 7, job: "farmer"}) // the same object
 * @example entryPerson({}, {id: 7, job: "baker", wantsGoods: [{good: "grain", units: 291}]}).wantsGoods // [{good: "grain", units: 291}] (no baker desk: the sim's want; with one, a plan of 25 loaves reads [{good: "grain", units: 75, ...}])
 */
export function entryPerson(rt, person) {
  if (person.job !== "baker") return person;
  const copies = rt.entryPersons ??= new WeakMap(); // one copy per sim view: the entry is handed the view every frame, and a new object each time would break every `===` on it
  if (!copies.has(person)) copies.set(person, Object.defineProperty({...person}, "wantsGoods", {enumerable: true, get: () => (rt.bakers?.wantsOf ? rt.bakers.wantsOf(person) : person.wantsGoods)}));
  return copies.get(person);
}

/**
 * Pure function. How much wheat a baker draws from his store this morning (main's ruling R1): what his kiln can bake in the work seconds he has left, what his plan wants (loavesWanted) and what his pack can carry as wheat, then as the loaves it becomes, with
 * the coin slots of a sale kept free. Never his whole pack. The most loaves n with n <= floor(workSeconds / secondsPerLoaf), n <= wanted and ceil(3n / wheatStack) + ceil(n / loafStack) <= slots - coinSlots, minus the wheat he holds already.
 * @param {{workSeconds: number, secondsPerLoaf: number, slots: number, wheatStack: number, loafStack: number, coinSlots: number, held: number, wanted: number}} a
 *   slots = the pack's empty slots plus the slots that hold wheat now; held = the wheat in the pack now; wanted = loavesWanted
 * @returns {{wheat: number, loaves: number, limit: "kiln"|"pack"|"demand"}} wheat to draw; loaves it bakes with what he holds; what stopped it
 * @example drawFor({workSeconds: 100.8, secondsPerLoaf: 4, slots: 36, wheatStack: 64, loafStack: 64, coinSlots: 3, held: 0, wanted: 99}) // {wheat: 75, loaves: 25, limit: "kiln"} (a full work day: 25 loaves)
 * @example drawFor({workSeconds: 100.8, secondsPerLoaf: 4, slots: 5, wheatStack: 64, loafStack: 64, coinSlots: 3, held: 0, wanted: 99}) // {wheat: 63, loaves: 21, limit: "pack"} (2 slots to use: 63 wheat fill one, the 21 loaves another)
 * @example drawFor({workSeconds: 100.8, secondsPerLoaf: 4, slots: 36, wheatStack: 64, loafStack: 64, coinSlots: 3, held: 30, wanted: 99}) // {wheat: 45, loaves: 25, limit: "kiln"}
 * @example drawFor({workSeconds: 100.8, secondsPerLoaf: 4, slots: 36, wheatStack: 64, loafStack: 64, coinSlots: 3, held: 0, wanted: 4}) // {wheat: 12, loaves: 4, limit: "demand"}
 * @example drawFor({workSeconds: 100.8, secondsPerLoaf: 4, slots: 36, wheatStack: 64, loafStack: 64, coinSlots: 3, held: 0, wanted: 0}) // {wheat: 0, loaves: 0, limit: "demand"}
 */
export function drawFor({workSeconds, secondsPerLoaf, slots, wheatStack, loafStack, coinSlots, held, wanted}) {
  const kilnLoaves = Math.max(0, Math.floor(workSeconds / secondsPerLoaf)), fits = n => Math.ceil(WHEAT_PER_LOAF * n / wheatStack) + Math.ceil(n / loafStack) <= slots - coinSlots;
  const cap = Math.min(kilnLoaves, wanted);
  let n = cap;
  while (n > 0 && !fits(n)) n--; // n is small (a day's loaves): counting down is the plain way to invert the slot rule
  const loaves = Math.max(n, 0), limit = n < cap ? "pack" : wanted < kilnLoaves ? "demand" : "kiln";
  return {wheat: Math.max(0, WHEAT_PER_LOAF * loaves - held), loaves, limit};
}

export class BakerDesk {
  /** @param {object} rt - the runtime (avatars, packs, shop, nearMarks) */
  constructor(rt) { this.rt = rt; this.drawnOn = new Map(); this.grounds = new Map(); this.busy = new Set(); this.failed = new Set(); this.said = []; this.sold = new Map(); }

  /**
   * Command. Records that the baker sold `units` of a good at his stall today (called by the shop desk after a sale). Only bread counts: it is what the plan looks back on. Mutates `sold` (person id -> Map day -> loaves).
   * @param {number} id - the keeper @param {string} good @param {number} units - whole
   */
  noteSale(id, good, units) {
    if (good !== "bread") return;
    const days = this.sold.get(id) ?? this.sold.set(id, new Map()).get(id), day = this.rt.state.snap.day;
    days.set(day, (days.get(day) ?? 0) + units);
  }

  /**
   * Query. The numbers of today's plan for one baker: what he sold on each of the last SALES_WINDOW_DAYS days, what his household eats, the loaves he holds unsold (the sim's view of his listing, stall crate included), and the loaves he wants (loavesWanted).
   * @param {object} e @returns {{soldDays: number[], household: number, unsold: number, wanted: number}}
   */
  planOf(e) {
    const today = this.rt.state.snap.day, days = this.sold.get(e.person.id) ?? new Map();
    const soldDays = Array.from({length: SALES_WINDOW_DAYS}, (_, back) => days.get(today - 1 - back) ?? 0);
    const household = (e.person.householdSize ?? 1) * LOAVES_PER_PERSON_DAY, unsold = e.person.lists?.find(l => l.good === "bread")?.units ?? 0;
    return {soldDays, household, unsold, wanted: loavesWanted({soldDays, windowDays: SALES_WINDOW_DAYS, household, unsold})};
  }

  /**
   * Query. The wants of a person the sim lists (people() wantsGoods): a working baker's wheat want capped at his plan (capInputLines), the wheat he holds taken off, read NOW (the plan and the pack change in the day); anyone else's wants as they are.
   * @param {object} person - the sim's people() view @returns {Array<object>}
   */
  wantsOf(person) {
    if (person.job !== "baker" || !this.rt.nearMarks?.work.has(person.id)) return person.wantsGoods;
    const actor = this.rt.actors.byPerson.get(person.id), held = actor ? actor.count(GOOD_ITEM.grain) : 0;
    return capInputLines(person.wantsGoods ?? [], {wanted: this.planOf({person}).wanted, held, wheatPerLoaf: WHEAT_PER_LOAF});
  }

  /** Query. The loaves of his own the person has listed (stall crate and listing, the sim's view). The stock duty does not send a keeper of loaves to buy bread (unfed.js stockDuty): he takes his own at his stall (takeOwn). @param {object} e @returns {number} */
  ownBread(e) { return e.person.lists?.find(l => l.good === "bread")?.units ?? 0; }

  /**
   * Query. The seconds of his time one loaf costs when he plans the day: a craft by hand (CRAFT_SECONDS), or, with the switch kilnFire and an oven at his workshop, one firing of a full oven shared over its capacity (the oven bakes a whole batch in one firing).
   * @param {object} e @returns {number} @example rt.bakers.secondsPerLoaf(entry) // 4 (switch off), 2.865 (switch on, oven: 286.5 s for the 100 loaves the hot window allows)
   */
  secondsPerLoaf(e) { return kilnFire.enabled && this.rt.bakes.ovenCellOf(e) ? firingSeconds(KILN_SPECS.oven, loadCap(KILN_SPECS.oven).loaves) / loadCap(KILN_SPECS.oven).loaves : CRAFT_SECONDS; }

  /** Query. The most loaves the person may bake now: his plan (planOf wanted) if he is a working baker, else no limit (a household's own kiln bakes what it brought). @param {object} e @returns {number} */
  bakesFor(e) { return worksBread(e, this.rt.nearMarks) ? this.planOf(e).wanted : Infinity; }

  /** Query. Whether his plan today is more than none: the selling shift reads it (a baker who bakes none stands at his stall). @param {object} e @returns {boolean} */
  bakesToday(e) { return this.planOf(e).wanted > 0; }

  /** Query. Whether this baker still has to draw today: marked, a body, a house, not drawn today, and not carrying something he bought. @param {object} e @returns {boolean} */
  owes(e) {
    const id = e.person.id;
    return worksBread(e, this.rt.nearMarks) && !!e.mob?.body && !!e.places?.homeLot && !this.failed.has(id) && this.drawnOn.get(id) !== this.rt.state.snap.day && !this.rt.shop.carrying.has(id) && !this.rt.bakes.holdsStall(e); // not while his pack holds a stall's goods (their wheat is the stall's: homebake.js holdsStall)
  }

  /**
   * Query. The duty "draw" for the day's addDuty (registered BEFORE the stall duty, so the morning's bread is on the stall): wants = a baker who has not drawn today; the place is his house crate; stops once drawn.
   * @returns {{id: string, wants: Function, stops: Function, feeds: boolean}}
   */
  duty() {
    return {
      id: "draw", feeds: true,
      wants: e => { // he looks in his crate even on a day he bakes none: the card says why
        if (!this.owes(e)) return null;
        const tool = housePlaces(e.places.homeLot).tool, plan = this.planOf(e);
        return {doing: plan.wanted > 0 ? DRAW_DOING : `has ${plan.unsold} loaves unsold: bakes none today`, spot: [tool.x, tool.z], target: [tool.x, tool.z], hidden: false};
      },
      stops: e => (this.drawnOn.get(e.person.id) === this.rt.state.snap.day ? "drawn" : null),
    };
  }

  /**
   * Command (sim commands, packs). One look at every baker on the duty: one who has reached his house crate draws his wheat. Returns the promises started (a test waits on them).
   * @returns {Promise<void>[]}
   */
  update() {
    const started = [];
    for (const e of this.rt.avatars.entries.values()) {
      const id = e.person.id, task = e.day && currentOf(e.day), stall = this.rt.stalls.open.get(id);
      if (stall && this.takesOwn(e, stall)) { this.busy.add(id); started.push(this.takeOwn(e, stall).catch(error => { this.failed.add(id); throw error; }).finally(() => this.busy.delete(id))); continue; }
      if (task?.duty !== "draw" || this.busy.has(id) || this.failed.has(id) || !this.owes(e)) continue;
      const actor = this.rt.stalls.actorOf(e), tool = housePlaces(e.places.homeLot).tool, cell = {x: Math.floor(tool.x), y: Math.floor(tool.y), z: Math.floor(tool.z)};
      if (!crateReached(actor.body, cell)) continue; // still walking to the crate
      const ground = this.grounds.get(id) ?? this.grounds.set(id, {}).get(id), unloaded = this.rt.g.world.getBlock(cell.x, cell.y, cell.z) < 0;
      tellGround(this.rt, e, ground, unloaded); // the cell of his house crate is not in the world (the page streams columns near the player): he does not draw until it is, said in the town log once at the start and once at the end, never a throw
      if (unloaded) continue;
      this.busy.add(id);
      started.push(this.draw(e, actor, cell).catch(error => { this.failed.add(id); throw error; }).finally(() => this.busy.delete(id)));
    }
    return started;
  }

  /** Query. The loaves of the person's household that its crate lacks for one day: what he takes off his own stall (main's ruling D2: he does not buy bread on a tab while his own loaves lie on his stall). @param {object} e @returns {number} */
  breadLack(e) {
    const house = this.rt.packs.houseFood(e.person.id);
    return house ? Math.max(0, (e.person.householdSize ?? 1) * LOAVES_PER_PERSON_DAY - (house.goods.bread ?? 0)) : 0; // a person the sim feeds (no house crate known) takes none
  }

  /** Query. Whether this keeper takes loaves off his own open stall now: his stall sells bread, bread lies on it, his crate lacks a day's bread, nothing is booking his stall or the sim steps. @param {object} e @param {object} rec - his open stall record @returns {boolean} */
  takesOwn(e, rec) {
    const id = e.person.id;
    return rec.good === "bread" && rec.entry === e && !rec.door && !this.busy.has(id) && !this.failed.has(id) && !this.rt.stalls.busy.has(id) && !this.rt.stalls.paused.has(id) && !this.rt.sim.busy && !this.rt.shop.carrying.has(id) && this.rt.stalls.onStall(rec) > 0 && this.breadLack(e) > 0;
  }

  /**
   * Command (sim command stall_take). The keeper takes up to the loaves his household's crate lacks off his own stall's crate into his pack, the player's own move: the loaves leave the stall and he carries them home (the shop's stow list); the sim books the move (stall_take) and a later stall_close counts the crate without them (rec.from).
   * Mutates the stall crate, his pack, rec.from, the shopping list, `said`.
   * @param {object} e @param {object} rec - his open stall record
   */
  async takeOwn(e, rec) {
    const id = e.person.id, actor = this.rt.stalls.actorOf(e), item = ITEM[GOOD_ITEM.bread], want = Math.min(this.breadLack(e), this.rt.stalls.onStall(rec));
    const stacks = takeAtStall(rec.crate, GOOD_ITEM.bread, want), left = putAtStall(actor.inv, stacks), back = putAtStall(rec.crate, left > 0 ? [{id: item, n: left}] : []);
    if (back > 0) throw new Error(`${personName(actor)} took ${want} loaves off his stall, ${left} did not fit his pack and ${back} did not fit back on the stall`);
    const took = want - left;
    if (took < 1) return;
    rec.from = {units: rec.from.units - took, coin: rec.from.coin}; // the keeper's pack holds them now: stall_close must not book them as a sale to the player
    this.rt.packs.stallGain(actor.inv, "bread", took);
    await this.rt.sim.command({kind: "stall_take", person: id, good: "bread", qty: took});
    this.rt.shop.carrying.set(id, [...(this.rt.shop.carrying.get(id) ?? []), {good: "bread", units: took}]);
    this.said.push(`${personName(actor)} took ${took} of his own loaves off his stall for his household: he does not buy bread`);
  }

  /**
   * Command (sim command pack_up from "store", upto). Takes the wheat of the baker's store into his pack, as much as the pack has room for, and lists it as his shopping, so the bake duty takes it to the kiln and the stow duty
   * puts the bread (and any wheat left over) in the crate. Mutates the pack, the shopping list, `drawnOn`.
   * @param {object} e @param {object} actor @param {{x: number, y: number, z: number}} cell - the house crate
   */
  async draw(e, actor, cell) {
    const id = e.person.id, before = actor.count(GOOD_ITEM.grain), wheat = ITEM[GOOD_ITEM.grain], slots = actor.inv.slots;
    const today = this.planOf(e), plan = drawFor({
      workSeconds: workSecondsLeft(ownTime(e.person, this.rt.timeOfDay()), this.rt.g.ages.daySeconds), secondsPerLoaf: this.secondsPerLoaf(e),
      slots: slots.filter(s => !s || s.id === wheat).length, wheatStack: maxStack(wheat), loafStack: maxStack(ITEM[GOOD_ITEM.bread]), coinSlots: COIN_SLOTS, held: before, wanted: today.wanted,
    });
    this.rt.packs.registerHouseCrate(cell, id, e.person.home?.head ?? id);
    if (plan.wheat > 0) await this.rt.packs.issueKit(actor, [[GOOD_ITEM.grain, plan.wheat]]);
    const listedWheat = e.person.lists?.find(l => l.good === "grain")?.units ?? 0, short = plan.wheat - (actor.count(GOOD_ITEM.grain) - before);
    if (short > 0 && listedWheat > 0) { // the wheat he lists on his own stall is his: he takes it back into his store (sim take_back, the far rule takeBackListed) and draws it
      await this.rt.sim.command({kind: "take_back", person: id, good: "grain", qty: Math.min(short, listedWheat)});
      await this.rt.packs.issueKit(actor, [[GOOD_ITEM.grain, short]]);
    }
    const got = actor.count(GOOD_ITEM.grain) - before;
    this.drawnOn.set(id, this.rt.state.snap.day);
    if (got > 0) this.rt.shop.carrying.set(id, [...(this.rt.shop.carrying.get(id) ?? []), {good: "grain", units: got}]);
    this.said.push(drawWords({name: personName(actor), plan, got, held: before, soldDays: today.soldDays, unsold: today.unsold, listedWheat: Math.max(0, listedWheat - (short > 0 ? Math.min(short, listedWheat) : 0))}));
  }
}

/**
 * Pure function. The town-log words of a baker's morning at his crate: the truth about what he took and what he will bake. No wheat in his store is said as such (never "bakes 10 loaves" on 0 wheat); a plan of none says why.
 * @param {{name: string, plan: {wheat: number, loaves: number, limit: string}, got: number, held: number, soldDays: number[], unsold: number, listedWheat: number}} a
 *   got = wheat taken from the store this morning; held = wheat already in the pack; listedWheat = wheat on his own stall listing (not in his store)
 * @returns {string}
 * @example drawWords({name: "Ida", plan: {wheat: 0, loaves: 0, limit: "demand"}, got: 0, held: 0, soldDays: [1, 0, 0], unsold: 916, listedWheat: 0}) // "Ida bakes none today: 916 loaves unsold on his stall (1 sold in 3 days)"
 * @example drawWords({name: "Ida", plan: {wheat: 30, loaves: 10, limit: "demand"}, got: 0, held: 0, soldDays: [0, 0, 0], unsold: 0, listedWheat: 6539}) // "Ida took no wheat: his store holds none (6539 wheat is listed on his own stall), so he bakes none of the 10 loaves he wants"
 * @example drawWords({name: "Tomas", plan: {wheat: 30, loaves: 10, limit: "demand"}, got: 30, held: 0, soldDays: [0, 0, 0], unsold: 0, listedWheat: 0}) // "Tomas took 30 wheat from the crate to bake 10 loaves (all he wants today)"
 * @example drawWords({name: "Tomas", plan: {wheat: 75, loaves: 25, limit: "kiln"}, got: 40, held: 0, soldDays: [9, 9, 9], unsold: 0, listedWheat: 0}) // "Tomas took 40 wheat from the crate (the 75 he needs are not in his store): he bakes 13 of the 25 loaves"
 */
export function drawWords({name, plan, got, held, soldDays, unsold, listedWheat}) {
  if (plan.loaves === 0) return `${name} bakes none today: ${unsold} loaves unsold on his stall (${soldDays.reduce((s, n) => s + n, 0)} sold in ${soldDays.length} days)`;
  if (held + got === 0) return `${name} took no wheat: his store holds none${listedWheat > 0 ? ` (${listedWheat} wheat is listed on his own stall)` : ""}, so he bakes none of the ${plan.loaves} loaves he wants`;
  if (got < plan.wheat) return `${name} took ${got} wheat from the crate (the ${plan.wheat} he needs are not in his store): he bakes ${Math.floor((held + got) / WHEAT_PER_LOAF)} of the ${plan.loaves} loaves`;
  return `${name} took ${got} wheat from the crate to bake ${plan.loaves} loaves (${plan.limit === "pack" ? "all his pack has room for" : plan.limit === "demand" ? "all he wants today" : "all his kiln bakes today"})`;
}
