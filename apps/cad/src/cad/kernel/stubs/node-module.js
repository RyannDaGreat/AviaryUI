/**
 * Stand-in for Node's "node:module" in the browser build. planegcs and OpenCascade's Emscripten glue name it in a branch
 * that only runs under Node (to find files); the browser branch never calls it. Reaching it here is a bug, so it throws.
 */
export function createRequire() {
  throw new Error("node:module is not available in the browser");
}
