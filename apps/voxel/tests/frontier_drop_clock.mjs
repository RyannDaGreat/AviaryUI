// Drops age on the clock the bodies act on (game time at the current speed): the pickup delay and the lifetime mean the same at every Frontier speed.
// Run: cd apps/voxel && node tests/frontier_drop_clock.mjs
import * as THREE from "three";
import {Drops} from "../src/game/effects.js";
import {ITEM} from "../src/game/items.js";
import {makeSim, makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runBuildersAtPost} from "../src/game/frontier/match/builders.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const FRAME = 1 / 60, SPEED = 100, FRAMES = 20; // 20 frames at 60 per second is a third of a second: less than the pickup delay (0.6 s) on the frame clock, 33 game seconds at x100
{ // the player's side: a drop at the player's feet is picked up after the delay in game time, not in frame time
  const picked = ageDt => {
    const world = {terrain: {}, getBlock: (x, y) => (y < 0 ? 1 : 0), minY: -64}, drops = new Drops(new THREE.Scene(), world, new Uint8Array(4), {origin: [0, 0, 0], originListeners: []});
    drops.spawn({id: ITEM.dirt, n: 1}, [0.5, 0.2, 0.5], [0, 0, 0]);
    let got = 0;
    for (let i = 0; i < FRAMES; i++) drops.update(FRAME, [0.5, 0, 0.5], s => { got += s.n; return 0; }, () => {}, () => [1, 1, 1], ageDt);
    return got;
  };
  check(picked(FRAME) === 0, "at x1 a drop younger than the pickup delay (a third of a second) is not picked up");
  check(picked(FRAME * SPEED) === 1, "at x100 the same frames are 33 game seconds: the drop is picked up");
}
{ // the lifetime (300 s) deletes the player's own drop only: a tagged drop (a dead person's estate, a farmer's field) is the Frontier books' and lies until somebody picks it up (droplist.js outlived)
  const LIFETIME_PLUS = 301, world = {terrain: {}, getBlock: (x, y) => (y < 0 ? 1 : 0), minY: -64}, drops = new Drops(new THREE.Scene(), world, new Uint8Array(4), {origin: [0, 0, 0], originListeners: []});
  drops.spawn({id: ITEM.dirt, n: 1}, [50.5, 0.2, 50.5], [0, 0, 0]); drops.spawn({id: ITEM.dirt, n: 2}, [60.5, 0.2, 60.5], [0, 0, 0], "estate:7"); drops.spawn({id: ITEM.dirt, n: 3}, [70.5, 0.2, 70.5], [0, 0, 0], "field:1,2");
  drops.update(FRAME, [0.5, 0, 0.5], () => 1, () => {}, () => [1, 1, 1], LIFETIME_PLUS); // the player stands far away: nothing is picked up
  check(drops.list.length === 2 && drops.list.every(d => d.tag !== null), "after 301 s the untagged drop is gone, the estate drop and the field drop still lie");
}
{ // the villagers' side: a digger's own drops are all in the pack at x100 (a frame is 100 / 60 game seconds)
  const run = wallClock => {
    const {sim} = makeSim("v7"), head = makeHeadTown({simId: "v7", townId: 2, sim, builders: true}), sc = head.rt.sitecrews, drops = head.rt.builderRealm.drops;
    if (wallClock) { const age = drops.age.bind(drops); drops.age = dt => age(dt / SPEED); } // the old clock: a drop ages by the frame while the bodies act on game time
    runBuildersAtPost(head, 2, {tick: SPEED / 60});
    const lying = [...sc.spoil.values()].flatMap(s => [...s]).filter(d => !d.removed).length + sc.tally.spoilLeft;
    return {made: sc.tally.spoilMade, lying};
  };
  const after = run(false), before = run(true);
  check(after.made > 0 && after.lying === 0, `x100, drops on game time: ${after.made} drops made by digging, ${after.lying} still lying`);
  console.log(`(for the record: on the old frame clock, ${before.lying} of ${before.made} drops were left lying in this run)`);
}
console.log(failed ? `${failed} FAILED` : "all frontier drop clock checks pass");
process.exit(failed ? 1 : 0);
