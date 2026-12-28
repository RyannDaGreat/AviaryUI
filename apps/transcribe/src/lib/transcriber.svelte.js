// The page's handle on the Whisper worker: reactive load state, and promise-based jobs run one at a time.
import WhisperWorker from "../worker/whisper.worker.js?worker";

/**
 * Pure function. Sums per-file byte progress into one fraction.
 *
 * @param {Record<string, {loaded: number, total: number}>} files - Progress by file name
 * @returns {number} Fraction in [0, 1]
 *
 * @example loadFraction({"a.onnx": {loaded: 50, total: 100}, "b.json": {loaded: 10, total: 10}}) // 0.5454545454545454
 * @example loadFraction({}) // 0
 */
export function loadFraction(files) {
  const all = Object.values(files);
  const total = all.reduce((sum, file) => sum + (file.total || 0), 0);
  return total ? all.reduce((sum, file) => sum + (file.loaded || 0), 0) / total : 0;
}

export class Transcriber {
  status = $state("idle");  // idle | loading | ready | error
  files = $state({});  // byte progress per model file while loading
  device = $state("");  // "WebGPU" or "WASM" once ready
  threads = $state(1);
  note = $state("");  // why this device (or why WebGPU fell back)
  error = $state("");
  busy = $state(false);  // a job is running
  #worker = null;
  #nextId = 1;
  #jobs = new Map();  // id -> {resolve, reject, handlers}
  #queue = Promise.resolve();
  #loading = null;
  #cancelFlag = null;  // shared with the worker when the page is cross-origin isolated: stops decoding mid-chunk

  /**
   * Command. Starts the worker and loads the model once; later calls return the same promise.
   *
   * @param {"auto"|"webgpu"|"wasm"} device - Execution preference
   * @returns {Promise<void>}
   */
  load(device = "auto") {
    if (this.#loading) return this.#loading;
    this.status = "loading";
    this.error = "";
    this.#worker = new WhisperWorker();
    this.#worker.onmessage = ({data}) => this.#receive(data);
    this.#worker.onerror = event => this.#fail(event.message || "The speech worker crashed");
    this.#loading = new Promise((resolve, reject) => this.#jobs.set(0, {resolve, reject, handlers: {}}));
    // A path, not a URL: transformers.js only probes local files (the processor config) when the path has no scheme.
    this.#cancelFlag = self.crossOriginIsolated ? new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT)) : null;
    this.#worker.postMessage({type: "load", device, modelBase: new URL("./models/", location.href).pathname, flag: this.#cancelFlag});
    return this.#loading;
  }

  /**
   * Command. Stops the worker so the next load picks a new device.
   */
  reset() {
    this.#worker?.terminate();
    for (const job of this.#jobs.values()) job.reject(new Error("Model restarted"));
    this.#jobs.clear();
    Object.assign(this, {status: "idle", files: {}, device: "", note: "", busy: false});
    this.#loading = null;
    this.#queue = Promise.resolve();
  }

  /**
   * Command. Detects the spoken language of up to 30 s of audio.
   *
   * @param {Float32Array} audio - Float32Array [N] mono 16 kHz (copied to the worker)
   * @returns {Promise<[string, number][]>} Language codes with probabilities, most likely first
   */
  detect(audio) {
    return this.#run({type: "detect", audio: audio.slice()}, {}).then(message => message.probabilities);
  }

  /**
   * Command. Transcribes sample ranges of a recording; handlers receive progress as it happens.
   *
   * @param {Float32Array} audio - Float32Array [N] mono 16 kHz (copied to the worker)
   * @param {{start: number, end: number, silent: boolean}[]} chunks - Sample ranges (from splitAtSilences)
   * @param {{language: string, task?: string}} options - Language code; task "transcribe" or "translate"
   * @param {{onChunkStart?: Function, onPartial?: Function, onChunk?: Function}} handlers - Progress callbacks
   * @returns {{id: number, done: Promise<{cancelled: boolean}>}}
   */
  transcribe(audio, chunks, {language, task = "transcribe"}, handlers = {}) {
    const id = this.#nextId;
    return {id, done: this.#run({type: "transcribe", audio: audio.slice(), chunks, language, task}, handlers)};
  }

  /**
   * Command. Asks the worker to stop a transcription after (or inside) its current chunk.
   *
   * @param {number} id - Job id from transcribe()
   */
  cancel(id) {
    if (this.#cancelFlag) Atomics.store(this.#cancelFlag, 0, id);
    this.#worker?.postMessage({type: "cancel", id});
  }

  /** Command. Queues a job behind the running one and posts it when its turn comes. */
  #run(message, handlers) {
    const id = this.#nextId++;
    const job = this.#queue.then(() => this.load()).then(() => new Promise((resolve, reject) => {
      this.busy = true;
      this.#jobs.set(id, {resolve, reject, handlers});
      this.#worker.postMessage({...message, id}, [message.audio.buffer]);
    })).finally(() => { this.busy = this.#jobs.size > (this.#jobs.has(0) ? 1 : 0); });
    this.#queue = job.catch(() => {});  // a failed job must not block the next one; its own caller gets the rejection
    return job;
  }

  /** Command. Routes a worker message to load state or its job. */
  #receive(data) {
    if (data.type === "plan") { this.files = Object.fromEntries(Object.entries(data.files).map(([file, total]) => [file, {loaded: 0, total}])); return; }
    if (data.type === "progress") { this.files = {...this.files, [data.file]: {loaded: data.loaded, total: data.total}}; return; }
    if (data.type === "ready") {
      Object.assign(this, {status: "ready", device: data.label, threads: data.threads, note: data.note});
      this.#settle(0, "resolve");
      return;
    }
    if (data.type === "error" && data.request === "load") { this.#fail(data.message); return; }
    const job = this.#jobs.get(data.id);
    if (!job) return;  // a late message from a job the page already dropped (after reset)
    const {handlers} = job;
    if (data.type === "chunk-start") handlers.onChunkStart?.(data);
    else if (data.type === "partial") handlers.onPartial?.(data);
    else if (data.type === "chunk") handlers.onChunk?.(data);
    else if (data.type === "error") this.#settle(data.id, "reject", new Error(data.message));
    else this.#settle(data.id, "resolve", data);  // done, language
  }

  /** Command. Records a load failure and rejects the load promise. */
  #fail(message) {
    Object.assign(this, {status: "error", error: message});
    this.#settle(0, "reject", new Error(message));
    this.#loading = null;
  }

  /** Command. Resolves or rejects a job and forgets it. */
  #settle(id, how, value) {
    const job = this.#jobs.get(id);
    if (!job) return;
    this.#jobs.delete(id);
    job[how](value);
  }
}
