// A house's tier is a fact of the building: while coin moves between households (and so would swap a coin rank), no house lot of a town changes its home tier, so homeSig, the plan
// signature and works.js syncHouse (which redraws a house when its homeSig differs) stay put. Fails on the old code (tier = rank of coin per head, houses swapped tiers).
// Run: node tests/frontier_hometier.mjs   (DAYS=36 sim days by default, a plan every day, town 0 and every other town)
import {createDemoSim} from "../src/game/frontier/world/demosim.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {worldPlan, homeSig} from "../src/game/frontier/world/layout.js";
import {PLANS} from "../src/game/frontier/world/plan.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const DAYS = Number(process.env.DAYS ?? 36), SIM = "v9";
const sim = createDemoSim(SIM, DEMO.seed, PLANS[SIM].simOptions), ledgers = new Map(), tiers = new Map(), coins = new Map();
sim.step(DEMO.years * sim.snapshot().daysPerYear);
let flips = 0, example = "", plans = 0, coinMoves = 0;
for (let d = 0; d <= DAYS; d++) {
  if (d) sim.step(1);
  const snap = sim.snapshot(), plan = worldPlan(snap, null, {blocked: () => false, wet: () => false}, ledgers);
  plans++;
  for (const t of plan.towns) t.lots.forEach((lot, i) => {
    if (!lot.home) return;
    const k = `${t.id}:${ledgers.get(t.id).slots[i]}`;
    if (tiers.has(k) && tiers.get(k) !== lot.home.tier) { flips++; example ||= `${t.name} ${k} tier ${tiers.get(k)} -> ${lot.home.tier} on day ${d} (${homeSig(lot.home)})`; }
    tiers.set(k, lot.home.tier);
  });
  for (const t of snap.towns) for (const r of t.residents ?? []) { if (coins.has(r.id) && coins.get(r.id) !== r.coin) coinMoves++; coins.set(r.id, r.coin); }
}
check(coinMoves > 0, `coin moved ${coinMoves} times between residents over ${DAYS} days (the test means something)`);
check(tiers.size > 0, `${tiers.size} house lots seen in ${plans} plans`);
check(flips === 0, `no house lot changed its tier (${flips} flips${example ? ", e.g. " + example : ""})`);
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
