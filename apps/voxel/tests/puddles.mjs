// Rain puddles without a browser: the puddle mask (same places every time, none under a roof, shrinking as the ground dries), the GLSL that must match
// the JS line for line, wet prints on hard floor, and the footstep strength. Run: node tests/puddles.mjs
import assert from "node:assert/strict";
import {cellHash, valueNoise, puddleNoise, inPuddle, PUDDLE_GLSL, PUDDLE_GRID, PUDDLE_SHARE} from "../src/game/weather/puddles.js";
import {printKind, printScale, takesPrints} from "../src/game/effects/footprints.js";
import {footStrength, Splashes} from "../src/game/effects/splashes.js";
import {stepSound} from "../src/game/sound/footsteps.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
/** Share of a square of ground (cells of 1/PUDDLE_GRID block, `size` blocks wide, starting at (x0, z0)) that is puddle. */
function share(level, {x0 = -40, z0 = -40, size = 80, open = true} = {}) {
  const cells = size * PUDDLE_GRID;
  let n = 0;
  for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) if (inPuddle(x0 + (i + 0.5) / PUDDLE_GRID, z0 + (j + 0.5) / PUDDLE_GRID, level, open)) n++;
  return n / (cells * cells);
}

test("hash and noise: in [0, 1), deterministic, one value per cell of 1/8 block, negative cells work", () => {
  for (const [x, z] of [[0, 0], [-1, -1], [123456, -98765], [-3000000, 7]]) {
    const h = cellHash(x, z);
    assert.ok(h >= 0 && h < 1, `hash ${h}`);
    assert.equal(h, cellHash(x, z));
  }
  assert.equal(puddleNoise(10.01, 20.01), puddleNoise(10.12, 20.12), "one value per pixel cell");
  assert.notEqual(puddleNoise(10.01, 20.01), puddleNoise(10.2, 20.01));
  assert.equal(valueNoise(2, 3), cellHash(2, 3));
  const n = puddleNoise(-7.3, 12.9);
  assert.ok(n >= 0 && n < 1);
});

test("the hash is well spread: its mean is about a half and no value repeats in a thousand cells", () => {
  const seen = new Set();
  let sum = 0;
  for (let i = 0; i < 1000; i++) { const h = cellHash(i, 31 - i); seen.add(h); sum += h; }
  assert.equal(seen.size, 1000);
  assert.ok(Math.abs(sum / 1000 - 0.5) < 0.05, `mean ${sum / 1000}`);
});

test("no puddles on dry ground, none under a roof, the same places every time", () => {
  assert.equal(share(0), 0);
  assert.equal(share(1, {open: false}), 0, "a sheltered column holds no puddle at any level");
  const a = share(0.7), b = share(0.7);
  assert.equal(a, b);
  for (let i = 0; i < 200; i++) assert.equal(inPuddle(i * 0.31 - 20, i * 0.17 + 5, 0.7), inPuddle(i * 0.31 - 20, i * 0.17 + 5, 0.7));
});

test("the puddles grow with the level and shrink back into the same places as the ground dries", () => {
  const levels = [0.1, 0.25, 0.5, 0.75, 1], shares = levels.map(l => share(l));
  for (let i = 1; i < shares.length; i++) assert.ok(shares[i] > shares[i - 1], `shares ${shares}`);
  // drying: every puddle cell of a low level is also one of a higher level (the same blobs, only smaller)
  for (let k = 0; k < 4000; k++) {
    const x = (k * 0.6180339) % 60 - 30, z = (k * 0.7548776) % 60 - 30;
    if (inPuddle(x, z, 0.3)) assert.ok(inPuddle(x, z, 0.6) && inPuddle(x, z, 1), `cell ${x},${z} is dry at a higher level`);
  }
});

test("a puddle level of 1 covers about the puddle share of open ground, and a drying ground loses its puddles", () => {
  const full = share(1);
  assert.ok(Math.abs(full - PUDDLE_SHARE) < 0.1, `full level covers ${full}, expected about ${PUDDLE_SHARE}`);
  assert.ok(share(0.05) < 0.05, "an almost dry ground has few puddles");
  assert.equal(share(0.001), 0, "dry ground has none (the noise is never below this)");
});

test("the puddles are blobs, not salt: neighbouring cells agree most of the time", () => {
  let same = 0, total = 0;
  for (let i = 0; i < 100; i++) for (let j = 0; j < 100; j++) {
    const x = -20 + i / PUDDLE_GRID, z = -20 + j / PUDDLE_GRID;
    total++; if (inPuddle(x, z, 0.8) === inPuddle(x + 1 / PUDDLE_GRID, z, 0.8)) same++;
  }
  assert.ok(same / total > 0.9, `${same / total} of neighbours agree`);
});

test("the GLSL carries the same constants as the JS hash (a mismatch would put the splashes beside the puddles)", () => {
  for (const c of ["1597334677u", "3812015801u", "2246822519u", "3266489917u", "16777216.0", ">> 15u", ">> 13u", ">> 16u", ">> 8u"]) assert.ok(PUDDLE_GLSL.includes(c), c);
  assert.ok(PUDDLE_GLSL.includes("puddleNoiseAt"));
});

test("prints: soft ground keeps its dent, a hard floor takes a wet print only under wet feet, grass takes none", () => {
  assert.equal(printKind("snow", false), "snow");
  assert.equal(printKind("sand", true), "sand");
  assert.equal(printKind("stone", true), "wet");
  assert.equal(printKind("wood", true), "wet");
  assert.equal(printKind("stone", false), null);
  assert.equal(printKind("grass", true), null);
  assert.equal(takesPrints("wet"), false, "wet is a print kind, not a ground");
  assert.equal(printScale(5, 9), 1, "a young wet print is full size");
  assert.equal(printScale(10, 9), 0, "a wet print is gone after its short life");
  assert.equal(printScale(10), 1, "a dry-ground print of the same age is still there");
});

test("the step of a puddle is its own sound and a splash of a footstep scales with speed", () => {
  assert.equal(stepSound("puddle", {sprint: false, sneak: false, foot: 0, u: 0.5}).name, "step_puddle");
  assert.ok(footStrength({sprint: true, sneak: false}) > footStrength({sprint: false, sneak: false}));
  assert.ok(footStrength({sprint: false, sneak: true}) < footStrength({sprint: false, sneak: false}));
});

/** A game with a puddle at (0.5, 0.5) only and a splash log. */
function stubGame({puddleAt = (x, y, z) => Math.hypot(x - 0.5, z - 0.5) < 1} = {}) {
  const looks = [];
  const water = {surfaceAbove: () => null, splash: (x, y, z, s, size) => looks.push({x, y, z, s, size}), ripples: {ring() {}}};
  const g = {settings: {fxSplash: true}, weather: {puddleLevel: 1, puddleAt}, mobs: {list: []}, drops: {list: []}, audio: {context: null}, fx: {tint: () => 1},
    player: {dripTime: 0, dripMax: 1, body: {x: 0, y: 0, z: 0}}, world: {getBlock: () => 0}, sound() {}};
  return {g, looks, splashes: new Splashes(g, water, {add() {}})};
}

test("a step in a puddle splashes small, remembers the wet feet, and a sprint makes the player drip", () => {
  const {g, looks, splashes} = stubGame();
  assert.equal(splashes.feetWet, false);
  assert.equal(splashes.footfall(0.5, 10, 0.5, {sprint: false, sneak: false}, true), true);
  assert.equal(looks.length, 1);
  assert.equal(looks[0].y, 10, "the ring sits on the ground, not at a water surface");
  assert.ok(looks[0].size < 1, "a footstep ring is smaller than a body falling in");
  assert.equal(splashes.feetWet, true);
  assert.equal(g.player.dripTime, 0, "walking does not make the body drip");
  splashes.footfall(0.5, 10, 0.5, {sprint: true, sneak: false}, true);
  assert.ok(looks[1].s > looks[0].s);
  assert.ok(g.player.dripTime > 0, "a sprint through a puddle drips");
  g.settings.fxSplash = false;
  splashes.footfall(0.5, 10, 0.5, {sprint: false, sneak: false}, true);
  assert.equal(looks.length, 2, "no picture with the splash effects off");
});

test("a step on dry ground that is not water does nothing", () => {
  const {looks, splashes} = stubGame();
  assert.equal(splashes.footfall(5.5, 10, 5.5, {sprint: false, sneak: false}, false), false);
  assert.equal(looks.length, 0);
  assert.equal(splashes.feetWet, false);
});

test("a creature walking in a puddle splashes: only in the puddle, only near the player, not more than every 0.4 s", () => {
  const {g, looks, splashes} = stubGame();
  const sheep = {body: {x: 0.5, y: 10, z: 0.5, onGround: true, w: 0.9, h: 1.3}};
  splashes.puddleWade(sheep, 1, true);
  assert.equal(looks.length, 1);
  splashes.puddleWade(sheep, 1, true);
  assert.equal(looks.length, 1, "cooldown");
  const far = {body: {x: 0.5, y: 10, z: 0.5, onGround: true}};
  splashes.puddleWade(far, 1, false);
  assert.equal(looks.length, 1, "too far from the player");
  const dry = {body: {x: 9.5, y: 10, z: 9.5, onGround: true}};
  splashes.puddleWade(dry, 1, true);
  assert.equal(looks.length, 1, "no puddle there");
  const jumping = {body: {x: 0.5, y: 10, z: 0.5, onGround: false}};
  splashes.puddleWade(jumping, 1, true);
  assert.equal(looks.length, 1, "in the air");
});

console.log(`${passed} passed`);
