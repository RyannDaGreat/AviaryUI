/**
 * The hang watchdog, page side. The page tells a worker (worker.js) which phase of the frame it enters (`mark`), where the player is (`context`) and what happened (`event`). The worker
 * notices when that stops for STALL_MS and saves a report that survives the frozen page; after a reload `lastReport` gives it back. A freeze never recovers on its own, and a frozen page
 * cannot show anything, so this is the only way to learn where it froze.
 *
 * Cost: `mark` is one postMessage of a number (measured in tests/hangwatch_cost.mjs notes: see the report agents/reports/hang295.md).
 */
import {STALL_MS} from "./detector.js";
import {PHASE} from "./phases.js";
import {loadReport, markSeen} from "./store.js";

/** How often the page sends its place (position, world), in milliseconds: a report is at most this old in its place, and the message is rare enough to cost nothing. */
const CONTEXT_MS = 1000;

let worker = null;
let lastContextAt = -Infinity;
/** Why the watch is paused: a hidden tab gets no frames, and a game loop that was stopped on purpose has none either. No stall is judged while either holds. */
const paused = {hidden: false, stopped: false};

/** Command. Sets one reason for pausing and tells the worker when the combined state changes. @param {"hidden"|"stopped"} why @param {boolean} value */
function setPaused(why, value) {
  const before = paused.hidden || paused.stopped;
  paused[why] = value;
  if (worker && before !== (paused.hidden || paused.stopped)) worker.postMessage({pause: !before});
}

/** Command. The game loop stopped on purpose (true) or runs again (false). @param {boolean} value */
export const pauseWatch = value => setPaused("stopped", value);

/**
 * Command (posts to the worker). The page enters `phase` (phases.js PHASE). Does nothing before `startHangWatch` ran (tests, tools that load game code without the page).
 * @param {number} phase
 */
export function mark(phase) { if (worker) worker.postMessage(phase); }

/** Command. Something happened worth a line in the report (a menu opened, a world started). @param {string} text */
export function event(text) { if (worker) worker.postMessage({event: text}); }

/**
 * Command. Start of a frame: marks the phase and, once a second, sends the place from `getContext`.
 * @param {number} now - the frame time (ms)
 * @param {() => object} getContext - the place of the player: {world, seed, pos: [x, y, z], ...}
 */
export function frameStart(now, getContext) {
  if (!worker) return;
  setPaused("stopped", false);
  worker.postMessage(PHASE.frame);
  if (now - lastContextAt >= CONTEXT_MS) { lastContextAt = now; worker.postMessage({ctx: getContext()}); }
}

/** Command. Starts the worker once. Safe to call twice. Browser only. @param {string} version - the game version for reports */
export function startHangWatch(version) {
  if (worker) return;
  worker = new Worker(new URL("./worker.js", import.meta.url), {type: "module"});
  worker.onerror = e => console.error("hang watchdog worker failed", e.message ?? e);
  worker.postMessage({meta: {version, stallMs: STALL_MS}});
  document.addEventListener("visibilitychange", () => setPaused("hidden", document.hidden));
  setPaused("hidden", document.hidden);
  event("page started");
  if (new URLSearchParams(location.search).has("hangtest")) globalThis.__hangTest = {freeze, sleep};
}

/** Command (test hook, only with ?hangtest in the address). Freezes the page for good: an endless loop, on purpose, to test the watchdog. */
function freeze() { for (;;) globalThis.__hangSpins = (globalThis.__hangSpins ?? 0) + 1; } // the counter is there because the minifier deletes an empty endless loop

/** Command (test hook). Freezes the page for `ms` milliseconds, then lets it go (a freeze that recovers). @param {number} ms */
function sleep(ms) { const end = performance.now() + ms; while (performance.now() < end); }

/** Query (IndexedDB). The last freeze report, or undefined. @returns {Promise<object|undefined>} */
export const lastReport = loadReport;

/** Command (IndexedDB). The player has seen the report: the banner does not come again. */
export const reportSeen = markSeen;
