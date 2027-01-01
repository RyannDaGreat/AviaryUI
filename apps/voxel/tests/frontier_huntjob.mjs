// Frontier v9 far hunt (huntjob1; switch hunt, NOT approved by the owner): hunters, fletchers, bowyers, gatherers, piemen, a herd of deer per town.
// H0 hunt.js pure laws. H1 with the switch off nothing is added (child process, no env). H2 each hunt good has a maker and a buyer in the tables. H3 worlds run 120 days on a strict ledger (a book violation throws):
// the herd books balance (start + born - killed = deer left, never below 0, a killed-out herd never refills), every kill is a "deer_killed" event with a hunter and a town, chop and hide made = kills x the game's drops,
// a hunter is staffed in a town with woods. Printed, not asserted (no approved bar yet): kills per seed, share of herds found in 12 days (theory14's HJ1 bar wants >= 200 seeds: SEEDS=200).
// H4 the near mark (match/nearwork.js WORK_ERRANDS hunter). Run: node tests/frontier_huntjob.mjs   (SEEDS=n for more seeds; a minute for 4)
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";

if (process.argv[2] === "--probe") { // child: print what a load with the current env knows
  const D = await import("../src/game/frontier/v9/data.js");
  console.log(JSON.stringify({goods: D.GOODS.length, jobs: D.JOBS.length, foods: D.FOODS.length, hunter: D.J.hunter ?? null}));
  process.exit(0);
}
const probe = env => JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), "--probe"], {env: {...process.env, FRONTIER_V9_SWITCHES: env}, encoding: "utf8"}));
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("H1 switch off: no hunt goods, jobs or foods", () => {
  const off = probe("");
  assert.deepEqual(off, {goods: 10, jobs: 16, foods: 3, hunter: null});
  const on = probe("hunt=1");
  assert.deepEqual(on, {goods: 16, jobs: 21, foods: 4, hunter: 16});
});

process.env.FRONTIER_V9_SWITCHES = "hunt=1"; // before the sim loads: the rows are read at import
const H = await import("../src/game/frontier/v9/hunt.js");
const D = await import("../src/game/frontier/v9/data.js");
const {startLedger} = await import("../src/game/frontier/v9/ledger.js");
const {iterations} = await import("../src/game/frontier/index.js");
const {ID, J, JOBS, JOB, G, GOODS, Q} = D;

test("H0 pure laws of hunt.js", () => {
  assert.ok(Math.abs(H.findChance(2) - 0.0591) < 1e-9);
  assert.equal(H.findChance(0), 0);
  const grove = {found: false, away: 0}, WAIT_DAYS = H.HUNT.pairWaitYears * 12;
  assert.deepEqual(H.huntStep({...grove, n: 4}, 2, 0.01, 0.9, 12), {n: 2, found: true, kills: 2, born: 0, away: 0});
  assert.deepEqual(H.huntStep({...grove, n: 4}, 2, 0.5, 0.9, 12), {n: 4, found: false, kills: 0, born: 0, away: 0});
  assert.deepEqual(H.huntStep({n: 1, found: true, away: 0}, 3, 0.9, 0.9, 12), {n: 0, found: false, kills: 1, born: 0, away: 1});
  assert.deepEqual(H.huntStep({...grove, n: 4}, 0, 0, 0.1, 12), {n: 5, found: false, kills: 0, born: 1, away: 0});
  assert.equal(H.huntStep({...grove, n: H.HUNT.deerCap}, 0, 0, 0, 12).born, 0); // the stand-in cap
  assert.equal(H.huntStep({...grove, n: 1}, 0, 0, 0, 12).born, 0, "one deer alone has no birth");
  assert.equal(H.huntStep({...grove, n: H.HUNT.breeders}, 0, 0, 0, 12).born, 1, "a pair breeds");
  assert.deepEqual(H.huntStep({n: 0, found: false, away: 5}, 3, 0, 0, 12), {n: 0, found: false, kills: 0, born: 0, away: 6}); // an empty grove counts its empty steps
  assert.deepEqual(H.huntStep({n: 0, found: false, away: WAIT_DAYS - 1}, 0, 0, 0, 12), {n: H.HUNT.breeders, found: false, kills: 0, born: H.HUNT.breeders, away: 0}); // a pair walks in after the wait
  assert.deepEqual(H.huntStep({n: 0, found: false, away: null}, 0, 0, 0, 12), {n: 0, found: false, kills: 0, born: 0, away: null}); // no wood: no deer, ever
  assert.equal(H.expectedChop({n: 4}, 9), 6);
  assert.equal(H.switchedOn("a=0,hunt=1", "hunt"), true);
  assert.equal(H.switchedOn("hunt=0", "hunt"), false);
});

const {WORK_ERRANDS, nearWorkers} = await import("../src/game/frontier/match/nearwork.js");
test("H4 near mark: a hunter whose body hunts (the actor layer is converted for hunter) is marked near-worked, so the sim makes none of his chop or hide; otherwise the sim makes it", () => {
  const head = on => ({rt: {actors: {converted: job => on && job === "hunter"}}});
  assert.equal(WORK_ERRANDS.hunter(head(true), {}), true);
  assert.equal(WORK_ERRANDS.hunter(head(false), {}), false);
  assert.deepEqual(nearWorkers({...head(true), entries: [{person: {id: 1, job: "hunter"}}, {person: {id: 2, job: "fletcher"}}]}, ["hunter", "fletcher"]).map(e => e.person.id), [1]); // fletchers have no near errand yet
});

test("H2 every hunt good has a maker and a buyer in the tables", () => {
  const makes = Object.fromEntries(Object.entries(JOB).filter(([, r]) => r.out).map(([name, r]) => [r.out, name]));
  makes.hide = "hunter"; // a kill's second product (JOB.hunter.by)
  const usedAsInput = g => Object.values(JOB).some(r => g in (r.inputs ?? {})), household = g => g in D.HOUSEHOLD_GOODS, eaten = g => D.FOODS.includes(G[g]);
  for (const g of ["chop", "hide", "arrow", "bow", "fiber", "meat_pie"]) {
    assert.ok(makes[g], g + " has a maker");
    assert.ok(usedAsInput(g) || household(g) || eaten(g), g + " has a buyer (a job's input, a household good or a food)");
  }
  assert.equal(JOB.hunter.by.good, "hide");
});

const SEEDS = Number(process.env.SEEDS ?? 4), DAYS = 120, FIND_WINDOW = 12;
let kills = 0, towns = 0, found12 = 0, maxHunters = 0, chopMade = 0, hideMade = 0;
for (let i = 1; i <= SEEDS; i++) {
  const s = iterations.v9.create("hunt-" + i), w = s.world;
  startLedger(w, {strict: true}); // a book violation throws
  assert.equal(ID.v9.hunt, 1);
  const forest = w.towns.filter(t => t.res.forest >= ID.siteMin);
  assert.ok(w.towns.every(t => t.herd.n === (t.res.forest >= ID.siteMin ? H.HUNT.startDeer : 0)), "start herds");
  const foundBy12 = new Set(), prevN = w.towns.map(t => t.herd.n);
  for (let d = 0; d < DAYS; d++) {
    s.step(1);
    for (const t of w.towns) {
      assert.ok(t.herd.n >= 0, "deer never below 0");
      if (d < FIND_WINDOW && t.herd.found) foundBy12.add(t.id);
      if (prevN[t.id] === 0) assert.equal(t.herd.n, 0, "a killed-out herd does not refill before the pair wait (pairWaitYears, one sim year is 12 days; this world runs 120 days)");
      prevN[t.id] = t.herd.n;
    }
    maxHunters = Math.max(maxHunters, w.living.filter(n => n.alive && n.job === J.hunter).length);
  }
  const events = w.events.filter(e => e.kind === "deer_killed");
  for (const t of w.towns) assert.equal(H.HUNT.startDeer * (t.res.forest >= ID.siteMin ? 1 : 0) + t.herd.born - t.herd.killed, t.herd.n, "herd books balance in town " + t.id);
  const killedAll = w.towns.reduce((a, t) => a + t.herd.killed, 0);
  assert.equal(events.reduce((a, e) => a + e.data.deer, 0), killedAll, "every kill is a booked event");
  assert.ok(events.every(e => w.npcs[e.actors[0]] && e.town >= 0), "every kill names a hunter and a town");
  kills += killedAll; towns += forest.length; found12 += forest.filter(t => foundBy12.has(t.id)).length;
  chopMade += w.towns.reduce((a, t) => a + t.produced[G.chop], 0); hideMade += w.towns.reduce((a, t) => a + t.produced[G.hide], 0);
}
test("H3 worlds: strict ledger, herd books, kills booked, chop and hide made by the game's drops", () => {
  assert.ok(maxHunters >= 1, "a hunter was staffed in a town with woods");
  assert.equal(Math.round(chopMade), Math.round(kills * H.HUNT.chopPerDeer * Q), "chop made = kills x chopPerDeer");
  assert.equal(Math.round(hideMade), Math.round(kills * H.HUNT.hidePerDeer * Q), "hide made = kills x hidePerDeer");
});
console.log(`  ${SEEDS} seeds x ${DAYS} days: ${kills} deer killed (${(kills / SEEDS).toFixed(2)} a seed, ${towns} towns with woods), herds found within ${FIND_WINDOW} days: ${found12} of ${towns} (${(found12 / towns).toFixed(2)}), most hunters at once in the world ${maxHunters}`);
console.log(`${passed} ok`);
