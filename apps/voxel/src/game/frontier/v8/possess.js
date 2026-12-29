// Frontier v7 possession (report section 24): an outside agent (a harness, a language model playing a resident) gives a person's
// decisions instead of the automated policy. A possessed person's decision points are the same as everyone's (job: mind.js decide;
// trade route: sim.js trade; moving house: sim.js migrate), with the same options, rules and costs. At each one the sim logs a
// `decision` event with the order, what the automated policy would have chosen and whether they agree. In turn-based mode the day
// stops at a possessed person's decision until an order arrives (index.js step returns {waiting}); otherwise a person without an order
// keeps to what they do (stay, wait).
import {JOBS, GOODS, J, Q} from "./data.js";
import {ageOf} from "./world.js";
import {log, nameOf, edgesOf, otherEnd, marketOf} from "./sim.js";
import {roadDanger} from "./mind.js";
import {projectText} from "./projects.js";

/** Pure function. Whether person n is possessed. @example possessed({possessed: {7: {}}}, {id: 7}) // true */
export function possessed(w, n) { return !!(w.possessed && w.possessed[n.id]); }

/**
 * Pure function. Whether two orders are the same decision (kind and the fields that name what: job, master, edge, good, town, to).
 * @example sameAction({kind: "work", job: "smith"}, {kind: "work", job: "smith"}) // true
 * @example sameAction({kind: "work", job: "smith"}, {kind: "stay"}) // false
 */
export function sameAction(a, b) {
  if (!a || !b || a.kind !== b.kind) return false;
  for (const k of ["job", "master", "edge", "good", "town", "to"]) if ((a[k] ?? null) !== (b[k] ?? null)) return false;
  return true;
}

/**
 * Command (generator). The order for a possessed person at decision point `at`: the queued order, else (turn-based) yields
 * {person, at, auto, options, sheet} and takes the order sent back, else `keep`. An order not among `options` throws (it would break a
 * rule). Logs the decision event and returns the order.
 */
export function* order(w, t, n, at, auto, options, keep) {
  const slot = w.possessed[n.id];
  let act = slot.order || null;
  slot.order = null;
  if (!act && w.turnBased) act = yield {person: n.id, at, auto, options, sheet: sheetOf(w, n)};
  if (!act) act = keep;
  if (!options.some(o => sameAction(o, act))) throw new Error("frontier v8: " + nameOf(n) + " cannot " + JSON.stringify(act) + " at a " + at + " decision; options: " + JSON.stringify(options));
  const agree = sameAction(act, auto);
  slot.decisions = (slot.decisions || 0) + 1; slot.agreed = (slot.agreed || 0) + (agree ? 1 : 0);
  log(w, "decision", t.id, [n.id], -1, nameOf(n) + " (possessed) chose " + describe(act) + "; the automated policy would have chosen " + describe(auto), {person: n.id, at, action: act, auto, agree});
  return act;
}

/** Pure function. Plain words for an order. @example describe({kind: "work", job: "smith"}) // "to work as a smith" */
export function describe(a) {
  return {stay: "to stay as they are", rest: "to rest (no work)", work: "to work as a " + a.job, apprentice: "to learn the " + a.job + "'s craft from person " + a.master,
    trade: "to carry " + a.good + " along road " + a.edge, scout: "to go and look at the market along road " + a.edge, wait: "to wait at home", move: "to move house to town " + a.town}[a.kind] || JSON.stringify(a);
}

/**
 * Query. What person n knows and has, for a player's character sheet: who they are, their own beliefs (pay per job with confidence and
 * where it came from, other towns and their markets as last seen, road fears), needs, goal, plan, household and ties, and the public
 * facts of their town (prices, openings, bounties, stock against want).
 */
export function sheetOf(w, n) {
  const t = n.town >= 0 ? w.towns[n.town] : null;
  const pay = {}; JOBS.forEach((j, k) => { if (k !== J.idle && n.bp.length) pay[j] = {believed: +n.bp[k].toFixed(2), confidence: +(n.conf[k] ?? 0).toFixed(2), source: (n.why[k] || {src: "guess"}).src}; });
  const towns = Object.keys(n.bt).map(id => { const b = n.bt[id]; return {town: +id, name: w.towns[+id].name, daysOld: w.day - b.day, pay: +b.pay.toFixed(2), prices: b.price ? Object.fromEntries(GOODS.map((g, i) => [g, b.price[i]])) : null}; });
  const roads = t ? edgesOf(w, t.id).map(e => ({edge: e.id, to: w.towns[otherEnd(e, t.id)].name, fear: +roadDanger(n.br[e.id], w.day).toFixed(2)})) : [];
  const ties = Object.keys(n.ties).map(id => ({person: +id, name: nameOf(w.npcs[+id]), trust: +n.ties[id].toFixed(2), alive: w.npcs[+id].alive}));
  const m = t ? marketOf(w, t) : null;
  return {
    person: n.id, name: nameOf(n), sex: n.sex, age: Math.floor(ageOf(w, n)), town: t ? t.name : null, job: JOBS[n.job], skill: Object.fromEntries(JOBS.map((j, k) => [j, Math.floor(n.skill[k] || 0)])),
    coin: n.coin, hunger: +n.hunger.toFixed(2), fear: +n.fear.toFixed(2), health: +n.health.toFixed(2), tools: n.tool, traits: n.tr, naive: n.naive,
    need: n.need, projects: n.projects.map(p => ({kind: p.kind, subject: p.subject, text: projectText(p, w), since: p.since})), plan: n.plan, spouse: n.spouse, kids: n.kids.slice(), home: n.home, bed: n.bed, head: n.head,
    beliefs: {pay, towns, roads}, ties,
    townFacts: t ? {prices: Object.fromEntries(GOODS.map((g, i) => [g, m.price[i]])), stock: Object.fromEntries(GOODS.map((g, i) => [g, +(t.stock[i] / Q).toFixed(1)])),
      openings: Object.fromEntries(JOBS.map((j, k) => [j, t.openings[k] || 0]).filter(x => x[1] > 0)), bounties: t.bounties.filter(b => !b.filled).map(b => b.text), treasury: t.treasury} : null,
  };
}

/**
 * Command. Possession commands (adapter command): {kind: "possess", person, on}, {kind: "turns", on} (turn-based mode),
 * {kind: "act", person, action} (queues the order for their next decision), {kind: "talk", person, to} (they talk to `to` this evening,
 * both at home in the same town), {kind: "abandon_plan", person}. Returns true, or throws on a command that breaks a rule.
 */
export function possessCommand(w, cmd) {
  w.possessed = w.possessed || {};
  const n = cmd.person !== undefined ? w.npcs[cmd.person] : null;
  if (cmd.person !== undefined && (!n || !n.alive)) throw new Error("frontier v8: no living person " + cmd.person);
  if (cmd.kind === "turns") { w.turnBased = !!cmd.on; return true; }
  if (cmd.kind === "possess") { if (cmd.on) w.possessed[n.id] = w.possessed[n.id] || {order: null, talk: -1, decisions: 0, agreed: 0}; else delete w.possessed[n.id]; return true; }
  if (!w.possessed[n.id]) throw new Error("frontier v8: person " + n.id + " is not possessed");
  if (cmd.kind === "act") { w.possessed[n.id].order = cmd.action; return true; }
  if (cmd.kind === "talk") {
    const o = w.npcs[cmd.to];
    if (!o || !o.alive || o.town !== n.town || n.town < 0) throw new Error("frontier v8: " + nameOf(n) + " cannot talk to person " + cmd.to + " (not in the same town)");
    w.possessed[n.id].talk = o.id; return true;
  }
  if (cmd.kind === "abandon_plan") {
    if (!n.plan) throw new Error("frontier v8: " + nameOf(n) + " has no plan");
    log(w, "plan_failed", n.town, [n.id], n.plan.ev ?? -1, nameOf(n) + " gave up " + (n.plan.kind === "tools" ? "saving for tools" : "learning the " + JOBS[n.plan.job] + "'s craft") + ": " + (n.sex === "f" ? "she" : "he") + " chose to (possessed)", {plan: n.plan.kind});
    n.plan = null; return true;
  }
  throw new Error("frontier v8: unknown possession command " + cmd.kind);
}
