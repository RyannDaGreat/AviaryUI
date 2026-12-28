/*
 * Applying a program's file changes (sent by the runtime workers) to the workspace Vfs, so they show in the explorer at once.
 */
import {looksLikeText} from "../vfs.svelte.js";

const decoder = new TextDecoder();

/**
 * Command. Apply one change from a runtime worker to the Vfs.
 *
 * @param {import("../vfs.svelte.js").Vfs} vfs
 * @param {{op: "write", path: string, data: string | Uint8Array} | {op: "mkdir" | "remove", path: string} | {op: "rename", from: string, to: string}} change
 */
export function applyFsChange(vfs, change) {
  switch (change.op) {
    case "write": {
      const {data} = change;  // text stays text in the editor; bytes that look like text (Python writes bytes) become text too
      vfs.write(change.path, typeof data === "string" || !looksLikeText(data) ? data : decoder.decode(data));
      return;
    }
    case "mkdir": return vfs.mkdir(change.path);
    case "remove": if (vfs.exists(change.path)) vfs.remove(change.path); return;
    case "rename":
      if (vfs.isFile(change.to)) vfs.remove(change.to);  // Node's rename replaces an existing file
      return vfs.rename(change.from, change.to);
    default: throw new Error(`Unknown file change: ${change.op}`);
  }
}
