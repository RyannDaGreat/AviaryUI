/**
 * Loading bars: one fraction from several phases of real work (files downloaded, game parts loaded, columns generated and meshed...).
 * Each phase counts done of total. Phases are weighted by how long each took last time on this computer (kept in this browser), so the
 * bar moves at a roughly even speed; the first time, the measured defaults below are used.
 *
 * Plain JS with no browser globals in the pure part: vite.config.js imports BOOT_WEIGHTS for the page's first bar (index.html).
 */

/**
 * Seconds each phase took, measured on the development machine (64 cores, software WebGL, served on the LAN): the default weights.
 * files: the game's script and style files; parts: the game's on-demand parts (game.js subsystems); start: making the game.
 * helpers, generate, mesh, ground, feet: a world around the player (game/loadphases.js). Measured by tests/loadbar.cjs (agents/reports/voxel-loadbars.md).
 */
export const DEFAULT_SECONDS = {files: 1.6, parts: 0.6, start: 2.9, helpers: 8.6, generate: 3.0, mesh: 3.6, ground: 0.05, feet: 0.2};
/** The phases of the first bar of the page, in order (index.html shows `files`; App.svelte the rest). */
export const BOOT_PHASES = ["files", "parts", "start"];
/** Each phase counts for at least this share of the bar: a phase measured as nearly instant last time still shows it is there. */
export const MIN_SHARE = 0.04;
/** How much a new measurement moves the kept time: the new one counts this much, the old one the rest (a slow load once does not decide alone). */
const KEEP_NEW = 0.5;
/** Where this browser keeps the measured phase times. */
export const STORE_KEY = "voxel.loadSeconds";

/**
 * Pure function. The weights of some phases: their measured seconds, each at least MIN_SHARE of the sum.
 *
 * @param {string[]} ids - phase ids
 * @param {Record<string, number>} seconds - measured or default seconds by id
 * @returns {Record<string, number>} weights by id (same units, not normalised)
 *
 * @example phaseWeights(["a", "b"], {a: 3, b: 1}) // {a: 3, b: 1}
 * @example phaseWeights(["a", "b"], {a: 10, b: 0}) // {a: 10, b: 0.4} (b keeps 4 % of the sum)
 */
export function phaseWeights(ids, seconds) {
  for (const id of ids) if (!(seconds[id] >= 0)) throw new Error(`Loading bar: phase "${id}" has no time (add it to DEFAULT_SECONDS)`);
  const sum = ids.reduce((s, id) => s + seconds[id], 0);
  return Object.fromEntries(ids.map(id => [id, Math.max(seconds[id], MIN_SHARE * sum)]));
}

/**
 * Pure function. The bar's fraction (0..1) from phases of counted work and their weights. A phase with total 0 counts as done.
 *
 * @param {{id: string, done: number, total: number}[]} phases
 * @param {Record<string, number>} weights - by phase id
 * @returns {number}
 *
 * @example loadFraction([{id: "a", done: 1, total: 1}, {id: "b", done: 5, total: 10}], {a: 1, b: 2}) // 0.6666666666666666
 * @example loadFraction([{id: "a", done: 0, total: 0}], {a: 1}) // 1
 */
export function loadFraction(phases, weights) {
  let sum = 0, got = 0;
  for (const p of phases) {
    const w = weights[p.id] ?? 0;
    sum += w; got += w * (p.total > 0 ? Math.min(1, Math.max(0, p.done / p.total)) : 1);
  }
  return sum > 0 ? got / sum : 1;
}

/**
 * Pure function. The phase that is working now: the first one not done, or null when all are.
 *
 * @param {{id: string, label: string, done: number, total: number}[]} phases
 * @returns {object|null}
 *
 * @example currentPhase([{id: "a", label: "A", done: 2, total: 2}, {id: "b", label: "B", done: 0, total: 3}]).id // "b"
 */
export const currentPhase = phases => phases.find(p => p.total > 0 && p.done < p.total) ?? null;

/**
 * Pure function. Seconds kept after a new measurement (a running average, so one odd load does not decide alone).
 *
 * @param {Record<string, number>} kept
 * @param {Record<string, number>} measured - only the phases measured this time
 * @returns {Record<string, number>}
 *
 * @example blendSeconds({a: 2, b: 1}, {a: 4}) // {a: 3, b: 1}
 */
export function blendSeconds(kept, measured) {
  const out = {...kept};
  for (const [id, s] of Object.entries(measured)) out[id] = kept[id] === undefined ? s : kept[id] * (1 - KEEP_NEW) + s * KEEP_NEW;
  return out;
}

/** Query. The phase seconds this browser measured before, on top of the defaults (no storage, or storage refused: the defaults). */
export function loadSeconds() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null"); }
  catch (err) { console.warn("Loading bar: the measured times could not be read, using the defaults", err); }
  return {...DEFAULT_SECONDS, ...(saved ?? {})};
}

/** Command. Keeps newly measured phase seconds in this browser (blended with what was kept). Storage refused (private window): said in the console. */
export function saveSeconds(measured) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(blendSeconds(loadSeconds(), measured))); }
  catch (err) { console.warn("Loading bar: the measured times could not be kept", err); }
}

/**
 * Command. Follows one load: the fraction never goes back, and the time each phase finished is noted so `finish` can keep the measured
 * phase seconds (each phase's time is from the end of the phase before it to its own end, so phases that run side by side are not counted twice).
 *
 * @param {string[]} ids - the phase ids of this load, in order
 * @param {number} now - seconds (performance.now() / 1000) when the load started
 * @returns {{update: (phases: object[], now: number) => {fraction: number, phase: object|null}, finish: () => void}}
 */
export function followLoad(ids, now) {
  const weights = phaseWeights(ids, loadSeconds()), ended = {};
  let best = 0;
  return {
    update(phases, t) {
      for (const p of phases) if (ended[p.id] === undefined && (p.total === 0 || p.done >= p.total)) ended[p.id] = t;
      best = Math.max(best, loadFraction(phases, weights));
      return {fraction: best, phase: currentPhase(phases)};
    },
    finish() {
      const measured = {};
      let last = now;
      for (const id of ids) if (ended[id] !== undefined) { measured[id] = Math.max(0, ended[id] - last); last = Math.max(last, ended[id]); }
      saveSeconds(measured);
    },
  };
}
