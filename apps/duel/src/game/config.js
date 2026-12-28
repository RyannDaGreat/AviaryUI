/**
 * Match configs from the new-match form.
 */
import {AI_LEVELS} from '../ai/describe.js';

export const MODES = [
  {value: 'ai', label: 'Versus AI', icon: 'mdi:robot', blurb: 'You against the computer.'},
  {value: 'spectate', label: 'Spectate', icon: 'mdi:eye', blurb: 'Two computer players. Watch, pause, step, and read why they decide.'},
  {value: 'hotseat', label: 'Hot-seat', icon: 'mdi:account-multiple', blurb: 'Two people on one screen. A curtain hides the hand of the player who is not looking.'},
];

/** Seat kinds per mode. */
const SEATS = {ai: ['human', 'ai'], spectate: ['ai', 'ai'], hotseat: ['human', 'human']};
const FIRST = {random: undefined, you: 0, them: 1};

/**
 * Pure function. The match config for a form.
 *
 * @param {{mode: string, decks: string[], levels: string[], first: string, seed?: number}} form
 * @param {(id: string) => {name: string, cards: string[]}} deckOf - finds a deck by id
 * @param {number} seed - random seed for the shuffle (chosen by the caller so tests and replays are exact)
 * @returns {{decks: string[][], names: string[], seats: string[], levels: string[], seed: number, first?: number, reveal: boolean}}
 *
 * @example configFromForm({mode: 'ai', decks: ['a', 'b'], levels: ['hard', 'hard'], first: 'you'}, id => ({name: id, cards: [id]}), 7).seats // ['human', 'ai']
 */
export function configFromForm(form, deckOf, seed) {
  const decks = form.decks.map(deckOf);
  const seats = SEATS[form.mode];
  const names = form.mode === 'ai' ? ['Player', `AI ${AI_LEVELS[form.levels[1]].name}`]
    : form.mode === 'hotseat' ? ['Player 1', 'Player 2']
      : decks.map((d, i) => `${d.name} (${AI_LEVELS[form.levels[i]].name})`);
  return {decks: decks.map((d) => d.cards), names, seats, levels: form.levels.slice(), seed, first: FIRST[form.first], reveal: form.mode === 'spectate', mode: form.mode, deckNames: decks.map((d) => d.name)};
}
