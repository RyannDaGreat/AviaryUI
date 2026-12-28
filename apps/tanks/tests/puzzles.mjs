// Puzzle test: every level's stored solution must destroy every target in the real game, and the first shot of the
// level's default aim (a straight-up shot) must not.
// Run: node tests/puzzles.mjs
import assert from "node:assert/strict";
import {Game} from "../src/game/game.js";
import {PUZZLES} from "../src/game/puzzles.js";

const FRAME = 1 / 60;
const SHOT_CAP = 60 * 40;  // forty game seconds for one shot: longer means the shot never ends
const STRAIGHT_UP = 90;

/** Command. Plays one shot of a puzzle in a fresh game; returns the game when the shot has ended. */
function shoot(pz, weapon, angle, power) {
  const g = new Game({mode: "puzzle", seed: pz.id, theme: pz.theme, timer: 0, draft: false, hp: 100, fuel: 120, wind: "normal", puzzle: pz, players: [{name: "You", color: "ice", ai: null}]}, {instant: true, replay: false});
  g.start();
  const t = g.tanks[g.cur];
  g.selectWeapon(t.weapons.findIndex((w) => w.id === weapon)); g.setAim(angle, power); g.fire();
  let n = 0;
  while (g.phase === "busy" && n++ < SHOT_CAP) g.update(FRAME);
  assert.ok(n < SHOT_CAP, pz.id + ": the shot never ended");
  return g;
}

assert.ok(PUZZLES.length >= 4, "the app promises a few puzzles");
const ids = new Set();
for (const pz of PUZZLES) {
  assert.ok(!ids.has(pz.id), "duplicate puzzle id " + pz.id); ids.add(pz.id);
  const {weapon, angle, power} = pz.solution;
  assert.ok(pz.weapons.includes(weapon), pz.id + ": the solution weapon is not in the level's weapons");
  assert.ok(shoot(pz, weapon, angle, power).puzzle.solved, pz.id + ": the stored solution does not solve the level");
  assert.ok(!shoot(pz, pz.weapons[0], STRAIGHT_UP, 0).puzzle.solved, pz.id + ": a zero-power shot must not solve it");
  console.log("ok", pz.id, JSON.stringify(pz.solution));
}
console.log("puzzles ok");
