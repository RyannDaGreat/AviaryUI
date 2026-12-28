// Save / load with the File System Access API when available, else download + file input.
import { sanitizeBoard, serialize, slug } from './model.js';

export const caps = {
  secure: typeof window !== 'undefined' && window.isSecureContext === true,
  fsAccess: typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function' && typeof window.showOpenFilePicker === 'function',
  clipboard: typeof navigator !== 'undefined' && !!(navigator.clipboard && navigator.clipboard.writeText),
};

let handle = null; // FileSystemFileHandle of the current board, if any
export function forgetHandle() {
  handle = null;
}

const TYPES = [{ description: 'Penguin Retro board', accept: { 'application/json': ['.penguinretro.json', '.json'] } }];

export function downloadText(name, text, mime = 'application/json') {
  const blob = new Blob([text], { type: mime + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Returns { name, method } on success, null if the user cancelled. Throws on real failures.
export async function saveBoard(board, currentName, { saveAs = false } = {}) {
  const text = serialize(board);
  const suggested = slug(board.title) + '.penguinretro.json';
  if (caps.fsAccess) {
    try {
      if (!handle || saveAs) {
        handle = await window.showSaveFilePicker({ suggestedName: currentName || suggested, types: TYPES });
      }
      const w = await handle.createWritable();
      await w.write(text);
      await w.close();
      return { name: handle.name, method: 'file' };
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      handle = null;
      // fall through to the download fallback, but tell the caller why
      downloadText(suggested, text);
      return { name: suggested, method: 'download', note: 'The file picker failed (' + (e && e.message ? e.message : e) + '), so the board was downloaded instead.' };
    }
  }
  downloadText(suggested, text);
  return { name: suggested, method: 'download' };
}

export async function readBoardFromFile(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error('That file is larger than 20 MB, which is too big for a board.');
  const text = await file.text();
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('"' + file.name + '" is not valid JSON, so it cannot be a Penguin Retro board.');
  }
  return { board: sanitizeBoard(raw), name: file.name };
}

let fallbackInput = null;
export function registerFileInput(el) {
  fallbackInput = el;
}

// Returns { board, name } or null if cancelled. Throws Error on bad files.
export async function openBoardDialog() {
  if (caps.fsAccess) {
    try {
      const [h] = await window.showOpenFilePicker({ types: TYPES, multiple: false });
      const file = await h.getFile();
      const res = await readBoardFromFile(file);
      handle = h;
      return res;
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      throw e;
    }
  }
  if (!fallbackInput) throw new Error('The file input is not ready yet.');
  return new Promise((resolve, reject) => {
    const input = fallbackInput;
    input.value = '';
    const onChange = async () => {
      cleanup();
      const f = input.files && input.files[0];
      if (!f) return resolve(null);
      try {
        resolve(await readBoardFromFile(f));
      } catch (e) {
        reject(e);
      }
    };
    const onCancel = () => {
      cleanup();
      resolve(null);
    };
    const cleanup = () => {
      input.removeEventListener('change', onChange);
      input.removeEventListener('cancel', onCancel);
    };
    input.addEventListener('change', onChange);
    input.addEventListener('cancel', onCancel);
    input.click();
  });
}

// Copy text; returns true on success, false when the browser blocks it (e.g. plain http).
export async function copyText(text) {
  if (caps.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* fall through */
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
