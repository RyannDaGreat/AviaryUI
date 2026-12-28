/**
 * Stand-in for Node's "node:module" in the browser build. Verovio's Emscripten glue imports it for a branch that only runs
 * under Node (to find files); the browser branch never calls it. Reaching it here is a bug, so it throws.
 */
export function createRequire() {
  throw new Error("node:module is not available in the browser");
}
