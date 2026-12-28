// Save / load with File System Access API when available, download + file input otherwise.
import { app, loadDoc, toast, commit, addNode, selectIds, fitSelection } from './store.svelte.js';
import { downloadBlob, safeName } from './exporter.js';
import { importSvg } from './svgimport.js';
import { mkNode, findNode } from './model.js';
import { mTranslate, unionRect } from './geom.js';
import { getBoundsOf, applyMatrix } from './model.js';

const PV_TYPES = [{ description: 'Penguin Vector document', accept: { 'application/json': ['.pvec'] } }];

export function serialize() {
  return JSON.stringify({ app: 'penguin-vector', version: 1, savedBy: 'Penguin Vector 1.0', doc: app.doc });
}
export function fsaStatus() {
  if (typeof window.showSaveFilePicker === 'function') return 'native';
  return window.isSecureContext ? 'unsupported' : 'insecure';
}
const fallbackNote = () =>
  window.isSecureContext
    ? 'This browser has no File System Access API, so the file was downloaded instead.'
    : 'This page is served over plain http (not a secure context), where browsers disable direct file access. The file was downloaded instead; use https or localhost for the native Save dialog.';

export async function saveDoc(saveAs = false) {
  const text = serialize();
  const base = safeName(app.doc.name || 'Untitled');
  let name = app.fileName && app.fileName.endsWith('.pvec') ? app.fileName : base + '.pvec';
  if (typeof window.showSaveFilePicker === 'function') {
    try {
      let h = !saveAs && app.fileHandle ? app.fileHandle : null;
      if (!h) h = await window.showSaveFilePicker({ suggestedName: name, types: PV_TYPES });
      const w = await h.createWritable();
      await w.write(text);
      await w.close();
      app.fileHandle = h;
      app.fileName = h.name || name;
      app.dirty = false;
      toast(`Saved ${app.fileName}`, 'success');
      return true;
    } catch (e) {
      if (e && e.name === 'AbortError') return false;
      toast(`Direct save failed (${e.message || e}). Falling back to a download.`, 'error');
    }
  }
  downloadBlob(new Blob([text], { type: 'application/json' }), name);
  app.fileName = name;
  app.dirty = false;
  toast(`Downloaded ${name}. ${fallbackNote()}`, 'info', 7000);
  return true;
}

export async function openFileText(name, text) {
  if (/\.svg$/i.test(name) || /^\s*(<\?xml|<svg)/i.test(text)) {
    importSvgText(text, name);
    return;
  }
  let o;
  try { o = JSON.parse(text); } catch (e) { toast(`"${name}" is not valid JSON, so it can't be a Penguin Vector file.`, 'error', 6000); return; }
  const doc = o && o.doc ? o.doc : o;
  try {
    loadDoc(doc, name);
    app.dialog = null;
    toast(`Opened ${name}`, 'success');
  } catch (e) {
    toast(`Couldn't open "${name}": ${e.message}`, 'error', 6000);
  }
}

export function importSvgText(text, name = 'import.svg') {
  try {
    const r = importSvg(text);
    if (!r.nodes.length) { toast('That SVG has no drawable content.', 'info'); return; }
    // place beside existing content: centre on the view
    const g = mkNode('group', { children: r.nodes, name: name.replace(/\.svg$/i, '') });
    const b = getBoundsOf([g]);
    const vcx = (app.vp.w / 2 - app.view.x) / app.view.z, vcy = (app.vp.h / 2 - app.view.y) / app.view.z;
    const placed = applyMatrix(g, mTranslate(vcx - (b.x + b.w / 2), vcy - (b.y + b.h / 2)));
    const n = addNode(placed);
    commit();
    app.dialog = null;
    fitSelection();
    toast(`Imported ${name}` + (r.skipped && r.skipped.length ? ` (skipped unsupported: ${[...new Set(r.skipped)].slice(0, 4).join(', ')})` : ''), 'success', 5000);
    return n;
  } catch (e) {
    toast(`SVG import failed: ${e.message}`, 'error', 7000);
  }
}

export async function openDoc() {
  if (typeof window.showOpenFilePicker === 'function') {
    try {
      const [h] = await window.showOpenFilePicker({ types: [{ description: 'Penguin Vector or SVG', accept: { 'application/json': ['.pvec', '.json'], 'image/svg+xml': ['.svg'] } }] });
      const file = await h.getFile();
      const text = await file.text();
      await openFileText(file.name, text);
      if (/\.pvec$/i.test(file.name)) app.fileHandle = h;
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      toast(`Direct open failed (${e.message || e}); using the file chooser instead.`, 'info');
    }
  }
  pickViaInput();
}
export function pickViaInput(svgOnly = false) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = svgOnly ? '.svg,image/svg+xml' : '.pvec,.json,.svg,application/json,image/svg+xml';
  inp.style.display = 'none';
  inp.setAttribute('data-testid', 'file-input');
  inp.id = 'pv-file-input';
  document.body.appendChild(inp);
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0];
    inp.remove();
    if (!f) return;
    try {
      await openFileText(f.name, await f.text());
    } catch (e) { toast('Could not read the file: ' + e.message, 'error'); }
  });
  inp.addEventListener('cancel', () => inp.remove());
  inp.click();
}
export async function importSvgFile() {
  if (typeof window.showOpenFilePicker === 'function') {
    try {
      const [h] = await window.showOpenFilePicker({ types: [{ description: 'SVG image', accept: { 'image/svg+xml': ['.svg'] } }] });
      const f = await h.getFile();
      importSvgText(await f.text(), f.name);
      return;
    } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  pickViaInput(true);
}

export function installDropHandler() {
  window.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  window.addEventListener('drop', async (e) => {
    if (!e.dataTransfer || !e.dataTransfer.files.length) return;
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    try { await openFileText(f.name, await f.text()); } catch (err) { toast('Could not read the dropped file: ' + err.message, 'error'); }
  });
}
export { findNode, selectIds, unionRect };
