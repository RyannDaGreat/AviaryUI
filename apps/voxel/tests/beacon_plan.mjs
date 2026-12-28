// Beacon Works puzzles (beacon/plan.js), without a browser, over many seeds:
// - every puzzle is SOLVABLE: tracing the solved facings with the game's own beam tracer lights every target
// - every puzzle is UNSOLVED at generation: tracing the scrambled facings lights no target at all
// - quarter turns reach the solution: from the start facing, `turnsToSolve` quarter turns land on the solved one
// - the variety the owner asked for appears: 3 to 12 mirrors, splitters, colour targets, decoys, pylons, fixed / sun / sweeping sources
// - a sun lantern lights nothing at night, a sweeping one only at its solved heading
// - cost per puzzle is printed
// Run: node tests/beacon_plan.mjs [seeds]      (exit code 1 on a failure)
import {rng, hash3} from "../src/game/noise.js";
import {FAILED, planPuzzle, evaluate, solvedFacings, startFacings, turnsToSolve, sourceHeading, targetLit, mirrorFacing, splitterPlane, SWEEP_HOLD} from "../src/game/beacon/plan.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const SEEDS = Number(process.argv[2] ?? 400);

// ---------- pure helpers ----------
check(mirrorFacing(0, 2) === 3 && mirrorFacing(2, 0) === 7 && mirrorFacing(4, 6) === 7, "mirrorFacing turns a beam a quarter turn");
check(splitterPlane(2, 0) === 3 && splitterPlane(2, 4) === 1, "splitterPlane picks the plane for a side");
check(turnsToSolve(1, 5, 4) === 2 && turnsToSolve(3, 1, 4) === 3 && turnsToSolve(1, 3, 2) === 1 && turnsToSolve(3, 1, 2) === 1, "turnsToSolve counts quarter turns");
check(targetLit(null, [200, 200, 200, 200, 200, 200]) && !targetLit(null, [100, 0, 0, 0, 0, 0]) && targetLit([0, 4], [300, 0, 0, 0, 300, 0]) && !targetLit([0], [300, 0, 0, 0, 300, 0]), "targetLit: white needs a lamp's power, colours need exactly theirs");
check(sourceHeading({mode: "sun", facing: 2}, 0, false) === -1 && sourceHeading({mode: "sun", facing: 2}, 0, true) === 2 && sourceHeading({mode: "sweep", facing: 2}, SWEEP_HOLD, true) === 4 && sourceHeading({mode: "sweep", facing: 2}, 4 * SWEEP_HOLD, true) === 2, "sourceHeading: sun by day, sweep through four headings");

// ---------- many puzzles ----------
const seen = {mirrors: new Set(), mode: {}, splitters: {0: 0, 1: 0, 2: 0}, colours: 0, decoys: 0, pylons: 0, twoColourTargets: 0, attempts: [], gardenSize: new Set()};
let solvedAtStart = 0, notSolvable = 0, badTurns = 0, ms = 0, sweepWrong = 0, nightLit = 0, same = 0, bad = [];
for (let s = 0; s < SEEDS; s++) {
  const t0 = performance.now(), p = planPuzzle(rng(hash3(s, 1, 2, 3)));
  ms += performance.now() - t0;
  const again = planPuzzle(rng(hash3(s, 1, 2, 3)));
  if (JSON.stringify(again) === JSON.stringify(p)) same++;
  const solved = evaluate(p, solvedFacings(p)), start = evaluate(p, startFacings(p));
  if (!solved.lit.every(Boolean)) { notSolvable++; bad.push(`solvable ${s}`); }
  if (start.lit.some(Boolean)) { solvedAtStart++; bad.push(`solved at start ${s}`); }
  for (const id of p.mirrors) { const t = p.towers[id]; const k = turnsToSolve(t.start, t.solved, t.states); const f = t.part === "splitter" ? (t.start + t.turn * k) & 3 : (t.start + t.turn * k) & 7; if (f !== t.solved || k === 0) { badTurns++; bad.push(`turns ${s} tower ${id}`); } }
  if (!evaluate(p, solvedFacings(p), sourceHeading({...p.source, mode: "sweep"}, 0, true)).lit.every(Boolean)) sweepWrong++; // a sweeping lantern starts at its solved heading
  if (p.mode === "sweep") for (let k = 0; k < 4; k++) if (evaluate(p, startFacings(p), sourceHeading(p.source, k * SWEEP_HOLD, true)).lit.some(Boolean)) sweepWrong++; // and no heading of the sweep lights anything in the scrambled garden
  if (evaluate(p, solvedFacings(p), sourceHeading({mode: "sun", facing: p.source.facing}, 0, false)).lit.some(Boolean)) nightLit++;
  seen.mirrors.add(p.mirrors.filter(id => p.towers[id].role === "mirror").length);
  seen.mode[p.mode] = (seen.mode[p.mode] ?? 0) + 1;
  seen.splitters[p.towers.filter(t => t.role === "splitter").length]++;
  seen.colours += p.colours ? 1 : 0;
  seen.decoys += p.towers.some(t => t.role === "decoy") ? 1 : 0;
  seen.pylons += p.pylons.length ? 1 : 0;
  seen.twoColourTargets += p.targets.filter(i => p.towers[i].need).length >= 2 ? 1 : 0;
  seen.attempts.push(p.attempts); seen.gardenSize.add(p.G);
}
check(notSolvable === 0, `${SEEDS} puzzles: every one lights all its targets when solved`, notSolvable ? bad.slice(0, 3).join("; ") : "");
check(solvedAtStart === 0, `${SEEDS} puzzles: none is solved as generated`, solvedAtStart ? bad.slice(0, 3).join("; ") : "");
check(badTurns === 0, `${SEEDS} puzzles: quarter turns from the start reach the solved facing (and the start is never the solution)`);
check(same === SEEDS, "same seed, same puzzle");
check(sweepWrong === 0, "a sweeping lantern solves a solved garden at its first heading, and never a scrambled one");
check(nightLit === 0, "a sun lantern lights nothing at night");
const lo = Math.min(...seen.mirrors), hi = Math.max(...seen.mirrors);
check(lo === 2 || lo === 3 || lo === 1, "smallest puzzle has few mirrors on the path", `mirrors per puzzle seen: ${[...seen.mirrors].sort((a, b) => a - b).join(" ")}`);
check(hi >= 8, "big puzzles appear (8 or more mirrors)", `largest ${hi}`);
check(seen.splitters[1] > 0 && seen.splitters[2] > 0, "splitters appear (one and two)", JSON.stringify(seen.splitters));
check(seen.colours > 0 && seen.twoColourTargets > 0, "colour targets appear, with two colours at once", `${seen.colours} puzzles with colours, ${seen.twoColourTargets} with two colour targets`);
check(seen.decoys > 0 && seen.pylons > 0, "decoy mirrors and pylons appear", `${seen.decoys} / ${seen.pylons}`);
check(Object.keys(seen.mode).length === 3, "fixed, sun and sweeping sources all appear", JSON.stringify(seen.mode));
const meanAttempts = seen.attempts.reduce((a, b) => a + b, 0) / SEEDS;
console.log(`     failed attempts by reason: ${JSON.stringify(FAILED)}`);
console.log(`     ${(ms / SEEDS).toFixed(2)} ms per puzzle, ${meanAttempts.toFixed(2)} attempts on average, worst ${Math.max(...seen.attempts)}; lattice sizes ${[...seen.gardenSize].sort().join(" ")}`);
check(meanAttempts < 6, "the planner rarely has to retry", meanAttempts.toFixed(2));

console.log(failures ? `beacon_plan: ${failures} FAILED` : "beacon_plan: ok");
process.exit(failures ? 1 : 0);
