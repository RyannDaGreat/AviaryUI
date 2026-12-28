/*
 * Node's `path` module (POSIX flavour) for programs run in the JS runtime. Unlike ../paths.js, relative paths stay
 * relative and extname keeps its dot, as in Node. `makePath(cwd)` binds `resolve` to the program's working directory.
 */

/**
 * Pure function. Node's path.normalize: resolve "." and "..", collapse slashes; a relative path stays relative.
 *
 * @example normalize("a//b/../c/") // "a/c/"
 * @example normalize("../x/./y") // "../x/y"
 * @example normalize("/a/../../b") // "/b"
 * @example normalize("") // "."
 */
export function normalize(path) {
  if (path === "") return ".";
  const absolute = path.startsWith("/"), trailing = path.endsWith("/");
  const parts = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") { if (parts.length && parts.at(-1) !== "..") parts.pop(); else if (!absolute) parts.push(".."); }
    else parts.push(part);
  }
  const body = parts.join("/");
  if (absolute) return "/" + body + (trailing && body ? "/" : "");
  return (body || ".") + (trailing && body ? "/" : "");
}

/**
 * Pure function. Node's path.join.
 *
 * @example join("src", "lib", "../x.js") // "src/x.js"
 * @example join("/data", "a.csv") // "/data/a.csv"
 */
export function join(...parts) {
  const joined = parts.filter(part => part !== "").join("/");
  return joined ? normalize(joined) : ".";
}

/**
 * Pure function. Node's path.resolve with an explicit working directory (the last absolute part wins).
 *
 * @example resolveFrom("/src", "lib", "x.js") // "/src/lib/x.js"
 * @example resolveFrom("/src", "/data", "../a") // "/a"
 */
export function resolveFrom(cwd, ...parts) {
  let path = "";
  for (const part of [cwd, ...parts]) if (part) path = part.startsWith("/") ? part : `${path}/${part}`;
  const out = normalize(path);
  return out.length > 1 && out.endsWith("/") ? out.slice(0, -1) : out;
}

/**
 * Pure function. Node's path.dirname.
 *
 * @example dirname("/src/main.js") // "/src"
 * @example dirname("main.js") // "."
 */
export function dirname(path) {
  const trimmed = path.length > 1 ? path.replace(/\/+$/, "") : path;
  const at = trimmed.lastIndexOf("/");
  if (at < 0) return ".";
  return at === 0 ? "/" : trimmed.slice(0, at);
}

/**
 * Pure function. Node's path.basename, optionally removing a suffix.
 *
 * @example basename("/src/main.js") // "main.js"
 * @example basename("/src/main.js", ".js") // "main"
 */
export function basename(path, suffix) {
  const name = path.replace(/\/+$/, "").split("/").pop();
  return suffix && name.endsWith(suffix) && name !== suffix ? name.slice(0, -suffix.length) : name;
}

/**
 * Pure function. Node's path.extname: the extension with its dot; "" for none or a dotfile.
 *
 * @example extname("/a/b.test.ts") // ".ts"
 * @example extname(".bashrc") // ""
 */
export function extname(path) {
  const name = basename(path), at = name.lastIndexOf(".");
  return at <= 0 ? "" : name.slice(at);
}

/**
 * Pure function. Node's path.relative between two absolute paths.
 *
 * @example relativeFrom("/src/lib", "/src/data/a.csv") // "../data/a.csv"
 */
export function relativeFrom(from, to) {
  const a = from.split("/").filter(Boolean), b = to.split("/").filter(Boolean);
  let common = 0;
  while (common < a.length && common < b.length && a[common] === b[common]) common++;
  return [...Array(a.length - common).fill(".."), ...b.slice(common)].join("/");
}

/**
 * Pure function. Node's path.parse.
 *
 * @example parse("/src/main.js") // {root: "/", dir: "/src", base: "main.js", ext: ".js", name: "main"}
 */
export function parse(path) {
  const base = basename(path), ext = extname(path);
  return {root: path.startsWith("/") ? "/" : "", dir: path.includes("/") ? dirname(path) : "", base, ext, name: ext ? base.slice(0, -ext.length) : base};
}

/**
 * Pure function. Node's path.format.
 *
 * @example format({dir: "/src", name: "main", ext: ".js"}) // "/src/main.js"
 */
export function format({root = "", dir = "", base, name = "", ext = ""}) {
  const file = base ?? name + ext;
  return dir ? (dir.endsWith("/") ? dir + file : `${dir}/${file}`) : root + file;
}

/**
 * Near-pure function (reads the working directory through `getCwd` on each call). A Node `path` module object.
 *
 * @param {() => string} getCwd
 * @returns {object}
 *
 * @example makePath(() => "/src").resolve("x.js") // "/src/x.js"
 */
export function makePath(getCwd) {
  const path = {
    sep: "/", delimiter: ":", normalize, join, dirname, basename, extname, parse, format,
    isAbsolute: p => p.startsWith("/"),
    resolve: (...parts) => resolveFrom(getCwd(), ...parts),
    relative: (from, to) => relativeFrom(resolveFrom(getCwd(), from), resolveFrom(getCwd(), to)),
    toNamespacedPath: p => p,
  };
  path.posix = path;
  return path;
}
