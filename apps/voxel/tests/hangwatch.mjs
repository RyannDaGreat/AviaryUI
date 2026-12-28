// The hang watchdog's stall detector and report words (src/game/hangwatch/). Run: node tests/hangwatch.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {StallDetector, STALL_MS, CHECK_MS, EVENTS_KEPT, TRAIL_KEPT} from "../src/game/hangwatch/detector.js";
import {PHASE, PHASE_NAMES, phaseName} from "../src/game/hangwatch/phases.js";
import {headline, reportText, seconds} from "../src/game/hangwatch/report.js";

const ok = name => console.log("ok", name);

assert.equal(Object.keys(PHASE).length, PHASE_NAMES.length);
Object.values(PHASE).forEach((id, i) => assert.equal(id, i));
assert.equal(phaseName(PHASE.render), "render");
ok("every phase key has the next id and a name");

/** Walks the clock in CHECK_MS steps from `from` to `to` and returns the last non-null result of check(). */
const run = (d, from, to) => { let last = null; for (let t = from; t <= to; t += CHECK_MS) last = d.check(t) ?? last; return last; };

{
  const d = new StallDetector();
  assert.equal(run(d, 0, 100 * STALL_MS), null);
  ok("a page that never said anything is not judged (it may still be booting)");
}
{
  const d = new StallDetector();
  d.message({meta: {version: "9.9.9"}}, 0); d.message({ctx: {world: "Demo", pos: [1, 2, 3]}}, 0); d.message({event: "world start"}, 0); d.message(PHASE.creatures, 10);
  assert.equal(run(d, 10, 10 + STALL_MS - CHECK_MS), null);
  const r = run(d, 10 + STALL_MS, 10 + STALL_MS + 2 * CHECK_MS);
  assert.equal(r.phase, "creatures"); assert.equal(r.recovered, false); assert.equal(r.meta.version, "9.9.9"); assert.deepEqual(r.ctx.pos, [1, 2, 3]);
  assert.ok(r.stalledMs >= STALL_MS); assert.equal(r.events[0].text, "world start");
  ok("a page silent for STALL_MS is reported with its last phase, place and events");
  const done = d.message(PHASE.frame, 20000);
  assert.equal(done.recovered, true); assert.equal(done.stalledMs, 20000 - 10); assert.equal(d.check(20001), null);
  ok("a message after a stall ends it and gives the length");
}
{
  const d = new StallDetector();
  d.message(PHASE.frame, 0); d.message({pause: true}, 1);
  assert.equal(run(d, 1, 100 * STALL_MS), null);
  d.message({pause: false}, 100 * STALL_MS);
  assert.equal(d.check(100 * STALL_MS + 1), null);
  ok("a paused page (hidden tab, stopped loop) is not judged, and the silence before the pause does not count after it");
}
{
  const d = new StallDetector();
  d.message(PHASE.frame, 0); d.check(0);
  assert.equal(d.check(10 * STALL_MS), null);
  ok("a check that came very late (the browser slept) is not a stall");
}
{
  const d = new StallDetector();
  for (let i = 0; i < 1000; i++) { d.message(i % PHASE_NAMES.length, i); d.message({event: `e${i}`}, i); }
  assert.equal(d.trail.length, TRAIL_KEPT); assert.equal(d.events.length, EVENTS_KEPT); assert.equal(d.events.at(-1).text, "e999");
  ok("trail and events are bounded");
}
assert.throws(() => new StallDetector().message({bogus: 1}, 0), /unknown message/);
ok("an unknown message throws");

{
  const r = {phase: "render", stalledMs: 6000, recovered: false, at: "2026-12-26T20:00:00Z", meta: {version: "2.3.21"}, ctx: {world: "Demo", pos: [10, 64, -3]}, trail: [{phase: "render", agoMs: 6000}], events: [{text: "world start", agoMs: 9000}]};
  assert.equal(headline(r), "The game froze in render for 6.0 s and never came back, in Demo at 10, 64, -3.");
  assert.ok(reportText(r).includes("Version: 2.3.21") && reportText(r).includes("world start"));
  assert.equal(seconds(5234), "5.2 s");
  ok("report words");
}
