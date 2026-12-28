// Coaster ride sound, node checks: the physics-state -> parameter mapping (monotonic in speed, continuous, silent at rest, exact clack rate, Doppler), and the audio graph
// driven by a real Cart over a looping track with a recording fake AudioContext (nodes are created once, parameters move during the ride, no node is made per frame).
// There are no speakers here: this proves the wiring and the numbers, not how it sounds.  Run: node tests/ride_sound.mjs
import assert from "node:assert/strict";
import {rideLayers, clackRate, chainRate, wheelLoad, dopplerFactor, listenerMix, TOP_SPEED, SURFACES, CHAIN_LINK} from "../src/game/rails/ridesound_map.js";
import {createRideVoice, cartState, RideAudio} from "../src/game/rails/ridesound.js";
import {mulberry32} from "../src/game/audio.js";
import {Track} from "../src/game/rails/track.js";
import {RailNet} from "../src/game/rails/net.js";
import {Cart, PHYS} from "../src/game/rails/cart.js";
import {Turtle} from "../src/game/rails/turtle.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const REST = {speed: 0, vertical: 1, lateral: 0, slopeDown: 0, curvature: 0, upY: 1, onChain: false, liftSpeed: 3.2, brake: 0};
const at = speed => ({...REST, speed});
const gains = L => [L.roar.gain, L.roar.rumble, L.clack.gain, L.chain.gain, L.wind.gain, L.squeal.gain, L.creak.gain, L.hiss.gain, L.boom.gain];

for (const surface of Object.keys(SURFACES)) {
  test(`${surface}: silent at rest`, () => {
    const L = rideLayers(at(0), surface);
    assert.deepEqual(gains(L), gains(L).map(() => 0)); assert.equal(L.clack.rate, 0);
    const worst = rideLayers({...REST, speed: 0, lateral: 6, curvature: 1, slopeDown: 1, upY: -1, brake: 1, onChain: true}, surface); // the worst case still at rest
    assert.deepEqual(gains(worst), gains(worst).map(() => 0));
  });
  test(`${surface}: roar, clack, wind and frequencies rise with speed and never jump`, () => {
    let prev = rideLayers(at(0), surface); const T = rideLayers(at(TOP_SPEED), surface);
    for (let v = 0.5; v <= TOP_SPEED; v += 0.5) {
      const L = rideLayers(at(v), surface);
      for (const [a, b, top] of [[prev.roar.gain, L.roar.gain, T.roar.gain], [prev.clack.rate, L.clack.rate, T.clack.rate], [prev.clack.gain, L.clack.gain, T.clack.gain], [prev.wind.gain, L.wind.gain, T.wind.gain], [prev.wind.f, L.wind.f, T.wind.f], [prev.roar.f1, L.roar.f1, T.roar.f1], [prev.roar.f2, L.roar.f2, T.roar.f2], [prev.roar.rumble, L.roar.rumble, T.roar.rumble]]) {
        assert.ok(b >= a, `non-decreasing at ${v}`); assert.ok(b - a <= 0.05 * top, `no jump at ${v}: ${a} -> ${b} of ${top}`);
      }
      prev = L;
    }
  });
}
test("steel and wood differ: wood is lower, has the boom and clacks more often", () => {
  const s = rideLayers(at(30), "steel"), w = rideLayers(at(30), "wood");
  assert.ok(w.roar.f1 < s.roar.f1 && w.roar.f2 < s.roar.f2); assert.equal(s.boom.gain, 0); assert.ok(w.boom.gain > 0); assert.ok(w.clack.rate > s.clack.rate);
});
test("clack rate is speed over joint spacing", () => {
  assert.equal(clackRate(12, "steel"), 12 / SURFACES.steel.joint); assert.equal(clackRate(30, "wood"), 30 / SURFACES.wood.joint); assert.equal(clackRate(0, "wood"), 0);
  assert.equal(clackRate(40, "steel") / clackRate(20, "steel"), 2);
});
test("chain ratchet rate follows the lift speed, and is 0 off the chain", () => {
  assert.equal(chainRate(3.2, true), 3.2 / CHAIN_LINK); assert.equal(chainRate(3.2, false), 0); assert.ok(chainRate(6, true) > chainRate(3, true));
});
test("hush at the crest, roar on the drop", () => {
  const flat = rideLayers(at(30), "steel"), crest = rideLayers({...at(30), vertical: 0}, "steel"), drop = rideLayers({...at(30), slopeDown: 0.9}, "steel"), pull = rideLayers({...at(30), vertical: 3}, "steel");
  assert.ok(crest.roar.gain < 0.2 * flat.roar.gain && crest.clack.gain < 0.2 * flat.clack.gain, "wheels unloaded");
  assert.ok(drop.roar.gain > flat.roar.gain && drop.wind.gain > flat.wind.gain, "swell on a drop"); assert.ok(pull.roar.gain > flat.roar.gain);
  assert.equal(wheelLoad(1), 1); for (let g = -1; g < 4; g += 0.05) assert.ok(wheelLoad(g + 0.05) >= wheelLoad(g) - 1e-12, "wheel load is monotonic in G");
});
test("squeal scales with lateral G and curvature; creak with inversion; hiss with the brake", () => {
  const g = L => L.squeal.gain, base = {...at(30), curvature: 0.1};
  assert.equal(g(rideLayers({...base, lateral: 0.5}, "steel")), 0); assert.ok(g(rideLayers({...base, lateral: 3}, "steel")) > g(rideLayers({...base, lateral: 2}, "steel")));
  assert.equal(g(rideLayers({...at(30), lateral: 4}, "steel")), 0, "no curve, no squeal"); assert.ok(g(rideLayers({...base, curvature: 0.2, lateral: 3}, "steel")) > g(rideLayers({...base, lateral: 3}, "steel")));
  assert.equal(rideLayers(at(30), "steel").creak.gain, 0); assert.ok(rideLayers({...at(30), upY: -1}, "steel").creak.gain > rideLayers({...at(30), upY: 0}, "steel").creak.gain);
  assert.equal(rideLayers(at(30), "steel").hiss.gain, 0); assert.ok(rideLayers({...at(30), brake: 0.8}, "steel").hiss.gain > 0);
});
test("Doppler and listener mix", () => {
  assert.equal(dopplerFactor(0), 1); assert.ok(dopplerFactor(30) > 1 && dopplerFactor(-30) < 1); assert.ok(Math.abs(dopplerFactor(30) * dopplerFactor(-30) - 1) < 0.02);
  assert.ok(listenerMix(true, 30).cutoff < listenerMix(false, 30, 1, 20000).cutoff, "the rider hears it muffled, the bystander bright"); assert.equal(listenerMix(false, 30, 0.2, 4000).gain, 0.2);
});

/** A recording fake of the parts of Web Audio the voice uses. */
function fakeAudio() {
  const made = {}, log = [];
  const param = (owner, name, value = 0) => ({value, setTargetAtTime(v, t) { assert.ok(Number.isFinite(v) && Number.isFinite(t), `${owner}.${name} got ${v}`); this.value = v; log.push([owner, name, v]); }, setValueAtTime(v) { assert.ok(Number.isFinite(v)); this.value = v; }, cancelScheduledValues() {}});
  const node = kind => { made[kind] = (made[kind] ?? 0) + 1; const n = {kind, connect: x => x, disconnect() {}, start() {}, stop() {}}; return n; };
  const ctx = {
    currentTime: 0,
    createGain: () => Object.assign(node("gain"), {gain: param("gain", "gain", 1)}),
    createBiquadFilter: () => Object.assign(node("biquad"), {frequency: param("biquad", "frequency", 350), Q: param("biquad", "Q", 1), type: ""}),
    createOscillator: () => Object.assign(node("osc"), {frequency: param("osc", "frequency", 440), type: ""}),
    createStereoPanner: () => Object.assign(node("pan"), {pan: param("pan", "pan")}),
    createBufferSource: () => Object.assign(node("src"), {buffer: null, loop: false}),
  };
  const rand = mulberry32(7), kit = {ctx, rand, noise: {white: {duration: 2}, pink: {duration: 2}, brown: {duration: 2}}};
  const sfx = Object.assign(node("gain"), {gain: param("sfx", "gain", 1)});
  return {I: {ctx, kit, bus: {sfx}, now: () => ctx.currentTime, rand, listener: {x: 0, y: 0, z: 0, yaw: 0}, volumes: {wind: 1}}, ctx, made, log};
}

test("the graph over a real ride: built once, parameters move with speed, no node per frame", () => {
  const t = new Turtle([0, 30, 0]);
  t.straight(6).pitchBy(8, -Math.PI * 0.42).straight(26).pitchBy(10, Math.PI * 0.42).straight(4).loop(6.5, 0).straight(30);
  const track = new Track({pts: t.pts, ups: t.ups, flags: {coaster: true, surface: "wood"}}), net = new RailNet({getBlock: () => 0}, () => undefined);
  const cart = new Cart({track, s: 0.5, v: PHYS.dispatch}), {I, ctx, made, log} = fakeAudio();
  const game = {audio: {internals: I}}, audio = new RideAudio(game, PHYS), plays = [], dt = 1 / 60;
  const samples = [];
  let nodesAfterFirst = null;
  for (let i = 0; i < 60 * 30 && !cart.derailed; i++) {
    const events = cart.step(dt, net); ctx.currentTime += dt;
    audio.rider(dt, cart, events, (...a) => plays.push(a[0]));
    if (i === 0) nodesAfterFirst = JSON.stringify(made);
    if (i % 30 === 0) { const L = rideLayers(cartState(cart, PHYS), "wood"); samples.push({t: +(i * dt).toFixed(1), speed: +Math.abs(cart.v).toFixed(2), roar: +L.roar.gain.toFixed(3), clackHz: +L.clack.rate.toFixed(2), wind: +L.wind.gain.toFixed(3), creak: +L.creak.gain.toFixed(3), up: +cart.frame.u[1].toFixed(2)}); }
  }
  console.log("sampled ride state -> layer values:"); for (const s of samples) console.log("  ", JSON.stringify(s));
  assert.equal(JSON.stringify(made), nodesAfterFirst, "no node was created after the first frame");
  assert.ok(audio.voice, "a voice exists during the ride"); assert.ok(log.length > 1000, "parameters were set every frame (" + log.length + ")");
  const roar = log.filter(l => l[0] === "gain" && l[2] > 0.05); assert.ok(roar.length > 0, "some layer became audible");
  assert.ok(samples.some(s => s.creak > 0.1), "the loop made the inversion creak"); assert.ok(samples.some(s => s.roar > 0.1));
  const nodes = JSON.stringify(made); audio.stop(); assert.equal(audio.voice, null);
  console.log("  nodes made:", nodes);
});
test("a cart that is not on a coaster, or audio not started, makes no voice", () => {
  const track = new Track({pts: [[0, 0, 0], [0, 0, -20]], flags: {cell: true}}), cart = new Cart({track, s: 1, v: 5});
  const a = new RideAudio({audio: {internals: fakeAudio().I}}, PHYS); a.rider(0.016, cart, [], () => {}); assert.equal(a.voice, null);
  const b = new RideAudio({audio: {internals: null}}, PHYS); b.rider(0.016, new Cart({track: new Track({pts: [[0, 0, 0], [0, 0, -20]], flags: {coaster: true}}), s: 1, v: 5}), [], () => {}); assert.equal(b.voice, null);
});
test("an outside listener: quieter with distance, Doppler moves the filters, pan follows the side", () => {
  const {I, log} = fakeAudio(), voice = createRideVoice(I, "steel");
  const gainAt = d => { log.length = 0; voice.update(1 / 60, at(30), {inside: false, distance: d, dx: d, dz: 0, toward: 0}); return log.find(l => l[0] === "gain")[2]; };
  assert.ok(gainAt(5) > gainAt(20) && gainAt(20) >= gainAt(100));
  const wind = toward => { log.length = 0; voice.update(1 / 60, at(30), {inside: false, distance: 10, dx: 10, dz: 0, toward}); return log.filter(l => l[1] === "frequency")[3][2]; };
  assert.ok(wind(30) > wind(0) && wind(0) > wind(-30), "approaching is higher, receding lower");
  log.length = 0; voice.update(1 / 60, at(30), {inside: false, distance: 10, dx: 10, dz: 0, toward: 0}); assert.ok(log.find(l => l[0] === "pan")[2] > 0.5, "car on the right pans right");
  voice.dispose();
});
console.log(`${passed} tests passed (no audio device here: nothing was heard)`);
