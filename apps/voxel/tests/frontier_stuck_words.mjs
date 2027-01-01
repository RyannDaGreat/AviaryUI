// A body whose spot lies inside a solid block with nothing to stand on within NEAR_ENOUGH (a stall in a house wall: Rolf Gale of Coldfield stood 40 s each morning at his market spot) says why, and its day drops that walk at once
// instead of after BLOCK_WAIT seconds. bodies.js (spotWords, step result stuckReason / stuckFinal), peoplecard.js wordsOfBody, day/run.js stepRun (sense.final).
// Run: node tests/frontier_stuck_words.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {Bodies, spotWords, NEAR_ENOUGH} from "../src/game/frontier/world/bodies.js";
import {BODY} from "../src/game/frontier/world/walk.js";
import {wordsOfBody, CANNOT_GET_THERE} from "../src/game/frontier/world/peoplecard.js";
import {newRun, stepRun, BLOCK_WAIT} from "../src/game/frontier/world/day/run.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, TICK = 0.1, SECONDS = 10, FULL_LIGHT = 15, WALL_HEIGHT = 3; // game seconds a body is stepped (a search takes the first frame)
const PILLAR = [20, 24], THIN = 30, GOAL_DEEP = [22.5, 22.5], GOAL_THIN = [THIN + 0.5, 10.5]; // a pillar of 5 x 5 cells (the middle is 2.5 from every open cell), and a wall one cell thick (an open cell is 1 from its middle)
const solid = (x, y, z) => y < GROUND || (y < GROUND + WALL_HEIGHT && ((x >= PILLAR[0] && x <= PILLAR[1] && z >= PILLAR[0] && z <= PILLAR[1]) || (x === THIN && z === 10)));
const world = {getLight: () => ({sky: FULL_LIGHT, block: 0}), getBlock: (x, y, z) => (solid(x, y, z) ? ID.stone : 0), on: () => {}};
const bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
const intent = goal => ({x: goal[0], z: goal[1], dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "is selling at the stall"});
/** Command. A fresh body at `from` walking to `goal` for SECONDS; returns the last step result. */
function walkTo(from, goal) {
  const e = {person: {id: 1, name: "Rolf"}, town: {id: 0}, mob: {body: {x: from[0], y: GROUND, z: from[1], vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}}}, w = intent(goal);
  let r = null;
  for (let t = 0; t < SECONDS; t += TICK) { bodies.frame(TICK); r = bodies.step(e, w, TICK, 1, 4.4, false, GROUND); }
  return {r, e, w};
}

assert.equal(spotWords("Stone Brick", 2), "the spot is inside stone brick and no place within 1.5 blocks of it can be reached (the nearest that can be is 2.0 blocks away)");
assert.equal(spotWords(null, 40), "no way through the blocks");

const deep = walkTo([2.5, 22.5], GOAL_DEEP);
assert.ok(deep.r.stuck && deep.r.stuckFinal, "a spot in the middle of a pillar: stuck, and nothing more can be searched");
assert.match(deep.r.stuckReason, /the spot is inside stone and no place within 1.5 blocks/, `the reason names the block: ${deep.r.stuckReason}`);
const said = wordsOfBody(deep.w, {x: deep.r.x, z: deep.r.z, moving: false}, false, null, deep.r.stuckReason);
assert.equal(said, `${CANNOT_GET_THERE}: ${deep.r.stuckReason}`, "the card says why");
console.log(`ok   a spot inside a pillar: "${said}"`);

const thin = walkTo([2.5, 10.5], GOAL_THIN);
assert.ok(!thin.r.stuck && !thin.r.stuckFinal, "a spot in a wall one cell thick is not stuck: the body stands at the nearest place (within NEAR_ENOUGH)");
console.log(`ok   a spot in a thin wall (${NEAR_ENOUGH} blocks to a place to stand): not stuck`);

const dayRun = sense => { const run = newRun({id: 1, k: 0, tasks: [{id: "market:go", kind: "go", deadline: 3 * BLOCK_WAIT}, {id: "market:work", kind: "work", deadline: 3 * BLOCK_WAIT, total: Infinity}], now: 0, delay: 0}); return stepRun(run, 1, sense); };
assert.deepEqual(dayRun({arrived: false, blocked: true, final: true}).map(ev => ev.type), ["dropped", "dropped"], "a walk that is final-blocked is dropped at once, with the act after it");
assert.deepEqual(dayRun({arrived: false, blocked: true}), [], "a walk blocked for one second is waited on (BLOCK_WAIT)");
const actRun = newRun({id: 1, k: 0, tasks: [{id: "market:work", kind: "work", deadline: 3 * BLOCK_WAIT, total: Infinity}, {id: "home:go", kind: "go", deadline: 4 * BLOCK_WAIT}], now: 0, delay: 0});
assert.deepEqual(stepRun(actRun, 1, {arrived: false, blocked: true, final: true, lagging: true}).map(ev => ev.task), ["market:work"], "an act at a spot nobody can reach (Rolf Gale's market stand in a wall) is dropped at once, not stood at until its deadline");
assert.equal(actRun.tasks[actRun.i].id, "home:go", "the day goes on with its next task");
console.log("ok   the day drops a final-blocked walk at once and waits on any other blocked one");
console.log("all ok");
