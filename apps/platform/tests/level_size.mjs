/* Level size has no limit of its own: tiny and huge levels are accepted, built, saved, loaded and played; only sizes that cannot be a grid
   (or exceed MAX_LAYER_CELLS, the engine's array limit) are refused, with a reason. Usage (from apps/platform): node tests/level_size.mjs */

import assert from "node:assert/strict";
import {createLevel, resizeLevel, toFile, fromFile, sizeProblem, MAX_LAYER_CELLS} from "../src/game/level.js";
import {createGame, tick} from "../src/game/engine.js";
import {thumbStep} from "../src/ui/minimap.js";

const NO_INPUT = {left: false, right: false, up: false, down: false, jump: false, run: false, jumpPressed: false, runPressed: false};
const LONG_STEPS = 120;  // two seconds of play
let checks = 0;
const check = (name, fn) => { fn(); checks++; console.log("ok  ", name); };

check("sizes that were once refused are fine", () => {
  for (const [w, h] of [[1, 1], [5, 3], [15, 11], [1001, 18], [64, 201], [5000, 400]]) assert.equal(sizeProblem(w, h), "", `${w}x${h}`);
});

check("sizes that cannot be a grid are refused with a reason", () => {
  for (const [w, h] of [[0, 5], [5, 0], [-3, 5], [2.5, 5], [NaN, 5]]) assert.match(sizeProblem(w, h), /whole numbers, 1 or more/, `${w}x${h}`);
  assert.match(sizeProblem(20000, 20000), /the most is/);
  assert.equal(sizeProblem(MAX_LAYER_CELLS, 1), "");
  assert.notEqual(sizeProblem(MAX_LAYER_CELLS + 1, 1), "");
});

check("tiny levels build, play and survive a file round trip", () => {
  for (const [w, h] of [[1, 1], [3, 2], [10, 5]]) {
    const level = createLevel({width: w, height: h});
    assert.equal(level.layers.main.length, w * h);
    assert.ok(level.entities.every(e => e.x >= 0 && e.x < w && e.y >= 0 && e.y < h), `${w}x${h} entities inside`);
    const back = fromFile(JSON.parse(JSON.stringify(toFile(level)))).level;
    assert.deepEqual([back.width, back.height], [w, h]);
    const game = createGame(level);
    for (let i = 0; i < LONG_STEPS; i++) tick(game, NO_INPUT);
    assert.ok(Number.isFinite(game.camera.x) && Number.isFinite(game.camera.y), `${w}x${h} camera is finite`);
  }
});

check("a large level builds, resizes and is read back from a file", () => {
  const level = createLevel({width: 4000, height: 600});
  assert.equal(level.layers.main.length, 2_400_000);
  const bigger = resizeLevel(level, 5000, 700);
  assert.equal(bigger.layers.back.length, 3_500_000);
  const back = fromFile(JSON.parse(JSON.stringify(toFile(bigger)))).level;
  assert.deepEqual([back.width, back.height], [5000, 700]);
});

check("a file with a size that cannot be a grid says so", () => {
  const file = toFile(createLevel({width: 20, height: 12}));
  assert.throws(() => fromFile({...file, width: 0}), /Bad level size.*whole numbers/);
  assert.throws(() => fromFile({...file, width: 1e6, height: 1e6}), /Bad level size.*the most is/);
});

check("the thumbnail is one pixel per tile until the canvas limit, then sampled", () => {
  assert.equal(thumbStep(1000, 200), 1);
  assert.equal(thumbStep(4096, 4096), 1);
  assert.equal(thumbStep(4097, 10), 2);
  assert.equal(Math.ceil(100000 / thumbStep(100000, 10)) <= 4096, true);
});

console.log(`${checks} checks passed`);
