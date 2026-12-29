// Frontier v3 invariants: adapter shape, determinism, chunked stepping, save/load, closed money, goods ledger, biome-bound hazards,
// standing orders that deliver, and the musician story without v2's re-hire ping-pong. These hold whether v3 passes its balance
// kill criteria or not (see agents/reports/frontier295.md section 20). Run: node tests/frontier_v3.mjs
import {validateIteration} from "../src/game/frontier/adapter.js";
import {iterations} from "../src/game/frontier/index.js";
import {moneyOf, goodsOf} from "../src/game/frontier/v3/index.js";
import {HAZARDS} from "../src/game/frontier/v3/data.js";
import {countStories} from "../src/game/frontier/harness/stories.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const v3 = iterations.v3;
const DAYS = 12 * 15; // 15 sim years: long enough for trade, births, hazards and camps to have happened
const MAX_REHIRES = 3; // a musician may change venue a few times in a life; v2's ping-pong did it 190 times

check(!!validateIteration(v3, "t-adapter"), "v3 passes validateIteration");

// determinism: same seed, same hash; different seed, different hash
{
  const a = v3.create("t-det"), b = v3.create("t-det"), c = v3.create("t-other");
  a.step(DAYS); b.step(DAYS); c.step(DAYS);
  check(a.hash() === b.hash(), "same seed gives the same state after " + DAYS + " days");
  check(a.hash() !== c.hash(), "another seed gives another state");
  check(a.eventCount() === b.eventCount() && a.eventCount() > 0, "same event history length (" + a.eventCount() + ")");
}

// chunked stepping equals one-day stepping (the time machine steps in chunks)
{
  const a = v3.create("t-chunk"), b = v3.create("t-chunk");
  a.step(DAYS);
  for (const n of [1, 7, 30, 2, DAYS - 40]) b.step(n);
  check(a.hash() === b.hash(), "step(" + DAYS + ") equals steps 1+7+30+2+rest");
}

// save/load continues identically
{
  const a = v3.create("t-save");
  a.step(60);
  const b = v3.load(JSON.parse(JSON.stringify(a.save())));
  check(a.hash() === b.hash(), "loaded sim has the same hash");
  a.step(90); b.step(90);
  check(a.hash() === b.hash(), "saved and loaded sims stay identical for 90 more days");
}

// closed money and the goods ledger (produced - used - spoiled = goods in the world, caravans and camp loot included), every year
{
  const sim = v3.create("t-ledger"), w = sim.world, money0 = moneyOf(w);
  let moneyOk = true, goodsOk = true;
  for (let y = 0; y < 15; y++) {
    sim.step(12);
    if (moneyOf(w) !== money0) moneyOk = false;
    const g = goodsOf(w), L = w.ledger;
    for (let i = 0; i < g.length; i++) if (g[i] !== L.produced[i] - L.used[i] - L.spoiled[i]) goodsOk = false;
  }
  check(moneyOk, "money is constant (" + money0 + ") for 15 years");
  check(goodsOk, "goods in the world = produced - used - spoiled, every year");
}

// hazards are biome-bound: no tornado outside plains, no storm outside coast; forcing a wrong one throws
{
  const sim = v3.create("t-haz"), w = sim.world;
  sim.step(12 * 40);
  const bad = sim.events(0).filter(e => e.kind === "hazard" && HAZARDS.some(h => h.kind === e.data.hazard) && !HAZARDS.some(h => h.kind === e.data.hazard && h.biome === w.towns[e.town].biome));
  check(bad.length === 0, "no hazard outside its biome in 40 years");
  const wrong = w.towns.find(t => !HAZARDS.some(h => h.kind === "tornado" && h.biome === t.biome));
  let threw = false;
  try { sim.command({kind: "hazard", hazard: "tornado", town: wrong.id}); } catch { threw = true; }
  check(threw, "forcing a tornado on a " + wrong.biome + " town throws");
  const plains = w.towns.find(t => t.biome === "plains" && t.alive);
  check(!!plains, "every v3 world has a plains town");
  const before = sim.eventCount();
  sim.command({kind: "hazard", hazard: "tornado", town: plains.id});
  sim.step(1);
  check(sim.events(before).some(e => e.kind === "hazard" && e.data.hazard === "tornado" && e.town === plains.id), "a forced tornado hits " + plains.name);

  // owner stories v1 never told (one 40-year run is enough for both to appear); v2 re-hired the same musician up to 190 times
  const n = countStories(sim.events(0));
  check(n.musician_hired > 0, "musician_hired fires (" + n.musician_hired + " in 40 years)");
  check(n.raid_guards > 0, "raid_guards fires (" + n.raid_guards + " in 40 years)");
  const hires = {};
  for (const e of sim.events(0)) if (e.kind === "hired") hires[e.actors[0]] = (hires[e.actors[0]] || 0) + 1;
  const most = Math.max(0, ...Object.values(hires));
  check(most <= MAX_REHIRES, "no musician is hired more than " + MAX_REHIRES + " times in 40 years (most: " + most + ")");

  // standing orders: some are placed, and order caravans arrive
  const placed = sim.events(0).filter(e => e.kind === "order_placed").length;
  const deliveries = sim.events(0).filter(e => e.kind === "caravan_arrived" && e.data.order >= 0).length;
  check(placed > 0 && deliveries > 0, "standing orders placed (" + placed + ") and delivered (" + deliveries + " order caravans arrived)");
}


// player commands (the playable demo): trade at the town's price with clamps, pay, fill a bounty, clear a camp; goods ledger kept
{
  const sim = v3.create("t-player"); sim.step(12 * 30);
  const w = sim.world, snap = sim.snapshot(), t = snap.towns.find(x => x.alive), T = w.towns[t.id];
  const STONE = 5, stone0 = T.stock[STONE], tr0 = T.treasury; // stone is good 5 (v3/data.js GOODS)
  const buy = sim.command({kind: "player_trade", town: t.id, good: "stone", qty: 3, mode: "buy"});
  check(buy.units === Math.min(3, Math.floor(stone0 / 100)) && T.treasury === tr0 + buy.coin && buy.coin === Math.ceil(buy.units * buy.unit), "player buys stone at the town's price (" + JSON.stringify(buy) + ")");
  const huge = sim.command({kind: "player_trade", town: t.id, good: "stone", qty: 1e9, mode: "buy"});
  check(huge.units < 1e9 && typeof huge.reason === "string" && T.stock[STONE] < 100, "a buy larger than the stock is clamped and says why");
  const tr1 = T.treasury, sell = sim.command({kind: "player_trade", town: t.id, good: "tools", qty: 1e9, mode: "sell"});
  check(sell.units < 1e9 && T.treasury === tr1 - sell.coin && T.treasury >= 0 && typeof sell.reason === "string", "a sale larger than the treasury can pay is clamped");
  const tr2 = T.treasury, paid = sim.command({kind: "player_pay", town: t.id, coin: 5, why: "a delivery"});
  check(paid === Math.min(5, tr2) && T.treasury === tr2 - paid, "player_pay pays from the treasury");
  check(snap.towns.every(x => x.bounties.every(b => Number.isInteger(b.id))), "snapshot bounties carry their id");
  const withB = w.towns.find(x => x.alive && x.bounties.some(b => !b.filled));
  if (withB) {
    const bo = withB.bounties.find(b => !b.filled), esc = bo.escrow;
    check(sim.command({kind: "player_fill_bounty", town: withB.id, id: bo.id}) === esc && !sim.snapshot().towns[withB.id].bounties.some(b => b.id === bo.id), "player_fill_bounty pays the escrow and closes the bounty");
  }
  const e = w.edges.find(x => x.camp >= 0);
  if (e) { const r = sim.command({kind: "player_clear_camp", edge: e.id}); check(r.ok && e.camp < 0, "player_clear_camp clears the camp"); }
  check(sim.command({kind: "player_clear_camp", edge: w.edges.find(x => x.camp < 0).id}).ok === false, "clearing a road with no camp does nothing");
  let threw = false; try { sim.command({kind: "player_dance"}); } catch { threw = true; }
  check(threw, "an unknown command throws");
  sim.step(12);
  const {goodsOf} = await import("../src/game/frontier/v3/index.js");
  const L = w.ledger, have = goodsOf(w);
  const balanced = have.every((q, g) => q === L.produced[g] - L.used[g] - L.spoiled[g] + L.player.in[g] - L.player.out[g]);
  check(L.player.out[STONE] > 0 && balanced, "player goods are counted in w.ledger.player and the goods ledger balances");
}

console.log(failed ? failed + " FAILED" : "all passed");
process.exit(failed ? 1 : 0);
