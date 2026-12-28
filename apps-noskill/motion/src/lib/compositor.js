// Builds GPU layer lists for a point in time and drives the Renderer.
import { paramAt, clipEnd } from './project.js';
import { evalKeyframes, ease } from './easing.js';
import { SCENES } from './gen/scenes.js';
import { drawTitle, titleIsAnimated } from './titles.js';
import { mediaUrl, getGLBitmap } from './media.js';
import { TRANS_INDEX } from './gl.js';
import { toast } from './store.svelte.js';

const SLIDE_DIR = { slideL: [-1, 0], slideR: [1, 0], slideU: [0, -1], slideD: [0, 1] };

export class Compositor {
  constructor(renderer, opts = {}) {
    this.r = renderer;
    this.videos = new Map();
    this.canvases = new Map();
    this.bitmaps = new Map();
    this.frameNo = 0;
    this.onAsync = opts.onAsync || null;
    this.maxGen = opts.maxGen || 1280;
  }

  dispose() {
    for (const v of this.videos.values()) {
      v.el.pause();
      v.el.removeAttribute('src');
      v.el.load();
    }
    this.videos.clear();
  }

  getVideo(clip) {
    const url = mediaUrl(clip.media);
    if (!url) return null;
    let v = this.videos.get(clip.id);
    if (!v || v.url !== url) {
      if (v) { v.el.pause(); v.el.removeAttribute('src'); }
      const el = document.createElement('video');
      el.muted = true;
      el.playsInline = true;
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      el.src = url;
      el.addEventListener('error', () => { if (!this.warned) this.warned = new Set(); if (!this.warned.has(clip.id)) { this.warned.add(clip.id); toast(`The browser could not decode the video in “${clip.name}”.`, 'error', 6000); } });
      v = { el, url, last: 0 };
      this.videos.set(clip.id, v);
    }
    return v;
  }

  activeClips(project, t) {
    const hidden = new Set(project.tracks.filter((x) => x.hide).map((x) => x.id));
    const order = new Map(project.tracks.map((x, i) => [x.id, i]));
    const list = project.clips.filter((c) => c.type !== 'audio' && t >= c.start - 1e-6 && t < clipEnd(c) - 1e-6 && !hidden.has(c.track) && order.has(c.track));
    // bottom track first
    list.sort((a, b) => order.get(b.track) - order.get(a.track) || a.start - b.start);
    return list;
  }

  srcTime(clip, t) {
    return clip.in + (t - clip.start) * clip.speed;
  }

  // Seek-mode preparation: resolve all async sources for time t.
  async prepare(project, t) {
    const clips = this.activeClips(project, t);
    const jobs = [];
    for (const c of clips) {
      if (c.type === 'video') {
        const v = this.getVideo(c);
        if (v) jobs.push(this.seek(v, Math.max(0, Math.min(this.srcTime(c, t), (c.mediaDur || 1e9) - 0.001))));
      } else if (c.type === 'image' && !this.bitmaps.has(c.media)) {
        const p = getGLBitmap(c.media);
        if (p) jobs.push(p.then((b) => { if (b) this.bitmaps.set(c.media, b); }));
      }
    }
    await Promise.all(jobs);
  }

  seek(v, time) {
    const el = v.el;
    const go = () => new Promise((res) => {
      if (Math.abs(el.currentTime - time) < 0.0008 && !el.seeking && el.readyState >= 2) return res();
      let to;
      const done = () => { el.removeEventListener('seeked', done); clearTimeout(to); res(); };
      el.addEventListener('seeked', done);
      to = setTimeout(done, 2500);
      el.currentTime = time + 0.0005;
    });
    if (el.readyState >= 1) return go();
    return new Promise((res) => {
      let to;
      const ready = () => { el.removeEventListener('loadedmetadata', ready); clearTimeout(to); go().then(res); };
      el.addEventListener('loadedmetadata', ready);
      to = setTimeout(ready, 6000);
    });
  }

  // Playback-mode sync: keep video elements running in step with the timeline clock.
  syncPlayback(project, t, playing, speedMult = 1) {
    const active = new Set();
    for (const c of this.activeClips(project, t)) {
      if (c.type !== 'video') continue;
      const v = this.getVideo(c);
      if (!v) continue;
      active.add(c.id);
      const el = v.el;
      const target = this.srcTime(c, t);
      el.playbackRate = Math.max(0.0625, Math.min(16, c.speed * speedMult));
      if (playing) {
        if (Math.abs(el.currentTime - target) > 0.3) el.currentTime = target;
        if (el.paused) el.play().catch(() => {});
      } else if (!el.paused) el.pause();
    }
    for (const [id, v] of this.videos) if (!active.has(id) && !v.el.paused) v.el.pause();
  }

  pauseAll() {
    for (const v of this.videos.values()) if (!v.el.paused) v.el.pause();
  }

  canvasFor(clip, w, h) {
    let e = this.canvases.get(clip.id);
    if (!e || e.w !== w || e.h !== h) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      e = { c, ctx: c.getContext('2d', { willReadFrequently: false }), w, h, ver: null };
      this.canvases.set(clip.id, e);
    }
    return e;
  }

  buildLayers(project, t) {
    const W = project.width, H = project.height;
    const out = [];
    for (const clip of this.activeClips(project, t)) {
      const L = this.buildLayer(project, clip, t, W, H);
      if (L) out.push(L);
    }
    // gc canvases for deleted clips
    if (this.frameNo % 240 === 0) {
      const ids = new Set(project.clips.map((c) => c.id));
      for (const id of [...this.canvases.keys()]) if (!ids.has(id)) { this.canvases.delete(id); this.r.dropSource(id); }
      for (const id of [...this.videos.keys()]) if (!ids.has(id)) { const v = this.videos.get(id); v.el.pause(); this.videos.delete(id); this.r.dropSource(id); }
    }
    return out;
  }

  buildLayer(project, clip, t, W, H) {
    const local = t - clip.start;
    const get = (k) => paramAt(clip, k, local);
    let w = W, h = H, el = null, ver = 0, stretch = false, adjust = false;
    switch (clip.type) {
      case 'video': {
        const v = this.getVideo(clip);
        if (!v || v.el.readyState < 2) {
          // not decodable yet: skip unless already uploaded
          if (!v || !this.r.sources.has(clip.id)) return null;
        }
        el = v.el; w = el.videoWidth || W; h = el.videoHeight || H;
        ver = this.frameNo + ':' + el.currentTime;
        break;
      }
      case 'image': {
        const b = this.bitmaps.get(clip.media);
        if (!b) {
          const p = getGLBitmap(clip.media);
          if (p) p.then((bb) => { if (bb) { this.bitmaps.set(clip.media, bb); this.onAsync && this.onAsync(); } });
          return null;
        }
        el = b; w = b.width; h = b.height; ver = 'img';
        break;
      }
      case 'gen': {
        const sc = SCENES[clip.gen && clip.gen.scene];
        if (!sc) return null;
        const gw = Math.min(W, this.maxGen), gh = Math.round((gw * H) / W);
        const e = this.canvasFor(clip, gw, gh);
        const st = this.srcTime(clip, t);
        const key = st.toFixed(4) + '|' + JSON.stringify(clip.gen.params || {});
        if (e.ver !== key) {
          try { sc.draw(e.ctx, st, gw, gh, { ...(clip.gen.params || {}) }); } catch (err) { console.error(err); }
          e.ver = key;
        }
        el = e.c; w = gw; h = gh; ver = key; stretch = true;
        break;
      }
      case 'title': {
        const gw = Math.min(W, 1920), gh = Math.round((gw * H) / W);
        const e = this.canvasFor(clip, gw, gh);
        const tt = clip.title;
        const anim = titleIsAnimated(tt);
        const key = (anim ? local.toFixed(4) : 's') + '|' + JSON.stringify(tt) + '|' + clip.dur;
        if (e.ver !== key) {
          drawTitle(e.ctx, gw, gh, tt, local, clip.dur);
          e.ver = key;
        }
        el = e.c; w = gw; h = gh; ver = key; stretch = true;
        break;
      }
      case 'solid': {
        const e = this.canvasFor(clip, 4, 4);
        const col = clip.color || '#202020';
        if (e.ver !== col) { e.ctx.fillStyle = col; e.ctx.fillRect(0, 0, 4, 4); e.ver = col; }
        el = e.c; w = 4; h = 4; ver = col; stretch = true;
        break;
      }
      case 'adjust':
        adjust = true;
        break;
      default:
        return null;
    }

    // fit
    let s = 1, lw = w, lh = h;
    if (!adjust) {
      if (stretch || clip.fit === 'stretch') { lw = W; lh = H; s = W / w; }
      else if (clip.fit === 'cover') { s = Math.max(W / w, H / h); lw = w * s; lh = h * s; }
      else if (clip.fit === 'native') { s = 1; }
      else { s = Math.min(W / w, H / h); lw = w * s; lh = h * s; }
      if (clip.fit === 'native') { lw = w; lh = h; }
    }

    // effects
    const fx = [];
    for (const f of clip.fx) {
      if (!f.on) continue;
      const p = { ...f.p };
      for (const k in p) {
        const arr = clip.kf['fx.' + f.id + '.' + k];
        if (arr && arr.length) p[k] = evalKeyframes(arr, local);
      }
      fx.push({ type: f.type, p });
    }

    let x = get('x'), y = get('y');
    let sx = get('scaleX') / 100, sy = get('scaleY') / 100;
    let rot = get('rotation');
    let opacity = Math.max(0, Math.min(1, get('opacity') / 100));
    const crop = [get('cropL') / 100, get('cropR') / 100, get('cropT') / 100, get('cropB') / 100];

    // transitions
    let trans = null;
    let tr = null, tp = 1, isIn = true;
    if (clip.tin && clip.tin.type !== 'none' && clip.tin.dur > 0 && local < clip.tin.dur) {
      tr = clip.tin; tp = local / clip.tin.dur;
    }
    if (clip.tout && clip.tout.type !== 'none' && clip.tout.dur > 0 && clip.dur - local < clip.tout.dur) {
      const p2 = (clip.dur - local) / clip.tout.dur;
      if (!tr || p2 < tp) { tr = clip.tout; tp = p2; isIn = false; }
    }
    if (tr) {
      const p = ease('sineInOut', Math.max(0, Math.min(1, tp)));
      const ty = tr.type;
      if (TRANS_INDEX[ty]) trans = { id: TRANS_INDEX[ty], p };
      else if (SLIDE_DIR[ty]) {
        const [dx, dy] = SLIDE_DIR[ty];
        const k = isIn ? -1 : 1;
        x += k * dx * (1 - p) * W;
        y += k * dy * (1 - p) * H;
      } else if (ty === 'zoomIn') { sx *= 1 + (1 - p); sy *= 1 + (1 - p); opacity *= p; }
      else if (ty === 'zoomOut') { sx *= 0.4 + 0.6 * p; sy *= 0.4 + 0.6 * p; opacity *= p; }
      else if (ty === 'spin') { const k = isIn ? -1 : 1; rot += k * (1 - p) * 180; sx *= 0.3 + 0.7 * p; sy *= 0.3 + 0.7 * p; opacity *= p; }
      else if (ty === 'blur') { opacity *= p; fx.unshift({ type: 'blur', p: { radius: (1 - p) * 60 } }); }
    }

    if (opacity <= 0.0005 && !adjust) return null;
    return {
      key: clip.id, el, w, h, ver, adjust, fx,
      fitScale: s, layerSize: [lw, lh],
      xf: { x, y, sx, sy, rot, ax: get('anchorX'), ay: get('anchorY') },
      opacity, blend: clip.blend, crop, trans, stretch,
    };
  }

  draw(project, t) {
    this.frameNo++;
    const layers = this.buildLayers(project, t);
    this.r.render(layers, project.bg, Math.round(t * project.fps), project.width, project.height);
    return layers.length;
  }
}
