// Browser stub for Node's "module" built-in (imported by the manifold loader behind a Node-only branch).
export function createRequire() {
  throw new Error('node:module is not available in the browser');
}
export default { createRequire };
