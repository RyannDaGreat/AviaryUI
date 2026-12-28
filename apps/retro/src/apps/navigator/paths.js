/*
  Link resolution for Waddle Navigator: page links and image sources are paths on the virtual disk, relative to the
  page's folder unless they start with "/".
*/
import {splitPath} from "../../os/vfs.js";
export {joinPath, dirname, basename} from "../../os/vfs.js";

/**
 * Pure function. Resolves a link against a folder; ".." climbs, "." stays, a leading "/" starts at the root.
 *
 * Examples:
 *   resolvePath("market.htm", "/Web")              // "/Web/market.htm"
 *   resolvePath("../Pictures/a.png", "/Web")       // "/Pictures/a.png"
 *   resolvePath("/Music/Krill Funk.tune", "/Web")  // "/Music/Krill Funk.tune"
 */
export function resolvePath(link, folder) {
  const names = link.startsWith("/") ? [] : splitPath(folder);
  for (const name of decodeURIComponent(link).split("/").filter(Boolean)) {
    if (name === "..") names.pop();
    else if (name !== ".") names.push(name);
  }
  return "/" + names.join("/");
}
