// File save / open helpers. File System Access API where available (secure contexts), else download + <input type=file>.

export const hasFSA = () => typeof window !== 'undefined' && window.isSecureContext && typeof window.showSaveFilePicker === 'function';

export function fsaStatus() {
  if (typeof window === 'undefined') return { ok: false, reason: 'no window' };
  if (hasFSA()) return { ok: true, reason: '' };
  if (!window.isSecureContext) return { ok: false, reason: 'The File System Access API needs HTTPS (or localhost). On plain http, files are saved as downloads and opened with a file chooser.' };
  return { ok: false, reason: 'This browser has no File System Access API; files are saved as downloads.' };
}

function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
}

/** Save data. returns {method:'fsa'|'download', name, handle?} or null if cancelled. */
export async function saveFile(suggested, data, mime, { handle = null, types = null, forcePicker = false } = {}) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  if (hasFSA()) {
    try {
      let h = handle;
      if (!h || forcePicker) {
        h = await window.showSaveFilePicker({
          suggestedName: suggested,
          types: types || [{ description: 'File', accept: { [mime]: ['.' + suggested.split('.').pop()] } }],
        });
      }
      const w = await h.createWritable();
      await w.write(blob);
      await w.close();
      return { method: 'fsa', name: h.name, handle: h };
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      console.warn('FSA save failed, falling back to download', e);
    }
  }
  download(suggested, blob);
  return { method: 'download', name: suggested };
}

/** Open a text file. Returns {name, text, handle?} or null if cancelled. */
export async function openFile({ accept = '.pcad,.json', types = null } = {}) {
  if (hasFSA() && typeof window.showOpenFilePicker === 'function') {
    try {
      const [h] = await window.showOpenFilePicker({ types: types || [{ description: 'Penguin CAD project', accept: { 'application/json': ['.pcad', '.json'] } }], multiple: false });
      const f = await h.getFile();
      return { name: f.name, text: await f.text(), handle: h };
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      console.warn('FSA open failed, falling back to file input', e);
    }
  }
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = accept;
    inp.style.display = 'none';
    document.body.appendChild(inp);
    let done = false;
    const finish = (v) => { if (!done) { done = true; inp.remove(); resolve(v); } };
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0];
      if (!f) return finish(null);
      finish({ name: f.name, text: await f.text() });
    });
    inp.addEventListener('cancel', () => finish(null));
    inp.click();
  });
}
