/**
 * Web Worker: runs the world generator off the main thread and sends progress, then the finished arrays (transferred, not copied).
 * Messages in: {seed, size, width?, height?}. Messages out: {type: "progress", index, count, label, fraction} then {type: "done", ...} or {type: "error", message}.
 */
import {generateWorld} from "./gen/index.js";

self.onmessage = ({data}) => {
  try {
    const world = generateWorld({...data, onProgress: (index, count, label, fraction) => self.postMessage({type: "progress", index, count, label, fraction})});
    const arrays = {tile: world.tile, wall: world.wall, liq: world.liq, liqType: world.liqType, shape: world.shape, frame: world.frame};
    self.postMessage(
      {type: "done", width: world.width, height: world.height, seed: world.seed, arrays, meta: world.meta, chests: [...world.chests], signs: [...world.signs]},
      Object.values(arrays).map(a => a.buffer),
    );
  } catch (e) {
    self.postMessage({type: "error", message: e.message, stack: e.stack});
  }
};
