// Environment-agnostic Whisper helpers (used by the browser worker and by the Node demo builder).
import { pipeline, env, Tensor, TextStreamer, InterruptableStoppingCriteria } from '@huggingface/transformers';

export const SR = 16000;
export const WINDOW_S = 30;

export const MODELS = {
  tiny: { id: 'whisper-tiny', label: 'Tiny', params: '39M' },
  base: { id: 'whisper-base', label: 'Base', params: '74M' },
};

/** Configure transformers.js so it never talks to a remote hub. */
export function configureEnv({ modelBase, wasmUrls, node = false }) {
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = modelBase;
  env.useBrowserCache = false;
  if (!node && wasmUrls) {
    // Point ONNX Runtime Web at the copies bundled with the site (the default would be a CDN).
    env.backends.onnx.wasm.wasmPaths = { mjs: wasmUrls.mjs, wasm: wasmUrls.wasm };
  }
}

export async function loadTranscriber({ model = 'base', device = 'wasm', onProgress, sessionOptions }) {
  const id = MODELS[model].id;
  const opts = { device, progress_callback: onProgress };
  if (sessionOptions) opts.session_options = sessionOptions;
  if (device === 'webgpu') {
    opts.dtype = { encoder_model: 'fp16', decoder_model_merged: 'q4f16' };
  } else {
    opts.dtype = { encoder_model: 'q8', decoder_model_merged: 'q8' };
  }
  const t = await pipeline('automatic-speech-recognition', id, opts);
  return t;
}

/** Split PCM into <=30 s windows, cutting at the quietest moment near the limit. */
export function planWindows(pcm, sr = SR, maxS = WINDOW_S) {
  const N = pcm.length;
  const max = Math.floor(maxS * sr);
  const out = [];
  let start = 0;
  const frame = Math.floor(0.1 * sr);
  while (start < N) {
    let end = Math.min(start + max, N);
    if (end < N) {
      // search the last 6 s of the window for the quietest 100 ms frame
      const from = Math.max(start + Math.floor(sr * 8), end - Math.floor(6 * sr));
      let best = end, bestE = Infinity;
      for (let p = from; p + frame <= end; p += frame) {
        let e = 0;
        for (let i = p; i < p + frame; i += 4) e += pcm[i] * pcm[i];
        if (e < bestE) { bestE = e; best = p + (frame >> 1); }
      }
      end = best;
    }
    out.push([start, end]);
    start = end;
  }
  return out;
}

export function rms(pcm, from = 0, to = pcm.length) {
  let e = 0, n = 0;
  for (let i = from; i < to; i += 3) { e += pcm[i] * pcm[i]; n++; }
  return n ? Math.sqrt(e / n) : 0;
}

/** First point where the audio is clearly non-silent (helps language detection). */
function firstLoud(pcm, sr) {
  const step = Math.floor(sr * 0.25);
  const base = rms(pcm);
  const thr = Math.max(0.004, base * 0.5);
  for (let p = 0; p + step < pcm.length; p += step) {
    if (rms(pcm, p, p + step) > thr) return Math.max(0, p - step);
  }
  return 0;
}

export async function detectLanguage(t, pcm, sr = SR) {
  const from = firstLoud(pcm, sr);
  const seg = pcm.subarray(from, Math.min(pcm.length, from + WINDOW_S * sr));
  const inputs = await t.processor(seg);
  const gc = t.model.generation_config;
  const l2i = gc.lang_to_id; // {"<|en|>": 50259, ...}
  const sot = gc.decoder_start_token_id ?? t.tokenizer.model.tokens_to_ids.get('<|startoftranscript|>');
  const out = await t.model.forward({
    input_features: inputs.input_features,
    decoder_input_ids: new Tensor('int64', BigInt64Array.from([BigInt(sot)]), [1, 1]),
  });
  const logits = out.logits.data; // [1,1,V]
  const entries = Object.entries(l2i);
  let max = -Infinity;
  for (const [, id] of entries) if (logits[id] > max) max = logits[id];
  let sum = 0;
  const scored = entries.map(([tok, id]) => {
    const p = Math.exp(logits[id] - max);
    sum += p;
    return { code: tok.replace(/[<|>]/g, ''), p };
  });
  scored.forEach((s) => (s.p /= sum));
  scored.sort((a, b) => b.p - a.p);
  return scored.slice(0, 5);
}

/** Convert pipeline word chunks to our word objects, shifting by the window offset. */
function toWords(chunks, offset, windowEnd) {
  const words = [];
  for (const c of chunks || []) {
    const text = String(c.text ?? '').trim();
    if (!text) continue;
    let [s, e] = c.timestamp || [0, null];
    if (s == null) s = 0;
    if (e == null || e < s) e = s + 0.3;
    const lim = windowEnd - offset;
    s = Math.min(s, lim);
    e = Math.min(e, lim);
    words.push({ t: text, s: +(s + offset).toFixed(2), e: +(e + offset).toFixed(2) });
  }
  return words;
}

// Whisper loves to hallucinate these on silence / music.
const HALLUCINATIONS = [
  /^\W*thanks? for watching\W*$/i, /^\W*thank you\.?\W*$/i, /^\W*you\W*$/i,
  /^\W*subtitles? by .*$/i, /^\W*amara\.org.*$/i, /^\W*\[?(music|applause|silence)\]?\W*$/i,
  /^\W*gracias por ver.*$/i, /^\W*sous-titr.*$/i,
];

export function isHallucination(text) {
  return HALLUCINATIONS.some((r) => r.test(text.trim()));
}

/**
 * Transcribe PCM (16 kHz mono Float32) window by window.
 * onWindow(words, info) is called after every window; onStream(text, info) while tokens are generated.
 */
export async function transcribePcm(t, pcm, opts = {}) {
  const { language = null, task = 'transcribe', onWindow, onStream, onStart, offsetS = 0, sr = SR } = opts;
  const stopper = new InterruptableStoppingCriteria();
  if (opts.signal) opts.signal.stop = () => stopper.interrupt();
  const windows = planWindows(pcm, sr);
  const all = [];
  let usedLanguage = language;
  for (let wi = 0; wi < windows.length; wi++) {
    const [a, b] = windows[wi];
    const seg = pcm.subarray(a, b);
    const info = { index: wi, count: windows.length, from: a / sr + offsetS, to: b / sr + offsetS };
    await new Promise((r) => setTimeout(r, 0)); // let a pending cancel message through
    if (opts.shouldStop?.()) break;
    onStart?.(info);
    if (seg.length < sr * 0.3 || rms(seg) < 0.0015) {
      onWindow?.([], info);
      continue;
    }
    // stream the draft text
    let tokenBuf = [];
    const streamer = new TextStreamer(t.tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: () => {},
      token_callback_function: (tokens) => {
        tokenBuf.push(...tokens.map(Number));
        if (onStream) {
          const text = t.tokenizer.decode(tokenBuf, { skip_special_tokens: false });
          let ts = 0;
          for (const m of text.matchAll(/<\|(\d+(?:\.\d+)?)\|>/g)) ts = Math.max(ts, +m[1]);
          onStream(text.replace(/<\|[^|]*\|>/g, '').trim(), info, ts);
        }
      },
    });
    const kw = {
      return_timestamps: 'word',
      task,
      streamer,
      stopping_criteria: stopper,
    };
    if (usedLanguage) kw.language = usedLanguage;
    let res;
    try {
      res = await t(seg, kw);
    } catch (err) {
      // Some multilingual+timestamp edge cases throw when attention alignment fails; retry without word timing.
      if (opts.shouldStop?.()) break;
      console.warn('word timestamps failed, retrying coarse:', err);
      tokenBuf = [];
      res = await t(seg, { ...kw, return_timestamps: true });
      const coarse = (res.chunks || []).flatMap((c) => {
        const ws = String(c.text).trim().split(/\s+/).filter(Boolean);
        const [s0, e0] = c.timestamp;
        const e1 = e0 ?? s0 + 2;
        return ws.map((w, i) => ({ text: w, timestamp: [s0 + ((e1 - s0) * i) / ws.length, s0 + ((e1 - s0) * (i + 1)) / ws.length] }));
      });
      res = { chunks: coarse };
    }
    if (opts.shouldStop?.()) break;
    let words = toWords(res.chunks, a / sr + offsetS, b / sr + offsetS);
    if (words.length && isHallucination(words.map((w) => w.t).join(' '))) words = [];
    all.push(...words);
    onWindow?.(words, info);
  }
  return { words: all, language: usedLanguage };
}

export { env };
