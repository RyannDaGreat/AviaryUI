/**
 * A hole in a house is the household's matter, a hole in a workshop or venue is the matter of the people who work there (mend.js householdOf). They (or a neighbour who saw it and walked to tell them) mend it with the player's verbs: walk to where the block lies or is kept,
 * pick it up or take it, walk to where the player could set it (crew.js spotFor / refusalAt: the actor's own placeJob judges the stand), set it. The block is the SAME kind as was removed and a real
 * item: the one the player's digging dropped (lying near), else one from a crate of the place (a house: the crates inside its lot; a workshop or venue: only its own chest and crate blocks, never a neighbour's), else made by hand from what a crate holds (the player's recipe). No store of the town pays for it. When none
 * can be had the refusal names what is missing and the hole stays reported; it is tried again the next day. A fitting stand-in is set when the building shows it (fittingKeys), and said. Buying at a stall is not done here (market9 builds the buy call).
 * Only the town wall has no owner: it stays with the sim's repair project and the builders (mend.js jobs), as does a workshop or venue nobody works at.
 *
 * Glossary: household = the people the sim homes in the house (life.js householdsOf), or the workers of a workshop or venue (their places.workLot is its lot); known = a hole in `s.told` (the household was told: a household member saw it, or a witness walked to one);
 * errand = actor/errands.js Errand over the villager's actor. Every number here is invented, not approved by owner.
 */
import {Errand, pickUp} from "../../actor/errands.js";
import {ActorRefusal, CRAFT_SECONDS} from "../../actor/actor.js";
import {ID as FAR} from "../v9/data.js";
import {hoursOf, holeValue, holeBid, foodReserve, buyOffer, holeWords, DEAL_SECONDS} from "./holebuy.js";
import {ROUND_WALK_SPEED} from "./rounds.js";
import {cheapestMeal, mealsPerUnit} from "./stallbuy.js";
import {planFetch} from "../../actor/making.js";
import {craftPlan} from "../../actor/craftplan.js";
import {doorOf, levelOf} from "./paint.js";
import {itemKeyOfBlock, itemOps} from "./crewstock.js";
import {cellKey, EAVE} from "./mend.js";
import {storeCell} from "./stores.js";
import {GOOD_ITEM} from "./goods.js";
import {SIGHT_RANGE} from "./sight.js";
import {ofWorkingAge, workingNow} from "./tradeerrands.js";
import {ITEM, recipes, matchesTag} from "../../items.js";
import {blocks, ID} from "../../blocks.js";
import {inventoryOver} from "../../inventory.js";
import {bodyWalker, nearMobStep} from "./actorwork.js";
import {TELL_SECONDS, TALK_RANGE} from "./talk.js";
export {TELL_SECONDS, TALK_RANGE}; // the one place of the two figures is talk.js (known places use them too)
/** Seconds between looks for who should mend what. */
const LOOK_EVERY = 1;
/** Seconds a witness waits at the door of the house between looks for someone coming home. Not approved by owner. */
const DOOR_LOOK_SECONDS = 1;

/**
 * Pure function. The flat distance between two entries' bodies (blocks).
 * @example dist({mob: {body: {x: 0, z: 0}}}, {mob: {body: {x: 3, z: 4}}}) // 5
 */
const dist = (a, b) => Math.hypot(a.mob.body.x - b.mob.body.x, a.mob.body.z - b.mob.body.z);

/**
 * Pure function. The errand step of saying what was seen to one member: a job of TELL_SECONDS that gives back who was told.
 * @param {{person: {id: number, name: string}}} member - the entry told
 * @example tellStep({person: {id: 7, name: "Edda"}}).label // "tell Edda"
 * @example tellStep({person: {id: 7, name: "Edda"}}).job().finish() // {told: 7}
 */
const tellStep = member => ({label: `tell ${member.person.name}`, job: () => ({verb: "tell", seconds: TELL_SECONDS, finish: () => ({told: member.person.id})})});
/** Days before a mend refused at the setting is tried again from another stand (crew.js PILE_RETRY_DAYS is the same half hour). Not approved by owner. */
const RETRY_DAYS = 1 / 48;
/** Game seconds a refusal stays on the person's card (the house card and the town log keep it). Invented, not approved by the owner. */
const SAY_SECONDS = 120;

/**
 * Pure function. Whether a hole in a structure is part of the work of the people who mend it: a workshop is, a house or a venue is not (a hole in a house or a venue waits for the day to offer the duty). Not approved by the owner.
 * @example ownWork({pair: {lot: {kind: "workplace:baker"}}}) // true
 * @example ownWork({pair: {lot: {kind: "venue:tavern"}}}) // false
 */
const ownWork = s => s.pair.lot.kind.startsWith("workplace:");

/** Pure function. A stand as a key. @example standKey({at: [3.5, 4.5], y: 41}) // "3.5,41,4.5" */
export const standKey = st => `${st.at[0]},${st.y},${st.at[1]}`;

/**
 * Pure function. The nearest drop of an item that lies within `range` blocks (flat) of a cell: the block the player's digging dropped.
 * @param {Array<{stack: {id: number, n: number}, body: {x: number, y: number, z: number}}>} drops @param {number} itemId @param {{x: number, z: number}} cell @param {number} range
 * @returns {{x: number, y: number, z: number}|null} where the drop lies (its body's point, not its cell)
 * @example dropOf([{stack: {id: 5, n: 1}, body: {x: 3.5, y: 41.2, z: 2.5}}], 5, {x: 1, z: 1}, 48) // {x: 3.5, y: 41.2, z: 2.5}
 * @example dropOf([{stack: {id: 6, n: 1}, body: {x: 3.5, y: 41.2, z: 2.5}}], 5, {x: 1, z: 1}, 48) // null (another item)
 */
export function dropOf(drops, itemId, cell, range) {
  let best = null, bestD = range;
  for (const d of drops) {
    const dist = Math.hypot(d.body.x - cell.x, d.body.z - cell.z);
    if (d.stack.id === itemId && dist <= bestD) { best = d.body; bestD = dist; }
  }
  return best && {x: best.x, y: best.y, z: best.z};
}

/**
 * Pure function. The household member who should mend: knows of the hole, can act now, nearest to the hole (flat).
 * @param {Array<{id: number, x: number, z: number, free: boolean, knows: boolean}>} members @param {{x: number, z: number}} cell
 * @returns {object|null}
 * @example pickMender([{id: 1, x: 10, z: 0, free: true, knows: true}, {id: 2, x: 3, z: 0, free: true, knows: true}, {id: 3, x: 1, z: 0, free: false, knows: true}], {x: 0, z: 0}).id // 2
 */
export const pickMender = (members, cell) => members.filter(m => m.free && m.knows).sort((a, b) => Math.hypot(a.x - cell.x, a.z - cell.z) - Math.hypot(b.x - cell.x, b.z - cell.z))[0] ?? null;

/**
 * Pure function. The household members a witness can tell: not himself, a body about (reachable), and when the witness is himself a member who cannot mend (a child, an elder), only members who can.
 * @param {Array<{id: number, able: boolean, reachable: boolean}>} people - the household @param {{id: number, member: boolean, able: boolean}} witness
 * @example tellTargets([{id: 1, able: false, reachable: true}, {id: 2, able: true, reachable: true}, {id: 3, able: true, reachable: false}], {id: 1, member: true, able: false}).map(p => p.id) // [2]
 * @example tellTargets([{id: 1, able: false, reachable: true}, {id: 2, able: false, reachable: true}], {id: 9, member: false, able: false}).map(p => p.id) // [1, 2]: an outside witness tells anyone
 */
export const tellTargets = (people, witness) => people.filter(p => p.id !== witness.id && p.reachable && (p.able || !witness.member || witness.able));

/**
 * Pure function. The member whose reason the house card gives while nobody mends: of those who know, one who could mend (working age) before one who could not, then the nearest to the hole.
 * @param {Array<{id: number, x: number, z: number, able: boolean, knows: boolean}>} members @param {{x: number, z: number}} cell @returns {object|null}
 * @example waitedFor([{id: 1, x: 1, z: 0, able: false, knows: true}, {id: 2, x: 9, z: 0, able: true, knows: true}], {x: 0, z: 0}).id // 2: the child is nearer but the adult is who is waited for
 */
export const waitedFor = (members, cell) => members.filter(m => m.knows).sort((a, b) => b.able - a.able || Math.hypot(a.x - cell.x, a.z - cell.z) - Math.hypot(b.x - cell.x, b.z - cell.z))[0] ?? null;

/**
 * Pure function. What a person says they do when a mend is refused (their card text, which follows their name): the one sentence the town log and the house card say with the name in front.
 * @example refusalDoing("no oak_planks") // "cannot mend the hole in the house: no oak_planks"
 */
export const refusalDoing = (why, place = "the house") => `cannot mend the hole in ${place}: ${why}`;

/** The words for a station kind of a recipe (items.js: hand, bench, kiln, forge) as a block a person knows. */
const STATION_WORDS = {bench: "workbench", kiln: "kiln", forge: "forge"};

/**
 * Pure function. The sim good that a block item is bought as, or null when no good stands for it (goods.js GOOD_ITEM; any plank is the good "plank", any raw stone, rubble included, is the good "stone": the quarrier's;
 * a tag spec ("#plank") is the good of that name when there is one).
 * @example goodOfItem("oak_planks") // "plank"
 * @example goodOfItem("cobble") // "stone"
 * @example goodOfItem("rubble") // "stone"
 * @example goodOfItem("#plank") // "plank"
 * @example goodOfItem("stone_brick") // null
 */
export const goodOfItem = key => key.startsWith("#") ? (GOOD_ITEM[key.slice(1)] ? key.slice(1) : null) : matchesTag(key, "plank") ? "plank" : matchesTag(key, "stone") ? "stone" : Object.entries(GOOD_ITEM).find(([, item]) => item === key)?.[0] ?? null;

/**
 * Pure function. The other blocks that fit a hole of a plain plank or log block: the ones of the same family (planks, logs) that the building's own model already shows somewhere, so a patch of
 * one looks like part of the building. Another wood the building does not show would look like a patch: not offered. Not approved by the owner (the rule of "looks right").
 * @param {string[]} modelKeys - the item keys of every block of the building's model @param {string} key - the item key of the block that is gone
 * @returns {string[]} item keys, never `key` itself
 * @example fittingKeys(["oak_planks", "spruce_planks", "oak_log", "oak_planks"], "oak_planks") // ["spruce_planks"]
 * @example fittingKeys(["oak_planks", "oak_log"], "oak_planks") // [] (no other plank shows in the building)
 * @example fittingKeys(["stone_brick", "cobble"], "stone_brick") // [] (only planks and logs have a family here)
 */
export const fittingKeys = (modelKeys, key) => {
  const tag = ["plank", "log"].find(t => matchesTag(key, t));
  return tag ? [...new Set(modelKeys)].filter(k => k !== key && matchesTag(k, tag)) : [];
};

/**
 * Pure function. The words a refused mend says in the town log and on the house or workshop card: who, and why.
 * @example mendWords("Edda", "no oak_planks") // "Edda cannot mend the hole in the house: no oak_planks"
 * @example mendWords("Odo", "no crate of the smith workshop holds one", "the smith workshop") // "Odo cannot mend the hole in the smith workshop: no crate of the smith workshop holds one"
 */
export const mendWords = (name, why, place = "the house") => `${name} ${refusalDoing(why, place)}`;

/**
 * Pure function. What the place of a structure is called in the words of a mend: a house, a workshop (named by its trade), a venue (by its name).
 * @param {{pair: {name: string, lot: {kind: string}}}} s
 * @example placeWords({pair: {name: "house", lot: {kind: "house"}}}) // "the house"
 * @example placeWords({pair: {name: "smith", lot: {kind: "workplace:smith"}}}) // "the smith workshop"
 * @example placeWords({pair: {name: "tavern", lot: {kind: "venue:tavern"}}}) // "the tavern"
 */
export const placeWords = s => s.pair.name === "house" ? "the house" : s.pair.lot.kind.startsWith("workplace:") ? `the ${s.pair.name} workshop` : `the ${s.pair.name}`;

/**
 * Pure function. What is missing, in words, from the list the hand recipe still needs ([spec, n] pairs; a tag spec starts with "#").
 * @example lackText([["#plank", 6]]) // "6 plank"
 * @example lackText([["oak_log", 1], ["stick", 2]]) // "1 oak_log, 2 stick"
 */
export const lackText = short => short.map(([spec, n]) => `${n} ${spec.replace(/^#/, "")}`).join(", ");

/**
 * Pure function. A thing named with the right article: "a"/"an" for one thing, none for a plural name (planks, bars), which is how the item names read.
 * @example withArticle("oak planks") // "oak planks"
 * @example withArticle("oak log") // "an oak log"
 * @example withArticle("crate") // "a crate"
 */
export const withArticle = name => /[^s]s$/.test(name) ? name : `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`;

/**
 * Pure function. What a villager on a mend says they are doing, from the label of the step under way (the card text; the body decides, not the day's plan).
 * @param {string|null} label - the errand's current step @param {string} key - the item @example noteOf("walk to look at the hole", "crate") // "is going to look at the hole in the house"
 * @example noteOf("take crate", "crate") // "is getting a crate to mend the hole in the house"
 * @example noteOf("set crate", "crate") // "is mending the hole in the house"
 */
export function noteOf(label, key, place = "the house", lacking = null) {
  const instead = lacking ? ` in place of ${lacking.replace(/_/g, " ")}, which is lacking` : ""; // a block that is not the removed one is said
  if (label?.startsWith("walk to look")) return `is going to look at the hole in ${place}`;
  if (/^(walk to where|set )/.test(label ?? "")) return `is mending the hole in ${place}${instead}`;
  return `is getting ${withArticle(key.replace(/_/g, " "))} to mend the hole in ${place}${instead}`;
}

export class MendErrands {
  /** @param {object} work - the ActorWork (rt.actors) */
  constructor(work) { this.work = work; this.running = new Map(); this.failed = new Map(); this.buyers = new Map(); this.saying = new Map(); this.logged = new Set(); this.holes = []; this.t = LOOK_EVERY; } // holes: every hole line tagged H (holeLine), for the tests and the rig

  /** Query. The entries of the people whose place the structure is (mend.js householdOf: who live in the house, who work at the workshop or venue). */
  entriesOf(s) {
    const rt = this.work.rt;
    return rt.mender.householdOf(s).map(p => rt.avatars.entries.get(p.id)).filter(Boolean);
  }

  /**
   * Query. What keeps a villager from telling or hearing news of a hole now, in words, or null when they can: a body, awake, outdoors, not talking, not on another errand, no alarm. Age and work do not matter: a child or an old man who saw a hole can walk and say it (seen on the page: a witness too old to mend carried the news of a house for a whole day, and nobody said so).
   * @param {object} e - the entry @returns {string|null}
   * @example mends.tellWhy(entryOfAChildOutdoors) // null (a child can tell)
   * @example mends.tellWhy(entryAsleep) // "is asleep"
   */
  tellWhy(e, onTheTell = false) { // onTheTell: the question is asked of a witness whose own errand is the tell (so that errand does not count against him)
    const rt = this.work.rt, at = rt.avatars.placeAt(e, rt.timeOfDay());
    if (!e.mob) return "has no body yet (the player is not near enough)";
    if (e.chat) return "is talking";
    if (this.work.cooling(e.person.id)) return "is cooling off after a fault";
    if (!onTheTell && this.running.has(e.person.id)) return "is on another errand of the mend";
    if (at.doing === "is asleep") return "is asleep";
    if (at.hidden) return "is indoors";
    if (rt.avatars.alarmOf(e.town)) return "is under an alarm";
    return null;
  }

  /** Query. What keeps a villager from telling or hearing the news now: tellWhy, and for a person of working age also what keeps them from the mend (busyWhy: the work of the day, an errand of the trade); a child or an old man is held by tellWhy only. @example mends.talkWhy(entryOfAChildOutdoors, false) // null */
  talkWhy(e, own = false) { return this.tellWhy(e) ?? (ofWorkingAge(e.person) ? this.busyWhy(e, own) : null); }

  /** Query. What keeps a villager from taking up a mend now, in words ("is at work"), or null when they can: a body to walk, awake, outdoors, of working age, not talking, no alarm, and the day does not have them working. */
  busyWhy(e, own = false) { // own: the hole is in the person's own workshop, so mending it IS his work (main's ruling, not approved by the owner): the day's work task and the clock do not hold him
    const rt = this.work.rt, at = rt.avatars.placeAt(e, rt.timeOfDay());
    if (!e.mob) return "has no body yet (the player is not near enough)";
    if (e.chat) return "is talking";
    if (this.work.cooling(e.person.id)) return "is cooling off after a fault";
    if (this.running.has(e.person.id)) return "is on another errand of the mend";
    if (!ofWorkingAge(e.person)) return "is too young or too old to mend";
    if (at.doing === "is asleep") return "is asleep";
    if (at.hidden) return "is indoors";
    if (rt.avatars.alarmOf(e.town)) return "is under an alarm";
    if (own) return this.work.trades.states.get(e.person.id)?.errand ? "is on an errand of his trade" : null; // one body, one errand: a trade errand under way is finished first
    const task = e.day?.tasks[e.day.i];
    if (task?.duty === "mend") return null; // the day sent him to the hole of his own house (mendduty.js): mending it is what his day has him doing now
    return workingNow(e, rt.timeOfDay(), rt.avatars.emergent) ? "is at work" : null;
  }

  /** Query. Whether a villager can take up a mend now (busyWhy is null). */
  free(e, own = false) { return this.busyWhy(e, own) === null; }

  /** Command. One frame: errands under way go on (a finished one closes its hole, a refused one is said), and once a second the houses with holes are looked at. @param {number} dt */
  update(dt) {
    const rt = this.work.rt;
    if (!rt.mender) return;
    this.work.guardEach("mend", this.running, (id, run) => this.follow(id, run, dt)); // a run that throws ends alone (actorwork.js guardEach)
    for (const [id, left] of this.saying) { // the refusal on a person's card goes after a while; the house card and the town log keep it
      if (this.running.has(id) || left <= dt) { this.saying.delete(id); if (!this.running.has(id)) rt.avatars.notes?.delete(id); } else this.saying.set(id, left - dt);
    }
    if ((this.t -= dt) > 0) return;
    this.t = LOOK_EVERY;
    for (const s of rt.mender.structs.values()) if (s.holes.size && rt.mender.householdOf(s).length) this.work.guard(`mend look at ${placeWords(s)}`, () => this.look(s), error => { s.mendWait = `cannot look at the holes: ${error.message}`; }); // a house whose look throws says so on its card and is looked at again next time (reported once)
  }

  /** Command. A house with holes: a witness who is of the household makes it known; one who is not walks to a household member to tell; a member who knows takes up a mend. */
  look(s) {
    const entries = this.entriesOf(s), w = s.witness, rt = this.work.rt;
    if (w && !this.running.has(w.id)) {
      const e = rt.avatars.entries.get(w.id);
      if (entries.some(m => m.person.id === w.id) && (!e || ofWorkingAge(e.person))) this.learn(s, w.cells); // a member who can mend knows at once
      else if (e) { // telling needs only a body about, awake and outdoors (tellWhy): age and work do not matter, and when it cannot be done the card says why; a member who cannot mend (a child, an elder) walks to one who can (listeners)
        const held = this.talkWhy(e, ownWork(s)), to = this.listeners(s, e)[0] ?? null; // the nearest member he can reach: a body about, awake, outdoors (whatever their work: they hear it and mend when free); none: he waits at the door
        if (!held) this.startTell(s, e, to);
        else if (!s.mendWhy) s.mendWait = `${w.name} has seen the hole in ${placeWords(s)} and ${held}`;
      }
    }
    const members = entries.map(e => ({e, id: e.person.id, able: ofWorkingAge(e.person), x: e.mob?.body.x ?? 0, z: e.mob?.body.z ?? 0, free: this.free(e, ownWork(s)), knows: [...s.told].some(k => s.holes.has(k))}));
    for (const hole of itemOps(rt.mender.openOrder(s))) { // one item per block or per door or bed: the other parts of a construct are filled by placing it
      const k = cellKey(...hole.slice(0, 3));
      if ([...this.running.values()].some(r => r.k === k) || this.waiting(k)) continue;
      const m = pickMender(members, {x: hole[0], z: hole[2]});
      if (!m) { // nobody takes it up now: the house or workshop card says who is waited for and why (a watcher sees why nothing happens)
        const waits = waitedFor(members, {x: hole[0], z: hole[2]});
        if (waits && !s.mendWhy) s.mendWait = `${waits.e.person.name} knows of the hole in ${placeWords(s)} and ${this.busyWhy(waits.e, ownWork(s))}`;
        break;
      }
      s.mendWait = null;
      this.startMend(s, m.e, hole); m.free = false;
    }
  }

  /**
   * Command. Whether a refused hole waits: until its retry time (tomorrow), or, when the refusal sent a person to buy the block, until that errand is done with something bought (the good is home in the crate: the retry is now, the failure is forgotten).
   * @param {string} k - the hole's cell key @returns {boolean}
   */
  waiting(k) {
    const rt = this.work.rt, buyer = this.buyers.get(k), errand = buyer === undefined ? undefined : rt.shop?.errandOf(buyer);
    if (errand?.state === "done" && errand.bought > 0) { this.buyers.delete(k); this.failed.delete(k); return false; }
    return rt.clock < (this.failed.get(k)?.retryAt ?? 0);
  }

  /** Query. The entries a witness can tell, nearest first (tellTargets: a member who cannot mend tells only one who can). @param {object} s @param {object} witness - the entry @returns {object[]} */
  listeners(s, witness) {
    const entries = this.entriesOf(s), id = witness.person.id;
    const people = entries.map(m => ({id: m.person.id, able: ofWorkingAge(m.person), reachable: !this.tellWhy(m), entry: m}));
    return tellTargets(people, {id, member: entries.some(m => m.person.id === id), able: ofWorkingAge(witness.person)}).map(m => m.entry).sort((a, b) => dist(witness, a) - dist(witness, b));
  }

  /** Command. The household knows these holes now (a member saw them, or was told). @param {object} s @param {Set<string>} cells */
  learn(s, cells) { s.mendWait = null; for (const k of cells) if (s.holes.has(k)) s.told.add(k); this.work.rt.avatars.notes?.delete(s.witness?.id); s.witness = null; }

  /**
   * Command. A witness who is not of the household walks to the nearest member who is about and tells them; with no member out of doors he walks to the door of the house and tells whoever comes home first (doorSteps).
   * Mutates `running`.
   * @param {object} s @param {object} witness - the entry @param {object|null} member - the entry of the member to chase, or null: wait at the door
   */
  startTell(s, witness, member) {
    const actor = this.work.actorOfPerson(witness), world = this.work.rt.g.world, cells = s.witness.cells, id = witness.person.id;
    const steps = member ? [nearMobStep(world, member.mob, () => TALK_RANGE), tellStep(member)] : this.doorSteps(s, witness);
    this.running.set(id, {errand: new Errand(actor, steps, bodyWalker(witness)), e: witness, s, k: null, tell: {cells}});
    this.work.rt.avatars.notes?.set(id, member ? `is walking to ${member.person.name} to say what they saw` : `is walking to the door of ${placeWords(s)} to tell whoever comes home`);
  }

  /**
   * Command-free (reads the world; the steps run later). The steps of a witness who finds nobody of the household out of doors: the walk to the cell in front of the house's door, then a wait that looks every
   * DOOR_LOOK_SECONDS for a member who is about within TALK_RANGE of him (the first one home) and tells them; the wait ends in a refusal in words when the witness may no longer stand there (night, an alarm, a talk).
   * @param {object} s @param {object} witness - the entry @returns {Array} errand steps
   */
  doorSteps(s, witness) {
    const lot = s.pair.lot, {out} = doorOf(lot), spot = {x: out[0] + 0.5, y: levelOf(lot) + 1, z: out[1] + 0.5}, place = placeWords(s);
    const wait = () => ({label: `wait at the door of ${place} for someone to come home`, steps: () => {
      const about = this.listeners(s, witness)[0]; // a member who has come out of doors: the nearest is told, at the door or on the way
      if (about) return dist(witness, about) <= TALK_RANGE ? [tellStep(about)] : [nearMobStep(this.work.rt.g.world, about.mob, () => TALK_RANGE), tellStep(about)];
      const why = this.tellWhy(witness, true);
      if (why) throw new ActorRefusal(`gave up waiting at the door of ${place}: ${why}`);
      return [{label: "look for someone coming home", job: () => ({verb: "wait", seconds: DOOR_LOOK_SECONDS, finish: () => ({})})}, wait()];
    }});
    return [{label: `walk to the door of ${place}`, walk: () => spot}, wait()];
  }

  /** Command. A household member goes to mend one hole. Mutates `running`. @param {object} s @param {object} e - entry @param {number[]} hole - [x, y, z, id] */
  startMend(s, e, hole) {
    const rt = this.work.rt, actor = this.work.actorOfPerson(e), [x, y, z, id] = hole, cell = {x, y, z}, key = itemKeyOfBlock(id);
    if (!key) { this.failed.set(cellKey(x, y, z), {retryAt: Math.floor(rt.clock) + 1, stands: new Set()}); this.say(s, e, cellKey(x, y, z), `no item makes ${blocks[id].name}`); return; }
    const standOf = a => this.standFor(s, e, a, hole), use = {key, id}; // use: the block really set; the removed block unless a fitting one stands in for it (materialSteps)
    const steps = [ // first the walk to look at the hole (a watcher sees who goes), then the block is got (or the lack said, AT the hole), then the walk to the setting stand and the set
      {label: "walk to look at the hole", walk: standOf},
      {label: `get ${key}`, steps: a => this.materialSteps(a, s, cell, use, e)},
      {label: `walk to where ${key} can be set`, walk: standOf},
      {label: `set ${key}`, job: a => a.placeJob(cell, use.key, {id: use.id})},
    ];
    this.running.set(e.person.id, {errand: new Errand(actor, steps, bodyWalker(e)), e, s, k: cellKey(x, y, z), hole, key, use});
    rt.avatars.notes?.set(e.person.id, noteOf("walk to look at the hole", key, placeWords(s)));
  }

  /** Query. The feet position from where the actor's own placeJob would set the block (crew.js spotFor with refusalAt as the judge), or a refusal in words (no place within reach: the block needs scaffolding). */
  standFor(s, e, a, hole) {
    const crews = this.work.rt.sitecrews, probe = {mob: e.mob}, laid = new Map(), tried = this.failed.get(cellKey(...hole.slice(0, 3)))?.stands ?? new Set();
    const {spot, why} = crews.spotFor({townId: s.planTown.id}, hole, a.body, new Set(), laid, st => tried.has(standKey(st)) ? "the stands that were tried did not let the block be set" : crews.refusalAt(probe, st, hole, laid));
    if (!spot) throw new ActorRefusal(why ?? "no place to stand within reach");
    this.running.get(e.person.id).stand = standKey(spot);
    return {x: spot.at[0], y: spot.y, z: spot.at[1]};
  }

  /**
   * Command. A mend was refused: a refusal at the setting (the stand was judged fine but the block could not be set from where the body came to rest) is tried again soon from another stand;
   * any other (no block to be had, no place to stand at all) waits for tomorrow, and the stands tried are forgotten.
   */
  fail(run, label) {
    const rt = this.work.rt, old = this.failed.get(run.k), setting = label.startsWith("set ") && run.stand;
    this.failed.set(run.k, setting ? {retryAt: rt.clock + RETRY_DAYS, stands: new Set([...(old?.stands ?? []), run.stand])} : {retryAt: Math.floor(rt.clock) + 1, stands: new Set()});
  }

  /**
   * Command. The steps that put one block of `key` into the actor's hand-held pack: nothing when the pack has one; else the drop lying near (walk onto it, pick up); else a crate of the house that holds
   * one (walk, take); else a hand recipe made from what the crates hold (take, craft). A refusal says what is missing.
   */
  materialSteps(a, s, cell, use, e) {
    const key = use.key;
    if (a.count(key) > 0) return [];
    const work = this.work, rt = work.rt, drop = dropOf(rt.g.drops?.list ?? [], ITEM[key], cell, SIGHT_RANGE);
    if (drop) return [...work.nextToDrop(drop, [cell]), {label: `pick up the ${key}`, job: pickUp}]; // from beside the hole, never from inside it
    const crates = this.sourcesOf(s, e), have = (c, spec) => a.countAt(c, spec); // countAt: what he may take
    this.placeCrates(s, e, crates); // the desk must know each crate before the take (an unregistered crate has no place: the take throws)
    const holder = spec => crates.find(c => have(c, spec) > 0);
    const own = holder(key);
    if (own) return [...work.near(own, [cell]), {label: `take ${key}`, job: b => b.takeJob(own, key, 1)}];
    const fit = this.fittingFor(s, use).find(k => a.count(k) > 0 || holder(k)); // another block that looks right (fittingKeys), owned: set that one instead, and say so (the note names what was lacking)
    if (fit) { Object.assign(use, {key: fit, id: ID[fit]}); return a.count(fit) > 0 ? [] : [...work.near(holder(fit), [cell]), {label: `take ${fit}`, job: b => b.takeJob(holder(fit), fit, 1)}]; }
    const hands = recipes.filter(r => r.station === "hand"), recipe = hands.find(r => r.out === key);
    const where = s.pair.name === "house" ? placeWords(s) : `${placeWords(s)} or the house they live in`, none = `no ${key}: none lies near the hole, ${crates.length ? `no crate of ${where} holds one` : `${where} has no crate`}`;
    if (!recipe && recipes.some(r => r.out === key)) return this.chainSteps(a, s, cell, e, key, {crates, have, none, where}); // no hand recipe, but the player's recipes make it (a stone wall: bricks at a bench)
    if (!recipe) throw new ActorRefusal(`${none}, and it cannot be made by hand${this.buy(e, key, cell, 1, this.holeLine(s, e, key, 1, null))}`);
    const {fetch, prepare, short} = planFetch(recipe, 1, spec => a.count(spec), spec => crates.reduce((n, c) => n + have(c, spec), 0), hands);
    if (short.length) throw new ActorRefusal(`${none}, and to make one by hand the crates lack ${lackText(short)}${this.buy(e, key, cell, 1, this.holeLine(s, e, key, 1, null))}`);
    const hole = this.holeLine(s, e, key, 1, (prepare.reduce((n, [, crafts]) => n + crafts, 0) + 1) * CRAFT_SECONDS); // the by-hand time is the crafts at the base craft time (skill is not counted)
    if (hole?.buy) throw new ActorRefusal(`${none}, and buying is worth more than making it by hand${this.buy(e, key, cell, 1, hole)}`);
    return [...fetch.flatMap(([spec, n]) => { const c = holder(spec); return [...work.near(c, [cell]), {label: `take ${n} ${spec}`, job: b => b.takeJob(c, spec, n)}]; }),
      ...prepare.flatMap(([out, crafts]) => Array.from({length: crafts}, () => ({label: `make ${out} by hand`, job: b => b.craftJob(hands.find(r => r.out === out))}))),
      {label: `make ${key} by hand${hole ? ` (${hole.words})` : ""}`, job: b => b.craftJob(recipe)}];
  }

  /**
   * Command. The steps that make one block of `key` by the player's own recipes when no hand recipe does (a stone wall: 3 stone brick at a bench; a stone brick: 4 stone at a bench; a stone: 2 rubble by hand): what the pack and the
   * crates hold is taken, the body walks to the station of the place and crafts each step of the chain (craftplan.js). It refuses in words when a station the chain needs is not in the place ("needs a workbench that the house does not
   * have": the household cannot make it, and nobody is sent to buy what could not be made up) or when a raw input is short (the household buys it: the quarrier's stone).
   * @param {object} a - the actor @param {object} s @param {{x: number, y: number, z: number}} cell - the hole @param {object} e @param {string} key
   * @param {{crates: object[], have: Function, none: string, where: string}} o - the crates of the place, how many of a spec a crate holds, the words that say none lies near, and the place in words
   * @returns {Array} errand steps
   */
  chainSteps(a, s, cell, e, key, {crates, have, none, where}) {
    const work = this.work, plan = craftPlan(key, 1, recipes, spec => a.count(spec) + crates.reduce((n, c) => n + have(c, spec), 0));
    const station = Object.fromEntries(plan.stations.map(kind => [kind, this.stationOf(s, kind)])), missing = plan.stations.find(kind => !station[kind]);
    if (missing) throw new ActorRefusal(`${none}, and the player's recipe for it needs a ${STATION_WORDS[missing] ?? missing} that ${where} does not have`);
    if (plan.short.length) throw new ActorRefusal(`${none}, and to make one the crates lack ${lackText(plan.short)}${this.buy(e, plan.short[0][0], cell, plan.short[0][1], this.holeLine(s, e, plan.short[0][0], plan.short[0][1], null))}`);
    const hole = this.holeLine(s, e, key, 1, plan.crafts.reduce((n, {times}) => n + times, 0) * CRAFT_SECONDS); // the by-hand time is the crafts at the base craft time (the walks to the bench are not counted)
    if (hole?.buy) throw new ActorRefusal(`${none}, and buying is worth more than making it${this.buy(e, key, cell, 1, hole)}`);
    const takes = plan.take.flatMap(([spec, n]) => { let left = n - a.count(spec); return crates.flatMap(c => { const got = Math.min(Math.max(left, 0), have(c, spec)); left -= got; return got > 0 ? [...work.near(c, [cell]), {label: `take ${got} ${spec}`, job: b => b.takeJob(c, spec, got)}] : []; }); });
    const crafts = plan.crafts.flatMap(({recipe, times}) => [...(recipe.station === "hand" ? [] : work.near(station[recipe.station], [cell])), ...Array.from({length: times}, () => ({label: `make ${recipe.out}${recipe.station === "hand" ? " by hand" : ` at the ${STATION_WORDS[recipe.station] ?? recipe.station}`}`, job: b => b.craftJob(recipe)}))]);
    return [...takes, ...crafts];
  }

  /** Query. A block of the place that is a station of a kind (blocks.js `station`: the workbench is "bench"), inside its lot and eaves like cratesOf, or null. @returns {{x: number, y: number, z: number}|null} */
  stationOf(s, kind) {
    const l = s.pair.lot, world = this.work.rt.g.world, ys = this.work.rt.mender.modelOf(s).map(b => b[1]), lo = Math.min(...ys), hi = Math.max(...ys);
    for (let x = l.x0 - EAVE; x <= l.x1 + EAVE; x++) for (let z = l.z0 - EAVE; z <= l.z1 + EAVE; z++) for (let y = lo; y <= hi; y++) if (blocks[world.getBlock(x, y, z)]?.station === kind) return {x, y, z};
    return null;
  }

  /**
   * Command (the words and the call are tested against a fake desk; a live walk to a real seller is untested). The last resort of a mend that has no block: the person buys one with their own coin (market9's errand, stallbuy.js ShopDesk: they walk to a stall or a seller's door that lists the good, pay the seller's ask, carry it
   * and put it in their house crate; the mend is tried again as soon as the errand is done, else the next day). Returns the words that end the refusal: what was done, or why nothing can be. Mutates the shop desk's errands.
   * @param {object} e - the entry of the person @param {string} key - the item that is lacking @returns {string} words starting with "; "
   */
  buy(e, key, cell, units = 1, hole = null) {
    const rt = this.work.rt, name = e.person.name, good = goodOfItem(key), shop = rt.shop;
    if (!rt.shoppingOn) return `; nobody can be bought from here (this world has no shops: stallbuy.js needs the v9 shop and pack commands)`;
    if (!good) return `; no good of the town stands for ${key.replace(/_/g, " ")}, so it cannot be bought`;
    const said = shop.said.findLast(w => w.startsWith(name));
    if (cell) this.buyers.set(cellKey(cell.x, cell.y, cell.z), e.person.id); // the hole waits for this person's errand: look tries the mend again when the good is home (not at the next day)
    if (shop.activeErrand(e.person.id)) return `; ${name} is already buying ${shop.activeErrand(e.person.id).good}${said ? " (" + said + ")" : ""}`;
    shop.errand(e.person.id, good, units, hole && {bid: hole.bid, words: hole.words});
    return `; ${name} goes to buy ${good} with their own coin (the mend is tried again when it is brought home, or tomorrow)${hole ? ` [${hole.words}]` : ""}`;
  }

  /**
   * Command (appends the line to `holes`; reads the stalls and bodies; holebuy.js has the ruling). The hole line of a purchase of `units` of `key` for a hole of house `s`, or null with mendUpkeep off. v = (hand hours - trip hours) x his pay an hour (null when
   * he cannot make it by hand: handSeconds null); the bid a unit = min(v, his coin - the household's food reserve) / units; he buys first iff an open stall lists the good in stock at or below the bid of the trip to its keeper (door sellers
   * list no price: not counted, not approved by the owner). Stalls are all that is asked: the trip is there and back at ROUND_WALK_SPEED plus DEAL_SECONDS.
   * @param {object} s the house struct @param {object} e the buyer's entry @param {string} key the item @param {number} units @param {number|null} handSeconds seconds to make it by hand, or null when he cannot
   * @returns {{words: string, bid: number, buy: boolean, v: number|null}|null}
   */
  holeLine(s, e, key, units, handSeconds) {
    if (!FAR.v9.mendUpkeep) return null;
    const rt = this.work.rt, good = goodOfItem(key), day = rt.g.ages.daySeconds, at = e.mob.body, coin = e.person.income.coin, hourPay = e.person.payHour ?? 0;
    const stalls = rt.shop.stallsIn(e.town.id, e), meal = cheapestMeal(stalls), reserve = foodReserve(rt.mender.householdOf(s).length, meal ? meal.ask / mealsPerUnit(meal.good) : 0);
    const handHours = handSeconds === null ? null : hoursOf(handSeconds, day);
    const line = tripHours => { const v = handHours === null ? null : holeValue(handHours, tripHours, hourPay); return {v, tripHours, bid: holeBid(v ?? Infinity, coin, reserve) / units}; };
    const offers = stalls.filter(x => x.good === good && x.stock >= units).map(x => { const keeper = rt.avatars.entries.get(x.id).mob.body; return {ask: x.ask, ...line(hoursOf(2 * Math.hypot(keeper.x - at.x, keeper.z - at.z) / ROUND_WALK_SPEED + DEAL_SECONDS, day))}; });
    const chosen = buyOffer(offers), shown = chosen ?? offers.sort((a, b) => a.ask - b.ask)[0] ?? {...line(0), ask: null};
    const out = {key, handHours, tripHours: shown.tripHours, hourPay, v: shown.v, coin, reserve, bid: shown.bid * units, ask: shown.ask, buy: !!chosen};
    const made = {person: e.person.id, key, units, day: rt.state?.snap?.day ?? 0, ...out, words: holeWords(out)};
    this.holes.push(made);
    return {words: made.words, bid: shown.bid, buy: !!chosen, v: shown.v};
  }

  /**
   * Command. Tells the pack desk (packdesk.js) where the crates a mender may take from are for the sim, BEFORE the take (an unregistered crate has no place: a take of a sim good throws "a pack gain needs a place the sim knows"; seen by mind8, person 350 +1 wood).
   * A house's crates (and the crates of the house a worker lives in) are the household's: registered with the household head as owner AND household, so a member takes from it as the household's own store (no theft); the crates of a workshop or venue are SHARED by its workers
   * (registerSharedCrate: what a worker put in is theirs). A crate the desk already knows keeps its place. No-op for a world with no pack desk. Mutates the pack desk. Not approved by the owner: the household head owns the crate (the sim's only place for a household's goods is a person's store).
   * @param {object} s the struct (house, workshop or venue) @param {object} e the mender's entry @param {Array<{x: number, y: number, z: number}>} crates sourcesOf(s, e)
   * @example this.placeCrates(s, e, this.sourcesOf(s, e)) // the house crate at (5,40,5) is the store of head 7 for every member
   */
  placeCrates(s, e, crates) {
    const packs = this.work.rt.packs;
    if (!packs) return;
    const head = e.person.home?.head ?? e.person.id, shared = s.pair.name === "house" ? [] : this.cratesOf(s), same = (a, b) => a.x === b.x && a.y === b.y && a.z === b.z;
    for (const c of crates) {
      if (packs.knowsCrate(c)) continue;
      if (shared.some(x => same(x, c))) packs.registerSharedCrate(c); else packs.registerHouseCrate(c, head, head);
    }
  }

  /** Query (untested: the house crates of a worker are not exercised by a test yet). The crates a person may take a block from: the crates of the place (cratesOf), and for a workshop or venue also the crates of the house the person lives in (their own goods). @returns {Array<{x: number, y: number, z: number}>} */
  sourcesOf(s, e) {
    const mender = this.work.rt.mender, own = this.cratesOf(s);
    if (s.pair.name === "house") return own;
    const home = [...mender.structs.values()].find(h => h.kind === "lot" && h.pair.name === "house" && h.planTown.id === s.planTown.id && mender.householdOf(h).some(p => p.id === e.person.id));
    if (home) mender.modelOf(home);
    return home ? [...own, ...this.cratesOf(home)] : own;
  }

  /** Query. The fitting stand-ins for the block of `use` (mend: fittingKeys of what the building's model shows); only a plain plank or log block has any (a stair or slab would not be the same shape). */
  fittingFor(s, use) { return use.id === ID[use.key] ? fittingKeys(s.model.map(b => itemKeyOfBlock(b[3])).filter(Boolean), use.key) : []; }

  /** Query. The containers (crates, chests) inside the house's lot, with its eaves. @returns {Array<{x: number, y: number, z: number}>} */
  cratesOf(s) {
    const l = s.pair.lot, world = this.work.rt.g.world, out = [], ys = this.work.rt.mender.modelOf(s).map(b => b[1]), lo = Math.min(...ys), hi = Math.max(...ys);
    if (s.pair.name !== "house") { // a workshop or venue: only the crates that are its own (a block of its model, or the chest its builders set at the tool post), never the crate of a neighbour that stands within the eaves
      const store = l.kind.startsWith("workplace:") ? storeCell(l, s.pair.name) : null, own = s.model.filter(b => blocks[b[3]]?.container).map(b => ({x: b[0], y: b[1], z: b[2]}));
      return [...own, ...(store ? [store] : [])].filter((c, i, all) => blocks[world.getBlock(c.x, c.y, c.z)]?.container && all.findIndex(d => d.x === c.x && d.y === c.y && d.z === c.z) === i);
    }
    for (let x = l.x0 - EAVE; x <= l.x1 + EAVE; x++) for (let z = l.z0 - EAVE; z <= l.z1 + EAVE; z++) for (let y = lo; y <= hi; y++) if (blocks[world.getBlock(x, y, z)]?.container) out.push({x, y, z});
    return out;
  }

  /** Command. Follows one errand: ends it when it is over (mend: the hole closes; tell: the household knows; refusal: said, tried again tomorrow) or the creature is gone. */
  follow(id, run, dt) {
    const {errand, e, s} = run, rt = this.work.rt;
    if (!e.mob) { errand.walker.release(); errand.actor.job = null; this.running.delete(id); return; } // the player left: the body is gone; what the pack holds stays in the pack
    if (!errand.over) { errand.update(dt); if (!errand.over) { if (run.key && errand.now) rt.avatars.notes?.set(id, noteOf(errand.now, run.use.key, placeWords(s), run.use.key === run.key ? null : run.key)); return; } }
    this.running.delete(id); rt.avatars.notes?.delete(id);
    if (errand.failed) {
      if (run.k) this.fail(run, errand.failed.label);
      if (run.tell) this.sayTell(s, e, errand.failed.why); else this.say(s, e, run.k, errand.failed.why);
    } else if (run.tell) this.learn(s, run.tell.cells);
    else if (run.use && run.use.key !== run.key) rt.mender.place(s, run.hole, true); // a fitting stand-in was set: the world holds a block there, the hole is closed (the model block is not the one that stands)
    else for (const [, h] of [...s.holes]) if (rt.g.world.getBlock(h[0], h[1], h[2]) === h[3]) rt.mender.filled(h[0], h[1], h[2], h[3]);
    if (!errand.failed && run.k && !s.holes.has(run.k)) rt.events.push({kind: "mend", day: rt.state?.snap?.day ?? 0, town: s.planTown.id, actors: [e.person.id], text: `${e.person.name} mended the hole in ${placeWords(s)}`, body: true}); // the Towns panel (storydesk.js today) lists every event of the town: who put the block back
    if (!s.holes.size) s.mendWhy = s.mendWait = null; // a placed door or bed fills every cell of its own: whatever hole now holds its model block is closed
  }

  /**
   * Command. The news of a hole did not arrive (the witness could not be walked to the household): said on the house card as the wait (`s.mendWait`) and once in the town log (kind "stuck"); the witness is tried again by `look`.
   * @param {object} s @param {object} e - the witness's entry @param {string} why
   */
  sayTell(s, e, why) {
    const rt = this.work.rt, words = `${e.person.name} saw the hole in ${placeWords(s)} but could not tell the household: ${why}`;
    s.mendWait = words; // not a refusal of a mend: the news did not arrive; the witness is tried again (look)
    if (this.logged.has(words)) return;
    this.logged.add(words);
    rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: s.planTown.id, actors: [e.person.id], text: words, body: true});
  }

  /**
   * Command. A mend was refused (or a hole cannot even be started on): the reason is said where a watcher reads it. On the house (`s.mendWhy`, a line of its card: storydesk.js lotLines), on the person's card for
   * SAY_SECONDS (`saying`, the note that replaces what the day says they do), and as one line of the town log (`rt.events`, kind "stuck") the first time that person gives that reason for that hole.
   * @param {object} s @param {object} e - the entry of who said it @param {string|null} k - the hole's cell key @param {string} why
   */
  say(s, e, k, why) {
    const rt = this.work.rt, place = placeWords(s), words = mendWords(e.person.name, why, place), said = `${e.person.id}|${k}|${why}`;
    s.mendWhy = words;
    rt.avatars.notes?.set(e.person.id, refusalDoing(why, place)); this.saying.set(e.person.id, SAY_SECONDS);
    if (this.logged.has(said)) return;
    this.logged.add(said);
    rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: s.planTown.id, actors: [e.person.id], text: words, body: true});
  }
}
