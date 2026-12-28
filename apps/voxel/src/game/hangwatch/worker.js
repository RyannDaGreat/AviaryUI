/**
 * The hang watchdog worker. A frozen page cannot say anything, so this separate thread listens to the page (index.js) and, when the page stops answering for STALL_MS (detector.js), writes
 * the report to IndexedDB and to the console. It keeps updating the report while the page stays frozen (so the file shows how long it lasted before the tab was closed) and marks
 * the report recovered if the page comes back.
 */
import {StallDetector, CHECK_MS} from "./detector.js";
import {saveReport} from "./store.js";
import {headline} from "./report.js";

const detector = new StallDetector();
globalThis.hangDetector = detector; // for the browser tests and for anyone debugging in the worker's DevTools context
console.info("hang watchdog worker started");

/** Command (IndexedDB, console). Saves a report with the browser and time. A failed save is thrown to the console of the worker, never hidden. */
async function save(report) {
  await saveReport({...report, at: new Date().toISOString(), startedAt, userAgent: navigator.userAgent});
}

/** The wall-clock time the stall in progress was first noticed: names it, so that "seen" (store.js) stays true when the report is rewritten. */
let startedAt = null;

self.onmessage = e => {
  const done = detector.message(e.data, performance.now());
  if (done) { console.warn(`HANG ended: ${headline(done)}`); save(done).catch(err => console.error("hang watchdog could not save the report", err)); startedAt = null; }
};

setInterval(() => {
  const report = detector.check(performance.now());
  if (!report) return;
  const first = startedAt === null;
  startedAt ??= new Date().toISOString();
  if (first) console.error(`HANG: main thread stuck in ${report.phase} for ${(report.stalledMs / 1000).toFixed(1)} s (world ${report.ctx?.world ?? "none"}, position ${report.ctx?.pos ?? "?"}, last events: ${report.events.slice(-3).map(x => x.text).join(" | ") || "none"})`);
  save(report).catch(err => console.error("hang watchdog could not save the report", err));
}, CHECK_MS);
