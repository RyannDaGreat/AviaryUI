/**
 * Decks: the prebuilt archetype decks plus the player's own, kept in localStorage.
 * A deck is {id, name, plan?, blurb?, main: {cardId: copies}, vault: {cardId: copies}}.
 */
import {DECKS, expandDeck} from '../cards/index.js';
import {deckFromFile as deckFromFileData} from './deck-rules.js';

const KEY = 'penguin-summoner-decks';

/** Query. The saved decks; a storage failure is reported, not hidden. */
function load() {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch (error) { console.warn('Saved decks are not available:', error); return []; }
}

export const mine = $state({list: load(), notice: null});

/** Command. Writes the player's decks to localStorage; says so when that fails. */
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(mine.list)); mine.notice = null; } catch (error) { console.warn('Decks not saved:', error); mine.notice = `Decks are not kept after you close this tab (${error.message}). Save them to a file.`; }
}
/** Command. Adds or replaces the player's deck with this id. */
export function storeDeck(deck) {
  const at = mine.list.findIndex(d => d.id === deck.id);
  mine.list = at < 0 ? [...mine.list, deck] : mine.list.map((d, i) => i === at ? deck : d);
  persist();
}
/** Command. Removes the player's deck with this id. */
export function removeDeck(id) { mine.list = mine.list.filter(d => d.id !== id); persist(); }

export const allDecks = () => [...DECKS, ...mine.list];
export const deckById = id => allDecks().find(d => d.id === id);

/** Query. A deck from parsed file data, with an id that no saved or prebuilt deck uses. */
export const deckFromFile = data => deckFromFileData(data, allDecks().map(d => d.id));

export {DECK_FORMAT, DECK_RULES, freshId, total, problems, deckToFile} from './deck-rules.js';
export {expandDeck, DECKS};
