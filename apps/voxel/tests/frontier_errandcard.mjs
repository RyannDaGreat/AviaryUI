// The card of a villager whose errand owns him says what the errand does, from its second frame on (actorwork.js hold, called by tradeerrands.js and pitdig.js follow).
// Before: an errand whose first steps do not walk (make the crate by hand, note what lies here) had no walk request, so the day sent the body to its own place and the card said the day's word ("is selling at the stall") while the hands worked;
// seen on the page: a woodcutter's errand "make the crate by hand", the card "is selling at the stall". Fails on the old code at C1.
// C1 every frame of an errand's life but its first: the villager has a request with words (entry.goTo.doing), for the woodcutters (trades) and the pit workers (pits) of a page-build town.
// Run: node tests/frontier_errandcard.mjs   (minutes: the sim is run to the demo year)   env: TOWN=4 DAYS=1
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearWork, markNearEat} from "../src/game/frontier/match/nearwork.js";

const JOBS = ["woodcutter", "miner", "quarrier"], TOWN = process.env.TOWN === undefined ? undefined : Number(process.env.TOWN), DAYS = Number(process.env.DAYS ?? 1), SEED = Number(process.env.SEED ?? 1), MARK_EVERY_TICKS = 50;
let seed = SEED; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

const head = await makeNearTown({townId: TOWN, farming: true, errands: JOBS}), {rt} = head;
const desks = {woodcutter: rt.actors.trades, miner: rt.actors.pits, quarrier: rt.actors.pits};
const age = new WeakMap(); // errand -> frames seen
let frames = 0, wordless = [], ticks = 0;
const onTick = async h => {
  if (ticks++ % MARK_EVERY_TICKS === 0) { await markNearWork(h, JOBS); await markNearEat(h, h.entries.filter(e => e.mob).map(e => e.person.id)); }
  for (const e of h.entries) {
    const errand = desks[e.person.job]?.states.get(e.person.id)?.errand;
    if (!errand || !e.mob) continue;
    const n = (age.get(errand) ?? 0) + 1; age.set(errand, n);
    if (n < 2) continue; // the first frame: the errand has just been given
    frames++;
    if (!e.goTo?.doing && wordless.length < 3) wordless.push(`${e.person.job} ${e.person.name}: step "${errand.now ?? "(between steps)"}", goTo ${!!e.goTo}, card "${e.mob.doing}"`);
    else if (!e.goTo?.doing) wordless.push(null);
  }
};
await runNearDays(head, DAYS, {onTick});
const bad = wordless.length;
console.log(`town ${head.entries[0].town.id}: ${frames} errand frames seen; ${bad} without the errand's words${bad ? `: ${wordless.filter(Boolean).join(" | ")}` : ""}`);
assert.ok(frames > 0, "C0 some errand ran");
assert.equal(bad, 0, "C1 the card of a villager whose errand owns him carries the errand's words from its second frame on");
console.log("errandcard ok");
process.exit(0);
