// Saving and loading files. Uses the File System Access API when it is available
// (secure contexts in Chromium) and falls back to a download link + <input type=file>.

export function fsAccessSupported() {
  return typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function' && window.isSecureContext;
}

export function insecureReason() {
  if (typeof window === 'undefined') return '';
  if (!window.isSecureContext) {
    return 'This page is not served over HTTPS (or localhost), so the browser disables the file picker, clipboard and some other APIs. Files are saved as downloads and opened with a file chooser instead. Serve the app over HTTPS to enable direct saving.';
  }
  if (typeof window.showSaveFilePicker !== 'function') {
    return 'This browser has no File System Access API, so files are saved as downloads and opened with a file chooser.';
  }
  return '';
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
}

/**
 * Save a blob. Returns { ok, cancelled, method, name, handle }.
 * Never throws: failures are reported in the result.
 */
export async function saveBlob(blob, suggestedName, { types, handle, forcePicker = false } = {}) {
  if (fsAccessSupported()) {
    try {
      let h = handle;
      if (!h || forcePicker) h = await window.showSaveFilePicker({ suggestedName, types });
      const w = await h.createWritable();
      await w.write(blob);
      await w.close();
      return { ok: true, method: 'picker', name: h.name, handle: h };
    } catch (e) {
      if (e && e.name === 'AbortError') return { ok: false, cancelled: true };
      // fall through to download, but tell the caller why
      try {
        downloadBlob(blob, suggestedName);
        return { ok: true, method: 'download', name: suggestedName, note: `Direct saving failed (${e.message}); downloaded instead.` };
      } catch (e2) { return { ok: false, error: e2.message }; }
    }
  }
  try {
    downloadBlob(blob, suggestedName);
    return { ok: true, method: 'download', name: suggestedName };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/** Open a text file. Returns { ok, text, name, handle } or { cancelled }. */
export async function openTextFile({ accept = '.json,application/json' } = {}) {
  if (fsAccessSupported() && typeof window.showOpenFilePicker === 'function') {
    try {
      const [h] = await window.showOpenFilePicker({
        types: [{ description: 'Penguin Graph files', accept: { 'application/json': ['.json', '.penguin'] } }],
        multiple: false,
      });
      const file = await h.getFile();
      return { ok: true, text: await file.text(), name: file.name, handle: h };
    } catch (e) {
      if (e && e.name === 'AbortError') return { cancelled: true };
      // fall through to the input element
    }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    document.body.appendChild(input);
    let done = false;
    const finish = (r) => { if (done) return; done = true; input.remove(); resolve(r); };
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      if (!f) { finish({ cancelled: true }); return; }
      try { finish({ ok: true, text: await f.text(), name: f.name }); }
      catch (e) { finish({ ok: false, error: e.message }); }
    });
    input.addEventListener('cancel', () => finish({ cancelled: true }));
    input.click();
  });
}

export async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall back */ }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.top = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) { return false; }
}

export function canvasToBlob(canvas, type = 'image/png') {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The browser could not encode the image'))), type);
    } catch (e) { reject(e); }
  });
}

export function b64encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function b64decode(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
