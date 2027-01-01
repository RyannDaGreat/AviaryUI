// Firing and batch baking of a kiln (actor/kilnheat.js): cold -> heating -> hot, logs, the tray (load, shut, bake, take), cooling, an untended batch burns, the cards' words, the Kilns state by cell.
// Run: node tests/actor_kilnheat.mjs
import assert from "node:assert/strict";
import {KILN_SPECS, GAME_HOUR_S, hours, freshKiln, stepKiln, feedKiln, canFeed, canLoad, loadKiln, shutKiln, tendKiln, takeLoaves, kilnWords, Kilns} from "../src/game/actor/kilnheat.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const K = KILN_SPECS.kiln, OVEN = KILN_SPECS.oven;
/** Runs a state forward in 1 s frames. */
const run = (s, seconds, spec = K, tend = false) => { for (let t = 0; t < seconds; t++) { s = stepKiln(s, 1, spec); if (tend && s.tray === "baking") s = tendKiln(s); } return s; };

test("a game hour is 30 s: 24 of them make the 720 s day", () => assert.equal(24 * GAME_HOUR_S, 720));
test("a cold kiln needs its logs to light, a lit one takes any", () => {
  assert.equal(canFeed(freshKiln(), 1, K), false); assert.equal(canFeed(freshKiln(), 2, K), true);
  assert.equal(canFeed({...freshKiln(), phase: "hot"}, 1, K), true); assert.equal(canFeed(freshKiln(), 0, K), false);
});
test("fed, a kiln heats for the heat-up time and only then is hot (the oven takes longer)", () => {
  const s = feedKiln(freshKiln(), 2, K);
  assert.equal(s.phase, "heating"); assert.equal(run(s, hours(K.heatUpH) - 1).phase, "heating"); assert.equal(run(s, hours(K.heatUpH)).phase, "hot");
  const o = feedKiln(freshKiln(), 3, OVEN);
  assert.equal(run(o, hours(K.heatUpH) + 1, OVEN).phase, "heating"); assert.equal(run(o, hours(OVEN.heatUpH), OVEN).phase, "hot");
});
test("no loaf goes in a cold or heating kiln, one goes in a hot one up to the capacity", () => {
  assert.equal(canLoad(freshKiln(), K), false); assert.equal(canLoad(feedKiln(freshKiln(), 2, K), K), false);
  const hot = run(feedKiln(freshKiln(), 2, K), hours(K.heatUpH));
  assert.equal(canLoad(hot, K), true); assert.equal(canLoad(loadKiln(hot, K.capacity), K), false);
});
test("a batch bakes for the bake time, tended, and then is done to take", () => {
  const hot = run(feedKiln(freshKiln(), 2, K), hours(K.heatUpH)), shut = shutKiln(loadKiln(hot, 3), K);
  assert.equal(shut.tray, "baking"); assert.equal(run(shut, hours(K.bakeH) - 2, K, true).tray, "baking");
  const done = run(shut, hours(K.bakeH), K, true);
  assert.equal(done.tray, "done"); const [after, loaves] = takeLoaves(done); assert.equal(loaves, 3); assert.equal(after.tray, "idle");
});
test("an untended batch burns after the stoking interval and the grace: the loaves are lost", () => {
  const hot = run(feedKiln(freshKiln(), 3, K), hours(K.heatUpH)), shut = shutKiln(loadKiln(hot, 5), K);
  const burnt = run(shut, hours(K.stokeEveryH + K.graceH) + 2);
  assert.equal(burnt.tray, "burnt"); assert.equal(burnt.burnt, 5); assert.equal(takeLoaves(burnt)[1], 0);
});
test("nobody bakes: the logs burn out, the heat is retained a while, then the kiln is cold and the wood is spent", () => {
  const s = feedKiln(freshKiln(), 2, K), burn = 2 * hours(K.burnPerLogH);
  assert.equal(run(s, burn + hours(K.retainH) - 2).phase, "hot"); assert.equal(run(s, burn + hours(K.retainH) + 2).phase, "cold");
});
test("more logs burn longer", () => assert.ok(feedKiln(freshKiln(), 4, K).fire > feedKiln(freshKiln(), 2, K).fire));
test("the card words", () => {
  assert.equal(kilnWords(feedKiln(freshKiln(), 2, K)), "is heating the kiln"); assert.equal(kilnWords(freshKiln()), "waits for the kiln to heat");
  assert.equal(kilnWords({...freshKiln(), phase: "hot", tray: "baking", loaves: 8}), "is baking 8 loaves");
});
test("Kilns: state by cell, ticked by the realm, only where a kiln block stands", () => {
  const kilns = new Kilns((x, y, z) => (x === 1 ? "kiln" : null)), cell = {x: 1, y: 2, z: 3};
  assert.equal(kilns.stateAt(cell).phase, "cold"); kilns.put(cell, feedKiln(freshKiln(), 2, K)); kilns.tick(hours(K.heatUpH));
  assert.equal(kilns.stateAt(cell).phase, "hot"); assert.throws(() => kilns.specAt({x: 0, y: 0, z: 0}), /no kiln/);
});

console.log(`${passed} passed`);
