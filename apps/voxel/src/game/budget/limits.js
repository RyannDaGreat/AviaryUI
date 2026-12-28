/**
 * The memory limits of the page and what its parts cost: the numbers the memory governor (governor.js) works from. One page of constants with their sources, so a number is found
 * and changed in one place.
 *
 * Why a budget at all: iOS ends a Safari tab that uses too much memory (jetsam) and nothing in the page runs again: no exception, no event, the page just reloads or goes blank.
 * Safari has no performance.memory, no navigator.deviceMemory and no way to ask how close the tab is. So the page counts what it allocates itself (ledger.js) and keeps the count
 * under a budget it derives for the device.
 */

/** Bytes in a MiB. */
export const MIB = 1048576;

/**
 * The page's budget on a phone or tablet, MiB. A hard external limit (a tab the OS ends), so it is a limit under the No Nintendo rule, but its value is an estimate, not an Apple number:
 * Apple publishes no per-tab limit. What is known (agents/reports/oom295.md, section Research): WebKit's own memory pressure code works on min(3 GiB, the process limit) and cleans up at
 * 50 % and 65 % of it; reports of a tab reloaded at about 2 GiB (Jetsam "ActiveHard" 2048 MB), about 1.5 GiB on an iPhone 12 Pro after days of uptime and about 3 GiB on an iPhone 15 Pro;
 * a low-RAM phone dies at 100 to 200 MiB of JS memory. The ledger counts only what the game allocates; the browser adds code, JIT, DOM and compositor memory the page cannot see
 * (measured on the title screen alone: 0.5 to 0.7 GiB of the web process in Chromium and in Linux WebKit, far less on a phone, where the GPU has its own process).
 * 1400 MiB counted plus that unseen part stays under the lowest credible kill figure (2 GiB). Adjustable: Settings, Memory budget.
 */
export const PHONE_BUDGET_MIB = 1400;

/** Fraction of the budget at which the governor starts to degrade (tiers.js nextState also steps back from it by what each step saved). */
export const SOFT_FRACTION = 0.85;

/**
 * What one part of the page holds while a world runs, MiB, measured on the Phone preset (view distance 4) with CDP Runtime.getHeapUsage of every worker
 * (agents/.scratchpad/oom295/runs/before6_phone_fly.json, Chromium 6 cores: 5 world workers; the V8 heap is committed memory, which is what the process holds, not only what is live:
 * a world worker held 52 MiB of live objects and 183 to 311 MiB committed, agents/.scratchpad/logs/oom295_prof.log). Workers have no performance.memory, so these are constants, as
 * world.js WORLD_WORKER_HEAP_MIB is.
 */
export const WORKER_MIB = {
  /** One world worker (generation, light and meshes), settled; world.js WORLD_WORKER_HEAP_MIB is its peak while a world loads. */
  "world mesh worker": 260,
  /** The planner workers (plans of structures, one terrain of their own): 237 to 267 committed after a world starts, 36 live. */
  "plan worker": 250, "launch yard worker": 250,
  /** The far land worker. */
  "far terrain worker": 109,
  /** One assembly mesher (a world worker module that holds no terrain). */
  "assembly mesh worker": 22,
  /** The light districts worker, the space sampler worker and the tile painter (which ends after the tiles are painted: 88 to 129 while it runs). */
  "district worker": 26, "belt texture worker": 27, "tile painter worker": 110,
};

/** What a worker of a label that WORKER_MIB does not list is counted as (a new kind of worker is reported once, with this number, until it is added). */
export const UNKNOWN_WORKER_MIB = 100;

/** Other parts, MiB: the page's own V8 heap, when the browser cannot say (no performance.memory): the title screen reads 70 to 80, a world on the Phone preset 90 to 130; and what the game keeps in GPU memory that is not counted by its own size (programs, small textures, buffers of the UI and sky). */
export const PART_MIB = {pageHeap: 110, gpuOther: 40};

/**
 * Pure function. Whether this device is a phone or a tablet that gets the lean defaults and a memory budget: iOS (iPhone, iPad, iPod, and an iPad that asks for the desktop site, which reports
 * a Mac with touch) or any device whose only pointer is a finger. A touch laptop has a mouse (hover), so it is not.
 *
 * @param {{userAgent: string, platform: string, maxTouchPoints: number, coarse: boolean, hover: boolean}} env - navigator fields and the media queries `(pointer: coarse)` and `(any-hover: hover)`
 * @returns {boolean}
 *
 * @example phoneClass({userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)", platform: "iPhone", maxTouchPoints: 5, coarse: true, hover: false}) // true
 * @example phoneClass({userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 5, coarse: true, hover: false}) // true (an iPad on the desktop site)
 * @example phoneClass({userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 0, coarse: false, hover: true}) // false (a Mac)
 * @example phoneClass({userAgent: "Mozilla/5.0 (Windows NT 10.0)", platform: "Win32", maxTouchPoints: 10, coarse: true, hover: true}) // false (a touch laptop)
 */
export function phoneClass({userAgent, platform, maxTouchPoints, coarse, hover}) {
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);
  return ios || (coarse && !hover);
}

/**
 * Pure function. The budget in bytes: the Settings value when one is set (MiB, 0 = by device), else the phone budget on a phone-class device and none (Infinity) elsewhere:
 * a desktop gets no new limit until one is measured.
 *
 * @param {number} settingMiB - Settings "Memory budget": 0 for the device's own, -1 for none, else MiB
 * @param {boolean} phone - phoneClass()
 * @returns {number} bytes; Infinity for no budget
 *
 * @example budgetBytes(0, true) // 1468006400 (1400 MiB)
 * @example budgetBytes(0, false) // Infinity
 * @example budgetBytes(2048, false) // 2147483648
 * @example budgetBytes(-1, true) // Infinity (the player turned the budget off)
 */
export const budgetBytes = (settingMiB, phone) => settingMiB < 0 ? Infinity : settingMiB > 0 ? settingMiB * MIB : phone ? PHONE_BUDGET_MIB * MIB : Infinity;
