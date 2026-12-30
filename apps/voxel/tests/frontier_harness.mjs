// Frontier harness tests: harness/metrics.js (hand-made series with known answers) and harness/sweep.js (runSeed, hard fails, criteria, parallel workers)
// against the toy iterations in tests/frontier/toy_iteration.mjs. Run: node tests/frontier_harness.mjs   Exit code 1 on a failure. Takes a few seconds.
import {fileURLToPath} from "node:url";
import * as M from "../src/game/frontier/harness/metrics.js";
import {runSeed, runSweep, evaluate, formatTable, hardFails, badNumbers, summarizeSeed, compare, KILL_CRITERIA, STAT_CRITERIA} from "../src/game/frontier/harness/sweep.js";
import * as toy from "./frontier/toy_iteration.mjs";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const near = (a, b, eps = 1e-9) => typeof a === "number" && Math.abs(a - b) <= eps;
const TOY_MODULE = fileURLToPath(new URL("./frontier/toy_iteration.mjs", import.meta.url));
const YEARS = 40;

/** Minimal snapshot for hand-made series. */
const snap = (year, towns, extra = {}) => ({day: year * 100, daysPerYear: 100, towns, edges: [], people: {alive: 0, deaths: 0, starved: 0}, ...extra});
const town = (id, o = {}) => ({id, pop: 10, jobs: {a: 5, b: 5}, price: {}, treasury: 0, ...o});

// ---- generic helpers
check(near(M.gini([0, 0, 0, 10]), 0.75) && M.gini([1, 1, 1, 1]) === 0 && M.gini([]) === null, "gini");
check(near(M.shannonBits([5, 5]), 1) && M.shannonBits([10, 0, 0]) === 0 && M.shannonBits([0, 0]) === null, "shannonBits");
check(near(M.jsDivergence([1, 0], [0, 1]), 1) && near(M.jsDivergence([3, 1], [3, 1]), 0), "jsDivergence bounds 0..1");
check(near(M.percentile([1, 2, 3, 4, 5], 0.5), 3) && near(M.percentile([10, 20], 0.25), 12.5) && M.median([5, null, 1, 3]) === 3, "percentile/median");
check(near(M.autocorrelation([1, -1, 1, -1, 1, -1], 2), 4 / 6) && M.autocorrelation([2, 2, 2], 1) === null, "autocorrelation");
check(near(M.concentration([10, 0, 0]), 1) && near(M.concentration([5, 5]), 0) && M.concentration([0, 0]) === null, "concentration");
check(near(M.rollingCv([5, 15, 5, 15, 5], 5), M.stdev([5, 15, 5, 15, 5]) / 9) && M.rollingCv([1, 2], 5) === null, "rollingCv");

// ---- populationStats
{
  const s = [snap(0, [town(0, {pop: 10}), town(1, {pop: 10})]), snap(1, [town(0, {pop: 5}), town(1, {pop: 40})]), snap(2, [town(0, {pop: 0}), town(1, {pop: 30})])];
  const p = M.populationStats(s);
  check(near(p.worldRatios[1], 2.25) && near(p.worldRatioMax, 2.25) && near(p.worldRatioMin, 1), "world ratio min/max");
  check(near(p.towns[0].min, 0) && near(p.towns[1].max, 4), "per-town min/max ratio");
  check(p.extinctEver.join() === "0" && p.extinctAtEnd.join() === "0" && p.worldZeroYears === 0, "extinct towns");
  check(near(p.worldRatioInBand, 1), "world ratio in band");
  const gone = M.populationStats([snap(0, [town(0, {pop: 10})]), snap(1, [town(0, {pop: 0})])]);
  check(gone.worldZeroYears === 1 && gone.worldRatioInBand === 0, "world extinction counted");
  let threw = false;
  try { M.populationStats([snap(0, [town(0, {pop: 0})])]); } catch { threw = true; }
  check(threw, "populationStats throws on empty world at year 0");
}

// ---- deathStats
{
  const years = Array.from({length: 21}, (_, y) => snap(y, [town(0)], {people: {alive: 100, deaths: 10 * y, starved: y < 10 ? 10 * y : 100 + 2 * (y - 10)}}));
  const d = M.deathStats(years);
  check(near(d.starvationShareAfterSettle, 0.2) && d.deathsAfterSettle === 100, "starvation share after year 10 (20 of 100)");
  check(near(d.deathsPerPersonYear, 200 / 2000), "deaths per person-year");
  check(M.deathStats(years.slice(0, 5)).starvationShareAfterSettle === null, "short series: null share");
}

// ---- prices and oscillation
const priceSeries = fn => Array.from({length: 60}, (_, y) => snap(y, [town(0, {price: {grain: fn(y)}})]));
{
  const cyc = M.priceStats(priceSeries(y => 10 + 7 * Math.sin((2 * Math.PI * y) / 4 + 0.3)));
  const t = cyc.goods.grain.towns[0];
  check(t.limitCycle && cyc.anyLimitCycle && t.peakLag % 4 === 0 && t.peak > 0.5, "4-year price cycle flagged as limit cycle (peak " + t.peak?.toFixed(2) + " lag " + t.peakLag + ")");
  check(t.minShort < -0.5, "cycle has strongly negative short-lag autocorrelation (" + t.minShort?.toFixed(2) + ")");
  const flat = M.priceStats(priceSeries(y => 10 + ((y * 7919) % 13) * 0.02));
  check(!flat.anyLimitCycle && flat.cvMedian < 0.05, "stable noisy price: no limit cycle, tiny CV");
  const wander = M.priceStats(priceSeries(y => 10 + 0.3 * y));
  check(!wander.anyLimitCycle, "linear trend is not a limit cycle");
  const lowAmp = M.priceStats(priceSeries(y => 10 + 0.5 * Math.sin((2 * Math.PI * y) / 4)));
  check(lowAmp.goods.grain.towns[0].peak > 0.5 && !lowAmp.anyLimitCycle, "small-amplitude cycle: peak high but CV gate keeps flag off");
}

// ---- wealth, money
{
  const s0 = snap(0, [town(0, {treasury: 100, wealth: 400}), town(1, {treasury: 100, wealth: 100})], {money: 1000, people: {alive: 4, coins: [1, 1, 1, 1]}});
  const s1 = snap(1, [town(0, {treasury: 100, wealth: 400}), town(1, {treasury: 100, wealth: 100})], {money: 1000, people: {alive: 2, coins: [0, 0, 0, 10]}});
  const w = M.wealthStats([s0, s1]);
  check(near(w.giniEnd, 0.75) && near(w.giniByYear[0], 0) && near(w.topTownWealthShare, 0.8) && near(w.treasuryShare, 0.2), "wealthStats: gini, top-town share, treasury share");
  { // wealthSplit: 4 adults (coin 0, 0, 0, 10: the pair 0+0 is a couple with 0 coin) and a child with 10; households {a,b,c}=0, {d,child}=20
    const R = (id, age, coin, partner = null) => ({id, age, coin, partner}), res = [R(0, 30, 0, 1), R(1, 30, 0, 0), R(2, 40, 0), R(3, 50, 10), R(4, 5, 10)];
    const split = M.wealthSplit({towns: [{residents: res, households: [{members: [0, 1, 2]}, {members: [3, 4]}]}]});
    check(near(split.giniAdultEnd, 0.75) && near(split.giniHouseholdEnd, 0.5) && near(split.zeroAdultShare, 0.75) && near(split.zeroCoupleShare, 1), "wealthSplit: adult Gini, household Gini (child's coin goes to its household), zero shares");
    check(M.wealthSplit({towns: [{}]}).giniHouseholdEnd === null, "wealthSplit: absent residents give null");
  }
  check(M.wealthStats([snap(0, [town(0)])]).giniEnd === null && M.wealthStats([snap(0, [town(0)])]).topTownWealthShare === null, "wealthStats: absent fields give null");
  const d = M.moneyDrift([s0, {...s1, money: 990}]);
  check(d.maxAbsChange === 10 && near(d.perCapita[0], 250) && near(d.perCapitaDrift, 990 / 2 / 250 - 1), "moneyDrift");
  check(M.moneyDrift([snap(0, [town(0)])]) === null, "moneyDrift null without money");
}

// ---- specialization
{
  const spec = M.specialization([snap(0, [town(0, {jobs: {farmer: 10, miner: 0}}), town(1, {jobs: {farmer: 0, miner: 10}}), town(2, {jobs: {farmer: 5, miner: 5}})])]);
  check(near(spec.byTown[0][0], 1) && near(spec.byTown[2][0], 0), "specialization index 1 for one-job town, 0 for uniform");
  check(spec.dominantEnd[0] === "farmer" && spec.dominantEnd[1] === "miner" && spec.distinctDominant === 2, "dominant jobs and distinct count");
  check(near(spec.jsMeanEnd, (1 + M.jsDivergence([10, 0], [5, 5]) * 2) / 3), "mean pairwise JS divergence");
}

// ---- monopoly
{
  const a = snap(0, [town(0, {produced: {grain: 0}}), town(1, {produced: {grain: 0}})]), b = snap(1, [town(0, {produced: {grain: 90}}), town(1, {produced: {grain: 10}})]);
  const m = M.monopoly([a, b]);
  check(near(m.goods.grain.maxShare, 0.9) && near(m.goods.grain.gini, 0.4) && near(m.maxShare, 0.9), "monopoly share and gini");
  check(M.monopoly([snap(0, [town(0)])]) === null, "monopoly null without produced");
}

// ---- trade
{
  const edges = (y, traffic1, traffic2) => [{id: 0, a: 0, b: 1, progress: Math.min(1, y / 10), traffic: traffic1}, {id: 1, a: 1, b: 2, progress: y > 5 ? 1 : 0, traffic: traffic2}];
  const series = Array.from({length: 40}, (_, y) => snap(y, [town(0), town(1), town(2)], {edges: edges(y, 10 * y, 0)}));
  const t = M.trade(series);
  check(t.trafficPerYear.length === 39 && t.trafficPerYear[5] === 10 && near(t.progressEnd, 1), "trade: traffic per year and progress");
  check(t.isolatedTowns.join() === "2", "trade: town 2 (edge never carried goods after year 30) is isolated");
  check(M.trade(series.slice(0, 20)).isolatedTowns === null, "trade: isolation null before year 30");
}

// ---- events
{
  const series = Array.from({length: 11}, (_, y) => snap(y, [town(0), town(1)], {people: {alive: 10, deaths: 0, starved: 0}}));
  const events = [
    ...[0, 1, 2, 3].map(y => ({day: y * 100 + 5, kind: "hazard", town: 0, actors: [], cause: -1, text: ""})),
    {day: 700, kind: "born", town: 0, actors: [], cause: -1, text: ""}, {day: 800, kind: "job_change", town: 1, actors: [], cause: -1, text: ""},
    {day: 900, kind: "festival", town: -1, actors: [], cause: -1, text: ""},
  ];
  const e = M.eventStats(events, series);
  check(near(e.notablePerTownPer5Years, (4 / (2 * 10)) * 5) && e.kinds.born === 1 && e.kinds.hazard === 4, "event rate and kind histogram");
  check(M.NON_NOTABLE_KINDS.includes("born") && !M.NON_NOTABLE_KINDS.includes("hazard"), "NON_NOTABLE_KINDS constant");
  check(near(e.fanoByTown[0], 0.6) &&e.fanoByTown[1] === null, "Fano factor per town (null for a quiet town)");
  check(near(e.jobSwitchesPerPersonYear, 1 / 100), "job switches per person-year");
}

// ---- goods trades (pre-registered P3 kill metric)
{
  const kinds = {farmer: "food", miner: "goods", smith: "goods", sawyer: "goods", guard: "service"};
  const y = (towns) => snap(0, towns, {jobKinds: kinds});
  const series = [y([
    town(0, {pop: 30, jobs: {farmer: 20, miner: 6, smith: 2}}),      // trade: miner (6 of 8)
    town(1, {pop: 30, jobs: {farmer: 20, smith: 3, sawyer: 3}}),      // 6 goods workers, top 3 of 6 = half: trade sawyer (first alphabetically)
    town(2, {pop: 30, jobs: {farmer: 20, miner: 2, smith: 1, sawyer: 1}}), // only 4 goods workers: no trade
    town(3, {pop: 30, jobs: {farmer: 10, miner: 9, guard: 9}}),        // trade: miner (service jobs ignored)
    town(4, {pop: 0, jobs: {}}),                                        // dead town: not counted
  ])];
  const g = M.goodsTrades(series);
  check(near(g.townsWithTrade, 3 / 4) && g.tradesEnd[0] === "miner" && g.tradesEnd[1] === "sawyer" && g.tradesEnd[2] === null, "goodsTrades: trade = majority of 5+ goods workers; dead towns skipped");
  check(near(g.variety, 2 / 3), "goodsTrades: variety = distinct trades / min(goods jobs, trade towns)");
  check(M.goodsTrades([snap(0, [town(0)])]) === null, "goodsTrades: null without jobKinds");
}

// ---- non-stationarity and seed divergence
{
  const frozen = Array.from({length: 25}, (_, y) => snap(y, [town(0)]));
  check(near(M.nonStationarity(frozen).mean, 0), "non-stationarity of a frozen world is 0");
  const drift = Array.from({length: 25}, (_, y) => snap(y, [town(0, {jobs: {a: 25 - y, b: y}})]));
  check(near(M.nonStationarity(drift).mean, 2 * 10 / 25), "non-stationarity of a drifting world (L1 over 10 years)");
  check(M.nonStationarity(frozen.slice(0, 5)).mean === null, "non-stationarity null for short series");
  const A = snap(0, [town(0, {jobs: {a: 10, b: 0}, price: {g: 10}}), town(1, {jobs: {a: 0, b: 10}, price: {g: 10}})]);
  const Aswapped = snap(0, [A.towns[1], A.towns[0]].map((t, i) => ({...t, id: i})));
  const B = snap(0, [town(0, {jobs: {a: 10, b: 0}, price: {g: 30}}), town(1, {jobs: {a: 10, b: 0}, price: {g: 30}})]);
  check(near(M.seedDivergence([A, Aswapped]).meanPairwise, 0) && M.seedDivergence([A, B]).meanPairwise > 0.1 && M.seedDivergence([A]) === null, "seedDivergence: town order ignored, different worlds differ");
}

// ---- sweep helpers
check(compare("in", 0.5, [0.25, 0.75]) && !compare(">=", null, 0) && !compare("<", NaN, 1), "compare");
{
  const bad = badNumbers({towns: [{pop: -1, x: -5, price: {g: NaN}}, {pop: undefined}], ok: 3});
  check(bad.map(b => b.path).sort().join() === "towns[].pop,towns[].price.g" , "badNumbers finds negative/NaN/undefined once per path, allows negative x");
}

// ---- toy iterations through runSeed
const sim = name => runSeed(toy[name], "t1", {years: YEARS});
{
  const r = sim("stable"), again = sim("stable"), other = runSeed(toy.stable, "t2", {years: YEARS});
  check(r.series.length === YEARS + 1 && r.hash === again.hash && r.hash !== other.hash && r.events.length > 0, "runSeed: series length, deterministic hash, seeds differ");
  check(hardFails(r.series).length === 0, "stable toy has no hard fails");
  const {scalars} = summarizeSeed(r.series, r.events);
  check(scalars.extinctEver === 0 && scalars.anyLimitCycle === 0 && scalars.distinctDominant === 3 && scalars.specializationMean >= 0.4 && scalars.townsWithTrade === 1 && scalars.tradeVariety === 1, "stable toy scalars (no extinction, no cycle, 3 dominant jobs, every town has a trade)");
  check(scalars.giniEnd >= 0.25 && scalars.giniEnd <= 0.75 && scalars.moneyMaxAbsChange === 0 && scalars.notablePer5Years >= 1 && scalars.fano > 1, "stable toy: gini, money constant, events bursty");
}
check(summarizeSeed(sim("cycle").series, []).scalars.anyLimitCycle === 1, "cycle toy: limit-cycle flag fires");
check(summarizeSeed(sim("extinct").series, []).scalars.extinctEver === 1, "extinct toy: extinct town detected");
check(hardFails(sim("nan").series).some(f => f.includes("price.grain")), "nan toy: NaN price is a hard fail");
check(hardFails(sim("leaky").series).some(f => f.includes("money changed")), "leaky toy: money leak is a hard fail");

// ---- sweeps over workers
const sweepOf = (name, seeds = 8, workers = 4) => runSweep("toy", {seeds, years: YEARS, options: {towns: 3}, workers, iterationModule: TOY_MODULE, iterationExport: name});
const stable = await sweepOf("stable");
check(stable.seeds.length === 8 && stable.workers === 4 && stable.seeds.map(s => s.seed).join() === "s0,s1,s2,s3,s4,s5,s6,s7", "sweep: 8 seeds across 4 workers, in seed order");
check(new Set(stable.seeds.map(s => s.hash)).size === 8 && stable.failures.length === 0, "sweep: distinct hashes, no failures");
check(stable.divergence?.meanPairwise > 0 || stable.divergence?.meanPairwise === 0, "sweep reports seed divergence");
const serial = await sweepOf("stable", 8, 1);
check(serial.seeds.every((s, i) => s.hash === stable.seeds[i].hash), "sweep: 1 worker and 4 workers give identical hashes");

const verdict = evaluate(stable), row = name => verdict.rows.find(r => r.name === name);
check(!verdict.killFailed, "stable toy passes all kill criteria" + (verdict.killFailed ? ": " + verdict.rows.filter(r => r.kill && !r.pass).map(r => r.name + "=" + r.value).join(", ") : ""));
check(verdict.rows.length === KILL_CRITERIA.length + STAT_CRITERIA.length && verdict.rows.every(r => r.why.length > 10), "every criterion has a why");
check(row("throughput").pass, "stable toy is fast enough (throughput " + row("throughput").value?.toFixed(0) + ")");
check(formatTable(verdict.rows).split("\n").length === verdict.rows.length + 2 && formatTable(verdict.rows).includes("| PASS |"), "formatTable: header + rule + one line per row");

const cycleVerdict = evaluate(await sweepOf("cycle")), extinctVerdict = evaluate(await sweepOf("extinct"));
check(cycleVerdict.killFailed && !cycleVerdict.rows.find(r => r.name === "limit cycles").pass, "cycle sweep fails the limit-cycle kill criterion");
check(extinctVerdict.killFailed && !extinctVerdict.rows.find(r => r.name === "extinction").pass, "extinct sweep fails the extinction kill criterion");

const nanSweep = await sweepOf("nan", 4, 2);
check(nanSweep.failures.length === 4 && evaluate(nanSweep).killFailed && !evaluate(nanSweep).rows[0].pass, "nan sweep lists failures and fails the hard-fail criterion");
const throwSweep = await sweepOf("throws", 4, 2);
check(throwSweep.seeds.every(s => s.error && s.error.includes("year 3")) && throwSweep.failures.length === 4 && evaluate(throwSweep).killFailed, "thrown errors are recorded per seed, not hidden, and fail the verdict");

let importFailed = false;
try { await runSweep("toy", {seeds: 2, years: 3, workers: 2, iterationModule: TOY_MODULE, iterationExport: "nope"}); } catch { importFailed = true; }
check(importFailed, "a worker that cannot load the iteration rejects the sweep loudly");

// walking and output measures (v8 walkCredit runs)
{
  const {producedScalars, walkScalars} = await import("../src/game/frontier/harness/sweep.js");
  const series = [{towns: [{produced: {grain: 0}}], people: {alive: 10}}, {towns: [{produced: {grain: 50}}, {produced: {grain: 10}}], people: {alive: 10}}];
  check(JSON.stringify(producedScalars(series)) === '{"populationEnd":10,"producedPerPersonYear_grain":6}' && producedScalars([{towns: [{}], people: {alive: 1}}, {towns: [{}], people: {alive: 1}}]) === null, "producedScalars: what the towns made per person-year, null without produced");
  const walked = walkScalars([{towns: [{walked: {hoursLost: 6, personMonths: 12}}, {}]}], {seconds: 7200, blocks: 8000, personMonths: 12});
  check(Math.abs(walked.walkHoursPerPersonMonth - 1 / 6) < 1e-12 && Math.abs(walked.walkBlocksPerPersonMonth - 8000 / 12) < 1e-9 && walked.walkWorkHoursLostPerPersonMonth === 0.5 && walkScalars([{towns: []}], null) === null, "walkScalars: hours walked a person-month from the world layer, hours of work lost from the sim, null without a world layer");
}

console.log(failed ? "\n" + failed + " FAILED" : "\nall passed");
process.exit(failed ? 1 : 0);
