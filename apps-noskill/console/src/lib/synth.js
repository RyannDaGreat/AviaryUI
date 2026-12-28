// 4-channel chip synthesizer + SFX player + tracker sequencer. Pure JS, no DOM; usable in Node.
import { TICK_HZ, SFX_STEPS, PAT_ROWS, pitchFreq } from './spec.js';

const TAU = Math.PI * 2;
const PAN = [[0.85, 0.45], [0.45, 0.85], [0.7, 0.55], [0.55, 0.7]];
const envTime = (v) => 0.003 * Math.pow(1.6, v);

function wave(w, ph, v) {
  switch (w) {
    case 0: return Math.sin(ph * TAU);
    case 1: return 1 - 4 * Math.abs(ph - 0.5);
    case 2: return 2 * ph - 1;
    case 3: return ph < 0.5 ? 1 : -1;
    case 4: return ph < 0.25 ? 1 : -1;
    case 5: return ph < 0.125 ? 1 : -1;
    case 7: return (Math.sin(ph * TAU) + 0.5 * Math.sin(ph * 2 * TAU) + 0.3 * Math.sin(ph * 4 * TAU) + 0.15 * Math.sin(ph * 6 * TAU)) * 0.62;
    default: return v.noise;
  }
}

class Voice {
  constructor() { this.reset(); }
  reset() {
    this.active = false; this.phase = 0; this.freq = 0; this.vol = 0; this.target = 0; this.noise = 0; this.rng = 12345; this.w = 0;
  }
  osc(sr) {
    this.vol += (this.target - this.vol) * 0.01;
    const prev = this.phase;
    this.phase += this.freq / sr;
    if (this.phase >= 1) {
      this.phase -= Math.floor(this.phase);
      this.rng ^= this.rng << 13; this.rng ^= this.rng >>> 17; this.rng ^= this.rng << 5;
      this.noise = ((this.rng & 0xffff) / 32768) - 1;
    }
    void prev;
    return wave(this.w, this.phase, this) * this.vol;
  }
}

export class Synth {
  constructor(sampleRate = 44100) {
    this.sr = sampleRate;
    this.cart = null;
    this.master = 0.8;
    this.samplesPerTick = sampleRate / TICK_HZ;
    this.tickAcc = 0;
    this.sfxv = Array.from({ length: 4 }, () => ({ idx: -1, t: 0, start: 0, v: new Voice(), prevPitch: 0, age: 0 }));
    this.musv = Array.from({ length: 4 }, () => ({ v: new Voice(), inst: 0, state: 'off', env: 0, t: 0, pitch: 0, vol: 1, relFrom: 0, held: 0 }));
    this.music = { playing: false, pos: 0, row: 0, tick: 0, pat: 0, fade: 0 };
    this.counter = 0;
    this.lp = [0, 0];
    this.listeners = new Set();
    this.mutedCh = [false, false, false, false];
  }
  setCart(cart) { this.cart = cart; }
  setSampleRate(sr) { this.sr = sr; this.samplesPerTick = sr / TICK_HZ; }

  // ----- sfx -----
  playSfx(n, ch = -1, offset = 0) {
    if (!this.cart || n < 0 || n > this.cart.sfx.length) return -1;
    if (ch < 0 || ch > 3) {
      ch = this.sfxv.findIndex((s) => s.idx < 0);
      if (ch < 0) { let best = 0; for (let i = 1; i < 4; i++) if (this.sfxv[i].age > this.sfxv[best].age) best = i; ch = best; }
    }
    const s = this.sfxv[ch];
    s.idx = n; s.t = offset * ((n >= this.cart.sfx.length ? this.tmpDef : this.cart.sfx[n]).speed || 1); s.age = 0; s.prevPitch = 0; s.lastStep = -1; s.curPitch = undefined; s.v.reset(); s.v.active = true;
    s.v.rng = 12345 + n * 977 + this.counter;
    return ch;
  }
  stopChannel(ch) {
    if (ch === -1) { for (let i = 0; i < 4; i++) this.sfxv[i].idx = -1; return; }
    if (ch >= 0 && ch < 4) this.sfxv[ch].idx = -1;
  }
  sfxPlaying(n) { return this.sfxv.some((s) => s.idx === n); }
  stopAll() { this.stopChannel(-1); this.stopMusic(); for (const m of this.musv) { m.state = 'off'; m.v.target = 0; } }

  // audition one step (pitch, wave, vol, fx) on channel 3 for a moment
  previewStep(pitch, wave, vol, fx = 0) {
    this.tmpDef = { speed: 14, loopStart: 0, loopEnd: 0, len: 1, steps: new Uint8Array(128) };
    this.tmpDef.steps.set([pitch, wave, Math.max(1, vol), fx], 0);
    this.playSfx(this.cart.sfx.length, 3);
  }

  // ----- music -----
  playMusic(pos = 0, fadeMs = 0) {
    const song = this.cart && this.cart.song;
    if (!song || song.order.length === 0) return;
    const m = this.music;
    m.playing = true; m.loops = 0; m.solo = undefined; m.pos = Math.max(0, Math.min(pos, song.order.length - 1)); m.row = 0; m.tick = 0; m.firstRow = true;
    m.pat = song.order[m.pos];
    m.fade = fadeMs > 0 ? 0 : 1; m.fadeStep = fadeMs > 0 ? 1 / ((fadeMs / 1000) * TICK_HZ) : 0;
    this.emit();
  }
  // play a single pattern on loop (tracker preview) or a range starting at order pos
  playPattern(p, loop = true) {
    this.playMusic(0);
    const m = this.music; m.solo = p; m.pat = p; m.soloLoop = loop;
  }
  stopMusic() {
    this.music.playing = false; this.music.solo = undefined;
    for (const mv of this.musv) if (mv.state !== 'off') { mv.state = 'rel'; mv.relFrom = mv.env; mv.t = 0; }
    this.emit();
  }
  get musicPos() { return this.music.playing ? this.music.pos : -1; }
  emit() { for (const f of this.listeners) f(); }
  preview(inst, pitch, ch = 3, ticks = 40) {
    // audition an instrument note on channel ch of the music voices
    const song = this.cart.song;
    this.triggerNote(ch, pitch, inst, 15);
    this.musv[ch].autoOff = ticks;
    void song;
  }

  triggerNote(ch, pitch, inst, vol) {
    const mv = this.musv[ch];
    mv.pitch = pitch; mv.inst = inst; mv.vol = vol / 15; mv.state = 'atk'; mv.t = 0; mv.env = 0; mv.autoOff = 0; mv.vibT = 0;
    const I = this.cart.song.instruments[inst];
    mv.v.w = I ? I.wave : 3;
    if (!mv.v.rng) mv.v.rng = 999;
  }
  releaseNote(ch) {
    const mv = this.musv[ch];
    if (mv.state !== 'off') { mv.state = 'rel'; mv.relFrom = mv.env; mv.t = 0; }
  }

  musicRow() {
    const song = this.cart.song, m = this.music;
    const pat = song.patterns[m.pat];
    if (!pat) { m.playing = false; return; }
    const row = m.row;
    for (let ch = 0; ch < 4; ch++) {
      const o = (row * 4 + ch) * 3;
      const note = pat.cells[o], inst = pat.cells[o + 1], vol = pat.cells[o + 2];
      if (note === 127) this.releaseNote(ch);
      else if (note > 0) this.triggerNote(ch, note - 1, inst, vol);
      else if (vol !== 15 && this.musv[ch].state !== 'off') this.musv[ch].vol = vol / 15; // volume-only change
    }
    this.lastRow = { pos: m.pos, row };
  }

  advanceMusic() {
    const song = this.cart.song, m = this.music;
    if (m.fade < 1) m.fade = Math.min(1, m.fade + m.fadeStep);
    if (!m.playing) return;
    const pat = song.patterns[m.pat];
    const speed = pat ? Math.max(1, pat.speed) : 8;
    if (m.firstRow) { m.firstRow = false; this.musicRow(); }
    m.tick++;
    if (m.tick >= speed) {
      m.tick = 0; m.row++;
      const len = pat ? pat.len : 32;
      if (m.row >= len) {
        m.row = 0;
        if (m.solo !== undefined) { if (!m.soloLoop) { this.stopMusic(); return; } }
        else {
          m.pos++;
          if (m.pos >= song.order.length) {
            if (song.loop >= 0 && song.loop < song.order.length) { m.pos = song.loop; m.loops = (m.loops || 0) + 1; } else { this.stopMusic(); return; }
          }
          m.pat = song.order[m.pos];
        }
      }
      this.musicRow();
    }
  }

  // ----- control-rate update (once per tick) -----
  tick() {
    this.counter++;
    const cart = this.cart;
    if (!cart) return;
    this.advanceMusic();
    for (let ch = 0; ch < 4; ch++) {
      // sfx
      const s = this.sfxv[ch];
      if (s.idx >= 0) {
        const def = s.idx >= cart.sfx.length ? this.tmpDef : cart.sfx[s.idx];
        const speed = Math.max(1, def.speed);
        const stepF = s.t / speed;
        let step = Math.floor(stepF);
        const hasLoop = def.loopEnd > def.loopStart;
        if (hasLoop && step >= def.loopEnd) { s.t = def.loopStart * speed + (s.t - def.loopEnd * speed); step = Math.floor(s.t / speed); }
        if (step >= (def.len || SFX_STEPS)) { s.idx = -1; s.v.target = 0; }
        else {
          const f = stepF - step, o = step * 4;
          const pitch = def.steps[o], w = def.steps[o + 1], vol = def.steps[o + 2], fx = def.steps[o + 3];
          let p = pitch, a = vol / 7;
          const secs = s.age / TICK_HZ;
          if (s.lastStep !== step) { s.prevPitch = s.curPitch === undefined ? pitch : s.curPitch; s.lastStep = step; }
          s.curPitch = pitch;
          if (fx === 1) { const pp = s.prevPitch; p = pitch + (pp - pitch) * Math.max(0, 1 - f * 1.5); }
          else if (fx === 2) p = pitch + Math.sin(secs * TAU * 7) * 0.5;
          else if (fx === 3) p = pitch - f * 24;
          else if (fx === 4) a *= f;
          else if (fx === 5) a *= 1 - f;
          else if (fx === 6) p = pitch + [0, 4, 7, 12][Math.floor(s.age / 4) % 4];
          else if (fx === 7) p = pitch + [0, 3, 7, 12][Math.floor(s.age / 4) % 4];
          s.v.w = w; s.v.freq = pitchFreq(p); s.v.target = a * 0.26;
          s.t += 1; s.age += 1;
        }
      } else s.v.target = 0;

      // music voice
      const mv = this.musv[ch];
      if (mv.state !== 'off') {
        const I = cart.song.instruments[mv.inst] || cart.song.instruments[0];
        const dt = 1 / TICK_HZ;
        mv.t += dt;
        const sus = I.s / 15;
        if (mv.state === 'atk') { const at = envTime(I.a); mv.env = Math.min(1, mv.t / at); if (mv.t >= at) { mv.state = 'dec'; mv.t = 0; } }
        else if (mv.state === 'dec') { const dtm = envTime(I.d); mv.env = 1 + (sus - 1) * Math.min(1, mv.t / dtm); if (mv.t >= dtm) { mv.state = 'sus'; } }
        else if (mv.state === 'sus') mv.env = sus;
        else if (mv.state === 'rel') { const rt = envTime(I.r); mv.env = mv.relFrom * Math.max(0, 1 - mv.t / rt); if (mv.t >= rt) { mv.state = 'off'; mv.env = 0; } }
        if (mv.autoOff > 0) { mv.autoOff--; if (mv.autoOff === 0) this.releaseNote(ch); }
        const vibAmt = I.vib / 15;
        const vib = vibAmt > 0 ? Math.sin(Math.max(0, mv.t - 0.1) * TAU * 6) * 0.7 * vibAmt * (mv.state === 'atk' ? 0 : 1) : 0;
        mv.v.freq = pitchFreq(mv.pitch + vib);
        mv.v.w = I.wave;
        mv.v.target = mv.env * (I.vol / 15) * mv.vol * 0.26 * this.music.fade;
      } else mv.v.target = 0;
    }
  }

  // ----- render stereo -----
  render(L, R, n, off = 0) {
    const sr = this.sr;
    for (let i = 0; i < n; i++) {
      if (this.tickAcc <= 0) { this.tickAcc += this.samplesPerTick; this.tick(); }
      this.tickAcc -= 1;
      let l = 0, r = 0;
      for (let ch = 0; ch < 4; ch++) {
        const s = this.sfxv[ch], mv = this.musv[ch];
        let x = 0;
        if (s.idx >= 0 || s.v.vol > 0.0005) x += s.v.osc(sr);
        if (s.idx < 0 && !this.mutedCh[ch] && (mv.state !== 'off' || mv.v.vol > 0.0005)) x += mv.v.osc(sr);
        else if (s.idx >= 0) mv.v.vol *= 0.999;
        l += x * PAN[ch][0]; r += x * PAN[ch][1];
      }
      l *= this.master; r *= this.master;
      // gentle low-pass + soft clip
      this.lp[0] += (l - this.lp[0]) * 0.55; this.lp[1] += (r - this.lp[1]) * 0.55;
      L[off + i] = Math.tanh(this.lp[0]); R[off + i] = Math.tanh(this.lp[1]);
    }
  }

  // Offline mix helper (Node tests / WAV export)
  renderSeconds(sec) {
    const n = Math.floor(sec * this.sr);
    const L = new Float32Array(n), R = new Float32Array(n);
    this.render(L, R, n);
    return { L, R };
  }
}

export class NullSynth {
  setCart() {}
  playSfx() { return -1; }
  stopChannel() {}
  playMusic() {}
  stopMusic() {}
  stopAll() {}
  sfxPlaying() { return false; }
  get musicPos() { return -1; }
}
void PAT_ROWS;
