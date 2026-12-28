/**
 * Kernel Web Worker (module worker). Loads OpenCascade (replicad build, ~22 MB wasm) and the sketch solver, then
 * rebuilds documents and exports files on request. Messages are handled one at a time, in order.
 *
 * In:  {type: "init"} | {type: "rebuild", id, doc, upTo} | {type: "export", id, format: "step"|"stl", bodyIds}
 * Out: {type: "progress", stage, fraction?} | {type: "ready", ms} | {type: "result", id, result} |
 *      {type: "error", id, message, stack}
 * Rebuild results transfer their typed arrays; export results are {buffer: ArrayBuffer, mime, extension}.
 */
import opencascade from "replicad-opencascadejs";
import wasmUrl from "replicad-opencascadejs/wasm?url";
import * as replicad from "replicad";
import {initSolver, solveSketch} from "../sketch/solver.js";
import {createBuildCache, rebuild, exportStep, exportStl} from "./build.js";

const EXPORT_TYPES = {step: {mime: "application/step", extension: "step"}, stl: {mime: "model/stl", extension: "stl"}};

let kernel = null;  // {oc, cache} once loaded
let loading = null;  // the pending load, shared by every message that needs the kernel
let queue = Promise.resolve();  // messages run one after another (a rebuild must not start while another runs)

/**
 * Command. Posts a progress message.
 */
function progress(stage, fraction) {
  self.postMessage({type: "progress", stage, ...(fraction === undefined ? {} : {fraction})});
}

/**
 * Command (network). Downloads a file, reporting the fraction received when the size is known.
 *
 * @returns {Promise<ArrayBuffer>}
 */
async function download(url, stage) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not download ${url}: HTTP ${response.status}`);
  const total = Number(response.headers.get("content-length")) || 0;
  if (!total || !response.body) return response.arrayBuffer();
  const bytes = new Uint8Array(total);
  const reader = response.body.getReader();
  let received = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    bytes.set(value, received);
    received += value.length;
    progress(stage, received / total);
  }
  return bytes.buffer;
}

/**
 * Command. Loads OpenCascade and the solver once.
 *
 * @returns {Promise<{oc, cache}>}
 */
function load() {
  loading ??= (async () => {
    const t0 = performance.now();
    progress("download", 0);
    const wasmBinary = await download(wasmUrl, "download");
    progress("compile");
    const oc = await opencascade({wasmBinary, locateFile: () => wasmUrl});
    replicad.setOC(oc);
    progress("solver");
    await initSolver();
    kernel = {oc, cache: createBuildCache()};
    self.postMessage({type: "ready", ms: performance.now() - t0});
    return kernel;
  })();
  return loading;
}

/**
 * Pure function. A rebuild result with its typed arrays copied (the cache keeps the originals) and the list of
 * buffers to transfer.
 *
 * @returns {{result: Object, transfer: ArrayBuffer[]}}
 */
function transferable(result) {
  const transfer = [];
  const copy = array => { const out = array.slice(); transfer.push(out.buffer); return out; };
  const bodies = result.bodies.map(body => ({
    ...body,
    mesh: {...body.mesh, vertices: copy(body.mesh.vertices), normals: copy(body.mesh.normals), triangles: copy(body.mesh.triangles)},
    edges: {...body.edges, lines: copy(body.edges.lines)},
  }));
  return {result: {...result, bodies}, transfer};
}

/**
 * Command. Handles one message.
 */
async function handle(message) {
  if (message.type === "init") { await load(); return; }
  const {oc, cache} = await load();
  if (message.type === "rebuild") {
    const result = rebuild(message.doc, {
      oc, replicad, solveSketch, cache, upTo: message.upTo ?? null,
      onprogress: ({fraction, featureId}) => progress(`feature ${featureId}`, fraction),
    });
    const {result: out, transfer} = transferable(result);
    self.postMessage({type: "result", id: message.id, result: out}, transfer);
    return;
  }
  if (message.type === "export") {
    const type = EXPORT_TYPES[message.format];
    if (!type) throw new Error(`Unknown export format "${message.format}"`);
    const blob = message.format === "step" ? exportStep(cache, replicad, message.bodyIds) : exportStl(cache, replicad, message.bodyIds, {binary: true});
    const buffer = await blob.arrayBuffer();
    self.postMessage({type: "result", id: message.id, result: {buffer, ...type}}, [buffer]);
    return;
  }
  throw new Error(`Unknown kernel message type "${message.type}"`);
}

self.onmessage = event => {
  const message = event.data;
  queue = queue.then(() => handle(message)).catch(error => {
    const text = kernel && typeof WebAssembly !== "undefined" && error instanceof WebAssembly.Exception
      ? kernel.oc.getExceptionMessage(error).filter(Boolean).join(": ")
      : error?.message ?? String(error);
    self.postMessage({type: "error", id: message.id ?? null, message: text, stack: error?.stack ?? ""});
  });
};
