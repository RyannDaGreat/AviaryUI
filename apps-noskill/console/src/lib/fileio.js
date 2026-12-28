// Saving/loading user files. Uses the File System Access API when available (needs a secure context),
// otherwise falls back to a download link / <input type=file>.
// Browsers under automation (navigator.webdriver) cannot drive native file dialogs, so they get plain downloads.
export const canUsePicker = () => typeof window !== 'undefined' && window.isSecureContext && !navigator.webdriver && typeof window.showSaveFilePicker === 'function' && typeof window.showOpenFilePicker === 'function';

export function envNote() {
  if (canUsePicker()) return '';
  if (navigator.webdriver) return 'Automated browser detected: native file dialogs are skipped, saving uses a normal download and opening uses a file chooser.';
  if (!window.isSecureContext) return 'This page is not served over https, so the browser disables the File System Access API: saving uses a normal download and opening uses a file chooser.';
  return 'Your browser has no File System Access API: saving uses a normal download.';
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
}

// returns { name, how: 'picker' | 'download' } or null when cancelled
export async function saveFile(blob, name, types) {
  if (canUsePicker()) {
    try {
      const h = await window.showSaveFilePicker({ suggestedName: name, types });
      const w = await h.createWritable();
      await w.write(blob); await w.close();
      return { name: h.name, how: 'picker' };
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      console.warn('picker save failed, falling back to download', e);
    }
  }
  downloadBlob(blob, name);
  return { name, how: 'download' };
}

// returns { name, bytes: Uint8Array } or null when cancelled
export async function openFile(accept = '.png,.pgn,.lua,.txt', types) {
  if (canUsePicker()) {
    try {
      const [h] = await window.showOpenFilePicker({ types, multiple: false });
      const f = await h.getFile();
      return { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) };
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      console.warn('picker open failed, falling back to file input', e);
    }
  }
  return new Promise((resolve, reject) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept; inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0];
      inp.remove();
      if (!f) return resolve(null);
      try { resolve({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }); } catch (e) { reject(e); }
    });
    inp.addEventListener('cancel', () => { inp.remove(); resolve(null); });
    inp.click();
  });
}
