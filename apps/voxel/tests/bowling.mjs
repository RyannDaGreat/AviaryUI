// Bowling rules and physics (src/game/leisure/bowling.js), without a browser: scoring (a 300 game, spares, strikes in the tenth), turns of two players,
// and the roll (a gutter ball, a strike that exists, the same launch giving the same pins).
// Usage (from apps/voxel):  node tests/bowling.mjs
import assert from "node:assert/strict";
import {scoreGame, nextBall, frameMark, newGame, applyRoll, freshRack, countStanding, scoreLines, describeRoll, launchToward, playRoll, standingAfter, SPOTS, PIN_COUNT, resultLine} from "../src/game/leisure/bowling.js";

let count = 0;
/** Command. Runs one named assertion block and prints it. */
const test = (name, fn) => { fn(); count++; console.log("ok  ", name); };
const down = n => Array.from({length: PIN_COUNT}, (_, i) => i >= n);

test("scoring: a perfect game is 300", () => {
  assert.equal(scoreGame(Array(12).fill(10)).total, 300);
  assert.equal(scoreGame(Array(12).fill(10)).frames.length, 10);
});
test("scoring: a spare adds the next ball, a strike the next two", () => {
  assert.deepEqual(scoreGame([5, 5, 3, 0]).frames.map(f => f.score), [13, 16]);
  assert.deepEqual(scoreGame([10, 3, 4]).frames.map(f => f.score), [17, 24]);
  assert.deepEqual(scoreGame([10, 3]).frames.map(f => f.score), [null, null], "a strike waits for its two balls");
});
test("scoring: gutter game is 0, all fives is 150, all nines and misses is 90", () => {
  assert.equal(scoreGame(Array(20).fill(0)).total, 0);
  assert.equal(scoreGame(Array(21).fill(5)).total, 150);
  assert.equal(scoreGame(Array(10).fill([9, 0]).flat()).total, 90);
});
test("scoring: the tenth frame gives three balls after a strike or a spare, two otherwise", () => {
  const nine = Array(9).fill(0).flatMap(() => [0, 0]);
  assert.equal(scoreGame([...nine, 10, 10, 10]).total, 30);
  assert.equal(scoreGame([...nine, 4, 6, 7]).total, 17);
  assert.equal(scoreGame([...nine, 4, 5]).total, 9);
  assert.equal(scoreGame([...nine, 4, 6]).total, 0, "a spare in the tenth waits for its ball");
});
test("scoring: a known mixed game (strike, spare, open, then ones)", () => {
  // X, 7/, 9-, then 7 frames of 1,1 -> frame1 = 20, frame2 = 20 + 9 = 39, frame3 = 48, then 2 per frame
  const rolls = [10, 7, 3, 9, 0, ...Array(14).fill(1)];
  assert.deepEqual(scoreGame(rolls).frames.map(f => f.score), [20, 39, 48, 50, 52, 54, 56, 58, 60, 62]);
});
test("marks: X, /, open, gutter, tenth frame", () => {
  assert.equal(frameMark([10]), "X");
  assert.equal(frameMark([7, 3]), "7/");
  assert.equal(frameMark([7, 2]), "72");
  assert.equal(frameMark([0, 9]), "-9");
  assert.equal(frameMark([10, 3, 7]), "X3/");
  assert.equal(frameMark([10, 10, 5]), "XX5");
});
test("who rolls next: balls, fresh racks and the end of the tenth", () => {
  assert.deepEqual(nextBall([]), {frame: 1, ball: 1, fresh: true, over: false});
  assert.deepEqual(nextBall([7]), {frame: 1, ball: 2, fresh: false, over: false});
  assert.deepEqual(nextBall([7, 2]), {frame: 2, ball: 1, fresh: true, over: false});
  assert.deepEqual(nextBall([10]), {frame: 2, ball: 1, fresh: true, over: false});
  assert.equal(nextBall(Array(18).fill(0)).frame, 10);
  assert.equal(nextBall(Array(20).fill(0)).over, true);
  assert.equal(nextBall([...Array(18).fill(0), 10, 10]).fresh, true);
  assert.equal(nextBall([...Array(18).fill(0), 10, 4]).fresh, false);
  assert.equal(nextBall([...Array(18).fill(0), 10, 4, 5]).over, true);
});
test("a solo game of twelve strikes scores 300 and ends", () => {
  let g = newGame(1);
  for (let k = 0; k < 12; k++) { assert.equal(g.over, false); g = applyRoll(g, down(10)); }
  assert.equal(g.over, true);
  assert.equal(scoreGame(g.rolls[0]).total, 300);
});
test("two players take turns by frame: a spare keeps the frame to two balls, a strike ends it", () => {
  let g = newGame(2);
  g = applyRoll(g, down(7));
  assert.equal(g.turn, 0, "second ball of frame 1");
  assert.equal(countStanding(g.standing), 3, "the pins that stand stay");
  g = applyRoll(g, down(10));
  assert.equal(g.turn, 1, "frame over: the other player");
  assert.equal(g.last.text, "Spare!");
  assert.equal(countStanding(g.standing), 10, "a fresh rack for the next player");
  g = applyRoll(g, down(10));
  assert.equal(g.turn, 0, "a strike ends the frame at once");
  assert.equal(g.last.text, "Strike!");
  assert.deepEqual(g.rolls, [[7, 3], [10]]);
});
test("two players play all twenty frames and then it is over", () => {
  let g = newGame(2), n = 0;
  while (!g.over) { g = applyRoll(g, down(10)); if (++n > 100) assert.fail("never ends"); }
  assert.equal(n, 24, "two perfect games are 24 balls");
  assert.equal(scoreGame(g.rolls[0]).total, 300);
  assert.equal(scoreGame(g.rolls[1]).total, 300);
});
test("words and the score card", () => {
  assert.equal(describeRoll(10, 10), "Strike!");
  assert.equal(describeRoll(3, 3), "Spare!");
  assert.equal(describeRoll(10, 0), "Gutter ball");
  assert.equal(describeRoll(10, 1), "1 pin");
  assert.equal(scoreLines(applyRoll(newGame(1), down(10)), ["Ann"]).length, 1);
  assert.match(scoreLines(applyRoll(applyRoll(newGame(1), down(10)), down(10)), ["Ann"])[0], /^Ann\s+X\s+X/);
});
test("result: totals and the winner", () => {
  assert.equal(resultLine({players: 2, rolls: [[10, 10, 10], [3, 4]]}, ["Ann", "Bo"]), "Ann 30, Bo 7. Ann wins");
  assert.equal(resultLine({players: 2, rolls: [[3, 4], [3, 4]]}, ["Ann", "Bo"]), "Ann 7, Bo 7. A tie");
  assert.equal(resultLine(newGame(1), ["You"]), "You 0");
});
test("launch: aim ahead, kept on the lane, null behind", () => {
  assert.deepEqual(launchToward(-3, 0, 0.5, 0), {u: -3, v: 0, du: 5.5, dv: 0});
  assert.equal(launchToward(-3, 0, -4, 0), null);
  assert.equal(launchToward(-3, 0.9, 0.5, 0).v, 0.375);
  const l = launchToward(-3, 0, 0.14, 0.1);
  assert.ok(Math.abs(Math.sqrt(l.du * l.du + l.dv * l.dv) - 5.5) < 1e-3, "constant speed");
});
test("pin spots: a triangle of ten inside the lane", () => {
  assert.equal(SPOTS.length, 10);
  assert.deepEqual(SPOTS[0], [0.14, 0]);
  for (const [, v] of SPOTS) assert.ok(Math.abs(v) < 0.375);
});
test("physics: a ball in the gutter knocks nothing; the same launch gives the same pins; a strike exists", () => {
  const gutter = playRoll(freshRack(), launchToward(-3, 0, 0.14, 0.9));
  assert.equal(countStanding(standingAfter(gutter)), 10, "gutter ball");
  const results = [];
  for (let k = -20; k <= 20; k++) {
    const launch = launchToward(-3, 0, 0.14, k * 0.005);
    const roll = playRoll(freshRack(), launch), again = playRoll(freshRack(), launch);
    const left = countStanding(standingAfter(roll));
    assert.equal(left, countStanding(standingAfter(again)), "deterministic");
    for (const n of roll.x) assert.ok(Number.isFinite(n), "no NaN");
    results.push(PIN_COUNT - left);
  }
  assert.ok(results.some(n => n === 10), `some aim is a strike: ${results.join(" ")}`);
  assert.ok(results.some(n => n >= 5 && n < 10), `some aim leaves pins: ${results.join(" ")}`);
  assert.ok(results.every(n => n >= 1), "an aim at the head pin always hits something");
});
test("physics: a second ball only sees the pins that stand", () => {
  const rack = down(0).map((_, i) => i >= 7); // pins 8, 9, 10 stand... (index 7, 8, 9)
  const roll = playRoll(rack, launchToward(-3, 0, 0.5, 0.2));
  assert.equal(PIN_COUNT - countStanding(rack), 7);
  assert.ok(countStanding(standingAfter(roll)) <= 3);
  assert.equal(roll.mode[1], 3, "a pin that was down is absent");
});
test("physics: the roll ends fast enough to play (simulated seconds)", () => {
  const roll = playRoll(freshRack(), launchToward(-3, 0, 0.14, 0.03));
  assert.ok(roll.time < 8, `settled after ${roll.time.toFixed(2)} s`);
});

console.log(`${count} bowling checks passed`);
