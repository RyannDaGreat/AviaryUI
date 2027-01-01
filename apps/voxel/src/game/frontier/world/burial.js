/**
 * THE KIN'S DUTY AFTER A DEATH (mind8, job 3; main's ruling, not approved by the owner). A working-age member of the dead person's household who has a body takes the duty "bury" (day/emergent.js addDuty, offered in work and on the road like the mend):
 * goes to the body, gathers the things that lie beside it (estate drops), lifts the body, carries it to the grave at the town's edge (graves.js: the headstone is already there, drawn with the death), buries it (a timed act: no block is dug), carries the
 * things home and puts them in the house crate. Nothing is booked: the sim gave the goods to the heirs at the death (kernel11). If no kin has a body the body lies and the things lie until someone comes.
 * A watcher reads each step on the card: "is gathering Otto's things", "is lifting Otto's body", "is carrying Otto's body", "is burying Otto", "is bringing Otto's things home". One kin does the whole chain (the nearest is not chosen: the first the day offers it to).
 * Glossary: phase and corpse: deaths.js. Every number here is invented, not approved by the owner.
 */
import {deadOfTag} from "../../droplist.js";
import {Inventory, inventoryOver} from "../../inventory.js";
import {currentOf} from "./day/run.js";
import {ofWorkingAge} from "./tradeerrands.js";
import {housePlaces} from "./places.js";
import {hash01} from "./hash.js";

import {ADULT_AGE} from "../v9/data.js";

/** Seconds each phase takes at its place (the work task's clock). Invented, not approved by the owner. */
export const PHASE_SECONDS = {goods: 3, lift: 2, carry: 0, bury: 6, home: 3};
/** Blocks around the body within which the estate drops are the things of the dead. */
export const GATHER_RADIUS = 4;
/** The item of the stone block set on a grave (the sim's good "stone": goods.js GOOD_ITEM). */
export const STONE_KEY = "cobble";

/**
 * Pure function. Whether two people are of one household (the same head).
 * @param {{id: number, home?: {head?: number}}} a @param {{id: number, home?: {head?: number}}} b @returns {boolean}
 * @example sameHousehold({id: 1, home: {head: 1}}, {id: 2, home: {head: 1}}) // true
 * @example sameHousehold({id: 1}, {id: 2}) // false (each is their own head)
 */
export const sameHousehold = (a, b) => (a.home?.head ?? a.id) === (b.home?.head ?? b.id);

/** The tiers of a person's tie to the dead, in the order the duty is offered: the household, then friends who know of the death, then any witness. */
export const TIER = {household: 0, friend: 1, witness: 2};
/** Salt and per-dead stride of the draw by which a person takes the burying or not (hash.js hash01: a draw of its own, the same whatever the frame rate). */
const TAKES_SALT = 61, TAKES_STRIDE = 7919;

/**
 * Pure function. How a person is tied to the dead: of the household, a friend (either one counts the other a friend: the sim's `friends`), or only a witness.
 * @param {{id: number, home?: {head?: number}, friends?: number[]}} person @param {{id: number, home?: {head?: number}, friends?: number[]}} dead @returns {0|1|2} TIER
 * @example tierOf({id: 1, home: {head: 1}}, {id: 2, home: {head: 1}}) // 0
 * @example tierOf({id: 3, friends: [2]}, {id: 2}) // 1
 * @example tierOf({id: 4}, {id: 2}) // 2
 */
export const tierOf = (person, dead) => (sameHousehold(person, dead) ? TIER.household : (person.friends ?? []).includes(dead.id) || (dead.friends ?? []).includes(person.id) ? TIER.friend : TIER.witness);

/**
 * Pure function. Whether a person takes the burying, by their ties and their nature (main's ruling 12-30, the chances are not approved by the owner): the household always does; a friend by their kindness; a mere witness by kindness squared.
 * Nobody taking it is a result (the body lies), not a rule of the town.
 * @param {0|1|2} tier @param {number} kindness - 0..1 (person.mind.traits.kind) @param {number} draw - 0..1, one draw of the person for this death @returns {boolean}
 * @example takesBurial(0, 0, 0.99) // true (kin)
 * @example takesBurial(1, 0.8, 0.5) // true
 * @example takesBurial(2, 0.5, 0.5) // false (0.25 chance)
 */
export const takesBurial = (tier, kindness, draw) => tier === TIER.household || draw < (tier === TIER.friend ? kindness : kindness * kindness);

/**
 * Pure function. Who takes the burying (main's ruling 12-30): the offer goes tier by tier, household, friends, witnesses, the nearest of a tier first. A tier whose people have not all heard of the death is waited for (nobody is offered what a nearer tie has yet to hear
 * of); a tier that has all heard and none takes it passes the offer on; witnesses are only those who know. Nobody taking it is a result: null, the body lies.
 * @param {Array<{id: number, tier: 0|1|2, dist: number, known: boolean, takes: boolean}>} candidates - every grown person of the town with a body
 * @returns {number|null} id of the one who takes it
 * @example burierOf([{id: 1, tier: 1, dist: 3, known: true, takes: true}, {id: 2, tier: 0, dist: 20, known: true, takes: true}, {id: 3, tier: 0, dist: 5, known: true, takes: true}]) // 3 (nearest kin)
 * @example burierOf([{id: 2, tier: 0, dist: 20, known: false, takes: true}, {id: 1, tier: 1, dist: 3, known: true, takes: true}]) // null (the household has not heard yet: wait)
 * @example burierOf([{id: 1, tier: 1, dist: 3, known: true, takes: false}, {id: 4, tier: 2, dist: 9, known: true, takes: true}]) // 4 (the friend declined, the witness takes it)
 * @example burierOf([{id: 1, tier: 2, dist: 3, known: true, takes: false}]) // null
 */
export const burierOf = candidates => {
  for (const tier of [TIER.household, TIER.friend, TIER.witness]) {
    const group = candidates.filter(c => c.tier === tier);
    if (tier !== TIER.witness && group.some(c => !c.known)) return null;
    const taker = group.filter(c => c.known && c.takes).sort((p, q) => p.dist - q.dist)[0];
    if (taker) return taker.id;
  }
  return null;
};

/**
 * Pure function. The people the sim leaves a dead person's goods to (sim.js estateHeirs, the estate rule: a grown person's spouse and children, a child's parents), as ids from the dead person's kin record. Not asked of the sim (its answer is async): mirrors that rule.
 * @param {{kin?: {spouse?: {id: number}|null, mother?: {id: number}|null, father?: {id: number}|null, kids?: Array<{id: number}>}}} person @param {boolean} grown @returns {number[]}
 * @example heirsOf({kin: {spouse: {id: 2, alive: true}, mother: {id: 9, alive: true}, father: null, kids: [{id: 5, alive: true}, {id: 6, alive: false}]}}, true) // [2, 5] (the dead child is no heir)
 * @example heirsOf({kin: {spouse: null, mother: {id: 9, alive: true}, father: {id: 8, alive: true}, kids: []}}, false) // [9, 8]
 */
export const heirsOf = (person, grown) => (grown ? [person.kin?.spouse, ...(person.kin?.kids ?? [])] : [person.kin?.mother, person.kin?.father]).filter(k => k?.alive).map(k => k.id);

/**
 * Pure function. What a person on the burying says they do in a phase (the card's words).
 * @param {string} phase @param {string} name - the dead person's name @returns {string}
 * @example doingOf("carry", "Otto Yarrow") // "is carrying Otto Yarrow's body"
 * @example doingOf("bury", "Otto Yarrow") // "is burying Otto Yarrow"
 */
export const doingOf = (phase, name) => ({
  goods: `is gathering ${name}'s things`, stone: `is setting a stone on ${name}'s grave`, lift: `is lifting ${name}'s body`, carry: `is carrying ${name}'s body`, bury: `is burying ${name}`, home: `is bringing ${name}'s things home`,
})[phase];

/**
 * Query. Where the stone for a grave is, for a person: in their own pack ({crate: null}), in their own house crate ({crate: cell}), or nowhere (null).
 * @param {object} rt @param {object} e - the burier's entry @returns {{crate: {x: number, y: number, z: number}|null}|null}
 */
export function stoneSource(rt, e) {
  const a = rt.actors.actorOfPerson(e);
  if (a.count(STONE_KEY) > 0) return {crate: null};
  const tool = housePlaces(e.places.homeLot).tool, crate = {x: Math.floor(tool.x), y: Math.floor(tool.y), z: Math.floor(tool.z)};
  return a.countAt(crate, STONE_KEY) > 0 ? {crate} : null;
}

/**
 * Query. Whose house the dead person's things go to (main's ruling 12-30: the heir's own home): the first heir of the estate rule (heirsOf) who is in the near world and has a house of their own; else the burier's own house (the heirs are far from the player or have none).
 * @param {object} rt @param {object} c - corpse @param {object} kin - the burier's entry @returns {object} the entry whose house is the stowing place
 */
export function stowerOf(rt, c, kin) {
  const grown = c.e.person.age >= ADULT_AGE, heirs = heirsOf(c.e.person, grown).map(id => rt.avatars.entries.get(id)).filter(h => h?.places?.homeLot);
  return heirs[0] ?? kin;
}

/**
 * Command. The act of a phase, done when its seconds are over at its place. Mutates the corpse, the drops, the entries, the house crate.
 * @param {object} rt @param {object} c - corpse (deaths.js) @param {object} kin - the kin's entry
 */
function act(rt, c, kin) {
  const g = rt.g, b = c.e.mob?.body, now = rt.clock;
  if (c.phase === "goods") {
    for (const d of [...g.drops.list]) if (deadOfTag(d.tag) === c.e.person.id && Math.hypot(d.body.x - b.x, d.body.z - b.z) <= GATHER_RADIUS) { c.goods.push({...d.stack}); g.drops.remove(d); }
    c.times.gathered = now; c.phase = "lift";
  } else if (c.phase === "lift") { c.carrier = true; c.times.lifted = now; c.phase = "carry"; }
  else if (c.phase === "carry") { c.times.atGrave = now; c.phase = "bury"; }
  else if (c.phase === "home") {
    const tool = housePlaces(stowerOf(rt, c, kin).places.homeLot).tool, inv = new Inventory();
    inv.slots = g.crateSlots(Math.floor(tool.x), Math.floor(tool.y), Math.floor(tool.z));
    for (const s of c.goods) if (inv.addQuietly(s.id, s.n, s.dur) > 0) throw new Error("frontier burial: the house crate has no room for " + c.name + "'s things"); // a full crate: said, never dropped silently
    c.times.stowed = now; c.phase = "stone";
  }
}

/**
 * Query. The duty "bury" for the day's addDuty (day/emergent.js). wants = the place of the phase of a corpse of the person's household (a corpse with no kin yet is claimed by the first working-age member with a body the day offers it to);
 * stops = "done" when a phase's seconds are over at its place (its act is done), "gone" when nothing is left to do. Homeward: the dusk does not end it.
 * @param {object} rt - the FrontierRuntime @returns {{id: string, homeward: boolean, wants: Function, stops: Function}}
 * @example av.emergent.addDuty(burialDuty(rt))
 */
export function burialDuty(rt) {
  const corpses = () => rt.avatars.deaths.corpses.values(), mine = e => [...corpses()].find(c => c.kin === e.person.id && c.phase !== "done");
  const spotOf = (c, e) => c.phase === "home" ? rt.avatars.homeFacts(stowerOf(rt, c, e)).site?.out : (c.phase === "carry" || c.phase === "bury" || c.phase === "stone") ? c.grave : [c.e.mob.body.x, c.e.mob.body.z];
  const free = e => !!e.mob && !e.dying && !rt.actors.mends.running.has(e.person.id) && ofWorkingAge(e.person) && !rt.avatars.deaths.errands.has(e.person.id);
  /** Query. Who takes the burying of an unclaimed corpse now: those who know of the death and are free, nearest kin first, then friends, then witnesses, the first who takes it by their own draw (burierOf). */
  const burierFor = c => burierOf([...rt.avatars.entries.values()].filter(x => x.mob && !x.dying && ofWorkingAge(x.person) && x !== c.e).map(x => {
    const tier = tierOf(x.person, c.e.person), traits = x.person.mind?.traits, b = x.mob.body, d = c.e.mob.body;
    if (tier !== TIER.household && !traits) throw new Error(`burial: person ${x.person.id} has no traits (person.mind.traits): friends and witnesses take the burying by their nature`);
    return {id: x.person.id, tier, dist: Math.hypot(b.x - d.x, b.z - d.z), known: c.known.has(x.person.id), takes: takesBurial(tier, traits?.kind ?? 0, hash01(x.person.id + c.e.person.id * TAKES_STRIDE, TAKES_SALT))};
  }));
  return {
    id: "bury",
    homeward: true,
    wants: e => {
      if (!free(e)) return null;
      let c = mine(e);
      if (!c) { c = [...corpses()].find(x => x.phase !== "done" && x.kin === null && x.e.mob && x.known.has(e.person.id) && burierFor(x) === e.person.id); if (!c) return null; c.kin = e.person.id; c.times.claimed = rt.clock; c.tier = tierOf(e.person, c.e.person); } // a person who has not heard of the death does nothing about it
      if (c.stuck) return null;
      if (c.phase === "stone" && !stoneSource(rt, e)) { // no stone in the pack or the house crate: buy one from whoever sells it; nobody to buy from = a grave with no stone (a result, not a rule)
        if (!rt.shoppingOn) { c.stone = "none"; c.phase = "done"; return null; }
        if (!rt.shop.activeErrand(e.person.id)) { rt.shop.errand(e.person.id, "stone", 1); c.stone = "buying"; }
        return null;
      }
      const spot = spotOf(c, e);
      return spot ? {doing: doingOf(c.phase, c.name), spot, hidden: false} : null;
    },
    stops: (e, run) => {
      const c = mine(e), task = currentOf(run), deaths = rt.avatars.deaths;
      if (!c) return "gone";
      if (c.stuck) return "refused"; // the card says why (deaths.js follow); the body waits
      if (task?.kind !== "work") return null;
      if ((task.burialPhase ??= c.phase) !== c.phase) return "done"; // the phase moved on (the burying finished): this place is the old one
      if (c.phase === "bury") { if (!deaths.errands.has(e.person.id)) deaths.startBurying(c, e); return null; } // the errand ends it (deaths.js buried), the next phase is offered
      if (c.phase === "stone") { const source = stoneSource(rt, e); if (!source) return "gone"; if (!deaths.errands.has(e.person.id)) deaths.startStoning(c, e, source.crate); return null; } // the errand ends it (deaths.js startStoning)
      if (run.t < PHASE_SECONDS[c.phase]) return null;
      act(rt, c, e);
      return "done";
    },
  };
}
