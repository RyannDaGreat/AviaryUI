// Saving to / loading from the user's computer.
// Uses the File System Access API when it exists (secure contexts only: https or localhost),
// otherwise a download link plus a file input. Never fails silently: callers get a result object
// describing what happened, or an Error with a human readable message.

export function fileEnv() {
  const secure = typeof window !== 'undefined' && window.isSecureContext === true;
  const hasSave = typeof window !== 'undefined' && 'showSaveFilePicker' in window;
  const hasOpen = typeof window !== 'undefined' && 'showOpenFilePicker' in window;
  const picker = secure && hasSave && hasOpen;
  let why = '';
  if (!picker) {
    if (!secure) {
      why =
        'This page is on an insecure connection (plain http from ' +
        (typeof location !== 'undefined' ? location.host : 'this address') +
        '), so browsers hide the "Save As" file picker. Files are saved through your Downloads folder and loaded with a file chooser instead. Use https:// or http://localhost to get the picker.';
    } else {
      why = 'This browser has no File System Access API, so files are saved through your Downloads folder and loaded with a file chooser.';
    }
  }
  return { secure, picker, why };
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
  setTimeout(() => a.remove(), 0);
  // keep URL alive a while so a "download again" link keeps working
  setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
  return url;
}

/**
 * Save text/Blob to a file.
 * returns { method: 'picker' | 'download', name, url? } or null if the user cancelled the picker.
 */
export async function saveFile({ name, data, mime = 'application/octet-stream', description = 'File', ext }) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const env = fileEnv();
  if (env.picker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description, accept: { [mime.split(';')[0]]: [ext || '.' + name.split('.').pop()] } }],
      });
      const w = await handle.createWritable();
      await w.write(blob);
      await w.close();
      return { method: 'picker', name: handle.name || name };
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      // Fall through to download if the picker is blocked (e.g. iframe / permissions)
      console.warn('Save picker failed, falling back to download', e);
    }
  }
  const url = downloadBlob(blob, name);
  return { method: 'download', name, url };
}

/**
 * Let the user choose a file and read it as text.
 * returns { name, text } or null if cancelled. Throws Error on read failure.
 */
export async function openTextFile({ accept = ['.json'], description = 'File', mime = 'application/json' } = {}) {
  const env = fileEnv();
  if (env.picker) {
    try {
      const [h] = await window.showOpenFilePicker({
        multiple: false,
        types: [{ description, accept: { [mime]: accept } }],
      });
      const f = await h.getFile();
      return { name: f.name, text: await f.text() };
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      console.warn('Open picker failed, falling back to file input', e);
    }
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept.join(',');
    input.style.display = 'none';
    document.body.appendChild(input);
    const cleanup = () => setTimeout(() => input.remove(), 0);
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      cleanup();
      if (!f) return resolve(null);
      try {
        resolve({ name: f.name, text: await f.text() });
      } catch (e) {
        reject(new Error('Could not read that file: ' + (e && e.message)));
      }
    });
    input.addEventListener('cancel', () => {
      cleanup();
      resolve(null);
    });
    input.click();
  });
}

export function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Could not read the image file.'));
    r.readAsDataURL(file);
  });
}

// Downscale an uploaded image so catalogue files and localStorage stay small.
export async function imageFileToDataURL(file, max = 900) {
  if (!file.type.startsWith('image/')) throw new Error('That file is not an image.');
  if (file.type === 'image/svg+xml') return readFileAsDataURL(file);
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Could not decode that image.'));
      i.src = url;
    });
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/webp', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}
