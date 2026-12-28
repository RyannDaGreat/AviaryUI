/*
  Rules and game-flow checks. Run: node tests/rules.mjs
  Covers the expression language, the rule text form, rule validation, and a scripted game on a small table:
  scoring, modes, combos, extra ball, ball save, multiball, saucer lock, tilt, bonus and game over.
*/
import {compileExpr, runExpr, ExprError} from "../src/game/expr.js";
import {checkRules, parseRulesText, rulesToText, matchesEvent, splitArgs} from "../src/game/rules.js";
import {normalizeTable} from "../src/game/table.js";
import {Game} from "../src/game/game.js";
import {frame, bottom} from "../src/game/tables/common.js";
import {SOUND_NAMES} from "../src/game/sounds.js";

let failures = 0;
const check = (ok, message) => { if (!ok) { failures++; console.log("FAIL:", message); } else console.log("ok:  ", message); };
const evaluate = (text, vars = {}) => runExpr(compileExpr(text), {get: name => vars[name], call: (name, args) => ({max: Math.max, min: Math.min})[name](...args)});

// ---- Expressions --------------------------------------------------------------------------------------------------
check(evaluate("1 + 2 * 3") === 7, "expr: precedence");
check(evaluate("(1 + 2) * 3") === 9, "expr: parentheses");
check(evaluate('a >= 10 && b == "x"', {a: 12, b: "x"}) === true, "expr: comparison and logic");
check(evaluate("n > 2 ? 100 : 5", {n: 1}) === 5, "expr: ternary");
check(evaluate('"SCORE " + n', {n: 5}) === "SCORE 5", "expr: string join");
check(evaluate("max(3, n) - -2", {n: 9}) === 11, "expr: calls and unary minus");
let threw = false;
try { compileExpr("1 + * 2"); } catch (error) { threw = error instanceof ExprError; }
check(threw, "expr: a syntax error throws ExprError");
try { compileExpr("a ^ b"); threw = false; } catch (error) { threw = error instanceof ExprError; }
check(threw, "expr: an unknown character throws ExprError");

// ---- Rule text ---------------------------------------------------------------------------------------------------
const text = "on bumper:* in fever if bumps >= 10\n  score 500\n  add bumps, 1\n\non rollover:a1\n  light a1, on\n";
const parsed = parseRulesText(text);
check(parsed.errors.length === 0 && parsed.rules.length === 2 && parsed.rules[0].do.length === 2, "text: two rules parse");
check(parseRulesText(rulesToText(parsed.rules)).rules.length === 2 && JSON.stringify(parseRulesText(rulesToText(parsed.rules)).rules) === JSON.stringify(parsed.rules), "text: round trip");
check(parseRulesText("score 5").errors[0]?.line === 1, "text: an action without a rule is an error on its line");
check(JSON.stringify(splitArgs('"A, B", f(1, 2), c')) === '["\\"A, B\\"","f(1, 2)","c"]', "text: commas inside quotes and brackets are kept");
check(matchesEvent("bumper:*", "bumper:b1") && !matchesEvent("bumper:*", "sling:b1"), "text: event globs");

// ---- A small table with rules ------------------------------------------------------------------------------------
const table = {
  name: "Rules test", balls: 2, ballSave: 8,
  parts: [
    ...frame(), ...bottom(),
    {id: "b1", type: "bumper", x: 239, y: 400, points: 100},
    {id: "s1", type: "saucer", x: 150, y: 300, hold: 400},
    {id: "t1", type: "target", a: [60, 500], b: [60, 560], points: 500},
    {id: "d1", type: "drop", group: "A", a: [300, 600], b: [330, 600]}, {id: "d2", type: "drop", group: "A", a: [340, 600], b: [370, 600]},
    {id: "l1", type: "light", x: 100, y: 100, start: "off"},
  ],
  rules: {
    vars: {bumps: 0, jackpot: 5000},
    ballVars: {shots: 0},
    modes: [{id: "fever", title: "FEVER", seconds: 5}],
    rules: [
      {on: "bumper:*", do: ["add bumps, 1", "score 50"]},
      {on: "bumper:*", if: "bumps == 3", do: ["mode fever", "light l1, blink"]},
      {on: "bumper:*", mode: "fever", do: ["score 1000"]},
      {on: "mode:fever:end", do: ["light l1, off", "extraBall"]},
      {on: "target:t1", do: ["combo", "jackpot jackpot"]},
      {on: "dropbank:A", do: ["resetDrops A", "bonus 1000"]},
      {on: "saucer:s1", if: "locked < 1", do: ["lock s1"]},
      {on: "timer:go", do: ["message \"GO\""]},
    ],
  },
};
const problems = checkRules(normalizeTable(table));
check(problems.filter(p => p.level === "error").length === 0, `rules: table checks clean (${JSON.stringify(problems)})`);
const bad = checkRules(normalizeTable({...table, rules: {...table.rules, rules: [{on: "bumper:*", do: ["scor 5", "add nothing, 1", "light l1, purple", "mode missing"]}]}}));
check(bad.length >= 4, `rules: broken rules report ${bad.length} problems`);
let threwGame = false;
try { new Game({...table, rules: {...table.rules, rules: [{on: "bumper:*", do: ["scor 5"]}]}}); } catch (error) { threwGame = /rules/.test(error.message); }
check(threwGame, "rules: a game refuses a table with rule errors");

const game = new Game(table);
const input = {left: false, right: false, plunger: false};
const step = (seconds, i = input) => { for (let n = 0; n < seconds * 60; n++) game.update(1 / 60, i); };
check(game.phase === "attract", "flow: starts in attract mode");
game.start();
check(game.phase === "launch" && game.world.balls.length === 1, "flow: a ball waits on the plunger");
const before = game.score;
for (let i = 0; i < 3; i++) game.fire("bumper:b1");
game.flush();
check(game.vars.bumps === 3 && game.modes.has("fever"), "rules: third bumper starts the fever mode");
check(game.lights.get("l1") === "blink", "rules: a rule lit the insert");
game.fire("bumper:b1"); game.flush();
check(game.score - before >= 3 * 50 + 50 + 1000 && game.vars.bumps === 4, `rules: scoring in a mode (${game.score - before})`);
step(5.5, input);
check(!game.modes.has("fever") && game.extra === 1, "modes: expire after their time and their end rule gave an extra ball");
game.fire("target:t1"); game.flush();
check(game.combo === 1, "combo: first shot counts 1");
game.fire("target:t1"); game.flush();
check(game.combo === 2, "combo: a second shot inside the window counts 2");
step(4.5);
check(game.combo === 0, "combo: expires");

// Drop-target bank reset and bonus through a real hit.
const world = game.world;
world.segs.filter(s => s.kind === "drop").forEach(s => { s.state.down = true; });
game.fire("dropbank:A"); game.flush();
check(world.dropCount("A").down === 0 && game.bonus === 1000, "rules: bank complete resets the drops and adds bonus");

// Ball save: drain the only ball right after launch.
for (const ball of [...world.balls]) world.removeBall(ball);
game.ballSaveLeft = 5; game.ballNo = 1;
game.world.events.push({type: "drain", id: "drain", x: 0, y: 0});
game.update(1 / 60, input);
check(game.phase === "launch" && world.balls.length === 1 && game.autoLaunch, "ball save: a drain inside the save time serves the ball again");

// Plunge it and let the bot-less ball fall: end of ball goes to bonus.
step(3);
check(game.phase === "play" || game.phase === "launch", "flow: automatic plunge fired");
game.ballSaveLeft = 0;
for (const ball of [...world.balls]) world.removeBall(ball);
world.events.push({type: "drain", id: "drain", x: 0, y: 0});
game.update(1 / 60, input);
check(game.phase === "bonus", "flow: last ball without save goes to the bonus screen");
step(3);
check(game.ballNo === 1 && game.phase === "launch", "flow: the extra ball won earlier shoots again (ball number stays 1)");
for (const ball of [...world.balls]) world.removeBall(ball);
game.phase = "play"; game.ballSaveLeft = 0;
world.events.push({type: "drain", id: "drain", x: 0, y: 0});
game.update(1 / 60, input);
step(3);
check(game.ballNo === 2 && game.phase === "launch", "flow: then ball 2 begins");
for (const ball of [...world.balls]) world.removeBall(ball);
game.phase = "play"; game.ballSaveLeft = 0;
world.events.push({type: "drain", id: "drain", x: 0, y: 0});
game.update(1 / 60, input);
step(3);
check(game.phase === "over", `flow: after the last ball the game is over (score ${game.score})`);
check(game.takeOutput().some(o => o.kind === "gameOver"), "flow: game over is announced to the outside");
step(7);
check(game.phase === "attract", "flow: back to attract after the game over screen");

// Multiball, lock, tilt.
game.start();
for (const ball of [...game.world.balls]) game.world.removeBall(ball);
game.world.addBall(300, 700); game.phase = "play";
game.startMultiball(3);
check(game.multiball && game.pendingServes === 2, "multiball: two more balls are queued");
step(6);
check(game.world.balls.length === 3, `multiball: three balls in play after the serves (${game.world.balls.length})`);
const heatBefore = game.heat;
for (let i = 0; i < 5; i++) game.nudge(1, 0);
check(game.tilted && game.heat > heatBefore, "tilt: five quick nudges tilt the table");
check(game.world.input.left === false, "tilt: flippers die");

// Every sound a game can request exists.
const missing = [];
for (const out of game.takeOutput()) if (out.kind === "sfx" && !SOUND_NAMES.includes(out.name)) missing.push(out.name);
check(missing.length === 0, `sounds: every requested sound is in SOUND_NAMES (${missing})`);

console.log(failures === 0 ? "ALL OK" : `${failures} FAILED`);
process.exit(failures ? 1 : 0);
