/**
 * The tab that ran out of memory cannot say so: when the shared V8 heap of a Chromium renderer is full (world.js TAB_HEAP_MIB) the browser kills the whole tab ("Aw, Snap",
 * "V8 javascript OOM") and no script runs again. So a world marks its session in sessionStorage (one tab's own storage, which survives a reload of a crashed tab) when it starts and
 * clears the mark when it stops or the page is closed (pagehide, which a crash never fires). A mark that is still there when the next world starts is a session that was killed: the next
 * world starts with half the world workers (each holds a quarter GiB, world.js) and says so, loudly, instead of crashing again the same way.
 */

/** sessionStorage key of the mark of a running world: JSON {workers}. */
const SESSION_KEY = "voxel.world-session";

/**
 * Pure function. How many world workers the next world starts with after a session that was killed with `previous` of them: half, and at least one (the world is made only in workers).
 *
 * @param {number} previous - the worker count of the killed session
 * @returns {number}
 *
 * @example workersAfterKill(8) // 4
 * @example workersAfterKill(3) // 1
 * @example workersAfterKill(1) // 1
 */
export const workersAfterKill = previous => Math.max(1, Math.floor(previous / 2));

/**
 * Command (writes sessionStorage). Marks a world session as running and says whether the last one in this tab was killed.
 *
 * @param {Storage} storage - sessionStorage
 * @param {number} workers - the world workers the world would start with
 * @returns {{workers: number, killed: number|null}} the workers to start with; killed: the worker count of the killed session before it, or null when none was killed
 *
 * @example beginSession(sessionStorage, 8) // {workers: 8, killed: null}; a second call without endSession: {workers: 4, killed: 8}
 */
export function beginSession(storage, workers) {
  const before = storage.getItem(SESSION_KEY), killed = before === null ? null : JSON.parse(before).workers;
  const use = killed === null ? workers : Math.min(workers, workersAfterKill(killed));
  storage.setItem(SESSION_KEY, JSON.stringify({workers: use}));
  return {workers: use, killed};
}

/** Command (writes sessionStorage). The world stopped or the page is being closed: removes the mark of the running session. @param {Storage} storage - sessionStorage */
export const endSession = storage => storage.removeItem(SESSION_KEY);

/**
 * Pure function. The words for the player when the last session was killed.
 *
 * @param {number} killed - workers of the killed session
 * @param {number} now - workers this world starts with
 * @returns {string}
 *
 * @example killedText(8, 4) // "The last world in this tab was closed by the browser without warning, most likely because the page ran out of memory. This world starts with 4 world workers instead of 8: it loads more slowly and needs less memory."
 */
export const killedText = (killed, now) => `The last world in this tab was closed by the browser without warning, most likely because the page ran out of memory. This world starts with ${now} world workers instead of ${killed}: it loads more slowly and needs less memory.`;

/**
 * The boot mark: how the page's last run ended, kept in localStorage (it survives a tab the OS killed).
 * iOS ends a heavy tab without any event, often while it is in the background, so three states are told apart: "running" (written at boot and whenever the page is visible again), "hidden" (written
 * when the page goes to the background: it may be killed there) and "closed" (pagehide: the page ended on its own). The next boot reads the mark (`bootFloor`) and starts at a safer memory tier
 * when the last run was killed while running, or while hidden at high memory pressure. Messages and numbers: budget/governor.js.
 */

/** localStorage key of the boot mark: JSON {state, floor, pressure}. */
export const BOOT_KEY = "voxel.boot";

/** A run killed while hidden counts as a crash only when its last memory reading was at least this share of the budget (an idle tab the OS reclaims is not the game's fault). */
export const HEAVY_PRESSURE = 0.7;

/**
 * Pure function. The lowest memory tier the next run starts at, from how the last run ended.
 *
 * @param {{state: "running"|"hidden"|"closed", floor: number, pressure?: number}|null} prev - the last boot mark, or null (first run)
 * @param {number} base - the device's own lowest tier (0 for a desktop, budget/tiers.js PHONE_FLOOR_TIER for a phone)
 * @param {number} last - the last tier that exists
 * @returns {{floor: number, killed: boolean}} `killed`: the last run looks killed (the player is told)
 *
 * @example bootFloor(null, 2, 4) // {floor: 2, killed: false}
 * @example bootFloor({state: "running", floor: 2}, 2, 4) // {floor: 3, killed: true} (killed while playing: one step safer)
 * @example bootFloor({state: "running", floor: 4}, 2, 4) // {floor: 4, killed: true} (already the safest)
 * @example bootFloor({state: "hidden", floor: 3, pressure: 0.9}, 2, 4) // {floor: 4, killed: true} (killed in the background while heavy)
 * @example bootFloor({state: "hidden", floor: 3, pressure: 0.2}, 2, 4) // {floor: 3, killed: false} (an idle tab the OS reclaimed: stay where it was)
 * @example bootFloor({state: "closed", floor: 3}, 2, 4) // {floor: 2, killed: false} (a clean run: one step given back)
 */
export function bootFloor(prev, base, last) {
  if (!prev) return {floor: base, killed: false};
  const was = Math.max(base, Math.min(last, prev.floor));
  if (prev.state === "closed") return {floor: Math.max(base, was - 1), killed: false};
  if (prev.state === "running" || (prev.pressure ?? 0) >= HEAVY_PRESSURE) return {floor: Math.min(last, was + 1), killed: true};
  return {floor: was, killed: false};
}

/**
 * Command (reads and writes localStorage). Reads the last run's mark and writes this run's as "running".
 *
 * @param {Storage} storage - localStorage
 * @param {number} base - the device's lowest tier
 * @param {number} last - the last tier
 * @returns {{floor: number, killed: boolean}}
 * @throws {SyntaxError} when the stored mark is not JSON (a damaged mark is an error to see, not to hide)
 */
export function beginRun(storage, base, last) {
  const raw = storage.getItem(BOOT_KEY), result = bootFloor(raw === null ? null : JSON.parse(raw), base, last);
  storage.setItem(BOOT_KEY, JSON.stringify({state: "running", floor: result.floor, pressure: 0}));
  return result;
}

/**
 * Command (writes localStorage). Records the state of this run, keeping its floor.
 *
 * @param {Storage} storage - localStorage
 * @param {"running"|"hidden"|"closed"} state
 * @param {number} floor - the run's floor
 * @param {number} pressure - the last memory reading, ledger total over budget
 */
export const markRun = (storage, state, floor, pressure) => storage.setItem(BOOT_KEY, JSON.stringify({state, floor, pressure}));
