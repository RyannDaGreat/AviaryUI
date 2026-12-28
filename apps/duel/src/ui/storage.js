/**
 * The user's decks in the browser's local storage: a per-viewer convenience. Storage can be missing (private window,
 * blocked site data); then decks last until the page closes, and saving to a file is the way to keep them.
 */

const KEY = 'penguin-duel:decks';

/**
 * Query. Decks saved in this browser, or [] when there are none or storage is unavailable.
 *
 * @returns {{id: string, name: string, cards: string[]}[]}
 */
export function loadDecksLocal() {
  let text = null;
  try {
    text = localStorage.getItem(KEY);
  } catch (e) {
    console.warn('Penguin Duel: local storage is unavailable, decks will not be kept in this browser.', e);
    return [];
  }
  return text ? JSON.parse(text) : [];
}

/**
 * Command. Saves the decks. Returns false (after a console warning) when storage is unavailable.
 *
 * @param {{id: string, name: string, cards: string[]}[]} decks
 * @returns {boolean}
 */
export function saveDeckLocal(decks) {
  try {
    localStorage.setItem(KEY, JSON.stringify(decks));
    return true;
  } catch (e) {
    console.warn('Penguin Duel: could not keep decks in this browser.', e);
    return false;
  }
}
