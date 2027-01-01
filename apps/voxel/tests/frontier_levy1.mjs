// Switches payService and comfortBuy (levy1 seat, theory seat's T45-17/18/19, not approved by the owner).
// payService 0: the coded wage pledge (commons.js payService) collects and pays nothing: no "paid" event for wage_builder / wage_guard / wage_scribe, no service day booked,
// nobody is given a builder, guard or scribe post by the planner (hire1 is off), and the coin books still balance (residual 0). payService 1 (default): the wages exist (control: the test can fail).
// comfortBuy 1 with mendUpkeep 1: flat upkeep is 0 and comfort buys still happen; comfortBuy 0 with mendUpkeep 1: no comfort buys (the old coupling).
// payProjects 0: the coded pledge for project materials, works upkeep and fireworks is off too (no "paid" row of material, upkeep_works, festival).
// Run: node apps/voxel/tests/frontier_levy1.mjs   (fails on the old code: payService does nothing, so wage rows appear with it 0)
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {ID, J, DAYS_PER_YEAR, upkeepOf} from "../src/game/frontier/v9/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const SEED = "frontier-3", YEARS = 3, PAID_JOBS = [J.builder, J.guard, J.scribe];
const sum = xs => xs.reduce((s, x) => s + x, 0);

/** Query. Every coin holder of the world summed from its fields: purses, pools, coin on the ground, treasuries, bounty escrow, project coin. */
function coinHeld(w) {
  let c = sum(w.npcs.map(n => n.coin)) + sum((w.pools ?? []).map(p => p.coin));
  for (const t of w.towns) c += (t.coinGround || 0) + (t.treasury || 0) + sum(t.bounties.map(b => b.escrow || 0)) + sum(t.projects.map(p => p.coin || 0));
  return c;
}

/**
 * Command (sets ID.v9 switches, builds and steps a sim). Runs YEARS years of the page's far world with the given switches.
 * @param {object} sw ID.v9 fields to set before the world is made @returns {{paid: Object<string, number>, serviceDays: number, unfunded: number, posts: number, residual: number}} paid: coin per "paid" what; posts: person-days with a builder, guard or scribe job; residual: coin held - (start + minted) + outside growth
 */
function run(sw) {
  const settings = demoSettingsOf("v9", "?sim=v9&real=1");
  setBodySettings("v9", settings);
  Object.assign(ID.v9, {payService: 1, payProjects: 1, comfortBuy: 0, mendUpkeep: 0}, sw);
  const sim = createDemoSim("v9", SEED, undefined, settings), w = sim.world;
  const start = coinHeld(w), startOut = w.outside, startMinted = w.minted ?? 0;
  let posts = 0;
  for (let d = 0; d < YEARS * DAYS_PER_YEAR; d++) { sim.step(1); posts += w.living.filter(n => n.alive && PAID_JOBS.includes(n.job)).length; }
  const paid = {};
  for (const e of w.events) if (e.kind === "paid") paid[e.data.what] = (paid[e.data.what] || 0) + e.data.coin;
  const mk = w.towns.map(t => t.mk);
  return {paid, serviceDays: sum(mk.map(m => sum(Object.values(m.serviceDays)))), unfunded: sum(mk.map(m => sum(Object.values(m.unfunded)))), posts, residual: coinHeld(w) - start - ((w.minted ?? 0) - startMinted) + (w.outside - startOut)};
}
const wages = r => sum(["wage_builder", "wage_guard", "wage_scribe"].map(k => r.paid[k] || 0));

const on = run({}), off = run({payService: 0});
console.log("payService 1: wages", wages(on), "service days", on.serviceDays, "posts", on.posts, "| payService 0: wages", wages(off), "service days", off.serviceDays, "unfunded", off.unfunded, "posts", off.posts, "residual", off.residual);
check(wages(on) > 0 && on.serviceDays > 0, "payService 1 (default): the coded wages are paid (control)");
check(wages(off) === 0, "payService 0: no wage_builder / wage_guard / wage_scribe row, no coin moved by payService");
check(off.serviceDays === 0 && off.unfunded === 0, "payService 0: no service day booked, no day counted as unfunded (the formula is not consulted)");
check(off.posts === 0, "payService 0: the planner gives no builder, guard or scribe post (nobody pays them; hire1 is off)");
check(off.residual === 0 && on.residual === 0, "coin residual 0 with payService 0 and 1");

const flat = run({mendUpkeep: 1}), kept = run({mendUpkeep: 1, comfortBuy: 1}), plain = run({});
console.log("comfort coin: mendUpkeep 0", plain.paid.comfort || 0, "| mendUpkeep 1", flat.paid.comfort || 0, "| mendUpkeep 1 + comfortBuy 1", kept.paid.comfort || 0);
check((plain.paid.comfort || 0) > 0, "mendUpkeep 0: comfort buys happen (control)");
check((flat.paid.comfort || 0) === 0, "mendUpkeep 1, comfortBuy 0: no comfort buys (the old coupling, unchanged)");
Object.assign(ID.v9, {mendUpkeep: 1, comfortBuy: 1});
check(upkeepOf("stone") === 0, "mendUpkeep 1 + comfortBuy 1: flat upkeep of stone is 0");
check((kept.paid.comfort || 0) > 0, "mendUpkeep 1 + comfortBuy 1: comfort buys still happen");
// payProjects 0: the second coded pledge (materials, works upkeep, fireworks) is off too; the books still balance
const PLEDGED = ["material", "upkeep_works", "festival"], pledged = r => sum(PLEDGED.map(k => r.paid[k] || 0));
const noProj = run({payService: 0, payProjects: 0});
console.log("pledged coin (material + upkeep_works + festival): payProjects 1", pledged(on), "| payProjects 0 (and payService 0)", pledged(noProj), "residual", noProj.residual);
check(pledged(on) > 0, "payProjects 1 (default): materials are bought with the coded pledge (control)");
check(pledged(noProj) === 0, "payProjects 0: no material, upkeep_works or festival payment");
check(noProj.residual === 0, "coin residual 0 with payProjects 0");
process.exit(failed ? 1 : 0);
