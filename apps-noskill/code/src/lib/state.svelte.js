import { tick } from 'svelte';

const DRAFT_KEY = 'penguin-code.draft.v1';
const SETTINGS_KEY = 'penguin-code.settings.v1';

// ---------- reactive state ----------
export const project = $state({
  name: 'untitled',
  files: [
    { name: 'index.html', content: '<!doctype html>\n<html>\n  <head>\n    <meta charset="utf-8" />\n    <title>Hello</title>\n    <link rel="stylesheet" href="style.css" />\n  </head>\n  <body>\n    <h1>Hello, ice!</h1>\n    <script src="script.js"><\/script>\n  </body>\n</html>\n' },
    { name: 'style.css', content: 'body {\n  font-family: system-ui, sans-serif;\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  margin: 0;\n  background: #e8f6ff;\n  color: #0b2a4a;\n}\n' },
    { name: 'script.js', content: "console.log('Hello from Penguin Code');\n" },
  ],
  active: 'index.html',
});

export const meta = $state({
  dirty: false,
  rev: 0, // bumps on every content change; the preview listens to it
  fileLabel: '', // name of the file on disk, if any
  lastSaved: '',
  cursor: { line: 1, col: 1, sel: 0 },
});

export const settings = $state({
  theme: 'dark',
  fontSize: 14,
  layout: 'side', // 'side' | 'stack'
  autoRun: true,
  consoleOpen: true,
  wrapPreview: false,
  splitPct: 52,
});

export const ui = $state({
  start: false,
  palette: false,
  menu: null,
  find: false,
  replace: false,
  dialog: null,
  toasts: [],
  notice: '',
  help: false,
  runNonce: 0,
  storageOk: true,
});

export const hist = $state({ canUndo: false, canRedo: false });

// Non-reactive bridge the editor fills in.
export const editorBridge = { getSel: null, setSel: null, focus: null, el: null };
// FileSystemFileHandle of the current project (not reactive on purpose).
export const handleBox = { handle: null };

// ---------- helpers ----------
export function activeFile() {
  return project.files.find((f) => f.name === project.active) || project.files[0];
}

let toastId = 1;
export function toast(msg, kind = 'info', ms = 4200) {
  const id = toastId++;
  ui.toasts.push({ id, msg, kind });
  if (ms > 0) setTimeout(() => dismissToast(id), ms);
  return id;
}
export function dismissToast(id) {
  const i = ui.toasts.findIndex((t) => t.id === id);
  if (i >= 0) ui.toasts.splice(i, 1);
}

export function ask(opts) {
  return new Promise((resolve) => {
    ui.dialog = { input: false, confirmText: 'OK', cancelText: 'Cancel', value: '', ...opts, resolve };
  });
}
export function closeDialog(result) {
  const d = ui.dialog;
  ui.dialog = null;
  d?.resolve(result);
}

// ---------- persistence ----------
function lsSet(key, val) {
  try {
    localStorage.setItem(key, val);
    ui.storageOk = true;
    return true;
  } catch (e) {
    if (ui.storageOk) {
      ui.storageOk = false;
      toast('Browser storage is unavailable, so the automatic draft will not be kept. Use File → Save to keep your work.', 'warn', 7000);
    }
    return false;
  }
}
function lsGet(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

let draftTimer = 0;
function scheduleDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraftNow, 500);
}
export function saveDraftNow() {
  lsSet(DRAFT_KEY, JSON.stringify(serialize()));
}

export function loadSettings() {
  const raw = lsGet(SETTINGS_KEY);
  if (!raw) return false;
  try {
    const s = JSON.parse(raw);
    for (const k of Object.keys(settings)) if (k in s && typeof s[k] === typeof settings[k]) settings[k] = s[k];
    settings.fontSize = Math.min(28, Math.max(9, settings.fontSize));
    settings.splitPct = Math.min(80, Math.max(20, settings.splitPct));
    return true;
  } catch (e) {
    /* ignore corrupt settings */
    return false;
  }
}
export function saveSettings() {
  lsSet(SETTINGS_KEY, JSON.stringify({ ...settings }));
}

export function loadDraft() {
  const raw = lsGet(DRAFT_KEY);
  if (!raw) return false;
  try {
    const data = parseProject(JSON.parse(raw));
    applyProject(data);
    return true;
  } catch (e) {
    return false;
  }
}

// ---------- (de)serialisation ----------
export function serialize() {
  return {
    format: 'penguin-code-project',
    version: 1,
    name: project.name,
    active: project.active,
    files: project.files.map((f) => ({ name: f.name, content: f.content })),
  };
}

export function parseProject(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.files)) throw new Error('This file is not a Penguin Code project (no "files" list).');
  const files = [];
  const seen = new Set();
  for (const f of data.files) {
    if (!f || typeof f.name !== 'string' || typeof f.content !== 'string') throw new Error('A file entry in the project is malformed.');
    if (seen.has(f.name)) continue;
    seen.add(f.name);
    files.push({ name: f.name, content: f.content });
  }
  if (!files.length) throw new Error('The project contains no files.');
  const active = files.some((f) => f.name === data.active) ? data.active : files[0].name;
  return { name: typeof data.name === 'string' && data.name ? data.name : 'untitled', files, active };
}

function applyProject(data) {
  project.name = data.name;
  project.files = data.files.map((f) => ({ ...f }));
  project.active = data.active;
}

// ---------- undo / redo ----------
let undoStack = [];
let redoStack = [];
let lastKey = null;
let lastTime = 0;

function snap() {
  return {
    name: project.name,
    files: project.files.map((f) => ({ name: f.name, content: f.content })),
    active: project.active,
    sel: editorBridge.getSel ? editorBridge.getSel() : null,
  };
}
function syncHist() {
  hist.canUndo = undoStack.length > 0;
  hist.canRedo = redoStack.length > 0;
}

/** Call BEFORE mutating the project. Same key within 1.2s coalesces (typing). */
export function record(key) {
  const now = performance.now();
  if (key && key === lastKey && now - lastTime < 1200) {
    lastTime = now;
    return;
  }
  undoStack.push(snap());
  if (undoStack.length > 300) undoStack.shift();
  redoStack = [];
  lastKey = key || null;
  lastTime = now;
  syncHist();
}

export function touch() {
  meta.dirty = true;
  meta.rev++;
  scheduleDraft();
}

async function restore(s) {
  applyProject(s);
  touch();
  await tick();
  if (s.sel && editorBridge.setSel) editorBridge.setSel(s.sel);
}

export function undo() {
  if (!undoStack.length) {
    toast('Nothing to undo', 'info', 1500);
    return;
  }
  redoStack.push(snap());
  const s = undoStack.pop();
  lastKey = null;
  syncHist();
  restore(s);
}
export function redo() {
  if (!redoStack.length) {
    toast('Nothing to redo', 'info', 1500);
    return;
  }
  undoStack.push(snap());
  const s = redoStack.pop();
  lastKey = null;
  syncHist();
  restore(s);
}
export function resetHistory() {
  undoStack = [];
  redoStack = [];
  lastKey = null;
  syncHist();
}

// ---------- project / file operations ----------
/** Replace the whole project (undoable). */
export function openProject(data, { handle = null, fileLabel = '', clean = false, undoable = true } = {}) {
  if (undoable) record('load-' + Math.random());
  else resetHistory();
  applyProject(data);
  handleBox.handle = handle;
  meta.fileLabel = fileLabel;
  touch();
  if (clean) meta.dirty = false;
  ui.runNonce++;
  tick().then(() => (editorBridge.setSel ? editorBridge.setSel({ start: 0, end: 0 }) : editorBridge.focus?.()));
}

export function setContent(content) {
  const f = activeFile();
  if (!f || f.content === content) return;
  f.content = content;
  touch();
}

export function setActive(name) {
  if (project.files.some((f) => f.name === name)) {
    project.active = name;
    scheduleDraft();
    tick().then(() => editorBridge.focus?.());
  }
}

export function validateFileName(name, ignore) {
  const n = name.trim();
  if (!n) return 'Please enter a file name.';
  if (n.length > 64) return 'File names can be at most 64 characters.';
  if (/[\\/:*?"<>|]/.test(n)) return 'File names cannot contain \\ / : * ? " < > |';
  if (project.files.some((f) => f.name.toLowerCase() === n.toLowerCase() && f.name !== ignore)) return `A file named "${n}" already exists.`;
  return null;
}

export function addFile(name, content = '') {
  const err = validateFileName(name);
  if (err) return err;
  record('addfile');
  project.files.push({ name: name.trim(), content });
  project.active = name.trim();
  touch();
  tick().then(() => editorBridge.focus?.());
  return null;
}

export function renameFile(oldName, newName) {
  const err = validateFileName(newName, oldName);
  if (err) return err;
  const f = project.files.find((x) => x.name === oldName);
  if (!f) return 'File not found.';
  record('rename');
  f.name = newName.trim();
  if (project.active === oldName) project.active = f.name;
  touch();
  return null;
}

export function deleteFile(name) {
  if (project.files.length <= 1) return 'A project needs at least one file.';
  const i = project.files.findIndex((f) => f.name === name);
  if (i < 0) return 'File not found.';
  record('delete');
  project.files.splice(i, 1);
  if (project.active === name) project.active = project.files[Math.max(0, i - 1)].name;
  touch();
  return null;
}

export function markSaved(label) {
  meta.dirty = false;
  meta.lastSaved = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  if (label) meta.fileLabel = label;
  saveDraftNow();
}
