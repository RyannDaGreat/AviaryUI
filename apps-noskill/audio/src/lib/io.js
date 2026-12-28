// Import / export / project save & load / demos.
import {
  app, toast, setBusy, busyProgress, commit, loadingProject, askConfirm, setSel, touch, activeTracks,
  hasSel, projectEnd, stopPlayback, zoomFit,
} from './state.svelte.js';
import {
  newProject, newTrack, newClip, addSource, uid, projectLength, deepCopy, SRC,
} from './project.js';
import * as AE from './audio.js';
import { encodeWav, encodeMp3, encodeOggOpus, mp3RateOk, webCodecsOpusAvailable } from './codecs.js';
import { openSaveTarget, writeToHandle, pickFiles, safeName } from './files.js';
import { serializeProject, deserializeProject } from './projectfile.js';

let projectHandle = null;

const AUDIO_EXT = /\.(wav|wave|mp3|ogg|oga|opus|flac|m4a|aac|webm|aif|aiff)$/i;

// ------------------------------------------------------------ import
export async function decodeAudioFile(file, sr) {
  const ab = await file.arrayBuffer();
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new OAC(2, 1, sr);
  let buf;
  try {
    buf = await new Promise((resolve, reject) => {
      const p = ctx.decodeAudioData(ab, resolve, reject);
      if (p && p.catch) p.catch(reject);
    });
  } catch (e) {
    throw new Error('“' + file.name + '” could not be decoded (' + ((e && e.message) || 'unsupported or damaged file') + '). Supported: WAV, MP3, OGG, FLAC (depends on the browser).');
  }
  const n = buf.numberOfChannels;
  const chans = [];
  for (let k = 0; k < Math.min(2, n); k++) chans.push(buf.getChannelData(k).slice());
  if (n > 2) {
    // fold extra channels into L/R
    for (let k = 2; k < n; k++) {
      const d = buf.getChannelData(k);
      const o = chans[k % 2];
      for (let i = 0; i < d.length; i++) o[i] += d[i] * 0.5;
    }
  }
  return chans;
}

export async function importFiles(fileList) {
  const files = [...fileList];
  if (!files.length) return;
  for (const f of files) {
    if (/\.pgaudio$/i.test(f.name)) { await openProjectFile(f); continue; }
    if (/\.txt$/i.test(f.name) && files.length === 1) { await importLabelsFile(f); continue; }
    if (!AUDIO_EXT.test(f.name) && !(f.type || '').startsWith('audio/')) {
      toast('“' + f.name + '” does not look like an audio file or a Penguin project.', 'warn');
      continue;
    }
    setBusy('Importing ' + f.name + '…');
    try {
      const chans = await decodeAudioFile(f, app.project.sampleRate);
      if (!chans[0].length) throw new Error('“' + f.name + '” contains no audio.');
      const name = f.name.replace(/\.[^.]+$/, '');
      const wasEmpty = app.project.tracks.length === 0;
      commit('Import ' + f.name, (p) => {
        const src = addSource(chans);
        const t = newTrack(name, p.tracks.length);
        t.clips.push(newClip(src.id, 0, 0, chans[0].length, { name }));
        p.tracks.push(t);
        if (wasEmpty && (!p.name || p.name === 'Untitled')) p.name = name;
        app.selTracks = [t.id];
      });
      app.screen = 'editor';
      if (wasEmpty) { zoomFit(); }
      toast('Imported ' + f.name + ' (' + (chans[0].length / app.project.sampleRate).toFixed(1) + ' s, ' + (chans.length === 1 ? 'mono' : 'stereo') + ')', 'ok');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(null);
    }
  }
  touch();
}

export async function importDialog() {
  const files = await pickFiles('.wav,.mp3,.ogg,.oga,.opus,.flac,.m4a,.webm,.pgaudio,audio/*', true, 'Audio or project', {
    'audio/*': ['.wav', '.mp3', '.ogg', '.oga', '.opus', '.flac', '.m4a', '.webm'],
    'application/octet-stream': ['.pgaudio'],
  });
  if (files.length) { app.screen = 'editor'; await importFiles(files); }
}

// ------------------------------------------------------------ demos
export async function openDemo(id) {
  if (!(await confirmDiscard())) return;
  stopPlayback();
  const { DEMOS } = await import('./demos/index.js');
  const demo = DEMOS.find((d) => d.id === id);
  if (!demo) return;
  setBusy('Synthesizing “' + demo.title + '”…', 0);
  try {
    const sr = 44100;
    const spec = await demo.build(sr, { progress: busyProgress });
    const project = newProject(sr);
    project.name = spec.name || demo.title;
    spec.tracks.forEach((t, i) => {
      const track = newTrack(t.name, t.color ?? i, {
        gain: t.gainDb || 0, pan: t.pan || 0, mute: !!t.mute, solo: !!t.solo, view: t.view || 'wave',
        height: Math.max(112, t.height || (t.view === 'multi' ? 220 : 128)),
      });
      for (const c of t.clips) {
        const src = addSource(c.channels);
        const len = c.channels[0].length;
        track.clips.push(newClip(src.id, Math.round(c.start * sr), 0, len, {
          name: c.name || '', gain: c.gain ?? 1,
          fadeIn: Math.round((c.fadeIn || 0) * sr), fadeOut: Math.round((c.fadeOut || 0) * sr),
          fiShape: 'scurve', foShape: 'scurve',
          env: c.env && c.env.length ? c.env.map((p) => ({ t: Math.round(p.t * sr), g: p.g })) : null,
        }));
      }
      project.tracks.push(track);
    });
    for (const l of spec.labels || []) project.labels.push({ id: uid('l'), start: Math.round(l.start * sr), end: Math.round(l.end * sr), text: l.text });
    loadingProject(project, project.name, project.tracks[spec.selectTrack || 0]?.id);
    projectHandle = null;
    app.hasHandle = false;
    app.fileName = '';
    app.demoId = id;
    app.notes = spec.notes || [];
    app.notesOpen = true;
    if (spec.selection) setSel(Math.round(spec.selection.start * sr), Math.round(spec.selection.end * sr));
    touch();
    app.status = 'Opened demo: ' + demo.title;
  } catch (e) {
    console.error(e);
    toast('Could not build the demo: ' + e.message, 'error');
  } finally {
    setBusy(null);
  }
}

// ------------------------------------------------------------ project new / open / save
export async function confirmDiscard() {
  if (!app.dirty || !app.project.tracks.length) return true;
  const r = await askConfirm('Unsaved changes', 'The current project has changes that have not been saved. Discard them?', [
    { label: 'Cancel', value: 'cancel' },
    { label: 'Discard changes', value: 'discard', danger: true },
    { label: 'Save first', value: 'save', primary: true },
  ]);
  if (r === 'save') return await saveProject();
  return r === 'discard';
}

export async function newProjectAction() {
  if (!(await confirmDiscard())) return;
  stopPlayback();
  const p = newProject(44100);
  loadingProject(p, 'Untitled');
  app.notes = null;
  app.demoId = '';
  projectHandle = null;
  app.hasHandle = false;
  app.fileName = '';
  app.dirty = false;
  app.screen = 'editor';
}

export async function openProjectFile(file) {
  if (!file) {
    const files = await pickFiles('.pgaudio', false, 'Penguin Audio project', { 'application/octet-stream': ['.pgaudio'] });
    file = files[0];
    if (!file) return;
  }
  if (!(await confirmDiscard())) return;
  setBusy('Opening ' + file.name + '…');
  try {
    const { project, meta } = await deserializeProject(file);
    loadingProject(project, project.name);
    if (meta.view) { Object.assign(app.view, meta.view); touch(); }
    projectHandle = file.__handle || null;
    app.hasHandle = !!projectHandle;
    app.fileName = file.name;
    app.notes = null;
    toast('Opened project “' + project.name + '”', 'ok');
    zoomFit();
  } catch (e) {
    toast('Could not open project: ' + e.message, 'error');
  } finally {
    setBusy(null);
  }
}

export async function saveProject(forceAs = false) {
  if (!app.project.tracks.length && !app.project.labels.length) { toast('Nothing to save yet — the project is empty.', 'warn'); return false; }
  const name = safeName(app.project.name) + '.pgaudio';
  setBusy('Saving project…');
  try {
    const blob = serializeProject(app.project, { view: { spp: app.view.spp, x0: app.view.x0 } });
    let savedName;
    if (projectHandle && !forceAs) {
      savedName = await writeToHandle(projectHandle, blob, name);
    } else {
      setBusy(null);
      const target = await openSaveTarget(name, 'Penguin Audio project', 'application/octet-stream', ['.pgaudio']);
      if (!target) return false;
      setBusy('Saving project…');
      savedName = await target.write(blob);
      projectHandle = target.mode === 'picker' ? target.handle : null;
      app.hasHandle = !!projectHandle;
    }
    app.fileName = savedName;
    app.dirty = false;
    toast('Project saved as ' + savedName + (projectHandle ? '' : ' (downloaded)'), 'ok');
    return true;
  } catch (e) {
    toast('Saving failed: ' + e.message, 'error');
    return false;
  } finally {
    setBusy(null);
  }
}

// ------------------------------------------------------------ export
export const EXPORT_FORMATS = {
  wav: { label: 'WAV (lossless)', mime: 'audio/wav', ext: '.wav' },
  mp3: { label: 'MP3', mime: 'audio/mpeg', ext: '.mp3' },
  ogg: { label: 'OGG / WebM (Opus)', mime: 'audio/ogg', ext: '.ogg' },
};

export function exportRange(scope) {
  if (scope === 'selection' && hasSel()) return [app.sel.s, app.sel.e];
  return [0, projectEnd()];
}

export async function exportAudio(opts) {
  const p = app.project;
  const [from, to] = exportRange(opts.scope);
  if (to <= from) { toast('There is nothing to export — the project is empty.', 'warn'); return false; }
  const fmt = opts.format;
  const base = safeName(p.name);
  let ext = EXPORT_FORMATS[fmt].ext;
  let useRealtime = false;
  if (fmt === 'ogg') {
    if (!webCodecsOpusAvailable()) {
      const mime = AE.pickRecorderMime();
      if (!mime) { toast('This browser cannot encode OGG/WebM (no WebCodecs or MediaRecorder support). Export WAV or MP3 instead.', 'error'); return false; }
      useRealtime = mime;
      ext = mime.includes('ogg') ? '.ogg' : '.webm';
    }
  }
  const info = EXPORT_FORMATS[fmt];
  // Choose the destination first (requires the user gesture)
  const target = await openSaveTarget(base + ext, info.label, useRealtime ? (ext === '.webm' ? 'audio/webm' : 'audio/ogg') : info.mime, [ext]);
  if (!target) return false;
  stopPlayback();
  let sr = opts.sampleRate || p.sampleRate;
  if (fmt === 'mp3' && !mp3RateOk(sr)) sr = 44100;
  const nch = opts.channels === 1 ? 1 : 2;
  setBusy('Mixing…', 0);
  try {
    let blob;
    if (useRealtime) {
      setBusy('Encoding ' + (ext === '.ogg' ? 'OGG' : 'WebM') + ' in real time (' + ((to - from) / p.sampleRate).toFixed(0) + ' s)…', 0);
      blob = await AE.renderRealtimeEncoded(p, from, to, useRealtime, opts.kbps || 128, busyProgress);
    } else {
      const chans = await AE.renderMix(p, from, to, { sampleRate: sr, channels: nch });
      let peak = 0;
      for (const c of chans) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > peak) peak = v; }
      if (opts.avoidClip && peak > 1) {
        const g = 0.989 / peak;
        for (const c of chans) for (let i = 0; i < c.length; i++) c[i] *= g;
        toast('Mix peaked at ' + (20 * Math.log10(peak)).toFixed(1) + ' dBFS; scaled down to avoid clipping.', 'info');
      }
      setBusy('Encoding ' + fmt.toUpperCase() + '…', 0);
      if (fmt === 'wav') blob = encodeWav(chans, sr, opts.bits || 16, opts.dither !== false);
      else if (fmt === 'mp3') blob = await encodeMp3(chans, sr, opts.kbps || 192, busyProgress);
      else blob = await encodeOggOpus(chans, sr, opts.kbps || 128, busyProgress);
    }
    const saved = await target.write(blob);
    const kb = blob.size / 1024;
    toast('Exported ' + saved + ' (' + (kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb.toFixed(0) + ' KB') + ')' + (target.mode === 'download' ? ' — check your Downloads folder' : ''), 'ok', null, 7000);
    app.status = 'Exported ' + saved;
    return true;
  } catch (e) {
    console.error(e);
    toast('Export failed: ' + e.message, 'error');
    return false;
  } finally {
    setBusy(null);
  }
}

export async function quickSaveWav(trackIds) {
  const p = app.project;
  const tracks = p.tracks.filter((t) => trackIds.includes(t.id));
  if (!tracks.length) return;
  const sub = { sampleRate: p.sampleRate, tracks: deepCopy(tracks).map((t) => ({ ...t, mute: false, solo: false, gain: 0, pan: 0 })), labels: [] };
  const len = projectLength(sub);
  const target = await openSaveTarget(safeName(tracks[0].name) + '.wav', 'WAV audio', 'audio/wav', ['.wav']);
  if (!target) return;
  setBusy('Saving WAV…');
  try {
    const chans = await AE.renderMix(sub, 0, len, { channels: 2 });
    const saved = await target.write(encodeWav(chans, p.sampleRate, 16, false));
    toast('Saved ' + saved + (target.mode === 'download' ? ' — check your Downloads folder' : ''), 'ok');
  } catch (e) {
    toast('Saving failed: ' + e.message, 'error');
  } finally { setBusy(null); }
}

// ------------------------------------------------------------ labels import / export
export async function exportLabels() {
  const p = app.project;
  if (!p.labels.length) { toast('There are no labels to export.', 'warn'); return; }
  const sr = p.sampleRate;
  const lines = [...p.labels].sort((a, b) => a.start - b.start).map((l) => (l.start / sr).toFixed(6) + '\t' + (l.end / sr).toFixed(6) + '\t' + l.text.replace(/\s+/g, ' '));
  const target = await openSaveTarget(safeName(p.name) + '-labels.txt', 'Label track', 'text/plain', ['.txt']);
  if (!target) return;
  const saved = await target.write(new Blob([lines.join('\n') + '\n'], { type: 'text/plain' }));
  toast('Exported labels to ' + saved, 'ok');
}

export async function importLabelsFile(file) {
  if (!file) {
    const files = await pickFiles('.txt', false, 'Label file', { 'text/plain': ['.txt'] });
    file = files[0];
    if (!file) return;
  }
  const text = await file.text();
  const sr = app.project.sampleRate;
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.split('\t');
    if (m.length < 3) continue;
    const a = parseFloat(m[0]), b = parseFloat(m[1]);
    if (!isFinite(a) || !isFinite(b)) continue;
    out.push({ id: uid('l'), start: Math.round(a * sr), end: Math.round(b * sr), text: m.slice(2).join(' ') });
  }
  if (!out.length) { toast('No labels found. Expected lines of: start<TAB>end<TAB>text (seconds).', 'warn'); return; }
  commit('Import labels', (proj) => { proj.labels.push(...out); });
  toast('Imported ' + out.length + ' labels', 'ok');
}

export function currentTracksForExport() { return activeTracks(); }
