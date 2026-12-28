/**
 * Main-thread side of world generation: starts the worker, reports progress, and rebuilds a World from the transferred arrays.
 */
import {World} from "./world.js";

/**
 * Command (starts a worker). Generate a world in a worker.
 *
 * @param {{seed: number|string, size?: string, width?: number, height?: number}} options
 * @param {(stageIndex: number, stageCount: number, label: string, fraction: number) => void} [onProgress]
 * @returns {Promise<World>} rejects with the worker's error message
 */
export function generateWorldInWorker(options, onProgress) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./genWorker.js", import.meta.url), {type: "module"});
    worker.onmessage = ({data}) => {
      if (data.type === "progress") { onProgress?.(data.index, data.count, data.label, data.fraction); return; }
      worker.terminate();
      if (data.type === "error") { reject(new Error(`World generation failed: ${data.message}\n${data.stack}`)); return; }
      const world = new World(data.width, data.height, data.seed);
      for (const [key, array] of Object.entries(data.arrays)) world[key].set(array);
      world.meta = data.meta;
      world.chests = new Map(data.chests);
      world.signs = new Map(data.signs);
      world.finishGeneration();
      resolve(world);
    };
    worker.onerror = (e) => { worker.terminate(); reject(new Error(`World worker crashed: ${e.message}`)); };
    worker.postMessage(options);
  });
}
