/**
 * The click card of a resident: who they are, what they are doing right now and why, and where they are going, in plain words. The "now" is the schedule word the
 * resident's figure follows (schedule.js whereIn `doing`); the "why" is read from the sim's numbers for their town and trade (stock, price, what is being built) and, for
 * minds (v6 and later), their own goal and plan. A fact the sim does not hold for a person (what they carry in hand) is not shown. Wording invented, not approved by owner.
 *
 * Glossary: doing = the schedule word of what a resident is at ("works", "is selling at the stall"); destination = the `doing` of the place the resident is walking to;
 * card = the object personCard returns; label = the short text over a resident's head (labelOf).
 */
import {JOB_GOOD} from "./goods.js";
import {KIND_WORD} from "./towncard.js";
import {CHILD_AGE, RETIRED_AGE} from "./schedule.js";
import {MEAL_KINDS} from "./meals/choice.js";

/** Pure function. "a" or "an" before a word. @example an("smith") // "a smith"; an("owl keeper") // "an owl keeper" */
const an = word => `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}`;
/** Pure function. A coin amount. @example coin(1.5) // "1.50 coin"; coin(3) // "3 coin" */
const coin = v => (Number.isInteger(v) ? `${v} coin` : `${v.toFixed(2)} coin`);

/** Where a destination `doing` leads, for "heading to ...". Unlisted words read as the doing itself. */
const PLACE = {works: "work", "waits for a free place at work": "work", "is selling at the stall": "the market stall", "is at the market": "the market", "is eating at home": "home", "is heading home": "home",
  "is at home for the evening": "home", "is asleep": "bed", "sits on a bench": "a bench in the square", "is at school": "school", "is reading": "the library", "is playing": "the play ground",
  "plays at the hall": "the hall", "is out for the evening": "the hall", "reads the bounty board": "the bounty board", "stands watch": "the guard post", "sleeps outside": "its sleeping place"};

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
    "is selling at the stall": [good ? `sells ${good} at the market stall` : "keeps a market stall", good && store ? `${store}` : null],
    "is at the market": ["shops at the market", "the households buy what they need there"],
    "is eating at home": ["eats at home", MEAL_KINDS.table.why], "is having a picnic with workmates": ["has a picnic with the workmates", MEAL_KINDS.picnic.why], "is resting after the picnic": ["rests after the picnic", "the picnic is eaten and put away; the afternoon work starts when the leg does"], "is without a table": ["has no table to eat at", MEAL_KINDS.bare.why], "eats on the go": ["eats a bite on the go", MEAL_KINDS.hand.why], "has nothing to eat": ["goes hungry", MEAL_KINDS.hungry.why], "is heading home": ["walks home", null], "is at home for the evening": ["is at home", "the evening is for the household"],
    "is asleep": ["sleeps", null], "sleeps outside": ["sleeps outside", "there is no bed for them in town"], "sits on a bench": ["rests on a bench in the square", "too old for the day's work"],
    "is at school": ["is at school", "children learn before they work"], "is reading": ["reads at the library", null], "is playing": ["plays", "a child's day is play"],
    "plays at the hall": ["plays at the hall", `plays for ${town.name}`], "is out for the evening": ["is out for the evening", null],
    "reads the bounty board": ["reads the bounty board", "traders look for what the roads need"],
    "is away on the road": ["is away on the road", "a trip out of town"], "fights the fire": ["fights the fire", "everyone helps when a workshop burns"], "stands watch": ["stands watch", "the town is on alarm"],
    "is sheltering at home": ["shelters at home", "the town is on alarm"], "is walking": ["is walking", null],
  }[doing] ?? [doing, null];
  return {now: at[0], why: at[1], going: doing === "is walking" && dest ? PLACE[dest] ?? dest : null};
}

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
  const job = person.job === "idle" ? (person.age < CHILD_AGE ? "a child" : person.age >= RETIRED_AGE ? (former ? `retired ${former}` : "retired") : "without work") : an(person.job);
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
