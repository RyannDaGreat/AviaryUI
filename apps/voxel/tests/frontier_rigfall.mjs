// The headless rigs (fieldhead.js, builders.js) build a Sim with the hooks the game passes. A falling block (sand) that lands calls hooks.landed: the rigs once lacked it and crashed.
// Run: node tests/frontier_rigfall.mjs   Exit code 1 on a failure. Makes two head towns (about a minute each).
import "../src/game/summon/register.js";
import {ID} from "../src/game/blocks.js";
import {makeFieldHead} from "../src/game/frontier/match/fieldhead.js";
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {attachBuilders} from "../src/game/frontier/match/builders.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const HIGH = 120; // a cell far above any ground, so the block falls one cell onto air and onto nothing: canFallInto is true below it
const LAND = HIGH - 1; // one step above the nearest cell that cannot be fallen into is not needed: fall() calls landed only when the cell two below is not free

/** Query. Whether dropping a sand block one cell in this sim crashes (the error text) or not (null). Command in effect: sets blocks in the sim's world. */
function fallError(sim, world, x, z) {
  world.setBlock?.(x, HIGH - 2, z, ID.stone);
  try { sim.fall(x, HIGH, z, ID.sand); return null; } catch (e) { return e.message; }
}

{
  const head = makeFieldHead({townId: 0});
  const err = fallError(head.rt.g.sim, head.world, 10, 10);
  check(err === null, `field rig: a falling block lands without a crash (${err})`);
}
{
  const head = makeHeadTown({townId: 0, work: true});
  attachBuilders(head);
  const err = fallError(head.rt.builderRealm.sim, head.world, 10, 10);
  check(err === null, `builders rig: a falling block lands without a crash (${err})`);
}
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
