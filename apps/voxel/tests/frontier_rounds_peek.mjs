// Asking a round what a PAST second of its stretch holds (the carry a worker brings out of the leg before, life.js carryOf) must not touch the crews: a live step (a woodcutter, a miner, a shop worker) moves its worker's
// record when it is asked, so asking it for the end of the last leg every frame made the crew release and start the worker over every frame (the woodcutter stood at "chop" second 0 for ever). Run: node tests/frontier_rounds_peek.mjs
import {roundTimeline, roundAt, lapsAt} from "../src/game/frontier/world/rounds.js";

let failed = 0;
const check = (ok, label, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label, detail); };

const asked = [], live = k => { asked.push(k); return {x: 0, z: 0, dx: 0, dz: 1, moving: false, act: null, t: 0, carry: null}; };
const tl = roundTimeline({pre: [{at: [10, 0], face: [20, 0], act: "cast", dur: 20}], loop: [{at: [10, 0], face: [20, 0], live, dur: 30}]}, [0, 0], (a, b) => [b], 2);
check(lapsAt(tl, 3) === 0 && lapsAt(tl, tl.preSeconds + 2 * tl.loopSeconds + 1) === 2, "laps by the timeline alone", `pre ${tl.preSeconds} s, loop ${tl.loopSeconds} s`);
check(asked.length === 0, "lapsAt does not ask a live step");
const seconds = [0, 7, tl.preSeconds, tl.preSeconds + 5, tl.preSeconds + tl.loopSeconds * 3 + 4];
check(seconds.every(s => lapsAt(tl, s) === roundAt(tl, s).laps), "lapsAt agrees with roundAt on every second asked");
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
