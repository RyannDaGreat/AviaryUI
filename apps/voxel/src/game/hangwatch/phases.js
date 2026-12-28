/**
 * The phases of one frame, as small numbers. The page tells the hang watchdog worker (worker.js) which phase it enters; when the page freezes, the last phase it entered is where it
 * froze. Id 0 is "between frames". Ids are only ever sent to the worker of the same page, never saved in a world, so the list may change freely.
 */

/** Phase names; the id of a phase is its index. Add a phase at the end of its group and mark it with `mark(PHASE.name)` (index.js). */
export const PHASE_NAMES = [
  "between frames", "frame start", "world streaming", "audio", "loading the world", "player and input", "mechanisms and rides", "weapons and shops", "portals, gates and ages",
  "space and simulation", "light engine", "creatures", "biomes and structures", "particles, weather and nature", "view and camera", "render", "music", "heads-up display",
  "worker message", "mesh upload", "saving", "chat command", "menu",
];

/** Phase ids by key: `PHASE.render` is 15. Keys are the names with spaces and commas turned into a camel case word (the table below keeps them readable). */
export const PHASE = Object.freeze({
  idle: 0, frame: 1, world: 2, audio: 3, loading: 4, player: 5, mechanisms: 6, weapons: 7, portals: 8, space: 9, light: 10, creatures: 11, biomes: 12, nature: 13, view: 14,
  render: 15, music: 16, hud: 17, workerMessage: 18, meshUpload: 19, saving: 20, chat: 21, menu: 22,
});

/**
 * Pure function. The name of a phase id (for reports).
 *
 * @param {number} id
 * @returns {string}
 *
 * @example phaseName(15) // "render"
 * @example phaseName(99) // "unknown phase 99"
 */
export const phaseName = id => PHASE_NAMES[id] ?? `unknown phase ${id}`;
