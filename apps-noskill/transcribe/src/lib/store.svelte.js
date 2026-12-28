// Global app state and actions (Svelte 5 runes in a module).
import * as T from './transcript.js';
import { decodeToPcm, computePeaks, micSupport, Recorder, hasWebAudio, pcmToWav } from './audio.js';
import * as ASR from './asr.client.js';
import { saveBlob, pickFile, blobToBase64, base64ToBlob, safeName, fsaSupport } from './io.js';
import { DEMOS } from './demos.js';
import { langName } from './languages.js';

const SETTINGS_KEY = 'penguin-transcribe:settings:v1';
const defaultSettings = {
  model: 'base',
  devicePref: 'auto',
  language: 'auto',
  task: 'transcribe',
  theme: 'dark',
  follow: true,
  embedAudio: true,
  maxLine: 42,
  autoRun: true,
};

function loadSettings() {
  try {
    return { ...defaultSettings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { ...defaultSettings };
  }
}

class Store {
  // document
  words = $state.raw([]);
  peaks = $state.raw(null);
  doc = $state({ title: '', kind: '', name: '', demoId: '', mime: '', size: 0, language: '', langs: [], model: '', device: '', duration: 0 });
  hasDoc = $state(false);
  hasAudio = $state(false);
  hasPcm = $state(false);
  mediaUrl = $state('');
  isVideo = $state(false);
  dirty = $state(false);
  busy = $state('');
  // playback
  time = $state(0);
  playing = $state(false);
  rate = $state(1);
  volume = $state(1);
  active = $state(-1);
  // editing
  sel = $state(-1);
  editing = $state(-1);
  editCaret = $state(-1);
  canUndo = $state(false);
  canRedo = $state(false);
  // recognition
  job = $state(null);
  engine = $state({ device: '', note: '', ready: false, model: '' });
  // recording
  rec = $state(null);
  // find
  find = $state({ open: false, replace: false, q: '', rep: '', matchCase: false, wholeWord: false, regex: false, idx: 0 });
  findResult = $derived.by(() => (this.find.open && this.find.q ? T.findMatches(this.words, this.find.q, this.find) : { matches: [], error: '' }));
  // ui
  toasts = $state([]);
  dialog = $state('');
  dialogText = $state('');
  menu = $state('');
  settings = $state(loadSettings());
  env = $state({ secure: true, fsaSave: false, fsaOpen: false, webgpu: false, mic: { ok: true } });
  lastSaved = $state('');
  notice = $state(null);
  docNotice = $state(null);
}

export const app = new Store();
if (import.meta.env.DEV && typeof window !== 'undefined') window.__pt = { app };

let pcm = null; // 16 kHz mono Float32Array of the current audio
let media = null;
let past = [];
let future = [];
let toastSeq = 1;
let raf = 0;
let activeRecorder = null;
let draftTimer = 0;

/* ------------------------------------------------------------------ settings & env */

export function setSetting(k, v) {
  app.settings[k] = v;
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify($state.snapshot(app.settings))); } catch {}
  if (k === 'theme') document.documentElement.dataset.theme = v;
}

export function initEnv() {
  document.documentElement.dataset.theme = app.settings.theme;
  const f = fsaSupport();
  app.env = {
    secure: !!window.isSecureContext,
    fsaSave: f.save,
    fsaOpen: f.open,
    webgpu: 'gpu' in navigator,
    mic: micSupport(),
    webaudio: hasWebAudio(),
    crossIsolated: !!window.crossOriginIsolated,
  };
  if (!app.env.secure) {
    app.notice = {
      kind: 'warn',
      text:
        'You are on plain http (' + location.host + '), which browsers treat as not secure. Transcription still works (WASM engine). ' +
        'Microphone, WebGPU and the native save dialog need https or localhost — the app falls back to file drop and downloads.',
    };
  }
  ASR.onWorkerEvent((m) => {
    if (m.type === 'status') {
      app.engine = { device: m.device, note: m.note, ready: m.stage === 'ready', model: m.model };
    } else if (m.type === 'notice') {
      toast(m.text, 'warn', 9000);
    } else if (m.type === 'terminated') {
      app.engine = { ...app.engine, ready: false };
    } else if (m.type === 'crash') {
      toast(m.error, 'error', 12000);
      if (app.job) app.job = { ...app.job, phase: 'error', error: m.error };
    }
  });
}

/* ------------------------------------------------------------------ toasts */

export function toast(msg, kind = 'info', ms) {
  const id = toastSeq++;
  app.toasts = [...app.toasts, { id, msg, kind }].slice(-3);
  setTimeout(() => dismissToast(id), ms || (kind === 'error' ? 9000 : 4200));
  return id;
}
export function dismissToast(id) {
  app.toasts = app.toasts.filter((t) => t.id !== id);
}

/* ------------------------------------------------------------------ history */

function syncHist() {
  app.canUndo = past.length > 0;
  app.canRedo = future.length > 0;
}

export function commit(nw) {
  if (nw === app.words) return;
  past.push(app.words);
  if (past.length > 300) past.shift();
  future = [];
  app.words = nw;
  app.dirty = true;
  syncHist();
  clampSel();
  refreshActive();
}

function clampSel() {
  if (app.sel >= app.words.length) app.sel = app.words.length - 1;
}

export function undo() {
  if (pendingBase) cancelEdit();
  if (!past.length) return toast('Nothing to undo');
  future.push(app.words);
  app.words = past.pop();
  app.editing = -1;
  app.dirty = true;
  syncHist();
  clampSel();
  refreshActive();
}
export function redo() {
  if (pendingBase) cancelEdit();
  if (!future.length) return toast('Nothing to redo');
  past.push(app.words);
  app.words = future.pop();
  app.editing = -1;
  app.dirty = true;
  syncHist();
  clampSel();
  refreshActive();
}
function resetHistory() {
  past = [];
  future = [];
  syncHist();
}

/* ------------------------------------------------------------------ playback */

export function setMedia(el) {
  media = el;
}
export function getPcm() {
  return pcm;
}

export function refreshActive() {
  app.active = T.wordAt(app.words, app.time);
}

export function seek(t, { play } = {}) {
  const d = app.doc.duration || (media && media.duration) || 0;
  t = Math.max(0, Math.min(t, d || t));
  app.time = t;
  if (media && app.hasAudio) {
    try { media.currentTime = t; } catch {}
  }
  refreshActive();
  if (play) playMedia();
}

export function playMedia() {
  if (!media || !app.hasAudio) return toast('No audio is attached to this transcript.', 'warn');
  const p = media.play();
  if (p && p.catch) p.catch((e) => toast('Playback was blocked: ' + e.message, 'warn'));
}

export function togglePlay() {
  if (!media || !app.hasAudio) return;
  if (media.paused) {
    if (app.doc.duration && media.currentTime >= app.doc.duration - 0.05) seek(0);
    playMedia();
  } else media.pause();
}

export function skip(dt) {
  seek(app.time + dt);
}

export function seekWord(dir) {
  const w = app.words;
  if (!w.length) return;
  let i = app.active >= 0 ? app.active : w.findIndex((x) => x.s > app.time) - 1;
  if (i < -1) i = w.length - 1;
  const n = Math.max(0, Math.min(w.length - 1, i + dir));
  app.sel = n;
  seek(w[n].s);
}

export function setRate(r) {
  r = Math.max(0.5, Math.min(2, r));
  app.rate = r;
  if (media) media.playbackRate = r;
}
export function setVolume(v) {
  app.volume = v;
  if (media) media.volume = v;
}

function tick() {
  if (media && !media.paused) {
    app.time = media.currentTime;
    app.active = T.wordAt(app.words, app.time);
  }
  raf = requestAnimationFrame(tick);
}
export function startTicker() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
}

export function onMediaEvent(type) {
  if (!media) return;
  if (type === 'play') app.playing = true;
  else if (type === 'pause' || type === 'ended') app.playing = false;
  else if (type === 'seeked' || type === 'timeupdate') {
    if (media.paused) {
      app.time = media.currentTime;
      refreshActive();
    }
  } else if (type === 'loadedmetadata') {
    app.isVideo = media.videoWidth > 0;
    media.playbackRate = app.rate;
    media.volume = app.volume;
    if (!app.doc.duration && isFinite(media.duration)) app.doc.duration = media.duration;
  }
}

/* ------------------------------------------------------------------ opening sources */

function revokeMedia() {
  if (app.mediaUrl && app.mediaUrl.startsWith('blob:')) URL.revokeObjectURL(app.mediaUrl);
}

let currentBlob = null;

async function attachAudio(blob, { decode = true, asWav = false } = {}) {
  currentBlob = blob;
  revokeMedia();
  app.mediaUrl = URL.createObjectURL(blob);
  app.hasAudio = true;
  app.playing = false;
  if (!decode) return;
  app.busy = 'Decoding audio…';
  try {
    pcm = await decodeToPcm(blob);
  } finally {
    app.busy = '';
  }
  if (asWav) {
    // MediaRecorder files have no duration/seek index; a plain WAV is seekable everywhere.
    const wav = pcmToWav(pcm);
    currentBlob = wav;
    revokeMedia();
    app.mediaUrl = URL.createObjectURL(wav);
    app.doc.mime = 'audio/wav';
    app.doc.name = 'recording.wav';
    app.doc.size = wav.size;
  }
  app.hasPcm = true;
  app.doc.duration = pcm.length / 16000;
  app.peaks = computePeaks(pcm, 200);
}

function resetDoc(meta) {
  if (app.job) cancelRecognition();
  app.words = [];
  app.peaks = null;
  pcm = null;
  app.hasPcm = false;
  app.hasAudio = false;
  app.time = 0;
  app.active = -1;
  app.sel = -1;
  app.editing = -1;
  app.playing = false;
  app.isVideo = false;
  app.find.open = false;
  currentBlob = null;
  resetHistory();
  Object.assign(app.doc, { title: '', kind: '', name: '', demoId: '', mime: '', size: 0, language: '', langs: [], model: '', device: '', duration: 0 }, meta);
  app.hasDoc = true;
  app.dirty = false;
  app.lastSaved = '';
  app.docNotice = null;
  app.menu = '';
}

export async function openMediaFile(file) {
  if (!app.env.webaudio) return toast('This browser cannot decode audio (no Web Audio API).', 'error');
  const title = file.name.replace(/\.[^.]+$/, '');
  resetDoc({ title, kind: 'file', name: file.name, mime: file.type, size: file.size });
  try {
    await attachAudio(file);
  } catch (e) {
    app.hasDoc = false;
    app.hasAudio = false;
    toast(e.message, 'error', 12000);
    return;
  }
  toast(`Loaded “${file.name}” (${T.fmtClock(app.doc.duration)}).`);
  if (app.settings.autoRun) runRecognition();
}

export async function openAny(file) {
  if (!file) return;
  const n = file.name.toLowerCase();
  if (n.endsWith('.penguin') || n.endsWith('.json') || file.type === 'application/json') {
    return loadSessionFile(file);
  }
  return openMediaFile(file);
}

export async function pickAndOpen() {
  const f = await pickFile({
    accept: 'audio/*,video/*,.penguin,.json,.mp3,.wav,.m4a,.ogg,.flac,.webm,.mp4,.mov,.mkv',
    types: [
      { description: 'Audio, video or session', accept: { 'audio/*': [], 'video/*': [], 'application/json': ['.penguin', '.json'] } },
    ],
  });
  if (f) await openAny(f);
}

export async function openDemo(id) {
  const demo = DEMOS.find((d) => d.id === id);
  if (!demo) return;
  app.menu = '';
  app.dialog = '';
  app.busy = 'Opening demo…';
  try {
    const base = ASR.baseUrl();
    const [audioRes, jsonRes] = await Promise.all([fetch(new URL(`demos/${id}.mp3`, base)), fetch(new URL(`demos/${id}.json`, base))]);
    if (!audioRes.ok || !jsonRes.ok) throw new Error('Demo files could not be loaded (HTTP ' + audioRes.status + '/' + jsonRes.status + ').');
    const blob = await audioRes.blob();
    const data = await jsonRes.json();
    resetDoc({
      title: demo.title,
      kind: 'demo',
      name: id + '.mp3',
      demoId: id,
      mime: 'audio/mpeg',
      size: blob.size,
      language: data.language,
      langs: data.langs || [],
      model: data.model || '',
      device: '',
      duration: data.duration,
    });
    await attachAudio(blob);
    app.words = T.deserializeWords(data.words);
    app.dirty = false;
    app.busy = '';
    toast(`“${demo.title}” is ready — click any word to jump there.`);
  } catch (e) {
    app.busy = '';
    toast('Could not open the demo: ' + e.message, 'error', 12000);
  }
}

export async function attachAudioFile() {
  const f = await pickFile({ accept: 'audio/*,video/*', types: [{ description: 'Audio or video', accept: { 'audio/*': [], 'video/*': [] } }] });
  if (!f) return;
  try {
    await attachAudio(f);
    app.doc.mime = f.type;
    app.doc.size = f.size;
    app.docNotice = null;
    toast('Audio attached.');
  } catch (e) {
    toast(e.message, 'error', 12000);
  }
}

export function closeDoc() {
  if (app.rec) cancelRecording();
  resetDoc({});
  revokeMedia();
  app.mediaUrl = '';
  app.hasDoc = false;
}

/* ------------------------------------------------------------------ recognition */

function paragraphed(raw) {
  return T.paragraphize(T.makeWords(raw));
}

export async function warmUp() {
  // Preload the model in the background so the first transcription starts instantly.
  try {
    await ASR.loadModel(app.settings.model, app.settings.devicePref);
  } catch (e) {
    toast('The speech engine could not start: ' + e.message, 'error', 12000);
  }
}

export async function runRecognition() {
  if (app.job && app.job.phase !== 'done' && app.job.phase !== 'error') return toast('Recognition is already running.');
  if (!pcm) return toast('Attach the audio first (the transcript has no audio loaded).', 'warn');
  const startWords = app.words;
  const hadWords = startWords.length > 0;
  const modelKey = app.settings.model;
  app.job = { phase: 'loading', loaded: 0, total: 0, pct: 0, device: '', note: '', index: 0, count: 0, audioDone: 0, duration: pcm.length / 16000, elapsed: 0, stream: '', started: performance.now(), words: 0 };
  app.editing = -1;
  const acc = [];
  let stopped = false;
  let runStart = 0;
  const elapsedNow = () => (runStart ? (performance.now() - runStart) / 1000 : 0);
  const off = ASR.onWorkerEvent((m) => {
    if (!app.job) return;
    if (m.type === 'status') app.job = { ...app.job, device: m.device, note: m.note, phase: m.stage === 'ready' ? 'running' : 'loading' };
    else if (m.type === 'load-progress') app.job = { ...app.job, loaded: m.loaded, total: m.total, pct: m.total ? m.loaded / m.total : 0 };
  });
  try {
    const res = await ASR.transcribe(
      pcm.slice(),
      { model: modelKey, devicePref: app.settings.devicePref, language: app.settings.language, task: app.settings.task },
      (m) => {
        if (!app.job) return;
        if (m.type === 'phase') { runStart = runStart || performance.now(); app.job = { ...app.job, phase: 'detect' }; }
        else if (m.type === 'language') {
          app.doc.language = m.langs[0].code;
          app.doc.langs = m.langs;
          app.job = { ...app.job, phase: 'running' };
        } else if (m.type === 'window-start') { runStart = runStart || performance.now(); app.job = { ...app.job, phase: 'running', index: m.index, count: m.count, stream: '' }; }
        else if (m.type === 'stream') app.job = { ...app.job, stream: m.text, audioDone: Math.max(app.job.audioDone, m.at || 0), elapsed: elapsedNow() };
        else if (m.type === 'window') {
          acc.push(...m.words);
          app.words = paragraphed(acc);
          app.job = { ...app.job, audioDone: m.audioDone, elapsed: elapsedNow(), index: m.index + 1, count: m.count, stream: '', words: acc.length };
        }
      }
    );
    stopped = res.stopped;
    if (res.language) {
      if (app.doc.language !== res.language) app.doc.langs = res.langs || [];
      app.doc.language = res.language;
    }
    if (app.settings.task === 'translate') app.doc.language = 'en';
    const final = paragraphed(res.stopped ? acc : res.words);
    if (stopped && hadWords) {
      app.words = startWords;
      toast('Recognition cancelled — your previous transcript was kept.');
    } else {
      app.words = final;
      if (hadWords) { past.push(startWords); future = []; syncHist(); }
      app.dirty = true;
      app.doc.model = modelKey;
      app.doc.device = res.device || app.engine.device;
      const n = final.length;
      toast(
        stopped
          ? `Stopped early — ${n} words kept.`
          : n
            ? `Done: ${n} words in ${res.elapsed.toFixed(1)} s (${(app.doc.duration / Math.max(0.01, res.elapsed)).toFixed(1)}× real time, ${res.device === 'webgpu' ? 'WebGPU' : 'WASM'}).`
            : 'No speech was found in this audio.',
        n ? 'ok' : 'warn'
      );
    }
    app.job = { ...app.job, phase: 'done' };
    setTimeout(() => { if (app.job && app.job.phase === 'done') app.job = null; }, 600);
  } catch (e) {
    console.error(e);
    app.words = startWords;
    app.job = { ...app.job, phase: 'error', error: e.message };
    toast('Recognition failed: ' + e.message, 'error', 14000);
  } finally {
    off();
    refreshActive();
  }
}

export function cancelRecognition() {
  if (!app.job) return;
  if (app.job.phase === 'error' || app.job.phase === 'done') { app.job = null; return; }
  ASR.cancelJobs();
}

export function dismissJob() {
  if (app.job && (app.job.phase === 'error' || app.job.phase === 'done')) app.job = null;
}

/* ------------------------------------------------------------------ recording */

export async function startRecording() {
  const sup = micSupport();
  if (!sup.ok) {
    app.dialog = 'mic-help';
    app.dialogText = sup.reason;
    return;
  }
  if (app.rec) return;
  try {
    activeRecorder = await Recorder.start();
  } catch (e) {
    const name = e && e.name;
    const msg =
      name === 'NotAllowedError' ? 'Microphone permission was denied. Allow it in the browser’s address bar and try again.' :
      name === 'NotFoundError' ? 'No microphone was found on this device.' :
      'Could not start the microphone: ' + (e && e.message ? e.message : e);
    toast(msg, 'error', 10000);
    return;
  }
  app.rec = { seconds: 0, level: 0, draft: '', lines: [], draftBusy: false, from: 0 };
  app.menu = '';
  // load the model while the user speaks, so live captions can start
  warmUp();
  clearInterval(draftTimer);
  draftTimer = setInterval(async () => {
    const r = activeRecorder;
    if (!r || !app.rec) return;
    app.rec.seconds = r.seconds;
    app.rec.level = r.level;
    if (app.rec.draftBusy || !app.engine.ready || r.seconds - app.rec.from < 1.5) return;
    app.rec.draftBusy = true;
    try {
      const win = r.window16k(app.rec.from, 24);
      const lang = app.settings.language === 'auto' ? null : app.settings.language;
      const out = await ASR.draft(win, { model: app.settings.model, devicePref: app.settings.devicePref, language: lang });
      if (app.rec && out.text != null) {
        app.rec.draft = out.text;
        if (r.seconds - app.rec.from > 20 && out.text) {
          app.rec.lines = [...app.rec.lines, out.text];
          app.rec.draft = '';
          app.rec.from = r.seconds;
        }
      }
    } catch (e) {
      console.warn('draft failed', e);
    } finally {
      if (app.rec) app.rec.draftBusy = false;
    }
  }, 400);
}

export async function stopRecording() {
  const r = activeRecorder;
  if (!r || !app.rec) return;
  clearInterval(draftTimer);
  activeRecorder = null;
  app.rec = null;
  const { blob, seconds } = await r.stop();
  if (!blob.size || seconds < 0.3) return toast('That recording was empty.', 'warn');
  const d = new Date();
  const title = 'Recording ' + d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  resetDoc({ title, kind: 'mic', name: 'recording.' + (blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm'), mime: blob.type, size: blob.size });
  try {
    await attachAudio(blob, { asWav: true });
  } catch (e) {
    app.hasDoc = false;
    return toast(e.message, 'error', 12000);
  }
  runRecognition();
}

export function cancelRecording() {
  clearInterval(draftTimer);
  if (activeRecorder) activeRecorder.cancel();
  activeRecorder = null;
  app.rec = null;
}

export function toggleRecording() {
  if (app.rec) stopRecording();
  else startRecording();
}

/* ------------------------------------------------------------------ sessions */

const SESSION_TYPES = [{ description: 'Penguin Transcribe session', accept: { 'application/json': ['.penguin'] } }];

export async function saveSession({ embed } = {}) {
  if (!app.hasDoc) return toast('Nothing to save yet.', 'warn');
  const doEmbed = embed ?? app.settings.embedAudio;
  const d = $state.snapshot(app.doc);
  const out = {
    format: 'penguin-transcribe/session',
    version: 1,
    savedAt: new Date().toISOString(),
    title: d.title,
    source: { kind: d.kind, name: d.name, demoId: d.demoId || undefined, mime: d.mime, size: d.size },
    language: d.language,
    langs: d.langs,
    model: d.model,
    device: d.device,
    duration: d.duration,
    settings: { language: app.settings.language, task: app.settings.task },
    view: { time: app.time },
    words: T.serializeWords(app.words),
  };
  let note = '';
  if (doEmbed && currentBlob && d.kind !== 'demo') {
    if (currentBlob.size <= 60 * 1024 * 1024) {
      app.busy = 'Packing audio into the session…';
      try {
        out.audio = { mime: currentBlob.type || d.mime, name: d.name, base64: await blobToBase64(currentBlob) };
      } finally {
        app.busy = '';
      }
    } else note = ' (audio not embedded: file is larger than 60 MB)';
  }
  const blob = new Blob([JSON.stringify(out)], { type: 'application/json' });
  const res = await saveBlob(blob, safeName(d.title) + '.penguin', SESSION_TYPES);
  if (res.method === 'cancelled') return;
  app.dirty = false;
  app.lastSaved = res.name;
  toast(
    (res.method === 'picker' ? `Saved “${res.name}”` : `Downloaded “${res.name}” — keep it to reopen the session later`) +
      (out.audio ? ' with embedded audio' : d.kind === 'demo' ? ' (demo audio is rebuilt from the site)' : ' (without audio)') + note + '.',
    'ok'
  );
}

export async function pickSession() {
  const f = await pickFile({ accept: '.penguin,.json,application/json', types: SESSION_TYPES });
  if (f) await loadSessionFile(f);
}

export async function loadSessionFile(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    return toast('That file is not a valid session (it is not JSON).', 'error', 9000);
  }
  if (!data || data.format !== 'penguin-transcribe/session' || !Array.isArray(data.words)) {
    // A transcript-export JSON can be read too.
    if (data && data.format === 'penguin-transcribe/transcript' && Array.isArray(data.segments)) {
      const words = data.segments.flatMap((s) => s.words.map((w, i) => ({ t: w.word, s: w.start, e: w.end, b: i === 0, spk: i === 0 ? s.speaker || undefined : undefined })));
      data = { format: 'penguin-transcribe/session', title: data.title, source: { kind: 'file' }, language: data.language, duration: data.duration, model: data.model, words };
    } else return toast('This JSON is not a Penguin Transcribe session.', 'error', 9000);
  }
  const s = data.source || {};
  resetDoc({
    title: data.title || 'Untitled session',
    kind: s.kind || 'file',
    name: s.name || '',
    demoId: s.demoId || '',
    mime: s.mime || '',
    size: s.size || 0,
    language: data.language || '',
    langs: data.langs || [],
    model: data.model || '',
    device: data.device || '',
    duration: data.duration || 0,
  });
  app.words = T.deserializeWords(data.words);
  if (data.settings) {
    if (data.settings.language) setSetting('language', data.settings.language);
    if (data.settings.task) setSetting('task', data.settings.task);
  }
  app.menu = '';
  app.dialog = '';
  let how = 'without audio';
  try {
    if (data.audio && data.audio.base64) {
      await attachAudio(base64ToBlob(data.audio.base64, data.audio.mime || 'audio/webm'));
      how = 'with its embedded audio';
    } else if (s.demoId && DEMOS.some((d) => d.id === s.demoId)) {
      const r = await fetch(new URL(`demos/${s.demoId}.mp3`, ASR.baseUrl()));
      if (r.ok) { await attachAudio(await r.blob()); how = 'with the demo audio'; }
    }
  } catch (e) {
    toast('Session loaded, but its audio could not be decoded: ' + e.message, 'warn', 10000);
  }
  if (data.view && data.view.time && app.hasAudio) seek(data.view.time);
  app.dirty = false;
  app.lastSaved = file.name;
  if (!app.hasAudio) {
    app.docNotice = { kind: 'info', text: 'This session has no audio attached. You can read, edit and export the transcript; use “Attach audio” to enable playback and re-running recognition.' };
  }
  toast(`Opened “${app.doc.title}” ${how}.`, 'ok');
}

/* ------------------------------------------------------------------ editing actions */

let pendingBase = null; // words before an uncommitted (still empty) inserted word

export function startEdit(i = app.sel, caret = -1) {
  if (i < 0 || i >= app.words.length) return;
  app.sel = i;
  app.editCaret = caret;
  app.editing = i;
}

/** Commit the text typed into the word being edited. */
export function applyEdit(i, text) {
  const w = app.words[i];
  if (!w) return;
  if (pendingBase) {
    const base = pendingBase;
    pendingBase = null;
    if (!text.trim()) {
      app.words = base;
      app.sel = Math.min(app.sel, base.length - 1);
    } else {
      past.push(base);
      future = [];
      app.words = T.editWord(app.words, i, text);
      app.dirty = true;
      syncHist();
    }
    refreshActive();
    return;
  }
  if (text.trim() === w.t) return;
  commit(T.editWord(app.words, i, text));
  if (app.sel >= app.words.length) app.sel = app.words.length - 1;
}

export function cancelEdit() {
  if (pendingBase) {
    app.words = pendingBase;
    pendingBase = null;
    app.sel = Math.min(app.sel, app.words.length - 1);
  }
  app.editing = -1;
}

/** Space pressed inside the editor: split the word at the caret. */
export function splitEditAt(i, text, caret) {
  const base = pendingBase || app.words;
  const tmp = app.words.map((w, k) => (k === i ? { ...w, t: text } : w));
  const r = T.splitWordAt(tmp, i, caret);
  if (r.words === tmp) return;
  past.push(base);
  future = [];
  pendingBase = null;
  if (r.words[r.rightIndex].t === '') pendingBase = r.words.filter((_, k) => k !== r.rightIndex);
  app.words = r.words;
  app.dirty = true;
  syncHist();
  app.sel = r.rightIndex;
  startEdit(r.rightIndex, 0);
}

/** Backspace at the start of the editor: glue this word to the previous one. */
export function mergeEditWithPrev(i, text) {
  if (i <= 0) return;
  const tmp = app.words.map((w, k) => (k === i ? { ...w, t: text } : w));
  const r = T.mergeWithPrev(tmp, i);
  if (!r) return;
  const base = pendingBase || app.words;
  pendingBase = null;
  past.push(base);
  future = [];
  app.words = r.words;
  app.dirty = true;
  syncHist();
  startEdit(r.index, r.caret);
}
export function deleteSelected() {
  if (app.sel < 0) return;
  const i = app.sel;
  commit(T.deleteWord(app.words, i));
  app.sel = Math.min(i, app.words.length - 1);
}
export function toggleParaBreak(i = app.sel) {
  if (i < 0) return;
  if (i === 0) return toast('The first word always starts a paragraph.');
  commit(T.toggleBreak(app.words, i));
}
export function insertAfterSelected() {
  const i = app.sel >= 0 ? app.sel : app.words.length - 1;
  if (pendingBase) return;
  const r = T.insertWordAfter(app.words, i, '');
  pendingBase = app.words;
  app.words = r.words;
  startEdit(r.index, 0);
}
export function setSpeakerName(paraStart, name) {
  commit(T.setSpeaker(app.words, paraStart, name));
}
export function renameSpeakerEverywhere(from, to) {
  commit(T.renameSpeaker(app.words, from, to));
}

/* find / replace */
export function openFind(withReplace = false) {
  app.find.open = true;
  app.find.replace = app.find.replace || withReplace;
  app.find.idx = 0;
}
export function closeFind() {
  app.find.open = false;
}
export function findStep(dir) {
  const n = app.findResult.matches.length;
  if (!n) return;
  app.find.idx = (app.find.idx + dir + n) % n;
  const m = app.findResult.matches[app.find.idx];
  if (m) {
    app.sel = m.i0;
    if (app.words[m.i0]) seek(app.words[m.i0].s);
  }
}
export function replaceCurrent() {
  const ms = app.findResult.matches;
  if (!ms.length) return;
  const m = ms[Math.min(app.find.idx, ms.length - 1)];
  commit(T.replaceMatches(app.words, [m], app.find.rep, { ...app.find, query: app.find.q }));
  toast('Replaced 1 match.');
}
export function replaceAll() {
  const ms = app.findResult.matches;
  if (!ms.length) return;
  commit(T.replaceMatches(app.words, ms, app.find.rep, { ...app.find, query: app.find.q }));
  toast(`Replaced ${ms.length} match${ms.length === 1 ? '' : 'es'}.`, 'ok');
  app.find.idx = 0;
}

/* ------------------------------------------------------------------ export */

export const EXPORTS = {
  srt: { label: 'SRT subtitles', ext: 'srt', mime: 'application/x-subrip' },
  vtt: { label: 'WebVTT subtitles', ext: 'vtt', mime: 'text/vtt' },
  txt: { label: 'Plain text', ext: 'txt', mime: 'text/plain' },
  json: { label: 'JSON with word timings', ext: 'json', mime: 'application/json' },
};

export function renderExport(fmt, opts = {}) {
  const words = app.words;
  const d = $state.snapshot(app.doc);
  const cueOpts = { maxLine: app.settings.maxLine };
  if (fmt === 'srt') return T.toSRT(T.buildCues(words, cueOpts), opts);
  if (fmt === 'vtt') return T.toVTT(T.buildCues(words, cueOpts), { ...opts, title: d.title });
  if (fmt === 'txt') return T.toTXT(words, opts);
  return T.toJSONExport(d, words);
}

export async function downloadExport(fmt, opts = {}) {
  if (!app.words.length) return toast('There is no transcript to export yet.', 'warn');
  const x = EXPORTS[fmt];
  const text = renderExport(fmt, opts);
  const blob = new Blob([text], { type: x.mime + ';charset=utf-8' });
  const res = await saveBlob(blob, `${safeName(app.doc.title)}.${x.ext}`, [{ description: x.label, accept: { [x.mime]: ['.' + x.ext] } }]);
  if (res.method === 'cancelled') return;
  toast(res.method === 'picker' ? `Saved ${res.name}` : `Downloaded ${res.name}`, 'ok');
}

export const detectedLabel = () => (app.doc.language ? langName(app.doc.language) : '');
