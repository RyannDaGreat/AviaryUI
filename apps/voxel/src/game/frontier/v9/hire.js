// Frontier v9 hire (switch ID.hire.on, off by default; every number is in ID.hire or is the sim's own: invented, NOT approved by owner).
// The owner's question: "What's their reason for working instead of just doing it themselves? ... Why pay someone else to do something you can do yourself?"
// The job is house work: a household that sleeps outside, in a town with a house project that has its materials (a new house, a repair after a storm, a mend of damage: sim.js selfBuild).
// Until now only the household did it (its grown members gave half their day, SELF_BUILD_SHARE). Now it weighs doing it against paying one other person, in the sim's own numbers:
//   skill: a day of work puts skillF(builder skill) of labour on the project, so a master finishes in fewer days;
//   tool: a person who owns a tool (the generic counter n.tool) works MIND.toolBonus faster, and the hired person's tool wears (TOOL_WEAR a day, at the town's tool price) and is in the price;
//   time: a sim-day (a month of work) of someone's time is worth what they earn in it (their pay belief for their job, at least a day's meals), lost output included: the hired person does not do their own job that day
//   (n.timeShare is 0 for the day, so they make and earn nothing at it) and the doer's hands give up half a day of theirs.
// The price is the hired person's day value (rounded up to whole coin) plus tool wear, for the days the job takes them. The household pays by the day from its own coin and never owes (no coin, the hire ends and its own hands go on).
// The hired work is done before the day's work (hireDays); the hand's own work and pay for the day are not made. Decisions are logged (event hire_decision, with the reason in words and numbers; hire_ended) and a possessed
// member of the household chooses between "diy" and "hire" (possess.js order, decision point "hire"). A sim-day is a month (DAYS_PER_YEAR is 12).
// A house in this sim belongs to no household (homes() hands the lowest free house to whoever has none), so the house a household's money helps finish may be anyone's: that is how the sim is, not a rule of this file.
import {ID, G, J, GOOD, GOODS, FOODS, mealCostOf, MEALS, MIND, TOOL_WEAR, ADULT_AGE, WORK_AGE} from "./data.js";
import {toolWearOf} from "./rates.js";
import {ageOf} from "./world.js";
import {log, nameOf, skillF, handSpeed, effort, learn, finish, recipeOf, peopleOf, houseIds, SELF_BUILD_SHARE} from "./sim.js";
import {possessed, order} from "./possess.js";
import {kinOf} from "./identity.js";
import {payOut} from "./economy.js";
import * as cm from "./commitments.js";

/** Pure function. Whether the hire switch is on. @example hireOn() // false (default) */
export const hireOn = () => ID.hire.on === 1;

/** Pure function. Output factor of a person's tool for house work: MIND.toolBonus while they hold a tool (the generic counter n.tool), else 1. @example toolMult({tool: 3}) // 1.2 @example toolMult({tool: 0}) // 1 */
export const toolMult = n => (n.tool > 0 ? MIND.toolBonus : 1);

/**
 * Pure function. The least coin a day of anyone's time is worth at the town's prices: ID.hire.floorMeals adult days of meals at the cheapest meal.
 * @example mealFloor({price: [2, 3, 4]}) // with grain (1 meal a unit) at 2 coin the cheapest meal is 2 coin
 */
export function mealFloor(t) {
  let cheapest = Infinity;
  for (const g of FOODS) cheapest = Math.min(cheapest, mealCostOf(t.price[g], g, false));
  return ID.hire.floorMeals * MEALS.adult * cheapest;
}

/**
 * Pure function. What a sim-day of a person's time is worth in coin: their pay belief for their job (what a day of it pays them), no less than a day's meals (mealFloor).
 * @example dayValue({job: 0, bp: [8]}, {price: [2]}) // 8 (a farmer who earns 8 a day)
 * @example dayValue({job: J.idle, bp: []}, {price: [2]}) // the meal floor: an idle person earns nothing but eats
 */
export function dayValue(n, t) { return Math.max(n.job === J.idle ? 0 : n.bp[n.job], mealFloor(t)); }

/**
 * Pure function. Labour a person puts on a house project in one sim-day of the given share of their day: skillF(builder skill) x share x the tool factor; what the hired person does is `workRate` (their whole day, tired when hungry).
 * @param {{skill: number[], tool: number}} n @param {number} share - the part of the day (SELF_BUILD_SHARE for a household's own hands)
 * @example handRate({skill: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 50], tool: 0}, 0.5) // 0.5 (a middling builder gives half a day of labour in half a day)
 */
export const handRate = (n, share) => share * handSpeed(n, J.builder) * toolMult(n);

/** Pure function. Labour a household's own hand adds to a project in a day of selfBuild (the sim's half day), with their tool. @example diyProgress({skill: [], tool: 0}) // see handRate */
export const diyProgress = n => handRate(n, SELF_BUILD_SHARE);

/** Pure function. Labour a hired person puts on a house project in a whole day: their skill, strength (hunger) and tool. @example workRate({skill: [], hunger: 0, selfShare: 0, tool: 0}) // see handRate */
export const workRate = n => skillF(n.skill[J.builder]) * effort(n) * toolMult(n);

/**
 * Pure function. What a hired person asks for a day: their day value plus the wear of their tool (TOOL_WEAR of a tool a day at the town's tool price) when they bring one, rounded up to whole coin (the sim's coin is whole).
 * @example wageOf({job: 0, bp: [8], tool: 0}, {price: [2, 0, 0, 0, 0, 0, 0, 0, 0, 30]}) // 8
 * @example wageOf({job: 0, bp: [8], tool: 4}, {price: [2, 0, 0, 0, 0, 0, 0, 0, 0, 30]}) // 9 (8 + 30 / 30 of wear)
 */
export const wageOf = (n, t) => Math.ceil(dayValue(n, t) + (n.tool > 0 ? toolWearOf() * t.price[G.tools] : 0));

/**
 * Pure function. Does the household do the job itself or pay someone? Its own hands give up `value` coin a day of their time and put `rate` labour a day on the job (all of them at once); a hired person puts `rate` labour a day, in whole
 * days (the job takes them ceil(left / rate) days), for `wage` coin a day. The household hires the cheapest person it can pay in full, and only when that costs less than its own time (a tie keeps the work at home).
 * @param {{left: number, hands: {rate: number, value: number}[], workers: {id: number, rate: number, wage: number}[], coin: number}} q - left: labour still to do; coin: what the household can pay
 * @returns {{selfDays: number, selfCost: number, quotes: {id: number, days: number, wage: number, price: number}[], best: object|null, priced: object|null, choice: "diy"|"hire"}} quotes cheapest first; best: the cheapest quote the household can pay; priced: the cheapest quote at all
 * @example compare({left: 4, hands: [{rate: 0.5, value: 4}, {rate: 0.5, value: 4}], workers: [{id: 7, rate: 1, wage: 3}], coin: 50}).choice // "hire" (own time: 4 days x 8 = 32; hired: 4 days x 3 = 12)
 * @example compare({left: 4, hands: [{rate: 0.5, value: 4}, {rate: 0.5, value: 4}], workers: [{id: 7, rate: 1, wage: 3}], coin: 5}).choice // "diy" (it cannot pay 12)
 * @example compare({left: 4, hands: [{rate: 1, value: 1}], workers: [{id: 7, rate: 1, wage: 3}], coin: 50}).choice // "diy" (own time is cheap: 4 against 12)
 */
export function compare({left, hands, workers, coin}) {
  const rate = hands.reduce((s, h) => s + h.rate, 0), selfDays = left / rate, selfCost = selfDays * hands.reduce((s, h) => s + h.value, 0);
  const quotes = workers.map(({id, rate: r, wage}) => { const days = Math.ceil(left / r); return {id, days, wage, price: days * wage}; }).sort((a, b) => a.price - b.price || a.id - b.id);
  const best = quotes.find(q => q.price <= coin) || null;
  return {selfDays, selfCost, quotes, best, priced: quotes[0] || null, choice: best && best.price < selfCost ? "hire" : "diy"};
}

/**
 * Pure function. The share of `values` strictly below `v`: where a household's income stands among the town's (0 poorest).
 * @example shareBelow([1, 2, 3, 4], 3) // 0.5
 */
export const shareBelow = (values, v) => (values.length ? values.filter(x => x < v).length / values.length : 0);

/**
 * Query. How a hired person is tied to the household: "kin" (a parent, child or sibling of one of its hands), "friend" (a tie of at least MIND.friendTie either way), else "stranger".
 * @example relationOf([{id: 1, mother: 5, father: 6, ties: {}}], {id: 2, mother: 5, father: 7, ties: {}}) // "kin"
 */
export function relationOf(hands, h) {
  if (hands.some(n => kinOf(n, h))) return "kin";
  if (hands.some(n => (n.ties[h.id] || 0) >= MIND.friendTie || (h.ties[n.id] || 0) >= MIND.friendTie)) return "friend";
  return "stranger";
}

/** Command. The town's hire book, made on first use: contracts by the head of the hiring household, the projects a household decided to do itself ("head:project" -> 1). Off worlds have none (their digest is the old one). */
function bookOf(t) { return t.hire || (t.hire = {contracts: {}, self: {}}); }

/** Query. Whether a person is at home in their town (not on a road, not away), the same test selfBuild uses. @example atHome({away: -1}) // true */
const atHome = n => n.away < 0 && n.away !== -2;

/** Query. People of town t who could do the work of project p for a household `fam` today, in id order: grown, working age, at home, not of the household, not building their own house, not already hired, not on a rest month, who know the project's recipe. */
function candidatesOf(w, t, fam, p, book) {
  const r = recipeOf(t, p), hired = new Set(Object.values(book.contracts).map(c => c.worker));
  return peopleOf(w, t.id).filter(n => n.alive && atHome(n) && n.camp < 0 && !fam.includes(n) && ageOf(w, n) >= ADULT_AGE && ageOf(w, n) < WORK_AGE[1] && n.selfShare === 0 && n.timeShare > 0 && !hired.has(n.id) && (!r || n.know.includes(r)));
}

/**
 * Command (generator: yields only for a possessed member of the household, see order in possess.js). Called by sim.js selfBuild for a household that works on house project p, which has its materials. Returns true when the household pays
 * someone (a contract is live: the hands keep to their own jobs today), false when its own hands do the work. A household decides once for each project (and again if a contract ends); the decision is an event with its reason and numbers.
 * Mutates the town's hire book (t.hire), logs events, and (hire) does no work or payment itself: hireDays does, from tomorrow's work.
 * @param {object} w - world @param {object} t - town @param {object[][]} fams - the town's households @param {object[]} fam - this household @param {object[]} hands - its grown members at home @param {object} p - the house project
 * @returns {boolean}
 */
export function* hireOrSelf(w, t, fams, fam, hands, p) {
  if (!(p.kind === "house" || p.what === "house")) return false;
  const book = bookOf(t), head = fam[0].id, key = head + ":" + p.id, live = book.contracts[head];
  if (live && live.project === p.id) return true;
  if (live) endContract(w, t, book, live, "the project is finished"); // it hired for another project, which is done
  if (book.self[key]) return false;
  const workers = candidatesOf(w, t, fam, p, book);
  if (!workers.length) return false;
  const job = p.mend ? "mend" : p.kind === "repair" ? "repair" : "build", left = p.labor - p.done;
  const rows = hands.map(n => ({rate: diyProgress(n), value: SELF_BUILD_SHARE * dayValue(n, t)})), coin = hands.reduce((s, n) => s + n.coin, 0);
  const asks = workers.map(h => ({id: h.id, rate: workRate(h), wage: wageOf(h, t)}));
  const c = compare({left, hands: rows, workers: asks, coin}), auto = c.choice === "hire" ? {kind: "hire", to: c.best.id} : {kind: "diy"};
  const quoteOf = id => c.quotes.find(q => q.id === id);
  const incomeOf = f => f.reduce((s, n) => s + (ageOf(w, n) >= ADULT_AGE ? dayValue(n, t) : 0), 0), incomes = fams.map(incomeOf), mine = incomeOf(fam);
  const priced = c.priced && w.npcs[c.priced.id], ownTool = hands.some(n => n.tool > 0);
  const numbers = {job, left: +left.toFixed(2), selfDays: +c.selfDays.toFixed(2), selfCost: +c.selfCost.toFixed(2), coin, ownTool: ownTool ? 1 : 0, candidates: workers.length,
    ...(c.priced ? {cheapest: c.priced.price, cheapestDays: c.priced.days, cheapestWage: c.priced.wage} : {})};
  const why = {numbers, text: c.choice === "hire"
    ? "their own time would cost " + numbers.selfCost + " coin over " + numbers.selfDays + " days; " + nameOf(w.npcs[c.best.id]) + " does it for " + c.best.price + " coin (" + c.best.days + " days at " + c.best.wage + ")"
    : c.priced ? "their own time costs " + numbers.selfCost + " coin over " + numbers.selfDays + " days; the cheapest hire is " + c.priced.price + " coin" + (c.priced.price < c.selfCost ? " and they have only " + coin : "")
      : "nobody to hire"};
  let act = auto;
  const decider = hands.find(n => possessed(w, n));
  if (decider) {
    const options = [{kind: "diy"}, ...c.quotes.filter(q => q.price <= coin).slice(0, 3).map(q => ({kind: "hire", to: q.id}))];
    act = yield* order(w, t, decider, "hire", auto, options, auto, why);
  }
  const pick = act.kind === "hire" ? quoteOf(act.to) : null, h = pick ? w.npcs[pick.id] : null, rel = h ? relationOf(hands, h) : null;
  const skill = ns => ns.reduce((s, n) => s + n.skill[J.builder], 0) / ns.length;
  log(w, "hire_decision", t.id, [...hands.map(n => n.id), ...(h ? [h.id] : [])], p.cause ?? -1,
    nameOf(hands[0]) + "'s household " + (h ? "pays " + nameOf(h) + " to work on its " + (job === "build" ? "house" : job === "repair" ? "house repair" : "house mend") : "does the work on its house itself") + ": " + why.text,
    {job, choice: h ? "hire" : "diy", head, project: p.id, worker: h ? h.id : -1, rel, price: pick ? pick.price : 0, days: pick ? pick.days : 0, wage: pick ? pick.wage : 0, numbers,
     doerSkill: +skill(hands).toFixed(1), hiredSkill: h ? +h.skill[J.builder].toFixed(1) : null, doerTool: ownTool ? 1 : 0, hiredTool: h ? (h.tool > 0 ? 1 : 0) : null,
     doerValue: +(rows.reduce((s, r) => s + r.value, 0) / SELF_BUILD_SHARE / rows.length).toFixed(2), hiredValue: h ? +dayValue(h, t).toFixed(2) : null,
     incomeRank: +shareBelow(incomes, mine).toFixed(2), possessed: decider ? 1 : 0, reason: why.text});
  if (!h) { book.self[key] = 1; return false; }
  const contract = book.contracts[head] = {head, project: p.id, worker: h.id, wage: pick.wage, job, since: w.day, days: 0, paid: 0, payers: hands.map(n => n.id), rel};
  cm.record(w, {debtor: h.id, creditor: head, give: [{kind: "work", task: job + " project " + p.id, unit: "builder-day", amount: left}], ask: [{kind: "coin", amount: pick.price}], due: w.day + Math.ceil(pick.days), where: t.id, witnesses: hands.map(n => n.id), source: "hire", token: contract}); // commitments.js: the worker owes the project's labour in the project's own measure (builder-days at skill 1; the seconds at the post are not promised, they are not known), the household owes the quoted price, paid by the day
  return true;
}

/**
 * Command (generator: yields only for a possessed member, see hireOrSelf). Damage to the house a household sleeps in (damage.js: a "mend" project of that building, with its materials ready): the household mends it itself (its grown members
 * give SELF_BUILD_SHARE of their day, as selfBuild does for a house they lack) or pays one other person, by the same rule as hireOrSelf. Without the hire switch nobody but the town's builders mends a house.
 * Mutates the project (labour, crew; finished when done), the members' selfShare, the hire book and the event log. Called by sim.js plan before selfBuild.
 * @param {object} w - world @param {object} t - town @param {object[][]} fams - the town's households
 */
export function* mendOwn(w, t, fams) {
  const ids = houseIds(t);
  for (const fam of fams) {
    const home = fam[0].home, p = home >= 0 && home < ids.length ? t.projects.find(q => q.mend === ids[home] && q.what === "house" && q.ready) : null;
    const hands = p ? fam.filter(n => ageOf(w, n) >= ADULT_AGE && atHome(n)) : [];
    if (!hands.length || (hireOn() && (yield* hireOrSelf(w, t, fams, fam, hands, p)))) continue;
    for (const n of hands) {
      n.selfShare = SELF_BUILD_SHARE; p.crew[n.id] = 1; p.done += diyProgress(n);
      if (p.done >= p.labor) { finish(w, t, p); break; }
    }
  }
}

/**
 * How the book closes a contract for each reason it ends: [the worker's side, the household's side (omitted: follows the worker's)]. The work done: both done. The worker gone: the worker broke it. The project finished by others: both released.
 * The household ran out of coin: the worker's work is released and the household broke its promise to pay.
 */
const OUTCOME_OF = {"the work is done": ["done"], "the worker is gone": ["broken"], "the project is finished": ["released"], "the household ran out of coin": ["released", "broken"]};
/** Command. Throws for an end reason the book has no outcome for. */
const bad = why => { throw new Error("frontier v9 hire: no commitment outcome for the end reason " + JSON.stringify(why)); };

/** Command. A contract ends: the event says why and what it came to; the household decides afresh tomorrow (its hands, unless it hires again). */
function endContract(w, t, book, c, why) {
  delete book.contracts[c.head];
  const [outcome, asked] = OUTCOME_OF[why] ?? bad(why);
  cm.settle(w, c, outcome, why, [c.paid], asked);
  log(w, "hire_ended", t.id, [c.worker, ...c.payers.filter(id => w.npcs[id].alive)], -1, nameOf(w.npcs[c.worker]) + " worked " + c.days + " days on a " + c.job + " for the household of " + nameOf(w.npcs[c.head]) + ", paid " + c.paid + " coin (" + why + ")",
    {job: c.job, worker: c.worker, head: c.head, days: c.days, paid: c.paid, why, rel: c.rel});
}

/** The people hired today and the time share each had (hireDays sets it to 0 so their own job is not done; hireRestore puts it back after the day's work). */
const hiredToday = [];

/**
 * Command. The day's hired work, before everyone's own work: for each contract, the household pays the day's wage (the richest of its grown members pays), the hired person puts a day of labour on the project, practises
 * building, and does not do their own job today (timeShare 0 until hireRestore). A contract ends when the project is finished or gone, the worker is away or dead, or the household cannot pay the day.
 * Moves coin from household to worker (money is conserved); mutates projects, skill and the hire book.
 * @param {object} w - world
 */
export function hireDays(w) {
  for (const t of w.towns) {
    const book = t.alive && t.hire;
    if (!book) continue;
    for (const c of Object.values(book.contracts)) {
      const p = t.projects.find(q => q.id === c.project), h = w.npcs[c.worker];
      if (!p || !p.ready) { endContract(w, t, book, c, "the project is finished"); continue; }
      if (!h.alive || h.town !== t.id || !atHome(h)) { endContract(w, t, book, c, "the worker is gone"); continue; }
      const payer = c.payers.map(id => w.npcs[id]).filter(n => n.alive && n.town === t.id).reduce((a, b) => (!a || b.coin > a.coin ? b : a), null);
      if (!payer || payer.coin < c.wage) { endContract(w, t, book, c, "the household ran out of coin"); continue; }
      payOut(w, payer, h, c.wage, "hire", t.id); c.paid += c.wage; c.days++;
      p.done += workRate(h); p.crew[h.id] = 1;
      learn(w, t, h, J.builder, 1);
      hiredToday.push([h, h.timeShare]); h.timeShare = 0;
      if (p.done >= p.labor) { finish(w, t, p); endContract(w, t, book, c, "the work is done"); }
    }
  }
}

/** Command. Gives back the time share of everyone hireDays took the day from. */
export function hireRestore() { for (const [n, share] of hiredToday.splice(0)) n.timeShare = share; }
