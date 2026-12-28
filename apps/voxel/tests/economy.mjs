// The supply chain behind the shops (owner msg 279), without a browser: shops/chain.js.
//   - the chain closes: every good a shop kind sells has a job in the settlement of its tier or an import route; every job's inputs close the same way
//   - 30 game days are stable: stock stays bounded (no infinite growth), no sold good runs out, the last ten days are flat
//   - a player who buys a good out makes the price climb and the jobs bring it back; a player who sells a good to a shop makes it cheaper
//   - catching up a long absence arithmetically gives the numbers of stepping hour by hour
//   - cost per update is measured
// Run: node tests/economy.mjs        (exit code 1 on a failure)
import {KINDS} from "../src/game/shops/kinds.js";
import {ITEM} from "../src/game/items.js";
import {JOBS, buildRoster, startState, stepState, advance, moodOf, take, throttle, goodsOfKind, describeKind, describeJob, IMPORT_MARKUP, TARGET_DAYS} from "../src/game/shops/chain.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const DAY = 24, SIM_DAYS = 30, WARM_DAYS = 3, FLAT_DAYS = 10, FLAT_TOLERANCE = 0.25, GROWTH_LIMIT = 2;
const TIERS = [1, 2, 3, 4];
const kindsOf = tier => KINDS.filter(k => k.tier <= tier).map(k => k.key);

// ---------- the graph is well formed ----------
{
  const bad = [];
  for (const j of JOBS) for (const i of [...Object.keys(j.makes), ...Object.keys(j.needs)]) if (ITEM[i] === undefined) bad.push(`${j.key}:${i}`);
  check(!bad.length, "every item a job makes or needs exists", bad.join(" "));
  const order = new Map(JOBS.map((j, n) => [j.key, n]));
  const late = [];
  for (const j of JOBS) for (const need of Object.keys(j.needs)) {
    const maker = JOBS.find(m => m.makes[need] !== undefined);
    if (maker && order.get(maker.key) > order.get(j.key)) late.push(`${j.key} needs ${need} from ${maker.key}`);
  }
  check(!late.length, "jobs are listed after the jobs that feed them", late.join("; "));
}

// ---------- closure: every shop good has a producer or an import route ----------
for (const tier of TIERS) {
  const keys = kindsOf(tier), roster = buildRoster(keys, tier);
  const unsupplied = [];
  for (const k of keys) for (const item of goodsOfKind(k).sold) if (!roster.maker.has(item) && !roster.imports.includes(item)) unsupplied.push(`${k}:${item}`);
  const needsOpen = [];
  for (const j of roster.jobs) for (const n of Object.keys(j.needs)) if (!roster.maker.has(n) && !roster.imports.includes(n)) needsOpen.push(`${j.key}:${n}`);
  const sold = new Set(keys.flatMap(k => goodsOfKind(k).sold));
  const share = roster.imports.filter(i => sold.has(i)).length / sold.size;
  check(!unsupplied.length && !needsOpen.length, `tier ${tier}: every shop good and every job input has a maker or an import route`, `${keys.length} kinds, ${roster.jobs.length} jobs, ${sold.size} goods, ${roster.imports.length} imported (${Math.round(share * 100)}% of the sold goods), ${[unsupplied, needsOpen].flat().join(" ")}`);
  check(roster.jobs.every(j => j.tier <= tier), `tier ${tier}: no job above the settlement's tier`);
}
{
  const hamlet = buildRoster(["bakery"], 1), city = buildRoster(kindsOf(4), 4);
  check(hamlet.jobs.some(j => j.key === "farmer") && hamlet.jobs.some(j => j.key === "baker"), "a hamlet bakery gets its farmer and baker");
  check(city.jobs.some(j => j.key === "bookbinder") && city.imports.includes("loose_page"), "a city has a bookbinder, and the Ages pages come in by caravan");
  check(buildRoster(["spaceoutfit"], 3).imports.includes("diving_helm") && buildRoster(["spaceoutfit"], 4).maker.get("diving_helm").key === "astronaut", "orbital goods are imported below a city and made by astronauts in one");
}

// ---------- 30 days: bounded, nothing runs out, flat at the end ----------
for (const tier of TIERS) {
  const roster = buildRoster(kindsOf(tier), tier), state = startState(roster, 0), soldGoods = [...new Set(kindsOf(tier).flatMap(k => goodsOfKind(k).sold))];
  let low = Infinity, lowItem = "", high = 0, highItem = "";
  const lastTen = [];
  for (let h = 1; h <= SIM_DAYS * DAY; h++) {
    advance(state, roster, h);
    const day = h / DAY;
    for (const i of soldGoods) {
      const k = state.stock[i] / roster.target[i];
      if (day >= WARM_DAYS && k < low) { low = k; lowItem = i; }
      if (k > high) { high = k; highItem = i; }
    }
    if (h % DAY === 0 && day > SIM_DAYS - FLAT_DAYS) lastTen.push(soldGoods.map(i => state.stock[i] / roster.target[i]));
  }
  check(low > 0.05, `tier ${tier}: no sold good runs out in 30 days`, `lowest ${low.toFixed(2)} of target (${lowItem})`);
  check(high < GROWTH_LIMIT, `tier ${tier}: stock stays bounded`, `highest ${high.toFixed(2)} of target (${highItem})`);
  let drift = 0;
  for (let n = 0; n < soldGoods.length; n++) { const col = lastTen.map(r => r[n]); drift = Math.max(drift, (Math.max(...col) - Math.min(...col))); }
  check(drift < FLAT_TOLERANCE, `tier ${tier}: the last ten days are flat`, `widest swing ${drift.toFixed(3)} of target`);
}

// ---------- the player moves prices, the jobs bring them back ----------
{
  const roster = buildRoster(["bakery", "grocer"], 2), state = startState(roster, 0);
  advance(state, roster, 24 * 5);
  const before = moodOf(state, roster, "bread"), all = Math.floor(state.stock.bread);
  check(take(state, "bread", all), "the player can buy all the bread");
  check(!take(state, "bread", 1), "a sold out good cannot be bought (take refuses, stock stays)", `${state.stock.bread.toFixed(2)} left`);
  const empty = moodOf(state, roster, "bread");
  check(empty > before && empty > 1.2, "an empty shelf asks more than a full one", `${before.toFixed(2)} -> ${empty.toFixed(2)}`);
  let back = -1;
  for (let h = 1; h <= 24 * 10 && back < 0; h++) { advance(state, roster, 24 * 5 + h); if (state.stock.bread >= roster.target.bread * 0.7) back = h; }
  check(back > 0 && back <= 24 * 4, "the bakers bring the bread back within four days", `${(back / 24).toFixed(1)} days`);
  state.stock.bread = roster.target.bread * 3;
  check(moodOf(state, roster, "bread") < 1, "a glut makes bread cheaper", moodOf(state, roster, "bread").toFixed(2));
  advance(state, roster, 24 * 5 + 24 * 20);
  check(state.stock.bread < roster.target.bread * 1.5, "the glut is eaten away by the folk", (state.stock.bread / roster.target.bread).toFixed(2));
  const imp = buildRoster(["curio"], 3), st2 = startState(imp, 0), item = imp.imports[0];
  check(moodOf(st2, imp, item) >= IMPORT_MARKUP * 0.85 && moodOf(st2, imp, item) >= 1 / 1.0001 * IMPORT_MARKUP * 0.85, "an imported good costs more than a made one", `${item} x${moodOf(st2, imp, item).toFixed(2)}`);
}

// ---------- catching up arithmetically equals stepping ----------
{
  const roster = buildRoster(kindsOf(3), 3), a = startState(roster, 0), b = startState(roster, 0);
  for (const s of [a, b]) for (const i of roster.items) s.stock[i] *= 0.3;
  for (let h = 1; h <= 24 * 20; h++) advance(a, roster, h);
  const steps = advance(b, roster, 24 * 20);
  let worst = 0, worstItem = "";
  for (const i of roster.items) { const d = Math.abs(a.stock[i] - b.stock[i]) / roster.target[i]; if (d > worst) { worst = d; worstItem = i; } }
  check(steps === 20 * 6 && worst < 0.3, "a 20 day absence stepped a day at a time lands near the hourly run", `${steps} steps, widest gap ${worst.toFixed(2)} of target (${worstItem})`);
  const far = startState(roster, 0);
  const longSteps = advance(far, roster, 24 * 400);
  check(longSteps <= 30 * 6, "a 400 day absence takes at most 30 days of steps (the numbers settle before that)", String(longSteps));
}

// ---------- cost per update ----------
for (const tier of [1, 3, 4]) {
  const roster = buildRoster(kindsOf(tier), tier), state = startState(roster, 0), N = 5000;
  const t0 = performance.now();
  for (let n = 0; n < N; n++) stepState(state, roster, 1 / DAY);
  const per = (performance.now() - t0) / N;
  console.log(`     cost: tier ${tier}, ${roster.jobs.length} jobs, ${roster.items.length} goods: ${(per * 1000).toFixed(1)} us per hourly update`);
  check(per < 1, `tier ${tier}: an hourly update takes under a millisecond`, `${per.toFixed(4)} ms`);
}

// ---------- words ----------
{
  const roster = buildRoster(kindsOf(4), 4);
  const lines = KINDS.map(k => describeKind(roster, k.key));
  check(lines.every(l => l.length > 0), "every shop kind has a line about who stocks it", lines.filter(l => !l).length ? "some are empty" : "");
  check(JOBS.every(j => describeJob(j).length > 0), "every job has a line about what it makes and needs");
  check(throttle(0, 10) === 1 && throttle(20, 10) === 0, "producers run flat out on empty shelves and stop on full ones");
  check(TARGET_DAYS > 0, "target is a number of days of use");
}

console.log(failures ? `\n${failures} economy check(s) FAILED` : "\nall economy checks passed");
process.exit(failures ? 1 : 0);
