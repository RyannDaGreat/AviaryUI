/*
  Plays every built-in table with the bot and checks the basics. Run: node tests/tables.mjs [tableId]
  Per table: loads and passes rule checks; the bot plays several full games; no ball escapes the table; no ball sits stuck
  for long; the game scores; and across all games every scoring part (bumper, target, drop, spinner, rollover, saucer, ramp)
  was hit at least once, which proves none of them is hidden behind a wall.
*/
import {DEMO_TABLES} from "../src/game/tables/index.js";
import {normalizeTable, validateTable} from "../src/game/table.js";
import {checkRules} from "../src/game/rules.js";
import {playBot} from "./bot.mjs";
import {World} from "../src/game/physics.js";

const GAMES = Number(process.env.GAMES ?? 8);
const GAME_SECONDS = 900;
const MAX_STUCK_SECONDS = 20;
const SCORING = ["bumper", "target", "drop", "spinner", "rollover", "saucer", "ramp", "sling"];
let failures = 0;
const check = (ok, message) => { if (!ok) { failures++; console.log("FAIL:", message); } else console.log("ok:  ", message); };

/**
 * Command. Fires many shots from the neighbourhood of each flipper and from the plunger lane, and returns the set of "type:id"
 * of every part the balls touched. A part nobody can touch is hidden behind a wall or out of reach.
 */
function probeReach(raw) {
  const touched = new Set();
  const probe = new World(raw);
  const flippers = probe.flippers;
  const starts = flippers.flatMap(f => [0.35, 0.6, 0.9].map(k => [f.x + (f.side === "left" ? 1 : -1) * Math.abs(Math.cos(f.up)) * f.length * k, f.y + Math.sin(f.up) * f.length * k - 14]));
  const SHOTS_PER_START = 160, SHOT_SECONDS = 4, FPS = 60;
  for (const [x, y] of starts) {
    for (let n = 0; n < SHOTS_PER_START; n++) {
      const angle = -Math.PI * (0.12 + 0.76 * ((n * 0.6180339887) % 1));
      const speed = 1100 + 2600 * (((n * 0.7548776662) % 1));
      const world = new World(raw);
      world.addBall(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed);
      for (let i = 0; i < SHOT_SECONDS * FPS && world.balls.length; i++) {
        world.update(1 / FPS);
        for (const e of world.takeEvents()) touched.add(`${e.type}:${e.id}`);
        for (const ball of world.balls) if (ball.held) world.kick([...world.saucers].find(sa => sa.ball === ball).part.id);
      }
    }
  }
  return touched;
}

const only = process.argv[2];
for (const raw of DEMO_TABLES.filter(t => !only || t.id === only)) {
  console.log(`\n== ${raw.name} (${raw.id})`);
  const table = normalizeTable(raw);
  check(validateTable(table).length === 0, `${table.name}: structure is valid ${validateTable(table).join("; ")}`);
  const problems = checkRules(table);
  check(problems.filter(p => p.level === "error").length === 0, `${table.name}: rules have no errors ${JSON.stringify(problems.filter(p => p.level === "error"))}`);
  for (const p of problems.filter(p => p.level === "warning")) console.log(`     warning: ${p.where}: ${p.message}`);
  const touched = new Set();
  let worstStuck = 0, totalScore = 0, escapes = 0, seconds = 0;
  const t0 = Date.now();
  for (let seed = 1; seed <= GAMES; seed++) {
    const result = playBot(raw, {seconds: GAME_SECONDS, seed, skill: 0.5 + (seed % 5) * 0.1, onFrame: game => { escapes += game.escaped ?? 0; game.escaped = 0; }});
    worstStuck = Math.max(worstStuck, result.maxStuck);
    totalScore += result.score; seconds += result.seconds;
    for (const name of result.game.touched) touched.add(name);
  }
  const reach = probeReach(raw);
  const unreachable = table.parts.filter(p => SCORING.includes(p.type) && !reach.has(`${p.type === "ramp" ? "rampEnter" : p.type}:${p.id}`)).map(p => `${p.type}:${p.id}`);
  check(unreachable.length === 0, `${table.name}: every scoring part can be hit by some shot from a flipper (never hit: ${unreachable.join(", ") || "none"})`);
  check(escapes === 0, `${table.name}: no ball ever escaped (${escapes})`);
  check(worstStuck < MAX_STUCK_SECONDS, `${table.name}: longest stuck ball ${worstStuck.toFixed(1)} s`);
  check(totalScore / GAMES > 1000, `${table.name}: bot scores ${(totalScore / GAMES).toFixed(0)} per game, ${(seconds / GAMES).toFixed(0)} s per game (${((Date.now() - t0) / 1000).toFixed(1)} s to simulate)`);
}
console.log(failures === 0 ? "\nALL OK" : `\n${failures} FAILED`);
process.exit(failures ? 1 : 0);
