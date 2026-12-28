// Escalator carry without a browser: a body whose centre is past the last step but whose feet still touch the step's lip is carried off it.
// Run: node tests/escalator.mjs
import assert from "node:assert/strict";
import {surroundings} from "../src/game/physics.js";
import {ID} from "../src/game/blocks.js";
import {PLAYER} from "../src/game/player.js";

const FLOOR = 40;   // stone fills y < FLOOR
const STEP = [5, FLOOR, 0];  // the last step of a down escalator, east of it the floor
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** A world: stone floor, one escalator step at STEP, optional extra blocks {"x,y,z": id}. */
const world = (extra = {}) => ({getBlock: (x, y, z) => extra[`${x},${y},${z}`] ?? (x === STEP[0] && y === STEP[1] && z === STEP[2] ? ID.escdown_stair_e : y < FLOOR ? ID.stone : 0)});
const body = (x, y, z) => ({x, y, z, w: PLAYER.width, h: PLAYER.height});

test("centre over the step: carried", () => {
  assert.ok(surroundings(world(), body(5.5, FLOOR + 1, 0.5)).carry, "carry on the step");
});

test("centre past the step, feet on its lip (6 hundredths of the footprint): still carried", () => {
  const half = PLAYER.width / 2, x = STEP[0] + 1 + half - 0.06;
  assert.ok(surroundings(world(), body(x, FLOOR + 1, 0.5)).carry, "carry on the lip");
});

test("centre past the step and clear of it: not carried", () => {
  const half = PLAYER.width / 2, x = STEP[0] + 1 + half + 0.05;
  assert.equal(surroundings(world(), body(x, FLOOR + 1, 0.5)).carry, null);
});

test("standing on the floor beside the step is not carried (the floor under the centre wins)", () => {
  const half = PLAYER.width / 2, x = STEP[0] + 1 + half - 0.06;
  assert.equal(surroundings(world(), body(x, FLOOR, 0.5)).carry, null);
});

console.log(`${passed} escalator tests passed`);
