/**
 * The mixer graph: one Strip per project mixer track (input → insert effects → fader → pan → mute gate → out, with
 * peak meters on the out), sends (post-fader copies of a strip's out into other strips' inputs), and the master strip
 * whose out goes through a safety limiter to the context destination.
 *
 *   channel ─► strip.input ─► [effect 1] ─► [effect 2] ─► fader ─► pan ─► gate ─┬─► master.input   (track.out)
 *                                                                              ├─► send gain ─► other.input
 *                                                                              └─► meters
 *
 * The master's safety limiter is the last thing in the graph so nothing clips the output: a fast DynamicsCompressorNode
 * limiter, then a soft clipper whose output never passes SOFT_CLIP_CEILING (< 1.0).
 */
import {MASTER, wouldCycle} from "../model/project.js";
import {glideParam, dbToGain} from "./dsp.js";
import {chromeAutoMakeupDb} from "./dynamics.js";
import {sampleCurve} from "./shapes.js";
import {createEffectNode} from "./effects/index.js";
import {compressorLatency, oversampleLatency} from "./latency.js";

/** Meter window in samples (AnalyserNode fftSize): longer than one animation frame at 48 kHz so peaks between polls are not missed. */
const METER_WINDOW = 2048;
/** Safety limiter settings: catches the peaks that survive the master's own chain. */
const LIMITER = {threshold: -1, knee: 0, ratio: 20, attack: 0.002, release: 0.12};
/** DelayNode allocation of a strip's delay compensation: 0.5 s lines up 80 compressors in one chain (a DelayNode needs its maximum at creation). */
const COMPENSATION_MAX_SECONDS = 0.5;
/** Oversampling of the master soft clipper: 2x is enough for a clipper that only bends the top of the waveform. */
const CLIPPER_OVERSAMPLE = "2x";
/** Below this the soft clipper is linear. */
const SOFT_CLIP_KNEE = 0.8;
/** The soft clipper's output at full-scale input (1 − knee of the curve is bent over by tanh). */
export const SOFT_CLIP_CEILING = SOFT_CLIP_KNEE + (1 - SOFT_CLIP_KNEE) * Math.tanh(1);
/** Points in the soft clip curve. */
const SOFT_CLIP_POINTS = 4097;
/** Chromium's compressor node adds make-up gain; this trim brings the limiter back to unity gain below its threshold (dynamics.js). */
const LIMITER_TRIM = dbToGain(-chromeAutoMakeupDb(LIMITER.threshold, LIMITER.knee, LIMITER.ratio));

/**
 * Pure function. The soft clipper's transfer function: linear up to SOFT_CLIP_KNEE, then bent smoothly towards 1.
 *
 * @param {number} x
 * @returns {number}
 * @example softClip(0.5)   // 0.5
 * @example softClip(1)     // ≈ 0.952
 * @example softClip(-0.9)  // ≈ -0.892
 */
export function softClip(x) {
  const magnitude = Math.abs(x);
  if (magnitude <= SOFT_CLIP_KNEE) return x;
  return Math.sign(x) * (SOFT_CLIP_KNEE + (1 - SOFT_CLIP_KNEE) * Math.tanh((magnitude - SOFT_CLIP_KNEE) / (1 - SOFT_CLIP_KNEE)));
}

/**
 * Pure function. Ids of the mixer tracks whose sound reaches `targetId`: the track itself, tracks that send to a
 * reaching track, and (when the target is the master) every track routed to the master.
 *
 * @param {object[]} mixer - project.mixer
 * @param {string} targetId
 * @returns {Set<string>}
 * @example tracksReaching([{id: "a", sends: [{to: "k", amount: 1}], out: true}, {id: "k", sends: [], out: true}], "k")  // Set {"k", "a"}
 */
export function tracksReaching(mixer, targetId) {
  const reaching = new Set([targetId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const track of mixer) {
      if (reaching.has(track.id)) continue;
      if (track.sends.some(send => send.amount > 0 && reaching.has(send.to)) || (track.out && reaching.has(MASTER))) {
        reaching.add(track.id);
        changed = true;
      }
    }
  }
  return reaching;
}

/**
 * Pure function. Ids of the channels whose notes feed a mixer track (the sidechain key of a compressor keyed by it).
 * A channel routed to a missing track counts as routed to the master.
 *
 * @param {object} project
 * @param {string} keyId - mixer track id
 * @returns {Set<string>}
 * @example keyChannels({channels: [{id: "k", mixer: "m1"}, {id: "b", mixer: "m2"}], mixer: [{id: "master", sends: [], out: false}, {id: "m1", sends: [], out: true}, {id: "m2", sends: [], out: true}]}, "m1")  // Set {"k"}
 */
export function keyChannels(project, keyId) {
  const reaching = tracksReaching(project.mixer, keyId);
  const ids = new Set(project.mixer.map(track => track.id));
  return new Set(project.channels.filter(channel => reaching.has(ids.has(channel.mixer) ? channel.mixer : MASTER)).map(channel => channel.id));
}

/**
 * Pure function. What can be heard under mute and solo. A channel plays unless it is muted or another channel is
 * soloed; a track plays unless it is muted, or some track is soloed that is neither it nor feeding it by sends (a
 * soloed track keeps the effect returns it sends to, so its reverb tail stays).
 *
 * @param {object} project
 * @returns {{channel: Map<string, boolean>, track: Map<string, boolean>}}
 * @example audibility({channels: [{id: "a", mute: false, solo: true}, {id: "b", mute: false, solo: false}], mixer: []}).channel.get("b")  // false
 */
export function audibility(project) {
  const anyChannelSolo = project.channels.some(channel => channel.solo);
  const channel = new Map(project.channels.map(each => [each.id, !each.mute && (!anyChannelSolo || each.solo)]));
  const soloed = project.mixer.filter(track => track.solo && track.id !== MASTER);
  const downstream = new Set();
  const byId = new Map(project.mixer.map(track => [track.id, track]));
  const stack = soloed.map(track => track.id);
  while (stack.length) {
    const id = stack.pop();
    if (downstream.has(id)) continue;
    downstream.add(id);
    for (const send of byId.get(id)?.sends ?? []) stack.push(send.to);
  }
  const track = new Map(project.mixer.map(each => [each.id, !each.mute && (!soloed.length || each.id === MASTER || downstream.has(each.id))]));
  return {channel, track};
}

export class Strip {
  /**
   * Command. Build the strip's nodes at the track's current values (no glide).
   *
   * @param {BaseAudioContext} context
   * @param {object} track - project mixer track
   * @param {boolean} audible
   * @param {boolean} [metered=true] - tap the gate with a meter (the master taps its final output instead)
   */
  constructor(context, track, audible, metered = true) {
    this.context = context;
    this.id = track.id;
    this.volume = track.volume;
    this.pan = track.pan;
    this.audible = audible;
    this.input = new GainNode(context);
    this.fader = new GainNode(context, {gain: track.volume});
    this.panner = new StereoPannerNode(context, {pan: track.pan});
    this.gate = new GainNode(context, {gain: audible ? 1 : 0});
    this.compensation = new DelayNode(context, {maxDelayTime: COMPENSATION_MAX_SECONDS});  // lines the strip up with the others (see latency.js)
    this.input.connect(this.compensation).connect(this.fader);
    this.fader.connect(this.panner).connect(this.gate);
    this.effects = [];  // [{id, type, node}]
    this.sends = new Map();  // target id → GainNode
    this.target = null;  // strip this strip's out feeds (the master), or null
    this.analysers = [];
    if (metered) this.attachMeter(this.gate);
  }

  /**
   * Command. Tap a node with a stereo peak meter (two AnalyserNodes behind a splitter).
   *
   * @param {AudioNode} node
   */
  attachMeter(node) {
    const splitter = new ChannelSplitterNode(this.context, {numberOfOutputs: 2});
    this.analysers = [0, 1].map(channel => {
      const analyser = new AnalyserNode(this.context, {fftSize: METER_WINDOW, smoothingTimeConstant: 0});
      splitter.connect(analyser, channel);
      return analyser;
    });
    this.window = new Float32Array(METER_WINDOW);
    node.connect(splitter);
  }

  /**
   * Query. Linear peaks [left, right] over the analyser window (the last METER_WINDOW samples).
   *
   * @returns {number[]}
   */
  peaks() {
    return this.analysers.map(analyser => {
      analyser.getFloatTimeDomainData(this.window);
      let peak = 0;
      for (const sample of this.window) peak = Math.max(peak, Math.abs(sample));
      return peak;
    });
  }

  /**
   * Command. Follow the project track: fader, pan and mute gate glide to the new values (params owned by automation
   * are skipped).
   *
   * @param {object} track
   * @param {boolean} audible
   * @param {Set<string>} locked
   */
  update(track, audible, locked) {
    const now = this.context.currentTime;
    if (!locked.has("volume") && track.volume !== this.volume) { this.volume = track.volume; glideParam(this.fader.gain, track.volume, now); }
    if (!locked.has("pan") && track.pan !== this.pan) { this.pan = track.pan; glideParam(this.panner.pan, track.pan, now); }
    if (audible !== this.audible) { this.audible = audible; glideParam(this.gate.gain, audible ? 1 : 0, now); }
  }

  /**
   * Command. Make the insert chain match a list of project effects: keep (and update) effects with the same id and
   * type, create new ones, dispose removed ones, and reconnect when the list changed.
   *
   * @param {object[]} effects - project effects
   * @param {{bpm: number}} env
   * @param {(effectId: string) => Set<string>} lockedFor
   */
  setEffects(effects, env, lockedFor) {
    const old = new Map(this.effects.map(entry => [entry.id, entry]));
    let changed = effects.length !== this.effects.length;
    const next = effects.map((effect, index) => {
      const existing = old.get(effect.id);
      if (existing && existing.type === effect.type && !existing.node.needsRebuild(effect.params, env)) {
        existing.node.update(effect, env, lockedFor(effect.id));
        old.delete(effect.id);
        if (this.effects[index] !== existing) changed = true;
        return existing;
      }
      changed = true;
      return {id: effect.id, type: effect.type, node: createEffectNode(this.context, effect, env)};
    });
    if (changed) {
      this.compensation.disconnect();
      for (const entry of this.effects) entry.node.output.disconnect();
      this.effects = next;
      this.compensation.connect(next[0]?.node.input ?? this.fader);
      next.forEach((entry, index) => entry.node.output.connect(next[index + 1]?.node.input ?? this.fader));
    }
    for (const gone of old.values()) gone.node.dispose();
  }

  /**
   * Query. Seconds the strip's insert chain delays its signal.
   *
   * @returns {number}
   */
  latency() {
    return this.effects.reduce((sum, entry) => sum + (entry.node.latency?.() ?? 0), 0);
  }

  /**
   * Command. Delay the whole strip by `seconds` (glides; the compensation that lines strips up).
   *
   * @param {number} seconds
   */
  setCompensation(seconds) {
    if (seconds === this.compensationSeconds) return;
    const first = this.compensationSeconds === undefined;
    this.compensationSeconds = seconds;
    if (first) this.compensation.delayTime.value = seconds;
    else glideParam(this.compensation.delayTime, seconds, this.context.currentTime);
  }

  /**
   * Command. Make the strip's sends match a list: post-fader gains into the target strips' inputs. Sends to a missing
   * track are left out; a send that would make a loop is left out with a console warning (the UI refuses to make one).
   *
   * @param {object[]} mixer - project.mixer (for the loop check)
   * @param {{to: string, amount: number}[]} sends
   * @param {(id: string) => Strip|undefined} resolve
   */
  setSends(mixer, sends, resolve) {
    const now = this.context.currentTime;
    const wanted = new Map();
    for (const send of sends) {
      const target = resolve(send.to);
      if (!target) continue;
      if (wouldCycle(mixer, this.id, send.to)) {
        console.warn(`Mixer: the send from ${this.id} to ${send.to} would make a loop and is left out.`);
        continue;
      }
      wanted.set(send.to, {target, amount: send.amount});
    }
    for (const [id, gain] of this.sends) {
      if (wanted.has(id)) continue;
      gain.disconnect();
      this.sends.delete(id);
    }
    for (const [id, {target, amount}] of wanted) {
      const existing = this.sends.get(id);
      if (existing) { glideParam(existing.gain, amount, now); continue; }
      const gain = new GainNode(this.context, {gain: amount});
      this.gate.connect(gain).connect(target.input);
      this.sends.set(id, gain);
    }
  }

  /**
   * Command. Route the strip's out to another strip's input (the master) or to nothing.
   *
   * @param {Strip|null} target
   */
  setTarget(target) {
    if (this.target === target) return;
    if (this.target) this.gate.disconnect(this.target.input);
    if (target) this.gate.connect(target.input);
    this.target = target;
  }

  /** Command. Dispose the effects and disconnect everything. */
  dispose() {
    for (const entry of this.effects) entry.node.dispose();
    for (const gain of this.sends.values()) gain.disconnect();
    for (const node of [this.input, this.fader, this.panner, this.gate]) node.disconnect();
  }
}

export class Mixer {
  /**
   * Command. Create the master strip, its safety limiter and the output.
   *
   * @param {BaseAudioContext} context
   * @param {AudioNode} [destination] - where the master ends (default the context destination)
   */
  constructor(context, destination = context.destination) {
    this.context = context;
    this.strips = new Map();
    this.master = null;
    this.destination = destination;
  }

  /**
   * Command. Build the master strip on first use: gate → limiter → soft clipper → destination, metered at the end.
   *
   * @param {object} track - the project's master track
   * @param {boolean} audible
   * @returns {Strip}
   */
  makeMaster(track, audible) {
    const strip = new Strip(this.context, track, audible, false);
    const limiter = new DynamicsCompressorNode(this.context, LIMITER);
    const trim = new GainNode(this.context, {gain: LIMITER_TRIM});
    const clipper = new WaveShaperNode(this.context, {curve: sampleCurve(softClip, 1, SOFT_CLIP_POINTS), oversample: CLIPPER_OVERSAMPLE});
    strip.gate.connect(limiter).connect(trim).connect(clipper).connect(this.destination);
    strip.attachMeter(clipper);
    return strip;
  }

  /**
   * Query. A strip's input node (the master's when the id is unknown).
   *
   * @param {string} id
   * @returns {GainNode}
   */
  input(id) {
    return (this.strips.get(id) ?? this.master).input;
  }

  /**
   * Command. Make the mixer match the project: strips added and removed, faders, pans, mutes, solos, insert chains,
   * sends and outs updated. Removed strips are disposed after the others have been re-routed.
   *
   * @param {object} project
   * @param {{bpm: number}} env
   * @param {(scope: string, id: string) => Set<string>} lockedFor - params owned by automation
   * @returns {{channel: Map<string, boolean>, track: Map<string, boolean>}} the audibility used
   */
  apply(project, env, lockedFor) {
    const heard = audibility(project);
    const tracks = new Map(project.mixer.map(track => [track.id, track]));
    const masterTrack = tracks.get(MASTER);
    if (!masterTrack) throw new Error("The project has no master mixer track.");
    if (!this.master) {
      this.master = this.makeMaster(masterTrack, heard.track.get(MASTER));
      this.strips.set(MASTER, this.master);
    }
    for (const track of project.mixer) {
      if (!this.strips.has(track.id)) this.strips.set(track.id, new Strip(this.context, track, heard.track.get(track.id)));
    }
    const resolve = id => this.strips.get(id) && tracks.has(id) ? this.strips.get(id) : undefined;
    for (const track of project.mixer) {
      const strip = this.strips.get(track.id);
      strip.update(track, heard.track.get(track.id), lockedFor("mixer", track.id));
      strip.setEffects(track.effects, env, effectId => lockedFor("effect", effectId));
      strip.setSends(project.mixer, track.id === MASTER ? [] : track.sends, resolve);
      strip.setTarget(track.id !== MASTER && track.out ? this.master : null);
    }
    for (const [id, strip] of this.strips) {
      if (tracks.has(id)) continue;
      strip.dispose();
      this.strips.delete(id);
    }
    const others = [...this.strips.values()].filter(strip => strip !== this.master);
    this.stripLatency = Math.max(0, ...others.map(strip => strip.latency()));
    for (const strip of others) strip.setCompensation(this.stripLatency - strip.latency());
    return heard;
  }

  /**
   * Query. Seconds between a note reaching a channel's output and its sound reaching the destination: the strips'
   * (equalized) insert delay plus the master's own effects, limiter and clipper.
   *
   * @returns {number}
   */
  latency() {
    const rate = this.context.sampleRate;
    return (this.stripLatency ?? 0) + (this.master?.latency() ?? 0) + compressorLatency(rate) + oversampleLatency(CLIPPER_OVERSAMPLE, rate);
  }

  /**
   * Query. Peaks of every strip: {[trackId]: [peakL, peakR]}.
   *
   * @returns {{[id: string]: number[]}}
   */
  meters() {
    return Object.fromEntries([...this.strips].map(([id, strip]) => [id, strip.peaks()]));
  }

  /** Command. Dispose every strip. */
  dispose() {
    for (const strip of this.strips.values()) strip.dispose();
    this.strips.clear();
  }
}
