/**
 * The town card: one glance at "what is this town for". Built from the sim's snapshot and the digest of its event log (digest.js) and nothing else: what the town's
 * people work at, what it sells and to whom, what it lacks and buys, what it is building, what lately happened to it, and one plain sentence made of those facts.
 * No LLM, no invented fact: a part with no data in the sim is left out of the sentence (the card says "no caravans lately" rather than guessing).
 * The wording is invented, not approved by owner.
 *
 * Glossary: card = the object townCard returns; kind word = the adjective of the town's biggest job ("fishing"); sells = goods that left in caravans lately (else goods in
 * plenty); buys = goods that came in by caravan lately (else goods that are dear here).
 */
import {JOB_GOOD, JOB_TUNIC} from "./goods.js";
import {priceRatios, DEAR, CHEAP} from "./diagnose.js";
import {calendar} from "./calendar.js";

/** The adjective of each job, for "A fishing town". Jobs not listed read as their own name plus "ing". */
export const KIND_WORD = {
  farmer: "farming", fisher: "fishing", baker: "baking", woodcutter: "logging", sawyer: "sawmill", quarrier: "quarrying", miner: "mining", smith: "smithing",
  papermaker: "paper-making", pyrotechnist: "fireworks", scribe: "scribe", guard: "garrison", builder: "building", trader: "trading", musician: "music",
};
/** Goods (and towns per good) the one-line sentence names: the two biggest, so the sentence stays one line on a phone (the card lists all). */
const SENTENCE_ITEMS = 2;
/** Colour of a town that has no working people yet (a founding camp): the neutral theme grey. */
export const NO_JOB_COLOR = "#8a8f98";

/** Pure function. "a" or "an" for a word. @example article("fishing") // "a"; article("outpost") // "an" */
export const article = word => (/^[aeiou]/i.test(word) ? "an" : "a");

/** Pure function. A list in words. @example listWords(["A", "B", "C"]) // "A, B and C"; listWords(["A"]) // "A"; listWords([]) // "" */
export const listWords = xs => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");

/**
 * Pure function. The job counts of a town, biggest first.
 * @param {Object<string, number>} jobs @returns {Array<{job: string, n: number}>}
 * @example jobList({farmer: 3, smith: 9}) // [{job: "smith", n: 9}, {job: "farmer", n: 3}]
 */
export const jobList = jobs => Object.entries(jobs).map(([job, n]) => ({job, n})).sort((a, b) => b.n - a.n || a.job.localeCompare(b.job));

/**
 * Pure function. Top rows of a trade table by units, each with the towns (names, biggest share first) the goods go to or come from.
 * @param {Object<string, {units: number, to?: Object<number, number>, from?: Object<number, number>}>|undefined} table - one town's row of tradeFlows
 * @param {string} side - "to" or "from" @param {Array<{id: number, name: string}>} towns
 * @returns {Array<{good: string, units: number, towns: string[]}>} biggest first
 * @example tradeRows({fish: {units: 9, to: {1: 6, 2: 3}}, wood: {units: 2, to: {1: 2}}}, "to", [{id: 0, name: "A"}, {id: 1, name: "B"}, {id: 2, name: "C"}])
 *   // [{good: "fish", units: 9, towns: ["B", "C"]}, {good: "wood", units: 2, towns: ["B"]}]
 */
export function tradeRows(table, side, towns) {
  return Object.entries(table ?? {}).map(([good, row]) => ({good, units: Math.round(row.units), towns: Object.entries(row[side]).sort((a, b) => b[1] - a[1]).map(([id]) => towns.find(t => t.id === +id)?.name ?? `town ${id}`)}))
    .sort((a, b) => b.units - a.units);
}

/**
 * Pure function. What a town sells and what it buys on balance: each good's units out minus units in over the recent caravans (a town that carries grain both ways
 * sells or buys only the difference). Rows keep the towns the goods went to (sells) or came from (buys).
 * @param {Array<{good: string, units: number, towns: string[]}>} out @param {Array<{good: string, units: number, towns: string[]}>} into
 * @returns {{sells: Array<{good: string, units: number, towns: string[]}>, buys: Array<{good: string, units: number, towns: string[]}>}} biggest first
 * @example netTrade([{good: "grain", units: 10, towns: ["B"]}], [{good: "grain", units: 4, towns: ["C"]}, {good: "ore", units: 3, towns: ["C"]}])
 *   // {sells: [{good: "grain", units: 6, towns: ["B"]}], buys: [{good: "ore", units: 3, towns: ["C"]}]}
 */
export function netTrade(out, into) {
  const units = row => row?.units ?? 0, goods = [...new Set([...out, ...into].map(r => r.good))];
  const net = goods.map(good => { const o = out.find(r => r.good === good), i = into.find(r => r.good === good); return {good, net: units(o) - units(i), o, i}; });
  const byNet = (a, b) => Math.abs(b.net) - Math.abs(a.net);
  return {sells: net.filter(r => r.net > 0).sort(byNet).map(r => ({good: r.good, units: r.net, towns: r.o.towns})), buys: net.filter(r => r.net < 0).sort(byNet).map(r => ({good: r.good, units: -r.net, towns: r.i.towns}))};
}

/** The word for a project of the sim that is a building of its own; any other project name is a job's workshop (a job in KIND_WORD) or a food works (mill, granary) and is named as it is. */
const PROJECT_WORD = {house: "house", ring: "town wall", hall: "hall", library: "library", tavern: "tavern"};

/**
 * Pure function. Words for what a town is building: houses, a wall, a workshop of a job, or a food works (mill, granary), counted when there are several.
 * @param {string[]} underway - project names of the snapshot (buildings.underway) @returns {string[]}
 * @example projectWords(["house", "fisher", "fisher", "mill"]) // ["a house", "2 fisher's workshops", "a mill"]
 */
export function projectWords(underway) {
  const counts = new Map();
  for (const name of underway) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, n]) => {
    const one = PROJECT_WORD[name] ?? (name in KIND_WORD ? `${name}'s workshop` : name);
    return n > 1 ? `${n} ${one.endsWith("y") ? `${one.slice(0, -1)}ies` : `${one}s`}` : `${article(one)} ${one}`;
  });
}

/**
 * Pure function. Goods this town has far more of than the rest (cheap here and in store beyond its people) and goods it is short of (dear), from prices and stock alone.
 * Used when no caravan has carried anything lately.
 * @param {object} town - snapshot town @param {object[]} towns
 * @returns {{plenty: string[], short: string[]}}
 * @example surplusAndShort({pop: 5, stock: {fish: 50, grain: 0}, price: {fish: 1, grain: 9}}, [{pop: 5, price: {fish: 3, grain: 3}}, {pop: 5, price: {fish: 1, grain: 9}}]) // {plenty: ["fish"], short: ["grain"]}
 */
export function surplusAndShort(town, towns) {
  const ratio = priceRatios(town, towns), goods = Object.keys(ratio);
  return {plenty: goods.filter(g => ratio[g] <= CHEAP * 2 && town.stock[g] > town.pop).sort((a, b) => ratio[a] - ratio[b]), short: goods.filter(g => ratio[g] >= DEAR).sort((a, b) => ratio[b] - ratio[a])};
}

/**
 * Pure function. The one plain sentence of a town, made of the facts of its card.
 *
 * @param {{stage: string, pop: number, kind: string|null, sells: Array<{good: string, towns: string[]}>, buys: Array<{good: string, towns: string[]}>, plenty: string[], short: string[]}} f
 * @returns {string}
 * @example townSentence({stage: "town", pop: 84, kind: "fishing", sells: [{good: "fish", towns: ["Coldfield"]}], buys: [{good: "grain", towns: ["Reedmere"]}], plenty: [], short: []})
 *   // "A fishing town of 84 that sells fish to Coldfield and buys grain from Reedmere."
 * @example townSentence({stage: "camp", pop: 9, kind: null, sells: [], buys: [], plenty: [], short: ["grain"]})
 *   // "A camp of 9 that is short of grain."
 */
export function townSentence(f) {
  const noun = f.kind ? `${f.kind} ${f.stage}` : f.stage, top = rows => rows.slice(0, SENTENCE_ITEMS), goodsOf = rows => listWords(top(rows).map(r => r.good));
  const placesOf = rows => listWords([...new Set(top(rows).flatMap(r => r.towns))].slice(0, SENTENCE_ITEMS));
  const sells = f.sells.length ? `sells ${goodsOf(f.sells)} to ${placesOf(f.sells)}` : f.plenty.length ? `has plenty of ${listWords(f.plenty.slice(0, SENTENCE_ITEMS))}` : null;
  const buys = f.buys.length ? `buys ${goodsOf(f.buys)} from ${placesOf(f.buys)}` : f.short.length ? `is short of ${listWords(f.short.slice(0, SENTENCE_ITEMS))}` : null;
  const clause = [sells, buys].filter(Boolean).join(" and ");
  const text = `${article(noun)} ${noun} of ${f.pop}${clause ? ` that ${clause}` : ""}.`;
  return text[0].toUpperCase() + text.slice(1);
}

/**
 * Pure function. The card of one town.
 *
 * @param {object} town - snapshot town (adapter.js TOWN; v7 adds buildings.underway)
 * @param {object} snap - snapshot @param {object|null} digest - digestOf result (null before the first answer: trade and history parts come back empty)
 * @returns {{id: number, name: string, stage: string, pop: number, kind: string|null, color: string, sentence: string, jobs: Array<{job: string, n: number}>, makes: string[],
 *   sells: object[], buys: object[], plenty: string[], short: string[], building: string[], recent: Array<{year: number, label: string, text: string}>, starved: number, treasury: number}}
 * @example townCard({id: 0, name: "A", stage: "town", pop: 9, jobs: {fisher: 5, farmer: 2}, stock: {fish: 40}, price: {fish: 1}, treasury: 10.2, buildings: {underway: ["house"]}}, {day: 0, daysPerYear: 12, towns: [{id: 0, name: "A", pop: 9, price: {fish: 1}}]}, null).sentence
 *   // "A fishing town of 9."
 */
export function townCard(town, snap, digest) {
  const jobs = jobList(town.jobs), top = jobs[0]?.job ?? null, flows = digest?.flows;
  const {sells, buys} = netTrade(tradeRows(flows?.out[town.id], "to", snap.towns), tradeRows(flows?.in[town.id], "from", snap.towns));
  const {plenty, short} = surplusAndShort(town, snap.towns), kind = top ? KIND_WORD[top] ?? `${top}` : null;
  const makes = [...new Set(jobs.map(j => JOB_GOOD[j.job]).filter(Boolean))];
  return {id: town.id, name: town.name, stage: town.stage, pop: town.pop, kind, color: JOB_TUNIC[top] ?? NO_JOB_COLOR, jobs, makes, sells, buys, plenty, short,
    sentence: townSentence({stage: town.stage, pop: town.pop, kind, sells, buys, plenty, short}),
    building: projectWords(town.buildings?.underway ?? []),
    recent: (digest?.big[town.id] ?? []).map(e => ({year: calendar(e.day, snap.daysPerYear).year, label: e.label, text: e.text})), starved: digest?.starved[town.id] ?? 0, treasury: town.treasury == null ? null : Math.round(town.treasury)};
}
