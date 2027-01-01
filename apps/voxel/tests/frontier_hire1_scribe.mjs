// Switch hire1, slice 3 (hire3 seat; theory spec T38-3 b; NOT APPROVED BY THE OWNER; far only): scribes. A scribe post exists only where a NAMED household values a book on the scribe's craft enough to pay for it; the book goes on that household's shelf and teaches its members.
// Run: node apps/voxel/tests/frontier_hire1_scribe.mjs   (the world cases fail on a tree without slice 3: the plan pays the scribe through payService and the book goes to the town shelf)
import {ID, J, G, Q, DAYS_PER_YEAR, SKILL_GAIN, BOOK_MULT, applySwitches} from "../src/game/frontier/v9/data.js";
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {householdsOf, peopleOf, learn, skillF} from "../src/game/frontier/v9/sim.js";
import {setJobSkill} from "../src/game/frontier/v9/skills.js";
const H1 = await import("../src/game/frontier/v9/hire1.js");

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

// Pure helpers: the closed form of the book's gain equals running learn's own rule day by day, both ways.
const brute = (s0, level, days) => {
  let a = s0, b = s0, sumA = 0, sumB = 0;
  for (let d = 0; d < days; d++) {
    sumA += skillF(a); sumB += skillF(b);
    a += SKILL_GAIN * (1 - a / 120) * (a < level ? BOOK_MULT : 1);
    b += SKILL_GAIN * (1 - b / 120);
  }
  return (sumA - sumB) / skillF(s0);
};
const SAMPLES = [[10, 60, 600], [30, 50, 300], [5, 90, 1000]], CLOSED_FORM_TOLERANCE = 0.02; // a closed form of a continuous rule against a daily loop: within 2 percent
check(H1.bookGain && SAMPLES.every(([s, l, d]) => Math.abs(H1.bookGain(s, l, d) - brute(s, l, d)) <= CLOSED_FORM_TOLERANCE * brute(s, l, d)), "pure: bookGain equals learn's rule run both ways (" + SAMPLES.map(([s, l, d]) => brute(s, l, d).toFixed(2)).join(", ") + " days of output)");
check(H1.bookGain && H1.bookGain(50, 40, 300) === 0 && H1.bookGain(10, 60, 0) === 0 && H1.bookGainOver(10, 60, 60, 600) === 0 && H1.bookGainOver(10, 60, 30, 600) > 0, "pure: no gain from a book below him, with no days left, or from one no better than the one he reads");
check(H1.bestCraft && H1.bestCraft({skill: Array(20).fill(0)}) === J.farmer && H1.bestCraft({skill: Array(20).fill(0).map((_, i) => (i === J.smith ? 5 : 0))}) === J.smith, "pure: a scribe's topic is his best craft, farmer when none");
check(H1.bookDayValue && Math.abs(H1.bookDayValue(100, 50, 0.5) - 100 * skillF(50) * 0.5 / 10) < 1e-9, "pure: a scribe day is the book's value x the share of a book it writes");
check(ID.v9.hire1 === 0, "hire1 is off by default");

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
const WARM_DAYS = 3 * DAYS_PER_YEAR, HIRER_COIN = 5000, HIRER_DAY_BELIEF = 30, SCRIBE_BELIEF = 3, STUDENT_SKILL = 5, MASTER_SKILL = 60, CASE_DAYS = 120, PAPER_DAYS = 100; // PAPER_DAYS of paper in his own hands: the case is about the pay, not the paper market

/**
 * Command. A warmed-up world (hire1 on): the largest household of the largest town is the hirer (HIRER_COIN coin, farmers at skill `studentSkill`, a day worth HIRER_DAY_BELIEF to each); one adult of another household is the only scribe (no coin, farmer skill MASTER_SKILL, paper in hand).
 * Returns the scene.
 */
function scene(studentSkill) {
  applySwitches(switchSpecOf("v9", settings));
  ID.v9.hire1 = 1;
  const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
  for (let d = 0; d < WARM_DAYS; d++) sim.step(1);
  const t = w.towns.filter(x => x.alive).sort((a, b) => peopleOf(w, b.id).length - peopleOf(w, a.id).length)[0], people = peopleOf(w, t.id);
  const fams = householdsOf(w, people).sort((a, b) => b.length - a.length || a[0].id - b[0].id), hirer = fams[0];
  const adults = f => f.filter(n => n.alive && n.away < 0 && (w.day - n.born) / DAYS_PER_YEAR >= 18);
  const scribe = fams.slice(1).flatMap(adults)[0];
  for (const n of people) if (n.job === J.scribe && n !== scribe) n.job = J.idle;
  t.shelf.length = 0;
  for (const n of people) n.coin = 0; // nobody but the hirer can pay a scribe
  for (const n of adults(hirer)) { n.job = J.farmer; n.bp[J.farmer] = HIRER_DAY_BELIEF; n.coin = 0; setJobSkill(n, J.farmer, studentSkill); }
  adults(hirer)[0].coin = HIRER_COIN;
  scribe.job = J.scribe; scribe.bp[J.scribe] = SCRIBE_BELIEF; scribe.coin = 0; scribe.hold[G.paper] = PAPER_DAYS * Q; setJobSkill(scribe, J.farmer, MASTER_SKILL);
  return {sim, w, t, people, hirer, scribe, head: hirer[0]};
}
/** Command. One day of the scene: the scribe stays a scribe and the hirer's farmers keep their day's worth (beliefs and jobs drift with the sim's own choices, the case is about the pay), nobody outside the hirer household holds coin at the day's start. */
function dayOf(S) {
  for (const n of S.people) if (!S.hirer.includes(n) && n !== S.scribe) n.coin = 0;
  S.scribe.job = J.scribe; S.scribe.bp[J.scribe] = SCRIBE_BELIEF;
  for (const n of S.hirer) if (n.job === J.farmer) n.bp[J.farmer] = HIRER_DAY_BELIEF;
  S.sim.step(1);
}
const rows = (w, scribe) => w.events.filter(e => e.kind === "paid" && e.data.what === "hire1_scribe" && e.data.payee === scribe.id);
const bookOf = (w, id) => w.books[id];
/** Query. The person on whose shelf a book lies (null when on none). */
const holderOf = (S, id) => S.people.find(n => n.h1shelf && n.h1shelf.includes(id)) || null;

// 1. A household whose members work a craft below the scribe's level hires him; the book goes on its head's shelf.
const A = scene(STUDENT_SKILL);
const mineBook = () => A.w.books.find(b => b.author === A.scribe.id);
for (let d = 0; d < CASE_DAYS && !mineBook(); d++) dayOf(A);
const paid = rows(A.w, A.scribe), book = mineBook() || null, holder = book && holderOf(A, book.id);
check(A.w.h1 && A.w.h1.hires.scribe > 0 && paid.length > 0, "world: a scribe day was hired and paid (" + paid.length + " payments, " + (A.w.h1 ? A.w.h1.hires.scribe : "no counters") + " hires)");
const received = paid.reduce((s, e) => s + e.data.coin, 0);
check(received > 0 && paid.every(e => A.people.some(m => m.id === e.data.payer && m !== A.scribe)), "world: the scribe received coin only from other people of the town (" + received + " coin)");
check(book && book.topic === J.farmer && holder && A.people.filter(m => m.head === holder.id).some(m => paid.some(e => e.data.payer === m.id)), "world: the finished book (farmer topic, by the scribe) is on the shelf of a household that paid him");
check(A.t.shelf.length === 0 && A.w.h1 && A.w.h1.books >= 1, "world: the town's shelf got nothing");

// 2. The book teaches the household's members: learn() gives BOOK_MULT x the plain gain to a member below the book's level.
const shelfBook = book, member = shelfBook && holder && A.people.find(m => m.head === holder.id && m.job === J.farmer && m.skill[J.farmer] < shelfBook.level);
if (member) {
  const before = member.skill[J.farmer];
  learn(A.w, A.t, member, J.farmer, 1);
  const gained = member.skill[J.farmer] - before;
  check(Math.abs(gained - BOOK_MULT * SKILL_GAIN * (1 - before / 120)) < 1e-6 * BOOK_MULT, "world: a member reads the book on his own household's shelf (gain " + gained.toFixed(4) + " = " + BOOK_MULT + " x the plain rate)");
} else check(false, "world: a member reads the book on his own household's shelf (there is no such book)");

// 3. No offer where no member would learn from the book: the scribe is not hired and works for himself.
const B = scene(MASTER_SKILL + 20);
for (let d = 0; d < 10; d++) dayOf(B);
check(B.w.h1 && rows(B.w, B.scribe).every(e => !B.hirer.some(m => m.id === e.data.payer)), "world: a household whose members are above the book's level pays no scribe (" + rows(B.w, B.scribe).length + " payments, none from it)");

// 4. The planner line for scribes is never reached with the switch on.
check(A.w.h1 && A.w.h1.planner.scribe === 0, "world: the planner's scribe line was never reached with the switch on (" + (A.w.h1 ? JSON.stringify(A.w.h1.planner) : "no counters") + ")");
ID.v9.hire1 = 0;

if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");
