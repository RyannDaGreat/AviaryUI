// v9 has no town treasury (owner rule): (T1) the treasury-era constants are gone from v9/data.js and the founding coin has its honest name; (T2) the founding endowment leaves every town's treasury at 0 when the world is made;
// (T3) in two years of a real world every coin event is from one person to another person, or between a person and the frontier's account (newcomers, estates nobody found): never a town, a pool or a treasury.
// Fails on the code before it: TREASURY_PER_HEAD, SPEND, TRADER_CUT, ORDER_SELF_KEEP and ID.market.levyKeep were still there. Run: node tests/frontier_notreasury.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import * as data from "../src/game/frontier/v9/data.js";
import {startLedger, endOfDay} from "../src/game/frontier/v9/ledger.js";

const {ID, DAYS_PER_YEAR} = data, YEARS = 2, SEED = "t-notreasury";
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const endKind = holder => (/^p\d+\//.test(holder) ? "person" : holder.startsWith("out/") ? "frontier" : holder);

await test("T1: the treasury-era constants are gone, the founding coin is named for what it is", () => {
  for (const name of ["TREASURY_PER_HEAD", "SPEND", "TRADER_CUT", "ORDER_SELF_KEEP"]) assert.ok(!(name in data), name + " is still exported by v9/data.js");
  for (const key of ["levyKeep", "askStep", "askRevert"]) assert.ok(!(key in ID.market), "ID.market." + key + " is still there");
  assert.equal(data.FOUNDING_COIN_PER_HEAD, 40);
});

await test("T2: no town holds coin once the founders are endowed", () => {
  const sim = iterations.v9.create(SEED);
  for (const t of sim.world.towns) assert.equal(t.treasury, 0, "town " + t.id + " holds " + t.treasury);
});

await test("T3: every coin event of a real world is person to person or person to the frontier's account", () => {
  ID.v9.ledger.on = 1;
  const sim = iterations.v9.create(SEED), w = sim.world, led = startLedger(w, {strict: true, keepEvents: true});
  sim.step(YEARS * DAYS_PER_YEAR);
  const coin = led.events.filter(e => e.qty === "coin");
  assert.ok(coin.length > 100, "too few coin events to mean anything: " + coin.length);
  for (const e of coin) for (const end of [e.from, e.to]) assert.ok(["person", "frontier"].includes(endKind(end)), e.kind + " has an end that is neither a person nor the frontier: " + end);
  assert.equal(endOfDay(w).length, 0); assert.equal(led.violations.count, 0);
});

console.log(passed + " ok");
