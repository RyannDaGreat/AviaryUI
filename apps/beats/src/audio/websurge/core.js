/**
 * SurgeCore: one WebSurge synth (the Surge XT engine compiled to WebAssembly) driven by timed events. It runs in two
 * places with this same code: inside an AudioWorklet (real-time playback on a secure page) and on the main thread
 * (WAV export and plain http, where the page renders audio ahead of the clock).
 *
 * The core owns a sample cursor. `render(until, left, right)` fills the samples from the cursor to `until`, applying
 * each queued event at its frame. Events carry frames (context time x sample rate). Surge renders in blocks of 32
 * frames, so an event takes effect at the next block start: at most 31 frames (0.7 ms at 44.1 kHz) late.
 *
 * This file is also copied into the AudioWorklet script by scripts/websurge_pack.mjs: it uses no import, and every
 * top-level `export` is stripped there. Keep it that way.
 */

/** Where Surge looks for its wavetables inside the engine's file system. */
export const DATA_ROOT = "/SurgeXTData";
/** The one file every patch is written to before Surge loads it (a patch is loaded from a path). */
const PATCH_FILE = "/patch.fxp";
/** Frames rendered per call into the engine's buffers: a few blocks, so a long span does not need a huge buffer. */
const CHUNK_FRAMES = 1024;
/** An engine that stays below this peak for IDLE_SECONDS with no key held is skipped (written as silence): -100 dB. */
const IDLE_PEAK = 1e-5;
const IDLE_SECONDS = 2;
/** Surge velocities and keys are MIDI numbers: 0..127. */
const MIDI_MAX = 127;

/** Event kinds. */
export const EVENT = {NOTE_ON: 1, NOTE_OFF: 2, ALL_OFF: 3, PARAM: 4, MACRO: 5, TEMPO: 6, PATCH: 7, CC: 8, BEND: 9};

/**
 * Pure function. The text of an error thrown by Emscripten code (its errors may carry no message).
 *
 * @param {*} error
 * @returns {string}
 * @example describeError(new Error("nope")) // "nope"
 * @example describeError({errno: 44}) // "errno 44"
 */
export function describeError(error) {
  if (!error) return String(error);
  if (error.message) return error.message;
  if (error.errno !== undefined) return `errno ${error.errno}`;
  return String(error);
}

/**
 * Command. Make a directory and its parents in an Emscripten file system (an existing one is left alone: tested first,
 * because Emscripten errors carry no readable code in a build without assertions).
 *
 * @param {object} FS
 * @param {string} path - absolute
 */
export function makeDirs(FS, path) {
  let built = "";
  for (const part of path.split("/").filter(Boolean)) {
    built += `/${part}`;
    if (!FS.analyzePath(built).exists) FS.mkdir(built);
  }
}

export class SurgeCore {
  /**
   * Command, async. Start an engine, mount the wavetables, create the synth.
   *
   * @param {Function} createEngine - the Emscripten factory (createSurgeEngine)
   * @param {{wasmBinary: ArrayBuffer|Uint8Array, sampleRate: number, wavetables: {files: {p: string, o: number, n: number}[], bytes: Uint8Array}, onError: (message: string) => void}} options
   * @returns {Promise<SurgeCore>}
   */
  static async create(createEngine, {wasmBinary, sampleRate, wavetables, onError}) {
    const module = await createEngine({wasmBinary});
    const core = new SurgeCore(module, sampleRate, onError);
    makeDirs(module.FS, DATA_ROOT);
    for (const file of wavetables.files) {
      makeDirs(module.FS, `${DATA_ROOT}/${file.p.slice(0, file.p.lastIndexOf("/"))}`);
      module.FS.writeFile(`${DATA_ROOT}/${file.p}`, wavetables.bytes.subarray(file.o, file.o + file.n), {canOwn: true});  // canOwn: the file shares the bytes, so several engines hold one copy
    }
    if (!core.sh.init(sampleRate, DATA_ROOT)) throw new Error("Surge did not start (sh_init failed)");
    core.left = module._malloc(CHUNK_FRAMES * 4);
    core.right = module._malloc(CHUNK_FRAMES * 4);
    return core;
  }

  /**
   * Command. Wrap an engine module (use SurgeCore.create).
   *
   * @param {object} module - the instantiated Emscripten module
   * @param {number} sampleRate
   * @param {(message: string) => void} onError
   */
  constructor(module, sampleRate, onError) {
    const wrap = (name, ret, args) => module.cwrap(name, ret, args);
    this.module = module;
    this.sampleRate = sampleRate;
    this.onError = onError;
    this.sh = {
      init: wrap("sh_init", "number", ["number", "string"]),
      render: wrap("sh_render", "number", ["number", "number", "number"]),
      noteOn: wrap("sh_note_on", null, ["number", "number", "number"]),
      noteOff: wrap("sh_note_off", null, ["number", "number", "number"]),
      allOff: wrap("sh_all_notes_off", null, []),
      cc: wrap("sh_cc", null, ["number", "number", "number"]),
      bend: wrap("sh_pitch_bend", null, ["number", "number"]),
      setParam: wrap("sh_set_param", null, ["number", "number"]),
      getParam: wrap("sh_get_param", "number", ["number"]),
      paramCount: wrap("sh_param_count", "number", []),
      setMacro: wrap("sh_set_macro", null, ["number", "number"]),
      setTempo: wrap("sh_set_tempo", "number", ["number"]),
      loadPatch: wrap("sh_load_patch_path", "number", ["string", "string"]),
    };
    this.events = [];
    /** Frame of the next sample to render. */
    this.cursor = 0;
    this.held = new Set();
    this.quietFrames = 0;
    this.patchName = "";
    /** Optional callback(a): a PATCH event has been applied (a is the event's own number). */
    this.onPatch = null;
    this.left = 0;
    this.right = 0;
  }

  /**
   * Command. Queue an event at a frame (events with the same frame keep their order).
   *
   * @param {number} frame
   * @param {number} kind - EVENT.*
   * @param {number} [a] - NOTE_ON/NOTE_OFF: key; PARAM/MACRO: index; TEMPO: bpm; CC: controller; BEND: value; PATCH: a number handed back to onPatch
   * @param {number} [b] - NOTE_ON: velocity 0..1; PARAM/MACRO: value; CC: value
   * @param {Uint8Array|null} [bytes] - PATCH: the .fxp file
   * @param {string} [name] - PATCH: its name
   */
  push(frame, kind, a = 0, b = 0, bytes = null, name = "") {
    const event = {frame: Math.round(frame), kind, a, b, bytes, name};
    let index = this.events.length;
    while (index > 0 && this.events[index - 1].frame > event.frame) index--;
    this.events.splice(index, 0, event);
  }

  /**
   * Command. Forget queued events at or after a frame (a transport stop cancels notes that were scheduled ahead).
   *
   * @param {number} frame
   */
  dropFrom(frame) {
    this.events = this.events.filter(event => event.frame < frame);
  }

  /**
   * Command. Apply one event to the synth.
   *
   * @param {{kind: number, a: number, b: number, bytes: Uint8Array|null, name: string}} event
   */
  apply({kind, a, b, bytes, name}) {
    const {sh} = this;
    switch (kind) {
      case EVENT.NOTE_ON: this.held.add(a); this.quietFrames = 0; sh.noteOn(0, a, Math.max(1, Math.round(b * MIDI_MAX))); break;
      case EVENT.NOTE_OFF: this.held.delete(a); sh.noteOff(0, a, 0); break;
      case EVENT.ALL_OFF: this.held.clear(); sh.allOff(); break;
      case EVENT.PARAM: sh.setParam(a, b); break;
      case EVENT.MACRO: sh.setMacro(a, b); break;
      case EVENT.TEMPO: sh.setTempo(a); break;
      case EVENT.CC: sh.cc(0, a, b); break;
      case EVENT.BEND: sh.bend(0, a); break;
      case EVENT.PATCH: this.loadPatch(bytes, name); this.onPatch?.(a); break;
      default: throw new Error(`Unknown WebSurge event kind ${kind}`);
    }
  }

  /**
   * Command. Load a patch file; a patch Surge refuses is reported (never ignored).
   *
   * @param {Uint8Array} bytes - an .fxp file
   * @param {string} name
   */
  loadPatch(bytes, name) {
    this.held.clear();
    try {
      this.module.FS.writeFile(PATCH_FILE, bytes);
      if (!this.sh.loadPatch(PATCH_FILE, name)) this.onError(`Surge refused the patch "${name}"`);
    } catch (error) {
      this.onError(`Loading the patch "${name}" failed: ${describeError(error)}`);
    }
    this.patchName = name;
    this.quietFrames = 0;
  }

  /**
   * Query. Whether the engine is being skipped: nothing held, and silent for a while.
   *
   * @returns {boolean}
   */
  idle() {
    return this.held.size === 0 && this.quietFrames > IDLE_SECONDS * this.sampleRate;
  }

  /**
   * Command. Render `count` frames from the engine into the output arrays (silence when idle).
   *
   * @param {number} count
   * @param {Float32Array} left
   * @param {Float32Array} right
   * @param {number} offset - first output index
   */
  span(count, left, right, offset) {
    if (this.idle()) {
      left.fill(0, offset, offset + count);
      right.fill(0, offset, offset + count);
      this.quietFrames += count;
      return;
    }
    let peak = 0;
    for (let done = 0; done < count;) {
      const n = Math.min(CHUNK_FRAMES, count - done);
      this.sh.render(this.left, this.right, n);
      const heap = this.module.HEAPF32, l = this.left >> 2, r = this.right >> 2;
      const outL = heap.subarray(l, l + n), outR = heap.subarray(r, r + n);
      left.set(outL, offset + done);
      right.set(outR, offset + done);
      for (let index = 0; index < n; index++) peak = Math.max(peak, Math.abs(outL[index]), Math.abs(outR[index]));
      done += n;
    }
    this.quietFrames = peak < IDLE_PEAK ? this.quietFrames + count : 0;
  }

  /**
   * Command. Render every sample from the cursor up to `until`, applying queued events at their frames; the cursor ends
   * at `until`. Events before the cursor are applied at once.
   *
   * @param {number} until - frame (exclusive)
   * @param {Float32Array} left - output, at least until - cursor long from `offset`
   * @param {Float32Array} right
   * @param {number} [offset=0]
   */
  render(until, left, right, offset = 0) {
    let at = offset;
    while (this.cursor < until) {
      const next = this.events[0];
      if (next && next.frame <= this.cursor) { this.events.shift(); this.apply(next); continue; }
      const stop = next && next.frame < until ? next.frame : until;
      this.span(stop - this.cursor, left, right, at);
      at += stop - this.cursor;
      this.cursor = stop;
    }
  }
}
