// Node checks (no browser) for the rowboat physics, game/boats/rowing.js: the oars, the stroke clock, top speed, gliding, turning, the keel, the current.
// Usage (from apps/voxel):  node tests/rowing.mjs
import {oarsFor, pull, strokeStep, stepBoat, PULL_ACCEL, DRAG_ALONG, STROKE_SECONDS} from "../src/game/boats/rowing.js";
// ---- rowing
{
const ok = (c, label, extra = "") => { if (!c) throw new Error(`FAILED ${label} ${extra}`); console.log("ok", label, extra); };
const J = JSON.stringify;
ok(J(oarsFor(1, 0)) === J({left: 1, right: 1}), "W both");
ok(J(oarsFor(0, 1)) === J({left: 1, right: 0}), "D left oar");
ok(J(oarsFor(1, -1)) === J({left: 0, right: 1}), "W+A");
ok(J(oarsFor(-1, 1)) === J({left: 0, right: -1}), "S+D");
ok(pull(0.25) === 1 && pull(0.75) === 0 && pull(0) === 0, "pull");
let r = strokeStep(0, true, 0.1); ok(r.caught && Math.abs(r.phase - (0.08 + 0.1 / STROKE_SECONDS)) < 1e-9, "stroke starts");
r = strokeStep(0.6, false, 0.1); ok(!r.caught && r.phase > 0.7, "stroke finishes after keys up");
r = strokeStep(0.99, true, 0.1); ok(r.caught && r.phase < 0.2, "next stroke catches");
r = strokeStep(0.99, false, 0.1); ok(r.phase === 0, "rest after the last stroke");
const run = (cmd, seconds, s0 = {x: 0, z: 0, yaw: 0, vx: 0, vz: 0, omega: 0, phase: 0}, current = {x: 0, z: 0}, dt = 1 / 60) => {
  let s = s0, catches = 0;
  for (let t = 0; t < seconds; t += dt) { const o = stepBoat(s, cmd, current, dt); s = o.state; if (o.caught) catches++; }
  return {s, catches, speed: Math.hypot(s.vx, s.vz)};
};
const steady = PULL_ACCEL / Math.PI / DRAG_ALONG;
let a = run({forward: 1, turn: 0}, 12);
ok(a.s.vz < 0 && Math.abs(a.s.vx) < 1e-9, "W goes -z at yaw 0", J(a.s));
ok(Math.abs(a.speed - steady) < 0.5, `top speed near the steady value ${steady.toFixed(2)}`, a.speed.toFixed(2));
ok(Math.abs(a.catches - 12 / STROKE_SECONDS) <= 1.5, "stroke count", String(a.catches));
const glide = run({forward: 0, turn: 0}, 1.5, a.s), stop = run({forward: 0, turn: 0}, 8, a.s);
ok(glide.speed > 0.3 * a.speed && glide.speed < a.speed, "glides 1.5 s after the last stroke", `${glide.speed.toFixed(2)} of ${a.speed.toFixed(2)}`);
ok(stop.speed < 0.2, "stops in the end", stop.speed.toFixed(3));
const back = run({forward: -1, turn: 0}, 12);
ok(back.s.vz > 0 && back.speed < a.speed * 0.7, "S backs, slower", back.speed.toFixed(2));
const right = run({forward: 0, turn: 1}, 3), left = run({forward: 0, turn: -1}, 3);
ok(right.s.yaw < -0.3 && left.s.yaw > 0.3, "D turns right (negative yaw), A left", `${right.s.yaw.toFixed(2)} ${left.s.yaw.toFixed(2)}`);
const wd = run({forward: 1, turn: 1}, 6);
ok(wd.s.yaw < -0.5 && wd.speed > 0.8, "W+D moves and turns", `yaw ${wd.s.yaw.toFixed(2)} speed ${wd.speed.toFixed(2)}`);
const slip = run({forward: 0, turn: 0}, 1, {x: 0, z: 0, yaw: 0, vx: 4, vz: 0, omega: 0, phase: 0});
ok(Math.abs(slip.s.vx) < 0.1, "the keel kills sideways slip", slip.s.vx.toFixed(3));
const drift = run({forward: 0, turn: 0}, 10, undefined, {x: 1, z: 0});
ok(drift.s.vx > 0.8 && drift.s.x > 6, "an empty boat drifts with the current", `x ${drift.s.x.toFixed(2)}`);
const turned = run({forward: 1, turn: 0}, 12, {x: 0, z: 0, yaw: Math.PI / 2, vx: 0, vz: 0, omega: 0, phase: 0});
ok(turned.s.vx < -2, "yaw +90 degrees faces -x", J(turned.s));
// the input state is not changed
const s0 = {x: 0, z: 0, yaw: 0, vx: 0, vz: 0, omega: 0, phase: 0}; stepBoat(s0, {forward: 1, turn: 0}, {x: 0, z: 0}, 0.1); ok(s0.phase === 0 && s0.vz === 0, "input state untouched");

}
