// Frontier v9 life schedule (report section 25, item 4): childhood chores beside the adults of the household, terms of apprenticeship or
// service for a first job before ADULT_AGE, and leaving the parents' house.
import {ID, JOBS, J, MIND, ADULT_AGE, DAYS_PER_YEAR} from "./data.js";
import {ageOf} from "./world.js";
import {log, nameOf, peopleOf, setJob} from "./sim.js";
import {crowdK} from "./mind.js";
import {trainBase} from "./skills.js";
import * as cm from "./commitments.js";

/**
 * Query. The adult a child helps: the first living parent or guardian in the child's town with a mixed trade (not idle, not musician).
 * @param {object} w - world
 * @param {object} n - the child
 * @returns {object|null} the adult, or null
 * @example helperOf(w, kid) // the baker mother, or null if both parents are dead or idle
 */
export function helperOf(w, n) {
  for (const id of [n.mother, n.father, n.guardian]) {
    const p = id >= 0 ? w.npcs[id] : null;
    if (p && p.alive && p.town === n.town && p.away < 0 && p.job !== J.idle && p.base && ageOf(w, p) >= ADULT_AGE && JOBS[p.job] !== "musician") return p;
  }
  return null;
}

/**
 * Command. One month of chores for a child of choreAge or older: raises the base skills of the helped adult's trade by ID.choreGain and,
 * the first time, logs an event naming the adult and the trade (n.chores holds the adult's id). Does nothing without such an adult.
 * @param {object} w - world
 * @param {object} n - the child (not yet grown, in a town)
 */
export function chores(w, n) {
  if (ageOf(w, n) < ID.choreAge) return;
  const p = helperOf(w, n);
  if (!p) return;
  trainBase(n, p.job, ID.choreGain);
  if (n.chores === p.id) return;
  n.chores = p.id;
  log(w, "chores", n.town, [n.id, p.id], -1, nameOf(n) + " helps " + nameOf(p) + " the " + JOBS[p.job] + " and learns the trade", {job: JOBS[p.job], parent: p.id});
}

/**
 * Query. Whether a young person's first job (taken from idle, before ADULT_AGE, not a control person) is a term, and with whom: the
 * master the policy found (kin or trusted: an apprenticeship) or else the most skilled non-kin worker of the chosen trade in town (skill
 * from MIND.masterSkill: service in that household). Null when there is no master, or this is not a first job.
 * @param {object} w - world
 * @param {object} n - the young person
 * @param {object} c - the chosen job {j, master, naive}
 * @returns {{kind: "apprenticed"|"service", master: object, end: number}|null} end is the day the term ends
 * @example termFor(w, kid, {j: J.smith, master: smithMother}) // {kind: "apprenticed", master: smithMother, end: day + 36}
 * @example termFor(w, kid, {j: J.smith, master: null}) // {kind: "service", master: the best non-kin smith}, or null if none is skilled enough
 */
export function termFor(w, n, c) {
  if (n.termed || c.naive || n.job !== J.idle || ageOf(w, n) >= ADULT_AGE) return null;
  const end = w.day + ID.termYears * DAYS_PER_YEAR;
  if (c.master) return {kind: "apprenticed", master: c.master, end};
  const kin = id => [n.mother, n.father, n.guardian, n.spouse].includes(id);
  const best = peopleOf(w, n.town).filter(m => m.job === c.j && m.id !== n.id && !kin(m.id) && m.away < 0 && ageOf(w, m) >= ADULT_AGE && m.skill[c.j] >= MIND.masterSkill)
    .reduce((a, m) => (!a || m.skill[c.j] > a.skill[c.j] ? m : a), null);
  return best ? {kind: "service", master: best, end} : null;
}

/**
 * Pure function. The words of a term's start event.
 * @example termText("Ann Bell", "Bo Cox", "apprenticed", "smith", 3) // "Ann Bell is apprenticed to Bo Cox the smith for 3 years"
 * @example termText("Ann Bell", "Bo Cox", "service", "baker", 3) // "Ann Bell goes into service with Bo Cox the baker for 3 years"
 */
export function termText(who, master, kind, job, years) {
  return who + (kind === "service" ? " goes into service with " : " is apprenticed to ") + master + " the " + job + " for " + years + " years";
}

/**
 * Command. Ends the term of n: n.term and the apprenticeship link are cleared, an event term_end names the master and the outcome.
 * Outcomes (real states at the end): "stays on" (they learned the trade, MIND.apprenticeDone, and the town has room for another hand of it,
 * crowdK >= 1); "goes home" (otherwise, a parent or guardian at home has a trade: they take it up beside them); "set free" (otherwise, and
 * whenever the master dies or the person leaves the trade early: they keep their job and decide freely).
 * @param {object} w - world
 * @param {object} n - the person with a term
 * @param {string} reason - why it ends now ("term over", "master died", "left the trade")
 */
function endTerm(w, n, reason) {
  const at = n.town >= 0 ? n.town : n.origin, t = w.towns[at], /* a bandit (town -1) ends the term where they came from */ {master, job} = n.term, m = w.npcs[master], j = job, early = reason !== "term over";
  const room = crowdK(t.need[j], peopleOf(w, t.id).filter(p => p.job === j).length) >= 1, learned = n.skill[j] >= MIND.apprenticeDone, home = helperOf(w, n);
  const outcome = early ? "set free" : learned && room ? "stays on" : home ? "goes home" : "set free";
  if (n.plan && n.plan.kind === "apprentice" && n.plan.master === master) n.plan = null;
  cm.settle(w, n.term, early ? "broken" : "done", reason); // commitments.js: a served term is done; leaving the trade breaks it; a dead master already released it (closeFor)
  n.term = null;
  if (learned && m.alive) m.taught++;
  if (outcome === "goes home") setJob(w, t, n, home.job, true);
  const why = outcome === "stays on" ? "learned the trade (skill " + Math.floor(n.skill[j]) + ") and the town has room for another " + JOBS[j] : outcome === "goes home" ? "returns to " + nameOf(home) + "'s household and takes up the " + JOBS[home.job] : early ? reason : "term over, free to choose their trade";
  log(w, "term_end", at, [n.id, master], -1, nameOf(n) + "'s term with " + nameOf(m) + " the " + JOBS[j] + " ends: " + outcome + " (" + why + ")", {outcome, reason, job: JOBS[j], skill: Math.floor(n.skill[j])});
}

/**
 * Command. One month of a term: it ends when its years are over, the master dies, or the person has left the trade.
 * @param {object} w - world
 * @param {object} n - the person (does nothing without n.term)
 */
export function term(w, n) {
  if (!n.term) return;
  if (!w.npcs[n.term.master].alive) endTerm(w, n, "master died");
  else if (n.job !== n.term.job) endTerm(w, n, "left the trade");
  else if (w.day >= n.term.end) endTerm(w, n, "term over");
}

/**
 * Query. Whether n has just left the household of their parents: a grown unmarried person whose household head is now themselves while
 * it was a parent's (homes() gives a grown child a bed in the parents' house only while one is free).
 * @param {object} w - world
 * @param {object} n - the person (n.head already updated)
 * @param {number} was - the head id of their household before
 * @returns {boolean}
 * @example leftHome(w, grownDaughter, motherId) // true once the house is full and she heads her own household
 */
export function leftHome(w, n, was) {
  return !n.leftHome && was >= 0 && was !== n.id && n.head === n.id && n.spouse < 0 && ageOf(w, n) >= ADULT_AGE
    && [n.mother, n.father, n.guardian].some(id => id >= 0 && (id === was || w.npcs[id].spouse === was));
}

/** Command. Logs the first time n leaves their parents' household (n.leftHome), naming the parents still living in town. */
export function noteLeftHome(w, n, was) {
  n.leftHome = true;
  const parents = [n.mother, n.father, n.guardian].filter(id => id >= 0 && w.npcs[id].alive && w.npcs[id].town === n.town);
  const parent = parents.find(id => id === was || w.npcs[id].spouse === was) ?? parents[0]; // the parent or guardian whose household it was (the head may be the parent's spouse)
  const relation = parent === n.mother ? "mother" : parent === n.father ? "father" : "guardian";
  log(w, "left_home", n.town, [n.id, ...parents], -1, nameOf(n) + " left the household of their " + relation + " " + nameOf(w.npcs[parent ?? was]) + ": the house has no free bed", {head: was, parent: parent ?? was, relation});
}
