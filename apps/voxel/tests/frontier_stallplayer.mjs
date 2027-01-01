// A queue cell is a cell the PLAYER can deal from (T36-5 step 2): the player stands in every cell the line hands out, eye at his standing height and at his sneaking height (player.js PLAYER.eye, PLAYER.sneakEye; a villager's eye is eyeOf, 1.0), and keeperReachWhy passes for the keeper.
// Behaviour only: runs on old code too (a cell that fails for the player is no queue cell).
import assert from "node:assert/strict";
import {makeRig, play} from "./stallrig.mjs";
import {customerSpot} from "../src/game/frontier/world/stallbuy.js";
import {levelsAt} from "../src/game/frontier/world/stand.js";
import {keeperReachWhy} from "../src/game/actor/stall.js";
import {PLAYER} from "../src/game/player.js";

const LATENCY = Number(process.env.LATENCY ?? 78), PLAYED = 0.05;
const EYES = [["standing", PLAYER.eye], ["sneaking", PLAYER.sneakEye]];

const rig = await makeRig(LATENCY), {rt, keeper} = rig, world = rt.g.world;
let cells = null, bad = [];
await play(rig, PLAYED, () => {
  if (cells) return;
  const actor = rt.stalls.actorOf(keeper), body = actor.body, counter = rt.stalls.counterOf(keeper);
  cells = rt.shop.line.cellsOf(keeper, customerSpot(keeper.places.stall));
  for (const [cx, cz] of cells) {
    const feet = levelsAt(world, Math.floor(cx), Math.floor(cz), body.y, rt.avatars.openDoors).reduce((best, y) => Math.abs(y - body.y) < Math.abs(best - body.y) ? y : best);
    for (const [pose, eye] of EYES) { const why = keeperReachWhy(actor, [cx, feet + eye, cz], counter); if (why) bad.push(`${cx},${cz} ${pose}: ${why}`); }
  }
});
assert.ok(cells?.length, "the stall has queue cells");
console.log(`  ${cells.length} queue cells; failing for the player: ${JSON.stringify(bad)}`);
assert.deepEqual(bad, [], "a queue cell the player cannot deal from");
console.log("frontier_stallplayer ok");
