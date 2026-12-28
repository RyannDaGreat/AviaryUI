/**
 * Builds the configuration of a duel (decks, who plays each seat) from what the New duel dialog or a link asks for.
 */
import {deckById, expandDeck} from '../lib/decks.svelte.js';
import {AI_LEVELS} from '../ai/index.js';

export const MODES = [
  {id: 'vsai', label: 'Play vs AI', blurb: 'You against the computer.'},
  {id: 'hotseat', label: 'Hot-seat', blurb: 'Two players share this screen; the screen hides hands between turns.'},
  {id: 'spectate', label: 'Spectate', blurb: 'Two AIs play each other. You see every hand and the reasons for each move.'},
];
export const LEVEL_ITEMS = AI_LEVELS.map(l => ({value: l.id, label: l.label}));

/**
 * Query. A duel configuration for the session.
 * @param {{mode: 'vsai'|'hotseat'|'spectate', deckA: string, deckB: string, level?: string, levelB?: string, first?: 0|1|null, seed?: number}} o deck ids from lib/decks
 * @returns {object} cfg for `new Session(cfg)`
 * @example makeCfg({mode: 'vsai', deckA: 'tidecallers', deckB: 'cinderkin', level: 'veteran', seed: 4}).controllers // [{type: 'human'}, {type: 'ai', level: 'veteran'}]
 */
export function makeCfg({mode, deckA, deckB, level = 'veteran', levelB = level, first = null, seed = Math.floor(Math.random() * 1e9)}) {
  const a = deckById(deckA), b = deckById(deckB);
  if (!a) throw new Error(`Unknown deck: ${deckA}`);
  if (!b) throw new Error(`Unknown deck: ${deckB}`);
  const levelName = id => AI_LEVELS.find(l => l.id === id)?.label ?? id;
  const spec = {
    vsai: {controllers: [{type: 'human'}, {type: 'ai', level}], names: ['You', `${b.name} AI`]},
    hotseat: {controllers: [{type: 'human'}, {type: 'human'}], names: ['Player 1', 'Player 2']},
    spectate: {controllers: [{type: 'ai', level}, {type: 'ai', level: levelB}], names: [`${a.name} (${levelName(level)})`, `${b.name} (${levelName(levelB)})`], reveal: true},
  }[mode];
  if (!spec) throw new Error(`Unknown duel mode: ${mode}`);
  return {kind: mode, title: `${a.name} vs ${b.name}`, deckIds: [deckA, deckB], decks: [expandDeck(a), expandDeck(b)], seed, first, ...spec};
}
