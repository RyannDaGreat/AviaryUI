/**
 * Every deck a person can pick: the prebuilt ones and the ones they built.
 */
import {PREBUILT} from './decks.js';

/**
 * Pure function. All decks, prebuilt first.
 *
 * @param {{id: string, name: string, cards: string[]}[]} userDecks
 * @returns {{id: string, name: string, cards: string[], prebuilt: boolean, strategy?: string, blurb?: string}[]}
 */
export function allDecks(userDecks) {
  return [...PREBUILT.map((d) => ({...d, prebuilt: true})), ...userDecks.map((d) => ({...d, prebuilt: false, strategy: 'custom'}))];
}

/**
 * Pure function. One deck by id.
 *
 * @example deckById(allDecks([]), 'nonexistent') // undefined
 */
export function deckById(decks, id) {
  return decks.find((d) => d.id === id);
}

/** Pure function. Dropdown rows for a list of decks. @example deckItems([{id: 'a', name: 'A', strategy: 'aggro'}]) // [{value: 'a', label: 'A (aggro)'}] */
export function deckItems(decks) {
  return decks.map((d) => ({value: d.id, label: d.strategy ? `${d.name} (${d.strategy})` : d.name}));
}
