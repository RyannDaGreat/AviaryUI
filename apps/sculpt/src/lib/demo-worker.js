/**
 * Web Worker. Builds a demo sculpt off the main thread: receives {seq, id}, answers {seq, mesh, ms} (arrays are
 * transferred, not copied) or {seq, error}.
 */
import {buildDemo} from "../geometry/demos.js";

self.onmessage = ({data: {seq, id}}) => {
  const start = performance.now();
  try {
    const mesh = buildDemo(id);
    const transfer = [mesh.positions.buffer, mesh.indices.buffer, mesh.colors?.buffer].filter(Boolean);
    self.postMessage({seq, mesh, ms: performance.now() - start}, transfer);
  } catch (error) {
    self.postMessage({seq, error: `${error.message}\n${error.stack}`});
  }
};
