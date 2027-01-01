// econ9 WF1 (workfood.js, switch workFood; not approved by the owner): accepts and mealsForDay are pure; then in a far world a hungry household with no coin sends its best worker to a household that holds grain,
// the grain moves only with a work_for_grain event, and a household that can buy its lack does not work.
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, GOOD, Q, ADULT_AGE, mealsPerUnit} from "../src/game/frontier/v9/data.js";
import {accepts, mealsForDay, workForFood} from "../src/game/frontier/v9/workfood.js";
import {poolsOf} from "../src/game/frontier/v9/sim.js";
import {ageOf} from "../src/game/frontier/v9/world.js";
import {dayValue} from "../src/game/frontier/v9/hire.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
check(accepts(8, 0.5, 10) && !accepts(4, 0.5, 10), "accepts: a day worth 8 takes 10 meals floored at .5, a day worth 4 does not");
check(mealsForDay(8, 2, 3) === 3 && mealsForDay(8, 2, 30) === 4, "mealsForDay: capped by the lack and by what the day buys");

const PRICE = 4, GRAIN_STOCK_UNITS = 500; // coin a unit of grain; units a rich holder keeps
ID.v9.kiln = 1; GOOD.grain.food = 0; ID.v9.homeBake = 1; ID.v9.feed.on = 1; ID.v9.workFood = 1;
const sim = iterations.v9.create("t-wf"), w = sim.world, t = w.towns[0];
const list = w.living.filter(p => p.town === t.id && p.alive && p.away < 0), pools = poolsOf(w, list);
const adults = list.filter(p => ageOf(w, p) >= ADULT_AGE), hungryPool = pools.of.get(adults[0].id), richPool = pools.all.find(p => p !== hungryPool && p.adults.length);
const worker = hungryPool.adults.reduce((a, b) => (dayValue(b, t) > dayValue(a, t) ? b : a)), rich = richPool.adults[0]; // the household sends its adult with the highest day value
for (const p of list) { p.hold.fill(0); p.coin = hungryPool.members.includes(p) ? 0 : 100000; } // every other household can buy its lack, so only the hungry one works
for (const m of hungryPool.members) m.hunger = 0.9;
rich.hold[G.grain] = GRAIN_STOCK_UNITS * Q; t.price[G.grain] = PRICE;
const grainOf = ms => ms.reduce((s, m) => s + m.hold[G.grain], 0), before = grainOf(hungryPool.members) + grainOf(richPool.members);
const paid = workForFood(w, t, list, pools), events = w.events.filter(e => e.kind === "work_for_grain");
check(paid > 0 && events.length === 1, "a hungry household with no coin gets grain for a day of work: " + paid.toFixed(2) + " meals, " + events.length + " event");
check(events[0] && events[0].data.worker === worker.id && events[0].data.holder === rich.id && events[0].data.task !== undefined, "the event names the worker, the holder and the holder's task");
check(grainOf(hungryPool.members) > 0 && grainOf(hungryPool.members) + grainOf(richPool.members) === before, "grain moved from the holder to the worker's household and none was made or lost");
check(Math.abs(grainOf(hungryPool.members) / Q * mealsPerUnit(G.grain) - paid) < 1e-6, "the meals in the event are the meals of the grain that moved");
// a second call the same day: the household's lack is smaller or gone, and every further move still has an event
const grainBefore2 = grainOf(hungryPool.members), eventsBefore2 = w.events.filter(e => e.kind === "work_for_grain").length;
workForFood(w, t, list, pools);
check((grainOf(hungryPool.members) > grainBefore2) === (w.events.filter(e => e.kind === "work_for_grain").length > eventsBefore2), "grain moves only with a work event");
check(w.events.filter(e => e.kind === "work_for_grain").every(e => e.data.worker === worker.id), "a household that can buy its lack does not send a worker");
console.log(failed ? "FAILED " + failed : "all ok");
process.exit(failed ? 1 : 0);
