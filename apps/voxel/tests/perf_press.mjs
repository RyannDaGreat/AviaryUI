// The one-press performance report (src/game/perf/index.js), no browser: the report measuring when the panel is closed and closing it again, the clipboard,
// the file fallback when the clipboard is refused, Save report, and the wait that ends when no frames come.
// Run: node tests/perf_press.mjs     Exit code 1 when a check fails.
import {register} from "node:module";

// perf/index.js reads the version (version.js: package.json imported the way Vite does, and the build date Vite defines). Node wants an import attribute for
// the json and has no named exports, so a load hook hands it over as a module with the named export, and the date is a global: the test stands in for Vite here.
register("data:text/javascript," + encodeURIComponent(`import {readFile} from "node:fs/promises";
export async function load(url, context, next) { return url.endsWith("package.json") ? {format: "module", source: "export const version = " + JSON.stringify(JSON.parse(await readFile(new URL(url))).version) + ";", shortCircuit: true} : next(url, context); }`));
globalThis.__BUILD_DATE__ = "test";
const {PerfPanel, reportFileName, DEBUG_OFF, DEBUG_PANEL} = await import("../src/game/perf/index.js");

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
check("reportFileName: a txt named for the moment", reportFileName(new Date("2026-12-24T10:30:15.250Z")) === "penguin-voxel-report-2026-12-24T10-30-15-250Z.txt");

// downloads need a document: a minimal one
const clicked = [];
globalThis.URL.createObjectURL = () => "blob:fake"; globalThis.URL.revokeObjectURL = () => {};
globalThis.document = {createElement: () => { const el = {click: () => clicked.push(el.download), remove() {}}; return el; }, body: {append() {}}};

/** Command. A PerfPanel on a fake game whose profiler publishes a snapshot `after` ms after the panel turns on (never when after is null). */
function fakePanel(after) {
  const panel = new PerfPanel({player: {body: {}}, settings: {}, renderer: {}});
  panel.profiler = {snapshot: null, gpu: null, started: 0, stopped: 0,
    start() { this.started++; if (after !== null) setTimeout(() => { this.snapshot = {frame: {samples: 1}}; }, after); },
    stop() { this.stopped++; this.snapshot = null; }};
  panel.report = () => "line one\nline two";
  return panel;
}
let panel = fakePanel(250);
const text = await panel.measuredReport();
check("measuredReport with the panel closed: opens it, waits for figures, closes it again", text === "line one\nline two" && panel.level === DEBUG_OFF && panel.profiler.started === 1 && panel.profiler.stopped >= 1);
panel = fakePanel(0); panel.setLevel(DEBUG_PANEL); panel.profiler.snapshot = {frame: {samples: 1}};
await panel.measuredReport();
check("measuredReport with the panel open: leaves it open", panel.level === DEBUG_PANEL);

const setClipboard = writeText => Object.defineProperty(globalThis, "navigator", {value: {clipboard: {writeText}}, configurable: true}); // node has a getter-only navigator
setClipboard(async t => { globalThis.copied = t; });
panel = fakePanel(50);
const message = await panel.copy();
check("copy: the text reaches the clipboard and the message counts lines", globalThis.copied === "line one\nline two" && message.startsWith("Report copied (2 lines, by clipboard)"), message);

setClipboard(async () => { throw new Error("not allowed"); });
clicked.length = 0;
const origError = console.error; const errors = []; console.error = (...a) => errors.push(a);
panel = fakePanel(50);
const fallback = await panel.copy();
console.error = origError;
check("copy: a refused clipboard saves a file instead, says so, and logs the error", clicked.length === 1 && clicked[0].endsWith(".txt") && fallback.includes("not allowed") && fallback.includes("saved as") && errors.length === 1, fallback);

panel = fakePanel(50); clicked.length = 0;
const saved = await panel.save();
check("save: downloads a txt and says its name", clicked.length === 1 && saved.startsWith("Report saved as penguin-voxel-report-"), saved);

panel = fakePanel(null);
let hidden = null;
// a hidden tab never publishes: the wait ends in an error instead of never (the wait is 10 s, so this one check takes that long)
try { await panel.measuredReport(); } catch (err) { hidden = err; }
check("measuredReport: no frames, no figures: throws, and the panel is closed again", hidden?.message.includes("not drawing frames") && panel.level === DEBUG_OFF, hidden?.message);

if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("perf_press: all checks passed");
