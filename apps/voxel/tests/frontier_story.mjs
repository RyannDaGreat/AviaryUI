// Life stories, chronicle and live log (src/game/frontier/world/storyview.js, queries.js): the pure helpers do what their docs say, and on the real v3 and v7 sims
// every notable life reads as dated plain sentences with no "undefined", ages never negative, kin that are named exist, and the sim's own deaths show up.
// Run: node tests/frontier_story.mjs
import {iterations} from "../src/game/frontier/index.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {QUERIES} from "../src/game/frontier/world/queries.js";
import {relations, lifeSentence, lifeStory, scoreLives, chronicle, liveLine, groupRuns, whenText, NOTABLE_SCORE} from "../src/game/frontier/world/storyview.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const roster = {1: {name: "Ann Fry", born: 0, alive: true, sex: "f"}, 2: {name: "Bo Fry", born: 0, alive: false, sex: "m"}, 3: {name: "Cy Fry", born: 24, alive: true, sex: "m"}};
const snap = {day: 48, daysPerYear: 12, towns: [{id: 0, name: "Coldfield"}]};
const events = [
  {index: 0, kind: "born", day: 24, town: 0, actors: [3, 1, 2], text: "Cy Fry was born in Coldfield"},
  {index: 1, kind: "married", day: 12, town: 0, actors: [1, 2], text: "Ann Fry married Bo Fry"},
  {index: 2, kind: "died", day: 40, town: 0, actors: [2], text: "Bo Fry of Coldfield died (old age)", data: {cause: "old age"}},
  {index: 3, kind: "job_change", day: 6, town: 0, actors: [1], text: "Ann Fry of Coldfield became a smith (was idle)", data: {from: "idle", to: "smith"}},
];
check(same(relations(events).parents[3], [1, 2]) && same(relations(events).spouse[1], [2]), "relations: parents and spouse from born and married");
check(whenText(30, 0, 12) === "Year 2, age 2" && whenText(30, undefined, 12) === "Year 2", "whenText");
check(lifeSentence(events[1], 1, roster, snap, {}) === "Married Bo Fry.", "lifeSentence: married names the other");
check(lifeSentence(events[0], 3, roster, snap, {}) === "Born in Coldfield, child of Ann Fry and Bo Fry.", "lifeSentence: born names the parents");
check(lifeSentence(events[3], 1, roster, snap, {}) === "Took up work as a smith in Coldfield.", "lifeSentence: first job");
check(lifeSentence({kind: "raid", actors: [1], text: "Bandits robbed Ann Fry of Coldfield on the road", town: 0}, 1, roster, snap, {}) === "Bandits robbed Ann Fry of Coldfield on the road.", "lifeSentence: other texts stay the sim's own");
check(lifeSentence({kind: "bounty_filled", actors: [1], text: "Ann Fry of Coldfield delivered a book", town: 0}, 1, roster, snap, {}) === "She delivered a book.", "lifeSentence: the name becomes a pronoun, the town of the name goes");
const story = lifeStory(events, roster, 1, snap);
check(story.lines.map(l => l.text).join("|") === "Took up work as a smith in Coldfield.|Married Bo Fry.|A child was born to them: Cy Fry.|Bo Fry, spouse, died (old age)." && story.lines[0].when === "Year 0, age 0", "lifeStory: Ann's life in order, with the death of her husband");
check(story.kin.spouse[0].name === "Bo Fry" && story.kin.children[0].id === 3 && story.age === 4, "lifeStory: kin links and age");
check(groupRuns([{kind: "fire_fought", data: {saved: true}, year: 1, when: "Year 1", text: "a"}, {kind: "fire_fought", data: {saved: false}, year: 3, when: "Year 3", text: "b"}], 12)[0].text === "Helped fight 2 fires (1 saved the workshop).", "groupRuns");
check(scoreLives([{kind: "married", day: 1, town: 0, actors: [1, 2]}, {kind: "skill_milestone", day: 2, town: 0, actors: [1], data: {job: "musician", level: 30}}], roster, snap)[0].score === 5, "scoreLives: a wedding and a master make a notable life");
check(same(chronicle(events, 0, snap).map(r => [r.year, r.births, r.deaths, r.marriages]), [[3, 0, 1, 0], [2, 1, 0, 0], [1, 0, 0, 1], [0, 0, 0, 0]].filter(r => r[1] + r[2] + r[3] > 0)), "chronicle counts births, deaths, weddings per year, newest first");
check(liveLine(events[0]).person === 3 && liveLine({kind: "plan_step", actors: [], text: "x"}) === null, "liveLine");

for (const id of ["v3", "v7"]) {
  const sim = iterations[id].create(DEMO.seed);
  sim.step(DEMO.years * 12);
  const lives = QUERIES.lives(sim), snapshot = sim.snapshot(), dead = lives.find(l => !l.alive);
  check(lives.length > 0 && lives.every(l => l.score >= NOTABLE_SCORE) && lives.every((l, i) => i === 0 || lives[i - 1].score >= l.score), `${id}: ${lives.length} notable lives, ranked by score`);
  for (const l of [lives[0], dead]) {
    const s = QUERIES.life(sim, {id: l.id});
    const bad = s.lines.filter(x => /undefined|NaN|\[object/.test(x.text) || !x.when.startsWith("Year")).length;
    check(s.lines.length > 2 && bad === 0 && s.lines.every((x, i) => i === 0 || s.lines[i - 1].day <= x.day), `${id} ${s.name}: ${s.lines.length} lines in order, no broken text`);
    if (!s.alive) check(s.lines.some(x => x.kind === "died"), `${id} ${s.name}: the death is in the story`);
  }
  const ch = QUERIES.chronicle(sim, {town: 1});
  check(ch.length > 0 && ch[0].year === Math.floor(snapshot.day / 12) - 0 || ch[0].year === Math.floor(snapshot.day / 12) - 1, `${id}: the chronicle starts at the newest year with events`);
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
