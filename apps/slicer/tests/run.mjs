/**
 * Test runner: runs every tests/*.test.mjs in its own Node process with the built-in test runner (TAP output), prints one table row per file
 * and exits non-zero if any file fails. Usage: `node tests/run.mjs [filter]` (filter = substring of the file name).
 * A test file may use node:test or be a plain script that exits non-zero on failure.
 */
import {readdirSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {dirname, join} from "node:path";

const TESTS_DIR = dirname(fileURLToPath(import.meta.url));
/** Per-file wall-clock limit (ms): a hung test must not hang the whole run forever. */
const FILE_TIMEOUT_MS = 20 * 60 * 1000;
const MAX_BUFFER_BYTES = 256 * 1024 * 1024;

/**
 * Pure function. Reads the counters of node:test's TAP summary.
 * @param {string} tap stdout of `node --test --test-reporter=tap`
 * @returns {{tests: number, pass: number, fail: number}}
 * @example tapCounts("# tests 3\n# pass 2\n# fail 1\n") // {tests: 3, pass: 2, fail: 1}
 */
export function tapCounts(tap) {
  const read = key => Number((new RegExp(`^# ${key} (\\d+)`, "m").exec(tap) || [0, 0])[1]);
  return {tests: read("tests"), pass: read("pass"), fail: read("fail")};
}

/**
 * Command. Runs one test file and returns its result row.
 * @param {string} file file name inside tests/
 * @returns {{file: string, ok: boolean, tests: number, pass: number, fail: number, seconds: number, output: string}}
 */
function runFile(file) {
  const started = performance.now();
  const run = spawnSync(process.execPath, ["--test", "--test-reporter=tap", join(TESTS_DIR, file)], {encoding: "utf8", maxBuffer: MAX_BUFFER_BYTES, timeout: FILE_TIMEOUT_MS});
  const output = `${run.stdout || ""}${run.stderr || ""}`;
  const counts = tapCounts(run.stdout || "");
  return {file, ok: run.status === 0, ...counts, seconds: (performance.now() - started) / 1000, output};
}

const filter = process.argv[2] || "";
const files = readdirSync(TESTS_DIR).filter(f => f.endsWith(".test.mjs") && f.includes(filter)).sort();
if (files.length === 0) {
  console.error(`no test files match "${filter}" in ${TESTS_DIR}`);
  process.exit(1);
}

const rows = [];
for (const file of files) {
  process.stdout.write(`running ${file} ...\n`);
  rows.push(runFile(file));
}
console.log("\nfile".padEnd(26) + "status".padEnd(8) + "tests".padStart(6) + "pass".padStart(6) + "fail".padStart(6) + "seconds".padStart(10));
for (const r of rows) console.log(r.file.padEnd(25) + (r.ok ? "ok" : "FAIL").padEnd(8) + String(r.tests).padStart(6) + String(r.pass).padStart(6) + String(r.fail).padStart(6) + r.seconds.toFixed(1).padStart(10));
const failed = rows.filter(r => !r.ok);
for (const r of failed) console.log(`\n===== ${r.file} output =====\n${r.output}`);
console.log(`\n${rows.length - failed.length}/${rows.length} files passed`);
process.exit(failed.length ? 1 : 0);
