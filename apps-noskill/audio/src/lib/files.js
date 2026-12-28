// Saving to / loading from the user's computer.
// Uses the File System Access API when it exists (secure contexts, Chromium), and otherwise a
// download link for saving and a hidden <input type=file> for opening.

export function fsAccessAvailable() {
  return typeof window !== 'undefined' && window.isSecureContext && typeof window.showSaveFilePicker === 'function';
}

export function secureInfo() {
  return {
    secure: typeof window !== 'undefined' && window.isSecureContext,
    fsAccess: fsAccessAvailable(),
    mic: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
    host: typeof location !== 'undefined' ? location.host : '',
  };
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
}

// Ask where to save BEFORE doing slow work (needs a user gesture). Returns a target with write(blob).
// target.mode is 'picker' or 'download'. Returns null if the user cancelled.
export async function openSaveTarget(suggestedName, description, mime, exts) {
  if (fsAccessAvailable()) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName,
        types: [{ description, accept: { [mime]: exts } }],
      });
      return {
        mode: 'picker',
        name: handle.name,
        handle,
        async write(blob) {
          try {
            const w = await handle.createWritable();
            await w.write(blob);
            await w.close();
            return handle.name;
          } catch (err) {
            // Permission lost or disk error: never lose the user's data, hand it over as a download instead
            console.warn('File write failed, falling back to download', err);
            downloadBlob(blob, suggestedName);
            return suggestedName;
          }
        },
      };
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      // fall through to download fallback (e.g. SecurityError, NotAllowedError)
    }
  }
  return {
    mode: 'download',
    name: suggestedName,
    async write(blob) {
      downloadBlob(blob, suggestedName);
      return suggestedName;
    },
  };
}

// Write to an existing handle (silent re-save), falling back to download.
export async function writeToHandle(handle, blob, fallbackName) {
  if (handle) {
    try {
      const w = await handle.createWritable();
      await w.write(blob);
      await w.close();
      return handle.name;
    } catch { /* fall back to download */ }
  }
  downloadBlob(blob, fallbackName);
  return fallbackName;
}

let hiddenInput = null;

// Open one or many files. accept: ".wav,.mp3" etc. Returns File[] (possibly empty).
export function pickFiles(accept, multiple = true, description = 'Files', mimeMap = null) {
  return new Promise(async (resolve) => {
    if (typeof window.showOpenFilePicker === 'function' && window.isSecureContext && mimeMap) {
      try {
        const handles = await window.showOpenFilePicker({ multiple, types: [{ description, accept: mimeMap }] });
        const files = [];
        for (const h of handles) { const f = await h.getFile(); f.__handle = h; files.push(f); }
        resolve(files);
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') { resolve([]); return; }
      }
    }
    if (!hiddenInput) {
      hiddenInput = document.createElement('input');
      hiddenInput.type = 'file';
      hiddenInput.style.display = 'none';
      document.body.appendChild(hiddenInput);
    }
    const inp = hiddenInput;
    inp.value = '';
    inp.accept = accept;
    inp.multiple = multiple;
    inp.onchange = () => resolve([...inp.files]);
    inp.oncancel = () => resolve([]);
    inp.click();
  });
}

export function safeName(s, fallback = 'untitled') {
  const t = (s || '').replace(/[\\/:*?"<>|]+/g, '_').trim();
  return t || fallback;
}
