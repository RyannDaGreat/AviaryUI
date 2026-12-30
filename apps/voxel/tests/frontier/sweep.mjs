// Frontier seed sweep CLI: runs an iteration over many seeds in parallel workers, prints the verdict table, writes <out>/<label>.json and <label>.md.
// Run: node tests/frontier/sweep.mjs [--iteration v1] [--seeds 40] [--prefix s] [--years 100] [--towns 5] [--workers N] [--out dir] [--label name] [--walk synthetic|day]
//        [--iteration-module path --iteration-export name]   (test iterations, e.g. tests/frontier/toy_iteration.mjs --iteration-export stable)
// Exit code 1 if any kill criterion fails. Default out: <dump root>/agents/.scratchpad/frontier295/sweeps.
import {mkdirSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {runSweep, evaluate, formatTable, scalarPercentiles} from "../../src/game/frontier/harness/sweep.js";

/** The dump root is four levels above apps/voxel/tests/frontier. (This measurement tool lives here, not in tests/*.mjs, so scripts/test.sh --all does not run it: it exits 1 on a kill criterion by design.) */
const DUMP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const DEFAULT_OUT = join(DUMP_ROOT, "agents", ".scratchpad", "frontier295", "sweeps");
const NUMERIC_FLAGS = new Set(["seeds", "years", "towns", "workers"]);

/**
 * Pure function. Parses `--name value` pairs into an object (names kept as written, dashes turned to camelCase; numeric flags become numbers). Throws on a stray or valueless token.
 *
 * @param {string[]} argv
 * @returns {object}
 * @example parseFlags(["--seeds", "8", "--iteration-module", "t.mjs"]) // {seeds: 8, iterationModule: "t.mjs"}
 */
function parseFlags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i], value = argv[i + 1];
    if (!flag.startsWith("--") || value === undefined) throw new Error("bad argument near " + flag + " (expected --name value)");
    const name = flag.slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase());
    out[name] = NUMERIC_FLAGS.has(name) ? Number(value) : value;
    if (NUMERIC_FLAGS.has(name) && !Number.isFinite(out[name])) throw new Error(flag + " needs a number, got " + value);
  }
  return out;
}

/** Pure function. Markdown table of per-metric percentiles (rows = scalars). */
const percentileTable = pct => {
  const cols = ["min", "p5", "p25", "median", "p75", "p95", "max"], f = v => (v === null ? "n/a" : Number(v.toPrecision(4)));
  return ["| metric | " + cols.join(" | ") + " |", "|---|" + cols.map(() => "---").join("|") + "|",
    ...Object.entries(pct).map(([k, v]) => "| " + k + " | " + cols.map(c => f(v[c])).join(" | ") + " |")].join("\n");
};

const flags = parseFlags(process.argv.slice(2));
const {iteration = "v1", seeds = 40, years = 100, towns, workers, out = DEFAULT_OUT, iterationModule, iterationExport, prefix = "s"} = flags; // --prefix f: the seed set f0..f<seeds-1> (default s)
const seedList = Array.from({length: seeds}, (_, i) => prefix + i);
const label = flags.label ?? iteration + "_" + seeds + "x" + years;
const options = {...(towns === undefined ? {} : {towns}), ...(flags.walk === undefined ? {} : {walk: flags.walk})}; // --walk synthetic: v8 with the paths switch gets a synthetic world layer's crossings every month (harness/walks.js)

const sweep = await runSweep(iteration, {seeds: seedList, years, options, workers, iterationModule, iterationExport});
const verdict = evaluate(sweep), pct = scalarPercentiles(sweep.seeds);
const table = formatTable(verdict.rows);
const header = "# Frontier sweep " + label + "\n\niteration " + iteration + ", " + seeds + " seeds x " + years + " years, options " + JSON.stringify(options) +
  ", " + sweep.workers + " workers, " + Math.round(sweep.wallMs) + " ms wall.\n";
const failureText = sweep.failures.length
  ? "\n## Hard failures\n\n" + sweep.failures.map(f => "- " + f.seed + ": " + f.reasons.join("; ")).join("\n") + "\n" : "";

mkdirSync(out, {recursive: true});
writeFileSync(join(out, label + ".md"), header + "\n## Verdict\n\n" + table + "\n" + failureText + "\n## Per-metric distribution over seeds\n\n" + percentileTable(pct) + "\n");
writeFileSync(join(out, label + ".json"), JSON.stringify({
  label, iteration, years, options, workers: sweep.workers, wallMs: sweep.wallMs, divergence: sweep.divergence, verdict, percentiles: pct, failures: sweep.failures,
  seeds: sweep.seeds.map(({seed, hash, ms, towns: n, scalars, error}) => ({seed, hash, ms, towns: n, scalars, ...(error && {error})})),
}, null, 1));

console.log(header + "\n" + table + failureText);
console.log("\nwrote " + join(out, label + ".json") + " and .md");
process.exit(verdict.killFailed ? 1 : 0);
