/**
 * Stand-in for Node built-ins. @tracespace/core lazily imports node:fs/promises and node:path to read files from disk;
 * the browser build never takes that path (we pass text in), so the import only needs to resolve.
 * Command. Throws, so a call that does reach it fails loudly.
 */
const unavailable = () => { throw new Error("Node file access is not available in the browser"); };
export const readFile = unavailable;
export const basename = unavailable;
export default {readFile, basename};
