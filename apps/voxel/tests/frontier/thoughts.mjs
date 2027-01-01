// What the Frontier's residents say about themselves (world/thoughts.js): builds the demo town for the default sim (v3) and for v7, and checks that residents do not repeat each other word for word,
// that the words follow each person's own state (age, family, loss, goal, temperament) and that nothing is drawn at random.
// Run: node tests/frontier/thoughts.mjs      (about two minutes: it runs two 100-year sims)
import {iterations} from "../../src/game/frontier/index.js";
import {DEMO} from "../../src/game/frontier/world/age.js";
import {JOB_GOOD} from "../../src/game/frontier/world/goods.js";
import {ago, stanceOf, addLives, eventClause, kinSentence, namerFor, namesOf, siblingSentence, nowOf, groundOf, thoughtOf, clausesOf, familyClauses, mindClauses} from "../../src/game/frontier/world/thoughts.js";
import {relativeOf, kinOf} from "../../src/game/frontier/viewkin.js";

/**
 * The most residents of the demo town (share, 0..1) that may say the same main thought word for word as another resident, per sim, at each time of day tried. INVENTED, not approved by owner:
 * the values are the measured shares (v3 at most 7.1%, v7 at most 1.4% at year 100 of seed DEMO.seed) rounded up to the next whole percent step, so a change that brings the old
 * "everyone says the same" back (96% before this work, measured the same way) fails and an ordinary change does not.
 */
const MAX_DUPLICATE_SHARE = {v3: 0.08, v7: 0.02};
/** Schedule words a player may meet a resident at: a child's and an adult's at four times of the day (schedule.js doing words). */
const TIMES = {morning: p => (p.age < 14 ? "is at school" : p.age >= 65 ? "sits on a bench" : "works"), market: p => (p.age < 14 ? "is playing" : "is selling at the stall"), evening: () => "is at home for the evening", night: () => "is asleep"};

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const tally = xs => { const m = new Map(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); return m; };
/** Pure function. The share of lines that another line equals word for word. @example duplicateShare(["a", "a", "b"]) // 2 / 3 */
const duplicateShare = lines => { const m = tally(lines); return lines.filter(l => m.get(l) > 1).length / lines.length; };

// the docstring examples
check(ago(30, 12) === "2 years ago" && ago(15, 12) === "last year" && ago(4, 12) === "this year", "ago: years as people say them");
check(stanceOf({bold: 0.9, greed: 0.5, social: 0.4}) === "bold" && stanceOf({bold: 0.5, greed: 0.3, social: 0.5}) === "generous" && stanceOf(undefined) === "plain" && stanceOf({bold: 0.5, greed: 0.55, social: 0.5}) === "plain", "stanceOf: the trait that stands out, plain when none or no traits");
check(addLives(new Map(), [{day: 3, kind: "married", text: "A married B", actors: [1, 2]}, {day: 4, kind: "speech", text: "chatter", actors: [1, 2]}]).get(2).length === 1, "addLives: each actor gets the event, the sim's chatter is left out");
check(eventClause({day: 5, kind: "job_change", text: "A became a smith (was fisher)", data: {from: "fisher", to: "smith"}, actors: [1]}, 1, {}) === "I became a smith, after fishing" && eventClause({day: 5, kind: "died", text: "A died", actors: [1]}, 1, {}) === null, "eventClause: a change of trade in the first person, a death is not told");
const parents = {spouse: null, mother: {name: "Ann Holt", alive: true}, father: {name: "Dag Holt", alive: true}, kids: [], sibs: [{name: "Bo Holt", gender: "m", alive: true}]};
check(kinSentence({age: 8, kin: parents}) === "My mother is Ann and my father is Dag. Bo is my brother.", "kinSentence: a child's parents and siblings");
check(kinSentence({age: 40, kin: {spouse: {name: "Ann Holt", alive: true}, mother: null, father: null, kids: [{name: "Bo Holt", alive: true}, {name: "Cy Holt", alive: true}]}}) === "Ann and I have 2 children, Bo and Cy.", "kinSentence: a couple and their children");
check(nowOf("works", "smith") === "I am at the forge" && nowOf("is asleep", "smith") === "I was asleep" && nowOf("unknown", "smith") === "", "nowOf: the work of a trade, the schedule word as they say it");
check(groundOf({job: "fisher", age: 30}, {town: {price: {fish: 9}}, snap: {towns: [{pop: 9, price: {fish: 3}}]}, jobGood: {fisher: "fish"}}) === "Fish sells for 9 coin here, dear for most.", "groundOf: the trade's price when there is no kin");
const first = r => r.name.split(" ")[0];
check(siblingSentence([{name: "Bo Holt", gender: "m"}, {name: "Ann Holt", gender: "f"}, {name: "Cy Holt", gender: "f"}], first) === "Bo is my brother. Ann and Cy are my sisters." && siblingSentence([{name: "Kit Holt", gender: "x"}], first) === "Kit is my sibling." && siblingSentence([], first) === "", "siblingSentence: brother, sister or sibling by the sibling's gender");
const reeds = [{id: 2, name: "Tomas Reed", job: "farmer"}, {id: 3, name: "Tomas Wick", job: "baker"}], twins = [{id: 2, name: "Tomas Reed", job: "farmer"}, {id: 3, name: "Tomas Reed", job: "baker"}];
check(namerFor({id: 1, name: "Ann Holt"}, {folk: []})({id: 2, name: "Tomas Reed"}) === "Tomas" && namerFor({id: 1, name: "Ann Holt"}, {folk: reeds})({id: 2, name: "Tomas Reed"}) === "Tomas Reed" && namerFor({id: 1, name: "Ann Holt"}, {folk: twins})({id: 2, name: "Tomas Reed"}) === "Tomas Reed the farmer", "namerFor: first name when no one shares it, full name when someone does, full name and trade when the full name is shared");
check(namerFor({id: 1, name: "Ann Holt"}, {folk: [{id: 2, name: "Tomas Reed", job: "farmer"}, {id: 3, name: "Tomas Reed", job: "farmer"}]})({id: 2, name: "Tomas Reed", age: 31}) === "Tomas Reed, aged 31", "namerFor: same name and trade: the age tells them apart");
const sons = {spouse: null, mother: null, father: null, kids: [{id: 5, name: "Sven Holt", age: 4, alive: true}, {id: 6, name: "Sven Esker", age: 9, alive: true}], sibs: []};
check(kinSentence({id: 1, age: 40, name: "Ann Holt", kin: sons}, {folk: []}) === "I raise Sven Holt and Sven Esker." , "two children with one first name are said by full name, so a line never points at the wrong one: " + kinSentence({id: 1, age: 40, name: "Ann Holt", kin: sons}, {folk: []}));
check(namesOf([{name: "Bo Holt"}, {name: "Ann Holt"}], first) === "Bo and Ann" && namesOf([{name: "Vera Tanner"}, {name: "Vera Tanner"}, {name: "Tomas Tanner"}], r => r.name) === "two called Vera Tanner and Tomas Tanner", "namesOf: twins with one name are said as a group, not as one person twice");
const bare = {day: 100, daysPerYear: 12, towns: [{id: 0, name: "A"}, {id: 1, name: "B"}], edges: [{id: 0, a: 0, b: 1}]}; // a snapshot's towns carry their ids: roads find them by id (townOf, 0591880ff)
check(familyClauses({kin: {spouse: {name: "Ann Holt", alive: false, died: 95, cause: "old age"}, kids: [], mother: null, father: null}}, {snap: bare}, "plain")[0].text === "My spouse, Ann, died this year.", "familyClauses: a death this year");
check(mindClauses({job: "farmer", age: 30, mind: {roads: [{edge: 0, danger: 0.9}], goal: null, plan: null, bestJob: "farmer", bestJobPay: 1, payHere: 1}}, {snap: bare}, "plain")[0].text === "I fear the road between A and B.", "mindClauses: the road they fear");
check(JSON.stringify(kinOf({spouse: -1, mother: -1, father: -1, kids: []}, [], () => 0)) === '{"spouse":null,"mother":null,"father":null,"kids":[],"sibs":[]}' && relativeOf([], -1, () => 0) === null, "viewkin: no kin is null and empty lists");

// the same state says the same words; a different temperament in the same state says different ones
const ctx = {town: {price: {}}, snap: bare, events: [], jobGood: {}, lives: new Map(), doing: "works"};
const mind = traits => ({traits, plan: null, goal: {kind: "comfort", step: 0, since: 40, text: "to put by 60 coin for old age"}, roads: [], bestJob: "farmer", bestJobPay: 1, payHere: 1});
const person = traits => ({id: 1, name: "Ann Holt", job: "farmer", age: 40, income: {coin: 20}, kin: {spouse: null, mother: null, father: null, kids: []}, mind: mind(traits)});
const bold = thoughtOf(person({bold: 0.9, greed: 0.5, social: 0.5}), ctx), wary = thoughtOf(person({bold: 0.1, greed: 0.5, social: 0.5}), ctx);
check(bold === thoughtOf(person({bold: 0.9, greed: 0.5, social: 0.5}), ctx), "the same person in the same state says the same words");
check(bold !== wary && bold.includes("to put by 60 coin for old age") && wary.includes("to put by 60 coin for old age"), "the same goal said by a bold and a wary person in different words: " + JSON.stringify([bold, wary]));
const widow = {...person({bold: 0.5, greed: 0.5, social: 0.5}), kin: {spouse: {name: "Dag Holt", alive: false, died: 95, cause: "starvation"}, mother: null, father: null, kids: []}};
check(thoughtOf(widow, ctx).includes("My spouse, Dag, died this year, in the hunger."), "a death in the family this year is the first thing they say: " + thoughtOf(widow, ctx));
check(!thoughtOf({id: 2, name: "Bo Holt", job: "idle", age: 6, kin: parents}, {...ctx, doing: "is playing"}).includes("no work"), "a child never says they have no work");

// the demo town of each sim
for (const id of Object.keys(MAX_DUPLICATE_SHARE)) {
  const sim = iterations[id].create(DEMO.seed), perYear = sim.snapshot().daysPerYear;
  for (let year = 0; year < DEMO.years; year++) sim.step(perYear);
  const snap = sim.snapshot(), lives = addLives(new Map(), sim.events(0)), peopleOf = new Map(snap.towns.map(t => [t.id, sim.people(t.id)])), folkOf = t => peopleOf.get(t.id), residents = snap.towns.filter(t => t.pop > 0).flatMap(t => folkOf(t).map(p => ({p, t})));
  for (const [time, doingOf] of Object.entries(TIMES)) {
    const lines = residents.map(({p, t}) => thoughtOf(p, {town: t, snap, events: [], jobGood: JOB_GOOD, lives, folk: folkOf(t), doing: doingOf(p)})), share = duplicateShare(lines);
    check(share <= MAX_DUPLICATE_SHARE[id], `${id} ${time}: ${(share * 100).toFixed(1)}% of ${residents.length} residents say a thought word for word like another (at most ${(MAX_DUPLICATE_SHARE[id] * 100).toFixed(0)}%)`);
  }
  check(residents.every(({p, t}) => !thoughtOf(p, {town: t, snap, events: [], jobGood: JOB_GOOD, lives, folk: folkOf(t), doing: "works"}).includes("brother or sister")), `${id}: no one says "brother or sister"`);
  const children = residents.filter(({p}) => p.age < 14);
  check(children.length > 0 && children.every(({p, t}) => !thoughtOf(p, {town: t, snap, events: [], jobGood: JOB_GOOD, lives, doing: "is playing"}).includes("no work")), `${id}: none of ${children.length} children says they have no work`);
  check(residents.every(({p, t}) => clausesOf(p, {town: t, snap, events: [], jobGood: JOB_GOOD, lives, doing: "works"}).every(c => c.text && !c.text.includes("undefined") && !c.text.includes("NaN"))), `${id}: no clause has undefined or NaN in it`);
}
if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all frontier thoughts checks pass");
