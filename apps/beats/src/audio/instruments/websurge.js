/**
 * WebSurge: the Surge XT synthesizer as a channel instrument. The channel's preset (params.patch, an id from the WebSurge
 * catalog) is loaded into its own engine; notes become timed events for that engine.
 *
 * Where the engine runs (see websurge/backend.js): in an AudioWorklet for real-time playback on a secure page, otherwise on
 * the main thread, rendering audio ahead of the clock (the offline WAV render, and plain http). In the second case the rig
 * calls `flush(until)` with the scheduler's horizon, so the audio for every note exists before its time.
 *
 * Params: patch, tweaks ({[Surge parameter index]: 0..1}, edits made in the WebSurge window), octave, gain, macro1..8,
 * cutoff and resonance. The last ones go to the engine only when they are away from WEBSURGE_UNTOUCHED, so a preset keeps its
 * own macro positions; automation moves them freely.
 */
import {Instrument} from "./instrument.js";
import {createBackend} from "../websurge/backend.js";
import {EVENT} from "../websurge/core.js";
import {loadEngineParts, presetBytes} from "../websurge/assets.js";
import {webSurgeStatus} from "../websurge/status.js";
import {WEBSURGE_MACROS, WEBSURGE_PARAMS, WEBSURGE_UNTOUCHED} from "../../model/specs.js";

/** A live note starts this far after it is played, so the engine has a block to render it in. */
const LIVE_LEAD_SECONDS = 0.01;
/** The main-thread backend renders this far ahead of the clock for live notes, every TIMER_MS. */
const LIVE_AHEAD_SECONDS = 0.04, TIMER_MS = 15;
/** MIDI keys are 0..127: a note outside is not a note (a hard limit of MIDI). */
const KEY_RANGE = [0, 127];

/**
 * Pure function. The engine action for a macro or filter knob: where it goes and with what value.
 *
 * @param {string} key - "macro1".."macro8", "cutoff", "resonance"
 * @returns {{kind: number, index: number}|null} null for any other key
 * @example modTarget("macro3") // {kind: EVENT.MACRO, index: 2}
 * @example modTarget("cutoff") // {kind: EVENT.PARAM, index: 308}
 * @example modTarget("gain") // null
 */
export function modTarget(key) {
  const macro = /^macro(\d)$/.exec(key), number = macro ? Number(macro[1]) : 0;
  if (number >= 1 && number <= WEBSURGE_MACROS) return {kind: EVENT.MACRO, index: number - 1};
  return key in WEBSURGE_PARAMS ? {kind: EVENT.PARAM, index: WEBSURGE_PARAMS[key]} : null;
}

export class WebSurge extends Instrument {
  /**
   * Command. Create the channel's engine in the background; `ready` resolves when the preset is loaded.
   *
   * @param {BaseAudioContext} context
   * @param {object} params
   * @param {object} env
   */
  constructor(context, params, env) {
    super(context, params, env);
    this.backend = null;
    this.todo = [];
    this.token = 0;
    this.loading = null;
    this.timer = 0;
    this.live = new Map();
    this.bpm = null;
    this.tweaksJson = JSON.stringify(params.tweaks ?? null);
    this.ready = this.start();
  }

  /** Command, async. Load the engine and the preset. A failure is reported (status bar and console) and the channel stays silent. */
  async start() {
    try {
      const parts = await loadEngineParts();
      this.backend = createBackend(this.context, parts, message => webSurgeStatus(message, true));
      this.backend.output.connect(this.output);
      await this.backend.ready;
      const first = this.loadPreset();  // started before the waiting events run, so they wait for the preset
      for (const run of this.todo.splice(0)) run();
      await first;
    } catch (error) {
      webSurgeStatus(`The channel could not start: ${error.message}`, true);
    }
  }

  /** Command. Run something with the backend, or keep it until the backend is up. */
  withBackend(run) {
    if (this.backend) run(this.backend); else this.todo.push(() => run(this.backend));
  }

  /** Command. Send an event to the engine; while a preset is loading it waits for the preset (a note then plays the new sound, a little late). */
  send(time, kind, a = 0, b = 0) {
    const deliver = () => {
      if (this.loading) { this.loading.then(deliver, deliver); return; }
      this.backend.event(Math.max(time, this.context.currentTime), kind, a, b);
      this.wake();
    };
    this.withBackend(deliver);
  }

  /**
   * Command, async. Load the current preset into the engine, then the edits and knobs that are away from their untouched value
   * (a newer request cancels an older one that is still downloading).
   */
  async loadPreset() {
    const job = this.applyPreset(++this.token);
    this.loading = job;
    try { await job; } finally { if (this.loading === job) this.loading = null; }
  }

  /** Command, async. The work of loadPreset for one request (token): download, load, then the edits and knobs. */
  async applyPreset(token) {
    const id = this.params.patch;
    const {bytes, name} = await presetBytes(id);
    if (token !== this.token) return;
    await this.backend.patch(bytes, name);
    if (token !== this.token) return;
    const now = this.context.currentTime;
    this.tweaksJson = JSON.stringify(this.params.tweaks ?? null);
    for (const [index, value] of Object.entries(this.params.tweaks ?? {})) this.backend.event(now, EVENT.PARAM, Number(index), value);
    for (const key of Object.keys(this.params)) {
      const target = modTarget(key);
      if (target && this.params[key] !== WEBSURGE_UNTOUCHED) this.backend.event(now, target.kind, target.index, this.params[key]);
    }
    this.sendTempo(now);
    this.wake();
  }

  /** Command. Tell the engine the project's tempo (tempo-synced delays and LFOs follow it) when it changed. */
  sendTempo(time) {
    const bpm = this.env.bpm;
    if (!(bpm > 0) || bpm === this.bpm) return;
    this.bpm = bpm;
    this.backend.event(time, EVENT.TEMPO, bpm);
  }

  /** Command. Follow the project's params (patch, edits, knobs) and tempo. */
  update(params, locked = new Set()) {
    super.update(params, locked);
    if (this.backend) this.sendTempo(this.context.currentTime);
  }

  /**
   * Command. A param that is not a shared AudioParam changed: a new preset or new edits reload the engine's state; a knob away
   * from untouched is sent, and a knob back at untouched reloads (that is how the preset's own value comes back).
   */
  voiceParam(key, value, time) {
    if (!this.backend) return;  // still starting: start() loads whatever the params are by then
    if (key === "patch") { this.ready = this.loadPreset().catch(error => webSurgeStatus(error.message, true)); return; }
    if (key === "tweaks") { this.followTweaks(value ?? {}, time); return; }
    const target = modTarget(key);
    if (!target) return;
    if (value === WEBSURGE_UNTOUCHED) this.ready = this.loadPreset().catch(error => webSurgeStatus(error.message, true));
    else this.send(time, target.kind, target.index, value);
  }

  /**
   * Command. The edits changed. Added or moved edits are sent to the running engine (the window's knobs move live, notes keep
   * sounding); a removed edit (reset, undo) reloads the preset, which is how a knob goes back to the preset's own value.
   *
   * @param {{[index: string]: number}} tweaks - Surge parameter index → 0..1
   * @param {number} time
   */
  followTweaks(tweaks, time) {
    const before = JSON.parse(this.tweaksJson);
    this.tweaksJson = JSON.stringify(tweaks);
    if (Object.keys(before ?? {}).some(index => !(index in tweaks))) { this.ready = this.loadPreset().catch(error => webSurgeStatus(error.message, true)); return; }
    for (const [index, value] of Object.entries(tweaks)) if (before?.[index] !== value) this.send(time, EVENT.PARAM, Number(index), value);
  }

  /** Command. Automation of a knob: sent as it is (also through the untouched value, which would otherwise reload the preset). */
  automate(key, value, time, first = false) {
    const target = modTarget(key);
    if (!target) { super.automate(key, value, time, first); return; }
    this.params[key] = value;
    this.send(time, target.kind, target.index, value);
  }

  /** Query. The MIDI key of a pitch, with the octave setting added and kept inside MIDI's range. */
  key(pitch) {
    return Math.min(KEY_RANGE[1], Math.max(KEY_RANGE[0], Math.round(pitch + 12 * (this.params.octave ?? 0))));
  }

  /**
   * Command. A scheduled note.
   *
   * @param {number} pitch
   * @param {number} vel - 0..1
   * @param {number} time
   * @param {number} duration - seconds
   */
  playNote(pitch, vel, time, duration) {
    const key = this.key(pitch);
    this.send(time, EVENT.NOTE_ON, key, vel);
    this.send(time + duration, EVENT.NOTE_OFF, key);
  }

  /** Command. A live note, held until noteOff. */
  noteOn(pitch, vel) {
    const key = this.key(pitch);
    if (this.live.has(pitch)) this.noteOff(pitch);
    this.live.set(pitch, key);
    this.send(this.context.currentTime + LIVE_LEAD_SECONDS, EVENT.NOTE_ON, key, vel);
  }

  /** Command. Release a live note. */
  noteOff(pitch) {
    const key = this.live.get(pitch);
    if (key === undefined) return;
    this.live.delete(pitch);
    this.send(this.context.currentTime + LIVE_LEAD_SECONDS, EVENT.NOTE_OFF, key);
  }

  /**
   * Command. Stop all sound: notes scheduled later never start, audio rendered ahead fades out, held notes are released
   * (reverb and delay tails ring out).
   *
   * @param {number} time
   */
  allOff(time) {
    this.live.clear();
    this.withBackend(backend => { backend.dropFrom(time); backend.cut(time); });
    this.send(Math.max(time, this.context.currentTime), EVENT.ALL_OFF);
  }

  /**
   * Command. Render ahead to a context time (the rig calls this after each scheduler pump; a worklet needs nothing).
   *
   * @param {number} until
   */
  flush(until) {
    this.backend?.flush(until);
  }

  /** Command. Start the timer that renders ahead for live notes and tails (main-thread backend in real time only). */
  wake() {
    if (this.timer || this.context instanceof OfflineAudioContext || (this.backend && !this.backend.ahead)) return;
    this.timer = setInterval(() => this.tick(), TIMER_MS);
  }

  /** Command. One timer tick: render a little ahead; stop the timer when the engine has gone quiet. */
  tick() {
    const backend = this.backend;
    if (!backend) return;
    backend.flush(this.context.currentTime + LIVE_AHEAD_SECONDS);
    if (!backend.active()) { clearInterval(this.timer); this.timer = 0; }
  }

  /** Command. Stop the timer and the engine. */
  dispose() {
    clearInterval(this.timer);
    this.timer = 0;
    this.token++;
    this.backend?.dispose();
    this.output.disconnect();
  }
}
