/**
 * The demos: ready-made starting points for the main things the app does.
 */
import {app, startMatch} from '../app.svelte.js';
import {configFromForm} from '../game/config.js';
import {allDecks, deckById} from '../decks/library.js';
import {STARTER, SPECTATE_PAIR} from '../decks/decks.js';
import {TUTORIAL_POSITION, PUZZLE_POSITION} from './positions.js';

/** Command. Starts a match from a form using the prebuilt decks. */
function startForm(form, demo) {
  const decks = allDecks(app.decks);
  startMatch(configFromForm(form, (id) => deckById(decks, id), Math.floor(Math.random() * 2 ** 31)), demo);
}

/** Pure function. The config of a match that starts from a hand-built position against the AI. */
const positionConfig = (setup, position, level) => ({setup, decks: [[], []], names: position.names, seats: ['human', 'ai'], levels: [level, level], seed: position.seed, mode: 'ai', deckNames: position.names, reveal: false});

/** Command. Opens the deck builder with its guided tour at the first step. */
function startTour() {
  app.tour = 0;
  app.view = 'decks';
}

export const DEMOS = [
  {id: 'quick', name: 'Quick match', icon: 'mdi:play', blurb: 'A match against the AI with the starter deck.', run: () => startForm({mode: 'ai', decks: [STARTER, SPECTATE_PAIR[1]], levels: ['medium', 'medium'], first: 'random'}, 'quick')},
  {id: 'spectate', name: 'Watch two AIs', icon: 'mdi:eye', blurb: 'Two strong AI players, with their reasons.', run: () => startForm({mode: 'spectate', decks: SPECTATE_PAIR, levels: ['hard', 'hard'], first: 'random'}, 'spectate')},
  {id: 'tutorial', name: 'Tutorial', icon: 'mdi:school', blurb: 'Learn the rules step by step in a real match.', run: () => startMatch(positionConfig('tutorial', TUTORIAL_POSITION, 'easy'), 'tutorial')},
  {id: 'puzzle', name: 'Win this turn', icon: 'mdi:puzzle', blurb: 'A puzzle: find the line that wins before the turn ends.', run: () => startMatch(positionConfig('puzzle', PUZZLE_POSITION, 'easy'), 'puzzle')},
  {id: 'builder', name: 'Deck builder tour', icon: 'mdi:compass-outline', blurb: 'Search, filter, add cards and read the numbers.', run: startTour},
  {id: 'hotseat', name: 'Hot-seat', icon: 'mdi:account-switch', blurb: 'Two people on one screen, with a curtain between turns.', run: () => startForm({mode: 'hotseat', decks: [STARTER, SPECTATE_PAIR[1]], levels: ['hard', 'hard'], first: 'random'}, 'hotseat')},
];

/** Command. Runs a demo by id. Throws on an unknown id. */
export function runDemo(id) {
  const demo = DEMOS.find((d) => d.id === id);
  if (!demo) throw new Error('Unknown demo ' + id);
  demo.run();
}
