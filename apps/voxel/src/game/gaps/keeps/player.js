/**
 * The disc player: plays one tune (rules.js `tuneFor`) on repeat through the voices of music/voices.js and the music bus of audio.js, so it
 * follows the "Music" volume and sounds like the rest of the game's music. Notes are scheduled a short way ahead of the audio clock, the way
 * music/engine.js does. One player per game; `update` is called every frame while a disc is heard.
 */
import {VOICES} from "../../music/voices.js";
import {tuneFor, DISC_GAP} from "./rules.js";

/** Seconds of notes scheduled ahead of the audio clock (the music engine uses 0.5 as well). */
const LOOKAHEAD = 0.5;
/** Seconds before the first note after a disc starts (the motor spinning up). */
const START_DELAY = 0.4;
/** Time constant (s) of the volume following the distance, and the share of the sound sent to the reverb. */
const VOLUME_TAU = 0.15, REVERB_SEND = 0.3;

export class DiscPlayer {
  /**
   * @param {object} audio - the audio object of the game (`internals` gives the graph once the context has started)
   * @param {Record<string, Function>} [voices] - the note voices (a test passes recording ones)
   */
  constructor(audio, voices = VOICES) { this.audio = audio; this.voices = voices; this.out = null; this.disc = null; this.tune = null; this.t0 = 0; this.index = 0; this.tunes = new Map(); }

  /** Query. Whether a disc is playing. */
  get playing() { return this.disc !== null; }

  /** Command. Builds the output nodes the first time the audio context exists. Returns false until then. */
  ensureOut() {
    if (this.out) return true;
    const net = this.audio.internals;
    if (!net) return false;
    const {ctx, bus} = net, gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
    this.out = {dry: gain(0), wet: gain(REVERB_SEND)};
    this.out.dry.connect(bus.music); this.out.dry.connect(this.out.wet); this.out.wet.connect(bus.musicWet);
    return true;
  }

  /** Command. Starts a disc's tune from the beginning. @param {object} disc - a rules.js DISCS row */
  start(disc) {
    if (!this.tunes.has(disc.key)) this.tunes.set(disc.key, tuneFor(disc));
    this.disc = disc; this.tune = this.tunes.get(disc.key); this.t0 = null; this.index = 0;
  }

  /** Command. Stops the tune (the notes already scheduled are cut by the volume going to nothing). */
  stop() {
    if (this.out) this.out.dry.gain.setTargetAtTime(0, this.audio.internals.now(), VOLUME_TAU);
    this.disc = null; this.tune = null;
  }

  /**
   * Command. One frame: follows the volume and schedules the notes that fall inside the look-ahead; the tune comes round again after DISC_GAP.
   *
   * @param {number} volume - 0..1, how loud the jukebox is here
   */
  update(volume) {
    if (!this.disc || !this.ensureOut()) return;
    const {now, kit} = this.audio.internals, t = now();
    this.out.dry.gain.setTargetAtTime(volume, t, VOLUME_TAU);
    if (this.t0 === null) this.t0 = t + START_DELAY;
    const {events, seconds} = this.tune, horizon = t + LOOKAHEAD;
    for (; this.index < events.length && this.t0 + events[this.index].t <= horizon; this.index++) {
      const e = events[this.index];
      this.voices[e.voice](kit, this.out.dry, Math.max(this.t0 + e.t, t), e.midi, {dur: e.dur, vel: e.vel});
    }
    if (this.index >= events.length && horizon >= this.t0 + seconds + DISC_GAP) { this.t0 += seconds + DISC_GAP; this.index = 0; }
  }
}
