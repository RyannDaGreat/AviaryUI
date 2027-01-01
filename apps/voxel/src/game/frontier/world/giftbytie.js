/**
 * Rung G of the unfed ladder, GIFT BY TIE (need4; theory18's bars; invented, not approved by the owner). The case: a hungry villager with nobody to buy from (no coin, no seller who will add to his tab) and no food at home asks his kin and friends for food,
 * the closest tie first, and the one who has food to spare brings it to him in person. Same rules as the player's game: the donor takes the food out of his house crate (booked take), walks to the hungry one, and hands it over (the actor's give act, booked
 * pack_give by the pack desk); each act takes its real seconds and both bodies are near. Nothing comes from a town store: the food is the donor's own.
 * WHO: kin (spouse, parent, child, sibling) and friends of the hungry man, never a stranger; he knows what his kin and friends keep in their larders (assumption: tie = knowledge of the other's house).
 * A donor's SURPLUS is the food in his household's crate beyond one day of the household's own need; he never gives below that. Wheat is NOT offered (a near body cannot eat it; only a household with a kiln could, and that rung is rung K).
 * ORDER: the person's `tieWith` weights (id -> 0..1, the sim's ties) when the view carries them; else kin first (spouse, parent, child, sibling), then friends in the order of his list.
 * WORDS: "asks sibling Agnes Stone for bread" (walking to her and asking), "waits for Agnes Stone to bring bread", and the donor's "brings bread to Clara Brannock".
 *
 * Glossary: donor = the kin or friend asked; request = {receiver, donor, good, units, day, state}: asking (walking to him to ask), agreed (he will bring it), given, refused; surplus = units of a food in the donor's crate beyond one day of his household's need.
 */
import {Errand} from "../../actor/errands.js";
import {bodyWalker} from "./actorwork.js";
import {currentOf} from "./day/run.js";
import {edibleOf} from "./day/larder.js";
import {pointsPerUnit, hungerRate} from "./day/hunger.js";
import {unitsToFill, FOOD_GOODS} from "./day/unfed.js";
import {AWAKE_DAY_SHARE, WORKER_BLOCKS, WORKER_JUMPS, drainPoints} from "../v9/data.js";
import {GOOD_ITEM} from "./goods.js";

/** Game seconds a spoken request takes (the actor's own "check" job has no verb of speech). Invented, not approved by the owner: 2. */
const ASK_SECONDS = 2;
/** Kin kinds in the order a hungry man asks them when the view has no tie weights: spouse, parent, child, sibling (main's order). */
const KIN_ORDER = ["spouse", "mother", "father", "kids", "sibs"];

/**
 * Pure function. Whole units of `good` a household can give away: what its edible larder holds beyond `days` days of its own need, at most what it holds of the good.
 * @param {Object<string, number>} edibleGoods - edible larder (larder.js edibleOf) @param {Object<string, number>} points - hunger points of one unit of each food (hunger.js pointsPerUnit)
 * @param {number} persons - people who eat from the larder @param {number} dayPoints - points one person pays a day @param {string} good @param {number} [days] - days the household keeps for itself (default 1)
 * @returns {number}
 * @example surplusUnits({bread: 5}, {bread: 19.2}, 4, 5.69, "bread") // 3 (96 points held, 22.8 needed: 73.2 spare = 3 breads)
 * @example surplusUnits({bread: 1}, {bread: 19.2}, 4, 5.69, "bread") // 0 (less than one day held)
 * @example surplusUnits({}, {bread: 19.2}, 4, 5.69, "bread") // 0
 */
export function surplusUnits(edibleGoods, points, persons, dayPoints, good, days = 1) {
  const held = Object.entries(edibleGoods).reduce((sum, [g, n]) => sum + n * points[g], 0), spare = held - days * persons * dayPoints;
  return Math.max(0, Math.min(edibleGoods[good] ?? 0, Math.floor(spare / points[good] + 1e-9)));
}

/**
 * Pure function. The kin and friends a hungry person may ask, in the order he asks: by `tieWith` weight (strongest first, kin before friends on a tie) when the person has it, else kin in KIN_ORDER then friends in list order.
 * @param {{kin?: object, friends?: number[], tieWith?: Object<string, number>}} person - a people() view row
 * @returns {Array<{id: number, rel: string}>} rel: "spouse", "mother", "father", "son"/"daughter" (kids), "sibling", or "friend"
 * @example donorOrder({kin: {spouse: null, mother: {id: 4, alive: true, gender: "f"}, father: null, kids: [], sibs: [{id: 9, alive: true, gender: "f"}]}, friends: [7, 9]}).map(d => d.id + d.rel) // ["4mother", "9sibling", "7friend"]
 * @example donorOrder({kin: {spouse: null, mother: null, father: null, kids: [], sibs: []}, friends: [7, 8], tieWith: {7: 0.4, 8: 0.9}}).map(d => d.id) // [8, 7]
 */
export function donorOrder(person) {
  const kin = person.kin ?? {}, out = [];
  for (const kind of KIN_ORDER) for (const r of [kin[kind]].flat()) if (r?.alive) out.push({id: r.id, rel: kind === "kids" ? (r.gender === "f" ? "daughter" : "son") : kind === "sibs" ? "sibling" : kind});
  for (const id of person.friends ?? []) if (!out.some(d => d.id === id)) out.push({id, rel: "friend"});
  if (!person.tieWith) return out;
  const weight = d => person.tieWith[d.id] ?? 0;
  return out.map((d, i) => ({d, i})).sort((a, b) => weight(b.d) - weight(a.d) || (a.d.rel === "friend") - (b.d.rel === "friend") || a.i - b.i).map(x => x.d);
}

/**
 * Pure function. The card words of the ask and of the wait.
 * @param {"ask"|"wait"|"bring"|"refused"} step @param {{rel?: string, name: string, good: string}} x - rel: how the donor is tied to the hungry person (no pronoun: the view does not say the hungry person's sex)
 * @returns {string}
 * @example giftWords("refused", {name: "Agnes Stone", good: "bread"}) // "Agnes Stone has no bread to spare"
 * @example giftWords("ask", {rel: "sibling", name: "Agnes Stone", good: "bread"}) // "asks sibling Agnes Stone for bread"
 * @example giftWords("wait", {rel: "friend", name: "Ivo Hale", good: "bread"}) // "waits for Ivo Hale to bring bread"
 * @example giftWords("bring", {rel: "friend", name: "Clara Brannock", good: "bread"}) // "brings bread to Clara Brannock"
 */
export const giftWords = (step, {rel, name, good}) => (step === "ask" ? `asks ${rel} ${name} for ${good}` : step === "refused" ? `${name} has no ${good} to spare` : step === "wait" ? `waits for ${name} to bring ${good}` : `brings ${good} to ${name}`);

export class GiftDesk {
  /** @param {object} rt - the FrontierRuntime */
  constructor(rt) {
    this.rt = rt;
    this.requests = new Map(); // receiver id -> his latest request {receiver, donor, rel, good, units, day, state}
    this.tried = new Map(); // receiver id -> {day, donors: Set}: the donors that did not give today
    this.running = new Map(); // person id -> {errand, e, duty}
    this.over = new Map(); // receiver id -> why his ask ended ("asked", "refused", "given")
    this.giveOver = new Map(); // donor id -> why his errand ended
    this.gifts = []; // every gift handed over: {day, donor, receiver, rel, good, units, at (game seconds)}
    this.log = []; // how each errand ended
    this.refusals = []; // every refusal: {day, receiver, donor, why}
    this.said = new Map(); // receiver id -> {day, text}: his last refusal line, said on his card
  }

  /** Query. The game day of the sim. @returns {number} */
  day() { return this.rt.state.snap.day; }

  /**
   * Query. What a donor could give from his house crate now: the first food good with a surplus, and how many units; null when he has none or no crate.
   * @param {number} donor - person id @returns {{good: string, units: number}|null}
   */
  spare(donor) {
    const rt = this.rt, food = rt.packs?.houseFood(donor);
    if (!food) return null;
    const points = pointsPerUnit(), dayPoints = drainPoints(AWAKE_DAY_SHARE * rt.g.ages.daySeconds, WORKER_BLOCKS, WORKER_JUMPS, hungerRate()), edible = edibleOf(food.goods, FOOD_GOODS), persons = rt.packs.mealShares(donor).length;
    for (const good of FOOD_GOODS) { const units = surplusUnits(edible, points, persons, dayPoints, good); if (units > 0) return {good, units}; }
    return null;
  }

  /**
   * Query. The first donor of a hungry person's order who has a body here, is not of his own household, has not refused today and has food to spare; null when there is none.
   * @param {object} e - the hungry person's entry @returns {{donor: number, rel: string, good: string, units: number}|null}
   */
  pick(e) {
    const rt = this.rt, id = e.person.id, tried = this.tried.get(id)?.day === this.day() ? this.tried.get(id).donors : new Set(), mates = rt.packs.mealShares(id);
    for (const {id: donor, rel} of donorOrder(e.person)) {
      if (tried.has(donor) || mates.includes(donor) || !rt.avatars.entries.get(donor)?.mob || rt.packs.houseCellOf.get(donor) === rt.packs.houseCellOf.get(id)) continue; // not of his house: a house's crate is one, and its food is his to eat already
      const give = this.spare(donor);
      if (give) return {donor, rel, good: give.good, units: Math.min(give.units, unitsToFill(e.bar, give.good))};
    }
    return null;
  }

  /**
   * Command. Notes that a donor did not give to a receiver today, with the reason: he is not asked again today, the refusal is logged and the card of the receiver says it ("Agnes Wright has no bread to spare") on his next card, the next ask or the forage.
   * Mutates `tried`, `refusals`, `said`. @param {number} receiver @param {number} donor @param {string} why - "asked" (nothing to spare when he was asked), "taking" (the surplus was gone when the donor came to take it) or a failed step's reason
   */
  refuse(receiver, donor, why) {
    if (this.tried.get(receiver)?.day !== this.day()) this.tried.set(receiver, {day: this.day(), donors: new Set()});
    this.tried.get(receiver).donors.add(donor);
    const name = this.rt.avatars.entries.get(donor).person.name, good = this.requests.get(receiver).good;
    this.refusals.push({day: this.day(), receiver, donor, why});
    this.said.set(receiver, {day: this.day(), text: why === "asked" || why === "taking" ? giftWords("refused", {name, good}) : `${name} could not bring ${good} (${why})`});
  }

  /** Query. The refusal line the receiver's card carries today (his last refusal), or null. @param {number} receiver @returns {string|null} */
  refusalLine(receiver) { const s = this.said.get(receiver); return s?.day === this.day() ? s.text : null; }

  /**
   * Command (starts a request when none is open). The place the unfed duty goes to for the gift rung: walking to the donor to ask, or waiting where he stands for the bread; null when he knows no donor with food to spare (the ladder goes on to forage).
   * @param {object} e @returns {{doing: string, spot: number[], hidden: boolean}|null}
   */
  place(e) {
    const id = e.person.id;
    let req = this.requests.get(id);
    if (!(req && req.day === this.day() && ["asking", "agreed"].includes(req.state))) {
      const found = this.pick(e);
      if (!found) return null;
      req = {receiver: id, ...found, day: this.day(), state: "asking"};
      this.requests.set(id, req);
    }
    req.place = this.fill(e, req, {hidden: false}); // the duty keeps this object: the ask's end changes its words and spot (the duty goes on through the wait: the day does not offer it again at dusk)
    return req.place;
  }

  /**
   * Command. Writes the card words and the spot of a request into a place object: asking (walk to the donor, the day's last refusal said first) or agreed (wait where he stands). Mutates `place`. @param {object} e - the receiver's entry @param {object} req @param {object} place @returns {object} the place
   */
  fill(e, req, place) {
    const donor = this.rt.avatars.entries.get(req.donor), asking = req.state === "asking", said = [this.precedes?.(e), this.refusalLine(e.person.id)].filter(Boolean).join("; "), words = giftWords(asking ? "ask" : "wait", {rel: req.rel, name: donor.person.name, good: req.good}), b = (asking ? donor : e).mob.body;
    return Object.assign(place, {doing: said && asking ? `${said}; ${words}` : words, spot: [b.x, b.z]});
  }

  /**
   * Command. After a refusal: the next donor of his order on the SAME duty (the day offers a duty only at a work stretch: a duty that ended and was offered again lost the hungry man to the go-home leg, the bread came after the night). Mutates `requests` and the place of the old request.
   * @param {object} e - the receiver's entry @param {object} old - the refused request @returns {boolean} whether there is a next donor (false: the caller ends the duty and the ladder goes on)
   */
  renew(e, old) {
    const found = this.pick(e);
    if (!found) return false;
    const req = {receiver: e.person.id, ...found, day: this.day(), state: "asking", place: old.place};
    this.requests.set(e.person.id, req);
    this.fill(e, req, req.place);
    return true;
  }

  /** Query. The ask errand's steps: walk up to the donor (he may move), ask (ASK_SECONDS); the donor's crate is looked at when the words are said. @param {object} e @param {object} req @returns {Array} */
  askSteps(e, req) {
    const rt = this.rt, donor = rt.avatars.entries.get(req.donor), desk = this;
    return [...rt.actors.nearMob(donor.mob), {label: `ask ${donor.person.name} for ${req.good}`, job: () => ({verb: "check", seconds: ASK_SECONDS, finish: () => {
      const give = desk.spare(req.donor);
      if (!give) { req.state = "refused"; return {}; }
      Object.assign(req, {good: give.good, units: Math.min(give.units, unitsToFill(e.bar, give.good)), state: "agreed"});
      Object.assign(req.place, {doing: giftWords("wait", {name: donor.person.name, good: req.good}), spot: [e.mob.body.x, e.mob.body.z]});
      return {};
    }})}];
  }

  /** Query. The donor's errand steps, built when their turn comes: the food out of his house crate (booked take), up to the hungry one, the hand-over (booked pack_give). @param {object} e - the donor's entry @param {object} req @returns {Array} */
  giveSteps(e, req) {
    const rt = this.rt, {near, nearMob} = rt.actors, desk = this, key = GOOD_ITEM[req.good];
    return [{label: `bring ${req.good} to the hungry`, steps: () => {
      const food = rt.packs.houseFood(e.person.id), to = rt.avatars.entries.get(req.receiver), give = this.spare(e.person.id);
      if (!food || !to?.mob || !give || give.good !== req.good) return []; // the surplus is gone: nothing is taken, the request is refused below
      const units = Math.min(req.units, give.units);
      return [
        ...near(food.cell), {label: `take ${units} ${req.good} from the house crate`, job: b => b.takeJob(food.cell, key, units)},
        ...nearMob(to.mob), {label: `give ${units} ${req.good}`, job: b => b.giveJob(rt.actors.actorOfPerson(to), key, units)},
        {label: "the gift is booked", job: () => ({verb: "check", seconds: 0, finish: () => { req.state = "given"; req.units = units; desk.gifts.push({day: desk.day(), donor: e.person.id, receiver: req.receiver, rel: req.rel, good: req.good, units, at: rt.clock * rt.g.ages.daySeconds}); return {}; }})},
      ];
    }}];
  }

  /**
   * Command. The duty "give" of a donor: a request agreed to him today sends him to his house crate and on to the hungry one. Mutates `giveOver`.
   * @returns {{id: string, feeds: boolean, wants: Function, stops: Function}}
   */
  duty() {
    const rt = this.rt, open = id => [...this.requests.values()].find(r => r.donor === id && r.state === "agreed" && r.day === this.day());
    return {
      id: "give",
      feeds: false,
      homeward: true, // the sunset does not end it (emergent.js stopRule; as burial.js): a donor walking food to a starving kin is not called home at dusk (trace: the donor's duty was ended at dusk on his way, the bread came after the night); the dark still ends it
      wants: e => {
        const req = open(e.person.id), food = req && rt.packs?.houseFood(e.person.id);
        if (!req || !food) return null;
        this.giveOver.delete(e.person.id);
        return {doing: giftWords("bring", {name: rt.avatars.entries.get(req.receiver).person.name, good: req.good}), spot: [food.cell.x + 0.5, food.cell.z + 0.5], hidden: false};
      },
      stops: e => this.giveOver.get(e.person.id) ?? (open(e.person.id) ? null : "no request"),
    };
  }

  /**
   * Command. One frame: a hungry person at the unfed duty (gift mode) with an asking request starts his ask; a donor at the give duty with an agreed request starts his errand; every errand goes on and says why it ended.
   * Mutates `running`, `over`, `giveOver`, `requests`, `tried`, `gifts`, `log`.
   * @param {number} dt - game seconds @param {(id: number) => boolean} mine - whether the unfed duty's mode of the person is the gift
   */
  update(dt, mine) {
    const rt = this.rt;
    for (const e of rt.avatars.entries.values()) {
      const id = e.person.id, task = e.day && currentOf(e.day), req = this.requests.get(id);
      if (!e.mob || this.running.has(id) || task?.kind !== "work" || rt.actors.cooling(id)) continue;
      if (task.duty === "unfed" && mine(id) && req?.state === "asking" && req.day === this.day()) this.running.set(id, {errand: new Errand(rt.actors.actorOfPerson(e), this.askSteps(e, req), bodyWalker(e)), e, duty: "unfed", req});
      const gives = [...this.requests.values()].find(r => r.donor === id && r.state === "agreed" && r.day === this.day());
      if (task.duty === "give" && gives) this.running.set(id, {errand: new Errand(rt.actors.actorOfPerson(e), this.giveSteps(e, gives), bodyWalker(e)), e, duty: "give", req: gives});
    }
    rt.actors.guardEach("gift errand", this.running, (id, run) => { // a run that throws ends alone (actorwork.js guardEach)
      const task = run.e.day && currentOf(run.e.day);
      if (!run.e.mob || task?.duty !== run.duty) { run.errand.walker.release(); run.errand.actor.job = null; this.running.delete(id); this.log.push({id, duty: run.duty, why: run.e.mob ? "the day took him off the duty" : "the body is gone"}); return; }
      run.errand.update(dt);
      if (!run.errand.over) return;
      this.running.delete(id);
      const {req} = run, failed = run.errand.failed;
      if (run.duty === "unfed") {
        if (failed || req.state === "refused") { req.state = "refused"; this.refuse(req.receiver, req.donor, failed ? failed.why : "asked"); if (!this.renew(run.e, req)) this.over.set(id, failed ? `failed: ${failed.why}` : "refused"); } // refused: the next donor on the same duty, else the duty ends and the ladder goes on
        // agreed: the duty goes on, he waits for the bread (it ends when it is handed over or refused)
      } else {
        if (failed || req.state !== "given") { req.state = "refused"; this.refuse(req.receiver, id, failed ? failed.why : "taking"); if (!this.renew(rt.avatars.entries.get(req.receiver), req)) this.over.set(req.receiver, "refused"); } else this.over.set(req.receiver, "given");
        this.giveOver.set(id, failed ? `failed: ${failed.why}` : req.state === "given" ? "given" : "no surplus left");
      }
      this.log.push({id, duty: run.duty, why: failed ? `failed: ${failed.why}` : req.state, failed});
    });
  }
}
