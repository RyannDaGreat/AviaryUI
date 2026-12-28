/**
 * The rig: everything that makes sound for one AudioContext (realtime or offline): a Channel per project channel
 * (instrument → volume → pan → mute gate → its mixer strip) and the Mixer. The scheduler and the engine talk only to the
 * rig, so live playback and offline render share one graph-building path.
 */
import {INSTRUMENTS, findSpec, fromNormal, defaults} from "../model/specs.js";
import {createInstrument} from "./instruments/index.js";
import {Mixer, keyChannels} from "./mixer.js";
import {glideParam} from "./dsp.js";
import {clickSamples} from "./shapes.js";

const EMPTY = new Set();
/** Channel params outside the instrument that automation can address. */
const CHANNEL_PARAMS = new Set(["volume", "pan"]);
/** Metronome levels: the downbeat click is louder and higher than the others. */
const CLICK_LEVEL = 0.5, ACCENT_LEVEL = 0.9, ACCENT_RATE = 1.6;
/** Instruments whose own oversampled shaper delays their sound (the 808's 4x drive shaper: 192 frames, measured): their notes start this much earlier so they land with the rest. */
const INSTRUMENT_LATENCY_FRAMES = {bass808: 192};
/** Time constant of the duck envelope's return to unity when playback stops. */
const STOP_RELEASE_SECONDS = 0.01;
/** A live note keys sidechain compressors for this long (it has no length until released). */
const LIVE_KEY_SECONDS = 0.1;
/** A preview note starts this far ahead so the voice's first samples are not cut by scheduling latency. */
const PREVIEW_DELAY_SECONDS = 0.005;
/** An audition instrument is kept this long after its note (release tails), then disposed. */
const AUDITION_TAIL_SECONDS = 6;

/**
 * Command. Set (first value of a run) or ramp to (later values) an AudioParam at a time.
 *
 * @param {AudioParam} param
 * @param {number} value
 * @param {number} time
 * @param {boolean} first - start of an automation run: cancel later events and jump to the value
 */
function setOrRamp(param, value, time, first) {
  if (first) { param.cancelScheduledValues(time); param.setValueAtTime(value, time); }
  else param.linearRampToValueAtTime(value, time);
}

class Channel {
  /**
   * Command. Build the channel's instrument and its volume, pan and mute nodes at the project's values.
   *
   * @param {BaseAudioContext} context
   * @param {object} channel - project channel
   * @param {Map<string, AudioBuffer>} bank
   * @param {boolean} audible
   */
  constructor(context, channel, bank, audible) {
    this.context = context;
    this.type = channel.instrument.type;
    this.env = {bank, rootPitch: channel.rootPitch};
    this.instrument = createInstrument(context, {type: this.type, params: {...defaults(INSTRUMENTS[this.type].specs), ...channel.instrument.params}}, this.env);
    this.volume = channel.volume;
    this.pan = channel.pan;
    this.audible = audible;
    this.fader = new GainNode(context, {gain: channel.volume});
    this.panner = new StereoPannerNode(context, {pan: channel.pan});
    this.gate = new GainNode(context, {gain: audible ? 1 : 0});
    this.instrument.output.connect(this.fader).connect(this.panner).connect(this.gate);
    this.strip = null;
  }

  /**
   * Command. Send the channel's out to a mixer strip.
   *
   * @param {import("./mixer.js").Strip} strip
   */
  route(strip) {
    if (this.strip === strip) return;
    if (this.strip) this.gate.disconnect(this.strip.input);
    this.gate.connect(strip.input);
    this.strip = strip;
  }

  /**
   * Command. Follow the project channel (params owned by automation are skipped).
   *
   * @param {object} channel
   * @param {boolean} audible
   * @param {Set<string>} locked
   */
  update(channel, audible, locked) {
    const now = this.context.currentTime;
    this.env.rootPitch = channel.rootPitch;
    this.instrument.update(channel.instrument.params, locked);
    if (!locked.has("volume") && channel.volume !== this.volume) { this.volume = channel.volume; glideParam(this.fader.gain, channel.volume, now); }
    if (!locked.has("pan") && channel.pan !== this.pan) { this.pan = channel.pan; glideParam(this.panner.pan, channel.pan, now); }
    if (audible !== this.audible) { this.audible = audible; glideParam(this.gate.gain, audible ? 1 : 0, now); }
  }

  /** Command. Dispose the instrument and disconnect. */
  dispose() {
    this.instrument.dispose();
    for (const node of [this.fader, this.panner, this.gate]) node.disconnect();
  }
}

export class Rig {
  /**
   * Command. An empty rig for a context.
   *
   * @param {BaseAudioContext} context
   * @param {Map<string, AudioBuffer>} bank - drum kit and user samples by name
   * @param {AudioNode} [destination] - default the context destination
   */
  constructor(context, bank, destination = context.destination) {
    this.context = context;
    this.bank = bank;
    this.destination = destination;
    this.mixer = new Mixer(context, destination);
    this.channels = new Map();
    this.locks = new Map();  // "scope/id" → Set of param keys owned by automation
    this.duckers = [];  // [{node: Compressor, channels: Set<channelId>}]
    this.heard = {channel: new Map(), track: new Map()};
    this.click = null;
    this.audition = null;
  }

  /**
   * Query. The set of params of one object that automation owns right now.
   *
   * @param {string} scope - "channel" | "mixer" | "effect"
   * @param {string} id - channel, mixer track or effect id
   * @returns {Set<string>}
   */
  lockedFor(scope, id) {
    return this.locks.get(`${scope}/${id}`) ?? EMPTY;
  }

  /**
   * Command. Make the whole rig match a project: mixer, channels (new, removed, changed instrument type), routing,
   * and the sidechain key lists.
   *
   * @param {object} project
   */
  apply(project) {
    this.heard = this.mixer.apply(project, {bpm: project.bpm}, (scope, id) => this.lockedFor(scope, id));
    const ids = new Set(project.channels.map(channel => channel.id));
    for (const channel of project.channels) {
      let existing = this.channels.get(channel.id);
      if (existing && existing.type !== channel.instrument.type) { existing.dispose(); existing = null; }
      if (!existing) {
        existing = new Channel(this.context, channel, this.bank, this.heard.channel.get(channel.id));
        this.channels.set(channel.id, existing);
      }
      existing.env.bpm = project.bpm;  // tempo-synced instruments (WebSurge) follow it
      existing.update(channel, this.heard.channel.get(channel.id), this.lockedFor("channel", channel.id));
      existing.route(this.mixer.strips.get(channel.mixer) ?? this.mixer.master);
    }
    for (const [id, channel] of this.channels) {
      if (ids.has(id)) continue;
      channel.dispose();
      this.channels.delete(id);
    }
    this.duckers = [];
    for (const strip of this.mixer.strips.values()) {
      for (const entry of strip.effects) {
        if (entry.type === "compressor" && entry.node.keyed) this.duckers.push({node: entry.node, channels: keyChannels(project, entry.node.params.sidechain)});
      }
    }
  }

  /**
   * Command. Let instruments that render on the main thread (WebSurge without an AudioWorklet) render audio up to a context
   * time. Call after every scheduler pump with the same horizon.
   *
   * @param {number} until
   */
  flush(until) {
    for (const channel of this.channels.values()) channel.instrument.flush?.(until);
  }

  /**
   * Command, async. Wait until every instrument that loads something (WebSurge: its engine and preset) is ready to play.
   */
  async ready() {
    await Promise.all([...this.channels.values()].map(channel => channel.instrument.ready));
  }

  /**
   * Query. A channel by id; an unknown id is an error (the store and the engine are out of step).
   *
   * @param {string} channelId
   * @returns {Channel}
   */
  channel(channelId) {
    const channel = this.channels.get(channelId);
    if (!channel) throw new Error(`The audio engine has no channel ${channelId} (sync the project first).`);
    return channel;
  }

  /**
   * Command. Play one scheduled note and duck the sidechain compressors it keys.
   *
   * @param {string} channelId
   * @param {number} pitch - MIDI
   * @param {number} vel - 0..1
   * @param {number} time - context time
   * @param {number} seconds - note length
   * @param {object} [event] - the scheduler's event ({note, tick, dur, next}): the singing voice reads its lyric and followers from it
   */
  playNote(channelId, pitch, vel, time, seconds, event) {
    const channel = this.channel(channelId);
    channel.instrument.playNote(pitch, vel, Math.max(0, time - (INSTRUMENT_LATENCY_FRAMES[channel.type] ?? 0) / this.context.sampleRate), seconds, event);  // never before time 0: AudioParam events need a non-negative time
    this.key(channelId, time, vel, seconds);
  }

  /**
   * Query. Seconds from a note being scheduled to its sound reaching the output device (mixer delay only; add the
   * device's output latency for what the listener hears).
   *
   * @returns {number}
   */
  latency() {
    return this.mixer.latency();
  }

  /**
   * Command. Tell every sidechain compressor keyed by this channel's track that a key note starts (muted and soloed-out
   * channels do not key).
   *
   * @param {string} channelId
   * @param {number} time
   * @param {number} vel
   * @param {number} seconds
   */
  key(channelId, time, vel, seconds) {
    if (!this.duckers.length || !this.heard.channel.get(channelId)) return;
    const level = vel * this.channel(channelId).volume;
    for (const {node, channels} of this.duckers) if (channels.has(channelId)) node.duck(time, level, seconds);
  }

  /**
   * Command. A live note, held until noteOff.
   *
   * @param {string} channelId
   * @param {number} pitch
   * @param {number} vel
   */
  noteOn(channelId, pitch, vel) {
    this.channel(channelId).instrument.noteOn(pitch, vel);
    this.key(channelId, this.context.currentTime, vel, LIVE_KEY_SECONDS);
  }

  /**
   * Command. Release a live note.
   *
   * @param {string} channelId
   * @param {number} pitch
   */
  noteOff(channelId, pitch) {
    this.channel(channelId).instrument.noteOff(pitch);
  }

  /**
   * Command. A short one-shot note (click on a step or a piano-roll note).
   *
   * @param {string} channelId
   * @param {number} pitch
   * @param {number} vel
   * @param {number} seconds
   * @param {object} [note] - the project note being previewed (the singing voice sings its lyric)
   */
  preview(channelId, pitch, vel, seconds, note) {
    this.playNote(channelId, pitch, vel, this.context.currentTime + PREVIEW_DELAY_SECONDS, seconds, note ? {note, tick: 0, dur: 0} : undefined);
  }

  /**
   * Command. Play a note on a temporary instrument (not a project channel) through the master, replacing the previous
   * audition. The instrument is disposed after its tail.
   *
   * @param {{type: string, params: object}} instrument
   * @param {number} pitch
   * @param {number} vel
   * @param {number} seconds
   * @param {number} rootPitch
   */
  auditionNote(instrument, pitch, vel, seconds, rootPitch) {
    this.audition?.stop();
    const spec = INSTRUMENTS[instrument.type];
    if (!spec) throw new Error(`Unknown instrument type: ${instrument.type}`);
    const player = createInstrument(this.context, {type: instrument.type, params: {...defaults(spec.specs), ...instrument.params}}, {bank: this.bank, rootPitch});
    player.output.connect(this.mixer.master.input);
    const time = this.context.currentTime + PREVIEW_DELAY_SECONDS;
    player.playNote(pitch, vel, time, seconds);
    const stop = () => { clearTimeout(timer); player.dispose(); };
    const timer = setTimeout(() => { stop(); if (this.audition?.stop === stop) this.audition = null; }, (seconds + AUDITION_TAIL_SECONDS) * 1000);
    this.audition = {stop};
  }

  /**
   * Command. One metronome click straight to the output (not through the mixer, never in a render).
   *
   * @param {number} time
   * @param {boolean} accent - the first beat of a bar
   */
  clickAt(time, accent) {
    if (!this.click) {
      const data = clickSamples(this.context.sampleRate);
      const buffer = this.context.createBuffer(1, data.length, this.context.sampleRate);
      buffer.copyToChannel(data, 0);
      this.click = {buffer, gain: new GainNode(this.context)};
      this.click.gain.connect(this.context.destination);
    }
    const source = new AudioBufferSourceNode(this.context, {buffer: this.click.buffer, playbackRate: accent ? ACCENT_RATE : 1});
    const level = new GainNode(this.context, {gain: accent ? ACCENT_LEVEL : CLICK_LEVEL});
    source.connect(level).connect(this.click.gain);
    source.onended = () => { source.disconnect(); level.disconnect(); };
    source.start(time);
  }

  /**
   * Command. One automation value at a time. `first` starts a run: it jumps to the value and the param becomes owned
   * by automation (project edits do not touch it until releaseLocks). Returns false when the target no longer exists
   * (a deleted channel, track or effect); throws for a param that cannot be automated.
   *
   * @param {{scope: string, id: string, param: string, effect?: string}} target
   * @param {number} normal - 0..1 knob travel
   * @param {number} time
   * @param {boolean} first
   * @returns {boolean}
   */
  automate(target, normal, time, first) {
    const {scope, id, param} = target;
    let handled = false, lockKey = `${scope}/${id}`;
    if (scope === "channel") {
      const channel = this.channels.get(id);
      if (!channel) return false;
      if (CHANNEL_PARAMS.has(param)) {
        const value = fromNormal(findSpec("channel", null, param), normal);
        setOrRamp(param === "volume" ? channel.fader.gain : channel.panner.pan, value, time, first);
        channel[param] = value;
      } else {
        const spec = findSpec("instrument", channel.type, param);
        if (spec.kind !== "number" && spec.kind !== "int") throw new Error(`Automation of ${param} (${spec.kind}) is not possible.`);
        channel.instrument.automate(param, fromNormal(spec, normal), time, first);
      }
      handled = true;
    } else if (scope === "mixer") {
      const strip = this.mixer.strips.get(id);
      if (!strip) return false;
      const value = fromNormal(findSpec("mixer", null, param), normal);
      setOrRamp(param === "volume" ? strip.fader.gain : strip.panner.pan, value, time, first);
      strip[param] = value;
      handled = true;
    } else if (scope === "effect") {
      lockKey = `effect/${target.effect}`;
      const strip = this.mixer.strips.get(id);
      const entry = strip?.effects.find(each => each.id === target.effect);
      if (!entry) return false;
      const spec = findSpec("effect", entry.type, param);
      if (spec.kind !== "number" && spec.kind !== "int") throw new Error(`Automation of ${param} (${spec.kind}) is not possible.`);
      entry.node.automate(param, fromNormal(spec, normal), time, first);
      handled = true;
    } else {
      throw new Error(`Unknown automation scope: ${scope}`);
    }
    if (handled && first) {
      if (!this.locks.has(lockKey)) this.locks.set(lockKey, new Set());
      this.locks.get(lockKey).add(param);
    }
    return handled;
  }

  /**
   * Query. The effect node with an id, searching every strip.
   *
   * @param {string} effectId
   * @returns {import("./effects/effect.js").Effect|undefined}
   */
  findEffect(effectId) {
    for (const strip of this.mixer.strips.values()) {
      const entry = strip.effects.find(each => each.id === effectId);
      if (entry) return entry.node;
    }
    return undefined;
  }

  /**
   * Command. Give every automated param back to the project: forget the automated values (so the follow-up sync sees
   * a difference) and apply the project.
   *
   * @param {object} project
   */
  releaseLocks(project) {
    for (const [key, params] of this.locks) {
      const [scope, id] = key.split("/");
      for (const param of params) {
        if (scope === "channel") {
          const channel = this.channels.get(id);
          if (!channel) continue;
          if (CHANNEL_PARAMS.has(param)) channel[param] = NaN; else channel.instrument.params[param] = NaN;
        } else if (scope === "mixer") {
          const strip = this.mixer.strips.get(id);
          if (strip) strip[param] = NaN;
        } else {
          const effect = this.findEffect(id);
          if (effect) effect.params[param] = NaN;
        }
      }
    }
    this.locks.clear();
    this.apply(project);
  }

  /**
   * Command. Silence every voice quickly and let the duck envelopes return to unity (transport stop).
   *
   * @param {number} time
   */
  allOff(time) {
    for (const channel of this.channels.values()) channel.instrument.allOff(time);
    for (const {node} of this.duckers) node.releaseDuck(time, STOP_RELEASE_SECONDS);
  }

  /** Command. Dispose everything. */
  dispose() {
    this.audition?.stop();
    for (const channel of this.channels.values()) channel.dispose();
    this.channels.clear();
    this.mixer.dispose();
  }
}

