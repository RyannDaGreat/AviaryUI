// Saturation without a browser: the pure rules (food size to saturation, paying costs, healing modes), the Player (eating, costs, fast and slow
// healing, starving, respawn), every food item in the game, old saves, and the tooltip line.
// Run: node tests/saturation.mjs     Exit code 1 when a check fails.
import {
  FOOD_TIERS, START_SATURATION, EXHAUSTION, FAST_HUNGER, FAST_PERIOD, FAST_COST, SLOW_HUNGER, SLOW_PERIOD, SLOW_COST, STARVE_PERIOD, REGEN,
  saturationOf, saturationOfFood, fedHunger, fedSaturation, drainedHunger, drainedSaturation, regenMode, regenPeriod, savedSaturation, foodLine,
} from "../src/game/saturation.js";
import {Player, PLAYER} from "../src/game/player.js";
import {items, ITEM} from "../src/game/items.js";
import {tipFor} from "../src/game/describe.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

/* ---------- the pure rules: the doc examples ---------- */
check("saturationOf: berries 1.5, trail loaf 9.8, grilled chop 16.2, a potion 0", near(saturationOf(3), 1.5) && near(saturationOf(7), 9.8) && near(saturationOf(9), 16.2) && saturationOf(0) === 0);
check("saturationOf: a bigger food never gives less than a smaller one", Array.from({length: 40}, (_, k) => saturationOf(k)).every((v, k, a) => k === 0 || v >= a[k - 1]));
check("saturationOf: better food gives more per point (the tiers rise)", FOOD_TIERS.every(([, ratio], k) => k === 0 || ratio > FOOD_TIERS[k - 1][1]));
check("saturationOfFood: own field wins over the size rule", saturationOfFood({hunger: 6, saturation: 10}) === 10 && near(saturationOfFood({hunger: 4}), 4));
check("fedHunger: fills the bar, stops at the top", fedHunger(12, 9, 20) === 20 && fedHunger(5, 3, 20) === 8);
check("fedSaturation: never above the bar", fedSaturation(0, 9.8, 17) === 9.8 && fedSaturation(4, 16.2, 12) === 12);
check("drained: saturation pays first, then the bar", drainedHunger(20, 5, 0.5) === 20 && near(drainedHunger(20, 0.2, 0.5), 19.7) && drainedHunger(0.1, 0, 0.5) === 0 && drainedSaturation(5, 0.5) === 4.5 && drainedSaturation(0.2, 0.5) === 0);
check("regenMode: fast on a nearly full bar with saturation; slow without it or on a lower bar; none below", regenMode(20, 5) === REGEN.fast && regenMode(20, 0) === REGEN.slow && regenMode(17, 9) === REGEN.slow && regenMode(10, 3) === REGEN.none && regenMode(FAST_HUNGER, 0.01) === REGEN.fast && regenMode(FAST_HUNGER - 0.01, 9) === REGEN.slow && regenMode(SLOW_HUNGER - 0.01, 9) === REGEN.none);
check("regenPeriod: fast is much quicker than slow", regenPeriod(REGEN.fast) === FAST_PERIOD && regenPeriod(REGEN.slow) === SLOW_PERIOD && regenPeriod(REGEN.none) === STARVE_PERIOD && FAST_PERIOD < SLOW_PERIOD / 5);
check("savedSaturation: an older save has none; never above the bar", savedSaturation(7, 20) === 7 && savedSaturation(undefined, 20) === 0 && savedSaturation(9, 4) === 4);
check("foodLine: hunger and saturation; nothing for a potion", foodLine({hunger: 9}) === "Food: 9 hunger, 16.2 saturation" && foodLine({hunger: 0}) === "" && foodLine({}) === "");

/* ---------- invariants over a long random life ---------- */
{
  const p = new Player(); p.mode = "survival";
  const foods = items.slice(1).filter(i => i.kind === "food" && i.hunger > 0);
  let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  let ok = true, info = "";
  for (let k = 0; k < 20000 && ok; k++) {
    const r = rnd();
    if (r < 0.05) { const f = foods[Math.floor(rnd() * foods.length)]; p.feed(f.hunger, saturationOfFood(f)); }
    else if (r < 0.4) p.exhaust(rnd() * 0.6);
    else p.survival(rnd() * 2, {damage: 0}, {emit() {}});
    if (p.dead) p.respawn();
    if (!(p.saturation >= 0 && p.hunger >= 0 && p.saturation <= p.hunger + 1e-9 && p.hunger <= PLAYER.maxHunger)) { ok = false; info = `step ${k}: hunger ${p.hunger}, saturation ${p.saturation}`; }
  }
  check("20000 random steps: 0 <= saturation <= hunger <= 20 always", ok, info);
}

/* ---------- the Player ---------- */
const emit = () => {};
const env = {damage: 0};
const live = (o = {}) => Object.assign(new Player(), {mode: "survival"}, o);
const run = (p, seconds, dt = 1 / 20) => { for (let t = 0; t < seconds - 1e-9; t += dt) p.survival(dt, env, {emit}); };

check("a new player starts with START_SATURATION on a full bar", near(new Player().saturation, START_SATURATION) && new Player().hunger === 20);
{
  const p = live({hunger: 10, saturation: 0}); p.feed(9, saturationOf(9));
  check("eating a grilled chop at 10 hunger: bar 19, saturation 16.2 capped to the bar (19)", p.hunger === 19 && near(p.saturation, 16.2));
  const q = live({hunger: 5, saturation: 0}); q.feed(9, saturationOf(9));
  check("eating at 5 hunger: bar 14, saturation 14 (capped by the bar)", q.hunger === 14 && q.saturation === 14);
}
{
  const p = live({hunger: 20, saturation: 5}); run(p, 60);
  const idleCost = 60 * EXHAUSTION.idle;
  check("an idle minute is paid by saturation: bar stays 20", p.hunger === 20 && near(p.saturation, 5 - idleCost, 1e-6), `saturation ${p.saturation.toFixed(3)}`);
  const q = live({hunger: 20, saturation: 0}); run(q, 60);
  check("with no saturation the same minute comes off the bar", near(q.hunger, 20 - idleCost, 1e-6));
}
{
  const p = live({hunger: 20, saturation: 5}); p.exhaust(EXHAUSTION.jump); p.exhaust(EXHAUSTION.mine); p.exhaust(EXHAUSTION.fight);
  check("a jump, a mined block and a swing all come out of saturation first", p.hunger === 20 && near(p.saturation, 5 - EXHAUSTION.jump - EXHAUSTION.mine - EXHAUSTION.fight));
}
{
  // old rule: 1 health every 3.5 s at hunger >= 16, costing 0.4 hunger. New: 1 health every 0.5 s while hunger >= 18 and saturation lasts.
  const fast = live({health: 10, hunger: 20, saturation: 10}); run(fast, 5.75);
  check("fast healing: about 5 s on a full bar with 10 saturation heals 10 health and spends it", fast.health === 20 && fast.saturation < 0.1, `health ${fast.health}, saturation ${fast.saturation.toFixed(2)}`);
  const slow = live({health: 10, hunger: 20, saturation: 0}); run(slow, 5.25);
  check("no saturation: the same 5 s heals 1 health (slow, every 3.5 s)", slow.health === 11);
  const half = live({health: 10, hunger: 20, saturation: 2}); run(half, 1.4);
  check("fast healing spends saturation, 1 per health: 2 saturation heals 2 in 1 s", half.health === 12 && half.saturation === 0, `health ${half.health}`);
  run(half, 3.6);
  check("then it goes on slowly, from the bar (1 health in the next 3.6 s)", half.health === 13 && half.hunger < 20);
  const low = live({health: 10, hunger: 17, saturation: 9}); run(low, 7.25);
  check("a bar under the fast mark heals slowly even with saturation (2 health in 7 s)", low.health === 12 && low.saturation < 9 && low.saturation > 8, `health ${low.health}`);
  const empty = live({health: 10, hunger: 12, saturation: 12}); run(empty, 10);
  check("a bar under the slow mark does not heal", empty.health === 10);
}
{
  const p = live({health: 10, hunger: 0, saturation: 0}); run(p, 3.6);
  check("an empty bar starves: one health every 3.5 s (the old rule)", p.health === 9);
  const q = live({health: 1, hunger: 0, saturation: 0}); run(q, 10);
  check("starving stops at 1 health (the old rule)", q.health === 1 && !q.dead);
}
{
  const p = live({hunger: 3, saturation: 0}); p.dead = true; p.respawn();
  check("respawn: full bar and START_SATURATION", p.hunger === 20 && p.saturation === START_SATURATION);
}

/* ---------- every food in the game ---------- */
{
  const foods = items.slice(1).filter(i => i.kind === "food");
  const bad = foods.filter(f => !(saturationOfFood(f) >= 0) || (f.hunger === 0 && saturationOfFood(f) !== 0));
  check(`${foods.length} foods: every one has a finite saturation, and a potion has none`, bad.length === 0, bad.map(f => f.key).join());
  const rows = foods.filter(f => f.hunger > 0).map(f => `${f.key} ${f.hunger}/${saturationOfFood(f).toFixed(1)}`);
  console.log("hunger/saturation:", rows.join("  "));
  check("the Gilded Apple has its own saturation", saturationOfFood(items[ITEM.gilded_apple]) === 10);
  check("a bigger meal gives more saturation than a snack (chop > berries)", saturationOfFood(items[ITEM.grilled_chop]) > 4 * saturationOfFood(items[ITEM.berries]));
}

/* ---------- the tooltip ---------- */
check("tooltip: a food shows its hunger and saturation line", tipFor(ITEM.grilled_chop).food === "Food: 9 hunger, 16.2 saturation");
check("tooltip: a non-food shows no food line", tipFor(ITEM.torch).food === "" && tipFor(ITEM.stick).food === "");

/* ---------- cost of the per-frame path ---------- */
{
  const p = live({health: 10, hunger: 20, saturation: 5}); const N = 2_000_000, t0 = performance.now(), ctx = {emit};
  for (let k = 0; k < N; k++) { p.survival(1 / 60, env, ctx); if (p.saturation < 1) p.saturation = 5; if (p.health >= 20) p.health = 10; }
  const per = (performance.now() - t0) / N * 1e6;
  console.log(`survival(): ${per.toFixed(0)} ns per call (scalars only)`);
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
