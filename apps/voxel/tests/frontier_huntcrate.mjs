// The crates of the hunt trades (huntrun.js, crateladder.js crateGuard / stockAt) on the hunt rig (frontier_huntrig.mjs). The page's plan has no hunter, fletcher or bowyer lot (frontier_tradecrates.mjs says so), so this is the only place these crates run; the code threw "nothing at X is not a container" from slotsAt (a depot or a maker's crate read at the start of an errand) and from putJob (his own crate).
// H1 the gatherer's crate is air and a fletcher (his depot reader) starts an errand: no fault (old code: the fletcher's begin read the depot's slots and threw).
// H2 the hunter's own crate is air: he makes one by the crate ladder (logs by hand: nobody sells wood in this rig) and sets it at its cell; no fault, no "is not a container".
// H3 the fletcher's crate is not loaded (getBlock answers -1) for UNLOADED_SECONDS: the hunter, who reads it, WAITS in words (told in the town log once at its start and once at its end), no fault.
// Run: node tests/frontier_huntcrate.mjs   (minutes: the rig runs the sim to the demo year)
import assert from "node:assert/strict";
import {makeRig, TICK} from "./frontier_huntrig.mjs";
import {blocks} from "../src/game/blocks.js";

/** Time of day inside the first working stretch, held there so the errands are not cut by the clock (frontier_huntrun.mjs). */
const WORK_TIME = 0.125;
/** The most game seconds a case may run: a hard stop so a bug fails instead of hanging. A crate takes two logs by hand and a walk or two. Not approved by the owner. */
const MAX_SECONDS = 1800;
/** Game seconds the ground stays unloaded in H3 (a page's column loads when the player's streaming reaches it: a minute or two). */
const UNLOADED_SECONDS = 300;
/** Game seconds H3 runs on after the ground loads: a villager whose wait failed tries again after CRATE_RETRY_SECONDS (huntrun.js, 60 s) and the walk of the errand takes some more. */
const AFTER_LOAD_SECONDS = 240;
/** Logs for the 6 planks of a crate: a log gives 4 planks (crateladder.js logsShortForCrate). */
const CRATE_LOGS = 2;
const NOT_A_CONTAINER = /is not a container/;
const isCrate = (rig, c) => !!blocks[rig.world.getBlock(c.x, c.y, c.z)]?.container;
const faultsOf = rig => [...rig.rt.actors.faults];
const wordsOf = rig => [...rig.rt.actors.hunts.record.filter(r => r.why).map(r => r.why), ...faultsOf(rig)];
const told = (rig, re) => rig.rt.events.filter(ev => re.test(ev.text ?? ""));

{ // H1
  const rig = makeRig({people: {gatherer: 1, fletcher: 1}, deer: 0}), [gatherer] = rig.people.gatherer, [fletcher] = rig.people.fletcher, depot = rig.posts.get(gatherer.person.id).crate;
  rig.world.setBlock(depot.x, depot.y, depot.z, 0);
  rig.stockCrate(fletcher, [["stick", 2]]);
  for (let s = 0; s < MAX_SECONDS && !rig.rt.actors.hunts.record.some(r => r.person === fletcher.person.id); s += TICK) { rig.setTime(WORK_TIME); rig.tick(); }
  console.log(`H1 faultCount ${rig.rt.actors.faultCount}: ${JSON.stringify(faultsOf(rig))}; words: ${JSON.stringify([...new Set(wordsOf(rig))].slice(0, 4))}`);
  assert.equal(rig.rt.actors.faultCount, 0, `H1 no fault: ${JSON.stringify(faultsOf(rig))}`);
  assert.deepEqual(wordsOf(rig).filter(w => NOT_A_CONTAINER.test(w)), [], "H1 nobody is stopped by 'is not a container'");
}

{ // H2
  const rig = makeRig({people: {hunter: 1}, deer: 0}), [hunter] = rig.people.hunter, crate = rig.posts.get(hunter.person.id).crate;
  rig.world.setBlock(crate.x, crate.y, crate.z, 0);
  rig.rt.actors.hunts.kits.hunter = [["oak_log", CRATE_LOGS]]; // a TEST FIXTURE: the logs of the crate are in his pack (the hand-log trip to a tree is the pit crate test's and toolladder's subject, and the rig's trees do not drop where the pickup finds them); the game gives nobody a kit
  let madeAt = null;
  for (let s = 0; s < MAX_SECONDS && madeAt === null; s += TICK) { rig.setTime(WORK_TIME); rig.tick(); if (isCrate(rig, crate)) madeAt = s; }
  console.log(`H2 crate set after ${madeAt} s; faultCount ${rig.rt.actors.faultCount}: ${JSON.stringify(faultsOf(rig))}; words: ${JSON.stringify([...new Set(wordsOf(rig))].slice(0, 4))}`);
  assert.equal(rig.rt.actors.faultCount, 0, `H2 no fault: ${JSON.stringify(faultsOf(rig))}`);
  assert.deepEqual(wordsOf(rig).filter(w => NOT_A_CONTAINER.test(w)), [], "H2 nobody is stopped by 'is not a container'");
  assert.ok(madeAt !== null, "H2 the hunter made his crate by the ladder and set it at its cell");
}

{ // H3
  const rig = makeRig({people: {hunter: 1, fletcher: 1}, deer: 0}), [fletcher] = rig.people.fletcher, other = rig.posts.get(fletcher.person.id).crate, key = `${other.x},${other.y},${other.z}`, world = rig.world, realGet = world.getBlock.bind(world);
  let unloaded = true, seconds = 0;
  world.getBlock = (x, y, z) => (unloaded && `${x},${y},${z}` === key ? -1 : realGet(x, y, z));
  for (; seconds < UNLOADED_SECONDS + AFTER_LOAD_SECONDS; seconds += TICK) { rig.setTime(WORK_TIME); rig.tick(); if (unloaded && seconds >= UNLOADED_SECONDS) { unloaded = false; for (const st of rig.rt.actors.hunts.states.values()) st.retryAt = 0; } } // the rig holds the clock still (setTime each tick), so the 60 s retry gate would never open: it is opened here, as the clock would after the wait
  const starts = told(rig, /waits for the ground/), ends = told(rig, /ground loaded after/);
  console.log(`H3 faultCount ${rig.rt.actors.faultCount}: ${JSON.stringify(faultsOf(rig))}; ground waits ${starts.length} starts, ${ends.length} ends: ${JSON.stringify(starts.map(ev => ev.text))}`);
  assert.equal(rig.rt.actors.faultCount, 0, `H3 no fault: ${JSON.stringify(faultsOf(rig))}`);
  assert.ok(starts.length >= 1 && ends.length >= 1, "H3 the wait is told in the town log at its start and at its end");
  const per = new Map(); for (const ev of [...starts, ...ends]) { const k = `${ev.actors}|${/waits/.test(ev.text) ? "start" : "end"}`; per.set(k, (per.get(k) ?? 0) + 1); }
  assert.ok([...per.values()].every(n => n === 1), `H3 each villager's wait is told once at its start and once at its end: ${JSON.stringify([...per])}`);
}
console.log("huntcrate ok");
process.exit(0);
