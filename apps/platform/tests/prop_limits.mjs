/* The two prop maxes that stay (hop height, platform speed) match the tunnelling limit: no body moves TILE px or more in one step.
   Also: the props that lost their max have none. Usage (from apps/platform): node tests/prop_limits.mjs */

import assert from "node:assert/strict";
import {TILE, ENEMY_GRAVITY} from "../src/game/constants.js";
import {ENTITY_BY_TYPE, makeEntity} from "../src/game/entities.js";
import {createLevel} from "../src/game/level.js";
import {createGame, tick} from "../src/game/engine.js";

const NO_INPUT = {left: false, right: false, up: false, down: false, jump: false, run: false, jumpPressed: false, runPressed: false};
const STEPS = 1200, RANGE = 4, PLATFORM_ROW = 5;
const prop = (type, key) => ENTITY_BY_TYPE[type].props.find(p => p.key === key);
let checks = 0;
const check = (name, fn) => { fn(); checks++; console.log("ok  ", name); };

/** Fastest single-step move (px) of a platform with the given speed and axis, measured in the real engine. */
function fastestStep(axis, speed) {
  const level = createLevel({width: 40, height: 20});
  level.entities.push({...makeEntity("platform", 10, PLATFORM_ROW, 99), axis, range: RANGE, speed});
  const game = createGame(level);
  let fastest = 0;
  for (let i = 0; i < STEPS; i++) { tick(game, NO_INPUT); for (const plat of game.platforms) fastest = Math.max(fastest, Math.hypot(plat.dx, plat.dy)); }
  return fastest;
}

check("hop height max is the last height whose launch speed is under one tile per step", () => {
  const max = prop("hopper", "height").max, launch = h => Math.sqrt(2 * ENEMY_GRAVITY * h * TILE);
  assert.ok(launch(max) < TILE, `${launch(max)}`);
  assert.ok(launch(max + 1) >= TILE, `${launch(max + 1)}`);
});

check("platform speed max is the last speed whose fastest step is under one tile, on both axes", () => {
  const speed = prop("platform", "speed");
  for (const axis of ["x", "y"]) {
    assert.ok(fastestStep(axis, speed.max) < TILE, `${axis} at max: ${fastestStep(axis, speed.max)}`);
    assert.ok(fastestStep(axis, speed.max + 1) >= TILE * 0.95, `${axis} one above: ${fastestStep(axis, speed.max + 1)}`);
  }
});

check("props that had a max for no reason have none", () => {
  for (const [type, key] of [["platform", "width"], ["platform", "range"], ["flutter", "range"], ["cannon", "interval"]]) {
    assert.equal(prop(type, key).max, undefined, `${type}.${key}`);
    assert.ok(prop(type, key).min >= 1, "the min stays: zero means nothing");
  }
});

console.log(`${checks} checks passed`);
