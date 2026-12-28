/** Module Worker: runs one build off the main thread. Receives {files, assets}, posts stage/result/error messages. */
import { buildSketch } from './builder.js';
import { REGISTRY } from '../libs/registry.js';

self.addEventListener('message', async (event) => {
  const { files, assets } = event.data;
  try {
    const result = await buildSketch({ files, assets, libraries: REGISTRY, onStage: (name) => self.postMessage({ type: 'stage', name }) });
    self.postMessage({ type: 'result', result });
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error?.message ?? error), stack: error?.stack ?? '' });
  }
});
