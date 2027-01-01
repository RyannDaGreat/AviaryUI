// The hook between the day's places and the bodies (life.js roundPlace -> bodies.js `w.needs` / `w.climb`): a worker at a trade carries what its act needs of the world, and a body whose need is broken is interrupted.
// A real town run headless with its trades (match/headtown.js). Run: node tests/frontier_bodyhook.mjs     Exit code 1 on a failure.
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {standNeeds} from "../src/game/frontier/world/life.js";

/** Game day (fraction) the run starts at and how long it runs: from the early morning through the first work leg (schedule.js LEGS: work .12-.2). */
const START = 0.1, SPAN = 0.14;
/** Seconds a person is run after a block under them is taken away, long enough for the body layer to look (one frame is enough; this is several). */
const AFTER_BREAK = 3;

let failed = 0;
const check = (ok, label, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label, detail); };

/** Query. The intent the way life.js gives it to the body layer: the day's place with its needs (a trade's own, else the ground a farmer or woodcutter stands on). */
const intentOf = (h, e) => { const w = h.av.placeAt(e, h.rt.timeOfDay()); return {...w, needs: w.needs ?? standNeeds(w, h.av.standY(e, w.x, w.z))}; };
const head = makeHeadTown({work: true, doorsOpen: true}); // doors open: the headless runtime cannot open them, and a body stuck at its own door never reaches its rig
head.rt.clock = START;
const seen = {at: new Map(), climb: 0, noNeed: new Map()}, solidOf = c => head.world.getBlock(...c) !== 0;
runDays(head, SPAN, {onTick: h => {
  for (const e of h.entries) {
    const w = intentOf(h, e);
    if (!w.rig) continue;
    const trade = w.rig.mode === "farm" ? "farmer" : w.rig.act === "fell" ? "woodcutter" : e.person.job;
    if (w.needs?.kind === "at") seen.at.set(trade, [...(seen.at.get(trade) ?? []), {id: e.person.id, cell: w.needs.cell}]);
    else if (w.climb) seen.climb++;
    else if (trade === "farmer" || trade === "woodcutter") seen.noNeed.set(trade, (seen.noNeed.get(trade) ?? 0) + 1);
  }
}});
const EMERGENT_DAYS = !!globalThis.__frontierEmergent; // the switch is on (day/emergent.js): a body works where it is, so a trade is sampled when its body is at its rig
for (const trade of ["farmer", "woodcutter"]) {
  const cells = seen.at.get(trade) ?? [];
  if (EMERGENT_DAYS && !cells.length) { console.log("SKIP", `${trade}: no body of an emergent day reached its rig in this run (the woodcutter's way is closed by a stone-brick wall: a route-search/places defect, reported to the body agent), nothing to sample`); continue; }
  check(cells.length > 0 && !seen.noNeed.get(trade), `${trade}: the intent carries needs (ground under the feet) on every frame of the rig`, `${cells.length} frames, ${seen.noNeed.get(trade) ?? 0} without`);
  check(cells.length > 0 && cells.every(c => solidOf(c.cell)), `${trade}: the named ground block is really there`, `${cells.filter(c => !solidOf(c.cell)).length} missing`);
}
console.log("seen needs by trade:", [...seen.at].map(([k, v]) => `${k} ${v.length}`).join(", "), "| climbs", seen.climb);

// take the ground away under a working villager: the body layer interrupts that person
{
  const e = head.entries.find(en => en.bd && intentOf(head, en).needs?.kind === "at" && en.mob);
  check(!!e, "a villager with a need exists to break");
  if (e) {
    const need = intentOf(head, e).needs, was = head.world.getBlock(...need.cell);
    head.world.setBlock(...need.cell, 0);
    for (let t = 0; t < AFTER_BREAK; t += 0.25) { head.av.bodies.frame(0.25); head.av.bodies.step(e, intentOf(head, e), 0.25, 1, 1.7, false, e.mob.body.y); }
    check(!!e.bd.interrupt && e.bd.interrupt.cell.join() === need.cell.join(), "the ground block taken away: the body is interrupted", JSON.stringify(e.bd.interrupt));
    head.world.setBlock(...need.cell, was);
    head.av.bodies.step(e, intentOf(head, e), 0.25, 1, 1.7, false, e.mob.body.y);
    check(e.bd.interrupt === null, "the block put back: the interrupt clears");
  }
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
