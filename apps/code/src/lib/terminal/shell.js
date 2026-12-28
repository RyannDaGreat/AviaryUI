/*
 * The shell: interprets one command line over the workspace Vfs. It tokenizes and parses the line (parse.js), expands globs,
 * runs the pipelines of built-in commands (commands.js) and programs (the JS and Python runtimes), applies redirects, and
 * keeps the shell state (cwd, history, REPL). It draws nothing: everything it prints goes to the `write` callback, so the
 * Terminal component (or a test) decides what a screen is.
 *
 * Commands see this object as `sh` (see the top of commands.js): vfs, cwd, prevCwd, resolve, chdir, history, openFile,
 * runProgram, startRepl, clearScreen.
 */
import {COMMANDS, commandNames} from "./commands.js";
import {tokenize, parseLine, expandGlob, completionContext, pathCompletions, commonPrefix, IncompleteInput} from "./parse.js";
import {paint} from "./text.js";
import {resolve, dirname} from "../paths.js";
import {JsRuntime, jsInputComplete} from "../runtime/js-runtime.js";
import {PyRuntime} from "../runtime/py-runtime.js";
import {applyFsChange} from "../runtime/apply-fs.js";

const STATUS_FAILED = 1;
const STATUS_SYNTAX = 2;  // bash's status for a malformed line
const STATUS_NOT_FOUND = 127;  // bash's status for an unknown command
const STATUS_INTERRUPTED = 130;  // 128 + SIGINT: the status of a program stopped by Ctrl+C
const HOME = "/";  // the workspace root is the home directory
const NULL_DEVICE = "/dev/null";  // a redirect target that discards the text; the Vfs has no /dev
const STDERR_TO_STDOUT = "&1";  // the target of `2>&1`
const STATUS_MARK = "\u0000$?\u0000";  // stands for $? in the tokens, so it is read when its command runs (NUL cannot be typed)
const REPL = {
  js: {name: "node", prompt: "> ", more: "... ", banner: "JavaScript REPL: .exit or Ctrl+D leaves"},
  py: {name: "python", prompt: ">>> ", more: "... ", banner: "Python REPL: exit() or Ctrl+D leaves"},
};

/**
 * Pure function. Join a continuation line to the unfinished line before it. A trailing backslash joins the lines; an open
 * quote or a trailing operator keeps the newline.
 *
 * @example joinContinuation("echo 'a", "b'") // "echo 'a\nb'"
 * @example joinContinuation("echo a \\", "b") // "echo a b"
 * @example joinContinuation("echo a \\\\", "b") // "echo a \\\\\nb"
 */
export function joinContinuation(pending, line) {
  const trailing = /\\+$/.exec(pending)?.[0].length ?? 0;
  return trailing % 2 === 1 ? pending.slice(0, -1) + line : `${pending}\n${line}`;
}

/**
 * Pure function. Words with their globs expanded against the workspace paths. A glob that matches nothing stays as typed.
 *
 * @param {{value: string, glob: boolean}[]} words
 * @param {string} cwd
 * @param {string[]} paths - Every file and directory path
 * @returns {string[]}
 *
 * @example expandWords([{value: "*.js", glob: true}, {value: "x", glob: false}], "/", ["/a.js", "/b.ts"]) // ["a.js", "x"]
 * @example expandWords([{value: "*.py", glob: true}], "/", ["/a.js"]) // ["*.py"]
 */
export function expandWords(words, cwd, paths) {
  return words.flatMap(({value, glob}) => {
    const matches = glob ? expandGlob(value, cwd, paths) : [];
    return matches.length ? matches : [value];
  });
}

/**
 * Pure function. Tab-completion for the word at the cursor: command names in command position, else workspace paths.
 *
 * @param {string} line
 * @param {number} cursor
 * @param {string} cwd
 * @param {{path: string, kind: "dir" | "file"}[]} entries - Every workspace entry
 * @returns {{start: number, candidates: string[], common: string}} start: where the completed word begins; candidates: the
 *   full replacement words; common: their longest common prefix
 *
 * @example completionsFor("hel", 3, "/", []) // {start: 0, candidates: ["help"], common: "help"}
 * @example completionsFor("cat sr", 6, "/", [{path: "/src", kind: "dir"}, {path: "/a.txt", kind: "file"}]) // {start: 4, candidates: ["src/"], common: "src/"}
 * @example completionsFor("ls && ", 6, "/", []).candidates.includes("grep") // true
 */
export function completionsFor(line, cursor, cwd, entries) {
  const {start, word, isCommand} = completionContext(line, cursor);
  const byName = isCommand && !word.includes("/") && !word.startsWith(".");
  const candidates = byName ? commandNames().filter(name => name.startsWith(word)) : pathCompletions(word, cwd, entries);
  return {start, candidates, common: commonPrefix(candidates)};
}

/**
 * Pure function. Whether a REPL input line leaves the REPL by itself (Python's own exit() is handled by Python).
 *
 * @example isReplExit("js", ".exit") // true
 * @example isReplExit("js", "exit()") // true
 * @example isReplExit("js", "1 + 1") // false
 * @example isReplExit("py", ".exit") // false
 */
export function isReplExit(kind, line) {
  return kind === "js" && /^\s*(\.exit|exit\(\)|exit)\s*;?\s*$/.test(line);
}

/**
 * Pure function. A runtime's `write(stream, text)` callback made from a command's io.
 *
 * @example const lines = []; streamWriter({out: t => lines.push("o:" + t), err: t => lines.push("e:" + t)})("stderr", "x"); lines // ["e:x"]
 */
export function streamWriter(io) {
  return (stream, text) => (stream === "stderr" ? io.err : io.out)(text);
}

export class Shell {
  /** The workspace Vfs the commands work on. */
  vfs;
  /** Command lines typed so far (oldest first); `history -c` empties it in place. */
  history = [];
  /** The directory `cd -` returns to. */
  prevCwd = HOME;
  /** Exit status of the last line ($?). */
  lastStatus = 0;
  /** While a REPL runs: {kind: "js" | "py", prompt, history: string[], buffer, io}; else null. The terminal shows `prompt`. */
  repl = null;

  #cwd = HOME;
  #pending = "";  // an unfinished line (open quote, trailing |, &&, ||, \) waiting for its continuation
  #getFiles;
  #onOpen;
  #onClear;
  #write;
  #cols;
  #js;
  #py;

  /**
   * @param {object} options
   * @param {import("../vfs.svelte.js").Vfs} options.vfs
   * @param {() => Record<string, string | Uint8Array>} options.getFiles - the files a program sees (the workspace snapshot, with unsaved editor text)
   * @param {(path: string) => void} options.onOpen - `open file` asks the editor to show a file
   * @param {() => void} options.onClear - `clear` wipes the screen
   * @param {(text: string) => void} options.write - every printed text (with "\n" newlines and ANSI colours)
   * @param {() => number} options.cols - the terminal width now
   * @param {string} options.indexURL - the folder that holds pyodide.mjs
   */
  constructor({vfs, getFiles, onOpen, onClear, write, cols, indexURL}) {
    this.vfs = vfs;
    this.#getFiles = getFiles;
    this.#onOpen = onOpen;
    this.#onClear = onClear;
    this.#write = write;
    this.#cols = cols;
    const applyChange = change => applyFsChange(vfs, change);
    this.#js = new JsRuntime({applyChange});
    this.#py = new PyRuntime({indexURL, applyChange});
  }

  /** Query. The current directory; when it was removed, the nearest parent that still exists. */
  get cwd() {
    let dir = this.#cwd;
    while (!this.vfs.isDir(dir)) dir = dirname(dir);
    return dir;
  }

  /** Query. Whether the last line is unfinished and the next line continues it. */
  get continuing() { return this.#pending !== ""; }

  /** Query. An absolute path from a path typed relative to the current directory. */
  resolve(path) { return resolve(this.cwd, path); }

  /** Command. Change the current directory (the caller checked that it is a directory); remembers the old one for `cd -`. */
  chdir(dir) {
    this.prevCwd = this.cwd;
    this.#cwd = dir;
  }

  /** Command. Ask the editor to open a file. */
  openFile(path) { this.#onOpen(path); }

  /** Command. Wipe the screen. */
  clearScreen() { this.#onClear(); }

  /** Query. Every workspace file and directory as {path, kind}. */
  #entries() {
    return [...this.vfs.dirs().map(path => ({path, kind: "dir"})), ...this.vfs.files().map(path => ({path, kind: "file"}))];
  }

  /** Query. Tab-completion at the cursor; nothing inside a REPL. See completionsFor. */
  completions(line, cursor) {
    if (this.repl) return {start: cursor, candidates: [], common: ""};
    return completionsFor(line, cursor, this.cwd, this.#entries());
  }

  // ------------------------------------------------------------------------------------------------ command lines

  /**
   * Command. Run one typed line (adds it to the history). A line that is not finished (open quote, trailing | && || or \)
   * is kept and the next call continues it; check `continuing` for the prompt.
   *
   * @param {string} line
   * @returns {Promise<number | null>} The exit status; null while the line is unfinished
   */
  async exec(line) {
    const source = this.#pending ? joinContinuation(this.#pending, line) : line;
    let steps;
    try {
      steps = parseLine(tokenize(source, {"?": STATUS_MARK, HOME}));
    } catch (error) {
      if (error instanceof IncompleteInput) { this.#pending = source; return null; }
      if (!(error instanceof SyntaxError)) throw error;
      this.#pending = "";
      this.#write(paint(`sh: ${error.message}`, "red") + "\n");
      return this.lastStatus = STATUS_SYNTAX;
    }
    this.#pending = "";
    const entry = source.replace(/\n/g, " ");  // one history entry is one editable line
    if (entry.trim() && this.history.at(-1) !== entry) this.history.push(entry);
    let status = this.lastStatus;
    for (const {op, pipeline} of steps) {
      if ((op === "&&" && status !== 0) || (op === "||" && status === 0)) continue;
      status = this.lastStatus = await this.#runPipeline(pipeline);
      if (status === STATUS_INTERRUPTED) break;
    }
    return status;
  }

  /** Command. Run commands one after another, each one's stdout becoming the next one's stdin. Returns the last status. */
  async #runPipeline(pipeline) {
    let stdin, status = 0;
    for (const [index, command] of pipeline.entries()) {
      ({status, stdout: stdin} = await this.#runCommand(command, stdin, index < pipeline.length - 1));
      if (status === STATUS_INTERRUPTED) break;
    }
    return status;
  }

  /** Query. Why a redirect target cannot be written ("" when it can). */
  #redirectProblem(redirect) {
    const path = this.resolve(redirect.target);
    if (path === NULL_DEVICE) return "";
    if (this.vfs.isDir(path)) return "Is a directory";
    if (!this.vfs.isDir(dirname(path))) return "No such file or directory";
    if (redirect.op.endsWith(">>") && this.vfs.isFile(path) && !this.vfs.isText(path)) return "binary file, cannot append";
    return "";
  }

  /** Command. Write captured text to a redirect target (`>` replaces the file, `>>` appends). */
  #writeRedirect(redirect, text) {
    const path = this.resolve(redirect.target);
    if (path === NULL_DEVICE) return;
    const before = redirect.op.endsWith(">>") && this.vfs.isFile(path) ? this.vfs.read(path) : "";
    this.vfs.write(path, before + text);
  }

  /**
   * Command. Run one command of a pipeline. Its stdout goes to the terminal, to a redirect file, or (`piped`) back to the
   * caller for the next command. Colours and columns are for a terminal only, so a piped or redirected command sees tty false.
   *
   * @returns {Promise<{status: number, stdout: string}>} stdout is the text for the next command ("" unless piped)
   */
  async #runCommand({argv, redirects: typed}, stdin, piped) {
    const statusText = String(this.lastStatus);
    const words = expandWords(argv, this.cwd, [...this.vfs.dirs(), ...this.vfs.files()]).map(word => word.replaceAll(STATUS_MARK, statusText));
    const redirects = typed.map(redirect => ({...redirect, target: redirect.target.replaceAll(STATUS_MARK, statusText)}));
    const outRedirect = redirects.findLast(redirect => redirect.op[0] === ">");
    const errRedirect = redirects.findLast(redirect => redirect.op[0] === "2");
    const errToOut = errRedirect?.target === STDERR_TO_STDOUT;
    const fileRedirects = [outRedirect, errToOut ? null : errRedirect].filter(Boolean);
    for (const redirect of fileRedirects) {
      const problem = this.#redirectProblem(redirect);
      if (problem) { this.#write(paint(`sh: ${redirect.target}: ${problem}`, "red") + "\n"); return {status: STATUS_FAILED, stdout: ""}; }
    }
    const outChunks = [], errChunks = [];
    const outSink = outRedirect || piped ? text => outChunks.push(text) : this.#write;
    const errSink = errToOut ? outSink : errRedirect ? text => errChunks.push(text) : this.#write;
    const outTty = !outRedirect && !piped;
    const errTty = errToOut ? outTty : !errRedirect;
    const io = {stdin, tty: outTty, cols: this.#cols(), out: outSink, err: errSink, fail: message => errSink((errTty ? paint(message, "red") : message) + "\n")};

    let status;
    try {
      status = await this.#dispatch(words[0], words.slice(1), io);
    } catch (error) {  // a command's bug or a failed Vfs call: show it in the terminal and in the console
      console.error(error);
      io.fail(`${words[0]}: ${error.message}`);
      status = STATUS_FAILED;
    }
    if (outRedirect) this.#writeRedirect(outRedirect, outChunks.join(""));
    if (errRedirect && !errToOut) this.#writeRedirect(errRedirect, errChunks.join(""));
    return {status, stdout: outRedirect ? "" : outChunks.join("")};
  }

  /** Command. Run a built-in command, or a .js/.ts/.py path (like ./main.py) as a program. Returns the exit status. */
  async #dispatch(name, args, io) {
    if (Object.hasOwn(COMMANDS, name)) return COMMANDS[name].run(this, args, io);
    if (name.includes("/") && this.vfs.isFile(this.resolve(name))) return COMMANDS.run.run(this, [name, ...args], io);
    io.fail(`${name}: command not found (try 'help')`);
    return STATUS_NOT_FOUND;
  }

  // ---------------------------------------------------------------------------------------------------- programs

  /**
   * Command. Run a workspace file in a runtime; its stdout and stderr go to io. The program sees the workspace snapshot
   * from getFiles(), and the files it writes appear in the Vfs while it runs.
   *
   * @param {"js" | "py"} kind
   * @param {string} path - as typed (relative to cwd)
   * @param {string[]} args
   * @param {object} io - the command io (commands.js)
   * @returns {Promise<number>} Exit code; 130 when interrupted
   */
  async runProgram(kind, path, args, io) {
    const absolute = this.resolve(path);
    if (!this.vfs.isFile(absolute)) { io.fail(`${path}: No such file or directory`); return STATUS_FAILED; }
    const runtime = kind === "js" ? this.#js : this.#py;
    const result = await runtime.run({path: absolute, args, cwd: this.cwd, files: this.#getFiles(), dirs: this.vfs.dirs(), tty: io.tty, cols: io.cols, write: streamWriter(io)});
    return result.interrupted ? STATUS_INTERRUPTED : result.code;
  }

  /** Command. Stop the running program (or REPL input). Call it only while something runs: it also ends an idle JS REPL. */
  interrupt() {
    const stoppedJs = this.#js.interrupt(), stoppedPy = this.#py.interrupt();
    return stoppedJs || stoppedPy;
  }

  /** Command. Stop both runtimes (when the terminal goes away). */
  dispose() {
    this.#js.dispose();
    this.#py.dispose();
  }

  // ------------------------------------------------------------------------------------------------------- REPL

  /**
   * Command. Start a REPL; afterwards `repl` is set and the terminal sends each typed line to feedRepl.
   *
   * @param {"js" | "py"} kind
   * @param {object} io - the command io; a REPL needs a terminal (io.tty)
   * @returns {Promise<number>} 0 once the REPL is ready
   */
  async startRepl(kind, io) {
    const {name, prompt, banner} = REPL[kind];
    if (!io.tty) { io.fail(`${name}: the REPL needs a terminal; give it a file to run instead`); return STATUS_FAILED; }
    const options = {cwd: this.cwd, files: this.#getFiles(), dirs: this.vfs.dirs(), tty: true, cols: io.cols, write: streamWriter(io)};
    const reply = await (kind === "js" ? this.#js : this.#py).startRepl(options);
    if (reply.interrupted) return STATUS_INTERRUPTED;
    if (kind === "js" ? reply.code !== null : reply.more === undefined) return reply.code ?? STATUS_FAILED;  // the runtime printed why
    io.out(paint(banner, "gray") + "\n");
    this.repl = {kind, prompt, history: [], buffer: "", io};
    return 0;
  }

  /** Command. Leave the REPL (Ctrl+D, `.exit`, exit()). */
  leaveRepl() {
    if (this.repl?.kind === "js") this.#js.stopRepl();
    this.repl = null;
  }

  /**
   * Command. Send one typed line to the REPL. The REPL prints the result (or error) itself; `repl.prompt` becomes "... "
   * while a multi-line input is unfinished. Leaves the REPL when the line exits it, or when an interrupt killed it.
   *
   * @param {string} line
   */
  async feedRepl(line) {
    const repl = this.repl;
    if (!repl) throw new Error("No REPL is running");
    if (line.trim() && repl.history.at(-1) !== line) repl.history.push(line);
    if (isReplExit(repl.kind, line)) return this.leaveRepl();
    const {prompt, more} = REPL[repl.kind];
    const write = streamWriter(repl.io);
    if (repl.kind === "js") {
      repl.buffer = repl.buffer ? `${repl.buffer}\n${line}` : line;
      if (!jsInputComplete(repl.buffer)) { repl.prompt = more; return; }
      const code = repl.buffer;
      repl.buffer = ""; repl.prompt = prompt;
      if (!code.trim()) return;
      const result = await this.#js.evalRepl(code);
      if (result.interrupted || result.exit) this.leaveRepl();
      return;
    }
    const reply = await this.#py.replPush(line, write);
    if (reply.interrupted || reply.more === undefined || reply.exit != null) this.leaveRepl();  // exit(), Ctrl+C (Python was stopped) or a crash (printed by the runtime)
    else repl.prompt = reply.more ? more : prompt;
  }

  /** Command. Drop the unfinished input (Ctrl+C at a prompt): a continued shell line, or a half-typed REPL block. */
  async cancelInput() {
    this.#pending = "";
    const repl = this.repl;
    if (!repl) return;
    const wasMore = repl.prompt === REPL[repl.kind].more;
    repl.buffer = ""; repl.prompt = REPL[repl.kind].prompt;
    if (repl.kind === "py" && wasMore) await this.#py.replReset(streamWriter(repl.io));
  }
}
