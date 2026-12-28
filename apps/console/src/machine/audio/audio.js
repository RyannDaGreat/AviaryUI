// FLOE-8 audio on the main thread: runs the chip (chip.js) in an AudioWorklet when the browser offers one (secure
// contexts only: https or localhost), else on the main thread in a ScriptProcessorNode. Both behave the same.
//
// PUBLIC API (stable: the Lua runtime, SFX editor and tracker UI call exactly these)
//   const audio = new Audio()
//   await audio.start()          call from a user gesture (click / key); creates the AudioContext. Safe to call again.
//   audio.load(cartAudioData)    {sfx, instruments, patterns, songs} from cart.js
//   audio.playSfx(id, channel = -1, offset = 0) / audio.stopSfx(id = -1) / audio.previewSfx(sfxObject, channel, offset)
//   audio.playSong(id, orderIndex = 0) / audio.stopSong()
//   audio.previewPattern(patternId, row = 0, bpm = 120) / audio.playPatternRow(patternId, row, bpm = 120)
//   audio.playNote(channel, midi, instrument, durationTicks) / audio.releaseNote(channel) / audio.stopChannel(channel)
//   audio.stopAll() / audio.setVolume(0..1)
//   audio.onstatus = status => ...   about STATUS_HZ (30) times a second; status as Chip.status() in chip.js
//   audio.onerror = error => ...     a call that failed inside the worklet (default: the error is thrown, uncaught)
//   audio.started, audio.mode        true once start() finished; "worklet" | "script" | null
//   await audio.close()
// Every call is validated at once on the main thread (it throws synchronously on bad arguments or data, in both modes).
// Before start() nothing sounds; load, setVolume and the last music call (playSong / previewPattern / stopSong /
// stopAll) are remembered and applied when start() runs. SFX and notes asked for before start() is called are not
// replayed later: they belong to the moment they were asked for. Those asked for while start() is still loading the
// worklet are replayed in order once it is ready: the first click or key press is the gesture that starts audio and
// also asks for a sound, and the worklet takes a few ms to load.
import workletUrl from "./worklet.js?worker&url";
import {Chip, CHIP_METHODS, STATUS_HZ} from "./chip.js";

const SCRIPT_BUFFER_FRAMES = 1024;  // ScriptProcessor block: ~21 ms at 48 kHz, big enough to survive main-thread hiccups
const MIRROR_SAMPLE_RATE = 48000;  // the validation mirror never renders, so its rate does not matter
const MUSIC_OPS = ["playSong", "previewPattern", "stopSong", "stopAll"];

export class Audio {
  /** Command. Creates a stopped audio system (no AudioContext yet). */
  constructor() {
    this.onstatus = null;
    this.onerror = null;
    this.context = null;
    this.mode = null;
    this.started = false;
    this.port = null;  // worklet mode: the node's MessagePort
    this.chip = null;  // script mode: the chip that renders
    this.mirror = new Chip(MIRROR_SAMPLE_RATE);  // validates every call synchronously
    this.pending = new Map();  // before start(): "load" | "setVolume" | "music" -> {op, args}
    this.inflight = [];  // calls made while start() is loading the worklet, replayed in order when it is ready: [{op, args}]
  }

  /**
   * Command. Creates the AudioContext and the chip node, then applies the calls remembered from before start().
   * Call it from a user gesture. Does nothing if already started.
   *
   * @returns {Promise<void>}
   */
  async start() {
    if (this.context) return;
    const context = new AudioContext();
    this.context = context;
    let node;
    if (context.audioWorklet) {
      await context.audioWorklet.addModule(workletUrl);
      node = new AudioWorkletNode(context, "floe8-chip", {numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2]});
      node.port.onmessage = event => this.receive(event.data);
      node.onprocessorerror = () => this.receive({type: "error", message: "the audio worklet processor crashed"});
      this.port = node.port;
      this.mode = "worklet";
    }
    else {
      const chip = new Chip(context.sampleRate);
      const framesPerStatus = Math.round(context.sampleRate / STATUS_HZ);
      let framesUntilStatus = 0;
      node = context.createScriptProcessor(SCRIPT_BUFFER_FRAMES, 0, 2);
      node.onaudioprocess = event => {
        const out = event.outputBuffer;
        chip.render(out.getChannelData(0), out.getChannelData(1), out.length);
        framesUntilStatus -= out.length;
        if (framesUntilStatus <= 0) {
          framesUntilStatus += framesPerStatus;
          this.receive({type: "status", status: chip.status()});
        }
      };
      this.chip = chip;
      this.mode = "script";
    }
    node.connect(context.destination);
    this.node = node;
    this.started = true;
    for (const key of ["load", "setVolume", "music"]) if (this.pending.has(key)) this.send(this.pending.get(key).op, this.pending.get(key).args);  // data before music, whatever order they came in
    this.pending.clear();
    for (const {op, args} of this.inflight) this.send(op, args);
    this.inflight = [];
    await context.resume();
  }

  /**
   * Command. Handles a message from the chip (status or error).
   *
   * @param {{type: string, status?: object, message?: string}} message
   */
  receive(message) {
    if (message.type === "status") this.onstatus?.(message.status);
    else if (message.type === "error") {
      const error = new Error(`FLOE-8 chip (audio worklet): ${message.message}`);
      if (this.onerror) this.onerror(error);
      else throw error;
    }
    else throw new Error(`FLOE-8 audio: unknown message type "${message.type}"`);
  }

  /**
   * Command. Validates a call on the mirror chip, then sends it to the playing chip (or remembers it before start()).
   *
   * @param {string} op - one of CHIP_METHODS
   * @param {any[]} args
   */
  call(op, args) {
    if (!CHIP_METHODS.includes(op)) throw new Error(`FLOE-8 audio: unknown op "${op}"`);
    this.mirror[op](...args);
    if (this.started) this.send(op, args);
    else if (op === "load" || op === "setVolume") this.pending.set(op, {op, args});
    else if (MUSIC_OPS.includes(op)) this.pending.set("music", {op, args});
    else if (this.context) this.inflight.push({op, args});
  }

  /**
   * Command. Delivers a validated call to the running chip.
   *
   * @param {string} op
   * @param {any[]} args
   */
  send(op, args) {
    if (this.port) this.port.postMessage({op, args});
    else this.chip[op](...args);
  }

  /** Command. Loads cart audio data. @param {{sfx:object[], instruments:object[], patterns:object[], songs:object[]}} data */
  load(data) { this.call("load", [{sfx: data.sfx, instruments: data.instruments, patterns: data.patterns, songs: data.songs}]); }
  /** Command. Plays a cart SFX. @param {number} id @param {number} [channel] -1 = auto @param {number} [offset] */
  playSfx(id, channel = -1, offset = 0) { this.call("playSfx", [id, channel, offset]); }
  /** Command. Stops an SFX (-1 = all). @param {number} [id] */
  stopSfx(id = -1) { this.call("stopSfx", [id]); }
  /** Command. Plays an SFX object not in the cart. @param {object} sfx @param {number} [channel] @param {number} [offset] */
  previewSfx(sfx, channel = -1, offset = 0) { this.call("previewSfx", [sfx, channel, offset]); }
  /** Command. Plays a song from an order position. @param {number} id @param {number} [orderIndex] */
  playSong(id, orderIndex = 0) { this.call("playSong", [id, orderIndex]); }
  /** Command. Stops the music. */
  stopSong() { this.call("stopSong", []); }
  /** Command. Loops one pattern. @param {number} patternId @param {number} [row] @param {number} [bpm] */
  previewPattern(patternId, row = 0, bpm = 120) { this.call("previewPattern", [patternId, row, bpm]); }
  /** Command. Plays one pattern row once. @param {number} patternId @param {number} row @param {number} [bpm] */
  playPatternRow(patternId, row, bpm = 120) { this.call("playPatternRow", [patternId, row, bpm]); }
  /** Command. Plays a note. @param {number} channel @param {number} midi @param {number} instrument @param {number} durationTicks <= 0 holds */
  playNote(channel, midi, instrument, durationTicks) { this.call("playNote", [channel, midi, instrument, durationTicks]); }
  /** Command. Releases a held note. @param {number} channel */
  releaseNote(channel) { this.call("releaseNote", [channel]); }
  /** Command. Silences a channel. @param {number} channel */
  stopChannel(channel) { this.call("stopChannel", [channel]); }
  /** Command. Stops everything. */
  stopAll() { this.call("stopAll", []); }
  /** Command. Sets the master volume. @param {number} volume 0..1 */
  setVolume(volume) { this.call("setVolume", [volume]); }

  /**
   * Command. Closes the AudioContext. start() may be called again afterwards (state is not carried over).
   *
   * @returns {Promise<void>}
   */
  async close() {
    if (!this.context) return;
    const context = this.context;
    Object.assign(this, {context: null, node: null, port: null, chip: null, mode: null, started: false});
    await context.close();
  }
}
