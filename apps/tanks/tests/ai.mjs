// AI test: deterministic headless AI-vs-AI shot statistics per difficulty level, against a random-aim baseline.
// Every tank fires the same plain shell with unlimited ammo, so only the aiming differs.
// Run: node tests/ai.mjs
import assert from "node:assert/strict";
import {Game} from "../src/game/game.js";
import {Rng} from "../src/game/rng.js";
import {AI_LEVELS} from "../src/game/consts.js";

const FRAME = 1 / 60;
const SHELL = "lancer";
const SEEDS = 24;                       // maps per level
const SHOTS_PER_MATCH = 10;             // five per tank: enough to see aim, few enough that the map stays similar
const FRAME_CAP = 60 * 60 * 5;          // five game minutes for one match: longer means the match is stuck
const RANDOM_ANGLE = [15, 165];         // the baseline aims anywhere that is not flat on the ground
const RANDOM_POWER = [20, 100];
const FLY_OFF_MISS = 1280;              // a shell that never exploded near anyone counts as missing by one world width
const THEME_BY_SEED = ["hills", "canyon", "islands", "ruins"];

/** Command. Runs frames until `done()`; fails loudly when the frame cap is hit. */
function runUntil(g, done) {
  let n = 0;
  while (!done() && n++ < FRAME_CAP) g.update(FRAME);
  assert.ok(n < FRAME_CAP, "stuck in phase " + g.phase + " shots " + g.shotLog.length + " proj " + g.projectiles.length + " flames " + g.flames.length + " grains " + g.grains.length + " chunks " + g.chunks.length + " timers " + g.timers.length + " air " + g.tanks.map((t) => t.air) + " zones " + g.zones.length);
}

/** Command. Plays one match with `types` per player ("random" = baseline, else an AI level id); returns the shot log. */
function playMatch(types, seed) {
  const players = types.map((type, i) => ({name: "P" + i, color: i, weapons: [SHELL], ai: type === "random" ? undefined : type}));
  const g = new Game({seed, theme: THEME_BY_SEED[seed % THEME_BY_SEED.length], rounds: 1, draft: false, timer: 0, wind: "normal", players}, {instant: true, replay: false});
  const rng = new Rng(seed * 7919 + 1);
  g.start();
  runUntil(g, () => {
    if (g.phase === "aim") {
      for (const t of g.tanks) if (t.weapons[0]) t.weapons[0].left = Infinity;
      if (!g.tanks[g.cur].ai) { g.setAim(rng.range(...RANDOM_ANGLE), rng.range(...RANDOM_POWER)); g.fire(); }
    }
    return g.phase === "roundEnd" || g.phase === "matchEnd" || g.shotLog.length >= SHOTS_PER_MATCH;
  });
  return g.shotLog;
}

/** Pure function. Summary of shots: hit rate, and mean closest approach in pixels over the shots that did no damage. */
function summarize(shots) {
  const hits = shots.filter((s) => s.hit).length;
  const dists = shots.filter((s) => !s.hit).map((s) => (Number.isFinite(s.minDist) ? s.minDist : FLY_OFF_MISS));
  return {shots: shots.length, hitRate: hits / shots.length, meanMiss: dists.reduce((a, b) => a + b, 0) / Math.max(1, dists.length)};
}

const rows = {};
for (const type of ["random", ...AI_LEVELS.map((l) => l.id)]) {
  const shots = [];
  for (let seed = 1; seed <= SEEDS; seed++) shots.push(...playMatch([type, type], seed));
  rows[type] = summarize(shots);
}
console.table(Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, {shots: r.shots, hitRate: r.hitRate.toFixed(2), meanMissPx: Math.round(r.meanMiss)}])));

const levels = AI_LEVELS.map((l) => rows[l.id]);
assert.ok(rows.random.hitRate < levels[0].hitRate, "even the weakest AI must beat random aim on hit rate");
assert.ok(rows.random.meanMiss > levels[0].meanMiss, "even the weakest AI must beat random aim on miss distance");
assert.ok(levels.at(-1).meanMiss < levels[0].meanMiss, "the strongest AI must miss by less than the weakest");
assert.ok(levels.at(-1).hitRate >= levels[0].hitRate, "the strongest AI must hit at least as often as the weakest");
console.log("ai ok");
