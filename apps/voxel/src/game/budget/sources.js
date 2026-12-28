/**
 * The ledger's readers: where each large allocation of the game is read from. One list, one place, so a new big allocation is added here and nowhere else. The readers only read what the
 * owners already hold (world.memory(), the renderer's targets, the worker registry in health.js, the audio bank): none of them allocates.
 */
import {liveWorkers} from "../health.js";
import {pageHeapMiB} from "../world.js";
import {MIB, PART_MIB, WORKER_MIB, UNKNOWN_WORKER_MIB} from "./limits.js";

/** Labels that were counted with UNKNOWN_WORKER_MIB: each is reported once (a new kind of worker that limits.js WORKER_MIB does not list yet). */
const reportedUnknown = new Set();

/**
 * Query. Bytes the live workers hold, by what kind they are: `world` (the pool) or `other`.
 *
 * @param {Map<string, number>} counts - label -> live workers (health.js liveWorkers)
 * @returns {{world: number, other: number}}
 *
 * @example workerBytes(new Map([["world mesh worker", 2], ["district worker", 1]])) // {world: 545259520, other: 27262976}
 */
export function workerBytes(counts) {
  let world = 0, other = 0;
  for (const [label, n] of counts) {
    if (!(label in WORKER_MIB) && !reportedUnknown.has(label)) { reportedUnknown.add(label); console.error(`Memory ledger: no measured size for "${label}"; counting ${UNKNOWN_WORKER_MIB} MiB each. Add it to budget/limits.js WORKER_MIB.`); }
    const bytes = n * (WORKER_MIB[label] ?? UNKNOWN_WORKER_MIB) * MIB;
    if (label === "world mesh worker") world += bytes; else other += bytes;
  }
  return {world, other};
}

/**
 * Command. Declares every reader on a ledger.
 *
 * @param {import("./ledger.js").Ledger} ledger
 * @param {import("../game.js").Game} g
 */
export function declareSources(ledger, g) {
  const world = () => g.world?.memory();
  ledger.declare("workers", "world workers", () => workerBytes(liveWorkers()).world);
  ledger.declare("workers", "other workers", () => workerBytes(liveWorkers()).other);
  ledger.declare("workers", "worker arrays", () => { const w = world(); return w ? w.workers.held + w.workers.queued + (g.assemblies?.mesher.memory().held ?? 0) : 0; });
  ledger.declare("heap", "page heap", () => {
    const reported = performance.memory?.usedJSHeapSize; // Chromium only: Safari and Firefox say nothing, so the measured constant stands in
    const w = world();
    return reported === undefined ? PART_MIB.pageHeap * MIB : pageHeapMiB(reported / MIB, w ? (w.blocks + w.light + w.layers + w.sites + w.shelf) / MIB : 0) * MIB;
  });
  ledger.declare("arrays", "world blocks, light, shelf", () => { const w = world(); return w ? w.blocks + w.light + w.sites + w.shelf : 0; });
  ledger.declare("arrays", "mesh copies kept per section", () => world()?.layers ?? 0);
  // The joined buffers of the renderer and their GPU copy are each about the size of the copies kept per section: 0.82 MiB a column each (settings.js MESHED_COLUMN_MIB).
  ledger.declare("gpu", "mesh buffers (joined and on the GPU)", () => 2 * (world()?.layers ?? 0));
  ledger.declare("gpu", "far land", () => { const f = g.farTerrain.stats(); return f.bufferBytes + f.maskBytes; });
  ledger.declare("gpu", "render targets and textures", () => Object.values(g.renderer.gpuMemory()).reduce((n, b) => n + b, 0) + PART_MIB.gpuOther * MIB);
  ledger.declare("audio", "decoded recordings", () => g.audio.sampleBytes());
}
