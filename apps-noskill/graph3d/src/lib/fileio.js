// Saving and loading files. Uses the File System Access API when it exists (secure contexts only),
// otherwise a download link and a hidden file input. Never fails silently: errors are thrown to the caller.

export const caps = {
  secure: typeof window !== 'undefined' && !!window.isSecureContext,
  fsaSave: typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function',
  fsaOpen: typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function',
};

export function capabilityNote() {
  if (caps.fsaSave && caps.fsaOpen) return 'Files are saved with the native file picker.';
  if (!caps.secure) {
    return 'This page is not served over https (or localhost), so the browser hides the native file picker. Saving downloads a file and opening uses a file chooser — everything still works.';
  }
  return 'Your browser has no native file picker for web pages. Saving downloads a file and opening uses a file chooser.';
}

export function isAbort(e) {
  return e && (e.name === 'AbortError' || e.code === 20);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
}

/**
 * Save a Blob. Returns { method: 'picker'|'download', name, handle? }.
 * Throws AbortError when the user cancels the picker.
 */
export async function saveBlob(blob, suggestedName, { description, mime, ext, handle } = {}) {
  if (caps.fsaSave) {
    try {
      let h = handle;
      if (!h) {
        h = await window.showSaveFilePicker({
          suggestedName,
          types: [{ description: description || 'File', accept: { [mime || blob.type || 'application/octet-stream']: [ext || '.' + suggestedName.split('.').pop()] } }],
        });
      }
      const w = await h.createWritable();
      await w.write(blob);
      await w.close();
      return { method: 'picker', name: h.name, handle: h };
    } catch (e) {
      if (isAbort(e)) throw e;
      // fall through to a download if the picker is blocked (e.g. sandboxed iframe)
      if (e && (e.name === 'SecurityError' || e.name === 'NotAllowedError' || e.name === 'TypeError')) {
        downloadBlob(blob, suggestedName);
        return { method: 'download', name: suggestedName, note: 'The native file picker was blocked, so the file was downloaded instead.' };
      }
      throw e;
    }
  }
  downloadBlob(blob, suggestedName);
  return { method: 'download', name: suggestedName };
}

/** Open a text file. Returns { name, text, handle? } or null if cancelled (when detectable). */
export async function openTextFile({ accept = '.json,application/json', description = 'Graph file' } = {}) {
  if (caps.fsaOpen) {
    try {
      const [h] = await window.showOpenFilePicker({
        multiple: false,
        types: [{ description, accept: { 'application/json': ['.json', '.pgraph'] } }],
        excludeAcceptAllOption: false,
      });
      const f = await h.getFile();
      return { name: f.name, text: await f.text(), handle: h };
    } catch (e) {
      if (isAbort(e)) return null;
      if (!(e && (e.name === 'SecurityError' || e.name === 'NotAllowedError' || e.name === 'TypeError'))) throw e;
    }
  }
  return new Promise((resolve, reject) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = accept + ',.pgraph';
    inp.style.display = 'none';
    document.body.appendChild(inp);
    let done = false;
    const finish = (v, err) => {
      if (done) return;
      done = true;
      inp.remove();
      if (err) reject(err); else resolve(v);
    };
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0];
      if (!f) return finish(null);
      try {
        finish({ name: f.name, text: await f.text() });
      } catch (e) { finish(null, e); }
    });
    inp.addEventListener('cancel', () => finish(null));
    inp.click();
  });
}

/** Read a File object (used for drag & drop). */
export async function readFileText(file) {
  return { name: file.name, text: await file.text() };
}

export function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(() => true, () => legacyCopy(text));
  }
  return Promise.resolve(legacyCopy(text));
}
function legacyCopy(text) {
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
  } catch { return false; }
}
