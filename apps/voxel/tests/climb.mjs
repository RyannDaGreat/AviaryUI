// Climbing a ladder ticks a step every half block, with the sound of the ladder (wood); standing still on it ticks nothing.
// Run: node tests/climb.mjs
import assert from "node:assert/strict";
import {Player} from "../src/game/player.js";
import {ID, blocks} from "../src/game/blocks.js";

const DT = 1 / 60;
const LADDER = ID.ladder_n;
/** A stone floor at y 40 and a ladder column at x 0, z 0 from y 40 to y 60. */
const world = {getBlock: (x, y, z) => (y < 40 ? ID.stone : x === 0 && z === 0 && y < 60 ? LADDER : 0), minY: -64};

/** Command (allocates). A player on the ladder for `seconds` with the given keys down; returns the events. */
function climb(seconds, keysDown) {
  const p = new Player(), events = [], input = {isDown: a => keysDown.includes(a), wasPressed: () => false};
  p.mode = "survival"; p.teleport(0.5, 41, 0.5);
  const ctx = {glider: false, emit: (type, data) => events.push({type, data})};
  for (let i = 0; i < Math.round(seconds / DT); i++) p.update(DT, world, input, ctx);
  return {p, events};
}

{
  const {p, events} = climb(2, ["jump"]);
  const steps = events.filter(e => e.type === "step");
  assert.ok(p.body.y > 44, `climbed to ${p.body.y}`);
  assert.ok(Math.abs(steps.length - (p.body.y - 41) / 0.5) <= 1, `${steps.length} steps over ${(p.body.y - 41).toFixed(1)} blocks`);
  assert.equal(steps[0].data.material, "wood");
  assert.equal(steps[0].data.def, blocks[LADDER]);
  console.log("ok climbing ticks a wooden step every half block:", steps.length, "steps");
}
{
  const {events} = climb(1, []);
  assert.equal(events.filter(e => e.type === "step").length, 0, "hanging still on the ladder is silent");
  console.log("ok hanging still is silent");
}
{
  // a 30 block fall: survival lands hard (grunt, flash, damage), creative lands without the grunt or the flash
  const fall = mode => {
    const p = new Player(), events = [], input = {isDown: () => false, wasPressed: () => false};
    p.mode = mode; p.teleport(5.5, 70, 5.5);
    const ctx = {glider: false, emit: (type, data) => events.push({type, data})};
    for (let i = 0; i < 4 * 60; i++) p.update(DT, world, input, ctx);
    return events.filter(e => e.type === "land");
  };
  assert.equal(fall("survival")[0]?.data.hard, true, "survival: a hard landing");
  assert.equal(fall("creative")[0]?.data.hard, false, "creative: no hard landing");
  console.log("ok only a survival fall is a hard landing");
}
