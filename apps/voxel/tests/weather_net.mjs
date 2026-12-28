// Weather in a hosted world (weather/index.js `netState` and `applyNet`): the host's weather state as a message, and a guest taking it.
// The real weather model is a pure function of (seed, place, clock), so a guest with the same seed and the same clock sees the same sky: checked with the real model.
// Run: node tests/weather_net.mjs
import assert from "node:assert/strict";
import {Weather} from "../src/game/weather/index.js";
import {createModel} from "../src/game/weather/model.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok ${name}`); };
const SEED = 4242, SITE = {humid: 0.2, cold: 0.1, arid: 0, harbour: 0};

/** A Weather with just what `netState` and `applyNet` touch. `active` stands in for the real getter (settings, world kind). */
function weather({t = 100, forced = null, fronts = [], calm = 0, active = true, running = true} = {}) {
  const w = Object.create(Weather.prototype), calls = [];
  Object.defineProperty(w, "active", {value: active});
  Object.assign(w, {running, t, forced, model: createModel(SEED, fronts), clock: {t, tod: 0.3}, g: {timeOfDay: 0.3, player: {body: {x: 5, z: 6}}},
    storms: {staged: [], load(l) { this.staged = l; }, toJSON() { return this.staged; }}, map: {reset: () => calls.push("reset"), fill: () => calls.push("fill")}, snap: () => calls.push("snap")});
  w.model.state.calm = calm;
  return Object.assign(w, {calls});
}

test("netState is what the world saves, with the exact clock, and whether the weather runs", () => {
  const w = weather({t: 100.4, forced: "storm", calm: 0.1, fronts: [{x: 1, z: 2, vx: 0, vz: 0, radius: 50, t0: 0, boost: 0.6, charge: 0}], active: false});
  const s = w.netState();
  assert.equal(s.t, 100.4); assert.equal(s.forced, "storm"); assert.equal(s.calm, 0.1); assert.equal(s.fronts.length, 1); assert.equal(s.run, false);
  assert.deepEqual(Object.keys(w.toJSON()).filter(k => !(k in s)), [], "every saved field is sent");
});
test("a guest takes the forced kind, the fronts and the calm, and its own sky is made again", () => {
  const guest = weather({t: 100});
  const front = {x: 1, z: 2, vx: 0, vz: 0, radius: 50, t0: 0, boost: 0.6, charge: 0};
  const array = guest.model.fronts; // the model holds this array: it must stay the same array
  guest.applyNet({t: 100, forced: "storm", fronts: [front], calm: 0.2, run: true});
  assert.equal(guest.forced, "storm"); assert.equal(guest.model.state.calm, 0.2);
  assert.deepEqual(guest.model.fronts, [front]); assert.equal(guest.model.fronts, array);
  assert.deepEqual(guest.calls, ["reset", "fill", "snap"]);
});
test("the weather clock: a small difference eases, a large one jumps and makes the sky again, an equal one does nothing", () => {
  const small = weather({t: 100}); small.applyNet({t: 102, forced: null, fronts: [], calm: 0, run: true});
  assert.equal(small.t, 101); assert.deepEqual(small.calls, []);
  const big = weather({t: 100}); big.applyNet({t: 400, forced: null, fronts: [], calm: 0, run: true});
  assert.equal(big.t, 400); assert.equal(big.clock.t, 400); assert.deepEqual(big.calls, ["reset", "fill", "snap"]);
  const same = weather({t: 100}); same.applyNet({t: 100, forced: null, fronts: [], calm: 0, run: true});
  assert.equal(same.t, 100); assert.deepEqual(same.calls, []);
});
test("a host whose weather is not running (under ground) leaves the guest's clock alone, but a forced kind still arrives", () => {
  const guest = weather({t: 100});
  guest.applyNet({t: 5000, forced: "rain", fronts: [], calm: 0, run: false});
  assert.equal(guest.t, 100); assert.equal(guest.forced, "rain"); assert.deepEqual(guest.calls, ["reset", "fill", "snap"]);
});
test("a guest with no world running ignores the message", () => {
  const guest = weather({t: 100, running: false});
  guest.applyNet({t: 5000, forced: "rain", fronts: [], calm: 0, run: true});
  assert.equal(guest.t, 100); assert.equal(guest.forced, null);
});
test("host and guest with the same seed and clock see the same weather at every place; a clock 10 minutes apart does not (why the clock is sent)", () => {
  const host = weather({t: 1234}), guest = weather({t: 0});
  guest.applyNet(JSON.parse(JSON.stringify(host.netState()))); // as the message travels: JSON
  assert.equal(guest.t, 1234);
  const places = [[0, 0], [1500, 1500], [-800, 300], [40, -2000]];
  for (const [x, z] of places) assert.deepEqual(guest.model.sample(x, z, {t: guest.t, tod: 0.3}, SITE), host.model.sample(x, z, {t: host.t, tod: 0.3}, SITE));
  const apart = places.filter(([x, z]) => JSON.stringify(host.model.sample(x, z, {t: host.t, tod: 0.3}, SITE)) !== JSON.stringify(host.model.sample(x, z, {t: host.t + 600, tod: 0.3}, SITE)));
  assert.ok(apart.length >= 2, "weather really differs 10 minutes apart");
});
test("storms made by hand are copied, and the fronts the local storms make are kept", () => {
  const guest = weather({t: 100, fronts: [{storm: true, x: 9, z: 9, vx: 0, vz: 0, radius: 50, t0: 0, boost: 2, charge: 1}]});
  const staged = [{x: 1, z: 2, tornado: {x: 1, z: 2}}];
  guest.applyNet({t: 100, forced: null, fronts: [], calm: 0, storms: staged, run: true});
  assert.deepEqual(guest.storms.staged, staged);
  assert.equal(guest.model.fronts.length, 1); assert.equal(guest.model.fronts[0].storm, true);
});
console.log(`${passed} hosted weather tests passed`);
