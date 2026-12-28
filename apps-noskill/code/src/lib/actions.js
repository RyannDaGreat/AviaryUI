import {
  project,
  meta,
  ui,
  settings,
  saveSettings,
  activeFile,
  undo,
  redo,
  ask,
  toast,
  addFile,
  renameFile,
  deleteFile,
  setActive,
  openProject,
  editorBridge,
  hist,
} from './state.svelte.js';
import { saveProject, openFromDisk, exportHtml, downloadCurrentFile } from './fileio.js';
import { buildDocument } from './preview.js';
import { demos, demoProject } from '../demos/index.js';

export const appBridge = { clearLogs: null };

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');
export const MOD = isMac ? '⌘' : 'Ctrl';

export async function newFilePrompt() {
  const name = await ask({
    title: 'New file',
    label: 'File name (for example app.js, theme.css, page.html)',
    input: true,
    value: '',
    confirmText: 'Create',
    validate: (v) => {
      const n = v.trim();
      if (!n) return 'Please enter a file name.';
      return null;
    },
  });
  if (name == null) return;
  let n = name.trim();
  if (!/\.[A-Za-z0-9]+$/.test(n)) n += '.js';
  const err = addFile(n, n.endsWith('.html') ? '<!doctype html>\n<html>\n  <body>\n    \n  </body>\n</html>\n' : '');
  if (err) {
    toast(err, 'error');
    return newFilePrompt();
  }
  toast(`Created ${n}`, 'ok', 1800);
}

export async function renameFilePrompt(oldName = project.active) {
  const name = await ask({ title: 'Rename file', label: 'New name', input: true, value: oldName, confirmText: 'Rename' });
  if (name == null || name.trim() === oldName) return;
  const err = renameFile(oldName, name);
  if (err) {
    toast(err, 'error');
    return renameFilePrompt(oldName);
  }
}

export async function deleteFilePrompt(name = project.active) {
  if (project.files.length <= 1) {
    toast('A project needs at least one file.', 'warn');
    return;
  }
  const ok = await ask({
    title: 'Delete file',
    message: `Delete “${name}”? You can bring it back with Undo (${MOD}+Z).`,
    confirmText: 'Delete',
    danger: true,
  });
  if (!ok) return;
  const err = deleteFile(name);
  if (err) toast(err, 'error');
  else toast(`Deleted ${name} — press ${MOD}+Z to undo`, 'info', 3500);
}

export function loadDemo(id) {
  const p = demoProject(id);
  if (!p) return;
  openProject(p);
  ui.start = false;
  ui.menu = null;
  toast(`Opened demo “${p.name}” — ${MOD}+Z returns to your previous project`, 'ok', 4000);
}

export async function newProject(kind = 'blank') {
  const files =
    kind === 'blank'
      ? [
          { name: 'index.html', content: '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <title>New project</title>\n    <link rel="stylesheet" href="style.css" />\n  </head>\n  <body>\n    <h1>New project</h1>\n    <script src="script.js"><\/script>\n  </body>\n</html>\n' },
          { name: 'style.css', content: 'body {\n  font-family: system-ui, sans-serif;\n  margin: 2rem;\n}\n' },
          { name: 'script.js', content: "// Start coding!\nconsole.log('Hello, penguin!');\n" },
        ]
      : [];
  openProject({ name: 'untitled', files, active: 'index.html' });
  ui.start = false;
  toast('New project created', 'ok', 2000);
}

export function setTheme(t) {
  settings.theme = t;
  saveSettings();
}

export function changeFont(delta) {
  settings.fontSize = delta === 0 ? 14 : Math.min(28, Math.max(9, settings.fontSize + delta));
  saveSettings();
}

function cycleFile(dir) {
  const i = project.files.findIndex((f) => f.name === project.active);
  const n = project.files.length;
  setActive(project.files[(i + dir + n) % n].name);
}

export function openFind(replace = false) {
  ui.find = true;
  if (replace) ui.replace = true;
}

async function gotoLine() {
  const v = await ask({ title: 'Go to line', label: 'Line number', input: true, value: String(meta.cursor.line), confirmText: 'Go' });
  if (v == null) return;
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) {
    toast('Please type a line number.', 'warn');
    return;
  }
  editorBridge.gotoLine?.(n);
}

/**
 * keys: array of alternative shortcuts, format "Ctrl+Shift+S". Ctrl also matches Cmd.
 */
export const actions = [
  { id: 'file.save', group: 'File', label: 'Save project', keys: ['Ctrl+S'], run: () => saveProject() },
  { id: 'file.saveAs', group: 'File', label: 'Save project as…', keys: ['Ctrl+Shift+S'], run: () => saveProject({ as: true }) },
  { id: 'file.open', group: 'File', label: 'Open project…', keys: ['Ctrl+O'], run: () => openFromDisk('project') },
  { id: 'file.import', group: 'File', label: 'Import files…', keys: ['Ctrl+Shift+O'], run: () => openFromDisk('import') },
  { id: 'file.export', group: 'File', label: 'Export as single HTML page…', keys: ['Ctrl+Shift+E'], run: () => exportHtml(buildDocument(project.files, { instrument: false })) },
  { id: 'file.download', group: 'File', label: 'Download current file…', keys: [], run: () => downloadCurrentFile(activeFile()) },
  { id: 'file.new', group: 'File', label: 'New blank project', keys: ['Alt+Shift+N'], run: () => newProject('blank') },
  { id: 'file.newFile', group: 'File', label: 'New file…', keys: ['Alt+N'], run: () => newFilePrompt() },
  { id: 'file.rename', group: 'File', label: 'Rename current file…', keys: ['F2'], run: () => renameFilePrompt() },
  { id: 'file.delete', group: 'File', label: 'Delete current file…', keys: [], run: () => deleteFilePrompt() },
  { id: 'file.start', group: 'File', label: 'Show start screen', keys: [], run: () => (ui.start = true) },

  { id: 'edit.undo', group: 'Edit', label: 'Undo', keys: ['Ctrl+Z'], run: () => undo(), enabled: () => hist.canUndo },
  { id: 'edit.redo', group: 'Edit', label: 'Redo', keys: ['Ctrl+Y', 'Ctrl+Shift+Z'], run: () => redo(), enabled: () => hist.canRedo },
  { id: 'edit.find', group: 'Edit', label: 'Find', keys: ['Ctrl+F'], run: () => openFind(false) },
  { id: 'edit.replace', group: 'Edit', label: 'Find and replace', keys: ['Ctrl+H'], run: () => openFind(true) },
  { id: 'edit.goto', group: 'Edit', label: 'Go to line…', keys: ['Ctrl+G'], run: () => gotoLine() },
  { id: 'edit.comment', group: 'Edit', label: 'Toggle line comment', keys: ['Ctrl+/'], run: () => editorBridge.toggleComment?.() },
  { id: 'edit.duplicate', group: 'Edit', label: 'Duplicate line', keys: ['Ctrl+D'], run: () => editorBridge.duplicateLine?.() },

  { id: 'run.run', group: 'Run', label: 'Run preview', keys: ['Ctrl+Enter'], run: () => ui.runNonce++ },
  {
    id: 'run.auto',
    group: 'Run',
    label: 'Toggle auto-run',
    keys: ['Alt+R'],
    run: () => {
      settings.autoRun = !settings.autoRun;
      saveSettings();
      toast('Auto-run ' + (settings.autoRun ? 'on' : 'off'), 'info', 1500);
    },
    checked: () => settings.autoRun,
  },
  { id: 'run.clear', group: 'Run', label: 'Clear console', keys: ['Alt+L'], run: () => appBridge.clearLogs?.() },
  {
    id: 'run.console',
    group: 'Run',
    label: 'Toggle console',
    keys: ['Ctrl+J'],
    run: () => {
      settings.consoleOpen = !settings.consoleOpen;
      saveSettings();
    },
    checked: () => settings.consoleOpen,
  },

  {
    id: 'view.theme',
    group: 'View',
    label: 'Toggle light / dark theme',
    keys: ['Alt+T'],
    run: () => setTheme(settings.theme === 'dark' ? 'light' : 'dark'),
  },
  {
    id: 'view.layout',
    group: 'View',
    label: 'Switch side-by-side / stacked layout',
    keys: ['Ctrl+Alt+L'],
    run: () => {
      settings.layout = settings.layout === 'side' ? 'stack' : 'side';
      saveSettings();
    },
  },
  { id: 'view.fontUp', group: 'View', label: 'Increase font size', keys: ['Ctrl+='], run: () => changeFont(1) },
  { id: 'view.fontDown', group: 'View', label: 'Decrease font size', keys: ['Ctrl+-'], run: () => changeFont(-1) },
  { id: 'view.fontReset', group: 'View', label: 'Reset font size', keys: ['Ctrl+0'], run: () => changeFont(0) },
  { id: 'view.nextFile', group: 'View', label: 'Next file', keys: ['Ctrl+Alt+ArrowRight'], run: () => cycleFile(1) },
  { id: 'view.prevFile', group: 'View', label: 'Previous file', keys: ['Ctrl+Alt+ArrowLeft'], run: () => cycleFile(-1) },
  { id: 'view.palette', group: 'View', label: 'Command palette', keys: ['Ctrl+Shift+P', 'F1'], run: () => (ui.palette = true) },
  { id: 'view.help', group: 'View', label: 'Keyboard shortcuts', keys: ['Ctrl+Shift+/'], run: () => (ui.help = true) },

  ...demos.map((d, i) => ({
    id: 'demo.' + d.id,
    group: 'Demos',
    label: 'Open demo: ' + d.title,
    keys: ['Alt+Shift+' + (i + 1)],
    run: () => loadDemo(d.id),
  })),
];

export function actionById(id) {
  return actions.find((a) => a.id === id);
}

export function formatKeys(k) {
  if (!k) return '';
  return k
    .replace('Ctrl', MOD)
    .replace('ArrowRight', '→')
    .replace('ArrowLeft', '←')
    .replace('Enter', '↵');
}

function normKey(e) {
  let k = e.key;
  if (k === ' ') k = 'Space';
  if (k.length === 1) k = k.toUpperCase();
  return k;
}

function matches(e, combo) {
  const parts = combo.split('+');
  const key = parts.pop() || '+';
  const want = { ctrl: parts.includes('Ctrl'), alt: parts.includes('Alt'), shift: parts.includes('Shift') };
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl !== want.ctrl || e.altKey !== want.alt) return false;
  const k = normKey(e);
  // Ctrl+= is also reached as Ctrl+Shift+= ("+") on many layouts
  if (key === '=') return k === '=' || k === '+';
  if (e.shiftKey !== want.shift) return false;
  if (key === '/') return k === '/' || k === '?';
  return k.toLowerCase() === key.toLowerCase();
}

export function findActionForEvent(e) {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return null;
  // Ctrl+Shift+/ should match help, not comment
  const cands = actions.filter((a) => a.keys.some((c) => matches(e, c)));
  if (!cands.length) return null;
  return cands.find((a) => a.keys.some((c) => c.includes('Shift') && matches(e, c))) || cands[0];
}
