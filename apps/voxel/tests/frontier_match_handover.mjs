// Hand-over round trips: leave (embodied -> aggregate), run the aggregate, come back, and compare with a town that stayed embodied the whole time.
// Stock piles: the piles a returning player sees equal those of a town that was never left. A person's place in their day: the restored spot is where the day puts them, and the gap between it and the body that stayed is printed (the standing line: watch it go to zero).
// Run: node tests/frontier_match_handover.mjs [--strict]     (--strict also fails when the mean gap is above GAP_TOLERANCE)
import {makeSim, makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {leaveStock, pilesOfStock, leaveDay, returnDay} from "../src/game/frontier/match/handover.js";
import {legAt} from "../src/game/frontier/world/schedule.js";
import {blocks} from "../src/game/blocks.js";

/** Mean blocks a villager may be from the spot the day puts them at when a player comes back: not approved by owner. Reason for the number: a villager who pops more than a few blocks from where they were is seen to jump. Only --strict checks it. */
const GAP_TOLERANCE = 3;
/** Times of day (share of the day) at which the stay-embodied bodies are compared with the restored spots: the market leg, the long lunch, the evening. */
const SAMPLE_TIMES = [0.22, 0.33, 0.58];
const DAYS_AWAY = 3;

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const strict = process.argv.includes("--strict");

// ---------- stock piles ----------
{
  const {sim} = makeSim("v7"), {sim: stayed} = makeSim("v7"), head = makeHeadTown({simId: "v7", townId: 3, sim});
  const town = head.rt.plan.towns.find(t => t.id === 3), stockOf = s => s.snapshot().towns.find(t => t.id === 3).stock;
  const left = leaveStock(stockOf(sim)), before = pilesOfStock(town, left);
  check(Object.isFrozen(left) && Object.keys(left).length > 0, `the stock leaves as an exact frozen copy (${Object.keys(left).length} goods)`);
  sim.step(DAYS_AWAY); stayed.step(DAYS_AWAY);
  const back = pilesOfStock(town, stockOf(sim)), never = pilesOfStock(town, stockOf(stayed));
  check(JSON.stringify(left) !== JSON.stringify(stockOf(sim)), `the stock really changed in ${DAYS_AWAY} days away (else the test shows nothing)`);
  check(JSON.stringify(back) === JSON.stringify(never), `after ${DAYS_AWAY} days in aggregate the piles drawn on return equal those of the town that stayed (${back.square.length} square piles, ${back.yards.length} yard piles)`);
  check(JSON.stringify(before) === JSON.stringify(pilesOfStock(town, left)), "the same stock draws the same piles twice");
  const grew = back.square.filter((p, i) => p.slots.length !== before.square[i]?.slots.length).length;
  console.log(`     ${grew} square piles changed their number of models over the ${DAYS_AWAY} days; goods with no model to draw: ${JSON.stringify(back.undrawn)}`);
}

// ---------- a person's place in their day ----------
{
  const head = makeHeadTown({simId: "v7", townId: 0}), seen = {};
  head.rt.clock = 1;
  runDays(head, 0.7, {onTick: h => {
    const tod = h.rt.clock % 1, hit = SAMPLE_TIMES.find(s => Math.abs(tod - s) < 0.5 / h.rt.g.ages.daySeconds);
    if (hit === undefined || seen[hit]) return;
    seen[hit] = h.entries.filter(e => e.mob).map(e => ({name: e.person.name, body: [e.mob.body.x, e.mob.body.z], left: leaveDay(h, e, tod), tod}));
  }});
  const all = SAMPLE_TIMES.flatMap(s => seen[s] ?? []);
  check(all.length > 0, `bodies sampled at ${SAMPLE_TIMES.join(", ")} of the day (${all.length} samples)`);
  check(all.every(s => s.left.leg === legAt(s.tod).name && s.left.share >= 0 && s.left.share < 1), "the kept place names the leg of the day and a share inside it");
  const gaps = all.map(s => Math.hypot(s.body[0] - s.left.x, s.body[1] - s.left.z)), mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  console.log(`     STANDING LINE: a body that stayed embodied vs the spot restored from the clock: mean ${mean.toFixed(1)} blocks, max ${Math.max(...gaps).toFixed(1)}, ${gaps.filter(g => g > GAP_TOLERANCE).length} of ${gaps.length} samples above ${GAP_TOLERANCE} blocks`);
  // come back: bodies are made where the day puts them, standing on the floor
  const fresh = makeHeadTown({simId: "v7", townId: 0}), entry = fresh.entries.find(e => !e.mob), tod = 0.33, put = returnDay(fresh, entry, tod);
  check(!!entry.mob && Math.hypot(entry.mob.body.x - put.x, entry.mob.body.z - put.z) < 1e-9, "a person who comes back has a body at the spot the day puts them");
  const below = fresh.world.getBlock(Math.floor(entry.mob.body.x), Math.floor(entry.mob.body.y) - 1, Math.floor(entry.mob.body.z)), inside = fresh.world.getBlock(Math.floor(entry.mob.body.x), Math.floor(entry.mob.body.y), Math.floor(entry.mob.body.z));
  check(!blocks[inside].solid || blocks[inside].shape !== "cube", `the restored body is not inside a solid cube (a seat or a bed is fine: they sit there): ${blocks[inside].name}`);
  console.log(`     (block under the restored feet: ${below})`);
  if (strict) check(mean <= GAP_TOLERANCE, `mean gap ${mean.toFixed(1)} is within ${GAP_TOLERANCE} blocks`);
}

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
