// Export: WebCodecs (+ mp4-muxer / webm-muxer) with a real-time MediaRecorder fallback.
import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from 'webm-muxer';
import { Renderer } from './gl.js';
import { Compositor } from './compositor.js';
import { mixdown, audioClips, ensureBuffers, scheduleClips } from './audio.js';
import { sleep } from './util.js';
import { clipEnd } from './project.js';

export function webcodecsAvailable() {
  return typeof window.VideoEncoder !== 'undefined' && typeof window.VideoFrame !== 'undefined';
}

function avcCandidates(w, h) {
  const area = w * h;
  const lv = area <= 921600 ? '1f' : area <= 2088960 ? '28' : area <= 8912896 ? '33' : '34';
  return [`avc1.6400${lv}`, `avc1.4d00${lv}`, `avc1.4200${lv}`];
}

async function pickVideoConfig(format, w, h, fps, bitrate) {
  const base = { width: w, height: h, bitrate, framerate: fps };
  const list = [];
  if (format === 'mp4') {
    for (const c of avcCandidates(w, h)) list.push({ fmt: 'mp4', vcodec: 'avc', cfg: { ...base, codec: c, avc: { format: 'avc' } } });
  }
  list.push({ fmt: 'webm', vcodec: 'V_VP9', cfg: { ...base, codec: 'vp09.00.10.08' } });
  list.push({ fmt: 'webm', vcodec: 'V_VP8', cfg: { ...base, codec: 'vp8' } });
  for (const item of list) {
    try {
      const r = await VideoEncoder.isConfigSupported(item.cfg);
      if (r && r.supported) return { ...item, cfg: r.config || item.cfg };
    } catch (e) { /* try next */ }
  }
  return null;
}

async function pickAudioConfig(fmt, sampleRate) {
  if (typeof window.AudioEncoder === 'undefined') return null;
  const list = fmt === 'mp4'
    ? [{ acodec: 'aac', cfg: { codec: 'mp4a.40.2', sampleRate, numberOfChannels: 2, bitrate: 160000 } }, { acodec: 'opus', cfg: { codec: 'opus', sampleRate, numberOfChannels: 2, bitrate: 128000 } }]
    : [{ acodec: 'A_OPUS', cfg: { codec: 'opus', sampleRate, numberOfChannels: 2, bitrate: 128000 } }];
  for (const item of list) {
    try {
      const r = await AudioEncoder.isConfigSupported(item.cfg);
      if (r && r.supported) return item;
    } catch (e) { /* next */ }
  }
  return null;
}

export const EXPORT_PRESETS = [
  { id: 'project', label: 'Project size', scale: 1 },
  { id: '1080', label: '1080p', h: 1080 },
  { id: '720', label: '720p', h: 720 },
  { id: '480', label: '480p', h: 480 },
  { id: '360', label: '360p (fast)', h: 360 },
];

export function exportSize(project, presetId) {
  const pr = EXPORT_PRESETS.find((p) => p.id === presetId) || EXPORT_PRESETS[0];
  let w = project.width, h = project.height;
  if (pr.h) { h = pr.h; w = Math.round((project.width * pr.h) / project.height); }
  return [w & ~1, h & ~1];
}

export async function exportWebCodecs(project, o, onProgress, signal) {
  const { format, width: W, height: H, fps, start, end, bitrate, audio } = o;
  const warnings = [];
  const vsel = await pickVideoConfig(format, W, H, fps, bitrate);
  if (!vsel) throw new Error('This browser has WebCodecs but no usable H.264 / VP9 / VP8 video encoder for this size.');
  if (vsel.fmt !== format) warnings.push(`MP4 (H.264) encoding is not available in this browser — exported WebM instead.`);
  const fmt = vsel.fmt;
  const sampleRate = 48000;

  let mix = null;
  let asel = null;
  if (audio) {
    onProgress({ phase: 'Mixing audio…', frac: 0 });
    mix = await mixdown(project, start, end, sampleRate);
    if (mix) {
      asel = await pickAudioConfig(fmt, sampleRate);
      if (!asel) warnings.push('No audio encoder available — exported without sound.');
    }
  }

  const target = fmt === 'mp4' ? new Mp4Target() : new WebmTarget();
  const muxOpts = {
    target,
    video: { codec: vsel.vcodec, width: W, height: H, frameRate: fps },
    firstTimestampBehavior: 'offset',
  };
  if (asel && mix) muxOpts.audio = { codec: asel.acodec, numberOfChannels: 2, sampleRate };
  if (fmt === 'mp4') muxOpts.fastStart = 'in-memory';
  const muxer = fmt === 'mp4' ? new Mp4Muxer(muxOpts) : new WebmMuxer(muxOpts);

  let encError = null;
  const venc = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { encError = e; },
  });
  venc.configure(vsel.cfg);

  let aenc = null;
  if (asel && mix) {
    aenc = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => { encError = e; } });
    aenc.configure(asel.cfg);
    const total = mix.length;
    const chunk = 4800;
    const ch0 = mix.getChannelData(0), ch1 = mix.numberOfChannels > 1 ? mix.getChannelData(1) : ch0;
    for (let i = 0; i < total; i += chunk) {
      const n = Math.min(chunk, total - i);
      const data = new Float32Array(n * 2);
      data.set(ch0.subarray(i, i + n), 0);
      data.set(ch1.subarray(i, i + n), n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / sampleRate) * 1e6), data });
      aenc.encode(ad);
      ad.close();
      if (aenc.encodeQueueSize > 30) await sleep(0);
    }
  }

  const canvas = document.createElement('canvas');
  const renderer = new Renderer(canvas, W, H);
  const comp = new Compositor(renderer, { maxGen: Math.min(1920, W) });
  const total = Math.max(1, Math.round((end - start) * fps));
  const t0 = performance.now();
  try {
    for (let i = 0; i < total; i++) {
      if (signal && signal.aborted) throw new Error('Export cancelled');
      if (encError) throw encError;
      const t = start + i / fps;
      await comp.prepare(project, t);
      comp.draw(project, t);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      venc.encode(frame, { keyFrame: i % Math.max(1, Math.round(fps * 2)) === 0 });
      frame.close();
      while (venc.encodeQueueSize > 6) await sleep(1);
      if (i % 3 === 0 || i === total - 1) {
        const el = (performance.now() - t0) / 1000;
        const rate = (i + 1) / Math.max(0.001, el);
        onProgress({ phase: 'Rendering frames', frac: (i + 1) / total, frame: i + 1, total, fps: rate, eta: (total - i - 1) / rate, canvas });
        await sleep(0);
      }
    }
    await venc.flush();
    if (aenc) await aenc.flush();
    if (encError) throw encError;
    muxer.finalize();
  } finally {
    try { venc.close(); } catch (e) { /* ignore */ }
    try { aenc && aenc.close(); } catch (e) { /* ignore */ }
    comp.dispose();
    renderer.dispose();
  }
  const mime = fmt === 'mp4' ? 'video/mp4' : 'video/webm';
  const blob = new Blob([muxer.target.buffer], { type: mime });
  return { blob, mime, ext: fmt, method: 'WebCodecs', warnings, codec: vsel.cfg.codec, hasAudio: !!(asel && mix), duration: end - start };
}

export function pickRecorderMime(format) {
  const c = format === 'mp4'
    ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  for (const m of c) if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
  return null;
}

export async function exportRealtime(project, o, onProgress, signal) {
  const { format, width: W, height: H, fps, start, end, bitrate, audio } = o;
  if (!window.MediaRecorder) throw new Error('This browser supports neither WebCodecs nor MediaRecorder — export is not possible here.');
  const mime = pickRecorderMime(format);
  if (!mime) throw new Error('No supported MediaRecorder video format found.');
  const warnings = ['Real-time capture: the timeline plays through once while recording, so export takes as long as the video. Keep this tab visible.'];
  const canvas = document.createElement('canvas');
  const renderer = new Renderer(canvas, W, H);
  const comp = new Compositor(renderer, { maxGen: Math.min(1920, W) });
  const stream = canvas.captureStream(fps);
  let ac = null;
  if (audio) {
    const clips = audioClips(project);
    if (clips.length) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ac = new AC();
      const dest = ac.createMediaStreamDestination();
      const buffers = await ensureBuffers(project, clips);
      if (ac.state === 'suspended') await ac.resume().catch(() => {});
      ac.__start = ac.currentTime + 0.15;
      scheduleClips(ac, dest, project, clips, buffers, start, end, ac.__start);
      for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr);
    }
  }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
  const chunks = [];
  rec.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
  const stopped = new Promise((res) => (rec.onstop = res));
  await comp.prepare(project, start);
  comp.draw(project, start);
  rec.start(250);
  const tStart = performance.now();
  const clockT = () => (ac ? Math.max(0, ac.currentTime - ac.__start) : (performance.now() - tStart) / 1000);
  try {
    await new Promise((resolve, reject) => {
      const tick = () => {
        if (signal && signal.aborted) return reject(new Error('Export cancelled'));
        const el = clockT();
        const t = start + el;
        if (t >= end) return resolve();
        comp.syncPlayback(project, t, true);
        comp.draw(project, t);
        onProgress({ phase: 'Recording in real time', frac: (t - start) / (end - start), frame: Math.round(el * fps), total: Math.round((end - start) * fps), fps, eta: end - t, canvas });
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await sleep(120);
  } finally {
    if (rec.state !== 'inactive') rec.stop();
    await stopped;
    comp.dispose();
    renderer.dispose();
    stream.getTracks().forEach((t) => t.stop());
    if (ac) ac.close().catch(() => {});
  }
  const blob = new Blob(chunks, { type: mime.split(';')[0] });
  const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
  if (ext !== format) warnings.push(`Saved as ${ext.toUpperCase()} because this browser cannot record ${format.toUpperCase()} via MediaRecorder.`);
  return { blob, mime, ext, method: 'MediaRecorder', warnings, codec: mime, hasAudio: !!ac, duration: end - start };
}

export function exportRange(project) {
  const end = project.outPoint ?? project.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
  const start = project.inPoint ?? 0;
  return [start, end];
}
