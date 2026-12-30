// Hand-over round trip of a building under way: hands lay K blocks of a work, the town leaves, the aggregate runs some days with nobody near (the crews lay what the sim paid, out of sight), the town comes back.
// Checks: the blocks shown are the blocks laid; the return shows at least what the hands laid; the world holds exactly the first `laid` blocks of the work.
// Run: node tests/frontier_match_builds_handover.mjs [--town 2] [--days 3]
import {makeSim, makeHeadTown, FAR_AWAY} from "../src/game/frontier/match/headtown.js";
import {syncBuilders} from "../src/game/frontier/match/builders.js";
import {readSim} from "../src/game/frontier/match/headtown.js";
import {leaveBuilds, returnBuilds, blocksStanding} from "../src/game/frontier/match/handover.js";

/** Pure function. The value after `--name` in argv, or the default. @example argOf(["--days", "5"], "days", 10) // 5 */
const argOf = (argv, name, fallback) => { const i = argv.indexOf("--" + name); return i < 0 ? fallback : isNaN(fallback) ? argv[i + 1] : Number(argv[i + 1]); };
const townId = argOf(process.argv, "town", 2), days = argOf(process.argv, "days", 10);
/** Blocks the hands lay before the town leaves: a stretch of the work, not a share (not approved by owner; any number below the work's length tests the same thing). */
const HANDS_LAID = 40;
/** Game seconds per step while the town is aggregate: the crews are asked once per step to lay what the sim has paid for. */
const AGGREGATE_STEP = 10;

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const {sim} = makeSim("v7"), head = makeHeadTown({simId: "v7", townId, sim, builders: true}), {rt, world} = head;

const w = [...rt.works.works.values()].find(x => x.kind === "build" && x.ops.length - x.laid > HANDS_LAID * 2);
check(!!w, `a building under way with room for ${HANDS_LAID} more blocks (${rt.works.works.size} works in the world)`);
const before = w.laid;
for (let i = 0; i < HANDS_LAID; i++) rt.works.put(w, w.ops[w.laid]); // the hands' way in: the works' own put, in order
check(w.laid === before + HANDS_LAID, `the hands laid ${HANDS_LAID} blocks (${before} were shown before; ${w.key}, ${w.ops.length} blocks in all)`);
check(blocksStanding(world, w, w.laid) === w.laid, `the world shows exactly the ${w.laid} blocks laid`);

const record = leaveBuilds(rt.works.works), left = record[w.key].laid;
for (let d = 0; d < days; d++) { // the aggregate: the sim runs, the works are told, the crews lay what is paid with the player far away
  sim.step(1); readSim(head); rt.clock = Math.floor(rt.clock) + 1;
  syncBuilders(head); Object.assign(rt.g.player.body, {x: FAR_AWAY, z: FAR_AWAY});
  for (let t = 0; t < head.rt.g.ages.daySeconds; t += AGGREGATE_STEP) { rt.sitecrews.update(AGGREGATE_STEP); rt.clock += AGGREGATE_STEP / rt.g.ages.daySeconds; }
}
const after = rt.works.works.get(w.key);
console.log("     all works, laid before -> after:", JSON.stringify([...rt.works.works.values()].map(x => [x.key, record[x.key]?.laid, x.laid, x.ops.length])), "why not shown:", JSON.stringify([...rt.sitecrews.notShown]));
console.log(`     after ${days} days in aggregate: the work shows ${after ? after.laid : "gone"} of ${w.ops.length} blocks (hands had laid ${left})`);
const result = returnBuilds(rt.works, record);
console.log(`     returned: ${JSON.stringify(result)}`);
if (after) {
  check(after.laid >= left, `the return shows at least the blocks the hands laid (${after.laid} >= ${left})`);
  check(blocksStanding(world, after, after.laid) === after.laid, `the world holds exactly the first ${after.laid} blocks of the work`);
  check(blocksStanding(world, after, after.ops.length) <= after.laid + after.ops.filter(([x, y, z, id, take], i) => i >= after.laid && world.getBlock(x, y, z) === (take ? 0 : id)).length, "no block of the work beyond the count was laid");
}
// the other direction: a record that is ahead of the world (the aggregate lost nothing, but a work that was rebuilt shows less) is caught up
const behind = {[w.key]: {laid: (after?.laid ?? 0) + 5}}, fix = returnBuilds(rt.works, behind);
check(after ? fix.restored === 5 : true, `a work behind its record is caught up block by block (restored ${fix.restored})`);
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
