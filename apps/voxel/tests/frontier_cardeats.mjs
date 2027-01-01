// The card says "is eating at home" only when a bite is booked for that meal (main's ruling 12-30, not approved by the owner): in a head town (v7 Coldfield, the emergent day) whose stock holds no whole serving of bread or fish
// (bread 0.5, fish 0.3 and grain 100: wheat is not eaten) nobody may be shown eating for more than the one frame before decideMeal answers, nobody eats, and the stock is not touched; with bread in stock every run of the eating word has its bite.
// Run: node tests/frontier_cardeats.mjs   (about 2 minutes)
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {bodyDoing} from "../src/game/frontier/world/peoplecard.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";

const TOWN = "Coldfield", DAYS = 2, TICK_S = 0.1, ADULT_AGE = 16, EATING = "is eating at home";
const START_HUNGER = 10; // under 12 = 20 minus the 8 points of a loaf (hunger.js canEat)
const DECIDE_FRAME_S = 2; // the word is shown for the one frame before decideMeal answers (it runs in the body's after-step), so a run of up to the sample step plus one second is not a lie
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); return ok; };

/** Command. Plays DAYS game days of Coldfield with the town's stock fixed at `stock`; returns {runs: eating-word runs [{seconds, booked}], pointsEaten, adults}. */
function play(stock) {
  let head = makeHeadTown({work: true});
  const snapTown = head.sim.snapshot().towns.find(t => t.name === TOWN);
  if (!snapTown) throw new Error("no town " + TOWN);
  if (head.town.id !== snapTown.id) head = makeHeadTown({sim: head.sim, townId: snapTown.id, work: true});
  const {rt, av} = head, DS = rt.g.ages.daySeconds, state = new Map(), runs = [];
  rt.clock = 1;
  for (const e of head.entries) e.bar = {hunger: START_HUNGER, saturation: 0}; // everyone can eat a whole loaf at the first meal (a full bar refuses: "not hungry"), and nobody is at the hungry stop
  let next = rt.clock * DS, pointsEaten = 0;
  runDays(head, DAYS, {tick: TICK_S, dayCycle: true, onDay: h => { for (const e of h.entries) Object.assign(e.town.stock, stock); }, onTick: h => {
    const t = rt.clock * DS; if (t + 1e-9 < next) return; next += 1;
    for (const e of h.entries) {
      if (e.person.age < ADULT_AGE) continue;
      Object.assign(e.town.stock, stock);
      const w = av.placeAt(e, rt.timeOfDay()), word = e.chat ? "" : (av.notes.get(e.person.id) ?? bodyDoing(w.doing, w, e.mob?.body).doing), booked = !!(e.day && currentOf(e.day)?.item), id = e.person.id, open = state.get(id);
      if (word === EATING) { if (open) { open.seconds++; open.booked ||= booked; } else state.set(id, {seconds: 1, booked}); }
      else if (open) { runs.push(open); state.delete(id); }
    }
  }});
  for (const e of head.entries) pointsEaten += e.day?.outcome?.eatenPoints ?? 0;
  for (const o of av.emergent.outcomes) pointsEaten += o.eatenPoints ?? 0;
  return {runs: [...runs, ...state.values()], pointsEaten};
}

const NO_FOOD = {bread: 0.5, fish: 0.3, grain: 100}, FOOD = {bread: 500, fish: 0.3, grain: 100};
{
  const r = play(NO_FOOD), lies = r.runs.filter(x => !x.booked && x.seconds > DECIDE_FRAME_S);
  console.log(`  no whole serving: ${r.runs.length} eating-word runs, ${lies.length} longer than ${DECIDE_FRAME_S} s with no bite, points eaten ${r.pointsEaten}`);
  check(r.pointsEaten === 0, "stock with no whole serving of bread or fish (and 100 grain): nobody eats");
  check(lies.length === 0, "...and nobody is shown eating at home for more than the frame before decideMeal answers");
}
{
  const r = play(FOOD), lies = r.runs.filter(x => !x.booked && x.seconds > DECIDE_FRAME_S);
  console.log(`  bread in stock: ${r.runs.length} eating-word runs, ${lies.length} longer than ${DECIDE_FRAME_S} s with no bite, points eaten ${r.pointsEaten}`);
  check(r.pointsEaten > 0 && r.runs.some(x => x.booked), "with bread in stock people eat, and the eating word comes with a booked bite");
  check(lies.length === 0, "...and every run of the eating word longer than the decide frame has its bite");
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
