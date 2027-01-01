// Frontier v9 projects (report section 25, item 2): what a person is doing about a named person or thing. They replace v7's goal menu
// (comfort, friends, family...) and its yearly resets. A project is created by a trigger in the person's own life, lasts until it is
// done, a real deadline ends it (the subject dies or leaves, the camp is cleared by someone else) or the person gives it up for a
// logged reason that changes them (a trait or value, a memory). A finished or dropped project is never set again for the same subject.
// project = {kind, subject: {type: "person" | "thing", id | name}, since, step, ev, ...kind fields}
import {aJob, JOBS, J, ID, MIND, ADULT_AGE, WORK_AGE, DAYS_PER_YEAR, COMFORT_BUFFER, G, MARRY_GAP, MARRY_MAX_AGE, BUILD} from "./data.js";
import {ageOf} from "./world.js";
import {log, nameOf, peopleOf, addProject} from "./sim.js";
import {payOut} from "./economy.js";
import {remember, tie, comfortCoin} from "./mind.js";
import {mutual, kinOf, nextValue} from "./identity.js";
import {curved, curveYes} from "./curves.js";


export const PROJECT_KINDS = ["court", "raise", "master", "workshop", "teach", "avenge", "befriend", "rest"];

/** Pure function. A person's pronoun. @example they({sex: "f", gender: "f"}) // "she" */
export const they = n => (n.gender === "f" ? "she" : n.gender === "m" ? "he" : "they");

/** Pure function. Key of a project's subject (for the never-again list). @example subjectKey({kind: "court", subject: {type: "person", id: 4}}) // "court:4" */
export function subjectKey(p) { return p.kind + ":" + (p.subject.id ?? p.subject.name); }

/**
 * Pure function. A project in plain words.
 * @example projectText({kind: "master", subject: {type: "thing", id: 7}}, w) // "to become a master smith"
 */
export function projectText(p, w) {
  const who = p.subject.type === "person" ? nameOf(w.npcs[p.subject.id]) : "";
  return {court: "to win " + who + " and marry", raise: "to raise " + who + " and give " + (w.npcs[p.subject.id] && w.npcs[p.subject.id].gender === "f" ? "her" : "them") + " a start", master: "to become a master " + JOBS[p.subject.id],
    workshop: "to pay for a new " + JOBS[p.subject.id] + "s' workshop", teach: "to teach the craft to " + who, avenge: "to see the bandits who robbed " + "them" + " gone", befriend: "to become friends with " + who, rest: "to stop work and rest"}[p.kind];
}

const alive = (w, id) => id >= 0 && w.npcs[id].alive;
const dependants = (w, n) => n.kids.filter(id => alive(w, id) && ageOf(w, w.npcs[id]) < ADULT_AGE && (w.npcs[id].guardian === n.id || w.npcs[id].mother === n.id || w.npcs[id].father === n.id));

/** Query. The best person in town t for n to court: unmarried adult, may love each other, near in age, not kin, with the most trust (at least ID.courtTie). Null if none. */
function courtee(w, t, n) {
  let best = null;
  for (const m of peopleOf(w, t.id)) {
    if (m === n || ageOf(w, m) < ADULT_AGE || alive(w, m.spouse) || !mutual(n, m) || kinOf(n, m) || Math.abs(ageOf(w, m) - ageOf(w, n)) > MARRY_GAP) continue;
    const v = n.ties[m.id] || 0;
    if (v >= ID.courtTie && (!best || v > (n.ties[best.id] || 0))) best = m;
  }
  return best;
}

/** Query. A person in town t whom n could teach job j to: aged 12 to 30, not yet skilled in j (below MIND.apprenticeDone), kin or trusted. Null if none. */
function pupil(w, t, n, j) {
  let best = null;
  for (const m of peopleOf(w, t.id)) {
    const age = ageOf(w, m);
    if (m === n || age < ID.pupilAge[0] || age > ID.pupilAge[1] || m.skill[j] >= MIND.apprenticeDone || m.naive) continue;
    const v = (kinOf(n, m) ? ID.kinTie : 0) + (m.ties[n.id] || 0) + (n.ties[m.id] || 0);
    if (v > 0 && (!best || v > best.v)) best = {m, v};
  }
  return best && best.m;
}

/**
 * Pure function. Whether m is kin of n: spouse, child, parent or a sibling (a shared mother or father).
 * @example isKin({id: 1, spouse: 2, kids: [], mother: 5, father: 6}, {id: 2, spouse: 1, kids: [], mother: 8, father: 9}) // true
 * @example isKin({id: 1, spouse: -1, kids: [], mother: 5, father: 6}, {id: 3, spouse: -1, kids: [], mother: 5, father: 7}) // true (half sibling)
 */
export function isKin(n, m) {
  return n.spouse === m.id || n.kids.includes(m.id) || m.kids.includes(n.id) || (n.mother >= 0 && n.mother === m.mother) || (n.father >= 0 && n.father === m.father);
}

/** Query. A person in town t, not kin (kin are loved already), whom n knows a little (trust above zero, below MIND.friendTie), not yet a friend, most trusted first. Null if none. */
function acquaintance(w, t, n) {
  let best = null;
  for (const m of peopleOf(w, t.id)) {
    const v = n.ties[m.id] || 0;
    if (m !== n && !(ID.fix.kin && isKin(n, m)) && v > 0 && v < MIND.friendTie && ageOf(w, m) >= ADULT_AGE && (!best || v > n.ties[best.id])) best = m;
  }
  return best;
}

/**
 * Query. The project n would set now (at most one per call), or null: the first of PROJECT_KINDS whose trigger holds and which they
 * do not hold and have not finished or dropped for that subject. Triggers: court (single, a person they trust and may love, and they
 * hold family or are kind), raise (a child to bring up), master (skilled in their trade and drawn to it: calling, craft value or
 * patience), workshop (skilled, holds wealth or community, can pay), teach (skilled, kind or community, a pupil near), avenge
 * (robbed by a camp still there), befriend (sociable and nobody close at all), rest (old and comfortable).
 */
export function nextProject(w, t, n) {
  const age = ageOf(w, n), has = k => n.projects.some(p => p.kind === k), fresh = (kind, subject) => !n.finished.includes(subjectKey({kind, subject}));
  const mk = (kind, subject, extra = {}) => ({kind, subject, since: w.day, step: 0, ...extra});
  const job = n.job !== J.idle ? n.job : -1, skilled = job >= 0 ? n.skill[job] : 0, single = !alive(w, n.spouse);
  // curves (curves.js): a trait or value test becomes one draw on a five-point curve, made once for each subject (a person, or a trade for master) and kept (when 0), the value route for a person who holds the value
  const pick = (curve, valueCurve, held, subject) => curveYes(w.seed, held ? valueCurve : curve, n, subject, 0).yes;
  if (!has("court") && single && age >= ADULT_AGE && age < MARRY_MAX_AGE && (curved("court") || n.values.includes("family") || n.tr.kind > ID.courtKind)) {
    const m = courtee(w, t, n);
    if (m && fresh("court", {id: m.id}) && (!curved("court") || pick("court", "court_family", n.values.includes("family"), m.id))) return mk("court", {type: "person", id: m.id});
  }
  const kids = dependants(w, n);
  if (!has("raise") && kids.length && fresh("raise", {id: kids[0]})) return mk("raise", {type: "person", id: kids[0]}, {coin: Math.ceil(ID.startShare * comfortCoin(t))});
  if (!has("master") && job >= 0 && skilled >= ID.masterFrom && !n.mastered.includes(job) && (curved("master") || n.calling === job || n.values.includes("craft") || n.tr.patient > ID.patientMaster) && age < ID.masterUntil
    && (!curved("master") || pick("master", "master_craft", n.calling === job || n.values.includes("craft"), job))) return mk("master", {type: "thing", id: job}); // curves: a calling counts as the craft value (the measurement had no calling card: assumption)
  if (!has("workshop") && job >= 0 && skilled >= MIND.masterSkill && (n.values.includes("wealth") || n.values.includes("community")) && n.coin >= MIND.workshopGoal / 2 && fresh("workshop", {id: job})) return mk("workshop", {type: "thing", id: job}, {coin: MIND.workshopGoal});
  if (!has("teach") && job >= 0 && skilled >= MIND.masterSkill && (curved("teach") || n.values.includes("community") || n.tr.kind > ID.teachKind)) {
    const m = pupil(w, t, n, job);
    if (m && fresh("teach", {id: m.id}) && (!curved("teach") || pick("teach", "teach_community", n.values.includes("community"), m.id))) return mk("teach", {type: "person", id: m.id}, {job});
  }
  const hurt = !has("avenge") && n.mem.slice().reverse().find(r => r.kind === "robbed" && r.ev >= 0 && w.camps[w.events[r.ev].data.camp] && w.camps[w.events[r.ev].data.camp].cleared < 0);
  if (hurt) return mk("avenge", {type: "thing", id: w.events[hurt.ev].data.camp, name: "camp " + w.events[hurt.ev].data.camp}, {event: hurt.ev});
  if (!has("befriend") && (curved("befriend") || n.values.includes("community") || n.tr.social > ID.befriendSocial) && age >= ADULT_AGE) {
    const m = curved("befriend") && Object.values(n.ties).some(v => v >= MIND.friendTie) ? null : acquaintance(w, t, n); // curves: nobody close at all is checked first (cheap), the scan only for the lonely
    if (m && fresh("befriend", {id: m.id}) && !Object.values(n.ties).some(v => v >= MIND.friendTie) && (!curved("befriend") || pick("befriend", "befriend_community", n.values.includes("community"), m.id))) return mk("befriend", {type: "person", id: m.id});
  }
  if (!has("rest") && age >= MIND.retireAge && n.coin >= COMFORT_BUFFER && job >= 0 && n.need === "rest") return mk("rest", {type: "thing", name: "rest"});
  return null;
}

/** Years between the checkpoints at which a courtship is weighed against giving up (the models were asked at 4 and at 8 years; curves.js). Invented, not approved by owner. */
export const COURT_CHECK_YEARS = 4;
/**
 * Query. Whether n, courting s for `years`, gives up now (switch curves): at every COURT_CHECK_YEARS a draw on the patience curve (drop_court4 at the first checkpoint,
 * drop_court8 at the later ones) fixed for that checkpoint, so it is the same answer every month of it. Before the first checkpoint: never.
 * @example dropsCourt(w, {id: 1, tr: {patient: 0.1}}, {id: 2}, 3.9) // false
 */
export function dropsCourt(w, n, s, years) {
  const k = Math.floor(years / COURT_CHECK_YEARS);
  return k >= 1 && curveYes(w.seed, k === 1 ? "drop_court4" : "drop_court8", n, s.id, k).yes;
}

/**
 * Query. What has happened to each of n's projects: [{p, outcome: "done" | "ended" | "drop", reason, voluntary}]. done: its aim is met.
 * ended: a real deadline (the subject died or left, the camp is cleared by others, they are no longer able). drop: they give it up
 * (voluntary: true) after its patience ran out. Nothing here changes the world.
 */
export function verdicts(w, t, n) {
  const out = [], d = w.day, years = p => (d - p.since) / DAYS_PER_YEAR, who = p => (p.subject.type === "person" ? w.npcs[p.subject.id] : null);
  for (const p of n.projects) {
    const s = who(p), v = (outcome, reason, voluntary = false) => out.push({p, outcome, reason, voluntary});
    if (s && !s.alive) { v("ended", nameOf(s) + " died"); continue; }
    if (p.kind === "court") {
      if (alive(w, n.spouse)) v(n.spouse === s.id ? "done" : "ended", n.spouse === s.id ? "married " + nameOf(s) : nameOf(s) + " married " + nameOf(w.npcs[n.spouse]));
      else if (alive(w, s.spouse)) v("ended", nameOf(s) + " married " + nameOf(w.npcs[s.spouse]));
      else if (s.town !== n.town) v("ended", nameOf(s) + " moved away");
      else if (curved("drop_court4") ? dropsCourt(w, n, s, years(p)) : years(p) >= ID.courtYears * (0.5 + n.tr.patient)) v("drop", "nothing came of it in " + Math.floor(years(p)) + " years", true);
    } else if (p.kind === "raise") {
      if (!dependants(w, n).length) v("done", "the children are grown");
    } else if (p.kind === "master") {
      if (n.job !== p.subject.id) v("drop", "now works as " + aJob(n.job) + " instead", true);
      else if (n.skill[p.subject.id] >= MIND.masterGoal) v("done", "became a master " + JOBS[p.subject.id] + " (skill " + Math.floor(n.skill[p.subject.id]) + ")");
    } else if (p.kind === "workshop") {
      if (n.coin >= p.coin) v("done", "has the " + p.coin + " coin");
      else if (n.job !== p.subject.id) v("ended", "no longer works as " + aJob(p.subject.id));
      else if (years(p) >= ID.shopYears) v("drop", "could not put by " + p.coin + " coin in " + ID.shopYears + " years (has " + n.coin + ")", true);
    } else if (p.kind === "teach") {
      if (s.skill[p.job] >= MIND.apprenticeDone) v("done", nameOf(s) + " has learned the " + JOBS[p.job] + "'s craft");
      else if (s.town !== n.town) v("ended", nameOf(s) + " moved away");
      else if (n.job !== p.job) v("ended", "no longer works as " + aJob(p.job));
      else if (years(p) >= ID.teachYears) v("drop", nameOf(s) + " did not take to it in " + ID.teachYears + " years", true);
    } else if (p.kind === "avenge") {
      const camp = w.camps[p.subject.id];
      if (camp.cleared >= 0) v("done", "the camp that robbed " + they(n) + " is cleared");
      else if (years(p) >= ID.avengeYears * (0.5 + n.tr.patient)) v("drop", "has put the robbery behind " + they(n) + " after " + Math.floor(years(p)) + " years", true);
    } else if (p.kind === "befriend") {
      if ((n.ties[s.id] || 0) >= MIND.friendTie) v("done", nameOf(s) + " is a friend now");
      else if (s.town !== n.town) v("ended", nameOf(s) + " moved away");
      else if (years(p) >= ID.befriendYears) v("drop", "never grew close to " + nameOf(s), true);
    } else if (p.kind === "rest" && p.step < 1 && n.job === J.idle) p.step = 1;
  }
  return out;
}

/** Command. Nudges a trait of n by dx, kept in [0, 1] (people change a little, rarely). */
function nudge(n, k, dx) { n.tr[k] = Math.min(1, Math.max(0, n.tr[k] + dx)); }

/**
 * Command. What finishing or losing a project does to the person (returns the effect in words, for the event): done master: they
 * are what they strove for (it becomes their calling and craft joins their values); a lost person (court failed, child or pupil
 * died, friend gone): grief, a memory of loss and a little less sociability; given up master: craft leaves their values; a camp
 * given up: a little less bold; done raise: a start for the child is handed over by endProject.
 */
function changeOf(w, n, v, ev) {
  const {p, outcome} = v, lost = outcome !== "done", s = p.subject.type === "person" ? w.npcs[p.subject.id] : null;
  if (p.kind === "master" && !lost) { n.mastered.push(p.subject.id); n.calling = p.subject.id; if (!n.values.includes("craft")) { if (n.values.length >= ID.maxValues) n.values.pop(); n.values.push("craft"); } remember(w, n, "done", ev); return "calling is now the " + JOBS[p.subject.id] + "'s craft"; } // the craft replaces their last value when they already hold the most
  if (p.kind === "master") { if (n.values.includes("craft")) { n.values = n.values.filter(x => x !== "craft"); n.values.push(nextValue(n)); } if (n.calling === p.subject.id) n.calling = -1; return "no longer lives for the craft"; }
  if (lost && s && p.kind !== "teach") { remember(w, n, "loss", ev); nudge(n, "social", -ID.nudge); tie(n, s.id, -ID.nudge); return "carries the loss (less sociable)"; }
  if (lost && p.kind === "avenge") { nudge(n, "bold", -ID.nudge); return "less bold"; }
  if (!lost) { remember(w, n, "done", ev); return "remembers it"; }
  return "";
}

/**
 * Command. Ends project p of person n with a logged reason and its effect on them (event plan_done, or plan_failed when it ended or
 * was dropped; data.goal = the project kind, data.subject, data.reason, data.effect). A raise that is done hands the children's
 * start: the project's coin, as far as the parent keeps COMFORT_BUFFER, to the youngest of the grown children. The subject is never
 * proposed to n again.
 */
export function endProject(w, t, n, v) {
  const {p, outcome, reason} = v;
  n.projects = n.projects.filter(x => x !== p);
  n.finished.push(subjectKey(p));
  if (p.kind === "workshop" && outcome === "done") payWorkshop(w, t, n, p);
  const ev = log(w, outcome === "done" ? "plan_done" : "plan_failed", t.id, [n.id, ...(p.subject.type === "person" ? [p.subject.id] : [])], p.ev ?? -1,
    nameOf(n) + (outcome === "done" ? " finished " : outcome === "ended" ? " could no longer go on with " : " gave up ") + projectText(p, w).replace(/^to /, "") + ": " + reason, {goal: p.kind, plan: p.kind, subject: p.subject, reason, outcome});
  const effect = changeOf(w, n, v, ev);
  w.events[ev].data.effect = effect;
  return ev;
}

/**
 * Command. Sets a new project (nextProject) for n if one is due, logging why (event plan_set with the trigger in words). A court
 * project also makes the other aware (a trust nudge, as courting does), and a teach project offers the pupil a place at their side.
 */
export function startProject(w, t, n) {
  const p = nextProject(w, t, n);
  if (!p) return null;
  const s = p.subject.type === "person" ? w.npcs[p.subject.id] : null;
  p.ev = log(w, "plan_set", t.id, [n.id, ...(s ? [s.id] : [])], -1, nameOf(n) + " wants " + projectText(p, w), {goal: p.kind, plan: p.kind, subject: p.subject});
  n.projects.push(p);
  if (p.kind === "court" || p.kind === "teach") { tie(s, n.id, ID.nudge); tie(n, s.id, ID.nudge); }
  if (p.kind === "workshop" && n.coin >= p.coin) p.coin = Math.min(p.coin, n.coin);
  return p;
}

/**
 * Command. The yearly effects of holding projects that act on the world: a workshop paid for when done (coin goes to the town, a
 * workshop of the trade is begun); raise: nothing daily here (the start is handed over when a child comes of age, see comeOfAge in
 * sim.js, through giveStart).
 */
export function payWorkshop(w, t, n, p) {
  // v9: no treasury takes the price: the workshop is the owner's own project (p.owner), they pay its builders and the makers of its materials themselves, up to its price (commons.js fundersOf)
  if (ID.v9.shop && t.projects.some(x => x.kind === "workplace" && x.job === p.subject.id)) return; // switch shop: one workshop of a trade under way at a time; the households of the trade already fund it
  addProject(t, {kind: "workplace", job: p.subject.id, cause: p.ev, owner: n.id, price: p.coin}, BUILD.workplace);
}

/**
 * Command. A child comes of age: each parent or guardian holding a raise project hands over its start (the coin they put by, at most what they
 * have above COMFORT_BUFFER), once per child. Returns the coin handed over.
 */
export function giveStart(w, t, child) {
  let total = 0;
  for (const id of [child.mother, child.father, child.guardian]) {
    if (!alive(w, id)) continue;
    const p = w.npcs[id], r = p.projects.find(x => x.kind === "raise");
    if (!r) continue;
    const gift = Math.max(0, Math.min(r.coin, p.coin - COMFORT_BUFFER));
    payOut(w, p, child, gift, "start", t.id); total += gift;
  }
  return total;
}

/** Pure function. Coin n is putting by for a project (raise: a start for the children; workshop: its price), 0 if none. @example savingFor({projects: [{kind: "raise", coin: 30}], coin: 5}) // 30 */
export function savingFor(n) {
  let c = 0;
  for (const p of n.projects) if ((p.kind === "raise" || p.kind === "workshop") && n.coin < p.coin) c = Math.max(c, p.coin);
  return c;
}
