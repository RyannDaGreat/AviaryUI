/*
 * The Python runtime, page side: one Pyodide worker (py-worker.js), started on first use and kept warm between runs. An
 * interrupt terminates it (Pyodide cannot be stopped mid-statement without SharedArrayBuffer); the next use starts a new one.
 */

const DIM = text => `\x1b[2m${text}\x1b[22m`;
const RED = text => `\x1b[31m${text}\x1b[39m`;
const MS_PER_SECOND = 1000;

export class PyRuntime {
  #indexURL;
  #applyChange;
  #worker = null;
  #ready = null;     // promise of the loaded worker
  #waiting = null;   // {settle(result), write} of the request in flight

  /**
   * @param {{indexURL: string, applyChange: (change: object) => void}} options - indexURL: the folder holding pyodide.mjs
   *   and its files; applyChange: applies a script's file change to the workspace
   */
  constructor({indexURL, applyChange}) {
    this.#indexURL = indexURL;
    this.#applyChange = applyChange;
  }

  /** Query. Whether Python is loaded (or loading). */
  get started() { return this.#worker !== null; }

  /** Command. Start the worker on first use, printing a dim "Starting Python…" line with the time it took. */
  #ensure(write) {
    if (this.#ready) return this.#ready;
    write("stdout", DIM("Starting Python… "));
    const worker = new Worker(new URL("./py-worker.js", import.meta.url), {type: "module"});
    this.#worker = worker;
    this.#ready = new Promise((resolve, reject) => {
      worker.onmessage = ({data}) => {
        if (data.type === "ready") { this.#waiting?.write("stdout", DIM(`Python ${data.version} ready in ${(data.ms / MS_PER_SECOND).toFixed(1)} s`) + "\n"); resolve(worker); }
        else if (data.type === "out") for (const [stream, text] of data.segments) this.#waiting?.write(stream, stream === "stderr" ? RED(text) : text);
        else if (data.type === "fs") this.#applyChange(data.op);
        else if (data.type === "crash") { this.#waiting?.write("stderr", RED(`Python failed: ${data.message}`) + "\n"); reject(new Error(data.message)); this.#settle({code: 1}); }
        else this.#settle(data);
      };
      worker.onerror = event => {
        event.preventDefault();
        const message = event.message || "the Python worker could not start";
        this.#waiting?.write("stderr", RED(`Python failed: ${message}`) + "\n");
        this.#reset();
        reject(new Error(message));
        this.#settle({code: 1});
      };
    });
    this.#ready.catch(() => this.#reset());  // the failure was printed above; the next use starts a fresh worker
    worker.postMessage({type: "init", indexURL: this.#indexURL});
    return this.#ready;
  }

  /** Command. Resolve the request in flight. */
  #settle(result) {
    const waiting = this.#waiting;
    this.#waiting = null;
    waiting?.settle(result);
  }

  /** Command. Forget the worker (after a crash or an interrupt). */
  #reset() {
    this.#worker?.terminate();
    this.#worker = null;
    this.#ready = null;
  }

  /** Command. Send one request once Python is ready; resolves with the worker's reply. A load failure resolves {code: 1}. */
  #request(message, write) {
    return new Promise(resolve => {
      this.#waiting = {settle: resolve, write};
      this.#ensure(write).then(worker => worker.postMessage(message), () => {});  // a failed load already settled this request
    });
  }

  /**
   * Command. Run a workspace script.
   *
   * @param {{path: string, args: string[], cwd: string, files: object, dirs: string[], write: (stream, text) => void}} options
   * @returns {Promise<{code: number, interrupted?: boolean}>}
   */
  async run({path, args, cwd, files, dirs, write}) {
    const reply = await this.#request({type: "run", path, args, cwd, files, dirs}, write);
    return {code: reply.code, interrupted: reply.interrupted};
  }

  /** Command. Start a REPL over the files (a fresh namespace each time). */
  startRepl({cwd, files, dirs, write}) {
    return this.#request({type: "repl-start", cwd, files, dirs}, write);
  }

  /**
   * Command. Feed one line to the REPL.
   *
   * @returns {Promise<{more: boolean, exit: number | null, interrupted?: boolean, code?: number}>}
   */
  replPush(line, write) {
    return this.#request({type: "repl-push", line}, write);
  }

  /** Command. Drop a half-typed block in the REPL (Ctrl+C at the prompt). */
  replReset(write) {
    return this.#request({type: "repl-reset"}, write);
  }

  /** Command. Stop the running script by terminating Python. Returns whether something was running. */
  interrupt() {
    if (!this.#waiting) return false;
    this.#reset();
    this.#settle({code: 130, interrupted: true, more: false, exit: null});  // 130 = 128 + SIGINT
    return true;
  }

  /** Command. Stop Python (when the terminal is destroyed). */
  dispose() {
    this.#reset();
  }
}
