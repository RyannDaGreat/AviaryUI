// Pool rules and physics (src/game/leisure/pool.js), without a browser: the rack, a stroke, balls rolling, cushions, a pocketed ball, collisions that
// conserve what they should, the turn rules (keep the turn, change turn, foul, take a colour, the black) and a seat/message round trip.
// Usage (from apps/voxel):  node tests/pool.mjs
import assert from "node:assert/strict";
import {
  startBalls, rackSpots, strokeToward, makeShot, stepShot, isStill, shotReport, playShot, newGame, applyShot, groupOf, firstTouchFoul, cueSpot, poolLines,
  BALL_R, BLACK, CUE, RAIL, LENGTH, WIDTH, POOL_STEP, MAX_SPEED, HEAD,
} from "../src/game/leisure/pool.js";

let count = 0;
/** Command. Runs one named assertion block and prints it. */
const test = (name, fn) => { fn(); count++; console.log("ok  ", name); };
const NAMES = ["Ann", "Bo"];
/** Pure function. A game with the listed balls taken off the table. */
const without = (game, ...gone) => ({...game, balls: game.balls.map((b, i) => gone.includes(i) ? null : b)});

test("the rack: 16 balls, 7 reds, 7 yellows, the black in the middle of the third row, nothing overlaps", () => {
  const balls = startBalls();
  assert.equal(balls.length, 16);
  assert.equal(balls.filter((b, i) => b && groupOf(i) === 0).length, 7);
  assert.equal(balls.filter((b, i) => b && groupOf(i) === 1).length, 7);
  assert.deepEqual(balls[BLACK], rackSpots()[4]);
  assert.deepEqual(balls[CUE], HEAD);
  for (let i = 0; i < 16; i++) for (let j = i + 1; j < 16; j++) {
    const d = Math.hypot(balls[i][0] - balls[j][0], balls[i][1] - balls[j][1]);
    assert.ok(d >= 2 * BALL_R, `balls ${i} and ${j} overlap (${d})`);
  }
});
test("a stroke: harder with a farther aim, at most MAX_SPEED, none on the cue ball", () => {
  assert.deepEqual(strokeToward([0.5, 0.5], [1.5, 0.5]), [2.2, 0]);
  assert.deepEqual(strokeToward([0.5, 0.5], [5.5, 0.5]), [MAX_SPEED, 0]);
  assert.equal(strokeToward([0.5, 0.5], [0.5, 0.5]), null);
  const [vx, vz] = strokeToward([0.5, 0.5], [0.8, 0.9]);
  assert.ok(Math.abs(Math.hypot(vx, vz) - 2.2 * 0.5) < 1e-3);
});
test("a lone ball rolls to a stop after v^2 / (2 drag), and bounces off the end cushion", () => {
  const balls = Array(16).fill(null); balls[CUE] = [0.5, 0.5];
  const s = makeShot(balls, 1, 0);
  let bounced = false;
  while (!isStill(s)) { stepShot(s, POOL_STEP); if (s.vx[CUE] < 0) bounced = true; }
  assert.ok(Math.abs(s.x[CUE] - (0.5 + 1)) < 0.05, `1 block per second stops after 1 block (x ${s.x[CUE].toFixed(3)})`);
  assert.equal(bounced, false, "a soft stroke does not reach the cushion");
  const hard = makeShot(balls, 3, 0);
  let bounce = false, maxX = 0;
  while (!isStill(hard)) { stepShot(hard, POOL_STEP); maxX = Math.max(maxX, hard.x[CUE]); if (hard.vx[CUE] < 0) bounce = true; }
  assert.ok(bounce, "a hard stroke bounces off the cushion");
  assert.ok(maxX <= LENGTH - RAIL - BALL_R + 1e-9, "never beyond the cloth");
});
test("a ball sent at a corner pocket is pocketed", () => {
  const balls = Array(16).fill(null); balls[CUE] = [0.75, 0.75]; balls[1] = [0.45, 0.45];
  const report = playShot(balls, -1.5, -1.5);
  assert.deepEqual(report.potted, [1]);
  assert.equal(report.first, 1);
  assert.equal(report.balls[1], null);
  assert.notEqual(report.balls[CUE], null);
});
test("a ball along the long cushion drops into the side pocket", () => {
  const balls = Array(16).fill(null); balls[CUE] = [0.5, 0.75]; balls[2] = [0.7, 0.75];
  // cue rolls along the cloth edge: hit ball 2 straight so it carries on toward the side pocket at u = 1
  const report = playShot(balls, 2, 0);
  assert.ok(report.potted.includes(2), `potted ${report.potted}`);
});
test("a head-on hit gives the speed to the other ball (equal masses)", () => {
  const balls = Array(16).fill(null); balls[CUE] = [0.6, 0.5]; balls[1] = [0.9, 0.5];
  const s = makeShot(balls, 1, 0);
  let steps = 0;
  while (s.first < 0 && steps++ < 10000) stepShot(s, POOL_STEP);
  assert.equal(s.first, 1);
  for (let k = 0; k < 6; k++) stepShot(s, POOL_STEP);
  assert.ok(s.vx[1] > 0.8 && s.vx[CUE] < 0.1, `after the hit: object ${s.vx[1].toFixed(2)}, cue ${s.vx[CUE].toFixed(2)}`);
});
test("the same shot gives the same table on every run, and a break leaves every ball on the cloth", () => {
  const [vx, vz] = strokeToward(HEAD, [2.35, 0.52]);
  const a = playShot(startBalls(), vx, vz), b = playShot(startBalls(), vx, vz);
  assert.deepEqual(a, b);
  assert.ok(a.first >= 1, "the cue ball hit the rack");
  for (const p of a.balls) if (p) assert.ok(p[0] > RAIL && p[0] < LENGTH - RAIL && p[1] > RAIL && p[1] < WIDTH - RAIL);
  const moved = a.balls.filter((p, i) => p && Math.hypot(p[0] - startBalls()[i][0], p[1] - startBalls()[i][1]) > 0.01).length;
  assert.ok(moved >= 8, `the break scattered ${moved} balls`);
});

test("rules: nothing potted passes the turn", () => {
  const g = applyShot(newGame(2), {first: 1, potted: [], balls: newGame(2).balls}, NAMES);
  assert.equal(g.turn, 1);
  assert.equal(g.last.text, "Nothing potted. Bo to shoot");
});
test("rules: the first colour potted on an open table is yours, and you keep the turn", () => {
  const g0 = newGame(2), g = applyShot(g0, {first: 3, potted: [3], balls: without(g0, 3).balls}, NAMES);
  assert.deepEqual(g.groups, [0, 1]);
  assert.equal(g.turn, 0);
  assert.match(g.last.text, /takes the reds/);
  const h = applyShot({...g, turn: 1}, {first: 10, potted: [10], balls: without(g, 3, 10).balls}, NAMES);
  assert.equal(h.turn, 1, "the other player potted their own yellow and goes again");
});
test("rules: potting the other player's colour does not keep the turn", () => {
  const g0 = {...newGame(2), groups: [0, 1]}, g = applyShot(g0, {first: 2, potted: [10], balls: without(g0, 10).balls}, NAMES);
  assert.equal(g.turn, 1);
  assert.equal(g.balls[10], null, "the ball stays down");
});
test("rules: the cue ball potted is a foul: the turn changes, the cue ball returns to the head spot", () => {
  const g0 = newGame(2), balls = g0.balls.map((b, i) => i === CUE ? null : b);
  const g = applyShot(g0, {first: 1, potted: [CUE], balls}, NAMES);
  assert.equal(g.turn, 1);
  assert.deepEqual(g.balls[CUE], HEAD);
  assert.equal(g.last.text, "Foul: cue ball potted. Bo to shoot");
});
test("rules: a foul takes the turn even when your colour went down, and gives no colour on an open table", () => {
  const g0 = newGame(2), g = applyShot(g0, {first: BLACK, potted: [3], balls: without(g0, 3).balls}, NAMES);
  assert.equal(g.turn, 1);
  assert.deepEqual(g.groups, [null, null]);
});
test("rules: touching the wrong colour or nothing is a foul", () => {
  const g0 = {...newGame(2), groups: [0, 1]};
  assert.equal(firstTouchFoul(g0, 10), "the wrong colour first");
  assert.equal(firstTouchFoul(g0, 2), null);
  assert.equal(firstTouchFoul(g0, BLACK), "the black before your colour");
  assert.equal(firstTouchFoul(g0, -1), "no ball hit");
  assert.equal(firstTouchFoul({...without(g0, 1, 2, 3, 4, 5, 6, 7), groups: [0, 1], turn: 0}, BLACK), null, "the black is fine once your colour is down");
});
test("rules: the black wins when your colour is down, loses when it is not", () => {
  const cleared = {...without(newGame(2), 1, 2, 3, 4, 5, 6, 7), groups: [0, 1], shots: 5};
  const win = applyShot(cleared, {first: BLACK, potted: [BLACK], balls: without(cleared, BLACK).balls}, NAMES);
  assert.equal(win.over, true); assert.equal(win.winner, 0);
  const early = {...newGame(2), groups: [0, 1], shots: 4}, lose = applyShot(early, {first: BLACK, potted: [BLACK], balls: without(early, BLACK).balls}, NAMES);
  assert.equal(lose.over, true); assert.equal(lose.winner, 1);
  const scratch = applyShot(cleared, {first: BLACK, potted: [BLACK, CUE], balls: without(cleared, BLACK, CUE).balls}, NAMES);
  assert.equal(scratch.winner, 1, "the black and the cue ball together lose");
});
test("rules: the black on the break goes back on its spot", () => {
  const g0 = newGame(2), g = applyShot(g0, {first: 1, potted: [BLACK], balls: without(g0, BLACK).balls}, NAMES);
  assert.equal(g.over, false);
  assert.deepEqual(g.balls[BLACK], rackSpots()[4]);
});
test("rules: on your own, a table is practice (the turn stays) and the black too soon ends the game", () => {
  const g0 = newGame(1), g = applyShot(g0, {first: 1, potted: [], balls: g0.balls}, ["Ann"]);
  assert.equal(g.turn, 0);
  assert.equal(g.last.text, "Nothing potted. Again");
  const early = applyShot({...g0, shots: 3}, {first: BLACK, potted: [BLACK], balls: without(g0, BLACK).balls}, ["Ann"]);
  assert.equal(early.over, true); assert.equal(early.winner, -1);
});
test("the table talks to you in the second person when you play alone", () => {
  const g0 = newGame(1), g = applyShot(g0, {first: 3, potted: [3], balls: without(g0, 3).balls}, ["You"]);
  assert.equal(g.last.text, "You potted a ball and take the reds");
  const g2 = newGame(2), h = applyShot(g2, {first: 3, potted: [3], balls: without(g2, 3).balls}, NAMES);
  assert.equal(h.last.text, "Ann potted a ball and takes the reds");
});
test("the cue ball goes round a ball on the head spot", () => {
  const balls = startBalls(); balls[3] = [...HEAD];
  assert.ok(cueSpot(balls)[0] < HEAD[0]);
});
test("board lines say colours, balls left and whose shot", () => {
  const g = {...newGame(2), groups: [0, 1]};
  assert.deepEqual(poolLines(g, NAMES), ["Ann: Reds, 7 left", "Bo: Yellows, 7 left", "Ann to shoot"]);
  assert.deepEqual(poolLines(newGame(2), NAMES)[0], "Ann: open table");
});

console.log(`${count} pool checks passed`);
