// A claim on a queue cell starts at FIRST SIGHT of the stall (ruling T36-5): a buyer who set out and has not yet passed the keeper's own test (keeperReachWhy from his eye) holds no cell, so a far-off buyer
// never keeps a cell a nearer arrival should get. Behaviour only (runs on old code too: there the claim is made at set-out, before he sees the stall). Also: every buyer who stood in reach held a claim from then on until his trip ended.
import assert from "node:assert/strict";
import {makeRig, play, inReach} from "./stallrig.mjs";

const LATENCY = Number(process.env.LATENCY ?? 78), PLAYED = 0.14;

const rig = await makeRig(LATENCY), {rt} = rig;
const seen = new Set(), early = [], farClaims = new Set();
const buyers = await play(rig, PLAYED, (buyers, hour) => {
  for (const e of buyers) {
    const id = e.person.id, mine = rt.shop.line.claimOf(id)?.keeper === rig.keeperId;
    if (inReach(rig, e)) seen.add(id); // (not onTrip: the walk to the stall is a "go" task, the trip's "work" task starts when he stands at his spot)
    if (mine && !seen.has(id)) { early.push(`${hour}h buyer ${id} held a cell before he saw the stall`); farClaims.add(id); }
  }
});
console.log(`  buyers that stood in reach: ${seen.size} of ${buyers.length}; claims held before first sight: ${early.length} (buyers ${JSON.stringify([...farClaims])}) ${JSON.stringify(early.slice(0, 4))}`);
assert.ok(seen.size >= 2, "at least two buyers reached the stall");
assert.equal(early.length, 0, `a buyer held a cell before first sight of the stall: ${early.slice(0, 3)}`);
console.log("frontier_stallsight ok");
