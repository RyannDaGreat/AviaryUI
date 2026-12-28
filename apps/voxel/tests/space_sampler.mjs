// The belt texture worker must not run out of memory (owner msg 293: the page crashed coming down from space into the home world; the worker's home generator
// grew about 30 MB per launch anchor and was never let go). Run: node tests/space_sampler.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {TerrainCache} from "../src/game/space/samplecache.js";
import {queueJob} from "../src/game/space/sampler.js";

const ok = name => console.log("ok", name);

// cube worlds keep their generator between jobs, the home generator is made for each job and let go
{
  let made = 0;
  const cache = new TerrainCache(seed => ({seed, n: ++made}));
  const first = cache.use("age:moon:penguin", true, t => t), again = cache.use("age:moon:penguin", true, t => t);
  assert.equal(first, again);
  assert.equal(made, 1);
  const a = cache.use("penguin", false, t => t), b = cache.use("penguin", false, t => t);
  assert.notEqual(a, b);
  assert.equal(made, 3);
  assert.deepEqual([...cache.kept.keys()], ["age:moon:penguin"], "only the cube world is kept");
  ok("home generator is dropped after each job, cube generators stay");
}

// the idle release lets go of the kept generators too, and a later job makes them again
{
  let made = 0;
  const cache = new TerrainCache(seed => ({seed, n: ++made}));
  cache.use("age:moon:penguin", true, () => {}); cache.clear();
  assert.equal(cache.kept.size, 0);
  assert.equal(cache.use("age:moon:penguin", true, t => t.n), 2);
  ok("clear lets go of the cube generators; the next job makes it again");
}

// a failing job still lets the generator go, and its error comes out
{
  const cache = new TerrainCache(seed => ({seed}));
  assert.throws(() => cache.use("penguin", false, () => { throw new Error("boom"); }), /boom/);
  assert.equal(cache.kept.size, 0);
  ok("a failed job drops the generator and reports the error");
}

// a body asked for again while its first job waits has that job replaced; other bodies keep their place
{
  const home = anchor => ({bodyId: "home", anchor}), moon = {bodyId: "moon"};
  let q = [];
  for (const job of [moon, home([0, 0]), home([300, 0]), home([600, 0])]) q = queueJob(q, job);
  assert.deepEqual(q, [moon, home([600, 0])]);
  assert.deepEqual(queueJob([moon], moon), [moon]);
  ok("waiting jobs are replaced by the newest for the same body");
}

console.log("space sampler checks pass");
