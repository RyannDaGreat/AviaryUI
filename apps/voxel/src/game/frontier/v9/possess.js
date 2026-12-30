// Frontier v7 possession (report section 24): an outside agent (a harness, a language model playing a resident) gives a person's
// decisions instead of the automated policy. A possessed person's decision points are the same as everyone's (job: mind.js decide;
// trade route: sim.js trade; moving house: sim.js migrate), with the same options, rules and costs. At each one the sim logs a
// `decision` event with the order, what the automated policy would have chosen, why (its reason and numbers) and whether they agree. Item 6
// (report 25.2): performers, retired people, bandits, fireworks trips and voluntary project drops are decision points too. In turn-based mode the day
// stops at a possessed person's decision until an order arrives (index.js step returns {waiting}); otherwise a person without an order
// keeps to what they do (stay, wait).
import {aJob, JOBS, GOODS, J, Q} from "./data.js";
import {ageOf} from "./world.js";
import {log, nameOf, edgesOf, otherEnd, marketOf, peopleOf, larderOf} from "./sim.js";
import {roadDanger, talkTo} from "./mind.js";
import {projectText} from "./projects.js";
import {split} from "./beliefs.js";

/** Pure function. Whether person n is possessed. @example possessed({possessed: {7: {}}}, {id: 7}) // true */
export function possessed(w, n) { return !!(w.possessed && w.possessed[n.id]); }

/**
 * Pure function. Whether two orders are the same decision (kind and the fields that name what: job, master, edge, good, town, to, project).
 * @example sameAction({kind: "work", job: "smith"}, {kind: "work", job: "smith"}) // true
 * @example sameAction({kind: "work", job: "smith"}, {kind: "stay"}) // false
 * @example sameAction({kind: "drop", project: "court:4"}, {kind: "drop", project: "court:5"}) // false
 */
export function sameAction(a, b) {
  if (!a || !b || a.kind !== b.kind) return false;
  for (const k of ["job", "master", "edge", "good", "town", "to", "project"]) if ((a[k] ?? null) !== (b[k] ?? null)) return false;
  return true;
}

/**
 * Pure function. Whether `why` is a policy reason a decision may be logged with: words plus the numbers the policy used.
 * @example isReason({text: "pays 8 against 6", numbers: {stay: 6}}) // true
 * @example isReason({text: "pays more"}) // false
 */
export function isReason(why) { return !!why && typeof why.text === "string" && why.text.length > 0 && !!why.numbers && typeof why.numbers === "object" && Object.keys(why.numbers).length > 0; }

/**
 * Command (generator). The order for a possessed person at decision point `at`: the queued order, else (turn-based) yields
 * {person, at, auto, options, why, sheet} and takes the order sent back, else `keep`. `why` ({text, numbers}) is the automated policy's
 * own reason for `auto` (what it would have chosen, including "stay") with the numbers it used; the sheet shows the same object, and the
 * decision event logs it (data.reason, data.numbers) whatever the villager chooses. A missing reason throws (item 6, H4). An order not
 * among `options` throws (it would break a rule). Logs the decision event and returns the order.
 */
export function* order(w, t, n, at, auto, options, keep, why) {
  if (!isReason(why)) throw new Error("frontier v9: a " + at + " decision of " + nameOf(n) + " has no policy reason with numbers: " + JSON.stringify(why));
  const slot = w.possessed[n.id];
  slot.policy = {day: w.day, at, auto, reason: why.text, numbers: why.numbers};
  let act = slot.order || null;
  slot.order = null;
  if (!act && w.turnBased) act = yield {person: n.id, at, auto, options, why: slot.policy, sheet: sheetOf(w, n)};
  if (!act) act = keep;
  if (act.kind === "else") { // v8: the villager wants something the sim has no verb for: logged as an unexpressed intent, the sim takes the fallback among the legal options
    expressIntent(w, n, at, act.text, keep);
    act = keep;
  }
  if (!options.some(o => sameAction(o, act))) throw new Error("frontier v9: " + nameOf(n) + " cannot " + JSON.stringify(act) + " at a " + at + " decision; options: " + JSON.stringify(options));
  const agree = sameAction(act, auto);
  slot.decisions = (slot.decisions || 0) + 1; slot.agreed = (slot.agreed || 0) + (agree ? 1 : 0);
  const before = n.reason; // n.reason (their latest decision event) is read by the sim (despairOf): an order that agrees with the policy must change nothing, so it keeps the policy's own event
  log(w, "decision", t.id, [n.id], -1, nameOf(n) + " (possessed) chose " + describe(act) + "; the automated policy would have chosen " + describe(auto) + ": " + why.text,
    {person: n.id, at, action: act, auto, agree, reason: why.text, numbers: why.numbers});
  if (agree) n.reason = before;
  return act;
}

/**
 * Command. A villager says what they wanted to do that the sim cannot express (free text), at a decision point (`at`: job, move, trade...)
 * or at an evening check-in (`at`: checkin). Logs event unexpressed_intent {at, text, fallback}; the sim acts on nothing. The proposals
 * ledger (tests/frontier/intents.mjs, agents/reports/frontier_proposals.json) classifies these texts into verbs the sim has and new ones.
 */
export function expressIntent(w, n, at, text, fallback = null) {
  if (typeof text !== "string" || !text.trim()) throw new Error("frontier v9: an unexpressed intent needs text");
  return log(w, "unexpressed_intent", n.town, [n.id], -1, nameOf(n) + " (possessed) wanted something else at a " + at + " decision: " + text, {person: n.id, at, text, fallback});
}
/**
 * Pure function. Plain words for an order.
 * @example describe({kind: "work", job: "smith"}) // "to work as a smith"
 * @example describe({kind: "drop", project: "court:4"}) // "to give up the project court:4"
 */
export function describe(a) {
  return {stay: "to stay as they are", rest: "to rest (no work)", work: "to work as " + aJob(JOBS.indexOf(a.job)), apprentice: "to learn the " + a.job + "'s craft from person " + a.master,
    trade: "to carry " + a.good + " along road " + a.edge, scout: "to go and look at the market along road " + a.edge, wait: "to wait at home", move: "to move house to town " + a.town,
    drop: "to give up the project " + a.project, trip: "to take the family to the fireworks in town " + a.to, leave: "to leave the bandit camp", give: "to give coin to person " + a.to, diy: "to do the house work themselves", hire: "to pay person " + a.to + " to do the house work"}[a.kind] || JSON.stringify(a);
}

/**
 * Query. Who already practises each trade in town t, other than `self`: {trade: {count, names}} for the trades someone practises (idle is no trade).
 * People on the road count (their work is here). Lets a person see what the town has before they ask what it lacks.
 * @example practisingIn(w, w.towns[0], n) // {farmer: {count: 3, names: ["Ada Reed", "Gus Stone", "Ivo Dale"]}, baker: {count: 1, names: ["Nell Holt"]}}
 */
export function practisingIn(w, t, self) {
  const out = {};
  for (const p of peopleOf(w, t.id)) {
    if (p === self || p.job === J.idle) continue;
    const entry = (out[JOBS[p.job]] ??= {count: 0, names: []});
    entry.count++; entry.names.push(nameOf(p));
  }
  return out;
}

/**
 * Query. What person n knows and has, for a player's character sheet: who they are, their own beliefs (pay per job with confidence and
 * where it came from, other towns and their markets as last seen, road fears), needs, goal, plan, household and ties, and the public
 * facts of their town (prices, openings, bounties, stock against want, who practises each trade there: practising).
 */
export function sheetOf(w, n) {
  const t = n.town >= 0 ? w.towns[n.town] : null, slot = w.possessed && w.possessed[n.id];
  const pay = {}, {known, unknown} = split(n); for (const b of known) pay[b.job] = {believed: b.pay, confidence: b.confidence, source: b.src};
  const towns = Object.keys(n.bt).map(id => { const b = n.bt[id]; return {town: +id, name: w.towns[+id].name, daysOld: w.day - b.day, pay: +b.pay.toFixed(2), prices: b.price ? Object.fromEntries(GOODS.map((g, i) => [g, b.price[i]])) : null}; });
  const roads = t ? edgesOf(w, t.id).map(e => ({edge: e.id, to: w.towns[otherEnd(e, t.id)].name, fear: +roadDanger(n.br[e.id], w.day).toFixed(2)})) : [];
  const ties = Object.keys(n.ties).map(id => ({person: +id, name: nameOf(w.npcs[+id]), trust: +n.ties[id].toFixed(2), alive: w.npcs[+id].alive}));
  const m = t ? marketOf(w, t) : null;
  return {
    person: n.id, name: nameOf(n), sex: n.sex, age: Math.floor(ageOf(w, n)), town: t ? t.name : null, job: JOBS[n.job], skill: Object.fromEntries(JOBS.map((j, k) => [j, Math.floor(n.skill[k] || 0)])),
    coin: n.coin, hunger: +n.hunger.toFixed(2), fear: +n.fear.toFixed(2), health: +n.health.toFixed(2), tools: n.tool, traits: n.tr, naive: n.naive,
    need: n.need, projects: n.projects.map(p => ({kind: p.kind, subject: p.subject, text: projectText(p, w), since: p.since})), plan: n.plan, spouse: n.spouse, kids: n.kids.slice(), home: n.home, bed: n.bed, head: n.head,
    beliefs: {pay, unknown, towns, roads}, ties,
    ...(n.hold ? {household: larderOf(w, n)} : {}), // v8 goods.js: members, store, coin and the larder (what the household holds)
    activity: n.activity ? n.activity.view() : null, // v8 step A: what they did this block and why, with numbers
    policy: slot ? slot.policy ?? null : null, lastTalk: slot ? slot.lastTalk ?? null : null, // item 6: the policy's own reason and numbers for this decision (the same object the decision event logs), and what the last talk said
    townFacts: t ? {prices: Object.fromEntries(GOODS.map((g, i) => [g, m.price[i]])), stock: Object.fromEntries(GOODS.map((g, i) => [g, +(t.stock[i] / Q).toFixed(1)])),
      openings: Object.fromEntries(JOBS.map((j, k) => [j, t.openings[k] || 0]).filter(x => x[1] > 0)), practising: practisingIn(w, t, n), bounties: t.bounties.filter(b => !b.filled).map(b => b.text), listed: Object.fromEntries(GOODS.map((g, i) => [g, +(t.claims[i].reduce((s, c) => s + c[1], 0) / Q).toFixed(1)]))} : null, // v9: units for sale on the stall per good (no treasury)
  };
}

/**
 * Command. Possession commands (adapter command): {kind: "possess", person, on}, {kind: "turns", on} (turn-based mode),
 * {kind: "act", person, action} (queues the order for their next decision; action {kind: "else", text} says what they wanted that the sim has no verb for), {kind: "intent", person, text, at} (same, outside a decision: an evening check-in), {kind: "talk", person, to} (they talk to `to` now,
 * both at home in the same town: the listener hears them as in an evening talk; returns {to, name, said: [what was passed on], nothing, trust: {before, after}, coin}, also kept
 * as lastTalk on the sheet), {kind: "abandon_plan", person}. Returns true (the intent command: the event index; talk: the result), or throws on a command that breaks a rule.
 */
export function possessCommand(w, cmd) {
  w.possessed = w.possessed || {};
  const n = cmd.person !== undefined ? w.npcs[cmd.person] : null;
  if (cmd.person !== undefined && (!n || !n.alive)) throw new Error("frontier v9: no living person " + cmd.person);
  if (cmd.kind === "turns") { w.turnBased = !!cmd.on; return true; }
  if (cmd.kind === "possess") { if (cmd.on) w.possessed[n.id] = w.possessed[n.id] || {order: null, decisions: 0, agreed: 0}; else delete w.possessed[n.id]; return true; }
  if (!w.possessed[n.id]) throw new Error("frontier v9: person " + n.id + " is not possessed");
  if (cmd.kind === "act") { w.possessed[n.id].order = cmd.action; return true; } // action may be {kind: "else", text}: an unexpressed intent, the fallback option is taken
  if (cmd.kind === "intent") return expressIntent(w, n, cmd.at || "checkin", cmd.text); // v8: an evening check-in answer to "what did you want to do that you could not"; returns the event index
  if (cmd.kind === "talk") {
    const o = w.npcs[cmd.to];
    if (!o || !o.alive || o.town !== n.town || n.town < 0 || n.away >= 0 || o.away >= 0) throw new Error("frontier v9: " + nameOf(n) + " cannot talk to person " + cmd.to + " (not both at home in the same town)");
    return w.possessed[n.id].lastTalk = {day: w.day, ...talkTo(w, w.towns[n.town], n, o)};
  }
  if (cmd.kind === "abandon_plan") {
    if (!n.plan) throw new Error("frontier v9: " + nameOf(n) + " has no plan");
    log(w, "plan_failed", n.town, [n.id], n.plan.ev ?? -1, nameOf(n) + " gave up " + (n.plan.kind === "tools" ? "saving for tools" : "learning the " + JOBS[n.plan.job] + "'s craft") + ": " + (n.sex === "f" ? "she" : "he") + " chose to (possessed)", {plan: n.plan.kind});
    n.plan = null; return true;
  }
  throw new Error("frontier v9: unknown possession command " + cmd.kind);
}
