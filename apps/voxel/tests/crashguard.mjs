// The crash mark of a world session (src/game/crashguard.js): a session that never ended makes the next one start with half the workers.
// Run: node tests/crashguard.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {beginSession, endSession, workersAfterKill, killedText} from "../src/game/crashguard.js";

/** A stand-in for sessionStorage (the same three methods). */
const fakeStorage = () => { const m = new Map(); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), size: () => m.size}; };
const ok = name => console.log("ok", name);

assert.deepEqual([8, 7, 3, 1, 2].map(workersAfterKill), [4, 3, 1, 1, 1]);
ok("half the workers, at least one");

{ // a clean life: begin, end, begin
  const s = fakeStorage();
  assert.deepEqual(beginSession(s, 8), {workers: 8, killed: null});
  endSession(s); assert.equal(s.size(), 0);
  assert.deepEqual(beginSession(s, 8), {workers: 8, killed: null});
}
ok("a session that ended leaves nothing behind");

{ // a killed session: begin without end, begin again, again
  const s = fakeStorage();
  beginSession(s, 8);
  assert.deepEqual(beginSession(s, 8), {workers: 4, killed: 8});
  assert.deepEqual(beginSession(s, 8), {workers: 2, killed: 4});
  assert.deepEqual(beginSession(s, 8), {workers: 1, killed: 2});
  assert.deepEqual(beginSession(s, 8), {workers: 1, killed: 1});
  endSession(s);
  assert.deepEqual(beginSession(s, 8), {workers: 8, killed: null});
}
ok("each killed session halves the workers of the next, a clean end starts afresh");

{ // a machine that now has fewer workers than the killed session had: the smaller wins
  const s = fakeStorage(); beginSession(s, 16);
  assert.equal(beginSession(s, 3).workers, 3);
  endSession(s); beginSession(s, 2); assert.equal(beginSession(s, 8).workers, 1);
}
ok("never more workers than the world would have had");

assert.match(killedText(8, 4), /ran out of memory.*4 world workers instead of 8/);
ok("the words name both counts");
console.log("crashguard checks pass");
