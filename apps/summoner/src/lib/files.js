/**
 * Saving and loading text files. With the File System Access API (secure contexts: https or localhost) the browser shows its own
 * dialogs. Elsewhere (plain http on a LAN address) a save becomes a download and a load uses a file input. Both ways always work.
 */

/** Pure function. Whether the browser offers the File System Access pickers here. */
export const hasPickers = () => typeof window.showSaveFilePicker === 'function' && window.isSecureContext;

/**
 * Command. Saves text as a file.
 * @param {string} name Suggested file name, e.g. 'my-duel.duel.json'.
 * @param {string} text File content.
 * @returns {Promise<boolean>} false when the user cancelled the dialog.
 */
export async function saveText(name, text) {
  if (hasPickers()) {
    try {
      const handle = await window.showSaveFilePicker({suggestedName: name, types: [{description: 'Penguin Summoner file', accept: {'application/json': ['.json']}}]});
      const stream = await handle.createWritable();
      await stream.write(text); await stream.close();
      return true;
    } catch (error) {
      if (error.name === 'AbortError') return false;  // the user closed the dialog: expected
      throw error;
    }
  }
  const url = URL.createObjectURL(new Blob([text], {type: 'application/json'}));
  const link = Object.assign(document.createElement('a'), {href: url, download: name});
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url));
  return true;
}

/**
 * Command. Lets the user pick a file and reads it as text.
 * @returns {Promise<{name: string, text: string}|null>} null when the user cancelled.
 */
export async function openText() {
  if (hasPickers() && typeof window.showOpenFilePicker === 'function') {
    try {
      const [handle] = await window.showOpenFilePicker({types: [{description: 'Penguin Summoner file', accept: {'application/json': ['.json']}}]});
      const file = await handle.getFile();
      return {name: file.name, text: await file.text()};
    } catch (error) {
      if (error.name === 'AbortError') return null;
      throw error;
    }
  }
  return new Promise((resolve, reject) => {
    const input = Object.assign(document.createElement('input'), {type: 'file', accept: '.json,application/json'});
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return resolve(null);
      try { resolve({name: file.name, text: await file.text()}); } catch (error) { reject(error); }
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/**
 * Pure function. A safe file name from a title.
 * @example fileName('My Tide deck!', 'deck') // 'my-tide-deck.deck.json'
 */
export const fileName = (title, kind) => `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled'}.${kind}.json`;
