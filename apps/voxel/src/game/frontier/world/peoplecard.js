/**
 * The click card of a resident: who they are, what they are doing right now and why, and where they are going, in plain words. The "now" is the schedule word the
 * resident's figure follows (schedule.js whereIn `doing`); the "why" is read from the sim's numbers for their town and trade (stock, price, what is being built) and, for
 * minds (v6 and later), their own goal and plan. A fact the sim does not hold for a person (what they carry in hand) is not shown. Wording invented, not approved by owner.
 *
 * Glossary: doing = the schedule word of what a resident is at ("works", "is selling at the stall"); destination = the `doing` of the place the resident is walking to;
 * card = the object personCard returns; label = the short text over a resident's head (labelOf).
 */
import {askWords} from "../v9/lots.js";
import {JOB_GOOD} from "./goods.js";
import {KIND_WORD} from "./towncard.js";
import {KID_AGE, RETIRED_AGE} from "./schedule.js";
import {MEAL_KINDS} from "./meals/choice.js";

/** Pure function. "a" or "an" before a word. @example an("smith") // "a smith"; an("owl keeper") // "an owl keeper" */
const an = word => `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}`;
/** Pure function. A coin amount. @example coin(1.5) // "1.50 coin"; coin(3) // "3 coin" */
const coin = v => (Number.isInteger(v) ? `${v} coin` : `${v.toFixed(2)} coin`);

/** Where a destination `doing` leads, for "heading to ...". Unlisted words read as the doing itself. */
const PLACE = {works: "work", "waits for a free place at work": "work", "is selling at the stall": "the market stall", "is at the market": "the market", "is eating at home": "home", "is heading home": "home",
  "is at home for the evening": "home", "is having a picnic with workmates": "the picnic", "is resting after the picnic": "the picnic", "is asleep": "bed", "sits on a bench": "a bench in the square", "is at school": "school", "is reading": "the library", "is playing": "the play ground",
  "plays at the hall": "the hall", "is out for the evening": "the hall", "reads the bounty board": "the bounty board", "stands watch": "the guard post", "sleeps outside": "its sleeping place"};

/**
 * Pure function. The place a destination word leads to, for "heading to ...": the PLACE table, "is at X" (a place's own word) gives X, "is buying/selling G from P" gives the stall of P. Any other word has no place: null, so the card says "is walking" and
 * never "heading to is at home." (playtest7, main's list: "Lina is walking, heading to is at home.").
 * @param {string} dest - the `doing` of the place being walked to @returns {string|null}
 * @example placeOfDoing("is selling at the stall") // "the market stall"
 * @example placeOfDoing("is at home") // "home"
 * @example placeOfDoing("is buying plank from Wim Yarrow") // "the stall of Wim Yarrow"
 * @example placeOfDoing("has no food at home; walks to Hana Reed's stall to buy bread") // "the stall of Hana Reed"
 * @example placeOfDoing("has no food at home; walks to Ivo Hale to buy fish") // "Ivo Hale"
 * @example placeOfDoing("plays ball with the other children") // null
 */
export function placeOfDoing(dest) {
  const at = /^is at (.+)$/.exec(dest), from = /^is (?:buying|selling) .+ from (.+)$/.exec(dest), unfed = /^has no food at home; walks to (.+?)(\'s stall)? to buy .+$/.exec(dest); // unfed: the words of day/unfed.js buyWords
  return PLACE[dest] ?? (at ? at[1] : from ? `the stall of ${from[1]}` : unfed ? (unfed[2] ? `the stall of ${unfed[1]}` : unfed[1]) : null);
}

/**
 * Pure function. What a resident is doing, why, and where they are going, from the schedule word and the town's numbers.
 *
 * @param {string} doing - schedule.js `doing` @param {{job: string, away?: boolean}} person
 * @param {{name: string, stock: object, price: object, buildings?: {underway?: string[]}}} town - snapshot town @param {string|null} [dest] - the `doing` of the place being walked to
 * @returns {{now: string, why: string|null, going: string|null}}
 * @example describeDoing("works", {job: "fisher"}, {name: "Swanstrand", stock: {fish: 40.2}, price: {fish: 1.5}}) // {now: "is fishing", why: "makes fish for Swanstrand: 40 in store at 1.50 coin", going: null}
 * @example describeDoing("is walking", {job: "baker"}, {name: "A", stock: {}, price: {}}, "is selling at the stall") // {now: "is walking", why: null, going: "the market stall"}
 */
export function describeDoing(doing, person, town, dest = null) {
  const good = JOB_GOOD[person.job], store = good && town.price[good] !== undefined ? `${Math.floor(town.stock[good])} in store at ${coin(town.price[good])}` : null;
  const making = good ? `makes ${good} for ${town.name}: ${store}` : null;
  const at = {
    works: {fisher: ["is fishing", making], farmer: ["works the fields", making], baker: ["is baking", making], woodcutter: ["is cutting wood", making], sawyer: ["is sawing planks", making], quarrier: ["is quarrying stone", making],
      miner: ["is mining", making], smith: ["is at the forge", making], papermaker: ["is making paper", making], pyrotechnist: ["is making fireworks", making], scribe: ["is writing", "writes books and records for the library"],
      guard: ["keeps watch", `keeps ${town.name} safe on its roads`], builder: ["is building", town.buildings?.underway?.length ? `${town.name} is building ${town.buildings.underway.slice(0, 2).join(" and ")}` : "waits for work to be posted"],
      trader: ["is trading", "carries goods between the towns for a profit"], musician: ["is playing music", `plays for ${town.name}`]}[person.job] ?? ["is at work", null],
    "rests at the landing": ["rests by the axe rail", `the wood ${town.name} makes is cut as fast as the sim makes it, so there is none to cut right now`],
    "rests at the pit": ["rests by the pick rack", `the ${person.job === "miner" ? "ore" : "stone"} ${town.name} makes is dug as fast as the sim makes it, so there is none to dig right now`],
    "rests by the tool rack": ["rests by the tool rack", `the field of ${town.name} has no work for the hoe, the scythe or the seed bag right now`],
    "waits for a free place at work": ["waits for a place at work", `the ${person.job} workshops of ${town.name} are full`],
    "is selling at the stall": [good ? `sells ${person.forSale?.good ?? good} at the market stall` : "keeps a market stall", person.forSale && town.price[person.forSale.good] !== undefined ? `has ${person.forSale.units} ${person.forSale.good} listed, ${askWords(town.price[person.forSale.good])} at the going price` : null], // what THEY have listed, never the town's stock (no town store)
    "is at the market": ["shops at the market", "the households buy what they need there"],
    "is eating at home": ["eats at home", MEAL_KINDS.table.why], "is having a picnic with workmates": ["has a picnic with the workmates", MEAL_KINDS.picnic.why], "is resting after the picnic": ["rests after the picnic", "the picnic is eaten and put away; the afternoon work starts when the leg does"], "is without a table": ["has no table to eat at", MEAL_KINDS.bare.why], "eats on the go": ["eats a bite on the go", MEAL_KINDS.hand.why], "has nothing to eat": ["goes hungry", MEAL_KINDS.hungry.why], "is heading home": ["walks home", null], "is at home for the evening": ["is at home", "the evening is for the household"],
    "is asleep": ["sleeps", null], "sleeps outside": ["sleeps outside", "there is no bed for them in town"], "sits on a bench": ["rests on a bench in the square", "too old for the day's work"],
    "is at school": ["is at school", "children learn before they work"], "is reading": ["reads at the library", null], "is playing": ["plays", "a child's day is play"],
    "plays at the hall": ["plays at the hall", `plays for ${town.name}`], "is out for the evening": ["is out for the evening", null],
    "reads the bounty board": ["reads the bounty board", "traders look for what the roads need"],
    "is away on the road": ["is away on the road", "a trip out of town"], "fights the fire": ["fights the fire", "everyone helps when a workshop burns"], "stands watch": ["stands watch", "the town is on alarm"],
    "is sheltering at home": ["shelters at home", "the town is on alarm"], "is walking": ["is walking", null],
    [HELD_UP]: [HELD_UP, "the body is not at its place and is not moving"], [NO_LIGHT]: [NO_LIGHT, "it is too dark where they stand, and nothing there gives light"],
  }[doing] ?? [doing, null];
  return {now: at[0], why: at[1], going: (doing === "is walking" || doing === HELD_UP) && dest ? placeOfDoing(dest) : null};
}

/** Blocks from the plan's spot within which a body counts as being at its place (bodies.js NEAR_ENOUGH, the same figure; not repeated here to keep this file free of the body layer). */
const AT_PLACE = 1.5;
/** The word of a body that is not at its place and does not move. Its reason (a door, a blocked way, a leg not started) is not known here, so the word says only what is seen. */
export const HELD_UP = "is held up on the way";
/** The plan's words of a leg's walk (schedule.js whereIn "home") and what a person standing at their place after it is doing (playtest7: "is heading home" for hours at the door; the leg's word is the walk, the standing person is at home). */
const ARRIVED_WORD = {"is heading home": "is at home", "was called home at dusk": "is at home"};
/** The plan's words of acts that a person is not yet doing while the body still walks to the seat or the bed. */
const STAYING_WORD = /^is (eating at home|asleep)/;
/** The plan's word of a person in bed: the card says it only of a body that is resting (laid in the bed). */
const ASLEEP_WORD = /^is asleep/;
/** The plan's words of a person who stands about at home: a body that moves is walking. */
const HOME_WORD = /^is at home/;
/** What a person with a midday pack does while the pack's plan has them standing (meals/pack.js phases): the plan's own word is "is walking", which is wrong for a person who stands. */
const PACK_STANDING = {set_pack: "is setting the pack down", put_pack: "is setting the pack down", pick_pack: "is picking the pack up", take_pack: "is taking the pack from the larder", put_pack_back: "is putting the pack back in the larder"};
/** The word of a person who has the pack in hand and waits for their start delay to run out before they set off. */
export const WAITS_TO_SET_OFF = "is waiting to set off";

/**
 * Pure function. The word of a pack plan's pose: its own word "is walking" only while the figure moves; standing, it says what the person does (the phase of the step: setting the pack down, picking it up) or that they wait to set off.
 * Any other word of a plan stays.
 * @param {string} doing - the plan's word @param {boolean} moving - the pose moves @param {string|null} phase - the step's pack phase (meals/pack.js), if any @returns {string}
 * @example standingWord("is walking", false, null) // "is waiting to set off"
 * @example standingWord("is walking", false, "set_pack") // "is setting the pack down"
 * @example standingWord("is walking", true, null) // "is walking"
 * @example standingWord("is eating at home", false, null) // "is eating at home"
 */
export const standingWord = (doing, moving, phase) => (doing !== "is walking" || moving ? doing : PACK_STANDING[phase] ?? WAITS_TO_SET_OFF);

/** The word of a body at its work place whose light fell under what it needs to work (bodies.js interrupt why "dark"): it stands there until the day sends it home. */
export const NO_LIGHT = "cannot see to work";

/** The word of a body that found no way to its spot (bodies.js stuckReason follows it): the day drops that walk at once (day/run.js), until then the card says why it stands. */
export const CANNOT_GET_THERE = "cannot get to its place";

/**
 * Pure function. The words for what the BODY is doing now, from the plan's word and where the body really is: a body that is not yet at the place the plan has it at is walking there (or held up on the way),
 * never "eating at home" or "works" while it stands somewhere else. The plan's own word stays when the body is at its place, when there is no body, or when the plan is already "is walking".
 * @param {string} doing - the plan's `doing` @param {{x: number, z: number}} plan - where the plan has them @param {{x: number, z: number, vx?: number, vz?: number, moving?: boolean}|null} body - the real body (`moving` wins over the velocity when given)
 * @returns {{doing: string, dest: string|null}} dest = the plan's word, the place being walked to (null when the plan's word stays)
 * @example bodyDoing("is eating at home", {x: 0, z: 0}, {x: 30, z: 0, vx: 4.4, vz: 0}) // {doing: "is walking", dest: "is eating at home"}
 * @example bodyDoing("is eating at home", {x: 0, z: 0}, {x: 30, z: 0, vx: 0, vz: 0}) // {doing: "is held up on the way", dest: "is eating at home"}
 * @example bodyDoing("is eating at home", {x: 0, z: 0}, {x: 0.5, z: 0, vx: 0, vz: 0}) // {doing: "is eating at home", dest: null}
 * @example bodyDoing("is walking", {x: 0, z: 0, moving: true}, {x: 30, z: 0, moving: false}) // {doing: "is held up on the way", dest: null} (the plan walks, the body stands)
 * @example bodyDoing("is heading home", {x: 0, z: 0}, {x: 0.5, z: 0, moving: false}) // {doing: "is at home", dest: null} (the leg's word is the walk; standing at the door the person is at home)
 * @example bodyDoing("is eating at home", {x: 0, z: 0}, {x: 0.5, z: 0, moving: true}) // {doing: "is walking", dest: "is eating at home"} (still on the way to the seat)
 * @example bodyDoing("is at home for the evening", {x: 0, z: 0}, {x: 0.5, z: 0, moving: true}) // {doing: "is walking", dest: null} (a body that moves about at home walks)
 * @example bodyDoing("is asleep", {x: 0, z: 0}, {x: 0.5, z: 0, moving: false, resting: false}) // {doing: "is at home", dest: null} (by the bed, not laid in it)
 * @example bodyDoing("is asleep", {x: 0, z: 0}, {x: 0.5, z: 0, moving: false, resting: true}) // {doing: "is asleep", dest: null}
 */
export function bodyDoing(doing, plan, body) {
  if (!body) return {doing: ARRIVED_WORD[doing] ?? doing, dest: null}; // no creature: indoors (the aggregate's word, and a leg's walk word cannot be a walk)
  const moving = body.moving ?? Math.hypot(body.vx ?? 0, body.vz ?? 0) > 0; // the page gives the creature's body, which has a velocity and no `moving` flag
  if (doing === "is walking" && !moving) return {doing: HELD_UP, dest: null}; // the plan walks and the body does not (v9page: a farmer stood 305 s on one cell, the card said "is walking" the whole time)
  if (doing === "is walking" || doing === HELD_UP) return {doing, dest: null};
  if (Math.hypot(body.x - plan.x, body.z - plan.z) > AT_PLACE) return {doing: moving ? "is walking" : HELD_UP, dest: doing};
  if (moving && STAYING_WORD.test(doing)) return {doing: "is walking", dest: doing}; // at its place but on the move: on the way to the seat or the bed, not yet eating or asleep (a distance to the seat does not work: the body stands at the nearest free cell, up to AT_PLACE from the seat's spot, and 612 standing diners read "is walking")
  if (body.resting === false && ASLEEP_WORD.test(doing)) return {doing: "is at home", dest: null}; // the plan has them asleep and the body is not in the bed (bodies.js resting: snapped to it): standing by it or not yet laid down is not asleep (job 4, not approved by owner)
  if (moving && HOME_WORD.test(doing)) return {doing: "is walking", dest: null}; // a body that moves about is walking, not "at home" (main's ruling 12-30)
  return {doing: moving ? doing : ARRIVED_WORD[doing] ?? doing, dest: null};
}

/**
 * Pure function. The words a body's creature carries this frame (what the card and the name tag read): the plan's word as bodyDoing says it, except where something else sets the words: a scene (raid, festival), a crew's figure (`rig`: its
 * choreography stands off the plan's spot) and an errand (its own `doing`) keep the plan's word.
 * A body whose work is cut by the dark says so (NO_LIGHT), whatever the plan's word.
 * @param {{doing: string, x: number, z: number, scene?: object, rig?: object}} w - the plan's intent @param {{x: number, z: number, moving: boolean}} body - where the body is now @param {boolean} errand - an errand (entry.goTo) owns the body @param {{why: string}|null} [interrupt] - the body's interrupt (bodies.js step result) @param {string|null} [stuckReason] - why the body found no way to the spot (bodies.js step result)
 * @returns {string}
 * @example wordsOfBody({doing: "works", x: 0, z: 0, rig: {}}, {x: 0, z: 0, moving: false}, false, {why: "dark"}) // "cannot see to work"
 * @example wordsOfBody({doing: "is eating at home", x: 0, z: 0}, {x: 40, z: 0, moving: true}, false) // "is walking"
 * @example wordsOfBody({doing: "is eating at home", x: 0, z: 0}, {x: 0.5, z: 0, moving: false}, false) // "is eating at home"
 * @example wordsOfBody({doing: "works", x: 0, z: 0, rig: {}}, {x: 9, z: 0, moving: false}, false) // "works" (the crew's figure)
 * @example wordsOfBody({doing: "is selling at the stall", x: 9, z: 9}, {x: 9, z: 7, moving: false}, false, null, "the spot is inside stone brick") // "cannot get to its place: the spot is inside stone brick"
 */
export const wordsOfBody = (w, body, errand, interrupt = null, stuckReason = null) => (interrupt?.why === "dark" ? NO_LIGHT : w.scene || w.rig || errand ? w.doing : stuckReason ? `${CANNOT_GET_THERE}: ${stuckReason}` : bodyDoing(w.doing, w, body).doing);

/**
 * Pure function. The trade a retired person left: the "from" of the last job_change of theirs, when it was a change to idle. Null when they never worked at a trade the log knows of.
 * @param {Array<{kind: string, actors: number[], data: {from: string, to: string}}>} events - the sim's log, oldest first @param {number} id
 * @returns {string|null}
 * @example formerTrade([{kind: "job_change", actors: [4], data: {from: "smith", to: "idle"}}], 4) // "smith"
 * @example formerTrade([{kind: "job_change", actors: [4], data: {from: "idle", to: "baker"}}], 4) // null
 */
export function formerTrade(events, id) {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.kind === "job_change" && e.actors.includes(id)) return e.data.to === "idle" && e.data.from !== "idle" ? e.data.from : null;
  }
  return null;
}

/**
 * Pure function. The card of a resident for the click.
 *
 * @param {object} person - sim.people entry (id, name, job, age, away, hunger?, fear?, mind?, income?) @param {object} town - snapshot town
 * @param {string} doing - schedule word now @param {string|null} dest - destination `doing` when walking @param {string|null} [note] - the why of an occasion (where the town gathers), when there is one @param {string|null} [former] - the trade a retired person left (formerTrade)
 * @returns {{id: number, name: string, who: string, now: string, why: string|null, going: string|null, facts: string[]}}
 * @example personCard({id: 2, name: "Old Fry", job: "idle", age: 80}, {name: "Coldfield", stock: {}, price: {}}, "rests", null, null, "smith").who // "Old Fry, 80, retired smith of Coldfield"
 * @example personCard({id: 1, name: "Ann Fry", job: "smith", age: 34}, {name: "Coldfield", stock: {tools: 5}, price: {tools: 4}}, "works", null).who // "Ann Fry, 34, a smith of Coldfield"
 */
export function personCard(person, town, doing, dest, note = null, former = null) {
  const d = describeDoing(doing, person, town, dest), m = person.mind, facts = [];
  if (note) d.why = note; // an occasion says where the town gathers and why (life.js buildEvening)
  if (m?.goal) facts.push(`Wants ${m.goal.text}.`);
  if (m?.plan) facts.push(`Plans: ${m.plan.kind}.`);
  if (person.hunger >= HUNGRY) facts.push("Is hungry.");
  if (person.fear >= AFRAID) facts.push("Is afraid of the roads.");
  if (person.income) facts.push(`Has ${coin(person.income.coin)} on them.`);
  const job = person.job === "idle" ? (person.age < KID_AGE ? "a child" : person.age >= RETIRED_AGE ? (former ? `retired ${former}` : "retired") : "without work") : an(person.job);
  return {id: person.id, name: person.name, who: `${person.name}, ${person.age}, ${job} of ${town.name}`, now: d.now, why: d.why, going: d.going, facts};
}
/** Hunger and fear (0..1 in the sim's people records) from which a card says so. */
const HUNGRY = 0.5, AFRAID = 0.5;

/**
 * Pure function. The short label over a resident's head: a job letter pair and a few words of what they do.
 * @param {{job: string}} person @param {string} doing @returns {{job: string, text: string}}
 * @example labelOf({job: "smith"}, "works") // {job: "smith", text: "at the forge"}
 * @example labelOf({job: "farmer"}, "is walking") // {job: "farmer", text: "walking"}
 */
export function labelOf(person, doing) {
  const now = describeDoing(doing, person, {name: "", stock: {}, price: {}}).now.replace(/^is /, "");
  return {job: person.job, text: now};
}

/** The adjective of a job for the label's job chip; falls back to the job name. @example chipWord("fisher") // "fishing" */
export const chipWord = job => KIND_WORD[job] ?? job;
