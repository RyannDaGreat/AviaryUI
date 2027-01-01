// ask1 askHelp (theory46 row T46-1; the switch is not approved by the owner). A household in lack asks; a giver answers from his own surplus and the pair's record.
// Run: node tests/frontier_ask.mjs      (RP_MODE=off runs with the switch off: the behaviour half must FAIL there, on behaviour)
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {applySwitches, G, GOOD, GOODS, FOODS, Q, ID} from "../src/game/frontier/v9/data.js";
import {lackOf, surplusOf, trustOf, needChance, answerOf, buyableMeals, askOrder, mayAsk, pairKey, gaveOf, refusedOf, askHelp, bookOf, viewOf} from "../src/game/frontier/v9/ask.js";
import {residents, poolsOf} from "../src/game/frontier/v9/sim.js";
import {heldMeals} from "../src/game/frontier/v9/goods.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const near = (a, b) => Math.abs(a - b) < 1e-9;
const ON = process.env.RP_MODE !== "off";
const GRAIN = 2 / Q; // food moves in whole centi-units (help.js moveFood rounds up): a gift may pass the giver's surplus by one centi-unit's meals (a unit gives at most 2 meals)

// ---- the pure functions (the @example lines of ask.js)
check(lackOf(2, 3, 1, 1) === 4 && lackOf(2, 1, 5, 0) === 0, "lackOf: m x tau - S - B, never below 0");
check(surplusOf(10, 2, 3) === 4 && surplusOf(3, 2, 3) === 0, "surplusOf: S - m x tau, never below 0");
check(trustOf(0, 0) === 0.5 && near(trustOf(6, 2), 0.7) && near(trustOf(0, 8), 0.1), "trustOf: Laplace (1 + given) / (2 + given + refused)");
check(needChance(0, 0) === 0.5 && near(needChance(3, 8), 0.4), "needChance: (1 + lack days) / (2 + days)");
check(JSON.stringify(answerOf(3, 5, 0.5, 0.5, 0)) === '{"meals":3,"reason":"gift"}' && answerOf(8, 5, 0.5, 0.5, 0).meals === 5, "answerOf: gives min(U, X)");
check(answerOf(3, 0, 0.5, 0.5, 0).reason === "no surplus" && answerOf(3, 5, 0.1, 0.5, 0.2).reason === "rho pi < sigma" && answerOf(3, 5, 0.5, 0.5, 0.25).reason === "gift", "answerOf: refuses with no surplus, or when rho x pi < sigma (equal gives)");
check(buyableMeals(10, [{price: 3, meals: 1, units: 2}, {price: 2, meals: 1, units: 9}]) === 5 && buyableMeals(1, [{price: 3, meals: 1, units: 2}]) === 0, "buyableMeals: whole units, whole copper, cheapest meal first");
check(askOrder([{rho: 0.5, kin: false, key: 2}, {rho: 0.5, kin: true, key: 9}, {rho: 0.9, kin: false, key: 5}]).map(c => c.key).join() === "5,9,2", "askOrder: rho, then kin, then key");
check(mayAsk(undefined, 3, 7, 0) && !mayAsk({U: 3, ver: 1, until: 9}, 3, 7, 1) && mayAsk({U: 3, ver: 1, until: 9}, 4, 7, 1) && mayAsk({U: 3, ver: 1, until: 9}, 3, 9, 1) && mayAsk({U: 3, ver: 1, until: 9}, 3, 7, 2), "mayAsk: a refusal holds until U rises, the pair has a new row, or the giver's supply day comes");
check(pairKey(7, 3) === "3|7" && gaveOf({ids: [3, 7], G: [5, 1]}, 3) === 5 && gaveOf({ids: [3, 7], G: [5, 1]}, 7) === 1 && refusedOf({ids: [3, 7], D: [5, 1]}, 7) === 1 && gaveOf(undefined, 3) === 0, "row accessors read the right direction");

// ---- fixture: the reciprocity bites (a household that always refused is asked last and refused when it asks)
const settings = demoSettingsOf("v9", "?real=1");
setBodySettings("v9", {...settings, actors: null});
applySwitches(switchSpecOf("v9", settings) + ",askHelp=" + (ON ? 1 : 0));
{
  const sim = createDemoSim("v9", "frontier-1", undefined, settings), w = sim.world;
  sim.step(30);
  const t = w.towns.find((tt, i) => poolsOf(w, residents(w)[i]).all.filter(p => p.adults.length).length >= 4);
  const pools = poolsOf(w, residents(w)[t.id]), usable = pools.all.filter(p => p.adults.length);
  const need = p => { const v = viewOf(w, t, p, 0); return v.m * v.tau; };
  const [A, G1, G2, G3] = [...usable].sort((x, y) => need(y) - need(x)); // A has the largest need: G1's surplus (40% of it) cannot cover it
  const b = bookOf(w); b.trace = []; b.next = 1000;
  [A, G1, G2, G3].forEach((p, i) => { b.mem[i + 1] = p.members.map(m => m.id); for (const m of p.members) b.ids[m.id] = i + 1; });
  const [kA, kG1, kG2, kG3] = [1, 2, 3, 4];
  const bread = G.bread, perUnit = GOOD[GOODS[bread]].food;
  const setFood = (p, meals) => { for (const m of p.members) for (const g of FOODS) m.hold[g] = 0; p.adults[0].hold[bread] = Math.round(meals / perUnit * Q); for (const m of p.members) m.coin = 0; };
  for (const g of FOODS) { t.claims[g] = []; t.stock[g] = 0; }
  const SURPLUS_G1 = 0.4 * need(A); // meals G1 holds over his own need: less than A's lack, so A goes on to ask others
  const reset = () => { setFood(A, 0); setFood(G1, need(G1) + SURPLUS_G1); setFood(G2, need(G2) + 100); setFood(G3, 0); };
  b.rows[pairKey(kG1, kA)] = {ids: [kA, kG1], G: [0, 5], D: [0, 0], asks: 1, last: 0, ver: 1}; // G1 gave A 5 meals
  b.rows[pairKey(kG2, kA)] = {ids: [kA, kG2], G: [0, 0], D: [20, 10], asks: 2, last: 0, ver: 1}; // A refused G2 20 meals; G2 refused A 10
  b.hh[kG2] = {lackDays: 0, days: 0, sigma: 0.3}; b.hh[kG1] = {lackDays: 0, days: 0, sigma: 0}; b.hh[kG3] = {lackDays: 0, days: 0, sigma: 0}; b.hh[kA] = {lackDays: 0, days: 0, sigma: 0};
  const fake = {all: [A, G1, G2, G3]}, mealsAll = () => [A, G1, G2, G3].reduce((s, p) => s + heldMeals(p.members), 0), coinAll = () => [A, G1, G2, G3].reduce((s, p) => s + p.members.reduce((c, m) => c + m.coin, 0), 0);
  const call = () => { b.day = -1; return askHelp(w, t, [], fake); };
  reset();
  const m0 = mealsAll(), c0 = coinAll(), U = viewOf(w, t, A, kA).U;
  const given = call(), tr = b.trace.filter(r => r.asker === kA);
  check(U > SURPLUS_G1 && tr.length >= 3, "fixture: A lacks " + U.toFixed(2) + " meals and asks " + tr.length + " households");
  check(ON && tr[0].giver === kG1 && tr[0].reason === "gift" && tr[0].meals > 0 && tr[0].meals <= SURPLUS_G1 + GRAIN, "a1/a2: A asks G1 first (he gave before) and G1 gives no more than his surplus " + SURPLUS_G1.toFixed(2) + " (not a share)");
  check(ON && tr[tr.length - 1].giver === kG2 && tr[tr.length - 1].reason === "rho pi < sigma", "a household that always refused (G2) is asked last and refuses when asked (rho x pi " + (tr.length ? (tr[tr.length - 1].rho * tr[tr.length - 1].pi).toFixed(4) : "?") + " < sigma 0.3)");
  check(ON && Math.abs(mealsAll() - m0) < 1e-6 && coinAll() === c0 && given > 0, "goods balance and coin residual 0 over the answers (given " + given.toFixed(2) + " meals)");
  const row = b.rows[pairKey(kG2, kA)];
  check(ON && row.ver === 2 && near(row.D[1], 10 + tr[tr.length - 1].U) && row.ids.includes(kA) && row.ids.includes(kG2), "the refusal wrote D to the pair's row (both owners), version 2");
  const n1 = b.trace.length; reset(); call();
  check(ON && b.trace.slice(n1).every(r => r.giver !== kG2), "a refused pair is not asked again with the same lack and no new row");
  const hold = b.standing[kA + ">" + kG2];
  check(ON && hold && hold.until > w.day, "the refusal holds until the giver's next supply day (" + (hold && hold.until) + ")");
  const n2 = b.trace.length; reset(); b.rows[pairKey(kG2, kA)].ver++; call();
  check(ON && b.trace.slice(n2).some(r => r.giver === kG2), "a new row of the pair lets A ask G2 again");
  const day0 = w.day, n3 = b.trace.length; reset(); w.day = hold.until; call(); w.day = day0;
  check(ON && b.trace.slice(n3).some(r => r.giver === kG2), "the giver's next supply day passing lets A ask again");
  const n4 = b.trace.length; reset(); b.standing[kA + ">" + kG2].U = 0; call(); // U now rose above what the refusal held
  check(ON && b.trace.slice(n4).some(r => r.giver === kG2), "a higher lack than at the refusal lets A ask again");
  const n5 = b.trace.length; setFood(A, 0); setFood(G1, 0); setFood(G2, 0); setFood(G3, 0); for (const p of [G1, G2, G3]) p.adults[0].hold[bread] = Math.round((need(p) + 5) / perUnit * Q); setFood(A, need(A) + 1); call();
  check(ON && b.trace.slice(n5).every(r => r.asker !== kA), "a household that holds all it needs does not ask");
}

// ---- behaviour in the sim: every ask, gift and refusal of 10 years, replayed from the record
{
  applySwitches(switchSpecOf("v9", settings) + ",ledger=1,estateChain=1,leaveTakeBack=1,roundDeal=1,coinLand=1,noOutsidePurse=1,mendUpkeep=1,askHelp=" + (ON ? 1 : 0));
  const sim = createDemoSim("v9", "frontier-1", undefined, settings), w = sim.world, b = bookOf(w);
  b.trace = [];
  const DAYS = 120;
  for (let d = 0; d < DAYS; d++) sim.step(1);
  const tr = b.trace, gifts = tr.filter(r => r.reason === "gift" && r.meals > 0);
  console.log("asks " + tr.length + ", gifts " + gifts.length + ", meals given " + gifts.reduce((s, r) => s + r.meals, 0).toFixed(1) + ", ask events " + JSON.stringify(b.stats));
  check(ON && tr.length > 0, "households asked in 10 years");
  check(tr.every(r => r.U > 0), "a1: only a household in lack asks (every ask has U > 0)");
  const over = tr.filter(r => r.meals > Math.min(r.X, r.U) + GRAIN);
  check(over.length === 0, "a2: no gift above the giver's surplus or the asker's lack (more than one centi-unit's meals): " + over.length + " over" + (over[0] ? " e.g. " + JSON.stringify(over[0]) : ""));
  const coded = w.events.filter(e => e.kind === "gift" && e.data.what === "food" && !e.data.ask);
  check(!ON || coded.length === 0, "a2: no gift by the coded feed share while the switch is on (" + coded.length + ")");
  // a3: replay the answers on a shadow record: each answer's rho, pi and reason must come from the record, and the shadow must end equal to the book
  const shadow = {};
  let wrong = 0;
  for (const r of tr) {
    const k = pairKey(r.giver, r.asker), row = shadow[k] ??= {ids: [Math.min(r.giver, r.asker), Math.max(r.giver, r.asker)], G: [0, 0], D: [0, 0]};
    const rho = trustOf(gaveOf(row, r.asker), refusedOf(row, r.asker));
    if (!near(rho, r.rho) || answerOf(r.U, r.X, rho, r.pi, r.sigma).reason !== (r.reason === "gift" && r.meals === 0 ? "gift" : r.reason)) wrong++;
    if (r.reason !== "no surplus") { const side = r.giver === row.ids[0] ? 0 : 1; row.G[side] += r.meals; row.D[side] += r.reason === "rho pi < sigma" ? r.U : 0; }
  }
  const live = new Set(Object.keys(b.mem).map(Number));
  const diffs = Object.keys(shadow).filter(k => k.split("|").every(x => live.has(+x)) && b.rows[k] && (!near(b.rows[k].G[0], shadow[k].G[0]) || !near(b.rows[k].G[1], shadow[k].G[1]) || !near(b.rows[k].D[0], shadow[k].D[0]) || !near(b.rows[k].D[1], shadow[k].D[1])));
  check(wrong === 0, "a3: every answer is recomputed from the record (rho from the pair's G and D; the reason from answerOf): " + wrong + " wrong of " + tr.length);
  check(diffs.length === 0, "a3: the record equals the replay of the answers: " + diffs.length + " pairs differ (pairs whose household ended are skipped)");
  const liveGifts = gifts.filter(r => live.has(r.giver) && live.has(r.asker)); // a gift between households that ended has its row passed to heirs
  check(liveGifts.length > 0 && liveGifts.every(r => { const row = b.rows[pairKey(r.giver, r.asker)]; return row && row.ids.includes(r.giver) && row.ids.includes(r.asker); }), "a3: every gift has a row with both owners (" + liveGifts.length + " gifts)");
}
console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
