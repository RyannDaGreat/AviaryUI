// Builders of one town laying blocks by hand, headless. Prints the works under way and what the hands laid per builder-day, beside the sim's builder-days.
// Run: node tests/frontier_match_builders.mjs [--town 2] [--days 3] [--sim v7] [--at-post 1]
// --at-post 1 is a FIXTURE: a builder whose body is not at the post when the plan has them at work is put there once (the houses of some towns trap their bodies with a one-block door; that is town3's fix).
import {makeSim, makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {builderTally} from "../src/game/frontier/match/builders.js";
import {installActorSeconds} from "../src/game/frontier/match/worktime.js";

/** Pure function. The value after `--name` in argv, or the default. @example argOf(["--days", "5"], "days", 3) // 5 */
const argOf = (argv, name, fallback) => { const i = argv.indexOf("--" + name); return i < 0 ? fallback : isNaN(fallback) ? argv[i + 1] : Number(argv[i + 1]); };
const townId = argOf(process.argv, "town", 2), days = argOf(process.argv, "days", 3), simId = argOf(process.argv, "sim", "v7"), atPost = argOf(process.argv, "at-post", 0);
const {sim} = makeSim(simId), head = makeHeadTown({simId, townId, sim, builders: true}), sc = head.rt.sitecrews;
const actor = installActorSeconds(); // the seconds of the player's verbs the builders' actors ran (actor layer records)
const mine = () => sc.jobs.filter(j => j.townId === townId);
console.log(`${head.town.name}: builders ${head.entries.filter(e => e.person.job === "builder").length}; works of the town at the start:`, mine().map(j => `${j.key}: ${j.remaining().length} blocks left`));
const reasons = {}, placedBy = {};
const records = runDays(head, days, {onTick: h => {
  const tod = h.rt.clock % 1;
  for (const j of mine()) { const k = `${j.key} ${Math.floor(tod * 10) / 10} ${sc.notShown.get(j.key) ?? "SHOWN"}`; reasons[k] = (reasons[k] ?? 0) + 1; }
  if (!atPost) return;
  for (const e of h.entries.filter(e => e.person.job === "builder")) {
    const post = e.places.workRound?.morning.loop[0].at, at = h.av.placeAt(e, h.rt.timeOfDay()), body = sc.bodyOf(e.person, e), key = `${Math.floor(h.rt.clock)}:${e.person.id}`;
    if (post && body && at.round && !at.moving && Math.hypot(body.x - post[0], body.z - post[1]) > 1.5 && !placedBy[key]) { placedBy[key] = true; Object.assign(body, {x: post[0], z: post[1], y: h.av.standY(e, post[0], post[1]), vx: 0, vy: 0, vz: 0}); }
  }
}});
const byTime = {};
for (const [k, n] of Object.entries(reasons)) { const [key, tod, ...why] = k.split(" "); (byTime[key] ??= {})[why.join(" ")] = (byTime[key][why.join(" ")] ?? 0) + n; }
console.log("why (seconds by reason, all days):", JSON.stringify(byTime));
const t = builderTally(head, days), tally = sc.tally;
console.log(`after ${days} days: hands laid ${t.laid} blocks = ${t.laidPerBuilderDay.toFixed(1)} per builder-day; walking ${t.walkSeconds.toFixed(0)} s, idle at the post ${t.idleSeconds.toFixed(0)} s, hauled ${t.hauled}`);
const builderCount = head.entries.filter(e => e.person.job === "builder").length, actorTotal = Object.values(actor.seconds).reduce((a, b) => a + b, 0);
console.log(`MEASURED work s per builder-day, actor layer (record seconds of ${actor.records} verbs): ${builderCount ? (actorTotal / builderCount / days).toFixed(1) : "-"} (${Object.entries(actor.seconds).map(([v, s]) => `${v} ${s.toFixed(1)} s`).join(", ") || "no verbs"})`);
console.log("jobs of the town:", JSON.stringify(mine().map(j => ({key: j.key, laid: j.placed(), left: j.remaining().length}))));
console.log("laid by day:", JSON.stringify(tally.laidByDay), "refusals:", JSON.stringify(tally.refusals), "verbs:", JSON.stringify(tally.verbs ?? null));
console.log("assigned:", JSON.stringify([...sc.assigned].map(([id, j]) => [id, j.key])));
console.log(`(${records.size} people)`);
