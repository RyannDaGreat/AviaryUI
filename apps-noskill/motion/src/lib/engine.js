// Preview engine: owns the GPU renderer, compositor and audio clock for the viewer.
import { S, endTime, toast } from './store.svelte.js';
import { Renderer } from './gl.js';
import { Compositor } from './compositor.js';
import { AudioEngine } from './audio.js';
import { clamp } from './util.js';

class Player {
  constructor() {
    this.renderer = null;
    this.comp = null;
    this.audio = new AudioEngine();
    this.canvas = null;
    this.rendering = false;
    this.pending = false;
    this.raf = 0;
    this.error = null;
    this.frames = 0;
    this.fpsMeasure = { t: performance.now(), n: 0, fps: 0 };
    this.audioTimer = 0;
  }

  previewSize() {
    const p = S.project;
    let w = Math.round(p.width * S.previewScale), h = Math.round(p.height * S.previewScale);
    const mx = 1600;
    if (w > mx) { h = Math.round((h * mx) / w); w = mx; }
    return [Math.max(16, w & ~1), Math.max(16, h & ~1)];
  }

  attach(canvas) {
    this.canvas = canvas;
    try {
      const [w, h] = this.previewSize();
      this.renderer = new Renderer(canvas, w, h);
      this.renderer.onLost = () => { toast('GPU context lost — attempting to recover…', 'warn'); };
      canvas.addEventListener('webglcontextrestored', () => { toast('GPU recovered', 'info'); this.reinit(); });
      this.comp = new Compositor(this.renderer, { onAsync: () => this.requestRender(), maxGen: 1280 });
      this.error = null;
      setTimeout(() => { try { this.renderer && this.renderer.warm(); } catch (err) { console.warn(err); } }, 30);
    } catch (e) {
      this.error = e.message || String(e);
      console.error(e);
    }
    return this.error;
  }

  reinit() {
    this.attach(this.canvas);
    this.requestRender();
  }

  resize() {
    if (!this.renderer) return;
    const [w, h] = this.previewSize();
    this.renderer.setSize(w, h);
    this.requestRender();
  }

  requestRender() {
    if (S.playing) return;
    if (this.rendering) { this.pending = true; return; }
    this.run();
  }

  async run() {
    if (!this.comp) return;
    this.rendering = true;
    try {
      do {
        this.pending = false;
        const t = S.time, proj = S.project;
        await this.comp.prepare(proj, t);
        if (S.playing) break;
        this.comp.draw(proj, t);
        this.frames++;
        this.onFrame && this.onFrame();
      } while (this.pending);
    } catch (e) {
      console.error('render failed', e);
    }
    this.rendering = false;
  }

  seek(t) {
    S.time = clamp(t, 0, 3600);
    if (S.playing) this.restartAudioSoon(true);
    else this.requestRender();
  }

  step(frames) {
    if (S.playing) this.pause();
    const fps = S.project.fps;
    S.time = clamp(Math.round(S.time * fps) / fps + frames / fps, 0, Math.max(endTime() + 30, S.time));
    this.requestRender();
  }

  async play() {
    if (S.playing) return;
    const end = this.rangeEnd();
    if (S.time >= end - 1 / S.project.fps) S.time = this.rangeStart();
    S.playing = true;
    const t0 = S.time;
    const ok = await this.audio.start(S.project, t0);
    if (!S.playing) return;
    this.t0 = t0;
    this.p0 = performance.now();
    this.useAudioClock = ok && this.audio.ctx != null;
    cancelAnimationFrame(this.raf);
    this.fpsMeasure = { t: performance.now(), n: 0, fps: 0 };
    this.raf = requestAnimationFrame(() => this.tick());
  }

  rangeStart() { return S.project.inPoint ?? 0; }
  rangeEnd() { return S.project.outPoint ?? endTime(); }

  tick() {
    if (!S.playing) return;
    const end = this.rangeEnd();
    let t = this.useAudioClock ? this.audio.clock() : null;
    if (t === null || t === undefined) t = this.t0 + (performance.now() - this.p0) / 1000;
    if (t < this.t0) t = this.t0;
    if (t >= end) {
      if (S.loop) {
        S.time = this.rangeStart();
        this.restartAudio(true);
        return;
      }
      S.time = end;
      this.pause();
      this.requestRender();
      return;
    }
    S.time = t;
    try {
      this.comp.syncPlayback(S.project, t, true);
      this.comp.draw(S.project, t);
      this.frames++;
      this.onFrame && this.onFrame();
    } catch (e) { console.error(e); }
    S.meter = this.audio.getLevel();
    const f = this.fpsMeasure;
    f.n++;
    const now = performance.now();
    if (now - f.t > 1000) {
      f.fps = Math.round((f.n * 1000) / (now - f.t)); f.t = now; f.n = 0;
      f.slow = f.fps < 10 ? (f.slow || 0) + 1 : 0;
      if (f.slow >= 3 && S.previewScale > 0.26 && !this.autoScaled) {
        this.autoScaled = true;
        S.previewScale = S.previewScale > 0.6 ? 0.5 : 0.25;
        toast(`Playback is running at ${f.fps} fps — preview resolution lowered to ${S.previewScale === 0.5 ? '1/2' : '1/4'} (change it next to the transport). Exports are always full quality.`, 'warn', 7000);
      }
    }
    this.raf = requestAnimationFrame(() => this.tick());
  }

  async restartAudio(resumeLoop = false) {
    cancelAnimationFrame(this.raf);
    const t0 = S.time;
    const ok = await this.audio.start(S.project, t0);
    if (!S.playing) return;
    this.t0 = t0;
    this.p0 = performance.now();
    this.useAudioClock = ok && this.audio.ctx != null;
    this.raf = requestAnimationFrame(() => this.tick());
  }

  restartAudioSoon(immediate = false) {
    clearTimeout(this.audioTimer);
    this.audioTimer = setTimeout(() => { if (S.playing) this.restartAudio(); }, immediate ? 0 : 200);
  }

  pause() {
    if (!S.playing) return;
    S.playing = false;
    cancelAnimationFrame(this.raf);
    this.audio.stop();
    this.comp && this.comp.pauseAll();
    S.meter = 0;
    this.requestRender();
  }

  toggle() {
    if (S.playing) this.pause();
    else this.play();
  }

  snapshotDataURL() {
    return this.canvas ? this.canvas.toDataURL('image/png') : null;
  }
}

export const player = new Player();
if (typeof window !== 'undefined') window.__player = player;
