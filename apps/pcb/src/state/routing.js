/**
 * Autorouting from the UI: the whole board in a worker (cancellable), or a single connection on the main thread (it is fast).
 * The router is basic: it finds grid paths with 45 degree turns and vias, never pushes other tracks aside. Hard boards may be left unrouted.
 */
import {app, commit, boardCopy, notify, fillsNow} from "./store.svelte.js";
import {cloneJson} from "../core/model.js";
import {placedPads} from "../core/board.js";
import {routeBetween} from "../route/autorouter.js";

let worker = null;

/** Query. Whether the router is working. @example isRouting() // false */
export const isRouting = () => worker !== null;

/** Command. Stop a routing run in progress; nothing is added to the board. */
export function cancelRouting() {
  if (!worker) return;
  worker.terminate();
  worker = null;
  app.routing = false;
  notify("Autorouting stopped");
}

/**
 * Command. Route every unrouted connection in a worker and add the result as one undoable step.
 * @param {{grid?: number, passes?: number}} options router options (grid in mm)
 * @returns {Promise<{routed: number, failed: number}>}
 */
export function autorouteAll(options = {}) {
  if (worker) throw new Error("The autorouter is already running.");
  const board = boardCopy(), custom = cloneJson(app.project.library.footprints);
  app.routing = true;
  notify("Autorouting...");
  return new Promise((resolve, reject) => {
    worker = new Worker(new URL("../route/worker.js", import.meta.url), {type: "module"});
    worker.onmessage = ({data}) => {
      worker.terminate(); worker = null; app.routing = false;
      const {tracks, vias, routed, failed} = data.result;
      commit("Autoroute", project => { project.board.tracks.push(...tracks); project.board.vias.push(...vias); });
      notify(failed.length ? `Routed ${routed} connections, ${failed.length} could not be routed. Move parts, change the grid, or route them by hand.` : `Routed all ${routed} connections`);
      resolve({routed, failed: failed.length});
    };
    worker.onerror = event => {
      worker.terminate(); worker = null; app.routing = false;
      const message = `The autorouter failed: ${event.message}`;
      notify(message);
      reject(new Error(message));
    };
    worker.postMessage({board, custom, options});
  });
}

/**
 * Command. Route one connection (a ratsnest line) around obstacles and add it. Returns false (with a message) when no path exists.
 * @param {{net: string, a: number[], b: number[], padA: object, padB: object}} rat ratsnest edge from the connectivity
 * @returns {boolean}
 */
export function routeConnection(rat) {
  const board = boardCopy(), custom = cloneJson(app.project.library.footprints), pads = placedPads(board, custom);
  const layer = rat.padA.layers.includes(app.pcb.activeLayer) ? app.pcb.activeLayer : rat.padA.layers[0];
  const found = routeBetween(board, custom, {net: rat.net, from: {x: rat.a[0], y: rat.a[1], layer}, to: {x: rat.b[0], y: rat.b[1]}, pads, fills: fillsNow()});
  if (!found) { notify(`No path found for ${rat.net}. Move a part or route it by hand.`); return false; }
  commit("Route connection", project => { project.board.tracks.push(...found.tracks); project.board.vias.push(...found.vias); });
  notify(`Routed ${rat.net}`);
  return true;
}
