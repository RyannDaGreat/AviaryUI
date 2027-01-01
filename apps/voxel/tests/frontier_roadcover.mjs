// econ12 (main's ruling 12-31, not approved by the owner): switch roadCover (default 0). A person who leaves for the road leaves, out of his OWN coin and his OWN food beyond his leg, what the people left at home need for the days away. No town payer, no free food.
// Cases: a house at home with no coin and no food gets its cover in coin from the traveller; food beyond his leg moves first; a traveller with nothing gives nothing; a house that already holds its cover gets nothing; in a run the switch writes road_cover events and the default does not.
// Run: node apps/voxel/tests/frontier_roadcover.mjs   (fails on the old code: no leaveCover, no switch)
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, FOODS, Q, ADULT_AGE, DAYS_PER_YEAR, mealCostOf} from "../src/game/frontier/v9/data.js";
import {ageOf} from "../src/game/frontier/v9/world.js";
import {leaveCover} from "../src/game/frontier/v9/help.js";
import {heldMeals} from "../src/game/frontier/v9/goods.js";
import {mealsOf} from "../src/game/frontier/v9/sim.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const DAYS = 3, TRAVELLER_COIN = 500, RUN_YEARS = 6;
check(ID.v9.roadCover === 0, "roadCover is off by default");
/** Command. A fresh world where a traveller (an adult with a spouse at home) leaves a house holding no coin and no food; returns {w, t, n, home, holder}. */
function house() {
  const w = iterations.v9.create("t-roadcover").world, t = w.towns[0], adults = w.living.filter(p => p.town === 0 && p.alive && ageOf(w, p) >= ADULT_AGE), n = adults[0], mate = adults[1];
  for (const p of w.living.filter(p => p.town === 0)) { p.hold.fill(0); p.coin = 0; p.head = p.id; }
  mate.head = n.head = n.id; mate.away = -1; n.coin = TRAVELLER_COIN;
  return {w, t, n, mate};
}
const need = (w, ps, days) => days * ps.reduce((s, m) => s + mealsOf(ageOf(w, m)), 0), cheapest = t => Math.min(...FOODS.map(g => mealCostOf(t.price[g], g)));
const a = house(), r = leaveCover(a.w, a.t, a.n, DAYS), expectCoin = Math.ceil(need(a.w, [a.mate], DAYS) * cheapest(a.t));
check(r.coin === expectCoin && a.mate.coin === expectCoin && a.n.coin === TRAVELLER_COIN - expectCoin, "a house with no coin and no food gets its days-away cover in coin from the traveller (" + r.coin + " of " + TRAVELLER_COIN + ")");
check(a.w.events.some(e => e.kind === "road_cover" && e.actors[0] === a.n.id && e.actors[1] === a.mate.id), "the cover is an event with a named giver and receiver");
const b = house(); b.n.hold[G.bread] = 100 * Q; const rb = leaveCover(b.w, b.t, b.n, DAYS);
check(rb.meals > 0 && rb.coin === 0 && heldMeals([b.mate]) >= need(b.w, [b.mate], DAYS) - 1e-6, "his own food beyond his own leg goes first (" + rb.meals.toFixed(2) + " meals), then no coin is needed");
check(heldMeals([b.n]) >= DAYS * mealsOf(ageOf(b.w, b.n)) - 1e-6, "he keeps his own leg's meals");
const c = house(); c.n.coin = 0; const rc = leaveCover(c.w, c.t, c.n, DAYS);
check(rc.meals === 0 && rc.coin === 0 && rc.lack > 0 && c.w.events.every(e => e.kind !== "road_cover"), "a traveller with nothing gives nothing: no free food, no town payer (lack " + rc.lack.toFixed(2) + ")");
const d = house(); d.mate.hold[G.bread] = 1000 * Q; const rd = leaveCover(d.w, d.t, d.n, DAYS);
check(rd.meals === 0 && rd.coin === 0 && d.n.coin === TRAVELLER_COIN, "a house that already holds its cover gets nothing");
/** Command. Runs a default world RUN_YEARS years with roadCover = on; returns the road_cover events. */
function run(on) { ID.v9.roadCover = on; const s = iterations.v9.create("t-roadcover-run"); for (let k = 0; k < RUN_YEARS * DAYS_PER_YEAR; k++) s.step(1); return s.world.events.filter(e => e.kind === "road_cover"); }
const off = run(0), on = run(1);
check(off.length === 0, "switch off: no road_cover event in " + RUN_YEARS + " years");
check(on.length > 0, "switch on: travellers leave cover (" + on.length + " events in " + RUN_YEARS + " years; this needs a default world with provisions and traders)");
console.log(failed ? "FAILED " + failed : "all ok");
process.exit(failed ? 1 : 0);
