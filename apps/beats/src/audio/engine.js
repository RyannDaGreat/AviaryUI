/**
 * The audio engine: the one module that owns the AudioContext. Interface (all methods exist before start(); the ones
 * that make sound need start() to have finished):
 *
 * engine.start()                       Command, async. Create/resume the AudioContext (needs a user action), synthesize the kit. Idempotent.
 * engine.sync(project)                 Command. Plain project snapshot: channels, instruments, mixer, effects, sends, automation, tempo. Cheap when little changed.
 *                                      Before start() it only stores the project.
 * engine.play({mode, patternId, fromTick})  Command. Start the scheduler ("song" | "pattern"). In song mode without a loop, playback ends at the last clip: `engine.onended` is called.
 * engine.stop()                        Command. Stop, release all voices.
 * engine.ready()                       Command, async. Resolves when every channel's instrument has loaded (WebSurge: its engine and preset). play() in the store awaits it.
 * engine.setPattern(patternId)         Command. Pattern played in pattern mode (switches live while playing, keeping the place in the loop).
 * engine.setMetronome(on)              Command.
 * engine.position()                    Query. Playhead tick as heard (output latency compensated); song or pattern ticks.
 * engine.noteOn(channelId, pitch, vel) Command. Live note (keyboard, MIDI, piano-roll preview); held until noteOff.
 * engine.noteOff(channelId, pitch)     Command.
 * engine.preview(channelId, pitch, vel, seconds, note?)  Command. A short one-shot note (clicking a step or a piano-roll note); a singing voice sings the note's lyric.
 * engine.audition(instrument, pitch, vel, seconds)  Command. A note on a temporary instrument {type, params} (the browser's sound list).
 * engine.meters()                      Query. {[mixerTrackId]: [peakL, peakR]} linear peaks over the last ~43 ms.
 * engine.sampleBuffer(name)            Query. AudioBuffer of a kit sample or "user:<id>" (for waveform drawing), or null.
 * engine.loadUserSample(id, arrayBuffer)  Command, async. Decode a user sample into the bank. (Samples in project.samples load on their own at sync.)
 * engine.renderWav(project, {mode, patternId, tailSeconds})  Command, async. Offline render to a 16-bit stereo WAV Blob.
 * engine.available()                   Query. {audioWorklet, secureContext, sampleRate, outputLatency, state}: what the page can show about the audio system.
 * engine.onended                       Property. Optional callback: song-mode playback reached the end of the song (no loop).
 */
import {kitBuffers} from "./kit.js";
import {audioBufferToWav} from "./wav.js";
import {Rig} from "./rig.js";
import {Scheduler, LOOKAHEAD_SECONDS, PUMP_INTERVAL_MS, START_DELAY_SECONDS} from "./scheduler.js";
import {renderProject, decodeSamples} from "./render.js";
import {startTicker} from "./ticker.js";

/** Tail after the last note of a render when the caller gives none: room for a reverb to ring out. */
const DEFAULT_TAIL_SECONDS = 2;
/** Sample rate of a render made before the engine started (no context to copy it from). */
const FALLBACK_SAMPLE_RATE = 48000;
/** Rendered note of audition: pitch and rooting are the caller's; the root pitch of an auditioned sampler is middle C. */
const AUDITION_ROOT_PITCH = 60;

/**
 * Pure function. The parts of a project that the rig (channels, mixer, effects) depends on, as text for change detection.
 *
 * @param {object} project
 * @returns {string}
 * @example rigKey({bpm: 120, channels: [], mixer: []})  // '[120,[],[]]'
 */
export function rigKey(project) {
  return JSON.stringify([project.bpm, project.channels, project.mixer]);
}

/**
 * Pure function. The parts of a project that the scheduler compiles (notes, clips, automation, loop, tempo), as text.
 *
 * @param {object} project
 * @returns {string}
 * @example songKey({bpm: 120, timeSig: {num: 4, den: 4}, swing: 0, patterns: [], clips: [], tracks: [], automations: [], loop: {}})  // starts with '[120,'
 */
export function songKey(project) {
  return JSON.stringify([project.bpm, project.timeSig, project.swing, project.patterns, project.clips, project.tracks, project.automations, project.loop]);
}

class Engine {
  constructor() {
    this.context = null;
    this.bank = new Map();
    this.rig = null;
    this.scheduler = null;
    this.project = null;
    this.rigKey = null;
    this.songKey = null;
    this.patternId = null;
    this.metronome = false;
    this.onended = null;
    this.starting = null;
    this.stopTicker = null;
    this.decoding = new Map();
    this.reported = new Set();
  }

  /**
   * Command, async. Create the AudioContext on first call (low latency), synthesize the kit, build the rig for the
   * stored project, and resume the context. Safe to call again and from several places at once.
   */
  async start() {
    this.starting ??= this.boot().catch(error => { this.starting = null; throw error; });
    await this.starting;
    if (this.context.state !== "running") await this.context.resume();
    if (this.context.state !== "running") console.warn(`The audio context is ${this.context.state}: the browser blocks audio until a click or key press.`);
  }

  /** Command, async. First-time setup (see start). */
  async boot() {
    this.context = new AudioContext({latencyHint: "interactive"});
    for (const [name, buffer] of kitBuffers(this.context.sampleRate)) this.bank.set(name, buffer);
    this.rig = new Rig(this.context, this.bank);
    if (this.project) this.applyProject();
  }

  /**
   * Command. Make the audio follow the stored project: rig when channels or mixer changed, scheduler when notes,
   * automation or tempo changed, user samples decoded.
   */
  applyProject() {
    const {project} = this;
    const rigText = rigKey(project);
    if (rigText !== this.rigKey) { this.rig.apply(project); this.rigKey = rigText; }
    this.loadSamples(project);
    if (this.scheduler) {
      const songText = songKey(project);
      if (songText !== this.songKey) { this.scheduler.setProject(project); this.songKey = songText; }
    }
  }

  /**
   * Command. Start decoding the project's user samples that are not in the bank (reports a failure in the console).
   *
   * @param {object} project
   */
  loadSamples(project) {
    for (const id of Object.keys(project.samples ?? {})) {
      const key = `user:${id}`;
      if (this.bank.has(key) || this.decoding.has(key)) continue;
      const job = decodeSamples(this.context, {[id]: project.samples[id]}, this.bank)
        .catch(error => this.report(error))
        .finally(() => this.decoding.delete(key));
      this.decoding.set(key, job);
    }
  }

  /**
   * Command. Log an error once per message (a pump that fails every 25 ms must not flood the console).
   *
   * @param {Error} error
   */
  report(error) {
    if (this.reported.has(error.message)) return;
    this.reported.add(error.message);
    console.error(error);
  }

  /**
   * Command. Store the project; when the engine has started, bring the audio up to date.
   *
   * @param {object} project
   */
  sync(project) {
    this.project = project;
    if (this.rig) this.applyProject();
  }

  /**
   * Query. Seconds between a sample being rendered and heard.
   *
   * @returns {number}
   */
  latency() {
    return this.context ? (this.context.outputLatency ?? 0) + this.context.baseLatency + this.rig.latency() : 0;
  }

  /**
   * Command. Start playback.
   *
   * @param {{mode?: "song"|"pattern", patternId?: string|null, fromTick?: number}} [options]
   */
  play({mode = "song", patternId = this.patternId, fromTick = 0} = {}) {
    if (!this.rig) throw new Error("engine.start() must finish before engine.play().");
    if (!this.project) throw new Error("engine.sync(project) must be called before engine.play().");
    this.stop();
    if (patternId !== undefined) this.patternId = patternId;
    this.applyProject();
    this.scheduler = new Scheduler(this.context, this.rig);
    const startTime = this.context.currentTime + START_DELAY_SECONDS;
    this.scheduler.begin({project: this.project, mode, patternId: this.patternId, fromTick, startTime, metronome: this.metronome});
    this.songKey = songKey(this.project);
    this.pump();
    this.stopTicker = startTicker(PUMP_INTERVAL_MS, () => this.pump());
  }

  /** Command. One timer tick: schedule the look-ahead window and notice the end of a song. */
  pump() {
    const scheduler = this.scheduler;
    if (!scheduler || scheduler.stopped) return;
    try {
      const until = this.context.currentTime + LOOKAHEAD_SECONDS;
      scheduler.pump(until);
      this.rig.flush(until);
    } catch (error) {
      this.report(error);
      return;
    }
    if (scheduler.finished && this.context.currentTime >= scheduler.endTime) {
      this.stopTicker?.();
      this.stopTicker = null;
      this.onended?.();
    }
  }

  /** Command, async. Resolves when every channel's instrument has loaded what it needs (WebSurge: engine and preset). */
  async ready() {
    await this.rig?.ready();
  }

  /** Command. Stop playback and silence the voices (reverb and delay tails ring out). */
  stop() {
    this.stopTicker?.();
    this.stopTicker = null;
    this.scheduler?.stop(this.latency(), this.project);
  }

  /**
   * Command. Pattern played in pattern mode.
   *
   * @param {string|null} patternId
   */
  setPattern(patternId) {
    this.patternId = patternId;
    this.scheduler?.setPattern(patternId);
  }

  /**
   * Command. Metronome on or off.
   *
   * @param {boolean} on
   */
  setMetronome(on) {
    this.metronome = on;
    this.scheduler?.setMetronome(on);
  }

  /**
   * Query. The tick being heard.
   *
   * @returns {number}
   */
  position() {
    return this.scheduler ? this.scheduler.position(this.latency()) : 0;
  }

  /**
   * Query. The rig, or an error when the engine has not started (live notes need a context).
   *
   * @returns {Rig}
   */
  needRig() {
    if (!this.rig) throw new Error("The audio engine has not started: await engine.start() first.");
    return this.rig;
  }

  /** Command. Live note on (see Rig.noteOn). */
  noteOn(channelId, pitch, vel) { this.needRig().noteOn(channelId, pitch, vel); }

  /** Command. Live note off. */
  noteOff(channelId, pitch) { this.needRig().noteOff(channelId, pitch); }

  /** Command. A short note on a project channel. */
  preview(channelId, pitch, vel, seconds, note) { this.needRig().preview(channelId, pitch, vel, seconds, note); }

  /** Command. A note on a temporary instrument {type, params}. */
  audition(instrument, pitch, vel, seconds) { this.needRig().auditionNote(instrument, pitch, vel, seconds, AUDITION_ROOT_PITCH); }

  /**
   * Query. Meter peaks of every mixer track.
   *
   * @returns {{[id: string]: number[]}}
   */
  meters() {
    return this.rig ? this.rig.mixer.meters() : {};
  }

  /**
   * Query. A kit or user sample's AudioBuffer, or null.
   *
   * @param {string} name
   * @returns {AudioBuffer|null}
   */
  sampleBuffer(name) {
    return this.bank.get(name) ?? null;
  }

  /**
   * Command, async. Decode an audio file into the bank as `user:<id>`.
   *
   * @param {string} id
   * @param {ArrayBuffer} arrayBuffer
   */
  async loadUserSample(id, arrayBuffer) {
    await this.start();
    this.bank.set(`user:${id}`, await this.context.decodeAudioData(arrayBuffer));
  }

  /**
   * Command, async. Render the project offline (same rig and scheduler as playback) to a WAV file.
   *
   * @param {object} project
   * @param {{mode?: "song"|"pattern", patternId?: string|null, tailSeconds?: number}} [options]
   * @returns {Promise<Blob>} 16-bit stereo WAV
   */
  async renderWav(project, {mode = "song", patternId = null, tailSeconds = DEFAULT_TAIL_SECONDS} = {}) {
    const sampleRate = this.context?.sampleRate ?? FALLBACK_SAMPLE_RATE;
    const bank = this.context ? this.bank : new Map(kitBuffers(sampleRate));
    await decodeSamples(new OfflineAudioContext(1, 1, sampleRate), project.samples, bank);
    const buffer = await renderProject(project, {mode, patternId, tailSeconds, bank, sampleRate});
    return audioBufferToWav(buffer);
  }

  /**
   * Query. What the page can say about the audio system.
   *
   * @returns {{audioWorklet: boolean, secureContext: boolean, sampleRate: number, outputLatency: number, state: string}}
   */
  available() {
    return {
      audioWorklet: typeof AudioWorkletNode !== "undefined" && (this.context ? Boolean(this.context.audioWorklet) : Boolean(globalThis.isSecureContext)),
      secureContext: Boolean(globalThis.isSecureContext),
      sampleRate: this.context?.sampleRate ?? 0,
      outputLatency: this.context?.outputLatency ?? 0,
      state: this.context?.state ?? "not started",
    };
  }
}

export const engine = new Engine();

if (import.meta.env?.DEV) globalThis.__engine = engine;
