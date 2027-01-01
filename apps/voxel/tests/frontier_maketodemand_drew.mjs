// Switch B2 (makeToDemandDrew; theory36's T36-7, NOT APPROVED BY THE OWNER; far only): a food maker learns his household's use from what it DREW of his good plus the meals it LACKED, not from what it KEPT of today's make.
// Run: node apps/voxel/tests/frontier_maketodemand_drew.mjs   (the world cases fail on the old rule B: a household short of meals today does not raise tomorrow's target)
import {ID, J, G, Q, applySwitches, DAYS_PER_YEAR, FOODS, mealsPerUnit} from "../src/game/frontier/v9/data.js";
import {householdUse, noteDrew, noteLack, noteGave, gaveToday, mtdLearnUse, mtdDrewOn, mtdTargetStock} from "../src/game/frontier/v9/maketodemand.js";
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const near = (a, b) => Math.abs(a - b) < 1e-9;
const RATE = 0.2;

check(ID.v9.makeToDemandDrew === 0, "makeToDemandDrew is off by default");
check(near(householdUse(1.5, 3, 0.75), 5.5) && near(householdUse(2, 0, 1), 2), "pure: use = drew + lacked meals / meals per unit");

// Hand-built pool: a fisher's household drew 1 fish, a member gave 0.5 away, and the household lacked 1.5 meals.
ID.v9.makeToDemand = 1; ID.v9.makeToDemandDrew = 0;
const world = {day: 5}, fisher = {id: 7, job: J.fisher, mtd: {job: J.fisher, sold: 0, use: 0, carry: 0}}, pool = {members: [fisher]};
check(!mtdDrewOn(J.fisher), "switch off: no job learns by B2");
noteDrew(pool, G.fish, 1 * Q); noteLack(pool, 1.5); noteGave(world, 7, G.fish, 0.5 * Q);
check(gaveToday(world, 7, G.fish) === 0.5 * Q && gaveToday({day: 6}, 7, G.fish) === 0, "gifts are a per-day tally of the world");
mtdLearnUse(world, {all: [pool]}, Q, RATE);
check(fisher.mtd.use === 0, "switch off: the day's tally teaches nothing (B learns from the kept share)");
ID.v9.makeToDemandDrew = 1;
check(mtdDrewOn(J.fisher) && mtdDrewOn(J.baker) && !mtdDrewOn(J.builder) && !mtdDrewOn(J.miner), "switch on: food makers learn by B2; builders (no output) and miners (ore is no food) do not");
mtdLearnUse(world, {all: [pool]}, Q, RATE);
const FISH_USE = 1 + 0.5 + 1.5 / mealsPerUnit(G.fish); // 1 drawn + 0.5 given + the 1.5 lacked meals in fish
check(near(fisher.mtd.use, RATE * FISH_USE), "switch on: use moves toward " + FISH_USE.toFixed(2) + " fish (1 drawn + 0.5 given + 1.5 meals lacked) at the average's rate: " + fisher.mtd.use.toFixed(3));
ID.v9.makeToDemandDrew = 0; ID.v9.makeToDemand = 0;

// The world: the busiest town loses all its food, stall and coin (every household lacks meals today); the food makers start with a use estimate of 0.1 a day and no sales. One day later B2 has raised their target stock far above B's.
const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
const WORLD_DAYS = 6 * DAYS_PER_YEAR, START_USE = 0.1, FOOD_JOBS = [J.fisher, J.farmer, J.baker];
const useAfterShortDay = drew => { // mean target stock (units) of the busiest town's food makers after a day in which every household lacked meals
  applySwitches(switchSpecOf("v9", settings));
  ID.v9.makeToDemand = 1; ID.v9.makeToDemandDrew = drew; // set directly: the same lines run on code before the switch (where B2 does nothing)
  const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
  for (let d = 0; d < WORLD_DAYS; d++) sim.step(1);
  const makers = t => w.living.filter(m => m.alive && m.town === t.id && FOOD_JOBS.includes(m.job));
  const t = w.towns.filter(x => x.alive).sort((a, b) => makers(b).length - makers(a).length)[0], people = makers(t);
  for (const n of w.living) if (n.alive && n.town === t.id) { for (const g of FOODS) n.hold[g] = 0; n.coin = 0; }
  for (const g of FOODS) { t.claims[g] = []; t.stock[g] = 0; }
  for (const m of people) m.mtd = {job: m.job, sold: 0, use: START_USE, carry: 0};
  sim.step(1);
  const targets = people.filter(m => m.alive && m.mtd && m.mtd.job === m.job).map(m => mtdTargetStock(m, m.job, DAYS_PER_YEAR));
  ID.v9.makeToDemand = 0; ID.v9.makeToDemandDrew = 0;
  return {n: targets.length, mean: targets.reduce((s, x) => s + x, 0) / Math.max(1, targets.length)};
};
const [b, b2] = [useAfterShortDay(0), useAfterShortDay(1)];
check(b.n > 0 && b2.n > 0, "world: food makers found in the busiest town (" + b.n + ", " + b2.n + ")");
check(b2.mean > b.mean * 2, "world: after a day every household lacked meals, B2 targets (" + b2.mean.toFixed(2) + " units) are over twice B's (" + b.mean.toFixed(2) + ")");
if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");
