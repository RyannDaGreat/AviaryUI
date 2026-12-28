// Whisper in a worker: loads the bundled model (no remote hub), detects the spoken language, and transcribes chunks
// with word timestamps, streaming partial text. Protocol: see src/lib/transcriber.svelte.js (the only client).
import {env, pipeline, Tensor, WhisperTextStreamer, InterruptableStoppingCriteria} from "@huggingface/transformers";
import ortWasm from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import ortFactory from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import MODEL_SIZES from "../lib/model-sizes.json";  // file -> bytes, written by scripts/model-sizes.mjs

const MODEL_ID = "whisper-base";  // folder under public/models/ (onnx-community/whisper-base_timestamped)
const WARMUP_SECONDS = 1;  // a short silent pass compiles the GPU shaders before the user's first real run
const SAMPLE_RATE = 16000;  // Whisper's input rate
// WebGPU: the encoder (most of the compute) runs in fp16 on the GPU; the decoder stays q8 on WASM, where the per-token
// work is small and the q8 file is shared with the WASM-only path. Without shader-f16, everything runs on WASM.
const PLANS = {
  webgpu: {device: {encoder_model: "webgpu", decoder_model_merged: "wasm"}, dtype: {encoder_model: "fp16", decoder_model_merged: "q8"}, label: "WebGPU"},
  wasm: {device: "wasm", dtype: {encoder_model: "q8", decoder_model_merged: "q8"}, label: "WASM"},
};

const CONFIG_FILES = ["config.json", "generation_config.json", "preprocessor_config.json", "tokenizer.json", "tokenizer_config.json"];  // what the pipeline fetches besides the ONNX files
const ONNX_SUFFIX = {q8: "_quantized", fp16: "_fp16"};

let asr = null;
let plan = null;
const stopping = new InterruptableStoppingCriteria();
let cancelled = new Set();
// Decoding runs as one long chain of promises, so a "cancel" message waits until a chunk ends. When the page is
// cross-origin isolated it also shares this flag (the id of the job to stop), which the decoder checks after every token.
let cancelFlag = null;

/**
 * Command. Posts a message to the page.
 *
 * @param {object} message - Protocol message
 * @param {Transferable[]} [transfer] - Buffers to move
 */
function post(message, transfer = []) {
  self.postMessage(message, transfer);
}

/**
 * Query. Picks the execution plan this browser can run: WebGPU with fp16 shaders, else WASM.
 *
 * @param {"auto"|"webgpu"|"wasm"} wanted - The user's choice
 * @returns {Promise<{name: string, reason: string}>}
 */
async function choosePlan(wanted) {
  if (wanted === "wasm") return {name: "wasm", reason: "chosen"};
  const adapter = await navigator.gpu?.requestAdapter({powerPreference: "high-performance"});
  if (!adapter) return {name: "wasm", reason: "no WebGPU adapter"};
  if (!adapter.features.has("shader-f16")) return {name: "wasm", reason: "GPU lacks fp16 shaders"};
  return {name: "webgpu", reason: wanted === "webgpu" ? "chosen" : "auto"};
}

/**
 * Query. The files a plan downloads, so the page can show a total before the first byte arrives.
 *
 * @param {string} name - Plan name ("webgpu" or "wasm")
 * @returns {string[]} Paths under the model folder, e.g. "onnx/encoder_model_quantized.onnx"
 *
 * @example plannedFiles("wasm") // ["config.json", ..., "onnx/encoder_model_quantized.onnx", "onnx/decoder_model_merged_quantized.onnx"]
 */
function plannedFiles(name) {
  const onnx = Object.entries(PLANS[name].dtype).map(([model, dtype]) => `onnx/${model}${ONNX_SUFFIX[dtype]}.onnx`);
  return [...CONFIG_FILES, ...onnx];
}

/**
 * Query. The planned file a progress report belongs to (the report names it with a longer path), or undefined.
 *
 * @param {string[]} files - Planned files
 * @param {string} reported - File name in transformers.js's progress report
 * @returns {string|undefined}
 *
 * @example plannedFileFor(["tokenizer.json", "onnx/encoder_model_quantized.onnx"], "whisper-base/onnx/encoder_model_quantized.onnx") // "onnx/encoder_model_quantized.onnx"
 */
function plannedFileFor(files, reported) {
  return files.find(file => reported.endsWith(file));
}

/**
 * Command. Loads the pipeline for a plan, posting byte progress per file.
 *
 * @param {string} name - Plan name ("webgpu" or "wasm")
 * @param {string} modelBase - Absolute path (no scheme) of the models folder on this origin
 */
async function loadPlan(name, modelBase) {
  env.allowRemoteModels = false;  // the model ships with the site; never ask a remote hub
  env.allowLocalModels = true;
  env.localModelPath = modelBase;
  env.backends.onnx.wasm.wasmPaths = {wasm: new URL(ortWasm, self.location.href).href, mjs: new URL(ortFactory, self.location.href).href};
  env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(navigator.hardwareConcurrency ?? 1, 8) : 1;  // threads need SharedArrayBuffer; past 8 the speedup flattens and the UI thread starves
  const {device, dtype} = PLANS[name];
  const files = plannedFiles(name);
  post({type: "plan", files: Object.fromEntries(files.map(file => [file, MODEL_SIZES[file]]))});  // sizes come from the build: a server without Content-Length reports no total
  asr = await pipeline("automatic-speech-recognition", MODEL_ID, {
    device, dtype,
    progress_callback: info => {
      if (info.status !== "progress" && info.status !== "done") return;
      const file = plannedFileFor(files, info.file);
      if (!file) return console.warn(`Model file ${info.file} is not in the load plan; its progress is not shown`);  // the bar still ends at ready
      post({type: "progress", file, loaded: info.status === "done" ? MODEL_SIZES[file] : info.loaded, total: MODEL_SIZES[file]});
    },
  });
  plan = name;
  await asr(new Float32Array(SAMPLE_RATE * WARMUP_SECONDS), {language: "en", task: "transcribe"});
}

/**
 * Command. Loads the model on the best available device; falls back to WASM if the WebGPU session fails, and says so.
 *
 * @param {{device: string, modelBase: string, flag: Int32Array|null}} message - Load request (flag: shared cancel flag)
 */
async function load({device, modelBase, flag}) {
  cancelFlag = flag;
  const choice = await choosePlan(device);
  let note = choice.reason;
  try {
    await loadPlan(choice.name, modelBase);
  } catch (error) {
    if (choice.name !== "webgpu") throw error;
    note = `WebGPU failed (${error.message}); using WASM`;  // reported to the user in the status bar, not hidden
    console.warn(note);
    await asr?.dispose?.();
    await loadPlan("wasm", modelBase);
  }
  post({type: "ready", device: plan, label: PLANS[plan].label, threads: env.backends.onnx.wasm.numThreads, note});
}

/**
 * Command. Scores every language token after <|startoftranscript|> for up to 30 s of audio.
 *
 * @param {{id: number, audio: Float32Array}} message - Float32Array [N] mono 16 kHz
 */
async function detect({id, audio}) {
  const {input_features} = await asr.processor(audio);
  const config = asr.model.generation_config;
  const start = new Tensor("int64", BigInt64Array.from([BigInt(config.decoder_start_token_id)]), [1, 1]);
  const {logits} = await asr.model({input_features, decoder_input_ids: start});
  const entries = Object.entries(config.lang_to_id).map(([token, index]) => [token.slice(2, -2), logits.data[index]]);
  const top = Math.max(...entries.map(([, score]) => score));
  const weights = entries.map(([code, score]) => [code, Math.exp(score - top)]);
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  post({type: "language", id, probabilities: weights.map(([code, weight]) => [code, weight / total]).sort((a, b) => b[1] - a[1])});
}

/**
 * Command. Transcribes the given sample ranges in order, posting partial text while decoding and the words of each
 * chunk as soon as it finishes. Silent chunks are skipped: Whisper invents text on silence.
 *
 * @param {{id: number, audio: Float32Array, chunks: {start: number, end: number, silent: boolean}[], language: string, task: string}} message
 */
async function transcribe({id, audio, chunks, language, task}) {
  for (const [index, chunk] of chunks.entries()) {
    await new Promise(resolve => setTimeout(resolve));  // let a waiting "cancel" message in between chunks
    if (cancelled.has(id)) break;
    post({type: "chunk-start", id, index, total: chunks.length, start: chunk.start / SAMPLE_RATE, end: chunk.end / SAMPLE_RATE});
    if (chunk.silent) { post({type: "chunk", id, index, words: []}); continue; }
    let partial = "";
    const streamer = new WhisperTextStreamer(asr.tokenizer, {skip_prompt: true, callback_function: text => { partial += text; post({type: "partial", id, index, text: partial}); },
      token_callback_function: () => { if (cancelFlag && Atomics.load(cancelFlag, 0) === id) { cancelled.add(id); stopping.interrupt(); } }});
    stopping.reset();
    const result = await asr(audio.subarray(chunk.start, chunk.end), {return_timestamps: "word", language, task, streamer, stopping_criteria: stopping});
    if (cancelled.has(id)) break;
    const offset = chunk.start / SAMPLE_RATE, length = (chunk.end - chunk.start) / SAMPLE_RATE;
    // Whisper pads every window to 30 s, so on short or noisy audio it can place words past the audio's end: clamp both
    // ends into the chunk. The last word can lack an end: it lasts to the chunk's end.
    const words = (result.chunks ?? []).filter(word => word.text.trim()).map(({text, timestamp: [start, end]}) => {
      const from = Math.min(start, length);
      return {text, start: offset + from, end: offset + Math.max(from, Math.min(end ?? length, length))};
    });
    post({type: "chunk", id, index, words});
  }
  post({type: "done", id, cancelled: cancelled.has(id)});
  cancelled.delete(id);
}

const HANDLERS = {load, detect, transcribe};

self.onmessage = async ({data}) => {
  if (data.type === "cancel") { cancelled.add(data.id); stopping.interrupt(); return; }
  try {
    await HANDLERS[data.type](data);
  } catch (error) {
    console.error(error);
    post({type: "error", id: data.id, request: data.type, message: error.message ?? String(error)});
  }
};
