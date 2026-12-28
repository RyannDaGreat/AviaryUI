/*
 * The Python runtime's module worker: Pyodide (bundled with the app, loaded from `indexURL`), kept warm between runs.
 *
 * Before each run or REPL input the workspace snapshot is written under /workspace; afterwards the worker compares the
 * files with what it wrote and sends the writes, new directories and removals back, so the page applies them to the Vfs.
 * Each script runs in a fresh globals dict; the REPL keeps its own. Tracebacks show workspace paths ("/src/x.py").
 *
 * Messages in:  {type: "init", indexURL}, {type: "run", path, args, cwd, files, dirs},
 *               {type: "repl-start", cwd, files, dirs}, {type: "repl-push", line}, {type: "repl-reset"}
 * Messages out: {type: "ready", ms, version}, {type: "out", segments}, {type: "fs", op}, {type: "done", code},
 *               {type: "repl", more, exit}, {type: "crash", message}
 */
import {createOutputBatcher} from "./batcher.js";

const WORKSPACE = "/workspace";
const batcher = createOutputBatcher(message => postMessage(message));
let pyodide = null;
let written = {files: new Map(), dirs: new Set()};  // what the worker last put in /workspace (or saw there after a run)

/** Python helpers, run once after Pyodide loads. */
const PRELUDE = String.raw`
import sys, os, builtins, traceback, code, re

WORKSPACE = "/workspace"
STDLIB_ONLY = "only the Python standard library is available in this terminal; packages such as numpy cannot be installed"

def _no_input(prompt=""):
    raise RuntimeError("input() is not supported in this terminal; pass values with sys.argv")
builtins.input = _no_input
for _name in ("exit", "quit"):
    if not hasattr(builtins, _name):
        setattr(builtins, _name, lambda code=None: (_ for _ in ()).throw(SystemExit(code)))

def _show(text):
    """Workspace paths as the user knows them, and Pyodide's package hint replaced by a plain one."""
    text = text.replace(WORKSPACE + "/", "/")
    return re.sub(r"The module '([\w.]+)' is included in the Pyodide distribution, but it is not installed\.[^\n]*(\n[^\n]*micropip[^\n]*)*",
                  lambda m: "No module named '" + m.group(1) + "' (" + STDLIB_ONLY + ")", text)

def _format(exc, skip):
    tb = exc.__traceback__
    for _ in range(skip):
        tb = tb.tb_next if tb else None
    if isinstance(exc, ModuleNotFoundError) and exc.name and exc.name.split(".")[0] not in sys.stdlib_module_names:
        exc = ModuleNotFoundError("No module named '" + exc.name + "' (" + STDLIB_ONLY + ")", name=exc.name)
    return _show("".join(traceback.format_exception(type(exc), exc, tb)))

def _exit_code(exc):
    if exc.code is None:
        return 0
    if isinstance(exc.code, int):
        return exc.code
    print(exc.code, file=sys.stderr)
    return 1

def _forget_workspace_modules(before):
    for name in set(sys.modules) - before:
        if (getattr(sys.modules[name], "__file__", None) or "").startswith(WORKSPACE + "/"):
            del sys.modules[name]

def _run_file(path, argv, cwd):
    before = set(sys.modules)
    folder = os.path.dirname(path)
    sys.argv = [path] + list(argv)
    sys.path.insert(0, folder)
    os.chdir(WORKSPACE + cwd)
    status = 0
    try:
        with open(path, encoding="utf-8") as handle:
            source = handle.read()
        exec(compile(source, path, "exec"), {"__name__": "__main__", "__file__": path, "__builtins__": builtins})
    except SystemExit as exc:
        status = _exit_code(exc)
    except BaseException as exc:
        sys.stderr.write(_format(exc, 1))
        status = 1
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
        sys.path.remove(folder)
        _forget_workspace_modules(before)
        os.chdir(WORKSPACE)
    return status

class _Console(code.InteractiveConsole):
    def write(self, data):
        sys.stderr.write(_show(data))

_repl = None
_repl_cwd = WORKSPACE

def _repl_start(cwd):
    global _repl, _repl_cwd
    _repl = _Console({"__name__": "__main__", "__builtins__": builtins}, filename="<stdin>")
    _repl_cwd = WORKSPACE + cwd
    if _repl_cwd not in sys.path:
        sys.path.insert(0, _repl_cwd)

def _repl_push(line):
    os.chdir(_repl_cwd)
    try:
        return [bool(_repl.push(line)), None]
    except SystemExit as exc:
        return [False, _exit_code(exc)]
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
`;

/** Command. Load Pyodide from the app's own folder and route Python's standard streams to the page. */
async function init(indexURL) {
  const started = performance.now();
  const {loadPyodide} = await import(/* @vite-ignore */ `${indexURL}pyodide.mjs`);
  pyodide = await loadPyodide({indexURL, stdout: text => batcher.write("stdout", text + "\n"), stderr: text => batcher.write("stderr", text + "\n")});
  for (const [stream, setter] of [["stdout", "setStdout"], ["stderr", "setStderr"]]) {
    const decoder = new TextDecoder();
    pyodide[setter]({isatty: true, write: bytes => { batcher.write(stream, decoder.decode(bytes, {stream: true})); return bytes.length; }});
  }
  pyodide.setStdin({error: true});  // no SharedArrayBuffer on static hosting, so nothing can block for input
  pyodide.runPython(PRELUDE);
  pyodide.FS.mkdirTree(WORKSPACE);
  const version = pyodide.runPython("import sys; sys.version.split()[0]");
  postMessage({type: "ready", ms: performance.now() - started, version});
}

/** Command. Remove a directory tree from Pyodide's file system. */
function removeTree(path) {
  const {FS} = pyodide;
  for (const name of FS.readdir(path)) {
    if (name === "." || name === "..") continue;
    const child = `${path}/${name}`;
    if (FS.isDir(FS.stat(child).mode)) removeTree(child); else FS.unlink(child);
  }
  FS.rmdir(path);
}

/** Command. Replace /workspace with the snapshot and remember what was written. */
function writeWorkspace(files, dirs) {
  const {FS} = pyodide;
  FS.chdir("/");  // Python's working directory may be inside /workspace, and a directory in use cannot be removed (EBUSY)
  if (FS.analyzePath(WORKSPACE).exists) removeTree(WORKSPACE);
  FS.mkdirTree(WORKSPACE);
  const encoder = new TextEncoder();
  written = {files: new Map(), dirs: new Set()};
  for (const dir of dirs) { FS.mkdirTree(WORKSPACE + dir); written.dirs.add(dir); }
  for (const [path, data] of Object.entries(files)) {
    const bytes = typeof data === "string" ? encoder.encode(data) : data;
    const parent = path.slice(0, path.lastIndexOf("/"));
    if (parent) { FS.mkdirTree(WORKSPACE + parent); for (let dir = parent; dir; dir = dir.slice(0, dir.lastIndexOf("/"))) written.dirs.add(dir); }
    FS.writeFile(WORKSPACE + path, bytes);
    written.files.set(path, bytes);
  }
}

/** Query. Every file (path -> bytes) and directory under /workspace, as workspace paths. */
function readWorkspace() {
  const {FS} = pyodide;
  const files = new Map(), dirs = new Set();
  const walk = path => {
    for (const name of FS.readdir(WORKSPACE + path)) {
      if (name === "." || name === "..") continue;
      const child = `${path}/${name}`;
      if (FS.isDir(FS.stat(WORKSPACE + child).mode)) { dirs.add(child); walk(child); }
      else files.set(child, FS.readFile(WORKSPACE + child));
    }
  };
  walk("");
  return {files, dirs};
}

/** Pure function. Whether two byte arrays hold the same bytes. */
function sameBytes(a, b) {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

/** Command. Send the page every change Python made under /workspace since it was written, then remember the new state. */
function sendChanges() {
  const now = readWorkspace();
  const isGone = (path, gone) => [...gone].some(dir => path.startsWith(dir + "/"));
  const goneDirs = new Set([...written.dirs].filter(dir => !now.dirs.has(dir)));
  const topGone = new Set([...goneDirs].filter(dir => !isGone(dir, goneDirs)));
  for (const dir of now.dirs) if (!written.dirs.has(dir)) postMessage({type: "fs", op: {op: "mkdir", path: dir}});
  for (const [path, bytes] of now.files) if (!written.files.has(path) || !sameBytes(bytes, written.files.get(path))) postMessage({type: "fs", op: {op: "write", path, data: bytes}});
  for (const path of written.files.keys()) if (!now.files.has(path) && !isGone(path, topGone)) postMessage({type: "fs", op: {op: "remove", path}});
  for (const dir of topGone) postMessage({type: "fs", op: {op: "remove", path: dir}});
  written = now;
}

/** Command. Run one script and report its exit status. */
function run({path, args, cwd, files, dirs}) {
  writeWorkspace(files, dirs);
  const runFile = pyodide.globals.get("_run_file");
  const pyArgs = pyodide.toPy(args);
  const code = runFile(WORKSPACE + path, pyArgs, cwd);
  pyArgs.destroy(); runFile.destroy();
  batcher.flush();
  sendChanges();
  postMessage({type: "done", code});
}

/** Command. Feed one line to the REPL; reply whether it needs more lines, or the exit status if it called exit(). */
function replPush(line) {
  const push = pyodide.globals.get("_repl_push");
  const result = push(line);
  const [more, exit] = result.toJs();
  result.destroy(); push.destroy();
  batcher.flush();
  sendChanges();
  postMessage({type: "repl", more, exit: exit ?? null});
}

self.onmessage = async ({data}) => {
  try {
    if (data.type === "init") return await init(data.indexURL);
    if (data.type === "run") return run(data);
    if (data.type === "repl-start") {
      writeWorkspace(data.files, data.dirs);
      pyodide.globals.get("_repl_start")(data.cwd);
      return postMessage({type: "repl", more: false, exit: null});
    }
    if (data.type === "repl-push") return replPush(data.line);
    if (data.type === "repl-reset") { pyodide.runPython("_repl.resetbuffer()"); return postMessage({type: "repl", more: false, exit: null}); }
    throw new Error(`py-worker: unknown message type ${data.type}`);
  } catch (error) {
    batcher.flush();
    postMessage({type: "crash", message: String(error?.stack ?? error)});  // shown in red by the page
  }
};
