// Disturbances unit test (node, no browser): Usage: node apps/voxel/tests/disturb.mjs (from the dump root)
import {Disturbances, reactiveLevel, falloff} from "../src/game/effects/disturb.js";
import {weakestRing} from "../src/game/effects/ripples.js";
const ok = (name, cond, detail = "") => { console.log(cond ? "ok  " : "FAIL", name, detail); if (!cond) process.exitCode = 1; };
const out = [0, 0, 0];
let d = new Disturbances();
d.begin(0.016);
ok("empty table covers nothing", !d.covers(0, 0, 0));
d.body(0, 1, 0, 0.3, 0, 0, 0); // standing still
ok("a body at rest pushes nothing and is not registered", d.n === 0 && !d.covers(0, 1, 0));
d.begin(0.016); d.body(0, 1, 0, 0.3, 6.6, 0, 0); // sprint along +x
d.pushAt(0.5, 1, 0.4, out);
ok("a sprinter drags a leaf in front of it along +x", out[0] > 10, out.join());
d.pushAt(0.4, 1, 1.0, out);
ok("a leaf beside the sprinter is pushed sideways (+z) and along", out[2] > 0 && out[0] > 0, out.join());
d.pushAt(30, 1, 0, out);
ok("far away: nothing, and outside the box", out[0] === 0 && !d.covers(30, 1, 0));
d.begin(0.016); d.body(0, 1, 0, 0.3, 1, 0, 0); d.pushAt(0.5, 1, 0, out); const slow = out[0];
d.begin(0.016); d.body(0, 1, 0, 0.3, 20, 0, 0); d.pushAt(0.5, 1, 0, out);
ok("faster pushes harder", out[0] > slow * 4, `${slow} -> ${out[0]}`);
d.begin(0.016); d.body(0, 1, 0, 0.3, 4, 0, 0); ok("a fast body reaches further than a slow one", (() => { const a = d.bodies[3]; d.begin(0.016); d.body(0, 1, 0, 0.3, 20, 0, 0); return d.bodies[3] > a + 3; })());
d.begin(0.016); d.wash(0, 20, 0, 5, 1);
d.pushAt(3, 14, 0, out);
ok("rotor wash blows outward and down under a helicopter", out[0] > 0 && out[1] < 0, out.join());
d.pushAt(3, 30, 0, out);
ok("rotor wash does not blow above the craft", out[0] === 0 && out[1] === 0);
d.pushAt(0, 14, 0, out);
ok("directly under the hub there is no sideways push", out[0] === 0 && out[2] === 0 && out[1] < 0);
d.begin(0.016); d.blast(0, 0, 0, 3);
d.pushAt(4, 0, 0, out);
ok("a blast throws particles away from its centre", out[0] > 20 && Math.abs(out[2]) < 1e-9, out.join());
d.begin(0.2); ok("a blast still blows 0.2 s later", d.blasts.length === 1);
d.begin(0.2); ok("a blast ends after 0.3 s", d.blasts.length === 0);
d.begin(0.016); for (let i = 0; i < 200; i++) d.body(i, 0, 0, 0.3, 5, 0, 0);
ok("the table grows past its first size", d.n === 200 && d.pushAt(100, 0, 0, out)[0] !== 0);
ok("falloff", falloff(0, 4) === 1 && falloff(2, 4) === 0.25 && falloff(4, 4) === 0);
ok("reactiveLevel steps down and recovers with hysteresis", reactiveLevel(1 / 60, 0) === 0 && reactiveLevel(1 / 25, 0) === 1 && reactiveLevel(1 / 15, 1) === 2 && reactiveLevel(1 / 28, 1) === 1 && reactiveLevel(1 / 60, 2) === 0);
// ring slots: an empty slot first, then the weakest
const slots = Array.from({length: 24}, () => ({x: 0, y: 0, z: 0, w: 0}));
ok("weakestRing takes an empty slot", weakestRing(slots, 5) === 0);
for (let j = 0; j < 6; j++) { slots[(6 + j) * 2].w = 4 + j * 0.1; slots[(6 + j) * 2 + 1].x = 0.8; slots[(6 + j) * 2 + 1].w = 2; }
slots[(6 + 3) * 2 + 1].x = 0.2;
ok("weakestRing replaces the ring with the least left to show", weakestRing(slots, 5) === 3);
