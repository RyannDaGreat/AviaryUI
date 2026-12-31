/**
 * Health: the places where the game can break without a crash, made loud. A new release replaces the hashed chunk, worker and
 * sound files on the server (GitHub Pages swaps the whole site), so a page that is already open can no longer fetch them: terrain
 * stops appearing and nothing says why. This module turns each such failure into one "fault" the UI shows as a banner:
 *   - "stale":  the game was updated under the page (a hashed file is gone, or index.html names another main script). Reload.
 *   - "error":  a worker crashed, stopped answering, or a file failed to load for another reason. Shows the error text.
 * The UI (ui/FaultBanner.svelte) calls `onFault`; the stale fault also asks the app to save the world first (see `onStale`).
 */

/** How often the page checks index.html for a newer release, in milliseconds. */
export const STALE_CHECK_MS = 5 * 60 * 1000;
/** How often the stall watchdog looks at the workers, in milliseconds. */
const WATCHDOG_MS = 5000;

/** Error messages a browser gives when a lazily imported chunk cannot be fetched (Chrome, Firefox, Safari), plus the sound and music file errors thrown by the game. */
const LOAD_FAILURE = /dynamically imported module|importing a module script failed|sound atlas .*HTTP \d{3}|ChunkLoadError/i;

/** Where the state lives: one object, so tests can read and reset it. */
export const health = {
  /** @type {{kind: "stale"|"error"|"info", text: string, report?: string, count: number}|null} the fault on show (the first stale or the latest error) */
  fault: null,
  /** Milliseconds a busy worker may stay silent before it counts as stopped. Silence means no message at all: the world worker sends a "beat" every 2 s from inside column generation (worker.js), so only a worker that is stuck, not one that is slow, goes silent this long. That holds only while every long stretch of generation calls the beat: the first column of a planning cell was silent for 15 to 45 s until terrain.js profile() beat on every new cell (tests/gen_heartbeat.mjs holds the longest silence under a fifth of this). The 30 s itself (15 beats) has no measurement behind it. */
  stallMs: 30000,
  /** @type {Set<(fault: object) => void>} */
  listeners: new Set(),
  /** Set by the app: saves the world (the existing save path) when a stale build is found. Returns a promise. */
  onStale: null,
  /** The main script the running page was started from. */
  runningScript: null,
  checking: null,
};

/** Query. The main script file name of an index.html text (`assets/index-AbC123.js`), or null when there is none. @example mainScriptOf('<script type="module" src="./assets/index-x1.js"></script>') // "./assets/index-x1.js" */
export function mainScriptOf(html) {
  const tag = html.match(/<script\b[^>]*\btype="module"[^>]*>/i)?.[0];
  return tag?.match(/\bsrc="([^"]+)"/i)?.[1] ?? null;
}

/**
 * Command. Shows a fault. A stale fault is never replaced by an error (it is the root cause); each new fault calls every listener.
 * @param {"stale"|"error"|"info"} kind - "info" is a notice that is not a fault (the banner is calm and can be dismissed)
 * @param {string} text
 * @param {string} [report] - text the banner offers to copy (the freeze report of hangwatch/)
 */
export function reportFault(kind, text, report) {
  console.error(`[${kind}] ${text}`);
  if (health.fault?.kind === "stale") return;
  const again = health.fault && health.fault.kind === kind && health.fault.text === text; // the same error again: one banner with a counter
  health.fault = {kind, text, report: report ?? (again ? health.fault.report : undefined), count: again ? health.fault.count + 1 : 1};
  for (const fn of health.listeners) fn(health.fault);
}

/** Command. Calls fn(fault) on every fault, and at once for one already shown. Returns the function that stops listening. */
export function onFault(fn) {
  health.listeners.add(fn);
  if (health.fault) fn(health.fault);
  return () => health.listeners.delete(fn);
}

/**
 * Command. The page's own main script is the version it runs: remembers it for later comparison. Call once at start.
 * In the dev server the script is a source path that never changes, so no update is ever seen there.
 */
export function rememberRunningScript() {
  health.runningScript = document.querySelector('script[type="module"][src]')?.getAttribute("src") ?? null;
}

/**
 * Command (network). Fetches index.html fresh and compares its main script with the running one. A different name means the
 * game was updated under this page: reports a "stale" fault and asks the app to save the world. A fetch that fails (offline,
 * the server is mid-copy) is reported to the console and tried again at the next check; it proves nothing about the version.
 *
 * @returns {Promise<boolean>} whether the page is out of date
 */
export function checkStale() {
  health.checking ??= (async () => {
    if (health.fault?.kind === "stale") return true;
    if (!health.runningScript) return false;
    let html;
    try {
      const r = await fetch(new URL(".", location.href).href, {cache: "no-store"});
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      html = await r.text();
    } catch (err) { console.warn(`update check failed: ${err.message}`); return false; }
    const latest = mainScriptOf(html);
    if (!latest || latest === health.runningScript) return false;
    await markStale(`the page runs ${health.runningScript}, the server now has ${latest}`);
    return true;
  })().finally(() => { health.checking = null; });
  return health.checking;
}

/**
 * Command. Saves the world first (`health.onStale`, which resolves to true when it saved something), then shows the stale
 * fault. The banner only says the world is saved when it was; a failed save is told in the text, never hidden.
 */
async function markStale(why) {
  let text = "Penguin Voxel was updated. Reload to keep playing.";
  try { if (await health.onStale?.()) text = "Penguin Voxel was updated. Reload to keep playing (your world is saved)."; }
  catch (err) { text += ` The automatic save failed: ${err.message}. Save the world yourself before you reload.`; console.error(err); }
  console.warn(`stale build: ${why}`);
  reportFault("stale", text);
}

/**
 * Command. A file the game needs could not be loaded. If a newer release is on the server that is the reason (stale fault);
 * otherwise the error itself is shown.
 *
 * @param {Error|string} err
 * @param {string} what - plain words for what was loading, for example "the world worker"
 */
export async function reportLoadFailure(err, what) {
  const text = `${what} failed to load: ${err?.message ?? err}`;
  if (await checkStale()) return;
  reportFault("error", text);
}

/** Workers alive now by label: counted from watchWorker to their terminate. The memory ledger (budget/) multiplies them by what each kind holds. */
const live = new Map();

/** Query. How many workers of each label are alive. @returns {Map<string, number>} @example liveWorkers().get("world mesh worker") // 5 */
export const liveWorkers = () => new Map(live);

/**
 * Command. Watches a worker: an error event (a script that does not load, or throws) becomes a fault at once, and, when `isBusy`
 * is given, a worker that holds work and sends no message for `health.stallMs` becomes a fault too. The stall text carries `describe()`
 * (what the worker was doing) and `onStall(text)` runs after it (the world restarts the worker). A check that comes much later than it
 * should (the page itself was frozen: a very long frame, a hidden tab, a machine that is swapping) does not count: the worker's answers
 * were waiting for the page, not the other way round.
 *
 * @param {Worker} worker
 * @param {string} label - for example "world mesh worker"
 * @param {() => boolean} [isBusy] - whether the worker owes an answer
 * @param {{describe?: () => string, onStall?: (text: string) => void}} [options]
 * @returns {() => void} stops watching (call when the worker is terminated)
 */
export function watchWorker(worker, label, isBusy = null, {describe = null, onStall = null} = {}) {
  live.set(label, (live.get(label) ?? 0) + 1);
  let lastHeard = performance.now(), lastCheck = lastHeard, timer = 0;
  worker.addEventListener("message", () => { lastHeard = performance.now(); });
  worker.addEventListener("error", e => {
    // A worker script that cannot be fetched fires an error event with no message at all.
    const detail = e.message ? `${e.message} at ${e.filename}:${e.lineno}` : "its script did not load or threw before starting";
    const text = `${label} failed: ${detail}`;
    if (e.message) reportFault("error", text);
    else reportLoadFailure(new Error(detail), label);
  });
  worker.addEventListener("messageerror", () => reportFault("error", `${label} sent a message the page cannot read`));
  if (isBusy) timer = setInterval(() => {
    const now = performance.now(), lateBy = now - lastCheck - WATCHDOG_MS;
    lastCheck = now;
    if (!isBusy() || lateBy > WATCHDOG_MS) { lastHeard = now; return; }
    const silent = now - lastHeard;
    if (silent > health.stallMs) {
      clearInterval(timer);
      const text = `${label} stopped answering (silent for ${Math.round(silent / 1000)} s${describe ? `; ${describe()}` : ""})`;
      reportFault("error", text);
      onStall?.(text);
    }
  }, WATCHDOG_MS);
  const stop = () => clearInterval(timer);
  const terminate = worker.terminate.bind(worker);
  let ended = false;
  worker.terminate = () => { stop(); terminate(); if (!ended) { ended = true; live.set(label, live.get(label) - 1); } }; // a terminated worker cannot answer: its watchdog must not outlive it (every caller used to leave one interval per worker per world)
  return stop;
}

/** Command. Starts the page-wide watching: failed lazy imports, the 5-minute update check, and the check when the tab comes back. Returns the function that stops it. */
export function startHealthWatch() {
  rememberRunningScript();
  const onRejection = e => { if (LOAD_FAILURE.test(String(e.reason?.message ?? e.reason))) reportLoadFailure(e.reason, "A game file"); };
  const onPreload = e => { reportLoadFailure(e.payload ?? new Error("a preload failed"), "A game file"); };
  const onVisible = () => { if (document.visibilityState === "visible") checkStale(); };
  addEventListener("unhandledrejection", onRejection);
  addEventListener("vite:preloadError", onPreload);
  document.addEventListener("visibilitychange", onVisible);
  addEventListener("focus", onVisible);
  const timer = setInterval(checkStale, STALE_CHECK_MS);
  return () => {
    removeEventListener("unhandledrejection", onRejection); removeEventListener("vite:preloadError", onPreload);
    document.removeEventListener("visibilitychange", onVisible); removeEventListener("focus", onVisible); clearInterval(timer);
  };
}
