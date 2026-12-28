// High-level commands shared by menus, buttons and keyboard shortcuts.
import { app, ui, toast, loadBoard, markSaved, askConfirm, readDraft, undo, redo, setPhase, savePrefs } from './store.svelte.js';
import { saveBoard, openBoardDialog, readBoardFromFile, forgetHandle, downloadText, copyText, caps } from './fileio.js';
import { newBoardFromTemplate, toMarkdown, slug, PHASES } from './model.js';
import { DEMOS } from './demos.js';
import { toggleTimer } from './timer.svelte.js';

async function confirmDiscard(what) {
  if (!app.board || !app.dirty) return true;
  return askConfirm({
    title: 'Unsaved changes',
    message: 'The current board has changes that are not saved to a file. ' + what + ' anyway? (You can still find it as the automatic draft until it is replaced.)',
    okLabel: 'Continue',
    danger: true,
  });
}

export function goHome() {
  app.view = 'start';
}

export async function newFromTemplate(tid) {
  if (!(await confirmDiscard('Start a new board'))) return;
  forgetHandle();
  loadBoard(newBoardFromTemplate(tid), '', { dirty: true });
  toast('New board ready. Add a note in any column.', 'info', 2500);
}

export async function openDemo(id) {
  const d = DEMOS.find((x) => x.id === id);
  if (!d) return;
  if (!(await confirmDiscard('Open the demo'))) return;
  forgetHandle();
  loadBoard(d.make(), '', { dirty: false });
  toast('Demo loaded. Edit freely; nothing is kept unless you save it.', 'info', 3500);
}

export async function resumeDraft() {
  const d = readDraft();
  if (!d) {
    toast('The saved draft could not be read, so it was skipped.', 'error');
    return;
  }
  if (!(await confirmDiscard('Resume the draft'))) return;
  forgetHandle();
  loadBoard(d.board, d.fileName, { dirty: true });
  toast('Draft restored.', 'info', 2500);
}

export async function openFile() {
  try {
    if (!(await confirmDiscard('Open another file'))) return;
    const res = await openBoardDialog();
    if (!res) return;
    loadBoard(res.board, res.name, { dirty: false });
    toast('Opened ' + res.name, 'success');
  } catch (e) {
    toast('Could not open the file: ' + (e && e.message ? e.message : e), 'error', 8000);
  }
}

export async function openDropped(file) {
  try {
    if (!(await confirmDiscard('Open the dropped file'))) return;
    const res = await readBoardFromFile(file);
    forgetHandle();
    loadBoard(res.board, res.name, { dirty: false });
    toast('Opened ' + res.name, 'success');
  } catch (e) {
    toast('Could not open the file: ' + (e && e.message ? e.message : e), 'error', 8000);
  }
}

export async function save(saveAs = false) {
  if (!app.board) {
    toast('Open or create a board first.', 'warn');
    return;
  }
  try {
    const res = await saveBoard(app.board, app.fileName, { saveAs });
    if (!res) return;
    markSaved(res.name);
    if (res.note) toast(res.note, 'warn', 8000);
    else if (res.method === 'download') toast('Downloaded ' + res.name + '. Use Open to load it again later.', 'success', 5000);
    else toast('Saved ' + res.name, 'success');
  } catch (e) {
    toast('Saving failed: ' + (e && e.message ? e.message : e), 'error', 8000);
  }
}

export async function exportMarkdown(mode = 'download') {
  if (!app.board) return;
  const md = toMarkdown(app.board);
  if (mode === 'copy') {
    const ok = await copyText(md);
    if (ok) toast('Markdown copied to the clipboard.', 'success');
    else {
      app.view = 'summary';
      toast(
        (caps.secure ? 'The browser blocked clipboard access.' : 'Clipboard access needs https, and this page is plain http.') +
          ' Select the text in the Markdown box and press Ctrl+C instead.',
        'warn',
        9000,
      );
    }
    return;
  }
  downloadText(slug(app.board.title) + '.md', md, 'text/markdown');
  toast('Downloaded ' + slug(app.board.title) + '.md', 'success');
}

export function toggleSummary() {
  if (!app.board) return;
  app.view = app.view === 'summary' ? 'board' : 'summary';
}

export function showBoard() {
  if (app.board) app.view = 'board';
}

export function stepPhase(dir) {
  const b = app.board;
  if (!b) return;
  const i = PHASES.findIndex((p) => p.id === b.phase);
  const n = Math.min(PHASES.length - 1, Math.max(0, i + dir));
  if (n === i) return;
  setPhase(PHASES[n].id);
  toast('Phase: ' + PHASES[n].label + ' — ' + PHASES[n].hint, 'info', 2500);
}

export function toggleTheme() {
  ui.theme = ui.theme === 'dark' ? 'light' : 'dark';
  savePrefs();
}

export function toggleActions() {
  ui.actionsOpen = !ui.actionsOpen;
  savePrefs();
}

export function focusColumn(n) {
  const b = app.board;
  if (!b || app.view !== 'board') return;
  const c = b.columns[n];
  if (c) ui.focusCol = { id: c.id, n: Math.random() };
}

export { undo, redo, toggleTimer };
