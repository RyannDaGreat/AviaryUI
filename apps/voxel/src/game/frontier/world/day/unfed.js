/**
 * The unfed ladder, near side (need1; theory14's bar UF1, step (i); invented, not approved by the owner). A villager whose hunger bar is at the sprint level (day/hunger.js SPRINT_BLOCKED) with no meal in his pack
 * does not go home and sit: he tries a way to food, in order, each by a real act of the player's own game with a named counterparty, and his card says which one and why. No step makes food from nothing.
 * Steps built so far: B "buy" (a person who sells food: the existing shop errand, stallbuy.js desk.errand, coin or tab). Not built yet: A (the household crate, waits for kernel12's rt.packs.houseFood), E (forage).
 *
 * Glossary: unfed = bar.hunger <= SPRINT_BLOCKED and no meal in the pack; step = which way to food he is on ("buy"); seller = a stall keeper standing at a stall with food, or a person selling food at the door (stallbuy.js);
 * refusal = a trip that bought nothing, remembered with what he knew then (`signature`), so he does not walk to the same refusing seller again until something he knows has changed.
 * OPEN (main's note, not built): "he got coin" does not reopen a refused offer: his coin is the sim's, with no synchronous read, and nothing here polls it.
 */
import {SPRINT_BLOCKED, serving, pointsPerUnit, hungerRate} from "./hunger.js";
import {edibleOf, needsStock, unitsToStock} from "./larder.js";
import {levelAt} from "../lightread.js";
import {RETRY_DAYS} from "../stallbuy.js"; // a cycle (stallbuy.js imports buyWords from here): RETRY_DAYS is read only inside stockDuty().wants, long after both modules are made
import {ADULT_AGE} from "../homes.js";
import {AWAKE_DAY_SHARE, WORKER_BLOCKS, WORKER_JUMPS, drainPoints} from "../../v9/data.js";
import {DARK_SPAWN} from "../../../enemies/night.js";
import {DARK_SHARE} from "./tasks.js";
import {HUNGER_MAX} from "../../../actor/actor.js";
import {GOOD_ITEM} from "../goods.js";
import {ForageDesk} from "../unfedforage.js";
import {KilnDesk} from "../homekiln.js";
import {GiftDesk} from "../giftbytie.js";
import {items, ITEM} from "../../../items.js";
import {DAY_SECONDS} from "../../../weather/model.js";

/** Game seconds between two looks of a man picking wild food for a seller who has opened (a stall or a door seller): the look reads the town's stalls and probes the shop, so it is not every frame. Invented, not approved by the owner: 10. */
const SELLER_LOOK_SECONDS = 10;

/** The sim goods a hungry person buys to eat as they are: the goods whose pack item is a food the player eats as it is (items.js kind "food"). Bread only: wheat is not edible, and the pack item of fish is RAW fish (a material: it needs a kiln), which neither the player nor he can eat. */
export const FOOD_GOODS = Object.entries(GOOD_ITEM).filter(([, key]) => items[ITEM[key]]?.kind === "food").map(([good]) => good);

/**
 * Pure function. Whether a bar is at the level where a body with no food at hand goes home hungry.
 * @param {{hunger: number}|undefined} bar
 * @returns {boolean}
 * @example isHungry({hunger: 3, saturation: 0}) // true
 * @example isHungry({hunger: 12, saturation: 0}) // false
 */
export const isHungry = bar => !!bar && bar.hunger <= SPRINT_BLOCKED;

/**
 * Pure function. How many whole servings of a food fill the bar without waste (the player's own rule: a food is eaten only when the whole item fits), at least 1.
 * @param {{hunger: number}} bar @param {string} good - a food good ("bread", "fish")
 * @returns {number}
 * @example unitsToFill({hunger: 3, saturation: 0}, "bread") // 2 (17 points of room, a bread is 8)
 * @example unitsToFill({hunger: 3, saturation: 0}, "fish") // 2 (a fish is 6: 17 / 6 = 2)
 * @example unitsToFill({hunger: 15, saturation: 0}, "bread") // 1 (room for less than one: still one)
 */
export const unitsToFill = (bar, good) => Math.max(1, Math.floor((HUNGER_MAX - bar.hunger) / serving(good).points));

/**
 * Pure function. The words of the card for a hungry person's walk to buy, or null when the errand is not an unfed one (the shop duty then says its usual words).
 * @param {{unfed?: boolean}|undefined} errand @param {string} good @param {string} sellerName @param {"stall"|"door"} at
 * @returns {string|null}
 * @example buyWords({unfed: true}, "bread", "Hana Reed", "stall") // "has no food at home; walks to Hana Reed's stall to buy bread"
 * @example buyWords({unfed: true}, "fish", "Ivo Hale", "door") // "has no food at home; walks to Ivo Hale to buy fish"
 * @example buyWords({good: "stone", units: 2}, "stone", "Ann", "stall") // null
 */
export const buyWords = (errand, good, sellerName, at) => (errand?.unfed ? `has no food at home; walks to ${sellerName}${at === "stall" ? "'s stall" : ""} to buy ${good}` : null);

/**
 * Pure function. The offers ordered the way a hungry person picks: the food that costs least per hunger point first (ask / the points a unit gives), an offer with no ask known before the walk (a door sale) after the priced ones,
 * ties by the nearer seller. Whether he can pay is not known here (his coin is the sim's): the trip finds out, and a refusal takes the offer out (`signature`).
 * @param {Array<{id: number, good: string, ask: number|null, dist: number}>} offers @param {Object<string, number>} points - hunger points of one unit of each food good (hunger.js pointsPerUnit)
 * @returns {Array<object>} the same offers, best first
 * @example rankOffers([{id: 1, good: "bread", ask: 5, dist: 3}, {id: 2, good: "fish", ask: 2, dist: 9}], {bread: 19.2, fish: 14}).map(o => o.id) // [2, 1] (0.14 a point against 0.26)
 * @example rankOffers([{id: 1, good: "bread", ask: null, dist: 3}, {id: 2, good: "bread", ask: 4, dist: 40}], {bread: 19.2}).map(o => o.id) // [2, 1] (priced before unpriced)
 * @example rankOffers([{id: 1, good: "bread", ask: 4, dist: 40}, {id: 2, good: "bread", ask: 4, dist: 5}], {bread: 19.2}).map(o => o.id) // [2, 1] (a tie: the nearer)
 */
export const rankOffers = (offers, points) => {
  const cost = o => (o.ask === null ? Infinity : o.ask / points[o.good]);
  return [...offers].sort((a, b) => (cost(a) === cost(b) ? a.dist - b.dist : cost(a) - cost(b)));
};

/**
 * Pure function. What he knew about an offer when he walked to it, as a key: the seller, the food, the ask and the stock on the stall. A refusal is remembered under it; the same offer again (same key) is not walked to again,
 * a changed one (a stall that restocked, a new price, another seller) is. Without this a refusing seller would be walked to in a loop: the trip ends, the duty is offered again, the same seller is the best offer again.
 * @param {{id: number, good: string, ask: number|null, stock?: number}} offer
 * @returns {string}
 * @example signature({id: 7, good: "bread", ask: 5, stock: 3}) // "7:bread:5:3"
 * @example signature({id: 7, good: "bread", ask: null}) // "7:bread:?:?"
 */
export const signature = ({id, good, ask, stock}) => `${id}:${good}:${ask ?? "?"}:${stock ?? "?"}`;

/** The shop's ending word for a trip that the keeper's tab rule turned away (the buyer could not pay in coin either). Not approved by the owner: a tab refusal is remembered for the rest of the sim day. */
export const TAB_REFUSED = "tab refused";

/**
 * Pure function. How a tab refusal is remembered: by the seller, the food and the sim day, not by the ask and the stock (a stall's stock and ask change all day, and each change made a new key, a new trip and a new refusal).
 * @param {{id: number, good: string}} offer @param {number} day - the sim day
 * @returns {string}
 * @example tabKey({id: 7, good: "bread", ask: 5, stock: 3}, 4) // "7:bread:tab:day4"
 */
export const tabKey = ({id, good}, day) => `${id}:${good}:tab:day${day}`;

export class UnfedDesk {
  /** @param {object} rt - the FrontierRuntime (shop, stalls, avatars, state) */
  constructor(rt) {
    this.rt = rt;
    this.noted = new Set(); // person ids whose card note (rt.avatars.notes) the unfed duty set for his OWN errand: only these it may take off (say, unsay)
    this.forage = new ForageDesk(rt); // step E (unfedforage.js)
    this.kiln = new KilnDesk(rt); // step K: a household with wheat and a kiln on its lot bakes it (homekiln.js)
    this.gift = new GiftDesk(rt); // step G: kin and friends with food to spare bring it (giftbytie.js)
    this.gift.precedes = e => this.kiln.refusalLine(e); // the kiln owner who refused (rung R) is said before the ask: the card tells why the next rung
    this.mode = new Map(); // person id -> "kiln" | "gift" | "forage": which errand his duty is
    this.forage.yields = id => this.mode.get(id) === "kiln";
    this.looked = new Map(); // person id -> game second of his last look for a seller (sellerOpened)
    this.trips = new Map(); // person id -> shop errands his duty started (a count for the tests: a refused offer must not be walked to again and again)
    this.refused = new Map(); // person id -> Map(signature -> why): the offers a trip of his bought nothing at, with the shop's reason ("could not buy", "sold out", "closed: ...")
    this.claims = new Map(); // house crate key ("x,y,z") -> {person, day}: the one adult of a household who goes to stock its larder today (stockDuty)
    this.stockTrips = new Map(); // person id -> stock errands his duty gave (a count for the tests)
  }

  /** Command. One frame of the foraging errands (step E): called by the actor layer's frame (actorwork.js update). @param {number} dt - game seconds */
  update(dt) { this.kiln.update(dt, id => this.mode.get(id) === "kiln"); this.gift.update(dt, id => this.mode.get(id) === "gift"); this.forage.update(dt); }

  /**
   * Query. The offers a person could buy food at now (stalls with a keeper at their post and food on them; the nearest door seller of each food), as {id (the stall's id = the lister's person id, which is also what a trip's target names: rememberRefusal matches on it; a household member standing at the lister's stall is `seller`, his own id is not the offer's), good, ask (null at a door), stock, at, seller (entry), dist}.
   * Looks at the door sellers with a plain probe object for each food good (the shop's own tests need an errand to see what a person would take: doorSeller takes it as an argument): no errand is made, nothing is changed.
   * @param {object} e - the person's entry
   * @returns {Array<{id: number, good: string, ask: number|null, stock?: number, at: "stall"|"door", seller: object, dist: number}>}
   */
  offersFor(e) {
    const shop = this.rt.shop, id = e.person.id, at = e.mob?.body, away = s => (at && s.mob?.body ? Math.hypot(s.mob.body.x - at.x, s.mob.body.z - at.z) : 0), offers = [];
    for (const stall of shop.stallsIn(e.town.id, e)) {
      const keeper = this.rt.stalls.open.get(stall.id).entry;
      if (FOOD_GOODS.includes(stall.good) && stall.stock > 0 && keeper.places?.stall) offers.push({id: stall.id, good: stall.good, ask: stall.ask, stock: stall.stock, at: "stall", seller: keeper, dist: away(keeper)});
    }
    for (const good of FOOD_GOODS) {
      const door = shop.doorSeller(e, {good, units: 1, state: "waiting", bought: 0}); // a plain probe, not an errand: shop.errand() clears the person's once-a-day `tried` gate, so every look re-armed a trip that had ended today
      if (door?.good === good && this.doorOpen(door.entry)) offers.push({id: door.entry.person.id, good, ask: null, at: "door", seller: door.entry, dist: away(door.entry)});
    }
    return offers;
  }

  /**
   * Query. Whether a door sale can be made with `seller` now. "If they can't see anything, they can't do anything" (owner's rule): where the light at the seller's cell is at or under the game's DARK_SPAWN nobody trades; and after dark
   * (the time of day is past DARK_SHARE) only a seller who is at home counts (main's ruling 12-30, not approved by the owner: at his home door, awake, the door lit). An unknown light (no job has lit the section: lightread.js) is not dark.
   * @param {object} seller - the seller's entry, with a body @returns {boolean}
   */
  doorOpen(seller) {
    const rt = this.rt, b = seller.mob.body, level = levelAt(rt.g.world, rt.g.mobs.skyScale ?? 1, Math.floor(b.x), Math.floor(b.y + b.h / 2), Math.floor(b.z));
    if (level !== null && level <= DARK_SPAWN) return false;
    return rt.timeOfDay() < DARK_SHARE || /at home/.test(seller.mob.doing ?? "");
  }

  /**
   * Command (reads the shop's word on his last trip). A trip that bought nothing is remembered with its reason under the offer's signature (the errand is taken away: he is not sent again to the same refusal by the shop's own daily retry).
   * Mutates `refused` and the shop's errands.
   * @param {object} e @param {{good: string}} errand
   */
  rememberRefusal(e, errand) {
    const id = e.person.id, shop = this.rt.shop, target = shop.target.get(id), sellerId = typeof target === "object" ? target.door : target; // the stall's id is its keeper's person id; a door sale names the seller
    const stall = shop.stallsIn(e.town.id).find(s => s.id === sellerId);
    if (!this.refused.has(id)) this.refused.set(id, new Map());
    const why = shop.over.get(id), offer = {id: sellerId, good: errand.good, ask: stall?.ask ?? null, stock: stall?.stock};
    this.refused.get(id).set(why === TAB_REFUSED ? tabKey(offer, this.rt.state.snap.day) : signature(offer), why);
    shop.cancelErrand(id);
  }

  /**
   * Query (reads the sim day). Whether the person was refused at this offer: the same offer as a trip walked to (signature), or a tab refusal by the same seller for the same food today (tabKey).
   * @param {number} id - the person @param {{id: number, good: string, ask: number|null, stock?: number}} offer @returns {boolean}
   */
  wasRefused(id, offer) {
    const known = this.refused.get(id);
    return !!known && (known.has(signature(offer)) || known.has(tabKey(offer, this.rt.state.snap.day)));
  }

  /**
   * Command (probes the shop through offersFor; at most once every SELLER_LOOK_SECONDS per person). Why a man picking wild food should stop: a seller has opened whom he was not refused at ("a seller opened": the duty ends and `wants` sends him to buy), else null. Mutates `looked`.
   * @param {object} e @returns {string|null}
   */
  sellerOpened(e) {
    const rt = this.rt, id = e.person.id, t = rt.clock * (rt.g.ages?.daySeconds ?? DAY_SECONDS);
    if (t - (this.looked.get(id) ?? -Infinity) < SELLER_LOOK_SECONDS) return null;
    this.looked.set(id, t);
    return rankOffers(this.offersFor(e), pointsPerUnit()).some(o => !this.wasRefused(id, o)) ? "a seller opened" : null;
  }

  /**
   * Command. Puts words on the card of a person for his own unfed errand and remembers they are the duty's. Mutates `noted`, rt.avatars.notes.
   * @param {number} id @param {string} words @example rt.unfed.say(7, "lights the kiln with 2 logs") // notes.get(7) is that, and unsay(7) takes it off
   */
  say(id, words) { this.noted.add(id); this.rt.avatars.notes?.set(id, words); }

  /**
   * Command. Takes off the card note the unfed duty set for this person, and ONLY that: a note another system set (a kiln owner's "lets X use his kiln", a mender's, a gravedigger's) stays, however often he is polled fed. Mutates `noted`, rt.avatars.notes.
   * @param {number} id @example rt.unfed.unsay(7) // true when it took a note of the duty's off; false when it had set none
   * @returns {boolean}
   */
  unsay(id) { const had = this.noted.delete(id); if (had) this.rt.avatars.notes?.delete(id); return had; }

  /**
   * Command (starts an errand). The duty "unfed": an unfed person with an offer of food he has not been refused at is given the shop errand for a day's fill of the best one (the duty "shop", registered after this one, walks him there and buys;
   * a bar alone starts it: the sim's `wants` is not waited for). Wants nothing (returns null) from anyone fed, with a meal in the pack, with a meal at home (the old test, until kernel12's crate food is step A), or on someone else's errand.
   * @returns {{id: string, feeds: boolean, wants: Function, stops: Function}}
   */
  duty() {
    const rt = this.rt;
    return {
      id: "unfed",
      feeds: true, // looking for food is not stopped by hunger (emergent.js stopRule)
      wants: e => {
        const id = e.person.id;
        if (!isHungry(e.bar) || rt.avatars.emergent.hasPackMeal(e)) { this.unsay(id); this.forage.over.delete(id); this.kiln.over.delete(id); this.gift.over.delete(id); this.mode.delete(id); return null; }
        if (rt.shop.hungryWithFoodAtHome(e)) return null; // home has a meal (a person the bodies feed: his larder, else the town stock, via emergent.js mealAtHome): the hunger stop sends him home to eat
        const errand = rt.shop.activeErrand(id);
        if (errand && !errand.unfed) return null;
        if (errand?.unfed) { // his errand: a trip that ended with nothing bought is a refusal
          if (errand.state !== "waiting" || !rt.shop.over.has(id) || rt.shop.over.get(id) === "bought") return null;
          this.rememberRefusal(e, errand);
        }
        const best = rankOffers(this.offersFor(e), pointsPerUnit()).find(o => !this.wasRefused(id, o));
        if (best) {
          this.unsay(id);
          rt.shop.errand(id, best.good, unitsToFill(e.bar, best.good));
          rt.shop.errandOf(id).unfed = true; this.trips.set(id, (this.trips.get(id) ?? 0) + 1);
          return null; // the shop duty takes him from here
        }
        if (this.kiln.applies(e)) { this.mode.set(id, "kiln"); this.kiln.over.delete(id); this.unsay(id); return Object.assign(this.kiln.place(e), {homeward: true}); } // step K: wheat in the house, a kiln on the lot, no bread to buy. homeward (emergent.js offerDuties): the bell of the task he was on does not end the walk to his kiln (need4's K1: 100 blocks, cut 30 s in, he went home hungry). Only here and in step G: on the whole duty it made frontier_unfed UE and UF red (a seller who found no listing, a walk of 1018 blocks without a deal)
        if (rt.fieldwork?.ripeOwn(e)) { this.mode.delete(id); this.unsay(id); return null; } // a ripe crop in his own field is food to hand, nearer and surer than kin or wild food: no duty, his field work reaps it (fieldwork.js ripeOwn)
        this.gift.over.delete(id);
        const ask = this.gift.place(e); // step G: no coin and nobody sells: kin and friends with food to spare, the closest tie first
        if (ask) { this.mode.set(id, "gift"); this.unsay(id); return Object.assign(ask, {homeward: true}); } // the same object, not a copy: the gift desk renews it (the next donor, the card) while the task holds it
        if (this.forage.failedOn.get(id) === rt.state.snap.day) { this.mode.delete(id); this.unsay(id); return null; } // he looked for wild food today and found none (unfedforage.js FORAGE_LEGS): back to his work, until tomorrow
        this.mode.set(id, "forage");
        this.forage.over.delete(id); // step E: nobody sells (or refused him): he goes to wild food he has seen, or walks on looking for some (the card says which)
        this.unsay(id);
        const place = this.forage.place(e), said = [this.kiln.refusalLine(e), this.gift.refusalLine(id)].filter(Boolean).join("; "); // the kiln owner who refused (rung R) and the kin who had none to spare
        return said && place ? {...place, doing: `${said}; ${place.doing}`} : place; // a kin who had none to spare today is said on the card that goes on to the wild food
      },
      stops: e => this.kiln.over.get(e.person.id) ?? (this.mode.get(e.person.id) === "gift" ? this.gift.over.get(e.person.id) : null) ?? this.forage.over.get(e.person.id) ?? (["gift", "forage"].includes(this.mode.get(e.person.id)) && rt.fieldwork?.ripeOwn(e) ? "his field is ripe" : null) ?? this.sellerOpened(e), // a gift or forage duty under way ends when his own field ripens
    };
  }

  /**
   * Command (starts an errand). The duty "stock": an adult who is not hungry, whose household's larder (a house crate the bodies eat from: packdesk.js houseFood) holds less EDIBLE food than one day of its meals (larder.js: bread; grain is no meal),
   * and who sees an offer of food he was not refused at, is given the shop errand for the units that make the larder last a day (RETRY_DAYS: the next trip is tomorrow's). One adult a household a day (`claims`). The shop duty walks him and buys; the stow duty puts it in the crate.
   * Hunger is the unfed duty's (it is registered before this one). A person the sim feeds (no house crate known to the desk) is not stocked: the far aggregate feeds him. Wants nothing from the day itself (returns null), like unfed: the errand does the work.
   * @returns {{id: string, feeds: boolean, wants: Function, stops: Function}}
   */
  stockDuty() {
    const rt = this.rt;
    return {
      id: "stock",
      feeds: false,
      wants: e => {
        const id = e.person.id, packs = rt.packs, house = e.bar && !isHungry(e.bar) && e.person.age >= ADULT_AGE ? packs?.houseFood(id) : null;
        if (!house) return null;
        const key = `${house.cell.x},${house.cell.y},${house.cell.z}`, day = rt.state.snap.day, claim = this.claims.get(key), errand = rt.shop.activeErrand(id);
        if (errand) { // his own stock errand that ended with nothing bought is a refusal, like unfed's: he is not sent to the same offer again
          if (!errand.stock || errand.state !== "waiting" || !rt.shop.over.has(id) || rt.shop.over.get(id) === "bought") return null;
          this.rememberRefusal(e, errand);
        } else if (claim && claim.day === day && claim.person !== id) return null; // another adult of the household goes today
        const persons = packs.mealShares(id).length, dayPoints = drainPoints(AWAKE_DAY_SHARE * rt.g.ages.daySeconds, WORKER_BLOCKS, WORKER_JUMPS, hungerRate()), points = pointsPerUnit(), edible = edibleOf(house.goods, FOOD_GOODS);
        if (!needsStock(edible, points, persons, dayPoints, RETRY_DAYS)) return null;
        if (rt.bakers.ownBread(e) > 0) return null; // loaves of his own lie on his stall: he takes them there (bakerwork.js takeOwn), he does not buy bread on a tab
        const best = rankOffers(this.offersFor(e), points).find(o => !this.wasRefused(id, o));
        if (!best) return null;
        rt.shop.errand(id, best.good, Math.max(1, Math.min(unitsToStock(edible, points, persons, dayPoints, RETRY_DAYS, best.good), Math.floor(best.stock ?? Infinity)))); // a stall that holds fewer: what it holds (the shop takes what the stall has)
        rt.shop.errandOf(id).stock = true; this.claims.set(key, {person: id, day}); this.stockTrips.set(id, (this.stockTrips.get(id) ?? 0) + 1);
        return null; // the shop duty takes him from here
      },
      stops: () => null,
    };
  }
}
