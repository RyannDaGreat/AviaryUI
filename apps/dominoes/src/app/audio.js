/** Synthesized sound: wooden tile clicks, a bell, a ball thud. No samples; everything is built from noise and oscillators. */

const NOISE_SECONDS = 1;
const MAX_CLICKS_PER_CALL = 24;  // each click is 4 audio nodes; more per frame just smears into noise and costs CPU
const CLICK_BAND_HZ = [1800, 4200], CLICK_Q = [1.5, 4], CLICK_SECONDS = 0.045;
const TOCK_HZ = [360, 720], TOCK_SECONDS = 0.07;
const BELL_BASE_HZ = 784, BELL_PARTIALS = [[1, 1, 3.2], [2.01, 0.5, 2.2], [2.76, 0.4, 1.8], [4.2, 0.22, 1.1], [5.4, 0.18, 0.8]];  // ratio, gain, decay seconds
const COMPRESSOR = {threshold: -14, knee: 12, ratio: 6, attack: 0.003, release: 0.15};

/** Pure function. Uniform random in [lo, hi). @example between([0, 1], 0.5) // 0.5 */
const between = ([lo, hi], t = Math.random()) => lo + (hi - lo) * t;

export class Sfx {
  constructor() { this.ctx = null; this.volume = 0.6; }

  /** Command. Creates the audio graph on first use (browsers allow it only after a user gesture) and wakes it. */
  async ensure() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      const compressor = this.ctx.createDynamicsCompressor();
      Object.entries(COMPRESSOR).forEach(([name, value]) => { compressor[name].value = value; });
      this.master.connect(compressor);
      compressor.connect(this.ctx.destination);
      this.recording = this.ctx.createMediaStreamDestination();  // the video recorder listens here
      compressor.connect(this.recording);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * NOISE_SECONDS, this.ctx.sampleRate);
      this.noise.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
    }
    if (this.ctx.state !== "running") await this.ctx.resume();
  }

  /** Command. Sets the master volume (0 to 1). */
  setVolume(volume) { this.volume = volume; if (this.master) this.master.gain.value = volume; }

  /**
   * Command. Plays `count` tile clicks spread randomly over `window` seconds, louder when more fall together.
   *
   * @param {number} count - tiles that fell in this window
   * @param {number} window - seconds to spread them over
   */
  clicks(count, window) {
    if (!this.ctx || this.ctx.state !== "running" || !count) return;
    const played = Math.min(count, MAX_CLICKS_PER_CALL), level = 0.5 / Math.sqrt(Math.max(1, played / 3));
    for (let i = 0; i < played; i++) this.#click(this.ctx.currentTime + Math.random() * window, level * (0.6 + Math.random() * 0.4));
  }

  #click(at, level) {
    const c = this.ctx, source = c.createBufferSource(), band = c.createBiquadFilter(), env = c.createGain();
    source.buffer = this.noise;
    band.type = "bandpass";
    band.frequency.value = between(CLICK_BAND_HZ);
    band.Q.value = between(CLICK_Q);
    env.gain.setValueAtTime(level, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + CLICK_SECONDS);
    source.connect(band).connect(env).connect(this.master);
    source.start(at, Math.random() * (NOISE_SECONDS - CLICK_SECONDS), CLICK_SECONDS);
    const tock = c.createOscillator(), tockEnv = c.createGain(), hz = between(TOCK_HZ);
    tock.frequency.setValueAtTime(hz * 1.4, at);
    tock.frequency.exponentialRampToValueAtTime(hz, at + 0.02);
    tockEnv.gain.setValueAtTime(level * 0.5, at);
    tockEnv.gain.exponentialRampToValueAtTime(0.0001, at + TOCK_SECONDS);
    tock.connect(tockEnv).connect(this.master);
    tock.start(at);
    tock.stop(at + TOCK_SECONDS);
  }

  /** Command. A bell strike; strength 0 to 1. */
  bell(strength = 1) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, now = c.currentTime;
    for (const [ratio, gain, decay] of BELL_PARTIALS) {
      const osc = c.createOscillator(), env = c.createGain();
      osc.frequency.value = BELL_BASE_HZ * ratio;
      env.gain.setValueAtTime(gain * 0.3 * strength, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      osc.connect(env).connect(this.master);
      osc.start(now);
      osc.stop(now + decay);
    }
  }

  /** Command. A soft thump, for a thrown ball leaving the hand. */
  thud(strength = 1) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, now = c.currentTime, osc = c.createOscillator(), env = c.createGain();
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(50, now + 0.12);
    env.gain.setValueAtTime(0.5 * strength, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(env).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.16);
  }
}
