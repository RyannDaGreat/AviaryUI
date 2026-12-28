/** Zip bundles of exported files (fflate). */
import {zipSync} from "fflate";

const STORE = 0;  // PNG is already deflated: compressing it again only costs time
const DEFLATE = 6;  // fflate's default level

/**
 * Query (reads the blobs). A zip archive of named files.
 *
 * Args:
 *     files ({name: string, blob: Blob}[]): names must be unique
 *
 * Returns:
 *     Promise<Blob> application/zip
 *
 * Examples:
 *     >>> // (await zipFiles([{name: "a.svg", blob: new Blob(["<svg/>"])}])).type → "application/zip"
 */
export async function zipFiles(files) {
  const entries = {};
  for (const {name, blob} of files) {
    if (name in entries) throw new Error(`Two files in the zip are both called ${name}.`);
    entries[name] = [new Uint8Array(await blob.arrayBuffer()), {level: name.endsWith(".png") ? STORE : DEFLATE}];
  }
  return new Blob([zipSync(entries)], {type: "application/zip"});
}
