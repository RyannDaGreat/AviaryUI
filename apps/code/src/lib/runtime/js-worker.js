/*
 * The JS runtime's module worker: runs a workspace file like Node would, off the page's thread.
 *
 * Each file is transformed with sucrase (TypeScript, JSX, and ES `import`/`export` -> CommonJS, keeping line numbers) and
 * evaluated in a function wrapper named after its workspace path (sourceURL), so stack traces point at workspace files.
 * `require` resolves relative paths, `index.*`, JSON and /node_modules packages over the snapshot, with a module cache
 * that handles cycles like Node. Built-ins: fs (+ fs/promises), path, process, util, events, os, buffer, timers, assert,
 * crypto. fs writes change the worker's copy of the files and are sent to the page, which applies them to the Vfs.
 *
 * Messages in:  {type: "run", path, args, cwd, files, dirs, tty, cols}
 *               {type: "repl-start", cwd, files, dirs, tty, cols}, {type: "repl-eval", code}
 * Messages out: {type: "out", segments}, {type: "fs", op: {op: "write"|"mkdir"|"remove"|"rename", ...}},
 *               {type: "exit", code}, {type: "repl-done"}
 */
import {transform} from "sucrase";
import {init as lexerReady, parse as lexModule} from "es-module-lexer";
import {Buffer} from "buffer";
import {inspect, formatWith} from "./inspect.js";
import {makePath, resolveFrom, dirname, extname} from "./node-path.js";
import {createOutputBatcher} from "./batcher.js";
import {boxTable} from "../terminal/text.js";

const SOURCE_SCHEME = "workspace://";  // sourceURL prefix of workspace modules, so their stack frames can be told apart
const EXTENSIONS = [".js", ".ts", ".mjs", ".cjs", ".json", ".tsx", ".jsx"];
const UNAVAILABLE = ["child_process", "cluster", "dgram", "dns", "http", "http2", "https", "net", "readline", "tls", "tty", "vm", "worker_threads", "zlib", "stream"];
const NODE_VERSION = "v24.0.0";  // the Node API level these built-ins imitate

const batcher = createOutputBatcher(message => postMessage(message));
const nativeTimers = {setTimeout: setTimeout.bind(globalThis), setInterval: setInterval.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis), clearInterval: clearInterval.bind(globalThis)};  // bound: called as methods of this object they would throw "Illegal invocation"
let env = null;  // the current program's environment (see createEnvironment)

class ExitSignal { constructor(code) { this.code = code; } }

// ---------------------------------------------------------------------------------------------------------------- files

/**
 * Command. The worker's copy of the workspace: a Map of files and a Set of directories. Every change is posted to the page.
 *
 * @param {Record<string, string | Uint8Array>} files
 * @param {string[]} dirs
 */
function createFileStore(files, dirs) {
  const store = {files: new Map(Object.entries(files)), dirs: new Set(["/"])};
  const addParents = path => { for (let dir = dirname(path); !store.dirs.has(dir); dir = dirname(dir)) store.dirs.add(dir); };
  for (const dir of dirs) { store.dirs.add(dir); addParents(dir); }
  for (const path of store.files.keys()) addParents(path);
  return store;
}

/** Pure function. A Node-style fs error, e.g. "ENOENT: no such file or directory, open '/x.txt'". */
function fsError(code, syscall, path) {
  const text = {ENOENT: "no such file or directory", EEXIST: "file already exists", EISDIR: "illegal operation on a directory",
    ENOTDIR: "not a directory", ENOTEMPTY: "directory not empty"}[code];
  return Object.assign(new Error(`${code}: ${text}, ${syscall} '${path}'`), {code, syscall, path, errno: -1});
}

/** Pure function. A Stats-like object. */
function makeStats(kind, size, mtimeMs) {
  const time = new Date(mtimeMs);
  return {size, mtimeMs, mtime: time, ctime: time, atime: time, birthtime: time, mode: kind === "dir" ? 0o40755 : 0o100644,
    isFile: () => kind === "file", isDirectory: () => kind === "dir", isSymbolicLink: () => false};
}

/** Pure function. The text encoding named by an fs options argument ("utf8", {encoding}), or null for bytes. */
function encodingOf(options) {
  return typeof options === "string" ? options : options?.encoding ?? null;
}

/** Command. Node's fs module over the file store; writes are posted to the page. */
function makeFs(store, getCwd) {
  const abs = path => resolveFrom(getCwd(), String(path instanceof URL ? path.pathname : path));
  const post = op => postMessage({type: "fs", op});
  const mtimes = new Map();
  const requireDir = (path, syscall, original) => { if (!store.dirs.has(dirname(path))) throw fsError("ENOENT", syscall, original); };
  const toStored = data => typeof data === "string" ? data : new Uint8Array(data.buffer ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : data);

  const fs = {
    constants: {F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1},
    existsSync: path => store.files.has(abs(path)) || store.dirs.has(abs(path)),
    readFileSync(path, options) {
      const at = abs(path);
      if (store.dirs.has(at)) throw fsError("EISDIR", "read", path);
      if (!store.files.has(at)) throw fsError("ENOENT", "open", path);
      const data = store.files.get(at), encoding = encodingOf(options);
      if (encoding && typeof data === "string" && /^utf-?8$/i.test(encoding)) return data;
      const buffer = Buffer.from(data);
      return encoding ? buffer.toString(encoding) : buffer;
    },
    writeFileSync(path, data, options) {
      const at = abs(path);
      if (store.dirs.has(at)) throw fsError("EISDIR", "open", path);
      requireDir(at, "open", path);
      const encoding = encodingOf(options);
      const stored = typeof data === "string" && encoding && !/^utf-?8$/i.test(encoding) ? toStored(Buffer.from(data, encoding)) : toStored(typeof data === "string" || ArrayBuffer.isView(data) ? data : String(data));
      store.files.set(at, stored); mtimes.set(at, Date.now());
      post({op: "write", path: at, data: stored});
    },
    appendFileSync(path, data, options) {
      const at = abs(path), old = store.files.get(at);
      if (old === undefined) return fs.writeFileSync(path, data, options);
      if (typeof old === "string" && typeof data === "string") return fs.writeFileSync(path, old + data);
      fs.writeFileSync(path, Buffer.concat([Buffer.from(old), Buffer.from(data)]));
    },
    readdirSync(path, options) {
      const at = abs(path);
      if (store.files.has(at)) throw fsError("ENOTDIR", "scandir", path);
      if (!store.dirs.has(at)) throw fsError("ENOENT", "scandir", path);
      const names = new Map();
      for (const file of store.files.keys()) if (dirname(file) === at) names.set(file.slice(at.length + (at === "/" ? 0 : 1)), "file");
      for (const dir of store.dirs) if (dir !== "/" && dirname(dir) === at) names.set(dir.slice(at.length + (at === "/" ? 0 : 1)), "dir");
      const sorted = [...names.keys()].sort();
      if (!options?.withFileTypes) return sorted;
      return sorted.map(name => ({name, parentPath: at, path: at, isFile: () => names.get(name) === "file", isDirectory: () => names.get(name) === "dir", isSymbolicLink: () => false}));
    },
    mkdirSync(path, options) {
      const at = abs(path), recursive = typeof options === "object" && options?.recursive;
      if (store.files.has(at)) throw fsError("EEXIST", "mkdir", path);
      if (store.dirs.has(at)) { if (recursive) return undefined; throw fsError("EEXIST", "mkdir", path); }
      if (!recursive) requireDir(at, "mkdir", path);
      let first = at;
      for (let dir = at; !store.dirs.has(dir); dir = dirname(dir)) { first = dir; store.dirs.add(dir); }
      post({op: "mkdir", path: at});
      return recursive ? first : undefined;
    },
    statSync(path, options) {
      const at = abs(path);
      if (store.dirs.has(at)) return makeStats("dir", 0, 0);
      if (store.files.has(at)) { const data = store.files.get(at); return makeStats("file", typeof data === "string" ? Buffer.byteLength(data) : data.length, mtimes.get(at) ?? 0); }
      if (options?.throwIfNoEntry === false) return undefined;
      throw fsError("ENOENT", "stat", path);
    },
    unlinkSync(path) {
      const at = abs(path);
      if (store.dirs.has(at)) throw fsError("EISDIR", "unlink", path);
      if (!store.files.delete(at)) throw fsError("ENOENT", "unlink", path);
      post({op: "remove", path: at});
    },
    rmSync(path, options = {}) {
      const at = abs(path);
      if (store.files.delete(at)) return post({op: "remove", path: at});
      if (!store.dirs.has(at)) { if (options.force) return; throw fsError("ENOENT", "rm", path); }
      if (!options.recursive) throw Object.assign(new Error(`Path is a directory: rm returned EISDIR (is a directory) ${path}`), {code: "ERR_FS_EISDIR"});
      removeTree(at);
      post({op: "remove", path: at});
    },
    rmdirSync(path, options = {}) {
      const at = abs(path);
      if (!store.dirs.has(at)) throw fsError(store.files.has(at) ? "ENOTDIR" : "ENOENT", "rmdir", path);
      if (!options.recursive && fs.readdirSync(at).length) throw fsError("ENOTEMPTY", "rmdir", path);
      removeTree(at);
      post({op: "remove", path: at});
    },
    renameSync(from, to) {
      const a = abs(from), b = abs(to);
      if (!store.files.has(a) && !store.dirs.has(a)) throw fsError("ENOENT", "rename", from);
      requireDir(b, "rename", to);
      for (const [key, value] of [...store.files]) if (key === a || key.startsWith(a + "/")) { store.files.delete(key); store.files.set(b + key.slice(a.length), value); }
      for (const key of [...store.dirs]) if (key === a || key.startsWith(a + "/")) { store.dirs.delete(key); store.dirs.add(b + key.slice(a.length)); }
      post({op: "rename", from: a, to: b});
    },
    copyFileSync(from, to) { fs.writeFileSync(to, fs.readFileSync(from)); },
    accessSync(path) { if (!fs.existsSync(path)) throw fsError("ENOENT", "access", path); },
    realpathSync: path => abs(path),
  };
  fs.lstatSync = fs.statSync;
  const removeTree = at => {
    for (const key of [...store.files.keys()]) if (key.startsWith(at + "/")) store.files.delete(key);
    for (const key of [...store.dirs]) if (key === at || key.startsWith(at + "/")) store.dirs.delete(key);
  };
  const asyncNames = ["readFile", "writeFile", "appendFile", "readdir", "mkdir", "stat", "lstat", "unlink", "rm", "rmdir", "rename", "copyFile", "access", "realpath"];
  fs.promises = Object.fromEntries(asyncNames.map(name => [name, async (...args) => fs[`${name}Sync`](...args)]));
  for (const name of asyncNames) {
    fs[name] = (...args) => {  // Node's callback style: the result arrives on a later turn, as from real I/O
      const callback = args.pop();
      if (typeof callback !== "function") throw new TypeError(`The "cb" argument of fs.${name} must be a function`);
      let result, error = null;
      try { result = fs[`${name}Sync`](...args); } catch (caught) { error = caught; }
      setTimeout(() => callback(error, result), 0);
    };
  }
  fs.exists = (path, callback) => setTimeout(() => callback(fs.existsSync(path)), 0);
  return fs;
}

// ------------------------------------------------------------------------------------------------------- small modules

/** Command. A minimal Node EventEmitter class. */
function makeEventEmitter() {
  class EventEmitter {
    #listeners = new Map();
    on(name, listener) { if (!this.#listeners.has(name)) this.#listeners.set(name, []); this.#listeners.get(name).push(listener); return this; }
    once(name, listener) { const wrapper = (...args) => { this.off(name, wrapper); listener.apply(this, args); }; wrapper.listener = listener; return this.on(name, wrapper); }
    off(name, listener) { const list = this.#listeners.get(name) ?? []; const at = list.findIndex(l => l === listener || l.listener === listener); if (at >= 0) list.splice(at, 1); return this; }
    emit(name, ...args) {
      const list = [...(this.#listeners.get(name) ?? [])];
      if (name === "error" && !list.length) throw args[0] instanceof Error ? args[0] : new Error(`Unhandled error. (${inspect(args[0])})`);
      for (const listener of list) listener.apply(this, args);
      return list.length > 0;
    }
    removeAllListeners(name) { if (name === undefined) this.#listeners.clear(); else this.#listeners.delete(name); return this; }
    listenerCount(name) { return this.#listeners.get(name)?.length ?? 0; }
    listeners(name) { return [...(this.#listeners.get(name) ?? [])]; }
    eventNames() { return [...this.#listeners.keys()]; }
  }
  EventEmitter.prototype.addListener = EventEmitter.prototype.on;
  EventEmitter.prototype.removeListener = EventEmitter.prototype.off;
  EventEmitter.EventEmitter = EventEmitter;
  EventEmitter.once = (emitter, name) => new Promise(resolve => emitter.once(name, (...args) => resolve(args)));
  return EventEmitter;
}

/** Command. Node's assert module (the common functions). */
function makeAssert() {
  const fail = (message, fallback) => { throw Object.assign(new Error(message ?? fallback), {name: "AssertionError", code: "ERR_ASSERTION"}); };
  const assert = (value, message) => { if (!value) fail(message, `The expression evaluated to a falsy value:\n\n  assert(${inspect(value)})`); };
  const same = (a, b) => inspect(a, {depth: Infinity}) === inspect(b, {depth: Infinity});
  Object.assign(assert, {
    ok: assert,
    equal: (a, b, message) => { if (a != b) fail(message, `${inspect(a)} == ${inspect(b)}`); },
    notEqual: (a, b, message) => { if (a == b) fail(message, `${inspect(a)} != ${inspect(b)}`); },
    strictEqual: (a, b, message) => { if (!Object.is(a, b)) fail(message, `Expected values to be strictly equal:\n\n${inspect(a)} !== ${inspect(b)}`); },
    notStrictEqual: (a, b, message) => { if (Object.is(a, b)) fail(message, `Expected "actual" to be strictly unequal to: ${inspect(b)}`); },
    deepStrictEqual: (a, b, message) => { if (!same(a, b)) fail(message, `Expected values to be strictly deep-equal:\n${inspect(a)}\n\nshould equal\n\n${inspect(b)}`); },
    throws: (fn, _expected, message) => { try { fn(); } catch { return; } fail(message, "Missing expected exception."); },
    fail: message => fail(message, "Failed"),
  });
  assert.deepEqual = assert.deepStrictEqual;
  assert.strict = assert;
  return assert;
}

/** Command. The `process` object of a program. */
function makeProcess({argv, cwd, tty, cols, EventEmitter}) {
  const process = new EventEmitter();
  let workingDir = cwd;
  const stream = name => ({write: (text, ...rest) => { batcher.write(name, typeof text === "string" ? text : Buffer.from(text).toString()); rest.find(arg => typeof arg === "function")?.(); return true; },
    isTTY: tty, columns: cols, rows: 24, on: () => {}, once: () => {}, end: () => {}});
  const started = performance.now();
  const hrtime = (previous) => {
    const now = performance.now(), seconds = Math.floor(now / 1000), nanos = Math.round((now % 1000) * 1e6);
    if (!previous) return [seconds, nanos];
    let ds = seconds - previous[0], dn = nanos - previous[1];
    if (dn < 0) { ds--; dn += 1e9; }
    return [ds, dn];
  };
  hrtime.bigint = () => BigInt(Math.round(performance.now() * 1e6));
  Object.assign(process, {
    argv, argv0: "node", execArgv: [], env: {HOME: "/", PWD: cwd, USER: "penguin", TERM: "xterm-256color", NODE_ENV: "development"},
    platform: "browser", arch: "wasm", version: NODE_VERSION, versions: {node: NODE_VERSION.slice(1)}, pid: 1, title: "node",
    exitCode: undefined, stdout: stream("stdout"), stderr: stream("stderr"),
    stdin: {isTTY: false, on() { throw new Error("process.stdin is not available in this terminal; pass values with process.argv"); }},
    cwd: () => workingDir,
    chdir: dir => { workingDir = resolveFrom(workingDir, dir); },
    exit: code => { throw new ExitSignal(code ?? process.exitCode ?? 0); },
    nextTick: (fn, ...args) => queueMicrotask(() => fn(...args)),
    hrtime, uptime: () => (performance.now() - started) / 1000,
    memoryUsage: () => ({rss: 0, heapTotal: 0, heapUsed: 0, external: 0, arrayBuffers: 0}),
    emitWarning: warning => batcher.write("stderr", `(node) Warning: ${warning}\n`),
  });
  return process;
}

/** Command. The console of a program: Node-like formatting, colours on a terminal, live output. */
function makeConsole({tty, cleanStack}) {
  let indent = "";
  const counts = new Map(), timers = new Map();
  const colour = (text, code) => tty ? `\x1b[${code}m${text}\x1b[39m` : text;
  const print = (stream, text, code) => {
    const body = indent ? text.replace(/^/gm, indent) : text;
    batcher.write(stream, (code ? colour(body, code) : body) + "\n");
  };
  const options = {colors: tty, cleanStack};
  const plain = {colors: false, cleanStack};
  const format = (args, opts = options) => formatWith(opts, ...args);
  const ms = start => { const elapsed = performance.now() - start; return elapsed < 1000 ? `${elapsed.toFixed(3)}ms` : `${(elapsed / 1000).toFixed(3)}s`; };
  const console = {
    log: (...args) => print("stdout", format(args)),
    error: (...args) => print("stderr", format(args, plain), 31),
    warn: (...args) => print("stderr", format(args, plain), 33),
    dir: (value, opts = {}) => print("stdout", inspect(value, {...options, ...opts})),
    trace: (...args) => print("stderr", `Trace${args.length ? ": " + format(args, plain) : ""}\n${cleanStack(new Error().stack).split("\n").slice(1).join("\n")}`),
    assert: (value, ...args) => { if (!value) print("stderr", `Assertion failed${args.length ? ": " + format(args, plain) : ""}`, 31); },
    count: (label = "default") => { counts.set(label, (counts.get(label) ?? 0) + 1); print("stdout", `${label}: ${counts.get(label)}`); },
    countReset: (label = "default") => counts.delete(label),
    time: (label = "default") => timers.set(label, performance.now()),
    timeLog: (label = "default", ...args) => print("stdout", [`${label}: ${ms(timers.get(label))}`, ...args.map(arg => inspect(arg, options))].join(" ")),
    timeEnd: (label = "default") => { if (!timers.has(label)) return print("stderr", `Warning: No such label '${label}' for console.timeEnd()`, 33); print("stdout", `${label}: ${ms(timers.get(label))}`); timers.delete(label); },
    group: (...args) => { if (args.length) print("stdout", format(args)); indent += "  "; },
    groupEnd: () => { indent = indent.slice(2); },
    table: (data, columns) => print("stdout", consoleTable(data, columns, options)),
    clear: () => { if (tty) batcher.write("stdout", "\x1b[H\x1b[2J\x1b[3J"); },
  };
  console.info = console.log; console.debug = console.log; console.dirxml = console.log; console.groupCollapsed = console.group;
  return console;
}

/** Pure function. console.table's text: a box table of rows (index) by columns (keys of the rows, or "Values"). */
function consoleTable(data, columns, options) {
  if (data === null || typeof data !== "object") return formatWith(options, data);
  const entries = data instanceof Map ? [...data] : Object.entries(data);
  const keys = [];
  let hasValues = false;
  for (const [, row] of entries) {
    if (row !== null && typeof row === "object") { for (const key of Object.keys(row)) if (!keys.includes(key)) keys.push(key); }
    else hasValues = true;
  }
  const shown = columns ?? keys;
  const cell = value => value === undefined ? "" : inspect(value, {...options, depth: 1});
  const header = ["(index)", ...shown, ...(hasValues ? ["Values"] : [])];
  const rows = entries.map(([index, row]) => [String(index), ...shown.map(key => row !== null && typeof row === "object" ? cell(row[key]) : ""),
    ...(hasValues ? [row !== null && typeof row === "object" ? "" : cell(row)] : [])]);
  return boxTable(header, rows);
}

// ------------------------------------------------------------------------------------------------------------- modules

/**
 * Pure function. Keep an error stack's workspace frames (paths without the scheme) and drop the runtime's own frames.
 *
 * @example cleanStack("Error: x\n    at f (workspace:///src/a.js:3:9)\n    at run (http://h/js-worker.js:9:1)")
 * // "Error: x\n    at f (/src/a.js:3:9)"
 */
export function cleanStack(stack) {
  const lines = String(stack).split("\n");
  const isFrame = line => /^\s+at\s/.test(line) || /@.*:\d+:\d+$/.test(line);
  const head = lines.filter((line, i) => !isFrame(line) && lines.slice(0, i).every(prior => !isFrame(prior)));
  const frames = lines.slice(head.length).filter(line => line.includes(SOURCE_SCHEME)).map(line => line.replaceAll(SOURCE_SCHEME, ""));
  return [...head, ...frames].join("\n");
}

/** Pure function. The sucrase transforms a file needs (before the import transform) from its extension. */
function syntaxTransforms(path) {
  const ext = extname(path);
  return ext === ".ts" || ext === ".mts" || ext === ".cts" ? ["typescript"] : ext === ".tsx" ? ["typescript", "jsx"] : ext === ".jsx" ? ["jsx"] : [];
}

/**
 * Near-pure function (uses the sucrase parser and the module lexer). Turn a workspace file into a CommonJS function body,
 * keeping line numbers. ES module syntax becomes require/exports; plain scripts stay sloppy-mode like Node's CommonJS.
 */
function toCommonJs(path, source) {
  const options = {filePath: path, production: true, disableESTransforms: true, keepUnusedImports: false};
  const syntax = syntaxTransforms(path);
  const stripped = syntax.length ? transform(source, {...options, transforms: syntax}).code : source;
  let isModule = extname(path) === ".mjs";
  if (!isModule) {
    try { isModule = lexModule(stripped)[3]; }
    catch (error) { if (!/^Parse error/.test(error.message)) throw error; isModule = true; }  // a syntax error: the import transform's parser reports it with its line
  }
  return isModule ? transform(stripped, {...options, transforms: ["imports"]}).code : stripped;
}

/** Command. Read a JSON or code module from the store and run it, filling `module.exports`. Returns a promise for the entry. */
function evaluate(module, isEntry) {
  const source = env.store.files.get(module.filename);
  const text = typeof source === "string" ? source : new TextDecoder().decode(source);
  if (extname(module.filename) === ".json") {
    try { module.exports = JSON.parse(text); }
    catch (error) { throw new SyntaxError(`${module.filename}: ${error.message}`); }
    return undefined;
  }
  let code;
  try { code = toCommonJs(module.filename, text); }
  catch (error) { throw Object.assign(new SyntaxError(`${error.message.replace(/\s*\((\d+):(\d+)\)$/, "")} (${module.filename}:${error.loc ? `${error.loc.line}:${error.loc.column + 1}` : "?"})`), {loc: error.loc, file: module.filename}); }
  const wrapper = `(${isEntry ? "async " : ""}function (exports, require, module, __filename, __dirname) {${code}\n})\n//# sourceURL=${SOURCE_SCHEME}${module.filename}`;
  const fn = (0, eval)(wrapper);
  return fn.call(module.exports, module.exports, makeRequire(dirname(module.filename), module.filename), module, module.filename, dirname(module.filename));
}

/** Query. The file a request resolves to (extension and index resolution, package.json "main"), or null. */
function resolveFile(base) {
  const {files} = env.store;
  if (files.has(base)) return base;
  for (const ext of EXTENSIONS) if (files.has(base + ext)) return base + ext;
  const manifest = files.get(`${base}/package.json`);
  if (manifest !== undefined) {
    const main = JSON.parse(typeof manifest === "string" ? manifest : new TextDecoder().decode(manifest)).main;
    if (main) { const found = resolveFile(resolveFrom(base, main)); if (found) return found; }
  }
  for (const ext of EXTENSIONS) if (files.has(`${base}/index${ext}`)) return `${base}/index${ext}`;
  return null;
}

/** Command. A `require` function for modules in `dir`. */
function makeRequire(dir, parentFile) {
  const require = request => {
    const name = request.replace(/^node:/, "");
    if (env.builtins[name]) return env.builtins[name];
    if (UNAVAILABLE.includes(name)) throw Object.assign(new Error(`The Node module '${name}' is not available in this browser terminal`), {code: "MODULE_NOT_FOUND"});
    const path = require.resolve(request);
    const cached = env.cache.get(path);
    if (cached) return cached.exports;
    const module = {id: path, filename: path, exports: {}, loaded: false, children: [], paths: [], require: null};
    env.cache.set(path, module);  // before running it, so a cycle gets the partly filled exports, as in Node
    try { evaluate(module, false); }
    catch (error) { env.cache.delete(path); throw error; }
    module.loaded = true;
    return module.exports;
  };
  require.resolve = request => {
    let found = null;
    if (/^(\.{1,2}(\/|$)|\/)/.test(request)) found = resolveFile(resolveFrom(dir, request));
    else for (let at = dir; !found; at = dirname(at)) { found = resolveFile(resolveFrom(at, "node_modules", request)); if (at === "/") break; }
    if (!found) throw Object.assign(new Error(`Cannot find module '${request}'${parentFile ? `\nRequire stack:\n- ${parentFile}` : ""}`), {code: "MODULE_NOT_FOUND"});
    return found;
  };
  require.cache = env ? Object.fromEntries(env.cache) : {};
  return require;
}

// -------------------------------------------------------------------------------------------------------- environment

/** Command. Set up a program's globals and built-in modules over a fresh file store. */
function createEnvironment({files, dirs, cwd, argv, tty, cols}) {
  const EventEmitter = makeEventEmitter();
  const process = makeProcess({argv, cwd, tty, cols, EventEmitter});
  const store = createFileStore(files, dirs);
  const fs = makeFs(store, () => process.cwd());
  const path = makePath(() => process.cwd());
  const util = {
    inspect: (value, options) => inspect(value, {cleanStack, ...options}),
    format: (...args) => formatWith({}, ...args),
    formatWithOptions: (options, ...args) => formatWith(options, ...args),
    promisify: fn => (...args) => new Promise((resolve, reject) => fn(...args, (error, value) => error ? reject(error) : resolve(value))),
    inherits: (child, parent) => { Object.setPrototypeOf(child.prototype, parent.prototype); Object.setPrototypeOf(child, parent); },
    deprecate: fn => fn,
    isDeepStrictEqual: (a, b) => inspect(a, {depth: Infinity}) === inspect(b, {depth: Infinity}),
    types: {isPromise: value => value instanceof Promise, isDate: value => value instanceof Date, isRegExp: value => value instanceof RegExp},
    TextEncoder, TextDecoder,
  };
  const timers = {setTimeout: globalThis.setTimeout, setInterval: globalThis.setInterval, clearTimeout: globalThis.clearTimeout, clearInterval: globalThis.clearInterval, setImmediate: globalThis.setImmediate};
  const os = {EOL: "\n", platform: () => "browser", type: () => "Browser", arch: () => "wasm", release: () => NODE_VERSION, hostname: () => "penguin",
    homedir: () => "/", tmpdir: () => "/tmp", cpus: () => Array.from({length: navigator.hardwareConcurrency || 1}, () => ({model: "browser", speed: 0})),
    totalmem: () => 0, freemem: () => 0, uptime: () => process.uptime(), userInfo: () => ({username: "penguin", homedir: "/"})};
  const cryptoModule = {webcrypto: crypto, randomUUID: () => crypto.randomUUID(), getRandomValues: array => crypto.getRandomValues(array),
    randomBytes: size => Buffer.from(crypto.getRandomValues(new Uint8Array(size))),
    randomInt: (min, max) => { if (max === undefined) [min, max] = [0, min]; return min + Math.floor(Math.random() * (max - min)); }};
  const builtins = {
    fs, "fs/promises": fs.promises, path, "path/posix": path, process, util, events: EventEmitter, os, assert: makeAssert(),
    buffer: {Buffer}, timers, "timers/promises": {setTimeout: (ms, value) => new Promise(resolve => globalThis.setTimeout(() => resolve(value), ms))},
    crypto: cryptoModule, url: {URL, URLSearchParams, fileURLToPath: url => new URL(url).pathname, pathToFileURL: p => new URL(`file://${p}`)},
    string_decoder: {StringDecoder: class { constructor(encoding = "utf8") { this.decoder = new TextDecoder(encoding); } write(buffer) { return this.decoder.decode(buffer, {stream: true}); } end() { return this.decoder.decode(); } }},
  };
  builtins["assert/strict"] = builtins.assert;
  env = {store, builtins, cache: new Map(), process};
  Object.assign(globalThis, {process, Buffer, global: globalThis, console: makeConsole({tty, cleanStack})});
  return env;
}

// --------------------------------------------------------------------------------------------------- running programs

let finished = false, entryDone = false;
const pendingTimers = new Set();
let pendingFetches = 0;

/** Command. End the program: run 'exit' listeners, flush output, and tell the page (it then stops this worker). */
function finish(code) {
  if (finished) return;
  finished = true;
  try { env.process.emit("exit", code); }
  catch (error) { if (!(error instanceof ExitSignal)) reportUncaught(error); }
  batcher.flush();
  postMessage({type: "exit", code: typeof code === "number" ? code : 1});
}

/** Command. Finish once the entry has returned and no timer or fetch is pending (Node's "event loop is empty"). */
function checkIdle() {
  if (!entryDone || finished) return;
  nativeTimers.setTimeout(() => { if (!pendingTimers.size && !pendingFetches) finish(env.process.exitCode ?? 0); }, 0);
}

/** Command. Handle an error that escaped the program: print it (red, Node-style, with the source line) and exit 1. */
function failWith(error) {
  if (error instanceof ExitSignal) return finish(error.code);
  reportUncaught(error);
  finish(1);
}

/** Command. Print an uncaught error with the workspace line it came from. */
function reportUncaught(error) {
  const tty = env.process.stdout.isTTY;
  const red = text => tty ? `\x1b[31m${text}\x1b[39m` : text;
  const dim = text => tty ? `\x1b[2m${text}\x1b[22m` : text;
  if (!(error instanceof Error)) return batcher.write("stderr", red(`Uncaught ${inspect(error)}`) + "\n");
  const stack = cleanStack(error.stack ?? `${error.name}: ${error.message}`);
  const frame = /(\/[^\s():]+):(\d+):(\d+)/.exec(stack.split("\n").find(line => /^\s+at\s|@/.test(line)) ?? "");
  const location = frame ? {file: frame[1], line: +frame[2], column: +frame[3]} : error.loc ? {file: error.file, line: error.loc.line, column: error.loc.column + 1} : null;
  let codeFrame = "";
  const source = location && env.store.files.get(location.file);
  if (typeof source === "string") {
    const text = source.split("\n")[location.line - 1];
    if (text !== undefined) codeFrame = `${location.file}:${location.line}\n${text}\n${" ".repeat(Math.max(0, location.column - 1))}^\n\n`;
  }
  const [head, ...frames] = stack.split("\n");
  const extra = Object.keys(error).filter(key => !["loc", "file"].includes(key));
  const props = extra.length ? " " + inspect(Object.fromEntries(extra.map(key => [key, error[key]])), {colors: false}) : "";
  batcher.write("stderr", dim(codeFrame) + red(head + props) + (frames.length ? "\n" + dim(frames.join("\n")) : "") + "\n");
}

/** Command. Wrap the timer functions so the worker knows when a program has nothing left to do. */
function trackTimers() {
  const guard = (fn, args) => { if (finished) return; try { fn(...args); } catch (error) { failWith(error); } };
  globalThis.setTimeout = (fn, ms, ...args) => {
    const id = nativeTimers.setTimeout(() => { pendingTimers.delete(id); guard(fn, args); checkIdle(); }, ms);
    pendingTimers.add(id);
    return id;
  };
  globalThis.setInterval = (fn, ms, ...args) => { const id = nativeTimers.setInterval(() => guard(fn, args), ms); pendingTimers.add(id); return id; };
  globalThis.clearTimeout = id => { nativeTimers.clearTimeout(id); pendingTimers.delete(id); checkIdle(); };
  globalThis.clearInterval = id => { nativeTimers.clearInterval(id); pendingTimers.delete(id); checkIdle(); };
  globalThis.setImmediate = (fn, ...args) => globalThis.setTimeout(fn, 0, ...args);
  globalThis.clearImmediate = globalThis.clearTimeout;
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = (...args) => { pendingFetches++; return nativeFetch(...args).finally(() => { pendingFetches--; checkIdle(); }); };
  self.addEventListener("unhandledrejection", event => { event.preventDefault(); failWith(event.reason); });
  self.addEventListener("error", event => { event.preventDefault(); failWith(event.error ?? new Error(event.message)); });
}

/** Command. Run a workspace file as the entry module. */
async function runProgram({path, args, cwd, files, dirs, tty, cols}) {
  await lexerReady;
  trackTimers();
  createEnvironment({files, dirs, cwd, argv: ["node", path, ...args], tty, cols});
  const module = {id: ".", filename: path, exports: {}, loaded: false, children: [], paths: []};
  env.cache.set(path, module);
  try { await evaluate(module, true); }
  catch (error) { return failWith(error); }
  module.loaded = true;
  entryDone = true;
  checkIdle();
}

// --------------------------------------------------------------------------------------------------------------- REPL

/** Pure function. REPL input rewritten so top-level const/let/class declarations persist between inputs, as in Node's REPL. */
function persistDeclarations(code) {
  return code.replace(/^(const|let)\s/gm, "var ").replace(/^class\s+([A-Za-z_$][\w$]*)/gm, "var $1 = class $1");
}

/** Command. Evaluate one REPL input and print its value (or the error), like Node's REPL. */
async function replEval(code) {
  const tty = env.process.stdout.isTTY;
  try {
    let value;
    if (/\bawait\b/.test(code)) {
      const body = code.replace(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/gm, "$1 =");
      let isExpression = true;
      try { new (Object.getPrototypeOf(async () => {}).constructor)(`return (${code}\n)`); } catch (error) { if (!(error instanceof SyntaxError)) throw error; isExpression = false; }
      value = await (0, eval)(isExpression ? `(async () => (${code}\n))()\n//# sourceURL=repl` : `(async () => {${body}\n})()\n//# sourceURL=repl`);
    } else {
      value = (0, eval)(`${persistDeclarations(code)}\n//# sourceURL=repl`);
    }
    globalThis._ = value;
    batcher.write("stdout", inspect(value, {colors: tty, cleanStack}) + "\n");
  } catch (error) {
    if (error instanceof ExitSignal) { batcher.flush(); postMessage({type: "exit", code: error.code}); return; }
    const text = error instanceof Error ? cleanStack(error.stack ?? `${error.name}: ${error.message}`) : inspect(error);
    batcher.write("stderr", (tty ? "\x1b[31m" : "") + "Uncaught " + text + (tty ? "\x1b[39m" : "") + "\n");
  }
  batcher.flush();
  postMessage({type: "repl-done"});
}

self.onmessage = async ({data}) => {
  if (data.type === "run") return runProgram(data);
  if (data.type === "repl-start") {
    await lexerReady;
    createEnvironment({...data, argv: ["node"]});
    Object.assign(globalThis, {require: makeRequire(data.cwd, null), module: {exports: {}}, exports: {}, __dirname: data.cwd, __filename: `${data.cwd}/[repl]`});
    for (const name of ["fs", "path", "util", "os", "events", "crypto", "assert"]) Object.defineProperty(globalThis, name, {value: env.builtins[name], writable: true, configurable: true});
    const report = error => batcher.write("stderr", "\x1b[31mUncaught " + (error instanceof Error ? cleanStack(error.stack) : inspect(error)) + "\x1b[39m\n");  // errors from timers and promises the REPL started
    self.addEventListener("unhandledrejection", event => { event.preventDefault(); report(event.reason); });
    self.addEventListener("error", event => { event.preventDefault(); report(event.error ?? new Error(event.message)); });
    return postMessage({type: "repl-done"});
  }
  if (data.type === "repl-eval") return replEval(data.code);
  throw new Error(`js-worker: unknown message type ${data.type}`);
};
