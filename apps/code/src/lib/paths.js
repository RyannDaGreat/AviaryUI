/*
 * POSIX-style paths for the virtual file system. Every workspace path is absolute and starts at "/" (the workspace root).
 * All functions here are pure.
 */

/**
 * Pure function. Normalise a path: collapse "//", resolve "." and "..", drop a trailing slash. Never climbs above "/".
 *
 * @param {string} path - Absolute or relative path
 * @returns {string} Absolute path starting with "/"
 *
 * @example normalize("/a//b/./c/../d/") // "/a/b/d"
 * @example normalize("../../x") // "/x"
 */
export function normalize(path) {
  const parts = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") parts.pop(); else parts.push(part);
  }
  return "/" + parts.join("/");
}

/**
 * Pure function. Resolve `path` against the directory `cwd` (like `cd` in a shell).
 *
 * @param {string} cwd - Absolute directory
 * @param {string} path - Absolute or relative path
 * @returns {string}
 *
 * @example resolve("/src", "../index.html") // "/index.html"
 * @example resolve("/src", "/data/a.csv") // "/data/a.csv"
 * @example resolve("/src", "lib/x.js") // "/src/lib/x.js"
 */
export function resolve(cwd, path) {
  return normalize(path.startsWith("/") ? path : `${cwd}/${path}`);
}

/**
 * Pure function. The parent directory of a path.
 *
 * @example dirname("/src/main.js") // "/src"
 * @example dirname("/main.js") // "/"
 * @example dirname("/") // "/"
 */
export function dirname(path) {
  const at = path.lastIndexOf("/");
  return at <= 0 ? "/" : path.slice(0, at);
}

/**
 * Pure function. The last part of a path.
 *
 * @example basename("/src/main.js") // "main.js"
 * @example basename("/") // ""
 */
export function basename(path) {
  return path.slice(path.lastIndexOf("/") + 1);
}

/**
 * Pure function. The extension of a path, lower case, without the dot; "" if none. A leading dot is a hidden name, not an
 * extension.
 *
 * @example extname("/a/Game.JS") // "js"
 * @example extname("/.gitignore") // ""
 * @example extname("/Makefile") // ""
 */
export function extname(path) {
  const name = basename(path), at = name.lastIndexOf(".");
  return at <= 0 ? "" : name.slice(at + 1).toLowerCase();
}

/**
 * Pure function. Join path parts and normalise.
 *
 * @example join("/src", "lib", "x.js") // "/src/lib/x.js"
 * @example join("/", "a") // "/a"
 */
export function join(...parts) {
  return normalize(parts.join("/"));
}

/**
 * Pure function. Whether `path` is `dir` or inside it.
 *
 * @example isInside("/src/a.js", "/src") // true
 * @example isInside("/srcx/a.js", "/src") // false
 * @example isInside("/anything", "/") // true
 */
export function isInside(path, dir) {
  return dir === "/" || path === dir || path.startsWith(dir + "/");
}

/**
 * Pure function. `path` written relative to the directory `from`.
 *
 * @example relative("/src", "/src/lib/x.js") // "lib/x.js"
 * @example relative("/src/lib", "/index.html") // "../../index.html"
 * @example relative("/", "/a.txt") // "a.txt"
 */
export function relative(from, path) {
  const a = from.split("/").filter(Boolean), b = path.split("/").filter(Boolean);
  let common = 0;
  while (common < a.length && common < b.length && a[common] === b[common]) common++;
  return [...Array(a.length - common).fill(".."), ...b.slice(common)].join("/") || ".";
}
