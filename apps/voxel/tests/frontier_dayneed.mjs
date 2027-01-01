// The day by need (world/day/hunger.js, tasks.js collapseWork/needStop, emergent.js decideMeal): the player's hunger, the sunset, real items eaten. Run: node tests/frontier_dayneed.mjs
import {newBar, burn, canEat, eat, kindOfDish, serving, hungerRate, wheatPoints, pointsPerUnit, WHEAT_PER_BREAD} from "../src/game/frontier/world/day/hunger.js";
import {collapseWork, needStop, SUNSET} from "../src/game/frontier/world/day/tasks.js";
import {EXHAUSTION} from "../src/game/saturation.js";
import {DAY_SECONDS} from "../src/game/weather/model.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); return ok; };
const near = (a, b) => Math.abs(a - b) < 1e-9;

// the player's rule, nothing else
check(near(burn({hunger: 20, saturation: 0}, 110, true).hunger, 19) && near(EXHAUSTION.idle, 1 / 110), "an awake second costs the player's idle rate (1/110)");
check(burn({hunger: 20, saturation: 5}, 220, true).saturation === 3 && burn({hunger: 20, saturation: 5}, 220, true).hunger === 20, "saturation pays first");
check(burn({hunger: 20, saturation: 0}, 1e6, false).hunger === 20, "a sleeper in bed pays nothing");
check(near(burn({hunger: 20, saturation: 0}, 110, true, 3).hunger, 17), "the one Frontier hunger rate multiplies the drain");
check(hungerRate() === 1, "the rate is 1 (the player's) unless set");
check(canEat({hunger: 12, saturation: 0}, serving("bread").points) && !canEat({hunger: 13, saturation: 0}, serving("bread").points), "eats only when the whole loaf fits in the bar");
const afterBread = eat({hunger: 10, saturation: 0}, serving("bread").points);
check(afterBread.hunger === 18 && near(afterBread.saturation, 11.2), "a loaf gives 8 points and 11.2 saturation (the player's FOOD_TIERS)");
check(serving("fish").points === 6 && serving("fish").units === 1, "a cooked fish is 6 points, one unit");
check((() => { try { serving("grain"); return false; } catch (error) { return /wheat is baked into bread first/.test(error.message); } })(), "wheat grain is no food: serving(\"grain\") throws");
check(near(wheatPoints(), 19.2 / WHEAT_PER_BREAD) && near(pointsPerUnit().grain, wheatPoints()) && near(pointsPerUnit().bread, 19.2), "a wheat is priced as a third of the loaf it bakes into (a farmer's wheat need), never eaten");
check(kindOfDish("plate_bread") === "bread" && kindOfDish("roast_fish") === "fish" && kindOfDish("porridge") === "grain" && kindOfDish(null) === null, "dish to sim food kind");
{ // a full bar with its saturation lasts about two game days awake (the player's rule: 25 points at 1/110 per second)
  const b = newBar(), seconds = (b.hunger + b.saturation) * 110;
  check(seconds / DAY_SECONDS > 3.4, `a new body's bar lasts ${(seconds / DAY_SECONDS).toFixed(1)} game days awake`);
}

// the day: one work stretch to the latest start home
const task = (id, kind, leg, doing, extra = {}) => ({id, kind, leg, deadline: 10 * (leg + 1), place: {doing, ...extra}});
const day = [task("w:go", "go", 1, "works"), task("w:work", "work", 1, "works"), task("l:go", "go", 3, "is eating", {meal: true}), task("l:eat", "eat", 3, "is eating", {meal: true}), task("s:go", "go", 5, "is eating", {meal: true}), task("s:eat", "eat", 5, "is eating", {meal: true}), task("e:stay", "stay", 6, "is at home")];
{
  const out = collapseWork(day, 100);
  check(out.map(t => t.id).join() === "w:go,w:work,s:go,s:eat,e:stay", "the midday meal and the second work leg are not appointments");
  check(out[1].until === true && out[1].deadline === SUNSET * 100 && out[0].deadline === SUNSET * 100, "the work runs to sunset");
  const stall = [day[0], day[1], task("m:go", "go", 2, "sells"), task("m:stay", "stay", 2, "sells"), ...day.slice(4)];
  check(collapseWork(stall, 100) === stall, "a day with a stall between work and supper is left as it is");
}
check(needStop(40, 100, 5, false, {hunger: 15}, false) === null && needStop(46, 100, 5, false, {hunger: 15}, false) === "home", "home when the walk home must start to be indoors by sunset");
check(needStop(10, 100, 5, false, {hunger: 3}, false) === "hungry" && needStop(10, 100, 5, false, {hunger: 3}, true) === null, "hungry at the player's sprint-blocked bar, only with no food at hand");

{ // a far grove (80 blocks at the villager's 1.7 blocks/s: 47 s each way) no longer costs the whole work window: the day runs by the run's own seconds
  const {newRun, stepRun} = await import("../src/game/frontier/world/day/run.js"), DS = 720, WALK = 80 / 1.7, bar = {hunger: 15, saturation: 0};
  const tasks = collapseWork([task("w:go", "go", 1, "works"), task("w:work", "work", 1, "works"), task("l:go", "go", 3, "is eating", {meal: true}), task("l:eat", "eat", 3, "is eating", {meal: true}), task("s:go", "go", 5, "is eating", {meal: true}), task("s:eat", "eat", 5, "is eating", {meal: true})].map(t => ({...t, deadline: t.deadline * 7.2, total: t.kind === "eat" ? 10 : Infinity})), DS);
  const r = newRun({id: 1, k: 0, tasks, now: 0.12 * DS, delay: 0});
  let into = 0, working = 0;
  while (!r.over && r.tasks[r.i].id !== "s:go") {
    if (r.tasks[r.i].kind === "go") { into++; stepRun(r, 1, {arrived: into >= WALK}); if (into >= WALK) into = 0; continue; }
    working++;
    stepRun(r, 1, {arrived: false, stop: needStop(r.now, DS, WALK, false, bar, false), windDone: true});
  }
  check(working > 150, `an 80 block walk each way leaves ${working} s of work in a ${DS} s day (the clock's day gave about 100, and the invented hunger clock stopped a cutter ~50 s after he arrived)`);
}

{ // the one way to add a task to a day: a duty (a reason to start, a place, a reason to stop)
  const {newRun, stepRun} = await import("../src/game/frontier/world/day/run.js"), {EmergentDays} = await import("../src/game/frontier/world/day/emergent.js");
  const em = new EmergentDays(null); let wants = true;
  const WALK_HOME = 10, person = {bar: {hunger: 15, saturation: 0}}, still = {interrupt: null}; // the body stands; the walk home takes 10 s
  em.av = {g: {ages: {daySeconds: 720}}, rt: {packsOn: false}}; em.homeWalkSeconds = () => WALK_HOME;
  em.addDuty({id: "sell", wants: () => wants && {doing: "is selling at the stall", spot: [3, 3]}, stops: () => (wants ? null : "sold out")});
  const tasks = collapseWork([task("w:go", "go", 1, "works"), task("w:work", "work", 1, "works"), task("s:go", "go", 5, "is eating", {meal: true}), task("s:eat", "eat", 5, "is eating", {meal: true})].map(t => ({...t, deadline: 360, total: t.kind === "eat" ? 10 : Infinity})), 720);
  const run = newRun({id: 1, k: 0, tasks, now: 100, delay: 0});
  stepRun(run, 1, {arrived: true});
  em.offerDuties(person, run, still);
  check(run.tasks.slice(run.i).map(t => t.id).join() === "sell:go,sell:work,w:work,s:go,s:eat", "a duty puts its walk and work in front of the work under way");
  em.offerDuties(person, run, still);
  check(run.tasks.filter(t => t.id === "sell:go").length === 1, "a duty under way is not offered again");
  stepRun(run, 1, {arrived: true}); // at the stall
  const duty = run.tasks[run.i]; wants = false;
  duty.total = run.t; stepRun(run, 1, {arrived: true});
  check(run.tasks[run.i].id === "w:work", "when the duty stops the day goes back to the work it interrupted");

  // (market agent's flapping) after dusk a duty is not offered when the day's own rule would end it at once; a homeward duty (the shopping home to the crate) is offered, is not cut by the host task's bell and is not ended by the sunset
  wants = true;
  em.addDuty({id: "stow", homeward: true, wants: () => ({doing: "is putting the shopping away", spot: [1, 1]}), stops: () => null});
  const evening = newRun({id: 2, k: 0, tasks: tasks.filter(t => !t.duty), now: 100, delay: 0});
  evening.i = evening.tasks.findIndex(t => t.id === "w:work"); evening.now = 400; // 400 s of a 720 s day: past the sunset (360 s), the work task still under way
  check(em.offerDuties(person, evening, still) === true && evening.tasks[evening.i].id === "stow:go", "after dusk only the homeward duty is offered");
  check(evening.tasks.filter(t => t.id === "sell:go").length === 0, "after dusk the stall duty is not offered: its work would end in the next frame (no offer-and-end flapping)");
  check(evening.tasks[evening.i].deadline === Infinity, "a homeward duty is not cut by the host task's bell");
  check(em.stopRule(person, evening, WALK_HOME, false, {homeward: true}) === null && em.stopRule(person, evening, WALK_HOME, false, null) === "home", "the sunset ends work, not the walk home");

  // main's ruling (not approved by the owner): a hungry person with no food in the pack is not barred from buying food: hunger stops other work and offers, not the shop duty
  em.av = {g: {ages: {daySeconds: 720}}, rt: {packsOn: false, state: {snap: {day: 1}}}};
  const hungry = {bar: {hunger: 2, saturation: 0}, person: {id: 2}, town: {id: 0, stock: {bread: 5}}}, morning = newRun({id: 3, k: 0, tasks: tasks.filter(t => !t.duty), now: 100, delay: 0});
  morning.i = morning.tasks.findIndex(t => t.id === "w:work");
  check(em.stopRule(hungry, morning, WALK_HOME, false, null) === "hungry", "hungry with no meal in the pack: other work stops");
  check(em.stopRule(hungry, morning, WALK_HOME, false, {feeds: true}) === null, "hungry: the food-buying duty is not stopped by hunger");
  // main's job (v9page: a farmer walked 52 blocks to his field before the stall was offered): a duty is offered during the walk to work too, and not during the walk to supper
  wants = true; em.duties.delete("stow");
  const road = newRun({id: 5, k: 0, tasks: tasks.filter(t => !t.duty), now: 100, delay: 0});
  check(road.tasks[road.i].id === "w:go" && em.offerDuties(person, road, still) === true && road.tasks.slice(road.i).map(t => t.id).join() === "sell:go,sell:work,w:go,w:work,s:go,s:eat", "a duty is offered on the road to work: the walk to the stall goes in front of the walk to work");
  const home = newRun({id: 6, k: 0, tasks: tasks.filter(t => !t.duty), now: 100, delay: 0}); home.i = home.tasks.findIndex(t => t.id === "s:go");
  check(em.offerDuties(person, home, still) === false, "a duty is not offered on the walk home to supper");
  em.duties.delete("sell"); em.duties.delete("stow"); em.addDuty({id: "shop", feeds: true, wants: () => ({doing: "is buying bread at the stall", spot: [2, 2]}), stops: () => null});
  check(em.offerDuties(hungry, morning, still) === true && morning.tasks[morning.i].id === "shop:go", "hungry with no food: the shop duty is offered");
  em.duties.delete("shop"); em.addDuty({id: "chore", wants: () => ({doing: "is at a chore", spot: [2, 2]}), stops: () => null});
  const morning2 = newRun({id: 4, k: 0, tasks: tasks.filter(t => !t.duty), now: 100, delay: 0}); morning2.i = morning2.tasks.findIndex(t => t.id === "w:work");
  check(em.offerDuties(hungry, morning2, still) === false, "hungry: a duty that does not feed is not offered (the day goes home to eat)");
}

{ // the light rule (main's ruling 12-30, not approved by the owner): __frontierDayRule = "light": no clock stop; the walk home is budgeted against the real dark of the sky
  const {darkShare, DARK_SHARE} = await import("../src/game/frontier/world/day/tasks.js"), {EmergentDays} = await import("../src/game/frontier/world/day/emergent.js"), {newRun} = await import("../src/game/frontier/world/day/run.js"), {wordsOfBody, NO_LIGHT} = await import("../src/game/frontier/world/peoplecard.js");
  check(DARK_SHARE > 0.46 && DARK_SHARE < 0.48 && SUNSET - DARK_SHARE > 0.02, `the open sky is dark from ${DARK_SHARE.toFixed(3)} of the day, ${(SUNSET - DARK_SHARE).toFixed(3)} before the sunset constant`);
  check(darkShare(() => 1e-9) < 0.26 && Math.abs(darkShare(tod => (tod < 0.6 ? 1 : 0.1)) - 0.6) < 0.002, "darkShare finds the first dark after noon");
  globalThis.__frontierDayRule = "light"; const em = new EmergentDays(null);
  em.av = {g: {ages: {daySeconds: 720}}, rt: {packsOn: false}};
  const DS = 720, WALK_HOME = 10, person = {bar: {hunger: 15, saturation: 0}}, run = newRun({id: 1, k: 0, tasks: [{id: "w:work", kind: "work", leg: 1, deadline: 504, total: Infinity, until: true}], now: 345, delay: 0});
  check(em.stopRule(person, run, WALK_HOME, false, null) === "home", "at 345 s with 10 s to walk: the light rule sends the table's guest home (dark at 343 s)");
  run.supper = {joins: false};
  check(em.stopRule(person, run, WALK_HOME, false, null) === "home", "a person who does not join the table still sets off by the light plus the walk home (12 adults were still walking 30 s after dusk; not approved by owner)");
  check(em.stopRule(person, run, WALK_HOME, true, null) === "dark", "...and stops the moment it is dark at his work place (no lamp)");
  check(wordsOfBody({doing: "works", x: 0, z: 0, rig: {}}, {x: 0, z: 0, moving: false}, false, {why: "dark"}) === NO_LIGHT && wordsOfBody({doing: "works", x: 0, z: 0, rig: {}}, {x: 0, z: 0, moving: false}, false, null) === "works", "the card says he cannot see to work in the dark, and only then");
  { // main's ruling 12-30: no porridge from the town's grain, a meal is a whole serving of a real food, a hungry body with nothing at home to eat is not sent home, and the card says eating only when a bite is booked
    const {servable} = await import("../src/game/frontier/world/day/hunger.js");
    const hungry = {bar: {hunger: 2, saturation: 0}, person: {id: 1}, town: {id: 0, stock: {bread: 0.97, fish: 0.5, grain: 100}}};
    em.av = {g: {ages: {daySeconds: 720}}, rt: {packsOn: false, state: {snap: {day: 1}}}};
    check(JSON.stringify(servable({bread: 0.97, fish: 3, grain: 100})) === JSON.stringify({grain: 0, fish: 3, bread: 0}), "servable: grain is never served, a food short of one whole serving reads 0");
    check(em.mealAtHome(hungry) === null, "bread 0.97, fish 0.5 and grain 100 in the town: no meal at home (a person used to draw bread or fish at random and find 'no food' beside the grain)");
    check(em.stopRule(hungry, newRun({id: 1, k: 0, tasks: [{id: "w:work", kind: "work", leg: 1, deadline: 504, total: Infinity, until: true}], now: 100, delay: 0}), 10, false, null) === null, "hungry at the sprint-blocked bar with nothing to eat at home: no hunger stop (he is not sent home to sit)");
    hungry.town.stock.bread = 2;
    check(em.mealAtHome(hungry)?.kind === "bread" && em.stopRule(hungry, newRun({id: 1, k: 0, tasks: [{id: "w:work", kind: "work", leg: 1, deadline: 504, total: Infinity, until: true}], now: 100, delay: 0}), 10, false, null) === "hungry", "two bread in the town: the meal is bread and the hunger stop sends him home");
    check(em.sitsWithoutEating({kind: "eat", decided: true}) && !em.sitsWithoutEating({kind: "eat", decided: true, item: "bread"}) && !em.sitsWithoutEating({kind: "eat"}) && !em.sitsWithoutEating({kind: "work", decided: true}), "a meal task that decideMeal booked no bite for is not 'eating'");
    const {skipAfterStop, resumeWork} = await import("../src/game/frontier/world/day/run.js");
    const mk = () => newRun({id: 1, k: 0, tasks: [{id: "w:go", kind: "go", leg: 1, deadline: 9}, {id: "w:work", kind: "work", leg: 1, deadline: 90, until: true, total: Infinity}, {id: "s:go", kind: "go", leg: 2, deadline: 99}, {id: "s:eat", kind: "eat", leg: 2, deadline: 99, total: 5}, {id: "e:stay", kind: "stay", leg: 3, deadline: 200, total: Infinity}], now: 0, delay: 0});
    const stopped = mk(); stopped.i = 2; skipAfterStop(stopped, "hungry"); stopped.i = 3; // the hunger ended the work; he walked home and the meal task is under way
    check(resumeWork(stopped) && stopped.tasks.map(t => t.id).join() === "w:go,w:work,s:go,s:eat,w:go:again,w:work:again,e:stay" && stopped.tasks[4].deadline === 90, "a hunger stop that found no meal at home: the work he left (and its walk) is put in again after the meal task, due at the stretch's bell");
    const dusk = mk(); dusk.i = 2; skipAfterStop(dusk, "home"); dusk.i = 3;
    check(!resumeWork(dusk) && dusk.tasks.length === 5, "a stop by dusk puts no work back");
  }
  const {collapseWork} = await import("../src/game/frontier/world/day/tasks.js");
  check(collapseWork(day, 100, () => false, 0.7)[1].deadline === 70, "collapseWork takes the share of the bell");
  const {tooDark} = await import("../src/game/frontier/world/day/tasks.js");
  check(tooDark({interrupt: null, dim: true}, true) && tooDark({interrupt: {why: "dark"}, dim: false}, false) && !tooDark({interrupt: null, dim: true}, false) && !tooDark({interrupt: null, dim: false}, true), "tooDark: an interrupted act, or standing at the work in the dim; walking in the dim is not stopped");
  const farm = [{id: "w:go", kind: "go", leg: 1, deadline: 20, place: {doing: "works", spot: [1, 1], round: {byDay: () => 1}}}, {id: "w:work", kind: "work", leg: 1, deadline: 20, place: {doing: "works", spot: [1, 1], round: {byDay: () => 1}}}, {id: "l:go", kind: "go", leg: 3, deadline: 40, place: {meal: true, doing: "is eating"}}, {id: "l:eat", kind: "eat", leg: 3, deadline: 40, place: {meal: true, doing: "is eating"}}, {id: "s:go", kind: "go", leg: 5, deadline: 60, place: {meal: true, doing: "is eating"}}, {id: "s:eat", kind: "eat", leg: 5, deadline: 60, place: {meal: true, doing: "is eating"}}];
  check(collapseWork(farm, 100) === farm && collapseWork(farm, 100, () => false, 0.5, true).map(t => t.id).join() === "w:go,w:work,s:go,s:eat", "a farm round of the clock keeps the clock's legs; a farmer whose body works the real field has one stretch to the sunset");
}

if (process.env.QUICK) { console.log(failed ? `${failed} FAILED` : "quick part ok (the town runs are skipped)"); process.exit(failed ? 1 : 0); } // the town runs below take about 6 minutes

// a town: the same woodcutters, the clock's day and the body's day
const {measureTown} = await import("../src/game/frontier/match/measure.js");
const TOWN = 4, DAYS = 10, workOf = (outcomes, ids) => outcomes.filter(o => ids.has(o.id)).reduce((s, o) => s + o.seconds.work + o.seconds.wait, 0);
// the town part runs the rule the game runs ("light", main's ruling 12-30, not approved by the owner), under the game's day cycle: with no sky the work place never goes dark and a person who works on has no end but hunger
const run = rule => { globalThis.__frontierDayRule = rule; const r = measureTown({simId: "v8", townId: TOWN, days: rule !== "clock" ? DAYS : 3, emergent: ["woodcutter", "miner", "smith"], dayCycle: rule !== "clock"}); const ids = new Set(r.head.entries.filter(e => r.head.av.emergent.covers(e)).map(e => e.person.id)); return {r, ids, days: rule !== "clock" ? DAYS : 3}; };
const old = run("clock"), now = run("light"), perDay = x => workOf(x.r.outcomes, x.ids) / x.ids.size / x.days;
check(perDay(now) > perDay(old), `seconds at the post (work + wait) per person-day: the light rule's day (the one the game runs) ${perDay(now).toFixed(0)} against the clock's ${perDay(old).toFixed(0)}`);
{ // nobody stops by hunger or tiredness: only the sunset (home) or the dark
  const stops = new Map(); for (const o of now.r.outcomes) for (const s of o.stopped) stops.set(s.why, (stops.get(s.why) ?? 0) + 1);
  check(stops.size > 0 && [...stops.keys()].every(why => why === "home" || why === "dark"), `work stops: ${JSON.stringify(Object.fromEntries(stops))}`);
}
{ // a miner underground with torches still ends his day: dark does not end his work (he hangs a torch: 135f02194), the "home" stop does. He knows it is dusk from the clock, not from the light at his cell: the time of day plus the seconds his walk home takes reach the share of the day at which the sky is dark (tasks.js needStop, the light rule's duskAt)
  const miners = new Set(now.r.head.entries.filter(e => now.ids.has(e.person.id) && e.person.job === "miner").map(e => e.person.id)), days = now.r.outcomes.filter(o => miners.has(o.id) && o.seconds.work > 0);
  check(days.length > 0 && days.every(o => o.stopped.some(s => s.why === "home" || s.why === "dark")), `${days.length} miner days with work: every one ended by "home" or "dark" (${days.filter(o => o.stopped.some(s => s.why === "home")).length} by home)`);
}
{ // real items: what the bodies ate is counted once, and never above what the town had
  const em = now.r.head.av.emergent, all = [...em.outcomes, ...now.r.head.entries.filter(e => e.day).map(e => e.day.outcome)];
  const items = all.flatMap(o => Object.entries(o.items)), ate = all.flatMap(o => o.eaten.filter(m => m.item));
  const total = items.reduce((s, [, n]) => s + n, 0), points = all.reduce((s, o) => s + (o.eatenPoints ?? 0), 0);
  check(total > 0 && Number.isInteger(total), `${total} real items were eaten in ${DAYS} days`);
  check(all.every(o => Object.values(o.items).every(Number.isInteger)), "items are whole");
  check(all.every(o => o.eaten.filter(m => m.item).length <= Object.values(o.items).reduce((s, n) => s + n, 0)), "no meal records an item that was not counted");
  check(points > 0 && ate.length <= total, "points eaten follow the items");
}
{ // nobody starves with food in the house
  const bars = now.r.head.entries.filter(e => now.ids.has(e.person.id) && e.bar).map(e => e.bar.hunger);
  check(bars.length > 0 && bars.every(h => h > 0), `after ${DAYS} days the lowest bar is ${Math.min(...bars).toFixed(1)} of 20`);
  const noFood = now.r.head.av.emergent.outcomes.filter(o => o.skippedMeals.some(m => m.why === "no food")).length;
  console.log("days with a meal skipped for no food:", noFood, "of", now.r.head.av.emergent.outcomes.length);
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
