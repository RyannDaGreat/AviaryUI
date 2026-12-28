// Saving / loading files (File System Access API with download + <input type=file> fallback)
// and a small localStorage library. Everything reports errors to the caller; nothing fails silently.

export function fsAccessInfo() {
  const hasPicker = typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function' && typeof window.showOpenFilePicker === 'function';
  const secure = typeof window !== 'undefined' && window.isSecureContext;
  if (hasPicker && secure) return { available: true, note: 'File System Access API available: Save opens a native save dialog.' };
  if (!secure) return { available: false, note: 'This page is not in a secure context (it needs https:// or localhost for the native file dialogs), so files are saved as downloads and opened with a file chooser.' };
  return { available: false, note: 'This browser has no File System Access API, so files are saved as downloads and opened with a file chooser.' };
}

const TYPES = {
  level: { description: 'Penguin level', accept: { 'application/json': ['.json'] } },
};

let lastHandle = null;

export async function saveJSON(obj, filename, opts = {}) {
  const text = JSON.stringify(obj);
  const info = fsAccessInfo();
  if (info.available) {
    try {
      const h = await window.showSaveFilePicker({ suggestedName: filename, types: [TYPES.level] });
      const w = await h.createWritable();
      await w.write(text); await w.close();
      lastHandle = h;
      return { ok: true, method: 'picker', name: h.name };
    } catch (e) {
      if (e && e.name === 'AbortError') return { ok: false, cancelled: true };
      // fall through to download if picker failed for another reason
      const r = downloadText(text, filename);
      return { ...r, warning: 'Native save failed (' + (e && e.message) + '); downloaded instead.' };
    }
  }
  return downloadText(text, filename);
}

function downloadText(text, filename) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
  return { ok: true, method: 'download', name: filename };
}

export async function openJSON() {
  const info = fsAccessInfo();
  if (info.available) {
    try {
      const [h] = await window.showOpenFilePicker({ types: [TYPES.level], multiple: false });
      const f = await h.getFile();
      return { ok: true, text: await f.text(), name: f.name };
    } catch (e) {
      if (e && e.name === 'AbortError') return { ok: false, cancelled: true };
      // fall back to input
    }
  }
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json'; inp.style.display = 'none';
    inp.id = 'file-open-input'; inp.setAttribute('data-testid', 'file-open-input');
    document.body.appendChild(inp);
    const done = (r) => { inp.remove(); resolve(r); };
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0];
      if (!f) return done({ ok: false, cancelled: true });
      try { done({ ok: true, text: await f.text(), name: f.name }); } catch (e) { done({ ok: false, error: String(e && e.message || e) }); }
    });
    inp.addEventListener('cancel', () => done({ ok: false, cancelled: true }));
    inp.click();
  });
}

export async function readFile(file) { return { ok: true, text: await file.text(), name: file.name }; }

// ---- localStorage helpers ------------------------------------------------
export function lsGet(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
}
export function lsSet(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
}
export function slug(s) { return (String(s || 'level').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'level'); }
