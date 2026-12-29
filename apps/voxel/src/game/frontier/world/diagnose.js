/**
 * What the Frontier's towns say about themselves, in plain words, from a snapshot alone (adapter.js SNAPSHOT): a diagnosis of a town
 * (what hurts, what is plentiful, what is being built), the lines of its sign, board and stock signs, and what a resident says.
 * Pure: every sentence is built from numbers in the snapshot, so it is true of the sim now, never decoration. Works with any sim
 * iteration (it reads only SNAPSHOT fields); the food list below is the one place that knows goods by name.
 * Every wording here is invented, not approved by owner.
 */
/** Goods that feed people (v3 and later data.js). A dear one is hunger. */
export const FOOD = ["grain", "fish", "bread"];
/** A price this many times the average of the living towns counts as dear (a shortage); this fraction or less counts as cheap (a glut). */
export const DEAR = 1.5, CHEAP = 0.5;
/** Sentences a diagnosis holds at most (the sign has room for about this many). */
export const DIAGNOSIS_LINES = 3;

/** Words for a building under way: a project kind of its own (a house, a wall) or a workshop of a job. */
const KIND_WORDS = {house: "a house", ring: "a town wall", hall: "a hall", library: "a library", tavern: "a tavern"};
const workWords = kind => KIND_WORDS[kind] ?? `a ${kind}'s workshop`;
/** Pure function. Mean of a list (0 for none). @example mean([1, 2, 3]) // 2 */
const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
/** Pure function. A coin amount for words. @example coins(1.5) // "1.50 coin"; coins(12) // "12 coin" */
const coins = v => (Number.isInteger(v) ? `${v} coin` : `${v.toFixed(2)} coin`);

/**
 * Pure function. Each good's price in this town as a multiple of the average price over the living towns.
 *
 * @param {object} town - snapshot town @param {object[]} towns - all snapshot towns
 * @returns {Object<string, number>} e.g. {grain: 0.8, fish: 2.1}
 * @example priceRatios({price: {grain: 2}}, [{pop: 5, price: {grain: 1}}, {pop: 5, price: {grain: 3}}]) // {grain: 1}
 */
export function priceRatios(town, towns) {
  const living = towns.filter(t => t.pop > 0 && t.alive !== false), out = {};
  for (const g of Object.keys(town.price)) { const m = mean(living.map(t => t.price[g])); out[g] = m > 0 ? town.price[g] / m : 1; }
  return out;
}

/**
 * Pure function. What is on a resident's mind, in plain words, from the sim's view field `person.mind` (iterations with minds, v6; null for the others): their plan and the sim's
 * reason for it (the plan's event text), the job they believe pays best, and how many roads they fear.
 *
 * @param {{mind?: {plan: object|null, bestJob: string, bestJobPay: number, payHere: number, roads: object[]}}} person @param {Array<{index: number, text: string}>} events - the event log (plan.ev is an index)
 * @returns {string|null}
 * @example mindLine({mind: {plan: {kind: "tools", ev: 7}, bestJob: "baker", bestJobPay: 7.2, payHere: 1.5, roads: [{edge: 1, danger: 0.6}]}}, [{index: 7, text: "Mara is saving for her own tools (5 of 20 coin)"}])
 *   // "saving for my own tools (Mara is saving for her own tools (5 of 20 coin)). I hear baker pays 7.2 a day, my work pays 1.5. I fear 1 road."
 * @example mindLine({}, []) // null
 */
export function mindLine(person, events) {
  const m = person.mind;
  if (!m) return null;
  const words = {tools: "saving for my own tools", apprentice: "learning a craft from a master", job: "changing my trade"}, plan = m.plan;
  const why = plan && events.find(e => e.index === plan.ev)?.text, goal = plan ? `${words[plan.kind] ?? plan.kind}${why ? ` (${why})` : ""}` : "no plan in particular";
  const roads = m.roads.length ? ` I fear ${m.roads.length} road${m.roads.length > 1 ? "s" : ""}.` : "";
  return `${goal}. I hear ${m.bestJob} pays ${m.bestJobPay} a day, my work pays ${m.payHere}.${roads}`;
}

/**
 * Pure function. The diagnosis of a town: up to DIAGNOSIS_LINES short sentences, most urgent first.
 *
 * @param {object} town - snapshot town (with optional buildings) @param {object} snap - snapshot
 * @returns {string[]}
 * @example diagnose({id: 0, name: "A", pop: 9, alive: true, stock: {fish: 1}, price: {fish: 9}, bounties: [], buildings: {ruinedHouses: 2, underway: ["house"]}}, {towns: [{pop: 9, price: {fish: 3}}, {pop: 9, price: {fish: 3}}], edges: [], camps: []})
 *   // ["Food is dear: fish costs 9 coin.", "2 houses stand ruined.", "Building a house."]
 */
export function diagnose(town, snap) {
  const out = [], ratio = priceRatios(town, snap.towns), goods = Object.keys(ratio);
  const dearFood = FOOD.filter(g => ratio[g] >= DEAR).sort((a, b) => ratio[b] - ratio[a])[0];
  if (dearFood) out.push(`Food is dear: ${dearFood} costs ${coins(town.price[dearFood])}.`);
  const camp = (snap.camps ?? []).find(c => { const e = snap.edges.find(x => x.id === c.edge); return e && (e.a === town.id || e.b === town.id); });
  if (camp) { const e = snap.edges.find(x => x.id === camp.edge), other = snap.towns[e.a === town.id ? e.b : e.a]; out.push(`Bandits hold the road to ${other.name}.`); }
  const short = goods.filter(g => !FOOD.includes(g) && ratio[g] >= DEAR).sort((a, b) => ratio[b] - ratio[a])[0];
  if (short) out.push(`Short of ${short}: ${coins(town.price[short])}.`);
  const b = town.buildings;
  if (b?.ruinedHouses > 0) out.push(`${b.ruinedHouses} ${b.ruinedHouses === 1 ? "house stands" : "houses stand"} ruined.`);
  if (b?.underway?.length) out.push(`Building ${b.underway.slice(0, 2).map(workWords).join(" and ")}${b.progress?.length ? ` (${b.progress.filter(p => p.kind !== "repair" && p.kind !== "road").slice(0, 2).map(p => `${p.daysDone} of ${p.daysTotal} days`).join(", ")})` : ""}.`);
  const glut = goods.filter(g => ratio[g] <= CHEAP && town.stock[g] > town.pop).sort((a, b2) => ratio[a] - ratio[b2])[0];
  if (glut) out.push(`${glut[0].toUpperCase()}${glut.slice(1)} piles up unsold.`);
  if (town.plots && town.plots.used >= town.plots.cap) out.push("No room left to grow.");
  if (!out.length) out.push("Nothing is wrong right now.");
  return out.slice(0, DIAGNOSIS_LINES);
}

/**
 * Pure function. The lines of a town's sign: name, stage and people, then the diagnosis.
 *
 * @param {object} town @param {object} snap
 * @returns {string[]}
 * @example townSignLines({id: 0, name: "Ashglade", stage: "town", pop: 44, alive: true, stock: {}, price: {}, bounties: []}, {towns: [], edges: [], camps: []})[1] // "TOWN, 44 PEOPLE"
 */
export function townSignLines(town, snap) {
  return [town.name.toUpperCase(), `${town.stage.toUpperCase()}, ${town.pop} PEOPLE`, ...diagnose(town, snap)];
}

/**
 * Pure function. The lines of a stock sign: the good, units in store, the price, and how that price compares.
 *
 * @param {string} good @param {number} units @param {number} price @param {number} ratio - price over the average of the towns
 * @returns {string[]}
 * @example stockSignLines("grain", 335.04, 0.98, 0.4) // ["GRAIN", "335 IN STORE", "0.98 COIN", "CHEAP"]
 */
export function stockSignLines(good, units, price, ratio) {
  const tag = ratio >= DEAR ? "DEAR" : ratio <= CHEAP ? "CHEAP" : null;
  return [good.toUpperCase(), `${Math.floor(units)} IN STORE`, `${price.toFixed(2)} COIN`, ...(tag ? [tag] : [])];
}

/**
 * Pure function. One line a resident says, true of their town now: built from their job's good, its price and stock, or the town's
 * trouble. (The sim keeps no needs per person; the line comes from what the town's numbers say about that person's trade.)
 *
 * @param {{job: string, name: string}} person @param {object} town @param {object} snap @param {Object<string, string>} jobGood - job -> the good it makes
 * @returns {string}
 * @example speechOf({job: "fisher", name: "Ivy Carter"}, {id: 0, name: "A", pop: 9, alive: true, stock: {fish: 1}, price: {fish: 9}, bounties: [], plots: {cap: 5, used: 1}}, {towns: [{pop: 9, price: {fish: 3}}, {pop: 9, price: {fish: 3}}], edges: [], camps: []}, {fisher: "fish"})
 *   // "Fish sells for 9 coin here. People come to me before they come to anyone."
 */
export function speechOf(person, town, snap, jobGood) {
  const ratio = priceRatios(town, snap.towns), good = jobGood[person.job], d = diagnose(town, snap)[0];
  if (good && town.price[good] !== undefined) {
    const p = coins(town.price[good]), name = good[0].toUpperCase() + good.slice(1);
    if (ratio[good] >= DEAR) return `${name} sells for ${p} here. People come to me before they come to anyone.`;
    if (ratio[good] <= CHEAP) return `${name} fetches only ${p}. I make more than the town can use.`;
    return `${name} goes for ${p}. A fair day's work.`;
  }
  if (person.job === "idle") return "I have no work. Not for lack of looking.";
  return d;
}
