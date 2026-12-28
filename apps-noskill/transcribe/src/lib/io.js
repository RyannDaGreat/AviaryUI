// Save/open helpers: File System Access API when available, otherwise download link + file input.

export function fsaSupport() {
  return {
    save: typeof window.showSaveFilePicker === 'function' && window.isSecureContext,
    open: typeof window.showOpenFilePicker === 'function' && window.isSecureContext,
  };
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 4000);
}

/**
 * Save a blob. Returns { method: 'picker' | 'download' | 'cancelled', name }.
 * `types` is the File System Access `types` array.
 */
export async function saveBlob(blob, name, types) {
  if (fsaSupport().save) {
    try {
      const handle = await window.showSaveFilePicker({ suggestedName: name, types });
      const w = await handle.createWritable();
      await w.write(blob);
      await w.close();
      return { method: 'picker', name: handle.name || name };
    } catch (e) {
      if (e && e.name === 'AbortError') return { method: 'cancelled', name };
      console.warn('File System Access save failed, using a download instead:', e);
    }
  }
  downloadBlob(blob, name);
  return { method: 'download', name };
}

/** Ask the user for a file. accept: e.g. '.penguin,.json,audio/*'. Returns File or null. */
export async function pickFile({ accept = '', types, description = 'Files' } = {}) {
  if (fsaSupport().open && types) {
    try {
      const [h] = await window.showOpenFilePicker({ types, multiple: false });
      return await h.getFile();
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      console.warn('File System Access open failed, using a file input instead:', e);
    }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    document.body.appendChild(input);
    let done = false;
    const finish = (f) => {
      if (done) return;
      done = true;
      input.remove();
      resolve(f);
    };
    input.addEventListener('change', () => finish(input.files && input.files[0] ? input.files[0] : null));
    input.addEventListener('cancel', () => finish(null));
    input.click();
  });
}

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export function base64ToBlob(b64, type) {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  ta.remove();
  return ok;
}

export const safeName = (s) => (s || 'transcript').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80) || 'transcript';
