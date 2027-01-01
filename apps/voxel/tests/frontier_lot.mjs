// lot1/lot2 switch lot (theory seat T42-8 / T43-3 / T45-15; not approved by the owner): a stall deal is n whole units for k >= 1 whole copper, no sub-copper remainder carried, no credit. Run: node apps/voxel/tests/frontier_lot.mjs
// BEHAVIOUR first: a sim run with lot=1 moves whole copper for whole units and leaves no tab. On the code before the switch this section fails on a carry row or a payment under 1 copper (the switch is unknown there, so the run is a plain page run).
// Then the pure helper lotDeal (its doc examples); on the old code its export is missing, which is one more FAIL line.
import {iterations} from "../src/game/frontier/index.js";
import {ID, GOODS, Q, DAYS_PER_YEAR, applySwitches} from "../src/game/frontier/v9/data.js";
import * as economy from "../src/game/frontier/v9/economy.js";
import {SWITCH_BASE} from "../src/game/frontier/world/demosettings.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const YEARS = 3, FOOD = new Set(["grain", "bread", "fish"]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// behaviour: a sim of YEARS years under the page spec plus lot=1
const LOT_SPEC = process.env.LOT_SPEC ?? ",lot=1"; // LOT_SPEC="" runs the same checks on a run WITHOUT the switch (they must FAIL there: the red check on master, where "lot" is an unknown switch)
applySwitches(SWITCH_BASE.v9 + LOT_SPEC);
const sim = iterations.v9.create("frontier-1"), w = sim.world;
check(ID.v9.lot === 1, "lot=1 sets the switch");
sim.step(YEARS * DAYS_PER_YEAR);
const tabs = w.npcs.filter(n => Object.keys(n.carry ?? {}).length > 0).length, audit = economy.billsAudit(w);
check(audit.deals > 0, `the market dealt (${audit.deals} deals)`);
check(tabs === 0, `no person holds a tab (n.carry empty on every npc; ${tabs} hold one)`);
check(audit.paid === audit.worth && audit.leak === 0, `every deal's worth is whole coin paid (worth ${audit.worth}, paid ${audit.paid})`);
const foodPaid = w.events.filter(e => e.kind === "paid" && FOOD.has(e.data.what) && e.data.coin < 1);
check(foodPaid.length === 0, `no food payment below 1 whole copper (${foodPaid.length})`);
check(GOODS.length > 0 && Q === 100, "centi-units are Q = 100");

// pure helper (its doc examples)
const {lotDeal} = economy;
check(typeof lotDeal === "function", "economy.js exports lotDeal");
if (typeof lotDeal === "function") {
  check(same(lotDeal(0.07, 100, 50), {n: 100, coin: 7}), "lotDeal: 100 units at .07 are 7 copper");
  check(lotDeal(0.07, 10, 50) === null, "lotDeal: 10 units at .07 are less than one lot (15 units): no deal");
  check(lotDeal(7.4, 5, 3) === null, "lotDeal: 3 copper buy no whole unit at 7.4: no deal");
  check(same(lotDeal(1.1, 5, 3), {n: 3, coin: 3}), "lotDeal: 3.3 rounds to 3 copper");
  check(lotDeal(0.5, 100, 0) === null && lotDeal(2, 100, 0) === null, "lotDeal: a buyer with 0 coin gets no deal, at any price");
  check(lotDeal(0, 100, 50) === null, "lotDeal: a free good is not a lot deal (k >= 1)");
  check(same(lotDeal(0.1, 100, 50), {n: 100, coin: 10}), "lotDeal: 1 / 0.1 is a lot of 10, not 11");
  check(same(lotDeal(7.4, 5, 8), {n: 1, coin: 7}), "lotDeal: 8 copper buy one loaf at 7.4 (7 copper), not two (14.8)");
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
