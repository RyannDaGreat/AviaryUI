// Project save/load (File System Access API with download/file-input fallback) and media import.
import { S, env, toast, setProject, addMediaEntry, addClipFromMedia, ensureSynthMedia } from './store.svelte.js';
import { importBlob, kindFromFile, mediaStore, restoreMedia, ensureSynthStore } from './media.js';
import { createProject, createTrack, defaultProps, FORMAT_VERSION } from './project.js';
import { download, safeName, deepClone } from './util.js';
import { MUSIC_BY_ID } from './gen/music.js';
import { player } from './engine.js';

const MAGIC = 'PMOTION1';

export function buildProjectBlob() {
  const project = deepClone(S.project);
  const blobs = [];
  const parts = [];
  for (const m of project.media) {
    const st = mediaStore.get(m.id);
    if (m.synth || !st || !st.blob) { m.embedded = false; continue; }
    m.embedded = true;
    blobs.push({ id: m.id, size: st.blob.size, mime: st.blob.type || m.mime || '' });
    parts.push(st.blob);
  }
  const header = new TextEncoder().encode(JSON.stringify({ app: 'penguin-motion', version: FORMAT_VERSION, project, blobs }));
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, header.length, true);
  return new Blob([MAGIC, len, header, ...parts], { type: 'application/x-penguin-motion' });
}

export function normalizeProject(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.clips) || !Array.isArray(raw.tracks)) {
    throw new Error('This file is not a valid Penguin Motion project (missing tracks or clips).');
  }
  const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const p = createProject({ empty: true, name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Untitled', bg: typeof raw.bg === 'string' ? raw.bg : '#000000' });
  Object.assign(p, raw);
  p.width = Math.round(num(raw.width, 64, 8192, 1280));
  p.height = Math.round(num(raw.height, 64, 8192, 720));
  p.fps = Math.round(num(raw.fps, 1, 240, 30));
  p.name = typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Untitled';
  p.bg = /^#[0-9a-f]{6}$/i.test(raw.bg) ? raw.bg : '#000000';
  p.inPoint = typeof raw.inPoint === 'number' && isFinite(raw.inPoint) ? raw.inPoint : null;
  p.outPoint = typeof raw.outPoint === 'number' && isFinite(raw.outPoint) ? raw.outPoint : null;
  p.media = Array.isArray(raw.media) ? raw.media : [];
  p.markers = Array.isArray(raw.markers) ? raw.markers.filter((m) => m && isFinite(m.t)) : [];
  p.tracks = raw.tracks.map((t) => ({ ...createTrack(t.type || 'video', t.name || 'Track'), ...t }));
  if (!p.tracks.length) p.tracks.push(createTrack('video', 'V1'), createTrack('audio', 'A1'));
  p.clips = raw.clips.map((c) => ({
    kf: {}, fx: [], blend: 'normal', fit: 'contain', fadeIn: 0, fadeOut: 0, mute: false, speed: 1, in: 0,
    tin: { type: 'none', dur: 0.5 }, tout: { type: 'none', dur: 0.5 },
    ...c, p: { ...defaultProps(), ...(c.p || {}) },
  }));
  const tids = new Set(p.tracks.map((t) => t.id));
  p.clips = p.clips.filter((c) => tids.has(c.track) && isFinite(c.start) && isFinite(c.dur) && c.dur > 0);
  return p;
}

export async function parseProjectFile(file) {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const magic = String.fromCharCode(...head);
  if (magic === MAGIC) {
    const lenBuf = await file.slice(8, 12).arrayBuffer();
    const len = new DataView(lenBuf).getUint32(0, true);
    if (len <= 0 || 12 + len > file.size) throw new Error('This project file is truncated or corrupted (its header is incomplete).');
    let json;
    try { json = JSON.parse(new TextDecoder().decode(await file.slice(12, 12 + len).arrayBuffer())); } catch (e) { throw new Error('This project file is truncated or corrupted (could not read its project data).'); }
    let off = 12 + len;
    const blobs = new Map();
    for (const b of json.blobs || []) {
      if (off + b.size > file.size) { blobs.delete(b.id); continue; }
      blobs.set(b.id, file.slice(off, off + b.size, b.mime));
      off += b.size;
    }
    return { project: normalizeProject(json.project), blobs };
  }
  // plain JSON fallback
  const text = await file.text();
  let j;
  try { j = JSON.parse(text); } catch (e) { throw new Error('This file is not a Penguin Motion project (it is not valid project data).'); }
  return { project: normalizeProject(j.project || j), blobs: new Map() };
}

export function clearMediaStore() {
  for (const st of mediaStore.values()) if (st.url) { try { URL.revokeObjectURL(st.url); } catch (e) { /* ignore */ } }
  mediaStore.clear();
}

export async function loadProjectFromFile(file, handle = null) {
  S.busy = 'Opening project…';
  try {
    const { project, blobs } = await parseProjectFile(file);
    clearMediaStore();
    player.comp && player.comp.dispose();
    for (const m of project.media) {
      if (m.synth) { if (MUSIC_BY_ID[m.synth]) ensureSynthStore(m); continue; }
      const b = blobs.get(m.id);
      if (b) restoreMedia(m, b);
    }
    setProject(project, file.name);
    S.fileHandle = handle;
    S.startScreen = false;
    S.demoId = null;
    const missing = project.media.filter((m) => !m.synth && !mediaStore.has(m.id)).length;
    toast(missing ? `Opened “${project.name}” — ${missing} media file(s) missing from the project file` : `Opened “${project.name}”`, missing ? 'warn' : 'ok');
    player.resize();
    player.requestRender();
  } catch (e) {
    console.error(e);
    toast('Could not open project: ' + (e.message || e), 'error', 7000);
  } finally {
    S.busy = null;
  }
}

export function pickFiles(accept, multiple = false) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = accept;
    inp.multiple = multiple;
    inp.style.display = 'none';
    document.body.appendChild(inp);
    let done = false;
    inp.addEventListener('change', () => { done = true; resolve([...inp.files]); inp.remove(); });
    inp.addEventListener('cancel', () => { if (!done) resolve([]); inp.remove(); });
    inp.click();
  });
}

export async function openProject() {
  if (env.fsa && window.showOpenFilePicker) {
    try {
      const [h] = await window.showOpenFilePicker({ types: [{ description: 'Penguin Motion project', accept: { 'application/x-penguin-motion': ['.pmotion'], 'application/json': ['.json'] } }] });
      const f = await h.getFile();
      return loadProjectFromFile(f, h);
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      console.warn('Open picker failed, using input', e);
    }
  }
  const files = await pickFiles('.pmotion,.json,application/json', false);
  if (files[0]) loadProjectFromFile(files[0]);
}

export async function saveProject(saveAs = false) {
  S.busy = 'Saving…';
  try {
    const blob = buildProjectBlob();
    const name = safeName(S.project.name) + '.pmotion';
    if (env.fsa && window.showSaveFilePicker) {
      try {
        let h = S.fileHandle;
        if (!h || saveAs) {
          h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Penguin Motion project', accept: { 'application/x-penguin-motion': ['.pmotion'] } }] });
        }
        const w = await h.createWritable();
        await w.write(blob);
        await w.close();
        S.fileHandle = h;
        S.fileName = h.name;
        S.dirty = false;
        toast(`Saved to ${h.name} (${(blob.size / 1024).toFixed(0)} KB)`, 'ok');
        return true;
      } catch (e) {
        if (e && e.name === 'AbortError') return false;
        console.warn('FSA save failed; falling back to download', e);
        toast('Direct save failed (' + (e.message || e.name) + ') — downloading instead', 'warn');
      }
    }
    download(blob, name);
    S.fileName = name;
    S.dirty = false;
    toast(`Downloaded ${name} (${(blob.size / 1024).toFixed(0)} KB). ${env.secure ? '' : 'Over plain http the browser cannot show a save dialog — the file went to your Downloads folder.'}`, 'ok', 6000);
    return true;
  } catch (e) {
    toast('Save failed: ' + (e.message || e), 'error', 7000);
    return false;
  } finally {
    S.busy = null;
  }
}

export async function importFiles(files, { place = false, at, track } = {}) {
  const list = [...files];
  if (!list.length) return;
  let ok = 0;
  for (const f of list) {
    const kind = kindFromFile(f);
    if (!kind) { toast(`“${f.name}” is not a supported video, audio or image file`, 'warn'); continue; }
    if (f.name.endsWith('.pmotion')) { loadProjectFromFile(f); return; }
    S.busy = `Importing ${f.name}…`;
    try {
      const entry = await importBlob(f, f.name, kind);
      addMediaEntry(entry);
      ok++;
      if (place) addClipFromMedia(entry.id, at, track);
    } catch (e) {
      console.error(e);
      toast(`Import failed for ${f.name}: ${e.message || e}`, 'error', 6000);
    }
  }
  S.busy = null;
  if (ok) toast(`Imported ${ok} file${ok > 1 ? 's' : ''}`, 'ok', 2200);
  player.requestRender();
}

export async function importDialog() {
  const files = await pickFiles('video/*,audio/*,image/*,.mkv,.mov', true);
  if (files.length) await importFiles(files, { place: false });
}

export function loadFilesFromDrop(dt) {
  const files = [...(dt.files || [])];
  if (!files.length) return;
  const proj = files.find((f) => f.name.endsWith('.pmotion'));
  if (proj) return loadProjectFromFile(proj);
  return importFiles(files, { place: true });
}

export { ensureSynthMedia };
