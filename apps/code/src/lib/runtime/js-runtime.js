/*
 * The JS runtime, page side: runs a program in a fresh module worker (js-worker.js) so the page never freezes, streams its
 * output, applies its file changes, and stops it on interrupt. A spare worker is started after each run so the next one
 * starts at once. The REPL keeps one worker for its whole session.
 */

/** Command. Start a JS worker. */
function spawnWorker() {
  return new Worker(new URL("./js-worker.js", import.meta.url), {type: "module"});
}

/**
 * Pure function. Whether brackets, strings, template strings and block comments are all closed at the end of the code
 * (a scanner for the REPL: the JS engine reports an unclosed "{" as a plain syntax error, not as unfinished input).
 *
 * @example isBalanced("1 + 2") // true
 * @example isBalanced("function f() {") // false
 * @example isBalanced("const s = `a ${1 + 2") // false
 * @example isBalanced("x = [1, 2]; // note (") // true
 */
export function isBalanced(code) {
  const closers = {"(": ")", "[": "]", "{": "}"};
  const stack = [];  // expected closers and "`" for open template strings; "${" bodies push their own "}"
  for (let i = 0; i < code.length; i++) {
    const char = code[i], inTemplate = stack.at(-1) === "`";
    if (inTemplate) {
      if (char === "\\") i++;
      else if (char === "`") stack.pop();
      else if (char === "$" && code[i + 1] === "{") { stack.push("}"); i++; }
      continue;
    }
    if (char === "/" && code[i + 1] === "/") { const end = code.indexOf("\n", i); if (end < 0) break; i = end; continue; }
    if (char === "/" && code[i + 1] === "*") { const end = code.indexOf("*/", i + 2); if (end < 0) return false; i = end + 1; continue; }
    if (char === '"' || char === "'") {
      let j = i + 1;
      while (j < code.length && code[j] !== char && code[j] !== "\n") j += code[j] === "\\" ? 2 : 1;
      if (code[j] !== char) return true;  // an unterminated quote on one line is a real syntax error: run it to show the message
      i = j;
    } else if (char === "`") stack.push("`");
    else if (closers[char]) stack.push(closers[char]);
    else if (char === ")" || char === "]" || char === "}") { if (stack.at(-1) === char) stack.pop(); else return true; }  // a stray closer is a real syntax error
  }
  return stack.length === 0;
}

/**
 * Near-pure function (uses the JS engine's parser; runs nothing). Whether REPL input is complete, or needs more lines
 * (an open bracket, string template, block comment or block).
 *
 * @param {string} code
 * @returns {boolean}
 *
 * @example jsInputComplete("1 + 2") // true
 * @example jsInputComplete("function f() {") // false
 * @example jsInputComplete("foo(1 2)") // true (a real syntax error: run it to show the error)
 */
export function jsInputComplete(code) {
  if (!isBalanced(code)) return false;
  try { new (Object.getPrototypeOf(async () => {}).constructor)(code); return true; }
  catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return !/end of (input|script)|Unterminated template|unterminated string literal.*`/i.test(error.message);
  }
}

export class JsRuntime {
  #spare = null;
  #session = null;  // {worker, write, settle(result)}
  #applyChange;

  /** @param {{applyChange: (change: object) => void}} options - applies a program's file change to the workspace */
  constructor({applyChange}) {
    this.#applyChange = applyChange;
  }

  /** Command. Take the spare worker (or start one) and route its messages to a new session. */
  #open(write, onMessage) {
    const worker = this.#spare ?? spawnWorker();
    this.#spare = null;
    const session = {worker, write, settle: null};
    worker.onmessage = ({data}) => {
      if (data.type === "out") for (const [stream, text] of data.segments) write(stream, text);
      else if (data.type === "fs") this.#applyChange(data.op);
      else onMessage(data, session);
    };
    worker.onerror = event => {  // the worker script itself failed to load or crashed outside a program
      event.preventDefault();
      write("stderr", `\x1b[31mThe JavaScript runtime failed: ${event.message || "the worker could not start"}\x1b[39m\n`);
      this.#close(session, {code: 1});
    };
    this.#session = session;
    return session;
  }

  /** Command. End a session: stop its worker, resolve whoever waits on it, and warm up a spare worker. */
  #close(session, result) {
    session.worker.terminate();
    if (this.#session === session) this.#session = null;
    session.settle?.(result);
    this.#spare ??= spawnWorker();
  }

  /**
   * Command. Run a workspace file as a Node-like program.
   *
   * @param {{path: string, args: string[], cwd: string, files: object, dirs: string[], tty: boolean, cols: number,
   *   write: (stream: "stdout" | "stderr", text: string) => void}} options
   * @returns {Promise<{code: number, interrupted?: boolean}>}
   */
  run({path, args, cwd, files, dirs, tty, cols, write}) {
    return new Promise(resolve => {
      const session = this.#open(write, data => { if (data.type === "exit") this.#close(session, {code: data.code}); });
      session.settle = resolve;
      session.worker.postMessage({type: "run", path, args, cwd, files, dirs, tty, cols});
    });
  }

  /** Command. Start a REPL session over the files (resolves when it is ready). */
  startRepl({cwd, files, dirs, tty, cols, write}) {
    return new Promise(resolve => {
      const session = this.#open(write, (data, current) => {
        if (data.type === "repl-done") current.settle?.({code: null});
        else if (data.type === "exit") this.#close(current, {code: data.code, exit: true});
      });
      session.settle = resolve;
      session.worker.postMessage({type: "repl-start", cwd, files, dirs, tty, cols});
    });
  }

  /**
   * Command. Evaluate one REPL input; resolves when its output is printed. `exit` is true when the input called process.exit().
   *
   * @returns {Promise<{code: number | null, exit?: boolean, interrupted?: boolean}>}
   */
  evalRepl(code) {
    const session = this.#session;
    if (!session) throw new Error("No JavaScript REPL is running");
    return new Promise(resolve => {
      session.settle = resolve;
      session.worker.postMessage({type: "repl-eval", code});
    });
  }

  /** Command. End the REPL session (if any). */
  stopRepl() {
    if (this.#session) this.#close(this.#session, {code: 0, exit: true});
  }

  /** Command. Stop the running program or REPL input at once (its worker is terminated). Returns whether one was running. */
  interrupt() {
    if (!this.#session) return false;
    this.#close(this.#session, {code: 130, interrupted: true});  // 130 = 128 + SIGINT, the shell's status for Ctrl+C
    return true;
  }

  /** Command. Stop every worker (when the terminal is destroyed). */
  dispose() {
    this.interrupt();
    this.#spare?.terminate();
    this.#spare = null;
  }
}
