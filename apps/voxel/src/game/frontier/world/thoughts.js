/**
 * What a resident of the Frontier says about themselves, built only from that person's own stored state (the sim's people() view and the events they took part in): what they do and
 * are doing now, who they live with and lost, what they want and how far they are, what happened to them lately (a death, a birth, a robbery, hunger, a debt, a trade, a move), what
 * they believe about the pay of other trades and who told them, and their temperament (v7 traits). Nothing is drawn at random and no phrase is there to fill space: a person with
 * the same state says the same words, and a different state, or a different temperament in the same state, says different ones. Every wording, weight and threshold here is
 * invented, not approved by owner.
 *
 * Glossary: clause = one first-person sentence about one part of a person's state, with a weight (how much it presses on them); lead = the heaviest clause; ground = the quiet
 * sentence after it (family, else work); stance = how a temperament colours a clause (bold, wary, greedy, generous, social, solitary, plain); lives = the last events each person
 * took part in, kept by person id (see addLives); ctx = {town, snap, events, jobGood, lives, doing} (snapshot town, snapshot, event log, job -> good, lives, schedule word).
 */
import {JOB_GOOD} from "./goods.js";
import {townOf} from "./townof.js";
import {priceRatios, DEAR, CHEAP} from "./diagnose.js";
import {KID_AGE, RETIRED_AGE} from "./schedule.js";
export {addLives, LIVES_KEEP} from "./lives.js";

/** Years a death in the family, a robbery or a debt still weighs most; a newborn is a birth for the first year; hunger weighs while it is felt (hunger 0..1 from the sim). */
const BEREAVED_YEARS = 3, ROBBED_YEARS = 2, STORY_YEARS = 3, HUNGRY_NOW = 0.25;
/** Weight of a fear of the roads: a base that every frightened-of-something person has, plus the sim's own fear level of the person (0..1) times a scale, so only a truly afraid person leads with it. */
const FEAR_BASE = 30, FEAR_SCALE = 60;
/** Trait distance from the middle (0.5) at which a temperament shows; below it the person is plain. */
const STANCE_MIN = 0.15;
/** Clause weights: the heaviest becomes the lead. Deaths first, then hunger, robbery, debt, a birth, then what is chronic. */
const W = {spouseDied: 100, childDied: 95, hungry: 90, robbed: 80, debt: 75, parentDied: 70, newborn: 65, story: 55, plan: 42, goal: 40, belief: 35, idleAdult: 34, child: 60};
/** Days of weight the story clause loses per year it is old (so a fresh event beats an old one). */
const STORY_FADE = 5;
/** Events of a working life that do not change it (a sale, a concert, a delivery, a lesson from a book): they weigh less than a goal. Events that took many people at once (a fire) are told as the town's, and weigh as little. */
const ROUTINE_KINDS = ["caravan_arrived", "performance", "bounty_filled", "skill_milestone", "hired", "book_read_gain", "book_written", "trader_scouts"], ROUTINE_WEIGHT = 38, COMMUNAL_ACTORS = 4;
/** Clauses that weigh within this much of the heaviest are said too (a person with two things on their mind says both); lighter ones stay unsaid. */
const CLAUSE_SPREAD = 10;

/** What a person is doing, as they would say it (schedule.js doing words). */
const NOW = {
  "is asleep": "I was asleep", "sleeps outside": "I slept out in the cold", "is eating at home": "I am at my meal", "is having a picnic with workmates": "I am at my picnic", "is resting after the picnic": "I am resting after my picnic", "is selling at the stall": "I am at my stall", "is at the market": "I am at the market",
  "is playing": "I am at play", "is at school": "I am at my lessons", "is reading": "I am reading", "sits on a bench": "I am resting on a bench", "plays at the hall": "I am playing at the hall",
  "reads the bounty board": "I am reading the bounty board", "is out for the evening": "I am out for the evening", "is at home for the evening": "I am at home for the evening", "is heading home": "I am on my way home",
  "stands watch": "I am on watch", "fights the fire": "I am fighting the fire", "is sheltering at home": "I am sheltering at home", "is out and about": "I am out and about",
  "waits for a free place at work": "I am waiting for a place at work", "is walking": "I am walking", "is away on the road": "I am on the road",
};
/** What a person at work handles, by job. */
const WORK_OF = {farmer: "the field", fisher: "my nets", baker: "the oven", woodcutter: "my axe", sawyer: "the saw", quarrier: "the quarry face", miner: "the ore", smith: "the forge", papermaker: "the paper vats",
  pyrotechnist: "my powders", scribe: "my desk", builder: "the building", trader: "my wares", guard: "my post", musician: "my instrument"};
/** Words for where a belief about pay came from (sim why.src); a name is added when someone told them. */
const SOURCE = {own: "I know it from my own work", market: "I saw it at the market", notice: "I read it on the notice board", gap: "I worked it out from the price gap", order: "I was told to", guess: "that is only my guess"};

/** Pure function. First word of a name. @example first("Ada Holt") // "Ada" */
const first = name => name.split(" ")[0];
/** Pure function. "an" or "a". @example article("owl") // "an" */
const article = word => (/^[aeiou]/i.test(word) ? "an" : "a");
/** Pure function. A list as words. @example list(["Ann", "Bo", "Cy"]) // "Ann, Bo and Cy" */
const list = xs => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
/** Pure function. A count with its noun. @example count(2, "child", "children") // "2 children" */
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * Pure function. When something was, in years, as people say it.
 *
 * @param {number} days - days ago @param {number} perYear - days in a sim year (snapshot.daysPerYear)
 * @returns {string}
 * @example ago(30, 12) // "2 years ago"
 * @example ago(15, 12) // "last year"
 * @example ago(4, 12) // "this year"
 */
export function ago(days, perYear) {
  const years = Math.floor(days / perYear);
  return years < 1 ? "this year" : years === 1 ? "last year" : `${years} years ago`;
}

/**
 * Pure function. The temperament that stands out most in a person's traits, or "plain" when none does (or the sim keeps no traits, v3).
 *
 * @param {{bold: number, greed: number, social: number}|undefined} traits - each 0..1
 * @returns {"bold"|"wary"|"greedy"|"generous"|"social"|"solitary"|"plain"}
 * @example stanceOf({bold: 0.9, greed: 0.5, social: 0.4}) // "bold"
 * @example stanceOf({bold: 0.5, greed: 0.3, social: 0.5}) // "generous"
 * @example stanceOf(undefined) // "plain"
 */
export function stanceOf(traits) {
  if (!traits) return "plain";
  const names = {bold: ["wary", "bold"], greed: ["generous", "greedy"], social: ["solitary", "social"]};
  const [trait, d] = Object.keys(names).map(k => [k, traits[k] - 0.5]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  return Math.abs(d) < STANCE_MIN ? "plain" : names[trait][d > 0 ? 1 : 0];
}

/** Pure function. The road between two towns by the edge id, as words. @example roadWords({edges: [{id: 2, a: 0, b: 1}], towns: [{name: "Ash"}, {name: "Dun"}]}, 2) // "the road between Ash and Dun" */
const roadWords = (snap, edge) => { const e = snap.edges.find(x => x.id === edge); return e ? `the road between ${townOf(snap, e.a).name} and ${townOf(snap, e.b).name}` : "the road"; };

/**
 * Pure function. One event of a person's own life, told by them, or null for kinds that are not theirs to tell. `me` is their id (a parent tells a birth, a lender a broken promise).
 *
 * @param {{day: number, kind: string, text: string, data?: object, actors: number[]}} e @param {number} me @param {object} snap @param {string} [myName] - the speaker's full name (a master of the same name is said to have it)
 * @returns {string|null}
 * @example eventClause({day: 5, kind: "job_change", text: "A became a smith (was fisher)", data: {from: "fisher", to: "smith"}, actors: [1]}, 1, {}) // "I became a smith, after fishing"
 * @example eventClause({day: 5, kind: "died", text: "A died", actors: [1]}, 1, {}) // null
 */
export function eventClause(e, me, snap, myName) {
  const d = e.data ?? {}, t = e.text;
  switch (e.kind) {
    case "job_change": return `I became ${article(d.to)} ${d.to}${d.from && d.from !== "idle" ? `, after ${d.from === "fisher" ? "fishing" : `working as ${article(d.from)} ${d.from}`}` : ""}`;
    case "caravan_arrived": return d.profit !== undefined ? `I carried ${Math.round(d.qty)} ${d.good} and ${d.profit >= 0 ? `made ${Math.round(d.profit)} coin on it` : `lost ${Math.round(-d.profit)} coin on it`}` : /brought (.*)$/.test(t) ? `I brought ${t.match(/brought (.*)$/)[1]}` : null;
    case "trade_loss": return `I lost ${d.loss} coin on a trip: ${d.good} sold for less than I had been told`;
    case "performance": return /played to (\d+) in (.*)$/.test(t) ? `I played to ${t.match(/played to (\d+) in (.*)$/)[1]} people in ${t.match(/played to (\d+) in (.*)$/)[2]}` : null;
    case "hired": return `I was taken on to play at the tavern`;
    case "skill_milestone": return `I reached skill ${d.level} as ${article(d.job)} ${d.job}`;
    case "book_read_gain": return `a book taught me enough to reach ${d.job} skill ${d.level}`;
    case "book_written": return `I wrote a book on the ${d.topic}'s craft`;
    case "bounty_filled": return /delivered (.*)$/.test(t) ? `I delivered ${t.match(/delivered (.*)$/)[1]}` : "I filled a bounty";
    case "moved": return /moved (.*)$/.test(t) ? `we moved ${t.match(/moved (.*)$/)[1]}` : null;
    case "newcomer_arrived": return /settled in (.*)$/.test(t) ? `I came from beyond the frontier and settled in ${t.match(/settled in (.*)$/)[1]}` : null;
    case "slept_outside": return /no bed in (.+?) and/.test(t) ? `I have no bed in ${t.match(/no bed in (.+?) and/)[1]} and sleep outside` : null;
    case "promise_broken": return e.actors[0] === me ? `I did not pay back ${d.coin} coin when I promised` : `I was not paid back ${d.coin} coin on the promised day`;
    case "promise_late": return e.actors[0] === me ? `I paid back ${d.coin} coin late` : `I was paid back ${d.coin} coin late`;
    case "plan_done": return d.plan === "tools" ? `I bought my own tools for ${d.coin} coin` : null;
    case "plan_failed": return /gave up (.*?)( \(|:|$)/.test(t) ? `I gave up ${t.match(/gave up (.*?)( \(|:|$)/)[1]}` : null;
    case "apprentice": return /learn the (.+?) from (.+?) \(/.test(t) ? `I went to learn the ${t.match(/learn the (.+?) from (.+?) \(/)[1]} from ${t.match(/learn the (.+?) from (.+?) \(/)[2]}${t.match(/learn the (.+?) from (.+?) \(/)[2] === myName ? ", who has my name" : ""}` : null;
    case "fire_fought": return `I left my work to fight the fire, and we ${d.saved ? "saved" : "lost"} the workshop`;
    case "trader_broke": return "I ran out of coin and gave up trading";
    case "trader_scouts": return /see what (.+?) pays/.test(t) ? `I went to see what ${t.match(/see what (.+?) pays/)[1]} pays` : null;
    default: return null;
  }
}

/** The ways a temperament colours the clauses that have a voice for it; a clause with no voice for a stance is said plainly. Each takes the facts f of that clause. */
const VOICE = {
  bereaved: {
    plain: f => "",
    bold: f => " I work on: standing still would not bring anyone back.",
    wary: f => " Since then I trust little, and I keep close to home.",
    greedy: f => " I hold on to every coin now; nobody will leave me with nothing.",
    generous: f => " I give what I can to others now, as they would have.",
    social: f => " It is my neighbours who keep me on my feet.",
    solitary: f => " I would rather be left alone with it.",
  },
  robbed: {
    plain: f => `I was robbed on ${f.road} ${f.when}${f.value ? `, about ${f.value} coin gone` : ""}.`,
    bold: f => `Bandits took ${f.value ?? "my"} coin on ${f.road} ${f.when}. I would take that road again with a guard at my side.`,
    wary: f => `I was robbed on ${f.road} ${f.when} and I have not set foot on it since.`,
    greedy: f => `I was robbed on ${f.road} ${f.when}${f.value ? `. ${f.value} coin: I mean to earn it back` : ""}.`,
    generous: f => `I was robbed on ${f.road} ${f.when}. I feel for anyone who must cross it.`,
  },
  hungry: {
    plain: f => `We have too little to eat${f.food ? `; ${f.food} is dear` : ""}.`,
    bold: f => `My belly is empty and I will not sit and wait: I will go where there is food and work.`,
    wary: f => `There is too little to eat, and I do not trust the roads enough to go looking.`,
    greedy: f => `Food costs too much and I count every coin.`,
    generous: f => `There is too little to eat, and I still share what I have.`,
    social: f => `We are short of food; the neighbours and I share what there is.`,
  },
  debt: {
    plain: f => `I owe ${f.to} ${f.coin} coin${f.left < 0 ? ", and the day has passed" : f.left === 0 ? ", due now" : `, due in ${count(f.left, "month", "months")}`}.`,
    bold: f => `I owe ${f.to} ${f.coin} coin and I will pay it${f.left < 0 ? ", late as I am" : ` within ${count(Math.max(f.left, 1), "month", "months")}`}.`,
    wary: f => `I owe ${f.to} ${f.coin} coin and it keeps me awake${f.left < 0 ? "; I am past the day" : ""}.`,
    greedy: f => `I owe ${f.to} ${f.coin} coin. Every coin I owe is a coin I cannot keep.`,
    generous: f => `I owe ${f.to} ${f.coin} coin, and ${f.to} was kind to lend it.`,
  },
  newborn: {
    plain: f => `${f.name} was born ${f.when}.`,
    bold: f => `${f.name} was born ${f.when}. I will make a good life for ${f.kidWord}.`,
    wary: f => `${f.name} was born ${f.when}, and I worry for ${f.kidWord} more than I say.`,
    greedy: f => `${f.name} was born ${f.when}; there is another mouth to feed, and I put coin by for ${f.kidWord}.`,
    generous: f => `${f.name} was born ${f.when}, and every neighbour has brought something.`,
    social: f => `${f.name} was born ${f.when}, and the whole street came to see.`,
  },
  fear: {
    plain: f => `I fear ${f.road}.`,
    bold: f => `${f.Road} is held by bandits, and I mean to see it cleared.`,
    wary: f => `I will not take ${f.road}; I have heard too much about it.`,
    greedy: f => `${f.Road} is too dangerous for my goods, so I lose trade.`,
    social: f => `Everyone talks about ${f.road}, and nobody goes.`,
  },
  goal: {
    plain: f => `I want ${f.text}${f.held ?? ""}.${f.years}`,
    bold: f => `I mean ${f.text}${f.held ?? ""}, and I will not wait for luck.${f.years}`,
    wary: f => `I hope ${f.text}${f.held ?? ""}, but I take no risks for it.${f.years}`,
    greedy: f => `Everything I earn goes toward it: ${f.text}${f.held ?? ""}.${f.years}`,
    generous: f => `I want ${f.text}${f.held ?? ""}, and I would share it.${f.years}`,
    social: f => `I want ${f.text}${f.held ?? ""}, and my friends know it.${f.years}`,
    solitary: f => `I want ${f.text}${f.held ?? ""}, and I keep it to myself.${f.years}`,
  },
};
/** Pure function. The wording of a clause for a stance, plain when that clause has no voice for it. @example voiced("fear", "plain", {road: "the road"}) // "I fear the road." */
const voiced = (kind, stance, f) => (VOICE[kind][stance] ?? VOICE[kind].plain)(f);
/** Pure function. The first sentence of a bereavement, the same for every temperament. @example deathSentence({who: "my mother, Lina", when: "last year", hunger: false}) // "My mother, Lina, died last year." */
const deathSentence = f => `${capital(f.who)}, died ${f.when}${f.hunger ? ", in the hunger" : ""}.`;
/** Pure function. @example capital("the road") // "The road" */
const capital = s => s[0].toUpperCase() + s.slice(1);

/** Pure function. What a relative was to the person. @example bond("spouse") // "my spouse" */
const bond = rel => ({spouse: "my spouse", child: "my child", mother: "my mother", father: "my father"}[rel]);

/**
 * Pure function. A namer for one person's lines, so a line never points at the wrong person: a relative or acquaintance is called by first name when no one else in the town or the
 * family shares it, else by full name, else (the same full name twice) by full name and trade ("Tomas Reed the farmer"), else by full name and age.
 *
 * @param {{id?: number, name: string, kin?: object}} p - the speaker @param {{folk?: Array<{id: number, name: string, job: string}>}} [ctx] - folk: the people of the speaker's town
 * @returns {(r: {id?: number, name: string, age?: number|null}) => string}
 * @example namerFor({id: 1, name: "Ann Holt"}, {folk: [{id: 2, name: "Tomas Reed", job: "farmer"}, {id: 3, name: "Tomas Wick", job: "baker"}]})({id: 2, name: "Tomas Reed"}) // "Tomas Reed"
 * @example namerFor({id: 1, name: "Ann Holt"}, {folk: [{id: 2, name: "Tomas Reed", job: "farmer"}, {id: 3, name: "Tomas Reed", job: "baker"}]})({id: 2, name: "Tomas Reed"}) // "Tomas Reed the farmer"
 * @example namerFor({id: 1, name: "Ann Holt"}, {folk: []})({id: 2, name: "Tomas Reed"}) // "Tomas"
 */
export function namerFor(p, ctx) {
  const folk = ctx?.folk ?? [], k = p.kin ?? {};
  const known = [...folk, p, k.spouse, k.mother, k.father, ...(k.kids ?? []), ...(k.sibs ?? [])].filter(x => x?.name), jobOf = new Map(folk.map(x => [x.id, x.job]));
  return r => {
    const rest = known.filter(x => x !== r && (x.id === undefined || x.id !== r.id)), same = rest.filter(x => x.name === r.name);
    if (!rest.some(x => first(x.name) === first(r.name))) return first(r.name);
    if (!same.length) return r.name;
    const job = jobOf.get(r.id);
    return job && job !== "idle" && !same.some(x => jobOf.get(x.id) === job) ? `${r.name} the ${job}` : r.age != null ? `${r.name}, aged ${r.age}` : r.name;
  };
}

/** Count words for people the namer cannot tell apart (the same full name, trade and age: twins). */
const COUNT_WORDS = {2: "two", 3: "three", 4: "four"};

/**
 * Pure function. A list of people by the namer, with those it cannot tell apart said as a group ("two called Vera Tanner, aged 6"), so no one is named twice as if they were one.
 *
 * @param {object[]} people @param {(r: object) => string} nm
 * @returns {string}
 * @example namesOf([{name: "Bo Holt"}, {name: "Ann Holt"}], r => r.name.split(" ")[0]) // "Bo and Ann"
 * @example namesOf([{name: "Vera Tanner"}, {name: "Vera Tanner"}, {name: "Tomas Tanner"}], r => r.name) // "two called Vera Tanner and Tomas Tanner"
 */
export function namesOf(people, nm) {
  const counts = new Map();
  for (const r of people) counts.set(nm(r), (counts.get(nm(r)) ?? 0) + 1);
  return list([...counts].map(([name, n]) => (n === 1 ? name : `${COUNT_WORDS[n] ?? n} called ${name}`)));
}

/** Words for a sibling by the sibling's gender (the sim's own: v3 to v7 keep sex as born, v8 a gender); any other gender is just a sibling. */
const SIBLING = {f: ["sister", "sisters"], m: ["brother", "brothers"]}, SIBLING_ANY = ["sibling", "siblings"];

/**
 * Pure function. Who the brothers, sisters and siblings of a person are, said by what each is: "Bo is my brother. Ann and Cy are my sisters."
 *
 * @param {Array<{name: string, gender?: string}>} sibs - living siblings @param {(r: object) => string} nm - namer
 * @returns {string} empty when there are none
 * @example siblingSentence([{name: "Bo Holt", gender: "m"}, {name: "Ann Holt", gender: "f"}, {name: "Cy Holt", gender: "f"}], r => r.name.split(" ")[0]) // "Bo is my brother. Ann and Cy are my sisters."
 * @example siblingSentence([{name: "Kit Holt", gender: "x"}], r => r.name.split(" ")[0]) // "Kit is my sibling."
 */
export function siblingSentence(sibs, nm) {
  const groups = new Map();
  for (const s of sibs) { const w = SIBLING[s.gender] ?? SIBLING_ANY; groups.set(w, [...(groups.get(w) ?? []), nm(s)]); }
  return [...groups].map(([w, names]) => `${list(names)} ${names.length === 1 ? "is" : "are"} my ${names.length === 1 ? w[0] : w[1]}.`).join(" ");
}

/**
 * Pure function. Clauses about the family: a death within BEREAVED_YEARS (spouse, child, parent), a baby under a year old.
 *
 * @param {{kin: object}} p @param {{snap: object}} ctx @param {string} stance
 * @returns {Array<{weight: number, kind: string, text: string}>}
 * @example familyClauses({kin: {spouse: {name: "Ann Holt", alive: false, died: 90, cause: "old age"}, kids: [], mother: null, father: null}}, {snap: {day: 100, daysPerYear: 12}}, "plain")[0].text // "I lost Ann Holt this year."
 */
export function familyClauses(p, ctx, stance) {
  const {kin} = p, {day, daysPerYear: dpy} = ctx.snap, out = [], nm = namerFor(p, ctx);
  const dead = [["spouse", kin.spouse, W.spouseDied], ...kin.kids.map(k => ["child", k, W.childDied]), ["mother", kin.mother, W.parentDied], ["father", kin.father, W.parentDied]];
  for (const [rel, r, weight] of dead) {
    if (!r || r.alive || day - r.died > BEREAVED_YEARS * dpy) continue;
    out.push({weight: weight - (day - r.died) / dpy, kind: "bereaved", text: deathSentence({who: `${bond(rel)}, ${nm(r)}`, when: ago(day - r.died, dpy), hunger: r.cause === "starvation"}) + voiced("bereaved", stance, {})});
  }
  const baby = kin.kids.filter(k => k.alive && k.age < 1).at(-1);
  if (baby) out.push({weight: W.newborn, kind: "newborn", text: voiced("newborn", stance, {name: nm(baby), when: "this year", kidWord: "the little one"})});
  return out;
}

/**
 * Pure function. The sentence about a person's household: who they live with, who they have, who they were born to. Null when they have no kin in the view.
 *
 * @param {{age: number, kin: object}} p
 * @returns {string|null}
 * @example kinSentence({age: 40, kin: {spouse: {name: "Ann Holt", alive: true}, mother: null, father: null, kids: [{name: "Bo Holt", alive: true}, {name: "Cy Holt", alive: true}]}}) // "Ann and I have 2 children, Bo and Cy."
 * @example kinSentence({age: 8, kin: {spouse: null, mother: {name: "Ann Holt", alive: true}, father: {name: "Dag Holt", alive: true}, kids: [], sibs: [{name: "Bo Holt", gender: "m", alive: true}]}}) // "My mother is Ann and my father is Dag. Bo is my brother."
 */
export function kinSentence(p, ctx) {
  const nm = namerFor(p, ctx), {kin} = p, kids = kin.kids.filter(k => k.alive), sibs = (kin.sibs ?? []).filter(s => s.alive);
  const parents = [kin.mother, kin.father].filter(r => r?.alive);
  if (p.age < KID_AGE) {
    const folks = kin.mother?.alive && kin.father?.alive ? `My mother is ${nm(kin.mother)} and my father is ${nm(kin.father)}.` : parents.length ? `I live with ${nm(parents[0])}, my ${parents[0] === kin.mother ? "mother" : "father"}.` : "I have no parents left.";
    return `${folks}${sibs.length ? ` ${siblingSentence(sibs, nm)}` : ""}`;
  }
  const spouse = kin.spouse?.alive ? nm(kin.spouse) : null;
  if (spouse && kids.length) return `${spouse} and I have ${count(kids.length, "child", "children")}, ${namesOf(kids, nm)}.`;
  if (spouse) return `${spouse} and I live together, with no children yet.`;
  if (kids.length) return `I raise ${namesOf(kids, nm)}${kin.spouse ? " without " + nm(kin.spouse) : ""}.`;
  if (parents.length) return `I live near my ${parents.length === 2 ? "mother and father" : parents[0] === kin.mother ? "mother" : "father"}, ${list(parents.map(nm))}.`;
  return kin.spouse || kin.kids.length ? "I live on my own now." : null;
}

/**
 * Pure function. Every clause a person could say now, with weights. The lead is the heaviest.
 *
 * @param {object} p - a people() entry: {job, age, hunger?, fear?, kin?, coin?, income?, mind?} @param {object} ctx - {town, snap, events, jobGood, lives, doing}
 * @returns {Array<{weight: number, kind: string, text: string}>}
 * @example clausesOf({job: "farmer", age: 30, id: 1, name: "A B"}, {snap: {day: 0, daysPerYear: 12, towns: [], edges: []}, town: {price: {}}, jobGood: {}, lives: new Map(), events: []}) // []
 */
export function clausesOf(p, ctx) {
  const {snap, events, lives} = ctx, {day, daysPerYear: dpy} = snap, m = p.mind, stance = stanceOf(m?.traits), out = [], nm = namerFor(p, ctx);
  if (p.kin) out.push(...familyClauses(p, ctx, stance));
  if (p.hunger >= HUNGRY_NOW) out.push({weight: W.hungry, kind: "hungry", text: voiced("hungry", stance, {food: foodDear(ctx)})});
  const mine = lives?.get(p.id) ?? [];
  const raid = [...mine].reverse().find(e => e.kind === "raid" && day - e.day <= ROBBED_YEARS * dpy);
  if (raid) out.push({weight: W.robbed - (day - raid.day) / dpy, kind: "robbed", text: voiced("robbed", stance, {road: roadWords(snap, raid.data?.edge), when: ago(day - raid.day, dpy), value: raid.data?.value ? Math.round(raid.data.value) : null})});
  for (const debt of m?.debts ?? []) out.push({weight: W.debt, kind: "debt", text: voiced("debt", stance, {to: nm({id: debt.id, name: debt.to}), coin: debt.coin, left: debt.by - day})});
  const story = [...mine].reverse().map(e => ({e, text: eventClause(e, p.id, snap, p.name)})).find(x => x.text && day - x.e.day <= STORY_YEARS * dpy);
  if (story) out.push({weight: (ROUTINE_KINDS.includes(story.e.kind) || story.e.actors.length >= COMMUNAL_ACTORS ? ROUTINE_WEIGHT : W.story) - STORY_FADE * (day - story.e.day) / dpy, kind: "story", text: `${capital(ago(day - story.e.day, dpy))}, ${story.text}.`});
  if (m) out.push(...mindClauses(p, ctx, stance));
  if (p.kin && p.age < KID_AGE) out.push({weight: W.child, kind: "child", text: kinSentence(p, ctx) ?? ""});
  return out.filter(c => c.text);
}

/** Pure function. The dearest food in the town's words, or null. @example foodDear({town: {price: {grain: 9}}, snap: {towns: [{pop: 5, price: {grain: 3}}]}}) // "grain" */
function foodDear({town, snap}) {
  const ratio = priceRatios(town, snap.towns);
  return ["grain", "fish", "bread"].filter(g => ratio[g] >= DEAR).sort((a, b) => ratio[b] - ratio[a])[0] ?? null;
}

/**
 * Pure function. The clauses a v6+ mind gives: the road they fear most, the goal and how long they have held it, the plan and its reason, the pay they believe elsewhere and who told them.
 *
 * @param {object} p @param {object} ctx @param {string} stance
 * @returns {Array<{weight: number, kind: string, text: string}>}
 * @example mindClauses({job: "farmer", age: 30, mind: {roads: [{edge: 0, danger: 0.9}], goal: null, plan: null, bestJob: "farmer", bestJobPay: 1, payHere: 1}}, {snap: {day: 0, daysPerYear: 12, edges: [{id: 0, a: 0, b: 1}], towns: [{name: "A"}, {name: "B"}]}, events: []}, "plain")[0].text // "I fear the road between A and B."
 */
export function mindClauses(p, ctx, stance) {
  const {snap} = ctx, m = p.mind, {day, daysPerYear: dpy} = snap, out = [], nm = namerFor(p, ctx);
  const worst = [...(m.roads ?? [])].sort((a, b) => b.danger - a.danger)[0];
  if (worst) out.push({weight: FEAR_BASE + FEAR_SCALE * (p.fear ?? 0), kind: "fear", text: voiced("fear", stance, {road: roadWords(snap, worst.edge), Road: capital(roadWords(snap, worst.edge))})});
  if (m.goal) {
    const comfort = m.goal.kind === "comfort", years = Math.floor((day - m.goal.since) / dpy);
    out.push({weight: W.goal, kind: "goal", text: voiced("goal", stance, {text: m.goal.text, held: comfort && p.income ? `; I have ${Math.round(p.income.coin)} so far` : "", years: years >= 1 ? ` I have wanted it for ${count(years, "year", "years")}.` : ""})});
  }
  if (m.plan) {
    const words = {tools: "saving for my own tools", apprentice: "learning a craft from a master", job: "changing my trade"}[m.plan.kind] ?? m.plan.kind;
    out.push({weight: W.plan, kind: "plan", text: `I am ${words}.`});
  }
  if (p.age < RETIRED_AGE && m.bestJob !== p.job && m.bestJobPay > m.payHere * 1.2) {
    const from = m.believedFrom, source = from?.who ? `${nm({id: from.whoId, name: from.who})} told me` : from ? SOURCE[from.src] ?? `I heard it from ${from.src}` : "I have heard it";
    out.push({weight: W.belief + (p.job === "idle" ? W.idleAdult - W.belief : 0), kind: "belief", text: `${capital(m.bestJob)}s earn ${m.bestJobPay} coin a day, I hear, and ${p.job === "idle" ? "I have no work" : `my work brings ${m.payHere}`}; ${source}.`});
  }
  return out;
}

/**
 * Pure function. The quiet sentence after the lead: the household if the person has kin, else their work and its price (what the town's numbers say about their trade).
 *
 * @param {object} p @param {object} ctx
 * @returns {string}
 * @example groundOf({job: "fisher", age: 30}, {town: {price: {fish: 9}}, snap: {towns: [{pop: 9, price: {fish: 3}}]}, jobGood: {fisher: "fish"}}) // "Fish sells for 9 coin here, dear for most."
 */
export function groundOf(p, ctx) {
  const kin = p.kin ? kinSentence(p, ctx) : null;
  if (kin) return kin;
  const {town, snap, jobGood = JOB_GOOD} = ctx, good = jobGood[p.job];
  if (p.job === "idle") return p.age >= RETIRED_AGE ? `I am ${p.age} and past work.` : p.age < KID_AGE ? `I am ${p.age}.` : "I have no work, and I am looking.";
  if (good && town.price[good] !== undefined) {
    const ratio = priceRatios(town, snap.towns)[good], price = Number.isInteger(town.price[good]) ? `${town.price[good]}` : town.price[good].toFixed(2);
    return `${capital(good)} sells for ${price} coin here, ${ratio >= DEAR ? "dear for most" : ratio <= CHEAP ? "and nobody wants it" : "a fair price"}.`;
  }
  return `I work as ${article(p.job)} ${p.job}.`;
}

/**
 * Pure function. What the person is doing now, as they would say it ("I am at my stall"), or the work of their trade when they work. Empty when the schedule word is unknown.
 *
 * @param {string|undefined} doing - schedule.js doing word @param {string} job
 * @returns {string}
 * @example nowOf("works", "smith") // "I am at the forge"
 * @example nowOf("is asleep", "smith") // "I was asleep"
 */
export function nowOf(doing, job) {
  return doing === "works" ? (WORK_OF[job] ? `I am at ${WORK_OF[job]}` : "") : NOW[doing] ?? "";
}

/**
 * Pure function. What a resident says about themselves, from their own state alone: what they are doing now, the heaviest thing on them (lead), then their household or trade (ground).
 *
 * @param {object} p - a people() entry @param {object} ctx - {town, snap, events, jobGood, lives, doing}
 * @returns {string}
 * @example thoughtOf({id: 1, name: "Ann Holt", job: "idle", age: 8, kin: {spouse: null, mother: {name: "Bea Holt", alive: true}, father: {name: "Cal Holt", alive: true}, kids: [], sibs: []}}, {town: {price: {}}, snap: {day: 0, daysPerYear: 12, towns: [], edges: []}, events: [], jobGood: {}, lives: new Map(), doing: "is playing"})
 *   // "I am at play. My mother is Bea and my father is Cal."
 */
export function thoughtOf(p, ctx) {
  const clauses = clausesOf(p, ctx).sort((a, b) => b.weight - a.weight), said = clauses.filter(c => c.weight >= (clauses[0]?.weight ?? 0) - CLAUSE_SPREAD).map(c => c.text), ground = groundOf(p, ctx);
  const now = nowOf(ctx.doing, p.job);
  return [now && `${now}.`, ...said, said.includes(ground) ? null : ground].filter(Boolean).join(" ");
}
