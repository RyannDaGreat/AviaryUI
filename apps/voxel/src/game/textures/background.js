/**
 * The tile array painted on a worker thread (textures/painter.worker.js), so the page keeps drawing its loading bar while the blocks get their art.
 */
import {watchWorker} from "../health.js";

/**
 * Command (starts a thread; the worker ends after its one answer). Paints the whole tile array, as paintTileArray() returns it.
 *
 * @returns {Promise<{data: Uint8Array, layout: object, materials: Uint8Array}>} the same value paintTileArray() makes on the page's own thread
 * @throws {Error} (the promise rejects) when the worker's script does not load or throws; the page also shows the fault (health.js)
 */
export function paintTileArrayInWorker() {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./painter.worker.js", import.meta.url), {type: "module"});
    const stopWatching = watchWorker(worker, "tile painter worker");
    worker.onmessage = ({data}) => { stopWatching(); worker.terminate(); resolve(data); };
    worker.addEventListener("error", e => reject(new Error(`tile painter worker failed: ${e.message || "its script did not load"}`)));
    worker.postMessage(null);
  });
}
