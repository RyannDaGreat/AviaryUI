// Central reactive state: current board, undo/redo history, toasts, UI flags.
import { uid, sanitizeBoard, votesUsed } from './model.js';

export const app = $state({
  view: 'start', // 'start' | 'board' | 'summary'
  board: null,
  fileName: '',
  dirty: false,
  hasDraft: false,
});

export const hist = $state({ past: [], future: [] });

export const ui = $state({
  actionsOpen: true,
  settingsOpen: false,
  helpOpen: false,
  confirm: null,
  theme: 'light',
  toasts: [],
  focusCol: null, // column id whose add-box should take focus
  userName: 'You',
  envNoticeDismissed: false,
});

const DRAFT_KEY = 'penguin-retro:draft';
const PREF_KEY = 'penguin-retro:prefs';

/* ---------- toasts ---------- */
export function toast(message, kind = 'info', ms = 4200) {
  const id = uid('t');
  if (kind === 'info') ui.toasts = ui.toasts.filter((t) => t.kind !== 'info');
  while (ui.toasts.length >= 3) ui.toasts.shift();
  ui.toasts.push({ id, message, kind });
  if (ms > 0) setTimeout(() => dismissToast(id), ms);
  return id;
}
export function dismissToast(id) {
  const i = ui.toasts.findIndex((t) => t.id === id);
  if (i >= 0) ui.toasts.splice(i, 1);
}

/* ---------- preferences & draft (localStorage may be blocked) ---------- */
export function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
    if (p.theme === 'dark' || p.theme === 'light') ui.theme = p.theme;
    else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ui.theme = 'dark';
    if (typeof p.userName === 'string' && p.userName.trim()) ui.userName = p.userName.slice(0, 30);
    if (typeof p.actionsOpen === 'boolean') ui.actionsOpen = p.actionsOpen;
  } catch {
    /* preferences are optional */
  }
  try {
    app.hasDraft = !!localStorage.getItem(DRAFT_KEY);
  } catch {
    app.hasDraft = false;
  }
}
export function savePrefs() {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ theme: ui.theme, userName: ui.userName, actionsOpen: ui.actionsOpen }));
  } catch {
    /* ignore */
  }
}

let draftWarned = false;
let draftTimer = null;
function scheduleDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(writeDraft, 500);
}
export function writeDraft() {
  if (!app.board) return;
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ board: app.board, fileName: app.fileName, at: Date.now() }));
    app.hasDraft = true;
  } catch {
    if (!draftWarned) {
      draftWarned = true;
      toast('Browser storage is unavailable, so the automatic draft is off. Use Save (Ctrl+S) to keep your work.', 'warn', 7000);
    }
  }
}
export function readDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    if (!d) return null;
    return { board: sanitizeBoard(d.board), fileName: d.fileName || '' };
  } catch {
    return null;
  }
}
export function draftInfo() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    if (!d) return null;
    return { title: String(d.board?.title || 'Untitled'), at: d.at };
  } catch {
    return null;
  }
}

/* ---------- board lifecycle ---------- */
export function loadBoard(board, fileName = '', { dirty = false } = {}) {
  app.board = board;
  app.fileName = fileName;
  app.dirty = dirty;
  hist.past = [];
  hist.future = [];
  app.view = 'board';
  if (dirty) scheduleDraft();
  else writeDraft();
}

export function markSaved(fileName) {
  if (fileName) app.fileName = fileName;
  app.dirty = false;
  writeDraft();
}

/* ---------- undoable mutations ---------- */
export function mutate(label, fn) {
  const b = app.board;
  if (!b) return;
  const snap = JSON.stringify(b);
  fn(b);
  if (JSON.stringify(b) === snap) return; // nothing changed: no history entry
  hist.past.push({ label, snap });
  if (hist.past.length > 200) hist.past.shift();
  hist.future = [];
  app.dirty = true;
  scheduleDraft();
}

export function undo() {
  const e = hist.past.pop();
  if (!e) {
    toast('Nothing to undo', 'info', 1500);
    return;
  }
  hist.future.push({ label: e.label, snap: JSON.stringify(app.board) });
  app.board = JSON.parse(e.snap);
  app.dirty = true;
  scheduleDraft();
  toast('Undid: ' + e.label, 'info', 1800);
}

export function redo() {
  const e = hist.future.pop();
  if (!e) {
    toast('Nothing to redo', 'info', 1500);
    return;
  }
  hist.past.push({ label: e.label, snap: JSON.stringify(app.board) });
  app.board = JSON.parse(e.snap);
  app.dirty = true;
  scheduleDraft();
  toast('Redid: ' + e.label, 'info', 1800);
}

/* ---------- board operations ---------- */
export function addCard(colId, text) {
  const t = text.trim();
  if (!t) return false;
  mutate('add note', (b) => {
    b.cards.push({ id: uid('k'), col: colId, text: t.slice(0, 1000), votes: 0, by: ui.userName, done: false });
  });
  return true;
}

export function editCard(id, text) {
  const t = text.trim();
  mutate('edit note', (b) => {
    const c = b.cards.find((k) => k.id === id);
    if (!c) return;
    if (!t) b.cards.splice(b.cards.indexOf(c), 1);
    else c.text = t.slice(0, 1000);
  });
}

export function deleteCard(id) {
  mutate('delete note', (b) => {
    const i = b.cards.findIndex((k) => k.id === id);
    if (i >= 0) b.cards.splice(i, 1);
  });
}

export function voteCard(id, delta) {
  const b = app.board;
  if (!b) return;
  if (b.phase === 'write') {
    toast('Voting opens in the Vote phase. Move the phase bar on (shortcut P).', 'warn');
    return;
  }
  if (b.phase === 'done') {
    toast('The board is closed. Reopen it from the phase bar to change votes.', 'warn');
    return;
  }
  const c = b.cards.find((k) => k.id === id);
  if (!c) return;
  if (delta > 0 && votesUsed(b) >= b.voteBudget) {
    toast('No vote dots left. Raise the budget in Settings or take a vote back.', 'warn');
    return;
  }
  if (delta < 0 && c.votes <= 0) return;
  mutate(delta > 0 ? 'vote' : 'remove vote', () => {
    c.votes += delta;
  });
}

export function toggleDiscussed(id) {
  mutate('toggle discussed', (b) => {
    const c = b.cards.find((k) => k.id === id);
    if (c) c.done = !c.done;
  });
}

// Move a card to a column. `index` is the position among that column's other cards (null = end).
export function moveCard(id, colId, index = null) {
  mutate('move note', (b) => {
    const i = b.cards.findIndex((k) => k.id === id);
    if (i < 0) return;
    const [card] = b.cards.splice(i, 1);
    card.col = colId;
    const others = b.cards.filter((k) => k.col === colId);
    if (index == null || index >= others.length) {
      const last = others[others.length - 1];
      b.cards.splice(last ? b.cards.indexOf(last) + 1 : b.cards.length, 0, card);
    } else {
      b.cards.splice(b.cards.indexOf(others[Math.max(0, index)]), 0, card);
    }
  });
}

export function shiftCard(id, dir) {
  const b = app.board;
  const c = b.cards.find((k) => k.id === id);
  if (!c) return;
  const ci = b.columns.findIndex((x) => x.id === c.col);
  const ni = ci + dir;
  if (ni < 0 || ni >= b.columns.length) return;
  moveCard(id, b.columns[ni].id, null);
}

export function reorderCard(id, dir) {
  const b = app.board;
  const c = b.cards.find((k) => k.id === id);
  if (!c) return;
  const list = b.cards.filter((k) => k.col === c.col);
  const i = list.indexOf(c);
  const ni = i + dir;
  if (ni < 0 || ni >= list.length) return;
  // index among the *other* cards equals the target position
  moveCard(id, c.col, ni);
}

export function addAction(text, owner = '') {
  const t = text.trim();
  if (!t) return false;
  mutate('add action item', (b) => {
    b.actions.push({ id: uid('a'), text: t.slice(0, 500), owner: owner.trim().slice(0, 40), done: false });
  });
  return true;
}
export function editAction(id, patch, label = 'edit action item') {
  mutate(label, (b) => {
    const a = b.actions.find((x) => x.id === id);
    if (!a) return;
    if ('text' in patch) a.text = patch.text.trim().slice(0, 500) || a.text;
    if ('owner' in patch) a.owner = patch.owner.trim().slice(0, 40);
    if ('done' in patch) a.done = !!patch.done;
  });
}
export function deleteAction(id) {
  mutate('delete action item', (b) => {
    const i = b.actions.findIndex((x) => x.id === id);
    if (i >= 0) b.actions.splice(i, 1);
  });
}

export function setPhase(phase) {
  mutate('change phase', (b) => {
    b.phase = phase;
  });
}

export function setTitle(title) {
  mutate('rename board', (b) => {
    b.title = title.trim().slice(0, 120) || b.title;
  });
}

/* ---------- confirm dialog ---------- */
export function askConfirm({ title, message, okLabel = 'OK', danger = false }) {
  return new Promise((resolve) => {
    ui.confirm = { title, message, okLabel, danger, resolve };
  });
}
export function answerConfirm(v) {
  const c = ui.confirm;
  ui.confirm = null;
  if (c) c.resolve(v);
}
