/**
 * Whole-game helpers: start a game, save/restore snapshots, replay from a seed and an action list.
 * A game is fully determined by its config (decks, seed, names, first player) and the list of actions taken,
 * because every random choice comes from the RNG stored in the state.
 */
import {createState} from './core.js';
import {apply, advance} from './rules.js';
import {clone} from './util.js';

/**
 * Command. Creates a game and advances it to the first decision (the mulligan).
 *
 * @param {{decks: string[][], seed?: number, names?: string[], first?: number, logOn?: boolean}} config
 * @returns {object} state
 */
export function startGame(config) {
  const state = createState(config);
  advance(state);
  return state;
}

/**
 * Query. Deep copy of a state for undo or search (drops caches). Log is kept.
 *
 * @param {object} state
 * @returns {object}
 */
export function snapshot(state) {
  return clone(state);
}

/**
 * Query. Rebuilds a state from `JSON.parse(JSON.stringify(state))` output (e.g. a saved match).
 *
 * @param {object} json
 * @returns {object}
 */
export function restore(json) {
  return clone(json);
}

/**
 * Command. Replays a recorded game: config plus the action list, in order. Returns the final state.
 *
 * @param {object} config - as for `startGame`
 * @param {object[]} actions
 * @returns {object} state
 */
export function replay(config, actions) {
  const state = startGame(config);
  for (const a of actions) apply(state, a, {trusted: true});
  return state;
}
