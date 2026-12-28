// Saving / loading user files.
// Uses the File System Access API when present (secure contexts in Chromium); otherwise a download link
// for saving and a hidden <input type=file> for opening. User cancellation returns null; real errors throw.

export const hasFSA = () => typeof window !== 'undefined' && window.isSecureContext && typeof window.showSaveFilePicker === 'function';

const isAbort = (e) => e && (e.name === 'AbortError' || e.code === 20);

function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
}

// opts: { name, blob|text, mime, ext, description, handle (reuse an existing FSA handle) }
export async function saveFile(opts) {
  const blob = opts.blob || new Blob([opts.text], { type: opts.mime || 'application/json' });
  if (hasFSA()) {
    try {
      let handle = opts.handle;
      if (!handle) {
        handle = await window.showSaveFilePicker({
          suggestedName: opts.name,
          types: [{ description: opts.description || 'File', accept: { [opts.mime || 'application/json']: [opts.ext || '.json'] } }],
        });
      }
      const w = await handle.createWritable();
      await w.write(blob);
      await w.close();
      return { method: 'fsa', name: handle.name, handle };
    } catch (e) {
      if (isAbort(e)) return null;
      // permission or API trouble: fall through to a download so the user never loses their work
      console.warn('File System Access save failed, using download', e);
    }
  }
  download(opts.name, blob);
  return { method: 'download', name: opts.name };
}

// Returns { name, text, handle } or null when cancelled.
export async function openFile(opts = {}) {
  if (hasFSA() && typeof window.showOpenFilePicker === 'function') {
    try {
      const [handle] = await window.showOpenFilePicker({
        types: [{ description: opts.description || 'Patch', accept: { 'application/json': ['.json', '.penguin'] } }],
        multiple: false,
      });
      const f = await handle.getFile();
      return { name: f.name, text: await f.text(), handle };
    } catch (e) {
      if (isAbort(e)) return null;
      console.warn('File System Access open failed, using file input', e);
    }
  }
  return new Promise((resolve, reject) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,.penguin,application/json';
    inp.style.display = 'none';
    inp.onchange = async () => {
      const f = inp.files && inp.files[0];
      inp.remove();
      if (!f) return resolve(null);
      try { resolve({ name: f.name, text: await f.text(), handle: null }); } catch (e) { reject(e); }
    };
    inp.oncancel = () => { inp.remove(); resolve(null); };
    document.body.appendChild(inp);
    inp.click();
  });
}
