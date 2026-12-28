/**
 * Saving and opening files. Uses the File System Access API where the page may (secure contexts in Chromium); everywhere
 * else (plain http on a LAN address, Firefox, Safari) a download link saves and a file input opens.
 */

/** Query. Whether the File System Access API pickers exist and work in this page. */
export const hasPickers = () => window.isSecureContext && 'showSaveFilePicker' in window && 'showOpenFilePicker' in window;

/**
 * Command. Saves text as a file. Returns the name used, or null if the user cancelled the picker.
 *
 * @param {string} suggestedName - e.g. `my-deck.deck.json`
 * @param {string} text
 * @returns {Promise<string | null>}
 */
export async function saveTextFile(suggestedName, text) {
  if (hasPickers()) {
    let handle;
    try {
      handle = await window.showSaveFilePicker({suggestedName, types: [{description: 'Penguin Duel file', accept: {'application/json': ['.json']}}]});
    } catch (e) {
      if (e.name === 'AbortError') return null;
      throw e;
    }
    const writable = await handle.createWritable();
    await writable.write(text);
    await writable.close();
    return handle.name;
  }
  const url = URL.createObjectURL(new Blob([text], {type: 'application/json'}));
  const link = Object.assign(document.createElement('a'), {href: url, download: suggestedName});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return suggestedName;
}

/**
 * Command. Asks the user for a file and returns its text, or null if they cancelled.
 *
 * @param {string} [accept] - file name pattern, e.g. `.json`
 * @returns {Promise<{name: string, text: string} | null>}
 */
export async function openTextFile(accept = '.json') {
  if (hasPickers()) {
    let handles;
    try {
      handles = await window.showOpenFilePicker({types: [{description: 'Penguin Duel file', accept: {'application/json': [accept]}}]});
    } catch (e) {
      if (e.name === 'AbortError') return null;
      throw e;
    }
    const file = await handles[0].getFile();
    return {name: file.name, text: await file.text()};
  }
  return new Promise((resolve, reject) => {
    const input = Object.assign(document.createElement('input'), {type: 'file', accept});
    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return resolve(null);
      try {
        resolve({name: file.name, text: await file.text()});
      } catch (e) {
        reject(e);
      }
    });
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/**
 * Pure function. A file-name-safe version of a title.
 *
 * @example fileSafe('My Deck: v2!') // 'my-deck-v2'
 */
export function fileSafe(title) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'untitled';
}
